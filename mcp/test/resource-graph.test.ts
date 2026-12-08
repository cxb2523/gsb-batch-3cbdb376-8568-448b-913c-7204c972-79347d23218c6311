import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { inspectResourceGraph, type ResourceGraphOutput } from "../src/tools/resource-graph.js";

async function createBaseProject(project: string): Promise<void> {
  await mkdir(join(project, "scenes"), { recursive: true });
  await mkdir(join(project, "scripts"), { recursive: true });
  await mkdir(join(project, "ui"), { recursive: true });
  await mkdir(join(project, "autoload"), { recursive: true });
  await mkdir(join(project, "data"), { recursive: true });

  await writeFile(
    join(project, "project.godot"),
    'config_version=5\n\n[application]\nrun/main_scene="res://scenes/main.tscn"\n\n[autoload]\nGame="*res://autoload/game.gd"\n',
  );
  await writeFile(
    join(project, "scenes/main.tscn"),
    '[gd_scene format=3]\n\n[ext_resource type="Script" path="res://scripts/main.gd" id="1"]\n[ext_resource type="PackedScene" path="res://ui/missing_panel.tscn" id="2"]\n',
  );
  await writeFile(
    join(project, "ui/panel.tscn"),
    '[gd_scene format=3]\n\n[ext_resource type="PackedScene" path="res://scenes/main.tscn" id="1"]\n',
  );
  await writeFile(
    join(project, "scripts/main.gd"),
    'extends Node\nconst Panel = preload("res://ui/panel.tscn")\nconst Missing = load("res://data/missing.tres")\nconst Config = ResourceLoader.load("res://data/config.tres")\n@export_file("res://data/level.json") var level\n',
  );
  await writeFile(join(project, "autoload/game.gd"), "extends Node\n");
  await writeFile(join(project, "data/config.tres"), "[gd_resource format=3]\n");
}

function assertGraphInvariants(graph: ResourceGraphOutput): void {
  const nodePaths = new Set(graph.nodes.map((node) => node.path));
  assert.equal(graph.stats.nodeCount, graph.nodes.length, "nodeCount must match nodes length");
  assert.equal(graph.stats.edgeCount, graph.edges.length, "edgeCount must match edges length");
  assert.equal(graph.stats.missingCount, graph.missing.length, "missingCount must match missing length");
  assert.equal(graph.stats.cycleCount, graph.cycles.length, "cycleCount must match cycles length");
  const referencedByTotal = graph.missing.reduce((total, item) => total + item.referencedBy.length, 0);
  assert.equal(
    graph.stats.missingReferenceCount,
    referencedByTotal,
    "missingReferenceCount must match the total referencedBy length",
  );
  const missingEdgeReferenceTotal = graph.edges
    .filter((edge) => !edge.exists)
    .reduce((total, edge) => total + edge.referenceCount, 0);
  assert.equal(
    missingEdgeReferenceTotal,
    referencedByTotal,
    "missing edge referenceCount total must match retained missing reference sites",
  );
  for (const edge of graph.edges) {
    assert.ok(nodePaths.has(edge.from), `edge.from ${edge.from} must be an included node`);
    assert.ok(nodePaths.has(edge.to), `edge.to ${edge.to} must be an included node`);
    assert.ok(edge.referenceCount >= 1, "edge referenceCount must be positive");
  }
  const edgeKeys = new Set<string>();
  for (const edge of graph.edges) {
    const key = `${edge.from}|${edge.to}|${edge.kind}`;
    assert.ok(!edgeKeys.has(key), `duplicate edge ${key} must be collapsed`);
    edgeKeys.add(key);
  }
  for (const item of graph.missing) {
    assert.ok(nodePaths.has(item.path), `missing node ${item.path} must be included`);
    const node = graph.nodes.find((candidate) => candidate.path === item.path);
    assert.equal(node?.exists, false, `missing node ${item.path} must be marked non-existent`);
    const referenceKeys = new Set<string>();
    for (const reference of item.referencedBy) {
      const referenceKey = `${reference.file}|${reference.line}|${reference.kind}`;
      assert.ok(!referenceKeys.has(referenceKey), `duplicate missing reference ${referenceKey}`);
      referenceKeys.add(referenceKey);
    }
  }
  for (const cycle of graph.cycles) {
    for (const node of cycle) {
      assert.ok(nodePaths.has(node), `cycle node ${node} must be an included node`);
    }
    assert.equal(cycle[0], cycle[cycle.length - 1], "cycle must close back to its first node");
    assert.equal(new Set(cycle).size, cycle.length - 1, "cycle members must be unique apart from closure");
  }
  if (graph.stats.truncated) {
    assert.ok(graph.stats.truncatedReasons.length > 0, "truncated graph must name budget reasons");
    for (const reason of graph.stats.truncatedReasons) {
      assert.ok(
        ["file_limit_reached", "node_limit_reached", "edge_limit_reached"].includes(reason),
        `unexpected truncation reason ${reason}`,
      );
    }
    assert.ok(
      graph.warnings.some((warning) => warning.includes("incomplete")),
      "truncated graph must carry an incompleteness warning",
    );
  } else {
    assert.deepEqual(graph.stats.truncatedReasons, []);
  }
  assert.equal(graph.stats.limits.files, 2_000);
  assert.ok(graph.stats.limits.nodes >= graph.stats.nodeCount);
  assert.ok(graph.stats.limits.edges >= graph.stats.edgeCount);
}

test("inspectResourceGraph builds scene/script dependencies, missing paths, and cycles", async (t) => {
  const project = await mkdtemp(join(tmpdir(), "godomaster-graph-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  await createBaseProject(project);

  const graph = await inspectResourceGraph(project);
  assert.ok(graph.nodes.some((node) => node.path === "res://scenes/main.tscn" && node.kind === "scene" && node.exists));
  assert.ok(graph.nodes.some((node) => node.path === "res://ui/panel.tscn" && node.exists));
  assert.ok(graph.edges.some((edge) => edge.from === "res://scenes/main.tscn" && edge.to === "res://scripts/main.gd"));
  assert.ok(graph.edges.some((edge) => edge.from === "res://scripts/main.gd" && edge.kind === "preload"));
  assert.ok(graph.roots.some((root) => root.kind === "main_scene" && root.path === "res://scenes/main.tscn"));
  assert.ok(graph.roots.some((root) => root.kind === "autoload" && root.path === "res://autoload/game.gd"));
  assert.ok(graph.missing.some((item) => item.path === "res://ui/missing_panel.tscn"));
  assert.ok(graph.missing.some((item) => item.path === "res://data/missing.tres"));
  assert.ok(graph.missing.some((item) => item.path === "res://data/level.json"));
  assert.ok(graph.cycles.some((cycle) => cycle.includes("res://scenes/main.tscn") && cycle.includes("res://ui/panel.tscn")));
  assert.equal(graph.stats.missingCount >= 3, true);
  assert.equal(graph.stats.cycleCount >= 1, true);
  assertGraphInvariants(graph);
});

test("inspectResourceGraph returns byte-identical output across repeated runs", async (t) => {
  const project = await mkdtemp(join(tmpdir(), "godomaster-graph-stable-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  await createBaseProject(project);

  const runs = await Promise.all([
    inspectResourceGraph(project),
    inspectResourceGraph(project),
    inspectResourceGraph(project),
  ]);
  const [first, second, third] = runs.map((graph) => {
    const { projectRoot: _projectRoot, ...serializable } = graph;
    return JSON.stringify(serializable);
  });
  assert.equal(first, second);
  assert.equal(second, third);
  for (const graph of runs) assertGraphInvariants(graph);
});

test("inspectResourceGraph collapses duplicate edges and merges duplicate missing references", async (t) => {
  const project = await mkdtemp(join(tmpdir(), "godomaster-graph-dedup-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  await mkdir(join(project, "scripts"), { recursive: true });
  await mkdir(join(project, "scenes"), { recursive: true });
  await writeFile(join(project, "project.godot"), 'config_version=5\n');
  await writeFile(join(project, "scripts/lib.gd"), "extends Node\n");
  await writeFile(
    join(project, "scripts/repeats.gd"),
    [
      'extends Node',
      'const A = preload("res://scripts/lib.gd")',
      'const B = preload("res://scripts/lib.gd")',
      'const C = preload("res://scripts/lib.gd")',
      'const M1 = load("res://missing/thing.tres")',
      'const M2 = load("res://missing/thing.tres")',
      'const M3 = load("res://missing/thing.tres")',
    ].join("\n"),
  );
  await writeFile(
    join(project, "scenes/other.tscn"),
    '[gd_scene format=3]\n\n[ext_resource type="Script" path="res://missing/thing.tres" id="1"]\n',
  );

  const graph = await inspectResourceGraph(project);
  const duplicateEdge = graph.edges.find(
    (edge) => edge.from === "res://scripts/repeats.gd" && edge.to === "res://scripts/lib.gd" && edge.kind === "preload",
  );
  assert.ok(duplicateEdge, "the repeated preload must still produce one edge");
  assert.equal(duplicateEdge?.referenceCount, 3, "all three preloads must be counted");
  const missingThing = graph.missing.find((item) => item.path === "res://missing/thing.tres");
  assert.ok(missingThing);
  const files = new Set(missingThing?.referencedBy.map((reference) => reference.file));
  assert.ok(files.has("scripts/repeats.gd"));
  assert.ok(files.has("scenes/other.tscn"), "sources from different files must both be retained");
  const sameFileSites = missingThing?.referencedBy.filter((reference) => reference.file === "scripts/repeats.gd");
  assert.equal(sameFileSites?.length, 3, "each same-file call site must be retained on a separate line");
  assert.equal(new Set(sameFileSites?.map((reference) => reference.line)).size, 3, "retained sites must be distinct lines");
  const missingEdge = graph.edges.find(
    (edge) => edge.from === "res://scripts/repeats.gd" && edge.to === "res://missing/thing.tres" && edge.kind === "load",
  );
  assert.equal(missingEdge?.referenceCount, 3, "duplicate missing references must still collapse into one edge");
  assertGraphInvariants(graph);
});

test("inspectResourceGraph marks node-limit truncation and keeps the retained graph consistent", async (t) => {
  const project = await mkdtemp(join(tmpdir(), "godomaster-graph-node-limit-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  await mkdir(join(project, "scripts"), { recursive: true });
  await writeFile(join(project, "project.godot"), 'config_version=5\n');
  const lines: string[] = ["extends Node"];
  for (let index = 0; index < 40; index += 1) {
    lines.push(`const M${index} = load("res://missing/node_${index}.tres")`);
  }
  await writeFile(join(project, "scripts/many.gd"), lines.join("\n"));

  const graph = await inspectResourceGraph(project, { maxNodes: 5, maxEdges: 1_000 });
  assert.equal(graph.stats.truncated, true);
  assert.deepEqual(graph.stats.truncatedReasons, ["node_limit_reached"]);
  assert.ok(graph.stats.nodeCount <= 5);
  assertGraphInvariants(graph);
});

test("inspectResourceGraph marks edge-limit truncation and keeps the retained graph consistent", async (t) => {
  const project = await mkdtemp(join(tmpdir(), "godomaster-graph-edge-limit-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  await mkdir(join(project, "scripts"), { recursive: true });
  await writeFile(join(project, "project.godot"), 'config_version=5\n');
  const lines: string[] = ["extends Node"];
  for (let index = 0; index < 40; index += 1) {
    lines.push(`const M${index} = load("res://missing/edge_${index}.tres")`);
  }
  await writeFile(join(project, "scripts/many.gd"), lines.join("\n"));

  const graph = await inspectResourceGraph(project, { maxNodes: 2_000, maxEdges: 4 });
  assert.equal(graph.stats.truncated, true);
  assert.deepEqual(graph.stats.truncatedReasons, ["edge_limit_reached"]);
  assert.ok(graph.stats.edgeCount <= 4);
  assertGraphInvariants(graph);
});

test("inspectResourceGraph marks file-limit truncation via the scan budget", async (t) => {
  const project = await mkdtemp(join(tmpdir(), "godomaster-graph-file-limit-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  await mkdir(join(project, "scripts"), { recursive: true });
  await writeFile(join(project, "project.godot"), 'config_version=5\n');
  const pendingWrites: Promise<void>[] = [];
  for (let index = 0; index < 2_050; index += 1) {
    pendingWrites.push(
      writeFile(join(project, "scripts", `file_${index.toString().padStart(4, "0")}.gd`), "extends Node\n"),
    );
  }
  await Promise.all(pendingWrites);

  const graph = await inspectResourceGraph(project);
  assert.equal(graph.stats.truncated, true);
  assert.ok(graph.stats.truncatedReasons.includes("file_limit_reached"));
  assert.ok(graph.stats.filesScanned <= 2_000);
  assertGraphInvariants(graph);
});

test("inspectResourceGraph skips directory references and symlink escapes with warnings", async (t) => {
  const project = await mkdtemp(join(tmpdir(), "godomaster-graph-skip-"));
  const outside = await mkdtemp(join(tmpdir(), "godomaster-graph-skip-outside-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await mkdir(join(project, "scripts"), { recursive: true });
  await mkdir(join(project, "data"), { recursive: true });
  await writeFile(join(project, "data", "inside.tres"), "[gd_resource format=3]\n");
  await writeFile(join(project, "project.godot"), 'config_version=5\n');
  await writeFile(
    join(project, "scripts/paths.gd"),
    'extends Node\nconst Dir = load("res://data")\nconst Inside = load("res://data/inside.tres")\n',
  );
  try {
    await symlink(outside, join(project, "escape"), "junction");
    await writeFile(
      join(project, "scripts/links.gd"),
      'extends Node\nconst Outside = load("res://escape/secret.txt")\n',
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EPERM") throw error;
  }

  const graph = await inspectResourceGraph(project);
  assert.ok(
    graph.warnings.some((warning) => warning.includes("res://data") && warning.includes("directory")),
    "directory references must be warned about",
  );
  assert.ok(!graph.nodes.some((node) => node.path === "res://data"), "directory references must not become nodes");
  assert.ok(graph.nodes.some((node) => node.path === "res://data/inside.tres"));
  assertGraphInvariants(graph);
});

test("inspectResourceGraph reports unreadable files as warnings instead of failing the scan", async (t) => {
  if (process.platform === "win32") {
    t.skip("Unix-style unreadable files are not enforced on Windows.");
    return;
  }
  const project = await mkdtemp(join(tmpdir(), "godomaster-graph-unreadable-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  await mkdir(join(project, "scripts"), { recursive: true });
  await writeFile(join(project, "project.godot"), 'config_version=5\n');
  const locked = join(project, "scripts", "locked.gd");
  await writeFile(locked, "extends Node\n");
  await chmod(locked, 0o000);
  t.after(async () => chmod(locked, 0o644));

  const graph = await inspectResourceGraph(project);
  assert.ok(graph.warnings.some((warning) => warning.includes("locked.gd")));
  assertGraphInvariants(graph);
});

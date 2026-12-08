// End-to-end verification for the resource graph budget and consistency work.
// Runs every check in fresh child processes against an external temp project.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { resourceGraphOutputSchema } from "../dist/schemas.js";
import { runGraph } from "./run-graph.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const mib = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
const results = [];

function record(name, passed, detail = "") {
  results.push({ name, passed, detail });
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

function checkInvariants(graph, label) {
  const errors = [];
  const must = (condition, message) => {
    if (!condition) errors.push(message);
  };
  must(graph.stats.nodeCount === graph.nodes.length, `nodeCount ${graph.stats.nodeCount} != nodes ${graph.nodes.length}`);
  must(graph.stats.edgeCount === graph.edges.length, `edgeCount ${graph.stats.edgeCount} != edges ${graph.edges.length}`);
  must(graph.stats.missingCount === graph.missing.length, "missingCount != missing length");
  must(graph.stats.cycleCount === graph.cycles.length, "cycleCount != cycles length");
  const referencedByTotal = graph.missing.reduce((sum, item) => sum + item.referencedBy.length, 0);
  must(
    graph.stats.missingReferenceCount === referencedByTotal,
    `missingReferenceCount ${graph.stats.missingReferenceCount} != referencedBy total ${referencedByTotal}`,
  );
  const missingEdgeReferenceTotal = graph.edges
    .filter((edge) => !edge.exists)
    .reduce((sum, edge) => sum + edge.referenceCount, 0);
  must(
    missingEdgeReferenceTotal === referencedByTotal,
    `missing edge referenceCount total ${missingEdgeReferenceTotal} != referencedBy total ${referencedByTotal}`,
  );
  const nodePaths = new Set(graph.nodes.map((node) => node.path));
  for (const edge of graph.edges) {
    must(nodePaths.has(edge.from), `${label}: edge.from not in nodes: ${edge.from}`);
    must(nodePaths.has(edge.to), `${label}: edge.to not in nodes: ${edge.to}`);
    must(edge.referenceCount >= 1, `${label}: non-positive referenceCount`);
  }
  const edgeKeys = new Set();
  for (const edge of graph.edges) {
    const key = `${edge.from}|${edge.to}|${edge.kind}`;
    must(!edgeKeys.has(key), `${label}: duplicate edge emitted: ${key}`);
    edgeKeys.add(key);
  }
  for (const item of graph.missing) {
    must(nodePaths.has(item.path), `${label}: missing path absent from nodes: ${item.path}`);
    const node = graph.nodes.find((candidate) => candidate.path === item.path);
    must(node && node.exists === false, `${label}: missing node not marked exists=false: ${item.path}`);
    const referenceKeys = new Set();
    for (const reference of item.referencedBy) {
      const key = `${reference.file}|${reference.line}|${reference.kind}`;
      must(!referenceKeys.has(key), `${label}: duplicate missing reference: ${key}`);
      referenceKeys.add(key);
    }
  }
  for (const cycle of graph.cycles) {
    for (const node of cycle) must(nodePaths.has(node), `${label}: cycle node absent: ${node}`);
    must(cycle[0] === cycle[cycle.length - 1], `${label}: cycle not closed`);
    must(new Set(cycle).size === cycle.length - 1, `${label}: cycle repeats members`);
  }
  must(graph.stats.truncated === (graph.stats.truncatedReasons.length > 0), `${label}: truncated flag/reasons mismatch`);
  for (const reason of graph.stats.truncatedReasons) {
    must(["file_limit_reached", "node_limit_reached", "edge_limit_reached"].includes(reason), `${label}: bad reason ${reason}`);
  }
  if (graph.stats.truncated) {
    must(graph.warnings.some((warning) => warning.includes("incomplete")), `${label}: no incompleteness warning`);
  }
  must(graph.stats.limits.files === 2000, `${label}: files limit not exposed`);
  must(graph.stats.limits.nodes >= graph.stats.nodeCount, `${label}: node budget exceeded`);
  must(graph.stats.limits.edges >= graph.stats.edgeCount, `${label}: edge budget exceeded`);
  // Zod schema (with the same schemaVersion wrapper the MCP server adds).
  resourceGraphOutputSchema.parse({ ...graph, schemaVersion: 1 });
  return errors;
}

async function makeProject(scriptCount, sceneCount) {
  const root = await mkdtemp(join(tmpdir(), "godomaster-verify-project-"));
  const output = execFileSync(
    process.execPath,
    [join(here, "make-project.mjs"), root, String(scriptCount), String(sceneCount)],
    { encoding: "utf8" },
  );
  return { root, meta: JSON.parse(output.trim().split(/\r?\n/).at(-1)) };
}

async function main() {
  const work = await mkdtemp(join(tmpdir(), "godomaster-verify-work-"));
  const project = await makeProject(1500, 495);
  console.log(`\nProject: ${project.root}`);
  console.log(`Eligible scanned files: ${project.meta.eligibleFiles}`);

  // ---- 1. Repeatability: four consecutive full runs ---------------------
  // An untimed warm-up absorbs one-off cold-start (JIT, filesystem cache,
  // antivirus scan) variance so timed runs reflect steady-state cost.
  console.log("\n== Repeatability (warm-up + 4 consecutive timed runs) ==");
  await runGraph(project.root);
  const runs = [];
  const timings = [];
  for (let i = 0; i < 4; i += 1) {
    const result = await runGraph(project.root);
    runs.push(result.graph);
    timings.push({ elapsedMs: result.elapsedMs, peakRssBytes: result.peakRssBytes });
  }
  const serialized = runs.map((graph) => JSON.stringify(graph));
  let stable = true;
  for (let i = 1; i < serialized.length; i += 1) {
    if (serialized[i] !== serialized[0]) {
      stable = false;
      break;
    }
  }
  record("four consecutive runs return byte-identical graphs", stable);

  // ---- 2. Consistency invariants on the large graph ---------------------
  console.log("\n== Consistency invariants ==");
  const largeGraph = runs[0];
  const largeErrors = checkInvariants(largeGraph, "large");
  record("large graph satisfies every node/edge/missing/cycle invariant", largeErrors.length === 0, largeErrors.join("; "));

  // ---- 3. File budget truncation ----------------------------------------
  console.log("\n== File budget ==");
  record(
    "file budget exhaustion is marked with file_limit_reached",
    largeGraph.stats.truncated && largeGraph.stats.truncatedReasons.includes("file_limit_reached"),
    `reasons=${largeGraph.stats.truncatedReasons.join(",")} filesScanned=${largeGraph.stats.filesScanned}`,
  );
  record(
    "filesScanned never exceeds the 2000 file budget",
    largeGraph.stats.filesScanned <= 2000,
    `filesScanned=${largeGraph.stats.filesScanned}`,
  );

  // ---- 4. Deduplication --------------------------------------------------
  console.log("\n== Deduplication ==");
  const sharedMissing = largeGraph.missing.find((item) => item.path === "res://missing/shared_missing.tres");
  const distinctSources = new Set((sharedMissing?.referencedBy ?? []).map((reference) => reference.file));
  record(
    "repeated references to one missing path merge while keeping distinct sources",
    Boolean(sharedMissing) && sharedMissing.referencedBy.length === distinctSources.size && distinctSources.size > 1,
    `sources=${distinctSources.size} references=${sharedMissing?.referencedBy.length ?? 0}`,
  );
  const maxReferenceCount = Math.max(...largeGraph.edges.map((edge) => edge.referenceCount));
  record(
    "repeated references collapse into one edge carrying referenceCount",
    maxReferenceCount > 1 && largeGraph.stats.edgeCount === largeGraph.edges.length,
    `maxReferenceCount=${maxReferenceCount}`,
  );

  // ---- 5. Warnings: directory, symlink, unreadable ----------------------
  // Checked on a complete, in-budget project: in the large project the file
  // budget can legitimately exclude these later-sorting files.
  console.log("\n== Complete small project ==");
  const small = await makeProject(12, 4);
  const complete = await runGraph(small.root, { maxNodes: 2_000, maxEdges: 10_000 });
  const completeErrors = checkInvariants(complete.graph, "complete");
  record(
    "small project completes without truncation and passes all invariants",
    complete.graph.stats.truncated === false &&
      complete.graph.stats.truncatedReasons.length === 0 &&
      completeErrors.length === 0,
    completeErrors.join("; "),
  );

  console.log("\n== Skipped inputs produce warnings, not failures ==");
  const smallWarningText = complete.graph.warnings.join("\n");
  record(
    "directory references are skipped with a warning and never become nodes",
    smallWarningText.includes("res://data") && smallWarningText.includes("directory") &&
      !complete.graph.nodes.some((node) => node.path === "res://data"),
  );
  if (small.meta.symlinkOk) {
    record(
      "symlink escapes are skipped with a warning",
      smallWarningText.includes("symbolic link") || smallWarningText.includes("escapes the allowed root"),
    );
  } else {
    record("symlink escapes are skipped with a warning (skipped: symlinks not permitted)", true, "environment cannot create symlinks");
  }
  if (small.meta.unreadableOk) {
    record(
      "unreadable files are reported as warnings without failing the run",
      smallWarningText.includes("no_read.gd"),
    );
  } else {
    record("unreadable files are reported as warnings without failing the run (skipped on Windows)", true, "chmod 000 is not enforced on Windows");
  }

  // ---- 6. Node budget in isolation --------------------------------------
  console.log("\n== Node budget ==");
  const nodeLimited = await runGraph(small.root, { maxNodes: 6, maxEdges: 10_000 });
  const nodeErrors = checkInvariants(nodeLimited.graph, "node-limit");
  record(
    "node limit triggers node_limit_reached first and the retained graph stays consistent",
    nodeLimited.graph.stats.truncated &&
      nodeLimited.graph.stats.truncatedReasons[0] === "node_limit_reached" &&
      nodeLimited.graph.stats.nodeCount <= 6 &&
      nodeErrors.length === 0,
    `${nodeErrors.join("; ")} reasons=${nodeLimited.graph.stats.truncatedReasons.join(",")}`,
  );

  // ---- 7. Edge budget in isolation --------------------------------------
  console.log("\n== Edge budget ==");
  const edgeLimited = await runGraph(small.root, { maxNodes: 2_000, maxEdges: 5 });
  const edgeErrors = checkInvariants(edgeLimited.graph, "edge-limit");
  record(
    "edge limit triggers edge_limit_reached first and the retained graph stays consistent",
    edgeLimited.graph.stats.truncated &&
      edgeLimited.graph.stats.truncatedReasons[0] === "edge_limit_reached" &&
      edgeLimited.graph.stats.edgeCount <= 5 &&
      edgeErrors.length === 0,
    `${edgeErrors.join("; ")} reasons=${edgeLimited.graph.stats.truncatedReasons.join(",")}`,
  );

  // ---- 9. Cycles stay inside the retained graph -------------------------
  console.log("\n== Cycles ==");
  const cycleOk = largeGraph.cycles.every((cycle) =>
    cycle.every((node) => largeGraph.nodes.some((candidate) => candidate.path === node)),
  );
  record("every cycle references only included nodes", cycleOk, `cycles=${largeGraph.stats.cycleCount}`);

  // ---- 10. Performance and memory ---------------------------------------
  console.log("\n== Performance and memory ==");
  const elapsed = timings.map((timing) => timing.elapsedMs);
  const rssPeak = Math.max(...timings.map((timing) => timing.peakRssBytes));
  for (let i = 0; i < elapsed.length; i += 1) {
    console.log(`  run ${i + 1}: ${elapsed[i].toFixed(0)} ms, peak RSS ${mib(timings[i].peakRssBytes)}`);
  }
  record(
    "each run on the ~2000-file project finishes within 20 s",
    elapsed.every((value) => value < 20_000),
    `max=${Math.max(...elapsed).toFixed(0)} ms`,
  );
  record(
    "peak RSS stays under the 512 MiB budget",
    rssPeak < 512 * 1024 * 1024,
    `peak=${mib(rssPeak)}`,
  );
  // Deduplication growth invariant: two projects with the same unique
  // dependencies but very different raw-reference volumes must keep the same
  // node/edge counts (memory must not scale with duplicate references).
  const dupRoot = await mkdtemp(join(tmpdir(), "godomaster-verify-dup-"));
  await mkdir(join(dupRoot, "data"), { recursive: true });
  await writeFile(join(dupRoot, "project.godot"), 'config_version=5\n');
  await writeFile(join(dupRoot, "data", "a.tres"), "[gd_resource format=3]\n");
  await writeFile(join(dupRoot, "data", "b.tres"), "[gd_resource format=3]\n");
  const writeDupScript = async (repeats) => {
    const lines = ["extends Node"];
    for (let i = 0; i < repeats; i += 1) {
      lines.push(`const A${i} = preload("res://data/a.tres")`);
      lines.push(`const B${i} = load("res://data/b.tres")`);
    }
    await writeFile(join(dupRoot, "dup.gd"), lines.join("\n"));
  };
  await writeDupScript(5);
  const fewDuplicates = await runGraph(dupRoot);
  await writeDupScript(500);
  const manyDuplicates = await runGraph(dupRoot);
  const fewRaw = fewDuplicates.graph.edges.reduce((sum, edge) => sum + edge.referenceCount, 0);
  const manyRaw = manyDuplicates.graph.edges.reduce((sum, edge) => sum + edge.referenceCount, 0);
  record(
    "edge count does not grow linearly with repeated references",
    manyRaw > fewRaw * 50 &&
      manyDuplicates.graph.stats.edgeCount === fewDuplicates.graph.stats.edgeCount &&
      manyDuplicates.graph.stats.nodeCount === fewDuplicates.graph.stats.nodeCount,
    `rawReferences ${fewRaw} -> ${manyRaw}, uniqueEdges=${manyDuplicates.graph.stats.edgeCount}`,
  );
  record(
    "higher duplicate volume adds no peak memory beyond the bounded graph",
    manyDuplicates.peakRssBytes < 128 * 1024 * 1024,
    `peak=${mib(manyDuplicates.peakRssBytes)}`,
  );
  await rm(dupRoot, { recursive: true, force: true });

  if (project.meta.outside) await rm(project.meta.outside, { recursive: true, force: true });
  if (small.meta.outside) await rm(small.meta.outside, { recursive: true, force: true });
  await rm(project.root, { recursive: true, force: true });
  await rm(small.root, { recursive: true, force: true });
  await rm(work, { recursive: true, force: true });

  const failed = results.filter((item) => !item.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

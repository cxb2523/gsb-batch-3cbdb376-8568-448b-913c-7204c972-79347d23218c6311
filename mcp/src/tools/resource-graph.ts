import { lstat } from "node:fs/promises";
import { extname } from "node:path";
import { GodoMasterError } from "../errors.js";
import { findProjectSetting, parseProjectConfig } from "../index/project-config.js";
import {
  comparisonPath,
  displayPath,
  readTextFile,
  resolveSafePath,
  walkTextFiles,
} from "../lib/safe-fs.js";

const MAX_GRAPH_FILES = 2_000;
const MAX_GRAPH_NODES = 2_000;
const MAX_GRAPH_EDGES = 10_000;
const MAX_GRAPH_CYCLES = 20;

export const RESOURCE_GRAPH_LIMIT_REASONS = [
  "file_limit_reached",
  "node_limit_reached",
  "edge_limit_reached",
] as const;
export type ResourceGraphLimitReason = (typeof RESOURCE_GRAPH_LIMIT_REASONS)[number];

export type ResourceGraphNodeKind = "config" | "scene" | "resource" | "script" | "shader" | "missing" | "other";
export type ResourceGraphEdgeKind = "main_scene" | "autoload" | "ext_resource" | "preload" | "load" | "export_file";

export interface ResourceGraphInput {
  maxNodes?: number | undefined;
  maxEdges?: number | undefined;
}

export interface ResourceGraphOutput {
  projectRoot: string;
  roots: Array<{ path: string; kind: "main_scene" | "autoload" }>;
  nodes: Array<{ path: string; kind: ResourceGraphNodeKind; exists: boolean }>;
  edges: Array<{
    from: string;
    to: string;
    kind: ResourceGraphEdgeKind;
    file: string;
    line: number;
    exists: boolean;
    referenceCount: number;
  }>;
  missing: Array<{ path: string; referencedBy: Array<{ file: string; line: number; kind: ResourceGraphEdgeKind }> }>;
  cycles: string[][];
  stats: {
    filesScanned: number;
    nodeCount: number;
    edgeCount: number;
    missingCount: number;
    missingReferenceCount: number;
    cycleCount: number;
    truncated: boolean;
    truncatedReasons: ResourceGraphLimitReason[];
    limits: { files: number; nodes: number; edges: number };
  };
  warnings: string[];
  limitations: string[];
}

interface NodeRecord {
  path: string;
  kind: ResourceGraphNodeKind;
  exists: boolean;
}

interface StoredEdge {
  from: string;
  to: string;
  kind: ResourceGraphEdgeKind;
  file: string;
  line: number;
  exists: boolean;
  referenceCount: number;
}

interface MissingReference {
  file: string;
  line: number;
  kind: ResourceGraphEdgeKind;
}

interface MissingRecord {
  path: string;
  references: Map<string, MissingReference>;
}

function resourceKind(path: string): ResourceGraphNodeKind {
  const extension = extname(path).toLowerCase();
  if (extension === ".godot") return "config";
  if (extension === ".tscn") return "scene";
  if (extension === ".tres") return "resource";
  if (extension === ".gd") return "script";
  if (extension === ".gdshader" || extension === ".shader") return "shader";
  return "other";
}

function normalizeResourcePath(path: string): string {
  return path.startsWith("res://") ? path.slice("res://".length) : path;
}

function resourceName(relativePath: string): string {
  return `res://${relativePath.replace(/\\/g, "/")}`;
}

function comparePaths(left: string, right: string): number {
  return comparisonPath(left).localeCompare(comparisonPath(right));
}

function maskGdscript(content: string): string[] {
  const lines = content.split(/\r?\n/);
  return lines.map((line) => {
    let quote = "";
    let escaped = false;
    let result = "";
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index] ?? "";
      if (quote) {
        result += character;
        if (escaped) {
          escaped = false;
        } else if (character === "\\") {
          escaped = true;
        } else if (character === quote) {
          quote = "";
        }
        continue;
      }
      if (character === '"' || character === "'") {
        quote = character;
        result += character;
        continue;
      }
      if (character === "#") break;
      result += character;
    }
    return result;
  });
}

interface PendingEdge {
  from: string;
  to: string;
  kind: ResourceGraphEdgeKind;
  file: string;
  line: number;
}

function* extractEdges(file: string, content: string): Generator<PendingEdge> {
  const relative = normalizeResourcePath(file);
  const source = resourceName(relative);
  const extension = extname(relative).toLowerCase();
  if (extension === ".tscn" || extension === ".tres") {
    const lines = content.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      if (!/^\s*\[ext_resource\b/.test(line)) continue;
      const match = line.match(/\bpath\s*=\s*["']([^"']+)["']/);
      if (match?.[1]) {
        yield { from: source, to: match[1], kind: "ext_resource", file: relative, line: index + 1 };
      }
    }
  } else if (extension === ".gd") {
    const lines = maskGdscript(content);
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      for (const match of line.matchAll(/\b(?:preload|load|ResourceLoader\s*\.\s*load)\s*\(\s*["'](res:\/\/[^"']+)["']/g)) {
        const target = match[1];
        if (!target) continue;
        const kind: ResourceGraphEdgeKind = match[0].includes("preload") ? "preload" : "load";
        yield { from: source, to: target, kind, file: relative, line: index + 1 };
      }
      for (const match of line.matchAll(/@export_file(?:_var)?\s*\(\s*["'](res:\/\/[^"']+)["']/g)) {
        if (match[1]) yield { from: source, to: match[1], kind: "export_file", file: relative, line: index + 1 };
      }
    }
  }
}

type ReferenceStatus = "file" | "missing" | "skipped";

interface Classification {
  status: ReferenceStatus;
  reason?: string;
}

async function classifyReference(root: string, reference: string): Promise<Classification> {
  if (!reference.startsWith("res://")) {
    return { status: "skipped", reason: "uses a non-res:// path and was not resolved" };
  }
  let safePath: string;
  try {
    safePath = await resolveSafePath(root, reference.slice("res://".length));
  } catch (error) {
    if (error instanceof GodoMasterError && error.code === "NOT_FOUND") {
      return { status: "missing" };
    }
    const reason = error instanceof Error ? error.message : String(error);
    return { status: "skipped", reason };
  }
  let stats;
  try {
    stats = await lstat(safePath);
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
    if (code === "ENOENT" || code === "ENOTDIR") return { status: "missing" };
    return { status: "skipped", reason: error instanceof Error ? error.message : String(error) };
  }
  if (stats.isDirectory()) {
    return { status: "skipped", reason: "points to a directory, not a resource file" };
  }
  if (!stats.isFile()) {
    return { status: "skipped", reason: "is not a regular file" };
  }
  return { status: "file" };
}

function findCycles(
  nodeKeys: string[],
  adjacency: Map<string, Set<string>>,
  displayPathByKey: Map<string, string>,
  limit: number,
): string[][] {
  const state = new Map<string, "visiting" | "done">();
  const stack: string[] = [];
  const cycles: string[][] = [];
  const seen = new Set<string>();
  const compareKeys = (left: string, right: string): number => left.localeCompare(right);

  const visit = (node: string): void => {
    state.set(node, "visiting");
    stack.push(node);
    const targets = adjacency.get(node);
    if (targets) {
      for (const target of [...targets].sort(compareKeys)) {
        if (cycles.length >= limit) break;
        const targetState = state.get(target);
        if (targetState === "visiting") {
          const start = stack.indexOf(target);
          if (start >= 0) {
            const members = stack.slice(start);
            const identity = [...members].sort(compareKeys).join("|");
            if (!seen.has(identity)) {
              seen.add(identity);
              let minIndex = 0;
              members.forEach((member, index) => {
                if (compareKeys(member, members[minIndex] ?? member) < 0) minIndex = index;
              });
              const rotated = [...members.slice(minIndex), ...members.slice(0, minIndex)];
              const closed = [...rotated, rotated[0] ?? node];
              cycles.push(closed.map((key) => displayPathByKey.get(key) ?? key));
            }
          }
        } else if (!targetState) {
          visit(target);
        }
      }
    }
    stack.pop();
    state.set(node, "done");
  };

  for (const node of nodeKeys) {
    if (cycles.length >= limit) break;
    if (!state.has(node)) visit(node);
  }
  return cycles;
}

export async function inspectResourceGraph(
  projectRoot: string,
  input: ResourceGraphInput = {},
): Promise<ResourceGraphOutput> {
  const safeRoot = await resolveSafePath(projectRoot, ".");
  const maxNodes = Math.min(MAX_GRAPH_NODES, Math.max(1, Math.floor(input.maxNodes ?? 500)));
  const maxEdges = Math.min(MAX_GRAPH_EDGES, Math.max(1, Math.floor(input.maxEdges ?? 2_000)));
  const nodes = new Map<string, NodeRecord>();
  const edgeMap = new Map<string, StoredEdge>();
  const missing = new Map<string, MissingRecord>();
  const roots: ResourceGraphOutput["roots"] = [];
  const warnings: string[] = [];
  const limitReasons: ResourceGraphLimitReason[] = [];
  const seenLimitReasons = new Set<ResourceGraphLimitReason>();
  const classificationCache = new Map<string, Classification>();
  const skippedReferenceWarnings = new Set<string>();
  let filesScanned = 0;

  const markLimit = (reason: ResourceGraphLimitReason): void => {
    if (!seenLimitReasons.has(reason)) {
      seenLimitReasons.add(reason);
      limitReasons.push(reason);
    }
  };

  const addNode = (path: string, exists: boolean, kind?: ResourceGraphNodeKind): boolean => {
    const key = comparisonPath(path);
    const current = nodes.get(key);
    if (current) {
      if (exists) {
        current.exists = true;
        if (current.kind === "missing") current.kind = resourceKind(path);
      }
      return true;
    }
    if (nodes.size >= maxNodes) {
      markLimit("node_limit_reached");
      return false;
    }
    nodes.set(key, { path, kind: kind ?? (exists ? resourceKind(path) : "missing"), exists });
    return true;
  };

  const recordMissingReference = (edge: PendingEdge): void => {
    const toKey = comparisonPath(edge.to);
    const record = missing.get(toKey) ?? { path: edge.to, references: new Map<string, MissingReference>() };
    // Edges collapse by (from, to, kind), but missing sources are tracked at
    // the reference-site granularity (file, line, kind) so every distinct
    // call site pointing at the same missing path is retained.
    const referenceKey = `${edge.file}|${edge.line}|${edge.kind}`;
    if (!record.references.has(referenceKey)) {
      record.references.set(referenceKey, { file: edge.file, line: edge.line, kind: edge.kind });
    }
    missing.set(toKey, record);
  };

  const addEdge = (edge: PendingEdge, exists: boolean): boolean => {
    const fromKey = comparisonPath(edge.from);
    const toKey = comparisonPath(edge.to);
    const edgeKey = `${fromKey}|${toKey}|${edge.kind}`;
    const existing = edgeMap.get(edgeKey);
    if (existing) {
      existing.referenceCount += 1;
      if (!exists) recordMissingReference(edge);
      return true;
    }
    if (edgeMap.size >= maxEdges) {
      markLimit("edge_limit_reached");
      return false;
    }
    const newNodeCount = (nodes.has(fromKey) ? 0 : 1) + (nodes.has(toKey) ? 0 : 1);
    if (nodes.size + newNodeCount > maxNodes) {
      markLimit("node_limit_reached");
      return false;
    }
    if (!addNode(edge.from, true)) return false;
    if (!addNode(edge.to, exists)) return false;
    edgeMap.set(edgeKey, { ...edge, exists, referenceCount: 1 });
    if (!exists) recordMissingReference(edge);
    return true;
  };

  const classifyCached = async (reference: string): Promise<Classification> => {
    const key = comparisonPath(reference);
    const cached = classificationCache.get(key);
    if (cached) return cached;
    const classification = await classifyReference(safeRoot, reference);
    classificationCache.set(key, classification);
    return classification;
  };

  const warnSkippedReference = (reference: string, classification: Classification): void => {
    if (classification.status !== "skipped" || !classification.reason) return;
    const message = `Reference ${reference} was skipped: ${classification.reason}.`;
    if (!skippedReferenceWarnings.has(message)) {
      skippedReferenceWarnings.add(message);
      warnings.push(message);
    }
  };

  const processEdge = async (edge: PendingEdge): Promise<boolean> => {
    const classification = await classifyCached(edge.to);
    if (classification.status === "skipped") {
      warnSkippedReference(edge.to, classification);
      return false;
    }
    return addEdge(edge, classification.status === "file");
  };

  let projectSettings: ReturnType<typeof parseProjectConfig> = [];
  try {
    const projectRecord = await readTextFile(safeRoot, "project.godot", 1024 * 1024);
    filesScanned += 1;
    addNode("res://project.godot", true, "config");
    projectSettings = parseProjectConfig(projectRecord.content);
  } catch (error) {
    warnings.push(
      `Skipped project.godot: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  const mainScene = findProjectSetting(projectSettings, "application", "run/main_scene");
  if (mainScene?.value) {
    const pending: PendingEdge = {
      from: "res://project.godot",
      to: mainScene.value,
      kind: "main_scene",
      file: "project.godot",
      line: mainScene.line,
    };
    const classification = await classifyCached(mainScene.value);
    if (classification.status === "skipped") {
      warnSkippedReference(mainScene.value, classification);
    } else if (addEdge(pending, classification.status === "file")) {
      roots.push({ path: mainScene.value, kind: "main_scene" });
    }
  }
  for (const setting of projectSettings.filter((item) => item.section === "autoload")) {
    const reference = setting.value.replace(/^\*/, "");
    if (!reference.startsWith("res://")) {
      warnings.push(`Autoload ${setting.key} uses a non-res:// path and was not resolved.`);
      continue;
    }
    const pending: PendingEdge = {
      from: "res://project.godot",
      to: reference,
      kind: "autoload",
      file: "project.godot",
      line: setting.line,
    };
    const classification = await classifyCached(reference);
    if (classification.status === "skipped") {
      warnSkippedReference(reference, classification);
      continue;
    }
    if (addEdge(pending, classification.status === "file")) {
      roots.push({ path: reference, kind: "autoload" });
    }
  }

  const walked = await walkTextFiles(safeRoot, {
    maxFiles: MAX_GRAPH_FILES,
    extensions: new Set(["tscn", "tres", "gd", "gdshader", "shader", "godot"]),
  });
  if (walked.truncated) markLimit("file_limit_reached");
  warnings.push(...walked.warnings);

  for (const path of walked.files) {
    const relative = displayPath(safeRoot, path);
    if (relative === "project.godot") continue;
    let record;
    try {
      record = await readTextFile(safeRoot, relative, 1024 * 1024);
    } catch (error) {
      warnings.push(`Skipped ${relative}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    filesScanned += 1;
    const source = resourceName(relative);
    addNode(source, true);
    for (const edge of extractEdges(relative, record.content)) {
      await processEdge(edge);
    }
  }

  const adjacency = new Map<string, Set<string>>();
  const sortedEdges = [...edgeMap.values()].sort((left, right) => {
    const fileOrder = comparePaths(left.file, right.file);
    if (fileOrder !== 0) return fileOrder;
    if (left.line !== right.line) return left.line - right.line;
    const kindOrder = left.kind.localeCompare(right.kind);
    if (kindOrder !== 0) return kindOrder;
    const fromOrder = comparePaths(left.from, right.from);
    if (fromOrder !== 0) return fromOrder;
    return comparePaths(left.to, right.to);
  });
  for (const edge of sortedEdges) {
    const fromKey = comparisonPath(edge.from);
    const toKey = comparisonPath(edge.to);
    const targets = adjacency.get(fromKey) ?? new Set<string>();
    targets.add(toKey);
    adjacency.set(fromKey, targets);
  }
  const sortedNodeKeys = [...nodes.keys()].sort((left, right) => left.localeCompare(right));
  const displayPathByKey = new Map<string, string>();
  for (const [key, record] of nodes) displayPathByKey.set(key, record.path);
  const cycles = findCycles(sortedNodeKeys, adjacency, displayPathByKey, MAX_GRAPH_CYCLES);

  const missingList = [...missing.values()]
    .map((record) => ({
      path: record.path,
      referencedBy: [...record.references.values()].sort((left, right) => {
        const fileOrder = comparePaths(left.file, right.file);
        if (fileOrder !== 0) return fileOrder;
        if (left.line !== right.line) return left.line - right.line;
        return left.kind.localeCompare(right.kind);
      }),
    }))
    .sort((left, right) => comparePaths(left.path, right.path));
  const missingReferenceCount = missingList.reduce((total, item) => total + item.referencedBy.length, 0);

  const truncated = limitReasons.length > 0;
  const limitLabels: Record<ResourceGraphLimitReason, string> = {
    file_limit_reached: `file budget of ${MAX_GRAPH_FILES} scanned file(s)`,
    node_limit_reached: `node budget of ${maxNodes} node(s)`,
    edge_limit_reached: `edge budget of ${maxEdges} unique edge(s)`,
  };
  if (truncated) {
    warnings.push(
      `Resource graph results are incomplete. Exhausted budget(s) in trigger order: ${
        limitReasons.map((reason) => limitLabels[reason]).join("; ")
      }. Nodes, edges, missing references, and cycles only describe the retained graph.`,
    );
  }
  if (missingList.length > 0) {
    warnings.push(
      `${missingList.length} referenced resource path(s) were not found across ${missingReferenceCount} reference(s).`,
    );
  }

  return {
    projectRoot: safeRoot,
    roots: [...roots].sort((left, right) => {
      const kindOrder = left.kind.localeCompare(right.kind);
      if (kindOrder !== 0) return kindOrder;
      return comparePaths(left.path, right.path);
    }),
    nodes: sortedNodeKeys.map((key) => {
      const record = nodes.get(key);
      return { path: record?.path ?? key, kind: record?.kind ?? "other", exists: record?.exists ?? false };
    }),
    edges: sortedEdges,
    missing: missingList,
    cycles,
    stats: {
      filesScanned,
      nodeCount: nodes.size,
      edgeCount: edgeMap.size,
      missingCount: missingList.length,
      missingReferenceCount,
      cycleCount: cycles.length,
      truncated,
      truncatedReasons: limitReasons,
      limits: { files: MAX_GRAPH_FILES, nodes: maxNodes, edges: maxEdges },
    },
    warnings,
    limitations: [
      "The graph is built from statically readable ext_resource and GDScript preload/load literals.",
      "Dynamic paths, computed paths, imported binary resources, and C# scripts are not fully modeled.",
      "A complete graph does not prove Godot import, parse, runtime, test, or export success.",
      "When stats.truncated is true, stats.truncatedReasons lists exhausted budgets in trigger order (file_limit_reached, node_limit_reached, edge_limit_reached); nodes, edges, missing entries, and cycles describe only the retained, internally consistent portion of the graph.",
      "Repeated references to the same target are collapsed into one edge with referenceCount; repeated references to the same missing path are merged in missing[].referencedBy.",
    ],
  };
}

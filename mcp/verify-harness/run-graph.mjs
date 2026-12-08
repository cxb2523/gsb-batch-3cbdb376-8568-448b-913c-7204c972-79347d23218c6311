// Runs inspectResourceGraph in a fresh process, returning the graph plus
// wall-clock duration and the child's peak resident memory (cross-platform).
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import process from "node:process";

const here = dirname(fileURLToPath(import.meta.url));
const runner = join(here, "graph-runner.mjs");

export function runGraph(projectDir, options = {}) {
  return new Promise((resolve, reject) => {
    const args = [runner, projectDir];
    if (options.maxNodes !== undefined) args.push("--max-nodes", String(options.maxNodes));
    if (options.maxEdges !== undefined) args.push("--max-edges", String(options.maxEdges));
    const child = spawn(process.execPath, ["--max-old-space-size=512", ...args], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const startedAt = process.hrtime.bigint();
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", async (code) => {
      const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      if (code !== 0) {
        reject(new Error(`graph runner exited ${code}\n${stderr}`));
        return;
      }
      let payload;
      try {
        payload = JSON.parse(stdout);
      } catch (error) {
        reject(new Error(`could not parse runner output: ${error.message}\n${stdout.slice(0, 500)}`));
        return;
      }
      resolve({
        graph: payload.graph,
        elapsedMs,
        peakRssBytes: payload.peakRssBytes,
        heapStats: payload.heapStats,
      });
    });
  });
}

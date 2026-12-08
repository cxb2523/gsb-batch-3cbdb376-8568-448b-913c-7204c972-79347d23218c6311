// Child-process entry: build the graph once, emit { graph, peakRssBytes, heapStats }.
import { inspectResourceGraph } from "../dist/tools/resource-graph.js";

const projectDir = process.argv[2];
if (!projectDir) {
  console.error("usage: node graph-runner.mjs <projectDir> [--max-nodes N] [--max-edges N]");
  process.exit(2);
}
const options = {};
for (let index = 3; index < process.argv.length; index += 1) {
  if (process.argv[index] === "--max-nodes") {
    options.maxNodes = Number(process.argv[++index]);
  } else if (process.argv[index] === "--max-edges") {
    options.maxEdges = Number(process.argv[++index]);
  }
}

const samples = [];
let peakRssBytes = process.memoryUsage.rss();
const sampler = setInterval(() => {
  const usage = process.memoryUsage();
  samples.push(usage.rss);
  peakRssBytes = Math.max(peakRssBytes, usage.rss);
}, 25);

try {
  const graph = await inspectResourceGraph(projectDir, options);
  clearInterval(sampler);
  const finalUsage = process.memoryUsage();
  peakRssBytes = Math.max(peakRssBytes, finalUsage.rss);
  process.stdout.write(JSON.stringify({
    graph,
    peakRssBytes,
    heapStats: {
      rssBytes: finalUsage.rss,
      heapUsedBytes: finalUsage.heapUsed,
      heapTotalBytes: finalUsage.heapTotal,
      externalBytes: finalUsage.external,
    },
  }));
} catch (error) {
  clearInterval(sampler);
  console.error(error instanceof Error ? error.stack : String(error));
  process.exit(1);
}

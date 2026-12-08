#!/usr/bin/env bash
# Repeatedly run the RenderBatchPool load/move/unload endurance suite to verify
# that instance counts stay truthful and batch/GPU resources do not accumulate.
#
# Usage (from repo root):
#   bash scripts/stress-batch-lifecycle.sh [iterations]
#
# Each iteration is a fresh vitest process, so reproducibility across runs is
# checked as well as stability within the 30 in-process cycles per iteration.
set -euo pipefail

cd "$(dirname "$0")/.."
ITERATIONS="${1:-5}"

if command -v node >/dev/null 2>&1; then
    NPM_BIN="npm"
elif [ -x "/c/Program Files/nodejs/npm.cmd" ]; then
    NPM_BIN="/c/Program Files/nodejs/npm.cmd"
else
    echo "node/npm not found on PATH" >&2
    exit 1
fi

for i in $(seq 1 "$ITERATIONS"); do
    echo "================ batch-lifecycle stress iteration $i/$ITERATIONS ================"
    "$NPM_BIN" exec --no -- vitest run test/batchLifecycle.endurance.test.ts test/renderBatchPool.test.ts
done

echo "All $ITERATIONS stress iterations completed: no resource accumulation detected."

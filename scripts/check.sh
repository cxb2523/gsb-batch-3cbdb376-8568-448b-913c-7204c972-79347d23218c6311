#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
sh scripts/slot.sh cargo test --locked -p glass-core
sh scripts/slot.sh cargo run --locked -p glass-core --example layouts -- --check
python3 scripts/gen-shader.py --check

#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
rustup target add wasm32-unknown-unknown
for variant in orb orb-scene; do
 feature=orb-web
 name=goo_core
 if [ "$variant" = orb-scene ]; then feature=orb-scene-web; name=nested_scene; fi
 cargo rustc --locked -p glass-core --profile release-goo --target wasm32-unknown-unknown --no-default-features --features "$feature" --lib --crate-type cdylib
 "${WASM_BINDGEN:-wasm-bindgen}" --target web --out-dir "crates/glass-core/bindings/$variant" --out-name "$name" target/wasm32-unknown-unknown/release-goo/goo_core.wasm
done
cargo run --locked -p glass-core --example layouts
python3 scripts/gen-shader.py

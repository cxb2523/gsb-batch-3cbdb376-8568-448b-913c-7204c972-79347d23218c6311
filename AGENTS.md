# Glass Shader

Keep the approved appearance and interaction intact. The npm package and this repository are public.
Rust owns motion, geometry, material parameters and simulation. Hosts draw and provide input, pixels and clocks.
Use factories and source/backend adapters, with side effects at the edges. Reuse maintained libraries for machinery.

`crates/glass-core/shaders/orb.h` is the canonical glass shader; `scripts/gen-shader.py` generates GLSL.
Rust layouts generate web/Swift layouts. Never hand-edit generated bindings or duplicate their offsets.
The Goop native integration remains separate from the standalone Rust/web engine.

Run compiles through `scripts/slot.sh`. `npm run check` checks the focused numerical contracts
and generated files. Use `npm run wasm` only for core changes; `npm run build` bundles the web demos.
Do not run broad checks or ship during visual iteration. Verify actual visible playback before claiming FPS.
Keep the original Goop checkout, Downloads recordings and unrelated processes intact.

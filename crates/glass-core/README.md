# Portable glass core

Owns elastic lens geometry, hit testing, optical controls, and the optional contained-bubble
simulation. This is the glass-only extraction of goo-core; there is no Goop application/runtime dependency.

`orb::DistanceField` converts host-rasterized alpha into distance and shading normals; `Orb` uses
that field for custom-outline hit testing and deformation. The distance transform comes from
`sdf_glyph_renderer` with native font dependencies disabled. `orb::lattice` supplies bounded,
static cells for the recursive instancing study; the host owns its camera and draw calls.

Start in `src/orb`. `orb-web` exports the small lens WASM, while `orb-scene-web` adds Rapier and
FastNoiseLite. Native Rust callers use the same types. `src/layout` generates the numeric layouts
read by hosts; `shaders/orb.h` is shared between GLSL and Metal. Web rendering belongs in
[`www/goo`](../../../www/goo/README.md); the existing Swift adapter is in
[`integrations/goop`](../../../integrations/goop/README.md).

From the repository root, `npm run wasm` regenerates both WASM artifacts and host layouts.
`npm run check` exercises spring refresh-rate invariance and nested containment, area preservation,
pauses and stalled clocks. The generated JS/WASM basenames retain `goo_core` for compatibility.

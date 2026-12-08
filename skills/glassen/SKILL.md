---
name: glassen
description: Integrate Glassen elastic glass lenses, custom shapes, shared surfaces or CRT composition in an application. Install the glassen package from npm.
---

# Glassen

Read the package README and PORTING.md before implementing a host. Public docs: https://glassen.mintlify.site.

- Use `glassen` factories or `glassen/react` components. Multiple lenses share `createGlassSurface` or `GlassSurface`.
- Load `glassen/style.css`. Initialize `glassen/wasm/goo_core_bg.wasm` through `initGlass` when the bundler relocates assets; Vite supports the `?url` import suffix. Mount only in a browser lifecycle hook.
- Supply pixels explicitly. Children are painted live with HTML-in-Canvas where the browser supports it (`capture`, `glassen/html`) and use DOM snapshots elsewhere; a lens does not capture the underlying page. Animated sources use canvas sampling or a context-local GPU renderer.
- Rust owns motion, geometry and appearance. Hosts own pixels, input, clocks and drawing. Do not duplicate core policy or generated layouts.
- Reuse sources and shapes. Change source versions when pixels change; use the same WebGL context for GPU chains. Texture RGB is display-encoded and premultiplied; GPU UVs start at the bottom left.
- `createCRTSource` from `glassen/crt` requires crt-shader 1.1.0+. CRT runs beneath the glass and outputs opaque black-matte RGB.
- Destroy mounts before their shared sources/shapes. Surfaces dispose created source renderers; they do not destroy caller-owned source objects. Dispose methods are idempotent.
- `zIndex` controls paint order, not DOM hit stacking. Keep both aligned. Command-drag movement calls `onMove` with incremental damped CSS pixels; the host positions the element.
- Keep semantic text/controls in DOM and provide keyboard focus for interactive vanilla lenses. Respect reduced motion.
- Verify the actual packed install, mounted rendering, source updates and teardown. CPU submission time and offline 60fps recordings do not prove presented FPS.
- Three.js demos are not exported adapters. Native sources still require Goop's bridge; no standalone Swift/iOS or WebGPU backend is supplied. Nested rendering is the included composition, not a general scene graph API.

Use the smallest entry point that owns the task. Keep optional React, CRT and nested physics out of consumers that do not need them.

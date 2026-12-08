# Glass on the web

`orb.html` is the playground; `orb-nested.html` runs the live nested scene. Run
`npm run dev` at the repository root. The standalone APIs are in `orb.js` and
`orb/nested.js`; their React adapters retain the existing `GoopOrb` and `NestedOrbs` names.

`veil.html` is the white-flow study. `orb/veil-scene.js` draws two shared point grids with
Three.js feedback and bloom passes. The continuous sheet field lives in
`crates/glass-core/shaders/veil.h`; the existing shader generator produces its browser source.
`orb/three-orb-pass.js` adapts the canonical glass shader and Rust spring to the composer's
completed texture, after display color conversion. The veil uses contained source coordinates, so its artwork moves with the lens. The canonical
elastic field bounds the source with a soft outer veil and stronger, periodic wisps beyond the edge.
The adapter also supports stationary scene-backdrop coordinates. Both modes avoid CPU
readback or a second canvas. It reuses `attachInput` with a supplied
slot rectangle; dragging outside the lens belongs to OrbitControls. These Three.js adapters
are local studies, not package exports.

```tsx
import { GoopOrb, OrbContent, OrbSurface } from './www/goo/orb-react'

<OrbSurface style={{ minHeight: '100vh' }}>
  <OrbContent size={700} source={cat} />
  <GoopOrb size={700} appearance="dark" style={{ position: 'absolute', left: 0, top: 0 }} />
  <GoopOrb size={58} appearance="dark" source={cat} interactive={false} />
  <GoopOrb appearance="light"><button onClick={increment}>{count}</button></GoopOrb>
</OrbSurface>
```

Create `cat` with `createHomepageCatSource()` from `orb.js` in an effect, and call its
`destroy()` in the effect's cleanup. Reusing the source shares one homepage runtime and one
texture across the surface. `cat.update({ mood: 'happy', scale: 1 })` updates every instance;
create separate sources for independent faces. The source serializes the homepage's live SVG,
including its stage transforms and marks, without walking every node's computed styles.
Its isolated same-origin iframe owns the homepage timers and listeners. Page-wide confetti
sheets stay hidden. `src` can point to another deployment of `landing/public/cat-frame.html`;
serve that directory's sibling assets together. The cat is not bundled into the lens WASM.

`OrbSurface` owns one WebGL 2 context and one display-clock callback. Each `GoopOrb` registers
its DOM rectangle and retains its own Rust spring. Glass quads are instanced in paint order;
identical sources share uploads and mipmaps, and distinct sources batch within the GPU's
texture-unit limit. Without a surface, a `GoopOrb` owns a standalone canvas. Plain JavaScript
uses `createOrbSurface(canvas).then(surface => surface.add(element, options))` or
`createOrb(canvas, options)`. Call each mount's `destroy()` when it leaves the page.

`OrbContent` places artwork independently of the glass. A source-free `GoopOrb` on the same
surface samples all of that artwork in surface coordinates, so translating a lens leaves the
cats in place and refracts whichever content it crosses. Plain JavaScript registers content
with `surface.addContent(element, { source })`. The surface caches this content in a GPU
texture and redraws it only when artwork or layout changes; glass movement alone
does not invalidate it. Giving `GoopOrb`
its own `source` or `children` still provides content attached to that lens. `OrbContent`
supports the same DOM children adapter and needs an `OrbSurface`.

`appearance` accepts `light`, `dark`, or `system`. `refraction`, `dispersion`, `shadow`, and
`highlights` update Rust optical configuration without replacing the spring. Omitting a
control selects its core default. `interactive={false}` disables pulling. Dragging and arrow
keys stretch by default. Hold Command before dragging, or use Command-arrow keys, to call
`onMove(delta, element)` on the display clock after Rust damps the movement. This leaves the stretch spring alone. The pointer gesture stays fixed
until release, even if Command changes mid-drag. Update the element's CSS `translate` directly during a drag; routing each
pointer sample through React state adds unnecessary renders. Movement preserves the grab offset
and does not steer the content's gaze while held.
The playground keeps CPU submission time and texture memory in its footer. Leva controls
instance count, size, optics and the animated ASCII field. Type exposes unitless leading and
em tracking; edits keep the same contenteditable node. The homepage cat uses a monochrome
`palette` override on the source; its original homepage keeps its own colors.

`children` retain their React state, focus and event handlers. The `modern-screenshot` adapter
captures changed DOM content and uploads a new texture only when ready. CSS-only animation
needs `liveChildren`; continuously animated canvas or video should use a source adapter.
Cross-origin frames and tainted canvas/video sources cannot be captured. Fonts and images must
permit same-origin or CORS reads. A source's `sample(frame)` returns `{ image, version }`;
changing the version triggers an upload. `subscribe(notify)` wakes a suspended surface when
new content arrives. Optional `setActive(active, owner)` lets shared sources suspend when all
consumers are hidden or offscreen. The owner disposes the source; surfaces only own GPU copies.
The simpler `draw(context, frame)` adapter remains available for Canvas 2D, with an upload per frame.

GPU sources implement `createRenderer(gl)`. The surface creates one adapter per source and
context, calls `render(frame)` on its own clock, and disposes it when its last consumer leaves.
Return `{ target, version }`, where `target` is a premultiplied RGBA framebuffer texture with
`width`, `height`, and `bytes`. Its origin is bottom-left. `frame.width`/`height` are CSS dimensions;
`pixelWidth`/`pixelHeight` follow device pixel ratio. Context restoration recreates the adapter.
`createAsciiSource({ preset, dark, scale, zoom, speed, opacity, colored })` draws Moiré,
Wobbly, Sigils, Shards, Möbius, Trefoil, Sphere or oeö. `scale` changes glyph size; `zoom` changes the
artwork's scale. `opacity` fades only the artwork from zero to one. `colored` selects the artist's palette where present; the default is
monochrome. Every preset covers the canvas. Sculptures form mirrored fields, Sphere repeats its
wire surface, and oeö repeats its letter masks over a dotted ground. Presets in `orb/ascii/` own their glyph alphabets and shaders; attribution,
licenses and adaptation details are in [the artwork sources](orb/ascii/LICENSES.md).

Glyphs retain full ink coverage; their shapes carry the shading. Structural block glyphs
fill their cells without fallback-font gaps. Flat pieces use one instanced draw. Sculptures
first draw their lit surfaces into a glyph-resolution depth buffer, then resolve crossing
gaps and glyphs in the same instanced renderer. Both run on the surface's clock and context
without per-frame canvas uploads. Atlas resolution follows device pixel ratio and glyph scale.

Native `contenteditable` children retain their caret and selection while their glyphs are
captured into the scene. Text edits invalidate the texture without replacing the editing node.

`size` defines the square layout box; the resting lens diameter is about 55% of it. The lens
paints beyond the box for its shadow and stretch. Rust expands the paint bounds with the spring, including pulls on tiny controls. A standalone
canvas follows those bounds;
a shared canvas paints to its surface bounds, so give the surface room around its children.
The wrapper includes `orb.css`; plain canvas mounts need that stylesheet and `.goop-orb` slots.
DOM slots must remain transparent so the shared canvas can show through. Layout uses upright
square slots; translate and uniform scale are supported, rotated or skewed ancestors are not.

Pointer capture keeps a drag alive outside the box. Hidden pages and offscreen collections
stop drawing; context restoration rebuilds GPU resources while retaining spring state. Reduced
Motion stops ASCII and idle lens motion, applies move targets immediately, and returns the lens immediately on release. Resolution follows
the device pixel ratio without an adaptive quality cut or a fixed 60 Hz timer. The browser and
GPU still determine achievable cadence. `surface.stats` reports visible instances, glass draw
calls, scene redraw calls, uploads, texture bytes and CPU submission time; these are not presented-frame FPS or GPU
timing. Texture-byte totals exclude browser-owned images and framebuffer storage.

Native integration sources and their current requirements are documented in
[Goop integration](../../integrations/goop/README.md).

### Nested glass

`orb-nested.html` runs a live, 47-lens scene. `createNestedOrbScene` in
`orb/nested.js` owns its display clock and WebGL context; `update({speed, playing})`
changes playback and `destroy()` releases the world and GPU resources. React uses
`<NestedOrbs seed={7341} speed={0.6} playing />` from `orb-nested-react.tsx`; its caller owns
the pause control. Hidden and offscreen
surfaces stop advancing. Reduced Motion draws a still frame. The page supplies a pause control.
For deterministic captures, `draw(1 / 60)` stops automatic playback and advances one frame;
`update({playing: true})` resumes the display clock.

The scene is `goo-core::orb::nested`: Rapier handles collisions, while the core owns the
hierarchy, seeded currents, deformation and ink springs. It advances with bounded fixed steps,
interpolates between them for the host's refresh rate, and returns `NestedOrbRow` layouts.
`NestedGlassScene` exposes those same rows through the native bridge; the existing SwiftUI
single-lens view does not yet compose this tree.

From the repository root, `npm run wasm` builds both modules and `npm run build` bundles the pages.
The nested module includes Rapier; ordinary glass does not download it.

`orb/nested-renderer.js` paints children before their enclosing lens and reuses cropped,
pixel-aligned targets by depth and size. A target stays alive while descendants sample it;
siblings reuse it after that subtree completes. Every render keeps the display's pixel density.
Copies that cover a target replace it directly; only uncovered regions need a clear. Mipmaps
are rebuilt when a draw samples a changed target, rather than before descending into a child.
The shared glass shader prepares lighting direction and the inverse transform per vertex;
the nested renderer binds its pipeline once per frame and changes framebuffer and viewport
state only when needed.
The pool is local to one context and is released on resize or disposal. Texture stats include
mip levels but exclude browser/driver overhead. GPU timings require a separate timer-query
profile; RAF intervals and CPU submission time are not proof of presented frame rate.
In a visible Chrome window, enable [Rendering → Frame rendering stats](https://developer.chrome.com/docs/devtools/rendering/performance)
and use a presentation trace to check missed frames. Compare the same viewport, device pixel
ratio and background GPU load; a headless run does not establish visible playback cadence.
Pause the scene to measure competing GPU work separately before changing its renderer.

The veil also uses `three-nested-pass.js` to project three orbs and their smaller children from the existing Rust nested world into the containing lens’s source. Children are painted before parents, so successive glass passes refract the completed inner image. The adapter removes the simulated enclosure transform before fitting its contents into the outer lens; the outer lens then stretches and carries the whole composition. Motion, collisions and containment remain in the nested core.

`veil.html?organic` substitutes a rounded seed outline for one inner orb, leaving the original study available without the query. The existing mask factory builds its Rust distance field; Three uploads the field once. Its collision proxy remains the enclosing circle, and this variant omits that seed’s child so it cannot protrude through the indentation.

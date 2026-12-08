# glassen

![A recursive glass cube refracting waving neon lines into prismatic fringes](https://raw.githubusercontent.com/OutThisLife/glassen/main/docs/images/prismatic.jpg)

Elastic glass lenses with Rust motion and WebGL 2 optics. Pull the glass, move it over stationary
content, share a surface between instances, or render nested lenses. React is optional.

The default shape is the organic orb. SVG paths and canvas masks supply other outlines,
including concave shapes, text and holes, through the same optics and spring. This is a
screen-space lens effect; its shading does not simulate volumetric fluid or ray-traced transmission.

[Documentation](https://glassen.mintlify.site) · [Agent guide](skills/glassen/SKILL.md) · [Docs index](https://glassen.mintlify.site/llms.txt) · [Full docs for agents](https://glassen.mintlify.site/llms-full.txt)

```sh
npm install glassen
```

## React

```tsx
import { Glass } from 'glassen/react'
import 'glassen/style.css'

export function Example() {
  return <Glass size={320} appearance="light"><span>Hello</span></Glass>
}
```

Children use the DOM snapshot adapter (`modern-screenshot`); mutations invalidate the snapshot.
Chrome and Edge 157+ paint them live with HTML-in-Canvas instead; `capture` picks the mode.
Use an explicit canvas or GPU source for animation. A lens does not automatically capture the
page behind it. `GlassSurface` shares one context/clock; `GlassContent` places stationary source
content on that surface, and sibling `Glass` lenses refract it. Command-drag moves; ordinary drag
and arrow keys stretch. Hosts position a moved lens through `onMove`.

## Vanilla JavaScript

```js
import { createGlass } from 'glassen'
import 'glassen/style.css'

const element = document.querySelector('.goop-orb')
const source = document.createElement('canvas')
source.width = source.height = 64
const pen = source.getContext('2d')
pen.fillStyle = 'red'
pen.fillRect(16, 16, 32, 32)
const glass = await createGlass(element.querySelector('canvas'), {
  appearance: 'light',
  source: { sample: () => ({ image: source, version: 1 }) },
})
// Later, on unmount:
glass.destroy()
```

The element needs a width, e.g. `<div class="goop-orb" style="width:320px"><canvas></canvas></div>`.
For many lenses, use `createGlassSurface(canvas)` and its `add(element, options)` and
`addContent(element, options)` methods. Keep the surface canvas inside a positioned parent.
The existing `goop-orb-*` CSS classes are renderer implementation names retained from Goop.

## Shape input

Create a shape once and share it between lenses:

```js
import { createPathShape } from 'glassen'

const shape = await createPathShape('M10 10 H90 V90 H10 Z')
const lens = surface.add(element, { shape, appearance: 'light' })
// Remove all consumers before freeing their shared shape.
lens.destroy()
shape.destroy()
```

`createPathShape` accepts SVG path data with a `viewBox` (default `[0,0,100,100]`),
`padding` (default `0.12`) and `fillRule`. `createMaskShape({draw(context, size)})` uses
canvas alpha, so the host can draw text or an outline with native APIs. Both accept a square
`resolution` from 16 to 1024 (default 512). The mask must contain a filled area and leave a
transparent outer border. Fine features depend on resolution.

Rust builds the signed distance field and filtered shading normals once. The same field drives
hit testing; holes stay open when stretched. The web surface shares one uploaded field per shape.
Overlapping scene-backed lenses refract the completed layers below them. `zIndex` sets paint order;
equal values retain mounting order. Hosts must keep their DOM input stacking in the same order.
Independent lenses batch together; overlapping layers require additional GPU backdrop copies.

## CRT beneath glass

The optional adapter needs `crt-shader` 1.1.0 or later. It passes textures within the same context:

```js
import { createGlass } from 'glassen'
import { createCRTSource } from 'glassen/crt'

const crt = createCRTSource(source, { preset: 'reference' })
const glass = await createGlass(canvas, { source: crt })
crt.update({ settings: { exposure: 1.15 } })
// On unmount, remove consumers before releasing the decorator.
glass.destroy()
crt.destroy()
```

Here `source` is a `GlassSource`, not an image URL. Its `sample(frame)` supplies an image and
version, `draw(context, frame)` paints a canvas, or `createRenderer(gl)` supplies a context-local GPU renderer. GPU sources never leave
that context. Image sources upload only when their image/version changes. CRT runs **before**
the glass, so scanlines don't distort the bubble's rim. Settings updates merge individual overrides; set an override to `undefined` to restore its preset value.
CRT produces opaque RGB on a black
matte; transparent artwork therefore acquires a black background inside its source rectangle.

Each wrapper borrows its source, owns its renderer resources, and forwards activity and update
notifications. It does not destroy the caller's source. See [PORTING.md](PORTING.md) for coordinates,
color and lifetime contracts.

## Entry points

| Import | Purpose |
| --- | --- |
| `glassen` | `createGlass`, `createGlassSurface`, `glassDefaults`, `createPathShape`, `createMaskShape`; no React |
| `glassen/react` | `Glass`, `GlassSurface`, `GlassContent` |
| `glassen/dom` | `createDOMSource` for explicit DOM capture |
| `glassen/html` | `createHTMLSource`: live DOM painted by the browser (HTML-in-Canvas) |
| `glassen/crt` | Optional `createCRTSource` decorator |
| `glassen/nested` | Nested scene and independent Rapier simulation |
| `glassen/nested/react` | `NestedOrbs` |
| `glassen/ascii` | Optional artwork sources and presets |
| `glassen/glsl` | Generated GLSL body and vertex helpers for custom hosts |
| `glassen/style.css` | Required DOM/React layout styles |

The package includes compiled JavaScript, declarations and both WASM modules. Single-lens imports
do not load nested physics. Bundlers must preserve the generated `new URL(..., import.meta.url)`
WASM assets; plain browser modules load them beside the JS chunks. Serve WASM as `application/wasm`.
For bundlers that relocate modules without rewriting asset URLs (including plain esbuild bundles), call `initGlass(wasmUrl)` before mounting; nested scenes offer `initNestedGlass({lens, scene})`.
Imports are safe during SSR; mount/render calls need a browser with WebGL 2. React and CRT are
optional peers. WebGL failure rejects mounting; the host decides what fallback to display.

## Develop and verify

`npm run dev` serves the approved [playground](http://127.0.0.1:8775/www/goo/orb.html) and
[nested scene](http://127.0.0.1:8775/www/goo/orb-nested.html). `npm run build:package` builds the
package. `npm run verify:package` installs the archive in a clean consumer and checks SSR, optional peers, WASM loading, source replacement and resource disposal in Chrome. `npm run test:web` checks the CRT source adapter. To test a local CRT checkout,
set `CRT_SHADER_ROOT` to its `packages/crt-shader` directory. The same variable
lets `npm run build:example` build `examples/crt.html`, a composition demo with stationary CRT
content beneath independently movable lenses.

The [shape study](http://127.0.0.1:8775/www/goo/shapes.html) exercises outlines and overlap.
The [veil study](http://127.0.0.1:8775/www/goo/veil.html) holds flowing white point sheets inside
the original elastic orb, with occasional soft wisps beyond its edge. Drag the lens to stretch, Command-drag to move it, or drag outside
to orbit the artwork. It shares one Three.js context and samples the completed scene texture.
The [Three.js scene](http://127.0.0.1:8775/www/goo/lattice.html) renders recursive instanced cubes
with OrbitControls and autorotation. It adapts the shared shader to mesh UVs and composites one
generation at a time. Siblings share a backdrop; it is not a per-object ray tracer. Its Three
adapter is a local demonstration, not yet an exported package entry point. The counters distinguish
glass passes from total draws and show asynchronous GPU timings when the browser supports them.

Rust owns motion, geometry and material parameters in [glass-core](crates/glass-core/README.md).
`npm run wasm` rebuilds the single-lens/nested WASM and generated layouts/shaders; it requires
Rust 1.100+, the wasm32 target and wasm-bindgen-cli 0.2.130. `npm run check` checks the focused
numerical contracts and generated files. The shared Metal/GLSL source is `crates/glass-core/shaders/orb.h`.

The [Swift/Metal integration](integrations/goop/README.md) is preserved source that still needs
Goop's native bridge. This package does not ship a standalone Swift package or verified iOS host.
The homepage cat is a frozen Goop demo asset and is excluded from the npm archive.

Rendering follows the display clock at device pixel ratio; hidden/offscreen surfaces pause.
Use visible Chrome frame-rendering stats to assess presented FPS. CPU submission time or a
headless render rate is not evidence of smooth presentation. No adaptive resolution is applied.

MIT. Bundled distance-transform code retains its [notice](NOTICE.md). Optional ASCII adaptations
retain their [licenses and credits](www/goo/orb/ascii/LICENSES.md).

# Artwork sources

Wobbly and Moiré are adapted from Andreas Gysin's
[play.core](https://github.com/ertdfgcvb/play.core/tree/9ebc2dd422efc1a6aeab0fe832ab35ec88b4525d/src/programs/demos)
(`wobbly.js` and `moire_explorer.js`). The circle distance function in Wobbly is
credited upstream to Inigo Quilez. oeö is adapted from nkint's
[`ernst.js`](https://github.com/ertdfgcvb/play.core/blob/9ebc2dd422efc1a6aeab0fe832ab35ec88b4525d/src/programs/contributed/ernst.js),
after Ernst Jandl, 1964. These programs use the [Apache 2.0 license](LICENSE-Apache-2.0.txt).
Wobbly and Moiré retain their glyph sequences and equations; Sigils and Shards replace
their alphabets with geometric symbols. The GLSL ports omit the informational windows,
and add an optional monochrome palette. Moiré uses the source's radial/angular mode, starting twelve seconds into its cycle.
oeö repeats its masks across the canvas, with dots in its negative space.
System fonts replace the original site's proprietary fonts; block glyphs tile procedurally.

Möbius and Trefoil adapt bas3line's
[`mobius-strip.ts`](https://github.com/bas3line/ascii/blob/9ba5ab14a1946dc1ab875d5c456203079854bdcf/src/pieces/mobius-strip.ts)
and [`torus-knot.ts`](https://github.com/bas3line/ascii/blob/9ba5ab14a1946dc1ab875d5c456203079854bdcf/src/pieces/torus-knot.ts).
Copyright (c) 2026 bas3line, under the [MIT license](LICENSE-MIT-bas3line.txt).
The ports preserve the parametric geometry, normals, lighting, motion and crossing gaps.
Projection uses the live glyph grid, with a GPU depth buffer instead of CPU frame strings.
Their projected surfaces are cropped and mirrored into full-canvas fields; the trefoil's CPU connected-component
cleanup is omitted. They are adaptations, not pixel-identical reproductions.

Sphere comes from Brooklyn's `bb-ascii/app/nous/sphere/page.tsx`, using its rotating
latitude/longitude field, repeated across the canvas. Wire width follows the displayed cell size. Its logo and lightning
overlay are not included.

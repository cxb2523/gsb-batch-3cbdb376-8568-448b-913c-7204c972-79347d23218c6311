# Spell VFX Pack (three.js, WebGPU)

Eight real-time attack spells in one scene, picked from a menu. A mage stands in a lamp-lit court at night and throws each one at a standing stone. It runs in the browser on WebGPU, built with three.js and TSL shaders. Everything in it is in this repository to take apart and reuse: the effects, a rigged mage with her animation clips, the court and a sound track for every spell, made in code.

## [See it live in your browser →](https://iamtechartist.com/spell-vfx-pack/)

Nothing to install. Open the link, press Enter, and pick a spell with keys 1 to 8.

[![Nine swords of green light fly from an arc above a mage toward a standing stone in a lamp-lit court. Click to see it live.](docs/preview.jpg)](https://iamtechartist.com/spell-vfx-pack/)

MIT License · by [Techartist](https://iamtechartist.com/)

## The eight spells

| Key | Spell | What it shows |
| --- | --- | --- |
| 1 | Fireball | A fluid simulation as the ball, its trail and the burst |
| 2 | Flame Pillar | A seal written in the floor shader, then a simulated column of fire |
| 3 | Chain Lightning | Jagged ribbons redrawn 24 times a second, chaining to the lamp posts, mirrored in the puddles |
| 4 | Rock Spike Wave | Instanced basalt spikes racing along a fissure, thrown rubble, a lifted stone |
| 5 | Ice Lances | Frost spreading in the floor shader, a cage of ice, shards and mist |
| 6 | Meteor | A falling light that swings every shadow, then a simulated blast and a crater |
| 7 | Arcane Missiles | Six orbiting lights on curved paths with ribbon trails |
| 8 | Spirit Blades | Nine swords of light, instanced, that fly on ribbons and stand in the stone and the paving |

Every spell is a function of its own clock, so the time bar can jump to any moment of it.

## What is in it

**Effects**

- **A fire and smoke simulation** (`src/sim.js`, `src/volume.js`): a fluid solver on the graphics card and a ray-marched renderer for it. The fireball, the flame pillar and the meteor's blast all run on it.
- **Shared pools every spell draws from** (`src/fx/`): sparks and embers whose whole path is a formula of their age, volumetric dust, shock rings, lens glows, camera-facing ribbons with a mirrored copy for the puddles, rubble and ice shards, and marks drawn in the floor's own shader (craters, cracks, scorch, frost).
- **A wet stone floor** (`src/floor.js`) that reflects the lamps and the spells where water stands.
- **Three moving lights** shared by all eight spells, one of them casting shadows, plus bloom and FXAA.
- **Sound with no audio files** (`src/sound.js`): every spell has a track synthesised in JavaScript from the same beat times the picture uses, rendered once in a worker and locked to the spell's clock.

**Assets**

- `public/models/mage.glb`: a rigged mage with 11 animation clips. Six of them are used here.
- `public/models/court.glb`: the round court with its arcade, lamp posts and brazier.
- `public/tex/stone_diff.jpg`: the stone grain, "Dark Rock" from [Poly Haven](https://polyhaven.com/a/dark_rock) (CC0).

## Run it

```
npm install
npm run dev        # http://127.0.0.1:5961
npm run build      # static files in dist/
```

It needs Node 20.19 or newer. It uses three.js 0.187 and Vite, and nothing else. It needs a browser with WebGPU: a current Chrome, Edge or Safari.

Controls:

- `1` to `8`, or the menu: pick a spell. Up and down arrows step through the list.
- Space: pause. Left and right arrows, or the time bar: move through the spell.
- `¼×`: quarter speed. Play all: run the eight in turn (on when the page opens; turn it off to loop one spell). `M`: sound.

`node tools/sound.mjs ice out.wav` renders one spell's sound track to a WAV file under Node and prints its cues.

Add `?noui` to the address to hide the menu and controls for stills.

## How it is put together

- `src/main.js`: the stage. Court, floor, mage, standing stone, lights, the pools every spell draws from, the picture passes, the menu and the clock.
- `src/spells/`: one file per spell. Each one says which clips the mage plays and when, what it asks of the pools when it starts, and what it draws at time `t`. `src/spells/kit.js` has the few helpers they share.
- `src/stage.js`: where things stand and the beats of every spell. The picture and the sound both read it, so they cannot drift apart.
- `src/cast.js`: the mage, posed as a function of the spell's clock from a list of clip segments.
- `src/court.js`, `src/floor.js`, `src/target.js`: the court, the paving and the standing stone.
- `src/rune.js`: the seal the flame pillar writes round the stone.

To add a spell, copy one of the files in `src/spells/`, give it beats in `src/stage.js`, and list it in `src/spells/index.js`. The menu, the keys, the time bar and Play all pick it up from there.

## License

MIT, see [LICENSE](LICENSE). It covers the code, the 3D models, the sound and the pictures: use them, change them and ship them, in personal or commercial work. Keep the license file with any copy you pass on.

The stone texture is CC0 from Poly Haven. The Techartist name and logo (the loading screen in `index.html` and the icons in `public/`) are not part of the license. Put your own in before you publish something built on this.

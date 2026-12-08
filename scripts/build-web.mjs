import {build} from 'esbuild'
import {copyFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
await build({entryPoints:['www/goo/orb-playground.tsx','www/goo/orb-nested.js'],bundle:true,format:'esm',target:'es2022',jsx:'automatic',outdir:'www/goo/dist',sourcemap:true})
await copyFile('crates/glass-core/bindings/orb/goo_core_bg.wasm','www/goo/dist/goo_core_bg.wasm')
await copyFile('crates/glass-core/bindings/orb-scene/nested_scene_bg.wasm','www/goo/dist/nested_scene_bg.wasm')

import {build} from 'esbuild'
import {copyFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
// The unreleased CRT PR can be supplied explicitly while these packages are developed together.
const crt=process.env.CRT_SHADER_ROOT
await build({entryPoints:['examples/crt.js'],bundle:true,format:'esm',target:'es2022',outdir:'examples/dist',
    alias:crt?{'crt-shader':resolve(crt)}:{}})
await mkdir('examples/dist',{recursive:true})
await copyFile('dist/goo_core_bg.wasm','examples/dist/goo_core_bg.wasm')

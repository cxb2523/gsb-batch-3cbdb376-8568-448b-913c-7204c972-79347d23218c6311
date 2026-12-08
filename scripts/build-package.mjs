import {build} from 'esbuild'
import {mkdir,copyFile,rm} from 'node:fs/promises'
await rm('dist',{recursive:true,force:true})
await mkdir('dist',{recursive:true})
await build({entryPoints:{index:'src/index.js',react:'src/react.tsx',crt:'src/crt.js',dom:'www/goo/orb-dom.js',html:'www/goo/orb-html.js',
    nested:'www/goo/orb/nested.js','nested-react':'www/goo/orb-nested-react.tsx',ascii:'www/goo/orb/ascii-source.js',glsl:'www/goo/orb.glsl.js'},
    bundle:true,splitting:true,format:'esm',target:'es2022',jsx:'automatic',outdir:'dist',
    external:['react','react/jsx-runtime','react-dom','modern-screenshot','crt-shader','crt-shader/*'],chunkNames:'chunk-[hash]',sourcemap:true,loader:{'.css':'empty'},banner:{js:'"use client";'}})
for(const [src,dest] of [
    ['crates/glass-core/bindings/orb/goo_core_bg.wasm','goo_core_bg.wasm'],
    ['crates/glass-core/bindings/orb-scene/nested_scene_bg.wasm','nested_scene_bg.wasm'],
    ['www/goo/orb.css','style.css']])await copyFile(src,`dist/${dest}`)

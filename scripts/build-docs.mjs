import {build} from 'esbuild'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
const output=resolve(process.argv[2]??'artifacts/docs')
await mkdir(output,{recursive:true})
const result=await build({entryPoints:['examples/docs.js'],bundle:true,format:'esm',target:'es2022',write:false,minify:true,loader:{'.wasm':'binary'},outdir:'docs'})
const js=result.outputFiles.find(file=>file.path.endsWith('.js')).text.replaceAll('</script','<\\/script')
const css=result.outputFiles.find(file=>file.path.endsWith('.css')).text+'\n'+await readFile('examples/docs/controls.css','utf8')+'\n'+await readFile('examples/docs.css','utf8')
const html=(await readFile('examples/docs.html','utf8')).replace('__STYLE__',()=>css).replace('__SCRIPT__',()=>js)
await writeFile(resolve(output,'glass.html'),html)
await writeFile(resolve(output,'GlassPreview.jsx'),`// Generated from Glassen's runnable examples/docs.js.\nimport {PreviewFrame} from "/snippets/PreviewFrame.jsx";\nexport function GlassPreview() { return <PreviewFrame title="Interactive glass type playground" height={820} html={${JSON.stringify(html)}} />; }\n`)
console.log(`Wrote self-contained preview to ${output}`)

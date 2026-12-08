import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright'

const launch=async(args=[])=>{
 try{return await chromium.launch({channel:'chrome',headless:true,args})}
 catch{return await chromium.launch({headless:true,args})}
}

test('CRT source preserves orientation, stage reuse and ownership',async()=>{
 const crt=process.env.CRT_SHADER_ROOT
 const result=await build({entryPoints:['tests/crt-fixture.js'],bundle:true,write:false,format:'esm',alias:crt?{'crt-shader':resolve(crt)}:{}})
 const browser=await launch()
 try {
  const page=await browser.newPage();await page.setContent('<html><body></body></html>')
  await page.addScriptTag({content:result.outputFiles[0].text,type:'module'})
  await page.waitForFunction(()=>window.verify)
  const output=await page.evaluate(()=>window.verify());assert(output.uploads>0);console.log(output)
 }finally{await browser.close()}
})

test('HTML-in-Canvas source paints live DOM with bottom-left orientation',async()=>{
 const result=await build({entryPoints:['tests/html-fixture.js'],bundle:true,write:false,format:'esm'})
 const browser=await launch()
 try {
  const page=await browser.newPage();await page.setContent('<html><body></body></html>')
  await page.addScriptTag({content:result.outputFiles[0].text,type:'module'})
  await page.waitForFunction(()=>window.verify)
  console.log(await page.evaluate(()=>window.verify()))
 }finally{await browser.close()}
})

test('orb surface keeps shared sources alive, switches and recovers within budget',async()=>{
 const result=await build({entryPoints:['tests/orb-surface-fixture.js'],bundle:true,write:false,format:'esm'})
 const wasm=await readFile('crates/glass-core/bindings/orb/goo_core_bg.wasm')
 const args=['--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']
 const browser=await launch(args)
 try {
  const page=await browser.newPage();await page.setContent('<html><body></body></html>')
  await page.evaluate(bytes=>{window.__wasm=bytes},[...wasm])
  await page.addScriptTag({content:result.outputFiles[0].text,type:'module'})
  await page.waitForFunction(()=>window.verify)
  const output=await page.evaluate(()=>window.verify())
  console.log(output)
  assert.deepEqual(output.rounds,{switch:20,destroy:20,context:20},'every scenario ran twenty rounds')
  assert(output.final<=output.baseline*2,`texture bytes return near baseline (${output.final} <= ${2*output.baseline})`)
  assert(output.cpuTail<output.cpuHead*2.5+2,`frame cpu does not grow linearly (${output.cpuHead.toFixed(2)} -> ${output.cpuTail.toFixed(2)} ms)`)
 }finally{await browser.close()}
})

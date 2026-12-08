import assert from 'node:assert/strict'
import test from 'node:test'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {chromium} from 'playwright'

test('CRT source preserves orientation, stage reuse and ownership',async()=>{
 const crt=process.env.CRT_SHADER_ROOT
 const result=await build({entryPoints:['tests/crt-fixture.js'],bundle:true,write:false,format:'esm',alias:crt?{'crt-shader':resolve(crt)}:{}})
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try {
  const page=await browser.newPage();await page.setContent('<html><body></body></html>')
  await page.addScriptTag({content:result.outputFiles[0].text,type:'module'})
  await page.waitForFunction(()=>window.verify)
  const output=await page.evaluate(()=>window.verify());assert(output.uploads>0);console.log(output)
 }finally{await browser.close()}
})

test('HTML-in-Canvas source paints live DOM with bottom-left orientation',async()=>{
 const result=await build({entryPoints:['tests/html-fixture.js'],bundle:true,write:false,format:'esm'})
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try {
  const page=await browser.newPage();await page.setContent('<html><body></body></html>')
  await page.addScriptTag({content:result.outputFiles[0].text,type:'module'})
  await page.waitForFunction(()=>window.verify)
  console.log(await page.evaluate(()=>window.verify()))
 }finally{await browser.close()}
})

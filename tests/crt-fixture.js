import {createCRTSource} from '../src/crt.js'
import {createWebGLPipeline} from 'crt-shader/webgl'
import {createDOMSource} from '../www/goo/orb-dom.js'
window.verify=async()=>{
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
 const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2')
 let calls=0,uploads=0,version=1,ready=false,notify,active=0,disposed=0
 const draw=gl.drawArrays.bind(gl),upload=gl.texSubImage2D.bind(gl)
 gl.drawArrays=(...a)=>{calls++;draw(...a)};gl.texSubImage2D=(...a)=>{uploads++;upload(...a)}
 const image=document.createElement('canvas');image.width=32;image.height=24
 const pen=image.getContext('2d');pen.fillStyle='#f21';pen.fillRect(1,1,12,8);pen.fillStyle='#fff';pen.fillRect(18,16,8,6)
 const source={sample:()=>ready?{image,version}:null,subscribe:fn=>{notify=fn;return()=>{notify=null}},setActive:x=>{active+=x?1:-1},destroy:()=>{disposed++}}
 const wrapped=createCRTSource(source,{settings:{beam:.3}}),renderer=wrapped.createRenderer(gl)
 const frame={time:0,look:[0,0],reduced:true,size:160,pixels:160,width:160,height:120,pixelWidth:160,pixelHeight:120}
 let wakes=0;const unsubscribe=wrapped.subscribe(()=>wakes++)
 const first=renderer.render(frame);assert(first.target.texture,'unready source supplies a valid target')
 ready=true;notify();wrapped.setActive(true,renderer);assert(active===1&&wakes===1,'source activity and invalidation forwarded')
 const sample=renderer.render(frame),before=calls,uploaded=uploads
 renderer.render(frame);assert(calls===before&&uploads===uploaded,'unchanged source reuses GPU work and upload')
 wrapped.update({settings:{exposure:1.2}});assert(wakes===2,'settings wake a reduced-motion surface')
 const changed=renderer.render(frame);assert(calls===before+1,'exposure redraws only optics through decorator')
 assert(changed.version!==sample.version,'changed pixels invalidate scene cache')
 const read=target=>{gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);const p=new Uint8Array(target.width*target.height*4);gl.readPixels(0,0,target.width,target.height,gl.RGBA,gl.UNSIGNED_BYTE,p);return p}
 // Explicit upload oracle verifies top-left canvas conversion and premultiplication on black.
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
 const oracle=createWebGLPipeline(gl),expected=oracle.render({texture,sourceWidth:32,sourceHeight:24,width:160,height:120,settings:{exposure:1.2,beam:.3}})
 const actual=read(changed.target),pixels=read(expected);assert(actual.every((v,i)=>v===pixels[i]),'canvas orientation and alpha match GPU input')
 version++;pen.fillStyle='#0f0';pen.fillRect(10,10,5,5);renderer.render(frame);assert(uploads===uploaded+1,'changed image version uploads once')
 image.width=image.height=1;pen.fillStyle='red';pen.fillRect(0,0,1,1);version++;renderer.render(frame)
 ready=false;const empty=read(renderer.render(frame).target);assert(empty.every((v,i)=>i%4===3?v===255:v===0),'null clears a previous 1x1 source')
 ready=true;image.width=image.height=0;renderer.render(frame);assert(gl.getError()===gl.NO_ERROR,'empty image is not uploaded')
 image.width=image.height=1;pen.fillStyle='white';pen.fillRect(0,0,1,1);const loaded=read(renderer.render(frame).target);assert(loaded.some((v,i)=>i%4!==3&&v>0),'same-version source loads after zero-size placeholder')
 wrapped.update()
 wrapped.setActive(false,renderer);unsubscribe();renderer.dispose();renderer.dispose();wrapped.destroy();wrapped.destroy()
 assert(active===0&&!notify&&disposed===0,'teardown unsubscribes and retains caller source ownership')
 assert(!gl.isTexture(changed.target.texture),'owned output is freed')
 const painted=createCRTSource({draw:context=>{assert(context.canvas.width===frame.pixelWidth&&context.canvas.height===frame.pixelHeight,'draw sources retain rectangular dimensions');context.fillStyle='white';context.fillRect(0,0,20,20)}}),painting=painted.createRenderer(gl)
 painting.render(frame);painting.dispose();painted.destroy()
 let revision={},freed=0
 const gpu=createCRTSource({createRenderer:()=>({bytes:0,render:()=>({target:{texture,width:32,height:24},version:revision}),dispose(){freed++}})}),gpuRenderer=gpu.createRenderer(gl)
 gpuRenderer.render(frame);const gpuCalls=calls;gpuRenderer.render(frame);assert(calls===gpuCalls,'opaque GPU revision reuses reconstruction')
 revision={};gpuRenderer.render(frame);assert(calls===gpuCalls+3,'new opaque GPU revision invalidates reconstruction')
 gpuRenderer.dispose();gpu.destroy();assert(freed===1,'GPU producer disposed once')
 const element=document.createElement('div');element.style.cssText='width:160px;height:80px;background:red';document.body.append(element)
 const wide={...frame,width:160,height:80,pixelWidth:320,pixelHeight:160,pixels:320}
 let captureError
 const dom=createDOMSource(element,{onError:error=>{captureError=error}})
 let captured;const deadline=performance.now()+5000
 while(!(captured=dom.sample(wide))&&performance.now()<deadline&&!captureError)await new Promise(requestAnimationFrame)
 assert(!captureError&&captured?.image.width===320&&captured.image.height===160,'DOM snapshots retain rectangular aspect and DPR')
 dom.destroy();element.remove()
 oracle.dispose();gl.deleteTexture(texture)
 assert(gl.getError()===gl.NO_ERROR,'no GL errors')
 return {calls,uploads,wakes}
}

import {createHTMLSource,htmlInCanvas} from '../www/goo/orb-html.js'
window.verify=async()=>{
 if(!htmlInCanvas)return {skipped:'no HTML-in-Canvas'}
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
 const canvas=document.createElement('canvas');canvas.style.cssText='width:160px;height:80px;display:block';canvas.width=160;canvas.height=80
 const element=document.createElement('div');element.style.background='linear-gradient(#f00 0 50%,#00f 50%)'
 const slot=document.createElement('div');slot.style.cssText='position:absolute;left:0;top:0;width:160px;height:80px'
 canvas.append(element);document.body.append(canvas,slot)
 const gl=canvas.getContext('webgl2'),source=createHTMLSource(element,{slot,onError:error=>{throw error}})
 let wakes=0;const unsubscribe=source.subscribe(()=>wakes++)
 const renderer=source.createRenderer(gl),frame={time:0,look:[0,0],reduced:true,size:160,pixels:160,width:160,height:80,pixelWidth:160,pixelHeight:80}
 const next=async()=>{const seen=wakes,deadline=performance.now()+3000;while(wakes===seen&&performance.now()<deadline){renderer.render(frame);await new Promise(requestAnimationFrame)}assert(wakes>seen,'the browser paints the element into the texture')}
 const pixel=(target,y)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);const p=new Uint8Array(4);gl.readPixels(80,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return [...p]}
 await next();const first=renderer.render(frame)
 assert(canvas.getAttribute('content')==='drawable'&&element.hasAttribute('drawable'),'canvas and element opt into drawing')
 assert(element.style.width==='160px'&&element.style.height==='80px','element takes the frame size')
 assert(pixel(first.target,2).join()==='0,0,255,255'&&pixel(first.target,77).join()==='255,0,0,255','texture uses bottom-left coordinates')
 element.style.background='#0f0';await next();const second=renderer.render(frame)
 assert(second.version!==first.version&&pixel(second.target,40).join()==='0,255,0,255','a style change repaints live without a snapshot')
 const texture=second.target.texture;renderer.dispose();unsubscribe();source.destroy()
 assert(!gl.isTexture(texture),'owned texture is freed')
 assert(gl.getError()===gl.NO_ERROR,'no GL errors')
 canvas.remove();slot.remove()
 return {wakes}
}

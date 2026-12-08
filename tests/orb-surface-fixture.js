import {createGlassSurface,createMaskShape,initGlass} from '../src/index.js'

// Regression fixture for shared-source lifecycle on a glass surface:
// source switching, shared-source release, context loss/restore, visibility
// pause/resume, and the texture-byte/frame-time budgets across 20 rounds each.
window.verify=async()=>{
 const assert=(ok,msg)=>{if(!ok)throw new Error(msg)}
 await initGlass(new Uint8Array(window.__wasm))

 document.body.style.cssText='margin:0;height:300vh;background:#888'
 const stage=document.createElement('div');stage.style.cssText='position:relative;width:860px;height:460px'
 const canvas=document.createElement('canvas');canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block'
 const lensesEl=document.createElement('div');lensesEl.style.cssText='position:absolute;inset:0'
 const contentEl=document.createElement('div');contentEl.style.cssText='position:absolute;left:620px;top:40px;width:200px;height:200px'
 stage.append(canvas,contentEl,lensesEl);document.body.append(stage)

 const errors=[],surface=await createGlassSurface(canvas,{onError:error=>errors.push(String(error))})
 const gl=canvas.getContext('webgl2'),loseExt=gl.getExtension('WEBGL_lose_context')
 assert(loseExt,'WEBGL_lose_context is available')

 // solid-colour sources make the drawn pixel a reliable oracle
 const makeSource=(name,color)=>{
  const own=document.createElement('canvas')
  const source={name,color,version:0,active:false,
   setActive(active){source.active=active},
   subscribe(){return()=>{}},
   repaint(next){if(next)source.color=next;const pen=own.getContext('2d');pen.fillStyle=source.color;pen.fillRect(0,0,own.width,own.height);source.version++},
   sample(frame){
    if(own.width!==frame.pixelWidth||own.height!==frame.pixelHeight){own.width=frame.pixelWidth;own.height=frame.pixelHeight;source.version=0}
    if(!source.version)source.repaint()
    return {image:own,version:source.version}
   }}
  return source
 }
 const sources={red:makeSource('red','#e02020'),green:makeSource('green','#18a018'),blue:makeSource('blue','#2030d8')}
 const shapes={
  circle:await createMaskShape({draw(p,n){p.beginPath();p.arc(n/2,n/2,n*.44,0,7);p.fill()}}),
  square:await createMaskShape({draw(p,n){p.beginPath();p.roundRect(n*.08,n*.08,n*.84,n*.84,n*.1);p.fill()}}),
 }

 const lenses=[];let slot=0
 const freeSlots=[]
 const optics={interactive:false,appearance:'light',refraction:0,dispersion:0,shadow:0,highlights:0}
 const addLens=(sourceKey,shapeKey)=>{
  const i=freeSlots.length?freeSlots.pop():slot++
  const el=document.createElement('div')
  el.style.cssText=`position:absolute;width:150px;height:150px;left:${30+(i%4)*180}px;top:${30+Math.floor(i/4)*180}px`
  lensesEl.append(el)
  const mount=surface.add(el,{...optics,source:sourceKey==='none'?undefined:sources[sourceKey],shape:shapes[shapeKey]})
  const lens={el,mount,sourceKey,shapeKey,slot:i,dead:false};lenses.push(lens);return lenses.length-1
 }
 const destroyLens=i=>{const lens=lenses[i];if(!lens||lens.dead)return;lens.dead=true;freeSlots.push(lens.slot);lens.mount.destroy();lens.el.remove()}
 const switchSource=(i,key)=>{const lens=lenses[i];lens.sourceKey=key;lens.mount.update({source:key==='none'?undefined:sources[key]})}
 const switchShape=(i,key)=>{const lens=lenses[i];lens.shapeKey=key;lens.mount.update({shape:shapes[key]})}
 const content=surface.addContent(contentEl,{source:sources.red,appearance:'light'})

 const frame=()=>new Promise(requestAnimationFrame)
 const frames=async n=>{for(let i=0;i<n;i++)await frame()}
 // rAF can stall in headless environments; tick falls back to a timer
 const tick=()=>Promise.race([frame(),new Promise(r=>setTimeout(r,250))])
 const until=async(cond,ms=10000)=>{const t0=performance.now();while(!cond()){if(performance.now()-t0>ms)return false;await tick()}return true}
 const pixelOf=async i=>{
  await frames(2)
  const r=lenses[i].el.getBoundingClientRect(),c=canvas.getBoundingClientRect(),d=devicePixelRatio
  const px=new Uint8Array(4)
  gl.readPixels(Math.round((r.left+r.width/2-c.left)*d),Math.round(canvas.height-(r.top+r.height/2-c.top)*d),1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
  return [...px]
 }
 const dominant=px=>px[3]<40?'clear':px[0]>px[1]+40&&px[0]>px[2]+40?'red':px[1]>px[0]+40&&px[1]>px[2]+40?'green':px[2]>px[0]+40&&px[2]>px[1]+40?'blue':'mix'
 const expectColor=async(i,want,tag)=>{
  let got='?'
  for(let tries=0;tries<8;tries++){got=dominant(await pixelOf(i));if(got===want)return;await tick()}
  assert(got===want,`${tag} (got ${got}, want ${want})`)
 }
 const once=(el,type)=>Promise.race([new Promise(r=>el.addEventListener(type,r,{once:true})),new Promise(r=>setTimeout(r,3000))])

 // tab-visibility simulation (document.hidden is otherwise read-only)
 let fakeHidden=false
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>fakeHidden})
 const setHidden=value=>{fakeHidden=value;document.dispatchEvent(new Event('visibilitychange'))}

 const report={rounds:{switch:0,destroy:0,context:0},cpu:[],tex:[]}
 const sample=()=>{report.tex.push(surface.stats.textureBytes);report.cpu.push(surface.stats.cpuMs)}

 // ---- setup: L0 red, L1 red (shared), L2 green, L3 scene-backed over content(red)
 addLens('red','circle');addLens('red','square');addLens('green','circle');addLens('none','circle')
 assert(await until(()=>surface.stats.frames>5),'surface frame loop spins up')
 const baseline=surface.stats.textureBytes
 await expectColor(0,'red','boot: lens 0 paints its red source')
 await expectColor(2,'green','boot: lens 2 paints its green source')
 await expectColor(3,'red','boot: scene-backed lens paints the shared content')

 // ---- S1: 20 rounds of source switching; the new source takes over immediately
 for(let round=0;round<20;round++){
  const key=round%2?'red':'blue',contentKey=round%2?'red':'green'
  switchSource(0,key);content.update({source:sources[contentKey]})
  await expectColor(0,key,`S1.${round}: lens follows its new source`)
  await expectColor(3,contentKey,`S1.${round}: scene follows the new content source`)
  report.rounds.switch++;sample()
 }
 switchSource(0,'red');content.update({source:sources.red});await frames(3)

 // ---- S2: 20 rounds of destroy/recreate on a shared source
 let shared=1
 for(let round=0;round<20;round++){
  destroyLens(shared)
  await expectColor(0,'red',`S2.${round}: sibling keeps the shared source after destroy`)
  shared=addLens('red','square')
  report.rounds.destroy++;sample()
 }

 // ---- S3: 20 rounds of context loss/restore; every mounted lens re-renders
 for(let round=0;round<20;round++){
  const lost=once(canvas,'webglcontextlost');loseExt.loseContext();await lost
  await new Promise(r=>setTimeout(r,0)) // Chrome only accepts restoreContext from a later task
  const restored=once(canvas,'webglcontextrestored');loseExt.restoreContext();await restored
  await frames(3)
  await expectColor(0,'red',`S3.${round}: lens 0 re-renders after restore`)
  await expectColor(2,'green',`S3.${round}: lens 2 re-renders after restore`)
  await expectColor(3,'red',`S3.${round}: scene-backed lens re-renders after restore`)
  report.rounds.context++;sample()
 }

 // ---- S4: scrolling out of view and tab hiding pause sampling; returning resumes
 const framesNow=()=>surface.stats.frames
 let mark=framesNow();window.scrollTo(0,document.body.scrollHeight)
 await new Promise(r=>setTimeout(r,400))
 assert(framesNow()-mark<5,'S4: scrolled out of view pauses the frame loop')
 assert(!sources.red.active&&!sources.green.active,'S4: scrolled out deactivates sources')
 window.scrollTo(0,0);mark=framesNow()
 assert(await until(()=>surface.stats.frames-mark>5,3000),'S4: scrolling back resumes the frame loop')
 assert(await until(()=>sources.red.active,3000),'S4: scrolling back reactivates sources')
 setHidden(true);mark=framesNow()
 await new Promise(r=>setTimeout(r,400))
 assert(framesNow()-mark<5,'S4: hidden tab pauses the frame loop')
 assert(!sources.red.active,'S4: hidden tab deactivates sources')
 setHidden(false);mark=framesNow()
 assert(await until(()=>surface.stats.frames-mark>5,3000),'S4: visible tab resumes the frame loop')
 await expectColor(0,'red','S4: lens paints again after resume')

 // ---- refcount precision: bytes track the last user exactly
 const t0=surface.stats.textureBytes
 const u=addLens('blue','circle');await frames(3)
 const t1=surface.stats.textureBytes
 assert(t1>t0,`refcount: a unique source adds texture bytes (t0=${t0} t1=${t1} frames=${surface.stats.frames} visible=${surface.stats.visible} instances=${surface.stats.instances})`)
 destroyLens(u);await frames(3)
 assert(surface.stats.textureBytes<=t0+4096,'refcount: destroying the only user frees the source')
 const a=addLens('green','circle'),b=addLens('green','circle');await frames(3)
 const t2=surface.stats.textureBytes
 destroyLens(a);await frames(3)
 assert(surface.stats.textureBytes===t2,'refcount: shared source survives sibling destroy')
 await expectColor(b,'green','refcount: surviving lens still paints the shared source')
 destroyLens(b);await frames(3)
 assert(surface.stats.textureBytes<=t0+4096,'refcount: the last user releases the shared source')

 // ---- budgets after all rounds
 const final=surface.stats.textureBytes
 const avg=list=>list.reduce((x,y)=>x+y,0)/list.length
 const cpuHead=avg(report.cpu.slice(0,10)),cpuTail=avg(report.cpu.slice(-10))
 assert(errors.length===0,`no engine errors: ${errors.slice(0,3).join(' | ')}`)
 surface.destroy()
 return {baseline,final,maxTex:Math.max(...report.tex),cpuHead,cpuTail,rounds:report.rounds}
}

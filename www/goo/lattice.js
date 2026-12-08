import {createRecursiveScene} from './orb/three-scene.js'
const error=document.querySelector('#error'),stats=document.querySelector('#stats')
try{
    const renderer=await createRecursiveScene(document.querySelector('#lattice'),{onError(e){error.textContent=e.message;console.error(e)}})
    document.querySelector('#density').onchange=e=>renderer.update({level:Number(e.target.value)})
    document.querySelector('#appearance').onchange=e=>{const dark=e.target.value==='dark';document.documentElement.toggleAttribute('data-dark',dark);renderer.update({dark})}
    document.querySelector('#layered').onchange=e=>renderer.update({layered:e.target.checked})
    document.querySelector('#zoom').oninput=e=>renderer.update({zoom:Number(e.target.value)})
    document.querySelector('#autorotate').onchange=e=>renderer.update({autorotate:e.target.checked})
    document.querySelector('#pause').onclick=e=>{const paused=e.target.getAttribute('aria-pressed')!=='true';e.target.setAttribute('aria-pressed',String(paused));e.target.textContent=paused?'Play':'Pause';renderer.update({paused})}
    const timer=setInterval(()=>{const s=renderer.stats;stats.textContent=`${s.instances.toLocaleString()} cubes · ${s.drawCalls} draws (${s.glassDrawCalls} glass) · ${s.backdropCopies} depth copies\n${s.frameMs.toFixed(1)} ms frame · p95 ${s.p95Ms.toFixed(1)} ms · CPU ${s.cpuMs.toFixed(2)} ms · GPU ${s.gpuMs===null?'unavailable':s.gpuMs.toFixed(2)+' ms'}\n${((s.textureBytes+s.instanceBytes)/1048576).toFixed(1)} MiB buffers/textures (est.) · ${s.dpr}× DPR`},500)
    window.addEventListener('pagehide',()=>{clearInterval(timer);renderer.destroy()},{once:true})
    window.latticeStudy=renderer
}catch(e){error.textContent=e.message;console.error(e)}

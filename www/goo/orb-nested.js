import {createNestedOrbScene} from './orb/nested.js'
const canvas=document.querySelector('canvas'),output=document.querySelector('#stats'),pause=document.querySelector('#pause')
let playing=true
try {
    const scene=await createNestedOrbScene(canvas,{onError:error=>{output.textContent=error.message}})
    window.nestedScene=scene
    pause.addEventListener('click',()=>{playing=!playing;scene.update({playing});pause.textContent=playing?'Pause':'Play'})
    document.querySelector('#speed').addEventListener('input',event=>scene.update({speed:Number(event.target.value)}))
    const timer=setInterval(()=>{
        const s=scene.stats
        output.textContent=`${s.instances} bubbles · CPU ${s.cpuMs.toFixed(1)}ms · textures ${(s.textureBytes/1048576).toFixed(1)}MiB · ${s.targets} targets`
    },500)
    addEventListener('pagehide',()=>{clearInterval(timer);scene.destroy()},{once:true})
}catch(error){output.textContent=error.message}

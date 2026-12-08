import {createGlassSurface,createMaskShape} from '../../src/index.js'
import {createHTMLSource,htmlInCanvas} from './orb-html.js'
import {createDOMSource} from './orb-dom.js'

const stats=document.querySelector('#stats'),live=document.querySelector('#live'),art=document.querySelector('#art')
const onError=error=>{stats.textContent=error.message;console.error(error)}
const surface=await createGlassSurface(document.querySelector('#surface'),{onError})
// Browsers without HTML-in-Canvas fall back to the snapshot adapter, which cannot follow CSS animation.
const source=htmlInCanvas?createHTMLSource(live,{slot:art,onError}):createDOMSource(live,{live:true,onError})
if(!htmlInCanvas)document.querySelector('#mode').textContent='this browser has no HTML-in-Canvas: snapshot fallback'
surface.addContent(art,{source,appearance:'light'})

const panel=await createMaskShape({draw(p,n){const s=n/100;p.scale(s,s);p.beginPath();p.roundRect(13,26,74,48,14);p.fill()}})
const lenses=[[null,340,.27,.12],[panel,380,.58,.38]].map(([shape,size,left,top])=>{
    const element=document.createElement('div')
    element.className='goop-orb';element.tabIndex=0;element.setAttribute('role','group');element.setAttribute('aria-label','Elastic glass. Drag or use arrow keys to stretch. Command-drag to move.')
    Object.assign(element.style,{width:`${size}px`,left:`${left*100}%`,top:`${top*100}%`})
    document.querySelector('#lenses').append(element)
    let x=0,y=0
    return surface.add(element,{shape,appearance:'light',onMove(delta){x+=delta.x;y+=delta.y;element.style.translate=`${x}px ${y}px`}})
})

const clock=document.querySelector('#clock'),tick=()=>{clock.textContent=new Date().toLocaleTimeString([], {hour12:false})}
tick();const ticking=setInterval(tick,1000)
const timer=setInterval(()=>{const s=surface.stats;stats.textContent=`${htmlInCanvas?'HTML-in-Canvas':'snapshot'} · ${s.visible} lenses · CPU ${s.cpuMs.toFixed(2)} ms · ${(s.textureBytes/1048576).toFixed(1)} MiB`},500)
window.addEventListener('pagehide',()=>{clearInterval(ticking);clearInterval(timer);for(const lens of lenses)lens.destroy();surface.destroy();source.destroy();panel.destroy()},{once:true})
window.htmlStudy={surface,source,ready:true}

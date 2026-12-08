import {createGlassSurface} from 'glassen'
import {createCRTSource} from 'glassen/crt'
const source=document.createElement('canvas');source.width=160;source.height=100
const pen=source.getContext('2d')
pen.fillStyle='#050508';pen.fillRect(0,0,160,100)
for(let y=0;y<100;y+=8)for(let x=0;x<160;x+=8){pen.fillStyle=`hsl(${200+x+y} 75% 55%)`;pen.fillRect(x+1,y+1,5,5)}
pen.fillStyle='#050508';pen.fillRect(22,30,116,40)
pen.fillStyle='#fff';pen.font='bold 23px monospace';pen.textAlign='center';pen.fillText('GLASS',80,56)
const crt=createCRTSource({sample:()=>({image:source,version:1})},{preset:'clean',settings:{exposure:1}})
const surface=await createGlassSurface(document.querySelector('#surface canvas'))
surface.addContent(document.querySelector('#content'),{source:crt})
for(const element of document.querySelectorAll('.lens')) {
    let x=0,y=0
    surface.add(element,{appearance:'light',onMove:delta=>{x+=delta.x;y+=delta.y;element.style.transform=`translate(${x}px,${y}px)`}})
}
document.querySelector('#exposure').oninput=event=>crt.update({settings:{exposure:+event.target.value}})
window.demo={surface,crt}
const timer=setInterval(()=>{document.querySelector('#stats').textContent=`${surface.stats.instances} lenses · ${surface.stats.uploads} glass uploads/frame · ${(surface.stats.textureBytes/1024/1024).toFixed(1)} MiB textures`},500)
addEventListener('pagehide',()=>{clearInterval(timer);surface.destroy();crt.destroy()},{once:true})

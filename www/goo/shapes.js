import {createGlassSurface,createMaskShape,createPathShape} from '../../src/index.js'
import {createAsciiSource} from './orb/ascii-source.js'

const stage=document.querySelector('#stage'),list=document.querySelector('#shapes'),stats=document.querySelector('#stats')
const surface=await createGlassSurface(document.querySelector('#surface'),{onError(error){stats.textContent=error.message;console.error(error)}})
let dark=false,version=0
const artCanvas=document.createElement('canvas'),artContext=artCanvas.getContext('2d')
let key=''
const type={sample(frame){
    const next=[frame.pixelWidth,frame.pixelHeight,dark].join(':')
    if(next!==key){key=next;version++;artCanvas.width=frame.pixelWidth;artCanvas.height=frame.pixelHeight
        const p=artContext,w=artCanvas.width,h=artCanvas.height,dpr=frame.pixelWidth/frame.width
        p.scale(dpr,dpr);p.fillStyle=dark?'#000':'#fff';p.fillRect(0,0,w,h)
        p.strokeStyle=dark?'#343434':'#dedede';p.lineWidth=.7
        for(let x=0;x<frame.width;x+=24){p.beginPath();p.moveTo(x,0);p.lineTo(x,frame.height);p.stroke()}
        for(let y=0;y<frame.height;y+=24){p.beginPath();p.moveTo(0,y);p.lineTo(frame.width,y);p.stroke()}
        p.font='650 82px -apple-system,BlinkMacSystemFont,sans-serif';p.fillStyle=dark?'#d9d9d9':'#434343'
        for(let y=120;y<frame.height;y+=270)for(let x=-50;x<frame.width;x+=480)p.fillText('liquid / type',x,y)
        p.fillStyle='#e95440';p.fillRect(frame.width*.495,0,8,frame.height)
    }
    return {image:artCanvas,version}
}}
const moire=createAsciiSource({preset:'moire',opacity:.28,scale:1,zoom:.9,speed:.25,dark:false})
const content=surface.addContent(document.querySelector('#art'),{source:type,appearance:'light'})
const rounded=(width,height,radius)=>createMaskShape({draw(p,n){const s=n/100;p.scale(s,s);p.beginPath();p.roundRect(50-width/2,50-height/2,width,height,radius);p.fill()}})
const definitions=[
    ['Orb','original field',null],
    ['Panel','rounded rectangle',await rounded(74,58,12)],
    ['Pill','button / tab',await rounded(80,30,15)],
    ['Ellipse','oval',await createMaskShape({draw(p,n){p.beginPath();p.ellipse(n/2,n/2,n*.38,n*.24,0,0,Math.PI*2);p.fill()}})],
    ['Star','concave path',await createPathShape('M50 3 L61 35 L97 35 L68 56 L79 91 L50 70 L21 91 L32 56 L3 35 L39 35 Z')],
    ['Ring','a real hole',await createMaskShape({draw(p,n){p.beginPath();p.arc(n/2,n/2,n*.36,0,Math.PI*2);p.arc(n/2,n/2,n*.19,0,Math.PI*2,true);p.fill()}})],
    ['Type','glyph outline',await createMaskShape({draw(p,n){p.font=`700 ${n*.78}px -apple-system,BlinkMacSystemFont,sans-serif`;p.textAlign='center';p.textBaseline='middle';p.fillText('a',n/2,n*.46)}})],
    ['Custom','SVG Bézier path',await createPathShape(document.querySelector('#path').value)],
]
const mounts=[]
for(const [label,description,shape]of definitions){
    const figure=document.createElement('figure'),element=document.createElement('div'),caption=document.createElement('figcaption')
    element.className='goop-orb';element.tabIndex=0;element.setAttribute('role','group');element.setAttribute('aria-label',`${label} glass. Drag or use arrow keys to stretch. Command-drag to move.`)
    const name=document.createElement('span'),detail=document.createElement('span');name.textContent=label;detail.textContent=description;caption.append(name,detail)
    figure.append(element,caption);list.append(figure)
    let x=0,y=0
    mounts.push(surface.add(element,{shape,appearance:'light',onMove(delta){x+=delta.x;y+=delta.y;element.style.translate=`${x}px ${y}px`}}))
}
document.querySelector('#appearance').onchange=event=>{
    dark=event.target.value==='dark';document.documentElement.toggleAttribute('data-dark',dark)
    for(const mount of mounts)mount.update({appearance:dark?'dark':'light'})
    moire.update({dark});content.update({appearance:dark?'dark':'light'})
}
document.querySelector('#backdrop').onchange=event=>content.update({source:event.target.value==='moire'?moire:type})
document.querySelector('#custom').onsubmit=async event=>{
    event.preventDefault();const message=document.querySelector('#message')
    try{const shape=await createPathShape(document.querySelector('#path').value);mounts.at(-1).update({shape});definitions.at(-1)[2].destroy();definitions.at(-1)[2]=shape;message.textContent='Applied. Pull it.'}
    catch(error){message.textContent=error.message}
}
const timer=setInterval(()=>{const s=surface.stats;stats.textContent=`${s.visible} shapes · ${s.drawCalls} glass draw${s.drawCalls===1?'':'s'} · CPU ${s.cpuMs.toFixed(2)} ms · ${(s.textureBytes/1048576).toFixed(1)} MiB`},500)
window.addEventListener('pagehide',()=>{clearInterval(timer);surface.destroy();for(const [, ,shape]of definitions)shape?.destroy()},{once:true})
window.shapeStudy={surface,mounts,definitions,ready:true}

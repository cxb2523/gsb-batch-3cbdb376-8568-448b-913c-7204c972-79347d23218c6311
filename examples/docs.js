import {createGlassSurface,glassDefaults,initGlass} from 'glassen'
import wasm from 'glassen/wasm/goo_core_bg.wasm'
import 'glassen/style.css'

await initGlass(wasm)
const defaults=await glassDefaults(),form=document.querySelector('#controls'),scene=document.querySelector('#scene')
const image=document.createElement('canvas'),pen=image.getContext('2d'),lenses=[],pictures=new Map()
let revision=0,frame={width:800,height:400,pixelWidth:1600,pixelHeight:800},siteDark=matchMedia('(prefers-color-scheme:dark)').matches
// Draw at the content's own size so type and photographs keep their proportions at every width.
const source={sample(next){
    if(next.pixelWidth!==frame.pixelWidth||next.pixelHeight!==frame.pixelHeight||next.width!==frame.width){frame=next;paint()}
    return {image,version:revision}
}}
const surface=await createGlassSurface(document.querySelector('canvas'),{onError:error=>{document.querySelector('#error').textContent=error.message}})
const content=surface.addContent(document.querySelector('#content'),{source})
const input=name=>form.elements.namedItem(name),number=name=>+input(name).value
const sliders={
    instances:['Instances',1,12,1,1],size:['Size',160,720,10,520],
    refraction:['Refraction',0,350,1,defaults.refraction],dispersion:['Dispersion',0,12,.1,defaults.dispersion],
    shadow:['Shadow',0,2,.05,defaults.shadow],highlights:['Highlights',0,3,.05,defaults.highlights],
    fontSize:['Size',32,240,1,156],weight:['Weight',100,900,100,900],
    leading:['Leading',.5,2,.01,1],tracking:['Tracking',-.1,.3,.005,0],opacity:['Opacity',0,1,.01,1],
}
for(const [name,[label,min,max,step,value]] of Object.entries(sliders)){
    const row=document.createElement('label');row.htmlFor=name
    row.innerHTML=`<span class="gpc-key">${label}</span><input type="range" id="${name}" name="${name}" min="${min}" max="${max}" step="${step}" value="${value}"><output for="${name}">${value}</output>`
    document.querySelector(name in defaults||['instances','size'].includes(name)?'#glass-ranges':'#type-ranges').append(row)
}
if(!('letterSpacing' in pen)){input('tracking').disabled=true;input('tracking').title='Letter spacing needs a newer browser.'}
// Each content example remembers its controls; returning to Type restores its exact settings.
const glassFields=['appearance','instances','size','refraction','dispersion','shadow','highlights']
const initialType=Object.fromEntries(glassFields.map(name=>[name,input(name).value]))
const initialImage={...initialType,size:460,refraction:240,dispersion:6,shadow:1.2,highlights:1.4}
const shoreline={url:'/images/shoreline.jpg',focus:[.5,.48]}
let mode='type',settings={type:{...initialType},image:{...initialImage}},photo=shoreline
function switchContent(){
    const next=input('content').value
    if(next===mode)return
    settings[mode]=Object.fromEntries(glassFields.map(name=>[name,input(name).value]))
    mode=next
    for(const [name,value] of Object.entries(settings[mode]))input(name).value=value
    syncLenses(true)
}
function appearance(){return input('appearance').value==='auto'?(siteDark?'dark':'light'):input('appearance').value}
function picture(url){
    if(!pictures.has(url)){const element=new Image();element.decoding='async';element.onload=()=>{if(photo.url===url){document.querySelector('#error').textContent='';paint()}};element.onerror=()=>{if(photo.url===url)document.querySelector('#error').textContent='This image could not be loaded. Choose another image.'};element.src=url;pictures.set(url,element)}
    return pictures.get(url)
}
/** Cover the content box, keeping the photograph's subject (`focus`, fractions of its size) in view. */
function drawPicture(){
    const element=picture(photo.url)
    if(!element.naturalWidth)return
    const [fx,fy]=photo.focus
    const scale=Math.max(frame.width/element.naturalWidth,frame.height/element.naturalHeight),width=element.naturalWidth*scale,height=element.naturalHeight*scale
    const x=Math.min(0,Math.max(frame.width-width,frame.width/2-fx*width)),y=Math.min(0,Math.max(frame.height-height,frame.height/2-fy*height))
    pen.drawImage(element,x,y,width,height)
}
function paint(){
    if(image.width!==frame.pixelWidth)image.width=frame.pixelWidth
    if(image.height!==frame.pixelHeight)image.height=frame.pixelHeight
    const scale=frame.pixelWidth/frame.width;pen.setTransform(scale,0,0,scale,0,0)
    pen.clearRect(0,0,frame.width,frame.height);pen.globalAlpha=1
    if(input('content').value==='image')drawPicture();else drawType()
    revision++
}
function draw(){
    const look=appearance(),kind=input('content').value;document.documentElement.dataset.theme=look
    form.querySelector('#type-fields').hidden=kind!=='type';form.querySelector('#image-fields').hidden=kind!=='image'
    scene.dataset.content=kind
    document.querySelector('#photo-credit').hidden=photo!==shoreline
    paint()
    content.update({appearance:look,source})
}
function drawType(){
    pen.fillStyle=getComputedStyle(document.body).color;pen.globalAlpha=number('opacity')
    // Type scales with the stage, as it did on the fixed 800-pixel artboard.
    const size=number('fontSize')*frame.width/800,lines=input('text').value.split('\n')
    pen.font=`${number('weight')} ${size}px ${input('font').value}`
    pen.textAlign='center';pen.textBaseline='middle'
    if('letterSpacing' in pen)pen.letterSpacing=`${number('tracking')*size}px`
    lines.forEach((line,index)=>pen.fillText(line,frame.width/2,frame.height/2+(index-(lines.length-1)/2)*size*number('leading')))
}
function syncLenses(reset=false){
    const count=number('instances')
    while(lenses.length>(reset?0:count)){const lens=lenses.pop();lens.mount.destroy();lens.element.remove()}
    while(lenses.length<count){
        const element=document.createElement('div');element.className='goop-orb lens';element.tabIndex=0
        element.setAttribute('role','group');element.setAttribute('aria-label',`Glass lens ${lenses.length+1}. Drag to stretch. Hold Command to move.`)
        scene.append(element)
        const lens={element,x:0,y:0}
        lens.mount=surface.add(element,{onMove(delta){lens.x+=delta.x;lens.y+=delta.y;element.style.transform=`translate(${lens.x}px,${lens.y}px)`}})
        lenses.push(lens)
    }
    const columns=Math.min(count,4),rows=Math.ceil(count/columns)
    const size=number('size')
    lenses.forEach((lens,index)=>{
        lens.element.style.width=`${size}px`
        lens.element.style.left=`calc(50% - ${size/2}px + ${(index%columns-(columns-1)/2)*Math.min(140,scene.clientWidth/columns)}px)`
        lens.element.style.top=`calc(50% - ${size/2}px + ${(Math.floor(index/columns)-(rows-1)/2)*100}px)`
        lens.element.tabIndex=input('interactive').checked?0:-1
        lens.mount.update({appearance:appearance(),interactive:input('interactive').checked,...Object.fromEntries(['refraction','dispersion','shadow','highlights'].map(name=>[name,number(name)]))})
    })
}
function update(event){
    if(event?.target?.name==='content')switchContent()
    for(const range of form.querySelectorAll('input[type=range]')){
        range.nextElementSibling.value=range.value
        range.style.setProperty('--progress',`${(range.value-range.min)/(range.max-range.min)*100}%`)
    }
    const name=event?.target?.name
    if(!name||[...drawn,'appearance'].includes(name))draw()
    if(!name||name==='content'||!drawn.includes(name))syncLenses()
}
const drawn=['content','text','font','fontSize','weight','leading','tracking','opacity']
form.addEventListener('input',update)
function forgetUpload(){if(photo!==shoreline){pictures.delete(photo.url);URL.revokeObjectURL(photo.url);photo=shoreline}}
input('upload').addEventListener('change',event=>{
    const file=event.target.files?.[0];if(!file)return
    if(!file.type.startsWith('image/')){document.querySelector('#error').textContent='Choose an image file.';return}
    forgetUpload();photo={url:URL.createObjectURL(file),focus:[.5,.5]};draw()
})
form.addEventListener('reset',()=>queueMicrotask(()=>{
    mode='type';settings={type:{...initialType},image:{...initialImage}}
    forgetUpload()
    document.querySelector('#error').textContent='';syncLenses(true);update()
}))
addEventListener('message',event=>{if(event.source===parent&&event.data?.type==='shader-docs-theme'){siteDark=event.data.dark;update()}})
const resize=new ResizeObserver(()=>{syncLenses();parent.postMessage({type:'shader-docs-size',height:document.body.getBoundingClientRect().height},'*')})
resize.observe(document.body);resize.observe(scene)
update()
window.addEventListener('pagehide',()=>{resize.disconnect();surface.destroy();forgetUpload()},{once:true})
document.documentElement.dataset.ready='true'

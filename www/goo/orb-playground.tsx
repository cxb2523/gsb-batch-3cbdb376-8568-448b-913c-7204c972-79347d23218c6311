import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Leva, useControls, folder } from 'leva'
import { GoopOrb, OrbContent, OrbSurface } from './orb-react'
import { orbDefaults, createHomepageCatSource, createAsciiSource, asciiPresets, type OrbSurfaceMount } from './orb.js'
import './orb-playground.css'

const light=await orbDefaults(),dark=await orbDefaults(true)
const query=new URLSearchParams(location.search)
const contentOptions=['Homepage cat','Type','None']
const initialContent=contentOptions.includes(query.get('content')??'')?query.get('content')!:'Type'
function Movable({size,children,source,...props}:Parameters<typeof GoopOrb>[0]) {
    const position=useRef({x:0,y:0})
    return <div className="orb-demo-scene" style={{width:size}}>
        {(source||children!==undefined)&&<OrbContent size={size} source={source} appearance={props.appearance} style={{width:'100%'}}>{children}</OrbContent>}
        <GoopOrb {...props} size={size} style={{position:'absolute',inset:0,width:'100%'}} onMove={(delta,element)=>{
            position.current.x+=delta.x;position.current.y+=delta.y
            element.style.translate=`${position.current.x}px ${position.current.y}px`
        }}/>
    </div>
}
function EditableType({leading,tracking}:{leading:number;tracking:number}){
    return <span className="orb-type" style={{lineHeight:leading,letterSpacing:`${tracking}em`}} contentEditable="plaintext-only" suppressContentEditableWarning role="textbox" aria-label="Text beneath the glass" spellCheck={false}>hello</span>
}
function Playground() {
    const [collapsed,setCollapsed]=useState(matchMedia('(max-width:800px)').matches)
    const [systemDark,setSystemDark]=useState(matchMedia('(prefers-color-scheme: dark)').matches)
    const [cat,setCat]=useState<ReturnType<typeof createHomepageCatSource>|null>(null)
    const [ascii]=useState(()=>createAsciiSource())
    const surface=useRef<OrbSurfaceMount|null>(null),meter=useRef<HTMLOutputElement>(null)
    const values=useControls({
        appearance:{value:query.get('appearance')??'light',options:['light','dark','system']},
        instances:{value:Number(query.get('count')??1),min:1,max:32,step:1},
        size:{value:Number(query.get('size')??521),min:58,max:900,step:1},
        content:{value:initialContent,options:contentOptions},
        contentScale:{value:1.6,min:.5,max:1.6,step:.01},
        mood:{value:'calm',options:['calm','happy','curious','wide','love','sleepy','asleep']},
        Type:folder({leading:{value:.66,min:.6,max:2.5,step:.01},tracking:{value:.01,min:-.12,max:.4,step:.005}},{collapsed:initialContent!=='Type'}),
        ASCII:folder({art:true,opacity:{value:.32,min:0,max:1,step:.01},colored:{label:'artist colors',value:false},artPreset:{label:'preset',value:Object.hasOwn(asciiPresets,query.get('art')??'')?query.get('art')!:'trefoil',options:Object.fromEntries(Object.entries(asciiPresets).map(([key,preset])=>[preset.label,key]))},zoom:{value:.9,min:.4,max:2,step:.05},grain:{value:.7,min:.6,max:2,step:.05},speed:{value:1,min:0,max:3,step:.1}},{collapsed:false}),
        Glass:folder({refraction:{value:light.refraction,min:0,max:350,step:1},dispersion:{value:light.dispersion,min:0,max:12,step:.1},shadow:{value:light.shadow,min:0,max:2,step:.01},highlights:{value:light.highlights,min:0,max:3,step:.01},interactive:true},{collapsed:true}),
    })
    const isDark=values.appearance==='dark'||(values.appearance==='system'&&systemDark),appearance=isDark?'dark':'light'
    useEffect(()=>{const source=createHomepageCatSource();setCat(source);return()=>source.destroy()},[])
    useEffect(()=>{cat?.update({mood:values.mood,scale:values.contentScale,palette:{'--goo':isDark?'#fff':'#141416','--eye':isDark?'#000':'#fff','--blush':'transparent','--blush-a':'0'}})},[cat,values.mood,values.contentScale,isDark])
    useEffect(()=>{ascii.update({dark:isDark,scale:values.grain,speed:values.speed,opacity:values.opacity,colored:values.colored,preset:values.artPreset,zoom:values.zoom})},[ascii,isDark,values.grain,values.speed,values.opacity,values.colored,values.artPreset,values.zoom])
    useEffect(()=>{
        const media=matchMedia('(prefers-color-scheme: dark)'),change=()=>setSystemDark(media.matches)
        const narrow=matchMedia('(max-width:800px)'),collapse=()=>setCollapsed(narrow.matches)
        media.addEventListener('change',change);narrow.addEventListener('change',collapse);collapse()
        return()=>{media.removeEventListener('change',change);narrow.removeEventListener('change',collapse)}
    },[])
    useEffect(()=>{document.documentElement.style.colorScheme=appearance;document.body.style.background=(isDark?dark:light).background;document.body.style.color=isDark?'white':'#141416'},[isDark,appearance])
    useEffect(()=>{
        const timer=setInterval(()=>{const s=surface.current?.stats;if(s&&meter.current)meter.current.textContent=`${s.cpuMs.toFixed(1)} ms CPU · ${(s.textureBytes/1048576).toFixed(1)} MB textures`},500)
        return()=>clearInterval(timer)
    },[])
    const size=values.instances===1?values.size:Math.min(values.size,Math.max(110,840/Math.ceil(Math.sqrt(values.instances))))
    const options={appearance,refraction:values.refraction,dispersion:values.dispersion,shadow:values.shadow,highlights:values.highlights,interactive:values.interactive} as const
    return <>
        <OrbSurface className="orb-playground" onReady={value=>{surface.current=value;(window as Window&{orbSurface?:OrbSurfaceMount}).orbSurface=value}}>
            {values.art&&<OrbContent source={ascii} appearance={appearance} label={`Animated ASCII ${asciiPresets[values.artPreset].label}`} style={{position:'absolute',inset:0,width:'100%',height:'100%',aspectRatio:'auto'}}/>}
            <main className={values.instances===1?'single':'collection'} style={{gridTemplateColumns:values.instances===1?undefined:`repeat(${Math.ceil(Math.sqrt(values.instances))},minmax(0,1fr))`}}>
                {Array.from({length:values.instances},(_,i)=><Movable key={i} {...options} size={size} source={values.content==='Homepage cat'?cat:undefined}>
                    {values.content==='Type'?<div className="orb-demo-content" style={{transform:`scale(${values.contentScale})`}}><EditableType leading={values.leading} tracking={values.tracking}/></div>:undefined}
                </Movable>)}
            </main>
            <footer><output ref={meter}/></footer>
        </OrbSurface>
        <Leva collapsed={{collapsed,onChange:setCollapsed}} titleBar={{title:'Glass'}} oneLineLabels/>
    </>
}
createRoot(document.getElementById('root')!).render(<StrictMode><Playground/></StrictMode>)

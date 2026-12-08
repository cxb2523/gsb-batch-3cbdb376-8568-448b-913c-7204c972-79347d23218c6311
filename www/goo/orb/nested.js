import {load} from './core.js'
import {createNestedCore,loadNested} from './nested-core.js'
import {createNestedRenderer} from './nested-renderer.js'

/** A live nested scene owns its clock, Rust world, and context-local target pool. */
export async function createNestedOrbScene(canvas,{seed=7341,speed=.6,playing=true,onError=console.error}={}) {
    await load()
    const core=await createNestedCore({seed,speed})
    canvas.style.setProperty("--scene-aspect",core.width/core.height)
    canvas.style.aspectRatio=`${core.width}/${core.height}`
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false})
    if(!gl){core.destroy();throw new Error('Nested glass needs WebGL 2.')}
    const abort=new AbortController(),{signal}=abort,reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const stats={cpuMs:0,intervalMs:0,frames:0,instances:core.layout.length,textureBytes:0,targets:0,drawCalls:0,copiedPixels:0,allocations:0}
    let renderer,raf=0,previous=0,ratio=0,disposed=false,lost=false,visible=true
    const awake=()=>{if(!raf&&!disposed&&!lost&&!document.hidden&&visible)raf=requestAnimationFrame(stamp=>{try{draw(stamp)}catch(error){playing=false;onError(error)}})}
    function paint(elapsed){
        const start=performance.now(),next=Math.max(.01,canvas.getBoundingClientRect().width/core.width)*(devicePixelRatio||1)
        if(next!==ratio){
            renderer?.destroy();ratio=next
            canvas.width=Math.round(core.width*ratio);canvas.height=Math.round(core.height*ratio)
            renderer=createNestedRenderer(gl,{width:core.width,height:core.height,pixelRatio:ratio,layout:core.layout,optics:core.optics})
        }
        const sample=core.sample(elapsed);renderer.render(sample.frame,sample.cores,sample.warps,sample.time)
        Object.assign(stats,renderer.stats,{cpuMs:performance.now()-start,frames:stats.frames+1})
    }
    function draw(stamp){
        raf=0;if(disposed||lost)return
        paint(previous&&playing&&!reduced.matches?(stamp-previous)/1000:0)
        stats.intervalMs=previous?stamp-previous:0
        previous=stamp
        if(playing&&!reduced.matches)awake()
    }
    const resume=()=>{cancelAnimationFrame(raf);raf=0;previous=0;awake()}
    const resize=new ResizeObserver(resume);resize.observe(canvas)
    const intersection=new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;resume()});intersection.observe(canvas)
    window.addEventListener('resize',resume,{signal});document.addEventListener('visibilitychange',resume,{signal});reduced.addEventListener('change',resume,{signal})
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;cancelAnimationFrame(raf);raf=0;renderer?.destroy();renderer=null;ratio=0},{signal})
    canvas.addEventListener('webglcontextrestored',()=>{lost=false;resume()},{signal})
    awake()
    return {
        stats,
        update(options={}){if(disposed)return;if(options.speed!==undefined)core.setSpeed(options.speed);if(options.playing!==undefined)playing=options.playing;resume()},
        draw(elapsed=0){if(disposed||lost)return;playing=false;cancelAnimationFrame(raf);raf=0;previous=0;stats.intervalMs=0;paint(elapsed)},
        destroy(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);abort.abort();resize.disconnect();intersection.disconnect();renderer?.destroy();core.destroy()},
    }
}

export async function initNestedGlass({lens,scene}={}) { await Promise.all([load(lens),loadNested(scene)]) }

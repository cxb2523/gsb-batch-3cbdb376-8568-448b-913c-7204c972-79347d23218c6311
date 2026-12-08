import { load, Orb, orb_canvas, orb_appearance } from './core.js'
import { createGlass, STRIDE } from './glass.js'
import { createTexture } from './texture.js'
import { attachInput } from './input.js'
import { createScene } from './scene.js'
import {createShapeTexture} from './shapes.js'
import {createBackdrop} from './backdrop.js'

/** One clock/context per surface; source identity shares uploads, not spring state. */
export async function createOrbSurface(canvas, { onError=console.error, standalone=false } = {}) {
    await load()
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false})
    if(!gl)throw new Error('This browser cannot draw the glass: WebGL 2 is unavailable.')
    const maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE)
    const reference=orb_canvas(), entries=new Set(), contents=new Set(), sources=new Map(), shapes=new Map(), abort=new AbortController(), {signal}=abort
    const scheme=matchMedia('(prefers-color-scheme: dark)'),reduced=matchMedia('(prefers-reduced-motion: reduce)')
    let glass=createGlass(gl),scene=null,raf=0,disposed=false,lost=false,canvasVisible=true,data=new Float32Array(STRIDE),previous=0,paintScale=0
    const backdrop=createBackdrop(gl),start=performance.now(),clock=()=>(performance.now()-start)/1000
    const stats={instances:0,visible:0,drawCalls:0,sceneDrawCalls:0,backdropCopies:0,uploads:0,frames:0,cpuMs:0,intervalMs:0,textureBytes:0}
    const wake=()=>{if(!raf&&!disposed&&!lost&&!document.hidden)raf=requestAnimationFrame(draw)}
    const release=source=>{
        const item=sources.get(source)
        if(!item || --item.refs)return
        item.unsubscribe?.();source?.setActive?.(false,item);item.gpu?item.gpu.dispose():item.raw?.dispose()
        sources.delete(source)
    }
    const retain=source=>{
        if(sources.has(source)){sources.get(source).refs++;return}
        sources.set(source,{refs:1,version:undefined,raw:null,gpu:null,flip:0,unsubscribe:source?.subscribe?.(wake),active:false})
    }
    const retainShape=shape=>{if(!shape)return;const item=shapes.get(shape);if(item)item.refs++;else shapes.set(shape,{refs:1,raw:null})}
    const releaseShape=shape=>{const item=shapes.get(shape);if(!item||--item.refs)return;item.raw?.dispose();shapes.delete(shape)}
    const setShape=(entry,shape)=>{if(shape)shape.apply(entry.orb);else entry.orb.clear_shape()}
    const appearance=entry=>{
        const o=entry.options
        entry.optics=orb_appearance(o.appearance==='dark'||((o.appearance??'system')==='system'&&scheme.matches),o.refraction??NaN,o.dispersion??NaN,o.shadow??NaN,o.highlights??NaN)
        entry.element.dataset.appearance=entry.optics[13]?'dark':'light'
        entry.element.style.setProperty('--orb-paint-scale',entry.optics[15]/reference)
    }
    const resize=new ResizeObserver(wake);resize.observe(canvas)
    const intersection=new IntersectionObserver(records=>{
        for(const record of records)if(record.target===canvas){
            canvasVisible=record.isIntersecting
            if(!canvasVisible){
                for(const entry of entries)entry.input.cancel()
                for(const [source,item]of sources){if(item.active)source?.setActive?.(false,item);item.active=false}
            }
        }
        wake()
    });intersection.observe(canvas)
    function draw(timestamp) {
        raf=0
        if(disposed||lost||document.hidden||!canvasVisible)return
        const begin=performance.now(),dpr=devicePixelRatio||1,now=(timestamp-start)/1000
        const layouts=[]
        for(const entry of entries){
            const position=entry.orb.position(now,reduced.matches)
            const x=position[0]-entry.position[0],y=position[1]-entry.position[1]
            if(x||y)entry.options.onMove?.({x,y},entry.element)
            entry.position[0]=position[0];entry.position[1]=position[1]
            const rect=entry.element.getBoundingClientRect(),size=(entry.options.shape?Math.max:Math.min)(rect.width,rect.height)
            const geometry=entry.orb.frame(now,size,reduced.matches),extent=size*geometry[3]/reference
            entry.size=size
            layouts.push({entry,rect,size,geometry,extent})
        }
        if(standalone&&layouts.length){
            const scale=layouts[0].geometry[3]/reference,rest=Math.ceil(layouts[0].entry.optics[15]/reference)
            // Bucket the backing canvas so a spring doesn't reallocate it on every frame.
            const next=scale<=rest?rest:Math.max(paintScale,Math.ceil(scale))
            if(next!==paintScale){paintScale=next;canvas.style.setProperty('--orb-paint-scale',next)}
        }
        const bounds=canvas.getBoundingClientRect()
        const width=Math.max(1,Math.round(bounds.width*dpr)),height=Math.max(1,Math.round(bounds.height*dpr))
        if(canvas.width!==width || canvas.height!==height){canvas.width=width;canvas.height=height}
        const visible=[],contentLayouts=[],requests=new Map()
        const requestSource=(entry,size,width=size,height=size)=>{
            entry.textureWidth=Math.max(1,Math.ceil(width*dpr));entry.textureHeight=Math.max(1,Math.ceil(height*dpr))
            const source=entry.options.source??null,pixels=Math.max(1,Math.ceil(size*dpr)),request=requests.get(source)
            if(!request || request.pixels<pixels)requests.set(source,{time:now,look:entry.look,reduced:reduced.matches,size,pixels,width,height,pixelWidth:entry.textureWidth,pixelHeight:entry.textureHeight})
        }
        for(const entry of contents){
            const rect=entry.element.getBoundingClientRect(),size=Math.max(rect.width,rect.height)
            entry.rect=rect
            if(!size || bounds.right<0 || bounds.bottom<0 || bounds.left>innerWidth || bounds.top>innerHeight || rect.right<bounds.left || rect.bottom<bounds.top || rect.left>bounds.right || rect.top>bounds.bottom)continue
            contentLayouts.push({entry,rect:[rect.left-bounds.left,rect.top-bounds.top,rect.width,rect.height]})
            requestSource(entry,size,rect.width,rect.height)
        }
        for(const {entry,rect,size,geometry,extent} of layouts){
            const left=rect.left+(rect.width-extent)/2,top=rect.top+(rect.height-extent)/2
            if(!size || left+extent<Math.max(0,bounds.left) || top+extent<Math.max(0,bounds.top) || left>Math.min(innerWidth,bounds.right) || top>Math.min(innerHeight,bounds.bottom))continue
            const sceneBacked=contents.size>0&&!entry.options.source
            visible.push({entry,geometry,left:left-bounds.left,top:top-bounds.top,extent,sceneBacked,
                mapping:sceneBacked?[size/bounds.width,size/bounds.height,(rect.left+(rect.width-size)/2-bounds.left)/bounds.width,(rect.top+(rect.height-size)/2-bounds.top)/bounds.height]:[1,1,0,0]})
            if(!sceneBacked)requestSource(entry,size)
        }
        visible.sort((a,b)=>(a.entry.options.zIndex??0)-(b.entry.options.zIndex??0))
        stats.uploads=0;stats.drawCalls=0;stats.sceneDrawCalls=0;stats.backdropCopies=0
        try {
            for(const [source,item]of sources){
                const request=requests.get(source),active=!!request
                if(active!==item.active){source?.setActive?.(active,item);item.active=active}
                if(!request)continue
                request.owner=item
                if(source?.createRenderer){
                    if(Math.max(request.pixelWidth,request.pixelHeight)>maxTexture)throw new Error('Content exceeds the GPU texture limit.')
                    item.gpu??=source.createRenderer(gl)
                    const sample=item.gpu.render(request)
                    item.raw=sample.target;item.version=sample.version;item.flip=1
                    continue
                }
                let sample=source?.sample?.(request)
                if(source?.draw){
                    item.canvas??=document.createElement('canvas')
                    if(item.canvas.width!==request.pixelWidth)item.canvas.width=request.pixelWidth
                    if(item.canvas.height!==request.pixelHeight)item.canvas.height=request.pixelHeight
                    const pen=item.canvas.getContext('2d');pen.setTransform(1,0,0,1,0,0);pen.clearRect(0,0,request.pixelWidth,request.pixelHeight)
                    source.draw(pen,request);sample={image:item.canvas,version:timestamp}
                }
                const rawWidth=sample?.image?.naturalWidth??sample?.image?.width??0
                const rawHeight=sample?.image?.naturalHeight??sample?.image?.height??0
                const image=rawWidth>0&&rawHeight>0?sample.image:null
                const pixels=image?rawWidth:1,rows=image?rawHeight:1
                if(Math.max(pixels,rows)>maxTexture)throw new Error(`Content exceeds the GPU texture limit (${pixels}px).`)
                const nearest=sample?.sampling==='nearest'
                if(!item.raw || item.raw.width!==pixels || item.raw.height!==rows || item.nearest!==nearest || (!image&&item.image)){
                    item.raw?.dispose();item.raw=createTexture(gl,pixels,rows,{mipmap:!nearest,linear:!nearest});item.version=undefined;item.image=null;item.nearest=nearest
                }
                if(image&&(image!==item.image||!Object.is(sample.version,item.version))){
                    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,item.raw.texture)
                    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
                    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,image)
                    if(!nearest)gl.generateMipmap(gl.TEXTURE_2D)
                    item.image=image;item.version=sample.version;stats.uploads++
                }
            }
            if(contents.size){
                if(width>maxTexture||height>maxTexture)throw new Error(`Scene exceeds the GPU texture limit (${maxTexture}px).`)
                scene??=createScene(gl)
                const items=contentLayouts.map(({entry,rect})=>{
                    const item=sources.get(entry.options.source??null)
                    return {rect,version:item.version,texture:item.raw.texture,flip:item.flip}
                })
                stats.sceneDrawCalls=scene.render(items,width,height,bounds.width,bounds.height)
            }else if(scene){scene.dispose();scene=null}
            glass.clear(width,height)
            scene?.present(width,height)
            if(data.length<visible.length*STRIDE)data=new Float32Array(visible.length*STRIDE)
            let count=0,textures=[],dirty=[],background=scene?.texture
            const flush=()=>{if(count){glass.draw(data,count,textures,bounds.width,bounds.height);stats.drawCalls++}count=0;textures=[]}
            for(const {entry,geometry,left,top,extent,sceneBacked,mapping}of visible){
                if(sceneBacked&&dirty.some(rect=>left<rect[0]+rect[2]&&left+extent>rect[0]&&top<rect[1]+rect[2]&&top+extent>rect[1])){
                    flush();background=backdrop.capture(width,height);stats.backdropCopies++;dirty=[]
                }
                const item=sources.get(entry.options.source??null)
                const raw=sceneBacked?background:item.raw.texture
                const shape=entry.options.shape,field=shapes.get(shape)
                if(field&&!field.raw)field.raw=createShapeTexture(gl,shape)
                const needed=field?[raw,field.raw.texture]:[raw]
                if(new Set([...textures,...needed]).size>glass.limit)flush()
                for(const texture of needed)if(!textures.includes(texture))textures.push(texture)
                const offset=count*STRIDE
                data.set(geometry,offset);data.set(entry.optics,offset+28)
                data[offset+42]=sceneBacked?1:0
                data.set([left,top,extent,extent,textures.indexOf(raw),sceneBacked?1:item.flip,field?textures.indexOf(field.raw.texture):0,0],offset+44)
                data.set(mapping,offset+52)
                count++
                dirty.push([left,top,extent])
            }
            flush()
            stats.frames++;stats.instances=entries.size;stats.visible=visible.length
            stats.textureBytes=[...sources.values()].reduce((sum,s)=>sum+(s.gpu?.bytes??s.raw?.bytes??0),0)+(scene?.bytes??0)+backdrop.bytes+[...shapes.values()].reduce((sum,s)=>sum+(s.raw?.bytes??0),0)
            stats.cpuMs=performance.now()-begin;stats.intervalMs=previous?timestamp-previous:0;previous=timestamp
        } catch(error){if(!gl.isContextLost())onError(error);return}
        if((visible.length||contentLayouts.length) && !reduced.matches)wake()
    }
    const suspend=()=>{for(const entry of entries)entry.input.cancel();for(const [source,item]of sources){if(document.hidden){source?.setActive?.(false,item);item.active=false}}wake()}
    document.addEventListener('visibilitychange',suspend,{signal})
    reduced.addEventListener('change',wake,{signal})
    scheme.addEventListener('change',()=>{for(const entry of [...entries,...contents])appearance(entry);wake()},{signal})
    window.addEventListener('resize',wake,{signal});window.addEventListener('scroll',wake,{signal,capture:true,passive:true})
    canvas.parentElement.addEventListener('pointermove',event=>{
        if(event.buttons)return
        for(const entry of contents){
            if(!entry.options.source?.look)continue
            const r=entry.rect
            if(!r?.width||!r.height||event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)continue
            entry.look=[(event.clientX-r.left)/r.width*2-1,(event.clientY-r.top)/r.height*2-1]
            entry.options.source?.look?.(entry.look)
            break
        }
    },{signal,passive:true})
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;for(const item of shapes.values()){item.raw?.dispose();item.raw=null}cancelAnimationFrame(raf);raf=0;for(const entry of entries)entry.input.cancel();for(const [source,item]of sources){source?.setActive?.(false,item);item.active=false;item.gpu?.dispose();if(!item.gpu)item.raw?.dispose();item.raw=null;item.gpu=null}},{signal})
    canvas.addEventListener('webglcontextrestored',()=>{
        backdrop.dispose();glass=createGlass(gl);scene=null;for(const item of shapes.values())item.raw=null
        for(const item of sources.values()){item.raw=null;item.version=undefined;item.gpu=null}
        lost=false;wake()
    },{signal})
    return {
        stats,canvas,
        addContent(element,options={}) {
            if(disposed)throw new Error('This glass surface has been disposed.')
            const entry={element,options,look:[0,0]}
            appearance(entry);retain(options.source??null);contents.add(entry);resize.observe(element);intersection.observe(element);wake()
            let removed=false
            const mount={
                update(next={}) {
                    if(removed)return
                    const old=entry.options.source??null;entry.options={...entry.options,...next}
                    const source=entry.options.source??null
                    if(source!==old){release(old);retain(source)}
                    appearance(entry);wake()
                },
                destroy(){if(removed)return;removed=true;contents.delete(entry);resize.unobserve(element);intersection.unobserve(element);release(entry.options.source??null);wake()},
            }
            entry.destroy=mount.destroy
            return mount
        },
        add(element,options={}) {
            if(disposed)throw new Error('This glass surface has been disposed.')
            const entry={element,options,orb:new Orb(),size:1,look:[0,0],position:[0,0]}
            try{setShape(entry,options.shape)}catch(error){entry.orb.free();throw error}
            retainShape(options.shape);appearance(entry);retain(options.source??null)
            entry.input=attachInput(element,entry,clock,reduced,wake);entries.add(entry);resize.observe(element);intersection.observe(element);wake()
            let removed=false
            const mount={
                update(next={}) {
                    if(removed)return
                    if(Object.hasOwn(next,'shape')&&next.shape!==entry.options.shape){setShape(entry,next.shape);retainShape(next.shape);releaseShape(entry.options.shape)}
                    const old=entry.options.source??null;entry.options={...entry.options,...next}
                    const source=entry.options.source??null
                    if(source!==old){release(old);retain(source)}
                    if(entry.options.interactive===false)entry.input.cancel()
                    appearance(entry);wake()
                },
                destroy(){if(removed)return;removed=true;entry.input.destroy();entry.orb.free();releaseShape(entry.options.shape);entries.delete(entry);resize.unobserve(element);intersection.unobserve(element);release(entry.options.source??null);wake()},
            }
            entry.destroy=mount.destroy
            return mount
        },
        destroy(){
            if(disposed)return;disposed=true;cancelAnimationFrame(raf);abort.abort();resize.disconnect();intersection.disconnect()
            for(const entry of [...entries,...contents])entry.destroy()
            entries.clear();contents.clear();glass.dispose();scene?.dispose();backdrop.dispose()
        },
    }
}

/** Standalone convenience. Use one surface for a collection of lenses. */
export async function createOrb(canvas,options={}) {
    const surface=await createOrbSurface(canvas,{standalone:true})
    try {
        const entry=surface.add(canvas.parentElement,options)
        return {update:entry.update,stats:surface.stats,destroy(){entry.destroy();surface.destroy()}}
    } catch(error){surface.destroy();throw error}
}

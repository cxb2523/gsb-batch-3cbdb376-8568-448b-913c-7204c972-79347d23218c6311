import {createWebGLPipeline} from 'crt-shader/webgl'
import {createTexture} from '../www/goo/orb/texture.js'

/** Decorates a content source. Source lifetime stays with the caller; context-local resources are owned here. */
export function createCRTSource(source, options={}) {
    if(!source?.createRenderer && !source?.sample && !source?.draw)throw new TypeError('CRT needs a GPU, sampled image or canvas-drawing source.')
    let current={...options},destroyed=false
    const listeners=new Set(),renderers=new Set()
    const notify=()=>{for(const fn of listeners)fn()}
    const unsubscribe=source.subscribe?.(notify)
    return {
        subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},
        setActive(active,owner){source.setActive?.(active,owner)},
        look(point){source.look?.(point)},
        update(next={}){if(destroyed)throw new Error('CRT source was destroyed.');current={...current,...next,settings:{...current.settings,...next.settings}};notify()},
        createRenderer(gl) {
            if(destroyed)throw new Error('CRT source was destroyed.')
            const maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE)
            const pipeline=createWebGLPipeline(gl,{mipmaps:true})
            let upstream
            try{upstream=source.createRenderer?.(gl)}catch(error){pipeline.dispose();throw error}
            let drawing=null,drawVersion=0,upload=null,lastImage,lastVersion,serial=0,disposed=false
            const renderer={
                get bytes(){return pipeline.stats.targetBytes+(upstream?.bytes??upload?.bytes??0)},
                render(frame) {
                    if(disposed)throw new Error('CRT source renderer was disposed.')
                    let input
                    if(upstream){
                        const sample=upstream.render(frame)
                        if(sample.version===undefined||!Object.is(sample.version,lastVersion)||sample.target.texture!==lastImage){serial++;lastVersion=sample.version;lastImage=sample.target.texture}
                        input={...sample.target,version:serial}
                    }
                    else {
                        let sample
                        if(source.draw){
                            drawing??=document.createElement('canvas')
                            if(drawing.width!==frame.pixelWidth)drawing.width=frame.pixelWidth
                            if(drawing.height!==frame.pixelHeight)drawing.height=frame.pixelHeight
                            const pen=drawing.getContext('2d');pen.setTransform(1,0,0,1,0,0);pen.clearRect(0,0,drawing.width,drawing.height)
                            source.draw(pen,frame);sample={image:drawing,version:++drawVersion}
                        }else sample=source.sample(frame)
                        const raw=sample?.image,rawWidth=raw?.naturalWidth??raw?.width??0,rawHeight=raw?.naturalHeight??raw?.height??0
                        const image=rawWidth>0&&rawHeight>0?raw:null,width=image?rawWidth:1,height=image?rawHeight:1
                        if(width>maxTexture||height>maxTexture)throw new RangeError('CRT source exceeds the GPU texture limit.')
                        const resize=!upload||upload.width!==width||upload.height!==height||(!image&&!!lastImage)
                        const refresh=image&&(resize||image!==lastImage||sample.version===undefined||sample.version!==lastVersion)
                        if(resize||refresh) {
                            const activeTexture=gl.getParameter(gl.ACTIVE_TEXTURE)
                            gl.activeTexture(gl.TEXTURE0)
                            const texture=gl.getParameter(gl.TEXTURE_BINDING_2D),buffer=gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING)
                            const draw=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING),read=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING)
                            const stores=[gl.UNPACK_FLIP_Y_WEBGL,gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,gl.UNPACK_ALIGNMENT,gl.UNPACK_ROW_LENGTH,gl.UNPACK_SKIP_PIXELS,gl.UNPACK_SKIP_ROWS]
                            const values=stores.map(key=>gl.getParameter(key))
                            try {
                                gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,null)
                                ;[true,true,4,0,0,0].forEach((value,i)=>gl.pixelStorei(stores[i],value))
                                if(resize){const next=createTexture(gl,width,height,{linear:false});upload?.dispose();upload=next;lastVersion=undefined;lastImage=null;serial++}
                                if(refresh){
                                    gl.bindTexture(gl.TEXTURE_2D,upload.texture)
                                    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,image)
                                    lastImage=image;lastVersion=sample.version;serial++
                                }
                            }finally{
                                if(!gl.isContextLost()){
                                    stores.forEach((key,i)=>gl.pixelStorei(key,values[i]))
                                    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,buffer);gl.bindTexture(gl.TEXTURE_2D,texture&&gl.isTexture(texture)?texture:null)
                                    if(activeTexture!=null)gl.activeTexture(activeTexture)
                                    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,draw&&gl.isFramebuffer(draw)?draw:null)
                                    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,read&&gl.isFramebuffer(read)?read:null)
                                }
                            }
                        }
                        input={...upload,version:serial}
                    }
                    const output=pipeline.render({texture:input.texture,sourceWidth:input.width,sourceHeight:input.height,
                        width:frame.pixelWidth,height:frame.pixelHeight,sourceVersion:input.version,preset:current.preset,settings:current.settings})
                    return {target:{...output,dispose:()=>{}},version:output.version}
                },
                dispose(){if(disposed)return;disposed=true;upstream?.dispose();upload?.dispose();pipeline.dispose();upstream=null;upload=null;lastImage=null;if(drawing)drawing.width=drawing.height=1;drawing=null;renderers.delete(renderer)},
            }
            renderers.add(renderer);return renderer
        },
        destroy(){if(destroyed)return;destroyed=true;unsubscribe?.();listeners.clear();for(const renderer of [...renderers])renderer.dispose()},
    }
}

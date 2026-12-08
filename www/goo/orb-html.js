import {createTexture} from './orb/texture.js'

/** Whether this browser paints a canvas's own HTML children into it (HTML-in-Canvas). */
export const htmlInCanvas=typeof HTMLCanvasElement!=='undefined'&&'requestPaint' in HTMLCanvasElement.prototype

/** The browser paints `element`, a child of the drawing canvas, straight into the lens texture, so CSS animation,
 * video and canvas stay live without snapshots. `slot` is where the content sits on the page; the element's
 * hit testing and accessibility bounds follow it. */
export function createHTMLSource(element,{slot=null,onError=console.error}={}) {
    if(!htmlInCanvas)throw new Error('This browser cannot paint HTML into a canvas.')
    const listeners=new Set(),renderers=new Set(),notify=()=>{for(const fn of listeners)fn()}
    return {
        createRenderer(gl) {
            const canvas=gl.canvas
            if(!canvas.contains(element))throw new Error('HTML content must be a child of the canvas that draws it.')
            canvas.setAttribute('content','drawable');element.setAttribute('drawable','')
            let target=null,version=0,stale=true,placed=''
            const paint=event=>{
                if(!target||!(stale||event.changedElements?.some(changed=>element.contains(changed))))return
                try {
                    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,target.texture)
                    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
                    gl.texElementSubImage2D(gl.TEXTURE_2D,0,0,0,element,{width:target.width,height:target.height})
                    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.generateMipmap(gl.TEXTURE_2D)
                    stale=false;version++;notify()
                }catch(error){onError(error)}
            }
            const invalidate=()=>{stale=true;canvas.requestPaint()}
            canvas.addEventListener('paint',paint);renderers.add(invalidate)
            return {
                get bytes(){return target?.bytes??0},
                render(frame) {
                    const width=`${frame.width}px`,height=`${frame.height}px`
                    if(element.style.width!==width||element.style.height!==height){element.style.width=width;element.style.height=height;stale=true}
                    if(target?.width!==frame.pixelWidth||target.height!==frame.pixelHeight){target?.dispose();target=createTexture(gl,frame.pixelWidth,frame.pixelHeight,{mipmap:true});stale=true}
                    if(slot){
                        const s=slot.getBoundingClientRect(),c=canvas.getBoundingClientRect(),x=s.left-c.left+(s.width-frame.width)/2,y=s.top-c.top+(s.height-frame.height)/2
                        if(slot.dataset.appearance&&element.dataset.appearance!==slot.dataset.appearance){element.dataset.appearance=slot.dataset.appearance;stale=true}
                        if(placed!==`${x},${y}`){placed=`${x},${y}`;canvas.updateElementGeometry(element,{canvasTransform:new DOMMatrix().translate(x,y),preserveHitTestOrder:true})}
                    }
                    if(stale)canvas.requestPaint()
                    return {target,version}
                },
                dispose(){canvas.removeEventListener('paint',paint);renderers.delete(invalidate);if(placed)canvas.clearElementGeometry(element);target?.dispose();target=null},
            }
        },
        subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},
        /** Repaint after a change the browser does not report for the element, such as a cross-document font swap. */
        invalidate(){for(const fn of renderers)fn();notify()},
        destroy(){listeners.clear()},
    }
}

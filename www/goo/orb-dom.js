import { createContext, destroyContext, domToCanvas } from 'modern-screenshot'

/** Static children upload once. Mutations invalidate; animated canvases use an explicit source. */
export function createDOMSource(element, { live=false, onError=console.error } = {}) {
    let image=null,context=null,busy=false,disposed=false,dirty=true,version=0,capturedWidth=0,capturedHeight=0,capturedPixels=0,capturedRows=0
    const listeners=new Set(),invalidate=()=>{dirty=true;for(const fn of listeners)fn()}
    const mutations=new MutationObserver(invalidate);mutations.observe(element,{subtree:true,attributes:true,childList:true,characterData:true})
    const resize=new ResizeObserver(invalidate);resize.observe(element)
    element.addEventListener('load',invalidate,true)
    document.fonts.addEventListener('loadingdone',invalidate)
    async function capture(frame) {
        busy=true;dirty=false
        try {
            const width=frame.width,height=frame.height,scale=frame.pixelWidth/width
            if(context&&(context.width!==width||context.height!==height||context.scale!==scale)){destroyContext(context);context=null}
            context??=await createContext(element,{
                width,height,scale,
                style:{opacity:'1',transform:'none'},
                onCloneEachNode:node=>{if(node.nodeType===1&&node.hasAttribute('contenteditable'))node.style.webkitTextFillColor='currentColor'},
                filter:node=>!['SCRIPT','LINK'].includes(node.nodeName)&&(node.nodeName!=='CANVAS'||node.getClientRects().length>0),
            })
            if(!disposed){const next=await domToCanvas(context);if(!disposed){image=next;capturedWidth=frame.width;capturedHeight=frame.height;capturedPixels=frame.pixelWidth;capturedRows=frame.pixelHeight;version++;for(const fn of listeners)fn()}}
        }catch(error){if(!disposed)onError(error)}
        finally{busy=false;if(disposed&&context){destroyContext(context);context=null}}
    }
    return {
        sample(frame){
            if(!disposed&&!busy&&(dirty||live||capturedWidth!==frame.width||capturedHeight!==frame.height||capturedPixels!==frame.pixelWidth||capturedRows!==frame.pixelHeight))void capture(frame)
            return image?{image,version}:null
        },
        subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},
        invalidate,
        destroy(){disposed=true;mutations.disconnect();resize.disconnect();element.removeEventListener('load',invalidate,true);document.fonts.removeEventListener('loadingdone',invalidate);listeners.clear();image=null;if(!busy&&context){destroyContext(context);context=null}},
    }
}

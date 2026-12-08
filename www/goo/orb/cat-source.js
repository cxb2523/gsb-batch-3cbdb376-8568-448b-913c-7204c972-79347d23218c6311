/** One live homepage portrait can feed many lenses without cloning computed DOM styles. */
export function createHomepageCatSource({src='../landing/public/cat-frame.html',mood='calm',scale=1,palette=null,onError=console.error}={}) {
    const iframe=document.createElement('iframe'),listeners=new Set(),owners=new Map()
    iframe.src=src;iframe.title='Goop source';iframe.tabIndex=-1;iframe.setAttribute('aria-hidden','true')
    Object.assign(iframe.style,{position:'fixed',left:'0',top:'0',width:'1000px',height:'1000px',opacity:'0',pointerEvents:'none',border:'0',zIndex:'-1'})
    document.body.append(iframe)
    let image=null,version=0,busy=false,disposed=false,dirty=true,pixels=0,observer=null,contentScale=scale,failure=null,reduced=false
    const notify=()=>{dirty=true;for(const fn of listeners)fn()}
    const ready=()=>{
        const target=iframe.contentWindow
        if(!target?.catReady)return
        target.cat.feel(mood);target.cat.setActive(owners.size>0&&!reduced)
        observer?.disconnect();observer=new MutationObserver(notify)
        observer.observe(target.document.body,{attributes:true,subtree:true,childList:true,characterData:true});notify()
    }
    iframe.addEventListener('load',()=>{iframe.contentWindow.addEventListener('catready',ready,{once:true});ready()})
    const matrix=(node,origin)=>{
        const transform=node.style.transform
        return transform?new DOMMatrix().translate(...origin).multiply(new DOMMatrix(transform)).translate(-origin[0],-origin[1]).toString():''
    }
    async function capture(resolution) {
        busy=true;dirty=false
        let url
        try {
            const doc=iframe.contentDocument,stage=doc.querySelector('.stage'),cat=doc.querySelector('svg.cat')
            const side=stage.clientWidth,style=iframe.contentWindow.getComputedStyle(cat)
            const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg')
            svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.setAttribute('viewBox','0 0 1000 1000');svg.setAttribute('width',resolution);svg.setAttribute('height',resolution)
            for(const name of ['--goo','--eye','--blush','--blush-a'])svg.style.setProperty(name,palette?.[name]??style.getPropertyValue(name))
            const group=doc.createElementNS(svg.namespaceURI,'g')
            const offset=(1000-side)/2
            group.setAttribute('transform',`translate(500 500) scale(${contentScale}) translate(-500 -500) translate(${offset} ${offset}) ${matrix(stage,[side/2,side/2])}`)
            for(const node of stage.querySelectorAll(':scope > svg')){
                const clone=node.cloneNode(true)
                clone.setAttribute('width',side);clone.setAttribute('height',side)
                clone.style.transform='none';clone.style.overflow='visible'
                const wrapper=doc.createElementNS(svg.namespaceURI,'g')
                if(node===cat)wrapper.setAttribute('transform',matrix(cat,[side*.5,side*.92]))
                wrapper.append(clone);group.append(wrapper)
            }
            svg.append(group)
            url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}))
            const next=new Image();next.src=url;await next.decode()
            if(!disposed){image=next;pixels=resolution;version++;for(const fn of listeners)fn()}
        }catch(error){if(!disposed){failure=error;onError(error)}}
        finally {if(url)URL.revokeObjectURL(url);busy=false}
    }
    return {
        sample(frame){
            if(reduced!==frame.reduced){reduced=frame.reduced;iframe.contentWindow?.cat?.setActive(owners.size>0&&!reduced)}
            if(failure)throw failure
            if(iframe.contentWindow?.catError)throw new Error(iframe.contentWindow.catError)
            if(frame.owner)owners.set(frame.owner,frame.pixels)
            const resolution=Math.max(frame.pixels,...owners.values())
            if(!disposed&&!busy&&iframe.contentWindow?.catReady&&(dirty||pixels!==resolution))void capture(resolution)
            return image?{image,version}:null
        },
        subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},
        setActive(active,owner){active?owners.set(owner,owners.get(owner)??0):owners.delete(owner);iframe.contentWindow?.cat?.setActive(owners.size>0&&!reduced)},
        look([x,y]){const target=iframe.contentWindow;if(target?.catReady)target.dispatchEvent(new target.PointerEvent('pointermove',{clientX:500+x*500,clientY:500+y*500,pointerType:'mouse',isPrimary:true}))},
        update(next){if(next.palette!==undefined){palette=next.palette;notify()}if(next.mood!==undefined&&next.mood!==mood){mood=next.mood;iframe.contentWindow?.cat?.feel(mood)}if(next.scale!==undefined&&next.scale!==contentScale){contentScale=next.scale;notify()}},
        destroy(){disposed=true;observer?.disconnect();listeners.clear();iframe.remove();image=null},
    }
}

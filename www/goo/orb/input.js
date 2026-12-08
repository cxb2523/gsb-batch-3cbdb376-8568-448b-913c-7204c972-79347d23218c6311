/** Lens content that takes its own pointer input instead of stretching the glass. */
export const controls='button,input,select,textarea,a,[contenteditable]'

/** Pointer coordinates stay in the DOM slot; the Rust spring owns deformation. */
export function attachInput(element, entry, clock, reduced, wake, bounds=()=>element.getBoundingClientRect()) {
    const abort=new AbortController(), {signal}=abort
    let pointer=null, key=[0,0]
    const end=(cancelled=false)=>{
        if(!pointer)return
        const p=pointer;pointer=null
        const stale=performance.now()-p.t>100
        if(!p.move)entry.orb.release(clock(),cancelled||stale?0:p.vx,cancelled||stale?0:p.vy,entry.size)
        element.classList.remove('dragging')
        if(element.hasPointerCapture(p.id))element.releasePointerCapture(p.id)
        wake()
    }
    element.addEventListener('pointerdown',e=>{
        if(entry.options.interactive===false || e.button!==0 || !e.isPrimary || pointer || e.target.closest(controls))return
        const r=bounds()
        if(!entry.orb.hit(clock(),e.clientX-r.left-(r.width-entry.size)/2,e.clientY-r.top-(r.height-entry.size)/2,entry.size,reduced.matches))return
        const move=e.metaKey?entry.options.onMove:undefined
        e.preventDefault();keyEnd();if(!move)entry.orb.grab(clock())
        pointer={move,id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,t:e.timeStamp,vx:0,vy:0}
        element.setPointerCapture(e.pointerId);element.classList.add('dragging');wake()
    },{signal})
    element.addEventListener('pointermove',e=>{
        if(pointer?.id===e.pointerId && pointer.move){
            entry.orb.move_by(clock(),e.clientX-pointer.lastX,e.clientY-pointer.lastY)
            pointer.lastX=e.clientX;pointer.lastY=e.clientY;wake()
            return
        }
        const r=bounds()
        entry.look=[(e.clientX-r.left-r.width/2)/(r.width/2),(e.clientY-r.top-r.height/2)/(r.height/2)]
        entry.options.source?.look?.(entry.look)
        if(!pointer || pointer.id!==e.pointerId)return
        const dt=(e.timeStamp-pointer.t)/1000
        if(dt>0){pointer.vx=(e.clientX-pointer.lastX)/dt;pointer.vy=(e.clientY-pointer.lastY)/dt}
        const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
        entry.orb.pull(dx,dy,entry.size)
        Object.assign(pointer,{lastX:e.clientX,lastY:e.clientY,t:e.timeStamp});wake()
    },{signal})
    for(const type of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(type,e=>{if(pointer?.id===e.pointerId)end(type!=='pointerup')},{signal})
    element.addEventListener('keydown',e=>{
        if(entry.options.interactive===false || pointer || e.target!==element)return
        const direction={ArrowLeft:[-15,0],ArrowRight:[15,0],ArrowUp:[0,-15],ArrowDown:[0,15]}[e.key]
        if(!direction)return
        e.preventDefault()
        if(e.metaKey&&entry.options.onMove){keyEnd();entry.orb.move_by(clock(),direction[0],direction[1]);wake();return}
        if(key.every(v=>v===0))entry.orb.grab(clock())
        key=key.map((v,i)=>v+direction[i]);entry.orb.pull(...key,entry.size);wake()
    },{signal})
    const keyEnd=()=>{if(key.some(v=>v!==0)){entry.orb.release(clock(),0,0,entry.size);key=[0,0];wake()}}
    element.addEventListener('keyup',keyEnd,{signal})
    element.addEventListener('blur',()=>{end(true);keyEnd()},{signal})
    return {cancel(){end(true);keyEnd()},destroy(){end(true);abort.abort()}}
}

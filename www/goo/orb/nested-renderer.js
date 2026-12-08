import {Orb,orb_canvas,orb_appearance} from './core.js'
import {createGlass,STRIDE} from './glass.js'
import {createTexture} from './texture.js'

/** A depth-first lens tree keeps only its ancestors' targets alive. */
export function createNestedRenderer(gl,{width,height,pixelRatio=1,layout,optics=[]}) {
    const pixels=[Math.round(width*pixelRatio),Math.round(height*pixelRatio)],reference=orb_canvas()
    if(pixels.some(value=>!Number.isFinite(value)||value<1||value>gl.getParameter(gl.MAX_TEXTURE_SIZE)))throw new Error('Nested glass exceeds the GPU texture limit.')
    const glass=createGlass(gl,{maxTextures:1}),pool=new Map(),data=new Float32Array(STRIDE)
    const base=createTexture(gl,...pixels,{mipmap:true})
    Object.assign(base,{x:0,y:0})
    gl.bindFramebuffer(gl.FRAMEBUFFER,base.framebuffer);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bindTexture(gl.TEXTURE_2D,base.texture);gl.generateMipmap(gl.TEXTURE_2D)
    const ink=orb_appearance(true,NaN,NaN,NaN,2.2);ink[14]=1
    const nodes=layout.map((node,index)=>{
        const controls=optics[index]??{},appearance=orb_appearance(false,controls.refraction??NaN,controls.dispersion??NaN,controls.shadow??NaN,controls.highlights??NaN)
        appearance[14]=1
        return {...node,index,orb:new Orb(),coreOrb:node.core===null?null:new Orb(),appearance,geometry:new Float32Array(28),coreGeometry:new Float32Array(28)}
    })
    const stats={textureBytes:base.bytes,targets:1,drawCalls:0,copiedPixels:0,allocations:1}
    let disposed=false,bound,viewportWidth=0,viewportHeight=0
    function target(depth,bounds) {
        const [left,top,right,bottom]=bounds,quantum=16
        const x=Math.max(0,Math.floor(left/quantum)*quantum),y=Math.max(0,Math.floor(top/quantum)*quantum)
        const bucket=value=>2**Math.ceil(Math.log2(Math.max(quantum,value)))
        const side=bucket(Math.max(right-left,bottom-top)+quantum)
        const w=Math.min(pixels[0],side),h=Math.min(pixels[1],side)
        const key=`${depth}:${w}:${h}`
        let value=pool.get(key)
        if(!value){value=createTexture(gl,w,h,{mipmap:true});bound=undefined;pool.set(key,value);stats.allocations++;stats.targets++;stats.textureBytes+=value.bytes}
        Object.assign(value,{x:Math.min(x,pixels[0]-w),y:Math.min(y,pixels[1]-h),dirty:false})
        return value
    }
    function bind(target,viewport=false) {
        const framebuffer=target?.framebuffer??null
        if(bound!==framebuffer){gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,framebuffer);bound=framebuffer}
        if(viewport){
            const w=target?.width??pixels[0],h=target?.height??pixels[1]
            if(viewportWidth!==w||viewportHeight!==h){gl.viewport(0,0,w,h);viewportWidth=w;viewportHeight=h}
        }
    }
    function copy(source,destination) {
        if(source===base){
            bind(destination);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
            if(destination)destination.dirty=true
            return
        }
        const x=destination?.x??0,y=destination?.y??0,w=destination?.width??pixels[0],h=destination?.height??pixels[1]
        const left=Math.max(x,source.x),top=Math.max(y,source.y),right=Math.min(x+w,source.x+source.width),bottom=Math.min(y+h,source.y+source.height)
        // A complete blit replaces every pixel. Clearing first forces an extra tile pass.
        if(left!==x||top!==y||right!==x+w||bottom!==y+h){bind(destination);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}
        if(right>left&&bottom>top){
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER,source.framebuffer)
            bind(destination)
            gl.blitFramebuffer(left-source.x,source.height-(bottom-source.y),right-source.x,source.height-(top-source.y),left-x,h-(bottom-y),right-x,h-(top-y),gl.COLOR_BUFFER_BIT,gl.NEAREST)
            stats.copiedPixels+=(right-left)*(bottom-top)
        }
        if(destination)destination.dirty=true
    }
    function finish(target) {
        if(!target.dirty)return
        gl.bindTexture(gl.TEXTURE_2D,target.texture);gl.generateMipmap(gl.TEXTURE_2D);target.dirty=false
    }
    function geometry(orb,pose,time,warp,out) {
        const size=pose[2]*reference/300
        out.set(orb.frame(time,size,false))
        if(warp){
            const [a,b,c,d]=warp,det=a*d-b*c
            out.set([d/det,-b/det,-c/det,a/det],4)
            out[3]*=Math.max(Math.abs(a)+Math.abs(b),Math.abs(c)+Math.abs(d),1)
        }
        return size*out[3]/reference
    }
    function draw(pose,geometry,appearance,source,destination) {
        bind(destination,true);finish(source)
        const size=geometry[0],extent=size*geometry[3]/reference
        const x=pose[0]-(destination?.x??0)/pixelRatio,y=pose[1]-(destination?.y??0)/pixelRatio
        data.set(geometry);data.set(appearance,28)
        data.set([x-extent/2,y-extent/2,extent,extent,0,1,0,0],44)
        data.set([size*pixelRatio/source.width,size*pixelRatio/source.height,((pose[0]-size/2)*pixelRatio-source.x)/source.width,((pose[1]-size/2)*pixelRatio-source.y)/source.height],52)
        glass.drawBound(data,1,[source.texture],(destination?.width??pixels[0])/pixelRatio,(destination?.height??pixels[1])/pixelRatio)
        if(destination)destination.dirty=true
        stats.drawCalls++
    }
    function paint(node,background,destination,depth,frame,cores,warps,time) {
        const pose=frame[node.index],warp=warps?.[node.index]
        const extent=geometry(node.orb,pose,time+node.phase,warp,node.geometry)*pixelRatio
        const x=pose[0]*pixelRatio,y=pose[1]*pixelRatio,pad=8
        const layer=target(depth,[x-extent/2-pad,y-extent/2-pad,x+extent/2+pad,y+extent/2+pad])
        copy(background,layer)
        if(node.coreOrb){
            const core=cores[node.core]
            geometry(node.coreOrb,core,time+(node.core+1)*2.3,warp,node.coreGeometry)
            draw(core,node.coreGeometry,ink,background,layer)
        }
        for(const child of node.children)paint(nodes[child],layer,layer,depth+1,frame,cores,warps,time)
        draw(pose,node.geometry,node.appearance,layer,destination)
    }
    return {
        stats,
        render(frame,cores,warps,time) {
            if(disposed)return
            stats.drawCalls=0;stats.copiedPixels=0
            glass.bind()
            copy(base,null);paint(nodes[0],base,null,0,frame,cores,warps,time)
        },
        destroy() {
            if(disposed)return;disposed=true
            for(const node of nodes){node.orb.free();node.coreOrb?.free()}
            for(const target of pool.values())target.dispose()
            base.dispose();glass.dispose()
        },
    }
}

import * as THREE from 'three'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js'
import {Orb,orb_appearance} from './core.js'
import {attachInput} from './input.js'
import GLASS from '../orb.glsl.js'
import {createShapeField} from './three-shape.js'

/** Refracts the composer's completed image without crossing a canvas or CPU texture upload. */
export function createOrbPass(canvas,{controls,clock,reduced,wake,scale=.92,anchor=[.5,.5],dispersion=NaN,contained=false,interactive=true,sourceScale=1.8,shape=null}) {
    const orb=new Orb(),entry={orb,size:1,options:{onMove(){}}},abort=new AbortController(),{signal}=abort
    shape?.apply(orb)
    const field=shape?createShapeField(shape):null
    const center=new THREE.Vector2(),viewport=new THREE.Vector2()
    const pass=new ShaderPass({
        uniforms:{shape:{value:field},tDiffuse:{value:null},U:{value:orb.frame(0,1,true)},P:{value:orb_appearance(true,NaN,dispersion,0,1.3)},center:{value:center},viewport:{value:viewport},size:{value:1},contained:{value:contained?1:0},flowTime:{value:0},sourceScale:{value:sourceScale}},
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader:`uniform sampler2D tDiffuse;uniform vec4 U[7];uniform vec4 P[4];uniform vec2 center,viewport;uniform float size,contained,flowTime,sourceScale;varying vec2 vUv;
            vec4 tap(vec2 uv){vec2 p=contained>.5?(uv-.5)*min(viewport.x,viewport.y)/viewport*sourceScale+.5:((uv-.5)*size+center)/viewport;p.y=1.0-p.y;if(any(lessThan(p,vec2(0.0)))||any(greaterThan(p,vec2(1.0))))return vec4(0.0);vec4 color=texture2D(tDiffuse,p);if(contained>.5){vec2 edge=min(p,1.0-p);color*=smoothstep(0.0,.06,min(edge.x,edge.y));}return color;}
            vec4 baseTap(vec2 uv){return tap(uv);}
            ${shape?`uniform sampler2D shape;
            vec3 shapeField(vec2 p){return texture2D(shape,p/U[0].y+.5).rgb;}
            #define ORB_SHAPE_SCALE U[3].w`:''}
            ${GLASS}
            void main(){
                vec4 background=contained>.5?vec4(0.0,0.0,0.0,1.0):texture2D(tDiffuse,vUv);
                vec2 p=(vec2(vUv.x,1.0-vUv.y)*viewport-center)/size*U[0].y+U[0].y*.5;
                if(any(greaterThan(abs(p-U[0].y*.5),vec2(U[0].w*.5)))){gl_FragColor=background;return;}
                vec4 glass=pixel(p);
                if(contained>.5){
                    vec2 q=p-U[0].y*.5-U[2].xy;
                    vec3 surface=field(vec2(dot(U[1].xy,q),dot(U[1].zw,q)));
                    vec3 source=baseTap(p/U[0].y).rgb;
                    vec3 light=glass.rgb+source*(1.0-glass.a);
                    gl_FragColor=vec4(light*orbContentCoverage(surface,flowTime),1.0);
                }else gl_FragColor=glass+background*(1.0-glass.a);
            }`,
    })
    pass.uniforms.center.value=center;pass.uniforms.viewport.value=viewport;pass.uniforms.P.value[14]=1
    const bounds=()=>{const r=canvas.getBoundingClientRect();return {left:r.left+center.x-entry.size/2,top:r.top+center.y-entry.size/2,width:entry.size,height:entry.size}}
    const hit=e=>{const r=bounds();return orb.hit(clock(),e.clientX-r.left,e.clientY-r.top,entry.size,reduced.matches)}
    if(interactive)canvas.addEventListener('pointerdown',e=>{if(e.button===0&&e.isPrimary&&hit(e))controls.enabled=false},{signal,capture:true})
    if(interactive)for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{controls.enabled=true},{signal,capture:true})
    const input=interactive?attachInput(canvas,entry,clock,reduced,wake,bounds):null
    return {pass,contentRadius:pass.uniforms.U.value[2]/pass.uniforms.U.value[1]*sourceScale,
        update(width,height,time=clock(),framing={}){
            const now=clock(),offset=orb.position(now,reduced.matches)
            entry.size=Math.min(width,height)*(framing.scale??scale);const origin=framing.anchor??anchor;center.set(width*origin[0]+offset[0],height*origin[1]+offset[1]);viewport.set(width,height)
            pass.uniforms.flowTime.value=time;pass.uniforms.size.value=entry.size;pass.uniforms.U.value=orb.frame(now,entry.size,reduced.matches)
        },
        updatePose(width,height,pose,warp,time){
            const frame=orb.frame(time,1,true),[a,b,c,d]=warp,det=a*d-b*c
            entry.size=pose[2]*frame[1]/frame[2]
            const geometry=orb.frame(time,entry.size,true)
            geometry.set([d/det,-b/det,-c/det,a/det],4)
            geometry[3]*=Math.max(Math.abs(a)+Math.abs(b),Math.abs(c)+Math.abs(d),1)
            center.set(pose[0],pose[1]);viewport.set(width,height)
            pass.uniforms.size.value=entry.size;pass.uniforms.U.value=geometry
        },
        cancel(){input?.cancel();if(controls)controls.enabled=true},
        dispose(){abort.abort();input?.destroy();orb.free();field?.dispose();pass.dispose()},
    }
}

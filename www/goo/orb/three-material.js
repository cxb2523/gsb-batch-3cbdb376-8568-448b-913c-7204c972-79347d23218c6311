import * as THREE from 'three'
import GLASS from '../orb.glsl.js'
import {Orb,orb_appearance} from './core.js'
import {createShapeField} from './three-shape.js'

/** The core's optics on a UV-mapped mesh. The host supplies the completed backdrop. */
export function createGlassMaterial(shape,{dark=false,refraction=NaN,dispersion=NaN,highlights=NaN}={}) {
    const orb=new Orb(),geometry=orb.frame(0,1,true).slice();orb.free()
    const field=createShapeField(shape)
    const optics=orb_appearance(dark,refraction,dispersion,0,highlights);optics[14]=1
    const material=new THREE.RawShaderMaterial({
        glslVersion:THREE.GLSL3,premultipliedAlpha:true,transparent:true,depthWrite:true,depthTest:true,
        blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,
        uniforms:{U:{value:geometry},P:{value:optics},backdrop:{value:null},shape:{value:field},viewport:{value:new THREE.Vector2(1,1)}},
        vertexShader:`precision highp float;
            uniform mat4 modelViewMatrix;uniform mat4 projectionMatrix;
            in vec3 position;in vec2 uv;in mat4 instanceMatrix;out vec2 local;
            void main(){local=vec2(uv.x,1.0-uv.y);gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1);}`,
        fragmentShader:`precision highp float;
            uniform vec4 U[7];uniform vec4 P[4];uniform sampler2D backdrop;uniform sampler2D shape;uniform vec2 viewport;
            in vec2 local;out vec4 color;mat2 toScreen;
            vec4 tap(vec2 uv){
                vec2 q=gl_FragCoord.xy/viewport+toScreen*(uv-local)/viewport;
                if(any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1))))return vec4(0);
                return texture(backdrop,q);
            }
            vec4 baseTap(vec2 uv){return tap(uv);}
            vec3 shapeField(vec2 p){return texture(shape,p/U[0].y+0.5).rgb;}
            #define ORB_SHAPE_SCALE 1.0
            ${GLASS}
            void main(){
                vec2 x=dFdx(local),y=dFdy(local);float det=x.x*y.y-y.x*x.y;
                if(abs(det)<1e-14)discard;
                toScreen=mat2(y.y,-x.y,-y.x,x.x)/det;
                color=pixel(local*U[0].y);
                if(color.a==0.0)discard;
            }`,
    })
    return {material,update({dark}){const p=orb_appearance(dark,refraction,dispersion,0,highlights);p[14]=1;material.uniforms.P.value=p},dispose(){material.dispose();field.dispose()}}
}

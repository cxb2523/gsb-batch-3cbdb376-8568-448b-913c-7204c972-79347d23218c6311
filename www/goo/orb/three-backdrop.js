import * as THREE from 'three'

/** A moving studio light plate, rendered once and shared by every glass layer. */
export function createLightBackdrop({prism=false}={}) {
    const material=new THREE.RawShaderMaterial({
        glslVersion:THREE.GLSL3,depthTest:false,depthWrite:false,
        uniforms:{time:{value:0},aspect:{value:1},dark:{value:0},prism:{value:prism?1:0}},
        vertexShader:'precision highp float;in vec3 position;in vec2 uv;out vec2 texcoord;void main(){texcoord=uv;gl_Position=vec4(position,1);}',
        fragmentShader:`precision highp float;
            uniform float time,aspect,dark,prism;in vec2 texcoord;out vec4 color;
            void main(){
                vec2 p=(texcoord-.5)*vec2(aspect,1.0);
                float t=time*.12;
                // Bent light strips retain sharp detail for the nested lenses to pick up.
                float bend=.17*sin(p.y*4.0+t)+.07*sin(p.y*7.0-t*.7);
                float x=p.x+bend;
                float a=x+.43+.09*sin(t*.6);
                float b=x-.39+.07*cos(t*.8);
                vec3 paper=mix(vec3(.86,.87,.88),vec3(.009,.012,.018),dark);
                vec3 ink=mix(vec3(.10,.14,.20),vec3(.025,.035,.06),dark);
                vec3 c=mix(paper,ink,exp(-x*x*5.0)*(.72-.2*dark));
                c+=vec3(.88,.29,.08)*exp(-a*a*19.0)*(.52+.15*dark);
                c+=vec3(.07,.33,.75)*exp(-b*b*22.0)*(.46+.2*dark);
                float warm=exp(-pow(abs(a)/.045,4.0));
                float cool=exp(-pow(abs(b)/.028,4.0));
                c=mix(c,vec3(1.0,.91,.74),warm*.94);
                c=mix(c,vec3(.78,.91,1.0),cool*.96);
                float phase=(x+.035*sin(p.y*8.0-t*.4))*155.0;
                float aa=max(fwidth(phase),.025);
                float ribs=1.0-smoothstep(.22-aa,.22+aa,abs(sin(phase)));
                float envelope=exp(-pow((x+.12)/.66,4.0));
                c=mix(c,c*.25,ribs*envelope*.65);
                float thread=x+.14+.035*sin(p.y*10.0+t);
                c+=vec3(.44,.50,.58)*exp(-thread*thread*24000.0)*(.28+.25*dark);
                // A broad overhead softbox and a low, defocused pool anchor the object.
                c+=vec3(.18,.19,.22)*exp(-pow((p.y-.48)/.18,2.0)-p.x*p.x*.6);
                c*=1.0-.32*exp(-pow(p.y+.43,2.0)*220.0-p.x*p.x*7.0);
                c*=1.0-.13*dot(texcoord-.5,texcoord-.5);
                if(prism>0.0){
                    float wave=p.x+.16*sin(p.y*3.5+t)+.06*sin(p.y*6.0-t*.7);
                    float stripe=sin(wave*13.0+p.y*.9);
                    float line=exp(-pow(stripe/.12,2.0));
                    float halo=exp(-pow(stripe/.55,2.0));
                    vec3 spectrum=.5+.5*cos(6.2831853*(wave*.8+p.y*.23+t*.06+vec3(0.0,.67,.33)));
                    c=vec3(.003,.004,.008)+spectrum*halo*.14;
                    c+=mix(spectrum,vec3(1.0),.68)*line*.9;
                    c+=spectrum*exp(-pow((stripe-.23)/.065,2.0))*.35;
                    c*=.5+.5*exp(-dot(p,p)*.6);
                }
                color=vec4(c,1.0);
            }`,
    })
    const target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false,minFilter:THREE.LinearMipmapLinearFilter,generateMipmaps:true})
    return {material,target,update(w,h,time,dark){if(target.width!==w||target.height!==h)target.setSize(w,h);material.uniforms.aspect.value=w/h;material.uniforms.time.value=time;material.uniforms.dark.value=dark?1:0},dispose(){material.dispose();target.dispose()}}
}

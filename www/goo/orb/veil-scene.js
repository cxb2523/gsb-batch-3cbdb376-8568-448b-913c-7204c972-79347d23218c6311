import * as THREE from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js'
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js'
import {AfterimagePass} from 'three/addons/postprocessing/AfterimagePass.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js'
import FIELD from '../veil.glsl.js'
import GLASS from '../orb.glsl.js'
import {load,Orb,orb_appearance} from './core.js'
import {createOrbPass} from './three-orb-pass.js'
import {createNestedPasses} from './three-nested-pass.js'

export async function createVeilScene(canvas,{onError=console.error,startTime=9,organic=false,manual=false}={}) {
    await load()
    const renderer=new THREE.WebGLRenderer({canvas,antialias:false});renderer.setClearColor(0x000000);renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.4
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(38,1,.1,50);camera.position.set(0,0,5.6)
    const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.enablePan=false;controls.minDistance=4;controls.maxDistance=14
    const geometry=new THREE.PlaneGeometry(1,1,1400,260);geometry.setIndex(null);geometry.deleteAttribute('normal')
    const samples=geometry.attributes.uv;THREE.MathUtils.seededRandom(2718)
    for(let i=0;i<samples.count;i++){samples.setXY(i,THREE.MathUtils.clamp(samples.getX(i)+(THREE.MathUtils.seededRandom()-.5)*.8/1400,0,1),THREE.MathUtils.clamp(samples.getY(i)+(THREE.MathUtils.seededRandom()-.5)*.8/260,0,1))}
    const materials=[]
    for(let layer=0;layer<2;layer++){
        const material=new THREE.ShaderMaterial({
            transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:false,
            uniforms:{time:{value:0},layer:{value:layer},dpr:{value:1}},
            vertexShader:`uniform float time,layer,dpr;varying float power;${FIELD}
                void main(){vec3 p=veilPosition(uv,time,layer);float v=uv.y*2.0-1.0;
                    if(layer>0.5){p.x=-p.x*.82;p.y=p.y*.92+.35;p.z-=.65;}
                    vec4 view=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*view;
                    gl_PointSize=dpr*2.4;
                    float edge=pow(max(1.0-v*v,0.0),.7)*pow(max(sin(uv.x*3.14159265),0.0),.5);
                    float threads=.4+.6*pow(.5+.5*sin(uv.y*180.0),4.0);
                    power=edge*threads*(layer>.5?.05:.095);
                }`,
            fragmentShader:`varying float power;void main(){float d=length(gl_PointCoord-.5);float a=(1.0-smoothstep(.2,.5,d))*power;gl_FragColor=vec4(vec3(1.0),a);}`,
        })
        const points=new THREE.Points(geometry,material);points.frustumCulled=false;points.position.set(-.35,.45,0);scene.add(points);materials.push(material)
    }
    const composer=new EffectComposer(renderer),render=new RenderPass(scene,camera),trails=new AfterimagePass(.94)
    const orb=new Orb(),U=orb.frame(0,1,true).slice();orb.free()
    const optics=orb_appearance(true,NaN,Number.MAX_VALUE,0,1)
    const spectrum=new ShaderPass({
        uniforms:{tDiffuse:{value:null},U:{value:U},P:{value:optics},angle:{value:0}},
        vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader:`uniform sampler2D tDiffuse;uniform vec4 U[7];uniform vec4 P[4];uniform float angle;varying vec2 vUv;
            vec4 tap(vec2 p){return texture2D(tDiffuse,p);}vec4 baseTap(vec2 p){return tap(p);}
            ${GLASS}
            void main(){vec2 spread=vec2(cos(angle),sin(angle))*P[1].x;gl_FragColor=mix(spectrum(vUv*U[0].y,spread),tap(vUv),.65);}`,
    })
    const bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.38,.7,.42),output=new OutputPass()
    for(const pass of [render,trails,bloom,spectrum,output])composer.addPass(pass)
    const abort=new AbortController(),{signal}=abort,reduced=matchMedia('(prefers-reduced-motion: reduce)')
    let raf=0,last=0,time=startTime,manualClock=0,renderWidth=0,renderHeight=0,renderDpr=0,paused=false,disposed=false,lost=false
    const started=performance.now(),lens=createOrbPass(canvas,{controls,clock:()=>manual?manualClock:(performance.now()-started)/1000,reduced,wake,scale:1.24,anchor:[.46,.51],dispersion:optics[4],contained:true})
    const nested=await createNestedPasses({contentRadius:lens.contentRadius,dispersion:optics[4],organic})
    for(const pass of nested.passes)composer.addPass(pass)
    composer.addPass(lens.pass)
    function wake(){if(!manual&&!raf&&!disposed&&!lost&&!document.hidden)raf=requestAnimationFrame(draw)}
    function draw(now){
        raf=0;if(disposed||lost||document.hidden)return
        const dt=last?Math.min((now-last)/1000,.05):0;last=now
        const moved=controls.update(dt)
        if(!paused&&!reduced.matches)time+=dt
        try{paint(paused||reduced.matches?0:dt);if(!reduced.matches||moved)wake()}catch(error){onError(error)}
    }
    function paint(dt,framing){
        const {width,height}=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2)
        if(width!==renderWidth||height!==renderHeight||dpr!==renderDpr){renderWidth=width;renderHeight=height;renderDpr=dpr;renderer.setPixelRatio(dpr);renderer.setSize(width,height,false);composer.setPixelRatio(dpr);composer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix()}
        for(const material of materials){material.uniforms.time.value=time;material.uniforms.dpr.value=dpr*(manual?height/968:1)}
        spectrum.uniforms.angle.value=.2*Math.sin(time*.13);trails.damp=dt>0?Math.pow(.94,dt*60):0
        nested.update(width,height,dt);lens.update(width,height,time,framing);composer.render(dt)
    }
    controls.addEventListener('change',wake)
    const resize=new ResizeObserver(wake);resize.observe(canvas)
    document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden){lens.cancel();cancelAnimationFrame(raf);raf=0}else wake()},{signal})
    reduced.addEventListener('change',wake,{signal})
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;lens.cancel();cancelAnimationFrame(raf);raf=0},{signal})
    canvas.addEventListener('webglcontextrestored',()=>{lost=false;last=0;wake()},{signal})
    wake()
    return {camera,
        renderFrame(frame,dt){
            if(!manual)throw new Error('Frame rendering requires a manual scene.')
            manualClock=frame.clock;time=frame.time
            camera.position.fromArray(frame.camera);camera.up.set(Math.sin(frame.roll),Math.cos(frame.roll),0);camera.lookAt(...frame.target)
            paint(dt,{scale:frame.scale,anchor:frame.anchor})
        },
        update({pause,dispersion}){if(pause!==undefined)paused=pause;if(dispersion!==undefined)spectrum.uniforms.P.value=orb_appearance(true,NaN,dispersion,0,1);wake()},destroy(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);abort.abort();resize.disconnect();controls.dispose();geometry.dispose();for(const material of materials)material.dispose();lens.dispose();nested.dispose();for(const pass of composer.passes)if(pass!==lens.pass&&!nested.passes.includes(pass))pass.dispose();composer.dispose();renderer.dispose()}}
}

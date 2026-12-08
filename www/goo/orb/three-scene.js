import * as THREE from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {load} from './core.js'
import {GlassLattice} from '../../../crates/glass-core/bindings/orb/goo_core.js'
import {createMaskShape} from './shapes.js'
import {createGlassMaterial} from './three-material.js'
import {createLightBackdrop} from './three-backdrop.js'

export async function createRecursiveScene(canvas,{level=2,dark=false,layers=null,manual=false,optics={},backdrop={},onError=console.error}={}) {
    await load()
    const shape=await createMaskShape({draw(p,n){p.scale(n,n);p.beginPath();p.roundRect(.003,.003,.994,.994,.065);p.fill()}})
    const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:false,premultipliedAlpha:true})
    renderer.autoClear=false;renderer.info.autoReset=false
    const gl=renderer.getContext(),abort=new AbortController(),{signal}=abort,reduced=matchMedia('(prefers-reduced-motion: reduce)')
    const camera=new THREE.PerspectiveCamera(36,1,.05,100);camera.position.set(4,2.8,5.5)
    const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.dampingFactor=.07;controls.autoRotate=true;controls.autoRotateSpeed=.45;controls.minDistance=3;controls.maxDistance=18;controls.enablePan=false
    const host=createGlassMaterial(shape,{...optics,dark}),box=new THREE.BoxGeometry(1,1,1),scene=new THREE.Scene(),group=new THREE.Group();scene.add(group)
    const screenCamera=new THREE.Camera(),screen=new THREE.Scene(),quadGeometry=new THREE.PlaneGeometry(2,2)
    const copy=new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,depthTest:false,depthWrite:false,uniforms:{image:{value:null}},
        vertexShader:'precision highp float;in vec3 position;in vec2 uv;out vec2 texcoord;void main(){texcoord=uv;gl_Position=vec4(position,1);}',
        fragmentShader:'precision highp float;uniform sampler2D image;in vec2 texcoord;out vec4 color;void main(){color=texture(image,texcoord);}'})
    const quad=new THREE.Mesh(quadGeometry,copy);screen.add(quad)
    const targets=[0,1].map(()=>new THREE.WebGLRenderTarget(1,1,{type:THREE.UnsignedByteType,depthBuffer:true,minFilter:THREE.LinearMipmapLinearFilter,generateMipmaps:true}))
    const art=createLightBackdrop(backdrop),artTexture=art.target.texture
    let artTime=0,meshes=[],raf=0,last=0,paused=false,autorotate=true,layered=true,disposed=false,lost=false,active=true,queries=[]
    let ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const times=new Float64Array(120);let sampleCount=0
    const stats={instances:0,drawCalls:0,glassDrawCalls:0,backdropCopies:0,frameMs:0,p95Ms:0,cpuMs:0,gpuMs:null,textureBytes:0,instanceBytes:0,frames:0,dpr:1}
    function resetSamples(){sampleCount=0;stats.frameMs=stats.p95Ms=0;stats.gpuMs=null;for(const q of queries)gl.deleteQuery(q);queries=[]}
    const poseMatrix=new THREE.Matrix4(),poseRotation=new THREE.Euler(),poseQuaternion=new THREE.Quaternion(),posePosition=new THREE.Vector3(),poseScale=new THREE.Vector3()
    function poseLayers(poses){for(let i=0;i<poses.length;i++){const [x,y,z,size,rx,ry,rz]=poses[i];poseRotation.set(rx,ry,rz);poseQuaternion.setFromEuler(poseRotation);poseMatrix.compose(posePosition.set(x,y,z),poseQuaternion,poseScale.setScalar(size));meshes[i].setMatrixAt(0,poseMatrix);meshes[i].instanceMatrix.needsUpdate=true;meshes[i].computeBoundingSphere()}}
    function density(n){
        level=Math.max(1,Math.min(4,n));for(const mesh of meshes){group.remove(mesh);mesh.dispose()}meshes=[];stats.instances=0
        const matrix=new THREE.Matrix4()
        for(let depth=layers?layers.length-1:level;depth>=0;depth--){
            let cells
            if(layers)cells=new Float32Array([0,0,0,1]);else if(depth){const lattice=new GlassLattice(depth);cells=lattice.cells();lattice.free()}else cells=new Float32Array([0,0,0,1])
            const mesh=new THREE.InstancedMesh(box,host.material,cells.length/4)
            for(let i=0;i<cells.length;i+=4){const size=cells[i+3]*2.8*(depth?.76:1);matrix.makeScale(size,size,size);matrix.setPosition(cells[i]*2.8,cells[i+1]*2.8,cells[i+2]*2.8);mesh.setMatrixAt(i/4,matrix)}
            mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();meshes.push(mesh);group.add(mesh);stats.instances+=mesh.count
        }
        if(layers)poseLayers(layers)
        stats.instanceBytes=stats.instances*64
    }
    function blit(texture,target){quad.material=copy;copy.uniforms.image.value=texture;renderer.setRenderTarget(target);renderer.render(screen,screenCamera)}
    function wake(){if(!manual&&!raf&&!disposed&&!lost&&!document.hidden&&active)raf=requestAnimationFrame(draw)}
    function draw(timestamp){
        raf=0;if(disposed||lost||(!manual&&(document.hidden||!active)))return
        const begin=performance.now(),elapsed=last?timestamp-last:0,dt=Math.min(elapsed/1000,.1);last=timestamp
        controls.autoRotate=autorotate&&!paused&&!reduced.matches;const moved=manual?false:controls.update(dt)
        const rect=canvas.getBoundingClientRect(),dpr=devicePixelRatio||1,w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr)
        if(!w||!h)return
        try{
            if(canvas.width!==w||canvas.height!==h){renderer.setPixelRatio(dpr);renderer.setSize(rect.width,rect.height,false);for(const target of targets)target.setSize(w,h);camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix()}
            if(!manual&&!paused&&!reduced.matches)artTime+=dt;art.update(w,h,artTime,dark);host.material.uniforms.viewport.value.set(w,h)
            if(ext){if(gl.getParameter(ext.GPU_DISJOINT_EXT)){for(const q of queries)gl.deleteQuery(q);queries=[];stats.gpuMs=null}while(queries.length&&gl.getQueryParameter(queries[0],gl.QUERY_RESULT_AVAILABLE)){const q=queries.shift();stats.gpuMs=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;gl.deleteQuery(q)}}
            const query=!manual&&ext&&queries.length<4?gl.createQuery():null;if(query)gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
            renderer.info.reset();quad.material=art.material;renderer.setRenderTarget(art.target);renderer.render(screen,screenCamera)
            renderer.setRenderTarget(targets[0]);renderer.clear();blit(artTexture,targets[0])
            let source=targets[0],destination=targets[1]
            for(const mesh of meshes)mesh.visible=false
            for(let i=0;i<meshes.length;i++){
                const mesh=meshes[i];mesh.visible=true
                // Each ancestor samples the completed image of its descendants.
                blit(source.texture,destination);renderer.clearDepth();host.material.uniforms.backdrop.value=layered?source.texture:artTexture;host.material.uniformsNeedUpdate=true
                renderer.render(scene,camera);mesh.visible=false;[source,destination]=[destination,source]
            }
            renderer.setRenderTarget(null);renderer.clear();blit(source.texture,null)
            if(query){gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push(query)}
            stats.frames++;stats.drawCalls=renderer.info.render.calls;stats.glassDrawCalls=meshes.length;stats.backdropCopies=meshes.length;stats.cpuMs=performance.now()-begin;stats.dpr=dpr;stats.textureBytes=w*h*(4*4/3*3+4*2)+shape.resolution**2*8
            if(elapsed){times[sampleCount++%times.length]=elapsed;if(sampleCount%30===0){const sorted=times.slice(0,Math.min(sampleCount,times.length)).sort();stats.frameMs=sorted[Math.floor(sorted.length*.5)];stats.p95Ms=sorted[Math.floor(sorted.length*.95)]}}
            if(!paused&&!reduced.matches||moved)wake()
        }catch(error){onError(error);if(manual)throw error}
    }
    density(level)
    controls.addEventListener('change',wake)
    const resize=new ResizeObserver(wake);resize.observe(canvas)
    const intersection=new IntersectionObserver(entries=>{active=entries.at(-1).isIntersecting;last=0;if(active)wake();else{cancelAnimationFrame(raf);raf=0}});intersection.observe(canvas)
    document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden){cancelAnimationFrame(raf);raf=0}else wake()},{signal});reduced.addEventListener('change',wake,{signal})
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;cancelAnimationFrame(raf);raf=0},{signal})
    canvas.addEventListener('webglcontextrestored',()=>{lost=false;queries=[];ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');last=0;wake()},{signal})
    wake()
    return {stats,camera,controls,renderAt(frame){if(!manual)throw Error("renderAt requires manual clock");if(frame.layers)poseLayers(frame.layers);camera.position.fromArray(frame.camera);camera.lookAt(0,0,0);artTime=frame.light;draw(0)},update(options){if(Object.hasOwn(options,'level'))density(options.level);if(Object.hasOwn(options,'dark')){dark=options.dark;host.update({dark})}if(Object.hasOwn(options,'layered'))layered=options.layered;if(Object.hasOwn(options,'paused'))paused=options.paused;if(Object.hasOwn(options,'autorotate'))autorotate=options.autorotate;if(Object.hasOwn(options,'zoom')){camera.zoom=options.zoom;camera.updateProjectionMatrix()}resetSamples();wake()},destroy(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);abort.abort();resize.disconnect();intersection.disconnect();controls.dispose();for(const mesh of meshes)mesh.dispose();for(const t of targets)t.dispose();for(const q of queries)gl.deleteQuery(q);host.dispose();shape.destroy();art.dispose();copy.dispose();quadGeometry.dispose();box.dispose();renderer.dispose()}}
}

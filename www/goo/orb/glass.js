import { program } from '../gl.js'
import GLASS, {PREPARE} from '../orb.glsl.js'

// Geometry, appearance, destination, texture bindings and scene coordinates.
export const STRIDE = 56
export function createGlass(gl, {maxTextures=16} = {}) {
    const limit=Math.min(maxTextures,gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS))
    const vertex = `#version 300 es
    precision highp float;
    ${PREPARE}
    ${Array.from({length:14},(_,i)=>`layout(location=${i}) in vec4 A${i};`).join('\n')}
    uniform vec2 VIEW;
    flat out vec4 U[7]; flat out vec4 P[4]; flat out vec4 SOURCE; flat out vec4 MAPPING; flat out vec2 SHAPE;
    out vec2 POSITION;
    void main() {
        ${Array.from({length:7},(_,i)=>`U[${i}]=A${i};`).join('')}
        ${Array.from({length:4},(_,i)=>`P[${i}]=A${i+7};`).join('')}
        SOURCE=vec4(A12.xy,orbLight(A2.w)); MAPPING=A13; SHAPE=vec2(A12.z,A3.w);
        // Reuse circle padding without adding inter-stage bandwidth.
        vec4 inverse=orbInverse(A1);
        U[3].w=inverse.x; U[4].w=inverse.y; U[5].w=inverse.z; U[6].w=inverse.w;
        vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);
        POSITION=(q-0.5)*U[0].w+U[0].y*0.5;
        vec2 point=A11.xy+q*A11.zw;
        gl_Position=vec4(point/VIEW*vec2(2.0,-2.0)+vec2(-1.0,1.0),0,1);
    }`
    const fragment = `#version 300 es
    precision highp float;
    flat in vec4 U[7]; flat in vec4 P[4]; flat in vec4 SOURCE; flat in vec4 MAPPING; flat in vec2 SHAPE;
    in vec2 POSITION; out vec4 o;
    ${Array.from({length:limit},(_,i)=>`uniform sampler2D T${i};`).join('\n')}
    vec4 sampleTexture(vec2 uv,float index) {
        ${Array.from({length:limit},(_,i)=>`if(index<${i+0.5})return texture(T${i},uv);`).join('\n')}
        return vec4(0);
    }
    vec4 sampleSource(vec2 uv,float index,float flip) {
        uv=uv*MAPPING.xy+MAPPING.zw;
        if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))return vec4(0);
        if(flip>0.5)uv.y=1.0-uv.y;
        return sampleTexture(uv,index);
    }
    vec3 shapeField(vec2 p) {
        vec2 uv=p/U[0].y+0.5;
        vec2 bounded=clamp(uv,vec2(0),vec2(1));
        vec3 field=sampleTexture(bounded,SHAPE.x).rgb;
        field.x+=length(uv-bounded)*U[0].y;
        return field;
    }
    #define ORB_SHAPE_SCALE SHAPE.y
    vec4 baseTap(vec2 uv) { return sampleSource(uv,SOURCE.x,SOURCE.y); }
    vec4 tap(vec2 uv) { return baseTap(uv); }
    #define ORB_LIGHT SOURCE.zw
    #define ORB_INVERSE vec4(U[3].w,U[4].w,U[5].w,U[6].w)
    ${GLASS}
    void main() { o=pixel(POSITION); }`
    const pipeline=program(gl,fragment,'instanced glass',vertex), vao=gl.createVertexArray(), buffer=gl.createBuffer()
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    for(let i=0;i<14;i++) {
        gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i,4,gl.FLOAT,false,STRIDE*4,i*16); gl.vertexAttribDivisor(i,1)
    }
    const view=gl.getUniformLocation(pipeline,'VIEW')
    gl.useProgram(pipeline)
    for(let i=0;i<limit;i++)gl.uniform1i(gl.getUniformLocation(pipeline,`T${i}`),i)
    let allocated=0,viewWidth=0,viewHeight=0
    function bind(){
        gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
        gl.useProgram(pipeline);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
        gl.activeTexture(gl.TEXTURE0)
    }
    function drawBound(data,count,textures,cssWidth,cssHeight){
        if(!count)return
        if(data.byteLength>allocated){allocated=data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,allocated,gl.DYNAMIC_DRAW)}
        gl.bufferSubData(gl.ARRAY_BUFFER,0,data.length===count*STRIDE?data:data.subarray(0,count*STRIDE))
        if(limit===1)gl.bindTexture(gl.TEXTURE_2D,textures[0])
        else for(let i=0;i<limit;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]??textures[0])}
        if(viewWidth!==cssWidth||viewHeight!==cssHeight){gl.uniform2f(view,cssWidth,cssHeight);viewWidth=cssWidth;viewHeight=cssHeight}
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count)
    }
    return {
        limit,bind,drawBound,
        clear(width,height) {
            gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.viewport(0,0,width,height)
            gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST)
            gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT)
        },
        draw(data,count,textures,cssWidth,cssHeight) {
            if(!count)return
            bind();drawBound(data,count,textures,cssWidth,cssHeight)
        },
        dispose() {gl.deleteProgram(pipeline);gl.deleteBuffer(buffer);gl.deleteVertexArray(vao)},
    }
}

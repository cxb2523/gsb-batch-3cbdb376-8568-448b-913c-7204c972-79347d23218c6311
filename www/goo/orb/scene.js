import { program } from '../gl.js'
import { createTexture } from './texture.js'

/** Content has its own coordinates and cache; moving a lens never repaints this layer. */
export function createScene(gl) {
    const limit=Math.min(16,gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS))
    const pipeline=program(gl,`#version 300 es
        precision highp float;
        in vec2 uv; flat in vec2 source; out vec4 color;
        ${Array.from({length:limit},(_,i)=>`uniform sampler2D T${i};`).join('\n')}
        void main() {
            vec2 p=vec2(uv.x,source.y>0.5?1.0-uv.y:uv.y);
            ${Array.from({length:limit},(_,i)=>`if(source.x<${i+.5}){color=texture(T${i},p);return;}`).join('\n')}
            color=vec4(0);
        }`,'orb scene',`#version 300 es
        precision highp float;
        layout(location=0) in vec4 rect;
        layout(location=1) in vec2 binding;
        uniform vec2 view;
        out vec2 uv; flat out vec2 source;
        void main() {
            uv=vec2(gl_VertexID&1,gl_VertexID>>1);source=binding;
            gl_Position=vec4((rect.xy+uv*rect.zw)/view*vec2(2,-2)+vec2(-1,1),0,1);
        }`)
    const vao=gl.createVertexArray(),buffer=gl.createBuffer(),view=gl.getUniformLocation(pipeline,'view')
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i?2:4,gl.FLOAT,false,24,i*16);gl.vertexAttribDivisor(i,1)}
    gl.useProgram(pipeline)
    for(let i=0;i<limit;i++)gl.uniform1i(gl.getUniformLocation(pipeline,`T${i}`),i)
    let target=null,previous=[],data=new Float32Array(6),allocated=0
    return {
        get texture(){return target?.texture},
        get bytes(){return target?.bytes??0},
        render(items,width,height,cssWidth,cssHeight) {
            const changed=!target||target.width!==width||target.height!==height
            if(changed){target?.dispose();target=createTexture(gl,width,height,{mipmap:true})}
            const next=[cssWidth,cssHeight,...items.flatMap(item=>[item.texture,item.version,...item.rect,item.flip])]
            if(!changed&&next.length===previous.length&&next.every((value,i)=>value===previous[i]))return 0
            previous=next
            gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);gl.viewport(0,0,width,height)
            gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST)
            gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
            gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
            gl.useProgram(pipeline);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
            gl.uniform2f(view,cssWidth,cssHeight)
            if(data.length<items.length*6)data=new Float32Array(items.length*6)
            if(data.byteLength>allocated){allocated=data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,allocated,gl.DYNAMIC_DRAW)}
            let textures=[],count=0,draws=0
            const flush=()=>{
                if(!count)return
                gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,count*6))
                for(let i=0;i<limit;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]??textures[0])}
                gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);draws++;count=0;textures=[]
            }
            for(const item of items){
                if(!textures.includes(item.texture)&&textures.length===limit)flush()
                if(!textures.includes(item.texture))textures.push(item.texture)
                data.set([...item.rect,textures.indexOf(item.texture),item.flip],count++*6)
            }
            flush()
            gl.bindTexture(gl.TEXTURE_2D,target.texture);gl.generateMipmap(gl.TEXTURE_2D)
            return draws
        },
        present(width,height) {
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target.framebuffer);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,null)
            gl.blitFramebuffer(0,0,target.width,target.height,0,0,width,height,gl.COLOR_BUFFER_BIT,gl.NEAREST)
            gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height)
        },
        dispose(){target?.dispose();gl.deleteProgram(pipeline);gl.deleteBuffer(buffer);gl.deleteVertexArray(vao)},
    }
}

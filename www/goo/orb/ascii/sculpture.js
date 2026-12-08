import { program } from '../../gl.js'
import { createTexture } from '../texture.js'

// Depth and strip position keep crossing strands separate, as in the source artworks.
export function createSculpture(gl,mesh){
    const pipeline=program(gl,`#version 300 es
    precision highp float;
    in vec3 data;
    out vec4 pixel;
    void main(){pixel=vec4(data,1);}
    `,'ASCII sculpture',`#version 300 es
    precision highp float;
    uniform float time;
    uniform vec2 view;
    out vec3 data;
    ${mesh.shader}
    void main(){
        vec3 p,n;float along,tone,rim;
        surface(float(gl_VertexID),p,n,along,tone,rim);
        mat3 r=rotation(time);p=r*p;n=r*n;
        vec2 projected=p.xy*camera/(camera-p.z);
        gl_Position=vec4(projected/extent*min(view.x,view.y)/view*1.5,-p.z/10.0,1);
        gl_PointSize=1.0;
        data=vec3(clamp(lighting(n,tone,rim),0.0,1.0),p.z/10.0+0.5,along);
    }`)
    const uniforms=Object.fromEntries(['time','view'].map(name=>[name,gl.getUniformLocation(pipeline,name)]))
    const vao=gl.createVertexArray(),depth=gl.createRenderbuffer()
    let target=null
    return {
        get bytes(){return (target?.bytes??0)+(target?target.width*target.height*4:0)},
        render({columns,rows,width,height,time}){
            if(!target||target.width!==columns||target.height!==rows){
                target?.dispose();target=createTexture(gl,columns,rows,{linear:false})
                gl.bindRenderbuffer(gl.RENDERBUFFER,depth)
                gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,columns,rows)
                gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);gl.viewport(0,0,columns,rows)
            gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true)
            gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
            gl.useProgram(pipeline);gl.bindVertexArray(vao)
            gl.uniform1f(uniforms.time,time);gl.uniform2f(uniforms.view,width,height)
            gl.drawArrays(gl.POINTS,0,mesh.samples)
            gl.disable(gl.DEPTH_TEST)
            return target
        },
        dispose(){target?.dispose();gl.deleteRenderbuffer(depth);gl.deleteVertexArray(vao);gl.deleteProgram(pipeline)},
    }
}

export const sculptureCells=mesh=>`
    uniform sampler2D sculpture;
    uniform bool dark;
    vec4 cellAt(ivec2 p){
        ivec2 size=textureSize(sculpture,0);
        if(any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,size)))return vec4(0);
        return texelFetch(sculpture,p,0);
    }
    bool over(vec4 a,vec4 b){
        float s=abs(a.b-b.b);
        return b.a>0.0&&b.g>a.g+${mesh.gap/10}&&min(s,1.0-s)>${mesh.separation};
    }
    vec4 art(vec2 p,float t){
        ivec2 size=textureSize(sculpture,0);
        ivec2 cell=ivec2(grid)% (size*2);
        // Mirroring joins the cropped surfaces into an unbounded woven field.
        cell=min(cell,size*2-1-cell);
        cell.y=size.y-1-cell.y;
        vec4 artCell=cellAt(cell);
        if(artCell.a==0.0||over(artCell,cellAt(cell+ivec2(1,0)))||over(artCell,cellAt(cell-ivec2(1,0)))||over(artCell,cellAt(cell+ivec2(0,1)))||over(artCell,cellAt(cell-ivec2(0,1))))return vec4(color,-1);
        return vec4(color,floor((dark?artCell.r:1.0-artCell.r)*8.0+0.5));
    }
`

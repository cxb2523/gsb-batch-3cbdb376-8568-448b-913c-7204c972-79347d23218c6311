import { program } from '../gl.js'
import { createTexture } from './texture.js'

import { asciiPresets } from './ascii/index.js'
import { createSculpture, sculptureCells } from './ascii/sculpture.js'
import { drawGlyph } from './ascii/atlas.js'
export { asciiPresets } from './ascii/index.js'

// Preserve each artist's glyph choices; glyph density already carries the shading.
const vertex=preset=>`#version 300 es
precision highp float;
uniform vec2 view, cell;
uniform float time, columns, zoom;
uniform vec3 color;
uniform bool colored;
out vec2 uv;
flat out vec3 paint;
flat out float visible;
vec2 grid;
${preset.mesh?sculptureCells(preset.mesh):preset.field}
void main() {
    grid=vec2(mod(float(gl_InstanceID),columns),floor(float(gl_InstanceID)/columns));
    vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);
    vec2 point=(grid+0.5)*cell;
    vec4 artCell=art((point-view*0.5)/min(view.x,view.y)/zoom,time);
    float glyph=clamp(artCell.a,0.0,${preset.chars.length-1}.0);
    uv=vec2((glyph+q.x)/${preset.chars.length}.0,q.y);
    paint=colored?artCell.rgb:color;
    visible=artCell.a<0.0?0.0:1.0;
    gl_Position=vec4((grid+q)*cell/view*vec2(2,-2)+vec2(-1,1),0,1);
}`
const fragment=`#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform float opacity;
in vec2 uv;
flat in vec3 paint;
flat in float visible;
out vec4 pixel;
void main() {
    float alpha=texture(atlas,uv).a*visible*opacity;
    pixel=vec4(paint*alpha,alpha);
}`

export function createAsciiSource({dark=false,scale=1,speed=1,opacity=1,preset='moire',zoom=1,colored=false}={}) {
    const listeners=new Set()
    let revision=0
    return {
        update(next){
            dark=next.dark??dark;scale=next.scale??scale;speed=next.speed??speed;opacity=next.opacity??opacity
            colored=next.colored??colored;
            preset=Object.hasOwn(asciiPresets,next.preset)?next.preset:preset;zoom=next.zoom??zoom
            revision++;for(const notify of listeners)notify()
        },
        subscribe(notify){listeners.add(notify);return()=>listeners.delete(notify)},
        createRenderer(gl){
            const vao=gl.createVertexArray(),pipelines=new Map(),sculptures=new Map()
            let target=null,atlas=null,dpr=0,version=0,previous='',alphabet='',advance=8
            function pipelineFor(key){
                if(!pipelines.has(key)){
                    const pipeline=program(gl,fragment,`ASCII ${key}`,vertex(asciiPresets[key]))
                    const uniforms=Object.fromEntries(['view','cell','time','columns','atlas','color','opacity','zoom','colored','sculpture','dark'].map(name=>[name,gl.getUniformLocation(pipeline,name)]))
                    pipelines.set(key,{pipeline,uniforms})
                }
                return pipelines.get(key)
            }
            function makeAtlas(ratio,chars){
                const canvas=document.createElement('canvas')
                const pen=canvas.getContext('2d'),font=`${12*ratio}px "SFMono-Regular",Menlo,monospace`
                pen.font=font;advance=pen.measureText('M').width/ratio
                const cellWidth=Math.ceil(advance*ratio),cellHeight=Math.ceil(12*ratio)
                canvas.width=cellWidth*chars.length;canvas.height=cellHeight
                pen.font=font;pen.textAlign='center';pen.textBaseline='middle';pen.fillStyle='white'
                for(let i=0;i<chars.length;i++)drawGlyph(pen,chars[i],i*cellWidth,cellWidth,cellHeight)
                atlas?.dispose();atlas=createTexture(gl,canvas.width,canvas.height)
                gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,atlas.texture)
                gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
                gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,canvas)
                dpr=ratio;alphabet=chars
            }
            return {
                get bytes(){return (target?.bytes??0)+(atlas?.bytes??0)+Array.from(sculptures.values()).reduce((sum,item)=>sum+item.bytes,0)},
                render(frame){
                    const {width,height,pixelWidth,pixelHeight}=frame
                    const time=frame.reduced||opacity===0?0:frame.time*speed
                    const key=`${pixelWidth}/${pixelHeight}/${width}/${height}/${revision}/${time}`
                    if(previous===key)return {target,version}
                    previous=key
                    if(!target||target.width!==pixelWidth||target.height!==pixelHeight){target?.dispose();target=createTexture(gl,pixelWidth,pixelHeight,{mipmap:true})}
                    const ratio=pixelWidth/width
                    const selected=Object.hasOwn(asciiPresets,preset)?preset:'moire'
                    if(dpr!==ratio*scale||alphabet!==asciiPresets[selected].chars)makeAtlas(ratio*scale,asciiPresets[selected].chars)
                    const {pipeline,uniforms}=pipelineFor(selected)
                    const cellWidth=advance*scale,cellHeight=12*scale,columns=Math.ceil(width/cellWidth),rows=Math.ceil(height/cellHeight)
                    let sculpture=null
                    if(asciiPresets[selected].mesh){
                        if(!sculptures.has(selected))sculptures.set(selected,createSculpture(gl,asciiPresets[selected].mesh))
                        const tile=Math.min(width,height)*0.55*zoom
                        sculpture=sculptures.get(selected).render({columns:Math.ceil(tile/cellWidth),rows:Math.ceil(tile/cellHeight),width:tile,height:tile,time})
                    }
                    gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);gl.viewport(0,0,pixelWidth,pixelHeight)
                    gl.disable(gl.BLEND);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST)
                    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
                    gl.useProgram(pipeline);gl.bindVertexArray(vao)
                    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,atlas.texture)
                    gl.uniform1i(uniforms.atlas,0);
                    if(sculpture){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,sculpture.texture);gl.uniform1i(uniforms.sculpture,1)}
                    gl.uniform1i(uniforms.dark,dark);gl.uniform1i(uniforms.colored,colored);gl.uniform2f(uniforms.view,width,height);gl.uniform2f(uniforms.cell,cellWidth,cellHeight)
                    gl.uniform1f(uniforms.zoom,zoom);gl.uniform1f(uniforms.columns,columns);gl.uniform1f(uniforms.time,time)
                    gl.uniform3f(uniforms.color,dark?1:0,dark?1:0,dark?1:0);gl.uniform1f(uniforms.opacity,opacity)
                    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,columns*rows)
                    gl.bindTexture(gl.TEXTURE_2D,target.texture);gl.generateMipmap(gl.TEXTURE_2D)
                    return {target,version:++version}
                },
                dispose(){target?.dispose();atlas?.dispose();gl.deleteVertexArray(vao);for(const sculpture of sculptures.values())sculpture.dispose();for(const {pipeline} of pipelines.values())gl.deleteProgram(pipeline)},
            }
        },
    }
}

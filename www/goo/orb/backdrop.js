import {createTexture} from './texture.js'

/** Snapshot the completed layers without reading pixels back to the CPU. */
export function createBackdrop(gl) {
    let target=null
    return {
        get bytes(){return target?.bytes??0},
        capture(width,height){
            if(!target||target.width!==width||target.height!==height){target?.dispose();target=createTexture(gl,width,height,{mipmap:true})}
            gl.bindFramebuffer(gl.FRAMEBUFFER,null)
            gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,target.texture)
            gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,width,height)
            gl.generateMipmap(gl.TEXTURE_2D)
            return target.texture
        },
        dispose(){target?.dispose();target=null},
    }
}

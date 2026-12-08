export function createTexture(gl, width, height, { float = false, linear = true, mipmap = false } = {}) {
    const texture=gl.createTexture(), framebuffer=gl.createFramebuffer()
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mipmap?gl.LINEAR_MIPMAP_LINEAR:linear?gl.LINEAR:gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,linear?gl.LINEAR:gl.NEAREST)
    for(const name of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,name,gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D,0,float?gl.RGBA16F:gl.RGBA8,width,height,0,gl.RGBA,float?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null)
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0)
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) {
        gl.deleteTexture(texture);gl.deleteFramebuffer(framebuffer);throw new Error('Glass framebuffer allocation failed.')
    }
    if(mipmap)gl.generateMipmap(gl.TEXTURE_2D)
    return {texture,framebuffer,width,height,bytes:width*height*(float?8:4)*(mipmap?4/3:1),
        dispose(){gl.deleteTexture(texture);gl.deleteFramebuffer(framebuffer)},
    }
}

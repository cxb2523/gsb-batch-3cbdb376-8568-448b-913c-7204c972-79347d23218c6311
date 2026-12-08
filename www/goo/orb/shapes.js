import {load,shapeFromAlpha} from './core.js'

/** Rasterization stays with the host; Rust builds the field used by optics and hit testing. */
export async function createMaskShape({draw,resolution=512}) {
    if(!Number.isInteger(resolution)||resolution<16||resolution>1024)throw new RangeError('Shape resolution must be an integer from 16 to 1024.')
    await load()
    const canvas=document.createElement('canvas');canvas.width=canvas.height=resolution
    const context=canvas.getContext('2d',{willReadFrequently:true})
    context.fillStyle='white';draw(context,resolution)
    const rgba=context.getImageData(0,0,resolution,resolution).data
    return shapeFromAlpha(Uint8Array.from({length:resolution*resolution},(_,i)=>rgba[i*4+3]),resolution)
}

export function createPathShape(path,{viewBox=[0,0,100,100],padding=.12,resolution=512,fillRule='nonzero'}={}) {
    if(viewBox.length!==4||!viewBox.every(Number.isFinite)||viewBox[2]<=0||viewBox[3]<=0)throw new RangeError('A shape needs a finite, positive viewBox.')
    if(!Number.isFinite(padding)||padding<=0||padding>=.5)throw new RangeError('Shape padding must be between 0 and 0.5.')
    const outline=new Path2D(path)
    return createMaskShape({resolution,draw(context,size){
        const scale=size*(1-2*padding)/Math.max(viewBox[2],viewBox[3])
        context.translate(size/2,size/2);context.scale(scale,scale)
        context.translate(-viewBox[0]-viewBox[2]/2,-viewBox[1]-viewBox[3]/2)
        context.fill(outline,fillRule)
    }})
}

export function createShapeTexture(gl,shape) {
    const texture=gl.createTexture()
    try {
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
        for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR)
        for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,shape.resolution,shape.resolution,0,gl.RGBA,gl.FLOAT,shape.pixels)
        return {texture,bytes:shape.resolution**2*8,dispose(){gl.deleteTexture(texture)}}
    } catch(error){gl.deleteTexture(texture);throw error}
}

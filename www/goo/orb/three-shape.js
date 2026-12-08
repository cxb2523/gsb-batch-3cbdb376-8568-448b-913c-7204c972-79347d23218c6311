import * as THREE from 'three'

/** Uploads the Rust distance/normal field once for Three renderers. */
export function createShapeField(shape) {
    const field=new THREE.DataTexture(shape.pixels.slice(),shape.resolution,shape.resolution,THREE.RGBAFormat,THREE.FloatType)
    field.internalFormat='RGBA16F';field.minFilter=field.magFilter=THREE.LinearFilter;field.needsUpdate=true
    return field
}

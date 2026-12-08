import init, { Orb as RustOrb, GlassShape as RustShape, orb_canvas, orb_appearance } from '../../../crates/glass-core/bindings/orb/goo_core.js'
let ready,memory
export const load = module_or_path => ready ??= init(module_or_path===undefined?undefined:{module_or_path}).then(exports=>{memory=exports.memory;return exports}).catch(error => { ready = null; throw error })
export { orb_canvas, orb_appearance }

// Views borrow each Rust object's output buffers; memory growth replaces the JS views.
export class Orb extends RustOrb {
    refresh() {
        if(this.buffer===memory.buffer)return
        this.buffer=memory.buffer
        this.geometry=new Float32Array(this.buffer,this.frame_ptr(),this.frame_len())
        this.translation=new Float64Array(this.buffer,this.position_ptr(),2)
    }
    frame(now,size,reduced){this.write_frame(now,size,reduced);this.refresh();return this.geometry}
    position(now,reduced){this.write_position(now,reduced);this.refresh();return this.translation}
}
export async function orbDefaults(dark = false) {
    await load()
    const p = orb_appearance(dark,NaN,NaN,NaN,NaN)
    return { refraction:p[3], dispersion:p[4], shadow:1, highlights:1, background:`rgb(${Array.from(p.slice(0,3),v=>v*255).join(' ')})` }
}

export async function initGlass(moduleOrPath) { await load(moduleOrPath) }

export function shapeFromAlpha(alpha,resolution) {
    const core=new RustShape(alpha,resolution);let disposed=false;
    const live=()=>{if(disposed)throw new Error('This glass shape has been destroyed.')};
    return {
        resolution,
        get pixels(){live();return new Float32Array(memory.buffer,core.pixels_ptr(),core.pixels_len())},
        apply(orb){live();orb.set_shape(core)},
        destroy(){if(disposed)return;disposed=true;core.free()},
    }
}

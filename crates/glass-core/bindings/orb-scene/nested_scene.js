/* @ts-self-types="./nested_scene.d.ts" */

export class GlassLattice {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GlassLatticeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_glasslattice_free(ptr, 0);
    }
    /**
     * @returns {Float32Array}
     */
    cells() {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            wasm.glasslattice_cells(retptr, this.__wbg_ptr);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var v1 = getArrayF32FromWasm0(r0, r1).slice();
            wasm.__wbindgen_export(r0, r1 * 4, 4);
            return v1;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @param {number} level
     */
    constructor(level) {
        const ret = wasm.glasslattice_new(level);
        this.__wbg_ptr = ret;
        GlassLatticeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) GlassLattice.prototype[Symbol.dispose] = GlassLattice.prototype.free;

export class GlassShape {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GlassShapeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_glassshape_free(ptr, 0);
    }
    /**
     * @param {Uint8Array | number[]} alpha
     * @param {number} resolution
     */
    constructor(alpha, resolution) {
        try {
            const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
            const val2 = +resolution;
            const ptr0 = passArray8ToWasm0(alpha, wasm.__wbindgen_export2);
            const len0 = WASM_VECTOR_LEN;
            wasm.glassshape_new(retptr, ptr0, len0, val2);
            var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
            var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
            var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
            if (r2) {
                throw takeFromExternrefTable0(r1);
            }
            this.__wbg_ptr = r0;
            GlassShapeFinalization.register(this, this.__wbg_ptr, this);
            return this;
        } finally {
            wasm.__wbindgen_add_to_stack_pointer(16);
        }
    }
    /**
     * @returns {number}
     */
    pixels_len() {
        const ret = wasm.glassshape_pixels_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    pixels_ptr() {
        const ret = wasm.glassshape_pixels_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) GlassShape.prototype[Symbol.dispose] = GlassShape.prototype.free;

export class NestedOrbScene {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        NestedOrbSceneFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_nestedorbscene_free(ptr, 0);
    }
    /**
     * @param {number} elapsed
     */
    advance(elapsed) {
        wasm.nestedorbscene_advance(this.__wbg_ptr, elapsed);
    }
    /**
     * @returns {number}
     */
    frame_len() {
        const ret = wasm.nestedorbscene_frame_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    frame_ptr() {
        const ret = wasm.nestedorbscene_frame_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    height() {
        const ret = wasm.nestedorbscene_height(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} seed
     * @param {number} speed
     */
    constructor(seed, speed) {
        const ret = wasm.nestedorbscene_new(seed, speed);
        this.__wbg_ptr = ret;
        NestedOrbSceneFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    paint_time() {
        const ret = wasm.nestedorbscene_paint_time(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} speed
     */
    set_speed(speed) {
        wasm.nestedorbscene_set_speed(this.__wbg_ptr, speed);
    }
    /**
     * @returns {number}
     */
    time() {
        const ret = wasm.nestedorbscene_time(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    width() {
        const ret = wasm.nestedorbscene_width(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) NestedOrbScene.prototype[Symbol.dispose] = NestedOrbScene.prototype.free;

export class Orb {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        OrbFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_orb_free(ptr, 0);
    }
    clear_shape() {
        wasm.orb_clear_shape(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    frame_len() {
        const ret = wasm.orb_frame_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    frame_ptr() {
        const ret = wasm.orb_frame_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} now
     */
    grab(now) {
        wasm.orb_grab(this.__wbg_ptr, now);
    }
    /**
     * @param {number} now
     * @param {number} x
     * @param {number} y
     * @param {number} size
     * @param {boolean} reduced
     * @returns {boolean}
     */
    hit(now, x, y, size, reduced) {
        const ret = wasm.orb_hit(this.__wbg_ptr, now, x, y, size, reduced);
        return ret !== 0;
    }
    /**
     * @param {number} now
     * @param {number} x
     * @param {number} y
     */
    move_by(now, x, y) {
        wasm.orb_move_by(this.__wbg_ptr, now, x, y);
    }
    constructor() {
        const ret = wasm.orb_new();
        this.__wbg_ptr = ret;
        OrbFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    position_ptr() {
        const ret = wasm.orb_position_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} size
     */
    pull(x, y, size) {
        wasm.orb_pull(this.__wbg_ptr, x, y, size);
    }
    /**
     * @param {number} now
     * @param {number} vx
     * @param {number} vy
     * @param {number} size
     */
    release(now, vx, vy, size) {
        wasm.orb_release(this.__wbg_ptr, now, vx, vy, size);
    }
    /**
     * @param {GlassShape} shape
     */
    set_shape(shape) {
        _assertClass(shape, GlassShape);
        wasm.orb_set_shape(this.__wbg_ptr, shape.__wbg_ptr);
    }
    /**
     * @param {number} now
     * @param {number} size
     * @param {boolean} reduced
     */
    write_frame(now, size, reduced) {
        wasm.orb_write_frame(this.__wbg_ptr, now, size, reduced);
    }
    /**
     * @param {number} now
     * @param {boolean} reduced
     */
    write_position(now, reduced) {
        wasm.orb_write_position(this.__wbg_ptr, now, reduced);
    }
}
if (Symbol.dispose) Orb.prototype[Symbol.dispose] = Orb.prototype.free;

/**
 * @param {boolean} dark
 * @param {number} refraction
 * @param {number} dispersion
 * @param {number} shadow
 * @param {number} highlights
 * @returns {Float32Array}
 */
export function orb_appearance(dark, refraction, dispersion, shadow, highlights) {
    try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        wasm.orb_appearance(retptr, dark, refraction, dispersion, shadow, highlights);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var v1 = getArrayF32FromWasm0(r0, r1).slice();
        wasm.__wbindgen_export(r0, r1 * 4, 4);
        return v1;
    } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
    }
}

/**
 * @returns {number}
 */
export function orb_canvas() {
    const ret = wasm.orb_canvas();
    return ret;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_208446807d0d1e30: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./nested_scene_bg.js": import0,
    };
}

const GlassLatticeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_glasslattice_free(ptr, 1));
const GlassShapeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_glassshape_free(ptr, 1));
const NestedOrbSceneFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_nestedorbscene_free(ptr, 1));
const OrbFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_orb_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__wbindgen_export3(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedFloat32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('nested_scene_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };

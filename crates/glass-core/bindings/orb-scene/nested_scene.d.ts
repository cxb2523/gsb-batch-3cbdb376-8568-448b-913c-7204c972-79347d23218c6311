/* tslint:disable */
/* eslint-disable */

export class GlassLattice {
    free(): void;
    [Symbol.dispose](): void;
    cells(): Float32Array;
    constructor(level: number);
}

export class GlassShape {
    free(): void;
    [Symbol.dispose](): void;
    constructor(alpha: Uint8Array | number[], resolution: number);
    pixels_len(): number;
    pixels_ptr(): number;
}

export class NestedOrbScene {
    free(): void;
    [Symbol.dispose](): void;
    advance(elapsed: number): void;
    frame_len(): number;
    frame_ptr(): number;
    height(): number;
    constructor(seed: number, speed: number);
    paint_time(): number;
    set_speed(speed: number): void;
    time(): number;
    width(): number;
}

export class Orb {
    free(): void;
    [Symbol.dispose](): void;
    clear_shape(): void;
    frame_len(): number;
    frame_ptr(): number;
    grab(now: number): void;
    hit(now: number, x: number, y: number, size: number, reduced: boolean): boolean;
    move_by(now: number, x: number, y: number): void;
    constructor();
    position_ptr(): number;
    pull(x: number, y: number, size: number): void;
    release(now: number, vx: number, vy: number, size: number): void;
    set_shape(shape: GlassShape): void;
    write_frame(now: number, size: number, reduced: boolean): void;
    write_position(now: number, reduced: boolean): void;
}

export function orb_appearance(dark: boolean, refraction: number, dispersion: number, shadow: number, highlights: number): Float32Array;

export function orb_canvas(): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_glasslattice_free: (a: number, b: number) => void;
    readonly __wbg_glassshape_free: (a: number, b: number) => void;
    readonly __wbg_nestedorbscene_free: (a: number, b: number) => void;
    readonly __wbg_orb_free: (a: number, b: number) => void;
    readonly glasslattice_cells: (a: number, b: number) => void;
    readonly glasslattice_new: (a: number) => number;
    readonly glassshape_new: (a: number, b: number, c: number, d: number) => void;
    readonly glassshape_pixels_len: (a: number) => number;
    readonly glassshape_pixels_ptr: (a: number) => number;
    readonly nestedorbscene_advance: (a: number, b: number) => void;
    readonly nestedorbscene_frame_len: (a: number) => number;
    readonly nestedorbscene_frame_ptr: (a: number) => number;
    readonly nestedorbscene_height: (a: number) => number;
    readonly nestedorbscene_new: (a: number, b: number) => number;
    readonly nestedorbscene_paint_time: (a: number) => number;
    readonly nestedorbscene_set_speed: (a: number, b: number) => void;
    readonly nestedorbscene_time: (a: number) => number;
    readonly nestedorbscene_width: (a: number) => number;
    readonly orb_appearance: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly orb_canvas: () => number;
    readonly orb_clear_shape: (a: number) => void;
    readonly orb_frame_len: (a: number) => number;
    readonly orb_frame_ptr: (a: number) => number;
    readonly orb_grab: (a: number, b: number) => void;
    readonly orb_hit: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly orb_move_by: (a: number, b: number, c: number, d: number) => void;
    readonly orb_new: () => number;
    readonly orb_position_ptr: (a: number) => number;
    readonly orb_pull: (a: number, b: number, c: number, d: number) => void;
    readonly orb_release: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly orb_set_shape: (a: number, b: number) => void;
    readonly orb_write_frame: (a: number, b: number, c: number, d: number) => void;
    readonly orb_write_position: (a: number, b: number, c: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export: (a: number, b: number, c: number) => void;
    readonly __wbindgen_export2: (a: number, b: number) => number;
    readonly __wbindgen_export3: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;

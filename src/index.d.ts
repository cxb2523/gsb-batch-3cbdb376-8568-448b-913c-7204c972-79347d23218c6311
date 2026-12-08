export {createOrb as createGlass, createOrbSurface as createGlassSurface, orbDefaults as glassDefaults} from '../www/goo/orb.js'
export type {
  OrbAppearance as GlassAppearance, OrbFrame as GlassFrame, OrbSource as GlassSource,
  OrbGPUTexture as GlassTexture, OrbGPURenderer as GlassSourceRenderer, OrbOptions as GlassOptions,
  OrbStats as GlassStats, OrbMount as GlassMount, OrbSurfaceMount as GlassSurfaceMount,
} from '../www/goo/orb.js'

/** Call before mounting when your bundler relocates WASM. Omit to load beside the JS module. */
export function initGlass(moduleOrPath?:string|URL|Request|Response|BufferSource|WebAssembly.Module):Promise<void>

export type {GlassShape} from '../www/goo/orb.js'
import type {GlassShape} from '../www/goo/orb.js'
export function createMaskShape(options:{draw:(context:CanvasRenderingContext2D,size:number)=>void;resolution?:number}):Promise<GlassShape>
export function createPathShape(path:string,options?:{viewBox?:[number,number,number,number];padding?:number;resolution?:number;fillRule?:CanvasFillRule}):Promise<GlassShape>

export interface NestedOrbStats {cpuMs:number;intervalMs:number;frames:number;instances:number;textureBytes:number;targets:number;drawCalls:number;copiedPixels:number;allocations:number}
export interface NestedOrbOptions {seed?:number;speed?:number;playing?:boolean;onError?:(error:Error)=>void}
export interface NestedOrbMount {
    readonly stats:NestedOrbStats
    update(options:Pick<NestedOrbOptions,'speed'|'playing'>):void
    /** Stops automatic playback, then advances and renders one frame in seconds. */
    draw(elapsed?:number):void
    destroy():void
}
export function createNestedOrbScene(canvas:HTMLCanvasElement,options?:NestedOrbOptions):Promise<NestedOrbMount>

export function initNestedGlass(options?:{lens?:string|URL|Request|Response|BufferSource|WebAssembly.Module;scene?:string|URL|Request|Response|BufferSource|WebAssembly.Module}):Promise<void>

export type OrbAppearance = 'light' | 'dark' | 'system'
export interface OrbFrame {time:number;look:number[];reduced:boolean;size:number;pixels:number;width:number;height:number;pixelWidth:number;pixelHeight:number;owner?:object }
export interface OrbGPUTexture {texture:WebGLTexture;framebuffer:WebGLFramebuffer;width:number;height:number;bytes:number;dispose():void}
export interface OrbGPURenderer {readonly bytes:number;render(frame:OrbFrame):{target:OrbGPUTexture;version:unknown};dispose():void}
export interface OrbSource {
    /** Context-local resources. Return a premultiplied framebuffer texture; dispose on removal. */
    createRenderer?(gl:WebGL2RenderingContext):OrbGPURenderer
    sample?(frame:OrbFrame):{image:HTMLImageElement|HTMLCanvasElement|OffscreenCanvas;version:unknown;sampling?:'linear'|'nearest'}|null
    draw?(context:CanvasRenderingContext2D,frame:OrbFrame):void
    subscribe?(notify:()=>void):()=>void
    setActive?(active:boolean,owner:object):void
    look?(point:number[]):void
}
export interface GlassShape {readonly resolution:number;destroy():void}
export interface OrbOptions {
    shape?:GlassShape|null
    /** Back-to-front order on a shared surface; ties retain mounting order. */
    zIndex?:number
    interactive?:boolean;appearance?:OrbAppearance;refraction?:number;dispersion?:number;shadow?:number;highlights?:number
    source?:OrbSource|null
    /** Damped Command-drag/arrow displacement on the display clock; ordinary input stretches. */
    onMove?:(delta:{x:number;y:number},element:HTMLElement)=>void
}
export interface OrbStats {instances:number;visible:number;drawCalls:number;sceneDrawCalls:number;backdropCopies:number;uploads:number;frames:number;cpuMs:number;intervalMs:number;textureBytes:number}
export interface OrbMount {update(options:OrbOptions):void;destroy():void}
export type OrbContentOptions = Pick<OrbOptions,'source'|'appearance'>
export interface OrbSurfaceMount {add(element:HTMLElement,options?:OrbOptions):OrbMount;addContent(element:HTMLElement,options?:OrbContentOptions):OrbMount;stats:OrbStats;readonly canvas:HTMLCanvasElement;destroy():void}
export function createOrb(canvas:HTMLCanvasElement,options?:OrbOptions):Promise<OrbMount>
export function createOrbSurface(canvas:HTMLCanvasElement,options?:{onError?:(error:Error)=>void}):Promise<OrbSurfaceMount>
export function createHomepageCatSource(options?:{src?:string;mood?:string;scale?:number;palette?:Record<string,string>|null;onError?:(error:Error)=>void}):OrbSource&{update(options:{mood?:string;scale?:number;palette?:Record<string,string>|null}):void;destroy():void}
export function orbDefaults(dark?:boolean):Promise<{refraction:number;dispersion:number;shadow:number;highlights:number;background:string}>

export interface AsciiOptions {dark?:boolean;scale?:number;speed?:number;opacity?:number;preset?:'wobbly'|'moire'|'mobius'|'trefoil'|'sphere'|'poem'|'sigils'|'shards';colored?:boolean;zoom?:number}
export function createAsciiSource(options?:AsciiOptions):OrbSource&{update(options:AsciiOptions):void}

export const asciiPresets:Record<NonNullable<AsciiOptions["preset"]>,{label:string;chars:string;field?:string;mesh?:{samples:number;gap:number;separation:number;shader:string}}>

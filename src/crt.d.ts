import type {CRTPreset, CRTSettings} from 'crt-shader'
import type {GlassSource} from './index.js'
export interface CRTSourceOptions {preset?:CRTPreset;settings?:Partial<CRTSettings>}
/** Source pixels must be display-encoded, premultiplied RGBA. CRT composites on black and returns opaque RGB. */
export function createCRTSource(source:GlassSource,options?:CRTSourceOptions):GlassSource&{update(options?:CRTSourceOptions):void;destroy():void}

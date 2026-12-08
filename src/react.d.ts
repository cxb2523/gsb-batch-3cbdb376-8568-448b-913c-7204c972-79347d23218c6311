import type {ReactNode, CSSProperties, ReactElement} from 'react'
import type {GlassOptions, GlassSurfaceMount} from './index.js'
export interface GlassProps extends GlassOptions {
  size?:number; children?:ReactNode; style?:CSSProperties; label?:string; liveChildren?:boolean
  /** `auto` (default) paints children live with HTML-in-Canvas where supported, except lens children with controls; those and other browsers use `snapshot`. */
  capture?:'auto'|'snapshot'|'html'
}
export function Glass(props:GlassProps):ReactElement
export function GlassSurface(props:{children:ReactNode;style?:CSSProperties;className?:string;onReady?:(surface:GlassSurfaceMount)=>void}):ReactElement
export function GlassContent(props:Pick<GlassProps,'children'|'size'|'style'|'label'|'liveChildren'|'capture'|'source'|'appearance'>):ReactElement

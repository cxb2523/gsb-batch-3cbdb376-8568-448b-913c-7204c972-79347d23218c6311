import type { OrbSource } from './orb.js'
export const htmlInCanvas:boolean
export function createHTMLSource(element:HTMLElement,options?:{slot?:HTMLElement|null;onError?:(error:Error)=>void}):OrbSource&{invalidate():void;destroy():void}

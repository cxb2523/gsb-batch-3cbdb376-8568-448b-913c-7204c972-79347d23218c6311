import type { OrbSource } from './orb.js'
export function createDOMSource(element:HTMLElement,options?:{live?:boolean;onError?:(error:Error)=>void}):OrbSource&{invalidate():void;destroy():void}

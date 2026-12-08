import {useEffect,useRef,type CSSProperties} from 'react'
import {createNestedOrbScene,type NestedOrbMount} from './orb/nested.js'

export function NestedOrbs({seed=7341,speed=.6,playing=true,style,className='',onError}:{seed?:number;speed?:number;playing?:boolean;style?:CSSProperties;className?:string;onError?:(error:Error)=>void}) {
    const canvas=useRef<HTMLCanvasElement>(null),mount=useRef<NestedOrbMount|null>(null),latest=useRef({speed,playing,onError})
    latest.current={speed,playing,onError}
    useEffect(()=>{
        let disposed=false,owned:NestedOrbMount|null=null
        void createNestedOrbScene(canvas.current!,{seed,...latest.current,onError:error=>(latest.current.onError??console.error)(error)}).then(value=>{
            if(disposed){value.destroy();return}
            owned=value;mount.current=value;value.update(latest.current)
        }).catch(error=>{if(!disposed)(latest.current.onError??console.error)(error)})
        return()=>{disposed=true;owned?.destroy();if(mount.current===owned)mount.current=null}
    },[seed])
    useEffect(()=>{mount.current?.update({speed,playing})},[speed,playing])
    return <canvas ref={canvas} style={{display:'block',width:'100%',...style}} className={className} role="img" aria-label="Nested glass bubbles with floating ink cores"/>
}

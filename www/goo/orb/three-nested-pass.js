import {createNestedCore} from './nested-core.js'
import {createOrbPass} from './three-orb-pass.js'
import {createPathShape} from './shapes.js'

/** Projects the existing Rust enclosure into the containing lens's source texture. */
export async function createNestedPasses({contentRadius,dispersion,organic=false}) {
    const core=await createNestedCore({speed:.35})
    const enclosure=core.layout[core.layout[0].children[0]].children[0]
    const parents=core.layout[enclosure].children
    const seed=organic?await createPathShape('M 55 5 C 78 5 94 24 94 48 C 94 73 76 94 54 96 C 30 98 9 81 8 61 C 7 44 18 32 32 34 C 46 36 52 51 63 43 C 75 34 62 20 50 19 C 37 18 41 5 55 5 Z',{padding:.23,resolution:1024}):null
    const nodes=parents.flatMap((index,i)=>organic&&i===0?[index]:[core.layout[index].children[0],index])
    const lenses=nodes.map(index=>createOrbPass(null,{interactive:false,dispersion,shape:index===parents[0]?seed:null}))
    const pose=new Float64Array(3),warp=new Float64Array(4)
    return {
        passes:lenses.map(lens=>lens.pass),
        update(width,height,elapsed){
            const sample=core.sample(elapsed),root=sample.frame[enclosure]
            const scale=Math.min(width,height)*contentRadius/root[2]
            const [a,b,c,d]=sample.warps[enclosure],det=a*d-b*c
            for(let i=0;i<nodes.length;i++){
                const index=nodes[i],frame=sample.frame[index]
                const x=frame[0]-root[0],y=frame[1]-root[1],[e,f,g,h]=sample.warps[index]
                pose[0]=width/2+(d*x-b*y)/det*scale
                pose[1]=height/2+(a*y-c*x)/det*scale
                pose[2]=frame[2]*scale
                warp.set([(d*e-b*g)/det,(d*f-b*h)/det,(a*g-c*e)/det,(a*h-c*f)/det])
                lenses[i].updatePose(width,height,pose,warp,sample.time+core.layout[index].phase)
            }
        },
        dispose(){for(const lens of lenses)lens.dispose();core.destroy();seed?.destroy()},
    }
}

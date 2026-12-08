import init,{NestedOrbScene} from '../../../crates/glass-core/bindings/orb-scene/nested_scene.js'
import {NestedOrbRow as Row} from '../layouts.js'

let ready
export const loadNested = module_or_path => ready??=init(module_or_path===undefined?undefined:{module_or_path}).catch(error=>{ready=null;throw error})
export async function createNestedCore({seed=7341,speed=.6}={}) {
    const {memory}=await loadNested()
    const scene=new NestedOrbScene(seed,speed)
    let buffer,rows,frame,cores,warps,layout,optics
    function refresh() {
        if(buffer===memory.buffer)return
        buffer=memory.buffer
        const values=new Float64Array(buffer,scene.frame_ptr(),scene.frame_len())
        rows=Array.from({length:values.length/Row.size},(_,i)=>values.subarray(i*Row.size,(i+1)*Row.size))
        frame=rows.map(row=>row.subarray(Row.x,Row.radius+1))
        cores=rows.map(row=>row.subarray(Row.inkX,Row.inkRadius+1))
        warps=rows.map(row=>row.subarray(Row.a,Row.d+1))
        if(!layout){
            layout=rows.map((row,index)=>({children:[],phase:row[Row.phase],core:row[Row.inkRadius]>0?index:null}))
            for(let i=0;i<rows.length;i++){const parent=rows[i][Row.parent];if(parent>=0)layout[parent].children.push(i)}
            optics=rows.map(row=>({refraction:row[Row.refraction],dispersion:row[Row.dispersion]}))
        }
    }
    refresh()
    return {
        width:scene.width(),height:scene.height(),layout,optics,
        sample(elapsed=0){scene.advance(elapsed);refresh();return {frame,cores,warps,time:scene.paint_time()}},
        setSpeed(value){scene.set_speed(value)},
        destroy(){scene.free()},
    }
}

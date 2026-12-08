use rapier2d::na::Vector2;
use super::{deformation::Deformation,physics::World,preset::{self,Node,STEP},NestedOrbRow};

/// A bounded, fixed-step nested scene. Hosts supply elapsed active time, never a wall clock.
pub struct NestedOrbScene {
    nodes:Vec<Node>,world:World,deformation:Deformation,positions:Vec<Vector2<f64>>,
    current:Vec<NestedOrbRow>,previous:Vec<NestedOrbRow>,frame:Vec<NestedOrbRow>,
    time:f64,accumulator:f64,speed:f64,
}

impl NestedOrbScene {
    pub fn new(seed:u32,speed:f64)->Self {
        let nodes=preset::nodes();let rows=preset::rows(&nodes);let count=nodes.len();
        let mut scene=Self {
            world:World::new(&nodes,seed),deformation:Deformation::new(count,seed),positions:vec![Vector2::zeros();count],nodes,
            current:rows.clone(),previous:rows.clone(),frame:rows,time:0.0,accumulator:0.0,speed:0.0,
        };
        scene.set_speed(speed);scene.sample();scene.previous.copy_from_slice(&scene.current);scene.frame.copy_from_slice(&scene.current);scene
    }
    pub fn width(&self)->f64 {preset::WIDTH}
    pub fn height(&self)->f64 {preset::HEIGHT}
    pub fn time(&self)->f64 {self.time+self.accumulator}
    pub fn paint_time(&self)->f64 {515.68+self.time()}
    pub fn frame(&self)->&[NestedOrbRow] {&self.frame}
    pub fn set_speed(&mut self,speed:f64) {if speed.is_finite(){self.speed=speed.clamp(0.0,2.0);}}
    fn sample(&mut self) {
        self.world.positions(&self.nodes,self.time,&mut self.positions);
        self.deformation.sample(&self.nodes,&self.positions,self.time,&mut self.current);
    }
    pub fn advance(&mut self,elapsed:f64) {
        if !elapsed.is_finite()||elapsed<=0.0{return;}
        // A stalled host resumes from the current state, without an unbounded catch-up spiral.
        self.accumulator+=(elapsed.min(1.0/15.0)*self.speed).min(STEP*16.0);
        while self.accumulator+1e-12>=STEP {
            self.previous.copy_from_slice(&self.current);self.time+=STEP;self.world.step(self.time);self.sample();self.accumulator=(self.accumulator-STEP).max(0.0);
        }
        let mix=self.accumulator/STEP;
        for ((out,a),b) in self.frame.iter_mut().zip(&self.previous).zip(&self.current) {
            *out=*b;
            for (value,(a,b)) in bytemuck::cast_slice_mut::<NestedOrbRow,f64>(std::slice::from_mut(out))[2..12].iter_mut().zip(bytemuck::cast_slice::<NestedOrbRow,f64>(std::slice::from_ref(a))[2..12].iter().zip(&bytemuck::cast_slice::<NestedOrbRow,f64>(std::slice::from_ref(b))[2..12])) {*value=a+(b-a)*mix;}
            let area=(out.a*out.d-out.b*out.c).sqrt();out.a/=area;out.b/=area;out.c/=area;out.d/=area;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::NestedOrbScene;

    #[test]
    fn nested_motion_stays_bounded_across_display_rates_and_pauses() {
        let mut slow=NestedOrbScene::new(7341,0.6);let mut fast=NestedOrbScene::new(7341,0.6);
        for _ in 0..300 {
            slow.advance(1.0/60.0);fast.advance(1.0/120.0);fast.advance(1.0/120.0);
            for (a,b) in slow.frame().iter().zip(fast.frame()) {
                for (a,b) in bytemuck::cast_slice::<_,f64>(std::slice::from_ref(a)).iter().zip(bytemuck::cast_slice::<_,f64>(std::slice::from_ref(b))) {assert!((a-b).abs()<1e-8);}
                assert!((a.a*a.d-a.b*a.c-1.0).abs()<1e-8);
                if a.parent<0.0 {continue;}
                let parent=slow.frame()[a.parent as usize];let det=parent.a*parent.d-parent.b*parent.c;
                for i in 0..32 {
                    let angle=i as f64*std::f64::consts::TAU/32.0;let (s,c)=angle.sin_cos();
                    let x=a.x-parent.x+a.radius*(a.a*c+a.b*s);let y=a.y-parent.y+a.radius*(a.c*c+a.d*s);
                    let distance=((parent.d*x-parent.b*y)/det).hypot((-parent.c*x+parent.a*y)/det);
                    assert!(distance<parent.radius,"a lens escaped its parent: {distance} >= {}",parent.radius);
                }
            }
        }
        let before=slow.frame().to_vec();let time=slow.time();
        for elapsed in [f64::NAN,f64::INFINITY,-1.0,0.0] {slow.advance(elapsed);}
        assert_eq!(slow.frame(),before);assert_eq!(slow.time(),time);
        slow.set_speed(0.0);slow.advance(1.0/60.0);assert_eq!(slow.frame(),before);
        slow.set_speed(0.6);slow.advance(3600.0);assert!(slow.time()-time<0.1);
        assert!(bytemuck::cast_slice::<_,f64>(slow.frame()).iter().all(|v|v.is_finite()));
    }
}

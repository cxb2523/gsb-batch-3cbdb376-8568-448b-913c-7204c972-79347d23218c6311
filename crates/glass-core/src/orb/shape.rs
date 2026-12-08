use super::{CANVAS, PAINT_EXTENT, RADIUS};
use crate::{geom::spring, solid::Slot, ui::ease::EASE_IN_OUT};

const SMOOTHNESS: f64 = 2000.0;
const IDLE_STIFFNESS: f64 = 4.38649;
const IDLE_DAMPING: f64 = 0.837758;

pub(super) fn frame(now: f64, size: f64, reduced: bool) -> [Slot; 7] {
    let time = if reduced || !now.is_finite() { 0.0 } else { now.max(0.0) };
    let mut scale = 1.0;
    if !reduced {
        for start in [0.0, 3.0, 6.0, 9.0] {
            if time < start { continue; }
            let t = (time-start).rem_euclid(12.0);
            let damping = IDLE_DAMPING/(2.0*IDLE_STIFFNESS.sqrt());
            scale += spring(0.0, 0.0, -0.03, IDLE_STIFFNESS, damping, t).0;
            if t >= 1.5 {
                scale += spring(0.0, 0.0, 0.03, IDLE_STIFFNESS, damping, t-1.5).0;
            }
        }
    }
    let slot = |a: f64,b: f64,c: f64,d: f64| Slot::new(a as f32,b as f32,c as f32,d as f32);
    let mut out = [slot(size.max(1.0),CANVAS,RADIUS*scale,PAINT_EXTENT),
        slot(1.0,0.0,0.0,1.0),slot(0.0,0.0,SMOOTHNESS*scale,time-std::f64::consts::FRAC_PI_4),
        Slot::default(), Slot::default(), Slot::default(), Slot::default()];
    for (i,(x,y)) in [(1.0,1.0),(-1.0,-1.0),(1.0,-1.0),(-1.0,1.0)].into_iter().enumerate() {
        let start = i as f64+1.0;
        let amount = if time < start { 0.0 } else {
            let phase = (time-start).rem_euclid(5.0)/2.5;
            40.0*EASE_IN_OUT.at(if phase <= 1.0 { phase } else { 2.0-phase })
        };
        out[i+3] = slot(x*amount*scale,y*amount*scale,RADIUS*scale,0.0);
    }
    out
}

pub(super) fn contains(u: &[Slot], p: (f64,f64)) -> bool {
    let circle = |x: f64,y: f64,r: f64| {
        let (x,y) = (p.0-x,p.1-y);
        let length = x.hypot(y);
        [length-r,x/length.max(0.0001),y/length.max(0.0001)]
    };
    let mut field = circle(0.0,0.0,f64::from(u[0].z));
    for c in &u[3..] {
        let next = circle(f64::from(c.x),f64::from(c.y),f64::from(c.z));
        let k = f64::from(u[2].z)*(0.5-0.5*(field[1]*next[1]+field[2]*next[2])).clamp(0.0,1.0);
        if k < 0.0001 {
            if next[0] < field[0] { field = next; }
        } else {
            let h = (0.5+0.5*(field[0]-next[0])/k).clamp(0.0,1.0);
            for i in 0..3 { field[i] += (next[i]-field[i])*h; }
            field[0] -= k*h*(1.0-h);
        }
    }
    field[0] <= 0.0
}

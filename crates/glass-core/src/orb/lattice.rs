//! Static cells for an instanced Menger lattice. Hosts upload this once per density change.
use crate::solid::Slot;

pub struct Lattice {
    pub cells: Vec<Slot>,
}

impl Lattice {
    pub fn new(level: u32) -> Self {
        let level=level.clamp(1,4);
        let side=3u32.pow(level);
        let mut cells=Vec::with_capacity(20usize.pow(level));
        for z in 0..side {
            for y in 0..side { for x in 0..side {
                let (mut a,mut b,mut c)=(x,y,z);
                let mut filled=true;
                for _ in 0..level {
                    if u32::from(a%3==1)+u32::from(b%3==1)+u32::from(c%3==1)>=2 { filled=false;break; }
                    a/=3;b/=3;c/=3;
                }
                if filled {
                    let n=side as f32;
                    cells.push(Slot::new((x as f32+0.5)/n-0.5,(y as f32+0.5)/n-0.5,(z as f32+0.5)/n-0.5,1.0/n));
                }
            }}
        }
        Self {cells}
    }
}

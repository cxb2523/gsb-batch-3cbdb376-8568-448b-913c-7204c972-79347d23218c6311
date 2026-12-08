use fastnoise_lite::{FastNoiseLite,NoiseType};
use rapier2d::na::{Matrix2,Vector2};
use crate::geom::Spring;
use super::{NestedOrbRow,preset::{Node,STEP}};

type State=(f64,f64);
struct Motion {strain:State,twist:State,axis:State,ink:[State;2],next:f64,hold:f64,episode:usize}

pub(super) struct Deformation {
    motion:Vec<Motion>,noise:FastNoiseLite,responses:[Spring;5],axis_response:Spring,ink_response:Spring,
    matrices:Vec<Matrix2<f64>>,centers:Vec<Vector2<f64>>,started:bool,
}

impl Deformation {
    pub fn new(count:usize,seed:u32)->Self {
        let mut noise=FastNoiseLite::with_seed(seed.wrapping_add(4382) as i32);
        noise.set_noise_type(Some(NoiseType::OpenSimplex2));noise.set_frequency(Some(1.0));
        let motion=(0..count).map(|i|Motion{strain:(0.0,0.0),twist:(0.0,0.0),axis:(i as f64*1.31,0.0),ink:[(0.0,0.0);2],next:0.55+(i%7) as f64*0.41,hold:0.0,episode:0}).collect();
        Self {motion,noise,responses:std::array::from_fn(|i|Spring::new(48.0+i as f64*5.0,0.56,STEP)),axis_response:Spring::new(12.0,0.9,STEP),ink_response:Spring::new(80.0,0.72,STEP),matrices:vec![Matrix2::identity();count],centers:vec![Vector2::zeros();count],started:false}
    }

    pub fn sample(&mut self,nodes:&[Node],positions:&[Vector2<f64>],time:f64,rows:&mut [NestedOrbRow]) {
        for (i,node) in nodes.iter().enumerate() {
            let seed=i as f32*17.31;
            let n=|t:f64,offset:f32|f64::from(self.noise.get_noise_2d(t as f32,seed+offset));
            let state=&mut self.motion[i];
            if state.hold==0.0 {state.hold=0.85+0.55*(n(0.0,107.0)+1.0);}
            if time>=state.next+state.hold {
                state.next+=state.hold+1.6+1.1*(n(state.episode as f64*13.7,157.0)+1.0);
                state.episode+=1;state.hold=0.85+0.55*(n(state.episode as f64*9.1,107.0)+1.0);
            }
            let pulse=if time>=state.next {((time-state.next)/state.hold*std::f64::consts::FRAC_PI_2).sin()}else{0.0};
            let amplitude=match i {0=>0.12,1=>0.012,2=>0.02,_=>0.095};
            let response=self.responses[i%self.responses.len()];
            state.strain=response.sample(state.strain.0,state.strain.1,amplitude*(pulse*(0.75+0.25*n(time*0.31,23.0))+0.10*n(time*0.5,61.0)));
            let direction=if (i+state.episode)%2==0 {1.0}else{-1.0};
            state.twist=response.sample(state.twist.0,state.twist.1,n(time*0.25,81.0)*0.55+pulse*direction*if i==0 {0.18}else{0.42});
            state.axis=self.axis_response.sample(state.axis.0,state.axis.1,i as f64*1.31+state.episode as f64*1.37+n(time*0.17,41.0)*0.4);
            let (s,c)=state.axis.0.sin_cos();let rotation=Matrix2::new(c,-s,s,c);let stretch=state.strain.0.exp();
            let (s,c)=state.twist.0.sin_cos();
            let local=Matrix2::new(c,-s,s,c)*rotation*Matrix2::new(stretch,0.0,0.0,1.0/stretch)*rotation.transpose();
            let center=if let Some(parent)=node.parent {
                self.matrices[i]=self.matrices[parent]*local;
                self.centers[parent]+self.matrices[parent]*(positions[i]-positions[parent])
            }else{self.matrices[i]=local;positions[i]};
            self.centers[i]=center;
            let row=&mut rows[i];row.x=center.x;row.y=center.y;
            let matrix=self.matrices[i];row.a=matrix[(0,0)];row.b=matrix[(0,1)];row.c=matrix[(1,0)];row.d=matrix[(1,1)];
            if i>=3 {
                if !self.started {state.ink=[(positions[i].x,0.0),(positions[i].y,0.0)];}
                for axis in 0..2 {state.ink[axis]=self.ink_response.sample(state.ink[axis].0,state.ink[axis].1,positions[i][axis]);}
                let mut offset=Vector2::new(state.ink[0].0-positions[i].x,state.ink[1].0-positions[i].y);
                let length=offset.norm();let limit=node.radius*0.1;
                if length>limit {offset*=limit/length;for axis in 0..2 {state.ink[axis].0=positions[i][axis]+offset[axis];}}
                let ink=center+matrix*offset;row.ink_x=ink.x;row.ink_y=ink.y;row.ink_radius=node.radius*if node.children.is_empty(){0.66}else{0.48};
            }
        }
        self.started=true;
    }
}

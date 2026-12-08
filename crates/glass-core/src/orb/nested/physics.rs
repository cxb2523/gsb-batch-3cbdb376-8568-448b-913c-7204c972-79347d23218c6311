use fastnoise_lite::{FastNoiseLite,FractalType,NoiseType};
use rapier2d::prelude::*;
use super::preset::{self,Node,STEP};

struct Group {parent:usize,origin:Vector<f32>,bodies:Vec<(usize,RigidBodyHandle)>,obstacle:Option<RigidBodyHandle>}

pub(super) struct World {
    bodies:RigidBodySet,colliders:ColliderSet,pipeline:PhysicsPipeline,params:IntegrationParameters,
    islands:IslandManager,broad:DefaultBroadPhase,narrow:NarrowPhase,joints:ImpulseJointSet,
    multibody:MultibodyJointSet,ccd:CCDSolver,groups:Vec<Group>,noise:FastNoiseLite,
}

impl World {
    pub fn new(nodes:&[Node],seed:u32)->Self {
        let mut world=Self {
            bodies:RigidBodySet::new(),colliders:ColliderSet::new(),pipeline:PhysicsPipeline::new(),
            params:IntegrationParameters{dt:STEP as f32,..Default::default()},islands:IslandManager::new(),
            broad:DefaultBroadPhase::new(),narrow:NarrowPhase::new(),joints:ImpulseJointSet::new(),
            multibody:MultibodyJointSet::new(),ccd:CCDSolver::new(),groups:Vec::new(),noise:FastNoiseLite::with_seed(seed as i32),
        };
        world.noise.set_noise_type(Some(NoiseType::OpenSimplex2));world.noise.set_fractal_type(Some(FractalType::FBm));world.noise.set_frequency(Some(1.0));
        for (parent,node) in nodes.iter().enumerate().filter(|(_,node)|!node.children.is_empty()) {
            let origin=vector![world.groups.len() as f32*1024.0,0.0];
            let annulus=parent<2;
            let outer=if annulus {node.radius as f32*0.98-0.8}else{219.5};
            let points=(0..=128).map(|i|{let a=i as f32*std::f32::consts::TAU/128.0;point![outer*a.cos(),outer*a.sin()]}).collect();
            world.colliders.insert(ColliderBuilder::polyline(points,None).translation(origin).restitution(0.8).friction(0.0));
            let obstacle=annulus.then(||{
                let centers=preset::enclosures(0.0);let offset=(centers[parent+1]-centers[parent]).cast::<f32>();
                let body=world.bodies.insert(RigidBodyBuilder::kinematic_position_based().translation(origin+offset));
                world.colliders.insert_with_parent(ColliderBuilder::ball(preset::INNER_RADII[parent+1] as f32*1.02).restitution(0.8).friction(0.0),body,&mut world.bodies);body
            });
            let mut group=Group {parent,origin,bodies:Vec::new(),obstacle};
            for (i,&index) in node.children.iter().filter(|&&i|i>=3).enumerate() {
                let (position,velocity,radius)=if annulus {
                    let a=0.7+parent as f32*1.9+i as f32*std::f32::consts::FRAC_PI_2;
                    let radius=(outer+preset::INNER_RADII[parent+1] as f32*1.02)*0.5;
                    let speed=[8.0,-16.0,13.0,-6.0][i];
                    (vector![radius*a.cos(),radius*a.sin()],vector![-a.sin()*speed,a.cos()*speed],22.0)
                }else{
                    let (x,y,r,vx,vy)=[(-96.0,-62.0,75.0,30.0,48.0),(96.0,-48.0,64.0,-43.0,22.0),(0.0,98.0,60.0,35.0,-40.0)][i];
                    (vector![x,y],vector![vx,vy],r)
                };
                let body=world.bodies.insert(RigidBodyBuilder::dynamic().translation(origin+position).linvel(velocity).linear_damping(if annulus {0.45}else{0.12}).lock_rotations().ccd_enabled(true));
                world.colliders.insert_with_parent(ColliderBuilder::ball(radius).restitution(0.8).friction(0.0),body,&mut world.bodies);
                group.bodies.push((index,body));
            }
            world.groups.push(group);
        }
        world
    }

    pub fn step(&mut self,time:f64) {
        let centers=preset::enclosures(time);
        for group in &self.groups {
            if let Some(obstacle)=group.obstacle {
                self.bodies[obstacle].set_next_kinematic_translation(group.origin+(centers[group.parent+1]-centers[group.parent]).cast::<f32>());
            }
            for &(index,handle) in &group.bodies {
                let body=&mut self.bodies[handle];let p=*body.translation()-group.origin;
                let seed=index as f32*13.7;
                let flow=vector![self.noise.get_noise_2d(time as f32*0.25,seed),self.noise.get_noise_2d(time as f32*0.25+21.0,seed)];
                let force=if group.obstacle.is_some(){
                    let gust=self.noise.get_noise_2d(time as f32*0.46+72.0,seed+29.0);
                    flow*19.0+vector![-p.y,p.x]/p.norm().max(1.0)*gust*32.0
                }else{flow*70.0};
                body.reset_forces(false);body.add_force(force*body.mass(),true);
            }
        }
        self.pipeline.step(&vector![0.0,0.0],&self.params,&mut self.islands,&mut self.broad,&mut self.narrow,&mut self.bodies,&mut self.colliders,&mut self.joints,&mut self.multibody,&mut self.ccd,&(),&());
    }

    pub fn positions(&self,nodes:&[Node],time:f64,positions:&mut [rapier2d::na::Vector2<f64>]) {
        positions[..3].copy_from_slice(&preset::enclosures(time));
        for group in &self.groups {
            let scale=if group.obstacle.is_some(){1.0}else{nodes[group.parent].radius/preset::RADIUS};
            for &(index,handle) in &group.bodies {
                let relative=(*self.bodies[handle].translation()-group.origin).cast::<f64>()*scale;
                positions[index]=positions[group.parent]+relative;
            }
        }
    }
}

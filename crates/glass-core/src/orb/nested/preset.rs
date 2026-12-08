use rapier2d::na::Vector2;
use super::NestedOrbRow;

pub(super) const WIDTH: f64 = 732.0;
pub(super) const HEIGHT: f64 = 654.0;
pub(super) const STEP: f64 = 1.0 / 240.0;
pub(super) const RADIUS: f64 = 241.0;
pub(super) const INNER_RADII: [f64; 3] = [RADIUS, 170.0, 106.0];
pub(super) const BABIES: [f64; 3] = [67.0, 57.0, 53.0];

pub(super) struct Node {
    pub parent: Option<usize>,
    pub children: Vec<usize>,
    pub phase: f64,
    pub radius: f64,
}

pub(super) fn nodes() -> Vec<Node> {
    let mut nodes: Vec<_> = INNER_RADII.iter().enumerate().map(|(i,&radius)| Node {
        parent: i.checked_sub(1), children: if i<2 {vec![i+1]} else {Vec::new()},
        phase: i as f64*1.73, radius,
    }).collect();
    for parent in 0..3 {
        for i in 0..if parent==2 {3}else{4} {
            let index=nodes.len();nodes[parent].children.push(index);
            let radius=if parent==2 {BABIES[i]*nodes[parent].radius/RADIUS}else{19.5};
            nodes.push(Node {parent:Some(parent),children:Vec::new(),phase:index as f64*1.7,radius});
        }
    }
    let parents=3..nodes.len();
    for parent in parents {
        for radius in BABIES {
            let index=nodes.len();nodes[parent].children.push(index);
            nodes.push(Node {parent:Some(parent),children:Vec::new(),phase:index as f64*1.7,radius:radius*nodes[parent].radius/RADIUS});
        }
    }
    nodes
}

pub(super) fn enclosures(time:f64)->[Vector2<f64>;3] {
    let outer=Vector2::new(WIDTH/2.0+9.0*(time*0.37).sin(),HEIGHT/2.0+7.0*(time*0.29+1.0).sin());
    let middle=outer+Vector2::new(4.0*(time*0.37+0.8).sin(),3.0*(time*0.29+2.1).sin());
    [outer,middle,middle+Vector2::new(3.0*(time*0.43+3.1).sin(),4.0*(time*0.31+0.2).sin())]
}

pub(super) fn rows(nodes:&[Node])->Vec<NestedOrbRow> {
    let default=crate::orb::appearance(false,f64::NAN,f64::NAN,f64::NAN,f64::NAN);
    nodes.iter().enumerate().map(|(i,node)|NestedOrbRow {
        parent:node.parent.map_or(-1.0,|p|p as f64),phase:node.phase,radius:node.radius,
        a:1.0,d:1.0,refraction:[250.0,230.0,210.0].get(i).copied().unwrap_or(f64::from(default[0].w)),
        dispersion:f64::from(default[1].x),..Default::default()
    }).collect()
}

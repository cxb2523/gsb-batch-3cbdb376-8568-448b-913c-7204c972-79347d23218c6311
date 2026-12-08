use super::{shape, CANVAS, PAINT_EXTENT};
use crate::{geom::Spring, solid::Slot};

// Measured from the reference's 0.8 s, bounce 0.4 spring: mass 1, damping coefficient 9.42478.
const STIFFNESS: f64 = 61.68502750680849;
const DAMPING: f64 = 0.6;
const REST: [f64; 5] = [0.0, 0.0, 1.0, 0.0, 1.0];

/// A lens held by a pointer, or returning from its last release. Sampling uses absolute time,
/// so pauses and different refresh rates don't change its trajectory.
#[derive(Clone, Debug)]
pub struct Orb {
    pub shape: Option<std::sync::Arc<super::DistanceField>>,
    pose: [f64; 5],
    velocity: [f64; 5],
    grabbed: [f64; 5],
    released: f64,
    held: bool,
    translation: super::translation::Translation,
}

impl Default for Orb {
    fn default() -> Self {
        Self { shape: None, pose: REST, velocity: [0.0; 5], grabbed: REST, released: 0.0, held: false, translation: Default::default() }
    }
}

fn finite(v: f64) -> f64 { if v.is_finite() { v } else { 0.0 } }

fn rubber(v: f64, extent: f64) -> f64 {
    let v = finite(v);
    v.signum() * extent * (1.0 - 1.0 / (1.0 + v.abs() / extent * 0.55))
}

impl Orb {
    pub fn move_by(&mut self, now: f64, x: f64, y: f64) { self.translation.move_by(now, x, y); }

    pub fn position(&self, now: f64, reduced: bool) -> [f64; 2] { self.translation.position(now, reduced) }

    fn at(&self, now: f64) -> [f64; 5] {
        if self.held { return self.pose; }
        let dt = (finite(now) - self.released).max(0.0);
        let spring = Spring::new(STIFFNESS, DAMPING, dt);
        std::array::from_fn(|i| spring.sample(self.pose[i], self.velocity[i], REST[i]).0)
    }

    pub fn hit(&self, now: f64, x: f64, y: f64, size: f64, reduced: bool) -> bool {
        if !x.is_finite() || !y.is_finite() || !size.is_finite() || size <= 0.0 { return false; }
        let u = self.frame(now,size,reduced);
        let x = x*CANVAS/size-CANVAS*0.5-f64::from(u[2].x);
        let y = y*CANVAS/size-CANVAS*0.5-f64::from(u[2].y);
        let p = (f64::from(u[1].x)*x+f64::from(u[1].y)*y, f64::from(u[1].z)*x+f64::from(u[1].w)*y);
        if let Some(field) = &self.shape {
            let scale = f64::from(u[3].w);
            field.contains(p.0/scale,p.1/scale)
        } else { shape::contains(&u, p) }
    }

    pub fn grab(&mut self, now: f64) {
        self.pose = self.at(now);
        self.grabbed = self.pose;
        self.velocity = [0.0; 5];
        self.held = true;
    }

    /// Total displacement since grab, in host points, across a square host canvas.
    pub fn pull(&mut self, x: f64, y: f64, size: f64) {
        if !self.held { return; }
        let scale = finite(size).max(1.0) / CANVAS;
        let (x, y) = (rubber(x, 100.0) / scale, rubber(y, 100.0) / scale);
        let length = x.hypot(y);
        let (a, b) = if length > 0.0 { (x / length, y / length) } else { (1.0, 0.0) };
        let stretch = (length * 0.0008).min(0.65);
        let along = 1.0 + 1.5*stretch;
        self.pose = [self.grabbed[0] + along*0.7*x, self.grabbed[1] + along*0.7*y,
            self.grabbed[2] + stretch*(2.0*a*a - 0.5),
            self.grabbed[3] + stretch*2.0*a*b,
            self.grabbed[4] + stretch*(2.0*b*b - 0.5)];
        // Repeatedly catching a stretched lens must not accumulate a singular transform.
        let mean = (self.pose[2]+self.pose[4])*0.5;
        let skew = (self.pose[2]-self.pose[4])*0.5;
        let spread = skew.hypot(self.pose[3]);
        let (low,high) = ((mean-spread).clamp(0.5,2.0),(mean+spread).clamp(0.5,2.0));
        let gain = if spread>0.0 { (high-low)/(2.0*spread) } else { 0.0 };
        self.pose[2] = (low+high)*0.5+skew*gain;
        self.pose[3] *= gain;
        self.pose[4] = (low+high)*0.5-skew*gain;
    }

    pub fn release(&mut self, now: f64, vx: f64, vy: f64, size: f64) {
        if !self.held { return; }
        let scale = finite(size).max(1.0) / CANVAS;
        let stretch = (self.pose[2]+self.pose[4])*0.5+((self.pose[2]-self.pose[4])*0.5).hypot(self.pose[3]);
        self.velocity = [rubber(vx, 500.0)*stretch/scale, rubber(vy, 500.0)*stretch/scale, 0.0, 0.0, 0.0];
        self.released = finite(now);
        self.held = false;
    }

    /// Uniform slots read unchanged by both glass shaders. Geometry lives in the reference
    /// canvas; rendering at a different size changes only the first slot.
    pub fn frame(&self, now: f64, size: f64, reduced: bool) -> [Slot; 7] {
        let p = if reduced && !self.held { REST } else { self.at(now) };
        let det = (p[2]*p[4] - p[3]*p[3]).max(0.1);
        let mut out = shape::frame(now, size, reduced);
        if self.shape.is_some() { out[3].w = out[0].z / super::RADIUS as f32; }
        // Paint must follow the spring even when a small control is pulled by many host points.
        let stretch = (p[2].abs()+p[3].abs()).max(p[3].abs()+p[4].abs()).max(1.0);
        out[0].w = (PAINT_EXTENT*stretch+2.0*p[0].abs().max(p[1].abs())) as f32;
        out[1] = Slot::new((p[4]/det) as f32, (-p[3]/det) as f32, (-p[3]/det) as f32, (p[2]/det) as f32);
        out[2].x = p[0] as f32;
        out[2].y = p[1] as f32;
        out
    }
}

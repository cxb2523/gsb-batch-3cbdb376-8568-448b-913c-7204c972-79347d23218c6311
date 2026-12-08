//! The native lens: the same motion and scene the narrow web surface exposes.
use std::sync::Mutex;
use crate::Bytes;

#[derive(uniffi::Object)]
pub struct GlassOrb(Mutex<goo_core::orb::Orb>);

#[uniffi::export]
impl GlassOrb {
    #[uniffi::constructor]
    pub fn new() -> Self { Self(Mutex::new(goo_core::orb::Orb::default())) }
    pub fn hit(&self, now: f64, x: f64, y: f64, size: f64, reduced: bool) -> bool { self.0.lock().expect("orb lock").hit(now,x,y,size,reduced) }
    pub fn grab(&self, now: f64) { self.0.lock().expect("orb lock").grab(now); }
    pub fn move_by(&self, now: f64, x: f64, y: f64) { self.0.lock().expect("orb lock").move_by(now,x,y); }
    pub fn position(&self, now: f64, reduced: bool) -> Vec<f64> { self.0.lock().expect("orb lock").position(now,reduced).to_vec() }
    pub fn pull(&self, x: f64, y: f64, size: f64) { self.0.lock().expect("orb lock").pull(x,y,size); }
    pub fn release(&self, now: f64, vx: f64, vy: f64, size: f64) { self.0.lock().expect("orb lock").release(now,vx,vy,size); }
    pub fn frame(&self, now: f64, size: f64, reduced: bool) -> Bytes {
        Bytes::of(&self.0.lock().expect("orb lock").frame(now,size,reduced))
    }
}

/// Painted body and face paths, in the core's lens canvas.
#[derive(uniffi::Record)]
pub struct OrbScene {
    pub pieces: Bytes,
    pub ink: Vec<f32>,
    pub eyes: Bytes,
    pub strokes: Bytes,
}

#[uniffi::export]
pub fn orb_scene(creature: String, now: f64, look_x: f64, look_y: f64, reduced: bool) -> OrbScene {
    let scene = goo_core::orb::content(&creature,now,look_x,look_y,reduced);
    OrbScene { ink: scene.ink.to_vec(), pieces:Bytes::of(&scene.pieces), eyes:Bytes::of(&scene.eyes), strokes:Bytes::of(&scene.strokes) }
}

#[uniffi::export]
pub fn orb_canvas() -> f64 { goo_core::orb::CANVAS }

#[uniffi::export]
pub fn orb_appearance(dark: bool, refraction: f64, dispersion: f64, shadow: f64, highlights: f64) -> Bytes {
    Bytes::of(&goo_core::orb::appearance(dark,refraction,dispersion,shadow,highlights))
}

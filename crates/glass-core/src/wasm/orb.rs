//! Narrow web surface: lens geometry and optics, without the playground's other exports.
use wasm_bindgen::prelude::wasm_bindgen;

#[wasm_bindgen]
pub struct Orb {
    body: crate::orb::Orb,
    geometry: [crate::solid::Slot; 7],
    translation: [f64; 2],
}

#[wasm_bindgen]
impl Orb {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self { Self { body: crate::orb::Orb::default(), geometry: [crate::solid::Slot::default(); 7], translation: [0.0; 2] } }
    pub fn set_shape(&mut self, shape: &GlassShape) { self.body.shape = Some(shape.field.clone()); }
    pub fn clear_shape(&mut self) { self.body.shape = None; }
    pub fn hit(&self, now: f64, x: f64, y: f64, size: f64, reduced: bool) -> bool { self.body.hit(now,x,y,size,reduced) }
    pub fn grab(&mut self, now: f64) { self.body.grab(now); }
    pub fn move_by(&mut self, now: f64, x: f64, y: f64) { self.body.move_by(now,x,y); }
    pub fn write_position(&mut self, now: f64, reduced: bool) { self.translation = self.body.position(now,reduced); }
    pub fn position_ptr(&self) -> usize { self.translation.as_ptr() as usize }
    pub fn pull(&mut self, x: f64, y: f64, size: f64) { self.body.pull(x,y,size); }
    pub fn release(&mut self, now: f64, vx: f64, vy: f64, size: f64) { self.body.release(now,vx,vy,size); }
    pub fn write_frame(&mut self, now: f64, size: f64, reduced: bool) { self.geometry = self.body.frame(now,size,reduced); }
    pub fn frame_ptr(&self) -> usize { self.geometry.as_ptr() as usize }
    pub fn frame_len(&self) -> usize { std::mem::size_of_val(&self.geometry) / std::mem::size_of::<f32>() }
}

#[wasm_bindgen]
pub fn orb_canvas() -> f64 { crate::orb::CANVAS }

#[wasm_bindgen]
pub struct GlassLattice { field: crate::orb::lattice::Lattice }
#[wasm_bindgen]
impl GlassLattice {
    #[wasm_bindgen(constructor)]
    pub fn new(level:u32)->Self { Self {field:crate::orb::lattice::Lattice::new(level)} }
    pub fn cells(&self)->Vec<f32> { bytemuck::cast_slice(&self.field.cells).to_vec() }
}

#[wasm_bindgen]
pub fn orb_appearance(dark: bool, refraction: f64, dispersion: f64, shadow: f64, highlights: f64) -> Vec<f32> {
    crate::layout::numbers(crate::orb::appearance(dark,refraction,dispersion,shadow,highlights))
}

#[cfg(feature = "orb-scene")]
#[path = "orb_scene.rs"]
mod scene;

#[wasm_bindgen]
pub struct GlassShape { field: std::sync::Arc<crate::orb::DistanceField> }
#[wasm_bindgen]
impl GlassShape {
    #[wasm_bindgen(constructor)]
    pub fn new(alpha: Vec<u8>, resolution: usize) -> Result<GlassShape, wasm_bindgen::JsError> {
        Ok(Self { field: std::sync::Arc::new(crate::orb::DistanceField::from_alpha(alpha,resolution).map_err(wasm_bindgen::JsError::new)?) })
    }
    pub fn pixels_ptr(&self) -> usize { self.field.pixels.as_ptr() as usize }
    pub fn pixels_len(&self) -> usize { self.field.pixels.len() }
}

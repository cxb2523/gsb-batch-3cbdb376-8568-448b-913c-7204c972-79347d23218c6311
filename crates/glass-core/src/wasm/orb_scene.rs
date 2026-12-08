//! The optional nested-world surface keeps Rapier out of the single-lens module.
use wasm_bindgen::prelude::wasm_bindgen;

#[wasm_bindgen]
pub struct NestedOrbScene(crate::orb::nested::NestedOrbScene);

#[wasm_bindgen]
impl NestedOrbScene {
    #[wasm_bindgen(constructor)]
    pub fn new(seed:u32,speed:f64)->Self {Self(crate::orb::nested::NestedOrbScene::new(seed,speed))}
    pub fn advance(&mut self,elapsed:f64) {self.0.advance(elapsed);}
    pub fn set_speed(&mut self,speed:f64) {self.0.set_speed(speed);}
    pub fn width(&self)->f64 {self.0.width()}
    pub fn height(&self)->f64 {self.0.height()}
    pub fn time(&self)->f64 {self.0.time()}
    pub fn paint_time(&self)->f64 {self.0.paint_time()}
    pub fn frame_ptr(&self)->usize {self.0.frame().as_ptr() as usize}
    pub fn frame_len(&self)->usize {std::mem::size_of_val(self.0.frame())/std::mem::size_of::<f64>()}
}

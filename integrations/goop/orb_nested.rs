//! Native hosts consume the same typed nested-lens rows as the web renderer.
use std::sync::Mutex;
use crate::Bytes;

#[derive(uniffi::Object)]
pub struct NestedGlassScene(Mutex<goo_core::orb::nested::NestedOrbScene>);

#[uniffi::export]
impl NestedGlassScene {
    #[uniffi::constructor]
    pub fn new(seed:u32,speed:f64)->Self {Self(Mutex::new(goo_core::orb::nested::NestedOrbScene::new(seed,speed)))}
    pub fn frame(&self,elapsed:f64)->Bytes {
        let mut scene=self.0.lock().expect("nested lens lock");scene.advance(elapsed);Bytes::of(scene.frame())
    }
    pub fn set_speed(&self,speed:f64) {self.0.lock().expect("nested lens lock").set_speed(speed);}
    pub fn time(&self)->f64 {self.0.lock().expect("nested lens lock").time()}
    pub fn paint_time(&self)->f64 {self.0.lock().expect("nested lens lock").paint_time()}
    pub fn width(&self)->f64 {self.0.lock().expect("nested lens lock").width()}
    pub fn height(&self)->f64 {self.0.lock().expect("nested lens lock").height()}
}

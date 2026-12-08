crate::layout! {
    /// Four numbers a pass reads as one of its slots.
    pub struct Slot {
        pub x: f32,
        pub y: f32,
        pub z: f32,
        pub w: f32,
    }
}

impl Slot {
    pub const fn new(x: f32, y: f32, z: f32, w: f32) -> Self {
        Self { x, y, z, w }
    }
}

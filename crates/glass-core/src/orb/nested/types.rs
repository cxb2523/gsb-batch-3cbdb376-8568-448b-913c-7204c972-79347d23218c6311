crate::layout! {
    /// One nested lens in parent-before-child order. A negative parent is the root; zero ink
    /// radius means clear glass. Matrices map reference lens coordinates into the scene.
    pub struct NestedOrbRow {
        pub parent: f64,
        pub phase: f64,
        pub x: f64,
        pub y: f64,
        pub radius: f64,
        pub ink_x: f64,
        pub ink_y: f64,
        pub ink_radius: f64,
        pub a: f64,
        pub b: f64,
        pub c: f64,
        pub d: f64,
        pub refraction: f64,
        pub dispersion: f64,
    }
}

//! An elastic glass lens. Hosts supply points, velocity and time; this owns the pull, release,
//! idle surface and scene. Its optics are shared by Metal and WebGL in shaders/orb.h.

mod appearance;
mod field;
pub mod lattice;
mod motion;
pub mod nested;
mod shape;
mod translation;

pub use appearance::appearance;
pub use motion::Orb;
pub use field::DistanceField;

pub const CANVAS: f64 = 1086.0;
pub const RADIUS: f64 = 300.0;
pub const PAINT_EXTENT: f64 = 1800.0;

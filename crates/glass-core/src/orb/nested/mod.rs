//! Nested glass scenes. The core owns topology and motion; hosts render the ordered lens tree.
mod types;
pub use types::NestedOrbRow;

#[cfg(feature = "orb-scene")]
mod deformation;
#[cfg(feature = "orb-scene")]
mod physics;
#[cfg(feature = "orb-scene")]
mod preset;
#[cfg(feature = "orb-scene")]
mod scene;
#[cfg(feature = "orb-scene")]
pub use scene::NestedOrbScene;

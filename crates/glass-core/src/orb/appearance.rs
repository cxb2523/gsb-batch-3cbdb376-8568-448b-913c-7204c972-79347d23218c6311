use crate::solid::Slot;

/// Optical controls shared by every host. NaN selects the default; finite inputs are bounded.
pub fn appearance(dark: bool, refraction: f64, dispersion: f64, shadow: f64, highlights: f64) -> Vec<Slot> {
    fn bounded(value: f64, default: f64, max: f64) -> f32 {
        if value.is_finite() { value.clamp(0.0, max) as f32 } else { default as f32 }
    }
    let bend = bounded(refraction, 190.0, 350.0);
    let fringe = bounded(dispersion, 4.0, 12.0);
    let shadow = bounded(shadow, 1.0, 2.0);
    let shine = bounded(highlights, 1.0, 3.0);
    vec![
        if dark { Slot::new(0.0,0.0,0.0,bend) } else { Slot::new(1.0,1.0,1.0,bend) },
        Slot::new(fringe,shadow * if dark { 0.0 } else { 0.12 },if dark { 240.0 } else { 180.0 },if dark { 60.0 } else { 12.5 }),
        Slot::new(shadow * if dark { 0.24 } else { 0.12 },if dark { 0.0 } else { 0.05 },0.08,shine * if dark { 1.0 } else { 0.4 }),
        Slot::new(if dark { 0.018 } else { 0.008 },if dark { 1.0 } else { 0.0 },0.0,super::PAINT_EXTENT as f32),
    ]
}

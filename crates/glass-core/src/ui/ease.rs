/// A CSS cubic-bézier from (0, 0) to (1, 1) through two handles, read at `x`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bezier(pub f64, pub f64, pub f64, pub f64);

impl Bezier {
    /// Its height where it has come `x` of the way across.
    pub fn at(self, x: f64) -> f64 {
        let x = x.clamp(0.0, 1.0);
        if x == 0.0 || x == 1.0 {
            return x;
        }
        let Self(x1, y1, x2, y2) = self;
        let along = |t: f64, a: f64, b: f64| {
            let u = 1.0 - t;
            3.0 * u * u * t * a + 3.0 * u * t * t * b + t * t * t
        };
        let slope = |t: f64, a: f64, b: f64| {
            let u = 1.0 - t;
            3.0 * u * u * a + 6.0 * u * t * (b - a) + 3.0 * t * t * (1.0 - b)
        };
        // Newton first, then halving where the slope runs flat.
        let mut t = x;
        for _ in 0..8 {
            let d = slope(t, x1, x2);
            if d.abs() < 1e-6 {
                break;
            }
            let next = t - (along(t, x1, x2) - x) / d;
            if !(0.0..=1.0).contains(&next) {
                break;
            }
            t = next;
        }
        if (along(t, x1, x2) - x).abs() > 1e-7 {
            let (mut lo, mut hi) = (0.0, 1.0);
            for _ in 0..40 {
                t = (lo + hi) / 2.0;
                if along(t, x1, x2) < x {
                    lo = t;
                } else {
                    hi = t;
                }
            }
        }
        along(t, y1, y2)
    }
}

pub const EASE_IN_OUT: Bezier = Bezier(0.42, 0.0, 0.58, 1.0);

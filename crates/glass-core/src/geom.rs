/// A spring's exact transition over one interval, shared by channels with the same response.
#[derive(Clone, Copy, Debug)]
pub struct Spring { position: [f64; 2], velocity: [f64; 2] }

impl Spring {
    pub fn new(stiffness: f64, damping: f64, dt: f64) -> Self {
        if dt <= 0.0 { return Self { position: [1.0, 0.0], velocity: [0.0, 1.0] }; }
        let omega = stiffness.sqrt();
        let (p, v, w) = if damping < 1.0 {
            let decay = damping * omega;
            let frequency = omega * (1.0 - damping * damping).sqrt();
            let (sin, cos) = (frequency * dt).sin_cos();
            let envelope = (-decay * dt).exp();
            let v = envelope * sin / frequency;
            (envelope * cos + decay * v, v, envelope * cos - decay * v)
        } else if (damping - 1.0).abs() < 1e-9 {
            let envelope = (-omega * dt).exp();
            (envelope * (1.0 + omega * dt), envelope * dt, envelope * (1.0 - omega * dt))
        } else {
            let root = (damping * damping - 1.0).sqrt();
            let a = -omega * (damping - root);
            let b = -omega * (damping + root);
            let (ea, eb) = ((a * dt).exp(), (b * dt).exp());
            ((a * eb - b * ea) / (a - b), (ea - eb) / (a - b), (a * ea - b * eb) / (a - b))
        };
        Self { position: [p, v], velocity: [-stiffness * v, w] }
    }

    pub fn sample(self, position: f64, velocity: f64, target: f64) -> (f64, f64) {
        let x = position - target;
        (target + self.position[0] * x + self.position[1] * velocity,
         self.velocity[0] * x + self.velocity[1] * velocity)
    }
}

/// Exact spring advancement; equal elapsed time has the same result at any refresh rate.
pub fn spring(position: f64, velocity: f64, target: f64, stiffness: f64, damping: f64, dt: f64) -> (f64, f64) {
    if dt <= 0.0 { return (position, velocity); }
    Spring::new(stiffness, damping, dt).sample(position, velocity, target)
}

#[cfg(test)]
mod motion_tests {
    use super::spring;
    #[test]
    fn spring_speed_is_independent_of_frame_rate_and_stalls() {
        for damping in [0.22, 0.52, 0.8, 1.0, 1.4] {
            let expected = spring(0.0, 2.0, 1.0, 260.0, damping, 1.0);
            for hz in [30, 60, 90, 120, 144, 240] {
                let mut state = (0.0, 2.0);
                for _ in 0..hz {
                    state = spring(state.0, state.1, 1.0, 260.0, damping, 1.0 / hz as f64);
                }
                assert!((state.0 - expected.0).abs() < 1e-10);
                assert!((state.1 - expected.1).abs() < 1e-10);
            }
            let a = spring(0.0, 2.0, 1.0, 260.0, damping, 0.15);
            let b = spring(a.0, a.1, 1.0, 260.0, damping, 0.85);
            assert!((b.0 - expected.0).abs() < 1e-10);
        }
    }
}

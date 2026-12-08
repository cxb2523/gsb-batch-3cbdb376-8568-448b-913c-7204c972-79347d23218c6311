use crate::geom::Spring;

/// Pointer targets settle without overshoot; sampling never advances the spring's clock.
#[derive(Clone, Debug, Default)]
pub(super) struct Translation {
    position: [f64; 2],
    velocity: [f64; 2],
    target: [f64; 2],
    changed: f64,
}

impl Translation {
    fn sample(&self, now: f64) -> [(f64, f64); 2] {
        let elapsed = (now - self.changed).max(0.0);
        let spring = Spring::new(2500.0, 1.0, elapsed);
        std::array::from_fn(|i| spring.sample(self.position[i], self.velocity[i], self.target[i]))
    }

    pub fn move_by(&mut self, now: f64, x: f64, y: f64) {
        if !now.is_finite() || !x.is_finite() || !y.is_finite() { return; }
        let sampled = self.sample(now);
        for (i, delta) in [x, y].into_iter().enumerate() {
            self.position[i] = sampled[i].0;
            self.velocity[i] = sampled[i].1;
            self.target[i] += delta;
        }
        self.changed = now;
    }

    pub fn position(&self, now: f64, reduced: bool) -> [f64; 2] {
        if reduced { self.target } else { self.sample(now).map(|value| value.0) }
    }
}

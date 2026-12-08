//! A reusable signed distance/normal field from host-rasterized coverage.
use super::CANVAS;
use sdf_glyph_renderer::BitmapGlyph;

#[derive(Debug)]
pub struct DistanceField {
    pub resolution: usize,
    pub pixels: Vec<f32>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn raster_edges_keep_smooth_normals_and_holes() {
        for n in [64, 128, 512] {
            let radius = n as f64 * 0.32;
            let alpha = (0..n*n).map(|i| {
                let x = (i%n) as f64+0.5-n as f64/2.0;
                let y = (i/n) as f64+0.5-n as f64/2.0;
                ((radius-x.hypot(y)+0.5).clamp(0.0,1.0)*255.0).round() as u8
            }).collect();
            let field = DistanceField::from_alpha(alpha,n).unwrap();
            let mut worst: f64 = 0.0;
            for (i,pixel) in field.pixels.chunks_exact(4).enumerate() {
                assert!(pixel.iter().all(|v| v.is_finite()));
                let x = (i%n) as f64+0.5-n as f64/2.0;
                let y = (i/n) as f64+0.5-n as f64/2.0;
                let r = x.hypot(y);
                if (r-radius).abs() <= 2.0 {
                    let dot = (f64::from(pixel[1])*x+f64::from(pixel[2])*y)/r;
                    worst = worst.max(dot.clamp(-1.0,1.0).acos());
                }
            }
            assert!(worst < 0.1,"{n}px raster normal deviated by {worst} radians");
            assert!(field.contains(0.0,0.0));
            assert!(!field.contains(CANVAS*0.4,0.0));

            let ring = (0..n*n).map(|i| {
                let r = ((i%n) as f64+0.5-n as f64/2.0).hypot((i/n) as f64+0.5-n as f64/2.0);
                if r > radius*0.5 && r < radius { 255 } else { 0 }
            }).collect();
            let field = DistanceField::from_alpha(ring,n).unwrap();
            assert!(!field.contains(0.0,0.0));
            assert!(field.contains(CANVAS*0.24,0.0));
        }
    }
}

impl DistanceField {
    pub fn from_alpha(alpha: Vec<u8>, resolution: usize) -> Result<Self, &'static str> {
        if !(16..=1024).contains(&resolution) || alpha.len() != resolution * resolution {
            return Err("Shape coverage must be a square from 16 to 1024 pixels");
        }
        if !alpha.iter().any(|&a| a > 127) { return Err("Shape coverage is empty"); }
        if (0..resolution).any(|i| alpha[i] != 0 || alpha[(resolution-1)*resolution+i] != 0 || alpha[i*resolution] != 0 || alpha[i*resolution+resolution-1] != 0) {
            return Err("Shape coverage needs a transparent border");
        }
        let distances = BitmapGlyph::new(alpha, resolution, resolution, 0)
            .map_err(|_| "Invalid shape coverage")?.render_sdf(resolution);
        let at = |x: usize, y: usize| distances[y*resolution+x];
        // Refraction magnifies single-texel slope errors. Differentiate over a
        // binomial footprint, preserving the unfiltered distance for coverage/hits.
        let smooth = [1.0, 6.0, 15.0, 20.0, 15.0, 6.0, 1.0];
        let derivative = [-1.0, -4.0, -5.0, 0.0, 5.0, 4.0, 1.0];
        let step = (resolution / 256).max(2) as isize;
        let mut pixels = Vec::with_capacity(resolution*resolution*4);
        for y in 0..resolution { for x in 0..resolution {
            let (mut dx, mut dy) = (0.0, 0.0);
            for j in 0..7 { for i in 0..7 {
                let sx = (x as isize + (i as isize-3)*step).clamp(0,resolution as isize-1) as usize;
                let sy = (y as isize + (j as isize-3)*step).clamp(0,resolution as isize-1) as usize;
                let distance = at(sx,sy);
                dx += distance * derivative[i] * smooth[j];
                dy += distance * smooth[i] * derivative[j];
            }}
            let length = dx.hypot(dy).max(1e-12);
            pixels.extend_from_slice(&[(at(x,y)*CANVAS) as f32,(dx/length) as f32,(dy/length) as f32,1.0]);
        }}
        Ok(Self { resolution, pixels })
    }

    pub fn contains(&self, x: f64, y: f64) -> bool {
        let n = self.resolution;
        let x = (x/CANVAS+0.5)*n as f64-0.5;
        let y = (y/CANVAS+0.5)*n as f64-0.5;
        if x < 0.0 || y < 0.0 || x > (n-1) as f64 || y > (n-1) as f64 { return false; }
        let (ix,iy) = (x as usize,y as usize);
        let (fx,fy) = (x-ix as f64,y-iy as f64);
        let at = |x: usize,y: usize| f64::from(self.pixels[(y*n+x)*4]);
        let top = at(ix,iy)*(1.0-fx)+at((ix+1).min(n-1),iy)*fx;
        let bottom = at(ix,(iy+1).min(n-1))*(1.0-fx)+at((ix+1).min(n-1),(iy+1).min(n-1))*fx;
        top*(1.0-fy)+bottom*fy <= 0.0
    }
}

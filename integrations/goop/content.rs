use crate::{creature, drawn::{Join, Paint}, face, geom::Point, melt, record::{GooColour, GooPiece}, species::Stir, turn::Turn};
use super::CANVAS;

/// The live creature behind the glass, already painted and with its eyes outlined.
pub struct Content {
    pub pieces: Vec<GooPiece>,
    pub ink: [f32; 4],
    pub eyes: Vec<face::FacePoint>,
    pub strokes: Vec<face::FaceStroke>,
}

pub fn content(raw: &str, time: f64, look_x: f64, look_y: f64, reduced: bool) -> Content {
    let c = Point::new(CANVAS as f32/2.0, CANVAS as f32/2.0);
    let r = CANVAS as f32*0.10;
    let rgb = crate::solid::materials("Vivid")[1].colour();
    let t = if reduced || !time.is_finite() { 0.0 } else { time };
    let breath = if reduced { 1.0 } else { 1.0 + 0.018*(t*1.7).sin() };
    let stir = Stir::REST.floats();
    let mut pieces = Vec::new();
    for d in creature::drawn(raw, c, r, 1.0, breath as f32, t, 0, &stir, &Turn::default()) {
        let lab = match d.paint {
            Paint::Fixed(c) => c,
            Paint::Shade(w) => { let c = melt::oklab(rgb.map(|v| v+(if w<0.0 {0.0} else {1.0}-v)*w.abs())); [c.l,c.a,c.b] },
            _ => { let c = melt::oklab(rgb); [c.l,c.a,c.b] }
        };
        let blend = match d.join { Join::Pad(k) => -k, Join::Melt(k)|Join::Rest(k) => r*crate::drawn::MELT*k };
        pieces.push(GooPiece::laid(d.shape.geometry(),d.shape.variant(),blend,GooColour{l:lab[0],a:lab[1],b:lab[2],alpha:1.0}));
        pieces.extend(d.shape.follow().into_iter().flatten());
    }
    let pair = face::ask(raw, 1, face::CALM as u32, false);
    let open = if reduced { 1.0 } else { crate::act::blink(raw,t,0.0) };
    let eyes = face::drawn(raw,&pair,&face::View { look:(look_x.clamp(-1.0,1.0),look_y.clamp(-1.0,1.0)),stretch:(1.0,breath),open,point:1.0/r as f64,..face::View::default() });
    let mut out = Content{pieces,ink:[1.0;4],eyes:vec![],strokes:vec![]};
    for eye in eyes.eyes {
        out.strokes.push(face::FaceStroke{ink:face::INKS.eye,points:eye.points.len() as f32,line:eye.line as f32*r,mid_x:c.x,mid_y:c.y});
        out.eyes.extend(eye.points.into_iter().map(|p|face::FacePoint{x:c.x+p[0] as f32*r,y:c.y+p[1] as f32*r}));
    }
    out
}

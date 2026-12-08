var e=`const int GooColour_size = 4;
const int GooColour_l = 0;
const int GooColour_a = 1;
const int GooColour_b = 2;
const int GooColour_alpha = 3;
const int GooPiece_size = 13;
const int GooPiece_kind = 0;
const int GooPiece_a = 1;
const int GooPiece_b = 2;
const int GooPiece_c = 3;
const int GooPiece_d = 4;
const int GooPiece_e = 5;
const int GooPiece_f = 6;
const int GooPiece_blend = 7;
const int GooPiece_colour = 8;
const int GooPiece_colour_l = 8;
const int GooPiece_colour_a = 9;
const int GooPiece_colour_b = 10;
const int GooPiece_colour_alpha = 11;
const int GooPiece_variant = 12;
const int GooPose_size = 12;
const int GooPose_kind = 0;
const int GooPose_pullX = 1;
const int GooPose_pullY = 2;
const int GooPose_lift = 3;
const int GooPose_tuck = 4;
const int GooPose_buzz = 5;
const int GooPose_bristle = 6;
const int GooPose_holds = 7;
const int GooPose_clench = 8;
const int GooPose_droop = 9;
const int GooPose_startle = 10;
const int GooPose_swoon = 11;
const int GooSpan_size = 11;
const int GooSpan_kind = 0;
const int GooSpan_bendX = 1;
const int GooSpan_bendY = 2;
const int GooSpan_clear = 3;
const int GooSpan_rootA = 4;
const int GooSpan_rootB = 5;
const int GooSpan_far = 6;
const int GooSpan_far_l = 6;
const int GooSpan_far_a = 7;
const int GooSpan_far_b = 8;
const int GooSpan_far_alpha = 9;
const int GooSpan_toward = 10;
const int GooBorder_size = 7;
const int GooBorder_kind = 0;
const int GooBorder_thick = 1;
const int GooBorder_soft = 2;
const int GooBorder_colour = 3;
const int GooBorder_colour_l = 3;
const int GooBorder_colour_a = 4;
const int GooBorder_colour_b = 5;
const int GooBorder_colour_alpha = 6;
const int stride = GooPiece_size;
float saturate(float x) { return clamp(x, 0.0, 1.0); }
float S(int i) { vec4 v = SV[i >> 2]; int k = i & 3; return k == 0 ? v.x : k == 1 ? v.y : k == 2 ? v.z : v.w; }
const int ellipse = 0;
const int box = 1;
const int ring = 3;
const int cone = 4;
const int ghost = 6;
const int cloud = 7;
const int slime = 8;
const int onigiri = 9;
const int cat = 10;
const int jelly = 11;
const int bean = 12;
const int star = 13;
const int egg = 14;
const int crystal = 15;
const int hex = 16;
const int heart = 17;
const int flower = 18;
const int sparkle = 19;
const int pumpkin = 20;
const int apple = 21;
const int mug = 22;
const int folder = 23;
const int umbrella = 24;
const int dumbo = 26;
const int puffer = 27;
const int frog = 28;
const int angler = 29;
const int stingray = 30;
const int spider = 31;
const int pose = 32;
const int strand = 33;
const int span = 34;
const int rim = 35;
float sdBox(vec2 p, vec2 b, float r) {
    r = min(r, min(b.x, b.y));
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float sdEllipse(vec2 p, vec2 ab) {
    float k0 = length(p / ab), k1 = length(p / (ab * ab));
    return k0 < 1e-4 ? -min(ab.x, ab.y) : k0 * (k0 - 1.0) / k1;
}
float sdCone(vec2 p, vec2 a, vec2 b, float r1, float r2) {
    vec2 ba = b - a;
    float l2 = max(dot(ba, ba), 1e-4), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1.0 / l2;
    vec2 pa = p - a;
    float y = dot(pa, ba), z = y - l2;
    vec2 xv = pa * l2 - ba * y;
    float x2 = dot(xv, xv), y2 = y * y * l2, z2 = z * z * l2;
    float k = sign(rr) * rr * rr * x2;
    if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
    if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
    return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
float smin(float a, float b, float k) {
    if (k <= 0.0) return min(a, b);
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
}
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
vec2 turned(vec2 p, vec2 c, float a) {
    vec2 q = p - c;
    float co = cos(a), si = sin(a);
    return c + vec2(co * q.x + si * q.y, -si * q.x + co * q.y);
}
float sdTurned(vec2 p, vec2 c, vec2 ab, float a) {
    vec2 q = p - c;
    float co = cos(a), si = sin(a);
    return sdEllipse(vec2(co * q.x + si * q.y, -si * q.x + co * q.y), ab);
}
struct Feel {
    vec2 pull;        
    float up, down;     
    float tuck;         
    float buzz;         
    float start, rage, gloom, love;  
};
Feel feel(int q, bool posed) {
    Feel f;
    f.pull = vec2(0.0); f.up = 0.0; f.down = 0.0; f.tuck = 0.0; f.buzz = 0.0;
    f.start = 0.0; f.rage = 0.0; f.gloom = 0.0; f.love = 0.0;
    if (posed) {
        f.pull = vec2(S(q + GooPose_pullX), S(q + GooPose_pullY));
        f.up = max(S(q + GooPose_lift), 0.0); f.down = max(-S(q + GooPose_lift), 0.0);
        f.tuck = S(q + GooPose_tuck); f.buzz = S(q + GooPose_buzz);
        f.start = S(q + GooPose_startle); f.rage = S(q + GooPose_bristle); f.gloom = S(q + GooPose_droop); f.love = S(q + GooPose_swoon);
    }
    return f;
}
vec2 kept(vec2 at, vec2 c, float rest, float most) {
    vec2 d = at - c;
    float far = length(d), room = 0.25 * max(most - rest, 0.0), knee = max(most - room, rest);
    if (far <= knee) return at;
    return c + d * ((knee + room * (1.0 - exp(-(far - knee) / max(room, 1e-4)))) / far);
}
vec2 lobe(vec2 at, vec2 c, float rest, float core, float r) { return kept(at, c, rest, core + 0.2 * r); }
vec2 limb(vec2 at, vec2 root, float rest) { return kept(at, root, rest, 1.6 * rest); }
float shiver(Feel f, float phase) { return 0.022 * f.rage * sin(phase * 38.0); }
float cyc(float phase, float k) { return fract(phase * k * 0.15915494); }
float sdDrip(vec2 p, float x, float y, float u, float r) {
    float fall = saturate((u - 0.3) / 0.7);
    r *= smoothstep(0.0, 0.3, u) * (1.0 - smoothstep(0.7, 1.0, u));
    y += fall * fall;
    return sdCone(p, vec2(x, y - r * 1.7), vec2(x, y), r * 0.3, r);
}
float zig(float x, float amp, float freq) { return amp * (abs(fract(x * freq) - 0.5) * 4.0 - 1.0); }
float sdGhost(vec2 p, float plain, float phase, Feel f) {
    float low = smoothstep(-0.1, 0.9, p.y), arms = max(f.rage, f.start);
    float tall = 1.0 + 0.14 * f.start + 0.06 * f.rage - 0.22 * f.gloom;
    float wide = (1.0 - 0.14 * f.tuck) * (1.0 + (0.2 * f.start + 0.28 * f.gloom) * low);
    vec2 q = vec2((p.x - f.pull.x * 0.4 * low * low + shiver(f, phase)) / wide, (p.y - 0.9) / tall + 0.9 - f.pull.y * 0.12 * low);
    float d;
    if (plain > 0.5) {
        d = min(length(q - vec2(0.0, -0.1)) - 0.86, sdBox(q - vec2(0.0, 0.35), vec2(0.86, 0.45), 0.3));
    } else {
        d = min(length(q - vec2(0.0, -0.1)) - 0.86, sdBox(q - vec2(0.0, 0.4), vec2(0.86, 0.5), 0.0));
        float sway = 0.12 * f.buzz * sin(phase * 5.0), cut = 0.24 + 0.07 * f.rage - 0.06 * f.gloom;
        d = max(d, -(length(q - vec2(-0.43 + sway, 1.02)) - cut));
        d = max(d, -(length(q - vec2(0.43 + sway, 1.02)) - cut));
    }
    if (arms < 0.02) return d;
    vec2 reach = arms * mix(vec2(0.5, -0.42), vec2(0.3, -0.75), saturate(f.start / max(arms, 0.01)));
    float wave = 0.06 * f.rage * sin(phase * 9.0);
    d = smin(d, sdCone(p, vec2(-0.56, 0.2), vec2(-0.66 - reach.x, 0.2 + reach.y + wave), 0.2, 0.11), 0.16);
    return smin(d, sdCone(p, vec2(0.56, 0.2), vec2(0.66 + reach.x, 0.2 + reach.y - wave), 0.2, 0.11), 0.16);
}
float sdOval(vec2 p, vec2 c, vec2 ab) {
    float m = min(ab.x, ab.y);
    return length((p - c) / ab) * m - m;
}
float sdPuff(vec2 p, vec2 c, float r, float i, float phase, Feel f, vec3 core) {
    float high = saturate((0.3 - c.y) * 1.8), rest = length(c - core.xy);
    r *= 1.0 + 0.1 * f.buzz * sin(phase * 4.0 + i * 2.1) - 0.14 * f.start + high * f.rage * (0.16 + 0.04 * sin(phase * 31.0 + i * 1.7));
    c *= 1.0 + 0.3 * f.start - 0.16 * f.tuck;
    c.y += high * (0.17 * f.gloom - 0.13 * f.up - 0.1 * f.rage);
    c += f.pull * 0.3 * (0.3 + 0.7 * fract(i * 0.618 + 0.3)) * (0.5 + 0.5 * high);
    return length(p - lobe(c, core.xy, rest, core.z, r)) - r;
}
float sdCloud(vec2 p, float variant, float phase, Feel f) {
    p.x += shiver(f, phase);
    float d;
    if (variant > 0.5) {
        const vec3 puffs[5] = vec3[5]( vec3(0.0, 0.22, 0.66), vec3(-0.6, 0.16, 0.38), vec3(-0.3, -0.28, 0.42),
                                  vec3(0.22, -0.36, 0.44), vec3(0.64, 0.12, 0.38) );
        d = length(p - puffs[0].xy) - puffs[0].z;
        for (int i = 1; i < 5; i++) d = smin(d, sdPuff(p, puffs[i].xy, puffs[i].z, float(i), phase, f, vec3(puffs[0].xy, puffs[0].z)), 0.12);
        d = -smin(-d, -(p.y - 0.78), 0.16);
    } else {
        const vec3 puffs[8] = vec3[8]( vec3(-0.06, -0.26, 0.47), vec3(0.5, -0.06, 0.35), vec3(-0.54, 0.02, 0.33), vec3(-0.78, 0.26, 0.25),
                                  vec3(0.8, 0.24, 0.25), vec3(-0.44, 0.36, 0.34), vec3(0.06, 0.4, 0.36), vec3(0.52, 0.36, 0.32) );
        const vec2 mid = vec2(0.0, 0.14), ab = vec2(0.8, 0.36);
        d = sdOval(p, mid, ab);
        for (int i = 0; i < 8; i++) {
            vec2 u = normalize(puffs[i].xy - mid);
            d = smin(d, sdPuff(p, puffs[i].xy, puffs[i].z, float(i), phase, f, vec3(mid, 1.0 / length(u / ab))), 0.1);
        }
    }
    if (f.gloom > 0.02) {
        for (int i = 0; i < 4; i++)
            d = smin(d, sdDrip(p, -0.5 + 0.33 * float(i), 0.6, fract(cyc(phase, 5.0) + float(i) * 0.37), 0.065 * f.gloom), 0.05);
    }
    if (f.rage > 0.02) {
        float u = cyc(phase, 6.0), reach = f.rage * smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.5, 0.75, u));
        const vec2 path[4] = vec2[4]( vec2(0.05, 0.5), vec2(-0.2, 0.98), vec2(0.12, 0.94), vec2(-0.1, 1.5) );
        float bolt = 1e9, left = reach * 3.0;
        for (int i = 0; i < 3; i++) {
            float along = saturate(left);
            left -= 1.0;
            if (along <= 0.0) break;
            bolt = min(bolt, sdCone(p, path[i], mix(path[i], path[i + 1], along), 0.085 - 0.022 * float(i), 0.085 - 0.022 * float(i + 1) - 0.02 * along * step(1.5, float(i))));
        }
        d = smin(d, bolt, 0.05);
    }
    return d;
}
float sdSlime(vec2 p, float cut, float phase, Feel f) {
    vec2 spread = vec2(1.0 + 0.2 * f.gloom, 1.0 - 0.17 * f.gloom);
    float body = length((p - vec2(0.0, 0.97 - 0.82 * spread.y)) / spread) * spread.y - 0.82 * spread.y;
    vec2 mid = vec2(0.0, -0.6) + f.pull * 0.16 + vec2(0.1, 0.12) * f.down;
    vec2 tip = vec2(0.0, -1.0) + f.pull * 0.5 + vec2(0.5, 0.52) * f.down + vec2(0.34, 0.3) * f.tuck
               + vec2(0.13 * f.buzz * sin(phase * 6.0) + 0.05 * f.rage * sin(phase * 38.0), -0.2 * f.up - 0.36 * f.start - 0.1 * f.rage);
    float point = min(sdCone(p, vec2(0.0, -0.1), mid, 0.55, 0.272), sdCone(p, mid, tip, 0.272, 0.05 - 0.025 * max(f.rage, f.start)));
    float d = smax(smin(body, point, 0.3), p.y - 0.9, 0.12);
    return cut > 0.5 ? smax(d, -0.62 - p.y, 0.3) : d;
}
float sdTriangle(vec2 p, float r) {
    const float k = sqrt(3.0);
    p.x = abs(p.x) - r;
    p.y = p.y + r / k;
    if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
    p.x -= clamp(p.x, -2.0 * r, 0.0);
    return -length(p) * sign(p.y);
}
float sdOnigiri(vec2 p, float cut, float phase, Feel f) {
    vec2 q = turned(p, vec2(0.0, 0.84), 0.16 * f.buzz * sin(phase * 5.0));
    float tall = 1.0 - 0.2 * f.down + 0.16 * f.start + 0.05 * f.up, wide = 1.0 + 0.13 * f.down - 0.07 * f.start;
    float lean = saturate((0.84 - q.y) / 1.7);
    q = vec2((q.x - f.pull.x * 0.34 * lean * lean + shiver(f, phase)) / wide, (q.y - 0.84) / tall + 0.84);
    float soft = 0.07 * max(f.love, f.up * 0.6) - 0.17 * f.rage;
    float d = sdTriangle(vec2(q.x, -(q.y - 0.12 + 0.42 * soft)), 0.72 - soft) - 0.3 - soft;
    return cut > 0.5 ? smax(d, -0.45 - p.y, 0.3) : d;
}
vec2 earTip(float s, float phase, Feel f) {
    vec2 rest = vec2(0.58 * s, -0.8);
    float shy = f.tuck * (1.0 - f.love);
    return rest + f.start * (vec2(0.47 * s, -1.12) - rest) + f.rage * (vec2(0.98 * s, -0.46) - rest)
         + 0.8 * f.down * (vec2(0.84 * s, -0.3) - rest) + shy * (vec2(0.62 * s, -0.56) - rest)
         + vec2(0.07 * f.buzz * sin(phase * 9.0 + s * 1.3), -0.12 * f.up) + f.pull * 0.3;
}
float sdCat(vec2 p, float bare, float phase, Feel f) {
    float body = length((p - vec2(0.0, 0.12)) / vec2(1.0, 0.9)) * 0.9 - 0.88;
    if (bare > 0.5) return body;
    float sharp = 0.17 - 0.06 * max(f.rage, f.start);
    float ears = smin(sdCone(p, vec2(-0.4, -0.38), earTip(-1.0, phase, f), 0.3, sharp),
                      sdCone(p, vec2(0.4, -0.38), earTip(1.0, phase, f), 0.3, sharp), 0.3);
    return smin(body, ears, 0.26);
}
float sdJelly(vec2 p, float phase, float swell) {
    float beat = pow(0.5 + 0.5 * sin(phase * 2.6), 3.0), blown = abs(swell);
    float squeeze = (0.1 * beat + 0.12 * blown) * smoothstep(-0.5, 0.25, p.y);
    vec2 q = vec2(p.x / (1.0 - squeeze), p.y + 0.03 * beat);
    float d = length((q - vec2(0.0, 0.05)) / vec2(0.95, 0.82)) * 0.82 - 0.82;
    return smax(d, p.y - 0.22 - 0.04 * beat - 0.06 * blown, 0.1);
}
float sdBean(vec2 p, float bare, float phase, Feel f) {
    float tall = 1.0 - 0.17 * f.gloom, wide = (1.0 + 0.1 * f.gloom) * (1.0 - 0.07 * f.tuck);
    vec2 q = vec2((p.x + shiver(f, phase)) / wide, (p.y - 0.64) / tall + 0.64 + 0.24 * f.tuck * p.x * p.x);
    vec2 a = vec2(-0.42, 0.02), b = vec2(0.42, 0.02), pa = q - a, ba = b - a;
    float d = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - 0.62;
    d = smax(d, -(length(q - vec2(0.0, -1.02)) - 0.48), 0.25);
    float grow = saturate(smoothstep(0.28, 0.42, f.up) + f.start - f.rage - f.gloom);
    if (bare > 0.5 || grow < 0.02) return d;
    float thick = saturate(grow * 4.0), flutter = 0.4 * f.buzz * sin(phase * 8.0);
    vec2 top = vec2(f.pull.x * 0.4 * grow + 0.05 * f.buzz * sin(phase * 4.0), -0.4 - 0.6 * grow + f.pull.y * 0.15 * grow);
    d = smin(d, sdCone(p, vec2(0.0, -0.4), top, 0.07 * thick, 0.05 * thick), 0.08);
    d = smin(d, sdTurned(p, top + vec2(-0.18, -0.07) * grow, vec2(0.22, 0.1) * grow, 0.45 + flutter), 0.05);
    return smin(d, sdTurned(p, top + vec2(0.18, -0.07) * grow, vec2(0.22, 0.1) * grow, -0.45 - flutter), 0.05);
}
float sdStar5(vec2 p, float r, float rf) {
    const vec2 k1 = vec2(0.809016994375, -0.587785252292), k2 = vec2(-k1.x, k1.y);
    p.x = abs(p.x);
    p -= 2.0 * max(dot(k1, p), 0.0) * k1;
    p -= 2.0 * max(dot(k2, p), 0.0) * k2;
    p.x = abs(p.x);
    p.y -= r;
    vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
    float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
    return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
float sdStar(vec2 p, float look, float phase, Feel f) {
    float twinkle = f.buzz * sin(phase * 7.0);
    vec2 q = turned(p, vec2(0.0, 0.06), 0.13 * f.buzz * sin(phase * 3.5) - 0.35 * f.pull.x);
    q.x += shiver(f, phase);
    q.y -= 0.16 * f.gloom * abs(q.x);
    float r = 0.06 * twinkle + 0.14 * f.start - 0.08 * f.gloom - 0.1 * f.tuck + 0.05 * f.rage;
    float rf = -0.06 * twinkle - 0.15 * f.start - 0.17 * f.rage + 0.2 * f.gloom + 0.14 * f.tuck;
    float soft = -0.04 * f.start - 0.08 * f.rage + 0.05 * f.gloom;
    if (look > 1.5) return sdStar5(vec2(q.x, -(q.y - 0.04)), 0.74 + r, 0.72 + rf * 0.5) - 0.24 - soft;
    float d = sdStar5(vec2(q.x, -(q.y - 0.06)), 0.84 + r, 0.55 + rf) - 0.14 - soft;
    return look > 0.5 ? smax(d, -0.36 - p.y, 0.22) : d;
}
float sdShell(vec2 p) {
    float f = 1.0 + 0.17 * p.y;
    return sdEllipse(vec2(p.x / f, p.y - 0.06), vec2(0.8, 0.94)) * 0.86;
}
float sdEgg(vec2 p, float phase, Feel f) {
    vec2 q = turned(p, vec2(0.0, 0.87), 0.17 * f.buzz * sin(phase * 5.0) + 0.22 * f.pull.x);
    float tall = 1.0 - 0.24 * f.gloom, wide = 1.0 + 0.24 * f.gloom, open = max(f.start, smoothstep(0.6, 0.8, f.rage));
    q = vec2((q.x + shiver(f, phase)) / wide, (q.y - 0.87) / tall + 0.87);
    if (open < 0.02) return sdShell(q);
    float gap = mix(-0.04, 0.03, smoothstep(0.0, 0.5, open));
    vec2 c = turned(q, vec2(-0.6, -0.44), 0.21 * f.start) + vec2(0.0, 0.12 * f.start);
    float base = max(sdShell(q), (zig(q.x, 0.07, 2.6) - 0.44 - q.y) * 0.7 + gap);
    float cap = max(sdShell(c), (c.y + 0.44 - zig(c.x, 0.07, 2.6)) * 0.7 + gap);
    return min(base, cap);
}
float sdHexagon(vec2 p, float r) {
    const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
    p = abs(p);
    p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
    p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
    return length(p) * sign(p.y);
}
float sdHex(vec2 p, float phase, Feel f) {
    vec2 q = turned(p, vec2(0.0), 0.3 * f.buzz * sin(phase * 4.0) + 0.5 * f.pull.x);
    q.x += shiver(f, phase);
    float soft = 0.24 * f.gloom - 0.11 * max(f.start, f.rage);
    float d = sdHexagon(vec2(q.y, q.x), 0.72 - soft * 0.9 + 0.07 * f.start) - 0.16 - soft;
    return d;
}
float sdCrystal(vec2 p, float cut, float phase, Feel f) {
    float grow = max(f.rage, max(f.up * 0.8, f.start)) * (1.0 + 0.14 * f.buzz * sin(phase * 6.0));
    float tall = 1.3 + 0.14 * f.start - 0.22 * f.gloom, soft = 0.12 * f.gloom - 0.08 * max(f.rage, f.start);
    vec2 q = turned(p, vec2(0.0, 0.95), 0.2 * f.pull.x);
    q = vec2(q.x + shiver(f, phase), q.y - (1.3 - tall) * 0.69);
    float d = sdHexagon(vec2(q.y / tall, q.x), 0.6 - soft * 0.8) - 0.12 - soft;
    if (grow > 0.02) {
        float size = 0.3 * grow * (q.x > 0.0 ? 1.0 : 0.78);
        vec2 at = vec2(0.69, 0.18), m = (turned(vec2(abs(q.x), q.y), at, 0.75) - at) / size;
        d = smin(d, (sdHexagon(vec2(m.y / 2.6, m.x), 0.6 - soft * 0.8) - 0.12 - soft) * size, 0.02);
    }
    return cut > 0.5 ? smax(d, -0.5 - p.y, 0.25) : d;
}
float sdHeartIq(vec2 p) {
    p.x = abs(p.x);
    if (p.y + p.x > 1.0) return length(p - vec2(0.25, 0.75)) - sqrt(2.0) / 4.0;
    vec2 a = p - vec2(0.0, 1.0), b = p - 0.5 * max(p.x + p.y, 0.0);
    return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}
float sdLobes(vec2 p, float soft) {
    const float s = 0.68;
    return sdHeartIq(vec2(p.x, -p.y) * s + vec2(0.0, 0.52)) / s - 0.1 - soft;
}
float sdHeart(vec2 p, float phase, Feel f) {
    float t = phase * 5.0, live = max(f.love, max(f.buzz, f.up * 0.5));
    float beat = pow(0.5 + 0.5 * sin(t), 6.0) + 0.6 * pow(0.5 + 0.5 * sin(t - 1.1), 6.0);
    float size = 1.0 + 0.1 * live * beat + 0.08 * f.start - 0.1 * f.tuck * (1.0 - f.love);
    float soft = 0.05 * f.start - 0.06 * f.rage;
    vec2 q = vec2(p.x - f.pull.x * 0.3 * smoothstep(-0.2, 0.8, p.y) + shiver(f, phase), p.y);
    q = (q - vec2(0.0, 0.1)) / size + vec2(0.0, 0.1);
    if (f.gloom < 0.02) return sdLobes(q, soft) * size;
    float v = cyc(phase, 1.8), held = smoothstep(0.0, 0.38, v) * (1.0 - smoothstep(0.5, 0.56, v));
    float slip = smoothstep(0.5, 0.56, v) * (1.0 - smoothstep(0.56, 1.0, v));
    float lean = f.gloom * (0.13 - 0.1 * held + 0.035 * slip), sag = 0.035 * f.gloom * (1.0 - held);
    float gap = mix(-0.04, 0.02, smoothstep(0.0, 0.4, f.gloom));
    vec2 l = turned(q - vec2(0.0, sag), vec2(0.0, 0.76), -1.15 * lean), r = turned(q, vec2(0.0, 0.76), 0.85 * lean);
    float left = max(sdLobes(l, soft), (l.x - zig(l.y, 0.06, 2.4)) * 0.8 + gap);
    float right = max(sdLobes(r, soft), (zig(r.y, 0.06, 2.4) - r.x) * 0.8 + gap);
    float d = min(left, right);
    d = smin(d, sdDrip(q, 0.0, 0.9, saturate((v - 0.5) / 0.48), 0.07 * f.gloom), 0.05);
    return d * size;
}
float sdFlower(vec2 p, float phase, Feel f) {
    vec2 c = p - vec2(0.0, 0.04);
    c.x += shiver(f, phase);
    float d = length(c) - 0.5;
    float bud = max(f.tuck, f.down * 0.6) * (1.0 - f.gloom), fall = cyc(phase, 4.0), shed = saturate(f.gloom * 1.5);
    for (int i = 0; i < 5; i++) {
        float n = float(i), off = n * 1.2566371;
        if (off > 3.1415927) off -= 6.2831853;
        float a = -1.5707963 + off * (1.0 - 0.6 * bud) + 0.12 * f.buzz * sin(phase * 3.0 + n);
        vec2 u = vec2(cos(a), sin(a));
        float away = 0.5 + 0.12 * f.up + 0.05 * f.buzz * sin(phase * 5.0 + n * 1.3) + 0.22 * f.start - 0.05 * bud;
        float r = 0.4 - 0.06 * f.start - 0.05 * f.gloom;
        vec2 at = lobe(away * u + f.pull * 0.16 + vec2(0.0, 0.15 * f.gloom * (0.5 - 0.5 * u.y)), vec2(0.0), 0.5, 0.5, r);
        float petal = length(c - at) - r;
        if (i == 2 && shed > 0.0) {
            vec2 gone = at + vec2(0.12, 1.05) * shed * fall * fall;
            petal = min(length(c - gone) - r * (1.0 - shed * smoothstep(0.55, 1.0, fall)), length(c - at) - r * shed * smoothstep(0.3, 1.0, fall));
        }
        if (f.rage > 0.0) petal = mix(petal, sdCone(c, 0.3 * u, (away + 0.44) * u, 0.3, 0.03), 0.4 * f.rage);
        d = smin(d, petal, 0.1);
    }
    return d;
}
float sdStar4(vec2 p, float r, float m) {
    const float an = PI / 4.0;
    float en = PI / m;
    vec2 acs = vec2(cos(an), sin(an)), ecs = vec2(cos(en), sin(en));
    float a = atan(p.x, p.y), bn = a - 2.0 * an * floor(a / (2.0 * an)) - an;
    vec2 q = length(p) * vec2(cos(bn), abs(sin(bn)));
    q -= r * acs;
    q += ecs * clamp(-dot(q, ecs), 0.0, r * acs.y / ecs.y);
    return length(q) * sign(q.x);
}
float sdSparkle(vec2 p, float cut, float phase, Feel f) {
    float twinkle = 0.14 * f.buzz * sin(phase * 6.0);
    vec2 q = turned(p, vec2(0.0), 0.5 * f.pull.x);
    q = vec2((q.x + shiver(f, phase)) / (1.0 + twinkle), q.y / (1.0 - twinkle));
    float r = 0.92 - 0.2 * f.gloom + 0.1 * f.rage - 0.14 * f.tuck + 0.06 * f.start;
    float d = sdStar4(q, r, 2.5 - 0.4 * f.gloom + 0.45 * f.rage) - 0.1 + 0.05 * f.rage;
    if (f.start > 0.02) {
        vec2 x = vec2(q.x + q.y, q.y - q.x) * 0.70710678;
        d = smin(d, sdStar4(x, 0.8 * f.start, 2.3) - 0.07 * saturate(f.start * 4.0), 0.05);
    }
    return cut > 0.5 ? smax(d, -0.45 - p.y, 0.25) : d;
}
float sdPumpkin(vec2 p, float bare, float phase, Feel f) {
    float tall = 1.0 - 0.15 * f.gloom, wide = 1.0 + 0.1 * f.gloom + 0.07 * f.rage, crease = 0.05 - 0.035 * f.rage;
    vec2 q = vec2((p.x + shiver(f, phase)) / wide, (p.y - 0.88) / tall + 0.88);
    vec2 m = vec2(abs(q.x), q.y);
    float d = sdEllipse(q - vec2(0.0, 0.14), vec2(0.4, 0.74));
    d = smin(d, sdEllipse(m - vec2(0.38, 0.17), vec2(0.42, 0.68)), crease);
    d = smin(d, sdEllipse(m - vec2(0.68, 0.22), vec2(0.34, 0.56)), crease);
    d = smax(d, -(length(q - vec2(0.0, -0.78)) - 0.16), 0.12);
    if (bare > 0.5) return d;
    vec2 root = vec2(0.0, 0.88 - 1.5 * tall);
    vec2 tip = root + vec2(0.12, -0.38) + f.down * vec2(0.2, 0.3) + f.up * vec2(-0.05, -0.1) + f.start * vec2(-0.12, -0.28)
               + f.pull * 0.3 + vec2(0.05 * f.buzz * sin(phase * 6.0), 0.0);
    d = smin(d, sdCone(p, root, tip, 0.11, 0.08), 0.06);
    float curl = saturate(f.buzz + f.up * 0.6 - f.rage);
    if (curl < 0.02) return d;
    vec2 at = root + vec2(-0.07, -0.06);
    float a = 4.0 + 0.15 * f.buzz * sin(phase * 4.0), thick = saturate(curl * 4.0), far = 0.32 * curl, w = 0.05 * thick;
    for (int i = 0; i < 8; i++) {
        vec2 to = at + far * vec2(cos(a), sin(a));
        d = smin(d, sdCone(p, at, to, w, w * 0.9), 0.02);
        at = to;
        far = 0.1 * curl * pow(0.9, float(i));
        w *= 0.9;
        a -= 0.7 + 0.1 * f.buzz * sin(phase * 4.0 + 1.0);
    }
    return d;
}
float sdApple(vec2 p, float bare, float phase, Feel f) {
    vec2 q = vec2(p.x + shiver(f, phase), p.y);
    float d = sdEllipse(vec2(abs(q.x), q.y) - vec2(0.27, 0.12), vec2(0.64, 0.74));
    d = smax(d, -(length(q - vec2(0.0, -0.74)) - 0.2), 0.2);
    d = smax(d, -(length(q - vec2(0.0, 1.02)) - 0.12), 0.12);
    if (bare > 0.5) return d;
    vec2 lean = f.pull * 0.2 + f.down * vec2(0.06, 0.07) + f.start * vec2(0.0, -0.06);
    float turn = 1.3 * f.down - 0.45 * f.up - 1.05 * f.start + 0.5 * f.rage + 0.5 * f.pull.x + 0.3 * f.buzz * sin(phase * 9.0);
    float size = 1.0 - 0.45 * f.tuck, co = cos(turn), si = sin(turn);
    vec2 l = p - vec2(0.07, -0.72) - lean * 0.5 - size * vec2(co * 0.23 + si * 0.12, si * 0.23 - co * 0.12);
    float c = cos(0.5 - turn), s = sin(0.5 - turn);
    float leaf = sdEllipse(vec2(c * l.x - s * l.y, s * l.x + c * l.y), vec2(0.26, 0.12) * size);
    return smin(smin(d, sdCone(p, vec2(0.0, -0.5), vec2(0.06, -0.96) + lean, 0.07, 0.055), 0.05), leaf, 0.04);
}
float sdArc(vec2 q, float ra, float rb, float ap) {
    q.y = abs(q.y);
    if (atan(q.y, q.x) < ap) return abs(length(q) - ra) - rb;
    return length(q - ra * vec2(cos(ap), sin(ap))) - rb;
}
float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
    vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2, v0 = p - p0, v1 = p - p1, v2 = p - p2;
    vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
    vec2 q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
    vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
    float s = sign(e0.x * e2.y - e0.y * e2.x);
    vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))),
                   vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
    return -sqrt(d.x) * sign(d.y);
}
float sdMug(vec2 p, float phase, float part, Feel f) {
    float shy = saturate(f.tuck * 1.7) * (1.0 - f.love) * (1.0 - f.gloom), doze = f.down * (1.0 - f.gloom), lap = saturate(abs(f.pull.x));
    float duck = smoothstep(0.0, 0.3, f.start) * (1.0 - smoothstep(0.3, 0.7, f.start)), burst = smoothstep(0.4, 0.9, f.start);
    float glad = saturate(f.buzz * 2.0), hop = glad * abs(sin(phase * 6.0));
    float hh = 0.76 + 0.07 * burst - 0.07 * duck - 0.06 * f.gloom - 0.04 * doze + 0.04 * hop;
    float hw = 0.64 - 0.06 * burst + 0.06 * duck + 0.05 * f.rage - 0.07 * shy;
    float rim = 0.91 - 2.0 * hh, left = -0.12 - hw, right = -0.12 + hw;
    vec2 q = turned(vec2(p.x + shiver(f, phase), p.y), vec2(0.0, 0.16), clamp(f.pull.x * 0.14, -0.17, 0.17));
    float sag = 1.0 + 0.14 * f.gloom * saturate((0.91 - q.y) / 1.5);
    float d = sdBox(vec2((q.x + 0.12) * sag, q.y - 0.91 + hh), vec2(hw, hh), 0.22);
    vec2 ear = turned(q, vec2(right, 0.12), 0.3 * glad * sin(phase * 6.0 + 1.0)) - vec2(right + 0.03, 0.12 + 0.12 * f.gloom);
    d = smin(d, sdArc(ear, 0.29 * (1.0 + 0.2 * burst - 0.3 * shy), 0.1, 1.95), 0.14);
    if (f.love > 0.02) d = smin(d, sdEllipse(q - vec2(-0.12, 0.88), vec2(hw + 0.16, 0.12) * f.love), 0.12 * saturate(f.love * 4.0));
    float busy = max(glad, max(f.start * 2.0, max(f.rage, max(f.gloom, max(shy, max(doze * 1.4, f.love))))));
    float calm = 1.0 - saturate(busy), sink = 0.24 * (1.0 - calm);
    vec2 drift = f.pull * 0.45, a = vec2(-0.3, rim - 0.21 + sink), b = vec2(0.05, rim - 0.25 + sink);
    float wisp = min(sdCone(q, a, a + vec2(-0.06 + 0.08 * sin(phase * 2.2), -0.36) * calm + drift, 0.07 * calm, 0.045 * calm),
                     sdCone(q, b, b + vec2(0.05 + 0.08 * sin(phase * 2.2 + 0.5), -0.36) * calm + drift, 0.07 * calm, 0.045 * calm));
    float more = 1e9;
    if (glad > 0.02) {
        more = max(sdEllipse(q - vec2(-0.12, rim + 0.03), vec2(hw - 0.12, 0.17 * glad)), q.y - rim);
        for (int i = 0; i < 3; i++) {
            float n = float(i), v = fract(cyc(phase, 5.0) + n * 0.37);
            float r = (0.1 + 0.03 * n) * glad * smoothstep(0.0, 0.3, v) * (1.0 - smoothstep(0.8, 1.0, v));
            more = min(more, length(q - vec2(-0.5 + 0.38 * n + 0.05 * sin(phase * 3.0 + n * 2.0), rim - 0.08 - 0.8 * v)) - r);
        }
    }
    if (burst > 0.02) {
        float crown = max(sdEllipse(q - vec2(-0.12, rim + 0.03), vec2(hw - 0.1, 0.3 * burst)), q.y - rim);
        for (int i = 0; i < 3; i++) {
            float n = float(i) - 1.0;
            vec2 root = vec2(-0.12 + n * 0.3, rim - 0.12 * burst), tip = root + vec2(n * 0.3, -0.5 + 0.12 * abs(n)) * burst;
            crown = smin(crown, sdCone(q, root, tip, 0.15 * burst, 0.08 * burst), 0.08 * saturate(burst * 4.0));
            crown = min(crown, length(q - tip - vec2(n * 0.16, -0.2) * burst) - 0.08 * burst);
        }
        more = min(more, crown);
    }
    if (f.rage > 0.02) {
        float foam = 1e9, v = cyc(phase, 9.0), reach = (0.25 + 0.4 * v) * f.rage, thin = f.rage * sin(3.14159 * v);
        for (int i = 0; i < 3; i++) {
            float n = float(i) - 1.0;
            foam = min(foam, sdEllipse(q - vec2(-0.12 + n * 0.4, rim + 0.02 - 0.05 * (1.0 - abs(n))), vec2(0.3, 0.22 + 0.04 * sin(phase * 19.0 + n * 2.1)) * f.rage));
        }
        foam = min(max(foam, q.y - rim), sdCone(q, vec2(left + 0.04, rim - 0.04), vec2(left - 0.03, rim + 0.12 + 0.5 * f.rage), 0.11 * f.rage, 0.08 * f.rage));
        foam = min(foam, sdCone(q, vec2(left + 0.1, rim - 0.06), vec2(left + 0.1 - reach, rim - 0.06 - 0.3 * reach), 0.13 * thin, 0.05 * thin));
        more = min(more, min(foam, sdCone(q, vec2(right - 0.1, rim - 0.06), vec2(right - 0.1 + reach, rim - 0.06 - 0.3 * reach), 0.13 * thin, 0.05 * thin)));
    }
    if (f.gloom > 0.02) {
        float v = cyc(phase, 2.5), fall = smoothstep(0.3, 0.9, v), r = 0.13 * f.gloom * smoothstep(0.0, 0.3, v) * (1.0 - smoothstep(0.9, 1.0, v));
        float y = mix(rim + 0.06, 0.84, fall * fall), wall = -0.12 - hw / (1.0 + 0.14 * f.gloom * saturate((0.91 - y) / 1.5));
        more = min(more, sdCone(q, vec2(wall - 0.02, y - 2.0 * r * fall), vec2(wall - 0.04, y), 0.3 * r, r));
        more = min(more, sdEllipse(q - vec2(left - 0.06, 0.93), vec2(0.46, 0.1) * f.gloom));
    }
    if (shy > 0.02) more = min(more, max(length(q - vec2(left + 0.3, rim + 0.2 - 0.26 * (0.5 + 0.5 * sin(phase * 2.5)))) - 0.17 * shy, q.y - rim));
    if (f.love > 0.02) {
        float t = phase * 5.0, k = 0.34 * f.love * (1.0 + 0.1 * (pow(0.5 + 0.5 * sin(t), 6.0) + 0.6 * pow(0.5 + 0.5 * sin(t - 1.1), 6.0)));
        vec2 heart = vec2(-0.12, rim - 0.6 + 0.03 * sin(phase * 2.0)), point = heart + vec2(0.0, 0.7 * k);
        more = min(more, sdLobes((q - heart) / k, 0.0) * k);
        more = min(more, min(sdCone(q, vec2(-0.3, rim - 0.02), point, 0.05 * f.love, 0.03 * f.love), sdCone(q, vec2(0.05, rim - 0.02), point, 0.05 * f.love, 0.03 * f.love)));
    }
    if (doze > 0.02) {
        float r = doze * (0.12 + 0.26 * (0.5 - 0.5 * cos(6.2832 * cyc(phase, 2.0))));
        more = min(more, length(q - vec2(left + 0.2 - 0.5 * r, rim - 0.75 * r)) - r);
    }
    if (lap > 0.02) {
        float s = f.pull.x < 0.0 ? -1.0 : 1.0;
        vec2 lip = vec2(-0.12 + s * (hw - 0.04), rim);
        more = min(more, sdCone(q, lip + vec2(-s * 0.2, 0.0), lip + vec2(s * 0.14, 0.34 * lap), 0.13 * lap, 0.08 * lap));
        more = min(more, length(q - lip - vec2(s * 0.34, -0.08) * (0.6 + lap)) - 0.085 * lap);
        more = min(more, length(q - lip - vec2(s * 0.6, 0.1) * (0.6 + lap)) - 0.06 * lap);
    }
    return part < -0.5 ? min(wisp + 1.0 - saturate(calm * 3.0), more) : smin(d, min(wisp, more), 0.05);
}
float sdFolder(vec2 p, float phase, Feel f) {
    float top = saturate((0.3 - p.y) / 0.74), sharp = 1.0 - 0.75 * f.rage;
    vec2 q = vec2(p.x + shiver(f, phase), p.y - 0.16 * f.gloom * max(1.0 - p.x * p.x, 0.0) * top);
    vec2 tab = vec2(-0.48 + clamp(f.pull.x * 0.5, -0.08, 0.6), -0.5 + 0.14 * f.tuck + 0.08 * f.rage);
    float d = smin(sdBox(q - vec2(0.0, 0.22), vec2(1.0, 0.66), 0.16 * sharp), sdBox(q - tab, vec2(0.44, 0.16), 0.12 * sharp), 0.14);
    float grow = saturate(f.up * 1.1 + f.start - f.rage);
    if (grow < 0.02) return d;
    for (int i = 0; i < 2; i++) {
        float n = float(i);
        float rise = kept(vec2(0.0, (0.4 + 0.1 * n) * grow + 0.3 * f.start * (1.0 + 0.4 * n)), vec2(0.0), 0.0, 0.6).y;
        vec2 at = vec2(0.3 + 0.28 * n + 0.2 * f.start * (n - 0.3), -0.1 - rise);
        d = min(d, sdBox(turned(p, at, 0.1 - 0.24 * n + 0.12 * f.buzz * sin(phase * 7.0 + n * 2.0)) - at, vec2(0.26, 0.3), 0.04));
    }
    return d;
}
float sdCanopy(vec2 p, float turn) {
    float d = sdEllipse(p - vec2(0.0, -0.08), vec2(1.05, 0.8));
    d = smax(d, -sdBox(p - vec2(0.0, 0.72), vec2(1.4, 0.5), 0.0), 0.03);
    for (int i = -2; i <= 2; i++) {
        float a = (float(i) + turn) * 0.775, w = cos(a);
        if (w < 0.05) continue;
        d = smax(d, -sdEllipse(p - vec2(sin(a), 0.26), vec2(0.34 * pow(w, 0.3), 0.16)), 0.04);
    }
    return smin(d, sdCone(p, vec2(0.0, -0.86), vec2(0.0, -1.08), 0.09, 0.035), 0.14);
}
float sdUmbrella(vec2 p, float phase, float swell) {
    float turn = fract(phase / 3.14159265), furl = max(-swell, 0.0), brace = smoothstep(0.0, 0.5, swell);
    float thin = 1.0 - 0.42 * furl + 0.14 * brace, tall = 1.0 + 0.25 * furl - 0.16 * brace;
    float d = sdCanopy(vec2(p.x / thin, (p.y + 0.88) / tall - 0.88), turn) * min(thin, tall);
    if (swell < 0.5) return d;
    return mix(d, sdCanopy(vec2(p.x, -0.66 - p.y), 1.0 - turn), smoothstep(0.5, 0.95, swell));
}
float sdDumbo(vec2 p, float phase, float bare, Feel f) {
    float flare = 1.0 + 0.16 * f.start + 0.1 * f.gloom;
    float d = smin(sdEllipse(p - vec2(0.0, -0.05), vec2(0.82, 0.8)), sdEllipse(p - vec2(0.0, 0.55), vec2(0.92 * flare, 0.32)), 0.14);
    vec2 h = vec2(abs(p.x), p.y);
    d = smax(d, -sdEllipse(h - vec2(0.5 * flare, 0.98), vec2(0.2, 0.16)), 0.04);
    d = smax(d, -sdEllipse(p - vec2(0.0, 0.98), vec2(0.2, 0.16)), 0.04);
    if (bare > 0.5) return d;
    float flap = 0.25 * (1.0 + 1.2 * f.buzz) * (1.0 - 0.8 * max(f.rage, f.down));
    float tilt = 0.55 - flap * sin(phase * 3.0) + 0.7 * f.down - 0.3 * f.up - 1.05 * f.start - 0.55 * f.rage + 0.6 * f.tuck;
    vec2 at = vec2(0.8, -0.62) + f.down * vec2(-0.04, 0.3) + f.tuck * vec2(-0.18, 0.3) + f.rage * vec2(0.06, 0.0) + f.start * vec2(0.0, -0.08);
    float fins = min(sdTurned(p, at + f.pull * 0.12, vec2(0.34, 0.2), tilt - 0.5 * f.pull.x),
                     sdTurned(vec2(-p.x, p.y), at + vec2(-f.pull.x, f.pull.y) * 0.12, vec2(0.34, 0.2), tilt + 0.5 * f.pull.x));
    return smin(d, fins, 0.14);
}
float sdPuffer(vec2 p, float phase, Feel f) {
    float puff = max(f.start, f.rage), slack = max(f.gloom, max(f.tuck * 0.8, f.down * 0.6));
    float size = 1.0 + 0.12 * puff - 0.08 * slack, reach = 0.32 * puff - 0.2 * slack;
    vec2 c = vec2(-shiver(f, phase), 0.05);
    float d = sdEllipse(p - c, vec2(0.86, 0.84) * size);
    for (int i = 0; i < 14; i++) {
        float a = float(i) / 14.0 * 6.2831853 + 0.2, b = a + 0.14 * f.buzz * sin(phase * 6.0 + float(i) * 1.7);
        vec2 u = vec2(cos(a), sin(a)), v = vec2(cos(b), sin(b));
        d = smin(d, sdCone(p, c + u * vec2(0.74, 0.72) * size, c + v * (vec2(1.06, 1.04) * size + reach) + f.pull * 0.16, 0.1, 0.025), 0.14);
    }
    return d;
}
float sdFrog(vec2 p, float bare, float phase, Feel f) {
    float shy = saturate(f.tuck * 1.7) * (1.0 - f.love) * (1.0 - f.gloom), doze = saturate(f.down * (1.0 - saturate(4.0 * f.gloom)) * (1.0 - shy) * 1.8), carry = saturate(length(f.pull));
    float duck = smoothstep(0.0, 0.3, f.start) * (1.0 - smoothstep(0.3, 0.7, f.start)), tall = smoothstep(0.4, 0.9, f.start);
    float sing = saturate(f.buzz * 2.5), swing = sing * sin(phase * 9.0);
    float stamp = f.rage * pow(0.5 + 0.5 * sin(phase * 8.0), 4.0);
    float t = phase * 5.0, beat = f.love * (pow(0.5 + 0.5 * sin(t), 6.0) + 0.6 * pow(0.5 + 0.5 * sin(t - 1.1), 6.0));
    vec2 q = vec2(p.x + shiver(f, phase), p.y);
    float d = sdEllipse(q - vec2(0.0, -0.2 + 0.04 * f.gloom), vec2(0.98, 0.52 + 0.04 * f.gloom));
    float neck = 0.08, base = 0.98 + 0.2 * tall + 0.16 * carry, deep = base - neck;
    float hips = 0.26 * swing + 0.14 * f.love * sin(phase * 2.0) + clamp(f.pull.x * 0.3, -0.3, 0.3);
    vec2 b = vec2(q.x - hips * saturate((q.y - neck) / deep), q.y);
    float girth = 1.0 - 0.2 * tall + 0.14 * duck + 0.22 * f.gloom - 0.1 * shy - 0.12 * carry + 0.03 * beat + 0.05 * sing * cos(phase * 18.0);
    vec2 mid = vec2(0.0, 0.5 * (neck + base));
    d = smin(d, sdEllipse(b - mid, vec2(0.62 * girth, 0.5 * deep + 0.05)), 0.16);
    float pale = sdEllipse(b - mid - vec2(0.0, 0.07), vec2(0.36 * girth, 0.33 * deep) * (1.0 - 0.25 * shy));
    if (f.love > 0.02) pale = mix(pale, sdLobes((b - vec2(0.0, 0.56)) / 0.36, 0.0) * 0.36 - 0.05 * beat, f.love);
    for (int i = 0; i < 2; i++) {
        float s = float(i) * 2.0 - 1.0;
        float r = 0.14 + 0.05 * max(shy, f.love) + f.rage * (0.17 + 0.03 * s) * (1.0 + 0.06 * sin(phase * 3.0 + s));
        float cheek = length(q - vec2(s * (0.56 + 1.35 * (r - 0.14)), 0.0)) - r;
        if (f.rage > 0.02) d = smin(d, cheek, 0.07 * saturate(f.rage * 4.0));
        pale = min(pale, cheek);
    }
    float snore = doze * smoothstep(0.55, 0.68, f.down) * (1.0 - smoothstep(0.72, 0.8, f.down));
    if (snore > 0.02) {
        float r = snore * (0.1 + 0.2 * (0.5 - 0.5 * cos(6.2832 * cyc(phase, 2.0))));
        float bubble = length(q - vec2(0.92 + 0.75 * r, -0.04)) - r;
        d = smin(d, bubble, 0.05);
        pale = min(pale, bubble + 0.06);
    }
    if (bare < -0.5) return pale;
    float pool = f.gloom * (1.0 - carry);
    if (pool > 0.02) d = smin(d, sdEllipse(q - vec2(0.0, 0.95), vec2(1.0, 0.12) * pool), 0.14 * saturate(pool * 4.0));
    float sit = (1.0 - tall) * (1.0 - carry);
    vec2 pad = vec2(0.24, 0.1) * (1.0 - 0.3 * shy - 0.15 * doze);
    float thin = 0.16, feet = 1e9;
    for (int i = 0; i < 2; i++) {
        float s = float(i) * 2.0 - 1.0, kick = sing * smoothstep(0.0, 0.8, -s * swing), tap = 0.24 * stamp * saturate(s);
        float splay = 0.14 * duck + 0.46 * f.gloom + 0.2 * f.rage - 0.32 * shy - 0.1 * f.love - 0.04 * doze;
        if (sit > 0.02) d = smin(d, sdEllipse(b - vec2(s * (0.48 + 0.4 * splay), base - 0.26), vec2(0.3, 0.25) * sit), 0.12 * sit);
        vec2 hip = vec2(s * 0.4 * girth, base - 0.22);
        vec2 at = vec2(s * (0.7 - 0.4 * carry + splay - 0.34 * tall + 0.38 * kick) + 0.025 * tall * sin(phase * 36.0 + s), 0.95 + 0.6 * tall - 0.52 * kick - tap);
        at += shy * saturate(s) * vec2(0.1 * sin(phase * 4.0), -0.06 * abs(cos(phase * 4.0)));
        at += f.pull * (0.3 + 0.06 * s) + carry * vec2(0.07 * sin(phase * 5.0 + s), 0.42);
        at.x -= hips * (1.0 - carry) * (1.0 - kick);
        at = limb(vec2(clamp(at.x, -1.3, 1.3), min(at.y, 1.62)), hip, 0.355);
        float far = saturate((length(at - hip) - 0.3) * 4.0);
        vec2 sole = mix(pad, vec2(thin + 0.05 - 0.05 * f.gloom, thin + 0.05 + 0.04 * f.gloom), far);
        feet = min(feet, sdTurned(b, at + far * vec2(0.0, -0.08 * f.gloom), sole, s * (0.4 * shy - tap)));
        if (far > 0.02) d = smin(d, sdCone(b, hip, at, (thin + 0.03) * far, thin * far), 0.14 * far);
    }
    d = smin(d, feet, 0.08);
    float show = saturate(max(1.6 * sing, max(tall, carry)));
    if (show > 0.02) for (int i = 0; i < 2; i++) {
        float s = float(i) * 2.0 - 1.0, wave = smoothstep(-0.3, 0.8, s * swing);
        vec2 from = vec2(s * 0.46 * girth, neck + 0.28);
        vec2 to = saturate(1.6 * sing) * vec2(s * 0.6, mix(0.28, -0.08, wave));
        to += tall * vec2(s * 0.34 + 0.02 * sin(phase * 36.0 - s), 0.4);
        to += carry * (vec2(s * 0.36, 0.2) - f.pull * 0.16 + vec2(0.05 * sin(phase * 5.0 - s), 0.0));
        d = smin(d, sdCone(b, from, limb(from + to, from, 0.42), 0.17 * show, 0.15 * show), 0.1 * show);
    }
    if (bare > 0.5) return d;
    float brow = max(f.rage, max(0.8 * shy, 0.4 * doze));
    if (brow > 0.02) d = smin(d, length(vec2(max(abs(q.x) - (0.6 - 0.2 * brow), 0.0), q.y + 0.64)) - 0.2 * brow, 0.12 * saturate(brow * 4.0));
    float bulge = 1.0 + 0.25 * tall + 0.05 * f.up - 0.06 * f.down;
    return smin(d, length(vec2(abs(q.x), q.y) - vec2(0.5, -0.6)) - 0.27 * bulge, 0.1);
}
float sdAngler(vec2 p, float phase, float bare, Feel f) {
    vec2 q = vec2(p.x + shiver(f, phase), p.y);
    vec2 h = vec2(abs(q.x), q.y);
    float d = sdEllipse(q - vec2(0.0, 0.15), vec2(0.94, 0.82)), flare = max(f.rage, f.start * 0.6);
    d = smin(d, sdTri(h, vec2(0.86, 0.3), vec2(1.22 + 0.16 * flare, 0.02 + 0.06 * (1.0 + f.buzz) * sin(phase * 3.0) - 0.14 * flare),
                      vec2(1.18 + 0.1 * flare, 0.56 + 0.1 * flare)) - 0.06, 0.14);
    if (bare > 0.5) return d;
    float bob = 0.04 * sin(phase * 1.5);
    vec2 knee = vec2(0.14, -1.04) + f.pull * 0.12 + vec2(0.02 * f.tuck, 0.1 * f.down + 0.1 * f.tuck - 0.05 * f.up - 0.14 * f.start);
    vec2 end = vec2(0.54, -1.06 + bob) + f.pull * 0.3 + f.down * vec2(0.2, 0.26) + f.up * vec2(0.0, -0.08) + f.start * vec2(-0.14, -0.2)
               + f.tuck * vec2(-0.16, 0.06) + vec2(0.1 * f.buzz * sin(phase * 4.0) + 0.12 * f.rage * sin(phase * 14.0), 0.05 * f.buzz * cos(phase * 4.0));
    d = smin(d, sdCone(p, vec2(0.04, -0.58), knee, 0.07, 0.05), 0.14);
    d = smin(d, sdCone(p, knee, end, 0.05, 0.04), 0.14);
    float lure = length(p - end - vec2(0.08, 0.14)) - 0.16 * (1.0 + 0.2 * f.start - 0.25 * f.gloom + 0.1 * f.buzz * sin(phase * 8.0));
    return bare < -0.5 ? lure - 0.04 : smin(d, lure, 0.14);
}
float sdStingray(vec2 p, float phase, float swell) {
    vec2 h = vec2(abs(p.x), p.y);
    float d = sdEllipse(p - vec2(0.0, -0.06), vec2(0.68, 0.6));
    float up = max(swell, 0.0), down = max(-swell, 0.0);
    vec2 tip = vec2(1.04 - 0.08 * (up + down), 0.02 + 0.09 * sin(phase * 2.4) * (1.0 - 0.6 * up) - 0.24 * up + 0.2 * down);
    return smin(d, sdTri(h, vec2(0.0, -0.52), tip, vec2(0.0, 0.52)) - 0.1, 0.22);
}
float sdSpider(vec2 p, float phase, float bare, Feel f) {
    float shy = saturate(f.tuck * 1.7) * (1.0 - f.love) * (1.0 - f.gloom), limp = max(f.gloom, 0.6 * f.down * (1.0 - f.gloom));
    float glad = saturate(f.buzz * 2.0), stiff = smoothstep(0.3, 0.9, f.start), carry = saturate(length(f.pull));
    vec2 q = vec2(p.x + shiver(f, phase), p.y);
    float d = sdEllipse(q - vec2(0.0, 0.1), vec2(0.6, 0.58));
    const vec2 tips[4] = vec2[4]( vec2(1.0, -0.12), vec2(1.1, 0.16), vec2(1.04, 0.44), vec2(0.86, 0.72) );
    const vec2 flung[4] = vec2[4]( vec2(1.06, -0.72), vec2(1.32, -0.1), vec2(1.28, 0.56), vec2(0.94, 1.06) );
    const vec2 reared[4] = vec2[4]( vec2(0.84, -0.84), vec2(1.14, 0.62), vec2(1.0, 0.92), vec2(0.72, 1.08) );
    const vec2 hung[4] = vec2[4]( vec2(0.96, 0.5), vec2(1.0, 0.8), vec2(0.84, 1.02), vec2(0.58, 1.14) );
    float web = 0.14 - 0.09 * saturate(max(f.rage, max(limp, max(shy, max(f.love, carry)))));
    for (int i = 0; i < 4; i++) {
        float n = float(i), front = 1.0 - saturate(n);
        for (int s = -1; s <= 1; s += 2) {
            float side = float(s), trot = sin(phase * 9.0 + n * 1.6 + side);
            vec2 t = mix(tips[i], flung[i], stiff), bend = vec2(0.0, 0.0);
            t = mix(t, reared[i], f.rage);
            bend += f.rage * mix(vec2(0.12, -0.3), vec2(0.24, -0.02), front);
            t = mix(t, vec2(0.56 - 0.03 * n, 0.4 + 0.16 * n), shy);
            t = mix(t, hung[i], limp);
            t = mix(t, vec2(0.7 + 0.05 * sin(phase * 2.0 + n), 0.12 + 0.2 * n), 0.7 * f.love);
            bend += vec2(0.26 * shy + 0.1 * limp + 0.14 * f.love, -0.12 * limp - 0.04 * shy);
            float wave = max(glad, 0.6 * f.up) * front * (1.0 - stiff) * (1.0 - f.rage);
            t = mix(t, vec2(0.9 + 0.1 * glad * trot, -0.78), wave);
            bend += wave * vec2(0.2, 0.0);
            t.y += 0.1 * glad * trot * (1.0 - front);
            vec2 hip = vec2(0.44 * side, n * 0.16);
            vec2 tip = vec2(t.x * side + 0.05 * sin(phase * 3.0 + n) * (1.0 - stiff), t.y + 0.02 * stiff * sin(phase * 36.0 + n));
            tip += f.pull * (0.36 + 0.1 * n) * (1.0 - 0.55 * saturate(-side * f.pull.x)) + carry * vec2(0.08 * trot, 0.07 * sin(phase * 9.0 + n * 3.14159 + side));
            tip = limb(clamp(tip, vec2(-1.45, -1.7), vec2(1.45, 1.7)), hip, length(tips[i] - vec2(0.44, n * 0.16)));
            vec2 knee = 0.5 * (hip + tip) + vec2(bend.x * side, bend.y);
            float leg = smin(sdCone(q, hip, knee, 0.07, 0.055), sdCone(q, knee, tip, 0.055, 0.04), 0.03);
            d = smin(d, leg, web);
        }
    }
    vec2 hook = vec2(clamp(-f.pull.x * 0.4, -0.5, 0.5), -1.25);
    return bare > 0.5 ? d : smin(d, sdCone(q, hook, vec2(0.0, -0.5), 0.022, 0.022), 0.02);
}
vec3 strandAt(vec2 p, vec2 a, vec2 c, vec2 b, float ra, float rb, float thin, vec3 more, float t) {
    float u = 1.0 - t;
    vec2 q = u * u * a + 2.0 * u * t * c + t * t * b;
    float len = length(c - a) + length(b - c);
    float even = mix(ra, rb, t), along = (t - clamp(ra / max(ra + rb, 1e-3), 0.3, 0.7)) / 0.2;
    float neck = 1.0 - 0.55 * smoothstep(0.4, 0.9, 1.0 - thin) * exp(-along * along);
    float r = even * thin * neck + (1.0 - thin) * (ra * exp(-t * len / max(more.y, 1e-3)) + rb * exp(-u * len / max(more.z, 1e-3)));
    float gone = 0.75 * smoothstep(0.0, 0.45, 1.0 - thin) * exp(-along * along * 0.45);
    return vec3(length(p - q) - r, 1.0 - more.x * gone, t);
}
vec3 sdStrand(vec2 p, int s) {
    int sp = (s + stride);
    vec2 a = vec2(S(s + GooPiece_a), S(s + GooPiece_b)), b = vec2(S(s + GooPiece_c), S(s + GooPiece_d)), c = vec2(S(sp + GooSpan_bendX), S(sp + GooSpan_bendY));
    float ra = S(s + GooPiece_e), rb = S(s + GooPiece_f), thin = S(s + GooPiece_variant);
    vec3 more = vec3(S(sp + GooSpan_clear), S(sp + GooSpan_rootA), S(sp + GooSpan_rootB));
    vec2 ab = b - a, ac = c - a, k = a - 2.0 * c + b, d = a - p;
    if (dot(k, k) < 1e-4 * max(dot(ab, ab), 1.0)) {
        return strandAt(p, a, c, b, ra, rb, thin, more, saturate(dot(p - a, ab) / max(dot(ab, ab), 1e-4)));
    }
    float kk = 1.0 / dot(k, k);
    float kx = kk * dot(ac, k), ky = kk * (2.0 * dot(ac, ac) + dot(d, k)) / 3.0, kz = kk * dot(d, ac);
    float e = ky - kx * kx, e3 = e * e * e, g = kx * (2.0 * kx * kx - 3.0 * ky) + kz, h = g * g + 4.0 * e3;
    if (h >= 0.0) {
        h = sqrt(h);
        vec2 x = (vec2(h, -h) - g) / 2.0;
        vec2 uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
        return strandAt(p, a, c, b, ra, rb, thin, more, saturate(uv.x + uv.y - kx));
    }
    float z = sqrt(-e), v = acos(clamp(g / (e * z * 2.0), -1.0, 1.0)) / 3.0, m = cos(v), n = sin(v) * 1.732050808;
    vec3 one = strandAt(p, a, c, b, ra, rb, thin, more, saturate((m + m) * z - kx));
    vec3 two = strandAt(p, a, c, b, ra, rb, thin, more, saturate((-n - m) * z - kx));
    return one.x < two.x ? one : two;
}
float piece(vec2 p, int s, bool posed) {
    vec2 c = vec2(S(s + GooPiece_a), S(s + GooPiece_b)), h = vec2(S(s + GooPiece_c), S(s + GooPiece_d));
    float r = S(s + GooPiece_e), t = S(s + GooPiece_f), v = S(s + GooPiece_variant);
    Feel f = feel((s + stride), posed);
    switch (int(S(s + GooPiece_kind))) {
        case ellipse: return sdEllipse(p - c, max(h, 0.01));
        case box: return sdBox(p - c, h, r);
        case ring: return abs(sdBox(p - c, h - t * 0.5, r)) - t * 0.5;
        case cone: return sdCone(p, c, h, r, t);
        case strand: return sdStrand(p, s).x;
        case ghost: return sdGhost((p - c) / h, t, r, f) * min(h.x, h.y);
        case slime: return sdSlime((p - c) / h, t, r, f) * min(h.x, h.y);
        case onigiri: return sdOnigiri((p - c) / h, t, r, f) * min(h.x, h.y);
        case cat: return sdCat((p - c) / h, t, r, f) * min(h.x, h.y);
        case jelly: return sdJelly((p - c) / h, r, t) * min(h.x, h.y);
        case bean: return sdBean((p - c) / h, t, r, f) * min(h.x, h.y);
        case star: return sdStar((p - c) / h, t, r, f) * min(h.x, h.y);
        case egg: return sdEgg((p - c) / h, r, f) * min(h.x, h.y);
        case crystal: return sdCrystal((p - c) / h, t, r, f) * min(h.x, h.y);
        case hex: return sdHex((p - c) / h, r, f) * min(h.x, h.y);
        case heart: return sdHeart((p - c) / h, r, f) * min(h.x, h.y);
        case flower: return sdFlower((p - c) / h, r, f) * min(h.x, h.y);
        case sparkle: return sdSparkle((p - c) / h, t, r, f) * min(h.x, h.y);
        case pumpkin: return sdPumpkin((p - c) / h, t, r, f) * min(h.x, h.y);
        case apple: return sdApple((p - c) / h, t, r, f) * min(h.x, h.y);
        case mug: return sdMug((p - c) / h, r, t, f) * min(h.x, h.y);
        case folder: return sdFolder((p - c) / h, r, f) * min(h.x, h.y);
        case umbrella: return sdUmbrella((p - c) / h, r, t) * min(h.x, h.y);
        case dumbo: return sdDumbo((p - c) / h, r, t, f) * min(h.x, h.y);
        case puffer: return sdPuffer((p - c) / h, r, f) * min(h.x, h.y);
        case frog: return sdFrog((p - c) / h, t, r, f) * min(h.x, h.y);
        case angler: return sdAngler((p - c) / h, r, t, f) * min(h.x, h.y);
        case stingray: return sdStingray((p - c) / h, r, t) * min(h.x, h.y);
        case spider: return sdSpider((p - c) / h, r, t, f) * min(h.x, h.y);
        default: return sdCloud((p - c) / h, v, r, f) * min(h.x, h.y);
    }
}
vec3 fromOklab(vec3 c) {
    vec3 lms = vec3(c.x + 0.3963377774 * c.y + 0.2158037573 * c.z,
                        c.x - 0.1055613458 * c.y - 0.0638541728 * c.z,
                        c.x - 0.0894841775 * c.y - 1.2914855480 * c.z);
    lms = lms * lms * lms;
    vec3 lin = vec3(4.0767416621 * lms.x - 3.3077115913 * lms.y + 0.2309699292 * lms.z,
                        -1.2684380046 * lms.x + 2.6097574011 * lms.y - 0.3413193965 * lms.z,
                        -0.0041960863 * lms.x - 0.7034186147 * lms.y + 1.7076147010 * lms.z);
    vec3 m = abs(lin);
    vec3 hi = 1.055 * pow(m, vec3(1.0 / 2.4)) - 0.055, lo = 12.92 * m;
    return sign(lin) * vec3(m.x > 0.0031308 ? hi.x : lo.x, m.y > 0.0031308 ? hi.y : lo.y, m.z > 0.0031308 ? hi.z : lo.z);
}
float sway(float a, float b, float k) {
    k = max(k * 1.6, 0.75);
    float h = max(k - abs(a - b), 0.0) / k, m = 0.5 * h * h;
    return b < a ? 1.0 - m : m;
}
struct Melt {
    float d;
    float before, run, blend;
    vec4 colour, under, mine, pads;
    float laid;
    vec4 edge, ring, beneath;
    vec2 band;
};
Melt melting() {
    Melt m;
    m.d = 1e9; m.before = 1e9; m.run = 1e9; m.blend = 0.0; m.laid = 0.0;
    m.colour = vec4(0.0); m.under = vec4(0.0); m.mine = vec4(0.0); m.pads = vec4(0.0);
    m.edge = vec4(0.0); m.ring = vec4(0.0); m.beneath = vec4(0.0); m.band = vec2(0.0);
    return m;
}
void melt(inout Melt m, vec2 p, int s, bool posed) {
    if (int(S(s + GooPiece_kind)) == rim) {
        int border = (s);
        m.edge = vec4(vec3(S(border + GooBorder_colour_l), S(border + GooBorder_colour_a), S(border + GooBorder_colour_b)) * S(border + GooBorder_colour_alpha), S(border + GooBorder_colour_alpha));
        m.band = vec2(S(border + GooBorder_thick), S(border + GooBorder_soft));
        return;
    }
    if (int(S(s + GooPiece_kind)) == pose || int(S(s + GooPiece_kind)) == span) return;
    vec4 own = vec4(S(s + GooPiece_colour_l), S(s + GooPiece_colour_a), S(s + GooPiece_colour_b), S(s + GooPiece_colour_alpha));
    float di;
    if (int(S(s + GooPiece_kind)) == strand) {
        vec3 at = sdStrand(p, s);
        di = at.x;
        int sp = (s + stride);
        if (S(sp + GooSpan_toward) > 0.5) {
            vec2 a = vec2(S(s + GooPiece_a), S(s + GooPiece_b)), b = vec2(S(s + GooPiece_c), S(s + GooPiece_d)), c = vec2(S(sp + GooSpan_bendX), S(sp + GooSpan_bendY));
            float len = length(c - a) + length(b - c), ra = 0.5 * S(sp + GooSpan_rootA), rb = 0.5 * S(sp + GooSpan_rootB);
            float k = saturate((at.z * len - ra) / max(len - ra - rb, 1e-3));
            k = k * k * k * (k * (k * 6.0 - 15.0) + 10.0);
            vec4 far = vec4(S(sp + GooSpan_far_l), S(sp + GooSpan_far_a), S(sp + GooSpan_far_b), S(sp + GooSpan_far_alpha));
            float vivid = mix(length(own.yz), length(far.yz), k);
            own = mix(own, far, k);
            own.yz *= min(vivid / max(length(own.yz), 1e-4), 1.6);
        }
        own.a *= at.y;
    } else {
        di = piece(p, s, posed);
    }
    if (S(s + GooPiece_blend) < 0.0) {
        float w = S(s + GooPiece_blend) < -100.0 ? 400.0 * saturate(0.5 - di * 3.0) : -S(s + GooPiece_blend) * exp(-max(di, 0.0) * 1.8);
        m.pads += own * w;
        m.laid += w;
        return;
    }
    if (int(S(s + GooPiece_kind)) == cone && S(s + GooPiece_variant) > 0.5) {
        if (di < m.run) m.mine = own;
        m.run = min(m.run, di);
    } else {
        m.before = m.d; m.under = m.colour; m.beneath = m.ring; m.run = di; m.mine = own; m.blend = S(s + GooPiece_blend);
    }
    m.d = smin(m.before, m.run, m.blend);
    bool over = (int(S(s + GooPiece_kind)) == ellipse || int(S(s + GooPiece_kind)) == box) && S(s + GooPiece_variant) > 0.5;
    float k = over ? sway(max(m.before, -1.0), m.run, min(m.blend, 1.5)) : sway(m.before, m.run, m.blend);
    m.colour = mix(m.under, m.mine, k);
    m.ring = mix(m.beneath, m.edge, k);
}
vec4 melted(Melt m) {
    vec4 c = (m.colour + m.pads) / (1.0 + m.laid);
    return vec4(fromOklab(c.xyz), c.a);
}
vec3 rimmed(vec3 c, Melt m, float pt) {
    if (m.ring.w < 1e-3) return c;
    float thick = m.band.x * pt, soft = max(m.band.y * pt, 1e-3);
    float band = 1.0 - smoothstep(thick - 0.5 * soft, thick + 0.5 * soft, -m.d);
    return mix(c, fromOklab(m.ring.xyz / m.ring.w), saturate(band * m.ring.w));
}
Melt meltAll(vec2 p, int shapes, int count) {
    Melt m = melting();
    int n = count / stride;
    for (int i = 0; i < n; i++) {
        int s = (shapes + i * stride);
        int q = (s + stride);
        melt(m, p, s, i + 1 < n && int(S(q + GooPose_kind)) == pose);
    }
    return m;
}
vec4 solid(vec2 position, int shapes, int count, float r) {
    Melt m = meltAll(position, shapes, count);
    vec4 tint = (m.colour + m.pads) / (1.0 + m.laid);
    return vec4(min(m.d, 4.0 * r) / r, tint.xy, 1.0);
}
float underCover(float d, float fall, float mode, float strength, float px) {
    if (mode < 0.5 || fall <= 0.0) return 0.0;
    float soft = mode < 1.5 ? 1.0 + fall * 7.0 : 1.0;
    return saturate(0.5 - d / (px * soft)) * strength * max(0.0, 1.0 - fall);
}
vec4 pixel(vec2 position, int shapes, int count) {
    Melt m = meltAll(position, shapes, count);
    vec4 colour = melted(m);
    float d = m.d;
    colour.rgb = rimmed(colour.rgb, m, 1.0);
    vec2 grad = vec2(dFdx(d), dFdy(d));
    float px = clamp(length(grad), 1e-3, 1.0);
    float a = saturate(0.5 - d / px) * colour.a;
    return vec4(vec3(colour.rgb) * a, a);
}
vec4 withUnder(vec4 goo, vec2 position, int shapes, int count, vec4 under, float alone) {
    if (under.y < 0.5) return alone > 0.5 ? vec4(0.0) : goo;
    Melt m = meltAll(vec2(position.x, 2.0 * under.x - position.y), shapes, count);
    float px = clamp(length(vec2(dFdx(m.d), dFdy(m.d))), 1e-3, 1.0);
    float fall = (position.y - under.x) / max(under.w, 1e-3);
    float cover = underCover(m.d, fall, under.y, under.z, px) * (1.0 - float(goo.a));
    vec3 c = under.y < 1.5 ? vec3(0.0) : melted(m).rgb;
    vec4 below = vec4(vec3(c * cover), float(cover));
    return alone > 0.5 ? below : goo + below;
}
`;export{e as default};

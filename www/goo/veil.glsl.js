// Generated from crates/glass-core/shaders/veil.h by scripts/gen-shader.py.
export default `// A continuous folded sheet; the host supplies sampling coordinates and its clock.
vec3 veilPosition(vec2 uv, float time, float layer) {
    float u=uv.x;
    float v=uv.y*2.0-1.0;
    float phase=time*0.18+layer*1.7;
    float angle=u*6.0-2.4+0.18*sin(phase);
    float radius=2.65-2.15*u+0.18*sin(u*8.0+phase);
    float width=pow(max(sin(u*3.14159265),0.0),0.7)*(1.0+0.32*sin(phase+u*5.0));
    float roll=u*8.0+0.65*sin(phase+u*3.0);
    float fold=v*width;
    float ripple=0.055*sin(v*14.0+u*12.0-phase)+0.025*sin(v*29.0-u*9.0+phase);
    float r=radius+fold*cos(roll);
    vec3 p=vec3(r*cos(angle),r*sin(angle)*0.7,fold*sin(roll)+0.45*sin(angle*1.4+phase));
    p.y+=ripple*width;
    p.x+=0.12*sin(v*6.0+phase)*width;
    p.z+=ripple*1.5;
    return p;
}
`;

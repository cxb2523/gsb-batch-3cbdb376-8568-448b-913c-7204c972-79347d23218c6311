// bb-ascii/app/nous/sphere: latitude/longitude wire, depth ink and a slowly turning globe.
export const sphere=`
    const float PI=3.14159265359;
    vec2 rotate(vec2 p,float a) { return mat2(cos(a),sin(a),-sin(a),cos(a))*p; }
    vec3 sphere(vec2 p,float t) {
        vec3 n=vec3(p/0.4,sqrt(max(0.0,1.0-dot(p,p)/0.16)));
        n.yz=rotate(n.yz,0.35);
        n.xz=rotate(n.xz,t*0.05);
        return n;
    }
    float gridDistance(float v,float stepSize) { return abs(v/stepSize-round(v/stepSize))*stepSize; }
`
export default {
    label:'Sphere · Brooklyn',chars:' ·:;+=░▒▓█',
    field:`${sphere}
    vec4 art(vec2 p,float t) {
        p=(fract(p/0.56+0.5)-0.5)*0.56;
        if(dot(p,p)>0.16)return vec4(color,0.0);
        float depth=sqrt(1.0-dot(p,p)/0.16)*0.5+0.5;
        vec3 n=sphere(p,t);
        float lat=gridDistance(asin(clamp(n.y,-1.0,1.0))+PI*0.5,PI/19.0);
        float lon=gridDistance(atan(n.z,n.x)+PI,2.0*PI/30.0);
        float wire=1.2*cell.x/(0.4*min(view.x,view.y)*zoom)*(0.3+depth*0.7);
        return vec4(color,floor(max(0.0,1.0-min(lat,lon)/wire)*(0.4+depth*0.6)*9.0+0.5));
    }`,
}

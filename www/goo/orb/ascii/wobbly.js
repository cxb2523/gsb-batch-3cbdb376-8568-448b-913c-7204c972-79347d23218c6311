// Andreas Gysin, play.core/demos/wobbly.js (Apache-2.0). GPU port; no info window.
export default {
    label:'Wobbly · Gysin',chars:'▀▄▚▐─═0123.+?',
    field:`
    vec2 rotate(vec2 p,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*p;}
    vec4 art(vec2 p,float t){
        vec2 st=p*2.0;
        st=rotate(st,0.6*sin(0.62*t)*length(st)*2.5);
        st=rotate(st,t*0.2);
        float s=mix(0.5,1.8,sin(t)*0.5+0.5);
        vec2 pt=fract(st*s)-0.5;
        float r=0.5*sin(0.5*t+st.x*0.2)+0.5;
        float d=length(pt)-r;
        float width=0.05+0.3*sin(t);
        float k=smoothstep(width,width+0.2,sin(10.0*d+t));
        float c=(1.0-exp(-3.0*abs(d)))*k;
        return vec4(k==0.0?vec3(1.0,0.27,0.0):vec3(0.255,0.412,0.882),floor(c*12.0));
    }`,
}

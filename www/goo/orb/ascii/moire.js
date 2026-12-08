// Andreas Gysin, play.core/demos/moire_explorer.js (Apache-2.0). GPU port of mode 1.
export default {
    label:'Moiré · Gysin',chars:' ..._-:=+abcXW@#ÑÑÑ',
    field:`
    vec4 art(vec2 p,float time){
        float t=time*0.1+1.2;
        vec2 st=p*2.0;
        vec2 a=vec2(cos(t*3.0),sin(t*7.0))*0.5-st;
        vec2 b=vec2(cos(t*5.0),sin(t*4.0))*0.5-st;
        float A=length(a),B=atan(b.y,b.x);
        float am=mix(6.0,60.0,cos(t*2.12)*0.5+0.5);
        float bm=mix(6.0,60.0,cos(t*3.33)*0.5+0.5);
        float i=(cos(A*am)*cos(B*bm)+1.0)*0.5;
        return vec4(color,min(17.0,floor(i*18.0)));
    }`,
}

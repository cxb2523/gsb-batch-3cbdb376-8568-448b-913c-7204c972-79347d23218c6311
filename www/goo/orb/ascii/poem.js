// nkint, play.core/contributed/ernst.js (Apache-2.0), after Ernst Jandl's oeö, 1964.
// GPU port; the original masks and palette repeat across a dotted field, without the info window.
export default {
    label:'oeö · nkint',chars:'·eoö',
    field:`
    float polygon(vec2 p,float edges,float t){
        float a=(atan(p.x,p.y)+2.0+t*3.14159265359)/6.28318530718;
        float b=(floor(a*edges)+0.5)/edges;
        return smoothstep(0.3,0.31,length(p)*cos((a-b)*6.28318530718));
    }
    vec4 art(vec2 p,float t){
        vec2 st=(fract(p/0.65+0.5)-0.5)*1.1;
        float triangle=polygon(st+vec2(0,cos(t*2.1)*0.5),3.0,t*0.2)<=0.1?1.0:0.0;
        float square=polygon(st+vec2(cos(t*2.3)*0.5,0),4.0,-t*0.4)<=0.1?2.0:0.0;
        float i=triangle+square;
        vec3 paint=i==1.0?vec3(0.322,0.494,0.659):i==2.0?vec3(0.733,0.165,0.110):vec3(0.875,0.651,0.212);
        return vec4(paint,i);
    }`,
}

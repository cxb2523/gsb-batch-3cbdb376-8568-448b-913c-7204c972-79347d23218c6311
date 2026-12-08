// GPU adaptation of bas3line/ascii mobius-strip.ts, MIT. See LICENSES.md.
export default {
    label:'Möbius · bas3line',chars:'.:-=+*#%@',
    mesh:{samples:720*40,gap:0.3,separation:1/12,
        shader:`
        void surface(float id,out vec3 p,out vec3 n,out float along,out float tone,out float rim){
            float i=floor(id/40.0),j=mod(id,40.0);
            float u=i/720.0*6.2832,v=-0.46+0.92*j/39.0;
            float cu=cos(u),su=sin(u),ch=cos(u*0.5),sh=sin(u*0.5),h=1.0+v*ch;
            p=vec3(h*cu,h*su,v*sh);
            vec3 du=vec3(-v*0.5*sh*cu-h*su,-v*0.5*sh*su+h*cu,v*0.5*ch);
            vec3 dv=vec3(ch*cu,ch*su,sh);
            n=normalize(cross(du,dv));along=i/720.0;tone=0.1*ch;rim=(j==0.0||j==39.0)?0.45:1.0;
        }
        mat3 rotation(float t){
            float s=2.6+t*0.35,a=1.0-0.2*cos(t*0.3);
            return mat3(cos(s),cos(a)*sin(s),-sin(a)*sin(s),-sin(s),cos(a)*cos(s),-sin(a)*cos(s),0,sin(a),cos(a));
        }
        float lighting(vec3 n,float tone,float rim){
            float side=n.z<0.0?-1.0:1.0;n*=side;
            float diff=max(0.0,dot(n,normalize(vec3(-0.35,0.8,0.5))));
            float fill=max(0.0,dot(n,normalize(vec3(0.3,-0.3,0.9))));
            return (0.06+diff*0.82+fill*0.22+side*tone)*rim;
        }
        const float camera=6.0,extent=1.7;
        `,
    },
}

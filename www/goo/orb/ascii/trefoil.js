// GPU adaptation of bas3line/ascii torus-knot.ts, MIT. See LICENSES.md.
export default {
    label:'Trefoil · bas3line',chars:'.:-=+*#%@',
    mesh:{samples:720*32,gap:0.28*0.9,separation:1/16,
        shader:`
        vec3 curve(float u){float r=2.0+cos(3.0*u);return vec3(r*cos(2.0*u),r*sin(2.0*u),-sin(3.0*u));}
        void surface(float id,out vec3 p,out vec3 n,out float along,out float tone,out float rim){
            float i=floor(id/32.0),j=mod(id,32.0),u=i/720.0*6.2832,v=j/32.0*6.2832;
            vec3 c=curve(u),t=normalize(curve(u+0.001)-c);
            vec3 a=normalize(vec3(t.y,-t.x,0)),b=cross(t,a);
            n=a*cos(v)+b*sin(v);p=c+0.28*n;along=i/720.0;tone=0.0;rim=1.0;
        }
        mat3 rotation(float t){
            float s=t*0.3,a=0.48-0.28*cos(t*0.35);
            return mat3(cos(s),cos(a)*sin(s),sin(a)*sin(s),-sin(s),cos(a)*cos(s),sin(a)*cos(s),0,-sin(a),cos(a));
        }
        float lighting(vec3 n,float tone,float rim){
            vec3 l=normalize(vec3(-0.35,0.45,1)),h=normalize(l+vec3(0,0,1));
            return min(1.0,0.08+max(0.0,dot(n,l))*0.8+pow(max(0.0,dot(n,h)),24.0)*0.5);
        }
        const float camera=11.0,extent=3.9;
        `,
    },
}

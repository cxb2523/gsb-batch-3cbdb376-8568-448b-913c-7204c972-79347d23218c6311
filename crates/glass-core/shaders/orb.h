// Shared glass optics. A host binds seven geometry and four appearance float4 slots and the scene texture beneath the lens.
// Coordinates run downwards in the core's canvas, independent of display density.
inline float2 orbLight(float angle) { return float2(sin(angle),-cos(angle)); }
inline float4 orbInverse(float4 m) { return float4(m.w,-m.y,-m.z,m.x)/(m.x*m.w-m.y*m.z); }

// Contained sources can breathe past one part of the same elastic surface.
inline float orbContentCoverage(float3 surface, float time) {
    float inside=1.0-smoothstep(-3.0,3.0,surface.x);
    float pulse=pow(max(sin(time*0.33-0.6),0.0),4.0);
    float2 direction=orbLight(0.85+0.8*sin(time*0.17));
    float plume=0.42+0.5*pow(max(dot(surface.yz,direction),0.0),3.0)*pulse;
    float escape=plume*exp(-max(surface.x,0.0)/125.0);
    return max(inside,escape);
}

// Raster hosts can prepare lens-constant values in the vertex stage.
#ifndef ORB_LIGHT
#define ORB_LIGHT orbLight(U[2].w)
#define ORB_INVERSE orbInverse(U[1])
#endif

struct OrbGlass {
    ORB_BOUND

    float3 circle(float2 p, float2 center, float radius) {
        float2 offset = p-center;
        float distance = length(offset);
        return float3(distance-radius,offset/max(distance,0.0001));
    }

    float3 field(float2 p) {
#ifdef ORB_SHAPE_SCALE
        if (ORB_SHAPE_SCALE>0.0) {
            float3 custom = shapeField(p/ORB_SHAPE_SCALE);
            return float3(custom.x*ORB_SHAPE_SCALE,custom.yz);
        }
#endif
        float3 result = circle(p,float2(0.0),U[0].z);
        for (int i=3; i<7; i++) {
            float3 next = circle(p,U[i].xy,U[i].z);
            float k = U[2].z*clamp(0.5-0.5*dot(result.yz,next.yz),0.0,1.0);
            if (k<0.0001) {
                if (next.x<result.x) result=next;
            } else {
                float h = clamp(0.5+0.5*(result.x-next.x)/k,0.0,1.0);
                result = mix(result,next,h);
                result.x -= k*h*(1.0-h);
            }
        }
        return result;
    }

        float profile(float depth, float height) {
        float t = clamp(depth/height,0.0,1.0);
        return 1.0-sqrt(t*(2.0-t));
    }

    float4 spectrum(float2 source, float2 spread) {
        float3 color = float3(0.0);
        float alpha = 0.0;
        for (int i=0; i<7; i++) {
            float wavelength = 1.0-float(i)/3.0;
            float4 texel = tap((source+spread*wavelength)/U[0].y);
            float3 rgb = texel.rgb+P[0].rgb*(1.0-texel.a);
            color += rgb*float3(max(wavelength,0.0)*0.5,
                               (1.0-abs(wavelength))/3.0,
                               max(-wavelength,0.0)*0.5);
            alpha += texel.a/7.0;
        }
        return float4(color,alpha);
    }

    float gaussianTail(float x) {
        x = clamp(x,-2.0,2.0);
        float q = x*x;
        return (((0.0029544830322265625*q-0.034454345703125)*q+0.168212890625)*q-0.560546875)*x+0.5;
    }

    float highlight(float d, float aa, float2 normal, float2 direction, float height, float spread, float amount, float taper) {
        float depth = -d;
        float falloff = mix(depth<height ? 1.0 : 0.0,1.0-clamp(depth/height,0.0,1.0),taper);
        float band = clamp(0.5+depth/aa,0.0,1.0)*clamp(0.5+(height-depth)/aa,0.0,1.0);
        float angular = clamp((dot(normal,direction)-cos(spread))/(1.0-cos(spread)),0.0,1.0);
        float h = falloff*band*angular;
        return h/(1.0+(1.0/amount-2.0)*(1.0-h));
    }

    float2 vector(float2 v) {
        float4 inverse = ORB_INVERSE;
        return float2(dot(inverse.xy,v),dot(inverse.zw,v));
    }

    float4 pixel(float2 position) {
        float canvas = U[0].y;
        float2 middle = float2(canvas*0.5);
        float2 q = position-middle-U[2].xy;
        float2 p = float2(dot(U[1].xy,q),dot(U[1].zw,q));
        float3 surface = field(p);
        float d = surface.x;
        float aa = max(fwidth(d),0.0001);
        float inside = clamp(0.5-d/aa,0.0,1.0);
        float2 normal = surface.yz/max(length(surface.yz),0.0001);
        float4 base = baseTap(position/canvas);
        float outsideFade = 100.0;
        // Beyond the edge, transparent content on black with no outer shadow contributes
        // nothing. Keep derivative quads around the edge intact for refracted texture taps.
        if (d>max(outsideFade,2.0*aa) && base.a==0.0 && P[1].y==0.0 && dot(P[0].rgb,P[0].rgb)==0.0) {
            return float4(0.0);
        }
        base = float4(base.rgb+P[0].rgb*(1.0-base.a),1.0);
        float4 outside = float4(mix(base.rgb,float3(P[3].y),P[1].y*gaussianTail((d-P[1].w)/P[1].z)),1.0);
        outside.a = 1.0;
        float backdrop = 1.0;
        float4 color = outside;
        // Refraction cannot affect pixels outside the lens. Leave complete derivative quads
        // around its edge so implicit texture gradients retain the same mip selection.
        if (d<=max(outsideFade,2.0*aa)) {
            float depth = max(-d,0.0);
            float bend = -P[0].w*profile(depth,100.0);
            float fringe = P[1].x*profile(depth-50.0,300.0);
            float4 scene = spectrum(position+vector(normal*bend),vector(float2(normal.y,normal.x)*fringe));
            float luminance = dot(scene.rgb,float3(0.2126,0.7152,0.0722));
            // Face tint and inner shadow shade the backdrop, not opaque artwork beneath it.
            scene.rgb += float3(P[2].y-P[2].z*luminance)*(1.0-scene.a);
            backdrop = 1.0-inside*scene.a;
            color = mix(outside,scene,inside);
        }
        float ring = field(p+float2(0.0,-200.0)).x;
        float shadow = P[2].x*clamp(gaussianTail(ring/54.0*0.70710659)-gaussianTail((ring+60.0)/54.0*0.70710659),0.0,1.0);
        color.rgb *= 1.0-shadow*backdrop;
        float2 key = ORB_LIGHT;
        float2 edge = float2(key.y,-key.x);
        float bevel = highlight(d,aa,normal,edge,54.0,2.0944,0.02,0.75)+highlight(d,aa,normal,-edge,54.0,2.0944,0.02,0.75);
        color.rgb *= float3(1.0)-0.8*bevel*(float3(3.0)-2.0*color.rgb);
        color.rgb *= 1.0-0.01*(1.0-clamp(d/outsideFade,0.0,1.0))*backdrop;
        float sharp = highlight(d,aa,normal,key,6.0,1.0472,0.08,1.0)+highlight(d,aa,normal,-key,6.0,1.0472,0.08,1.0);
        float diffuse = highlight(d,aa,normal,key,108.0,2.0944,P[3].x,1.0)+highlight(d,aa,normal,-key,108.0,2.0944,P[3].x,1.0);
        color.rgb += float3(P[2].w*(sharp+diffuse-sharp*diffuse));
        // P[3].z selects a scene already drawn by the host, rather than a flat backdrop.
        float3 underlying = mix(P[0].rgb,base.rgb,P[3].z);
        color.rgb = clamp(color.rgb,float3(0.0),float3(1.0));
        float3 coverage = max((underlying-color.rgb)/max(underlying,float3(0.00001)),
                              (color.rgb-underlying)/max(float3(1.0)-underlying,float3(0.00001)));
        float alpha = max(inside,clamp(max(coverage.r,max(coverage.g,coverage.b)),0.0,1.0));
        return float4(color.rgb-underlying*(1.0-alpha),alpha);
    }
};

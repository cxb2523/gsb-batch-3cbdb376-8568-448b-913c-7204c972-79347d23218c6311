#include <metal_stdlib>
#include <SwiftUI/SwiftUI_Metal.h>
using namespace metal;

#define ORB_BOUND device const float4 *U; device const float4 *P; SwiftUI::Layer scene; \
    float4 tap(float2 uv) { return float4(scene.sample((uv+(U[0].w/U[0].y-1.0)*0.5)*U[0].x)); } \
    float4 baseTap(float2 uv) { return tap(uv); }
#include "../../crates/glass-core/shaders/orb.h"

[[ stitchable ]] half4 orbGlass(float2 position, SwiftUI::Layer layer, device const void *slots, int bytes, device const void *appearance, int appearanceBytes) {
    device const float4 *U = (device const float4 *)slots;
    OrbGlass glass = { U, (device const float4 *)appearance, layer };
    return half4(glass.pixel(position * U[0].y/U[0].x-(U[0].w-U[0].y)*0.5));
}

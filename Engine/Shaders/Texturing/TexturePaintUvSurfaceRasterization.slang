/*============================================================================================================================================
                                                  TEXTUREPAINTUVSURFACERASTERIZATION.SLANG
============================================================================================================================================*/
// 🧩 Pure-GPU UV-space surface G-buffer rasterizer exporting WorldPos+Mask, SmoothNormal+Part, Tangent+Island, and Curvature+AO+Wire.

#include "TexturePaintShaderLayouts.slang"

[[vk::binding(0, 0)]] ConstantBuffer<GpuPaintUvRasterConfig> UvConfig;
[[vk::binding(1, 0)]] StructuredBuffer<GpuPaintSurfaceVertex> SurfaceVertices;

struct PaintUvVertexOut
{
    float4 ClipPos       : SV_Position;
    float3 WorldPos      : TEXCOORD0;
    float3 SmoothNormal  : TEXCOORD1;
    float3 Tangent       : TEXCOORD2;
    float3 Bitangent     : TEXCOORD3;
    float2 BaryXY        : TEXCOORD4;
    nointerpolation float PartOrdinal   : TEXCOORD5;
    nointerpolation float IslandOrdinal : TEXCOORD6;
    nointerpolation float WireEnable    : TEXCOORD7;
};

struct PaintUvMrtOut
{
    float4 UvPosMask    : SV_Target0; // xyz = WorldPos, w = ValidMask (1.0)
    float4 UvNormPart   : SV_Target1; // xyz = WorldNormal, w = PartOrdinal
    float4 UvTangIsland : SV_Target2; // xyz = WorldTangent, w = IslandOrdinal
    float4 UvCurvAoWire : SV_Target3; // x = Curvature [0..1, 0.5=flat, >0.5=convex, <0.5=concave], y = CavityAO [0..1], z = Handedness, w = WireEdge
};

[shader("vertex")]
PaintUvVertexOut VertexEntry(uint VertexId : SV_VertexID)
{
    GpuPaintSurfaceVertex V = SurfaceVertices[VertexId];
    PaintUvVertexOut Out;
    float NdcX = V.UvCoordU * 2.0 - 1.0;
    float NdcY = (1.0 - V.UvCoordV) * 2.0 - 1.0; // Row 0 = V=1 top matching Frontier UV convention
    Out.ClipPos       = float4(NdcX, NdcY, 0.5, 1.0);
    Out.WorldPos      = V.Position;
    Out.SmoothNormal  = V.SmoothNormal;
    Out.Tangent       = V.Tangent;
    Out.Bitangent     = V.Bitangent * V.Handedness;
    Out.BaryXY        = float2(V.BarycentricX, V.BarycentricY);
    Out.PartOrdinal   = V.PartOrdinal;
    Out.IslandOrdinal = V.IslandOrdinal;
    Out.WireEnable    = V.WireMask;
    return Out;
}

[shader("fragment")]
PaintUvMrtOut FragmentEntry(PaintUvVertexOut In)
{
    float3 N = normalize(In.SmoothNormal);
    float3 T = normalize(In.Tangent - N * dot(N, In.Tangent));
    float3 B = normalize(In.Bitangent - N * dot(N, In.Bitangent));
    float  Handedness = (dot(cross(N, T), B) >= 0.0) ? 1.0 : -1.0;

    // Analytic UV-derivative surface mean curvature & cavity self-occlusion
    float3 dPosDu = ddx(In.WorldPos);
    float3 dPosDv = ddy(In.WorldPos);
    float3 dNrmDu = ddx(N);
    float3 dNrmDv = ddy(N);
    float  PosMetric = max(1.0e-5, length(dPosDu) + length(dPosDv));
    float  SignedCurv = (dot(dNrmDu, dPosDu) + dot(dNrmDv, dPosDv)) / max(1.0e-5, PosMetric * max(0.08, UvConfig.BoundsMinDiag.w * 0.12));
    float  Curvature01 = saturate(0.5 + SignedCurv * max(0.25, UvConfig.BoundsMaxPad.w));

    float3 BoundsSpan = max(float3(1.0e-3), UvConfig.BoundsMaxPad.xyz - UvConfig.BoundsMinDiag.xyz);
    float3 NormBoxPos = saturate((In.WorldPos - UvConfig.BoundsMinDiag.xyz) / BoundsSpan);
    float  GroundProx = saturate(NormBoxPos.z * 2.2);
    float  Concavity  = saturate((0.5 - Curvature01) * 2.2);
    float  CavityAo   = saturate((0.68 + 0.32 * GroundProx) * (1.0 - Concavity * 0.55) * (0.78 + 0.22 * (N.z * 0.5 + 0.5)));

    // Anti-aliased UV island triangle wireframe
    float3 Bary = float3(In.BaryXY, max(0.0, 1.0 - In.BaryXY.x - In.BaryXY.y));
    float3 FW   = max(fwidth(Bary), float3(1.0e-5));
    float3 Edge = smoothstep(float3(0.0), FW * 1.45, Bary);
    float  Wire = (1.0 - min(Edge.x, min(Edge.y, Edge.z))) * In.WireEnable;

    PaintUvMrtOut Out;
    Out.UvPosMask    = float4(In.WorldPos, 1.0);
    Out.UvNormPart   = float4(N, In.PartOrdinal);
    Out.UvTangIsland = float4(T, In.IslandOrdinal);
    Out.UvCurvAoWire = float4(Curvature01, CavityAo, Handedness, Wire);
    return Out;
}

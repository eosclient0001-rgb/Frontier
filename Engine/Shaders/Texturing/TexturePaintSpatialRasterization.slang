/*============================================================================================================================================
                                                  TEXTUREPAINTSPATIALRASTERIZATION.SLANG
============================================================================================================================================*/
// 🧩 Hardware Vulkan 1.3 3D mesh G-buffer & R32G32B32A32_UINT surface pick rasterizer (Reverse-Z depth [1.0 -> 0.0]).

#include "TexturePaintShaderLayouts.slang"

[[vk::binding(0, 0)]] ConstantBuffer<GpuPaintSpatialResolveConfig> SpatialCfg;
[[vk::binding(1, 0)]] StructuredBuffer<GpuPaintSurfaceVertex>      SurfaceVertices;

struct SpatialVertexOut
{
    float4 ClipPos       : SV_Position;
    float3 WorldPos      : TEXCOORD0;
    float3 SmoothNormal  : TEXCOORD1;
    float3 Tangent       : TEXCOORD2;
    float2 UvCoord       : TEXCOORD3;
    float2 BaryXY        : TEXCOORD4;
    nointerpolation float Handedness    : TEXCOORD5;
    nointerpolation float PartOrdinal   : TEXCOORD6;
    nointerpolation float IslandOrdinal : TEXCOORD7;
    nointerpolation uint  TriangleId    : TEXCOORD8;
};

struct SpatialMrtOut
{
    float4 UvPartIsland : SV_Target0; // x = U, y = V, z = PartOrdinal, w = IslandOrdinal
    float4 WorldPosWire : SV_Target1; // xyz = WorldPos, w = AntiAliasedWireframe
    float4 NormalHand   : SV_Target2; // xyz = SmoothNormal, w = Handedness
    float4 TangentHit   : SV_Target3; // xyz = Tangent, w = ValidHitMask (1.0)
    uint4  PickPayload  : SV_Target4; // x = PartId+1, y = IslandId+1, z = PackedUV16, w = TriangleId+1
};

[shader("vertex")]
SpatialVertexOut VertexEntry(uint VertexId : SV_VertexID)
{
    GpuPaintSurfaceVertex V = SurfaceVertices[VertexId];
    SpatialVertexOut Out;
    Out.ClipPos       = mul(SpatialCfg.ViewProjMatrix, float4(V.Position, 1.0));
    Out.WorldPos      = V.Position;
    Out.SmoothNormal  = V.SmoothNormal;
    Out.Tangent       = V.Tangent;
    Out.UvCoord       = float2(V.UvCoordU, V.UvCoordV);
    Out.BaryXY        = float2(V.BarycentricX, V.BarycentricY);
    Out.Handedness    = V.Handedness;
    Out.PartOrdinal   = V.PartOrdinal;
    Out.IslandOrdinal = V.IslandOrdinal;
    Out.TriangleId    = VertexId / 3u;
    return Out;
}

[shader("fragment")]
SpatialMrtOut FragmentEntry(SpatialVertexOut In)
{
    float3 N = normalize(In.SmoothNormal);
    float3 T = normalize(In.Tangent - N * dot(N, In.Tangent));

    float3 Bary = float3(In.BaryXY, max(0.0, 1.0 - In.BaryXY.x - In.BaryXY.y));
    float3 FW   = max(fwidth(Bary), float3(1.0e-5));
    float3 Edge = smoothstep(float3(0.0), FW * 1.45, Bary);
    float  Wire = 1.0 - min(Edge.x, min(Edge.y, Edge.z));

    uint QuantU = uint(clamp(In.UvCoord.x, 0.0, 1.0) * 65535.0 + 0.5);
    uint QuantV = uint(clamp(In.UvCoord.y, 0.0, 1.0) * 65535.0 + 0.5);
    uint PackedUv = (QuantU & 0xFFFFu) | ((QuantV & 0xFFFFu) << 16u);

    SpatialMrtOut Out;
    Out.UvPartIsland = float4(In.UvCoord.x, In.UvCoord.y, In.PartOrdinal, In.IslandOrdinal);
    Out.WorldPosWire = float4(In.WorldPos, Wire);
    Out.NormalHand   = float4(N, In.Handedness);
    Out.TangentHit   = float4(T, 1.0);
    Out.PickPayload  = uint4(
        uint(max(0.0, In.PartOrdinal) + 0.5) + 1u,
        uint(max(0.0, In.IslandOrdinal) + 0.5) + 1u,
        PackedUv,
        In.TriangleId + 1u);
    return Out;
}

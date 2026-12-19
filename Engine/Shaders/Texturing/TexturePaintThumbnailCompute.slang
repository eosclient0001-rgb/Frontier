/*============================================================================================================================================
                                                  TEXTUREPAINTTHUMBNAILCOMPUTE.SLANG
============================================================================================================================================*/
// 🧩 Pure-GPU batch thumbnail kernel rendering 16 Stamp Studio preset sheets & per-layer 22-channel preview swatches on Vulkan 1.3.

#include "TexturePaintShaderLayouts.slang"

struct GpuPaintThumbnailConfig
{
    uint4  TileAndCounts; // x = TileSizePx, y = LayerCount, z = StampCount (16), w = AtlasResPx
    float4 InkTintRgba;   // rgb = ActiveStampTint, a = Reserved
};

[[vk::binding(0, 0)]] ConstantBuffer<GpuPaintThumbnailConfig>      ThumbCfg;
[[vk::binding(1, 0)]] StructuredBuffer<GpuPaintLayerDescriptor>    LayersBuffer;
[[vk::binding(2, 0)]] Texture2DArray<float4>                       PersistentLayerColors;
[[vk::binding(3, 0)]] SamplerState                                 LinearClampSampler;
[[vk::binding(4, 0)]] [format("rgba8")] RWTexture2D<float4>        OutStampSheetRgba8; // (TileSizePx * 4) x (TileSizePx * 4)
[[vk::binding(5, 0)]] [format("rgba8")] RWTexture2D<float4>        OutLayerStripRgba8; // (TileSizePx * MaxLayers) x TileSizePx

[shader("compute")]
[numthreads(8, 8, 1)]
void StampSheetEntry(uint3 Tid : SV_DispatchThreadID)
{
    uint TilePx = max(16u, ThumbCfg.TileAndCounts.x);
    uint SheetW = TilePx * 4u;
    if (Tid.x >= SheetW || Tid.y >= SheetW)
    {
        return;
    }

    uint Col = Tid.x / TilePx;
    uint Row = Tid.y / TilePx;
    uint StampOrd = Row * 4u + Col;

    float2 LocalUv = (float2(Tid.x % TilePx, Tid.y % TilePx) + 0.5) / float(TilePx);
    float2 LocalP  = LocalUv * 2.0 - 1.0;

    float2 CovRel = EvaluateStampPresetGpu(LocalP * 1.08, StampOrd, 0x2468u + StampOrd * 31u);
    float  Cov    = saturate(CovRel.x);
    float  Relief = saturate(CovRel.y);

    // Crisp studio dark well + lit relief highlight on each GPU stamp specimen
    float3 WellBg = float3(0.047, 0.051, 0.059);
    float3 InkCol = lerp(float3(0.84, 0.86, 0.90), ThumbCfg.InkTintRgba.rgb, 0.35) * (0.72 + 0.36 * Relief);
    float3 FinalRgb = lerp(WellBg, InkCol, Cov);
    OutStampSheetRgba8[int2(Tid.xy)] = float4(saturate(FinalRgb), 1.0);
}

[shader("compute")]
[numthreads(8, 8, 1)]
void LayerStripEntry(uint3 Tid : SV_DispatchThreadID)
{
    uint TilePx     = max(16u, ThumbCfg.TileAndCounts.x);
    uint LayerCount = ThumbCfg.TileAndCounts.y;
    if (Tid.y >= TilePx || Tid.x >= TilePx * max(1u, LayerCount))
    {
        return;
    }

    uint LayerIdx = Tid.x / TilePx;
    if (LayerIdx >= LayerCount)
    {
        OutLayerStripRgba8[int2(Tid.xy)] = float4(0.08, 0.08, 0.10, 1.0);
        return;
    }

    float2 Uv = (float2(Tid.x % TilePx, Tid.y) + 0.5) / float(TilePx);
    int2 ChkCell = int2(floor(Uv * 4.0));
    float Chk = float((ChkCell.x + ChkCell.y) & 1);
    float3 Bg = lerp(float3(0.10, 0.11, 0.13), float3(0.16, 0.17, 0.20), Chk);

    GpuPaintLayerDescriptor L = LayersBuffer[LayerIdx];
    uint Cat = L.Header.x;
    float3 Col = L.ColorPrimary.rgb;
    float  Cov = 1.0;

    if (Cat == 0u || Cat == 3u || Cat == 4u)
    {
        uint AtlasRes = max(1u, ThumbCfg.TileAndCounts.w);
        int2 PCoord = clamp(int2(Uv * float(AtlasRes)), int2(0, 0), int2(int(AtlasRes) - 1, int(AtlasRes) - 1));
        float4 Sampled = PersistentLayerColors.Load(int4(PCoord, int(L.Header.z), 0));
        Col = Sampled.rgb;
        Cov = Sampled.a;
    }
    else if (Cat == 1u)
    {
        uint FillPat = L.ChannelMasks.z;
        if (FillPat == 1u)      Col = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, Uv.x);
        else if (FillPat == 2u) Col = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, saturate(length(Uv - 0.5) * 1.8));
        else if (FillPat == 3u) Col = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, Chk);
        else if (FillPat == 5u) Col = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, step(0.5, frac(Uv.x * 4.0)));
    }
    else if (Cat == 2u)
    {
        float Grain = PaintFbm2D(Uv * max(3.0, L.PbrScalars4.y * 0.5), 0x551u + LayerIdx);
        float Sphere = saturate(1.0 - length((Uv - 0.5) * 2.1));
        Col = L.ColorPrimary.rgb * (0.55 + 0.55 * Sphere) * lerp(1.0, 0.85 + 0.30 * Grain, L.PbrScalars4.z);
        Cov = smoothstep(0.0, 0.08, Sphere);
    }
    else if (Cat == 5u)
    {
        float Wear = PaintFbm2D(Uv * 6.0, 0x993u + LayerIdx);
        Cov = smoothstep(0.30, 0.72, Wear * saturate(L.UvOffsetAndWear.y * 1.4));
    }
    else if (Cat == 6u)
    {
        uint PtCount = min(8u, uint(max(0.0, L.SubsurfTailGradMeta.z) + 0.5));
        if (PtCount >= 2u)
        {
            Col = lerp(L.GradPointColors[0].rgb, L.GradPointColors[1].rgb, saturate((Uv.x + Uv.y) * 0.5));
        }
    }

    float3 FinalRgb = lerp(Bg, Col, saturate(Cov));
    OutLayerStripRgba8[int2(Tid.xy)] = float4(saturate(FinalRgb), 1.0);
}

/*============================================================================================================================================
                                                  TEXTUREPAINTLAYERSTACKCOMPUTE.SLANG
============================================================================================================================================*/
// 🧩 Pure-GPU 22-channel OpenPBR 1.1 layer-stack compositor (8 layer categories, 10 blend modes, smart wear & 3D gradients) + UV gutter dilation.

#include "TexturePaintShaderLayouts.slang"

[[vk::binding(0, 0)]] ConstantBuffer<GpuPaintLayerStackConfig>      StackCfg;
[[vk::binding(1, 0)]] StructuredBuffer<GpuPaintLayerDescriptor>     LayersBuffer;
[[vk::binding(2, 0)]] Texture2D<float4>                             UvPosMaskTex;
[[vk::binding(3, 0)]] Texture2D<float4>                             UvNormPartTex;
[[vk::binding(4, 0)]] Texture2D<float4>                             UvCurvAoWireTex;
[[vk::binding(5, 0)]] Texture2DArray<float4>                        PersistentLayerColors; // Slice per persistent layer
[[vk::binding(6, 0)]] Texture2DArray<float4>                        PersistentLayerPbrA;
[[vk::binding(7, 0)]] Texture2DArray<float4>                        PersistentLayerPbrB;
[[vk::binding(8, 0)]] Texture2D<float4>                             CustomPatternColorTex;
[[vk::binding(9, 0)]] Texture2D<float4>                             CustomPatternPbrATex;
[[vk::binding(10, 0)]] Texture2D<float4>                            ExternalBakedCurvAoTex; // r=Curv, g=AO, b=Cavity, a=Valid
[[vk::binding(11, 0)]] SamplerState                                 LinearWrapSampler;
[[vk::binding(12, 0)]] [format("rgba16f")] RWTexture2D<float4>      StackedColor;      // rgb=Albedo, a=Opacity
[[vk::binding(13, 0)]] [format("rgba16f")] RWTexture2D<float4>      StackedPbrPackA;   // Roughness, Metalness, Height, NormalStr
[[vk::binding(14, 0)]] [format("rgba16f")] RWTexture2D<float4>      StackedPbrPackB;   // Occlusion, Emissive, GlowPower, Clearcoat
[[vk::binding(15, 0)]] [format("rgba16f")] RWTexture2D<float4>      StackedPbrPackC;   // CoatRough, Sheen, SheenRough, Specular
[[vk::binding(16, 0)]] [format("rgba16f")] RWTexture2D<float4>      StackedPbrPackD;   // Anisotropy, Iridescence, IridFilmNm, Subsurface
[[vk::binding(17, 0)]] [format("rgba16f")] RWTexture2D<float4>      StackedPbrExtra;   // SpecTint.rgb (or Subsurf/Sheen tint mix), Transmission

float3 BlendPaintColor(float3 Dst, float3 Src, uint Mode)
{
    if (Mode == 1u) // Multiply
    {
        return Dst * Src;
    }
    if (Mode == 2u) // Screen
    {
        return 1.0 - (1.0 - Dst) * (1.0 - Src);
    }
    if (Mode == 3u) // Overlay
    {
        float3 Lo = 2.0 * Dst * Src;
        float3 Hi = 1.0 - 2.0 * (1.0 - Dst) * (1.0 - Src);
        return select(Dst < 0.5, Lo, Hi);
    }
    if (Mode == 4u) // SoftLight
    {
        float3 Lo = Dst - (1.0 - 2.0 * Src) * Dst * (1.0 - Dst);
        float3 Hi = Dst + (2.0 * Src - 1.0) * (sqrt(max(float3(0.0), Dst)) - Dst);
        return select(Src < 0.5, Lo, Hi);
    }
    if (Mode == 5u) // HardLight
    {
        float3 Lo = 2.0 * Dst * Src;
        float3 Hi = 1.0 - 2.0 * (1.0 - Dst) * (1.0 - Src);
        return select(Src < 0.5, Lo, Hi);
    }
    if (Mode == 6u) // LinearDodge (Add)
    {
        return saturate(Dst + Src);
    }
    if (Mode == 7u) // ColorBurn
    {
        return float3(
            Src.r <= 1.0e-4 ? 0.0 : saturate(1.0 - (1.0 - Dst.r) / Src.r),
            Src.g <= 1.0e-4 ? 0.0 : saturate(1.0 - (1.0 - Dst.g) / Src.g),
            Src.b <= 1.0e-4 ? 0.0 : saturate(1.0 - (1.0 - Dst.b) / Src.b));
    }
    if (Mode == 8u) // Lighten
    {
        return max(Dst, Src);
    }
    if (Mode == 9u) // Darken
    {
        return min(Dst, Src);
    }
    return Src;
}

float2 TransformLayerUv(float2 BaseUv, GpuPaintLayerDescriptor L)
{
    float Scale = max(0.05, L.OpacityAndUvXform.y);
    float Rot   = L.OpacityAndUvXform.z;
    float2 Off  = float2(L.OpacityAndUvXform.w, L.UvOffsetAndWear.x);
    float2 Centered = BaseUv - 0.5 - Off;
    float Cr = cos(Rot), Sr = sin(Rot);
    float2 RotP = float2(Centered.x * Cr + Centered.y * Sr, -Centered.x * Sr + Centered.y * Cr);
    return RotP / Scale + 0.5;
}

float EvaluateTriplanarNoise(float3 WorldPos, float3 WorldNormal, float Scale, uint Seed)
{
    float3 Blend = abs(WorldNormal);
    Blend = pow(max(Blend, float3(1.0e-4)), 4.0);
    Blend /= max(1.0e-4, Blend.x + Blend.y + Blend.z);

    float Nx = PaintFbm2D(WorldPos.yz * Scale, Seed ^ 0x101u);
    float Ny = PaintFbm2D(WorldPos.xz * Scale, Seed ^ 0x202u);
    float Nz = PaintFbm2D(WorldPos.xy * Scale, Seed ^ 0x303u);
    return Nx * Blend.x + Ny * Blend.y + Nz * Blend.z;
}

float EvaluateProceduralLayerMask(GpuPaintLayerDescriptor L, float2 Uv, float3 WorldPos, float3 WorldNormal, float Curv01, float CavityAo)
{
    uint Opt = L.Header.w;
    if ((Opt & 1u) == 0u)
    {
        return 1.0;
    }
    bool  Invert   = (Opt & 2u) != 0u;
    float Scale    = max(0.5, L.MaskParams.x);
    float Contrast = clamp(L.MaskParams.y, 0.05, 4.0);
    float Coverage = saturate(L.MaskParams.z);
    uint  Seed     = uint(max(0.0, L.MaskParams.w) + 0.5);

    float N = ((Opt & 4u) != 0u)
        ? EvaluateTriplanarNoise(WorldPos, WorldNormal, Scale * 1.5, Seed)
        : PaintFbm2D(Uv * Scale, Seed);
    float EdgeBias = lerp(1.0, saturate(Curv01 * 1.35 * (0.55 + 0.45 * CavityAo)), 0.25);
    float Shifted  = saturate((N * EdgeBias - (1.0 - Coverage)) * (1.0 + Contrast * 2.5) + 0.5);
    return Invert ? (1.0 - Shifted) : Shifted;
}

[shader("compute")]
[numthreads(8, 8, 1)]
void CompositeEntry(uint3 Tid : SV_DispatchThreadID)
{
    uint ResPx = StackCfg.CountsAndFlags.x;
    if (Tid.x >= ResPx || Tid.y >= ResPx)
    {
        return;
    }

    int2   Coord      = int2(Tid.xy);
    float4 PosMask    = UvPosMaskTex.Load(int3(Coord, 0));
    float4 NormPart   = UvNormPartTex.Load(int3(Coord, 0));
    float4 CurvAoWire = UvCurvAoWireTex.Load(int3(Coord, 0));

    bool HasSurface = (PosMask.w > 0.25);
    float2 CanonicalUv = float2((float(Coord.x) + 0.5) / float(ResPx), 1.0 - (float(Coord.y) + 0.5) / float(ResPx));

    if (!HasSurface)
    {
        StackedColor[Coord]    = float4(StackCfg.BaseSubstrateColor.rgb, 0.0);
        StackedPbrPackA[Coord] = float4(StackCfg.BaseSubstrateColor.a, 0.0, 0.50, 1.0);
        StackedPbrPackB[Coord] = float4(1.0, 0.0, 1.0, 0.0);
        StackedPbrPackC[Coord] = float4(0.15, 0.0, 0.35, 0.50);
        StackedPbrPackD[Coord] = float4(0.0, 0.0, 380.0, 0.0);
        StackedPbrExtra[Coord] = float4(1.0, 1.0, 1.0, 0.0);
        return;
    }

    float3 WorldPos    = PosMask.xyz;
    float3 WorldNormal = normalize(NormPart.xyz);
    uint   SurfPart    = uint(max(0.0, NormPart.w) + 0.5);
    float  Curv01      = CurvAoWire.x;
    float  CavityAo    = CurvAoWire.y;

    if (StackCfg.CountsAndFlags.z != 0u)
    {
        float4 ExtBake = ExternalBakedCurvAoTex.SampleLevel(LinearWrapSampler, float2(CanonicalUv.x, 1.0 - CanonicalUv.y), 0.0);
        if (ExtBake.a > 0.25)
        {
            Curv01   = ExtBake.r;
            CavityAo = ExtBake.g;
        }
    }

    // Default neutral clay substrate across all 22 OpenPBR channels
    float3 AccAlbedo     = StackCfg.BaseSubstrateColor.rgb;
    float  AccOpacity    = 1.0;
    float  AccRoughness  = StackCfg.BaseSubstrateColor.a;
    float  AccMetalness  = 0.0;
    float  AccHeight     = 0.50;
    float  AccNormalStr  = 1.0;
    float  AccOcclusion  = CavityAo;
    float  AccEmissive   = 0.0;
    float  AccGlowPower  = 1.0;
    float  AccClearcoat  = 0.0;
    float  AccCoatRough  = 0.12;
    float  AccSheen      = 0.0;
    float  AccSheenRough = 0.35;
    float  AccSpecular   = 0.50;
    float  AccAnisotropy = 0.0;
    float  AccIridesc    = 0.0;
    float  AccIridFilmNm = 380.0;
    float  AccSubsurface = 0.0;
    float3 AccSpecTint   = float3(1.0, 1.0, 1.0);
    float  AccTransm     = 0.0;

    uint LayerCount = StackCfg.CountsAndFlags.y;
    for (uint LIdx = 0u; LIdx < LayerCount; ++LIdx)
    {
        GpuPaintLayerDescriptor L = LayersBuffer[LIdx];
        uint Category   = L.Header.x;
        uint BlendMode  = L.Header.y;
        uint PaintSlot  = L.Header.z;
        uint OptBits    = L.Header.w;
        uint ChMask     = L.ChannelMasks.x;
        uint PartFilter = L.ChannelMasks.y;

        if (Category == 7u) // Folder headers already pre-multiplied into child EffectiveOpacity
        {
            continue;
        }
        if (PartFilter > 0u && (SurfPart + 1u) != PartFilter)
        {
            continue;
        }

        float LayerOpacity = saturate(L.OpacityAndUvXform.x);
        if (LayerOpacity <= 1.0e-4)
        {
            continue;
        }

        float2 LayerUv = TransformLayerUv(CanonicalUv, L);
        float  MaskVal = EvaluateProceduralLayerMask(L, LayerUv, WorldPos, WorldNormal, Curv01, CavityAo);
        if (MaskVal <= 1.0e-4)
        {
            continue;
        }

        float3 SrcRgb       = L.ColorPrimary.rgb;
        float  SrcCoverage  = 0.0;
        float  SrcRoughness = L.PbrScalars0.x;
        float  SrcMetalness = L.PbrScalars0.y;
        float  SrcHeight    = L.PbrScalars0.z;
        float  SrcNormalStr = L.PbrScalars0.w;
        float  SrcOcclusion = L.PbrScalars1.x;
        float  SrcEmissive  = L.PbrScalars1.y;
        float  SrcGlowPow   = L.PbrScalars1.z;
        float  SrcClearcoat = L.PbrScalars1.w;
        float  SrcCoatRough = L.PbrScalars2.x;
        float  SrcSheen     = L.PbrScalars2.y;
        float  SrcSheenRgh  = L.PbrScalars2.z;
        float  SrcSpecular  = L.PbrScalars2.w;
        float  SrcAniso     = L.PbrScalars3.x;
        float  SrcIrid      = L.PbrScalars3.y;
        float  SrcIridFilm  = L.PbrScalars3.z;
        float  SrcTransm    = L.PbrScalars3.w;
        float  SrcSubsurf   = L.PbrScalars4.x;
        float3 SrcSpecTint  = L.SpecularTintRgba.rgb;

        if (Category == 0u || Category == 3u || Category == 4u) // Paint, Stamp, or Text persistent GPU target
        {
            float2 SampleUv = float2(LayerUv.x, 1.0 - LayerUv.y);
            if (SampleUv.x >= 0.0 && SampleUv.x <= 1.0 && SampleUv.y >= 0.0 && SampleUv.y <= 1.0)
            {
                int2 PCoord = clamp(int2(SampleUv * float2(ResPx, ResPx)), int2(0, 0), int2(int(ResPx) - 1, int(ResPx) - 1));
                float4 PCol = PersistentLayerColors.Load(int4(PCoord, int(PaintSlot), 0));
                float4 PPa  = PersistentLayerPbrA.Load(int4(PCoord, int(PaintSlot), 0));
                float4 PPb  = PersistentLayerPbrB.Load(int4(PCoord, int(PaintSlot), 0));
                SrcRgb       = PCol.rgb;
                SrcCoverage  = PCol.a;
                SrcRoughness = PPa.x;
                SrcMetalness = PPa.y;
                SrcHeight    = PPa.z;
                SrcNormalStr = PPa.w;
                SrcClearcoat = PPb.x;
                SrcSheen     = PPb.y;
                SrcEmissive  = PPb.z;
                SrcSpecular  = PPb.w;
            }
        }
        else if (Category == 1u) // Fill Layer (Solid, Linear, Radial, Checker, Grid, Stripes, Dots, or Bridged GPU Pattern)
        {
            SrcCoverage = 1.0;
            uint FillPat = L.ChannelMasks.z;
            if ((OptBits & 8u) != 0u) // Custom Pattern bridged from PatternWorkspace
            {
                float4 PatCol = CustomPatternColorTex.SampleLevel(LinearWrapSampler, frac(LayerUv), 0.0);
                float4 PatPa  = CustomPatternPbrATex.SampleLevel(LinearWrapSampler, frac(LayerUv), 0.0);
                SrcRgb       = PatCol.rgb * L.ColorPrimary.rgb;
                SrcCoverage  = PatCol.a;
                SrcRoughness = PatPa.x;
                SrcMetalness = PatPa.y;
                SrcHeight    = PatPa.z;
            }
            else if (FillPat == 1u) // Linear Gradient
            {
                float Ang = L.ColorSecondary.a;
                float T = saturate(dot(frac(LayerUv) - 0.5, float2(cos(Ang), sin(Ang))) + 0.5);
                SrcRgb = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, T);
            }
            else if (FillPat == 2u) // Radial Gradient
            {
                float T = saturate(length(frac(LayerUv) - 0.5) * 1.85);
                SrcRgb = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, T);
            }
            else if (FillPat == 3u) // Checker
            {
                float2 C = floor(LayerUv * 8.0);
                float Chk = fmod(abs(C.x + C.y), 2.0);
                SrcRgb = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, Chk);
            }
            else if (FillPat == 4u) // Grid
            {
                float2 G = abs(frac(LayerUv * 8.0) - 0.5);
                float Line = 1.0 - smoothstep(0.04, 0.08, min(G.x, G.y));
                SrcRgb = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, Line);
                SrcHeight = lerp(SrcHeight, saturate(SrcHeight - 0.12), Line);
            }
            else if (FillPat == 5u) // Stripes
            {
                float S = 0.5 + 0.5 * sin(LayerUv.x * 8.0 * 6.2831853);
                float Band = smoothstep(0.45, 0.55, S);
                SrcRgb = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, Band);
            }
            else if (FillPat == 6u) // Polka Dots
            {
                float2 D = frac(LayerUv * 8.0) - 0.5;
                float DotMask = 1.0 - smoothstep(0.24, 0.28, length(D));
                SrcRgb = lerp(L.ColorPrimary.rgb, L.ColorSecondary.rgb, DotMask);
            }
        }
        else if (Category == 2u) // Preset OpenPBR Material Layer + Surface Micro-Grain
        {
            SrcCoverage = 1.0;
            float GrainScale = max(2.0, L.PbrScalars4.y);
            float GrainDepth = saturate(L.PbrScalars4.z);
            float Micro = ((OptBits & 4u) != 0u)
                ? EvaluateTriplanarNoise(WorldPos, WorldNormal, GrainScale * 1.8, 0x3C71u + LIdx * 37u)
                : PaintFbm2D(LayerUv * GrainScale, 0x3C71u + LIdx * 37u);
            SrcRgb       *= lerp(1.0, 0.88 + 0.24 * Micro, GrainDepth);
            SrcRoughness  = clamp(SrcRoughness + (Micro - 0.5) * 0.18 * GrainDepth, 0.03, 1.0);
            SrcHeight     = clamp(SrcHeight + (Micro - 0.5) * 0.22 * GrainDepth, 0.0, 1.0);
        }
        else if (Category == 5u) // Smart Wear Generator (EdgeWear | CreviceDirt | TopDust | TriplanarGrunge)
        {
            uint  WearMode    = L.ChannelMasks.w;
            float WearAmount  = saturate(L.UvOffsetAndWear.y);
            float WearContr   = clamp(L.UvOffsetAndWear.z, 0.1, 4.0);
            float GrungeScale = max(1.0, L.UvOffsetAndWear.w);
            float Grunge      = EvaluateTriplanarNoise(WorldPos, WorldNormal, GrungeScale * 1.6, 0x92D5u + LIdx * 53u);

            float Signal = 0.0;
            if (WearMode == 0u) // EdgeWear (convex ridges modulated by chipped grunge)
            {
                float Convex = saturate((Curv01 - 0.48) * 3.4);
                float RimExp = saturate(0.35 + 0.65 * abs(WorldNormal.z) + 0.35 * length(WorldNormal.xy));
                Signal = saturate(Convex * (0.45 + 0.85 * Grunge) * RimExp * WearAmount * 2.2);
            }
            else if (WearMode == 1u) // CreviceDirt (concave cavities + low AO)
            {
                float Concave = saturate((0.52 - Curv01) * 3.2) + saturate(1.0 - CavityAo) * 0.85;
                Signal = saturate(Concave * (0.50 + 0.75 * Grunge) * WearAmount * 1.8);
            }
            else if (WearMode == 2u) // TopDust (+Z upward-facing world surfaces)
            {
                float UpFacing = saturate(WorldNormal.z * 0.85 + 0.15);
                Signal = saturate(pow(UpFacing, 1.8) * (0.55 + 0.65 * Grunge) * WearAmount * 1.7);
            }
            else // TriplanarGrunge
            {
                Signal = saturate(Grunge * WearAmount * 1.5);
            }

            SrcCoverage = saturate(pow(max(0.0, Signal), max(0.25, 1.6 - WearContr * 0.35)));
            SrcHeight   = clamp(SrcHeight + (Grunge - 0.5) * 0.15, 0.0, 1.0);
        }
        else if (Category == 6u) // 3D Euclidean Multi-Point Gradient Layer
        {
            uint PtCount = min(8u, uint(max(0.0, L.SubsurfTailGradMeta.z) + 0.5));
            if (PtCount > 0u)
            {
                float3 WeightedCol   = float3(0.0, 0.0, 0.0);
                float  WeightedRough = 0.0;
                float  TotalW        = 0.0;
                for (uint P = 0u; P < PtCount; ++P)
                {
                    float3 PtPos = L.GradPointPosRadius[P].xyz;
                    float  PtRad = max(0.05, L.GradPointPosRadius[P].w);
                    float  Dist  = length(WorldPos - PtPos) / PtRad;
                    float  W     = 1.0 / (0.08 + Dist * Dist * Dist);
                    WeightedCol   += L.GradPointColors[P].rgb * W;
                    WeightedRough += L.GradPointColors[P].a * W;
                    TotalW        += W;
                }
                if (TotalW > 1.0e-5)
                {
                    SrcRgb       = WeightedCol / TotalW;
                    SrcRoughness = WeightedRough / TotalW;
                    SrcCoverage  = 1.0;
                }
            }
        }

        // Also composite any stamps/paint stored in this layer's persistent slot when bit 4 is raised on Fill/Material/Wear/Gradient layers
        if ((OptBits & 16u) != 0u && Category != 0u && Category != 3u && Category != 4u)
        {
            int2 PCoord = Coord;
            float4 OverlayStamp = PersistentLayerColors.Load(int4(PCoord, int(PaintSlot), 0));
            if (OverlayStamp.a > 1.0e-4)
            {
                float4 OverlayPa = PersistentLayerPbrA.Load(int4(PCoord, int(PaintSlot), 0));
                SrcRgb       = lerp(SrcRgb, OverlayStamp.rgb, OverlayStamp.a);
                SrcRoughness = lerp(SrcRoughness, OverlayPa.x, OverlayStamp.a);
                SrcMetalness = lerp(SrcMetalness, OverlayPa.y, OverlayStamp.a);
                SrcHeight    = lerp(SrcHeight, OverlayPa.z, OverlayStamp.a);
                SrcCoverage  = saturate(SrcCoverage + OverlayStamp.a * (1.0 - SrcCoverage));
            }
        }

        float Alpha = saturate(SrcCoverage * LayerOpacity * MaskVal);
        if (Alpha <= 1.0e-4)
        {
            continue;
        }

        if ((ChMask & (1u << 0u)) != 0u)
        {
            float3 Blended = BlendPaintColor(AccAlbedo, SrcRgb, BlendMode);
            AccAlbedo = lerp(AccAlbedo, Blended, Alpha);
        }
        if ((ChMask & (1u << 1u)) != 0u)  AccRoughness  = lerp(AccRoughness,  SrcRoughness, Alpha);
        if ((ChMask & (1u << 2u)) != 0u)  AccMetalness  = lerp(AccMetalness,  SrcMetalness, Alpha);
        if ((ChMask & (1u << 3u)) != 0u)  AccHeight     = clamp(AccHeight + (SrcHeight - 0.5) * Alpha, 0.0, 1.0);
        if ((ChMask & (1u << 4u)) != 0u)  AccNormalStr  = lerp(AccNormalStr,  SrcNormalStr, Alpha);
        if ((ChMask & (1u << 5u)) != 0u)  AccOcclusion  = lerp(AccOcclusion,  AccOcclusion * SrcOcclusion, Alpha);
        if ((ChMask & (1u << 6u)) != 0u)  AccOpacity    = lerp(AccOpacity,    L.ColorPrimary.a, Alpha);
        if ((ChMask & (1u << 8u)) != 0u)  AccClearcoat  = lerp(AccClearcoat,  SrcClearcoat, Alpha);
        if ((ChMask & (1u << 9u)) != 0u)  AccCoatRough  = lerp(AccCoatRough,  SrcCoatRough, Alpha);
        if ((ChMask & (1u << 10u)) != 0u) AccSheen      = lerp(AccSheen,      SrcSheen,     Alpha);
        if ((ChMask & (1u << 11u)) != 0u) AccSheenRough = lerp(AccSheenRough, SrcSheenRgh,  Alpha);
        if ((ChMask & (1u << 12u)) != 0u) AccSpecular   = lerp(AccSpecular,   SrcSpecular,  Alpha);
        if ((ChMask & (1u << 13u)) != 0u) AccSpecTint   = lerp(AccSpecTint,   SrcSpecTint,  Alpha);
        if ((ChMask & (1u << 14u)) != 0u) AccAnisotropy = lerp(AccAnisotropy, SrcAniso,     Alpha);
        if ((ChMask & (1u << 15u)) != 0u) AccIridesc    = lerp(AccIridesc,    SrcIrid,      Alpha);
        if ((ChMask & (1u << 16u)) != 0u) AccIridFilmNm = lerp(AccIridFilmNm, SrcIridFilm,  Alpha);
        if ((ChMask & (1u << 17u)) != 0u) AccTransm     = lerp(AccTransm,     SrcTransm,    Alpha);
        if ((ChMask & (1u << 18u)) != 0u) AccSubsurface = lerp(AccSubsurface, SrcSubsurf,   Alpha);
        if ((ChMask & (1u << 20u)) != 0u) AccEmissive   = lerp(AccEmissive,   SrcEmissive,  Alpha);
        if ((ChMask & (1u << 21u)) != 0u) AccGlowPower  = lerp(AccGlowPower,  SrcGlowPow,   Alpha);
    }

    StackedColor[Coord]    = float4(saturate(AccAlbedo), saturate(AccOpacity));
    StackedPbrPackA[Coord] = float4(clamp(AccRoughness, 0.03, 1.0), saturate(AccMetalness), saturate(AccHeight), clamp(AccNormalStr, 0.0, 2.0));
    StackedPbrPackB[Coord] = float4(saturate(AccOcclusion), max(0.0, AccEmissive), max(0.0, AccGlowPower), saturate(AccClearcoat));
    StackedPbrPackC[Coord] = float4(clamp(AccCoatRough, 0.03, 1.0), saturate(AccSheen), clamp(AccSheenRough, 0.03, 1.0), saturate(AccSpecular));
    StackedPbrPackD[Coord] = float4(saturate(AccAnisotropy), saturate(AccIridesc), clamp(AccIridFilmNm, 100.0, 1200.0), saturate(AccSubsurface));
    StackedPbrExtra[Coord] = float4(saturate(AccSpecTint), saturate(AccTransm));
}

//------------------------------------------------------------------------------------------------------------------------
//                                  GPU UV SEAM GUTTER DILATION PASS (ZERO DARK SEAMS)
//------------------------------------------------------------------------------------------------------------------------

[shader("compute")]
[numthreads(8, 8, 1)]
void DilateEntry(uint3 Tid : SV_DispatchThreadID)
{
    int ResPx = int(StackCfg.CountsAndFlags.x);
    if (int(Tid.x) >= ResPx || int(Tid.y) >= ResPx)
    {
        return;
    }

    int2 Coord = int2(Tid.xy);
    if (UvPosMaskTex.Load(int3(Coord, 0)).w > 0.25)
    {
        return;
    }

    // Voronoi nearest-island gutter padding: copy strictly from the closest populated UV surface texel
    // so narrow inter-island gutters NEVER blend or leak color across disconnected UV islands!
    int    BestDistSq = 999999;
    int2   BestCoord  = Coord;
    bool   FoundNear  = false;

    for (int Dy = -2; Dy <= 2; ++Dy)
    {
        for (int Dx = -2; Dx <= 2; ++Dx)
        {
            if (Dx == 0 && Dy == 0)
            {
                continue;
            }
            int2 NCoord = Coord + int2(Dx, Dy);
            if (NCoord.x < 0 || NCoord.y < 0 || NCoord.x >= ResPx || NCoord.y >= ResPx)
            {
                continue;
            }
            if (UvPosMaskTex.Load(int3(NCoord, 0)).w > 0.25)
            {
                int DistSq = Dx * Dx + Dy * Dy;
                if (DistSq < BestDistSq)
                {
                    BestDistSq = DistSq;
                    BestCoord  = NCoord;
                    FoundNear  = true;
                }
            }
        }
    }

    if (FoundNear)
    {
        StackedColor[Coord]    = float4(StackedColor[BestCoord].rgb, 1.0);
        StackedPbrPackA[Coord] = StackedPbrPackA[BestCoord];
        StackedPbrPackB[Coord] = StackedPbrPackB[BestCoord];
        StackedPbrPackC[Coord] = StackedPbrPackC[BestCoord];
        StackedPbrPackD[Coord] = StackedPbrPackD[BestCoord];
        StackedPbrExtra[Coord] = StackedPbrExtra[BestCoord];
    }
}

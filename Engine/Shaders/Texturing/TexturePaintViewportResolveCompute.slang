/*============================================================================================================================================
                                                TEXTUREPAINTVIEWPORTRESOLVECOMPUTE.SLANG
============================================================================================================================================*/
// 🧩 Pure-GPU 3D OpenPBR 1.1 spatial viewport & 2D UV canvas resolver + 22 diagnostic channel inspectors + GPU 3D wireframe,
//    surface-projected Brush/Stamp/Eraser live decal cursor ring, 3D Gradient Point spheres, and 3D Curve spline overlay.

#include "TexturePaintShaderLayouts.slang"

[[vk::binding(0, 0)]] ConstantBuffer<GpuPaintSpatialResolveConfig> SpatialCfg;
[[vk::binding(1, 0)]] Texture2D<float4>                            VisUvPartIslandTex;
[[vk::binding(2, 0)]] Texture2D<float4>                            VisWorldPosWireTex;
[[vk::binding(3, 0)]] Texture2D<float4>                            VisNormalHandTex;
[[vk::binding(4, 0)]] Texture2D<float4>                            VisTangentHitTex;
[[vk::binding(5, 0)]] Texture2D<float4>                            UvCurvAoWireTex;
[[vk::binding(6, 0)]] Texture2D<float4>                            StackedColorTex;
[[vk::binding(7, 0)]] Texture2D<float4>                            StackedPbrATex;
[[vk::binding(8, 0)]] Texture2D<float4>                            StackedPbrBTex;
[[vk::binding(9, 0)]] Texture2D<float4>                            StackedPbrCTex;
[[vk::binding(10, 0)]] Texture2D<float4>                           StackedPbrDTex;
[[vk::binding(11, 0)]] Texture2D<float4>                           StackedPbrExtraTex;
[[vk::binding(12, 0)]] Texture2D<float4>                           CustomStampColorTex;
[[vk::binding(13, 0)]] Texture2D<float4>                           GlyphStampTex;
[[vk::binding(14, 0)]] SamplerState                                LinearClampSampler;
[[vk::binding(15, 0)]] [format("rgba8")] RWTexture2D<float4>       OutViewportRgba8;

float3 SampleHeightTangentNormal(float2 AtlasUv, float NormalStrength)
{
    uint AtlasW = 512u, AtlasH = 512u;
    StackedPbrATex.GetDimensions(AtlasW, AtlasH);
    float2 Step = float2(1.0 / max(1.0, float(AtlasW)), 1.0 / max(1.0, float(AtlasH)));

    float HL = StackedPbrATex.SampleLevel(LinearClampSampler, AtlasUv + float2(-Step.x, 0.0), 0.0).z;
    float HR = StackedPbrATex.SampleLevel(LinearClampSampler, AtlasUv + float2( Step.x, 0.0), 0.0).z;
    float HU = StackedPbrATex.SampleLevel(LinearClampSampler, AtlasUv + float2(0.0, -Step.y), 0.0).z;
    float HD = StackedPbrATex.SampleLevel(LinearClampSampler, AtlasUv + float2(0.0,  Step.y), 0.0).z;

    float Gain = max(0.0, NormalStrength) * 4.2;
    return normalize(float3((HL - HR) * Gain, (HU - HD) * Gain, 1.0));
}

float3 EvaluateDiagnosticChannel(
    uint   ChannelIndex,
    float4 ColorA,
    float4 PackA,
    float4 PackB,
    float4 PackC,
    float4 PackD,
    float4 PackE,
    float3 TangentSpaceN)
{
    if (ChannelIndex == 1u)  return ColorA.rgb;                                    // Albedo
    if (ChannelIndex == 2u)  return float3(PackA.x);                               // Roughness
    if (ChannelIndex == 3u)  return float3(PackA.y);                               // Metalness
    if (ChannelIndex == 4u)  return float3(PackA.z);                               // Height
    if (ChannelIndex == 5u)  return TangentSpaceN * 0.5 + 0.5;                     // Normal
    if (ChannelIndex == 6u)  return float3(PackB.x);                               // AmbientOcclusion
    if (ChannelIndex == 7u)  return float3(ColorA.a);                              // Opacity
    if (ChannelIndex == 8u)  return float3(saturate(PackA.w * 0.5));               // Displacement / NormalStr
    if (ChannelIndex == 9u)  return float3(PackB.w);                               // Clearcoat
    if (ChannelIndex == 10u) return float3(PackC.x);                               // CoatRoughness
    if (ChannelIndex == 11u) return float3(PackC.y);                               // Sheen
    if (ChannelIndex == 12u) return float3(PackC.z);                               // SheenRoughness
    if (ChannelIndex == 13u) return float3(PackC.w);                               // Specular
    if (ChannelIndex == 14u) return PackE.rgb;                                     // SpecularColor
    if (ChannelIndex == 15u) return float3(PackD.x);                               // Anisotropy
    if (ChannelIndex == 16u) return float3(PackD.y);                               // Iridescence
    if (ChannelIndex == 17u) return float3(saturate((PackD.z - 100.0) / 1100.0), 0.42, 0.72); // IridescenceFilmNm
    if (ChannelIndex == 18u) return float3(PackE.a);                               // Transmission
    if (ChannelIndex == 19u) return float3(PackD.w);                               // Subsurface
    if (ChannelIndex == 20u) return lerp(ColorA.rgb, float3(0.95, 0.45, 0.35), 0.5) * (0.25 + 0.75 * PackD.w);
    if (ChannelIndex == 21u) return ColorA.rgb * PackB.y;                          // Emissive
    if (ChannelIndex == 22u) return float3(saturate(PackB.z * 0.125), 0.18, 0.05); // GlowPower
    return ColorA.rgb;
}

float3 EvaluateFullOpenPbrSurface(
    float4 ColorA,
    float4 PackA,
    float4 PackB,
    float4 PackC,
    float4 PackD,
    float4 PackE,
    float3 ShadingN,
    float3 TangentDir,
    float3 BitangentDir,
    float3 ViewDir,
    float  LightYawRad)
{
    float3 Albedo    = ColorA.rgb;
    float  Roughness = clamp(PackA.x, 0.04, 1.0);
    float  Metalness = saturate(PackA.y);
    float  AO        = saturate(PackB.x);
    float  Emissive  = max(0.0, PackB.y);
    float  GlowPow   = max(0.0, PackB.z);
    float  Clearcoat = saturate(PackB.w);
    float  CoatRough = clamp(PackC.x, 0.04, 1.0);
    float  Sheen     = saturate(PackC.y);
    float  SheenRgh  = clamp(PackC.z, 0.05, 1.0);
    float  Specular  = saturate(PackC.w);
    float  Aniso     = saturate(PackD.x);
    float  Irid      = saturate(PackD.y);
    float  IridNm    = PackD.z;
    float  Subsurf   = saturate(PackD.w);
    float3 SpecTint  = max(float3(0.15), PackE.rgb);
    float  Transm    = saturate(PackE.a);

    float Cy = cos(LightYawRad), Sy = sin(LightYawRad);
    float3 KeyBase  = normalize(float3( 0.56, -0.48, 0.67));
    float3 FillBase = normalize(float3(-0.64,  0.46, 0.36));
    float3 RimBase  = normalize(float3(-0.32, -0.76, 0.56));
    float3 KeyL     = float3(KeyBase.x * Cy - KeyBase.y * Sy, KeyBase.x * Sy + KeyBase.y * Cy, KeyBase.z);
    float3 FillL    = float3(FillBase.x * Cy - FillBase.y * Sy, FillBase.x * Sy + FillBase.y * Cy, FillBase.z);
    float3 RimL     = RimBase;

    float NdotV = max(0.04, saturate(dot(ShadingN, ViewDir)));
    float NdotK = saturate(dot(ShadingN, KeyL));
    float NdotF = saturate(dot(ShadingN, FillL));
    float NdotR = saturate(dot(ShadingN, RimL));

    float3 HKey  = normalize(KeyL + ViewDir);
    float  NdotH = saturate(dot(ShadingN, HKey));
    float  VdotH = saturate(dot(ViewDir, HKey));

    // Base dielectric/conductor F0 + Thin-film Airy interference shift
    float3 BaseF0 = lerp(0.08 * Specular * SpecTint, Albedo, Metalness);
    float3 Fresnel = BaseF0 + (1.0 - BaseF0) * pow(1.0 - VdotH, 5.0);
    if (Irid > 1.0e-3)
    {
        float Phase = IridNm * 0.0165 + NdotV * 4.4;
        float3 Airy = 0.5 + 0.5 * float3(cos(Phase), cos(Phase + 2.094395), cos(Phase + 4.188790));
        Fresnel = lerp(Fresnel, saturate(Fresnel * Airy * 1.65 + Airy * 0.12), Irid);
    }

    // Anisotropic GGX NDF
    float Alpha   = Roughness * Roughness;
    float Aspect  = sqrt(max(0.1, 1.0 - 0.85 * Aniso));
    float AlphaX  = max(0.02, Alpha / Aspect);
    float AlphaY  = max(0.02, Alpha * Aspect);
    float TdotH   = dot(TangentDir, HKey);
    float BdotH   = dot(BitangentDir, HKey);
    float AnisoTerm = (TdotH * TdotH) / (AlphaX * AlphaX) + (BdotH * BdotH) / (AlphaY * AlphaY) + NdotH * NdotH;
    float D_GGX   = 1.0 / max(1.0e-4, 3.14159265 * AlphaX * AlphaY * AnisoTerm * AnisoTerm);
    float VisTerm = 0.25 / max(0.12, NdotK * NdotV + 0.12);
    float3 SpecKey = Fresnel * (D_GGX * VisTerm * NdotK * 0.72);

    // Diffuse + Subsurface wrap + Transmission studio backlight
    float WrapK = saturate((dot(ShadingN, KeyL) + 0.45 * Subsurf) / (1.0 + 0.45 * Subsurf));
    float3 HemiSky = lerp(float3(0.09, 0.10, 0.13), float3(0.28, 0.31, 0.38), ShadingN.z * 0.5 + 0.5);
    float3 DiffuseRad = HemiSky * AO +
                        float3(1.02, 0.98, 0.93) * WrapK * (0.45 + 0.55 * AO) * 0.88 +
                        float3(0.30, 0.38, 0.52) * NdotF * AO * 0.44 +
                        float3(0.45, 0.48, 0.56) * NdotR * 0.22;
    float3 DiffuseLobe = Albedo * (1.0 - Metalness) * (1.0 - Transm * 0.75) * DiffuseRad;

    // Studio environment specular reflection (metallic + dielectric glossy IBL)
    float3 ReflDir = reflect(-ViewDir, ShadingN);
    float  SkyBand = smoothstep(-0.25, 0.75, ReflDir.z);
    float  SoftBox = pow(saturate(dot(ReflDir, KeyL)), lerp(28.0, 2.5, Roughness));
    float3 EnvRad  = lerp(float3(0.07, 0.08, 0.10), float3(0.42, 0.46, 0.55), SkyBand) + float3(1.15, 1.10, 1.02) * SoftBox * (1.0 - Roughness * 0.72);
    float3 EnvSpec = lerp(BaseF0, float3(1.0), pow(1.0 - NdotV, 5.0) * (1.0 - Roughness)) * EnvRad * (0.38 + 0.62 * Metalness) * AO;

    // Clearcoat GGX lobe
    float CoatA  = CoatRough * CoatRough;
    float CoatDn = (NdotH * NdotH) * (CoatA * CoatA - 1.0) + 1.0;
    float CoatD  = (CoatA * CoatA) / max(1.0e-4, 3.14159265 * CoatDn * CoatDn);
    float CoatF  = 0.04 + 0.96 * pow(1.0 - VdotH, 5.0);
    float3 CoatLobe = float3(Clearcoat * CoatF * (CoatD * 0.18 * NdotK + 0.25 * SoftBox));

    // Sheen grazing retro-reflection + Transmission backlit glow + Emissive
    float3 SheenLobe  = Sheen * lerp(float3(1.0), Albedo, 0.5) * pow(1.0 - NdotV, lerp(4.5, 1.8, SheenRgh)) * 0.36;
    float3 TransmLobe = Transm * Albedo * (0.28 + 0.72 * pow(1.0 - NdotV, 2.0)) * 0.55;
    float3 EmissLobe  = Albedo * Emissive * (0.55 + 0.20 * GlowPow);

    float3 LinearHdr = (DiffuseLobe + SpecKey + EnvSpec + CoatLobe + SheenLobe + TransmLobe) * max(0.25, SpatialCfg.UvPanAndLight.w) + EmissLobe;
    // ACES-inspired filmic shoulder keeping studio tones faithful
    float3 Mapped = (LinearHdr * (2.51 * LinearHdr + 0.03)) / (LinearHdr * (2.43 * LinearHdr + 0.59) + 0.14);
    return saturate(pow(max(float3(0.0), Mapped), float3(1.0 / 2.12)));
}

float DistToSegment2D(float2 P, float2 A, float2 B)
{
    float2 AB = B - A;
    float Den = dot(AB, AB);
    if (Den <= 1.0e-5) return length(P - A);
    return length(P - (A + AB * saturate(dot(P - A, AB) / Den)));
}

//------------------------------------------------------------------------------------------------------------------------
//                                  3D SPATIAL VIEWPORT RESOLVE + GPU 3D OVERLAYS
//------------------------------------------------------------------------------------------------------------------------

[shader("compute")]
[numthreads(8, 8, 1)]
void SpatialEntry(uint3 Tid : SV_DispatchThreadID)
{
    uint WidthPx  = uint(SpatialCfg.ViewportMetrics.x + 0.5);
    uint HeightPx = uint(SpatialCfg.ViewportMetrics.y + 0.5);
    if (Tid.x >= WidthPx || Tid.y >= HeightPx)
    {
        return;
    }

    int2   Coord  = int2(Tid.xy);
    float2 PixelP = float2(Coord) + 0.5;
    float2 NormVp = PixelP / float2(max(1u, WidthPx), max(1u, HeightPx));

    // Radial studio backdrop matching Project Zero Texture Paint viewport
    float  Vig = length((NormVp - 0.5) * float2(1.15, 1.0));
    float3 OutRgb = lerp(float3(0.118, 0.124, 0.142), float3(0.068, 0.072, 0.084), saturate(Vig * 1.25));

    float4 VisTangent = VisTangentHitTex.Load(int3(Coord, 0));
    if (VisTangent.w > 0.25)
    {
        float4 VisUv   = VisUvPartIslandTex.Load(int3(Coord, 0));
        float4 VisPosW = VisWorldPosWireTex.Load(int3(Coord, 0));
        float4 VisNorm = VisNormalHandTex.Load(int3(Coord, 0));

        float2 AtlasUv = float2(VisUv.x, 1.0 - VisUv.y);
        float4 ColorA  = StackedColorTex.SampleLevel(LinearClampSampler, AtlasUv, 0.0);
        float4 PackA   = StackedPbrATex.SampleLevel(LinearClampSampler, AtlasUv, 0.0);
        float4 PackB   = StackedPbrBTex.SampleLevel(LinearClampSampler, AtlasUv, 0.0);
        float4 PackC   = StackedPbrCTex.SampleLevel(LinearClampSampler, AtlasUv, 0.0);
        float4 PackD   = StackedPbrDTex.SampleLevel(LinearClampSampler, AtlasUv, 0.0);
        float4 PackE   = StackedPbrExtraTex.SampleLevel(LinearClampSampler, AtlasUv, 0.0);

        float3 GeomN   = normalize(VisNorm.xyz);
        float3 GeomT   = normalize(VisTangent.xyz - GeomN * dot(GeomN, VisTangent.xyz));
        float3 GeomB   = normalize(cross(GeomN, GeomT)) * VisNorm.w;
        float3 TsNorm  = SampleHeightTangentNormal(AtlasUv, PackA.w);
        float3 ShadeN  = normalize(GeomT * TsNorm.x + GeomB * TsNorm.y + GeomN * TsNorm.z);
        float3 ViewDir = normalize(SpatialCfg.CameraEyeLayout.xyz - VisPosW.xyz);
        if (dot(GeomN, ViewDir) < 0.0)
        {
            ShadeN = -ShadeN;
        }

        uint ViewCh = uint(SpatialCfg.CameraEyeLayout.w + 0.5);
        float3 SurfCol = (ViewCh == 0u)
            ? EvaluateFullOpenPbrSurface(ColorA, PackA, PackB, PackC, PackD, PackE, ShadeN, GeomT, GeomB, ViewDir, SpatialCfg.UvPanAndLight.z)
            : EvaluateDiagnosticChannel(ViewCh, ColorA, PackA, PackB, PackC, PackD, PackE, TsNorm);

        // Opacity blend over studio backdrop when Opacity < 1
        OutRgb = lerp(OutRgb, SurfCol, saturate(ColorA.a));

        // 100% GPU 3D Wireframe Overlay
        float WireStr = SpatialCfg.ViewportMetrics.w;
        if (WireStr > 1.0e-3)
        {
            float WireAlpha = VisPosW.w * WireStr;
            OutRgb = lerp(OutRgb, float3(0.86, 0.90, 0.98), saturate(WireAlpha * 0.52));
        }

        // 100% GPU Camera-Projected 3D Brush / Eraser / Stamp Live Decal Preview Ring (exact match with StrokeStampCompute!)
        uint  ToolPreview = uint(SpatialCfg.CursorUvAndTool.w + 0.5);
        float CursorRadW  = SpatialCfg.CursorWorldPosRadius.w;
        if (ToolPreview > 0u && CursorRadW > 1.0e-4)
        {
            float3 CurPos      = SpatialCfg.CursorWorldPosRadius.xyz;
            float3 CurNorm     = normalize(SpatialCfg.CursorWorldNormalRot.xyz);
            float3 CamEye      = SpatialCfg.CameraEyeLayout.xyz;
            float3 CamFwd      = normalize(SpatialCfg.CameraForwardBasis.xyz);
            float  WindingSign = (dot(CurNorm, normalize(CamEye - CurPos)) < 0.0) ? -1.0 : 1.0;
            float3 EffGeomN    = GeomN * WindingSign;
            float3 EffCurNorm  = CurNorm * WindingSign;
            float  CamFacing   = dot(EffGeomN, normalize(CamEye - VisPosW.xyz));
            float  DepthJump   = abs(dot(VisPosW.xyz - CurPos, CamFwd));
            float  StampAsp    = max(0.15, SpatialCfg.CursorScreenMetrics.w);
            float  MaxDepth    = max(0.08, CursorRadW * max(1.0, StampAsp) * 1.95);
            float  HalfRadPx   = max(1.5, SpatialCfg.CursorScreenMetrics.z);
            float2 ScreenLoc   = (PixelP - SpatialCfg.CursorScreenMetrics.xy) / HalfRadPx;
            float  ScreenDist  = length(float2(ScreenLoc.x / ((ToolPreview == 2u) ? StampAsp : 1.0), ScreenLoc.y));

            if (ScreenDist <= 1.25 && CamFacing > 0.06 && dot(EffGeomN, EffCurNorm) > -0.25 && DepthJump <= MaxDepth)
            {
                float Facing = smoothstep(0.06, 0.26, CamFacing) * (1.0 - smoothstep(MaxDepth * 0.65, MaxDepth, DepthJump));
                float RingBand = 1.0 - smoothstep(0.0, max(1.6 / HalfRadPx, 0.055), abs(ScreenDist - 1.0));
                if (ToolPreview == 2u) // Live GPU Camera-Projected Stamp Silhouette Preview right on the 3D surface!
                {
                    float  Rot  = SpatialCfg.CursorWorldNormalRot.w;
                    float2 RotP = float2(ScreenLoc.x * cos(Rot) + ScreenLoc.y * sin(Rot), -ScreenLoc.x * sin(Rot) + ScreenLoc.y * cos(Rot));
                    RotP.x /= StampAsp;
                    uint   StOrd = uint(SpatialCfg.CursorTintShape.a + 0.5);
                    float  PreviewCov = 0.0;
                    if (StOrd == 16u)
                    {
                        float2 Suv = RotP * 0.5 + 0.5;
                        if (Suv.x >= 0.0 && Suv.x <= 1.0 && Suv.y >= 0.0 && Suv.y <= 1.0)
                        {
                            PreviewCov = CustomStampColorTex.SampleLevel(LinearClampSampler, Suv, 0.0).a;
                        }
                    }
                    else if (StOrd == 17u)
                    {
                        float2 Suv = RotP * 0.5 + 0.5;
                        if (Suv.x >= 0.0 && Suv.x <= 1.0 && Suv.y >= 0.0 && Suv.y <= 1.0)
                        {
                            PreviewCov = GlyphStampTex.SampleLevel(LinearClampSampler, Suv, 0.0).a;
                        }
                    }
                    else
                    {
                        PreviewCov = EvaluateStampPresetGpu(RotP, StOrd, 0x1234u).x;
                    }
                    OutRgb = lerp(OutRgb, SpatialCfg.CursorTintShape.rgb, PreviewCov * 0.55 * Facing);
                }
                float3 RingCol = (ToolPreview == 3u) ? float3(0.96, 0.46, 0.40) : float3(0.95, 0.96, 0.84);
                OutRgb = lerp(OutRgb, RingCol, RingBand * 0.82 * Facing);
            }
        }
    }

    // 100% GPU 3D Curve Spline Overlay (zero ImDrawList!)
    uint CurveCount = min(16u, SpatialCfg.GradGizmoCounts.z);
    if ((SpatialCfg.GradGizmoCounts.w & 2u) != 0u && CurveCount >= 1u)
    {
        for (uint C = 0u; C + 1u < CurveCount; ++C)
        {
            if (SpatialCfg.CurveScreenPoints[C].w > 0.5 && SpatialCfg.CurveScreenPoints[C + 1u].w > 0.5)
            {
                float SegD = DistToSegment2D(PixelP, SpatialCfg.CurveScreenPoints[C].xy, SpatialCfg.CurveScreenPoints[C + 1u].xy);
                float LineA = 1.0 - smoothstep(1.0, 2.4, SegD);
                OutRgb = lerp(OutRgb, float3(0.98, 0.76, 0.24), LineA * 0.90);
            }
        }
        for (uint C = 0u; C < CurveCount; ++C)
        {
            if (SpatialCfg.CurveScreenPoints[C].w > 0.5)
            {
                float D = length(PixelP - SpatialCfg.CurveScreenPoints[C].xy);
                float FillA = 1.0 - smoothstep(4.2, 5.5, D);
                float RimA  = 1.0 - smoothstep(0.0, 1.5, abs(D - 5.2));
                OutRgb = lerp(OutRgb, SpatialCfg.CursorTintShape.rgb, FillA);
                OutRgb = lerp(OutRgb, float3(1.0, 1.0, 1.0), RimA);
            }
        }
    }

    // 100% GPU 3D Gradient Point Gizmos (replaces prohibited ImDrawList circles in TexturePaintViewportPane!)
    uint GradCount = min(8u, SpatialCfg.GradGizmoCounts.x);
    if ((SpatialCfg.GradGizmoCounts.w & 1u) != 0u && GradCount > 0u)
    {
        uint ActivePlusOne = SpatialCfg.GradGizmoCounts.y;
        for (uint G = 0u; G < GradCount; ++G)
        {
            if (SpatialCfg.GradPointColors[G].a <= 0.05)
            {
                continue;
            }
            float2 CenterPx = SpatialCfg.GradScreenPoints[G].xy;
            float  DistPx   = length(PixelP - CenterPx);
            bool   IsSel    = ((G + 1u) == ActivePlusOne);
            float  CoreR    = IsSel ? 8.5 : 6.5;
            float  HaloR    = max(16.0, SpatialCfg.GradScreenPoints[G].w);

            if (IsSel)
            {
                float HaloRing = 1.0 - smoothstep(0.0, 1.5, abs(DistPx - HaloR));
                OutRgb = lerp(OutRgb, SpatialCfg.GradPointColors[G].rgb, HaloRing * 0.55);
            }
            float ShadowA = 1.0 - smoothstep(CoreR + 0.8, CoreR + 3.2, DistPx);
            float FillA   = 1.0 - smoothstep(CoreR - 0.8, CoreR + 0.8, DistPx);
            float RimA    = 1.0 - smoothstep(0.0, 1.35, abs(DistPx - CoreR));
            OutRgb = lerp(OutRgb, float3(0.05, 0.05, 0.06), ShadowA * 0.55);
            OutRgb = lerp(OutRgb, SpatialCfg.GradPointColors[G].rgb, FillA);
            OutRgb = lerp(OutRgb, IsSel ? float3(0.95, 0.96, 0.82) : float3(0.92, 0.93, 0.96), RimA * 0.95);
        }
    }

    OutViewportRgba8[Coord] = float4(OutRgb, 1.0);
}

//------------------------------------------------------------------------------------------------------------------------
//                                  2D UV CANVAS RESOLVE + GPU UV WIREFRAME & CURSOR
//------------------------------------------------------------------------------------------------------------------------

[shader("compute")]
[numthreads(8, 8, 1)]
void UvEntry(uint3 Tid : SV_DispatchThreadID)
{
    uint WidthPx  = uint(SpatialCfg.ViewportMetrics.x + 0.5);
    uint HeightPx = uint(SpatialCfg.ViewportMetrics.y + 0.5);
    if (Tid.x >= WidthPx || Tid.y >= HeightPx)
    {
        return;
    }

    int2   Coord  = int2(Tid.xy);
    float2 NormP  = (float2(Coord) + 0.5) / float2(max(1u, WidthPx), max(1u, HeightPx));
    float  Zoom   = max(0.25, SpatialCfg.ViewportMetrics.z);
    float2 Pan    = SpatialCfg.UvPanAndLight.xy;

    // Fit square [0..1] UV canvas inside viewport with pan & zoom
    float Aspect = float(WidthPx) / max(1.0, float(HeightPx));
    float2 Centered = (NormP - 0.5) * float2(max(1.0, Aspect), max(1.0, 1.0 / Aspect));
    float2 AtlasSampleUv = Centered / Zoom + 0.5 - Pan;

    int2 ChkCell = int2(floor((float2(Coord)) / 14.0));
    float Chk = float((ChkCell.x + ChkCell.y) & 1);
    float3 OutRgb = lerp(float3(0.075, 0.080, 0.092), float3(0.105, 0.112, 0.128), Chk);

    if (AtlasSampleUv.x >= 0.0 && AtlasSampleUv.x <= 1.0 && AtlasSampleUv.y >= 0.0 && AtlasSampleUv.y <= 1.0)
    {
        float4 CurvAoWire = UvCurvAoWireTex.SampleLevel(LinearClampSampler, AtlasSampleUv, 0.0);
        float4 ColorA     = StackedColorTex.SampleLevel(LinearClampSampler, AtlasSampleUv, 0.0);
        float4 PackA      = StackedPbrATex.SampleLevel(LinearClampSampler, AtlasSampleUv, 0.0);
        float4 PackB      = StackedPbrBTex.SampleLevel(LinearClampSampler, AtlasSampleUv, 0.0);
        float4 PackC      = StackedPbrCTex.SampleLevel(LinearClampSampler, AtlasSampleUv, 0.0);
        float4 PackD      = StackedPbrDTex.SampleLevel(LinearClampSampler, AtlasSampleUv, 0.0);
        float4 PackE      = StackedPbrExtraTex.SampleLevel(LinearClampSampler, AtlasSampleUv, 0.0);
        float3 TsNorm     = SampleHeightTangentNormal(AtlasSampleUv, PackA.w);

        uint ViewCh = uint(SpatialCfg.CameraEyeLayout.w + 0.5);
        float3 TileCol = (ViewCh == 0u)
            ? EvaluateFullOpenPbrSurface(
                ColorA, PackA, PackB, PackC, PackD, PackE,
                TsNorm, float3(1.0, 0.0, 0.0), float3(0.0, 1.0, 0.0), float3(0.0, 0.0, 1.0),
                SpatialCfg.UvPanAndLight.z)
            : EvaluateDiagnosticChannel(ViewCh, ColorA, PackA, PackB, PackC, PackD, PackE, TsNorm);

        OutRgb = lerp(OutRgb, TileCol, saturate(ColorA.a));

        // GPU UV island wireframe overlay
        float Wire = CurvAoWire.w * max(0.30, SpatialCfg.ViewportMetrics.w);
        OutRgb = lerp(OutRgb, float3(0.84, 0.90, 0.98), saturate(Wire * 0.42));

        // Tile border frame
        float2 BorderDist = min(AtlasSampleUv, 1.0 - AtlasSampleUv) * float(min(WidthPx, HeightPx)) * Zoom;
        float  BorderLine = 1.0 - smoothstep(0.5, 1.8, min(BorderDist.x, BorderDist.y));
        OutRgb = lerp(OutRgb, float3(0.92, 0.94, 0.80), BorderLine * 0.55);

        // GPU 2D Cursor Ring / Stamp Decal Preview in UV space
        uint ToolPreview = uint(SpatialCfg.CursorUvAndTool.w + 0.5);
        float RadUv = SpatialCfg.CursorUvAndTool.z;
        if (ToolPreview > 0u && RadUv > 1.0e-4)
        {
            float2 CanonUv = float2(AtlasSampleUv.x, 1.0 - AtlasSampleUv.y);
            float2 DuDv    = CanonUv - SpatialCfg.CursorUvAndTool.xy;
            float  DistUv  = length(DuDv);
            float  RingW   = max(0.003, 1.5 / (float(min(WidthPx, HeightPx)) * Zoom));
            float  RingA   = 1.0 - smoothstep(0.0, RingW, abs(DistUv - RadUv));
            OutRgb = lerp(OutRgb, float3(0.95, 0.96, 0.84), RingA * 0.85);
        }
    }

    OutViewportRgba8[Coord] = float4(OutRgb, 1.0);
}

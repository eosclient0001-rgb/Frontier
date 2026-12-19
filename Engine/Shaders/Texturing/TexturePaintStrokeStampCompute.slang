/*============================================================================================================================================
                                                   TEXTUREPAINTSTROKESTAMPCOMPUTE.SLANG
============================================================================================================================================*/
// 🧩 Pure-GPU compute kernel executing Brush Dab batches, Eraser strokes, Flood Fills, 16-Preset Stamp Studio decals, Custom GPU Stamps,
//    and Typography Glyph Stamps directly into persistent per-layer RGBA16F Vulkan storage images.

#include "TexturePaintShaderLayouts.slang"

[[vk::binding(0, 0)]] ConstantBuffer<GpuPaintStrokeDispatchConfig> DispatchCfg;
[[vk::binding(1, 0)]] Texture2D<float4>                            UvPosMaskTex;
[[vk::binding(2, 0)]] Texture2D<float4>                            UvNormPartTex;
[[vk::binding(3, 0)]] Texture2D<float4>                            UvTangIslandTex;
[[vk::binding(4, 0)]] StructuredBuffer<GpuPaintStrokeDab>          DabBatch;
[[vk::binding(5, 0)]] StructuredBuffer<GpuPaintStampInstance>      StampBatch;
[[vk::binding(6, 0)]] Texture2D<float4>                            CustomStampColorTex;
[[vk::binding(7, 0)]] Texture2D<float4>                            CustomStampPbrATex;
[[vk::binding(8, 0)]] Texture2D<float4>                            GlyphStampTex;
[[vk::binding(9, 0)]] SamplerState                                 LinearClampSampler;
[[vk::binding(10, 0)]] [format("rgba16f")] RWTexture2D<float4>     LayerPaintColor; // rgb = Albedo, a = CoverageAlpha
[[vk::binding(11, 0)]] [format("rgba16f")] RWTexture2D<float4>     LayerPaintPbrA;  // x = Roughness, y = Metalness, z = Height, w = NormalStrength
[[vk::binding(12, 0)]] [format("rgba16f")] RWTexture2D<float4>     LayerPaintPbrB;  // x = Clearcoat, y = Sheen, z = Emissive, w = Specular
[[vk::binding(13, 0)]] Texture2D<float4>                            SpatialWorldPosTex;
[[vk::binding(14, 0)]] Texture2D<float4>                            SpatialTangentHitTex;

float3 EvaluateCameraProjectedFootprint(
    float3 SurfPos,
    float3 SurfNorm,
    float3 HitPos,
    float3 HitNorm,
    float  ProjRadiusWorld,
    float3 CamEye,
    float3 CamRight,
    float3 CamUp,
    float3 CamFwd,
    float  TanHalfFov,
    float  Aspect,
    float2 ScreenCenterNorm,
    float2 ScreenHalfSpanNorm,
    float  MaxScreenExtentScale,
    bool   EnableDepthOcclusion)
{
    float3 RelCam      = SurfPos - CamEye;
    float  CamZ        = dot(RelCam, CamFwd);
    float  SafeCamZ    = max(0.04, CamZ);
    float3 ViewToCam   = -normalize(RelCam);
    float  WindingSign = (dot(HitNorm, normalize(CamEye - HitPos)) < 0.0) ? -1.0 : 1.0;
    float3 EffSurfNorm = SurfNorm * WindingSign;
    float3 EffHitNorm  = HitNorm  * WindingSign;
    float  CamFacing   = dot(EffSurfNorm, ViewToCam);

    float  InvScaleY = 1.0 / max(1.0e-5, SafeCamZ * max(1.0e-4, TanHalfFov));
    float  InvScaleX = InvScaleY / max(1.0e-4, Aspect);
    float2 SurfScreenNorm = float2(
        0.5 + 0.5 * dot(RelCam, CamRight) * InvScaleX,
        0.5 - 0.5 * dot(RelCam, CamUp)    * InvScaleY);

    float2 SafeHalfSpan = max(float2(1.0e-4, 1.0e-4), ScreenHalfSpanNorm);
    float2 ScreenLocal  = (SurfScreenNorm - ScreenCenterNorm) / SafeHalfSpan;

    float HitCamZ      = dot(HitPos - CamEye, CamFwd);
    float DepthJump    = abs(CamZ - HitCamZ);
    float MaxDepthSpan = max(0.08, ProjRadiusWorld * 1.95);

    bool Valid = (CamZ > 0.04) &&
                 (CamFacing > 0.06) &&
                 (dot(EffSurfNorm, EffHitNorm) > -0.25) &&
                 (abs(ScreenLocal.x) <= MaxScreenExtentScale) &&
                 (abs(ScreenLocal.y) <= MaxScreenExtentScale) &&
                 (DepthJump <= MaxDepthSpan);

    if (Valid && EnableDepthOcclusion)
    {
        bool InViewport = (SurfScreenNorm.x >= 0.0 && SurfScreenNorm.x <= 1.0 &&
                           SurfScreenNorm.y >= 0.0 && SurfScreenNorm.y <= 1.0);
        int SpW = int(max(0.0, DispatchCfg.ShiftTransform.x) + 0.5);
        int SpH = int(max(0.0, DispatchCfg.ShiftTransform.y) + 0.5);
        if (!InViewport)
        {
            Valid = false;
        }
        else if (SpW >= 8 && SpH >= 8)
        {
            int2  MaxPx    = int2(SpW - 1, SpH - 1);
            int2  CenterPx = clamp(int2(SurfScreenNorm * float2(float(SpW), float(SpH))), int2(0, 0), MaxPx);
            float SurfDist = length(RelCam);
            float DepthTol = max(0.018, min(0.072, ProjRadiusWorld * 0.18)) / max(0.22, CamFacing);

            int2 P0 = CenterPx;
            int2 P1 = clamp(CenterPx + int2(-1,  0), int2(0, 0), MaxPx);
            int2 P2 = clamp(CenterPx + int2( 1,  0), int2(0, 0), MaxPx);
            int2 P3 = clamp(CenterPx + int2( 0, -1), int2(0, 0), MaxPx);
            int2 P4 = clamp(CenterPx + int2( 0,  1), int2(0, 0), MaxPx);

            bool Vis0 = (SpatialTangentHitTex.Load(int3(P0, 0)).w > 0.5) && (SurfDist <= length(SpatialWorldPosTex.Load(int3(P0, 0)).xyz - CamEye) + DepthTol);
            bool Vis1 = (SpatialTangentHitTex.Load(int3(P1, 0)).w > 0.5) && (SurfDist <= length(SpatialWorldPosTex.Load(int3(P1, 0)).xyz - CamEye) + DepthTol);
            bool Vis2 = (SpatialTangentHitTex.Load(int3(P2, 0)).w > 0.5) && (SurfDist <= length(SpatialWorldPosTex.Load(int3(P2, 0)).xyz - CamEye) + DepthTol);
            bool Vis3 = (SpatialTangentHitTex.Load(int3(P3, 0)).w > 0.5) && (SurfDist <= length(SpatialWorldPosTex.Load(int3(P3, 0)).xyz - CamEye) + DepthTol);
            bool Vis4 = (SpatialTangentHitTex.Load(int3(P4, 0)).w > 0.5) && (SurfDist <= length(SpatialWorldPosTex.Load(int3(P4, 0)).xyz - CamEye) + DepthTol);
            Valid = (Vis0 || Vis1 || Vis2 || Vis3 || Vis4);
        }
    }

    float DepthFeather = 1.0 - smoothstep(MaxDepthSpan * 0.65, MaxDepthSpan, DepthJump);
    float Atten        = Valid ? (smoothstep(0.06, 0.26, CamFacing) * DepthFeather) : 0.0;
    return float3(ScreenLocal.x, ScreenLocal.y, Atten);
}

void BuildOrthonormalFrame(float3 NormalDir, float3 HintTangent, out float3 OutT, out float3 OutB)
{
    float3 T = HintTangent - NormalDir * dot(NormalDir, HintTangent);
    if (dot(T, T) < 1.0e-5)
    {
        float3 Axis = (abs(NormalDir.z) < 0.85) ? float3(0.0, 0.0, 1.0) : float3(1.0, 0.0, 0.0);
        T = cross(Axis, NormalDir);
    }
    OutT = normalize(T);
    OutB = normalize(cross(NormalDir, OutT));
}

float EvaluateBrushFalloffCurve(float NormDist, float Hardness, uint FalloffOrd)
{
    if (NormDist >= 1.0)
    {
        return 0.0;
    }
    float EdgeStart = lerp(0.05, 0.92, saturate(Hardness));
    float BaseT = 1.0 - saturate((NormDist - EdgeStart) / max(0.04, 1.0 - EdgeStart));
    if (FalloffOrd == 1u) // Linear
    {
        return BaseT;
    }
    if (FalloffOrd == 2u) // Sharp
    {
        return BaseT * BaseT * BaseT;
    }
    if (FalloffOrd == 3u) // Plateau
    {
        return smoothstep(0.0, 0.45, BaseT);
    }
    // Smooth Hermite default
    return BaseT * BaseT * (3.0 - 2.0 * BaseT);
}

float EvaluateBrushTipMask(float2 LocalTipP, uint TipShapeOrd, float Hardness, uint FalloffOrd, uint Seed)
{
    float R = length(LocalTipP);
    if (R >= 1.05)
    {
        return 0.0;
    }
    float BaseFalloff = EvaluateBrushFalloffCurve(R, Hardness, FalloffOrd);
    if (TipShapeOrd == 1u) // Chisel
    {
        float BoxD = PaintSdBox2D(LocalTipP, float2(0.84, 0.34)) - 0.06;
        return (1.0 - smoothstep(-0.08 * (1.0 - Hardness) - 0.01, 0.03, BoxD));
    }
    if (TipShapeOrd == 2u) // Chalk
    {
        float Tooth = PaintFbm2D(LocalTipP * 8.5, Seed ^ 0x412Bu);
        return saturate(BaseFalloff * (0.45 + 0.85 * Tooth));
    }
    if (TipShapeOrd == 3u) // Splatter
    {
        return EvaluateStampPresetGpu(LocalTipP, 7u, Seed).x * BaseFalloff;
    }
    if (TipShapeOrd == 4u) // Sponge
    {
        float Pores = smoothstep(0.28, 0.72, PaintFbm2D(LocalTipP * 11.0, Seed ^ 0x893Fu));
        return BaseFalloff * Pores;
    }
    return BaseFalloff;
}

[shader("compute")]
[numthreads(8, 8, 1)]
void ComputeEntry(uint3 Tid : SV_DispatchThreadID)
{
    uint ResPx = DispatchCfg.HeaderCounts.x;
    if (Tid.x >= ResPx || Tid.y >= ResPx)
    {
        return;
    }

    int2 Coord = int2(Tid.xy);
    uint OpKind = DispatchCfg.HeaderCounts.y;

    // Operation 0: Fast GPU Clear of persistent layer paint/stamp targets
    if (OpKind == 0u)
    {
        LayerPaintColor[Coord] = float4(0.0, 0.0, 0.0, 0.0);
        LayerPaintPbrA[Coord]  = float4(0.45, 0.0, 0.50, 1.0);
        LayerPaintPbrB[Coord]  = float4(0.0, 0.0, 0.0, 0.50);
        return;
    }

    float4 PosMask    = UvPosMaskTex.Load(int3(Coord, 0));
    float4 NormPart   = UvNormPartTex.Load(int3(Coord, 0));
    float4 TangIsland = UvTangIslandTex.Load(int3(Coord, 0));

    // Convert row-0=top texel coordinate to canonical Frontier UV (U, V)
    float2 TexUv = float2((float(Coord.x) + 0.5) / float(ResPx), 1.0 - (float(Coord.y) + 0.5) / float(ResPx));
    bool   HasSurface = (PosMask.w > 0.25);
    float3 SurfPos    = PosMask.xyz;
    float3 SurfNorm   = HasSurface ? normalize(NormPart.xyz) : float3(0.0, 0.0, 1.0);
    uint   SurfPart   = uint(max(0.0, NormPart.w) + 0.5);
    uint   SurfIsland = uint(max(0.0, TangIsland.w) + 0.5);

    uint ChMask = DispatchCfg.HeaderCounts.w;
    bool WriteAlbedo    = (ChMask & (1u << 0u)) != 0u;
    bool WriteRough     = (ChMask & (1u << 1u)) != 0u;
    bool WriteMetal     = (ChMask & (1u << 2u)) != 0u;
    bool WriteHeight    = (ChMask & (1u << 3u)) != 0u;
    bool WriteNormalStr = (ChMask & (1u << 4u)) != 0u;
    bool WriteClearcoat = (ChMask & (1u << 8u)) != 0u;
    bool WriteSheen     = (ChMask & (1u << 10u)) != 0u;
    bool WriteSpecular  = (ChMask & (1u << 12u)) != 0u;
    bool WriteEmissive  = (ChMask & (1u << 20u)) != 0u;

    float4 CurColor = LayerPaintColor[Coord];
    float4 CurPbrA  = LayerPaintPbrA[Coord];
    float4 CurPbrB  = LayerPaintPbrB[Coord];

    // Operation 3: GPU Flood Fill (Asset Part | UV Island | Whole Mesh)
    if (OpKind == 3u)
    {
        if (!HasSurface)
        {
            return;
        }
        uint FillScope = DispatchCfg.ScopeAndFlags.x;
        uint TargetOrd = DispatchCfg.ScopeAndFlags.y;
        if (FillScope == 0u && SurfPart != TargetOrd)
        {
            return;
        }
        if (FillScope == 1u && SurfIsland != TargetOrd)
        {
            return;
        }

        float FillW = saturate(DispatchCfg.FillInkRgba.a);
        if (DispatchCfg.ScopeAndFlags.z != 0u) // Grain fill
        {
            float Grain = PaintFbm2D(TexUv * max(2.0, DispatchCfg.FillPbrB.w), 0x55C3u);
            FillW *= saturate(0.45 + 0.70 * Grain);
        }
        if (FillW <= 1.0e-4)
        {
            return;
        }

        float NextAlpha = saturate(CurColor.a + FillW * (1.0 - CurColor.a));
        float BlendT    = (CurColor.a <= 1.0e-4) ? 1.0 : saturate(FillW / max(1.0e-4, NextAlpha));
        float3 NextRgb  = WriteAlbedo ? lerp(CurColor.rgb, DispatchCfg.FillInkRgba.rgb, BlendT) : CurColor.rgb;
        LayerPaintColor[Coord] = float4(NextRgb, NextAlpha);

        if (WriteRough)     CurPbrA.x = lerp(CurPbrA.x, DispatchCfg.FillPbrA.x, BlendT);
        if (WriteMetal)     CurPbrA.y = lerp(CurPbrA.y, DispatchCfg.FillPbrA.y, BlendT);
        if (WriteHeight)    CurPbrA.z = lerp(CurPbrA.z, DispatchCfg.FillPbrA.z, BlendT);
        if (WriteNormalStr) CurPbrA.w = lerp(CurPbrA.w, DispatchCfg.FillPbrA.w, BlendT);
        if (WriteClearcoat) CurPbrB.x = lerp(CurPbrB.x, DispatchCfg.FillPbrB.x, BlendT);
        if (WriteSheen)     CurPbrB.y = lerp(CurPbrB.y, DispatchCfg.FillPbrB.y, BlendT);
        if (WriteEmissive)  CurPbrB.z = lerp(CurPbrB.z, DispatchCfg.FillPbrB.z, BlendT);
        if (WriteSpecular)  CurPbrB.w = lerp(CurPbrB.w, DispatchCfg.FillPbrB.w, BlendT);
        LayerPaintPbrA[Coord] = CurPbrA;
        LayerPaintPbrB[Coord] = CurPbrB;
        return;
    }

    // Operation 1: GPU Brush Stroke & Eraser Dab Splatting
    if (OpKind == 1u)
    {
        if (!HasSurface)
        {
            return;
        }
        uint DabCount = DispatchCfg.HeaderCounts.z;
        for (uint DIdx = 0u; DIdx < DabCount; ++DIdx)
        {
            GpuPaintStrokeDab Dab = DabBatch[DIdx];
            uint TargetPartPlusOne = uint(Dab.ExtraScalars.z + 0.5);
            if (TargetPartPlusOne > 0u && (SurfPart + 1u) != TargetPartPlusOne)
            {
                continue;
            }

            float2 LocalP = float2(10.0, 10.0);
            float  NormalFacing = 1.0;

            float ProjRadiusWorld = Dab.WorldPosProjRadius.w;
            if (ProjRadiusWorld > 1.0e-5)
            {
                float3 DabNorm = normalize(Dab.WorldNormalTipShape.xyz);
                if (Dab.CameraEyeProjFlags.w > 0.5)
                {
                    float2 ScreenHalfSpan = float2(Dab.CameraRightSpanX.w, Dab.CameraUpSpanY.w);
                    float3 ProjEval = EvaluateCameraProjectedFootprint(
                        SurfPos,
                        SurfNorm,
                        Dab.WorldPosProjRadius.xyz,
                        DabNorm,
                        ProjRadiusWorld,
                        Dab.CameraEyeProjFlags.xyz,
                        Dab.CameraRightSpanX.xyz,
                        Dab.CameraUpSpanY.xyz,
                        Dab.CameraForwardTanFov.xyz,
                        Dab.CameraForwardTanFov.w,
                        Dab.ScreenCenterAspectOcc.z,
                        Dab.ScreenCenterAspectOcc.xy,
                        ScreenHalfSpan,
                        1.45,
                        Dab.ScreenCenterAspectOcc.w > 0.5);
                    if (ProjEval.z <= 1.0e-3)
                    {
                        continue;
                    }
                    LocalP       = ProjEval.xy;
                    NormalFacing = ProjEval.z;
                }
                else
                {
                    float3 DeltaW = SurfPos - Dab.WorldPosProjRadius.xyz;
                    float  DistSq = dot(DeltaW, DeltaW);
                    if (DistSq > ProjRadiusWorld * ProjRadiusWorld * 1.45)
                    {
                        continue;
                    }
                    NormalFacing = smoothstep(0.05, 0.35, dot(SurfNorm, DabNorm));
                    if (NormalFacing <= 1.0e-3)
                    {
                        continue;
                    }
                    float3 Axis = (abs(DabNorm.z) < 0.85) ? float3(0.0, 0.0, 1.0) : float3(1.0, 0.0, 0.0);
                    float3 FrameT = normalize(cross(Axis, DabNorm));
                    float3 FrameB = normalize(cross(DabNorm, FrameT));
                    float DepthOff = abs(dot(DeltaW, DabNorm)) / ProjRadiusWorld;
                    if (DepthOff > 0.85)
                    {
                        continue;
                    }
                    LocalP = float2(dot(DeltaW, FrameT), -dot(DeltaW, FrameB)) / ProjRadiusWorld;
                    NormalFacing *= (1.0 - smoothstep(0.45, 0.85, DepthOff));
                }
            }
            else
            {
                float RadUv = max(1.0e-4, Dab.UvCenterRadiusHardness.z);
                LocalP = (TexUv - Dab.UvCenterRadiusHardness.xy) / RadUv;
            }

            // Apply tip rotation & aspect roundness
            float Ang = Dab.TipAngleRoundGrainErase.x;
            float Ca = cos(Ang), Sa = sin(Ang);
            float2 RotP = float2(LocalP.x * Ca + LocalP.y * Sa, -LocalP.x * Sa + LocalP.y * Ca);
            RotP.y /= max(0.12, Dab.TipAngleRoundGrainErase.y);

            uint  TipOrd     = uint(Dab.WorldNormalTipShape.w + 0.5);
            uint  FalloffOrd = uint(Dab.ExtraScalars.y + 0.5);
            uint  CustomMode = uint(Dab.ExtraScalars.w + 0.5);
            float MaskW      = 0.0;

            if (CustomMode == 1u)
            {
                float2 StampUv = RotP * 0.5 + 0.5;
                if (StampUv.x >= 0.0 && StampUv.x <= 1.0 && StampUv.y >= 0.0 && StampUv.y <= 1.0)
                {
                    MaskW = CustomStampColorTex.SampleLevel(LinearClampSampler, StampUv, 0.0).a *
                            EvaluateBrushFalloffCurve(length(RotP), Dab.UvCenterRadiusHardness.w, FalloffOrd);
                }
            }
            else
            {
                MaskW = EvaluateBrushTipMask(RotP, TipOrd, Dab.UvCenterRadiusHardness.w, FalloffOrd, DIdx * 7919u + 17u);
            }

            // Canvas paper grain modulation
            float GrainDepth = saturate(Dab.TipAngleRoundGrainErase.z);
            if (GrainDepth > 1.0e-3)
            {
                float GrainScale = max(2.0, Dab.ExtraScalars.x);
                float Paper = PaintFbm2D(TexUv * GrainScale, 0x71E3u);
                MaskW *= lerp(1.0, saturate(0.25 + 1.15 * Paper), GrainDepth);
            }

            MaskW *= NormalFacing;
            if (MaskW <= 1.0e-4)
            {
                continue;
            }

            float EraseStr = Dab.TipAngleRoundGrainErase.w;
            if (EraseStr > 1.0e-4)
            {
                float EraseAmt = saturate(MaskW * EraseStr * Dab.InkRgba.a);
                CurColor.a = saturate(CurColor.a * (1.0 - EraseAmt));
                if (CurColor.a < 1.0e-4)
                {
                    CurColor = float4(0.0, 0.0, 0.0, 0.0);
                }
            }
            else
            {
                float DabAlpha  = saturate(MaskW * Dab.InkRgba.a);
                float NextAlpha = saturate(CurColor.a + DabAlpha * (1.0 - CurColor.a));
                float BlendT    = (CurColor.a <= 1.0e-4) ? 1.0 : saturate(DabAlpha / max(1.0e-4, NextAlpha));
                if (WriteAlbedo)    CurColor.rgb = lerp(CurColor.rgb, Dab.InkRgba.rgb, BlendT);
                CurColor.a = NextAlpha;
                if (WriteRough)     CurPbrA.x = lerp(CurPbrA.x, Dab.PbrPackA.x, BlendT);
                if (WriteMetal)     CurPbrA.y = lerp(CurPbrA.y, Dab.PbrPackA.y, BlendT);
                if (WriteHeight)    CurPbrA.z = lerp(CurPbrA.z, Dab.PbrPackA.z, BlendT);
                if (WriteNormalStr) CurPbrA.w = lerp(CurPbrA.w, Dab.PbrPackA.w, BlendT);
                if (WriteClearcoat) CurPbrB.x = lerp(CurPbrB.x, Dab.PbrPackB.x, BlendT);
                if (WriteSheen)     CurPbrB.y = lerp(CurPbrB.y, Dab.PbrPackB.y, BlendT);
                if (WriteEmissive)  CurPbrB.z = lerp(CurPbrB.z, Dab.PbrPackB.z, BlendT);
                if (WriteSpecular)  CurPbrB.w = lerp(CurPbrB.w, Dab.PbrPackB.w, BlendT);
            }
        }

        LayerPaintColor[Coord] = CurColor;
        LayerPaintPbrA[Coord]  = CurPbrA;
        LayerPaintPbrB[Coord]  = CurPbrB;
        return;
    }

    // Operation 2: GPU Stamp & Typography Decal Splatting (16 Presets + Custom 22-Ch Stamp + Glyph Atlas)
    if (OpKind == 2u)
    {
        if (!HasSurface)
        {
            return;
        }
        uint StampCount = DispatchCfg.HeaderCounts.z;
        for (uint SIdx = 0u; SIdx < StampCount; ++SIdx)
        {
            GpuPaintStampInstance St = StampBatch[SIdx];
            uint TargetPartPlusOne = uint(St.ShapeFlagsCustom.z + 0.5);
            if (TargetPartPlusOne > 0u && (SurfPart + 1u) != TargetPartPlusOne)
            {
                continue;
            }

            float2 LocalP = float2(10.0, 10.0);
            float  FacingAtten = 1.0;
            float  ProjRadiusW = St.WorldPosProjRadius.w;
            float  StampAspect = max(0.15, St.WorldNormalAspect.w);

            if (ProjRadiusW > 1.0e-5)
            {
                float3 StampN = normalize(St.WorldNormalAspect.xyz);
                if (St.CameraEyeProjFlags.w > 0.5)
                {
                    float2 ScreenHalfSpan = float2(St.CameraRightSpanX.w, St.CameraUpSpanY.w);
                    float  MaxSpanScale   = max(1.35, StampAspect * 1.35);
                    float3 ProjEval = EvaluateCameraProjectedFootprint(
                        SurfPos,
                        SurfNorm,
                        St.WorldPosProjRadius.xyz,
                        StampN,
                        ProjRadiusW * max(1.0, StampAspect),
                        St.CameraEyeProjFlags.xyz,
                        St.CameraRightSpanX.xyz,
                        St.CameraUpSpanY.xyz,
                        St.CameraForwardTanFov.xyz,
                        St.CameraForwardTanFov.w,
                        St.ScreenCenterAspectOcc.z,
                        St.ScreenCenterAspectOcc.xy,
                        ScreenHalfSpan,
                        MaxSpanScale,
                        St.ScreenCenterAspectOcc.w > 0.5);
                    if (ProjEval.z <= 1.0e-3)
                    {
                        continue;
                    }
                    LocalP      = ProjEval.xy;
                    FacingAtten = ProjEval.z;
                }
                else
                {
                    float3 DeltaW = SurfPos - St.WorldPosProjRadius.xyz;
                    float  MaxR   = ProjRadiusW * max(1.0, StampAspect);
                    if (dot(DeltaW, DeltaW) > MaxR * MaxR * 1.65)
                    {
                        continue;
                    }
                    FacingAtten = smoothstep(0.05, 0.35, dot(SurfNorm, StampN));
                    if (FacingAtten <= 1.0e-3)
                    {
                        continue;
                    }
                    float3 FrameT, FrameB;
                    BuildOrthonormalFrame(StampN, St.WorldTangentHeight.xyz, FrameT, FrameB);
                    float DepthOff = abs(dot(DeltaW, StampN)) / ProjRadiusW;
                    if (DepthOff > 0.90)
                    {
                        continue;
                    }
                    LocalP = float2(dot(DeltaW, FrameT), -dot(DeltaW, FrameB)) / ProjRadiusW;
                    FacingAtten *= (1.0 - smoothstep(0.50, 0.90, DepthOff));
                }
            }
            else
            {
                float ScaleUv = max(1.0e-4, St.UvCenterScaleRot.z);
                float2 DuDv   = TexUv - St.UvCenterScaleRot.xy;
                LocalP = float2(DuDv.x, -DuDv.y) / ScaleUv;
            }

            float RotRad = St.UvCenterScaleRot.w;
            float Cr = cos(RotRad), Sr = sin(RotRad);
            float2 RotP = float2(LocalP.x * Cr + LocalP.y * Sr, -LocalP.x * Sr + LocalP.y * Cr);
            RotP.x /= max(0.15, St.WorldNormalAspect.w);

            if (abs(RotP.x) > 1.05 || abs(RotP.y) > 1.05)
            {
                continue;
            }

            uint   ShapeOrd   = uint(St.ShapeFlagsCustom.x + 0.5);
            uint   SourceKind = uint(St.ShapeFlagsCustom.y + 0.5);
            uint   Seed       = uint(St.ShapeFlagsCustom.w + 0.5);
            float3 StampRgb   = St.TintRgba.rgb;
            float  StampCov   = 0.0;
            float  ReliefVal  = 0.0;
            float4 SamplePbrA = St.PbrPackA;

            if (SourceKind == 1u) // Live GPU Custom Stamp from StampWorkspace / SVG / PNG
            {
                float2 SampleUv = RotP * 0.5 + 0.5;
                if (SampleUv.x >= 0.0 && SampleUv.x <= 1.0 && SampleUv.y >= 0.0 && SampleUv.y <= 1.0)
                {
                    float4 CustomCol = CustomStampColorTex.SampleLevel(LinearClampSampler, SampleUv, 0.0);
                    float4 CustomPa  = CustomStampPbrATex.SampleLevel(LinearClampSampler, SampleUv, 0.0);
                    StampCov   = CustomCol.a;
                    StampRgb   = CustomCol.rgb * St.TintRgba.rgb;
                    ReliefVal  = CustomPa.z;
                    SamplePbrA = float4(CustomPa.x, CustomPa.y, CustomPa.z, max(St.PbrPackA.w, CustomPa.w));
                }
            }
            else if (SourceKind == 2u) // GPU Typography Glyph Stamp
            {
                float2 SampleUv = RotP * 0.5 + 0.5;
                if (SampleUv.x >= 0.0 && SampleUv.x <= 1.0 && SampleUv.y >= 0.0 && SampleUv.y <= 1.0)
                {
                    float4 GlyphSamp = GlyphStampTex.SampleLevel(LinearClampSampler, SampleUv, 0.0);
                    StampCov  = GlyphSamp.a;
                    ReliefVal = GlyphSamp.r;
                }
            }
            else // 16-Preset Stamp Studio SDF + Microstructure
            {
                float2 CovRel = EvaluateStampPresetGpu(RotP, ShapeOrd, Seed);
                StampCov  = CovRel.x;
                ReliefVal = CovRel.y;
            }

            float FinalAlpha = saturate(StampCov * St.TintRgba.a * FacingAtten);
            if (FinalAlpha <= 1.0e-4)
            {
                continue;
            }

            float NextAlpha = saturate(CurColor.a + FinalAlpha * (1.0 - CurColor.a));
            float BlendT    = (CurColor.a <= 1.0e-4) ? 1.0 : saturate(FinalAlpha / max(1.0e-4, NextAlpha));

            if (WriteAlbedo)    CurColor.rgb = lerp(CurColor.rgb, StampRgb, BlendT);
            CurColor.a = NextAlpha;

            float StampHeight = clamp(0.50 + (ReliefVal - 0.35) * St.WorldTangentHeight.w * 0.45, 0.0, 1.0);
            if (WriteRough)     CurPbrA.x = lerp(CurPbrA.x, SamplePbrA.x, BlendT);
            if (WriteMetal)     CurPbrA.y = lerp(CurPbrA.y, SamplePbrA.y, BlendT);
            if (WriteHeight)    CurPbrA.z = lerp(CurPbrA.z, StampHeight,  BlendT);
            if (WriteNormalStr) CurPbrA.w = lerp(CurPbrA.w, SamplePbrA.w, BlendT);
            if (WriteClearcoat) CurPbrB.x = lerp(CurPbrB.x, St.PbrPackB.w, BlendT);
            if (WriteSheen)     CurPbrB.y = lerp(CurPbrB.y, St.PbrPackC.y, BlendT);
            if (WriteEmissive)  CurPbrB.z = lerp(CurPbrB.z, St.PbrPackB.y, BlendT);
            if (WriteSpecular)  CurPbrB.w = lerp(CurPbrB.w, St.PbrPackC.w, BlendT);
        }

        LayerPaintColor[Coord] = CurColor;
        LayerPaintPbrA[Coord]  = CurPbrA;
        LayerPaintPbrB[Coord]  = CurPbrB;
    }
}

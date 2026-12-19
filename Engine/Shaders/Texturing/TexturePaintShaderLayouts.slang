/*============================================================================================================================================
                                                      TEXTUREPAINTSHADERLAYOUTS.SLANG
============================================================================================================================================*/
// 🧩 Shared 16-byte-aligned Vulkan 1.3 UBO/SSBO layouts, procedural FBM/Voronoi generators, and 16-shape GPU Stamp SDF kernels for TexturePaint.

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                             MESH & UV G-BUFFER GPU LAYOUTS
//------------------------------------------------------------------------------------------------------------------------

struct GpuPaintSurfaceVertex
{
    float3 Position;
    float  PartOrdinal;
    float3 SmoothNormal;
    float  IslandOrdinal;
    float3 Tangent;
    float  Handedness;
    float3 Bitangent;
    float  UvCoordU;
    float  UvCoordV;
    float  BarycentricX;
    float  BarycentricY;
    float  WireMask;
};

struct GpuPaintUvRasterConfig
{
    uint4  ResolutionAndCounts; // x = ResolutionPx, y = VertexCount, z = HasExternalBake, w = DilationStep
    float4 BoundsMinDiag;       // xyz = BoundsMin, w = BoundsDiagMeters
    float4 BoundsMaxPad;        // xyz = BoundsMax, w = CurvatureGain
};

//------------------------------------------------------------------------------------------------------------------------
//                                       GPU STROKE DAB, STAMP & FLOOD-FILL LAYOUTS
//------------------------------------------------------------------------------------------------------------------------

struct GpuPaintStrokeDab
{
    float4 UvCenterRadiusHardness;  // x = U, y = V, z = RadiusUv, w = Hardness
    float4 WorldPosProjRadius;      // xyz = WorldPos, w = RadiusWorld (<= 0 disables 3D projection)
    float4 WorldNormalTipShape;     // xyz = WorldNormal, w = TipShapeOrdinal (0..5)
    float4 InkRgba;                 // rgb = Linear/sRGB Albedo, a = EffectiveFlowOpacity
    float4 PbrPackA;                // x = Roughness, y = Metalness, z = Height, w = NormalStrength
    float4 PbrPackB;                // x = Clearcoat, y = Sheen, z = Emissive, w = Specular
    float4 TipAngleRoundGrainErase; // x = TipAngleRad, y = TipRoundness, z = GrainDepth, w = EraseStrength (0 = paint, >0 = erase)
    float4 ExtraScalars;            // x = GrainScale, y = TipFalloffOrd, z = TargetPartPlusOne, w = CustomStampMode
    float4 CameraEyeProjFlags;      // xyz = CameraEyeWorld, w = CameraProjMode (1.0 = CameraScreenProj, 0.0 = TangentFallback)
    float4 CameraRightSpanX;        // xyz = CameraRight, w = ScreenHalfSpanNormX
    float4 CameraUpSpanY;           // xyz = CameraUp, w = ScreenHalfSpanNormY
    float4 CameraForwardTanFov;     // xyz = CameraForward, w = TanHalfFovY
    float4 ScreenCenterAspectOcc;   // xy = ScreenCenterNorm, z = AspectRatio, w = DepthOcclusionEnabled
};

struct GpuPaintStampInstance
{
    float4 UvCenterScaleRot;        // x = U, y = V, z = ScaleUv, w = RotationRad
    float4 WorldPosProjRadius;      // xyz = WorldPos, w = RadiusWorld (>0 = 3D projection)
    float4 WorldNormalAspect;       // xyz = WorldNormal, w = AspectRatio (Width / Height)
    float4 WorldTangentHeight;      // xyz = WorldTangent, w = HeightGain
    float4 TintRgba;                // rgb = AlbedoTint, a = Opacity
    float4 PbrPackA;                // x = Roughness, y = Metalness, z = Height, w = NormalStrength
    float4 PbrPackB;                // x = Occlusion, y = Emissive, z = GlowPower, w = Clearcoat
    float4 PbrPackC;                // x = CoatRough, y = Sheen, z = SheenRough, w = Specular
    float4 ShapeFlagsCustom;        // x = ShapeOrdinal (0..15), y = SourceKind (0=Preset, 1=CustomGpuTex, 2=GlyphTex), z = TargetPartPlusOne, w = Seed
    float4 CameraEyeProjFlags;      // xyz = CameraEyeWorld, w = CameraProjMode (1.0 = CameraScreenProj, 0.0 = TangentFallback)
    float4 CameraRightSpanX;        // xyz = CameraRight, w = ScreenHalfSpanNormX
    float4 CameraUpSpanY;           // xyz = CameraUp, w = ScreenHalfSpanNormY
    float4 CameraForwardTanFov;     // xyz = CameraForward, w = TanHalfFovY
    float4 ScreenCenterAspectOcc;   // xy = ScreenCenterNorm, z = AspectRatio, w = DepthOcclusionEnabled
};

struct GpuPaintStrokeDispatchConfig
{
    uint4  HeaderCounts;            // x = ResolutionPx, y = OperationKind (0=Clear, 1=DabBatch, 2=StampBatch, 3=FloodFill, 4=UvShift), z = ItemCount, w = ChannelMaskLo
    uint4  ScopeAndFlags;           // x = FillScope (0=Part, 1=Island, 2=WholeMesh), y = TargetOrdinal, z = FillUseGrain, w = ChannelMaskHi
    float4 FillInkRgba;             // rgb = InkColor, a = Opacity
    float4 FillPbrA;                // x = Roughness, y = Metalness, z = Height, w = NormalStrength
    float4 FillPbrB;                // x = Clearcoat, y = Sheen, z = Emissive, w = GrainScale
    float4 ShiftTransform;          // x = OffsetU, y = OffsetV, z = ScaleUV, w = RotationRad
};

//------------------------------------------------------------------------------------------------------------------------
//                                       GPU 22-CHANNEL LAYER COMPOSITOR LAYOUTS
//------------------------------------------------------------------------------------------------------------------------

struct GpuPaintLayerDescriptor
{
    uint4  Header;                  // x = Category (0..7), y = BlendMode (0..9), z = PersistentPaintSlot, w = OptionBits (bit0=HasMask, bit1=InvertMask, bit2=Triplanar, bit3=UseCustomPattern, bit4=HasStamps)
    uint4  ChannelMasks;            // x = ChannelMaskLo (bits 0..21), y = PartFilter, z = FillPatternMode (0..6), w = WearGeneratorMode (0..3)
    float4 OpacityAndUvXform;       // x = EffectiveOpacity, y = UvScale, z = UvRotationRad, w = OffsetU
    float4 UvOffsetAndWear;         // x = OffsetV, y = WearAmount, z = WearContrast, w = WearGrungeScale
    float4 MaskParams;              // x = MaskNoiseScale, y = MaskContrast, z = MaskCoverage, w = MaskSeed
    float4 ColorPrimary;            // rgb = BaseColorA, a = LayerOpacityScalar
    float4 ColorSecondary;          // rgb = SecondaryColorB, a = PatternFillAngleRad
    float4 PbrScalars0;             // x = Roughness, y = Metalness, z = Height, w = NormalStrength
    float4 PbrScalars1;             // x = AmbientOcclusion, y = Emissive, z = GlowPower, w = Clearcoat
    float4 PbrScalars2;             // x = CoatRoughness, y = Sheen, z = SheenRoughness, w = Specular
    float4 PbrScalars3;             // x = Anisotropy, y = Iridescence, z = IridescenceFilmNm, w = Transmission
    float4 PbrScalars4;             // x = Subsurface, y = GrainScale, z = GrainDepth, w = StampCountInSlice
    float4 SpecularTintRgba;        // rgb = SpecularColor, a = StampFirstIndex
    float4 SheenSubsurfPacked;      // xy = SheenColor.rg, zw = SheenColor.b, SubsurfaceColor.r
    float4 SubsurfTailGradMeta;     // xy = SubsurfaceColor.gb, z = GradPointCount, w = GradFalloffScale
    float4 GradPointPosRadius[8];   // xyz = WorldPos, w = RadiusWorld
    float4 GradPointColors[8];      // rgb = PointColor, a = PointRoughness
};

struct GpuPaintLayerStackConfig
{
    uint4  CountsAndFlags;          // x = ResolutionPx, y = LayerCount, z = HasExternalBakedMaps, w = DilationPassIndex
    float4 BaseSubstrateColor;      // rgb = Default clay albedo, a = Default roughness
    float4 MeshBoundsMin;           // xyz = BoundsMin, w = BoundsDiag
    float4 MeshBoundsMax;           // xyz = BoundsMax, w = LightAzimuthRad
};

//------------------------------------------------------------------------------------------------------------------------
//                                      GPU 3D & 2D VIEWPORT RESOLVE LAYOUTS
//------------------------------------------------------------------------------------------------------------------------

struct GpuPaintSpatialResolveConfig
{
    float4x4 ViewProjMatrix;
    float4   CameraEyeLayout;       // xyz = CameraEyeWorld, w = ViewChannelIndex (0=LitOpenPBR, 1..22=Diagnostic)
    float4   ViewportMetrics;       // x = WidthPx, y = HeightPx, z = UvZoom, w = WireframeStrength
    float4   UvPanAndLight;         // x = UvPanU, y = UvPanV, z = LightYawRad, w = ExposureScale
    float4   CursorWorldPosRadius;  // xyz = CursorWorldPos, w = CursorWorldRadius (<=0 hidden)
    float4   CursorWorldNormalRot;  // xyz = CursorWorldNormal, w = CursorRotationRad
    float4   CursorUvAndTool;       // x = CursorU, y = CursorV, z = CursorRadiusUv, w = ToolPreviewMode (0=None, 1=BrushRing, 2=StampPreview, 3=EraserRing)
    float4   CursorTintShape;       // rgb = BrushInkPreview, a = ActiveStampOrdinal (0..15, 16=Custom, 17=Glyph)
    uint4    GradGizmoCounts;       // x = GradPointCount, y = ActiveGradIdxPlusOne, z = CurvePointCount, w = Flags (bit0=ShowGradGizmos, bit1=ShowCurveOverlay)
    float4   GradScreenPoints[8];   // xy = ScreenPx, z = ClipDepth, w = WorldRadiusPx
    float4   GradPointColors[8];    // rgb = PointColor, a = VisibleFrontFacing
    float4   CurveScreenPoints[16]; // xy = ScreenPx, z = RadiusPx, w = ValidFlag
    float4   CursorScreenMetrics;   // xy = CursorScreenPx, z = CursorHalfRadiusPx, w = StampAspectRatio
    float4   CameraForwardBasis;    // xyz = CameraForward, w = CameraProjectivePreview
};

//------------------------------------------------------------------------------------------------------------------------
//                                       DETERMINISTIC GPU PROCEDURAL HASH & FBM
//------------------------------------------------------------------------------------------------------------------------

uint PaintMixUint(uint Value)
{
    Value ^= Value >> 16u;
    Value *= 0x7feb352du;
    Value ^= Value >> 15u;
    Value *= 0x846ca68bu;
    Value ^= Value >> 16u;
    return Value;
}

float PaintHash21(float2 P, uint Seed)
{
    int2 Qi = int2(floor(P * 4096.0));
    uint H  = PaintMixUint(uint(Qi.x) * 374761393u ^ uint(Qi.y) * 668265263u ^ (Seed * 2246822519u + 0x9e3779b9u));
    return float(H & 0x00FFFFFFu) * (1.0 / 16777215.0);
}

float PaintValueNoise2D(float2 P, uint Seed)
{
    float2 Cell = floor(P);
    float2 Frac = frac(P);
    float2 Smooth = Frac * Frac * (3.0 - 2.0 * Frac);

    uint BaseX = uint(int(Cell.x));
    uint BaseY = uint(int(Cell.y));
    float A = float(PaintMixUint(BaseX * 1597334677u ^ BaseY * 3812015801u ^ Seed) & 0xFFFFu) / 65535.0;
    float B = float(PaintMixUint((BaseX + 1u) * 1597334677u ^ BaseY * 3812015801u ^ Seed) & 0xFFFFu) / 65535.0;
    float C = float(PaintMixUint(BaseX * 1597334677u ^ (BaseY + 1u) * 3812015801u ^ Seed) & 0xFFFFu) / 65535.0;
    float D = float(PaintMixUint((BaseX + 1u) * 1597334677u ^ (BaseY + 1u) * 3812015801u ^ Seed) & 0xFFFFu) / 65535.0;

    return lerp(lerp(A, B, Smooth.x), lerp(C, D, Smooth.x), Smooth.y);
}

float PaintFbm2D(float2 P, uint Seed)
{
    float Sum = 0.0;
    float Amp = 0.5;
    float2 Cur = P;
    [unroll]
    for (int Oct = 0; Oct < 4; ++Oct)
    {
        Sum += Amp * PaintValueNoise2D(Cur, Seed + uint(Oct) * 97u);
        Cur = float2(Cur.x * 1.62 - Cur.y * 1.18, Cur.x * 1.18 + Cur.y * 1.62);
        Amp *= 0.5;
    }
    return saturate(Sum / 0.9375);
}

float PaintValueNoise3D(float3 P, uint Seed)
{
    float3 Cell = floor(P);
    float3 Frac = frac(P);
    float3 S    = Frac * Frac * (3.0 - 2.0 * Frac);

    int3 Ci = int3(Cell);
    float C000 = float(PaintMixUint(uint(Ci.x) * 73856093u ^ uint(Ci.y) * 19349663u ^ uint(Ci.z) * 83492791u ^ Seed) & 0xFFFFu) / 65535.0;
    float C100 = float(PaintMixUint(uint(Ci.x + 1) * 73856093u ^ uint(Ci.y) * 19349663u ^ uint(Ci.z) * 83492791u ^ Seed) & 0xFFFFu) / 65535.0;
    float C010 = float(PaintMixUint(uint(Ci.x) * 73856093u ^ uint(Ci.y + 1) * 19349663u ^ uint(Ci.z) * 83492791u ^ Seed) & 0xFFFFu) / 65535.0;
    float C110 = float(PaintMixUint(uint(Ci.x + 1) * 73856093u ^ uint(Ci.y + 1) * 19349663u ^ uint(Ci.z) * 83492791u ^ Seed) & 0xFFFFu) / 65535.0;
    float C001 = float(PaintMixUint(uint(Ci.x) * 73856093u ^ uint(Ci.y) * 19349663u ^ uint(Ci.z + 1) * 83492791u ^ Seed) & 0xFFFFu) / 65535.0;
    float C101 = float(PaintMixUint(uint(Ci.x + 1) * 73856093u ^ uint(Ci.y) * 19349663u ^ uint(Ci.z + 1) * 83492791u ^ Seed) & 0xFFFFu) / 65535.0;
    float C011 = float(PaintMixUint(uint(Ci.x) * 73856093u ^ uint(Ci.y + 1) * 19349663u ^ uint(Ci.z + 1) * 83492791u ^ Seed) & 0xFFFFu) / 65535.0;
    float C111 = float(PaintMixUint(uint(Ci.x + 1) * 73856093u ^ uint(Ci.y + 1) * 19349663u ^ uint(Ci.z + 1) * 83492791u ^ Seed) & 0xFFFFu) / 65535.0;

    float X00 = lerp(C000, C100, S.x);
    float X10 = lerp(C010, C110, S.x);
    float X01 = lerp(C001, C101, S.x);
    float X11 = lerp(C011, C111, S.x);
    return lerp(lerp(X00, X10, S.y), lerp(X01, X11, S.y), S.z);
}

float PaintFbm3D(float3 P, uint Seed)
{
    float Sum = 0.0;
    float Amp = 0.5;
    float3 Cur = P;
    [unroll]
    for (int Oct = 0; Oct < 4; ++Oct)
    {
        Sum += Amp * PaintValueNoise3D(Cur, Seed + uint(Oct) * 131u);
        Cur *= 2.03;
        Amp *= 0.5;
    }
    return saturate(Sum / 0.9375);
}

//------------------------------------------------------------------------------------------------------------------------
//                                  16-SHAPE GPU STAMP STUDIO SDF & RELIEF KERNEL
//------------------------------------------------------------------------------------------------------------------------
// LocalP is normalized in [-1, +1]^2 inside the stamp decal quad. Returns float2(CoverageAlpha, NormalizedReliefHeight).

float PaintSdBox2D(float2 P, float2 HalfExtents)
{
    float2 D = abs(P) - HalfExtents;
    return length(max(D, float2(0.0, 0.0))) + min(max(D.x, D.y), 0.0);
}

float PaintSdHexagon2D(float2 P, float Radius)
{
    const float3 K = float3(-0.866025404, 0.5, 0.577350269);
    P = abs(P);
    P -= 2.0 * min(dot(K.xy, P), 0.0) * K.xy;
    P -= float2(clamp(P.x, -K.z * Radius, K.z * Radius), Radius);
    return length(P) * sign(P.y);
}

float PaintSdStar5(float2 P, float OuterR, float InnerRatio)
{
    const float2 K1 = float2(0.809016994375, -0.587785252292);
    const float2 K2 = float2(-K1.x, K1.y);
    P.x = abs(P.x);
    P -= 2.0 * max(dot(K1, P), 0.0) * K1;
    P -= 2.0 * max(dot(K2, P), 0.0) * K2;
    P.x = abs(P.x);
    P.y -= OuterR;
    float2 Ba = InnerRatio * float2(-K1.y, K1.x) - float2(0.0, 1.0);
    float H = clamp(dot(P, Ba) / dot(Ba, Ba), 0.0, OuterR);
    return length(P - Ba * H) * sign(P.y * Ba.x - P.x * Ba.y);
}

float2 EvaluateStampPresetGpu(float2 LocalP, uint ShapeOrdinal, uint Seed)
{
    float R2 = dot(LocalP, LocalP);
    if (R2 > 1.35)
    {
        return float2(0.0, 0.0);
    }
    float R = sqrt(R2);
    uint Ord = ShapeOrdinal % 16u;

    if (Ord == 0u) // Round (soft airbrush falloff)
    {
        float Cov = pow(saturate(1.0 - R), 1.65);
        return float2(Cov, Cov);
    }
    if (Ord == 1u) // Hard round (crisp disc)
    {
        float Cov = 1.0 - smoothstep(0.84, 0.90, R);
        float Relief = saturate(1.0 - R * R * 0.65) * Cov;
        return float2(Cov, Relief);
    }
    if (Ord == 2u) // Square (rounded chamfered decal)
    {
        float D = PaintSdBox2D(LocalP, float2(0.74, 0.74)) - 0.08;
        float Cov = 1.0 - smoothstep(-0.02, 0.03, D);
        float Bevel = saturate(-D * 3.2);
        return float2(Cov, Cov * Bevel);
    }
    if (Ord == 3u) // Flat nib (45-deg calligraphic chisel)
    {
        float2 RotP = float2(LocalP.x * 0.866 - LocalP.y * 0.5, LocalP.x * 0.5 + LocalP.y * 0.866);
        float D = PaintSdBox2D(RotP, float2(0.82, 0.24)) - 0.04;
        float Cov = 1.0 - smoothstep(-0.02, 0.03, D);
        return float2(Cov, Cov * (0.65 + 0.35 * (1.0 - abs(RotP.y) / 0.28)));
    }
    if (Ord == 4u) // Chalk (dry mineral tooth)
    {
        float Base = 1.0 - smoothstep(0.62, 0.94, R);
        float Tooth = PaintFbm2D(LocalP * 9.5 + 3.1, Seed ^ 0x51A7u);
        float Fine  = PaintValueNoise2D(LocalP * 26.0, Seed ^ 0x9921u);
        float Cov   = saturate((Base * (0.45 + 0.85 * Tooth) * (0.65 + 0.55 * Fine) - 0.16) * 1.45);
        return float2(Cov, Cov * Tooth);
    }
    if (Ord == 5u) // Graphite (directional paper-tooth hatching)
    {
        float Base   = 1.0 - smoothstep(0.45, 0.95, R);
        float Streak = PaintValueNoise2D(float2(LocalP.x * 28.0, LocalP.y * 5.5), Seed ^ 0x331Bu);
        float Grain  = PaintFbm2D(LocalP * 14.0, Seed ^ 0x771Cu);
        float Cov    = saturate(Base * (0.35 + 0.65 * Streak) * (0.50 + 0.60 * Grain) * 1.35);
        return float2(Cov, Cov * 0.45);
    }
    if (Ord == 6u) // Bristle (hog-hair filament cluster)
    {
        float2 Grid = LocalP * 5.2;
        float2 Cell = floor(Grid);
        float2 Frac = frac(Grid) - 0.5;
        uint   H    = PaintMixUint(uint(int(Cell.x) + 64) * 73856093u ^ uint(int(Cell.y) + 64) * 19349663u ^ Seed);
        float2 Jit  = float2(float(H & 0xFFu) / 255.0 - 0.5, float((H >> 8u) & 0xFFu) / 255.0 - 0.5) * 0.42;
        float  Rad  = 0.18 + 0.16 * (float((H >> 16u) & 0xFFu) / 255.0);
        float  Hair = 1.0 - smoothstep(Rad * 0.65, Rad, length(Frac - Jit));
        float  Env  = 1.0 - smoothstep(0.68, 0.96, R);
        float  Cov  = Hair * Env;
        return float2(Cov, Cov * (0.5 + 0.5 * Hair));
    }
    if (Ord == 7u) // Splatter (central splash + droplets)
    {
        float Warp = PaintFbm2D(LocalP * 4.2, Seed ^ 0xA412u);
        float Core = 1.0 - smoothstep(0.28, 0.34, R - (Warp - 0.5) * 0.22);
        float2 DGrid = LocalP * 6.5;
        float2 DCell = floor(DGrid);
        float2 DFrac = frac(DGrid) - 0.5;
        uint   DH    = PaintMixUint(uint(int(DCell.x) + 32) * 2654435761u ^ uint(int(DCell.y) + 32) * 805459861u ^ Seed);
        float  Keep  = (float(DH & 0xFFu) / 255.0) > 0.58 ? 1.0 : 0.0;
        float2 DJit  = float2(float((DH >> 8u) & 0xFFu) / 255.0 - 0.5, float((DH >> 16u) & 0xFFu) / 255.0 - 0.5) * 0.45;
        float  DRad  = 0.08 + 0.16 * (1.0 - saturate(R));
        float  Drop  = Keep * (1.0 - smoothstep(DRad * 0.7, DRad, length(DFrac - DJit))) * (1.0 - smoothstep(0.75, 0.98, R));
        float  Cov   = max(Core, Drop);
        return float2(Cov, Cov * 0.85);
    }
    if (Ord == 8u) // Spray (stochastic aerosol mist)
    {
        float Falloff = pow(saturate(1.0 - R), 1.35);
        float Mist    = PaintHash21(LocalP * 19.0, Seed ^ 0xC801u);
        float SmoothM = PaintFbm2D(LocalP * 12.0, Seed ^ 0x18F2u);
        float Dots    = smoothstep(1.0 - Falloff * 0.88, 1.0 - Falloff * 0.88 + 0.15, Mist);
        float Cov     = saturate(Falloff * (0.38 * SmoothM + 0.62 * Dots));
        return float2(Cov, Cov * 0.35);
    }
    if (Ord == 9u) // Leaf (pointed botanical blade + central midrib vein)
    {
        float2 Q = LocalP;
        Q.y = (Q.y + 0.05) * 1.05;
        float WidthProfile = max(0.0, (1.0 - Q.y * Q.y) * (0.56 - 0.14 * Q.y));
        float BladeDist = abs(Q.x) - WidthProfile;
        float TipCap = abs(Q.y) - 0.88;
        float D = max(BladeDist, TipCap);
        float Cov = 1.0 - smoothstep(-0.02, 0.025, D);
        float Vein = exp(-abs(Q.x) * 28.0) + 0.45 * exp(-abs(abs(Q.x) * 1.4 - frac((Q.y + 1.0) * 3.5) * 0.18) * 22.0);
        return float2(Cov, Cov * saturate(0.55 + 0.45 * Vein));
    }
    if (Ord == 10u) // Ink blot (symmetric organic Rorschach silhouette)
    {
        float2 SymP = float2(abs(LocalP.x), LocalP.y);
        float  Org  = PaintFbm2D(SymP * 3.6 + float2(1.7, -0.8), Seed ^ 0x4B10u);
        float  Rad  = length(LocalP * float2(1.05, 1.12));
        float  D    = Rad - (0.36 + 0.52 * Org);
        float  Cov  = 1.0 - smoothstep(-0.02, 0.035, D);
        return float2(Cov, Cov * saturate(0.7 + 0.3 * Org));
    }
    if (Ord == 11u) // Cloud (soft multi-lobe cumulus puff)
    {
        float D1 = length(LocalP - float2( 0.00, -0.06)) - 0.44;
        float D2 = length(LocalP - float2(-0.34,  0.10)) - 0.33;
        float D3 = length(LocalP - float2( 0.34,  0.10)) - 0.33;
        float D4 = length(LocalP - float2(-0.16, -0.26)) - 0.30;
        float D5 = length(LocalP - float2( 0.18, -0.24)) - 0.28;
        float D  = min(D1, min(min(D2, D3), min(D4, D5)));
        D -= (PaintFbm2D(LocalP * 4.5, Seed ^ 0x77C0u) - 0.5) * 0.12;
        float Cov = 1.0 - smoothstep(-0.08, 0.06, D);
        return float2(Cov, Cov * saturate(-D * 2.2));
    }
    if (Ord == 12u) // Star (exact 5-pointed star SDF)
    {
        float D = PaintSdStar5(float2(LocalP.x, -LocalP.y), 0.86, 0.42);
        float Cov = 1.0 - smoothstep(-0.02, 0.025, D);
        float Ridge = saturate(1.0 - R * 0.75);
        return float2(Cov, Cov * Ridge);
    }
    if (Ord == 13u) // Sparkle (4-ray astroid star flare)
    {
        float2 A = abs(LocalP);
        float  Astroid = pow(A.x, 0.55) + pow(A.y, 0.55) - 0.92;
        float  Core    = exp(-R2 * 9.0);
        float  Ray     = 1.0 - smoothstep(-0.04, 0.05, Astroid);
        float  Cov     = saturate(max(Ray, Core));
        return float2(Cov, Cov);
    }
    if (Ord == 14u) // Hexagon (exact regular 6-gon SDF)
    {
        float D = PaintSdHexagon2D(LocalP, 0.78);
        float Cov = 1.0 - smoothstep(-0.02, 0.025, D);
        float Bevel = saturate(-D * 3.0);
        return float2(Cov, Cov * Bevel);
    }

    // Ord == 15u: Knife (palette-knife impasto taper + directional scrape ridge)
    {
        float Taper = max(0.04, (1.0 - abs(LocalP.y) * 0.95) * 0.36);
        float D = max(abs(LocalP.x) - Taper, abs(LocalP.y) - 0.88);
        float Scrape = PaintFbm2D(float2(LocalP.x * 16.0, LocalP.y * 3.5), Seed ^ 0xE51Fu);
        float Cov = (1.0 - smoothstep(-0.02, 0.03, D)) * saturate(0.65 + 0.55 * Scrape);
        float Impasto = Cov * saturate(0.45 + 0.55 * (LocalP.x / max(0.08, Taper) * 0.5 + 0.5));
        return float2(Cov, Impasto);
    }
}

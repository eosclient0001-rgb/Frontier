/*============================================================================================================================================
                                                   FLUIDVOLUMECOMPOSITECOMPUTE.SLANG
============================================================================================================================================*/
// Full-resolution linear-HDR bilinear composite of half-res FluidVolumeMarchCompute over WorldDisplayView.
// Mirrors VehicleHmiPrototype's exact InvAcesFilm -> linear composite -> AcesFilm pipeline (zero double-tonemap!),
// plus tarmac volumetric sun cast shadows & warm orange tyre-fire floor bounce from pre-integrated ImgSunLight.

import FluidVolumeAccess;

/// Shared with FluidVolumeMarchUniformBlock (368 bytes, 16-byte aligned).
public struct FluidVolumeCompositeUniformBlock
{
    public FluidVolumeUniformBlock Volume;                 // 160 B (Fluid Y-Up grid)
    public float4                  CamOriginFovTan;        // xyz = camera world origin (Z-Up), w = tan(fovY * 0.5)
    public float4                  CamRightAspect;         // xyz = camera right (Z-Up), w = aspect (fullW / fullH)
    public float4                  CamUpNear;              // xyz = camera up (Z-Up), w = nearClip
    public float4                  CamForwardFar;          // xyz = camera forward (Z-Up), w = farClip
    public uint4                   DimsFrameGBuf;          // x = fullW, y = fullH, z = frameIndex, w = depth source (0 none, 1 texture, 2 buffers)
    public uint4                   LightGridSteps;         // xyz = half-res light grid cells, w = marchSteps
    public float4                  SunDirIntensity;        // xyz = normalized sun dir (Y-Up), w = sunIntensity
    public float4                  SunColorAnisotropy;     // xyz = sun RGB, w = anisotropy g
    public float4                  AlbedoDensityScale;     // xyz = smoke albedo, w = densityScale
    public float4                  AmbientAbsorption;      // xyz = ambient sky RGB, w = absorption
    public float4                  FireParams;             // x = fireIntensity, y = fireThreshold, z = fireSoftness, w = fireLightStrength
    public float4                  DetailGroundTime;       // x = detailStrength, y = detailFreq, z = groundHeightYUp, w = simTimeSec
    public float4                  ExposureOpacity;        // x = exposure, y = fireOpacity, z = multiScatterGain, w = unused
};

[[vk::binding(0, 0)]] ConstantBuffer<FluidVolumeCompositeUniformBlock> uParams;
[[vk::binding(1, 0)]] Texture2D<float4>                                gWorldDisplay;  // RGBA8_UNORM already ACES-tonemapped sRGB
[[vk::binding(2, 0)]] Texture2D<float4>                                gPlumeMarch;    // Half-res RGBA16F (inScatter.rgb, transmittance)
[[vk::binding(3, 0)]] SamplerState                                     gLinearClamp;
[[vk::binding(4, 0)]] Texture2D<float4>                                gGBufPosMat;    // Full-res SurfelGi RGBA32F (Z-Up)
[[vk::binding(5, 0)]] Texture3D<float4>                                gSunLight;      // Half-res RGBA16F (sunT, zenithT, fireGlow, peak)
[[vk::binding(6, 0)]] [format("rgba8")] RWTexture2D<float4>            gOutputDisplay; // Full-res RGBA8_UNORM for SwapchainPresenter

[[vk::binding(7, 0)]] StructuredBuffer<float4> WorldPositions;
[[vk::binding(8, 0)]] StructuredBuffer<float4> WorldNormals;

float4 LoadFluidOpaqueWorldPosition(int2 Pixel)
{
    if (uParams.DimsFrameGBuf.w == 2u)
    {
        uint Index = uint(Pixel.y) * uParams.DimsFrameGBuf.x + uint(Pixel.x);
        float4 Position = WorldPositions[Index];
        // Radiometric sky uses a negative position mask; opaque zero masks remain valid via normal.w's instance token.
        bool OpaqueHit = Position.w >= 0.0 && asuint(WorldNormals[Index].w) != 0u;
        return float4(Position.xyz, OpaqueHit ? 1.0 : 0.0);
    }
    return gGBufPosMat.Load(int3(Pixel, 0));
}

float3 WorldZUpToFluidYUp(float3 zUp)
{
    return float3(zUp.x, zUp.z, -zUp.y);
}

float3 AcesFilm(float3 x)
{
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

// Exact analytical inverse of Narkowicz ACES filmic curve so world radiance and plume in-scatter combine in linear HDR
float3 InvAcesFilm(float3 y)
{
    float3 c = clamp(y, float3(0.0, 0.0, 0.0), float3(0.985, 0.985, 0.985));
    float3 a = 2.51 - 2.43 * c;
    float3 b = 0.03 - 0.59 * c;
    float3 d = -0.14 * c;
    float3 disc = max(b * b - 4.0 * a * d, float3(0.0, 0.0, 0.0));
    return max((-b + sqrt(disc)) / max(2.0 * a, float3(1.0e-4, 1.0e-4, 1.0e-4)), float3(0.0, 0.0, 0.0));
}

float3 SrgbToLinear(float3 c)
{
    return pow(max(c, float3(0.0, 0.0, 0.0)), float3(2.2, 2.2, 2.2));
}

float3 LinearToSrgb(float3 c)
{
    return pow(clamp(c, float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0)), float3(1.0 / 2.2, 1.0 / 2.2, 1.0 / 2.2));
}

float EvaluateHalfBlockMinDepth(uint2 halfCoord, uint fullW, uint fullH, float3 camOriginZ, float farClip)
{
    float minD  = farClip;
    uint  baseX = halfCoord.x * 2u;
    uint  baseY = halfCoord.y * 2u;
    for (uint dy = 0u; dy < 2u; ++dy)
    {
        for (uint dx = 0u; dx < 2u; ++dx)
        {
            int2   sp = int2(min(baseX + dx, fullW - 1u), min(baseY + dy, fullH - 1u));
            float4 pm = LoadFluidOpaqueWorldPosition(sp);
            if (asuint(pm.w) != 0u)
            {
                float d = length(pm.xyz - camOriginZ);
                if (d > 0.05) minD = min(minD, d);
            }
        }
    }
    return minD;
}

[shader("compute")]
[numthreads(8, 8, 1)]
void CompositeFluidVolumeEntry(uint3 tid : SV_DispatchThreadID)
{
    uint fullW = max(uParams.DimsFrameGBuf.x, 1u);
    uint fullH = max(uParams.DimsFrameGBuf.y, 1u);
    if (tid.x >= fullW || tid.y >= fullH) return;

    int2   px        = int2(tid.xy);
    float2 uv        = (float2(px) + 0.5) / float2(fullW, fullH);
    float4 worldSrgb = gWorldDisplay.Load(int3(px, 0));
    float4 plume     = gPlumeMarch.SampleLevel(gLinearClamp, uv, 0.0);

    // Depth-aware bilateral 2x2 upsampling when G-Buffer depth is active (eliminates 2x2 blocky silhouette halos!)
    float4 fullPosMat = float4(0.0, 0.0, 0.0, 0.0);
    if (uParams.DimsFrameGBuf.w != 0u)
    {
        fullPosMat = LoadFluidOpaqueWorldPosition(px);
        uint   halfW      = max((fullW + 1u) >> 1u, 1u);
        uint   halfH      = max((fullH + 1u) >> 1u, 1u);
        float3 camOriginZ = uParams.CamOriginFovTan.xyz;
        float  farClip    = uParams.CamForwardFar.w;
        float  fullDepth  = (asuint(fullPosMat.w) != 0u) ? max(0.05, length(fullPosMat.xyz - camOriginZ)) : farClip;

        float2 halfPos = (float2(px) + 0.5) * 0.5 - 0.5;
        int2   h0      = int2(floor(halfPos));
        float2 fracH   = halfPos - float2(h0);

        float4 accumPlume = float4(0.0, 0.0, 0.0, 0.0);
        float  weightSum  = 0.0;
        float  depthScale = 1.0 / max(0.25, fullDepth * 0.06);
        for (int oy = 0; oy <= 1; ++oy)
        {
            float wy = (oy == 0) ? (1.0 - fracH.y) : fracH.y;
            uint  hy = uint(clamp(h0.y + oy, 0, int(halfH) - 1));
            for (int ox = 0; ox <= 1; ++ox)
            {
                float wx       = (ox == 0) ? (1.0 - fracH.x) : fracH.x;
                uint  hx       = uint(clamp(h0.x + ox, 0, int(halfW) - 1));
                float tapDepth = EvaluateHalfBlockMinDepth(uint2(hx, hy), fullW, fullH, camOriginZ, farClip);
                float wDepth   = exp(-abs(fullDepth - tapDepth) * depthScale);
                float w        = wx * wy * wDepth;
                accumPlume    += gPlumeMarch.Load(int3(int(hx), int(hy), 0)) * w;
                weightSum     += w;
            }
        }
        if (weightSum > 1.0e-4)
        {
            plume = accumPlume / weightSum;
        }
    }

    float3 inScatter     = max(plume.rgb, float3(0.0, 0.0, 0.0));
    float  transmittance = clamp(plume.a, 0.0, 1.0);

    // Optional tarmac sun cast shadow & tyre-fire floor bounce on opaque world surfaces inside the fluid AABB
    float  groundShade = 1.0;
    float3 floorBounce = float3(0.0, 0.0, 0.0);
    if (uParams.DimsFrameGBuf.w != 0u)
    {
        float4 pm = fullPosMat;
        if (asuint(pm.w) != 0u)
        {
            float3 worldY     = WorldZUpToFluidYUp(pm.xyz);
            float3 gridCentre = uParams.Volume.GridCentreCellSize.xyz;
            float3 halfExt    = GridHalf(uParams.Volume);
            float3 volMin     = gridCentre - halfExt;
            float3 volMax     = gridCentre + halfExt;

            // Lift sample slightly along +Y to read transmittance just above tarmac / lower bodywork
            float3 sampleY = worldY + float3(0.0, uParams.Volume.GridCentreCellSize.w * 0.75, 0.0);
            if (all(sampleY >= volMin) && all(sampleY <= volMax))
            {
                float3 uvw   = (sampleY - volMin) / max(volMax - volMin, float3(1.0e-4, 1.0e-4, 1.0e-4));
                float4 light = gSunLight.SampleLevel(gLinearClamp, uvw, 0.0);
                float  sunT  = clamp(light.r, 0.0, 1.0);
                // Soften shadow strength slightly above ground so car roof doesn't over-darken while tarmac gets crisp smoke shadow
                float  nearGround = 1.0 - smoothstep(0.12, 1.60, worldY.y - uParams.DetailGroundTime.z);
                groundShade = lerp(1.0, lerp(0.54, 1.0, sunT), 0.35 + 0.65 * nearGround);

                float fireGlow = max(light.b, 0.0);
                if (fireGlow > 0.005)
                {
                    floorBounce = float3(1.0, 0.40, 0.08) * fireGlow * uParams.FireParams.w * max(uParams.FireParams.x, 0.5) * 0.14;
                }
            }
        }
    }

    // Fast path: untouched pixel (zero smoke, zero shadow, zero fire bounce -> bit-exact pass-through!)
    if (transmittance > 0.999 && dot(inScatter, inScatter) < 1.0e-8 &&
        groundShade > 0.999 && dot(floorBounce, floorBounce) < 1.0e-8)
    {
        gOutputDisplay[px] = worldSrgb;
        return;
    }

    float  exposure  = max(uParams.ExposureOpacity.x, 0.25);
    float3 sceneHdr  = InvAcesFilm(SrgbToLinear(worldSrgb.rgb)) / exposure;
    sceneHdr         = sceneHdr * groundShade + floorBounce;
    float3 finalHdr  = sceneHdr * transmittance + inScatter;
    float3 finalSrgb = LinearToSrgb(AcesFilm(finalHdr * exposure));
    gOutputDisplay[px] = float4(finalSrgb, 1.0);
}

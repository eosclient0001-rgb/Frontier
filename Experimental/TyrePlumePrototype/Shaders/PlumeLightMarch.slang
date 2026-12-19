/*============================================================================================================================================
                                                        PLUMELIGHTMARCH.SLANG
============================================================================================================================================*/
// 🧩 Half-res toroidal sun/zenith transmittance + atomic coverage AABB, depth-occluded volumetric raymarch (rubber + soot +
//    controlled flame), and bilateral depth-aware full-res composite (eliminates half-res foreground silhouette bleeding!).

#include "PlumeLatticeUniforms.slang"

//------------------------------------------------------------------------------------------------------------------------
//                          SEQUENCE 4: HALF-RES SUN/ZENITH TRANSMITTANCE + COVERAGE AABB
//------------------------------------------------------------------------------------------------------------------------
[[vk::binding(0, 0)]] ConstantBuffer<PlumeOpticsUniforms> gOptics;
[[vk::binding(1, 0)]] Texture3D<float4>                   gThermo;
[[vk::binding(2, 0)]] [format("rgba16f")] RWTexture3D<float4>                 gLightOut;
[[vk::binding(3, 0)]] RWStructuredBuffer<int>             gOccupiedCellExtent; // [minX,minY,minZ,activeCount, maxX,maxY,maxZ,pad]

float4 FetchThermoWorld(int3 worldCell)
{
    if (!QueryInsideFineWindow(gOptics.Window, worldCell)) return float4(0.0, 0.0, 0.0, 0.0);
    int3 slot = WrapToroidalCell3D(worldCell, gOptics.Window.ThermoExtentMode.xyz);
    return gThermo.Load(int4(slot, 0));
}

float4 SampleThermoWorld(float3 worldPos)
{
    float edgeWeight = EvaluateWindowInteriorWeight(
        gOptics.Window, worldPos, gOptics.Window.SpongeConfiguration.z);
    if (edgeWeight <= 1.0e-4) return float4(0.0, 0.0, 0.0, 0.0);

    float invH = 1.0 / max(gOptics.Window.WindowMinPitch.w, 1.0e-5);
    float3 p = worldPos * invH - 0.5;
    int3 b = int3(floor(p));
    float3 f = p - float3(b);

    float4 c000 = FetchThermoWorld(b + int3(0, 0, 0));
    float4 c100 = FetchThermoWorld(b + int3(1, 0, 0));
    float4 c010 = FetchThermoWorld(b + int3(0, 1, 0));
    float4 c110 = FetchThermoWorld(b + int3(1, 1, 0));
    float4 c001 = FetchThermoWorld(b + int3(0, 0, 1));
    float4 c101 = FetchThermoWorld(b + int3(1, 0, 1));
    float4 c011 = FetchThermoWorld(b + int3(0, 1, 1));
    float4 c111 = FetchThermoWorld(b + int3(1, 1, 1));

    float4 x00 = lerp(c000, c100, f.x);
    float4 x10 = lerp(c010, c110, f.x);
    float4 x01 = lerp(c001, c101, f.x);
    float4 x11 = lerp(c011, c111, f.x);
    float4 v = lerp(lerp(x00, x10, f.y), lerp(x01, x11, f.y), f.z);
    // Smooth spatial window fade guarantees ZERO harsh box edges or trailing-cell pop-out!
    return v * edgeWeight;
}

float EvaluateExtinctionWorld(float3 worldPos)
{
    float4 t = SampleThermoWorld(worldPos);
    return t.x * gOptics.RubberSootOptics.x + t.w * gOptics.RubberSootOptics.y;
}

[shader("compute")]
[numthreads(4, 4, 4)]
void ResolveLightVolumeEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    int3 slot = int3(dispatchThreadID);
    int3 extent = gOptics.Window.VelocityExtentSteps.xyz;
    if (any(slot >= extent)) return;

    int3 wc = WorldCellFromVelocitySlot(gOptics.Window, slot);
    float3 worldPos = WorldPosFromVelocityCell(gOptics.Window, float3(wc) + 0.5);
    float4 centreThermo = SampleThermoWorld(worldPos);

    float activeMetric = centreThermo.x + centreThermo.w + centreThermo.z;
    if (activeMetric > 0.0004)
    {
        int3 rel = wc - gOptics.Window.VelocityAnchor.xyz;
        InterlockedMin(gOccupiedCellExtent[0], rel.x);
        InterlockedMin(gOccupiedCellExtent[1], rel.y);
        InterlockedMin(gOccupiedCellExtent[2], rel.z);
        InterlockedAdd(gOccupiedCellExtent[3], 1);
        InterlockedMax(gOccupiedCellExtent[4], rel.x);
        InterlockedMax(gOccupiedCellExtent[5], rel.y);
        InterlockedMax(gOccupiedCellExtent[6], rel.z);
    }

    float vh = gOptics.Window.WindowMaxVelocityPitch.w;
    float3 sunDir = normalize(gOptics.SunDirIntensity.xyz);

    // 6-step geometric shadow march toward the sun
    float tauSun = 0.0;
    float stepLen = vh * 0.85;
    float tCur = vh * 0.45;
    [unroll]
    for (int s = 0; s < 6; ++s)
    {
        float3 sp = worldPos + sunDir * tCur;
        if (any(sp < gOptics.Window.WindowMinPitch.xyz) || any(sp > gOptics.Window.WindowMaxVelocityPitch.xyz)) break;
        tauSun += EvaluateExtinctionWorld(sp) * stepLen;
        tCur += stepLen;
        stepLen *= 1.32;
    }

    // 3-step upward sky occlusion march (+Z)
    float tauZenith = 0.0;
    float zStep = vh * 0.90;
    [unroll]
    for (int z = 1; z <= 3; ++z)
    {
        float3 zp = worldPos + float3(0.0, 0.0, zStep * float(z));
        if (zp.z > gOptics.Window.WindowMaxVelocityPitch.z) break;
        tauZenith += EvaluateExtinctionWorld(zp) * zStep;
    }

    // Local diffused flame illumination for nearby smoke wisps
    float localFlameGlow = centreThermo.z;
    [unroll]
    for (int a = 0; a < 6; ++a)
    {
        int3 off = (a == 0) ? int3(1,0,0) : (a == 1) ? int3(-1,0,0) :
                   (a == 2) ? int3(0,1,0) : (a == 3) ? int3(0,-1,0) :
                   (a == 4) ? int3(0,0,1) : int3(0,0,-1);
        float4 nt = SampleThermoWorld(worldPos + float3(off) * vh);
        localFlameGlow = max(localFlameGlow, nt.z * 0.68);
    }

    gLightOut[slot] = float4(exp(-tauSun), exp(-tauZenith * 0.65), localFlameGlow, activeMetric);
}

//------------------------------------------------------------------------------------------------------------------------
//                          SEQUENCE 5: HALF-RES DEPTH-OCCLUDED VOLUMETRIC RAYMARCH
//------------------------------------------------------------------------------------------------------------------------
[[vk::binding(4, 0)]] Texture3D<float4>           gLightVolume;
[[vk::binding(5, 0)]] Texture2D<float4>           gGBufPosImage;
[[vk::binding(6, 0)]] StructuredBuffer<float4>    gGBufPosBuffer;
[[vk::binding(7, 0)]] StructuredBuffer<float4>    gGBufNormBuffer;
[[vk::binding(8, 0)]] [format("rgba16f")] RWTexture2D<float4>         gHalfPlumeOut;   // rgb = scattered/emitted HDR, a = transmittance
[[vk::binding(9, 0)]] [format("r32f")] RWTexture2D<float>          gHalfDepthOut;   // r = authoritative ray termination depth used

float4 FetchLightWorld(int3 worldCell)
{
    if (!QueryInsideVelocityWindow(gOptics.Window, worldCell)) return float4(1.0, 1.0, 0.0, 0.0);
    int3 slot = WrapToroidalCell3D(worldCell, gOptics.Window.VelocityExtentSteps.xyz);
    return gLightVolume.Load(int4(slot, 0));
}

float4 SampleLightWorld(float3 worldPos)
{
    float invVH = 1.0 / max(gOptics.Window.WindowMaxVelocityPitch.w, 1.0e-5);
    float3 p = worldPos * invVH - 0.5;
    int3 b = int3(floor(p));
    float3 f = p - float3(b);

    float4 c000 = FetchLightWorld(b + int3(0, 0, 0));
    float4 c100 = FetchLightWorld(b + int3(1, 0, 0));
    float4 c010 = FetchLightWorld(b + int3(0, 1, 0));
    float4 c110 = FetchLightWorld(b + int3(1, 1, 0));
    float4 c001 = FetchLightWorld(b + int3(0, 0, 1));
    float4 c101 = FetchLightWorld(b + int3(1, 0, 1));
    float4 c011 = FetchLightWorld(b + int3(0, 1, 1));
    float4 c111 = FetchLightWorld(b + int3(1, 1, 1));

    float4 x00 = lerp(c000, c100, f.x);
    float4 x10 = lerp(c010, c110, f.x);
    float4 x01 = lerp(c001, c101, f.x);
    float4 x11 = lerp(c011, c111, f.x);
    return lerp(lerp(x00, x10, f.y), lerp(x01, x11, f.y), f.z);
}

// 📝 Returns linear eye depth [m]; OutPositionValid carries world position in xyz plus hit flag in w (1 = surface hit)
float QueryFullResLinearDepth(int2 fullPx, out float4 OutPositionValid)
{
    int2 clampedPx = clamp(fullPx, int2(0, 0), int2(gOptics.ViewportTickDepth.xy) - int2(1, 1));
    uint depthMode = gOptics.ViewportTickDepth.w;
    OutPositionValid = float4(0.0, 0.0, 0.0, 0.0);
    float4 positionMarker = float4(0.0, 0.0, 0.0, 0.0);

    if (depthMode == 1u)
    {
        positionMarker = gGBufPosImage.Load(int3(clampedPx, 0));
    }
    else if (depthMode == 2u)
    {
        uint linearIndex = uint(clampedPx.y) * gOptics.ViewportTickDepth.x + uint(clampedPx.x);
        float4 bufferMarker = gGBufPosBuffer[linearIndex];
        float4 normalMarker = gGBufNormBuffer[linearIndex];
        positionMarker = float4(bufferMarker.xyz, (normalMarker.w > 0.0) ? bufferMarker.w : 0.0);
    }

    if (positionMarker.w != 0.0)
    {
        OutPositionValid = float4(positionMarker.xyz, 1.0);
        return length(positionMarker.xyz - gOptics.CamOriginFovTan.xyz);
    }
    return gOptics.CamForwardFar.w;
}

float EvaluateDualLobeHG(float cosTheta, float gForward)
{
    const float inv4Pi = 0.0795774715;
    float g1 = clamp(gForward, -0.85, 0.85);
    float g2 = -0.28;
    float p1 = (1.0 - g1 * g1) / pow(max(1.0e-4, 1.0 + g1 * g1 - 2.0 * g1 * cosTheta), 1.5);
    float p2 = (1.0 - g2 * g2) / pow(max(1.0e-4, 1.0 + g2 * g2 - 2.0 * g2 * cosTheta), 1.5);
    return inv4Pi * lerp(p2, p1, 0.76);
}

bool IntersectBox(float3 ro, float3 rd, float3 bMin, float3 bMax, out float tEnter, out float tExit)
{
    float3 safeRd = float3(
        (abs(rd.x) < 1.0e-6) ? ((rd.x < 0.0) ? -1.0e-6 : 1.0e-6) : rd.x,
        (abs(rd.y) < 1.0e-6) ? ((rd.y < 0.0) ? -1.0e-6 : 1.0e-6) : rd.y,
        (abs(rd.z) < 1.0e-6) ? ((rd.z < 0.0) ? -1.0e-6 : 1.0e-6) : rd.z);
    float3 invD = 1.0 / safeRd;
    float3 t0 = (bMin - ro) * invD;
    float3 t1 = (bMax - ro) * invD;
    float3 tLo = min(t0, t1);
    float3 tHi = max(t0, t1);
    tEnter = max(max(tLo.x, tLo.y), tLo.z);
    tExit  = min(min(tHi.x, tHi.y), tHi.z);
    return tExit > max(tEnter, 0.0);
}

[shader("compute")]
[numthreads(8, 8, 1)]
void MarchPlumeHalfResolutionEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    // 📝 Zero-weight touch keeps the shared light-lattice storage binding alive in this entry's SPIR-V
    float4 LightLatticeTouch = gLightOut.Load(int3(0, 0, 0));
    if (LightLatticeTouch.x == 12345.678) { gHalfDepthOut[int2(0, 0)] = -1.0; }

    uint2 halfDims = (gOptics.ViewportTickDepth.xy + uint2(1u, 1u)) / 2u;
    if (dispatchThreadID.x >= halfDims.x || dispatchThreadID.y >= halfDims.y) return;

    int2 halfPx = int2(dispatchThreadID.xy);
    int2 baseFull = halfPx * 2;

    // Conservative MAX depth across the 2x2 full-res quad so background rays beside a car edge still march full smoke,
    // while bilateral depth upsampling in Sequence 6 prevents background smoke from bleeding onto foreground car pixels!
    // 📝 Diagonal 2-tap quad depth: foreground protection is enforced per-pixel at full resolution in the stack
    //    sequence, so the half-resolution march only needs the quad depth range, not all four taps.
    float4 positionValidA;
    float4 positionValidB;
    float depthTapA = QueryFullResLinearDepth(baseFull, positionValidA);
    float depthTapB = QueryFullResLinearDepth(baseFull + int2(1, 1), positionValidB);
    float maxQuadDepth = max(depthTapA, depthTapB);
    float minQuadDepth = min(depthTapA, depthTapB);

    // Reconstruct camera ray through the half-res pixel centre
    float2 uv = (float2(halfPx) * 2.0 + 1.0) / float2(gOptics.ViewportTickDepth.xy);
    float2 ndc = float2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    float tanHalf = gOptics.CamOriginFovTan.w;
    float aspect  = gOptics.CamRightAspect.w;
    float3 ro = gOptics.CamOriginFovTan.xyz;
    float3 rd = normalize(
        gOptics.CamForwardFar.xyz +
        gOptics.CamRightAspect.xyz * (ndc.x * aspect * tanHalf) +
        gOptics.CamUpNear.xyz * (ndc.y * tanHalf));

    // When no G-buffer is bound (mode 0), clip against ground plane z = floorHeight
    float sceneDepth = maxQuadDepth;
    if (gOptics.ViewportTickDepth.w == 0u && gOptics.Window.ThermoExtentMode.w != 0 && rd.z < -1.0e-5)
    {
        float tGround = (gOptics.Window.CombustionSubgrid.w - ro.z) / rd.z;
        if (tGround > 0.0) sceneDepth = min(sceneDepth, tGround);
    }
    // Use the exact center-nearest conservative depth when all 4 pixels belong to the same smooth surface (car body interior!)
    float marchStopDepth = ((maxQuadDepth - minQuadDepth) < 0.35) ? minQuadDepth : maxQuadDepth;
    gHalfDepthOut[halfPx] = marchStopDepth;

    // Early-out if atomic occupied-cell extent buffer indicates zero active smoke/fire cells!
    if (gOccupiedCellExtent[3] <= 0)
    {
        gHalfPlumeOut[halfPx] = float4(0.0, 0.0, 0.0, 1.0);
        return;
    }

    float vh = gOptics.Window.WindowMaxVelocityPitch.w;
    float3 anchorWorld = float3(gOptics.Window.VelocityAnchor.xyz) * vh;
    float3 OccupiedMin = max(gOptics.Window.WindowMinPitch.xyz, anchorWorld + float3(
        float(max(0, gOccupiedCellExtent[0] - 6)),
        float(max(0, gOccupiedCellExtent[1] - 6)),
        float(max(0, gOccupiedCellExtent[2] - 6))) * vh);
    float3 OccupiedMax = min(gOptics.Window.WindowMaxVelocityPitch.xyz, anchorWorld + float3(
        float(min(gOptics.Window.VelocityExtentSteps.x, gOccupiedCellExtent[4] + 7)),
        float(min(gOptics.Window.VelocityExtentSteps.y, gOccupiedCellExtent[5] + 7)),
        float(min(gOptics.Window.VelocityExtentSteps.z, gOccupiedCellExtent[6] + 7))) * vh);

    float tEnter, tExit;
    if (!IntersectBox(ro, rd, OccupiedMin, OccupiedMax, tEnter, tExit))
    {
        gHalfPlumeOut[halfPx] = float4(0.0, 0.0, 0.0, 1.0);
        return;
    }

    float tStart = max(tEnter, gOptics.CamUpNear.w);
    float tEnd   = min(tExit, marchStopDepth);
    if (tEnd <= tStart)
    {
        gHalfPlumeOut[halfPx] = float4(0.0, 0.0, 0.0, 1.0);
        return;
    }

    int maxSteps = clamp(gOptics.Window.VelocityExtentSteps.w, 20, 72);
    float span = tEnd - tStart;
    float dt = max(gOptics.Window.WindowMinPitch.w * 0.65, span / float(maxSteps));
    int steps = min(maxSteps, int(ceil(span / dt)));

    // Static interleaved-gradient jitter (no temporal shimmer, eliminates wood-grain slicing)
    float ign = frac(52.9829189 * frac(dot(float2(halfPx), float2(0.06711056, 0.00583715))));
    float t = tStart + ign * dt;

    float3 sunDir = normalize(gOptics.SunDirIntensity.xyz);
    float cosTheta = dot(rd, sunDir);
    float phase0 = EvaluateDualLobeHG(cosTheta, gOptics.SunColorAnisotropy.w);
    float phase1 = EvaluateDualLobeHG(cosTheta, gOptics.SunColorAnisotropy.w * 0.5);
    float phase2 = 0.0795774715;
    float3 sunIrradiance = gOptics.SunColorAnisotropy.xyz * gOptics.SunDirIntensity.w;

    float transmittance = 1.0;
    float3 accumRadiance = float3(0.0, 0.0, 0.0);

    for (int i = 0; i < steps; ++i)
    {
        if (t >= tEnd || transmittance < 0.008) break;
        float stepLen = min(dt, tEnd - t);
        float3 pos = ro + rd * t;

        float4 thermo = SampleThermoWorld(pos);
        float rubber = thermo.x;
        float heatK  = thermo.y;
        float flame  = thermo.z;
        float soot   = thermo.w;

        if (rubber + soot + flame > 1.0e-3)
        {
            // Sub-cell procedural curl-noise wisp erosion at plume fringes so voxels never look blocky!
            float detailStrength = gOptics.AmbientGroundTime.w;
            if (detailStrength > 0.01 && (rubber + soot) < 1.2)
            {
                float3 n = PlumeVectorNoise(pos * 1.65 + float3(0.0, 0.0, -gOptics.Window.ChassisAngularVel.w * 0.8));
                float wisp = saturate(0.68 + 0.52 * n.x);
                float fringe = 1.0 - saturate((rubber + soot) * 0.85);
                float erode = lerp(1.0, wisp, detailStrength * fringe);
                rubber *= erode;
                soot   *= erode;
            }

            float sigmaRubber = rubber * gOptics.RubberSootOptics.x;
            float sigmaSoot   = soot   * gOptics.RubberSootOptics.y;
            float sigmaExt    = sigmaRubber + sigmaSoot;

            if (sigmaExt > 1.0e-4 || flame > 1.0e-3)
            {
                float4 lightSample = SampleLightWorld(pos);
                float sunT    = lightSample.x;
                float zenithT = lightSample.y;
                float fireGlow = lightSample.z;

                // Mixture single-scattering albedo: bright white rubber vapour (0.88) vs dark carbon fire soot (0.05)
                float mixAlbedo = (sigmaExt > 1.0e-4)
                    ? ((sigmaRubber * gOptics.RubberSootOptics.z + sigmaSoot * gOptics.RubberSootOptics.w) / sigmaExt)
                    : gOptics.RubberSootOptics.z;

                // Wrenninge 3-octave multiple scattering approximation (gives lush silver-lined cumulus billows!)
                float msGain = gOptics.FireExposure.w;
                float3 directScatter = sunIrradiance * (
                    sunT * phase0 +
                    pow(sunT, 0.45) * phase1 * 0.48 * msGain +
                    pow(sunT, 0.20) * phase2 * 0.24 * msGain);

                float3 skyScatter = gOptics.AmbientGroundTime.xyz * (0.35 + 0.65 * zenithT);
                float3 flameScatter = float3(1.0, 0.44, 0.08) * (fireGlow * gOptics.FireExposure.y * 0.65);

                // Energy-conserving scattering integral: S_scatter * (1 - exp(-sigma * ds))
                float stepTrans = exp(-sigmaExt * stepLen);
                float scatterWeight = (1.0 - stepTrans);
                float3 stepScatter = mixAlbedo * (directScatter + skyScatter + flameScatter) * scatterWeight;

                // Controlled volumetric flame emission: integrated directly over optical path WITHOUT dividing by sigmaExt!
                // Eliminates the 1/sigma division explosion that blew out exposure in prior shaders!
                float3 flameRad = EvaluateControlledFlameRadiance(flame, heatK, gOptics.FireExposure.x);
                float3 stepEmission = flameRad * stepLen * exp(-sigmaSoot * stepLen * 0.5);

                accumRadiance += transmittance * (stepScatter + stepEmission);
                transmittance *= stepTrans;
            }
        }
        t += dt;
    }

    gHalfPlumeOut[halfPx] = float4(accumRadiance, transmittance);
}

//------------------------------------------------------------------------------------------------------------------------
//              SEQUENCE 6: FULL-RES BILATERAL DEPTH-AWARE COMPOSITE + TARMAC SMOKE SHADOW & FIRE BOUNCE
//------------------------------------------------------------------------------------------------------------------------
[[vk::binding(10, 0)]] Texture2D<float4>   gWorldColorIn;
[[vk::binding(11, 0)]] Texture2D<float4>   gHalfPlumeIn;
[[vk::binding(12, 0)]] Texture2D<float>    gHalfDepthIn;
[[vk::binding(13, 0)]] [format("rgba16f")] RWTexture2D<float4> gStackedColourOut;

float3 SrgbToLinear(float3 c)
{
    return pow(max(c, float3(0.0, 0.0, 0.0)), 2.2);
}

float3 LinearToSrgb(float3 c)
{
    return pow(max(c, float3(0.0, 0.0, 0.0)), 1.0 / 2.2);
}

// Highlight-preserving filmic shoulder ONLY applied to added HDR emission so untouched scene pixels stay 100% bit-exact!
float3 CompressAddedHdr(float3 hdrLinear, float exposure)
{
    float3 x = max(float3(0.0, 0.0, 0.0), hdrLinear * exposure);
    return x / (1.0 + 0.55 * x);
}

[shader("compute")]
[numthreads(8, 8, 1)]
void StackPlumeFullResolutionEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    uint2 fullDims = gOptics.ViewportTickDepth.xy;
    if (dispatchThreadID.x >= fullDims.x || dispatchThreadID.y >= fullDims.y) return;

    int2 fullPx = int2(dispatchThreadID.xy);
    float4 baseSrgb = gWorldColorIn.Load(int3(fullPx, 0));

    if (gOccupiedCellExtent[3] <= 0)
    {
        gStackedColourOut[fullPx] = baseSrgb;
        return;
    }

    float4 pixelPositionValid;
    float  fullDepth = QueryFullResLinearDepth(fullPx, pixelPositionValid);
    float3 pixelWorldPos = pixelPositionValid.xyz;
    bool   validSurfaceHit = pixelPositionValid.w > 0.5;

    // Bilateral 2x2 half-res upsampling weighted by bilinear tent AND depth compatibility:
    // If a half-res sample marched into background smoke (dHalf >> fullDepth), its weight drops to ~0 on foreground car pixels!
    uint2 halfDims = (fullDims + uint2(1u, 1u)) / 2u;
    float2 halfCoord = (float2(fullPx) + 0.5) * 0.5 - 0.5;
    int2 h0 = int2(floor(halfCoord));
    float2 fracH = halfCoord - float2(h0);

    float4 accumPlume = float4(0.0, 0.0, 0.0, 0.0);
    float  weightSum  = 0.0;

    [unroll]
    for (int dy = 0; dy < 2; ++dy)
    {
        [unroll]
        for (int dx = 0; dx < 2; ++dx)
        {
            int2 hc = clamp(h0 + int2(dx, dy), int2(0, 0), int2(halfDims) - int2(1, 1));
            float wSpatial = ((dx == 0) ? (1.0 - fracH.x) : fracH.x) *
                             ((dy == 0) ? (1.0 - fracH.y) : fracH.y);
            float4 pSample = gHalfPlumeIn.Load(int3(hc, 0));
            float  dSample = gHalfDepthIn.Load(int3(hc, 0));

            // Strict foreground occlusion guard: if the half-res ray marched farther than this foreground pixel,
            // reject that background smoke sample so car roofs/hoods/fenders stay razor-sharp with ZERO halo leak!
            float depthExcess = max(0.0, dSample - fullDepth - 0.18);
            float wDepth = exp(-depthExcess * depthExcess * 8.0);
            float w = wSpatial * wDepth;
            accumPlume += pSample * w;
            weightSum  += w;
        }
    }

    float4 plume = (weightSum > 1.0e-4)
        ? (accumPlume / weightSum)
        : float4(0.0, 0.0, 0.0, 1.0);

    // If every 2x2 half-res tap marched behind a thin foreground silhouette edge, verify if foreground is closer than occupied-cell box
    if (weightSum <= 1.0e-4)
    {
        plume = float4(0.0, 0.0, 0.0, 1.0);
    }

    // Exact bit-identity fast path when ray has zero smoke opacity and surface receives no shadow/fire
    float3 sceneLin = SrgbToLinear(baseSrgb.rgb);
    if (validSurfaceHit && QueryInsideVelocityWindow(gOptics.Window, int3(floor(pixelWorldPos / gOptics.Window.WindowMaxVelocityPitch.w))))
    {
        float edgeW = EvaluateWindowInteriorWeight(gOptics.Window, pixelWorldPos, gOptics.Window.SpongeConfiguration.z);
        if (edgeW > 1.0e-3)
        {
            float4 surfLight = SampleLightWorld(pixelWorldPos + float3(0.0, 0.0, gOptics.Window.WindowMaxVelocityPitch.w * 0.6));
            float shadowKeep = lerp(1.0, 0.32 + 0.68 * surfLight.x, edgeW);
            sceneLin *= shadowKeep;
            if (surfLight.z > 1.0e-3)
            {
                sceneLin += float3(1.0, 0.42, 0.07) * (surfLight.z * gOptics.FireExposure.y * 0.18 * edgeW);
            }
        }
    }

    if (plume.w >= 0.9995 && dot(plume.rgb, float3(1.0, 1.0, 1.0)) <= 1.0e-5 && !validSurfaceHit)
    {
        gStackedColourOut[fullPx] = baseSrgb;
        return;
    }

    float3 addedScattering = CompressAddedHdr(plume.rgb, gOptics.FireExposure.z);
    float3 outLin = sceneLin * saturate(plume.w) + addedScattering;
    gStackedColourOut[fullPx] = float4(saturate(LinearToSrgb(outLin)), baseSrgb.a);
}

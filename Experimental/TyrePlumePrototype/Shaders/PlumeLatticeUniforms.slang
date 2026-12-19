/*============================================================================================================================================
                                                          PLUMERECORDS.SLANG
============================================================================================================================================*/
// 🧩 Dual-rate 3D XYZ toroidal fluid window records, deterministic 3D curl potential, OBB chassis solid query & blackbody ramp.

#pragma once

struct PlumeWindowUniforms
{
    int4   ThermoExtentMode;      // xyz = fine thermo dimensions (e.g. 128, 128, 48), w = floorEnabled (1 = ground floor active)
    int4   VelocityExtentSteps;   // xyz = coarse velocity/light dimensions (64, 64, 24), w = raymarchSteps (48)
    int4   ThermoAnchor;          // xyz = world-lattice integer cell origin of fine thermo window, w = jacobiSweepIndex
    int4   VelocityAnchor;        // xyz = world-lattice integer cell origin of coarse velocity window, w = sourceCount
    float4 WindowMinPitch;        // xyz = world Z-up minimum corner [m], w = fine cell pitch h [m]
    float4 WindowMaxVelocityPitch;     // xyz = world Z-up maximum corner [m], w = coarse velocity pitch 2h [m]
    float4 StepPhysics;           // x = dt [s], y = buoyancy [m/s^2], z = smokeWeight [m/s^2], w = vorticityConfinement
    float4 DissipationCooling;    // x = rubberDissipation, y = sootDissipation, z = velocityDissipation, w = coolingRate [1/s]
    float4 CombustionSubgrid;     // x = flameDecayRate [1/s], y = flameHeatRelease [K/s], z = subgridTurbulence, w = floorHeightZ [m]
    float4 SpongeConfiguration;          // x = spongeWidthMeters [m], y = spongeDecayRate [1/s], z = renderEdgeFadeMeters [m], w = maxAgeFade
    float4 ChassisCentreWake;     // xyz = chassis OBB centre Z-up [m], w = wakeCoupling [1/s]
    float4 ChassisAxisX;          // xyz = OBB unit X axis, w = halfExtentX [m]
    float4 ChassisAxisY;          // xyz = OBB unit Y axis, w = halfExtentY [m]
    float4 ChassisAxisZ;          // xyz = OBB unit Z axis, w = halfExtentZ [m]
    float4 ChassisLinearVel;      // xyz = chassis linear velocity Z-up [m/s], w = colliderEnabled (1.0 or 0.0)
    float4 ChassisAngularVel;     // xyz = chassis angular velocity Z-up [rad/s], w = simTimeSeconds [s]
};

struct PlumeSourceEntry
{
    float4 PositionRadius;        // xyz = world Z-up centre [m], w = radius [m]
    float4 VelocityRubberRate;    // xyz = injection velocity Z-up [m/s], w = rubberSmokeRate [1/s]
    float4 HeatFlameSootCategory;     // x = targetHeatAboveAmbient [K], y = flameRate [1/s], z = sootRate [1/s], w = shape (0=Gaussian, 1=Pair)
    float4 PairOffsetWheelSpin;   // xyz = pair offset Z-up [m], w = jitterStrength
};

struct PlumeOpticsUniforms
{
    PlumeWindowUniforms Window;
    float4 CamOriginFovTan;       // xyz = camera world Z-up [m], w = tan(fovY * 0.5)
    float4 CamRightAspect;        // xyz = camera right Z-up, w = aspect (W / H)
    float4 CamUpNear;             // xyz = camera up Z-up, w = nearClip [m]
    float4 CamForwardFar;         // xyz = camera forward Z-up, w = farClip [m]
    uint4  ViewportTickDepth;    // xy = full viewport (W, H), z = frameIndex, w = depthMode (0=groundOnly, 1=GBufImage, 2=GBufBuffers)
    float4 SunDirIntensity;       // xyz = unit sun direction Z-up, w = sunIntensity
    float4 SunColorAnisotropy;    // xyz = sun linear RGB, w = forward HG g
    float4 RubberSootOptics;      // x = rubberExtinction, y = sootExtinction, z = rubberAlbedo (0.88), w = sootAlbedo (0.05)
    float4 AmbientGroundTime;     // xyz = sky ambient linear RGB, w = detailStrength
    float4 FireExposure;          // x = fireRadianceScale, y = fireBounceStrength, z = exposure, w = multiScatterGain
};

int WrapToroidalCoord(int worldCell, int span)
{
    int m = worldCell % span;
    return (m < 0) ? (m + span) : m;
}

int3 WrapToroidalCell3D(int3 worldCell, int3 extent)
{
    return int3(
        WrapToroidalCoord(worldCell.x, extent.x),
        WrapToroidalCoord(worldCell.y, extent.y),
        WrapToroidalCoord(worldCell.z, extent.z));
}

int3 WorldCellFromFineSlot(PlumeWindowUniforms WindowUniforms, int3 slot)
{
    int3 extent = WindowUniforms.ThermoExtentMode.xyz;
    int3 anchor = WindowUniforms.ThermoAnchor.xyz;
    int3 anchorSlot = WrapToroidalCell3D(anchor, extent);
    int3 offset = slot - anchorSlot;
    if (offset.x < 0) offset.x += extent.x;
    if (offset.y < 0) offset.y += extent.y;
    if (offset.z < 0) offset.z += extent.z;
    return anchor + offset;
}

int3 WorldCellFromVelocitySlot(PlumeWindowUniforms WindowUniforms, int3 slot)
{
    int3 extent = WindowUniforms.VelocityExtentSteps.xyz;
    int3 anchor = WindowUniforms.VelocityAnchor.xyz;
    int3 anchorSlot = WrapToroidalCell3D(anchor, extent);
    int3 offset = slot - anchorSlot;
    if (offset.x < 0) offset.x += extent.x;
    if (offset.y < 0) offset.y += extent.y;
    if (offset.z < 0) offset.z += extent.z;
    return anchor + offset;
}

float3 WorldPosFromFineCell(PlumeWindowUniforms WindowUniforms, float3 worldCellF)
{
    return worldCellF * WindowUniforms.WindowMinPitch.w;
}

float3 WorldPosFromVelocityCell(PlumeWindowUniforms WindowUniforms, float3 worldCellF)
{
    return worldCellF * WindowUniforms.WindowMaxVelocityPitch.w;
}

bool QueryInsideFineWindow(PlumeWindowUniforms WindowUniforms, int3 worldCell)
{
    int3 rel = worldCell - WindowUniforms.ThermoAnchor.xyz;
    return all(rel >= int3(0, 0, 0)) && all(rel < WindowUniforms.ThermoExtentMode.xyz);
}

bool QueryInsideVelocityWindow(PlumeWindowUniforms WindowUniforms, int3 worldCell)
{
    int3 rel = worldCell - WindowUniforms.VelocityAnchor.xyz;
    return all(rel >= int3(0, 0, 0)) && all(rel < WindowUniforms.VelocityExtentSteps.xyz);
}

float EvaluateWindowInteriorWeight(PlumeWindowUniforms WindowUniforms, float3 worldPos, float fadeWidthMeters)
{
    float width = max(fadeWidthMeters, WindowUniforms.WindowMinPitch.w * 2.0);
    float3 distLo = worldPos - WindowUniforms.WindowMinPitch.xyz;
    float3 distHi = WindowUniforms.WindowMaxVelocityPitch.xyz - worldPos;

    float wx = smoothstep(0.0, width, min(distLo.x, distHi.x));
    float wy = smoothstep(0.0, width, min(distLo.y, distHi.y));
    // Do not fade against the bottom face when resting on the physical ground plane; always fade the top and airborne bottom!
    bool nearGroundBottom = (WindowUniforms.ThermoExtentMode.w != 0) &&
                            (abs(WindowUniforms.WindowMinPitch.z - WindowUniforms.CombustionSubgrid.w) < width * 0.75);
    float wzLo = nearGroundBottom ? 1.0 : smoothstep(0.0, width, distLo.z);
    float wzHi = smoothstep(0.0, width, distHi.z);
    return saturate(wx * wy * wzLo * wzHi);
}

bool QueryChassisSolidVelocity(PlumeWindowUniforms WindowUniforms, float3 worldPos, out float3 outBodyVel)
{
    outBodyVel = float3(0.0, 0.0, 0.0);
    if (WindowUniforms.ChassisLinearVel.w < 0.5)
    {
        return false;
    }
    float3 rel = worldPos - WindowUniforms.ChassisCentreWake.xyz;
    float lx = dot(rel, WindowUniforms.ChassisAxisX.xyz);
    float ly = dot(rel, WindowUniforms.ChassisAxisY.xyz);
    float lz = dot(rel, WindowUniforms.ChassisAxisZ.xyz);
    outBodyVel = WindowUniforms.ChassisLinearVel.xyz + cross(WindowUniforms.ChassisAngularVel.xyz, rel);
    return (abs(lx) <= WindowUniforms.ChassisAxisX.w) &&
           (abs(ly) <= WindowUniforms.ChassisAxisY.w) &&
           (abs(lz) <= WindowUniforms.ChassisAxisZ.w);
}

float EvaluateChassisWakeInfluence(PlumeWindowUniforms WindowUniforms, float3 worldPos, out float3 outWakeVel)
{
    outWakeVel = float3(0.0, 0.0, 0.0);
    if (WindowUniforms.ChassisLinearVel.w < 0.5) return 0.0;
    float3 rel = worldPos - WindowUniforms.ChassisCentreWake.xyz;
    float3 q = float3(
        max(0.0, abs(dot(rel, WindowUniforms.ChassisAxisX.xyz)) - WindowUniforms.ChassisAxisX.w),
        max(0.0, abs(dot(rel, WindowUniforms.ChassisAxisY.xyz)) - WindowUniforms.ChassisAxisY.w),
        max(0.0, abs(dot(rel, WindowUniforms.ChassisAxisZ.xyz)) - WindowUniforms.ChassisAxisZ.w));
    float distOutside = length(q);
    outWakeVel = WindowUniforms.ChassisLinearVel.xyz + cross(WindowUniforms.ChassisAngularVel.xyz, rel);
    // Smooth boundary layer envelope extending ~0.85 m around bodywork & undertray
    return exp(-distOutside * distOutside / (0.68 * 0.68));
}

uint PlumeHash3D(int3 p)
{
    uint3 u = uint3(p) * uint3(73856093u, 19349663u, 83492791u);
    uint h = u.x ^ u.y ^ u.z;
    h ^= h >> 16u;
    h *= 0x7feb352du;
    h ^= h >> 15u;
    h *= 0x846ca68bu;
    h ^= h >> 16u;
    return h;
}

float3 PlumeRandomUnit3(int3 cell)
{
    uint h0 = PlumeHash3D(cell);
    uint h1 = PlumeHash3D(cell + int3(17, 59, 113));
    uint h2 = PlumeHash3D(cell + int3(131, 7, 29));
    return float3(
        float(h0 & 0xffffu) / 32767.5 - 1.0,
        float(h1 & 0xffffu) / 32767.5 - 1.0,
        float(h2 & 0xffffu) / 32767.5 - 1.0);
}

float3 PlumeVectorNoise(float3 p)
{
    int3 i = int3(floor(p));
    float3 f = frac(p);
    float3 u = f * f * (3.0 - 2.0 * f);

    float3 c000 = PlumeRandomUnit3(i + int3(0, 0, 0));
    float3 c100 = PlumeRandomUnit3(i + int3(1, 0, 0));
    float3 c010 = PlumeRandomUnit3(i + int3(0, 1, 0));
    float3 c110 = PlumeRandomUnit3(i + int3(1, 1, 0));
    float3 c001 = PlumeRandomUnit3(i + int3(0, 0, 1));
    float3 c101 = PlumeRandomUnit3(i + int3(1, 0, 1));
    float3 c011 = PlumeRandomUnit3(i + int3(0, 1, 1));
    float3 c111 = PlumeRandomUnit3(i + int3(1, 1, 1));

    float3 x00 = lerp(c000, c100, u.x);
    float3 x10 = lerp(c010, c110, u.x);
    float3 x01 = lerp(c001, c101, u.x);
    float3 x11 = lerp(c011, c111, u.x);
    return lerp(lerp(x00, x10, u.y), lerp(x01, x11, u.y), u.z);
}

float3 PlumePotentialField(float3 x, float simTime)
{
    return PlumeVectorNoise(x * 0.85 + float3(0.0, 0.0, -simTime * 0.65)) * 0.70 +
           PlumeVectorNoise(x * 1.95 + float3(simTime * 0.42, -simTime * 0.31, -simTime * 1.15)) * 0.30;
}

float3 EvaluateSubgridCurlTurbulence(float3 worldPos, float simTime)
{
    const float eps = 0.14;
    float3 pxp = PlumePotentialField(worldPos + float3(eps, 0.0, 0.0), simTime);
    float3 pxm = PlumePotentialField(worldPos - float3(eps, 0.0, 0.0), simTime);
    float3 pyp = PlumePotentialField(worldPos + float3(0.0, eps, 0.0), simTime);
    float3 pym = PlumePotentialField(worldPos - float3(0.0, eps, 0.0), simTime);
    float3 pzp = PlumePotentialField(worldPos + float3(0.0, 0.0, eps), simTime);
    float3 pzm = PlumePotentialField(worldPos - float3(0.0, 0.0, eps), simTime);
    float inv2e = 0.5 / eps;
    return float3(
        (pyp.z - pym.z) - (pzp.y - pzm.y),
        (pzp.x - pzm.x) - (pxp.z - pxm.z),
        (pxp.y - pxm.y) - (pyp.x - pym.x)) * inv2e;
}

// Controlled blackbody flame chromaticity (1100 K deep ember -> 2050 K warm orange-amber hydrocarbon rubber flame)
float3 EvaluateControlledFlameRadiance(float flame, float heatAboveAmbientK, float radianceScale)
{
    float f = saturate(flame);
    if (f <= 1.0e-4) return float3(0.0, 0.0, 0.0);
    float tempK = clamp(1050.0 + f * 780.0 + min(heatAboveAmbientK, 600.0) * 0.35, 1050.0, 2100.0);
    float tNorm = saturate((tempK - 1050.0) / 1050.0);
    float3 deepEmber  = float3(0.88, 0.14, 0.015);
    float3 orangeCore = float3(1.00, 0.46, 0.075);
    float3 warmTip    = float3(1.00, 0.80, 0.36);
    float3 chroma = (tNorm < 0.62)
        ? lerp(deepEmber, orangeCore, tNorm / 0.62)
        : lerp(orangeCore, warmTip, (tNorm - 0.62) / 0.38);
    // Bounded radiometric intensity so thin fringes never divide-by-zero or blow out exposure!
    float intensity = radianceScale * f * (0.45 + 1.55 * tNorm * tNorm);
    return chroma * intensity;
}

float EvaluateGaussianSourceWeight(PlumeSourceEntry SourceEntry, float3 WorldPosition, float SimulationTime)
{
    float Radius = max(SourceEntry.PositionRadius.w, 0.08);
    float InverseRadiusSquared = 1.0 / (Radius * Radius);
    int ShapeCategory = int(SourceEntry.HeatFlameSootCategory.w + 0.5);
    float Weight = 0.0;
    if (ShapeCategory == 1)
    {
        float3 OffsetA = WorldPosition - (SourceEntry.PositionRadius.xyz + SourceEntry.PairOffsetWheelSpin.xyz);
        float3 OffsetB = WorldPosition - (SourceEntry.PositionRadius.xyz - SourceEntry.PairOffsetWheelSpin.xyz);
        Weight = 0.60 * exp(-1.75 * dot(OffsetA, OffsetA) * InverseRadiusSquared) +
                 0.40 * exp(-1.75 * dot(OffsetB, OffsetB) * InverseRadiusSquared);
    }
    else
    {
        float3 Offset = WorldPosition - SourceEntry.PositionRadius.xyz;
        Weight = exp(-1.75 * dot(Offset, Offset) * InverseRadiusSquared);
    }
    if (Weight < 1.0e-4) return 0.0;

    float Jitter = saturate(SourceEntry.PairOffsetWheelSpin.w);
    if (Jitter > 0.01)
    {
        float3 NoiseSample = PlumeVectorNoise(WorldPosition * (2.1 / Radius) + float3(0.0, 0.0, -SimulationTime * 2.2));
        float Modulation = saturate(0.75 + 0.55 * NoiseSample.x);
        Weight *= lerp(1.0, Modulation, Jitter);
    }
    return Weight;
}

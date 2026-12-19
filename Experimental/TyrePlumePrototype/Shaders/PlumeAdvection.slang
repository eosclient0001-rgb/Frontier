/*============================================================================================================================================
                                                        PLUMEADVECTION.SLANG
============================================================================================================================================*/
// 🧩 Dual-rate 3D XYZ toroidal window retirement (dead-smoke eviction on exposed faces), RK2 advection, Gaussian source
//    injection, 2-particulate rubber/soot thermodynamics, saturated thermal buoyancy, sub-grid curl turbulence & OBB wake.

#include "PlumeLatticeUniforms.slang"

struct PlumeAdvectUniformBlock
{
    PlumeWindowUniforms Window;
    int4                RetireMinFine;    // xyz = prev fine anchor (retire cells outside [prevAnchor, prevAnchor+extent))
    int4                RetireMinCoarse;  // xyz = prev coarse anchor
    int4                WindowInitialized;// x = 1 if history exists, 0 on first/reset step
};

[[vk::binding(0, 0)]] ConstantBuffer<PlumeAdvectUniformBlock> gAdvect;
[[vk::binding(1, 0)]] StructuredBuffer<PlumeSourceEntry>     gSources;
[[vk::binding(2, 0)]] Texture3D<float4>                       gThermoPrev;
[[vk::binding(3, 0)]] Texture3D<float4>                       gVelocityPrev;
[[vk::binding(4, 0)]] Texture3D<float4>                       gPressurePrev;
[[vk::binding(5, 0)]] [format("rgba16f")] RWTexture3D<float4>                     gOutPrimary;   // ThermoNext or VelocityNext
[[vk::binding(6, 0)]] [format("rgba16f")] RWTexture3D<float4>                     gOutSecondary; // PressureRetireOut (in coarse sequence)

bool QueryInsidePreviousFineWindow(int3 worldCell)
{
    if (gAdvect.WindowInitialized.x == 0) return false;
    int3 rel = worldCell - gAdvect.RetireMinFine.xyz;
    return all(rel >= int3(0, 0, 0)) && all(rel < gAdvect.Window.ThermoExtentMode.xyz);
}

bool QueryInsidePreviousCoarseWindow(int3 worldCell)
{
    if (gAdvect.WindowInitialized.x == 0) return false;
    int3 rel = worldCell - gAdvect.RetireMinCoarse.xyz;
    return all(rel >= int3(0, 0, 0)) && all(rel < gAdvect.Window.VelocityExtentSteps.xyz);
}

float4 FetchPrevFineWorld(int3 worldCell)
{
    if (!QueryInsidePreviousFineWindow(worldCell)) return float4(0.0, 0.0, 0.0, 0.0);
    int3 slot = WrapToroidalCell3D(worldCell, gAdvect.Window.ThermoExtentMode.xyz);
    return gThermoPrev.Load(int4(slot, 0));
}

float4 FetchPrevCoarseWorld(int3 worldCell)
{
    if (!QueryInsidePreviousCoarseWindow(worldCell)) return float4(0.0, 0.0, 0.0, 0.0);
    int3 slot = WrapToroidalCell3D(worldCell, gAdvect.Window.VelocityExtentSteps.xyz);
    return gVelocityPrev.Load(int4(slot, 0));
}

float4 SampleTrilinearPrevFineWorld(float3 worldPos)
{
    float invH = 1.0 / max(gAdvect.Window.WindowMinPitch.w, 1.0e-5);
    float3 p = worldPos * invH - 0.5;
    int3 baseCell = int3(floor(p));
    float3 f = p - float3(baseCell);

    float4 c000 = FetchPrevFineWorld(baseCell + int3(0, 0, 0));
    float4 c100 = FetchPrevFineWorld(baseCell + int3(1, 0, 0));
    float4 c010 = FetchPrevFineWorld(baseCell + int3(0, 1, 0));
    float4 c110 = FetchPrevFineWorld(baseCell + int3(1, 1, 0));
    float4 c001 = FetchPrevFineWorld(baseCell + int3(0, 0, 1));
    float4 c101 = FetchPrevFineWorld(baseCell + int3(1, 0, 1));
    float4 c011 = FetchPrevFineWorld(baseCell + int3(0, 1, 1));
    float4 c111 = FetchPrevFineWorld(baseCell + int3(1, 1, 1));

    float4 x00 = lerp(c000, c100, f.x);
    float4 x10 = lerp(c010, c110, f.x);
    float4 x01 = lerp(c001, c101, f.x);
    float4 x11 = lerp(c011, c111, f.x);
    return lerp(lerp(x00, x10, f.y), lerp(x01, x11, f.y), f.z);
}

float3 SampleTrilinearPrevVelocityWorld(float3 worldPos)
{
    float invVH = 1.0 / max(gAdvect.Window.WindowMaxVelocityPitch.w, 1.0e-5);
    float3 p = worldPos * invVH - 0.5;
    int3 baseCell = int3(floor(p));
    float3 f = p - float3(baseCell);

    float3 c000 = FetchPrevCoarseWorld(baseCell + int3(0, 0, 0)).xyz;
    float3 c100 = FetchPrevCoarseWorld(baseCell + int3(1, 0, 0)).xyz;
    float3 c010 = FetchPrevCoarseWorld(baseCell + int3(0, 1, 0)).xyz;
    float3 c110 = FetchPrevCoarseWorld(baseCell + int3(1, 1, 0)).xyz;
    float3 c001 = FetchPrevCoarseWorld(baseCell + int3(0, 0, 1)).xyz;
    float3 c101 = FetchPrevCoarseWorld(baseCell + int3(1, 0, 1)).xyz;
    float3 c011 = FetchPrevCoarseWorld(baseCell + int3(0, 1, 1)).xyz;
    float3 c111 = FetchPrevCoarseWorld(baseCell + int3(1, 1, 1)).xyz;

    float3 x00 = lerp(c000, c100, f.x);
    float3 x10 = lerp(c010, c110, f.x);
    float3 x01 = lerp(c001, c101, f.x);
    float3 x11 = lerp(c011, c111, f.x);
    return lerp(lerp(x00, x10, f.y), lerp(x01, x11, f.y), f.z);
}



//------------------------------------------------------------------------------------------------------------------------
//                          SEQUENCE 1A: COARSE VELOCITY ADVECTION + BUOYANCY + WAKE + PRESSURE RETIRE
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(4, 4, 4)]
void AdvectVelocityEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    int3 slot = int3(dispatchThreadID);
    int3 extent = gAdvect.Window.VelocityExtentSteps.xyz;
    if (any(slot >= extent)) return;

    int3 worldCell = WorldCellFromVelocitySlot(gAdvect.Window, slot);
    float3 worldPos = WorldPosFromVelocityCell(gAdvect.Window, float3(worldCell) + 0.5);
    float dt = gAdvect.Window.StepPhysics.x;
    float simTime = gAdvect.Window.ChassisAngularVel.w;

    // Retire pressure on freshly exposed toroidal wrap slots so stale pressure never bleeds into newly entered space!
    float4 retiredPressure = QueryInsidePreviousCoarseWindow(worldCell)
        ? gPressurePrev.Load(int4(slot, 0))
        : float4(0.0, 0.0, 0.0, 0.0);
    gOutSecondary[slot] = retiredPressure;

    // Solid floor or moving chassis OBB
    float3 bodyVel = float3(0.0, 0.0, 0.0);
    bool floorSolid = (gAdvect.Window.ThermoExtentMode.w != 0) && (worldPos.z < gAdvect.Window.CombustionSubgrid.w);
    if (floorSolid)
    {
        gOutPrimary[slot] = float4(0.0, 0.0, 0.0, 1.0);
        return;
    }
    if (QueryChassisSolidVelocity(gAdvect.Window, worldPos, bodyVel))
    {
        gOutPrimary[slot] = float4(0.0, 0.0, 0.0, 1.0);
        return;
    }

    // RK2 semi-Lagrangian velocity backtrace in continuous world coordinates
    float3 v0 = SampleTrilinearPrevVelocityWorld(worldPos);
    float3 midPos = worldPos - 0.5 * dt * v0;
    float3 vMid = SampleTrilinearPrevVelocityWorld(midPos);
    float3 vel = SampleTrilinearPrevVelocityWorld(worldPos - dt * vMid) * gAdvect.Window.DissipationCooling.z;

    // Sample fine thermodynamic field at coarse cell centre for buoyancy & smoke weight
    float4 thermo = SampleTrilinearPrevFineWorld(worldPos);
    float rubber = thermo.x;
    float heatK  = max(0.0, thermo.y);
    float flame  = thermo.z;
    float soot   = thermo.w;

    // Saturated Boussinesq thermal lift: prevents hot tyre fire from rocketing into the sky at 100+ m/s^2!
    float satHeat = heatK / (1.0 + 0.014 * heatK); // Asymptotes smoothly at ~71 K equivalent lift
    float liftZ = gAdvect.Window.StepPhysics.y * (0.060 * satHeat + 0.85 * flame)
                - gAdvect.Window.StepPhysics.z * (rubber + 1.35 * soot);
    vel.z += liftZ * dt;

    // Sub-grid divergence-free 2-octave curl turbulence (activated where smoke/heat is present so quiet air stays 0)
    float activity = saturate((rubber + soot) * 1.8 + flame * 2.0 + heatK * 0.01);
    if (activity > 1.0e-3)
    {
        float3 turb = EvaluateSubgridCurlTurbulence(worldPos, simTime);
        vel += turb * (gAdvect.Window.CombustionSubgrid.z * activity * dt);
    }

    // Moving vehicle aerodynamic wake & underbody boundary-layer entrainment
    float3 wakeVel = float3(0.0, 0.0, 0.0);
    float wakeWeight = EvaluateChassisWakeInfluence(gAdvect.Window, worldPos, wakeVel);
    if (wakeWeight > 1.0e-3)
    {
        float wakeAlpha = saturate(wakeWeight * gAdvect.Window.ChassisCentreWake.w * dt);
        vel = lerp(vel, wakeVel * 0.62, wakeAlpha);
    }

    // Direct tyre tangential kick-up & wheel-arch plume velocity injection
    int sourceCount = gAdvect.Window.VelocityAnchor.w;
    for (int i = 0; i < sourceCount; ++i)
    {
        PlumeSourceEntry src = gSources[i];
        float w = EvaluateGaussianSourceWeight(src, worldPos, simTime);
        if (w <= 1.0e-4) continue;
        float blend = saturate(w * min(1.0, dt * 11.0));
        vel = lerp(vel, src.VelocityRubberRate.xyz, blend);
    }

    // Smooth 3D boundary sponge damping so momentum decays gracefully before reaching toroidal wrap faces
    float keep = EvaluateWindowInteriorWeight(gAdvect.Window, worldPos, gAdvect.Window.SpongeConfiguration.x);
    float spongeDamp = exp(-gAdvect.Window.SpongeConfiguration.y * (1.0 - keep) * dt);
    vel *= spongeDamp;

    // Clamp extreme velocities for unconditional Courant stability
    float speed = length(vel);
    if (speed > 26.0)
    {
        vel *= (26.0 / speed);
    }

    gOutPrimary[slot] = float4(vel, 0.0);
}

//------------------------------------------------------------------------------------------------------------------------
//                       SEQUENCE 1B: FINE THERMODYNAMIC ADVECTION + INJECTION + COOLING + SPONGE FADE
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(8, 8, 4)]
void AdvectThermoEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    int3 slot = int3(dispatchThreadID);
    int3 extent = gAdvect.Window.ThermoExtentMode.xyz;
    if (any(slot >= extent)) return;

    int3 worldCell = WorldCellFromFineSlot(gAdvect.Window, slot);
    float3 worldPos = WorldPosFromFineCell(gAdvect.Window, float3(worldCell) + 0.5);
    float dt = gAdvect.Window.StepPhysics.x;
    float simTime = gAdvect.Window.ChassisAngularVel.w;

    float3 bodyVel = float3(0.0, 0.0, 0.0);
    bool floorSolid = (gAdvect.Window.ThermoExtentMode.w != 0) && (worldPos.z < gAdvect.Window.CombustionSubgrid.w);
    if (floorSolid || QueryChassisSolidVelocity(gAdvect.Window, worldPos, bodyVel))
    {
        gOutPrimary[slot] = float4(0.0, 0.0, 0.0, 0.0);
        return;
    }

    // Sub-grid buoyant slip + curl micro-advection on fine lattice (gives crisp billowing wisps at half velocity cost!)
    float3 vCoarse = SampleTrilinearPrevVelocityWorld(worldPos);
    float4 localPrev = FetchPrevFineWorld(worldCell);
    float subSlipZ = 0.55 * saturate(localPrev.z) + 0.011 * min(max(0.0, localPrev.y), 220.0);
    float3 microCurl = (localPrev.x + localPrev.w + localPrev.z > 0.005)
        ? EvaluateSubgridCurlTurbulence(worldPos * 1.45, simTime * 1.25) * (0.38 * gAdvect.Window.CombustionSubgrid.z)
        : float3(0.0, 0.0, 0.0);
    float3 vTotal = vCoarse + float3(0.0, 0.0, subSlipZ) + microCurl;

    // RK2 backtrace in continuous world space; samples outside previous window return 0 (automatic dead-cell retirement!)
    float3 midPos = worldPos - 0.5 * dt * vTotal;
    float3 vMid = SampleTrilinearPrevVelocityWorld(midPos) + float3(0.0, 0.0, subSlipZ * 0.7);
    float3 backPos = worldPos - dt * vMid;
    if (gAdvect.Window.ThermoExtentMode.w != 0)
    {
        backPos.z = max(backPos.z, gAdvect.Window.CombustionSubgrid.w + gAdvect.Window.WindowMinPitch.w * 0.5);
    }

    float4 ThermoSample = SampleTrilinearPrevFineWorld(backPos);
    float rubber = ThermoSample.x * gAdvect.Window.DissipationCooling.x;
    float heatK  = max(0.0, ThermoSample.y);
    float flame  = ThermoSample.z;
    float soot   = ThermoSample.w * gAdvect.Window.DissipationCooling.y;

    // Controlled combustion: ONLY authored flame fuel burns (hot non-ignited rubber smoke NEVER self-ignites into fire!)
    if (flame > 1.0e-4)
    {
        float consumed = flame * (1.0 - exp(-gAdvect.Window.CombustionSubgrid.x * dt));
        flame = max(0.0, flame - consumed);
        heatK += consumed * gAdvect.Window.CombustionSubgrid.y;
        soot  += consumed * 0.34; // Dark carbon soot trails above extinguished orange flame tips
    }

    // Newtonian + T^4 radiative cooling so flames & hot plumes cool rapidly once away from the tyre
    float normT = heatK * 0.0025;
    float coolRate = gAdvect.Window.DissipationCooling.w + 0.85 * normT * normT * normT;
    heatK *= exp(-coolRate * dt);

    // Gaussian radial source injection (no flat plateau clamping — natural dense core + feathery wisps!)
    int sourceCount = gAdvect.Window.VelocityAnchor.w;
    for (int i = 0; i < sourceCount; ++i)
    {
        PlumeSourceEntry src = gSources[i];
        float w = EvaluateGaussianSourceWeight(src, worldPos, simTime);
        if (w <= 1.0e-4) continue;

        rubber = min(rubber + w * src.VelocityRubberRate.w * dt, 3.6);
        heatK  = lerp(heatK, max(heatK, src.HeatFlameSootCategory.x), saturate(w * dt * 8.0));
        flame  = min(flame + w * src.HeatFlameSootCategory.y * dt, 1.35);
        soot   = min(soot + w * src.HeatFlameSootCategory.z * dt, 2.2);
    }

    // Smooth volumetric sponge near all 6 window faces so trailing plumes dissolve continuously instead of popping out
    float keep = EvaluateWindowInteriorWeight(gAdvect.Window, worldPos, gAdvect.Window.SpongeConfiguration.x);
    float edgeFade = exp(-gAdvect.Window.SpongeConfiguration.y * (1.0 - keep) * (1.0 - keep) * 2.6 * dt);
    rubber *= edgeFade;
    heatK  *= edgeFade;
    flame  *= edgeFade * edgeFade;
    soot   *= edgeFade;

    // Soft-knee fade to zero: density shrinks quadratically through the last visible range so the final
    // wisps dissolve continuously instead of popping out cell-by-cell at a hard threshold!
    rubber *= saturate(rubber / 0.0016);
    soot   *= saturate(soot   / 0.0016);
    flame  *= saturate(flame  / 0.0022);
    if (heatK < 0.02) heatK = 0.0;

    gOutPrimary[slot] = float4(rubber, heatK, flame, soot);
}

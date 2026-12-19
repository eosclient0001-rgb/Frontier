/*============================================================================================================================================
                                                        PLUMEPROJECTION.SLANG
============================================================================================================================================*/
// 🧩 Toroidal world-space Fedkiw vorticity confinement, divergence, warm-started Jacobi pressure & open-top/open-3D projection.

#include "PlumeLatticeUniforms.slang"

[[vk::binding(0, 0)]] ConstantBuffer<PlumeWindowUniforms> gWindow;
[[vk::binding(1, 0)]] Texture3D<float4>                   gInFieldA;  // Velocity or Pressure
[[vk::binding(2, 0)]] Texture3D<float4>                   gInFieldB;  // Curl, Thermo, or Divergence
[[vk::binding(3, 0)]] [format("rgba16f")] RWTexture3D<float4>                 gOutField;

float4 FetchCoarseWorld(Texture3D<float4> tex, int3 worldCell)
{
    if (!QueryInsideVelocityWindow(gWindow, worldCell))
    {
        return float4(0.0, 0.0, 0.0, 0.0);
    }
    int3 slot = WrapToroidalCell3D(worldCell, gWindow.VelocityExtentSteps.xyz);
    return tex.Load(int4(slot, 0));
}

bool QueryVelocityCellSolid(int3 worldCell)
{
    float3 worldPos = WorldPosFromVelocityCell(gWindow, float3(worldCell) + 0.5);
    if (gWindow.ThermoExtentMode.w != 0 && worldPos.z < gWindow.CombustionSubgrid.w) return true;
    float3 UnusedBodyVelocity;
    return QueryChassisSolidVelocity(gWindow, worldPos, UnusedBodyVelocity);
}

bool QueryOpenVelocityBoundary(int3 worldCell)
{
    if (QueryInsideVelocityWindow(gWindow, worldCell)) return false;
    float3 worldPos = WorldPosFromVelocityCell(gWindow, float3(worldCell) + 0.5);
    if (gWindow.ThermoExtentMode.w != 0 && worldPos.z < gWindow.CombustionSubgrid.w) return false;
    // All 5 non-ground faces (including +Z sky and -Z when airborne!) are open Dirichlet p = 0 outflow boundaries!
    return true;
}

float SampleVelocityComponentForDiv(int3 worldCell, int axis, float CentreReading)
{
    if (!QueryInsideVelocityWindow(gWindow, worldCell))
    {
        return QueryOpenVelocityBoundary(worldCell) ? CentreReading : 0.0;
    }
    if (QueryVelocityCellSolid(worldCell)) return 0.0;
    int3 slot = WrapToroidalCell3D(worldCell, gWindow.VelocityExtentSteps.xyz);
    float4 v = gInFieldA.Load(int4(slot, 0));
    return (axis == 0) ? v.x : ((axis == 1) ? v.y : v.z);
}

float SamplePressureNeighbour(int3 worldCell, float centrePressure)
{
    if (!QueryInsideVelocityWindow(gWindow, worldCell))
    {
        return QueryOpenVelocityBoundary(worldCell) ? 0.0 : centrePressure;
    }
    if (QueryVelocityCellSolid(worldCell)) return centrePressure;
    int3 slot = WrapToroidalCell3D(worldCell, gWindow.VelocityExtentSteps.xyz);
    return gInFieldA.Load(int4(slot, 0)).x;
}

//------------------------------------------------------------------------------------------------------------------------
//                                              SEQUENCE 2A: VELOCITY CURL
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(4, 4, 4)]
void ComputeCurlEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    int3 slot = int3(dispatchThreadID);
    int3 extent = gWindow.VelocityExtentSteps.xyz;
    if (any(slot >= extent)) return;

    int3 wc = WorldCellFromVelocitySlot(gWindow, slot);
    if (QueryVelocityCellSolid(wc))
    {
        gOutField[slot] = float4(0.0, 0.0, 0.0, 0.0);
        return;
    }

    float inv2H = 0.5 / max(gWindow.WindowMaxVelocityPitch.w, 1.0e-5);
    float3 xp = FetchCoarseWorld(gInFieldA, wc + int3(1, 0, 0)).xyz;
    float3 xm = FetchCoarseWorld(gInFieldA, wc - int3(1, 0, 0)).xyz;
    float3 yp = FetchCoarseWorld(gInFieldA, wc + int3(0, 1, 0)).xyz;
    float3 ym = FetchCoarseWorld(gInFieldA, wc - int3(0, 1, 0)).xyz;
    float3 zp = FetchCoarseWorld(gInFieldA, wc + int3(0, 0, 1)).xyz;
    float3 zm = FetchCoarseWorld(gInFieldA, wc - int3(0, 0, 1)).xyz;

    float3 curl = float3(
        (yp.z - ym.z) - (zp.y - zm.y),
        (zp.x - zm.x) - (xp.z - xm.z),
        (xp.y - ym.y * 0.0 - xm.y + 0.0)) * inv2H;
    curl.z = ((xp.y - xm.y) - (yp.x - ym.x)) * inv2H;
    gOutField[slot] = float4(curl, length(curl));
}

//------------------------------------------------------------------------------------------------------------------------
//                                      SEQUENCE 2B: FEDKIW VORTICITY CONFINEMENT
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(4, 4, 4)]
void ApplyVorticityEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    int3 slot = int3(dispatchThreadID);
    int3 extent = gWindow.VelocityExtentSteps.xyz;
    if (any(slot >= extent)) return;

    int3 wc = WorldCellFromVelocitySlot(gWindow, slot);
    float4 vel = gInFieldA.Load(int4(slot, 0));
    if (vel.w > 0.5 || QueryVelocityCellSolid(wc))
    {
        gOutField[slot] = float4(0.0, 0.0, 0.0, 1.0);
        return;
    }

    float h = max(gWindow.WindowMaxVelocityPitch.w, 1.0e-5);
    float inv2H = 0.5 / h;
    float4 c0 = gInFieldB.Load(int4(slot, 0));
    float mxp = FetchCoarseWorld(gInFieldB, wc + int3(1, 0, 0)).w;
    float mxm = FetchCoarseWorld(gInFieldB, wc - int3(1, 0, 0)).w;
    float myp = FetchCoarseWorld(gInFieldB, wc + int3(0, 1, 0)).w;
    float mym = FetchCoarseWorld(gInFieldB, wc - int3(0, 1, 0)).w;
    float mzp = FetchCoarseWorld(gInFieldB, wc + int3(0, 0, 1)).w;
    float mzm = FetchCoarseWorld(gInFieldB, wc - int3(0, 0, 1)).w;

    float3 eta = float3(mxp - mxm, myp - mym, mzp - mzm) * inv2H;
    float etaLen = length(eta);
    float3 N = (etaLen > 1.0e-5) ? (eta / etaLen) : float3(0.0, 0.0, 0.0);
    float3 force = (gWindow.StepPhysics.w * h) * cross(N, c0.xyz);
    // Saturate vorticity force so roll-ups stay billowing and never explode energy
    force = force / (1.0 + 0.08 * length(force));

    gOutField[slot] = float4(vel.xyz + force * gWindow.StepPhysics.x, 0.0);
}

//------------------------------------------------------------------------------------------------------------------------
//                                              PASS 3A: VELOCITY DIVERGENCE
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(4, 4, 4)]
void ComputeDivergenceEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    int3 slot = int3(dispatchThreadID);
    int3 extent = gWindow.VelocityExtentSteps.xyz;
    if (any(slot >= extent)) return;

    int3 wc = WorldCellFromVelocitySlot(gWindow, slot);
    if (QueryVelocityCellSolid(wc))
    {
        gOutField[slot] = float4(0.0, 0.0, 0.0, 0.0);
        return;
    }

    float h = max(gWindow.WindowMaxVelocityPitch.w, 1.0e-5);
    float4 c = gInFieldA.Load(int4(slot, 0));
    float xp = SampleVelocityComponentForDiv(wc + int3(1, 0, 0), 0, c.x);
    float xm = SampleVelocityComponentForDiv(wc - int3(1, 0, 0), 0, c.x);
    float yp = SampleVelocityComponentForDiv(wc + int3(0, 1, 0), 1, c.y);
    float ym = SampleVelocityComponentForDiv(wc - int3(0, 1, 0), 1, c.y);
    float zp = SampleVelocityComponentForDiv(wc + int3(0, 0, 1), 2, c.z);
    float zm = SampleVelocityComponentForDiv(wc - int3(0, 0, 1), 2, c.z);

    float div = 0.5 * ((xp - xm) + (yp - ym) + (zp - zm)) / h;
    gOutField[slot] = float4(div, 0.0, 0.0, 0.0);
}

//------------------------------------------------------------------------------------------------------------------------
//                                    PASS 3B: WARM-STARTED JACOBI PRESSURE SWEEP
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(4, 4, 4)]
void JacobiPressureEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    int3 slot = int3(dispatchThreadID);
    int3 extent = gWindow.VelocityExtentSteps.xyz;
    if (any(slot >= extent)) return;

    int3 wc = WorldCellFromVelocitySlot(gWindow, slot);
    if (QueryVelocityCellSolid(wc))
    {
        gOutField[slot] = float4(0.0, 0.0, 0.0, 0.0);
        return;
    }

    float h = max(gWindow.WindowMaxVelocityPitch.w, 1.0e-5);
    float warmRetain = (gWindow.ThermoAnchor.w == 0) ? 0.94 : 1.0;
    float centreP = gInFieldA.Load(int4(slot, 0)).x * warmRetain;
    float pxp = SamplePressureNeighbour(wc + int3(1, 0, 0), centreP) * warmRetain;
    float pxm = SamplePressureNeighbour(wc - int3(1, 0, 0), centreP) * warmRetain;
    float pyp = SamplePressureNeighbour(wc + int3(0, 1, 0), centreP) * warmRetain;
    float pym = SamplePressureNeighbour(wc - int3(0, 1, 0), centreP) * warmRetain;
    float pzp = SamplePressureNeighbour(wc + int3(0, 0, 1), centreP) * warmRetain;
    float pzm = SamplePressureNeighbour(wc - int3(0, 0, 1), centreP) * warmRetain;

    float div = gInFieldB.Load(int4(slot, 0)).x;
    float pNew = ((pxp + pxm + pyp + pym + pzp + pzm) - div * h * h) * (1.0 / 6.0);
    gOutField[slot] = float4(pNew, 0.0, 0.0, 0.0);
}

//------------------------------------------------------------------------------------------------------------------------
//                                      PASS 3C: PRESSURE GRADIENT PROJECTION
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(4, 4, 4)]
void ProjectVelocityEntry(uint3 dispatchThreadID : SV_DispatchThreadID)
{
    int3 slot = int3(dispatchThreadID);
    int3 extent = gWindow.VelocityExtentSteps.xyz;
    if (any(slot >= extent)) return;

    int3 wc = WorldCellFromVelocitySlot(gWindow, slot);
    if (QueryVelocityCellSolid(wc))
    {
        gOutField[slot] = float4(0.0, 0.0, 0.0, 1.0);
        return;
    }

    float h = max(gWindow.WindowMaxVelocityPitch.w, 1.0e-5);
    float centreP = gInFieldA.Load(int4(slot, 0)).x;
    float pxp = SamplePressureNeighbour(wc + int3(1, 0, 0), centreP);
    float pxm = SamplePressureNeighbour(wc - int3(1, 0, 0), centreP);
    float pyp = SamplePressureNeighbour(wc + int3(0, 1, 0), centreP);
    float pym = SamplePressureNeighbour(wc - int3(0, 1, 0), centreP);
    float pzp = SamplePressureNeighbour(wc + int3(0, 0, 1), centreP);
    float pzm = SamplePressureNeighbour(wc - int3(0, 0, 1), centreP);

    float3 vel = gInFieldB.Load(int4(slot, 0)).xyz;
    vel -= 0.5 * float3(pxp - pxm, pyp - pym, pzp - pzm) / h;

    // Enforce non-penetrating ground floor & OBB face constraints without killing open +Z sky outflow!
    if (QueryVelocityCellSolid(wc - int3(0, 0, 1))) vel.z = max(0.0, vel.z);
    if (QueryVelocityCellSolid(wc + int3(0, 0, 1))) vel.z = min(0.0, vel.z);
    if (QueryVelocityCellSolid(wc - int3(1, 0, 0))) vel.x = max(0.0, vel.x);
    if (QueryVelocityCellSolid(wc + int3(1, 0, 0))) vel.x = min(0.0, vel.x);
    if (QueryVelocityCellSolid(wc - int3(0, 1, 0))) vel.y = max(0.0, vel.y);
    if (QueryVelocityCellSolid(wc + int3(0, 1, 0))) vel.y = min(0.0, vel.y);

    gOutField[slot] = float4(vel, 0.0);
}

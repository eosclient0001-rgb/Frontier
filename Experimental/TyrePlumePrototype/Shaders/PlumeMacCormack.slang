/*============================================================================================================================================
                                                        PLUMEMACCORMACK.SLANG
============================================================================================================================================*/
// 🧩 MacCormack thermo advection: forward semi-Lagrangian, reverse error estimate, limited correction for sharp billows

#include "PlumeLatticeUniforms.slang"

struct PlumeMacCormackUniformBlock
{
    PlumeWindowUniforms Window;
    int4                RetireMinFine;    // xyz = previous fine anchor (retirement test)
    int4                RetireMinCoarse;  // xyz = previous coarse anchor
    int4                WindowInitialized; // x = 1 when history exists
};

[[vk::binding(0, 0)]] ConstantBuffer<PlumeMacCormackUniformBlock> gMacCormack;
[[vk::binding(1, 0)]] StructuredBuffer<PlumeSourceEntry>          gSources;
[[vk::binding(2, 0)]] Texture3D<float4>                            gThermoPrev;
[[vk::binding(3, 0)]] Texture3D<float4>                            gVelocityPrev;
[[vk::binding(4, 0)]] Texture3D<float4>                            gScratchAIn;
[[vk::binding(5, 0)]] Texture3D<float4>                            gScratchBIn;
[[vk::binding(6, 0)]] [format("rgba16f")] RWTexture3D<float4>      gOutField;
[[vk::binding(7, 0)]] Texture3D<float4>                            gAgeIn;
[[vk::binding(8, 0)]] [format("rgba16f")] RWTexture3D<float4>      gAgeOut;

bool QueryInsidePreviousFine(int3 WorldCell)
{
    if (gMacCormack.WindowInitialized.x == 0) return false;
    int3 Relative = WorldCell - gMacCormack.RetireMinFine.xyz;
    return all(Relative >= int3(0, 0, 0)) && all(Relative < gMacCormack.Window.ThermoExtentMode.xyz);
}

bool QueryInsidePreviousCoarse(int3 WorldCell)
{
    if (gMacCormack.WindowInitialized.x == 0) return false;
    int3 Relative = WorldCell - gMacCormack.RetireMinCoarse.xyz;
    return all(Relative >= int3(0, 0, 0)) && all(Relative < gMacCormack.Window.VelocityExtentSteps.xyz);
}

float4 FetchPreviousThermo(int3 WorldCell)
{
    if (!QueryInsidePreviousFine(WorldCell)) return float4(0.0, 0.0, 0.0, 0.0);
    int3 Slot = WrapToroidalCell3D(WorldCell, gMacCormack.Window.ThermoExtentMode.xyz);
    return gThermoPrev.Load(int4(Slot, 0));
}

float4 FetchCurrentScratchA(int3 WorldCell)
{
    if (!QueryInsideFineWindow(gMacCormack.Window, WorldCell)) return float4(0.0, 0.0, 0.0, 0.0);
    int3 Slot = WrapToroidalCell3D(WorldCell, gMacCormack.Window.ThermoExtentMode.xyz);
    return gScratchAIn.Load(int4(Slot, 0));
}

float4 FetchCurrentScratchB(int3 WorldCell)
{
    if (!QueryInsideFineWindow(gMacCormack.Window, WorldCell)) return float4(0.0, 0.0, 0.0, 0.0);
    int3 Slot = WrapToroidalCell3D(WorldCell, gMacCormack.Window.ThermoExtentMode.xyz);
    return gScratchBIn.Load(int4(Slot, 0));
}

float4 FetchPreviousCoarse(int3 WorldCell)
{
    if (!QueryInsidePreviousCoarse(WorldCell)) return float4(0.0, 0.0, 0.0, 0.0);
    int3 Slot = WrapToroidalCell3D(WorldCell, gMacCormack.Window.VelocityExtentSteps.xyz);
    return gVelocityPrev.Load(int4(Slot, 0));
}

float4 SamplePreviousThermo(float3 WorldPosition)
{
    float InversePitch = 1.0 / max(gMacCormack.Window.WindowMinPitch.w, 1.0e-5);
    float3 LatticePosition = WorldPosition * InversePitch - 0.5;
    int3 BaseCell = int3(floor(LatticePosition));
    float3 Fraction = LatticePosition - float3(BaseCell);
    float4 Corner000 = FetchPreviousThermo(BaseCell + int3(0, 0, 0));
    float4 Corner100 = FetchPreviousThermo(BaseCell + int3(1, 0, 0));
    float4 Corner010 = FetchPreviousThermo(BaseCell + int3(0, 1, 0));
    float4 Corner110 = FetchPreviousThermo(BaseCell + int3(1, 1, 0));
    float4 Corner001 = FetchPreviousThermo(BaseCell + int3(0, 0, 1));
    float4 Corner101 = FetchPreviousThermo(BaseCell + int3(1, 0, 1));
    float4 Corner011 = FetchPreviousThermo(BaseCell + int3(0, 1, 1));
    float4 Corner111 = FetchPreviousThermo(BaseCell + int3(1, 1, 1));
    float4 BlendX00 = lerp(Corner000, Corner100, Fraction.x);
    float4 BlendX10 = lerp(Corner010, Corner110, Fraction.x);
    float4 BlendX01 = lerp(Corner001, Corner101, Fraction.x);
    float4 BlendX11 = lerp(Corner011, Corner111, Fraction.x);
    return lerp(lerp(BlendX00, BlendX10, Fraction.y), lerp(BlendX01, BlendX11, Fraction.y), Fraction.z);
}

float4 SampleCurrentScratchA(float3 WorldPosition)
{
    float InversePitch = 1.0 / max(gMacCormack.Window.WindowMinPitch.w, 1.0e-5);
    float3 LatticePosition = WorldPosition * InversePitch - 0.5;
    int3 BaseCell = int3(floor(LatticePosition));
    float3 Fraction = LatticePosition - float3(BaseCell);
    float4 Corner000 = FetchCurrentScratchA(BaseCell + int3(0, 0, 0));
    float4 Corner100 = FetchCurrentScratchA(BaseCell + int3(1, 0, 0));
    float4 Corner010 = FetchCurrentScratchA(BaseCell + int3(0, 1, 0));
    float4 Corner110 = FetchCurrentScratchA(BaseCell + int3(1, 1, 0));
    float4 Corner001 = FetchCurrentScratchA(BaseCell + int3(0, 0, 1));
    float4 Corner101 = FetchCurrentScratchA(BaseCell + int3(1, 0, 1));
    float4 Corner011 = FetchCurrentScratchA(BaseCell + int3(0, 1, 1));
    float4 Corner111 = FetchCurrentScratchA(BaseCell + int3(1, 1, 1));
    float4 BlendX00 = lerp(Corner000, Corner100, Fraction.x);
    float4 BlendX10 = lerp(Corner010, Corner110, Fraction.x);
    float4 BlendX01 = lerp(Corner001, Corner101, Fraction.x);
    float4 BlendX11 = lerp(Corner011, Corner111, Fraction.x);
    return lerp(lerp(BlendX00, BlendX10, Fraction.y), lerp(BlendX01, BlendX11, Fraction.y), Fraction.z);
}

float FetchPreviousAge(int3 WorldCell)
{
    if (!QueryInsidePreviousFine(WorldCell)) return 0.0;
    int3 Slot = WrapToroidalCell3D(WorldCell, gMacCormack.Window.ThermoExtentMode.xyz);
    return gAgeIn.Load(int4(Slot, 0)).x;
}

float SamplePreviousAge(float3 WorldPosition)
{
    float InversePitch = 1.0 / max(gMacCormack.Window.WindowMinPitch.w, 1.0e-5);
    float3 LatticePosition = WorldPosition * InversePitch - 0.5;
    int3 BaseCell = int3(floor(LatticePosition));
    float3 Fraction = LatticePosition - float3(BaseCell);
    float Corner000 = FetchPreviousAge(BaseCell + int3(0, 0, 0));
    float Corner100 = FetchPreviousAge(BaseCell + int3(1, 0, 0));
    float Corner010 = FetchPreviousAge(BaseCell + int3(0, 1, 0));
    float Corner110 = FetchPreviousAge(BaseCell + int3(1, 1, 0));
    float Corner001 = FetchPreviousAge(BaseCell + int3(0, 0, 1));
    float Corner101 = FetchPreviousAge(BaseCell + int3(1, 0, 1));
    float Corner011 = FetchPreviousAge(BaseCell + int3(0, 1, 1));
    float Corner111 = FetchPreviousAge(BaseCell + int3(1, 1, 1));
    float BlendX00 = lerp(Corner000, Corner100, Fraction.x);
    float BlendX10 = lerp(Corner010, Corner110, Fraction.x);
    float BlendX01 = lerp(Corner001, Corner101, Fraction.x);
    float BlendX11 = lerp(Corner011, Corner111, Fraction.x);
    return lerp(lerp(BlendX00, BlendX10, Fraction.y), lerp(BlendX01, BlendX11, Fraction.y), Fraction.z);
}

float3 SampleVelocityTrilinear(float3 WorldPosition)
{
    float InversePitch = 1.0 / max(gMacCormack.Window.WindowMaxVelocityPitch.w, 1.0e-5);
    float3 LatticePosition = WorldPosition * InversePitch - 0.5;
    int3 BaseCell = int3(floor(LatticePosition));
    float3 Fraction = LatticePosition - float3(BaseCell);

    float3 Corner000 = FetchPreviousCoarse(BaseCell + int3(0, 0, 0)).xyz;
    float3 Corner100 = FetchPreviousCoarse(BaseCell + int3(1, 0, 0)).xyz;
    float3 Corner010 = FetchPreviousCoarse(BaseCell + int3(0, 1, 0)).xyz;
    float3 Corner110 = FetchPreviousCoarse(BaseCell + int3(1, 1, 0)).xyz;
    float3 Corner001 = FetchPreviousCoarse(BaseCell + int3(0, 0, 1)).xyz;
    float3 Corner101 = FetchPreviousCoarse(BaseCell + int3(1, 0, 1)).xyz;
    float3 Corner011 = FetchPreviousCoarse(BaseCell + int3(0, 1, 1)).xyz;
    float3 Corner111 = FetchPreviousCoarse(BaseCell + int3(1, 1, 1)).xyz;

    float3 BlendX00 = lerp(Corner000, Corner100, Fraction.x);
    float3 BlendX10 = lerp(Corner010, Corner110, Fraction.x);
    float3 BlendX01 = lerp(Corner001, Corner101, Fraction.x);
    float3 BlendX11 = lerp(Corner011, Corner111, Fraction.x);
    return lerp(lerp(BlendX00, BlendX10, Fraction.y), lerp(BlendX01, BlendX11, Fraction.y), Fraction.z);
}

// 📝 Composite transport velocity: coarse flow plus heat self-slip plus density-gated micro curl (mirrors PlumeAdvection)
float3 EvaluateTransportVelocity(float3 WorldPosition, float4 LocalThermo, float SimulationTime)
{
    float3 CoarseVelocity = SampleVelocityTrilinear(WorldPosition);
    float SubSlipZ = 0.55 * saturate(LocalThermo.z) + 0.011 * min(max(0.0, LocalThermo.y), 220.0);
    float3 MicroCurl = (LocalThermo.x + LocalThermo.w + LocalThermo.z > 0.005)
        ? EvaluateSubgridCurlTurbulence(WorldPosition * 1.45, SimulationTime * 1.25) * (0.38 * gMacCormack.Window.CombustionSubgrid.z)
        : float3(0.0, 0.0, 0.0);
    return CoarseVelocity + float3(0.0, 0.0, SubSlipZ) + MicroCurl;
}

float3 EvaluateBacktracePosition(float3 WorldPosition, float DeltaTime, float SimulationTime)
{
    float4 LocalThermo = FetchPreviousThermo(int3(floor(WorldPosition / max(gMacCormack.Window.WindowMinPitch.w, 1.0e-5))));
    float3 VelocityStart = EvaluateTransportVelocity(WorldPosition, LocalThermo, SimulationTime);
    float3 MidPosition = WorldPosition - 0.5 * DeltaTime * VelocityStart;
    float3 VelocityMid = SampleVelocityTrilinear(MidPosition) + float3(0.0, 0.0, VelocityStart.z * 0.45);
    float3 BackPosition = WorldPosition - DeltaTime * VelocityMid;
    if (gMacCormack.Window.ThermoExtentMode.w != 0)
    {
        BackPosition.z = max(BackPosition.z, gMacCormack.Window.CombustionSubgrid.w + gMacCormack.Window.WindowMinPitch.w * 0.5);
    }
    return BackPosition;
}

//------------------------------------------------------------------------------------------------------------------------
//                                        SEQUENCE M1: FORWARD SEMI-LAGRANGIAN
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(8, 8, 4)]
void MacCormackForwardEntry(uint3 DispatchThreadID : SV_DispatchThreadID)
{
    int3 Slot = int3(DispatchThreadID);
    int3 Extent = gMacCormack.Window.ThermoExtentMode.xyz;
    if (any(Slot >= Extent)) return;

    int3 WorldCell = WorldCellFromFineSlot(gMacCormack.Window, Slot);
    float3 WorldPosition = WorldPosFromFineCell(gMacCormack.Window, float3(WorldCell) + 0.5);
    float DeltaTime = gMacCormack.Window.StepPhysics.x;
    float SimulationTime = gMacCormack.Window.ChassisAngularVel.w;

    float3 BodyVelocity = float3(0.0, 0.0, 0.0);
    bool FloorSolid = (gMacCormack.Window.ThermoExtentMode.w != 0) && (WorldPosition.z < gMacCormack.Window.CombustionSubgrid.w);
    if (FloorSolid || QueryChassisSolidVelocity(gMacCormack.Window, WorldPosition, BodyVelocity))
    {
        gOutField[Slot] = float4(0.0, 0.0, 0.0, 0.0);
        return;
    }

    float3 BackPosition = EvaluateBacktracePosition(WorldPosition, DeltaTime, SimulationTime);
    gOutField[Slot] = SamplePreviousThermo(BackPosition);
}

//------------------------------------------------------------------------------------------------------------------------
//                                        SEQUENCE M2: REVERSE ERROR ESTIMATE
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(8, 8, 4)]
void MacCormackReverseEntry(uint3 DispatchThreadID : SV_DispatchThreadID)
{
    int3 Slot = int3(DispatchThreadID);
    int3 Extent = gMacCormack.Window.ThermoExtentMode.xyz;
    if (any(Slot >= Extent)) return;

    int3 WorldCell = WorldCellFromFineSlot(gMacCormack.Window, Slot);
    float3 WorldPosition = WorldPosFromFineCell(gMacCormack.Window, float3(WorldCell) + 0.5);
    float DeltaTime = gMacCormack.Window.StepPhysics.x;
    float SimulationTime = gMacCormack.Window.ChassisAngularVel.w;

    float4 LocalForward = FetchCurrentScratchA(WorldCell);
    float3 TransportVelocity = EvaluateTransportVelocity(WorldPosition, LocalForward, SimulationTime);
    float3 ForwardPosition = WorldPosition + DeltaTime * TransportVelocity;
    gOutField[Slot] = SampleCurrentScratchA(ForwardPosition);
}

//------------------------------------------------------------------------------------------------------------------------
//                              SEQUENCE M3: LIMITED CORRECTION PLUS COMBUSTION / INJECTION / SPONGE
//------------------------------------------------------------------------------------------------------------------------
[shader("compute")]
[numthreads(8, 8, 4)]
void MacCormackComposeEntry(uint3 DispatchThreadID : SV_DispatchThreadID)
{
    int3 Slot = int3(DispatchThreadID);
    int3 Extent = gMacCormack.Window.ThermoExtentMode.xyz;
    if (any(Slot >= Extent)) return;

    int3 WorldCell = WorldCellFromFineSlot(gMacCormack.Window, Slot);
    float3 WorldPosition = WorldPosFromFineCell(gMacCormack.Window, float3(WorldCell) + 0.5);
    float DeltaTime = gMacCormack.Window.StepPhysics.x;
    float SimulationTime = gMacCormack.Window.ChassisAngularVel.w;

    float3 BodyVelocity = float3(0.0, 0.0, 0.0);
    bool FloorSolid = (gMacCormack.Window.ThermoExtentMode.w != 0) && (WorldPosition.z < gMacCormack.Window.CombustionSubgrid.w);
    if (FloorSolid || QueryChassisSolidVelocity(gMacCormack.Window, WorldPosition, BodyVelocity))
    {
        gOutField[Slot] = float4(0.0, 0.0, 0.0, 0.0);
        gAgeOut[Slot] = float4(0.0, 0.0, 0.0, 0.0);
        return;
    }

    float4 PreviousCell = FetchPreviousThermo(WorldCell);
    float4 ForwardSample = FetchCurrentScratchA(WorldCell);
    float4 ReverseSample = FetchCurrentScratchB(WorldCell);

    // 💡 MacCormack correction restores the gradients trilinear interpolation dissolves (billow definition),
    //    while the donor-cell limiter forbids new extrema so the correction can never ring or overshoot!
    float3 BackPosition = EvaluateBacktracePosition(WorldPosition, DeltaTime, SimulationTime);
    float InversePitch = 1.0 / max(gMacCormack.Window.WindowMinPitch.w, 1.0e-5);
    int3 DonorBase = int3(floor(BackPosition * InversePitch - 0.5));
    float4 DonorMinimum = FetchPreviousThermo(DonorBase);
    float4 DonorMaximum = DonorMinimum;
    [unroll]
    for (int CornerIndex = 1; CornerIndex < 8; ++CornerIndex)
    {
        int3 CornerOffset = int3(CornerIndex & 1, (CornerIndex >> 1) & 1, (CornerIndex >> 2) & 1);
        float4 CornerSample = FetchPreviousThermo(DonorBase + CornerOffset);
        DonorMinimum = min(DonorMinimum, CornerSample);
        DonorMaximum = max(DonorMaximum, CornerSample);
    }
    float4 Corrected = clamp(ForwardSample + 0.5 * (PreviousCell - ReverseSample), DonorMinimum, DonorMaximum);

    float Rubber = Corrected.x * gMacCormack.Window.DissipationCooling.x;
    float HeatKelvin = max(0.0, Corrected.y);
    float Flame = Corrected.z;
    float Soot = Corrected.w * gMacCormack.Window.DissipationCooling.y;

    // Controlled combustion: only authored flame fuel burns (mirrors PlumeAdvection thermo sequence)
    if (Flame > 1.0e-4)
    {
        float Consumed = Flame * (1.0 - exp(-gMacCormack.Window.CombustionSubgrid.x * DeltaTime));
        Flame = max(0.0, Flame - Consumed);
        HeatKelvin += Consumed * gMacCormack.Window.CombustionSubgrid.y;
        Soot += Consumed * 0.34;
    }

    float NormalisedTemperature = HeatKelvin * 0.0025;
    float CoolingRate = gMacCormack.Window.DissipationCooling.w + 0.85 * NormalisedTemperature * NormalisedTemperature * NormalisedTemperature;
    HeatKelvin *= exp(-CoolingRate * DeltaTime);

    // 📝 Maximum lifetime with pre-destroy fade: every parcel dissolves smoothly between 70% and 100% of its
    //    lifetime budget, so nothing ever reaches retirement or the window boundary still visibly dense!
    float AdvectedAge = SamplePreviousAge(BackPosition) + DeltaTime;
    float MaximumLifetime = gMacCormack.Window.SpongeConfiguration.w;
    float LifetimeFade = 1.0;
    if (MaximumLifetime > 0.01)
    {
        LifetimeFade = 1.0 - smoothstep(MaximumLifetime * 0.70, MaximumLifetime, AdvectedAge);
    }
    Rubber *= LifetimeFade;
    Soot *= LifetimeFade;
    Flame *= LifetimeFade;
    HeatKelvin *= LifetimeFade;
    float RubberBeforeInjection = Rubber;

    int SourceCount = gMacCormack.Window.VelocityAnchor.w;
    for (int SourceIndex = 0; SourceIndex < SourceCount; ++SourceIndex)
    {
        PlumeSourceEntry SourceEntry = gSources[SourceIndex];
        float Weight = EvaluateGaussianSourceWeight(SourceEntry, WorldPosition, SimulationTime);
        if (Weight <= 1.0e-4) continue;

        Rubber = min(Rubber + Weight * SourceEntry.VelocityRubberRate.w * DeltaTime, 3.6);
        HeatKelvin = lerp(HeatKelvin, max(HeatKelvin, SourceEntry.HeatFlameSootCategory.x), saturate(Weight * DeltaTime * 8.0));
        Flame = min(Flame + Weight * SourceEntry.HeatFlameSootCategory.y * DeltaTime, 1.35);
        Soot = min(Soot + Weight * SourceEntry.HeatFlameSootCategory.z * DeltaTime, 2.2);
    }

    float KeepWeight = EvaluateWindowInteriorWeight(gMacCormack.Window, WorldPosition, gMacCormack.Window.SpongeConfiguration.x);
    float EdgeFade = exp(-gMacCormack.Window.SpongeConfiguration.y * (1.0 - KeepWeight) * (1.0 - KeepWeight) * 2.6 * DeltaTime);
    Rubber *= EdgeFade;
    HeatKelvin *= EdgeFade;
    Flame *= EdgeFade * EdgeFade;
    Soot *= EdgeFade;

    // Soft-knee fade to zero so final wisps dissolve continuously (never a per-cell pop)
    Rubber *= saturate(Rubber / 0.0016);
    Soot *= saturate(Soot / 0.0016);
    Flame *= saturate(Flame / 0.0022);
    if (HeatKelvin < 0.02) HeatKelvin = 0.0;

    // 📝 Cell age survives only in proportion to the old mass still present; fresh injection resets it toward zero
    float AgeRetention = clamp(RubberBeforeInjection / max(Rubber, 1.0e-5), 0.0, 1.0);
    gAgeOut[Slot] = float4(AdvectedAge * AgeRetention, 0.0, 0.0, 0.0);

    gOutField[Slot] = float4(Rubber, HeatKelvin, Flame, Soot);
}

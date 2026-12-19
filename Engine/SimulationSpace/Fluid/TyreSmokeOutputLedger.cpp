/*============================================================================================================================================
                                                         TYRESMOKEOUTPUTLEDGER.CPP
============================================================================================================================================*/
// 🧩 Realistic per-tyre smoke emission: genuine-slip gate (hysteresis), friction-power severity, rubber pyrolysis
//    temperature ramp, rubber-compound profile, and rubber x surface material-pair yields.

#include "Engine/SimulationSpace/Fluid/TyreSmokeOutputLedger.h"

#include <algorithm>
#include <cmath>

namespace Frontier::SimulationSpace::Fluid
{

namespace
{

[[nodiscard]] float EvaluateSmoothstep(float EdgeLow, float EdgeHigh, float Value) noexcept
{
    const float Unit = std::clamp((Value - EdgeLow) / std::max(EdgeHigh - EdgeLow, 1.0e-5f), 0.0f, 1.0f);
    return Unit * Unit * (3.0f - 2.0f * Unit);
}

} // namespace

TyreRubberCompoundProfile ConstructTyreRubberCompoundProfile(
    const PhysicsSpace::TirePresetCategory Preset) noexcept
{
    TyreRubberCompoundProfile Profile {};
    switch (Preset)
    {
        case PhysicsSpace::TirePresetCategory::Gt3SlickDry:
            // Soft, volatile-rich slick: smokes early and densely once sliding, but only inside its hot window.
            Profile.PyrolysisOnsetKelvin  = 428.15f;
            Profile.PyrolysisFullKelvin   = 518.15f;
            Profile.VolatileYieldScale    = 1.30f;
            Profile.AbrasionSoftnessScale = 1.25f;
            break;

        case PhysicsSpace::TirePresetCategory::StreetSuperSticky:
            Profile.PyrolysisOnsetKelvin  = 418.15f;
            Profile.PyrolysisFullKelvin   = 508.15f;
            Profile.VolatileYieldScale    = 1.12f;
            Profile.AbrasionSoftnessScale = 1.10f;
            break;

        case PhysicsSpace::TirePresetCategory::StreetSemiSlick:
            Profile.PyrolysisOnsetKelvin  = 413.15f;
            Profile.PyrolysisFullKelvin   = 503.15f;
            Profile.VolatileYieldScale    = 1.05f;
            Profile.AbrasionSoftnessScale = 1.05f;
            break;

        case PhysicsSpace::TirePresetCategory::OffroadRallyDirt:
            // Hard, chunk-resistant rally compound: resists aerosolising; loose-surface dust dominates instead.
            Profile.PyrolysisOnsetKelvin  = 408.15f;
            Profile.PyrolysisFullKelvin   = 498.15f;
            Profile.VolatileYieldScale    = 0.80f;
            Profile.AbrasionSoftnessScale = 0.85f;
            break;
    }
    return Profile;
}

TyreSurfacePairProfile EvaluateTyreSurfacePairProfile(
    const PhysicsSpace::SurfaceMaterialCategory Category) noexcept
{
    TyreSurfacePairProfile Profile {};
    switch (Category)
    {
        case PhysicsSpace::SurfaceMaterialCategory::Asphalt:
            Profile = { 1.00f, 0.10f, 1.00f, 1.00f }; // Abrasive dry tarmac: the reference white drift smoke
            break;
        case PhysicsSpace::SurfaceMaterialCategory::Concrete:
            Profile = { 0.92f, 0.12f, 0.94f, 0.98f }; // Slightly smoother sealed concrete
            break;
        case PhysicsSpace::SurfaceMaterialCategory::WetAsphalt:
            Profile = { 0.38f, 0.25f, 0.62f, 0.55f }; // Water film quenches vapour and strips plume heat
            break;
        case PhysicsSpace::SurfaceMaterialCategory::Gravel:
            Profile = { 0.15f, 1.00f, 0.55f, 0.85f }; // Rubber barely smokes; thrown dust dominates
            break;
        case PhysicsSpace::SurfaceMaterialCategory::Grass:
            Profile = { 0.10f, 0.80f, 0.40f, 0.80f }; // Turf shred and soil dust, almost no rubber vapour
            break;
        case PhysicsSpace::SurfaceMaterialCategory::Curb:
            Profile = { 0.85f, 0.08f, 0.88f, 0.97f }; // Painted kerb: smoother than asphalt, still abrasive
            break;
        case PhysicsSpace::SurfaceMaterialCategory::Ice:
            Profile = { 0.05f, 0.05f, 0.18f, 0.70f }; // Polished ice cannot tear rubber; friction power is tiny too
            break;
        case PhysicsSpace::SurfaceMaterialCategory::Metal:
            Profile = { 0.45f, 0.05f, 0.60f, 0.90f }; // Steel plate: moderate abrasion, no loose dust
            break;
        case PhysicsSpace::SurfaceMaterialCategory::Rubber:
            Profile = { 1.12f, 0.06f, 1.05f, 1.00f }; // Rubbered-in surface: like-on-like, richest vapour
            break;
        case PhysicsSpace::SurfaceMaterialCategory::Custom:
            Profile = { 0.90f, 0.30f, 0.90f, 0.95f }; // Author-defined: near-asphalt until characterised
            break;
    }
    return Profile;
}

void TyreSmokeOutputLedger::Reset() noexcept
{
    ExposureSecondsLedger = 0.0f;
    CoolingSecondsLedger  = 0.0f;
    SmoothedRubberRate    = 0.0f;
    SmoothedDustRate      = 0.0f;
    SmokeEngagedLedger    = false;
    FireActiveLedger      = false;
}

TyreSmokeEmissionReading TyreSmokeOutputLedger::Advance(
    const TyreSmokeEmissionInput& Input,
    const TyreRubberCompoundProfile& Compound,
    const float DeltaTimeSeconds) noexcept
{
    const float DeltaTime = std::max(DeltaTimeSeconds, 0.0f);
    TyreSmokeEmissionReading Emission {};

    Emission.SlipSpeedMps = std::hypot(Input.LongitudinalSlipSpeedMps, Input.LateralSlipSpeedMps);
    Emission.LateralSlipShare = (Emission.SlipSpeedMps > 1.0e-5f)
        ? std::fabs(Input.LateralSlipSpeedMps) / Emission.SlipSpeedMps
        : 0.0f;
    // 📝 Friction power is the physical driver: force actually sliding, not slip ratio theatre.
    Emission.FrictionPowerWatts =
        std::fabs(Input.LongitudinalForceNewtons * Input.LongitudinalSlipSpeedMps) +
        std::fabs(Input.LateralForceNewtons * Input.LateralSlipSpeedMps);

    // 🔴 Genuine-slip gate with hysteresis: grip rolling, creep, unloaded and airborne tyres emit exactly nothing.
    const bool LoadedContact = Input.ContactActive && Input.VerticalLoadNewtons > MinimumContactLoadNewtons;
    if (!SmokeEngagedLedger)
    {
        SmokeEngagedLedger = LoadedContact &&
            Emission.SlipSpeedMps >= EngageSlipSpeedMps &&
            Emission.FrictionPowerWatts >= EngagePowerWatts;
    }
    else if (!LoadedContact ||
             Emission.SlipSpeedMps < ReleaseSlipSpeedMps ||
             Emission.FrictionPowerWatts < ReleasePowerWatts)
    {
        SmokeEngagedLedger = false;
    }
    Emission.SmokeEngaged = SmokeEngagedLedger;

    const TyreSurfacePairProfile Surface = EvaluateTyreSurfacePairProfile(Input.SurfaceCategory);
    float TargetRubberRate = 0.0f;
    float TargetDustRate   = 0.0f;
    if (SmokeEngagedLedger)
    {
        // Saturating severity curves: doubling slide speed or power deep into a drift thickens smoke, never explodes it.
        const float SlipSeverity  = std::clamp((Emission.SlipSpeedMps - EngageSlipSpeedMps) / 7.0f, 0.0f, 1.0f);
        const float PowerSeverity = Emission.FrictionPowerWatts / (Emission.FrictionPowerWatts + 9000.0f);
        const float LoadFactor    = std::clamp(std::pow(std::max(Input.VerticalLoadNewtons, 0.0f) / 3800.0f, 0.7f), 0.25f, 1.60f);

        // Rubber vapour needs pyrolysis temperatures (bulk-weighted flash skin, exactly as the thermal solver blends).
        const float PyrolysisKelvin = 0.65f * Input.FlashTemperatureKelvin + 0.35f * Input.TreadTemperatureKelvin;
        const float ThermalFactor   = EvaluateSmoothstep(Compound.PyrolysisOnsetKelvin, Compound.PyrolysisFullKelvin, PyrolysisKelvin);
        // Cold sliding still tears microscopic rubber aerosol off the tread — faint grey dust long before vapour.
        const float MechanicalFactor = std::clamp((Emission.SlipSpeedMps - 3.5f) / 8.0f, 0.0f, 1.0f) *
            std::clamp(Emission.FrictionPowerWatts / 12000.0f, 0.0f, 1.0f) * 0.35f;

        const float VapourFactor = std::max(ThermalFactor * (0.35f + 0.65f * SlipSeverity),
                                            MechanicalFactor * Compound.AbrasionSoftnessScale);
        TargetRubberRate = MaximumRubberRate * Compound.VolatileYieldScale * Surface.VapourYield *
            LoadFactor * PowerSeverity * VapourFactor;
        // Loose surfaces throw their own material: visible plume, but cold and rubber-free.
        TargetDustRate = 1.60f * Surface.DustYield * LoadFactor * PowerSeverity * (0.30f + 0.70f * SlipSeverity);

        Emission.HeatAboveAmbientKelvin =
            std::clamp(PyrolysisKelvin - 293.15f, 0.0f, 420.0f) * (0.35f + 0.65f * SlipSeverity) * Surface.HeatRetention;
        CoolingSecondsLedger = 0.0f;
    }

    // Fast attack (smoke answers the slide), slower release (the last wisps taper instead of cutting off).
    const float RubberResponse = 1.0f - std::exp(-DeltaTime / ((TargetRubberRate > SmoothedRubberRate) ? 0.05f : 0.20f));
    const float DustResponse   = 1.0f - std::exp(-DeltaTime / ((TargetDustRate > SmoothedDustRate) ? 0.05f : 0.20f));
    SmoothedRubberRate += (TargetRubberRate - SmoothedRubberRate) * RubberResponse;
    SmoothedDustRate   += (TargetDustRate - SmoothedDustRate) * DustResponse;
    if (!SmokeEngagedLedger && SmoothedRubberRate < 0.005f) SmoothedRubberRate = 0.0f;
    if (!SmokeEngagedLedger && SmoothedDustRate < 0.005f) SmoothedDustRate = 0.0f;
    Emission.RubberRatePerSecond = SmoothedRubberRate;
    Emission.DustRatePerSecond   = SmoothedDustRate;

    // 📝 Sustained exposure integral: only hot sliding builds toward ignition; anything else leaks it away quickly.
    const bool HotSliding = SmokeEngagedLedger && Input.FlashTemperatureKelvin >= Compound.IgnitionKelvin;
    if (HotSliding)
    {
        ExposureSecondsLedger = std::min(ExposureSecondsLedger + DeltaTime, RequiredExposureSeconds * 2.0f);
    }
    else
    {
        ExposureSecondsLedger = std::max(ExposureSecondsLedger - DeltaTime * ExposureDecayRate, 0.0f);
    }
    Emission.ExposureSeconds = ExposureSecondsLedger;

    if (!FireActiveLedger && ExposureSecondsLedger >= RequiredExposureSeconds)
    {
        FireActiveLedger = true;
    }
    // The thermal solver's self-sustaining fire state is authoritative once burning (it owns rubber depletion).
    const bool UpstreamBurning = Input.UpstreamFireIntensity01 > 0.05f;
    if (UpstreamBurning)
    {
        FireActiveLedger     = true;
        CoolingSecondsLedger = 0.0f;
    }

    if (FireActiveLedger)
    {
        if (!HotSliding && !UpstreamBurning)
        {
            CoolingSecondsLedger += DeltaTime;
        }
        // 📝 Rapid convective extinguish: slip stopped plus a cooled tread kills the flame within about a second.
        const bool CooledBelowExtinguish = Input.FlashTemperatureKelvin < Compound.ExtinguishKelvin;
        if ((CoolingSecondsLedger > 0.35f && CooledBelowExtinguish) || CoolingSecondsLedger > 1.25f)
        {
            FireActiveLedger      = false;
            ExposureSecondsLedger = 0.0f;
            CoolingSecondsLedger  = 0.0f;
        }
    }

    Emission.FireActive = FireActiveLedger;
    if (FireActiveLedger)
    {
        // 💡 Compact flame: capped fuel rate plus small radius, fed only while hot sliding continues or coasting briefly.
        const float FuelScale = HotSliding || UpstreamBurning
            ? 1.0f
            : std::max(0.0f, 1.0f - CoolingSecondsLedger / 1.25f);
        Emission.FlameRatePerSecond = CompactFlameRateMaximum * FuelScale;
        Emission.SootRatePerSecond  = 0.38f * FuelScale;
        Emission.FlameRadiusMeters  = CompactFlameRadiusMeters;
        Emission.HeatAboveAmbientKelvin = std::max(Emission.HeatAboveAmbientKelvin, 330.0f * FuelScale);
    }
    return Emission;
}

} // namespace Frontier::SimulationSpace::Fluid

/*============================================================================================================================================
                                                          TYRESMOKEOUTPUTLEDGER.H
============================================================================================================================================*/
// 🧩 Realistic per-tyre smoke emission: genuine-slip gate (hysteresis), friction-power severity, rubber pyrolysis
//    temperature ramp, rubber-compound profile, and rubber x surface material-pair yields (asphalt / wet / gravel /
//    grass / ice ...). Grip rolling emits exactly nothing; drift, burnout and lockup scale with how hard the tread
//    is actually sliding, how hot it is, how hard it is loaded, and what the two materials are.

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/SimulationSpace/PhysicsSpace/PhysicsMaterial.h"
#include "Engine/SimulationSpace/PhysicsSpace/VehicleSpecifications.h"

#include <cstdint>

namespace Frontier::SimulationSpace::Fluid
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

// 📝 Rubber compound behaviour (one profile per fitted tyre set, mirrored from the Pacejka thermal specification).
struct TyreRubberCompoundProfile
{
    float PyrolysisOnsetKelvin  = 418.15f; // [K]   - 145 C: rubber vapour (visible white smoke) begins
    float PyrolysisFullKelvin   = 513.15f; // [K]   - 240 C: dense billowing smoke saturation
    float IgnitionKelvin        = 623.15f; // [K]   - 350 C: sustained temperature required before fire exposure builds
    float ExtinguishKelvin      = 473.15f; // [K]   - 200 C: burning rubber dies once the tread cools below this
    float VolatileYieldScale    = 1.00f;   // [-]   - Volatile content (soft slicks yield more vapour per joule)
    float AbrasionSoftnessScale = 1.00f;   // [-]   - Tread softness (soft compounds aerosolise more when cold-sliding)
};

// 📝 Factory compound profiles aligned with the Pacejka tyre presets (thermal thresholds track each preset's
//    operating window so a cold rally tyre and a hot GT3 slick do not smoke identically).
[[nodiscard]] TyreRubberCompoundProfile ConstructTyreRubberCompoundProfile(
    PhysicsSpace::TirePresetCategory Preset) noexcept;

// 📝 Surface half of the material pair: how a road material converts sliding rubber into visible emission.
struct TyreSurfacePairProfile
{
    float VapourYield   = 1.00f; // [-] - Rubber vapour surviving contact (water films quench most of it)
    float DustYield     = 0.10f; // [-] - Loose-surface ejecta (gravel / grass throw dust, asphalt barely any)
    float Abrasiveness  = 1.00f; // [-] - Surface asperity tearing at the tread (polished ice barely abrades)
    float HeatRetention = 1.00f; // [-] - Heat kept in the emitted plume (wet surfaces carry heat away)
};

[[nodiscard]] TyreSurfacePairProfile EvaluateTyreSurfacePairProfile(
    PhysicsSpace::SurfaceMaterialCategory Category) noexcept;

struct TyreSmokeEmissionInput
{
    bool  ContactActive                    = false;   // [-]   - Tyre is touching a surface
    float VerticalLoadNewtons              = 0.0f;    // [N]   - Contact normal load Fz
    float LongitudinalSlipSpeedMps         = 0.0f;    // [m/s] - Fore-aft tread sliding speed (wheelspin / lockup)
    float LateralSlipSpeedMps              = 0.0f;    // [m/s] - Sideways tread sliding speed (drift)
    float LongitudinalForceNewtons         = 0.0f;    // [N]   - Applied tyre Fx
    float LateralForceNewtons              = 0.0f;    // [N]   - Applied tyre Fy
    float ContactPatchAreaSquareMeters     = 0.032f;  // [m^2] - Live contact patch area
    float FlashTemperatureKelvin           = 293.15f; // [K]   - Fast contact-patch rubber skin temperature
    float TreadTemperatureKelvin           = 293.15f; // [K]   - Bulk tread rubber temperature
    float UpstreamFireIntensity01          = 0.0f;    // [0..1]- Self-sustaining fire state from the thermal solver
    PhysicsSpace::SurfaceMaterialCategory SurfaceCategory = PhysicsSpace::SurfaceMaterialCategory::Asphalt; // [-]
};

struct TyreSmokeEmissionReading
{
    float RubberRatePerSecond    = 0.0f; // [1/s] - White rubber vapour injection rate (zero unless genuinely sliding)
    float DustRatePerSecond      = 0.0f; // [1/s] - Loose-surface dust ejecta rate (gravel / grass, low heat)
    float SootRatePerSecond      = 0.0f; // [1/s] - Dark carbon soot rate (burning rubber only)
    float FlameRatePerSecond     = 0.0f; // [1/s] - Compact flame fuel rate (capped, hugs the tyre)
    float HeatAboveAmbientKelvin = 0.0f; // [K]   - Plume heat above ambient (drives buoyancy)
    float FlameRadiusMeters      = 0.0f; // [m]   - Flame source radius (never a roof-high column)
    float SlipSpeedMps           = 0.0f; // [m/s] - Combined sliding speed magnitude
    float FrictionPowerWatts     = 0.0f; // [W]   - Power actually dissipated at the contact patch
    float LateralSlipShare       = 0.0f; // [0..1]- 1 = pure drift, 0 = pure burnout / lockup
    float ExposureSeconds        = 0.0f; // [s]   - Accumulated sustained-overheat exposure
    bool  SmokeEngaged           = false; // [-]  - Genuine-slip gate result (with hysteresis)
    bool  FireActive             = false; // [-]  - Sustained-overheat fire burning
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    CLASS DECLARATION
//------------------------------------------------------------------------------------------------------------------------

// 💡 One ledger per wheel: smoke is friction work made visible. The gate needs real sliding (speed AND dissipated
//    power AND load), the amount follows a saturating power curve times the pyrolysis temperature ramp times the
//    rubber x surface pair yield, and fire is a 4-second sustained-exposure integral — never a threshold crossing.
class TyreSmokeOutputLedger
{
public:
    static constexpr float EngageSlipSpeedMps        = 2.0f;    // [m/s] - Below this the tread creeps, it does not smoke
    static constexpr float ReleaseSlipSpeedMps       = 1.3f;    // [m/s] - Hysteresis release speed
    static constexpr float EngagePowerWatts          = 3000.0f; // [W]   - Minimum dissipated power for visible smoke
    static constexpr float ReleasePowerWatts         = 1600.0f; // [W]   - Hysteresis release power
    static constexpr float MinimumContactLoadNewtons = 500.0f;  // [N]   - An unloaded / airborne tyre cannot smoke
    static constexpr float RequiredExposureSeconds   = 4.0f;    // [s]   - Sustained hot-slide soak before ignition
    static constexpr float ExposureDecayRate         = 2.0f;    // [-]   - Exposure leaks twice as fast as it builds
    static constexpr float CompactFlameRadiusMeters  = 0.42f;   // [m]   - Flame hugs the contact patch
    static constexpr float CompactFlameRateMaximum   = 0.55f;   // [1/s] - Capped fuel rate keeps flame volume small
    static constexpr float MaximumRubberRate         = 2.10f;   // [1/s] - Full-burnout vapour rate before pair yields

    TyreSmokeEmissionReading Advance(
        const TyreSmokeEmissionInput& Input,
        const TyreRubberCompoundProfile& Compound,
        float DeltaTimeSeconds) noexcept;
    void Reset() noexcept;

    [[nodiscard]] bool QuerySmokeEngaged() const noexcept { return SmokeEngagedLedger; }
    [[nodiscard]] bool QueryFireActive() const noexcept { return FireActiveLedger; }
    [[nodiscard]] float QueryExposureSeconds() const noexcept { return ExposureSecondsLedger; }

private:
    float ExposureSecondsLedger = 0.0f; // [s]
    float CoolingSecondsLedger  = 0.0f; // [s] - Time since hot sliding stopped while fire was burning
    float SmoothedRubberRate    = 0.0f; // [1/s]
    float SmoothedDustRate      = 0.0f; // [1/s]
    bool  SmokeEngagedLedger    = false;
    bool  FireActiveLedger      = false;
};

} // namespace Frontier::SimulationSpace::Fluid

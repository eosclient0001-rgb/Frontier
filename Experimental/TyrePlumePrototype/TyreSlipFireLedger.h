/*============================================================================================================================================
                                                        TYRESLIPFIRELEDGER.H
============================================================================================================================================*/
// 🧩 Tyre drift gate (genuine slip only) plus sustained-overheat fire exposure ledger with compact flame plus rapid extinguish

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include <cstdint>

namespace Frontier::TyrePlumePrototype
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct TyreSlipReading
{
    float LateralSlipSpeedMetersPerSecond      = 0.0f; // [m/s] - Sideways tread slip speed at the contact patch
    float LongitudinalSlipSpeedMetersPerSecond = 0.0f; // [m/s] - Fore-aft tread slip speed (wheelspin / lockup)
    float SlipPowerWatts                       = 0.0f; // [W] - Friction power dissipated at the contact patch
    float ContactLoadNewtons                   = 0.0f; // [N] - Vertical tyre load
    float FlashTemperatureKelvin               = 293.15f; // [K] - Instantaneous tread flash temperature
    bool  ContactActive                        = false; // [-] - True while the tyre touches the ground
};

struct TyrePlumeEmissionReading
{
    float RubberRatePerSecond   = 0.0f; // [1/s] - White rubber vapour injection rate (zero unless drifting)
    float SootRatePerSecond     = 0.0f; // [1/s] - Dark carbon soot injection rate (fire only)
    float FlameRatePerSecond    = 0.0f; // [1/s] - Compact flame fuel rate (zero until sustained overheat ignites)
    float HeatAboveAmbientKelvin = 0.0f; // [K] - Injected heat above ambient
    float FlameRadiusMeters     = 0.0f; // [m] - Flame source radius (compact, hugs the tyre)
    bool  DriftActive           = false; // [-] - Genuine drift / slip gate result
    bool  FireActive            = false; // [-] - Sustained-overheat fire burning
    float ExposureSeconds       = 0.0f; // [s] - Accumulated sustained overheat exposure
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    CLASS DECLARATION
//------------------------------------------------------------------------------------------------------------------------

// 💡 Fire is a thermal exposure integral, not a temperature threshold crossing: brief hot flashes during
//    ordinary cornering decay away, while only sustained sliding friction soaks enough heat to ignite.
class TyreSlipFireLedger
{
public:
    static constexpr float IgnitionTemperatureKelvin   = 623.15f; // [K] - ~350 C sustained tread temperature required
    static constexpr float ExtinguishTemperatureKelvin = 473.15f; // [K] - ~200 C: fire dies once the tyre cools below this
    static constexpr float RequiredExposureSeconds     = 4.0f;    // [s] - Sustained hot-slip soak time before ignition
    static constexpr float ExposureDecayRate           = 2.0f;    // [-] - Exposure leaks away twice as fast as it builds when cool
    static constexpr float DriftSlipSpeedMinimum       = 2.5f;    // [m/s] - Below this the tyre is gripping, not drifting
    static constexpr float DriftSlipPowerMinimumWatts  = 4000.0f; // [W] - Minimum friction power for visible smoke
    static constexpr float CompactFlameRadiusMeters    = 0.42f;   // [m] - Flame hugs the contact patch (never a roof-high column)
    static constexpr float CompactFlameRateMaximum     = 0.55f;   // [1/s] - Capped fuel rate keeps flame volume small

    TyrePlumeEmissionReading Advance(const TyreSlipReading& Reading, float DeltaTimeSeconds) noexcept;
    void Reset() noexcept;

    [[nodiscard]] bool QueryFireActive() const noexcept { return FireActiveLedger; }
    [[nodiscard]] float QueryExposureSeconds() const noexcept { return ExposureSecondsLedger; }

private:
    float ExposureSecondsLedger = 0.0f; // [s]
    float CoolingSecondsLedger  = 0.0f; // [s] - Time since slip stopped while fire was burning
    bool  FireActiveLedger      = false;
};

//------------------------------------------------------------------------------------------------------------------------
//                                                   FREE FUNCTIONS
//------------------------------------------------------------------------------------------------------------------------

// 📝 CPU mirror of EvaluateControlledFlameRadiance intensity in PlumeLatticeUniforms.slang (bounded, no 1/sigma term).
[[nodiscard]] float EvaluateBoundedFlameIntensity(float Flame01, float HeatAboveAmbientKelvin, float RadianceScale) noexcept;

// 📝 Legacy blow-out reference: unweighted emission divided by extinction explodes as smoke thins out.
[[nodiscard]] float EvaluateLegacyThinEdgeIntensity(float Flame01, float ExtinctionPerMeter) noexcept;

} // namespace Frontier::TyrePlumePrototype

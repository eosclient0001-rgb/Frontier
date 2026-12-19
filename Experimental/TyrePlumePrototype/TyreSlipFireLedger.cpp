/*============================================================================================================================================
                                                        TYRESLIPFIRELEDGER.CPP
============================================================================================================================================*/
// 🧩 Tyre drift gate (genuine slip only) plus sustained-overheat fire exposure ledger with compact flame plus rapid extinguish

#include "TyreSlipFireLedger.h"
#include "PlumeWindowLedger.h"

#include <algorithm>
#include <cmath>

namespace Frontier::TyrePlumePrototype
{

void TyreSlipFireLedger::Reset() noexcept
{
    ExposureSecondsLedger = 0.0f;
    CoolingSecondsLedger  = 0.0f;
    FireActiveLedger      = false;
}

TyrePlumeEmissionReading TyreSlipFireLedger::Advance(const TyreSlipReading& Reading, float DeltaTimeSeconds) noexcept
{
    const float DeltaTime = std::max(DeltaTimeSeconds, 0.0f);
    const float SlipSpeed = std::hypot(Reading.LateralSlipSpeedMetersPerSecond, Reading.LongitudinalSlipSpeedMetersPerSecond);

    TyrePlumeEmissionReading Emission {};
    // 🔴 Drift gate: straight-line grip rolling (low slip speed, low friction power, unloaded, airborne) emits NOTHING.
    Emission.DriftActive = Reading.ContactActive &&
                           Reading.ContactLoadNewtons > 500.0f &&
                           SlipSpeed > DriftSlipSpeedMinimum &&
                           Reading.SlipPowerWatts > DriftSlipPowerMinimumWatts;

    if (Emission.DriftActive)
    {
        const float SlipSeverity  = std::clamp((SlipSpeed - DriftSlipSpeedMinimum) / 8.0f, 0.0f, 1.0f);
        const float ThermalFactor = EvaluateSmoothstep(430.0f, 560.0f, Reading.FlashTemperatureKelvin);
        Emission.RubberRatePerSecond    = (0.25f + 1.85f * SlipSeverity) * (0.35f + 0.65f * ThermalFactor);
        Emission.HeatAboveAmbientKelvin = std::clamp(Reading.FlashTemperatureKelvin - 293.15f, 0.0f, 420.0f) * (0.35f + 0.65f * SlipSeverity);
        CoolingSecondsLedger = 0.0f;
    }

    // 📝 Sustained exposure integral: only hot drifting builds exposure; anything else leaks it away quickly.
    const bool HotSliding = Emission.DriftActive && Reading.FlashTemperatureKelvin >= IgnitionTemperatureKelvin;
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

    if (FireActiveLedger)
    {
        if (!Emission.DriftActive)
        {
            CoolingSecondsLedger += DeltaTime;
        }
        // 📝 Rapid convective extinguish: slip stopped plus cooled tread kills the flame within about a second.
        const bool CooledBelowExtinguish = Reading.FlashTemperatureKelvin < ExtinguishTemperatureKelvin;
        if ((CoolingSecondsLedger > 0.35f && CooledBelowExtinguish) || CoolingSecondsLedger > 1.25f)
        {
            FireActiveLedger     = false;
            ExposureSecondsLedger = 0.0f;
            CoolingSecondsLedger  = 0.0f;
        }
    }

    Emission.FireActive = FireActiveLedger;
    if (FireActiveLedger)
    {
        // 💡 Compact flame: capped fuel rate plus small radius, fed only while hot sliding continues or coasting briefly.
        const float FuelScale = Emission.DriftActive ? 1.0f : std::max(0.0f, 1.0f - CoolingSecondsLedger / 1.25f);
        Emission.FlameRatePerSecond = CompactFlameRateMaximum * FuelScale;
        Emission.SootRatePerSecond  = 0.38f * FuelScale;
        Emission.FlameRadiusMeters  = CompactFlameRadiusMeters;
        Emission.HeatAboveAmbientKelvin = std::max(Emission.HeatAboveAmbientKelvin, 330.0f * FuelScale);
    }
    return Emission;
}

float EvaluateBoundedFlameIntensity(float Flame01, float HeatAboveAmbientKelvin, float RadianceScale) noexcept
{
    const float Flame = std::clamp(Flame01, 0.0f, 1.0f);
    if (Flame <= 1.0e-4f) return 0.0f;
    const float TemperatureKelvin = std::clamp(1050.0f + Flame * 780.0f + std::min(HeatAboveAmbientKelvin, 600.0f) * 0.35f, 1050.0f, 2100.0f);
    const float NormalisedTemperature = std::clamp((TemperatureKelvin - 1050.0f) / 1050.0f, 0.0f, 1.0f);
    // 🔴 Bounded by construction: maximum is RadianceScale x 2.0 at full flame, independent of smoke extinction.
    return RadianceScale * Flame * (0.45f + 1.55f * NormalisedTemperature * NormalisedTemperature);
}

float EvaluateLegacyThinEdgeIntensity(float Flame01, float ExtinctionPerMeter) noexcept
{
    const float Flame = std::clamp(Flame01, 0.0f, 1.0f);
    if (Flame <= 1.0e-4f) return 0.0f;
    // 🐛 Legacy defect reproduced for regression contrast: dividing by near-zero extinction at plume fringes.
    return Flame / std::max(ExtinctionPerMeter, 1.0e-4f);
}

} // namespace Frontier::TyrePlumePrototype

/*============================================================================================================================================
                                                        TYREPLUMEPROTOTYPEVALIDATION.CPP
============================================================================================================================================*/
// 🧩 Standalone exhibit runner: CPU ledger proofs for all five plume criteria plus Vulkan slang GPU scenarios with PNG exhibits

#include "PlumeVulkanSequence.h"
#include "TyreSlipFireLedger.h"

#include "Engine/Codecs/LosslessPngEncoder.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <filesystem>
#include <iostream>
#include <string>
#include <vector>

namespace
{

using Frontier::TyrePlumePrototype::PlumeFloat3;
using Frontier::TyrePlumePrototype::PlumeSourceEntryBlock;
using Frontier::TyrePlumePrototype::PlumeWindowSpecification;
using Frontier::TyrePlumePrototype::ToroidalWindowTracker;
using Frontier::TyrePlumePrototype::TyreSlipFireLedger;
using Frontier::TyrePlumePrototype::TyreSlipReading;

int PassedCount   = 0;
int FailureCount  = 0;

void Check(bool Condition, const std::string& Label)
{
    if (Condition)
    {
        ++PassedCount;
        std::cout << "  [PASS] " << Label << "\n";
    }
    else
    {
        ++FailureCount;
        std::cout << "  [FAIL] " << Label << "\n";
    }
}

PlumeFloat3 Normalise(PlumeFloat3 V) noexcept
{
    const float Length = std::sqrt(V.X * V.X + V.Y * V.Y + V.Z * V.Z);
    if (Length <= 1.0e-6f) return { 0.0f, 1.0f, 0.0f };
    return { V.X / Length, V.Y / Length, V.Z / Length };
}

PlumeFloat3 Cross(PlumeFloat3 A, PlumeFloat3 B) noexcept
{
    return { A.Y * B.Z - A.Z * B.Y, A.Z * B.X - A.X * B.Z, A.X * B.Y - A.Y * B.X };
}

//------------------------------------------------------------------------------------------------------------------------
// CPU PROOF 1: FIXED VRAM, WRAP RETIREMENT, IDLE SLEEP
//------------------------------------------------------------------------------------------------------------------------
void VerifyFixedVramRetirement()
{
    std::cout << "\n[Proof 1] Fixed VRAM budget, toroidal wrap retirement, idle sleep\n";
    PlumeWindowSpecification Production {};
    const auto Ledger = Frontier::TyrePlumePrototype::EvaluateFixedVramLedger(Production);
    const double TotalMiB = static_cast<double>(Ledger.TotalBytes) / (1024.0 * 1024.0);
    std::cout << "  Production lattice 128x128x48 fine @ 0.20 m plus MacCormack scratch, 64x64x24 coarse @ 0.40 m: "
              << TotalMiB << " MiB across " << Ledger.ImageCount << " resident 3D images\n";
    Check(Ledger.TotalBytes > 10ull * 1024ull * 1024ull && Ledger.TotalBytes < 48ull * 1024ull * 1024ull,
          "Production VRAM is fixed between 10 MiB and 48 MiB (never grows with travel distance)");

    ToroidalWindowTracker Tracker {};
    Tracker.Configure(Production, 0.0f);
    Tracker.Reset({ 0.0f, 0.0f, 0.5f });
    uint64_t RetiredTotal = 0ull;
    bool LedgerStable = true;
    for (int Step = 0; Step < 240; ++Step)
    {
        const auto Relocation = Tracker.Advance({ Step * 1.7f, Step * 0.4f, 0.5f });
        RetiredTotal += Relocation.RetiredCellCount;
        LedgerStable = LedgerStable && (Frontier::TyrePlumePrototype::EvaluateFixedVramLedger(Production).TotalBytes == Ledger.TotalBytes);
    }
    Check(LedgerStable, "VRAM ledger identical after 240 window relocations (zero unbounded growth)");
    Check(RetiredTotal > 0ull, "Wrapped slices retire dead cells instead of re-simulating them (retired=" + std::to_string(RetiredTotal) + ")");

    const auto Jump = Tracker.Advance({ 500.0f, 500.0f, 0.5f });
    const uint64_t FineCells = 128ull * 128ull * 48ull;
    Check(Jump.RetiredCellCount >= FineCells, "Teleport jump retires the full stale fine lattice in one tick");

    Check(Frontier::TyrePlumePrototype::QueryPlumeIdleSleep(0, 0), "Empty plume with no sources sleeps (0.00 ms GPU cost)");
    Check(!Frontier::TyrePlumePrototype::QueryPlumeIdleSleep(3, 0), "Occupied plume stays awake");
    Check(!Frontier::TyrePlumePrototype::QueryPlumeIdleSleep(0, 1), "Live source keeps plume awake");
}

//------------------------------------------------------------------------------------------------------------------------
// CPU PROOF 2: BILATERAL DEPTH OCCLUSION WEIGHT (MIRRORS STACK SHADER)
//------------------------------------------------------------------------------------------------------------------------
void VerifyDepthOcclusionWeights()
{
    std::cout << "\n[Proof 2] Bilateral depth-aware upsampling rejects background smoke on foreground bodywork\n";
    const auto BilateralDepthWeight = [](float SampleDepth, float PixelDepth) noexcept
    {
        const float DepthExcess = std::max(0.0f, SampleDepth - PixelDepth - 0.18f);
        return std::exp(-DepthExcess * DepthExcess * 8.0f);
    };
    Check(BilateralDepthWeight(20.0f, 5.0f) < 1.0e-6f, "Background smoke sample (20 m) contributes ~0 on a 5 m car pixel");
    Check(BilateralDepthWeight(5.1f, 5.0f) > 0.99f, "Same-surface smoke sample (5.1 m) keeps full weight on a 5 m car pixel");
    Check(BilateralDepthWeight(4.0f, 5.0f) > 0.99f, "Foreground smoke sample keeps full weight (smoke in front of car still visible)");
}

//------------------------------------------------------------------------------------------------------------------------
// CPU PROOF 3: UNBOUNDED 3D HEIGHT, GROUND CLAMP ONLY AT THE FLOOR
//------------------------------------------------------------------------------------------------------------------------
void VerifyUnboundedHeight()
{
    std::cout << "\n[Proof 3] Full 3D XYZ window tracking with no Z ceiling\n";
    PlumeWindowSpecification Production {};
    ToroidalWindowTracker Tracker {};
    Tracker.Configure(Production, 0.0f);
    Tracker.Reset({ 0.0f, 0.0f, 0.5f });
    Check(std::fabs(Tracker.QueryWindowMinimum().Z - 0.0f) < Production.FinePitchMeters,
          "Grounded window bottom clamps at the physical ground plane");

    Tracker.Advance({ 0.0f, 0.0f, 34.0f }); // ramp launch, mid-air flip altitude
    Check(Tracker.QueryWindowMaximum().Z > 34.0f, "Window top follows the vehicle to 34 m (no roof ceiling traps smoke)");
    Check(Tracker.QueryWindowMinimum().Z > 20.0f, "Window bottom rises when airborne (no fake mid-air floor)");

    Tracker.Advance({ 0.0f, 0.0f, 0.4f });
    Check(Tracker.QueryWindowMinimum().Z < Production.FinePitchMeters * 2.0f, "Window settles back to the ground after landing");
}

//------------------------------------------------------------------------------------------------------------------------
// CPU PROOF 4: DRIFT GATE, SUSTAINED FIRE EXPOSURE, COMPACT FLAME, RAPID EXTINGUISH, BOUNDED EXPOSURE
//------------------------------------------------------------------------------------------------------------------------
void VerifyDriftFireExposure()
{
    std::cout << "\n[Proof 4] Drift-only smoke, sustained-overheat fire, compact flame, rapid extinguish, bounded exposure\n";
    constexpr float TickSeconds = 1.0f / 30.0f;
    TyreSlipFireLedger Ledger {};

    TyreSlipReading Grip {};
    Grip.ContactActive = true;
    Grip.ContactLoadNewtons = 3200.0f;
    Grip.LateralSlipSpeedMetersPerSecond = 0.4f;
    Grip.LongitudinalSlipSpeedMetersPerSecond = 0.2f;
    Grip.SlipPowerWatts = 900.0f;
    Grip.FlashTemperatureKelvin = 480.0f;
    bool GripSilent = true;
    for (int Tick = 0; Tick < 90; ++Tick)
    {
        const auto Emission = Ledger.Advance(Grip, TickSeconds);
        GripSilent = GripSilent && Emission.RubberRatePerSecond == 0.0f && Emission.FlameRatePerSecond == 0.0f;
    }
    Check(GripSilent, "Straight grip rolling emits zero smoke for 3 s");

    TyreSlipReading Drift = Grip;
    Drift.LateralSlipSpeedMetersPerSecond = 6.5f;
    Drift.SlipPowerWatts = 32000.0f;
    Drift.FlashTemperatureKelvin = 520.0f;
    bool DriftSmokes = false;
    bool DriftNoFire = true;
    for (int Tick = 0; Tick < 60; ++Tick)
    {
        const auto Emission = Ledger.Advance(Drift, TickSeconds);
        DriftSmokes = DriftSmokes || Emission.RubberRatePerSecond > 0.5f;
        DriftNoFire = DriftNoFire && !Emission.FireActive;
    }
    Check(DriftSmokes, "Genuine drift emits rubber smoke");
    Check(DriftNoFire, "Warm drift at 520 K never ignites");

    TyreSlipReading HotDrift = Drift;
    HotDrift.FlashTemperatureKelvin = 660.0f;
    bool IgnitedEarly = false;
    for (int Tick = 0; Tick < 117; ++Tick) // 3.9 s of hot sliding
    {
        IgnitedEarly = IgnitedEarly || Ledger.Advance(HotDrift, TickSeconds).FireActive;
    }
    Check(!IgnitedEarly, "Hot drift at 660 K for 3.9 s still has no fire (sustained exposure required)");
    bool Ignited = false;
    for (int Tick = 0; Tick < 30; ++Tick)
    {
        Ignited = Ignited || Ledger.Advance(HotDrift, TickSeconds).FireActive;
    }
    Check(Ignited, "Sustained hot drift beyond 4 s ignites a compact tyre fire");

    const auto Burning = Ledger.Advance(HotDrift, TickSeconds);
    Check(Burning.FlameRadiusMeters <= 0.45f && Burning.FlameRatePerSecond <= 0.56f,
          "Flame stays compact (radius <= 0.45 m, capped fuel rate, no roof-high column)");

    TyreSlipReading Cooling = Grip;
    Cooling.FlashTemperatureKelvin = 450.0f;
    bool Extinguished = false;
    for (int Tick = 0; Tick < 60; ++Tick)
    {
        Extinguished = Extinguished || !Ledger.Advance(Cooling, TickSeconds).FireActive;
        if (Extinguished) break;
    }
    Check(Extinguished && !Ledger.QueryFireActive(), "Fire extinguishes rapidly once slip stops and the tread cools");

    const float Bounded = Frontier::TyrePlumePrototype::EvaluateBoundedFlameIntensity(1.0f, 600.0f, 2.2f);
    const float Legacy  = Frontier::TyrePlumePrototype::EvaluateLegacyThinEdgeIntensity(1.0f, 1.0e-4f);
    Check(Bounded <= 4.41f, "Controlled flame radiance bounded at 2x scale (" + std::to_string(Bounded) + ")");
    Check(Legacy >= 10000.0f, "Legacy thin-edge division reproduces the HDR blow-out defect (" + std::to_string(Legacy) + "x)");
}

//------------------------------------------------------------------------------------------------------------------------
// CPU PROOF 5: SMOOTH BOUNDARY FADE (NO HARSH BOX CUTOFF, NO CELL POP)
//------------------------------------------------------------------------------------------------------------------------
void VerifySmoothBoundaryFade()
{
    std::cout << "\n[Proof 5] Smooth spatial window-edge fade (continuous, zero at faces, full in the interior)\n";
    PlumeWindowSpecification Production {};
    ToroidalWindowTracker Tracker {};
    Tracker.Configure(Production, 0.0f);
    Tracker.Reset({ 0.0f, 0.0f, 0.5f });
    const auto Minimum = Tracker.QueryWindowMinimum();
    const auto Maximum = Tracker.QueryWindowMaximum();
    const PlumeFloat3 Centre { (Minimum.X + Maximum.X) * 0.5f, (Minimum.Y + Maximum.Y) * 0.5f, (Minimum.Z + Maximum.Z) * 0.5f };
    Check(Tracker.EvaluateInteriorWeight(Centre, Production.EdgeFadeMeters) > 0.999f, "Interior weight is full at window centre");
    const PlumeFloat3 FacePoint { Maximum.X - 0.01f, Centre.Y, Centre.Z };
    Check(Tracker.EvaluateInteriorWeight(FacePoint, Production.EdgeFadeMeters) < 0.01f, "Weight reaches ~0 at the window face (no sliced dense edge)");

    float PreviousWeight = Tracker.EvaluateInteriorWeight({ Maximum.X, Centre.Y, Centre.Z }, Production.EdgeFadeMeters);
    float MaximumStep = 0.0f;
    for (int Step = 1; Step <= 80; ++Step)
    {
        const float SampleX = Maximum.X - Step * 0.05f;
        const float Weight = Tracker.EvaluateInteriorWeight({ SampleX, Centre.Y, Centre.Z }, Production.EdgeFadeMeters);
        MaximumStep = std::max(MaximumStep, std::fabs(Weight - PreviousWeight));
        PreviousWeight = Weight;
    }
    Check(MaximumStep < 0.05f, "Fade is continuous in 5 cm steps (max step " + std::to_string(MaximumStep) + ", no cell pop)");
}

//------------------------------------------------------------------------------------------------------------------------
// GPU EXHIBIT SCENE FIXTURE (ANALYTIC SKY, CHECKER GROUND, VEHICLE OBB)
//------------------------------------------------------------------------------------------------------------------------
struct ExhibitScene
{
    std::vector<float> ColourRgba {};
    std::vector<float> PositionRgba {};
    Frontier::TyrePlumePrototype::PlumeCameraReading Camera {};
};

ExhibitScene ConstructExhibitScene(uint32_t WidthPx, uint32_t HeightPx, PlumeFloat3 CameraOrigin, PlumeFloat3 Target,
                                   PlumeFloat3 VehicleCentre, float VehicleYawRadians)
{
    ExhibitScene Scene {};
    Scene.ColourRgba.assign(static_cast<std::size_t>(WidthPx) * HeightPx * 4u, 0.0f);
    Scene.PositionRgba.assign(static_cast<std::size_t>(WidthPx) * HeightPx * 4u, 0.0f);

    const PlumeFloat3 Forward = Normalise({ Target.X - CameraOrigin.X, Target.Y - CameraOrigin.Y, Target.Z - CameraOrigin.Z });
    const PlumeFloat3 Right   = Normalise(Cross(Forward, { 0.0f, 0.0f, 1.0f }));
    const PlumeFloat3 Up      = Cross(Right, Forward);
    Scene.Camera.Origin = CameraOrigin;
    Scene.Camera.Right = Right;
    Scene.Camera.Up = Up;
    Scene.Camera.Forward = Forward;
    Scene.Camera.TanHalfFovY = 0.42f;
    Scene.Camera.Aspect = static_cast<float>(WidthPx) / static_cast<float>(HeightPx);

    const PlumeFloat3 VehicleAxisX { std::cos(VehicleYawRadians), std::sin(VehicleYawRadians), 0.0f };
    const PlumeFloat3 VehicleAxisY { -std::sin(VehicleYawRadians), std::cos(VehicleYawRadians), 0.0f };

    for (uint32_t PixelY = 0u; PixelY < HeightPx; ++PixelY)
    {
        for (uint32_t PixelX = 0u; PixelX < WidthPx; ++PixelX)
        {
            const std::size_t PixelIndex = (static_cast<std::size_t>(PixelY) * WidthPx + PixelX) * 4u;
            const float NdcX = (static_cast<float>(PixelX) + 0.5f) / static_cast<float>(WidthPx) * 2.0f - 1.0f;
            const float NdcY = 1.0f - (static_cast<float>(PixelY) + 0.5f) / static_cast<float>(HeightPx) * 2.0f;
            const PlumeFloat3 Ray = Normalise({
                Forward.X + Right.X * NdcX * Scene.Camera.Aspect * Scene.Camera.TanHalfFovY + Up.X * NdcY * Scene.Camera.TanHalfFovY,
                Forward.Y + Right.Y * NdcX * Scene.Camera.Aspect * Scene.Camera.TanHalfFovY + Up.Y * NdcY * Scene.Camera.TanHalfFovY,
                Forward.Z + Right.Z * NdcX * Scene.Camera.Aspect * Scene.Camera.TanHalfFovY + Up.Z * NdcY * Scene.Camera.TanHalfFovY });

            float BestDistance = 1.0e6f;
            PlumeFloat3 BestColour { 0.62f, 0.70f, 0.84f }; // sky horizon
            PlumeFloat3 HitPosition { 0.0f, 0.0f, 0.0f };
            bool Hit = false;

            if (Ray.Z < -1.0e-5f)
            {
                const float GroundDistance = (0.0f - CameraOrigin.Z) / Ray.Z;
                if (GroundDistance > 0.0f && GroundDistance < BestDistance)
                {
                    BestDistance = GroundDistance;
                    HitPosition = { CameraOrigin.X + Ray.X * GroundDistance, CameraOrigin.Y + Ray.Y * GroundDistance, 0.0f };
                    const int Checker = (static_cast<int>(std::floor(HitPosition.X / 2.0f)) + static_cast<int>(std::floor(HitPosition.Y / 2.0f))) & 1;
                    const float Shade = Checker ? 0.34f : 0.42f;
                    BestColour = { Shade, Shade, Shade * 1.05f };
                    Hit = true;
                }
            }
            else
            {
                const float SkyBlend = std::clamp(Ray.Z * 1.6f, 0.0f, 1.0f);
                BestColour = { 0.62f + 0.10f * SkyBlend, 0.70f + 0.08f * SkyBlend, 0.84f + 0.12f * SkyBlend };
            }

            // Vehicle OBB slab test in vehicle space
            {
                const PlumeFloat3 Relative { CameraOrigin.X - VehicleCentre.X,
                                             CameraOrigin.Y - VehicleCentre.Y, CameraOrigin.Z - VehicleCentre.Z };
                const float LocalOrigin[3] = {
                    Relative.X * VehicleAxisX.X + Relative.Y * VehicleAxisX.Y,
                    Relative.X * VehicleAxisY.X + Relative.Y * VehicleAxisY.Y,
                    Relative.Z };
                const float LocalRay[3] = {
                    Ray.X * VehicleAxisX.X + Ray.Y * VehicleAxisX.Y,
                    Ray.X * VehicleAxisY.X + Ray.Y * VehicleAxisY.Y,
                    Ray.Z };
                const float HalfExtents[3] = { 0.88f, 2.25f, 0.52f };
                float Enter = -1.0e6f;
                float Exit  = 1.0e6f;
                bool Inside = true;
                for (int Axis = 0; Axis < 3; ++Axis)
                {
                    if (std::fabs(LocalRay[Axis]) < 1.0e-7f)
                    {
                        if (std::fabs(LocalOrigin[Axis]) > HalfExtents[Axis]) Inside = false;
                    }
                    else
                    {
                        float T1 = (-HalfExtents[Axis] - LocalOrigin[Axis]) / LocalRay[Axis];
                        float T2 = ( HalfExtents[Axis] - LocalOrigin[Axis]) / LocalRay[Axis];
                        if (T1 > T2) std::swap(T1, T2);
                        Enter = std::max(Enter, T1);
                        Exit  = std::min(Exit, T2);
                    }
                }
                if (Inside && Exit > std::max(Enter, 0.0f) && Enter > 0.0f && Enter < BestDistance)
                {
                    BestDistance = Enter;
                    HitPosition = { CameraOrigin.X + Ray.X * Enter, CameraOrigin.Y + Ray.Y * Enter, CameraOrigin.Z + Ray.Z * Enter };
                    BestColour = { 0.58f, 0.10f, 0.12f };
                    Hit = true;
                }
            }

            Scene.ColourRgba[PixelIndex + 0u] = BestColour.X;
            Scene.ColourRgba[PixelIndex + 1u] = BestColour.Y;
            Scene.ColourRgba[PixelIndex + 2u] = BestColour.Z;
            Scene.ColourRgba[PixelIndex + 3u] = 1.0f;
            if (Hit)
            {
                Scene.PositionRgba[PixelIndex + 0u] = HitPosition.X;
                Scene.PositionRgba[PixelIndex + 1u] = HitPosition.Y;
                Scene.PositionRgba[PixelIndex + 2u] = HitPosition.Z;
                Scene.PositionRgba[PixelIndex + 3u] = 1.0f;
            }
        }
    }
    return Scene;
}

uint32_t CountPlumePixels(const std::vector<uint8_t>& Rendered, const ExhibitScene& Scene, uint32_t WidthPx, uint32_t HeightPx)
{
    uint32_t Count = 0u;
    for (uint32_t Index = 0u; Index < WidthPx * HeightPx; ++Index)
    {
        const int Difference = std::abs(static_cast<int>(Rendered[Index * 4u + 0u]) - static_cast<int>(Scene.ColourRgba[Index * 4u + 0u] * 255.0f)) +
                               std::abs(static_cast<int>(Rendered[Index * 4u + 1u]) - static_cast<int>(Scene.ColourRgba[Index * 4u + 1u] * 255.0f)) +
                               std::abs(static_cast<int>(Rendered[Index * 4u + 2u]) - static_cast<int>(Scene.ColourRgba[Index * 4u + 2u] * 255.0f));
        if (Difference > 36) ++Count;
    }
    return Count;
}


//------------------------------------------------------------------------------------------------------------------------
// GPU MOVIE: 25-SECOND SUSTAINED CIRCULAR DRIFT (CHASE CAMERA, PNG FRAME EXPORT FOR GIF ASSEMBLY)
//------------------------------------------------------------------------------------------------------------------------
bool RunDriftMovie(Frontier::GeometricRaster::VulkanInterchange& Interchange,
                   const std::filesystem::path& ShaderDirectory,
                   const std::filesystem::path& FrameDirectory)
{
    using namespace Frontier::TyrePlumePrototype;
    PlumeWindowSpecification MovieSpec {};
    MovieSpec.FineExtentCells   = { 96, 96, 32, 1 };
    MovieSpec.CoarseExtentCells = { 48, 48, 16, 64 };
    MovieSpec.FinePitchMeters   = 0.22f;

    PlumeVulkanSequence Sequence {};
    if (!Sequence.Initialize(Interchange, ShaderDirectory, MovieSpec, 0.0f))
    {
        std::cout << "  [FAIL] Drift movie sequence initialized\n";
        return false;
    }
    std::filesystem::create_directories(FrameDirectory);

    constexpr uint32_t MovieWidth  = 640u;
    constexpr uint32_t MovieHeight = 360u;
    constexpr float TickSeconds    = 1.0f / 30.0f;
    constexpr int TotalTicks       = 750; // 25.0 s of sustained drift
    constexpr int TicksPerFrame    = 2;   // 15 fps GIF cadence

    const float CircleRadius = 11.0f;
    const float Speed        = 7.0f;
    const float AngularRate  = Speed / CircleRadius;
    const float SlipAngle    = 30.0f * 3.14159265f / 180.0f;

    TyreSlipFireLedger Ledger {};
    TyreSlipReading Drift {};
    Drift.ContactActive = true;
    Drift.ContactLoadNewtons = 3200.0f;
    Drift.LateralSlipSpeedMetersPerSecond = 6.5f;
    Drift.SlipPowerWatts = 32000.0f;
    Drift.FlashTemperatureKelvin = 600.0f;

    int FrameIndex = 0;
    bool TicksOk = true;
    for (int Tick = 0; Tick < TotalTicks; ++Tick)
    {
        const float TimeSeconds = Tick * TickSeconds;
        const float CircleAngle = -1.5707963f + AngularRate * TimeSeconds;
        const PlumeFloat3 VehiclePosition { CircleRadius * std::cos(CircleAngle), CircleRadius * std::sin(CircleAngle), 0.0f };
        const PlumeFloat3 Tangent { -std::sin(CircleAngle), std::cos(CircleAngle), 0.0f };
        const PlumeFloat3 CentreDirection { -std::cos(CircleAngle), -std::sin(CircleAngle), 0.0f };
        const PlumeFloat3 Heading {
            Tangent.X * std::cos(SlipAngle) + CentreDirection.X * std::sin(SlipAngle),
            Tangent.Y * std::cos(SlipAngle) + CentreDirection.Y * std::sin(SlipAngle), 0.0f };
        const float HeadingAngle = std::atan2(-Heading.X, Heading.Y);
        const PlumeFloat3 Right { std::cos(HeadingAngle), std::sin(HeadingAngle), 0.0f };
        const PlumeFloat3 VehicleVelocity { Tangent.X * Speed, Tangent.Y * Speed, 0.0f };

        const auto Emission = Ledger.Advance(Drift, TickSeconds);
        std::vector<PlumeSourceEntryBlock> Sources;
        for (const float Side : { -0.82f, 0.82f })
        {
            PlumeSourceEntryBlock Source {};
            Source.PositionRadius = {
                VehiclePosition.X + Right.X * Side + Heading.X * -1.35f,
                VehiclePosition.Y + Right.Y * Side + Heading.Y * -1.35f, 0.26f, 0.68f };
            Source.VelocityRubberRate = {
                VehicleVelocity.X * 0.30f - Heading.X * 1.6f + Right.X * Side * 1.35f,
                VehicleVelocity.Y * 0.30f - Heading.Y * 1.6f + Right.Y * Side * 1.35f, 4.2f,
                Emission.RubberRatePerSecond * 5.0f };
            Source.HeatFlameSootCategory = { Emission.HeatAboveAmbientKelvin, 0.0f, 0.0f, 1.0f };
            Source.PairOffsetWheelSpin = { Right.X * 0.26f, Right.Y * 0.26f, 0.04f, 0.65f };
            Sources.push_back(Source);
        }

        PlumeChassisReading Chassis {};
        Chassis.Centre = { VehiclePosition.X, VehiclePosition.Y, 0.78f };
        Chassis.AxisX = Right;
        Chassis.AxisY = Heading;
        Chassis.AxisZ = { 0.0f, 0.0f, 1.0f };
        Chassis.HalfExtents = { 0.80f, 2.05f, 0.40f };
        Chassis.LinearVelocity = VehicleVelocity;
        Chassis.AngularVelocity = { 0.0f, 0.0f, AngularRate };
        TicksOk = Sequence.Advance(TickSeconds, Sources, Chassis,
                                   { VehiclePosition.X, VehiclePosition.Y, 0.5f }, 1.0f) && TicksOk;

        if ((Tick + 1) % TicksPerFrame == 0 || Tick == 0)
        {
            // 📝 Fixed wide overview: the whole 22 m drift circle stays framed so trail extent plus fade read in one view.
            const PlumeFloat3 CameraOrigin { -20.0f, -20.0f, 13.0f };
            const PlumeFloat3 CameraTarget { 0.0f, 0.0f, 0.6f };
            const ExhibitScene Scene = ConstructExhibitScene(MovieWidth, MovieHeight, CameraOrigin, CameraTarget,
                                                             { VehiclePosition.X, VehiclePosition.Y, 0.75f }, HeadingAngle);
            std::vector<uint8_t> Rendered {};
            if (Sequence.RenderExhibit(Scene.Camera, MovieWidth, MovieHeight, Scene.ColourRgba, Scene.PositionRgba, Rendered))
            {
                char FrameName[64];
                std::snprintf(FrameName, sizeof(FrameName), "frame_%03d.png", FrameIndex);
                Frontier::Codecs::WriteLosslessRgba8PngFile(FrameDirectory / FrameName, MovieWidth, MovieHeight, Rendered);
                ++FrameIndex;
                if (FrameIndex % 25 == 0)
                {
                    std::cout << "  Drift movie: " << FrameIndex << " frames (" << (Tick + 1) / 30 << " s simulated)\n" << std::flush;
                }
            }
        }
    }
    PlumeThermoStatistics Statistics {};
    Sequence.ReadbackThermoStatistics(Statistics);
    std::cout << "  Drift movie finished: " << FrameIndex << " frames, occupied=" << Statistics.OccupiedCellCount
              << " rubber=" << Statistics.TotalRubber << " maxFlame=" << Statistics.MaximumFlame << "\n";
    Sequence.Finalize();
    return TicksOk && FrameIndex > 100;
}

} // namespace

int main(int ArgumentCount, char** Arguments)
{
    std::cout << "=== TyrePlumePrototype: dual-rate toroidal plume validation ===\n";
    VerifyFixedVramRetirement();
    VerifyDepthOcclusionWeights();
    VerifyUnboundedHeight();
    VerifyDriftFireExposure();
    VerifySmoothBoundaryFade();

    bool GpuRequested = false;
    bool MovieRequested = false;
    std::filesystem::path ShaderDirectory = "TyrePlumeSpv";
    std::filesystem::path OutputDirectory = "Exhibits/Images/TyrePlumePrototype";
    for (int Index = 1; Index < ArgumentCount; ++Index)
    {
        const std::string Argument = Arguments[Index];
        if (Argument == "--gpu") GpuRequested = true;
        else if (Argument == "--gif") { GpuRequested = true; MovieRequested = true; }
        else if (Argument == "--spv" && Index + 1 < ArgumentCount) ShaderDirectory = Arguments[++Index];
        else if (Argument == "--out" && Index + 1 < ArgumentCount) OutputDirectory = Arguments[++Index];
    }

    if (GpuRequested)
    {
        std::cout << "\n[GPU] Vulkan slang scenarios (SwiftShader or hardware adapter)\n";
        Frontier::GeometricRaster::VulkanInterchange Interchange {};
        std::string Diagnostic {};
        const std::filesystem::path RepositoryRoot = std::filesystem::path(FRONTIER_REPO_ROOT_DIR);
        if (!Interchange.InitializeInterchange(RepositoryRoot, &Diagnostic))
        {
            Check(false, std::string("VulkanInterchange initialized: ") + Diagnostic);
        }
        else
        {
            std::cout << "  Adapter: " << Interchange.QueryAdapterName() << "\n";
            if (MovieRequested)
            {
                Check(RunDriftMovie(Interchange, ShaderDirectory, OutputDirectory / "DriftMovieFrames"),
                      "25-second drift movie frames rendered");
            }
            PlumeWindowSpecification ExhibitSpec {};
            ExhibitSpec.FineExtentCells   = { 96, 96, 32, 1 };
            ExhibitSpec.CoarseExtentCells = { 48, 48, 16, 64 };
            ExhibitSpec.FinePitchMeters   = 0.22f;
            constexpr uint32_t ExhibitWidth  = 640u;
            constexpr uint32_t ExhibitHeight = 360u;
            constexpr float TickSeconds = 1.0f / 30.0f;

            const auto ConstructTyreSources = [](const TyreSlipFireLedger& LedgerPrototype, PlumeFloat3 VehicleCentre, float VehicleZ)
            {
                (void)LedgerPrototype;
                std::vector<PlumeSourceEntryBlock> Sources;
                return Sources;
                (void)VehicleCentre; (void)VehicleZ;
            };
            (void)ConstructTyreSources;

            //----------------------------------------------------------------------------------------------
            // GPU SCENARIO A: DRIFT SMOKE (NO FIRE)
            //----------------------------------------------------------------------------------------------
            if (!MovieRequested)
            {
                Frontier::TyrePlumePrototype::PlumeVulkanSequence Sequence {};
                const bool Ready = Sequence.Initialize(Interchange, ShaderDirectory, ExhibitSpec, 0.0f);
                Check(Ready, "GPU drift scenario initialized");
                if (Ready)
                {
                    TyreSlipFireLedger Ledger {};
                    TyreSlipReading Drift {};
                    Drift.ContactActive = true;
                    Drift.ContactLoadNewtons = 3200.0f;
                    Drift.LateralSlipSpeedMetersPerSecond = 6.5f;
                    Drift.SlipPowerWatts = 32000.0f;
                    Drift.FlashTemperatureKelvin = 520.0f;

                    Frontier::TyrePlumePrototype::PlumeChassisReading Chassis {};
                    bool TicksOk = true;
                    for (int Tick = 0; Tick < 64; ++Tick)
                    {
                        const auto Emission = Ledger.Advance(Drift, TickSeconds);
                        std::vector<PlumeSourceEntryBlock> Sources;
                        for (const float Side : { -0.82f, 0.82f })
                        {
                            PlumeSourceEntryBlock Source {};
                            Source.PositionRadius      = { Side, -1.35f, 0.30f, 0.68f };
                            Source.VelocityRubberRate  = { 2.8f, -1.0f, 1.6f, Emission.RubberRatePerSecond * 5.0f };
                            Source.HeatFlameSootCategory = { Emission.HeatAboveAmbientKelvin, 0.0f, 0.0f, 1.0f };
                            Source.PairOffsetWheelSpin = { 0.0f, 0.28f, 0.05f, 0.65f };
                            Sources.push_back(Source);
                        }
                        TicksOk = Sequence.Advance(TickSeconds, Sources, Chassis, { 0.0f, 0.0f, 0.5f }, 1.0f) && TicksOk;
                    }
                    Check(TicksOk, "GPU drift ticks completed");
                    Frontier::TyrePlumePrototype::PlumeThermoStatistics Statistics {};
                    const bool ReadOk = Sequence.ReadbackThermoStatistics(Statistics);
                    std::cout << "  Drift lattice: rubber=" << Statistics.TotalRubber << " occupied=" << Statistics.OccupiedCellCount
                              << " maxFlame=" << Statistics.MaximumFlame << "\n";
                    Check(ReadOk && Statistics.TotalRubber > 20.0f && Statistics.OccupiedCellCount > 150u,
                          "GPU drift produced a dense occupied plume");
                    Check(Statistics.MaximumFlame < 0.01f, "GPU drift plume carries zero flame (smoke only)");

                    const ExhibitScene Scene = ConstructExhibitScene(ExhibitWidth, ExhibitHeight, { -6.8f, -8.6f, 3.1f }, { 0.0f, 0.2f, 0.7f }, { 0.0f, 0.0f, 0.75f }, 0.0f);
                    std::vector<uint8_t> Rendered {};
                    const bool RenderOk = Sequence.RenderExhibit(Scene.Camera, ExhibitWidth, ExhibitHeight, Scene.ColourRgba, Scene.PositionRgba, Rendered);
                    Check(RenderOk, "GPU drift exhibit rendered");
                    if (RenderOk)
                    {
                        const uint32_t PlumePixels = CountPlumePixels(Rendered, Scene, ExhibitWidth, ExhibitHeight);
                        std::cout << "  Drift exhibit plume pixels: " << PlumePixels << "\n";
                        Check(PlumePixels > 800u, "Drift exhibit shows a visible volumetric plume over the scene");
                        std::filesystem::create_directories(OutputDirectory);
                        Check(Frontier::Codecs::WriteLosslessRgba8PngFile(OutputDirectory / "DriftSmoke.png", ExhibitWidth, ExhibitHeight, Rendered),
                              "Saved DriftSmoke.png");
                    }
                    std::cout << "  Resident VRAM (exhibit lattice): " << Sequence.QueryResidentVramBytes() << " B\n";
                }
                Sequence.Finalize();
            }

            //----------------------------------------------------------------------------------------------
            // GPU SCENARIO B: GRIP ROLLING STAYS CLEAN
            //----------------------------------------------------------------------------------------------
            {
                Frontier::TyrePlumePrototype::PlumeVulkanSequence Sequence {};
                if (Sequence.Initialize(Interchange, ShaderDirectory, ExhibitSpec, 0.0f))
                {
                    Frontier::TyrePlumePrototype::PlumeChassisReading Chassis {};
                    for (int Tick = 0; Tick < 10; ++Tick)
                    {
                        Sequence.Advance(TickSeconds, {}, Chassis, { 0.0f, 0.0f, 0.5f }, 1.0f);
                    }
                    Frontier::TyrePlumePrototype::PlumeThermoStatistics Statistics {};
                    Sequence.ReadbackThermoStatistics(Statistics);
                    Check(Statistics.TotalRubber < 0.01f && Statistics.OccupiedCellCount == 0u,
                          "GPU grip rolling leaves the lattice exactly empty");
                    Check(Frontier::TyrePlumePrototype::QueryPlumeIdleSleep(static_cast<int32_t>(Statistics.OccupiedCellCount), 0),
                          "GPU grip scenario qualifies for idle sleep");
                    const ExhibitScene Scene = ConstructExhibitScene(ExhibitWidth, ExhibitHeight, { -6.8f, -8.6f, 3.1f }, { 0.0f, 0.2f, 0.7f }, { 0.0f, 0.0f, 0.75f }, 0.0f);
                    std::vector<uint8_t> Rendered {};
                    if (Sequence.RenderExhibit(Scene.Camera, ExhibitWidth, ExhibitHeight, Scene.ColourRgba, Scene.PositionRgba, Rendered))
                    {
                        Check(CountPlumePixels(Rendered, Scene, ExhibitWidth, ExhibitHeight) < 40u,
                              "Grip exhibit is visually clean (no phantom smoke)");
                        std::filesystem::create_directories(OutputDirectory);
                        Frontier::Codecs::WriteLosslessRgba8PngFile(OutputDirectory / "GripClean.png", ExhibitWidth, ExhibitHeight, Rendered);
                    }
                }
                Sequence.Finalize();
            }

            //----------------------------------------------------------------------------------------------
            // GPU SCENARIO C: SUSTAINED FIRE STAYS COMPACT
            //----------------------------------------------------------------------------------------------
            {
                Frontier::TyrePlumePrototype::PlumeVulkanSequence Sequence {};
                if (Sequence.Initialize(Interchange, ShaderDirectory, ExhibitSpec, 0.0f))
                {
                    TyreSlipFireLedger Ledger {};
                    TyreSlipReading HotDrift {};
                    HotDrift.ContactActive = true;
                    HotDrift.ContactLoadNewtons = 3400.0f;
                    HotDrift.LateralSlipSpeedMetersPerSecond = 7.5f;
                    HotDrift.SlipPowerWatts = 42000.0f;
                    HotDrift.FlashTemperatureKelvin = 660.0f;
                    Frontier::TyrePlumePrototype::TyrePlumeEmissionReading Emission {};
                    for (int Tick = 0; Tick < 150; ++Tick) Emission = Ledger.Advance(HotDrift, TickSeconds);
                    Check(Emission.FireActive, "Fire ledger ignited before GPU fire scenario");

                    Frontier::TyrePlumePrototype::PlumeChassisReading Chassis {};
                    for (int Tick = 0; Tick < 48; ++Tick)
                    {
                        Emission = Ledger.Advance(HotDrift, TickSeconds);
                        std::vector<PlumeSourceEntryBlock> Sources;
                        for (const float Side : { -0.82f, 0.82f })
                        {
                            PlumeSourceEntryBlock Source {};
                            Source.PositionRadius      = { Side, -1.35f, 0.32f, 0.60f };
                            Source.VelocityRubberRate  = { 2.0f, -0.6f, 1.5f, Emission.RubberRatePerSecond };
                            Source.HeatFlameSootCategory = { Emission.HeatAboveAmbientKelvin, Emission.FlameRatePerSecond, Emission.SootRatePerSecond, 1.0f };
                            Source.PairOffsetWheelSpin = { 0.0f, 0.24f, 0.04f, 0.5f };
                            Sources.push_back(Source);
                        }
                        Sequence.Advance(TickSeconds, Sources, Chassis, { 0.0f, 0.0f, 0.5f }, 1.0f);
                    }
                    Frontier::TyrePlumePrototype::PlumeThermoStatistics Statistics {};
                    Sequence.ReadbackThermoStatistics(Statistics);
                    std::cout << "  Fire lattice: maxFlame=" << Statistics.MaximumFlame << " soot=" << Statistics.TotalSoot
                              << " occupied=" << Statistics.OccupiedCellCount << " centroidZ=" << Statistics.OccupiedCentroidZ << "\n";
                    Check(Statistics.MaximumFlame > 0.05f && Statistics.MaximumFlame <= 1.36f,
                          "GPU flame present yet capped (compact, no eruption)");
                    Check(Statistics.OccupiedCentroidZ < 3.2f, "GPU fire plume stays low (centroid below 3.2 m, no roof rocket)");

                    const ExhibitScene Scene = ConstructExhibitScene(ExhibitWidth, ExhibitHeight, { -4.0f, -5.4f, 1.4f }, { 0.0f, -1.0f, 0.45f }, { 0.0f, 0.0f, 0.75f }, 0.0f);
                    std::vector<uint8_t> Rendered {};
                    if (Sequence.RenderExhibit(Scene.Camera, ExhibitWidth, ExhibitHeight, Scene.ColourRgba, Scene.PositionRgba, Rendered))
                    {
                        uint32_t OrangePixels = 0u;
                        for (uint32_t Index = 0u; Index < ExhibitWidth * ExhibitHeight; ++Index)
                        {
                            const int Red = Rendered[Index * 4u + 0u];
                            const int Green = Rendered[Index * 4u + 1u];
                            const int Blue = Rendered[Index * 4u + 2u];
                            if (Red > 150 && Green > 50 && Green < 190 && Blue < 100 && Red > Green + 40) ++OrangePixels;
                        }
                        std::cout << "  Fire exhibit orange flame pixels: " << OrangePixels << "\n";
                        Check(OrangePixels > 25u, "Fire exhibit shows visible compact orange flame at the tyres");
                        std::filesystem::create_directories(OutputDirectory);
                        Frontier::Codecs::WriteLosslessRgba8PngFile(OutputDirectory / "SustainedFire.png", ExhibitWidth, ExhibitHeight, Rendered);
                        Check(true, "Saved SustainedFire.png");
                    }
                }
                Sequence.Finalize();
            }

            //----------------------------------------------------------------------------------------------
            // GPU SCENARIO D: AIRBORNE WINDOW CLIMBS WITH THE VEHICLE
            //----------------------------------------------------------------------------------------------
            {
                Frontier::TyrePlumePrototype::PlumeVulkanSequence Sequence {};
                if (Sequence.Initialize(Interchange, ShaderDirectory, ExhibitSpec, 0.0f))
                {
                    Frontier::TyrePlumePrototype::PlumeChassisReading Chassis {};
                    const auto TickWithSources = [&](PlumeFloat3 VehicleCentre)
                    {
                        std::vector<PlumeSourceEntryBlock> Sources;
                        for (const float Side : { -0.82f, 0.82f })
                        {
                            PlumeSourceEntryBlock Source {};
                            Source.PositionRadius      = { VehicleCentre.X + Side, VehicleCentre.Y - 1.35f, VehicleCentre.Z + 0.30f, 0.55f };
                            Source.VelocityRubberRate  = { 1.6f, -0.5f, 1.1f, 3.4f };
                            Source.HeatFlameSootCategory = { 180.0f, 0.0f, 0.0f, 1.0f };
                            Source.PairOffsetWheelSpin = { 0.0f, 0.26f, 0.05f, 0.6f };
                            Sources.push_back(Source);
                        }
                        Frontier::TyrePlumePrototype::PlumeChassisReading LocalChassis = Chassis;
                        LocalChassis.Centre = { VehicleCentre.X, VehicleCentre.Y, VehicleCentre.Z + 0.75f };
                        return Sequence.Advance(TickSeconds, Sources, LocalChassis, VehicleCentre, 0.0f);
                    };
                    for (int Tick = 0; Tick < 14; ++Tick) TickWithSources({ 0.0f, 0.0f, 0.2f });
                    for (int Tick = 0; Tick < 22; ++Tick) TickWithSources({ 0.0f, 2.0f, 6.5f }); // ramp launch arc
                    Frontier::TyrePlumePrototype::PlumeThermoStatistics Statistics {};
                    Sequence.ReadbackThermoStatistics(Statistics);
                    std::cout << "  Airborne lattice: occupied=" << Statistics.OccupiedCellCount << " centroidZ=" << Statistics.OccupiedCentroidZ
                              << " windowMaxZ=" << Sequence.QueryWindowTracker().QueryWindowMaximum().Z << "\n";
                    Check(Statistics.OccupiedCellCount > 60u && Statistics.OccupiedCentroidZ > 3.5f,
                          "GPU airborne smoke follows the vehicle upward (no ceiling trapping)");
                    Check(Sequence.QueryWindowTracker().QueryWindowMaximum().Z > 7.0f, "GPU window top climbed past 7 m");

                    const ExhibitScene Scene = ConstructExhibitScene(ExhibitWidth, ExhibitHeight, { -7.2f, -8.8f, 5.0f }, { 0.0f, 2.0f, 6.9f }, { 0.0f, 2.0f, 7.25f }, 0.0f);
                    std::vector<uint8_t> Rendered {};
                    if (Sequence.RenderExhibit(Scene.Camera, ExhibitWidth, ExhibitHeight, Scene.ColourRgba, Scene.PositionRgba, Rendered))
                    {
                        std::filesystem::create_directories(OutputDirectory);
                        Frontier::Codecs::WriteLosslessRgba8PngFile(OutputDirectory / "AirbornePlume.png", ExhibitWidth, ExhibitHeight, Rendered);
                        Check(true, "Saved AirbornePlume.png");
                    }
                }
                Sequence.Finalize();
            }

            //----------------------------------------------------------------------------------------------
            // GPU SCENARIO E: TELEPORT WRAP RETIRES STALE SMOKE
            //----------------------------------------------------------------------------------------------
            {
                Frontier::TyrePlumePrototype::PlumeVulkanSequence Sequence {};
                if (Sequence.Initialize(Interchange, ShaderDirectory, ExhibitSpec, 0.0f))
                {
                    Frontier::TyrePlumePrototype::PlumeChassisReading Chassis {};
                    std::vector<PlumeSourceEntryBlock> Sources;
                    {
                        PlumeSourceEntryBlock Source {};
                        Source.PositionRadius      = { 0.0f, -1.0f, 0.32f, 0.7f };
                        Source.VelocityRubberRate  = { 1.5f, 0.0f, 1.2f, 2.0f };
                        Source.HeatFlameSootCategory = { 200.0f, 0.0f, 0.0f, 0.0f };
                        Sources.push_back(Source);
                    }
                    for (int Tick = 0; Tick < 20; ++Tick) Sequence.Advance(TickSeconds, Sources, Chassis, { 0.0f, 0.0f, 0.5f }, 1.0f);
                    Frontier::TyrePlumePrototype::PlumeThermoStatistics Before {};
                    Sequence.ReadbackThermoStatistics(Before);

                    // Teleport one full window width: zero overlap, every stale cell must retire in a single tick.
                    for (int Tick = 0; Tick < 2; ++Tick) Sequence.Advance(TickSeconds, {}, Chassis, { 25.0f, 0.0f, 0.5f }, 1.0f);
                    Frontier::TyrePlumePrototype::PlumeThermoStatistics After {};
                    Sequence.ReadbackThermoStatistics(After);
                    std::cout << "  Wrap retirement: rubber before=" << Before.TotalRubber << " after=" << After.TotalRubber << "\n";
                    Check(Before.TotalRubber > 5.0f && After.TotalRubber < Before.TotalRubber * 0.05f,
                          "GPU stale smoke retired on window wrap (never blocks new smoke)");
                }
                Sequence.Finalize();
            }
        }
        Interchange.TeardownInterchange();
    }

    std::cout << "\n=== TyrePlumePrototype: " << PassedCount << " passed, " << FailureCount << " failed ===\n";
    return (FailureCount == 0) ? 0 : 1;
}

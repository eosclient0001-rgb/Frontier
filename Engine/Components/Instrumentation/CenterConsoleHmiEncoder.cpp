/*============================================================================================================================================
                                                   CENTERCONSOLEHMIENCODER.CPP
============================================================================================================================================*/
// 🧩 Modular GPU primitive encoder for Surface 3: Frontier OS v3.7.2 ("Graphite") HMI & Interactive Application Suite

#include "Engine/Components/Instrumentation/CenterConsoleHmiEncoder.h"
#include "Engine/Components/Instrumentation/FrontierOsApps.h"
#include "Engine/Components/Instrumentation/InstrumentPrimitiveSoftwareRasterizer.h"

#include <algorithm>
#include <cmath>
#include <cstring>

namespace Frontier::Components::Instrumentation
{

void CenterConsoleHmiEncoder::Initialize() noexcept
{
    PageSlideMotion_.ResetToTarget(0.0f);
    ArcadeLaneMotion_.ResetToTarget(0.0f);
    SampleAccumSeconds_ = 0.0;
    RingSamples_.fill(0.0f);
    WaveformTexelsRgba8_.assign(static_cast<std::size_t>(WaveformSampleCount) * WaveformChannelCount * 4u, 0u);
    ClusterEncoderA_.Initialize();
    ClusterEncoderB_.Initialize();
    EnsureAssetsLoaded();
}

void CenterConsoleHmiEncoder::EnsureAssetsLoaded() noexcept
{
    if (AssetsAttempted_)
    {
        return;
    }
    AssetsAttempted_ = true;
    OsAtlas_.Initialize();
    Os3dScene_.Initialize();
}

void CenterConsoleHmiEncoder::AdvanceWaveformSamples(const VehicleInstrumentReading& Reading) noexcept
{
    if (WaveformTexelsRgba8_.size() != static_cast<std::size_t>(WaveformSampleCount) * WaveformChannelCount * 4u)
    {
        WaveformTexelsRgba8_.assign(static_cast<std::size_t>(WaveformSampleCount) * WaveformChannelCount * 4u, 0u);
    }

    SampleAccumSeconds_ += std::clamp(Reading.DeltaSeconds, 0.0f, 0.1f);
    if (SampleAccumSeconds_ < 0.032)
    {
        return;
    }
    SampleAccumSeconds_ = 0.0;

    const float S0 = std::clamp(Reading.SpeedKph / 320.0f, 0.0f, 1.0f);
    const float S1 = std::clamp(Reading.EngineRpm / std::max(1000.0f, Reading.MaximumRpm), 0.0f, 1.0f);
    const float S2 = std::clamp(std::fabs(Reading.LateralG) / 2.2f, 0.0f, 1.0f);
    const float S3 = std::clamp(Reading.Throttle01, 0.0f, 1.0f);
    const float Vals[4] = { S0, S1, S2, S3 };

    for (uint32_t Ch = 0u; Ch < WaveformChannelCount; ++Ch)
    {
        for (uint32_t Col = 0u; Col + 1u < WaveformSampleCount; ++Col)
        {
            RingSamples_[Ch * WaveformSampleCount + Col] = RingSamples_[Ch * WaveformSampleCount + Col + 1u];
        }
        RingSamples_[Ch * WaveformSampleCount + (WaveformSampleCount - 1u)] = Vals[Ch];
        for (uint32_t Col = 0u; Col < WaveformSampleCount; ++Col)
        {
            const uint8_t Q = static_cast<uint8_t>(std::clamp(std::lround(RingSamples_[Ch * WaveformSampleCount + Col] * 255.0f), 0l, 255l));
            const std::size_t Off = (static_cast<std::size_t>(Ch) * WaveformSampleCount + Col) * 4u;
            WaveformTexelsRgba8_[Off + 0u] = Q;
            WaveformTexelsRgba8_[Off + 1u] = Q;
            WaveformTexelsRgba8_[Off + 2u] = Q;
            WaveformTexelsRgba8_[Off + 3u] = 255u;
        }
    }
}

void CenterConsoleHmiEncoder::AdvanceApplicationTimeline(
    float                        DeltaSeconds,
    HmiInteractiveConfiguration& InOutConfiguration) noexcept
{
    InOutConfiguration.MarketDownloadProgress01 =
        std::clamp(InOutConfiguration.MarketDownloadProgress01 + DeltaSeconds * 0.25f, 0.0f, 1.0f);
}

void CenterConsoleHmiEncoder::AdvanceInteractiveRuntime(float DeltaSeconds) noexcept
{
    const float Dt = std::clamp(DeltaSeconds, 0.0f, 0.1f);
    if (Dt <= 0.0f) return;

    if (OsState_.ShellMode == FrontierOs::ShellLayerMode::Screensaver && !OsState_.ScreensaverPaused)
    {
        OsState_.ScreensaverTimeSec += Dt;
    }

    if (OsState_.ShellMode == FrontierOs::ShellLayerMode::AppWindow &&
        OsState_.Arcade.Playing && !OsState_.Arcade.Paused && !OsState_.Arcade.GameOver)
    {
        OsState_.Arcade.ElapsedSec += Dt;
        if (OsState_.ForegroundApp == FrontierOs::AppId::NeonDrift)
        {
            OsState_.Arcade.CarSpeed = std::min(198.0f, OsState_.Arcade.CarSpeed + 52.0f * Dt);
            const float PxSec = OsState_.Arcade.CarSpeed * 1.4f;
            OsState_.Arcade.CarX += std::cos(OsState_.Arcade.CarAngleRad) * PxSec * Dt;
            OsState_.Arcade.CarY += std::sin(OsState_.Arcade.CarAngleRad) * PxSec * Dt;
            if (OsState_.Arcade.CarX < 260.0f) { OsState_.Arcade.CarX = 260.0f; OsState_.Arcade.CarAngleRad += 0.9f * Dt; }
            if (OsState_.Arcade.CarX > 1680.0f) { OsState_.Arcade.CarX = 1680.0f; OsState_.Arcade.CarAngleRad += 0.9f * Dt; }
            if (OsState_.Arcade.CarY < 320.0f) { OsState_.Arcade.CarY = 320.0f; OsState_.Arcade.CarAngleRad += 0.9f * Dt; }
            if (OsState_.Arcade.CarY > 820.0f) { OsState_.Arcade.CarY = 820.0f; OsState_.Arcade.CarAngleRad -= 0.9f * Dt; }
            OsState_.Arcade.Score = static_cast<int32_t>(OsState_.Arcade.ElapsedSec * 100.0f);
            OsState_.Arcade.BestScore = std::max(OsState_.Arcade.BestScore, OsState_.Arcade.Score);
            if (OsState_.Arcade.ElapsedSec >= 25.0f * static_cast<float>(OsState_.Arcade.Lap))
            {
                OsState_.Arcade.Lap = std::min(3, OsState_.Arcade.Lap + 1);
            }
        }
        else if (OsState_.ForegroundApp == FrontierOs::AppId::LaneRush)
        {
            const float Speed = 380.0f + std::min(420.0f, OsState_.Arcade.DistanceM * 0.25f);
            OsState_.Arcade.DistanceM += (Speed * Dt) * 0.08f;
            OsState_.Arcade.Score = static_cast<int32_t>(OsState_.Arcade.DistanceM);
            OsState_.Arcade.BestScore = std::max(OsState_.Arcade.BestScore, OsState_.Arcade.Score);
            for (uint32_t T = 0u; T < 3u; ++T)
            {
                OsState_.Arcade.TrafficY[T] += Speed * Dt;
                if (OsState_.Arcade.TrafficY[T] > 1020.0f)
                {
                    OsState_.Arcade.TrafficY[T] = -180.0f - static_cast<float>(T) * 140.0f;
                    OsState_.Arcade.TrafficLane[T] = static_cast<uint8_t>((OsState_.Arcade.TrafficLane[T] + 1u + T) % 3u);
                }
                if (static_cast<int32_t>(OsState_.Arcade.TrafficLane[T]) == OsState_.Arcade.PlayerLane &&
                    OsState_.Arcade.TrafficY[T] + 148.0f > 700.0f &&
                    OsState_.Arcade.TrafficY[T] < 856.0f)
                {
                    OsState_.Arcade.GameOver = true;
                }
            }
        }
        else if (OsState_.ForegroundApp == FrontierOs::AppId::Breaker)
        {
            if (OsState_.Arcade.BallLaunched)
            {
                OsState_.Arcade.BallX += OsState_.Arcade.BallVx * Dt;
                OsState_.Arcade.BallY += OsState_.Arcade.BallVy * Dt;
                if (OsState_.Arcade.BallX <= 380.0f) { OsState_.Arcade.BallX = 380.0f; OsState_.Arcade.BallVx = std::fabs(OsState_.Arcade.BallVx); }
                if (OsState_.Arcade.BallX >= 1540.0f) { OsState_.Arcade.BallX = 1540.0f; OsState_.Arcade.BallVx = -std::fabs(OsState_.Arcade.BallVx); }
                if (OsState_.Arcade.BallY <= 185.0f) { OsState_.Arcade.BallY = 185.0f; OsState_.Arcade.BallVy = std::fabs(OsState_.Arcade.BallVy); }
                // Paddle collision
                if (OsState_.Arcade.BallVy > 0.0f &&
                    OsState_.Arcade.BallY >= 892.0f && OsState_.Arcade.BallY <= 926.0f &&
                    std::fabs(OsState_.Arcade.BallX - OsState_.Arcade.PaddleX) <= 88.0f)
                {
                    const float HitOff = (OsState_.Arcade.BallX - OsState_.Arcade.PaddleX) / 88.0f;
                    OsState_.Arcade.BallVx = HitOff * 420.0f;
                    OsState_.Arcade.BallVy = -std::max(260.0f, std::fabs(OsState_.Arcade.BallVy));
                    OsState_.Arcade.BallY  = 891.0f;
                }
                // Brick collision
                for (uint32_t R = 0u; R < 5u; ++R)
                {
                    for (uint32_t C = 0u; C < 10u; ++C)
                    {
                        const uint32_t Bit = R * 10u + C;
                        if ((OsState_.Arcade.BricksAlive & (1ull << Bit)) == 0ull) continue;
                        const float Bx = 410.0f + static_cast<float>(C) * 110.0f;
                        const float By = 250.0f + static_cast<float>(R) * 35.0f;
                        if (OsState_.Arcade.BallX + 10.0f >= Bx && OsState_.Arcade.BallX - 10.0f <= Bx + 102.0f &&
                            OsState_.Arcade.BallY + 10.0f >= By && OsState_.Arcade.BallY - 10.0f <= By + 28.0f)
                        {
                            OsState_.Arcade.BricksAlive &= ~(1ull << Bit);
                            OsState_.Arcade.BallVy = -OsState_.Arcade.BallVy;
                            OsState_.Arcade.Score += 50;
                            OsState_.Arcade.BestScore = std::max(OsState_.Arcade.BestScore, OsState_.Arcade.Score);
                            break;
                        }
                    }
                }
                if (OsState_.Arcade.BallY > 980.0f)
                {
                    OsState_.Arcade.GameOver = true;
                }
            }
            else
            {
                OsState_.Arcade.BallX = OsState_.Arcade.PaddleX;
                OsState_.Arcade.BallY = 890.0f;
            }
        }
    }
}

bool CenterConsoleHmiEncoder::QueryStudioViewportActive() const noexcept
{
    return (OsState_.ShellMode == FrontierOs::ShellLayerMode::Home &&
            OsState_.Settings.HomeWall == FrontierOs::HomeWallSource::Vehicle) ||
           (OsState_.ShellMode == FrontierOs::ShellLayerMode::AppWindow &&
            (OsState_.ForegroundApp == FrontierOs::AppId::Configurator ||
             OsState_.ForegroundApp == FrontierOs::AppId::Paint ||
             OsState_.ForegroundApp == FrontierOs::AppId::Lighting));
}

void CenterConsoleHmiEncoder::RefreshDynamicViewportIfNeeded(const HmiInteractiveConfiguration&, const ProceduralTypefaceSheet& Typeface) noexcept
{
    if (!OsAtlas_.QueryLoaded())
    {
        return;
    }

    const bool NeedScreensaver = (OsState_.ShellMode == FrontierOs::ShellLayerMode::Screensaver);
    const bool NeedCockpit = (OsState_.ShellMode == FrontierOs::ShellLayerMode::AppWindow &&
                              OsState_.ForegroundApp == FrontierOs::AppId::Cockpit);
    const bool Need3dVehicle =
        (OsState_.ShellMode == FrontierOs::ShellLayerMode::Home && OsState_.Settings.HomeWall == FrontierOs::HomeWallSource::Vehicle) ||
        (OsState_.ShellMode == FrontierOs::ShellLayerMode::AppWindow &&
         (OsState_.ForegroundApp == FrontierOs::AppId::Configurator ||
          OsState_.ForegroundApp == FrontierOs::AppId::Paint ||
          OsState_.ForegroundApp == FrontierOs::AppId::Lighting));

    if (!NeedScreensaver && !NeedCockpit && !Need3dVehicle)
    {
        return;
    }

    auto Mix = [](uint64_t H, uint64_t V) noexcept -> uint64_t { return (H ^ V) * 1099511628211ull; };
    uint64_t Sig = 14695981039346656037ull;
    Sig = Mix(Sig, NeedScreensaver ? 1ull : (NeedCockpit ? 3ull : 2ull));
    if (NeedScreensaver)
    {
        Sig = Mix(Sig, OsState_.Settings.ScreensaverScene);
        Sig = Mix(Sig, static_cast<uint64_t>(std::lround(OsState_.ScreensaverTimeSec * 100.0f)));
    }
    else if (NeedCockpit)
    {
        Sig = Mix(Sig, OsState_.SelectedClusterIdx);
        Sig = Mix(Sig, OsState_.CockpitDisplayTab ? 1ull : 0ull);
        Sig = Mix(Sig, OsState_.ClusterStartupSweep ? 1ull : 0ull);
    }
    else
    {
        const bool Xray = (OsState_.ForegroundApp == FrontierOs::AppId::Configurator) &&
                          (OsState_.ActiveTuneSection != FrontierOs::TuneSection::Overview || OsState_.TuneXrayEnabled);
        const bool Night = (OsState_.ForegroundApp == FrontierOs::AppId::Lighting);
        Sig = Mix(Sig, Xray ? 1ull : 0ull);
        Sig = Mix(Sig, Night ? 1ull : 0ull);
        Sig = Mix(Sig, static_cast<uint64_t>(OsState_.ForegroundApp));
        Sig = Mix(Sig, static_cast<uint64_t>(OsState_.ActiveTuneSection));
        Sig = Mix(Sig, static_cast<uint64_t>(OsState_.Tune.RideFrontMm + 100));
        Sig = Mix(Sig, static_cast<uint64_t>(std::lround(OsState_.CameraYawRad * 100.0f)));
        Sig = Mix(Sig, static_cast<uint64_t>(std::lround(OsState_.CameraPitchRad * 100.0f)));
        Sig = Mix(Sig, static_cast<uint64_t>(std::lround(OsState_.CameraZoom * 100.0f)));
        Sig = Mix(Sig, static_cast<uint64_t>(std::lround(OsState_.Paint.Body.Color.Red * 255.0f)));
        Sig = Mix(Sig, static_cast<uint64_t>(std::lround(OsState_.Paint.Body.Color.Green * 255.0f)));
        Sig = Mix(Sig, static_cast<uint64_t>(std::lround(OsState_.Paint.Body.Color.Blue * 255.0f)));
        Sig = Mix(Sig, static_cast<uint64_t>(OsState_.Paint.Body.Finish));
        Sig = Mix(Sig, static_cast<uint64_t>(OsState_.Lighting.HeadlampMode));
        Sig = Mix(Sig, OsState_.Lighting.TailLights ? 1ull : 0ull);
    }

    if (Sig == LastViewportSig_ && !ViewportScratchRgba8_.empty())
    {
        return;
    }
    LastViewportSig_ = Sig;

    if (NeedScreensaver)
    {
        FrontierOs::FrontierOs3dScene::RenderScreensaverRgba8(
            OsState_.Settings.ScreensaverScene,
            OsState_.ScreensaverTimeSec,
            FrontierOs::FrontierOsAtlas::ViewportSlotWidth,
            FrontierOs::FrontierOsAtlas::ViewportSlotHeight,
            ViewportScratchRgba8_);
    }
    else if (NeedCockpit)
    {
        constexpr uint32_t CW = 1280u, CH = 480u;
        const uint32_t Idx = std::min<uint32_t>(OsState_.SelectedClusterIdx, 4u);
        auto MakeReading = [&](float TimeSec, uint32_t ThemeIdx) -> VehicleInstrumentReading
        {
            const float MaxRpm = (ThemeIdx == 4u) ? 10000.0f : ((ThemeIdx == 3u) ? 9000.0f : 8500.0f);
            const float W = 0.5f - 0.5f * std::cos(TimeSec * 0.95f);
            const float Rpm = 850.0f + W * (MaxRpm - 1050.0f);
            const float Spd = W * 246.0f;
            const int32_t Gear = (Spd < 5.0f) ? 0 : std::min(7, 1 + static_cast<int32_t>(Spd / 38.0f));
            const float GLat = std::sin(TimeSec * 1.35f) * 0.88f;
            const float GLon = std::cos(TimeSec * 0.95f) * 0.52f;
            const float Thr  = std::max(0.05f, W);
            const float Brk  = std::max(0.0f, -std::sin(TimeSec * 0.95f) * 0.65f);
            const float Ratio = std::clamp(Rpm / MaxRpm, 0.0f, 1.0f);

            VehicleInstrumentReading R {};
            R.DeltaSeconds = 1.0f / 30.0f;
            R.ElapsedSeconds = TimeSec;
            R.EngineRpm = Rpm;
            R.RedlineRpm = MaxRpm * 0.85f;
            R.MaximumRpm = MaxRpm;
            R.SpeedKph = Spd;
            R.ActiveGear = Gear;
            R.TurboBoostBar = -0.25f + Ratio * 1.65f;
            R.EnginePowerKw = std::round(std::max(18.0f, 485.0f * std::pow(Ratio, 1.25f) * (0.45f + 0.55f * Thr)));
            R.EngineTorqueNm = std::round(std::max(95.0f, 720.0f * std::sin(std::min(1.0f, Ratio * 1.25f) * 3.14159265f * 0.72f) * (0.4f + 0.6f * Thr)));
            R.Throttle01 = Thr;
            R.Brake01 = Brk;
            R.SteeringNormalized = GLat * 0.25f;
            R.CoolantTempCelsius = 88.0f;
            R.OilTempCelsius = 94.0f;
            R.FuelFraction01 = 0.82f;
            R.EstimatedRangeKm = 376.0f;
            R.OdometerKm = 15874.2;
            R.LateralG = GLat;
            R.LongitudinalG = GLon;
            R.AeroDownforceNewtons = std::round(0.046f * Spd * Spd);
            return R;
        };

        // Sweep & transition cadence matching ref_app_cockpit_*.png
        static constexpr float kTimesB[5]   = { 0.175f, 0.45f, 0.90f, 1.30f, 1.65f };
        static constexpr float kTimesA[5]   = { 0.175f, 0.50f, 1.08f, 0.205f, 0.230f };
        static constexpr uint32_t kPrevA[5] = { 0u, 0u, 1u, 0u, 0u };
        static constexpr float kProg[5]     = { 0.00f, 0.42f, 0.25f, 0.14f, 0.19f };
        const float T = OsState_.CockpitDisplayTab ? 0.230f : kTimesB[Idx];

        auto RenderSlot = [&](InstrumentClusterEncoder& Enc, InstrumentPrimitiveBuffer& Buf, uint32_t ThemeIdx, float TimeSec, std::vector<uint8_t>& Out)
        {
            Enc.Initialize();
            Enc.SkipBootSequence();
            Buf.ConfigureSurface(CW, CH);
            HmiInteractiveConfiguration Cfg {};
            Cfg.ClusterTheme = static_cast<ClusterDesignTheme>(ThemeIdx);
            Cfg.DriveProfile = VehicleDriveProfile::Sport;
            Cfg.HudBrightness01 = 1.0f;
            const int Steps = 12;
            for (int Step = 0; Step < Steps; ++Step)
            {
                const float St = std::max(0.0f, TimeSec - static_cast<float>(Steps - 1 - Step) * (1.0f / 30.0f));
                const VehicleInstrumentReading R = MakeReading(St, ThemeIdx);
                Enc.EncodeSurface(Buf, Typeface, R, Cfg);
            }
            RasterizePrimitiveStreamReference(Buf, Typeface, WaveformTexelsRgba8_, { 0.0f, 0.0f, 0.0f, 0.0f }, Out);
        };

        RenderSlot(ClusterEncoderB_, ClusterBufB_, Idx, T, ClusterRgbaB_);
        std::vector<uint8_t> Full1280(static_cast<std::size_t>(CW) * CH * 4u, 255u);
        const bool HasTransition = (Idx >= 1u && !OsState_.CockpitDisplayTab);
        if (HasTransition)
        {
            RenderSlot(ClusterEncoderA_, ClusterBufA_, kPrevA[Idx], kTimesA[Idx], ClusterRgbaA_);
            static constexpr float kSeam[5][3] = {
                { 1.00f, 0.42f, 0.26f }, { 1.00f, 0.20f, 0.28f }, { 1.00f, 0.82f, 0.50f },
                { 0.26f, 0.60f, 1.00f }, { 0.62f, 0.90f, 1.00f }
            };
            const float SeamR = kSeam[Idx][0], SeamG = kSeam[Idx][1], SeamB = kSeam[Idx][2];
            const float Prog = kProg[Idx];
            const float Center = -1.25f + (1.25f - (-1.25f)) * Prog;
            const float AxisLen = std::hypot(1.0f, -0.42f);
            const float AxX = 1.0f / AxisLen, AxY = -0.42f / AxisLen;

            auto Fract = [](float X) noexcept -> float { return X - std::floor(X); };
            auto H21 = [&](float Px, float Py) noexcept -> float
            {
                float X = Fract(Px * 123.34f);
                float Y = Fract(Py * 456.21f);
                const float D = X * (X + 45.32f) + Y * (Y + 45.32f);
                return Fract((X + D) * (Y + D));
            };
            auto Vnoise = [&](float Px, float Py) noexcept -> float
            {
                const float Ix = std::floor(Px), Iy = std::floor(Py);
                const float Fx = Px - Ix, Fy = Py - Iy;
                const float Ux = Fx * Fx * (3.0f - 2.0f * Fx);
                const float Uy = Fy * Fy * (3.0f - 2.0f * Fy);
                const float A = H21(Ix, Iy), B = H21(Ix + 1.0f, Iy);
                const float C = H21(Ix, Iy + 1.0f), D = H21(Ix + 1.0f, Iy + 1.0f);
                return (A + (B - A) * Ux) + ((C + (D - C) * Ux) - (A + (B - A) * Ux)) * Uy;
            };
            auto Fbm = [&](float Px, float Py) noexcept -> float
            {
                float Amp = 0.5f, Sum = 0.0f;
                for (int I = 0; I < 5; ++I) { Sum += Amp * Vnoise(Px, Py); Px *= 2.03f; Py *= 2.03f; Amp *= 0.5f; }
                return Sum;
            };
            auto Smooth = [](float A, float B, float X) noexcept -> float
            {
                const float U = std::clamp((X - A) / (B - A), 0.0f, 1.0f);
                return U * U * (3.0f - 2.0f * U);
            };

            for (uint32_t Y = 0u; Y < CH; ++Y)
            {
                const float UvY = 1.0f - (static_cast<float>(Y) + 0.5f) / static_cast<float>(CH);
                const float PyN = (UvY * 2.0f - 1.0f) * (480.0f / 1280.0f);
                for (uint32_t X = 0u; X < CW; ++X)
                {
                    const float UvX = (static_cast<float>(X) + 0.5f) / static_cast<float>(CW);
                    const float PxN = UvX * 2.0f - 1.0f;

                    const float HxPx = UvX * (1280.0f / 22.0f), HxPy = UvY * (480.0f / 22.0f);
                    const float Rx = 1.0f, Ry = 1.7320508f, Hx = 0.5f, Hy = Ry * 0.5f;
                    auto ModF = [](float V, float M) noexcept -> float { return V - M * std::floor(V / M); };
                    const float Ax = ModF(HxPx, Rx) - Hx, Ay = ModF(HxPy, Ry) - Hy;
                    const float Bx = ModF(HxPx - Hx, Rx) - Hx, By = ModF(HxPy - Hy, Ry) - Hy;
                    const float Gx = (Ax * Ax + Ay * Ay < Bx * Bx + By * By) ? Ax : Bx;
                    const float Gy = (Ax * Ax + Ay * Ay < Bx * Bx + By * By) ? Ay : By;
                    const float CellHash = H21(std::floor((HxPx - Gx) * 10.0f), std::floor((HxPy - Gy) * 10.0f));
                    const float HexEdgeD = 0.5f - std::max(std::fabs(Gx) * 0.5f + std::fabs(Gy) * 0.8660254f, std::fabs(Gx));

                    const float Organic = (Fbm(UvX * 5.2f + T * 0.05f, UvY * 2.0f + T * 0.05f) - 0.5f) * 0.14f;
                    const float Front = PxN * AxX + PyN * AxY + Organic + (CellHash - 0.5f) * 0.08f - Center;
                    const float BlendB = 1.0f - Smooth(-0.032f, 0.032f, Front);
                    const float Seam = std::exp(-(Front * 28.0f) * (Front * 28.0f));
                    const float HexEdge = (1.0f - Smooth(0.015f, 0.085f, HexEdgeD * 2.0f)) * std::exp(-(Front * 15.0f) * (Front * 15.0f));

                    const std::size_t Off = (static_cast<std::size_t>(Y) * CW + X) * 4u;
                    auto BgComposite = [](const uint8_t* P, float& R, float& G, float& B) noexcept
                    {
                        const float Ta = static_cast<float>(P[3]) / 255.0f;
                        const float Inv = 1.0f - Ta;
                        R = 0.018f * Inv + static_cast<float>(P[0]) / 255.0f;
                        G = 0.020f * Inv + static_cast<float>(P[1]) / 255.0f;
                        B = 0.024f * Inv + static_cast<float>(P[2]) / 255.0f;
                    };
                    float Ar, Ag, Ab, Br, Bg, Bb;
                    BgComposite(&ClusterRgbaA_[Off], Ar, Ag, Ab);
                    BgComposite(&ClusterRgbaB_[Off], Br, Bg, Bb);

                    if (Front >= 0.0f)
                    {
                        const float Ahead = Smooth(0.32f, 0.0f, Front) * 0.55f;
                        const float Brush = Vnoise(UvX * 1100.0f, UvY * 18.0f);
                        const float Luma = 0.35f + 0.65f * ((Ar + Ag + Ab) * 0.333f) + 0.18f;
                        const float Tr = (0.40f + 0.22f * Brush) * Luma;
                        const float Tg = (0.43f + 0.22f * Brush) * Luma;
                        const float Tb = (0.47f + 0.23f * Brush) * Luma;
                        Ar += (Tr - Ar) * Ahead; Ag += (Tg - Ag) * Ahead; Ab += (Tb - Ab) * Ahead;
                    }
                    const float Behind = std::clamp(-Front / 0.36f, 0.0f, 1.0f);
                    const float Flake = Smooth(0.86f, 0.995f, H21(std::floor(UvX * 640.0f), std::floor(UvY * 240.0f)));
                    const float ObsR = 0.012f + 0.025f * (Flake + 0.35f * Seam);
                    const float ObsG = 0.016f + 0.055f * (Flake + 0.35f * Seam);
                    const float ObsB = 0.026f + 0.105f * (Flake + 0.35f * Seam);
                    const float Bblend = Smooth(0.0f, 1.0f, Behind);
                    Br = ObsR + (Br - ObsR) * Bblend;
                    Bg = ObsG + (Bg - ObsG) * Bblend;
                    Bb = ObsB + (Bb - ObsB) * Bblend;

                    const float GlowW = (Seam * 1.6f + HexEdge * 0.9f) * 0.42f;
                    const float Gr = (SeamR + (1.0f - SeamR) * (Seam * 0.78f)) * GlowW;
                    const float Gg = (SeamG + (1.0f - SeamG) * (Seam * 0.78f)) * GlowW;
                    const float Gb = (SeamB + (1.0f - SeamB) * (Seam * 0.78f)) * GlowW;

                    Full1280[Off + 0u] = static_cast<uint8_t>(std::clamp((Ar + (Br - Ar) * BlendB + Gr) * 255.0f, 0.0f, 255.0f));
                    Full1280[Off + 1u] = static_cast<uint8_t>(std::clamp((Ag + (Bg - Ag) * BlendB + Gg) * 255.0f, 0.0f, 255.0f));
                    Full1280[Off + 2u] = static_cast<uint8_t>(std::clamp((Ab + (Bb - Ab) * BlendB + Gb) * 255.0f, 0.0f, 255.0f));
                }
            }
        }
        else
        {
            for (std::size_t P = 0u; P < static_cast<std::size_t>(CW) * CH; ++P)
            {
                const std::size_t Off = P * 4u;
                const float Ta = static_cast<float>(ClusterRgbaB_[Off + 3u]) / 255.0f;
                const float Inv = 1.0f - Ta;
                Full1280[Off + 0u] = static_cast<uint8_t>(std::clamp((0.018f * Inv) * 255.0f + ClusterRgbaB_[Off + 0u], 0.0f, 255.0f));
                Full1280[Off + 1u] = static_cast<uint8_t>(std::clamp((0.020f * Inv) * 255.0f + ClusterRgbaB_[Off + 1u], 0.0f, 255.0f));
                Full1280[Off + 2u] = static_cast<uint8_t>(std::clamp((0.024f * Inv) * 255.0f + ClusterRgbaB_[Off + 2u], 0.0f, 255.0f));
            }
        }

        // Bilinear downsample 1280x480 -> top 960x360 of ViewportSlot (960x540)
        constexpr uint32_t VW = FrontierOs::FrontierOsAtlas::ViewportSlotWidth;
        constexpr uint32_t VH = FrontierOs::FrontierOsAtlas::ViewportSlotHeight;
        constexpr uint32_t OutH = 360u;
        ViewportScratchRgba8_.assign(static_cast<std::size_t>(VW) * VH * 4u, 0u);
        for (uint32_t Y = 0u; Y < OutH; ++Y)
        {
            const float Sy = (static_cast<float>(Y) + 0.5f) * (static_cast<float>(CH) / static_cast<float>(OutH)) - 0.5f;
            const int Y0 = std::clamp(static_cast<int>(std::floor(Sy)), 0, static_cast<int>(CH) - 1);
            const int Y1 = std::min(Y0 + 1, static_cast<int>(CH) - 1);
            const float Fy = std::clamp(Sy - static_cast<float>(Y0), 0.0f, 1.0f);
            for (uint32_t X = 0u; X < VW; ++X)
            {
                const float Sx = (static_cast<float>(X) + 0.5f) * (static_cast<float>(CW) / static_cast<float>(VW)) - 0.5f;
                const int X0 = std::clamp(static_cast<int>(std::floor(Sx)), 0, static_cast<int>(CW) - 1);
                const int X1 = std::min(X0 + 1, static_cast<int>(CW) - 1);
                const float Fx = std::clamp(Sx - static_cast<float>(X0), 0.0f, 1.0f);
                const std::size_t I00 = (static_cast<std::size_t>(Y0) * CW + X0) * 4u;
                const std::size_t I10 = (static_cast<std::size_t>(Y0) * CW + X1) * 4u;
                const std::size_t I01 = (static_cast<std::size_t>(Y1) * CW + X0) * 4u;
                const std::size_t I11 = (static_cast<std::size_t>(Y1) * CW + X1) * 4u;
                const std::size_t Dst = (static_cast<std::size_t>(Y) * VW + X) * 4u;
                for (uint32_t C = 0u; C < 3u; ++C)
                {
                    const float Top = Full1280[I00 + C] + (Full1280[I10 + C] - Full1280[I00 + C]) * Fx;
                    const float Bot = Full1280[I01 + C] + (Full1280[I11 + C] - Full1280[I01 + C]) * Fx;
                    ViewportScratchRgba8_[Dst + C] = static_cast<uint8_t>(std::clamp(Top + (Bot - Top) * Fy, 0.0f, 255.0f));
                }
                ViewportScratchRgba8_[Dst + 3u] = 255u;
            }
        }
    }
    else
    {
        const bool Xray = (OsState_.ForegroundApp == FrontierOs::AppId::Configurator) &&
                          (OsState_.ActiveTuneSection != FrontierOs::TuneSection::Overview || OsState_.TuneXrayEnabled);
        const bool Night = (OsState_.ForegroundApp == FrontierOs::AppId::Lighting);
        uint32_t Mask = 0u;
        switch (OsState_.ActiveTuneSection)
        {
            case FrontierOs::TuneSection::Suspension: Mask = (1u << 14u); break;                          // PART_SUSPENSION
            case FrontierOs::TuneSection::Drivetrain: Mask = (1u << 11u) | (1u << 12u) | (1u << 13u); break; // DRIVESHAFT|DIFF|AXLE
            case FrontierOs::TuneSection::Gearbox:    Mask = (1u << 10u); break;                          // PART_GEARBOX
            case FrontierOs::TuneSection::Tires:      Mask = (1u << 4u) | (1u << 5u); break;              // PART_TIRE | PART_RIM
            case FrontierOs::TuneSection::Brakes:     Mask = (1u << 15u) | (1u << 6u); break;             // PART_DISC | PART_CALIPER
            case FrontierOs::TuneSection::Aero:       Mask = (1u << 16u) | (1u << 3u); break;             // PART_WING | PART_ACCENT
            case FrontierOs::TuneSection::Engine:     Mask = (1u << 9u) | (1u << 18u) | (1u << 19u); break; // ENGINE|COOLING|EXHAUST
            default: break;
        }
        Os3dScene_.RenderVehicleViewportRgba8(
            OsState_,
            Xray,
            Night,
            Mask,
            FrontierOs::FrontierOsAtlas::ViewportSlotWidth,
            FrontierOs::FrontierOsAtlas::ViewportSlotHeight,
            ViewportScratchRgba8_);
    }

    OsAtlas_.UpdateLiveViewportSlot(
        ViewportScratchRgba8_,
        FrontierOs::FrontierOsAtlas::ViewportSlotWidth,
        FrontierOs::FrontierOsAtlas::ViewportSlotHeight);
}

void CenterConsoleHmiEncoder::EncodeSurface(
    InstrumentPrimitiveBuffer&         OutBuffer,
    const ProceduralTypefaceSheet&     Typeface,
    const VehicleInstrumentReading&    Reading,
    const HmiInteractiveConfiguration& Configuration)
{
    EnsureAssetsLoaded();
    RefreshDynamicViewportIfNeeded(Configuration, Typeface);

    LastWidthPx_  = std::max(1u, OutBuffer.QueryWidthPx());
    LastHeightPx_ = std::max(1u, OutBuffer.QueryHeightPx());
    OutBuffer.ResetEntries();
    HitRegions_.clear();
    OsHits_.clear();

    const float Scale = std::min(static_cast<float>(LastWidthPx_) / 1920.0f, static_cast<float>(LastHeightPx_) / 1080.0f);
    const FrontierOs::ThemePalette Palette = FrontierOs::ResolveThemePalette(
        OsState_.Settings.Theme,
        OsState_.Settings.Accent,
        OsState_.Settings.HighContrast);

    FrontierOs::UiContext Ctx {
        OutBuffer,
        Typeface,
        OsAtlas_,
        Palette,
        OsHits_,
        Scale,
        static_cast<float>(LastWidthPx_),
        static_cast<float>(LastHeightPx_),
    };

    using Mode = FrontierOs::ShellLayerMode;
    using App  = FrontierOs::AppId;

    if (OsState_.ShellMode == Mode::Boot)
    {
        FrontierOs::EncodeBootScreen(Ctx, 1.0f);
        return;
    }

    if (OsState_.ShellMode == Mode::Screensaver)
    {
        FrontierOs::DrawAtlasQuad(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, OsAtlas_.QueryLiveViewportUv());
        FrontierOs::EncodeScreensaverHud(Ctx, OsState_);
        return;
    }

    const bool OnApp = (OsState_.ShellMode == Mode::AppWindow ||
                        OsState_.ShellMode == Mode::Drawer ||
                        OsState_.ShellMode == Mode::Shade);

    if (OsState_.ShellMode == Mode::Lock)
    {
        FrontierOs::EncodeLockScreen(Ctx, OsState_, Reading);
        FrontierOs::EncodeStatusBar(Ctx, OsState_, Reading, false);
        FrontierOs::EncodeOverlays(Ctx, OsState_);
        return;
    }

    if (OsState_.ShellMode == Mode::Home)
    {
        FrontierOs::EncodeHomeScreen(Ctx, OsState_, Reading);
    }
    else if (OsState_.ShellMode == Mode::Overview)
    {
        FrontierOs::EncodeRecentsOverview(Ctx, OsState_);
    }
    else if (OsState_.ShellMode == Mode::Drawer)
    {
        FrontierOs::EncodeAppDrawer(Ctx, OsState_);
    }
    else if (OsState_.ShellMode == Mode::Shade)
    {
        FrontierOs::EncodeShadeControlCenter(Ctx, OsState_, Reading);
    }
    else if (OsState_.ShellMode == Mode::AppWindow)
    {
        switch (OsState_.ForegroundApp)
        {
            case App::Configurator: FrontierOs::EncodeAppTune(Ctx, OsState_, Reading); break;
            case App::Paint:        FrontierOs::EncodeAppPaint(Ctx, OsState_); break;
            case App::Lighting:     FrontierOs::EncodeAppLighting(Ctx, OsState_); break;
            case App::Telemetry:    FrontierOs::EncodeAppTelemetry(Ctx, OsState_, Reading); break;
            case App::Cockpit:      FrontierOs::EncodeAppCockpit(Ctx, OsState_, Reading); break;
            case App::Energy:       FrontierOs::EncodeAppEnergy(Ctx, OsState_, Reading); break;
            case App::Store:        FrontierOs::EncodeAppStore(Ctx, OsState_); break;
            case App::Settings:     FrontierOs::EncodeAppSettings(Ctx, OsState_); break;
            case App::Gallery:      FrontierOs::EncodeAppGallery(Ctx, OsState_); break;
            case App::Radio:        FrontierOs::EncodeAppRadio(Ctx, OsState_); break;
            case App::Messaging:    FrontierOs::EncodeAppMessaging(Ctx, OsState_); break;
            case App::Exchange:     FrontierOs::EncodeAppExchange(Ctx, OsState_); break;
            case App::Online:       FrontierOs::EncodeAppOnline(Ctx, OsState_); break;
            case App::Finance:      FrontierOs::EncodeAppFinance(Ctx, OsState_); break;
            case App::Newsstand:    FrontierOs::EncodeAppNewsstand(Ctx, OsState_); break;
            case App::NeonDrift:
            case App::LaneRush:
            case App::Breaker:
            case App::Tiles2048:    FrontierOs::EncodeAppArcadeGame(Ctx, OsState_, Configuration); break;
            default:                FrontierOs::EncodeHomeScreen(Ctx, OsState_, Reading); break;
        }
    }

    if (OsState_.ShellMode != Mode::Shade)
    {
        FrontierOs::EncodeStatusBar(Ctx, OsState_, Reading, OnApp);
        FrontierOs::EncodeNavBar(Ctx, OsState_, OnApp);
    }

    FrontierOs::EncodeOverlays(Ctx, OsState_);

    // Display brightness & Night light stage post-filter
    if (OsState_.Settings.NightLight)
    {
        FrontierOs::DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, { 1.0f, 0.55f, 0.16f, 0.12f });
    }
    if (OsState_.Settings.Brightness < 0.99f)
    {
        FrontierOs::DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, { 0.0f, 0.0f, 0.0f, 1.0f - std::clamp(OsState_.Settings.Brightness, 0.15f, 1.0f) });
    }
}

void CenterConsoleHmiEncoder::RouteOsCommand(uint32_t CommandId, int32_t Arg0, float LocalNormX, float LocalNormY, bool IsDrag) noexcept
{
    using Mode = FrontierOs::ShellLayerMode;
    using App  = FrontierOs::AppId;
    const float Nx = std::clamp(LocalNormX, 0.0f, 1.0f);
    const float Ny = std::clamp(LocalNormY, 0.0f, 1.0f);

    auto HsvToRgba = [](float H01, float S01, float V01) -> RgbaColor
    {
        const float H6 = std::fmod(std::clamp(H01, 0.0f, 1.0f), 1.0f) * 6.0f;
        const int   I  = static_cast<int>(H6) % 6;
        const float F  = H6 - std::floor(H6);
        const float P  = V01 * (1.0f - S01);
        const float Q  = V01 * (1.0f - F * S01);
        const float T  = V01 * (1.0f - (1.0f - F) * S01);
        switch (I)
        {
            case 0:  return { V01, T, P, 1.0f };
            case 1:  return { Q, V01, P, 1.0f };
            case 2:  return { P, V01, T, 1.0f };
            case 3:  return { P, Q, V01, 1.0f };
            case 4:  return { T, P, V01, 1.0f };
            default: return { V01, P, Q, 1.0f };
        }
    };

    auto ResetArcade = [&](App GameApp)
    {
        OsState_.Arcade = FrontierOs::ArcadeGameState {};
        OsState_.Arcade.Playing = true;
        OsState_.Arcade.BestScore = OsState_.Arcade.BestScore;
        if (GameApp == App::NeonDrift) { OsState_.Arcade.CarSpeed = 48.0f; }
    };

    auto Slide2048 = [&](int Dir)
    {
        auto& G = OsState_.Arcade.Grid2048;
        OsState_.Arcade.PrevGrid2048 = G;
        OsState_.Arcade.PrevScore2048 = OsState_.Arcade.Score;
        bool Moved = false;
        for (int Line = 0; Line < 4; ++Line)
        {
            uint16_t Vals[4] { 0, 0, 0, 0 };
            int Count = 0;
            for (int K = 0; K < 4; ++K)
            {
                const int R = (Dir == 0 || Dir == 1) ? Line : ((Dir == 2) ? K : (3 - K));
                const int C = (Dir == 2 || Dir == 3) ? Line : ((Dir == 0) ? K : (3 - K));
                const uint16_t V = G[static_cast<size_t>(R * 4 + C)];
                if (V != 0u) Vals[Count++] = V;
            }
            uint16_t Out[4] { 0, 0, 0, 0 };
            int Oi = 0;
            for (int K = 0; K < Count; ++K)
            {
                if (K + 1 < Count && Vals[K] == Vals[K + 1])
                {
                    const uint16_t Merged = static_cast<uint16_t>(Vals[K] * 2u);
                    Out[Oi++] = Merged;
                    OsState_.Arcade.Score += Merged;
                    OsState_.Arcade.BestScore = std::max(OsState_.Arcade.BestScore, OsState_.Arcade.Score);
                    ++K;
                }
                else
                {
                    Out[Oi++] = Vals[K];
                }
            }
            for (int K = 0; K < 4; ++K)
            {
                const int R = (Dir == 0 || Dir == 1) ? Line : ((Dir == 2) ? K : (3 - K));
                const int C = (Dir == 2 || Dir == 3) ? Line : ((Dir == 0) ? K : (3 - K));
                const size_t Idx = static_cast<size_t>(R * 4 + C);
                if (G[Idx] != Out[K]) Moved = true;
                G[Idx] = Out[K];
            }
        }
        if (Moved)
        {
            OsState_.Arcade.CanUndo2048 = true;
            std::vector<size_t> Empties;
            for (size_t I = 0u; I < 16u; ++I) { if (G[I] == 0u) Empties.push_back(I); }
            if (!Empties.empty())
            {
                const size_t Pick = Empties[(static_cast<size_t>(OsState_.Arcade.Score) + Empties.size() * 7u) % Empties.size()];
                G[Pick] = ((OsState_.Arcade.Score % 10) == 0) ? 4u : 2u;
            }
        }
    };

    if (IsDrag &&
        CommandId != 1210u && CommandId != 1211u &&
        !(CommandId >= 2050u && CommandId <= 2059u) &&
        CommandId != 2150u && CommandId != 2151u &&
        !(CommandId >= 2250u && CommandId <= 2252u) &&
        CommandId != 3806u)
    {
        return;
    }

    if (CommandId >= 1100u && CommandId < 1120u)
    {
        const App Target = static_cast<App>(CommandId - 1100u);
        OsState_.ForegroundApp = Target;
        OsState_.ShellMode = Mode::AppWindow;
        auto It = std::find(OsState_.RecentApps.begin(), OsState_.RecentApps.end(), Target);
        if (It != OsState_.RecentApps.end()) OsState_.RecentApps.erase(It);
        OsState_.RecentApps.insert(OsState_.RecentApps.begin(), Target);
        return;
    }
    if (CommandId >= 1220u && CommandId < 1229u)
    {
        OsState_.ForegroundApp = App::Settings;
        OsState_.ShellMode = Mode::AppWindow;
        OsState_.ActiveSettingsSection = static_cast<FrontierOs::SettingsSection>(CommandId - 1220u);
        return;
    }
    if (CommandId >= 1240u && CommandId < 1250u)
    {
        const std::size_t Idx = CommandId - 1240u;
        if (Idx < OsState_.Notifications.size()) OsState_.Notifications.erase(OsState_.Notifications.begin() + static_cast<std::ptrdiff_t>(Idx));
        return;
    }

    switch (CommandId)
    {
        case 1001u:
            OsState_.ShellMode = (OsState_.ShellMode == Mode::Shade) ? Mode::Home : Mode::Shade;
            break;
        case 1002u:
            OsState_.ShellMode = (OsState_.ShellMode == Mode::Drawer) ? Mode::Home : Mode::Drawer;
            break;
        case 1003u:
            OsState_.ShellMode = (OsState_.ShellMode == Mode::Overview) ? Mode::Home : Mode::Overview;
            break;
        case 1004u:
            OsState_.ShellMode = Mode::Home;
            break;
        case 1005u:
            if (OsState_.ShellMode == Mode::Shade || OsState_.ShellMode == Mode::Drawer ||
                OsState_.ShellMode == Mode::Overview || OsState_.ShellMode == Mode::Screensaver)
            {
                OsState_.ShellMode = (OsState_.ForegroundApp != App::None) ? Mode::AppWindow : Mode::Home;
            }
            else if (OsState_.ShellMode == Mode::AppWindow)
            {
                OsState_.ShellMode = Mode::Home;
                OsState_.ForegroundApp = App::None;
            }
            break;
        case 1006u:
            OsState_.ActiveOverlay = (OsState_.ActiveOverlay == FrontierOs::OverlayKind::HeadsUp)
                ? FrontierOs::OverlayKind::None
                : FrontierOs::OverlayKind::HeadsUp;
            break;
        case 1007u:
            OsState_.Settings.MasterVolume = std::clamp(OsState_.Settings.MasterVolume + static_cast<float>(Arg0) * 0.01f, 0.0f, 1.0f);
            OsState_.Settings.VolumeMuted = false;
            break;
        case 1008u:
            OsState_.Settings.VolumeMuted = !OsState_.Settings.VolumeMuted;
            break;
        case 1009u:
            OsState_.ShellMode = Mode::Home;
            break;
        case 1010u:
            OsState_.ShellMode = Mode::Lock;
            break;
        case 1201u: OsState_.Settings.WifiOn = !OsState_.Settings.WifiOn; break;
        case 1202u: OsState_.Settings.BluetoothOn = !OsState_.Settings.BluetoothOn; break;
        case 1203u: OsState_.Settings.DndEnabled = !OsState_.Settings.DndEnabled; break;
        case 1204u: OsState_.Settings.NightLight = !OsState_.Settings.NightLight; break;
        case 1205u: OsState_.Settings.LocationEnabled = !OsState_.Settings.LocationEnabled; break;
        case 1206u: OsState_.Settings.EcoMode = !OsState_.Settings.EcoMode; break;
        case 1207u: OsState_.Settings.SelfMicMuted = !OsState_.Settings.SelfMicMuted; break;
        case 1208u: OsState_.ShellMode = Mode::Screensaver; break;
        case 1209u: OsState_.Settings.Theme = (OsState_.Settings.Theme == FrontierOs::ThemeId::Day) ? FrontierOs::ThemeId::Graphite : FrontierOs::ThemeId::Day; break;
        case 1210u: OsState_.Settings.Brightness = std::clamp(0.15f + Nx * 0.85f, 0.15f, 1.0f); break;
        case 1211u: OsState_.Settings.MasterVolume = Nx; OsState_.Settings.VolumeMuted = false; break;
        case 1212u: OsState_.Settings.HomeWall = (OsState_.Settings.HomeWall == FrontierOs::HomeWallSource::Vehicle) ? FrontierOs::HomeWallSource::Solid : FrontierOs::HomeWallSource::Vehicle; break;
        case 1213u: OsState_.Settings.UiSounds = !OsState_.Settings.UiSounds; break;
        case 1214u: OsState_.Settings.HeadsUpEnabled = !OsState_.Settings.HeadsUpEnabled; break;
        case 1230u: OsState_.Notifications.clear(); break;
        case 1270u: OsState_.RecentApps.clear(); break;
        case 1280u:
        case 1281u: OsState_.ActiveOverlay = FrontierOs::OverlayKind::None; break;
        case 2001u: OsState_.TuneXrayEnabled = !OsState_.TuneXrayEnabled; break;
        case 2005u:
            // Cycle Track / Street / Drift preset setups
            if (OsState_.Tune.EngineMap < 2u) { OsState_.Tune.EngineMap = 2u; OsState_.Tune.AeroRearPct = 70; OsState_.Tune.TractionControl = 2; }
            else if (OsState_.Tune.EngineMap == 2u) { OsState_.Tune.EngineMap = 3u; OsState_.Tune.AeroRearPct = 20; OsState_.Tune.TractionControl = 0; }
            else { OsState_.Tune = FrontierOs::VehicleTuneConfig {}; }
            OsState_.PendingVehicleSync = true;
            break;
        case 2006u: OsState_.PendingVehicleSync = true; break;
        case 2007u: OsState_.TuneXrayEnabled = !OsState_.TuneXrayEnabled; break;
        case 2008u:
            if (OsState_.ForegroundApp == App::Paint) OsState_.Paint = FrontierOs::VehiclePaintConfig {};
            else OsState_.Tune = FrontierOs::VehicleTuneConfig {};
            OsState_.PendingVehicleSync = true;
            break;
        case 2009u:
        case 2109u: OsState_.PendingVehicleSync = true; break;
        case 2010u:
            OsState_.ActiveTuneSection = static_cast<FrontierOs::TuneSection>(Arg0);
            switch (OsState_.ActiveTuneSection)
            {
                case FrontierOs::TuneSection::Suspension:
                case FrontierOs::TuneSection::Tires:
                    OsState_.CameraYawRad = 3.14159f; OsState_.CameraPitchRad = 0.03f; OsState_.CameraZoom = 1.07f; break;
                case FrontierOs::TuneSection::Drivetrain:
                    OsState_.CameraYawRad = -1.5708f; OsState_.CameraPitchRad = 1.50f; OsState_.CameraZoom = 0.96f; break;
                case FrontierOs::TuneSection::Aero:
                    OsState_.CameraYawRad = -1.5708f; OsState_.CameraPitchRad = 0.10f; OsState_.CameraZoom = 1.12f; break;
                default:
                    OsState_.CameraYawRad = 2.3708f; OsState_.CameraPitchRad = 0.28f; OsState_.CameraZoom = 1.00f; break;
            }
            break;
        case 2020u:
        {
            static constexpr float kYaws[5]   = { 2.3708f, 3.14159f, 1.5708f, -1.5708f, -1.5708f };
            static constexpr float kPitch[5]  = { 0.28f,   0.03f,    0.08f,   0.10f,    1.50f };
            static constexpr float kZoom[5]   = { 1.00f,   1.07f,    1.12f,   1.12f,    0.96f };
            const int I = std::clamp(Arg0, 0, 4);
            OsState_.CameraYawRad = kYaws[I];
            OsState_.CameraPitchRad = kPitch[I];
            OsState_.CameraZoom = kZoom[I];
            break;
        }
        case 2033u: OsState_.Tune.RearWingEnabled = !OsState_.Tune.RearWingEnabled; OsState_.PendingVehicleSync = true; break;
        case 2034u: OsState_.Tune.GearCount = static_cast<uint8_t>(5 + std::clamp(Arg0, 0, 3)); OsState_.PendingVehicleSync = true; break;
        case 2035u: OsState_.Tune.ShiftMode = static_cast<uint8_t>(std::clamp(Arg0, 0, 2)); OsState_.PendingVehicleSync = true; break;
        case 2036u: OsState_.Tune.LaunchControl = !OsState_.Tune.LaunchControl; OsState_.PendingVehicleSync = true; break;
        case 2037u: OsState_.Tune.CarbonDiscs = (Arg0 != 0); OsState_.PendingVehicleSync = true; break;
        case 2038u: OsState_.Tune.DrivetrainLayout = static_cast<uint8_t>((Arg0 == 2) ? 0u : ((Arg0 == 1) ? 1u : 2u)); OsState_.PendingVehicleSync = true; break;
        case 2039u: OsState_.Tune.TireCompound = static_cast<uint8_t>(std::clamp(Arg0, 0, 4)); OsState_.PendingVehicleSync = true; break;
        case 2040u: OsState_.Tune.EngineMap = static_cast<uint8_t>(std::clamp(Arg0, 0, 3)); OsState_.PendingVehicleSync = true; break;
        case 2041u: OsState_.Tune.ManualGearbox = (Arg0 != 0); OsState_.PendingVehicleSync = true; break;
        case 2050u: OsState_.Tune.RideFrontMm = static_cast<int32_t>(std::lround(-25.0f + Nx * 50.0f)); OsState_.PendingVehicleSync = true; break;
        case 2051u: OsState_.Tune.RideRearMm = static_cast<int32_t>(std::lround(-25.0f + Nx * 50.0f)); OsState_.PendingVehicleSync = true; break;
        case 2052u: OsState_.Tune.FrontSplitPct = static_cast<int32_t>(std::lround(10.0f + Nx * 50.0f)); OsState_.PendingVehicleSync = true; break;
        case 2053u: OsState_.Tune.AeroRearPct = static_cast<int32_t>(std::lround(Nx * 100.0f)); OsState_.PendingVehicleSync = true; break;
        case 2054u: OsState_.Tune.AeroFrontPct = static_cast<int32_t>(std::lround(Nx * 100.0f)); OsState_.PendingVehicleSync = true; break;
        case 2055u: OsState_.Tune.BrakeBiasPct = static_cast<int32_t>(std::lround(45.0f + Nx * 33.0f)); OsState_.PendingVehicleSync = true; break;
        case 2056u: OsState_.Tune.BrakePressurePct = static_cast<int32_t>(std::lround(50.0f + Nx * 50.0f)); OsState_.PendingVehicleSync = true; break;
        case 2057u: OsState_.Tune.BoostBar = 0.60f + Nx * 1.20f; OsState_.PendingVehicleSync = true; break;
        case 2058u: OsState_.Tune.RevLimitRpm = static_cast<int32_t>(std::lround((6500.0f + Nx * 2500.0f) / 100.0f)) * 100; OsState_.PendingVehicleSync = true; break;
        case 2059u: OsState_.Tune.TractionControl = static_cast<int32_t>(std::lround(Nx * 10.0f)); OsState_.PendingVehicleSync = true; break;
        case 2101u: OsState_.ForegroundApp = App::Configurator; OsState_.ShellMode = Mode::AppWindow; break;
        case 2110u: OsState_.ActivePaintSection = static_cast<FrontierOs::PaintSection>(Arg0); break;
        case 2120u: OsState_.Paint.ActiveZone = static_cast<FrontierOs::PaintZone>(Arg0); break;
        case 2135u: OsState_.ForegroundApp = App::Store; OsState_.ActiveStoreSection = FrontierOs::StoreSection::Featured; OsState_.ShellMode = Mode::AppWindow; break;
        case 2130u:
        {
            static constexpr RgbaColor kSw[20] = {
                { 0.95f, 0.96f, 0.98f, 1.0f }, { 0.72f, 0.75f, 0.79f, 1.0f }, { 0.42f, 0.45f, 0.49f, 1.0f }, { 0.22f, 0.24f, 0.27f, 1.0f }, { 0.08f, 0.09f, 0.11f, 1.0f },
                { 0.92f, 0.18f, 0.28f, 1.0f }, { 0.68f, 0.14f, 0.20f, 1.0f }, { 0.98f, 0.44f, 0.14f, 1.0f }, { 0.98f, 0.68f, 0.14f, 1.0f }, { 0.98f, 0.88f, 0.28f, 1.0f },
                { 0.64f, 0.88f, 0.16f, 1.0f }, { 0.28f, 0.86f, 0.56f, 1.0f }, { 0.14f, 0.66f, 0.42f, 1.0f }, { 0.22f, 0.72f, 0.96f, 1.0f }, { 0.14f, 0.44f, 0.94f, 1.0f },
                { 0.14f, 0.22f, 0.56f, 1.0f }, { 0.56f, 0.42f, 0.96f, 1.0f }, { 0.86f, 0.34f, 0.72f, 1.0f }, { 0.52f, 0.34f, 0.22f, 1.0f }, { 0.76f, 0.62f, 0.42f, 1.0f },
            };
            const int Idx = std::clamp(Arg0, 0, 19);
            if (OsState_.Paint.ActiveZone == FrontierOs::PaintZone::Calipers) OsState_.Paint.Calipers.Color = kSw[Idx];
            else if (OsState_.Paint.ActiveZone == FrontierOs::PaintZone::Rims) OsState_.Paint.Rims.Color = kSw[Idx];
            else if (OsState_.Paint.ActiveZone == FrontierOs::PaintZone::Roof) OsState_.Paint.Roof.Color = kSw[Idx];
            else if (OsState_.Paint.ActiveZone == FrontierOs::PaintZone::Accent) OsState_.Paint.Accent.Color = kSw[Idx];
            else OsState_.Paint.Body.Color = kSw[Idx];
            OsState_.PendingVehicleSync = true;
            break;
        }
        case 2140u: OsState_.Paint.Body.Finish = static_cast<FrontierOs::PaintFinish>(Arg0); OsState_.PendingVehicleSync = true; break;
        case 2150u:
            OsState_.PaintSat01 = Nx;
            OsState_.PaintVal01 = 1.0f - Ny;
            OsState_.Paint.Body.Color = HsvToRgba(OsState_.PaintHue01, OsState_.PaintSat01, OsState_.PaintVal01);
            OsState_.PendingVehicleSync = true;
            break;
        case 2151u:
            OsState_.PaintHue01 = Nx;
            OsState_.Paint.Body.Color = HsvToRgba(OsState_.PaintHue01, OsState_.PaintSat01, OsState_.PaintVal01);
            OsState_.PendingVehicleSync = true;
            break;
        case 2201u:
            OsState_.Lighting = FrontierOs::VehicleLightingConfig {};
            OsState_.LightingBrightness = 1.0f;
            OsState_.LightingKelvin = 5600;
            OsState_.LightingLevel = 0;
            OsState_.PendingVehicleSync = true;
            break;
        case 2210u: OsState_.ActiveLightingSection = static_cast<FrontierOs::LightingSection>(Arg0); break;
        case 2215u: OsState_.LightingZoneIdx = static_cast<uint8_t>(std::clamp(Arg0, 0, 6)); break;
        case 2220u:
            OsState_.Lighting.HeadlampMode = (Arg0 == 0) ? 2u : ((Arg0 == 1) ? 1u : 3u);
            OsState_.PendingVehicleSync = true;
            break;
        case 2221u: OsState_.Lighting.DrlSignature = !OsState_.Lighting.DrlSignature; OsState_.PendingVehicleSync = true; break;
        case 2222u: OsState_.Lighting.TailLights = !OsState_.Lighting.TailLights; OsState_.PendingVehicleSync = true; break;
        case 2223u: OsState_.Lighting.UnderglowOn = !OsState_.Lighting.UnderglowOn; OsState_.PendingVehicleSync = true; break;
        case 2224u: OsState_.Lighting.AmbientOn = !OsState_.Lighting.AmbientOn; OsState_.PendingVehicleSync = true; break;
        case 2225u:
            OsState_.Lighting.HeadlampMode = (OsState_.Lighting.HeadlampMode > 0u) ? 0u : 2u;
            OsState_.PendingVehicleSync = true;
            break;
        case 2230u:
            // Lighting scenes: 0=Night drive, 1=Track, 2=Lounge, 3=Show, 4=Stealth, 5=Welcome
            OsState_.Lighting.HeadlampMode = (Arg0 == 4) ? 0u : ((Arg0 == 1 || Arg0 == 3) ? 3u : 2u);
            OsState_.Lighting.UnderglowOn  = (Arg0 == 2 || Arg0 == 3 || Arg0 == 5);
            OsState_.LightingBrightness    = (Arg0 == 4) ? 0.25f : 1.0f;
            OsState_.PendingVehicleSync    = true;
            break;
        case 2250u:
        {
            const float Dx = Nx - 0.5f;
            const float Dy = Ny - 0.5f;
            float AngDeg = std::atan2(Dy, Dx) * (180.0f / 3.14159265f);
            if (AngDeg < 0.0f) AngDeg += 360.0f;
            float Rel = AngDeg - 135.0f;
            if (Rel < 0.0f) Rel += 360.0f;
            if (Rel > 315.0f) Rel = 0.0f;
            OsState_.LightingBrightness = std::clamp(Rel / 270.0f, 0.0f, 1.0f);
            OsState_.PendingVehicleSync = true;
            break;
        }
        case 2251u: OsState_.LightingKelvin = static_cast<int32_t>(std::lround(3000.0f + Nx * 4000.0f)); break;
        case 2252u: OsState_.LightingLevel  = static_cast<int32_t>(std::lround(-3.0f + Nx * 6.0f)); break;
        case 2301u: OsState_.TestDriveActive = !OsState_.TestDriveActive; break;
        case 2310u: OsState_.ActiveTelemetrySection = static_cast<FrontierOs::TelemetrySection>(Arg0); break;
        case 2401u: OsState_.ClusterStartupSweep = !OsState_.ClusterStartupSweep; break;
        case 2402u: OsState_.ClusterDriveAccents = !OsState_.ClusterDriveAccents; break;
        case 2403u: OsState_.CockpitDisplayTab = (Arg0 != 0); break;
        case 2404u:
        {
            static constexpr uint32_t kPrices[5] = { 0u, 540u, 1600u, 420u, 2200u };
            const uint32_t Idx = std::min<uint32_t>(OsState_.SelectedClusterIdx, 4u);
            if ((OsState_.OwnedClusterMask & (1u << Idx)) == 0u)
            {
                if (OsState_.EpiccoinBalance >= kPrices[Idx])
                {
                    OsState_.EpiccoinBalance -= kPrices[Idx];
                    OsState_.OwnedClusterMask |= (1u << Idx);
                    OsState_.EquippedClusterIdx = static_cast<uint8_t>(Idx);
                    OsState_.PendingVehicleSync = true;
                }
            }
            else
            {
                OsState_.EquippedClusterIdx = static_cast<uint8_t>(Idx);
                OsState_.PendingVehicleSync = true;
            }
            break;
        }
        case 2410u: OsState_.SelectedClusterIdx = static_cast<uint8_t>(std::clamp(Arg0, 0, 4)); break;
        case 2510u: OsState_.ActiveEnergySection = static_cast<FrontierOs::EnergySection>(Arg0); break;
        case 2520u: OsState_.PowertrainKind = static_cast<uint8_t>(std::clamp(Arg0, 0, 3)); break;
        case 3010u: OsState_.ActiveStoreSection = static_cast<FrontierOs::StoreSection>(Arg0); break;
        case 3020u:
        {
            const uint32_t Idx = static_cast<uint32_t>(std::clamp(Arg0, 0, 4));
            const uint32_t Bit = (1u << Idx);
            if ((OsState_.InstalledAppsMask & Bit) == 0u)
            {
                const uint32_t Price = (Idx == 0u) ? 2400u : 1200u;
                if (OsState_.EpiccoinBalance >= Price)
                {
                    OsState_.EpiccoinBalance -= Price;
                    OsState_.InstalledAppsMask |= Bit;
                }
            }
            else
            {
                static constexpr App kGames[4] = { App::NeonDrift, App::LaneRush, App::Breaker, App::Tiles2048 };
                OsState_.ForegroundApp = kGames[(Idx == 0u) ? 0u : ((Idx - 1u) % 4u)];
                OsState_.ShellMode = Mode::AppWindow;
            }
            break;
        }
        case 3030u: OsState_.ForegroundApp = App::Newsstand; OsState_.ShellMode = Mode::AppWindow; break;
        case 3040u: OsState_.InstalledAppsMask |= (1u << (10u + std::clamp(Arg0, 0, 7))); break;
        case 3110u: OsState_.ActiveSettingsSection = static_cast<FrontierOs::SettingsSection>(Arg0); break;
        case 3120u: OsState_.Settings.SignedIn = !OsState_.Settings.SignedIn; break;
        case 3121u: OsState_.Settings.OnlineServices = !OsState_.Settings.OnlineServices; break;
        case 3122u: OsState_.Settings.CloudSave = !OsState_.Settings.CloudSave; break;
        case 3123u: OsState_.Settings.Crossplay = !OsState_.Settings.Crossplay; break;
        case 3124u: OsState_.Settings.AppearOffline = !OsState_.Settings.AppearOffline; break;
        case 3130u: OsState_.Settings.Theme = static_cast<FrontierOs::ThemeId>(std::clamp(Arg0, 0, 2)); break;
        case 3135u: OsState_.Settings.Accent = static_cast<FrontierOs::AccentId>(std::clamp(Arg0, 0, 6)); break;
        case 3140u: OsState_.Settings.Clock24h = !OsState_.Settings.Clock24h; break;
        case 3141u: OsState_.Settings.MphUnits = !OsState_.Settings.MphUnits; break;
        case 3142u: OsState_.Settings.FahrenheitUnits = !OsState_.Settings.FahrenheitUnits; break;
        case 3201u: OsState_.SelectedGalleryIdx = static_cast<uint8_t>((OsState_.SelectedGalleryIdx + 1u) % 8u); break;
        case 3210u: OsState_.SelectedGalleryIdx = static_cast<uint8_t>(std::clamp(Arg0, 0, 7)); break;
        case 3310u: OsState_.SelectedRadioChan = static_cast<uint8_t>(std::clamp(Arg0, 0, 3)); break;
        case 3410u:
            OsState_.SelectedChatIdx = static_cast<uint8_t>(std::clamp(Arg0, 0, 4));
            OsState_.SelectedChatThread = static_cast<uint8_t>(std::clamp(Arg0, 0, 9));
            break;
        case 3430u:
        {
            static constexpr const char* kReacts[6] = { "Confirmed!", "Love this setup", "Track star!", "On fire!", "Pit ready", "Flag green" };
            if (OsState_.ExtraChatMessages.size() >= 5u) OsState_.ExtraChatMessages.erase(OsState_.ExtraChatMessages.begin());
            OsState_.ExtraChatMessages.emplace_back(kReacts[std::clamp(Arg0, 0, 5)]);
            break;
        }
        case 3431u:
            if (OsState_.ExtraChatMessages.size() >= 5u) OsState_.ExtraChatMessages.erase(OsState_.ExtraChatMessages.begin());
            OsState_.ExtraChatMessages.emplace_back("Copy that — see you on grid!");
            break;
        case 3432u:
            if (OsState_.ExtraChatMessages.size() >= 5u) OsState_.ExtraChatMessages.erase(OsState_.ExtraChatMessages.begin());
            OsState_.ExtraChatMessages.emplace_back("Sounds great!");
            break;
        case 3510u: OsState_.ActiveExchangeSection = static_cast<FrontierOs::ExchangeSection>(Arg0); break;
        case 3520u:
        {
            const double BalArr[4] = {
                OsState_.CreditsBalance,
                static_cast<double>(OsState_.EpiccoinBalance),
                OsState_.PigmentBalance,
                OsState_.VoltcoinBalance
            };
            const double Bal = BalArr[std::min<uint32_t>(OsState_.ExchangeSellIdx, 3u)];
            if (Arg0 == 4) OsState_.ExchangeAmountStr = "0";
            else
            {
                static constexpr double kMult[4] = { 0.25, 0.50, 0.75, 1.00 };
                const uint32_t Amt = static_cast<uint32_t>(std::floor(Bal * kMult[std::clamp(Arg0, 0, 3)]));
                OsState_.ExchangeAmountStr = std::to_string(Amt);
            }
            break;
        }
        case 3521u:
        {
            static constexpr const char* kKeys[12] = { "1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "<" };
            const int K = std::clamp(Arg0, 0, 11);
            if (K == 11)
            {
                if (OsState_.ExchangeAmountStr.size() <= 1u) OsState_.ExchangeAmountStr = "0";
                else OsState_.ExchangeAmountStr.pop_back();
            }
            else if (K == 9)
            {
                if (OsState_.ExchangeAmountStr.find('.') == std::string::npos) OsState_.ExchangeAmountStr.push_back('.');
            }
            else if (OsState_.ExchangeAmountStr.size() < 9u)
            {
                if (OsState_.ExchangeAmountStr == "0") OsState_.ExchangeAmountStr = kKeys[K];
                else OsState_.ExchangeAmountStr += kKeys[K];
            }
            break;
        }
        case 3522u:
            std::swap(OsState_.ExchangeSellIdx, OsState_.ExchangeBuyIdx);
            break;
        case 3523u:
        {
            static constexpr double kRates[4] = { 1.0, 1.25, 3.40, 1.20 };
            const uint32_t S = std::min<uint32_t>(OsState_.ExchangeSellIdx, 3u);
            const uint32_t B = std::min<uint32_t>(OsState_.ExchangeBuyIdx, 3u);
            auto GetBal = [&](uint32_t Idx) -> double {
                return (Idx == 0u) ? OsState_.CreditsBalance :
                       (Idx == 1u) ? static_cast<double>(OsState_.EpiccoinBalance) :
                       (Idx == 2u) ? OsState_.PigmentBalance : OsState_.VoltcoinBalance;
            };
            auto AddBal = [&](uint32_t Idx, double Delta) {
                if (Idx == 0u) OsState_.CreditsBalance += Delta;
                else if (Idx == 1u) OsState_.EpiccoinBalance = static_cast<uint32_t>(std::max(0.0, static_cast<double>(OsState_.EpiccoinBalance) + Delta));
                else if (Idx == 2u) OsState_.PigmentBalance += Delta;
                else OsState_.VoltcoinBalance += Delta;
            };
            const double SellAmt = std::max(0.0, std::atof(OsState_.ExchangeAmountStr.c_str()));
            if (SellAmt > 0.0 && SellAmt <= GetBal(S) && S != B)
            {
                const double BuyAmt = (SellAmt * kRates[S]) / kRates[B];
                if (BuyAmt > 0.0)
                {
                    AddBal(S, -SellAmt);
                    AddBal(B, BuyAmt);
                    OsState_.ExchangeAmountStr = "0";
                }
            }
            break;
        }
        case 3610u: OsState_.ActiveOnlineSection = static_cast<FrontierOs::OnlineSection>(Arg0); break;
        case 3611u: OsState_.Online.Page = FrontierOs::OnlinePageKind::Start; break;
        case 3612u:
            if (OsState_.Online.Page == FrontierOs::OnlinePageKind::EosSignIn || OsState_.Online.Page == FrontierOs::OnlinePageKind::Consent)
            {
                OsState_.Online.Page = FrontierOs::OnlinePageKind::Start;
            }
            else if (OsState_.Online.Page == FrontierOs::OnlinePageKind::Lobbies ||
                     OsState_.Online.Page == FrontierOs::OnlinePageKind::CreateLobby ||
                     OsState_.Online.Page == FrontierOs::OnlinePageKind::LobbyRoom)
            {
                OsState_.Online.Page = FrontierOs::OnlinePageKind::PortalHome;
            }
            else
            {
                OsState_.ShellMode = Mode::Home;
                OsState_.ForegroundApp = App::None;
            }
            break;
        case 3613u:
            if (OsState_.Online.IdentityPhase == 5u) OsState_.Online.PendingSearchLobbies = true;
            break;
        case 3620u:
            OsState_.Online.SelectedBackend = static_cast<uint8_t>(std::clamp(Arg0, 0, 3));
            if (OsState_.Online.IdentityPhase == 5u)
            {
                OsState_.Online.Page = FrontierOs::OnlinePageKind::PortalHome;
                if (OsState_.Online.SelectedBackend == 1u) OsState_.Online.PendingBindPhoton = true;
            }
            else if (OsState_.Online.IdentityPhase == 4u)
            {
                OsState_.Online.Page = FrontierOs::OnlinePageKind::Consent;
            }
            else
            {
                OsState_.Online.Page = FrontierOs::OnlinePageKind::EosSignIn;
            }
            break;
        case 3622u:
            OsState_.Online.PendingSignInMethod = static_cast<int8_t>(std::clamp(Arg0, 0, 4));
            OsState_.Online.StatusText = (Arg0 == 4) ? "Signing in via Google (Xsolla)..." : "Signing in via EOS...";
            break;
        case 3625u: OsState_.Online.PendingConsentChoice = 1; break;
        case 3626u: OsState_.Online.PendingConsentChoice = 2; OsState_.Online.Page = FrontierOs::OnlinePageKind::EosSignIn; break;
        case 3628u:
        {
            static constexpr FrontierOs::OnlinePageKind kTabs[4] = {
                FrontierOs::OnlinePageKind::PortalHome,
                FrontierOs::OnlinePageKind::Lobbies,
                FrontierOs::OnlinePageKind::CreateLobby,
                FrontierOs::OnlinePageKind::LobbyRoom
            };
            const int T = std::clamp(Arg0, 0, 3);
            OsState_.Online.Page = kTabs[T];
            if (T == 1 && OsState_.Online.IdentityPhase == 5u) OsState_.Online.PendingSearchLobbies = true;
            break;
        }
        case 3629u: OsState_.Online.PendingSignOut = true; OsState_.Online.Page = FrontierOs::OnlinePageKind::Start; break;
        case 3630u: OsState_.Online.PendingSearchLobbies = true; break;
        case 3631u: OsState_.Online.PendingJoinLobbyIdx = std::max(0, Arg0); break;
        case 3640u: OsState_.Online.DraftLevelIdx = static_cast<uint8_t>(std::clamp(Arg0, 0, 6)); break;
        case 3641u: OsState_.Online.DraftModeIdx = static_cast<uint8_t>(std::clamp(Arg0, 0, 3)); break;
        case 3642u: OsState_.Online.DraftMaxPlayers = static_cast<uint32_t>(std::clamp(static_cast<int>(OsState_.Online.DraftMaxPlayers) + Arg0, 2, 16)); break;
        case 3643u: OsState_.Online.PendingCreateLobby = true; break;
        case 3650u: OsState_.Online.PendingBindPhoton = true; break;
        case 3651u: OsState_.Online.PendingStartSession = true; break;
        case 3652u: OsState_.Online.PendingLeaveLobby = true; OsState_.Online.Page = FrontierOs::OnlinePageKind::Lobbies; break;
        case 3653u: OsState_.Online.PendingLinkSecondary = true; break;
        case 3654u: OsState_.Online.PendingSyncProfile = true; break;
        case 3710u: OsState_.ActiveFinanceSection = static_cast<FrontierOs::FinanceSection>(Arg0); break;
        case 3720u: OsState_.CreditsBalance += 5000.0; break;
        case 3721u: OsState_.ForegroundApp = App::Exchange; OsState_.ShellMode = Mode::AppWindow; break;
        case 3801u:
            if (!OsState_.Arcade.Playing || OsState_.Arcade.GameOver) ResetArcade(OsState_.ForegroundApp);
            else OsState_.Arcade.Paused = false;
            break;
        case 3802u: ResetArcade(OsState_.ForegroundApp); break;
        case 3803u: if (OsState_.Arcade.Playing) OsState_.Arcade.Paused = !OsState_.Arcade.Paused; break;
        case 3804u:
            if (OsState_.Arcade.CanUndo2048)
            {
                OsState_.Arcade.Grid2048 = OsState_.Arcade.PrevGrid2048;
                OsState_.Arcade.Score = OsState_.Arcade.PrevScore2048;
                OsState_.Arcade.CanUndo2048 = false;
            }
            break;
        case 3805u: Slide2048(std::clamp(Arg0, 0, 3)); break;
        case 3806u:
            OsState_.Arcade.PaddleX = std::clamp(444.0f + Nx * 1032.0f, 444.0f, 1476.0f);
            if (!IsDrag) OsState_.Arcade.BallLaunched = true;
            break;
        case 3807u:
            OsState_.Arcade.PlayerLane = std::clamp(OsState_.Arcade.PlayerLane + Arg0, 0, 2);
            break;
        case 3808u:
            if (Arg0 == 0) OsState_.Arcade.CarAngleRad -= 0.42f;
            else if (Arg0 == 1) OsState_.Arcade.CarAngleRad += 0.42f;
            else OsState_.Arcade.CarSpeed = std::max(24.0f, OsState_.Arcade.CarSpeed - 35.0f);
            break;
        default:
            break;
    }
}

CenterConsoleHmiEncoder::FrontierOsHitResult CenterConsoleHmiEncoder::ResolveFrontierOsHit(float NormalizedU, float NormalizedV) const noexcept
{
    FrontierOsHitResult Out {};
    const float Px = std::clamp(NormalizedU, 0.0f, 1.0f) * static_cast<float>(LastWidthPx_);
    const float Py = std::clamp(NormalizedV, 0.0f, 1.0f) * static_cast<float>(LastHeightPx_);
    for (auto It = OsHits_.rbegin(); It != OsHits_.rend(); ++It)
    {
        if (Px >= It->X0 && Px <= It->X1 && Py >= It->Y0 && Py <= It->Y1)
        {
            Out.CommandId  = It->CommandId;
            Out.Arg0       = It->Arg0;
            Out.Arg1       = It->Arg1;
            const float W  = std::max(1.0f, It->X1 - It->X0);
            const float H  = std::max(1.0f, It->Y1 - It->Y0);
            Out.LocalNormX = std::clamp((Px - It->X0) / W, 0.0f, 1.0f);
            Out.LocalNormY = std::clamp((Py - It->Y0) / H, 0.0f, 1.0f);
            return Out;
        }
    }
    if (QueryStudioViewportActive())
    {
        Out.Inside3dViewport = (Px >= 360.0f && Px <= 1300.0f && Py >= 160.0f && Py <= 970.0f);
    }
    return Out;
}

bool CenterConsoleHmiEncoder::DispatchFrontierOsTap(float NormalizedU, float NormalizedV) noexcept
{
    const FrontierOsHitResult Hit = ResolveFrontierOsHit(NormalizedU, NormalizedV);
    if (Hit.CommandId != 0u)
    {
        RouteOsCommand(Hit.CommandId, Hit.Arg0, Hit.LocalNormX, Hit.LocalNormY, false);
        return true;
    }
    return false;
}

bool CenterConsoleHmiEncoder::ApplyFrontierOsPointer(float NormalizedU, float NormalizedV, bool IsPress, bool IsDrag) noexcept
{
    const float Px = std::clamp(NormalizedU, 0.0f, 1.0f) * static_cast<float>(LastWidthPx_);
    const float Py = std::clamp(NormalizedV, 0.0f, 1.0f) * static_cast<float>(LastHeightPx_);

    if (IsPress)
    {
        ActiveDragCmd_ = 0u;
        const FrontierOsHitResult Hit = ResolveFrontierOsHit(NormalizedU, NormalizedV);
        if (Hit.CommandId != 0u)
        {
            ActiveDragCmd_  = Hit.CommandId;
            ActiveDragArg0_ = Hit.Arg0;
            RouteOsCommand(Hit.CommandId, Hit.Arg0, Hit.LocalNormX, Hit.LocalNormY, false);
            return true;
        }
        return false;
    }

    if (IsDrag && ActiveDragCmd_ != 0u)
    {
        for (auto It = OsHits_.rbegin(); It != OsHits_.rend(); ++It)
        {
            if (It->CommandId == ActiveDragCmd_ && It->Arg0 == ActiveDragArg0_)
            {
                const float W  = std::max(1.0f, It->X1 - It->X0);
                const float H  = std::max(1.0f, It->Y1 - It->Y0);
                const float Nx = std::clamp((Px - It->X0) / W, 0.0f, 1.0f);
                const float Ny = std::clamp((Py - It->Y0) / H, 0.0f, 1.0f);
                RouteOsCommand(ActiveDragCmd_, ActiveDragArg0_, Nx, Ny, true);
                return true;
            }
        }
    }
    else if (!IsDrag)
    {
        ActiveDragCmd_ = 0u;
    }
    return false;
}

void CenterConsoleHmiEncoder::ApplyFrontierOsScroll(float, float, float DeltaYPx) noexcept
{
    OsState_.ScrollY = std::clamp(OsState_.ScrollY + DeltaYPx, 0.0f, 640.0f);
}

void CenterConsoleHmiEncoder::ApplyFrontierOsOrbitDrag(float DeltaU, float DeltaV) noexcept
{
    if (!QueryStudioViewportActive()) return;
    OsState_.CameraYawRad   += DeltaU * 3.8f;
    OsState_.CameraPitchRad  = std::clamp(OsState_.CameraPitchRad + DeltaV * 2.2f, -0.25f, 1.45f);
}

HmiTouchCommand CenterConsoleHmiEncoder::ResolveTouchCommand(float, float) const noexcept
{
    return HmiTouchCommand::None;
}

bool CenterConsoleHmiEncoder::ApplyScrollDelta(float, float, float, HmiInteractiveConfiguration&) const noexcept
{
    return false;
}

void CenterConsoleHmiEncoder::ApplyTouchCommandAt(HmiTouchCommand Command, float, HmiInteractiveConfiguration& InOutConfiguration) const noexcept
{
    ApplyTouchCommand(Command, InOutConfiguration);
}

void CenterConsoleHmiEncoder::ApplyTouchCommand(HmiTouchCommand Command, HmiInteractiveConfiguration& InOutConfiguration) noexcept
{
    switch (Command)
    {
        case HmiTouchCommand::OpenAppLauncherGrid:
        case HmiTouchCommand::OpenAllAppsDrawer:
            InOutConfiguration.ActivePage = HmiPageCategory::AppLauncherHome;
            break;
        default:
            break;
    }
}

std::span<const uint8_t> CenterConsoleHmiEncoder::InspectWaveformTexelsRgba8() const noexcept
{
    return WaveformTexelsRgba8_;
}

std::span<const uint8_t> CenterConsoleHmiEncoder::InspectCompositeAuxAtlasRgba8(uint32_t& OutW, uint32_t& OutH) const noexcept
{
    if (!OsAtlas_.QueryLoaded())
    {
        OutW = 0u;
        OutH = 0u;
        return {};
    }
    OutW = OsAtlas_.QueryAtlasWidthPx();
    OutH = OsAtlas_.QueryAtlasHeightPx();
    return OsAtlas_.InspectAtlasRgba8();
}

} // namespace Frontier::Components::Instrumentation

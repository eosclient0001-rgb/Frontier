/*============================================================================================================================================
                                                    VEHICLETYREFLUIDCOUPLING.H
============================================================================================================================================*/
// 🧩 High-FPS Infinite World-Space 4-Wheel Tyre Smoke & Fire Coupling + Automatic Dynamic GI Fire Lighting
//    Bridges PhysicsSpace::VehicleReading (4-node thermal, Ideal-Gas PSI, pyrolysis smoke, self-sustaining tyre fire,
//    blowout, contact-patch slip) -> FluidVulkanGpuExecutor (infinite rolling world-space grid + 64x16x64 SparseTileBank)
//    -> GeometricRaster::WorldSceneSpecification::PointLights (dynamic GI + direct flame lighting, 0 static rebakes).

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/GlobalIllumination/TieredWorldRenderSequence.h"
#include "Engine/SimulationSpace/Fluid/FluidGpuSolver.h"
#include "Engine/SimulationSpace/Fluid/TyreSmokeOutputLedger.h"
#include "Engine/SimulationSpace/PhysicsSpace/VehicleDynamicsSolver.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <span>

namespace Frontier::SimulationSpace::Fluid
{

//------------------------------------------------------------------------------------------------------------------------
//                                                  CONFIGURATION & TELEMETRY
//------------------------------------------------------------------------------------------------------------------------

struct VehicleTyreFluidConfiguration
{
    std::array<uint32_t, 3> GridCells            { 80u, 24u, 80u }; // Rolling world-space grid (25.6m x 7.7m x 25.6m, ~12 MB VRAM)
    float                   CellSizeMeters       = 0.32f;           // [m]   - Crisp tyre-width voxel pitch
    float                   FixedFluidStepHz     = 30.0f;           // [Hz]  - Decoupled compute cadence for 60-120+ FPS
    uint32_t                PressureIterations   = 12u;             // [cnt] - Warm-started Jacobi iterations
    float                   IdleSleepGraceSec    = 12.0f;           // [s]   - Allow smoke trails to drift & clear before 0-ms sleep
    float                   SmokeGain            = 9.80f;           // [1/s] - Pyrolysis SmokeEmissionRate -> fluid density injection rate
    float                   FireFuelGain         = 11.00f;          // [1/s] - FireFuelRate -> combustible fuel injection rate
    float                   FireTempGain         = 18.00f;          // [1/s] - Flame temperature injection rate
    float                   WakeSlipstreamGain   = 0.30f;           // [-]   - Chassis rear slipstream wake strength
    float                   VorticityConfinement = 2.45f;           // [-]   - Coherent 3D rolling drift curl vortices
    float                   WheelArchPlumeShare  = 0.35f;           // [-]   - VehicleHmiPrototype secondary rising wheel-arch plume ratio
    bool                    EnableChassisColliders = true;          // [-]   - Moving chassis OBB parts smoke around bodywork
    bool                    EnableGiFireLights   = true;            // [-]   - Register burning tyre lights into WorldSceneSpecification
    bool                    EnableIdleEarlyOut   = true;            // [-]   - 0.00 ms GPU & CPU when no tyre is smoking/burning
    bool                    UseMacCormack        = true;            // [-]   - 2nd-order MacCormack advection for sharper curling plumes
    TyreRubberCompoundProfile RubberCompound     {};                // [-]   - Fitted tyre compound (pair yield vs surface material)

    /// Selects a bounded local plume window sized to the active GPU's device-local VRAM budget:
    /// - LowVRAM (<= 5 GiB, e.g., GTX 1650 SUPER 4144 MiB): 80x32x80 @ 0.22 m (16.3 MB fixed VRAM), 8 warm-started Jacobi sweeps,
    ///   40 Hz swept-capsule semi-Lagrangian + 3D curl turbulence & buoyant lift (prevents WDDM TDR & eliminates flat ribbons).
    /// - Standard (> 5 GiB): 96x36x96 @ 0.22 m (26.5 MB fixed VRAM), 10 warm-started Jacobi sweeps, MacCormack advection.
    [[nodiscard]] static VehicleTyreFluidConfiguration ForHardwareVramBytes(uint64_t DeviceLocalVramBytes) noexcept
    {
        VehicleTyreFluidConfiguration Cfg {};
        Cfg.CellSizeMeters       = 0.22f;
        Cfg.FixedFluidStepHz     = 40.0f;
        Cfg.IdleSleepGraceSec    = 9.0f;
        Cfg.EnableGiFireLights   = true;
        Cfg.EnableIdleEarlyOut   = true;
        if (DeviceLocalVramBytes > 0ull && DeviceLocalVramBytes <= (5ull << 30u))
        {
            Cfg.GridCells            = { 80u, 32u, 80u }; // 17.6m x 7.04m x 17.6m (~16.3 MB fixed VRAM)
            Cfg.PressureIterations   = 8u;
            Cfg.UseMacCormack        = false;
            Cfg.VorticityConfinement = 2.85f;
        }
        else
        {
            Cfg.GridCells            = { 96u, 36u, 96u }; // 21.1m x 7.92m x 21.1m (~26.5 MB fixed VRAM)
            Cfg.PressureIterations   = 10u;
            Cfg.UseMacCormack        = true;
            Cfg.VorticityConfinement = 3.10f;
        }
        return Cfg;
    }
};

struct VehicleTyreFluidTelemetry
{
    uint32_t ActiveSmokeWheels      = 0u;    // [cnt] - Wheels currently emitting pyrolysis smoke (0..4)
    uint32_t ActiveFireWheels       = 0u;    // [cnt] - Wheels currently on fire (0..4)
    uint32_t RegisteredGiFireLights = 0u;    // [cnt] - Dynamic GI point lights currently active (0..4)
    uint32_t ActiveSourceCount      = 0u;    // [cnt] - FluidReleaseSourceParameters submitted this tick
    uint32_t ActiveForceCount       = 0u;    // [cnt] - Wheel-spin vortex + 3D curl turbulence ForceModelGpuRecords submitted
    uint32_t ActiveColliderCount    = 0u;    // [cnt] - Moving vehicle chassis colliders submitted this tick
    uint32_t ResidentSparseTiles    = 0u;    // [cnt] - Active world tiles pinned in SparseTileBank
    uint64_t RelocationCount        = 0ull;  // [cnt] - Whole-cell world-space grid shifts performed
    uint64_t FluidStepCount         = 0ull;  // [cnt] - Completed fluid compute ticks
    uint64_t IdleSkippedTicks       = 0ull;  // [cnt] - Ticks skipped at 0.00 ms via idle early-out / cadence
    float    TotalSmokeFlux         = 0.0f;  // [-]   - Sum of active smoke emission across all 4 tyres
    float    PeakSmokeRatePerSecond = 0.0f;  // [1/s] - Strongest single-tyre emission rate this tick
    uint32_t DriftingWheels         = 0u;    // [cnt] - Smoking wheels whose slip is lateral-dominant (genuine drift)
    float    PeakFireIntensity01    = 0.0f;  // [0..1]- Highest active tyre fire intensity
    float    PeakTreadTempKelvin    = 293.15f;
    bool     FluidActive            = false; // [-]   - True when volumetric smoke/fire should be rendered
    bool     GpuResident            = false; // [-]   - True when backed by live Vulkan 1.2 compute
    std::array<float, 3> GridCentreYUp { 0.0f, 2.5f, 0.0f };
};

//------------------------------------------------------------------------------------------------------------------------
//                                              VEHICLE TYRE FLUID COUPLING
//------------------------------------------------------------------------------------------------------------------------

class VehicleTyreFluidCoupling
{
public:
    static constexpr uint32_t kTyreFireLightRigGroupId = 0x54464952u; // 'TFIR' — unique group ID for dynamic tyre fire GI lights

    VehicleTyreFluidCoupling() = default;
    ~VehicleTyreFluidCoupling();

    VehicleTyreFluidCoupling(const VehicleTyreFluidCoupling&)            = delete;
    VehicleTyreFluidCoupling& operator=(const VehicleTyreFluidCoupling&) = delete;

#if FRONTIER_FLUID_HAS_VULKAN
    [[nodiscard]] bool AttachVulkanInterchange(GeometricRaster::VulkanInterchange* interchange) noexcept;
#endif

    [[nodiscard]] bool Initialize(
        const VehicleTyreFluidConfiguration& config = {},
        const std::array<float, 3>& initialVehiclePosZUp = { 0.0f, 0.0f, 0.0f },
        const std::filesystem::path& compiledShaderDirectory = "CompiledShaders");

    void Teardown() noexcept;
    void ConfigurePresentationOrdinal(uint64_t Ordinal) noexcept;

    /// Steps infinite world-space tyre smoke & fire from a Z-up PhysicsSpace::VehicleReading, relocates the world
    /// volume by exact whole-cell increments so smoke stays anchored in world space during turns/donuts, and
    /// automatically synchronizes burning-tyre dynamic GI point lights into `optionalWorldScene` (if non-null).
    void StepFromVehicleReading(
        const PhysicsSpace::VehicleReading& vehicleReading,
        float deltaTimeSeconds,
        GeometricRaster::WorldSceneSpecification* optionalWorldScene = nullptr);

    /// Convenience overload when consuming WorldPhysicsExchange's HeroVehicle corner array + chassis pose directly.
    void StepFromVehicleCorners(
        const Mathematics::Axis3D& chassisPosZUp,
        const PhysicsSpace::RigidOrientationQuaternion& chassisOrientZUp,
        const Mathematics::Axis3D& chassisLinearVelZUp,
        std::span<const PhysicsSpace::WheelCornerReading, 4u> corners,
        float deltaTimeSeconds,
        GeometricRaster::WorldSceneSpecification* optionalWorldScene = nullptr);

    /// Synchronizes dynamic GI fire lights into `worldScene.PointLights` (using `kTyreFireLightRigGroupId`),
    /// incrementing `DynamicLightGeneration` with ZERO `StaticLightGeneration` invalidation.
    uint32_t SynchronizeGiFireLights(
        std::span<const PhysicsSpace::WheelCornerReading, 4u> corners,
        GeometricRaster::WorldSceneSpecification& worldScene) noexcept;

    /// Removes any registered tyre fire lights from `worldScene.PointLights`.
    void ClearGiFireLights(GeometricRaster::WorldSceneSpecification& worldScene) noexcept;

    [[nodiscard]] bool Ready() const noexcept { return Initialized_; }
    [[nodiscard]] const VehicleTyreFluidConfiguration& InspectConfiguration() const noexcept { return Config_; }
    [[nodiscard]] const VehicleTyreFluidTelemetry& InspectTelemetry() const noexcept { return Telemetry_; }
    [[nodiscard]] const FluidStepSettings& InspectFluidStepSettings() const noexcept { return StepSettings_; }
    [[nodiscard]] FluidGpuVolumeFeedHandle InspectVolumeGpuFeed() const noexcept { return Executor_.InspectVolumeGpuFeed(); }
    [[nodiscard]] const FluidCpuSimulationState& InspectHeadlessState() const noexcept { return HeadlessState_; }
    [[nodiscard]] const FluidVulkanGpuExecutor& InspectExecutor() const noexcept { return Executor_; }
    [[nodiscard]] std::span<const FluidReleaseSourceParameters> InspectLastSources() const noexcept
    {
        return std::span<const FluidReleaseSourceParameters>(ActiveSources_.data(), ActiveSourceCount_);
    }
    [[nodiscard]] std::span<const ForceFields::ForceModelGpuRecord> InspectLastForceRecords() const noexcept
    {
        return std::span<const ForceFields::ForceModelGpuRecord>(ActiveForceRecords_.data(), ActiveForceCount_);
    }
    [[nodiscard]] const FluidColliderBox* InspectChassisBox() const noexcept
    {
        return (ActiveColliderCount_ != 0u) ? &ActiveChassisBox_ : nullptr;
    }

    /// Right-handed isometric coordinate helpers: Frontier World (Z-up) <-> Fluid Solver (Y-up) (det = +1, zero mirror!).
    [[nodiscard]] static std::array<float, 3> WorldZUpToFluidYUp(const Mathematics::Axis3D& v) noexcept
    {
        return { v.X, v.Z, -v.Y };
    }
    [[nodiscard]] static Mathematics::Axis3D FluidYUpToWorldZUp(const std::array<float, 3>& v) noexcept
    {
        return { v[0], -v[2], v[1] };
    }

private:
    void ConfigureTyreFluidStepSettings() noexcept;

    VehicleTyreFluidConfiguration                     Config_             {};
    FluidStepSettings                                 StepSettings_       {};
    FluidVulkanGpuExecutor                            Executor_           {};
    FluidCpuSimulationState                           HeadlessState_      {};
    VehicleTyreFluidTelemetry                         Telemetry_          {};
    std::array<FluidReleaseSourceParameters, 6u>      ActiveSources_      {};
    std::array<ForceFields::ForceModelGpuRecord, 8u>  ActiveForceRecords_ {};
    FluidColliderBox                                  ActiveChassisBox_   {};
    uint32_t                                          ActiveSourceCount_  = 0u;
    uint32_t                                          ActiveForceCount_   = 0u;
    uint32_t                                          ActiveColliderCount_ = 0u;
    float                                             TurbulenceEnvelope_ = 0.0f;
    std::array<bool, 4u>                              PrevBlowoutActive_     { false, false, false, false };
    std::array<float, 4u>                             BlowoutBurstTimer_     { 0.0f, 0.0f, 0.0f, 0.0f };
    std::array<std::array<float, 3>, 4u>              PrevWheelEmitPosYUp_   {};
    std::array<std::array<float, 3>, 4u>              PrevBurnAnchorYUp_     {};
    std::array<std::array<float, 3>, 4u>              PrevArchEmitPosYUp_    {};
    std::array<bool, 4u>                              WheelEmitStreakActive_ { false, false, false, false };
    std::array<bool, 4u>                              BurnStreakActive_      { false, false, false, false };
    std::array<bool, 4u>                              ArchEmitStreakActive_  { false, false, false, false };
    uint64_t                                          LastCommittedSteps_    = 0ull;
    std::array<TyreSmokeOutputLedger, 4u>           WheelEmission_         {};
    double                                            SimClockSeconds_    = 0.0;
    uint32_t                                          LastGiLightCount_   = 0u;
    bool                                              Initialized_        = false;
};

} // namespace Frontier::SimulationSpace::Fluid

/*============================================================================================================================================
                                                        PLUMEWINDOWLEDGER.H
============================================================================================================================================*/
// 🧩 Fixed-budget dual-rate toroidal window ledger: 3D XYZ vehicle tracking, wrapped-slice retirement, VRAM accounting, idle sleep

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

struct PlumeInt4
{
    int32_t X = 0; // [-] - First lattice component
    int32_t Y = 0; // [-] - Second lattice component
    int32_t Z = 0; // [-] - Third lattice component
    int32_t W = 0; // [-] - Fourth lattice component
};

struct PlumeFloat4
{
    float X = 0.0f; // [-] - First component
    float Y = 0.0f; // [-] - Second component
    float Z = 0.0f; // [-] - Third component
    float W = 0.0f; // [-] - Fourth component
};

struct PlumeFloat3
{
    float X = 0.0f; // [m] - World X coordinate (Z-up space)
    float Y = 0.0f; // [m] - World Y coordinate (Z-up space)
    float Z = 0.0f; // [m] - World Z coordinate (Z-up space, vertical)
};

// 📝 GPU uniform block mirrored byte-for-byte with PlumeWindowUniforms in PlumeLatticeUniforms.slang (16 rows x 16 B)
struct PlumeWindowUniformBlock
{
    PlumeInt4   ThermoExtentMode;    // [-] - xyz = fine thermo dimensions, w = floor enabled (1 = ground floor solid)
    PlumeInt4   VelocityExtentSteps; // [-] - xyz = coarse velocity dimensions, w = raymarch step count
    PlumeInt4   ThermoAnchor;        // [idx] - xyz = fine world-lattice anchor cell, w = jacobi sweep index
    PlumeInt4   VelocityAnchor;      // [idx] - xyz = coarse world-lattice anchor cell, w = source count
    PlumeFloat4 WindowMinPitch;      // [m] - xyz = world minimum corner, w = fine pitch h
    PlumeFloat4 WindowMaxVelocityPitch; // [m] - xyz = world maximum corner, w = coarse pitch 2h
    PlumeFloat4 StepPhysics;         // [-] - x = dt [s], y = buoyancy, z = smoke weight, w = vorticity confinement
    PlumeFloat4 DissipationCooling;  // [-] - x = rubber dissipation, y = soot dissipation, z = velocity dissipation, w = cooling rate [1/s]
    PlumeFloat4 CombustionSubgrid;   // [-] - x = flame decay [1/s], y = flame heat release, z = subgrid turbulence, w = floor height Z [m]
    PlumeFloat4 SpongeConfiguration; // [m] - x = sponge width, y = sponge decay [1/s], z = render edge fade, w = reserved
    PlumeFloat4 ChassisCentreWake;   // [m] - xyz = chassis OBB centre, w = wake coupling [1/s]
    PlumeFloat4 ChassisAxisX;        // [-] - xyz = OBB X axis, w = half extent X [m]
    PlumeFloat4 ChassisAxisY;        // [-] - xyz = OBB Y axis, w = half extent Y [m]
    PlumeFloat4 ChassisAxisZ;        // [-] - xyz = OBB Z axis, w = half extent Z [m]
    PlumeFloat4 ChassisLinearVel;    // [m/s] - xyz = chassis linear velocity, w = collider enabled
    PlumeFloat4 ChassisAngularVel;   // [rad/s] - xyz = chassis angular velocity, w = simulation time [s]
};

// 📝 GPU source entry mirrored with PlumeSourceEntry in PlumeLatticeUniforms.slang (4 rows x 16 B)
struct PlumeSourceEntryBlock
{
    PlumeFloat4 PositionRadius;      // [m] - xyz = world centre, w = radius
    PlumeFloat4 VelocityRubberRate;  // [m/s] - xyz = injection velocity, w = rubber rate [1/s]
    PlumeFloat4 HeatFlameSootCategory; // [-] - x = heat above ambient [K], y = flame rate, z = soot rate, w = shape category
    PlumeFloat4 PairOffsetWheelSpin; // [m] - xyz = pair offset, w = jitter strength [0-1]
};

struct PlumeWindowSpecification
{
    PlumeInt4 FineExtentCells   { 128, 128, 48, 1 }; // [idx] - Fine thermo lattice (w unused on CPU side)
    PlumeInt4 CoarseExtentCells { 64, 64, 24, 48 };  // [idx] - Coarse velocity lattice (w = raymarch steps)
    float     FinePitchMeters   = 0.20f;             // [m] - Fine scalar pitch (coarse pitch = 2 x fine)
    float     SpongeWidthMeters = 3.4f;              // [m] - Boundary sponge width on every window face
    float     EdgeFadeMeters    = 3.0f;              // [m] - Raymarch spatial edge fade width
};

struct PlumeVramLedgerReading
{
    uint64_t ThermoBytes    = 0ull; // [B] - Fine thermo ping-pong pair
    uint64_t ScratchBytes   = 0ull; // [B] - Fine MacCormack forward/reverse scratch pair
    uint64_t AgeBytes       = 0ull; // [B] - Fine lifetime age ping-pong pair
    uint64_t VelocityBytes  = 0ull; // [B] - Coarse velocity ping-pong pair
    uint64_t PressureBytes  = 0ull; // [B] - Coarse pressure ping-pong pair
    uint64_t CurlBytes      = 0ull; // [B] - Coarse vorticity scratch
    uint64_t DivergenceBytes = 0ull; // [B] - Coarse divergence scratch
    uint64_t LightBytes     = 0ull; // [B] - Coarse sun/zenith light lattice
    uint64_t TotalBytes     = 0ull; // [B] - Fixed lifetime total (never grows after Initialize)
    uint32_t ImageCount     = 0u;   // [count] - Resident 3D images
};

struct ToroidalRelocationReading
{
    PlumeInt4 FineShiftCells   {}; // [idx] - Signed fine anchor shift applied this tick
    PlumeInt4 CoarseShiftCells {}; // [idx] - Signed coarse anchor shift applied this tick
    uint64_t  RetiredCellCount = 0ull; // [count] - Newly exposed cells zeroed by retirement (never re-simulated)
    bool      WindowMoved      = false; // [-] - True when either anchor changed
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    CLASS DECLARATION
//------------------------------------------------------------------------------------------------------------------------

// 💡 One fixed allocation serves the whole session: the window slides through world lattice space while
//    toroidal slots are recycled in place, so VRAM stays constant no matter how far the vehicle travels.
class ToroidalWindowTracker
{
public:
    void Configure(const PlumeWindowSpecification& Specification, float GroundHeightZMeters) noexcept;
    void Reset(PlumeFloat3 FocusWorldPosition) noexcept;

    // 📝 Advances anchors so FocusWorldPosition stays inside the window on all 3 axes (no Z ceiling).
    ToroidalRelocationReading Advance(PlumeFloat3 FocusWorldPosition) noexcept;

    [[nodiscard]] bool QueryInsideFineWindow(int32_t WorldCellX, int32_t WorldCellY, int32_t WorldCellZ) const noexcept;
    [[nodiscard]] bool QueryInsidePreviousFineWindow(int32_t WorldCellX, int32_t WorldCellY, int32_t WorldCellZ) const noexcept;

    // 📝 CPU mirror of EvaluateWindowInteriorWeight in PlumeLatticeUniforms.slang (smooth 3D margin fade).
    [[nodiscard]] float EvaluateInteriorWeight(PlumeFloat3 WorldPosition, float FadeWidthMeters) const noexcept;

    [[nodiscard]] PlumeWindowUniformBlock ConstructUniformBlock(float FloorEnabled) const noexcept;
    [[nodiscard]] const PlumeWindowSpecification& QuerySpecification() const noexcept { return SpecificationLedger; }
    [[nodiscard]] PlumeFloat3 QueryWindowMinimum() const noexcept { return WindowMinimum; }
    [[nodiscard]] PlumeFloat3 QueryWindowMaximum() const noexcept { return WindowMaximum; }
    [[nodiscard]] PlumeInt4 QueryFineAnchor() const noexcept { return FineAnchor; }
    [[nodiscard]] PlumeInt4 QueryCoarseAnchor() const noexcept { return CoarseAnchor; }
    [[nodiscard]] PlumeInt4 QueryPreviousFineAnchor() const noexcept { return PreviousFineAnchor; }
    [[nodiscard]] PlumeInt4 QueryPreviousCoarseAnchor() const noexcept { return PreviousCoarseAnchor; }
    [[nodiscard]] float QueryGroundHeightZ() const noexcept { return GroundHeightZ; }

private:
    void RecomputeWindowCorners() noexcept;

    PlumeWindowSpecification SpecificationLedger {};
    PlumeInt4   FineAnchor          {};
    PlumeInt4   CoarseAnchor        {};
    PlumeInt4   PreviousFineAnchor  {};
    PlumeInt4   PreviousCoarseAnchor {};
    PlumeFloat3 WindowMinimum       {};
    PlumeFloat3 WindowMaximum       {};
    float       GroundHeightZ       = 0.0f; // [m] - Physical ground plane height (only solid boundary)
    bool        Configured          = false;
};

//------------------------------------------------------------------------------------------------------------------------
//                                                   FREE FUNCTIONS
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] PlumeVramLedgerReading EvaluateFixedVramLedger(const PlumeWindowSpecification& Specification) noexcept;

// 📝 Idle sleep rule: zero occupied cells with zero live sources means the GPU sequence is skipped entirely.
[[nodiscard]] bool QueryPlumeIdleSleep(int32_t OccupiedCellCount, int32_t LiveSourceCount) noexcept;

[[nodiscard]] float EvaluateSmoothstep(float EdgeMinimum, float EdgeMaximum, float Sample) noexcept;

} // namespace Frontier::TyrePlumePrototype

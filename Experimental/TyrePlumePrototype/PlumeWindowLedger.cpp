/*============================================================================================================================================
                                                        PLUMEWINDOWLEDGER.CPP
============================================================================================================================================*/
// 🧩 Fixed-budget dual-rate toroidal window ledger: 3D XYZ vehicle tracking, wrapped-slice retirement, VRAM accounting, idle sleep

#include "PlumeWindowLedger.h"

#include <algorithm>
#include <cmath>

namespace Frontier::TyrePlumePrototype
{

namespace
{

int32_t FloorDivideToCell(float WorldCoordinate, float PitchMeters) noexcept
{
    return static_cast<int32_t>(std::floor(WorldCoordinate / PitchMeters));
}

uint64_t CountExposedCells(const PlumeInt4& PreviousAnchor, const PlumeInt4& CurrentAnchor, const PlumeInt4& Extent) noexcept
{
    // 📝 Cells inside the new window that lay outside the previous window are retired (zeroed, never re-simulated).
    const int64_t OverlapX = std::max<int64_t>(0, static_cast<int64_t>(Extent.X) - std::llabs(static_cast<int64_t>(CurrentAnchor.X) - PreviousAnchor.X));
    const int64_t OverlapY = std::max<int64_t>(0, static_cast<int64_t>(Extent.Y) - std::llabs(static_cast<int64_t>(CurrentAnchor.Y) - PreviousAnchor.Y));
    const int64_t OverlapZ = std::max<int64_t>(0, static_cast<int64_t>(Extent.Z) - std::llabs(static_cast<int64_t>(CurrentAnchor.Z) - PreviousAnchor.Z));
    const uint64_t TotalCells = static_cast<uint64_t>(Extent.X) * static_cast<uint64_t>(Extent.Y) * static_cast<uint64_t>(Extent.Z);
    const uint64_t OverlapCells = static_cast<uint64_t>(OverlapX * OverlapY * OverlapZ);
    return (TotalCells >= OverlapCells) ? (TotalCells - OverlapCells) : TotalCells;
}

} // namespace

float EvaluateSmoothstep(float EdgeMinimum, float EdgeMaximum, float Sample) noexcept
{
    if (EdgeMaximum <= EdgeMinimum) return (Sample >= EdgeMaximum) ? 1.0f : 0.0f;
    const float Normalised = std::clamp((Sample - EdgeMinimum) / (EdgeMaximum - EdgeMinimum), 0.0f, 1.0f);
    return Normalised * Normalised * (3.0f - 2.0f * Normalised);
}

void ToroidalWindowTracker::Configure(const PlumeWindowSpecification& Specification, float GroundHeightZMeters) noexcept
{
    SpecificationLedger = Specification;
    GroundHeightZ       = GroundHeightZMeters;
    Configured          = true;
}

void ToroidalWindowTracker::RecomputeWindowCorners() noexcept
{
    const float FinePitch   = SpecificationLedger.FinePitchMeters;
    const float CoarsePitch = FinePitch * 2.0f;
    WindowMinimum = { FineAnchor.X * FinePitch, FineAnchor.Y * FinePitch, FineAnchor.Z * FinePitch };
    WindowMaximum = {
        WindowMinimum.X + SpecificationLedger.FineExtentCells.X * FinePitch,
        WindowMinimum.Y + SpecificationLedger.FineExtentCells.Y * FinePitch,
        WindowMinimum.Z + SpecificationLedger.FineExtentCells.Z * FinePitch };
    (void)CoarsePitch;
}

void ToroidalWindowTracker::Reset(PlumeFloat3 FocusWorldPosition) noexcept
{
    const float FinePitch   = SpecificationLedger.FinePitchMeters;
    const float CoarsePitch = FinePitch * 2.0f;
    const PlumeInt4 FineExtent   = SpecificationLedger.FineExtentCells;
    const PlumeInt4 CoarseExtent = SpecificationLedger.CoarseExtentCells;

    FineAnchor = {
        FloorDivideToCell(FocusWorldPosition.X, FinePitch) - FineExtent.X / 2,
        FloorDivideToCell(FocusWorldPosition.Y, FinePitch) - FineExtent.Y / 2,
        FloorDivideToCell(FocusWorldPosition.Z, FinePitch) - FineExtent.Z / 3, 0 };
    CoarseAnchor = {
        FloorDivideToCell(FocusWorldPosition.X, CoarsePitch) - CoarseExtent.X / 2,
        FloorDivideToCell(FocusWorldPosition.Y, CoarsePitch) - CoarseExtent.Y / 2,
        FloorDivideToCell(FocusWorldPosition.Z, CoarsePitch) - CoarseExtent.Z / 3, 0 };

    // 🔴 Ground clamping applies ONLY at the physical ground plane: the window bottom never sinks below ground,
    //    while the top face stays fully open so airborne smoke is never trapped under a ceiling.
    const int32_t GroundCellFine   = FloorDivideToCell(GroundHeightZ, FinePitch);
    const int32_t GroundCellCoarse = FloorDivideToCell(GroundHeightZ, CoarsePitch);
    if (FineAnchor.Z < GroundCellFine)     FineAnchor.Z   = GroundCellFine;
    if (CoarseAnchor.Z < GroundCellCoarse) CoarseAnchor.Z = GroundCellCoarse;

    PreviousFineAnchor   = FineAnchor;
    PreviousCoarseAnchor = CoarseAnchor;
    RecomputeWindowCorners();
}

ToroidalRelocationReading ToroidalWindowTracker::Advance(PlumeFloat3 FocusWorldPosition) noexcept
{
    PreviousFineAnchor   = FineAnchor;
    PreviousCoarseAnchor = CoarseAnchor;

    const float FinePitch   = SpecificationLedger.FinePitchMeters;
    const float CoarsePitch = FinePitch * 2.0f;
    const PlumeInt4 FineExtent   = SpecificationLedger.FineExtentCells;
    const PlumeInt4 CoarseExtent = SpecificationLedger.CoarseExtentCells;

    // 📝 Recentre only when the focus crosses the middle third, so the window glides instead of jittering per cell.
    const auto RecenterAxis = [](int32_t Anchor, int32_t FocusCell, int32_t Extent) noexcept -> int32_t
    {
        const int32_t Relative = FocusCell - Anchor;
        if (Relative < Extent / 3 || Relative > (2 * Extent) / 3)
        {
            return FocusCell - Extent / 2;
        }
        return Anchor;
    };

    FineAnchor.X = RecenterAxis(FineAnchor.X, FloorDivideToCell(FocusWorldPosition.X, FinePitch), FineExtent.X);
    FineAnchor.Y = RecenterAxis(FineAnchor.Y, FloorDivideToCell(FocusWorldPosition.Y, FinePitch), FineExtent.Y);
    FineAnchor.Z = RecenterAxis(FineAnchor.Z, FloorDivideToCell(FocusWorldPosition.Z, FinePitch), FineExtent.Z);
    CoarseAnchor.X = RecenterAxis(CoarseAnchor.X, FloorDivideToCell(FocusWorldPosition.X, CoarsePitch), CoarseExtent.X);
    CoarseAnchor.Y = RecenterAxis(CoarseAnchor.Y, FloorDivideToCell(FocusWorldPosition.Y, CoarsePitch), CoarseExtent.Y);
    CoarseAnchor.Z = RecenterAxis(CoarseAnchor.Z, FloorDivideToCell(FocusWorldPosition.Z, CoarsePitch), CoarseExtent.Z);

    const int32_t GroundCellFine   = FloorDivideToCell(GroundHeightZ, FinePitch);
    const int32_t GroundCellCoarse = FloorDivideToCell(GroundHeightZ, CoarsePitch);
    if (FineAnchor.Z < GroundCellFine)     FineAnchor.Z   = GroundCellFine;
    if (CoarseAnchor.Z < GroundCellCoarse) CoarseAnchor.Z = GroundCellCoarse;

    ToroidalRelocationReading Reading {};
    Reading.FineShiftCells   = { FineAnchor.X - PreviousFineAnchor.X, FineAnchor.Y - PreviousFineAnchor.Y, FineAnchor.Z - PreviousFineAnchor.Z, 0 };
    Reading.CoarseShiftCells = { CoarseAnchor.X - PreviousCoarseAnchor.X, CoarseAnchor.Y - PreviousCoarseAnchor.Y, CoarseAnchor.Z - PreviousCoarseAnchor.Z, 0 };
    Reading.WindowMoved      = (Reading.FineShiftCells.X != 0 || Reading.FineShiftCells.Y != 0 || Reading.FineShiftCells.Z != 0 ||
                                Reading.CoarseShiftCells.X != 0 || Reading.CoarseShiftCells.Y != 0 || Reading.CoarseShiftCells.Z != 0);
    Reading.RetiredCellCount = CountExposedCells(PreviousFineAnchor, FineAnchor, FineExtent) +
                               CountExposedCells(PreviousCoarseAnchor, CoarseAnchor, CoarseExtent);
    RecomputeWindowCorners();
    return Reading;
}

bool ToroidalWindowTracker::QueryInsideFineWindow(int32_t WorldCellX, int32_t WorldCellY, int32_t WorldCellZ) const noexcept
{
    const int32_t RelativeX = WorldCellX - FineAnchor.X;
    const int32_t RelativeY = WorldCellY - FineAnchor.Y;
    const int32_t RelativeZ = WorldCellZ - FineAnchor.Z;
    return RelativeX >= 0 && RelativeY >= 0 && RelativeZ >= 0 &&
           RelativeX < SpecificationLedger.FineExtentCells.X &&
           RelativeY < SpecificationLedger.FineExtentCells.Y &&
           RelativeZ < SpecificationLedger.FineExtentCells.Z;
}

bool ToroidalWindowTracker::QueryInsidePreviousFineWindow(int32_t WorldCellX, int32_t WorldCellY, int32_t WorldCellZ) const noexcept
{
    const int32_t RelativeX = WorldCellX - PreviousFineAnchor.X;
    const int32_t RelativeY = WorldCellY - PreviousFineAnchor.Y;
    const int32_t RelativeZ = WorldCellZ - PreviousFineAnchor.Z;
    return RelativeX >= 0 && RelativeY >= 0 && RelativeZ >= 0 &&
           RelativeX < SpecificationLedger.FineExtentCells.X &&
           RelativeY < SpecificationLedger.FineExtentCells.Y &&
           RelativeZ < SpecificationLedger.FineExtentCells.Z;
}

float ToroidalWindowTracker::EvaluateInteriorWeight(PlumeFloat3 WorldPosition, float FadeWidthMeters) const noexcept
{
    const float Width = std::max(FadeWidthMeters, SpecificationLedger.FinePitchMeters * 2.0f);
    const float DistanceX = std::min(WorldPosition.X - WindowMinimum.X, WindowMaximum.X - WorldPosition.X);
    const float DistanceY = std::min(WorldPosition.Y - WindowMinimum.Y, WindowMaximum.Y - WorldPosition.Y);
    const float WeightX = EvaluateSmoothstep(0.0f, Width, DistanceX);
    const float WeightY = EvaluateSmoothstep(0.0f, Width, DistanceY);
    const bool NearGroundBottom = std::fabs(WindowMinimum.Z - GroundHeightZ) < Width * 0.75f;
    const float WeightZLow  = NearGroundBottom ? 1.0f : EvaluateSmoothstep(0.0f, Width, WorldPosition.Z - WindowMinimum.Z);
    const float WeightZHigh = EvaluateSmoothstep(0.0f, Width, WindowMaximum.Z - WorldPosition.Z);
    return std::clamp(WeightX * WeightY * WeightZLow * WeightZHigh, 0.0f, 1.0f);
}

PlumeWindowUniformBlock ToroidalWindowTracker::ConstructUniformBlock(float FloorEnabled) const noexcept
{
    PlumeWindowUniformBlock Block {};
    Block.ThermoExtentMode    = { SpecificationLedger.FineExtentCells.X, SpecificationLedger.FineExtentCells.Y, SpecificationLedger.FineExtentCells.Z, static_cast<int32_t>(FloorEnabled + 0.5f) };
    Block.VelocityExtentSteps = { SpecificationLedger.CoarseExtentCells.X, SpecificationLedger.CoarseExtentCells.Y, SpecificationLedger.CoarseExtentCells.Z, SpecificationLedger.CoarseExtentCells.W };
    Block.ThermoAnchor        = FineAnchor;
    Block.VelocityAnchor      = CoarseAnchor;
    Block.WindowMinPitch      = { WindowMinimum.X, WindowMinimum.Y, WindowMinimum.Z, SpecificationLedger.FinePitchMeters };
    Block.WindowMaxVelocityPitch = { WindowMaximum.X, WindowMaximum.Y, WindowMaximum.Z, SpecificationLedger.FinePitchMeters * 2.0f };
    Block.CombustionSubgrid.W = GroundHeightZ;
    return Block;
}

PlumeVramLedgerReading EvaluateFixedVramLedger(const PlumeWindowSpecification& Specification) noexcept
{
    constexpr uint64_t BytesPerRgba16fCell = 8ull; // [B] - RGBA16F texel
    const uint64_t FineCells   = static_cast<uint64_t>(Specification.FineExtentCells.X) * static_cast<uint64_t>(Specification.FineExtentCells.Y) * static_cast<uint64_t>(Specification.FineExtentCells.Z);
    const uint64_t CoarseCells = static_cast<uint64_t>(Specification.CoarseExtentCells.X) * static_cast<uint64_t>(Specification.CoarseExtentCells.Y) * static_cast<uint64_t>(Specification.CoarseExtentCells.Z);

    PlumeVramLedgerReading Ledger {};
    Ledger.ThermoBytes     = FineCells * BytesPerRgba16fCell * 2ull;   // ping-pong pair
    Ledger.ScratchBytes    = FineCells * BytesPerRgba16fCell * 2ull;   // MacCormack scratch pair
    Ledger.AgeBytes        = FineCells * BytesPerRgba16fCell * 2ull;   // lifetime age pair
    Ledger.VelocityBytes   = CoarseCells * BytesPerRgba16fCell * 2ull; // ping-pong pair
    Ledger.PressureBytes   = CoarseCells * BytesPerRgba16fCell * 2ull; // ping-pong pair
    Ledger.CurlBytes       = CoarseCells * BytesPerRgba16fCell;
    Ledger.DivergenceBytes = CoarseCells * BytesPerRgba16fCell;
    Ledger.LightBytes      = CoarseCells * BytesPerRgba16fCell;
    Ledger.TotalBytes      = Ledger.ThermoBytes + Ledger.ScratchBytes + Ledger.AgeBytes + Ledger.VelocityBytes + Ledger.PressureBytes +
                             Ledger.CurlBytes + Ledger.DivergenceBytes + Ledger.LightBytes;
    Ledger.ImageCount      = 13u;
    return Ledger;
}

bool QueryPlumeIdleSleep(int32_t OccupiedCellCount, int32_t LiveSourceCount) noexcept
{
    return OccupiedCellCount <= 0 && LiveSourceCount <= 0;
}

} // namespace Frontier::TyrePlumePrototype

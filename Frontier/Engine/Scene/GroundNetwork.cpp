/*==========================================================================================================================================
                                                       GROUND NETWORK IMPLEMENTATION
                                     ------------------------------------------------------------------
                 Jittered junction columns and rows become one rectilinear interval grid. Roads, junction
                     squares, kerbed paving, blocks, plots, buildings, alleys and line cracks are all emitted over the
                     grid, so every shared edge carries identical vertices.
==========================================================================================================================================*/

// 🧩 One welded quad sheet: interval grid from the junction columns and rows, pavement height as one
//    continuous field over it, then plots, buildings, alleys and crack ribbons placed on top.

#include "GroundNetwork.h"

#include "Engine/Foundation/DeterministicRandom.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <functional>
#include <map>
#include <tuple>
#include <utility>

namespace Frontier
{
namespace
{

constexpr double FullTurn = 6.28318530717958647692;
constexpr uint32_t NoBand = 0xffffffffu;
constexpr double UnitTolerance = 1e-9;
constexpr double WeldScale = 10000.0;   // [1/m] - Positions weld on a 0.1 mm lattice

//------------------------------------------------------------------------------------------------------------------------
//                                                       PLAN ARITHMETIC
//------------------------------------------------------------------------------------------------------------------------

GroundPoint Add(const GroundPoint& A, const GroundPoint& B) noexcept
{
    return {A.X + B.X, A.Y + B.Y, A.Z + B.Z};
}

GroundPoint Subtract(const GroundPoint& A, const GroundPoint& B) noexcept
{
    return {A.X - B.X, A.Y - B.Y, A.Z - B.Z};
}

GroundPoint Scale(const GroundPoint& A, double Factor) noexcept
{
    return {A.X * Factor, A.Y * Factor, A.Z * Factor};
}

double DotPlan(const GroundPoint& A, const GroundPoint& B) noexcept
{
    return A.X * B.X + A.Z * B.Z;
}

double LengthPlan(const GroundPoint& A) noexcept
{
    return std::sqrt(DotPlan(A, A));
}

GroundPoint NormalisePlan(const GroundPoint& A) noexcept
{
    const double Magnitude = LengthPlan(A);
    return Magnitude > UnitTolerance ? Scale(A, 1.0 / Magnitude) : GroundPoint{};
}

GroundPoint PerpPlan(const GroundPoint& A) noexcept
{
    return {-A.Z, 0.0, A.X};
}

double ClampUnit(double T) noexcept
{
    return T < 0.0 ? 0.0 : (T > 1.0 ? 1.0 : T);
}

double SmoothStep(double T) noexcept
{
    const double Clamped = ClampUnit(T);
    return Clamped * Clamped * (3.0 - 2.0 * Clamped);
}

// 📝 Plan quad in +Y winding: (minX,minZ) → (minX,maxZ) → (maxX,maxZ) → (maxX,minZ).
void MakePlanQuad(double MinX, double MinZ, double MaxX, double MaxZ, double Height, GroundPoint Corner[4]) noexcept
{
    Corner[0] = {MinX, Height, MinZ};
    Corner[1] = {MinX, Height, MaxZ};
    Corner[2] = {MaxX, Height, MaxZ};
    Corner[3] = {MaxX, Height, MinZ};
}

//------------------------------------------------------------------------------------------------------------------------
//                                                       VERTEX WELDING
//------------------------------------------------------------------------------------------------------------------------

using PositionKey = std::tuple<int64_t, int64_t, int64_t>;

PositionKey QuantisePosition(const GroundPoint& Position) noexcept
{
    return {std::llround(Position.X * WeldScale), std::llround(Position.Y * WeldScale),
            std::llround(Position.Z * WeldScale)};
}

// 📝 Every vertex is requested by position; identical positions return one shared index, so the whole
//    sheet shares vertices along shared edges and nothing has to be stitched afterwards.
class VertexRegistry
{
  public:
    explicit VertexRegistry(GroundSurface& Surface) : Surface_(Surface) {}

    // Registers a vertex that already lives in the surface, without duplicating it: used when an
    // existing surface has to weld a second surface onto itself.
    void RegisterExisting(const GroundPoint& Position, uint32_t Index) { IndexByKey_.emplace(QuantisePosition(Position), Index); }

    uint32_t RequestVertex(const GroundPoint& Position)
    {
        const PositionKey Key = QuantisePosition(Position);
        const auto        Found = IndexByKey_.find(Key);
        if (Found != IndexByKey_.end())
        {
            return Found->second;
        }
        const uint32_t Index = static_cast<uint32_t>(Surface_.Vertices.size());
        Surface_.Vertices.push_back(GroundVertex{Position, GroundPoint{}});
        IndexByKey_.emplace(Key, Index);
        return Index;
    }

  private:
    GroundSurface&                 Surface_;
    std::map<PositionKey, uint32_t> IndexByKey_;
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       INTERVAL GRID
//------------------------------------------------------------------------------------------------------------------------

enum class IntervalCategory : uint32_t
{
    Road         = 0,   // Inside a carriageway, height 0
    Pavement     = 1,   // Kerbed paving band outside the carriageway
    BlockInterior = 2   // Block face between two paving bands
};

struct GroundInterval
{
    double           Start = 0.0;                             // [m]
    double           End = 0.0;                               // [m]
    IntervalCategory Category = IntervalCategory::BlockInterior;
    uint32_t         JunctionIndex = 0;                       // [-] - Column or row the band hugs
    uint32_t         StripIndex = 0;                          // [-] - Block strip of the band
    bool             AlleyBand = false;                       // [-] - Interior band reserved for an alley
};

// 📝 Canonical subdivision: the piece count depends only on the interval length and the target edge
//    length, so two intervals with the same endpoints always split at the same positions.
void AppendInterval(std::vector<GroundInterval>& Series, double Start, double End, IntervalCategory Category,
                    uint32_t JunctionIndex, uint32_t StripIndex, bool AlleyBand, double TargetLength)
{
    const double   Length = End - Start;
    if (Length <= UnitTolerance)
    {
        return;
    }
    const uint32_t PieceCount = std::max<uint32_t>(1, static_cast<uint32_t>(std::llround(Length / TargetLength)));
    for (uint32_t Piece = 0; Piece < PieceCount; ++Piece)
    {
        GroundInterval Interval;
        Interval.Start         = Start + Length * static_cast<double>(Piece) / static_cast<double>(PieceCount);
        Interval.End           = Start + Length * static_cast<double>(Piece + 1) / static_cast<double>(PieceCount);
        Interval.Category      = Category;
        Interval.JunctionIndex = JunctionIndex;
        Interval.StripIndex    = StripIndex;
        Interval.AlleyBand     = AlleyBand;
        Series.push_back(Interval);
    }
}

// 📝 Interior cut positions of one block strip: an even plot split, with the middle cut widened into
//    an alley band when the strip carries one. The returned index is the alley band cut, or NoBand.
void ResolveStripCuts(double InteriorStart, double InteriorEnd, double PlotTargetSize, double AlleyWidth,
                      bool AlleyDesired, std::vector<double>& Cuts, uint32_t& AlleyCutIndex)
{
    Cuts.clear();
    AlleyCutIndex = NoBand;
    const double Span = InteriorEnd - InteriorStart;
    if (Span <= UnitTolerance)
    {
        return;
    }
    const uint32_t PlotCount =
        std::max<uint32_t>(1, static_cast<uint32_t>(std::llround(Span / std::max(1.0, PlotTargetSize))));
    Cuts.reserve(static_cast<size_t>(PlotCount) + 2);
    Cuts.push_back(InteriorStart);
    for (uint32_t Cut = 1; Cut < PlotCount; ++Cut)
    {
        Cuts.push_back(InteriorStart + Span * static_cast<double>(Cut) / static_cast<double>(PlotCount));
    }
    Cuts.push_back(InteriorEnd);
    if (!AlleyDesired || PlotCount < 2)
    {
        return;
    }
    // The alley replaces the middle cut and keeps at least half of a plot on both sides.
    const uint32_t MiddleCut = PlotCount / 2;
    const double   CutCentre = Cuts[MiddleCut];
    const double   HalfWidth = 0.5 * AlleyWidth;
    const double   LowerLimit = Cuts[MiddleCut - 1] + 0.35 * (CutCentre - Cuts[MiddleCut - 1]);
    const double   UpperLimit = Cuts[MiddleCut + 1] - 0.35 * (Cuts[MiddleCut + 1] - CutCentre);
    if (CutCentre - HalfWidth <= LowerLimit || CutCentre + HalfWidth >= UpperLimit)
    {
        return;
    }
    Cuts[MiddleCut] = CutCentre - HalfWidth;
    Cuts.insert(Cuts.begin() + static_cast<std::ptrdiff_t>(MiddleCut) + 1, CutCentre + HalfWidth);
    AlleyCutIndex = MiddleCut;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                       SHEET BUILDER
//------------------------------------------------------------------------------------------------------------------------

struct GroundSheetBuilder
{
    GroundSheetBuilder(GroundNetwork& Output, uint64_t Seed)
        : Network(Output), Registry(Output.Surface),
          Random(Seed, Seed ^ 0x9e3779b97f4a7c15ull)
    {
    }

    GroundNetwork&     Network;
    VertexRegistry     Registry;
    DeterministicRandom Random;

    std::vector<GroundInterval> ColumnSeries;   // X direction pieces
    std::vector<GroundInterval> RowSeries;      // Z direction pieces

    std::vector<std::vector<double>> ColumnStripCuts;   // Interior cuts per block strip column
    std::vector<std::vector<double>> RowStripCuts;      // Interior cuts per block strip row
    std::vector<uint32_t>            ColumnAlleyCut;    // Alley band cut per block strip column
    std::vector<uint32_t>            RowAlleyCut;       // Alley band cut per block strip row

    [[nodiscard]] uint32_t ColumnCount() const { return Network.Specification.JunctionColumnCount; }
    [[nodiscard]] uint32_t RowCount() const { return Network.Specification.JunctionRowCount; }
    [[nodiscard]] uint32_t StripColumnCount() const { return ColumnCount() - 1; }
    [[nodiscard]] uint32_t StripRowCount() const { return RowCount() - 1; }

    [[nodiscard]] uint32_t JunctionIndexAt(uint32_t Column, uint32_t Row) const
    {
        return Row * ColumnCount() + Column;
    }

    [[nodiscard]] uint32_t BlockIndexAt(uint32_t Column, uint32_t Row) const
    {
        return Row * StripColumnCount() + Column;
    }

    // Junction columns and rows: nominal spacing, seeded per-column and per-row jitter, centred on the origin.
    void ResolveJunctionGrid()
    {
        const GroundNetworkSpecification& Specification = Network.Specification;
        const auto ResolvePositions = [&Specification](uint32_t Count, double Spacing, DeterministicRandom& Stream) {
            std::vector<double> Positions(Count, 0.0);
            for (uint32_t Index = 1; Index < Count; ++Index)
            {
                const double Jitter = (Stream.NextUnit() * 2.0 - 1.0) * Specification.JunctionSpacingJitter;
                Positions[Index] = Positions[Index - 1] + Spacing * (1.0 + Jitter);
            }
            const double Centre = 0.5 * Positions.back();
            for (double& Position : Positions)
            {
                Position -= Centre;
            }
            return Positions;
        };
        Network.ColumnPositions = ResolvePositions(ColumnCount(), Specification.JunctionSpacingX, Random);
        Network.RowPositions    = ResolvePositions(RowCount(), Specification.JunctionSpacingZ, Random);
    }

    void ResolveColumnSeries()
    {
        const GroundNetworkSpecification& Specification = Network.Specification;
        const double HalfWidth = Specification.RoadHalfWidth;
        const double PavementWidth = Specification.PavementWidth;
        const uint32_t StripColumns = StripColumnCount();

        ColumnStripCuts.assign(StripColumns, {});
        ColumnAlleyCut.assign(StripColumns, NoBand);
        for (uint32_t Strip = 0; Strip < StripColumns; ++Strip)
        {
            const bool AlleyDesired =
                Specification.AlleysEnabled && Random.NextUnit() < Specification.AlleyProbability;
            ResolveStripCuts(Network.ColumnPositions[Strip] + HalfWidth + PavementWidth,
                             Network.ColumnPositions[Strip + 1] - HalfWidth - PavementWidth,
                             Specification.PlotTargetSize, Specification.AlleyWidth, AlleyDesired,
                             ColumnStripCuts[Strip], ColumnAlleyCut[Strip]);
        }

        ColumnSeries.clear();
        const double FirstColumn = Network.ColumnPositions.front();
        const double LastColumn  = Network.ColumnPositions.back();
        AppendInterval(ColumnSeries, FirstColumn - HalfWidth - PavementWidth, FirstColumn - HalfWidth,
                       IntervalCategory::Pavement, 0, 0, false, Specification.EdgeTargetLength);
        AppendInterval(ColumnSeries, FirstColumn - HalfWidth, FirstColumn, IntervalCategory::Road, 0, 0, false,
                       Specification.EdgeTargetLength);
        for (uint32_t Strip = 0; Strip < StripColumns; ++Strip)
        {
            const std::vector<double>& Cuts = ColumnStripCuts[Strip];
            if (Cuts.size() < 2)
            {
                continue;
            }
            const uint32_t Column = Strip;
            AppendInterval(ColumnSeries, Network.ColumnPositions[Column], Network.ColumnPositions[Column] + HalfWidth,
                           IntervalCategory::Road, Column, Strip, false, Specification.EdgeTargetLength);
            AppendInterval(ColumnSeries, Network.ColumnPositions[Column] + HalfWidth,
                           Network.ColumnPositions[Column] + HalfWidth + PavementWidth, IntervalCategory::Pavement,
                           Column, Strip, false, Specification.EdgeTargetLength);
            for (size_t Cut = 0; Cut + 1 < Cuts.size(); ++Cut)
            {
                const bool AlleyBand = ColumnAlleyCut[Strip] == static_cast<uint32_t>(Cut);
                AppendInterval(ColumnSeries, Cuts[Cut], Cuts[Cut + 1], IntervalCategory::BlockInterior, Column, Strip,
                               AlleyBand, Specification.EdgeTargetLength);
            }
            AppendInterval(ColumnSeries, Network.ColumnPositions[Column + 1] - HalfWidth - PavementWidth,
                           Network.ColumnPositions[Column + 1] - HalfWidth, IntervalCategory::Pavement, Column + 1,
                           Strip, false, Specification.EdgeTargetLength);
            AppendInterval(ColumnSeries, Network.ColumnPositions[Column + 1] - HalfWidth,
                           Network.ColumnPositions[Column + 1], IntervalCategory::Road, Column + 1, Strip, false,
                           Specification.EdgeTargetLength);
        }
        AppendInterval(ColumnSeries, LastColumn, LastColumn + HalfWidth, IntervalCategory::Road,
                       ColumnCount() - 1, StripColumns - 1, false, Specification.EdgeTargetLength);
        AppendInterval(ColumnSeries, LastColumn + HalfWidth, LastColumn + HalfWidth + PavementWidth,
                       IntervalCategory::Pavement, ColumnCount() - 1, StripColumns - 1, false,
                       Specification.EdgeTargetLength);
    }

    void ResolveRowSeries()
    {
        const GroundNetworkSpecification& Specification = Network.Specification;
        const double HalfWidth = Specification.RoadHalfWidth;
        const double PavementWidth = Specification.PavementWidth;
        const uint32_t StripRows = StripRowCount();

        RowStripCuts.assign(StripRows, {});
        RowAlleyCut.assign(StripRows, NoBand);
        for (uint32_t Strip = 0; Strip < StripRows; ++Strip)
        {
            const bool AlleyDesired =
                Specification.AlleysEnabled && Random.NextUnit() < Specification.AlleyProbability;
            ResolveStripCuts(Network.RowPositions[Strip] + HalfWidth + PavementWidth,
                             Network.RowPositions[Strip + 1] - HalfWidth - PavementWidth,
                             Specification.PlotTargetSize, Specification.AlleyWidth, AlleyDesired,
                             RowStripCuts[Strip], RowAlleyCut[Strip]);
        }

        RowSeries.clear();
        const double FirstRow = Network.RowPositions.front();
        const double LastRow  = Network.RowPositions.back();
        AppendInterval(RowSeries, FirstRow - HalfWidth - PavementWidth, FirstRow - HalfWidth,
                       IntervalCategory::Pavement, 0, 0, false, Specification.EdgeTargetLength);
        AppendInterval(RowSeries, FirstRow - HalfWidth, FirstRow, IntervalCategory::Road, 0, 0, false,
                       Specification.EdgeTargetLength);
        for (uint32_t Strip = 0; Strip < StripRows; ++Strip)
        {
            const std::vector<double>& Cuts = RowStripCuts[Strip];
            if (Cuts.size() < 2)
            {
                continue;
            }
            const uint32_t Row = Strip;
            AppendInterval(RowSeries, Network.RowPositions[Row], Network.RowPositions[Row] + HalfWidth,
                           IntervalCategory::Road, Row, Strip, false, Specification.EdgeTargetLength);
            AppendInterval(RowSeries, Network.RowPositions[Row] + HalfWidth,
                           Network.RowPositions[Row] + HalfWidth + PavementWidth, IntervalCategory::Pavement, Row,
                           Strip, false, Specification.EdgeTargetLength);
            for (size_t Cut = 0; Cut + 1 < Cuts.size(); ++Cut)
            {
                const bool AlleyBand = RowAlleyCut[Strip] == static_cast<uint32_t>(Cut);
                AppendInterval(RowSeries, Cuts[Cut], Cuts[Cut + 1], IntervalCategory::BlockInterior, Row, Strip,
                               AlleyBand, Specification.EdgeTargetLength);
            }
            AppendInterval(RowSeries, Network.RowPositions[Row + 1] - HalfWidth - PavementWidth,
                           Network.RowPositions[Row + 1] - HalfWidth, IntervalCategory::Pavement, Row + 1, Strip,
                           false, Specification.EdgeTargetLength);
            AppendInterval(RowSeries, Network.RowPositions[Row + 1] - HalfWidth, Network.RowPositions[Row + 1],
                           IntervalCategory::Road, Row + 1, Strip, false, Specification.EdgeTargetLength);
        }
        AppendInterval(RowSeries, LastRow, LastRow + HalfWidth, IntervalCategory::Road, RowCount() - 1,
                       StripRows - 1, false, Specification.EdgeTargetLength);
        AppendInterval(RowSeries, LastRow + HalfWidth, LastRow + HalfWidth + PavementWidth,
                       IntervalCategory::Pavement, RowCount() - 1, StripRows - 1, false,
                       Specification.EdgeTargetLength);
    }

    void ResolveJunctions()
    {
        const GroundNetworkSpecification& Specification = Network.Specification;
        const double HalfWidth = Specification.RoadHalfWidth;
        const double PavingOffset = Specification.RoadHalfWidth + Specification.PavementWidth;
        const uint32_t Columns = ColumnCount();
        const uint32_t Rows = RowCount();
        Network.Junctions.assign(static_cast<size_t>(Columns) * Rows, JunctionSite{});
        for (uint32_t Row = 0; Row < Rows; ++Row)
        {
            for (uint32_t Column = 0; Column < Columns; ++Column)
            {
                JunctionSite& Junction = Network.Junctions[JunctionIndexAt(Column, Row)];
                Junction.Centre = {Network.ColumnPositions[Column], 0.0, Network.RowPositions[Row]};
                MakePlanQuad(Junction.Centre.X - HalfWidth, Junction.Centre.Z - HalfWidth,
                             Junction.Centre.X + HalfWidth, Junction.Centre.Z + HalfWidth, 0.0,
                             Junction.RoadCorner);
                MakePlanQuad(Junction.Centre.X - PavingOffset, Junction.Centre.Z - PavingOffset,
                             Junction.Centre.X + PavingOffset, Junction.Centre.Z + PavingOffset,
                             Specification.PavementHeight, Junction.PavingCorner);
            }
        }
    }

    void ResolveSegments()
    {
        const uint32_t Columns = ColumnCount();
        const uint32_t Rows = RowCount();
        const uint32_t FirstLengthwise = Columns * (Rows - 1);
        Network.Segments.assign(static_cast<size_t>(Rows) * (Columns - 1) + static_cast<size_t>(Columns) * (Rows - 1),
                                SegmentSite{});
        const double HalfWidth = Network.Specification.RoadHalfWidth;

        for (uint32_t Row = 0; Row < Rows; ++Row)
        {
            for (uint32_t Column = 0; Column + 1 < Columns; ++Column)
            {
                SegmentSite& Segment = Network.Segments[Row * (Columns - 1) + Column];
                Segment.StartJunctionIndex = JunctionIndexAt(Column, Row);
                Segment.EndJunctionIndex   = JunctionIndexAt(Column + 1, Row);
                Segment.Axis               = 0;
                Segment.CentrelineLength =
                    Network.ColumnPositions[Column + 1] - Network.ColumnPositions[Column];
                Segment.HalfWidth = HalfWidth;
                Network.Junctions[Segment.StartJunctionIndex].IncidentSegmentIndices.push_back(
                    static_cast<uint32_t>(Row * (Columns - 1) + Column));
                Network.Junctions[Segment.EndJunctionIndex].IncidentSegmentIndices.push_back(
                    static_cast<uint32_t>(Row * (Columns - 1) + Column));
            }
        }
        for (uint32_t Column = 0; Column < Columns; ++Column)
        {
            for (uint32_t Row = 0; Row + 1 < Rows; ++Row)
            {
                const uint32_t Index = FirstLengthwise + Column * (Rows - 1) + Row;
                SegmentSite&   Segment = Network.Segments[Index];
                Segment.StartJunctionIndex = JunctionIndexAt(Column, Row);
                Segment.EndJunctionIndex   = JunctionIndexAt(Column, Row + 1);
                Segment.Axis               = 1;
                Segment.CentrelineLength = Network.RowPositions[Row + 1] - Network.RowPositions[Row];
                Segment.HalfWidth = HalfWidth;
                Network.Junctions[Segment.StartJunctionIndex].IncidentSegmentIndices.push_back(Index);
                Network.Junctions[Segment.EndJunctionIndex].IncidentSegmentIndices.push_back(Index);
            }
        }
        for (JunctionSite& Junction : Network.Junctions)
        {
            Junction.Degree = static_cast<uint32_t>(Junction.IncidentSegmentIndices.size());
        }
    }

    void ResolveCrossings()
    {
        const GroundNetworkSpecification& Specification = Network.Specification;
        const double HalfWidth = Specification.RoadHalfWidth;
        const uint32_t Columns = ColumnCount();
        const uint32_t Rows = RowCount();
        Network.Crossings.clear();
        for (uint32_t Row = 0; Row + 1 < Rows; ++Row)
        {
            for (uint32_t Column = 0; Column + 1 < Columns; ++Column)
            {
                const double MinX = Network.ColumnPositions[Column] + HalfWidth;
                const double MaxX = Network.ColumnPositions[Column + 1] - HalfWidth;
                const double MinZ = Network.RowPositions[Row] + HalfWidth;
                const double MaxZ = Network.RowPositions[Row + 1] - HalfWidth;
                const double CentreX = 0.5 * (MinX + MaxX);
                const double CentreZ = 0.5 * (MinZ + MaxZ);
                const CrossingSite Crossings[4] = {
                    {{CentreX, Specification.PavementHeight, MinZ}, {1.0, 0.0, 0.0}, {0.0, 0.0, 1.0},
                     Specification.RampHalfLength, Specification.RampRun},
                    {{CentreX, Specification.PavementHeight, MaxZ}, {1.0, 0.0, 0.0}, {0.0, 0.0, -1.0},
                     Specification.RampHalfLength, Specification.RampRun},
                    {{MinX, Specification.PavementHeight, CentreZ}, {0.0, 0.0, 1.0}, {1.0, 0.0, 0.0},
                     Specification.RampHalfLength, Specification.RampRun},
                    {{MaxX, Specification.PavementHeight, CentreZ}, {0.0, 0.0, 1.0}, {-1.0, 0.0, 0.0},
                     Specification.RampHalfLength, Specification.RampRun}};
                for (const CrossingSite& Crossing : Crossings)
                {
                    Network.Crossings.push_back(Crossing);
                }
            }
        }
    }

    void ResolveBlocks()
    {
        const GroundNetworkSpecification& Specification = Network.Specification;
        const double PavingOffset = Specification.RoadHalfWidth + Specification.PavementWidth;
        Network.Blocks.clear();
        for (uint32_t Row = 0; Row + 1 < RowCount(); ++Row)
        {
            for (uint32_t Column = 0; Column + 1 < ColumnCount(); ++Column)
            {
                BlockSite Block;
                Block.ColumnIndex = Column;
                Block.RowIndex    = Row;
                MakePlanQuad(Network.ColumnPositions[Column] + PavingOffset,
                             Network.RowPositions[Row] + PavingOffset,
                             Network.ColumnPositions[Column + 1] - PavingOffset,
                             Network.RowPositions[Row + 1] - PavingOffset, Specification.PavementHeight,
                             Block.Corner);
                const float TintShift = static_cast<float>(Random.NextUnit() * 0.12 - 0.06);
                const float WarpShift = static_cast<float>(Random.NextUnit() * 0.05 - 0.025);
                Block.Tint = GroundColour{0.62f + TintShift, 0.62f + TintShift + WarpShift * 0.5f,
                                          0.60f + TintShift - WarpShift};
                const auto PlotCount = [](const std::vector<double>& Cuts, uint32_t AlleyCut) {
                    if (Cuts.size() < 2)
                    {
                        return 0u;
                    }
                    const uint32_t Intervals = static_cast<uint32_t>(Cuts.size() - 1);
                    return AlleyCut == NoBand ? Intervals : Intervals - 1;
                };
                Block.PlotColumnCount = PlotCount(ColumnStripCuts[Column], ColumnAlleyCut[Column]);
                Block.PlotRowCount    = PlotCount(RowStripCuts[Row], RowAlleyCut[Row]);
                Block.HasColumnAlley  = ColumnAlleyCut[Column] != NoBand;
                Block.HasRowAlley     = RowAlleyCut[Row] != NoBand;
                Network.Blocks.push_back(Block);
            }
        }
    }

    void AppendAlleys()
    {
        Network.Alleys.clear();
        for (const BlockSite& Block : Network.Blocks)
        {
            const auto Append = [this, &Block](const std::vector<double>& Cuts, uint32_t AlleyCut, uint32_t Axis) {
                if (AlleyCut == NoBand || AlleyCut + 1 >= Cuts.size())
                {
                    return;
                }
                AlleySite Alley;
                Alley.BlockIndex = BlockIndexAt(Block.ColumnIndex, Block.RowIndex);
                Alley.Axis       = Axis;
                Alley.Width      = Cuts[AlleyCut + 1] - Cuts[AlleyCut];
                const double CentreLine = 0.5 * (Cuts[AlleyCut] + Cuts[AlleyCut + 1]);
                if (Axis == 1)
                {
                    Alley.Centre     = {CentreLine, Network.Specification.PavementHeight, 0.5 * (Block.Corner[0].Z + Block.Corner[1].Z)};
                    Alley.StartPoint = {CentreLine, Network.Specification.PavementHeight, Block.Corner[0].Z};
                    Alley.EndPoint   = {CentreLine, Network.Specification.PavementHeight, Block.Corner[1].Z};
                }
                else
                {
                    Alley.Centre     = {0.5 * (Block.Corner[0].X + Block.Corner[3].X), Network.Specification.PavementHeight, CentreLine};
                    Alley.StartPoint = {Block.Corner[0].X, Network.Specification.PavementHeight, CentreLine};
                    Alley.EndPoint   = {Block.Corner[3].X, Network.Specification.PavementHeight, CentreLine};
                }
                Network.Alleys.push_back(Alley);
            };
            Append(ColumnStripCuts[Block.ColumnIndex], ColumnAlleyCut[Block.ColumnIndex], 1);
            Append(RowStripCuts[Block.RowIndex], RowAlleyCut[Block.RowIndex], 0);
        }
    }

    // 📝 One quad per (column piece, row piece). The category comes from the two interval categories,
    //    and the four heights come from the shared pavement height field, so neighbouring quads meet
    //    edge for edge with identical vertices.
    void AppendSheetQuads()
    {
        for (const GroundInterval& ColumnInterval : ColumnSeries)
        {
            for (const GroundInterval& RowInterval : RowSeries)
            {
                GroundQuad Quad;
                Quad.Category = GroundSurfaceCategory::Road;
                GroundColour Colour{0.16f, 0.16f, 0.17f};
                const bool ColumnRoad = ColumnInterval.Category == IntervalCategory::Road;
                const bool RowRoad    = RowInterval.Category == IntervalCategory::Road;
                const bool ColumnPavement = ColumnInterval.Category == IntervalCategory::Pavement;
                const bool RowPavement    = RowInterval.Category == IntervalCategory::Pavement;
                if (ColumnRoad && RowRoad)
                {
                    Quad.Category = GroundSurfaceCategory::Junction;
                    Colour = GroundColour{0.14f, 0.14f, 0.15f};
                }
                else if (ColumnRoad || RowRoad)
                {
                    Quad.Category = GroundSurfaceCategory::Road;
                }
                else if (ColumnInterval.AlleyBand || RowInterval.AlleyBand)
                {
                    Quad.Category = GroundSurfaceCategory::Alley;
                    Colour = GroundColour{0.45f, 0.44f, 0.42f};
                }
                else if (ColumnPavement || RowPavement)
                {
                    Quad.Category = GroundSurfaceCategory::Pavement;
                    Colour = GroundColour{0.62f, 0.62f, 0.60f};
                }
                else
                {
                    Quad.Category = GroundSurfaceCategory::Pavement;
                    Colour = Network.Blocks[BlockIndexAt(ColumnInterval.StripIndex, RowInterval.StripIndex)].Tint;
                }
                const double X0 = ColumnInterval.Start;
                const double X1 = ColumnInterval.End;
                const double Z0 = RowInterval.Start;
                const double Z1 = RowInterval.End;
                const GroundPoint Corner[4] = {{X0, EvaluateGroundHeight(Network, X0, Z0), Z0},
                                               {X0, EvaluateGroundHeight(Network, X0, Z1), Z1},
                                               {X1, EvaluateGroundHeight(Network, X1, Z1), Z1},
                                               {X1, EvaluateGroundHeight(Network, X1, Z0), Z0}};
                for (uint32_t Index = 0; Index < 4; ++Index)
                {
                    Quad.Corner[Index] = Registry.RequestVertex(Corner[Index]);
                }
                Quad.Colour = Colour;
                Network.Surface.Quads.push_back(Quad);
            }
        }
    }

    void AppendPlotsAndBuildings()
    {
        const GroundNetworkSpecification& Specification = Network.Specification;
        const double BaseHeight = Specification.PavementHeight;
        Network.Plots.clear();
        for (uint32_t BlockIndex = 0; BlockIndex < Network.Blocks.size(); ++BlockIndex)
        {
            const BlockSite& Block = Network.Blocks[BlockIndex];
            const std::vector<double>& XCuts = ColumnStripCuts[Block.ColumnIndex];
            const std::vector<double>& ZCuts = RowStripCuts[Block.RowIndex];
            const uint32_t ColumnAlley = ColumnAlleyCut[Block.ColumnIndex];
            const uint32_t RowAlley    = RowAlleyCut[Block.RowIndex];
            for (size_t ColumnCut = 0; ColumnCut + 1 < XCuts.size(); ++ColumnCut)
            {
                if (static_cast<uint32_t>(ColumnCut) == ColumnAlley)
                {
                    continue;
                }
                for (size_t RowCut = 0; RowCut + 1 < ZCuts.size(); ++RowCut)
                {
                    if (static_cast<uint32_t>(RowCut) == RowAlley)
                    {
                        continue;
                    }
                    PlotSite Plot;
                    Plot.BlockIndex = BlockIndex;
                    MakePlanQuad(XCuts[ColumnCut], ZCuts[RowCut], XCuts[ColumnCut + 1], ZCuts[RowCut + 1],
                                 BaseHeight, Plot.Corner);
                    const double PlotWidth  = std::abs(Plot.Corner[3].X - Plot.Corner[0].X);
                    const double PlotDepth  = std::abs(Plot.Corner[1].Z - Plot.Corner[0].Z);
                    const double InsetX = std::min(Specification.BuildingInset, 0.4 * PlotWidth);
                    const double InsetZ = std::min(Specification.BuildingInset, 0.4 * PlotDepth);
                    MakePlanQuad(Plot.Corner[0].X + InsetX, Plot.Corner[0].Z + InsetZ, Plot.Corner[3].X - InsetX,
                                 Plot.Corner[1].Z - InsetZ, BaseHeight, Plot.Footprint);
                    Plot.BuildingHeight =
                        Specification.BuildingHeightMinimum +
                        Random.NextUnit() * (Specification.BuildingHeightMaximum - Specification.BuildingHeightMinimum);
                    const float RedShift   = static_cast<float>(Random.NextUnit() * 0.22);
                    const float GreenShift = static_cast<float>(Random.NextUnit() * 0.16);
                    const float BlueShift  = static_cast<float>(Random.NextUnit() * 0.12);
                    const float RoofShift  = static_cast<float>(Random.NextUnit() * 0.14);
                    Plot.WallTint = GroundColour{0.42f + RedShift, 0.38f + GreenShift, 0.34f + BlueShift};
                    Plot.RoofTint = GroundColour{0.26f + RoofShift, 0.23f + RoofShift, 0.21f + RoofShift * 0.5f};
                    Network.Plots.push_back(Plot);
                    if (Specification.BuildingsEnabled)
                    {
                        AppendBuilding(Plot);
                    }
                }
            }
        }
    }

    void AppendBuilding(const PlotSite& Plot)
    {
        const double Top = Plot.Footprint[0].Y + Plot.BuildingHeight;
        for (uint32_t Edge = 0; Edge < 4; ++Edge)
        {
            const GroundPoint BottomStart = Plot.Footprint[Edge];
            const GroundPoint BottomEnd   = Plot.Footprint[(Edge + 1) % 4];
            GroundPoint TopStart = BottomStart;
            GroundPoint TopEnd   = BottomEnd;
            TopStart.Y = Top;
            TopEnd.Y   = Top;
            const GroundPoint Corner[4] = {BottomStart, BottomEnd, TopEnd, TopStart};
            GroundQuad Quad;
            for (uint32_t Index = 0; Index < 4; ++Index)
            {
                Quad.Corner[Index] = Registry.RequestVertex(Corner[Index]);
            }
            Quad.Category = GroundSurfaceCategory::BuildingWall;
            Quad.Colour   = Plot.WallTint;
            Network.Surface.Quads.push_back(Quad);
        }
        GroundQuad Roof;
        for (uint32_t Index = 0; Index < 4; ++Index)
        {
            GroundPoint Corner = Plot.Footprint[Index];
            Corner.Y = Top;
            Roof.Corner[Index] = Registry.RequestVertex(Corner);
        }
        Roof.Category = GroundSurfaceCategory::BuildingRoof;
        Roof.Colour   = Plot.RoofTint;
        Network.Surface.Quads.push_back(Roof);
    }

    [[nodiscard]] bool PointInsideSheet(double X, double Z) const
    {
        const double HalfWidth = Network.Specification.RoadHalfWidth;
        const double PavingWidth = Network.Specification.PavementWidth;
        const double MinX = Network.ColumnPositions.front() - HalfWidth - PavingWidth;
        const double MaxX = Network.ColumnPositions.back() + HalfWidth + PavingWidth;
        const double MinZ = Network.RowPositions.front() - HalfWidth - PavingWidth;
        const double MaxZ = Network.RowPositions.back() + HalfWidth + PavingWidth;
        return X > MinX && X < MaxX && Z > MinZ && Z < MaxZ;
    }

    // 📝 A fracture is a walk: the heading turns every stride, so one crack crosses several roads and
    //    paving faces in changing directions. Never a Voronoi or cell fracture.
    void AppendCracks()
    {
        if (!Network.Specification.CracksEnabled)
        {
            return;
        }
        const GroundColour CrackColour{0.04f, 0.04f, 0.05f};
        const double HalfWidth = 0.5 * Network.Specification.CrackWidth;
        uint32_t PlacedCount = 0;
        uint32_t AttemptCount = 0;
        while (PlacedCount < Network.Specification.CrackCount && AttemptCount < Network.Specification.CrackCount * 32)
        {
            ++AttemptCount;
            const double MinX = Network.ColumnPositions.front();
            const double MaxX = Network.ColumnPositions.back();
            const double MinZ = Network.RowPositions.front();
            const double MaxZ = Network.RowPositions.back();
            const double StartX = MinX + Random.NextUnit() * (MaxX - MinX);
            const double StartZ = MinZ + Random.NextUnit() * (MaxZ - MinZ);
            if (!PointInsideSheet(StartX, StartZ))
            {
                continue;
            }
            CrackPolyline Crack;
            Crack.Width = Network.Specification.CrackWidth;
            const double WalkLength = Network.Specification.CrackLength * (0.6 + Random.NextUnit() * 0.8);
            const uint32_t StepCount = std::max<uint32_t>(
                3, static_cast<uint32_t>(std::llround(WalkLength / std::max(0.5, Network.Specification.CrackStep))));
            double Heading = Random.NextUnit() * FullTurn;
            GroundPoint Point{StartX, 0.0, StartZ};
            for (uint32_t Step = 0; Step <= StepCount; ++Step)
            {
                Point.Y = EvaluateGroundHeight(Network, Point.X, Point.Z) + 0.015;
                Crack.Points.push_back(Point);
                const double Turn =
                    (Random.NextUnit() * 2.0 - 1.0) * Network.Specification.CrackTurn;
                Heading += Turn;
                Crack.TotalTurn += std::abs(Turn);
                const GroundPoint Next{Point.X + std::cos(Heading) * Network.Specification.CrackStep, 0.0,
                                       Point.Z + std::sin(Heading) * Network.Specification.CrackStep};
                if (!PointInsideSheet(Next.X, Next.Z))
                {
                    break;
                }
                Point = Next;
            }
            if (Crack.Points.size() < 3)
            {
                continue;
            }
            for (size_t Step = 0; Step + 1 < Crack.Points.size(); ++Step)
            {
                const GroundPoint Direction =
                    NormalisePlan(Subtract(Crack.Points[Step + 1], Crack.Points[Step]));
                if (LengthPlan(Direction) < UnitTolerance)
                {
                    continue;
                }
                const GroundPoint Side = Scale(PerpPlan(Direction), HalfWidth);
                const GroundPoint Start = Crack.Points[Step];
                const GroundPoint End   = Crack.Points[Step + 1];
                GroundPoint RightStart = Subtract(Start, Side);
                GroundPoint LeftStart  = Add(Start, Side);
                GroundPoint RightEnd   = Subtract(End, Side);
                GroundPoint LeftEnd    = Add(End, Side);
                // Each ribbon corner follows the ground under itself, then lifts clear of the face:
                // a crack crosses kerbs and ramps without ever sinking into the surface.
                const double Lift = 0.02;
                RightStart.Y = EvaluateGroundHeight(Network, RightStart.X, RightStart.Z) + Lift;
                LeftStart.Y  = EvaluateGroundHeight(Network, LeftStart.X, LeftStart.Z) + Lift;
                RightEnd.Y   = EvaluateGroundHeight(Network, RightEnd.X, RightEnd.Z) + Lift;
                LeftEnd.Y    = EvaluateGroundHeight(Network, LeftEnd.X, LeftEnd.Z) + Lift;
                const GroundPoint Corner[4] = {RightStart, LeftStart, LeftEnd, RightEnd};
                GroundQuad Quad;
                for (uint32_t Index = 0; Index < 4; ++Index)
                {
                    Quad.Corner[Index] = Registry.RequestVertex(Corner[Index]);
                }
                Quad.Category = GroundSurfaceCategory::Crack;
                Quad.Colour   = CrackColour;
                Network.Surface.Quads.push_back(Quad);
            }
            Network.Cracks.push_back(std::move(Crack));
            ++PlacedCount;
        }
    }

    void ResolveBoundaryLoop()
    {
        const double HalfWidth = Network.Specification.RoadHalfWidth;
        const double PavingWidth = Network.Specification.PavementWidth;
        const double MinX = Network.ColumnPositions.front() - HalfWidth - PavingWidth;
        const double MaxX = Network.ColumnPositions.back() + HalfWidth + PavingWidth;
        const double MinZ = Network.RowPositions.front() - HalfWidth - PavingWidth;
        const double MaxZ = Network.RowPositions.back() + HalfWidth + PavingWidth;
        Network.BoundaryLoop.clear();
        Network.BoundaryLoop.push_back({MinX, Network.Specification.PavementHeight, MinZ});
        Network.BoundaryLoop.push_back({MinX, Network.Specification.PavementHeight, MaxZ});
        Network.BoundaryLoop.push_back({MaxX, Network.Specification.PavementHeight, MaxZ});
        Network.BoundaryLoop.push_back({MaxX, Network.Specification.PavementHeight, MinZ});
    }
};

// 📝 Straightforward specification gate: a sheet needs two junctions per axis, positive widths and
//    enough room between the paving bands for at least one plot.
bool IsSpecificationAccepted(const GroundNetworkSpecification& Specification)
{
    if (Specification.JunctionColumnCount < 2 || Specification.JunctionRowCount < 2)
    {
        return false;
    }
    if (Specification.RoadHalfWidth <= 0.0 || Specification.PavementWidth <= 0.0)
    {
        return false;
    }
    if (Specification.PavementHeight < 0.0 || Specification.KerbBevelWidth <= 0.0)
    {
        return false;
    }
    if (Specification.EdgeTargetLength <= 0.0 || Specification.PlotTargetSize <= 0.0)
    {
        return false;
    }
    if (Specification.PavementWidth <= Specification.KerbBevelWidth)
    {
        return false;
    }
    if (Specification.CrackWidth < 0.0 || Specification.AlleyWidth < 0.0)
    {
        return false;
    }
    if (Specification.BuildingHeightMinimum > Specification.BuildingHeightMaximum)
    {
        return false;
    }
    const double PavingOffset = Specification.RoadHalfWidth + Specification.PavementWidth;
    const double MinimumBlock = 2.0 * PavingOffset + 4.0;
    if (Specification.JunctionSpacingX * (1.0 - Specification.JunctionSpacingJitter) < MinimumBlock)
    {
        return false;
    }
    if (Specification.JunctionSpacingZ * (1.0 - Specification.JunctionSpacingJitter) < MinimumBlock)
    {
        return false;
    }
    return true;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                       GENERATOR
//------------------------------------------------------------------------------------------------------------------------

bool GroundNetworkGenerator::Construct(const GroundNetworkSpecification& Specification, GroundNetwork& Output)
{
    Output = GroundNetwork{};
    if (!IsSpecificationAccepted(Specification))
    {
        return false;
    }
    Output.Specification = Specification;
    GroundSheetBuilder Builder(Output, Specification.Seed);
    Builder.ResolveJunctionGrid();
    Builder.ResolveColumnSeries();
    Builder.ResolveRowSeries();
    Builder.ResolveJunctions();
    Builder.ResolveSegments();
    Builder.ResolveBlocks();
    Builder.ResolveCrossings();
    Builder.AppendAlleys();
    Builder.AppendSheetQuads();
    Builder.AppendPlotsAndBuildings();
    Builder.AppendCracks();
    Builder.ResolveBoundaryLoop();
    ComputeGroundNormals(Output.Surface);
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                       HEIGHT FIELD
//------------------------------------------------------------------------------------------------------------------------

double EvaluateGroundHeight(const GroundNetwork& Network, double X, double Z)
{
    const GroundNetworkSpecification& Specification = Network.Specification;
    if (Network.ColumnPositions.empty() || Network.RowPositions.empty())
    {
        return 0.0;
    }
    double NearestColumn = 1e30;
    for (const double Column : Network.ColumnPositions)
    {
        NearestColumn = std::min(NearestColumn, std::abs(X - Column));
    }
    double NearestRow = 1e30;
    for (const double Row : Network.RowPositions)
    {
        NearestRow = std::min(NearestRow, std::abs(Z - Row));
    }
    const double RoadDistance = std::min(NearestColumn, NearestRow);
    const double EdgeOffset = RoadDistance - Specification.RoadHalfWidth;   // [m] - <0 inside the carriageway
    if (EdgeOffset <= 0.0)
    {
        return 0.0;
    }
    const double Rise = SmoothStep(EdgeOffset / Specification.KerbBevelWidth);
    double       Drop = 0.0;
    for (const CrossingSite& Crossing : Network.Crossings)
    {
        const GroundPoint Delta{X - Crossing.Centre.X, 0.0, Z - Crossing.Centre.Z};
        const double Along = std::abs(DotPlan(Delta, Crossing.Direction));
        if (Along >= Crossing.HalfLength)
        {
            continue;
        }
        const double Inward = DotPlan(Delta, Crossing.Inward);
        if (Inward < 0.0 || Inward >= Crossing.Run || Crossing.Run <= 0.0)
        {
            continue;
        }
        const double Window = (1.0 - SmoothStep(Along / Crossing.HalfLength)) *
                              (1.0 - SmoothStep(Inward / Crossing.Run));
        Drop = std::max(Drop, Window);
    }
    return Specification.PavementHeight * Rise * (1.0 - Drop);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                       SURFACE OPERATIONS
//------------------------------------------------------------------------------------------------------------------------

void WeldGroundSurface(GroundSurface& Target, const GroundSurface& Source)
{
    VertexRegistry Registry(Target);
    for (uint32_t Index = 0; Index < Target.Vertices.size(); ++Index)
    {
        Registry.RegisterExisting(Target.Vertices[Index].Position, Index);
    }
    std::vector<uint32_t> Remap(Source.Vertices.size(), 0);
    for (size_t Index = 0; Index < Source.Vertices.size(); ++Index)
    {
        Remap[Index] = Registry.RequestVertex(Source.Vertices[Index].Position);
    }
    for (const GroundQuad& Quad : Source.Quads)
    {
        GroundQuad Welded = Quad;
        for (uint32_t Corner = 0; Corner < 4; ++Corner)
        {
            Welded.Corner[Corner] = Remap[Quad.Corner[Corner]];
        }
        Target.Quads.push_back(Welded);
    }
}

void ComputeGroundNormals(GroundSurface& Surface)
{
    for (GroundVertex& Vertex : Surface.Vertices)
    {
        Vertex.Normal = GroundPoint{};
    }
    for (const GroundQuad& Quad : Surface.Quads)
    {
        // Newell accumulation over all four corners: area weighted and exact for non-planar quads.
        GroundPoint Normal;
        for (uint32_t Corner = 0; Corner < 4; ++Corner)
        {
            const GroundPoint& Current = Surface.Vertices[Quad.Corner[Corner]].Position;
            const GroundPoint& Following = Surface.Vertices[Quad.Corner[(Corner + 1) % 4]].Position;
            Normal.X += (Current.Y - Following.Y) * (Current.Z + Following.Z);
            Normal.Y += (Current.Z - Following.Z) * (Current.X + Following.X);
            Normal.Z += (Current.X - Following.X) * (Current.Y + Following.Y);
        }
        for (uint32_t Corner = 0; Corner < 4; ++Corner)
        {
            GroundPoint& Accumulated = Surface.Vertices[Quad.Corner[Corner]].Normal;
            Accumulated = Add(Accumulated, Normal);
        }
    }
    for (GroundVertex& Vertex : Surface.Vertices)
    {
        const double Magnitude = std::sqrt(Vertex.Normal.X * Vertex.Normal.X + Vertex.Normal.Y * Vertex.Normal.Y +
                                           Vertex.Normal.Z * Vertex.Normal.Z);
        if (Magnitude > UnitTolerance)
        {
            Vertex.Normal = Scale(Vertex.Normal, 1.0 / Magnitude);
        }
    }
}

bool ExtractJunctionFaceLoop(const GroundSurface& Surface, const JunctionSite& Junction, std::vector<uint32_t>& Loop)
{
    Loop.clear();
    const double HalfWidth = std::abs(Junction.RoadCorner[0].X - Junction.Centre.X);   // [m]
    const double EdgeTolerance = 1e-6;
    std::vector<uint32_t> Candidates;
    for (uint32_t Index = 0; Index < Surface.Vertices.size(); ++Index)
    {
        const GroundPoint& Position = Surface.Vertices[Index].Position;
        const double OffsetX = std::abs(Position.X - Junction.Centre.X);
        const double OffsetZ = std::abs(Position.Z - Junction.Centre.Z);
        if (OffsetX > HalfWidth + EdgeTolerance || OffsetZ > HalfWidth + EdgeTolerance)
        {
            continue;
        }
        const bool OnSide = std::abs(OffsetX - HalfWidth) < EdgeTolerance ||
                            std::abs(OffsetZ - HalfWidth) < EdgeTolerance;
        if (!OnSide || std::abs(Position.Y) > EdgeTolerance)
        {
            continue;
        }
        Candidates.push_back(Index);
    }
    if (Candidates.size() < 4)
    {
        return false;
    }
    // Descending plan angle keeps the loop in +Y winding: clockwise in (X, Z), so the face normal is up.
    std::sort(Candidates.begin(), Candidates.end(), [&Surface, &Junction](uint32_t First, uint32_t Second) {
        const GroundPoint& A = Surface.Vertices[First].Position;
        const GroundPoint& B = Surface.Vertices[Second].Position;
        const double AngleA = std::atan2(A.Z - Junction.Centre.Z, A.X - Junction.Centre.X);
        const double AngleB = std::atan2(B.Z - Junction.Centre.Z, B.X - Junction.Centre.X);
        if (AngleA != AngleB)
        {
            return AngleA > AngleB;
        }
        return First < Second;
    });
    Loop = std::move(Candidates);
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                       VALIDATION
//------------------------------------------------------------------------------------------------------------------------

GroundSurfaceValidation ValidateGroundSurface(const GroundSurface& Surface)
{
    GroundSurfaceValidation Report;
    Report.VertexCount = static_cast<uint32_t>(Surface.Vertices.size());
    Report.QuadCount   = static_cast<uint32_t>(Surface.Quads.size());
    if (Surface.Quads.empty())
    {
        Report.Failures.push_back("surface holds no quads");
        return Report;
    }
    struct EdgeRecord
    {
        uint32_t    UseCount    = 0;
        uint32_t    GroundCount = 0;
        GroundPoint Start;
        GroundPoint End;
    };
    std::map<std::pair<PositionKey, PositionKey>, EdgeRecord> EdgeUse;
    std::map<std::array<uint32_t, 4>, uint32_t>               QuadUse;
    double SheetMinX = 1e30;
    double SheetMaxX = -1e30;
    double SheetMinZ = 1e30;
    double SheetMaxZ = -1e30;
    for (const GroundQuad& Quad : Surface.Quads)
    {
        switch (Quad.Category)
        {
            case GroundSurfaceCategory::Road: Report.RoadQuadCount++; break;
            case GroundSurfaceCategory::Junction: Report.JunctionQuadCount++; break;
            case GroundSurfaceCategory::Pavement: Report.PavementQuadCount++; break;
            case GroundSurfaceCategory::Alley: Report.AlleyQuadCount++; break;
            default: break;
        }
        if (Quad.Corner[0] >= Surface.Vertices.size() || Quad.Corner[1] >= Surface.Vertices.size() ||
            Quad.Corner[2] >= Surface.Vertices.size() || Quad.Corner[3] >= Surface.Vertices.size())
        {
            Report.Failures.push_back("quad corner index out of range");
            continue;
        }
        bool Distinct = true;
        for (uint32_t First = 0; First < 4; ++First)
        {
            for (uint32_t Second = First + 1; Second < 4; ++Second)
            {
                if (Quad.Corner[First] == Quad.Corner[Second])
                {
                    Distinct = false;
                }
            }
        }
        if (!Distinct)
        {
            Report.Failures.push_back("quad corners are not four distinct vertices");
            continue;
        }
        GroundPoint Normal;
        for (uint32_t Corner = 0; Corner < 4; ++Corner)
        {
            const GroundPoint& Current = Surface.Vertices[Quad.Corner[Corner]].Position;
            const GroundPoint& Following = Surface.Vertices[Quad.Corner[(Corner + 1) % 4]].Position;
            Normal.X += (Current.Y - Following.Y) * (Current.Z + Following.Z);
            Normal.Y += (Current.Z - Following.Z) * (Current.X + Following.X);
            Normal.Z += (Current.X - Following.X) * (Current.Y + Following.Y);
        }
        const double TwiceArea = std::sqrt(Normal.X * Normal.X + Normal.Y * Normal.Y + Normal.Z * Normal.Z);
        if (TwiceArea < 1e-9)
        {
            Report.Failures.push_back("quad has zero area");
        }
        else if (Quad.Category != GroundSurfaceCategory::BuildingWall && Normal.Y <= 0.0)
        {
            Report.Failures.push_back("quad does not face up");
        }
        std::array<uint32_t, 4> SortedCorners = {Quad.Corner[0], Quad.Corner[1], Quad.Corner[2], Quad.Corner[3]};
        std::sort(SortedCorners.begin(), SortedCorners.end());
        QuadUse[SortedCorners]++;
        const bool Ground = Quad.Category == GroundSurfaceCategory::Road ||
                            Quad.Category == GroundSurfaceCategory::Junction ||
                            Quad.Category == GroundSurfaceCategory::Pavement ||
                            Quad.Category == GroundSurfaceCategory::Alley;
        for (uint32_t Edge = 0; Edge < 4; ++Edge)
        {
            const GroundPoint& Start = Surface.Vertices[Quad.Corner[Edge]].Position;
            const GroundPoint& End = Surface.Vertices[Quad.Corner[(Edge + 1) % 4]].Position;
            if (Ground)
            {
                SheetMinX = std::min(SheetMinX, std::min(Start.X, End.X));
                SheetMaxX = std::max(SheetMaxX, std::max(Start.X, End.X));
                SheetMinZ = std::min(SheetMinZ, std::min(Start.Z, End.Z));
                SheetMaxZ = std::max(SheetMaxZ, std::max(Start.Z, End.Z));
            }
            const PositionKey First  = QuantisePosition(Start);
            const PositionKey Second = QuantisePosition(End);
            const auto        Key = First < Second ? std::make_pair(First, Second) : std::make_pair(Second, First);
            EdgeRecord& Record = EdgeUse[Key];
            if (Record.UseCount == 0)
            {
                Record.Start = Start;
                Record.End   = End;
            }
            Record.UseCount++;
            if (Ground)
            {
                Record.GroundCount++;
            }
        }
    }
    for (const auto& Entry : QuadUse)
    {
        if (Entry.second > 1)
        {
            Report.Failures.push_back("duplicate quad");
        }
    }
    const double OutlineTolerance = 1e-6;
    const auto OnOutline = [&](const GroundPoint& Position) {
        return std::abs(Position.X - SheetMinX) < OutlineTolerance ||
               std::abs(Position.X - SheetMaxX) < OutlineTolerance ||
               std::abs(Position.Z - SheetMinZ) < OutlineTolerance ||
               std::abs(Position.Z - SheetMaxZ) < OutlineTolerance;
    };
    for (const auto& Entry : EdgeUse)
    {
        if (Entry.second.UseCount == 1)
        {
            Report.BoundaryEdgeCount++;
            // A ground quad edge with a single user is sheet boundary: it must sit on the sheet
            // outline, otherwise the sheet has a hole or a T-junction inside it.
            if (Entry.second.GroundCount == 1)
            {
                Report.GroundBoundaryEdgeCount++;
                if (!OnOutline(Entry.second.Start) || !OnOutline(Entry.second.End))
                {
                    Report.Failures.push_back("ground boundary edge leaves the sheet outline");
                }
            }
        }
        else if (Entry.second.UseCount == 2)
        {
            Report.SharedEdgeCount++;
        }
        else
        {
            Report.Failures.push_back("edge used by more than two quads");
        }
    }
    Report.Passed = Report.Failures.empty();
    return Report;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                       HASHING
//------------------------------------------------------------------------------------------------------------------------

uint64_t HashGroundSurface(const GroundSurface& Surface)
{
    uint64_t Digest = 0xcbf29ce484222325ull;
    const auto Mix = [&Digest](uint64_t Value) {
        Digest ^= Value;
        Digest *= 0x100000001b3ull;
    };
    Mix(static_cast<uint64_t>(Surface.Vertices.size()));
    for (const GroundVertex& Vertex : Surface.Vertices)
    {
        Mix(static_cast<uint64_t>(std::llround(Vertex.Position.X * 1000.0)));
        Mix(static_cast<uint64_t>(std::llround(Vertex.Position.Y * 1000.0)));
        Mix(static_cast<uint64_t>(std::llround(Vertex.Position.Z * 1000.0)));
    }
    Mix(static_cast<uint64_t>(Surface.Quads.size()));
    for (const GroundQuad& Quad : Surface.Quads)
    {
        for (uint32_t Corner = 0; Corner < 4; ++Corner)
        {
            Mix(Quad.Corner[Corner]);
        }
        Mix(static_cast<uint64_t>(Quad.Category));
        Mix(static_cast<uint64_t>(std::llround(Quad.Colour.Red * 255.0f)));
        Mix(static_cast<uint64_t>(std::llround(Quad.Colour.Green * 255.0f)));
        Mix(static_cast<uint64_t>(std::llround(Quad.Colour.Blue * 255.0f)));
    }
    return Digest;
}

} // namespace Frontier

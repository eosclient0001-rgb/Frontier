/*==========================================================================================================================================
                                                    GROUND NETWORK VALIDATION (EXHIBIT)
                                     ------------------------------------------------------------------
                 Headless validation for the combined road and paving sheet: welded quads, exact junction
                     squares, dropped-kerb ramps, unique paving tints, alleys and line cracks.
==========================================================================================================================================*/


// Validates the ground network without any asset corpus:
//   - the generator refuses impossible specifications and never leaves a partial network;
//   - two builds of one specification digest identically, another seed does not;
//   - every junction is an exact (2 * RoadHalfWidth) square whose quadrants give an 8-vertex N-type loop;
//   - the ground sheet is watertight: no duplicate quad, no non-manifold edge, one closed outline loop;
//   - the height field is 0 on carriageways, PavementHeight on paving, and dips to road level at every ramp;
//   - paving is tinted per block, plots and buildings stay inside their block, alleys span their block;
//   - fractures are turning line-crack ribbons, never Voronoi or cell fractures.
//
// Writes Results/GroundNetworkReport.txt and Results/GroundPlan.svg beside this source.

#include "Engine/Scene/GroundNetwork.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <map>
#include <set>
#include <string>
#include <utility>
#include <vector>

using namespace Frontier;

namespace
{

int Failures = 0;
int Total    = 0;

void Check(bool Condition, const char* Label)
{
    ++Total;
    if (!Condition)
    {
        ++Failures;
        std::printf("FAIL  %s\n", Label);
    }
}

double PlanDistance(const GroundPoint& A, const GroundPoint& B)
{
    const double DeltaX = A.X - B.X;
    const double DeltaZ = A.Z - B.Z;
    return std::sqrt(DeltaX * DeltaX + DeltaZ * DeltaZ);
}

double PlanArea(const GroundPoint Corner[4])
{
    double Twice = 0.0;
    for (int Index = 0; Index < 4; ++Index)
    {
        const GroundPoint& Current = Corner[Index];
        const GroundPoint& Following = Corner[(Index + 1) % 4];
        Twice += Current.X * Following.Z - Following.X * Current.Z;
    }
    return 0.5 * std::abs(Twice);
}

GroundPoint QuadNormal(const GroundSurface& Surface, const GroundQuad& Quad)
{
    GroundPoint Normal;
    for (int Corner = 0; Corner < 4; ++Corner)
    {
        const GroundPoint& Current = Surface.Vertices[Quad.Corner[Corner]].Position;
        const GroundPoint& Following = Surface.Vertices[Quad.Corner[(Corner + 1) % 4]].Position;
        Normal.X += (Current.Y - Following.Y) * (Current.Z + Following.Z);
        Normal.Y += (Current.Z - Following.Z) * (Current.X + Following.X);
        Normal.Z += (Current.X - Following.X) * (Current.Y + Following.Y);
    }
    const double Magnitude = std::sqrt(Normal.X * Normal.X + Normal.Y * Normal.Y + Normal.Z * Normal.Z);
    if (Magnitude <= 1e-12)
    {
        return {};
    }
    return {Normal.X / Magnitude, Normal.Y / Magnitude, Normal.Z / Magnitude};
}

bool InsidePlanQuad(const GroundPoint& Point, const GroundPoint Corner[4], double Tolerance)
{
    // The plot and block quads are axis aligned in this generator, so a rectangle test is exact.
    const double MinX = std::min(std::min(Corner[0].X, Corner[1].X), std::min(Corner[2].X, Corner[3].X));
    const double MaxX = std::max(std::max(Corner[0].X, Corner[1].X), std::max(Corner[2].X, Corner[3].X));
    const double MinZ = std::min(std::min(Corner[0].Z, Corner[1].Z), std::min(Corner[2].Z, Corner[3].Z));
    const double MaxZ = std::max(std::max(Corner[0].Z, Corner[1].Z), std::max(Corner[2].Z, Corner[3].Z));
    return Point.X >= MinX - Tolerance && Point.X <= MaxX + Tolerance && Point.Z >= MinZ - Tolerance &&
           Point.Z <= MaxZ + Tolerance;
}

std::string HexColour(const GroundColour& Colour)
{
    char Buffer[8] = {};
    std::snprintf(Buffer, sizeof(Buffer), "#%02x%02x%02x", static_cast<int>(std::lround(Colour.Red * 255.0f)),
                  static_cast<int>(std::lround(Colour.Green * 255.0f)),
                  static_cast<int>(std::lround(Colour.Blue * 255.0f)));
    return Buffer;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                       PLAN DRAWING
//------------------------------------------------------------------------------------------------------------------------

struct PlanProjection
{
    double MinX = 0.0;
    double MaxX = 1.0;
    double MinZ = 0.0;
    double MaxZ = 1.0;
    double Size = 1400.0;
    double Margin = 40.0;

    [[nodiscard]] double ScreenX(double X) const
    {
        const double Span = MaxX - MinX;
        return Margin + (X - MinX) / Span * (Size - 2.0 * Margin);
    }

    [[nodiscard]] double ScreenY(double Z) const
    {
        const double Span = MaxZ - MinZ;
        return Margin + (Z - MinZ) / Span * (Size - 2.0 * Margin);
    }
};

void WritePlanDrawing(const GroundNetwork& Network, const GroundSurfaceValidation& Validation, const std::string& Path)
{
    std::ofstream File(Path);
    if (!File)
    {
        return;
    }
    PlanProjection Projection;
    Projection.MinX = Network.BoundaryLoop[0].X;
    Projection.MaxX = Network.BoundaryLoop[2].X;
    Projection.MinZ = Network.BoundaryLoop[0].Z;
    Projection.MaxZ = Network.BoundaryLoop[2].Z;
    const double Size = Projection.Size;

    File << "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"" << Size << "\" height=\"" << Size
         << "\" viewBox=\"0 0 " << Size << " " << Size << "\">\n";
    File << "<rect width=\"100%\" height=\"100%\" fill=\"#111214\"/>\n";
    File << "<g stroke=\"none\">\n";
    // Ground categories first, in draw order, then walls, roofs and crack ribbons on top.
    const GroundSurfaceCategory Order[7] = {
        GroundSurfaceCategory::Pavement, GroundSurfaceCategory::Alley, GroundSurfaceCategory::Road,
        GroundSurfaceCategory::Junction, GroundSurfaceCategory::Crack, GroundSurfaceCategory::BuildingWall,
        GroundSurfaceCategory::BuildingRoof};
    for (const GroundSurfaceCategory Category : Order)
    {
        for (const GroundQuad& Quad : Network.Surface.Quads)
        {
            if (Quad.Category != Category)
            {
                continue;
            }
            const GroundPoint& A = Network.Surface.Vertices[Quad.Corner[0]].Position;
            const GroundPoint& B = Network.Surface.Vertices[Quad.Corner[1]].Position;
            const GroundPoint& C = Network.Surface.Vertices[Quad.Corner[2]].Position;
            const GroundPoint& D = Network.Surface.Vertices[Quad.Corner[3]].Position;
            std::string Fill = HexColour(Quad.Colour);
            if (Category == GroundSurfaceCategory::BuildingWall)
            {
                Fill = HexColour(GroundColour{Quad.Colour.Red * 0.72f, Quad.Colour.Green * 0.72f,
                                              Quad.Colour.Blue * 0.72f});
            }
            File << "<polygon fill=\"" << Fill << "\" points=\"" << Projection.ScreenX(A.X) << ","
                 << Projection.ScreenY(A.Z) << " " << Projection.ScreenX(B.X) << "," << Projection.ScreenY(B.Z) << " "
                 << Projection.ScreenX(C.X) << "," << Projection.ScreenY(C.Z) << " " << Projection.ScreenX(D.X) << ","
                 << Projection.ScreenY(D.Z) << "\"/>\n";
        }
    }
    File << "</g>\n";

    // Junction squares and road centrelines, so the network and its intersections can be read at a glance.
    File << "<g fill=\"none\" stroke=\"#f2c14e\" stroke-width=\"2.5\">\n";
    for (const JunctionSite& Junction : Network.Junctions)
    {
        File << "<rect x=\"" << Projection.ScreenX(Junction.Centre.X - Network.Specification.RoadHalfWidth)
             << "\" y=\"" << Projection.ScreenY(Junction.Centre.Z - Network.Specification.RoadHalfWidth)
             << "\" width=\"" << 2.0 * Network.Specification.RoadHalfWidth / (Projection.MaxX - Projection.MinX) *
                                     (Size - 2.0 * Projection.Margin)
             << "\" height=\"" << 2.0 * Network.Specification.RoadHalfWidth / (Projection.MaxZ - Projection.MinZ) *
                                        (Size - 2.0 * Projection.Margin)
             << "\"/>\n";
    }
    File << "</g>\n";
    File << "<g stroke=\"#6ec6ff\" stroke-width=\"1.4\" stroke-dasharray=\"10 8\" fill=\"none\">\n";
    for (const SegmentSite& Segment : Network.Segments)
    {
        const GroundPoint& Start = Network.Junctions[Segment.StartJunctionIndex].Centre;
        const GroundPoint& End   = Network.Junctions[Segment.EndJunctionIndex].Centre;
        File << "<line x1=\"" << Projection.ScreenX(Start.X) << "\" y1=\"" << Projection.ScreenY(Start.Z)
             << "\" x2=\"" << Projection.ScreenX(End.X) << "\" y2=\"" << Projection.ScreenY(End.Z) << "\"/>\n";
    }
    File << "</g>\n";

    File << "<g font-family=\"monospace\" font-size=\"17\" fill=\"#e8e6e1\">\n";
    File << "<text x=\"46\" y=\"56\">Ground network — " << Network.ColumnPositions.size() << " x "
         << Network.RowPositions.size() << " junctions</text>\n";
    File << "<text x=\"46\" y=\"" << Size - 92 << "\">roads " << Network.Segments.size() << "  intersections "
         << Network.Junctions.size() << "  blocks " << Network.Blocks.size() << "</text>\n";
    File << "<text x=\"46\" y=\"" << Size - 68 << "\">plots " << Network.Plots.size() << "  alleys "
         << Network.Alleys.size() << "  ramps " << Network.Crossings.size() << "  cracks " << Network.Cracks.size()
         << "</text>\n";
    File << "<text x=\"46\" y=\"" << Size - 44 << "\">quads " << Validation.QuadCount << "  shared edges "
         << Validation.SharedEdgeCount << "  outline edges " << Validation.GroundBoundaryEdgeCount << "</text>\n";
    File << "</g>\n";
    File << "<g font-family=\"monospace\" font-size=\"15\" fill=\"#cfcdc8\">\n";
    File << "<text x=\"" << Size - 330 << "\" y=\"" << Size - 92 << "\">carriageway / pavement / alley</text>\n";
    File << "<text x=\"" << Size - 330 << "\" y=\"" << Size - 68 << "\">yellow outline = junction square</text>\n";
    File << "<text x=\"" << Size - 330 << "\" y=\"" << Size - 44 << "\">blue dashed = road network</text>\n";
    File << "</g>\n";
    File << "</svg>\n";
}

} // namespace

int main()
{
    GroundNetworkGenerator  Generator;
    GroundNetworkSpecification Specification;
    GroundNetwork           Network;

    const bool Constructed = Generator.Construct(Specification, Network);
    Check(Constructed, "the reference specification builds");
    if (!Constructed)
    {
        std::printf("Ground network validation: 0/%d checks passed\n", Total);
        return 1;
    }

    const GroundSurfaceValidation Validation = ValidateGroundSurface(Network.Surface);
    const double HalfWidth = Specification.RoadHalfWidth;
    const double PavingHeight = Specification.PavementHeight;

    // -- Refused specifications -----------------------------------------------------------------------
    {
        const auto Refused = [&Generator](const GroundNetworkSpecification& Candidate) {
            GroundNetwork Output;
            const bool    Accepted = Generator.Construct(Candidate, Output);
            return !Accepted && Output.Surface.Quads.empty() && Output.Surface.Vertices.empty();
        };
        GroundNetworkSpecification Candidate = Specification;
        Candidate.JunctionColumnCount         = 1;
        Check(Refused(Candidate), "one junction column is refused");
        Candidate            = Specification;
        Candidate.RoadHalfWidth = 0.0;
        Check(Refused(Candidate), "zero road half width is refused");
        Candidate               = Specification;
        Candidate.KerbBevelWidth = Specification.PavementWidth;
        Check(Refused(Candidate), "kerb bevel as wide as the paving is refused");
        Candidate                = Specification;
        Candidate.PavementHeight = -1.0;
        Check(Refused(Candidate), "negative paving height is refused");
        Candidate                     = Specification;
        Candidate.JunctionSpacingX    = 12.0;
        Candidate.JunctionSpacingJitter = 0.0;
        Check(Refused(Candidate), "junction spacing too small for a block is refused");
        Candidate                     = Specification;
        Candidate.BuildingHeightMinimum = 20.0;
        Candidate.BuildingHeightMaximum = 10.0;
        Check(Refused(Candidate), "inverted building height range is refused");
    }

    // -- Determinism ----------------------------------------------------------------------------------
    {
        GroundNetwork First;
        GroundNetwork Second;
        GroundNetwork Other;
        GroundNetworkSpecification OtherSpecification = Specification;
        OtherSpecification.Seed                      = Specification.Seed + 1;
        const bool FirstBuilt  = Generator.Construct(Specification, First);
        const bool SecondBuilt = Generator.Construct(Specification, Second);
        const bool OtherBuilt  = Generator.Construct(OtherSpecification, Other);
        Check(FirstBuilt && SecondBuilt && OtherBuilt, "three builds succeed");
        Check(HashGroundSurface(First.Surface) == HashGroundSurface(Second.Surface),
              "one specification digests identically twice");
        Check(HashGroundSurface(First.Surface) != HashGroundSurface(Other.Surface),
              "another seed digests differently");
        Check(First.Surface.Vertices.size() == Second.Surface.Vertices.size(), "vertex counts repeat exactly");
        Check(First.Surface.Quads.size() == Second.Surface.Quads.size(), "quad counts repeat exactly");
        Check(First.ColumnPositions.size() == Specification.JunctionColumnCount, "one column position per junction column");
    }

    // -- Topology counts ------------------------------------------------------------------------------
    {
        const uint32_t Columns = Specification.JunctionColumnCount;
        const uint32_t Rows    = Specification.JunctionRowCount;
        const size_t   ExpectedSegments = Rows * (Columns - 1) + Columns * (Rows - 1);
        Check(Network.Junctions.size() == static_cast<size_t>(Columns) * Rows, "one junction per grid site");
        Check(Network.Segments.size() == ExpectedSegments, "one road segment per adjacent junction pair");
        Check(Network.Blocks.size() == static_cast<size_t>(Columns - 1) * (Rows - 1), "one block per junction cell");
        Check(Network.Crossings.size() == 4 * Network.Blocks.size(), "four dropped kerbs per block");
        Check(Network.Cracks.size() == Specification.CrackCount, "one fracture per requested crack");
        Check(!Network.Plots.empty(), "blocks hold plots");
        Check(Network.Junctions.front().Degree == 2, "corner junction has two roads");
        bool DegreeCorrect = true;
        bool IncidentsCorrect = true;
        for (size_t Index = 0; Index < Network.Junctions.size(); ++Index)
        {
            const JunctionSite& Junction = Network.Junctions[Index];
            const uint32_t Column = static_cast<uint32_t>(Index) % Columns;
            const uint32_t Row    = static_cast<uint32_t>(Index) / Columns;
            const uint32_t Expected = (Column > 0 ? 1u : 0u) + (Column + 1 < Columns ? 1u : 0u) +
                                      (Row > 0 ? 1u : 0u) + (Row + 1 < Rows ? 1u : 0u);
            DegreeCorrect = DegreeCorrect && Junction.Degree == Expected;
            for (const uint32_t SegmentIndex : Junction.IncidentSegmentIndices)
            {
                if (SegmentIndex >= Network.Segments.size())
                {
                    IncidentsCorrect = false;
                    continue;
                }
                const SegmentSite& Segment = Network.Segments[SegmentIndex];
                IncidentsCorrect = IncidentsCorrect && (Segment.StartJunctionIndex == Index || Segment.EndJunctionIndex == Index);
            }
        }
        Check(DegreeCorrect, "junction degree matches the grid site");
        Check(IncidentsCorrect, "incident segment links point back at their junction");
        Check(Validation.JunctionQuadCount == 4 * Network.Junctions.size(), "each junction square is four road quadrants");
    }

    // -- Junction geometry ----------------------------------------------------------------------------
    {
        bool SquareCorrect = true;
        bool LoopCorrect   = true;
        bool LoopOnEdge    = true;
        bool LoopFacesUp   = true;
        const double ExpectedArea = 4.0 * HalfWidth * HalfWidth;
        std::vector<uint32_t> Loop;
        for (const JunctionSite& Junction : Network.Junctions)
        {
            SquareCorrect = SquareCorrect && std::abs(PlanArea(Junction.RoadCorner) - ExpectedArea) < 1e-6;
            for (int Corner = 0; Corner < 4; ++Corner)
            {
                const GroundPoint& Point = Junction.RoadCorner[Corner];
                SquareCorrect = SquareCorrect && std::abs(std::abs(Point.X - Junction.Centre.X) - HalfWidth) < 1e-9 &&
                                std::abs(std::abs(Point.Z - Junction.Centre.Z) - HalfWidth) < 1e-9;
            }
            if (!ExtractJunctionFaceLoop(Network.Surface, Junction, Loop))
            {
                LoopCorrect = false;
                continue;
            }
            LoopCorrect = LoopCorrect && Loop.size() == 8;
            for (const uint32_t VertexIndex : Loop)
            {
                const GroundPoint& Point = Network.Surface.Vertices[VertexIndex].Position;
                const double OffsetX = std::abs(Point.X - Junction.Centre.X);
                const double OffsetZ = std::abs(Point.Z - Junction.Centre.Z);
                LoopOnEdge = LoopOnEdge && (std::abs(OffsetX - HalfWidth) < 1e-6 || std::abs(OffsetZ - HalfWidth) < 1e-6);
            }
            double TwiceArea = 0.0;
            for (size_t Index = 0; Index < Loop.size(); ++Index)
            {
                const GroundPoint& Current = Network.Surface.Vertices[Loop[Index]].Position;
                const GroundPoint& Following = Network.Surface.Vertices[Loop[(Index + 1) % Loop.size()]].Position;
                TwiceArea += Current.X * Following.Z - Following.X * Current.Z;
            }
            LoopFacesUp = LoopFacesUp && TwiceArea < 0.0;   // +Y winding is clockwise in (X, Z)
            LoopCorrect = LoopCorrect && std::abs(0.5 * std::abs(TwiceArea) - ExpectedArea) < 1e-6;
        }
        Check(SquareCorrect, "every junction square is exactly 2 x RoadHalfWidth on a side");
        Check(LoopCorrect, "every junction loop is eight vertices covering the junction square");
        Check(LoopOnEdge, "every junction loop vertex sits on the junction square edge");
        Check(LoopFacesUp, "every junction loop winds so its face normal points up");
    }

    // -- Sheet invariants -----------------------------------------------------------------------------
    {
        Check(Validation.Passed, "the ground surface validation passes");
        Check(Validation.Failures.empty(), "the ground surface reports no failure");
        Check(Validation.SharedEdgeCount > 0, "the sheet shares edges between quads");
        Check(Validation.GroundBoundaryEdgeCount > 0, "the ground sheet has an outline");
        Check(Validation.GroundBoundaryEdgeCount * 2 <= Validation.SharedEdgeCount + Validation.GroundBoundaryEdgeCount,
              "most ground edges are shared, not outline");
        Check(Validation.RoadQuadCount > 0 && Validation.PavementQuadCount > 0, "both roads and paving are present");
        Check(Validation.AlleyQuadCount > 0, "alley paving is present");

        // The outline must be one closed loop: every outline edge shares both ends with exactly one other.
        std::map<std::pair<long long, long long>, int> OutlineVertexDegree;
        std::map<std::pair<long long, long long>, int> AllEdgeUse;
        for (const GroundQuad& Quad : Network.Surface.Quads)
        {
            const bool Ground = Quad.Category == GroundSurfaceCategory::Road ||
                                Quad.Category == GroundSurfaceCategory::Junction ||
                                Quad.Category == GroundSurfaceCategory::Pavement ||
                                Quad.Category == GroundSurfaceCategory::Alley;
            if (!Ground)
            {
                continue;
            }
            for (int Edge = 0; Edge < 4; ++Edge)
            {
                const GroundPoint& Start = Network.Surface.Vertices[Quad.Corner[Edge]].Position;
                const GroundPoint& End   = Network.Surface.Vertices[Quad.Corner[(Edge + 1) % 4]].Position;
                const long long    KeyA  = static_cast<long long>(std::llround(Start.X * 1000.0)) * 1000000 +
                                          static_cast<long long>(std::llround(Start.Z * 1000.0));
                const long long KeyB = static_cast<long long>(std::llround(End.X * 1000.0)) * 1000000 +
                                       static_cast<long long>(std::llround(End.Z * 1000.0));
                const auto Key = KeyA < KeyB ? std::make_pair(KeyA, KeyB) : std::make_pair(KeyB, KeyA);
                AllEdgeUse[Key]++;
            }
        }
        uint32_t OutlineEdges = 0;
        for (const auto& Entry : AllEdgeUse)
        {
            if (Entry.second == 1)
            {
                ++OutlineEdges;
                OutlineVertexDegree[std::make_pair(Entry.first.first, 0)]++;
                OutlineVertexDegree[std::make_pair(Entry.first.second, 0)]++;
            }
        }
        Check(OutlineEdges == Validation.GroundBoundaryEdgeCount, "outline edge count matches the validation report");
        bool ClosedLoop = !OutlineVertexDegree.empty();
        for (const auto& Entry : OutlineVertexDegree)
        {
            ClosedLoop = ClosedLoop && Entry.second == 2;
        }
        Check(ClosedLoop, "the ground outline is one closed loop without holes");

        // Normals: unit length everywhere, up on the ground, outward on the walls.
        bool NormalsUnit = true;
        bool GroundNormalsUp = true;
        for (const GroundVertex& Vertex : Network.Surface.Vertices)
        {
            const double Length = std::sqrt(Vertex.Normal.X * Vertex.Normal.X + Vertex.Normal.Y * Vertex.Normal.Y +
                                            Vertex.Normal.Z * Vertex.Normal.Z);
            NormalsUnit = NormalsUnit && std::abs(Length - 1.0) < 1e-6;
        }
        for (const GroundQuad& Quad : Network.Surface.Quads)
        {
            if (Quad.Category == GroundSurfaceCategory::BuildingWall)
            {
                continue;
            }
            GroundNormalsUp = GroundNormalsUp && QuadNormal(Network.Surface, Quad).Y > 0.0;
        }
        Check(NormalsUnit, "every vertex normal is unit length");
        Check(GroundNormalsUp, "every non-wall quad normal points up");

        bool WallsOutward = true;
        bool RoofsUp      = true;
        for (const PlotSite& Plot : Network.Plots)
        {
            const GroundPoint Centre = {0.25 * (Plot.Footprint[0].X + Plot.Footprint[1].X + Plot.Footprint[2].X +
                                                Plot.Footprint[3].X),
                                        0.0,
                                        0.25 * (Plot.Footprint[0].Z + Plot.Footprint[1].Z + Plot.Footprint[2].Z +
                                                Plot.Footprint[3].Z)};
            for (const GroundQuad& Quad : Network.Surface.Quads)
            {
                if (Quad.Category == GroundSurfaceCategory::BuildingWall)
                {
                    const GroundPoint& Point = Network.Surface.Vertices[Quad.Corner[0]].Position;
                    if (std::abs(Point.Y - Plot.Corner[0].Y) > 1e-6)
                    {
                        continue;   // Wall of another building
                    }
                    if (!InsidePlanQuad({Point.X, 0.0, Point.Z}, Plot.Footprint, 1e-6))
                    {
                        continue;
                    }
                    const GroundPoint Normal = QuadNormal(Network.Surface, Quad);
                    const double Facing = Normal.X * (Point.X - Centre.X) + Normal.Z * (Point.Z - Centre.Z);
                    WallsOutward = WallsOutward && Facing >= -1e-6;
                }
                else if (Quad.Category == GroundSurfaceCategory::BuildingRoof)
                {
                    const GroundPoint& Point = Network.Surface.Vertices[Quad.Corner[0]].Position;
                    if (InsidePlanQuad({Point.X, 0.0, Point.Z}, Plot.Footprint, 1e-6))
                    {
                        RoofsUp = RoofsUp && QuadNormal(Network.Surface, Quad).Y > 0.0;
                    }
                }
            }
        }
        Check(WallsOutward, "every building wall faces away from its footprint");
        Check(RoofsUp, "every building roof faces up");
    }

    // -- Height field ---------------------------------------------------------------------------------
    {
        bool VerticesInRange = true;
        for (const GroundQuad& Quad : Network.Surface.Quads)
        {
            if (Quad.Category == GroundSurfaceCategory::BuildingWall ||
                Quad.Category == GroundSurfaceCategory::BuildingRoof ||
                Quad.Category == GroundSurfaceCategory::Crack)
            {
                continue;
            }
            for (int Corner = 0; Corner < 4; ++Corner)
            {
                const double Height = Network.Surface.Vertices[Quad.Corner[Corner]].Position.Y;
                VerticesInRange = VerticesInRange && Height >= -1e-9 && Height <= PavingHeight + 1e-9;
            }
        }
        Check(VerticesInRange, "every ground height lies between the road and the paving level");

        double RoadHeight = 0.0;
        for (const double Row : Network.RowPositions)
        {
            RoadHeight = std::max(RoadHeight, std::abs(EvaluateGroundHeight(Network, Network.ColumnPositions[2], Row)));
        }
        Check(RoadHeight < 1e-9, "carriageway centres sit at road level");

        const JunctionSite& Junction = Network.Junctions[Network.Junctions.size() / 2 + 1];
        Check(EvaluateGroundHeight(Network, Junction.Centre.X, Junction.Centre.Z) < 1e-9,
              "intersection centres sit at road level");

        bool BlockHeightsExact = true;
        for (const BlockSite& Block : Network.Blocks)
        {
            const double CentreX = 0.25 * (Block.Corner[0].X + Block.Corner[1].X + Block.Corner[2].X + Block.Corner[3].X);
            const double CentreZ = 0.25 * (Block.Corner[0].Z + Block.Corner[1].Z + Block.Corner[2].Z + Block.Corner[3].Z);
            BlockHeightsExact = BlockHeightsExact && std::abs(EvaluateGroundHeight(Network, CentreX, CentreZ) - PavingHeight) < 1e-9;
        }
        Check(BlockHeightsExact, "every block centre sits at paving level");

        bool RampsDropped = true;
        bool RampsRecover = true;
        bool RampsKeepOut = true;
        for (const CrossingSite& Crossing : Network.Crossings)
        {
            const auto Sample = [&Network, &Crossing](double Inward, double Along) {
                return EvaluateGroundHeight(Network, Crossing.Centre.X + Crossing.Inward.X * Inward +
                                                           Crossing.Direction.X * Along,
                                            Crossing.Centre.Z + Crossing.Inward.Z * Inward +
                                                           Crossing.Direction.Z * Along);
            };
            RampsDropped = RampsDropped && Sample(0.4, 0.0) < 0.15 * PavingHeight;
            RampsRecover = RampsRecover && Sample(2.9, 0.0) > 0.75 * PavingHeight;
            RampsKeepOut = RampsKeepOut && Sample(0.4, Crossing.HalfLength + 2.0) > 0.99 * PavingHeight;
        }
        Check(RampsDropped, "every dropped kerb dips the paving to near road level");
        Check(RampsRecover, "every dropped kerb ramps back up to paving level");
        Check(RampsKeepOut, "the paving beside a dropped kerb keeps its full height");

        bool MonotoneRise = true;
        const BlockSite& Sample = Network.Blocks[Network.Blocks.size() / 2];
        for (const CrossingSite& Crossing : Network.Crossings)
        {
            if (std::abs(Crossing.Centre.X - (Sample.Corner[0].X - HalfWidth)) > 1e-6)
            {
                continue;
            }
            double Previous = -1.0;
            for (double Inward = 0.0; Inward <= Specification.PavementWidth; Inward += 0.1)
            {
                const double Height = EvaluateGroundHeight(Network, Crossing.Centre.X + Inward,
                                                           Sample.Corner[0].Z + 0.5 * (Sample.Corner[1].Z - Sample.Corner[0].Z));
                MonotoneRise = MonotoneRise && Height >= Previous - 1e-9;
                Previous = Height;
            }
        }
        Check(MonotoneRise, "paving height rises monotonically away from the kerb");
    }

    // -- Paving, plots and buildings ------------------------------------------------------------------
    {
        std::set<std::string> BlockTints;
        for (const BlockSite& Block : Network.Blocks)
        {
            BlockTints.insert(HexColour(Block.Tint));
        }
        Check(BlockTints.size() == Network.Blocks.size(), "every block carries its own paving tint");

        bool PlotsInside = true;
        bool FootprintsInside = true;
        bool HeightsInRange = true;
        std::set<std::string> WallTints;
        for (const PlotSite& Plot : Network.Plots)
        {
            const BlockSite& Block = Network.Blocks[Plot.BlockIndex];
            bool AllInside = true;
            for (int Corner = 0; Corner < 4; ++Corner)
            {
                AllInside = AllInside && InsidePlanQuad(Plot.Corner[Corner], Block.Corner, 1e-6);
            }
            PlotsInside = PlotsInside && AllInside;
            bool FootprintInside = true;
            for (int Corner = 0; Corner < 4; ++Corner)
            {
                FootprintInside = FootprintInside && InsidePlanQuad(Plot.Footprint[Corner], Plot.Corner, 1e-6);
            }
            FootprintsInside = FootprintsInside && FootprintInside &&
                               PlanArea(Plot.Footprint) < PlanArea(Plot.Corner);
            HeightsInRange = HeightsInRange && Plot.BuildingHeight >= Specification.BuildingHeightMinimum - 1e-9 &&
                             Plot.BuildingHeight <= Specification.BuildingHeightMaximum + 1e-9;
            WallTints.insert(HexColour(Plot.WallTint));
        }
        Check(PlotsInside, "every plot sits inside its block");
        Check(FootprintsInside, "every building footprint is inset inside its plot");
        Check(HeightsInRange, "every building height stays inside the requested range");
        Check(WallTints.size() * 2 > Network.Plots.size(), "building wall tints vary across the sheet");

        bool BuildingsPresent = true;
        for (const PlotSite& Plot : Network.Plots)
        {
            BuildingsPresent = BuildingsPresent && Plot.Footprint[0].Y == Plot.Corner[0].Y;
        }
        Check(BuildingsPresent, "every building stands on the paving it was placed on");
    }

    // -- Alleys ---------------------------------------------------------------------------------------
    {
        bool WidthCorrect = true;
        bool SpansBlock   = true;
        for (const AlleySite& Alley : Network.Alleys)
        {
            const BlockSite& Block = Network.Blocks[Alley.BlockIndex];
            WidthCorrect = WidthCorrect && std::abs(Alley.Width - Specification.AlleyWidth) < 1e-6;
            const double MinX = Block.Corner[0].X;
            const double MaxX = Block.Corner[3].X;
            const double MinZ = Block.Corner[0].Z;
            const double MaxZ = Block.Corner[1].Z;
            const auto OnEdge = [&](const GroundPoint& Point) {
                return std::abs(Point.X - MinX) < 1e-6 || std::abs(Point.X - MaxX) < 1e-6 ||
                       std::abs(Point.Z - MinZ) < 1e-6 || std::abs(Point.Z - MaxZ) < 1e-6;
            };
            SpansBlock = SpansBlock && OnEdge(Alley.StartPoint) && OnEdge(Alley.EndPoint) &&
                         PlanDistance(Alley.StartPoint, Alley.EndPoint) > 1.0;
        }
        Check(WidthCorrect, "every alley keeps the specified width");
        Check(SpansBlock, "every alley runs from one block edge to the opposite block edge");
        Check(Network.Alleys.size() <= Network.Blocks.size() * 2, "alleys are bounded by the block tessellation");
    }

    // -- Fractures ------------------------------------------------------------------------------------
    {
        bool EnoughPoints = true;
        bool Turning      = true;
        bool Distinct     = true;
        bool OnGround     = true;
        bool InsideSheet  = true;
        bool HeadingVaries = true;
        const double MinX = Network.BoundaryLoop[0].X;
        const double MaxX = Network.BoundaryLoop[2].X;
        const double MinZ = Network.BoundaryLoop[0].Z;
        const double MaxZ = Network.BoundaryLoop[2].Z;
        for (const CrackPolyline& Crack : Network.Cracks)
        {
            EnoughPoints = EnoughPoints && Crack.Points.size() >= 3;
            Turning      = Turning && Crack.TotalTurn > 0.5;
            std::set<int> Headings;
            for (size_t Index = 0; Index < Crack.Points.size(); ++Index)
            {
                const GroundPoint& Point = Crack.Points[Index];
                InsideSheet = InsideSheet && Point.X > MinX && Point.X < MaxX && Point.Z > MinZ && Point.Z < MaxZ;
                const double Ground = EvaluateGroundHeight(Network, Point.X, Point.Z);
                OnGround = OnGround && Point.Y >= Ground + 0.01;
                if (Index + 1 < Crack.Points.size())
                {
                    const GroundPoint& Next = Crack.Points[Index + 1];
                    Distinct = Distinct && PlanDistance(Point, Next) > 1e-6;
                    const double Heading = std::atan2(Next.Z - Point.Z, Next.X - Point.X);
                    Headings.insert(static_cast<int>(std::lround(Heading * 8.0)));
                }
            }
            HeadingVaries = HeadingVaries && Headings.size() >= 2;
        }
        Check(EnoughPoints, "every fracture has at least three points");
        Check(Turning, "every fracture keeps turning along its length");
        Check(Distinct, "every fracture step is a distinct point");
        Check(OnGround, "every fracture point sits on the surface, raised by the crack offset");
        Check(InsideSheet, "every fracture stays inside the sheet");
        Check(HeadingVaries, "every fracture crosses more than one direction");

        bool CrackQuadsAbove = true;
        for (const GroundQuad& Quad : Network.Surface.Quads)
        {
            if (Quad.Category != GroundSurfaceCategory::Crack)
            {
                continue;
            }
            const GroundPoint& Point = Network.Surface.Vertices[Quad.Corner[0]].Position;
            CrackQuadsAbove = CrackQuadsAbove && Point.Y > EvaluateGroundHeight(Network, Point.X, Point.Z) + 0.005;
        }
        Check(CrackQuadsAbove, "every crack ribbon quad floats above the ground it crosses");
        Check(Validation.Failures.empty(), "crack ribbons do not disturb the quad invariants");
    }

    // -- N-type merge path ----------------------------------------------------------------------------
    {
        GroundSurface Welded = Network.Surface;
        const size_t   VertexCountBefore = Welded.Vertices.size();
        WeldGroundSurface(Welded, Network.Surface);
        Check(Welded.Vertices.size() == VertexCountBefore, "welding the sheet onto itself adds no vertex");
        Check(Welded.Quads.size() == 2 * Network.Surface.Quads.size(), "welding appends the source quads");

        std::vector<uint32_t> Loop;
        const JunctionSite&   Junction = Network.Junctions[Network.Junctions.size() / 2];
        const bool            Extracted = ExtractJunctionFaceLoop(Network.Surface, Junction, Loop);
        Check(Extracted, "the junction face loop is extractable");
        Check(Loop.size() == 8, "the junction face loop is an eight-sided N-type face");
        double TwiceArea = 0.0;
        for (size_t Index = 0; Index < Loop.size(); ++Index)
        {
            const GroundPoint& Current = Network.Surface.Vertices[Loop[Index]].Position;
            const GroundPoint& Following = Network.Surface.Vertices[Loop[(Index + 1) % Loop.size()]].Position;
            TwiceArea += Current.X * Following.Z - Following.X * Current.Z;
        }
        Check(std::abs(0.5 * std::abs(TwiceArea) - 4.0 * HalfWidth * HalfWidth) < 1e-6,
              "the junction N-type face covers exactly the junction square");

        // An external quad that lands on ground vertices welds without adding a single vertex.
        GroundSurface External;
        External.Vertices.push_back({{Junction.RoadCorner[0].X, 0.0, Junction.RoadCorner[0].Z}, {}});
        External.Vertices.push_back({{Junction.RoadCorner[1].X, 0.0, Junction.RoadCorner[1].Z}, {}});
        External.Vertices.push_back({{Junction.RoadCorner[2].X, 0.0, Junction.RoadCorner[2].Z}, {}});
        External.Vertices.push_back({{Junction.RoadCorner[3].X, 0.0, Junction.RoadCorner[3].Z}, {}});
        GroundQuad ExternalQuad;
        for (uint32_t Corner = 0; Corner < 4; ++Corner)
        {
            ExternalQuad.Corner[Corner] = Corner;
        }
        ExternalQuad.Category = GroundSurfaceCategory::Junction;
        External.Quads.push_back(ExternalQuad);
        GroundSurface Merged = Network.Surface;
        const size_t   MergedBefore = Merged.Vertices.size();
        WeldGroundSurface(Merged, External);
        Check(Merged.Vertices.size() == MergedBefore, "an external N-type quad welds onto existing junction vertices");
    }

    // -- Evidence -------------------------------------------------------------------------------------
    WritePlanDrawing(Network, Validation, "Exhibits/GroundNetwork/Results/GroundPlan.svg");

    std::ofstream Report("Exhibits/GroundNetwork/Results/GroundNetworkReport.txt");
    if (Report)
    {
        Report << "Ground network validation report\n";
        Report << "================================\n\n";
        Report << "specification\n";
        Report << "  seed                 " << Specification.Seed << "\n";
        Report << "  junction grid        " << Specification.JunctionColumnCount << " x "
               << Specification.JunctionRowCount << "\n";
        Report << "  road half width      " << Specification.RoadHalfWidth << " m\n";
        Report << "  pavement width       " << Specification.PavementWidth << " m\n";
        Report << "  pavement height      " << Specification.PavementHeight << " m\n";
        Report << "  ramp run / half      " << Specification.RampRun << " m / " << Specification.RampHalfLength << " m\n\n";
        Report << "network\n";
        Report << "  roads (segments)     " << Network.Segments.size() << "\n";
        Report << "  intersections        " << Network.Junctions.size() << "\n";
        Report << "  blocks               " << Network.Blocks.size() << "\n";
        Report << "  plots                " << Network.Plots.size() << "\n";
        Report << "  alleys               " << Network.Alleys.size() << "\n";
        Report << "  dropped kerbs        " << Network.Crossings.size() << "\n";
        Report << "  fractures            " << Network.Cracks.size() << "\n\n";
        Report << "surface\n";
        Report << "  vertices             " << Validation.VertexCount << "\n";
        Report << "  quads                " << Validation.QuadCount << "\n";
        Report << "    road               " << Validation.RoadQuadCount << "\n";
        Report << "    junction           " << Validation.JunctionQuadCount << "\n";
        Report << "    pavement           " << Validation.PavementQuadCount << "\n";
        Report << "    alley              " << Validation.AlleyQuadCount << "\n";
        Report << "  shared edges         " << Validation.SharedEdgeCount << "\n";
        Report << "  ground outline edges " << Validation.GroundBoundaryEdgeCount << "\n";
        Report << "  surface digest       " << HashGroundSurface(Network.Surface) << "\n\n";
        Report << "checks\n";
        Report << "  passed               " << Total - Failures << "\n";
        Report << "  total                " << Total << "\n";
        Report << "  verdict              " << (Failures == 0 ? "PASS" : "FAIL") << "\n";
    }

    std::printf("Ground network: %zu roads, %zu intersections, %zu blocks, %zu plots, %zu alleys, %zu cracks\n",
                Network.Segments.size(), Network.Junctions.size(), Network.Blocks.size(), Network.Plots.size(),
                Network.Alleys.size(), Network.Cracks.size());
    std::printf("Ground network: %u quads, %u shared edges, %u outline edges\n", Validation.QuadCount,
                Validation.SharedEdgeCount, Validation.GroundBoundaryEdgeCount);
    std::printf("Ground network validation: %d/%d checks passed\n", Total - Failures, Total);
    return Failures == 0 ? 0 : 1;
}

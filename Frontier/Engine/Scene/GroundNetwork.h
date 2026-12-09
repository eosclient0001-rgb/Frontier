/*==========================================================================================================================================
                                                         GROUND NETWORK DECLARATION
                                     ------------------------------------------------------------------
                 Roads and paving generated together as one welded quad sheet: a jittered junction grid, road
                     corridors, junction squares, kerbed paving with dropped ramps, blocks, plots, buildings, alleys
                     and line cracks — no textures, no road markings.
==========================================================================================================================================*/

// 🧩 Roads and paving as one welded quad sheet. The sheet is a rectilinear interval grid built from
//    the junction columns and rows, so shared edges carry identical vertices: every interior edge is
//    used by exactly two quads, and the pavement height is one continuous field over that grid.

#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace Frontier
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       GEOMETRY TYPES
//------------------------------------------------------------------------------------------------------------------------

// Double precision throughout so welding by position is exact and deterministic.
// X points east, Y points up, Z points north; plan coordinates are (X, Z).
struct GroundPoint
{
    double X = 0.0;   // [m]
    double Y = 0.0;   // [m]
    double Z = 0.0;   // [m]
};

struct GroundColour
{
    float Red   = 0.0f;   // [0-1]
    float Green = 0.0f;   // [0-1]
    float Blue  = 0.0f;   // [0-1]
};

enum class GroundSurfaceCategory : uint32_t
{
    Road         = 0,   // Carriageway, height 0
    Junction     = 1,   // The four road quadrants of one intersection, height 0
    Pavement     = 2,   // Kerbed paving, height rises to GroundNetworkSpecification::PavementHeight
    Alley        = 3,   // Narrow service paving between plots
    Crack        = 4,   // Line-crack ribbon, raised 15 mm above the surface
    BuildingWall = 5,   // Vertical wall quad
    BuildingRoof = 6    // Flat roof quad
};

struct GroundVertex
{
    GroundPoint Position;   // [m]
    GroundPoint Normal;     // [-] - Unit length, area weighted after construction
};

// Four corners in the order (minX,minZ) → (minX,maxZ) → (maxX,maxZ) → (maxX,minZ), which is
// clockwise when plotted with X right and Z up, so the Newell normal points +Y.
struct GroundQuad
{
    uint32_t              Corner[4] = {0, 0, 0, 0};   // [idx]
    GroundSurfaceCategory Category  = GroundSurfaceCategory::Road;
    GroundColour          Colour;                     // [0-1] - Flat per-face tint; no textures anywhere
};

struct GroundSurface
{
    std::vector<GroundVertex> Vertices;
    std::vector<GroundQuad>   Quads;
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       SPECIFICATION
//------------------------------------------------------------------------------------------------------------------------

struct GroundNetworkSpecification
{
    uint64_t Seed = 0x5eed123456789abcull;

    uint32_t JunctionColumnCount = 6;     // [-] - Intersection columns; the sheet spans column count - 1 blocks
    uint32_t JunctionRowCount    = 6;     // [-] - Intersection rows
    double   JunctionSpacingX    = 54.0;  // [m] - Nominal column spacing before jitter
    double   JunctionSpacingZ    = 54.0;  // [m] - Nominal row spacing before jitter
    double   JunctionSpacingJitter = 0.22; // [-] - Fraction of the spacing; unique spacing per column and row

    double RoadHalfWidth  = 4.0;    // [m] - Half carriageway width; the junction square is 2 * this
    double PavementWidth  = 3.2;    // [m] - Kerbed paving width outside the carriageway
    double PavementHeight = 0.12;   // [m] - Paving surface height above the carriageway
    double KerbBevelWidth = 0.32;   // [m] - Horizontal run of the kerb bevel at the road edge
    double RampRun        = 3.0;    // [m] - Inward run of a dropped-kerb ramp
    double RampHalfLength = 2.4;    // [m] - Half window of a dropped kerb along the kerb line
    double EdgeTargetLength = 4.0;  // [m] - Target quad edge length for interval subdivision

    double   PlotTargetSize = 18.0;  // [m] - Target plot width and depth
    double   BuildingInset  = 2.2;   // [m] - Footprint inset from each plot edge
    double   BuildingHeightMinimum = 6.0;    // [m]
    double   BuildingHeightMaximum = 24.0;   // [m]

    double   AlleyWidth       = 3.0;    // [m]
    double   AlleyProbability = 0.45;   // [0-1] - Chance a column or row strip carries a service alley

    double   CrackWidth  = 0.18;   // [m] - Width of a fracture ribbon
    uint32_t CrackCount  = 22;     // [-]
    double   CrackLength = 46.0;   // [m] - Nominal length of one fracture walk
    double   CrackStep   = 3.0;    // [m] - Walk stride between fracture points
    double   CrackTurn   = 0.55;   // [rad] - Maximum heading change per stride

    bool BuildingsEnabled = true;
    bool AlleysEnabled    = true;
    bool CracksEnabled    = true;
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       NETWORK SITES
//------------------------------------------------------------------------------------------------------------------------

// One intersection. The sheet tiles the junction square with four road quadrants that share the
// junction centre vertex; RoadCorner is that square's outline, and ExtractJunctionFaceLoop returns
// the square's full boundary loop as an N-type face whenever one face is wanted instead of four.
struct JunctionSite
{
    GroundPoint           Centre;                     // [m] - Y is 0
    uint32_t              Degree = 0;                 // [-] - Incident road count
    std::vector<uint32_t> IncidentSegmentIndices;     // [idx] - Into GroundNetwork::Segments
    GroundPoint           RoadCorner[4];              // [m] - Junction square at the road edge, +Y winding
    GroundPoint           PavingCorner[4];            // [m] - Outer paving square, Y is PavementHeight
};

// One road corridor between two adjacent intersections: the unit of the road network.
struct SegmentSite
{
    uint32_t StartJunctionIndex = 0;   // [idx]
    uint32_t EndJunctionIndex   = 0;   // [idx]
    uint32_t Axis               = 0;   // [-] - 0 runs along X, 1 runs along Z
    double   CentrelineLength   = 0.0; // [m] - Junction centre to junction centre
    double   HalfWidth          = 0.0; // [m]
};

// One block face enclosed by four intersections, with its own paving tint and plot layout.
struct BlockSite
{
    uint32_t     ColumnIndex = 0;   // [-] - Block strip column
    uint32_t     RowIndex    = 0;   // [-] - Block strip row
    GroundPoint  Corner[4];         // [m] - Paving face corners at PavementHeight, +Y winding
    GroundColour Tint;              // [0-1] - Unique per block
    uint32_t     PlotColumnCount = 0;
    uint32_t     PlotRowCount    = 0;
    bool         HasColumnAlley  = false;   // [-] - Alley band runs along Z through this block
    bool         HasRowAlley     = false;   // [-] - Alley band runs along X through this block
};

struct PlotSite
{
    uint32_t     BlockIndex     = 0;    // [idx] - Into GroundNetwork::Blocks
    GroundPoint  Corner[4];             // [m] - Plot face inside the block, +Y winding
    GroundPoint  Footprint[4];          // [m] - Building footprint, inset from Corner
    double       BuildingHeight = 0.0;  // [m] - Above paving level
    GroundColour WallTint;              // [0-1] - Unique per building
    GroundColour RoofTint;              // [0-1]
};

// One service alley: a narrow paved band through a block between two plot rows or columns.
struct AlleySite
{
    uint32_t    BlockIndex = 0;   // [idx]
    uint32_t    Axis       = 0;   // [-] - 0 runs along X, 1 runs along Z
    double      Width      = 0.0; // [m]
    GroundPoint Centre;           // [m]
    GroundPoint StartPoint;       // [m] - On one block edge
    GroundPoint EndPoint;         // [m] - On the opposite block edge
};

// One dropped kerb: the paving dips to road level across this window so vehicles and pedestrians cross.
struct CrossingSite
{
    GroundPoint Centre;                // [m] - Middle of the kerb line
    GroundPoint Direction;             // [-] - Unit, along the kerb
    GroundPoint Inward;                // [-] - Unit, into the paving
    double      HalfLength = 0.0;      // [m] - Window half-length along the kerb
    double      Run        = 0.0;      // [m] - Inward run of the ramp
};

// One fracture: a line crack that keeps turning, drawn as a ribbon of quads over the sheet.
// A polyline walk, never a Voronoi or cell fracture.
struct CrackPolyline
{
    std::vector<GroundPoint> Points;   // [m] - Consecutive points on the surface
    double                   Width = 0.0;   // [m]
    double                   TotalTurn = 0.0;   // [rad] - Sum of absolute heading changes
};

struct GroundNetwork
{
    GroundNetworkSpecification Specification;
    std::vector<double>        ColumnPositions;   // [m] - X of every intersection column
    std::vector<double>        RowPositions;      // [m] - Z of every intersection row
    std::vector<JunctionSite>  Junctions;         // The intersections
    std::vector<SegmentSite>   Segments;          // The road network
    std::vector<BlockSite>     Blocks;            // One paving face per block
    std::vector<PlotSite>      Plots;             // Building plots inside blocks
    std::vector<AlleySite>     Alleys;            // Service alleys between plots
    std::vector<CrossingSite>  Crossings;         // Dropped kerbs
    std::vector<CrackPolyline> Cracks;            // Line fractures across roads and paving
    std::vector<GroundPoint>   BoundaryLoop;      // Outer sheet boundary, +Y winding
    GroundSurface              Surface;           // Every quad, welded by position
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       GENERATOR
//------------------------------------------------------------------------------------------------------------------------

class GroundNetworkGenerator
{
  public:
    // Builds the whole ground network from Specification into Output. Returns false and leaves
    // Output empty for a refused specification — never a partial network.
    bool Construct(const GroundNetworkSpecification& Specification, GroundNetwork& Output);
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       SURFACE OPERATIONS
//------------------------------------------------------------------------------------------------------------------------

// Appends Source onto Target, welding vertices by quantized position so shared edges merge exactly.
// This is the merge path for N-type geometry: any polygon surface whose vertices sit on ground
// positions welds onto the sheet without cracks or duplicate vertices.
void WeldGroundSurface(GroundSurface& Target, const GroundSurface& Source);

// Recomputes area-weighted unit normals by Newell accumulation over every quad corner.
void ComputeGroundNormals(GroundSurface& Surface);

// Surface height at a plan position: 0 on the carriageway, PavementHeight on paving, dipping
// inside kerb bevels and dropped-kerb ramps. Used for cracks and for anything else placed on the ground.
[[nodiscard]] double EvaluateGroundHeight(const GroundNetwork& Network, double X, double Z);

// Collects the boundary loop of a junction square: its four road corners plus every vertex where a
// neighbouring band splits a side. That loop is the N-type face of the junction — hand it to any
// n-gon surface and the intersection merges as one face instead of four quadrants. Returns false
// when the junction is not tiled on this surface.
[[nodiscard]] bool ExtractJunctionFaceLoop(const GroundSurface& Surface, const JunctionSite& Junction,
                                           std::vector<uint32_t>& Loop);

struct GroundSurfaceValidation
{
    bool                     Passed = false;
    uint32_t                 VertexCount = 0;
    uint32_t                 QuadCount = 0;
    uint32_t                 BoundaryEdgeCount = 0;   // [-] - Edges used by exactly one quad
    uint32_t                 SharedEdgeCount = 0;     // [-] - Edges used by exactly two quads
    uint32_t                 GroundBoundaryEdgeCount = 0;   // [-] - Single-use edges of the ground sheet, on its outline
    uint32_t                 RoadQuadCount = 0;
    uint32_t                 JunctionQuadCount = 0;
    uint32_t                 PavementQuadCount = 0;
    uint32_t                 AlleyQuadCount = 0;
    std::vector<std::string> Failures;
};

// Proves the quad invariants: four distinct corners per quad, no zero-area quads, no edge used by
// more than two quads, no duplicate quads, and every quad facing its outward side.
[[nodiscard]] GroundSurfaceValidation ValidateGroundSurface(const GroundSurface& Surface);

// FNV-1a digest over quantized vertex positions, quad corners and categories.
// Two builds from one specification must digest identically.
[[nodiscard]] uint64_t HashGroundSurface(const GroundSurface& Surface);

} // namespace Frontier

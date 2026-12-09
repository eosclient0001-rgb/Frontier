# Ground network validation

Headless proof for the combined road and paving generator (`Frontier/Engine/Scene/GroundNetwork.*`).
Roads and paving are not two systems here: they are one welded quad sheet, and every claim below is
measured on that sheet.

No asset corpus is read. One specification (6 x 6 junctions, 54 m nominal spacing, 8 m carriageway,
3.2 m kerbed paving) is generated deterministically and checked exactly.

## What is proved

- **One sheet, no stitching after the fact.** The sheet is a rectilinear interval grid built from the
  junction columns and rows. 6,544 quads share 12,109 edges; the ground outline is a single closed loop
  of 302 edges. No duplicate quad, no edge used by more than two quads, no ground boundary edge inside
  the outline (which would be a hole or a T-junction).
- **Intersections are clean quads.** Each of the 36 junctions is an exact `2 * RoadHalfWidth` square
  (64 m²) tiled by four road quadrants that share the junction centre vertex. `ExtractJunctionFaceLoop`
  returns that square as an 8-vertex loop, so the junction merges into N-type geometry as one face
  instead of four.
- **Paving with dropped kerbs.** The paving height is one continuous field: 0 on the carriageway,
  `PavementHeight` (0.12 m) on paving, rising over a 0.32 m kerb bevel and dipping to road level across
  each of the 100 dropped kerbs (0.4 m in from the kerb the paving is at 4.8 % of full height, and it
  recovers to full height 3 m in). Vehicles and pedestrians cross at every block edge.
- **Unique paving, no textures, no markings.** Every block carries its own paving tint and every
  building its own wall and roof tint; there is no texture coordinate anywhere and no marking geometry.
- **Blocks, plots, buildings and alleys.** 25 blocks hold 130 plots; every plot sits inside its block,
  every footprint is inset inside its plot, and 25 service alleys each run from one block edge to the
  opposite block edge at the specified width.
- **Fractures are line cracks.** 22 turning polyline walks (never Voronoi or cell fracture) cross roads,
  paving and blocks in changing directions; every ribbon quad follows the ground beneath itself and
  floats 20 mm above it.
- **Determinism and refusals.** Two builds of one specification digest identically (FNV-1a over the
  welded surface); another seed does not. Impossible specifications (one junction column, zero road
  width, kerb bevel as wide as the paving, negative paving height, spacing too small for a block,
  inverted building height range) are refused with an empty network.

Latest result: **71/71 checks passed** (GCC, `-std=c++20 -Wall -Wextra -Werror`).

## Where the network and the intersections are

| Query | Field |
|---|---|
| Road network | `GroundNetwork::Segments` — 60 corridors, `StartJunctionIndex` → `EndJunctionIndex` |
| Intersections | `GroundNetwork::Junctions` — 36 sites, `Centre`, `Degree`, `RoadCorner[4]`, `PavingCorner[4]` |
| Junction grid axes | `GroundNetwork::ColumnPositions` (X) and `RowPositions` (Z) |
| Blocks / plots | `GroundNetwork::Blocks`, `GroundNetwork::Plots` |
| Alleys | `GroundNetwork::Alleys` |
| Dropped kerbs | `GroundNetwork::Crossings` |
| Fractures | `GroundNetwork::Cracks` |
| Surface | `GroundNetwork::Surface` — welded vertices and quads |

## Reproduction

```bash
# from the repository root
cmake -S Exhibits/GroundNetwork -B Build/GroundNetwork -DCMAKE_BUILD_TYPE=Release
cmake --build Build/GroundNetwork -j
./Build/GroundNetwork/GroundNetworkValidation          # writes Results/
python3 Exhibits/GroundNetwork/Code/RenderGroundPlan.py  # Results/GroundPlan.svg -> Images/GroundPlan.png
```

Without CMake, one line is enough:

```bash
g++ -std=c++20 -Wall -Wextra -Werror Exhibits/GroundNetwork/Code/GroundNetworkValidation.cpp \
    Frontier/Engine/Scene/GroundNetwork.cpp -IFrontier -o GroundNetworkValidation
```

The host writes `Results/GroundNetworkReport.txt` and `Results/GroundPlan.svg` relative to the working
directory, so run it from the repository root.

## Retained results

| File | Contents |
|---|---|
| `Results/GroundNetworkReport.txt` | Counts, surface statistics, digest and the check verdict |
| `Results/GroundPlan.svg` | Plan of the actual sheet: paving, carriageways, junction squares, buildings, cracks |
| `Images/GroundPlan.png` | Raster of that SVG, produced by `Code/RenderGroundPlan.py` |

## Limitations

- The sheet is proven on one specification, not on a raster of seeds; the digest and refusal checks are
  the only cross-seed evidence.
- Junction squares are tiled by four quadrants in the sheet. A single junction face needs the
  `ExtractJunctionFaceLoop` N-type loop; the renderer-side merge of that loop is not built here.
- Building walls and roofs and crack ribbons are overlays: their edges are not shared with the ground
  sheet, which is why the watertightness claim is measured on the ground categories only.
- Axis-aligned junction columns and rows (jittered spacing, straight roads). Diagonal or curved
  corridors are outside this generator.
- No GPU, editor or platform integration is claimed; this is CPU generation plus exact invariants.

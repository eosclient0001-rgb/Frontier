# Civic Tectonics

Procedural tower district for the Frontier city pipeline. Every tower is generated as an ordered primitive ledger, so
the same city can be played back as a construction sequence, cut open as an architectural section, or shattered into a
post-blast ruin that exposes slabs, columns, ducts, pipes and reinforcement.

![Hero tower](../Exhibits/CivicTectonics/Images/exterior.png)

## Run

```bash
cd Experimental/CivicTectonics
npm install
npm run dev      # http://0.0.0.0:5183
npm run build    # dist/ — 743.01 kB JS, 214.51 kB gzip, 14.74 kB CSS
node tools/validate-blueprint.mjs
node tools/software-capture.mjs --view exterior --width 1440 --height 900 --output exterior.png
```

## Interface

| Control | Behaviour |
| --- | --- |
| Mode buttons / keys `1`–`5` | Complete, cutaway, structure, services, ruins; `C` toggles the cutaway |
| Camera buttons | Aerial, street, facade, lobby, cutaway, roof, top floor, ruins; the building card opens top floor and lobby |
| Timeline | Scrub or play 0–100 % of the chronology at 0.5×/1×/2×; the caption names the phase |
| Ruin | Damage 0–100 % with live counts of stripped panels and exposed debris, plus atmosphere |
| Systems | Ten switches (structure, reinforcement, envelope, lobby, roof, interior, services, site, construction, debris) |
| Floor isolate | Restricts the frame to one slab so a single plate can be inspected |
| Orbit / quality | Orbit damping and a quality preset that scales pixel ratio and post effects |

## Architecture

| Folder | Responsibility |
| --- | --- |
| `src/blueprint/` | Deterministic generation: grid, towers, structure, reinforcement, envelope, services, lobby, interior, roof, site, construction, blast debris, assembly |
| `src/presentation/` | One visibility decision shared by the WebGL viewport and the CPU evidence rasterizer |
| `src/view/` | three.js viewport, instanced batches, palette, textures, control deck |
| `tools/` | Headless validation and the CPU evidence rasterizer (PNG + JSON report) |
| `index.html`, `styles.css` | Shell and the instrument-panel interface |

### Blueprint modules

| Module | Emits |
| --- | --- |
| `CityBlueprint` | Municipal grid, lot subdivision, tower programme (footprint, core, levels, setback, style) and the blast epicentre |
| `StructuralSkeleton` | Raft, piles, columns, core walls, slabs, edge beams, stair and lift openings, parapets |
| `ReinforcementAtlas` | Column cages, beam stirrups, slab mats, core curtains, pre-bent bars at exposed edges |
| `EnvelopeFacade` | Four envelope systems — finned tower, ribbon stone, panel grid, curtain glass — with mullions, transoms, spandrels, fins, balconies and crown |
| `MepConduitRouting` | Risers, branch runs, ducts, cable trays, valves, plant connections, sprinkler and drainage |
| `LobbyProgram` | Double-height hall: stone tiles, reception and slat wall, lounge, planting, security line, mezzanine, canopy and signage |
| `InteriorFitout` | Office plates: corridor partitions, glazed fronts, acoustic ceiling, workstations, meeting rooms, sky lounge |
| `RoofPlant` | Chillers, cooling towers, louvres, antenna, beacons, terrace planting |
| `ConstructionSite` | Tower crane, climbing scaffold, hoarding, cabins, spoil, rebar bundles, excavator |
| `BlastDebris` | Rubble field, charred fragments and airborne pieces keyed to damage thresholds |
| `CityAssembly` | Wires the ledger probes, runs every generator per tower, records exposures and schedules |

### Primitive ledger

Generators never touch the scene. They emit through one ledger, which applies the building transform and records:

| Field | Meaning |
| --- | --- |
| `system` | `structure`, `rebar`, `envelope`, `lobby`, `roof`, `interior`, `mep`, `site`, `construction`, `debris` |
| `t0`, `t1`, `presence`, `reveal` | Construction window and reveal mode (`pop`, `growY`, `growLength`) |
| `fragility`, `exposure`, `collapseAt` | Blast resistance, sampled field strength and the height above which a floor is shed |
| `damageOnly`, `damageAt` | Pieces that exist only after a damage threshold |
| `heightFraction`, `shade`, `surface` | Char falloff, per-piece tone variation and palette key |

`PresentationFilter.EvaluatePresentation` turns one primitive plus one view into `{ reveal, soot }` or `null`. The
viewport writes that into per-instance matrices and colours; the CPU rasterizer uses the same call, so evidence and
interactive output cannot drift apart.

### Generator API

```js
import { GenerateCity } from "./src/blueprint/CityAssembly.js";

const Data = GenerateCity({ seed: 2437, gridSpan: 3, damage: 1, blastPreset: "edge" });
// Data.city        — extent, roads, lots, hero, buildings, blast epicentre
// Data.primitives  — 211,555 ordered records
// Data.systems     — per-system totals
// Data.invalidCoordinates — always 0
```

| Option | Default | Effect |
| --- | --- | --- |
| `seed` | `2437` | Drives every random source; identical output per seed |
| `gridSpan` | `3` | Towers per axis (3 → 9 towers, 64 m pitch) |
| `blastPreset` | `edge` | Detonation position preset used for the exposure field |
| `damage` | `0` | Authoring damage carried in the record set (the viewport filters independently) |
| `detail` | `cinematic` | Reduces reinforcement hoops, fin count and interior density for distant tiers |

## Verified results

Seed `2437`, 3 × 3 district, `edge` blast: **211,555 primitives**, ≈4.2 M triangles, 1.18–1.59 s generation in Node 22
on two vCPUs. Construction population rises 46 → 15,317 → 70,636 → 129,940 → 190,912 → 194,224 across time 0…1. Blast
population falls 194,224 → 168,341 → 111,805 → 106,850 across damage 0…1 while cladding drops 39,856 → 6,409, 60,998
bars become visible and 10,542 debris pieces appear. All 18 acceptance checks pass.

Full numbers: `../Exhibits/CivicTectonics/Results/blueprint-validation.json`. Per-view render reports:
`../Exhibits/CivicTectonics/Results/render-*.json`.

## Evidence limits

`tools/software-capture.mjs` is a CPU rasterizer with a z-buffer, perspective-correct depth, Lambert plus hemisphere
light, exponential fog and a separate glass pass. It has no shadows, image-based lighting, ambient occlusion, bloom or
textures, so it understates the viewport. Neither the viewport nor the rasterizer is the C++ editor renderer; the
exhibit validates geometry, chronology and visibility, not production render parity.

Gaps: nine towers on a uniform grid without low-rise street fabric, no people, one lobby arrangement, generic roof kit,
and reinforcement cages above a collapse line are deliberately retained as a torn fringe rather than simulated bar by
bar.

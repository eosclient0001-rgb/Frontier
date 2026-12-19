# Frontier SolidArc CAD Pipeline (`cad/`)

All 8 aircraft in Frontier are parametrically authored using **SolidArc `StudioKit`** and exported to both:
- `cad/solidarc/<Name>.solidarc` — Intact parametric SolidArc Sketcher v1 CAD documents (validated via `ValidateSolidArc.ValidateDocument`, `Part.CheckRig`, and watertight closed-surface checks).
- `public/cad/<key>.glb` — Runtime binary glTF 2.0 meshes oriented directly in Frontier's world basis (`+Z` forward, `+Y` up, `+X` port, `det = +1`), grouped by semantic sub-assembly node (`Hull`, `WingPort`, `WingStbd`, `EngPort`, `EngStbd`, `MainGear`, `Tail`, etc.), with per-solid crease-angle-welded normals and **zero** image textures.

## Upstream Attribution

`cad/solidarc_kit/` contains an unmodified minimal copy of `Automation/StudioKit/` from [`SultanAladin/Frontier`](https://github.com/SultanAladin/Frontier/tree/arena%2Fc99de660-frontier) (branch `arena/c99de660-frontier`, commit `385b4e5c8488320fbc8fafec1770425ec24d9397`), covering the core pure-stdlib Python 3.11 CAD authorer, validator, mesh builder, inspector, and `Parts/{Aircraft,Common}.py`.

## Usage

```bash
python3 cad/build_planes.py              # Rebuild & validate all 8 aircraft
python3 cad/build_planes.py --only f22_raptor
```

## Architecture

- **`cad/aero_cad.py`** — Frontier-specific aerospace CAD helpers on top of `StudioKit`:
  - Hermite-interpolated fuselage evaluator (`FuselageEval`) matching the exact station tables in `src/scene/aircraft*.ts`.
  - Cleaved multi-segment wings (`add_cleaved_wing`) & vertical tail fins (`add_cleaved_tailfin`) where flaps, ailerons, elevators, rudders, and leading-edge slats/de-icer boots are distinct watertight lofted solids separated by genuine physical gaps — eliminating z-fighting on overlapping surfaces.
  - True recessed 3D flight-spoiler bays with dark interior cavities, hinged panels, and hydraulic actuator pistons.
  - Watertight revolved turbofan nacelles (24 twisted fan blades, recessed bypass/core ducts, contoured pylons, vortex strakes), radial engines (NACA cowls, twin-row finned cylinder banks, pushrods, scalloped cowl flaps), turboprop nacelles, and 4 propeller styles (scimitar, paddle, cuffed, hydromatic, WW1).
  - Detailed landing gear with oleo struts, chrome lower pistons, scissor torque links, drag braces, beveled/ribbed bay doors, and revolved curved-shoulder tires with recessed bolted hubs.
- **`src/scene/solidArcLoader.ts`** — Zero-dependency glTF 2.0 `.glb` reader/cache (browser `fetch` + Node `fs.readFileSync`) that maps semantic CAD material names (`air_cad_*`) onto Frontier's 20-slot `AircraftPalette` so all 5 biome variants and existing damage/export pipelines work seamlessly.

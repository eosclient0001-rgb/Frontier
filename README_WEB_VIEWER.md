# Frontier — AAA Procedural Shipwreck & Crashed Aircraft Engine (v8)

Interactive **Three.js + React + TypeScript + Vite** 3D viewer and deterministic **Node CLI glTF 2.0 (`.glb`) exporter** featuring **26-vessel shipwreck graveyards** (Desert & Ocean, procedural TypeScript `MeshBatcher`) and **8 multi-era crashed aircraft** across **4 biome crash scenes** — engineered with **SolidArc CAD** (`cad/`, parametric Python `StudioKit` → validated `.solidarc` + watertight `public/cad/*.glb`) paired with **SDF-damaged hollow TypeScript fuselages** on the 4 drive-through transport aircraft, using **100% pure flat solid-color PBR materials** (zero bitmap textures, zero `CanvasTexture`/`DataTexture`, zero AI-generated images).

## Highlights

- **Zero Textures, Pure Flat PBR**: 182 named `MeshStandardMaterial` slots (`M_*`) — including 46 aerospace finishes (`air_alu_polished`, `air_mahogany`, `air_leather`, `air_copper`, `air_gunmetal`, `air_titanium`, `air_stealth_ram`, `air_cockpit_glass`, `air_rubber_seal`, `air_window_shade`, `air_tire_groove`, `air_deice_black`, `air_beacon_red`, etc.) — with tuned roughness, metalness, and `RoomEnvironment` PMREM IBL; verified `0` image textures in every exported `.glb`.
- **Seed-Driven Procedural Damage (`src/scene/damage.ts`)**: Deterministic SDF breaches (`--damage-seed`, `--severity`), ray-marched outward-curled 3D torn-steel petals, fracture splinters, exposed curved ring-frames/stringers, skeletal NACA airfoil wing ribs & twin spars, and pre-fractured `Breakable_DeckGap_*` shatterable groups.
- **Raceable Wreck Loops (`src/scene/raceTrack.ts`)**: Drive straight through unobstructed hull/fuselage breach tunnels (`userData.tunnelPortal`) or smash through `Breakable_DeckGap_*` hatches/floors — exported to `exports/race_paths.json` with spline waypoints, portals, and trigger AABBs.
- **12 Hero Ship Classes (26 vessels across Desert & Ocean)**:
  - **Old Fleet (6)**: Spanish Galleon, Caravel, Brigantine, Viking Longship, Chinese Junk, Roman Trireme — complete with exact catenary-solved rope sag, knots, and belaying-pin/ratline tying (`src/scene/rigging.ts`).
  - **Modern Fleet (6)**: Bulk Freighter, Oil Tanker, Naval Corvette, Attack Submarine, Polar Icebreaker, Ocean Liner (plus auxiliary trawler/tug).
- **8 Crashed Aircraft Classes (4 Eras × 2) × 5 Biome Skins (v8 SolidArc CAD + Hollow SDF Hybrid)**:
  - Authored in parametric **SolidArc CAD** (`cad/planes/*.py`, `cad/aero_cad.py`, `cad/build_planes.py` — see `cad/README.md`) exporting validated intact `.solidarc` assemblies (`cad/solidarc/*.solidarc`) and compact watertight multi-node `.glb` packs (`public/cad/*.glb`, loaded via `src/scene/solidArcLoader.ts` with live biome palette remapping): exact revolved hollow turbofan cowls (with 24 curved fan blades, intake lips, spinners & pylons), cleaved airfoil wings with true 3D recessed spoiler bays, hydraulic actuators, downward-drooped segmented Fowler flaps, ailerons, flap-track canoes & blended sharklets, cleaved deflected rudders & elevators, smooth semi-axis-matched dorsal wing-box fairings, Karman belly fairings & cheek gear sponsons, lofted twisted-NACA paddle/hydromatic/8-blade scimitar propellers, finned radial engines, detailed landing gear with beveled doors, and flush roundels.
  - **Hybrid architecture**: `737-800`, `ATR-72`, `A400M`, and `C-47` pair their SolidArc CAD exterior sub-assemblies (wings, engines, tail, gear, fairings, antennas, detached crash parts) with station-matched procedural TypeScript hollow SDF-damaged fuselages so cabin interiors, seats, exposed radomes, rounded doors/windows, multi-pane recessed cockpits, split fuselages, drive-through `userData.tunnelPortal` breaches, and `Breakable_DeckGap_*` hatches remain unobstructed and deterministic. `Sopwith Camel`, `Gotha G.IV`, `P-51D Mustang`, and `F-22A Raptor` run 100% SolidArc CAD geometry (preserving Gotha's breakable wing-gap hatch).
  - **WW1**: `biplane` (5.7 m Sopwith Camel — spun-aluminum cowl, mahogany cheeks, twin corrugated Vickers guns, 9-cyl rotary, 8-bolt hub prop), `ww1-bomber` (12.2 m Gotha G.IV/HP O/400 — Scarff rings, Lewis guns, streamlined nacelles with copper radiators, box-kite twin tail).
  - **WW2**: `ww2-fighter` (9.8 m P-51D Mustang — blown teardrop bubble canopy, Merlin exhaust stacks, ventral Meredith radiator scoop, D-Day invasion stripes, 6 .50-cal muzzles, drop tank), `ww2-transport` (19.7 m C-47/DC-3 — plump rounded nose, stepped 6-pane brow, astrodome, chin ADF, 14-cyl finned Twin Wasp radials, 3-blade paddle props).
  - **Commercial**: `airliner-jet` (36.4 m Boeing 737/A320 — 6-pane V-chevron windshield, 16-rib exposed geodesic radome + dish, 3+3 cabin seats, split-fuselage, hamster-pouch CFM56 turbofans, detached engine/wing/gear), `turboprop` (25.8 m ATR-72 regional T-tail — egg nose, 16 oval windows, 4-blade props, cheek gear sponsons).
  - **Current Military**: `fighter-jet` (18.9 m F-22A Raptor — chined stealth fuselage, RAM edge tape, caret DSI intakes, glossy gold-tinted frameless canopy, canted twin tails, 2D thrust-vectoring nozzles), `military-cargo` (39.5 m A400M/C-17 T-tail — 8-pane tactical greenhouse, refueling probe, anhedral wings, four 8-blade scimitar props, lowered rear ramp).
  - **Cross-Environment Palette Swaps**: Every aircraft accepts `desert | jungle | arctic | city | ocean` flat-PBR biome variants in the `Aircraft (8)` studio turntable.
- **6 Playable Environments + 3 Studio Turntables**:
  - `Desert (13)` · `Ocean (13)` · `Boneyard` (6 planes across golden dunes & dry playa) · `Jungle` (4 planes, split crimson airliner over misty river, palms, faceted canopy trees, ferns, vines, sun shafts, birds) · `Arctic` (4 planes, tactical T-tail on frozen twilight airfield, Quonset hangar, ATC tower, embers, snow) · `City` (3 planes, split jetliner across ruined skyscraper avenue, crosswalk, buckled asphalt rubble, streetlamps, burnt cars, ash & smoke).

## Controls & Shortcuts

- **Orbit / Pan / Zoom**: Left-drag / Right-drag / Scroll
- **`1`–`9`**: Fly to camera presets · **`R`**: Reset camera
- **`P`**: Toggle race path ribbon · **`F`**: Toggle `Drive Test` follow-cam · **`B`**: Shatter / restore `Breakable_DeckGap_*` · **`H`**: Hide HUD

## Commands

```bash
npm install
python3 cad/build_planes.py   # Rebuild validated cad/solidarc/*.solidarc + public/cad/*.glb
npm run dev                   # Live viewer on http://0.0.0.0:5173
npm run typecheck             # Strict TypeScript check
npm run build                 # Production bundle -> dist/
npm run export       # Export all 28 .glb files + race_paths.json + ASSET_GUIDE.md
npx tsx scripts/export-glb.ts --damage-seed 1337 --severity 0.75
```

## Exports (`exports/`)

See [`exports/ASSET_GUIDE.md`](exports/ASSET_GUIDE.md) for the full manifest of all **28 binary glTF 2.0 (`.glb`)** files (`1 unit = 1 meter`, Y-up right-handed), `exports/race_paths.json` schema, UE5 / Unity / Godot / Blender import notes, and the complete flat PBR material table.

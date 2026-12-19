# Frontier v17 — Shipwreck, Aircraft, Train, Tank, Comms, Building & Spline Road Exhibits Guide

All scenes, hero vessels, crashed SolidArc B-Rep aircraft (WW2, Commercial, Current Military), procedural modular trains, **10 articulated next-gen hexagonal-turret concept tanks**, **8 C++20 communication towers & satellite dishes**, and **24 C++20 architectural buildings, construction sites, nuclear-fractured urban centres & small-block spline road networks** (plus 3 `.fracture.bin` rigid-body physics sidecars) are exported in **binary glTF 2.0 (`.glb`)** using **1 unit = 1 meter**, **right-handed Y-up**, clean node hierarchies, **seed-driven procedural damage** (exported with `--damage-seed 42 --severity 0.62`), and **100% pure textureless PBR materials** (zero bitmap textures, zero AI-generated images).

## Exported Files (90 GLBs · 249.42 MB)

| File | Size | Triangles | PBR Materials |
| :--- | ---: | ---: | ---: |
| `desert_shipwreck_scene.glb` | 19.52 MB | 646,507 | 69 |
| `ocean_shipwreck_scene.glb` | 23.97 MB | 864,917 | 62 |
| `modern_freighter_desert.glb` | 2.41 MB | 78,045 | 29 |
| `modern_freighter_ocean.glb` | 2.62 MB | 90,938 | 37 |
| `modern_tanker_desert.glb` | 0.81 MB | 26,442 | 26 |
| `modern_corvette_desert.glb` | 0.74 MB | 24,102 | 23 |
| `modern_submarine_desert.glb` | 0.36 MB | 12,712 | 19 |
| `modern_icebreaker_desert.glb` | 0.89 MB | 27,994 | 25 |
| `modern_liner_desert.glb` | 1.15 MB | 37,156 | 24 |
| `old_galleon_desert.glb` | 4.36 MB | 125,372 | 21 |
| `old_galleon_ocean.glb` | 5.09 MB | 157,448 | 22 |
| `old_caravel_desert.glb` | 1.48 MB | 47,887 | 20 |
| `old_brigantine_desert.glb` | 1.85 MB | 64,634 | 23 |
| `old_longship_desert.glb` | 0.86 MB | 21,809 | 21 |
| `old_junk_desert.glb` | 1.27 MB | 37,887 | 22 |
| `old_trireme_desert.glb` | 0.77 MB | 20,588 | 19 |
| `plane_desert_scene.glb` | 13.66 MB | 556,770 | 50 |
| `plane_jungle_scene.glb` | 10.88 MB | 443,423 | 53 |
| `plane_arctic_scene.glb` | 11.15 MB | 465,274 | 54 |
| `plane_city_scene.glb` | 10.27 MB | 365,454 | 56 |
| `aircraft_ww2_fighter_desert.glb` | 0.93 MB | 40,076 | 20 |
| `aircraft_ww2_spitfire_desert.glb` | 0.88 MB | 38,474 | 20 |
| `aircraft_ww2_p38_desert.glb` | 1.08 MB | 48,670 | 18 |
| `aircraft_ww2_bf109_arctic.glb` | 0.77 MB | 33,902 | 14 |
| `aircraft_ww2_c47_desert.glb` | 2.69 MB | 112,210 | 27 |
| `aircraft_ww2_b17_city.glb` | 2.53 MB | 109,432 | 23 |
| `aircraft_airliner_jet_desert.glb` | 3.97 MB | 143,368 | 33 |
| `aircraft_turboprop_desert.glb` | 3.20 MB | 125,148 | 34 |
| `aircraft_military_cargo_arctic.glb` | 3.99 MB | 167,198 | 29 |
| `aircraft_c17_dropship_city.glb` | 4.00 MB | 153,614 | 35 |
| `tank_r50_viper_standard.glb` | 1.20 MB | 31,844 | 23 |
| `tank_c105_strider_standard.glb` | 1.34 MB | 35,804 | 23 |
| `tank_lx120_lynx_standard.glb` | 1.38 MB | 36,712 | 22 |
| `tank_l120_paladin_standard.glb` | 1.58 MB | 41,510 | 21 |
| `tank_m1x_vanguard_standard.glb` | 1.45 MB | 38,616 | 22 |
| `tank_t94_volkov_standard.glb` | 1.61 MB | 42,678 | 23 |
| `tank_arc_valkyrie_standard.glb` | 1.44 MB | 38,708 | 22 |
| `tank_tiger_ironclad_standard.glb` | 1.59 MB | 43,562 | 22 |
| `tank_m140_kodiak_standard.glb` | 1.78 MB | 47,886 | 23 |
| `tank_obj295_monolith_standard.glb` | 1.74 MB | 46,080 | 24 |
| `train_city_scene.glb` | 7.12 MB | 192,056 | 60 |
| `train_desert_scene.glb` | 5.46 MB | 226,761 | 41 |
| `train_forest_scene.glb` | 6.10 MB | 236,299 | 49 |
| `train_diesel_loco_desert.glb` | 1.04 MB | 42,620 | 19 |
| `train_steam_loco_clean.glb` | 0.75 MB | 26,504 | 19 |
| `train_steam_tender_clean.glb` | 0.79 MB | 36,548 | 15 |
| `train_bullet_train_clean.glb` | 0.51 MB | 18,642 | 18 |
| `train_electric_loco_clean.glb` | 0.60 MB | 24,364 | 19 |
| `train_emd_f7_clean.glb` | 0.51 MB | 19,644 | 14 |
| `train_passenger_diesel_clean.glb` | 0.54 MB | 23,436 | 16 |
| `train_switcher_loco_clean.glb` | 0.60 MB | 23,136 | 16 |
| `train_subway_emu_city.glb` | 0.71 MB | 20,144 | 25 |
| `train_passenger_coach_forest.glb` | 0.58 MB | 18,464 | 28 |
| `train_boxcar_desert.glb` | 0.60 MB | 22,244 | 20 |
| `train_tank_car_desert.glb` | 0.48 MB | 21,528 | 12 |
| `train_flatcar_city.glb` | 0.65 MB | 22,990 | 21 |
| `train_hopper_car_forest.glb` | 0.52 MB | 21,328 | 19 |
| `train_caboose_forest.glb` | 0.56 MB | 22,082 | 22 |
| `comms_cell_monopole.glb` | 2.28 MB | 42,798 | 20 |
| `comms_urban_spine.glb` | 2.86 MB | 47,806 | 20 |
| `comms_radar_tower.glb` | 0.66 MB | 8,860 | 16 |
| `comms_telemetry_dish.glb` | 0.80 MB | 11,154 | 21 |
| `comms_alpine_relay.glb` | 2.98 MB | 40,068 | 19 |
| `comms_vla_radio.glb` | 0.99 MB | 13,636 | 13 |
| `comms_trench_array.glb` | 1.08 MB | 15,608 | 15 |
| `comms_equipment_kit.glb` | 1.04 MB | 15,706 | 23 |
| `city_downtown.glb` | 7.76 MB | 144,438 | 76 |
| `city_construction.glb` | 6.19 MB | 112,022 | 62 |
| `city_apocalypse.glb` | 5.17 MB | 98,846 | 42 |
| `bldg_terracotta_fluted.glb` | 1.15 MB | 21,416 | 42 |
| `bldg_amber_stagger.glb` | 1.26 MB | 23,356 | 44 |
| `bldg_limestone_bronze.glb` | 0.87 MB | 15,990 | 41 |
| `bldg_curtain_terracotta.glb` | 2.39 MB | 45,212 | 44 |
| `bldg_sawtooth_timber.glb` | 0.81 MB | 14,436 | 41 |
| `bldg_cobalt_checker.glb` | 1.23 MB | 22,820 | 44 |
| `bldg_charcoal_cyan.glb` | 1.17 MB | 21,668 | 46 |
| `bldg_emerald_cantilever.glb` | 1.11 MB | 20,424 | 43 |
| `bldg_copper_origami.glb` | 1.64 MB | 30,824 | 43 |
| `bldg_limestone_wave.glb` | 2.39 MB | 45,248 | 41 |
| `bldg_white_diamond.glb` | 1.59 MB | 29,752 | 41 |
| `bldg_origami_white.glb` | 1.23 MB | 22,740 | 41 |
| `bldg_const_highrise.glb` | 2.16 MB | 39,634 | 44 |
| `bldg_const_scaffold.glb` | 1.64 MB | 29,558 | 47 |
| `bldg_construction_kit.glb` | 0.58 MB | 9,446 | 29 |
| `bldg_ruin_corner.glb` | 1.87 MB | 39,569 | 31 |
| `bldg_ruin_core.glb` | 2.02 MB | 42,629 | 31 |
| `bldg_ruin_cascade.glb` | 2.05 MB | 43,254 | 30 |
| `road_junction_block.glb` | 3.67 MB | 66,426 | 63 |
| `road_hillside_block.glb` | 3.13 MB | 56,160 | 67 |
| `road_stress_junctions.glb` | 2.27 MB | 39,838 | 53 |

## v17 Highlights — Detailed Cranes, Ground-Floor Podiums & Spline Road System

- **Spline-Based Road & Multi-Curve N-Way Junction Engine (`exhibits/bldg_roads.hpp`)**: Catmull-Rom road splines with automatic curve-curve intersection detection, N-way hub clustering (2, 3, 4, 5, 6+ curves meeting at a single point form one unified junction polygon), per-arm curb trimming & quadratic Bézier fillet curb returns, continuous `heightFn(x, z)` incline/hill/mountain conformity, segmented alternating granite curbstones, concrete gutter pans, running-bond tiled sidewalks, dropped-curb ADA ramps with yellow tactile dome strips, parallel & 45° angled parking bays (including blue accessible stalls & wheel stops), recessed cast-iron stormwater drain grates with curb-inlet hoods, circular bolted manholes, sidewalk handholes, strictly upright city props (curved LED streetlamps, mast-arm traffic signals, red fire hydrants, timber benches, bins, bike racks, utility cabinets, pay-stations, STOP/street-name signs, glass bus shelter, tree pits w/ grates, cones), toggleable 3D multi-layered potholes (`Potholes_Light` / `Potholes_Extra`, jagged cracked asphalt rim, gravel sub-base, pebbles, physical wet puddles), and toggleable `RoadSplineViz`.
- **3 Compact Small-Block Road Exhibits**: `road_junction_block` (58×58 m flat 5-way single-point hub + 3-way Y-branch + 4 v17 showcase buildings), `road_hillside_block` (58×58 m sloped mountain-incline block climbing ~7.5 m with retaining walls & stepped deep-granite building foundation skirts), and `road_stress_junctions` (60×60 m 6-way asymmetric starburst hub + acute 34°–68° crisscrossing test pad). Plus upgraded curbs, gutters, drains, manholes, ADA ramps, signals, hydrants & toggleable potholes on `city_downtown`, `city_construction`, and `city_apocalypse`.
- **Interactive WebGL Road Lab (`src/scene/liveRoadGen.ts`)**: Real-time controls for preset, hill shape & incline grade (0–22%), crossing angle (25°–90°), parking mode, pothole count (0–28) / +1 / clear / wet puddles / click-directly-on-road pothole placement, and spline/prop/building toggles.
- **Redesigned Architectural Ground Floors (`exhibits/bldg_generator.hpp`)**: 5 distinct podium archetypes (`MonumentalLobby`, `RetailMarquee`, `GalleryColonnade`, `CivicPavilion`, `UrbanIndustrial`) with dressed-granite water-tables, brass-inlaid piers, up/down wall sconces, 3-wing circular revolving doors, deeply recessed vestibules, twin tie-rod cantilevered marquee canopies, sloped striped fabric awnings, projecting blade signs, ADA side ramps, flanking planters, brass Siamese FDC standpipes, 3D interior reception/pendant/display setups, wrapped corner storefronts, ribbed louver vents, rear sectional loading shutters w/ yellow bollards, and tiled standalone sidewalk plinths.
- **Upgraded High-Detail Tower Cranes (`exhibits/bldg_construction.hpp`)**: Cruciform I-beam undercarriage w/ outrigger jacks & knee braces, 4×2 stacked ballast blocks w/ tie-down straps, bolted mast splice collars, internal caged ladder & rest platforms, hydraulic telescoping climbing cage w/ chrome rams & yellow toe-boards, pinned tie-in anchorage collars, circular toothed slewing ring w/ twin vertical slew-drive motors, raked panoramic cab w/ interior seat/consoles, AC condenser & wiper, cathead spire w/ grooved sheave, beacon & anemometer, twin-bar pendant stays w/ turnbuckles, tapered jib nose w/ running rails, wire ropes, worklights & side sign, 4-wheel flanged trolley, 4-fall hazard-striped hook block w/ curved forged hook & latch, and counter-jib w/ grooved hoist winch drum, motor, control cabinet & stepped precast counterweight slabs.

## v16 Highlights — C++20 Building Generator, 12 Facades, Construction & Noisy-Sphere Fracture

- **Standalone C++20 Source (`exhibits/bldg_*.hpp`, `bldg_main.cpp`)**: Compiled with `make -C exhibits buildings` (or `make -C exhibits all && make -C exhibits run-all`), outputting **21** `.glb` packs + **3** `.fracture.bin` physics sidecars into `public/buildings/` (and mirrored into `exports/`).
- **3 Urban Centre Cities**: `city_downtown` (6-building 4-way boulevard with 1 active construction tower), `city_construction` (4-tower canyon with red/yellow/blue tower cranes, concrete placing booms, hoists, scaffolding & shoring), and `city_apocalypse` (airburst-fractured urban centre with toppled crane & fallen rubble).
- **12 Reference Architectural Facades**: `bldg_terracotta_fluted`, `bldg_amber_stagger`, `bldg_limestone_bronze`, `bldg_curtain_terracotta`, `bldg_sawtooth_timber`, `bldg_cobalt_checker`, `bldg_charcoal_cyan`, `bldg_emerald_cantilever`, `bldg_copper_origami`, `bldg_limestone_wave`, `bldg_white_diamond`, and `bldg_origami_white` — each with realistic ground floors (recessed glazed storefronts, double-door lobbies, canopies, steps, bollards, warm interiors, rear service doors) and rooftop mechanicals.
- **3 Construction Exhibits**: `bldg_const_highrise`, `bldg_const_scaffold`, and `bldg_construction_kit` featuring tower cranes (animated `CraneSlewPivot_*` / `CraneTrolleyPivot_*` / `CraneHookPivot_*`), concrete placing booms, Alimak hoists, galvanized scaffolding with terracotta-red toe-boards, orange/yellow Acrow shoring props, H20 formwork, orange safety netting, and site gear.
- **Strict Conditional Rebar**: **Zero** rebar is emitted on completed intact buildings. Protruding rebar starter cages appear on active construction tops, and plastically bent/exposed rebar (`ExposedRebar`) appears **strictly** along fractured blast-cut faces facing open air (and hides at `t = 0` when intact!).
- **Exact Noisy-UV-Sphere Fracture & Physics Pipeline**: First builds the complete building; places one or more 3-octave fBM+ridged noise-displaced UV spheres (`BlastSphereViz`); boolean-splits every structural & facade block via 3D convex half-space clipping into (a) the surviving piece (capped with `M_Bldg_ConcreteBroken` / `M_Bldg_ConcreteCharred`, BFS-checked for ground connectivity so zero disconnected floaters remain) and (b) the explosion piece; Voronoi-shatters the explosion piece into angular shards; and runs a 390-step 60 Hz rigid-body gravity/slab/heightfield/stacking simulation (baked into `SettledDebris` + streamed at 60fps via `*.fracture.bin` on `bldg_ruin_corner`, `bldg_ruin_core`, and `bldg_ruin_cascade`).

## v15 Highlights — C++20 Comms Exhibits, Wire Simulation & Physical Optics

- **Standalone C++20 Source (`exhibits/`)**: All 8 communication & satellite assets (`comms_cell_monopole`, `comms_urban_spine`, `comms_radar_tower`, `comms_telemetry_dish`, `comms_alpine_relay`, `comms_vla_radio`, `comms_trench_array`, `comms_equipment_kit`) are compiled from C++20 headers (`exhibits/comms_*.hpp`, `comms_main.cpp`) with `make -C exhibits run`, outputting binary `.glb` + `.wires.json` chains into `public/exhibits/` (and mirrored into `exports/`). See `exhibits/README.md` for the full hardware glossary (Sector Antenna, Massive MIMO AAU, RRU/RRH, TMA/RET, Microwave Backhaul Drum Dish, Coax Drip Loop & Jumper, Hybrid Trunk & Ice Bridge, BTS Cabinet, Cosecant-Squared Radar Reflector, Cassegrain Parabolic Dish & Sub-Reflector, Quadrupod, Geodesic Radome, Aviation Obstruction Beacon, Alidade & Elevation Bull-Gear).
- **Dual-Stage Wire Simulation**: C++20 PBD/Verlet catenary relaxation bakes realistic gravity-sagged coax drip loops, helical slack coils, and umbilical festoon jumpers into the static `BakedWires` node of each GLB. In the HTML/WebGL viewer, `LiveVerletWireSystem` (`src/scene/commsExhibits.ts`) reads each exhibit's `.wires.json` sidecar to simulate real-time gusting wind sway (0–22 m/s), coil rest-shape springs, and flexing node-to-node cables across moving `AzimuthPivot` / `ElevationPivot` joints (with an instant toggle back to C++ Static).
- **Real Physical Optical Materials (Zero Textures)**: Tank optics (`M_Tank_OpticCyan`, `M_Tank_OpticIR`, `M_Tank_LensRuby`, `M_Tank_LensSapphire`, `M_Tank_LensEmerald`, `M_Tank_LensGermanium`) and comms lenses/beacons (`M_Comms_BeaconGlass`, `M_Comms_AmberGlass`, `M_Comms_OpticGlass`) use `THREE.MeshPhysicalMaterial` over recessed matte-black baffled iris cavities — zero painted decals or image textures.
- **Hexagonal / Sharp-Edged Tank Turrets**: All 10 tanks feature crisp faceted hexagonal/octagonal arrowhead wedge turrets, matching sharp turret rings, octagonal crew hatches/SEOSS/LWR/LiDAR housings, and 6-sided RWS bases.

## Race Paths, Drive-Through Tunnels & Breakable Deck Gaps

- **`exports/race_paths.json`**: Closed spline waypoints, port-to-starboard hull-tunnel portals (`entry`, `center`, `exit`, `width`, `height`), and breakable deck-gap trigger bounding boxes for both **Skeleton Dune (Desert)** and **Abyssal Shelf (Ocean)**.
- **`Breakable_DeckGap_*` glTF Nodes**: Every hero vessel includes a named group spanning a deck gap (cargo hold hatch, helideck grate, promenade glass atrium skylight, waist plank bridge, or catwalk). Each group contains independent pre-fractured shard child meshes (`Shard_0..N`) plus an intact rim frame — swap in a Chaos/PhysX/Jolt trigger volume matching `race_paths.json` so players can smash straight through on contact.
- **Unobstructed Hull Tunnels**: Internal transverse ribs, stringers, bulkheads, boilers, and submarine ring frames are procedurally carved clear inside each tunnel's corridor (`side: 0`), paired with outward-curled 3D torn-steel petals and salvaged drive-up ramps (`Desert_RaceRamps` / `Ocean_RaceRamps`).
- **Non-Exported Overlays**: Sky domes, volumetric god rays, dust/marine snow, studio display tracks (`FX_StudioDisplayTrack`), and the glowing `FX_RacePathOverlay` ribbon stay strictly out of `.glb` exports.
- **Modular Procedural Trains**: Built to real **1.435 m standard gauge** with running railhead at **`y = 0`** and **`+Z` forward**. Every car keeps cleanly articulated child nodes: `Bogie_Front` / `Bogie_Rear` (yaw pivot for curved track following), `*_Axle_0..N` (rotate around local `X` by `-distance / wheelRadius`), sliding `Door_*` leaves, and `Pantograph_0` on the Subway EMU. Coupler snap points (`front` / `rear`), dimensions, gauge, and wheel radius are embedded in `userData.trainMeta` and `userData.couplers` (glTF `extras`). Boxcars, passenger coaches, and subway EMUs include openable doors and optional drive-through `Breakable_DeckGap_*` portals.
- **Regenerate with a Custom Damage Seed**:
  ```bash
  npx tsx scripts/export-glb.ts --damage-seed 1337 --severity 0.75
  ```

## Engine Import Notes

- **Unreal Engine 5**: Drag & drop `.glb` into the Content Browser (Interchange glTF importer; meters convert to centimeters automatically). Bind `Breakable_DeckGap_*` groups to Geometry Collections or simulate physics on `Shard_*` children on trigger overlap.
- **Unity (URP / HDRP)**: Import via `com.unity.cloud.gltfast` (native 1 unit = 1 m). Attach a trigger collider to each `Breakable_DeckGap_*` node and add `Rigidbody` impulses to its child shards.
- **Godot 4**: Drop directly into `res://`. Native glTF 2.0 Y-up meter import with named flat `StandardMaterial3D` slots.
- **Blender 4+**: `File -> Import -> glTF 2.0 (.glb/.gltf)`. Bake Material IDs directly from the distinct `M_*` flat PBR slots.

## Flat PBR Material Slots (480)

| Material Name | Base Color (sRGB) | Roughness | Metalness | Category |
| :--- | :---: | ---: | ---: | :--- |
| `M_Steel_Hull_Slate` | `#3c4c5c` | 0.78 | 0.32 | steel |
| `M_Steel_Hull_SlateFaded` | `#4c5d6d` | 0.84 | 0.22 | steel |
| `M_Steel_Hull_OceanTeal` | `#3b656b` | 0.60 | 0.28 | steel |
| `M_Steel_Hull_OceanTealDark` | `#2e5156` | 0.64 | 0.28 | steel |
| `M_Steel_BootTop_Dark` | `#1e2429` | 0.78 | 0.30 | steel |
| `M_Steel_Antifouling_Red` | `#6b2f26` | 0.88 | 0.14 | steel |
| `M_Steel_Antifouling_Ocean` | `#522c27` | 0.70 | 0.18 | steel |
| `M_Steel_Rust_Deep` | `#4b2619` | 0.93 | 0.12 | steel |
| `M_Steel_Rust_Mid` | `#733820` | 0.92 | 0.08 | steel |
| `M_Steel_Rust_Orange` | `#954c28` | 0.91 | 0.06 | steel |
| `M_Steel_Rust_Ocean` | `#473026` | 0.74 | 0.16 | steel |
| `M_Steel_Frame_Interior` | `#32221c` | 0.90 | 0.25 | steel |
| `M_Steel_Superstructure_Cream` | `#bfb39e` | 0.85 | 0.10 | steel |
| `M_Steel_Superstructure_Grey` | `#8f928d` | 0.86 | 0.14 | steel |
| `M_Steel_Superstructure_Ocean` | `#677a78` | 0.68 | 0.16 | steel |
| `M_Steel_Deck_OxideGreen` | `#3f5146` | 0.87 | 0.18 | steel |
| `M_Steel_Deck_Dark` | `#2e3133` | 0.85 | 0.28 | steel |
| `M_Steel_Deck_OceanSilt` | `#384b44` | 0.72 | 0.18 | steel |
| `M_Funnel_Crimson` | `#7c2b26` | 0.82 | 0.16 | steel |
| `M_Funnel_Ochre` | `#9e7430` | 0.76 | 0.18 | steel |
| `M_Funnel_Cap_Black` | `#1b1d1f` | 0.86 | 0.28 | steel |
| `M_Container_TealFaded` | `#3a6266` | 0.84 | 0.22 | steel |
| `M_Container_OchreFaded` | `#966b38` | 0.85 | 0.20 | steel |
| `M_Container_MaroonFaded` | `#63302f` | 0.86 | 0.22 | steel |
| `M_Trawler_FadedBlue` | `#3b586e` | 0.86 | 0.22 | steel |
| `M_Lifeboat_SafetyOrange` | `#a84c2b` | 0.80 | 0.08 | steel |
| `M_Oak_Weathered` | `#6a523c` | 0.92 | 0.00 | wood |
| `M_Oak_SunBleached` | `#8f7d67` | 0.94 | 0.00 | wood |
| `M_Oak_DarkTarred` | `#3e2f23` | 0.90 | 0.00 | wood |
| `M_Oak_RibFrame` | `#574230` | 0.92 | 0.00 | wood |
| `M_Oak_SplinterEdge` | `#a38765` | 0.95 | 0.00 | wood |
| `M_Oak_Deck_Mid` | `#7f6c56` | 0.93 | 0.00 | wood |
| `M_Oak_Trim_Ochre` | `#9c783f` | 0.86 | 0.08 | wood |
| `M_Oak_Waterlogged_Dark` | `#473d32` | 0.58 | 0.02 | wood |
| `M_Oak_Waterlogged_Mid` | `#5f5141` | 0.62 | 0.02 | wood |
| `M_Oak_Waterlogged_Moss` | `#4e5f47` | 0.68 | 0.00 | wood |
| `M_Oak_Waterlogged_Rib` | `#524436` | 0.60 | 0.02 | wood |
| `M_Oak_Waterlogged_Trim` | `#7d6e4c` | 0.64 | 0.06 | wood |
| `M_Timber_MastPine` | `#7a644b` | 0.90 | 0.00 | wood |
| `M_Timber_MastPine_Wet` | `#3a342c` | 0.62 | 0.02 | wood |
| `M_Wood_Barrel` | `#624833` | 0.90 | 0.00 | wood |
| `M_Wood_CarriageRed` | `#5c2c24` | 0.90 | 0.00 | wood |
| `M_Iron_CastDark` | `#26282a` | 0.72 | 0.68 | metal |
| `M_Iron_ForgedRusted` | `#462c22` | 0.86 | 0.36 | metal |
| `M_Steel_WireCable` | `#2d3033` | 0.68 | 0.58 | metal |
| `M_Bronze_Propeller` | `#7d683f` | 0.44 | 0.82 | metal |
| `M_Brass_Tarnished` | `#8f7744` | 0.48 | 0.78 | metal |
| `M_Bronze_Verdigris` | `#497367` | 0.64 | 0.48 | metal |
| `M_Glass_WindowDark` | `#11191e` | 0.14 | 0.18 | misc |
| `M_Interior_DarkVoid` | `#141110` | 0.98 | 0.00 | misc |
| `M_Rubber_Fender` | `#1f2022` | 0.90 | 0.04 | misc |
| `M_Rope_Hemp` | `#8c7858` | 0.96 | 0.00 | fabric |
| `M_Rope_TarredStanding` | `#3f3428` | 0.94 | 0.00 | fabric |
| `M_Rope_BleachedRunning` | `#ab9875` | 0.96 | 0.00 | fabric |
| `M_Rope_Hemp_Wet` | `#4e4739` | 0.76 | 0.00 | fabric |
| `M_Rope_Tarred_Wet` | `#28241e` | 0.74 | 0.00 | fabric |
| `M_Fabric_SailCanvas` | `#c2b398` | 0.95 | 0.00 | fabric |
| `M_Fabric_SailCrimson` | `#7c382c` | 0.94 | 0.00 | fabric |
| `M_Fabric_SailCanvas_Wet` | `#5c665f` | 0.78 | 0.00 | fabric |
| `M_Wood_CaravelOchreRed` | `#6e3929` | 0.90 | 0.00 | wood |
| `M_Wood_LongshipTarred` | `#31271f` | 0.88 | 0.02 | wood |
| `M_Wood_NorseShieldBlue` | `#395264` | 0.88 | 0.02 | wood |
| `M_Wood_NorseShieldOchre` | `#916e34` | 0.88 | 0.02 | wood |
| `M_Steel_NavyGrey` | `#58626b` | 0.78 | 0.28 | steel |
| `M_Steel_NavyDark` | `#3e464d` | 0.80 | 0.30 | steel |
| `M_Steel_NavyOcean` | `#41585e` | 0.62 | 0.28 | steel |
| `M_Steel_TankerMaroon` | `#5c2e2b` | 0.80 | 0.26 | steel |
| `M_Steel_TankerCharcoal` | `#2c2f33` | 0.82 | 0.28 | steel |
| `M_Steel_SubmarineHull` | `#2c3338` | 0.72 | 0.38 | steel |
| `M_Steel_SubmarineOcean` | `#2d4348` | 0.58 | 0.34 | steel |
| `M_Steel_SubmarineDeck` | `#3e464d` | 0.80 | 0.30 | steel |
| `M_Steel_IcebreakerOrange` | `#b84a27` | 0.72 | 0.24 | steel |
| `M_Steel_IcebreakerOcean` | `#6b3e33` | 0.62 | 0.22 | steel |
| `M_Steel_LinerNavy` | `#232c38` | 0.72 | 0.28 | steel |
| `M_Steel_HelideckGreen` | `#3e5447` | 0.86 | 0.14 | steel |
| `M_Paint_HelideckYellow` | `#cfa43a` | 0.82 | 0.04 | steel |
| `M_Wood_JunkVermilion` | `#8c3124` | 0.86 | 0.02 | wood |
| `M_Paint_JunkGold` | `#b89242` | 0.68 | 0.28 | wood |
| `M_Metal_TriremeBronze` | `#91703b` | 0.42 | 0.78 | metal |
| `M_Glass_NavGreen` | `#2f8252` | 0.30 | 0.10 | misc |
| `M_Paint_LifebuoyOrange` | `#c94c24` | 0.68 | 0.02 | misc |
| `M_Composite_RadomeWhite` | `#d4cfc4` | 0.56 | 0.04 | misc |
| `M_Breakable_RustedGrate` | `#7a5233` | 0.88 | 0.32 | steel |
| `M_Breakable_CrackedPlanks` | `#9e7c54` | 0.94 | 0.00 | wood |
| `M_Desert_SandDune` | `#c8a374` | 0.95 | 0.00 | desert |
| `M_Desert_SandDrift` | `#c8a374` | 0.95 | 0.00 | desert |
| `M_Desert_SaltCrust` | `#b8a287` | 0.92 | 0.00 | desert |
| `M_Desert_Sandstone_Warm` | `#8f6948` | 0.94 | 0.00 | desert |
| `M_Desert_Sandstone_Dark` | `#634733` | 0.95 | 0.00 | desert |
| `M_Desert_DeadScrub` | `#5f5140` | 0.96 | 0.00 | desert |
| `M_Ocean_SeabedSilt` | `#6e7f7c` | 0.94 | 0.00 | ocean |
| `M_Ocean_SiltDrift` | `#6e7f7c` | 0.94 | 0.00 | ocean |
| `M_Ocean_Rock_Basalt` | `#2e3c42` | 0.88 | 0.04 | ocean |
| `M_Ocean_Rock_Limestone` | `#4c5f5c` | 0.90 | 0.00 | ocean |
| `M_Ocean_Rock_AlgaeCap` | `#3c5244` | 0.92 | 0.00 | ocean |
| `M_Coral_Staghorn` | `#b86e54` | 0.84 | 0.00 | coral |
| `M_Coral_StaghornPale` | `#cfa284` | 0.86 | 0.00 | coral |
| `M_Coral_TableSage` | `#7c9468` | 0.85 | 0.00 | coral |
| `M_Coral_BrainOchre` | `#ad9456` | 0.88 | 0.00 | coral |
| `M_Coral_SeaFan` | `#9e5960` | 0.84 | 0.00 | coral |
| `M_Marine_TubeSponge` | `#bf8e42` | 0.82 | 0.00 | coral |
| `M_Marine_Kelp` | `#344f38` | 0.66 | 0.00 | coral |
| `M_Marine_Barnacle` | `#8a8e84` | 0.90 | 0.00 | coral |
| `M_Marine_AlgaeEncrust` | `#364d3c` | 0.86 | 0.00 | coral |
| `M_Marine_FishSilver` | `#8ea8b0` | 0.36 | 0.42 | coral |
| `M_Marine_FishAmber` | `#b08b4f` | 0.42 | 0.25 | coral |
| `M_Studio_Floor` | `#252a30` | 0.88 | 0.08 | misc |
| `M_Studio_Ring` | `#3d454e` | 0.65 | 0.35 | misc |
| `M_Air_AirlineWhite` | `#dcd9d0` | 0.48 | 0.14 | aircraft |
| `M_Air_AirlineCreamDirty` | `#bfb7a4` | 0.72 | 0.10 | aircraft |
| `M_Air_AirlineSoot` | `#6b6a67` | 0.88 | 0.12 | aircraft |
| `M_Air_AluminumBare` | `#b4bcc2` | 0.36 | 0.76 | aircraft |
| `M_Air_AluminumOxidized` | `#848b90` | 0.62 | 0.56 | aircraft |
| `M_Air_ZincChromateRib` | `#7d8a52` | 0.68 | 0.32 | aircraft |
| `M_Air_InteriorFrameDark` | `#3b4044` | 0.78 | 0.42 | aircraft |
| `M_Air_CamoOlive` | `#6e7242` | 0.76 | 0.14 | aircraft |
| `M_Air_CamoOliveDark` | `#474c2c` | 0.82 | 0.12 | aircraft |
| `M_Air_CamoOchre` | `#b27b43` | 0.78 | 0.10 | aircraft |
| `M_Air_WW1Linen` | `#cbb990` | 0.90 | 0.00 | aircraft |
| `M_Air_WW1LinenAged` | `#8f7b54` | 0.94 | 0.00 | aircraft |
| `M_Air_LiveryCrimson` | `#9e2e2b` | 0.52 | 0.16 | aircraft |
| `M_Air_LiveryNavy` | `#243c5a` | 0.52 | 0.18 | aircraft |
| `M_Air_LiveryTeal` | `#2c686e` | 0.54 | 0.16 | aircraft |
| `M_Air_RoundelRed` | `#a82a26` | 0.68 | 0.06 | aircraft |
| `M_Air_RoundelBlue` | `#233b6b` | 0.68 | 0.06 | aircraft |
| `M_Air_StealthGrey` | `#565d64` | 0.58 | 0.34 | aircraft |
| `M_Air_StealthCharcoal` | `#393f46` | 0.64 | 0.38 | aircraft |
| `M_Air_TacticalCargoGrey` | `#6b757e` | 0.66 | 0.24 | aircraft |
| `M_Air_RadomeFiberglass` | `#9c8b68` | 0.78 | 0.06 | aircraft |
| `M_Air_CanopyGoldTint` | `#6e5a28` | 0.16 | 0.62 | aircraft |
| `M_Air_PropellerBlack` | `#222426` | 0.46 | 0.34 | aircraft |
| `M_Air_PropTipYellow` | `#d9b126` | 0.48 | 0.12 | aircraft |
| `M_Air_ExhaustTitanium` | `#4c433e` | 0.42 | 0.72 | aircraft |
| `M_Air_CabinSeatBlue` | `#2f455e` | 0.88 | 0.00 | aircraft |
| `M_Air_ScorchBlack` | `#1c1a19` | 0.96 | 0.04 | aircraft |
| `M_Air_SpruceSpar` | `#8f6236` | 0.78 | 0.00 | aircraft |
| `M_Air_AluminumPolished` | `#d0d7dc` | 0.18 | 0.90 | aircraft |
| `M_Air_SkinPanelAlt` | `#ccc8bc` | 0.56 | 0.18 | aircraft |
| `M_Air_PanelSeam` | `#585c60` | 0.80 | 0.34 | aircraft |
| `M_Air_WoodMahogany` | `#6e391b` | 0.34 | 0.04 | aircraft |
| `M_Air_CockpitLeather` | `#4a2b18` | 0.74 | 0.00 | aircraft |
| `M_Air_CopperRadiator` | `#9e6b3b` | 0.36 | 0.82 | aircraft |
| `M_Air_Gunmetal` | `#26292d` | 0.40 | 0.78 | aircraft |
| `M_Air_CockpitGlass` | `#162b3d` | 0.06 | 0.44 | aircraft |
| `M_Air_CockpitDash` | `#181a1d` | 0.90 | 0.14 | aircraft |
| `M_Air_RubberGasket` | `#1b1d20` | 0.88 | 0.04 | aircraft |
| `M_Air_CabinWindowShade` | `#c4bfb3` | 0.84 | 0.02 | aircraft |
| `M_Air_TireTreadGroove` | `#101214` | 0.98 | 0.02 | aircraft |
| `M_Air_CabinInsulation` | `#a8935c` | 0.92 | 0.00 | aircraft |
| `M_Air_TitaniumNozzle` | `#696763` | 0.34 | 0.82 | aircraft |
| `M_Air_StealthRAMEdge` | `#7e868d` | 0.50 | 0.28 | aircraft |
| `M_Air_DeIceBoot` | `#232528` | 0.74 | 0.06 | aircraft |
| `M_Air_BeaconRed` | `#cc241f` | 0.18 | 0.12 | aircraft |
| `M_Air_LandingLight` | `#f2eee2` | 0.14 | 0.45 | aircraft |
| `M_Air_CargoBayLiner` | `#5c636b` | 0.78 | 0.24 | aircraft |
| `M_Air_CargoBayFloor` | `#383d42` | 0.86 | 0.34 | aircraft |
| `M_Air_CargoRollerBrass` | `#bda062` | 0.34 | 0.78 | aircraft |
| `M_Air_JumpSeatWebbing` | `#5e5344` | 0.90 | 0.04 | aircraft |
| `M_Air_HazardYellow` | `#e6b422` | 0.46 | 0.14 | aircraft |
| `M_Air_DropLightGreen` | `#22c55e` | 0.16 | 0.08 | aircraft |
| `M_Air_DropLightAmber` | `#f59e0b` | 0.16 | 0.08 | aircraft |
| `M_Air_DropLightRed` | `#ef4444` | 0.16 | 0.08 | aircraft |
| `M_Air_CargoBayLED` | `#faf6e8` | 0.14 | 0.10 | aircraft |
| `M_Tank_SandBase` | `#c4ae86` | 0.78 | 0.08 | tank |
| `M_Tank_SandDark` | `#9c8662` | 0.82 | 0.12 | tank |
| `M_Tank_Dunkelgelb` | `#b59b62` | 0.80 | 0.10 | tank |
| `M_Tank_DunkelDark` | `#877043` | 0.84 | 0.14 | tank |
| `M_Tank_OliveUS` | `#586041` | 0.80 | 0.12 | tank |
| `M_Tank_OliveUSDark` | `#3f462e` | 0.84 | 0.16 | tank |
| `M_Tank_RussianGreen` | `#3c4d38` | 0.78 | 0.14 | tank |
| `M_Tank_RussianDark` | `#293626` | 0.82 | 0.18 | tank |
| `M_Tank_Soviet4BO` | `#4d5d3b` | 0.80 | 0.12 | tank |
| `M_Tank_SovietDark` | `#364329` | 0.84 | 0.16 | tank |
| `M_Tank_PanzerGrey` | `#4a5056` | 0.76 | 0.18 | tank |
| `M_Tank_PanzerDark` | `#33383d` | 0.82 | 0.22 | tank |
| `M_Tank_ArcticWhite` | `#d8dde2` | 0.78 | 0.06 | tank |
| `M_Tank_ArcticGrey` | `#9ea7b0` | 0.80 | 0.10 | tank |
| `M_Tank_UrbanSlate` | `#5c6670` | 0.74 | 0.18 | tank |
| `M_Tank_UrbanDark` | `#3c444c` | 0.80 | 0.22 | tank |
| `M_Tank_TrackSteel` | `#3d3f42` | 0.62 | 0.72 | tank |
| `M_Tank_TrackSteelWorn` | `#8a8f96` | 0.34 | 0.88 | tank |
| `M_Tank_TrackRubber` | `#1b1d1f` | 0.90 | 0.04 | tank |
| `M_Tank_ERABlock` | `#2b302d` | 0.74 | 0.28 | tank |
| `M_Tank_GunSteel` | `#2f3338` | 0.42 | 0.80 | tank |
| `M_Tank_GunBore` | `#08090a` | 0.96 | 0.08 | tank |
| `M_Tank_OpticGlass` | `#2fa8c9` | 0.03 | 0.06 | tank |
| `M_Tank_OpticIR` | `#b5284c` | 0.03 | 0.08 | tank |
| `M_Tank_Headlight` | `#fff8e1` | 0.14 | 0.18 | tank |
| `M_Tank_Taillight` | `#b91c1c` | 0.18 | 0.12 | tank |
| `M_Tank_MuzzleFlash` | `#ffcf66` | 0.20 | 0.00 | tank |
| `M_Tank_UnditchingLog` | `#6e5236` | 0.90 | 0.02 | tank |
| `M_Tank_ExhaustRust` | `#593d2b` | 0.86 | 0.48 | tank |
| `M_Tank_MarkingWhite` | `#e6e2d6` | 0.74 | 0.04 | tank |
| `M_Tank_MarkingRed` | `#9e2a24` | 0.70 | 0.06 | tank |
| `M_Tank_GhostGrey` | `#8d959e` | 0.56 | 0.24 | tank |
| `M_Tank_GhostDark` | `#4c535c` | 0.62 | 0.28 | tank |
| `M_Tank_ObsidianCarbon` | `#181b20` | 0.52 | 0.34 | tank |
| `M_Tank_GraphiteTaupe` | `#696861` | 0.58 | 0.24 | tank |
| `M_Tank_GraphiteDark` | `#383935` | 0.64 | 0.30 | tank |
| `M_Tank_ExpoLime` | `#b7ca32` | 0.48 | 0.14 | tank |
| `M_Tank_NatoOlive` | `#4f5a43` | 0.62 | 0.18 | tank |
| `M_Tank_NatoDark` | `#31382a` | 0.68 | 0.22 | tank |
| `M_Tank_StealthTitanium` | `#9ca5af` | 0.46 | 0.42 | tank |
| `M_Tank_StealthTitaniumDark` | `#58606a` | 0.52 | 0.38 | tank |
| `M_Tank_AESARadar` | `#42403a` | 0.44 | 0.48 | tank |
| `M_Tank_DRLWhite` | `#ffffff` | 0.10 | 0.05 | tank |
| `M_Tank_StatusMint` | `#34d399` | 0.14 | 0.05 | tank |
| `M_Tank_MarkerAmber` | `#f59e0b` | 0.14 | 0.08 | tank |
| `M_Tank_OchreGold` | `#c6a45e` | 0.58 | 0.14 | tank |
| `M_Tank_OchreDark` | `#8b7039` | 0.66 | 0.18 | tank |
| `M_Tank_SlateBlue` | `#4d5f70` | 0.56 | 0.28 | tank |
| `M_Tank_SlateBlueDark` | `#2f3b47` | 0.64 | 0.32 | tank |
| `M_Tank_SignalOrange` | `#d9621f` | 0.46 | 0.16 | tank |
| `M_Tank_TungstenOlive` | `#56594e` | 0.58 | 0.26 | tank |
| `M_Tank_TungstenDark` | `#33362f` | 0.66 | 0.30 | tank |
| `M_Tank_IronCharcoal` | `#4c5651` | 0.54 | 0.30 | tank |
| `M_Tank_IronDark` | `#313835` | 0.62 | 0.34 | tank |
| `M_Tank_BronzeTrim` | `#8c7648` | 0.38 | 0.68 | tank |
| `M_Tank_LensGermanium` | `#1b222c` | 0.02 | 0.82 | tank |
| `M_Tank_LensSapphire` | `#3498d8` | 0.02 | 0.04 | tank |
| `M_Tank_LensRuby` | `#b5285e` | 0.02 | 0.04 | tank |
| `M_Tank_LensEmerald` | `#2aa87c` | 0.02 | 0.04 | tank |
| `M_Tank_OpticBaffle` | `#060709` | 0.98 | 0.04 | tank |
| `M_Tank_OpticIris` | `#242930` | 0.34 | 0.86 | tank |
| `M_Tank_LaserHazard` | `#d9a71c` | 0.52 | 0.12 | tank |
| `M_Tank_OpticBezel` | `#a8b0ba` | 0.28 | 0.88 | tank |
| `M_Jungle_MudBank` | `#4f4331` | 0.86 | 0.02 | foliage |
| `M_Jungle_MossGround` | `#3f592c` | 0.94 | 0.00 | foliage |
| `M_Jungle_CanopyDark` | `#25421f` | 0.84 | 0.00 | foliage |
| `M_Jungle_CanopyMid` | `#3d6b29` | 0.78 | 0.00 | foliage |
| `M_Jungle_FernBright` | `#5c8c32` | 0.74 | 0.00 | foliage |
| `M_Jungle_TreeBark` | `#4a3a2b` | 0.94 | 0.00 | foliage |
| `M_Jungle_Vine` | `#365224` | 0.90 | 0.00 | foliage |
| `M_Jungle_RiverWater` | `#2a3d31` | 0.14 | 0.22 | foliage |
| `M_Jungle_Limestone` | `#616358` | 0.88 | 0.02 | foliage |
| `M_Desert_DryGrass` | `#7a7838` | 0.90 | 0.00 | foliage |
| `M_Arctic_Snow` | `#c8d6e3` | 0.86 | 0.02 | arctic |
| `M_Arctic_SnowPack` | `#9ab0c7` | 0.82 | 0.04 | arctic |
| `M_Arctic_GlacierIce` | `#6b92ad` | 0.24 | 0.12 | arctic |
| `M_Arctic_Basalt` | `#3f4954` | 0.88 | 0.04 | arctic |
| `M_Arctic_RunwayAsphalt` | `#464e56` | 0.90 | 0.02 | arctic |
| `M_Arctic_HangarSteel` | `#68737d` | 0.68 | 0.36 | arctic |
| `M_FX_EmberGlow` | `#ff8a2b` | 0.35 | 0.00 | misc |
| `M_Safety_ConeOrange` | `#d9531e` | 0.56 | 0.04 | urban |
| `M_City_Asphalt` | `#33373c` | 0.92 | 0.02 | urban |
| `M_City_Concrete` | `#787b7e` | 0.88 | 0.02 | urban |
| `M_City_ConcreteWeathered` | `#53575b` | 0.92 | 0.02 | urban |
| `M_City_LimestoneFacade` | `#9c9688` | 0.84 | 0.02 | urban |
| `M_City_BrickDark` | `#6c493e` | 0.90 | 0.02 | urban |
| `M_City_TowerGlass` | `#2b3a44` | 0.22 | 0.38 | urban |
| `M_City_CrosswalkWhite` | `#c4c2ba` | 0.88 | 0.00 | urban |
| `M_City_LaneYellow` | `#b59436` | 0.88 | 0.00 | urban |
| `M_City_SignNavy` | `#1f2e3d` | 0.62 | 0.22 | urban |
| `M_City_CarBurnt` | `#3b322d` | 0.86 | 0.28 | urban |
| `M_Train_RailheadSteel` | `#9ea6ad` | 0.28 | 0.88 | train |
| `M_Train_RailWebRust` | `#5c3c2a` | 0.84 | 0.42 | train |
| `M_Train_SleeperCreosote` | `#3c3127` | 0.94 | 0.00 | train |
| `M_Train_SleeperConcrete` | `#7d807d` | 0.90 | 0.02 | train |
| `M_Train_BallastGrey` | `#595a58` | 0.95 | 0.00 | train |
| `M_Train_BallastTan` | `#8f7d63` | 0.95 | 0.00 | train |
| `M_Train_BallastMoss` | `#4d5742` | 0.95 | 0.00 | train |
| `M_Train_BogieCastIron` | `#24272b` | 0.72 | 0.58 | train |
| `M_Train_BogieRusted` | `#45352b` | 0.82 | 0.44 | train |
| `M_Train_CoilSpring` | `#4b4038` | 0.62 | 0.66 | train |
| `M_Train_BrakeShoe` | `#5a3a29` | 0.80 | 0.50 | train |
| `M_Train_Underframe` | `#1d2024` | 0.80 | 0.42 | train |
| `M_Train_StainlessFluted` | `#a8b0b6` | 0.34 | 0.76 | train |
| `M_Train_StainlessWeathered` | `#7d8387` | 0.58 | 0.52 | train |
| `M_Train_GalvanizedRoof` | `#6e7377` | 0.64 | 0.46 | train |
| `M_Train_LocoArmourYellow` | `#c48f22` | 0.54 | 0.14 | train |
| `M_Train_LocoYellowFaded` | `#9c7c3e` | 0.78 | 0.08 | train |
| `M_Train_LocoNavy` | `#22354a` | 0.56 | 0.18 | train |
| `M_Train_LocoCrimson` | `#7c2520` | 0.60 | 0.14 | train |
| `M_Train_LocoForestOlive` | `#394934` | 0.68 | 0.12 | train |
| `M_Train_LocoArcticSlate` | `#45596b` | 0.58 | 0.20 | train |
| `M_Train_LocoRescueOrange` | `#b54d1e` | 0.56 | 0.14 | train |
| `M_Train_SafetyYellow` | `#d4a620` | 0.48 | 0.12 | train |
| `M_Train_SafetyRed` | `#a8221c` | 0.46 | 0.12 | train |
| `M_Train_BoxcarOxide` | `#6b3324` | 0.78 | 0.14 | train |
| `M_Train_BoxcarOxideFade` | `#824b37` | 0.88 | 0.08 | train |
| `M_Train_BoxcarGreen` | `#2f4b39` | 0.76 | 0.14 | train |
| `M_Train_BoxcarBlue` | `#2c4a63` | 0.74 | 0.14 | train |
| `M_Train_TankBlack` | `#1e2124` | 0.52 | 0.30 | train |
| `M_Train_TankWhite` | `#c4c2b8` | 0.62 | 0.10 | train |
| `M_Train_RustHeavy` | `#69341d` | 0.92 | 0.16 | train |
| `M_Train_RustStreak` | `#8a4c28` | 0.88 | 0.12 | train |
| `M_Train_GrimeSoot` | `#2d2b28` | 0.92 | 0.08 | train |
| `M_Train_DustSand` | `#b59d78` | 0.94 | 0.00 | train |
| `M_Train_TransitGlass` | `#162c3d` | 0.08 | 0.42 | train |
| `M_Train_LampAmber` | `#e59a1a` | 0.16 | 0.25 | train |
| `M_Train_Headlight` | `#f7f1d8` | 0.12 | 0.35 | train |
| `M_Train_TaillightRed` | `#cc1f1a` | 0.16 | 0.20 | train |
| `M_Train_LampDead` | `#454a4f` | 0.34 | 0.48 | train |
| `M_Train_RubberDiaphragm` | `#191b1d` | 0.88 | 0.04 | train |
| `M_Train_CopperCatenary` | `#7a5a3a` | 0.42 | 0.78 | train |
| `M_Train_InsulatorCeramic` | `#b8aa92` | 0.26 | 0.08 | train |
| `M_Train_OakDeck` | `#6b563f` | 0.90 | 0.00 | train |
| `M_Train_CratePine` | `#9c7e52` | 0.86 | 0.00 | train |
| `M_Train_CoalLoad` | `#1a1c1f` | 0.86 | 0.16 | train |
| `M_Train_SeatBlue` | `#27435e` | 0.82 | 0.02 | train |
| `M_Train_SeatBurgundy` | `#5c262c` | 0.82 | 0.02 | train |
| `M_Train_ContainerBlue` | `#2c5472` | 0.68 | 0.20 | train |
| `M_Train_ContainerTeal` | `#23594f` | 0.68 | 0.20 | train |
| `M_Train_ContainerRed` | `#7a2c24` | 0.72 | 0.18 | train |
| `M_Train_ContainerOchre` | `#9e6c28` | 0.72 | 0.16 | train |
| `M_Train_MetroTeal` | `#1e5b6e` | 0.48 | 0.16 | train |
| `M_Train_MetroAmber` | `#bf6d1b` | 0.48 | 0.16 | train |
| `M_Train_CabooseRed` | `#8a261f` | 0.68 | 0.12 | train |
| `M_Train_BridgeSteelRust` | `#47433e` | 0.80 | 0.48 | train |
| `M_Forest_PineDark` | `#1e3622` | 0.86 | 0.00 | foliage |
| `M_Forest_PineMid` | `#2c4d2e` | 0.82 | 0.00 | foliage |
| `M_Forest_SoilLitter` | `#3e3528` | 0.94 | 0.00 | foliage |
| `M_Train_MossPad` | `#4c6d2c` | 0.94 | 0.00 | foliage |
| `M_Train_SnowCrust` | `#cfdbe6` | 0.84 | 0.02 | arctic |
| `M_Air_CockpitGlassTint` | `#1b3d54` | 0.05 | 0.28 | aircraft |
| `M_Air_AvionicsMfdCyan` | `#1b6d85` | 0.18 | 0.10 | aircraft |
| `M_Air_AvionicsMfdAmber` | `#9e6c1e` | 0.22 | 0.10 | aircraft |
| `M_Air_PilotSeatGrey` | `#454b52` | 0.88 | 0.02 | aircraft |
| `M_Air_RadomeHoneycomb` | `#8f7d58` | 0.88 | 0.04 | aircraft |
| `M_Train_SteamBoilerBlack` | `#282c32` | 0.48 | 0.34 | train |
| `M_Train_SmokeboxGraphite` | `#5b6066` | 0.62 | 0.56 | train |
| `M_Train_LocoBrass` | `#c49a3a` | 0.28 | 0.86 | train |
| `M_Train_ShinkansenPearl` | `#e6e9ec` | 0.24 | 0.18 | train |
| `M_Train_ShinkansenBlue` | `#18447a` | 0.28 | 0.22 | train |
| `M_Train_WarbonnetRed` | `#a8231d` | 0.34 | 0.20 | train |
| `M_Train_WarbonnetGold` | `#d49d24` | 0.36 | 0.24 | train |
| `M_Train_SwitcherCream` | `#dfd1a4` | 0.56 | 0.08 | train |
| `M_Train_VectronWhite` | `#dde1e4` | 0.36 | 0.14 | train |
| `M_Train_VectronBlue` | `#164b75` | 0.38 | 0.20 | train |
| `M_Train_ChargerMidnight` | `#172d4a` | 0.30 | 0.24 | train |
| `M_Train_ChargerScarlet` | `#c42422` | 0.32 | 0.18 | train |
| `M_Train_WhiteTrim` | `#e2e4e6` | 0.50 | 0.08 | train |
| `M_Comms_RadomeWhite` | `#e4e2da` | 0.44 | 0.06 | comms |
| `M_Comms_RadomeWarm` | `#d7d1c2` | 0.50 | 0.06 | comms |
| `M_Comms_RadomeGrey` | `#c4c9ce` | 0.48 | 0.10 | comms |
| `M_Comms_GalvSteel` | `#8b939a` | 0.46 | 0.72 | comms |
| `M_Comms_GalvDark` | `#5c646b` | 0.54 | 0.68 | comms |
| `M_Comms_SteelBright` | `#b5bdc4` | 0.30 | 0.86 | comms |
| `M_Comms_SteelTruss` | `#9da6ae` | 0.42 | 0.74 | comms |
| `M_Comms_SteelDark` | `#353b42` | 0.52 | 0.62 | comms |
| `M_Comms_RRUHeatsink` | `#2d3238` | 0.48 | 0.68 | comms |
| `M_Comms_CableCoax` | `#16181b` | 0.74 | 0.08 | comms |
| `M_Comms_CableYellow` | `#d8a21e` | 0.48 | 0.12 | comms |
| `M_Comms_CableOrange` | `#cf5e22` | 0.50 | 0.12 | comms |
| `M_Comms_DishWhite` | `#cfd6dc` | 0.46 | 0.24 | comms |
| `M_Comms_DishAluminum` | `#9ea5ab` | 0.40 | 0.62 | comms |
| `M_Comms_DishWeathered` | `#7a7e80` | 0.64 | 0.46 | comms |
| `M_Comms_DishRust` | `#7c4727` | 0.84 | 0.26 | comms |
| `M_Comms_DishBunker` | `#5a5f62` | 0.70 | 0.34 | comms |
| `M_Comms_Concrete` | `#7a7e80` | 0.88 | 0.02 | comms |
| `M_Comms_ConcreteDark` | `#585d63` | 0.90 | 0.04 | comms |
| `M_Comms_ConcretePad` | `#62676b` | 0.86 | 0.04 | comms |
| `M_Comms_BunkerArmor` | `#4e5456` | 0.68 | 0.36 | comms |
| `M_Comms_PipeRust` | `#584c44` | 0.76 | 0.44 | comms |
| `M_Comms_CabinetBeige` | `#c8c4b6` | 0.56 | 0.18 | comms |
| `M_Comms_CabinetGrey` | `#959ba1` | 0.52 | 0.26 | comms |
| `M_Comms_LabelBlue` | `#235ea8` | 0.42 | 0.18 | comms |
| `M_Comms_HazardYellow` | `#e0ad20` | 0.46 | 0.12 | comms |
| `M_Comms_CopperGround` | `#b66e3c` | 0.34 | 0.86 | comms |
| `M_Comms_GeodesicPanel` | `#d8e0e6` | 0.36 | 0.16 | comms |
| `M_Comms_BirdSilhouette` | `#1a1d21` | 0.78 | 0.08 | comms |
| `M_Comms_BeaconGlassRed` | `#ef4444` | 0.03 | 0.04 | comms |
| `M_Comms_BeaconEmitterRed` | `#ff5a52` | 0.12 | 0.05 | comms |
| `M_Comms_BeaconGlassAmber` | `#f59e0b` | 0.03 | 0.04 | comms |
| `M_Comms_BeaconEmitterAmber` | `#ffcc4d` | 0.12 | 0.05 | comms |
| `M_Comms_OpticGlass` | `#2b95cc` | 0.03 | 0.06 | comms |
| `M_Comms_StatusLED` | `#22c55e` | 0.14 | 0.06 | comms |
| `M_Bldg_ConcreteRaw` | `#a2a09a` | 0.88 | 0.02 | building |
| `M_Bldg_ConcreteSlab` | `#8e8c86` | 0.90 | 0.03 | building |
| `M_Bldg_ConcreteDark` | `#5a5c5e` | 0.92 | 0.04 | building |
| `M_Bldg_ConcreteLight` | `#c7c4bc` | 0.84 | 0.02 | building |
| `M_Bldg_ConcreteBroken` | `#706b63` | 0.96 | 0.02 | building |
| `M_Bldg_ConcreteCharred` | `#262423` | 0.97 | 0.04 | building |
| `M_Bldg_RebarDark` | `#3a3634` | 0.56 | 0.78 | building |
| `M_Bldg_RebarRust` | `#6e3e26` | 0.78 | 0.52 | building |
| `M_Bldg_BrickInfill` | `#9c553a` | 0.88 | 0.03 | building |
| `M_Bldg_RubbleDust` | `#847d72` | 0.96 | 0.02 | building |
| `M_Bldg_TerraSalmon` | `#ce6e52` | 0.72 | 0.05 | building |
| `M_Bldg_TerraDeep` | `#b0573e` | 0.76 | 0.05 | building |
| `M_Bldg_StuccoWhite` | `#e8ecef` | 0.78 | 0.02 | building |
| `M_Bldg_AmberOchre` | `#d08d4b` | 0.76 | 0.04 | building |
| `M_Bldg_SpandrelBrown` | `#825134` | 0.78 | 0.06 | building |
| `M_Bldg_LimestoneCream` | `#ddd6c9` | 0.74 | 0.03 | building |
| `M_Bldg_BronzeAnodized` | `#7a5740` | 0.36 | 0.72 | building |
| `M_Bldg_BronzeDark` | `#493529` | 0.40 | 0.70 | building |
| `M_Bldg_TerraFin` | `#b85848` | 0.62 | 0.12 | building |
| `M_Bldg_TerraFinLit` | `#e67e5a` | 0.48 | 0.14 | building |
| `M_Bldg_SlatePodium` | `#464b50` | 0.72 | 0.16 | building |
| `M_Bldg_TimberWarm` | `#c98d67` | 0.66 | 0.06 | building |
| `M_Bldg_TimberRib` | `#b0734f` | 0.70 | 0.06 | building |
| `M_Bldg_WallCharcoal` | `#33363a` | 0.74 | 0.18 | building |
| `M_Bldg_BlueCobalt` | `#3462b8` | 0.68 | 0.06 | building |
| `M_Bldg_BlueCornflower` | `#5f90d9` | 0.70 | 0.05 | building |
| `M_Bldg_BlueSky` | `#9bc8f2` | 0.70 | 0.04 | building |
| `M_Bldg_BlueIce` | `#cbe2f5` | 0.72 | 0.04 | building |
| `M_Bldg_BlindAlu` | `#a6aeb5` | 0.38 | 0.66 | building |
| `M_Bldg_CharcoalBrick` | `#3b3e42` | 0.84 | 0.08 | building |
| `M_Bldg_CharcoalBand` | `#2c2f33` | 0.80 | 0.12 | building |
| `M_Bldg_CyanReveal` | `#14b8d4` | 0.34 | 0.28 | building |
| `M_Bldg_MuralPurple` | `#7c5cc4` | 0.58 | 0.08 | building |
| `M_Bldg_MuralTeal` | `#26c4b8` | 0.54 | 0.10 | building |
| `M_Bldg_MuralCoral` | `#e86a78` | 0.56 | 0.08 | building |
| `M_Bldg_EmeraldPanel` | `#2e6b4f` | 0.52 | 0.18 | building |
| `M_Bldg_EmeraldDeep` | `#204d38` | 0.56 | 0.20 | building |
| `M_Bldg_PenthouseStone` | `#5b5f63` | 0.78 | 0.08 | building |
| `M_Bldg_CopperRose` | `#dc9775` | 0.30 | 0.68 | building |
| `M_Bldg_CopperRib` | `#b87354` | 0.34 | 0.68 | building |
| `M_Bldg_CopperShadow` | `#6e3e2b` | 0.38 | 0.76 | building |
| `M_Bldg_SandstoneWarm` | `#c7bfa9` | 0.78 | 0.03 | building |
| `M_Bldg_SandstoneShade` | `#a89f8a` | 0.82 | 0.03 | building |
| `M_Bldg_PrecastWhite` | `#eaebe6` | 0.68 | 0.03 | building |
| `M_Bldg_PrecastShade` | `#cdd0cb` | 0.72 | 0.04 | building |
| `M_Bldg_PerfDark` | `#23272b` | 0.52 | 0.64 | building |
| `M_Bldg_OrigamiWhite` | `#f2efea` | 0.60 | 0.04 | building |
| `M_Bldg_WalnutLouver` | `#4f3524` | 0.58 | 0.14 | building |
| `M_Bldg_Travertine` | `#b6a68e` | 0.72 | 0.05 | building |
| `M_Bldg_FrameDark` | `#1e2226` | 0.36 | 0.72 | building |
| `M_Bldg_FrameAlu` | `#9fa7ae` | 0.32 | 0.80 | building |
| `M_Bldg_InteriorWall` | `#d4cec2` | 0.86 | 0.02 | building |
| `M_Bldg_InteriorFloor` | `#5e5b55` | 0.76 | 0.08 | building |
| `M_Bldg_InteriorDark` | `#272a2e` | 0.88 | 0.04 | building |
| `M_Bldg_CurtainSheer` | `#e8e6df` | 0.82 | 0.02 | building |
| `M_Bldg_RoofMembrane` | `#4a4e52` | 0.90 | 0.04 | building |
| `M_Bldg_HVACGrey` | `#8c949c` | 0.44 | 0.64 | building |
| `M_Bldg_LightWarm` | `#ffe4b5` | 0.18 | 0.04 | building |
| `M_Bldg_LightUplight` | `#ffd996` | 0.18 | 0.04 | building |
| `M_Bldg_LightCool` | `#ddf0ff` | 0.18 | 0.04 | building |
| `M_Bldg_GlassCurtain` | `#486985` | 0.03 | 0.14 | building |
| `M_Bldg_GlassLobby` | `#88adc4` | 0.03 | 0.08 | building |
| `M_Bldg_GlassWarm` | `#7a8c96` | 0.03 | 0.10 | building |
| `M_Bldg_GlassDark` | `#22303d` | 0.03 | 0.18 | building |
| `M_Bldg_GlassBalustrade` | `#b8d6e6` | 0.02 | 0.06 | building |
| `M_Bldg_GlassShard` | `#a8cfe0` | 0.02 | 0.16 | building |
| `M_Bldg_CraneYellow` | `#e5a812` | 0.38 | 0.32 | building |
| `M_Bldg_CraneRed` | `#c83c26` | 0.40 | 0.30 | building |
| `M_Bldg_CraneBlue` | `#1c4fa1` | 0.38 | 0.34 | building |
| `M_Bldg_ShoreOrange` | `#e85a1b` | 0.42 | 0.34 | building |
| `M_Bldg_ScaffoldGalv` | `#b0b7bd` | 0.36 | 0.78 | building |
| `M_Bldg_ToeboardRed` | `#b54534` | 0.76 | 0.06 | building |
| `M_Bldg_FormworkWood` | `#c89b54` | 0.80 | 0.04 | building |
| `M_Bldg_NetOrange` | `#f26419` | 0.78 | 0.04 | building |
| `M_Bldg_TarpTan` | `#c2a882` | 0.86 | 0.02 | building |
| `M_Bldg_SiteBlue` | `#266ea8` | 0.46 | 0.28 | building |
| `M_Bldg_Asphalt` | `#2d3034` | 0.92 | 0.04 | building |
| `M_Bldg_AsphaltScorch` | `#1c1b1a` | 0.97 | 0.03 | building |
| `M_Bldg_RoadStripe` | `#e2dfd5` | 0.78 | 0.02 | building |
| `M_Bldg_Sidewalk` | `#a9a8a2` | 0.88 | 0.02 | building |
| `M_Bldg_Curb` | `#8b8a84` | 0.90 | 0.02 | building |
| `M_Bldg_FoliageGreen` | `#3f6a36` | 0.78 | 0.02 | building |
| `M_Bldg_FoliageAutumn` | `#5a7d3c` | 0.76 | 0.02 | building |
| `M_Bldg_TrunkBark` | `#4f3d2f` | 0.90 | 0.02 | building |
| `M_Bldg_BlastSphere` | `#ff4d1a` | 0.28 | 0.04 | building |
| `M_Bldg_PaverA` | `#bab7af` | 0.86 | 0.02 | building |
| `M_Bldg_PaverB` | `#9e9b93` | 0.88 | 0.02 | building |
| `M_Bldg_PaverC` | `#c8c1b4` | 0.85 | 0.02 | building |
| `M_Bldg_PaverBorder` | `#5e6266` | 0.88 | 0.04 | building |
| `M_Bldg_CurbLight` | `#a3a098` | 0.86 | 0.03 | building |
| `M_Bldg_CurbDark` | `#828078` | 0.88 | 0.03 | building |
| `M_Bldg_GutterConc` | `#686b6e` | 0.90 | 0.04 | building |
| `M_Bldg_TactileYellow` | `#e6b41c` | 0.62 | 0.04 | building |
| `M_Bldg_RoadYellow` | `#e8b21e` | 0.72 | 0.02 | building |
| `M_Bldg_ParkingBlue` | `#2366c4` | 0.68 | 0.04 | building |
| `M_Bldg_AsphaltPatch` | `#1f2226` | 0.90 | 0.05 | building |
| `M_Bldg_GravelSub` | `#6e665b` | 0.96 | 0.02 | building |
| `M_Bldg_PuddleWet` | `#2a3e4d` | 0.02 | 0.08 | building |
| `M_Bldg_CastIron` | `#2e3236` | 0.46 | 0.84 | building |
| `M_Bldg_HydrantRed` | `#c92a22` | 0.34 | 0.28 | building |
| `M_Bldg_SignalRed` | `#ff3b30` | 0.18 | 0.05 | building |
| `M_Bldg_SignalAmber` | `#ffb82e` | 0.18 | 0.05 | building |
| `M_Bldg_SignalGreen` | `#2ce574` | 0.18 | 0.05 | building |
| `M_Bldg_SignGreen` | `#1d6b44` | 0.42 | 0.24 | building |
| `M_Bldg_AwningBurgundy` | `#7d2b2e` | 0.82 | 0.03 | building |
| `M_Bldg_AwningForest` | `#264f3b` | 0.82 | 0.03 | building |
| `M_Bldg_SoilDark` | `#3d2e22` | 0.96 | 0.01 | building |
| `M_Bldg_BrassWarm` | `#c9a45c` | 0.28 | 0.86 | building |
| `M_Bldg_GranitePlinth` | `#4e5154` | 0.54 | 0.12 | building |
| `M_Bldg_TerrainGrass` | `#4f6b40` | 0.92 | 0.01 | building |
| `M_Bldg_TerrainRock` | `#69645c` | 0.94 | 0.02 | building |
| `M_Bldg_SplineCyan` | `#00e5ff` | 0.24 | 0.04 | building |
| `M_Bldg_SplineHub` | `#ff9d00` | 0.24 | 0.04 | building |

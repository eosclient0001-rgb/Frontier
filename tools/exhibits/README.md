# Frontier C++20 Exhibits (Comms, Satellites, Buildings, Cities & Spline Roads)

Zero-dependency **C++20** procedural 3D generators with zero image textures (pure flat + physical PBR glTF 2.0 `.glb` packs):
1. **Communications & Satellite Exhibits (`frontier_comms`, 8 GLBs + `.wires.json`)** — Verlet/PBD wire simulator, telecom towers, modular RF hardware & satellite ground-station dishes (`src/scene/commsExhibits.ts`).
2. **Architectural Building, Construction, Fracture & Spline Road Engine (`frontier_buildings`, 24 GLBs + 3 `.fracture.bin`)** — 3 urban-centre city blocks, 12 reference architectural facades (with 5 redesigned ground-floor podium archetypes), 3 construction/crane/scaffolding exhibits (high-detail tower crane), 3 hero blast-fractured ruins (noisy-UV-sphere boolean split, 3D Voronoi shatter, rigid-body collapse physics), and 3 compact spline-road block dioramas (N-way junction hub, inclined hillside block, and multi-angle crisscross stress test) (`src/scene/buildingExhibits.ts` + interactive client-side generators `src/scene/liveBuildingGen.ts` & `src/scene/liveRoadGen.ts`).

## Build & Regenerate

```bash
cd exhibits
make all          # compiles both build/frontier_comms and build/frontier_buildings (-std=c++20 -O2 -Wall -Wextra -Wpedantic)
make run          # writes ../../public/exhibits/*.{glb,wires.json} (8 comms exhibits)
make buildings    # writes ../../public/buildings/*.glb + *.fracture.bin (24 building/city/road exhibits)
make run-all      # runs both generators
```

## Source Layout

| File | Role |
| --- | --- |
| `comms_math.hpp` | Right-handed Y-up `Vec3`, column-major `Mat4`, orthonormal basis frames, `SplitMix64` PRNG, sRGB→linear conversion |
| `comms_mesh.hpp` | Indexed per-material `MeshBuilder` (beveled prisms, lofts, cylinders, tori, struts, parallel-transport tubes, geodesic domes, grated decks, handrails) + hierarchical `ExhibitNode` |
| `comms_wire_sim.hpp` | Damped **Verlet/PBD rope & cable simulator** (gravity, Gauss-Seidel distance constraints, tapered vertical pole collision, coiled slack loops) exporting both baked GLB tubes (`BakedWires`) and companion `*.wires.json` rest polylines |
| `comms_glb.hpp` | Standalone binary **glTF 2.0** (`.glb`) writer with exact `POSITION` `min`/`max`, hierarchical translation pivots (`AzimuthPivot`, `ElevationPivot`), and physical PBR glass extensions (`KHR_materials_ior`, `clearcoat`, `transmission`, `volume`, `iridescence`) |
| `comms_parts.hpp` | Reusable telecom hardware builders returning exact world-space RF port anchors |
| `comms_towers.hpp` | `comms_cell_monopole`, `comms_urban_spine`, `comms_radar_tower`, `comms_equipment_kit` |
| `comms_dishes.hpp` | Shared `addParabolicDishAssembly()` + `comms_telemetry_dish`, `comms_alpine_relay`, `comms_vla_radio`, `comms_trench_array` |
| `comms_main.cpp` | CLI entry point emitting all 8 comms exhibits |
| `bldg_materials.hpp` | 113 textureless `bldg_*` PBR materials (12 facade palettes, physical dielectric glass & `bldg_puddle_wet` water w/ `ior: 1.333`, cranes/netting/scaffolding, broken/charred concrete, rebar, paving/curbs/markings/awnings/terrain) |
| `bldg_fracture.hpp` | 3-octave fBM+ridged `NoisyBlastSphere`, `ConvexPoly` 3D half-space boolean clipper, 3D Voronoi shatter, BFS 2.4 m ground-connectivity check (no floating chunks), and bent rebar emitter (`emitBentRebarRod`, strictly on blast-cut faces facing open air) |
| `bldg_physics.hpp` | 60 Hz 390-step rigid-body collapse simulation (gravity, surviving-slab AABB deflection, 1.1 m rubble heightfield, shard-to-shard separation, sleep, talus dust mound baking, and `FRAC` v1 binary `.fracture.bin` encoder) |
| `bldg_construction.hpp` | Rebar starter cages, orange/yellow Acrow shoring props & H20 formwork, safety netting, galvanized H-frame scaffolding w/ terracotta-red toe-boards, high-detail animated `buildTowerCrane` (`Crane{Slew,Trolley,Hook}Pivot_*`: cruciform ballast, splice flanges, caged ladder/platforms, hydraulic climbing cage, tie-ins, toothed slewing ring, raked panoramic cab, cathead w/ stiled ladder/anemometer/beacon, twin pendants, triangular jib/rails/nose sheave, 4-wheel trolley, 4-fall striped hook block & forged hook, counter-jib winch & 6 stepped slabs), concrete placing boom, Alimak hoist, site gear, toppled crane |
| `bldg_facades.hpp` | 12 reference architectural facade builders (`terracotta_fluted`, `amber_stagger`, `limestone_bronze`, `curtain_terracotta`, `sawtooth_timber`, `cobalt_checker`, `charcoal_cyan`, `emerald_cantilever`, `copper_origami`, `limestone_wave`, `white_diamond`, `origami_white`) |
| `bldg_generator.hpp` | Parametric building generator (`Completed`, `Construction`, `Fractured`) with `foundationDepth` granite retaining skirt, tiled 3-tone plinth w/ segmented curbs/gutter/drains/bollards/bike rack, 5 ground-floor `PodiumStyle` archetypes (`MonumentalLobby`, `RetailMarquee`, `GalleryColonnade`, `CivicPavilion`, `UrbanIndustrial`), recessed vestibules/revolving doors/awnings/canopies/ADA ramps/3D interiors, and strict conditional rebar (zero rebar on completed intact buildings) |
| `bldg_roads.hpp` | Catmull-Rom spline road engine (`buildRoadNetwork`) with pairwise curve intersection & T-junction splitting, N-way hub clustering (`2..6+`), Bézier fillet curb returns, continuous `heightFn(x,z)` incline conformity (`Flat`/`GentleSlope`/`SteepRidge`), retaining walls, crowned asphalt, gutters, segmented curbs, tiled sidewalks, parallel & 45° parking w/ ADA blue stalls, dropped-curb tactile ramps, markings/crosswalks, drains/manholes, toggleable 3D potholes (`Potholes_Light`/`Potholes_Extra`), upright city props, and `RoadSplineViz` overlay |
| `bldg_cities.hpp` | 74×64 m urban street grid w/ `addUrbanStreetDetailsV17` (`city_downtown`, `city_construction`, `city_apocalypse`), `bldg_construction_kit`, and 3 compact spline-road block dioramas (`road_junction_block`, `road_hillside_block`, `road_stress_junctions`) |
| `bldg_main.cpp` | CLI entry point emitting all 24 building/city/road GLBs + 3 `.fracture.bin` trajectory sidecars |

## Real-World Equipment Glossary

- **Monopole Mast** — Tapered 12-sided galvanized tubular steel pole joined by slip-joint collars and a bolted base flange.
- **Sector Antenna (Panel Antenna)** — Tall rectangular fiberglass radome panel radiating a 120° horizontal cellular sector (4G LTE / 5G NR), tilted slightly downward via a **mechanical downtilt scissor bracket** and a **RET (Remote Electrical Tilt)** actuator.
- **Massive MIMO AAU (Active Antenna Unit)** — Compact 5G C-band/n78/mmWave antenna with integrated beamforming transceivers and a dark **finned aluminum heatsink** backplate.
- **RRU / RRH (Remote Radio Unit / Head)** — Weatherproof transceiver box mounted directly behind the antennas (minimizing coaxial RF loss) with side cooling fins.
- **TMA / RET / Combiner (Tower-Mounted Amplifier / Diplexer)** — Compact canister that filters/amplifies weak uplink signals or combines multiple frequency bands onto one feeder.
- **Microwave Backhaul Drum Dish** — Circular shielded parabolic point-to-point link dish with a weather-sealed flat **radome cover** and rear **ODU (Outdoor Unit)** transceiver.
- **Coaxial Feeder Trunk, Jumper Cables & Drip Loops** — Thick corrugated black coax/hybrid-fiber trunks climbing the mast; flexible jumpers exit antenna ports in U-shaped **drip loops** so rainwater sheds off instead of entering connectors, with spare lengths bundled in **slack coils**.
- **Ice Bridge & BTS Cabinet** — Overhead grated steel cable tray shielding feeder trunks from falling ice as they run from the mast to the ground **BTS (Base Transceiver Station)** / power-rectifier shelter cabinets.
- **Aviation Obstruction Beacon** — Pulsing red or amber **Fresnel glass** warning strobe mounted at the apex/corners for aircraft safety.
- **Cosecant-Squared Surveillance Radar** — Rotating curved parabolic-bar scanning reflector backed by an open tubular **space-frame truss**, illuminated by a forward **V-boom offset feed horn** over a square **X-braced lattice tower**.
- **Parabolic Cassegrain Satellite Dish** — Segmented concave aluminum reflector, radial/concentric ribs, open 3D **backing truss**, **quadrupod feed struts** (solid or lattice), central conical **primary feed horn**, and secondary hyperbolic **sub-reflector** / **LNB (Low-Noise Block downconverter)** mounted on an **Az-El (Azimuth-Elevation) pedestal** or **alidade gantry** driven by a curved **elevation bull-gear arc**.
- **Geodesic Radome** — Faceted triangular weatherproof composite sphere protecting sensitive tracking radar/telemetry electronics from snow and high alpine wind.

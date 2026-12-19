# Level 1 — Inverted Underwater Maze (Environment Phase)

## High-Level Concept: Inverted Air & Water
Level 1 is a **natural underwater canyon & cave maze** rebuilt from the ground up using **Rock Formation 2.0** (Pure-SDF stratified karst geometry via `SparseSdfBrickGrid` + `QefDualContour`) and the **Terrain Workspace** architecture.

Unlike a traditional submerged dive level, **air and water are switched**:
- **Dry Seabed Below (`y < uSurfaceY`):** Vehicles drive on dry, air-filled carbonate sand corridors, sandstone reef terraces, and carved karst cave floors with crisp long-range sightlines and full tire/suspension integrator physics.
- **Ocean Ceiling Above (`y >= uSurfaceY`):** The ocean surface hovers overhead as an undulating liquid ceiling exhibiting **Snell's Window** (refracted sky, sun disc, and wave corona inside the ~48.6° critical cone) and **Total Internal Reflection** shimmer outside the cone.
- **Underwater Optics Preserved:** Even though the vehicle drives in air, light passing through the overhead ocean projects **chromatic dual-layer caustics** onto the seabed, rock strata, and coral reefs, while **shadow-mapped volumetric godrays** stream down through open canyons and carved cave skylights.

---

## Phase 1 Deliverables (`Experimental/Level1UnderwaterMaze/`)
1. **Natural Braided Maze Terrain (`src/MazeTerrainWorld.js`)**
   - Coherent forward track flow (`+Z` South Reef Apron → `-Z` North Abyssal Drop-Off) that reads cleanly as a forward driving course while branching into **weaving multi-path canyons, central island pillars, sunken caves, and optional elevated reef shelves**.
   - Exact `surfaceAt(x, z, curY)` height/ramp query and `resolveWallCollision(x, z, radius)` horizontal push-out against canyon cliffs and cave pillars.
2. **Rock Formation 2.0 Pure-SDF Caves, Arches & Reef Cliffs (`src/MazeTerrainWorld.js`)**
   - Uses `evaluateSparseSdf` (`SparseSdfBrickGrid.js`) + `extractDualContourMesh` (`QefDualContour.js`) + `SpatialNoise3D.js` from `Experimental/TerrainWorldEditor/Engine/RockCliff/Core/`.
   - Generates multi-lane **Karst Cave Tunnels with Carved Overhead Skylights** (allowing sunbeams & godrays to pierce cave interiors), **Twin Stratified Rock Arches**, **Abyssal Canyon Overhangs**, and **Stratified Reef Monoliths**.
3. **Coral Reef Ecosystem (`src/MazeTerrainWorld.js` + `src/UnderwaterShaders.js`)**
   - Instanced **Acropora Tabular Shelf Corals** with bright growth rims, **Brain/Anemone Coral Mounds**, and **Staghorn Coral Clusters** anchored onto canyon ledges, cave mouths, and arch undersides.
4. **Inverted Ocean Ceiling, Sun, Caustics & Volumetric Godrays (`src/InvertedOceanEnv.js`, `src/PostGodrays.js`)**
   - Overhead Gerstner ocean ceiling (`Snell's Window` + `TIR`), HDR HalfFloat render target, 28-step shadow-mapped volumetric godray raymarch with Interleaved Gradient Noise jitter, quarter-res HDR bloom, and ACES Filmic tone mapping.
5. **Unreal WASD Camera + Controlled Integrator Vehicle (`src/VehicleAndCamera.js`)**
   - **Unreal 6-DOF Fly Camera** (`RMB/LMB` drag look, `WASD` fly, `E/Q` vertical, `Shift` 3× sprint, `Mouse Wheel` fly speed `0.2×–8.0×`).
   - **Controlled Integrator Vehicle** (ported from `Experimental/UtahCliffs/src/Vehicle.js`: forward/lateral grip split, slope climb/descent gravity, 4-patch pitch/roll attitude, airborne physics, handbrake drift, and dual cave headlights). Toggle `[V]` anytime.
6. **Project Zero Styled Hidable Right-Side Controls (`index.html`, `styles.css`, `main.js`)**
   - Obsidian `#0b0b0b` / charcoal `#121212` floating cards, `#eff4cf` highlight pills, `DM Sans` typography, and `[H]` / button-hidable right-hand slider inspector.

---

## Roadmap for Subsequent Phases (Hooks Reserved)
- **Phase 2A — Realistic Kelp Forest (`arena/a84bf9b2-frontier` Upgrade):** Replace simplified vegetation with high-detail multi-frond realistic kelp blades, textured holdfasts, gas bladders (pneumatocysts), and subsurface translucency reacting to overhead current.
- **Phase 2B — Sharks & Predator Patrols (`arena/58127ffd-frontier`):** Integrate articulated procedural sharks patrolling above the reef shelves and inside the water-ceiling boundary.
- **Phase 2C — Fish Boid Schools (`arena/9684a235-frontier`):** Integrate GPU/CPU boid shoals weaving around coral shelves, arches, and vehicle headlights.

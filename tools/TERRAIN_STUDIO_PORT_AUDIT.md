# Terrain Studio Port-Fidelity Audit: Original (`5079e133`) vs. v2 (`TerrainWorldEditor`)

- **Original (`tools/terrain-studio-original/`):** `eosclient0001-rgb/Frontier` @ `5079e133744eef7bb3a8bd22cab148d1fc4e3325` (`Experimental/TerrainStudio/`, 2026-11-25)
- **Port (`tools/terrain-studio-v2/`):** `egoistinbox-hue/Frontier` @ `arena/3251b1d1-frontier` (`5d20e14d`, `Experimental/TerrainWorldEditor/`)

## Executive Summary

The **core GPU erosion shaders and supporting physics modules were ported almost byte-for-byte verbatim** — the differences you see are **not** caused by rewritten GLSL erosion math. Instead, v2 produces visibly different visuals and weaker/different erosion results because of **(1) a completely replaced renderer**, **(2) a ~9.3× lower particle density and coarser cell scale**, **(3) changed default climate/theme/startup parameters**, **(4) stripped engine features & unported subsystems**, and **(5) concrete integration bugs/gaps** listed below.

---

## 1. Module-by-Module Fidelity Table

| Original (`terrain-studio-original`) | v2 Port (`terrain-studio-v2`) | Size (Orig → v2) | Fidelity |
|---|---|---:|---|
| `src/erosion/erosion-shaders.js` | `Engine/Simulation/ErosionShaders5079.js` | 251,112 → 252,305 B | **Verbatim lines 1–5098**; only `GPU_UPLOAD_TERRAIN_FRAG` and `SIM_TELEMETRY_FRAG` (+37 lines) appended at EOF. |
| `src/erosion/erosion-presets.js` | `Engine/Simulation/ErosionPresets5079.js` | 29,179 → 29,177 B | **Verbatim** (2 import paths renamed only). |
| `src/erosion/rock-calving.js` | `Engine/Simulation/RockCalving5079.js` | 92,214 → 92,202 B | **Verbatim** (2 import paths renamed only). |
| `src/erosion/frost-weathering.js` | `Engine/Simulation/FrostWeathering.js` | 35,414 → 35,414 B | **Byte-for-byte identical.** |
| `src/erosion/seasonal-climate.js` | `Engine/Simulation/SeasonalClimate.js` | 21,615 → 21,615 B | **Byte-for-byte identical.** |
| `src/erosion/stratigraphic-column.js` | `Engine/Simulation/StratigraphicColumn.js` | 15,775 → 15,775 B | **Byte-for-byte identical.** |
| `src/erosion/wind-field-debug.js` | `Engine/Simulation/WindFieldDebug.js` | 13,463 → 13,463 B | **Byte-for-byte identical.** |
| `src/erosion/wind-regime.js` | `Engine/Simulation/WindRegime.js` | 22,955 → 22,955 B | **Byte-for-byte identical.** |
| `src/erosion/gpu-erosion-engine.js` | `Engine/Simulation/GpuErosionEngine5079.js` | 130,061 → 84,363 B | **-45.7 KB** — shares all 20 simulation shaders & same pass order, but strips rendering/camera/mesh/export (8 shaders, 18 methods) and adds `uploadFromRegionRuntime` / `readbackToRegionRuntime` / `setResolution` / `setSimulationSeason` / `step` / `stepBoulderPhysics` / `renderParticles`. |
| `src/erosion/terrain-stack-pipeline.js` | *(replaced)* `Engine/TerrainLayerStack.js` | 96,898 B (unported) | New authoring stack (150 KB), different architecture & parameters. |
| `src/erosion/pipeline-shaders.js` | *(not ported)* | 63,757 B | Omitted. |
| `src/erosion/terrain-stack-presets.js` | *(not ported)* | 65,609 B | Omitted. |
| `src/erosion/sdf-cave-mesher.js` | *(not ported)* | 25,560 B | Omitted. |
| `src/erosion/grass-system.js` | *(not ported)* | 4,852 B | Omitted (no instanced 3D grass blades). |
| `src/geology/sdf-erosion-suite.js`, `rain-erosion.js`, `formations.js`, `sedimentary-formations.js`, `chemical-staining.js`, etc. | *(replaced)* `Engine/RockCliff/RockSdfWindErosion.js`, `RockSdfRainErosion.js`, `RockFormationStackEngine.js`, `RockWeatheringStackEngine.js`, `PureSdfFractureEngine.js` | Rewritten / expanded | New RockFormation 2.0 & Rock Studio 3.0 authoring suite (separate from the heightfield `5079` GPU engine). |
| *(none)* | `Engine/ErosionPhysicsEngine.js` | 66,990 B (new/legacy CPU) | Still wired in `TerrainWorldEditor.js:4071` (`ApplyErosionToRegion`), creating a second legacy CPU erosion path alongside `GpuErosionEngine5079`. |

---

## 2. Why the Two Versions Produce Different Results

### A. Completely Replaced Renderer (Biggest Visual Difference)
- Even though `ErosionShaders5079.js` still contains the original rendering shader strings, **`GpuErosionEngine5079.js` never compiles or uses 8 of them**:
  - `TERRAIN_RENDER_VERT` (2,344 chars) & `TERRAIN_RENDER_FRAG` (**31,726 chars** — full multi-theme geological shading, strata, fabric/micro-detail, specular water, lighting/atmosphere/AO/tonemapping)
  - `ROCK_INSTANCE_VERT` (1,785 chars) & `ROCK_INSTANCE_FRAG` (**13,840 chars**)
  - `GRASS_INSTANCE_VERT` (6,067 chars) & `GRASS_INSTANCE_FRAG` (**3,167 chars**)
  - `SKY_BG_FRAG` (856 chars)
  - `TELEMETRY_FRAG` (replaced by `SIM_TELEMETRY_FRAG`)
- Instead, v2 renders a thin-slab raymarched terrain inside `Engine/TerrainOceanViewport.js` (and boulders via `sdfBoulderProg`).
- Inside `TerrainOceanViewport.js:409-415`, `computeRockAlbedo` explicitly drops the fabric/micro-detail parameters (`int unusedMode, float unusedFabric`), and its `uSimActive == 1` branch (`lines 609–669`) is a condensed ~60-line blend for coarse talus, fine sediment, snow, and blue ice instead of the 31.7 KB `TERRAIN_RENDER_FRAG`.
- `uSimActive` stays **`0`** until `Sim.stepCount > 0` (`TerrainOceanViewport.js:2372`), and `playing` starts **`false`** (vs. `true` in the original), so on initial load you see `TerrainLayerStack`'s un-simulated authoring shader rather than the `5079` simulation state.

### B. ~9.3× Lower Particle Density & Coarser Scale (Biggest Simulation-Strength Difference)
- **Original `DEFAULT_EROSION_PARAMS`:** `worldSpan = 500.0 m`, `gridSize = 512` → `cellSize = 0.977 m/px`; `particleCount = 26,624` (`0.1065 particles/m²`).
- **v2 default region (`Engine/WorldMask2D.js:448` + `TerrainWorldEditor.js:269-286`):** default `bounds` is **`1200 × 1200 m`** (5.76× larger area!), `uploadFromRegionRuntime` sets `p.worldSpan = region.bounds.width` → at `512`, `cellSize = 2.34 m/px` (2.4× coarser); meanwhile `this.gpuSim.particleCount` defaults to **`16,384`** (`0.0114 particles/m²` — **9.3× fewer particles per m²**).
- `dt = 0.085`, `gravity`, and `cloudHeight = 215.0` stay unchanged across different `worldSpan` / `relief` values, and for non-square regions `uploadFromRegionRuntime` uses only `bounds.width` (discarding `bounds.depth` in the solver's `worldSpan`).
- Additionally, `uploadFromRegionRuntime` multiplies `bedrock`, `coarse`, `fine`, and `water` by `mask` and sets `p.relief = Math.max(40, maxH)` (instead of `INIT_TERRAIN_FRAG`'s `168–222 m` preset relief), altering slope gradients, sediment capacity, and normalized `snowline`.

### C. Overridden Startup Defaults & Climate
- `TerrainWorldEditor.js:269-286` overrides `GpuErosionEngine5079` via `SyncGpuEngineFromRegionStack` with:
  - `climateEnabled: true`, `climateRegimeId: 'temperate-maritime'`, `latitudeDeg: 46`, `startDay: 120`, `climateYearsToSimulate: 2`
  - `materialTheme: 0` (original `icelandic-highlands` preset uses `materialTheme: 1` and per-landscape `climateDefaultsForLandscape`)
  - `particleCount: 16384`, `substepsPerFrame: 2`, `playing: false`
- In `SyncGpuEngineFromRegionStack` (`Engine/TerrainLayerStack.js:3279-3355`), each `sim-*` block is guarded by `if (HasLayer('sim-...'))`; if a simulation layer is absent or deleted from a region stack, the engine retains whatever default or previously set value was in `GpuErosionEngine5079.params` instead of disabling it.

### D. Stripped Engine Features in `GpuErosionEngine5079.js`
- **`resetSimulation()`** drops the `p.proceduralModifiers` (`progProceduralMod`) GPU pass loop and changes the fallback preset from `'layered-plateau'` to `'icelandic-highlands'`.
- **`stepSimulation()`** hardcodes `uBrush` mode to `0` (interactive `cloudburst` / `raise` / `carve` brush paths removed).
- `stepThermalTalusOnly()`, `seedInitialSnow()`, and `extractMeshForExport()` were removed (v2 exports via `readbackToRegionRuntime`).

### E. Concrete Integration Bugs / Gaps Found in v2
1. **Option-name mismatch (`TerrainWorldEditor.js:4193`):** calls `new GpuErosionEngine5079(this.view3D.gl, cb, { gridRes: this.gpuSim.resolution })`, whereas `GpuErosionEngine5079`'s constructor reads `options.gridSize ?? 512` (so any non-512 initial resolution is silently ignored until `_setGpuSimResolution` runs `Sim.setResolution(Res)`).
2. **World-space vs. region-local XZ in `computeRockAlbedo` (`TerrainOceanViewport.js:414`):** `pSim = vec3(pHit.x, max(0.0, pHit.y - uSimBaseFloorY), pHit.z)` shifts `Y` by `uSimBaseFloorY` correctly, but leaves `XZ` in world coordinates instead of subtracting the region center — so any region not centered at `(0, 0)` evaluates strata/hardness at a different XZ position than `GpuErosionEngine5079` (`[-worldSpan/2, +worldSpan/2]`).
3. **Dropped fabric shader inputs (`TerrainOceanViewport.js:410`):** `fabricMode` / `fabricStrength` are sent in `uLayerVis.y`, yet `computeRockAlbedo` passes `0` for `unusedMode` and ignores both `unusedMode` and `unusedFabric`.
4. **Dual erosion path (`TerrainWorldEditor.js:4071`):** legacy CPU `ApplyErosionToRegion` (`Engine/ErosionPhysicsEngine.js`) still exists separately from `GpuErosionEngine5079`.

*(Both imported tools are kept faithful to their upstream code; none of the upstream bugs above were altered yet so the port audit stays reproducible. They can be patched directly once we begin building landscapes.)*

---

## v22 Remediation Update (`tools/terrain-studio-v2/` — 2026-12-17)

`tools/terrain-studio-original/` remains **completely untouched** as the `5079e133` reference. The following fixes and performance upgrades were applied in `tools/terrain-studio-v2/` (with `index.html` importmap & script tags bumped to `?v=20261217a`):

### Fixed Audit Items
- **A. Original `5079` visual shaders & 3D grass restored:**
  - Copied `src/erosion/grass-system.js` → `Engine/Simulation/GrassSystem5079.js` (`MAX_GRASS_TUFTS = 44000`, `buildGrassTuftMesh()` 5-blade curved 3D tuft) and registered it in `index.html` importmap.
  - Added `TERRAIN_RENDER_MASKED_FRAG` (bilinear `sdfFieldTex.g` discard for `sdf2D > 0.25` when `uUseRegionMask > 0.5`) and `GRASS_INSTANCE_SCALED_VERT` (`maxGrassDist = max(455.0, span * 0.95)`, `hC < 0.25` cull) to `Engine/Simulation/ErosionShaders5079.js`.
  - Wired `renderSky()`, `renderTerrain()`, `renderRocks()`, `renderGrass()`, and `renderParticles()` in `GpuErosionEngine5079.js` using shared LOD plinth meshes (`64–512`, `(N+2)×(N+2)` skirt) placed via `Translate(cx, baseFloorY, cz) * Scale(spanX/worldSpan, 1, spanZ/worldSpan)`.
  - Defaulted `TerrainOceanViewport.renderMode` to `'fidelity5079'` (with UI toggle `#render-mode-select` to switch to `'sdf-raymarch'`; regions with `hasVol3D` overhangs, Gaea map lenses, wireframe grid, contours, or falloff lens 1 automatically fall back to `PURE_SDF_LANDSCAPE_FS`).
  - `SimActive` now triggers on `hasGpuSourceFromRegion || stepCount > 0` (not only after `stepCount > 0`).
- **B. Particle density, scale & rectangular bounds:**
  - Replaced hardcoded `256` particle texture stride in `PARTICLE_STEP_FRAG`, `PARTICLE_SCATTER_VERT`, and `PARTICLE_RENDER_VERT` with `textureSize(..., 0).x`.
  - Raised particle texture cap to `512 × 256` (`MAX_GPU_PARTICLES = 131,072`; `512 × 128` on software GL) and added area-normalized `getEffectiveParticleCount()` (`autoScaleParticleDensity` toggle in Simulation inspector).
  - `uploadFromRegionRuntime` and `readbackToRegionRuntime` now read `Rt.coverage` (with `Rt.mask` fallback), keep non-zero heights above `0.001` (setting `hasRegionMask`), store `regionSpanX`/`regionSpanZ`, set `worldSpan = sqrt(spanX * spanZ)`, and scale `cloudHeight` proportionally.
- **C. Startup defaults, seasonal climate sync & sticky layers:**
  - `TerrainWorldEditor.js` now initializes `this.gpuSim` from `DEFAULT_EROSION_PARAMS` (`particleCount: 26624`, `materialTheme: 1`) and `climateDefaultsForLandscape('icelandic-highlands')` (exposing `CLIMATE_REGIMES_5079` and `All-Process` vs seasonal mode).
  - `SyncGpuEngineFromRegionStack` (`Engine/TerrainLayerStack.js`) syncs both legacy keys (`climateEnabled`, `climateRegimeId`, aliasing `'temperate-maritime'` → `'temperate-oceanic'`) and `5079` `SeasonalClimate` keys (`seasonalClimateMode`, `climateRegime`), populates `telemetry.seasonName` + `climateSeason`, resets the 5 `sim*Playing` flags when any `sim-*` layer is authored, and resets absent-layer numeric params when `AnyAuthoredSimLayer || Options.resetAbsentParams || _hadLayerOverride[t]` (avoiding preset stomping when no layer was ever authored).
- **D. Restored `5079` engine methods & interactive brush:**
  - Restored `proceduralModifiers` GPU loop and `'layered-plateau'` fallback in `resetSimulation()`, plus `stepThermalTalusOnly()`, `seedInitialSnow()`, `_fabricCode()`, `_getLayerVisUniforms()`, and `extractMeshForExport()`.
  - Restored interactive `uBrush` modes (`cloudburst`, `raise`, `carve`) in `GpuErosionEngine5079.stepSimulation()` and wired pointer/wheel forwarding (`sim-cloudburst`, `sim-raise`, `sim-carve`) in `TerrainOceanViewport.js`.
- **E. Integration bugs & pure-GPU architecture:**
  1. `TerrainWorldEditor.js` passes `{ gridSize, deferSimBuffers, isSoftwareGl }` (and `GpuErosionEngine5079` also accepts legacy `gridRes` / `terrainResolution` aliases and maintains `this.gridRes` & `telemetry.gridRes`).
  2. `PURE_SDF_LANDSCAPE_FS` `computeRockAlbedo` subtracts `regCenterXZ = 0.5 * (uBoxMin.xz + uBoxMax.xz)` before sampling strata/hardness, uses `P.chemicalWeathering ?? P.chemWeather ?? 0.45`, and replaces `unusedMode` with live `uFabricMode` (`1–4`) + `uLayerVis.y`.
  3. Detached legacy CPU `ErosionPhysicsEngine.js` and `this.sim.group` (plus its legacy CPU RAF tick) from `TerrainWorldEditor.js` (preserving `this.sim.{mapLensId, rampId, stampId, stampStrength}` for Gaea map lenses/ramps/stamps). Transport controls, `_simStepDays`, RAF-chunked cancelable `_simBakeYears`, `_simReset`, and HUD all drive `GpuErosionEngine5079` directly, with `#sim-scope-select` for solo vs synchronized multi-region stepping (`syncClockFrom`). (`Engine/ErosionPhysicsEngine.js` remains on disk only for `TerrainWorldValidation.mjs` backwards compatibility.)

### Performance & Memory Upgrades
- **Per-`gl` `WeakMap` `SHARED_GL_CACHE`** in `GpuErosionEngine5079.js`: compiles all 24 shader programs once per WebGL2 context, shares VAOs / LOD plinth meshes / grass tuft & rock atlas buffers, and caches uniform locations via `_u()` (77 lookups cached; 35 cached in `TerrainOceanViewport.js` via `GetCachedULoc`).
- **Async PBO + `fenceSync` telemetry** (every 32 steps on hardware GL, sync/64 on software GL): zero blocking `gl.readPixels` during upload or live stepping; zero-alloc `render*` transforms (`_tmpMat4`) and `_strataFastSig` dirty check.
- **Lazy simulation scratch buffers & VRAM control:** `RGBA16F` aux maps, `deferSimBuffers: true` on `previewOnly` regions, `releaseScratchBuffers()` on dormant regions when `>4` exist, and per-region `dispose()` that leaves shared programs/VAOs intact (automatically called when a region is removed from `world.regions`).
- **Viewport culling & range:** 6-plane Gribb-Hartmann AABB frustum culling (including `_renderWindDebug3D` scoped to `CulledVisible`), `Far = 90000`, wheel range `40..45000`.

### Remaining Unported Original Modules (Intentionally Superseded)
- `src/erosion/{terrain-stack-pipeline,pipeline-shaders,terrain-stack-presets,sdf-cave-mesher}.js` and `src/geology/*` remain in `tools/terrain-studio-original/` only; v2 replaces them with `Engine/TerrainLayerStack.js`, `BuildVolumetric3DSdfVolume` (true-3D overhangs/caves), `Engine/TerrainLandformPrimitives.js`, and `Engine/RockCliff/*` (`RockFormation 2.0` / `Rock Studio 3`).


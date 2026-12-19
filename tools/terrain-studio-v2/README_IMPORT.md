# Terrain Studio v2 — Port (SDF Terrain Studio · RockFormation 2.0 · Rock Studio 3.0 · Landscape Editor)

- **Role:** **Newer port** of the `5079e133` erosion solver inside a broader authoring suite (2D sparse-tile world mask, multi-region SDF Landscape Editor, `RockFormation 2.0`, `Rock Studio 3.0` canyon/tunnel tools).
- **Upstream source:** `egoistinbox-hue/Frontier` branch `arena/3251b1d1-frontier` commit `5d20e14d` (`Experimental/TerrainWorldEditor/`, built on `40ba7d78`).
  - *Note on `SultanAladin/Frontier@arena/c99de660-frontier`:* That branch's `Experimental/` folder (`Frontier`, `GameLauncher`, `LowPolyCar`, `Project browser`, `ScrapBasin`, `SlateReference`, `TacticalMecha`, `TextureStudio`, `TyrePlumePrototype`) omitted `Experimental/TerrainWorldEditor` when importing `40ba7d7` (commit `1b5b952c`). The exact `TerrainWorldEditor` containing `RockFormation2Viewport.js`, `TerrainLayerStack.js`, and the `*5079.js` port lives on `egoistinbox-hue/Frontier` (`40ba7d78` / `arena/3251b1d1-frontier`, which adds Rock Studio 3.0 on top).
- **Modifications on import:**
  - Excluded the 3 pre-rendered proof PNGs (`Proofs/*.png`, ~2.4 MB) to keep the repo lean.
  - Copied the single external JS dependency `three.module.min.js` from `Experimental/UtahCliffs/vendor/` into `./vendor/three.module.min.js` and updated the importmap entry in `index.html`.
  - Replaced the broken `../SdfSculptEditor/index.html` nav link with a link back to `/` (Frontier Viewer).
  - Added provenance header comments in `index.html` and `Engine/Simulation/GpuErosionEngine5079.js`. All simulation shaders, engines, and defaults remain untouched from upstream.
- **Running standalone (zero-build ESM):**
  Served directly at `/tools/terrain-studio-v2/` on the Vite dev server (or `python3 -m http.server 5174 --bind 0.0.0.0` from repo root / `tools/terrain-studio-v2/`).
- **Original reference & fidelity audit:** See [`../terrain-studio-original/`](../terrain-studio-original/) and [`../TERRAIN_STUDIO_PORT_AUDIT.md`](../TERRAIN_STUDIO_PORT_AUDIT.md).

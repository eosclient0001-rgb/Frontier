# `tools/terrain-studio-v2/` — Terrain Studio v2 (Pure-GPU Terrain Solver)

🧩 Standalone browser terrain studio: GPU erosion/landform solver, layered texturing with stamps,
ocean viewport, and Project Zero-styled editor UI. Served by the main viewer at
`/tools/terrain-studio-v2/` or directly via any static HTTP server (`index.html`).

See [`../TERRAIN_STUDIO_PORT_AUDIT.md`](../TERRAIN_STUDIO_PORT_AUDIT.md) for the port audit and
[`../terrain-studio-original/`](../terrain-studio-original/) for the original reference
(`5079e133` solver lineage). [`README_IMPORT.md`](README_IMPORT.md) documents the import/preset format.

## Layout

| Path | Responsibility |
| :--- | :--- |
| `index.html` | Terrain Studio v2 entry (Project Zero Editor UI) |
| `desert-canyons.html` | Standalone desert-canyon / dune-oasis preset demo (washed gorge widening, mega-dune erg, 0–6 oases) |
| `TerrainWorldEditor.js` · `TerrainWorldEditor.css` | Editor shell, panels, viewport wiring |
| `StudioControls.js` | Control surface (sliders, presets, toggles) |
| `Engine/ErosionPhysicsEngine.js` · `ErosionPresets.js` | GPU erosion solver & preset bank |
| `Engine/TerrainLandformPrimitives.js` | Landform primitive generators (gorge, dune, mesa, …) |
| `Engine/TerrainLayerStack.js` · `GaeaTexturingAndStamps.js` | Layered terrain texturing & stamp compositor |
| `Engine/TerrainOceanViewport.js` | Water films, stepped shoreline rendering |
| `Engine/WorldMap2DCanvas.js` · `WorldMask2D.js` | 2D world map & mask editing |
| `Styles/ProjectZeroTheme.css` · `Styles/SdfSculptEditor.css` | Project Zero theme, SDF sculpt editor styles |
| `RenderLandformProofs.mjs` · `RenderRock2WeatheringProofs.mjs` · `TerrainWorldValidation.mjs` | Headless proof-render & validation scripts |

## Run

```bash
# via the main viewer dev server:
npm run dev            # then open http://0.0.0.0:5173/tools/terrain-studio-v2/
# or standalone:
python3 -m http.server 8000   # then open /index.html
```

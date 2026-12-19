# Terrain Studio — Original (`5079e133`)

- **Role:** **Original version** — kept intact as the visual and simulation reference (better renderer/visuals and complete original erosion + stack pipeline).
- **Upstream source:** `eosclient0001-rgb/Frontier` commit `5079e133744eef7bb3a8bd22cab148d1fc4e3325` (`Experimental/TerrainStudio/`, 74 files, committed `2026-11-25`).
- **Modifications on import:** None to algorithms, shaders, or tests — only an identification header comment & updated `<title>` in `index.html`, an origin header comment in `src/erosion/gpu-erosion-engine.js`, and this `README_IMPORT.md`.
- **Running standalone (Vite app):**
  ```bash
  cd tools/terrain-studio-original
  npm install
  npm run dev -- --port 5175
  ```
- **Comparison with the newer port:** See [`../TERRAIN_STUDIO_PORT_AUDIT.md`](../TERRAIN_STUDIO_PORT_AUDIT.md).

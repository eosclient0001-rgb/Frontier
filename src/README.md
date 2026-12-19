# `src/` — Frontier Web Viewer (Three.js + React + TypeScript)

🧩 Browser 3D viewer for the procedural shipwreck, crashed-aircraft, building and CAD asset scenes.
Entry point for the whole web side: [`../README_WEB_VIEWER.md`](../README_WEB_VIEWER.md).

## Run

```bash
npm install
npm run dev        # live viewer on http://0.0.0.0:5173
npm run typecheck  # strict TypeScript check
npm run build      # production bundle -> dist/
```

## Module Map

| Path | Responsibility |
| :--- | :--- |
| `main.tsx` · `App.tsx` · `index.css` | React shell, studio chrome, theming |
| `components/Viewport.tsx` | Three.js canvas, camera presets, render loop |
| `components/Hud.tsx` | On-screen HUD (toggle with `H`), preset/status readouts |
| `scene/buildAssetScene.ts` | Top-level scene assembly & environment selection |
| `scene/buildDesertScene.ts` · `buildOceanScene.ts` · `buildPlaneScenes.ts` · `buildTrainScenes.ts` | Per-environment scene builders (13 desert / 13 ocean vessels, biome aircraft, train scenes) |
| `scene/oldFleet.ts` · `oldShip.ts` · `moreOldFleet.ts` | Historic fleets (galleon, caravel, brigantine, longship, junk, trireme) |
| `scene/modernFleet.ts` · `modernShip.ts` · `moreModernFleet.ts` | Modern fleets (freighter, tanker, corvette, submarine, icebreaker, liner) |
| `scene/aircraftCommon.ts` · `aircraftC17.ts` · `aircraftCommercial.ts` · `aircraftMilitary.ts` · `aircraftWW2.ts` | Crashed-aircraft classes (SolidArc CAD + SDF-damaged fuselage hybrid) |
| `scene/solidArcLoader.ts` | Loads `public/cad/*.glb` SolidArc assemblies with live biome palette remap |
| `scene/damage.ts` | Seed-driven deterministic SDF hull/fuselage damage (`--damage-seed`, `--severity`) |
| `scene/rigging.ts` | Catenary rope sag, knots, ratlines/belaying-pin tying |
| `scene/raceTrack.ts` | Raceable wreck loops, tunnel portals, breakable deck gaps (`exports/race_paths.json`) |
| `scene/materials.ts` | 100% flat solid-color PBR material table (zero bitmap textures) |
| `scene/atmosphere.ts` · `envProps.ts` · `marineLife.ts` · `props.ts` · `modernDetails.ts` | Sky/IBL, environment dressing, marine life, small props |
| `scene/buildingExhibits.ts` · `commsExhibits.ts` · `liveBuildingGen.ts` · `liveRoadGen.ts` | Building & comms exhibits, live procedural buildings/roads |
| `scene/tankHeavy.ts` · `tankLight.ts` | Vehicle exhibits |
| `scene/exporter.ts` · `geom.ts` · `rng.ts` | Deterministic `.glb` export (`scripts/export-glb.ts`), geometry helpers, seeded RNG |

Related: [`../scripts/`](../scripts/) (Node CLI export), [`../public/`](../public/) (static assets),
[`../exports/ASSET_GUIDE.md`](../exports/ASSET_GUIDE.md) (exported pack manifest),
[`../cad/README.md`](../cad/README.md) (SolidArc CAD authoring).

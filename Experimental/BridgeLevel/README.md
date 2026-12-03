# 🌉 `BridgeLevel/` — Level 1 · Giant Bridge (100% procedural)

> **TL;DR**: The first racing level: a giant long-span suspension bridge over a bay at golden hour, generated
> entirely in code — no textures, no models, no external assets. **WebGPU** is the primary renderer; a feature-matched
> **WebGL2 fallback** keeps it visible everywhere. Live gap-aware traffic already runs the deck.

## Run

```bash
python3 Experimental/BridgeLevel/ServeBridgeLevel.py 8120
# → http://localhost:8120/   (redirects to /Experimental/BridgeLevel/)
```

Drag to orbit · wheel to zoom · shift-drag to pan. Camera presets along the bottom: Overview, Deck Run,
Tower Top, Anchorage, Underside. Hands-off for 5 s and the camera starts a slow showcase drift.
The top-right pill shows the active backend (**WebGPU** or **WebGL2 fallback**).

## What's generated (all from `BridgeScene.js`, ~3,000 instances, 2 geometries)

| System | Detail |
| :--- | :--- |
| **Main cables** | True parabola over the 600 m main span (sag 67 m ≈ span/8.9), side-span backstays with shallow sag, 5-strand cable splay fans into each anchorage. |
| **Suspenders** | Paired verticals every 12 m bay, with cable bands rotated to the local cable slope. |
| **Towers** | Two portal frames on elliptical caissons rising from the water; four tapering storeys per leg, legs drift inward with height, three portal struts + saddle cap + aviation beacon. |
| **Deck** | Bay-segmented asphalt slab, six lanes (3+3) with solid edge lines and dashed separators, median and edge barriers, double handrails on posts every 6 m. |
| **Stiffening truss** | Full-length top/bottom chords, station verticals, alternating Warren diagonals under both edges. |
| **Furniture** | Lamp posts every 36 m with glowing heads, four overhead sign gantries, navigation beacon on each tower top. |
| **Anchorages & approaches** | Stepped concrete anchor blocks with a roadway portal, twin-column viaduct piers every 45 m, green/rock headlands the road disappears into. |
| **Traffic** | 34 vehicles (cars + trucks) in six lanes with per-lane cruise speeds, per-car jitter and gap-aware yielding; emissive headlight/tail strips. |
| **Environment** | Analytic-wave water (vertex swell + per-pixel ripple, fresnel, sun glint), procedural sky gradient with sun disc and horizon haze, exp² fog. |

## Rendering

- `WebGpuRenderer.js` — WebGPU: 4× MSAA, 2048² PCF shadow map that follows the camera focus, instanced draws
  (one draw call per primitive shape per pass), depth-only shadow pipeline.
- `WebGlRenderer.js` — WebGL2 mirror of the same pipeline (same 288-byte uniform block, same WGSL→GLSL logic),
  selected automatically when WebGPU is unavailable.
- `BridgeMath.js` — shared column-major mat4/vec3 kit; `BridgeScene.js` emits renderer-agnostic
  `{Model, Normal, Color, Emissive}` instance records for two unit geometries (box, cylinder).

## Level roadmap (next steps)

1. **Seismic shock mechanic** — the bridge sways, the deck buckles, loose cars slide left/right and racers weave through.
2. **Branch A**: the span snaps mid-race → the race dives onto an underground route. **Branch B**: the span holds but
   kamikaze planes attack it.
3. **Abandoned variant** — same generator with foliage overgrowth, cracked/weak deck sections that fall away.

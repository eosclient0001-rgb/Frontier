# Studio Photography Lobbies, Diagnostic UI Suppression & 3D Transform Gizmo Report

**TL;DR:** Added 3 automotive photography studio lobbies (`Studio 1: Editorial BTS Cyclorama`, `Studio 2: Symmetrical Bounce HMI`, `Studio 3: Warehouse HVAC Corner Cove`) to `Experimental/SurfelGiStudio/`, suppressed all Surfel GI diagnostic mode panels in the studio UI, and shipped a real-time 3D viewport `TransformGizmoController` (`Universal` / `Move` / `Rotate` / `Scale`, 3D ray-picking, Scene Outliner, and live coupled luminaire + BVH4 TLAS4 + worker surfel synchronization).

---

## 1. Studio Lobbies Summary

| Slot | Studio Title | Architectural Shell & Overhead Rig | Movable Props & Vehicles | Coupled Luminaires | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `0` | **Studio 1: Editorial BTS Cyclorama** | Micro-cement plaster cove, inset `12.6 × 8.2 m` white pad on burnished dark concrete, `9.8 × 4.6 m` razor-thin silk | `7` rigs/props + `1` Chalk Alpine White coupe (`+17.5°` yaw) | `6` (`5650K` silk key, cove wash, LED rim, Fresnel spot, octabox, laptop screen) | 🟢 Verified |
| `1` | **Studio 2: Symmetrical Bounce HMI** | Pure white 3-wall infinity cove meeting expansion-joint concrete forecourt + front cable snake, `11.2 × 5.4 m` space silk | `5` rigs + `1` Obsidian Metallic Black coupe (`-32.0°` yaw) | `6` (space silk, horizon wash, twin `38°` white poly bounce boards, twin blue HMIs) | 🟢 Verified |
| `2` | **Studio 3: Warehouse HVAC Corner Cove** | Freestanding `0.22 m`-thick sculptural L-corner white infinity cove, dark concrete floor, steel trusses + galvanized spiral/rect HVAC ducts | `4` rigs/props + `1` British Racing Green coupe (`-146.0°` yaw) | `4` (`7.5 × 4.25 × 0.52 m` chamfered softbox key, corner cove wash, wing HMI, rafter fill) | 🟢 Verified |
| `3–5` | **Classic Sets (`Cyclorama`, `Forest`, `Garage`)** | Retained via top-bar `Classic Sets…` selector | `3–4` vehicles per set | `44–63` luminaires | ✔️ Retained |

---

## 2. Real-Time 3D Transform Gizmo & Multi-BLAS Architecture

- 💡 **Multi-BLAS + Tail-Only TLAS4 Streaming (`WideBoundingVolumeHierarchy.js`, `WebGpuSurfelGiEngine.js`):** Static room geometry (`Instance 0`), movable studio rigs (`Instances 1..P`), and shared `ControlVehicle` instances (`Instances 1+P..`) sit in a unified BVH4 buffer; gizmo drags rebuild and upload only the `~600–800 B` `TLAS4 + InstanceRecords` tail while leaving all BLAS4 nodes invariant.
- 💡 **Coupled Luminaire & Worker Surfel Tracking (`AutoSpaceLobbyBuilder.js`, `ToroidalSurfelClipmap.js`):** Dragging, rotating, scaling, or hiding an overhead silk lightbox, angled bounce board, blue HMI stand, LED barn-door rig, or vehicle updates its world-space area/IES/tube luminaires and off-thread `SurfelLodForest` instances in real time.
- 📝 **UI Suppression & Controls (`index.html`, `SurfelStudioController.js`, `TransformGizmoController.js`):**
  - Surfel GI diagnostic mode buttons (`Keys 1–9`), split-wipe debug controls, clipmap histograms, and surfel density debug panels are hidden; renderer stays locked to full studio presentation (`renderMode = 0`).
  - Viewport gizmo supports **Click-to-Pick** (`raycastBlasLocal`), **Universal (`1`)**, **Move (`2`)**, **Rotate (`3`)**, **Scale (`4`)**, **World/Local (`L`)**, **Snap (`X` / `Shift`)**, **Focus (`F`)**, **Reset (`R`)**, **Toggle Gizmo (`G`)**, and Outliner visibility toggles.

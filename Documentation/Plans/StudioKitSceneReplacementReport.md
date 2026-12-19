# 🏗️ StudioKit CAD Prop Import · Scene Prop Replacement Report

## 📝 Executive Summary

Imported the SolidArc **StudioKit** equipment library (`Automation/StudioKit/`, `Tools/StudioKitViewer/`, `Content/Geometry/StudioKit/*.glb`, `Content/SolidArc/StudioKit/*.solidarc`) from `origin/arena/51f3c38f-frontier` (`8983dc4`) onto `arena/e55bb220-frontier` and replaced every procedural prop across all six WebGPU studio scenes in `Experimental/SurfelGiStudio/` with engineered glTF 2.0 `.glb` CAD models.

---

## 🧱 Imported StudioKit Workspace Inventory

| Directory | Contents | Count |
| :--- | :--- | :---: |
| `Automation/StudioKit/` | SolidArc parametric builders (`Lighting.py`, `Grip.py`, `Camera.py`, `CineCameras.py`, `SetFans.py`, `Fixtures.py`, `Garage.py`, `Materials.py`, `BuildStudioKit.py`) | `37` files |
| `Content/Geometry/StudioKit/` | Binary glTF 2.0 `.glb` studio, lighting, camera, grip, fan, fixture, garage, cone, industrial props | `72` `.glb` |
| `Content/SolidArc/StudioKit/` | Matching `.solidarc` parametric specifications | `72` `.solidarc` |
| `Tools/StudioKitViewer/` | Interactive WebGL2 StudioKit viewer | `12` files |

---

## ⚙️ Runtime Architecture Upgrades

1. **Zero-Dependency glTF 2.0 Binary Reader (`Source/Geometry/StudioKitPropLoader.js`)**
   - Decodes `POSITION`, `NORMAL`, `uint16`/`uint32` index buffers, full glTF node TRS hierarchies (`translation`, quaternion `rotation`, `scale`, `matrix`), and composite multi-part assemblies (`CameraTripod.glb` + `ProductionCinemaCamera.glb`, `BallHeadTravelTripod.glb` + `MediumFormatStudioCamera.glb`, `CameraSliderTrack.glb` + `CompactCinemaCamera.glb`, `CStandGripArm.glb` + `SolidFlag.glb` + `SandBag.glb`, `AppleBox.glb` + `CableCoil.glb` + `SandBag.glb`, and `LightingTruss.glb` overhead spans).
2. **101-Material SolidArc PBR Finish Calibration (`Source/Levels/StudioMaterialPalette.js`)**
   - Added 12 dedicated StudioKit material slots (`34..45`, `BaseCount: 46` within `MaxSlots = 64`): `KitAnodizedBlack`, `KitSatinAluminium`, `KitBrushedSteel`, `KitTurnedBrass`, `KitAnodizedBlue`, `KitFresnelOptic`, `KitLampEmissive`, `KitDiffusionSilk`, `KitSilverBounce`, `KitPowderWhite`, `KitTrafficOrange`, and `KitMattPolymer`, mapping all `101` `StudioFinishes` keys.
3. **Shared `rigKey` BLAS4 & Surfel LOD Forest Deduplication (`WebGpuSurfelGiEngine.js`, `SurfelResidencyCore.js`, `WorldSurfelCompiler.js`)**
   - Identical StudioKit rigs within a lobby or across lobby switches share one cached `BLAS4`, one raster vertex slice, and one worker `SurfelLodForest`, while each instance maintains independent world transforms, coupled IES/Area luminaires, and 3D Transform Gizmo picking.
4. **Repository-Root `.glb` HTTP Routing (`Experimental/SurfelGiStudio/Serve.py`)**
   - Added `model/gltf-binary` MIME registration and safe realpath-bounded `/Content/Geometry/StudioKit/*.glb` routing in `StudioNoCacheHandler`.

---

## 📊 Scene-by-Scene StudioKit Prop Replacement Summary

| Index | Scene | StudioKit `.glb` Cameras & Props Active | Camera Presets | Camera Rigs | Total Props | Active Luminaires |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: |
| `0` | **Studio 1: Editorial BTS Cyclorama** | `TripodProductionCamera`, `TripodMediumFormatCamera`, `SliderCompactCinemaCamera`, `8.8×4.2m` Overhead Silk, Hairpin Tethering Table & Laptop, `LedPanelLight`, `FresnelSpotLight`, `ParabolicSoftbox`, `CStandCutterFlag`, `GripAppleBoxPack` | `6` | `3` | `10` | `6` |
| `1` | **Studio 2: Symmetrical Bounce HMI** | `TripodMediumFormatCamera`, `TripodProductionCamera`, `SliderCompactCinemaCamera`, `VideoVillageCart`, `GripAppleBoxPack`, `10.2×4.9m` Space Silk, `2×` `33°` White Bounce Boards + Outward Floor Floods, `2×` Back-Cove-Aimed Blue Arri HMIs | `6` | `3` | `10` | `9` |
| `2` | **Studio 3: Warehouse HVAC Corner Cove** | `TripodMediumFormatCamera`, `TripodProductionCamera`, `SliderCompactCinemaCamera`, `7.6×4.0m` Black Overhead Softbox, `FresnelSpotLight`, `ParabolicSoftbox`, `StripSoftbox`, `CStandCutterFlag`, `GripAppleBoxPack` (zero fans, tables, or garage gear) | `6` | `3` | `9` | `6` |
| `3` | **Classic 1: Cyclorama Studio** | `TripodProductionCamera`, `TripodMediumFormatCamera`, `SliderCompactCinemaCamera`, `FresnelSpotLight`, `ParabolicSoftbox`, `LedPanelLight`, `StripSoftbox`, `VideoVillageCart`, `CStandCutterFlag`, `RoundReflector`, `GripAppleBoxPack`, `LightingTruss` | `6` | `3` | `12` | `26` |
| `4` | **Classic 2: Forest Soundstage** | `TripodProductionCamera`, `TripodMediumFormatCamera`, `SliderCompactCinemaCamera`, `LargeDrumSetFan`, `PedestalSetFan`, `CobMonolightFresnel`, `ParabolicSoftbox`, `LedPanelLight`, `EllipsoidalProfileSpot`, `VideoVillageCart`, `CStandCutterFlag`, `GripAppleBoxPack`, `LightingTruss` | `6` | `3` | `13` | `32` |
| `5` | **Classic 3: Racing Pit Garage** | `TripodProductionCamera`, `TripodMirrorlessCamera`, `SliderCompactCinemaCamera`, `TwinHeadWorkLight`, `TwoPostVehicleLift`, `Workbench`, `2× RollingToolCabinet`, `TyreCarouselRack`, `HydraulicFloorJack`, `GasCylinderTrolley`, `VideoVillageCart`, `FloorTurboFan`, `RacingPylon`, `WarningCone` | `6` | `3` | `15` | `40` |

---

## 🧪 Verification Results

- ✅ **Live HTTP `.glb` Delivery (`0.0.0.0:8085`)**: Verified `HTTP 200 OK` (`model/gltf-binary`) across every referenced `/Content/Geometry/StudioKit/*.glb` endpoint.
- ✅ **6-Lobby BVH4 + Raycast Picking**: Verified `buildMeshBlas4`, `assembleMultiBlasSceneBvh`, `buildMultiBlasTlasTail`, and local-space `raycastBlasLocal` hits across all `51` placed StudioKit prop instances (`0` misses).
- ✅ **Dynamic Surfel Residency & Coupled Luminaires**: Verified `SurfelResidencyCore.init()` (`32,819` active surfels, `121,305` forest nodes in Studio 1) and incremental `SurfelResidencyCore.update()` (`143` moved prop surfels + `2` toroidal clipmap grid uploads on gizmo translation/rotation).

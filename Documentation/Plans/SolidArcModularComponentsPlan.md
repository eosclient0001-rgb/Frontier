# SolidArc Modular Components, Procedural Prop Library & Colour Channels Plan

**Date**: 2026-12-04  
**Branch**: `arena/65bd1caf-frontier` (imported from `eosclient0003-ctrl/Frontier` @ `arena/29fff9cb-frontier` `f7473fd`)  
**Workspace**: `FrontierSketcher` (`Engine/Workspaces/ParametricSketcher/`) — SolidArc

---

## 🧩 TL;DR

SolidArc previously stored 12 commercial production B-rep builders only inside C++ validation code (`SolidArcProductionEquipment.cpp`), unreachable from the workspace UI and fixed to hardcoded constants, while the remaining studio, garage, and architectural props lived outside SolidArc as raw triangle concatenations (`Projects/AutoSpace/Source/Geometry/WorkspaceProceduralSurface.cpp`). This plan brings every prop into SolidArc as an **exact parametric B-rep modular component**, adds **schema-driven controls with conditional boolean/choice visibility**, adds **per-part RGB + metallic/roughness/emissive colour channels** rendered on GPU in `.slang`, and persists everything natively inside **`.solidarc`** (both reusable component presets and live-editable documents).

---

## 🔍 1. Current-State Audit

| Prop Group | Previous Location | Previous Representation | Reachable in SolidArc UI? |
| :--- | :--- | :--- | :---: |
| 12 Commercial Production Equipment | `Document/SolidArcProductionEquipment.cpp` | Exact B-rep `FeatureNetwork`, hardcoded constants | 🔴 No (validation binary only) |
| Garage & Workshop Props (`tool-chest`, `tool-cart`, `workbench`, `air-compressor`, `tire-rack`, `diag-cabinet`, `CarLift`, `WindFan`, `Workstation`, `FlightCases`, `CeilingTruss`) | `Projects/AutoSpace/.../WorkspaceProceduralSurface.cpp` | CPU triangle soup (`AddBox` / `AddTube`) | 🔴 No |
| Architectural Props (`Stair` inside `GarageShell`, `WorldBSunsetDeck` pillars/arch/deck, `TrafficCone`, barriers) | `WorkspaceProceduralSurface.cpp`, `Lobby4TrainingGroundLevel.cpp`, `Content/Geometry/Primitives/` | Triangle soup / static `.GeometrySpace` | 🔴 No |
| Colour Channels | `SketcherMatcap.h` / `SketcherSurface.slang` | Matcap name string only; no RGB / metallic / roughness channel | 🔴 No |
| Modular Component Save | `SolidArcContainerCodec.cpp` | `FeatureNetwork` + compiled pillars; no component schema or control readings | 🔴 Partial (static tree only) |

---

## 💡 2. Architecture Decisions

**Legend**: Fidelity / Reusability: 🔴 = highest/best, 🚩 = medium, ✔️ = low; Implementation Risk: ✔️ = lowest/best.

| # | Option | Exact B-Rep Fidelity | Live Conditional Controls | Reusable `.solidarc` Presets | Implementation Risk | Verdict |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| 🥇 | **A — Native `[ModularComponent]` schema inside `.solidarc` + deterministic B-rep re-authoring via shared `SolidArcCadAccumulator`** | 🔴 | 🔴 | 🔴 | ✔️ | **Selected** |
| 🥈 | B — Embed `ProceduralGeometryRegistry` triangle meshes as reference surfaces | ✔️ (polygon soup) | 🚩 | 🚩 | 🚩 | Rejected: violates SolidArc B-rep mandate |
| 🥉 | C — Static `.blend` / `.GeometrySpace` imports per prop variant | ✔️ | ✔️ (none) | ✔️ | ✔️ | Rejected: not procedural, combinatorial explosion |

### Why Option A Wins
1. Every control edit re-authors a genuine constrained `FeatureNetwork` (sketches, extrusions, revolutions, lofts, G1 pipe sweeps, General Fuse Booleans, rolling-ball fillets), so the result stays editable face-by-face in SolidArc and exports cleanly to STEP / STL / `.solidarc`.
2. Reusing the proven `EquipmentCadAccumulator` (extracted to `SolidArcCadAccumulator.h`) preserves all B-rep kernel mitigations from `SolidArcCommercialEquipmentReport.md` (G1 elbow rounding, analytical carrier intersections, non-coplanar cut margins).
3. `.solidarc` stays one unified container: Tier 1 TOML gains `[ModularComponent]` + `[Appearance.ColourChannels]`, while Tier 2 keeps `EmbeddedGeometrySpace`, `EmbeddedParametricCurves`, and optional `BSDF`/`VSDF`.

---

## 🧩 3. Schema: Conditional Controls & Colour Channels

### 3.1 Control Categories & Conditional Visibility

| Category | UI Control | Example (`Architectural.Stair`) |
| :--- | :--- | :--- |
| `Scalar` | Unit-tagged drag slider (`m`, `mm`, `deg`) | `StepGoing` (`0.28 m`), `StairWidth` (`1.20 m`), `TreadThickness` (`0.045 m`) |
| `Count` | Integer slider | `StepCount` (`1 … 40`), `PostSpacingSteps` (`1 … 6`) |
| `Toggle` | SolidArc switch | `RailingEnabled`, `RisersClosed`, `MidRailEnabled`, `BalustersEnabled` |
| `Choice` | Segmented selector / dropdown | `HeightMode` (`Riser Height` / `Total Rise`), `StringerStyle` (`Sawtooth` / `Closed Channel` / `Mono Spine` / `Floating`), `RailingSides` (`Left` / `Right` / `Both`) |

**Chained visibility rule**: each `ModularControlDescriptor` declares `Visibility` + `GatingKey`/`GatingReading` (and an optional second toggle `SecondaryGatingKey`/`SecondaryGatingReading`). Visibility is evaluated recursively against current readings:
- `RailingEnabled = off` hides the entire Railing group (`RailingSides`, `RailingHeight`, `PostSpacingSteps`, `PostThickness`, `HandrailRadius`, `MidRailEnabled`, `BalustersEnabled`).
- `MidRailEnabled = on` (inside Railing) reveals `MidRailHeight` + `MidRailRadius`.
- `HeightMode = Total Rise` swaps `RiserHeight` → `TotalRise` (`Riser = TotalRise / StepCount`).
- `StringerStyle = Floating` hides `StringerThickness` / `StringerDepth`; `Mono Spine` centres one spine beam.

### 3.2 Colour Channels (`[Appearance.ColourChannels]`)

| Field | Meaning | GPU Transport |
| :--- | :--- | :--- |
| `Name` / `Caption` | Stable channel key (`Treads`, `Stringers`, `Railing`, `Hardware`, `Diffuser`) | Index `1 … 255` in face word bits `17 … 24` (`0` = neutral) |
| `LinearRgb` | Linear-sRGB albedo / MatCap tint (stored linear in TOML; packed via `ConvertLinearToSrgb` for UNORM display targets) | `StructuredBuffer<float4>` binding 3 (`RgbMetallic.rgb` display-sRGB) |
| `Metallic` · `Roughness` | Studio dielectric ↔ conductor response | `RoughnessEmissive` `.x` / `.y` (slot 0 reserved neutral) |
| `Emissive` | Self-lit diffuser / tally multiplier | `RoughnessEmissive` `.y` |

Body assignments persist in `Appearance.BodyColourChannels` (with optional per-face `FaceColourChannels`) and survive regeneration because body keys (`Extrude#N`) and persistent face names are re-resolved by channel name.

### 3.3 `.solidarc` Persistence Modes

| Mode | Action in SolidArc | Result |
| :--- | :--- | :--- |
| **Component Preset** | `Modular` tab → **Save Modular Preset** → **Save .solidarc** | Writes `Content/SolidArc/ModularComponents/User/<Title>.solidarc` via `SolidArcContainerEncoder` with `[ModularComponent]`, `[Appearance.ColourChannels]`, `FeatureNetwork`, `GeometrySpace`, `Curves` (no SDF/voxel bakes); immediately listed under **Component Library → Presets** and in Project Browser → **Modular Components** |
| **Live Document** | `Ctrl+S` / `Ctrl+Shift+S` | Any document with an active modular binding keeps `[ModularComponent]`; reopening restores sliders, toggles, and colour channels |
| **Capture Custom Component** | `Modular` tab → **Capture Variables** (+ **Save .solidarc**) | Wraps user `FeatureNetwork` variables (`History → Variables`) as `GeneratorId = "Custom.TreeVariables"` controls + document colour channels as a reusable `.solidarc` component |

---

## 🏷️ 4. Prop Library Coverage (47 Built-In Parametric B-Rep Templates)

| Category | Templates | Key Procedural Controls |
| :--- | :--- | :--- |
| **Architecture** (7) | `Stair`, `Guardrail`, `Pillar`, `ArchPortal`, `RaisedDeck`, `TrafficBarrier`, `TrafficCone` | Step count/going/width/thickness/riser, railing sub-controls, flutes, arch span/rise, deck height/skirt, barrier variant, cone reflective bands |
| **Workshop & Garage** (8) | `ToolChest`, `Workbench`, `TireRack`, `FlightCase`, `WindFan`, `CeilingTruss`, `AirCompressor`, `CarLift` | Drawer rows/banks/casters, pegboard/vise/shelf, tiers & tyres per tier, latches/wheels, blades/cage/tilt, truss bays/diagonals, tank/motor, post spacing/arms |
| **Mega-Factory Cranes, Access & Plant** (10) | `Factory.BridgeCrane`, `Factory.JibCrane`, `Factory.GantryCrane`, `Factory.IndustrialStair`, `Factory.CrossoverPlatform`, `Factory.CagedLadder`, `Factory.BeltConveyor`, `Factory.StorageSilo`, `Factory.SwitchgearLineup`, `Factory.PalletRack` | CMAA span/runway/girder depth/bridge & trolley travel/hook drop/walkway/cab, jib HUB/span/mast OD/360° slew/tie-rod vs underbrace vs cantilever/festoon, gantry span/height/overhang/bogie gauge/bracing, ISO 14122 30–45° stair rise/width/1100 mm guardrails/toeboards/gated landing, crossover clearance/span/bracing, caged ladder rung pitch/hoop Ø & spacing/rest platform + gate, CEMA belt width/incline/0–45° trough/hood, silo Ø/shell H/45–70° hopper/legs/roof rail/caged ladder, IEC 61439 MCC bays/HMI/lit lamps/trunking, teardrop rack bays/levels/EUR loads (cartons/drums/crates) |
| **Traffic Cones & Delineators** (10) | `Cones.UkOnePiece750`, `Cones.UkTwoPieceStarlite`, `Cones.MutcdStandard28`, `Cones.HeavyDuty36`, `Cones.GrabberTHandle`, `Cones.CollapsibleLed28`, `Cones.SlottedHurdle50`, `Cones.SaucerDisc`, `Cones.DomeMarker`, `Cones.ParkingSport18` | Height/base/shell ODs & wall gauges, MUTCD collar heights/gaps & recessed vs raised collars, starlite sleeve, T-handle stem size & base flange, telescoping sections + LED ring, hurdle slot span, rim-bead rod groove, dome meridian segments, parking sport weight |
| **Production Equipment** (12) | `CinemaCamera`, `FluidHeadTripod`, `StraightDollyTrack`, `CurvedDollyTrack`, `TrackDollyCarriage`, `AssembledTrackCameraRig`, `BarnDoorFresnel`, `WheeledLightStand`, `OverheadSoftboxBank`, `OctabankStrobe`, `LedRimPanel`, `ParabolicUmbrella` | Lens/matte box/handle/monitor, spread/extension/spreader/pan bar, track length/gauge/tie count/feet, curve radius/arc angle, deck/push bar, barn door flare/yoke, stand height/casters/ballast, softbox width/depth/bays, panel size/louver cells, canopy diameter/facets |

---

## 🚧 5. Execution Sequence & Verification Gates

| Step | Files | Verification |
| :---: | :--- | :--- |
| 1 | `SolidArcCadAccumulator.h`, `SketcherMatcap.{h,cpp}`, `SketcherScene.{h,cpp}`, `SketcherRasterization.{h,cpp}`, `SketcherSurface.slang`, `SketcherProjection.slang` | SPIR-V compiles; existing `SolidArcProductionEquipmentValidation` stays 12/12 |
| 2 | `SolidArcModularComponent.{h,cpp}`, `SolidArcArchitecturalProps.{h,cpp}`, `SolidArcWorkshopProps.{h,cpp}`, parameterized `SolidArcProductionEquipment.cpp` | Default + boundary parameter sweeps produce `SoundCondition == true` |
| 3 | `SketcherDocument.{h,cpp}`, `SketcherDocumentCodec.{h,cpp}`, `SolidArcContainerCodec.cpp` | Byte-exact TOML roundtrip; `.solidarc` preset save/load/rebuild parity |
| 4 | `SketcherInterface.{h,cpp}` (`Modular` Inspector tab + Construct drawer section + preset library) | `SketcherWorkspaceValidation` + live offscreen UI capture |
| 5 | `Exhibits/ParametricSketcher/SolidArcModularComponentValidation.cpp` | Emits `Content/SolidArc/ModularComponents/*.solidarc` + GPU colour-channel `.png` capture sheet under `Exhibits/Images/SolidArcModularComponents/` |

---

## ✅ 6. Implementation Status (2026-12-04)

| Step | Deliverable | Status | Evidence |
| :---: | :--- | :---: | :--- |
| 1 | GPU colour channels: `SketcherColourChannel` (≤255 slots, face word bits `17..24`), `PackSketcherColourChannelBlock` (display-sRGB pack), `SketcherSurface.slang` / `SketcherProjection.slang` metallic/roughness/emissive + MatCap tint | ✅ Done | `SolidArcProductionEquipmentValidation` 12/12 rigs; all 17 PNGs bit-identical (slot 0 neutral path untouched) |
| 2 | `[ModularComponent]` + `[Appearance.ColourChannels]` TOML in `SketcherDocumentCodec` + `SolidArcContainerCodec` legacy replay; 47-descriptor registry (7 Architecture + 8 Workshop + 10 Factory + 10 Cones + 12 Production); `ReauthorModularComponent` (`PushUndo` coalescing); `Custom.TreeVariables` capture | ✅ Done | `SolidArcModularComponentValidation` ALL SUITES PASSED (35 parametric generators × 2 variants, stair + `HeavyDuty36` + Factory gate matrices, 25→104 body re-author + undo/redo, `.solidarc` roundtrip, `AdjustablePlinth` capture roundtrip, 42 presets enumerated with `GeneratorId` + `Title`) |
| 3 | `Modular` 5th Inspector tab + `Modular` intro tile + Project Browser `Modular Components` place; throttled live slider preview (`0.18 s` staging) + single undo on release; dual-gated scalar/count/toggle/choice controls; colour-channel swatch + M/R/E editors (appearance-only undo, zero B-rep rebuild), apply-to-selection / select-bodies / clear; preset save & variable capture | ✅ Done | `SketcherWorkspaceValidation` Suite 9 (tab click, `Workshop.ToolChest` instantiate, `DoubleBank` gate + body count change + Ctrl+Z, preview routing) + software UI captures `ModularInspector_{ToolChest,Stair}_UI.png` |
| 4 | Generated preset library & GPU exhibit contact sheets | ✅ Done | 18 `.solidarc` presets under `Content/SolidArc/ModularComponents/{Architecture,Workshop}/`; 3 stair hero PNGs + `ModularArchitectureSheet.png` + `ModularWorkshopSheet.png` under `Exhibits/Images/SolidArcModularComponents/`; GPU colour channel delta `2.85/255` |
| A | Dimension & modifier driving variables: `SaveModifierValueAsVariable` (`Var` / `fx` + `Bind…` / `Bound` on every modifier scalar), `MarkSketcherDimensionAsVariable` + `BindSketcherDimensionControl` + `DriveSketcherDimensionValue`, `VariableName`/`DrivingControl` TOML on `[[Dimensions]]`, `AssignSketcherParameter` redirect, `CarryModularUserState` preserving user variables / bound dimensions / edge groups / modifiers across re-author | ✅ Done | `SolidArcModularComponentValidation` §4b; `SketcherWorkspaceValidation` Suite 9 History (`LinearArray9_Count` mark/bind survives `Height=0.80` re-author) & Geometry (`Dim3 -> BaseThickness` driven to `0.065 m`) click-throughs + `ModifierStack_MarkAsVariable_UI.png` / `DimensionTool_DrivingVariable_UI.png` |
| B | 10 commercial traffic-cone & delineator `Cones.*` B-rep generators (`SolidArcPlasticCones.{h,cpp}`): UK one-piece 750 & two-piece Starlite, MUTCD 28 PVC & 36 heavy (with dual-gated D-cell warning beacon), Grabber T-handle, collapsible LED 28, slotted hurdle 50, saucer disc, dome marker, parking sport 18 | ✅ Done | GPU `SolidArcModularComponentValidation` ALL SUITES PASSED (25 generators × 2 variants, 30 presets); 12-tile `ModularConesSheet.png` (incl. `Heavy36Beacon` lit-beacon tile); ≥2.8 mm outset collars (no chordal-sag z-fighting), 24-segment dome, horizontal rim-bead rod groove |
| C | 6-chip (3×2) Component Library (`Architecture` / `Workshop` / `Factory` / `Cones` / `Production` / `Presets`), 47-template count, `Modular` tab on History when modifiers exist, narrow-pane width budgets (no trailing-label overflow in `DragScalar`/`InputDouble`, clipped variable headers, wrapped hints, ASCII/supported glyphs) | ✅ Done | `SketcherWorkspaceValidation` 10/10 (`Tabs=5 Faces=90 Edges=171`); `ModularCones_Library_UI.png`, `ModularCones_Inspector_UI.png`, `ModifierStack_MarkAsVariable_UI.png`, `DimensionTool_DrivingVariable_UI.png` verified with zero horizontal overflow |
| D | Mega-factory expansion: schematic research dossier (`SolidArcMegaFactoryResearch.md`) + 10 `Factory.*` exact B-rep generators (`SolidArcFactoryEquipment.{h,cpp}`): CMAA double-girder EOT bridge crane, Gorbel/Spanco pillar jib crane, rail portal gantry crane, EN ISO 14122-3 access stair, crossover stair bridge, EN ISO 14122-4 caged ladder, CEMA troughed conveyor, bulk silo w/ 60° hopper, IEC 61439 MCC lineup, selective pallet rack; shared rolled I-beam / U-channel / DIN 15401 hook / ISO guardrail helpers; 6th `Factory` Library chip | ✅ Done | `SolidArcModularComponentValidation` CPU + GPU (35 generators × 2 variants, 42 presets, Factory gate matrix); 12-tile `ModularFactorySheet.png`; `SketcherWorkspaceValidation` 10/10 (`ModularFactory_Library_UI.png` + `ModularFactory_Inspector_UI.png` gated landing click-through) |

**Scope note on `Production.*` (12 commercial rigs)**: all 12 `SolidArcProductionEquipment` B-rep rigs are registered and constructible from **Component Library → Production** and saveable/capturable as `.solidarc` presets. Their internal subassembly dimensions remain locked to the audited commercial hero specifications (so `SolidArcProductionEquipmentValidation` exhibits stay bit-identical); per-rig dimensional sliders are exposed for the 35 Architecture, Workshop, Factory & Cones generators, while custom production variants can bind FeatureNetwork user variables via **Capture Variables**.

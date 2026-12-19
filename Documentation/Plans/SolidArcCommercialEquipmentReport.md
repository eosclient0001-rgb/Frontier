# SolidArc Parametric B-Rep Commercial Production Equipment & Studio Lobby Integration Report

**Scope**: Genuine parametric SolidArc B-rep CAD authoring (`SketcherDocument` / `FeatureNetwork` / `Engine/GeometrySpace/Parametric`), unified `.solidarc` container compilation, `'BSDF'` signed distance field verification, and live Vulkan 1.3 Global Illumination studio lobby integration across `Projects/AutoSpace` (`Lobby1CycloramaLevel` and `Lobby2ForestSceneLevel`) for commercial automotive photography and motion-control cinematography equipment.

**Date**: 2026-12-02  
**Repository**: `egoistm1inbox/Frontier` (`arena/8c8b8135-frontier`)  
**Authored CAD Assets**: `Content/SolidArc/ProductionEquipment/*.solidarc` (12 manifold B-rep documents)

---

## 🧩 1. Architecture Overview

Every production equipment asset is constructed strictly through SolidArc's exact parametric B-rep modeling kernel — constrained 2D planar sketches (`SketcherConstraintKind`), stepped axial revolutions (`Revolve`), linear and drafted extrusions (`Extrude`), G1 circular-arc-rounded 3D pipe sweeps (`Pipe`), General Fuse Boolean operations (`Union`, `Difference`, `Intersection`), and rolling-ball edge blends (`Fillet`, `Chamfer`) — with **zero** un-unioned primitive mesh concatenation.

| Layer | Files | Responsibility |
| :--- | :--- | :--- |
| **Parametric B-Rep Equipment Authoring** | `Engine/Workspaces/ParametricSketcher/Document/SolidArcProductionEquipment.{h,cpp}` | Deterministic parametric `SketcherDocument` builders for all 12 commercial studio production assets (`CinemaCamera`, `FluidHeadTripod`, `StraightDollyTrack`, `CurvedDollyTrack`, `TrackDollyCarriage`, `AssembledTrackCameraRig`, `BarnDoorFresnel`, `WheeledLightStand`, `OverheadSoftboxBank`, `OctabankStrobe`, `LedRimPanel`, `ParabolicUmbrella`), complete with `[Appearance.BodyMatcaps]` and `[Captions]`. |
| **Unified `.solidarc` Codec Enhancement** | `Engine/GeometrySpace/Parametric/Exchange/SolidArcFieldCompiler.h`, `Engine/Codecs/SolidArcContainerCodec.cpp` | Adds `BakeSurfaceDistanceField` control on `SolidArcCompileSettings` (default `true` for 100% compatibility) so validation suites audit exact `'BSDF'` Generalized Winding Number sign accuracy in memory while emitting compact runtime `.solidarc` containers (`TOML FeatureNetwork + EmbeddedGeometrySpace + EmbeddedParametricCurves`). |
| **CAD Validation & Vulkan MatCap Renderer** | `Exhibits/ParametricSketcher/SolidArcProductionEquipmentValidation.cpp` | Regenerates all 12 `FeatureNetwork` documents, verifies `SoundCondition == true`, validates TOML roundtrip parity, audits `'BSDF'` sign agreement (`98.4%–100.0%`), writes `.solidarc` files to `Content/SolidArc/ProductionEquipment/`, and renders 17 GPU MatCap views plus `CommercialProductionSuiteSheet.png`. |
| **Multi-Material `AutoSpace` Container Loader** | `Projects/AutoSpace/Source/Geometry/WorkspaceProceduralSurface.{h,cpp}` | `ConstructSolidArcEquipmentSurface` decodes and caches `.solidarc` runtime documents, maps per-body `[Appearance.BodyMatcaps]` directly to `StudioMaterialCode` slots, and articulates luminaire/camera pitch exclusively on optical head bodies around the yoke trunnion axis (`PitchPivotZ`) while keeping mounting spigots and stirrup yokes plumb. |
| **Studio Lobby Scene Wiring & Disk Baking** | `Projects/AutoSpace/Source/Levels/Lobby1CycloramaLevel.cpp`, `Projects/AutoSpace/Source/Levels/Lobby2ForestSceneLevel.cpp`, `Exhibits/AutoSpaceWorkspaceValidation.cpp` | Wires all 5 commercial lighting rigs, wheeled junior stands, stationary fluid-head tripods, cinema cameras, and the C1-joined Modular Straight + 45° Curved Cinema Dolly Track Rig into `AutoSpace` Lobbies 1 & 2 and bakes native `.WorldSpace` / `.GeometrySpace` archives. |

---

## 🔬 2. B-Rep Kernel Findings & Precision Engineering Solutions

Authoring intricate multi-feature mechanical assemblies through exact General Fuse Booleans exposed four geometric invariants that were solved cleanly in `SolidArcProductionEquipment.cpp`:

1. **G1 Circular-Arc Elbow Rounding for 3D Pipe Sweeps (`SweepBentPipe`)**: `PipeSketcherPath` rejects sharp polyline kinks and high-curvature C2 splines whose radius of curvature drops below tube radius. `SweepBentPipe` replaces interior waypoints with exact tangent circular arcs (`SafeBend = max(ElbowBendRadius, 3.4 * TubeRadius)`) resampled uniformly by arc length, yielding watertight manifold tubular top handles, tripod pan bars, and dolly push bars.
2. **Analytical `PlaneSurface` / `ConeSurface` Booleans Over C0-Creased Periodic Lofts**: Lofting across sharp-cornered polygon profiles produces single periodic NURBS carriers with C0 parameter creases whose UV trims fold under subsequent Boolean `Difference` (`face 2069`). Constructing flared carbon matte-box hoods, 8-sided octabanks, and 16-facet parabolic canopies via intersections of drafted extrusions and revolved frusta preserves analytical `PlaneSurface` and `ConeSurface` carriers with 100% manifold trim loops.
3. **Non-Coplanar Secondary Cutting Margins & Seam-Shifted Gear Flutes**: Intersecting perpendicular drafted prisms with identical endcap planes (`Y = -0.320` / `Y = -0.455`) or placing axial Boolean cutouts directly on a revolved cylinder's `theta = 0` periodic seam triggers coincident UV trim crossings. Extending secondary prism margins by `5 mm` and phase-shifting the 12-flute follow-focus ring by `pi / 12` eliminated every coincident seam intersection.
4. **Strict Interior Collar Nesting on Junior Spigot Risers**: Unioning a rectangular yoke riser whose half-width equals the supporting revolved collar radius (`26 mm` on `R = 26 mm`) creates a 3-sheet non-manifold tangency line (`pave block used 3 times`). Stepping an intermediate `R = 26 mm` machined boss collar with a `34 mm × 28 mm` riser (`diagonal 22.0 mm < 26.0 mm`) guarantees clean transversal face intersections.

---

## ✅ 3. Validated SolidArc Equipment Metrics (`12 / 12` Passing)

All 12 `.solidarc` documents pass `SolidArcProductionEquipmentValidation` with `SoundCondition == true`, lossless TOML `FeatureNetwork` roundtrip, watertight `PolygonNetwork` + `ParametricCurves` decode, and audited `'BSDF'` sign agreement:

| Document Identifier | Container File | Feature Steps | B-Rep Bodies | CAD Faces | CAD Edges | Runtime Tris | `'BSDF'` Sign Match | Container Size |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `CinemaCamera` | `CinemaCamera.solidarc` | `132` | `14` | `295` | `710` | `4,100` | `100.0%` | `735.6 KB` |
| `FluidHeadTripod` | `FluidHeadTripod.solidarc` | `79` | `13` | `201` | `465` | `2,200` | `100.0%` | `443.2 KB` |
| `StraightDollyTrack` | `StraightDollyTrack.solidarc` | `74` | `17` | `186` | `396` | `1,980` | `100.0%` | `343.5 KB` |
| `CurvedDollyTrack` | `CurvedDollyTrack.solidarc` | `64` | `17` | `151` | `316` | `1,930` | `98.4%` | `318.5 KB` |
| `TrackDollyCarriage` | `TrackDollyCarriage.solidarc` | `92` | `26` | `283` | `575` | `6,094` | `100.0%` | `924.6 KB` |
| `AssembledTrackCameraRig` | `AssembledTrackCameraRig.solidarc` | `379` | `79` | `964` | `2,097` | `15,026` | `98.4%` | `2,467.0 KB` |
| `BarnDoorFresnel` | `BarnDoorFresnel.solidarc` | `26` | `10` | `117` | `246` | `2,006` | `100.0%` | `322.8 KB` |
| `WheeledLightStand` | `WheeledLightStand.solidarc` | `46` | `10` | `122` | `252` | `3,358` | `100.0%` | `479.4 KB` |
| `OverheadSoftboxBank` | `OverheadSoftboxBank.solidarc` | `41` | `11` | `117` | `282` | `1,672` | `100.0%` | `294.4 KB` |
| `OctabankStrobe` | `OctabankStrobe.solidarc` | `26` | `6` | `69` | `167` | `2,338` | `100.0%` | `326.2 KB` |
| `LedRimPanel` | `LedRimPanel.solidarc` | `48` | `7` | `161` | `401` | `1,380` | `100.0%` | `328.4 KB` |
| `ParabolicUmbrella` | `ParabolicUmbrella.solidarc` | `16` | `5` | `56` | `116` | `1,244` | `100.0%` | `179.5 KB` |

### 3.1 Mating & Coordinate Alignment Specification (`RightHandedZUp`, SI Meters)

- **Optical & Luminaire Axis**: `-Y` forward (`+Z` up, `+X` stage-right), matching `ComputeHtmlAimAngles` and `ConvertHtmlBakeRotationToWorldEulerDegrees` across all 360° azimuths.
- **Modular Cinema Dolly Track Gauge**: `620 mm` center-to-center (`X = ±0.310 m`), Ø38 mm (`R = 0.019 m`) stainless tubular rails centered at `Z = 0.068 m`. `StraightDollyTrack` (`Y in [-1.20, +1.20]`) joins `CurvedDollyTrack` (`R = 3.20 m`, `45°` arc starting at `(0, 0, 0)` with tangent `+Y`) at local `(0, +1.20, 0)` with exact C1 rail position and tangent continuity.
- **Rolling Carriage & Camera Mounts**: `TrackDollyCarriage` seats 16 V-grooved skate rollers on `Z = 0.068 m` rails with its central Bazooka riser crown at `Z = 0.900 m`; `FluidHeadTripod` places rubber feet on `Z = 0.000 m` and quick-release dovetail top at `Z = 1.380 m`; `WheeledLightStand` places casters on `Z = 0.000 m` and 28 mm junior receiver collar at `Z = 1.860 m`.

---

## 🚀 4. End-to-End Validation & Visual Proofs

| Validation Suite | Outcome | Key Metrics |
| :--- | :--- | :--- |
| `SolidArcProductionEquipmentValidation` | **12 / 12 Passed** | All 12 `.solidarc` B-rep documents manifold (`SoundCondition == true`), `'BSDF'` sign `98.4%–100.0%` |
| `NativeSpaceResourceRoundTripValidation` | **Passed=30, Failed=0** | All 4 `AutoSpace` lobbies baked (`93` `.GeometrySpace` files, `29.65 MB`), Procedural vs Disk-Loaded Vulkan GI **`RMSE = 0.00000`** |
| `AutoSpaceWorkspaceValidation` | **Passed=36, Failed=0** | Lobby 1 (`53` Outliner rows, `38` surfaces), Lobby 2 (`43` rows, `30` surfaces, `276` occluded dust sprites), Lobby 3 (`43` rows) |
| `AutoSpace --verify --frames=1` | **Exit 0** | Standalone `AutoSpace` game executable boots and presents cleanly |

### 4.1 SolidArc GPU MatCap Proof Sheet (`12` Authored CAD Documents)

![CommercialProductionSuiteSheet](../../Exhibits/Images/SolidArcProductionEquipment/CommercialProductionSuiteSheet.png)

### 4.2 Hero Assembly Inspections (`AssembledTrackCameraRig`, `CinemaCamera`, `BarnDoorFresnel`, `LedRimPanel`)

![AssembledTrackCameraRig_Hero](../../Exhibits/Images/SolidArcProductionEquipment/AssembledTrackCameraRig_Hero.png)

![CinemaCamera_Hero](../../Exhibits/Images/SolidArcProductionEquipment/CinemaCamera_Hero.png)

![BarnDoorFresnel_Hero](../../Exhibits/Images/SolidArcProductionEquipment/BarnDoorFresnel_Hero.png)

![LedRimPanel_Hero](../../Exhibits/Images/SolidArcProductionEquipment/LedRimPanel_Hero.png)

### 4.3 Live Vulkan 1.3 Global Illumination Studio Lobbies (`AutoSpace`)

![Lobby1CrewBTS](../../Exhibits/Images/AutoSpace/studio-lobby-CrewBTS-VulkanGi.png)

![Lobby1Hero34](../../Exhibits/Images/AutoSpace/studio-lobby-Hero34-VulkanGi.png)

![NativeSpaceRoundTripProof](../../Exhibits/Images/AutoSpace/NativeSpaceResourceRoundTripProof.png)

---

## 🧰 5. Python StudioKit Prop Catalogue (`2026-12-05`)

Alongside the 12 exact B-rep documents above, the pure-stdlib Python toolchain in `Automation/StudioKit`
(authors feature-tree `.solidarc` documents directly, tessellates them, and validates every solid) now carries
a 74-part prop catalogue in `Content/SolidArc/StudioKit/` + `Content/Geometry/StudioKit/` (`.glb`, previews,
`StudioKitManifest.json`). Eight modular studio-production parts were added on 2026-12-05, each built to the
same watertight/single-island standard and verified with `InspectKit` (0 assembly faults):

| Part | Bodies | Triangles | Envelope (mm) | Mechanism |
| :--- | ---: | ---: | :--- | :--- |
| `EllipsoidalProfileSpot` | `92` | `46,356` | `807 x 738 x 2156` | Bored lamp barrel, reflector sealed in the rear bore, four-blade shutter on a hub, live lens-tube/beam-angle parameters, hanging yoke + C-clamp |
| `StripSoftbox` | `200` | `46,734` | `997 x 1022 x 2183` | Lofted 30 x 120 cm skin over a six-rod cage, honeycomb grid, Bowens speedring, bored cable gland |
| `CobMonolightFresnel` | `195` | `54,264` | `869 x 945 x 1922` | Lofted COB shell, taper-following vents, fan grille, Bowens ring, focusing Fresnel front tube with sealed rear lens |
| `TwinHeadWorkLight` | `114` | `12,660` | `826 x 948 x 1728` | Twin 20 W heads on per-side pivot stubs, telescopic bored column, braced tripod |
| `BallHeadTravelTripod` | `92` | `11,688` | `886 x 773 x 1484` | Four-stage legs butt-jointed in bored collars, ball head with pan base and quick-release plate |
| `CameraSliderRail` | `79` | `7,268` | `944 x 347 x 358` | Twin rods over a telescoping inner rail, stepper motor hard on the rear face, wheeled carriage, three splayed stands |
| `CStandGripArm` | `61` | `20,496` | `1591 x 895 x 2584` | Turtle base, three bored telescoping risers, GripHead with tilted jaw, knurled-pin grip arm, 5/8-inch baby pin |
| `MirrorlessCameraBody` | `77` | `21,208` | `167 x 137 x 138` | Lofted shell and deep grip, EVF hump + hot shoe, tilting rear LCD, knurled dials, bored E-mount flange ring, compact prime, quick-release dovetail base |

Full-catalogue gates (`BuildStudioKit.py` + `InspectKit.py`): **74 parts · 6,844 bodies · 1,609,836 triangles ·
0 assembly faults**, every document passing the Sketcher decoder rules with every solid closed. The `.obj`/`.mtl`
DCC exports are regenerable build outputs and are git-ignored. Pending follow-up: porting these eight parts into
the C++ `SolidArcProductionEquipment` builder set (and the validation-exhibit contact sheet) so they join the
12/12 B-rep suite above.

### 5.1 Garage Equipment Addendum (`2026-12-05`, second batch)

Eight garage/workshop props were added to the same Python catalogue, each dimensioned from manufacturer data
and verified to the same 0-fault standard (`InspectKit`), bringing the catalogue to **82 parts · 7,405 bodies ·
1,693,586 triangles**. A follow-up batch added two rectangular-frame carousels rotating about the horizontal
X axis (chain-carrier vertical and single-shaft horizontal-axle patterns), taking the catalogue to **84 parts ·
7,817 bodies · 1,750,014 triangles**, still 0 assembly faults across the full catalogue. A third batch rigged
all three carousels for animation (`Spin` about the mast, `Spin` about the horizontal shaft, and a 14-link
`CarouselRun` that walks the vertical carousel's carriers around the chain loop on lift/shift joint pairs) and
added a two-post vehicle lift with a `LiftCycle` clip (arms swing out, carriages rise, lower, stow), taking the
catalogue to **85 parts · 7,915 bodies · 1,759,286 triangles**. A fourth batch added an original circular
rotator crane (twin-rail gantry, ring-gear slew, telescopic mast, roll yoke) with a 30 s `RotatorCycle`
choreography — travel in, yaw 90°, lower, roll a full turn, raise, travel home — taking the catalogue to
**86 parts · 8,081 bodies · 1,778,770 triangles**, still 0 assembly faults:

| Part | Bodies | Triangles | Envelope (mm) | Mechanism |
| :--- | ---: | ---: | :--- | :--- |
| `CordlessDrill` | `28` | `7,872` | `270 x 62 x 196` | 18 V drill/driver on its battery pack, knurled torque collar, keyless chuck, live bit length |
| `HydraulicFloorJack` | `45` | `5,090` | `667 x 260 x 497` | 2-tonne trolley jack, serrated saddle, chrome ram, arm angle from a live saddle-height parameter |
| `JackStandPair` | `50` | `6,352` | `401 x 230 x 310` | Ratchet stands, serrated bars, toothed saddles, release levers |
| `GasCylinderTrolley` | `53` | `9,472` | `783 x 808 x 1506` | Twin 50 L bottles (Ø229 mm × 1.45 m) chained to a dual cart, regulator with twin gauges, draped hose |
| `RollingToolCabinet` | `110` | `13,772` | `1030 x 780 x 1072` | 36-inch roll cabinet, top drawer open on live slides, tools inside and laid out on the mat |
| `Workbench` | `70` | `9,428` | `1800 x 751 x 1085` | 1.8 m bench, blue engineer's vice with live jaw opening, drawer bank, shelf stores |
| `TyreCarouselRack` | `196` | `29,092` | `1560 x 1560 x 2378` | Rotating carousel, tyres upright on pegged tiers around a mast, live tier count |
| `HighBayLight` | `9` | `2,672` | `364 x 364 x 1096` | Finned UFO pendant, opal diffuser, stem suspension, live drop |
| `VerticalTyreCarousel` | `248` | `30,804` | `2740 x 1380 x 2890` | Rectangular portal frame, chain-driven carriers between top and bottom sprocket shafts (Vidir pattern), six three-tyre cradles, geared motor drive, animated `CarouselRun` loop |
| `HorizontalAxleTyreCarousel` | `164` | `19,624` | `2356 x 2319 x 2710` | Rectangular portal frames, one horizontal X shaft, four diagonal cradle arms with pipe cradles and limiter bars, twelve tyres captive, animated `Spin` |
| `TwoPostVehicleLift` | `98` | `9,272` | `3815 x 1779 x 3560` | Rotary-class symmetric two-post lift (SPO12 dimensions), travelling carriages, four two-stage swing arms, overhead beam, power unit; animated `LiftCycle` |
| `CircularRotatorCrane` | `167` | `19,688` | `7260 x 2560 x 5680` | Original overhead body rotator: twin-rail gantry, trolley, ring-gear slew with drive pods and octagonal crown, telescopic mast, orange arch roll-yoke with sill grippers; animated `RotatorCycle` |
| `WheelCarryFitRobot` | `139` | `23,292` | `2429 x 1725 x 1376` | Wheel-change AGV carrying its own spare: v1 mast, telescopic boom, three-jaw rim handler and indexing nut runner, plus a three-axis deck shuttle (forward rails, transverse slide, lift cradle) that presents the spare coaxially and seats it on the hub; animated `RemoveAndFitWheel` |

Kernel note from this batch: cylinder/prism/block extrusions sweep from `Start` to `Height` (the `Height`
argument is the end coordinate, not the length), so every builder here places frame origins at the start of
each extrusion and leaves `Start` at zero — the authored `.solidarc` and the tessellation then agree exactly.

### 5.2 Studio Lighting & Modern Camera Suite (`2026-12-06`)

Starting from the `f0b724b` `StudioKit` prop-kit baseline, two studio softbox modifiers (`RectangularSoftbox`
and the ultra-compact pancake `SlimSoftbox`) were added to `Lighting`, and all five legacy camera bodies were
replaced with four redesigned modern camera rigs (`MirrorlessHybridCamera`, `CompactCinemaCamera`,
`ProductionCinemaCamera`, and `MediumFormatStudioCamera`) while keeping all tripods and sliders intact. Full
catalogue verification (`BuildStudioKit.py`, `InspectKit.py`, and `SmokeTest.mjs`) passes at **88 parts ·
8,469 bodies · 471 live modifiers · 1,790,630 triangles**, with **0 assembly faults** and **88/88** GLBs
validated:

| Part | Bodies | Triangles | Envelope (mm) | Mechanism |
| :--- | ---: | ---: | :--- | :--- |
| `MirrorlessHybridCamera` | `48` | `16,148` | `222 x 142 x 117` | Full-frame hybrid body with sculpted right-hand grip, tapered EVF prism + deep ocular glass and rubber eyecup, machined hot-shoe, knurled dials, AF joystick + rear wheel, tilting 3.2" OLED screen, bored E-mount + red collar, 24-70mm f/2.8 zoom with ribbed collars and four-petal tulip hood |
| `CompactCinemaCamera` | `67` | `18,612` | `224 x 145 x 238` | Cinema-Line rangefinder brick with machined cheese-plate deck, cooling grille, tally bar, BNC/HDMI port bay, detachable XLR audio top handle + shock-mounted shotgun mic, tilting 5" daylight monitor with sunhood, 35mm T1.5 cine prime with dual 0.8 MOD gears |
| `ProductionCinemaCamera` | `80` | `21,248` | `444 x 255 x 258` | Super-35/LF modular brain with red-anodized heatsink louvres, 1st-AC status OLED + jog wheel, CFexpress media bay, micro V-Lock battery with 4-LED fuel gauge, twin wireless antennas, 15 mm carbon LWS rods, wireless FIZ focus motor on 50mm T1.3 master prime, flared two-stage carbon matte box with hinged French flag |
| `MediumFormatStudioCamera` | `37` | `12,206` | `230 x 156 x 112` | Two-tone machined-alloy top crown over dark leatherette body, angled turned-brass shutter release, shoulder OLED, stepped 100MP digital back with tilting 3.6" touchscreen, 80mm f/1.9 leaf-shutter lens and rectangular bayonet studio shade |
| `RectangularSoftbox` | `250` | `61,260` | `1164 x 1079 x 1965` | Landscape 900 x 600 mm key/fill softbox (480 mm deep): subdivided twist-free hood loft, open recessed `DiffusionCloth` face inside a 48 mm velcro-lined valance lip with silver inner baffle trim, four bowed spring-steel corner rods in angled bored Bowens speedring sockets with quick-release thumb latches, COB monolight, column-clamped V-mount ballast, three-riser stand |
| `SlimSoftbox` | `189` | `48,000` | `1003 x 907 x 1930` | Shallow 800 x 520 mm pancake softbox (235 mm deep) with ultra-compact Ø92 × 74 mm 60W pocket COB LED puck head (~1/7th the monolight head volume of `RectangularSoftbox`), 124 mm mini-yoke, low-profile mini speedring, recessed diffusion face, slim USB-C PD power brick and light stand |


### 5.3 Architectural Lighting Set and Viewer Resize (`2026-12-06`)

Translated the 17 architectural fixtures from `streamlinkinbox/Frontier` branch
`arena/2878f9b6-frontier` into SolidArc assemblies under `Parts/ArchitecturalLighting.py`, alongside
the eight existing fixtures. The four redesigned cameras, both added softboxes, and camera supports remain
unchanged. `StudioKitViewer` now sizes the WebGL canvas to its stage and observes container resizes;
framing accounts for both horizontal and vertical fields of view.

Verification: the full 105-part build passes SolidArc validation (9,092 bodies, 472 modifiers,
2,026,854 triangles); each of the 17 new assemblies passes `InspectKit.py` with one island and no
reported assembly faults; the viewer loader smoke test parses 105/105 GLBs. Preview PNGs are provided
for the new fixtures, including underside views where needed.


### 5.4 Set Wind Machines and Countdown Signals

Removed the ten Airlocks assets from the catalogue and workspace. Added three guarded production-set
wind machines (`PedestalSetFan`, `FloorTurboFan`, `LargeDrumSetFan`) with looping rotor rigs. Added
portable and street-post countdown signals, with an illustrative 12-second STOP/GO/WAIT cycle and
seconds-remaining display. StudioKitViewer plays their signal cycle on selection; GLB files contain the
rest pose and rig and use the manifest clips in the viewer rather than baked glTF animation. These are
set props, not certified traffic controllers. The signals use occluded moving display elements and thus
are not expected to pass the physical contact/island inspector.

The 100-part build passes SolidArc validation; the three fans pass five-pose assembly inspection, and
the signal timing is checked by `Automation/StudioKit/tests/test_set_props.py`.


### 5.5 Street Traffic Signal Set

Added `VisoredStreetSignal`, `MastArmCountdownSignal`, and `CrosswalkCountdownSignal`: street-scale
hooded vehicle lights with two-digit countdowns and changing STOP/GO/WAIT messages. The crossing has a
separate animated WALK/STOP symbol and timer that is complementary to the vehicle head. Visual inspiration
came from Pinterest's [traffic light design ideas](https://www.pinterest.com/ideas/futuristic-traffic-light-design/922209316030/)
and a [pedestrian countdown signal](https://www.pinterest.com/pin/two-traffic-lights-with-red-and-green-timer-countdown-seconds-on-pedestrian-traffic-light-prohibition-and-permission-o--824018063089132124/);
these models are original scene props, not copies or certified devices. Tests check each second of the
phase schedule, displayed digits, messages, and the static structural assembly; animated display graphics
are intentionally occluded and are not physical joints.

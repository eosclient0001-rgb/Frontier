# Studio Kit

> 📝 **Quick map (added 2026-12-19)** — sections below:
> [What comes out](#what-comes-out) (§18) · [The 103 parts](#the-103-parts) (§29) ·
> [How it is put together](#how-it-is-put-together) (§381) · [Joints](#joints) (§399) ·
> [Rigs and clips](#rigs-and-clips) (§527) · [Building a robot so the joints are real](#building-a-robot-so-the-joints-are-real) (§568) ·
> [Checking how the solids sit together](#checking-how-the-solids-sit-together) (§590) ·
> [Staying inside what the kernel will accept](#staying-inside-what-the-kernel-will-accept) (§659) ·
> [Looking at it without a browser](#looking-at-it-without-a-browser) (§683) ·
> [Browser viewer](#browser-viewer) (§706) · [Editing](#editing) (§734)

Camera, lighting, architectural-fixture, grip, traffic, cargo, robotics, aircraft, crane, factory-
automation and armoured-vehicle assets for the lobby, advertisement-shoot, factory and backlot scenes,
modelled parametrically in SolidArc's own feature-tree format and tessellated to game-ready meshes. The
robots, the aircraft, the cranes, the driverless carts and the tanks are rigged: they declare their joints
in the document and carry named motion clips the viewer plays.

```
python3 Automation/StudioKit/BuildStudioKit.py          # author documents + meshes, then validate
python3 Automation/StudioKit/RenderPreview.py --sheet    # software-rendered preview PNGs
python3 Tools/StudioKitViewer/Serve.py                   # browser viewer on http://localhost:8080
```

Everything is pure standard-library Python 3.11 — no numpy, no PIL, no GPU — because the sandbox and CI have
neither, and the kernel ships no glTF/OBJ exporter of its own.

## What comes out

| Output | Path | Notes |
| --- | --- | --- |
| Parametric source | `Content/SolidArc/StudioKit/*.solidarc` | Opens in the Parametric Sketcher. Sliders stay live. |
| Game mesh | `Content/Geometry/StudioKit/*.glb` | glTF 2.0 binary, Y up, PBR materials, smoothed normals. |
| DCC mesh | `Content/Geometry/StudioKit/*.obj` + `.mtl` | Metres, Z up, grouped by material. |
| Manifest | `Content/Geometry/StudioKit/StudioKitManifest.json` | Per-part bounds, triangle counts, parameter ranges. |
| Previews | `Content/Geometry/StudioKit/Previews/*.png` | Plus `StudioKitContactSheet.png`. |
| Rig | the same `.glb`, plus `Links` and `Clips` in the manifest | One node per joint, one keyframe track per link. |

## The 103 parts

**Camera** — four modern camera rigs covering hybrid mirrorless, run-and-gun compact cinema, studio
production cinema and medium-format tethered stills, each with a convex meniscus front glass element inside
a dark internal optical stop and seated on an Arca/studio dovetail base: `MirrorlessHybridCamera`
(222 x 142 x 117 mm — full-frame hybrid body with contoured right-hand grip, tapered EVF prism + deep ocular
glass and rubber eyecup, machined hot-shoe, knurled dials, AF joystick + rear wheel, tilting 3.2" OLED screen,
bored E-mount flange with red accent collar, 24-70mm f/2.8 zoom with ribbed rings and four-petal tulip hood),
`CompactCinemaCamera` (224 x 145 x 238 mm — Cinema-Line rangefinder brick with recessed machined cheese-plate
deck, active cooling grille, front tally bar, BNC/HDMI port bay, detachable XLR audio top handle + shock-mounted
shotgun mic, tilting 5" daylight monitor with sunhood, and 35mm T1.5 cine prime with dual 0.8 MOD gears),
`ProductionCinemaCamera` (444 x 255 x 258 mm — Super-35/LF modular brain with red-anodized heatsink louvres,
1st-AC status OLED + jog wheel, CFexpress media bay, micro V-Lock battery with 4-LED fuel gauge, twin wireless
antennas, 15 mm carbon LWS rods, wireless FIZ focus motor meshing with a 50mm T1.3 master prime, and flared
two-stage carbon matte box with hinged top French flag), `MediumFormatStudioCamera` (230 x 156 x 112 mm —
two-tone machined-alloy top crown over dark leatherette body, angled turned-brass shutter button, shoulder
OLED, stepped 100MP digital back with tilting 3.6" touchscreen, 80mm f/1.9 leaf-shutter lens and rectangular
bayonet studio shade).
Support: `CameraTripod` (two-stage carbon legs, fluid head with sliding plate and pan bar, mid-level
spreader), `CameraSliderTrack` (2 m twin-rail dolly track, carriage with a 100 mm bowl, levelling legs),
`BallHeadTravelTripod` (Befree class travel tripod — four-stage legs in bored collars, ball head with pan
base, quick-release plate and a live centre-column parameter), `CameraSliderRail` (SliderPLUS class
motorised slider — twin rods over a telescoping inner rail, stepper motor, wheeled carriage and three
splayed stands).

**Lighting** — three animated set wind machines: `PedestalSetFan` (pedestal with a clamped control pod),
`FloorTurboFan` (walnut-coloured drum with four outrigger feet) and `LargeDrumSetFan` (black industrial
fan with a radiused carry handle). Each has a bored turntable and curved side-pivot cradle with saddles, washers,
pins, fasteners and tilt knobs. The head tilts ±15° and turns ±35°; the rotor, motor and guards follow the
head, while the base remains fixed. The Viewer plays a combined yaw/pitch/spin demo and provides independent
Yaw and Pitch sliders plus **Auto aim**. The baked GLBs include the same 12-second motion and a constant
180 rpm rotor, deliberately slow for a visible demonstration. Inspired by the supplied images and the
[Air King pedestal fan manual](https://www.airkinglimited.com/wp-content/uploads/2020/09/QuietPedIO1.pdf)
and [Schaefer oscillating fan manual](https://media.tractorsupply.com/is/content/TractorSupplyCompany/tsc/product/1/42/98/13/1429813_Man1.pdf).
These are visual props, not certified guards, load-rated lifting hardware, working gearboxes or airflow
simulations; the walnut finish is a solid colour, not a photographic wood texture.
The rest of the lighting kit includes `FresnelSpotLight` (2 kW tungsten: stepped fresnel lens, barn doors, yoke, chimney, mains tail),
`ParabolicSoftbox` (monoblock on a speedring, parabolic skin, baffle, diffusion, rod array),
`LedPanelLight` (bi-colour panel, egg-crate, control box with V-mount battery),
`EllipsoidalProfileSpot` (Source Four class profile spot — bored lamp barrel with the reflector mirror sealed
in the rear bore, a four-blade shutter on its hub, live lens-tube and beam-angle parameters, hanging yoke
and C-clamp), `StripSoftbox` (30 x 120 cm strip box — lofted skin over a six-rod cage, honeycomb grid,
Bowens speedring and stand, live length/width/depth parameters), `CobMonolightFresnel` (LS 120d class COB
monolight with a Fresnel 2X attachment — lofted shell, taper-following vents, fan grille, Bowens ring and a
focusing front tube), `TwinHeadWorkLight` (twin 20 W LED heads on a telescopic column and braced tripod,
each head pitched and yawed on its own pivot stubs), `RectangularSoftbox` (landscape 60 x 90 cm key/fill
softbox — twist-free tensioned hood loft over four bowed corner rods in bored Bowens speedring sockets and
capped corner boots, open recessed diffusion inside a deep velcro-lined valance lip, COB monolight,
column-clamped V-mount ballast and three-riser stand), `SlimSoftbox` (shallow 52 x 80 cm × 23.5 cm pancake
softbox — ultra-compact Ø92 × 74 mm 60W pocket COB LED puck head on a 124 mm mini-yoke, low-profile mini
speedring, shallow wide-spread hood with recessed diffusion, slim USB-C PD power brick and light stand).

**Fixtures** — the architectural lighting kit: eight original suspended and ceiling-mounted luminaires, all hung on
bored glands and socketed wire rather than parked on the end of a line, and every cut end broken by a 45°
chamfer. `LinearTubePendant` (1.8 m drawn tube picked up by fat turned end caps and a mid coupler, each bored
over the tube, the opal running unbroken between them), `TwinTubeYokePendant` (two tubes staggered in flat
triangular yokes on bored collars, polished turned pins at the ends), `TroughBattenPendant` (a thin folded
reflector with turned-down lips and mitred end closures, the tube slung under the ridge on bored band
brackets with knurled thumbwheels), `FoldedPlatePendant` (one zinc plate folded once with a lit slot cut
along the fold), `StrapSpotPendant` (a cobalt cylinder in a folded flat strap, the flex falling free through
the eye on its tab), `TrackSpotRun` (2 m C-section rail, four heads on graduated tilt rings, each tongue
plumb under its adaptor and landing on a cast boss on the barrel's crown), `DomeShadePendant` (spun dome with
a rolled rim on a ceramic holder), `ChevronLineArray` (a continuous zig-zag run into cast corner couplers).


The additional 17 architectural luminaires were translated from the lighting set in
[`streamlinkinbox/Frontier`](https://github.com/streamlinkinbox/Frontier/tree/arena%2F2878f9b6-frontier)
into Z-up SolidArc assemblies: `GearedTwinWingPendant`, `FoldedFlareSquarePendant`,
`InvertedTRawSteelSlot`, `ContinuousTubularRodBar`, `AsymmetricBronzeHoodTube`,
`DeltaTrussChandelier`, `DualTubeStrapYokePair`, `CoupledSleeveBraidedTubes`,
`CobaltStrapTSpotlights`, `FlatBarStirrupSpotlight`, `GeometricTriangleCeilingMatrix`,
`HexagonalHoneycombLedGrid`, `TrackMountedCobSpotlight`, `GalvanizedStirrupDownlight`,
`SpunRlmBarnDomePendant`, `WalnutHaloSpreaderPendant`, and `PrismaticBladeWingPendant`.
Their builder dimensions describe the authored default geometry; regenerate the assets after changing the builder.

**Traffic** — `PortableCountdownSignal` and `StreetCountdownSignal` are minimal animated signal props.
They show red STOP (6 seconds), green GO (4 seconds), and amber WAIT (2 seconds), with a changing
seconds-remaining display; the cycle autoplays in the viewer. They are illustrative props, not certified
traffic control equipment. The animation is stored in the manifest and played by StudioKitViewer; standalone
GLBs contain the rest pose and rig, not a baked glTF animation. The screen uses animated occluded pixels,
so the physical assembly auditor intentionally reports detached/buried display elements.

Three more street-scale designs draw on [Pinterest's countdown-light and street-signal ideas](https://www.pinterest.com/ideas/futuristic-traffic-light-design/922209316030/)
and [pedestrian countdown examples](https://www.pinterest.com/pin/two-traffic-lights-with-red-and-green-timer-countdown-seconds-on-pedestrian-traffic-light-prohibition-and-permission-o--824018063089132124/):
`VisoredStreetSignal` (pole-mounted three-light head with sun hoods and separate two-digit message panel),
`MastArmCountdownSignal` (over-road arm with horizontal hooded lamps and countdown panel), and
`CrosswalkCountdownSignal` (vehicle head plus a pedestrian symbol, pushbutton, and complementary WALK/STOP
countdown). They use the same looping vehicle timing; the pedestrian WALK is shown only while vehicles STOP.
As with the original two, these are animated viewer props, not certified traffic controllers; their display
pixels deliberately retract into the opaque face and do not satisfy the physical-contact audit.

Also four moulded cones, each a hollow PVC shell about 4 mm thick that is open underneath, the way
they really are so they stack: `ConstructionCone` (900 mm highway cone with two bands of sheeting, seated in a
separate recycled-rubber ballast slab), `WarningCone` (700 mm, two bands, a twin-bored socket cap over its open
tip carrying a triangular sign), `RacingPylon` (460 mm soft autotest pylon, closed crown, pillowed pad, no
bands), `DrivingCone` (300 mm fluorescent-lime training marker with a bored eye over the crown for a slalom
bar).

**Cargo** — seven replacement container assets. `Iso20Freight` (nominal body 6058 × 2438 × 2591 mm)
and `Iso40HighCubeFreight` (12192 × 2438 × 2896 mm) feature bored corner castings, corrugated
skins, a plywood deck, two locking rods and four pinned hinges per door leaf, forklift pockets on the
20 ft model, fictional identification markings and vents. The roof and side sheets meet the perimeter rails without an open roof-edge slit, and the hollow
corner castings retain their intentional top, bottom and side twist-lock apertures. Hinges have bored
brackets and the door bars leave open-ended keepers when the doors swing. `Iso20Refrigerated` has insulated flat skins and
a recessed machinery end with guarded condenser, intake louvre, controller and power socket;
`Iso10SecureStore` is a compact dry storage box with door vents. These are detailed visual approximations,
not ISO/CSC-certified equipment, functional hardware, real serial numbers or guaranteed working dimensions.
Reference dimensions and door hardware: [20 ft technical drawing](https://shipped.com/tech/20DV_ISO_shipping_container_techincal_drawings_specifications_SHIPPED.pdf)
and [container technical description](https://www.containi.de/pdf/Technische-Beschreibung-Seecontainer.pdf).

Three **original site module concepts** complement the freight set: `StudioOfficeContainer` (daylit glazing
and canopy), `WorkshopServiceContainer` (wide closed service bay and controls), and `MarketKioskContainer`
(counter with opening shade hatch). Each has a roughly 1:13 approach ramp; the concepts do not include complete
interiors, safety equipment, compliant landings or handrails. They are not accessibility
certifications, construction plans or cargo-rated containers.

All seven have a 12-second **Door cycle**: the four freight containers swing both door leaves; the
site modules swing their entry doors, and the workshop service door and kiosk hatch also open. Hinges
remain fixed to their frames while the leaf-mounted hardware follows. The Viewer autoplays the cycle;
use Rest or the timeline controls to pause or scrub. These seven GLBs also contain a standard baked glTF
animation, sampled from the same manifest schedule. Latch unlocking and gas struts are not simulated;
SolidArc and OBJ remain in the closed rest pose.

**Industrial** — six factory scene props adapted from the
[industrial factory systems](https://github.com/streamlinkinbox/Frontier/blob/arena%2F2878f9b6-frontier/src/world/industrialFactorySystems.ts)
on the requested branch. The stairs retain the source layout and its mitered C-channel stringers,
overlapping grated treads with yellow bullnoses, bolted carriers, W-section columns on anchored plinths,
and braced landings. For the Studio Kit's solid-only exports, the source's textured grating planes are
represented by open 3D bars; the SolidArc models are a port, not a byte-for-byte copy. Rail junctions,
stanchions and entrances were corrected: handrails and midrails meet the landing guard, posts bear on
structure, and stair mouths are left clear. `IndustrialPipeRack` is a two-tier five-line rack with a formed expansion loop,
`IndustrialManifoldSkid` has a vessel and four handwheel branches, and `IndustrialFactoryBay` combines the
stair, rack and skid. Crossovers and factory bays comprise separate supported assemblies, not one welded unit.
The piping, handwheels and stairs are static illustrative geometry: not pressure-rated, mechanically functional,
or certified to OSHA, ASME or accessibility standards. Pipe colours are illustrative, not fluid identification.

**Robotics** — five automotive machines, each **rigged** and each carrying the fixture its job actually needs,
because a robot arm hanging in space is a render and an arm on its pedestal with its dress pack is a cell.
Every one of them presents the same ISO 9409-1 tool flange through the same tool changer — a master plate, a
tool plate that is deliberately NOT welded to it, a locating cone and two air ports — which is what makes
"changeable end effector" true of the geometry rather than of the caption.
`CarWashGantry` (rollover wash: portal on floor rails, three brushes on their own stations through the portal
depth, each a stack of clocked bristle rings rather than one paddle wheel, spray arch flat on the portal
face), `WheelChangeRobot` (differential-drive AGV with its wheels outboard under fenders, a lift mast, a
telescoping boom, a three-jaw rim handler and a nut runner on an indexing socket turret),
`PaintRobot` (seventh-axis rail, six-axis arm, rotary bell applicator and a purge dock on the rail end),
`EngineTechnician` (two-armed humanoid on a lifting pedestal — driver on one flange, parallel gripper on the
other, stereo camera head), `SpotWeldRobot` (floor-pedestal six-axis arm with a servo C-gun, transformer,
copper caps and the tip dresser that keeps them true).

**Grip** — `CenturyStand`, `RoundReflector`, `SolidFlag`, `LightingTruss`, `AppleBox`, `SandBag`, `CableCoil`,
`VideoVillageCart`, `CStandGripArm` (40-inch turtle-base C-stand — three bored telescoping risers under
knobbed clamps, a GripHead with a tilted jaw, and a grip arm on a knurled pin collar ending in a 5/8-inch
baby pin).

**Garage** — eight workshop machines and furniture, dimensioned from manufacturer data: `CordlessDrill`
(18 V drill/driver standing on its battery pack — knurled torque collar, keyless chuck, live bit length),
`HydraulicFloorJack` (2-tonne trolley jack — serrated saddle, chrome ram, arm angle driven by a live saddle
height), `JackStandPair` (ratchet stands with serrated bars, toothed saddles and release levers),
`GasCylinderTrolley` (twin 50 L oxygen and acetylene bottles chained to a dual cart — regulator with twin
gauges, handwheels, a capped acetylene valve and a draped hose), `RollingToolCabinet` (36-inch roll cabinet
on 5-inch casters, top drawer open on live slides with screwdrivers and a socket rail inside, wrenches,
ball-peen hammer, pliers and a tape measure laid out on the mat), `Workbench` (1.8 m steel-frame bench —
blue engineer's vice with a live jaw opening, drawer bank, crate/bottles/toolbox on the lower shelf),
`TyreCarouselRack` (manual rotating carousel — car tyres with alloy rims and lug nuts stored upright on
pegged tiers around a mast, live tier count), `VerticalTyreCarousel` (rectangular portal frame with
chain-driven carriers running between top and bottom sprocket shafts — six three-tyre cradles that travel
around the loop like a Vidir vertical), `HorizontalAxleTyreCarousel` (rectangular portal frames carrying
one horizontal X shaft with four diagonal cradle arms — twelve tyres captive between pipe cradles and a
limiter bar, the whole rotor turning about the horizontal axis), `TwoPostVehicleLift` (Rotary-class symmetric
two-post vehicle lift — safety-yellow columns on anchor-bolted base plates, carriages rising on the inner faces,
four two-stage swing arms with rubber pads, overhead beam with conduit and pulldown cables, power unit with
motor and control buttons), `CircularRotatorCrane` (original overhead body rotator — twin-rail floor gantry,
ring-gear slew with four drive pods under an octagonal crown, telescopic mast, and an orange arch roll-yoke
with sill grippers). All three carousels, the lift and the rotator are rigged and animated in the viewer
(`Spin`, `CarouselRun`, `LiftCycle` and `RotatorCycle` clips), `HighBayLight` (finned UFO pendant with an opal diffuser,
stem suspension and safety cable, live drop).

**Aircraft** — three Second World War single-seat fighters, each **rigged**, each drawn from a table of
stations rather than from boxes: `CarrierFighter` (radial-engined naval fighter — folding wings, arrestor
hook, inverted-gull centre section, 9.6 m span), `InlineFighter` (V-12 European day fighter — elliptical
wing, belly radiator with a live exit flap, tailwheel, 11.2 m span), `TwinBoomFighter` (twin-engined heavy
fighter — two turbo-supercharged booms, handed propellers, four nose cannon, nosewheel, 15.8 m span).

A surface is a list of stations and a reader: wing stations are `(out, chord, thickness, sweep, rise,
twist)`, hull stations are `(x, half-width, half-depth, centre, crown, keel)`, and everything else is
derived. `Trimmed` cuts a panel back wherever a control surface covers it and `Moving` returns that control
surface plus the two ends of the axis it turns about — so a flap and the slot it came out of are the same
arithmetic and cannot drift apart. Each slot gets a **rib**: a second station four millimetres outside the
flap's end, still at full chord, because a loft does not end a cut-out, it ramps out of it over whatever
span lies before the next station, and half a metre of that reads as damage.

Nothing seats on the station arithmetic. `BuildLoft` merge-walks adjacent rings by arc length, so the skin
it produces is a surface no closed form describes, and the analytic readers are out by millimetres in
exactly the places things bolt on: `Underside`, `Lowerside` and `Flankline` build the loft's own mesh and
cast a line through its triangles instead. `Perch` beds a leg under that surface by its rim rather than its
centre, and `Decal` lays a marking on it by fitting the plane its footprint wants — which is the only way a
flat 700 mm roundel sits on a wing with dihedral, taper and camber without one edge of it ending up inside
the wing. The three undercarriages are solved, not placed: `Tuck` finds the retraction angle that lays the
wheel inside the bay, and the tailwheel aeroplanes solve their own ground angle by fixed point, because a
stance moves the hinge the gear hangs from.

**Port cranes** — five new large-scale container handling concepts, in addition to the older indoor cranes:
`ShipToShoreContainerCrane` (35 m portal span, 43.5 m waterside outreach, lattice boom and A-frame),
`RailYardContainerGantry` (38 m span and cantilevered bridge on rail bogies),
`RubberTyredContainerGantry` (23.6 m span and 16 tyres), `MobileHarbourContainerCrane`
(multi-axle chassis with outriggers and lattice jib), and `RailPortalHarbourCrane` (harbour crane on
an open rail portal). All carry a 40 ft spreader with four ISO-casting-spaced twistlock heads, ropes,
operator cabins and access details. Trolley/hoist or slew/hoist demos are available in the viewer and as
baked GLB clips; the harbour booms are fixed, and the spreaders do not telescope, lock, or carry a box.
Ropes use telescoping visual sections. The sampled inter-link clearance tests are not a continuous-motion
or structural certification, and welded structural members are not a manufacturing design. These are
scene assets, not real lifting equipment.

Design references: [Liebherr ship-to-shore technical description](https://www.liebherr.com/shared/media/maritime-cranes/downloads-and-brochures/brochures/lcc/liebherr-sts-cranes-technical-description.pdf),
[Liebherr RMG](https://www.liebherr.com/shared/media/maritime-cranes/downloads-and-brochures/brochures/lcc/liebherr-rmg-technical-description.pdf),
[Liebherr RTG](https://www.liebherr.com/shared/media/maritime-cranes/downloads-and-brochures/brochures/liebherr-rtg-rubber-tyre-gantry-cranes-brochure.pdf),
and [Konecranes Gottwald ESP.8](https://www.konecranes.com/port-equipment-services/mobile-harbor-cranes/esp8-mobile-harbor-cranes).
The models are original interpretations, not manufacturer replicas or rated specifications.

**Earlier indoor cranes** — four lifting machines for the heavy bay of a mega factory, each **rigged**: two that hang off
the roof steel and two that stand on the slab. `ContainerGantryCrane` (24 m span double-girder gantry on
runway beams — end trucks under the runway flanges, a trolley with twin rope drums, a four-fall hook block,
a telescoping spreader that twistlocks a 40 ft container, and a 23 m maintenance walkway with stanchions
down the outboard girder), `CargoDeckGrabCrane` (a cargo deck grab: a boxed carriage running two underhung
rails in the ceiling, a four-post telescoping drop under it, two 8.6 m toothed rack arms and a two-finger
grab head at each end, with the bay number cut into both ends of the carriage), `PillarJibCrane`
(hexagonal pillar on a bolted slab, a slewing cross-arm with two counterweight pods, a telescoping jib held
by tie cables off a crown fin, a two-sheave block and a spreader beam), `TelescopicBoomCrane` (road trailer
on four screw outriggers, a slewing turret carrying a machinery house, a tubular bumper cage and a red
hazard-striped counter ballast, a three-section boom on twin luffing rams and a winch on the boom).

A crane only reads as forty tonnes of steel if every load path is visible, so each one is drawn as a chain
that carries weight: runway, end truck, bridge, trolley, rope, block, load. The rest pose is always the
machine's **lowest** pose — hook down, grab closed on the floor, container on the deck — because the kit's
floor contract makes a part's lowest point its declared plane, so a clip that started with the hook raised
would drive the load through the slab on frame one.

Two rules here cost the most to learn. The first is that **two bodies on the same link are not one piece**:
the auditor's "one body" test is a caption-prefix rule, so a bracket and the beam it is bolted to read as
interpenetrating *and* as their own island unless the weld is declared, and `Kit.Weld` must be declared
before any helper that welds its own group if it is to win. The second is that **welding a pair does not
join it to the machine — geometry does**. An axle seat whose top face stops in the hollow of a 16 mm box
rail pierces no steel at all: every vertex misses the walls by 24 mm, the auditor sees nothing to touch, and
the render shows an axle floating under an untouched trailer. The seat has to lap into the flange, which is
where its weld would go. Arithmetic is no help for a swept hook either — the only way to park a hook in a
bail without the two passing through each other is to measure the closest approach between the tessellated
surfaces and tune the drop until it lands inside `ContactTolerance` but outside the steel.

Two more rules came out of re-reeving the ropes. **A rope is a pulley system or it is a line on a
render**: a fall that leaves the drum and drops straight to the block has no machine in it. Every
drum here now pays its rope over a bracketed sheave — `SheaveBlock` draws the grooved wheel, the two
bored cheeks reaching up to the member that carries the load, a bearing boss outside each cheek and
the pin through the lot, and the fall is named as a detail of the sheave so that rope-in-groove
reads as one piece rather than a rope sawing through a pulley. Then, because the kernel cannot
change a body's length, a rope is a telescope: `Reeve` puts a sleeve on the fixed link and a core on
the moving one. That has an arithmetic limit nobody meets until they move a sheave — **the span has
to be about twice what the rope takes in**, since the core can never be longer than the shortest the
span ever gets, and the sleeve never shorter than the rest. The gantry's deflector sheaves hang at
8.35 m and not a millimetre lower for exactly that reason, which is also why the stacker's crown
sheave carries no chain: 390 mm of span cannot swallow 500 mm of free lift.

The mirror case is a span that **grows**. A telescoping boom's lead rope is paid out as the boom
draws, and sized for the rest pose alone it parts in the middle: 2.3 m of daylight between the two
halves of one rope at full draw, and nothing catches it, because both halves still touch the guide
tube they run through and the audit sees one assembly. `Reeve(..., Grow=)` sizes the overlap for the
longest the span ever gets instead of the shortest.

Brackets came last and earn their triangles. Every corner where a plate carries a plate now has
steel in it — the gantry's end-truck saddles, the seam where the grab crane's sole plate meets its
side girders, the trailer's drawbar and landing leg, the stacker's mast, the dolly shelves, the lift
jacks, the beacon masts and the corners of the transporter's ladder frame. One place deliberately
has none, and the reason generalises: the 130 mm behind a tow hitch is the most crowded air on the
machine, because the eye of the vehicle behind turns through the middle of it and that vehicle's
drawbar converges through what is left. A fin of any useful depth there is drawn through one or the
other, and a bracket that cannot be built is worse than a corner without one.

**Automation** — four driverless carts for the floor the cranes work over, each **rigged**, all four in the
same KODEX orange and sized around the same 1200 x 800 pallet. `DeckCarrierAgv` (a 1.2 m unit-load carrier
whose deck is the LID of its chassis: four screw jacks and a drive screw inside 150 mm of shell, outboard
drive wheels under fenders, castors off the belly, and a pallet lifted 80 mm off its stand),
`TuggerAgv` (a tractor and two towed dollies — a 3.2 m train on two steered hitches, with the drawbars
drawn as converging A-frames into the eye ahead), `ForkStackerAgv` (a straddle stacker: outrigger legs on
forked load wheels, a steered drive wheel under the power unit, and a two-stage telescoping mast with a
free lift that takes a loaded pallet a metre up), `HeavyTransporterAgv` (a six-tonne platform transporter
with no front: four independently steered pods on slewing races, a deck that jacks 100 mm off the frame on
four posts, and lashing eyes round a chequer-plate edge).

Three things here are worth more than the geometry. **A machine that lifts is a telescope**: the case goes
on the fixed link and the rod on the moving one, long enough to still be engaged at the top of the stroke,
or the deck sails off the cart on frame one. **A drawbar runs at the height of the dolly frame it belongs
to** — run it low and it touches only the pin in front, and a three-vehicle train splits into three
islands. And **a straddle truck's lowest pose is not forks on the floor**: the legs have to pass under the
pallet and the forks have to clear the legs, so the rest pose is forks at 260 mm, which is the honest
shape of the machine rather than a fork truck drawn flat.

Units are metres and Z is up. Anything that stands on something stands on `z = 0`, so it drops into a scene
without a fix-up transform. **A pendant does not stand on anything**: the eight fixtures are drawn from their
own ceiling plate down and hoisted to a 3 m storey, and each one declares the clearance under it as `Hover` in
the manifest. That is the difference between a luminaire and a luminaire lying on the floor — you look UP into
a light fitting, and a model you cannot get underneath is no use for the shot it exists for. `Part.Hoist()`
does the lift, `BuildStudioKit.py` checks `min z == Hover` instead of `min z == 0`, the assembly auditor treats
the hover plane as that part's floor, and the viewer seats each part on the plane it declares and draws the
soffit it hangs from. The camera looks along `+x`.

**Armour** — a tracked running-gear module and three vehicles built on it, all **rigged**, all in desert tan:
`TrackUnit` (a bare 3.6 m bogie — drive sprocket, idler, four torsion-arm road wheels, two return rollers,
a 24-sided belt with guide horns, a bolted top deck and a skirt — meant to be dropped under anything that
needs to crawl), `MainBattleTank` (9.0 m over the gun, 62 t class — six road wheels a side, rear drive, a
lofted eight-sided turret on an external mantlet, a 125 mm gun that elevates on a real pin, commander's and
loader's hatches and a driver's hatch offset to clear the gun), `TrackedIfv` (6.8 m, front drive, six wheels
and three return rollers a side, a two-man turret with a 30 mm cannon and a four-cell missile box, and a
rear ramp that drops on its own hinge), `ReconTank` (6.7 m air-portable light tank — five wheels a side, a
turret drawn 18% small, and a muzzle-braked 105 mm gun nearly as long as the MBT's, which is exactly why a
light tank looks the way it does).

Everything below the sponson comes out of `Parts/Tracks.py`, so a vehicle only has to agree with two numbers:
the wall plane the suspension lands on and the crown the fenders clear. Two rules decide whether the result
survives an audit. The first is that **the belt is static and everything that turns must be held off it** —
the kit cannot express a crawling track, so the chain is one welded body, the sprocket, idler, rollers and
road wheels are all cleared from it by `Slack`, and the hull is welded to the static guard rail rather than
to the belt. The second is that **a turret is placed by the circle it sweeps, not by the box it sits in**:
the IFV's back corners are 1.07 m from the ring, so the engine grille, the exhaust and the driver's hatch
all stand outside a 2.14 m circle, and on the recon hull there was no way to fit all three until the turret
itself was redrawn smaller. Elevating guns cost one more: a mantlet is a fraction of the shield radius
everywhere, so the same `GunMount` serves a 125 mm gun and a 30 mm cannon, and its arms stop a quarter of a
shield short of the trunnion — an arm that reaches the axis is an arm with the pin inside it.

**Ships** — three oared vessels of the ancient world, all **rigged**, all standing in timber cradles:
`VikingLongship` (16.0 m karvi — twelve oars a side on tholepins, a hoisting yard with a bellied square
sail, a starboard side rudder on its own bearing, carved stem and stern posts and shields along the rail),
`GreekTrireme` (32.0 m three-banker — a bronze ram at the waterline, thalamian and zygian oars through the
wales and thranite oars out on the outrigger, nine a side to a bank and the banks staggered so no two
share a station, twin quarter rudders), `RomanMerchantman` (22.0 m grain corbita — a deep round hull with
a swan-neck sternpost, mainsail and a smaller sail forward on their own hoisting braced yards, twin
quarter rudders, a deckhouse, a hatch and twelve amphorae stowed in beds of dunnage).

The cradle is part of the part, not scenery. A round-bottomed hull has no flat to put on the kit's floor
plane, so each ship is propped on stacks of keel blocks with raking shores against the bilge — and the
shore heads are measured off the underbody with `Hulls.BilgeAt`, never guessed: the first four were set by
eye at a plausible 1.36 m and stood 330 mm clear of the planking, propping nothing at all. Everything from
the keel up comes out of `Parts/Hulls.py`, which lofts a hull through four waterlines (tarred below the
load line, oak above it), and the rule that shapes the rest is that **an oar is held by a pin that belongs
to the ship**. The oar carries a bored collar over a tholepin standing in a cleat; the loom leaves it going
outboard and downward so it crosses the rail from above rather than through planking a solid hull has no
hole in. That is also why the trireme's three banks each ride their own wale, each further out and further
up than the one below, with the outrigger posts threaded into the gaps between oar stations: a post on an
oar's station is a post the bank below sweeps into. The rig costs one more rule — **every shroud leads aft
of its mast, and nothing lands on the mast inside the yard's travel**. A square sail bellies forward and
sweeps a disc as it is braced round, and a rope running from the masthead to the rail passes within 100 mm
of the spar at the height a hoisted yard rides at, so there is no brace angle that misses it.

## How it is put together

```
Geometry.py          vectors, frames, profile loops, tangent-arc fillets, ear-clipping triangulation
MeshKit.py           extrusion / hollow extrusion / revolution / pipe / surface builders, normal solving,
                     OBJ + GLB writers
SolidArcDocument.py  the .solidarc TOML encoder — parameters, sketches, steps, modifiers, appearance
Materials.py         50 named finishes mapped onto the kernel's built-in matcaps
Assembly.py          the bridge: one solid record both tessellates and authors a feature-tree step
Parts/               the actual models
ValidateSolidArc.py  re-reads every document and applies the decoder's refusal rules
InspectKit.py        audits how the solids of a part sit against each other
```

`Assembly.py` is the load-bearing idea. A part is described once, as a list of solid records, and each record
knows how to do two things: add triangles to a `Mesh`, and emit a sketch + sweep step into a `Document`. The
mesh and the CAD document can therefore never drift apart — there is no separate export path to keep in sync.

## Joints

Parts are not butted boxes. `Parts/Common.py` carries a small joint vocabulary that the rest of the kit is built
from, and it exists because of the three ways assemblies go wrong:

```
FilletRing   concave blend where a shaft meets a flat face — a cast or welded root, not a glued-on stub
ChamferRing  45 degree lead-in at the mouth of a tube
TaperCollar  the CONNECTING PIECE: a short cone carrying one member's section into another's, corners
             broken, optionally bored for a shaft that runs through it
Sleeve       a collar BORED to its shaft. Use this wherever a ring sits on a tube
Clevis       two ears straddling a gap, a pin through both, a head on each end — anything that pivots
PinnedJoint  ears + bored blade + pin; pass `Shank` and the blade ends in a collar out to the tube it holds
ForkEars     the fixed half of a pivot as a lollipop: round bored head, stem sunk into the member below
BandLug      ForkEars on a Sleeve — a pivot carried on a band clamped round a tube, square to it by
             construction, which is the only way a lug on a round member cannot come out skewed
SocketFoot   swaged ferrule, ball and a rubber socket: a foot that swivels, so the leg can stand at its
             own angle while the cup sits flat. Returns the hem where the leg tube must stop
GripHead     C-stand knuckle, boss and handle. Pass `Jaw` and it gets the bored boss the rod runs INTO;
             without one the arm ends in mid-air beside the casting, touching along a tangent line
Gusset       triangular web in the corner between two members
Knee         a ROW of gussets in one corner, spread along the joint rather than one on its centre
             line — the bracket, which is what gets welded, instead of the web, which is what gets
             drawn. `Lanes` are the offsets, measured along the direction each web is extruded in
Knurl        a grip band whose ridges are one live circular array, not 28 copied bodies
```

`Parts/CineCameras.py` adds the vocabulary a modern camera rig needs, for the same reason: a camera reads as
real because of its optical dome, stepped port bays and machined shadow lines, and every one of them is a
place two solids can go wrong.

```
WallFrame       a sketch plane lying ON a wall, +z out of it — the only safe way to place a feature on the
                right-hand side without mirroring the sub-assembly
MeniscusElement a convex front glass dome (`LensGlass`) seated inside a flat 90° rear optical stop
                (`MattPlastic`) so the barrel reads as a deep multi-coated lens rather than a flat plug
ArcaPlate       low-profile bevelled Arca-Swiss dovetail baseplate with brushed clamp jaws on z = 0
RecessedDoor    milled alloy bezel surrounding an elastomer weather-sealed port/media door
EscutcheonPorts sleeved BNC / XLR / sync barrels with concentric centre pins
RodClamp        jaws bored to 15 mm LWS rods, strapped together, welded to each other and to whatever the
                bracket IS part of via `Extra`
```

`Parts/Fixtures.py` carries the vocabulary a suspended luminaire needs. A pendant is mostly air, so every one
of these exists to stop a fitting being *near* the thing it is supposed to be joined to:

```
ChamferedBar  a rectangular extrusion whose two cut ends are broken by a 45° chamfer, as four lofted
              sections — inset, full, full, inset. Square ends are the giveaway that a bar was drawn
              rather than cut
ChamferedTube the same for a turning, solid or bored, as one lathe profile
SpigotCap     the fat turned end cap a slim tube runs INTO: solid nose, chamfered face, and a lap of bore
              at the inboard end. Butt a cap against a cut tube and the joint is a circle of contact
CableBoss     the bored lug a wire or a flex actually enters. `Sink` buries its base in whatever carries it,
              so it is welded into that pressing instead of perched on its skin, and its `Height` has to beat
              the bite the cable takes — the bore is a hole in THIS lug and in nothing else, so a cable that
              reaches deeper is standing inside the tube the lug is sunk into
CeilingRose   the canopy a suspension disappears into: bored plate, filleted spigot, returns the mouth
DropWire      a wire socketed at BOTH ends, `Bite` up inside the rose and `Bite` down inside the lug. Drawn
              face to face it touches each along a 1 mm circle — a near miss, not a joint
LoopCord      a sagging flex as one cubic whose end tangents ARE the two fittings' axes, so the tail that
              runs up inside each bore is collinear with the curve it continues
LensRun       the opal let into the underside of a drawn tube, cut at every collar rather than driven
              through one, so the lit line stops where the metal starts
BarrelProfile the whole lathe of a cylinder spot — barrel, back arris, proud bezel, reflector bore — as one
              profile; `BarrelDrop` reads the same list to put the rim of a leaning barrel on the floor
Rise          the unit vector square to a tilted axis that points as near straight up as it can: where a
              yoke, a stem or a cast boss has to land on a barrel
Outline       winds a point list counter-clockwise before rounding it (see the closure note below)
```

`Parts/ContainerEngineering.py` carries the shared container vocabulary. A container is a big simple object made entirely of
details, and each of these is a detail that is wrong on most models of one:

```
CornerCasting the 178 x 162 x 118 block every corner is built around, with its oval aperture bored through.
              A corner casting modelled as a plain block is the clearest tell that a box was eyeballed
Beam          a rolled or folded member run along a heading from the centre of its section. `Bore` makes it
              a tube — the bottom rail a forklift pocket runs through, the header you can see daylight in
CorrugatedWall one continuous pressed sheet with trapezoidal corrugations. The pitch is what the eye reads
              the size of a box by; `Ribs=False` gives the flat skin of an insulated
              reefer wall, which has no press tool anywhere near it
BoredLug      the bracket a locking bar runs THROUGH. A bracket that merely touches the bar is a bracket
              the bar falls out of, and one drawn as a block with the bar inside it is two parts in one
              volume
Louvre        a vent pan standing proud of the sheet with its slats on a live array. It has to stand proud:
              a vent set flush into a corrugated wall has two 36 mm corrugations running through it
Section       the frame for extruding a member along a heading — and it switches its hint for an upright
              one, because a hint parallel to the member gives whatever the fallback picks, which is how
              four corner posts came out 20 mm wider than the container they hold up
```

The door end is where a container model is won or lost, and the hinge is a joint in two planes: the pin
stands on a blade welded to the post, the barrel is bored on the leaf and drops over it, and the two are
stacked in z rather than side by side — the gap between the knuckles is the only reason the castings are not
sharing a volume. The pin line also sits in FRONT of the leaf's own face, which is what lets the leaf reach
all the way to the post; pull it back into the leaf and either the hinge is buried in the door or there is a
60 mm slot down each side you can see the cargo through.

Two of those are about which way round a part is derived. A track head's tongue hangs PLUMB under its
adaptor and the barrel is hung off the end of it — derive the barrel's back face from where the tongue lands
on its crown, never the other way about, or the barrel's tilt walks the stem out from under the track. And a
luminaire whose lens sits on the upper surface of its own reflector is a plate with a lamp hidden behind it:
the opal has to reach the underside of the sheet it is let into, flush with it, or there is nothing to see
from the floor.

`Sleeve` is the one that matters most. A solid cylinder drawn over a tube is the single most common modelling
defect in a kit like this: it reads fine in a silhouette render and shows as a seam through the wall the moment
anything moves. Every collar, clamp and foot socket in the kit is bored.

Two solids that merely share space still read as two solids. Where one member becomes another — tube into
foot, blade into brace, housing into trunnion, ring into hinge knuckle — there is a `TaperCollar`,
`FilletRing` or `ChamferRing` carrying one section into the next, and the pieces either side of it are named
in the same `Part.Weld` group so the authored document unions them into one body. A seam with no transition
is the defect; a chamfer at the seam is the fix.

One rule has no helper to enforce it: **a fixture's seat must be measured ALONG the member it clamps, never
interpolated as a radius and a height separately.** The C-stand brace band was placed by lerping its radial
distance and its height independently; because the leg is a straight tube and that pair of lerps is not, the
band landed 7 mm off the centre line and hung under the leg with daylight through its bore. Take the member's
own direction and step along it from its root. For the same reason every `Sleeve` welded to a tube is bored a
few tenths UNDER the tube's radius: a clearance fit against a faceted tube shows a hairline of background
between the facets at close range.

Smooth transitions come from `Part.Loft`, which skins a solid through a stack of closed sections and emits a
real `Loft` step (`FeatureStepKind` 6, `Closed = true`) rather than faking the chamfer with a bevel texture. A
chamfered housing is four sections: a small one, the full one, the full one again, a small one.

## Rigs and clips

A robot that cannot move is a sculpture of a robot, and the same is true of an aeroplane and a crane. The
five machines in **Robotics**, the three in **Aircraft**, the nine in **Cranes**, the four in
**Automation**, the four in **Armour** and the three in **Ships** therefore declare a
kinematic chain alongside their geometry, in the same file, built from the same points the castings are built
from:

```python
Kit.Joint('Shoulder', Shoulder, (0.0, 1.0, 0.0), 'Waist', 'Revolute', (-90.0, 130.0), 'axis 2')
with Kit.On('Shoulder'):
    Barrel(Kit, 'Upper.Hub', 'RobotOrange', ...)      # every body added here rides that link

Weld = Kit.Motion('WeldSequence', 15.0, True, 'four spots down a flange')
Weld.Track('Shoulder', [(0.0, 12.0), (5.0, 0.0), (11.0, -8.0), (15.0, 12.0)])
```

The trick that keeps this simple is that **every joint is declared at zero in the pose the part is modelled
in**. A link's local frame then differs from the world frame by a translation only, so there are no bind
matrices anywhere: the GLB is written as one node per link, each holding its own bodies, each translated by
the offset from its parent's joint, and a consumer turns the node about the link's axis and everything below
it follows. `Rig=None` writes exactly the bytes it always did.

Node names do not survive the trip — three.js strips `:` and `.` out of every name it loads — so each link
node carries its joint in glTF `extras` (`Link`, `Kind`, `Axis` already rotated into the file's Y-up frame,
`Limits`), which arrives in the browser as `userData`. `Viewer.js` replays a clip from exactly that, and
`SmokeTest.mjs` runs the same replay under Node and checks every sampled pose against the envelope the build
measured. Tracks ease in and out of each key (`f²(3-2f)`) by default; clips may explicitly select
`Interpolation="Linear"` on a clip or an individual track for constant-speed mechanisms such as the fan
rotors. The viewer and baked glTF use the same interpolation choices.

Rigging also changes what a bounding box means, so the manifest now carries both. `Extent` is the envelope the
machine **sweeps** over all of its clips, which is the number a cell designer needs; `Rest` is the pose the
document, the GLB and the previews all hold. The build samples five frames of every clip and fails the part
if any of them drives through the floor — a boom that dips below `z = 0` at second seven is a fault you would
otherwise meet in the viewer.

`Kit.CheckRig()` runs with the document validation: every link's parent must exist, the chain must be acyclic,
every track must name a declared link, and no keyframe may sit past the clip's duration or outside the joint's
own limits.

## Building a robot so the joints are real

Audit output taught these the hard way, and they are the reason the five machines pass with no
interpenetration at all:

```
Face joints       every revolute joint is coaxial bosses on parent and child meeting across ~1 mm of air,
                  with the two links in different lanes across the axis. A barrel bored over a knuckle puts
                  the parent casting inside the child's bearing every single time
Lane staircase    each joint steps the lane sideways — base on the centreline, upper arm offset, forearm
                  stepped back — which is exactly what a real six-axis arm looks like end on
Limb()            a limb casting stops short of the next joint by radius + shell + clearance, because the
                  knuckle at its far end belongs to the NEXT link
RailShoe          a linear guide is an open C-section coming at the rail from the free side. A carriage
                  modelled as a bored sleeve around the rail reads as two parts in one place — and could
                  never have been assembled
Conduit           the dress pack. Leaving it off is the quickest way to make an arm look like a toy, and it
                  has to be clamped to something at both ends rather than floating alongside
Bristles          a wash brush is bands of short strips, each ring clocked off its neighbour. One circular
                  array of full-length flaps is a paddle wheel
```

## Checking how the solids sit together

A watertight solid in the right bounding box can still be wrong. `InspectKit.py` tessellates each solid on its
own and asks five questions about every pair that share space:

```
FLOATING          nothing within contact tolerance and the solid is off the part's own ground plane
BURIED            over 93 % of one solid lies inside another — geometry nobody will ever see
INTERPENETRATING  18-93 % both ways, between different materials — two solids sharing one volume
GRAZING           they touch, but only along a tangent line — the joint that holds nothing on
DETACHED GROUP    the touch graph has more than one connected component
```

```
python3 Automation/StudioKit/InspectKit.py [--only Name] [--contact 0.0015] [--poses 6]
```

**A rest-pose audit proves nothing about a machine that moves.** All four cranes scored zero at rest and
then tore themselves apart halfway through a clip: a telescoping jib sailed clean out of the section that
holds it, a rope sleeve swallowed the socket hanging under it, a corner flipper swung its heel back through
the beam it is bolted to, and a bogie wheel ran straight through the stiffener it was about to pass.
`--poses N` re-runs the whole pair test at N samples of every clip, applying the rig exactly as the
exporter does, and reports each sample separately. A fault can exist at one interior sample only, so sample
the inside of the clip, not just its ends. What came out of using it:

- **Size a telescope for FULL draw, not for what shows at rest.** A stage that leaves the mouth of the
  section around it is a detached group, and two stages that never touch are two islands — put real wear
  pads at the mouth, sized to the gap.
- **Nothing that moves may be drawn between two links.** Ropes and hydraulic cylinders are built as
  telescopes: the fat half on the parent, the thin half on the child, sliding on skins that touch. A
  cylinder is longer than its stroke — `case ≈ 2 × stroke + gland` has to fit between its own pins — and
  the clearance at the end of a rope is measured to the top of the **socket**, not to the end of the rope.
- **A turning fit has to stay a fit at every angle.** At 18 facets the radial gap between a shaft and its
  bore swings by more than a millimetre as the part rotates; `Turning()` cuts both halves at 32 and holds
  the fit. Bore every cheek plate to its own pin, or the plate swallows the pin and the contact is lost.
- **A sliding joint needs somewhere to go.** A leg that rises into a solid soleplate, a foot pad that rises
  into the bottom of its own case, a bolting flange drawn solid instead of as a ring — each reads perfectly
  at rest and shears through something at the top of the lift.
- **A wheel path is a no-build zone.** Diaphragm stiffeners spaced down a runway are exactly the things an
  end truck's wheels and axles drive through; stop them short of the running flange. The same goes for
  paint: a hazard band laid along a web is a decal drawn through every stiffener in the bay unless it is
  put in the gap between two of them.
- **Applied detail has to bite and be welded.** Chevrons, numerals, gussets and flashes float and island
  unless they lap their parent — about a millimetre — *and* share its weld group. Too much bite is as bad:
  sink a painted numeral half its own thickness and the centroid of every side wall ends up inside the
  plate, which reads as 98 % buried.
- **A contact that depends on where the facets land is not a contact.** A 16 mm axle passing through a
  30 mm cheek plate registered as a joint at rest and vanished at one steer angle out of five, because
  the test samples the posed triangles and a rotated cylinder lands its samples somewhere else — the
  wheel, its hub and its axle came away as a three-solid island. The fix is not a bigger tolerance: it
  is a bigger contact. Widen the hub until it fills the fork and the joint becomes two flat faces that
  are still flat at every angle.
- **A passing audit is not a correct machine.** Zero faults says the steel is connected, not that it is the
  right steel. Render it and look.

Two bodies that ride the same link are **not** one body to this tool: "one piece" means one caption is the
prefix of the other, or both name the same `Kit.Weld` group. Everything else that shares space is a fault,
which is the right default — it is how a ram ended up drawn through the lug carrying it — and it makes
`Kit.Weld` the honest fix for an overlap between two things that never move relative to each other. The
reverse also holds, and costs more: a weld does not put a body on the touch graph, geometry does. A bracket
has to physically lap onto the member it is bolted to, and lap into **material** — a bar run through the
hollow of a box section touches nothing, which is exactly what the pair test is written to catch.

Containment is measured from inward-offset face centroids, not vertices. Vertices are the obvious choice and
the wrong one: a part mounted flush has its whole mating face exactly on its neighbour's surface, where a ray
cast is a coin toss, and a fixed stride over a lathed ring (four vertices per segment) can land every sample
on the same face and call the ring 100 % buried. Stepping a face centroid along its own inward normal settles
both. The exit code is the fault count, so it drops straight into a check.

## Staying inside what the kernel will accept

`ValidateSolidArc.py` mirrors `SketcherDocumentCodec.cpp::DecodeSketcherDocument` and the replay rules in
`FeatureNetwork.cpp`, and the build fails if any document trips one:

- `Format` must be `Sketcher`; `FormatVersion` must not exceed 1; every step needs a unique non-empty `Label`.
- `Kind`, `Combination` and modifier `Kind` must stay inside their enumerations.
- Constraints and `Revolve.AxisIdentifier` must resolve — constraints reference a curve by **index**, a revolve
  axis references the curve **identifier**.
- Sketch planes must be orthonormal and **right-handed**; `Geometry.Frame` now raises on a mirrored basis,
  because SolidArc refuses those planes and the tessellator would invert the winding behind your back.
- Arcs must satisfy `|CS| = |CE|`; parameter values must sit inside `[Low, High]`.
- Appearance may only name a baked or procedural matcap the kernel knows.

Mesh-side invariants are checked too: all 5934 solids are closed — every directed edge has exactly one opposite —
so the meshes are safe for shadow volumes, physics hulls and boolean work.

That closure check earns its keep. `Geometry.RoundCorners` reads the sense each fillet must be swept in off the
winding of the point list it is given, so a clockwise outline comes back with every arc swept the long way round
its own circle. The tessellated loop then crosses itself, the ear clipper runs out of ears part way along and
emits fewer than `n - 2` triangles, and the extrusion ships with a hole in each cap — walls intact, silhouette
perfect, nothing else in the pipeline complaining. `Parts/Common.Outline` winds a point list counter-clockwise
before it rounds anything, which is why the fixtures close.

## Looking at it without a browser

`RenderPreview.py` is a software rasteriser — painter's algorithm, two-times supersampled, no GPU and no
image library — and it is the only way to see the kit from inside CI or a sandbox.

```
python3 Automation/StudioKit/RenderPreview.py [--only Name] [--width 1400] [--azimuth 52] [--elevation 14]
                                              [--focus 'Glob*'] [--pad 0.06] [--suffix .Hero]
                                              [--pose 'Boom Up'] [--time 12] [--sheet --columns 5]
```

`--focus` frames a close-up on the solids whose captions match the pattern, which is how you check a pin or a
port boss without re-rendering the whole machine, and `--suffix` keeps that scratch render out of the
committed preview it would otherwise overwrite.

**`--pose` and `--time` are not optional on anything rigged.** This tool used to render the rest pose and
nothing else, so a linkage could be audited clean through five poses, rendered, eyeballed, and shipped with
its rams visibly detached in every frame of the clip — the render showed the one pose where the error was
hidden. `--pose` takes a clip name or index and `--time` the seconds into it, both resolved the same way the
exporter resolves them, so what you are looking at is the rig and not an approximation of it. **A passing
audit does not mean the model looks right**: proportion, occlusion and whether a fitting reads as attached
are not topology, and the only instrument for them is a render of the pose you doubt.

## Browser viewer

`Tools/StudioKitViewer/` is a three.js page that reads the manifest and loads the generated `.glb` files, so you
can orbit the kit instead of squinting at stills.

```
python3 Tools/StudioKitViewer/Serve.py --port 8080
```

Part list down the side, turntable/wireframe/grid/shadow toggles, orthographic-ish Front/Side/Top presets, a
metric scale bar, and the part's live slider ranges in the corner. **Full kit** lays them all on a grid — the
tally comes from the manifest, so adding a part needs no edit here. Arrow keys step through parts, `W` toggles
wireframe, space toggles the turntable.

Load a rigged part and a motion panel appears under the view: one button per clip, a scrubbable timeline and
the clip's note. It turns the GLB's own link nodes, so what you are watching is the published mesh moving on
the joints the document declares — not a second, animated copy of the geometry. `P` plays or pauses.

three.js r169 is vendored into `Tools/StudioKitViewer/vendor/three/` (module build plus GLTFLoader,
OrbitControls and RoomEnvironment) so the page needs no CDN and works offline. `SmokeTest.mjs` runs the same
vendored `GLTFLoader` under Node and checks every mesh against the manifest — triangle counts, bounding boxes,
index ranges, material count, the floor contract, one node per declared link, and every clip replayed frame by
frame against the envelope the build swept:

```
node --import ./RegisterResolver.mjs SmokeTest.mjs      # from Tools/StudioKitViewer/
```

## Editing

Each part declares 2–4 named sliders (`Fresnel.StandHeight`, `Softbox.MouthRadius`, `Apple.Length`, …) that are
bound into the sketch constraints rather than baked into coordinates, so dragging them in SolidArc regenerates
the body properly. Change a default in `Parts/`, re-run the build, and the document, the meshes and the preview
all move together.

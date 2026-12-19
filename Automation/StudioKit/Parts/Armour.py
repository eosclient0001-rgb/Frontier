#======================================================================================================================
#                                                       ARMOUR.PY
#======================================================================================================================
# 🧩 Tracked armour in desert tan: a bolt-on track unit and three fighting vehicles, all standing on the same
#    running gear out of Tracks.py. Hull and turret are drawn here; everything below the sponson is a call.

import math

from Assembly import Part, RoundedRectangle
from Geometry import Add, FloorFrame, FrameAt, Normalize, PolygonLoop, Scale, Subtract, UprightFrame
from Parts.Common import Beam, Gusset, Knee
from Parts.Robots import Barrel, BoltRing, Casting, Conduit, Shaft, Slab, Spindle
from Parts.Tracks import (Chain, Clear, Dark, Facets, Fender, Grease, Pad, ReturnRoller, RoadWheel,
                          RunningGear, Skirt, Slack, Slip, Sprocket, Steel, TrackBelt)

Sand = 'DesertSand'
Shade = 'DesertShadow'
Rubber = 'GripRubber'
Lamp = 'LampEmissive'
Glass = 'SensorGlass'
Lens = 'SensorGlass'


#----------------------------------------------------------------------------------------------------------------------
#                                                   VEHICLE FITTINGS
#----------------------------------------------------------------------------------------------------------------------


def Cupola(Kit, Caption, Centre, Radius, Rise=0.110, Material=Sand, Scopes=5):
    """A hatch ring with its periscope blocks — the lid itself belongs to whatever link opens it."""
    Barrel(Kit, '%s.Ring' % Caption, Material, (Centre[0], Centre[1], Centre[2] + 0.5 * Rise),
           (0.0, 0.0, 1.0), Radius, Rise, Bore=Radius - 0.070, Segments=20)
    if Scopes < 1:
        return None
    Block = Slab(Kit, '%s.Scope' % Caption, Dark, (Centre[0] + Radius - 0.028, Centre[1],
                 Centre[2] + Rise - 0.034), 0.070, 0.110, 0.068, 0.010)
    return Kit.Radial(Block, Scopes, Centre, (0.0, 0.0, 1.0), 1.75 * math.pi)


def HatchLid(Kit, Caption, Hinge, Radius, Material=Sand):
    """📝 The lid, drawn about its own hinge so the joint that opens it is a hinge and not a lift.

       Its leading edge stops 4 mm short of the hinge axis. Anything forward of the axis swings DOWN as the
       lid comes up, and on a hatch that means the front lip of the lid grinding into the ring it just left."""
    Barrel(Kit, '%s.Lid' % Caption, Material, (Hinge[0] - Radius + 0.040, Hinge[1], Hinge[2]),
           (0.0, 0.0, 1.0), Radius - 0.044, 0.056, Segments=20)
    return Barrel(Kit, '%s.Grip' % Caption, Dark,
                  (Hinge[0] - 2.0 * Radius + 0.140, Hinge[1], Hinge[2] + 0.044), (0.0, 0.0, 1.0),
                  0.030, 0.040, Segments=12)


def GunTube(Kit, Caption, Breech, Reach, Calibre, Sleeve=True, Brake=False, Material=Steel):
    """📝 A gun barrel is three diameters, not one: chamber, thermal sleeve, and the muzzle beyond it.

       The bore evacuator two thirds out is the detail that dates a tank to after about 1950, and a tube
       drawn as a plain cylinder reads as a pipe no matter how long it is."""
    Kit.Cylinder('%s.Tube' % Caption, Material, Spindle(Breech, (1.0, 0.0, 0.0)), Calibre, Reach,
                 Segments=20)
    if Sleeve:
        Barrel(Kit, '%s.Sleeve' % Caption, Shade, (Breech[0] + 0.34 * Reach, Breech[1], Breech[2]),
               (1.0, 0.0, 0.0), Calibre + 0.034, 0.60 * Reach, Segments=20)
        Barrel(Kit, '%s.Fume' % Caption, Shade, (Breech[0] + 0.62 * Reach, Breech[1], Breech[2]),
               (1.0, 0.0, 0.0), Calibre + 0.098, 0.300, Segments=20)
    if Brake:
        Barrel(Kit, '%s.Brake' % Caption, Material, (Breech[0] + Reach - 0.110, Breech[1], Breech[2]),
               (1.0, 0.0, 0.0), Calibre + 0.060, 0.220, Bore=Calibre - 0.014, Segments=18)
    return Barrel(Kit, '%s.Collar' % Caption, Material, (Breech[0] + 0.040, Breech[1], Breech[2]),
                  (1.0, 0.0, 0.0), Calibre + 0.070, 0.140, Segments=20)


def StowageBin(Kit, Caption, Centre, Width, Depth, Height, Material=Shade):
    """A sheet bin with its strap — the thing that makes a tank look used rather than drawn."""
    Slab(Kit, '%s.Box' % Caption, Material, Centre, Width, Depth, Height, 0.016)
    Strap = Slab(Kit, '%s.Strap' % Caption, Dark, (Centre[0] - 0.25 * Width, Centre[1],
                 Centre[2] + 0.5 * Height - 0.008), 0.040, Depth + 0.014, 0.030, 0.006)
    return Kit.Linear(Strap, 2, (1.0, 0.0, 0.0), 0.5 * Width)


def Headlamp(Kit, Caption, Centre, Facing, Radius=0.082):
    """A guarded headlamp: the guard is what survives the first tree."""
    Unit = Normalize(Facing)
    Barrel(Kit, '%s.Pot' % Caption, Dark, Centre, Unit, Radius, 0.090, Segments=16)
    Barrel(Kit, '%s.Lens' % Caption, Lamp, Add(Centre, Scale(Unit, 0.052)), Unit, Radius - 0.014,
           0.022, Segments=16)
    Guard = Slab(Kit, '%s.Guard' % Caption, Dark, Add(Centre, Scale(Unit, 0.062)), 0.026,
                 2.0 * Radius + 0.030, 0.020, 0.006, Hint=Unit)
    return Kit.Radial(Guard, 2, Centre, Unit, math.pi)


def Antenna(Kit, Caption, Base, Height, Material=Dark):
    """A whip in its mount, leaning back the way a stowed aerial does."""
    Barrel(Kit, '%s.Mount' % Caption, Material, (Base[0], Base[1], Base[2] + 0.040),
           (0.0, 0.0, 1.0), 0.046, 0.080, Segments=14)
    Lean = Normalize((0.30, 0.0, 1.0))
    return Kit.Cylinder('%s.Whip' % Caption, Material,
                        Spindle((Base[0], Base[1], Base[2] + 0.070), Lean), 0.011, Height, Segments=8)


def GrabRail(Kit, Caption, Spot, Lane, Base, Length_, Height=0.070, Material=Dark):
    """A welded grab rail, drawn as the staple it is. Both feet start on the plate it is welded to."""
    return Kit.Pipe('%s' % Caption, Material,
                    [(Spot - 0.5 * Length_, Lane, Base), (Spot - 0.5 * Length_, Lane, Base + Height),
                     (Spot + 0.5 * Length_, Lane, Base + Height),
                     (Spot + 0.5 * Length_, Lane, Base)], 0.013, Segments=8)


def Periscope(Kit, Caption, Centre, Width=0.120, Material=Dark):
    """A vision block in its armoured hood."""
    Slab(Kit, '%s.Hood' % Caption, Material, Centre, 0.090, Width, 0.054, 0.010)
    return Slab(Kit, '%s.Glass' % Caption, Glass, (Centre[0] - 0.038, Centre[1], Centre[2] + 0.004),
                0.020, Width - 0.034, 0.030, 0.004)


#======================================================================================================================
#                                              PART 1 — BOLT-ON TRACK UNIT
#======================================================================================================================


def BuildTrackUnit():
    """📝 One side of running gear as a part in its own right: four road wheels on torsion arms, a drive
       sprocket, an adjustable idler and two return rollers, all hung off one hull-side plate you can bolt a
       chassis to.

       This is the department's test piece as much as its component. Every tank below is this geometry with
       different numbers, so if the chain wraps, the wheels clear it and the arms travel without driving a
       wheel through it here, they do it everywhere."""
    Kit = Part(
        'TrackUnit',
        'Modular Track Unit',
        'Bolt-on tracked running gear · 4.0 m over a 500 mm belt · four torsion-arm road wheels, drive '
        'sprocket, adjustable idler and two return rollers on a bolted hull-side plate · every wheel '
        'turns, every arm travels',
        'A single tracked running gear unit on a workshop floor, sand-coloured mounting plate over dark '
        'steel track links, rubber-tyred road wheels on torsion arms.')

    Radius, Width = 0.280, 0.500
    Front, Rear = 0.420, 3.420
    Wheels = [0.950, 1.600, 2.240, 2.890]
    Gear = RunningGear(Kit, 'Unit', 1.0, 0.0, Front, Rear, Radius, Width, Wheels, 0.230,
                       Rollers=(1.275, 2.565), Pitch=0.150, Bump=7.0, Reach=0.280)

    #-- 📝 The hull-side plate: the only reason this is a part and not an assembly. Everything inboard —
    #   both final drives, both roller brackets, all four torsion bars — was drawn to end exactly on its
    #   outer face, so the plate is what turns nine separate mechanisms into one island.
    Wall, Crown = Gear['Wall'], Gear['Crown']
    Span = Rear - Front + 0.360
    Slab(Kit, 'Frame.Plate', Sand, (0.5 * (Front + Rear), Wall - 0.020, 0.5 * (0.090 + Crown + 0.086)),
         Span, 0.040, Crown - 0.004, 0.012)
    #-- 📝 The fender lands ON the track guard, not 20 mm over it. The guard is already touching the chain,
    #   so that one flush joint is what carries the whole belt into the same island as the plate.
    Deck = Crown + 0.074
    Slab(Kit, 'Frame.Deck', Sand, (0.5 * (Front + Rear), 0.5 * (Wall - 0.040 + 0.330), Deck + 0.020),
         Span, 0.370 + abs(Wall), 0.040, 0.010)
    Rib = Slab(Kit, 'Frame.Rib', Shade, (Front + 0.300, 0.205, Deck - 0.020), 0.120, 0.210, 0.040, 0.008)
    Kit.Linear(Rib, 5, (1.0, 0.0, 0.0), 0.600)
    for Index, Spot in enumerate((0.720, 1.620, 2.520, 3.120)):
        BoltRing(Kit, 'Frame.Bolt%d' % (Index + 1), Grease, (Spot, Wall - 0.040, 0.300),
                 (0.0, -1.0, 0.0), 0.150, 6)
    Skirt(Kit, 'Frame.Skirt', 0.290, Front + 0.060, Rear - 0.060, Deck, 0.170, 4)
    Kit.Weld('Frame.*', '%s.*' % Gear['Guard'])

    Roll = Kit.Motion('Run the Track', 10.0, True, 'every wheel turning as the unit runs forward')
    Rough = Kit.Motion('Rough Ground', 8.0, True, 'the arms working, which is what a torsion bar is for')
    for Name in Gear['Spins']:
        Roll.Track(Name, [(0.0, 0.0), (10.0, 360.0)])
        Rough.Track(Name, [(0.0, 0.0), (8.0, 220.0)])
    for Index, Name in enumerate(Gear['Arms']):
        Lag = 0.9 * Index
        Rough.Track(Name, [(0.0, 0.0), (0.6 + Lag, 0.0), (1.8 + Lag, 7.0), (3.0 + Lag, 0.0),
                           (8.0, 0.0)])

    Kit.Note('The belt stands on z = 0 and everything else is measured off it: end axles at radius plus '
             'link thickness, road wheels three millimetres clear of the chain so a turning wheel can '
             'never bite it, return rollers in the gaps between road wheels rather than over them.')
    return Kit


def TankHull(Kit, Caption, Tail, Nose, Floor, Shelf, Roof, Half, Tub, Rake, Chin=0.300,
             Material=Sand):
    """📝 A hull in two sweeps: the tub that runs between the tracks, and the sponson that overhangs them.

       Both are one profile swept across the vehicle, which is the only honest way to draw armour — a tank
       hull IS a constant section with a sloped nose, and building it out of boxes gives you a stack of
       boxes. The tub's sides are the planes the running gear was drawn to land on, so `Tub` must be the
       same number the suspension was given as its hull wall.

       The tub stands 10 mm into the sponson. Butt them exactly and the auditor is right to call a hull in
       two pieces two pieces; the overlap is inside one weld group and costs nothing."""
    Lower = PolygonLoop([(Tail, Floor), (Nose - Chin, Floor), (Nose, Shelf + 0.010),
                         (Tail, Shelf + 0.010)])
    Kit.Profile('%s.Tub' % Caption, Material, UprightFrame((0.0, Tub, 0.0)), Lower, 2.0 * Tub)
    Upper = PolygonLoop([(Tail, Shelf), (Nose, Shelf), (Nose - Rake, Roof), (Tail, Roof)])
    return Kit.Profile('%s.Deck' % Caption, Material, UprightFrame((0.0, Half, 0.0)), Upper, 2.0 * Half)


def TurretShell(Kit, Caption, Ring, Plan, Tall, Draw, Material=Sand):
    """A turret lofted from a plan to a smaller copy of itself, so every face slopes. `Draw` is how much
       the roof pulls in: 0.80 gives about twenty degrees of slope all the way round."""
    Roof = [(U * Draw, V * Draw) for U, V in Plan]
    return Kit.Loft('%s.Shell' % Caption, Material, FloorFrame(Ring),
                    [(PolygonLoop(Plan), 0.0), (PolygonLoop(Roof), Tall)])


def TurretFace(Ring, Plan, Tall, Draw, Height):
    """Where the front of that loft actually is at a given height — needed before anything can be hung on
       it, because the face leans back as it rises and a trunnion set to the base plan ends up inside."""
    Scale_ = 1.0 - (1.0 - Draw) * (Height - Ring[2]) / Tall
    Nose = max(U for U, _V in Plan)
    return Ring[0] + Nose * Scale_, Nose * (1.0 - Draw) / Tall


def GunMount(Kit, Caption, Joint, Parent, Face, Slope, Gun, Calibre, Reach, Shield=0.400, Ears=0.560,
             Limits=(-9.0, 20.0)):
    """📝 An external mantlet: two trunnion arms off the turret face, a pin through both, and the gun hung
       on it. Returns the trunnion point.

       The elevation axis has to stand far enough in front of the turret that the round shield clears the
       sloped face through its whole swing. That distance is not the shield radius — it is the radius times
       sqrt(1 + slope squared), because the face leans away as it rises and the worst contact is off to one
       side of the axis, not straight back along it.

       Everything the gun carries near the turret is either coaxial with the trunnion (the shield, which
       therefore occupies the same volume at every elevation) or far enough forward to swing clear. The pin
       runs in bored bosses, which is what keeps gun and turret touching at all angles: a gun whose only
       link to the turret is a joint is, to the auditor, a gun lying in mid air."""
    Stand = Shield * math.sqrt(1.0 + Slope * Slope) + 0.040
    Trunnion = (Face + Stand, 0.0, Gun)
    #-- every size here is a fraction of the shield, so one mantlet serves a 125 mm gun and a 30 mm cannon.
    #   The arms stop a quarter of a shield short of the axis: that is wide enough for the pin to stand
    #   clear of them and narrow enough that the boss still bites into the arm it is carried on.
    Back, Stem = 0.25 * Shield, 0.15 * Shield
    Long, High, Fat = Shield + 0.200, 1.1 * Shield, 0.33 * Shield
    Arm = Slab(Kit, '%s.Arm' % Caption, Sand, (Trunnion[0] - Back - 0.5 * Long, Ears, Gun), Long,
               max(0.040, Back), High, 0.014)
    Kit.Linear(Arm, 2, (0.0, -1.0, 0.0), 2.0 * Ears)
    Boss = Barrel(Kit, '%s.Boss' % Caption, Steel, (Trunnion[0], Ears, Gun), (0.0, 1.0, 0.0), Fat,
                  max(0.050, Back + 0.030), Bore=Clear(Stem), Segments=18)
    Kit.Linear(Boss, 2, (0.0, -1.0, 0.0), 2.0 * Ears)

    Kit.Joint(Joint, Trunnion, (0.0, -1.0, 0.0), Parent, 'Revolute', Limits,
              'gun elevation, positive upward')
    with Kit.On(Joint):
        Shaft(Kit, '%s.Pin' % Joint, Steel, (Trunnion[0], -Ears - 0.080, Gun), (0.0, 1.0, 0.0), Stem,
              2.0 * Ears + 0.160)
        Barrel(Kit, '%s.Shield' % Joint, Sand, Trunnion, (0.0, 1.0, 0.0), Shield, 2.0 * Ears - 0.240,
               Segments=22)
        GunTube(Kit, Joint, (Trunnion[0] + 0.75 * Shield, 0.0, Gun), Reach, Calibre,
                Brake=0.040 <= Calibre <= 0.060)
        Kit.Weld('%s.*' % Joint)
    return Trunnion


def HingedHatch(Kit, Caption, Joint, Parent, Centre, Radius, Rise=0.100, Swing=72.0, Scopes=5,
                Material=Sand):
    """📝 A crew hatch that stays attached while it is open.

       The lid's leading edge is put exactly on the hinge axis, so nothing sits forward of the pin to dip
       into the ring as the lid comes up, and the knuckle is bored over a pin carried by two ears on the
       ring. That bore is the contact: at seventy degrees open the lid touches nothing else in the
       vehicle, and a lid attached by nothing but a joint is a lid the auditor reports floating."""
    Cupola(Kit, '%s' % Caption, Centre, Radius, Rise, Material, Scopes)
    Top = Centre[2] + Rise
    Axis = (Centre[0] + Radius - 0.040, Centre[1], Top + 0.028)
    #-- 📝 The ears run all the way down to the deck. Carried on the ring instead, they stand outside its
    #   rim with nothing under them, and the moment the lid lifts off the ring the whole hinge — ears, pins,
    #   knuckle and lid — becomes an island floating above the roof.
    Grip, Stand = 0.5 * Radius + 0.060, Rise + 0.056
    Ear = Slab(Kit, '%s.Ear' % Caption, Dark, (Axis[0], Centre[1] - Grip, Centre[2] + 0.5 * Stand),
               0.052, 0.040, Stand, 0.008)
    Kit.Linear(Ear, 2, (0.0, 1.0, 0.0), 2.0 * Grip)
    #-- 📝 Two stub pins, not one through pin. The knuckle is bored and the lid is not, so a pin run the
    #   whole width crosses the lid's own disc near the rim and reports as a pin driven through the hatch.
    for Index, Side in ((1, 1.0), (2, -1.0)):
        Shaft(Kit, '%s.Pin%d' % (Caption, Index), Steel, (Axis[0], Centre[1] + Side * (Grip + 0.040),
              Axis[2]), (0.0, -Side, 0.0), 0.010, 0.100)

    Kit.Joint(Joint, Axis, (0.0, 1.0, 0.0), Parent, 'Revolute', (0.0, Swing), 'a crew hatch')
    with Kit.On(Joint):
        HatchLid(Kit, Joint, Axis, Radius, Material)
        Barrel(Kit, '%s.Knuckle' % Joint, Dark, Axis, (0.0, 1.0, 0.0), 0.026, Radius + 0.060,
               Bore=Clear(0.010), Segments=14)
        Kit.Weld('%s.*' % Joint)
    return Joint


def SmokeBank(Kit, Caption, Spot, Lane, Height, Tubes=4, Material=Dark):
    """A bank of smoke grenade dischargers on the turret cheek."""
    Slab(Kit, '%s.Plate' % Caption, Material, (Spot, Lane, Height), 0.060, 0.300, 0.190, 0.010)
    Tube = Barrel(Kit, '%s.Tube' % Caption, Material, (Spot + 0.110, Lane - 0.105, Height + 0.046),
                  (1.0, 0.0, 0.0), 0.046, 0.180, Bore=0.036, Segments=12)
    Pair = Kit.Linear(Tube, 2, (0.0, 1.0, 0.0), 0.210)
    return Kit.Linear(Pair, Tubes // 2, (0.0, 0.0, -1.0), 0.092)


def TrackRig(Kit, Gear, Spin, Work, Bump, Lag=0.8):
    """Wire one side's joints into the two clips every vehicle in this department carries."""
    for Name in Gear['Spins']:
        Spin.Track(Name, [(0.0, 0.0), (Spin.Duration, 360.0)])
        Work.Track(Name, [(0.0, 0.0), (Work.Duration, 0.42 * 360.0)])
    for Index, Name in enumerate(Gear['Arms']):
        Start = Lag * Index
        Work.Track(Name, [(0.0, 0.0), (0.5 + Start, 0.0), (1.5 + Start, Bump), (2.6 + Start, 0.0),
                          (Work.Duration, 0.0)])


#======================================================================================================================
#                                              PART 2 — MAIN BATTLE TANK
#======================================================================================================================


def BuildMainBattleTank():
    """📝 A 60-tonne main battle tank: six road wheels a side on torsion bars, a rear drive sprocket, a
       lofted turret with an external mantlet, and a 125 mm gun that elevates on a real pin.

       The vehicle faces +x. Everything below the sponson comes out of Tracks.py, so the hull only has to
       agree with two numbers — the wall plane the suspension lands on, and the crown the fenders clear."""
    Kit = Part(
        'MainBattleTank',
        'Main Battle Tank',
        'Modern MBT · 9.1 m over the gun, 7.0 m hull, 3.66 m wide · six torsion-arm road wheels a side, '
        'rear drive sprockets, traversing turret with an external mantlet, elevating 125 mm gun and three '
        'opening hatches · desert tan',
        'A modern main battle tank in desert tan standing on a studio floor, long sloped glacis, '
        'faceted turret, gun level, hatches shut.')

    Lane, Width, Spine = 1.520, 0.620, 0.420
    Radius, Thick = 0.420, 0.038
    Tail, Nose = 0.100, 7.100
    Low, High = 0.620, 6.500
    Wheels = [1.460, 2.300, 3.140, 3.980, 4.820, 5.660]
    Gears = []
    for Caption, Side in (('Left', 1.0), ('Right', -1.0)):
        Gears.append(RunningGear(Kit, Caption, Side, Side * Lane, Low, High, Radius, Width, Wheels,
                                 0.400, Pitch=0.168, Thick=Thick, Bump=7.0, Reach=0.420, Rise=0.120,
                                 Teeth=13, Spine=Spine, Drive='Low'))
    Wall, Crown = Lane - Spine, Gears[0]['Crown']
    Shelf = Crown + Thick + 0.040
    Floor, Roof, Half, Rake = 0.380, 1.320, 1.830, 1.100
    TankHull(Kit, 'Hull', Tail, Nose, Floor, Shelf, Roof, Half, Wall, Rake, 0.340)

    #-- the deck behind the turret: grilles, exhaust, and the bins that make a tank look crewed
    Grille = Slab(Kit, 'Hull.Grille', Dark, (0.420, 0.000, Roof + 0.010), 0.230, 2.200, 0.040, 0.010)
    Kit.Linear(Grille, 4, (1.0, 0.0, 0.0), 0.300)
    Barrel(Kit, 'Hull.Exhaust', Grease, (Tail + 0.120, -1.220, Roof - 0.140), (1.0, 0.0, 0.0), 0.150,
           0.260, Bore=0.112, Segments=18)
    for Index, Side in ((1, 1.0), (2, -1.0)):
        StowageBin(Kit, 'Hull.Bin%d' % Index, (1.900, Side * 1.600, Roof + 0.170), 1.100, 0.420, 0.340)
        #-- 📝 The lamps stand on a post on the flat roof rather than on the glacis. A fitting half sunk in
        #   a big sloped plate has no vertex anywhere near that plate's skin, and the auditor — rightly —
        #   cannot tell it from a lamp hanging in the air in front of the tank.
        Slab(Kit, 'Hull.Post%d' % Index, Sand, (5.900, Side * 1.560, Roof + 0.130), 0.040, 0.240,
             0.260, 0.008)
        Headlamp(Kit, 'Hull.Lamp%d' % Index, (5.965, Side * 1.560, Roof + 0.130), (1.0, 0.0, 0.0))
        GrabRail(Kit, 'Hull.Rail%d' % Index, 4.900, Side * 1.700, Roof, 0.620)
        Periscope(Kit, 'Hull.Vision%d' % Index, (5.740, Side * 0.300, Roof + 0.027), 0.180)

    #-- the turret: a loft, an external mantlet, and the two hatches on top of it
    Ring = (3.700, 0.000, Roof)
    Plan = [(1.55, -0.60), (1.55, 0.60), (1.05, 1.28), (-1.20, 1.30), (-1.36, 0.92), (-1.36, -0.92),
            (-1.20, -1.30), (1.05, -1.28)]
    Tall, Draw, Gun = 1.000, 0.80, 1.900
    Kit.Joint('Turret', Ring, (0.0, 0.0, 1.0), None, 'Revolute', (-360.0, 360.0), 'turret traverse')
    with Kit.On('Turret'):
        TurretShell(Kit, 'Turret', Ring, Plan, Tall, Draw)
        Face, Slope = TurretFace(Ring, Plan, Tall, Draw, Gun)
        GunMount(Kit, 'Turret', 'Gun', 'Turret', Face, Slope, Gun, 0.070, 3.400, 0.320, 0.560)
        for Index, Side in ((1, 1.0), (2, -1.0)):
            SmokeBank(Kit, 'Turret.Smoke%d' % Index, Ring[0] + 0.640, Side * 1.080, Gun + 0.320)
            Antenna(Kit, 'Turret.Aerial%d' % Index, (Ring[0] - 0.900, Side * 0.840, Ring[2] + Tall),
                    0.980)
        StowageBin(Kit, 'Turret.Bin', (Ring[0] - 0.800, 0.000, Ring[2] + Tall + 0.150), 0.400, 1.300,
                   0.300)
        HingedHatch(Kit, 'Turret.Cmd', 'Commander', 'Turret',
                    (Ring[0] - 0.250, 0.640, Ring[2] + Tall), 0.330, 0.110, 74.0)
        HingedHatch(Kit, 'Turret.Loader', 'Loader', 'Turret',
                    (Ring[0] - 0.250, -0.680, Ring[2] + Tall), 0.290, 0.090, 68.0, Scopes=0)
        Kit.Weld('Turret.*')
    #-- 📝 The driver sits off the centreline because the gun does not: a 400 mm mantlet on an axis 580 mm
    #   over the roof sweeps the whole width of the hull nose, and a hatch under it can be shut or it can
    #   be a hatch, but not both.
    HingedHatch(Kit, 'Hull.Driver', 'Driver', None, (5.740, -0.760, Roof), 0.240, 0.070, 62.0)
    Kit.Weld('Hull.*', 'LeftGuard.*', 'RightGuard.*')

    Spin = Kit.Motion('Run the Track', 10.0, True, 'rolling forward: every wheel and both sprockets')
    Work = Kit.Motion('Rough Ground', 9.0, True, 'the torsion bars working one wheel station at a time')
    Fight = Kit.Motion('Engage a Target', 12.0, True, 'traverse left, lay the gun, elevate and come back')
    Crew = Kit.Motion('Crew Up', 6.0, False, 'all three hatches opening')
    for Gear in Gears:
        TrackRig(Kit, Gear, Spin, Work, 7.0)
    Fight.Track('Turret', [(0.0, 0.0), (3.0, -46.0), (7.0, -46.0), (10.5, 0.0), (12.0, 0.0)])
    Fight.Track('Gun', [(0.0, 0.0), (2.0, 0.0), (4.5, 14.0), (6.5, 14.0), (8.5, -6.0), (11.0, 0.0),
                        (12.0, 0.0)])
    for Name, Swing in (('Commander', 74.0), ('Loader', 68.0), ('Driver', 62.0)):
        Crew.Track(Name, [(0.0, 0.0), (1.0, 0.0), (3.4, Swing), (6.0, Swing)])

    Kit.Note('Hull wall planes at y = ±%.3f m are what the running gear was drawn to land on; the fenders '
             'sit on the track guards at z = %.3f m. Move either and the suspension has to move with it.'
             % (Wall, Shelf))
    return Kit


def DropRamp(Kit, Caption, Joint, Parent, Face, Lane, Base, Width, Drop, Swing=112.0, Material=Sand):
    """📝 The rear ramp of a troop compartment, hinged along the bottom of the back plate.

       The hinge line sits 40 mm BELOW the ramp's bottom edge with a knuckle bridging the gap, which is the
       only way the pins can be clear of the ramp itself: a pin on the ramp's own bottom edge runs inside
       the plate it is supposed to be holding up. Shut, the ramp lies flat against the back plate; open, it
       hangs on the bored knuckle, which is what keeps it part of the vehicle."""
    #-- the hinge stands 90 mm proud of the back plate: a knuckle on the plate itself is inside the hull.
    Axis = (Face - 0.090, Lane, Base)
    Reach = 0.5 * Width + 0.050
    Ear = Slab(Kit, '%s.Ear' % Caption, Dark, (Face - 0.045, Lane - Reach, Base), 0.110, 0.040, 0.120,
               0.010)
    Kit.Linear(Ear, 2, (0.0, 1.0, 0.0), 2.0 * Reach)
    for Index, Side in ((1, 1.0), (2, -1.0)):
        Shaft(Kit, '%s.Pin%d' % (Caption, Index), Steel, (Axis[0], Lane + Side * (Reach + 0.040),
              Base), (0.0, -Side, 0.0), 0.012, 0.160)

    Kit.Joint(Joint, Axis, (0.0, -1.0, 0.0), Parent, 'Revolute', (0.0, Swing), 'the rear ramp')
    with Kit.On(Joint):
        Slab(Kit, '%s.Leaf' % Joint, Material, (Face - 0.030, Lane, Base + 0.040 + 0.5 * Drop), 0.060,
             Width, Drop, 0.012)
        Barrel(Kit, '%s.Knuckle' % Joint, Dark, Axis, (0.0, 1.0, 0.0), 0.060, Width - 0.020,
               Bore=Clear(0.012), Segments=16)
        Slab(Kit, '%s.Cleat' % Joint, Dark, (Face - 0.064, Lane, Base + 0.040 + 0.78 * Drop), 0.016,
             Width - 0.200, 0.050, 0.008)
        Kit.Weld('%s.*' % Joint)
    return Joint


#======================================================================================================================
#                                              PART 3 — TRACKED IFV
#======================================================================================================================


def BuildTrackedIfv():
    """📝 A tracked infantry fighting vehicle: front drive sprockets, six road wheels and three return
       rollers a side, a two-man turret with an autocannon and missile box, and a rear ramp that drops.

       The running gear is the same module as the tank's with smaller numbers and the drive moved to the
       other end — which is the whole point of writing it once."""
    Kit = Part(
        'TrackedIfv',
        'Tracked Infantry Fighting Vehicle',
        'Modern tracked IFV · 6.2 m hull, 3.30 m wide, 6.8 m over the gun · front drive sprockets, six '
        'road wheels and three return rollers a side, traversing turret with a 30 mm cannon and missile '
        'box, dropping rear ramp and three hatches · desert tan',
        'A modern tracked infantry fighting vehicle in desert tan on a studio floor, boxy hull with '
        'sloped glacis, small turret with an autocannon, rear ramp closed.')

    Lane, Width, Spine = 1.380, 0.500, 0.400
    Radius, Thick = 0.320, 0.034
    Tail, Nose = 0.100, 6.300
    Low, High = 0.520, 5.260
    Wheels = [1.110, 1.810, 2.510, 3.210, 3.910, 4.610]
    Gears = []
    for Caption, Side in (('Left', 1.0), ('Right', -1.0)):
        Gears.append(RunningGear(Kit, Caption, Side, Side * Lane, Low, High, Radius, Width, Wheels,
                                 0.250, Rollers=(1.460, 2.860, 4.260), Pitch=0.148, Thick=Thick,
                                 Bump=7.0, Reach=0.320, Rise=0.140, Teeth=12, Spine=Spine,
                                 Roller=0.110))
    Wall, Crown = Lane - Spine, Gears[0]['Crown']
    Shelf = Crown + Thick + 0.040
    Floor, Roof, Half, Rake = 0.360, 1.240, 1.650, 0.800
    TankHull(Kit, 'Hull', Tail, Nose, Floor, Shelf, Roof, Half, Wall, Rake, 0.280)

    DropRamp(Kit, 'Hull.Hinge', 'Ramp', None, Tail, 0.000, Floor + 0.090, 1.480, 0.760, 112.0)
    Barrel(Kit, 'Hull.Exhaust', Grease, (4.900, 1.420, Roof + 0.130), (1.0, 0.0, 0.0), 0.130,
           0.520, Bore=0.098, Segments=18)
    Grille = Slab(Kit, 'Hull.Grille', Dark, (4.700, 0.700, Roof + 0.010), 0.200, 0.900, 0.040, 0.010)
    Kit.Linear(Grille, 3, (1.0, 0.0, 0.0), 0.230)
    for Index, Side in ((1, 1.0), (2, -1.0)):
        StowageBin(Kit, 'Hull.Bin%d' % Index, (1.300, Side * 1.300, Roof + 0.160), 1.200, 0.400, 0.320)
        Slab(Kit, 'Hull.Post%d' % Index, Sand, (5.400, Side * 1.340, Roof + 0.120), 0.040,
             0.220, 0.240, 0.008)
        Headlamp(Kit, 'Hull.Lamp%d' % Index, (5.465, Side * 1.340, Roof + 0.120), (1.0, 0.0, 0.0),
                 0.070)
        GrabRail(Kit, 'Hull.Rail%d' % Index, 0.760, Side * 1.580, Roof, 0.560)
        Periscope(Kit, 'Hull.Vision%d' % Index, (5.400, Side * 0.300, Roof + 0.027), 0.160)
    HingedHatch(Kit, 'Hull.Driver', 'Driver', None, (4.900, -0.620, Roof), 0.250, 0.070, 66.0,
                Scopes=0)
    HingedHatch(Kit, 'Hull.Troop', 'Troop', None, (1.160, 0.560, Roof), 0.290, 0.080, 80.0, Scopes=0)

    #-- a small turret: the same loft and the same mantlet, a third of the size
    #-- 📝 The ring goes where the turret's SWEEP fits, not where the turret fits: the back corners are
    #   1.07 m from the centre, so everything on the roof stands outside a 2.14 m circle.
    Ring = (3.400, 0.000, Roof)
    Plan = [(0.80, -0.42), (0.80, 0.42), (0.52, 0.78), (-0.72, 0.80), (-0.84, 0.52), (-0.84, -0.52),
            (-0.72, -0.80), (0.52, -0.78)]
    Tall, Draw, Gun = 0.560, 0.82, 1.560
    Kit.Joint('Turret', Ring, (0.0, 0.0, 1.0), None, 'Revolute', (-360.0, 360.0), 'turret traverse')
    with Kit.On('Turret'):
        TurretShell(Kit, 'Turret', Ring, Plan, Tall, Draw)
        Face, Slope = TurretFace(Ring, Plan, Tall, Draw, Gun)
        GunMount(Kit, 'Turret', 'Gun', 'Turret', Face, Slope, Gun, 0.030, 2.300, 0.150, 0.240,
                 (-10.0, 45.0))
        #-- the missile box: a bolt-on launcher is how every one of these grows a bigger weapon
        Slab(Kit, 'Turret.Missile', Shade, (Ring[0] - 0.280, 0.760, Gun + 0.220), 0.760, 0.300, 0.420,
             0.020)
        Tube = Barrel(Kit, 'Turret.Cell', Dark, (Ring[0] + 0.080, 0.690, Gun + 0.330), (1.0, 0.0, 0.0),
                      0.062, 0.060, Segments=14)
        Pair = Kit.Linear(Tube, 2, (0.0, 1.0, 0.0), 0.150)
        Kit.Linear(Pair, 2, (0.0, 0.0, -1.0), 0.200)
        SmokeBank(Kit, 'Turret.Smoke', Ring[0] + 0.180, -0.580, Gun + 0.180, 4)
        Antenna(Kit, 'Turret.Aerial', (Ring[0] - 0.560, -0.420, Ring[2] + Tall), 0.860)
        Periscope(Kit, 'Turret.Sight', (Ring[0] + 0.320, -0.300, Ring[2] + Tall + 0.027), 0.200)
        HingedHatch(Kit, 'Turret.Cmd', 'Commander', 'Turret',
                    (Ring[0] - 0.220, 0.280, Ring[2] + Tall), 0.280, 0.090, 72.0)
        Kit.Weld('Turret.*')
    Kit.Weld('Hull.*', 'LeftGuard.*', 'RightGuard.*')

    Spin = Kit.Motion('Run the Track', 10.0, True, 'rolling forward: every wheel, roller and sprocket')
    Work = Kit.Motion('Rough Ground', 9.0, True, 'the torsion bars working one wheel station at a time')
    Fight = Kit.Motion('Engage a Target', 11.0, True, 'traverse right and lay the cannon high')
    Crew = Kit.Motion('Debus', 7.0, False, 'ramp down and the hatches open')
    for Gear in Gears:
        TrackRig(Kit, Gear, Spin, Work, 7.0, 0.7)
    Fight.Track('Turret', [(0.0, 0.0), (2.5, 62.0), (6.0, 62.0), (9.5, 0.0), (11.0, 0.0)])
    Fight.Track('Gun', [(0.0, 0.0), (2.0, 0.0), (4.0, 38.0), (7.0, 38.0), (9.5, -4.0), (11.0, 0.0)])
    Crew.Track('Ramp', [(0.0, 0.0), (0.6, 0.0), (3.4, 112.0), (7.0, 112.0)])
    for Name, Swing in (('Troop', 80.0), ('Commander', 72.0), ('Driver', 66.0)):
        Crew.Track(Name, [(0.0, 0.0), (1.2, 0.0), (3.8, Swing), (7.0, Swing)])

    Kit.Note('Front drive sprockets, so the final drives and the transmission sit beside the driver and '
             'the whole back of the hull is troop space with a ramp across it.')
    return Kit


#======================================================================================================================
#                                             PART 4 — LIGHT RECON TANK
#======================================================================================================================


def BuildReconTank():
    """📝 A light reconnaissance tank: five road wheels a side, a low wide turret and a 105 mm gun with a
       muzzle brake, on a hull barely half the weight of the MBT's.

       Same module again, scaled down. The interesting constraint on a vehicle this short is the turret
       sweep: a bustle that overhangs the back of a small ring swings out over the glacis, so the roof has
       to be long enough to hold the circle the turret actually turns in — not the rectangle it sits in."""
    Kit = Part(
        'ReconTank',
        'Light Reconnaissance Tank',
        'Air-portable light tank · 4.8 m hull, 2.80 m wide, 6.7 m over the gun · five torsion-arm road '
        'wheels and two return rollers a side, front drive sprockets, low turret with a muzzle-braked '
        '105 mm gun and two opening hatches · desert tan',
        'A small fast light tank in desert tan on a studio floor, low flat turret, long gun with a '
        'muzzle brake, hatches shut.')

    Lane, Width, Spine = 1.180, 0.440, 0.380
    Radius, Thick = 0.280, 0.032
    Tail, Nose = 0.100, 4.900
    Low, High = 0.460, 4.180
    Wheels = [1.010, 1.650, 2.290, 2.930, 3.570]
    Gears = []
    for Caption, Side in (('Left', 1.0), ('Right', -1.0)):
        Gears.append(RunningGear(Kit, Caption, Side, Side * Lane, Low, High, Radius, Width, Wheels,
                                 0.230, Rollers=(1.330, 3.250), Pitch=0.140, Thick=Thick, Bump=6.0,
                                 Reach=0.260, Rise=0.050, Teeth=11, Spine=Spine, Roller=0.100))
    #-- 📝 Rise lifts the torsion-arm pivot above the axle, and on a hull this small 110 mm of it put
    #   the pivot 4 mm into the return-roller brackets. Measured, not guessed: pivot top 453 mm,
    #   bracket underside 449 mm.
    Wall, Crown = Lane - Spine, Gears[0]['Crown']
    Shelf = Crown + Thick + 0.036
    Floor, Roof, Half, Rake = 0.340, 1.080, 1.400, 0.600
    TankHull(Kit, 'Hull', Tail, Nose, Floor, Shelf, Roof, Half, Wall, Rake, 0.260)

    Grille = Slab(Kit, 'Hull.Grille', Dark, (3.750, 0.620, Roof + 0.010), 0.180, 0.680, 0.040, 0.010)
    Kit.Linear(Grille, 3, (1.0, 0.0, 0.0), 0.200)
    Barrel(Kit, 'Hull.Exhaust', Grease, (3.900, 1.150, Roof + 0.095), (1.0, 0.0, 0.0), 0.100,
           0.420, Bore=0.074, Segments=16)
    for Index, Side in ((1, 1.0), (2, -1.0)):
        StowageBin(Kit, 'Hull.Bin%d' % Index, (0.800, Side * 1.050, Roof + 0.140), 0.900, 0.340, 0.280)
        Slab(Kit, 'Hull.Post%d' % Index, Sand, (4.240, Side * 1.260, Roof + 0.100), 0.040,
             0.200, 0.200, 0.008)
        Headlamp(Kit, 'Hull.Lamp%d' % Index, (4.302, Side * 1.260, Roof + 0.100), (1.0, 0.0, 0.0),
                 0.062)
        GrabRail(Kit, 'Hull.Rail%d' % Index, 0.620, Side * 1.320, Roof, 0.480)
    HingedHatch(Kit, 'Hull.Driver', 'Driver', None, (3.990, -0.880, Roof), 0.240, 0.070, 64.0,
                Scopes=0)
    Periscope(Kit, 'Hull.Vision', (3.880, -0.400, Roof + 0.027), 0.170)

    #-- the whole turret is drawn 18% smaller than it wants to be, because the engine deck and the
    #   driver's hatch both have to live forward of the circle it sweeps.
    Ring = (2.600, 0.000, Roof)
    Plan = [(0.86, -0.38), (0.86, 0.38), (0.59, 0.74), (-0.66, 0.72), (-0.78, 0.46), (-0.78, -0.46),
            (-0.66, -0.72), (0.59, -0.74)]
    Tall, Draw, Gun = 0.520, 0.84, 1.400
    Kit.Joint('Turret', Ring, (0.0, 0.0, 1.0), None, 'Revolute', (-360.0, 360.0), 'turret traverse')
    with Kit.On('Turret'):
        TurretShell(Kit, 'Turret', Ring, Plan, Tall, Draw)
        Face, Slope = TurretFace(Ring, Plan, Tall, Draw, Gun)
        GunMount(Kit, 'Turret', 'Gun', 'Turret', Face, Slope, Gun, 0.054, 2.900, 0.260, 0.260,
                 (-8.0, 22.0))
        for Index, Side in ((1, 1.0), (2, -1.0)):
            SmokeBank(Kit, 'Turret.Smoke%d' % Index, Ring[0] + 0.200, Side * 0.540, Gun + 0.120)
        Antenna(Kit, 'Turret.Aerial', (Ring[0] - 0.500, 0.480, Ring[2] + Tall), 0.900)
        StowageBin(Kit, 'Turret.Bin', (Ring[0] - 0.420, -0.150, Ring[2] + Tall + 0.130), 0.360, 0.700,
                   0.260)
        Periscope(Kit, 'Turret.Sight', (Ring[0] + 0.400, 0.260, Ring[2] + Tall + 0.027), 0.190)
        HingedHatch(Kit, 'Turret.Cmd', 'Commander', 'Turret',
                    (Ring[0] + 0.060, 0.300, Ring[2] + Tall), 0.290, 0.100, 76.0)
        Kit.Weld('Turret.*')
    Kit.Weld('Hull.*', 'LeftGuard.*', 'RightGuard.*')

    Spin = Kit.Motion('Run the Track', 9.0, True, 'rolling forward: every wheel, roller and sprocket')
    Work = Kit.Motion('Rough Ground', 8.0, True, 'the torsion bars working one wheel station at a time')
    Fight = Kit.Motion('Engage a Target', 11.0, True, 'traverse left, lay the gun and come back')
    Crew = Kit.Motion('Crew Up', 6.0, False, 'both hatches opening')
    for Gear in Gears:
        TrackRig(Kit, Gear, Spin, Work, 6.0, 0.6)
    Fight.Track('Turret', [(0.0, 0.0), (2.5, -78.0), (6.0, -78.0), (9.5, 0.0), (11.0, 0.0)])
    Fight.Track('Gun', [(0.0, 0.0), (2.0, 0.0), (4.0, 16.0), (7.0, 16.0), (9.5, -5.0), (11.0, 0.0)])
    for Name, Swing in (('Commander', 76.0), ('Driver', 64.0)):
        Crew.Track(Name, [(0.0, 0.0), (1.0, 0.0), (3.4, Swing), (6.0, Swing)])

    Kit.Note('Everything here is the tank above at about two thirds scale except the gun, which is only '
             'a little shorter — which is exactly why a light tank looks the way it does.')
    return Kit

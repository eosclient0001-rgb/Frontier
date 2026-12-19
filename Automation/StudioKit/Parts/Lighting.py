#==========================================================================================================================================
#                                                           LIGHTING.PY
#==========================================================================================================================================
# 🧩 Lighting department: tungsten fresnel key, parabolic softbox and bi-colour LED panel, each complete on its stand.
#    Plus the ellipsoidal profile spot, the 30x120 strip softbox, the COB LED with its Fresnel 2X spot attachment,
#    the twin-head site work light, the 60x90 rectangular softbox and the slim compact-head softbox, modelled from
#    the manufacturers' published schematics (see each builder).

import math

from Assembly import Part, RoundedRectangle
from Geometry import (Add, ArcTo, CircleLoop, Cross, FloorFrame, Frame, FrameAt, LineTo, Normalize,
                      PolygonLoop, RoundCorners, Scale, Subtract)
from Parts.Common import (
    BarnDoors, Beam, FilletRing, ForkEars, Knob, Knurl, Lathe, LevellingFoot, LightStand, Outline,
    PowerCable, RoundedLathe, Sleeve, TaperCollar, ThumbScrew, Yoke,
)


def BeamFrame(Origin, Elevation, Bearing=0.0):
    """A frame whose +z is the beam direction, tipped `Elevation` below horizontal."""
    Pitch = math.radians(Elevation)
    Yaw = math.radians(Bearing)
    Direction = (math.cos(Pitch) * math.cos(Yaw), math.cos(Pitch) * math.sin(Yaw), math.sin(Pitch))
    return FrameAt(Origin, Direction, (0.0, 0.0, 1.0))


#------------------------------------------------------------------------------------------------------------------------
#                                                    FRESNEL SPOT LIGHT
#------------------------------------------------------------------------------------------------------------------------

def BuildFresnelSpotLight():
    Kit = Part(
        'FresnelSpotLight',
        'Fresnel Spot Light',
        'Two-kilowatt tungsten fresnel · stepped lens · four-leaf barn doors · yoke · spot-flood focus · stand',
        'Key light: fresnel head, barn doors, yoke, focus knob, stand and mains tail.')

    StandHeight = Kit.Parameter('Fresnel.StandHeight', 1.880, 1.000, 3.200, 'floor to the tilt axis')
    LensRadius = Kit.Parameter('Fresnel.LensRadius', 0.1270, 0.080, 0.220, 'fresnel lens radius')
    Elevation = Kit.Parameter('Fresnel.Elevation', -16.0, -60.0, 30.0, 'beam tilt below horizontal (degrees)')

    Mast = (0.0, 0.0, 0.0)
    Axis = StandHeight.Current
    Drop = 0.134
    Spigot = LightStand(Kit, 'Stand', Mast, Axis - Drop, 3, 0.480, 2, 0.022)

    Radius = LensRadius.Current
    Tilt = Elevation.Current
    #  The tilt axis belongs at the housing's balance point, not at the lens. Hung from the lens the head
    #  pivots about its own front rim, which swings the whole barn-door assembly down through the yoke,
    #  the saddle and the stand spigot — which is exactly what the render showed.
    Balance = 0.117
    Beam = BeamFrame((0.0, 0.0, Axis), Tilt)
    Head = FrameAt(Beam.Place((0.0, 0.0, Balance)), Beam.ZAxis, Beam.XAxis)

    #-- Housing ---------------------------------------------------------------------------------------------------------
    # Open at the lens: a lathe that closes across the axis entombs the lamp inside solid metal.
    Kit.Revolve('Head.Housing', 'AnodizedBlack', Head, RoundedLathe([
        (Radius * 0.30, -0.250), (Radius * 0.52, -0.250), (Radius * 0.74, -0.190), (Radius * 0.96, -0.090),
        (Radius + 0.014, -0.020), (Radius + 0.014, 0.014), (Radius - 0.002, 0.014),
        (Radius * 0.92, -0.086), (Radius * 0.70, -0.184), (Radius * 0.48, -0.242),
        (Radius * 0.30, -0.242)], 0.010, Skip=(0, 6, 10)), 48)
    Kit.Revolve('Head.FrontRing', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, 0.010)), Head.ZAxis),
                Lathe([(Radius - 0.004, 0.0), (Radius + 0.019, 0.0), (Radius + 0.019, 0.018),
                       (Radius - 0.004, 0.018)]), 48)
    #-- bored for the focus shaft: a solid cap leaves the knob turning against the outside of the lamphouse
    Kit.Revolve('Head.RearCap', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, -0.262)), Head.ZAxis),
                RoundedLathe([(0.0094, 0.0), (Radius * 0.52, 0.0), (Radius * 0.52, 0.016), (0.0094, 0.016)],
                             0.006, Skip=(0, 3)), 32)

    #-- Fresnel lens: concentric steps in the revolve profile -----------------------------------------------------------
    StepCount = 7
    Profile = [(0.0, 0.0)]
    for Step in range(StepCount):
        Low = Radius * (Step / StepCount)
        High = Radius * ((Step + 1) / StepCount)
        Profile.append((Low, 0.0115))
        Profile.append((High, 0.0035))
    Profile.append((Radius, 0.0))
    Kit.Revolve('Head.FresnelLens', 'FresnelGlass', FrameAt(Head.Place((0.0, 0.0, 0.004)), Head.ZAxis),
                PolygonLoop(Profile), 56)
    Kit.Revolve('Head.Lamp', 'LampEmissive', FrameAt(Head.Place((0.0, 0.0, -0.120)), Head.ZAxis),
                Lathe([(0.0, -0.072), (0.019, -0.072), (0.019, -0.026), (0.021, -0.026), (0.026, 0.0),
                       (0.021, 0.030), (0.0, 0.034)]), 28)
    #-- A fresnel lamp is not suspended in mid-air. It stands in a ceramic socket on a lamp tray that
    #   spans the lamphouse and bolts to its wall; the lamp's base slides into the socket bore.
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Cylinder('Head.LampStrut%s' % Side, 'AnodizedBlack',
                     FrameAt(Head.Place((0.0, Sign * 0.029, -0.176)),
                             tuple(Sign * Value for Value in Head.YAxis)), 0.006, 0.062, Segments=12)
    Kit.Revolve('Head.LampSocket', 'LampCeramic', FrameAt(Head.Place((0.0, 0.0, -0.196)), Head.ZAxis),
                Lathe([(0.0195, 0.0), (0.030, 0.0), (0.030, 0.046), (0.0195, 0.046)]), 24)

    #-- Chimney and vents -----------------------------------------------------------------------------------------------
    Chimney = FrameAt(Head.Place((0.0, 0.0, -0.112)), (0.0, 0.0, 1.0))
    Kit.Profile('Head.Chimney', 'AnodizedBlack', Chimney,
                RoundCorners([(-0.062, -0.052), (0.062, -0.052), (0.062, 0.052), (-0.062, 0.052)], 0.014),
                Radius * 0.72 + 0.062, Start=Radius * 0.40)
    Vent = Kit.Block('Head.Vent', 'MattPlastic',
                     FrameAt((Chimney.Origin[0], Chimney.Origin[1] + 0.052,
                              Chimney.Origin[2] + Radius * 0.72 - 0.014),
                             (0.0, 1.0, 0.0), (1.0, 0.0, 0.0)), 0.084, 0.009, 0.004)
    Kit.Linear(Vent, 5, (0.0, 0.0, 1.0), 0.014)

    #-- Barn doors, yoke, controls --------------------------------------------------------------------------------------
    #-- clamped down over the head's front ring, not hovering off the end of the lens -------------------
    BarnDoors(Kit, 'BarnDoors', Head.Place((0.0, 0.0, 0.014)), Radius + 0.019, Head.ZAxis, 'MattPlastic',
              Radius * 1.45, 0.40, Bore=Radius + 0.0195)
    ArmFace = Radius + 0.052
    Yoke(Kit, 'Yoke', (0.0, 0.0, Axis), 2.0 * ArmFace, Drop, 'AnodizedBlack', 0.010, 0.036, Trunnion=0.0196)
    #-- trunnions carry the head in the yoke arms; without them the head hangs on nothing -----------------
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        TaperCollar(Kit, 'Head.TrunnionBoss%s' % Side, (0.0, Sign * 0.082, Axis), (0.0, Sign, 0.0),
                    0.048, 0.0215, 0.034, 'AnodizedBlack', 0.0022, 24)
        Kit.Cylinder('Head.Trunnion%s' % Side, 'AnodizedBlack',
                     FrameAt((0.0, Sign * 0.100, Axis), (0.0, Sign, 0.0)), 0.019, ArmFace - 0.1005, Segments=20)

    Focus = Head.Place((0.0, 0.0, -0.268))
    Knob(Kit, 'Head.FocusKnob', Focus, 0.030, 0.024, Normalize((-Head.ZAxis[0], -Head.ZAxis[1], -Head.ZAxis[2])),
         'AnodizedBlack', 12, Stem=0.034)
    Kit.Profile('Head.FocusScale', 'SatinAluminium',
                FrameAt(Head.Place((Radius * 0.40, 0.0, -0.236)), Head.XAxis, (0.0, 0.0, 1.0)),
                PolygonLoop([(-0.012, -0.070), (0.012, -0.070), (0.012, 0.070), (-0.012, 0.070)]), 0.0016)
    Kit.Revolve('Head.CableGland', 'MattPlastic',
                FrameAt(Head.Place((0.0, -Radius * 0.56, -0.236)), (0.0, -1.0, 0.0)),
                Lathe([(0.0074, 0.0), (0.016, 0.0), (0.016, 0.022), (0.011, 0.034), (0.0074, 0.034)]), 18)
    PowerCable(Kit, 'Head.MainsTail', Head.Place((0.0, -Radius * 0.56 - 0.012, -0.236)),
               (0.0, -0.360, 0.012), 0.30, 0.0070)
    PowerCable(Kit, 'Stand.CableWrap', (0.0, -0.360, 0.012), (0.420, -0.520, 0.008), 0.02, 0.0070)

    Kit.Note('Fresnel.Elevation re-aims the head, barn doors and lens as one parametric group.')
    Kit.Weld('Head.Housing', 'Head.FrontRing', 'Head.RearCap', 'Head.LampStrut*', 'Head.LampSocket',
             'Head.FocusScale',
             'Head.CableGland', 'Head.Trunnion*', 'Head.TrunnionBoss*')         # spun lantern housing
    Kit.Weld('Head.MainsTail', 'Stand.CableWrap')                                # one continuous mains lead
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                    PARABOLIC SOFTBOX
#------------------------------------------------------------------------------------------------------------------------

def BuildParabolicSoftbox():
    Kit = Part(
        'ParabolicSoftbox',
        'Parabolic Softbox',
        'One-point-three metre parabolic softbox · sixteen rods · speedring · inner baffle · LED monoblock · stand',
        'Soft key: parabolic skin, rods, diffusion, baffle, monoblock head and stand.')

    StandHeight = Kit.Parameter('Softbox.StandHeight', 1.820, 1.000, 3.000, 'floor to the tilt axis')
    Mouth = Kit.Parameter('Softbox.MouthRadius', 0.650, 0.300, 1.100, 'front diffusion radius')
    Depth = Kit.Parameter('Softbox.Depth', 0.520, 0.250, 0.900, 'speedring to diffusion depth')
    Rods = Kit.Parameter('Softbox.RodCount', 16.0, 8.0, 32.0, 'support rod count')

    Axis = StandHeight.Current
    LightStand(Kit, 'Stand', (0.0, 0.0, 0.0), Axis - 0.120, 3, 0.520, 2, 0.023)

    Radius = Mouth.Current
    Reach = Depth.Current
    #  Pivot at the monoblock's balance point: hung from the speedring the 210 mm body swings its tail,
    #  the rod cage and the throat of the box straight down through the yoke and the stand spigot.
    Balance = 0.105
    Beam = BeamFrame((0.0, 0.0, Axis), -22.0)
    Head = FrameAt(Beam.Place((0.0, 0.0, Balance)), Beam.ZAxis, Beam.XAxis)

    #-- Monoblock head and speedring ------------------------------------------------------------------------------------
    #   A neck for the speedring to clamp over and a reflector well for the lamp to sit in. The flat-topped
    #   casting it replaces had the ring hovering above its nose and the lamp hanging in the hole.
    Kit.Revolve('Head.Monoblock', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, -0.210)), Head.ZAxis),
                RoundedLathe([(0.0, 0.0), (0.072, 0.0), (0.072, 0.190), (0.058, 0.206), (0.058, 0.232),
                              (0.050, 0.232), (0.050, 0.210), (0.0, 0.210)], 0.003, Skip=(0, 7)), 36)
    Kit.Revolve('Head.CoolingFin', 'SatinAluminium', FrameAt(Head.Place((0.0, 0.0, -0.188)), Head.ZAxis),
                Lathe([(0.072, 0.0), (0.086, 0.0), (0.086, 0.006), (0.072, 0.006)]), 36)
    Fin = Kit.Revolve('Head.CoolingFinStep', 'SatinAluminium', FrameAt(Head.Place((0.0, 0.0, -0.170)), Head.ZAxis),
                      Lathe([(0.072, 0.0), (0.086, 0.0), (0.086, 0.006), (0.072, 0.006)]), 36)
    Kit.Linear(Fin, 5, Head.ZAxis, 0.018)
    Kit.Revolve('Head.Speedring', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, 0.0)), Head.ZAxis),
                Lathe([(0.0584, 0.0), (0.108, 0.0), (0.108, 0.026), (0.0584, 0.026)]), 40)
    for Step in range(3):                                   # clamp screws: the ring is bolted, not balanced
        Turn = 2.0 * math.pi * Step / 3 + math.pi / 6.0
        Outward = tuple(math.cos(Turn) * Head.XAxis[Index] + math.sin(Turn) * Head.YAxis[Index]
                        for Index in range(3))
        Inward = tuple(-Value for Value in Outward)
        #   A screw driven straight at a solid ring just buries itself in it: it needs a bored boss to turn in.
        Sleeve(Kit, 'Head.SpeedringBoss%d' % (Step + 1),
               Head.Place((0.106 * math.cos(Turn), 0.106 * math.sin(Turn), 0.013)), Outward,
               0.0040, 0.0085, 0.016, 'AnodizedBlack')
        ThumbScrew(Kit, 'Head.SpeedringScrew%d' % (Step + 1),
                   Head.Place((0.132 * math.cos(Turn), 0.132 * math.sin(Turn), 0.013)), Inward, 0.0085)
    Kit.Revolve('Head.Lamp', 'LampEmissive', FrameAt(Head.Place((0.0, 0.0, 0.004)), Head.ZAxis),
                Lathe([(0.0, 0.0), (0.049, 0.0), (0.049, 0.012), (0.042, 0.026), (0.0, 0.034)]), 32)

    #-- Parabolic skin, baffle and diffusion ----------------------------------------------------------------------------
    Throat = 0.026                                       # the skin's mouth sits flat on the speedring's face

    def WallRadius(Local):
        """Inner face of the skin at `Local` metres in front of the throat."""
        return Radius * math.sqrt(max(Local - 0.006, 0.0) / Reach) - 0.010

    Sections = 9
    Outer = []                                           # no seed on the axis: the box is open at the back
    for Step in range(Sections + 1):
        Fraction = Step / Sections
        Outer.append((Radius * math.sqrt(Fraction) if Fraction > 0.0 else 0.090, Reach * Fraction))
    Outer.append((Radius, Reach))
    Skin = [(Point[0], Point[1]) for Point in Outer]
    Inner = [(max(Point[0] - 0.010, 0.0), Point[1] + 0.006) for Point in reversed(Skin)]     # never cross the axis
    Kit.Revolve('Box.Skin', 'BlackFabric', FrameAt(Head.Place((0.0, 0.0, Throat)), Head.ZAxis),
                PolygonLoop(Skin + Inner), 48)
    Kit.Revolve('Box.Diffusion', 'DiffusionCloth',
                FrameAt(Head.Place((0.0, 0.0, Throat + 0.010 + Reach)), Head.ZAxis),
                Lathe([(0.0, 0.020), (Radius * 0.55, 0.014), (Radius - 0.005, 0.0), (Radius - 0.005, -0.006),
                       (Radius * 0.55, 0.008), (0.0, 0.014)]), 48)
    BaffleLocal = Reach * 0.40
    BaffleRadius = WallRadius(BaffleLocal) + 0.005
    Kit.Revolve('Box.Baffle', 'DiffusionCloth',
                FrameAt(Head.Place((0.0, 0.0, Throat + BaffleLocal)), Head.ZAxis),
                Lathe([(0.0, 0.010), (BaffleRadius, 0.004), (BaffleRadius, 0.0), (0.0, 0.006)]), 36)
    Kit.Revolve('Box.Rim', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, Throat + Reach)), Head.ZAxis),
                Lathe([(Radius - 0.046, -0.008), (Radius + 0.012, -0.008), (Radius + 0.012, 0.010),
                       (Radius - 0.004, 0.010), (Radius - 0.004, 0.000), (Radius - 0.046, 0.000)]), 48)

    #-- Support rods ----------------------------------------------------------------------------------------------------
    RodCount = int(Rods.Current)

    Rail = [Head.Place((0.098, 0.0, 0.012)),                    # socketed into the speedring
            Head.Place((0.098, 0.0, 0.058))]                    # hold radius until the flare opens past it
    for Fraction in (0.22, 0.52, 0.80):
        Local = Reach * Fraction
        Rail.append(Head.Place((WallRadius(Local) - 0.012, 0.0, Throat + Local)))
    #   The tip runs INTO the rim's channel. Stopping it 12 mm short of the fabric left the whole rod cage,
    #   the rim and the diffusion hanging off nothing but the speedring weld.
    Rail.append(Head.Place((Radius - 0.030, 0.0, Throat + Reach - 0.002)))
    Rod = Kit.Pipe('Box.Rod', 'BrushedSteel', Rail, 0.0042, 8)
    Kit.Radial(Rod, RodCount, Head.Origin, Head.ZAxis)

    #-- Yoke and controls -----------------------------------------------------------------------------------------------
    Yoke(Kit, 'Yoke', (0.0, 0.0, Axis), 0.230, 0.112, 'AnodizedBlack', 0.010, 0.034, Trunnion=0.0196)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Cylinder('Head.Trunnion%s' % Side, 'BrushedSteel',
                     FrameAt((0.0, Sign * 0.064, Axis), (0.0, Sign, 0.0)), 0.019, 0.0505, Segments=20)
    Facing = (0.6157, -0.7880, 0.0)                      # 38 degrees round the barrel from straight down-side
    Outward = tuple(Facing[0] * Head.XAxis[Index] + Facing[1] * Head.YAxis[Index] for Index in range(3))
    Knob(Kit, 'Head.DimmerKnob',
         Head.Place((Facing[0] * 0.080, Facing[1] * 0.080, -0.052)), 0.020, 0.016,
         Outward, 'AnodizedBlack', 10, Stem=0.008)
    Kit.Block('Head.Display', 'ScreenPanel',
              FrameAt(Head.Place((0.0, -0.072, -0.052)), tuple(-Value for Value in Head.YAxis), Head.ZAxis),
              0.052, 0.026, 0.003)
    PowerCable(Kit, 'Head.MainsTail', Head.Place((0.0, 0.0, -0.228)), (-0.260, -0.300, 0.010), 0.24, 0.0068)

    Kit.Note('Softbox.RodCount drives a live CircularArray — change it and the rod cage rebuilds.')
    Kit.Weld('Box.Skin', 'Box.Rim', 'Box.Baffle')                                # sewn soft box
    Kit.Weld('Head.Speedring', 'Head.SpeedringBoss*', 'Box.Rod')                 # rods socket into the ring
    Kit.Weld('Head.Monoblock', 'Head.CoolingFinStep', 'Head.Trunnion*')          # monoblock casting
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                   BI-COLOUR LED PANEL
#------------------------------------------------------------------------------------------------------------------------

def BuildLedPanelLight():
    Kit = Part(
        'LedPanelLight',
        'Bi-Colour LED Panel',
        'One-by-one bi-colour LED panel · egg-crate grid · V-mount plate · control dial · yoke · stand',
        'Fill light: LED panel, egg-crate, control box, battery, yoke and stand.')

    StandHeight = Kit.Parameter('Panel.StandHeight', 1.720, 0.900, 2.900, 'floor to the tilt axis')
    PanelWidth = Kit.Parameter('Panel.Width', 0.330, 0.180, 0.620, 'panel width')
    GridDepth = Kit.Parameter('Panel.GridDepth', 0.046, 0.020, 0.090, 'egg-crate depth')

    Axis = StandHeight.Current
    Width = PanelWidth.Current
    Half = 0.5 * Width
    #-- the arms have to reach past the bottom of the frame, or the saddle ends up inside the panel ------
    Drop = Half + 0.040
    LightStand(Kit, 'Stand', (0.0, 0.0, 0.0), Axis - Drop, 3, 0.440, 2, 0.020)

    #-- The tilt axis runs through the MIDDLE of the frame's depth. Put it on the face, as it was, and the
    #   trunnion, its boss and the tilt handle all stand out in front of the light — hardware overlapping
    #   the very thing it is carrying.
    Beam = BeamFrame((0.0, 0.0, Axis), -14.0)
    Head = FrameAt(Beam.Place((0.0, 0.0, 0.020)), Beam.ZAxis, Beam.XAxis)

    #-- Panel body ------------------------------------------------------------------------------------------------------
    Kit.Profile('Panel.Chassis', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, -0.040)), Head.ZAxis),
                RoundCorners([(-Half - 0.016, -Half - 0.016), (Half + 0.016, -Half - 0.016),
                              (Half + 0.016, Half + 0.016), (-Half - 0.016, Half + 0.016)], 0.016), 0.040)
    Kit.Profile('Panel.Face', 'LampEmissive', FrameAt(Head.Place((0.0, 0.0, 0.0)), Head.ZAxis),
                RoundCorners([(-Half, -Half), (Half, -Half), (Half, Half), (-Half, Half)], 0.008), 0.004,
                Start=-0.002)
    #-- the bezel is flush with the chassis and LAPS OVER the diffuser's edge. Sized 2 mm inside the body
    #   with its opening exactly on the diffuser's rim, it drew a second silhouette round the panel and
    #   left two coincident faces for the viewer to flicker between.
    Kit.Profile('Panel.Bezel', 'MattPlastic', FrameAt(Head.Place((0.0, 0.0, 0.0)), Head.ZAxis),
                RoundCorners([(-Half - 0.016, -Half - 0.016), (Half + 0.016, -Half - 0.016),
                              (Half + 0.016, Half + 0.016), (-Half - 0.016, Half + 0.016)], 0.016), 0.012,
                Inner=RoundCorners([(-Half + 0.003, -Half + 0.003), (Half - 0.003, -Half + 0.003),
                                    (Half - 0.003, Half - 0.003), (-Half + 0.003, Half - 0.003)], 0.008))

    #-- Egg-crate honeycomb ---------------------------------------------------------------------------------------------
    Cells = 5
    Pitch = Width / Cells
    Depth = GridDepth.Current
    #-- the crate clips into the bezel's mouth: its frame is inset, and the blades run INTO that frame
    #   rather than stopping dead on its inner wall, so the whole crate is one moulding.
    Mouth = 0.0125
    Reach = Half + 0.002
    Blade = Kit.Profile('Panel.GridBladeU', 'MattPlastic',
                        FrameAt(Head.Place((-Half + Pitch, 0.0, Mouth)), Head.XAxis, Head.ZAxis),
                        PolygonLoop([(0.0, -Reach), (Depth, -Reach), (Depth, Reach), (0.0, Reach)]), 0.0016,
                        Start=-0.0008)
    Kit.Linear(Blade, Cells - 1, Head.XAxis, Pitch)
    Blade = Kit.Profile('Panel.GridBladeV', 'MattPlastic',
                        FrameAt(Head.Place((0.0, -Half + Pitch, Mouth)), Head.YAxis, Head.ZAxis),
                        PolygonLoop([(0.0, -Reach), (Depth, -Reach), (Depth, Reach), (0.0, Reach)]), 0.0016,
                        Start=-0.0008)
    Kit.Linear(Blade, Cells - 1, Head.YAxis, Pitch)
    Kit.Profile('Panel.GridFrame', 'MattPlastic', FrameAt(Head.Place((0.0, 0.0, Mouth)), Head.ZAxis),
                RoundCorners([(-Half - 0.010, -Half - 0.010), (Half + 0.010, -Half - 0.010),
                              (Half + 0.010, Half + 0.010), (-Half - 0.010, Half + 0.010)], 0.012), Depth,
                Inner=RoundCorners([(-Half + 0.001, -Half + 0.001), (Half - 0.001, -Half + 0.001),
                                    (Half - 0.001, Half - 0.001), (-Half + 0.001, Half - 0.001)], 0.008))

    #-- Control box and power -------------------------------------------------------------------------------------------
    Back = FrameAt(Head.Place((0.0, 0.0, -0.040)), (-Head.ZAxis[0], -Head.ZAxis[1], -Head.ZAxis[2]))
    Kit.Profile('Control.Box', 'AnodizedBlack', Back,
                RoundCorners([(-0.078, -0.052), (0.078, -0.052), (0.078, 0.052), (-0.078, 0.052)], 0.010), 0.042)
    Kit.Block('Control.Display', 'ScreenPanel',
              FrameAt(Back.Place((-0.057, 0.0, 0.042)), Back.ZAxis, Back.XAxis), 0.034, 0.024, 0.003)
    Knob(Kit, 'Control.Intensity', Back.Place((0.062, -0.028, 0.042)), 0.015, 0.015, Back.ZAxis,
         'AnodizedBlack', 10)
    Knob(Kit, 'Control.Temperature', Back.Place((0.062, 0.028, 0.042)), 0.015, 0.015, Back.ZAxis,
         'AnodizedBlack', 10)
    Kit.Profile('Control.BatteryPlate', 'MattPlastic',
                FrameAt(Back.Place((0.004, 0.0, 0.042)), Back.ZAxis),
                RoundCorners([(-0.040, -0.034), (0.040, -0.034), (0.040, 0.034), (-0.040, 0.034)], 0.008), 0.058)
    Kit.Block('Control.BatteryLabel', 'SatinAluminium',
              FrameAt(Back.Place((0.004, 0.0, 0.100)), Back.ZAxis), 0.052, 0.026, 0.002)

    Yoke(Kit, 'Yoke', (0.0, 0.0, Axis), Width + 0.086, Drop, 'AnodizedBlack', 0.009, 0.030, Trunnion=0.0138)
    #-- The panel hangs on trunnions off a pair of side cheeks. Sat between the arms with 27 mm of air on
    #   each side it was held up by nothing but its own bottom edge resting on the saddle — and a boss on
    #   the tilt axis cannot do the job here, because that axis runs across the FACE of the frame: the
    #   cheek reaches back from it into the chassis, which is where there is metal to be cast into.
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        TaperCollar(Kit, 'Panel.TrunnionBoss%s' % Side, (0.0, Sign * (Half + 0.001), Axis),
                    (0.0, Sign, 0.0), 0.0195, 0.0160, 0.025, 'AnodizedBlack', 0.002, 22)
        Kit.Cylinder('Panel.Trunnion%s' % Side, 'BrushedSteel',
                     FrameAt((0.0, Sign * (Half + 0.020), Axis), (0.0, Sign, 0.0)), 0.0132,
                     0.0225, Segments=20)
    PowerCable(Kit, 'Control.MainsTail', Back.Place((0.0, -0.050, 0.030)), (-0.240, -0.300, 0.010), 0.22, 0.0060)

    Kit.Note('Panel.Width drives the chassis, bezel and the egg-crate pitch together.')
    Kit.Weld('Panel.Chassis', 'Panel.Face', 'Panel.Bezel',                       # one moulded panel body ...
             'Panel.TrunnionBoss*', 'Panel.Trunnion*')
    Kit.Weld('Panel.GridFrame', 'Panel.GridBlade*')                              # ... and one egg crate
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                        4 · ELLIPSOIDAL PROFILE SPOTLIGHT (SOURCE FOUR CLASS)
#------------------------------------------------------------------------------------------------------------------------

def BuildEllipsoidalProfileSpot():
    """📝 The profile spot: a die-cast ellipsoidal on a C-clamp, modelled from the ETC Source Four schematic
       (overall 579 x 338 x 541 mm with the 26 degree lens tube, body shell 338 mm wide). The mirror sits at the
       back of a finned barrel; the faceted reflector, the lamp on its axial socket and the tri-plane shutters
       live inside the hollow barrel ahead of it, and the interchangeable lens tube runs out to the front ring
       with the 6.25 inch colour frame slot at its mouth. The whole head hangs from a yoke pinned at its balance
       point to a clamp that bites a 48.3 mm scaffold tube — a forty centimetre stub of tube is part of the asset,
       because a profile spot never floats in a rig plot."""
    Kit = Part(
        'EllipsoidalProfileSpot',
        'Ellipsoidal Profile Spotlight',
        'Source Four class · ellipsoidal mirror · tri-plane shutters · interchangeable lens tube · C-clamp on scaffold',
        'Profile spot: die-cast ellipsoid with shutter barrel and lens tube, hanging from a clamp on a scaffold stub.')

    LensTubeLength = Kit.Parameter('Profile.LensTube', 0.300, 0.220, 0.420, 'lens tube length from the barrel shoulder to the front ring')
    BeamAngle = Kit.Parameter('Profile.BeamAngle', 26.0, 5.0, 90.0, 'nominal lens tube beam angle, degrees (sets the front glass diameter)')

    Beam = BeamFrame((0.0, 0.0, 1.850), 30.0)
    Axis = Beam.ZAxis
    Down = (0.0, 0.0, -1.0)
    Pivot = (0.0, 0.0, 1.850)

    #======================================================================================================================
    #  BACK BARREL — the hollow finned die-cast shell, mirror closing its rear, bore running to the shutter gate
    #======================================================================================================================
    Kit.Revolve('Barrel', 'AnodizedBlack', Beam, RoundedLathe([
        (0.0, -0.250), (0.082, -0.250), (0.082, -0.232), (0.082, -0.060), (0.084, -0.040),
        (0.086, -0.010), (0.086, 0.030), (0.068, 0.030), (0.068, -0.205),
        (0.0, -0.205)], 0.003, Skip=(0, 9)), 36)
    FilletRing(Kit, 'Barrel.RearLip', Beam.Place((0.0, 0.0, -0.250)), Axis, 0.080, 0.007, 'AnodizedBlack', 36)
    #-- the mirror: a polished disc on the rear wall inside the bore, the ellipsoid's first focus --------------------
    Kit.Revolve('Reflector.Mirror', 'PolishedChrome', FrameAt(Beam.Place((0.0, 0.0, -0.205)), Axis),
                RoundedLathe([(0.0, 0.0), (0.062, 0.0), (0.062, 0.0045), (0.0, 0.0045)], 0.0015, Skip=(0, 3)), 36)
    #-- the lampholder: axial socket down the barrel centre, lamp seated on it ------------------------------
    Kit.Cylinder('Reflector.SocketStem', 'BrushedSteel', FrameAt(Beam.Place((0.0, 0.0, -0.205)), Axis), 0.0110, 0.055, Segments=18)
    Kit.Revolve('Reflector.Socket', 'LampCeramic', FrameAt(Beam.Place((0.0, 0.0, -0.195)), Axis),
                RoundedLathe([(0.0, 0.0), (0.0235, 0.0), (0.0235, 0.038), (0.0195, 0.046), (0.0195, 0.055),
                              (0.0, 0.055)], 0.002), 24)
    Kit.Revolve('Lamp', 'LampEmissive', FrameAt(Beam.Place((0.0, 0.0, -0.140)), Axis),
                RoundedLathe([(0.0, 0.0), (0.0175, 0.0), (0.0175, 0.020), (0.0150, 0.034), (0.0, 0.042)], 0.003), 24)
    #-- the faceted reflector: a stepped cone flaring from the socket toward the bore wall -------------------
    Kit.Revolve('Reflector.Cone', 'PolishedChrome', FrameAt(Beam.Place((0.0, 0.0, -0.150)), Axis),
                RoundedLathe([(0.030, 0.0), (0.032, 0.006), (0.048, 0.020), (0.064, 0.034), (0.068, 0.038),
                              (0.068, 0.042), (0.064, 0.038), (0.048, 0.024), (0.032, 0.010), (0.030, 0.004),
                              (0.030, 0.0)], 0.0015), 36)
    #-- cooling fins: three bored rings around the barrel, standing proud of the shell -----------------------
    for Index, At in enumerate((-0.210, -0.160, -0.110)):
        Kit.Revolve('Barrel.Fin%d' % Index, 'AnodizedBlack', FrameAt(Beam.Place((0.0, 0.0, At)), Axis),
                    RoundedLathe([(0.080, -0.004), (0.089, -0.004), (0.089, 0.004), (0.080, 0.004),
                                  (0.080, -0.004)], 0.0012), 36)
    #-- the rear access cap, its thumb screw and the cable gland the mains tail leaves by --------------------
    Kit.Revolve('Barrel.Cap', 'AnodizedBlack', FrameAt(Beam.Place((0.0, 0.0, -0.252)), Axis),
                RoundedLathe([(0.0, -0.006), (0.050, -0.006), (0.050, 0.002), (0.0, 0.002)], 0.0015, Skip=(0, 3)), 28)
    ThumbScrew(Kit, 'Barrel.Cap.Screw', Beam.Place((-0.036, 0.020, -0.256)), Axis, 0.0070)
    Kit.Cylinder('Barrel.Gland', 'AnodizedBlack', FrameAt(Beam.Place((0.024, -0.014, -0.266)), Axis), 0.0090, 0.020, Inner=0.0052, Segments=18)

    #======================================================================================================================
    #  SHUTTER BARREL — the rotating gate housing, bored through, with the tri-plane shutter stack inside it
    #======================================================================================================================
    Kit.Revolve('ShutterBarrel', 'AnodizedBlack', FrameAt(Beam.Place((0.0, 0.0, 0.030)), Axis),
                RoundedLathe([(0.062, 0.0), (0.086, 0.0), (0.086, 0.058), (0.082, 0.066), (0.082, 0.108),
                              (0.078, 0.116), (0.078, 0.140), (0.062, 0.140), (0.062, 0.0)], 0.003), 36)
    Knurl(Kit, 'ShutterBarrel.Grip', Beam.Place((0.0, 0.0, 0.150)), Axis, 0.0795, 0.020, 44, 0.0022,
          'AnodizedBlack', Bore=0.078)
    #-- three stainless shutter blades, parked open against the bore wall at three clock positions -----------
    for Index, (Bearing, Tilt) in enumerate(((55.0, 0.62), (175.0, 0.55), (295.0, 0.70))):
        Yaw = math.radians(Bearing)
        Radial = Normalize(Add(Scale(Beam.XAxis, math.cos(Yaw)), Scale(Beam.YAxis, math.sin(Yaw))))
        Hub = Beam.Place((0.044 * math.cos(Yaw), 0.044 * math.sin(Yaw), 0.118))
        #-- blade frame: x radial outward, y along the beam, z tangential (the blade's own thickness) -------
        BladeFrame = Frame(Hub, Radial, Axis, Cross(Radial, Axis))
        #-- a tapered blade parked open against the bore wall, its tip swung inward by the parked tilt ------
        TipX = 0.012 - 0.005 * Tilt
        BladeLoop = [LineTo((0.004, 0.003)), LineTo((0.013, 0.005)), LineTo((TipX + 0.003, 0.040)),
                     LineTo((TipX, 0.046)), LineTo((0.004, 0.003))]
        Kit.Profile('Shutter%d.Blade' % Index, 'BrushedSteel', BladeFrame, BladeLoop, 0.0016)
        Kit.Cylinder('Shutter%d.Pin' % Index, 'BrushedSteel',
                     FrameAt(Add(Hub, Scale(Radial, -0.004)), Radial), 0.0032, 0.022, Segments=12)
        Kit.Weld('Shutter%d.Blade' % Index, 'Shutter%d.Pin' % Index)   # the blade is pinned to its pivot post
    #-- the gate scale ring on the lens tube base, and the rotating-barrel lock lever on its boss ------------
    Kit.Revolve('ShutterBarrel.Scale', 'BrushedSteel', FrameAt(Beam.Place((0.0, 0.0, 0.176)), Axis),
                RoundedLathe([(0.0762, -0.003), (0.0802, -0.003), (0.0802, 0.003), (0.0762, 0.003),
                              (0.0762, -0.003)], 0.001), 36)
    Kit.Cylinder('ShutterBarrel.LockBoss', 'AnodizedBlack',
                 FrameAt(Beam.Place((0.056, -0.066, 0.130)), Axis), 0.0110, 0.016, Segments=18)
    Kit.Block('ShutterBarrel.LockLever', 'SignalRed', FrameAt(Beam.Place((0.066, -0.077, 0.146)), Axis),
              0.014, 0.032, 0.008)

    #======================================================================================================================
    #  LENS TUBE — the interchangeable tube running out to the front ring, bored for the glass ----------------
    #======================================================================================================================
    TubeFrame = FrameAt(Beam.Place((0.0, 0.0, 0.170)), Axis)
    TubeRadius = 0.068 + 0.018 * (BeamAngle.Current / 90.0)          # wide floods carry a fatter tube
    Kit.Revolve('LensTube', 'AnodizedBlack', TubeFrame,
                RoundedLathe([(TubeRadius - 0.006, 0.0), (0.076, 0.0), (0.076, 0.014), (TubeRadius + 0.006, 0.022),
                              (TubeRadius + 0.006, LensTubeLength.Current - 0.020),
                              (TubeRadius + 0.010, LensTubeLength.Current - 0.008),
                              (TubeRadius + 0.010, LensTubeLength.Current), (TubeRadius - 0.004, LensTubeLength.Current),
                              (TubeRadius - 0.006, LensTubeLength.Current - 0.012),
                              (TubeRadius - 0.006, 0.0)], 0.003, Skip=(0, 9)), 36)
    #-- front glass, recessed behind the front ring, its edge sealed into the bore wall ----------------------
    GlassRadius = TubeRadius - 0.004
    Kit.Revolve('LensTube.Glass', 'FresnelGlass', FrameAt(Beam.Place((0.0, 0.0, 0.170 + LensTubeLength.Current - 0.030)), Axis),
                RoundedLathe([(0.0, 0.0), (GlassRadius, 0.0), (GlassRadius, 0.0035), (0.0, 0.0035)], 0.0012,
                             Skip=(0, 3)), 36)
    #-- the 6.25 inch colour frame slot at the mouth: two rails and a gel frame parked in it -----------------
    SlotFrame = FrameAt(Beam.Place((0.0, 0.0, 0.170 + LensTubeLength.Current - 0.012)), Axis)
    for Sign in (-1.0, 1.0):
        Kit.Block('LensTube.SlotRail%s' % ('L' if Sign < 0 else 'R'), 'AnodizedBlack',
                  Frame(SlotFrame.Place((Sign * (TubeRadius + 0.004), 0.0, 0.0)), SlotFrame.XAxis,
                        SlotFrame.YAxis, SlotFrame.ZAxis),
                  0.010, 0.050, 0.006)
    Kit.Block('LensTube.GelFrame', 'BrushedSteel',
              Frame(SlotFrame.Place((0.0, 0.0, 0.004)), SlotFrame.XAxis, SlotFrame.YAxis, SlotFrame.ZAxis),
              2.0 * TubeRadius + 0.020, 0.046, 0.0018)
    #-- the tube clamp knob on the tube wall ---------------------------------------------------------------
    Knob(Kit, 'LensTube.ClampKnob', Beam.Place((TubeRadius + 0.006, 0.0, 0.196)), 0.0090, 0.0100,
         Beam.XAxis, 'MattPlastic', 12)

    #======================================================================================================================
    #  YOKE, PIVOT AND THE C-CLAMP ON ITS SCAFFOLD STUB
    #======================================================================================================================
    #-- the hanging yoke: two cheek plates pinned to the barrel sides at the balance point, rising to a ------
    #   bridge bar that the clamp bolt takes. The barrel is 164 mm across the shell, so the cheeks stand at
    #   y = ±0.109 and the pivot bosses are bored for the 12.4 mm pivot shafts they carry.
    BridgeTop, BridgeBottom = 2.062, 2.040
    for Sign, Name in ((-1.0, 'Left'), (1.0, 'Right')):
        TaperCollar(Kit, 'Yoke.Boss%s' % Name, (0.0, Sign * 0.080, Pivot[2]), (0.0, Sign, 0.0),
                    0.0235, 0.0190, 0.024, 'AnodizedBlack', 0.0018, 24, Bore=0.0062)
        Kit.Cylinder('Yoke.Pivot%s' % Name, 'BrushedSteel',
                     FrameAt((0.0, Sign * 0.096, Pivot[2]), (0.0, Sign, 0.0)), 0.0062, 0.018, Segments=16)
        Knob(Kit, 'Yoke.Knob%s' % Name, (0.0, Sign * 0.114, Pivot[2]), 0.0130, 0.0120,
             (0.0, Sign, 0.0), 'MattPlastic', 10)
        Kit.Block('Yoke.Cheek%s' % Name, 'AnodizedBlack',
                  FrameAt((0.0, Sign * 0.109, Pivot[2] + 0.010), (0.0, 0.0, 1.0)), 0.044, 0.010, BridgeTop - Pivot[2] + 0.010,
                  Round=0.004)
    Kit.Block('Yoke.Bridge', 'AnodizedBlack', FrameAt((0.0, 0.0, BridgeTop), Down),
              0.044, 0.228, BridgeTop - BridgeBottom, Round=0.005)
    #-- the clamp: a cast body over the scaffold tube, cheeks down both sides of it clear of the tube, and --
    #   the hanger bolt offset beside the tube (y = +44 mm) so it clears the 48.3 mm tube on its way up.
    TubeRadius = 0.02415
    TubeCentre = (0.0, 0.0, 2.100)
    TubeTop = TubeCentre[2] + TubeRadius
    Kit.Cylinder('Clamp.Tube', 'BrushedSteel', FrameAt((-0.200, 0.0, 2.100), (1.0, 0.0, 0.0)), TubeRadius, 0.400, Segments=24)
    Kit.Block('Clamp.Body', 'AnodizedBlack', FrameAt((0.0, 0.0, TubeTop + 0.026), Down), 0.054, 0.096, 0.026, Round=0.005)
    for Sign in (-1.0, 1.0):
        Kit.Block('Clamp.Cheek%s' % ('L' if Sign < 0 else 'R'), 'AnodizedBlack',
                  FrameAt((0.0, Sign * 0.032, TubeTop), Down), 0.052, 0.014, TubeTop - BridgeTop, Round=0.004)
    #-- the hanger bolt stack: bolt up from the bridge, collar above it, wing knob below — one welded piece --
    Kit.Cylinder('Clamp.Bolt', 'BrushedSteel', FrameAt((0.0, 0.050, BridgeBottom), (0.0, 0.0, 1.0)),
                 0.0075, TubeTop - BridgeBottom, Segments=16)
    Kit.Cylinder('Clamp.Collar', 'AnodizedBlack', FrameAt((0.0, 0.050, BridgeTop), (0.0, 0.0, 1.0)),
                 0.0105, 0.012, Segments=18)
    Knob(Kit, 'Clamp.WingKnob', (0.0, 0.050, BridgeBottom), 0.0110, 0.0120, (0.0, 0.0, -1.0), 'MattPlastic', 10)
    #-- safety bond: a slack steel line from the barrel, up past the yoke cheek, over the tube to the clamp --
    BondA = Beam.Place((0.058, 0.058, -0.120))
    Kit.Pipe('Clamp.SafetyBond', 'BrushedSteel',
             [BondA, (-0.160, 0.100, 1.950), (-0.160, 0.100, 2.100), (0.0, 0.050, 2.140)], 0.0022, Segments=10)
    #-- mains tail out of the rear gland, dropping to the floor and lying along it --------------------------
    PowerCable(Kit, 'Barrel.MainsTail', Beam.Place((0.024, -0.014, -0.268)), (-0.260, -0.420, 0.0050), 0.42, 0.0050)
    Kit.Pipe('Barrel.MainsTail.FloorRun', 'CableJacket',
             [(-0.260, -0.420, 0.0050), (-0.305, -0.505, 0.0050), (-0.355, -0.610, 0.0050)], 0.0050, Segments=10)

    Kit.Note('Profile.LensTube and Profile.BeamAngle drive the tube length and the front glass diameter together.')
    Kit.Weld('Barrel', 'Barrel.RearLip', 'Barrel.Fin*', 'Barrel.Cap', 'Barrel.Gland', 'Reflector.Mirror',
             'Reflector.SocketStem', 'Reflector.Socket', 'Reflector.Cone', 'Yoke.Boss*')
    Kit.Weld('LensTube', 'LensTube.Glass', 'LensTube.SlotRail*', 'LensTube.GelFrame')
    Kit.Weld('Yoke.Bridge', 'Yoke.Cheek*', 'Clamp.Bolt', 'Clamp.Collar', 'Clamp.WingKnob')
    Kit.Weld('Clamp.Body', 'Clamp.Cheek*')
    Kit.Weld('Barrel.MainsTail', 'Barrel.MainsTail.FloorRun')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                        5 · STRIP SOFTBOX 30X120 (LIGHT BOX CLASS)
#------------------------------------------------------------------------------------------------------------------------

def BuildStripSoftbox():
    """📝 The strip softbox: a 1200 x 300 mm aperture, 400 mm deep, modelled from the Aputure Light Box 30x120
       schematic — a Bowens speedring on a monoblock, six support rods pocketed into the rim, a recessed
       diffusion panel and a honeycomb grid over the mouth, hung vertical on a stand. The skin lofts from the
       round speedring mouth out to the full rectangle; the rods follow the same section table so the cage and
       the skin can never disagree about where the wall is."""
    Kit = Part(
        'StripSoftbox',
        'Strip Softbox 30x120',
        '1200 x 300 mm strip aperture · Bowens speedring · six-rod cage · recessed diffusion · honeycomb grid · stand',
        'Strip light: vertical 30x120 softbox with grid on a monoblock and stand.')

    StandHeight = Kit.Parameter('Strip.StandHeight', 1.700, 1.000, 2.800, 'floor to the tilt axis')
    StripLength = Kit.Parameter('Strip.Length', 1.200, 0.800, 1.600, 'aperture length, vertical')
    StripWidth = Kit.Parameter('Strip.Width', 0.300, 0.200, 0.450, 'aperture width, horizontal')
    StripDepth = Kit.Parameter('Strip.Depth', 0.400, 0.250, 0.650, 'speedring face to diffusion depth')

    Length, Width, Depth = StripLength.Current, StripWidth.Current, StripDepth.Current
    Axis = StandHeight.Current
    LightStand(Kit, 'Stand', (0.0, 0.0, 0.0), Axis - 0.120, 3, 0.520, 2, 0.023)

    #-- Head frame: z along the beam, x up the strip's long axis, y across it --------------------------------
    Beam = BeamFrame((0.0, 0.0, Axis), -12.0)
    Balance = 0.105
    Origin = Beam.Place((0.0, 0.0, Balance))
    Up = Normalize(Add((0.0, 0.0, 1.0), Scale(Beam.ZAxis, -Beam.ZAxis[2])))
    Head = Frame(Origin, Up, Cross(Beam.ZAxis, Up), Beam.ZAxis)

    #======================================================================================================================
    #  MONOBLOCK, SPEEDRING AND LAMP — the same Bowens nose as the parabolic box, scaled by the shared pattern
    #======================================================================================================================
    Kit.Revolve('Head.Monoblock', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, -0.210)), Head.ZAxis),
                RoundedLathe([(0.0, 0.0), (0.072, 0.0), (0.072, 0.190), (0.058, 0.206), (0.058, 0.232),
                              (0.050, 0.232), (0.050, 0.210), (0.0, 0.210)], 0.003, Skip=(0, 7)), 36)
    Fin = Kit.Revolve('Head.CoolingFinStep', 'SatinAluminium', FrameAt(Head.Place((0.0, 0.0, -0.170)), Head.ZAxis),
                      Lathe([(0.072, 0.0), (0.086, 0.0), (0.086, 0.006), (0.072, 0.006)]), 36)
    Kit.Linear(Fin, 5, Head.ZAxis, 0.018)
    Kit.Revolve('Head.Speedring', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, 0.0)), Head.ZAxis),
                Lathe([(0.0584, 0.0), (0.108, 0.0), (0.108, 0.026), (0.0584, 0.026)]), 40)
    for Step in range(4):                                   # Bowens ears at the four diagonals
        Turn = math.pi / 4.0 + Step * math.pi / 2.0
        Outward = Normalize(Add(Scale(Head.XAxis, math.cos(Turn)), Scale(Head.YAxis, math.sin(Turn))))
        Inward = tuple(-Value for Value in Outward)
        Sleeve(Kit, 'Head.SpeedringBoss%d' % (Step + 1),
               Head.Place((0.106 * math.cos(Turn), 0.106 * math.sin(Turn), 0.006)), Outward,
               0.0040, 0.0085, 0.016, 'AnodizedBlack')
        ThumbScrew(Kit, 'Head.SpeedringScrew%d' % (Step + 1),
                   Head.Place((0.132 * math.cos(Turn), 0.132 * math.sin(Turn), 0.006)), Inward, 0.0085)
    Kit.Revolve('Head.Lamp', 'LampEmissive', FrameAt(Head.Place((0.0, 0.0, 0.004)), Head.ZAxis),
                Lathe([(0.0, 0.0), (0.049, 0.0), (0.049, 0.012), (0.042, 0.018), (0.0, 0.020)]), 32)

    #======================================================================================================================
    #  SKIN — a loft from the round speedring mouth out to the full rectangle, front face recessed for the rim
    #======================================================================================================================
    Throat = 0.026
    SkinDepth = Depth - 0.014                              # the diffusion sits 14 mm behind the rim's front face
    Sections = [
        (CircleLoop(0.100), 0.00),
        (RoundedRectangle(0.340, 0.270, 0.100), 0.08),
        (RoundedRectangle(0.66 * Length, 0.84 * Width, 0.055), 0.30),
        (RoundedRectangle(0.88 * Length, 0.96 * Width, 0.040), 0.60),
        (RoundedRectangle(0.98 * Length, 0.995 * Width, 0.032), 0.85),
        (RoundedRectangle(Length, Width, 0.030), 1.00)]
    Kit.Loft('Box.Skin', 'BlackFabric', Frame(Head.Origin, Head.XAxis, Head.YAxis, Head.ZAxis),
             [(Loop, Throat + Fraction * SkinDepth) for Loop, Fraction in Sections], ArcSegments=6)

    #-- half-extents of the skin wall along the same section table, for the rod cage --------------------------
    HalfTable = [(0.00, 0.100, 0.100, 0.100), (0.08, 0.170, 0.135, 0.100), (0.30, 0.33 * Length, 0.42 * Width, 0.055),
                 (0.60, 0.44 * Length, 0.48 * Width, 0.040), (0.85, 0.49 * Length, 0.4975 * Width, 0.032),
                 (1.00, 0.5 * Length, 0.5 * Width, 0.030)]

    def HalfExtents(Fraction):
        for Index in range(len(HalfTable) - 1):
            F0, HX0, HY0, CR0 = HalfTable[Index]
            F1, HX1, HY1, CR1 = HalfTable[Index + 1]
            if F0 <= Fraction <= F1:
                Blend = (Fraction - F0) / (F1 - F0)
                return (HX0 + (HX1 - HX0) * Blend, HY0 + (HY1 - HY0) * Blend, CR0 + (CR1 - CR0) * Blend)
        return (HalfTable[-1][1], HalfTable[-1][2], HalfTable[-1][3])

    def SkinPoint(Fraction, SX, SY):
        """The point where the ray toward (SX, SY) leaves the rounded-rectangle skin at `Fraction`."""
        HX, HY, CR = HalfExtents(Fraction)
        DX, DY = SX, SY
        Norm = math.hypot(DX, DY)
        DX, DY = DX / Norm, DY / Norm
        if abs(DY) > 1.0e-9 and abs(DX * HY / DY) <= HX - CR:
            return (DX * HY / DY, HY if DY > 0 else -HY)
        if abs(DX) > 1.0e-9 and abs(DY * HX / DX) <= HY - CR:
            return ((HX if DX > 0 else -HX), DY * HX / DX)
        CX, CY = (HX - CR) if DX > 0 else -(HX - CR), (HY - CR) if DY > 0 else -(HY - CR)
        Along = DX * CX + DY * CY
        Step = Along + math.sqrt(max(CR * CR - (CX * CX + CY * CY) + Along * Along, 0.0))
        return (DX * Step, DY * Step)

    #-- rim bars around the mouth and the diffusion panel recessed between them --------------------------------
    RimFront = Throat + Depth + 0.024
    for Sign in (-1.0, 1.0):
        Kit.Block('Box.RimSide%s' % ('L' if Sign < 0 else 'R'), 'AnodizedBlack',
                  Frame(Head.Place((0.0, Sign * (0.5 * Width - 0.011), Throat + SkinDepth)),
                        Head.XAxis, Head.YAxis, Head.ZAxis),
                  Length - 0.020, 0.022, Depth - SkinDepth + 0.024)
        Kit.Block('Box.RimEnd%s' % ('B' if Sign < 0 else 'T'), 'AnodizedBlack',
                  Frame(Head.Place((Sign * (0.5 * Length - 0.011), 0.0, Throat + SkinDepth)),
                        Head.XAxis, Head.YAxis, Head.ZAxis),
                  0.022, Width, Depth - SkinDepth + 0.024)
    Kit.Block('Box.Diffusion', 'DiffusionCloth',
              Frame(Head.Place((0.0, 0.0, Throat + SkinDepth)), Head.XAxis, Head.YAxis, Head.ZAxis),
              Length - 0.044, Width - 0.044, 0.0024)

    #-- support rods: four corners and the two long-side midpoints, pocketed into the rim ----------------------
    RodSpots = [('CornerPB', 1.0, 1.0), ('CornerNB', -1.0, 1.0), ('CornerPT', 1.0, -1.0), ('CornerNT', -1.0, -1.0),
                ('MidL', 0.0, 1.0), ('MidR', 0.0, -1.0)]
    for Name, SX, SY in RodSpots:
        #-- corner rods socket at the diagonals, mid rods on the axes --------------------------------------
        if SX != 0.0 and SY != 0.0:
            Rail = [Head.Place((SX * 0.068, SY * 0.068, 0.012))]
        elif SX == 0.0:
            Rail = [Head.Place((0.0, SY * 0.096, 0.012))]
        for Fraction in (0.08, 0.18, 0.30, 0.45, 0.60, 0.75, 0.85):
            PX, PY = SkinPoint(Fraction, SX, SY)
            Norm = math.hypot(SX, SY)
            Rail.append(Head.Place((PX + 0.007 * SX / Norm, PY + 0.007 * SY / Norm,
                                    Throat + Fraction * SkinDepth)))
        #-- the pocket block the rod tip lands in, tangent to the rim side bar's outer face ------------------
        HX, HY, CR = HalfExtents(1.00)
        PocketX = SX * (HX - CR + CR * 0.7071) if SX != 0.0 else 0.0
        PocketY = SY * (HY + 0.006)
        Rail.append(Head.Place((PocketX, PocketY, Throat + SkinDepth - 0.002)))
        Kit.Pipe('Box.Rod%s' % Name, 'BrushedSteel', Rail, 0.0042, 8)
        Kit.Block('Box.RodPocket%s' % Name, 'AnodizedBlack',
                  Frame(Head.Place((PocketX, PocketY, Throat + SkinDepth - 0.016)),
                        Head.XAxis, Head.YAxis, Head.ZAxis),
                  0.018, 0.012, 0.028)

    #-- honeycomb grid: a frame on the rim face, egg-crate blades inside it -----------------------------------
    GridFront = RimFront + 0.030
    for Sign in (-1.0, 1.0):
        Kit.Block('Grid.RailSide%s' % ('L' if Sign < 0 else 'R'), 'AnodizedBlack',
                  Frame(Head.Place((0.0, Sign * (0.5 * Width - 0.016), RimFront)), Head.XAxis, Head.YAxis, Head.ZAxis),
                  Length - 0.020, 0.012, 0.030)
        Kit.Block('Grid.RailEnd%s' % ('B' if Sign < 0 else 'T'), 'AnodizedBlack',
                  Frame(Head.Place((Sign * (0.5 * Length - 0.016), 0.0, RimFront)), Head.XAxis, Head.YAxis, Head.ZAxis),
                  0.012, Width - 0.020, 0.030)
    BladePitch = 0.028
    AlongWidth = Kit.Block('Grid.BladeLong', 'BlackFabric',
                           Frame(Head.Place((0.0, -0.5 * Width + 0.034, RimFront)), Head.XAxis, Head.YAxis, Head.ZAxis),
                           Length - 0.020, 0.0016, 0.028)
    Kit.Linear(AlongWidth, max(2, int((Width - 0.056) / BladePitch) + 1), Head.YAxis, BladePitch)
    AlongLength = Kit.Block('Grid.BladeCross', 'BlackFabric',
                            Frame(Head.Place((-0.5 * Length + 0.034, 0.0, RimFront)), Head.XAxis, Head.YAxis, Head.ZAxis),
                            0.0016, Width - 0.020, 0.028)
    Kit.Linear(AlongLength, max(2, int((Length - 0.056) / BladePitch) + 1), Head.XAxis, BladePitch)

    #-- yoke, trunnions, controls and mains tail ---------------------------------------------------------------
    Yoke(Kit, 'Yoke', (0.0, 0.0, Axis), 0.230, 0.112, 'AnodizedBlack', 0.010, 0.034, Trunnion=0.0196)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Cylinder('Head.Trunnion%s' % Side, 'BrushedSteel',
                     FrameAt((0.0, Sign * 0.064, Axis), (0.0, Sign, 0.0)), 0.019, 0.0505, Segments=20)
    KnobAxis = Normalize(Add(Scale(Head.XAxis, -0.667), Scale(Head.YAxis, -0.746)))
    KnobSpot = Add(Head.Place((-0.048, -0.0537, -0.052)), Scale(KnobAxis, 0.007))
    Knob(Kit, 'Head.DimmerKnob', KnobSpot, 0.020, 0.016, KnobAxis, 'AnodizedBlack', 10, Stem=0.008)
    Kit.Block('Head.Display', 'ScreenPanel',
              FrameAt(Head.Place((0.0, -0.072, -0.052)), tuple(-Value for Value in Head.YAxis), Head.ZAxis),
              0.052, 0.026, 0.003)
    Kit.Cylinder('Head.Gland', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, -0.226)), Head.ZAxis),
                 0.0110, 0.016, Inner=0.0075, Segments=18)
    Kit.Pipe('Head.MainsTailStub', 'CableJacket',
             [Head.Place((0.0, 0.0, -0.224)), Head.Place((0.0, 0.0, -0.260))], 0.0068, Segments=10)
    PowerCable(Kit, 'Head.MainsTail', Head.Place((0.0, 0.0, -0.258)), (-0.260, -0.300, 0.010), 0.24, 0.0068)
    Kit.Weld('Head.MainsTailStub', 'Head.MainsTail')

    Kit.Note('Strip.Length, Strip.Width and Strip.Depth drive the skin loft, the rod cage and the grid together.')
    Kit.Weld('Box.Skin', 'Box.RimSide*', 'Box.RimEnd*')                          # sewn box with its rim
    Kit.Weld('Head.Speedring', 'Head.SpeedringBoss*', 'Box.Rod*', 'Box.RodPocket*')
    Kit.Weld('Head.Monoblock', 'Head.CoolingFinStep', 'Head.Trunnion*', 'Head.Gland', 'Head.DimmerKnob.Stem')
    Kit.Weld('Grid.RailSide*', 'Grid.RailEnd*', 'Grid.BladeLong', 'Grid.BladeCross')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                        6 · COB LED MONOLIGHT WITH FRESNEL 2X SPOT ATTACHMENT
#------------------------------------------------------------------------------------------------------------------------

def BuildCobMonolightFresnel():
    """📝 The COB spot: a Bowens-mount LED monoblock in the LS 120d class wearing its Fresnel 2X spot attachment,
       modelled from the Aputure schematics — 152 mm front lens, dual-lens design, 12 to 40 degree variable beam.
       The attachment's front barrel telescopes over the rear barrel as the focus ring turns (Fresnel.Focus), the
       COB emitter sits exposed in the Bowens throat behind the rear convex lens, and the body carries a bail
       handle, a spoked rear fan grille, side vents and its dimmer knob on the back panel. Hung in a yoke on a
       stand like every other head in the kit."""
    Kit = Part(
        'CobMonolightFresnel',
        'COB Monolight with Fresnel 2X',
        'COB LED monoblock · Bowens mount · Fresnel 2X spot attachment · telescoping focus · yoke · stand',
        'Spot light: COB monolight body with Fresnel 2X attachment, yoke and stand.')

    StandHeight = Kit.Parameter('Cob.StandHeight', 1.750, 1.000, 2.800, 'floor to the tilt axis')
    Elevation = Kit.Parameter('Cob.Elevation', -15.0, -45.0, 20.0, 'beam tilt below horizontal (degrees)')
    Focus = Kit.Parameter('Fresnel.Focus', 0.5, 0.0, 1.0, 'fresnel focus travel: 0 flood, 1 spot (front barrel extension)')

    Axis = StandHeight.Current
    Drop = 0.150
    LightStand(Kit, 'Stand', (0.0, 0.0, 0.0), Axis - Drop, 3, 0.480, 2, 0.022)

    Beam = BeamFrame((0.0, 0.0, Axis), Elevation.Current)
    Head = Frame(Beam.Place((0.0, 0.0, 0.015)), tuple(-Value for Value in Beam.YAxis), Beam.XAxis, Beam.ZAxis)
    Ext = Focus.Current * 0.040

    #======================================================================================================================
    #  BODY — the monoblock shell, lofted from its rear panel to the Bowens face
    #======================================================================================================================
    Kit.Loft('Body.Shell', 'AnodizedBlack', Head, [
        (RoundedRectangle(0.170, 0.190, 0.013), -0.110),
        (RoundedRectangle(0.190, 0.210, 0.018), -0.102),
        (RoundedRectangle(0.190, 0.210, 0.018), -0.040),
        (RoundedRectangle(0.185, 0.205, 0.017), 0.045),
        (RoundedRectangle(0.170, 0.190, 0.014), 0.075),
        (RoundedRectangle(0.152, 0.172, 0.012), 0.090)], ArcSegments=6)
    #-- side vents: five louvre slots standing tangent on each flank ------------------------------------------
    for Sign, Name in ((-1.0, 'L'), (1.0, 'R')):
        for Index in range(5):
            VentZ = -0.055 + 0.024 * Index
            HalfWidth = 0.095 if VentZ <= -0.040 else 0.095 - 0.0025 * (VentZ + 0.040) / 0.085
            Kit.Block('Body.Vent%s%d' % (Name, Index), 'MattPlastic',
                      Frame(Head.Place((Sign * (HalfWidth + 0.0015), 0.060, VentZ)),
                            Head.XAxis, Head.YAxis, Head.ZAxis),
                      0.003, 0.075, 0.010)
        #-- trunnion boss bored for the yoke pivot, rooted in the shell flank --------------------------------
        Kit.Cylinder('Body.Trunnion%s' % Name, 'AnodizedBlack',
                     FrameAt(Head.Place((Sign * 0.086, 0.0, -0.015)), Head.XAxis if Sign > 0 else tuple(-V for V in Head.XAxis)),
                     0.0210, 0.024, Inner=0.0192, Segments=22)
    #-- bail handle over the top, pivoting in bosses on both flanks -------------------------------------------
    for Sign, Name in ((-1.0, 'L'), (1.0, 'R')):
        Kit.Cylinder('Body.HandleBoss%s' % Name, 'AnodizedBlack',
                     FrameAt(Head.Place((Sign * 0.093, 0.085, -0.010)), Head.XAxis if Sign > 0 else tuple(-V for V in Head.XAxis)),
                     0.0160, 0.022, Segments=20)
    Kit.Pipe('Body.Handle', 'MattPlastic', [
        Head.Place((-0.104, 0.085, -0.010)), Head.Place((-0.108, 0.145, -0.010)),
        Head.Place((-0.065, 0.168, -0.010)), Head.Place((0.065, 0.168, -0.010)),
        Head.Place((0.108, 0.145, -0.010)), Head.Place((0.104, 0.085, -0.010))], 0.0110, Segments=12)

    #-- rear panel: spoked fan grille, LCD, dimmer knob and the power gland -----------------------------------
    Kit.Cylinder('Body.FanRing', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.010, -0.116)), Head.ZAxis),
                 0.0520, 0.006, Inner=0.0440, Segments=28)
    Kit.Cylinder('Body.FanHub', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.010, -0.116)), Head.ZAxis),
                 0.0160, 0.006, Segments=20)
    Spoke = Kit.Block('Body.FanSpoke', 'AnodizedBlack',
                      Frame(Head.Place((0.028, 0.010, -0.116)), Head.XAxis, Head.YAxis, Head.ZAxis),
                      0.040, 0.006, 0.004)
    Kit.Radial(Spoke, 8, Head.Place((0.0, 0.010, -0.116)), Head.ZAxis)
    Kit.Block('Body.Lcd', 'ScreenPanel',
              Frame(Head.Place((0.0, 0.082, -0.114)), Head.XAxis, Head.YAxis, Head.ZAxis),
              0.070, 0.034, 0.004)
    Knob(Kit, 'Body.Dimmer', Head.Place((0.055, -0.075, -0.116)), 0.016, 0.014,
         tuple(-Value for Value in Head.ZAxis), 'AnodizedBlack', 10, Stem=0.006)
    Kit.Cylinder('Body.Gland', 'AnodizedBlack', FrameAt(Head.Place((-0.055, -0.075, -0.118)), Head.ZAxis),
                 0.0110, 0.016, Inner=0.0075, Segments=18)
    Kit.Pipe('Body.MainsStub', 'CableJacket',
             [Head.Place((-0.055, -0.075, -0.116)), Head.Place((-0.055, -0.075, -0.150))], 0.0062, Segments=10)
    PowerCable(Kit, 'Body.MainsTail', Head.Place((-0.055, -0.075, -0.148)), (-0.320, -0.380, 0.010), 0.30, 0.0062)
    Kit.Weld('Body.MainsStub', 'Body.MainsTail')

    #======================================================================================================================
    #  BOWENS THROAT AND THE COB EMITTER
    #======================================================================================================================
    Kit.Revolve('Bowens.Ring', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, 0.090)), Head.ZAxis),
                RoundedLathe([(0.052, 0.0), (0.068, 0.0), (0.068, 0.016), (0.064, 0.020), (0.052, 0.020),
                              (0.052, 0.0)], 0.0015), 36)
    for Index, Bearing in enumerate((90.0, 210.0, 330.0)):        # the three bayonet lugs inside the bore
        Yaw = math.radians(Bearing)
        Kit.Block('Bowens.Lug%d' % Index, 'BrushedSteel',
                  Frame(Head.Place((0.055 * math.cos(Yaw), 0.055 * math.sin(Yaw), 0.098)),
                        Head.XAxis, Head.YAxis, Head.ZAxis),
                  0.012, 0.010, 0.005)
    Kit.Cylinder('Body.CobDisc', 'LampCeramic', FrameAt(Head.Place((0.0, 0.0, 0.090)), Head.ZAxis),
                 0.0310, 0.006, Segments=28)
    Kit.Cylinder('Body.Emitter', 'LampEmissive', FrameAt(Head.Place((0.0, 0.0, 0.096)), Head.ZAxis),
                 0.0170, 0.003, Segments=24)

    #======================================================================================================================
    #  FRESNEL 2X ATTACHMENT — rear barrel fixed, front barrel telescoping with the focus
    #======================================================================================================================
    Kit.Revolve('Fresnel.RearBarrel', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, 0.104)), Head.ZAxis),
                RoundedLathe([(0.060, 0.0), (0.086, 0.0), (0.086, 0.096), (0.079, 0.104), (0.079, 0.156),
                              (0.060, 0.156), (0.060, 0.0)], 0.002), 40)
    Kit.Revolve('Fresnel.RearLens', 'FresnelGlass', FrameAt(Head.Place((0.0, 0.0, 0.140)), Head.ZAxis),
                RoundedLathe([(0.0, 0.0), (0.0605, 0.0), (0.0605, 0.004), (0.030, 0.010), (0.0, 0.012)], 0.002,
                             Skip=(0, 4)), 36)
    Kit.Revolve('Fresnel.FrontTube', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, 0.210 + Ext)), Head.ZAxis),
                RoundedLathe([(0.0805, 0.0), (0.088, 0.0), (0.088, 0.075), (0.090, 0.078), (0.090, 0.085),
                              (0.078, 0.085), (0.078, 0.078), (0.0805, 0.070), (0.0805, 0.0)], 0.002), 40)
    Kit.Revolve('Fresnel.FrontGlass', 'FresnelGlass', FrameAt(Head.Place((0.0, 0.0, 0.210 + Ext + 0.068)), Head.ZAxis),
                RoundedLathe([(0.0, 0.0), (0.081, 0.0), (0.081, 0.003), (0.040, 0.006), (0.0, 0.007)], 0.0015,
                             Skip=(0, 4)), 40)
    Knurl(Kit, 'Fresnel.Grip', Head.Place((0.0, 0.0, 0.225 + Ext)), Head.ZAxis, 0.0920, 0.030, 36, 0.0022,
          'AnodizedBlack', Bore=0.088)

    #-- yoke and trunnion pivots --------------------------------------------------------------------------------
    Yoke(Kit, 'Yoke', (0.0, 0.0, Axis), 0.230, Drop, 'AnodizedBlack', 0.010, 0.034, Trunnion=0.0196)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Cylinder('Body.Pivot%s' % Side, 'BrushedSteel',
                     FrameAt((0.0, Sign * 0.095, Axis), (0.0, Sign, 0.0)), 0.0190, 0.020, Segments=20)

    Kit.Note('Fresnel.Focus drives the front barrel, its knurled grip and the front glass together.')
    Kit.Weld('Body.Shell', 'Body.Trunnion*', 'Body.HandleBoss*', 'Body.Handle', 'Body.Vent*',
             'Body.FanRing', 'Body.FanHub', 'Body.FanSpoke', 'Body.Gland', 'Body.Dimmer.Stem')
    Kit.Weld('Bowens.Ring', 'Bowens.Lug*', 'Body.CobDisc', 'Body.Emitter', 'Fresnel.RearBarrel', 'Fresnel.RearLens')
    Kit.Weld('Fresnel.FrontTube', 'Fresnel.FrontGlass', 'Fresnel.Grip.Band', 'Fresnel.Grip.Ridge')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                        7 · TWIN-HEAD LED WORK LIGHT ON TELESCOPIC TRIPOD
#------------------------------------------------------------------------------------------------------------------------

def BuildTwinHeadWorkLight():
    """📝 The site work light: twin LED heads on a telescopic tripod column, modelled from the Defender /
       Garrison class schematics (twin 20 W heads, 0.86 to 1.75 m on the column, roughly 800 mm footprint).
       Each die-cast head pivots between cheek plates on the crossbar with a through-bolt and knob, its front
       lens is a frosted panel in a bezel, and its back carries seven heatsink fins. The column telescopes out
       of its outer tube under a clamp collar, and the three legs brace back to a sliding collar on the outer
       tube, so the whole stand folds flat like the real thing — minus the folding, which is rig, not geometry."""
    Kit = Part(
        'TwinHeadWorkLight',
        'Twin-Head LED Work Light',
        'Twin LED heads · heatsink fins · crossbar cheek pivots · telescopic column · braced tripod legs',
        'Work light: twin LED heads on a telescopic tripod stand.')

    Height = Kit.Parameter('WorkLight.Height', 1.550, 0.850, 1.800, 'floor to the crossbar centreline')
    CZ = Height.Current
    CrossHalf = 0.460

    #======================================================================================================================
    #  COLUMN — outer tube, clamp collar, telescoping inner tube and the crossbar mount block
    #======================================================================================================================
    OuterTop = CZ - 0.320
    Kit.Cylinder('Column.Outer', 'AnodizedBlack', FloorFrame((0.0, 0.0, 0.440)), 0.0210, OuterTop - 0.440, Inner=0.0170, Segments=24)
    Kit.Cylinder('Column.Collar', 'AnodizedBlack', FloorFrame((0.0, 0.0, OuterTop - 0.020)), 0.0270, 0.045,
                 Inner=0.0213, Segments=24)
    Knob(Kit, 'Column.ClampKnob', (0.027, 0.0, OuterTop + 0.002), 0.0130, 0.0120, (1.0, 0.0, 0.0), 'MattPlastic', 10)
    Kit.Cylinder('Column.Inner', 'BrushedSteel', FloorFrame((0.0, 0.0, OuterTop - 0.100)), 0.0165, CZ - 0.050 - OuterTop + 0.100,
                 Segments=20)
    Kit.Block('Column.MountBlock', 'AnodizedBlack', FloorFrame((0.0, 0.0, CZ - 0.074)), 0.070, 0.070, 0.060, Round=0.006)
    Kit.Cylinder('Column.Crossbar', 'BrushedSteel', FrameAt((0.0, -CrossHalf, CZ), (0.0, 1.0, 0.0)),
                 0.0140, 2.0 * CrossHalf, Segments=20)
    for Sign in (-1.0, 1.0):                                  # crossbar end caps
        Kit.Cylinder('Column.EndCap%s' % ('L' if Sign < 0 else 'R'), 'MattPlastic',
                     FrameAt((0.0, Sign * CrossHalf, CZ), (0.0, Sign, 0.0)), 0.0155, 0.010, Segments=16)

    #======================================================================================================================
    #  TRIPOD — hub, three legs rooted into it, feet, and braces back to a sliding collar
    #======================================================================================================================
    Kit.Cylinder('Stand.Hub', 'AnodizedBlack', FloorFrame((0.0, 0.0, 0.400)), 0.0340, 0.090, Inner=0.0215, Segments=24)
    Kit.Cylinder('Stand.BraceCollar', 'AnodizedBlack', FloorFrame((0.0, 0.0, 0.330)), 0.0300, 0.025,
                 Inner=0.0213, Segments=24)
    for Index in range(3):
        Yaw = math.radians(90.0 + 120.0 * Index)
        Out = (math.cos(Yaw), math.sin(Yaw))
        Top = (0.012 * Out[0], 0.012 * Out[1], 0.455)
        Foot = (0.440 * Out[0], 0.440 * Out[1], 0.015)
        Direction = Normalize((Foot[0] - Top[0], Foot[1] - Top[1], Foot[2] - Top[2]))
        Length = math.sqrt((Foot[0] - Top[0]) ** 2 + (Foot[1] - Top[1]) ** 2 + (Foot[2] - Top[2]) ** 2)
        Kit.Cylinder('Stand.Leg%d' % Index, 'AnodizedBlack', FrameAt(Top, Direction), 0.0155, Length, Segments=18)
        Kit.Cylinder('Stand.Foot%d' % Index, 'AnodizedBlack', FloorFrame((Foot[0], Foot[1], 0.005)), 0.0300, 0.010, Segments=20)
        Kit.Cylinder('Stand.Pad%d' % Index, 'GripRubber', FloorFrame((Foot[0], Foot[1], 0.0)), 0.0320, 0.006, Segments=20)
        #-- brace from the sliding collar to the leg's mid point, ending on both surfaces --------------------
        BraceStart = (0.0305 * Out[0], 0.0305 * Out[1], 0.345)
        LegMid = (Top[0] + 0.55 * (Foot[0] - Top[0]), Top[1] + 0.55 * (Foot[1] - Top[1]),
                  Top[2] + 0.55 * (Foot[2] - Top[2]))
        BraceDir = Normalize((LegMid[0] - BraceStart[0], LegMid[1] - BraceStart[1], LegMid[2] - BraceStart[2]))
        BraceLen = math.sqrt(sum((LegMid[Axis] - BraceStart[Axis]) ** 2 for Axis in range(3))) - 0.012
        Kit.Cylinder('Stand.Brace%d' % Index, 'BrushedSteel', FrameAt(BraceStart, BraceDir), 0.0060, BraceLen, Segments=12)

    #======================================================================================================================
    #  HEADS — twin die-cast lamps pivoting between cheek plates on the crossbar
    #======================================================================================================================
    for Side, Sign, YawDeg in (('Left', 1.0, 12.0), ('Right', -1.0, -12.0)):
        CentreY = Sign * 0.270
        Pivot = (0.020, CentreY, CZ + 0.045)
        #-- cheek plates rising from the crossbar to the pivot, the through-bolt and its two knobs --------------
        for PlateSign, PlateName in ((-1.0, 'In'), (1.0, 'Out')):
            PlateY = CentreY + Sign * PlateSign * 0.168
            Kit.Block('Mount.Plate%s%s' % (Side, PlateName), 'AnodizedBlack',
                      FloorFrame((0.020, PlateY, CZ - 0.010)), 0.100, 0.008, 0.075)
        for StubSign, StubName in ((-1.0, 'In'), (1.0, 'Out')):
            Kit.Cylinder('Mount.Bolt%s%s' % (Side, StubName), 'BrushedSteel',
                         FrameAt((0.020, CentreY + Sign * StubSign * 0.190, CZ + 0.045),
                                 (0.0, -Sign * StubSign, 0.0)), 0.0090, 0.036, Segments=16)
        for KnobSign, KnobName in ((-1.0, 'In'), (1.0, 'Out')):
            Knob(Kit, 'Mount.Knob%s%s' % (Side, KnobName), (0.020, CentreY + Sign * KnobSign * 0.190, CZ + 0.045),
                 0.0160, 0.0140, (0.0, Sign * KnobSign, 0.0), 'MattPlastic', 10)
        #-- the head itself, pitched down and yawed out, pivoting at its lower rear ---------------------------
        Pitch = math.radians(-18.0)
        Yaw = math.radians(YawDeg)
        Direction = (math.cos(Pitch) * math.cos(Yaw), math.cos(Pitch) * math.sin(Yaw), math.sin(Pitch))
        Head = FrameAt(Pivot, Direction, (0.0, 0.0, 1.0))
        HousingFrame = Frame(Head.Place((0.055, 0.0, -0.012)), Head.XAxis, Head.YAxis, Head.ZAxis)
        Kit.Loft('Head%s.Housing' % Side, 'AnodizedBlack', HousingFrame, [
            (RoundedRectangle(0.135, 0.290, 0.014), -0.0325),
            (RoundedRectangle(0.145, 0.300, 0.016), -0.026),
            (RoundedRectangle(0.145, 0.300, 0.016), 0.020),
            (RoundedRectangle(0.138, 0.292, 0.014), 0.0325)], ArcSegments=6)
        Kit.Profile('Head%s.Panel' % Side, 'LampEmissive',
                    Frame(Head.Place((0.055, 0.0, 0.0205)), Head.XAxis, Head.YAxis, Head.ZAxis),
                    RoundedRectangle(0.122, 0.276, 0.010), 0.004)
        Kit.Profile('Head%s.Bezel' % Side, 'MattPlastic',
                    Frame(Head.Place((0.055, 0.0, 0.0205)), Head.XAxis, Head.YAxis, Head.ZAxis),
                    RoundedRectangle(0.145, 0.300, 0.016), 0.007,
                    Inner=RoundedRectangle(0.122, 0.276, 0.010))
        for FinIndex in range(7):                              # heatsink fins across the back
            Kit.Block('Head%s.Fin%d' % (Side, FinIndex), 'AnodizedBlack',
                      Frame(Head.Place((0.055, -0.120 + 0.040 * FinIndex, -0.0625)),
                            Head.XAxis, Head.YAxis, Head.ZAxis),
                      0.115, 0.004, 0.018)
        for BossSign, BossName in ((-1.0, 'In'), (1.0, 'Out')):   # pivot bosses bored for the through-bolt
            BossSpot = Add(Head.Place((0.0, 0.0, 0.0)), (0.0, Sign * BossSign * 0.150, 0.0))
            Kit.Cylinder('Head%s.Boss%s' % (Side, BossName), 'AnodizedBlack',
                         FrameAt(BossSpot, (0.0, Sign * BossSign, 0.0)), 0.0170, 0.014,
                         Inner=0.0095, Segments=20)
        #-- cable gland, stub and mains tail out of the back of the head ---------------------------------------
        Kit.Cylinder('Head%s.Gland' % Side, 'AnodizedBlack',
                     FrameAt(Head.Place((0.0, 0.060, -0.052)), Head.ZAxis), 0.0100, 0.014,
                     Inner=0.0075, Segments=16)
        Kit.Pipe('Head%s.Stub' % Side, 'CableJacket',
                 [Head.Place((0.0, 0.060, -0.050)), Head.Place((0.0, 0.060, -0.078))], 0.0062, Segments=10)
        PowerCable(Kit, 'Head%s.MainsTail' % Side, Head.Place((0.0, 0.060, -0.076)),
                   (0.18 * Sign, -0.34, 0.008), 0.34, 0.0062)
        Kit.Weld('Head%s.Stub' % Side, 'Head%s.MainsTail' % Side)
        Kit.Weld('Head%s.Housing' % Side, 'Head%s.Bezel' % Side, 'Head%s.Fin*' % Side,
                 'Head%s.Boss*' % Side, 'Head%s.Gland' % Side)

    Kit.Note('WorkLight.Height drives the telescoping inner column and the crossbar together.')
    Kit.Weld('Column.MountBlock', 'Column.Inner', 'Column.Crossbar', 'Column.EndCap*',
             'Mount.Plate*', 'Mount.Bolt*')
    Kit.Weld('Stand.Hub', 'Column.Outer', 'Stand.Leg*', 'Stand.Foot*', 'Stand.Pad*', 'Stand.Brace*')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                    8 · RECTANGULAR SOFTBOX 60X90 (KEY / FILL CLASS)
#------------------------------------------------------------------------------------------------------------------------

def BuildRectangularSoftbox():
    """📝 The studio rectangular softbox: a landscape 900 x 600 mm aperture, 480 mm deep, modelled after the
       Aputure Light Box 60x90 / Chimera Super Pro Small schematic — a machined four-rod Bowens speedring on a
       COB studio monolight, four bowed spring-steel corner rods threaded through mid-span keeper straps into
       capped corner boots, and an open recessed diffusion face inside a deep velcro-lined valance lip, hung in
       a yoke on a three-riser stand with a column-clamped V-mount control ballast."""
    Kit = Part(
        'RectangularSoftbox',
        'Rectangular Softbox 60x90',
        '900 x 600 mm landscape aperture · four-rod Bowens speedring · recessed front diffuser · velcro valance · COB monolight · ballast · stand',
        'Key/fill light: landscape 60x90 rectangular softbox with recessed diffusion on a COB monolight, ballast and stand.')

    StandHeight = Kit.Parameter('RectBox.StandHeight', 1.800, 1.000, 2.800, 'floor to the tilt axis')
    BoxWidth = Kit.Parameter('RectBox.Width', 0.900, 0.500, 1.400, 'aperture width, horizontal')
    BoxHeight = Kit.Parameter('RectBox.Height', 0.600, 0.350, 1.000, 'aperture height, vertical')
    BoxDepth = Kit.Parameter('RectBox.Depth', 0.480, 0.280, 0.750, 'speedring face to front valance lip')

    Axis = StandHeight.Current
    Width = BoxWidth.Current
    Height = BoxHeight.Current
    Depth = BoxDepth.Current

    LightStand(Kit, 'Stand', (0.0, 0.0, 0.0), Axis - 0.130, 3, 0.550, 2, 0.023)

    #-- Head frame: x horizontal across width, y upward across height, z forward along the tilted beam ---------
    Beam = BeamFrame((0.0, 0.0, Axis), -16.0)
    Balance = 0.055
    Origin = Beam.Place((0.0, 0.0, Balance))
    Head = Frame(Origin, (0.0, 1.0, 0.0), Beam.XAxis, Beam.ZAxis)
    Rearward = Scale(Head.ZAxis, -1.0)

    #======================================================================================================================
    #  COB STUDIO MONOLIGHT — finned barrel, Bowens nose, bail handle, OLED control rear and COB emitter
    #======================================================================================================================
    Kit.Revolve('Head.Monoblock', 'CameraShell', FrameAt(Head.Place((0.0, 0.0, -0.215)), Head.ZAxis),
                RoundedLathe([(0.0, 0.0), (0.074, 0.0), (0.082, 0.016), (0.082, 0.195), (0.068, 0.215),
                              (0.068, 0.237), (0.054, 0.237), (0.054, 0.215), (0.0, 0.215)], 0.003, Skip=(0, 8)), 40)
    Kit.Revolve('Head.AccentRing', 'SignalRed', FrameAt(Head.Place((0.0, 0.0, -0.028)), Head.ZAxis),
                Lathe([(0.0824, 0.0), (0.0856, 0.0), (0.0856, 0.0065), (0.0824, 0.0065)]), 40)
    Fin = Kit.Revolve('Head.CoolingFin', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, -0.176)), Head.ZAxis),
                      Lathe([(0.0805, 0.0), (0.0915, 0.0), (0.0915, 0.0055), (0.0805, 0.0055)]), 40)
    Kit.Linear(Fin, 6, Head.ZAxis, 0.016)

    for Tag, PostZ in (('Rear', -0.180), ('Front', -0.064)):
        Kit.Cylinder('Head.HandlePost%s' % Tag, 'AnodizedBlack',
                     FrameAt(Head.Place((0.0, 0.078, PostZ)), Head.YAxis), 0.0090, 0.044, Segments=16)
    Kit.Cylinder('Head.HandleBar', 'AnodizedBlack',
                 FrameAt(Head.Place((0.0, 0.118, -0.190)), Head.ZAxis), 0.0085, 0.136, Segments=18)
    Sleeve(Kit, 'Head.HandleGrip', Head.Place((0.0, 0.118, -0.164)), Head.ZAxis,
           0.0089, 0.0135, 0.084, 'GripRubber')

    Kit.Block('Head.Display', 'ScreenPanel',
              FrameAt(Head.Place((0.0, 0.018, -0.2154)), Rearward, Head.XAxis),
              0.054, 0.028, 0.0022, Round=0.003)
    Knob(Kit, 'Head.DimmerKnob', Head.Place((-0.024, -0.020, -0.224)), 0.013, 0.011,
         Rearward, 'AnodizedBlack', 10, Stem=0.010)
    Knob(Kit, 'Head.CctKnob', Head.Place((0.024, -0.020, -0.224)), 0.013, 0.011,
         Rearward, 'SatinAluminium', 10, Stem=0.010)
    Sleeve(Kit, 'Head.Gland', Head.Place((0.0, -0.050, -0.212)), Rearward,
           0.0060, 0.0115, 0.020, 'AnodizedBlack')
    Kit.Revolve('Head.Lamp', 'LampEmissive', FrameAt(Head.Place((0.0, 0.0, 0.0005)), Head.ZAxis),
                Lathe([(0.0, 0.0), (0.046, 0.0), (0.046, 0.011), (0.038, 0.017), (0.0, 0.0175)]), 32)

    #======================================================================================================================
    #  YOKE AND TRUNNIONS — bored bearing bosses clear of the tilt-handle stems
    #======================================================================================================================
    Yoke(Kit, 'Yoke', (0.0, 0.0, Axis), 0.228, 0.125, 'AnodizedBlack', 0.009, 0.032, Trunnion=0.0190)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Cylinder('Head.Trunnion%s' % Side, 'BrushedSteel',
                     FrameAt((0.0, Sign * 0.078, Axis), (0.0, Sign, 0.0)), 0.0184, 0.0354, Segments=20)

    #======================================================================================================================
    #  BOWENS FOUR-ROD SPEEDRING, TENSIONED LOFT SKIN, CORNER RODS AND RECESSED VALANCE DIFFUSER
    #======================================================================================================================
    Throat = 0.026
    ValanceDepth = 0.048
    SkinDepth = max(0.180, Depth - ValanceDepth)
    FrontZ = Throat + SkinDepth
    RodRadius = 0.0038
    Diag = math.sqrt(0.5)

    Kit.Revolve('Ring.Plate', 'SatinAluminium', FrameAt(Head.Place((0.0, 0.0, 0.0)), Head.ZAxis),
                Lathe([(0.0685, 0.0), (0.108, 0.0), (0.108, Throat), (0.0685, Throat)]), 44)

    Stations = (0.00, 0.08, 0.18, 0.30, 0.44, 0.59, 0.74, 0.88, 1.00)

    def SectionGeometry(Fraction):
        Curve = math.sin(0.5 * math.pi * Fraction) ** 0.78
        SpanW = 0.204 + (Width - 0.204) * Curve
        SpanH = 0.196 + (Height - 0.196) * Curve
        CornerR = 0.094 + (0.036 - 0.094) * (Fraction ** 0.65)
        CornerR = min(CornerR, 0.48 * min(SpanW, SpanH))
        return SpanW, SpanH, CornerR

    def HoodLoop(SpanW, SpanH, CornerR, EdgeSteps=5, ArcSteps=6):
        HalfW, HalfH = 0.5 * SpanW, 0.5 * SpanH
        InnerW, InnerH = HalfW - CornerR, HalfH - CornerR
        Points = []
        ArcSpec = (
            (-InnerW, -InnerH, math.pi, 1.5 * math.pi, (-InnerW, -HalfH), (InnerW, -HalfH)),
            (InnerW, -InnerH, 1.5 * math.pi, 2.0 * math.pi, (HalfW, -InnerH), (HalfW, InnerH)),
            (InnerW, InnerH, 0.0, 0.5 * math.pi, (InnerW, HalfH), (-InnerW, HalfH)),
            (-InnerW, InnerH, 0.5 * math.pi, math.pi, (-HalfW, InnerH), (-HalfW, -InnerH)),
        )
        for CX, CY, A0, A1, SideStart, SideEnd in ArcSpec:
            for Step in range(ArcSteps):
                Angle = A0 + (A1 - A0) * (Step / ArcSteps)
                Points.append((CX + CornerR * math.cos(Angle), CY + CornerR * math.sin(Angle)))
            for Step in range(EdgeSteps):
                Blend = Step / EdgeSteps
                Points.append((SideStart[0] + (SideEnd[0] - SideStart[0]) * Blend,
                               SideStart[1] + (SideEnd[1] - SideStart[1]) * Blend))
        return PolygonLoop(Points)

    LoftSections = []
    for Fraction in Stations:
        SpanW, SpanH, CornerR = SectionGeometry(Fraction)
        LoftSections.append((HoodLoop(SpanW, SpanH, CornerR), Throat + Fraction * SkinDepth))
    Kit.Loft('Box.Skin', 'BlackFabric', Head, LoftSections, ArcSegments=6)

    #-- Recessed front mouth: black valance skirt, silver inner baffle trim, velcro strip and taut cloth ------
    Kit.Profile('Box.Valance', 'BlackFabric',
                Frame(Head.Place((0.0, 0.0, FrontZ - 0.004)), Head.XAxis, Head.YAxis, Head.ZAxis),
                RoundedRectangle(Width, Height, 0.036), ValanceDepth + 0.004,
                Inner=RoundedRectangle(Width - 0.028, Height - 0.028, 0.022))
    Kit.Profile('Box.Diffusion', 'DiffusionCloth',
                Frame(Head.Place((0.0, 0.0, FrontZ + 0.0005)), Head.XAxis, Head.YAxis, Head.ZAxis),
                RoundedRectangle(Width - 0.030, Height - 0.030, 0.021), 0.0040)
    Kit.Profile('Box.ReflectorTrim', 'SilverFabric',
                Frame(Head.Place((0.0, 0.0, FrontZ + 0.0050)), Head.XAxis, Head.YAxis, Head.ZAxis),
                RoundedRectangle(Width - 0.0288, Height - 0.0288, 0.0216), 0.0065,
                Inner=RoundedRectangle(Width - 0.0324, Height - 0.0324, 0.0198))
    Kit.Profile('Box.Velcro', 'MattPlastic',
                Frame(Head.Place((0.0, 0.0, FrontZ + 0.0125)), Head.XAxis, Head.YAxis, Head.ZAxis),
                RoundedRectangle(Width - 0.0288, Height - 0.0288, 0.0216), 0.0260,
                Inner=RoundedRectangle(Width - 0.0324, Height - 0.0324, 0.0198))
    Kit.Profile('Box.Piping', 'GripRubber',
                Frame(Head.Place((0.0, 0.0, FrontZ + ValanceDepth + 0.0004)), Head.XAxis, Head.YAxis, Head.ZAxis),
                RoundedRectangle(Width + 0.002, Height + 0.002, 0.037), 0.0048,
                Inner=RoundedRectangle(Width - 0.028, Height - 0.028, 0.022))

    #-- Four corner tension rods, angled bored speedring sockets, mid-span keepers and capped corner boots -----
    def CornerRodPoint(Fraction, SX, SY):
        SpanW, SpanH, CornerR = SectionGeometry(Fraction)
        Offset = RodRadius + 0.0012
        CornerX = SX * (0.5 * SpanW - CornerR + CornerR * Diag + Offset * Diag)
        CornerY = SY * (0.5 * SpanH - CornerR + CornerR * Diag + Offset * Diag)
        return Head.Place((CornerX, CornerY, Throat + Fraction * SkinDepth))

    RodStations = (0.08, 0.16, 0.25, 0.35, 0.45, 0.55, 0.65, 0.74, 0.82, 0.89, 0.95, 1.00)
    Corners = (('NE', 1.0, 1.0), ('NW', -1.0, 1.0), ('SW', -1.0, -1.0), ('SE', 1.0, -1.0))
    for Index, (Tag, SX, SY) in enumerate(Corners, start=1):
        Root = Head.Place((SX * 0.0805, SY * 0.0805, 0.013))
        First = CornerRodPoint(RodStations[0], SX, SY)
        SocketAxis = Normalize(Subtract(First, Root))
        SocketSeat = Subtract(Root, Scale(SocketAxis, 0.008))
        Sleeve(Kit, 'Ring.Socket%d' % Index, SocketSeat, SocketAxis,
               RodRadius + 0.0005, 0.0096, 0.030, 'AnodizedBlack')

        #-- quick-release latch boss and thumbscrew set on the speedring wall beside each rod socket ----------
        LatchAngle = math.atan2(SY, SX) + 0.28 * SX * SY
        LatchOut = Normalize(Add(Scale(Head.XAxis, math.cos(LatchAngle)),
                                 Scale(Head.YAxis, math.sin(LatchAngle))))
        LatchIn = Scale(LatchOut, -1.0)
        Sleeve(Kit, 'Ring.LatchBoss%d' % Index,
               Head.Place((0.106 * math.cos(LatchAngle), 0.106 * math.sin(LatchAngle), 0.011)),
               LatchOut, 0.0043, 0.0086, 0.016, 'SatinAluminium')
        ThumbScrew(Kit, 'Ring.Latch%d' % Index,
                   Head.Place((0.132 * math.cos(LatchAngle), 0.132 * math.sin(LatchAngle), 0.011)),
                   LatchIn, 0.0085)

        Trail = [Root] + [CornerRodPoint(Fraction, SX, SY) for Fraction in RodStations]
        SpanW, SpanH, CornerR = SectionGeometry(1.00)
        Offset = RodRadius + 0.0012
        TipX = SX * (0.5 * SpanW - CornerR + CornerR * Diag + Offset * Diag)
        TipY = SY * (0.5 * SpanH - CornerR + CornerR * Diag + Offset * Diag)
        Trail.append(Head.Place((TipX, TipY, FrontZ + 0.028)))
        Kit.Pipe('Box.Rod%s' % Tag, 'BrushedSteel', Trail, RodRadius, 10)

        #-- mid-span sewn webbing keeper strap bored for the corner rod ----------------------------------------
        MidA = CornerRodPoint(0.45, SX, SY)
        MidB = CornerRodPoint(0.55, SX, SY)
        MidDir = Normalize(Subtract(MidB, MidA))
        MidCentre = Scale(Add(MidA, MidB), 0.5)
        Sleeve(Kit, 'Box.Keeper%s' % Tag, Subtract(MidCentre, Scale(MidDir, 0.016)), MidDir,
               RodRadius + 0.0005, 0.0074, 0.032, 'BlackFabric')

        #-- capped Hypalon corner boot at the front valance skirt ---------------------------------------------
        Sleeve(Kit, 'Box.Boot%s' % Tag, Head.Place((TipX, TipY, FrontZ + 0.004)), Head.ZAxis,
               RodRadius + 0.0005, 0.0086, 0.026, 'AnodizedBlack')
        Kit.Cylinder('Box.BootCap%s' % Tag, 'AnodizedBlack',
                     FrameAt(Head.Place((TipX, TipY, FrontZ + 0.030)), Head.ZAxis), 0.0086, 0.006, Segments=16)

    #======================================================================================================================
    #  COLUMN-CLAMPED STUDIO CONTROL BALLAST, HEAD UMBILICAL AND FLOOR MAINS LEAD
    #======================================================================================================================
    BallastZ = 0.330 + 0.280 * (Axis - 1.000)
    Sleeve(Kit, 'Ballast.Clamp', (0.0, 0.0, BallastZ - 0.022), (0.0, 0.0, 1.0),
           0.0235, 0.0315, 0.044, 'AnodizedBlack')
    Knob(Kit, 'Ballast.ClampKnob', (0.0405, 0.0, BallastZ), 0.015, 0.012,
         (1.0, 0.0, 0.0), 'AnodizedBlack', 8, Stem=0.010)
    Kit.Block('Ballast.Arm', 'AnodizedBlack', FloorFrame((-0.046, 0.0, BallastZ - 0.015)),
              0.034, 0.026, 0.030, Round=0.004)
    Kit.Block('Ballast.Case', 'CameraShell', FloorFrame((-0.100, 0.0, BallastZ - 0.095)),
              0.078, 0.112, 0.190, Round=0.010)
    BallastFin = Kit.Block('Ballast.Fin', 'AnodizedBlack', FloorFrame((-0.142, -0.040, BallastZ - 0.075)),
                           0.008, 0.004, 0.150, Round=0.001)
    Kit.Linear(BallastFin, 9, (0.0, 1.0, 0.0), 0.010)
    Kit.Block('Ballast.Screen', 'ScreenPanel',
              FrameAt((-0.100, -0.0564, BallastZ + 0.028), (0.0, -1.0, 0.0), (1.0, 0.0, 0.0)),
              0.046, 0.030, 0.0022, Round=0.003)
    Knob(Kit, 'Ballast.Dial', (-0.100, -0.065, BallastZ - 0.026), 0.014, 0.011,
         (0.0, -1.0, 0.0), 'AnodizedBlack', 10, Stem=0.010)
    Kit.Block('Ballast.VMount', 'AnodizedBlack', FloorFrame((-0.100, 0.059, BallastZ - 0.040)),
              0.048, 0.008, 0.080, Round=0.004)
    Kit.Block('Ballast.Release', 'AnodizedBlue',
              FrameAt((-0.100, 0.0634, BallastZ + 0.016), (0.0, 1.0, 0.0), (1.0, 0.0, 0.0)),
              0.022, 0.012, 0.005, Round=0.002)
    Sleeve(Kit, 'Ballast.TopGland', (-0.100, 0.0, BallastZ + 0.092), (0.0, 0.0, 1.0),
           0.0060, 0.0120, 0.022, 'AnodizedBlack')
    Sleeve(Kit, 'Ballast.BotGland', (-0.100, 0.0, BallastZ - 0.092), (0.0, 0.0, -1.0),
           0.0060, 0.0120, 0.022, 'AnodizedBlack')

    def BezierSpan(P0, P1, P2, P3, Steps=16):
        Points = []
        for Step in range(Steps + 1):
            T = Step / Steps
            U = 1.0 - T
            W0, W1, W2, W3 = U * U * U, 3.0 * U * U * T, 3.0 * U * T * T, T * T * T
            Points.append((W0 * P0[0] + W1 * P1[0] + W2 * P2[0] + W3 * P3[0],
                           W0 * P0[1] + W1 * P1[1] + W2 * P2[1] + W3 * P3[1],
                           W0 * P0[2] + W1 * P1[2] + W2 * P2[2] + W3 * P3[2]))
        return Points

    UmbStart = Head.Place((0.0, -0.050, -0.246))
    UmbEnd = (-0.100, 0.0, BallastZ + 0.140)
    UmbilicalTrail = (
        [Head.Place((0.0, -0.050, -0.2165))]
        + BezierSpan(UmbStart, (-0.310, -0.065, Axis - 0.060), (-0.235, -0.055, BallastZ + 0.340), UmbEnd, 18)
        + [(-0.100, 0.0, BallastZ + 0.0965)]
    )
    Kit.Pipe('Head.Umbilical', 'CableJacket', UmbilicalTrail, 0.0052, Segments=10)

    MainsDrop = (-0.100, 0.0, BallastZ - 0.140)
    MainsTouch = (-0.335, -0.175, 0.0055)
    MainsTrail = (
        [(-0.100, 0.0, BallastZ - 0.0965)]
        + BezierSpan(MainsDrop, (-0.100, -0.025, max(0.060, BallastZ - 0.340)),
                     (-0.235, -0.125, 0.0055), MainsTouch, 16)
        + BezierSpan(MainsTouch, (-0.405, -0.210, 0.0055),
                     (-0.470, -0.215, 0.0055), (-0.535, -0.185, 0.0055), 8)[1:]
    )
    Kit.Pipe('Ballast.MainsTail', 'CableJacket', MainsTrail, 0.0052, Segments=10)

    Kit.Note('RectBox.Width, RectBox.Height and RectBox.Depth drive the tensioned hood loft, corner rod cage and recessed valance together.')
    Kit.Weld('Head.Monoblock', 'Head.CoolingFin', 'Head.Trunnion*', 'Head.HandlePost*', 'Head.HandleBar',
             'Head.DimmerKnob.Stem', 'Head.CctKnob.Stem', 'Head.Gland')
    Kit.Weld('Ring.Plate', 'Ring.Socket*', 'Ring.LatchBoss*')
    Kit.Weld('Box.Skin', 'Box.Valance', 'Box.Keeper*', 'Box.Boot*', 'Box.BootCap*')
    Kit.Weld('Ballast.Clamp', 'Ballast.ClampKnob.Stem', 'Ballast.Arm', 'Ballast.Case', 'Ballast.Fin',
             'Ballast.Dial.Stem', 'Ballast.VMount', 'Ballast.TopGland', 'Ballast.BotGland')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                     9 · SLIM RECTANGULAR SOFTBOX (POCKET COB CLASS)
#------------------------------------------------------------------------------------------------------------------------

def BuildSlimSoftbox():
    """📝 The slim rectangular softbox: a shallow 800 x 520 mm landscape modifier (235 mm deep) paired with an
       ultra-compact 92 mm x 74 mm pocket COB LED head (Amaran 60x S / Forza 60C / ML100Bi class) on a single-stem
       disc-knuckle stand mount. Built specifically for tight studio sets where a full-depth monolight and bulky
       U-yoke overhang too far behind the speedring."""
    Kit = Part(
        'SlimSoftbox',
        'Slim Softbox 52x80',
        '800 x 520 mm shallow rectangular aperture · ultra-compact pocket COB head · compact four-rod speedring · disc tilt knuckle · stand',
        'Slim key/fill light: shallow rectangular softbox on a thin pocket COB LED head and compact stand.')

    StandHeight = Kit.Parameter('SlimBox.StandHeight', 1.740, 1.000, 2.700, 'floor to the disc-knuckle tilt pivot')
    BoxWidth = Kit.Parameter('SlimBox.Width', 0.800, 0.450, 1.250, 'aperture width, horizontal')
    BoxHeight = Kit.Parameter('SlimBox.Height', 0.520, 0.300, 0.900, 'aperture height, vertical')
    BoxDepth = Kit.Parameter('SlimBox.Depth', 0.235, 0.160, 0.420, 'speedring face to slim front lip')

    Axis = StandHeight.Current
    Width = BoxWidth.Current
    Height = BoxHeight.Current
    Depth = BoxDepth.Current

    #-- Lightweight three-riser stand: spigot seats cleanly in the slim mini-yoke socket ----------------------
    LightStand(Kit, 'Stand', (0.0, 0.0, 0.0), Axis - 0.079, 3, 0.460, 2, 0.018)

    Beam = BeamFrame((0.0, 0.0, Axis), -14.0)
    Balance = 0.042
    HeadOrigin = Beam.Place((0.0, 0.0, Balance))
    Head = Frame(HeadOrigin, (0.0, 1.0, 0.0), Beam.XAxis, Beam.ZAxis)
    Rearward = Scale(Head.ZAxis, -1.0)

    #======================================================================================================================
    #  COMPACT MINI-YOKE AND TRUNNIONS — half the span and bulk of a full monolight bracket
    #======================================================================================================================
    Yoke(Kit, 'Yoke', (0.0, 0.0, Axis), 0.124, 0.076, 'AnodizedBlack', 0.007, 0.022, Trunnion=0.0110)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Cylinder('Head.Trunnion%s' % Side, 'BrushedSteel',
                     FrameAt((0.0, Sign * 0.043, Axis), (0.0, Sign, 0.0)), 0.0105, 0.0184, Segments=18)

    #======================================================================================================================
    #  ULTRA-THIN POCKET COB LED HEAD — 92 mm diameter x 74 mm thin behind the compact speedring
    #======================================================================================================================
    Kit.Revolve('Head.Body', 'CameraShell', FrameAt(Head.Place((0.0, 0.0, -0.074)), Head.ZAxis),
                RoundedLathe([(0.0, 0.0), (0.041, 0.0), (0.046, 0.007), (0.046, 0.068), (0.044, 0.074),
                              (0.044, 0.088), (0.034, 0.088), (0.034, 0.074), (0.0, 0.074)], 0.0025, Skip=(0, 8)), 36)
    Kit.Revolve('Head.TrimRing', 'AnodizedBlue', FrameAt(Head.Place((0.0, 0.0, -0.013)), Head.ZAxis),
                Lathe([(0.0464, 0.0), (0.0484, 0.0), (0.0484, 0.0045), (0.0464, 0.0045)]), 36)
    SlimFin = Kit.Revolve('Head.CoolingFin', 'AnodizedBlack', FrameAt(Head.Place((0.0, 0.0, -0.066)), Head.ZAxis),
                          Lathe([(0.045, 0.0), (0.0495, 0.0), (0.0495, 0.0035), (0.045, 0.0035)]), 36)
    Kit.Linear(SlimFin, 2, Head.ZAxis, 0.009)

    Kit.Block('Head.Display', 'ScreenPanel',
              FrameAt(Head.Place((0.0, 0.011, -0.0744)), Rearward, Head.XAxis),
              0.032, 0.015, 0.0018, Round=0.002)
    Knob(Kit, 'Head.DimmerKnob', Head.Place((0.014, -0.012, -0.081)), 0.0095, 0.0085,
         Rearward, 'AnodizedBlack', 10, Stem=0.008)
    Sleeve(Kit, 'Head.Gland', Head.Place((-0.014, -0.018, -0.071)), Rearward,
           0.0048, 0.0090, 0.016, 'AnodizedBlack')
    Kit.Revolve('Head.Lamp', 'LampEmissive', FrameAt(Head.Place((0.0, 0.0, 0.0005)), Head.ZAxis),
                Lathe([(0.0, 0.0), (0.029, 0.0), (0.029, 0.008), (0.023, 0.012), (0.0, 0.0125)]), 28)

    #======================================================================================================================
    #  COMPACT SPEEDRING AND SHALLOW LOW-PROFILE SOFTBOX HOOD
    #======================================================================================================================
    Throat = 0.020
    ValanceDepth = 0.022
    SkinDepth = max(0.120, Depth - ValanceDepth)
    FrontZ = Throat + SkinDepth
    RodRadius = 0.0026
    Diag = math.sqrt(0.5)

    Kit.Revolve('Ring.Plate', 'SatinAluminium', FrameAt(Head.Place((0.0, 0.0, 0.0)), Head.ZAxis),
                Lathe([(0.0445, 0.0), (0.0680, 0.0), (0.0680, Throat), (0.0445, Throat)]), 40)

    Stations = (0.00, 0.09, 0.20, 0.34, 0.50, 0.67, 0.84, 1.00)

    def SectionGeometry(Fraction):
        Curve = math.sin(0.5 * math.pi * Fraction) ** 0.72
        SpanW = 0.132 + (Width - 0.132) * Curve
        SpanH = 0.128 + (Height - 0.128) * Curve
        CornerR = 0.061 + (0.028 - 0.061) * (Fraction ** 0.65)
        CornerR = min(CornerR, 0.48 * min(SpanW, SpanH))
        return SpanW, SpanH, CornerR

    def HoodLoop(SpanW, SpanH, CornerR, EdgeSteps=5, ArcSteps=6):
        HalfW, HalfH = 0.5 * SpanW, 0.5 * SpanH
        InnerW, InnerH = HalfW - CornerR, HalfH - CornerR
        Points = []
        ArcSpec = (
            (-InnerW, -InnerH, math.pi, 1.5 * math.pi, (-InnerW, -HalfH), (InnerW, -HalfH)),
            (InnerW, -InnerH, 1.5 * math.pi, 2.0 * math.pi, (HalfW, -InnerH), (HalfW, InnerH)),
            (InnerW, InnerH, 0.0, 0.5 * math.pi, (InnerW, HalfH), (-InnerW, HalfH)),
            (-InnerW, InnerH, 0.5 * math.pi, math.pi, (-HalfW, InnerH), (-HalfW, -InnerH)),
        )
        for CX, CY, A0, A1, SideStart, SideEnd in ArcSpec:
            for Step in range(ArcSteps):
                Angle = A0 + (A1 - A0) * (Step / ArcSteps)
                Points.append((CX + CornerR * math.cos(Angle), CY + CornerR * math.sin(Angle)))
            for Step in range(EdgeSteps):
                Blend = Step / EdgeSteps
                Points.append((SideStart[0] + (SideEnd[0] - SideStart[0]) * Blend,
                               SideStart[1] + (SideEnd[1] - SideStart[1]) * Blend))
        return PolygonLoop(Points)

    LoftSections = []
    for Fraction in Stations:
        SpanW, SpanH, CornerR = SectionGeometry(Fraction)
        LoftSections.append((HoodLoop(SpanW, SpanH, CornerR), Throat + Fraction * SkinDepth))
    Kit.Loft('Box.Skin', 'BlackFabric', Head, LoftSections, ArcSegments=6)

    Kit.Profile('Box.Valance', 'BlackFabric',
                Frame(Head.Place((0.0, 0.0, FrontZ - 0.003)), Head.XAxis, Head.YAxis, Head.ZAxis),
                RoundedRectangle(Width, Height, 0.028), ValanceDepth + 0.003,
                Inner=RoundedRectangle(Width - 0.022, Height - 0.022, 0.018))
    Kit.Profile('Box.Diffusion', 'DiffusionCloth',
                Frame(Head.Place((0.0, 0.0, FrontZ + 0.0004)), Head.XAxis, Head.YAxis, Head.ZAxis),
                RoundedRectangle(Width - 0.024, Height - 0.024, 0.017), 0.0032)
    Kit.Profile('Box.Velcro', 'MattPlastic',
                Frame(Head.Place((0.0, 0.0, FrontZ + 0.0055)), Head.XAxis, Head.YAxis, Head.ZAxis),
                RoundedRectangle(Width - 0.0228, Height - 0.0228, 0.0176), 0.0130,
                Inner=RoundedRectangle(Width - 0.0258, Height - 0.0258, 0.0160))
    Kit.Profile('Box.Piping', 'GripRubber',
                Frame(Head.Place((0.0, 0.0, FrontZ + ValanceDepth + 0.0004)), Head.XAxis, Head.YAxis, Head.ZAxis),
                RoundedRectangle(Width + 0.0016, Height + 0.0016, 0.029), 0.0036,
                Inner=RoundedRectangle(Width - 0.022, Height - 0.022, 0.018))

    def CornerRodPoint(Fraction, SX, SY):
        SpanW, SpanH, CornerR = SectionGeometry(Fraction)
        Offset = RodRadius + 0.0010
        CornerX = SX * (0.5 * SpanW - CornerR + CornerR * Diag + Offset * Diag)
        CornerY = SY * (0.5 * SpanH - CornerR + CornerR * Diag + Offset * Diag)
        return Head.Place((CornerX, CornerY, Throat + Fraction * SkinDepth))

    RodStations = (0.09, 0.18, 0.28, 0.39, 0.50, 0.62, 0.73, 0.83, 0.92, 1.00)
    Corners = (('NE', 1.0, 1.0), ('NW', -1.0, 1.0), ('SW', -1.0, -1.0), ('SE', 1.0, -1.0))
    for Index, (Tag, SX, SY) in enumerate(Corners, start=1):
        Root = Head.Place((SX * 0.0515, SY * 0.0515, 0.010))
        First = CornerRodPoint(RodStations[0], SX, SY)
        SocketAxis = Normalize(Subtract(First, Root))
        SocketSeat = Subtract(Root, Scale(SocketAxis, 0.006))
        Sleeve(Kit, 'Ring.Socket%d' % Index, SocketSeat, SocketAxis,
               RodRadius + 0.0004, 0.0068, 0.022, 'AnodizedBlack')

        Trail = [Root] + [CornerRodPoint(Fraction, SX, SY) for Fraction in RodStations]
        SpanW, SpanH, CornerR = SectionGeometry(1.00)
        Offset = RodRadius + 0.0010
        TipX = SX * (0.5 * SpanW - CornerR + CornerR * Diag + Offset * Diag)
        TipY = SY * (0.5 * SpanH - CornerR + CornerR * Diag + Offset * Diag)
        Trail.append(Head.Place((TipX, TipY, FrontZ + 0.015)))
        Kit.Pipe('Box.Rod%s' % Tag, 'BrushedSteel', Trail, RodRadius, 10)

        Sleeve(Kit, 'Box.Boot%s' % Tag, Head.Place((TipX, TipY, FrontZ + 0.002)), Head.ZAxis,
               RodRadius + 0.0004, 0.0062, 0.015, 'AnodizedBlack')
        Kit.Cylinder('Box.BootCap%s' % Tag, 'AnodizedBlack',
                     FrameAt(Head.Place((TipX, TipY, FrontZ + 0.017)), Head.ZAxis), 0.0062, 0.004, Segments=14)

    #-- Thin single power lead from the pocket head's rear gland straight down to the floor --------------------
    def BezierSpan(P0, P1, P2, P3, Steps=18):
        Points = []
        for Step in range(Steps + 1):
            T = Step / Steps
            U = 1.0 - T
            W0, W1, W2, W3 = U * U * U, 3.0 * U * U * T, 3.0 * U * T * T, T * T * T
            Points.append((W0 * P0[0] + W1 * P1[0] + W2 * P2[0] + W3 * P3[0],
                           W0 * P0[1] + W1 * P1[1] + W2 * P2[1] + W3 * P3[1],
                           W0 * P0[2] + W1 * P1[2] + W2 * P2[2] + W3 * P3[2]))
        return Points

    GlandExit = Head.Place((-0.014, -0.018, -0.094))
    FloorLanding = (-0.285, -0.155, 0.0044)
    CableTrail = (
        [Head.Place((-0.014, -0.018, -0.0755))]
        + BezierSpan(GlandExit, (-0.165, -0.055, Axis - 0.280), (-0.165, -0.115, 0.240), FloorLanding, 20)
        + BezierSpan(FloorLanding, (-0.355, -0.185, 0.0044), (-0.420, -0.190, 0.0044), (-0.480, -0.165, 0.0044), 8)[1:]
    )
    Kit.Pipe('Head.MainsTail', 'CableJacket', CableTrail, 0.0040, Segments=10)

    Kit.Note('SlimBox.Width, SlimBox.Height and SlimBox.Depth drive the shallow slim modifier on its pocket COB head.')
    Kit.Weld('Ring.Plate', 'Ring.Socket*')
    Kit.Weld('Head.Body', 'Head.CoolingFin', 'Head.Trunnion*', 'Head.DimmerKnob.Stem', 'Head.Gland')
    Kit.Weld('Box.Skin', 'Box.Valance', 'Box.Boot*', 'Box.BootCap*')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                            10 · ARRI BLUE HMI FRESNEL, LOW-FLOOR HMI FLOOD & ELECTRONIC BALLAST
#------------------------------------------------------------------------------------------------------------------------

def _BuildArriHmiHead(Kit, Axis, Radius, Tilt, Drop, ArmFace, YokeMat='SatinAluminium', Flare=0.52,
                      CableFloor=(0.400, -0.520, 0.008)):
    """Shared CAD Arri-style anodized-blue daylight HMI Fresnel head:
       ribbed blue extrusion barrel, brushed aluminium lens bezel & rear cooling cap, top carrying bail,
       8-step Fresnel lens, daylight HMI arc lamp in ceramic socket, 4-leaf barn doors, yoke & mains tail."""
    Balance = 0.055 * (Radius / 0.175)
    BeamDir = BeamFrame((0.0, 0.0, Axis), Tilt)
    Head = FrameAt(BeamDir.Place((0.0, 0.0, Balance)), BeamDir.ZAxis, BeamDir.XAxis)
    RearZ = -0.310 * (Radius / 0.175)

    #-- Blue anodized cylindrical/stepped HMI lamphouse & axial cooling ribs -------------------------------------------
    Kit.Revolve('Head.Housing', 'AnodizedBlue', Head, RoundedLathe([
        (Radius * 0.34, RearZ), (Radius * 0.62, RearZ), (Radius * 0.88, RearZ * 0.72),
        (Radius * 0.98, -0.024), (Radius + 0.015, -0.024), (Radius + 0.015, 0.012),
        (Radius - 0.002, 0.012), (Radius * 0.94, -0.024), (Radius * 0.82, RearZ * 0.70),
        (Radius * 0.56, RearZ + 0.012), (Radius * 0.34, RearZ + 0.012)], 0.010, Skip=(0, 6, 10)), 48)

    RibRoot = Radius * 0.92
    RibLength = abs(RearZ) * 0.56
    Rib = Kit.Block('Head.CoolingRib', 'AnodizedBlue',
                    FrameAt(Head.Place((RibRoot + 0.002, 0.0, -0.040 - RibLength)),
                            Head.ZAxis, Head.XAxis),
                    0.012, 0.012, RibLength, 0.002)
    Kit.Radial(Rib, 12, Head.Origin, Head.ZAxis)

    #-- Satin aluminium front ring, rear cooling shroud & top carrying bail handle -------------------------------------
    Kit.Revolve('Head.FrontRing', 'SatinAluminium', FrameAt(Head.Place((0.0, 0.0, 0.008)), Head.ZAxis),
                Lathe([(Radius - 0.004, 0.0), (Radius + 0.020, 0.0), (Radius + 0.020, 0.020),
                       (Radius - 0.004, 0.020)]), 48)
    Kit.Revolve('Head.RearCap', 'SatinAluminium', FrameAt(Head.Place((0.0, 0.0, RearZ - 0.016)), Head.ZAxis),
                RoundedLathe([(0.010, 0.0), (Radius * 0.64, 0.0), (Radius * 0.64, 0.020), (0.010, 0.020)],
                             0.006, Skip=(0, 3)), 36)

    BailZ = -0.145 * (Radius / 0.175)
    BailTop = Radius + 0.068
    BailSpan = Radius * 0.56
    Kit.Pipe('Head.BailHandle', 'SatinAluminium', [
        Head.Place((Radius * 0.74, -BailSpan, BailZ)),
        Head.Place((BailTop, -BailSpan * 0.88, BailZ)),
        Head.Place((BailTop, BailSpan * 0.88, BailZ)),
        Head.Place((Radius * 0.74, BailSpan, BailZ))], 0.009, 10)

    #-- 8-step Fresnel optic, daylight HMI arc bulb & ceramic lamp mount -----------------------------------------------
    StepCount = 8
    Profile = [(0.0, 0.0)]
    for Step in range(StepCount):
        Low = Radius * (Step / StepCount)
        High = Radius * ((Step + 1) / StepCount)
        Profile.append((Low, 0.0135))
        Profile.append((High, 0.0040))
    Profile.append((Radius, 0.0))
    Kit.Revolve('Head.FresnelLens', 'FresnelGlass', FrameAt(Head.Place((0.0, 0.0, 0.005)), Head.ZAxis),
                PolygonLoop(Profile), 56)
    Kit.Revolve('Head.Lamp', 'CoolDaylightDiffuser', FrameAt(Head.Place((0.0, 0.0, -0.130)), Head.ZAxis),
                Lathe([(0.0, -0.078), (0.022, -0.078), (0.022, -0.028), (0.026, -0.028), (0.032, 0.0),
                       (0.024, 0.036), (0.0, 0.042)]), 28)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Cylinder('Head.LampStrut%s' % Side, 'AnodizedBlack',
                     FrameAt(Head.Place((0.0, Sign * 0.028, -0.188)),
                             tuple(Sign * Value for Value in Head.YAxis)), 0.0065, Radius * 0.72, Segments=12)
    Kit.Revolve('Head.LampSocket', 'LampCeramic', FrameAt(Head.Place((0.0, 0.0, -0.212)), Head.ZAxis),
                Lathe([(0.022, 0.0), (0.034, 0.0), (0.034, 0.052), (0.022, 0.052)]), 24)

    #-- Barn doors, heavy yoke, trunnions, rear focus crank & feeder cable ---------------------------------------------
    BarnDoors(Kit, 'BarnDoors', Head.Place((0.0, 0.0, 0.014)), Radius + 0.020, Head.ZAxis, 'MattPlastic',
              Radius * 1.48, Flare, Bore=Radius + 0.0205)
    Yoke(Kit, 'Yoke', (0.0, 0.0, Axis), 2.0 * ArmFace, Drop, YokeMat, 0.011, 0.040, Trunnion=0.021)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        TaperCollar(Kit, 'Head.TrunnionBoss%s' % Side, (0.0, Sign * (Radius * 0.56), Axis), (0.0, Sign, 0.0),
                    0.052, 0.023, 0.038, 'SatinAluminium', 0.0022, 24)
        Kit.Cylinder('Head.Trunnion%s' % Side, 'AnodizedBlack',
                     FrameAt((0.0, Sign * (Radius * 0.56 + 0.020), Axis), (0.0, Sign, 0.0)),
                     0.020, ArmFace - (Radius * 0.56 + 0.0205), Segments=20)

    Focus = Head.Place((0.0, 0.0, RearZ - 0.022))
    Knob(Kit, 'Head.FocusKnob', Focus, 0.034, 0.026, Normalize((-Head.ZAxis[0], -Head.ZAxis[1], -Head.ZAxis[2])),
         'AnodizedBlue', 12, Stem=0.036)
    Kit.Profile('Head.FocusScale', 'SatinAluminium',
                FrameAt(Head.Place((Radius * 0.44, 0.0, RearZ * 0.88)), Head.XAxis, (0.0, 0.0, 1.0)),
                PolygonLoop([(-0.014, -0.075), (0.014, -0.075), (0.014, 0.075), (-0.014, 0.075)]), 0.0018)
    GlandPos = Head.Place((0.0, -Radius * 0.62, RearZ * 0.68))
    GlandAxis = tuple(-Value for Value in Head.YAxis)
    Kit.Revolve('Head.CableGland', 'MattPlastic',
                FrameAt(GlandPos, GlandAxis),
                Lathe([(0.0084, 0.0), (0.018, 0.0), (0.018, 0.024), (0.012, 0.038), (0.0084, 0.038)]), 18)
    TailStart = tuple(GlandPos[Index] + GlandAxis[Index] * 0.036 for Index in range(3))
    PowerCable(Kit, 'Head.MainsTail', TailStart, (0.0, -0.340, 0.014), 0.28, 0.0080)
    PowerCable(Kit, 'Stand.CableWrap', (0.0, -0.340, 0.014), CableFloor, 0.02, 0.0080)

    Kit.Weld('Head.Housing', 'Head.CoolingRib', 'Head.FrontRing', 'Head.RearCap', 'Head.BailHandle',
             'Head.LampStrut*', 'Head.LampSocket', 'Head.FocusScale', 'Head.CableGland',
             'Head.Trunnion*', 'Head.TrunnionBoss*')
    Kit.Weld('Head.MainsTail', 'Stand.CableWrap')


def BuildArriHmiFresnelLight():
    """Tall daylight Arri-style anodized-blue HMI Fresnel on a heavy two-riser folding stand."""
    Kit = Part(
        'ArriHmiFresnelLight',
        'Blue Arri HMI Fresnel Stand',
        'Daylight HMI fresnel · anodized blue ribbed barrel · aluminium bezel · 4-leaf barn doors · heavy stand',
        'Key/fill HMI: tall blue-anodized Arri-style HMI fresnel head on a two-riser chrome stand.')

    StandHeight = Kit.Parameter('Hmi.StandHeight', 2.020, 1.200, 3.200, 'floor to the tilt axis')
    LensRadius = Kit.Parameter('Hmi.LensRadius', 0.175, 0.110, 0.240, 'fresnel lens radius')
    Elevation = Kit.Parameter('Hmi.Elevation', 3.0, -45.0, 45.0, 'beam pitch in degrees (+ = upward)')

    Axis = StandHeight.Current
    Radius = LensRadius.Current
    Drop = Radius + 0.068
    LightStand(Kit, 'Stand', (0.0, 0.0, 0.0), Axis - Drop, 3, 0.540, 2, 0.024, Material='AnodizedBlack')
    _BuildArriHmiHead(Kit, Axis, Radius, Elevation.Current, Drop, Radius + 0.062,
                      YokeMat='SatinAluminium', Flare=0.52, CableFloor=(0.420, -0.540, 0.009))
    Kit.Note('Hmi.StandHeight, Hmi.LensRadius and Hmi.Elevation configure the tall blue Arri HMI rig.')
    return Kit


def BuildLowFloorHmiFresnel():
    """Low-floor turtle-stand blue-anodized Arri HMI flood tilted upward to wash cyclorama coves."""
    Kit = Part(
        'LowFloorHmiFresnel',
        'Low-Floor Blue HMI Flood',
        'Low-boy turtle stand · anodized blue HMI fresnel tilted up 38 deg · flared barn doors · feeder cable',
        'Floor flood: low-mounted blue Arri HMI fresnel on a folding turtle stand for cove washes.')

    StandHeight = Kit.Parameter('FloorHmi.StandHeight', 0.580, 0.460, 0.960, 'floor to the tilt axis')
    LensRadius = Kit.Parameter('FloorHmi.LensRadius', 0.135, 0.090, 0.200, 'fresnel lens radius')
    Elevation = Kit.Parameter('FloorHmi.Elevation', 38.0, 0.0, 65.0, 'upward beam pitch (degrees)')

    Axis = StandHeight.Current
    Radius = LensRadius.Current
    Drop = Radius + 0.072
    LightStand(Kit, 'Stand', (0.0, 0.0, 0.0), Axis - Drop, 3, 0.360, 1, 0.020,
               Material='AnodizedBlack', Turtle=True)
    _BuildArriHmiHead(Kit, Axis, Radius, Elevation.Current, Drop, Radius + 0.054,
                      YokeMat='SatinAluminium', Flare=0.56, CableFloor=(0.340, -0.440, 0.008))
    Kit.Note('FloorHmi.Elevation tilts the low-boy HMI upward into infinity coves and side cyclorama walls.')
    return Kit


def BuildHmiBallastUnit():
    """Die-cast electronic HMI ballast power pack with cooling fins, roll-bar handles, switches and feeder tail."""
    Kit = Part(
        'HmiBallastUnit',
        'HMI Electronic Ballast Unit',
        'Die-cast finned ballast enclosure · blue faceplate · tubular roll handles · Veam connector · power tail',
        'Power control: floor HMI electronic ballast box with protective handles and feeder cable.')

    Length = Kit.Parameter('Ballast.Length', 0.380, 0.240, 0.560, 'housing length along x')
    Width = Kit.Parameter('Ballast.Width', 0.240, 0.160, 0.380, 'housing width across y')
    Height = Kit.Parameter('Ballast.Height', 0.210, 0.140, 0.320, 'enclosure height')

    L = Length.Current
    W = Width.Current
    H = Height.Current
    FootH = 0.022
    BodyZ = FootH + 0.006

    #-- Four rubber levelling feet grounded cleanly at z = 0.0 ----------------------------------------------------------
    for XTag, SX in (('Front', 1.0), ('Rear', -1.0)):
        for YTag, SY in (('Left', -1.0), ('Right', 1.0)):
            FX, FY = SX * (0.5 * L - 0.044), SY * (0.5 * W - 0.042)
            LevellingFoot(Kit, 'Base.Foot%s%s' % (XTag, YTag), (FX, FY, 0.0), Radius=0.024)
            Kit.Cylinder('Base.FootStem%s%s' % (XTag, YTag), 'BrushedSteel',
                         FloorFrame((FX, FY, FootH)), 0.007, BodyZ - FootH + 0.012, Segments=12)

    #-- Die-cast enclosure body, side heatsink fins & anodized-blue control faceplates ----------------------------------
    Kit.Block('Body.Chassis', 'AnodizedBlack', FloorFrame((0.0, 0.0, BodyZ)), L, W, H, 0.010)
    FinCount = 8
    for SideTag, Sign in (('Left', -1.0), ('Right', 1.0)):
        Fin = Kit.Block('Body.Fin%s' % SideTag, 'AnodizedBlack',
                        FloorFrame((-0.5 * L + 0.045, Sign * (0.5 * W + 0.004), BodyZ + 0.020)),
                        0.008, 0.012, H - 0.040, 0.002)
        Kit.Linear(Fin, FinCount, (1.0, 0.0, 0.0), (L - 0.090) / (FinCount - 1))

    #-- Front & rear anodized-blue faceplates, controls, multipin head socket & protective roll-bar handles ------------
    Kit.Block('Face.Front', 'AnodizedBlue',
              FloorFrame((0.5 * L, 0.0, BodyZ + 0.018)),
              0.012, W - 0.036, H - 0.036, 0.004)
    Kit.Block('Face.Rear', 'AnodizedBlue',
              FloorFrame((-0.5 * L, 0.0, BodyZ + 0.018)),
              0.012, W - 0.036, H - 0.036, 0.004)

    CtrlZ = BodyZ + H * 0.58
    Kit.Block('Face.PowerSwitch', 'SignalRed',
              FloorFrame((0.5 * L + 0.012, -0.055, CtrlZ - 0.014)),
              0.010, 0.022, 0.028, 0.002)
    Kit.Cylinder('Face.StatusLamp', 'StatusLamp',
                 FrameAt((0.5 * L + 0.006, -0.012, CtrlZ + 0.008), (1.0, 0.0, 0.0)), 0.006, 0.008, Segments=14)
    Knob(Kit, 'Face.DimmerKnob', (0.5 * L + 0.008, 0.052, CtrlZ), 0.018, 0.016,
         (1.0, 0.0, 0.0), 'AnodizedBlack', 10, Stem=0.002)

    #-- Veam multipin head output collar & recessed grab handles ---------------------------------------------------------
    Kit.Revolve('Face.HeadSocket', 'BrushedSteel',
                FrameAt((0.5 * L + 0.005, 0.0, BodyZ + 0.052), (1.0, 0.0, 0.0)),
                Lathe([(0.014, 0.0), (0.025, 0.0), (0.025, 0.028), (0.014, 0.028)]), 22)
    for EndTag, SX in (('Front', 1.0), ('Rear', -1.0)):
        HX = SX * (0.5 * L + 0.022)
        for SideTag, SY in (('Left', -1.0), ('Right', 1.0)):
            HY = SY * (0.5 * W - 0.018)
            Kit.Pipe('Body.Handle%s%s' % (EndTag, SideTag), 'SatinAluminium', [
                (SX * (0.5 * L - 0.006), HY, BodyZ + 0.032),
                (HX, HY, BodyZ + 0.038),
                (HX, HY, BodyZ + H - 0.026),
                (SX * (0.5 * L - 0.006), HY, BodyZ + H - 0.020)], 0.0085, 10)

    #-- Rear gland & mains feeder cable --------------------------------------------------------------------------------
    Kit.Revolve('Body.CableGland', 'MattPlastic',
                FrameAt((-0.5 * L - 0.006, 0.0, BodyZ + 0.048), (-1.0, 0.0, 0.0)),
                Lathe([(0.008, 0.0), (0.016, 0.0), (0.016, 0.024), (0.008, 0.024)]), 16)
    PowerCable(Kit, 'Body.MainsTail', (-0.5 * L - 0.024, 0.0, BodyZ + 0.048),
               (-0.5 * L - 0.220, -0.240, 0.008), 0.02, 0.0085)

    Kit.Note('Ballast.Length, Ballast.Width and Ballast.Height parameterise the floor HMI ballast pack.')
    Kit.Weld('Body.Chassis', 'Body.Fin*', 'Face.Front', 'Face.Rear', 'Face.HeadSocket',
             'Body.Handle*', 'Body.CableGland', 'Body.MainsTail', 'Base.FootStem*')
    return Kit


#========================================================================================================================
#  STAGE FOG MACHINE — theatrical 1500W glycol atmospheric fogger with fluid bottle, brass nozzle & carry yoke
#========================================================================================================================

def BuildStageFogMachine():
    Kit = Part(
        'StageFogMachine',
        '1500W Stage Fog Machine',
        'Floor-standing theatrical fogger · powder-coated steel chassis · rear fluid reservoir · brass vaporizer nozzle · carry yoke',
        'Set atmosphere prop: 1500W studio fog machine with fluid tank and front vaporizer nozzle.')

    Length = Kit.Parameter('Fog.Length', 0.520, 0.340, 0.720, 'chassis length along x')
    Width  = Kit.Parameter('Fog.Width',  0.290, 0.200, 0.420, 'chassis width across y')
    Height = Kit.Parameter('Fog.Height', 0.240, 0.160, 0.360, 'chassis height')

    L, W, H = Length.Current, Width.Current, Height.Current
    FootH = 0.022
    BodyZ = FootH + 0.006

    #-- Four rubber levelling feet grounded at z = 0.0 ------------------------------------------------------------------
    for XTag, SX in (('Front', 1.0), ('Rear', -1.0)):
        for YTag, SY in (('Left', -1.0), ('Right', 1.0)):
            FX, FY = SX * (0.5 * L - 0.072), SY * (0.5 * W - 0.062)
            LevellingFoot(Kit, 'Base.Foot%s%s' % (XTag, YTag), (FX, FY, 0.0), Radius=0.022)
            Kit.Cylinder('Base.FootStem%s%s' % (XTag, YTag), 'BrushedSteel',
                         FloorFrame((FX, FY, 0.014)), 0.008, BodyZ + 0.018, Segments=14)
            Kit.Cylinder('Base.FootFlange%s%s' % (XTag, YTag), 'BrushedSteel',
                         FloorFrame((FX, FY, BodyZ - 0.004)), 0.020, 0.008, Segments=16)

    #-- Main steel fogger chassis (front heater bay + recessed rear fluid reservoir cradle) ----------------------------
    TankBayL = L * 0.34
    MainL = L - TankBayL
    MainCenterX = 0.5 * TankBayL
    Kit.Block('Body.MainChassis', 'AnodizedBlack',
              FloorFrame((MainCenterX, 0.0, BodyZ)), MainL, W, H, 0.010)
    Kit.Block('Body.TankTray', 'AnodizedBlack',
              FloorFrame((-0.5 * L + 0.5 * TankBayL, 0.0, BodyZ)), TankBayL + 0.016, W - 0.016, H * 0.40, 0.006)

    #-- Front recessed emitter baffle & turned-brass vaporizer nozzle (+X front) ---------------------------------------
    FrontX = MainCenterX + 0.5 * MainL
    NozzleZ = BodyZ + H * 0.56
    Kit.Block('Face.FrontBezel', 'AnodizedBlue',
              FloorFrame((FrontX + 0.003, 0.0, BodyZ + 0.018)), 0.010, W - 0.036, H - 0.036, 0.004)
    Kit.Revolve('Nozzle.Collar', 'BrushedSteel',
                FrameAt((FrontX + 0.006, 0.0, NozzleZ), (1.0, 0.0, 0.0)),
                Lathe([(0.018, 0.0), (0.044, 0.0), (0.044, 0.022), (0.034, 0.038), (0.018, 0.038)]), 24)
    Kit.Revolve('Nozzle.BrassTip', 'TurnedBrass',
                FrameAt((FrontX + 0.044, 0.0, NozzleZ), (1.0, 0.0, 0.0)),
                Lathe([(0.0055, 0.0), (0.019, 0.0), (0.019, 0.026), (0.012, 0.044), (0.0055, 0.044)]), 22)

    #-- Side louvre ribs for heater block cooling ----------------------------------------------------------------------
    for SideTag, SY in (('Left', -1.0), ('Right', 1.0)):
        Rib = Kit.Block('Body.VentRib%s' % SideTag, 'AnodizedBlack',
                        FloorFrame((MainCenterX - 0.5 * MainL + 0.055, SY * (0.5 * W + 0.003), BodyZ + 0.038)),
                        0.008, 0.010, H - 0.072, 0.002)
        Kit.Linear(Rib, 6, (1.0, 0.0, 0.0), (MainL - 0.110) / 5.0)

    #-- Rear translucent glycol fluid jerrycan + blue filler cap + feed hose --------------------------------------------
    TankX = -0.5 * L + 0.5 * TankBayL
    TankZ = BodyZ + H * 0.40
    TankH = H * 0.56
    Kit.Block('Tank.Bottle', 'FresnelGlass',
              FloorFrame((TankX, 0.0, TankZ)), TankBayL - 0.028, W - 0.056, TankH, 0.016)
    Kit.Cylinder('Tank.Cap', 'AnodizedBlue',
                 FloorFrame((TankX, 0.0, TankZ + TankH)), 0.022, 0.024, Segments=18)
    Kit.Pipe('Tank.FeedHose', 'CableJacket', [
        (TankX, 0.0, TankZ + TankH + 0.024),
        (TankX + 0.028, 0.0, TankZ + TankH + 0.046),
        (MainCenterX - 0.5 * MainL, 0.0, TankZ + TankH - 0.012),
    ], 0.0055, 10)

    #-- Top truss-clamp carry yoke arch + side star knobs --------------------------------------------------------------
    YokeTopZ = BodyZ + H + 0.075
    for SideTag, SY in (('Left', -1.0), ('Right', 1.0)):
        Knob(Kit, 'Yoke.Knob%s' % SideTag, (MainCenterX, SY * (0.5 * W + 0.026), BodyZ + H * 0.62),
             0.014, 0.012, (0.0, SY, 0.0), 'MattPlastic', 10, Stem=0.032)
    Kit.Pipe('Yoke.Arch', 'SatinAluminium', [
        (MainCenterX, -(0.5 * W + 0.014), BodyZ + H * 0.62),
        (MainCenterX, -(0.5 * W + 0.014), YokeTopZ),
        (MainCenterX,  (0.5 * W + 0.014), YokeTopZ),
        (MainCenterX,  (0.5 * W + 0.014), BodyZ + H * 0.62),
    ], 0.011, 12)

    #-- Rear DMX / status indicator & power cord -----------------------------------------------------------------------
    Kit.Block('Ctrl.Panel', 'ScreenPanel',
              FloorFrame((MainCenterX - 0.5 * MainL - 0.004, 0.0, BodyZ + H * 0.56)),
              0.008, W * 0.42, H * 0.24, 0.002)
    Kit.Cylinder('Ctrl.ReadyLed', 'StatusLamp',
                 FrameAt((MainCenterX - 0.5 * MainL - 0.008, 0.042, BodyZ + H * 0.68), (-1.0, 0.0, 0.0)),
                 0.0055, 0.006, Segments=12)
    PowerCable(Kit, 'Body.MainsTail', (-0.5 * L, -0.075, BodyZ + 0.045),
               (-0.5 * L - 0.200, -0.220, 0.008), 0.02, 0.0080)

    Kit.Note('Fog.Length, Fog.Width and Fog.Height parameterise the 1500W stage fogger footprint.')
    Kit.Weld('Body.MainChassis', 'Body.TankTray', 'Body.VentRib*', 'Face.FrontBezel',
             'Nozzle.Collar', 'Nozzle.BrassTip', 'Tank.*', 'Yoke.*', 'Base.Foot*', 'Ctrl.*', 'Body.MainsTail')
    return Kit





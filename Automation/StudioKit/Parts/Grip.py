#==========================================================================================================================================
#                                                             GRIP.PY
#==========================================================================================================================================
# 🧩 Grip and rigging department: century stand, reflector, solid flag, overhead truss, apple box, sandbag, cable
#    coil and the video-village cart.

import math

from Assembly import Part, RoundedRectangle
from Geometry import (Add, ArcTo, Cross, FloorFrame, Frame, FrameAt, LineTo, Normalize, PolygonLoop,
    RoundCorners, Scale)
from Parts.Common import (
    BandLug, Beam, Castor, Clevis, ForkEars, GripHead, Knee, Knob, Knurl, Lathe, LevellingFoot,
    PinnedJoint, PowerCable, RoundedLathe, Sleeve, SocketFoot, TaperCollar, ThumbScrew,
)


#------------------------------------------------------------------------------------------------------------------------
#                                                      CENTURY STAND
#------------------------------------------------------------------------------------------------------------------------

def BuildCenturyStand():
    Kit = Part(
        'CenturyStand',
        'Century Stand with Gobo Arm',
        'Forty-inch C-stand · staggered turtle base · two chrome risers · gobo arm on two grip heads · counterweight',
        'Grip workhorse: turtle base, risers, gobo arm, grip heads and counterweight bag.')

    Column = Kit.Parameter('Stand.ColumnHeight', 1.620, 0.900, 2.900, 'floor to the top grip head')
    ArmReach = Kit.Parameter('Stand.ArmReach', 1.020, 0.400, 1.400, 'gobo arm length')

    Height = Column.Current
    Reach = ArmReach.Current

    #-- Staggered turtle base -------------------------------------------------------------------------------------------
    Kit.Revolve('Base.Hub', 'AnodizedBlack', FloorFrame((0.0, 0.0, 0.052)), RoundedLathe(
        [(0.0, 0.0), (0.044, 0.0), (0.044, 0.084), (0.0, 0.084)], 0.006, Skip=(0, 3)), 28)
    for Step, Lift in enumerate((0.030, 0.062, 0.096)):
        Angle = 2.0 * math.pi * Step / 3 + math.pi / 2.0
        Outward = (math.cos(Angle), math.sin(Angle), 0.0)
        Toe = (0.470 * Outward[0], 0.470 * Outward[1], 0.0418)
        Root = (0.030 * Outward[0], 0.030 * Outward[1], 0.052 + Lift)
        Slope = Normalize((Toe[0] - Root[0], Toe[1] - Root[1], Toe[2] - Root[2]))
        #-- the foot is on the END of the leg, at the leg's own angle: the rubber cup used to stand on the
        #   floor under the toe, touching the tube along one tangent line and reading as a dropped lid.
        Hem = SocketFoot(Kit, 'Base.Foot%d' % (Step + 1), Toe, Radius=0.023, Height=0.028, Stub=0.0060,
                         Axis=Slope, Shank=0.0115)
        Kit.Pipe('Base.Leg%d' % (Step + 1), 'AnodizedBlack', [Root, Hem], 0.0115, 16)
        #-- a cast swelling where the leg leaves the hub, rather than a drum dropped over the joint -----
        TaperCollar(Kit, 'Base.LegKnuckle%d' % (Step + 1), Root, Slope, 0.0215, 0.0138, 0.040,
                    'AnodizedBlack', 0.0022, 20)

    #-- Risers ----------------------------------------------------------------------------------------------------------
    Kit.Cylinder('Column.Lower', 'AnodizedBlack', FloorFrame((0.0, 0.0, 0.136)), 0.0205,
                 (Height - 0.136) * 0.52, Segments=22)
    Lock = 0.136 + (Height - 0.136) * 0.52
    #-- sunk into the tube it is welded to: started exactly on its cut face, the two shared a surface -----
    Kit.Revolve('Column.LowerClamp', 'AnodizedBlack', FloorFrame((0.0, 0.0, Lock - 0.010)), RoundedLathe(
        [(0.017, 0.0), (0.029, 0.0), (0.029, 0.044), (0.017, 0.044)], 0.005, Skip=(0, 3)), 22)
    Knob(Kit, 'Column.LowerKnob', (0.029, 0.0, Lock + 0.017), 0.015, 0.013, (1.0, 0.0, 0.0), 'AnodizedBlack', 8)
    #-- bored, so the grip head's spigot slides down inside it instead of butting onto its rim -----------
    Kit.Cylinder('Column.Upper', 'PolishedChrome', FloorFrame((0.0, 0.0, Lock + 0.006)), 0.0165,
                 Height - Lock - 0.048, Inner=0.0130, Segments=20)
    Kit.Revolve('Column.UpperClamp', 'AnodizedBlack', FloorFrame((0.0, 0.0, Height - 0.082)), RoundedLathe(
        [(0.017, 0.0), (0.025, 0.0), (0.025, 0.030), (0.017, 0.030)], 0.004, Skip=(0, 3)), 20)

    #-- Grip heads and gobo arm -----------------------------------------------------------------------------------------
    GripHead(Kit, 'Head.Top', (0.0, 0.0, Height), (0.0, 1.0, 0.0), 0.034, Stem=0.052,
             StemAxis=(0.0, 0.0, -1.0), StemRadius=0.0126,
             Jaw=0.0125, JawAxis=(1.0, 0.0, 0.0), JawStart=0.008, JawLength=0.054)
    ArmHeight = Height
    #-- the arm runs into the jaw bored through that head. Started at the knuckle's rim it stood off the
    #   casting by half a millimetre on the axis and three at the edge: an arm floating beside its mount.
    Kit.Cylinder('Arm.Shaft', 'PolishedChrome',
                 FrameAt((0.0355, 0.0, ArmHeight), (1.0, 0.0, 0.0)), 0.0125, ArmReach + 0.0045, Segments=20)
    #-- pressed onto the rod, lapping its last 8 mm: a cap on the cut face is two coincident discs ------
    Kit.Revolve('Arm.EndStop', 'AnodizedBlack',
                FrameAt((0.032 + Reach, 0.0, ArmHeight), (1.0, 0.0, 0.0)), RoundedLathe(
                    [(0.0, 0.0), (0.018, 0.0), (0.018, 0.016), (0.0, 0.016)], 0.004, Skip=(0, 3)), 18)
    Kit.Weld('Arm.Shaft', 'Arm.EndStop')
    GripHead(Kit, 'Head.Outer', (0.040 + Reach * 0.72, 0.0, ArmHeight - 0.0425), (0.0, 1.0, 0.0), 0.030,
             Jaw=0.0125, JawAxis=(1.0, 0.0, 0.0), JawOffset=(0.0, 0.0, 0.0425), JawStart=-0.027,
             JawLength=0.054)

    #-- Counterweight ---------------------------------------------------------------------------------------------------
    #-- A sandbag sits on the floor and its strap is tied round a leg. Hung in mid-air off a strap whose
    #   end stopped inside the column, it was a bag floating beside a pole.
    Bag = (0.105, 0.250, 0.0)
    Kit.Revolve('Counterweight.Bag', 'BlackFabric', FloorFrame(Bag), RoundedLathe(
        [(0.0, 0.0), (0.072, 0.012), (0.082, 0.072), (0.052, 0.128), (0.0, 0.134)], 0.020, Skip=(0, 4)), 22)
    Hold = (0.0, 0.250, 0.0619)                                   # a point on the first base leg
    Slope = Normalize((0.0, 0.440, -0.0402))
    Side = (1.0, 0.0, 0.0)
    Over = Cross(Slope, Side)
    Girth = 0.0115 + 0.0088
    Loop = [(Bag[0] - 0.040, Bag[1], 0.122)]
    for Step in range(12):
        Angle = 2.0 * math.pi * Step / 12.0
        Loop.append(tuple(Hold[Index] + Girth * (math.cos(Angle) * Side[Index] + math.sin(Angle) * Over[Index])
                          for Index in range(3)))
    Loop.append((Bag[0] + 0.040, Bag[1], 0.122))
    Kit.Pipe('Counterweight.Strap', 'BlackFabric', Loop, 0.0080, 8)

    Kit.Note('Stand.ArmReach drives the gobo arm and the outer grip head position together.')
    Kit.Weld('Base.Hub', 'Base.Leg*', 'Base.LegKnuckle*', 'Base.Foot*.*')        # welded turtle base
    Kit.Weld('Column.Lower', 'Column.LowerClamp')                                # clamp cast on the tube
    Kit.Weld('Counterweight.Bag', 'Counterweight.Strap')                         # strap sewn to the bag
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                      ROUND REFLECTOR
#------------------------------------------------------------------------------------------------------------------------

def BuildRoundReflector():
    Kit = Part(
        'RoundReflector',
        'Collapsible Round Reflector',
        'One-point-one metre five-in-one reflector · sprung steel hoop · silver skin · holder arm on a stand',
        'Bounce: dished reflector disc, hoop, holder clamp and stand.')

    Diameter = Kit.Parameter('Reflector.Radius', 0.560, 0.250, 0.900, 'reflector disc radius')
    StandHeight = Kit.Parameter('Reflector.StandHeight', 1.180, 0.800, 2.600, 'floor to the holder clamp')
    Dish = Kit.Parameter('Reflector.Dish', 0.072, 0.000, 0.180, 'bow depth at the centre')

    Radius = Diameter.Current
    Axis = StandHeight.Current
    Bow = Dish.Current

    #-- Stand -----------------------------------------------------------------------------------------------------------
    from Parts.Common import LightStand
    LightStand(Kit, 'Stand', (0.0, 0.0, 0.0), Axis - 0.060, 3, 0.420, 2, 0.019)

    #-- Holder ----------------------------------------------------------------------------------------------------------
    #-- the holder drops onto the stand spigot through a bored socket, instead of hovering 30 mm over it --------
    Sleeve(Kit, 'Holder.Socket', (0.0, 0.0, Axis - 0.108), (0.0, 0.0, 1.0), 0.0085, 0.016, 0.090, 'AnodizedBlack')
    Kit.Revolve('Holder.Knuckle', 'AnodizedBlack', FrameAt((0.0, 0.0, Axis), (0.0, 1.0, 0.0)),
                RoundedLathe([(0.0, -0.014), (0.030, -0.014), (0.030, 0.014), (0.0, 0.014)], 0.005, Skip=(0, 3)), 24)
    Knob(Kit, 'Holder.Lock', (0.0, 0.034, Axis), 0.017, 0.013, (0.0, 1.0, 0.0), 'AnodizedBlack', 10,
         Stem=0.020)
    Normal = Normalize((1.0, 0.0, -0.34))
    Mount = FrameAt((0.052, 0.0, Axis + 0.214), Normal, (0.0, 0.0, 1.0))
    Kit.Pipe('Holder.Arm', 'BrushedSteel', [
        (0.0, 0.0, Axis + 0.014), (0.040, 0.0, Axis + 0.120),
        Mount.Place((0.014, 0.0, -0.033))], 0.0082, 10)
    Sleeve(Kit, 'Holder.Clip', Mount.Place((0.006, 0.0, 0.0)), Mount.Direct((1.0, 0.0, 0.0)),
           0.0140, 0.024, 0.016, 'MattPlastic')

    #-- Disc ------------------------------------------------------------------------------------------------------------
    #   The clip grips the hoop at the rim, the way a real reflector holder does, so the disc hangs clear of the
    #   knuckle and lock knob instead of swallowing them.
    Centre = Mount.Place((Radius + 0.032, 0.0, 0.0))
    Face = FrameAt(Centre, Normal, (0.0, 0.0, 1.0))
    Sections = 10
    Front = []
    for Step in range(Sections + 1):
        Fraction = Step / Sections
        Front.append((Radius * Fraction, -Bow * (1.0 - Fraction * Fraction)))
    Back = [(Point[0], Point[1] - 0.004) for Point in reversed(Front)]
    Kit.Revolve('Disc.Skin', 'SilverFabric', Face, PolygonLoop(Front + Back), 56)
    Kit.Revolve('Disc.Hoop', 'BrushedSteel', Face,
                Lathe([(Radius - 0.002, -0.009), (Radius + 0.009, -0.009), (Radius + 0.009, 0.005),
                       (Radius - 0.002, 0.005)]), 56)
    #-- the eyelet the clip bites on, standing inboard off the hoop --------------------------------------
    Kit.Revolve('Disc.Grommet', 'MattPlastic',
                FrameAt(Mount.Place((0.010, 0.0, 0.0)), Mount.Direct((1.0, 0.0, 0.0))),
                Lathe([(0.008, 0.0), (0.013, 0.0), (0.013, 0.016), (0.008, 0.016)]), 20)

    Kit.Note('Reflector.Dish bows the skin — set it to 0 for a flat bounce.')
    Kit.Weld('Holder.Socket', 'Holder.Knuckle', 'Holder.Arm', 'Holder.Clip')     # reflector holder
    Kit.Weld('Disc.Skin', 'Disc.Hoop', 'Disc.Grommet')                           # sprung hoop sewn into the skin
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                        SOLID FLAG
#------------------------------------------------------------------------------------------------------------------------

def BuildSolidFlag():
    Kit = Part(
        'SolidFlag',
        'Solid Flag Cutter',
        'Twenty-four by thirty-six inch solid · welded steel frame · duvetyne skin · 5/8 inch pin',
        'Negative fill: duvetyne solid on a welded frame with a grip pin.')

    FlagWidth = Kit.Parameter('Flag.Width', 0.610, 0.300, 1.250, 'frame width (24 inch)')
    FlagHeight = Kit.Parameter('Flag.Height', 0.915, 0.300, 1.250, 'frame height (36 inch)')

    Width = FlagWidth.Current
    Height = FlagHeight.Current
    Base = 0.150
    HalfWidth = 0.5 * Width

    #-- Pin and corner casting ------------------------------------------------------------------------------------------
    Kit.Cylinder('Pin.Shaft', 'BrushedSteel', FloorFrame((0.0, 0.0, 0.0)), 0.0079, Base, Segments=18)
    Sleeve(Kit, 'Pin.Collar', (0.0, 0.0, Base - 0.030), (0.0, 0.0, 1.0), 0.0083, 0.016, 0.030, 'AnodizedBlack')
    Kit.Block('Frame.Corner', 'AnodizedBlack', FloorFrame((0.0, 0.0, Base)), 0.044, 0.030, 0.038, 0.006)

    #-- Welded frame ----------------------------------------------------------------------------------------------------
    FrameBase = Base + 0.038
    Kit.Pipe('Frame.Tube', 'AnodizedBlack', [
        (-HalfWidth, 0.0, FrameBase), (HalfWidth, 0.0, FrameBase),
        (HalfWidth, 0.0, FrameBase + Height), (-HalfWidth, 0.0, FrameBase + Height),
        (-HalfWidth, 0.0, FrameBase)], 0.0072, 10, Closed=True)

    #-- Duvetyne skin ---------------------------------------------------------------------------------------------------
    Kit.Profile('Skin.Duvetyne', 'BlackFabric',
                Frame((0.0, 0.0, FrameBase + Height * 0.5), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0), (0.0, -1.0, 0.0)),
                PolygonLoop([(-HalfWidth, -Height * 0.5), (HalfWidth, -Height * 0.5),
                             (HalfWidth, Height * 0.5), (-HalfWidth, Height * 0.5)]), 0.0016, Start=-0.0016)
    Tie = Kit.Revolve('Skin.Tie', 'BlackFabric',
                      FrameAt((-HalfWidth, 0.0, FrameBase + 0.080), (0.0, 1.0, 0.0)),
                      Lathe([(0.0085, -0.004), (0.0125, -0.004), (0.0125, 0.004), (0.0085, 0.004)]), 14)
    Kit.Linear(Tie, 5, (0.0, 0.0, 1.0), (Height - 0.160) / 4.0)

    Kit.Note('The pin drops into the Century Stand grip head; frame size is parametric for a 18x24 or 4x4 solid.')
    Kit.Weld('Frame.*', 'Skin.Duvetyne')                                         # fabric stretched on the frame
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                      LIGHTING TRUSS
#------------------------------------------------------------------------------------------------------------------------

def BuildLightingTruss():
    Kit = Part(
        'LightingTruss',
        'Square Lighting Truss Section',
        'Three-metre 290 mm square aluminium truss · four chords · laced diagonals · conical end connectors',
        'Overhead rig: truss section with chords, lacing and end connectors.')

    Span = Kit.Parameter('Truss.Span', 3.000, 1.000, 6.000, 'section length along +x')
    Side = Kit.Parameter('Truss.Side', 0.290, 0.150, 0.520, 'chord centre to chord centre')
    Bays = Kit.Parameter('Truss.BayCount', 8.0, 3.0, 20.0, 'diagonal lacing bays')

    Length = Span.Current
    Gauge = Side.Current
    BayCount = int(Bays.Current)
    Half = 0.5 * Gauge
    ChordRadius = 0.025
    ForkOverhang = 0.006                                                                     # the conical connectors sit proud of the chord
    Rest = ChordRadius + ForkOverhang

    Corners = [(-Half, Rest), (Half, Rest), (Half, Rest + Gauge), (-Half, Rest + Gauge)]

    #-- Chords ----------------------------------------------------------------------------------------------------------
    for Index, (Across, Lift) in enumerate(Corners):
        Kit.Cylinder('Chord%d' % (Index + 1), 'TrussAluminium',
                     FrameAt((-0.5 * Length, Across, Lift), (1.0, 0.0, 0.0)), ChordRadius, Span, Segments=20)

    #-- Lacing: one bay authored, then stepped down the section ---------------------------------------------------------
    BayLength = Length / BayCount
    for Index in range(4):
        Low = Corners[Index]
        High = Corners[(Index + 1) % 4]
        Start = (-0.5 * Length, Low[0], Low[1])
        Apex = (-0.5 * Length + BayLength * 0.5, High[0], High[1])
        End = (-0.5 * Length + BayLength, Low[0], Low[1])
        Brace = Kit.Pipe('Lace%d' % (Index + 1), 'TrussAluminium', [Start, Apex, End], 0.0105, 8)
        Kit.Linear(Brace, BayCount, (1.0, 0.0, 0.0), BayLength)

    #-- End connectors --------------------------------------------------------------------------------------------------
    for Side_, Sign in (('Start', -1.0), ('End', 1.0)):
        for Index, (Across, Lift) in enumerate(Corners):
            Kit.Revolve('%sFork%d' % (Side_, Index + 1), 'BrushedSteel',
                        FrameAt((Sign * 0.5 * Length, Across, Lift), (Sign, 0.0, 0.0)),
                        Lathe([(0.0075, 0.0), (ChordRadius + 0.006, 0.0), (ChordRadius + 0.006, 0.018),
                               (ChordRadius * 0.62, 0.036), (ChordRadius * 0.62, 0.060), (0.0075, 0.060)]), 20)
            Kit.Cylinder('%sPin%d' % (Side_, Index + 1), 'PolishedChrome',
                         FrameAt((Sign * (0.5 * Length + 0.012), Across, Lift), (Sign, 0.0, 0.0)),
                         0.0068, 0.060, Segments=12)

    Kit.Note('Truss.BayCount drives a LinearArray of the lacing — set the bay density without redrawing it.')
    Kit.Weld('Chord*', 'Lace*', 'StartFork*', 'EndFork*')                        # welded truss section
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                        APPLE BOX
#------------------------------------------------------------------------------------------------------------------------

def BuildAppleBox():
    Kit = Part(
        'AppleBox',
        'Full Apple Box',
        'Twenty by twelve by eight inch full apple · 18 mm birch ply · routed hand holes · rebated corners',
        'Set furniture: full apple box in birch ply with hand holes.')

    Length = Kit.Parameter('Apple.Length', 0.508, 0.200, 0.700, 'box length (20 inch)')
    Width = Kit.Parameter('Apple.Width', 0.305, 0.150, 0.500, 'box width (12 inch)')
    Height = Kit.Parameter('Apple.Height', 0.203, 0.040, 0.400, 'box height (8 inch)')

    Long = Length.Current
    Across = Width.Current
    Tall = Height.Current
    Ply = 0.018

    #-- Top and bottom --------------------------------------------------------------------------------------------------
    Kit.Block('Panel.Bottom', 'Plywood', FloorFrame((0.0, 0.0, 0.0)), Long, Across, Ply)
    Kit.Block('Panel.Top', 'Plywood', FloorFrame((0.0, 0.0, Tall - Ply)), Long, Across, Ply)

    #-- Ends ------------------------------------------------------------------------------------------------------------
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Block('Panel.%sEnd' % Side, 'Plywood',
                  FrameAt((Sign * (0.5 * Long - 0.5 * Ply), 0.0, Ply), (0.0, 0.0, 1.0), (0.0, 1.0, 0.0)),
                  Across, Ply, Tall - 2.0 * Ply)

    #-- Sides with routed hand holes ------------------------------------------------------------------------------------
    HoleWidth = min(0.130, Long * 0.30)
    HoleHeight = min(0.046, Tall * 0.30)
    for Side, Sign in (('Near', -1.0), ('Far', 1.0)):
        Panel = Frame((0.0, Sign * (0.5 * Across - 0.5 * Ply), Ply),
                      (-Sign, 0.0, 0.0), (0.0, 0.0, 1.0), (0.0, Sign, 0.0))
        Kit.Profile('Panel.%sSide' % Side, 'Plywood', Panel,
                    PolygonLoop([(-0.5 * Long + Ply, 0.0), (0.5 * Long - Ply, 0.0),
                                 (0.5 * Long - Ply, Tall - 2.0 * Ply), (-0.5 * Long + Ply, Tall - 2.0 * Ply)]),
                    Ply, Start=-0.5 * Ply,
                    Inner=RoundCorners([(-0.5 * HoleWidth, 0.5 * (Tall - 2.0 * Ply) - 0.5 * HoleHeight),
                                        (0.5 * HoleWidth, 0.5 * (Tall - 2.0 * Ply) - 0.5 * HoleHeight),
                                        (0.5 * HoleWidth, 0.5 * (Tall - 2.0 * Ply) + 0.5 * HoleHeight),
                                        (-0.5 * HoleWidth, 0.5 * (Tall - 2.0 * Ply) + 0.5 * HoleHeight)],
                                       HoleHeight * 0.49))

    #-- Internal braces -------------------------------------------------------------------------------------------------
    Brace = Kit.Block('Brace', 'Plywood',
                      FrameAt((-Long * 0.22, 0.0, Ply), (0.0, 0.0, 1.0), (0.0, 1.0, 0.0)),
                      Across - 2.0 * Ply, Ply, Tall - 2.0 * Ply)
    Kit.Linear(Brace, 2, (1.0, 0.0, 0.0), Long * 0.44)

    Kit.Note('Change Apple.Height to 0.102 for a half apple or 0.051 for a quarter.')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                         SANDBAG
#------------------------------------------------------------------------------------------------------------------------

def BuildSandBag():
    Kit = Part(
        'SandBag',
        'Saddle Sandbag',
        'Fifteen pound saddle sandbag · twin filled lobes · webbing saddle · reinforced grab handle',
        'Rigging ballast: twin-lobe saddle sandbag with a webbing handle.')

    Load = Kit.Parameter('Sandbag.LobeRadius', 0.118, 0.060, 0.200, 'filled lobe radius')
    Gap = Kit.Parameter('Sandbag.Saddle', 0.072, 0.030, 0.160, 'saddle width between the lobes')

    Radius = Load.Current
    Saddle = Gap.Current

    for Side, Sign in (('Near', -1.0), ('Far', 1.0)):
        Centre = Sign * (0.5 * Saddle + Radius * 0.86)
        Lobe = FrameAt((0.0, Centre, 0.0), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
        Kit.Revolve('Lobe%s.Fill' % Side, 'BlackFabric', Lobe, RoundedLathe([
            (0.0, 0.000), (Radius * 0.92, 0.010), (Radius, 0.052), (Radius * 0.80, 0.104),
            (0.0, 0.118)], 0.030, Skip=(0,)), 26)
        Kit.Revolve('Lobe%s.Seam' % Side, 'BlackFabric', FrameAt((0.0, Centre, 0.050), (0.0, 0.0, 1.0)),
                    Lathe([(Radius * 0.96, -0.006), (Radius * 1.02, -0.006), (Radius * 1.02, 0.006),
                           (Radius * 0.96, 0.006)]), 26)

    Kit.Profile('Saddle.Webbing', 'BlackFabric',
                Frame((0.0, 0.0, 0.040), (0.0, 1.0, 0.0), (-1.0, 0.0, 0.0), (0.0, 0.0, 1.0)),
                RoundCorners([(-0.5 * Saddle - Radius * 0.60, -0.082), (0.5 * Saddle + Radius * 0.60, -0.082),
                              (0.5 * Saddle + Radius * 0.60, 0.082), (-0.5 * Saddle - Radius * 0.60, 0.082)],
                             0.024), 0.012)
    Kit.Pipe('Saddle.Handle', 'BlackFabric', [
        (0.0, -0.5 * Saddle, 0.052), (0.0, -0.030, 0.104), (0.0, 0.030, 0.104), (0.0, 0.5 * Saddle, 0.052)],
        0.0105, 10)
    Kit.Block('Saddle.Label', 'SignalRed',
              Frame((0.052, 0.0, 0.0515), (0.0, 1.0, 0.0), (-1.0, 0.0, 0.0), (0.0, 0.0, 1.0)), 0.044, 0.026, 0.0015)

    Kit.Note('Two lobes drape either side of a stand leg; Sandbag.Saddle sets the gap they straddle.')
    Kit.Weld('Lobe*', 'Saddle.*')                                                # one sewn bag
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                        CABLE COIL
#------------------------------------------------------------------------------------------------------------------------

def BuildCableCoil():
    Kit = Part(
        'CableCoil',
        'Coiled Mains Cable',
        'Twenty-metre 16 A rubber cable · over-under coil · moulded connectors · hook-and-loop tie',
        'Set dressing: coiled mains cable with moulded connectors and a tie.')

    CoilRadius = Kit.Parameter('Coil.Radius', 0.215, 0.100, 0.400, 'coil mean radius')
    Turns = Kit.Parameter('Coil.Turns', 4.0, 1.0, 9.0, 'number of wraps')
    Jacket = Kit.Parameter('Coil.JacketRadius', 0.0105, 0.004, 0.020, 'cable jacket radius')

    Radius = CoilRadius.Current
    Wraps = Turns.Current
    Tube = Jacket.Current
    Pitch = Tube * 2.05

    Points = []
    Steps = int(48 * Wraps)
    for Step in range(Steps + 1):
        Angle = 2.0 * math.pi * Wraps * Step / Steps
        Lift = Tube + Pitch * (Step / Steps) * Wraps * 0.5
        Wobble = 1.0 + 0.030 * math.sin(3.0 * Angle)
        Points.append((Radius * Wobble * math.cos(Angle), Radius * Wobble * math.sin(Angle), Lift))
    Kit.Pipe('Cable.Coil', 'CableJacket', Points, Jacket, 12)

    #-- Tails and connectors --------------------------------------------------------------------------------------------
    #   The moulded bodies are wider than the cable, so they lie on their own shell radius rather than the
    #   jacket radius — otherwise half of each connector sinks through the floor.
    PlugLift, SocketLift = 0.024, 0.027
    Head = Points[-1]
    Kit.Pipe('Cable.PlugTail', 'CableJacket', [
        Head, (Head[0] * 1.10, Head[1] * 1.10, Head[2] + 0.010),
        (Radius * 1.46, Radius * 0.18, PlugLift), (Radius * 1.74, -Radius * 0.10, PlugLift)], Jacket, 10)
    Kit.Revolve('Cable.Plug', 'SignalRed',
                FrameAt((Radius * 1.74, -Radius * 0.10, PlugLift), (1.0, -0.30, 0.0)), RoundedLathe(
                    [(0.0, 0.0), (0.021, 0.004), (0.024, 0.030), (0.024, 0.086), (0.0, 0.092)], 0.008,
                    Skip=(0, 4)), 24)
    Tail = Points[0]
    Kit.Pipe('Cable.SocketTail', 'CableJacket', [
        Tail, (Tail[0] * 1.16, Tail[1] * 1.16, SocketLift),
        (Radius * 1.50, -Radius * 0.52, SocketLift)], Jacket, 10)
    Kit.Revolve('Cable.Socket', 'MattPlastic',
                FrameAt((Radius * 1.50, -Radius * 0.52, SocketLift), (0.72, -0.69, 0.0)), RoundedLathe(
                    [(0.0, 0.0), (0.024, 0.004), (0.027, 0.034), (0.027, 0.088), (0.0, 0.092)], 0.008,
                    Skip=(0, 4)), 24)

    #-- Hook-and-loop tie -----------------------------------------------------------------------------------------------
    #   The tie has to CINCH the bundle. A 36 mm circle around a 21 mm wide column of wraps is a hoop hanging
    #   in the air: it touched nothing and the auditor listed it as a floating island of its own. The strap
    #   follows the bundle's own section instead — narrow across the wraps, tall up the stack.
    Seat = Radius * (1.0 + 0.030 * math.sin(3.0 * math.pi * 0.5))        # the coil's wobble at this azimuth
    Passes = [Tube + Pitch * (0.125 + 0.5 * Turn)                        # where each wrap crosses this azimuth
              for Turn in range(int(math.floor(Wraps - 0.25)) + 1)]
    Low, High = min(Passes), max(Passes)
    Stand = Tube + 0.0038                                                # strap radius 3.2 mm, 0.6 mm of slack
    #   A stadium, not an ellipse: straight up the flanks of the stack and round the end wraps. An ellipse
    #   drawn round the same two extremes cuts 3 mm into the wraps at the quarter points.
    Strap = []
    for Step in range(6):                                                # lower cap, from the open end
        Sweep = math.radians(-50.0 + 50.0 * Step / 5.0)
        Strap.append((0.0, Seat + Stand * math.cos(Sweep), Low + Stand * math.sin(Sweep)))
    for Step in range(9):                                                # over the top of the stack
        Sweep = math.radians(180.0 * Step / 8.0)
        Strap.append((0.0, Seat + Stand * math.cos(Sweep), High + Stand * math.sin(Sweep)))
    for Step in range(6):                                                # down the far flank and round
        Sweep = math.radians(180.0 + 50.0 * Step / 5.0)
        Strap.append((0.0, Seat + Stand * math.cos(Sweep), Low + Stand * math.sin(Sweep)))
    Kit.Pipe('Cable.Tie', 'SignalRed', Strap, 0.0032, 8)

    Kit.Note('Coil.Turns drives the helix directly — fewer wraps for a short tail on the floor.')
    Kit.Weld('Cable.Coil', 'Cable.PlugTail', 'Cable.SocketTail',
             'Cable.Plug', 'Cable.Socket')                                       # connectors moulded on
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                    VIDEO VILLAGE CART
#------------------------------------------------------------------------------------------------------------------------

def BuildVideoVillageCart():
    Kit = Part(
        'VideoVillageCart',
        'Video Village Monitor Cart',
        'Four-castor production cart · tubular frame · two ply shelves · 24 inch monitor on a yoke · sunhood · distro',
        'Video village: rolling cart, monitor with sunhood, recorder and power distribution.')

    DeckHeight = Kit.Parameter('Cart.DeckHeight', 0.880, 0.600, 1.200, 'floor to the top shelf')
    DeckLength = Kit.Parameter('Cart.DeckLength', 0.760, 0.400, 1.200, 'shelf length')
    DeckWidth = Kit.Parameter('Cart.DeckWidth', 0.520, 0.300, 0.800, 'shelf width')

    Deck = DeckHeight.Current
    Long = DeckLength.Current
    Across = DeckWidth.Current
    HalfLong, HalfAcross = 0.5 * Long - 0.040, 0.5 * Across - 0.040

    #-- Castors and frame -----------------------------------------------------------------------------------------------
    for Index, (SignX, SignY) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
        Castor(Kit, 'Castor%d' % (Index + 1), (SignX * HalfLong, SignY * HalfAcross, 0.0), 0.050, 0.030)
        Kit.Cylinder('Frame.Post%d' % (Index + 1), 'TrussAluminium',
                     FloorFrame((SignX * HalfLong, SignY * HalfAcross, 0.120)), 0.016, Deck - 0.120, Segments=16)

    Kit.Pipe('Frame.LowerRail', 'TrussAluminium', [
        (-HalfLong, -HalfAcross, 0.300), (HalfLong, -HalfAcross, 0.300),
        (HalfLong, HalfAcross, 0.300), (-HalfLong, HalfAcross, 0.300),
        (-HalfLong, -HalfAcross, 0.300)], 0.013, 10, Closed=True)
    Kit.Pipe('Frame.TopRail', 'TrussAluminium', [
        (-HalfLong, -HalfAcross, Deck), (HalfLong, -HalfAcross, Deck),
        (HalfLong, HalfAcross, Deck), (-HalfLong, HalfAcross, Deck),
        (-HalfLong, -HalfAcross, Deck)], 0.013, 10, Closed=True)

    Notch = 0.080
    ShelfX, ShelfY = 0.5 * Long - 0.015, 0.5 * Across - 0.015
    Kit.Profile('Shelf.Lower', 'Plywood', FloorFrame((0.0, 0.0, 0.313)), PolygonLoop([
        (-ShelfX + Notch, -ShelfY), (ShelfX - Notch, -ShelfY), (ShelfX, -ShelfY + Notch),
        (ShelfX, ShelfY - Notch), (ShelfX - Notch, ShelfY), (-ShelfX + Notch, ShelfY),
        (-ShelfX, ShelfY - Notch), (-ShelfX, -ShelfY + Notch)]), 0.016)
    Kit.Block('Shelf.Top', 'Plywood', FloorFrame((0.0, 0.0, Deck + 0.013)), Long, Across, 0.018, 0.012)

    #-- Push handle -----------------------------------------------------------------------------------------------------
    Kit.Pipe('Frame.PushHandle', 'TrussAluminium', [
        (-HalfLong, -HalfAcross, Deck), (-HalfLong, -HalfAcross, Deck + 0.300),
        (-HalfLong - 0.040, 0.0, Deck + 0.330), (-HalfLong, HalfAcross, Deck + 0.300),
        (-HalfLong, HalfAcross, Deck)], 0.013, 10)
    Kit.Revolve('Frame.HandleGrip', 'GripRubber',
                FrameAt((-HalfLong - 0.036, -0.086, Deck + 0.324), (0.0, 1.0, 0.0)),
                Lathe([(0.0, 0.0), (0.017, 0.0), (0.017, 0.172), (0.0, 0.172)]), 20)

    #-- Monitor ---------------------------------------------------------------------------------------------------------
    ScreenWidth, ScreenHeight = 0.540, 0.330
    Pivot = (0.040, 0.0, Deck + 0.031)
    Kit.Cylinder('Monitor.Column', 'AnodizedBlack', FloorFrame(Pivot), 0.022, 0.270, Segments=18)
    Kit.Revolve('Monitor.Knuckle', 'AnodizedBlack',
                FrameAt((Pivot[0], 0.0, Pivot[2] + 0.300), (0.0, 1.0, 0.0)),
                Lathe([(0.0, -0.016), (0.030, -0.016), (0.030, 0.016), (0.0, 0.016)]), 22)
    Kit.Pipe('Monitor.TiltArm', 'AnodizedBlack', [
        (Pivot[0], 0.0, Pivot[2] + 0.300), (Pivot[0] + 0.0365, 0.0, Pivot[2] + 0.392)], 0.016, 12)
    Screen = FrameAt((Pivot[0] + 0.030, 0.0, Pivot[2] + 0.375 + ScreenHeight * 0.5),
                     Normalize((-1.0, 0.0, 0.16)), (0.0, 0.0, 1.0))
    Kit.Profile('Monitor.Chassis', 'AnodizedBlack',
                FrameAt(Screen.Place((0.0, 0.0, -0.046)), Screen.ZAxis, Screen.XAxis),
                RoundCorners([(-ScreenHeight * 0.5, -ScreenWidth * 0.5), (ScreenHeight * 0.5, -ScreenWidth * 0.5),
                              (ScreenHeight * 0.5, ScreenWidth * 0.5), (-ScreenHeight * 0.5, ScreenWidth * 0.5)],
                             0.014), 0.046)
    Kit.Profile('Monitor.Screen', 'ScreenPanel',
                FrameAt(Screen.Place((0.0, 0.0, 0.0)), Screen.ZAxis, Screen.XAxis),
                PolygonLoop([(-ScreenHeight * 0.44, -ScreenWidth * 0.46), (ScreenHeight * 0.44, -ScreenWidth * 0.46),
                             (ScreenHeight * 0.44, ScreenWidth * 0.46), (-ScreenHeight * 0.44, ScreenWidth * 0.46)]),
                0.003, Start=-0.001)
    for Tag, Axis_, Reach in (('Top', Screen.XAxis, ScreenHeight * 0.5), ('Bottom', Screen.XAxis, -ScreenHeight * 0.5)):
        Hood = FrameAt(Screen.Place((Reach, 0.0, 0.004)),
                       Normalize((Axis_[0] * (1.0 if Tag == 'Top' else -1.0) * 1.0 + Screen.ZAxis[0] * 0.22,
                                  Axis_[1] * (1.0 if Tag == 'Top' else -1.0) * 1.0 + Screen.ZAxis[1] * 0.22,
                                  Axis_[2] * (1.0 if Tag == 'Top' else -1.0) * 1.0 + Screen.ZAxis[2] * 0.22)),
                       Screen.ZAxis)
        Kit.Profile('Monitor.%sHood' % Tag, 'MattPlastic', Hood,
                    PolygonLoop([(0.0, -ScreenWidth * 0.5), (0.135, -ScreenWidth * 0.5),
                                 (0.135, ScreenWidth * 0.5), (0.0, ScreenWidth * 0.5)]), 0.0022)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Profile('Monitor.%sHood' % Side, 'MattPlastic',
                    FrameAt(Screen.Place((0.0, Sign * ScreenWidth * 0.5, 0.004)),
                            Normalize((Screen.YAxis[0] * Sign + Screen.ZAxis[0] * 0.20,
                                       Screen.YAxis[1] * Sign + Screen.ZAxis[1] * 0.20,
                                       Screen.YAxis[2] * Sign + Screen.ZAxis[2] * 0.20)), Screen.XAxis),
                    PolygonLoop([(-ScreenHeight * 0.5, 0.0), (ScreenHeight * 0.5, 0.0),
                                 (ScreenHeight * 0.5, 0.135), (-ScreenHeight * 0.5, 0.135)]), 0.0022)

    #-- Recorder, distro and dressing -----------------------------------------------------------------------------------
    Kit.Block('Deck.Recorder', 'AnodizedBlack', FloorFrame((-0.190, -0.100, Deck + 0.031)), 0.180, 0.140, 0.052, 0.006)
    Kit.Block('Deck.RecorderFace', 'ScreenPanel', FloorFrame((-0.190, -0.100, Deck + 0.083)), 0.140, 0.100, 0.002)
    Knob(Kit, 'Deck.RecorderDial', (-0.108, -0.100, Deck + 0.085), 0.014, 0.012, (0.0, 0.0, 1.0), 'AnodizedBlack', 8)
    Kit.Block('Deck.Distro', 'SignalRed', FloorFrame((-0.190, 0.130, Deck + 0.031)), 0.220, 0.092, 0.062, 0.008)
    Socket = Kit.Revolve('Deck.DistroSocket', 'MattPlastic',
                         FrameAt((-0.268, 0.130, Deck + 0.093), (0.0, 0.0, 1.0)),
                         Lathe([(0.0, 0.0), (0.019, 0.0), (0.019, 0.008), (0.0, 0.008)]), 16)
    Kit.Linear(Socket, 4, (1.0, 0.0, 0.0), 0.052)
    PowerCable(Kit, 'Deck.MonitorFeed', (-0.268, 0.130, Deck + 0.101),
               (Pivot[0] + 0.0275, 0.0, Pivot[2] + 0.230), 0.14, 0.0052)
    Kit.Pipe('Shelf.SpareCable', 'CableJacket', [
        (0.120 + 0.130 * math.cos(2.0 * math.pi * Step / 24), 0.070 + 0.130 * math.sin(2.0 * math.pi * Step / 24),
         0.339 + 0.004 * Step / 24) for Step in range(25)], 0.0098, 10)

    Kit.Note('Cart.DeckHeight raises the shelf, frame and monitor column as one parametric group.')
    Kit.Weld('Frame.*', 'Deck.*')                                                # welded cart frame
    Kit.Weld('Monitor.Column', 'Monitor.Knuckle', 'Monitor.TiltArm')             # monitor arm casting
    Kit.Weld('Monitor.Chassis', 'Monitor.Screen', 'Monitor.*Hood')               # monitor shell + sunhood
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                        40 INCH C-STAND WITH GRIP ARM (C+ CLASS)
#------------------------------------------------------------------------------------------------------------------------

def BuildCStandGripArm():
    """📝 The forty-inch C-stand: the tall sibling of the century stand, modelled from the Matthews 40 inch
       C+ schematic (118 inch maximum height, detachable spring-loaded turtle base, 22 lb capacity). Three
       telescoping riser sections — bored tubes sliding inside one another under two clamp collars with
       T-handles — carry the grip head at up to three metres, and the forty-inch Hollywood arm leaves the jaw
       tilted down ten degrees, ending in a knurled collar and the 5/8 inch baby pin every fixture in the
       building knows how to sit on."""
    Kit = Part(
        'CStandGripArm',
        '40 Inch C-Stand with Grip Arm',
        'Three-riser column · turtle base · grip head · 40 inch arm tilted down · knurled baby pin',
        'C-stand: tall three-section stand with grip head and angled gobo arm.')

    ColumnHeight = Kit.Parameter('CStand.ColumnHeight', 2.550, 1.400, 2.950, 'floor to the grip head centre')
    ArmLength = Kit.Parameter('CStand.ArmLength', 1.016, 0.600, 1.200, 'gobo arm length, grip head to pin shoulder')

    Height = ColumnHeight.Current
    Reach = ArmLength.Current

    #-- staggered turtle base, legs socketed into the hub casting ---------------------------------------------
    Kit.Revolve('Base.Hub', 'AnodizedBlack', FloorFrame((0.0, 0.0, 0.052)), RoundedLathe(
        [(0.0, 0.0), (0.044, 0.0), (0.044, 0.084), (0.0, 0.084)], 0.006, Skip=(0, 3)), 28)
    for Step, Lift in enumerate((0.030, 0.062, 0.096)):
        Angle = 2.0 * math.pi * Step / 3 + math.pi / 2.0
        Outward = (math.cos(Angle), math.sin(Angle), 0.0)
        Toe = (0.470 * Outward[0], 0.470 * Outward[1], 0.0418)
        Root = (0.030 * Outward[0], 0.030 * Outward[1], 0.052 + Lift)
        Slope = Normalize((Toe[0] - Root[0], Toe[1] - Root[1], Toe[2] - Root[2]))
        Hem = SocketFoot(Kit, 'Base.Foot%d' % (Step + 1), Toe, Radius=0.023, Height=0.028, Stub=0.0060,
                         Axis=Slope, Shank=0.0115)
        Kit.Pipe('Base.Leg%d' % (Step + 1), 'AnodizedBlack', [Root, Hem], 0.0115, 16)
        TaperCollar(Kit, 'Base.LegKnuckle%d' % (Step + 1), Root, Slope, 0.0215, 0.0138, 0.040,
                    'AnodizedBlack', 0.0022, 20)

    #-- three telescoping risers: each tube bored for the next, collars with T-handles at the joints ------------
    Base = 0.136
    Joint1 = Base + (Height - Base) * 0.45
    Joint2 = Base + (Height - Base) * 0.75
    Kit.Cylinder('Column.Lower', 'AnodizedBlack', FloorFrame((0.0, 0.0, Base)), 0.0205, Joint1 - Base,
                 Inner=0.0146, Segments=22)
    Kit.Cylinder('Column.Middle', 'PolishedChrome', FloorFrame((0.0, 0.0, Joint1 - 0.180)), 0.0143, Joint2 - Joint1 + 0.180,
                 Inner=0.0130, Segments=20)
    Kit.Cylinder('Column.Upper', 'PolishedChrome', FloorFrame((0.0, 0.0, Joint2 - 0.180)), 0.0127,
                 Height - 0.048 - Joint2 + 0.180, Inner=0.0130, Segments=20)
    for Name, At, Bore, Outer in (('Lower', Joint1, 0.0205, 0.0290), ('Upper', Joint2, 0.0143, 0.0250)):
        Kit.Cylinder('Column.%sClamp' % Name, 'AnodizedBlack', FloorFrame((0.0, 0.0, At - 0.010)), Outer, 0.050,
                     Inner=Bore + 0.0003, Segments=24)
        Knob(Kit, 'Column.%sKnob' % Name, (Outer + 0.0063, 0.0, At + 0.015), 0.0150, 0.0130, (1.0, 0.0, 0.0),
             'AnodizedBlack', 8, Stem=0.006)

    #-- grip head on the upper riser, its jaw tilted so the arm leaves ten degrees down -------------------------
    Tilt = math.radians(-10.0)
    JawAxis = (math.cos(Tilt), 0.0, math.sin(Tilt))
    GripHead(Kit, 'Head.Top', (0.0, 0.0, Height), (0.0, 1.0, 0.0), 0.034, Stem=0.052,
             StemAxis=(0.0, 0.0, -1.0), StemRadius=0.0126,
             Jaw=0.0125, JawAxis=JawAxis, JawStart=0.008, JawLength=0.054)
    ArmStart = (JawAxis[0] * 0.036, 0.0, Height + JawAxis[2] * 0.036)
    Kit.Cylinder('Arm.Shaft', 'PolishedChrome', FrameAt(ArmStart, JawAxis), 0.0125, Reach, Segments=20)
    ArmEnd = (ArmStart[0] + JawAxis[0] * Reach, 0.0, ArmStart[2] + JawAxis[2] * Reach)
    #-- knurled collar pressed on the arm near its end, then the 5/8 inch baby pin the arm finishes in ----------
    CollarSpot = (ArmEnd[0] - JawAxis[0] * 0.038, 0.0, ArmEnd[2] - JawAxis[2] * 0.038)
    Knurl(Kit, 'Arm.PinCollar', CollarSpot, JawAxis, 0.0175, 0.030, 24, 0.0018, 'AnodizedBlack', Bore=0.0125)
    Kit.Cylinder('Arm.BabyPin', 'PolishedChrome', FrameAt(ArmEnd, JawAxis), 0.0079, 0.095, Segments=16)
    CapSpot = (ArmEnd[0] + JawAxis[0] * 0.095, 0.0, ArmEnd[2] + JawAxis[2] * 0.095)
    Kit.Revolve('Arm.PinCap', 'AnodizedBlack', FrameAt(CapSpot, JawAxis), RoundedLathe(
        [(0.0, 0.0), (0.0100, 0.0), (0.0100, 0.007), (0.0, 0.009)], 0.002, Skip=(0, 3)), 16)
    Kit.Weld('Arm.BabyPin', 'Arm.PinCap')

    Kit.Note('CStand.ColumnHeight drives all three riser sections; CStand.ArmLength drives the arm and its pin.')
    Kit.Weld('Base.Hub', 'Base.Leg*', 'Base.LegKnuckle*', 'Base.Foot*.*')        # welded turtle base
    Kit.Weld('Column.LowerClamp', 'Column.LowerKnob.Stem')
    Kit.Weld('Column.UpperClamp', 'Column.UpperKnob.Stem')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                             POLY BOUNCE BOARD & SUPPORT STAND
#------------------------------------------------------------------------------------------------------------------------

def BuildPolyBounceBoardStand():
    """📝 Automotive studio angled poly bounce board on a mechanical A-frame steel cradle stand:
       a rigid white studio bounce flat framed in extruded satin-aluminium U-channel with twin rear mounting
       spines, held at the target bounce angle by a welded floor skid base on levelling feet, pivoting front
       cradle lips, telescoping rear stanchions with diagonal pinned struts, a tie crossbar, jaw clamps and
       twin saddle sandbag counterweights — zero bare riser blocks."""
    Kit = Part(
        'PolyBounceBoardStand',
        'Angled Poly Bounce Board & Stand',
        'Two-point-one-five metre white bounce flat · aluminium perimeter channel · telescoping A-frame stand · sandbags',
        'Studio bounce rig: angled white poly reflector locked into a braced steel support stand.')

    BoardWidth = Kit.Parameter('Bounce.Width', 2.150, 1.200, 2.600, 'reflector panel width')
    BoardLength = Kit.Parameter('Bounce.Length', 1.680, 1.000, 2.200, 'reflector panel slope length')
    TiltDeg = Kit.Parameter('Bounce.TiltDeg', 33.0, 18.0, 60.0, 'tilt angle above the studio floor (degrees)')

    Width = BoardWidth.Current
    Length = BoardLength.Current
    Tilt = math.radians(TiltDeg.Current)
    CosT = math.cos(Tilt)
    SinT = math.sin(Tilt)

    # +X points inward toward the hero vehicle; -X is the outer rear side where the support frame stands.
    FrontX = 0.700
    FrontZ = 0.068
    RearEdgeX = FrontX - Length * CosT
    RailY = min(0.740, Width * 0.36)
    RailStartX = FrontX + 0.032
    RailEndX = RearEdgeX - 0.150
    RailSpan = RailStartX - RailEndX
    FootHeight = 0.022
    RailSize = 0.036
    RailCentreZ = FootHeight + 0.008 + 0.5 * RailSize

    #-- Floor skid base on four levelling feet -------------------------------------------------------------------------
    for SideTag, Sign in (('Left', -1.0), ('Right', 1.0)):
        Y = Sign * RailY
        Beam(Kit, 'Base.Rail%s' % SideTag, 'AnodizedBlack', (RailEndX, Y, RailCentreZ), (1.0, 0.0, 0.0),
             RailSpan, RailSize, RailSize, Round=0.004)
        for EndTag, FX in (('Front', RailStartX - 0.075), ('Rear', RailEndX + 0.065)):
            LevellingFoot(Kit, 'Base.Foot%s%s' % (SideTag, EndTag), (FX, Y, 0.0), Radius=0.030)
            Kit.Cylinder('Base.FootStem%s%s' % (SideTag, EndTag), 'BrushedSteel',
                         FloorFrame((FX, Y, FootHeight)), 0.0085, 0.012, Segments=14)

    CrossSpan = 2.0 * RailY - RailSize
    FrontCrossX = RailStartX - 0.160
    RearCrossX = RailEndX + 0.160
    for CrossTag, CX in (('FrontCross', FrontCrossX), ('RearCross', RearCrossX)):
        Beam(Kit, 'Base.%s' % CrossTag, 'AnodizedBlack', (CX, -0.5 * CrossSpan, RailCentreZ), (0.0, 1.0, 0.0),
             CrossSpan, RailSize, RailSize, Round=0.004)
        for SideTag, Sign in (('Left', -1.0), ('Right', 1.0)):
            YWall = Sign * (RailY - 0.5 * RailSize)
            Knee(Kit, 'Base.%sKnee%s' % (CrossTag, SideTag),
                 (CX + 0.5 * RailSize, YWall, RailCentreZ), (1.0, 0.0, 0.0), (0.0, -Sign, 0.0),
                 0.048, 0.048, Thickness=0.006, Lanes=(-0.010, 0.010), Material='AnodizedBlack')

    #-- White poly reflector panel, aluminium perimeter channel & twin rear spine rails --------------------------------
    UpSlope = (-CosT, 0.0, SinT)
    Across = (0.0, -1.0, 0.0)
    Normal = (SinT, 0.0, CosT)
    BoardFrame = Frame((FrontX - 0.5 * Length * CosT, 0.0, FrontZ + 0.5 * Length * SinT),
                       UpSlope, Across, Normal)
    PanelThick = 0.022
    SkinThick = 0.004
    TrimWall = 0.016

    Kit.Profile('Board.Face', 'PowderCoatWhite',
                Frame(BoardFrame.Place((0.0, 0.0, 0.0)), UpSlope, Across, Normal),
                RoundedRectangle(Length - 2.0 * TrimWall, Width - 2.0 * TrimWall, 0.008),
                PanelThick, Start=0.0)
    Kit.Profile('Board.Back', 'BlackFabric',
                Frame(BoardFrame.Place((0.0, 0.0, -SkinThick)), UpSlope, Across, Normal),
                RoundedRectangle(Length - 2.0 * TrimWall, Width - 2.0 * TrimWall, 0.008),
                SkinThick, Start=0.0)
    Kit.Profile('Board.PerimeterFrame', 'SatinAluminium',
                Frame(BoardFrame.Place((0.0, 0.0, -SkinThick - 0.002)), UpSlope, Across, Normal),
                RoundedRectangle(Length, Width, 0.012), PanelThick + SkinThick + 0.005,
                Inner=RoundedRectangle(Length - 2.0 * TrimWall, Width - 2.0 * TrimWall, 0.008))

    for SideTag, Sign in (('Left', -1.0), ('Right', 1.0)):
        Y = Sign * RailY
        SpineStart = (FrontX - 0.080 * CosT - Normal[0] * (SkinThick + 0.012), Y,
                      FrontZ + 0.080 * SinT - Normal[2] * (SkinThick + 0.012))
        Beam(Kit, 'Board.Spine%s' % SideTag, 'SatinAluminium', SpineStart, UpSlope,
             Length - 0.160, 0.024, 0.024, Round=0.003)

    #-- Front cradle shoes & rear telescoping stanchions with diagonal pinned struts ----------------------------------
    StanchionX = FrontX - 0.78 * Length * CosT
    SpineBottomZ = FrontZ + 0.78 * Length * SinT - Normal[2] * (SkinThick + 0.024)
    LowerPostTop = max(0.320, min(0.460, SpineBottomZ * 0.56))
    CrossTieZ = LowerPostTop - 0.085

    for SideTag, Sign in (('Left', -1.0), ('Right', 1.0)):
        Y = Sign * RailY
        # Front pivoting cradle lip cradling the lower board edge clear of the perimeter channel
        LipOrigin = (FrontX + 0.028, Y, RailCentreZ + 0.5 * RailSize + 0.014)
        PinTip = PinnedJoint(Kit, 'Cradle.FrontJoint%s' % SideTag, LipOrigin, (0.0, 1.0, 0.0),
                             (-1.0, 0.0, 0.0), Blade=0.030, Ear=0.011, Material='AnodizedBlack',
                             Root=0.024, Shank=0.0)
        CradleOrigin = (PinTip[0] - 0.036 * CosT - Normal[0] * 0.014, PinTip[1],
                        PinTip[2] + 0.036 * SinT - Normal[2] * 0.014)
        CradleFrame = Frame(CradleOrigin, UpSlope, Across, Normal)
        Kit.Block('Cradle.Shoe%s' % SideTag, 'AnodizedBlack', CradleFrame, 0.064, 0.056, 0.009, 0.003)
        Kit.Block('Cradle.Pad%s' % SideTag, 'GripRubber',
                  Frame(CradleFrame.Place((0.006, 0.0, 0.009)), UpSlope, Across, Normal),
                  0.056, 0.052, 0.005, 0.002)

        # Vertical outer & inner telescoping stanchion
        BaseMountZ = RailCentreZ + 0.5 * RailSize - 0.004
        Kit.Cylinder('Stand.OuterPost%s' % SideTag, 'AnodizedBlack',
                     FloorFrame((StanchionX, Y, BaseMountZ)), 0.021, LowerPostTop - BaseMountZ,
                     Inner=0.0164, Segments=22)
        TaperCollar(Kit, 'Stand.BaseCollar%s' % SideTag, (StanchionX, Y, BaseMountZ), (0.0, 0.0, 1.0),
                    0.032, 0.023, 0.034, 'AnodizedBlack', 0.002, 22)
        Sleeve(Kit, 'Stand.Clamp%s' % SideTag, (StanchionX, Y, LowerPostTop - 0.028), (0.0, 0.0, 1.0),
               0.0213, 0.029, 0.034, 'AnodizedBlack')
        Knob(Kit, 'Stand.ClampKnob%s' % SideTag, (StanchionX - 0.029, Y, LowerPostTop - 0.011),
             0.014, 0.012, (-1.0, 0.0, 0.0), 'AnodizedBlack', 8)
        JawPivot = (StanchionX, Y, SpineBottomZ - 0.054)
        InnerLen = max(0.160, (JawPivot[2] - 0.013) - (LowerPostTop - 0.110))
        Kit.Cylinder('Stand.InnerPost%s' % SideTag, 'BrushedSteel',
                     FloorFrame((StanchionX, Y, LowerPostTop - 0.110)), 0.0160, InnerLen, Segments=20)

        # Upper pivoting jaw saddle below the rear aluminium spine (clean tangential contact, no overlap)
        JawTip = PinnedJoint(Kit, 'Stand.HeadJoint%s' % SideTag, JawPivot, (0.0, 1.0, 0.0),
                             (0.0, 0.0, 1.0), Blade=0.026, Ear=0.011, Material='AnodizedBlack',
                             Root=0.022, Shank=0.0)
        JawFrame = Frame(JawTip, UpSlope, Across, Normal)
        Kit.Block('Stand.ClampJaw%s' % SideTag, 'AnodizedBlack', JawFrame, 0.088, 0.052, 0.014, 0.003)
        Knob(Kit, 'Stand.HeadKnob%s' % SideTag,
             JawFrame.Place((0.0, -Sign * 0.026, 0.007)), 0.012, 0.010,
             (0.0, Sign, 0.0), 'AnodizedBlack', 8)

        # Diagonal rear brace strut between rear floor rail and stanchion mid-collar
        LugX = RearCrossX + 0.080
        BottomPivot = BandLug(Kit, 'Stand.BraceFoot%s' % SideTag, (LugX, Y, RailCentreZ),
                              (1.0, 0.0, 0.0), 0.018, (0.0, 0.0, 1.0), 0.038, (0.0, 1.0, 0.0),
                              'AnodizedBlack', Band='AnodizedBlack')
        TopPivot = BandLug(Kit, 'Stand.BraceTop%s' % SideTag, (StanchionX, Y, CrossTieZ),
                           (0.0, 0.0, 1.0), 0.021, (-1.0, 0.0, 0.0), 0.042, (0.0, 1.0, 0.0),
                           'AnodizedBlack', Band='AnodizedBlack')
        StrutDir = Normalize((BottomPivot[0] - TopPivot[0], BottomPivot[1] - TopPivot[1],
                              BottomPivot[2] - TopPivot[2]))
        StrutHead = PinnedJoint(Kit, 'Stand.StrutTop%s' % SideTag, TopPivot, (0.0, 1.0, 0.0),
                                StrutDir, Blade=0.024, Ear=0.010, Thickness=0.0038, HalfGap=0.0042,
                                PinRadius=0.0030, Material='AnodizedBlack', Ears=0, Shank=0.0080)
        StrutAnkle = PinnedJoint(Kit, 'Stand.StrutFoot%s' % SideTag, BottomPivot, (0.0, 1.0, 0.0),
                                 (-StrutDir[0], -StrutDir[1], -StrutDir[2]), Blade=0.024, Ear=0.010,
                                 Thickness=0.0038, HalfGap=0.0042, PinRadius=0.0030,
                                 Material='AnodizedBlack', Ears=0, Shank=0.0080)
        Kit.Pipe('Stand.Strut%s' % SideTag, 'BrushedSteel', [StrutHead, StrutAnkle], 0.0080, 12)

    # Horizontal rear tie crossbar welded to bored clamps around the two outer posts
    CrossBarSpan = 2.0 * (RailY - 0.024)
    Kit.Cylinder('Stand.CrossBar', 'BrushedSteel',
                 FrameAt((StanchionX, -0.5 * CrossBarSpan, CrossTieZ), (0.0, 1.0, 0.0)),
                 0.0135, CrossBarSpan, Segments=18)
    for SideTag, Sign in (('Left', -1.0), ('Right', 1.0)):
        Sleeve(Kit, 'Stand.CrossClamp%s' % SideTag, (StanchionX, Sign * RailY, CrossTieZ - 0.016),
               (0.0, 0.0, 1.0), 0.0213, 0.028, 0.032, 'AnodizedBlack')

    #-- Twin saddle sandbag counterweights draped over rear cross-rail (webbing seated onto cross-rail) ----------------
    for SideTag, Sign in (('Left', -1.0), ('Right', 1.0)):
        BagY = Sign * (RailY * 0.52)
        for LobeTag, OffsetX in (('Front', 0.098), ('Rear', -0.098)):
            Kit.Revolve('Ballast.%s%sLobe' % (SideTag, LobeTag), 'BlackFabric',
                        FloorFrame((RearCrossX + OffsetX, BagY, 0.0)), RoundedLathe([
                            (0.0, 0.000), (0.072, 0.008), (0.078, 0.044), (0.060, 0.088), (0.0, 0.098)],
                            0.024, Skip=(0,)), 20)
        Kit.Profile('Ballast.%sWebbing' % SideTag, 'BlackFabric',
                    Frame((RearCrossX, BagY, RailCentreZ + 0.5 * RailSize),
                          (1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)),
                    RoundCorners([(-0.115, -0.062), (0.115, -0.062), (0.115, 0.062), (-0.115, 0.062)], 0.018),
                    0.014)
        Kit.Block('Ballast.%sTag' % SideTag, 'SignalRed',
                  FloorFrame((RearCrossX, BagY, RailCentreZ + 0.5 * RailSize + 0.014)), 0.036, 0.022, 0.002)

    Kit.Note('Bounce.Width, Bounce.Length and Bounce.TiltDeg adjust the poly panel and its braced support cradle.')
    Kit.Weld('Base.Rail*', 'Base.FootStem*', 'Base.FrontCross*', 'Base.RearCross*',
             'Stand.OuterPost*', 'Stand.BaseCollar*', 'Stand.CrossClamp*', 'Stand.CrossBar',
             'Stand.BraceFoot*.Band', 'Stand.BraceFoot*.Ear*',
             'Stand.BraceTop*.Band', 'Stand.BraceTop*.Ear*',
             'Cradle.FrontJoint*.Ear*')
    Kit.Weld('Cradle.ShoeLeft', 'Cradle.FrontJointLeft.Blade')
    Kit.Weld('Cradle.ShoeRight', 'Cradle.FrontJointRight.Blade')
    Kit.Weld('Stand.InnerPostLeft', 'Stand.HeadJointLeft.Ear*')
    Kit.Weld('Stand.InnerPostRight', 'Stand.HeadJointRight.Ear*')
    Kit.Weld('Stand.ClampJawLeft', 'Stand.HeadJointLeft.Blade', 'Stand.HeadKnobLeft*')
    Kit.Weld('Stand.ClampJawRight', 'Stand.HeadJointRight.Blade', 'Stand.HeadKnobRight*')
    Kit.Weld('Stand.StrutLeft', 'Stand.StrutTopLeft.*', 'Stand.StrutFootLeft.*')
    Kit.Weld('Stand.StrutRight', 'Stand.StrutTopRight.*', 'Stand.StrutFootRight.*')
    Kit.Weld('Ballast.Left*')
    Kit.Weld('Ballast.Right*')
    return Kit


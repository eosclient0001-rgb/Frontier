#==========================================================================================================================================
#                                                    ARCHITECTURALLIGHTING.PY
#==========================================================================================================================================
# 🧩 Architectural luminaire suite (17 ceiling-hung & recessed fixtures imported and translated into parametric
#    SolidArc CAD solids from streamlinkinbox/Frontier architecturalLightingProps.ts).
#    Metres, Z up, lowest surface seated on z = 0, and hoisted to the 3.0 m ceiling plane via Kit.Hoist(Storey - Ceiling).

import math

from Assembly import CircleLoop, Part, RoundedRectangle
from Geometry import Add, Cross, Dot, FloorFrame, FrameAt, Normalize, Scale, TessellateLoop
from Parts.Common import Beam, Knurl, Lathe, Outline, RoundedLathe, Sleeve
from Parts.Fixtures import (
    Along, BarrelDrop, Bearing, CableBoss, CeilingRose, ChamferedBar, ChamferedTube, CordBore,
    CordRadius, DropWire, FoldedSheet, LensRun, LoopCord, SectionFrame, Slip, SpigotCap,
    SpotBarrel, Storey, WireBore, WireRadius,
)


#------------------------------------------------------------------------------------------------------------------------
#                                                     SHARED HELPERS
#------------------------------------------------------------------------------------------------------------------------

def LoopMinV(Loop):
    """Minimum height on the same sampled outline used for the mesh."""
    return min(Point[1] for Point in TessellateLoop(Loop, 10))


def GroundedFoldedSheet(Bend, Thickness, Round=0.0010):
    """FoldedSheet shifted vertically so its exact lowest point sits on v = 0.0."""
    Raw = FoldedSheet(Bend, Thickness, Round=Round)
    Shift = -LoopMinV(Raw)
    Shifted = [(U, V + Shift) for U, V in Bend]
    return FoldedSheet(Shifted, Thickness, Round=Round), Shift


def SpurGearPoints(PitchR, Teeth=24, Addendum=0.0040, Phase=0.0):
    RootR = PitchR - Addendum
    TipR = PitchR + Addendum
    Step = 2.0 * math.pi / Teeth
    Pts = []
    for I in range(Teeth):
        A0 = I * Step + Phase
        for Frac, Rad in ((0.00, RootR), (0.20, RootR), (0.32, TipR), (0.62, TipR), (0.74, RootR)):
            Ang = A0 + Frac * Step
            Pts.append((math.cos(Ang) * Rad, math.sin(Ang) * Rad))
    return Outline(Pts, Round=0.0)


def BarrelGripperDrop(Target, Name, BottomSpot, CeilingZ, Sink=0.006, RoseR=0.024):
    """Two-stage machined barrel cable gripper + socketed stainless wire + bored ceiling rose."""
    Mouth = CableBoss(Target, '%s.Gripper' % Name, BottomSpot, (0.0, 0.0, 1.0),
                      Radius=0.0058, Height=0.020, Bore=WireBore, Material='PolishedChrome',
                      Sink=Sink, Round=0.0014, Segments=18)
    TopMouth = CeilingRose(Target, '%s.Rose' % Name, (BottomSpot[0], BottomSpot[1], CeilingZ),
                           Radius=RoseR, Material='AnodizedBlack', Bore=WireBore)
    DropWire(Target, '%s.Wire' % Name, TopMouth, Mouth, Radius=WireRadius, Material='BrushedSteel', Bite=0.011)
    return '%s.Gripper' % Name


def CanopySpigotDrop(Target, Name, BottomSpot, CanopyBottomZ, Sink=0.006):
    """Barrel gripper at BottomSpot + bored downward spigot under a shared Canopy.Rail + taut wire."""
    BotMouth = CableBoss(Target, '%s.Gripper' % Name, BottomSpot, (0.0, 0.0, 1.0),
                         Radius=0.0056, Height=0.018, Bore=WireBore, Material='PolishedChrome',
                         Sink=Sink, Round=0.0014, Segments=18)
    TopMouth = CableBoss(Target, '%s.Spigot' % Name, (BottomSpot[0], BottomSpot[1], CanopyBottomZ),
                         (0.0, 0.0, -1.0), Radius=0.0065, Height=0.014, Bore=WireBore,
                         Material='AnodizedBlack', Sink=0.005, Round=0.0014, Segments=18)
    DropWire(Target, '%s.Wire' % Name, TopMouth, BotMouth, Radius=WireRadius, Material='BrushedSteel', Bite=0.009)
    return ('%s.Gripper' % Name, '%s.Spigot' % Name)


def TriangularDeltaYoke(Target, Name, XPos, HalfBaseY, BaseZ, ApexZ, SleeveR, StrapW=0.015, Thick=0.0034):
    """Open triangular flat-bar yoke wrapping two lower sleeves at (±HalfBaseY, BaseZ) up to a top clevis lug."""
    RIn = SleeveR + Slip
    ROut = RIn + Thick
    Outer = [(-HalfBaseY, BaseZ - ROut), (HalfBaseY, BaseZ - ROut)]
    for K in range(9):
        Ang = -0.5 * math.pi + (0.72 * math.pi) * (K / 8.0)
        Outer.append((HalfBaseY + math.cos(Ang) * ROut, BaseZ + math.sin(Ang) * ROut))
    Outer.extend([(0.0070, ApexZ), (0.0070, ApexZ + 0.020), (-0.0070, ApexZ + 0.020), (-0.0070, ApexZ)])
    for K in range(9):
        Ang = 0.78 * math.pi + (0.72 * math.pi) * (K / 8.0)
        Outer.append((-HalfBaseY + math.cos(Ang) * ROut, BaseZ + math.sin(Ang) * ROut))

    Inner = []
    for K in range(8):
        Ang = -0.42 * math.pi + (1.12 * math.pi) * (K / 7.0)
        Inner.append((-HalfBaseY + math.cos(Ang) * (RIn + 0.002), BaseZ + math.sin(Ang) * (RIn + 0.002)))
    Inner.append((0.0, ApexZ - 0.008))
    for K in range(8):
        Ang = 0.30 * math.pi - (0.72 * math.pi) * (K / 7.0)
        Inner.append((HalfBaseY + math.cos(Ang) * (RIn + 0.002), BaseZ + math.sin(Ang) * (RIn + 0.002)))

    Plane = SectionFrame((XPos - 0.5 * StrapW, 0.0, 0.0), (1.0, 0.0, 0.0))
    Target.Profile(Name, 'CameraShell', Plane, Outline(Outer, Round=0.0012), StrapW,
                   Inner=Outline(Inner, Round=0.0012))
    Target.Cylinder('%s.ClevisPin' % Name, 'PolishedChrome',
                    FrameAt((XPos - 0.5 * StrapW - 0.0025, 0.0, ApexZ + 0.011), (1.0, 0.0, 0.0)),
                    0.0032, StrapW + 0.0050, Segments=14)


#========================================================================================================================
#  #01 — GEARED TWIN-WING V-REFLECTOR PENDANT
#========================================================================================================================

def BuildGearedTwinWingPendant():
    Kit = Part(
        'GearedTwinWingPendant',
        'Geared Twin-Wing V-Reflector Pendant',
        'Brushed-aluminium V-wings · meshing 24-tooth steel spur gears · V-strut linkages · dual 2800K LED tubes',
        'Kinetic industrial sheet-metal linear pendant with meshing end spur gears and dual warm LED tubes.')

    SpanP = Kit.Parameter('WingPendant.Span', 0.960, 0.720, 1.400, 'wing reflector length')
    DropP = Kit.Parameter('WingPendant.Drop', 0.680, 0.300, 1.600, 'suspension drop to ceiling')

    Span = SpanP.Current
    Drop = DropP.Current
    HalfX = 0.5 * Span
    WingPlane = SectionFrame((-HalfX, 0.0, 0.0), (1.0, 0.0, 0.0))

    _, ZShift = GroundedFoldedSheet([(0.036, 0.095), (0.165, -0.052), (0.184, -0.056)], 0.0036, Round=0.0008)
    WeldBag = []
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        Bend = [(Sign * 0.036, 0.095 + ZShift), (Sign * 0.165, -0.052 + ZShift), (Sign * 0.184, -0.056 + ZShift)]
        Kit.Profile('Wing%s' % Tag, 'SatinAluminium', WingPlane, FoldedSheet(Bend, 0.0036, Round=0.0008), Span)
        WeldBag.append('Wing%s' % Tag)
        Normal = Normalize((-Sign * 0.7516, 0.0, -0.6595))
        for BIdx, BX in enumerate((-0.32 * Span, 0.32 * Span), start=1):
            Spot = (BX, Sign * 0.1005, 0.0215 + ZShift)
            BName = 'Wing%s.Bolt%d' % (Tag, BIdx)
            Kit.Cylinder(BName, 'PolishedChrome',
                         FrameAt(Along(Spot, Normal, -0.004), Normal), 0.0055, 0.008, Segments=14)
            WeldBag.append(BName)

    # Dual warm LED tubes + bored end sleeves + cross-tie bridges linking wings, tubes and gears
    TubeLen = Span - 0.088
    TubeZ = -0.022 + ZShift
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        TY = Sign * 0.056
        Kit.Cylinder('Tube%s.Core' % Tag, 'OpalDiffuser',
                     FrameAt((-0.5 * TubeLen, TY, TubeZ), (1.0, 0.0, 0.0)), 0.0142, TubeLen, Segments=26)
        WeldBag.append('Tube%s.Core' % Tag)
        for ESign, ETag in ((-1.0, 'Aft'), (1.0, 'Fore')):
            CapOuterX = ESign * (0.5 * TubeLen + 0.018)
            SpigotCap(Kit, 'Tube%s.Cap%s' % (Tag, ETag), 'CameraShell',
                      (CapOuterX, TY, TubeZ), (-ESign, 0.0, 0.0),
                      0.0172, 0.034, 0.0142 + Slip, 0.018, 0.0018, 26)
            WeldBag.append('Tube%s.Cap%s' % (Tag, ETag))

    # Meshing 24-tooth spur gears above the V-apex at both ends + cross-yokes + barrel grippers
    GearZ = 0.150 + ZShift
    PitchR = 0.0420
    GearCenterY = 0.0472
    CeilingZ = GearZ + 0.068 + Drop
    for ESign, ETag in ((-1.0, 'Aft'), (1.0, 'Fore')):
        GX = ESign * (HalfX - 0.036)
        StrutX = ESign * (0.5 * TubeLen + 0.008)
        # Upper cross-bridge tying WingR and WingL upper lips into the end strut assembly
        Kit.Block('EndCross%s' % ETag, 'SatinAluminium',
                  FloorFrame((GX, 0.0, 0.082 + ZShift)),
                  0.014, 0.110, 0.014, Round=0.002)
        Kit.Block('TubeCross%s' % ETag, 'SatinAluminium',
                  FloorFrame((StrutX, 0.0, TubeZ - 0.005)),
                  0.008, 0.124, 0.010, Round=0.002)
        WeldBag.extend(['EndCross%s' % ETag, 'TubeCross%s' % ETag])

        for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
            GY = Sign * GearCenterY
            Phase = (math.pi / 24.0) if Sign > 0.0 else 0.0
            GearName = 'Gear%s%s' % (ETag, Tag)
            GPlane = SectionFrame((GX - 0.006, GY, GearZ), (1.0, 0.0, 0.0))
            Kit.Profile(GearName, 'CameraShell', GPlane, SpurGearPoints(PitchR, 24, 0.0040, Phase), 0.012)
            Kit.Cylinder('%s.Hub' % GearName, 'SatinAluminium',
                         FrameAt((GX - 0.008, GY, GearZ), (1.0, 0.0, 0.0)), 0.022, 0.016, Segments=24)
            Kit.Cylinder('%s.Hub.Axle' % GearName, 'PolishedChrome',
                         FrameAt((GX - 0.011, GY, GearZ), (1.0, 0.0, 0.0)), 0.0068, 0.022, Segments=6)
            WeldBag.extend([GearName, '%s.Hub' % GearName, '%s.Hub.Axle' % GearName])

            RiserY = Sign * 0.026
            Kit.Block('Strut%s%s.Riser' % (ETag, Tag), 'SatinAluminium',
                      FloorFrame((StrutX, RiserY, TubeZ + 0.002)),
                      0.007, 0.012, GearZ - TubeZ + 0.004, Round=0.002)
            WeldBag.append('Strut%s%s.Riser' % (ETag, Tag))

            StrapTop = GearZ + 0.062
            Kit.Block('Strap%s%s' % (ETag, Tag), 'SatinAluminium',
                      FloorFrame((StrutX, GY, GearZ)),
                      0.006, 0.010, StrapTop - GearZ, Round=0.0015)
            WeldBag.append('Strap%s%s' % (ETag, Tag))
            Gripper = BarrelGripperDrop(Kit, 'Hanger%s%s' % (ETag, Tag),
                                        (StrutX, GY, StrapTop - 0.002), CeilingZ, Sink=0.008)
            WeldBag.append(Gripper)

    Kit.Weld(*WeldBag)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #02 — FOLDED TWIN-PLATE FLARED SQUARE PENDANT
#========================================================================================================================

def BuildFoldedFlareSquarePendant():
    Kit = Part(
        'FoldedFlareSquarePendant',
        'Folded Twin-Plate Flared Square Pendant',
        'Parallel brushed-silver plates press-bent at 38° · recessed 3000K PMMA block diffuser · twin cables',
        'Compact architectural square pendant with press-bent flared aluminium skirts around a glowing PMMA core.')

    SpanP = Kit.Parameter('FlarePendant.Width', 0.255, 0.180, 0.480, 'extruded plate width')
    DropP = Kit.Parameter('FlarePendant.Drop', 0.780, 0.300, 1.800, 'cable suspension drop')

    Span = SpanP.Current
    Drop = DropP.Current
    _, ZShift = GroundedFoldedSheet([(0.036, 0.145), (0.036, -0.018), (0.120, -0.122)], 0.0042, Round=0.0010)
    Plane = SectionFrame((-0.5 * Span, 0.0, 0.0), (1.0, 0.0, 0.0))

    WeldBag = []
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        Bend = [(Sign * 0.036, 0.145 + ZShift), (Sign * 0.036, -0.018 + ZShift), (Sign * 0.120, -0.122 + ZShift)]
        Kit.Profile('Plate%s' % Tag, 'SatinAluminium', Plane, FoldedSheet(Bend, 0.0042, Round=0.0010), Span)
        WeldBag.append('Plate%s' % Tag)

    # Recessed warm PMMA diffuser block biting 0.8 mm into both welded plates for solid physical union
    DiffTop = 0.140 + ZShift
    DiffBot = -0.044 + ZShift
    Kit.Block('CoreDiffuser', 'OpalDiffuser', FloorFrame((0.0, 0.0, DiffBot)),
              Span - 0.018, 0.070, DiffTop - DiffBot, Round=0.003)
    WeldBag.append('CoreDiffuser')

    for PIdx, PX in enumerate((-0.34 * Span, 0.34 * Span), start=1):
        for Side, SY in (('R', -0.038), ('L', 0.038)):
            CapName = 'Standoff%d%s' % (PIdx, Side)
            Kit.Cylinder(CapName, 'PolishedChrome',
                         FrameAt((PX, SY - (0.004 if SY < 0 else 0.0), 0.118 + ZShift), (0.0, 1.0, 0.0)),
                         0.0052, 0.004, Segments=16)
            WeldBag.append(CapName)

    CeilingZ = DiffTop + 0.022 + Drop
    for HIdx, HX in enumerate((-0.32 * Span, 0.32 * Span), start=1):
        Gripper = BarrelGripperDrop(Kit, 'Hanger%d' % HIdx, (HX, 0.0, DiffTop - 0.002), CeilingZ,
                                    Sink=0.010, RoseR=0.022)
        WeldBag.append(Gripper)

    Kit.Weld(*WeldBag)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #03 — INVERTED-T RAW FOLDED STEEL AMBER SLOT
#========================================================================================================================

def BuildInvertedTRawSteelSlot():
    Kit = Part(
        'InvertedTRawSteelSlot',
        'Inverted-T Raw Folded Steel Amber Slot',
        'Cold-rolled mill-scale steel twin spine fins · 90° horizontal flanges · molten 2200K amber slot emitter',
        'Brutalist cold-rolled folded-steel linear luminaire with corner rivets and a recessed 2200K amber slot.')

    SpanP = Kit.Parameter('AmberSlot.Length', 1.380, 0.800, 2.200, 'folded steel span')
    DropP = Kit.Parameter('AmberSlot.Drop', 0.760, 0.300, 1.800, 'wire suspension drop')

    Span = SpanP.Current
    Drop = DropP.Current
    FinTop = 0.220
    SlotHalf = 0.016
    Thick = 0.0040
    Plane = SectionFrame((-0.5 * Span, 0.0, 0.0), (1.0, 0.0, 0.0))

    WeldBag = []
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        Pts = [
            (Sign * SlotHalf, 0.0),
            (Sign * 0.148, 0.0),
            (Sign * 0.148, Thick),
            (Sign * (SlotHalf + Thick), Thick),
            (Sign * (SlotHalf + Thick), FinTop),
            (Sign * SlotHalf, FinTop),
        ]
        Kit.Profile('SteelHalf%s' % Tag, 'MillScaleSteel', Plane, Outline(Pts, Round=0.0008), Span)
        WeldBag.append('SteelHalf%s' % Tag)

    # Recessed 2200K molten-amber linear bar inside the central chimney slot
    Kit.Block('AmberBar', 'AmberDiffuser', FloorFrame((0.0, 0.0, 0.008)),
              Span - 0.040, 2.0 * SlotHalf - 0.0016, 0.028, Round=0.002)
    WeldBag.append('AmberBar')

    CeilingZ = FinTop + 0.020 + Drop
    for EIdx, EX in enumerate((-0.5 * Span + 0.036, 0.5 * Span - 0.036), start=1):
        Spacer = 'Spacer%d' % EIdx
        Kit.Block(Spacer, 'AnodizedBlack', FloorFrame((EX, 0.0, FinTop - 0.046)),
                  0.018, 2.0 * SlotHalf + 0.001, 0.044, Round=0.002)
        Kit.Cylinder('%s.Rivet' % Spacer, 'PolishedChrome',
                     FrameAt((EX, -(SlotHalf + Thick + 0.003), FinTop - 0.022), (0.0, 1.0, 0.0)),
                     0.0042, 2.0 * (SlotHalf + Thick + 0.003), Segments=14)
        Gripper = BarrelGripperDrop(Kit, 'Hanger%d' % EIdx, (EX, 0.0, FinTop - 0.003), CeilingZ, Sink=0.010)
        WeldBag.extend([Spacer, Gripper])

    Kit.Weld(*WeldBag)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #04 — CONTINUOUS MATTE-BLACK TUBULAR ROD BAR
#========================================================================================================================

def BuildContinuousTubularRodBar():
    Kit = Part(
        'ContinuousTubularRodBar',
        'Continuous Matte-Black Tubular Rod Bar',
        'Ø38 mm bi-material extruded bar · flush 4000K lower lens · joiner collars · 3 rigid stems & canopies',
        'Minimalist ceiling-stem linear rod bar with satin-black upper shell and flush 4000K opal lower lens.')

    SpanP = Kit.Parameter('RodBar.Length', 2.080, 1.200, 3.000, 'overall bar length')
    DropP = Kit.Parameter('RodBar.Drop', 0.720, 0.280, 1.800, 'rigid stem length')

    Span = SpanP.Current
    Drop = DropP.Current
    Rad = 0.0190
    CollarR = Rad + 0.0018
    AxisZ = CollarR
    HalfX = 0.5 * Span

    Kit.Cylinder('Bar.Shell', 'AnodizedBlack',
                 FrameAt((-HalfX + 0.010, 0.0, AxisZ), (1.0, 0.0, 0.0)),
                 Rad, Span - 0.020, Segments=32)
    LensRun(Kit, 'Bar.Shell', (0.0, 0.0, AxisZ), (1.0, 0.0, 0.0), AxisZ, Rad,
            [(-HalfX + 0.032, -0.024), (0.024, HalfX - 0.032)],
            Glass='CoolDaylightDiffuser', Proud=0.0012, Wide=0.0156, Deep=0.0080)

    WeldBag = ['Bar.Shell']
    for Side, Sign in (('L', -1.0), ('R', 1.0)):
        SpigotCap(Kit, 'Bar.EndCap%s' % Side, 'AnodizedBlack',
                  (Sign * HalfX, 0.0, AxisZ), (-Sign, 0.0, 0.0),
                  CollarR, 0.026, Rad + Slip, 0.018, 0.0018, 32)
        WeldBag.append('Bar.EndCap%s' % Side)
    ChamferedTube(Kit, 'Bar.MidCollar', 'AnodizedBlack', (-0.018, 0.0, AxisZ), (1.0, 0.0, 0.0),
                  CollarR, 0.036, 0.0018, Rad + Slip, 32)
    WeldBag.append('Bar.MidCollar')

    CeilingZ = AxisZ + CollarR + Drop + 0.016
    StemBore = 0.0036 + Slip
    for SIdx, SX in enumerate((-0.38 * Span, 0.0, 0.38 * Span), start=1):
        BossMouth = CableBoss(Kit, 'Stem%d.Boss' % SIdx, (SX, 0.0, AxisZ + Rad - 0.003),
                              (0.0, 0.0, 1.0), Radius=0.0078, Height=0.015, Bore=StemBore,
                              Material='AnodizedBlack', Sink=0.008, Segments=20)
        RoseMouth = CeilingRose(Kit, 'Stem%d.Canopy' % SIdx, (SX, 0.0, CeilingZ),
                                Radius=0.042, Material='AnodizedBlack', Bore=StemBore, Spigot=0.009)
        DropWire(Kit, 'Stem%d.Tube' % SIdx, RoseMouth, BossMouth,
                 Radius=0.0036, Material='AnodizedBlack', Bite=0.010)
        WeldBag.append('Stem%d.Boss' % SIdx)

    Kit.Weld(*WeldBag)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #05 — ASYMMETRIC FOLDED BRONZE HOOD LINEAR
#========================================================================================================================

def BuildAsymmetricBronzeHoodTube():
    Kit = Part(
        'AsymmetricBronzeHoodTube',
        'Asymmetric Folded Bronze Hood Linear',
        'Lathe-stepped dark-bronze spine with V-grooved caps · folded asymmetric bronze hood · 3000K trough',
        'Architectural folded-shade linear pendant in dark bronze with protruding V-grooved cylindrical spine.')

    HoodP = Kit.Parameter('BronzeHood.HoodSpan', 1.240, 0.800, 2.000, 'folded bronze hood length')
    DropP = Kit.Parameter('BronzeHood.Drop', 0.740, 0.300, 1.800, 'wire suspension drop')

    HoodLen = HoodP.Current
    RodLen = HoodLen + 0.140
    Drop = DropP.Current
    RodR = 0.0210
    HoodSheet, ZShift = GroundedFoldedSheet(
        [(-0.088, -0.056), (-0.024, 0.056), (0.022, 0.058), (0.106, -0.044)],
        0.0032, Round=0.0012)
    SpineZ = 0.042 + ZShift

    HoodPlane = SectionFrame((-0.5 * HoodLen, 0.0, 0.0), (1.0, 0.0, 0.0))
    Kit.Profile('Hood', 'ArchitecturalBronze', HoodPlane, HoodSheet, HoodLen)

    # Protruding bronze cylindrical spine with lathe-stepped V-grooved end caps
    Kit.Cylinder('Spine', 'ArchitecturalBronze',
                 FrameAt((-0.5 * RodLen, 0.0, SpineZ), (1.0, 0.0, 0.0)), RodR, RodLen, Segments=32)
    WeldBag = ['Hood', 'Spine']
    for Side, Sign in (('L', -1.0), ('R', 1.0)):
        Origin = (Sign * 0.5 * RodLen, 0.0, SpineZ)
        Kit.Revolve('SpineCap%s' % Side, 'ArchitecturalBronze', FrameAt(Origin, (Sign, 0.0, 0.0)),
                    Lathe([
                        (0.0, -0.008), (RodR * 0.96, -0.008), (RodR * 0.96, 0.010),
                        (RodR * 0.82, 0.012), (RodR * 0.82, 0.016),
                        (RodR * 0.95, 0.018), (RodR * 0.92, 0.032), (0.0, 0.032),
                    ]), 28)
        WeldBag.append('SpineCap%s' % Side)

    # Recessed warm 3000K triangular diffuser prism reaching up into Spine for solid union
    DiffPts = [(-0.064, -0.028 + ZShift), (0.078, -0.020 + ZShift), (0.002, 0.028 + ZShift)]
    DiffPlane = SectionFrame((-0.5 * HoodLen + 0.010, 0.0, 0.0), (1.0, 0.0, 0.0))
    Kit.Profile('Diffuser', 'OpalDiffuser', DiffPlane, Outline(DiffPts, Round=0.002), HoodLen - 0.020)
    WeldBag.append('Diffuser')

    CeilingZ = SpineZ + RodR + 0.024 + Drop
    for HIdx, HX in enumerate((-0.42 * HoodLen, 0.42 * HoodLen), start=1):
        Gripper = BarrelGripperDrop(Kit, 'Hanger%d' % HIdx, (HX, 0.0, SpineZ + RodR + 0.002),
                                    CeilingZ, Sink=0.012)
        WeldBag.append(Gripper)

    Kit.Weld(*WeldBag)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #06 — 3-TUBE EQUILATERAL DELTA-TRUSS CHANDELIER
#========================================================================================================================

def BuildDeltaTrussChandelier():
    Kit = Part(
        'DeltaTrussChandelier',
        '3-Tube Equilateral Delta-Truss Chandelier',
        'Three frosted 3500K opal tubes in equilateral delta cross-section · 4 flat-bar yokes · clevis pins',
        'Modular 1.92 m three-tube delta-truss chandelier bound by folded flat-bar triangular yokes.')

    SpanP = Kit.Parameter('DeltaTruss.Length', 1.920, 1.200, 2.800, 'truss tube span')
    DropP = Kit.Parameter('DeltaTruss.Drop', 0.720, 0.300, 1.800, 'wire suspension drop')

    Span = SpanP.Current
    Drop = DropP.Current
    TubeR = 0.0145
    SleeveR = 0.0172
    TrussR = 0.0640
    # Lowest point is bottom of the delta yoke under the two lower sleeves -> BaseZ - (SleeveR + Slip + 0.0034) = 0
    BaseZ = SleeveR + Slip + 0.0034
    ApexTubeZ = BaseZ + TrussR * 1.44
    HalfBaseY = TrussR * 0.88
    YokeApexZ = ApexTubeZ + 0.028

    Stations = (-0.43 * Span, -0.15 * Span, 0.15 * Span, 0.43 * Span)
    Tubes = (('Apex', 0.0, ApexTubeZ), ('Right', -HalfBaseY, BaseZ), ('Left', HalfBaseY, BaseZ))

    WeldBag = []
    for TName, TY, TZ in Tubes:
        Kit.Cylinder('Tube%s' % TName, 'OpalDiffuser',
                     FrameAt((-0.5 * Span + 0.020, TY, TZ), (1.0, 0.0, 0.0)),
                     TubeR, Span - 0.040, Segments=26)
        WeldBag.append('Tube%s' % TName)
        for SIdx, SX in enumerate(Stations, start=1):
            SLen = 0.092 if SIdx in (1, 4) else 0.054
            SName = 'Sleeve%s%d' % (TName, SIdx)
            ChamferedTube(Kit, SName, 'CameraShell',
                          (SX - 0.5 * SLen, TY, TZ), (1.0, 0.0, 0.0),
                          SleeveR, SLen, 0.0018, TubeR + Slip, 26)
            WeldBag.append(SName)

    CeilingZ = YokeApexZ + 0.040 + Drop
    for SIdx, SX in enumerate(Stations, start=1):
        YName = 'Yoke%d' % SIdx
        TriangularDeltaYoke(Kit, YName, SX, HalfBaseY, BaseZ, YokeApexZ, SleeveR, StrapW=0.015)
        WeldBag.extend([YName, '%s.ClevisPin' % YName])
        if SIdx in (1, 2, 4):
            Gripper = BarrelGripperDrop(Kit, 'Hanger%d' % SIdx, (SX, 0.0, YokeApexZ + 0.019),
                                        CeilingZ, Sink=0.005)
            WeldBag.append(Gripper)

    Kit.Weld(*WeldBag)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #07 — DUAL-TUBE DELTA & VERTICAL STIRRUP PAIR
#========================================================================================================================

def BuildDualTubeStrapYokePair():
    Kit = Part(
        'DualTubeStrapYokePair',
        'Dual-Tube Delta & Vertical Stirrup Pair',
        'Paired 3400K opal tube duo: horizontal delta-yoke twin + vertically stacked double-strap stirrup twin',
        'Architectural luminaire duo pairing horizontal delta-yoked tubes and vertically stacked stirrup tubes.')

    SpanP = Kit.Parameter('DualYoke.Length', 1.180, 0.800, 1.800, 'tube length per twin unit')
    DropP = Kit.Parameter('DualYoke.Drop', 0.680, 0.300, 1.600, 'suspension drop to canopy rail')

    Span = SpanP.Current
    Drop = DropP.Current
    TubeR = 0.0150
    SleeveR = 0.0176
    # Right/rear unit (vertically stacked) sits lower; its bottom stirrup screw touches z = 0
    BotTubeZ = SleeveR + 0.0095
    TopTubeZ = BotTubeZ + 0.124
    # Left/front unit (horizontal delta twin) sits staggered higher
    DeltaBaseZ = TopTubeZ + 0.028
    DeltaApexZ = DeltaBaseZ + 0.122
    CanopyBotZ = DeltaApexZ + 0.036 + Drop
    CeilingZ = CanopyBotZ + 0.014

    # Shared architectural ceiling canopy rail uniting both suspended assemblies
    Kit.Block('Canopy.Rail', 'AnodizedBlack', FloorFrame((0.0, 0.0, CanopyBotZ)),
              Span + 0.120, 0.360, 0.014, Round=0.006)
    CanopyWeld = ['Canopy.Rail']

    # Unit A (+Y lane): Horizontal twin tubes in triangular delta yokes
    UnitAY = 0.125
    UnitAXOff = -0.050
    UnitAWeld = []
    for Side, OffY in (('In', -0.064), ('Out', 0.064)):
        TY = UnitAY + OffY
        TName = 'DeltaTube%s' % Side
        Kit.Cylinder(TName, 'OpalDiffuser',
                     FrameAt((UnitAXOff - 0.5 * Span, TY, DeltaBaseZ), (1.0, 0.0, 0.0)),
                     TubeR, Span, Segments=26)
        UnitAWeld.append(TName)
        for EIdx, EX in enumerate((UnitAXOff - 0.5 * Span + 0.058, UnitAXOff + 0.5 * Span - 0.058), start=1):
            SName = 'DeltaSleeve%s%d' % (Side, EIdx)
            ChamferedTube(Kit, SName, 'CameraShell', (EX - 0.050, TY, DeltaBaseZ), (1.0, 0.0, 0.0),
                          SleeveR, 0.100, 0.0018, TubeR + Slip, 26)
            UnitAWeld.append(SName)

    for EIdx, EX in enumerate((UnitAXOff - 0.5 * Span + 0.058, UnitAXOff + 0.5 * Span - 0.058), start=1):
        # Build delta yoke centered at UnitAY via ShiftedLocal
        YName = 'DeltaYoke%d' % EIdx
        RIn = SleeveR + Slip
        ROut = RIn + 0.0034
        Outer = [(UnitAY - 0.064, DeltaBaseZ - ROut), (UnitAY + 0.064, DeltaBaseZ - ROut),
                 (UnitAY + 0.064 + ROut, DeltaBaseZ), (UnitAY + 0.007, DeltaApexZ),
                 (UnitAY + 0.007, DeltaApexZ + 0.020), (UnitAY - 0.007, DeltaApexZ + 0.020),
                 (UnitAY - 0.007, DeltaApexZ), (UnitAY - 0.064 - ROut, DeltaBaseZ)]
        Inner = [(UnitAY - 0.056, DeltaBaseZ + 0.004), (UnitAY, DeltaApexZ - 0.010),
                 (UnitAY + 0.056, DeltaBaseZ + 0.004)]
        Plane = SectionFrame((EX - 0.0075, 0.0, 0.0), (1.0, 0.0, 0.0))
        Kit.Profile(YName, 'CameraShell', Plane, Outline(Outer, Round=0.002), 0.015,
                    Inner=Outline(Inner, Round=0.002))
        UnitAWeld.append(YName)
        Gripper, Spigot = CanopySpigotDrop(Kit, 'DeltaDrop%d' % EIdx,
                                           (EX, UnitAY, DeltaApexZ + 0.018), CanopyBotZ, Sink=0.008)
        UnitAWeld.append(Gripper)
        CanopyWeld.append(Spigot)
    Kit.Weld(*UnitAWeld)

    # Unit B (-Y lane): Vertically stacked twin tubes in parallel double-strap stirrups
    UnitBY = -0.125
    UnitBXOff = 0.050
    UnitBWeld = []
    for Tier, TZ in (('Bot', BotTubeZ), ('Top', TopTubeZ)):
        TName = 'StackTube%s' % Tier
        Kit.Cylinder(TName, 'OpalDiffuser',
                     FrameAt((UnitBXOff - 0.5 * Span, UnitBY, TZ), (1.0, 0.0, 0.0)),
                     TubeR, Span, Segments=26)
        UnitBWeld.append(TName)
        for EIdx, EX in enumerate((UnitBXOff - 0.5 * Span + 0.058, UnitBXOff + 0.5 * Span - 0.058), start=1):
            SName = 'StackSleeve%s%d' % (Tier, EIdx)
            ChamferedTube(Kit, SName, 'CameraShell', (EX - 0.050, UnitBY, TZ), (1.0, 0.0, 0.0),
                          SleeveR, 0.100, 0.0018, TubeR + Slip, 26)
            UnitBWeld.append(SName)

    for EIdx, EX in enumerate((UnitBXOff - 0.5 * Span + 0.058, UnitBXOff + 0.5 * Span - 0.058), start=1):
        StirrupBot = BotTubeZ - SleeveR - 0.0040
        StirrupTop = TopTubeZ + SleeveR + 0.0040
        OutY = SleeveR + 0.0038
        InY = SleeveR + 0.0005
        Outer = [(UnitBY - OutY, StirrupBot), (UnitBY + OutY, StirrupBot),
                 (UnitBY + OutY, StirrupTop), (UnitBY - OutY, StirrupTop)]
        MidHole = [(UnitBY - InY, BotTubeZ + SleeveR + 0.004),
                   (UnitBY + InY, BotTubeZ + SleeveR + 0.004),
                   (UnitBY + InY, TopTubeZ - SleeveR - 0.004),
                   (UnitBY - InY, TopTubeZ - SleeveR - 0.004)]
        Plane = SectionFrame((EX - 0.007, 0.0, 0.0), (1.0, 0.0, 0.0))
        SName = 'StackStirrup%d' % EIdx
        Kit.Profile(SName, 'CameraShell', Plane, Outline(Outer, Round=0.004), 0.014,
                    Inner=Outline(MidHole, Round=0.002))
        Kit.Cylinder('%s.Screw' % SName, 'AnodizedBlack',
                     FloorFrame((EX, UnitBY, 0.0)), 0.0045, StirrupBot + 0.002, Segments=14)
        UnitBWeld.append(SName)
        Gripper, Spigot = CanopySpigotDrop(Kit, 'StackDrop%d' % EIdx,
                                           (EX, UnitBY, StirrupTop - 0.002), CanopyBotZ, Sink=0.006)
        UnitBWeld.append(Gripper)
        CanopyWeld.append(Spigot)
    Kit.Weld(*UnitBWeld)
    Kit.Weld(*CanopyWeld)

    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #08 — COUPLER-SLEEVE OPAL TUBES & BRAIDED CORD
#========================================================================================================================

def BuildCoupledSleeveBraidedTubes():
    Kit = Part(
        'CoupledSleeveBraidedTubes',
        'Coupler-Sleeve Opal Tubes & Braided Cord',
        'Staggered 3200K opal tubes · bored charcoal end sleeves & mid joiner collar · rigid stems · braided cord',
        'Three staggered opal glass tubes with precision turned sleeves, rigid stems and a draped braided cord.')

    ScaleP = Kit.Parameter('CoupledTubes.Span', 1.380, 1.000, 2.200, 'centre coupled tube span')
    DropP = Kit.Parameter('CoupledTubes.Drop', 0.680, 0.300, 1.600, 'drop from canopy to upper tube')

    MidSpan = ScaleP.Current
    Drop = DropP.Current
    TubeR = 0.0175
    SleeveR = 0.0210
    StemR = 0.0028
    StemBore = StemR + Slip

    # Lowest point: front-lower tube end sleeve bottom on z = 0
    LowZ = SleeveR
    MidZ = LowZ + 0.095
    HighZ = MidZ + 0.085
    CanopyBotZ = HighZ + SleeveR + Drop
    CeilingZ = CanopyBotZ + 0.014

    Kit.Block('Canopy.Rail', 'AnodizedBlack', FloorFrame((0.020, 0.0, CanopyBotZ)),
              0.920, 0.360, 0.014, Round=0.006)
    CanopyWeld = ['Canopy.Rail']

    def AddRigidStem(Tag, SpotX, SpotY, TubeAxisZ, TargetBag):
        BotMouth = CableBoss(Kit, '%s.Boss' % Tag, (SpotX, SpotY, TubeAxisZ + SleeveR - 0.004),
                             (0.0, 0.0, 1.0), Radius=0.0065, Height=0.015, Bore=StemBore,
                             Material='AnodizedBlack', Sink=0.008, Segments=18)
        TopMouth = CableBoss(Kit, '%s.Spigot' % Tag, (SpotX, SpotY, CanopyBotZ),
                             (0.0, 0.0, -1.0), Radius=0.0070, Height=0.014, Bore=StemBore,
                             Material='AnodizedBlack', Sink=0.005, Segments=18)
        DropWire(Kit, '%s.Stem' % Tag, TopMouth, BotMouth,
                 Radius=StemR, Material='AnodizedBlack', Bite=0.009)
        TargetBag.append('%s.Boss' % Tag)
        CanopyWeld.append('%s.Spigot' % Tag)

    # 1. Rear-upper tube (-Y = -0.14)
    Kit.Cylinder('Upper.Tube', 'OpalDiffuser',
                 FrameAt((-0.620, -0.140, HighZ), (1.0, 0.0, 0.0)), TubeR, 0.760, Segments=28)
    SpigotCap(Kit, 'Upper.Cap', 'CameraShell', (0.185, -0.140, HighZ), (-1.0, 0.0, 0.0),
              SleeveR, 0.115, TubeR + Slip, 0.068, 0.002, 28)
    UpperWeld = ['Upper.Tube', 'Upper.Cap']
    AddRigidStem('UpperHanger1', -0.440, -0.140, HighZ - (SleeveR - TubeR), UpperWeld)
    AddRigidStem('UpperHanger2', 0.130, -0.140, HighZ, UpperWeld)
    Kit.Weld(*UpperWeld)

    # 2. Centre coupled tube (Y = 0.0)
    HalfM = 0.5 * MidSpan
    Kit.Cylinder('Mid.Tube', 'OpalDiffuser',
                 FrameAt((-HalfM, 0.0, MidZ), (1.0, 0.0, 0.0)), TubeR, MidSpan, Segments=28)
    ChamferedTube(Kit, 'Mid.Coupler', 'CameraShell', (-0.095, 0.0, MidZ), (1.0, 0.0, 0.0),
                  SleeveR, 0.135, 0.0022, TubeR + Slip, 28)
    SpigotCap(Kit, 'Mid.CapL', 'CameraShell', (-HalfM - 0.025, 0.0, MidZ), (1.0, 0.0, 0.0),
              SleeveR, 0.085, TubeR + Slip, 0.055, 0.002, 28)
    SpigotCap(Kit, 'Mid.CapR', 'CameraShell', (HalfM + 0.025, 0.0, MidZ), (-1.0, 0.0, 0.0),
              SleeveR, 0.085, TubeR + Slip, 0.055, 0.002, 28)
    MidWeld = ['Mid.Tube', 'Mid.Coupler', 'Mid.CapL', 'Mid.CapR']
    AddRigidStem('MidHangerL', -HalfM + 0.015, 0.0, MidZ, MidWeld)
    AddRigidStem('MidHangerC', -0.028, 0.0, MidZ, MidWeld)
    AddRigidStem('MidHangerR', HalfM - 0.015, 0.0, MidZ, MidWeld)
    Kit.Weld(*MidWeld)

    # 3. Front-lower tube (+Y = +0.14) + axial gland + sinuous braided fabric cord
    Kit.Cylinder('Lower.Tube', 'OpalDiffuser',
                 FrameAt((-0.660, 0.140, LowZ), (1.0, 0.0, 0.0)), TubeR, 0.920, Segments=28)
    SpigotCap(Kit, 'Lower.Cap', 'CameraShell', (0.315, 0.140, LowZ), (-1.0, 0.0, 0.0),
              SleeveR, 0.120, TubeR + Slip, 0.065, 0.002, 28)
    CordGland = CableBoss(Kit, 'Lower.Gland', (0.312, 0.140, LowZ), (1.0, 0.0, 0.0),
                          Radius=0.0072, Height=0.016, Bore=CordBore, Material='AnodizedBlack',
                          Sink=0.008, Segments=18)
    CanopyCordMouth = CableBoss(Kit, 'Canopy.CordGland', (0.380, 0.140, CanopyBotZ), (0.0, 0.0, -1.0),
                                Radius=0.0080, Height=0.015, Bore=CordBore, Material='AnodizedBlack',
                                Sink=0.005, Segments=18)
    CanopyWeld.append('Canopy.CordGland')
    LoopCord(Kit, 'Lower.BraidedCord', CanopyCordMouth, CordGland,
             HeadAxis=(0.0, 0.0, -1.0), TailAxis=(1.0, 0.0, 0.0),
             Sag=0.22, Radius=CordRadius, Material='CableJacket', Steps=24, Bite=0.010)
    LowerWeld = ['Lower.Tube', 'Lower.Cap', 'Lower.Gland']
    AddRigidStem('LowerHanger1', -0.460, 0.140, LowZ - (SleeveR - TubeR), LowerWeld)
    AddRigidStem('LowerHanger2', 0.255, 0.140, LowZ, LowerWeld)
    Kit.Weld(*LowerWeld)
    Kit.Weld(*CanopyWeld)

    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #09 — COBALT WEBBING-STRAP T-CYLINDER SPOTLIGHTS
#========================================================================================================================

def BuildCobaltStrapTSpotlights():
    Kit = Part(
        'CobaltStrapTSpotlights',
        'Cobalt Webbing-Strap T-Cylinder Spotlights',
        'Vertical & 33°-canted ultramarine T-cylinder snoot barrels · rear counterweights · cobalt webbing & cords',
        'Designer accent duo of ultramarine T-cylinder snoot spots hung on woven cobalt webbing straps.')

    TiltP = Kit.Parameter('CobaltSpot.Tilt', 33.0, 10.0, 50.0, 'cant angle of the angled snoot (degrees)')
    DropP = Kit.Parameter('CobaltSpot.Drop', 0.620, 0.300, 1.500, 'webbing drop to canopy')

    TiltRad = math.radians(TiltP.Current)
    Drop = DropP.Current
    SnootR = 0.0330
    SnootH = 0.2050
    StrapW = 0.0280
    StrapT = 0.0036

    # Compute Z shift so lowest point of the two barrels sits cleanly on z = 0
    # Unit 1 (plumb) pivot at RelZ1 = +0.060; Unit 2 (tilted) pivot at RelZ2 = -0.055
    # Barrel local origin (top back face) is at (bx=-0.078, bz=0.0805) sweeping 0.205 along local down!
    def UnitMinZ(PivotZ, Angle):
        # Rotate barrel corners (-0.078 ± SnootR, 0.0805) and (-0.078 ± SnootR, 0.0805 - SnootH) by Angle in XZ
        C, S = math.cos(Angle), math.sin(Angle)
        MinVal = 1e9
        for LX in (-0.078 - SnootR - 0.003, -0.078 + SnootR + 0.003, 0.046 + 0.027):
            for LZ in (-0.1245, 0.0805):
                WZ = PivotZ + (-LX * S + LZ * C)
                MinVal = min(MinVal, WZ)
        return MinVal

    RawMin = min(UnitMinZ(0.060, 0.0), UnitMinZ(-0.055, TiltRad))
    ZShift = -RawMin - 0.065
    CanopyBotZ = 0.060 + ZShift + Drop
    CeilingZ = CanopyBotZ + 0.014

    Kit.Block('Canopy.Bar', 'AnodizedBlack', FloorFrame((0.0, 0.0, CanopyBotZ)),
              0.460, 0.140, 0.014, Round=0.006)
    CanopyWeld = ['Canopy.Bar']

    Units = (
        ('Plumb', -0.135, 0.020, 0.060 + ZShift, 0.0),
        ('Canted', 0.135, -0.020, -0.055 + ZShift, TiltRad),
    )
    for Tag, OffX, OffY, PivZ, Ang in Units:
        C, S = math.cos(Ang), math.sin(Ang)
        # Local unit frame in XZ around (OffX, OffY, PivZ): local +X = (C, 0, -S), local +Z = (S, 0, C)
        def ToWorld(LX, LY, LZ):
            return (OffX + LX * C + LZ * S, OffY + LY, PivZ - LX * S + LZ * C)

        DownDir = (-S, 0.0, -C)
        RightDir = (C, 0.0, -S)

        # Snoot barrel turned from back cap to open mouth with internal cone & warm COB lamp
        BarrelTop = ToWorld(-0.078, 0.0, 0.0805)
        SpotBarrel(Kit, '%s.Snoot' % Tag, BarrelTop, DownDir,
                   Radius=SnootR, Length=SnootH, Material='CobaltBlue', Glass='OpalDiffuser',
                   Bezel=0.0020, Wall=0.0046, Segments=32)

        # Perpendicular T-neck joining barrel shell to rear counterweight puck
        NeckStart = ToWorld(-0.078 + SnootR - 0.003, 0.0, 0.0)
        Kit.Cylinder('%s.Neck' % Tag, 'CobaltBlue', FrameAt(NeckStart, RightDir),
                     0.0165, 0.032 - (-0.078 + SnootR - 0.003), Segments=24)
        PuckStart = ToWorld(0.030, 0.0, 0.0)
        Kit.Cylinder('%s.Puck' % Tag, 'CobaltBlue', FrameAt(PuckStart, RightDir),
                     0.0270, 0.030, Segments=28)

        # Brass cord gland on rear face of counterweight puck + sinuous white power cord
        GlandOrigin = ToWorld(0.058, 0.0, 0.0)
        GlandMouth = CableBoss(Kit, '%s.BrassGland' % Tag, GlandOrigin, RightDir,
                               Radius=0.0068, Height=0.014, Bore=0.0028 + Slip,
                               Material='TurnedBrass', Sink=0.008, Segments=16)
        TopCordMouth = CableBoss(Kit, '%s.CanopyGland' % Tag, (OffX + 0.088, OffY, CanopyBotZ),
                                 (0.0, 0.0, -1.0), Radius=0.0072, Height=0.014, Bore=0.0028 + Slip,
                                 Material='AnodizedBlack', Sink=0.005, Segments=16)
        CanopyWeld.append('%s.CanopyGland' % Tag)
        LoopCord(Kit, '%s.WhiteCord' % Tag, TopCordMouth, GlandMouth,
                 HeadAxis=(0.0, 0.0, -1.0), TailAxis=RightDir,
                 Sag=0.16, Radius=0.0026, Material='PowderCoatWhite', Steps=22, Bite=0.009)

        # Woven cobalt webbing eye collar around mid-neck + plumb webbing strap up into canopy clamp
        EyeStart = ToWorld(-0.010, 0.0, 0.0)
        ChamferedTube(Kit, '%s.WebbingEye' % Tag, 'CobaltWebbing', EyeStart, RightDir,
                      0.0165 + Slip + 0.0034, StrapW, 0.0008, 0.0165 + Slip, 26)
        EyeCenter = ToWorld(0.004, 0.0, 0.0)
        StrapBotZ = EyeCenter[2] + 0.0340
        Kit.Block('%s.WebbingStrap' % Tag, 'CobaltWebbing',
                  FloorFrame((EyeCenter[0], OffY, StrapBotZ)),
                  StrapW, StrapT, CanopyBotZ - StrapBotZ + 0.004, Round=0.001)
        Kit.Block('Canopy.Clamp%s' % Tag, 'AnodizedBlack',
                  FloorFrame((EyeCenter[0], OffY, CanopyBotZ - 0.008)),
                  StrapW + 0.012, 0.016, 0.010, Round=0.002)
        CanopyWeld.extend(['Canopy.Clamp%s' % Tag, '%s.WebbingStrap' % Tag, '%s.WebbingEye' % Tag])

        Kit.Weld('%s.Snoot.Barrel' % Tag, '%s.Neck' % Tag, '%s.Puck' % Tag, '%s.BrassGland' % Tag)

    Kit.Weld(*CanopyWeld)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #10 — BENT FLAT-BAR STIRRUP & BRAIDED-CORD SPOT
#========================================================================================================================

def BuildFlatBarStirrupSpotlight():
    Kit = Part(
        'FlatBarStirrupSpotlight',
        'Bent Flat-Bar Stirrup & Braided-Cord Spot',
        'Continuous matte-black J-stirrup · top cord grommet · 28°-tilted flanged spot cup · S-curved slack cord',
        'Minimalist accent pendant with a bent steel J-stirrup, flanged COB cup and S-curved braided cord.')

    TiltP = Kit.Parameter('StirrupSpot.Tilt', 28.0, 12.0, 45.0, 'spotlight cup tilt angle (degrees)')
    DropP = Kit.Parameter('StirrupSpot.Drop', 0.680, 0.280, 1.600, 'upper braided cord drop')

    Tilt = math.radians(TiltP.Current)
    Drop = DropP.Current
    BarW = 0.020
    BarT = 0.0040
    ZShift = 0.1166

    # Bent flat-bar J-stirrup in XZ plane (extruded along Y across [-0.5*BarW, +0.5*BarW])
    Bend = [(-0.020, 0.165 + ZShift), (0.056, 0.165 + ZShift), (0.064, 0.157 + ZShift),
            (0.064, -0.106 + ZShift), (0.056, -0.114 + ZShift), (-0.014, -0.114 + ZShift)]
    JPlane = FrameAt((0.0, 0.5 * BarW, 0.0), (0.0, -1.0, 0.0), (1.0, 0.0, 0.0))
    Kit.Profile('Stirrup', 'AnodizedBlack', JPlane, FoldedSheet(Bend, BarT, Round=0.0010), BarW)

    # Flanged spotlight cup tilted in XZ and resting cleanly on the bottom cradle
    DownAxis = (-math.sin(Tilt), 0.0, -math.cos(Tilt))
    UpAxis = (math.sin(Tilt), 0.0, math.cos(Tilt))
    CupR = 0.0380
    CupLen = 0.0880
    # Place cup back-face origin so the lower flank kisses the top of the bottom cradle (z = BarT)
    CupBackOrigin = (-0.018 + 0.044 * math.sin(Tilt), 0.0, 0.068 + ZShift - 0.044 * (1.0 - math.cos(Tilt)))
    SpotBarrel(Kit, 'Cup', CupBackOrigin, DownAxis,
               Radius=CupR, Length=CupLen, Material='AnodizedBlack', Glass='OpalDiffuser',
               Bezel=0.0020, Wall=0.0046, Segments=32)
    # Signature wider rear flange collar on the cup
    ChamferedTube(Kit, 'Cup.RearFlange', 'AnodizedBlack',
                  Along(CupBackOrigin, DownAxis, 0.003), DownAxis,
                  CupR + 0.0065, 0.014, 0.0018, CupR - 0.001, 32)
    CupCordGland = CableBoss(Kit, 'Cup.CordGland', CupBackOrigin, UpAxis,
                             Radius=0.0072, Height=0.015, Bore=CordBore, Material='CameraShell',
                             Sink=0.006, Segments=18)

    # Top tab double-ended grommet: upper cord rises to ceiling rose, slack S-cord loops down into Cup.CordGland
    TabZ = 0.165 + ZShift
    UpperMouth = CableBoss(Kit, 'Tab.UpperGrommet', (0.002, 0.0, TabZ), (0.0, 0.0, 1.0),
                           Radius=0.0076, Height=0.015, Bore=CordBore, Material='CameraShell',
                           Sink=0.002, Segments=18)
    LowerMouth = CableBoss(Kit, 'Tab.LowerGrommet', (0.002, 0.0, TabZ), (0.0, 0.0, -1.0),
                           Radius=0.0076, Height=0.014, Bore=CordBore, Material='CameraShell',
                           Sink=0.002, Segments=18)

    CeilingZ = TabZ + 0.022 + Drop
    RoseMouth = CeilingRose(Kit, 'Ceiling.Rose', (0.002, 0.0, CeilingZ),
                            Radius=0.030, Material='AnodizedBlack', Bore=CordBore)
    DropWire(Kit, 'Ceiling.Cord', RoseMouth, UpperMouth,
             Radius=CordRadius, Material='CableJacket', Bite=0.010)
    LoopCord(Kit, 'Slack.Cord', LowerMouth, CupCordGland,
             HeadAxis=(0.0, 0.0, -1.0), TailAxis=UpAxis,
             Sag=0.055, Radius=CordRadius, Material='CableJacket', Steps=22, Bite=0.009)

    Kit.Weld('Stirrup', 'Cup.Barrel', 'Cup.RearFlange', 'Cup.CordGland',
             'Tab.UpperGrommet', 'Tab.LowerGrommet')
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #11 — INTERSECTING-TRIANGLE RECESSED LED MATRIX
#========================================================================================================================

def BuildGeometricTriangleCeilingMatrix():
    Kit = Part(
        'GeometricTriangleCeilingMatrix',
        'Intersecting-Triangle Recessed LED Matrix',
        '2.24 × 1.48 m matte-black ceiling cassette · mitered intersecting triangles, chevrons & X-diagonals',
        'Flush architectural ceiling matrix inlaid with interlocking 4000K linear LED triangles and chevrons.')

    ScaleP = Kit.Parameter('TriMatrix.Scale', 1.000, 0.700, 1.400, 'constellation plan scale factor')
    DropP = Kit.Parameter('TriMatrix.PlenumDrop', 0.120, 0.060, 0.450, 'plenum suspension standoff height')

    S = ScaleP.Current
    PlenumH = DropP.Current
    DeckW, DeckD = 2.240 * S, 1.480 * S
    LensBotZ = 0.0
    DeckBotZ = 0.016
    DeckTopZ = DeckBotZ + 0.036
    CeilingZ = DeckTopZ + PlenumH

    # Matte-black recessed ceiling plenum deck + 4 ceiling mount standoffs
    Kit.Block('Plenum.Deck', 'PowderCoatBlack', FloorFrame((0.0, 0.0, DeckBotZ)),
              DeckW, DeckD, 0.036, Round=0.008)
    WeldBag = ['Plenum.Deck']
    for SX in (-0.38 * DeckW, 0.38 * DeckW):
        for SY in (-0.36 * DeckD, 0.36 * DeckD):
            Tag = 'Mount_%d_%d' % (int(SX * 100), int(SY * 100))
            Kit.Cylinder(Tag, 'AnodizedBlack', FloorFrame((SX, SY, DeckBotZ)),
                         0.016, CeilingZ - DeckBotZ, Segments=18)
            WeldBag.append(Tag)

    # Exact planar segment splitting so interlocking channels & lenses NEVER interpenetrate at crossings!
    RawSegs = [
        (-1.02, -0.64, 1.02, -0.64),
        (-1.02, 0.64, 1.02, 0.64),
        (-1.02, -0.64, 0.18, 0.64),
        (-1.02, 0.64, 0.18, -0.64),
        (-0.18, -0.64, 1.02, 0.64),
        (-0.18, 0.64, 1.02, -0.64),
        (-1.02, -0.64, -1.02, 0.64),
        (1.02, -0.64, 1.02, 0.64),
        (-0.42, -0.64, -0.42, 0.64),
        (0.42, -0.64, 0.42, 0.64),
        (-1.02, 0.0, 0.42, -0.64),
        (-1.02, 0.0, 0.42, 0.64),
        (1.02, 0.0, -0.42, -0.64),
        (1.02, 0.0, -0.42, 0.64),
    ]
    Segs = [(X1 * S, Y1 * S, X2 * S, Y2 * S) for X1, Y1, X2, Y2 in RawSegs]
    Splits = [[0.0, 1.0] for _ in Segs]
    Nodes = {}

    def RegisterNode(PX, PY):
        Key = (round(PX * 500), round(PY * 500))
        if Key not in Nodes:
            Nodes[Key] = (PX, PY)

    for I, (Ax1, Ay1, Ax2, Ay2) in enumerate(Segs):
        RegisterNode(Ax1, Ay1)
        RegisterNode(Ax2, Ay2)
        Dax, Day = Ax2 - Ax1, Ay2 - Ay1
        for J in range(I + 1, len(Segs)):
            Bx1, By1, Bx2, By2 = Segs[J]
            Dbx, Dby = Bx2 - Bx1, By2 - By1
            Denom = Dax * Dby - Day * Dbx
            if abs(Denom) < 1e-8:
                continue
            Dx, Dy = Bx1 - Ax1, By1 - Ay1
            Ta = (Dx * Dby - Dy * Dbx) / Denom
            Tb = (Dx * Day - Dy * Dax) / Denom
            if -1e-5 <= Ta <= 1.0 + 1e-5 and -1e-5 <= Tb <= 1.0 + 1e-5:
                Ta = max(0.0, min(1.0, Ta))
                Tb = max(0.0, min(1.0, Tb))
                Splits[I].append(Ta)
                Splits[J].append(Tb)
                RegisterNode(Ax1 + Ta * Dax, Ay1 + Ta * Day)

    HubR = 0.021
    for NIdx, (NX, NY) in enumerate(Nodes.values(), start=1):
        HName = 'Hub%d' % NIdx
        Kit.Cylinder(HName, 'CameraShell', FloorFrame((NX, NY, 0.006)), HubR, DeckBotZ - 0.003, Segments=18)
        Kit.Cylinder('%s.Lens' % HName, 'CoolDaylightDiffuser',
                     FloorFrame((NX, NY, LensBotZ)), HubR * 0.72, 0.006, Segments=18)
        WeldBag.append(HName)

    RunIdx = 0
    Trim = HubR - 0.002
    for SIdx, (X1, Y1, X2, Y2) in enumerate(Segs):
        Ts = sorted(Splits[SIdx])
        UniqueTs = [Ts[0]]
        for Val in Ts[1:]:
            if Val - UniqueTs[-1] > 1e-3:
                UniqueTs.append(Val)
        for K in range(len(UniqueTs) - 1):
            T0, T1 = UniqueTs[K], UniqueTs[K + 1]
            P0 = (X1 + T0 * (X2 - X1), Y1 + T0 * (Y2 - Y1))
            P1 = (X1 + T1 * (X2 - X1), Y1 + T1 * (Y2 - Y1))
            FullLen = math.hypot(P1[0] - P0[0], P1[1] - P0[1])
            ClearLen = FullLen - 2.0 * Trim
            if ClearLen < 0.012:
                continue
            RunIdx += 1
            UX, UY = (P1[0] - P0[0]) / FullLen, (P1[1] - P0[1]) / FullLen
            Start = (P0[0] + UX * Trim, P0[1] + UY * Trim)
            RName = 'Chan%d' % RunIdx
            Beam(Kit, RName, 'CameraShell', (Start[0], Start[1], 0.0125),
                 (UX, UY, 0.0), ClearLen, 0.032, 0.013, Round=0.002)
            Beam(Kit, '%s.Lens' % RName, 'CoolDaylightDiffuser', (Start[0], Start[1], 0.003),
                 (UX, UY, 0.0), ClearLen - 0.002, 0.020, 0.006, Round=0.0015)
            WeldBag.append(RName)

    Kit.Weld(*WeldBag)
    # The diffuser network is a single continuous translucent inlay, separate from the cassette.
    Kit.Weld(*[Record.Caption for Record in Kit.Solids if Record.Caption.endswith('.Lens')])
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #12 — SUSPENDED HEXAGONAL HONEYCOMB Y-HUB GRID
#========================================================================================================================

def BuildHexagonalHoneycombLedGrid():
    Kit = Part(
        'HexagonalHoneycombLedGrid',
        'Suspended Hexagonal Honeycomb Y-Hub Grid',
        '5-cell 120° hexagonal honeycomb + 4 spur branches · 4000K frosted bars · 6-sided Y-hubs & cables',
        'Modular 120° hexagonal open-ceiling LED honeycomb array linked by hexagonal hubs on aircraft wires.')

    SideP = Kit.Parameter('Honeycomb.CellRadius', 0.340, 0.220, 0.520, 'hexagon edge length')
    DropP = Kit.Parameter('Honeycomb.Drop', 0.680, 0.280, 1.800, 'wire suspension drop')

    R = SideP.Current
    Drop = DropP.Current
    Centers = [
        (0.0, 0.0),
        (1.5 * R, 0.5 * math.sqrt(3.0) * R),
        (1.5 * R, -0.5 * math.sqrt(3.0) * R),
        (-1.5 * R, 0.5 * math.sqrt(3.0) * R),
        (-1.5 * R, -0.5 * math.sqrt(3.0) * R),
    ]
    VertexMap = {}
    EdgeMap = {}

    def KeyOf(X, Y):
        return (round(X * 200), round(Y * 200))

    for CX, CY in Centers:
        Pts = []
        for K in range(6):
            Ang = K * math.pi / 3.0
            VX, VY = CX + math.cos(Ang) * R, CY + math.sin(Ang) * R
            Pts.append((VX, VY))
            VertexMap[KeyOf(VX, VY)] = (VX, VY)
        for K in range(6):
            P1, P2 = Pts[K], Pts[(K + 1) % 6]
            K1, K2 = KeyOf(*P1), KeyOf(*P2)
            EKey = (K1, K2) if K1 < K2 else (K2, K1)
            EdgeMap[EKey] = (P1[0], P1[1], P2[0], P2[1])

    # Four open 120° spur branches with terminal caps
    for SX, SY, Ang in (
        (2.5 * R, 0.5 * math.sqrt(3.0) * R, 0.0),
        (2.5 * R, -0.5 * math.sqrt(3.0) * R, 0.0),
        (-2.5 * R, 0.5 * math.sqrt(3.0) * R, math.pi),
        (-2.5 * R, -0.5 * math.sqrt(3.0) * R, math.pi),
    ):
        EX, EY = SX + math.cos(Ang) * R * 0.72, SY + math.sin(Ang) * R * 0.72
        VertexMap[KeyOf(EX, EY)] = (EX, EY)
        EdgeMap[('spur', KeyOf(SX, SY))] = (SX, SY, EX, EY)

    HubR = 0.020
    SpineTopZ = 0.036
    CeilingZ = SpineTopZ + 0.022 + Drop
    WeldBag = []

    for VIdx, (VX, VY) in enumerate(VertexMap.values()):
        HName = 'Hub%d' % (VIdx + 1)
        Kit.Cylinder(HName, 'CoolDaylightDiffuser', FloorFrame((VX, VY, 0.0)), HubR, 0.024, Segments=6)
        Kit.Cylinder('%s.Cap' % HName, 'AnodizedBlack', FloorFrame((VX, VY, 0.024)), HubR + 0.001, 0.012, Segments=6)
        WeldBag.append(HName)
        if VIdx % 4 == 0:
            Gripper = BarrelGripperDrop(Kit, 'Hanger%d' % (VIdx + 1), (VX, VY, SpineTopZ),
                                        CeilingZ, Sink=0.0)
            WeldBag.append(Gripper)

    Trim = HubR - 0.0025
    for EIdx, (X1, Y1, X2, Y2) in enumerate(EdgeMap.values(), start=1):
        FullLen = math.hypot(X2 - X1, Y2 - Y1)
        ClearLen = FullLen - 2.0 * Trim
        if ClearLen < 0.015:
            continue
        UX, UY = (X2 - X1) / FullLen, (Y2 - Y1) / FullLen
        SX, SY = X1 + UX * Trim, Y1 + UY * Trim
        BName = 'Bar%d' % EIdx
        Beam(Kit, BName, 'CoolDaylightDiffuser', (SX, SY, 0.012),
             (UX, UY, 0.0), ClearLen, 0.024, 0.024, Round=0.002)
        Beam(Kit, '%s.Spine' % BName, 'AnodizedBlack', (SX, SY, 0.0305),
             (UX, UY, 0.0), ClearLen, 0.025, 0.012, Round=0.002)
        WeldBag.append(BName)

    # Each continuous layer is fused separately, retaining the diffuser and metal finishes.
    Kit.Weld(*(Name for Name in WeldBag if Name.startswith(('Hub', 'Bar'))))
    Kit.Weld(*[Record.Caption for Record in Kit.Solids if Record.Caption.endswith(('.Cap', '.Spine'))])
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #13 — DEGREE-INDEXED TRACK COB WAFFLE SPOTLIGHT
#========================================================================================================================

def BuildTrackMountedCobSpotlight():
    Kit = Part(
        'TrackMountedCobSpotlight',
        'Degree-Indexed Track COB Waffle Spotlight',
        'Extruded H-track rail + copper busbars · driver box · indexed swivel collar · faceted COB spotlight',
        'Museum & retail H-track luminaire with copper busbars, swivel yoke, faceted reflector and yellow COB die.')

    TrackP = Kit.Parameter('TrackSpot.TrackLength', 0.560, 0.360, 1.200, 'H-track rail section length')
    AimP = Kit.Parameter('TrackSpot.Tilt', 32.0, 10.0, 60.0, 'spotlight barrel aim angle (degrees)')

    TrackLen = TrackP.Current
    Aim = math.radians(AimP.Current)
    CanR = 0.0540
    CanLen = 0.1680

    # Aim direction down-forward-right so viewer sees into the faceted reflector & yellow COB die
    Yaw = 0.46
    AimDir = Normalize((math.sin(Aim) * math.cos(Yaw), math.sin(Aim) * math.sin(Yaw), -math.cos(Aim)))
    # Compute lowest point of tilted barrel relative to hinge pivot (0, 0, PivZ)
    # Barrel back face is 0.084 behind hinge pivot along -AimDir, mouth is 0.084 ahead along +AimDir
    HorizSin = math.sqrt(max(0.0, 1.0 - AimDir[2] * AimDir[2]))
    DropBelowPivot = 0.5 * CanLen * abs(AimDir[2]) + (CanR + 0.0025) * HorizSin
    PivZ = DropBelowPivot - 0.0019
    TrackBotZ = PivZ + 0.218
    CeilingZ = TrackBotZ + 0.041

    # 1. Extruded H-track rail with open lower slot + internal copper busbars + end caps
    HProfile = [
        (-0.019, TrackBotZ + 0.041), (0.019, TrackBotZ + 0.041),
        (0.019, TrackBotZ), (0.009, TrackBotZ), (0.009, TrackBotZ + 0.010),
        (0.014, TrackBotZ + 0.010), (0.014, TrackBotZ + 0.034),
        (-0.014, TrackBotZ + 0.034), (-0.014, TrackBotZ + 0.010),
        (-0.009, TrackBotZ + 0.010), (-0.009, TrackBotZ), (-0.019, TrackBotZ),
    ]
    TrackPlane = SectionFrame((-0.5 * TrackLen, 0.0, 0.0), (1.0, 0.0, 0.0))
    Kit.Profile('Track.Rail', 'AnodizedBlack', TrackPlane, Outline(HProfile, Round=0.0008), TrackLen)
    for Side, SY in (('R', -0.0128), ('L', 0.0128)):
        Kit.Block('Track.Rail.Bus%s' % Side, 'CopperElectrode',
                  FloorFrame((0.0, SY, TrackBotZ + 0.020)),
                  TrackLen - 0.016, 0.0022, 0.0045, Round=0.0005)
    for Side, Sign in (('Aft', -1.0), ('Fore', 1.0)):
        Kit.Block('Track.EndCap%s' % Side, 'CameraShell',
                  FloorFrame((Sign * (0.5 * TrackLen + 0.002), 0.0, TrackBotZ)),
                  0.006, 0.039, 0.041, Round=0.0015)

    # 2. Driver box + technical nameplate + cam lock lever + graduated rotary swivel collar
    DriverBotZ = TrackBotZ - 0.042
    Kit.Block('Driver.Box', 'AnodizedBlack', FloorFrame((0.015, 0.0, DriverBotZ)),
              0.168, 0.038, 0.044, Round=0.003)
    Kit.Block('Driver.Box.SpecPlate', 'SatinAluminium',
              FloorFrame((0.015, 0.0195, DriverBotZ + 0.007)),
              0.136, 0.0020, 0.030, Round=0.001)
    Kit.Block('Driver.CamLock', 'CameraShell', FloorFrame((-0.077, 0.0, TrackBotZ - 0.014)),
              0.022, 0.044, 0.012, Round=0.002)

    SwivelBotZ = DriverBotZ - 0.028
    Kit.Cylinder('Swivel.Collar', 'CameraShell', FloorFrame((-0.010, 0.0, SwivelBotZ)),
                 0.0175, 0.030, Segments=32)
    Knurl(Kit, 'Swivel.DegreeRing', (-0.010, 0.0, SwivelBotZ + 0.006), (0.0, 0.0, 1.0),
          0.0186, 0.010, Count=24, Depth=0.0006, Material='SatinAluminium', Bore=0.0176)

    # 3. Offset L-yoke arm + side hinge disc
    YokeY = -0.064
    Kit.Block('Yoke.Bridge', 'AnodizedBlack', FloorFrame((-0.010, -0.032, SwivelBotZ - 0.012)),
              0.028, 0.082, 0.014, Round=0.003)
    Kit.Block('Yoke.Arm', 'AnodizedBlack', FloorFrame((-0.010, YokeY, PivZ - 0.010)),
              0.028, 0.012, (SwivelBotZ - 0.008) - (PivZ - 0.010), Round=0.003)
    Kit.Cylinder('Yoke.HingeDisc', 'CameraShell',
                 FrameAt((-0.010, YokeY - 0.008, PivZ), (0.0, 1.0, 0.0)),
                 0.016, 0.022, Segments=24)

    # 4. Tilted cylindrical spotlight can + faceted specular waffle reflector + ceramic substrate + yellow COB die
    PivotCenter = (-0.010, 0.0, PivZ)
    Kit.Cylinder('Yoke.PivotStub', 'AnodizedBlack',
                 FrameAt((-0.010, YokeY + 0.004, PivZ), (0.0, 1.0, 0.0)),
                 0.010, 0.014, Segments=18)
    CanBack = Along(PivotCenter, AimDir, -0.5 * CanLen)
    Carrier = FrameAt(CanBack, AimDir)
    Bore = CanR - 0.0050
    Kit.Revolve('Spot.Can', 'AnodizedBlack', Carrier, RoundedLathe([
        (0.0, 0.0), (CanR - 0.003, 0.0), (CanR, 0.004), (CanR, CanLen),
        (Bore, CanLen), (Bore, 0.032), (0.0, 0.032),
    ], 0.0014, Skip=(0, 6)), 36)
    # Multi-faceted parabolic mirror reflector (18 radial facets)
    Kit.Revolve('Spot.Can.Reflector', 'PolishedChrome',
                FrameAt(Along(CanBack, AimDir, 0.038), AimDir),
                Lathe([(0.016, 0.0), (0.019, 0.0), (Bore - 0.0005, CanLen - 0.056),
                       (Bore - 0.0030, CanLen - 0.056)]), 18)
    Kit.Cylinder('Spot.Can.Substrate', 'LampCeramic',
                 FrameAt(Along(CanBack, AimDir, 0.032), AimDir), 0.016, 0.004, Segments=20)
    Kit.Cylinder('Spot.Can.CobDie', 'CobPhosphor',
                 FrameAt(Along(CanBack, AimDir, 0.0365), AimDir), 0.0125, 0.0025, Segments=24)

    Kit.Weld('Track.Rail', 'Track.EndCapAft', 'Track.EndCapFore',
             'Driver.Box', 'Driver.CamLock', 'Swivel.Collar',
             'Yoke.Bridge', 'Yoke.Arm', 'Yoke.HingeDisc', 'Yoke.PivotStub', 'Spot.Can')
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #14 — EXPOSED GALVANIZED U-STIRRUP DOWNLIGHT
#========================================================================================================================

def BuildGalvanizedStirrupDownlight():
    Kit = Part(
        'GalvanizedStirrupDownlight',
        'Exposed Galvanized U-Stirrup Downlight',
        'M10 threaded drop-rod + hex nuts & zip-tie · galvanized U-stirrup & spring clips · conical baffle',
        'Raw plenum industrial recessed downlight with galvanized U-stirrup, ballast box and threaded drop-rod.')

    RodP = Kit.Parameter('Downlight.RodDrop', 0.420, 0.240, 1.200, 'M10 threaded ceiling drop-rod length')
    FlangeP = Kit.Parameter('Downlight.BezelRadius', 0.132, 0.105, 0.175, 'stepped ceiling bezel outer radius')

    RodLen = RodP.Current
    FlangeR = FlangeP.Current
    CanR = 0.0940
    ThroatR = 0.0540

    # Stepped circular ceiling bezel resting on z = 0 + conical anti-glare baffle + recessed frosted dome
    Kit.Revolve('Can.Housing', 'AnodizedBlack', FloorFrame((0.0, 0.0, 0.0)), RoundedLathe([
        (ThroatR, 0.072), (0.104, 0.008), (0.104, 0.0), (FlangeR, 0.0),
        (FlangeR, 0.012), (CanR, 0.012), (CanR, 0.092), (0.0, 0.092), (0.0, 0.072),
    ], 0.0014, Skip=(2, 7, 8)), 42)
    Kit.Revolve('Can.Housing.Emitter', 'OpalDiffuser', FloorFrame((0.0, 0.0, 0.050)), RoundedLathe([
        (0.0, 0.0), (0.036, 0.004), (ThroatR - 0.002, 0.022), (0.0, 0.022),
    ], 0.004, Skip=(0, 3)), 30)

    # Bent spangled galvanized steel U-stirrup frame straddling Can.Housing
    UHalfX = CanR + 0.0045
    UTopZ = 0.246
    UBotZ = 0.032
    SheetT = 0.0040
    StrapD = 0.044
    Bend = [(-UHalfX - 0.5 * SheetT, UBotZ), (-UHalfX - 0.5 * SheetT, UTopZ),
            (UHalfX + 0.5 * SheetT, UTopZ), (UHalfX + 0.5 * SheetT, UBotZ)]
    UPlane = FrameAt((0.0, 0.5 * StrapD, 0.0), (0.0, -1.0, 0.0), (1.0, 0.0, 0.0))
    Kit.Profile('Stirrup', 'GalvanisedSteel', UPlane, FoldedSheet(Bend, SheetT, Round=0.0012), StrapD)

    WeldBag = ['Can.Housing', 'Stirrup']
    for Sign, Tag in ((-1.0, 'L'), (1.0, 'R')):
        Kit.Block('Can.Bracket%s' % Tag, 'GalvanisedSteel',
                  FloorFrame((Sign * 0.094, 0.0, 0.064)), 0.018, 0.025, 0.012, Round=0.001)
        WeldBag.append('Can.Bracket%s' % Tag)
    # Outboard spring-clip mounting ears + chrome torsion coils
    for Sign, Tag in ((-1.0, 'L'), (1.0, 'R')):
        EarX = Sign * (UHalfX + SheetT + 0.012)
        Kit.Block('Clip%s.Ear' % Tag, 'GalvanisedSteel', FloorFrame((EarX, 0.0, 0.048)),
                  0.026, 0.026, 0.032, Round=0.003)
        Kit.Cylinder('Clip%s.Spring' % Tag, 'PolishedChrome',
                     FrameAt((EarX + Sign * 0.006, -0.015, 0.056), (0.0, 1.0, 0.0)),
                     0.0070, 0.030, Segments=16)
        WeldBag.extend(['Clip%s.Ear' % Tag, 'Clip%s.Spring' % Tag])

    # Top galvanized LED driver box + spec nameplate (offset to +X clear of centre M10 rod)
    DriverX = 0.052
    Kit.Block('Driver.Box', 'GalvanisedSteel', FloorFrame((DriverX, 0.010, UTopZ + 0.002)),
              0.082, 0.056, 0.038, Round=0.003)
    Kit.Block('Driver.Box.Nameplate', 'SatinAluminium',
              FloorFrame((DriverX, 0.0385, UTopZ + 0.008)),
              0.068, 0.0018, 0.026, Round=0.001)
    WeldBag.append('Driver.Box')

    # M10 threaded ceiling drop-rod + 6-sided hex nuts & washers + ceiling anchor plate
    RodR = 0.0065
    CeilingZ = UTopZ + RodLen + 0.014
    Kit.Cylinder('DropRod', 'BrushedSteel', FloorFrame((-0.016, 0.0, UTopZ - 0.018)),
                 RodR, RodLen + 0.024, Segments=20)
    Kit.Cylinder('Ceiling.Anchor', 'GalvanisedSteel', FloorFrame((-0.016, 0.0, CeilingZ - 0.014)),
                 0.034, 0.014, Segments=24)
    WeldBag.extend(['DropRod', 'Ceiling.Anchor'])

    for NIdx, NZ in enumerate((UTopZ - 0.016, UTopZ + 0.003, UTopZ + 0.62 * RodLen), start=1):
        ChamferedTube(Kit, 'Washer%d' % NIdx, 'GalvanisedSteel', (-0.016, 0.0, NZ), (0.0, 0.0, 1.0),
                      0.0155, 0.0030, 0.0005, RodR + Slip, 22)
        ChamferedTube(Kit, 'HexNut%d' % NIdx, 'PolishedChrome', (-0.016, 0.0, NZ + 0.0032), (0.0, 0.0, 1.0),
                      0.0118, 0.0085, 0.0008, RodR + Slip, 6)
        WeldBag.extend(['Washer%d' % NIdx, 'HexNut%d' % NIdx])

    # Grey insulated power lead from ceiling anchor gland to driver box gland + nylon zip-tie collar on rod
    ZipZ = UTopZ + 0.140
    ChamferedTube(Kit, 'ZipTie.Band', 'AnodizedBlack', (-0.016, 0.0, ZipZ), (0.0, 0.0, 1.0),
                  RodR + 0.0034, 0.0055, 0.0006, RodR + Slip, 20)
    Kit.Block('ZipTie.Band.Pawl', 'AnodizedBlack', FloorFrame((-0.005, 0.0, ZipZ - 0.0005)),
              0.006, 0.006, 0.0065, Round=0.001)
    TopLeadGland = CableBoss(Kit, 'Ceiling.LeadGland', (0.006, 0.010, CeilingZ - 0.014), (0.0, 0.0, -1.0),
                             Radius=0.0070, Height=0.014, Bore=CordBore, Material='AnodizedBlack',
                             Sink=0.005, Segments=16)
    BotLeadGland = CableBoss(Kit, 'Driver.LeadGland', (DriverX, 0.010, UTopZ + 0.040), (0.0, 0.0, 1.0),
                             Radius=0.0070, Height=0.014, Bore=CordBore, Material='AnodizedBlack',
                             Sink=0.006, Segments=16)
    LoopCord(Kit, 'PowerLead', TopLeadGland, BotLeadGland,
             HeadAxis=(0.0, 0.0, -1.0), TailAxis=(0.0, 0.0, 1.0),
             Sag=0.08, Radius=CordRadius, Material='PowderCoatGrey', Steps=20, Bite=0.009)
    WeldBag.extend(['ZipTie.Band', 'Ceiling.LeadGland', 'Driver.LeadGland'])

    Kit.Weld(*WeldBag)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #15 — SPUN-METAL RLM INDUSTRIAL BARN DOME
#========================================================================================================================

def BuildSpunRlmBarnDomePendant():
    Kit = Part(
        'SpunRlmBarnDomePendant',
        'Spun-Metal RLM Industrial Barn Dome',
        'Two-screw circular canopy · rigid black conduit stem · triple-stepped bell neck · Ø396 mm spun RLM dome',
        'Classic lathe-spun RLM barn dome reflector with warm cream enamel interior and frosted globe lamp.')

    RadiusP = Kit.Parameter('BarnDome.Radius', 0.198, 0.140, 0.280, 'spun dome outer bead radius')
    StemP = Kit.Parameter('BarnDome.StemLength', 0.480, 0.220, 1.400, 'rigid conduit stem length')

    R = RadiusP.Current
    StemLen = StemP.Current
    ScaleR = R / 0.198
    NeckTopZ = 0.232

    # Spun matte-black dome + triple-stepped bell neck + rolled rim bead sitting on z = 0
    OuterWall = [
        (0.0110, NeckTopZ),
        (0.0220, NeckTopZ), (0.0220, 0.214),
        (0.0290, 0.208), (0.0290, 0.192),
        (0.0370, 0.184), (0.0370, 0.166),
        (0.0500 * ScaleR, 0.154),
        (0.0820 * ScaleR, 0.136),
        (0.1300 * ScaleR, 0.106),
        (0.1680 * ScaleR, 0.064),
        (0.1900 * ScaleR, 0.024),
        (0.1980 * ScaleR, 0.005),
        (0.1940 * ScaleR, 0.000),
        (0.1885 * ScaleR, 0.004),
        (0.1830 * ScaleR, 0.024),
        (0.1610 * ScaleR, 0.062),
        (0.1230 * ScaleR, 0.102),
        (0.0760 * ScaleR, 0.131),
        (0.0340, 0.152),
        (0.0110, 0.152),
    ]
    Kit.Revolve('Dome.Shell', 'PowderCoatBlack', FloorFrame((0.0, 0.0, 0.0)),
                RoundedLathe(OuterWall, 0.0016, Skip=(0, 13, 19, 20)), 44)

    # Warm cream-enamel interior liner + warm frosted G25 globe bulb in the bell throat
    InnerLiner = [
        (0.0340, 0.150), (0.0755 * ScaleR, 0.129), (0.1225 * ScaleR, 0.100),
        (0.1605 * ScaleR, 0.060), (0.1825 * ScaleR, 0.022),
        (0.1800 * ScaleR, 0.022), (0.1580 * ScaleR, 0.058),
        (0.1200 * ScaleR, 0.098), (0.0730 * ScaleR, 0.127), (0.0340, 0.147),
    ]
    Kit.Revolve('Dome.Shell.CreamInterior', 'CreamEnamel', FloorFrame((0.0, 0.0, 0.0)),
                Lathe(InnerLiner), 44)
    Kit.Revolve('Dome.Globe', 'OpalDiffuser', FloorFrame((0.0, 0.0, 0.082)), RoundedLathe([
        (0.0, 0.0), (0.034, 0.010), (0.038, 0.038), (0.022, 0.066), (0.016, 0.074), (0.0, 0.074),
    ], 0.006, Skip=(0, 5)), 30)

    # Rigid conduit stem + stepped circular ceiling canopy with 2 chrome mounting screws
    StemR = 0.0088
    CeilingZ = NeckTopZ + StemLen + 0.024
    CanopyMouth = CeilingRose(Kit, 'Canopy.Rose', (0.0, 0.0, CeilingZ),
                              Radius=0.065, Material='PowderCoatBlack', Bore=StemR + Slip, Spigot=0.012)
    for Side, SX in (('L', -0.044), ('R', 0.044)):
        Kit.Cylinder('Canopy.Rose.Screw%s' % Side, 'PolishedChrome',
                     FloorFrame((SX, 0.012, CeilingZ - 0.014)), 0.0052, 0.0045, Segments=16)
    DropWire(Kit, 'Stem.Conduit', CanopyMouth, (0.0, 0.0, NeckTopZ + 0.004),
             Radius=StemR, Material='PowderCoatBlack', Bite=0.012)

    ChamferedTube(Kit, 'Dome.StemCollar', 'PowderCoatBlack', (0.0, 0.0, NeckTopZ - 0.006),
                  (0.0, 0.0, 1.0), 0.014, 0.014, 0.001, StemR - 0.001, 24)
    Kit.Weld('Dome.Shell', 'Dome.Globe', 'Dome.StemCollar', 'Stem.Conduit')
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #16 — WALNUT RECTANGULAR HALO & V-SPREADER PENDANT
#========================================================================================================================

def BuildWalnutHaloSpreaderPendant():
    Kit = Part(
        'WalnutHaloSpreaderPendant',
        'Walnut Rectangular Halo & V-Spreader Pendant',
        'Mitered 1.46 × 0.58 m walnut frame · continuous 3000K inner LED halo · walnut spreader & brass V-stays',
        'Warm timber architectural chandelier with walnut spreader beam, brass ferrules and inner opal LED halo.')

    WidthP = Kit.Parameter('WalnutHalo.Length', 1.460, 0.960, 2.200, 'walnut rectangular frame length')
    DropP = Kit.Parameter('WalnutHalo.Drop', 0.780, 0.420, 1.800, 'overall drop from ceiling canopy box')

    FrameW = WidthP.Current
    FrameD = 0.580
    RailT = 0.026
    RailH = 0.038
    DiffT = 0.012

    # One seamless mitered walnut outer rectangular ring + nested continuous opal inner LED halo
    InW, InD = FrameW - 2.0 * RailT, FrameD - 2.0 * RailT
    Kit.Profile('WalnutFrame', 'WalnutTimber', FloorFrame((0.0, 0.0, 0.0)),
                RoundedRectangle(FrameW, FrameD, 0.004), RailH,
                Inner=RoundedRectangle(InW, InD, 0.002))
    Kit.Profile('WalnutFrame.Halo', 'OpalDiffuser', FloorFrame((0.0, 0.0, 0.002)),
                RoundedRectangle(InW + 0.001, InD + 0.001, 0.002), RailH - 0.005,
                Inner=RoundedRectangle(InW - 2.0 * DiffT, InD - 2.0 * DiffT, 0.002))

    SpreadBotZ = RailH + 0.42 * DropP.Current
    SpreadTopZ = SpreadBotZ + 0.026
    CanopyBotZ = RailH + DropP.Current
    CeilingZ = CanopyBotZ + 0.042
    SpreadHalfX = 0.240

    # Mid-air horizontal walnut spreader beam + walnut ceiling canopy box
    Kit.Block('Spreader.Beam', 'WalnutTimber', FloorFrame((0.0, 0.0, SpreadBotZ)),
              2.0 * SpreadHalfX + 0.064, 0.032, 0.026, Round=0.004)
    Kit.Block('Canopy.Box', 'WalnutTimber', FloorFrame((0.0, 0.0, CanopyBotZ)),
              2.0 * SpreadHalfX + 0.140, 0.088, 0.042, Round=0.005)

    FrameWeld = ['WalnutFrame']
    SpreaderWeld = ['Spreader.Beam']
    CanopyWeld = ['Canopy.Box']

    for XSign, XTag in ((-1.0, 'L'), (1.0, 'R')):
        SX = XSign * SpreadHalfX
        # Upper vertical cable from Canopy.Box to Spreader.Beam with brass ferrules
        TopFerrule = CableBoss(Kit, 'Upper%s.CanopyFerrule' % XTag, (SX, 0.0, CanopyBotZ),
                               (0.0, 0.0, -1.0), Radius=0.0056, Height=0.015, Bore=WireBore,
                               Material='TurnedBrass', Sink=0.006, Segments=16)
        MidTopFerrule = CableBoss(Kit, 'Upper%s.SpreadFerrule' % XTag, (SX, 0.0, SpreadTopZ),
                                  (0.0, 0.0, 1.0), Radius=0.0056, Height=0.015, Bore=WireBore,
                                  Material='TurnedBrass', Sink=0.006, Segments=16)
        DropWire(Kit, 'Upper%s.Cable' % XTag, TopFerrule, MidTopFerrule,
                 Radius=WireRadius, Material='BrushedSteel', Bite=0.009)
        CanopyWeld.append('Upper%s.CanopyFerrule' % XTag)
        SpreaderWeld.append('Upper%s.SpreadFerrule' % XTag)

        # Diagonal V-stay cables from underside of Spreader.Beam out to the 4 walnut frame corners
        for YSign, YTag in ((-1.0, 'F'), (1.0, 'B')):
            AX = XSign * (0.5 * FrameW - 0.140)
            AY = YSign * (0.5 * FrameD - 0.5 * RailT)
            PTop = (SX, YSign * 0.009, SpreadBotZ)
            PBot = (AX, AY, RailH)
            StayDir, _ = Bearing(PTop, PBot)
            UpStayDir = (-StayDir[0], -StayDir[1], -StayDir[2])

            SpreadLug = CableBoss(Kit, 'Stay%s%s.TopBrass' % (XTag, YTag), PTop, StayDir,
                                  Radius=0.0052, Height=0.014, Bore=WireBore,
                                  Material='TurnedBrass', Sink=0.006, Segments=16)
            FrameLug = CableBoss(Kit, 'Stay%s%s.BotBrass' % (XTag, YTag), PBot, UpStayDir,
                                 Radius=0.0054, Height=0.015, Bore=WireBore,
                                 Material='TurnedBrass', Sink=0.007, Segments=16)
            DropWire(Kit, 'Stay%s%s.Wire' % (XTag, YTag), SpreadLug, FrameLug,
                     Radius=WireRadius, Material='BrushedSteel', Bite=0.009)
            SpreaderWeld.append('Stay%s%s.TopBrass' % (XTag, YTag))
            FrameWeld.append('Stay%s%s.BotBrass' % (XTag, YTag))

    Kit.Weld(*FrameWeld)
    Kit.Weld(*SpreaderWeld)
    Kit.Weld(*CanopyWeld)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


#========================================================================================================================
#  #17 — MICRO-PRISMATIC DUAL-WING EDGE-LIT BLADE
#========================================================================================================================

def BuildPrismaticBladeWingPendant():
    Kit = Part(
        'PrismaticBladeWingPendant',
        'Micro-Prismatic Dual-Wing Edge-Lit Blade',
        'Tapered matte-black cast spine + alloy end badges · twin edge-lit 4000K optical PMMA wings · wire grippers',
        'Ultra-thin optical light-guide dual-wing pendant with cast central spine and barrel cable grippers.')

    SpanP = Kit.Parameter('BladeWing.Length', 1.240, 0.800, 2.000, 'central cast spine length')
    DropP = Kit.Parameter('BladeWing.Drop', 0.720, 0.280, 1.800, 'suspension drop to ceiling')

    SpineLen = SpanP.Current
    WingLen = SpineLen - 0.060
    WingW = 0.215
    WingT = 0.0075
    Drop = DropP.Current
    ZShift = 0.018

    # Tapered matte-black cast-aluminium central spine along X (lowest keel on z = 0)
    SpinePts = [
        (-0.036, -0.018 + ZShift), (0.036, -0.018 + ZShift),
        (0.044, -0.006 + ZShift), (0.026, 0.026 + ZShift),
        (0.0, 0.032 + ZShift), (-0.026, 0.026 + ZShift), (-0.044, -0.006 + ZShift),
    ]
    SpinePlane = SectionFrame((-0.5 * SpineLen, 0.0, 0.0), (1.0, 0.0, 0.0))
    Kit.Profile('Spine', 'AnodizedBlack', SpinePlane, Outline(SpinePts, Round=0.0025), SpineLen)

    # Lenticular brushed-alloy end-cap badges on both ends of the spine
    for Side, Sign in (('Aft', -1.0), ('Fore', 1.0)):
        BadgePlane = SectionFrame((Sign * (0.5 * SpineLen - 0.001) - (0.003 if Sign < 0 else 0.0), 0.0, 0.0),
                                  (1.0, 0.0, 0.0))
        BadgePts = [(-0.032, -0.012 + ZShift), (0.032, -0.012 + ZShift),
                    (0.036, 0.002 + ZShift), (0.020, 0.022 + ZShift), (-0.020, 0.022 + ZShift),
                    (-0.036, 0.002 + ZShift)]
        Kit.Profile('Spine.Badge%s' % Side, 'SatinAluminium', BadgePlane,
                    Outline(BadgePts, Round=0.002), 0.004)

    WeldBag = ['Spine']
    # Twin rounded-corner optical PMMA wings + bright LED injection seams along the spine flanks
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        RootY = Sign * 0.038
        TipY = Sign * (0.038 + WingW)
        WingPlan = [
            (-0.5 * WingLen, RootY),
            (0.5 * WingLen, RootY),
            (0.5 * WingLen, TipY),
            (-0.5 * WingLen, TipY),
        ]
        WName = 'Wing%s' % Tag
        Kit.Profile(WName, 'PrismaticWing', FloorFrame((0.0, 0.0, -0.005 + ZShift)),
                    Outline(WingPlan, Round=0.034, Skip=(0, 1)), WingT)
        Kit.Block('%s.LedInjection' % WName, 'CoolDaylightDiffuser',
                  FloorFrame((0.0, Sign * 0.043, -0.005 + ZShift + WingT - 0.0005)),
                  WingLen - 0.016, 0.008, 0.0032, Round=0.001)
        WeldBag.append(WName)

    CeilingZ = 0.032 + ZShift + 0.022 + Drop
    for HIdx, HX in enumerate((-0.34 * SpineLen, 0.34 * SpineLen), start=1):
        Gripper = BarrelGripperDrop(Kit, 'Hanger%d' % HIdx, (HX, 0.0, 0.030 + ZShift),
                                    CeilingZ, Sink=0.010)
        WeldBag.append(Gripper)

    Kit.Weld(*WeldBag)
    Kit.Hoist(Storey - CeilingZ)
    return Kit


ArchitecturalLightingBuilders = (
    BuildGearedTwinWingPendant,
    BuildFoldedFlareSquarePendant,
    BuildInvertedTRawSteelSlot,
    BuildContinuousTubularRodBar,
    BuildAsymmetricBronzeHoodTube,
    BuildDeltaTrussChandelier,
    BuildDualTubeStrapYokePair,
    BuildCoupledSleeveBraidedTubes,
    BuildCobaltStrapTSpotlights,
    BuildFlatBarStirrupSpotlight,
    BuildGeometricTriangleCeilingMatrix,
    BuildHexagonalHoneycombLedGrid,
    BuildTrackMountedCobSpotlight,
    BuildGalvanizedStirrupDownlight,
    BuildSpunRlmBarnDomePendant,
    BuildWalnutHaloSpreaderPendant,
    BuildPrismaticBladeWingPendant,
)

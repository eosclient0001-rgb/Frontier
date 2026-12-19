#==========================================================================================================================================
#                                                       MOTORSPORTTRACKPROPS.PY
#==========================================================================================================================================
# High-fidelity CAD motorsport & carrier-deck safety/lighting assets:
#   - FiaBrakingBoardStand   : FIA Grade-1 trackside braking distance board on bolted steel A-frame stand
#   - TecProBarrierModule    : Modular interlocking FIA TecPro track safety barrier with weighted rubber base & straps
#   - CarrierDeckFloodTower  : Bolted naval flight-deck steel truss floodlight tower with hooded LED stadium heads

import math

from Assembly import Part
from Geometry import FloorFrame, FrameAt


def _Strut(Kit, Name, Material, A, B, Radius, Segments=12):
    dx, dy, dz = B[0] - A[0], B[1] - A[1], B[2] - A[2]
    length = math.sqrt(dx * dx + dy * dy + dz * dz)
    if length < 1e-6:
        return
    axis = (dx / length, dy / length, dz / length)
    Kit.Cylinder(Name, Material, FrameAt(A, axis), Radius, length, Segments=Segments)


def _BoltRing(Kit, Prefix, Cx, Cy, ZBase, Radius, BoltR=0.008, BoltH=0.014, Count=4):
    for i in range(Count):
        ang = (2.0 * math.pi * i) / Count + math.pi * 0.25
        bx = Cx + math.cos(ang) * Radius
        by = Cy + math.sin(ang) * Radius
        Kit.Cylinder('%s.%d' % (Prefix, i), 'PolishedChrome',
                     FloorFrame((bx, by, ZBase)), BoltR, BoltH, Segments=6)


#==========================================================================================================================================
# 1. FIA BRAKING DISTANCE BOARD STAND (1.35 m tall, bolted steel A-frame, riveted reflective board, 3 distance bars)
#==========================================================================================================================================
def BuildFiaBrakingBoardStand():
    Kit = Part(
        'FiaBrakingBoardStand',
        'FIA Braking Distance Board Stand',
        'Bolted A-frame steel trackside FIA braking distance board with riveted reflective face and three distance bars.',
    )

    BoardW = 0.960
    BoardH = 0.560
    BoardBottomZ = 0.720
    HalfSpanY = 0.340
    LegR = 0.022
    ShoeH = 0.018
    PostH = 1.320

    # Welded steel A-frame legs, baseplates, gussets, cross-tie & collars
    for SideName, SignY in (('Left', -1.0), ('Right', 1.0)):
        Py = SignY * HalfSpanY
        # Front foot baseplate on floor (z = 0..0.018)
        Kit.Block('Shoe.%s' % SideName, 'MillScaleSteel', FloorFrame((0.0, Py, 0.0)), 0.160, 0.140, ShoeH, Round=0.004)
        _BoltRing(Kit, 'Bolt.%s' % SideName, 0.0, Py, ShoeH, 0.052, BoltR=0.007, BoltH=0.012, Count=4)

        # Rear raker foot baseplate (x = -0.44)
        Kit.Block('RearShoe.%s' % SideName, 'MillScaleSteel', FloorFrame((-0.44, Py, 0.0)), 0.150, 0.130, ShoeH, Round=0.004)
        _BoltRing(Kit, 'RearBolt.%s' % SideName, -0.44, Py, ShoeH, 0.048, BoltR=0.007, BoltH=0.012, Count=4)

        # Main vertical steel post starting flush on Shoe top (z = 0.018)
        Kit.Cylinder('Post.%s' % SideName, 'GalvanisedSteel', FloorFrame((0.0, Py, ShoeH)), LegR, PostH, Segments=18)
        Kit.Cylinder('Cap.%s' % SideName, 'AnodizedBlack', FloorFrame((0.0, Py, ShoeH + PostH)), LegR + 0.004, 0.016, Segments=16)

        # Saddle clamp collar wrapped around Post at brace junction
        Kit.Cylinder('Collar.%s' % SideName, 'AnodizedBlack', FloorFrame((0.0, Py, 0.855)),
                     LegR + 0.008, 0.056, Segments=16, Inner=LegR + 0.0004)
        # Diagonal A-frame rear brace starting on RearShoe top to Collar outer edge (zero overlap)
        _Strut(Kit, 'Brace.%s' % SideName, 'GalvanisedSteel', (-0.44, Py, ShoeH), (-(LegR + 0.022), Py, 0.88), 0.016, Segments=14)

    # Lower horizontal cross-tie tube spanning precisely between Left & Right posts
    _Strut(Kit, 'CrossTie', 'GalvanisedSteel', (0.0, -HalfSpanY + LegR, 0.22), (0.0, HalfSpanY - LegR, 0.22), 0.015, Segments=14)

    # Sign panel assembly mounted cleanly in front of posts (post front face = +LegR = +0.022)
    BackX = LegR
    BackThick = 0.008
    Kit.Block('Panel.Backing', 'MachinedAlloy',
              FloorFrame((BackX + BackThick * 0.5, 0.0, BoardBottomZ)),
              BackThick, BoardW, BoardH, Round=0.0)

    # Reflective white sign face flush on front of backing sheet (x = BackX + BackThick .. +0.004)
    FaceThick = 0.004
    FaceInset = 0.016
    FaceX = BackX + BackThick
    Kit.Block('Panel.Face', 'SignFace',
              FloorFrame((FaceX + FaceThick * 0.5, 0.0, BoardBottomZ + FaceInset)),
              FaceThick, BoardW - FaceInset * 2.0, BoardH - FaceInset * 2.0, Round=0.0)

    # Perimeter anodized extruded frame rails cleanly framing Panel.Backing (zero overlap)
    FrameT = 0.016
    FrameD = 0.014
    FrameCX = BackX + FrameD * 0.5
    Kit.Block('Frame.Top', 'AnodizedBlack',
              FloorFrame((FrameCX, 0.0, BoardBottomZ + BoardH)),
              FrameD, BoardW + FrameT * 2.0, FrameT)
    Kit.Block('Frame.Bot', 'AnodizedBlack',
              FloorFrame((FrameCX, 0.0, BoardBottomZ - FrameT)),
              FrameD, BoardW + FrameT * 2.0, FrameT)
    Kit.Block('Frame.Left', 'AnodizedBlack',
              FloorFrame((FrameCX, -(BoardW * 0.5 + FrameT * 0.5), BoardBottomZ)),
              FrameD, FrameT, BoardH)
    Kit.Block('Frame.Right', 'AnodizedBlack',
              FloorFrame((FrameCX, BoardW * 0.5 + FrameT * 0.5, BoardBottomZ)),
              FrameD, FrameT, BoardH)

    # Three diagonal high-contrast FIA countdown bars mounted flush onto front of Panel.Face (x = FaceX + FaceThick = 0.034)
    StripeX = FaceX + FaceThick + 0.0012
    for i, offY in enumerate((-0.23, 0.0, 0.23)):
        Kit.Block('Stripe.%d' % i, 'MattPlastic',
                  FrameAt((StripeX, offY, BoardBottomZ + 0.095), (0.0, -0.26, 0.9656), (1.0, 0.0, 0.0)),
                  0.003, 0.090, 0.370, Round=0.0)

    Kit.Weld('Shoe.*', 'RearShoe.*', 'Post.*', 'Brace.*', 'CrossTie')
    return Kit


#==========================================================================================================================================
# 2. TECPRO MODULAR SAFETY BARRIER (1.50 m x 0.72 m x 0.95 m, weighted rubber base, polymer shell, interlocking pins, straps)
#==========================================================================================================================================
def BuildTecProBarrierModule():
    Kit = Part(
        'TecProBarrierModule',
        'FIA TecPro Safety Barrier Module',
        'Interlocking motorsport TecPro safety barrier module with weighted rubber base, impact chambers and coupling pins.',
    )

    LenY = 1.500
    DepthX = 0.720
    SkidH = 0.090
    BodyH = 0.770

    # Weighted rubber skid base (z = 0..0.090)
    Kit.Block('Base.Skid', 'ConeRubber', FloorFrame((0.0, 0.0, 0.0)), DepthX + 0.06, LenY + 0.02, SkidH, Round=0.016)

    # Molded high-density polyethylene crash body sitting flush on skid (z = 0.090..0.860)
    Kit.Block('Body.Core', 'SignalRed', FloorFrame((0.0, 0.0, SkidH)), DepthX, LenY, BodyH, Round=0.045)

    # Upper high-visibility reflective crown strip sitting flush on Body.Core top (z = 0.860..0.950)
    Kit.Block('Body.TopCrown', 'ReflectiveTape', FloorFrame((0.0, 0.0, SkidH + BodyH)), DepthX - 0.14, LenY - 0.10, 0.090, Round=0.020)

    # Three front & three rear vertical energy-absorption bumper ribs mounted flush on Body.Core faces
    RibX = DepthX * 0.5
    for SideName, SignX in (('Front', 1.0), ('Rear', -1.0)):
        for idx, Py in enumerate((-0.44, 0.0, 0.44)):
            Kit.Block('Bumper.%s.%d' % (SideName, idx), 'ConeRubber',
                      FloorFrame((SignX * (RibX + 0.036), Py, SkidH + 0.04)),
                      0.072, 0.210, BodyH - 0.08, Round=0.018)

    # Heavy-duty side tension straps sitting cleanly on faces and spanning over crown
    for i, Py in enumerate((-0.22, 0.22)):
        Kit.Block('Strap.Top.%d' % i, 'CobaltWebbing',
                  FloorFrame((0.0, Py, SkidH + BodyH + 0.090)), DepthX - 0.12, 0.065, 0.014, Round=0.003)
        Kit.Block('Strap.Front.%d' % i, 'CobaltWebbing',
                  FloorFrame((RibX + 0.007, Py, SkidH + 0.10)), 0.014, 0.065, BodyH - 0.10, Round=0.003)
        Kit.Block('Strap.Rear.%d' % i, 'CobaltWebbing',
                  FloorFrame((-(RibX + 0.007), Py, SkidH + 0.10)), 0.014, 0.065, BodyH - 0.10, Round=0.003)
        Kit.Block('PinBoss.%d' % i, 'MillScaleSteel',
                  FloorFrame((0.0, Py, SkidH + BodyH + 0.104)), 0.090, 0.085, 0.024, Round=0.004)

    # Hollow-bore cylindrical knuckle lugs (strictly outside Body.Core end wall) + steel coupling pins
    PinRadius = 0.013
    LugOuterR = 0.036
    LugInnerR = 0.0155
    for SideName, SignY in (('Port', -1.0), ('Stbd', 1.0)):
        PlateOutY = LenY * 0.5 + 0.010
        PinY = SignY * (PlateOutY + LugOuterR - 0.0005)
        # Mounting flange plate flush against Body.Core end face (LenY*0.5 .. PlateOutY)
        Kit.Block('LugPlate.%s' % SideName, 'GalvanisedSteel',
                  FloorFrame((0.0, SignY * (LenY * 0.5 + 0.005), 0.22)), 0.10, 0.010, 0.48, Round=0.002)
        # Lower & upper annular steel knuckles kissing LugPlate & encircling Pin with clearance
        Kit.Cylinder('Lug.%s.Low' % SideName, 'GalvanisedSteel',
                     FloorFrame((0.0, PinY, 0.24)), LugOuterR, 0.056, Segments=16, Inner=LugInnerR)
        Kit.Cylinder('Lug.%s.High' % SideName, 'GalvanisedSteel',
                     FloorFrame((0.0, PinY, 0.62)), LugOuterR, 0.056, Segments=16, Inner=LugInnerR)
        # Steel coupling pin seated through bore (0.20..0.676) with top mushroom head resting on Lug.High
        Kit.Cylinder('Pin.%s' % SideName, 'PolishedChrome',
                     FloorFrame((0.0, PinY, 0.20)), PinRadius, 0.476, Segments=14)
        Kit.Cylinder('PinCap.%s' % SideName, 'PolishedChrome',
                     FloorFrame((0.0, PinY, 0.676)), 0.025, 0.020, Segments=14)

    return Kit


#==========================================================================================================================================
# 3. CARRIER DECK FLOODLIGHT TOWER (6.6 m steel truss mast + cabinet + 3 hooded LED stadium floodlights)
#==========================================================================================================================================
def BuildCarrierDeckFloodTower():
    Kit = Part(
        'CarrierDeckFloodTower',
        'Naval Flight-Deck Floodlight Tower',
        'Bolted naval flight-deck steel truss floodlight tower with junction cabinet and three hooded LED stadium heads.',
    )

    MastH = 6.400
    BaseHalf = 0.240
    TopHalf = 0.145
    BaseH = 0.042
    PlinthH = 0.045

    # Bolted steel deck baseplate (z = 0..0.042) & tapered plinth (z = 0.042..0.087)
    Kit.Block('Skid.Base', 'MillScaleSteel', FloorFrame((0.0, 0.0, 0.0)), 0.96, 0.96, BaseH, Round=0.006)
    Kit.Block('Skid.Plinth', 'AnodizedBlack', FloorFrame((0.0, 0.0, BaseH)), 0.56, 0.56, PlinthH, Round=0.005)
    # 4 corner anchor bolts placed cleanly on Skid.Base outside Skid.Plinth (r=0.54 -> ±0.382)
    _BoltRing(Kit, 'AnchorBolt', 0.0, 0.0, BaseH, 0.54, BoltR=0.016, BoltH=0.030, Count=4)

    ZBase = BaseH + PlinthH

    def _Corner(sx, sy, t):
        h = BaseHalf + (TopHalf - BaseHalf) * t
        return (sx * h, sy * h, ZBase + (MastH - ZBase) * t)

    # 4 corner tubular chords starting flush on Skid.Plinth top (z = ZBase)
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        _Strut(Kit, 'Chord.%d_%d' % (sx, sy), 'GalvanisedSteel', _Corner(sx, sy, 0.0), _Corner(sx, sy, 1.0), 0.030, Segments=12)

    Bays = 6
    CornersSign = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for b in range(Bays):
        t0 = 0.005 if b == 0 else b / Bays
        t1 = (b + 1) / Bays
        for s in range(4):
            sx0, sy0 = CornersSign[s]
            sx1, sy1 = CornersSign[(s + 1) & 3]
            p00 = _Corner(sx0, sy0, t0)
            p10 = _Corner(sx1, sy1, t0)
            p01 = _Corner(sx0, sy0, t1)
            p11 = _Corner(sx1, sy1, t1)
            _Strut(Kit, 'Girt.%d.%d' % (b, s), 'MillScaleSteel', p01, p11, 0.019, Segments=10)
            _Strut(Kit, 'Diag.%d.%d' % (b, s), 'MillScaleSteel', p00, p11, 0.015, Segments=8)

    # Top head deck mounted flush on mast top (z = MastH)
    DeckH = 0.080
    Kit.Block('Head.Deck', 'MillScaleSteel', FloorFrame((0.0, 0.0, MastH)), 0.46, 1.80, DeckH, Round=0.006)
    RailZ = MastH + DeckH + 0.080
    _Strut(Kit, 'Head.Stanchion.L', 'GalvanisedSteel', (0.0, -0.78, MastH + DeckH), (0.0, -0.78, RailZ), 0.022, Segments=10)
    _Strut(Kit, 'Head.Stanchion.R', 'GalvanisedSteel', (0.0, 0.78, MastH + DeckH), (0.0, 0.78, RailZ), 0.022, Segments=10)
    _Strut(Kit, 'Head.Rail', 'GalvanisedSteel', (0.0, -0.88, RailZ), (0.0, 0.88, RailZ), 0.026, Segments=12)

    # Waterproof electrical junction cabinet mounted cleanly via brackets outside mast (-x side)
    Kit.Block('Elec.Bracket.Low', 'MillScaleSteel', FloorFrame((-0.26, 0.0, 1.12)), 0.08, 0.34, 0.04)
    Kit.Block('Elec.Bracket.High', 'MillScaleSteel', FloorFrame((-0.26, 0.0, 1.50)), 0.08, 0.34, 0.04)
    Kit.Block('Elec.Box', 'PowderCoatGrey', FloorFrame((-0.40, 0.0, 1.05)), 0.20, 0.38, 0.56, Round=0.010)
    Kit.Cylinder('Elec.Conduit', 'GalvanisedSteel', FloorFrame((-0.30, 0.0, 1.61)), 0.016, MastH - 1.61, Segments=10)
    Kit.Block('Elec.Clamp.Top', 'MillScaleSteel', FloorFrame((-0.22, 0.0, MastH - 0.14)), 0.16, 0.34, 0.04)

    # Three hooded stadium LED floodlight heads mounted cleanly above Head.Rail via real U-yokes
    # FrameAt(Origin, ZAxis, XHint): Height extrudes along ZAxis (HeadAim), Width along HeadDown
    aimLen = math.hypot(0.94, 0.34)
    HeadAim = (0.94 / aimLen, 0.0, -0.34 / aimLen)
    HeadDown = (-0.34 / aimLen, 0.0, -0.94 / aimLen)
    for idx, Py in enumerate((-0.58, 0.0, 0.58)):
        YokeBaseZ = RailZ + 0.026
        YokeArmH = 0.250
        # U-yoke crossbar bolted onto Head.Rail
        Kit.Block('Head.YokeBase.%d' % idx, 'AnodizedBlack',
                  FloorFrame((0.0, Py, YokeBaseZ)), 0.070, 0.436, 0.028, Round=0.004)
        # Left and right yoke side arms flanking Head.Body (Py ± 0.190 -> arm inner face at ±0.190)
        for armTag, armSign in (('L', -1.0), ('R', 1.0)):
            Kit.Block('Head.YokeArm%s.%d' % (armTag, idx), 'AnodizedBlack',
                      FloorFrame((0.0, Py + armSign * 0.204, YokeBaseZ + 0.028)), 0.064, 0.028, YokeArmH, Round=0.004)
        Hc = (-0.04, Py, YokeBaseZ + 0.215)
        Kit.Block('Head.Body.%d' % idx, 'CameraShell',
                  FrameAt(Hc, HeadAim, HeadDown), 0.23, 0.380, 0.14, Round=0.012)
        Kit.Block('Head.Sink.%d' % idx, 'AnodizedBlack',
                  FrameAt((Hc[0] - 0.06 * HeadAim[0], Py, Hc[2] - 0.06 * HeadAim[2]), HeadAim, HeadDown),
                  0.19, 0.320, 0.06, Round=0.006)
        Kit.Block('Head.Lens.%d' % idx, 'CoolDaylightDiffuser',
                  FrameAt((Hc[0] + 0.14 * HeadAim[0], Py, Hc[2] + 0.14 * HeadAim[2]), HeadAim, HeadDown),
                  0.18, 0.330, 0.014, Round=0.003)

    Kit.Weld('Chord.*', 'Girt.*', 'Diag.*', 'Head.Deck', 'Head.Stanchion.*', 'Head.Rail', 'Elec.Bracket.*', 'Elec.Clamp.*')
    return Kit


MotorsportTrackPropBuilders = [
    BuildFiaBrakingBoardStand,
    BuildTecProBarrierModule,
    BuildCarrierDeckFloodTower,
]

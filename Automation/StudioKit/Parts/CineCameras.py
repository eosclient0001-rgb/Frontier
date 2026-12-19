#==========================================================================================================================================
#                                                          CINECAMERAS.PY
#==========================================================================================================================================
# 🧩 Four modern 2026 studio & production cameras — each a distinct industrial-design archetype for commercial sets:
#      1. MirrorlessHybridCamera    — full-frame hybrid stills/video body + 24-70mm f/2.8 zoom & sculpted petal hood
#      2. CompactCinemaCamera       — flat-top compact cinema rig + XLR audio top handle, shotgun mic & 5" monitor
#      3. ProductionCinemaCamera    — 8K large-format cinema brain on 15 mm LWS rods + FIZ motor & carbon matte box
#      4. MediumFormatStudioCamera  — 100MP two-tone commercial studio camera + 80mm f/1.9 lens & rectangular hood
#    Metres, Z up, origin on the floor under the quick-release / dovetail baseplate; every camera looks along +x.

import math

from Assembly import Part, RoundedRectangle
from Geometry import (Add, CircleLoop, Cross, FloorFrame, FrameAt, Length, Normalize,
                      PolygonLoop, RoundCorners, Scale)
from Parts.Common import (Knob, Knurl, Lathe, Outline, RodClamp, RoundedLathe, Sleeve, TaperCollar)


#------------------------------------------------------------------------------------------------------------------------
#                                              SHARED CAMERA & OPTICS HELPERS
#------------------------------------------------------------------------------------------------------------------------

def WallFrame(Origin, Outward):
    """A right-handed sketch plane lying on an exterior camera wall: +z outward, +y world up, +x along the wall."""
    Normal = Normalize(Outward)
    Hint = Cross((0.0, 0.0, 1.0), Normal)
    if Length(Hint) < 1.0e-6:
        Hint = (1.0, 0.0, 0.0)
    return FrameAt(Origin, Normal, Hint)


def RecessedDoor(Target, Caption, Skin, Width, Height, Wall=0.0032, Lip=0.0022, Round=0.005,
                 FrameMaterial='AnodizedBlack', DoorMaterial='MattPlastic'):
    """A weather-sealed port/card door set inside a milled shadow bezel."""
    Inner = RoundedRectangle(Width - 2.0 * Wall, Height - 2.0 * Wall, max(0.0015, Round - Wall))
    Target.Profile('%s.Bezel' % Caption, FrameMaterial, Skin,
                   RoundedRectangle(Width, Height, Round), Lip, Inner=Inner)
    Target.Profile('%s.Panel' % Caption, DoorMaterial, Skin,
                   RoundedRectangle(Width - 2.0 * Wall - 0.0014, Height - 2.0 * Wall - 0.0014,
                                    max(0.0012, Round - Wall)), Lip - 0.0005)


def MeniscusElement(Target, Caption, Centre, Axis, Radius, Edge=0.0032, Sag=0.0058, Material='LensGlass'):
    """A closed, counter-clockwise revolved convex front optical element with real specular curvature."""
    Points = [(0.0, 0.0), (Radius, 0.0), (Radius, Edge)]
    Steps = 8
    for Step in range(1, Steps):
        Frac = 1.0 - (Step / Steps)
        Points.append((Radius * Frac, Edge + Sag * (1.0 - Frac * Frac)))
    Points.append((0.0, Edge + Sag))
    return Target.Revolve(Caption, Material, FrameAt(Centre, Axis), Lathe(Points), 40)


def ArcaBaseplate(Target, Caption, CentreX, LengthX, WidthY, Height=0.011):
    """Low-profile Arca-Swiss dovetail tripod plate sitting squarely on z = 0."""
    HalfW = 0.5 * WidthY
    ProfilePts = [
        (-HalfW + 0.004, 0.0),
        (HalfW - 0.004, 0.0),
        (HalfW, 0.0035),
        (HalfW - 0.003, 0.0070),
        (HalfW, Height),
        (-HalfW, Height),
        (-HalfW + 0.003, 0.0070),
        (-HalfW, 0.0035),
    ]
    PlateFrame = FrameAt((CentreX - 0.5 * LengthX, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
    Target.Profile(Caption, 'AnodizedBlack', PlateFrame, Outline(ProfilePts, 0.0008), LengthX)
    for Sign, Tag in ((-1.0, 'L'), (1.0, 'R')):
        Target.Block('%s.Rail%s' % (Caption, Tag), 'SatinAluminium',
                     FloorFrame((CentreX, Sign * (HalfW + 0.0006), 0.0020)),
                     LengthX * 0.76, 0.0014, 0.0032, Round=0.0005)


def EscutcheonPorts(Target, Caption, Skin, Spots, OuterR=0.0056, Reach=0.0062):
    """Compact recessed BNC/SDI/timecode barrels inside bored black collars."""
    InnerR = OuterR - 0.0020
    for Index, (Across, Up) in enumerate(Spots, start=1):
        Origin = Skin.Place((Across, Up, 0.0))
        Sleeve(Target, '%s%d' % (Caption, Index), Origin, Skin.ZAxis,
               InnerR - 0.0003, OuterR, 0.0024, 'AnodizedBlack', 0.0004, 16)
        Target.Revolve('%s%d.Pin' % (Caption, Index), 'BrushedSteel', FrameAt(Origin, Skin.ZAxis),
                       RoundedLathe([(0.0, 0.0), (InnerR - 0.0006, 0.0), (InnerR - 0.0006, Reach),
                                     (0.0, Reach)], 0.0005, Skip=(0, 3)), 16)


#------------------------------------------------------------------------------------------------------------------------
#                         1 · MIRRORLESS HYBRID CAMERA (FULL-FRAME + 24-70MM F/2.8 PETAL ZOOM)
#------------------------------------------------------------------------------------------------------------------------

def BuildMirrorlessHybridCamera():
    """📝 Flagship full-frame mirrorless stills/video hybrid (Sony a1 II / a7R V + 24-70mm f/2.8 GM II class):
       deep wrap-around rubberized right handgrip with angled shutter deck, sculpted EVF pentaprism with multi-
       interface hot shoe and soft eyecup, tilted 3.2-inch rear OLED touchscreen, signature cinnabar mount accent,
       multi-ring zoom barrel, gleaming convex front element and a four-petal scalloped bayonet lens hood."""
    Kit = Part(
        'MirrorlessHybridCamera',
        'Mirrorless Hybrid Camera',
        'Full-frame mirrorless body · deep sculpted grip · EVF & eyecup · tilting OLED · 24-70mm f/2.8 zoom · petal hood',
        'Modern full-frame hybrid mirrorless camera with 24-70mm f/2.8 zoom and petal hood.')

    ZoomThrow = Kit.Parameter('Hybrid.ZoomThrow', 0.016, 0.000, 0.038, 'zoom barrel extension')
    HoodReach = Kit.Parameter('Hybrid.HoodReach', 0.034, 0.020, 0.052, 'petal lens hood forward reach')
    LcdTilt = Kit.Parameter('Hybrid.LcdTilt', 14.0, 0.0, 42.0, 'rear touchscreen upward tilt (degrees)')

    Zoom = ZoomThrow.Current
    Petal = HoodReach.Current
    Tilt = math.radians(LcdTilt.Current)

    #-- Arca-Swiss QR baseplate on z = 0 -----------------------------------------------------------------------
    BaseTop = 0.011
    ArcaBaseplate(Kit, 'Base.Plate', 0.0, 0.088, 0.050, BaseTop)

    #-- Sculpted magnesium body + integrated right-hand grip (-Y is operator's right hand) ---------------------
    BodyH = 0.082
    BodyTop = BaseTop + BodyH
    OpticalZ = BaseTop + 0.044
    FrontX = 0.022
    BackX = -0.028

    Footprint = Outline([
        (BackX, -0.068),
        (-0.010, -0.070),
        (FrontX + 0.026, -0.068),
        (FrontX + 0.030, -0.054),
        (FrontX + 0.024, -0.043),
        (FrontX, -0.042),
        (FrontX, 0.064),
        (BackX, 0.064),
    ], Round=0.007)
    Kit.Profile('Body.Shell', 'AnodizedBlack', FloorFrame((0.0, 0.0, BaseTop)), Footprint, BodyH)

    #-- Tactile rubber wrap around the lower/mid grip and camera-left finger pad -------------------------------
    GripLoop = Outline([
        (BackX + 0.004, -0.0692),
        (-0.010, -0.0714),
        (FrontX + 0.0272, -0.0692),
        (FrontX + 0.0314, -0.0540),
        (FrontX + 0.0252, -0.0422),
        (FrontX + 0.006, -0.0422),
        (FrontX + 0.006, -0.0580),
        (BackX + 0.004, -0.0580),
    ], Round=0.006)
    Kit.Profile('Body.Shell.GripRubber', 'GripRubber', FloorFrame((0.0, 0.0, BaseTop + 0.006)),
                GripLoop, 0.050)
    Kit.Block('Body.Shell.LeftPad', 'GripRubber',
              WallFrame((FrontX + 0.0008, 0.050, BaseTop + 0.038), (1.0, 0.0, 0.0)),
              0.020, 0.054, 0.0020, Round=0.004)

    #-- Angled shutter crown, shutter button, front wheel and low-profile knurled top dials --------------------
    ShutterAxis = Normalize((0.34, 0.0, 0.94))
    ShutterOrigin = (FrontX + 0.017, -0.055, BodyTop - 0.0005)
    Kit.Cylinder('Body.Shell.ShutterCollar', 'SatinAluminium', FrameAt(ShutterOrigin, ShutterAxis),
                 0.0076, 0.0034, Segments=20)
    Kit.Cylinder('Body.ShutterButton', 'BrushedSteel',
                 FrameAt(Add(ShutterOrigin, Scale(ShutterAxis, 0.0038)), ShutterAxis),
                 0.0054, 0.0028, Segments=18)
    Kit.Cylinder('Body.RecordButton', 'SignalRed',
                 FloorFrame((0.014, -0.044, BodyTop + 0.0004)), 0.0044, 0.0024, Segments=16)
    Knurl(Kit, 'Body.ModeDial', (-0.008, -0.036, BodyTop + 0.0004), (0.0, 0.0, 1.0),
          0.0102, 0.0060, Count=26, Depth=0.0007, Material='AnodizedBlack')
    Knurl(Kit, 'Body.ExposureDial', (-0.016, -0.057, BodyTop + 0.0004), (0.0, 0.0, 1.0),
          0.0086, 0.0056, Count=22, Depth=0.0007, Material='AnodizedBlack')
    Kit.Cylinder('Body.Shell.FrontWheel', 'SatinAluminium',
                 FloorFrame((FrontX + 0.025, -0.055, BaseTop + 0.064)), 0.0084, 0.0038, Segments=24)

    #-- Camera-left (+Y) weather-sealed port doors and strap eyelet lugs ---------------------------------------
    LeftWall = WallFrame((0.0, 0.064, BaseTop + 0.034), (0.0, 1.0, 0.0))
    RecessedDoor(Kit, 'Body.Shell.PortTop', LeftWall.ShiftedLocal((0.002, 0.013, 0.0)), 0.028, 0.020)
    RecessedDoor(Kit, 'Body.Shell.PortBot', LeftWall.ShiftedLocal((0.002, -0.013, 0.0)), 0.028, 0.022)
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        YPos = -0.068 if Sign < 0.0 else 0.063
        Sleeve(Kit, 'Body.StrapLug%s' % Tag, (-0.004, YPos, BodyTop - 0.010), (0.0, Sign, 0.0),
               0.0024, 0.0054, 0.0055, 'SatinAluminium', 0.0006, 16)

    #-- Sculpted EVF pentaprism hump, machined hot shoe and soft rubber rear eyecup ---------------------------
    Kit.Loft('Body.Shell.Prism', 'AnodizedBlack', FloorFrame((-0.002, 0.0, BodyTop - 0.003)), [
        (RoundedRectangle(0.050, 0.044, 0.008), 0.0),
        (RoundedRectangle(0.048, 0.038, 0.007), 0.012),
        (RoundedRectangle(0.040, 0.032, 0.006), 0.021),
    ], ArcSegments=6)
    ShoeZ = BodyTop + 0.018
    Kit.Profile('Body.Shell.HotShoe', 'SatinAluminium', FloorFrame((-0.002, 0.0, ShoeZ)),
                RoundedRectangle(0.022, 0.021, 0.002), 0.0032,
                Inner=RoundedRectangle(0.018, 0.014, 0.001))
    EyecupOrigin = (BackX - 0.0004, 0.0, BodyTop + 0.007)
    Kit.Revolve('Body.Eyecup', 'GripRubber', FrameAt(EyecupOrigin, (-1.0, 0.0, 0.0)),
                RoundedLathe([(0.0102, 0.0), (0.0155, 0.0), (0.0175, 0.0095), (0.0102, 0.0095)],
                             0.0016, Skip=(0, 3)), 28)
    Kit.Cylinder('Body.EyepieceGlass', 'SensorGlass',
                 FrameAt((BackX - 0.0010, 0.0, BodyTop + 0.007), (-1.0, 0.0, 0.0)), 0.0097, 0.0025, Segments=24)

    #-- Tilting 3.2-inch rear OLED touchscreen on a machined rear hinge ---------------------------------------
    HingeOrigin = (BackX - 0.002, 0.006, BaseTop + 0.062)
    LcdNormal = (-math.cos(Tilt), 0.0, math.sin(Tilt))
    LcdFrame = FrameAt(HingeOrigin, LcdNormal, (0.0, -1.0, 0.0))
    Kit.Cylinder('Screen.Hinge', 'AnodizedBlack',
                 FrameAt((BackX - 0.0015, -0.022, BaseTop + 0.062), (0.0, 1.0, 0.0)),
                 0.0034, 0.056, Segments=16)
    Kit.Block('Screen.Chassis', 'AnodizedBlack', LcdFrame.ShiftedLocal((0.0, -0.027, 0.0005)),
              0.076, 0.052, 0.0045, Round=0.004)
    Kit.Block('Screen.Panel', 'ScreenPanel', LcdFrame.ShiftedLocal((0.0, -0.027, 0.0054)),
              0.070, 0.046, 0.0014, Round=0.002)

    #-- Rear thumb-rest AF joystick + multi-selector control wheel ----------------------------------------------
    ThumbSkin = WallFrame((BackX, -0.046, BaseTop + 0.048), (-1.0, 0.0, 0.0))
    Kit.Cylinder('Body.Shell.Joystick', 'AnodizedBlack',
                 ThumbSkin.ShiftedLocal((0.002, 0.022, -0.001)), 0.0040, 0.0042, Segments=16)
    Kit.Cylinder('Body.Shell.ControlWheel', 'AnodizedBlack',
                 ThumbSkin.ShiftedLocal((0.000, 0.002, -0.001)), 0.0096, 0.0024, Segments=22)
    Kit.Cylinder('Body.Shell.WheelOk', 'MachinedAlloy',
                 ThumbSkin.ShiftedLocal((0.000, 0.002, 0.0015)), 0.0034, 0.0014, Segments=16)
    Kit.Cylinder('Body.Shell.PlayBtn', 'AnodizedBlack',
                 ThumbSkin.ShiftedLocal((-0.003, -0.016, -0.001)), 0.0032, 0.0024, Segments=14)

    #======================================================================================================================
    #  E-MOUNT + 24-70MM F/2.8 GM II ZOOM LENS + CONVEX GLASS + FOUR-PETAL TULIP HOOD
    #======================================================================================================================
    Axis = (1.0, 0.0, 0.0)
    Kit.Revolve('Lens.MountFlange', 'BrushedSteel', FrameAt((FrontX - 0.002, 0.0, OpticalZ), Axis),
                Lathe([(0.026, 0.0), (0.0345, 0.0), (0.0345, 0.0055), (0.026, 0.0055)]), 36)
    Kit.Revolve('Lens.AccentRing', 'SignalRed', FrameAt((FrontX + 0.0039, 0.0, OpticalZ), Axis),
                Lathe([(0.0320, 0.0), (0.0352, 0.0), (0.0352, 0.0026), (0.0320, 0.0026)]), 36)

    BarrelStart = FrontX + 0.0069
    BarrelLen = 0.088 + Zoom
    FrontR = 0.0415
    GlassBore = 0.0345
    Kit.Revolve('Lens.Barrel', 'AnodizedBlack', FrameAt((BarrelStart, 0.0, OpticalZ), Axis),
                RoundedLathe([
                    (0.027, 0.0), (0.0355, 0.0), (0.0390, 0.012), (0.0390, 0.048),
                    (FrontR, 0.056), (FrontR, BarrelLen), (GlassBore, BarrelLen),
                    (GlassBore, BarrelLen - 0.015), (0.027, BarrelLen - 0.015),
                ], 0.0016, Skip=(0, 6, 7, 8)), 40)

    #-- Aperture collar, ribbed rubber zoom/focus collars and lens function button -----------------------------
    Kit.Revolve('Lens.Barrel.ApertureRing', 'SatinAluminium',
                FrameAt((BarrelStart + 0.014, 0.0, OpticalZ), Axis),
                Lathe([(0.0386, 0.0), (0.0402, 0.0), (0.0402, 0.0085), (0.0386, 0.0085)]), 40)
    Knurl(Kit, 'Lens.ZoomRing', (BarrelStart + 0.026, 0.0, OpticalZ), Axis,
          0.0404, 0.020, Count=48, Depth=0.0006, Material='GripRubber', Bore=0.0394)
    Knurl(Kit, 'Lens.FocusRing', (BarrelStart + 0.060 + 0.5 * Zoom, 0.0, OpticalZ), Axis,
          0.0426, 0.018, Count=52, Depth=0.0006, Material='GripRubber', Bore=0.0419)
    Kit.Cylinder('Lens.Barrel.FocusHold', 'AnodizedBlack',
                 FrameAt((BarrelStart + 0.050, 0.038, OpticalZ + 0.006), (0.0, 1.0, 0.0)),
                 0.0042, 0.0052, Segments=16)
    Kit.Cylinder('Lens.Barrel.BadgeG', 'SignalRed',
                 FrameAt((BarrelStart + 0.050, 0.0405, OpticalZ - 0.006), (0.0, 1.0, 0.0)),
                 0.0044, 0.0024, Segments=16)

    #-- Internal dark optical stop + gleaming convex front glass dome ------------------------------------------
    LensFrontX = BarrelStart + BarrelLen
    Kit.Cylinder('Lens.RearStop', 'MattPlastic',
                 FrameAt((LensFrontX - 0.0145, 0.0, OpticalZ), Axis), GlassBore - 0.0005, 0.0025, Segments=28)
    MeniscusElement(Kit, 'Lens.FrontGlass', (LensFrontX - 0.0110, 0.0, OpticalZ), Axis,
                    GlassBore - 0.0005, Edge=0.0032, Sag=0.0064)

    #-- Four-petal scalloped tulip lens hood -------------------------------------------------------------------
    HoodBaseLen = 0.012
    HoodOuter = FrontR + 0.0036
    HoodInner = FrontR + 0.0004
    Kit.Revolve('Hood.Collar', 'AnodizedBlack', FrameAt((LensFrontX - 0.004, 0.0, OpticalZ), Axis),
                Lathe([(HoodInner, 0.0), (HoodOuter, 0.0), (HoodOuter + 0.0020, HoodBaseLen),
                       (HoodInner + 0.0012, HoodBaseLen)]), 40)
    HoodPlane = FrameAt((LensFrontX + HoodBaseLen - 0.006, 0.0, OpticalZ), Axis, (0.0, 1.0, 0.0))
    PetalSpecs = (
        ('Top', 0.5 * math.pi, 0.36 * math.pi, Petal),
        ('Bottom', 1.5 * math.pi, 0.36 * math.pi, Petal),
        ('Left', 0.0, 0.20 * math.pi, Petal * 0.56),
        ('Right', math.pi, 0.20 * math.pi, Petal * 0.56),
    )
    RIn = HoodInner + 0.0010
    ROut = HoodOuter + 0.0020
    for Tag, MidAngle, HalfSpan, SpanLen in PetalSpecs:
        Steps = 10
        ArcPts = []
        for Step in range(Steps + 1):
            Ang = (MidAngle - HalfSpan) + 2.0 * HalfSpan * (Step / Steps)
            ArcPts.append((ROut * math.cos(Ang), ROut * math.sin(Ang)))
        for Step in range(Steps, -1, -1):
            Ang = (MidAngle - HalfSpan) + 2.0 * HalfSpan * (Step / Steps)
            ArcPts.append((RIn * math.cos(Ang), RIn * math.sin(Ang)))
        Kit.Profile('Hood.Petal%s' % Tag, 'AnodizedBlack', HoodPlane, Outline(ArcPts, 0.0008), SpanLen)

    Kit.Note('Hybrid.ZoomThrow, Hybrid.HoodReach and Hybrid.LcdTilt articulate the zoom barrel, tulip hood and screen.')
    Kit.Weld('Base.Plate', 'Base.Plate.Rail*', 'Body.Shell', 'Body.StrapLug*',
             'Screen.Hinge', 'Screen.Chassis', 'Lens.MountFlange')
    Kit.Weld('Hood.Collar', 'Hood.Petal*')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                      2 · COMPACT CINEMA CAMERA (FX3 CLASS + XLR TOP HANDLE, MIC & 5" MONITOR)
#------------------------------------------------------------------------------------------------------------------------

def BuildCompactCinemaCamera():
    """📝 Compact full-frame Cinema Line workhorse (Sony FX3 / FX6 handheld commercial build): wide flat-top
       titanium-graphite body with active rear cooling vents and tally bars, NATO top plate, detachable XLR audio
       top handle with dual 3-pin XLR inputs and a forward shotgun microphone in a shock mount, tilted 5-inch
       high-bright touchscreen monitor, and a 35mm T1.5 cine prime with 0.8 MOD follow-focus gears."""
    Kit = Part(
        'CompactCinemaCamera',
        'Compact Cinema Camera',
        'Flat-top full-frame cinema body · XLR audio handle · shotgun microphone · 5-inch monitor · 35mm T1.5 cine prime',
        'Compact modular cinema camera with XLR top handle, shotgun mic, monitor and cine prime.')

    PrimeLen = Kit.Parameter('CompactCine.PrimeLength', 0.086, 0.060, 0.130, 'cine prime barrel length')
    MicReach = Kit.Parameter('CompactCine.MicReach', 0.112, 0.075, 0.160, 'shotgun microphone windscreen length')
    MonitorPitch = Kit.Parameter('CompactCine.MonitorPitch', 22.0, 5.0, 45.0, '5-inch monitor tilt (degrees)')

    LensLen = PrimeLen.Current
    MicLen = MicReach.Current
    MonTilt = math.radians(MonitorPitch.Current)

    #-- Cinema quick-release baseplate on z = 0 ----------------------------------------------------------------
    BaseTop = 0.013
    ArcaBaseplate(Kit, 'Base.Plate', 0.0, 0.096, 0.058, BaseTop)

    #-- Wide flat-top titanium-graphite Cinema Line body -------------------------------------------------------
    BodyH = 0.076
    BodyTop = BaseTop + BodyH
    OpticalZ = BaseTop + 0.039
    FrontX = 0.026
    BackX = -0.034

    CineFootprint = Outline([
        (BackX, -0.070),
        (FrontX + 0.018, -0.070),
        (FrontX + 0.022, -0.054),
        (FrontX + 0.016, -0.042),
        (FrontX, -0.042),
        (FrontX, 0.068),
        (BackX, 0.068),
    ], Round=0.008)
    Kit.Profile('Body.Shell', 'CameraShell', FloorFrame((0.0, 0.0, BaseTop)), CineFootprint, BodyH)

    #-- Sculpted right-hand rubber grip, top NATO cheese-plate and front tally bar -----------------------------
    GripPts = Outline([
        (BackX + 0.005, -0.0712),
        (FrontX + 0.0192, -0.0712),
        (FrontX + 0.0234, -0.0540),
        (FrontX + 0.0170, -0.0412),
        (FrontX + 0.004, -0.0412),
        (FrontX + 0.004, -0.0580),
        (BackX + 0.005, -0.0580),
    ], Round=0.006)
    Kit.Profile('Body.Shell.Grip', 'GripRubber', FloorFrame((0.0, 0.0, BaseTop + 0.006)), GripPts, BodyH - 0.014)
    Kit.Profile('Body.TopPlate', 'AnodizedBlack', FloorFrame((-0.004, 0.0, BodyTop)),
                RoundedRectangle(0.052, 0.126, 0.006), 0.0055)
    for YSpot in (-0.048, -0.026, 0.026, 0.048):
        Sleeve(Kit, 'Body.Bush_%d' % int((YSpot + 1.0) * 1000), (-0.004, YSpot, BodyTop + 0.0055),
               (0.0, 0.0, 1.0), 0.0028, 0.0054, 0.0012, 'SatinAluminium', 0.0003, 14)
    Kit.Block('Body.FrontTally', 'SignalRed',
              WallFrame((FrontX + 0.0005, 0.048, BodyTop - 0.008), (1.0, 0.0, 0.0)),
              0.016, 0.0045, 0.0018, Round=0.001)

    #-- Camera-left (+Y) cooling intake and HDMI/TC ports ------------------------------------------------------
    LeftSkin = WallFrame((-0.004, 0.068, BaseTop + 0.038), (0.0, 1.0, 0.0))
    RecessedDoor(Kit, 'Body.Shell.Intake', LeftSkin.ShiftedLocal((-0.012, 0.008, 0.0)),
                 0.026, 0.042, FrameMaterial='AnodizedBlack', DoorMaterial='AnodizedBlack')
    EscutcheonPorts(Kit, 'Body.Port', LeftSkin, ((0.014, 0.012), (0.014, -0.010)))

    #-- Compact rear battery pack with 4-LED fuel indicator ----------------------------------------------------
    Kit.Block('Battery.Pack', 'MattPlastic',
              WallFrame((BackX - 0.0005, 0.004, BaseTop + 0.038), (-1.0, 0.0, 0.0)),
              0.046, 0.060, 0.026, Round=0.005)
    Kit.Block('Battery.StatusStrip', 'StatusLamp',
              WallFrame((BackX - 0.0269, 0.018, BaseTop + 0.054), (-1.0, 0.0, 0.0)),
              0.014, 0.004, 0.0012, Round=0.001)

    #======================================================================================================================
    #  XLR AUDIO TOP HANDLE, DUAL XLR MODULE, SHOTGUN MICROPHONE AND 5-INCH MONITOR
    #======================================================================================================================
    PlateTop = BodyTop + 0.0055
    HandleZ = PlateTop + 0.052
    Kit.Block('Handle.PostFront', 'AnodizedBlack', FloorFrame((0.014, 0.0, PlateTop)),
              0.018, 0.020, 0.054, Round=0.004)
    Kit.Block('Handle.PostRear', 'AnodizedBlack', FloorFrame((-0.026, 0.0, PlateTop)),
              0.016, 0.018, 0.054, Round=0.004)
    Kit.Cylinder('Handle.Beam', 'AnodizedBlack',
                 FrameAt((-0.078, 0.0, HandleZ), (1.0, 0.0, 0.0)), 0.0105, 0.118, Segments=22)
    Sleeve(Kit, 'Handle.GripSleeve', (-0.072, 0.0, HandleZ), (1.0, 0.0, 0.0),
           0.0109, 0.0142, 0.036, 'GripRubber', 0.0015, 22)

    #-- Dual-XLR audio box on the operator's right (-Y) of the front handle post -------------------------------
    XlrY = -0.025
    Kit.Block('Audio.Box', 'AnodizedBlack', FloorFrame((0.008, XlrY, PlateTop + 0.014)),
              0.044, 0.036, 0.034, Round=0.004)
    XlrSkin = WallFrame((0.008, XlrY - 0.018, PlateTop + 0.031), (0.0, -1.0, 0.0))
    for Index, Across in enumerate((-0.010, 0.010), start=1):
        Spot = XlrSkin.Place((Across, 0.0, 0.0))
        Sleeve(Kit, 'Audio.XlrSocket%d' % Index, Spot, XlrSkin.ZAxis,
               0.0052, 0.0086, 0.0055, 'BrushedSteel', 0.0005, 20)
        Kit.Cylinder('Audio.XlrCore%d' % Index, 'MattPlastic', FrameAt(Spot, XlrSkin.ZAxis),
                     0.0048, 0.0040, Segments=16)
    Knob(Kit, 'Audio.GainA', (0.016, XlrY - 0.006, PlateTop + 0.053), 0.0055, 0.0055,
         (0.0, 0.0, 1.0), 'AnodizedBlack', 8, Stem=0.006)
    Knob(Kit, 'Audio.GainB', (0.000, XlrY - 0.006, PlateTop + 0.053), 0.0055, 0.0055,
         (0.0, 0.0, 1.0), 'AnodizedBlack', 8, Stem=0.006)

    #-- Bored shock-mount ring on +Y holding a forward-pointing shotgun condenser microphone -------------------
    MicY = 0.036
    MicZ = HandleZ - 0.004
    Kit.Block('Mic.Bridge', 'AnodizedBlack', FloorFrame((0.014, 0.015, MicZ - 0.005)),
              0.016, 0.016, 0.010, Round=0.002)
    Sleeve(Kit, 'Mic.Clamp', (0.000, MicY, MicZ), (1.0, 0.0, 0.0),
           0.0099, 0.0140, 0.026, 'AnodizedBlack', 0.0012, 22)
    Kit.Cylinder('Mic.Barrel', 'AnodizedBlack', FrameAt((-0.026, MicY, MicZ), (1.0, 0.0, 0.0)),
                 0.0094, 0.062, Segments=20)
    Kit.Revolve('Mic.Windscreen', 'BlackFabric', FrameAt((0.034, MicY, MicZ), (1.0, 0.0, 0.0)),
                RoundedLathe([(0.0, 0.0), (0.0145, 0.0), (0.0145, MicLen), (0.0, MicLen)],
                             0.012, Skip=(0, 3)), 24)

    #-- Front-mounted 5-inch high-bright touch monitor on a low-profile CNC tilt knuckle -----------------------
    MonPivot = (0.034, 0.0, HandleZ + 0.018)
    Kit.Block('Monitor.Neck', 'AnodizedBlack', FloorFrame((0.032, 0.0, HandleZ - 0.004)),
              0.014, 0.016, 0.019, Round=0.003)
    MonNormal = (-math.cos(MonTilt), 0.0, math.sin(MonTilt))
    MonFrame = FrameAt(MonPivot, MonNormal, (0.0, -1.0, 0.0))
    Kit.Block('Monitor.Housing', 'CameraShell', MonFrame.ShiftedLocal((0.0, 0.034, -0.012)),
              0.124, 0.076, 0.011, Round=0.005)
    Kit.Block('Monitor.Housing.BackBadge', 'MachinedAlloy', MonFrame.ShiftedLocal((0.0, 0.038, -0.0135)),
              0.068, 0.036, 0.0022, Round=0.004)
    Kit.Block('Monitor.Screen', 'ScreenPanel', MonFrame.ShiftedLocal((0.0, 0.034, -0.0005)),
              0.114, 0.066, 0.0015, Round=0.002)
    Kit.Profile('Monitor.Sunhood', 'MattPlastic', MonFrame.ShiftedLocal((0.0, 0.034, -0.0005)),
                RoundedRectangle(0.124, 0.076, 0.005), 0.018,
                Inner=RoundedRectangle(0.118, 0.070, 0.003))

    #======================================================================================================================
    #  35MM T1.5 COMPACT CINE PRIME — 0.8 MOD GEARS AND CONVEX GLASS OPTICS
    #======================================================================================================================
    Axis = (1.0, 0.0, 0.0)
    Kit.Revolve('Lens.MountFlange', 'BrushedSteel', FrameAt((FrontX - 0.002, 0.0, OpticalZ), Axis),
                Lathe([(0.027, 0.0), (0.0355, 0.0), (0.0355, 0.006), (0.027, 0.006)]), 36)
    Kit.Revolve('Lens.LockCollar', 'AnodizedBlue', FrameAt((FrontX + 0.0044, 0.0, OpticalZ), Axis),
                Lathe([(0.032, 0.0), (0.0372, 0.0), (0.0372, 0.0055), (0.032, 0.0055)]), 36)

    BarrelStart = FrontX + 0.0103
    FrontR = 0.0425
    GlassBore = 0.0355
    Kit.Revolve('Lens.Barrel', 'AnodizedBlack', FrameAt((BarrelStart, 0.0, OpticalZ), Axis),
                RoundedLathe([
                    (0.028, 0.0), (0.037, 0.0), (FrontR, 0.010), (FrontR, LensLen),
                    (GlassBore, LensLen), (GlassBore, LensLen - 0.015), (0.028, LensLen - 0.015),
                ], 0.0016, Skip=(0, 4, 5, 6)), 42)
    Knurl(Kit, 'Lens.IrisGear', (BarrelStart + 0.016, 0.0, OpticalZ), Axis,
          FrontR + 0.0022, 0.010, Count=48, Depth=0.0009, Material='SatinAluminium', Bore=FrontR + 0.0004)
    Knurl(Kit, 'Lens.FocusGear', (BarrelStart + 0.040, 0.0, OpticalZ), Axis,
          FrontR + 0.0028, 0.018, Count=56, Depth=0.0010, Material='SatinAluminium', Bore=FrontR + 0.0004)
    Kit.Revolve('Lens.FrontRing', 'SatinAluminium',
                FrameAt((BarrelStart + LensLen - 0.007, 0.0, OpticalZ), Axis),
                Lathe([(FrontR + 0.0004, 0.0), (FrontR + 0.0016, 0.0),
                       (FrontR + 0.0016, 0.003), (FrontR + 0.0004, 0.003)]), 42)

    LensFrontX = BarrelStart + LensLen
    Kit.Cylinder('Lens.RearStop', 'MattPlastic',
                 FrameAt((LensFrontX - 0.0145, 0.0, OpticalZ), Axis), GlassBore - 0.0005, 0.0025, Segments=28)
    MeniscusElement(Kit, 'Lens.FrontGlass', (LensFrontX - 0.0110, 0.0, OpticalZ), Axis,
                    GlassBore - 0.0005, Edge=0.0034, Sag=0.0068)

    Kit.Note('CompactCine.PrimeLength, CompactCine.MicReach and CompactCine.MonitorPitch drive the cine prime, mic and monitor.')
    Kit.Weld('Base.Plate', 'Base.Plate.Rail*', 'Body.Shell', 'Body.TopPlate', 'Body.Bush_*',
             'Handle.PostFront', 'Handle.PostRear', 'Handle.Beam', 'Audio.Box', 'Audio.GainA.Stem',
             'Audio.GainB.Stem', 'Mic.Bridge', 'Mic.Clamp', 'Monitor.Neck', 'Monitor.Housing',
             'Lens.MountFlange')
    Kit.Weld('Mic.Barrel', 'Mic.Windscreen')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#               3 · PRODUCTION CINEMA CAMERA (8K BRAIN + 15MM RODS, FIZ MOTOR & CARBON MATTE BOX)
#------------------------------------------------------------------------------------------------------------------------

def BuildProductionCinemaCamera():
    """📝 Large-format 8K studio production cinema rig (RED V-RAPTOR [X] / ARRI ALEXA 35 commercial build):
       chamfered matte-black cinema brain with diagonal side intake gills over crimson heatsink fins, 1st-AC
       side OLED and jog wheel, micro V-Lock battery and wireless video whips, mounted on an 85 mm-standard
       15 mm LWS rod baseplate carrying a 50mm T1.3 master cine prime, rod-clamped wireless FIZ focus motor,
       CNC top handle, side operator monitor and a flared carbon-fibre matte box with hinged top French flag."""
    Kit = Part(
        'ProductionCinemaCamera',
        'Production Cinema Camera Rig',
        '8K large-format cinema brain · 15 mm carbon rods · 50mm T1.3 prime · wireless FIZ motor · flared carbon matte box · monitor',
        'Full 8K commercial production camera rig with 15 mm rods, FIZ motor, carbon matte box and monitor.')

    RodSpan = Kit.Parameter('ProdCine.RodSpan', 0.305, 0.250, 0.400, '15 mm LWS rod length')
    FlagTilt = Kit.Parameter('ProdCine.FlagTilt', 24.0, 5.0, 55.0, 'carbon French flag eyebrow angle (degrees)')
    LensLength = Kit.Parameter('ProdCine.LensLength', 0.106, 0.085, 0.145, 'master cine prime barrel length')

    RodsLen = RodSpan.Current
    Eyebrow = math.radians(FlagTilt.Current)
    PrimeLen = LensLength.Current

    #======================================================================================================================
    #  15 MM LWS BASEPLATE (85 MM OPTICAL STANDARD) AND TWIN CARBON SUPPORT RODS ON Z = 0
    #======================================================================================================================
    RodZ = 0.022
    RodSpread = 0.030
    RodR = 0.0075
    OpticalZ = RodZ + 0.085
    Kit.Block('Base.Dovetail', 'AnodizedBlack', FloorFrame((-0.008, 0.0, 0.0)),
              0.132, 0.086, 0.014, Round=0.005)
    Kit.Block('Base.Riser', 'AnodizedBlack', FloorFrame((-0.008, 0.0, 0.016)),
              0.092, 0.040, 0.0355, Round=0.004)
    RodClamp(Kit, 'Base.Clamp', -0.008, 0.096, RodZ, RodSpread, RodR + 0.0005,
             Rise=0.010, Drop=0.009, Width=0.024, Extra=('Base.Dovetail', 'Base.Riser'))
    RodStart = -0.095
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        Kit.Cylinder('Rods.Tube%s' % Tag, 'CarbonFibre',
                     FrameAt((RodStart, Sign * RodSpread, RodZ), (1.0, 0.0, 0.0)),
                     RodR, RodsLen, Segments=20)
        for EndTag, EndX in (('Rear', RodStart - 0.004), ('Front', RodStart + RodsLen)):
            Kit.Cylinder('Rods.Cap%s_%s' % (Tag, EndTag), 'SatinAluminium',
                         FrameAt((EndX, Sign * RodSpread, RodZ), (1.0, 0.0, 0.0)),
                         RodR, 0.004, Segments=20)
        Kit.Weld('Rods.Tube%s' % Tag, 'Rods.Cap%s_*' % Tag)

    #======================================================================================================================
    #  CHAMFERED 8K CINEMA BRAIN, CRIMSON GILL HEATSINK, AC PANEL & V-MOUNT BATTERY
    #======================================================================================================================
    BodyBottom = 0.052
    BodyH = 0.110
    BodyTop = BodyBottom + BodyH
    FrontX = 0.058
    BackX = -0.088
    HalfW = 0.055

    MidX = 0.5 * (BackX + FrontX)
    SpanX = FrontX - BackX
    Kit.Loft('Brain.Chassis', 'AnodizedBlack', FloorFrame((MidX, 0.0, BodyBottom)), [
        (RoundedRectangle(SpanX - 0.008, 2.0 * HalfW - 0.008, 0.006), 0.0),
        (RoundedRectangle(SpanX, 2.0 * HalfW, 0.008), 0.006),
        (RoundedRectangle(SpanX, 2.0 * HalfW, 0.008), BodyH - 0.010),
        (RoundedRectangle(SpanX - 0.012, 2.0 * HalfW - 0.008, 0.006), BodyH),
    ], ArcSegments=6)

    #-- Camera-left (+Y) sculpted gill intake with crimson heatsink & 1st-AC OLED control bay ------------------
    AcWall = WallFrame((-0.015, HalfW, BodyBottom + 0.055), (0.0, 1.0, 0.0))
    RecessedDoor(Kit, 'Brain.Chassis.VentBay', AcWall.ShiftedLocal((-0.032, 0.004, 0.0)),
                 0.038, 0.068, Wall=0.0035, Lip=0.0030, FrameMaterial='CameraShell', DoorMaterial='SignalRed')
    Vane = Kit.Block('Brain.Chassis.Vane', 'AnodizedBlack',
                     AcWall.ShiftedLocal((-0.032, -0.022, 0.0026)), 0.028, 0.0030, 0.0018)
    Kit.Linear(Vane, 7, AcWall.Direct((0.0, 1.0, 0.0)), 0.0075)

    RecessedDoor(Kit, 'Brain.Chassis.AcBay', AcWall.ShiftedLocal((0.024, 0.010, 0.0)),
                 0.050, 0.052, Wall=0.0035, Lip=0.0028, FrameMaterial='CameraShell', DoorMaterial='AnodizedBlack')
    Kit.Block('Brain.AcScreen', 'ScreenPanel', AcWall.ShiftedLocal((0.024, 0.018, 0.0032)),
              0.036, 0.022, 0.0014, Round=0.002)
    Knurl(Kit, 'Brain.JogWheel', AcWall.Place((0.034, -0.006, 0.0032)), AcWall.ZAxis,
          0.0068, 0.0042, Count=18, Depth=0.0005, Material='SatinAluminium')
    EscutcheonPorts(Kit, 'Brain.Sdi', AcWall, ((0.012, -0.034), (0.032, -0.034)))

    #-- Operator-right (-Y) CFexpress media door with red eject paddle -----------------------------------------
    RightWall = WallFrame((-0.015, -HalfW, BodyBottom + 0.055), (0.0, -1.0, 0.0))
    RecessedDoor(Kit, 'Brain.Chassis.MediaDoor', RightWall.ShiftedLocal((0.010, 0.004, 0.0)),
                 0.054, 0.064, FrameMaterial='CameraShell', DoorMaterial='MattPlastic')
    Kit.Block('Brain.MediaLatch', 'SignalRed', RightWall.ShiftedLocal((-0.026, 0.004, 0.0005)),
              0.009, 0.024, 0.0045, Round=0.002)

    #-- Rear micro V-Lock battery + twin wireless video stubby antennas ----------------------------------------
    Kit.Block('Battery.VPlate', 'CameraShell',
              WallFrame((BackX + 0.003, 0.0, BodyBottom + 0.052), (-1.0, 0.0, 0.0)),
              0.072, 0.084, 0.011, Round=0.005)
    Kit.Block('Battery.Cell', 'MattPlastic',
              WallFrame((BackX - 0.0085, 0.0, BodyBottom + 0.054), (-1.0, 0.0, 0.0)),
              0.076, 0.094, 0.044, Round=0.008)
    BatRear = WallFrame((BackX - 0.0525, -0.022, BodyBottom + 0.074), (-1.0, 0.0, 0.0))
    for Seg in range(4):
        Kit.Block('Battery.Cell.Gauge%d' % (Seg + 1), 'StatusLamp',
                  BatRear.ShiftedLocal((0.0, -Seg * 0.0065, -0.0008)),
                  0.009, 0.0036, 0.0022, Round=0.001)
    Kit.Block('Battery.Release', 'AnodizedBlue',
              FrameAt((BackX - 0.003, 0.0364, BodyBottom + 0.062), (0.0, 1.0, 0.0), (1.0, 0.0, 0.0)),
              0.006, 0.018, 0.005, Round=0.0015)
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        StubSpot = (BackX + 0.020, Sign * 0.034, BodyTop - 0.001)
        Kit.Cylinder('Brain.Sma%s' % Tag, 'TurnedBrass', FloorFrame(StubSpot), 0.0042, 0.0065, Segments=14)
        TaperCollar(Kit, 'Brain.Antenna%s' % Tag, (StubSpot[0], StubSpot[1], BodyTop + 0.0059),
                    Normalize((-0.18, 0.0, 0.98)), 0.0045, 0.0026, 0.054, 'MattPlastic', 0.0012, 14)

    #-- CNC NATO top handle and compact side-mounted 5.5-inch operator monitor ---------------------------------
    Kit.Block('Top.Rail', 'CameraShell', FloorFrame((-0.016, 0.0, BodyTop - 0.001)),
              0.112, 0.036, 0.008, Round=0.003)
    for Tag, PostX in (('Rear', -0.058), ('Front', 0.026)):
        Kit.Block('Top.Post%s' % Tag, 'AnodizedBlack', FloorFrame((PostX, 0.0, BodyTop + 0.006)),
                  0.018, 0.020, 0.042, Round=0.004)
    Kit.Cylinder('Top.HandleTube', 'CarbonFibre',
                 FrameAt((-0.072, 0.0, BodyTop + 0.046), (1.0, 0.0, 0.0)), 0.0110, 0.116, Segments=22)

    MonArmOrigin = (0.026, 0.008, BodyTop + 0.036)
    Kit.Cylinder('Monitor.Arm', 'AnodizedBlack', FrameAt(MonArmOrigin, (0.0, 1.0, 0.0)),
                 0.0075, 0.072, Segments=18)
    MonBase = (0.026, 0.076, BodyTop + 0.036)
    MonDir = Normalize((-0.82, 0.22, 0.53))
    MonFrame = FrameAt(MonBase, MonDir, Cross((0.0, 0.0, 1.0), MonDir))
    Kit.Block('Monitor.Body', 'AnodizedBlack', MonFrame.ShiftedLocal((0.0, 0.024, -0.004)),
              0.128, 0.080, 0.014, Round=0.005)
    Kit.Block('Monitor.Screen', 'ScreenPanel', MonFrame.ShiftedLocal((0.0, 0.024, 0.0104)),
              0.118, 0.070, 0.0015, Round=0.002)

    #======================================================================================================================
    #  50MM T1.3 MASTER CINE PRIME + WIRELESS FIZ FOCUS MOTOR + FLARED CARBON MATTE BOX
    #======================================================================================================================
    Axis = (1.0, 0.0, 0.0)
    Kit.Revolve('Lens.PlMount', 'BrushedSteel', FrameAt((FrontX - 0.002, 0.0, OpticalZ), Axis),
                Lathe([(0.030, 0.0), (0.042, 0.0), (0.042, 0.007), (0.030, 0.007)]), 40)
    Kit.Revolve('Lens.PlLock', 'SignalRed', FrameAt((FrontX + 0.0054, 0.0, OpticalZ), Axis),
                Lathe([(0.036, 0.0), (0.0445, 0.0), (0.0445, 0.007), (0.036, 0.007)]), 40)

    BarrelStart = FrontX + 0.0128
    LensR = 0.0475
    GlassBore = 0.0405
    Kit.Revolve('Lens.Barrel', 'AnodizedBlack', FrameAt((BarrelStart, 0.0, OpticalZ), Axis),
                RoundedLathe([
                    (0.031, 0.0), (0.043, 0.0), (LensR, 0.012), (LensR, PrimeLen),
                    (GlassBore, PrimeLen), (GlassBore, PrimeLen - 0.016), (0.031, PrimeLen - 0.016),
                ], 0.0018, Skip=(0, 4, 5, 6)), 44)
    Knurl(Kit, 'Lens.IrisGear', (BarrelStart + 0.020, 0.0, OpticalZ), Axis,
          LensR + 0.0026, 0.011, Count=54, Depth=0.0010, Material='SatinAluminium', Bore=LensR + 0.0004)
    FocusX = BarrelStart + 0.052
    Knurl(Kit, 'Lens.FocusGear', (FocusX, 0.0, OpticalZ), Axis,
          LensR + 0.0032, 0.020, Count=60, Depth=0.0011, Material='SatinAluminium', Bore=LensR + 0.0004)

    LensFrontX = BarrelStart + PrimeLen
    Kit.Cylinder('Lens.RearStop', 'MattPlastic',
                 FrameAt((LensFrontX - 0.0155, 0.0, OpticalZ), Axis), GlassBore - 0.0005, 0.0025, Segments=28)
    MeniscusElement(Kit, 'Lens.FrontGlass', (LensFrontX - 0.0120, 0.0, OpticalZ), Axis,
                    GlassBore - 0.0005, Edge=0.0036, Sag=0.0078)

    #-- Wireless FIZ focus motor clamped onto the right (-Y) 15 mm rod -----------------------------------------
    MotorX = FocusX - 0.016
    MotorY = -0.0680
    Kit.Block('Fiz.Foot', 'AnodizedBlack', FloorFrame((MotorX, -0.056, RodZ - 0.004)),
              0.016, 0.036, 0.012, Round=0.003)
    Kit.Block('Fiz.Arm', 'AnodizedBlack', FloorFrame((MotorX, MotorY, RodZ + 0.006)),
              0.016, 0.014, OpticalZ - (RodZ + 0.006) - 0.004, Round=0.003)
    Kit.Cylinder('Fiz.Body', 'AnodizedBlack', FrameAt((FocusX - 0.048, MotorY, OpticalZ), Axis),
                 0.0115, 0.047, Segments=22)
    Kit.Cylinder('Fiz.Shaft', 'BrushedSteel', FrameAt((FocusX - 0.004, MotorY, OpticalZ), Axis),
                 0.0045, 0.020, Segments=16)
    Kit.Cylinder('Fiz.Cap', 'AnodizedBlue', FrameAt((FocusX - 0.052, MotorY, OpticalZ), Axis),
                 0.0115, 0.0036, Segments=22)
    Knurl(Kit, 'Fiz.Pinion', (FocusX + 0.003, MotorY, OpticalZ), Axis,
          0.0135, 0.014, Count=24, Depth=0.0010, Material='BrushedSteel', Bore=0.0050)
    RodClamp(Kit, 'Fiz.Clamp', MotorX, 0.020, RodZ, RodSpread, RodR + 0.0005,
             Rise=0.009, Drop=0.0085, Width=0.020, Sides=(-1.0,), Bridge=False,
             Extra=('Fiz.Foot', 'Fiz.Arm', 'Fiz.Body', 'Fiz.Shaft'))

    #-- Flared carbon-fibre matte box on a bored front rod bracket + hinged top French flag -------------------
    MatteBackX = LensFrontX - 0.008
    Kit.Block('Matte.Riser', 'AnodizedBlack', FloorFrame((MatteBackX + 0.010, 0.0, RodZ + 0.006)),
              0.016, 0.026, (OpticalZ - 0.056) - (RodZ + 0.006) + 0.004, Round=0.003)

    StagePlane = FrameAt((MatteBackX, 0.0, OpticalZ), Axis, (0.0, 1.0, 0.0))
    Kit.Profile('Matte.Stage', 'AnodizedBlack', StagePlane,
                RoundedRectangle(0.132, 0.112, 0.010), 0.018,
                Inner=CircleLoop(LensR + 0.0006, 40))
    for OffsetX in (0.004, 0.011):
        Kit.Block('Matte.FilterTab_%d' % int(OffsetX * 1000), 'SatinAluminium',
                  FloorFrame((MatteBackX + OffsetX, 0.0, OpticalZ + 0.0564)),
                  0.004, 0.118, 0.006, Round=0.001)

    HoodStart = MatteBackX + 0.018
    WallT = 0.0045
    for Index, ((W0, H0), (W1, H1), Span) in enumerate((
        ((0.132, 0.112), (0.172, 0.126), 0.022),
        ((0.172, 0.126), (0.208, 0.140), 0.022),
    ), start=1):
        RingFrame = FrameAt((HoodStart + (Index - 1) * 0.022, 0.0, OpticalZ), Axis, (0.0, 1.0, 0.0))
        Kit.Profile('Matte.ShadeStep%d' % Index, 'CarbonFibre', RingFrame,
                    RoundedRectangle(W1, H1, 0.012), Span,
                    Inner=RoundedRectangle(W0 - 2.0 * WallT, H0 - 2.0 * WallT, 0.008))
    FrontLipPlane = FrameAt((HoodStart + 0.044, 0.0, OpticalZ), Axis, (0.0, 1.0, 0.0))
    Kit.Profile('Matte.FrontBezel', 'CarbonFibre', FrontLipPlane,
                RoundedRectangle(0.212, 0.144, 0.012), 0.008,
                Inner=RoundedRectangle(0.196, 0.128, 0.009))

    #-- Hinged carbon-fibre top French flag / eyebrow ----------------------------------------------------------
    FlagHinge = (HoodStart + 0.048, 0.0, OpticalZ + 0.0796)
    Kit.Cylinder('Matte.FlagRod', 'BrushedSteel',
                 FrameAt((FlagHinge[0], -0.068, FlagHinge[2]), (0.0, 1.0, 0.0)),
                 0.0026, 0.136, Segments=14)
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        Sleeve(Kit, 'Matte.FlagLug%s' % Tag, (FlagHinge[0], Sign * 0.048 - 0.007, FlagHinge[2]),
               (0.0, 1.0, 0.0), 0.0031, 0.0056, 0.014, 'AnodizedBlack', 0.0006, 14)
        Kit.Block('Matte.FlagNeck%s' % Tag, 'AnodizedBlack',
                  FloorFrame((FlagHinge[0], Sign * 0.048, OpticalZ + 0.070)),
                  0.007, 0.012, 0.0066, Round=0.001)
        Kit.Cylinder('Matte.FlagBarrel%s' % Tag, 'CarbonFibre',
                     FrameAt((FlagHinge[0], Sign * 0.022 - 0.008, FlagHinge[2]), (0.0, 1.0, 0.0)),
                     0.0068, 0.016, Segments=14)

    RodClamp(Kit, 'Matte.RodBracket', MatteBackX + 0.010, 0.020, RodZ, RodSpread, RodR + 0.0005,
             Rise=0.010, Drop=0.0085, Width=0.022,
             Extra=('Matte.Riser', 'Matte.Stage', 'Matte.ShadeStep1', 'Matte.ShadeStep2',
                    'Matte.FrontBezel', 'Matte.FlagNeckR', 'Matte.FlagNeckL',
                    'Matte.FlagLugR', 'Matte.FlagLugL'))

    FlagForward = (math.cos(Eyebrow), 0.0, -math.sin(Eyebrow))
    FlagNormal = (math.sin(Eyebrow), 0.0, math.cos(Eyebrow))
    FlagFrame = FrameAt(FlagHinge, FlagNormal, FlagForward)
    Kit.Profile('Matte.FrenchFlag', 'CarbonFibre', FlagFrame,
                Outline([(0.0062, -0.104), (0.072, -0.114), (0.072, 0.114), (0.0062, 0.104)], Round=0.006),
                0.0026)

    Kit.Note('ProdCine.RodSpan, ProdCine.FlagTilt and ProdCine.LensLength drive the 15 mm rods, eyebrow flag and prime.')
    Kit.Weld('Brain.Chassis', 'Brain.Sma*', 'Top.Rail', 'Top.Post*',
             'Top.HandleTube', 'Monitor.Arm', 'Monitor.Body', 'Lens.PlMount', 'Battery.VPlate')
    Kit.Weld('Matte.FlagRod', 'Matte.FlagBarrel*', 'Matte.FrenchFlag')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#              4 · MEDIUM-FORMAT STUDIO CAMERA (100MP TWO-TONE + 80MM F/1.9 & RECTANGULAR HOOD)
#------------------------------------------------------------------------------------------------------------------------

def BuildMediumFormatStudioCamera():
    """📝 100-megapixel commercial medium-format studio camera (Hasselblad X2D 100C / Phase One XF class):
       precision two-tone architecture pairing a milled dark-titanium MachinedAlloy top crown with a matte
       AnodizedBlack sensor body and tilted 100MP digital back, canted forward right-hand grip with top OLED
       sub-display and warm brass shutter release, and a wide 80mm f/1.9 leaf-shutter lens wearing a flared
       rectangular bayonet lens hood over a large curved convex front element."""
    Kit = Part(
        'MediumFormatStudioCamera',
        'Medium-Format Studio Camera',
        '100MP two-tone studio body · canted grip & shoulder OLED · brass shutter · tilted digital back · 80mm f/1.9 & rectangular hood',
        'Commercial 100MP medium-format studio camera with canted grip, digital back and 80mm f/1.9 lens.')

    FocusExt = Kit.Parameter('MedFormat.FocusExtension', 0.012, 0.000, 0.028, 'leaf-shutter focus throw')
    BackTilt = Kit.Parameter('MedFormat.BackTilt', 18.0, 0.0, 40.0, 'digital-back touchscreen tilt (degrees)')
    HoodDepth = Kit.Parameter('MedFormat.HoodDepth', 0.034, 0.020, 0.050, 'rectangular bayonet hood depth')

    Throw = FocusExt.Current
    Tilt = math.radians(BackTilt.Current)
    ShadeLen = HoodDepth.Current

    #-- Precision geared-head dovetail plate on z = 0 ----------------------------------------------------------
    BaseTop = 0.012
    ArcaBaseplate(Kit, 'Base.Plate', 0.0, 0.098, 0.058, BaseTop)

    #-- Central matte-black medium-format sensor chamber + canted ergonomic grip -------------------------------
    LowerH = 0.072
    CrownH = 0.020
    BodyTop = BaseTop + LowerH + CrownH
    OpticalZ = BaseTop + 0.048
    FrontX = 0.024
    BackX = -0.028

    MfFootprint = Outline([
        (BackX, -0.075),
        (-0.008, -0.078),
        (FrontX + 0.032, -0.074),
        (FrontX + 0.036, -0.058),
        (FrontX + 0.028, -0.048),
        (FrontX, -0.047),
        (FrontX, 0.072),
        (BackX, 0.072),
    ], Round=0.007)
    Kit.Profile('Body.Chamber', 'AnodizedBlack', FloorFrame((0.0, 0.0, BaseTop)), MfFootprint, LowerH)

    #-- Two-tone milled dark-titanium MachinedAlloy top deck & bevelled crown ----------------------------------
    CrownBase = BaseTop + LowerH
    Kit.Loft('Body.Crown', 'MachinedAlloy', FloorFrame((0.0, 0.0, CrownBase)), [
        (MfFootprint, 0.0),
        (Outline([
            (BackX + 0.004, -0.072),
            (-0.006, -0.075),
            (FrontX + 0.028, -0.071),
            (FrontX + 0.032, -0.058),
            (FrontX + 0.025, -0.048),
            (FrontX - 0.003, -0.047),
            (FrontX - 0.003, 0.069),
            (BackX + 0.004, 0.069),
        ], Round=0.006), CrownH),
    ], ArcSegments=6)

    #-- Sculpted grip rubber wrap, top OLED shoulder sub-display & warm brass shutter button -------------------
    MfGrip = Outline([
        (BackX + 0.004, -0.0762),
        (-0.008, -0.0794),
        (FrontX + 0.0332, -0.0752),
        (FrontX + 0.0374, -0.0580),
        (FrontX + 0.0292, -0.0472),
        (FrontX + 0.006, -0.0472),
        (FrontX + 0.006, -0.0600),
        (BackX + 0.004, -0.0600),
    ], Round=0.006)
    Kit.Profile('Body.Chamber.GripWrap', 'GripRubber', FloorFrame((0.0, 0.0, BaseTop + 0.006)),
                MfGrip, 0.050)

    #-- Flush top hot-shoe cap, top shoulder OLED status screen, pop-up mode dial & brass shutter --------------
    Kit.Block('Body.ShoeCap', 'AnodizedBlack', FloorFrame((-0.002, 0.0, BodyTop + 0.0004)),
              0.026, 0.022, 0.0035, Round=0.003)
    Kit.Block('Body.ShoulderOled', 'ScreenPanel', FloorFrame((0.010, -0.058, BodyTop + 0.0004)),
              0.020, 0.016, 0.0016, Round=0.002)
    Knurl(Kit, 'Body.ModeDial', (-0.015, -0.058, BodyTop + 0.0004), (0.0, 0.0, 1.0),
          0.0086, 0.0055, Count=24, Depth=0.0006, Material='AnodizedBlack')
    ReleaseAxis = Normalize((0.40, 0.0, 0.92))
    ReleaseSpot = (FrontX + 0.022, -0.059, BodyTop - 0.0005)
    Kit.Cylinder('Body.Crown.ShutterBezel', 'AnodizedBlack', FrameAt(ReleaseSpot, ReleaseAxis),
                 0.0074, 0.0032, Segments=20)
    Kit.Cylinder('Body.ShutterRelease', 'TurnedBrass',
                 FrameAt(Add(ReleaseSpot, Scale(ReleaseAxis, 0.0036)), ReleaseAxis),
                 0.0054, 0.0030, Segments=20)
    Kit.Cylinder('Body.Chamber.FrontScroll', 'MachinedAlloy',
                 FloorFrame((FrontX + 0.030, -0.059, BaseTop + 0.062)), 0.0086, 0.0040, Segments=24)

    #-- Camera-left (+Y) CFexpress Type B milled door, flash-sync escutcheon & strap lug -----------------------
    LeftWall = WallFrame((-0.002, 0.072, BaseTop + 0.038), (0.0, 1.0, 0.0))
    RecessedDoor(Kit, 'Body.Chamber.CardBay', LeftWall.ShiftedLocal((-0.002, -0.004, 0.0)),
                 0.034, 0.046, FrameMaterial='MachinedAlloy', DoorMaterial='AnodizedBlack')
    EscutcheonPorts(Kit, 'Body.Sync', LeftWall, ((0.012, 0.028),), OuterR=0.0052, Reach=0.0050)
    for Sign, Tag in ((-1.0, 'R'), (1.0, 'L')):
        LugY = -0.074 if Sign < 0.0 else 0.070
        Sleeve(Kit, 'Body.Lug%s' % Tag, (-0.002, LugY, CrownBase + 0.006), (0.0, Sign, 0.0),
               0.0025, 0.0058, 0.0055, 'MachinedAlloy', 0.0006, 16)

    #-- Stepped 100MP digital back + tilted 3.6-inch rear touch display ----------------------------------------
    Kit.Block('Back.Module', 'AnodizedBlack',
              WallFrame((BackX + 0.002, 0.004, BaseTop + 0.046), (-1.0, 0.0, 0.0)),
              0.092, 0.078, 0.014, Round=0.006)
    BackHinge = (BackX - 0.013, 0.004, BaseTop + 0.078)
    BackNormal = (-math.cos(Tilt), 0.0, math.sin(Tilt))
    BackFrame = FrameAt(BackHinge, BackNormal, (0.0, -1.0, 0.0))
    Kit.Cylinder('Back.Hinge', 'AnodizedBlack',
                 FrameAt((BackX - 0.0125, -0.028, BaseTop + 0.078), (0.0, 1.0, 0.0)),
                 0.0032, 0.064, Segments=16)
    Kit.Block('Back.DisplayFrame', 'MachinedAlloy', BackFrame.ShiftedLocal((0.0, -0.032, 0.0005)),
              0.082, 0.062, 0.0045, Round=0.004)
    Kit.Block('Back.Screen', 'ScreenPanel', BackFrame.ShiftedLocal((0.0, -0.032, 0.0054)),
              0.076, 0.056, 0.0014, Round=0.002)

    MfThumb = WallFrame((BackX, -0.055, BaseTop + 0.052), (-1.0, 0.0, 0.0))
    Kit.Cylinder('Body.Crown.AeLock', 'AnodizedBlack',
                 MfThumb.ShiftedLocal((0.0, 0.024, -0.001)), 0.0040, 0.0026, Segments=16)
    Kit.Cylinder('Body.Chamber.MenuBtn', 'MachinedAlloy',
                 MfThumb.ShiftedLocal((0.0, 0.004, -0.001)), 0.0040, 0.0026, Segments=16)

    #======================================================================================================================
    #  80MM F/1.9 LEAF-SHUTTER MEDIUM-FORMAT LENS + WIDE CONVEX OPTIC + RECTANGULAR BAYONET HOOD
    #======================================================================================================================
    Axis = (1.0, 0.0, 0.0)
    Kit.Revolve('Lens.Bayonet', 'BrushedSteel', FrameAt((FrontX - 0.002, 0.0, OpticalZ), Axis),
                Lathe([(0.031, 0.0), (0.0415, 0.0), (0.0415, 0.0060), (0.031, 0.0060)]), 42)
    Kit.Cylinder('Lens.ReleasePin', 'TurnedBrass',
                 FrameAt((FrontX + 0.0004, 0.0470, OpticalZ - 0.012), Axis), 0.0048, 0.0040, Segments=16)

    BarrelStart = FrontX + 0.0044
    BarrelLen = 0.078 + Throw
    OuterR = 0.0445
    GlassBore = 0.0375
    Kit.Revolve('Lens.Barrel', 'AnodizedBlack', FrameAt((BarrelStart, 0.0, OpticalZ), Axis),
                RoundedLathe([
                    (0.032, 0.0), (0.0415, 0.0), (OuterR, 0.010), (OuterR, BarrelLen),
                    (GlassBore, BarrelLen), (GlassBore, BarrelLen - 0.015), (0.032, BarrelLen - 0.015),
                ], 0.0018, Skip=(0, 4, 5, 6)), 44)
    Kit.Revolve('Lens.Barrel.DofScale', 'MachinedAlloy',
                FrameAt((BarrelStart + 0.014, 0.0, OpticalZ), Axis),
                Lathe([(OuterR - 0.0003, 0.0), (OuterR + 0.0012, 0.0),
                       (OuterR + 0.0012, 0.009), (OuterR - 0.0003, 0.009)]), 44)
    Knurl(Kit, 'Lens.FocusCollar', (BarrelStart + 0.028 + 0.5 * Throw, 0.0, OpticalZ), Axis,
          OuterR + 0.0018, 0.028, Count=64, Depth=0.0007, Material='GripRubber', Bore=OuterR + 0.0004)

    LensFrontX = BarrelStart + BarrelLen
    Kit.Cylinder('Lens.RearStop', 'MattPlastic',
                 FrameAt((LensFrontX - 0.0145, 0.0, OpticalZ), Axis), GlassBore - 0.0005, 0.0025, Segments=30)
    MeniscusElement(Kit, 'Lens.FrontGlass', (LensFrontX - 0.0110, 0.0, OpticalZ), Axis,
                    GlassBore - 0.0005, Edge=0.0036, Sag=0.0076)

    #-- Flared rectangular bayonet lens hood (signature medium-format studio look) -----------------------------
    HoodPlane = FrameAt((LensFrontX - 0.003, 0.0, OpticalZ), Axis, (0.0, 1.0, 0.0))
    Kit.Profile('Hood.BayonetBase', 'AnodizedBlack', HoodPlane,
                RoundedRectangle(0.096, 0.088, 0.036), 0.012,
                Inner=CircleLoop(OuterR + 0.0005, 42))
    Kit.Profile('Hood.MidStep', 'AnodizedBlack', HoodPlane.ShiftedLocal((0.0, 0.0, 0.012)),
                RoundedRectangle(0.106, 0.090, 0.020), ShadeLen * 0.50,
                Inner=RoundedRectangle(0.090, 0.080, 0.024))
    Kit.Profile('Hood.FrontShade', 'AnodizedBlack',
                HoodPlane.ShiftedLocal((0.0, 0.0, 0.012 + ShadeLen * 0.50)),
                RoundedRectangle(0.112, 0.094, 0.016), ShadeLen * 0.50,
                Inner=RoundedRectangle(0.100, 0.082, 0.014))
    Kit.Profile('Hood.SilverRim', 'MachinedAlloy',
                HoodPlane.ShiftedLocal((0.0, 0.0, 0.012 + ShadeLen + 0.0004)),
                RoundedRectangle(0.112, 0.094, 0.016), 0.0020,
                Inner=RoundedRectangle(0.102, 0.084, 0.014))

    Kit.Note('MedFormat.FocusExtension, MedFormat.BackTilt and MedFormat.HoodDepth drive the focus barrel, back screen and hood.')
    Kit.Weld('Base.Plate', 'Base.Plate.Rail*', 'Body.Chamber', 'Body.Crown',
             'Body.Lug*', 'Back.Module', 'Back.Hinge', 'Back.DisplayFrame', 'Lens.Bayonet')
    Kit.Weld('Hood.BayonetBase', 'Hood.MidStep', 'Hood.FrontShade')
    return Kit

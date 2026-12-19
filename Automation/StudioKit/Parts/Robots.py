#==========================================================================================================================================
#                                                            ROBOTS.PY
#==========================================================================================================================================
# 🧩 The automotive robots: a rollover wash gantry, a wheel-change AGV, a rail-mounted paint arm, a humanoid
#    engine technician and a spot-welding arm on its pedestal.
#
#    Two things separate a robot from the rest of the kit. The first is that it MOVES, so every one of these
#    is built on a declared rig — `Kit.Joint` names a link, `with Kit.On(...)` says which bodies ride it, and
#    `Kit.Motion` keyframes a clip. The bodies are still authored standing still, in the one pose the CAD
#    document and the previews show; the clip is a second reading of the same geometry.
#
#    The second is that a robot is nothing without what it is bolted to. A paint arm hanging in space is a
#    render; a paint arm on a seventh-axis rail with its dress pack running back to the riser is a cell. So
#    each of these carries the fixture its job actually needs — a portal that straddles the bay, a rail, an
#    AGV deck, a pedestal — and the fixture is part of the part.
#
#    Every end effector lands on the same ISO 9409-1 tool flange through the same robotic tool changer, which
#    is what makes them changeable: the gun, the bell, the wheel handler and the technician's driver all
#    present one 63 mm bolt circle, two air ports and a locating cone.

import math

from Assembly import Part, RoundedRectangle, SpinAbout, TorusProfile
from Geometry import (Add, CircleLoop, FloorFrame, FrameAt, Length, Normalize, PolygonLoop, Scale,
                      Subtract)
from Parts.Common import Beam, Castor, Lathe, Outline, Section, Sleeve

Slip = 0.0004        # the clearance a pinned or bored fit actually has
Shell = 0.0520       # how far a bored hub stands proud of the knuckle it turns on
Clear = 0.0220       # how far a casting stays off a joint that belongs to the other link
Flange = 0.0630      # ISO 9409-1-50-4-M6 bolt circle: the interface every tool in this file lands on
Spin = 7200.0        # travel allowed on a joint that only turns — a brush, a bell, a socket


#------------------------------------------------------------------------------------------------------------------------
#                                                    FRAMES AND FASTENINGS
#------------------------------------------------------------------------------------------------------------------------


def Spindle(Spot, Axis, Hint=None):
    """📝 A frame whose +z runs along `Axis`, with an x-hint that is never parallel to it.

       Robot joints point in every direction, and `FrameAt` quietly falls back when the hint it is handed
       lies along the sweep. One wrong hint is a barrel rotated 90° about its own axis, which is invisible
       until the bolt circle on its face no longer lines up with the tool."""
    if Hint is None:
        Hint = (0.0, 0.0, 1.0) if abs(Normalize(Axis)[2]) < 0.9 else (1.0, 0.0, 0.0)
    return FrameAt(Spot, Axis, Hint)


def Barrel(Target, Caption, Material, Centre, Axis, Radius, Width, Bore=None, Segments=28):
    """A housing centred on its own axis — the cylinder a robot joint actually turns in."""
    Base = Add(Centre, Scale(Normalize(Axis), -0.5 * Width))
    return Target.Cylinder(Caption, Material, Spindle(Base, Axis), Radius, Width, Bore, Segments=Segments)


def Shaft(Target, Caption, Material, Start, Axis, Radius, Length_, Bore=None, Segments=20):
    return Target.Cylinder(Caption, Material, Spindle(Start, Axis), Radius, Length_, Bore,
                           Segments=Segments)


def Slab(Target, Caption, Material, Centre, Width, Depth, Height, Round=0.0, Hint=(1.0, 0.0, 0.0)):
    """A block centred on `Centre` in all three axes — the plates, pads and cabinets."""
    Frame_ = FrameAt((Centre[0], Centre[1], Centre[2] - 0.5 * Height), (0.0, 0.0, 1.0), Hint)
    return Target.Block(Caption, Material, Frame_, Width, Depth, Height, Round)


def Casting(Target, Caption, Material, Start, End, Near, Far, Round=0.0200, Hint=(0.0, 0.0, 1.0),
            Waist=None):
    """📝 The tapered box casting a robot limb is: run from one joint centre to the next, deep at the root
       and narrow at the wrist. `Near` and `Far` are the section sizes (along `Hint`, then across it).

       An arm drawn as a constant-section tube reads as plumbing. The taper is not styling — it is where the
       bending moment goes, and it is the single cue that says this casting carries a payload."""
    Run = Subtract(End, Start)
    Span = Length(Run)
    Sections = [(RoundedRectangle(Near[0], Near[1], min(Round, 0.45 * min(Near))), 0.0)]
    if Waist is not None:
        Fraction, Across, Through = Waist
        Sections.append((RoundedRectangle(Across, Through, min(Round, 0.45 * min(Across, Through))),
                         Span * Fraction))
    Sections.append((RoundedRectangle(Far[0], Far[1], min(Round, 0.45 * min(Far))), Span))
    return Target.Loft(Caption, Material, FrameAt(Start, Run, Hint), Sections, ArcSegments=4)


def Limb(Start, End, Near, Far, Radius=0.0, Tail=0.0):
    """📝 Where a limb casting may begin and end so that it clears the joints at both ends.

       This is the rule that took an afternoon of audit output to learn. The knuckle at the far end of a
       link belongs to the NEXT link, and its bored hub stands `Shell` proud of it; a casting drawn from
       joint centre to joint centre therefore shares solid volume with the two bodies it is supposed to
       pivot against. Keep off by the knuckle radius and the fit is a fit."""
    Run = Normalize(Subtract(End, Start))
    return (Add(Start, Scale(Run, Tail)), Add(End, Scale(Run, -(Radius + Shell + Clear))), Near, Far)


def Knuckle(Target, Caption, Material, Centre, Axis, Radius, Width, Segments=26):
    """Parent half of a revolute joint: the barrel the child link turns on."""
    return Barrel(Target, Caption, Material, Centre, Axis, Radius, Width, Segments=Segments)


def Hub(Target, Caption, Material, Centre, Axis, Radius, Width, Segments=26):
    """Child half of that joint: a ring bored over the knuckle, proud of it and wider than it."""
    return Barrel(Target, Caption, Material, Centre, Axis, Radius + Shell, Width + 0.0560,
                  Radius + Slip, Segments)


def BoltRing(Target, Caption, Material, Spot, Axis, Circle, Count, Head=0.0075, Thick=0.0055):
    """A ring of cap screws standing proud of a face — what a flanged joint is actually held together by."""
    Unit = Normalize(Axis)
    Seat = Spindle(Add(Spot, Scale(Unit, -0.0004)), Unit)
    One = Target.Prism(Caption, Material, Seat.ShiftedLocal((Circle, 0.0, 0.0)), Head, 6, Thick)
    return Target.Radial(One, Count, Spot, Unit)


def ToolChanger(Target, Caption, Spot, Axis, Radius=0.0520, Master='RobotGraphite',
                Tool='SatinAluminium'):
    """📝 The robotic tool changer every end effector in this file hangs off.

       A master plate on the robot, a tool plate on the gripper, a locating cone through the middle of both
       and two air ports on the rim: that is the whole reason a cell can run a weld gun in the morning and a
       sealant nozzle in the afternoon. Modelling it is what makes 'changeable end effector' true of the
       geometry rather than of the caption — the same circle turns up under all five machines.

       The two plates meet face to face and are NOT welded to each other, because the joint between them is
       the one joint on the robot that is meant to come apart.

       Returns the point where the tool side ends, which is where the tool itself starts."""
    Unit = Normalize(Axis)
    Target.Cylinder(Caption, Master, Spindle(Spot, Unit), Radius, 0.0260, Inner=0.0182, Segments=26)
    Target.Revolve('%s.Cone' % Caption, Master, Spindle(Add(Spot, Scale(Unit, 0.0040)), Unit),
                   Lathe([(0.0000, 0.0000), (0.0178, 0.0000), (0.0178, 0.0300), (0.0105, 0.0440),
                          (0.0000, 0.0440)]), 20)
    BoltRing(Target, '%s.Screw' % Caption, 'BrushedSteel', Spot, Scale(Unit, -1.0), 0.5 * Flange, 4)
    Port = Target.Cylinder('%s.Port' % Caption, 'TurnedBrass',
                           Spindle(Add(Spot, Scale(Unit, 0.0040)), Unit).ShiftedLocal(
                               (Radius, 0.0, 0.0)), 0.0060, 0.0180, Segments=12)
    Target.Radial(Port, 2, Spot, Unit)
    Face = Add(Spot, Scale(Unit, 0.0260))
    Target.Cylinder('%s.Plate' % Caption, Tool, Spindle(Face, Unit), Radius, 0.0240, Inner=0.0186,
                    Segments=26)
    return Add(Spot, Scale(Unit, 0.0500))


def Beacon(Target, Caption, Spot, Height=0.1400, Radius=0.0380):
    """The stack light every guarded machine carries, because a robot that can move has to say so."""
    Target.Cylinder(Caption, 'RobotGraphite', FloorFrame(Spot), Radius + 0.0070, 0.0260, Segments=20)
    Target.Cylinder('%s.Lens' % Caption, 'StatusLamp',
                    FloorFrame((Spot[0], Spot[1], Spot[2] + 0.0260)), Radius, Height, Segments=20)
    Target.Revolve('%s.Dome' % Caption, 'RobotGraphite',
                   FloorFrame((Spot[0], Spot[1], Spot[2] + 0.0260 + Height)),
                   Lathe([(0.0000, 0.0000), (Radius, 0.0000), (Radius * 0.74, Radius * 0.52),
                          (0.0000, Radius * 0.72)]), 20)


def LaserScanner(Target, Caption, Spot, Facing, Size=0.0760):
    """A safety scanner: the black drum on a corner that stops the machine when a foot crosses its field."""
    Unit = Normalize(Facing)
    Target.Block(Caption, 'RobotGraphite', FrameAt((Spot[0], Spot[1], Spot[2] - 0.5 * Size),
                                                   (0.0, 0.0, 1.0), Unit), Size, Size, Size, 0.0120)
    Target.Cylinder('%s.Window' % Caption, 'SensorGlass',
                    Spindle(Add(Spot, Scale(Unit, 0.5 * Size - 0.0130)), Unit),
                    0.5 * Size - 0.0060, 0.0190, Segments=18)


def Conduit(Target, Caption, Points, Radius=0.0240, Material='DressPack', Rings=7):
    """📝 A dress pack: the corrugated conduit that carries power, air and signal out to the tool.

       Every real arm has one, and leaving it off is the quickest way to make a robot look like a toy. The
       corrugation is a handful of rings threaded onto the hose rather than a texture, so it survives being
       looked at closely and costs about two hundred triangles."""
    Target.Pipe(Caption, Material, Points, Radius, 12)
    Count = max(2, Rings)
    for Index in range(Count):
        Where = (len(Points) - 1) * (Index + 0.5) / Count
        Slot = min(int(Where), len(Points) - 2)
        Blend = Where - Slot
        Centre = Add(Points[Slot], Scale(Subtract(Points[Slot + 1], Points[Slot]), Blend))
        Axis = Subtract(Points[Slot + 1], Points[Slot])
        Target.Revolve('%s.Ring%d' % (Caption, Index + 1), Material, Spindle(Centre, Axis),
                       TorusProfile(Radius + 0.0020, 0.0050, 0.0, 10), 12)


def Bristles(Target, Caption, Material, Centre, Axis, Hub_, Reach, Length_, Rows=9, Count=13,
             Thick=0.0100, Gap=0.0160):
    """📝 A wash brush: bands of cloth strips threaded onto a hub, each band a live circular array.

       The first try was one array of long flaps down the whole barrel, and it came out a paddle wheel —
       sixteen sails two and a half metres long. What a wash brush actually is, is short strips in rings,
       and each ring clocked off its neighbour; the eye reads the break between the rings as cloth and the
       missing break as a moulding. So the barrel is divided into `Rows` bands, and every band is turned
       against the last."""
    Unit = Normalize(Axis)
    Band = (Length_ - Gap * (Rows - 1)) / Rows
    Start = Add(Centre, Scale(Unit, -0.5 * Length_))
    Reference = (0.0, 0.0, 1.0) if abs(Unit[2]) < 0.9 else (1.0, 0.0, 0.0)
    for Row in range(Rows):
        Phase = (math.pi / Count) * (Row % 2) + 0.21 * Row
        Hint = SpinAbout(Reference, (0.0, 0.0, 0.0), Unit, Phase)
        Seat = Spindle(Add(Start, Scale(Unit, Row * (Band + Gap))), Unit, Hint)
        Flap = Target.Profile('%s.Flap%d' % (Caption, Row + 1), Material, Seat,
                              PolygonLoop([(Hub_ - 0.0060, -0.5 * Thick), (Reach, -0.5 * Thick * 0.40),
                                           (Reach, 0.5 * Thick * 0.40), (Hub_ - 0.0060, 0.5 * Thick)]),
                              Band)
        Target.Radial(Flap, Count, Centre, Unit)


#------------------------------------------------------------------------------------------------------------------------
#                                                      1 · WASH GANTRY
#------------------------------------------------------------------------------------------------------------------------
# 📝 A rollover wash: the car stands still and the machine drives over it. Everything about the shape comes
#    from that — the portal has to clear a roof box, the wheels have to run on floor rails long enough to
#    pass the whole car, and the two side brushes have to come in behind the bumpers and out again.
#
#    The portal is 800 mm deep because the three brushes cannot share a station: the top brush sweeps a
#    900 mm circle at the front of the frame, the side brushes sweep 800 mm circles behind it, and the
#    dryer slot runs between them. Draw a slim portal and the brushes eat each other.

RailTop = 0.0900     # top of the running rail: what the bogie wheels stand on
Gauge = 1.7000       # half the rail gauge — the bay is 3.4 m between the columns
Deep = 0.8000        # depth of the portal frame, front face to back face
TopStation = 0.2200  # where the top brush turns, in portal depth
SideStation = -0.3000  # where the two side brushes turn


def WashRails(Kit, Reach=2.6000):
    """The floor the gantry runs on: two rails on cross sleepers, with end stops and a cable trough."""
    Sleeper = Kit.Profile('Sleeper', 'GalvanisedSteel',
                          Section((-Reach + 0.4000, -Gauge - 0.5000, 0.0200), (0.0, 1.0, 0.0)),
                          RoundedRectangle(0.0400, 0.2200, 0.0060), 2.0 * Gauge + 1.0000, ArcSegments=3)
    Kit.Linear(Sleeper, 5, (1.0, 0.0, 0.0), (2.0 * Reach - 0.8000) / 4.0)

    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Caption = 'Rail%s' % Side
        Beam(Kit, Caption, 'BrushedSteel', (-Reach, Sign * Gauge, RailTop - 0.0250),
             (1.0, 0.0, 0.0), 2.0 * Reach, 0.0620, 0.0500, 0.0040)
        for End, Where in (('Near', -Reach + 0.0700), ('Far', Reach - 0.0700)):
            Slab(Kit, '%s.Stop%s' % (Caption, End), 'SignalRed',
                 (Where, Sign * Gauge, RailTop + 0.0380), 0.1000, 0.1200, 0.1100, 0.0100)

    #-- the energy chain lies in a trough that stands on the sleepers beside the right-hand rail -------
    Kit.Profile('Trough', 'GalvanisedSteel', Section((-Reach, Gauge + 0.3400, 0.0400), (1.0, 0.0, 0.0)),
                Outline([(0.0000, -0.1100), (0.1400, -0.1100), (0.1400, 0.1100), (0.0000, 0.1100)], 0.0120),
                2.0 * Reach, Inner=Outline([(0.0040, -0.0960), (0.1400, -0.0960),
                                            (0.1400, 0.0960), (0.0040, 0.0960)], 0.0080), ArcSegments=4)
    Chain = Kit.Profile('Trough.Chain', 'DressPack',
                        Section((-Reach + 0.3000, Gauge + 0.3400, 0.0750), (1.0, 0.0, 0.0)),
                        RoundedRectangle(0.0620, 0.0840, 0.0100), 0.0700, ArcSegments=3)
    Kit.Linear(Chain, 22, (1.0, 0.0, 0.0), 0.0900)


def WashBogie(Kit, Caption, Sign):
    """A running gear: a welded frame, two flanged wheels in their bearings, and the drive gearbox."""
    Kit.Profile(Caption, 'RobotGraphite',
                Section((-0.4200, Sign * Gauge, 0.3250), (1.0, 0.0, 0.0)),
                Outline([(-0.0900, -0.1700), (0.0900, -0.1700), (0.0900, 0.1700), (-0.0900, 0.1700)],
                        0.0160), 0.8400, ArcSegments=4)
    for End, Where in (('Near', -0.2800), ('Far', 0.2800)):
        Centre = (Where, Sign * Gauge, RailTop + 0.0750)
        Shaft(Kit, '%s.Axle%s' % (Caption, End), 'BrushedSteel',
              (Where, Sign * Gauge - 0.1400, RailTop + 0.0750), (0.0, 1.0, 0.0), 0.0200, 0.2800)
        Barrel(Kit, '%s.Wheel%s' % (Caption, End), 'BrushedSteel', Centre, (0.0, 1.0, 0.0),
               0.0750, 0.0600, 0.0200 + Slip)
        Barrel(Kit, '%s.Wheel%s.Flange' % (Caption, End), 'BrushedSteel',
               Add(Centre, (0.0, 0.0380, 0.0)), (0.0, 1.0, 0.0), 0.0900, 0.0140, 0.0200 + Slip)
        for Hand in (-1.0, 1.0):
            Barrel(Kit, '%s.Bearing%s%s' % (Caption, End, 'Right' if Hand > 0 else 'Left'),
                   'RobotGraphite', (Where, Sign * Gauge + Hand * 0.0850, RailTop + 0.0750),
                   (0.0, 1.0, 0.0), 0.0760, 0.0500, 0.0204, 22)
    Barrel(Kit, '%s.Drive' % Caption, 'RobotGraphite', (0.0000, Sign * (Gauge + 0.1900), RailTop + 0.1500),
           (0.0, 1.0, 0.0), 0.0820, 0.1800, Segments=22)
    Slab(Kit, '%s.Drive.Mount' % Caption, 'RobotGraphite',
         (0.0000, Sign * (Gauge + 0.1900), 0.3500), 0.2000, 0.2400, 0.0400, 0.0080)


def WashColumn(Kit, Caption, Sign, Top):
    """A portal leg: a hollow welded column, the guide the top-brush carriage rides, and a kick plate."""
    Beam(Kit, Caption, 'RobotWhite', (0.0, Sign * Gauge, 0.4150), (0.0, 0.0, 1.0), Top - 0.4150,
         0.3400, Deep, 0.0300, 0.0070)
    Slab(Kit, '%s.Cap' % Caption, 'RobotWhite', (0.0, Sign * Gauge, Top - 0.0080), Deep, 0.3400, 0.0160,
         0.0300)
    Slab(Kit, '%s.Skirt' % Caption, 'HazardStripe', (0.0, Sign * Gauge, 0.5400), Deep + 0.0200, 0.3600,
         0.2400, 0.0300)
    #   The guide stands proud of the inner face of the leg, because the carriage has to get round it.
    Kit.Profile('%s.Guide' % Caption, 'BrushedSteel',
                Section((TopStation, Sign * (Gauge - 0.1700), 0.6600), (0.0, 0.0, 1.0)),
                PolygonLoop([(-0.0520, 0.0000), (0.0520, 0.0000), (0.0520, -Sign * 0.0450),
                             (-0.0520, -Sign * 0.0450)]), Top - 0.8600)


def WashLift(Kit, Caption, Sign):
    """📝 The carriage the top brush hangs in: a C-shoe round the column guide, the brush bearing, and the
       drive on top of it.

       The shoe is a C and not a bored sleeve on purpose. A sleeve has to be threaded on over the end of
       the rail, which is fine in a drawing and impossible in a wash bay — and modelling it as one left the
       shoe and the guide sharing their back wall, which the auditor reads (correctly) as two parts in the
       same place. A C-section comes at the guide from the front, holds it on three faces and touches the
       column on none."""
    Face = Sign * (Gauge - 0.1700)
    Toward = -Sign                                                   # from the column face into the bay
    Kit.Profile('%s.Shoe' % Caption, 'RobotGraphite',
                Section((TopStation, Face, 2.3200), (0.0, 0.0, 1.0)),
                PolygonLoop([(-0.0880, 0.0000), (-0.0528, 0.0000), (-0.0528, Toward * 0.0454),
                             (0.0528, Toward * 0.0454), (0.0528, 0.0000), (0.0880, 0.0000),
                             (0.0880, Toward * 0.1050), (-0.0880, Toward * 0.1050)]), 0.2600)
    Slab(Kit, Caption, 'RobotGraphite', (TopStation, Face + Toward * 0.1900, 2.4500), 0.2000, 0.1800,
         0.2600, 0.0200)
    Barrel(Kit, '%s.Bearing' % Caption, 'SatinAluminium', (TopStation, Face + Toward * 0.2700, 2.4500),
           (0.0, 1.0, 0.0), 0.0820, 0.1400, 0.0324)


def BuildCarWashGantry():
    """📝 A rollover wash gantry: the portal drives over a parked car on floor rails while the top brush
       comes down onto the roof and the two side brushes close in on the flanks."""
    Kit = Part(
        'CarWashGantry',
        'Car Wash Gantry Robot',
        'Rollover wash portal · 3.4 m clear bay · travelling top brush and two closing side brushes · '
        'rail-borne 5.2 m track · spray arch and dryer slot',
        'Automatic rollover car wash: a travelling portal with three driven brushes and a spray arch.')

    Top = Kit.Parameter('Gantry.Height', 3.050, 2.600, 3.600, 'clear height under the portal beam')
    Travel = Kit.Parameter('Gantry.Travel', 1.900, 0.800, 2.200, 'how far the portal runs either way')
    Brush = Kit.Parameter('Brush.Reach', 0.450, 0.320, 0.560, 'cloth flap radius on the top brush')

    Height = Top.Current
    Crown = Height + 0.1700                                      # centre of the head beam
    TopAxis = 2.4500                                             # the top brush at rest
    SideAxis = (-0.3000, 1.1200)                                 # side brush station and half-spacing

    WashRails(Kit)

    Kit.Joint('Gantry', (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), Kind='Prismatic',
              Limits=(-Travel.Current, Travel.Current), Note='portal travel along the bay')
    Kit.Joint('TopLift', (TopStation, 0.0, TopAxis), (0.0, 0.0, 1.0), 'Gantry', 'Prismatic',
              (-1.8000, 0.0500), 'top brush carriage, down onto the roof')
    Kit.Joint('TopBrush', (TopStation, 0.0, TopAxis), (0.0, 1.0, 0.0), 'TopLift', 'Revolute',
              (-Spin, Spin), 'top brush rotation')
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Joint('%sCarriage' % Side, (SideAxis[0], Sign * SideAxis[1], Height), (0.0, -Sign, 0.0),
                  'Gantry', 'Prismatic', (-0.1000, 0.8000), 'side brush traverse, inwards positive')
        Kit.Joint('%sBrush' % Side, (SideAxis[0], Sign * SideAxis[1], Height), (0.0, 0.0, 1.0),
                  '%sCarriage' % Side, 'Revolute', (-Spin, Spin), 'side brush rotation')

    with Kit.On('Gantry'):
        for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
            WashBogie(Kit, 'Bogie%s' % Side, Sign)
            WashColumn(Kit, 'Column%s' % Side, Sign, Height)

        #-- the head beam sits on the two legs; everything overhead hangs off it -------------------------
        Beam(Kit, 'HeadBeam', 'RobotWhite', (0.0, -Gauge - 0.1700, Crown), (0.0, 1.0, 0.0),
             2.0 * Gauge + 0.3400, Deep, 0.3400, 0.0300, 0.0070)
        Beam(Kit, 'HeadBeam.Way', 'BrushedSteel', (SideStation, -Gauge + 0.2200, Height - 0.0200),
             (0.0, 1.0, 0.0), 2.0 * Gauge - 0.4400, 0.1600, 0.0520, 0.0060)
        Slab(Kit, 'HeadBeam.Fascia', 'RobotYellow', (Deep * 0.5 - 0.0120, 0.0, Crown), 0.0260, 2.6000,
             0.3000, 0.0400)
        Beacon(Kit, 'HeadBeam.Beacon', (0.0600, -Gauge + 0.1000, Crown + 0.1700))

        #   The arch lies flat against the front of the portal, because that is the only plane on this
        #   machine no brush sweeps. Its saddles are bored to the pipe and welded to the legs.
        Front = Deep * 0.5 + 0.0360
        ArchPoints = [(Front, -Gauge, 0.6000), (Front, -Gauge, Crown - 0.2000),
                      (Front, -Gauge + 0.2000, Crown), (Front, Gauge - 0.2000, Crown),
                      (Front, Gauge, Crown - 0.2000), (Front, Gauge, 0.6000)]
        Kit.Pipe('SprayArch', 'SatinAluminium', ArchPoints, 0.0260, 14)
        Nozzle = Kit.Cylinder('SprayArch.Jet', 'MattPlastic',
                              Spindle((Front, -1.2000, Crown - 0.0220), (0.0, 0.0, -1.0)),
                              0.0120, 0.0440, Segments=12)
        Kit.Linear(Nozzle, 13, (0.0, 1.0, 0.0), 0.2000)
        for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
            Jet = Kit.Cylinder('SprayArch.Jet%s' % Side, 'MattPlastic',
                               Spindle((Front, Sign * (Gauge - 0.0220), 0.9800), (0.0, -Sign, 0.0)),
                               0.0120, 0.0440, Segments=12)
            Kit.Linear(Jet, 5, (0.0, 0.0, 1.0), 0.4200)
            for Index, Up in enumerate((0.8400, 1.6000, 2.3600)):
                Sleeve(Kit, 'SprayArch.Saddle%s%d' % (Side, Index + 1), (Front, Sign * Gauge, Up),
                       (0.0, 0.0, 1.0), 0.0264, 0.0460, 0.0560, 'SatinAluminium', 0.0020, 18)

        #-- the dryer: two blowers on the beam feeding a slot nozzle under it ----------------------------
        for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
            Barrel(Kit, 'Blower%s' % Side, 'RobotGraphite', (0.0600, Sign * 0.9000, Crown + 0.3200),
                   (0.0, 0.0, 1.0), 0.1700, 0.3000, Segments=24)
            Kit.Cylinder('Blower%s.Throat' % Side, 'RobotGraphite',
                         Spindle((0.0600, Sign * 0.9000, Crown + 0.1700), (0.0, 0.0, -1.0)),
                         0.0900, 0.2000, Segments=20)
        Kit.Profile('DryerSlot', 'SatinAluminium',
                    Section((0.0600, -1.1000, 2.9900), (0.0, 1.0, 0.0)),
                    Outline([(-0.0650, -0.0900), (0.0650, -0.0900), (0.0650, 0.0900),
                             (-0.0650, 0.0900)], 0.0160), 2.2000,
                    Inner=Outline([(-0.0520, -0.0760), (0.0520, -0.0760), (0.0520, 0.0760),
                                   (-0.0520, 0.0760)], 0.0100), ArcSegments=4)

        #-- the control cabinet on the outside of the right-hand leg, fed from the floor trough ---------
        Slab(Kit, 'Cabinet', 'PowderCoatGrey', (0.0, Gauge + 0.2900, 1.1000), 0.3000, 0.3000, 1.1000,
             0.0240)
        Slab(Kit, 'Cabinet.Door', 'PowderCoatGrey', (0.0, Gauge + 0.4500, 1.1000), 0.2700, 0.0240,
             1.0400, 0.0200)
        Slab(Kit, 'Cabinet.Handle', 'BrushedSteel', (0.1000, Gauge + 0.4800, 1.1000), 0.0280, 0.0400,
             0.1600, 0.0120)
        Slab(Kit, 'Cabinet.Panel', 'ScreenPanel', (-0.0800, Gauge + 0.4680, 1.5000), 0.1000, 0.0100,
             0.1400, 0.0100)
        Conduit(Kit, 'Cabinet.Drop', [(0.0, Gauge + 0.3400, 0.5600), (0.0, Gauge + 0.3400, 0.3000),
                                      (0.0600, Gauge + 0.3400, 0.1600), (0.3000, Gauge + 0.3400, 0.1250)],
                0.0280, Rings=6)

    with Kit.On('TopLift'):
        for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
            WashLift(Kit, 'Lift%s' % Side, Sign)
        Barrel(Kit, 'LiftLeft.Drum', 'BrushedSteel', (TopStation, -Gauge + 0.3600, 2.6000),
               (0.0, 1.0, 0.0), 0.0460, 0.0900, Segments=18)
        Barrel(Kit, 'LiftRight.Motor', 'RobotGraphite', (TopStation, Gauge - 0.3600, 2.6500),
               (0.0, 0.0, 1.0), 0.0700, 0.1800, Segments=20)

    with Kit.On('TopBrush'):
        Shaft(Kit, 'TopShaft', 'BrushedSteel', (TopStation, -Gauge + 0.4600, TopAxis), (0.0, 1.0, 0.0),
              0.0320, 2.0 * (Gauge - 0.4600))
        Barrel(Kit, 'TopShaft.Hub', 'RobotYellow', (TopStation, 0.0, TopAxis), (0.0, 1.0, 0.0), 0.1000,
               2.3600, 0.0324, 24)
        Bristles(Kit, 'TopShaft', 'WashBristle', (TopStation, 0.0, TopAxis), (0.0, 1.0, 0.0), 0.1000,
                 Brush.Current, 2.3200, Rows=9, Count=13, Thick=0.0110)

    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Station = (SideAxis[0], Sign * SideAxis[1])
        with Kit.On('%sCarriage' % Side):
            Kit.Profile('Carriage%s.Shoe' % Side, 'RobotGraphite',
                        Section((Station[0], Station[1] - 0.0900, Height - 0.0200), (0.0, 1.0, 0.0)),
                        Outline([(-0.0460, -0.1000), (0.0460, -0.1000), (0.0460, 0.1000),
                                 (-0.0460, 0.1000)], 0.0140), 0.1800,
                        Inner=RoundedRectangle(0.0528, 0.1608, 0.0064), ArcSegments=4)
            Slab(Kit, 'Carriage%s' % Side, 'RobotGraphite', (Station[0], Station[1], Height - 0.1600),
                 0.2200, 0.2600, 0.1800, 0.0200)
            Barrel(Kit, 'Carriage%s.Bearing' % Side, 'SatinAluminium',
                   (Station[0], Station[1], Height - 0.3100), (0.0, 0.0, 1.0), 0.0760, 0.1600, 0.0324, 22)
        with Kit.On('%sBrush' % Side):
            Shaft(Kit, 'SideShaft%s' % Side, 'BrushedSteel', (Station[0], Station[1], 0.3000),
                  (0.0, 0.0, 1.0), 0.0320, 2.4800)
            Barrel(Kit, 'SideShaft%s.Hub' % Side, 'RobotYellow', (Station[0], Station[1], 1.1750),
                   (0.0, 0.0, 1.0), 0.1000, 1.5500, 0.0324, 24)
            Bristles(Kit, 'SideShaft%s' % Side, 'WashBristle', (Station[0], Station[1], 1.1750),
                     (0.0, 0.0, 1.0), 0.1000, 0.4000, 1.5100, Rows=7, Count=12, Thick=0.0110)
            Barrel(Kit, 'SideShaft%s.Shoe' % Side, 'SatinAluminium',
                   (Station[0], Station[1], 0.3700), (0.0, 0.0, 1.0), 0.1300, 0.0400, 0.0324, 22)

    Kit.Weld('RailLeft', 'RailLeft.*')
    Kit.Weld('RailRight', 'RailRight.*')
    Kit.Weld('BogieLeft', 'BogieLeft.*', 'ColumnLeft', 'ColumnLeft.*', 'SprayArch.SaddleLeft*')
    Kit.Weld('BogieRight', 'BogieRight.*', 'ColumnRight', 'ColumnRight.*', 'SprayArch.SaddleRight*',
             'Cabinet', 'Cabinet.*')
    Kit.Weld('HeadBeam', 'HeadBeam.*', 'Blower*', 'DryerSlot')
    Kit.Weld('LiftLeft', 'LiftLeft.*', 'LiftRight', 'LiftRight.*')
    Kit.Weld('TopShaft', 'TopShaft.*')
    Kit.Weld('CarriageLeft', 'CarriageLeft.*')
    Kit.Weld('CarriageRight', 'CarriageRight.*')
    Kit.Weld('SideShaftLeft', 'SideShaftLeft.*')
    Kit.Weld('SideShaftRight', 'SideShaftRight.*')
    Kit.Weld('SprayArch', 'SprayArch.*')

    Wash = Kit.Motion('Wash', 14.0, True, 'one pass of the bay: drive on, brushes in, drive back')
    Wash.Track('Gantry', [(0.0, -1.9), (1.2, -1.9), (6.0, 1.9), (7.4, 1.9), (12.2, -1.9), (14.0, -1.9)])
    Wash.Track('TopLift', [(0.0, 0.0), (1.4, -0.35), (3.4, -1.40), (6.0, -0.55), (7.4, -1.20),
                           (11.6, -0.45), (13.0, 0.0), (14.0, 0.0)])
    Wash.Track('TopBrush', [(0.0, 0.0), (1.2, 120.0), (12.2, 6600.0), (14.0, 6700.0)])
    for Side in ('Left', 'Right'):
        Wash.Track('%sCarriage' % Side, [(0.0, 0.0), (1.4, 0.15), (3.0, 0.72), (6.0, 0.66),
                                         (9.0, 0.74), (12.2, 0.15), (14.0, 0.0)])
        Wash.Track('%sBrush' % Side, [(0.0, 0.0), (1.2, -110.0), (12.2, -5400.0), (14.0, -5500.0)])

    Park = Kit.Motion('Park', 6.0, False, 'brushes out and up, portal home — the state it waits in')
    Park.Track('Gantry', [(0.0, -1.9), (4.0, 0.0), (6.0, 0.0)])
    Park.Track('TopLift', [(0.0, -1.2), (3.0, 0.0), (6.0, 0.0)])
    Park.Track('LeftCarriage', [(0.0, 0.7), (2.4, 0.0), (6.0, 0.0)])
    Park.Track('RightCarriage', [(0.0, 0.7), (2.4, 0.0), (6.0, 0.0)])

    Kit.Note('Gantry.Travel sets the rail travel the Wash clip runs over.')
    Kit.Note('Brush.Reach re-cuts the nine bands of cloth on the top brush.')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                   2 · WHEEL CHANGE AGV
#------------------------------------------------------------------------------------------------------------------------
# 📝 The machine that takes a wheel off a car has to bring itself to the car, because the car is on a lift
#    and the wheel weighs twenty kilos. So this one is a trolley first and a manipulator second: a driven
#    deck with castors and scanners, a mast, a telescoping boom, and on the end a three-jaw handler that
#    grips the rim while a single nut runner indexes round the stud circle.
#
#    The drive pods are the lesson this one taught. Drawn with the wheels tucked under the frame they read
#    as a toy, and the auditor agreed — tyres, gear motors and castor forks all sharing space with the belly
#    pan. A differential-drive AGV carries its wheels OUTBOARD of the chassis under a fender, with the gear
#    motor inboard on the same axle and the pan pulled in between the castors. Same machine, nothing in two
#    places at once.

DeckTop = 0.3600     # working deck of the trolley
Belly = 0.1600       # underside of the chassis: the plane everything below it hangs from
Studs = 0.0572       # 5 × 114.3 PCD: the circle the nut runner indexes round
BoomAxis = 0.6200    # height of the boom at rest — a hub on a car standing on a two-post lift


def TrolleyDeck(Kit):
    """The AGV itself: chassis, drive pods, corner castors, scanners and the things bolted to the deck."""
    Kit.Profile('Chassis', 'RobotYellow', FloorFrame((0.0, 0.0, Belly)),
                RoundedRectangle(1.4000, 0.9200, 0.0900), DeckTop - Belly, ArcSegments=6)
    Kit.Profile('Chassis.Skirt', 'RobotGraphite', FloorFrame((0.0, 0.0, 0.0700)),
                RoundedRectangle(0.9000, 0.6000, 0.0700), 0.0900, ArcSegments=6)
    Kit.Profile('Chassis.Deck', 'HazardStripe', FloorFrame((0.0, 0.0, DeckTop)),
                RoundedRectangle(1.4200, 0.9400, 0.0940), 0.0200, ArcSegments=6)

    #-- drive pods: the tyre and its hub turn, the axle, gear motor and fender do not -------------------
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Centre = (0.0, Sign * 0.5400, 0.1300)
        with Kit.On('Drive%s' % Side):
            Barrel(Kit, 'Drive%s' % Side, 'GripRubber', Centre, (0.0, 1.0, 0.0), 0.1300, 0.0900, 0.0620)
            Barrel(Kit, 'Drive%s.Hub' % Side, 'SatinAluminium', Centre, (0.0, 1.0, 0.0), 0.0640, 0.0940,
                   0.0200 + Slip, Segments=22)
        Shaft(Kit, 'Drive%s.Axle' % Side, 'BrushedSteel', (0.0, Sign * 0.3000, 0.1300), (0.0, Sign, 0.0),
              0.0200, 0.2500)
        Barrel(Kit, 'Drive%s.Motor' % Side, 'RobotGraphite', (0.0, Sign * 0.4000, 0.1300),
               (0.0, 1.0, 0.0), 0.0760, 0.1400, 0.0200 + Slip, Segments=22)
        Slab(Kit, 'Drive%s.Arch' % Side, 'RobotGraphite', (0.0, Sign * 0.5000, 0.3200), 0.3200, 0.2600,
             0.1000, 0.0300)

    for Corner, (X, Y) in (('FrontLeft', (0.5200, -0.3300)), ('FrontRight', (0.5200, 0.3300)),
                           ('RearLeft', (-0.5200, -0.3300)), ('RearRight', (-0.5200, 0.3300))):
        #-- 70 mm wheels put the swivel top exactly on the chassis underside: a seat, not an overlap ----
        Castor(Kit, 'Castor%s' % Corner, (X, Y, 0.0), 0.0700, 0.0420)

    LaserScanner(Kit, 'ScannerFront', (0.6700, -0.4100, 0.2200), (1.0, -0.6, 0.0))
    LaserScanner(Kit, 'ScannerRear', (-0.6700, 0.4100, 0.2200), (-1.0, 0.6, 0.0))
    Beacon(Kit, 'Beacon', (-0.1800, -0.3600, DeckTop + 0.0200), 0.1000, 0.0340)

    #-- the battery box and the charge shoe it brings back to the dock ----------------------------------
    #   It sits off to one side: the boom retracts along the deck centreline and will not share it.
    Slab(Kit, 'Battery', 'RobotGraphite', (0.3000, 0.3000, DeckTop + 0.1300), 0.3600, 0.3400, 0.2400,
         0.0260)
    Slab(Kit, 'Battery.Lid', 'SatinAluminium', (0.3000, 0.3000, DeckTop + 0.2580), 0.3800, 0.3600, 0.0160,
         0.0220)
    Slab(Kit, 'Battery.Screen', 'ScreenPanel', (0.4860, 0.3000, DeckTop + 0.1700), 0.0120, 0.2000, 0.1400,
         0.0120)
    for Sign in (-1.0, 1.0):
        Slab(Kit, 'ChargeShoe%s' % ('Right' if Sign > 0 else 'Left'), 'TurnedBrass',
             (0.7060, Sign * 0.1200, 0.2600), 0.0180, 0.0900, 0.0600, 0.0080)


def ToolRack(Kit):
    """📝 The spare end effector, in the stand it is parked in.

       A tool changer with nothing to change to is a detail nobody reads. Park the second tool on the deck —
       a bead-breaker blade on its own tool plate — and the interface on the robot's wrist stops being a
       moulding and starts being a decision. It parks on the left rail, clear of the boom's own road."""
    Lane = -0.3200
    for Side, Where in (('Rear', -0.2700), ('Front', -0.0100)):
        Slab(Kit, 'Rack%s' % Side, 'RobotGraphite', (Where, Lane, DeckTop + 0.1100), 0.0600, 0.0600,
             0.2200, 0.0100)
    Slab(Kit, 'Rack', 'RobotGraphite', (-0.1400, Lane, DeckTop + 0.2000), 0.3400, 0.0800, 0.0400, 0.0100)
    Slab(Kit, 'Rack.Cradle', 'RobotGraphite', (-0.1400, Lane, DeckTop + 0.2400), 0.1800, 0.1400, 0.0400,
         0.0120)

    Spare = (-0.1400, Lane, DeckTop + 0.2740)
    Kit.Cylinder('SpareTool', 'SatinAluminium', Spindle(Spare, (0.0, 0.0, 1.0)), 0.0520, 0.0220,
                 Segments=26)
    Kit.Cylinder('SpareTool.Socket', 'SatinAluminium',
                 Spindle((Spare[0], Spare[1], Spare[2] - 0.0140), (0.0, 0.0, 1.0)), 0.0175 + Slip, 0.0140,
                 Segments=18)
    Kit.Profile('SpareTool.Blade', 'BrushedSteel',
                Section((Spare[0], Spare[1], Spare[2] + 0.0220), (0.0, 0.0, 1.0)),
                Outline([(-0.0260, -0.1300), (0.0260, -0.1300), (0.0260, 0.1300), (-0.0260, 0.1300)],
                        0.0080), 0.1800)
    for Sign in (-1.0, 1.0):
        Kit.Profile('SpareTool.Lip%s' % ('Right' if Sign > 0 else 'Left'), 'BrushedSteel',
                    Section((Spare[0], Spare[1] + Sign * 0.1200, Spare[2] + 0.1900), (0.0, Sign, 0.0)),
                    PolygonLoop([(-0.0240, -0.0180), (0.0240, -0.0180), (0.0150, 0.0180),
                                 (-0.0240, 0.0180)]), 0.0900)


def NutRunner(Kit, Caption, Centre):
    """📝 A single-spindle runner on an indexing arm: the arm swings it round the studs one at a time.

       The body reaches the same way the index arm does — out along +y to the stud circle — because a runner
       that leans the other way is a runner the arm has to carry backwards."""
    Kit.Profile(Caption, 'RobotGraphite', Section(Centre, (1.0, 0.0, 0.0)),
                Outline([(-0.0380, -(Studs + 0.0420)), (0.0380, -(Studs + 0.0420)), (0.0380, 0.0380),
                         (-0.0380, 0.0380)], 0.0180), 0.0620)
    Barrel(Kit, '%s.Motor' % Caption, 'RobotGraphite',
           (Centre[0] + 0.0310, Centre[1], Centre[2] - 0.0920), (0.0, 0.0, 1.0), 0.0420, 0.1300,
           Segments=20)


def RimJaw(Kit, Caption, Radial, Seat):
    """📝 One of three rim jaws: a slider on its spoke, a tapered finger and the rubber pad that touches the
       wheel.

       The first cut of this hand put a roller in a fork on the end of every finger and drew all three
       straddling the spoke they ride on — six bodies in three places. A gripper does not need a roller: the
       nut runner indexes, the wheel does not. A pad on a finger is the honest version and it is three solids
       lighter."""
    Kit.Profile(Caption, 'RobotGraphite', Section(Seat, Radial),
                Outline([(-0.0440, -0.0440), (0.0440, -0.0440), (0.0440, 0.0440), (-0.0440, 0.0440)],
                        0.0120), 0.0500, Start=-0.0500)
    Root = Add((Seat[0] + 0.0360, Seat[1], Seat[2]), Scale(Radial, 0.0020))
    Tip = Add((Seat[0] + 0.1160, Seat[1], Seat[2]), Scale(Radial, -0.0470))
    Casting(Kit, '%s.Finger' % Caption, 'RobotOrange', Root, Tip, (0.0700, 0.0620), (0.0520, 0.0420),
            0.0140, Hint=Radial)
    Kit.Profile('%s.Pad' % Caption, 'GripRubber', Section(Add(Tip, Scale(Radial, -0.0060)), Radial),
                Outline([(-0.0260, -0.0280), (0.0260, -0.0280), (0.0260, 0.0280), (-0.0260, 0.0280)],
                        0.0090), 0.0000, Start=-0.0300)


def BuildWheelChangeRobot():
    """📝 A wheel-change AGV: a driven trolley that brings a three-jaw rim handler and a nut runner to the
       car, lifts them to hub height on a mast and telescopes in."""
    Kit = Part(
        'WheelChangeRobot',
        'Wheel Change Robot',
        'Wheel-handling AGV · 1.4 m driven deck · mast lift and telescopic boom · three-jaw rim handler · '
        'indexing nut runner on a 114.3 mm stud circle',
        'Mobile wheel-change robot: an AGV with a lifting boom, a rim gripper and a nut runner.')

    Lift = Kit.Parameter('Mast.Lift', 0.350, 0.200, 0.520, 'how far the carriage rises up the mast')
    Boom = Kit.Parameter('Boom.Reach', 0.420, 0.250, 0.600, 'telescopic travel of the boom')
    Grip = Kit.Parameter('Handler.Grip', 0.040, 0.020, 0.090, 'radial close of the three rim jaws')

    Wrist = 0.9350                     # the face the hand turns on
    Plate = 0.9830                     # front of the faceplate: the spokes and the index stub start here

    Kit.Joint('Travel', (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), Kind='Prismatic', Limits=(-0.8000, 0.8000),
              Note='the trolley driving up to the wheel')
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Joint('Drive%s' % Side, (0.0, Sign * 0.5400, 0.1300), (0.0, 1.0, 0.0), 'Travel', 'Revolute',
                  (-Spin, Spin), 'driven wheel')
    Kit.Joint('Lift', (-0.2700, 0.0, BoomAxis), (0.0, 0.0, 1.0), 'Travel', 'Prismatic',
              (-0.0600, Lift.Current), 'mast carriage')
    Kit.Joint('Reach', (-0.2700, 0.0, BoomAxis), (1.0, 0.0, 0.0), 'Lift', 'Prismatic',
              (-0.0400, Boom.Current), 'telescopic boom')
    Kit.Joint('Head', (Wrist, 0.0, BoomAxis), (1.0, 0.0, 0.0), 'Reach', 'Revolute', (-200.0, 200.0),
              'handler faceplate, aligning to the stud circle')
    for Name, Degrees in (('JawTop', 90.0), ('JawLeft', 210.0), ('JawRight', 330.0)):
        Angle = math.radians(Degrees)
        Kit.Joint(Name, (1.0440, 0.2600 * math.cos(Angle), BoomAxis + 0.2600 * math.sin(Angle)),
                  (0.0, -math.cos(Angle), -math.sin(Angle)), 'Head', 'Prismatic', (-0.0200, Grip.Current),
                  'rim jaw, closing inwards')
    Kit.Joint('Index', (1.0280, 0.0, BoomAxis), (1.0, 0.0, 0.0), 'Head', 'Revolute', (-400.0, 400.0),
              'nut runner indexing round the studs')
    Kit.Joint('Advance', (1.0460, 0.0, BoomAxis), (1.0, 0.0, 0.0), 'Index', 'Prismatic', (-0.0100, 0.0700),
              'runner feeding onto the nut')
    Kit.Joint('Socket', (1.1080, Studs, BoomAxis), (1.0, 0.0, 0.0), 'Advance', 'Revolute', (-Spin, Spin),
              'socket rotation')

    with Kit.On('Travel'):
        TrolleyDeck(Kit)
        ToolRack(Kit)
        #-- the mast: a welded column with two guides standing proud of its front face -----------------
        Beam(Kit, 'Mast', 'RobotYellow', (-0.5400, 0.0, DeckTop), (0.0, 0.0, 1.0), 1.0000, 0.4200, 0.2400,
             0.0300, 0.0070)
        Slab(Kit, 'Mast.Cap', 'RobotYellow', (-0.5400, 0.0, 1.3680), 0.2400, 0.4200, 0.0160, 0.0300)
        for Sign in (-1.0, 1.0):
            Kit.Profile('Mast.Guide%s' % ('Right' if Sign > 0 else 'Left'), 'BrushedSteel',
                        Section((-0.4180, Sign * 0.1500, DeckTop + 0.0600), (0.0, 0.0, 1.0)),
                        PolygonLoop([(-0.0260, -0.0300), (0.0260, -0.0300), (0.0260, 0.0300),
                                     (-0.0260, 0.0300)]), 0.8600)
        Barrel(Kit, 'Mast.Gearbox', 'RobotGraphite', (-0.6400, 0.0, 1.2600), (0.0, 1.0, 0.0), 0.0900,
               0.2000, Segments=22)
        Conduit(Kit, 'Mast.Loom', [(-0.6000, 0.2000, 1.2000), (-0.6000, 0.2800, 0.9000),
                                   (-0.4000, 0.2800, 0.5200), (-0.2000, 0.2800, 0.3900)],
                0.0260, Rings=6)

    with Kit.On('Lift'):
        #-- the shoes are C-sections that come at the guides from the front. A bored sleeve would have to
        #   be threaded on over the top of the mast, and it shares its back wall with the rail besides.
        for Sign in (-1.0, 1.0):
            Kit.Profile('Carriage.Shoe%s' % ('Right' if Sign > 0 else 'Left'), 'BrushedSteel',
                        Section((-0.3900, Sign * 0.1500, BoomAxis - 0.1300), (0.0, 0.0, 1.0)),
                        PolygonLoop([(-0.0290, -0.0310), (-0.0290, -0.0560), (0.0580, -0.0560),
                                     (0.0580, 0.0560), (-0.0290, 0.0560), (-0.0290, 0.0310),
                                     (-0.0010, 0.0310), (-0.0010, -0.0310)]), 0.2600)
        Slab(Kit, 'Carriage', 'RobotGraphite', (-0.3100, 0.0, BoomAxis), 0.0600, 0.4600, 0.3200, 0.0240)
        Kit.Profile('Carriage.Sleeve', 'RobotGraphite', Section((-0.3400, 0.0, BoomAxis), (1.0, 0.0, 0.0)),
                    RoundedRectangle(0.2000, 0.2000, 0.0260), 0.6000,
                    Inner=RoundedRectangle(0.1580, 0.1580, 0.0160), ArcSegments=4)

    with Kit.On('Reach'):
        Kit.Profile('BoomArm', 'SatinAluminium', Section((-0.2700, 0.0, BoomAxis), (1.0, 0.0, 0.0)),
                    RoundedRectangle(0.1560, 0.1560, 0.0200), 1.0500,
                    Inner=RoundedRectangle(0.1260, 0.1260, 0.0120), ArcSegments=4)
        Slab(Kit, 'BoomArm.Nose', 'SatinAluminium', (0.7900, 0.0, BoomAxis), 0.0400, 0.2000, 0.2000,
             0.0240)
        Conduit(Kit, 'BoomArm.Hose', [(0.3200, 0.0500, BoomAxis + 0.0800),
                                      (0.4800, 0.0700, BoomAxis + 0.1100),
                                      (0.6600, 0.0700, BoomAxis + 0.1000),
                                      (0.7700, 0.0500, BoomAxis + 0.0900)], 0.0220, Rings=6)
        ToolChanger(Kit, 'Coupler', (0.8100, 0.0, BoomAxis), (1.0, 0.0, 0.0))
        Barrel(Kit, 'Handler', 'RobotOrange', (0.8900, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.1000, 0.0600,
               Segments=26)
        Barrel(Kit, 'Handler.Nose', 'SatinAluminium', (Wrist, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.0520,
               0.0300, Segments=22)

    with Kit.On('Head'):
        Barrel(Kit, 'Faceplate.Boss', 'RobotOrange', (Wrist, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.0700,
               0.0300, 0.0530, 24)
        Kit.Cylinder('Faceplate', 'RobotOrange', Spindle((0.9510, 0.0, BoomAxis), (1.0, 0.0, 0.0)), 0.1700,
                     0.0320, Segments=30)
        Spoke = Kit.Profile('Faceplate.Spoke', 'RobotOrange', Section((0.9670, 0.0, BoomAxis),
                                                                     (0.0, 0.0, 1.0)),
                            PolygonLoop([(0.0000, -0.0520), (0.0320, -0.0520), (0.0320, 0.0520),
                                         (0.0000, 0.0520)]), 0.3000, Start=0.0600)
        Kit.Radial(Spoke, 3, (Plate, 0.0, BoomAxis), (1.0, 0.0, 0.0))
        Shaft(Kit, 'Faceplate.Pivot', 'SatinAluminium', (Plate, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.0260,
              0.0600)

    for Name, Degrees in (('JawTop', 90.0), ('JawLeft', 210.0), ('JawRight', 330.0)):
        Angle = math.radians(Degrees)
        Radial = (0.0, math.cos(Angle), math.sin(Angle))
        with Kit.On(Name):
            RimJaw(Kit, Name, Radial,
                   (1.0440, 0.2600 * math.cos(Angle), BoomAxis + 0.2600 * math.sin(Angle)))

    with Kit.On('Index'):
        Barrel(Kit, 'Index', 'RobotGraphite', (1.0280, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.0460, 0.0300,
               0.0270, 22)
        Kit.Profile('Index.Arm', 'RobotGraphite', Section((1.0280, 0.0, BoomAxis), (0.0, 1.0, 0.0)),
                    PolygonLoop([(-0.0200, -0.0180), (0.0200, -0.0180), (0.0200, 0.0180),
                                 (-0.0200, 0.0180)]), Studs + 0.0420, Start=0.0400)

    with Kit.On('Advance'):
        NutRunner(Kit, 'Runner', (1.0460, 0.0, BoomAxis))

    with Kit.On('Socket'):
        Shaft(Kit, 'Socket', 'RobotGraphite', (1.1080, Studs, BoomAxis), (1.0, 0.0, 0.0), 0.0230, 0.0500)
        Kit.Prism('Socket.Hex', 'BrushedSteel', Spindle((1.1580, Studs, BoomAxis), (1.0, 0.0, 0.0)),
                  0.0190, 6, 0.0320)
        Kit.Cylinder('Socket.Mouth', 'RobotGraphite',
                     Spindle((1.1880, Studs, BoomAxis), (1.0, 0.0, 0.0)), 0.0230, 0.0180, Inner=0.0150,
                     Segments=18)

    Kit.Weld('Chassis', 'Chassis.*', 'Drive*.Arch', 'Drive*.Motor', 'Scanner*', 'Beacon', 'Beacon.*',
             'Mast', 'Mast.*', 'Battery', 'Battery.*', 'ChargeShoe*', 'Rack', 'Rack*')
    Kit.Weld('SpareTool', 'SpareTool.*')
    Kit.Weld('Carriage', 'Carriage.*')
    Kit.Weld('BoomArm', 'BoomArm.*', 'Coupler', 'Coupler.Cone', 'Coupler.Screw', 'Coupler.Port')
    Kit.Weld('Handler', 'Handler.*', 'Coupler.Plate')
    Kit.Weld('Faceplate', 'Faceplate.*')
    Kit.Weld('Index', 'Index.*', 'Runner', 'Runner.*')
    Kit.Weld('Socket', 'Socket.*')
    for Name in ('JawTop', 'JawLeft', 'JawRight'):
        Kit.Weld(Name, '%s.Finger' % Name, '%s.Pad' % Name)

    Change = Kit.Motion('ChangeWheel', 18.0, True,
                        'drive up, grip the rim, run the five nuts off, draw the wheel clear')
    Change.Track('Travel', [(0.0, -0.55), (2.6, 0.0), (14.0, 0.0), (17.2, -0.55), (18.0, -0.55)])
    Change.Track('DriveLeft', [(0.0, 0.0), (2.6, 300.0), (14.0, 300.0), (17.2, 0.0), (18.0, 0.0)])
    Change.Track('DriveRight', [(0.0, 0.0), (2.6, 300.0), (14.0, 300.0), (17.2, 0.0), (18.0, 0.0)])
    Change.Track('Lift', [(0.0, 0.18), (2.0, 0.18), (3.6, -0.02), (13.6, -0.02), (15.6, 0.18),
                          (18.0, 0.18)])
    Change.Track('Reach', [(0.0, -0.02), (3.4, -0.02), (4.6, 0.38), (12.6, 0.38), (14.4, -0.02),
                           (18.0, -0.02)])
    Change.Track('Head', [(0.0, 0.0), (5.0, 0.0), (6.0, 36.0), (12.4, 36.0), (13.6, 0.0), (18.0, 0.0)])
    for Name in ('JawTop', 'JawLeft', 'JawRight'):
        Change.Track(Name, [(0.0, 0.0), (4.8, 0.0), (5.8, 0.036), (12.8, 0.036), (13.6, 0.0), (18.0, 0.0)])
    Change.Track('Index', [(0.0, 0.0), (6.0, 0.0), (6.8, 72.0), (7.6, 144.0), (8.4, 216.0), (9.2, 288.0),
                           (10.0, 360.0), (12.0, 360.0), (13.2, 0.0), (18.0, 0.0)])
    Change.Track('Advance', [(0.0, 0.0), (6.2, 0.0), (6.5, 0.055), (7.1, 0.0), (7.4, 0.055), (7.9, 0.0),
                             (8.2, 0.055), (8.7, 0.0), (9.0, 0.055), (9.5, 0.0), (9.8, 0.055),
                             (10.4, 0.0), (18.0, 0.0)])
    Change.Track('Socket', [(0.0, 0.0), (6.2, 0.0), (10.4, -2600.0), (18.0, -2600.0)])

    Kit.Note('Mast.Lift and Boom.Reach are the travels the ChangeWheel clip works through.')
    Kit.Note('Handler.Grip closes all three rim jaws together.')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                     2B · WHEEL CARRY & FIT ROBOT
#------------------------------------------------------------------------------------------------------------------------
# 📝 The second wheel robot: v1 removes a wheel and draws it clear, and stops there because its gripper
#    is then holding the very thing it came to take away. This version carries the replacement on the
#    deck and does both halves of the job in one visit.
#
#    The spare rides a three-axis shuttle on the left of the deck: longitudinal rails run the length of
#    the machine and out over its nose on legged supports, a transverse slide crosses the deck on the
#    forward carriage, and a lift raises the wheel the last 120 mm onto the boom axis. The order in the
#    clip is the order the steel allows — lift clear of the cradle, forward along the side, across, then
#    seat — because a wheel sliding sideways at full height would take the boom tube with it.
#
#    The wheel is modelled the way a racing wheel is built: a bored rim face with the hub flange inside
#    the centre bore and the five lug nuts on the flange. That is not decoration. Once the shuttle has
#    seated the wheel on the (imagined) hub, the only path from the runner, which lives BEHIND the
#    wheel, to the lug nuts on its face is through that bore — and the socket at Studs radius clears
#    the 85 mm bore by 5 mm. The old wheel is not modelled, exactly as in v1: the gripper draws it
#    clear on the rim jaws and the clip cuts to the spare coming forward. What changed is that the
#    robot now arrives carrying something.


def TrolleyDeckV2(Kit):
    """The carry-fit AGV deck: v1's trolley without the spare-tool rack (the deck's left lane belongs
       to the wheel shuttle now) and with the beacon moved to the rear corner, out of the shuttle arm's
       road across the deck."""
    Kit.Profile('Chassis', 'RobotYellow', FloorFrame((0.0, 0.0, Belly)),
                RoundedRectangle(1.4000, 0.9200, 0.0900), DeckTop - Belly, ArcSegments=6)
    Kit.Profile('Chassis.Skirt', 'RobotGraphite', FloorFrame((0.0, 0.0, 0.0700)),
                RoundedRectangle(0.9000, 0.6000, 0.0700), 0.0900, ArcSegments=6)
    Kit.Profile('Chassis.Deck', 'HazardStripe', FloorFrame((0.0, 0.0, DeckTop)),
                RoundedRectangle(1.4200, 0.9400, 0.0940), 0.0200, ArcSegments=6)

    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Centre = (0.0, Sign * 0.5400, 0.1300)
        with Kit.On('Drive%s' % Side):
            Barrel(Kit, 'Drive%s' % Side, 'GripRubber', Centre, (0.0, 1.0, 0.0), 0.1300, 0.0900, 0.0620)
            Barrel(Kit, 'Drive%s.Hub' % Side, 'SatinAluminium', Centre, (0.0, 1.0, 0.0), 0.0640, 0.0940,
                   0.0200 + Slip, Segments=22)
        Shaft(Kit, 'Drive%s.Axle' % Side, 'BrushedSteel', (0.0, Sign * 0.3000, 0.1300), (0.0, Sign, 0.0),
              0.0200, 0.2500)
        Barrel(Kit, 'Drive%s.Motor' % Side, 'RobotGraphite', (0.0, Sign * 0.4000, 0.1300),
               (0.0, 1.0, 0.0), 0.0760, 0.1400, 0.0200 + Slip, Segments=22)
        Slab(Kit, 'Drive%s.Arch' % Side, 'RobotGraphite', (0.0, Sign * 0.5000, 0.3200), 0.3200, 0.2600,
             0.1000, 0.0300)

    for Corner, (X, Y) in (('FrontLeft', (0.5200, -0.3300)), ('FrontRight', (0.5200, 0.3300)),
                           ('RearLeft', (-0.5200, -0.3300)), ('RearRight', (-0.5200, 0.3300))):
        Castor(Kit, 'Castor%s' % Corner, (X, Y, 0.0), 0.0700, 0.0420)

    LaserScanner(Kit, 'ScannerFront', (0.6700, -0.4100, 0.2200), (1.0, -0.6, 0.0))
    LaserScanner(Kit, 'ScannerRear', (-0.6700, 0.4100, 0.2200), (-1.0, 0.6, 0.0))
    Beacon(Kit, 'Beacon', (-0.5500, -0.3800, DeckTop + 0.0200), 0.1000, 0.0340)

    Slab(Kit, 'Battery', 'RobotGraphite', (0.3000, 0.3300, DeckTop + 0.1300), 0.3600, 0.3000, 0.2400,
         0.0260)
    Slab(Kit, 'Battery.Lid', 'SatinAluminium', (0.3000, 0.3300, DeckTop + 0.2580), 0.3800, 0.3200, 0.0160,
         0.0220)
    Slab(Kit, 'Battery.Screen', 'ScreenPanel', (0.4860, 0.3300, DeckTop + 0.1700), 0.0120, 0.1800, 0.1400,
         0.0120)
    for Sign in (-1.0, 1.0):
        Slab(Kit, 'ChargeShoe%s' % ('Right' if Sign > 0 else 'Left'), 'TurnedBrass',
             (0.7060, Sign * 0.1200, 0.2600), 0.0180, 0.0900, 0.0600, 0.0080)


def SpareWheel(Kit, Centre):
    """The spare: lathed tyre, bored rim face, hub flange inside the centre bore, five lug nuts on the
       flange at the same Studs circle the runner indexes round. Axis along +x (the boom axis), face
       toward the car."""
    Kit.Revolve('Spare.Tyre', 'GripRubber', Spindle(Centre, (1.0, 0.0, 0.0)),
                Lathe([(0.2380, -0.1050), (0.2700, -0.1150), (0.3150, -0.0650), (0.3150, 0.0650),
                       (0.2700, 0.1150), (0.2380, 0.1050)]), 36)
    Barrel(Kit, 'Spare.Rim', 'SatinAluminium', Centre, (1.0, 0.0, 0.0), 0.2050, 0.2100, Bore=0.1850,
           Segments=32)
    Barrel(Kit, 'Spare.Face', 'SatinAluminium', (Centre[0] - 0.0950, Centre[1], Centre[2]),
           (1.0, 0.0, 0.0), 0.2050, 0.0200, Bore=0.0850, Segments=32)
    Barrel(Kit, 'Spare.Flange', 'BrushedSteel', (Centre[0] - 0.1000, Centre[1], Centre[2]),
           (1.0, 0.0, 0.0), 0.0980, 0.0300, Segments=28)
    Barrel(Kit, 'Spare.Hub', 'SatinAluminium', (Centre[0] + 0.0950, Centre[1], Centre[2]),
           (1.0, 0.0, 0.0), 0.2050, 0.0200, Bore=0.0450 + Slip, Segments=24)
    for Index in range(5):
        Angle = math.radians(72.0 * Index)
        Spot = (Centre[0] - 0.1330, Centre[1] + Studs * math.cos(Angle),
                Centre[2] + Studs * math.sin(Angle))
        Kit.Prism('Spare.Lug%d' % (Index + 1), 'BrushedSteel', Spindle(Spot, (1.0, 0.0, 0.0)),
                  0.0110, 6, 0.0180)
    ValveAt = math.radians(40.0)
    Shaft(Kit, 'Spare.Valve', 'TurnedBrass',
          (Centre[0], Centre[1] + 0.1850 * math.cos(ValveAt), Centre[2] + 0.1850 * math.sin(ValveAt)),
          (0.0, math.cos(ValveAt), math.sin(ValveAt)), 0.0080, 0.0550, Segments=10)


def BuildWheelCarryFitRobot():
    """📝 A wheel-change AGV that carries its own spare: v1's mast, boom, rim handler and nut runner,
       plus a three-axis deck shuttle that presents the spare wheel coaxially, seats it on the hub and
       holds it while the runner puts the nuts back on."""
    Kit = Part(
        'WheelCarryFitRobot',
        'Wheel Carry & Fit Robot',
        'Wheel-handling AGV with deck magazine · a spare wheel on a three-axis shuttle (forward rails, '
        'transverse slide, lift) · removes the old wheel, presents and seats the spare, fits and runs '
        'the nuts on · indexing nut runner on a 114.3 mm stud circle',
        'A wheel-change AGV carrying a spare wheel on a side shuttle, three-jaw rim handler and '
        'indexing nut runner on a lifting telescopic boom.')

    Lift = Kit.Parameter('Mast.Lift', 0.350, 0.200, 0.520, 'how far the carriage rises up the mast')
    Boom = Kit.Parameter('Boom.Reach', 0.580, 0.300, 0.640, 'telescopic travel of the boom')
    Grip = Kit.Parameter('Handler.Grip', 0.040, 0.020, 0.090, 'radial close of the three rim jaws')

    Wrist = 0.9350
    Plate = 0.9830
    MagC = (0.3500, -0.7800, 0.5000)   # the spare's centre as authored: outboard, low, ahead of the drive arch

    Kit.Joint('Travel', (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), Kind='Prismatic', Limits=(-0.8000, 0.8000),
              Note='the trolley driving up to the wheel')
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Joint('Drive%s' % Side, (0.0, Sign * 0.5400, 0.1300), (0.0, 1.0, 0.0), 'Travel', 'Revolute',
                  (-Spin, Spin), 'driven wheel')
    Kit.Joint('Lift', (-0.2700, 0.0, BoomAxis), (0.0, 0.0, 1.0), 'Travel', 'Prismatic',
              (-0.0600, Lift.Current), 'mast carriage')
    Kit.Joint('Reach', (-0.2700, 0.0, BoomAxis), (1.0, 0.0, 0.0), 'Lift', 'Prismatic',
              (-0.0400, Boom.Current), 'telescopic boom')
    Kit.Joint('Head', (Wrist, 0.0, BoomAxis), (1.0, 0.0, 0.0), 'Reach', 'Revolute', (-200.0, 200.0),
              'handler faceplate')
    for Name, Degrees in (('JawTop', 90.0), ('JawLeft', 210.0), ('JawRight', 330.0)):
        Angle = math.radians(Degrees)
        Kit.Joint(Name, (1.0440, 0.2900 * math.cos(Angle), BoomAxis + 0.2900 * math.sin(Angle)),
                  (0.0, -math.cos(Angle), -math.sin(Angle)), 'Head', 'Prismatic', (-0.0200, Grip.Current),
                  'rim jaw, closing inwards')
    Kit.Joint('Index', (1.0280, 0.0, BoomAxis), (1.0, 0.0, 0.0), 'Head', 'Revolute', (-400.0, 400.0),
              'nut runner indexing round the studs')
    Kit.Joint('Advance', (1.0460, 0.0, BoomAxis), (1.0, 0.0, 0.0), 'Index', 'Prismatic', (-0.0100, 0.0700),
              'runner feeding onto the nut')
    Kit.Joint('Socket', (1.1080, Studs, BoomAxis), (1.0, 0.0, 0.0), 'Advance', 'Revolute', (-Spin, Spin),
              'socket rotation')
    #-- the magazine chain: forward along the deck rails, across the deck, then up onto the boom axis --
    Kit.Joint('MagForward', MagC, (1.0, 0.0, 0.0), 'Travel', 'Prismatic', (0.0, 1.3160),
              'the shuttle carriage running forward on the deck rails')
    Kit.Joint('MagSlide', MagC, (0.0, 1.0, 0.0), 'MagForward', 'Prismatic', (0.0, 0.7800),
              'the transverse slide bringing the spare across to the boom axis')
    Kit.Joint('MagLift', MagC, (0.0, 0.0, 1.0), 'MagSlide', 'Prismatic', (0.0, 0.3500),
              'the lift raising the spare onto the boom axis')

    with Kit.On('Travel'):
        TrolleyDeckV2(Kit)
        Beam(Kit, 'Mast', 'RobotYellow', (-0.5400, 0.0, DeckTop), (0.0, 0.0, 1.0), 1.0000, 0.4200, 0.2400,
             0.0300, 0.0070)
        Slab(Kit, 'Mast.Cap', 'RobotYellow', (-0.5400, 0.0, 1.3680), 0.2400, 0.4200, 0.0160, 0.0300)
        for Sign in (-1.0, 1.0):
            Kit.Profile('Mast.Guide%s' % ('Right' if Sign > 0 else 'Left'), 'BrushedSteel',
                        Section((-0.4180, Sign * 0.1500, DeckTop + 0.0600), (0.0, 0.0, 1.0)),
                        PolygonLoop([(-0.0260, -0.0300), (0.0260, -0.0300), (0.0260, 0.0300),
                                     (-0.0260, 0.0300)]), 0.8600)
        Barrel(Kit, 'Mast.Gearbox', 'RobotGraphite', (-0.6400, 0.0, 1.2600), (0.0, 1.0, 0.0), 0.0900,
               0.2000, Segments=22)
        Conduit(Kit, 'Mast.Loom', [(-0.6000, 0.2000, 1.2000), (-0.6000, 0.2800, 0.9000),
                                   (-0.4000, 0.2800, 0.5200), (-0.2000, 0.2800, 0.3900)],
                0.0260, Rings=6)
        #-- the shuttle runway: one rail the length of the machine and out over the nose on two
        #   legged supports, so the forward carriage never runs off the end of its road
        Slab(Kit, 'MagRail.Rail', 'BrushedSteel', (0.6500, -0.3900, 0.3700), 2.1000, 0.1200, 0.0600, 0.0080)
        for Index, Spot in enumerate((1.0500, 1.2500)):
            Slab(Kit, 'MagRail.Leg%d' % (Index + 1), 'RobotGraphite', (Spot, -0.4200, 0.1700),
                 0.0800, 0.0800, 0.3400, 0.0120)
            Slab(Kit, 'MagRail.Foot%d' % (Index + 1), 'RobotGraphite', (Spot, -0.4200, 0.0200),
                 0.2400, 0.2400, 0.0400, 0.0100)
            Slab(Kit, 'MagRail.Arm%d' % (Index + 1), 'RobotGraphite', (Spot, -0.3200, 0.3300),
                 0.0600, 0.2000, 0.0600, 0.0080)

    with Kit.On('MagForward'):
        Slab(Kit, 'MagFwd.Block', 'RobotGraphite', (0.3500, -0.3750, 0.4500), 0.3400, 0.1600, 0.0600,
             0.0160)
        for Index, Spot in enumerate((0.2700, 0.4300)):
            Barrel(Kit, 'MagFwd.Roller%d' % (Index + 1), 'GripRubber', (Spot, -0.3500, 0.4400),
                   (0.0, 1.0, 0.0), 0.0400, 0.1000, Segments=18)
        Slab(Kit, 'MagFwd.Link', 'RobotGraphite', (0.5600, -0.3700, 0.4150), 0.1600, 0.1600, 0.0300, 0.0080)
        Slab(Kit, 'MagFwd.Foot', 'RobotGraphite', (0.5000, -0.3750, 0.4300), 0.0400, 0.1600, 0.0600, 0.0080)
        #-- the transverse arm the slide rides on, ahead of the tyre's front face: an arm at the
        #   wheel's own x is a bar through the tyre disc, and its top sits 5 mm under the lowest
        #   jaw finger at full reach, which is the whole clearance budget for the shuttle's road across
        Slab(Kit, 'MagFwd.Arm', 'RobotGraphite', (0.7000, -0.3900, 0.4200), 0.2000, 1.1200, 0.0400, 0.0100)

    with Kit.On('MagSlide'):
        #-- The slide frame lives BELOW and BESIDE the wheel, never across it: a beam under the tray
        #   (the tray rests on it as authored, and the lift is the tray leaving it), two uprights
        #   outboard of the tyre faces carrying the arm rollers. Anything in the wheel's own x band
        #   at axle height is inside the tyre disc, which is the whole of the first draft's faults.
        Slab(Kit, 'MagSlide.Beam', 'RobotGraphite', (0.3500, -0.8200, 0.1450), 0.5000, 0.4400, 0.0600,
             0.0100)
        Slab(Kit, 'MagSlide.Upright1', 'SatinAluminium', (0.1400, -0.7800, 0.2525), 0.0400, 0.0800, 0.1550,
             0.0080)
        Slab(Kit, 'MagSlide.Upright2', 'SatinAluminium', (0.5650, -0.7800, 0.3075), 0.0400, 0.0800, 0.2650,
             0.0080)
        Slab(Kit, 'MagSlide.Riser', 'SatinAluminium', (0.5650, -0.7000, 0.4600), 0.0400, 0.2800, 0.0400,
             0.0060)
        Slab(Kit, 'MagSlide.Bracket', 'SatinAluminium', (0.6050, -0.6000, 0.4600), 0.1200, 0.2000, 0.0400,
             0.0060)
        for Index, Lane in enumerate((-0.6600, -0.5400)):
            Barrel(Kit, 'MagSlide.Roller%d' % (Index + 1), 'GripRubber', (0.6250, Lane, 0.4700),
                   (1.0, 0.0, 0.0), 0.0300, 0.0500, Segments=16)

    with Kit.On('MagLift'):
        SpareWheel(Kit, MagC)
        #-- the cradle: tray under the tyre, two low cheeks against its sidewalls. Low, because the
        #   handler's jaw sliders sweep the space beside the tyre at axle height, and tall cheeks
        #   are cheeks the sliders drive into; and nothing stands on the axis behind the wheel,
        #   because the handler advances along that axis and anything there is in its road
        Slab(Kit, 'Tray', 'RobotGraphite', (0.3500, -0.7900, 0.1900), 0.3000, 0.4400, 0.0300, 0.0100)
        for Index, Spot in enumerate((MagC[0] - 0.1300, MagC[0] + 0.1300)):
            Slab(Kit, 'Cheek%d' % (Index + 1), 'RobotGraphite', (Spot, -0.7100, 0.2525), 0.0300, 0.4200,
                 0.0950, 0.0080)

    with Kit.On('Lift'):
        for Sign in (-1.0, 1.0):
            Kit.Profile('Carriage.Shoe%s' % ('Right' if Sign > 0 else 'Left'), 'BrushedSteel',
                        Section((-0.3900, Sign * 0.1500, BoomAxis - 0.1300), (0.0, 0.0, 1.0)),
                        PolygonLoop([(-0.0290, -0.0310), (-0.0290, -0.0560), (0.0580, -0.0560),
                                     (0.0580, 0.0560), (-0.0290, 0.0560), (-0.0290, 0.0310),
                                     (-0.0010, 0.0310), (-0.0010, -0.0310)]), 0.2600)
        #-- two side plates instead of v1's slab: the longer boom tube this version needs starts
        #   70 mm further back, and a slab across its lane is a slab the tube passes through
        for Sign in (-1.0, 1.0):
            Slab(Kit, 'Carriage.Plate%s' % ('Right' if Sign > 0 else 'Left'), 'RobotGraphite',
                 (-0.2800, Sign * 0.1600, BoomAxis), 0.0400, 0.1400, 0.3200, 0.0240)
        Kit.Profile('Carriage.Sleeve', 'RobotGraphite', Section((-0.3400, 0.0, BoomAxis), (1.0, 0.0, 0.0)),
                    RoundedRectangle(0.2000, 0.2000, 0.0260), 0.6000,
                    Inner=RoundedRectangle(0.1580, 0.1580, 0.0160), ArcSegments=4)

    with Kit.On('Reach'):
        #-- 1.18 m of tube from x -0.400: at the 480 mm fit reach its tail is still 120 mm inside
        #   the carriage sleeve, where v1's shorter tube would have walked out of it
        Kit.Profile('BoomArm', 'SatinAluminium', Section((-0.4000, 0.0, BoomAxis), (1.0, 0.0, 0.0)),
                    RoundedRectangle(0.1560, 0.1560, 0.0200), 1.1800,
                    Inner=RoundedRectangle(0.1260, 0.1260, 0.0120), ArcSegments=4)
        Slab(Kit, 'BoomArm.Nose', 'SatinAluminium', (0.7900, 0.0, BoomAxis), 0.0400, 0.2000, 0.2000,
             0.0240)
        Conduit(Kit, 'BoomArm.Hose', [(0.3200, 0.0500, BoomAxis + 0.0800),
                                      (0.4800, 0.0700, BoomAxis + 0.1100),
                                      (0.6600, 0.0700, BoomAxis + 0.1000),
                                      (0.7700, 0.0500, BoomAxis + 0.0900)], 0.0220, Rings=6)
        ToolChanger(Kit, 'Coupler', (0.8100, 0.0, BoomAxis), (1.0, 0.0, 0.0))
        Barrel(Kit, 'Handler', 'RobotOrange', (0.8900, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.1000, 0.0600,
               Segments=26)
        Barrel(Kit, 'Handler.Nose', 'SatinAluminium', (Wrist, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.0520,
               0.0300, Segments=22)

    with Kit.On('Head'):
        Barrel(Kit, 'Faceplate.Boss', 'RobotOrange', (Wrist, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.0700,
               0.0300, 0.0530, 24)
        Kit.Cylinder('Faceplate', 'RobotOrange', Spindle((0.9510, 0.0, BoomAxis), (1.0, 0.0, 0.0)), 0.1700,
                     0.0320, Segments=30)
        Spoke = Kit.Profile('Faceplate.Spoke', 'RobotOrange', Section((0.9670, 0.0, BoomAxis),
                                                                     (0.0, 0.0, 1.0)),
                            PolygonLoop([(0.0000, -0.0520), (0.0320, -0.0520), (0.0320, 0.0520),
                                         (0.0000, 0.0520)]), 0.3000, Start=0.0600)
        Kit.Radial(Spoke, 3, (Plate, 0.0, BoomAxis), (1.0, 0.0, 0.0))
        Shaft(Kit, 'Faceplate.Pivot', 'SatinAluminium', (Plate, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.0260,
              0.0600)

    for Name, Degrees in (('JawTop', 90.0), ('JawLeft', 210.0), ('JawRight', 330.0)):
        Angle = math.radians(Degrees)
        Radial = (0.0, math.cos(Angle), math.sin(Angle))
        with Kit.On(Name):
            RimJaw(Kit, Name, Radial,
                   (1.0440, 0.2900 * math.cos(Angle), BoomAxis + 0.2900 * math.sin(Angle)))

    with Kit.On('Index'):
        Barrel(Kit, 'Index', 'RobotGraphite', (1.0280, 0.0, BoomAxis), (1.0, 0.0, 0.0), 0.0460, 0.0300,
               0.0270, 22)
        Kit.Profile('Index.Arm', 'RobotGraphite', Section((1.0280, 0.0, BoomAxis), (0.0, 1.0, 0.0)),
                    PolygonLoop([(-0.0200, -0.0180), (0.0200, -0.0180), (0.0200, 0.0180),
                                 (-0.0200, 0.0180)]), Studs + 0.0420, Start=0.0400)

    with Kit.On('Advance'):
        NutRunner(Kit, 'Runner', (1.0460, 0.0, BoomAxis))

    with Kit.On('Socket'):
        #-- a stub shaft and bored hex at the runner's nose: the lugs stand on the wheel's outer
        #   face, so the socket meets them head-on and the hex bore (clear of the lug corners at
        #   any spin angle) is the whole engagement
        Shaft(Kit, 'Socket', 'RobotGraphite', (1.1080, Studs, BoomAxis), (1.0, 0.0, 0.0), 0.0230, 0.0350)
        Kit.Cylinder('Socket.Hex', 'BrushedSteel', Spindle((1.1430, Studs, BoomAxis), (1.0, 0.0, 0.0)),
                     0.0190, 0.0100, Inner=0.0135, Segments=6)

    Kit.Weld('Chassis', 'Chassis.*', 'Drive*.Arch', 'Drive*.Motor', 'Scanner*', 'Beacon', 'Beacon.*',
             'Mast', 'Mast.*', 'Battery', 'Battery.*', 'ChargeShoe*', 'MagRail.*')
    Kit.Weld('MagFwd.*')
    Kit.Weld('MagSlide.*')
    Kit.Weld('Spare.*', 'Tray*', 'Cheek*')
    Kit.Weld('Carriage', 'Carriage.*')
    Kit.Weld('BoomArm', 'BoomArm.*', 'Coupler', 'Coupler.Cone', 'Coupler.Screw', 'Coupler.Port')
    Kit.Weld('Handler', 'Handler.*', 'Coupler.Plate')
    Kit.Weld('Faceplate', 'Faceplate.*')
    Kit.Weld('Index', 'Index.*', 'Runner', 'Runner.*')
    Kit.Weld('Socket', 'Socket.*')
    for Name in ('JawTop', 'JawLeft', 'JawRight'):
        Kit.Weld(Name, '%s.Finger' % Name, '%s.Pad' % Name)

    #-- one visit, both halves: run the old wheel's nuts off and draw it clear, shuttle the spare
    #   forward-across-up onto the axis, seat it, grip, and run the nuts back on in reverse ---------
    Fit = Kit.Motion('RemoveAndFitWheel', 32.0, True,
                     'remove the old wheel, shuttle the spare in, seat it and run the nuts on')
    Fit.Track('Travel', [(0.0, -0.55), (2.6, 0.0), (30.4, 0.0), (32.0, -0.55)])
    Fit.Track('DriveLeft', [(0.0, 0.0), (2.6, 300.0), (30.4, 300.0), (32.0, 0.0)])
    Fit.Track('DriveRight', [(0.0, 0.0), (2.6, 300.0), (30.4, 300.0), (32.0, 0.0)])
    Fit.Track('Lift', [(0.0, 0.18), (2.0, 0.18), (3.6, -0.02), (12.8, -0.02), (13.8, 0.18),
                       (18.2, 0.18), (19.0, -0.02), (26.4, -0.02), (28.4, 0.18), (32.0, 0.18)])
    Fit.Track('Reach', [(0.0, -0.02), (3.4, -0.02), (4.6, 0.300), (12.0, 0.300), (13.2, -0.02),
                        (19.0, -0.02), (20.2, 0.370), (24.4, 0.370), (25.6, -0.02), (32.0, -0.02)])
    for Name in ('JawTop', 'JawLeft', 'JawRight'):
        Fit.Track(Name, [(0.0, 0.0), (4.8, 0.0), (5.8, 0.002), (12.0, 0.002), (12.8, 0.0),
                         (19.6, 0.0), (20.4, 0.002), (24.4, 0.002), (25.2, 0.0), (32.0, 0.0)])
    Fit.Track('Index', [(0.0, 0.0), (6.0, 0.0), (6.8, 72.0), (7.6, 144.0), (8.4, 216.0),
                        (9.2, 288.0), (10.0, 360.0), (20.4, 360.0), (21.2, 288.0), (22.0, 216.0),
                        (22.8, 144.0), (23.6, 72.0), (24.4, 0.0), (32.0, 0.0)])
    Fit.Track('Advance', [(0.0, 0.0), (6.2, 0.0), (6.5, 0.020), (7.1, 0.0), (7.4, 0.020),
                          (7.9, 0.0), (8.2, 0.020), (8.7, 0.0), (9.0, 0.020), (9.5, 0.0),
                          (9.8, 0.020), (10.4, 0.0), (20.6, 0.0), (20.9, 0.020), (21.5, 0.0),
                          (21.8, 0.020), (22.3, 0.0), (22.6, 0.020), (23.1, 0.0), (23.4, 0.020),
                          (23.9, 0.0), (24.2, 0.020), (24.8, 0.0), (32.0, 0.0)])
    Fit.Track('Socket', [(0.0, 0.0), (6.2, 0.0), (10.4, -2600.0), (20.6, -2600.0), (24.8, 0.0),
                         (32.0, 0.0)])
    Fit.Track('MagLift', [(0.0, 0.0), (12.8, 0.0), (13.8, 0.350), (18.2, 0.350), (19.0, 0.100),
                          (25.6, 0.100), (26.4, 0.350), (27.8, 0.350), (29.6, 0.0), (32.0, 0.0)])
    Fit.Track('MagForward', [(0.0, 0.0), (13.8, 0.0), (16.6, 1.241), (18.2, 1.241), (19.0, 1.316),
                             (27.8, 1.316), (29.6, 0.0), (32.0, 0.0)])
    Fit.Track('MagSlide', [(0.0, 0.0), (16.6, 0.0), (18.2, 0.780), (26.4, 0.780), (27.8, 0.0),
                           (32.0, 0.0)])

    Kit.Note('Mast.Lift and Boom.Reach are the travels the RemoveAndFitWheel clip works through; '
             'Boom.Reach is longer than v1 because the fit reach puts the jaw tips on the spare; the shuttle crosses the deck at full lift and lowers onto the axis once it is across, because a wheel at axis height sweeps its bottom through the carriage block and rail on the way across. '
             'The mast lifts the handler clear while the shuttle road runs underneath it, and drops it back onto the axis as the spare settles; the return crossing rises before it slides out for the same reason the outward one does.')
    Kit.Note('Handler.Grip closes all three rim jaws together, on the old wheel and on the spare.')
    Kit.Note('The spare is seated by the shuttle (MagForward 1.316) before the boom advances: the '
             'gripper arrives at a wheel already on the hub, and the runner meets the flange lugs '
             'standing on the wheel\'s outer face, seen through the centre bore.')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                     3 · PAINT ROBOT
#------------------------------------------------------------------------------------------------------------------------
# 📝 A paint robot is the odd one out: slim, white, hollow-wristed and explosion-proof, because it works
#    inside a booth full of solvent. It never stands on the floor of the booth either — it rides a seventh
#    axis so one arm can cover a whole body side, and the paint, the shaping air and the high voltage all
#    come down a dress pack from the rail behind it.
#
#    Every joint on this arm is a FACE joint: two coaxial bosses, one on each link, meeting across a one
#    millimetre bearing gap, and each link offset sideways from the last. That is both what a real arm looks
#    like from the side and the only arrangement in which two links can share an axis without sharing any
#    volume — a barrel bored over a knuckle puts the parent casting inside the child's bearing every time.

BoothRail = 2.1000   # half the rail run
RailTopZ = 0.3500    # top of the rail box: the ways stand proud of this
WayTop = 0.3860      # top of the guide ways the saddle rides on
SaddleTop = 0.5720   # top of the carriage saddle: the riser starts here


def PaintRail(Kit):
    """The seventh axis: a boxed rail on floor pedestals, the cable chain beside it, and a purge dock."""
    for Index, Where in enumerate((-BoothRail + 0.3000, 0.0, BoothRail - 0.3000)):
        Slab(Kit, 'Pedestal%d' % (Index + 1), 'RobotGraphite', (Where, 0.0, 0.0950), 0.3400, 0.4800,
             0.1900, 0.0300)
        Slab(Kit, 'Pedestal%d.Foot' % (Index + 1), 'BrushedSteel', (Where, 0.0, 0.0090), 0.4600, 0.6600,
             0.0180, 0.0240)
    Beam(Kit, 'Rail', 'RobotWhite', (-BoothRail, 0.0, 0.2700), (1.0, 0.0, 0.0), 2.0 * BoothRail, 0.4400,
         0.1600, 0.0200, 0.0080)
    for Sign in (-1.0, 1.0):
        Kit.Profile('Rail.Way%s' % ('Right' if Sign > 0 else 'Left'), 'BrushedSteel',
                    Section((-BoothRail + 0.0600, Sign * 0.1700, 0.3560), (1.0, 0.0, 0.0)),
                    PolygonLoop([(-0.0300, -0.0280), (0.0300, -0.0280), (0.0300, 0.0280),
                                 (-0.0300, 0.0280)]), 2.0 * BoothRail - 0.1200)
    Kit.Profile('Rail.Trough', 'RobotGraphite', Section((-BoothRail, -0.3400, 0.1600), (1.0, 0.0, 0.0)),
                Outline([(0.0000, -0.0900), (0.1600, -0.0900), (0.1600, 0.0900), (0.0000, 0.0900)], 0.0120),
                2.0 * BoothRail,
                Inner=Outline([(0.0060, -0.0780), (0.1600, -0.0780), (0.1600, 0.0780), (0.0060, 0.0780)],
                              0.0080), ArcSegments=4)
    #-- the chain lies IN the trough, on its floor. Hung in mid-air it was a detached island. -----------
    Chain = Kit.Profile('Rail.Chain', 'DressPack',
                        Section((-BoothRail + 0.1400, -0.3400, 0.1950), (1.0, 0.0, 0.0)),
                        RoundedRectangle(0.0600, 0.0740, 0.0100), 0.0640, ArcSegments=3)
    Kit.Linear(Chain, 24, (1.0, 0.0, 0.0), 0.0840)

    #-- the purge dock: where the bell is washed between colours ----------------------------------------
    Slab(Kit, 'PurgeDock', 'RobotWhite', (BoothRail + 0.0800, 0.3700, 0.2600), 0.3000, 0.3000, 0.5200,
         0.0300)
    Slab(Kit, 'PurgeDock.Arm', 'RobotWhite', (BoothRail + 0.0800, 0.5500, 0.4950), 0.1400, 0.1400, 0.0500,
         0.0120)
    Kit.Cylinder('PurgeDock.Cup', 'BrushedSteel',
                 FloorFrame((BoothRail + 0.0800, 0.5900, 0.5200)), 0.0640, 0.0900, Inner=0.0520,
                 Segments=20)
    Kit.Cylinder('PurgeDock.Drain', 'SatinAluminium',
                 Spindle((BoothRail + 0.0800, 0.5900, 0.5200), (0.0, 0.0, -1.0)), 0.0180, 0.5200,
                 Segments=14)


def RailShoe(Kit, Caption, Sign):
    """📝 A linear-guide block: a C that drops over the way from above.

       It cannot be a bored sleeve — a sleeve has to be threaded on from the end of a 4.2 m rail — and a
       solid block would have the way running through the middle of it."""
    Kit.Profile(Caption, 'BrushedSteel', Section((-0.1900, Sign * 0.1700, 0.3520), (1.0, 0.0, 0.0)),
                PolygonLoop([(0.0000, -0.0290), (0.0000, -0.0500), (0.1200, -0.0500), (0.1200, 0.0500),
                             (0.0000, 0.0500), (0.0000, 0.0290), (0.0360, 0.0290), (0.0360, -0.0290)]),
                0.1900, Start=-0.1900)


def PaintBell(Kit, Caption, Spot, Axis):
    """📝 A rotary bell atomizer: the cup, its shaping-air ring and the high-voltage cascade behind them.

       A bell is not a spray gun. There is no nozzle — paint is thrown off the lip of a cup turning at
       40 000 rpm and steered onto the panel by an annulus of air behind it, which is why the shape is a
       smooth flared disc and why the whole thing is the size of a fist."""
    Unit = Normalize(Axis)
    Kit.Cylinder(Caption, 'RobotWhite', Spindle(Spot, Unit), 0.0580, 0.1300, Segments=26)
    Kit.Cylinder('%s.Air' % Caption, 'SatinAluminium',
                 Spindle(Add(Spot, Scale(Unit, 0.1300)), Unit), 0.0520, 0.0260, Segments=26)
    Jet = Kit.Cylinder('%s.Air.Jet' % Caption, 'MattPlastic',
                       Spindle(Add(Spot, Scale(Unit, 0.1560)), Unit).ShiftedLocal((0.0400, 0.0, 0.0)),
                       0.0040, 0.0060, Segments=8)
    Kit.Radial(Jet, 12, Add(Spot, Scale(Unit, 0.1560)), Unit)
    Kit.Revolve('%s.Cup' % Caption, 'PolishedChrome', Spindle(Add(Spot, Scale(Unit, 0.1560)), Unit),
                Lathe([(0.0080, 0.0000), (0.0170, 0.0000), (0.0330, 0.0260), (0.0330, 0.0320),
                       (0.0240, 0.0320), (0.0080, 0.0120)]), 30)
    Kit.Cylinder('%s.Shaft' % Caption, 'BrushedSteel',
                 Spindle(Add(Spot, Scale(Unit, 0.1300)), Unit), 0.0082, 0.0300, Segments=14)


def BuildPaintRobot():
    """📝 A booth paint robot: a hollow-wrist six-axis arm on a seventh-axis rail, with a rotary bell on the
       tool flange and the dress pack that feeds it."""
    Kit = Part(
        'PaintRobot',
        'Paint Robot',
        'Booth paint arm on a 4.2 m seventh axis · six axes plus bell rotation · rotary bell atomizer on an '
        'ISO 9409 changer · paint cartridge and dress pack',
        'Rail-mounted automotive paint robot with a rotary bell atomizer and its dress pack.')

    Travel = Kit.Parameter('Rail.Travel', 1.800, 0.600, 2.000, 'carriage travel either side of centre')
    Reach = Kit.Parameter('Arm.Forearm', 0.900, 0.700, 1.150, 'forearm length, wrist centre to elbow')
    Turn = Kit.Parameter('Base.Swing', 150.0, 60.0, 180.0, 'how far the base may swing either way')

    Lane = 0.1055                                   # centreline of the forearm and everything past it
    Rise = 1.9400                                   # height of the elbow and the whole wrist
    Waist = (0.0, 0.0, 0.8660)                      # top of the riser: where axis 1 turns
    Shoulder = (0.0, 0.1700, 1.1600)                # axis 2, on the face between turret and upper arm
    Elbow = (0.0, 0.1700, Rise)                     # axis 3
    Wrist = (Reach.Current, Lane, Rise)             # axis 4, out along the forearm
    Bend_ = (Reach.Current + 0.1600, Lane, Rise)    # axis 5
    Twist_ = (Reach.Current + 0.3250, Lane, Rise)   # axis 6
    Flange_ = (Reach.Current + 0.5260, Lane, Rise)  # the tool face

    PaintRail(Kit)

    Kit.Joint('Carriage', (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), Kind='Prismatic',
              Limits=(-Travel.Current, Travel.Current), Note='seventh axis along the booth')
    Kit.Joint('Base', Waist, (0.0, 0.0, 1.0), 'Carriage', 'Revolute',
              (-Turn.Current, Turn.Current), 'axis 1')
    Kit.Joint('Shoulder', Shoulder, (0.0, 1.0, 0.0), 'Base', 'Revolute', (-95.0, 135.0), 'axis 2')
    Kit.Joint('Elbow', Elbow, (0.0, 1.0, 0.0), 'Shoulder', 'Revolute', (-150.0, 75.0), 'axis 3')
    Kit.Joint('Roll', Wrist, (1.0, 0.0, 0.0), 'Elbow', 'Revolute', (-180.0, 180.0), 'axis 4')
    Kit.Joint('Bend', Bend_, (0.0, 1.0, 0.0), 'Roll', 'Revolute', (-120.0, 120.0), 'axis 5')
    Kit.Joint('Twist', Twist_, (1.0, 0.0, 0.0), 'Bend', 'Revolute', (-360.0, 360.0), 'axis 6')
    Kit.Joint('Bell', Flange_, (1.0, 0.0, 0.0), 'Twist', 'Revolute', (-Spin, Spin), 'bell rotation')

    with Kit.On('Carriage'):
        for Sign in (-1.0, 1.0):
            RailShoe(Kit, 'Saddle.Shoe%s' % ('Right' if Sign > 0 else 'Left'), Sign)
        Slab(Kit, 'Saddle', 'RobotWhite', (0.0, 0.0, SaddleTop - 0.0500), 0.5200, 0.5800, 0.1000, 0.0240)
        Casting(Kit, 'Riser', 'RobotWhite', (0.0, 0.0, SaddleTop), (0.0, 0.0, 0.8600),
                (0.4600, 0.4600), (0.3200, 0.3200), 0.0420, (1.0, 0.0, 0.0))
        Slab(Kit, 'Riser.Hub', 'RobotWhite', (0.0, -0.3200, 0.6600), 0.2600, 0.2200, 0.2800, 0.0400)
        Conduit(Kit, 'Riser.Feed', [(0.0, -0.3400, 0.2570), (0.0, -0.4600, 0.4600),
                                    (0.0, -0.4600, 0.6600), (0.0, -0.4400, 0.7800)], 0.0300, Rings=6)
        Kit.Cylinder('Riser.Plate', 'RobotWhite', FloorFrame((0.0, 0.0, 0.8400)), 0.1700, 0.0260,
                     Segments=30)

    with Kit.On('Base'):
        Kit.Cylinder('Turret', 'RobotWhite', FloorFrame(Waist), 0.1600, 0.1100, Segments=30)
        BoltRing(Kit, 'Turret.Screw', 'BrushedSteel', (0.0, 0.0, 0.9760), (0.0, 0.0, 1.0), 0.1500, 4)
        Casting(Kit, 'Turret.Body', 'RobotWhite', (0.0, 0.0, 0.9760), (0.0, 0.0, 1.1600),
                (0.2400, 0.2400), (0.2600, 0.2600), 0.0400, (1.0, 0.0, 0.0))
        Barrel(Kit, 'Turret.Boss', 'RobotWhite', (0.0, 0.1000, 1.1600), (0.0, 1.0, 0.0), 0.1300, 0.1400,
               Segments=28)

    with Kit.On('Shoulder'):
        Barrel(Kit, 'UpperArm.Boss', 'RobotWhite', (0.0, 0.2355, 1.1600), (0.0, 1.0, 0.0), 0.1300, 0.1290,
               Segments=28)
        Casting(Kit, 'UpperArm', 'RobotWhite', (0.0, 0.2355, 1.1600), (0.0, 0.2355, Rise),
                (0.2300, 0.1290), (0.2000, 0.1290), 0.0400, (1.0, 0.0, 0.0))
        Barrel(Kit, 'UpperArm.Elbow', 'RobotWhite', (0.0, 0.2355, Rise), (0.0, 1.0, 0.0), 0.1180, 0.1290,
               Segments=28)
        Barrel(Kit, 'UpperArm.Motor', 'RobotWhite', (-0.1900, 0.2355, 1.3000), (0.0, 1.0, 0.0), 0.0820,
               0.2000, Segments=22)

    with Kit.On('Elbow'):
        Barrel(Kit, 'Forearm.Boss', 'RobotWhite', (0.0, Lane, Rise), (0.0, 1.0, 0.0), 0.1180, 0.1290,
               Segments=28)
        Casting(Kit, 'Forearm', 'RobotWhite', (0.0, Lane, Rise), (Reach.Current - 0.0600, Lane, Rise),
                (0.2000, 0.1290), (0.1500, 0.1290), 0.0340, (0.0, 0.0, 1.0))
        Barrel(Kit, 'Forearm.Roll', 'RobotWhite', (Reach.Current - 0.0600, Lane, Rise), (1.0, 0.0, 0.0),
               0.0780, 0.1200, Segments=26)
        Kit.Cylinder('Forearm.Cartridge', 'SatinAluminium',
                     Spindle((0.1600, Lane - 0.1000, Rise + 0.0300), (1.0, 0.0, 0.0)), 0.0520, 0.3200,
                     Segments=22)
        Kit.Cylinder('Forearm.Cartridge.Collar', 'TurnedBrass',
                     Spindle((0.4800, Lane - 0.1000, Rise + 0.0300), (1.0, 0.0, 0.0)), 0.0300, 0.0520,
                     Segments=16)
        Conduit(Kit, 'Forearm.Dress', [(0.0500, Lane, Rise + 0.1050), (0.3000, Lane - 0.0450, Rise + 0.1500),
                                       (0.6000, Lane - 0.0450, Rise + 0.1500),
                                       (Reach.Current - 0.1800, Lane - 0.0200, Rise + 0.1000)],
                0.0240, Rings=7)

    with Kit.On('Roll'):
        Barrel(Kit, 'Wrist', 'RobotWhite', (Reach.Current + 0.0310, Lane, Rise), (1.0, 0.0, 0.0), 0.0780,
               0.0600, Segments=26)
        for Side, Sign in (('Near', -1.0), ('Far', 1.0)):
            Slab(Kit, 'Wrist.Cheek%s' % Side, 'RobotWhite',
                 (Reach.Current + 0.1400, Lane + Sign * 0.0855, Rise), 0.2000, 0.0400, 0.1500, 0.0220)

    with Kit.On('Bend'):
        Barrel(Kit, 'WristBend', 'RobotWhite', Bend_, (0.0, 1.0, 0.0), 0.0750, 0.1290, Segments=26)
        Barrel(Kit, 'WristBend.Neck', 'RobotWhite', (Reach.Current + 0.2800, Lane, Rise), (1.0, 0.0, 0.0),
               0.0550, 0.0900, Segments=24)

    with Kit.On('Twist'):
        Barrel(Kit, 'WristTwist', 'RobotWhite', (Reach.Current + 0.3710, Lane, Rise), (1.0, 0.0, 0.0),
               0.0600, 0.0900, Segments=24)
        ToolChanger(Kit, 'Coupler', (Reach.Current + 0.4160, Lane, Rise), (1.0, 0.0, 0.0), 0.0460)
        Kit.Cylinder('Applicator', 'RobotWhite', Spindle((Reach.Current + 0.4660, Lane, Rise),
                                                         (1.0, 0.0, 0.0)), 0.0620, 0.0600, Segments=26)

    with Kit.On('Bell'):
        PaintBell(Kit, 'Bell', Flange_, (1.0, 0.0, 0.0))

    Kit.Weld('Pedestal1', 'Pedestal1.*')
    Kit.Weld('Pedestal2', 'Pedestal2.*')
    Kit.Weld('Pedestal3', 'Pedestal3.*')
    Kit.Weld('Rail', 'Rail.*')
    Kit.Weld('PurgeDock', 'PurgeDock.*')
    Kit.Weld('Saddle', 'Saddle.*', 'Riser', 'Riser.*')
    Kit.Weld('Turret', 'Turret.*')
    Kit.Weld('UpperArm', 'UpperArm.*')
    Kit.Weld('Forearm', 'Forearm.*')
    Kit.Weld('Wrist', 'Wrist.*')
    Kit.Weld('WristBend', 'WristBend.*')
    Kit.Weld('WristTwist', 'Coupler', 'Coupler.*', 'Applicator')
    Kit.Weld('Bell', 'Bell.*')

    Pass = Kit.Motion('SprayPass', 16.0, True,
                      'one side of a body: run the rail out, roll the wrist over the shoulder line, come back')
    Pass.Track('Carriage', [(0.0, -1.7), (1.6, -1.7), (7.0, 1.7), (9.0, 1.7), (14.4, -1.7), (16.0, -1.7)])
    Pass.Track('Base', [(0.0, -22.0), (3.0, -8.0), (7.0, 10.0), (9.0, 14.0), (13.0, -4.0), (16.0, -22.0)])
    Pass.Track('Shoulder', [(0.0, 8.0), (2.0, -6.0), (5.0, -16.0), (8.0, -4.0), (11.0, -18.0),
                            (14.0, -2.0), (16.0, 8.0)])
    Pass.Track('Elbow', [(0.0, -6.0), (2.0, 12.0), (5.0, 24.0), (8.0, 8.0), (11.0, 26.0), (14.0, 6.0),
                         (16.0, -6.0)])
    Pass.Track('Roll', [(0.0, 0.0), (4.0, 24.0), (8.0, -18.0), (12.0, 22.0), (16.0, 0.0)])
    Pass.Track('Bend', [(0.0, 18.0), (2.0, 34.0), (5.0, 52.0), (8.0, 24.0), (11.0, 54.0), (14.0, 30.0),
                        (16.0, 18.0)])
    Pass.Track('Twist', [(0.0, 0.0), (5.0, 40.0), (10.0, -40.0), (16.0, 0.0)])
    Pass.Track('Bell', [(0.0, 0.0), (1.4, 180.0), (14.4, 6800.0), (16.0, 6900.0)])

    Purge = Kit.Motion('Purge', 10.0, False, 'colour change: dip the bell in the dock and wash it')
    Purge.Track('Carriage', [(0.0, 0.0), (3.0, 1.75), (7.0, 1.75), (10.0, 0.0)])
    Purge.Track('Base', [(0.0, 0.0), (3.0, 84.0), (7.0, 84.0), (10.0, 0.0)])
    Purge.Track('Shoulder', [(0.0, 0.0), (3.0, 34.0), (7.0, 34.0), (10.0, 0.0)])
    Purge.Track('Elbow', [(0.0, 0.0), (3.0, -58.0), (7.0, -58.0), (10.0, 0.0)])
    Purge.Track('Bend', [(0.0, 18.0), (3.0, 96.0), (7.0, 96.0), (10.0, 18.0)])
    Purge.Track('Bell', [(0.0, 0.0), (4.0, 400.0), (7.0, 3200.0), (10.0, 3400.0)])

    Kit.Note('Rail.Travel is the seventh-axis stroke the SprayPass clip runs.')
    Kit.Note('Arm.Forearm moves the wrist, the bell and the dress pack together.')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                  4 · ENGINE TECHNICIAN
#------------------------------------------------------------------------------------------------------------------------
# 📝 The humanoid is the only machine here that is shaped by a job rather than by a bolt pattern: it works
#    in an engine bay, which means two arms that can reach past each other into a 600 mm gap, a head that
#    can look down into the space those arms are working in, and a base low enough to roll under the wing.
#
#    It is authored leaning in over the bay with both arms up, because that is the pose that says what it is
#    for — and because an arm hanging at rest tells you nothing about whether the elbow can reach the
#    battery clamp. The tools it uses are on its own hip: a driver on the right flange, a parallel gripper
#    on the left, and three spare bits in the holster between them.
#
#    Every pitch joint steps the limb sideways by 60–80 mm, which is what lets an arm fold without two
#    castings sharing space: the bosses meet across a one millimetre bearing gap and the segments run in
#    their own lanes. Look at any two-armed service robot and you will see the same staircase.

Hip = 0.9800         # top of the lift column at rest: where the torso sits
Lean = 0.2350        # half the shoulder span — the plane the shoulder bearing parts on


def ServiceBase(Kit):
    """The mobile pedestal: a low driven chassis the technician stands on, with a two-stage lift column."""
    Kit.Profile('Pedestal', 'RobotGraphite', FloorFrame((0.0, 0.0, 0.0900)),
                RoundedRectangle(0.6400, 0.6600, 0.1100), 0.2400, ArcSegments=6)
    Kit.Profile('Pedestal.Skirt', 'RobotYellow', FloorFrame((0.0, 0.0, 0.0400)),
                RoundedRectangle(0.3600, 0.4200, 0.0600), 0.0500, ArcSegments=6)
    Kit.Profile('Pedestal.Deck', 'HazardStripe', FloorFrame((0.0, 0.0, 0.3300)),
                RoundedRectangle(0.6600, 0.6800, 0.1200), 0.0180, ArcSegments=6)
    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        with Kit.On('Travel%s' % Side):
            Barrel(Kit, 'Roller%s' % Side, 'GripRubber', (0.0, Sign * 0.3800, 0.0700), (0.0, 1.0, 0.0),
                   0.0700, 0.0620, 0.0304)
        Shaft(Kit, 'Roller%s.Axle' % Side, 'BrushedSteel', (0.0, Sign * 0.2000, 0.0700), (0.0, Sign, 0.0),
              0.0300, 0.1800)
    Castor(Kit, 'CastorFront', (0.2400, 0.0, 0.0), 0.0350, 0.0320)
    Castor(Kit, 'CastorRear', (-0.2400, 0.0, 0.0), 0.0350, 0.0320)
    LaserScanner(Kit, 'Guard', (0.3100, 0.0, 0.1700), (1.0, 0.0, 0.0), 0.0620)

    Casting(Kit, 'Column', 'RobotGraphite', (0.0, 0.0, 0.3200), (0.0, 0.0, 0.7400),
            (0.2600, 0.3000), (0.2200, 0.2600), 0.0300, (1.0, 0.0, 0.0))
    Kit.Profile('Column.Rail', 'BrushedSteel', Section((0.1600, 0.0, 0.3800), (0.0, 0.0, 1.0)),
                PolygonLoop([(-0.0420, -0.0700), (0.0240, -0.0700), (0.0240, 0.0700),
                             (-0.0420, 0.0700)]), 0.3400)


def TechnicianTorso(Kit):
    """Chest, backpack and the holster of spare bits — everything that turns with the waist."""
    Kit.Cylinder('Waist', 'RobotGraphite', FloorFrame((0.0, 0.0, Hip)), 0.1100, 0.0560, Segments=26)
    Casting(Kit, 'Torso', 'RobotWhite', (0.0, 0.0, Hip + 0.0560), (0.0, 0.0, Hip + 0.3300),
            (0.2400, 0.3000), (0.2800, 0.4300), 0.0520, (1.0, 0.0, 0.0))
    Slab(Kit, 'Torso.Chest', 'RobotWhite', (0.1360, 0.0, Hip + 0.2400), 0.0400, 0.3000, 0.1600, 0.0240)
    Slab(Kit, 'Torso.Screen', 'ScreenPanel', (0.1580, 0.0, Hip + 0.2400), 0.0100, 0.2200, 0.1100, 0.0160)
    Slab(Kit, 'Torso.Pack', 'RobotGraphite', (-0.1500, 0.0, Hip + 0.2000), 0.1400, 0.3400, 0.2600, 0.0300)
    Fin = Kit.Profile('Torso.Pack.Fin', 'SatinAluminium',
                      Section((-0.2200, -0.1200, Hip + 0.1000), (0.0, 1.0, 0.0)),
                      PolygonLoop([(-0.0700, -0.0050), (0.0700, -0.0050), (0.0700, 0.0050),
                                   (-0.0700, 0.0050)]), 0.2400)
    Kit.Linear(Fin, 7, (0.0, 0.0, 1.0), 0.0280)
    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        Barrel(Kit, 'Torso.Yoke%s' % Side, 'RobotWhite', (0.0, Sign * 0.1750, Hip + 0.3200),
               (0.0, 1.0, 0.0), 0.0900, 0.1200, Segments=22)

    #-- the holster: three spare bits and the battery clamp the gripper picks up ------------------------
    Slab(Kit, 'Holster', 'RobotGraphite', (0.0400, -0.2000, Hip + 0.0400), 0.1300, 0.1000, 0.1400, 0.0160)
    Bit = Kit.Cylinder('Holster.Bit', 'BrushedSteel',
                       FloorFrame((0.0100, -0.2000, Hip + 0.1100)), 0.0100, 0.0900, Segments=12)
    Kit.Linear(Bit, 3, (1.0, 0.0, 0.0), 0.0300)
    Hex = Kit.Prism('Holster.Bit.Hex', 'RobotGraphite', FloorFrame((0.0100, -0.2000, Hip + 0.0900)),
                    0.0145, 6, 0.0220)
    Kit.Linear(Hex, 3, (1.0, 0.0, 0.0), 0.0300)
    Slab(Kit, 'Holster.Clamp', 'TurnedBrass', (0.0400, -0.2520, Hip + 0.0900), 0.0900, 0.0180, 0.0560,
         0.0080)


def TechnicianHead(Kit, Pivot):
    """A sensor head, not a face: two cameras on a baseline, a lamp bar and the pan/tilt that aims them."""
    Casting(Kit, 'Head', 'RobotWhite', Pivot, Add(Pivot, (0.0, 0.0, 0.1500)),
            (0.1700, 0.2300), (0.1500, 0.2000), 0.0340, (1.0, 0.0, 0.0))
    Slab(Kit, 'Head.Visor', 'SensorGlass', (Pivot[0] + 0.0780, Pivot[1], Pivot[2] + 0.0820), 0.0200,
         0.1900, 0.0700, 0.0160)
    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        Kit.Cylinder('Head.Eye%s' % Side, 'LensGlass',
                     Spindle((Pivot[0] + 0.0860, Pivot[1] + Sign * 0.0560, Pivot[2] + 0.0820),
                             (1.0, 0.0, 0.0)), 0.0190, 0.0120, Segments=18)
        Kit.Cylinder('Head.Eye%s.Hood' % Side, 'RobotGraphite',
                     Spindle((Pivot[0] + 0.0820, Pivot[1] + Sign * 0.0560, Pivot[2] + 0.0820),
                             (1.0, 0.0, 0.0)), 0.0250, 0.0160, Inner=0.0192, Segments=18)
    Slab(Kit, 'Head.Lamp', 'LampEmissive', (Pivot[0] + 0.0820, Pivot[1], Pivot[2] + 0.0180), 0.0160,
         0.1500, 0.0280, 0.0100)
    Slab(Kit, 'Head.Crest', 'RobotGraphite', (Pivot[0] - 0.0200, Pivot[1], Pivot[2] + 0.1560), 0.1100,
         0.1600, 0.0240, 0.0160)


def TechnicianArm(Kit, Side, Sign, Lanes):
    """📝 One arm, built as a staircase of lanes.

       Shoulder, elbow and wrist each part on a plane across the arm, and the segment on the far side of
       that plane runs in its own lane: upper arm outboard, forearm inboard again, hand outboard. Two
       castings that fold towards each other can then pass without ever occupying the same cubic
       millimetre, which is the thing a drawing of a humanoid never has to worry about and a model does."""
    Shoulder0, Elbow0, Elbow1, Wrist0 = Lanes
    Up = Normalize(Subtract(Elbow0, Shoulder0))
    Fore = Normalize(Subtract(Wrist0, Elbow1))

    with Kit.On('%sShoulder' % Side):
        Barrel(Kit, '%sShoulder' % Side, 'RobotWhite', (0.0, Sign * 0.2965, Shoulder0[2]), (0.0, 1.0, 0.0),
               0.0820, 0.1200, Segments=24)
        Barrel(Kit, '%sShoulder.Stub' % Side, 'RobotGraphite', Add(Shoulder0, Scale(Up, 0.0500)), Up,
               0.0550, 0.1000, Segments=20)

    with Kit.On('%sUpperRoll' % Side):
        Casting(Kit, '%sUpper' % Side, 'RobotWhite', Add(Shoulder0, Scale(Up, 0.1010)), Elbow0,
                (0.1400, 0.1100), (0.1100, 0.0700), 0.0280, (0.0, 0.0, 1.0))
        Barrel(Kit, '%sUpper.Cuff' % Side, 'RobotGraphite', Add(Shoulder0, Scale(Up, 0.2000)), Up,
               0.0800, 0.0500, Segments=20)
        Barrel(Kit, '%sUpper.Elbow' % Side, 'RobotWhite', (Elbow0[0], Sign * 0.2940, Elbow0[2]),
               (0.0, 1.0, 0.0), 0.0700, 0.0750, Segments=24)

    with Kit.On('%sElbow' % Side):
        Barrel(Kit, '%sElbow' % Side, 'RobotWhite', (Elbow1[0], Sign * 0.2185, Elbow1[2]), (0.0, 1.0, 0.0),
               0.0700, 0.0740, Segments=24)
        Casting(Kit, '%sFore' % Side, 'RobotWhite', Elbow1, Add(Wrist0, Scale(Fore, -0.0600)),
                (0.1100, 0.0700), (0.0840, 0.0600), 0.0240, (0.0, 0.0, 1.0))
        Barrel(Kit, '%sFore.Cuff' % Side, 'RobotGraphite', Add(Wrist0, Scale(Fore, -0.0850)), Fore,
               0.0620, 0.0500, Segments=20)

    with Kit.On('%sWristRoll' % Side):
        Barrel(Kit, '%sWristRoll' % Side, 'RobotGraphite', Add(Wrist0, Scale(Fore, -0.0295)), Fore,
               0.0460, 0.0590, Segments=20)
        Barrel(Kit, '%sWristRoll.Face' % Side, 'RobotGraphite',
               (Wrist0[0], Sign * 0.2385, Wrist0[2]), (0.0, 1.0, 0.0), 0.0330, 0.0500, Segments=22)

    with Kit.On('%sWristBend' % Side):
        Barrel(Kit, '%sWrist' % Side, 'RobotWhite', (Wrist0[0], Sign * 0.2895, Wrist0[2]), (0.0, 1.0, 0.0),
               0.0460, 0.0500, Segments=22)


def BuildEngineTechnician():
    """📝 A two-armed service humanoid on a lifting pedestal: a driver on one flange, a parallel gripper on
       the other, a stereo head that looks where they work, and spare bits on its hip."""
    Kit = Part(
        'EngineTechnician',
        'Engine Technician Humanoid',
        'Two-armed service robot · lifting mobile pedestal · 5-axis arms with changeable flanges · '
        'driver spindle and parallel gripper · stereo camera head · hip holster of bits',
        'Humanoid engine-bay technician: two arms, a camera head and its own tools on a mobile pedestal.')

    Rise = Kit.Parameter('Torso.Lift', 0.320, 0.150, 0.420, 'how far the column raises the torso')
    Span = Kit.Parameter('Arm.Upper', 0.345, 0.280, 0.420, 'shoulder to elbow')
    Jaw = Kit.Parameter('Gripper.Open', 0.038, 0.020, 0.055, 'parallel gripper stroke per finger')

    Neck = (0.0, 0.0, Hip + 0.3300)
    Pivot = (0.0, 0.0, Hip + 0.4000)
    Arms = {}
    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        Arms[Side] = ((0.0000, Sign * 0.2965, Hip + 0.3200),      # shoulder, upper-arm lane
                      (0.2500, Sign * 0.2965, Hip + 0.0800),      # elbow, upper-arm lane
                      (0.2500, Sign * 0.2165, Hip + 0.0800),      # elbow, forearm lane
                      (0.5200, Sign * 0.2165, Hip + 0.0500))      # wrist, forearm lane
    Hands = {Side: (0.5200, (1.0 if Side == 'Left' else -1.0) * 0.2895, Hip + 0.0500)
             for Side in ('Left', 'Right')}

    Kit.Joint('Lift', (0.0, 0.0, Hip), (0.0, 0.0, 1.0), Kind='Prismatic', Limits=(-0.1400, Rise.Current),
              Note='pedestal column, bonnet height to sill height')
    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        Kit.Joint('Travel%s' % Side, (0.0, Sign * 0.3800, 0.0700), (0.0, 1.0, 0.0), None, 'Revolute',
                  (-Spin, Spin), 'drive roller')
    Kit.Joint('Waist', (0.0, 0.0, Hip), (0.0, 0.0, 1.0), 'Lift', 'Revolute', (-170.0, 170.0),
              'torso rotation')
    Kit.Joint('Neck', Neck, (0.0, 0.0, 1.0), 'Waist', 'Revolute', (-110.0, 110.0), 'head pan')
    Kit.Joint('Head', Pivot, (0.0, 1.0, 0.0), 'Neck', 'Revolute', (-45.0, 70.0), 'head tilt')
    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        Shoulder0, Elbow0, Elbow1, Wrist0 = Arms[Side]
        Kit.Joint('%sShoulder' % Side, (0.0, Sign * Lean, Shoulder0[2]), (0.0, 1.0, 0.0), 'Waist',
                  'Revolute', (-150.0, 110.0), 'shoulder pitch')
        Kit.Joint('%sUpperRoll' % Side, Shoulder0, Subtract(Elbow0, Shoulder0), '%sShoulder' % Side,
                  'Revolute', (-160.0, 160.0), 'upper arm roll')
        Kit.Joint('%sElbow' % Side, (Elbow1[0], Sign * 0.2565, Elbow1[2]), (0.0, 1.0, 0.0),
                  '%sUpperRoll' % Side, 'Revolute', (-20.0, 145.0), 'elbow')
        Kit.Joint('%sWristRoll' % Side, Elbow1, Subtract(Wrist0, Elbow1), '%sElbow' % Side, 'Revolute',
                  (-180.0, 180.0), 'forearm roll')
        Kit.Joint('%sWristBend' % Side, (Wrist0[0], Sign * 0.2635, Wrist0[2]), (0.0, 1.0, 0.0),
                  '%sWristRoll' % Side, 'Revolute', (-100.0, 100.0), 'wrist bend')
    Kit.Joint('Driver', Add(Hands['Right'], (0.1520, 0.0, 0.0)), (1.0, 0.0, 0.0), 'RightWristBend',
              'Revolute', (-Spin, Spin), 'screwdriving spindle')
    for Name, Sign in (('Inner', -1.0), ('Outer', 1.0)):
        Kit.Joint('Finger%s' % Name, Add(Hands['Left'], (0.1850, Sign * 0.0420, 0.0)), (0.0, Sign, 0.0),
                  'LeftWristBend', 'Prismatic', (-0.0220, Jaw.Current),
                  'gripper finger, opening outwards')

    ServiceBase(Kit)

    with Kit.On('Lift'):
        #-- the lift stage rides the rail on the FRONT of the column and reaches back over its top ------
        Casting(Kit, 'Stage', 'SatinAluminium', (0.2800, 0.0, 0.6200), (0.2800, 0.0, 0.9200),
                (0.1600, 0.2400), (0.1600, 0.2200), 0.0260, (1.0, 0.0, 0.0))
        Kit.Profile('Stage.Shoe', 'BrushedSteel', Section((0.1350, 0.0, 0.6800), (0.0, 0.0, 1.0)),
                    PolygonLoop([(0.0000, -0.0710), (0.0000, -0.0950), (0.1000, -0.0950),
                                 (0.1000, 0.0950), (0.0000, 0.0950), (0.0000, 0.0710),
                                 (0.0510, 0.0710), (0.0510, -0.0710)]), 0.2000)
        Slab(Kit, 'Stage.Plate', 'SatinAluminium', (0.1200, 0.0, 0.9500), 0.5200, 0.2400, 0.0600, 0.0220)
        Conduit(Kit, 'Stage.Spine', [(-0.1800, 0.0, 0.3700), (-0.2000, 0.0, 0.6000),
                                     (-0.1800, 0.0, 0.8400), (-0.1200, 0.0, 0.9500)], 0.0220, Rings=6)

    with Kit.On('Waist'):
        TechnicianTorso(Kit)

    with Kit.On('Neck'):
        Kit.Cylinder('Neck', 'RobotGraphite', FloorFrame(Neck), 0.0520, 0.0700, Segments=22)

    with Kit.On('Head'):
        TechnicianHead(Kit, Pivot)

    for Side, Sign in (('Left', 1.0), ('Right', -1.0)):
        TechnicianArm(Kit, Side, Sign, Arms[Side])

    #-- right hand: the driver, on the same changer the other four machines use ------------------------
    Right = Hands['Right']
    with Kit.On('RightWristBend'):
        ToolChanger(Kit, 'RightCoupler', Add(Right, (0.0460, 0.0, 0.0)), (1.0, 0.0, 0.0), 0.0340)
        Kit.Cylinder('RightDriver', 'RobotGraphite',
                     Spindle(Add(Right, (0.0960, 0.0, 0.0)), (1.0, 0.0, 0.0)), 0.0380, 0.0560,
                     Segments=22)
        Slab(Kit, 'RightDriver.Grip', 'GripRubber', Add(Right, (0.1340, 0.0, -0.0400)), 0.0700, 0.0460,
             0.0420, 0.0120)
    with Kit.On('Driver'):
        Kit.Cylinder('Spindle', 'BrushedSteel',
                     Spindle(Add(Right, (0.1520, 0.0, 0.0)), (1.0, 0.0, 0.0)), 0.0170, 0.0420,
                     Segments=18)
        Kit.Prism('Spindle.Bit', 'RobotGraphite',
                  Spindle(Add(Right, (0.1920, 0.0, 0.0)), (1.0, 0.0, 0.0)), 0.0095, 6, 0.0560)

    #-- left hand: a parallel gripper, jaws on their own slides ----------------------------------------
    Left = Hands['Left']
    with Kit.On('LeftWristBend'):
        ToolChanger(Kit, 'LeftCoupler', Add(Left, (0.0460, 0.0, 0.0)), (1.0, 0.0, 0.0), 0.0340)
        Slab(Kit, 'LeftGripper', 'RobotGraphite', Add(Left, (0.1300, 0.0, 0.0)), 0.0680, 0.1100, 0.0620,
             0.0120)
    for Name, Sign in (('Inner', -1.0), ('Outer', 1.0)):
        with Kit.On('Finger%s' % Name):
            Slab(Kit, 'Finger%s' % Name, 'SatinAluminium',
                 Add(Left, (0.1850, Sign * 0.0420, 0.0)), 0.0420, 0.0200, 0.0520, 0.0060)
            Slab(Kit, 'Finger%s.Pad' % Name, 'GripRubber',
                 Add(Left, (0.2180, Sign * 0.0420, 0.0)), 0.0280, 0.0240, 0.0640, 0.0080)

    Kit.Weld('Pedestal', 'Pedestal.*', 'Column', 'Column.*', 'Guard', 'Guard.*', 'Roller*.Axle')
    Kit.Weld('Stage', 'Stage.*')
    Kit.Weld('Waist', 'Torso', 'Torso.*', 'Holster', 'Holster.*')
    Kit.Weld('Head', 'Head.*')
    for Side in ('Left', 'Right'):
        Kit.Weld('%sShoulder' % Side, '%sShoulder.*' % Side)
        Kit.Weld('%sUpper' % Side, '%sUpper.*' % Side)
        Kit.Weld('%sElbow' % Side, '%sFore' % Side, '%sFore.*' % Side)
        Kit.Weld('%sWrist' % Side, '%sCoupler' % Side, '%sCoupler.Cone' % Side, '%sCoupler.Screw' % Side,
                 '%sCoupler.Port' % Side)
    Kit.Weld('RightDriver', 'RightDriver.*', 'RightCoupler.Plate')
    Kit.Weld('Spindle', 'Spindle.*')
    Kit.Weld('LeftGripper', 'LeftGripper.*', 'LeftCoupler.Plate')
    Kit.Weld('FingerInner', 'FingerInner.*')
    Kit.Weld('FingerOuter', 'FingerOuter.*')

    Service = Kit.Motion('Service', 20.0, True,
                         'lean into the bay: look down, run a screw out, take hold of the battery clamp')
    Service.Track('Lift', [(0.0, 0.0), (2.0, -0.12), (16.0, -0.12), (19.0, 0.0), (20.0, 0.0)])
    Service.Track('Waist', [(0.0, 0.0), (3.0, 14.0), (9.0, 14.0), (12.0, -16.0), (17.0, -16.0),
                            (20.0, 0.0)])
    Service.Track('Neck', [(0.0, 0.0), (3.0, 18.0), (9.0, 18.0), (12.0, -20.0), (17.0, -20.0),
                           (20.0, 0.0)])
    Service.Track('Head', [(0.0, 0.0), (2.0, 34.0), (17.0, 34.0), (20.0, 0.0)])
    Service.Track('RightShoulder', [(0.0, 0.0), (3.0, 16.0), (6.0, 24.0), (10.0, 10.0), (16.0, 8.0),
                                    (20.0, 0.0)])
    Service.Track('RightElbow', [(0.0, 0.0), (3.0, 10.0), (6.0, 26.0), (10.0, 6.0), (16.0, 12.0),
                                 (20.0, 0.0)])
    Service.Track('RightWristRoll', [(0.0, 0.0), (5.0, 24.0), (10.0, -18.0), (15.0, 20.0), (20.0, 0.0)])
    Service.Track('RightWristBend', [(0.0, 0.0), (4.0, 28.0), (9.0, 34.0), (14.0, 12.0), (20.0, 0.0)])
    Service.Track('Driver', [(0.0, 0.0), (4.0, 0.0), (9.0, 2200.0), (12.0, 2200.0), (16.0, 3000.0),
                             (20.0, 3000.0)])
    Service.Track('LeftShoulder', [(0.0, 0.0), (4.0, -8.0), (11.0, 22.0), (15.0, 18.0), (20.0, 0.0)])
    Service.Track('LeftElbow', [(0.0, 0.0), (4.0, 8.0), (11.0, 34.0), (15.0, 20.0), (20.0, 0.0)])
    Service.Track('LeftWristRoll', [(0.0, 0.0), (6.0, -26.0), (13.0, 18.0), (20.0, 0.0)])
    Service.Track('LeftWristBend', [(0.0, 0.0), (4.0, 20.0), (11.0, 38.0), (16.0, 10.0), (20.0, 0.0)])
    for Name in ('FingerInner', 'FingerOuter'):
        Service.Track(Name, [(0.0, 0.034), (5.0, 0.034), (8.0, 0.004), (14.0, 0.004), (17.0, 0.034),
                             (20.0, 0.034)])

    Stow = Kit.Motion('Stow', 8.0, False, 'arms in, head level, column down — how it travels the shop')
    Stow.Track('Lift', [(0.0, 0.0), (5.0, -0.14), (8.0, -0.14)])
    Stow.Track('Head', [(0.0, 30.0), (4.0, 0.0), (8.0, 0.0)])
    for Side in ('Left', 'Right'):
        Stow.Track('%sShoulder' % Side, [(0.0, 10.0), (4.0, -84.0), (8.0, -84.0)])
        Stow.Track('%sElbow' % Side, [(0.0, 10.0), (4.0, 96.0), (8.0, 96.0)])
        Stow.Track('%sWristBend' % Side, [(0.0, 20.0), (4.0, -30.0), (8.0, -30.0)])
    for Side in ('Left', 'Right'):
        Stow.Track('Travel%s' % Side, [(0.0, 0.0), (8.0, 540.0)])

    Kit.Note('Torso.Lift raises both arms and the head together.')
    Kit.Note('Gripper.Open drives the two fingers apart on their slides.')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                   5 · SPOT WELD ROBOT
#------------------------------------------------------------------------------------------------------------------------
# 📝 The body shop arm. Everything about it is heavier than the paint robot: cast limbs instead of covers, a
#    counterweight behind the shoulder, and on the flange a servo weld gun with a transformer bolted to it,
#    because a C-gun pulls thousands of amps through two copper caps about the size of a thumb.
#
#    It is bolted to the floor and it stays there — so the fixture it needs is a pedestal, the dress pack
#    that runs down the castings, and a tip dresser beside it to mill the caps back to shape every so often.
#
#    The whole arm is built on one idiom, the same one the paint robot uses: every revolute joint is a FACE
#    joint. The parent ends in a knuckle, the child's bored hub sits beside it across a millimetre of air,
#    and the two castings live in lanes that step sideways as you go out the arm — base on the centreline,
#    upper arm offset one way, forearm stepped back almost to the middle. That is what a real six-axis arm
#    looks like from the end, and it is the only way the two links can turn without sharing metal.

GunGap = 0.0520      # open throat of the gun: the sheet goes in here

BaseLane = 0.0000    # the J1/J2 castings run down the centreline
UpperLane = 0.1610   # the upper arm is offset to one side of the shoulder knuckle
ForeLane = 0.0100    # ...and the forearm steps back, so the tool comes out almost on the centre


def WeldPedestal(Kit):
    """A grouted floor plate, the riser the arm bolts to, and the tip dresser standing beside it."""
    Slab(Kit, 'FloorPlate', 'BrushedSteel', (0.0, 0.0, 0.0120), 1.1000, 0.9000, 0.0240, 0.0400)
    Bolt = Kit.Cylinder('FloorPlate.Anchor', 'BrushedSteel',
                        FloorFrame((-0.4400, -0.3400, 0.0240)), 0.0160, 0.0400, Segments=12)
    Kit.Linear(Bolt, 2, (1.0, 0.0, 0.0), 0.8800)
    Bolt = Kit.Cylinder('FloorPlate.Anchor2', 'BrushedSteel',
                        FloorFrame((-0.4400, 0.3400, 0.0240)), 0.0160, 0.0400, Segments=12)
    Kit.Linear(Bolt, 2, (1.0, 0.0, 0.0), 0.8800)
    Casting(Kit, 'Riser', 'RobotGraphite', (0.0, 0.0, 0.0240), (0.0, 0.0, 0.3400),
            (0.5200, 0.5600), (0.5000, 0.5200), 0.0420, (1.0, 0.0, 0.0))
    Kit.Cylinder('Riser.Face', 'RobotGraphite', FloorFrame((0.0, 0.0, 0.3380)), 0.2500, 0.0220,
                 Segments=30)

    #-- the holding-down bolts stand OUTSIDE the base casting, or they are just buried steel -----------
    BoltRing(Kit, 'Riser.Screw', 'BrushedSteel', (0.0, 0.0, 0.3600), (0.0, 0.0, 1.0), 0.2180, 8, 0.0110,
             0.0080)

    #-- the tip dresser: a milling head on a stand, out where the arm can present the caps squarely ----
    #   It stands clear of the pedestal, so the only honest way to tie it back is the way a real cell
    #   does: a floor duct carrying its air and signal across to the robot plate.
    Stand = (-0.9400, 0.8400)
    Slab(Kit, 'Dresser', 'RobotGraphite', (Stand[0], Stand[1], 0.3600), 0.2000, 0.2000, 0.7200, 0.0260)
    Slab(Kit, 'Dresser.Foot', 'BrushedSteel', (Stand[0], Stand[1], 0.0120), 0.3200, 0.3200, 0.0240,
         0.0300)
    Kit.Cylinder('Dresser.Head', 'SatinAluminium', FloorFrame((Stand[0], Stand[1], 0.7200)), 0.0820,
                 0.0900, Segments=24)
    Kit.Cylinder('Dresser.Cutter', 'BrushedSteel', FloorFrame((Stand[0], Stand[1], 0.8100)), 0.0300,
                 0.0260, Inner=0.0120, Segments=18)
    Casting(Kit, 'Dresser.Brace', 'RobotGraphite', (Stand[0], Stand[1] - 0.1200, 0.0310),
            (Stand[0], Stand[1] - 0.0600, 0.3400), (0.1600, 0.0700), (0.1200, 0.0700), 0.0120,
            (1.0, 0.0, 0.0))
    Casting(Kit, 'Dresser.Duct', 'GalvanisedSteel', (-0.5000, 0.3800, 0.0640),
            (Stand[0] + 0.0200, Stand[1] - 0.0400, 0.0640), (0.0800, 0.1000), (0.0800, 0.1000), 0.0100,
            (0.0, 0.0, 1.0))


def WeldGun(Kit, Caption, Mount, Axis):
    """📝 A servo C-gun: transformer, the fixed arm that reaches round the panel, and the moving electrode.

       The C is the part people get wrong. It is not decoration — it is the return path for the weld
       current and the reaction frame for about 400 kg of electrode force, so it is a deep forged section
       that comes round in one plane and lands exactly opposite the moving cap. Model it anywhere else and
       the two caps meet in mid-air, which is a gun that cannot weld anything.

       The moving side is a ram in a bored guide, not a block floating above a cap: the guide is what the
       servo pushes against, and it is why the open throat you see is a stroke rather than a gap."""
    Unit = Normalize(Axis)
    Root = Add(Mount, Scale(Unit, 0.0600))
    Kit.Cylinder(Caption, 'RobotGraphite', Spindle(Mount, Unit), 0.0720, 0.0600, Segments=24)
    Slab(Kit, '%s.Transformer' % Caption, 'RobotGraphite',
         Add(Root, (0.0600, 0.0000, 0.1600)), 0.2600, 0.2200, 0.2000, 0.0280)
    Slab(Kit, '%s.Body' % Caption, 'RobotOrange', Add(Root, (0.0900, 0.0, 0.0)), 0.2200, 0.1600, 0.1800,
         0.0260)
    Barrel(Kit, '%s.Servo' % Caption, 'RobotGraphite', Add(Root, (0.0400, -0.1400, 0.0100)),
           (0.0, 1.0, 0.0), 0.0620, 0.1600, Segments=22)

    #-- the fixed arm: down the back of the gun, forward under the throat, then up to the lower cap ----
    Elbow = Add(Root, (0.1000, 0.0, -0.2600))
    Toe = Add(Root, (0.4200, 0.0, -0.2600))
    Kit.Profile('%s.Arm' % Caption, 'BrushedSteel', Section(Add(Root, (0.1000, 0.0, -0.0600)),
                                                            (0.0, 0.0, -1.0)),
                Outline([(-0.0320, -0.0620), (0.0320, -0.0620), (0.0320, 0.0620), (-0.0320, 0.0620)],
                        0.0140), 0.2300)
    Kit.Profile('%s.Arm.Reach' % Caption, 'BrushedSteel', Section(Elbow, (1.0, 0.0, 0.0)),
                Outline([(-0.0620, -0.0320), (0.0620, -0.0320), (0.0620, 0.0320), (-0.0620, 0.0320)],
                        0.0140), 0.3600, Start=-0.0400)
    Kit.Profile('%s.Arm.Post' % Caption, 'BrushedSteel', Section(Toe, (0.0, 0.0, 1.0)),
                Outline([(-0.0320, -0.0520), (0.0320, -0.0520), (0.0320, 0.0520), (-0.0320, 0.0520)],
                        0.0140), 0.1400, Start=-0.0500)
    Lower = Add(Toe, (0.0, 0.0, 0.0900))
    Kit.Cylinder('%s.Arm.Holder' % Caption, 'CopperElectrode', Spindle(Lower, (0.0, 0.0, 1.0)), 0.0240,
                 0.0420, Segments=20)
    Kit.Revolve('%s.Arm.Cap' % Caption, 'CopperElectrode',
                Spindle(Add(Lower, (0.0, 0.0, 0.0420)), (0.0, 0.0, 1.0)),
                Lathe([(0.0000, 0.0000), (0.0200, 0.0000), (0.0200, 0.0180), (0.0110, 0.0300),
                       (0.0000, 0.0300)]), 20)

    #-- and the head the moving electrode slides in: a bored guide, braced back to the transformer -----
    Waiting = Add(Lower, (0.0, 0.0, 0.0420 + 0.0600 + GunGap))     # where the moving cap waits
    Slab(Kit, '%s.Head' % Caption, 'RobotOrange', (Waiting[0] - 0.1600, Waiting[1], Waiting[2] + 0.1400),
         0.2200, 0.1200, 0.1000, 0.0180)
    Barrel(Kit, '%s.Guide' % Caption, 'RobotGraphite', (Waiting[0], Waiting[1], Waiting[2] + 0.1400),
           (0.0, 0.0, 1.0), 0.0520, 0.1300, 0.0304, Segments=24)
    return Waiting


def BuildSpotWeldRobot():
    """📝 A body-shop spot welder: a six-axis arm on a pedestal with a servo C-gun, its dress pack and the
       tip dresser that keeps the caps true."""
    Kit = Part(
        'SpotWeldRobot',
        'Spot Welding Robot',
        'Body-shop six-axis arm on a floor pedestal · servo C-gun with transformer and copper caps · '
        'dress pack down the castings · tip dresser · 1.9 m reach',
        'Heavy spot-welding robot on its pedestal, with a servo weld gun and a tip dresser.')

    Payload = Kit.Parameter('Arm.Reach', 1.900, 1.400, 2.400, 'nominal reach, pedestal face to gun')
    Throat = Kit.Parameter('Gun.Stroke', 0.052, 0.030, 0.080, 'open throat of the weld gun')
    Swing = Kit.Parameter('Base.Swing', 170.0, 90.0, 180.0, 'waist travel either way')

    Waist = (0.0, 0.0, 0.3600)
    Shoulder = (0.1600, 0.0, 0.7400)
    Elbow = (0.1600, 0.0, 1.5600)
    Wrist = (0.9000, ForeLane, 1.6400)
    Flange_ = (1.0920, ForeLane, 1.6400)
    Along = Normalize(Subtract(Wrist, Elbow))                      # the axis the forearm rolls about

    WeldPedestal(Kit)

    Kit.Joint('Waist', Waist, (0.0, 0.0, 1.0), Kind='Revolute', Limits=(-Swing.Current, Swing.Current),
              Note='axis 1')
    Kit.Joint('Shoulder', Shoulder, (0.0, 1.0, 0.0), 'Waist', 'Revolute', (-90.0, 130.0), 'axis 2')
    Kit.Joint('Elbow', Elbow, (0.0, 1.0, 0.0), 'Shoulder', 'Revolute', (-140.0, 80.0), 'axis 3')
    Kit.Joint('Roll', Elbow, Along, 'Elbow', 'Revolute', (-180.0, 180.0), 'axis 4')
    Kit.Joint('Bend', Wrist, (0.0, 1.0, 0.0), 'Roll', 'Revolute', (-125.0, 125.0), 'axis 5')
    Kit.Joint('Twist', Wrist, Subtract(Flange_, Wrist), 'Bend', 'Revolute', (-360.0, 360.0), 'axis 6')
    Kit.Joint('Gun', Add(Flange_, (0.5300, 0.0, 0.0)), (0.0, 0.0, -1.0), 'Twist', 'Prismatic',
              (-0.0060, Throat.Current), 'moving electrode closing on the sheet')

    #-- axis 1: the turret, its trunk up to the shoulder, and the knuckle axis 2 turns on -------------
    with Kit.On('Waist'):
        Kit.Cylinder('Base', 'RobotOrange', FloorFrame((0.0, 0.0, 0.3600)), 0.2000, 0.1400, Segments=30)
        Casting(Kit, 'Base.Trunk', 'RobotOrange', (0.0, 0.0, 0.4800), Shoulder,
                (0.3800, 0.1580), (0.3000, 0.1580), 0.0460, (1.0, 0.0, 0.0))
        Knuckle(Kit, 'Base.Knuckle', 'RobotOrange', (Shoulder[0], BaseLane, Shoulder[2]), (0.0, 1.0, 0.0),
                0.1700, 0.1600)
        Slab(Kit, 'Base.Box', 'RobotGraphite', (-0.2000, 0.0, 0.5600), 0.1600, 0.3000, 0.2400, 0.0260)

    #-- axis 2: the upper arm, in its own lane beside the knuckle, with the counterweight behind ------
    with Kit.On('Shoulder'):
        Barrel(Kit, 'Upper.Hub', 'RobotOrange', (Shoulder[0], UpperLane, Shoulder[2]), (0.0, 1.0, 0.0),
               0.1600, 0.1600, Segments=26)
        Casting(Kit, 'Upper', 'RobotOrange', (Shoulder[0], UpperLane, Shoulder[2]),
                (Elbow[0], UpperLane, Elbow[2]), (0.3000, 0.1560), (0.2600, 0.1500), 0.0480,
                (1.0, 0.0, 0.0), (0.45, 0.2600, 0.1560))
        Knuckle(Kit, 'Upper.Elbow', 'RobotOrange', (Elbow[0], UpperLane, Elbow[2]), (0.0, 1.0, 0.0),
                0.1500, 0.1600)
        Slab(Kit, 'Upper.Weight', 'RobotGraphite', (-0.0600, UpperLane, 0.8400), 0.2600, 0.1500, 0.2800,
             0.0320)
        Barrel(Kit, 'Upper.Motor', 'RobotGraphite', (0.1200, UpperLane + 0.1400, Elbow[2]),
               (0.0, 1.0, 0.0), 0.0900, 0.1400, Segments=22)
        Conduit(Kit, 'Upper.Loom', [(0.0200, UpperLane, 0.9800), (0.0000, UpperLane, 1.1200),
                                    (0.0000, UpperLane, 1.3400), (0.0300, UpperLane, 1.4900)],
                0.0420, Rings=6)

    #-- axis 3: the forearm, stepped back inboard of the elbow knuckle --------------------------------
    ForeEnd = Add(Wrist, Scale(Along, -0.1690))
    with Kit.On('Elbow'):
        Barrel(Kit, 'Fore.Hub', 'RobotOrange', (Elbow[0], ForeLane, Elbow[2]), (0.0, 1.0, 0.0),
               0.1400, 0.1400, Segments=26)
        Casting(Kit, 'Fore', 'RobotOrange', (Elbow[0], ForeLane, Elbow[2]), ForeEnd,
                (0.2600, 0.1400), (0.1700, 0.1200), 0.0400, (0.0, 0.0, 1.0))
        Conduit(Kit, 'Fore.Dress', [(0.2600, ForeLane - 0.0920, 1.6000),
                                    (0.4500, ForeLane - 0.0920, 1.6200),
                                    (0.6600, ForeLane - 0.0920, 1.6300)], 0.0340, Rings=5)

    #-- axes 4, 5 and 6: roll along the forearm, bend across it, twist out to the flange ---------------
    with Kit.On('Roll'):
        Barrel(Kit, 'Wrist', 'RobotOrange', Add(Wrist, Scale(Along, -0.0800)), Along, 0.0860, 0.1760,
               Segments=24)
        Barrel(Kit, 'Wrist.Face', 'RobotOrange', (Wrist[0], 0.0580, Wrist[2]), (0.0, 1.0, 0.0),
               0.0450, 0.0960, Segments=22)

    with Kit.On('Bend'):
        Barrel(Kit, 'WristBend', 'RobotOrange', (Wrist[0], 0.1470, Wrist[2]), (0.0, 1.0, 0.0),
               0.0820, 0.0800, Segments=24)
        Slab(Kit, 'WristBend.Yoke', 'RobotOrange', (0.9800, 0.0785, Wrist[2]), 0.0600, 0.1810, 0.1400,
             0.0200)

    with Kit.On('Twist'):
        Kit.Cylinder('WristTwist', 'RobotOrange',
                     Spindle((1.0110, ForeLane, Wrist[2]), (1.0, 0.0, 0.0)), 0.0620, 0.0800, Segments=24)
        Tool = ToolChanger(Kit, 'Coupler', Flange_, (1.0, 0.0, 0.0), 0.0540)
        Waiting = WeldGun(Kit, 'Gun', Tool, (1.0, 0.0, 0.0))

    with Kit.On('Gun'):
        Kit.Cylinder('Electrode', 'CopperElectrode', Spindle(Waiting, (0.0, 0.0, 1.0)), 0.0240, 0.0420,
                     Segments=20)
        Kit.Revolve('Electrode.Cap', 'CopperElectrode', Spindle(Waiting, (0.0, 0.0, -1.0)),
                    Lathe([(0.0000, 0.0000), (0.0200, 0.0000), (0.0200, 0.0180), (0.0110, 0.0300),
                           (0.0000, 0.0300)]), 20)
        Shaft(Kit, 'Electrode.Ram', 'BrushedSteel', (Waiting[0], Waiting[1], Waiting[2] + 0.0360),
              (0.0, 0.0, 1.0), 0.0300, 0.1900)

    Kit.Weld('FloorPlate', 'FloorPlate.*', 'Riser', 'Riser.*', 'Dresser.Foot')
    Kit.Weld('Dresser', 'Dresser.Head', 'Dresser.Cutter', 'Dresser.Brace', 'Dresser.Duct')
    Kit.Weld('Base', 'Base.*')
    Kit.Weld('Upper', 'Upper.*')
    Kit.Weld('Fore', 'Fore.*')
    Kit.Weld('Wrist', 'Wrist.*')
    Kit.Weld('WristBend', 'WristBend.*')
    Kit.Weld('WristTwist', 'Coupler', 'Coupler.*', 'Gun', 'Gun.*')
    Kit.Weld('Electrode', 'Electrode.*')

    Weld = Kit.Motion('WeldSequence', 15.0, True,
                      'four spots down a flange: index, close, hold, open')
    Weld.Track('Waist', [(0.0, -26.0), (2.0, -14.0), (5.0, -2.0), (8.0, 10.0), (11.0, 22.0),
                         (14.0, -26.0), (15.0, -26.0)])
    Weld.Track('Shoulder', [(0.0, 12.0), (2.0, 4.0), (5.0, 0.0), (8.0, -4.0), (11.0, -8.0), (14.0, 12.0),
                            (15.0, 12.0)])
    Weld.Track('Elbow', [(0.0, -16.0), (2.0, -6.0), (5.0, -2.0), (8.0, 2.0), (11.0, 6.0), (14.0, -16.0),
                         (15.0, -16.0)])
    Weld.Track('Roll', [(0.0, 0.0), (5.0, -14.0), (11.0, 14.0), (15.0, 0.0)])
    Weld.Track('Bend', [(0.0, 10.0), (2.0, 22.0), (8.0, 26.0), (11.0, 18.0), (15.0, 10.0)])
    Weld.Track('Twist', [(0.0, 0.0), (5.0, 12.0), (11.0, -12.0), (15.0, 0.0)])
    Weld.Track('Gun', [(0.0, 0.0), (2.2, 0.0), (2.6, 0.046), (3.4, 0.046), (3.8, 0.0),
                       (5.2, 0.0), (5.6, 0.046), (6.4, 0.046), (6.8, 0.0),
                       (8.2, 0.0), (8.6, 0.046), (9.4, 0.046), (9.8, 0.0),
                       (11.2, 0.0), (11.6, 0.046), (12.4, 0.046), (12.8, 0.0), (15.0, 0.0)])

    #-- and the pose that takes the caps to the dresser. The cutter has to end up BETWEEN the two caps,
    #   which is why the squeeze here is 18 mm and not the 46 mm of a weld: any more and the moving cap
    #   would mill its way through the disc instead of being cut by it.
    Dress = Kit.Motion('TipDress', 12.0, False, 'take the caps to the dresser and mill them true')
    Dress.Track('Waist', [(0.0, 0.0), (3.0, 137.8), (9.0, 137.8), (12.0, 0.0)])
    Dress.Track('Shoulder', [(0.0, 0.0), (3.0, 1.8), (9.0, 1.8), (12.0, 0.0)])
    Dress.Track('Elbow', [(0.0, 0.0), (3.0, 66.0), (9.0, 66.0), (12.0, 0.0)])
    Dress.Track('Bend', [(0.0, 0.0), (3.0, -67.8), (9.0, -67.8), (12.0, 0.0)])
    Dress.Track('Gun', [(0.0, 0.0), (4.0, 0.0), (4.6, 0.018), (8.0, 0.018), (8.6, 0.0), (12.0, 0.0)])

    Kit.Note('Gun.Stroke is the throat the WeldSequence clip closes and opens.')
    Kit.Note('Arm.Reach scales the published reach note, not the castings.')
    return Kit

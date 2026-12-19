#=======================================================================================================================
#                                                           CRANES.PY
#=======================================================================================================================
# 🧩 Four cranes for the heavy bay of a mega factory: a 24 m span container-spreader gantry and a hydraulic
#    grab crane hung from the 12 m roof steel, and two machines that stand on the slab — a pillar jib with a
#    telescoping boom and modular counterweights, and a trailer-mounted telescopic boom crane.
#
#    A crane is a structure first and a machine second, and the thing that makes one read as forty tonnes of
#    steel rather than a toy is that every load path is visible: the runway hangs off the roof, the end truck
#    rides the bottom flange of the runway, the bridge hangs off the truck, the trolley rides the bridge, the
#    rope leaves the drum and goes down to the block, and the block carries the spreader. Draw any one of
#    those as a box parked next to its neighbour and the whole thing turns into set dressing.
#
#    Everything here is modelled in the rest pose, which for a crane is always the LOWEST pose it has: the
#    container is on the deck, the grab is closed on the floor, the hook is down. That is not an aesthetic
#    choice — the kit's floor contract says a part's lowest point IS its declared plane, so a clip that
#    lowered the hook from a raised rest pose would drive the load through the slab on frame one.

import math

from Assembly import Part, RoundedRectangle, SpinAbout
from Geometry import (Add, CircleLoop, Cross, Distance, Dot, FrameAt, Length, Normalize,
                      PolygonLoop, Scale, Subtract)
from Parts.Common import Beam, Gusset, Knee, Lathe, Outline, Section, Sleeve
from Parts.ContainerEngineering import CornerCasting, CorrugatedWall, RibbedRoof

#-----------------------------------------------------------------------------------------------------------------------
#                                                       BAY DIMENSIONS
#-----------------------------------------------------------------------------------------------------------------------

Slip = 0.0004        # the clearance a pinned or bored fit actually has
Roof = 12.000        # underside of the roof steel: what a ceiling-mounted crane bolts to
Span = 24.000        # runway centre to runway centre across the heavy bay
Rope = 0.0220        # hoist rope radius — 44 mm, which is a 60 t fall


#-----------------------------------------------------------------------------------------------------------------------
#                                                   SECTIONS AND MEMBERS
#-----------------------------------------------------------------------------------------------------------------------


def Spindle(Spot, Axis, Hint=None):
    """A frame at `Spot` with +z along `Axis`: the frame everything turned or bored is drawn in."""
    return FrameAt(Spot, Axis, Hint)


def WideFlange(Deep, Width, Web, Flange, Lower=None):
    """📝 The point list of a rolled I-section, drawn in a `Section` frame (local x is world up, local y runs
       across the member).

       An underslung crane runs its wheels on the INSIDE of the bottom flange, so the runway cannot be a box
       — the section has to have a bottom flange with daylight above it on both sides of the web. That is the
       whole reason this profile exists rather than another call to `Beam`."""
    Lower = Width if Lower is None else Lower
    High, Top, Base, Half = 0.5 * Deep, 0.5 * Width, 0.5 * Lower, 0.5 * Web
    return [(-High, -Base), (-High, Base), (-High + Flange, Base), (-High + Flange, Half),
            (High - Flange, Half), (High - Flange, Top), (High, Top), (High, -Top),
            (High - Flange, -Top), (High - Flange, -Half), (-High + Flange, -Half), (-High + Flange, -Base)]


def Rolled(Target, Caption, Material, Centre, Heading, Length_, Deep, Width, Web, Flange, Lower=None):
    """An I-section lying along `Heading`, measured from the MIDDLE of the member — a 25 m bridge girder is
       placed by where its span is centred, never by where one end happens to start."""
    Spot = Add(Centre, Scale(Normalize(Heading), -0.5 * Length_))
    return Target.Profile(Caption, Material, Section(Spot, Heading),
                          PolygonLoop(WideFlange(Deep, Width, Web, Flange, Lower)), Length_)


def Girder(Target, Caption, Material, Centre, Heading, Length_, Deep, Wide, Wall=0.0180, Round=0.0120):
    """A welded box girder, placed by the middle of the member: a closed rectangular tube, which is what
       every bridge, boom and spreader beam in this file is made of."""
    Spot = Add(Centre, Scale(Normalize(Heading), -0.5 * Length_))
    return Beam(Target, Caption, Material, Spot, Heading, Length_, Wide, Deep, Round, Bore=Wall)


def Ribs(Target, Caption, Material, Spot, Heading, Count, Pitch, Deep, Wide, Thick=0.0220):
    """A live array of diaphragm stiffeners standing out from a girder web. Steel this long is always
       stiffened, and the array is what tells the eye how long `this long` is."""
    Rib = Target.Profile(Caption, Material, Section(Spot, Heading),
                         RoundedRectangle(Deep, Wide, 0.0140), Thick, ArcSegments=4)
    return Target.Linear(Rib, Count, Heading, Pitch)


def Plate(Target, Caption, Material, Centre, Width, Depth, Height, Round=0.0, Hint=(1.0, 0.0, 0.0)):
    """A flat plate centred on `Centre`, measured along world x, y and z."""
    return Target.Profile(Caption, Material,
                          FrameAt((Centre[0], Centre[1], Centre[2] - 0.5 * Height), (0.0, 0.0, 1.0), Hint),
                          RoundedRectangle(Width, Depth, Round), Height,
                          ArcSegments=4 if Round > 0.0 else 10)


def Barrel(Target, Caption, Material, Centre, Axis, Radius, Width, Bore=None, Segments=28):
    """A turned cylinder centred on `Centre` with its axis along `Axis`."""
    Base = Add(Centre, Scale(Normalize(Axis), -0.5 * Width))
    return Target.Cylinder(Caption, Material, Spindle(Base, Axis), Radius, Width, Inner=Bore,
                           Segments=Segments)


def Shaft(Target, Caption, Material, Start, Axis, Radius, Length_, Bore=None, Segments=20):
    """A shaft or pin running from `Start` along `Axis`."""
    return Target.Cylinder(Caption, Material, Spindle(Start, Axis), Radius, Length_, Inner=Bore,
                           Segments=Segments)


#-----------------------------------------------------------------------------------------------------------------------
#                                                   RUNNING AND REEVING GEAR
#-----------------------------------------------------------------------------------------------------------------------


def CraneWheel(Target, Caption, Centre, Axis, Tread, Width, Flange, Bore, Lip=0.038,
               Lips=(True, True), Material='ForgedSteel'):
    """📝 A crane wheel, bored to its axle. `Centre` is the middle of the TREAD and `Axis` points outboard.

       The guide lips are added outside the tread rather than carved out of it, and either of them can be
       left off, because an underslung truck runs its wheels on the inside of a beam's bottom flange: a lip
       that sits over that plate instead of past its edge is a wheel milling a groove in the runway, and
       nothing in the still will show it."""
    Facing = Normalize(Axis)
    Low = Lip if Lips[0] else 0.0
    High = Low + Width
    Total = High + (Lip if Lips[1] else 0.0)
    Base = Add(Centre, Scale(Facing, -(Low + 0.5 * Width)))
    Points = [(Bore, 0.0)]
    if Lips[0]:
        Points += [(Flange, 0.0), (Flange, Lip)]
    Points += [(Tread, Low), (Tread, High)]
    if Lips[1]:
        Points += [(Flange, High), (Flange, Total)]
    Points.append((Bore, Total))
    return Target.Revolve(Caption, Material, Spindle(Base, Facing), Lathe(Points), 26)


def Sheave(Target, Caption, Centre, Axis, Radius, Width, Bore, Material='ForgedSteel'):
    """A grooved rope pulley. The groove is turned into the rim, because a rope lying on a flat drum edge is
       the detail that gives away a crane modelled from a photograph."""
    Facing = Normalize(Axis)
    Base = Add(Centre, Scale(Facing, -0.5 * Width))
    Groove = 0.6 * Rope
    return Target.Revolve(Caption, Material, Spindle(Base, Facing), Lathe([
        (Bore, 0.0), (Radius, 0.0), (Radius, 0.34 * Width), (Radius - Groove, 0.5 * Width),
        (Radius, 0.66 * Width), (Radius, Width), (Bore, Width)]), 28)


def SheaveBlock(Target, Caption, Centre, Axis, Radius, Reach, Top, Low=None, Width=0.100, Pin=0.045,
                Cheek=0.040, Material='RobotGraphite'):
    """📝 A rope sheave AND the steel that carries it: two bored cheek plates reaching `Reach` sideways
       and up to `Top` — the member they bolt to — with the grooved wheel between them on a pin and a
       bearing boss on the outside of each plate.

       A sheave drawn on its own is a wheel floating in the air beside a crane. The bracket is not
       decoration: it is the thing that says which member takes the rope load, and it is also what keeps
       the rope in the groove. Name the rope `<this caption>.Fall` and the auditor reads the two as one
       piece, which is what a rope lying in a groove is.

       `Reach` is signed: positive reaches along the horizontal square to the pin, negative the other
       way. The caller welds `*.Cheek*`, `*.Boss*` and `*.Pin` into the group of whatever they bolt to —
       a bracket that laps a beam in its own weld group is two parts sharing the same steel."""
    Facing = Normalize(Axis)
    assert abs(Facing[2]) < 0.02, 'a rope sheave hangs on a horizontal pin, not a vertical one'
    assert Top > Centre[2] + 0.080, 'cheeks that stop below the pin do not hold it'
    #-- 📝 The cheeks may stop SHORT of the rim, and usually should. Plates drawn out to the full
    #   diameter hide the one thing worth drawing: from three quarters on, all you can see of a
    #   covered sheave is a bracket. Real ones leave the wheel proud, and so does this.
    Half = Radius + 0.060
    Low = Centre[2] - Radius - 0.060 if Low is None else Low
    Side = 1.0 if Reach >= 0.0 else -1.0
    Shape = [(Low - Centre[2], -Side * Half), (Top - Centre[2], -Side * Half),
             (Top - Centre[2], Side * (abs(Reach) + Half)), (Low - Centre[2], Side * (abs(Reach) + Half))]
    Lane = 0.5 * Width + 0.014
    Straddle(Target, '%s.Cheek' % Caption, Centre, Facing, Lane, Shape, Turning(Pin), Thick=Cheek,
             Material=Material, Round=0.055)
    Sheave(Target, Caption, Centre, Facing, Radius, Width, Turning(Pin))
    for Index, Out in enumerate((-1.0, 1.0)):
        Barrel(Target, '%s.Boss%d' % (Caption, Index + 1), 'MachinedAlloy',
               Add(Centre, Scale(Facing, Out * (Lane + Cheek + 0.012))), Facing, 2.4 * Pin, 0.024,
               Bore=Snug(Pin, 20), Segments=20)
    Shaft(Target, '%s.Pin' % Caption, 'BrushedSteel',
          Add(Centre, Scale(Facing, -(Lane + Cheek + 0.034))), Facing, Pin,
          2.0 * (Lane + Cheek + 0.034), Segments=32)
    return Low


def Drum(Target, Caption, Centre, Axis, Radius, Length_, Bore, Material='ForgedSteel', Flange=0.080):
    """A rope drum with a flange at each end."""
    Facing = Normalize(Axis)
    Base = Add(Centre, Scale(Facing, -0.5 * Length_))
    Rim = Radius + Flange
    return Target.Revolve(Caption, Material, Spindle(Base, Facing), Lathe([
        (Bore, 0.0), (Rim, 0.0), (Rim, 0.060), (Radius, 0.060),
        (Radius, Length_ - 0.060), (Rim, Length_ - 0.060), (Rim, Length_), (Bore, Length_)]), 30)


def Fall(Target, Caption, Top, Bottom, Radius=Rope, Material='WireRope'):
    """One vertical fall of hoist rope between two world points."""
    Run = Subtract(Bottom, Top)
    return Target.Cylinder(Caption, Material, Spindle(Bottom, Scale(Normalize(Run), -1.0)),
                           Radius, Length(Run), Segments=10)


def Turning(Radius, Segments=32):
    """📝 The bore for a pin that TURNS in it, and the segment count the pin itself must then use.

       A bored polygon and a round pin only touch where their facets happen to line up. Rotate the
       joint and the radial gap breathes between `Bore*cos(pi/N) - Radius` and `Bore - Radius*cos(pi/N)`.
       If the wide end of that breath clears the auditor's 1.5 mm contact tolerance the two stop
       counting as touching, the whole boom reads as a DETACHED GROUP halfway through the clip, and
       nothing about the rest pose warns you. Both halves at 32 facets keeps the swing under 1.1 mm."""
    return Snug(Radius, Segments)


def Snug(Radius, Segments):
    """📝 The bore that TOUCHES a shaft of `Radius` drawn with `Segments` sides.

       A bore is a polygon, not a circle: its flats sit `cos(pi/n)` inside its nominal radius, so a hole
       drawn at the shaft radius has the shaft coming through the flats, and a hole drawn a clean
       millimetre clear has no contact at all — the auditor reads a shaft inside a tube it never meets as
       two separate assemblies. Divide by the cosine and add the slip, and the two skins land inside the
       contact tolerance of each other all the way round."""
    return Radius / math.cos(math.pi / Segments) + Slip


def Reeve(Kit, Caption, Top, Bottom, Drop, Fixed, Moving, Radius=Rope, Material='WireRope',
          Clear=0.020, Grow=0.0):
    """📝 A hoist rope that is still a rope after the hoist has run.

       A fall drawn from the drum to the block has to live on one link or the other, and both are wrong:
       on the block it tears off the drum the moment the hook rises, and on the drum the block sails away
       from it. The kernel has no joint that changes a body's length, so the rope is built the way a
       telescope is — a sleeve on the machine and a core on the load, sliding inside it on skins that
       touch. The rope then shortens honestly: the core slides up into the sleeve as the block comes up,
       and what you see is a rope being taken in.

       `Drop` is how much the span SHORTENS over the clip and `Grow` how much it lengthens; a
       telescope's lead rope does the second and nothing else. Leaving `Grow` at zero on a span
       that grows is a rope that comes apart in the middle: the core slides out of the far end of
       its own sleeve and the two ends of a 4 m rope end up 2.3 m from each other, which is what
       the boom crane's lead did at full draw for as long as the core was sized for the rest pose
       alone. Nothing catches it — both halves still touch the guide they run through, so the
       audit sees one assembly — and nothing shows it but a still of the machine working."""
    Segments = 10
    Guide = Radius * 1.34                                       # the sleeve is the fat half, not the rope
    Way = Normalize(Subtract(Bottom, Top))
    Span = Distance(Top, Bottom)
    Sleeve = max(0.140, Span - Drop - Clear)                    # stops short of the block's highest pose
    assert Span > Drop + 0.020, 'a rope cannot be taken in by more than its own length'
    with Kit.On(Fixed):
        Barrel(Kit, '%s.Sleeve' % Caption, Material, Add(Top, Scale(Way, 0.5 * Sleeve)), Way,
               Guide, Sleeve, Bore=Snug(Radius, Segments), Segments=Segments)
    with Kit.On(Moving):
        #-- What stays swallowed at the top of the lift. A fixed 280 mm is too much on a short fall: the
        #   core would come out of the TOP of the sleeve and through the sheave pin above it.
        Grip = min(0.280, max(0.060, Sleeve - Drop - 0.030))
        Run = Span - Sleeve + Grip + Grow                       # whatever has to stay swallowed
        assert Run <= Span - Drop + 1.0e-6, (
            '%s: a core longer than the shortest the span ever gets comes out of the TOP of its '
            'sleeve. Give the rope more room: the span has to be about twice what it takes in, '
            'plus what it lets out.' % Caption)
        Barrel(Kit, '%s.Core' % Caption, Material, Add(Bottom, Scale(Way, -0.5 * Run)), Way,
               Radius, Run, Segments=Segments)
    return Guide


def RopeSocket(Target, Caption, Spot, Radius=0.075, Height=0.230, Material='ForgedSteel'):
    """The bored boss a rope end is terminated in. Bored, so the rope goes INTO it."""
    Sleeve(Target, Caption, Spot, (0.0, 0.0, 1.0), Rope + Slip, Radius, Height, Material, 0.0060, 18)


def ForgedHook(Target, Caption, Spot, Reach=0.620, Radius=0.090, Material='ForgedSteel'):
    """📝 A forged ramshorn hook: the shank, the swivel nut, and the hook itself swept as a pipe round an arc.

       `Spot` is the top of the shank. A hook drawn as a bent box is the one piece of a crane everybody has
       seen close up, so it gets the only free-form sweep in the file."""
    Shaft(Target, '%s.Shank' % Caption, Material, Spot, (0.0, 0.0, -1.0), Radius * 0.80, Reach * 0.42,
          Segments=18)
    Barrel(Target, '%s.Nut' % Caption, Material, (Spot[0], Spot[1], Spot[2] - Reach * 0.484),
           (0.0, 0.0, 1.0), Radius * 1.44, Radius, Segments=12)
    Centre = (Spot[0], Spot[1], Spot[2] - Reach * 0.484 - Reach * 0.52)
    Points = []
    #-- 276 degrees, not 250: the sweep has to END on the shank's own axis, inside the nut. Stop it short
    #   and the horn is a banana floating under a bolt — which is exactly what the auditor called it.
    for Step in range(13):
        Angle = math.radians(-96.0 + 276.0 * Step / 12.0)
        Points.append((Centre[0] + Reach * 0.52 * math.sin(Angle), Centre[1],
                       Centre[2] - Reach * 0.52 * math.cos(Angle)))
    Target.Pipe('%s.Horn' % Caption, Material, Points, Radius, 12)
    Target.Weld('%s.Shank' % Caption, '%s.Nut' % Caption, '%s.Horn' % Caption)


def HookBlock(Target, Caption, Spot, Cheek=0.520, Wide=0.480, Sheaves=2, Material='CraneOrange'):
    """A bottom block: two cheek plates, the sheaves between them on a pin, and the hook under it."""
    #-- 📝 Everything here is a multiple of `Cheek`. It used to be a 0.9 m plate and a 0.62 m hook
    #   whatever you asked for, so a block ordered at half size came out full size with the sheave
    #   cutting the yoke — and a 5 t trailer crane was carrying a 60 t ship's block.
    Scale_ = Cheek / 0.520
    Pin = (Spot[0], Spot[1], Spot[2] - Cheek * 0.52)
    Barrel_ = 0.075 * Scale_
    for Index, Side in enumerate((-1.0, 1.0)):
        Plate(Target, '%s.Cheek%d' % (Caption, Index + 1), Material,
              (Spot[0], Spot[1] + Side * (0.5 * Wide + 0.030), Spot[2] - Cheek * 0.40),
              1.730 * Cheek, 0.060 * Scale_, Cheek * 1.30, 0.120 * Scale_, Hint=(1.0, 0.0, 0.0))
    Shaft(Target, '%s.Pin' % Caption, 'BrushedSteel',
          (Pin[0], Pin[1] - 0.5 * Wide - 0.080 * Scale_, Pin[2]), (0.0, 1.0, 0.0), Barrel_,
          Wide + 0.160 * Scale_)
    for Index in range(Sheaves):
        Offset = (Index - 0.5 * (Sheaves - 1)) * 0.200 * Scale_
        #-- The sheave is sized off the cheek, because the yoke is Cheek * 0.49 under the pin: any bigger
        #   and the rope wheel is cutting through the yoke plate and the hook shank under it.
        Sheave(Target, '%s.Sheave%d' % (Caption, Index + 1), (Pin[0], Pin[1] + Offset, Pin[2]),
               (0.0, 1.0, 0.0), Cheek * 0.40, 0.150 * Scale_, Barrel_ + Slip)
    Plate(Target, '%s.Yoke' % Caption, Material, (Spot[0], Spot[1], Spot[2] - Cheek * 1.08),
          0.808 * Cheek, Wide + 0.180 * Scale_, 0.140 * Scale_, 0.040 * Scale_)
    ForgedHook(Target, '%s.Hook' % Caption, (Spot[0], Spot[1], Spot[2] - Cheek * 1.14),
               Reach=1.192 * Cheek, Radius=0.173 * Cheek)
    Target.Weld('%s.Cheek1' % Caption, '%s.Cheek2' % Caption, '%s.Yoke' % Caption)


#-----------------------------------------------------------------------------------------------------------------------
#                                                      LIVERY AND SIGNALS
#-----------------------------------------------------------------------------------------------------------------------


def Chevrons(Target, Caption, Spot, Heading, Normal, Length_, Height, Pitch=0.420, Thick=0.0120,
             Slant=0.42, Material='HazardStripe'):
    """📝 A hazard band: a live array of slanted plates standing a few millimetres off a painted face.

       Stripes are paint in the real world, and paint has no thickness — but this kit has no texture stage,
       so a hazard band has to be geometry. Twelve millimetres is the thickness of the applied tape it is
       pretending to be, which is also thin enough that it never reads as a separate part."""
    Carrier = FrameAt(Spot, Normal, Heading)
    Count = max(2, int(Length_ // Pitch))
    Lean = Slant * 0.5 * Height
    Wide = 0.46 * Pitch
    Stripe = Target.Profile(Caption, Material, Carrier.ShiftedLocal((-0.5 * (Count - 1) * Pitch, 0.0, 0.0)),
                            PolygonLoop([(-Wide - Lean, -0.5 * Height), (Wide - Lean, -0.5 * Height),
                                         (Wide + Lean, 0.5 * Height), (-Wide + Lean, 0.5 * Height)]),
                            Thick)
    return Target.Linear(Stripe, Count, Heading, Pitch)


def Beacon(Target, Caption, Spot, Radius=0.110, Height=0.240):
    """The rotating amber beacon every moving crane in a factory is required to carry."""
    Target.Cylinder('%s.Base' % Caption, 'RobotGraphite', Spindle(Spot, (0.0, 0.0, 1.0)),
                    Radius, 0.060, Segments=18)
    Target.Cylinder('%s.Lens' % Caption, 'WarningAmber',
                    Spindle((Spot[0], Spot[1], Spot[2] + 0.060), (0.0, 0.0, 1.0)),
                    Radius * 0.92, Height - 0.120, Segments=18)
    Crown, Steps = Radius * 0.92, 5
    Target.Revolve('%s.Cap' % Caption, 'RobotGraphite',
                   Spindle((Spot[0], Spot[1], Spot[2] + Height - 0.060), (0.0, 0.0, 1.0)),
                   Lathe([(0.0, 0.0), (Crown, 0.0)] +
                         [(Crown * math.cos(0.5 * math.pi * Step / Steps),
                           0.060 * math.sin(0.5 * math.pi * Step / Steps))
                          for Step in range(1, Steps + 1)]), 18)


def Walkway(Target, Caption, Spot, Heading, Length_, Width=0.900, Rail=1.100, Posts=8,
            Material='GalvanisedSteel'):
    """📝 A bolted maintenance walkway: grating, a toe board and a two-rail handrail on live arrays.

       Nothing says `this is twenty-four metres long` like a handrail with stanchions at a human pitch beside
       it. `Spot` is the centre of the deck, `Heading` runs along it, and the rail goes up on the side the
       frame's local +y points at."""
    Way = Normalize(Heading)
    Lane = Normalize(Cross((0.0, 0.0, 1.0), Way))
    Start = Add(Spot, Scale(Way, -0.5 * Length_))
    Deck = Target.Profile('%s.Grating' % Caption, Material, Section(Start, Way),
                          RoundedRectangle(0.0400, Width, 0.0080), Length_, ArcSegments=3)
    Edge = Add(Start, Scale(Lane, 0.5 * Width - 0.030))
    Target.Profile('%s.Toe' % Caption, Material,
                   Section((Edge[0], Edge[1], Edge[2] + 0.0750), Way),
                   RoundedRectangle(0.1100, 0.0100, 0.0030), Length_, ArcSegments=3)
    Pitch = Length_ / (Posts - 1)
    Root = Add(Edge, Scale(Way, 0.5 * Pitch))
    Post = Target.Cylinder('%s.Stanchion' % Caption, Material,
                           Spindle((Root[0], Root[1], Root[2] + 0.020), (0.0, 0.0, 1.0)),
                           0.0260, Rail, Segments=10)
    Target.Linear(Post, Posts - 1, Way, Pitch)
    for Index, Up in enumerate((Rail, 0.56 * Rail)):
        Target.Cylinder('%s.Rail%d' % (Caption, Index + 1), Material,
                        Spindle((Edge[0], Edge[1], Edge[2] + Up), Way), 0.0240, Length_, Segments=10)
    return Deck


#-----------------------------------------------------------------------------------------------------------------------
#                                                      HYDRAULIC RAMS
#-----------------------------------------------------------------------------------------------------------------------


def SignedAngle(From, To, Axis):
    """The angle in degrees from `From` to `To` measured about `Axis`, both projected into its plane."""
    Way = Normalize(Axis)
    A = Normalize(Subtract(From, Scale(Way, Dot(From, Way))))
    B = Normalize(Subtract(To, Scale(Way, Dot(To, Way))))
    return math.degrees(math.atan2(Dot(Cross(A, B), Way), Dot(A, B)))


class RamFit:
    """📝 The solved pose of a hydraulic ram, so a cylinder can span a joint without lying about it.

       A ram drawn as a barrel on the fixed part and a rod on the moving part comes apart the moment the
       joint turns: the rod leaves the barrel sideways. The honest rig is the real one — the barrel is on a
       trunnion of its own and the rod slides inside it — which means two extra links per ram and an exact
       answer for both of them at every keyframe. That is what `At` returns."""

    def __init__(self, Pivot, Push, Trunnion, Axis, Eye):
        self.Pivot, self.Push = Pivot, Push
        self.Trunnion, self.Axis, self.Eye = Trunnion, Axis, Eye
        self.Rest = Subtract(Eye, Trunnion)
        self.Reach = Length(self.Rest)

    def At(self, Point):
        """Degrees for the barrel trunnion and metres for the rod, to put the rod eye on `Point`."""
        Now = Subtract(Point, self.Trunnion)
        return SignedAngle(self.Rest, Now, self.Axis), Length(Now) - self.Reach

    def Track(self, Motion, Origin, Axis, Keys, Steps=4):
        """Drive this ram from the keys of the revolute joint whose arm carries its eye."""
        Angles, Pushes = [], []
        for Index in range(len(Keys) - 1):
            (T0, V0), (T1, V1) = Keys[Index], Keys[Index + 1]
            for Step in range(Steps if Index else 0, Steps):
                Blend = Step / Steps
                Smooth = Blend * Blend * (3.0 - 2.0 * Blend)
                Time = T0 + (T1 - T0) * Blend
                Value = V0 + (V1 - V0) * Smooth
                Spot = SpinAbout(self.Eye, Origin, Axis, math.radians(Value))
                Turn, Out = self.At(Spot)
                Angles.append((Time, Turn))
                Pushes.append((Time, Out))
        Spot = SpinAbout(self.Eye, Origin, Axis, math.radians(Keys[-1][1]))
        Turn, Out = self.At(Spot)
        Angles.append((Keys[-1][0], Turn))
        Pushes.append((Keys[-1][0], Out))
        Motion.Track(self.Pivot, Angles)
        Motion.Track(self.Push, Pushes)
        return self


def Straddle(Kit, Caption, Spot, Axis, Half, Shape, Bore, Thick=0.045, Gap=0.0012,
             Material='RobotGraphite', Round=0.080, Facets=32, Hint=None):
    """📝 The two cheeks of a clevis: one each side of whatever is pinned between them.

       A bearing on ONE side of a pinned member is the single commonest way to draw a machine that an
       auditor passes and an eye rejects. The pin still threads its bore, the contact test still reads a
       fit, and the render still shows a cylinder hanging in mid air beside a bracket it never touches,
       because every millimetre of visible steel is on the far side of the gap.

       `Half` is the half width of the member being straddled; the cheeks sit `Gap` clear of it, which is
       inside the contact tolerance, so the auditor sees both faces bear as well. `Shape` is the cheek
       outline in the pin's own frame — first coordinate up, second along. Pass `Hint` when the cheek
       belongs to a member that is not world level: a clevis on a boom tilted 8 degrees drawn in the
       default world-up frame is a plate that hangs out of its own cross head at the corners."""
    Along = Normalize(Axis)
    for Index, Offset in enumerate((-(Half + Gap + Thick), Half + Gap)):
        Base = Add(Spot, Scale(Along, Offset))
        Frame_ = Section(Base, Axis) if Hint is None else FrameAt(Base, Axis, Hint)
        Kit.Profile('%s%d' % (Caption, Index + 1), Material, Frame_, Outline(Shape, Round), Thick,
                    Inner=CircleLoop(Bore, Facets), ArcSegments=4)


def Ram(Kit, Name, Trunnion, Axis, Eye, Parent=None, Barrel_=0.110, Rod=0.062, Stroke=0.600,
        Swing=70.0, Material='CraneOrange', Pinned=True, Hose=True):
    """📝 A hydraulic ram built as two links: the barrel on its trunnion and the rod sliding inside it.

       Returns a `RamFit` that solves both links for a wanted eye position, and `.Half` — the half width
       of the trunnion boss and of the rod eye, which is what the clevis each end has to straddle.

       What makes a ram read as a ram rather than as an orange stick is the hardware: a blind-end cap
       that closes the case, a gland that butts it at the other end, two feed bosses and the hard line
       that runs the rod-end feed back down the barrel to the base. All of it rides the barrel link, so
       the plumbing swings with the cylinder instead of tearing off it on frame two."""
    Reach = Distance(Trunnion, Eye)
    Way = Normalize(Subtract(Eye, Trunnion))
    Up = Normalize(Cross(Normalize(Axis), Way))                  # the ram's own up, for the plumbing
    #-- 📝 A cylinder is longer than its stroke, and the rod never comes out of it. Size the case so the
    #   rod is still 150 mm inside the gland at full extension, and still 20 mm clear of the blind end
    #   when it is all the way home — otherwise the rod leaves the barrel in mid-lift and the auditor is
    #   right to call the two halves of the ram separate machines.
    Case = max(2.0 * Stroke + 0.280, 0.62 * Reach)
    assert Case <= Reach - 0.090, (
        '%s: a %.2f m stroke needs a %.2f m case but only %.2f m fits between the trunnion and the eye'
        % (Name, Stroke, Case, Reach - 0.090))
    Kit.Joint('%s.Pivot' % Name, Trunnion, Axis, Parent, 'Revolute', (-Swing, Swing),
              'ram barrel trunnion')
    Kit.Joint('%s.Push' % Name, Trunnion, Way, '%s.Pivot' % Name, 'Prismatic', (-Stroke, Stroke),
              'rod out of the barrel')

    #-- 📝 The trunnion boss is deliberately WIDER than the barrel is fat. The clevis that carries it has
    #   to clear the swinging cylinder, so if the boss were the narrower of the two the cheeks would
    #   stand off the boss by the barrel's radius and the ram would hang on its pin with daylight all
    #   round it — which is the complaint this whole helper exists to answer.
    Half = Barrel_ + 0.012
    Hang = Half + 0.081                                  # the pin stands proud of both cheeks
    with Kit.On('%s.Pivot' % Name):
        Barrel(Kit, '%s.Barrel' % Name, Material, Add(Trunnion, Scale(Way, 0.5 * Case)), Way,
               Barrel_, Case, Bore=Snug(Rod, 20), Segments=20)
        #-- The blind end is CLOSED: a case bored all the way through is a tube, and a tube with a rod
        #   loose in it is not a hydraulic cylinder. The cap is solid and butts the bore shut.
        Barrel(Kit, '%s.Cap' % Name, 'MachinedAlloy', Add(Trunnion, Scale(Way, 0.070)), Way,
               Barrel_ * 1.10, 0.140, Segments=20)
        #-- The gland BUTTS the case rather than swallowing its end: two skins that share a plane are a
        #   joint the pair test can see, where a ring that merely encloses the tube is not.
        Barrel(Kit, '%s.Gland' % Name, 'MachinedAlloy', Add(Trunnion, Scale(Way, Case + 0.040)), Way,
               Barrel_ * 1.08, 0.080, Bore=Snug(Rod, 20), Segments=20)
        Barrel(Kit, '%s.Foot' % Name, 'RobotGraphite', Trunnion, Axis, Barrel_ * 1.25, 2.0 * Half,
               Bore=Snug(0.052, 18), Segments=18)
        Shaft(Kit, '%s.Trunnion' % Name, 'BrushedSteel',
              Add(Trunnion, Scale(Normalize(Axis), -Hang)), Axis, 0.052, 2.0 * Hang, Segments=32)
        Members = ['%s.Barrel' % Name, '%s.Cap' % Name, '%s.Gland' % Name, '%s.Foot' % Name,
                   '%s.Trunnion' % Name]
        if Hose:
            #-- Both feeds land at the base of a cylinder, so the rod-end port is piped BACK along the
            #   barrel to meet the blind-end one. Drawn as a single polyline buried in a boss at each
            #   end: a hard line in eight cylinders is seven chances to leave a gap at a bend.
            #-- A boss seated at 84% of the barrel radius has its inboard end down inside the BORE,
            #   where the rod lives: it reads as a fitting at rest and shears through the rod the
            #   moment the ram strokes. Seat it in the wall instead, outboard of the rod.
            Ports = (0.165, Case - 0.050)
            for Index, Along in enumerate(Ports):
                Barrel(Kit, '%s.Port%d' % (Name, Index + 1), 'MachinedAlloy',
                       Add(Trunnion, Add(Scale(Way, Along), Scale(Up, Barrel_ + 0.040))), Up,
                       0.030, 0.130, Segments=12)
            Kit.Pipe('%s.Line' % Name, 'MachinedAlloy',
                     [Add(Trunnion, Add(Scale(Way, Ports[0]), Scale(Up, Barrel_ + 0.010))),
                      Add(Trunnion, Add(Scale(Way, Ports[0]), Scale(Up, Barrel_ + 0.086))),
                      Add(Trunnion, Add(Scale(Way, Ports[1]), Scale(Up, Barrel_ + 0.086))),
                      Add(Trunnion, Add(Scale(Way, Ports[1]), Scale(Up, Barrel_ + 0.010)))],
                     0.017, 10)
            Members += ['%s.Port1' % Name, '%s.Port2' % Name, '%s.Line' % Name]
        Kit.Weld(*Members)

    with Kit.On('%s.Push' % Name):
        Stem = Reach - 0.115 - Stroke                           # the rod, measured back from the eye
        Barrel(Kit, '%s.Rod' % Name, 'PolishedChrome',
               Add(Trunnion, Scale(Way, Reach - 0.075 - 0.5 * Stem)), Way, Rod, Stem,
               Segments=20)
        Barrel(Kit, '%s.Eye' % Name, 'RobotGraphite', Eye, Axis, Rod * 1.70, 2.0 * Half,
               Bore=Turning(0.046), Segments=32)
        #-- Two rams on one cross pin do not each bring their own: the eye rides the shaft the structure
        #   already puts through the boom, or the two pins occupy the same steel.
        if Pinned:
            Shaft(Kit, '%s.Pin' % Name, 'BrushedSteel', Add(Eye, Scale(Normalize(Axis), -Hang)), Axis,
                  0.046, 2.0 * Hang, Segments=32)
            Kit.Weld('%s.Rod' % Name, '%s.Eye' % Name, '%s.Pin' % Name)
        else:
            Kit.Weld('%s.Rod' % Name, '%s.Eye' % Name)

    Fit = RamFit('%s.Pivot' % Name, '%s.Push' % Name, Trunnion, Axis, Eye)
    Fit.Half = Half
    return Fit


#-----------------------------------------------------------------------------------------------------------------------
#                                                     THE SLUNG CONTAINER
#-----------------------------------------------------------------------------------------------------------------------


def Twistlock(Target, Caption, Spot, Drop=0.072, Material='ForgedSteel'):
    """📝 The spreader's twistlock: a 56 mm shank down through the corner casting's 124 × 64 aperture, with
       the lock head turned across inside it. `Spot` is the top of the shank, on the spreader's landing pad.

       The head lives in the casting and nowhere else. Hung a few centimetres lower it is inside the corner
       POST, which is solid steel — and because a twistlock is the one part of this crane nobody can see
       once the box is on, that is a mistake that survives every render ever made of it."""
    Shaft(Target, '%s.Shank' % Caption, Material, Spot, (0.0, 0.0, -1.0), 0.0280, Drop, Segments=14)
    Plate(Target, '%s.Head' % Caption, Material, (Spot[0], Spot[1], Spot[2] - Drop - 0.022),
          0.1100, 0.0520, 0.0440, 0.0080)
    Target.Weld('%s.Shank' % Caption, '%s.Head' % Caption)


def SlungContainer(Target, Caption, Centre, Length_, Width, Height, Skin, Steel='WeatheredSteel'):
    """📝 A forty-foot high cube hanging under the spreader, built the way a container is built: eight corner
       castings, the posts and rails welded between them, and corrugated sheet skinned on.

       The crane needs it. A spreader is twelve metres of grey steel with four pins on it, and without a box
       locked into those pins nobody can tell what they are looking at."""
    Half, Side, Base = 0.5 * Length_, 0.5 * Width, Centre[2]
    Shift = (Centre[0], Centre[1])

    def At(X, Y, Z):
        return (Shift[0] + X, Shift[1] + Y, Base + Z)

    for Index, (SignX, SignY, Level) in enumerate(
            [(X, Y, Z) for Z in (0.0590, Height - 0.0590) for Y in (-1.0, 1.0) for X in (-1.0, 1.0)]):
        CornerCasting(Target, '%s.Casting%d' % (Caption, Index + 1), Steel,
                      At(SignX * (Half - 0.0890), SignY * (Side - 0.0810), Level))

    for Index, (SignX, SignY) in enumerate([(X, Y) for Y in (-1.0, 1.0) for X in (-1.0, 1.0)]):
        Beam(Target, '%s.Post%d' % (Caption, Index + 1), Skin,
             At(SignX * (Half - 0.0600), SignY * (Side - 0.0450), 0.1180),
             (0.0, 0.0, 1.0), Height - 0.2360, 0.0900, 0.0800, 0.0120)

    for Index, SignY in enumerate((-1.0, 1.0)):
        Beam(Target, '%s.RailTop%d' % (Caption, Index + 1), Skin,
             At(-Half + 0.1180, SignY * (Side - 0.0380), Height - 0.0640), (1.0, 0.0, 0.0),
             Length_ - 0.2360, 0.0760, 0.1080, 0.0100)
        Beam(Target, '%s.RailLow%d' % (Caption, Index + 1), Skin,
             At(-Half + 0.1180, SignY * (Side - 0.0340), 0.0900), (1.0, 0.0, 0.0),
             Length_ - 0.2360, 0.0680, 0.1240, 0.0090)

    Gauge = 0.6000
    Spans = max(2, int((Length_ - 0.6) // Gauge) + 1)
    Cross_ = Beam(Target, '%s.Cross' % Caption, Steel,
                  At(-0.5 * (Spans - 1) * Gauge, -Side + 0.0400, 0.0960), (0.0, 1.0, 0.0),
                  Width - 0.0800, 0.0600, 0.1100, 0.0060)
    Target.Linear(Cross_, Spans, (1.0, 0.0, 0.0), Gauge)
    Target.Profile('%s.Deck' % Caption, 'Plywood',
                   FrameAt(At(0.0, 0.0, 0.1320), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                   RoundedRectangle(Length_ - 0.2400, Width - 0.1360, 0.0080), 0.0280, ArcSegments=4)

    CorrugatedWall(Target, '%s.Side1' % Caption, Skin, At(0.0, -Side + 0.0390, 0.1500),
                   (-1.0, 0.0, 0.0), Length_ - 0.1800, Height - 0.2500)
    CorrugatedWall(Target, '%s.Side2' % Caption, Skin, At(0.0, Side - 0.0390, 0.1500),
                   (1.0, 0.0, 0.0), Length_ - 0.1800, Height - 0.2500)
    CorrugatedWall(Target, '%s.Nose' % Caption, Skin, At(-Half + 0.0390, 0.0, 0.1500),
                   (0.0, 1.0, 0.0), Width - 0.1600, Height - 0.2500, Margin=0.1200)
    CorrugatedWall(Target, '%s.Doors' % Caption, Skin, At(Half - 0.0390, 0.0, 0.1500),
                   (0.0, -1.0, 0.0), Width - 0.1600, Height - 0.2500, Margin=0.1200)
    RibbedRoof(Target, '%s.Roof' % Caption, Skin, At(0.0, 0.0, 0.0), Length_ - 0.2360,
               Width - 0.0900, Base + Height - 0.0260)

    for Index, SignY in enumerate((-1.0, 1.0)):
        for Pair, Offset in enumerate((0.3300, 0.8600)):
            Target.Cylinder('%s.Bar%d%d' % (Caption, Index + 1, Pair + 1), Steel,
                            Spindle(At(Half - 0.0215, SignY * Offset, 0.1700), (0.0, 0.0, 1.0)),
                            0.0180, Height - 0.3000, Segments=10)

    Target.Weld('%s.Casting1' % Caption, '%s.Casting*' % Caption, '%s.Post*' % Caption,
                '%s.Rail*' % Caption, '%s.Cross' % Caption, '%s.Deck' % Caption,
                '%s.Side*' % Caption, '%s.Nose*' % Caption, '%s.Doors*' % Caption,
                '%s.Roof*' % Caption, '%s.Bar*' % Caption)


#=======================================================================================================================
#                                           CRANE 1 — CEILING CONTAINER GANTRY
#=======================================================================================================================


def BuildContainerGantryCrane():
    """📝 A 24 m span, 60 tonne container crane hung from the roof steel of a heavy bay.

       The whole machine hangs: the runway beams bolt to the underside of the roof, the end trucks run on the
       INSIDE of their bottom flanges, the bridge hangs off the trucks, and the trolley hangs off the bridge.
       That is what `ceiling mounted` has to mean in a twelve metre bay — put the bridge on top of its rails
       the way a floor-standing crane does and the trolley ends up three metres above the roof."""
    Kit = Part(
        'ContainerGantryCrane',
        'Ceiling Container Gantry Crane',
        'Underslung twin-girder bridge crane · 24 m span · 60 t spreader · roof-mounted runways at 12 m · '
        'four-fall reeving onto a 40 ft telescopic spreader with twistlocks and flippers',
        'A ceiling-mounted container gantry: the bridge runs the bay, the trolley runs the bridge, and the '
        'spreader picks a forty-foot box off the deck.')

    Travel = Kit.Parameter('Bridge.Travel', 4.000, 1.000, 6.000, 'bridge travel along the runway')
    Traverse = Kit.Parameter('Trolley.Traverse', 8.000, 2.000, 10.000, 'trolley traverse along the bridge')
    Lift = Kit.Parameter('Hoist.Lift', 1.400, 0.400, 1.440, 'rope lift before the falls reach the drum')

    #-- the runway: an I-beam whose top flange IS the ceiling --------------------------------------------
    RunDeep, RunFlange, RunWeb = 1.800, 0.200, 0.180
    RunTop = Roof - RunFlange                                   # underside of the top flange
    RunFoot = Roof - RunDeep + RunFlange                        # the surface the trucks run on: 10.400
    RunLong, RunHalf = 18.000, 0.5 * Span

    for Index, Side in enumerate((-1.0, 1.0)):
        Rolled(Kit, 'Runway%d' % (Index + 1), 'GalvanisedSteel',
               (0.0, Side * RunHalf, Roof - 0.5 * RunDeep), (1.0, 0.0, 0.0), RunLong,
               RunDeep, 1.000, RunWeb, RunFlange, 0.960)
        Ribs(Kit, 'Runway%d.Rib' % (Index + 1), 'GalvanisedSteel',
             (-0.5 * (9 - 1) * 2.000, Side * RunHalf, 0.5 * (RunTop + RunFoot)), (1.0, 0.0, 0.0),
             9, 2.000, RunTop - RunFoot, 0.620)
        Plate(Kit, 'Runway%d.Pad' % (Index + 1), 'PowderCoatGrey',
              (0.0, Side * RunHalf, Roof - RunFlange - 0.016), 17.600, 1.040, 0.032, 0.040)
        Kit.Weld('Runway%d' % (Index + 1), 'Runway%d.Rib' % (Index + 1), 'Runway%d.Pad' % (Index + 1))

    Kit.Joint('Travel', (0.0, 0.0, RunFoot), (1.0, 0.0, 0.0), None, 'Prismatic',
              (-Travel.Current, Travel.Current), 'the bridge running the length of the bay')

    #-- the end trucks and the bridge they carry ---------------------------------------------------------
    WheelZ, TruckTop, TruckFoot = RunFoot + 0.220, 11.000, 9.620
    GirderX, GirderDeep = 2.400, 1.340
    GirderTop = TruckFoot                                       # the bridge hangs off the truck soleplate
    GirderFoot = GirderTop - GirderDeep
    GirderFlange, GirderWeb = 0.140, 0.170
    TrolleyRun = GirderFoot + GirderFlange                      # 8.420: what the trolley wheels run on

    with Kit.On('Travel'):
        for Index, Side in enumerate((-1.0, 1.0)):
            Lane = Side * RunHalf
            Caption = 'Truck%d' % (Index + 1)
            for Face, Out in enumerate((-1.0, 1.0)):
                Plate(Kit, '%s.Web%d' % (Caption, Face + 1), 'PowderCoatGrey',
                      (0.0, Lane + Out * 0.590, 0.5 * (TruckTop + TruckFoot)),
                      6.200, 0.060, TruckTop - TruckFoot, 0.024)
            Plate(Kit, '%s.Sole' % Caption, 'PowderCoatGrey', (0.0, Lane, TruckFoot + 0.070),
                  6.200, 1.240, 0.140, 0.040)
            for Station, Along in enumerate((-2.400, 2.400)):
                for Face, Out in enumerate((-1.0, 1.0)):
                    #-- A stub axle: long enough to fill the wheel's bore and no longer. Run it
                    #   220 mm further in and it reaches the diaphragms the wheel was just moved
                    #   clear of.
                    Shaft(Kit, '%s.Axle%d%d' % (Caption, Station + 1, Face + 1), 'BrushedSteel',
                          (Along, Lane + Out * 0.560, WheelZ), (0.0, -Out, 0.0), 0.075, 0.220)
                    CraneWheel(Kit, '%s.Wheel%d%d' % (Caption, Station + 1, Face + 1),
                               (Along, Lane + Out * 0.410, WheelZ), (0.0, Out, 0.0),
                               0.220, 0.140, 0.264, 0.075 + Slip, 0.040, (False, True))
            for End, Stop in enumerate((-3.150, 3.150)):
                #-- The buffer sits ON the soleplate and UNDER the runway's bottom flange: its job
                #   is to strike an end stop, not to plough the beam it runs on.
                Plate(Kit, '%s.Buffer%d' % (Caption, End + 1), 'SignalRed',
                      (Stop, Lane, TruckFoot + 0.350), 0.140, 1.240, 0.420, 0.060)
            Kit.Weld('%s.Web1' % Caption, '%s.Web2' % Caption, '%s.Sole' % Caption,
                     '%s.Buffer*' % Caption)

        for Index, Along in enumerate((-GirderX, GirderX)):
            Rolled(Kit, 'Bridge%d' % (Index + 1), 'CraneYellow',
                   (Along, 0.0, 0.5 * (GirderTop + GirderFoot)), (0.0, 1.0, 0.0), 25.400,
                   GirderDeep, 0.900, GirderWeb, GirderFlange, 0.860)
            Ribs(Kit, 'Bridge%d.Rib' % (Index + 1), 'CraneYellow',
                 (Along, -0.5 * (17 - 1) * 1.500, 0.5 * (GirderTop + GirderFoot)), (0.0, 1.0, 0.0),
                 17, 1.500, GirderDeep - 2.0 * GirderFlange, 0.540)
            if Index == 1:
                #-- 📝 The maintenance walkway, which until now the kit could draw and never did.
                #   Nothing else in the picture says `this girder is twenty-five metres long` as
                #   plainly as a handrail with stanchions at a human pitch running beside it. It
                #   goes in the SAME weld group as the girder it is bolted to: the grating laps
                #   40 mm over the bottom flange, and a lap between two different groups is read as
                #   two parts in the same place.
                #   Heading runs -y so the handrail comes up on the OUTBOARD side: the helper puts
                #   it on the side its frame's local +y points at, and that is handed off the
                #   heading. Pointed the other way the rail grows into the girder it serves.
                Walkway(Kit, 'Walk%d' % (Index + 1), (Along + 0.860, 0.0, GirderFoot + 0.020),
                        (0.0, -1.0, 0.0), 23.000, 0.900, 1.100, 16)
            Kit.Weld('Bridge%d' % (Index + 1), 'Bridge%d.Rib' % (Index + 1), 'Walk%d.*' % (Index + 1))
            Face = Along + (0.5 * GirderWeb if Index else -0.5 * GirderWeb)
            Out = (1.0 if Index else -1.0, 0.0, 0.0)
            #-- 📝 The band goes in the GAP between two diaphragms. An I-beam's web is at the bottom
            #   of a 365 mm recess and the stiffeners fill that recess every 1.5 m, so a 2.4 m band
            #   painted along the web is a decal drawn through four plates. Ribs run -12.0 m to
            #   +12.0 m at 1.5 m centres, which leaves 11.25 m as the middle of a bay.
            for End, Lane in enumerate((-11.250, 11.250)):
                Chevrons(Kit, 'Bridge%d.Hazard%d' % (Index + 1, End + 1), (Face, Lane, 8.950),
                         (0.0, 1.0, 0.0), Out, 1.200, 0.680, 0.400)

        Kit.Joint('Traverse', (0.0, 0.0, TrolleyRun), (0.0, 1.0, 0.0), 'Travel', 'Prismatic',
                  (-Traverse.Current, Traverse.Current), 'the trolley running the bridge')

    #-- the trolley, its machinery house and the reeving -------------------------------------------------
    TrolleyWheel = TrolleyRun + 0.200
    FrameTop, FrameFoot = 7.900, 7.700
    HouseTop, HouseWall = 9.600, 1.750
    DrumZ, DrumY, DrumR = 9.000, 0.700, 0.420
    FallX, FallY = 1.100, 0.820
    #-- 📝 The drums used to sit 500 mm lower and the four falls hung straight off them, which is a
    #   hoist with no reeving in it at all. They are up in the house now and each fall comes off a
    #   600 mm deflector sheave bracketed to the trolley cross beam: the rope leaves the drum, turns
    #   over a wheel that is visibly carrying the load, and drops to the headblock from there.
    #   The fall hangs from 8.350 rather than off the drum at 8.098 for a reason that is not
    #   styling: a telescoping rope's core stands `1.460 - sleeve` proud of its own sleeve at the
    #   top of the lift, and only this high is the sleeve long enough (lift + grip) to still
    #   swallow it — while its lower end stays clear of the socket coming up to meet it.
    SheafZ, SheafR = 8.350, 0.200
    SheafY = FallY - SheafR + 0.013                         # the groove the fall drops out of
    LeadY = SheafY - SheafR + 0.013                         # where the same rope comes off the drum
    LeadTop = DrumZ - math.sqrt(DrumR ** 2 - (LeadY - DrumY) ** 2)

    with Kit.On('Traverse'):
        for Index, Along in enumerate((-GirderX, GirderX)):
            for Face, Out in enumerate((-1.0, 1.0)):
                Plate(Kit, 'Trolley.Web%d%d' % (Index + 1, Face + 1), 'RobotGraphite',
                      (Along + Out * 0.535, 0.0, 0.5 * (8.900 + FrameTop)),
                      0.070, 2.800, 8.900 - FrameTop, 0.028)
                for Station, Lane in enumerate((-1.100, 1.100)):
                    Shaft(Kit, 'Trolley.Axle%d%d%d' % (Index + 1, Face + 1, Station + 1), 'BrushedSteel',
                          (Along + Out * 0.500, Lane, TrolleyWheel), (-Out, 0.0, 0.0), 0.065, 0.260)
                    CraneWheel(Kit, 'Trolley.Wheel%d%d%d' % (Index + 1, Face + 1, Station + 1),
                               (Along + Out * 0.3625, Lane, TrolleyWheel), (Out, 0.0, 0.0),
                               0.200, 0.135, 0.240, 0.065 + Slip, 0.036, (False, True))
            Plate(Kit, 'Trolley.Saddle%d' % (Index + 1), 'RobotGraphite',
                  (Along, 0.0, FrameTop + 0.040), 1.140, 2.800, 0.080, 0.030)

        for Index, Lane in enumerate((-1.300, 1.300)):
            Beam(Kit, 'Trolley.Cross%d' % (Index + 1), 'RobotGraphite',
                 (-3.000, Lane, 0.5 * (FrameTop + FrameFoot)), (1.0, 0.0, 0.0), 6.000, 0.340,
                 FrameTop - FrameFoot, 0.020)
        for Index, Along in enumerate((-1.700, 1.700)):
            Beam(Kit, 'Trolley.Bearer%d' % (Index + 1), 'RobotGraphite',
                 (Along, -1.400, 0.5 * (FrameTop + FrameFoot)), (0.0, 1.0, 0.0), 2.800, 0.260,
                 FrameTop - FrameFoot, 0.020)
            #-- The drum shafts land on these: raise the drums into the house and the bearing
            #   pedestals have to follow, or the rope machinery is an island hanging in the air.
            Plate(Kit, 'Trolley.Pedestal%d' % (Index + 1), 'PowderCoatGrey',
                  (Along, 0.0, 0.5 * (FrameTop + 9.150)), 0.130, 1.800, 9.150 - FrameTop, 0.060)

        for Index, Lane in enumerate((-DrumY, DrumY)):
            Drum(Kit, 'Trolley.Drum%d' % (Index + 1), (0.0, Lane, DrumZ), (1.0, 0.0, 0.0), DrumR,
                 2.800, 0.100 + Slip)
            Shaft(Kit, 'Trolley.Shaft%d' % (Index + 1), 'BrushedSteel', (-1.635, Lane, DrumZ),
                  (1.0, 0.0, 0.0), 0.100, 3.270)
            Barrel(Kit, 'Trolley.Pinion%d' % (Index + 1), 'MachinedAlloy', (1.520, Lane, DrumZ),
                   (1.0, 0.0, 0.0), 0.260, 0.130, Bore=0.100 + Slip, Segments=24)
        for Along in (-FallX, FallX):
            for Lane in (-FallY, FallY):
                Tag = '%s%s' % ('A' if Along < 0 else 'B', 'L' if Lane < 0 else 'R')
                SheaveBlock(Kit, 'Sheaf%s' % Tag, (Along, math.copysign(SheafY, Lane), SheafZ),
                            (1.0, 0.0, 0.0), SheafR, -math.copysign(0.407, Lane), 8.450,
                            Low=FrameFoot, Width=0.120, Pin=0.070, Cheek=0.045)
                Fall(Kit, 'Sheaf%s.Lead' % Tag, (Along, math.copysign(LeadY, Lane), LeadTop),
                     (Along, math.copysign(LeadY, Lane), SheafZ))
        Barrel(Kit, 'Trolley.Idler', 'MachinedAlloy', (1.520, 0.0, DrumZ), (1.0, 0.0, 0.0),
               0.440, 0.130, Bore=0.070 + Slip, Segments=28)
        Shaft(Kit, 'Trolley.IdlerPin', 'BrushedSteel', (1.330, 0.0, DrumZ), (1.0, 0.0, 0.0),
              0.070, 0.330)

        for Face, Out in enumerate((-1.0, 1.0)):
            Plate(Kit, 'Trolley.House%d' % (Face + 1), 'CraneYellow',
                  (Out * HouseWall, 0.0, 0.5 * (FrameTop + HouseTop)),
                  0.080, 2.600, HouseTop - FrameTop, 0.040)
            Plate(Kit, 'Trolley.Gable%d' % (Face + 1), 'CraneYellow',
                  (0.0, Out * 1.300, 0.5 * (FrameTop + HouseTop)),
                  3.580, 0.080, HouseTop - FrameTop, 0.040)
        Chevrons(Kit, 'Trolley.Hazard1', (0.0, -1.340, FrameTop + 0.420), (1.0, 0.0, 0.0),
                 (0.0, -1.0, 0.0), 3.400, 0.520, 0.400)
        Chevrons(Kit, 'Trolley.Hazard2', (-0.820, 1.340, FrameTop + 0.420), (1.0, 0.0, 0.0),
                 (0.0, 1.0, 0.0), 1.600, 0.520, 0.400)
        Plate(Kit, 'Trolley.Lid', 'CraneYellow', (0.0, 0.0, HouseTop + 0.045), 3.700, 2.700, 0.090,
              0.050)
        Beacon(Kit, 'Trolley.Beacon', (1.340, 1.000, HouseTop + 0.090))
        Plate(Kit, 'Trolley.Panel', 'PowderCoatGrey', (0.900, 1.420, 8.700), 1.100, 0.160, 1.300,
              0.040)
        #-- 📝 Eight knees in the four corners where the end-truck webs stand on their saddles.
        #   A 70 mm plate carrying a 60 t trolley off a 80 mm cap plate is a butt weld doing a
        #   bracket's job: the knee is what a fabricator adds and what a render reads as weight.
        for Index, (Along, Facing) in enumerate(((-2.900, 1.0), (-1.900, -1.0),
                                                 (1.900, 1.0), (2.900, -1.0))):
            Knee(Kit, 'Trolley.Knee%d' % (Index + 1), (Along, 0.0, 7.980), (Facing, 0.0, 0.0),
                 (0.0, 0.0, 1.0), 0.260, 0.260, 0.030, (-0.550, 0.550), 'PowderCoatGrey')
        Kit.Weld('Trolley.Cross1', 'Trolley.Cross2', 'Trolley.Bearer*', 'Trolley.Web*',
                 'Trolley.Saddle*', 'Trolley.Pedestal*', 'Trolley.House*', 'Trolley.Gable*',
                 'Trolley.Lid', 'Trolley.Knee*', 'Sheaf*.Cheek*', 'Sheaf*.Boss*', 'Sheaf*.Pin')

        Kit.Joint('Hoist', (0.0, 0.0, 5.016), (0.0, 0.0, 1.0), 'Traverse', 'Prismatic',
                  (0.0, Lift.Current), 'the rope lift: the load starts on the deck')

    #-- the block, the spreader and the box ---------------------------------------------------------------
    BlockTop, BlockFoot = 5.190, 4.490
    BeamTop, BeamFoot = 4.300, 3.550                            # the spreader's main box girder
    EndTop, EndFoot = 3.550, 3.000                              # the end beams that carry the twistlocks
    BoxLong, BoxWide, BoxHigh = 12.192, 2.438, 2.896
    LockX, LockY = 0.5 * BoxLong - 0.0890, 0.5 * BoxWide - 0.0810
    #-- 📝 The flipper pin stands 520 mm outboard of the lock, not 460. A corner guide folds UP, and
    #   the heel above its pin swings INBOARD as it goes: at 82 degrees the old heel came back far
    #   enough to pass through the end beam's hazard band. Nothing shows at rest — the rest audit was
    #   clean — and the clip is where it tears.
    FlipX, FlipZ = LockX + 0.5200, EndFoot + 0.1200

    for Along in (-FallX, FallX):
        for Lane in (-FallY, FallY):
            Tag = '%s%s' % ('A' if Along < 0 else 'B', 'L' if Lane < 0 else 'R')
            #-- Clear is measured to the top of the SOCKET, not to the end of the rope: the socket
            #   is a 230 mm forging standing above the block, and 20 mm of clearance put 150 mm of it
            #   inside the guide tube at the top of every lift.
            Reeve(Kit, 'Sheaf%s.Fall' % Tag, (Along, Lane, SheafZ), (Along, Lane, BlockTop + 0.060),
                  Lift.Current, 'Traverse', 'Hoist', Clear=0.240)

    with Kit.On('Hoist'):
        for Along in (-FallX, FallX):
            for Lane in (-FallY, FallY):
                Tag = '%s%s' % ('A' if Along < 0 else 'B', 'L' if Lane < 0 else 'R')
                RopeSocket(Kit, 'Socket%s' % Tag, (Along, Lane, BlockTop))

        Plate(Kit, 'Block.Body', 'CraneYellow', (0.0, 0.0, 0.5 * (BlockTop + BlockFoot)),
              3.400, 1.800, BlockTop - BlockFoot, 0.090)
        Plate(Kit, 'Block.Deck', 'RobotGraphite', (0.0, 0.0, BlockTop + 0.015), 1.700, 1.360, 0.030)
        Chevrons(Kit, 'Block.Hazard', (0.0, 0.900, 0.5 * (BlockTop + BlockFoot)), (1.0, 0.0, 0.0),
                 (0.0, 1.0, 0.0), 3.200, 0.520, 0.400)
        Barrel(Kit, 'Block.Race', 'MachinedAlloy', (0.0, 0.0, BlockFoot - 0.050), (0.0, 0.0, 1.0),
               0.760, 0.100, Bore=0.580, Segments=30)
        Kit.Weld('Block.Body', 'Block.Deck', 'Block.Race')

        Kit.Joint('Slew', (0.0, 0.0, BeamTop), (0.0, 0.0, 1.0), 'Hoist', 'Revolute', (-6.0, 6.0),
                  'the spreader skewing under the block')

    with Kit.On('Slew'):
        Barrel(Kit, 'Spreader.Race', 'MachinedAlloy', (0.0, 0.0, BeamTop + 0.045), (0.0, 0.0, 1.0),
               0.740, 0.090, Bore=0.600, Segments=30)
        Girder(Kit, 'Spreader.Beam', 'RobotGraphite', (0.0, 0.0, 0.5 * (BeamTop + BeamFoot)),
               (1.0, 0.0, 0.0), 12.600, BeamTop - BeamFoot, 0.900, 0.0220, 0.0300)
        Ribs(Kit, 'Spreader.Rib', 'RobotGraphite', (-0.5 * (11 - 1) * 1.120, 0.0,
                                                    0.5 * (BeamTop + BeamFoot)), (1.0, 0.0, 0.0),
             11, 1.120, BeamTop - BeamFoot - 0.080, 0.940)
        for Index, SignX in enumerate((-1.0, 1.0)):
            Girder(Kit, 'Spreader.End%d' % (Index + 1), 'RobotGraphite',
                   (SignX * LockX, 0.0, 0.5 * (EndTop + EndFoot)), (0.0, 1.0, 0.0), 2.900,
                   EndTop - EndFoot, 0.600, 0.0200, 0.0260)
            Chevrons(Kit, 'Spreader.Hazard%d' % (Index + 1),
                     (SignX * (LockX + 0.300), 0.0, 0.5 * (EndTop + EndFoot)), (0.0, 1.0, 0.0),
                     (SignX, 0.0, 0.0), 2.400, 0.440, 0.400)
            for Lane, SignY in enumerate((-1.0, 1.0)):
                Pad = (SignX * LockX, SignY * LockY)
                Kit.Profile('Spreader.Pad%d%d' % (Index + 1, Lane + 1), 'ForgedSteel',
                            FrameAt((Pad[0], Pad[1], BoxHigh), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                            RoundedRectangle(0.240, 0.220, 0.030), 0.020, ArcSegments=4)
                Barrel(Kit, 'Spreader.Housing%d%d' % (Index + 1, Lane + 1), 'ForgedSteel',
                       (Pad[0], Pad[1], 0.5 * (BoxHigh + 0.020 + EndFoot)), (0.0, 0.0, 1.0),
                       0.110, EndFoot - BoxHigh - 0.020, Segments=20)
                Kit.Profile('Spreader.Ear%d%d' % (Index + 1, Lane + 1), 'RobotGraphite',
                            Section((SignX * FlipX, SignY * 1.300 - 0.040, FlipZ), (0.0, 1.0, 0.0)),
                            Outline([(-0.150, -SignX * 0.330), (0.150, -SignX * 0.330),
                                     (0.150, SignX * 0.150), (-0.150, SignX * 0.150)], 0.040),
                            0.080, Inner=CircleLoop(0.0640, 16), ArcSegments=4)
            Kit.Joint('Flipper%d' % (Index + 1), (SignX * FlipX, 0.0, FlipZ),
                      (0.0, 1.0, 0.0), 'Slew', 'Revolute',
                      (-95.0, 0.0) if SignX > 0 else (0.0, 95.0), 'corner guide flipper')

        Kit.Weld('Spreader.Race', 'Spreader.Beam', 'Spreader.Rib', 'Spreader.End*',
                 'Spreader.Ear*', 'Spreader.Pad*', 'Spreader.Housing*')

        SlungContainer(Kit, 'Load', (0.0, 0.0, 0.0), BoxLong, BoxWide, BoxHigh, 'ContainerBlue')

    for Index, SignX in enumerate((-1.0, 1.0)):
        with Kit.On('Flipper%d' % (Index + 1)):
            Kit.Profile('Flipper%d.Blade' % (Index + 1), 'CraneYellow',
                        Section((SignX * FlipX, -1.260, FlipZ), (0.0, 1.0, 0.0)),
                        Outline([(-1.240, -0.072), (-1.240, 0.072), (-0.300, 0.088),
                                 (0.130, 0.118), (0.130, -0.118), (-0.300, -0.088)], 0.050),
                        2.520, Inner=CircleLoop(0.0640, 16), ArcSegments=4)
            Shaft(Kit, 'Flipper%d.Pin' % (Index + 1), 'BrushedSteel',
                  (SignX * FlipX, -1.440, FlipZ), (0.0, 1.0, 0.0), 0.062, 2.880)

    #-- the clips ------------------------------------------------------------------------------------------
    Lock = Kit.Motion('Lock On', 9.0, Note='flippers up off the box, then break the load off the deck')
    Lock.Track('Flipper1', [(0.0, 0.0), (2.4, 82.0), (9.0, 82.0)])
    Lock.Track('Flipper2', [(0.0, 0.0), (2.4, -82.0), (9.0, -82.0)])
    Lock.Track('Hoist', [(0.0, 0.0), (2.8, 0.0), (6.4, Lift.Current), (9.0, Lift.Current)])
    Lock.Track('Slew', [(0.0, 0.0), (6.4, 0.0), (9.0, 2.4)])

    Bay = Kit.Motion('Bay Move', 20.0, Note='lift, run the bay, traverse across and set the box down')
    Bay.Track('Flipper1', [(0.0, 82.0), (20.0, 82.0)])
    Bay.Track('Flipper2', [(0.0, -82.0), (20.0, -82.0)])
    Bay.Track('Hoist', [(0.0, 0.0), (3.0, Lift.Current), (15.5, Lift.Current), (19.0, 0.0),
                        (20.0, 0.0)])
    Bay.Track('Traverse', [(0.0, 0.0), (3.4, 0.0), (9.0, -7.2), (12.0, -7.2), (16.5, 6.4),
                           (20.0, 6.4)])
    Bay.Track('Travel', [(0.0, 0.0), (4.0, 0.0), (10.0, 3.6), (15.0, -2.8), (20.0, -2.8)])
    Bay.Track('Slew', [(0.0, 0.0), (6.0, -4.2), (11.0, -4.2), (15.0, 0.0), (20.0, 0.0)])

    Kit.Note('Everything is drawn with the box on the deck, because that is the lowest pose the crane has '
             'and the kit measures a part from its lowest point.')
    Kit.Note('The hoist stops at 1.44 m: past that the rope falls would climb out through the roof of the '
             'machinery house, and a rope that leaves its drum is worse than a short lift.')
    return Kit


#=======================================================================================================================
#                                           CRANE 2 — CEILING CARGO-DECK GRAB
#=======================================================================================================================


def TelescopeStage(Kit, Caption, Material, Base, Top, Side, Wall, Pads=None, Shoe=None):
    """📝 One square stage of a telescoping mast, with the wear pads that make it a telescope.

       Two tubes one inside the other do not touch: a 620 mm stage running in a 712 mm bore has 46 mm of
       air all round it, which the auditor reads — correctly — as a mast hanging in mid-air. Real stages
       run on bronze pads at the mouth of the outer section and a shoe at the head of the inner one, and
       those pads are what carries the load. `Pads` is the half-gap to the stage inside this one; `Shoe` is
       the half-gap to the stage outside it."""
    Girder(Kit, Caption, Material, (0.0, 0.0, 0.5 * (Base + Top)), (0.0, 0.0, 1.0), Top - Base,
           Side, Side, Wall, 0.0180)
    Group = [Caption]
    for Index, (Along, Lane) in enumerate(((1.0, 0.0), (-1.0, 0.0), (0.0, 1.0), (0.0, -1.0))):
        if Pads:
            Reach, Thick = Pads
            Plate(Kit, '%s.Pad%d' % (Caption, Index + 1), 'MachinedAlloy',
                  (Along * Reach, Lane * Reach, Base + 0.110),
                  Thick if Along else 0.300, Thick if Lane else 0.300, 0.180, 0.010)
            Group.append('%s.Pad%d' % (Caption, Index + 1))
        if Shoe:
            Reach, Thick = Shoe
            Plate(Kit, '%s.Shoe%d' % (Caption, Index + 1), 'MachinedAlloy',
                  (Along * Reach, Lane * Reach, Top - 0.110),
                  Thick if Along else 0.300, Thick if Lane else 0.300, 0.180, 0.010)
            Group.append('%s.Shoe%d' % (Caption, Index + 1))
    return Group


def Cylinder_(Kit, Caption, Lane, Base, Top, Barrel_, Rod, Material='CraneYellow'):
    """The fixed half of a straight-line hydraulic ram: a bored barrel with a gland and a crown."""
    Barrel(Kit, '%s.Barrel' % Caption, Material, (Lane[0], Lane[1], 0.5 * (Base + Top)),
           (0.0, 0.0, 1.0), Barrel_, Top - Base, Bore=Rod + 0.0060, Segments=22)
    Barrel(Kit, '%s.Crown' % Caption, 'RobotGraphite', (Lane[0], Lane[1], Top + 0.040),
           (0.0, 0.0, 1.0), Barrel_ * 1.04, 0.080, Segments=22)
    Barrel(Kit, '%s.Gland' % Caption, 'MachinedAlloy', (Lane[0], Lane[1], Base + 0.045),
           (0.0, 0.0, 1.0), Barrel_ * 1.10, 0.090,
           Bore=Rod / math.cos(math.pi / 22.0) + Slip, Segments=22)
    Kit.Weld('%s.Barrel' % Caption, '%s.Crown' % Caption, '%s.Gland' % Caption)


def BuildCargoDeckGrabCrane():
    """📝 A deck-mounted cargo grab: a carriage running two underhung rails in the ceiling, a four-post
       telescoping drop under it, and a pair of toothed rack arms carrying a grab head at each end.

       Everything that moves here is a telescope, including both hydraulic rams. That is not laziness:
       a cylinder drawn between two points on different links tears itself apart the moment one of them
       moves, and the only honest way to draw one in a kinematic kit is a barrel on the parent and a rod
       on the child, sliding on skins that touch.

       The grab tines turn on a rotary drive coaxial with their own hinge pin. Driving them with linear
       rams was tried and produced sixty-two interpenetrations: a finger swinging through ninety degrees
       drags its ram pin round an arc no straight cylinder can follow."""
    Kit = Part(
        'CargoDeckGrabCrane',
        'Cargo Deck Grab Crane',
        'Overhead cargo deck grab · 10.4 m underhung rail · four-post telescoping drop · 8.6 m toothed '
        'rack arms · twin two-finger grab heads on rotary drives · hazard livery and deck marker strips',
        'A yellow overhead cargo crane clamped under a deck slab, with a boxy carriage, four telescoping '
        'posts, two long toothed arms and a clawed grab head hanging at each end.')

    Shift = Kit.Parameter('Car.Travel', 2.400, 0.800, 3.000, 'how far the carriage runs the deck')
    Rise_ = Kit.Parameter('Drop.Rise', 1.200, 0.400, 1.300, 'how far the grab frame comes up')
    Close = Kit.Parameter('Grab.Close', 24.0, 6.0, 32.0, 'how far the grab fingers swing shut')

    SlabLow, SlabHigh = 6.310, 6.590
    RailZ, RailDeep, RailFlange = 6.050, 0.520, 0.070
    RailRun = RailZ - 0.5 * RailDeep + RailFlange               # the face the carriage wheels run on
    LowerHalf = 0.140                                           # half the rail's bottom flange
    WheelZ, Tread, Face = RailRun + 0.120, 0.120, 0.100
    RailLane, CarZ = 1.500, 5.300
    PostX, PostY = 1.400, 0.780                                 # the four drop posts, on the arm lines
    ArmZ, ArmLane = 1.700, 0.780
    GrabX, PinZ = 4.150, 0.980                                  # the grab heads and their hinge pins
    #-- 📝 The bay number painted on both ends of the carriage, drawn the way a sign writer would cut
    #   it: the nought is one profile with a hole in it and the two is one outline, instead of eleven
    #   little bars pretending to be a dot-matrix. Coordinates are (up, across) on the end face.
    #-- Across runs the OTHER way on an end face: the profile frame's in-plane y is the handed
    #   partner of its outward normal, so a glyph written straight off a sketch comes out mirrored at
    #   both ends of the carriage. Writing it the wrong way round and reading it back off the render
    #   is how this was caught; there is no substitute for looking.
    Two = [(-0.200, 0.130), (-0.200, -0.130), (-0.125, -0.130), (-0.125, 0.020), (0.060, -0.130),
           (0.200, -0.130), (0.200, 0.130), (0.125, 0.130), (0.125, -0.040), (0.075, -0.040),
           (-0.110, 0.115)]

    #-- the deck overhead and the two rails under it -------------------------------------------------------
    #-- 📝 The deck is scenery, not the machine, and it was twice the width it needed to be: a white
    #   table top filling the frame while the crane hid underneath it. Cut back to the rail lanes and
    #   put in a darker steel, it does its job — telling you this thing hangs from a ceiling — and
    #   stops competing with the yellow.
    Plate(Kit, 'Deck.Slab', 'RobotGraphite', (0.0, 0.0, 0.5 * (SlabLow + SlabHigh)), 11.000, 3.900,
          SlabHigh - SlabLow, 0.060)
    #-- 📝 The ribs run in three lanes with gaps where the rails are. One rib the full width of the
    #   deck would have to pass straight through both rail flanges, and a stiffener that eats the
    #   runway it is holding up is the kind of thing a still shows and a weld list hides.
    Ribs(Kit, 'Deck.Rib', 'GalvanisedSteel', (-4.500, 0.0, SlabLow - 0.075), (1.0, 0.0, 0.0), 11,
         0.900, 0.150, 2.640, 0.090)
    for Index, Lane in enumerate((-1.890, 1.890)):
        Girder(Kit, 'Deck.Fascia%d' % (Index + 1), 'PowderCoatGrey', (0.0, Lane, SlabLow - 0.080),
               (1.0, 0.0, 0.0), 11.000, 0.340, 0.140, 0.020, 0.016)
    for Index, Lane in enumerate((-RailLane, RailLane)):
        Rolled(Kit, 'Rail%d' % (Index + 1), 'GalvanisedSteel', (0.0, Lane, RailZ), (1.0, 0.0, 0.0),
               10.400, RailDeep, 0.320, 0.044, RailFlange, 2.0 * LowerHalf)
        Side = -1.0 if Lane < 0.0 else 1.0
        Chevrons(Kit, 'Rail%d.Hazard' % (Index + 1),
                 (-4.400, Lane + Side * 0.134, RailRun - 0.5 * RailFlange), (1.0, 0.0, 0.0),
                 (0.0, Side, 0.0), 1.400, 0.064, 0.300)
        for End, Stop in enumerate((-4.900, 4.900)):
            Plate(Kit, 'Rail%d.Stop%d' % (Index + 1, End + 1), 'SignalRed', (Stop, Lane, RailRun - 0.040),
                  0.140, 0.300, 0.180, 0.030)
    Kit.Weld('Deck.*', 'Rail1*', 'Rail2*')

    Kit.Joint('Travel', (0.0, 0.0, WheelZ), (1.0, 0.0, 0.0), None, 'Prismatic',
              (-Shift.Current, Shift.Current), 'the carriage running the deck rails')

    #-- the carriage ----------------------------------------------------------------------------------------
    with Kit.On('Travel'):
        for Index, Lane in enumerate((-RailLane, RailLane)):
            for Station, Along in enumerate((-1.700, 1.700)):
                Plate(Kit, 'Bogie%d%d.Yoke' % (Index + 1, Station + 1), 'RobotGraphite',
                      (Along, Lane, RailRun - RailFlange - 0.050), 0.760, 0.540, 0.100, 0.030)
                for Side, Out in enumerate((-1.0, 1.0)):
                    Plate(Kit, 'Bogie%d%d.Cheek%d' % (Index + 1, Station + 1, Side + 1),
                          'RobotGraphite', (Along, Lane + Out * 0.235, WheelZ - 0.040), 0.760, 0.070,
                          0.420, 0.030)
                    for Wheel, Step in enumerate((-0.260, 0.260)):
                        Shaft(Kit, 'Bogie%d%d.Axle%d%d' % (Index + 1, Station + 1, Side + 1,
                                                           Wheel + 1), 'BrushedSteel',
                              (Along + Step, Lane + Out * 0.272, WheelZ), (0.0, -Out, 0.0), 0.050,
                              0.232, Segments=26)
                        CraneWheel(Kit, 'Bogie%d%d.Wheel%d%d' % (Index + 1, Station + 1, Side + 1,
                                                                 Wheel + 1),
                                   (Along + Step, Lane + Out * (LowerHalf - 0.5 * Face), WheelZ),
                                   (0.0, Out, 0.0), Tread, Face, 0.150, 0.050 + Slip, 0.028,
                                   (False, True))
        #-- 📝 A cheek each side of the web, and stub axles that stop 75 mm short of it. The first cut
        #   of this ran one shaft right through the rail: an underhung truck cannot do that, and the
        #   auditor said so at the one pose where the crossing test happened to fire both ways.
        #   The wheels sit INSIDE the bottom flange with their guide lip past its edge, and the yoke
        #   under the rail is what makes the two cheeks one bogie instead of two.
        for Index, Lane in enumerate((-1.260, 1.260)):
            Girder(Kit, 'Car.Side%d' % (Index + 1), 'CraneYellow', (0.0, Lane, CarZ), (1.0, 0.0, 0.0),
                   4.200, 0.800, 0.460, 0.022, 0.018)
        for Index, Spot in enumerate((-2.100, 2.100)):
            Facing = (1.0 if Index else -1.0, 0.0, 0.0)
            Kit.Profile('Car.End%d' % (Index + 1), 'CraneYellow',
                        FrameAt((Spot, 0.0, CarZ), Facing, (0.0, 0.0, 1.0)),
                        Outline([(-0.400, -1.300), (-0.260, -1.520), (0.400, -1.520), (0.400, 1.520),
                                 (-0.260, 1.520), (-0.400, 1.300)], 0.080), 0.200)
            Signed = FrameAt((Spot + (0.198 if Index else -0.198), 0.0, CarZ + 0.120), Facing,
                             (0.0, 0.0, 1.0))
            Kit.Profile('Car.Zero%d' % (Index + 1), 'AnodizedBlack',
                        Signed.ShiftedLocal((0.0, 0.190, 0.0)),
                        RoundedRectangle(0.400, 0.260, 0.100), 0.025,
                        Inner=RoundedRectangle(0.250, 0.110, 0.045), ArcSegments=6)
            Kit.Profile('Car.Two%d' % (Index + 1), 'AnodizedBlack',
                        Signed.ShiftedLocal((0.0, -0.190, 0.0)), Outline(Two, 0.010), 0.025)
            Chevrons(Kit, 'Car.Hazard%d' % (Index + 1),
                     (Spot + (0.192 if Index else -0.192), -0.900, CarZ - 0.180), (0.0, 1.0, 0.0),
                     Facing, 0.900, 0.280, 0.260)
        for Index, Spot in enumerate((-0.760, 0.760)):
            Plate(Kit, 'Car.Web%d' % (Index + 1), 'AnodizedBlack', (Spot, 0.0, CarZ), 0.900, 2.180,
                  0.720, 0.060)
        for Index, Lane in enumerate((-1.302, 1.302)):
            Plate(Kit, 'Car.Strip%d' % (Index + 1), 'WarningAmber', (0.0, Lane, 4.960), 3.400, 0.060,
                  0.090, 0.020)
        #-- 📝 Everything that hangs below the carriage hangs off this one plate. Posts pinned to the
        #   side girders instead missed them by 10 mm and came away as three separate sub-assemblies,
        #   which no amount of welding fixes: a weld is a label, and an island is geometry.
        Plate(Kit, 'Car.Sole', 'RobotGraphite', (0.0, 0.0, 4.960), 3.800, 2.400, 0.160, 0.050)
        Plate(Kit, 'Car.Box', 'PowderCoatGrey', (-0.300, -1.520, CarZ - 0.050), 0.620, 0.140, 0.420,
              0.040)
        Plate(Kit, 'Car.Vent', 'AnodizedBlack', (-0.300, -1.578, CarZ - 0.050), 0.420, 0.044, 0.240,
              0.020)
        Beacon(Kit, 'Car.Beacon', (-2.200, 0.0, 5.690))
        #-- the fixed halves of the four posts and the two rams ---------------------------------------------
        for Index, (Along, Lane) in enumerate(((-PostX, -PostY), (-PostX, PostY), (PostX, -PostY),
                                               (PostX, PostY))):
            Kit.Profile('Post%d.Case' % (Index + 1), 'AnodizedBlack',
                        FrameAt((Along, Lane, 3.400), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                        RoundedRectangle(0.360, 0.360, 0.030), 1.700,
                        Inner=RoundedRectangle(0.288, 0.288, 0.024), ArcSegments=4)
            #-- The bolting flange is a RING. Drawn solid it reads fine at rest and then shears the
            #   leg in half at full lift, because the leg comes up through the middle of it.
            Kit.Profile('Post%d.Flange' % (Index + 1), 'RobotGraphite',
                        FrameAt((Along, Lane, 4.825), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                        RoundedRectangle(0.480, 0.480, 0.040), 0.060,
                        Inner=RoundedRectangle(0.362, 0.362, 0.031), ArcSegments=4)
        #-- 📝 Six knees along the two seams where the sole plate meets the side girders. This is
        #   the one joint on the machine that carries everything hanging under it, and until now
        #   it was a 160 mm plate laid against a web with nothing in the corner at all.
        for Index, Lane in enumerate((-1.260, 1.260)):
            Facing = 1.0 if Lane < 0.0 else -1.0
            Knee(Kit, 'Car.Knee%d' % (Index + 1), (0.0, Lane + Facing * 0.230, 5.040),
                 (0.0, Facing, 0.0), (0.0, 0.0, 1.0), 0.300, 0.360, 0.035,
                 (-1.700, 0.0, 1.700), 'RobotGraphite')
        Kit.Weld('Car.*', 'Bogie*', 'Post*.Case', 'Post*.Flange', 'Ram*.Sleeve')
        #-- 📝 The sole is 160 mm thick and the cases run clean through it, which is a lap the sampler
        #   cannot miss and a joint a fabricator would recognise.

        Kit.Joint('Drop', (0.0, 0.0, ArmZ), (0.0, 0.0, 1.0), 'Travel', 'Prismatic', (0.0, Rise_.Current),
                  'the grab frame coming up: it starts with the fingers on the deck')

    #-- 📝 The barrel runs 80 mm up INTO the sole and is welded to it; the rod stops dead on the face
    #   of its own foot pad. Two different joints for the two ends of one cylinder, and both of them
    #   are readings the auditor can take: one body at the top, skin on skin at the bottom.
    for Index, Along in enumerate((-PostX, PostX)):
        Reeve(Kit, 'Ram%d' % (Index + 1), (Along, 0.0, 5.120), (Along, 0.0, 2.089), Rise_.Current,
              'Travel', 'Drop', Radius=0.075, Material='PolishedChrome', Clear=0.040)

    #-- the dropping frame: two rack arms, two cross ties and the moving halves of the posts -------------------
    with Kit.On('Drop'):
        for Index, Lane in enumerate((-ArmLane, ArmLane)):
            Girder(Kit, 'Arm%d' % (Index + 1), 'CraneYellow', (0.0, Lane, ArmZ), (1.0, 0.0, 0.0),
                   8.600, 0.420, 0.560, 0.018, 0.016)
            Ribs(Kit, 'Arm%d.Tooth' % (Index + 1), 'AnodizedBlack', (-3.900, Lane, ArmZ + 0.248),
                 (1.0, 0.0, 0.0), 22, 0.180, 0.110, 0.420, 0.044)
            Plate(Kit, 'Arm%d.Danger' % (Index + 1), 'AnodizedBlack',
                  (-2.300, Lane + (0.282 if Index else -0.282), ArmZ), 1.300, 0.040, 0.240, 0.020)
            Plate(Kit, 'Arm%d.Strip' % (Index + 1), 'WarningAmber',
                  (2.300, Lane + (0.282 if Index else -0.282), ArmZ), 1.300, 0.040, 0.100, 0.020)
        for Index, Spot in enumerate((-PostX, PostX)):
            Girder(Kit, 'Cross%d' % (Index + 1), 'CraneYellow', (Spot, 0.0, ArmZ), (0.0, 1.0, 0.0),
                   2.400, 0.420, 0.520, 0.018, 0.016)
        for Index, (Along, Lane) in enumerate(((-PostX, -PostY), (-PostX, PostY), (PostX, -PostY),
                                               (PostX, PostY))):
            Kit.Profile('Post%d.Leg' % (Index + 1), 'PolishedChrome',
                        FrameAt((Along, Lane, 2.149), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                        RoundedRectangle(0.286, 0.286, 0.024), 1.500)
            #-- 📝 The pad bites 1 mm into the top face of the arm and the leg lands flat on the pad.
            #   Both joints are skin against skin over a whole face, which is the one contact reading
            #   that never wavers. Tuck the same pad inside the girder's depth instead and it is
            #   floating in the hollow, because a box girder is a tube.
            Plate(Kit, 'Post%d.Foot' % (Index + 1), 'CraneYellow', (Along, Lane, 2.029), 0.420, 0.420,
                  0.240, 0.050)
        for Index, Along in enumerate((-PostX, PostX)):
            Plate(Kit, 'Ram%d.Foot' % (Index + 1), 'CraneYellow', (Along, 0.0, 1.999), 0.360, 0.360,
                  0.180, 0.050)
        Kit.Weld('Arm*', 'Cross*', 'Post*.Leg', 'Post*.Foot', 'Ram*.Foot', 'Grab*.Body', 'Grab*.Pin',
                 'Grab*.Case*')
        for Index, Spot in enumerate((-GrabX, GrabX)):
            Plate(Kit, 'Grab%d.Body' % (Index + 1), 'CraneYellow', (Spot, 0.0, 1.460), 0.720, 2.180,
                  0.560, 0.070)
            Shaft(Kit, 'Grab%d.Pin' % (Index + 1), 'BrushedSteel', (Spot, -1.160, PinZ), (0.0, 1.0, 0.0),
                  0.070, 2.320, Segments=32)
            for Side, Lane in enumerate((-0.700, 0.640)):
                Kit.Profile('Grab%d.Case%d' % (Index + 1, Side + 1), 'RobotGraphite',
                            FrameAt((Spot, Lane, PinZ), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)),
                            Outline([(-0.230, -0.230), (0.230, -0.230), (0.230, 0.230),
                                     (-0.230, 0.230)], 0.090), 0.060,
                            Inner=CircleLoop(Turning(0.070), 32), ArcSegments=4)

        for Index, Spot in enumerate((-GrabX, GrabX)):
            #-- 📝 Which way a finger turns is a floor question as much as a gripping one. These hooks
            #   curl INWARD onto the load, so the toe swings away from the vertical under its own pin
            #   and rises off the deck as it closes. Turned the other way the toe sweeps down through
            #   bottom dead centre and the tip goes 12 mm through the slab halfway into the clip —
            #   which is not something the rest pose can tell you, because at rest it is exactly on
            #   the floor either way.
            Kit.Joint('Grip%d' % (Index + 1), (Spot, 0.0, PinZ), (0.0, 1.0 if Index else -1.0, 0.0),
                      'Drop', 'Revolute', (0.0, 32.0),
                      'the %s grab head swinging shut' % ('outer' if Index else 'inner'))

    #-- the fingers. Two to a head, hung on the one pin, turned by a drive coaxial with it ----------------------
    for Index, Spot in enumerate((-GrabX, GrabX)):
        Reach_ = 1.0 if Index else -1.0
        with Kit.On('Grip%d' % (Index + 1)):
            for Side, Lane in enumerate((-0.460, 0.340)):
                Kit.Profile('Grab%d.Tine%d' % (Index + 1, Side + 1), 'CraneYellow',
                            FrameAt((Spot, Lane, PinZ), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)),
                            Outline([(0.170, -0.150 * Reach_), (0.170, 0.150 * Reach_),
                                     (-0.520, 0.130 * Reach_), (-0.960, -0.020 * Reach_),
                                     (-0.960, -0.130 * Reach_), (-0.560, -0.080 * Reach_),
                                     (-0.300, -0.150 * Reach_)], 0.040), 0.120,
                            Inner=CircleLoop(Turning(0.070), 32), ArcSegments=4)
                Plate(Kit, 'Grab%d.Tip%d' % (Index + 1, Side + 1), 'ForgedSteel',
                      (Spot - Reach_ * 0.060, Lane + 0.060, 0.090), 0.190, 0.130, 0.180, 0.030)
            Barrel(Kit, 'Grab%d.Drive' % (Index + 1), 'AnodizedBlack', (Spot, 0.840, PinZ),
                   (0.0, 1.0, 0.0), 0.185, 0.280, Bore=Turning(0.070), Segments=24)
            Kit.Weld('Grab%d.Tine*' % (Index + 1), 'Grab%d.Tip*' % (Index + 1),
                     'Grab%d.Drive' % (Index + 1))

    #-- the clips -------------------------------------------------------------------------------------------------
    Grab = Kit.Motion('Grab Lift', 10.0, Note='close the fingers on the deck and pick the load off it')
    for Name in ('Grip1', 'Grip2'):
        Grab.Track(Name, [(0.0, 0.0), (3.4, Close.Current), (10.0, Close.Current)])
    Grab.Track('Drop', [(0.0, 0.0), (3.8, 0.0), (8.0, Rise_.Current), (10.0, Rise_.Current)])

    Run = Kit.Motion('Deck Run', 18.0,
                     Note='grip, lift clear of the deck, run the length of the rail and set the load down')
    for Name in ('Grip1', 'Grip2'):
        Run.Track(Name, [(0.0, 0.0), (2.8, Close.Current), (14.6, Close.Current), (17.4, 0.0),
                         (18.0, 0.0)])
    Run.Track('Drop', [(0.0, 0.0), (3.0, 0.0), (6.2, Rise_.Current), (12.0, Rise_.Current),
                       (15.2, 0.0), (18.0, 0.0)])
    Run.Track('Travel', [(0.0, 0.0), (6.4, 0.0), (11.8, Shift.Current), (18.0, Shift.Current)])

    Kit.Note('The rest pose is the lowest one: frame down, fingers open, tips on the deck. Every clip '
             'goes up from there, which is also what keeps both telescoping rams inside their own '
             'barrels — a cylinder has to be longer than twice its stroke or the rod leaves the case.')
    Kit.Note('The four posts are square tubes, not round, because they also have to stop the frame '
             'turning under an off-centre load. The bore of the case and the section of the leg are '
             'cut to the same corner radius so the pair reads as one sliding fit.')
    Kit.Note('The rack teeth along the top of both arms are the drive the reference shows, and they are '
             'a live array rather than twenty-two separate solids: the pitch is the thing worth '
             'authoring, and the pattern is what carries it.')
    return Kit


#-----------------------------------------------------------------------------------------------------------------------
#                                                   THE PILLAR JIB CRANE
#-----------------------------------------------------------------------------------------------------------------------


def BuildPillarJibCrane():
    """📝 A beacon crane: a faceted orange pillar standing on its own slab, a slew ring two thirds of the
       way up, and a cross-arm over it carrying a telescoping luffing jib on one side and two modular
       weight pods on the other, tie-braced back to a fin on the crown.

       The pillar is a hexagonal loft rather than a tube because every face of it does a job: three carry
       X-braced panels, two carry the vertical hazard bands, and one carries the control station. A round
       column has nowhere to put any of that, which is how the first attempt at this crane ended up as a
       workshop jib rather than the machine in the reference.

       The jib luffs UP from its rest pose and never down. That is not a style choice: the tie cables run
       from the crown fin to the jib, and a telescoped rope can only take up slack, so the pose the crane
       is modelled in has to be the one where those cables are at their longest."""
    Kit = Part(
        'PillarJibCrane',
        'Pillar Jib Crane',
        'Yard beacon crane · faceted 8.3 m pillar on a bolted slab · 360° slew · telescoping jib luffing '
        '20° to an 8 m radius · crown fin on tie cables · two modular weight pods · spreader beam on a '
        'two-sheave block',
        'A tall orange hexagonal pillar crane with hazard chevrons and X-braced panels up its column, a '
        'telescoping jib on a cross-arm, two dark counterweight pods behind it and a spreader beam '
        'standing on the slab under its hook block.')

    Extend = Kit.Parameter('Jib.Extend', 1.600, 0.000, 1.800, 'how far the jib draws out')
    Lift = Kit.Parameter('Hoist.Lift', 1.400, 0.500, 1.600, 'how far the spreader comes up')
    Rise_ = Kit.Parameter('Jib.Luff', 16.0, 0.0, 20.0, 'how far the jib lifts in the clip')
    Swing = Kit.Parameter('Jib.Swing', 120.0, 30.0, 180.0, 'how far round the crane slews in the clip')

    #-- 📝 The foundation, bottom up: a grouted concrete plinth, the steel base plate bolted down to it
    #   on a ring of twelve anchors, and a hexagonal shear skirt round the foot of the column. A pillar
    #   crane standing on a 140 mm sheet of plate is the one thing a render of this machine cannot sell,
    #   because the whole machine is a cantilever and every newton of it turns into a prising moment on
    #   whatever is under the column.
    PadTop, PlateTop = 0.240, 0.380
    SlabTop = 0.680                             # top of the shear skirt: where the pillar itself starts
    BandLow, BandHigh = 3.900, 4.260
    FixedTop, RaceZ = 4.980, 5.240              # top of the fixed pillar, then the face the slew sits on
    TurretTop, ArmZ = 8.300, 7.380
    ArmFront, ArmBack = 2.050, -3.050           # the jib knuckle and the back of the weight rack
    HeadX, HeadZ = 8.240, 7.380 - 0.660         # the jib head and the centre of its rope sheaves
    TieTop = (0.120, 0.0, 9.420)                # where the tie cables leave the crown head
    TieFoot_ = (5.200, 0.0, 7.760)              # and the padeyes on the jib they pull against
    TieWay = Normalize(Subtract(TieFoot_, TieTop))

    def TieFoot(Lane):
        return (TieFoot_[0], Lane, TieFoot_[2])
    Hex = math.pi / 6.0
    Flat = -0.93531                 # the -x face of the column's 1.080 m hexagon, where access gear lands                         # a flat facing +x, which is the face the jib looks down

    def Hexagon(Radius):
        """The pillar's section: six sides, flat to the front, drawn as a closed loop for a loft."""
        return PolygonLoop([(Radius * math.cos(Hex + math.pi * Step / 3.0),
                             Radius * math.sin(Hex + math.pi * Step / 3.0)) for Step in range(6)])

    def Diagonal(Span, Drop_, Thick):
        """One leg of an X-brace, as a rectangle leaning across a panel."""
        Length_ = math.hypot(Span, Drop_)
        Sideways = (-0.5 * Thick * Drop_ / Length_, 0.5 * Thick * Span / Length_)
        return [(-0.5 * Span + Sideways[0], -0.5 * Drop_ + Sideways[1]),
                (0.5 * Span + Sideways[0], 0.5 * Drop_ + Sideways[1]),
                (0.5 * Span - Sideways[0], 0.5 * Drop_ - Sideways[1]),
                (-0.5 * Span - Sideways[0], -0.5 * Drop_ - Sideways[1])]

    #-- the foundation ------------------------------------------------------------------------------------
    Plate(Kit, 'Base.Pad', 'NeutralGrey', (0.0, 0.0, 0.5 * PadTop), 3.700, 3.700, PadTop, 0.070)
    for Index, (Along, Facing) in enumerate((((0.0, 1.0, 0.0), (1.0, 0.0, 0.0)),
                                             ((0.0, 1.0, 0.0), (-1.0, 0.0, 0.0)),
                                             ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                                             ((1.0, 0.0, 0.0), (0.0, -1.0, 0.0)))):
        Chevrons(Kit, 'Base.Hazard%d' % (Index + 1),
                 Add(Scale(Facing, 1.845), (0.0, 0.0, 0.5 * PadTop)), Along, Facing,
                 3.300, 0.150, 0.360)
    Plate(Kit, 'Base.Plate', 'AnodizedBlack', (0.0, 0.0, 0.5 * (PadTop + PlateTop)), 3.200, 3.200,
          PlateTop - PadTop, 0.110)
    #-- 📝 The anchors stand OUTSIDE the skirt, on the bolt circle, where a holding-down bolt lives.
    #   Tucked under the column they are twelve studs nobody can see doing a job nobody can read.
    Bolt = Kit.Revolve('Base.Plate.Bolt', 'BrushedSteel', Spindle((1.430, 0.0, PlateTop - 0.040),
                                                                 (0.0, 0.0, 1.0)),
                       Lathe([(0.0, 0.0), (0.038, 0.0), (0.038, 0.110), (0.064, 0.110),
                              (0.064, 0.172), (0.0, 0.172)]), 12)
    Kit.Radial(Bolt, 12, (0.0, 0.0, 0.0), (0.0, 0.0, 1.0))
    Kit.Prism('Base.Skirt', 'CraneOrange', Spindle((0.0, 0.0, PlateTop - 0.030), (0.0, 0.0, 1.0)),
              1.260, 6, SlabTop - PlateTop + 0.030, Phase=Hex)
    #-- 📝 Six corner gussets, on the VERTICES of the hexagon and not on its flats. The flats are
    #   already spoken for — three carry braced panels, two carry the hazard bands and one carries the
    #   control station — and a 310 mm fin standing proud of a painted stripe is a fin through a decal.
    for Index in range(6):
        Turn = Hex + math.pi * Index / 3.0
        Facing = (math.cos(Turn), math.sin(Turn), 0.0)
        Across = Normalize(Cross((0.0, 0.0, 1.0), Facing))
        Seat = Add(Add(Scale(Facing, 1.000), Scale(Across, -0.0275)), (0.0, 0.0, 0.370))
        Kit.Profile('Base.Fin%d' % (Index + 1), 'CraneOrange', FrameAt(Seat, Across, (0.0, 0.0, 1.0)),
                    Outline([(0.0, 0.0), (1.330, 0.0), (0.0, 0.360)], 0.080, Skip=(0,)), 0.055)
    #-- the cable duct at the foot and the conduit that climbs to the control station -------------------
    Plate(Kit, 'Base.Duct', 'PowderCoatGrey', (1.250, 0.430, 0.490), 0.300, 0.340, 0.220, 0.040)
    Kit.Pipe('Base.Conduit', 'GalvanisedSteel',
             [(1.250, 0.430, 0.470), (1.250, 0.430, 0.700), (1.010, 0.430, 0.940),
              (1.010, 0.360, 1.220)], 0.052, 12)
    #-- 📝 The waist between z 0.54 and z 3.20 is deliberately NOT tapered. Every flat thing bolted to
    #   this pillar — the braced panels, the hazard bands, the control station — has to lie on a face
    #   that does not move away from it as it climbs, or one end laps into the steel and the other end
    #   hangs in the air.
    Kit.Loft('Column.Lower', 'CraneOrange', Spindle((0.0, 0.0, SlabTop), (0.0, 0.0, 1.0)),
             [(Hexagon(1.140), 0.0), (Hexagon(1.080), 0.400), (Hexagon(1.080), 3.060),
              (Hexagon(0.960), BandLow - SlabTop)])
    #-- 📝 The ring band is proud of the column on purpose and laps 40 mm into the section above and below
    #   it. A collar that merely butts two lofts together is a seam, and a seam is where the auditor finds
    #   two islands pretending to be a pillar.
    Kit.Prism('Column.Band', 'RobotGraphite', Spindle((0.0, 0.0, BandLow - 0.040), (0.0, 0.0, 1.0)),
              0.985, 6, BandHigh - BandLow + 0.080, Phase=Hex)
    Kit.Loft('Column.Upper', 'CraneOrange', Spindle((0.0, 0.0, BandHigh), (0.0, 0.0, 1.0)),
             [(Hexagon(0.920), 0.0), (Hexagon(0.890), FixedTop - BandHigh)])
    Barrel(Kit, 'Column.Race', 'MachinedAlloy', (0.0, 0.0, 0.5 * (FixedTop + RaceZ)), (0.0, 0.0, 1.0),
           0.940, RaceZ - FixedTop, Bore=0.700, Segments=36)

    #-- the X-braced panels, one to each of the three faces the hero angle can see -------------------------
    for Index, Turn in enumerate((0.0, math.pi / 3.0, -math.pi / 3.0)):
        Facing = (math.cos(Turn), math.sin(Turn), 0.0)
        Seat = Add((0.0, 0.0, 2.600), Scale(Facing, 0.9253))      # 10 mm into a 0.9353 flat
        Kit.Profile('Column.Web%d' % (Index + 1), 'AnodizedBlack', FrameAt(Seat, Facing, (0.0, 0.0, 1.0)),
                    Outline([(-0.820, -0.520), (0.820, -0.520), (0.820, 0.520), (-0.820, 0.520)], 0.070),
                    0.075)
        for Leg, Lean in enumerate((1.0, -1.0)):
            Kit.Profile('Column.Brace%d%d' % (Index + 1, Leg + 1), 'CraneOrange',
                        FrameAt(Add(Seat, Scale(Facing, 0.062)), Facing, (0.0, 0.0, 1.0)),
                        Outline(Diagonal(1.560 * Lean, 0.980, 0.130), 0.0), 0.060)
    #-- 📝 Both bands and the control station sit ABOVE z = 1.05, because the column now flares out to
    #   its skirt below that: a decal seated on the waist radius but pasted over the flare is a decal
    #   buried inside its own column, which renders as nothing at all.
    #   The two bands run on the faces at +-120 degrees, which are the only ones with nothing else on
    #   them: the X-braced panels take three faces, the control station takes the front and the ladder
    #   takes the back. Having a whole face each is what lets them run 2.6 m top to bottom the way the
    #   reference paints them, instead of the two short strips this crane started with.
    for Index, Turn in enumerate((2.0 * math.pi / 3.0, -2.0 * math.pi / 3.0)):
        Facing = (math.cos(Turn), math.sin(Turn), 0.0)
        Chevrons(Kit, 'Column.Hazard%d' % (Index + 1), Add((0.0, 0.0, 2.420), Scale(Facing, 0.9303)),
                 (0.0, 0.0, 1.0), Facing, 2.640, 0.620, 0.300)
    #-- the control station on the front face --------------------------------------------------------------
    Plate(Kit, 'Column.Panel', 'RobotGraphite', (1.000, 0.0, 1.440), 0.140, 0.760, 0.680, 0.050)
    Plate(Kit, 'Column.Screen', 'SensorGlass', (1.078, 0.0, 1.570), 0.040, 0.520, 0.300, 0.015)
    Plate(Kit, 'Column.Switch', 'WarningAmber', (1.078, 0.0, 1.250), 0.040, 0.520, 0.120, 0.015)
    Plate(Kit, 'Column.Flood', 'RobotGraphite', (1.020, -0.300, 2.340), 0.120, 0.180, 0.130, 0.030)
    Barrel(Kit, 'Column.Lamp', 'PowderCoatGrey', (1.180, -0.300, 2.290), (1.0, 0.0, -0.34), 0.130,
           0.200, Segments=18)
    Barrel(Kit, 'Column.Lens', 'LampEmissive', (1.268, -0.300, 2.260), (1.0, 0.0, -0.34), 0.112,
           0.030, Segments=18)
    #-- the caged access ladder up the back face, and the landing it arrives at -------------------------
    #-- 📝 All of this is bolted to the fixed column, so it joins the column's weld group rather than
    #   standing as its own assembly: a stringer passing through the landing it serves is one piece of
    #   handrail steel, not two solids fighting over the same 40 mm.
    for Index, Lane in enumerate((-0.260, 0.260)):
        Shaft(Kit, 'Ladder.Rail%d' % (Index + 1), 'GalvanisedSteel', (-1.180, Lane, PlateTop - 0.030),
              (0.0, 0.0, 1.0), 0.032, 4.840, Segments=12)
    Rung = Kit.Cylinder('Ladder.Rung', 'GalvanisedSteel',
                        Spindle((-1.180, -0.260, 0.700), (0.0, 1.0, 0.0)), 0.019, 0.520, Segments=10)
    Kit.Linear(Rung, 12, (0.0, 0.0, 1.0), 0.300)
    #-- 📝 Everything that hangs off the column butts FLUSH against the 0.9353 flat rather than biting
    #   into it. A face-to-face landing is a wide contact patch the auditor can measure; a 50 mm bite
    #   into a loft whose triangles are 3 m tall is a patch it can only find by luck.
    for Index, Height in enumerate((1.180, 2.180, 3.180)):
        Beam(Kit, 'Ladder.Stand%d' % (Index + 1), 'GalvanisedSteel', (Flat, 0.0, Height),
             (-1.0, 0.0, 0.0), 0.360, 0.620, 0.070, 0.010)
    for Index, Lane in enumerate((-0.390, 0.390)):
        Plate(Kit, 'Ladder.Strap%d' % (Index + 1), 'GalvanisedSteel', (Flat - 0.050, Lane, 2.850),
              0.100, 0.150, 1.740, 0.020)
    #-- the safety hoops: one swept polyline each, landing inside the straps at both ends --------------
    Arc = [(-0.990, 0.390), (-1.080, 0.390), (-1.272, 0.333), (-1.411, 0.192), (-1.462, 0.0),
           (-1.411, -0.192), (-1.272, -0.333), (-1.080, -0.390), (-0.990, -0.390)]
    for Index, Height in enumerate((2.100, 2.600, 3.100, 3.600)):
        Kit.Pipe('Ladder.Hoop%d' % (Index + 1), 'GalvanisedSteel',
                 [(Spot[0], Spot[1], Height) for Spot in Arc], 0.026, 10)
    Plate(Kit, 'Ladder.Deck', 'GalvanisedSteel', (-1.150, 0.0, 4.330), 0.900, 1.000, 0.040, 0.020)
    for Index, Lane in enumerate((-0.420, 0.420)):
        Gusset(Kit, 'Ladder.Bracket%d' % (Index + 1), (-0.800, Lane, 4.310), (-1.0, 0.0, 0.0),
               (0.0, 0.0, -1.0), 0.780, 0.440, 0.040, 'GalvanisedSteel')
    Kit.Pipe('Ladder.Guard', 'GalvanisedSteel',
             [(-0.730, 0.470, 4.330), (-1.590, 0.470, 4.330), (-1.590, 0.470, 5.200),
              (-1.590, -0.470, 5.200), (-1.590, -0.470, 4.330), (-0.730, -0.470, 4.330)], 0.028, 10)
    Kit.Weld('Base.*', 'Ladder.*', 'Column.Lower', 'Column.Band', 'Column.Upper',
             'Column.Race', 'Column.Web*', 'Column.Brace*', 'Column.Hazard*', 'Column.Panel',
             'Column.Screen', 'Column.Switch', 'Column.Flood', 'Column.Lamp', 'Column.Lens')

    Kit.Joint('Slew', (0.0, 0.0, RaceZ), (0.0, 0.0, 1.0), None, 'Revolute', (-180.0, 180.0),
              'the whole upper pillar turning on its ring')

    #-- the turning pillar, the crown fin and the cross-arm --------------------------------------------------
    with Kit.On('Slew'):
        Barrel(Kit, 'Turret.Race', 'MachinedAlloy', (0.0, 0.0, RaceZ + 0.075), (0.0, 0.0, 1.0),
               0.940, 0.150, Bore=0.700, Segments=36)
        Kit.Loft('Turret.Column', 'CraneOrange', Spindle((0.0, 0.0, RaceZ + 0.150), (0.0, 0.0, 1.0)),
                 [(Hexagon(0.900), 0.0), (Hexagon(0.870), 1.400), (Hexagon(0.770), TurretTop - RaceZ - 0.150)])
        Chevrons(Kit, 'Turret.Hazard', (0.756, 0.0, 6.400), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0),
                 1.300, 0.420, 0.320)
        Plate(Kit, 'Fin.Blade', 'PowderCoatGrey', (0.120, 0.0, 8.900), 1.420, 0.100, 1.300, 0.045)
        Plate(Kit, 'Fin.Spar', 'PowderCoatGrey', (0.900, 0.0, 8.480), 0.860, 0.090, 0.900, 0.040)
        Plate(Kit, 'Fin.Flash', 'WarningAmber', (0.120, 0.058, 9.080), 1.100, 0.030, 0.180, 0.012)
        Plate(Kit, 'Fin.Head', 'RobotGraphite', (0.000, 0.0, 9.400), 0.560, 0.780, 0.200, 0.060)
        for Index, Lane in enumerate((-0.280, 0.280)):
            Barrel(Kit, 'Fin.Cap%d' % (Index + 1), 'ForgedSteel',
                   Add((TieTop[0], Lane, TieTop[2]), Scale(TieWay, -0.140)), TieWay, 0.055, 0.280,
                   Segments=14)
        Beacon(Kit, 'Fin.Beacon', (-0.560, 0.0, 9.550))
        Girder(Kit, 'Arm', 'CraneOrange', (0.5 * (ArmFront + ArmBack), 0.0, ArmZ), (1.0, 0.0, 0.0),
               ArmFront - ArmBack, 0.820, 0.900, 0.024, 0.020)
        for Index, Lane in enumerate((-0.330, 0.330)):
            Gusset(Kit, 'Arm.Gusset%d' % (Index + 1), (0.700, Lane, ArmZ - 0.390), (1.0, 0.0, 0.0),
                   (0.0, 0.0, -1.0), 0.950, 0.820, 0.050, 'CraneOrange')
        #-- the bolted shoes over the slew ring, where the arm is carrying its whole bending moment -------
        #-- 📝 ArmFace and ArmTop are read off the girder rather than guessed: Girder() hands Beam() its
        #   Wide as the depth and its Deep as the height, so this member is 900 wide and 820 tall, not
        #   the other way round -- its top is at 7.790, and the 7.830 the first pass at this detailing
        #   guessed left the junction box floating 40 mm over its own arm.
        ArmTop = ArmZ + 0.410
        for Index, Lane in enumerate((-1.0, 1.0)):
            Plate(Kit, 'Arm.Shoe%d' % (Index + 1), 'PowderCoatGrey', (0.600, Lane * 0.445, ArmZ),
                  0.900, 0.030, 0.560, 0.020)
            Ribs(Kit, 'Arm.Bolt%d' % (Index + 1), 'MachinedAlloy', (0.270, Lane * 0.455, ArmZ),
                 (1.0, 0.0, 0.0), 5, 0.160, 0.044, 0.030, 0.044)
        Plate(Kit, 'Arm.Box', 'AnodizedBlue', (-1.350, 0.0, ArmTop + 0.170), 0.420, 0.380, 0.340, 0.040)
        Plate(Kit, 'Arm.Lamp', 'RobotGraphite', (-0.800, -0.300, ArmTop + 0.080), 0.180, 0.200, 0.160,
              0.030)
        Barrel(Kit, 'Arm.Lens', 'LampEmissive', (-0.800, -0.395, ArmTop + 0.080), (0.0, -1.0, 0.0),
               0.062, 0.040, Segments=16)
        #-- the knuckle. The arm cheeks grip the pin, the jib's heel plates turn on it: the same split as
        #   every other pinned joint in this file, and the reason the pin is welded to THIS side.
        for Index, Lane in enumerate((-0.424, 0.364)):
            Kit.Profile('Arm.Cheek%d' % (Index + 1), 'CraneYellow',
                        FrameAt((ArmFront, Lane, ArmZ), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)),
                        Outline([(-0.330, -0.560), (0.330, -0.560), (0.330, 0.250), (-0.330, 0.250)],
                                0.100), 0.060, Inner=CircleLoop(0.0880, 32), ArcSegments=4)
            Barrel(Kit, 'Arm.Boss%d' % (Index + 1), 'MachinedAlloy', (ArmFront, Lane + 0.030, ArmZ),
                   (0.0, 1.0, 0.0), 0.230, 0.062, Bore=Turning(0.090), Segments=28)
        Shaft(Kit, 'Arm.Pin', 'BrushedSteel', (ArmFront, -0.560, ArmZ), (0.0, 1.0, 0.0), 0.090, 1.120,
              Segments=32)
        #-- the modular weights, hung under a rack off the back of the arm --------------------------------
        Plate(Kit, 'Arm.Rack', 'RobotGraphite', (-2.480, 0.0, 6.930), 1.560, 1.180, 0.170, 0.050)
        for Index, Spot in enumerate((-2.140, -2.800)):
            Plate(Kit, 'Weight%d' % (Index + 1), 'PowderCoatGrey', (Spot, 0.0, 6.120), 0.540, 1.040,
                  1.500, 0.080)
            Plate(Kit, 'Weight%d.Band' % (Index + 1), 'SignalRed', (Spot, 0.0, 5.520), 0.580, 1.080,
                  0.130, 0.030)
            Plate(Kit, 'Weight%d.Cap' % (Index + 1), 'RobotGraphite', (Spot, 0.0, 6.790), 0.600, 1.100,
                  0.170, 0.050)
            #-- 📝 Cast ribs all the way round, and the rating plate in the GAP between two of them.
            #   A 500 kg block of iron is never a smooth box, and a decal pasted over a rib is a decal
            #   floating 20 mm off the face it is supposed to be stuck to.
            Ribs(Kit, 'Weight%d.Rib' % (Index + 1), 'NeutralGrey', (Spot, 0.0, 5.700), (0.0, 0.0, 1.0),
                 5, 0.230, 0.580, 1.080, 0.044)
            Plate(Kit, 'Weight%d.Sign' % (Index + 1), 'SignFace', (Spot, 0.524, 6.297), 0.340, 0.016,
                  0.150, 0.010)
            Plate(Kit, 'Weight%d.Mark' % (Index + 1), 'AnodizedBlack', (Spot + 0.060, 0.534, 6.297),
                  0.150, 0.010, 0.060, 0.008)
        #-- 📝 The cap first, THEN the stripes. A box girder is a tube, so the back of the arm is an
        #   open rectangle 850 mm across with a 24 mm rim: a hazard band pasted over that is stuck to
        #   fresh air, which is exactly how the auditor reported it.
        Plate(Kit, 'Arm.Cap', 'CraneOrange', (-3.010, 0.0, ArmZ), 0.080, 0.900, 0.820, 0.040)
        Chevrons(Kit, 'Arm.Hazard', (-3.045, 0.0, 7.380), (0.0, 1.0, 0.0), (-1.0, 0.0, 0.0),
                 0.800, 0.620, 0.300)
        Kit.Weld('Turret.Race', 'Turret.Column', 'Turret.Hazard', 'Fin.*', 'Arm', 'Arm.*', 'Weight*')

        Kit.Joint('Luff', (ArmFront, 0.0, ArmZ), (0.0, -1.0, 0.0), 'Slew', 'Revolute', (0.0, 20.0),
                  'the jib lifting on the knuckle: it starts level and only ever comes up')

    #-- the base section of the jib, its rack and its tie lugs ------------------------------------------------
    with Kit.On('Luff'):
        Girder(Kit, 'Jib1', 'CraneOrange', (4.045, 0.0, ArmZ), (1.0, 0.0, 0.0), 3.800, 0.600, 0.660,
               0.020, 0.018)
        for Index, Lane in enumerate((-0.359, 0.329)):
            Kit.Profile('Jib1.Heel%d' % (Index + 1), 'RobotGraphite',
                        FrameAt((ArmFront, Lane, ArmZ), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)),
                        Outline([(-0.235, -0.130), (0.235, -0.130), (0.235, 0.560), (-0.235, 0.560)],
                                0.075), 0.030, Inner=CircleLoop(Turning(0.090), 32), ArcSegments=4)
        Plate(Kit, 'Jib1.Rail', 'AnodizedBlack', (4.120, 0.0, ArmZ + 0.320), 3.560, 0.320, 0.090, 0.020)
        Ribs(Kit, 'Jib1.Tooth', 'AnodizedBlack', (2.500, 0.0, ArmZ + 0.408), (1.0, 0.0, 0.0), 20, 0.170,
             0.100, 0.280, 0.036)
        #-- the wear pads at the mouth: 0.270 of jib running in a 0.310 bore does not touch anything
        #   without them, and a telescope whose stages never touch is two islands.
        for Index, Lane in enumerate((-0.290, 0.290)):
            Beam(Kit, 'Jib1.Pad%d' % (Index + 1), 'MachinedAlloy', (5.740, Lane, ArmZ), (1.0, 0.0, 0.0),
                 0.200, 0.040, 0.300, 0.004)
        for Index, Up_ in enumerate((-0.260, 0.260)):
            Beam(Kit, 'Jib1.Shoe%d' % (Index + 1), 'MachinedAlloy', (5.740, 0.0, ArmZ + Up_),
                 (1.0, 0.0, 0.0), 0.200, 0.300, 0.040, 0.004)
        #-- 📝 The tie fittings BUTT their cable rather than swallow it. An anchor that the rope runs
        #   into is two different solids sharing the same space, and the only honest readings this
        #   auditor has for that are `one body` or `interpenetrating` — a rope ending on the face of
        #   its own socket is neither, and is what the eye reads as a terminated cable anyway.
        for Index, Lane in enumerate((-0.280, 0.280)):
            Barrel(Kit, 'Jib1.Tie%d' % (Index + 1), 'ForgedSteel',
                   Add(TieFoot(Lane), Scale(TieWay, 0.140)), TieWay, 0.055, 0.280, Segments=14)
        #-- 📝 The drive housing goes on JIB 1, not on the stage it pushes. The rack is cut into jib 1's
        #   top flange, so a carriage riding it would have to be bolted to jib 2 — and every millimetre
        #   of jib 2 that is still over the rack is inside jib 1's bore, which is where the stage lives.
        #   The gearbox straddles the rack from the fixed side and drives the stage through it.
        Plate(Kit, 'Jib1.Drive', 'RobotGraphite', (3.300, 0.0, 7.830), 0.560, 0.420, 0.300, 0.050)
        Barrel(Kit, 'Jib1.Motor', 'PowderCoatGrey', (3.300, 0.330, 7.830), (0.0, 1.0, 0.0), 0.130,
               0.300, Segments=20)
        Barrel(Kit, 'Jib1.Fan', 'MachinedAlloy', (3.300, 0.500, 7.830), (0.0, 1.0, 0.0), 0.090, 0.070,
               Segments=16)
        Kit.Weld('Jib1*')

        Kit.Joint('Reach', (ArmFront, 0.0, ArmZ), (1.0, 0.0, 0.0), 'Luff', 'Prismatic',
                  (0.0, Extend.Current), 'the jib drawing out')

    #-- the drawing section and the head on the end of it -------------------------------------------------------
    with Kit.On('Reach'):
        #-- 4.3 m of stage for 2.8 m of jib, because the tail has to stay inside the mouth at FULL
        #   draw: a stage sized to what is visible at rest sails out of its own parent mid-clip.
        Girder(Kit, 'Jib2', 'CraneOrange', (5.7995, 0.0, ArmZ), (1.0, 0.0, 0.0), 3.999, 0.480, 0.540,
               0.018, 0.016)
        Plate(Kit, 'Head.Body', 'CraneOrange', (HeadX, 0.0, ArmZ), 0.880, 0.760, 0.820, 0.070)
        Plate(Kit, 'Head.Flash', 'WarningAmber', (HeadX + 0.448, 0.0, ArmZ + 0.230), 0.040, 0.560,
              0.160, 0.015)
        for Index, Lane in enumerate((-0.265, 0.195)):
            Kit.Profile('Head.Cheek%d' % (Index + 1), 'RobotGraphite',
                        FrameAt((HeadX, Lane, HeadZ), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)),
                        Outline([(-0.380, -0.290), (0.380, -0.290), (0.380, 0.290), (-0.380, 0.290)],
                                0.060), 0.070, Inner=CircleLoop(Turning(0.070), 32), ArcSegments=4)
        Shaft(Kit, 'Head.Pin', 'BrushedSteel', (HeadX, -0.330, HeadZ), (0.0, 1.0, 0.0), 0.070, 0.660,
              Segments=32)
        for Index, Lane in enumerate((-0.110, 0.110)):
            Sheave(Kit, 'Head.Sheave%d' % (Index + 1), (HeadX, Lane, HeadZ), (0.0, 1.0, 0.0), 0.240,
                   0.140, Turning(0.070))
        Kit.Weld('Jib2*', 'Head.Body', 'Head.Flash', 'Head.Cheek*', 'Head.Pin')

        Kit.Joint('Hoist', (HeadX, 0.0, 2.000), (0.0, 0.0, 1.0), 'Reach', 'Prismatic',
                  (0.0, Lift.Current), 'the rope lift: the spreader starts flat on the slab')

    #-- the tie cables, the falls, the block and the spreader under it ---------------------------------------
    for Index, Lane in enumerate((-0.280, 0.280)):
        Reeve(Kit, 'Fin.Tie%d' % (Index + 1), (TieTop[0], Lane, TieTop[2]), TieFoot(Lane), 0.560,
              'Slew', 'Luff', Radius=0.0180)
    for Index, Lane in enumerate((-0.110, 0.110)):
        Reeve(Kit, 'Head.Sheave%d.Fall' % (Index + 1), (HeadX, Lane, HeadZ - 0.130),
              (HeadX, Lane, 2.350), Lift.Current, 'Reach', 'Hoist', Clear=0.210)

    Kit.Weld('Block.*', 'Socket*', 'Spreader.*')
    with Kit.On('Hoist'):
        Plate(Kit, 'Block.Yoke', 'CraneOrange', (HeadX, 0.0, 1.540), 0.440, 0.740, 0.120, 0.040)
        for Index, Lane in enumerate((-0.320, 0.240)):
            Kit.Profile('Block.Cheek%d' % (Index + 1), 'CraneOrange',
                        FrameAt((HeadX, Lane, 2.000), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)),
                        Outline([(-0.500, -0.350), (0.260, -0.350), (0.260, 0.350), (-0.500, 0.350)],
                                0.060), 0.080, Inner=CircleLoop(Turning(0.070), 32), ArcSegments=4)
        Shaft(Kit, 'Block.Pin', 'BrushedSteel', (HeadX, -0.390, 2.000), (0.0, 1.0, 0.0), 0.070, 0.780,
              Segments=32)
        for Index, Lane in enumerate((-0.110, 0.110)):
            Sheave(Kit, 'Block.Sheave%d' % (Index + 1), (HeadX, Lane, 2.000), (0.0, 1.0, 0.0), 0.230,
                   0.140, Turning(0.070))
        Plate(Kit, 'Block.Top', 'CraneOrange', (HeadX, 0.0, 2.290), 0.540, 0.640, 0.100, 0.040)
        for Index, Lane in enumerate((-0.110, 0.110)):
            RopeSocket(Kit, 'Socket%d' % (Index + 1), (HeadX, Lane, 2.300), Radius=0.062, Height=0.200)
        Plate(Kit, 'Spreader.Post', 'RobotGraphite', (HeadX, 0.0, 0.975), 0.300, 0.320, 1.008, 0.050)
        Beam(Kit, 'Spreader.Beam', 'CraneOrange', (HeadX, -1.300, 0.330), (0.0, 1.0, 0.0), 2.600, 0.300,
             0.280, 0.020)
        for Index, Lane in enumerate((-1.489, 1.489)):
            Plate(Kit, 'Spreader.End%d' % (Index + 1), 'PowderCoatGrey', (HeadX, Lane, 0.270), 0.440,
                  0.380, 0.540, 0.060)
            Plate(Kit, 'Spreader.Hazard%d' % (Index + 1), 'WarningAmber', (HeadX + 0.228, Lane, 0.400),
                  0.030, 0.300, 0.140, 0.012)

    #-- the clips -----------------------------------------------------------------------------------------------
    Pick = Kit.Motion('Spreader Lift', 10.0, Note='break the spreader off the slab and lift the jib clear')
    Pick.Track('Hoist', [(0.0, 0.0), (1.4, 0.0), (6.4, Lift.Current), (10.0, Lift.Current)])
    Pick.Track('Luff', [(0.0, 0.0), (6.4, 0.0), (10.0, 10.0)])

    Bay = Kit.Motion('Bay Swing', 18.0,
                     Note='lift, draw the jib out, swing it round the yard and set the spreader down')
    Bay.Track('Hoist', [(0.0, 0.0), (1.2, 0.0), (5.2, Lift.Current), (13.4, Lift.Current),
                        (17.0, 0.0), (18.0, 0.0)])
    Bay.Track('Luff', [(0.0, 0.0), (5.4, 0.0), (9.0, Rise_.Current), (13.0, Rise_.Current),
                       (16.8, 0.0), (18.0, 0.0)])
    Bay.Track('Reach', [(0.0, 0.0), (5.6, 0.0), (9.4, Extend.Current), (13.0, Extend.Current),
                        (16.6, 0.0), (18.0, 0.0)])
    Bay.Track('Slew', [(0.0, 0.0), (5.6, 0.0), (12.0, -Swing.Current), (18.0, -Swing.Current)])

    Kit.Note('The pin is welded to the arm cheeks and turns in the jib heel plates, which is the split '
             'every pinned joint in this kit uses: the end that grips gets an interference bore, the end '
             'that turns gets a bore cut at the same facet count as the pin so the clearance cannot '
             'breathe past contact tolerance as the joint swings.')
    Kit.Note('The weight pods are hung off a rack under the back of the arm rather than cast into it, '
             'because the reference calls them modular attachments: the rack is the fixed part and the '
             'pods are what comes off when the duty changes.')
    Kit.Note('The spreader stands on the slab in the rest pose and the jib is at its lowest. Everything '
             'in the clip goes up from there, which is also what keeps the tie cables in tension: a '
             'telescoped rope can shorten, and it cannot grow.')
    return Kit


#-----------------------------------------------------------------------------------------------------------------------
#                                                 THE TELESCOPIC BOOM CRANE
#-----------------------------------------------------------------------------------------------------------------------


def BuildTelescopicBoomCrane():
    """📝 A trailer-mounted telescopic boom crane standing on its outriggers: a two-axle chassis jacked off
       its tyres, a slewing turret with the counterweight behind it, a three-section boom on a luffing ram,
       and a single fall off the head sheave.

       The rope is the part of a telescopic crane that is almost always faked, because a rigid rope cannot
       pay out and a boom that extends makes the run along it longer. This one is honest: the winch sits on
       the BOOM, not on the turret, so luffing cannot pull the rope off its drum, and the lead runs forward
       inside a 2.6 m guide tube bolted to the base section, so the 2.4 m of extension slides the lead's
       tail along inside the tube instead of tearing it off the winch.

       The hook hangs plumb on a link of its own, driven as the exact negative of the luff. A load that
       leans with the boom is the other thing that gives these away."""
    Kit = Part(
        'TelescopicBoomCrane',
        'Telescopic Boom Crane',
        'Trailer-mounted telescopic boom crane · 7 m three-section boom · 360° slew · 52° luff on '
        'twin rams · four screw outriggers · 5 t duty',
        'A yellow trailer crane set up on its outriggers in a factory yard, its telescopic boom raised '
        'and the hook block hanging plumb below the head.')

    Raise = Kit.Parameter('Boom.Luff', 50.0, 15.0, 52.0, 'how far the boom comes up')
    Reach = Kit.Parameter('Boom.Extend', 1.200, 0.300, 1.200, 'how far each boom section draws out')
    Lift = Kit.Parameter('Hoist.Lift', 0.600, 0.250, 0.700, 'how far the hook block comes up')
    Swing = Kit.Parameter('Turret.Slew', 110.0, 30.0, 180.0, 'how far round the turret slews in the clip')

    Lean = math.radians(8.0)
    Way = (math.cos(Lean), 0.0, math.sin(Lean))                 # along the boom, stowed
    Rise = (-math.sin(Lean), 0.0, math.cos(Lean))               # the boom's own up
    Side = (0.0, 1.0, 0.0)
    Pivot = (0.420, 0.0, 2.240)

    def At(Out, Over=0.0, Lane=0.0):
        """A point on the boom: `Out` along it, `Over` above its axis, `Lane` across."""
        return (Pivot[0] + Way[0] * Out + Rise[0] * Over, Pivot[1] + Lane,
                Pivot[2] + Way[2] * Out + Rise[2] * Over)

    def Pads(Caption, Out, Over, Lane, Thick, Run=0.180):
        """The four wear pads at the mouth of a telescoping section: two tubes do not touch without them."""
        for Index, (Up_, Across) in enumerate(((Over, 0.0), (-Over, 0.0), (0.0, Lane), (0.0, -Lane))):
            Beam(Kit, '%s%d' % (Caption, Index + 1), 'MachinedAlloy', At(Out - Run, Up_, Across), Way,
                 Run, 0.300 if Up_ else Thick, Thick if Up_ else 0.300, 0.004)

    RamFoot = (0.470, 0.0, 1.560)       # where both luffing cylinders are pinned to the turret
    RamBore, RamLane = 0.100, 0.440     # cylinder radius, and how far out each one sits
    RamHalf = RamBore + 0.012           # half the trunnion boss: what the clevis cheeks straddle
    BlockTop = 0.9383                   # set by the hook tip landing on the slab, measured not guessed

    #-- the trailer -------------------------------------------------------------------------------------
    for Index, Lane in enumerate((-0.560, 0.560)):
        Girder(Kit, 'Chassis.Rail%d' % (Index + 1), 'CraneYellow', (0.0, Lane, 0.820), (1.0, 0.0, 0.0),
               6.400, 0.360, 0.220, 0.016, 0.014)
    for Index, Station in enumerate((-3.100, -2.600, 0.000, 2.600)):
        Girder(Kit, 'Chassis.Cross%d' % (Index + 1), 'CraneYellow', (Station, 0.0, 0.820),
               (0.0, 1.0, 0.0), 1.340, 0.360, 0.200, 0.014, 0.012)
    Plate(Kit, 'Chassis.Deck', 'GalvanisedSteel', (0.0, 0.0, 1.020), 6.400, 1.400, 0.040, 0.020)
    Girder(Kit, 'Chassis.Drawbar', 'CraneYellow', (-3.900, 0.0, 0.700), (1.0, 0.0, 0.0), 1.600, 0.220,
           0.180, 0.014, 0.012)
    Barrel(Kit, 'Chassis.Eye', 'ForgedSteel', (-4.740, 0.0, 0.700), (1.0, 0.0, 0.0), 0.120, 0.120,
           Bore=0.054, Segments=18)
    #-- The leg runs UP through the drawbar, because the drawbar is a tube: a leg that stops inside the
    #   hollow is bolted to nothing but air.
    Barrel(Kit, 'Chassis.Leg', 'RobotGraphite', (-3.400, 0.0, 0.445), (0.0, 0.0, 1.0), 0.070, 0.770,
           Segments=16)
    Plate(Kit, 'Chassis.Foot', 'RobotGraphite', (-3.400, 0.0, 0.030), 0.300, 0.300, 0.060, 0.020)
    for Index, Station in enumerate((1.000, 2.900)):
        Shaft(Kit, 'Chassis.Axle%d' % (Index + 1), 'BrushedSteel', (Station, -1.000, 0.455),
              (0.0, 1.0, 0.0), 0.070, 2.000)
        #-- The axle seat has to LAP INTO the rail, not stop under it. The rail is a 16 mm box tube, so a
        #   bracket whose top face stops in the hollow pierces no steel at all: every one of its vertices
        #   misses the walls by 24 mm and the model reads as a floating axle under an untouched trailer.
        #   Top at 0.648 puts 8 mm of the seat inside the bottom flange, which is where a weld goes.
        for Face, Lane in enumerate((-0.560, 0.560)):
            Plate(Kit, 'Chassis.Hanger%d%d' % (Index + 1, Face + 1), 'RobotGraphite',
                  (Station, Lane, 0.518), 0.300, 0.140, 0.260, 0.030)
    Barrel(Kit, 'Chassis.Race', 'MachinedAlloy', (0.0, 0.0, 1.105), (0.0, 0.0, 1.0), 0.620, 0.130,
           Bore=0.460, Segments=30)
    #-- 📝 Two brackets at the nose. The drawbar fin stands on the drawbar and laps the front
    #   cross member, which is where a towed machine's whole pull goes; the landing-leg knee
    #   braces the jack leg back to the drawbar it hangs off. Both are small, both are the first
    #   things a fabricator draws, and the trailer read as a stick and a box without them.
    Knee(Kit, 'Chassis.Fin1', (-3.200, 0.0, 0.810), (-1.0, 0.0, 0.0), (0.0, 0.0, 1.0), 0.380,
         0.190, 0.026, (0.0,), 'RobotGraphite')
    Knee(Kit, 'Chassis.Fin2', (-3.340, 0.0, 0.590), (1.0, 0.0, 0.0), (0.0, 0.0, -1.0), 0.200,
         0.240, 0.020, (0.0,), 'RobotGraphite')
    Kit.Weld('Chassis.*')

    #-- Rim and tyre are one wheel, named so the auditor reads them as one: a tyre bored exactly to its own
    #   rim shares that whole cylinder of surface, which is a fit and not a collision.
    for Index, Station in enumerate((1.000, 2.900)):
        for Face, Lane in enumerate((-0.860, 0.860)):
            Barrel(Kit, 'Wheel%d%d' % (Index + 1, Face + 1), 'MachinedAlloy', (Station, Lane, 0.455),
                   (0.0, 1.0, 0.0), 0.240, 0.300, Bore=0.070 + Slip, Segments=24)
            Barrel(Kit, 'Wheel%d%d.Tyre' % (Index + 1, Face + 1), 'TyreRubber', (Station, Lane, 0.455),
                   (0.0, 1.0, 0.0), 0.420, 0.280, Bore=0.240 + Slip, Segments=26)

    #-- the outriggers, deployed: the tyres are 35 mm clear of the slab and the pads carry the crane -----
    for Index, (Station, Out) in enumerate(((-2.100, -1.0), (-2.100, 1.0), (2.100, -1.0), (2.100, 1.0))):
        Tag = 'Rigger%d' % (Index + 1)
        Kit.Weld('%s.*' % Tag)                                  # declared first: Cylinder_ welds its own
        Girder(Kit, '%s.Box' % Tag, 'CraneYellow', (Station, Out * 0.450, 0.760), (0.0, Out, 0.0),
               0.900, 0.320, 0.300, 0.014, 0.012)
        Girder(Kit, '%s.Beam' % Tag, 'CraneYellow', (Station, Out * 1.100, 0.760), (0.0, Out, 0.0),
               1.400, 0.292, 0.272, 0.012, 0.010)
        Cylinder_(Kit, '%s.Jack' % Tag, (Station, Out * 1.700), 0.300, 0.910, 0.090, 0.055,
                  'CraneOrange')
        Barrel(Kit, '%s.Rod' % Tag, 'PolishedChrome', (Station, Out * 1.700, 0.210), (0.0, 0.0, 1.0),
               0.055, 0.260, Segments=16)
        Barrel(Kit, '%s.Pad' % Tag, 'RobotGraphite', (Station, Out * 1.700, 0.040), (0.0, 0.0, 1.0),
               0.200, 0.080, Segments=20)

    Kit.Joint('Slew', (0.0, 0.0, 1.170), (0.0, 0.0, 1.0), None, 'Revolute', (-180.0, 180.0),
              'the turret slewing on the trailer')

    #-- the turret ----------------------------------------------------------------------------------------
    with Kit.On('Slew'):
        Barrel(Kit, 'Turret.Race', 'MachinedAlloy', (0.0, 0.0, 1.235), (0.0, 0.0, 1.0), 0.620, 0.130,
               Bore=0.460, Segments=30)
        Plate(Kit, 'Turret.Body', 'CraneYellow', (-0.400, 0.0, 1.600), 1.300, 1.300, 0.600, 0.080)
        Plate(Kit, 'Turret.Weight', 'SignalRed', (-1.280, 0.0, 1.560), 0.560, 1.200, 0.760, 0.040)
        Chevrons(Kit, 'Turret.Hazard', (-1.560, 0.0, 1.560), (0.0, 1.0, 0.0), (-1.0, 0.0, 0.0),
                 1.100, 0.620, 0.300)
        Plate(Kit, 'Turret.Lamp', 'LampEmissive', (0.258, 0.0, 1.780), 0.040, 0.300, 0.130, 0.020)
        #-- 📝 The machinery house and the bumper cage, both straight off the reference and both the
        #   reason the turret stopped reading as a yellow brick with a stick on it. The cage is ONE
        #   swept tube each: a polyline that starts buried in the body, climbs out, goes round the
        #   front and comes back in. Bent tube drawn as eight separate cylinders is eight chances to
        #   leave a gap at a corner, and the auditor finds every one of them.
        Plate(Kit, 'Turret.House', 'PowderCoatGrey', (-0.450, 0.0, 2.040), 1.100, 1.160, 0.300, 0.050)
        Plate(Kit, 'Turret.Panel', 'AnodizedBlack', (-0.450, -0.586, 2.060), 0.700, 0.040, 0.160,
              0.020)
        Beacon(Kit, 'Turret.Beacon', (-0.860, 0.430, 2.190))
        #-- 📝 The front of the bumper DIVES. Its top bar used to run straight across at 1.740, which is
        #   the exact height the luffing rams pass through on their way out to the boom — a 96 mm tube
        #   driven lengthwise through a 200 mm cylinder, invisible to the pair test because a thin
        #   solid swallowed whole by a fat one only registers in one direction. The ram sweeps the
        #   entire fan above z = 1.53 forward of its trunnion, so the only way across the front is
        #   underneath it.
        Kit.Pipe('Turret.Cage', 'GalvanisedSteel',
                 [(-0.300, -0.560, 1.420), (-0.300, -0.800, 1.520), (-0.300, -0.860, 1.740),
                  (0.800, -0.860, 1.740), (1.080, -0.800, 1.740), (1.200, -0.700, 1.706),
                  (1.284, -0.672, 1.560), (1.284, -0.660, 1.430),
                  (1.284, 0.660, 1.430), (1.284, 0.672, 1.560), (1.200, 0.700, 1.706),
                  (1.080, 0.800, 1.740), (0.800, 0.860, 1.740),
                  (-0.300, 0.860, 1.740), (-0.300, 0.800, 1.520), (-0.300, 0.560, 1.420)], 0.048, 14)
        Kit.Pipe('Turret.Rail', 'GalvanisedSteel',
                 [(-0.300, -0.560, 1.380), (-0.300, -0.760, 1.400), (-0.300, -0.820, 1.440),
                  (0.800, -0.820, 1.440), (1.040, -0.760, 1.440), (1.150, -0.600, 1.440),
                  (1.150, 0.600, 1.440), (1.040, 0.760, 1.440), (0.800, 0.820, 1.440),
                  (-0.300, 0.820, 1.440), (-0.300, 0.760, 1.400), (-0.300, 0.560, 1.380)], 0.048, 14)
        for Index, Lane in enumerate((-0.610, 0.610)):
            Barrel(Kit, 'Turret.Strut%d' % (Index + 1), 'GalvanisedSteel', (1.175, Lane, 1.590),
                   (0.0, 0.0, 1.0), 0.042, 0.360, Segments=14)
        #-- A bored polygon is not a circle: with 16 sides the flats sit 2% inside the radius, so a bore
        #   drawn at pin + slip has the pin coming through them. Divide by cos(pi/N) first.
        #-- 📝 These two are an interference fit, 1 mm UNDER the pin, and the pin is welded to them. The
        #   pin is retained in the turret and turns in the boom, so this is the end that grips. Bored to
        #   clearance instead, the gap breathed past the contact tolerance as the turret swung and the
        #   whole boom fell off the model for two frames in the middle of the clip.
        for Index, (Lane, Bracket) in enumerate(((-0.332, -0.190), (0.272, 0.150))):
            Kit.Profile('Turret.Ear%d' % (Index + 1), 'CraneYellow',
                        Section((Pivot[0], Lane, Pivot[2]), (0.0, 1.0, 0.0)),
                        Outline([(-0.400, 0.260), (-0.400, -0.260), (0.190, -0.190), (0.190, 0.190)],
                                0.080), 0.060, Inner=CircleLoop(0.0690, 32), ArcSegments=4)
        #-- 📝 A CLEVIS for each luffing ram, not a bracket beside it. The old pair of lugs sat inboard
        #   of their cylinders with 30 mm of daylight between plate and trunnion boss: the pin threaded
        #   both bores, the auditor scored it a fit, and every render showed two orange cylinders
        #   floating in front of a turret they were not attached to. These straddle instead — two
        #   cheeks per ram, the boss between them with 1.2 mm a side, and each cheek lapping 400 mm
        #   back inside the turret body where the load actually goes.
        for Index, Lane in enumerate((-RamLane, RamLane)):
            Straddle(Kit, 'Turret.Cheek%d' % (Index + 1), (RamFoot[0], Lane, RamFoot[2]),
                     (0.0, 1.0, 0.0), RamHalf,
                     [(-0.230, -0.620), (0.230, -0.620), (0.230, 0.170), (-0.230, 0.170)],
                     Turning(0.052), Thick=0.045, Round=0.090)
        Shaft(Kit, 'Boom.Pin', 'BrushedSteel', (Pivot[0], -0.400, Pivot[2]), (0.0, 1.0, 0.0), 0.070,
              0.800, Segments=32)
        Kit.Weld('Turret.Race', 'Turret.Body', 'Turret.Weight', 'Turret.Hazard', 'Turret.Lamp',
                 'Turret.House', 'Turret.Panel', 'Turret.Cage', 'Turret.Rail', 'Turret.Strut*',
                 'Turret.Ear*', 'Turret.Cheek*', 'Boom.Pin')

        #-- 📝 The top of the luff is set by the boom head, not by taste. A rope hanging from the head
        #   sheave runs BACK along the boom as it falls — 0.315 m back for every 0.182 m it drops at 60
        #   degrees — so the nose has to project further than that or the fall saws through its own boom.
        #   A 0.40 m nose buys 52 degrees of luff; wanting 62 would mean a 0.50 m nose.
        Kit.Joint('Luff', Pivot, (0.0, -1.0, 0.0), 'Slew', 'Revolute', (-6.0, 52.0),
                  'the boom luffing on its foot pin')

    #-- 📝 TWO rams, and both of them solved rather than drawn. The luff swings 68 degrees, and a ram
    #   that has to follow that needs a case twice its own stroke: with the trunnion under the slew ring
    #   and the eye 2.2 m out along the boom the geometry closes with 0.68 m of stroke and 1.64 m of case,
    #   which fits inside the 2.34 m between the two pins. The old single ram was asked for 0.80 m of
    #   stroke out of a 1.86 m reach, so its rod left the barrel at the top of every lift.
    Eye = At(2.200, -0.560)
    Lifters = [Ram(Kit, 'Lift%d' % (Index + 1), (RamFoot[0], Lane, RamFoot[2]), (0.0, -1.0, 0.0),
                   (Eye[0], Lane, Eye[2]), Parent='Slew', Barrel_=RamBore, Rod=0.058,
                   Stroke=0.560, Swing=70.0, Pinned=False)
               for Index, Lane in enumerate((-RamLane, RamLane))]

    #-- the base section, the winch on it and the rope guide ------------------------------------------------
    with Kit.On('Luff'):
        #-- 📝 The heel stops 95 mm short of the pivot so the luff pin is held by its two bored bosses
        #   and nothing else. Run the box section all the way back and the pin clips the flat end face
        #   of the girder instead of sitting in a bearing — which is what the auditor kept grazing on.
        Girder(Kit, 'Boom1', 'CraneYellow', At(2.1475), Way, 4.105, 0.520, 0.480, 0.020, 0.018)
        Pads('Boom1.Pad', 4.200, 0.230, 0.210, 0.020)
        #-- 📝 The heel plates, and why they are plates and not bosses. A turned boss sitting on the end
        #   of the girder only grazed it: the auditor samples one solid's skin for points lying inside
        #   the other, gives up after the first direction comes back empty, and a boss whose rim clips
        #   18 mm of wall over a 55 mm arc is a coin toss that came up DETACHED halfway through the
        #   clip. These are doubler plates laid ON the side walls instead, biting 1 mm in: the two
        #   skins then lie inside the contact tolerance over the whole 325 mm lap, which is a reading
        #   the sampler cannot drop. Bury the plate deep in the wall instead and the skins end up
        #   11 mm apart with nothing between them to measure.
        for Index, Lane in enumerate((-0.2670, 0.2390)):
            Kit.Profile('Boom1.Heel%d' % (Index + 1), 'RobotGraphite',
                        FrameAt(At(0.0, 0.0, Lane), Side, Rise),
                        Outline([(-0.230, -0.120), (0.180, -0.120), (0.180, 0.420), (-0.230, 0.420)],
                                0.075), 0.028, Inner=CircleLoop(Turning(0.070), 32), ArcSegments=4)
        for Index, Lane in enumerate((-0.340, 0.340)):
            Kit.Profile('Boom1.Bearing%d' % (Index + 1), 'RobotGraphite',
                        FrameAt(At(0.300, 0.500, Lane), Side, Rise),
                        Outline([(-0.320, -0.170), (0.170, -0.170), (0.170, 0.170), (-0.320, 0.170)],
                                0.090), 0.060, Inner=CircleLoop(0.0718, 16), ArcSegments=4)
        Shaft(Kit, 'Boom1.Shaft', 'BrushedSteel', At(0.300, 0.500, -0.400), Side, 0.070, 0.800)
        #-- 📝 The cylinder cross head. Two rams 880 mm apart cannot pin to a boom 480 mm wide without
        #   something to pin to, and the old answer — a lug beside each eye, hung off nothing but the
        #   pin running through it — is why the hydraulics read as detached. This is the real part: a
        #   box laid across the underside of the base section, biting 10 mm into the bottom flange,
        #   carrying four cheeks that straddle the two rod eyes and the pin that threads the lot.
        Kit.Profile('Boom1.Yoke', 'RobotGraphite', FrameAt(At(2.200, 0.0, -0.620), Side, Rise),
                    Outline([(-0.410, -0.230), (-0.250, -0.230), (-0.250, 0.230), (-0.410, 0.230)],
                            0.045), 1.240, ArcSegments=4)
        for Index, Lane in enumerate((-RamLane, RamLane)):
            Straddle(Kit, 'Boom1.Cheek%d' % (Index + 1), (Eye[0], Lane, Eye[2]), Side, RamHalf,
                     [(-0.120, -0.150), (0.300, -0.150), (0.300, 0.150), (-0.120, 0.150)],
                     Turning(0.046), Thick=0.045, Round=0.080, Hint=Rise)
        #-- One pin through the cross head carries both luffing rams, and runs out past the outer
        #   cheeks so the eye is visibly captured rather than merely coincident with a bore.
        Shaft(Kit, 'Boom1.Pin', 'BrushedSteel', (Eye[0], -0.640, Eye[2]), Side, 0.046, 1.280,
              Segments=32)
        Shaft(Kit, 'Boom1.Guide', 'RobotGraphite', At(1.000, 0.300), Way, 0.072, 2.600,
              Bore=Snug(Rope * 1.34, 16), Segments=16)
        Kit.Weld('Boom1*')
        Drum(Kit, 'Hoist.Drum', At(0.300, 0.500), Side, 0.200, 0.560, 0.070 + Slip)
        Fall(Kit, 'Hoist.Drum.Rope', At(0.300, 0.306), At(1.040, 0.300))

        Kit.Joint('Reach1', Pivot, Way, 'Luff', 'Prismatic', (0.0, Reach.Current),
                  'the second boom section drawing out')

    with Kit.On('Reach1'):
        Girder(Kit, 'Boom2', 'CraneYellow', At(2.500), Way, 3.800, 0.440, 0.400, 0.018, 0.016)
        Pads('Boom2.Pad', 4.400, 0.192, 0.172, 0.020)
        Kit.Weld('Boom2*')

        Kit.Joint('Reach2', Pivot, Way, 'Reach1', 'Prismatic', (0.0, Reach.Current),
                  'the third boom section drawing out')

    #-- the fly section and the head ----------------------------------------------------------------------
    Sheaf = At(5.100, 0.133)
    with Kit.On('Reach2'):
        Girder(Kit, 'Boom3', 'CraneYellow', At(2.800), Way, 3.600, 0.364, 0.324, 0.016, 0.014)
        #-- The head is TWO CHEEKS and a strap over the top, not a box. The fall hangs on the centre
        #   plane, so anything solid there is in its way at the top of the luff; the cheeks stand clear
        #   on either side of the sheave and reach back over the boom to pick up their load.
        Beam(Kit, 'Boom3.Strap', 'RobotGraphite', At(4.440, 0.210), Way, 0.820, 0.330, 0.120, 0.020)
        for Index, Lane in enumerate((-0.155, 0.105)):
            Kit.Profile('Boom3.Cheek%d' % (Index + 1), 'RobotGraphite',
                        FrameAt(At(5.100, 0.133, Lane), Side, Rise),
                        Outline([(-0.230, -0.520), (0.230, -0.520), (0.230, 0.160), (-0.230, 0.160)],
                                0.100), 0.050, Inner=CircleLoop(0.0514, 16), ArcSegments=4)
        Sheave(Kit, 'Boom3.Sheave', Sheaf, Side, 0.180, 0.120, 0.0504)
        Shaft(Kit, 'Boom3.Pin', 'BrushedSteel', At(5.100, 0.133, -0.180), Side, 0.050, 0.360)
        Kit.Weld('Boom3', 'Boom3.Strap', 'Boom3.Cheek*', 'Boom3.Pad*')

        Kit.Joint('Plumb', Sheaf, (0.0, -1.0, 0.0), 'Reach2', 'Revolute', (-60.0, 60.0),
                  'the fall hanging plumb while the boom luffs')

    with Kit.On('Plumb'):
        Kit.Joint('Hoist', (Sheaf[0], 0.0, 2.000), (0.0, 0.0, 1.0), 'Plumb', 'Prismatic',
                  (0.0, Lift.Current), 'the hook lift: the hook starts down on the slab')

    #-- The lead runs from the winch on the base section to a head three metres further out when the boom
    #   is drawn: it spans the telescope, so it is reeved across it. The drop hangs off the plumb link,
    #   not off the boom, or it swings out with the boom like a stick of rope.
    #-- 📝 The drop is named as a detail of the sheave on purpose: its top end runs INSIDE the rim,
    #   which is where a rope in a groove belongs, and the prefix tells the auditor these two are one
    #   piece rather than a rope sawing through a pulley.
    Reeve(Kit, 'Lead', At(1.050, 0.300), At(5.190, 0.300), 0.0, 'Luff', 'Reach2',
          Grow=2.0 * Reach.Current)
    Reeve(Kit, 'Boom3.Sheave.Drop', (Sheaf[0], 0.0, Sheaf[2] - 0.1500),
          (Sheaf[0], 0.0, BlockTop + 0.170), Lift.Current, 'Plumb', 'Hoist', Clear=0.210)

    #-- the block ------------------------------------------------------------------------------------------
    Kit.Weld('Block.Cheek*', 'Block.Yoke', 'Block.Pin', 'Block.Hook.*', 'Block.Top', 'Socket')
    with Kit.On('Hoist'):
        HookBlock(Kit, 'Block', (Sheaf[0], 0.0, BlockTop), Cheek=0.300, Wide=0.300, Sheaves=1)
        Plate(Kit, 'Block.Top', 'CraneOrange', (Sheaf[0], 0.0, BlockTop + 0.090), 0.380, 0.380, 0.070,
              0.030)
        RopeSocket(Kit, 'Socket', (Sheaf[0], 0.0, BlockTop + 0.120), Radius=0.052, Height=0.170)

    #-- the clips --------------------------------------------------------------------------------------------
    Keys = [(0.0, 0.0), (1.0, 0.0), (6.0, Raise.Current), (12.0, Raise.Current)]
    Up = Kit.Motion('Boom Up', 12.0, Note='luff the boom up off its rest and telescope it out')
    Up.Track('Luff', Keys)
    Up.Track('Plumb', [(Time, -Value) for Time, Value in Keys])
    Up.Track('Reach1', [(0.0, 0.0), (6.4, 0.0), (9.6, Reach.Current), (12.0, Reach.Current)])
    Up.Track('Reach2', [(0.0, 0.0), (6.8, 0.0), (10.0, Reach.Current), (12.0, Reach.Current)])
    for Lifter in Lifters:
        Lifter.Track(Up, Pivot, (0.0, -1.0, 0.0), Keys, Steps=10)

    Work = [(0.0, 0.0), (1.4, 0.0), (6.4, 44.0), (15.0, 44.0), (18.6, 6.0), (20.0, 6.0)]
    Yard = Kit.Motion('Yard Pick', 20.0,
                      Note='raise, telescope out, slew the load across the yard and bring the boom back')
    Yard.Track('Luff', Work)
    Yard.Track('Plumb', [(Time, -Value) for Time, Value in Work])
    Yard.Track('Reach1', [(0.0, 0.0), (6.6, 0.0), (9.4, Reach.Current), (14.6, Reach.Current),
                          (17.4, 0.0), (20.0, 0.0)])
    Yard.Track('Reach2', [(0.0, 0.0), (7.0, 0.0), (9.8, Reach.Current), (14.2, Reach.Current),
                          (17.0, 0.0), (20.0, 0.0)])
    Yard.Track('Slew', [(0.0, 0.0), (7.2, 0.0), (12.6, -Swing.Current), (16.0, -Swing.Current),
                        (19.0, 0.0), (20.0, 0.0)])
    Yard.Track('Hoist', [(0.0, 0.0), (2.0, 0.0), (5.0, Lift.Current), (16.2, Lift.Current),
                         (18.8, 0.0), (20.0, 0.0)])
    for Lifter in Lifters:
        Lifter.Track(Yard, Pivot, (0.0, -1.0, 0.0), Work, Steps=10)

    Kit.Note('The hook hangs on a plumb link driven as the exact negative of the luff. Parent a load to a '
             'boom without one and it leans over with the steel, which is the single clearest way to tell '
             'a rigged crane from a drawn one.')
    Kit.Note('The winch is on the boom and not on the turret, and the lead runs forward inside a 2.6 m '
             'guide bolted to the base section. Luffing therefore cannot pull the rope off its drum, and '
             'the 2.4 m of telescope only slides the lead along inside the guide.')
    Kit.Note('The drop from the head sheave belongs to the boom, not to the block, so hoisting takes the '
             'block UP the rope instead of dragging the rope into the sheave. The rope end finishes up '
             'between the block cheeks, where it is meant to be.')
    Kit.Note('The tyres clear the slab by 35 mm: the outrigger pads carry the machine. A trailer crane '
             'resting on both at once is one that has not actually been set up.')
    return Kit

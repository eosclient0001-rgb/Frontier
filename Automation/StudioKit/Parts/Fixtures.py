#==========================================================================================================================================
#                                                           FIXTURES.PY
#==========================================================================================================================================
# 🧩 Architectural and industrial light fittings — the things bolted to a ceiling rather than stood on a tripod.
#    Metres, Z up. Every fitting hangs: it is authored with its LOWEST SURFACE on z = 0 and the ceiling plate at
#    the top of the bounding box, so the kit's "stands on z = 0" contract still holds and the manifest's Extent
#    reports the drop. Lift one to ceiling height and it reads the right way up.
#
#    Four rules run through every builder here, because they are the four ways a light fitting goes wrong:
#
#      * NOTHING HANGS IN THE AIR. A suspension wire is not a line drawn between two points. Every rose, lug and
#        gland in this file is BORED, and the wire or the flex runs a centimetre up inside that bore, so the
#        auditor measures a socketed joint and the render has no daylight at either end.
#      * EVERY CUT END IS BROKEN. A luminaire is turned, folded and extruded aluminium: there is no such thing as
#        a sharp 90° arris on one. `ChamferedTube` and `ChamferedBar` put a 45° break on both ends of everything
#        that is cut to length, and a section change inside a turned body is a fold in that body's own lathe
#        profile — never a ring dropped over the end of it.
#      * A DIAMETER CHANGE IS A STEP, NOT A COLLISION. Where a slim tube runs into a fat end cap or a coupler the
#        cap is BORED over the tube and chamfered down to it, so the two read as one drawn assembly.
#      * NOTHING SHARES A VOLUME IT HAS NOT DECLARED. Every slip fit is cut `Slip` over its shaft. Where solids do
#        share space it is because they are one pressing (declared with Weld) or because one is captioned as the
#        other's own feature (`Tube.Body.Lens2`).

import math

from Assembly import Part, RoundedRectangle
from Geometry import Cross, Dot, FloorFrame, FrameAt, Normalize
from Parts.Common import Knurl, Lathe, Outline, RoundedLathe, Sleeve

Storey = 3.000                      # 📝 every fixture here hangs from a 3 m ceiling, not off the floor
Slip = 0.00030                      # every bore in this file is cut this much over the shaft that enters it
Break = 0.0018                      # the house chamfer: every cut end of every extrusion and turning carries it
WireRadius = 0.00110                # suspension wire
WireBore = WireRadius + Slip
CordRadius = 0.00320                # braided mains flex
CordBore = CordRadius + Slip


#------------------------------------------------------------------------------------------------------------------------
#                                                     SHARED VOCABULARY
#------------------------------------------------------------------------------------------------------------------------

def Bearing(First, Second):
    """Unit direction from First to Second, and the distance between them."""
    Run = tuple(Second[Axis] - First[Axis] for Axis in range(3))
    Span = math.sqrt(sum(Value * Value for Value in Run)) or 1.0
    return tuple(Value / Span for Value in Run), Span


def Along(Point, Direction, Distance):
    """Step a world point along a direction."""
    return tuple(Point[Axis] + Direction[Axis] * Distance for Axis in range(3))


def Rise(Axis):
    """The unit vector square to `Axis` that points as near straight up as it can — the 'top' of a tilted
       barrel, which is where a yoke or a stem has to land on it."""
    Up = (0.0, 0.0, 1.0)
    Lean = Dot(Up, Axis)
    Residue = tuple(Up[Index] - Axis[Index] * Lean for Index in range(3))
    return Normalize(Residue) if math.sqrt(sum(V * V for V in Residue)) > 1.0e-6 else (1.0, 0.0, 0.0)


def SectionFrame(Origin, Heading):
    """A sketch plane square to a horizontal run: local x across it, local y world-up, local z along it."""
    Across = Cross((0.0, 0.0, 1.0), Heading)
    if math.hypot(*Across[:2]) < 1.0e-9:
        Across = (1.0, 0.0, 0.0)
    return FrameAt(Origin, Normalize(Heading), Normalize(Across))


def ChamferedBar(Target, Caption, Material, Frame_, Width, Depth, Length, Round=0.0030,
                 Chamfer=Break, Start=0.0, ArcSegments=6):
    """📝 A rectangular bar whose two cut ends are broken by a 45° chamfer, as four lofted sections.

       An extrusion with square ends is the giveaway that a bar was drawn rather than cut: a real one comes
       off the saw and gets its arrises broken before it is anodised. The chamfer is part of the solid — the
       loft runs inset, full, full, inset — so there is no ring to come adrift of it."""
    Inner = RoundedRectangle(Width - 2.0 * Chamfer, Depth - 2.0 * Chamfer, max(Round - Chamfer, 0.0005))
    Outer = RoundedRectangle(Width, Depth, max(Round, Chamfer + 0.0005))
    Target.Loft(Caption, Material, Frame_, [
        (Inner, Start), (Outer, Start + Chamfer),
        (Outer, Start + Length - Chamfer), (Inner, Start + Length)], ArcSegments)


def ChamferedTube(Target, Caption, Material, Origin, Axis, Radius, Length, Chamfer=Break, Bore=0.0,
                  Segments=30):
    """A turned cylinder — solid or bored — with a 45° break at each end, cut as one lathe profile."""
    Target.Revolve(Caption, Material, FrameAt(Origin, Normalize(Axis)), Lathe([
        (Bore, 0.0), (Radius - Chamfer, 0.0), (Radius, Chamfer),
        (Radius, Length - Chamfer), (Radius - Chamfer, Length), (Bore, Length)]), Segments)


def SpigotCap(Target, Caption, Material, Origin, Axis, Radius, Length, Bore, Lap, Chamfer=0.0025,
              Segments=32):
    """📝 The fat turned end cap a slim tube runs into: solid nose, chamfered face, and a `Lap` of bore at the
       inboard end that the tube actually enters.

       Butt a cap against the cut end of a tube and the joint is a circle of contact the auditor is right to
       call grazing. Bore it and the tube is socketed `Lap` deep, which is both how the fitting is made and
       what stops a hairline of background showing between the two at a grazing angle."""
    Target.Revolve(Caption, Material, FrameAt(Origin, Normalize(Axis)), Lathe([
        (0.0, 0.0), (Radius - Chamfer, 0.0), (Radius, Chamfer),
        (Radius, Length - Chamfer), (Radius - Chamfer, Length),
        (Bore, Length), (Bore, Length - Lap), (0.0, Length - Lap)]), Segments)


def FoldedSheet(Points, Thickness, Round=0.004):
    """📝 A folded metal sheet as ONE closed section: walk the fold line, offset it both ways by half the
       thickness, and come back down the other side. Mitred at every vertex, so a fold keeps its wall
       thickness instead of pinching the way a naive per-segment offset does.

       Modelling a folded plate as several overlapping slabs is the usual approach and it is wrong twice: the
       overlaps are interpenetrations, and the folds read as a stack of cards rather than one bent sheet. One
       section extruded once is a single watertight solid with no seam to find.
    """
    Count = len(Points)
    Normals = []
    for Index in range(Count):
        if Index == 0:
            Before, After = Points[0], Points[1]
        elif Index == Count - 1:
            Before, After = Points[Count - 2], Points[Count - 1]
        else:
            Before, After = Points[Index - 1], Points[Index + 1]
        Run = (After[0] - Before[0], After[1] - Before[1])
        Span = math.hypot(*Run) or 1.0
        Left = (-Run[1] / Span, Run[0] / Span)
        #-- mitre: stretch the averaged normal so the OFFSET faces, not the normals, meet at the fold --------
        Scale = 1.0
        if 0 < Index < Count - 1:
            First = (Points[Index][0] - Points[Index - 1][0], Points[Index][1] - Points[Index - 1][1])
            FirstSpan = math.hypot(*First) or 1.0
            Unit = (-First[1] / FirstSpan, First[0] / FirstSpan)
            Cosine = Left[0] * Unit[0] + Left[1] * Unit[1]
            Scale = 1.0 / max(0.34, abs(Cosine))
        Normals.append((Left[0] * Scale, Left[1] * Scale))

    Half = 0.5 * Thickness
    Shape = [(Points[I][0] + Normals[I][0] * Half, Points[I][1] + Normals[I][1] * Half)
             for I in range(Count)]
    Shape += [(Points[I][0] - Normals[I][0] * Half, Points[I][1] - Normals[I][1] * Half)
              for I in range(Count - 1, -1, -1)]
    return Outline(Shape, Round)


def BarSection(Start, End, Width, Round=0.0):
    """A flat bar between two points of a sketch — the leg of a yoke, the blade of a bracket."""
    Run = (End[0] - Start[0], End[1] - Start[1])
    Span = math.hypot(*Run) or 1.0
    Side = (-Run[1] / Span * 0.5 * Width, Run[0] / Span * 0.5 * Width)
    Corners = [(Start[0] + Side[0], Start[1] + Side[1]), (End[0] + Side[0], End[1] + Side[1]),
               (End[0] - Side[0], End[1] - Side[1]), (Start[0] - Side[0], Start[1] - Side[1])]
    return Outline(Corners, Round)


def BarrelProfile(Radius, Length, Bezel=0.0024, Wall=0.0048):
    """📝 The lathe profile of a cylinder spot, as (radius, height) from the centre of its back face.

       The barrel, the break on its back arris, the bezel standing proud at the mouth and the bore the
       reflector sits in are all folds in this ONE profile. A bezel modelled as a ring slipped over the front
       looks turned from outside and is two parts sharing a wall in section; this cannot come apart.

       `Wall` is what makes a spot read as a spot. A cylinder with a 12 mm wall is a bollard: the mouth is
       all metal and the aperture a porthole in the middle of it. A spun or die-cast barrel is about 5 mm,
       so nearly the whole face of the fitting is the reflector you are looking into."""
    Bore = Radius - Wall
    return [
        (0.0, 0.0), (Radius - 0.0030, 0.0), (Radius, 0.0030),
        (Radius, Length - 0.0190), (Radius + Bezel, Length - 0.0160),
        (Radius + Bezel, Length - 0.0040), (Radius + Bezel - 0.0030, Length),
        (Bore + 0.0022, Length), (Bore, Length - 0.0060), (Bore, 0.0090), (0.0, 0.0090)]


def BarrelDrop(Radius, Length, Lean, Bezel=0.0024, Wall=0.0048):
    """How far the lowest point of a tilted spot barrel falls below the centre of its back face — the number
       that puts the rim of a leaning cylinder exactly on the floor."""
    return max(Height * math.cos(Lean) + Rim * math.sin(Lean)
               for Rim, Height in BarrelProfile(Radius, Length, Bezel, Wall))


def CableBoss(Target, Caption, Origin, Axis=(0.0, 0.0, 1.0), Radius=0.0090, Height=0.018,
              Bore=WireBore, Material='PowderCoatBlack', Sink=0.006, Round=0.0022, Segments=20):
    """📝 The bored lug a suspension wire or a flex actually enters, returned by its mouth.

       `Sink` buries the base of the lug in whatever carries it, so the lug is welded into that pressing
       rather than perched on its skin; the bore is what the wire is socketed into at the other end. A solid
       boss with a wire parked underneath is the defect this helper exists to make impossible.

       `Height` has to beat the bite the wire or the flex takes by a few millimetres. The bore is a hole in
       THIS lug and in nothing else, so a cable that reaches further than the lug is standing in whatever the
       lug is sunk into — the body of the tube, the floor of a barrel — and that is an interpenetration the
       auditor is right to call.
    """
    Direction = Normalize(Axis)
    Target.Revolve(Caption, Material, FrameAt(Origin, Direction), RoundedLathe(
        [(Bore, -Sink), (Radius, -Sink), (Radius, Height), (Bore, Height)], Round, Skip=(0, 1, 3)),
        Segments)
    return Along(Origin, Direction, Height)


def CeilingRose(Target, Caption, Spot, Radius=0.028, Material='PowderCoatBlack', Bore=WireBore,
                Spigot=0.0075, Segments=28):
    """📝 The canopy a suspension disappears into: a bored plate with a filleted spigot under it. `Spot` is on
       the ceiling; the returned point is the spigot's mouth, which is where a wire or a flex is measured from."""
    Plate, Neck = 0.011, max(0.0064, Bore + 0.0038)       # the spigot has to be fatter than its own bore
    Mouth = (Spot[0], Spot[1], Spot[2] - Plate - Spigot)
    Target.Revolve(Caption, Material, FloorFrame(Mouth), RoundedLathe(
        [(Bore, 0.0), (Neck, 0.0), (Neck, Spigot), (Radius - 0.004, Spigot),
         (Radius, Spigot + 0.004), (Radius, Spigot + Plate), (Bore, Spigot + Plate)],
        0.0016, Skip=(0, 5, 6)), Segments)
    return Mouth


def DropWire(Target, Caption, Top, Bottom, Radius=WireRadius, Material='BrushedSteel', Bite=0.013):
    """📝 A suspension wire that is socketed at both ends: it starts `Bite` up inside the rose's bore and
       finishes `Bite` down inside the lug's.

       A wire drawn from the face of a canopy to the face of a fitting touches each along one circle a
       millimetre across. That is a near miss, not a joint — the auditor calls it grazing, and the render
       shows daylight at both ends the moment anything moves."""
    Direction, _ = Bearing(Top, Bottom)
    Target.Pipe(Caption, Material, [Along(Top, Direction, -Bite), Along(Bottom, Direction, Bite)],
                Radius, 10)


def LoopCord(Target, Caption, Top, Bottom, HeadAxis=(0.0, 0.0, -1.0), TailAxis=(0.0, 0.0, 1.0),
             Sag=0.24, Radius=CordRadius, Material='CableJacket', Steps=22, Bite=0.012):
    """📝 A flex drawn as one cubic between two bores, leaving each along the axis of the fitting it enters.

       Pulling a sagging cable through a sine wave and then burying its ends is how a flex ends up entering a
       gland sideways and slicing out through the wall of it. Here the end tangents ARE the two fittings'
       axes, so the straight tail that reaches up inside each bore is collinear with the curve it continues."""
    Head, Tail = Normalize(HeadAxis), Normalize(TailAxis)
    ControlA, ControlB = Along(Top, Head, Sag), Along(Bottom, Tail, Sag)
    Points = [Along(Top, Head, -Bite)]
    for Step in range(Steps + 1):
        Fraction = Step / Steps
        Rest = 1.0 - Fraction
        Points.append(tuple(
            Rest ** 3 * Top[Axis] + 3.0 * Rest * Rest * Fraction * ControlA[Axis]
            + 3.0 * Rest * Fraction * Fraction * ControlB[Axis] + Fraction ** 3 * Bottom[Axis]
            for Axis in range(3)))
    Points.append(Along(Bottom, Tail, -Bite))
    Target.Pipe(Caption, Material, Points, Radius, 12)


def SpotBarrel(Target, Caption, Origin, Axis, Radius=0.0195, Length=0.095, Material='PowderCoatBlack',
               Glass='OpalDiffuser', Bezel=0.0024, Wall=0.0048, Segments=32):
    """📝 A cylinder spot turned as ONE body, with the faceted reflector recessed inside it and the lamp
       capsule at the cone's throat. `Origin` is the centre of the back face, which is also what comes back.

       The cone and the capsule are captioned as the barrel's own features because that is what they are —
       you look INTO a spot and find a reflector set back behind the aperture, not a disc across it."""
    Direction = Normalize(Axis)
    Carrier = FrameAt(Origin, Direction)
    Bore = Radius - Wall
    Floor, Throat = 0.0090, 0.0215
    Target.Revolve('%s.Barrel' % Caption, Material, Carrier,
                   RoundedLathe(BarrelProfile(Radius, Length, Bezel, Wall), 0.0014, Skip=(0, 10)), Segments)
    Target.Revolve('%s.Barrel.Cone' % Caption, 'SatinAluminium',
                   FrameAt(Along(Origin, Direction, Throat), Direction), Lathe(
                       [(0.0075, 0.0), (0.0097, 0.0), (Bore + 0.0004, Length - 0.0062 - Throat),
                        (Bore - 0.0018, Length - 0.0062 - Throat)]), Segments)
    Target.Revolve('%s.Barrel.Cone.Lamp' % Caption, Glass,
                   FrameAt(Along(Origin, Direction, Floor - 0.0020), Direction),
                   RoundedLathe([(0.0, 0.0), (0.0098, 0.0), (0.0098, 0.0185), (0.0, 0.0185)],
                                0.0030, Skip=(0, 3)), 24)
    return Origin


def LensRun(Target, Caption, Centre, Heading, Axis, Radius, Spans, Glass='OpalDiffuser',
            Proud=0.0012, Wide=0.0150, Deep=0.0080):
    """📝 The opal strip let into the underside of a drawn tube, run in the clear lengths between whatever is
       clamped round it.

       The lens is captioned as the body's own glazing because that is what it is, and it is cut at every
       collar and coupler rather than driven through one — a continuous strip through a bored ring is a
       length of glass crossing a ring of aluminium, which is exactly the overlap the auditor is for."""
    Unit = Normalize(Heading)
    Carrier = SectionFrame(Centre, Unit).ShiftedLocal((0.0, 0.5 * Deep - Radius - Proud, 0.0))
    for Index, (Low, High) in enumerate(Spans):
        if High - Low < 0.040:
            continue
        Target.Profile('%s.Lens%d' % (Caption, Index + 1), Glass, Carrier,
                       RoundedRectangle(Wide, Deep, 0.0022), High, Start=Low, ArcSegments=6)
    return Axis


#------------------------------------------------------------------------------------------------------------------------
#                                                   LINEAR TUBE PENDANT
#------------------------------------------------------------------------------------------------------------------------

def BuildLinearTubePendant():
    """📝 The slim round LED tube on wires. It is one drawn tube running the whole length, picked up by three
       FAT turned fittings — an end cap at each end and a coupler at mid span — each bored over the tube and
       chamfered down to it, with the suspension entering the top of the fitting itself.

       The fitting is what carries the load and what the wire goes into, so it is also the only place the
       lens can stop. Everywhere else the strip runs unbroken, because that is what a lit line is."""
    Kit = Part(
        'LinearTubePendant',
        'Linear Tube Pendant',
        'Suspended LED tube luminaire · 1.8 m drawn tube · bored turned end caps and mid coupler · flex feed',
        'Architectural pendant: a slim lit tube hung from fat turned end fittings on wires.')

    Span = Kit.Parameter('Fixture.TubeLength', 1.800, 0.900, 3.000, 'tube length over the end caps')
    Drop = Kit.Parameter('Fixture.Drop', 0.820, 0.250, 2.000, 'fitting top to the ceiling plate')
    Gauge = Kit.Parameter('Fixture.TubeRadius', 0.0180, 0.0130, 0.0300, 'tube outside radius')

    Radius = Gauge.Current
    Fat = Radius + 0.0088                                     # the turned fittings, and the lowest thing here
    Axis = Fat                                                # fitting underside on z = 0
    Reach = 0.5 * Span.Current
    Cap, Couple, Lap = 0.0900, 0.0720, 0.0640
    Ceiling = Axis + Fat + Drop.Current

    #-- one tube, end to end, socketed into all three fittings ---------------------------------------------
    Kit.Cylinder('Tube.Body', 'PowderCoatBlack', FrameAt((-Reach + 0.0180, 0.0, Axis), (1.0, 0.0, 0.0)),
                 Radius, Span.Current - 0.0360, Segments=32)
    LensRun(Kit, 'Tube.Body', (0.0, 0.0, Axis), (1.0, 0.0, 0.0), Axis, Radius,
            [(-Reach + Cap + 0.0060, -0.5 * Couple - 0.0060),
             (0.5 * Couple + 0.0060, Reach - Cap - 0.0060)])

    Fittings = []
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        SpigotCap(Kit, 'Tube.Cap%s' % Side, 'PowderCoatBlack', (Sign * Reach, 0.0, Axis),
                  (-Sign, 0.0, 0.0), Fat, Cap, Radius + Slip, Lap)
        Fittings.append('Tube.Cap%s' % Side)
    ChamferedTube(Kit, 'Tube.Coupler', 'PowderCoatBlack', (-0.5 * Couple, 0.0, Axis), (1.0, 0.0, 0.0),
                  Fat, Couple, 0.0025, Radius + Slip, 32)
    Fittings.append('Tube.Coupler')

    #-- the suspension picks the tube up by its fittings, never by the drawn section -----------------------
    Lugs = []
    for Index, Spot in enumerate((-Reach + 0.0440, 0.0, Reach - 0.0440)):
        Name = 'Hanger%d' % (Index + 1)
        Mouth = CableBoss(Kit, '%s.Lug' % Name, (Spot, 0.0, Axis + Fat - 0.0040), (0.0, 0.0, 1.0),
                          0.0085, 0.017, Sink=0.012)
        Lugs.append('%s.Lug' % Name)
        DropWire(Kit, '%s.Wire' % Name,
                 CeilingRose(Kit, '%s.Rose' % Name, (Spot, 0.0, Ceiling), 0.026), Mouth)

    #-- the flex enters the top of the right-hand cap, beside its own wire ---------------------------------
    Gland = CableBoss(Kit, 'Tube.Gland', (Reach - 0.0180, 0.0, Axis + Fat - 0.0040), (0.0, 0.0, 1.0),
                      0.0085, 0.016, CordBore, Sink=0.012)
    Kit.Weld('Tube.Body', *(Fittings + Lugs + ['Tube.Gland']))
    LoopCord(Kit, 'Feed.Cord',
             CeilingRose(Kit, 'Feed.Rose', (0.300, 0.090, Ceiling), 0.026, Bore=CordBore),
             Gland, Sag=0.30)

    Kit.Note('Fixture.Drop lifts the ceiling roses only — the turned fittings keep their underside on z = 0.')
    Kit.Hoist(Storey - Ceiling)                               # the ceiling plate lands at 3.0 m
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                 TWIN TUBE YOKE PENDANT
#------------------------------------------------------------------------------------------------------------------------

def BuildTwinTubeYokePendant():
    """📝 Two slim tubes slung at different heights in flat triangular yokes. The yoke is a weldment of thin
       flat bar — a bored collar round each tube, a leg rising from each collar to the apex, and a tie across
       the bottom — and the tubes run on through it to polished turned pins at the ends.

       The legs start on the collars' rims rather than at their centres. A leg struck from the centre of the
       collar is a flat bar driven through the tube the collar is holding."""
    Kit = Part(
        'TwinTubeYokePendant',
        'Twin Tube Yoke Pendant',
        'Twin LED tube pendant · staggered tubes in flat triangular yokes · turned pin ends · 1.6 m run',
        'Architectural pendant: two lit tubes staggered in flat triangular yokes on wire suspension.')

    Span = Kit.Parameter('Fixture.TubeLength', 1.600, 0.800, 2.800, 'tube length between the pin ends')
    Spread = Kit.Parameter('Fixture.TubeSpread', 0.104, 0.070, 0.180, 'centre distance across the tubes')
    Drop = Kit.Parameter('Fixture.Drop', 0.740, 0.250, 2.000, 'yoke apex to the ceiling plate')

    Radius, Plate, Bar = 0.0165, 0.0042, 0.0130
    Collar = Radius + 0.0078
    Half, Reach = 0.5 * Spread.Current, 0.5 * Span.Current
    Stagger = 0.0340                                          # the near tube hangs lower than the far one
    Low, High = Collar, Collar + Stagger                      # the low collar's underside is on z = 0
    Stations = (-0.520, 0.0, 0.520)
    Apex = High + 0.0760
    Ceiling = Apex + 0.0280 + Drop.Current
    Tubes = (('Near', -Half, Low), ('Far', Half, High))

    #-- the two tubes, each cut at the three collars -------------------------------------------------------
    Edges = [-Reach + 0.0120] + [Value for Value in Stations] + [Reach - 0.0120]
    Spans = []
    for Index in range(len(Edges) - 1):
        Near = Edges[Index] + (0.0220 if Index else 0.0180)
        Far = Edges[Index + 1] - (0.0180 if Index == len(Edges) - 2 else 0.0220)
        Spans.append((Near, Far))
    for Name, Offset, Height in Tubes:
        Kit.Cylinder('Tube%s.Body' % Name, 'PowderCoatBlack',
                     FrameAt((-Reach, Offset, Height), (1.0, 0.0, 0.0)), Radius, Span.Current,
                     Segments=30)
        LensRun(Kit, 'Tube%s.Body' % Name, (0.0, Offset, Height), (1.0, 0.0, 0.0), Height, Radius, Spans,
                Wide=0.0132, Deep=0.0074)
        Members = ['Tube%s.Body' % Name]
        for Side, Sign in (('Aft', -1.0), ('Fore', 1.0)):
            ChamferedTube(Kit, 'Tube%s.Pin%s' % (Name, Side), 'PolishedChrome',
                          (Sign * (Reach - 0.0040), Offset, Height), (Sign, 0.0, 0.0),
                          Radius + 0.0012, 0.0160, 0.0022, 0.0, 30)
            Members.append('Tube%s.Pin%s' % (Name, Side))
        Kit.Weld(*Members)

    #-- the yokes ------------------------------------------------------------------------------------------
    Gland = None
    for Index, Spot in enumerate(Stations):
        Name = 'Yoke%d' % (Index + 1)
        Plane = SectionFrame((Spot - 0.5 * Plate, 0.0, 0.0), (1.0, 0.0, 0.0))
        Members = []
        Feet = []
        for Tube, Offset, Height in Tubes:
            Sleeve(Kit, '%s.Collar%s' % (Name, Tube), (Spot - 0.0150, Offset, Height), (1.0, 0.0, 0.0),
                   Radius + Slip, Collar, 0.0300, 'SatinAluminium', 0.0022, 30)
            Members.append('%s.Collar%s' % (Name, Tube))
            Bearing_, _ = Bearing((Offset, Height, 0.0), (0.0, Apex, 0.0))
            Feet.append(((Offset, Height), Bearing_))

        #-- a leg from each collar's rim up to the apex, and a tie between the two rims --------------------
        for (Seat, Heading), (Tube, _, _) in zip(Feet, Tubes):
            Foot = (Seat[0] + Heading[0] * (Collar - 0.0050), Seat[1] + Heading[1] * (Collar - 0.0050))
            Kit.Profile('%s.Leg%s' % (Name, Tube), 'SatinAluminium', Plane,
                        BarSection(Foot, (0.0, Apex), Bar, 0.0024), Plate)
            Members.append('%s.Leg%s' % (Name, Tube))
        Across, _ = Bearing((-Half, Low, 0.0), (Half, High, 0.0))
        Kit.Profile('%s.Tie' % Name, 'SatinAluminium', Plane, BarSection(
            (-Half + Across[0] * (Collar - 0.0050), Low + Across[1] * (Collar - 0.0050)),
            (Half - Across[0] * (Collar - 0.0050), High - Across[1] * (Collar - 0.0050)),
            0.0105, 0.0022), Plate)
        Members.append('%s.Tie' % Name)

        #-- the apex: a chamfered pad, long enough at the feed end to carry the gland beside the lug ------
        Last = Index == len(Stations) - 1
        Pad = 0.0520 if Last else 0.0220
        Eye = Spot - 0.0130 if Last else Spot
        ChamferedBar(Kit, '%s.Pad' % Name, 'SatinAluminium',
                     FloorFrame((Spot, 0.0, Apex - 0.0100)), Pad, 0.0260, 0.0180, 0.0040, 0.0018)
        Members.append('%s.Pad' % Name)
        Mouth = CableBoss(Kit, '%s.Boss' % Name, (Eye, 0.0, Apex + 0.0080), (0.0, 0.0, 1.0),
                          0.0085, 0.017, Material='SatinAluminium', Sink=0.012)
        Members.append('%s.Boss' % Name)
        if Last:
            Gland = CableBoss(Kit, '%s.Gland' % Name, (Spot + 0.0130, 0.0, Apex + 0.0060),
                              (0.0, 0.0, 1.0), 0.0082, 0.015, CordBore, Material='SatinAluminium',
                              Sink=0.010)
            Members.append('%s.Gland' % Name)
        Kit.Weld(*Members)
        DropWire(Kit, '%s.Wire' % Name,
                 CeilingRose(Kit, '%s.Rose' % Name, (Eye, 0.0, Ceiling), 0.026), Mouth)

    LoopCord(Kit, 'Feed.Cord',
             CeilingRose(Kit, 'Feed.Rose', (0.700, 0.120, Ceiling), 0.026, Bore=CordBore),
             Gland, Sag=0.26)

    Kit.Note('Fixture.TubeSpread opens the yokes with the tubes; the collars stay bored to the tube.')
    Kit.Hoist(Storey - Ceiling)                               # the ceiling plate lands at 3.0 m
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                  TROUGH BATTEN PENDANT
#------------------------------------------------------------------------------------------------------------------------

def BuildTroughBattenPendant():
    """📝 The workshop reflector, as it is actually pressed: a thin sheet folded to a shallow ridge with a
       sharp vertical return down each long edge, closed at both ends by a mitred plate, and the lamp slung
       UNDER the ridge on two bored band brackets with knurled thumbwheels.

       The lamp is not buried in the pressing. It hangs off it, in collars bored to it, the way a reflector
       and its tube are two things bolted together on every workshop batten ever made."""
    Kit = Part(
        'TroughBattenPendant',
        'Trough Batten Pendant',
        'Industrial reflector batten · folded galvanised trough with turned-down lips · tube on band brackets',
        'Industrial pendant: a folded sheet reflector over a tube slung on knurled band brackets.')

    Span = Kit.Parameter('Fixture.TroughLength', 1.250, 0.700, 2.400, 'trough length')
    Width = Kit.Parameter('Fixture.TroughWidth', 0.360, 0.240, 0.560, 'trough across the lips')
    Drop = Kit.Parameter('Fixture.Drop', 0.700, 0.250, 2.000, 'ceiling plate to the ridge')

    Reach, Half = 0.5 * Width.Current, 0.5 * Span.Current
    Sheet, Lip, Ridge = 0.0030, 0.0320, 0.1050
    Fold = [(-Reach, 0.0), (-Reach, Lip), (-Reach + 0.0320, Lip + 0.0240), (0.0, Ridge),
            (Reach - 0.0320, Lip + 0.0240), (Reach, Lip), (Reach, 0.0)]
    Ceiling = Ridge + Drop.Current

    Kit.Profile('Shade.Body', 'GalvanisedSteel', SectionFrame((0.0, 0.0, 0.0), (1.0, 0.0, 0.0))
                .ShiftedLocal((0.0, 0.0, -Half)), FoldedSheet(Fold, Sheet, 0.0035), Span.Current,
                ArcSegments=6)

    #-- the end closures: the same gauge, mitred to the fold and set in behind the cut edge ----------------
    Inset = Half - 0.0030
    Cheek = Outline([(-Reach + 0.0040, 0.0060), (-Reach + 0.0040, Lip), (-Reach + 0.0340, Lip + 0.0230),
                     (0.0, Ridge - 0.0050), (Reach - 0.0340, Lip + 0.0230), (Reach - 0.0040, Lip),
                     (Reach - 0.0040, 0.0060)], 0.0040)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Profile('Shade.Cheek%s' % Side, 'GalvanisedSteel',
                    SectionFrame((Sign * Inset, 0.0, 0.0), (Sign, 0.0, 0.0)), Cheek, Sheet)

    #-- the lamp: a slim tube with a continuous lens, hanging below the ridge ------------------------------
    Glass, Tube = 0.0140, Span.Current - 0.1400
    Lamp = Glass + 0.0130                                     # tube axis; its lens clears the lips
    Stand = (-(0.5 * Tube - 0.1100), 0.5 * Tube - 0.1100)
    Kit.Cylinder('Lamp.Body', 'PowderCoatGrey', FrameAt((-0.5 * Tube, 0.0, Lamp), (1.0, 0.0, 0.0)),
                 Glass, Tube, Segments=28)
    LensRun(Kit, 'Lamp.Body', (0.0, 0.0, Lamp), (1.0, 0.0, 0.0), Lamp, Glass,
            [(-0.5 * Tube + 0.0180, Stand[0] - 0.0170), (Stand[0] + 0.0250, Stand[1] - 0.0170),
             (Stand[1] + 0.0250, 0.5 * Tube - 0.0180)], Wide=0.0150, Deep=0.0080)
    Members = ['Lamp.Body']
    for Side, Sign in (('Aft', -1.0), ('Fore', 1.0)):
        ChamferedTube(Kit, 'Lamp.Cap%s' % Side, 'PowderCoatGrey',
                      (Sign * (0.5 * Tube - 0.0030), 0.0, Lamp), (Sign, 0.0, 0.0),
                      Glass + 0.0014, 0.0140, 0.0022, 0.0, 28)
        Members.append('Lamp.Cap%s' % Side)
    Kit.Weld(*Members)

    #-- the band brackets: a bored collar on the tube, a blade up to the ridge, a thumbwheel outboard ------
    Roof = Ridge - 0.5 * Sheet * 1.6
    for Index, Spot in enumerate(Stand):
        Name = 'Bracket%d' % (Index + 1)
        Sleeve(Kit, '%s.Band' % Name, (Spot - 0.0110, 0.0, Lamp), (1.0, 0.0, 0.0), Glass + Slip,
               Glass + 0.0075, 0.0220, 'GalvanisedSteel', 0.0020, 26)
        Kit.Profile('%s.Blade' % Name, 'GalvanisedSteel',
                    SectionFrame((Spot - 0.0030, 0.0, 0.0), (1.0, 0.0, 0.0)),
                    BarSection((0.0, Lamp + Glass + 0.0030), (0.0, Roof + 0.0040), 0.0130, 0.0024),
                    0.0060)
        Knurl(Kit, '%s.Wheel' % Name, (Spot + 0.0120, 0.0, Lamp), (1.0, 0.0, 0.0), 0.0196, 0.0070, 24,
              0.0011, 'BrushedSteel', Bore=Glass + Slip)
        Kit.Weld('%s.Band' % Name, '%s.Blade' % Name)

    #-- suspension and feed, all sunk into the pressing ----------------------------------------------------
    Members = ['Shade.Body', 'Shade.CheekLeft', 'Shade.CheekRight',
               'Bracket1.Blade', 'Bracket2.Blade']
    for Index, Spot in enumerate((-0.3600, 0.3600)):
        Mouth = CableBoss(Kit, 'Shade.Lug%d' % (Index + 1), (Spot, 0.0, Roof + 0.0020),
                          (0.0, 0.0, 1.0), 0.0092, 0.017, Material='GalvanisedSteel', Sink=0.010)
        Members.append('Shade.Lug%d' % (Index + 1))
        DropWire(Kit, 'Hanger%d.Wire' % (Index + 1),
                 CeilingRose(Kit, 'Hanger%d.Rose' % (Index + 1), (Spot, 0.0, Ceiling), 0.028), Mouth)
    Gland = CableBoss(Kit, 'Shade.Gland', (0.1500, 0.0, Roof + 0.0020), (0.0, 0.0, 1.0),
                      0.0088, 0.014, CordBore, Material='GalvanisedSteel', Sink=0.010)
    Members.append('Shade.Gland')
    Kit.Weld(*Members)
    LoopCord(Kit, 'Feed.Cord',
             CeilingRose(Kit, 'Feed.Rose', (-0.1200, 0.1100, Ceiling), 0.026, Bore=CordBore),
             Gland, Sag=0.26)

    Kit.Note('The trough is one folded section; the cheeks, lugs and bracket blades weld into it.')
    Kit.Hoist(Storey - Ceiling)                               # the ceiling plate lands at 3.0 m
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                  FOLDED PLATE PENDANT
#------------------------------------------------------------------------------------------------------------------------

def BuildFoldedPlatePendant():
    """📝 One zinc plate folded once, and a slot of light cut along the fold. The fin turns up out of a short
       return, the soffit runs away from it, and between the two there is a gap with an extruded carrier
       bridging it — so the light comes DOWN through the plate rather than glowing somewhere on top of it.

       The slot is the whole fitting. A luminaire whose lens sits on the upper surface of its own reflector
       is a plate with a lamp hidden behind it; the opal has to reach the underside of the sheet it is let
       into, flush with it, or there is nothing to see from the floor."""
    Kit = Part(
        'FoldedPlatePendant',
        'Folded Plate Pendant',
        'Architectural folded-plate pendant · single right-angle fold in zinc sheet · lit inside corner',
        'Architectural pendant: one folded zinc plate with a lit slot in the inside corner.')

    Length = Kit.Parameter('Fixture.PlateLength', 1.100, 0.500, 2.200, 'plate length along the run')
    Reach = Kit.Parameter('Fixture.PlateWidth', 0.300, 0.180, 0.520, 'soffit across the plate')
    Drop = Kit.Parameter('Fixture.Drop', 0.640, 0.250, 2.000, 'fin top to the ceiling plate')

    Sheet, Fin = 0.0030, 0.1500
    Wide, Run = Reach.Current, Length.Current
    Edge = 0.5 * Sheet                                        # the soffit's underside lands on z = 0
    Heel, Slot = 0.0440, 0.0280                               # the fin's return, and the gap beyond it
    Ceiling = Fin + Drop.Current
    Across = SectionFrame((0.0, 0.0, 0.0), (0.0, 1.0, 0.0)).ShiftedLocal((0.0, 0.0, -0.5 * Run))

    #-- the section runs across the plate; SectionFrame along +y puts local x on world -x, so mirror it ----
    Kit.Profile('Shell.Body', 'GalvanisedSteel', Across,
                FoldedSheet([(Point[0], Point[1]) for Point in
                             [(Heel, Edge), (0.0, Edge), (0.0, Fin)]], Sheet, 0.0030),
                Run, ArcSegments=6)
    Kit.Profile('Shell.Soffit', 'GalvanisedSteel',
                Across.ShiftedLocal((Heel + Slot + 0.5 * (Wide - Heel - Slot), Edge, 0.0)),
                RoundedRectangle(Wide - Heel - Slot, Sheet, 0.0008), Run)

    #-- the carrier bridges the slot and the opal reaches the underside of the sheet, flush with it -------
    ChamferedBar(Kit, 'Shell.Rail', 'SatinAluminium',
                 Across.ShiftedLocal((Heel + 0.5 * Slot, Edge + 0.0160, 0.0140)),
                 Slot + 0.0180, 0.0280, Run - 0.0280, 0.0035, 0.0020)
    Kit.Profile('Shell.Rail.Lens', 'OpalDiffuser',
                Across.ShiftedLocal((Heel + 0.5 * Slot, Edge + 0.0038, 0.0180)),
                RoundedRectangle(Slot - 0.0040, 0.0105, 0.0030), Run - 0.0360, ArcSegments=6)

    #-- suspension off the top edge of the fin, and the flex into a gland beside it ------------------------
    Members = ['Shell.Body', 'Shell.Soffit', 'Shell.Rail']
    for Index, Spot in enumerate((-0.3800, 0.3800)):
        Mouth = CableBoss(Kit, 'Shell.Lug%d' % (Index + 1), (0.0, Spot, Fin - 0.0120),
                          (0.0, 0.0, 1.0), 0.0088, 0.017, Material='GalvanisedSteel', Sink=0.014)
        Members.append('Shell.Lug%d' % (Index + 1))
        DropWire(Kit, 'Hanger%d.Wire' % (Index + 1),
                 CeilingRose(Kit, 'Hanger%d.Rose' % (Index + 1), (0.0, Spot, Ceiling), 0.026), Mouth)
    Gland = CableBoss(Kit, 'Shell.Gland', (0.0, 0.2600, Fin - 0.0120), (0.0, 0.0, 1.0),
                      0.0085, 0.014, CordBore, Material='GalvanisedSteel', Sink=0.014)
    Members.append('Shell.Gland')
    Kit.Weld(*Members)
    LoopCord(Kit, 'Feed.Cord',
             CeilingRose(Kit, 'Feed.Rose', (0.1000, 0.1400, Ceiling), 0.026, Bore=CordBore),
             Gland, Sag=0.20)

    Kit.Note('Fixture.PlateWidth runs the soffit out; the fold, the fin and the lit rail follow it.')
    Kit.Hoist(Storey - Ceiling)                               # the ceiling plate lands at 3.0 m
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                   STRAP SPOT PENDANT
#------------------------------------------------------------------------------------------------------------------------

def BuildStrapSpotPendant():
    """📝 A cylinder spot hung in a folded flat strap. The strap is ONE bent bar — a top tab with the cord lug
       on it, a straight blade down past the barrel and a toe folded in to the tilt collar — and the flex
       falls free from the tab into the gland in the barrel's back.

       The blade stands outboard of the barrel's swept cylinder rather than over it, which is the only place
       a straight bar can pass a leaning spot without going through it."""
    Kit = Part(
        'StrapSpotPendant',
        'Strap Spot Pendant',
        'Cord-hung cylinder spot · one folded flat strap · bored tilt collar · free-hanging fabric flex',
        'Designer pendant spot: a cobalt cylinder turning in a folded flat strap on a fabric flex.')

    Drop = Kit.Parameter('Fixture.Drop', 0.560, 0.220, 1.600, 'strap tab to the ceiling plate')
    Tilt = Kit.Parameter('Fixture.Tilt', 24.0, 0.0, 60.0, 'spot tilt off vertical in degrees')
    Gauge = Kit.Parameter('Fixture.BarrelRadius', 0.0205, 0.0150, 0.0320, 'spot barrel radius')

    Radius, Length, Strap = Gauge.Current, 0.1020, 0.0200
    Angle = math.radians(Tilt.Current)
    Aim = Normalize((math.sin(Angle), 0.0, -math.cos(Angle)))
    Square = (math.cos(Angle), 0.0, math.sin(Angle))          # in-plane normal, on the strap's side

    Back = (0.0, 0.0, BarrelDrop(Radius, Length, Angle))
    SpotBarrel(Kit, 'Head', Back, Aim, Radius, Length, 'CobaltBlue')

    #-- the tilt collar, bored over the barrel and chamfered both ends ------------------------------------
    Ring = Radius + 0.0078
    Seat = Along(Back, Aim, 0.0420)
    Sleeve(Kit, 'Head.Collar', Seat, Aim, Radius + Slip, Ring, 0.0200, 'CobaltBlue', 0.0022, 32)

    #-- the strap: one folded bar in the x–z plane, its toe buried in the collar's flank -------------------
    Toe = Along(Seat, Square, Ring - 0.0055)
    Knee = (Toe[0] + 0.0105, Toe[2] + 0.0230)
    Tab = Back[2] + 0.2050
    Fold = [(-0.0205, Tab), (Knee[0], Tab), (Knee[0], Knee[1]), (Toe[0], Toe[2])]
    Kit.Profile('Strap.Blade', 'CobaltBlue',
                SectionFrame((0.0, -0.5 * Strap, 0.0), (0.0, 1.0, 0.0)),
                FoldedSheet([(-Point[0], Point[1]) for Point in Fold], 0.0045, 0.0060), Strap,
                ArcSegments=7)
    #-- the eye hangs off the TIP of the tab, so the flex falls past the strap and not through it -------
    Hole, Sink = -0.0275, 0.0085
    Eye = CableBoss(Kit, 'Strap.Blade.Eye', (Hole, 0.0, Tab + 0.0015), (0.0, 0.0, 1.0),
                    0.0078, 0.013, CordBore, Material='CobaltBlue', Sink=Sink)
    Kit.Weld('Strap.Blade', 'Strap.Blade.Eye', 'Head.Collar')

    #-- the flex: into the eye's bore from above, out of it below, then free into the barrel's gland -----
    Gland = CableBoss(Kit, 'Head.Gland', Along(Back, Square, 0.0120),
                      tuple(-Value for Value in Aim), 0.0080, 0.015, CordBore, Material='CobaltBlue',
                      Sink=0.005)
    Kit.Weld('Head.Barrel', 'Head.Gland')
    Ceiling = Tab + Drop.Current
    DropWire(Kit, 'Feed.Lead', CeilingRose(Kit, 'Feed.Rose', (Hole, 0.0, Ceiling), 0.026,
                                           Bore=CordBore), Eye,
             Radius=CordRadius, Material='CableJacket', Bite=0.009)
    LoopCord(Kit, 'Feed.Cord', (Hole, 0.0, Tab + 0.0015 - Sink), Gland,
             TailAxis=tuple(-Value for Value in Aim), Sag=0.080, Bite=0.008)

    Kit.Note('Fixture.Tilt swings the barrel in its collar and the strap toe follows the collar round.')
    Kit.Hoist(Storey - Ceiling)                               # the ceiling plate lands at 3.0 m
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                      TRACK SPOT RUN
#------------------------------------------------------------------------------------------------------------------------

def BuildTrackSpotRun():
    """📝 A suspended three-circuit track with four heads on it. The rail is a real C-section — one closed
       profile with a slot down the underside — every adaptor is a T that runs UP into that slot, and each
       head hangs from a flat tongue that lands on the TOP of its barrel through a cast boss.

       The tongue and the barrel are one casting, declared as one weld group, which is what lets the tongue
       sink into the barrel's crown the way the real one does instead of balancing on it."""
    Kit = Part(
        'TrackSpotRun',
        'Track Spot Run',
        'Suspended three-circuit track · 2.0 m C-section rail · four heads on graduated tilt gimbals',
        'Retail track lighting: a suspended C-section rail carrying four adjustable cylinder spots.')

    Span = Kit.Parameter('Fixture.TrackLength', 2.000, 1.000, 4.000, 'track length')
    Drop = Kit.Parameter('Fixture.Drop', 0.420, 0.150, 1.500, 'ceiling plate to the rail top')
    Heads = Kit.Parameter('Fixture.HeadCount', 4.0, 2.0, 6.0, 'heads on the run')

    Radius, Length, Pitch = 0.0182, 0.0900, 0.4400
    Count = int(round(Heads.Current))
    Swings = (-24.0, 16.0, -9.0, 32.0, -17.0, 23.0)
    Tilts = (30.0, 44.0, 22.0, 38.0, 26.0, 34.0)
    Tongue, Boss, Along_, Stand = 0.0150, 0.0125, 0.0320, 0.0110
    Gimbal, Girth = 0.0105, 0.0146                            # the graduated tilt band under the adaptor

    #-- The tongue hangs PLUMB under its adaptor and the barrel is hung off the end of it, which is the
    #   way round a track head is actually made: derive the barrel's back face from where the tongue lands
    #   on its crown, never the other way about. Every tongue lands on one plane, so the tilt alone decides
    #   how deep each barrel hangs, and the deepest rim across the run sets the rail height.
    Leans = [math.radians(Value) for Value in Tilts[:Count]]
    Floors = [BarrelDrop(Radius, Length, Lean) for Lean in Leans]
    Crowns = [Along_ * math.cos(Lean) - (Radius + Stand) * math.sin(Lean) for Lean in Leans]
    Landing = max(Floors[Index] - Crowns[Index] for Index in range(Count))
    Seat = Landing + 0.0400
    Base = Seat + Gimbal + 0.0122                             # the band butts the adaptor's underside
    Ceiling = Base + 0.0360 + Drop.Current

    Section = Outline([
        (-0.0170, 0.0), (-0.0082, 0.0), (-0.0082, 0.0062), (-0.0126, 0.0062), (-0.0126, 0.0298),
        (0.0126, 0.0298), (0.0126, 0.0062), (0.0082, 0.0062), (0.0082, 0.0), (0.0170, 0.0),
        (0.0170, 0.0350), (-0.0170, 0.0350)], 0.0013)
    Kit.Profile('Track.Rail', 'PowderCoatBlack',
                SectionFrame((0.0, 0.0, Base), (1.0, 0.0, 0.0)).ShiftedLocal((0.0, 0.0, -0.5 * Span.Current)),
                Section, Span.Current, ArcSegments=5)
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        ChamferedBar(Kit, 'Track.Cap%s' % Side, 'PowderCoatBlack',
                     SectionFrame((Sign * (0.5 * Span.Current - 0.0120), 0.0, Base + 0.0175), (Sign, 0.0, 0.0)),
                     0.0372, 0.0382, 0.0140, 0.0040, 0.0020)

    #-- suspension off the rail's top face -----------------------------------------------------------------
    Lugs = []
    for Index, Fraction in enumerate((-0.42, 0.42)):
        Spot = Fraction * Span.Current
        Mouth = CableBoss(Kit, 'Track.Lug%d' % (Index + 1), (Spot, 0.0, Base + 0.0340),
                          (0.0, 0.0, 1.0), 0.0092, 0.017, Sink=0.0035)
        Lugs.append('Track.Lug%d' % (Index + 1))
        DropWire(Kit, 'Hanger%d.Wire' % (Index + 1),
                 CeilingRose(Kit, 'Hanger%d.Rose' % (Index + 1), (Spot, 0.0, Ceiling), 0.025), Mouth)
    Kit.Weld('Track.Rail', 'Track.CapLeft', 'Track.CapRight', *Lugs)

    #-- the heads ------------------------------------------------------------------------------------------
    Adaptor = Outline([
        (-0.0122, -0.0122), (0.0122, -0.0122), (0.0122, -0.0005), (0.0080, -0.0005), (0.0080, 0.0082),
        (0.0122, 0.0082), (0.0122, 0.0276), (-0.0122, 0.0276), (-0.0122, 0.0082), (-0.0080, 0.0082),
        (-0.0080, -0.0005), (-0.0122, -0.0005)], 0.0010)
    for Index in range(Count):
        Name = 'Head%d' % (Index + 1)
        Spot = (Index - 0.5 * (Count - 1)) * Pitch
        Swing, Lean = math.radians(Swings[Index]), Leans[Index]
        Aim = Normalize((math.sin(Lean) * math.cos(Swing), math.sin(Lean) * math.sin(Swing),
                         -math.cos(Lean)))
        Crown = Rise(Aim)

        Kit.Profile('%s.Adaptor' % Name, 'PowderCoatBlack',
                    SectionFrame((Spot, 0.0, Base), (1.0, 0.0, 0.0)).ShiftedLocal((0.0, 0.0, -0.0150)),
                    Adaptor, 0.0300, ArcSegments=5)

        #-- the graduated tilt ring: bored over the tongue it locks, butted up under the adaptor ----------
        Knurl(Kit, '%s.Gimbal' % Name, (Spot, 0.0, Seat), (0.0, 0.0, 1.0), Girth, Gimbal, 32, 0.0010,
              'PowderCoatBlack', Bore=0.0090)

        #-- the tongue drops plumb from the ring; the barrel hangs off the cast boss on its foot ----------
        Land = (Spot, 0.0, Landing)
        ChamferedBar(Kit, '%s.Tongue' % Name, 'PowderCoatBlack', FloorFrame(Land), Tongue, 0.0120,
                     Base - 0.0062 - Landing, 0.0030, 0.0020)
        ChamferedTube(Kit, '%s.Boss' % Name, 'PowderCoatBlack',
                      Along(Land, Crown, -Stand - 0.0030), Crown, Boss, Stand + 0.0030, 0.0022, 0.0, 26)
        Back = Along(Along(Land, Crown, -Radius - Stand), Aim, -Along_)

        SpotBarrel(Kit, Name, Back, Aim, Radius, Length)
        Kit.Weld('%s.Adaptor' % Name, '%s.Tongue' % Name, '%s.Boss' % Name, '%s.Barrel' % Name)

    Kit.Note('Fixture.HeadCount is read at build time; each head carries its own swing and tilt.')
    Kit.Hoist(Storey - Ceiling)                               # the ceiling plate lands at 3.0 m
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                   DOME SHADE PENDANT
#------------------------------------------------------------------------------------------------------------------------

def BuildDomeShadePendant():
    """📝 The warehouse dome. The spinning, its stepped neck, the rolled bead at the mouth and the bore the
       lampholder plugs into are ONE turned profile, which is how a spun shade is actually made — stacked
       primitives in the same place would be three seams and a hollow nobody can see into."""
    Kit = Part(
        'DomeShadePendant',
        'Dome Shade Pendant',
        'Industrial dome pendant · spun shade, stepped neck and rolled rim as one turning · ceramic holder',
        'Industrial pendant: a spun dome shade with a rolled rim, a ceramic holder and a fabric cord.')

    Mouth = Kit.Parameter('Fixture.ShadeRadius', 0.172, 0.110, 0.280, 'shade mouth radius')
    Drop = Kit.Parameter('Fixture.Drop', 0.860, 0.300, 2.200, 'shade mouth to the ceiling plate')

    Reach = Mouth.Current
    Neck = 0.1960
    Shade = RoundedLathe([
        (Reach - 0.0060, 0.0), (Reach, 0.0075), (Reach, 0.0170),                  # the rolled bead
        (Reach - 0.0230, 0.0560), (Reach - 0.0660, 0.0980), (Reach - 0.1130, 0.1270),
        (0.0540, 0.1390),
        (0.0540, 0.1500), (0.0435, 0.1500), (0.0435, 0.1630), (0.0350, 0.1630), (0.0350, 0.1780),
        (0.0265, 0.1780), (0.0265, Neck),
        (0.0208, Neck), (0.0208, 0.1480), (0.0470, 0.1350), (0.0470, 0.1290),
        (Reach - 0.1110, 0.1215), (Reach - 0.0650, 0.0930), (Reach - 0.0220, 0.0515),
        (Reach - 0.0105, 0.0170), (Reach - 0.0105, 0.0060),
    ], 0.0030, Skip=(0, 22, 23))
    Kit.Revolve('Shade.Body', 'PowderCoatWhite', FloorFrame((0.0, 0.0, 0.0)), Shade, 48)
    Kit.Revolve('Shade.Body.Collar', 'TurnedBrass', FloorFrame((0.0, 0.0, Neck - 0.0060)), RoundedLathe(
        [(CordBore, 0.0), (0.0300, 0.0), (0.0300, 0.0240), (CordBore, 0.0240)], 0.0028,
        Skip=(0, 1, 3)), 28)

    #-- holder and lamp, both plugged into the bore above them ---------------------------------------------
    Kit.Revolve('Lamp.Holder', 'LampCeramic', FloorFrame((0.0, 0.0, 0.1000)), RoundedLathe(
        [(0.0152, 0.0), (0.0235, 0.0), (0.0235, 0.0340), (0.0205, 0.0420), (0.0152, 0.0420)],
        0.0026, Skip=(0, 4)), 28)
    Kit.Cylinder('Lamp.Holder.Spigot', 'TurnedBrass', FloorFrame((0.0, 0.0, 0.1360)),
                 0.0200, 0.0340, Inner=0.0152, Segments=24)
    Kit.Revolve('Lamp.Globe', 'OpalDiffuser', FloorFrame((0.0, 0.0, 0.0120)), RoundedLathe(
        [(0.0, 0.0), (0.0290, 0.0160), (0.0365, 0.0440), (0.0300, 0.0710), (0.0148, 0.0840),
         (0.0148, 0.1030), (0.0, 0.1030)], 0.0090, Skip=(0, 5, 6)), 30)

    Ceiling = Neck + Drop.Current
    DropWire(Kit, 'Feed.Cord',
             CeilingRose(Kit, 'Feed.Rose', (0.0, 0.0, Ceiling), 0.030, Bore=CordBore),
             (0.0, 0.0, Neck + 0.0180), Radius=CordRadius, Material='CableJacket')

    Kit.Note('Fixture.ShadeRadius drives the spinning; the neck steps and the holder bore stay fixed.')
    Kit.Hoist(Storey - Ceiling)                               # the ceiling plate lands at 3.0 m
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                   CHEVRON LINE ARRAY
#------------------------------------------------------------------------------------------------------------------------

def BuildChevronLineArray():
    """📝 The ceiling run: slim battens turning a corner through a cast coupler, so the lit line changes
       direction without a break. The whole run is one luminaire and one weld group, because that is what a
       continuous run is."""
    Kit = Part(
        'ChevronLineArray',
        'Chevron Line Array',
        'Continuous-run ceiling array · four mitred LED battens · cast corner couplers · bored drop stems',
        'Architectural ceiling array: a zig-zag run of slim LED battens joined by cast corner couplers.')

    Bay = Kit.Parameter('Array.BayLength', 1.040, 0.600, 1.800, 'batten length between corners')
    Sweep = Kit.Parameter('Array.BayRise', 0.560, 0.200, 1.100, 'how far each bay steps across')
    Plenum = Kit.Parameter('Array.Plenum', 0.165, 0.060, 0.600, 'batten top to the ceiling plate')

    Deep, Wide, Proud = 0.0560, 0.0420, 0.0010             # batten section; the lens stands Proud of it
    Run = math.sqrt(max(Bay.Current ** 2 - Sweep.Current ** 2, 0.040))
    Corners = [(Index * Run - 2.0 * Run, (Index % 2) * Sweep.Current - 0.5 * Sweep.Current)
               for Index in range(5)]
    Coupler = 0.0290
    Ceiling = Proud + Deep + 0.0110 + Plenum.Current

    Members = []
    for Index in range(len(Corners) - 1):
        First, Second = Corners[Index], Corners[Index + 1]
        Heading = Normalize((Second[0] - First[0], Second[1] - First[1], 0.0))
        Length = math.dist(First, Second)
        Name = 'Batten%d' % (Index + 1)
        Carrier = SectionFrame((First[0], First[1], Proud + 0.5 * Deep), Heading)
        ChamferedBar(Kit, Name, 'PowderCoatBlack', Carrier, Wide, Deep, Length, 0.0050, 0.0022)
        Kit.Profile('%s.Lens' % Name, 'OpalDiffuser',
                    Carrier.ShiftedLocal((0.0, 0.0070 - 0.5 * Deep - Proud, 0.0)),
                    RoundedRectangle(Wide - 0.0150, 0.0140, 0.0040), Length - 2.0 * Coupler - 0.0120,
                    Start=Coupler + 0.0060, ArcSegments=6)
        Members.append(Name)

    for Index, Spot in enumerate(Corners):
        Name = 'Coupler%d' % (Index + 1)
        Kit.Revolve(Name, 'PowderCoatBlack', FloorFrame((Spot[0], Spot[1], Proud)), RoundedLathe(
            [(0.0, 0.0), (Coupler - 0.0025, 0.0), (Coupler, 0.0025), (Coupler, Deep - 0.0025),
             (Coupler - 0.0045, Deep), (0.0165, Deep), (0.0165, Deep + 0.0110),
             (0.0082, Deep + 0.0110), (0.0082, Deep + 0.0010), (0.0, Deep + 0.0010)],
            0.0028, Skip=(0, 1, 2, 7, 8, 9)), 30)
        Members.append(Name)
    Kit.Weld(*Members)

    #-- drop stems off the three couplers that carry the run -----------------------------------------------
    for Index in (0, 2, 4):
        Spot = Corners[Index]
        Name = 'Mount%d' % (Index // 2 + 1)
        ChamferedTube(Kit, '%s.Stem' % Name, 'BrushedSteel',
                      (Spot[0], Spot[1], Proud + Deep + 0.0020), (0.0, 0.0, 1.0), 0.0079,
                      Plenum.Current - 0.0020 - 0.0075 + 0.0110, 0.0018, 0.0, 20)
        CeilingRose(Kit, '%s.Rose' % Name, (Spot[0], Spot[1], Ceiling), 0.030, Bore=0.0079 + Slip)

    Kit.Note('Array.BayLength and Array.BayRise set the chevron; the couplers follow the corners.')
    Kit.Hoist(Storey - Ceiling)                               # the ceiling plate lands at 3.0 m
    return Kit

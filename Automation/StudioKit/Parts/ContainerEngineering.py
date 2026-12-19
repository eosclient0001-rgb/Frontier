#==========================================================================================================================================
#                                                          CONTAINERENGINEERING.PY
#==========================================================================================================================================
# 🧩 Intermodal cargo containers: the 20 ft dry van, the 40 ft high cube, a 20 ft reefer with its machinery
#    end, and the 10 ft site store that materials actually live in on a job.
#
#    A container is not a box with stripes on it. It is a welded steel frame — eight corner castings, four
#    corner posts, four rails — with corrugated sheet skinned onto it, and everything about how it reads
#    comes from that frame: the castings stand proud at every corner, the sheet is recessed between the
#    rails, and the doors are a separate weldment hung on pins with locking bars running top to bottom.

import math

from Assembly import Part, RoundedRectangle
from Geometry import CircleLoop, FrameAt, PolygonLoop
from Parts.Common import Beam, Outline, Section, Sleeve

Slip = 0.0004        # the clearance a pinned or bored fit actually has
Recess = 0.1000      # how far the sealing plane of the doors sits inside the corner castings
Cam = 1.1500         # height of the cam handles: where a hand falls, not where the model is easiest
Crest = 0.0390       # inner face of a wall skin, so the finished face of the corrugation sits flush

#------------------------------------------------------------------------------------------------------------------------
#                                                     FRAMES AND SECTIONS
#------------------------------------------------------------------------------------------------------------------------


def Upright(Spot, Heading):
    """A frame standing at `Spot` with +z up and +x along `Heading`; local +y is 90° to its left, which is the
       outward face of a wall run anticlockwise round the box."""
    return FrameAt(Spot, (0.0, 0.0, 1.0), Heading)


def BoredLug(Target, Caption, Material, Spot, Bore, Back, Front, Across, Thick, Round=0.0100):
    """📝 A flat lug with a vertical bore, reaching `Back` behind the bore and `Front` in front of it.

       This is what actually holds a locking bar: a bracket that the bar runs THROUGH. A bracket that merely
       touches the bar is a bracket the bar falls out of, and one modelled as a solid block with the bar
       buried in it is two parts sharing one volume. Asymmetric on purpose — the lug has to reach back far
       enough to land on the door frame no matter where the corrugations fall."""
    Loop = Outline([(-Back, -0.5 * Across), (Front, -0.5 * Across),
                    (Front, 0.5 * Across), (-Back, 0.5 * Across)], Round)
    return Target.Profile(Caption, Material, FrameAt(Spot, (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                          Loop, Thick, Inner=CircleLoop(Bore, 16), ArcSegments=5)


def CornerCasting(Target, Caption, Material, Spot):
    """📝 The 178 × 162 × 118 cast steel block every corner of every container in the world is built around.

       It is bored: the oval aperture is how a spreader twistlock, a lashing rod or the next container in the
       stack gets hold of it, and a corner casting modelled as a plain block is the single clearest tell that
       a container was eyeballed rather than measured."""
    return Target.Profile(Caption, Material,
                          FrameAt((Spot[0], Spot[1], Spot[2] - 0.0590), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                          RoundedRectangle(0.1780, 0.1620, 0.0160), 0.1180,
                          Inner=RoundedRectangle(0.1200, 0.0620, 0.0300), ArcSegments=5)


def ContainerCornerCasting(Target, Caption, Material, Spot):
    """Hollow corner casting with top/bottom twist-lock holes and real lateral access slots.

    Six separately closed plates meet as a welded casting; unlike a solid block or a single
    vertical bore, the side openings are actually cut through the casting walls.
    """
    x,y,z=Spot
    for suffix,base in (('Bottom',z-.059),('Top',z+.047)):
        Target.Profile(Caption+'.'+suffix, Material, FrameAt((x,y,base),(0,0,1),(1,0,0)),
                       RoundedRectangle(.178,.162,.009), .012,
                       Inner=RoundedRectangle(.120,.062,.028), ArcSegments=5)
    for side in (-1,1):
        Target.Profile(Caption+'.Long%d'%side,Material,FrameAt((x,y+side*.069,z),(0,side,0),(1,0,0)),
                       RoundedRectangle(.178,.094,.004),.012,
                       Inner=RoundedRectangle(.090,.046,.020),ArcSegments=5)
        Target.Profile(Caption+'.End%d'%side,Material,FrameAt((x+side*.077,y,z),(side,0,0),(0,1,0)),
                       RoundedRectangle(.138,.094,.004),.012,
                       Inner=RoundedRectangle(.070,.046,.020),ArcSegments=5)


def CorrugatedWall(Target, Caption, Material, Spot, Heading, Length, Height, Thick=0.0025, Pitch=0.2740,
                   Depth=0.0360, Crest=0.1020, Flank=0.0440, Margin=0.1500, Ribs=True):
    """📝 A single pressed sheet with trapezoidal corrugations.

       Container sheet is pressed, not flat, and the corrugation is structural — it is the only thing stopping
       a thin wall oil-canning under a stacked load. Modelling the folds as one continuous section rather
       than a texture keeps the pitch and the wall thickness explicit in the geometry.

       `Spot` sits on the INNER face of the skin at mid-length, on the base line. The corrugations stand out
       along the frame's local +y, so run the wall anticlockwise round the box and the ribs face outwards."""
    Carrier = Upright(Spot, Heading)
    if not Ribs:
        #   An insulated wall is foamed between two flat skins: there is no press tool anywhere near it, so
        #   there is nothing to corrugate. Give it the thickness of the panel instead of the ribs.
        Target.Profile(Caption, Material, Carrier,
                       PolygonLoop([(-0.5 * Length, 0.0), (0.5 * Length, 0.0),
                                    (0.5 * Length, Thick + 0.0075), (-0.5 * Length, Thick + 0.0075)]),
                       Height)
        return 0
    # Pressed sheet, not separate solid ribs buried in a flat plate. The two sides of
    # this closed section follow the same corrugated path with a constant gauge.
    Count = max(2, int((Length - 2.0 * Margin) // Pitch) + 1)
    Half = 0.5 * Crest
    Outside = [(-0.5 * Length, Thick)]
    for index in range(Count):
        centre = (index - 0.5 * (Count - 1)) * Pitch
        Outside.extend([(centre-Half-Flank, Thick), (centre-Half, Thick+Depth),
                        (centre+Half, Thick+Depth), (centre+Half+Flank, Thick)])
    Outside.append((0.5 * Length, Thick))
    Inside = [(x, y-Thick) for x,y in reversed(Outside)]
    Target.Profile(Caption, Material, Carrier, PolygonLoop(Outside+Inside), Height)
    return Count


def RibbedRoof(Target, Caption, Material, Centre, Length, Width, Base, Thick=0.0025, Pitch=0.2740,
               Depth=0.0260, Crest=0.1020, Flank=0.0420, Margin=0.1600, Ribs=True):
    """The roof sheet: the same corrugation lying down, running across the box the way rain has to."""
    Carrier = FrameAt((Centre[0], Centre[1], Base), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
    Target.Profile(Caption, Material, Carrier, RoundedRectangle(Length, Width, 0.0060),
                   Thick + (0.0 if Ribs else 0.0075), ArcSegments=4)
    if not Ribs:
        return 0
    Count = max(2, int((Length - 2.0 * Margin) // Pitch) + 1)
    Half = 0.5 * Crest
    Rib = Target.Profile('%s.Rib' % Caption, Material,
                         Carrier.ShiftedLocal((-0.5 * (Count - 1) * Pitch, 0.0, 0.0)),
                         PolygonLoop([(-Half - Flank, -0.5 * Width), (-Half, -0.5 * Width),
                                      (Half, -0.5 * Width), (Half + Flank, -0.5 * Width),
                                      (Half + Flank, 0.5 * Width), (Half, 0.5 * Width),
                                      (-Half, 0.5 * Width), (-Half - Flank, 0.5 * Width)]),
                         Depth, Start=Thick)
    Target.Linear(Rib, Count, (1.0, 0.0, 0.0), Pitch)
    return Count


def Louvre(Target, Caption, Material, Spot, Normal, Width, Height, Slats=4, Deep=0.0160, Blade=0.0180):
    """📝 A bolt-on louvre vent: a shallow pan on the face of a panel with a live array of slats across it.
       `Spot` is the centre of the vent, `Normal` points out of the wall.

       It stands PROUD, and it has to. A vent set flush into a corrugated wall is a vent with two
       corrugations running straight through the middle of it, because the ribs are 36 mm deep and the
       louvre is 16 — which is exactly why the real ones are pressed pans bolted over the crests."""
    Carrier = FrameAt(Spot, Normal, (0.0, 0.0, 1.0))      # local z out of the wall, local x up it
    Target.Profile(Caption, Material, Carrier, RoundedRectangle(Height, Width, 0.0140), Deep,
                   ArcSegments=4)
    Gap = (Height - 0.0320) / Slats
    Slat = Target.Profile('%s.Slat' % Caption, Material,
                          Carrier.ShiftedLocal((-0.5 * (Height - 0.0320 - Gap), 0.0, Deep)),
                          RoundedRectangle(Blade, Width - 0.0360, 0.0040), 0.0080, ArcSegments=3)
    Target.Linear(Slat, Slats, (0.0, 0.0, 1.0), Gap)


#------------------------------------------------------------------------------------------------------------------------
#                                                        THE SHELL
#------------------------------------------------------------------------------------------------------------------------


def ContainerShell(Kit, Length, Width, Height, Skin, Steel='WeatheredSteel', Nose=True, Pockets=(),
                   Bows=0, Ribs=True, Bay=0.0):
    """📝 Everything but the doors: castings, posts, rails, understructure, deck, skin and roof, authored as
       ONE weldment because that is exactly what it is — a container is welded up as a frame and skinned, and
       pretending the side sheet is a separate part that merely touches the rails would be a lie the auditor
       would be right to flag.

       `Pockets` are forklift pocket centres; the bottom side rail is built in segments around them and a
       rectangular tube is run across at each, because a pocket is a hole right through the understructure
       and a rail drawn straight past one is the other classic container mistake.

       `Bay` recesses the nose end by that much and frames the mouth with its own header and sill — the
       machinery well of a reefer. The floor stops at the back of it, because a deck sheet carried on into
       the well is a plywood slab sitting where the compressor goes.

       Returns the door opening the leaves have to fill."""
    HalfLength, HalfWidth = 0.5 * Length, 0.5 * Width
    Post, Rail, Deck = 0.0900, 0.1180, 0.1600                 # corner post across, casting, top of the floor
    Sill, Head = 0.1520, Height - 0.1180                      # the skin runs between these

    #-- the eight castings, and the posts and rails welded between them -----------------------------------
    for Index, (SignX, SignY, Level) in enumerate(
            [(X, Y, Z) for Z in (0.0590, Height - 0.0590) for Y in (-1.0, 1.0) for X in (-1.0, 1.0)]):
        ContainerCornerCasting(Kit, 'Shell.Casting%d' % (Index + 1), Skin,
                      (SignX * (HalfLength - 0.0890), SignY * (HalfWidth - 0.0810), Level))

    for Index, (SignX, SignY) in enumerate([(X, Y) for Y in (-1.0, 1.0) for X in (-1.0, 1.0)]):
        Beam(Kit, 'Shell.Post%d' % (Index + 1), Skin,
             (SignX * (HalfLength - 0.0600), SignY * (HalfWidth - 0.0175), Rail),
             (0.0, 0.0, 1.0), Height - 2.0 * Rail, 0.0350, 0.0800, 0.0020)

    for Index, SignY in enumerate((-1.0, 1.0)):
        Beam(Kit, 'Shell.RailTop%d' % (Index + 1), Skin,
             (-HalfLength + 0.1780, SignY * (HalfWidth - 0.0380), Height - 0.0590), (1.0, 0.0, 0.0),
             Length - 0.3560, 0.0760, 0.1180, 0.0060)
        #-- the bottom rail, in segments where a forklift pocket runs through it --------------------------
        Edges = [-HalfLength + 0.1780] + [Value for Spot in Pockets for Value in
                                        (Spot - 0.1800, Spot + 0.1800)] + [HalfLength - 0.1780]
        for Piece in range(len(Edges) // 2):
            Start, Finish = Edges[2 * Piece], Edges[2 * Piece + 1]
            Beam(Kit, 'Shell.RailLow%d%d' % (Index + 1, Piece + 1), Skin,
                 (Start, SignY * (HalfWidth - 0.0340), 0.0760), (1.0, 0.0, 0.0),
                 Finish - Start, 0.0680, 0.1520, 0.0030)

    for Spot in Pockets:
        for Side in (-1, 1):
            Kit.Block('Shell.PocketLip%d%d' % (Pockets.index(Spot)+1,Side), Skin,
                      FrameAt((Spot, Side*(HalfWidth-.034), 0), (0,0,1), (1,0,0)),
                      .360, .068, .028, Round=.002)
        Beam(Kit, 'Shell.Pocket%d' % (Pockets.index(Spot) + 1), Steel,
             (Spot, -HalfWidth + 0.0340, 0.0900), (0.0, 1.0, 0.0), Width - 0.0680,
             0.3600, 0.0840, 0.0090, Bore=0.0080)

    #-- understructure: cross members on edge under the deck, and the plywood floor on top of them --------
    Gauge = 0.4800
    Spans = max(2, int((Length - 0.5) // Gauge) + 1)
    for index in range(Spans):
        x = (index - .5*(Spans-1))*Gauge
        # A cross-member butts the inside faces of the side rails. Fork tubes
        # already span the floor at their own positions, so do not run through them.
        if any(abs(x-pocket) < .210 for pocket in Pockets):
            continue
        Beam(Kit, 'Shell.Cross%d' % index, Steel, (x, -HalfWidth + .068, .096),
             (0,1,0), Width-.136, .060, .072, .002)
    #   The floor stops behind the door sill, and behind the back wall of the machinery well rather than
    #   flush with it. A deck sheet run to the full length pokes its edge out under the doors, and an edge
    #   left in the same plane as a panel's face is a stripe of plywood flickering through it — both read
    #   as bare chipboard along the bottom of a closed container.
    Head_, Foot_ = HalfLength - Recess - Post, -HalfLength + (Bay + 0.0400 if Bay else 0.1780)
    Kit.Profile('Shell.Deck', 'Plywood',
                FrameAt((0.5 * (Head_ + Foot_), 0.0, Deck - 0.0280), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                RoundedRectangle(Head_ - Foot_, Width - 0.1360, 0.0), 0.0280, ArcSegments=4)

    #-- the skin. Run the walls anticlockwise so every corrugation stands outward ---------------------------
    CorrugatedWall(Kit, 'Shell.Side1', Skin, (0.0, -HalfWidth + Crest, Sill), (-1.0, 0.0, 0.0),
                   Length - 0.2000, Head - Sill, Ribs=Ribs)
    CorrugatedWall(Kit, 'Shell.Side2', Skin, (0.0, HalfWidth - Crest, Sill), (1.0, 0.0, 0.0),
                   Length - 0.2000, Head - Sill, Ribs=Ribs)
    if Nose:
        CorrugatedWall(Kit, 'Shell.Nose', Skin, (-HalfLength + Crest, 0.0, Sill), (0.0, 1.0, 0.0),
                       Width - 0.0700, Head - Sill, Margin=0.1200, Ribs=Ribs)
    # Roof sheet butts the inner edges of the longitudinal rails and end headers.
    # Do not run a sheet through the rails or across the hollow corner castings.
    RoofStart, RoofEnd = -HalfLength + 0.1780, HalfLength - 0.1900
    RibbedRoof(Kit, 'Shell.Roof', Skin, ((RoofStart+RoofEnd)/2, 0.0, 0.0),
               RoofEnd-RoofStart, Width - 0.1520, Height - 0.0260, Depth=0.0235, Ribs=Ribs)
    if Nose:
        Beam(Kit, 'Shell.NoseHeader', Skin, (-HalfLength + 0.1200, -HalfWidth + 0.1620, Height - 0.0590),
             (0.0, 1.0, 0.0), Width - 0.3240, 0.1160, 0.1180, 0.0)
        Beam(Kit, 'Shell.NoseSill', Skin, (-HalfLength + 0.12775, -HalfWidth + 0.1620, 0.0760),
             (0.0, 1.0, 0.0), Width - 0.3240, 0.1005, 0.1520, 0.0)

    #-- the door end: header and sill between the two door posts ------------------------------------------
    Opening = (Width - 0.1800, Height - 0.3100)
    Mouths = [('Shell', HalfLength - Recess)] + ([('Nose', -HalfLength + 0.0300)] if Bay else [])
    for Caption, Mouth in Mouths:
        Sense = 1.0 if Caption == 'Shell' else -1.0
        HeaderX = Mouth - Sense * 0.0450 if Caption == 'Shell' else -HalfLength + 0.1040
        HeaderDepth = 0.0900 if Caption == 'Shell' else 0.1480
        Beam(Kit, '%s.Header' % Caption, Skin,
             (HeaderX, -HalfWidth + 0.1620, Height - 0.0700),
             (0.0, 1.0, 0.0), Width - 0.3240, HeaderDepth, 0.1400, 0.0)
        Beam(Kit, '%s.Sill' % Caption, Skin, (Mouth - Sense * 0.0450, -HalfWidth + 0.1620, 0.1015),
             (0.0, 1.0, 0.0), Width - 0.3240, 0.0900, 0.1470, 0.0100)

    # Narrow jambs close the gap between each door leaf and its post. At the top,
    # short infill pieces finish the header below the castings without entering them.
    leaf_edge = (Width - .1800) / 2 - .0060 + .0030
    post_edge = HalfWidth - .0350
    for side in (-1,1):
        Kit.Block('Shell.Jamb%d' % side, Skin,
                  FrameAt((HalfLength-Recess+.0125, side*(leaf_edge+post_edge)/2, .175),
                          (0,0,1),(1,0,0)), .025, post_edge-leaf_edge, Height-.140-.175)
        Kit.Block('Shell.HeaderEnd%d' % side, Skin,
                  FrameAt((HalfLength-Recess-.045, side*((HalfWidth-.162)+post_edge)/2, Height-.140),
                          (0,0,1),(1,0,0)), .09, post_edge-(HalfWidth-.162), .022)

    #-- roof bows, on the long boxes that need them -------------------------------------------------------
    if Bows:
        Bow = Beam(Kit, 'Shell.Bow', Skin, (-0.5 * (Bows - 1) * (Length / (Bows + 1.0)),
                                             -HalfWidth + 0.0420, Height - 0.0900),
                   (0.0, 1.0, 0.0), Width - 0.0840, 0.0620, 0.0620, 0.0070)
        Kit.Linear(Bow, Bows, (1.0, 0.0, 0.0), Length / (Bows + 1.0))

    Kit.Weld('Shell.*', 'Nose.*', 'Detail.IDBoard')
    return Opening


def ContainerDoors(Kit, Length, Width, Height, Skin, Steel='WeatheredSteel', Ribs=True):
    """📝 Two leaves on pinned hinges, each with two locking bars reaching open-slotted keepers on
       the header and the sill.

       The hinge is the joint worth getting right, and it is a joint in two planes. The PIN stands on a blade
       welded to the door post; the BARREL is bored on the leaf and drops over it — so the two weldments are
       held together by a fit rather than by touching. The blade and the barrel then have to be stacked in z
       rather than side by side, because in plan they occupy the same ring of space: that is why a real hinge
       has a gap between its knuckles, and a hinge modelled without one is two castings sharing a volume.

       Each bar runs through two bored guide lugs on its own leaf and seats in an open-slotted keeper above
       and below. The slots let the bars leave without crossing the frame while the doors swing; the cam
       latching action is a visual approximation, not a working lock."""
    HalfLength, HalfWidth = 0.5 * Length, 0.5 * Width
    Face = HalfLength - Recess                                # the plane the leaves hang in
    Low, High = 0.1700, Height - 0.1400                       # the opening the leaves fill
    Clear, Thick = 0.0060, 0.0480
    Leaf = 0.5 * (Width - 0.1800) - Clear      # the leaves meet the posts, with a seal's worth of gap
    BarX = Face + 0.0620                                      # the locking bars stand clear of the crests
    Step = (High - Low - 0.1900) / 3.0

    for Index, SignY in enumerate((-1.0, 1.0)):
        Name = 'Leaf%d' % (Index + 1)
        Middle = SignY * (0.5 * Leaf + 0.5 * Clear)
        Hinge = SignY * (HalfWidth - 0.0790)           # between the leaf's edge and the corner post

        #-- the leaf: a perimeter frame with a corrugated panel let into it ------------------------------
        Kit.Profile('%s.Frame' % Name, Skin, Section((Face, Middle, 0.5 * (Low + High)), (1.0, 0.0, 0.0)),
                    RoundedRectangle(High - Low, Leaf, 0.0120), Thick,
                    Inner=RoundedRectangle(High - Low - 0.1600, Leaf - 0.1600, 0.0), ArcSegments=4)
        CorrugatedWall(Kit, '%s.Skin' % Name, Skin, (Face + 0.0060, Middle, Low + 0.0800), (0.0, -1.0, 0.0),
                       Leaf - 0.1600, High - Low - 0.1600, Pitch=0.2480, Depth=0.0300, Crest=0.0900,
                       Flank=0.0380, Margin=0.0800, Ribs=Ribs)

        #-- hinges: a blade and pin on the post, a bored barrel on the leaf, stacked clear of each other -
        Pivot = Face + 0.0740                      # the pin line, clear in front of the leaf's own face
        for Knuckle in range(4):
            Root = Low + 0.0200 + Knuckle * Step
            Kit.Cylinder('Shell.Pin%d%d' % (Index + 1, Knuckle + 1), Steel,
                         FrameAt((Pivot, Hinge, Root), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                         0.0140, 0.1500, Segments=18)
            # The pin passes through a clearance bore in the fixed bracket, not a solid block.
            Carrier = FrameAt((Pivot,Hinge,Root+0.0060), (0,0,1), (1,0,0))
            extent = HalfWidth - 0.0350 - abs(Hinge)
            Kit.Profile('Shell.Blade%d%d' % (Index + 1, Knuckle + 1), Steel, Carrier,
                        PolygonLoop([(-.022, -0.020 if SignY > 0 else -extent),
                                     (.022, -0.020 if SignY > 0 else -extent),
                                     (.022, extent if SignY > 0 else 0.020),
                                     (-.022, extent if SignY > 0 else 0.020)]),
                        .036, Inner=CircleLoop(.0144, 20))
            Sleeve(Kit, '%s.Hinge%d' % (Name, Knuckle + 1),
                   (Pivot, Hinge, Root + 0.0580), (0.0, 0.0, 1.0),
                   0.0140 + Slip, 0.0245, 0.0700, Steel, 0.0030, 20)
            # This plate joins the leaf's front edge to the outside of its barrel;
            # its circular clearance prevents either solid from occupying the other.
            Kit.Profile('%s.HingeTab%d' % (Name, Knuckle + 1), Steel,
                        FrameAt((Pivot,Hinge,Root+0.0720), (0,0,1), (1,0,0)),
                        PolygonLoop([(-.026,-.0255),(.0255,-.0255),
                                     (.0255,.0255),(-.026,.0255)]), .038,
                        Inner=CircleLoop(.0248, 20))

        #-- two locking bars per leaf, through bored lugs, into keepers on the header and the sill -------
        for Side, Offset in enumerate((-0.2300, 0.2300)):
            Spot = Middle + Offset
            Kit.Cylinder('%s.Bar%d' % (Name, Side + 1), Steel,
                         FrameAt((BarX, Spot, Low - 0.0520), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                         0.0145, High - Low + 0.1440, Segments=18)
            for Level, Height_ in (('Low', Cam - 0.4500), ('Top', Cam + 0.7700)):
                BoredLug(Kit, '%s.Guide%d%s' % (Name, Side + 1, Level), Steel,
                         (BarX, Spot, Height_), 0.0145 + Slip, 0.0640, 0.0320, 0.0600, 0.0260)
            for Level, Height_ in (('Low', Low - 0.0440), ('Top', High + 0.0180)):
                # Open slot toward the outside of the door: the bar can leave the
                # keeper as the leaf swings. A closed bore would trap it in place.
                radius = 0.0149
                arc = [(radius*math.cos(math.pi/2 + i*math.pi/12),
                        radius*math.sin(math.pi/2 + i*math.pi/12)) for i in range(13)]
                outline = [(.030,-.029),(-.062,-.029),(-.062,.029),(.030,.029),
                           (.030,radius)] + arc + [(.030,-radius)]
                Kit.Profile('Shell.Keeper%d%d%s' % (Index+1,Side+1,Level), Steel,
                            FrameAt((BarX,Spot,Height_), (0,0,1), (1,0,0)),
                            PolygonLoop(outline), .0260)

            #-- the cam handle, at hand height between the two guides ----------------------------------
            # A bored handle collar seats around the bar instead of passing through it.
            arm = -SignY
            ymin, ymax = (-.220, .020) if arm < 0 else (-.020, .220)
            Kit.Profile('%s.Handle%d' % (Name, Side + 1), Steel,
                        FrameAt((BarX, Spot, Cam-.0145), (0,0,1), (1,0,0)),
                        PolygonLoop([(-.020,ymin),(.020,ymin),(.020,ymax),(-.020,ymax)]),
                        .029, Inner=CircleLoop(.0149, 18))

        #-- the CSC plate, riveted to the crests where it always is --------------------------------------
        if Index == 0:
            Kit.Profile('%s.Plate' % Name, 'SatinAluminium',
                        Section((Face + 0.0060 + (0.0325 if Ribs else 0.0100), Middle + 0.2600, 1.3400),
                                (1.0, 0.0, 0.0)),
                        RoundedRectangle(0.2000, 0.2800, 0.0060), 0.0032, ArcSegments=4)

        Kit.Weld('%s.Frame' % Name, '%s.Skin*' % Name, '%s.Guide*' % Name, '%s.Hinge*' % Name,
                 '%s.Plate' % Name, '%s.Lock*' % Name, '%s.Vent*' % Name)
        Kit.Weld('%s.Bar1' % Name, '%s.Handle1' % Name)
        Kit.Weld('%s.Bar2' % Name, '%s.Handle2' % Name)

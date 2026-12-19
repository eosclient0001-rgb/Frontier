#==========================================================================================================================================
#                                                             CONES.PY
#==========================================================================================================================================
# 🧩 Traffic cones: the moulded PVC ones you actually trip over on a unit base — racing pylons, driver-training
#    markers, a signed warning cone and the big ballasted construction cone.
#
#    Everything here is one hollow moulding plus whatever is bonded or socketed to it. A traffic cone is a
#    vacuum-formed shell about 4 mm thick, open underneath so they stack, and the kit models it that way:
#    look up into one from below and there is an inside.

import math

from Assembly import Part, RoundedRectangle
from Geometry import FloorFrame, FrameAt
from Parts.Common import Lathe, Outline, Sleeve

Slip = 0.00030                      # the clearance a slip fit actually has

#------------------------------------------------------------------------------------------------------------------------
#                                                     THE MOULDING ITSELF
#------------------------------------------------------------------------------------------------------------------------


class ConeWall:
    """📝 The section of a cone moulding: a constant-thickness shell, a thick skirt at the bottom and either an
       open or a closed tip. One object because three different things need the SAME taper — the shell's own
       lathe profile, the radius a reflective band has to wrap at, and the slant a facet has to lie along. Work
       any of those out separately and the band floats off the cone at one end.

       `Foot` is the outside radius on the ground, `Flare` how far the skirt stands proud of the wall, and
       `Crest` the height at which the wall has finished tapering and the tip break begins."""

    def __init__(self, Foot, Height, Tip, Wall=0.0042, Skirt=0.0110, Flare=0.0260, Break=0.0070):
        self.Foot = Foot
        self.Height = Height
        self.Tip = Tip
        self.Wall = Wall
        self.Skirt = Skirt
        self.Flare = Flare
        self.Spring = Foot - Flare                            # outside radius where the wall leaves the skirt
        self.Crest = Height - Break

    def Radius(self, Height):
        """Outside radius of the wall at a height above the base."""
        Fraction = (Height - self.Skirt) / max(self.Crest - self.Skirt, 1.0e-6)
        return self.Spring + (self.Tip - self.Spring) * min(max(Fraction, 0.0), 1.0)

    def Profile(self, Open=True):
        """📝 The whole moulding as ONE closed lathe profile: up the outside, over the tip, back down the
           inside and out along the underside. Every arris is an explicit fold in the list — the break on the
           bottom edge, the chamfer off the skirt, the rim at the tip — so the breaks come out of the lathe
           the way they come off a mould tool, not as rings parked over the ends."""
        Points = [
            (self.Spring - self.Wall, 0.0),                   # inner edge of the ring that sits on the ground
            (self.Foot - 0.0030, 0.0),
            (self.Foot, 0.0030),                              # break on the outer bottom arris
            (self.Foot, self.Skirt - 0.0040),
            (self.Foot - 0.0040, self.Skirt),                 # chamfer off the top of the skirt
            (self.Spring, self.Skirt),
            (self.Tip, self.Crest)]                           # the long taper, outside
        if Open:
            Points += [
                (self.Tip - 0.0022, self.Height),             # chamfered rim round an open tip
                (self.Tip - self.Wall, self.Height),
                (self.Tip - self.Wall, self.Crest)]
        else:
            Points += [
                (self.Tip - 0.0032, self.Height),             # chamfer, then the closed crown
                (0.0, self.Height),
                (0.0, self.Height - self.Wall),
                (self.Tip - self.Wall - 0.0032, self.Height - self.Wall),
                (self.Tip - self.Wall, self.Crest)]
        Points.append((self.Spring - self.Wall, self.Skirt))  # back down the inside to the skirt
        return Lathe(Points)


def ReflectiveCollar(Target, Caption, Shell, Base, Low, High, Thick=0.0013,
                     Material='ReflectiveTape', Segments=48):
    """📝 A band of reflective sheeting bonded round the taper: a thin sleeve, flat finish, feathered at both
       edges so the tape dies into the moulding instead of standing off it as a step.

       The band wraps a TAPER, so both of its radii come from the wall it is stuck to. A band cut as a
       cylinder stands off the cone at one end and sinks into it at the other, which is the giveaway on every
       cone model that was built from a photograph."""
    Lower, Upper = Shell.Radius(Low), Shell.Radius(High)
    Target.Revolve(Caption, Material, FloorFrame(Base), Lathe([
        (Lower - 0.0006, Low), (Lower + Thick, Low + 0.0012),
        (Upper + Thick, High - 0.0012), (Upper - 0.0006, High)]), Segments)


def PillowBase(Target, Caption, Material, Base, Width, Height, Edge=0.0090, Round=0.022):
    """📝 The square pad a one-piece cone is moulded onto: fattest just above the ground, drawn in at the top
       and at the very bottom so the thing rocks onto its corners rather than standing on a knife edge."""
    Target.Loft(Caption, Material, FloorFrame(Base), [
        (RoundedRectangle(Width - 2.0 * Edge, Width - 2.0 * Edge, Round), 0.0),
        (RoundedRectangle(Width, Width, Round + Edge), 0.40 * Height),
        (RoundedRectangle(Width - Edge, Width - Edge, Round + Edge), Height)], ArcSegments=7)


#------------------------------------------------------------------------------------------------------------------------
#                                                     CONSTRUCTION CONE
#------------------------------------------------------------------------------------------------------------------------


def BuildConstructionCone():
    """📝 The 900 mm highway cone: a tall orange shell with an open tip and two bands of sheeting, dropped into
       a separate recycled-rubber ballast base.

       Two parts, not one, because that is what it is — the orange cone is a light PVC moulding and all the
       weight is in the black slab, which is why the slab is a different material and why the cone seats
       INSIDE a moulded retaining rim rather than resting on a flat top. The wide band goes low and the narrow
       band high, the way the spacing works on a 900: two bands, the lower one half again as deep."""
    Kit = Part(
        'ConstructionCone',
        'Construction Cone',
        '900 mm PVC highway cone · recycled-rubber ballast base · two cube-corner reflective bands',
        'Highway maintenance cone: a tall orange moulding seated in a heavy black rubber base.')

    Tall = Kit.Parameter('Cone.Height', 0.900, 0.450, 1.100, 'cone tip above the ballast base')
    Slab = Kit.Parameter('Cone.BaseWidth', 0.380, 0.260, 0.480, 'ballast base across the flats')

    Deck, Rim = 0.0500, 0.0130                                # the slab, and the rim the cone drops into
    Shell = ConeWall(0.1500, Tall.Current, 0.0250, Wall=0.0042, Skirt=0.0120, Flare=0.0280)
    Base = (0.0, 0.0, Deck)

    #-- the ballast base: a moulded slab, its retaining rim and the grab rib along one edge ----------------
    PillowBase(Kit, 'Base.Slab', 'ConeRubber', (0.0, 0.0, 0.0), Slab.Current, Deck, 0.0110, 0.030)
    Kit.Revolve('Base.Rim', 'ConeRubber', FloorFrame(Base), Lathe([
        (Shell.Foot + Slip, 0.0), (Shell.Foot + 0.0120, 0.0),
        (Shell.Foot + 0.0120, Rim - 0.0035), (Shell.Foot + 0.0085, Rim),
        (Shell.Foot + Slip, Rim)]), 40)
    Kit.Profile('Base.Grip', 'ConeRubber',
                FloorFrame((0.0, -0.5 * Slab.Current + 0.0320, Deck)),
                RoundedRectangle(0.1300, 0.0280, 0.0090), 0.0110)
    Kit.Weld('Base.Slab', 'Base.Rim', 'Base.Grip')

    #-- the cone: one shell, seated in the rim, with two bands of sheeting bonded round the taper ----------
    Kit.Revolve('Cone', 'TrafficOrange', FloorFrame(Base), Shell.Profile(Open=True), 48)
    ReflectiveCollar(Kit, 'Cone.BandLow', Shell, Base, 0.3300, 0.4800)
    ReflectiveCollar(Kit, 'Cone.BandHigh', Shell, Base, 0.5600, 0.6550)

    Kit.Note('Both bands are cut from the wall they wrap, so the taper carries through the sheeting.')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                       RACING PYLON
#------------------------------------------------------------------------------------------------------------------------


def BuildRacingPylon():
    """📝 The 460 mm sport pylon used for autotests and slalom courses: one soft fluorescent moulding, closed
       tip, no sheeting, standing on a fat pillowed square pad.

       The difference between this and a highway cone is not just size. A racing pylon is deliberately
       soft and blunt — a closed crown you can drive over, a pad that is widest a centimetre off the ground so
       it flattens and springs back instead of catching a splitter. It carries no bands at all: on a circuit
       nobody is reading it in headlights, and tape stiffens the moulding where it is supposed to give."""
    Kit = Part(
        'RacingPylon',
        'Racing Pylon',
        '460 mm sport pylon · soft one-piece fluorescent moulding · pillowed square pad · closed crown',
        'Motorsport marker pylon: the soft 18-inch cone that autotest and slalom courses are laid out with.')

    Tall = Kit.Parameter('Cone.Height', 0.460, 0.230, 0.760, 'pylon height overall')
    Pad = Kit.Parameter('Cone.BaseWidth', 0.265, 0.180, 0.380, 'pad across the flats')

    Deck = 0.0160
    Shell = ConeWall(0.1180, Tall.Current - Deck, 0.0225, Wall=0.0040, Skirt=0.0130, Flare=0.0120)
    Base = (0.0, 0.0, Deck)

    PillowBase(Kit, 'Pylon.Pad', 'TrafficOrange', (0.0, 0.0, 0.0), Pad.Current, Deck, 0.0085, 0.026)
    Kit.Revolve('Pylon.Body', 'TrafficOrange', FloorFrame(Base), Shell.Profile(Open=False), 44)
    #-- the fillet the tool leaves where the cone sweeps out into its pad ---------------------------------
    Kit.Revolve('Pylon.Fillet', 'TrafficOrange', FloorFrame(Base), Lathe([
        (Shell.Spring, 0.0), (Shell.Foot + 0.0140, 0.0), (Shell.Foot + 0.0085, 0.0048),
        (Shell.Foot - 0.0010, 0.0135), (Shell.Spring, 0.0135)]), 44)
    Kit.Weld('Pylon.Pad', 'Pylon.Body', 'Pylon.Fillet')

    Kit.Note('Cone.Height drives the taper; the pad and the crown keep their moulded sections.')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                       WARNING CONE
#------------------------------------------------------------------------------------------------------------------------


def BuildWarningCone():
    """📝 The signed warning cone: a 700 mm two-band cone with a black socket cap over its open tip and a
       triangular sign plugged into the cap.

       The cap is the whole trick. The cone's tip is open — it has to be, they stack — so the sign cannot just
       be stood on top of it: the cap is a turned sleeve with TWO bores, a tapered one that swallows the cone's
       tip and a parallel one above it that the sign's stem drops into, with a shoulder between them taking the
       weight. That is a socketed joint in both directions rather than a sign balanced on a point."""
    Kit = Part(
        'WarningCone',
        'Warning Cone',
        '700 mm warning cone · twin reflective bands · bored socket cap · triangular sign on a stem',
        'Roadside warning cone: a banded cone carrying a blank triangular sign on a socketed stem.')

    Tall = Kit.Parameter('Cone.Height', 0.700, 0.400, 0.900, 'cone tip above the ground')
    Sign = Kit.Parameter('Sign.Width', 0.300, 0.180, 0.420, 'sign across the bottom edge')

    Deck = 0.0200
    Shell = ConeWall(0.1450, Tall.Current - Deck, 0.0195, Wall=0.0040, Skirt=0.0140, Flare=0.0215)
    Base = (0.0, 0.0, Deck)
    Apex = Deck + Shell.Height

    PillowBase(Kit, 'Cone.Pad', 'TrafficOrange', (0.0, 0.0, 0.0), 0.3300, Deck, 0.0095, 0.028)
    Kit.Revolve('Cone', 'TrafficOrange', FloorFrame(Base), Shell.Profile(Open=True), 46)
    Kit.Revolve('Cone.Fillet', 'TrafficOrange', FloorFrame(Base), Lathe([
        (Shell.Spring, 0.0), (Shell.Foot + 0.0150, 0.0), (Shell.Foot + 0.0090, 0.0050),
        (Shell.Foot - 0.0010, 0.0142), (Shell.Spring, 0.0142)]), 46)
    Kit.Weld('Cone', 'Cone.Pad', 'Cone.Fillet')
    ReflectiveCollar(Kit, 'Cone.BandLow', Shell, Base, 0.2500, 0.3700)
    ReflectiveCollar(Kit, 'Cone.BandHigh', Shell, Base, 0.4400, 0.5300)

    #-- the socket cap: tapered bore over the tip, parallel bore for the stem, shoulder between -----------
    Grip, Stem = 0.0320, 0.0085                               # how far it laps the tip, and the stem bore
    Seat = Apex - Grip
    Wide = Shell.Radius(Seat - Deck) + Slip
    Kit.Revolve('Cap', 'MattPlastic', FloorFrame((0.0, 0.0, Seat)), Lathe([
        (Wide, 0.0), (Wide + 0.0068, 0.0), (Wide + 0.0068, 0.0400),
        (Stem + 0.0082, 0.0560), (Stem + 0.0082, 0.0620), (Stem + 0.0050, 0.0650),
        (Stem, 0.0650), (Stem, Grip), (Wide - 0.0038, Grip)]), 34)

    #-- the stem, socketed into the cap and welded to the panel it carries --------------------------------
    Rise = Apex + 0.0760
    Kit.Cylinder('Sign.Stem', 'SatinAluminium', FloorFrame((0.0, 0.0, Apex - 0.0280)),
                 Stem - Slip, Rise - Apex + 0.0280, Segments=20)
    Kit.Cylinder('Sign.Boss', 'SatinAluminium', FloorFrame((0.0, 0.0, Rise - 0.0300)),
                 0.0175, 0.0120, Inner=None, Segments=24)

    Width = Sign.Current
    Panel = Outline([(-0.5 * Width, -0.0330), (0.5 * Width, -0.0330),
                     (0.0, -0.0330 + 0.5 * math.sqrt(3.0) * Width)], 0.0250)
    Kit.Profile('Sign.Panel', 'SignFace', FrameAt((0.0, -0.0045, Rise), (0.0, 1.0, 0.0), (-1.0, 0.0, 0.0)),
                Panel, 0.0090)
    Kit.Weld('Sign.Panel', 'Sign.Stem', 'Sign.Boss')

    Kit.Note('Sign.Width sets the triangle; the stem and the cap bores stay a slip fit on the cone tip.')
    return Kit


#------------------------------------------------------------------------------------------------------------------------
#                                                       DRIVING CONE
#------------------------------------------------------------------------------------------------------------------------


def BuildDrivingCone():
    """📝 The 300 mm driver-training marker: a small lime moulding with one narrow band and a bored eye moulded
       above its crown, which is what a slalom bar hooks through.

       The eye sits ABOVE the tip on a short turned neck rather than being a hole through the cone, because a
       hole through a 3.5 mm shell is a hole through nothing — the real moulding carries a thickened boss up
       over the crown and the bore runs through that."""
    Kit = Part(
        'DrivingCone',
        'Driving Cone',
        '300 mm training marker · fluorescent lime moulding · one reflective band · bored bar eye',
        'Driver-training marker cone with a bored eye over the crown for a slalom bar.')

    Tall = Kit.Parameter('Cone.Height', 0.300, 0.180, 0.460, 'crown above the ground')
    Bar = Kit.Parameter('Cone.BarBore', 0.0090, 0.0050, 0.0140, 'bore through the bar eye')

    Deck = 0.0130
    Neck, Eye = 0.0180, 0.0150                                # the turned neck, and the bored eye on it
    Shell = ConeWall(0.0900, Tall.Current - Deck - Neck, 0.0165, Wall=0.0035, Skirt=0.0100, Flare=0.0140)
    Base = (0.0, 0.0, Deck)
    Apex = Deck + Shell.Height

    PillowBase(Kit, 'Cone.Pad', 'FluoroLime', (0.0, 0.0, 0.0), 0.1950, Deck, 0.0070, 0.020)
    Kit.Revolve('Cone', 'FluoroLime', FloorFrame(Base), Shell.Profile(Open=False), 40)
    ReflectiveCollar(Kit, 'Cone.Band', Shell, Base, 0.1750, 0.2150, Thick=0.0011)

    #-- the thickened neck over the crown, and the eye bored across it ------------------------------------
    Kit.Revolve('Cone.Neck', 'FluoroLime', FloorFrame((0.0, 0.0, Apex - 0.0090)), Lathe([
        (0.0, 0.0), (Shell.Tip - 0.0020, 0.0), (0.0105, 0.0105),
        (0.0105, Neck - 0.0030), (0.0075, Neck)]), 30)
    Sleeve(Kit, 'Cone.Eye', (0.0, -0.5 * (Eye + 0.0120), Apex + Neck - Eye * 0.52), (0.0, 1.0, 0.0),
           Bar.Current, Eye, Eye + 0.0120, 'FluoroLime', 0.0016, 24)
    Kit.Weld('Cone', 'Cone.Pad', 'Cone.Neck', 'Cone.Eye*')

    Kit.Note('Cone.BarBore is the slalom bar fit; Cone.Height keeps the crown, the neck and the eye stacked.')
    return Kit

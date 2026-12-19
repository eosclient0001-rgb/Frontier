#=======================================================================================================================
#                                                        AUTOMATION.PY
#=======================================================================================================================
# 🧩 The driverless carts that move everything round the floor of the factory the cranes work in: a unit-load
#    deck carrier, a tugger towing two dollies, a counterbalanced fork stacker and a four-pod platform
#    transporter. KODEX orange, pallet scale, all four rigged.
#
#    An AGV is a chassis with a job bolted to it, and the job is always the same shape: carry a load, see
#    where it is going, say what it is doing, and get its own power back. So every machine in this file
#    carries the same four fittings — safety scanners looking down the direction of travel, a status band
#    that is visible from every side, a beacon, and a charge shoe it can present to a dock — and they are
#    sized and placed from the same constants, because a fleet that does not share its fittings reads as
#    four unrelated props rather than four machines from one supplier.
#
#    Two lessons from the wheel-change AGV in Robots.py are built into the helpers here rather than left to
#    each machine. The first: a differential-drive cart carries its drive wheels OUTBOARD of the chassis
#    under a fender, with the gear motor inboard on the same axle — wheels tucked under the frame share
#    space with the belly pan and read as a toy. The second: 2R of castor puts the swivel top exactly on the
#    chassis underside, so the castor is chosen from the ride height rather than the other way round.
#
#    Everything that lifts is a TELESCOPE. A lift table authored on its own link with nothing between it and
#    the chassis is a solid that sails away from the machine on frame one, so every rise in this file is a
#    rod in a bored case: the case on the parent, the rod on the child, long enough that the two are still
#    engaged at full travel. The rest pose is always the machine at its LOWEST — deck down, mast down,
#    forks on the floor — because the kit's floor contract reads the lowest solid as the plane the part
#    stands on.

import math

from Assembly import Part, RoundedRectangle
from Geometry import Add, CircleLoop, Distance, FloorFrame, Normalize, Scale, Subtract
from Parts.Common import Beam, Castor, Knee
from Parts.Cranes import Chevrons
from Parts.Robots import Barrel, Beacon, Conduit, LaserScanner, Shaft, Slab, Spindle

Slip = 0.0004        # the clearance a bored or sliding fit actually has
Spin = 3600.0        # travel allowed on a joint that only turns — a road wheel, a steer pod
Bite = 0.0050        # how far a decal, band or bracket is sunk into the face it is fixed to
Tread = 'GripRubber'
Body = 'CraneOrange'
Dark = 'RobotGraphite'


#-----------------------------------------------------------------------------------------------------------------------
#                                                   RUNNING GEAR AND LIFTS
#-----------------------------------------------------------------------------------------------------------------------


def DrivePod(Target, Caption, Link, Station, Sign, Lane, Radius=0.090, Width=0.080, Motor=0.062):
    """📝 One differential drive wheel: tyre and hub on `Link`, axle, gear motor and fender on the parent.

       The tyre is OUTBOARD of the chassis wall and the motor is inboard of it on the same axle, which is
       both what the real pod looks like and the only arrangement where the wheel, the motor and the belly
       pan are not all in the same 200 mm of space. The fender stands clear of the tyre: a mudguard resting
       on a wheel that turns is a brake."""
    Centre = (Station, Sign * Lane, Radius)
    with Target.On(Link):
        Barrel(Target, Caption, Tread, Centre, (0.0, 1.0, 0.0), Radius, Width, Radius * 0.49)
        Barrel(Target, '%s.Hub' % Caption, 'SatinAluminium', Centre, (0.0, 1.0, 0.0),
               Radius * 0.49 + Slip, Width + 0.004, 0.016 + Slip, Segments=22)
    Shaft(Target, '%s.Axle' % Caption, 'BrushedSteel', (Station, Sign * (Lane - 0.200), Radius),
          (0.0, Sign, 0.0), 0.016, 0.240)
    Barrel(Target, '%s.Motor' % Caption, Dark, (Station, Sign * (Lane - 0.108), Radius), (0.0, 1.0, 0.0),
           Motor, 0.120, 0.016 + Slip, Segments=22)
    Slab(Target, '%s.Fender' % Caption, Dark, (Station, Sign * (Lane - 0.018), 2.0 * Radius + 0.040),
         2.4 * Radius, 0.180, 0.060, 0.020)


def Jack(Target, Caption, Spot, Floor, Lift_, RodLink, Case=0.042, Rod=0.030, Deep=0.016):
    """📝 A guide post that survives being driven: a bored case standing on the floor pan and a rod inside
       it that goes up with the table.

       The case stays on whatever link is open when this is called and the rod goes on `RodLink`, which is
       the whole trick — a table lifted by posts that are themselves bolted to the chassis is a table with
       nothing holding it up the moment the clip starts, and the auditor reads it as a ten-solid island
       drifting over the cart. `Deep` is how far the rod ends inside the table it pushes, and what is left
       in the case at full lift is asserted here rather than discovered in a render."""
    Height = Lift_ + 0.062
    Engaged = Height - Lift_ - Deep
    assert Engaged >= 0.030, 'a jack with %.0f mm left in the case at full lift is two parts' % (Engaged * 1000.0)
    Target.Cylinder('%s.Case' % Caption, 'MachinedAlloy', FloorFrame((Spot[0], Spot[1], Floor)),
                    Case, Height, Inner=Rod + Slip, Segments=20)
    with Target.On(RodLink):
        Target.Cylinder('%s.Rod' % Caption, 'BrushedSteel', FloorFrame((Spot[0], Spot[1], Floor + 0.016)),
                        Rod, Height + Deep - 0.016, Segments=18)


def StatusBand(Target, Caption, Centre, Width, Depth, Height=0.020, Wall=0.018, Round=0.080):
    """The lamp band round a machine that can move on its own, sunk into the skin it wraps."""
    Target.Profile(Caption, 'StatusLamp', FloorFrame((Centre[0], Centre[1], Centre[2] - 0.5 * Height)),
                   RoundedRectangle(Width, Depth, Round), Height,
                   Inner=RoundedRectangle(Width - 2.0 * Wall, Depth - 2.0 * Wall, max(0.004, Round - Wall)),
                   ArcSegments=6)


def ChargeShoe(Target, Caption, Spot, Facing, Lane=0.090, Height=0.090):
    """The two copper shoes an AGV presents to its dock, on the end it backs in with."""
    Unit = Normalize(Facing)
    Across = (-Unit[1], Unit[0], 0.0)
    Slab(Target, Caption, Dark, Add(Spot, Scale(Unit, -0.012)), 0.040, 2.4 * Lane, Height, 0.014)
    for Index, Side in enumerate((-1.0, 1.0)):
        Pad = Add(Add(Spot, Scale(Unit, 0.012)), Scale(Across, Side * 0.5 * Lane))
        Slab(Target, '%s.Pad%d' % (Caption, Index + 1), 'TurnedBrass', Pad, 0.024, 0.062,
             Height - 0.040, 0.008)


def Bumper(Target, Caption, Spot, Facing, Span, Height=0.100):
    """The compliant bumper across the end of a cart: the thing that proves it shares the floor with feet."""
    Unit = Normalize(Facing)
    Slab(Target, Caption, 'AnodizedBlack', Add(Spot, Scale(Unit, 0.012)), 0.044, Span, Height, 0.018,
         Hint=Unit)
    Slab(Target, '%s.Rub' % Caption, 'WarningAmber', Add(Spot, Scale(Unit, 0.036)), 0.014, Span - 0.060,
         Height * 0.40, 0.010, Hint=Unit)


def Mast(Target, Caption, Spot, Height=0.260):
    """📝 A beacon on a stalk, hung off the SIDE of a cart rather than standing on its deck.

       The deck of a unit-load carrier is the one surface on the machine that is spoken for — it lifts, and
       whatever is parked on it has to come off. Anything bolted up there is a post through the pallet."""
    Slab(Target, '%s.Foot' % Caption, Dark, (Spot[0], Spot[1], Spot[2] + 0.025), 0.090, 0.090, 0.050, 0.014)
    Target.Cylinder('%s.Post' % Caption, 'SatinAluminium',
                    FloorFrame((Spot[0], Spot[1], Spot[2] + 0.040)), 0.018, Height - 0.040, Segments=14)
    Beacon(Target, Caption, (Spot[0], Spot[1], Spot[2] + Height), 0.090, 0.032)


def Pallet(Target, Caption, Centre, Material='Plywood'):
    """📝 A 1200 x 800 pallet, built the way one is nailed together: three bottom boards, nine blocks, three
       bearers and the top deck. It is the unit every machine in this file is sized around, so it is worth
       the seven solids — a load drawn as one brown box tells the eye nothing about how the forks get under
       it."""
    Low, High = Centre[2] - 0.072, Centre[2] + 0.072
    Foot = Target.Block('%s.Foot' % Caption, Material,
                        FloorFrame((Centre[0], Centre[1] - 0.350, Low)), 1.200, 0.100, 0.022, 0.003)
    Target.Linear(Foot, 3, (0.0, 1.0, 0.0), 0.350)
    for Index, Lane in enumerate((-0.350, 0.0, 0.350)):
        Block = Target.Block('%s.Block%d' % (Caption, Index + 1), Material,
                             FloorFrame((Centre[0] - 0.550, Centre[1] + Lane, Low + 0.022)),
                             0.100, 0.100, 0.078, 0.003)
        Target.Linear(Block, 3, (1.0, 0.0, 0.0), 0.550)
    Bearer = Target.Block('%s.Bearer' % Caption, Material,
                          FloorFrame((Centre[0], Centre[1] - 0.350, Low + 0.100)), 1.200, 0.100, 0.022,
                          0.003)
    Target.Linear(Bearer, 3, (0.0, 1.0, 0.0), 0.350)
    Board = Target.Block('%s.Board' % Caption, Material,
                         FloorFrame((Centre[0] - 0.550, Centre[1], High - 0.022)), 0.100, 0.800, 0.022,
                         0.003)
    Target.Linear(Board, 7, (1.0, 0.0, 0.0), 1.100 / 6.0)


#-----------------------------------------------------------------------------------------------------------------------
#                                                 1 · UNIT-LOAD DECK CARRIER
#-----------------------------------------------------------------------------------------------------------------------
# 📝 The workhorse: a flat cart that drives under a pallet station, lifts 80 mm and takes the pallet away.
#    Nothing about it is allowed to stand higher than the load, which is what makes it hard — the drive, the
#    lift, the battery and the controller all have to live in 220 mm of chassis, and the only way to get the
#    lift in there is to make the deck the LID of the chassis and put the jacks inside it.

Belly = 0.0800       # underside of the pan: ground clearance of the cart
PanTop = 0.1040      # top of the floor pan the jacks and the battery stand on
ShellTop = 0.2580    # top of the chassis shell: what the lid lands on
DeckTop = 0.3000     # the load deck at rest, which is also the cart's lowest pose
Rise = 0.0800        # how far the deck lifts


def BuildDeckCarrierAgv():
    """📝 A unit-load deck carrier: 1.2 x 0.88 m, 300 mm to the deck, lifting a 1200 x 800 pallet 80 mm off
       its stand and driving away with it.

       The chassis is a shell with a floor pan in it rather than a solid block, because everything this
       machine does happens inside that 150 mm — four jacks, the screw that drives them and the battery.
       The deck is the lid of the shell, and it is the only thing on the cart that moves vertically."""
    Kit = Part(
        'DeckCarrierAgv',
        'Unit-Load Deck Carrier AGV',
        'Driverless unit-load cart · 1200 x 880 mm · 300 mm deck · differential drive on two outboard '
        'wheels and four castors · four-jack lift deck raising a 1200 x 800 pallet 80 mm · two safety '
        'scanners, status band and dock shoes',
        'A low orange driverless factory cart carrying a wooden pallet on its deck, with black drive '
        'wheels under fenders, a glowing status band round the body and a beacon on a stalk.')

    Lift_ = Kit.Parameter('Deck.Lift', Rise, 0.000, 0.100, 'how far the load deck rises')
    Run = Kit.Parameter('Cart.Travel', 1.400, 0.400, 2.000, 'how far the cart drives in the clip')
    Load = Kit.Parameter('Load.Pallet', 1.000, 0.000, 1.000, 'whether the pallet rides on the deck')

    Kit.Joint('Travel', (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), Kind='Prismatic',
              Limits=(-Run.Current, Run.Current), Note='the cart driving along the aisle')
    for Side in ('Left', 'Right'):
        Kit.Joint('Drive%s' % Side, (0.0, 0.0, 0.090), (0.0, 1.0, 0.0), 'Travel', 'Revolute',
                  (-Spin, Spin), 'road wheel rotation')
    Kit.Joint('Lift', (0.0, 0.0, DeckTop), (0.0, 0.0, 1.0), 'Travel', 'Prismatic', (0.0, Lift_.Current),
              'the deck rising off the chassis on its four jacks')

    with Kit.On('Travel'):
        #-- the chassis: a shell with a pan in it, so the lift has somewhere to live ---------------------
        Kit.Profile('Shell', Body, FloorFrame((0.0, 0.0, Belly)), RoundedRectangle(1.200, 0.880, 0.090),
                    ShellTop - Belly, Inner=RoundedRectangle(1.140, 0.820, 0.060), ArcSegments=6)
        Kit.Profile('Shell.Pan', Dark, FloorFrame((0.0, 0.0, Belly)),
                    RoundedRectangle(1.150, 0.830, 0.060), PanTop - Belly, ArcSegments=6)
        StatusBand(Kit, 'Shell.Band', (0.0, 0.0, 0.216), 1.212, 0.892, 0.024, 0.021, 0.094)

        for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
            DrivePod(Kit, 'Drive%s' % Side, 'Drive%s' % Side, 0.0, Sign, 0.498)
        for Corner, (X, Y) in (('FrontLeft', (0.470, -0.330)), ('FrontRight', (0.470, 0.330)),
                               ('RearLeft', (-0.470, -0.330)), ('RearRight', (-0.470, 0.330))):
            #-- 2R of castor puts the swivel top on the underside of the pan: a seat, not an overlap ----
            Castor(Kit, 'Castor%s' % Corner, (X, Y, 0.0), 0.5 * (Belly - 0.020), 0.024)

        #-- the jack cases and the screw that drives them, standing on the pan ---------------------------
        for Index, (X, Y) in enumerate(((0.420, -0.280), (0.420, 0.280), (-0.420, -0.280),
                                        (-0.420, 0.280))):
            Jack(Kit, 'Jack%d' % (Index + 1), (X, Y), PanTop, Rise, 'Lift')
        Kit.Cylinder('Screw.Case', 'MachinedAlloy', FloorFrame((0.0, 0.0, PanTop)), 0.055,
                     ShellTop - PanTop - 0.012, Inner=0.042 + Slip, Segments=22)
        Barrel(Kit, 'Screw.Gear', Dark, (0.0, -0.110, PanTop + 0.055), (0.0, 1.0, 0.0), 0.050, 0.160,
               Segments=20)
        Slab(Kit, 'Battery', Dark, (0.330, 0.0, PanTop + 0.062), 0.340, 0.420, 0.124, 0.016)
        Slab(Kit, 'Battery.Lid', 'SatinAluminium', (0.330, 0.0, PanTop + 0.130), 0.360, 0.440, 0.014,
             0.012)

        #-- how it sees, what it says and where it gets its power back ----------------------------------
        LaserScanner(Kit, 'Scanner.Front', (0.572, -0.412, 0.180), (1.0, -0.62, 0.0))
        LaserScanner(Kit, 'Scanner.Rear', (-0.572, 0.412, 0.180), (-1.0, 0.62, 0.0))
        Mast(Kit, 'Beacon', (-0.520, -0.470, 0.235))
        Bumper(Kit, 'Bumper.Front', (0.600, 0.0, 0.140), (1.0, 0.0, 0.0), 0.700)
        Bumper(Kit, 'Bumper.Rear', (-0.600, 0.0, 0.140), (-1.0, 0.0, 0.0), 0.700)
        ChargeShoe(Kit, 'Shoe', (-0.600, 0.0, 0.222), (-1.0, 0.0, 0.0), 0.090, 0.060)
        Slab(Kit, 'Panel', Dark, (0.600 - Bite, 0.230, 0.216), 0.030, 0.190, 0.110, 0.014)
        Slab(Kit, 'Panel.Screen', 'ScreenPanel', (0.614, 0.230, 0.224), 0.008, 0.140, 0.070, 0.006)
        Barrel(Kit, 'Panel.Stop', 'SignalRed', (0.614, 0.146, 0.206), (1.0, 0.0, 0.0), 0.026, 0.018,
               Segments=16)
        #-- 📝 The chevrons go on the FLANKS. Both ends of this cart are bumper, and a decal pasted on
        #   a face that already has 44 mm of rubber on it is a decal inside the bumper.
        for Index, Sign in enumerate((-1.0, 1.0)):
            Chevrons(Kit, 'Shell.Hazard%d' % (Index + 1), (0.0, Sign * (0.440 - Bite), 0.150),
                     (1.0, 0.0, 0.0), (0.0, Sign, 0.0), 0.920, 0.080, 0.115, 0.010, 0.42)
        #-- 📝 Brackets. A 36 mm mast on a 50 mm pad is a flagpole in a saucer until something
        #   triangulates it, and a jack case landed on a pan with nothing in the corner is the
        #   same omission one tenth the size. Both are the details that read as fabrication.
        Knee(Kit, 'Beacon.Knee', (-0.520, -0.470, 0.285), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0), 0.052,
             0.072, 0.008, (-0.014, 0.014), Dark)
        for Index, (Along, Lane) in enumerate(((0.378, -0.280), (0.378, 0.280), (-0.378, -0.280),
                                               (-0.378, 0.280))):
            Knee(Kit, 'Jack%d.Knee' % (Index + 1), (Along, Lane, 0.104),
                 (-1.0 if Along > 0.0 else 1.0, 0.0, 0.0), (0.0, 0.0, 1.0), 0.046, 0.058, 0.008,
                 (0.0,), 'MachinedAlloy')
        Kit.Weld('Shell*', 'Jack*.Case', 'Jack*.Knee*', 'Screw*', 'Battery*', 'Scanner*', 'Beacon*',
                 'Bumper*', 'Shoe*',
                 'Panel*', 'Castor*', 'Drive*')

    with Kit.On('Lift'):
        #-- the deck is the lid of the shell, and the only part of the cart that goes up -----------------
        Kit.Profile('Deck', Body, FloorFrame((0.0, 0.0, ShellTop)), RoundedRectangle(1.160, 0.840, 0.070),
                    DeckTop - ShellTop, ArcSegments=6)
        Kit.Profile('Deck.Grip', 'HazardStripe', FloorFrame((0.0, 0.0, DeckTop - 0.004)),
                    RoundedRectangle(1.080, 0.760, 0.050), 0.006, ArcSegments=6)
        #-- 📝 Guides down the long edges, not studs in the deck. A 1200 x 800 pallet covers everything
        #   inboard of 400 mm, so a locating pin anywhere on this deck comes up through the load.
        for Index, Sign in enumerate((-1.0, 1.0)):
            Slab(Kit, 'Deck.Guide%d' % (Index + 1), 'MachinedAlloy', (0.0, Sign * 0.414, DeckTop + 0.014),
                 1.000, 0.020, 0.040, 0.008)
        Kit.Weld('Deck*', 'Jack*.Rod')
        if Load.Current > 0.5:
            Pallet(Kit, 'Pallet', (0.0, 0.0, DeckTop + 0.074))
            Kit.Weld('Pallet.*')

    Pick = Kit.Motion('Pallet Lift', 10.0, True, 'stop under the stand, take the pallet up, set it down')
    Pick.Track('Lift', [(0.0, 0.0), (2.4, 0.0), (4.0, Rise), (6.4, Rise), (8.0, 0.0), (10.0, 0.0)])

    Travelled = 2.0 * Run.Current
    Turns = Travelled / (2.0 * math.pi * 0.090) * 360.0
    Floor = Kit.Motion('Floor Run', 18.0, True, 'drive the aisle with the deck up, then run back empty')
    Floor.Track('Travel', [(0.0, -Run.Current), (7.2, Run.Current), (9.0, Run.Current),
                           (16.2, -Run.Current), (18.0, -Run.Current)])
    for Side in ('Left', 'Right'):
        Floor.Track('Drive%s' % Side, [(0.0, 0.0), (7.2, Turns), (9.0, Turns), (16.2, 0.0), (18.0, 0.0)])
    Floor.Track('Lift', [(0.0, Rise), (8.2, Rise), (9.0, 0.0), (18.0, 0.0)])

    Kit.Note('Deck.Lift is the travel of the four jacks; the deck is the lid of the chassis shell.')
    Kit.Note('Both drive wheels turn together: this cart steers by driving them at different speeds.')
    return Kit


#-----------------------------------------------------------------------------------------------------------------------
#                                                   2 · TUGGER AND TRAIN
#-----------------------------------------------------------------------------------------------------------------------
# 📝 The other half of the milk run: one driven tractor pulling two dollies, because a tugger that tows
#    nothing is a lawnmower. The train is the whole point of the machine — it is what a tugger is FOR — so
#    the dollies are part of the part, and each one hangs off a real revolute at the hitch above the pin it
#    actually turns on. Swing the first hitch and the second follows late, which is the one piece of
#    behaviour that tells a viewer these are three vehicles and not one long chassis.

TugTop = 0.4200      # bonnet of the tractor: everything the operator would see over
DollyTop = 0.2500    # load deck of a dolly
ShelfTop = 0.6600    # the upper shelf on a dolly's corner posts
Hitch = 0.2200       # height of the hitch pins, which is also the height of the drawbars
#-- 📝 The drawbar runs at the height of the dolly FRAME, not at bumper height. A bar slung under the
#   frame it tows reaches the pin, turns on it, and hangs there as its own island: connected to the
#   vehicle in front and to nothing on the vehicle it belongs to.


def Hitching(Kit, Caption, Pin, Back):
    """📝 The tow plate and pin on the back of a tractor or a dolly.

       The plate goes OVER the eye, not round it. A hitch drawn as a plate at drawbar height is a plate
       occupying the same 60 mm as the eye that turns on the pin, and the pair test reads two thirds of the
       eye inside it — which is also what it would look like if the train ever moved."""
    Front, Rear = Back + 0.030, Pin - 0.040
    Slab(Kit, '%s.Hitch' % Caption, Dark, (0.5 * (Front + Rear), 0.0, Hitch + 0.056), abs(Front - Rear),
         0.260, 0.048, 0.016)
    Kit.Cylinder('%s.Pin' % Caption, 'BrushedSteel', FloorFrame((Pin, 0.0, Hitch - 0.050)), 0.0220,
                 0.140, Segments=20)
    Barrel(Kit, '%s.Pin.Head' % Caption, 'BrushedSteel', (Pin, 0.0, Hitch + 0.102), (0.0, 0.0, 1.0),
           0.034, 0.024, Segments=20)
    #-- 📝 No gusset under this tongue, and the reason is worth writing down: the 130 mm behind
    #   a hitch plate is the most crowded air on the machine. The eye of the vehicle behind
    #   turns through the middle of it and that vehicle's drawbar converges through what is
    #   left, so a fin of any useful depth is drawn straight through one or the other. The
    #   bracket a tow plate really wants here is the plate itself, lapped over the deck.


def Dolly(Kit, Caption, Station, Link, Tow):
    """📝 One towed dolly: a welded frame on four swivel castors, a drawbar with a bored eye on the front,
       corner posts and an upper shelf.

       The eye is BORED to the pin it hangs on rather than parked beside it, because a hitch drawn as two
       boxes that happen to touch comes apart the first time the train turns — and a train is drawn
       standing still exactly once, in the preview."""
    Low = DollyTop - 0.060
    Kit.Profile('%s.Frame' % Caption, Body, FloorFrame((Station, 0.0, Low)),
                RoundedRectangle(0.900, 0.700, 0.050), 0.060, ArcSegments=6)
    Kit.Profile('%s.Deck' % Caption, Dark, FloorFrame((Station, 0.0, DollyTop)),
                RoundedRectangle(0.860, 0.660, 0.040), 0.016, ArcSegments=6)
    for X, Y in ((0.330, -0.250), (0.330, 0.250), (-0.330, -0.250), (-0.330, 0.250)):
        Castor(Kit, '%s.Castor%s%s' % (Caption, 'F' if X > 0.0 else 'R', 'L' if Y < 0.0 else 'R'),
               (Station + X, Y, 0.0), 0.5 * (Low - 0.020), 0.034)
    #-- 📝 The drawbar is an A-frame, and an A-frame has to CONVERGE. Two bars run straight out of the
    #   front corners pass either side of the eye they are supposed to be welded to, 65 mm clear of it.
    for Index, Lane in enumerate((-0.150, 0.150)):
        Nose = (Station + 0.430, Lane, Hitch)
        #-- the bar lands in the SHOULDER of the eye, off to one side of the bore. Run it at the pin and
        #   the drawbar is welded to the thing it is supposed to swing on.
        Tip = (Tow + 0.070, 0.3667 * Lane, Hitch)
        Beam(Kit, '%s.Bar%d' % (Caption, Index + 1), Dark, Nose, Subtract(Tip, Nose),
             Distance(Nose, Tip), 0.056, 0.048, 0.010)
    Kit.Profile('%s.Eye' % Caption, 'MachinedAlloy', FloorFrame((Tow, 0.0, Hitch - 0.030)),
                RoundedRectangle(0.200, 0.200, 0.070), 0.060, Inner=CircleLoop(0.0220 + Slip, 24),
                ArcSegments=6)
    #-- posts and the upper shelf: what makes a dolly a trolley rather than a board on wheels ------------
    for Index, (X, Y) in enumerate(((0.390, -0.295), (0.390, 0.295), (-0.390, -0.295), (-0.390, 0.295))):
        Kit.Block('%s.Post%d' % (Caption, Index + 1), 'SatinAluminium',
                  FloorFrame((Station + X, Y, DollyTop - 0.040)), 0.044, 0.044, ShelfTop - DollyTop + 0.040,
                  0.010)
    Kit.Profile('%s.Shelf' % Caption, Body, FloorFrame((Station, 0.0, ShelfTop - 0.040)),
                RoundedRectangle(0.880, 0.680, 0.050), 0.040, ArcSegments=6)
    #-- a bracket in each of the four corners the shelf lands on, which is what a post actually
    #   carries a shelf with when the shelf is 40 mm of plate and the post is 44 mm square.
    for Index, (X, Y) in enumerate(((0.390, -0.295), (0.390, 0.295), (-0.390, -0.295),
                                    (-0.390, 0.295))):
        Knee(Kit, '%s.Knee%d' % (Caption, Index + 1), (Station + X - math.copysign(0.022, X), Y,
             ShelfTop - 0.040), (-1.0 if X > 0.0 else 1.0, 0.0, 0.0), (0.0, 0.0, -1.0), 0.080,
             0.080, 0.010, (0.0,), Dark)
    StatusBand(Kit, '%s.Band' % Caption, (Station, 0.0, Low + 0.030), 0.912, 0.712, 0.020, 0.020, 0.056)
    Kit.Weld('%s.*' % Caption)


def BuildTuggerAgv():
    """📝 A driverless tugger with two dollies on the hook: the machine that does the milk run between the
       line side and the warehouse, and the one AGV in the fleet whose job is only legible as a train."""
    Kit = Part(
        'TuggerAgv',
        'Tugger AGV and Dolly Train',
        'Driverless tow tractor · 900 x 700 mm · two outboard drive wheels · towing two 900 x 700 shelf '
        'dollies on pinned hitches that steer with the train · scanners, status bands and dock shoes',
        'A small orange driverless tow tractor pulling two orange shelf trolleys in a line, each on four '
        'castors with a drawbar hooked to the one in front.')

    Swing = Kit.Parameter('Hitch.Swing', 26.0, 0.0, 40.0, 'how far the train jack-knifes in the clip')
    Run = Kit.Parameter('Train.Travel', 1.600, 0.400, 2.200, 'how far the train runs in the clip')

    #-- 📝 The pin stands clear of the vehicle in front of it by more than the eye's own corner radius,
    #   or the first 26 degrees of jack-knife drives the drawbar through the tailgate it hangs off.
    TugPin, DollyPin = -0.580, -1.730
    Lead, Trail = -1.110, -2.260

    Kit.Joint('Travel', (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), Kind='Prismatic',
              Limits=(-Run.Current, Run.Current), Note='the train running down the aisle')
    for Side in ('Left', 'Right'):
        Kit.Joint('Drive%s' % Side, (0.0, 0.0, 0.090), (0.0, 1.0, 0.0), 'Travel', 'Revolute',
                  (-Spin, Spin), 'road wheel rotation')
    Kit.Joint('Hitch1', (TugPin, 0.0, Hitch), (0.0, 0.0, 1.0), 'Travel', 'Revolute',
              (-Swing.Current, Swing.Current), 'the first dolly turning on the tractor hitch')
    Kit.Joint('Hitch2', (DollyPin, 0.0, Hitch), (0.0, 0.0, 1.0), 'Hitch1', 'Revolute',
              (-Swing.Current, Swing.Current), 'the second dolly turning on the first')

    with Kit.On('Travel'):
        #-- the tractor: a short deep body, because everything it carries is battery ---------------------
        Kit.Profile('Tug', Body, FloorFrame((0.0, 0.0, 0.080)), RoundedRectangle(0.900, 0.700, 0.080),
                    0.220, ArcSegments=6)
        Kit.Profile('Tug.Bonnet', Body, FloorFrame((0.140, 0.0, 0.300)),
                    RoundedRectangle(0.580, 0.640, 0.070), TugTop - 0.300, ArcSegments=6)
        Kit.Profile('Tug.Lid', Dark, FloorFrame((0.0, 0.0, 0.300)), RoundedRectangle(0.880, 0.680, 0.070),
                    0.014, ArcSegments=6)
        Slab(Kit, 'Tug.Screen', 'ScreenPanel', (0.428, 0.0, TugTop - 0.090), 0.008, 0.220, 0.120, 0.010)
        Barrel(Kit, 'Tug.Stop', 'SignalRed', (0.428, -0.190, TugTop - 0.090), (1.0, 0.0, 0.0), 0.026,
               0.018, Segments=16)
        StatusBand(Kit, 'Tug.Band', (0.0, 0.0, 0.254), 0.912, 0.712, 0.024, 0.021, 0.084)

        for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
            DrivePod(Kit, 'Drive%s' % Side, 'Drive%s' % Side, 0.0, Sign, 0.398)
        for Corner, (X, Y) in (('Front', (0.330, 0.0)), ('Rear', (-0.330, 0.0))):
            for Lane, Side in ((-0.230, 'Left'), (0.230, 'Right')):
                Castor(Kit, 'Tug.Castor%s%s' % (Corner, Side), (X, Lane, 0.0), 0.030, 0.024)

        Hitching(Kit, 'Tug', TugPin, -0.450)
        LaserScanner(Kit, 'Scanner.Front', (0.424, -0.312, 0.180), (1.0, -0.62, 0.0))
        LaserScanner(Kit, 'Scanner.Rear', (-0.424, 0.312, 0.180), (-1.0, 0.62, 0.0))
        Mast(Kit, 'Beacon', (0.140, -0.250, TugTop), 0.220)
        Bumper(Kit, 'Bumper.Front', (0.450, 0.0, 0.150), (1.0, 0.0, 0.0), 0.560)
        ChargeShoe(Kit, 'Shoe', (0.450, 0.0, 0.244), (1.0, 0.0, 0.0), 0.090, 0.060)
        for Index, Sign in enumerate((-1.0, 1.0)):
            Chevrons(Kit, 'Tug.Hazard%d' % (Index + 1), (-0.150, Sign * (0.350 - Bite), 0.150),
                     (1.0, 0.0, 0.0), (0.0, Sign, 0.0), 0.440, 0.080, 0.110, 0.010, 0.42)
        Kit.Weld('Tug*', 'Scanner*', 'Beacon*', 'Bumper*', 'Shoe*', 'Castor*', 'Drive*')

    with Kit.On('Hitch1'):
        Dolly(Kit, 'Lead', Lead, 'Hitch1', TugPin)
        Hitching(Kit, 'Lead', DollyPin, Lead - 0.450)
        for Index, Lane in enumerate((-0.190, 0.190)):
            Slab(Kit, 'Lead.Tote%d' % (Index + 1), 'AnodizedBlue', (Lead + 0.010, Lane, ShelfTop + 0.110),
                 0.520, 0.340, 0.220, 0.024)

    with Kit.On('Hitch2'):
        Dolly(Kit, 'Trail', Trail, 'Hitch2', DollyPin)
        Slab(Kit, 'Trail.Crate', 'Plywood', (Trail, 0.0, ShelfTop + 0.150), 0.760, 0.580, 0.300, 0.020)
        Slab(Kit, 'Trail.Crate.Lid', 'Plywood', (Trail, 0.0, ShelfTop + 0.312), 0.800, 0.620, 0.024,
             0.016)

    Turn = Kit.Motion('Train Turn', 14.0, True, 'the train jack-knifing round a corner and straightening')
    Turn.Track('Hitch1', [(0.0, 0.0), (3.0, Swing.Current), (6.0, 0.0), (9.0, -Swing.Current),
                          (12.0, 0.0), (14.0, 0.0)])
    Turn.Track('Hitch2', [(0.0, 0.0), (1.2, 0.0), (4.2, Swing.Current), (7.2, 0.0),
                          (10.2, -Swing.Current), (13.2, 0.0), (14.0, 0.0)])

    Turns = 2.0 * Run.Current / (2.0 * math.pi * 0.090) * 360.0
    Depot = Kit.Motion('Depot Run', 20.0, True, 'the milk run: down the aisle, round the end, back again')
    Depot.Track('Travel', [(0.0, -Run.Current), (8.0, Run.Current), (10.0, Run.Current),
                           (18.0, -Run.Current), (20.0, -Run.Current)])
    for Side in ('Left', 'Right'):
        Depot.Track('Drive%s' % Side, [(0.0, 0.0), (8.0, Turns), (10.0, Turns), (18.0, 0.0),
                                       (20.0, 0.0)])
    Depot.Track('Hitch1', [(0.0, 0.0), (7.0, 0.0), (9.0, 0.6 * Swing.Current), (11.0, 0.0), (20.0, 0.0)])
    Depot.Track('Hitch2', [(0.0, 0.0), (7.8, 0.0), (9.8, 0.6 * Swing.Current), (11.8, 0.0), (20.0, 0.0)])

    Kit.Note('Hitch1 and Hitch2 are the drawbar pins; the dollies are towed, not driven.')
    Kit.Note('The tractor drives from the bonnet end: scanners and charge shoes are both on that face.')
    return Kit


#-----------------------------------------------------------------------------------------------------------------------
#                                                   3 · FORK STACKER
#-----------------------------------------------------------------------------------------------------------------------
# 📝 The one machine in the fleet that goes UP, and the one whose whole shape is decided by a single
#    sentence: a straddle stacker carries no counterweight, so it puts two outrigger legs either side of
#    the load and takes the moment out through them. Everything follows from that. The legs have to pass
#    UNDER a pallet, so they are 190 mm tall. The forks have to clear the legs, so the lowest the forks
#    ever come is 260 mm — this machine cannot pick a pallet up off bare floor and is not supposed to; it
#    takes them off a stand, off the deck carrier, off a rack.
#
#    The mast is two stages and both of them are telescopes, authored the way the jacks on machine one
#    are: the inner mast nests on the front face of the outer and the carriage nests on the front face of
#    the inner, each still overlapping the member below it by more than half a metre at full travel. A
#    free lift drawn as a plate sliding up a rail it eventually leaves behind is a carriage that exits the
#    top of its own truck on frame sixty.

LegTop = 0.1900      # top of the outrigger legs: the height a pallet has to clear to be straddled
ForkLow = 0.2900     # underside of the fork blades at rest, which is as low as they go
BodyTop = 0.7000     # top of the power unit at the back
MastTop = 1.3000     # top of the fixed outer mast
Stage = 0.5000       # travel of each of the two mast stages, so a metre of lift in total


def RoadWheel(Target, Caption, Link, Centre, Radius, Width, Top, Cheek=0.028, Gap=0.005, Cover=2.6,
              Dip=0.50):
    """📝 A wheel in a FORK: two cheeks rising to `Top`, an axle through both and the tyre turning between
       them.

       One bracket beside a wheel is the quickest way to draw a cart that passes the auditor and that the
       eye rejects anyway, so every wheel here that is not a castor gets both cheeks. `Top` is given
       rather than a drop, because what the cheeks have to reach is the underside of the member they hang
       from — the leg, the steer head — and that is known before the wheel is. `Cover` and `Dip` say
       how much of the tyre the plates hide: a cheek that reaches past the tread turns a wheel into a
       block, and a machine with four of them reads as furniture."""
    Lane = Width * 0.5 + Gap
    Low = Centre[2] - Dip * Radius
    assert Top > Low + 0.030, 'a cheek %.0f mm deep is a washer' % ((Top - Low) * 1000.0)
    for Index, Side in enumerate((-1.0, 1.0)):
        Slab(Target, '%s.Cheek%d' % (Caption, Index + 1), Dark,
             (Centre[0], Centre[1] + Side * (Lane + 0.5 * Cheek), 0.5 * (Low + Top)),
             Cover * Radius, Cheek, Top - Low, 0.020)
    Shaft(Target, '%s.Axle' % Caption, 'BrushedSteel',
          (Centre[0], Centre[1] - Lane - Cheek - 0.010, Centre[2]), (0.0, 1.0, 0.0), 0.016,
          2.0 * (Lane + Cheek + 0.010))
    with Target.On(Link):
        Barrel(Target, Caption, Tread, Centre, (0.0, 1.0, 0.0), Radius, Width, Radius * 0.42)
        Barrel(Target, '%s.Hub' % Caption, 'SatinAluminium', Centre, (0.0, 1.0, 0.0), Radius * 0.42 + Slip,
               2.0 * Lane, 0.016 + Slip, Segments=22)


def BuildForkStackerAgv():
    """📝 A driverless straddle stacker: outrigger legs under the load, forks over the legs and a two-stage
       mast that takes a 1200 x 800 pallet a metre up."""
    Kit = Part(
        'ForkStackerAgv',
        'Fork Stacker AGV',
        'Driverless straddle stacker · 2630 x 800 mm · outrigger legs on forked load wheels · steered '
        'drive wheel under the power unit · two-stage mast lifting a 1200 x 800 pallet one metre · '
        'scanners at the leg tips, status band, beacon and rear charge shoes',
        'An orange driverless fork truck with two long legs along the floor, a tall twin-rail mast at the '
        'front and a wooden pallet carried on its forks.')

    Lift_ = Kit.Parameter('Fork.Lift', Stage, 0.000, Stage, 'free lift of the carriage up the inner mast')
    Draw = Kit.Parameter('Mast.Stage', Stage, 0.000, Stage, 'how far the inner mast draws out of the outer')
    Turn_ = Kit.Parameter('Steer.Angle', 55.0, 0.0, 95.0, 'how far the drive wheel steers in the clip')
    Run = Kit.Parameter('Truck.Travel', 1.200, 0.400, 1.800, 'how far down the aisle the truck drives')

    Pin, Wheel, Lane = (-0.880, 0.0, 0.075), (1.260, 0.300, 0.055), 0.300
    Kit.Joint('Travel', (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), Kind='Prismatic',
              Limits=(-Run.Current, Run.Current), Note='the truck running down the aisle')
    Kit.Joint('Steer', (Pin[0], 0.0, 0.240), (0.0, 0.0, 1.0), 'Travel', 'Revolute',
              (-Turn_.Current, Turn_.Current), 'the drive wheel steering under the power unit')
    Kit.Joint('Drive', Pin, (0.0, 1.0, 0.0), 'Steer', 'Revolute', (-Spin, Spin), 'drive wheel rotation')
    for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
        Kit.Joint('Load%s' % Side, (Wheel[0], Sign * Wheel[1], Wheel[2]), (0.0, 1.0, 0.0), 'Travel',
                  'Revolute', (-Spin, Spin), 'load wheel rotation')
    Kit.Joint('Stage', (0.185, 0.0, 0.260), (0.0, 0.0, 1.0), 'Travel', 'Prismatic', (0.0, Draw.Current),
              'the inner mast drawing out of the outer')
    Kit.Joint('Lift', (0.265, 0.0, ForkLow), (0.0, 0.0, 1.0), 'Stage', 'Prismatic', (0.0, Lift_.Current),
              'the carriage running up the inner mast')

    with Kit.On('Travel'):
        #-- the power unit at the back: battery under the pan, controller and drive above it -------------
        Kit.Profile('Body', Body, FloorFrame((-0.540, 0.0, 0.240)), RoundedRectangle(1.120, 0.760, 0.080),
                    BodyTop - 0.240, ArcSegments=6)
        Kit.Profile('Body.Hood', Dark, FloorFrame((-0.540, 0.0, BodyTop)),
                    RoundedRectangle(1.080, 0.720, 0.070), 0.030, ArcSegments=6)
        Slab(Kit, 'Body.Pack', Dark, (-0.380, 0.0, 0.170), 0.600, 0.620, 0.140, 0.020)
        StatusBand(Kit, 'Body.Band', (-0.540, 0.0, 0.650), 1.132, 0.772, 0.024, 0.021, 0.084)
        Slab(Kit, 'Body.Screen', 'ScreenPanel', (-1.102, 0.0, 0.530), 0.014, 0.260, 0.150, 0.012)
        Barrel(Kit, 'Body.Stop', 'SignalRed', (-0.540, 0.300, 0.724), (0.0, 0.0, 1.0), 0.026, 0.026,
               Segments=16)
        Bumper(Kit, 'Bumper.Rear', (-1.100, 0.0, 0.290), (-1.0, 0.0, 0.0), 0.620, 0.090)
        ChargeShoe(Kit, 'Shoe', (-1.100, 0.0, 0.400), (-1.0, 0.0, 0.0), 0.090, 0.080)
        Mast(Kit, 'Beacon', (-0.540, -0.280, BodyTop + 0.030), 0.240)
        for Index, Sign in enumerate((-1.0, 1.0)):
            Chevrons(Kit, 'Body.Hazard%d' % (Index + 1), (-0.540, Sign * (0.380 - Bite), 0.330),
                     (1.0, 0.0, 0.0), (0.0, Sign, 0.0), 0.880, 0.110, 0.150, 0.010, 0.42)

        #-- the fixed mast: a cross member off the front of the chassis and two channels standing on it --
        Slab(Kit, 'Mast.Foot', Dark, (0.125, 0.0, 0.175), 0.210, 0.760, 0.130, 0.020)
        for Index, Sign in enumerate((-1.0, 1.0)):
            Slab(Kit, 'Mast.Rail%d' % (Index + 1), Dark, (0.080, Sign * Lane, 0.5 * (0.240 + MastTop)),
                 0.120, 0.110, MastTop - 0.240, 0.016)
        Slab(Kit, 'Mast.Tie', Dark, (0.080, 0.0, MastTop - 0.050), 0.120, 0.490, 0.100, 0.020)

        #-- the outrigger legs, and the forked load wheels under the far end of them --------------------
        for Side, Sign in (('Left', -1.0), ('Right', 1.0)):
            Reach = Sign * Lane
            Slab(Kit, 'Leg%s' % Side, Body, (0.760, Reach, 0.5 * (0.110 + LegTop)), 1.200, 0.130,
                 LegTop - 0.110, 0.016)
            Slab(Kit, 'Leg%s.Shoe' % Side, Dark, (1.400, Reach, 0.150), 0.080, 0.130, 0.080, 0.016)
            RoadWheel(Kit, 'Load%s' % Side, 'Load%s' % Side, (Wheel[0], Reach, Wheel[2]), Wheel[2], 0.060,
                      LegTop)
            LaserScanner(Kit, 'Scanner%s' % Side, (1.448, Reach, 0.150), (1.0, Sign * 0.4, 0.0), 0.070)

        Barrel(Kit, 'Steer.Race', 'MachinedAlloy', (Pin[0], 0.0, 0.218), (0.0, 0.0, 1.0), 0.130, 0.044,
               Segments=28)
        #-- 📝 the ram that raises the inner mast, authored like every other rise in this file: case
        #   on the fixed member, rod on the member that moves, still engaged at the top of the stroke.
        Jack(Kit, 'Lifter', (0.185, 0.0, 0.0), 0.240, Stage, 'Stage', 0.046, 0.032)
        Conduit(Kit, 'Dress', [(-0.320, 0.330, 0.745), (-0.060, 0.330, 0.745), (0.012, 0.330, 0.830),
                               (0.012, 0.330, 1.240)], 0.022, Rings=6)
        #-- 📝 Two knees from the mast back onto the hood. Everything this truck lifts is a
        #   cantilever hanging off the front face of the mast, and the corner that works against
        #   had nothing in it but the weld line between a slab and a rail.
        Knee(Kit, 'Mast.Knee', (0.020, 0.0, 0.730), (-1.0, 0.0, 0.0), (0.0, 0.0, 1.0), 0.240,
             0.300, 0.016, (-0.300, 0.300), Dark)
        Kit.Weld('Body*', 'Mast*', 'Leg*', 'Load*.Cheek*', 'Load*.Axle', 'Scanner*', 'Beacon*', 'Bumper*',
                 'Shoe*', 'Steer.Race', 'Lifter.Case', 'Dress*')

    with Kit.On('Steer'):
        Slab(Kit, 'Steer.Head', Dark, (Pin[0], 0.0, 0.174), 0.240, 0.240, 0.044, 0.016)
        RoadWheel(Kit, 'Drive', 'Drive', Pin, 0.075, 0.110, 0.152, 0.030, 0.006)
        Barrel(Kit, 'Steer.Motor', Dark, (Pin[0], 0.134, Pin[2]), (0.0, 1.0, 0.0), 0.055, 0.090,
               Segments=22)
        Kit.Weld('Steer.Head', 'Steer.Motor', 'Drive.Cheek*', 'Drive.Axle')

    with Kit.On('Stage'):
        #-- the inner mast, nested on the FRONT face of the outer and still in it at full draw ----------
        for Index, Sign in enumerate((-1.0, 1.0)):
            Slab(Kit, 'Inner.Rail%d' % (Index + 1), 'SatinAluminium', (0.185, Sign * Lane, 0.770),
                 0.090, 0.110, 1.020, 0.014)
        Slab(Kit, 'Inner.Tie', 'SatinAluminium', (0.185, 0.0, 1.230), 0.090, 0.490, 0.100, 0.016)
        Slab(Kit, 'Inner.Cap', 'SatinAluminium', (0.185, 0.0, 0.848), 0.090, 0.490, 0.060, 0.016)
        #-- 📝 The crown sheave, and the steel that carries it. A pulley drawn as a bare wheel
        #   floating over the top of a mast is the lift-chain equivalent of a rope with no drum:
        #   two cheeks lapping the mast rails, a pin through the pair, and the wheel bored to the
        #   pin. No chain is drawn over it — a telescoping rope needs a span of twice its own
        #   travel, and the crown stands 390 mm over a carriage with 500 mm of free lift.
        Barrel(Kit, 'Inner.Sheave', 'MachinedAlloy', (0.205, 0.0, 1.330), (0.0, 1.0, 0.0), 0.060,
               0.050, Bore=0.0124, Segments=22)
        for Index, Lane in enumerate((-0.045, 0.045)):
            Slab(Kit, 'Inner.Cheek%d' % (Index + 1), Dark, (0.185, Lane, 1.300), 0.090, 0.014,
                 0.180, 0.010)
        Shaft(Kit, 'Inner.Pin', 'BrushedSteel', (0.205, -0.075, 1.330), (0.0, 1.0, 0.0), 0.012,
              0.150, Segments=16)
        Kit.Weld('Inner.*')

    with Kit.On('Lift'):
        #-- the carriage and the forks: the only things on this truck that touch the load ---------------
        Slab(Kit, 'Carriage', Dark, (0.265, 0.0, 0.480), 0.070, 0.620, 0.380, 0.024)
        Slab(Kit, 'Carriage.Bar', 'MachinedAlloy', (0.330, 0.0, 0.640), 0.060, 0.640, 0.060, 0.016)
        for Index, Sign in enumerate((-1.0, 1.0)):
            Slab(Kit, 'Fork%d.Shank' % (Index + 1), 'BrushedSteel', (0.324, Sign * 0.175, 0.470),
                 0.048, 0.120, 0.360, 0.012)
            Slab(Kit, 'Fork%d' % (Index + 1), 'BrushedSteel', (0.890, Sign * 0.175, ForkLow + 0.020),
                 1.180, 0.120, 0.040, 0.008)
        for Index, Sign in enumerate((-1.0, 1.0)):
            Slab(Kit, 'Carriage.Back%d' % (Index + 1), Dark, (0.318, Sign * 0.200, 0.805), 0.036,
                 0.080, 0.270, 0.012)
        Slab(Kit, 'Carriage.Back3', Dark, (0.318, 0.0, 0.910), 0.036, 0.560, 0.060, 0.012)
        Kit.Weld('Carriage*', 'Fork*')
        #-- 📝 the blades run in the gaps BETWEEN the pallet's bearer lanes, so what they lift is the
        #   underside of the deck boards: blade top = Pallet centre + 0.050 is the whole seating.
        Pallet(Kit, 'Pallet', (0.950, 0.0, ForkLow - 0.010))
        Kit.Weld('Pallet.*')
        Slab(Kit, 'Load1', 'ContainerBlue', (0.950, 0.0, ForkLow + 0.212), 0.900, 0.700, 0.300, 0.016)
        Slab(Kit, 'Load2', 'ContainerBlue', (0.930, 0.0, ForkLow + 0.492), 0.800, 0.620, 0.260, 0.016)
        Kit.Weld('Load1', 'Load2')

    Pick = Kit.Motion('Pallet Lift', 16.0, True, 'the free lift first, then the whole inner mast behind it')
    Pick.Track('Lift', [(0.0, 0.0), (3.2, Stage), (10.4, Stage), (13.6, 0.0), (16.0, 0.0)])
    Pick.Track('Stage', [(0.0, 0.0), (3.6, 0.0), (6.4, Stage), (9.6, Stage), (12.4, 0.0), (16.0, 0.0)])

    Turns = Run.Current / (math.pi * 0.075) * 360.0
    Aisle = Kit.Motion('Aisle Run', 20.0, True, 'carry the pallet down the aisle, steer round and come back')
    Aisle.Track('Travel', [(0.0, -Run.Current), (8.0, Run.Current), (10.0, Run.Current),
                           (18.0, -Run.Current), (20.0, -Run.Current)])
    for Turning in ('Drive', 'LoadLeft', 'LoadRight'):
        Aisle.Track(Turning, [(0.0, 0.0), (8.0, Turns), (10.0, Turns), (18.0, 0.0), (20.0, 0.0)])
    Aisle.Track('Steer', [(0.0, 0.0), (7.0, 0.0), (9.0, Turn_.Current), (11.0, 0.0), (20.0, 0.0)])
    Aisle.Track('Lift', [(0.0, 0.0), (2.0, 0.300), (16.0, 0.300), (19.0, 0.0), (20.0, 0.0)])

    Kit.Note('Fork.Lift is the free lift on the carriage; Mast.Stage is the inner mast behind it.')
    Kit.Note('The legs straddle the load, so the forks never come lower than 260 mm: this truck takes '
             'pallets off a stand, not off bare floor.')
    return Kit


#-----------------------------------------------------------------------------------------------------------------------
#                                                 4 · HEAVY TRANSPORTER
#-----------------------------------------------------------------------------------------------------------------------
# 📝 The big one: a six-tonne platform transporter that moves a machine base, a die set or a coil from the
#    press line to the crane bay. It has no front. Four independently steered pods means it can drive
#    along its own length, crab sideways under a load, or turn about a point in the middle of the deck,
#    and that is the entire reason this machine exists — a transporter that needs room to swing is a
#    transporter that cannot work in an aisle.
#
#    Two things follow from the pods and both of them shape the model. Every pod needs a clear circle to
#    steer in, so the frame sits ABOVE them on a slewing race rather than around them, and nothing may
#    hang into that circle. And a steered pod is a wheel in a fork on a turntable, so it is three links
#    deep — chassis, pod, wheel — which is one more than anything else in the kit and exactly why the
#    wheel helper takes the link it spins on as an argument.

PodDrop = 0.3300     # underside of the frame: the top of every pod fork
RaceTop = 0.4300     # top of the slewing races, which is where the frame lands
FrameTop = 0.5300    # top of the chassis frame
DeckLow = 0.6920     # underside of the load deck at rest, standing on four jacks
Jacked = 0.1000      # how far the deck jacks up off the frame


def SteerPod(Kit, Index, Station, Lane, Radius=0.150, Width=0.140):
    """📝 One corner of the transporter: a slewing race on the chassis, a fork hanging under it on its own
       link and the tyre turning in the fork on a third.

       The race is drawn on the CHASSIS and the head on the pod, flush face to face, because that is the
       joint — two plates sharing a face that slide round each other is what a slewing ring looks like
       when you are not modelling the ball track."""
    Centre = (Station, Lane, Radius)
    Barrel(Kit, 'Pod%d.Race' % Index, 'MachinedAlloy', (Station, Lane, 0.5 * (PodDrop + 0.050 + RaceTop)),
           (0.0, 0.0, 1.0), 0.170, RaceTop - PodDrop - 0.050, Segments=28)
    with Kit.On('Pod%dSteer' % Index):
        Slab(Kit, 'Pod%d.Head' % Index, Dark, (Station, Lane, PodDrop + 0.025), 0.420, 0.300, 0.050, 0.018)
        RoadWheel(Kit, 'Pod%d' % Index, 'Pod%dWheel' % Index, Centre, Radius, Width, PodDrop, 0.030,
                  0.008, 1.80, 0.25)
        Barrel(Kit, 'Pod%d.Motor' % Index, Dark, (Station, Lane + 0.153, Radius), (0.0, 1.0, 0.0), 0.075,
               0.090, Segments=22)
        Kit.Weld('Pod%d.Head' % Index, 'Pod%d.Cheek*' % Index, 'Pod%d.Axle' % Index,
                 'Pod%d.Motor' % Index)


def BuildHeavyTransporterAgv():
    """📝 A four-pod heavy platform transporter: 2.4 x 1.6 m of deck on four steered drive pods, jacking
       100 mm to take a load off its stands."""
    Kit = Part(
        'HeavyTransporterAgv',
        'Heavy Platform Transporter AGV',
        'Omnidirectional heavy transporter · 2400 x 1600 mm deck · four independently steered drive pods '
        'on slewing races · deck jacks 100 mm on four posts · lashing eyes, diagonal scanners, status '
        'band, beacon and charge shoes · carries a six-tonne machine base',
        'A low orange four-wheeled factory transporter with a large flat deck carrying a heavy steel '
        'machine base, each corner wheel turned sideways on its own steering pod.')

    Crab = Kit.Parameter('Pod.Steer', 90.0, 0.0, 95.0, 'how far the pods swing round in the crab clip')
    Hoist_ = Kit.Parameter('Deck.Jack', Jacked, 0.000, Jacked, 'how far the deck lifts off the frame')
    Shift = Kit.Parameter('Deck.Travel', 0.900, 0.300, 1.400, 'how far the transporter crabs sideways')
    Stations, Lanes = (-0.840, 0.840), (-0.560, 0.560)

    Kit.Joint('Travel', (0.0, 0.0, 0.0), (0.0, 1.0, 0.0), Kind='Prismatic',
              Limits=(-Shift.Current, Shift.Current), Note='the transporter crabbing across the bay')
    Kit.Joint('Deck', (0.0, 0.0, DeckLow), (0.0, 0.0, 1.0), 'Travel', 'Prismatic', (0.0, Hoist_.Current),
              'the deck jacking up off the frame to take the load')
    Index = 0
    for Station in Stations:
        for Lane in Lanes:
            Index += 1
            Kit.Joint('Pod%dSteer' % Index, (Station, Lane, RaceTop), (0.0, 0.0, 1.0), 'Travel', 'Revolute',
                      (-Crab.Current, Crab.Current), 'pod %d steering on its race' % Index)
            Kit.Joint('Pod%dWheel' % Index, (Station, Lane, 0.150), (0.0, 1.0, 0.0), 'Pod%dSteer' % Index,
                      'Revolute', (-Spin, Spin), 'pod %d wheel rotation' % Index)

    with Kit.On('Travel'):
        #-- the chassis: a welded rectangle sitting on the four races, and nothing inside the circles ---
        for Index, Lane in enumerate(Lanes):
            Slab(Kit, 'Frame.Rail%d' % (Index + 1), Body, (0.0, Lane, 0.5 * (RaceTop + FrameTop)), 2.400,
                 0.180, FrameTop - RaceTop, 0.016)
        for Index, Station in enumerate((-1.140, -0.840, 0.840, 1.140)):
            Slab(Kit, 'Frame.Cross%d' % (Index + 1), Body, (Station, 0.0, 0.5 * (RaceTop + FrameTop)),
                 0.120, 1.300, FrameTop - RaceTop, 0.016)
        StatusBand(Kit, 'Frame.Band', (0.0, 0.0, 0.480), 2.412, 1.312, 0.024, 0.021, 0.084)
        for Index, Sign in enumerate((-1.0, 1.0)):
            Chevrons(Kit, 'Frame.Hazard%d' % (Index + 1), (0.0, Sign * (0.650 - Bite), 0.480),
                     (1.0, 0.0, 0.0), (0.0, Sign, 0.0), 2.200, 0.070, 0.280, 0.010, 0.42)
            Bumper(Kit, 'Bumper%d' % (Index + 1), (Sign * 1.200, 0.0, 0.480), (Sign, 0.0, 0.0), 1.000,
                   0.080)
            LaserScanner(Kit, 'Scanner%d' % (Index + 1), (Sign * 1.206, -Sign * 0.560, 0.470),
                         (Sign, -Sign * 0.35, 0.0), 0.090)
            ChargeShoe(Kit, 'Shoe%d' % (Index + 1), (Sign * 1.200, Sign * 0.330, 0.480), (Sign, 0.0, 0.0),
                       0.090, 0.070)
        for Index, Station in enumerate(Stations):
            for Place, Lane in enumerate(Lanes):
                SteerPod(Kit, 2 * Index + Place + 1, Station, Lane)
                Jack(Kit, 'Jack%d' % (2 * Index + Place + 1), (Station, Lane, 0.0), FrameTop, Jacked,
                     'Deck', 0.046, 0.032)
        #-- 📝 Four corner plates laid over the frame, lapping the rail and the cross member alike.
        #   A ladder frame mitred corner to corner is a drawing; the plate across the corner is
        #   how one gets built, and on this machine it is visible from any low angle through the
        #   160 mm gap under the deck.
        for Index, (Along, Lane) in enumerate(((-1.200, -0.650), (-1.200, 0.650), (1.200, -0.650),
                                               (1.200, 0.650))):
            Knee(Kit, 'Frame.Corner%d' % (Index + 1), (Along, Lane, FrameTop),
                 (1.0 if Along < 0.0 else -1.0, 0.0, 0.0), (0.0, 1.0 if Lane < 0.0 else -1.0, 0.0),
                 0.340, 0.340, 0.012, (0.0,), Dark)
        Kit.Weld('Frame*', 'Pod*.Race', 'Jack*.Case', 'Scanner*', 'Bumper*', 'Shoe*')

    with Kit.On('Deck'):
        #-- the deck, the lashing eyes round its edge and the load they are there for ------------------
        Kit.Profile('Deck', Body, FloorFrame((0.0, 0.0, DeckLow)), RoundedRectangle(2.400, 1.600, 0.060),
                    0.060, ArcSegments=6)
        Kit.Profile('Deck.Tread', 'GalvanisedSteel', FloorFrame((0.0, 0.0, DeckLow + 0.060)),
                    RoundedRectangle(2.360, 1.560, 0.056), 0.014,
                    Inner=RoundedRectangle(2.200, 1.400, 0.044), ArcSegments=6)
        for Index, Station in enumerate((-1.140, 0.0, 1.140)):
            for Place, Lane in enumerate((-0.740, 0.740)):
                Kit.Cylinder('Deck.Eye%d' % (2 * Index + Place + 1), 'ForgedSteel',
                             FloorFrame((Station, Lane, DeckLow + 0.060)), 0.034, 0.030, Inner=0.020,
                             Segments=16)
        #-- 📝 the beacon goes up on a long stalk, not a stub: on a transporter the load is taller
        #   than anything on the chassis, and a lamp below the top of the load warns nobody.
        Mast(Kit, 'Beacon', (-1.160, -0.400, DeckLow + 0.060), 0.620)
        Knee(Kit, 'Beacon.Knee', (-1.160, -0.445, 0.802), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0), 0.052,
             0.090, 0.008, (-0.014, 0.014), Dark)
        Kit.Weld('Deck*', 'Jack*.Rod', 'Beacon*')

        #-- 📝 the bearers stand ON the deck plate, not on the chequer ring: the ring has a hole in the
        #   middle of it and a load floated 7 mm over that hole is three solids adrift of the machine.
        Slab(Kit, 'Load.Bearer1', 'Plywood', (0.0, -0.420, DeckLow + 0.107), 1.700, 0.140, 0.094, 0.006)
        Slab(Kit, 'Load.Bearer2', 'Plywood', (0.0, 0.420, DeckLow + 0.107), 1.700, 0.140, 0.094, 0.006)
        Slab(Kit, 'Load', 'WeatheredSteel', (0.0, 0.0, DeckLow + 0.414), 1.620, 1.080, 0.520, 0.020)
        Slab(Kit, 'Load.Plate', 'MachinedAlloy', (0.0, 0.0, DeckLow + 0.694), 1.480, 0.940, 0.040,
             0.012)
        for Index, Station in enumerate((-0.560, 0.560)):
            for Place, Lane in enumerate((-0.320, 0.320)):
                Kit.Cylinder('Load.Boss%d' % (2 * Index + Place + 1), 'MachinedAlloy',
                             FloorFrame((Station, Lane, DeckLow + 0.714)), 0.070, 0.056, Segments=20)
        Kit.Weld('Load', 'Load.*')

    Lift_ = Kit.Motion('Deck Jack', 12.0, True, 'the deck jacking the load off its stands and back down')
    Lift_.Track('Deck', [(0.0, 0.0), (3.0, Jacked), (8.0, Jacked), (11.0, 0.0), (12.0, 0.0)])

    Turns = Shift.Current / (math.pi * 0.150) * 360.0
    Walk = Kit.Motion('Crab Walk', 18.0, True, 'all four pods round to 90 degrees, then straight sideways')
    Walk.Track('Deck', [(0.0, 0.0), (1.5, Jacked), (16.0, Jacked), (17.5, 0.0), (18.0, 0.0)])
    for Index in range(1, 5):
        Walk.Track('Pod%dSteer' % Index, [(0.0, 0.0), (3.0, Crab.Current), (14.0, Crab.Current),
                                          (17.0, 0.0), (18.0, 0.0)])
        Walk.Track('Pod%dWheel' % Index, [(0.0, 0.0), (4.0, 0.0), (8.0, Turns), (10.0, Turns),
                                          (14.0, 0.0), (18.0, 0.0)])
    Walk.Track('Travel', [(0.0, -Shift.Current), (4.0, -Shift.Current), (8.0, Shift.Current),
                          (10.0, Shift.Current), (14.0, -Shift.Current), (18.0, -Shift.Current)])

    Kit.Note('Four steered pods: this machine has no front, and the clips are read in deck coordinates.')
    Kit.Note('The frame sits on the races rather than round the pods, so every pod keeps a clear circle.')
    return Kit

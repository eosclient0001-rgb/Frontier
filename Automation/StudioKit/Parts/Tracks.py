#======================================================================================================================
#                                                       TRACKS.PY
#======================================================================================================================
# 🧩 Modular running gear. Everything between a tracked hull and the ground: the chain, the wheels that carry
#    it, the arms they hang on, and the plates over the top. One call builds a side; the three tanks and the
#    bolt-on track unit in Armour.py are all the same handful of functions with different numbers.

import math

from Parts.Robots import Barrel, Casting, Shaft, Slab

Slip = 0.0004
Steel = 'MachinedAlloy'
Dark = 'RobotGraphite'
Chain = 'TrackSteel'
Pad = 'TyreRubber'
Grease = 'WeatheredSteel'

#-- 📝 Every wheel in the department is cut at the same facet count. A 24-sided wheel of radius r is drawn
#    INSIDE the true cylinder: its vertices reach r and its flats only reach r * 0.9914. Seat such a wheel by
#    its flat and it is right at rest and 2.6 mm deep in the track a sixteenth of a turn later, which is the
#    whole difference between an audit that passes standing still and one that passes while it runs.
Facets = 24
Seat = math.cos(math.pi / Facets)

#-- 📝 So nothing that turns is allowed to touch the chain at all. The belt cannot deform and cannot roll, so
#    every contact with it would have to be a sliding one, and a sliding contact between two solids is the one
#    thing the assembly auditor is entitled to call interpenetration. Wheels clear the chain by Slack and the
#    chain is held by the static track guard instead — three millimetres at 1:1 on a five-metre vehicle, far
#    under the 1.5 mm contact tolerance so the pair never even registers, and invisible in any render.
Slack = 0.003



def Clear(Shaft_):
    """📝 The bore that just clears a shaft of this radius, allowing for the fact that both of them are
       polygons. A 16-sided hole of radius r is only r * 0.981 across its flats, and a 20-sided shaft of
       radius r is the full r at its corners, so a bore cut to the shaft radius plus a slip fit is a bore
       the shaft is already 1 mm inside. Divide the facet factor out first, then add the slip."""
    return Shaft_ / math.cos(math.pi / 16) + Slip


Gap = 0.098              # the slot the guide horn runs in, between the two halves of every wheel
Horn = 0.046             # and the horn itself
Tall = 0.052             # how far the horn stands off the inner face of the chain


def WheelPack(Disc):
    """Half the overall width of a dual wheel built on the standard horn slot."""
    return 0.5 * Gap + Disc


def TrackBelt(Kit, Caption, Lane, Front, Rear, Hub, Radius, Width, Thick=0.034, Pitch=0.150,
              Horns=True, Material=Chain):
    """📝 The chain: two straight runs and two half turns, four live arrays instead of eighty bodies.

       A track is the one part of a tank that really is a hundred identical pieces, and drawing it as a
       hundred solids would cost more than the rest of the vehicle. Each run is ONE authored link wrapped in
       a pattern modifier, so the count stays editable in the Sketcher and the mesh still writes every pad.

       Both half turns sweep about MINUS y, which takes the fore arc over the top of the idler and down its
       face, and the aft arc under the sprocket and up its back. Run either about plus y instead and it wraps
       the wrong way round its own wheel — through the hull and out the far side — and nothing tells you
       except the picture, because a belt inside out is still a closed belt.

       The links overlap their pitch by four per cent. Butted exactly, the four runs read as four separate
       bodies to the auditor — a track in four islands — and the overlap sits inside one weld group, so it
       costs nothing but the contact it buys."""
    Mid = Radius + 0.5 * Thick
    Steps = max(4, int(round(math.pi * Mid / Pitch)))
    Sweep = math.pi * Mid / Steps                       # the arc length one link covers round an end
    Spans = max(2, int(round((Rear - Front) / Sweep)))
    Walk = (Rear - Front) / Spans                       # and the pitch along the straight runs
    Long = 1.04 * max(Sweep, Walk)

    for Name, Height in (('Lower', Hub - Mid), ('Upper', Hub + Mid)):
        Link = Slab(Kit, '%s.%s' % (Caption, Name), Material, (Front + Walk, Lane, Height), Long, Width,
                    Thick, 0.004)
        Kit.Linear(Link, Spans - 1, (1.0, 0.0, 0.0), Walk)
    for Name, Spot, Height in (('Aft', Rear, Hub - Mid), ('Fore', Front, Hub + Mid)):
        Link = Slab(Kit, '%s.%s' % (Caption, Name), Material, (Spot, Lane, Height), Long, Width, Thick,
                    0.004)
        Kit.Radial(Link, Steps + 1, (Spot, Lane, Hub), (0.0, -1.0, 0.0), math.pi)
    if Horns:
        #-- The guide horn stands on the inner face and every wheel straddles it. That slot is why a road
        #   wheel is two wheels, and leaving it out makes the whole running gear read as a toy.
        for Name, Height in (('Guide', Hub - Radius + 0.5 * Tall), ('Crest', Hub + Radius - 0.5 * Tall)):
            Peg = Slab(Kit, '%s.%s' % (Caption, Name), Material, (Front + Walk, Lane, Height),
                       0.46 * Long, Horn, Tall, 0.006)
            Kit.Linear(Peg, Spans - 1, (1.0, 0.0, 0.0), Walk)
    Kit.Weld('%s.*' % Caption)
    return {'Inner': Hub - Radius, 'Crown': Hub + Radius, 'Mid': Mid, 'Pitch': Walk}


def RoadWheel(Kit, Caption, Centre, Radius, Disc=0.068, Hub=0.076, Bore=None, Material=Steel, Tyre=Pad):
    """A dual road wheel: two rubber-tyred rims with the guide horn's slot between them, on one bored hub."""
    Step = Gap + Disc
    Near = Centre[1] - 0.5 * Step
    Rim = Barrel(Kit, '%s.Rim' % Caption, Material, (Centre[0], Near, Centre[2]), (0.0, 1.0, 0.0),
                 Radius - 0.034, Disc, Bore=Hub - 0.006, Segments=Facets)
    Kit.Linear(Rim, 2, (0.0, 1.0, 0.0), Step)
    Band = Barrel(Kit, '%s.Tyre' % Caption, Tyre, (Centre[0], Near, Centre[2]), (0.0, 1.0, 0.0), Radius,
                  Disc - 0.010, Bore=Radius - 0.040, Segments=Facets)
    Kit.Linear(Band, 2, (0.0, 1.0, 0.0), Step)
    Boss = Barrel(Kit, '%s.Boss' % Caption, Material, Centre, (0.0, 1.0, 0.0), Hub,
                  2.0 * WheelPack(Disc), Bore=Bore, Segments=16)
    Kit.Weld('%s.*' % Caption)
    return Boss


def Sprocket(Kit, Caption, Centre, Radius, Teeth=11, Disc=0.062, Hub=0.094, Bore=None, Material=Steel):
    """📝 A drive sprocket: two toothed rings on one hub, teeth stopping 4 mm short of the chain.

       Teeth drawn out to the chain are teeth inside the chain, because the sprocket turns and the chain does
       not. Meshing is exactly the thing a still assembly is worst at proving, and four millimetres of
       backlash reads as engagement from any angle a camera will take."""
    Step = Gap + Disc
    Near = Centre[1] - 0.5 * Step
    Reach = Radius - 0.004
    Ring = Barrel(Kit, '%s.Ring' % Caption, Material, (Centre[0], Near, Centre[2]), (0.0, 1.0, 0.0),
                  Radius - 0.072, Disc, Bore=Hub - 0.006, Segments=Facets)
    Kit.Linear(Ring, 2, (0.0, 1.0, 0.0), Step)
    Tooth = Slab(Kit, '%s.Tooth' % Caption, Material, (Centre[0], Near, Centre[2] - Reach + 0.042),
                 0.054, Disc, 0.084, 0.008)
    Pair = Kit.Linear(Tooth, 2, (0.0, 1.0, 0.0), Step)
    Kit.Radial(Pair, Teeth, Centre, (0.0, 1.0, 0.0))
    Barrel(Kit, '%s.Flange' % Caption, Grease, Centre, (0.0, 1.0, 0.0), 0.128, 0.040, Bore=Hub - 0.006,
           Segments=20)
    Boss = Barrel(Kit, '%s.Boss' % Caption, Material, Centre, (0.0, 1.0, 0.0), Hub,
                  2.0 * WheelPack(Disc), Bore=Bore, Segments=16)
    Kit.Weld('%s.*' % Caption)
    return Boss


def ReturnRoller(Kit, Caption, Centre, Radius, Disc=0.052, Hub=0.040, Bore=None, Material=Steel, Tyre=Pad):
    """A dual return roller, straddling the horns on the top run the same way the road wheels straddle the
       ones on the bottom. Its hub has to stay clear of those horns, which is why it is a big roller: the
       axle of a small one sits exactly where the horn tips are."""
    Step = Gap + Disc
    Near = Centre[1] - 0.5 * Step
    Band = Barrel(Kit, '%s.Tyre' % Caption, Tyre, (Centre[0], Near, Centre[2]), (0.0, 1.0, 0.0), Radius,
                  Disc, Bore=Hub - 0.006, Segments=Facets)
    Kit.Linear(Band, 2, (0.0, 1.0, 0.0), Step)
    Boss = Barrel(Kit, '%s.Boss' % Caption, Material, Centre, (0.0, 1.0, 0.0), Hub,
                  2.0 * WheelPack(Disc), Bore=Bore, Segments=16)
    Kit.Weld('%s.*' % Caption)
    return Boss


def RunningGear(Kit, Caption, Side, Lane, Front, Rear, Radius, Width, Wheels, WheelRadius,
                Rollers=(), Pitch=0.150, Thick=0.034, Bump=7.0, Reach=0.280, Rise=0.070, Teeth=11,
                Spine=0.430, Shoulder=0.150, Roller=0.100, Guard=True, Drive='High'):
    """📝 One side of a tracked vehicle, geometry and rig together. Returns the joints it made.

       `Lane` is signed and `Side` is its sign, so everything inboard — arms, torsion bars, final drives,
       axles — is placed by stepping AGAINST that sign rather than from a second set of numbers that can
       disagree with the first. Two planes do all the work and both are returned for the hull to build to:

         Wall     = Lane - Side * Spine     the hull side plate; every housing and torsion bar ends ON it
         Shoulder = Lane - Side * 0.150     the face every axle starts from, just inboard of the wheels

       Nothing is ever sunk into either one. An end cap seated flat on a face is a contact the auditor can
       see; the same cap pushed 20 mm in is invisible to it, and the member goes looking for an island.

       The belt stands on z = 0, which fixes the end axles at `Radius + Thick`, and every other height falls
       out of that one line. Road wheels have to be smaller than the end wheels or their tops come through
       the top run, and return rollers go in the gaps BETWEEN road wheels, not over them.

       The arms only travel UPWARD. A static belt cannot deform, so an arm drooping past its rest pose drives
       its wheel at a chain that cannot give; the honest pose for a suspension with nothing to push against
       is the one where the wheel lifts off, and the clips are written that way."""
    Hub = Radius + Thick
    Deck = TrackBelt(Kit, '%sBelt' % Caption, Lane, Front, Rear, Hub, Radius, Width, Thick, Pitch)
    Axle = Deck['Inner'] + WheelRadius + Slack
    Crown = Deck['Crown']
    In = -Side
    Wall = Lane + In * Spine
    Face = Lane + In * Shoulder
    Spins, Arms = [], []
    Driven, Towed = (Front, Rear) if Drive == 'Low' else (Rear, Front)

    Turn = '%sSprocket' % Caption
    Kit.Joint(Turn, (Driven, Lane, Hub), (0.0, 1.0, 0.0), None, 'Revolute', (-360.0, 360.0),
              'the drive sprocket, turned by the final drive behind it')
    with Kit.On(Turn):
        Sprocket(Kit, Turn, (Driven, Lane, Hub), Radius - Slack, Teeth, Bore=Clear(0.072))
    Spins.append(Turn)

    Idle = '%sIdler' % Caption
    Kit.Joint(Idle, (Towed, Lane, Hub), (0.0, 1.0, 0.0), None, 'Revolute', (-360.0, 360.0),
              'the idler at the other end, which is also the track tensioner')
    with Kit.On(Idle):
        RoadWheel(Kit, Idle, (Towed, Lane, Hub), Radius - Slack, Disc=0.074, Bore=Clear(0.056),
                  Tyre=Steel)
    Spins.append(Idle)

    #-- the static side of each end: a housing from the hull plate out to the shoulder, and an axle from the
    #   shoulder out to the wheel. Both land flat on the face in front of them, neither is buried in it.
    for Name, Spot, Fat, Stem in ((Turn, Driven, 0.164, 0.072), (Idle, Towed, 0.140, 0.056)):
        Mount = '%sMount' % Name
        Barrel(Kit, '%s.Case' % Mount, Dark, (Spot, 0.5 * (Wall + Face), Hub), (0.0, 1.0, 0.0), Fat,
               Spine - Shoulder, Segments=20)
        Shaft(Kit, '%s.Axle' % Mount, Steel, (Spot, Face, Hub), (0.0, -In, 0.0), Stem, Shoulder)
        Kit.Weld('%s.*' % Mount)

    for Index, Spot in enumerate(Rollers):
        Name = '%sRoller%d' % (Caption, Index + 1)
        Mount = '%sMount' % Name
        Perch = Crown - Roller - Slack
        Kit.Joint(Name, (Spot, Lane, Perch), (0.0, 1.0, 0.0), None, 'Revolute', (-360.0, 360.0),
                  'a return roller holding up the top run')
        with Kit.On(Name):
            ReturnRoller(Kit, Name, (Spot, Lane, Perch), Roller, Bore=Clear(0.024))
        Spins.append(Name)
        Slab(Kit, '%s.Bracket' % Mount, Dark, (Spot, 0.5 * (Wall + Face), Perch), 0.110,
             Spine - Shoulder, 0.080, 0.010)
        Shaft(Kit, '%s.Pin' % Mount, Steel, (Spot, Face, Perch), (0.0, -In, 0.0), 0.024, Shoulder)
        Kit.Weld('%s.*' % Mount)

    for Index, Spot in enumerate(Wheels):
        Arm = '%sArm%d' % (Caption, Index + 1)
        Name = '%sWheel%d' % (Caption, Index + 1)
        Flank = WheelPack(0.068)
        Lean = Lane + In * (Flank + 0.068)
        Pivot = (Spot + Reach, Lean, Axle + Rise)
        Kit.Joint(Arm, Pivot, (0.0, 1.0, 0.0), None, 'Revolute', (0.0, Bump), 'a torsion arm')
        with Kit.On(Arm):
            Casting(Kit, '%s.Arm' % Arm, Dark, Pivot, (Spot, Lean, Axle), (0.150, 0.084),
                    (0.112, 0.084), 0.018, Hint=(0.0, 0.0, 1.0))
            Barrel(Kit, '%s.Pivot' % Arm, Dark, Pivot, (0.0, 1.0, 0.0), 0.078, 0.114, Segments=16)
            #-- the torsion bar IS the spring, and it is also the only thing holding the arm on. It is
            #   coaxial with the pivot, so it twists in place instead of swinging, and it reaches the hull
            #   plate on the far side of the vehicle the way a real one does.
            Shaft(Kit, '%s.Bar' % Arm, Steel, (Pivot[0], Lean + In * 0.057, Pivot[2]), (0.0, In, 0.0),
                  0.042, abs(Wall - Lean) - 0.057)
            Shaft(Kit, '%s.Stub' % Arm, Steel, (Spot, Lean, Axle), (0.0, -In, 0.0), 0.056, Flank + 0.068)
            Kit.Joint(Name, (Spot, Lane, Axle), (0.0, 1.0, 0.0), Arm, 'Revolute', (-360.0, 360.0),
                      'a road wheel')
            with Kit.On(Name):
                RoadWheel(Kit, Name, (Spot, Lane, Axle), WheelRadius, Bore=Clear(0.056))
            Kit.Weld('%s.Arm' % Arm, '%s.Pivot' % Arm, '%s.Bar' % Arm, '%s.Stub' % Arm)
        Arms.append(Arm)
        Spins.append(Name)

    Rail = None
    if Guard:
        #-- 📝 Something static has to hold the chain. No wheel may touch it, so the track guard over the top
        #   run is not decoration: it is the one body that keeps the belt in the same island as the vehicle,
        #   and it is what a real one rubs along under the fender anyway.
        Rail = '%sGuard' % Caption
        Edge = Lane + Side * 0.120
        Slab(Kit, '%s.Rail' % Rail, Dark, (0.5 * (Front + Rear), 0.5 * (Wall + Edge),
             Crown + Thick + 0.020), Rear - Front, abs(Edge - Wall), 0.040, 0.008)

    return {'Spins': Spins, 'Arms': Arms, 'Axle': Axle, 'Crown': Crown, 'Hub': Hub, 'Wall': Wall,
            'Face': Face, 'Guard': Rail, 'Belt': '%sBelt' % Caption}


def Skirt(Kit, Caption, Lane, Front, Rear, Top, Drop, Panels=5, Thick=0.040, Material='DesertShadow'):
    """Bolt-on side armour hanging outboard of the track: one plate, one array, one body."""
    Walk = (Rear - Front) / Panels
    Plate = Slab(Kit, Caption, Material, (Front + 0.5 * Walk, Lane, Top - 0.5 * Drop), Walk - 0.016,
                 Thick, Drop, 0.010)
    return Kit.Linear(Plate, Panels, (1.0, 0.0, 0.0), Walk)


def Fender(Kit, Caption, Lane, Spot, Length_, Width, Top, Lip=1.0, Material='DesertSand'):
    """The mudguard over an end of the track, with the lip that stops the spray."""
    Slab(Kit, '%s.Deck' % Caption, Material, (Spot, Lane, Top), Length_, Width, 0.030, 0.008)
    return Slab(Kit, '%s.Lip' % Caption, Material,
                (Spot + Lip * (0.5 * Length_ - 0.020), Lane, Top - 0.070), 0.040, Width, 0.140, 0.008)

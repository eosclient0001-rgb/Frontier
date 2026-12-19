#======================================================================================================================
#                                                       SHIPS.PY
#======================================================================================================================
# 🧩 Three oared ships of the ancient world, each standing in a timber cradle the way a hull stands in a
#    dry dock, because a round-bottomed vessel has no flat to put on a studio floor. Everything below the
#    sheer, and every oar, mast and rudder above it, comes out of Hulls.py.

import math

from Assembly import Part
from Parts.Robots import Barrel, Slab
from Parts.Hulls import (Amphora, BilgeAt, Bollard, BreadthAt, CargoBed, Cord, Cradle, DeckSole,
                         Iron, Mast,
                         Oak, OarBank, Outrigger, Plank, PlankedHull, Ram, Rigging, RopeCoil,
                         RowStroke, Shield, SheerStrake, SideRudder, SquareSail, StemPost, Thwart,
                         Wale, Yard)


#======================================================================================================================
#                                              PART 1 — VIKING LONGSHIP
#======================================================================================================================


def BuildVikingLongship():
    """📝 A sixteen-metre karvi: twelve oars a side on tholepins, one mast with a bellied square sail that
       hoists, a starboard steering oar on its own bearing, and shields along the rail.

       The hull is lofted through four waterlines rather than modelled plank by plank — a clinker shell of
       forty strakes is a lot of geometry to say one thing, and the thing it says is the sheer line, which
       the rail and the stem posts say better."""
    Kit = Part(
        'VikingLongship',
        'Viking Longship',
        'Norse karvi · 16.0 m hull, 3.60 m beam, 7.6 m to the truck · oak topsides over a tarred '
        'bottom, twelve oars a side on tholepins, hoisting yard with a bellied square sail, starboard '
        'side rudder with its tiller, shields on the rail · standing in a timber cradle',
        'A Viking longship in a studio on a timber cradle, oak planking over a black tarred bottom, '
        'high carved stem and stern posts, square sail hoisted, oars out, shields along the rail.')

    Stations = [(0.00, 0.075), (0.90, 0.520), (2.20, 0.980), (3.80, 1.380), (5.60, 1.660),
                (8.00, 1.800), (10.40, 1.680), (12.20, 1.400), (13.80, 1.000), (15.10, 0.540),
                (16.00, 0.075)]
    Keel, Water, Sheer = 0.780, 1.480, 2.150
    Rail = Sheer + 0.055
    Hull = PlankedHull(Kit, 'Hull', Stations, Keel, Water, Sheer)
    DeckSole(Kit, 'Hull', Stations, Sheer, 0.150)
    SheerStrake(Kit, 'Rail', Stations, Sheer, Lift=0.620)
    StemPost(Kit, 'Hull.Stem', 15.70, Keel + 0.300, Sheer, 1.150, 1.350, 0.085, Curl=0.420)
    StemPost(Kit, 'Hull.Post', 0.300, Keel + 0.300, Sheer, -1.050, 1.050, 0.085, Curl=0.340)

    #-- 📝 The head is carved, not sculpted: four blocks on the curl of the stem read as a beast at six
    #   metres, and nothing in this kit can do a beast at one.
    Head = (16.52, 0.0, Sheer + 1.330)
    Slab(Kit, 'Hull.Head.Jaw', Oak, (Head[0] + 0.110, 0.0, Head[2] - 0.040), 0.420, 0.170, 0.150, 0.02)
    Slab(Kit, 'Hull.Head.Crown', Oak, (Head[0] - 0.020, 0.0, Head[2] + 0.130), 0.300, 0.190, 0.220,
         0.03)
    Eye = Barrel(Kit, 'Hull.Head.Eye', Iron, (Head[0] + 0.020, 0.090, Head[2] + 0.150),
                 (0.0, 1.0, 0.0), 0.048, 0.040, Segments=12)
    Kit.Linear(Eye, 2, (0.0, -1.0, 0.0), 0.180)

    #-- benches ON the floorboards, not under them: a thwart at the historical height is a thwart
    #   nobody can see, because the sole it would be below is the sole the camera is looking at.
    for Index, Spot in enumerate((3.25, 5.05, 6.85, 9.55, 11.35, 13.15)):
        Thwart(Kit, 'Hull.Thwart%d' % (Index + 1), Spot, Stations, Sheer, -0.070, 0.120)

    #-- the rig: mast, yard on a halyard, sail, and four ropes that make the mast look held up
    #-- 📝 The shrouds land BELOW the yard's travel, not at the masthead. A rope running from the truck
    #   to the rail passes within 100 mm of the mast at the height a hoisted yard rides at, and a braced
    #   yard sweeps a 4.4 m disc through exactly that point — there is no brace angle that misses it.
    Step, Deck, Truck = (7.600, 0.0, 0.0), Sheer, Sheer + 4.800
    Mast(Kit, 'Mast', Step, Deck, Truck, 0.105)
    Low, High, Hounds = 5.100, 6.550, 4.700
    Yard(Kit, 'Yard', 'Halyard', 'Brace', None, Step, Low, High, 4.400, 0.072, 0.105, 58.0)
    SquareSail(Kit, 'Sail', 'Brace', Step, Low, 4.400, 2.150, 0.420)
    Kit.Weld('Yard.*', 'Sail.*')
    Rigging(Kit, 'Hull.Stay', (Step[0], 0.0, Hounds),
            [(14.80, 0.0, Sheer + 0.100), (1.30, 0.0, Sheer + 0.100),
             (6.900, 1.520, Sheer - 0.040), (6.900, -1.520, Sheer - 0.040)])

    #-- oars: twelve a side, and a steering oar on the starboard quarter
    Spots = [2.80 + 0.90 * Index for Index in range(12)]
    Port = OarBank(Kit, 'Port', Spots, Stations, 1.0, Rail, 2.900, 0.760, 0.030, Lift=0.620)
    Starboard = OarBank(Kit, 'Star', Spots, Stations, -1.0, Rail, 2.900, 0.760, 0.030, Lift=0.620)
    SideRudder(Kit, 'Hull.Helm', 'Helm', None, (2.300, -BreadthAt(Stations, 2.300), Sheer), -1.0,
               Rail, 1.850, 0.980)

    for Index, Spot in enumerate((3.25, 4.15, 5.05, 5.95, 9.55, 10.45, 11.35, 12.25)):
        for Side in (1.0, -1.0):
            Shield(Kit, 'Hull.Shield%d%s' % (Index + 1, 'P' if Side > 0 else 'S'),
                   (Spot, Side * (BreadthAt(Stations, Spot) + 0.030), Sheer - 0.330), Side)

    Bollard(Kit, 'Hull.Bitt1', 14.60, 0.420, Sheer)
    Bollard(Kit, 'Hull.Bitt2', 14.60, -0.420, Sheer)
    RopeCoil(Kit, 'Hull.Coil1', 13.80, 0.000, Sheer)
    RopeCoil(Kit, 'Hull.Coil2', 1.900, 0.520, Sheer)

    Cradle(Kit, 'Cradle', [(3.600, Hull['Sole']), (8.000, Hull['Sole']), (12.400, Hull['Sole'])],
           [(4.800, 1.270, 1.300, 1.0), (4.800, 1.270, 1.300, -1.0),
            (11.200, 1.240, 1.300, 1.0), (11.200, 1.240, 1.300, -1.0)])
    Kit.Weld('Hull.*', 'Rail', 'Mast.*', 'Cradle.*')

    Row = Kit.Motion('Row', 7.0, True, 'twenty-four oars pulling together')
    Make = Kit.Motion('Make Sail', 11.0, False, 'the yard hoisted to the masthead and braced round')
    About = Kit.Motion('Come About', 10.0, True, 'helm hard over, port oars backing water')
    RowStroke(Row, Port + Starboard, 15.0)
    Make.Track('Halyard', [(0.0, 0.0), (1.0, 0.0), (6.0, High - Low), (11.0, High - Low)])
    Make.Track('Brace', [(0.0, 0.0), (6.5, 0.0), (9.5, -34.0), (11.0, -34.0)])
    RowStroke(About, Port, 15.0, Back=True)
    RowStroke(About, Starboard, 15.0)
    About.Track('Helm', [(0.0, 0.0), (2.5, 32.0), (6.5, 32.0), (9.0, 0.0), (10.0, 0.0)])

    Kit.Note('The cradle is part of the part. A hull with no flat bottom cannot sit on the kit\'s floor '
             'plane by itself, and a ship propped on blocks is how anyone ever sees one out of the water.')
    return Kit


#======================================================================================================================
#                                                PART 2 — GREEK TRIREME
#======================================================================================================================


def BuildGreekTrireme():
    """📝 A three-banked oared warship with a bronze ram: thalamian oars through the lower wale, zygian
       through the middle one and thranite out on the outrigger, nine a side to a bank.

       A real trireme pulled twenty-seven to a bank and 170 oars would be nine hundred bodies of the same
       shape, so the count is cut and the stagger kept — three levels, each further outboard and further
       forward than the one below, which is the whole visual argument of the ship."""
    Kit = Part(
        'GreekTrireme',
        'Greek Trireme',
        'Three-banked Athenian warship · 32.0 m hull, 4.00 m beam, 9.8 m to the truck · bronze ram at '
        'the waterline, thalamian and zygian oars through the wales and thranite oars on the outrigger, '
        'nine a side to a bank, twin quarter rudders, hoisting yard with a square sail · in a cradle',
        'A Greek trireme in a studio on a timber cradle, bronze ram at the bow, three staggered banks of '
        'oars out along an outrigger, square sail on one mast, twin steering oars at the stern.')

    Stations = [(0.00, 0.060), (1.40, 0.380), (3.60, 0.820), (6.40, 1.260), (9.60, 1.620),
                (13.00, 1.880), (16.00, 2.000), (19.00, 1.940), (22.40, 1.740), (25.60, 1.400),
                (28.60, 0.900), (30.80, 0.420), (32.00, 0.060)]
    Keel, Water, Sheer = 0.820, 1.820, 2.560
    Rail = Sheer + 0.055
    Hull = PlankedHull(Kit, 'Hull', Stations, Keel, Water, Sheer)
    DeckSole(Kit, 'Hull', Stations, Sheer, 0.110)
    SheerStrake(Kit, 'Rail', Stations, Sheer, Lift=0.280)
    StemPost(Kit, 'Hull.Stem', 31.40, Keel + 0.400, Sheer, 0.760, 0.820, 0.090)
    StemPost(Kit, 'Hull.Post', 0.700, Keel + 0.400, Sheer, -1.250, 1.850, 0.090, Curl=0.620)
    Ram(Kit, 'Hull.Ram', 31.90, Keel + 0.200, Water + 0.120, 1.350)

    #-- 📝 The hypozomata: the tensioned cables that held a trireme's ends together. They run half sunk
    #   into the top strake, which is both how they were rove and how they get to touch anything — a
    #   rope laid flush on a lofted side is either hovering or swallowed whole.
    for Side in (1.0, -1.0):
        Wale(Kit, 'Hull.Hypozoma%s' % ('P' if Side > 0 else 'S'), Stations, Side, Sheer - 0.190,
             0.010, 2.200, 29.600, 0.060, Cord)

    #-- 📝 Three banks, each wale further out AND further up than the one below, and the oars of the
    #   three staggered along the hull so that no two share a station. The posts are threaded into the
    #   gaps between oars: a post on an oar's station is a post the loom of the bank below sweeps into.
    Spots = [8.20 + 1.60 * Index for Index in range(9)]
    Props = [9.20 + 1.60 * Index for Index in range(8)]
    Banks = []
    for Side in (1.0, -1.0):
        Tag = 'P' if Side > 0 else 'S'
        Outrigger(Kit, 'Hull.Low%s' % Tag, Stations, Side, 1.980, 0.280, 7.000, 22.200, 8, 0.080,
                  0.400, Stations_=Props)
        Outrigger(Kit, 'Hull.Mid%s' % Tag, Stations, Side, 2.300, 0.480, 7.000, 22.200, 8, 0.080,
                  0.520, Stations_=[Spot + 0.26 for Spot in Props])
        Outrigger(Kit, 'Hull.Top%s' % Tag, Stations, Side, 2.640, 0.780, 6.800, 22.400, 8, 0.090,
                  0.800, Stations_=[Spot - 0.26 for Spot in Props])
        Banks.append(OarBank(Kit, 'Low' + Tag, [Spot + 0.50 for Spot in Spots], Stations, Side,
                             2.040, 2.050, 0.620, -0.280, Dip=12.0, Swing=17.0, Inboard=0.08))
        Banks.append(OarBank(Kit, 'Mid' + Tag, [Spot + 0.25 for Spot in Spots], Stations, Side,
                             2.360, 2.450, 0.660, -0.480, Dip=17.0, Swing=17.0, Inboard=0.09))
        Banks.append(OarBank(Kit, 'Top' + Tag, Spots, Stations, Side, 2.700, 2.850, 0.700, -0.780,
                             Dip=22.0, Swing=17.0, Inboard=0.12))

    #-- the rig, and the twin quarter rudders a trireme steered with
    Step, Deck, Truck = (17.600, 0.0, 0.0), Sheer, Sheer + 6.600
    Mast(Kit, 'Mast', Step, Deck, Truck, 0.115)
    Low, High, Hounds = 6.200, 8.300, 5.800
    Yard(Kit, 'Yard', 'Halyard', 'Brace', None, Step, Low, High, 7.600, 0.085, 0.115, 54.0)
    SquareSail(Kit, 'Sail', 'Brace', Step, Low, 7.600, 3.000, 0.520)
    Kit.Weld('Yard.*', 'Sail.*')
    Rigging(Kit, 'Hull.Stay', (Step[0], 0.0, Hounds),
            [(30.00, 0.0, Sheer + 0.120), (3.20, 0.0, Sheer + 0.120),
             (15.80, 1.960, Sheer - 0.060), (15.80, -1.960, Sheer - 0.060)])
    Helm = []
    for Side in (1.0, -1.0):
        Tag = 'P' if Side > 0 else 'S'
        Helm.append(SideRudder(Kit, 'Hull.Helm' + Tag, 'Helm' + Tag, None,
                               (3.400, Side * BreadthAt(Stations, 3.400), Sheer), Side, Rail, 1.700,
                               0.900, 1.080, 24.0))

    Bollard(Kit, 'Hull.Bitt1', 29.20, 0.460, Sheer)
    Bollard(Kit, 'Hull.Bitt2', 29.20, -0.460, Sheer)
    RopeCoil(Kit, 'Hull.Coil1', 27.60, 0.000, Sheer)
    RopeCoil(Kit, 'Hull.Coil2', 5.200, 0.560, Sheer)

    #-- 📝 Shore heads measured off the underbody, never guessed: the first four were set by eye at a
    #   plausible 1.36 m and stood 330 mm clear of the planking, propping nothing at all.
    Shores = []
    for Spot in (10.400, 21.600):
        Lane = BilgeAt(Stations, Spot, Keel, Water, 1.320) - 0.050
        Shores += [(Spot, Lane, 1.320, 1.0), (Spot, Lane, 1.320, -1.0)]
    Cradle(Kit, 'Cradle', [(7.200, Hull['Sole']), (16.000, Hull['Sole']), (24.800, Hull['Sole'])],
           Shores)
    Kit.Weld('Hull.*', 'Rail', 'Mast.*', 'Cradle.*')

    Every = [Name for Bank in Banks for Name in Bank]
    Cruise = Kit.Motion('Cruising Stroke', 8.0, True, 'all three banks pulling at cruising rate')
    Ramming = Kit.Motion('Ramming Speed', 4.4, True, 'the same stroke at twice the rate')
    Sail = Kit.Motion('Make Sail', 12.0, False, 'yard hoisted and braced, oars laid in')
    #-- 📝 Ramming speed pulls to 16 degrees and the pins stop at 17. A clip that oversteers its own
    #   joint is not a collision the assembly auditor can see — it is the build gate that catches it.
    for Clip, Reach in ((Cruise, 13.0), (Ramming, 16.0)):
        #-- 📝 The banks are staggered a third of a stroke apart. Three banks pulling in unison is what a
        #   trireme never did: the looms of two levels would meet in the same water.
        for Index, Bank in enumerate(Banks):
            RowStroke(Clip, Bank, Reach, Hold=Clip.Duration * (Index % 3) / 9.0)
    Sail.Track('Halyard', [(0.0, 0.0), (1.5, 0.0), (7.0, High - Low), (12.0, High - Low)])
    Sail.Track('Brace', [(0.0, 0.0), (7.5, 0.0), (10.5, 26.0), (12.0, 26.0)])
    for Name in Helm:
        Sail.Track(Name, [(0.0, 0.0), (4.0, 14.0), (9.0, -10.0), (12.0, 0.0)])

    Kit.Note('Nine oars a side to a bank, not twenty-seven. The ship is a sixth of a trireme\'s oar crew '
             'and all of its geometry: the three wales, the outrigger and the stagger between the levels.')
    return Kit


#======================================================================================================================
#                                              PART 3 — ROMAN MERCHANTMAN
#======================================================================================================================


def BuildRomanMerchantman():
    """📝 The corbita that carried Egyptian grain to Ostia: a deep round hull, a mainsail on one mast and
       a small sail on a second forward, twin quarter rudders, and amphorae stowed on deck.

       No oars. A grain ship of this size was sailed, not rowed, and the only thing anybody pulled on was
       a tiller — which is why both of them are jointed here."""
    Kit = Part(
        'RomanMerchantman',
        'Roman Merchantman',
        'Grain-trade corbita · 22.0 m hull, 6.20 m beam, 10.4 m to the truck · deep round hull with a '
        'swan-neck sternpost, mainsail and a smaller sail forward on hoisting braced yards, twin quarter '
        'rudders with tillers, deckhouse, hatch and amphorae on deck · standing in a timber cradle',
        'A Roman merchant ship in a studio on a timber cradle, deep round oak hull with a tarred bottom, '
        'swan-neck stern, two square sails set, amphorae stowed on the deck, twin steering oars aft.')

    Stations = [(0.00, 0.240), (1.20, 0.940), (2.80, 1.700), (4.80, 2.340), (7.00, 2.820),
                (9.60, 3.070), (12.00, 3.100), (14.40, 2.940), (16.80, 2.580), (19.00, 1.980),
                (20.80, 1.180), (22.00, 0.300)]
    Keel, Water, Sheer = 0.760, 2.280, 3.560
    Rail = Sheer + 0.055
    Hull = PlankedHull(Kit, 'Hull', Stations, Keel, Water, Sheer,
                       Floors=((0.30, 0.94), (0.74, 0.980), (0.94, 0.997)))
    DeckSole(Kit, 'Hull', Stations, Sheer, 0.130)
    SheerStrake(Kit, 'Rail', Stations, Sheer, Lift=0.240, Radius=0.070)
    StemPost(Kit, 'Hull.Stem', 21.30, Keel + 0.520, Sheer, 0.820, 0.760, 0.100)
    #-- 📝 The cheniscus: the goose-head stern that every mosaic of a grain ship has, and the reason the
    #   stern post gets nearly a metre of curl where the stem gets none.
    StemPost(Kit, 'Hull.Post', 0.700, Keel + 0.520, Sheer, -1.150, 2.150, 0.105, Curl=0.920)
    for Side in (1.0, -1.0):
        Wale(Kit, 'Hull.Wale%s' % ('P' if Side > 0 else 'S'), Stations, Side, Sheer - 0.620, 0.020,
             1.600, 20.600, 0.090)

    #-- the deck: a hatch amidships, a house aft, and the cargo itself
    Slab(Kit, 'Hull.Coaming', Plank, (11.400, 0.0, Sheer + 0.130), 3.400, 2.600, 0.280, 0.020)
    Slab(Kit, 'Hull.Hatch', Plank, (11.400, 0.0, Sheer + 0.290), 3.160, 2.360, 0.080, 0.014)
    Slab(Kit, 'Hull.House', Oak, (3.200, 0.0, Sheer + 0.580), 2.800, 3.000, 1.120, 0.030)
    Slab(Kit, 'Hull.House.Roof', Plank, (3.200, 0.0, Sheer + 1.180), 3.100, 3.300, 0.090, 0.014)
    Slab(Kit, 'Hull.House.Door', Oak, (4.560, 0.0, Sheer + 0.480), 0.120, 0.880, 1.000, 0.012)
    #-- 📝 The cargo stands in beds, and the jars stand close enough to lean on each other: a jar's foot
    #   is 480 mm across and the deck beneath it is sampled a metre at a time, so a single jar on bare
    #   planking is a coin toss. Three in a bed, shoulder to shoulder, is both safer and truer.
    CargoBed(Kit, 'Hull.Bed1', 7.700, 0.0, Sheer + 0.020, 2.600, 4.000)
    CargoBed(Kit, 'Hull.Bed2', 15.600, 0.0, Sheer + 0.020, 2.400, 3.200)
    Jars = ((7.200, 1.160), (7.200, 0.400), (7.200, -0.400), (7.200, -1.160), (8.200, 0.780),
            (8.200, 0.000), (8.200, -0.780), (15.100, 0.960), (15.100, 0.200), (15.100, -0.560),
            (16.100, 0.580), (16.100, -0.180))
    for Index, (Spot, Lane) in enumerate(Jars):
        Amphora(Kit, 'Hull.Jar%d' % (Index + 1), Spot, Lane, Sheer + 0.118)
    #-- 📝 The bitts stand in a beam carried right across to both gunwales. A beam that stops short of
    #   the rail is a 0.8 m patch of deck to be found by a sampler that steps a metre at a time; a beam
    #   let into the sheer strake is bearing on a pipe with a vertex every 40 mm, which cannot be missed.
    Slab(Kit, 'Hull.Bitts', Oak, (19.600, 0.0, Sheer + 0.090), 0.460, 3.500, 0.220, 0.014)
    Bollard(Kit, 'Hull.Bitt1', 19.60, 0.620, Sheer + 0.200, 0.340, 0.105)
    Bollard(Kit, 'Hull.Bitt2', 19.60, -0.620, Sheer + 0.200, 0.340, 0.105)
    RopeCoil(Kit, 'Hull.Coil1', 18.40, 0.260, Sheer)
    RopeCoil(Kit, 'Hull.Coil2', 6.000, 1.900, Sheer)

    #-- main and fore rigs, each a hoisting braced yard with its own sail
    Main, Truck, Hounds = (11.000, 0.0, 0.0), Sheer + 6.300, Sheer + 2.700
    Mast(Kit, 'Main', Main, Sheer, Truck, 0.125)
    MainLow, MainHigh = Sheer + 3.000, Sheer + 5.900
    Yard(Kit, 'MainYard', 'MainHalyard', 'MainBrace', None, Main, MainLow, MainHigh, 7.800, 0.090,
         0.125, 50.0)
    SquareSail(Kit, 'MainSail', 'MainBrace', Main, MainLow, 7.800, 2.400, 0.520, 0.052)
    Kit.Weld('MainYard.*', 'MainSail.*')
    #-- 📝 Every shroud leads AFT of its mast. A square sail bellies forward and sweeps a disc as it is
    #   braced round, so a rope anchored forward of the mast is a rope the sail cuts through at some
    #   angle — and the only cure that survives a full brace is to put nothing in front of the canvas
    #   but the forestay, which runs away down the deck faster than the sail can reach.
    Rigging(Kit, 'Hull.Shroud', (Main[0], 0.0, Hounds),
            [(10.000, 2.980, Sheer - 0.060), (10.000, -2.980, Sheer - 0.060),
             (8.200, 2.420, Sheer - 0.060), (8.200, -2.420, Sheer - 0.060),
             (19.800, 0.0, Sheer + 0.140)], 0.030)

    Fore, ForeTruck, ForeHounds = (18.600, 0.0, 0.0), Sheer + 3.300, Sheer + 1.500
    Mast(Kit, 'Fore', Fore, Sheer, ForeTruck, 0.100, 0.380)
    ForeLow, ForeHigh = Sheer + 1.700, Sheer + 3.000
    Yard(Kit, 'ForeYard', 'ForeHalyard', 'ForeBrace', None, Fore, ForeLow, ForeHigh, 3.900, 0.068,
         0.100, 46.0)
    SquareSail(Kit, 'ForeSail', 'ForeBrace', Fore, ForeLow, 3.900, 1.350, 0.260, 0.044)
    Kit.Weld('ForeYard.*', 'ForeSail.*')
    Rigging(Kit, 'Hull.Fore', (Fore[0], 0.0, ForeHounds),
            [(17.300, 1.820, Sheer - 0.040), (17.300, -1.820, Sheer - 0.040)], 0.026)

    Helm = []
    for Side in (1.0, -1.0):
        Helm.append(SideRudder(Kit, 'Hull.Helm%s' % ('P' if Side > 0 else 'S'),
                               'Helm%s' % ('P' if Side > 0 else 'S'), None,
                               (2.600, Side * BreadthAt(Stations, 2.600), Sheer), Side, Rail, 2.100,
                               1.150, 1.260, 28.0))

    Shores = []
    for Spot in (7.600, 15.600):
        Lane = BilgeAt(Stations, Spot, Keel, Water, 1.560,
                       Floors=((0.30, 0.94), (0.74, 0.980), (0.94, 0.997))) - 0.060
        Shores += [(Spot, Lane, 1.560, 1.0), (Spot, Lane, 1.560, -1.0)]
    Cradle(Kit, 'Cradle', [(5.600, Hull['Sole']), (11.400, Hull['Sole']), (17.200, Hull['Sole'])],
           Shores, 0.720)
    Kit.Weld('Hull.*', 'Rail', 'Main.*', 'Fore.*', 'Cradle.*')

    Set = Kit.Motion('Make Sail', 14.0, False, 'both yards hoisted and braced on to the one tack')
    Wear = Kit.Motion('Wear Ship', 12.0, True, 'yards squared across and both tillers put over')
    Stow = Kit.Motion('Harbour Stow', 9.0, False, 'yards lowered to the rail and the sails handed')
    Set.Track('MainHalyard', [(0.0, 0.0), (1.0, 0.0), (7.5, MainHigh - MainLow),
                              (14.0, MainHigh - MainLow)])
    Set.Track('ForeHalyard', [(0.0, 0.0), (2.0, 0.0), (6.5, ForeHigh - ForeLow),
                              (14.0, ForeHigh - ForeLow)])
    Set.Track('MainBrace', [(0.0, 0.0), (8.0, 0.0), (12.0, -28.0), (14.0, -28.0)])
    Set.Track('ForeBrace', [(0.0, 0.0), (8.0, 0.0), (12.0, -34.0), (14.0, -34.0)])
    for Name, Sign in zip(Helm, (1.0, 1.0)):
        Set.Track(Name, [(0.0, 0.0), (6.0, Sign * 9.0), (14.0, 0.0)])
    Wear.Track('MainBrace', [(0.0, -26.0), (5.0, 0.0), (7.0, 0.0), (11.0, 26.0), (12.0, 26.0)])
    Wear.Track('ForeBrace', [(0.0, -32.0), (5.0, 0.0), (7.0, 0.0), (11.0, 32.0), (12.0, 32.0)])
    for Name in Helm:
        Wear.Track(Name, [(0.0, 26.0), (4.0, 26.0), (8.0, -26.0), (12.0, 26.0)])
    Stow.Track('MainHalyard', [(0.0, MainHigh - MainLow), (1.0, MainHigh - MainLow), (7.0, 0.0),
                               (9.0, 0.0)])
    Stow.Track('ForeHalyard', [(0.0, ForeHigh - ForeLow), (1.5, ForeHigh - ForeLow), (6.0, 0.0),
                               (9.0, 0.0)])
    Stow.Track('MainBrace', [(0.0, -24.0), (4.0, 0.0), (9.0, 0.0)])
    Stow.Track('ForeBrace', [(0.0, -30.0), (4.0, 0.0), (9.0, 0.0)])

    Kit.Note('The amphorae are the cargo and the ballast both. They stand on their points, sunk 30 mm '
             'into the deck, because an amphora standing on a flat bottom is an amphora nobody made.')
    return Kit

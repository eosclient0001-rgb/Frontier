"""Street-scale signal props with animated messages and countdowns.

Visual inspiration: Pinterest's street-signal and countdown-light collections. These are fictional
set props, not engineered or approved for use on public roads. Coordinates are metres, Z up.
"""
import math

from Assembly import Part
from Geometry import FloorFrame, FrameAt
from Parts.Common import Beam, Outline
from Parts.TrafficSignals import FONT, DIGITS, PHASES

LETTERS = dict(FONT, L=('100','100','100','100','111'), K=('101','101','110','101','101'))
PEDESTRIAN_PHASES = [('WALK', n) for n in range(6, 0, -1)] + [('STOP', n) for n in range(6, 0, -1)]


def SignalClip(kit):
    return kit.Motion('Signal cycle', 12, Note='Demonstration cycle: vehicle STOP 6s, GO 4s, WAIT 2s; pedestrian crossing is complementary. Not for live traffic.')


def Toggle(kit, clip, name, schedule, test, front, travel=.040):
    """Move a graphic behind the opaque face when unlit, as in the existing signal props."""
    initial = bool(test(schedule[0]))
    kit.Joint(name, (0, 0, 0), (0, 1, 0), Kind='Prismatic', Limits=(-travel, travel),
              Note='occluded display element')
    def value(phase):
        return 0 if bool(test(phase)) == initial else (travel if initial else -travel)
    keys = [(0, 0)]
    for t in range(1, len(schedule)):
        old, new = value(schedule[t-1]), value(schedule[t])
        if old != new:
            keys.extend([(t-.01, old), (t, new)])
    last = value(schedule[-1])
    if last:
        keys.extend([(len(schedule)-.01, last), (len(schedule), 0)])
    else:
        keys.append((len(schedule), 0))
    clip.Track(name, keys)
    return front if initial else front + travel


def Pole(kit, x, height):
    kit.Cylinder('Pole.Base', 'CameraShell', FloorFrame((x,0,0)), .19, .045, Segments=32)
    kit.Cylinder('Pole.Flange', 'GalvanisedSteel', FloorFrame((x,0,.045)), .12, .025, Segments=32)
    kit.Cylinder('Pole.Column', 'GalvanisedSteel', FloorFrame((x,0,.065)), .055, height-.065, Segments=32)
    for i in range(4):
        a = i*math.tau/4
        kit.Cylinder('Pole.Bolt%d' % i, 'PolishedChrome',
                     FloorFrame((x+.145*math.cos(a),.145*math.sin(a),.035)), .012, .018, Segments=6)


def Hood(kit, name, x, y, z, radius):
    """Half-cylindrical open sun visor: a curved, hollow hood above each lens."""
    outer, inner = radius + .013, radius + .003
    pts = []
    for i in range(17):
        a = math.radians(3 + 174*i/16)
        pts.append((outer*math.cos(a), outer*math.sin(a)))
    for i in range(17):
        a = math.radians(177 - 174*i/16)
        pts.append((inner*math.cos(a), inner*math.sin(a)))
    kit.Profile(name, 'AnodizedBlack', FrameAt((x,y,z), (0,-1,0), (1,0,0)), Outline(pts), .12)


def Lamps(kit, clip, prefix, centers, face_y, radius=.105):
    """Three individually shaded traffic lenses in either vertical or horizontal order."""
    for tag, (x,z), state, mat in zip(('Red','Amber','Green'), centers,
                                       ('STOP','WAIT','GO'), ('SignalRedLight','WarningAmber','StatusLamp')):
        kit.Cylinder(prefix+'.Lens'+tag, 'CameraShell', FrameAt((x,face_y+.002,z),(0,-1,0)), radius, .006, Segments=32)
        Hood(kit, prefix+'.Visor'+tag, x, face_y, z, radius)
        y = Toggle(kit, clip, prefix+'Lamp'+tag, PHASES, lambda p, state=state:p[0]==state, face_y-.0045)
        with kit.On(prefix+'Lamp'+tag):
            kit.Cylinder(prefix+'.Lit'+tag, mat, FrameAt((x,y,z),(0,-1,0)), radius*.82, .003, Segments=32)


def MessageDisplay(kit, clip, prefix, x, y, z, schedule=PHASES):
    """A separate high-contrast two-digit seconds display and actual changing message text."""
    kit.Block(prefix+'.Housing', 'AnodizedBlack', FloorFrame((x,y,z)), .38, .13, .32, Round=.018)
    face = y - .068
    kit.Block(prefix+'.Face', 'MattPlastic', FloorFrame((x,face,z+.009)), .35, .006, .30, Round=.006)
    front = face-.0035
    # Seven-segment tens and ones; the tens is a constant zero for this short demo cycle.
    shapes = {'a':(0,.252,.068,.010), 'g':(0,.195,.068,.010), 'd':(0,.138,.068,.010),
              'f':(-.035,.224,.010,.048), 'b':(.035,.224,.010,.048),
              'e':(-.035,.166,.010,.048), 'c':(.035,.166,.010,.048)}
    for digit, dx in (('Tens',-.052), ('Ones',.052)):
        for seg, (sx,sz,w,h) in shapes.items():
            def lit(p, seg=seg, digit=digit):
                return seg in DIGITS[str(p[1]//10 if digit == 'Tens' else p[1]%10)]
            link = prefix+digit+seg
            sy = Toggle(kit, clip, link, schedule, lit, front)
            with kit.On(link):
                kit.Block(prefix+'.'+digit+'.'+seg, 'LampEmissive',
                          FloorFrame((x+dx+sx,sy,z+sz-h/2)), w, .003, h, Round=.002)
    words = ('STOP','GO','WAIT') if schedule is PHASES else ('STOP','WALK')
    for word in words:
        sy = Toggle(kit, clip, prefix+'Text'+word, schedule, lambda p, word=word:p[0]==word, front)
        material = {'STOP':'SignalRedLight','GO':'StatusLamp','WAIT':'WarningAmber','WALK':'StatusLamp'}[word]
        pitch=.013
        total=(len(word)*4-1)*pitch
        with kit.On(prefix+'Text'+word):
            for i, letter in enumerate(word):
                for row,line in enumerate(LETTERS[letter]):
                    for col, bit in enumerate(line):
                        if bit=='1':
                            px=x-total/2+(i*4+col+.5)*pitch
                            kit.Block('%s.Text.%s.%d.%d.%d' % (prefix,word,i,row,col), material,
                                      FloorFrame((px,sy,z+.025+(4-row)*pitch)), .011, .003, .011, Round=.001)


def VerticalHead(kit, clip, prefix, x, y, z):
    kit.Block(prefix+'.Housing', 'AnodizedBlack', FloorFrame((x,y,z)), .31, .17, .92, Round=.022)
    face = y-.087
    kit.Block(prefix+'.Face', 'MattPlastic', FloorFrame((x,face,z+.01)), .285, .006, .90, Round=.008)
    Lamps(kit, clip, prefix, [(x,z+.77),(x,z+.46),(x,z+.15)], face-.004)


def BuildVisoredStreetSignal():
    kit=Part('VisoredStreetSignal', 'Visored Street Countdown Signal',
             'Street-corner steel post · shaded red / amber / green lenses · separate 2-digit message timer',
             'Street-scale traffic signal with hooded lenses and an animated countdown. A fictional set prop.')
    clip=SignalClip(kit)
    Pole(kit,0,3.47)
    VerticalHead(kit,clip,'Vehicle',0,-.15,2.50)
    MessageDisplay(kit,clip,'Timer',0,-.15,2.14)
    kit.Block('Vehicle.Mount', 'GalvanisedSteel', FloorFrame((0,-.09,2.65)), .13, .20, .28, Round=.008)
    kit.Block('Timer.Mount', 'GalvanisedSteel', FloorFrame((0,-.09,2.19)), .12, .20, .15, Round=.006)
    kit.Weld('Pole.*', 'Vehicle.Housing', 'Vehicle.Face', 'Vehicle.Lens*', 'Vehicle.Visor*', 'Vehicle.Mount', 'Timer.Housing', 'Timer.Face', 'Timer.Mount')
    kit.Note('Animated 12-second vehicle cycle; message and two-digit timer are illustrative, not traffic-control equipment.')
    return kit


def BuildMastArmCountdownSignal():
    kit=Part('MastArmCountdownSignal', 'Overhead Mast-Arm Countdown Signal',
             'Roadside pole and long overhead mast · horizontal three-lens head · message and timer panel',
             'Street intersection signal spanning a roadway, with animated lenses, words and seconds remaining.')
    clip=SignalClip(kit)
    Pole(kit,-1.85,4.35)
    Beam(kit,'Mast.Arm','GalvanisedSteel',(-1.85,0,4.26),(1,0,0),3.70,.105,.105,Round=.014)
    kit.Block('Mast.HeadBracket','GalvanisedSteel',FloorFrame((.35,-.04,4.06)),.16,.20,.24,Round=.008)
    kit.Block('Vehicle.Housing','AnodizedBlack',FloorFrame((.35,-.15,3.75)),.94,.17,.31,Round=.024)
    face=-.237
    kit.Block('Vehicle.Face','MattPlastic',FloorFrame((.35,face,3.765)),.91,.006,.28,Round=.008)
    Lamps(kit,clip,'Vehicle',[(-.0,3.905),(.35,3.905),(.70,3.905)],face-.004)
    MessageDisplay(kit,clip,'Timer',.35,-.15,3.40)
    kit.Block('Timer.Mount','GalvanisedSteel',FloorFrame((.35,-.10,3.68)),.12,.18,.10,Round=.006)
    kit.Weld('Pole.*','Mast.*','Vehicle.Housing','Vehicle.Face','Vehicle.Lens*','Vehicle.Visor*','Timer.Housing','Timer.Face','Timer.Mount')
    kit.Note('A single-direction demonstration head. Countdown and STOP/GO/WAIT text animate in StudioKitViewer.')
    return kit


def PedestrianSymbols(kit, clip, x, face, z):
    """A walk figure and stop bar shown in opposite phases to the vehicle lamps."""
    kit.Block('Crossing.Housing','AnodizedBlack',FloorFrame((x,face+.085,z)),.30,.17,.43,Round=.018)
    kit.Block('Crossing.Face','MattPlastic',FloorFrame((x,face-.002,z+.01)),.275,.006,.41,Round=.008)
    for word, material in (('WALK','StatusLamp'),('STOP','SignalRedLight')):
        link='CrossingIcon'+word
        y=Toggle(kit,clip,link,PEDESTRIAN_PHASES,lambda p,word=word:p[0]==word,face-.006)
        with kit.On(link):
            # Readable symbol made from simple strokes: walking person or a stop hand.
            if word=='WALK':
                kit.Cylinder('Crossing.Walk.Head',material,FrameAt((x,y,z+.325),(0,-1,0)),.025,.004,Segments=18)
                strokes=[((x,y,z+.30),(0,0,-1),.09),((x,y,z+.29),(.65,0,-.75),.09),
                         ((x,y,z+.29),(-.65,0,-.75),.09),((x,y,z+.22),(.55,0,-.83),.11),
                         ((x,y,z+.22),(-.55,0,-.83),.11)]
            else:
                strokes=[((x,y,z+.16),(0,0,1),.16),((x-.06,y,z+.28),(1,0,0),.12),
                         ((x-.06,y,z+.28),(0,0,1),.06),((x+.06,y,z+.28),(0,0,1),.06)]
            for i,(origin,direction,length) in enumerate(strokes):
                Beam(kit,'Crossing.%s.Stroke%d' % (word,i),material,origin,direction,length,.017,.005,Round=.001)


def BuildCrosswalkCountdownSignal():
    kit=Part('CrosswalkCountdownSignal', 'Street Corner Vehicle and Pedestrian Signal',
             'Visored vehicle traffic light · separate pedestrian symbol and WALK / STOP countdown · steel post',
             'Paired vehicle and pedestrian signals with complementary 12-second animated demonstration phases.')
    clip=SignalClip(kit)
    Pole(kit,0,3.50)
    VerticalHead(kit,clip,'Vehicle',.20,-.15,2.51)
    MessageDisplay(kit,clip,'Timer',.20,-.15,2.15)
    PedestrianSymbols(kit,clip,-.25,-.238,2.54)
    MessageDisplay(kit,clip,'CrossTimer',-.25,-.15,2.15,PEDESTRIAN_PHASES)
    kit.Block('Mount.Bridge','GalvanisedSteel',FloorFrame((0,-.075,2.46)),.80,.17,.17,Round=.01)
    kit.Block('Mount.Top','GalvanisedSteel',FloorFrame((0,-.075,2.80)),.72,.17,.12,Round=.01)
    kit.Block('PushButton.Box','CameraShell',FloorFrame((0,-.074,1.10)),.14,.12,.20,Round=.015)
    kit.Cylinder('PushButton.Button','ReflectiveTape',FrameAt((0,-.134,1.20),(0,-1,0)),.028,.012,Segments=20)
    kit.Weld('Pole.*','Vehicle.Housing','Vehicle.Face','Vehicle.Lens*','Vehicle.Visor*','Timer.Housing','Timer.Face',
             'Crossing.Housing','Crossing.Face','CrossTimer.Housing','CrossTimer.Face','Mount.*','PushButton.*')
    kit.Note('Pedestrian WALK is shown while vehicle STOP is active; the pedestrian display returns to STOP during GO and WAIT.')
    return kit


StreetTrafficBuilders=(BuildVisoredStreetSignal,BuildMastArmCountdownSignal,BuildCrosswalkCountdownSignal)

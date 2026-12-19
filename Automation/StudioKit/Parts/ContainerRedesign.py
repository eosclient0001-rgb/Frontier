"""Detailed intermodal equipment and three non-ISO ergonomic site-container concepts.

Sizes follow published 20 ft / 40 ft ISO equipment dimensions. Graphics and operating details
are fictional scene dressing, not a manufacturer plate, real container number or engineering certification.
"""
import math
from Assembly import Part, RoundedRectangle
from Geometry import FloorFrame, FrameAt
from Parts.Common import Beam, Outline, Section, Sleeve
from Parts.ContainerEngineering import ContainerShell, ContainerDoors, Louvre, Recess

# Simple stencil font: runs rather than texture planes keep the markings in the SolidArc model.
FONT = {
 'F':('1111','1000','1110','1000','1000'), 'R':('1110','1001','1110','1010','1001'),
 'O':('0110','1001','1001','1001','0110'), 'N':('1001','1101','1011','1001','1001'),
 'T':('1111','0110','0110','0110','0110'), 'I':('111','010','010','010','111'),
 'E':('1111','1000','1110','1000','1111'), 'U':('1001','1001','1001','1001','0110'),
 'G':('0111','1000','1011','1001','0111'), 'C':('0111','1000','1000','1000','0111'),
 'S':('0111','1000','0110','0001','1110'), 'A':('0110','1001','1111','1001','1001'),
 'D':('1110','1001','1001','1001','1110'), 'P':('1110','1001','1110','1000','1000'),
 '0':('0110','1001','1001','1001','0110'), '1':('010','110','010','010','111'),
 '2':('1110','0001','0110','1000','1111'), '3':('1110','0001','0110','0001','1110'),
 '4':('1001','1001','1111','0001','0001'), '5':('1111','1000','1110','0001','1110'),
 '6':('0111','1000','1110','1001','0110'), '8':('0110','1001','0110','1001','0110'),
 ' ':('0','0','0','0','0')
}


def Stencil(kit, tag, text, x, y, z, unit, material='ReflectiveTape'):
    """Raised paint strokes on a front-facing side. Coordinates are metres; +x reads left to right."""
    cursor = x
    for index,ch in enumerate(text):
        pattern=FONT[ch]
        for row,line in enumerate(pattern):
            col=0
            while col<len(line):
                if line[col]=='0':
                    col+=1; continue
                end=col+1
                while end<len(line) and line[end]=='1': end+=1
                w=(end-col)*unit*.94
                cx=cursor+(col+(end-col)/2)*unit
                kit.Block('%s.%d.%d.%d' % (tag,index,row,col), material,
                          FloorFrame((cx,y,z+(4-row)*unit)), w, .0016, unit*.86, Round=.0004)
                col=end
        cursor+=(len(pattern[0])+1)*unit


def Details(kit, length, width, height, skin, code, insulated=False):
    """Service markings, ID panel, cam retention plates and lashing details."""
    # Identification board sits outside the crests rather than cutting through the sheet.
    board_width = min(2.65, length*.72)
    board_centre = max(-length*.18, -length/2+.15+board_width/2)
    side = -width/2+(.023 if insulated else -.0055)
    kit.Block('Detail.IDBoard', skin, FloorFrame((board_centre,side,height*.70)),
              board_width, .012, .53, Round=.006)
    mark_y=side-.0068
    ink='CameraShell' if insulated else 'ReflectiveTape'
    Stencil(kit,'Mark.Brand','FRONTIER',board_centre-board_width/2+.10,mark_y,height*.70+.265,.050,ink)
    Stencil(kit,'Mark.Serial',code,board_centre-board_width/2+.10,mark_y,height*.70+.070,.021,ink)
    if not insulated:
        # Real containers place these vent pans on the recessed end leaves, within the corner envelope.
        face=length/2-Recess
        for sign, tag in ((-1,1),(1,2)):
            Louvre(kit, 'Leaf%d.BreathingVent' % tag, skin,
                   (face+.0385,sign*.565,height-.49), (1,0,0), .24,.12,3,Deep=.009,Blade=.014)
    # Owner codes are decorative geometry and are intentionally separate from the steel weldment.
    kit.Note('Fictional identification markings; dimensions are nominal scene geometry, not a certified shipping unit.')


def AttachDoorDetails(kit):
    # Every leaf-mounted part, including subsequently added louvres, moves with its hinge.
    for solid in kit.Solids:
        if solid.Caption.startswith('Leaf1.'):
            solid.Link='DoorLeft'
        elif solid.Caption.startswith('Leaf2.'):
            solid.Link='DoorRight'


def AnimateCargoDoors(kit, length, width):
    pivot=length/2-Recess+.074
    for link,side in (('DoorLeft',-1),('DoorRight',1)):
        kit.Joint(link,(pivot,side*(width/2-.079),0),(0,0,1),
                  Limits=(-105,105),Note='hinged freight door leaf; hardware rotates with the leaf')
    cycle=kit.Motion('Door cycle',12.0,Note='Doors open outward, pause, then close. Locking rods move with the doors; unlatching is not simulated.')
    cycle.Track('DoorRight',[(0,0),(1,0),(4,100),(7,100),(10,0),(12,0)])
    cycle.Track('DoorLeft', [(0,0),(2,0),(5,-100),(6.5,-100),(9.5,0),(12,0)])
    AttachDoorDetails(kit)


def RealDry(name,title,L,H,colour,pockets,code,bows=0):
    kit=Part(name,title,'Detailed ISO-size corrugated dry freight box · four locking bars · 8 pinned hinges · stencilled markings',
             'Closed dry-cargo container with corner castings, fork handling, door hardware and service details.')
    ContainerShell(kit,L,2.438,H,colour,Pockets=pockets,Bows=bows)
    ContainerDoors(kit,L,2.438,H,colour)
    Details(kit,L,2.438,H,colour,code)
    AnimateCargoDoors(kit,L,2.438)
    return kit


def BuildIso20Freight():
    return RealDry('Iso20Freight','ISO 20 ft Dry Freight Container',6.058,2.591,'ContainerBlue',(-1.04,1.04),'FRTU 402186 22G1')


def BuildIso40HighCubeFreight():
    return RealDry('Iso40HighCubeFreight','ISO 40 ft High-Cube Dry Freight Container',12.192,2.896,'ContainerOxide',(),'FRTU 401206 45G1',bows=5)


def BuildIso10SecureStore():
    kit=RealDry('Iso10SecureStore','10 ft Secure Site Storage Container',2.991,2.591,'ContainerGreen',(),'FRTU 102136 20G1')
    face=2.991/2-Recess
    # Additional ventilation louvres on the recessed doors.
    for side,tag in ((-1,1),(1,2)):
        Louvre(kit,'Leaf%d.Vent' % tag,'ContainerGreen', (face+.0385,side*.565,1.82),
               (1,0,0),.34,.23,4,Deep=.012,Blade=.018)
    AttachDoorDetails(kit)
    return kit


def BuildIso20Refrigerated():
    L,W,H=6.058,2.438,2.591
    kit=Part('Iso20Refrigerated','20 ft Refrigerated Freight Container',
             'Insulated reefer · recessed refrigeration machinery · guarded fan, condenser grille and control box',
             'Refrigerated intermodal container with flat insulated panels and detailed machinery end.')
    ContainerShell(kit,L,W,H,'ReeferSkin',Nose=False,Ribs=False,Bay=.45,Pockets=(-1.04,1.04))
    ContainerDoors(kit,L,W,H,'ReeferSkin',Ribs=False)
    back=-L/2+.45
    kit.Profile('Shell.Plant','ReeferSkin',Section((back,0,1.30),(1,0,0)),
                RoundedRectangle(2.36,W-.18,.025),.04,ArcSegments=4)
    # A single large condenser assembly and a smaller lower intake with a machined mesh grille.
    Sleeve(kit,'Shell.FanRing',(back,-.38,1.82),(-1,0,0),.35,.40,.09,'WeatheredSteel',.006,40)
    kit.Cylinder('Shell.FanHub','CameraShell',FrameAt((back-.03,-.38,1.82),(-1,0,0)),.065,.055,Segments=24)
    Beam(kit,'Shell.FanAxle','WeatheredSteel',(back+.005,-.38,1.82),(-1,0,0),.07,.045,.045,Round=.005)
    for i in range(6):
        a=i*math.tau/6
        Beam(kit,'Shell.FanBlade%d' % i,'MattPlastic',(back-.055,-.38+math.cos(a)*.055,1.82+math.sin(a)*.055),
             (0,math.cos(a),math.sin(a)),.29,.08,.015,Round=.006)
    for i in range(5):
        kit.Cylinder('Shell.GuardRing%d' % i,'WeatheredSteel',FrameAt((back-.096,-.38,1.82),(-1,0,0)),
                     .085+i*.065,.009,Inner=.081+i*.065,Segments=36)
    for i in range(8):
        a=i*math.tau/8
        Beam(kit,'Shell.GuardSpoke%d' % i,'WeatheredSteel',(back-.10,-.38,1.82),
             (0,math.cos(a),math.sin(a)),.40,.008,.008,Round=.001)
    Louvre(kit,'Shell.Intake','WeatheredSteel',(back,.02,.62),(-1,0,0),1.60,.63,12,Deep=.02,Blade=.020)
    kit.Profile('Shell.Controller','MattPlastic',Section((back-.085,.71,1.55),(1,0,0)),
                RoundedRectangle(.49,.45,.016),.085,ArcSegments=4)
    kit.Profile('Shell.Controller.Screen','ScreenPanel',Section((back-.091,.71,1.62),(1,0,0)),
                RoundedRectangle(.16,.24,.008),.008,ArcSegments=4)
    kit.Profile('Shell.PowerSocket','GalvanisedSteel',Section((back-.11,.72,.88),(1,0,0)),
                RoundedRectangle(.25,.24,.014),.11,ArcSegments=4)
    for sign in (-1,1):
        Beam(kit,'Shell.PlantBridge%d' % sign,'ReeferSkin',(back+.020,sign*1.180,1.30),
             (0,-sign,0),.051,.04,.14,Round=.005)
    kit.Block('Shell.FanMount','WeatheredSteel',FloorFrame((back-.05,-.38,1.797)),.10,.045,.09,Round=.004)
    kit.Weld('Shell.*')
    Details(kit,L,W,H,'ReeferSkin','FRTU 205130 22G1',insulated=True)
    AnimateCargoDoors(kit,L,W)
    return kit

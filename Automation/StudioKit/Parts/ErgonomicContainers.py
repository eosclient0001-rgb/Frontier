"""Three original ergonomic modular container concepts. These are not certified freight containers."""
from Assembly import Part, RoundedRectangle
from Geometry import FloorFrame, FrameAt, PolygonLoop
from Parts.Common import Beam, Outline, Sleeve
from Parts.ContainerEngineering import ContainerCornerCasting

L,W,H=6.058,2.438,2.896
FRONT=-W/2


def Core(kit, colour):
    for z in (.059,H-.059):
        for x in (-L/2+.089,L/2-.089):
            for y in (-W/2+.081,W/2-.081):
                ContainerCornerCasting(kit,'Frame.Corner%d' % len(kit.Solids),'CameraShell',(x,y,z))
    # Panels are notched around the hollow corner castings and butt the rails,
    # rather than running through them and obstructing their twist-lock holes.
    x, y = L/2-.09, W/2-.08
    xi, yi = L/2-.178, W/2-.162
    outline = PolygonLoop([(-xi,-y),(xi,-y),(xi,-yi),(x,-yi),(x,yi),(xi,yi),
                           (xi,y),(-xi,y),(-xi,yi),(-x,yi),(-x,-yi),(-xi,-yi)])
    kit.Profile('Frame.Floor','CameraShell',FloorFrame((0,0,.045)),outline,.125)
    kit.Block('Frame.Deck','Plywood',FloorFrame((0,0,.17)),L-.21,W-.19,.028,Round=.004)
    kit.Profile('Frame.Roof',colour,FloorFrame((0,0,H-.10)),outline,.084)
    kit.Block('Frame.Back',colour,FloorFrame((0,W/2-.065,.18)),L-.32,.06,H-.298,Round=0)
    for sign in (-1,1):
        kit.Block('Frame.End%d' % sign,colour,FloorFrame((sign*(L/2-.075),0,.18)),.06,W-.21,H-.298,Round=0)
        for sy in (-1,1):
            kit.Block('Frame.Post%d%d' % (sign,sy),'CameraShell',
                      FloorFrame((sign*(L/2-.11),sy*(W/2-.055),.118)),.10,.10,H-.236,Round=.002)
    # Continuous perimeter rails meet the castings and enclose the exposed floor/roof edges.
    # The deck and the doorway sill both remain above the low rail, so the access path stays clear.
    for sy in (-1,1):
        kit.Block('Frame.TopSide%d' % sy,'CameraShell',FloorFrame((0,sy*(W/2-.04),H-.118)),L-.356,.08,.118,Round=0)
        kit.Block('Frame.LowSide%d' % sy,'CameraShell',FloorFrame((0,sy*(W/2-.04),0)),L-.356,.08,.18,Round=0)
    for sx in (-1,1):
        kit.Block('Frame.TopEnd%d' % sx,'CameraShell',FloorFrame((sx*(L/2-.045),0,H-.118)),.09,W-.324,.118,Round=0)
        kit.Block('Frame.LowEnd%d' % sx,'CameraShell',FloorFrame((sx*(L/2-.045),0,0)),.09,W-.324,.18,Round=0)
    kit.Weld('Frame.*','Facade.*','Ramp.*','Awning.*','Counter.*','Hatch.Pin*')


def Panel(kit,name,x,width,z,height,colour):
    left, right = max(x-width/2, -L/2+.16), min(x+width/2, L/2-.16)
    top = min(z+height, H-.118)
    kit.Block('Facade.'+name,colour,FloorFrame(((left+right)/2,FRONT+.04,z)),right-left,.08,top-z,Round=0)


def OpeningFrame(kit,name,x,width,z,height):
    plane=FrameAt((x,FRONT+.045,z+height/2),(0,-1,0),(1,0,0))
    kit.Profile(name,'CameraShell',plane,RoundedRectangle(width,height,.012),.08,
                Inner=RoundedRectangle(width-.08,height-.08,.006),ArcSegments=4)


def Glazing(kit,name,x,width,z,height):
    OpeningFrame(kit,name+'.Frame',x,width,z,height)
    kit.Block(name+'.Glass','ContainerGlazing',FloorFrame((x,FRONT-.020,z+.0405)),width-.081,.008,height-.081,Round=.004)
    kit.Block(name+'.Mullion','CameraShell',FloorFrame((x,FRONT-.027,z+.042)),.024,.013,height-.084,Round=.002)
    kit.Weld(name+'.Frame', name+'.Glass', name+'.Mullion')


def Door(kit,x,colour):
    OpeningFrame(kit,'Door.Frame',x,1.00,.18,2.16)
    # A separate door leaf swings outward on fixed vertical hinge pins at its left edge.
    pivot=(x-.445, FRONT-.048, 0)
    kit.Joint('EntryDoor',pivot,(0,0,1),Limits=(-100,0),Note='outward-opening pedestrian door')
    with kit.On('EntryDoor'):
        kit.Block('Door.Leaf',colour,FloorFrame((x,FRONT-.020,.225)),.908,.014,2.07,Round=.010)
        kit.Block('Door.Handle','SatinAluminium',FloorFrame((x+.30,FRONT-.033,1.04)),.16,.025,.025,Round=.009)
        kit.Cylinder('Door.Lock','SatinAluminium',FrameAt((x+.28,FRONT-.027,.99),(0,-1,0)),.015,.012,Segments=16)
        for i,z in enumerate((.42,1.15,1.90)):
            Sleeve(kit,'Door.Leaf.Hinge%d'%i,(pivot[0],pivot[1],z+.035),(0,0,1),.0075,.013,.07,'SatinAluminium',.001,16)
            kit.Block('Door.Leaf.HingeTab%d'%i,'SatinAluminium',FloorFrame((x-.410,FRONT-.033,z+.045)),.050,.036,.060,Round=.003)
    for i,z in enumerate((.42,1.15,1.90)):
        kit.Cylinder('Door.Pin%d'%i,'SatinAluminium',FrameAt((pivot[0],pivot[1],z),(0,0,1)),.007,.13,Segments=16)
        kit.Block('Door.PinMount%d'%i,'SatinAluminium',FloorFrame((x-.463,FRONT-.039,z)),.055,.025,.025,Round=.003)
    kit.Weld('Door.Frame','Door.Pin*')
    kit.Weld('Door.Leaf*','Door.Handle','Door.Lock')


def AnimateDoors(kit, workshop=False, kiosk=False):
    cycle=kit.Motion('Door cycle',12.0,Note='Pedestrian door opens and closes. Auxiliary service door or hatch also moves where provided.')
    cycle.Track('EntryDoor',[(0,0),(1,0),(4,-90),(7,-90),(10,0),(12,0)])
    if workshop:
        cycle.Track('ServiceDoor',[(0,0),(1,0),(4,-85),(7,-85),(10,0),(12,0)])
    if kiosk:
        cycle.Track('ServiceHatch',[(0,0),(1,0),(4,-88),(7,-88),(10,0),(12,0)])


def Ramp(kit,x):
    # 1:12.8 slope from the 180 mm deck, 1.1 m clear width; conceptual, not an accessibility certification.
    plane=FrameAt((x-.55,FRONT,0),(1,0,0),(0,1,0))
    kit.Profile('Ramp.Slope','GalvanisedSteel',plane,Outline([(0,0),(-2.32,0),(0,.18)]),1.10)
    for side in (-1,1):
        Beam(kit,'Ramp.Edge%d' % side,'CameraShell',(x+side*.53,FRONT-2.30,.015),
             (0,.997,.077),2.30,.025,.025,Round=.003)


def BuildStudioOfficeContainer():
    kit=Part('StudioOfficeContainer','Minimal Daylight Studio Office Module',
             'Modular office · broad glazed window · recessed entry · low-slope access ramp · canopy',
             'Original container-based site office concept with daylight and a low-slope approach; not ISO certified.')
    Core(kit,'ContainerIvory')
    Panel(kit,'Bottom',-.7325,3.485,.18,.70,'ContainerIvory')
    Panel(kit,'Top',-.7325,3.485,2.31,.47,'ContainerIvory')
    Panel(kit,'Left',-2.672,.394,.18,2.60,'ContainerIvory')
    Panel(kit,'WindowRight',.8425,.335,.88,1.43,'ContainerIvory')
    Panel(kit,'Mid',1.15,.28,.18,2.60,'ContainerIvory')
    Panel(kit,'Right',2.64,.64,.18,2.60,'ContainerIvory')
    Glazing(kit,'OfficeWindow',-.90,3.15,.88,1.43)
    Door(kit,1.80,'ContainerIvory')
    Ramp(kit,1.80)
    kit.Block('Awning.Canopy','CameraShell',FloorFrame((0,FRONT-.30,2.42)),5.2,.60,.06,Round=.012)
    for x in (-2.1,1.05):
        Beam(kit,'Awning.Bracket%s' % x,'CameraShell',(x,FRONT+.01,2.20),(0,-.78,.63),.45,.035,.035,Round=.004)
    AnimateDoors(kit)
    kit.Note('A conceptual site office, not a shipping-certified container; ramp dimensions are illustrative.')
    return kit


def BuildWorkshopContainer():
    kit=Part('WorkshopServiceContainer','Minimal Set Workshop Container',
             'Flush wide service bay · task lighting · reachable controls · low-slope loading ramp',
             'Compact modular set workshop with a wide access bay and side entry. Conceptual and not ISO certified.')
    Core(kit,'ContainerSlate')
    Panel(kit,'Left',-2.7445,.249,.18,2.60,'ContainerSlate')
    Panel(kit,'Top',-.805,3.630,2.38,.40,'ContainerSlate')
    Panel(kit,'BayRight',.995,.030,.18,2.20,'ContainerSlate')
    Panel(kit,'Mid',1.15,.28,.18,2.60,'ContainerSlate')
    Panel(kit,'Right',2.64,.64,.18,2.60,'ContainerSlate')
    OpeningFrame(kit,'Workshop.DoorFrame',-.82,3.60,.18,2.20)
    kit.Joint('ServiceDoor',(-.82,FRONT-.054,2.335),(1,0,0),Limits=(-85,0),Note='outward-upward service panel')
    with kit.On('ServiceDoor'):
        kit.Block('Workshop.BayDoor','PowderCoatGrey',FloorFrame((-.82,FRONT-.020,.225)),3.508,.012,2.11,Round=.010)
        for i in range(8):
            kit.Block('Workshop.DoorSeam%d' % i,'CameraShell',FloorFrame((-.82,FRONT-.027,.40+i*.23)),3.40,.006,.008,Round=.002)
        for i,x in enumerate((-2.35,.70)):
            Sleeve(kit,'Workshop.BayHinge%d'%i,(x-.04,FRONT-.054,2.335),(1,0,0),.0075,.013,.08,'SatinAluminium',.001,16)
            kit.Block('Workshop.BayHingeTab%d'%i,'SatinAluminium',FloorFrame((x,FRONT-.034,2.300)),.05,.020,.035,Round=.002)
    for i,x in enumerate((-2.35,.70)):
        kit.Cylinder('Workshop.BayPin%d'%i,'SatinAluminium',FrameAt((x-.08,FRONT-.054,2.335),(1,0,0)),.007,.16,Segments=16)
        kit.Block('Workshop.BayPinMount%d'%i,'SatinAluminium',FloorFrame((x-.067,FRONT-.045,2.335)),.026,.028,.020,Round=.002)
    kit.Weld('Workshop.BayDoor','Workshop.DoorSeam*','Workshop.BayHinge*')
    kit.Weld('Workshop.DoorFrame','Workshop.BayPin*')
    Door(kit,1.80,'ContainerSlate')
    Ramp(kit,1.80)
    kit.Block('Workshop.Lamp','OpalDiffuser',FloorFrame((-.82,FRONT-.016,2.48)),3.25,.03,.04,Round=.008)
    kit.Block('Workshop.Controls','CameraShell',FloorFrame((1.14,FRONT-.019,1.03)),.14,.035,.22,Round=.008)
    kit.Cylinder('Workshop.ControlButton','SignalRed',FrameAt((1.14,FRONT-.0365,1.14),(0,-1,0)),.023,.010,Segments=20)
    AnimateDoors(kit,workshop=True)
    kit.Note('Conceptual workshop facade; the service panel and side entry are animated as rigid panels, not working hardware.')
    return kit


def BuildMarketKioskContainer():
    kit=Part('MarketKioskContainer','Minimal Service Kiosk Container',
             'Open service hatch · shaded counter · accessible side entry · warm timber accents',
             'Original container-based service kiosk with open window, counter and shaded working area.')
    Core(kit,'ContainerIvory')
    Panel(kit,'Bottom',-.88,3.56,.18,.76,'ContainerIvory')
    Panel(kit,'Top',-.88,3.56,2.20,.58,'ContainerIvory')
    Panel(kit,'Left',-2.7645,.209,.18,2.60,'ContainerIvory')
    Panel(kit,'HatchRight',.88,.04,.98,1.22,'ContainerIvory')
    Panel(kit,'Mid',1.10,.40,.18,2.60,'ContainerIvory')
    Panel(kit,'Right',2.64,.64,.18,2.60,'ContainerIvory')
    # A real opening: a serving counter and shelf are visible through the missing wall section.
    kit.Block('Counter.Worktop','WalnutTimber',FloorFrame((-.90,FRONT-.12,.94)),3.52,.65,.055,Round=.012)
    kit.Block('Counter.InnerShelf','WalnutTimber',FloorFrame((-.90,W/2-.245,1.50)),3.2,.30,.045,Round=.008)
    for xx in (-2.2, .4):
        kit.Block('Counter.Support%s' % xx, 'WalnutTimber', FloorFrame((xx,W/2-.135,1.37)), .08,.08,.13, Round=.004)
    Door(kit,1.80,'ContainerIvory')
    Ramp(kit,1.80)
    kit.Joint('ServiceHatch',(-.90,FRONT-.069,2.20),(1,0,0),Limits=(-90,0),Note='upward opening kiosk service hatch')
    with kit.On('ServiceHatch'):
        kit.Block('Hatch.Panel','ContainerSlate',FloorFrame((-.90,FRONT-.045,.997)),3.52,.035,1.203,Round=.008)
        for i,x in enumerate((-2.35,.55)):
            Sleeve(kit,'Hatch.Hinge%d'%i,(x-.04,FRONT-.069,2.20),(1,0,0),.0075,.013,.08,'SatinAluminium',.001,16)
    for i,x in enumerate((-2.35,.55)):
        kit.Cylinder('Hatch.Pin%d'%i,'SatinAluminium',FrameAt((x-.08,FRONT-.069,2.20),(1,0,0)),.007,.16,Segments=16)
        kit.Block('Hatch.PinMount%d'%i,'SatinAluminium',FloorFrame((x-.067,FRONT-.035,2.20)),.026,.068,.022,Round=.002)
    kit.Weld('Hatch.Panel','Hatch.Hinge*')
    AnimateDoors(kit,kiosk=True)
    kit.Note('Service hatch and side door animate as rigid panels. Conceptual site module, not a certified cargo container.')
    return kit


ErgonomicContainerBuilders=(BuildStudioOfficeContainer,BuildWorkshopContainer,BuildMarketKioskContainer)

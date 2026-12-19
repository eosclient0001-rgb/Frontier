"""Large container terminal cranes, drawn in metres, Z up.

Reference-led visual scene assets, not engineering drawings or rated lifting equipment.
Gantry trolley and hoist moves are illustrated; reeving is telescopic visual geometry,
not a dynamics, luffing, braking or spreader-lock simulation.
"""
import math
from Assembly import Part
from Geometry import FrameAt, FloorFrame, PolygonLoop
from Parts.Common import Beam
from Parts.Cranes import Reeve

STEEL='CraneOrange'
DARK='RobotGraphite'
YELLOW='CraneYellow'


def member(k,n,a,b,w,h,mat=STEEL):
    d=tuple(b[i]-a[i] for i in range(3)); length=math.sqrt(sum(v*v for v in d))
    Beam(k,n,mat,a,tuple(v/length for v in d),length,w,h,Round=0)


def bar(k,n,a,b,r=.035,mat='GalvanisedSteel'):
    k.Pipe(n,mat,[a,b],r,Segments=10)


def block(k,n,x,y,z,dx,dy,dz,mat=STEEL):
    k.Block(n,mat,FloorFrame((x,y,z)),dx,dy,dz,Round=0)


def walkway(k,n,x0,x1,y,z,posts=10):
    """Narrow maintenance walkway, toe board and two rails outside the bridge."""
    block(k,n+'.Deck',(x0+x1)/2,y,z,x1-x0,1.0,.10,'GalvanisedSteel')
    block(k,n+'.Toe',(x0+x1)/2,y+.49,z+.10,x1-x0,.035,.16,YELLOW)
    for h in (.66,1.15):
        bar(k,n+'.Rail'+str(h),(x0,y+.50,z+h),(x1,y+.50,z+h),.035,YELLOW)
    for i in range(posts+1):
        x=x0+(x1-x0)*i/posts
        bar(k,n+'.Post%d'%i,(x,y+.50,z+.10),(x,y+.50,z+1.15),.035,YELLOW)


def ladder(k,n,x,y,z0,z1):
    for dx in (-.32,.32):
        bar(k,n+'.Stile'+str(dx),(x+dx,y,z0),(x+dx,y,z1),.035,'GalvanisedSteel')
    for i in range(int((z1-z0)/.40)+1):
        z=z0+i*.40
        bar(k,n+'.Rung%d'%i,(x-.32,y,z),(x+.32,y,z),.023,'GalvanisedSteel')


def tyre(k,n,cx,cy,r=.70,rail=False):
    """Bored running wheel with independent hub, side rings and hub bolts; axis X."""
    outer='ForgedSteel' if rail else 'ConeRubber'
    width=.30 if rail else .48
    bore=r*.55
    k.Cylinder(n+'.Tread',outer,FrameAt((cx-width/2,cy,r),(1,0,0)),r,width,Inner=bore,Segments=24)
    k.Cylinder(n+'.Hub','GalvanisedSteel',FrameAt((cx-width/2-.025,cy,r),(1,0,0)),bore-.008,width+.05,Segments=24)
    for face in (-1,1):
        fx=cx+face*(width/2+.025)
        k.Cylinder(n+'.Cap%d'%face,DARK,FrameAt((fx,cy,r),(face,0,0)),r*.24,.035,Segments=16)
        for i in range(6):
            a=math.tau*i/6
            k.Cylinder(n+'.Bolt%d.%d'%(face,i),'BrushedSteel',
                       FrameAt((fx,cy+math.cos(a)*r*.38,r+math.sin(a)*r*.38),(face,0,0)),.032,.025,Segments=10)


def bogies(k,x,ys,rail,colour):
    for j,y in enumerate(ys):
        name='Running.%d.%d'%(round(x*10),j)
        block(k,name+'.Balancer',x,y,.98,1.5 if rail else .95,3.5,.8,colour)
        for m,offset in enumerate((-.95,.95)):
            if rail:
                tyre(k,name+'.Wheel%d'%m,x,y+offset,.62,True)
            else:
                for face in (-1,1):
                    tyre(k,name+'.Wheel%d.%d'%(m,face),x+face*.72,y+offset,.72,False)
        for end in (-1,1):
            block(k,name+'.Buffer%d'%end,x,y+end*1.8,1.10,1.42,.14,.38,'SignalRed')


def cab(k,n,x,y,z):
    """Glazed operator cab with mullions, a roof and a supported floor."""
    block(k,n+'.Floor',x,y,z,2.8,2.3,.18,DARK)
    block(k,n+'.Shell',x,y,z+.18,2.8,2.3,2.25,'ContainerGlazing')
    block(k,n+'.Roof',x,y,z+2.43,3.0,2.5,.16,DARK)
    for sx in (-1,1):
        for sy in (-1,1):
            block(k,n+'.Post%d%d'%(sx,sy),x+sx*1.34,y+sy*1.09,z+.18,.12,.12,2.25,'PowderCoatWhite')
    for sy in (-1,1):
        block(k,n+'.Sill%d'%sy,x,y+sy*1.14,z+.75,2.8,.07,.10,'PowderCoatWhite')


def truss(k,n,x0,x1,y0,y1,z0,z1,bays,colour):
    """Four continuous box chords with alternating diagonals and transverse frames."""
    for y in (y0,y1):
        for z in (z0,z1): member(k,n+'.Chord%s%s'%(y,z),(x0,y,z),(x1,y,z),.38,.38,colour)
        for i in range(bays+1):
            x=x0+(x1-x0)*i/bays
            member(k,n+'.Upright%s.%d'%(y,i),(x,y,z0),(x,y,z1),.20,.20,colour)
        for i in range(bays):
            x=x0+(x1-x0)*i/bays; nxt=x0+(x1-x0)*(i+1)/bays
            member(k,n+'.Diagonal%s.%d'%(y,i),(x,y,z0 if i%2==0 else z1),
                   (nxt,y,z1 if i%2==0 else z0),.17,.17,colour)
    # End frames tie the side trusses without sweeping braces through the rope path.
    for i in (0,bays):
        x=x0+(x1-x0)*i/bays
        for z in (z0,z1): member(k,n+'.Cross%d.%s'%(i,z),(x,y0,z),(x,y1,z),.20,.20,colour)


def spreader(k,x,z):
    """A 40-foot spreader: two longitudinal box beams, end beams and four twistlock heads."""
    for side in (-1,1):
        member(k,'Spreader.Side%d'%side,(x+side*.68,-5.95,z+.35),(x+side*.68,5.95,z+.35),.22,.32,YELLOW)
    for sy in (-1,1):
        member(k,'Spreader.End%d'%sy,(x-1.138,sy*6.007,z+.31),(x+1.138,sy*6.007,z+.31),.30,.45,YELLOW)
        for sx in (-1,1):
            block(k,'Spreader.LockHousing%d%d'%(sx,sy),x+sx*1.138,sy*6.007,z,.30,.30,.24,DARK)
            k.Cylinder('Spreader.Twistlock%d%d'%(sx,sy),'BrushedSteel',
                       FloorFrame((x+sx*1.138,sy*6.007,z-.12)),.085,.12,Segments=12)
            # Outward guiding flippers, held down in this illustrative pose.
            member(k,'Spreader.Guide%d%d'%(sx,sy),(x+sx*1.18,sy*6.057,z+.28),
                   (x+sx*1.35,sy*6.40,z-.10),.18,.14,YELLOW)
    block(k,'Spreader.MainGirder',x,0,z+.42,1.10,6.5,.50,YELLOW)
    block(k,'Spreader.Hydraulics',x,0,z+.92,1.2,1.8,.45,DARK)
    for sy in (-1,1):
        block(k,'Spreader.Telescoping%d'%sy,x,sy*4.55,z+.40,.65,2.65,.42,YELLOW)
        for sx in (-1,1):
            block(k,'Spreader.LiftLug%d%d'%(sx,sy),x+sx*.68,sy*1.8,z+.52,.18,.24,.26,DARK)


def hoist(k,x,top,base,travel=0):
    """Traversing machinery trolley and four length-changing visual hoist ropes."""
    k.Joint('Trolley',(x,0,top),(1,0,0),None,'Prismatic',(-travel,travel),'trolley traverse')
    k.Joint('Hoist',(x,0,base),(0,0,1),'Trolley','Prismatic',(0,2.5),'spreader lift')
    with k.On('Trolley'):
        block(k,'Trolley.Platform',x,0,top-.35,4.3,5.0,.35,DARK)
        block(k,'Trolley.WinchHousing',x,0,top,3.0,2.5,1.5,'PowderCoatGrey')
        for side in (-1,1):
            k.Cylinder('Trolley.Drum%d'%side,'ForgedSteel',
                       FrameAt((x+side*.70,-.85,top+1.90),(0,1,0)),.38,1.70,Segments=24)
            for sy in (-1,1):
                k.Cylinder('Trolley.DrumFlange%d%d'%(side,sy),DARK,
                           FrameAt((x+side*.70,sy*.85,top+1.90),(0,sy,0)),.44,.10,Segments=24)
        for side in (-1,1):
            for dx in (-1.5,1.5):
                k.Cylinder('Trolley.Wheel%s.%s'%(side,dx),'ForgedSteel',
                           FrameAt((x+dx,side*2.1,top-.05),(0,side,0)),.35,.22,Segments=20)
        cab(k,'Trolley.Cab',x,-3.85,top-2.70)
    for sx in (-1,1):
        for sy in (-1,1):
            Reeve(k,'Hoist.Rope%d%d'%(sx,sy),(x+sx*.68,sy*1.8,top-.35),
                  (x+sx*.68,sy*1.8,base+.52),2.5,'Trolley','Hoist',Radius=.035,Clear=.34)
    with k.On('Hoist'): spreader(k,x,base)
    m=k.Motion('Container handling',18,Note='Illustrative trolley and spreader motion; no container, sway or twistlock actuation.')
    m.Track('Hoist',[(0,0),(4,2.5),(13,2.5),(17,0),(18,0)])
    if travel:
        m.Track('Trolley',[(0,0),(4,0),(9,travel),(13,0),(18,0)])


def yard_frame(k,span,yhalf,height,colour,rail=False,cantilever=0,lattice=False):
    for sx in (-1,1):
        x=sx*span/2
        bogies(k,x,(-yhalf+1.5,yhalf-1.5),rail,colour)
        for sy in (-1,1):
            y=sy*yhalf
            member(k,'Portal.Leg%d%d'%(sx,sy),(x,y,1.7),(x,y,height),1.05,1.05,colour)
        member(k,'Portal.Sill%d'%sx,(x,-yhalf,2.0),(x,yhalf,2.0),1.05,1.05,colour)
        member(k,'Portal.Top%d'%sx,(x,-yhalf,height),(x,yhalf,height),1.0,1.0,colour)
        for sy in (-1,1):
            member(k,'Portal.Knee%d%d'%(sx,sy),(x,sy*(yhalf-2.1),height),(x,sy*yhalf,height-3.0),.40,.40,colour)
        member(k,'Portal.HighBrace%d'%sx,(x,-yhalf,height*.62),(x,yhalf,height-.7),.30,.30,colour)
        for sy in (-1,1):
            block(k,'Portal.LegFoot%d%d'%(sx,sy),x,sy*yhalf,1.8,1.6,1.6,.45,DARK)
    left,right=-span/2-cantilever,span/2+cantilever
    if lattice:
        truss(k,'Bridge',left,right,-2.1,2.1,height,height+3.2,12,colour)
        top=height+3.2
    else:
        for side in (-1,1):
            member(k,'Bridge.Girder%d'%side,(left,side*2.0,height),(right,side*2.0,height),1.1,2.0,colour)
            for i in range(1,8):
                x=left+(right-left)*i/8
                member(k,'Bridge.Cross%d.%d'%(side,i),(x,side*1.45,height),(x,side*.6,height),.25,.25,colour)
        top=height+1.1
    walkway(k,'Bridge.Walk',left,right,3.5,top,12)
    ladder(k,'Access',-span/2,-yhalf-0.58,2.5,height-1)
    block(k,'ElectricalHouse',-span/2,yhalf+1.15,height-5.0,3.8,2.1,3.1,'PowderCoatGrey')
    # Service doors, hinge barrels and cooling grilles on the outside face.
    for j in range(2):
        x=-span/2-1.0+j*1.85
        block(k,'ElectricalHouse.Door%d'%j,x,yhalf+2.21,height-4.72,1.55,.025,2.45,DARK)
        block(k,'ElectricalHouse.DoorSkin%d'%j,x,yhalf+2.24,height-4.66,1.43,.025,2.30,'PowderCoatGrey')
        for h in (height-4.55,height-2.62):
            k.Cylinder('ElectricalHouse.Hinge%d.%s'%(j,h),'BrushedSteel',
                       FloorFrame((x-.70,yhalf+2.29,h)),.055,.20,Segments=12)
        for i in range(5):
            block(k,'ElectricalHouse.Vent%d.%d'%(j,i),x-.5+i*.24,yhalf+2.28,height-3.95,.10,.025,.75,DARK)
    for dx in (-1.4,1.4):
        member(k,'ElectricalHouse.Bracket%s'%dx,(-span/2+dx,yhalf,height-5.8),
               (-span/2+dx,yhalf+1.65,height-5.0),.18,.18,colour)
    # Wheel bottoms sit on the top of the running chords, not inside the bridge.
    running_surface=top+(.19 if lattice else -.10)
    hoist(k,0,running_surface+.40,1.2,min(4,span/4))


def BuildRailYardGantry():
    k=Part('RailYardContainerGantry','Rail-Mounted Container Yard Gantry',
           '38 m span · cantilevered lattice bridge · rail bogies · 40 ft spreader',
           'Widespan rail-mounted container stacking and intermodal crane.')
    yard_frame(k,38,8.1,23,'CobaltBlue',True,7,True)
    k.Note('Illustrative scene asset, not rated or certified lifting equipment.')
    return k


def BuildRubberTyredYardGantry():
    k=Part('RubberTyredContainerGantry','Rubber-Tyred Container Yard Gantry',
           '23.6 m span · 16 tyre wheels · diesel-electric machinery · 40 ft spreader',
           'Mobile terminal yard stacking crane with a traversing trolley.')
    yard_frame(k,23.6,4.6,20,'CraneYellow',False,0,False)
    block(k,'Generator.Skid',-11.8,5.1,3.0,4.8,2.3,.35,DARK)
    block(k,'Generator.Canopy',-11.8,5.1,3.35,4.4,2.0,2.0,'PowderCoatWhite')
    for i in range(7):
        block(k,'Generator.Vent%d'%i,-13.25+i*.45,6.12,3.75,.12,.04,1.1,DARK)
    k.Note('Illustrative scene asset, not rated or certified lifting equipment.')
    return k


def BuildShipToShoreCrane():
    k=Part('ShipToShoreContainerCrane','Ship-to-Shore Quay Container Crane',
           '35 m portal span · extended lattice boom · A-frame and ties · rail bogies · 40 ft spreader',
           'Large quayside crane for transferring containers between ship and terminal.')
    for sx in (-1,1):
        x=sx*17.5
        bogies(k,x,(-8,8),True,'CraneOrange')
        for sy in (-1,1):
            member(k,'Portal.Leg%d%d'%(sx,sy),(x,sy*8,1.5),(sx*13,sy*7,39),1.65,1.8,'CraneOrange')
        member(k,'Portal.Sill%d'%sx,(x,-8,2),(x,8,2),1.5,1.2,'CraneOrange')
        member(k,'Portal.Cross%d'%sx,(sx*14,-7.4,27),(sx*14,7.4,27),1.1,1.1,'CraneOrange')
        member(k,'Portal.Crown%d'%sx,(sx*13,-7,39),(sx*13,7,39),1.3,1.3,'CraneOrange')
    for sy in (-1,1):
        member(k,'Portal.Brace%d'%sy,(-15,sy*7.5,20),(13,sy*7,39),.6,.6,'CraneOrange')
    truss(k,'Boom',-32,61,-2.1,2.1,43,47,20,'CraneOrange')
    # Visible hinge bosses where the outboard boom meets the fixed bridge.
    for side in (-1,1):
        k.Cylinder('Boom.HingeBoss%d'%side,'ForgedSteel',
                   FrameAt((17.5,side*2.30,43),(0,side,0)),.62,.24,Segments=28)
        k.Cylinder('Boom.HingeCap%d'%side,DARK,
                   FrameAt((17.5,side*2.54,43),(0,side,0)),.31,.08,Segments=24)
    walkway(k,'Boom.Walk',-32,61,3.6,47.4,20)
    for sy in (-1,1):
        member(k,'Tower.Back%d'%sy,(-13,sy*7,39),(0,sy*2,64),1.0,1.0,'CraneOrange')
        member(k,'Tower.Front%d'%sy,(13,sy*7,39),(0,sy*2,64),1.0,1.0,'CraneOrange')
        for x in (-29,18,40,59):
            bar(k,'Boom.Tie%d.%d'%(sy,x),(0,sy*2,64),(x,sy*2.1,47.4),.11,'WireRope')
    member(k,'Tower.Top',(0,-2,64),(0,2,64),.7,.7,'CraneOrange')
    block(k,'Machinery.House',-21,0,47.4,10,7.2,3.6,'PowderCoatGrey')
    ladder(k,'Access',-17.5,-8.8,2.5,27)
    walkway(k,'Portal.Service',-16,16,7.9,27.6,8)
    hoist(k,28,47.59,1.2,8)
    k.Note('Boom is shown deployed and is not luffed; not a certified crane or operational load simulation.')
    return k


def harbour_boom(k,pivot,tip,colour):
    """Tapering lattice jib, with triangulation on both sides and transverse ties."""
    px,pz=pivot; tx,tz=tip
    for side in (-1,1):
        a=(px,side*2.1,pz); b=(tx,side*.75,tz)
        c=(px,side*2.1,pz+3.2); d=(tx,side*.75,tz+1.0)
        member(k,'Jib.Lower%d'%side,a,b,.48,.48,colour)
        member(k,'Jib.Upper%d'%side,c,d,.40,.40,colour)
        for i in range(13):
            f=i/12; x=px+(tx-px)*f; y=side*(2.1-1.35*f); z=pz+(tz-pz)*f; h=3.2-2.2*f
            member(k,'Jib.Post%d.%d'%(side,i),(x,y,z),(x,y,z+h),.18,.18,colour)
            if i<12:
                g=(i+1)/12; xn=px+(tx-px)*g; yn=side*(2.1-1.35*g); zn=pz+(tz-pz)*g; hn=3.2-2.2*g
                member(k,'Jib.Diagonal%d.%d'%(side,i),(x,y,z if i%2==0 else z+h),
                       (xn,yn,zn+hn if i%2==0 else zn),.16,.16,colour)
    for i in range(13):
        f=i/12; x=px+(tx-px)*f; y=2.1-1.35*f; z=pz+(tz-pz)*f
        member(k,'Jib.Cross%d'%i,(x,-y,z),(x,y,z),.15,.15,colour)


def harbour(portal):
    name='RailPortalHarbourCrane' if portal else 'MobileHarbourContainerCrane'
    title='Rail-Portal Harbour Container Crane' if portal else 'Mobile Harbour Container Crane'
    k=Part(name,title,'Lattice luffing jib · rotating tower · machinery house · suspended 40 ft spreader',
           'A dockside harbour crane on '+('a rail portal.' if portal else 'a multi-axle rubber-tyred chassis.'))
    base=15 if portal else 3.2
    if portal:
        for sx in (-1,1):
            bogies(k,sx*8,(-5.0,5.0),True,'CobaltBlue')
            for sy in (-1,1):
                member(k,'Portal.Leg%d%d'%(sx,sy),(sx*8,sy*5,1.5),(sx*4,sy*4,base),1.25,1.25,'CobaltBlue')
            member(k,'Portal.Sill%d'%sx,(sx*8,-5,2),(sx*8,5,2),1.1,1.1,'CobaltBlue')
        block(k,'Portal.Platform',0,0,base-.9,10,10,.9,'CobaltBlue')
        ladder(k,'Portal.Ladder',-8,-5.8,2,base-1)
    else:
        block(k,'Chassis.Frame',0,0,1.4,8.0,16,1.6,DARK)
        for sx in (-1,1):
            for i in range(6): tyre(k,'Chassis.Wheel%d.%d'%(sx,i),sx*4.26,-6+i*2.4,.70,False)
        for sx in (-1,1):
            for sy in (-1,1):
                member(k,'Outrigger.Beam%d%d'%(sx,sy),(sx*4,sy*5,2.3),(sx*7,sy*7,2.3),.8,.8,'CraneYellow')
                k.Cylinder('Outrigger.Jack%d%d'%(sx,sy),'BrushedSteel',FloorFrame((sx*7,sy*7,.3)),.24,2,Segments=20)
                block(k,'Outrigger.Pad%d%d'%(sx,sy),sx*7,sy*7,0,1.7,1.7,.3,DARK)
    k.Cylinder('Slew.Base','ForgedSteel',FloorFrame((0,0,base)),3.0,.35,Segments=48)
    k.Joint('Slew',(0,0,base+.35),(0,0,1),None,'Revolute',(-12,12),'slewing upperworks')
    with k.On('Slew'):
        block(k,'Machinery.Deck',-1,0,base+.35,13,8,.65,'CobaltBlue')
        block(k,'Machinery.House',-4.0,0,base+1,7,7,4.2,'PowderCoatWhite')
        for i in range(8):
            block(k,'Machinery.Vent%d'%i,-6.7+i*.65,-3.52,base+1.6,.18,.04,2.0,DARK)
        def section(w,d):
            return PolygonLoop([(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)])
        k.Loft('Tower.Body','PowderCoatGrey',FloorFrame((0,0,base+1)),
               [(section(4.5,4.5),0),(section(2.8,2.8),23)],MatchVertices=True)
        cab(k,'Operator.Cab',1.4,-3.0,base+19)
        for sx in (-1,1):
            member(k,'Operator.CabBracket%d'%sx,(1.4+sx*.9,-1.1,base+18.8),
                   (1.4+sx*.9,-3.0,base+19),.20,.20,DARK)
        pivot=(1.6,base+18); tip=(39,base+38)
        harbour_boom(k,pivot,tip,'CobaltBlue')
        # Long transverse boom-head beam carries the hoist sheaves at all four falls.
        block(k,'Jib.HeadBeam',tip[0],0,tip[1]-.35,2.0,4.3,.35,'CobaltBlue')
        for sx in (-1,1):
            for sy in (-1,1):
                k.Cylinder('Jib.Sheave%d%d'%(sx,sy),'ForgedSteel',
                           FrameAt((tip[0]+sx*.68,sy*1.8-.10,tip[1]+.02),(0,1,0)),
                           .34,.20,Segments=24)
                bar(k,'Jib.SheaveSupport%d%d'%(sx,sy),(tip[0]+sx*.68,sy*1.8,tip[1]-.35),
                    (tip[0]+sx*.68,sy*1.8,tip[1]+.02),.12,'CobaltBlue')
        for side in (-1,1):
            k.Cylinder('Jib.PivotBoss%d'%side,'ForgedSteel',
                       FrameAt((pivot[0],side*2.05,pivot[1]),(0,side,0)),.65,.34,Segments=24)
        block(k,'Tower.Head',0,0,base+24,4.2,4.2,1.1,DARK)
        ladder(k,'Tower.Access',-2.1,-1.82,base+2,base+23)
        walkway(k,'House.Service',-7,4,-4.6,base+5.2,6)
        for x in (-6,-2,2):
            member(k,'House.ServiceBracket%d'%x,(x,-3.4,base+4.3),(x,-4.6,base+5.2),.18,.18,DARK)
        for i in range(7):
            block(k,'House.RoofVent%d'%i,-6.5+i*.7,0,base+5.2,.14,4.0,.09,DARK)
        for i in range(4):
            block(k,'Counterweight.%d'%i,-7.0+i*.48,0,base+1.05,.42,6.6,2.8,DARK)
        for side in (-1,1):
            bar(k,'Luff.Stay%d'%side,(0,side*1.3,base+25),(17,side*1.4,base+28),.11,'WireRope')
            bar(k,'Backstay%d'%side,(0,side*1.3,base+25),(-6,side*2.0,base+5),.11,'WireRope')
        k.Joint('Hoist',(tip[0],0,1.3),(0,0,1),'Slew','Prismatic',(0,2.5),'spreader lift')
    for sx in (-1,1):
        for sy in (-1,1):
            Reeve(k,'Hoist.Rope%d%d'%(sx,sy),(tip[0]+sx*.68,sy*1.8,tip[1]-.35),
                  (tip[0]+sx*.68,sy*1.8,1.82),2.5,'Slew','Hoist',Radius=.04,Clear=.34)
    with k.On('Hoist'): spreader(k,tip[0],1.3)
    m=k.Motion('Harbour lift',16,Note='Illustrative hoist and upperworks slew; jib is fixed, no sway or lock simulation.')
    m.Track('Hoist',[(0,0),(4,2.5),(12,2.5),(16,0)])
    m.Track('Slew',[(0,0),(4,0),(8,10),(12,0),(16,0)])
    k.Note('Concept scene prop; luffing, stability, load capacity and structural compliance are not simulated.')
    return k


def BuildMobileHarbourCrane(): return harbour(False)
def BuildRailPortalHarbourCrane(): return harbour(True)

PortCraneBuilders=(BuildShipToShoreCrane,BuildRailYardGantry,BuildRubberTyredYardGantry,
                   BuildMobileHarbourCrane,BuildRailPortalHarbourCrane)

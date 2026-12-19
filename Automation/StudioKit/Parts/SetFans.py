"""Reference-led production fans: real open grilles, pitched blades and isolated spinning rotors.

Coordinates are metres, Z up, and the air axis is Y. Guards and motor follow the pitch/yaw head;
the impeller spins inside it. Dimensions are illustrative visual geometry, not certified hardware.
"""
import math

from Assembly import Part
from Geometry import CircleLoop, FloorFrame, FrameAt, PolygonLoop
from Parts.Common import Beam, Outline, Sleeve


BLACK = 'PowderCoatBlack'
DARK = 'CameraShell'


def Rotor(kit, radius, axis_z, count):
    """Swept, pitched lofted blades rooted on hub facets and clear of the duct."""
    hub=.24*radius
    # Between the fixed front and rear grilles: rotor occupies y=-.054..+.054.
    kit.Joint('Rotor',(0,0,axis_z),(0,1,0),Parent='Pitch',Limits=(0,12960),Note='impeller and shaft')
    with kit.On('Rotor'):
        kit.Cylinder('Rotor.Hub',DARK,FrameAt((0,-.055,axis_z),(0,1,0)),hub,.11,Segments=40)
        kit.Cylinder('Rotor.Shaft','BrushedSteel',FrameAt((0,.055,axis_z),(0,1,0)),.0115,.053,Segments=20)
        for i in range(count):
            # Align each root with a flat facet of the 40-sided hub.
            a=math.tau*i/count+math.pi/40
            radial=(math.cos(a),0,math.sin(a))
            tangent=(-math.sin(a),0,math.cos(a))
            # Thin airfoil sections with a rounded, swept planform and decreasing pitch.
            # The small root grows into a wide working chord, then rounds off at the tip.
            frame=FrameAt((0,0,axis_z),radial,tangent)
            foil=[(-.5,0),(-.42,-.55),(-.2,-1),(.14,-.85),(.43,-.30),
                  (.5,0),(.43,.30),(.14,.85),(-.2,1),(-.42,.55)]
            sections=[]
            scale=radius/.31
            for at,chord,pitch,sweep in ((hub*math.cos(math.pi/40),.010,.48,0),
                                          (radius*.30,.042,.46,.001),
                                          (radius*.38,.090,.41,.005),
                                          (radius*.50,.127,.36,.010),
                                          (radius*.62,.143,.32,.018),
                                          (radius*.72,.143,.28,.024),
                                          (radius*.82,.129,.24,.030),
                                          (radius*.86,.117,.22,.031),
                                          (radius*.89,.103,.20,.029),
                                          (radius*.91,.080,.19,.025),
                                          (radius*.925,.050,.18,.020),
                                          (radius*.932,.014,.17,.017)):
                chord *= scale
                sweep *= scale
                thick = min(.0045*scale, chord*.10)
                loop=PolygonLoop([(sweep+u*chord, pitch*u*chord+v*thick) for u,v in foil])
                sections.append((loop,at))
            kit.Loft('Rotor.Blade%d'%i,DARK,frame,sections,MatchVertices=True)
    # Separate bodies meet at their roots; the moving assembly never shares a weld group with the stator.


def Grille(kit, tag, radius, axis_z, y, front, centre, colour, spokes=48, rings=8):
    """Concentric face rings and radial wires in adjacent planes, touching rather than intersecting.

    The face is supported at its inner and outer rims. The wires end before the rotor envelope and
    their radial array is a live modifier, avoiding dozens of loose overlapping individual objects.
    """
    direction=-1 if front else 1
    # Relative axial layers: radial wires touch the outer frame and ring face without cutting through it.
    frame=FrameAt((0,y,axis_z),(0,direction,0))
    kit.Cylinder(tag+'.Rim',colour,frame,radius,.004,Inner=radius-.016,Segments=64)
    for i in range(rings):
        r=centre+(radius-.018-centre)*(i+1)/(rings+1)
        kit.Cylinder(tag+'.Ring%d'%i,colour,FrameAt((0,y+direction*.005,axis_z),(0,direction,0)),
                     r,.003,Inner=r-.0026,Segments=64)
    wire_y=y+direction*.0035
    rod=kit.Pipe(tag+'.Spoke',colour,[(centre,wire_y,axis_z),(radius-.0175,wire_y,axis_z)],.0015,Segments=10)
    kit.Radial(rod,spokes,(0,wire_y,axis_z),(0,1,0))
    if front:
        kit.Cylinder(tag+'.Centre',DARK,FrameAt((0,y+direction*.005,axis_z),(0,direction,0)),
                     centre+.002,.004,Segments=40)
    else:
        kit.Cylinder(tag+'.CentreRing',colour,FrameAt((0,y+direction*.005,axis_z),(0,direction,0)),
                     centre+.003,.003,Inner=centre-.003,Segments=48)


def Head(kit, radius, z, depth, shell, spokes=48, blade_count=5):
    """Cylindrical duct, two separated guard faces, motor and independent moving rotor."""
    front,back=-depth/2,depth/2
    kit.Cylinder('Case.Shell',shell,FrameAt((0,front,z),(0,1,0)),radius,depth,
                 Inner=radius-.014,Segments=72)
    # Rolled lips are hollow sleeves just outside the duct ends, not solids laid over the blades.
    Sleeve(kit,'Case.FrontLip',(0,front-.009,z),(0,1,0),radius-.015,radius+.004,.009,BLACK,.001,64)
    Sleeve(kit,'Case.BackLip',(0,back,z),(0,1,0),radius-.015,radius+.004,.009,BLACK,.001,64)
    Grille(kit,'FrontGuard',radius-.002,z,front-.009,True,radius*.22,BLACK,spokes,8)
    # Wide central clearance for the motor; rear wires stop on a ring, not in the housing.
    Grille(kit,'RearGuard',radius-.002,z,back+.009,False,radius*.34,BLACK,spokes,6)
    # Stationary motor is a hollow casing: the rotor spindle seats in its bore, with a real running gap.
    motor=radius*.30
    kit.Cylinder('Motor.Case',DARK,FrameAt((0,.070,z),(0,1,0)),motor,depth*.43+.11,
                 Inner=.0125,Segments=48)
    Sleeve(kit,'Motor.RearCap',(0,.070+depth*.43+.11,z),(0,1,0),.0125,motor*.92,.012,BLACK,.002,40)
    # Four narrow struts hold the motor in the duct at a plane behind the blade tips.
    mount_y=back-.018
    for i in range(4):
        a=math.tau*(i+.5)/4
        start=(motor*math.cos(a),mount_y,z+motor*math.sin(a))
        end=((radius-.014)*math.cos(a),mount_y,z+(radius-.014)*math.sin(a))
        length=math.dist(start,end)
        Beam(kit,'Motor.Strut%d'%i,BLACK,start,(math.cos(a),0,math.sin(a)),length,.014,.014,Round=.002)
    Rotor(kit,radius,z,blade_count)
    kit.Note('Guard is visual scene geometry, not a certified finger-safe grille; no airflow simulation.')




def AimRig(kit,z):
    """Independent yaw, pitch and rotor axes; the head and rotor travel with both pivots."""
    kit.Joint('Yaw',(0,0,0),(0,0,1),Limits=(-35,35),Note='turntable yaw')
    kit.Joint('Pitch',(0,0,z),(1,0,0),Parent='Yaw',Limits=(-15,15),Note='head tilt in the yoke')


def AimAnimation(kit):
    clip=kit.Motion('Fan running',12.0,
                    Note='180 rpm rotor, with slow yaw and pitch demonstration; no airflow or motion blur.')
    clip.Track('Rotor',[(0,0),(12,12960)],Interpolation='Linear')
    clip.Track('Yaw',[(0,0),(3,35),(9,-35),(12,0)])
    clip.Track('Pitch',[(0,0),(3,12),(6,-12),(9,12),(12,0)])


def BearingAndYoke(kit, r, z, depth, base_top):
    """A bored turntable and a curved cradle with bored side plates for the tilt pivots."""
    # The entire head fits above the cradle at every allowed tilt, including the rims.
    swept=math.hypot(r+.005,depth/2+.013)
    bar_top=z-swept-.035
    bar_bottom=bar_top-.027
    assert bar_bottom>base_top+.025
    kit.Cylinder('Yaw.BaseFlange',BLACK,FloorFrame((0,0,base_top)),.072,.008,Inner=.0127,Segments=48)
    for i in range(4):
        a=math.tau*(i+.5)/4
        kit.Cylinder('Yaw.FlangeBolt%d'%i,'BrushedSteel',
                     FloorFrame((.050*math.cos(a),.050*math.sin(a),base_top+.008)),.005,.004,Segments=16)
    Sleeve(kit,'Yaw.Bearing',(0,0,base_top+.008),(0,0,1),.0127,.034,
           bar_bottom-base_top-.013,DARK,.002,36)
    with kit.On('Yaw'):
        kit.Cylinder('Yaw.Spindle','BrushedSteel',FloorFrame((0,0,base_top)),.012,bar_bottom-base_top,Segments=24)
        # A swept U-shaped cradle follows the head instead of enclosing it in a box.
        # The flat ends meet the side plates; the low centre meets the yaw spindle.
        half=r+.029
        end=-.120
        sag=end-(bar_top-z)
        upper=[]
        for i in range(49):
            angle=-math.pi/2+math.pi*i/48
            x=half*math.sin(angle)
            height=end-sag*math.cos(angle)
            upper.append((x,-height))  # local Y points down in this frame
        lower=[(x,y+.027) for x,y in reversed(upper)]
        kit.Profile('Yoke.Cradle',BLACK,FrameAt((0,-.035,z),(0,1,0),(1,0,0)),
                    Outline(upper+lower),.070)
        for sx in (-1,1):
            # Profile local x is vertical; local y is the fore-aft direction.
            low=-.147
            outline=[(low,-.035),(-.120,-.035),(-.095,-.034),(-.050,-.041),
                     (-.025,-.047),(.030,-.047),(.052,-.033),(.060,-.016),
                     (.060,.016),(.052,.033),(.030,.047),(-.025,.047),
                     (-.050,.041),(-.095,.034),(-.120,.035),(low,.035)]
            kit.Profile('Yoke.Side%d'%sx,BLACK,FrameAt((sx*(r+.029),0,z),(sx,0,0),(0,0,1)),
                        Outline(outline),.012,Inner=CircleLoop(.0115,24))
            Sleeve(kit,'Yoke.Washer%d'%sx,(sx*(r+.041),0,z),(sx,0,0),.0115,.019,.006,
                   'BrushedSteel',.001,24)
    return bar_bottom


def HeadPivots(kit, r, z):
    """Curved shell saddles, fixing heads, tilt studs and hand knobs travel with the head."""
    with kit.On('Pitch'):
        for sx in (-1,1):
            angles=(-10,-5,0,5,10)
            edge=[(sx*r*math.cos(math.radians(a)),-r*math.sin(math.radians(a))) for a in angles]
            reach=sx*(r+.018)
            outline=edge+[(reach,edge[-1][1]),(reach,edge[0][1])]
            kit.Profile('Tilt.Saddle%d'%sx,BLACK,FrameAt((0,-.036,z),(0,1,0),(1,0,0)),
                        Outline(outline),.072)
            for iy in (-1,1):
                for iz in (-1,1):
                    kit.Cylinder('Tilt.Fix%d%d%d'%(sx,iy,iz),'BrushedSteel',
                                 FrameAt((reach,iy*.022,z+iz*.030),(sx,0,0)),.004,.003,Segments=16)
            kit.Cylinder('Tilt.Pin%d'%sx,'BrushedSteel',FrameAt((reach,0,z),(sx,0,0)),
                         .0095,.029,Segments=24)
            kit.Prism('Tilt.Knob%d'%sx,DARK,FrameAt((sx*(r+.047),0,z),(sx,0,0),(0,0,1)),
                      .026,12,.014,Phase=math.pi/12)
            kit.Cylinder('Tilt.KnobCap%d'%sx,'BrushedSteel',FrameAt((sx*(r+.061),0,z),(sx,0,0)),
                         .009,.002,Segments=20)


def FloorStand(kit):
    """Four outriggers and rubber pads supporting the fixed turntable hub."""
    kit.Cylinder('Stand.Hub',DARK,FloorFrame((0,0,.015)),.09,.020,Segments=32)
    for i in range(4):
        a=math.pi/4+math.pi/32+i*math.pi/2
        v=(math.cos(a),math.sin(a),0)
        start=.09*math.cos(math.pi/32)
        Beam(kit,'Stand.Outrigger%d'%i,BLACK,(start*v[0],start*v[1],.025),v,
             .36-start,.014,.020,Round=0)
        kit.Cylinder('Stand.Pad%d'%i,'ConeRubber',FloorFrame((.342*v[0],.342*v[1],0)),
                     .034,.015,Segments=24)
        # Rounded foot-plate on top of the leg, a visible mechanical end fitting.
        kit.Cylinder('Stand.PadBolt%d'%i,'BrushedSteel',FloorFrame((.342*v[0],.342*v[1],.035)),
                     .005,.004,Segments=16)
    return .035


def PedestalControls(kit):
    """A clamped control pod with a standoff and face-mounted speed selector."""
    Sleeve(kit,'Control.Clamp',(0,0,.648),(0,0,1),.0242,.035,.038,DARK,.002,32)
    Sleeve(kit,'Control.ClampLower',(0,0,.641),(0,0,1),.0242,.032,.007,BLACK,.001,32)
    Sleeve(kit,'Control.ClampUpper',(0,0,.686),(0,0,1),.0242,.032,.007,BLACK,.001,32)
    for sx in (-1,1):
        kit.Cylinder('Control.ClampScrew%d'%sx,'BrushedSteel',FrameAt((sx*.035,0,.667),(sx,0,0)),
                     .004,.003,Segments=16)
    kit.Cylinder('Control.Standoff',BLACK,FrameAt((0,.035,.667),(0,1,0)),.014,.022,Segments=20)
    kit.Block('Control.Housing',DARK,FloorFrame((0,.081,.608)),.082,.048,.125,Round=.014)
    kit.Cylinder('Control.DialBezel','BrushedSteel',FrameAt((0,.105,.684),(0,1,0)),.020,.003,Segments=32)
    kit.Cylinder('Control.Dial',BLACK,FrameAt((0,.108,.684),(0,1,0)),.016,.007,Segments=32)
    for sx in (-1,1):
        for level in (.625,.715):
            kit.Cylinder('Control.FaceScrew%d%s'%(sx,level),'BrushedSteel',
                         FrameAt((sx*.027,.105,level),(0,1,0)),.003,.002,Segments=12)
    for i in range(3):
        kit.Cylinder('Control.Indicator%d'%i,'BrushedSteel',FrameAt(((i-1)*.018,.105,.638),(0,1,0)),
                     .0035,.002,Segments=12)


def CarryHandle(kit,r,z):
    """One radiused tubular handle with curved saddles and a fitted rubber grip."""
    with kit.On('Pitch'):
        def point(angle):
            return r*math.cos(math.radians(angle)),r*math.sin(math.radians(angle))
        p75,p80,p85=point(75),point(80),point(85)
        middle1=tuple((p75[i]+p80[i])/2 for i in (0,1))
        middle2=tuple((p80[i]+p85[i])/2 for i in (0,1))
        top=z+max(middle1[1],p80[1],middle2[1])+.006
        for sx in (-1,1):
            # Short pads match the shell's facet segments and leave a low-profile flat seat.
            edge=[(sx*x,-height) for x,height in (middle1,p80,middle2)]
            outline=edge+[(edge[-1][0],z-top),(edge[0][0],z-top)]
            kit.Profile('Carry.Saddle%d'%sx,BLACK,FrameAt((0,-.020,z),(0,1,0),(1,0,0)),
                        Outline(outline),.040)
            x=sx*r*math.cos(math.radians(80))
            for dy in (-1,1):
                kit.Cylinder('Carry.Screw%d%d'%(sx,dy),'BrushedSteel',
                             FrameAt((x,dy*.020,top-.003),(0,dy,0)),.0025,.003,Segments=16)
        half=r*math.cos(math.radians(80)); bend=.028
        points=[(-half,0,top),(-half,0,top+.055)]
        for i in range(1,7):
            a=math.pi-math.pi*i/12
            points.append((-half+bend+bend*math.cos(a),0,top+.055+bend*math.sin(a)))
        points.append((half-bend,0,top+.055+bend))
        for i in range(1,7):
            a=math.pi/2-math.pi*i/12
            points.append((half-bend+bend*math.cos(a),0,top+.055+bend*math.sin(a)))
        points.append((half,0,top))
        kit.Pipe('Carry.Frame',BLACK,points,.009,Segments=18)
        span=half-bend-.003
        Sleeve(kit,'Carry.Grip',(-span,0,top+.055+bend),(1,0,0),.0092,.013,2*span,
               'ConeRubber',.001,24)


def BuildPedestalSetFan():
    r,z,d=.310,1.27,.18
    kit=Part('PedestalSetFan','Slim Pedestal Production Fan',
             'Pedestal fan · enclosed motor · clamped controls · adjustable pitch and yaw',
             'A pedestal fan with a bored tilt yoke and a swivelling bearing.')
    AimRig(kit,z)
    bar_bottom=z-math.hypot(r+.005,d/2+.013)-.035-.027
    column_top=bar_bottom-.075
    kit.Cylinder('Stand.Foot',DARK,FloorFrame((0,0,0)),.275,.022,Segments=64)
    kit.Cylinder('Stand.Column',BLACK,FloorFrame((0,0,.022)),.024,column_top-.022,Segments=28)
    Sleeve(kit,'Stand.BaseCollar',(0,0,.022),(0,0,1),.0242,.038,.032,DARK,.002,28)
    PedestalControls(kit)
    BearingAndYoke(kit,r,z,d,column_top)
    HeadPivots(kit,r,z)
    with kit.On('Pitch'):
        Head(kit,r,z,d,BLACK,spokes=56,blade_count=5)
    AimAnimation(kit)
    return kit


def BuildFloorTurboFan():
    r,z,d=.300,.510,.30
    kit=Part('FloorTurboFan','Walnut Drum Floor Production Fan',
             'Walnut-coloured drum · four outrigger feet · tilting yoke · swivelling bearing',
             'A compact drum fan with a braced, adjustable floor stand.')
    AimRig(kit,z)
    base=FloorStand(kit)
    BearingAndYoke(kit,r,z,d,base)
    HeadPivots(kit,r,z)
    with kit.On('Pitch'):
        Head(kit,r,z,d,'FanWalnut',spokes=48,blade_count=5)
    AimAnimation(kit)
    return kit


def BuildLargeDrumSetFan():
    r,z,d=.445,.720,.24
    kit=Part('LargeDrumSetFan','Industrial Drum Set Wind Machine',
             'Guarded metal drum · bolted turntable · side tilt locks · rounded carry handle',
             'A large production fan with a swivelling yoke and independently tilting head.')
    AimRig(kit,z)
    kit.Block('Stand.Base',DARK,FloorFrame((0,0,0)),1.0,.48,.045,Round=.030)
    BearingAndYoke(kit,r,z,d,.045)
    HeadPivots(kit,r,z)
    with kit.On('Pitch'):
        Head(kit,r,z,d,BLACK,spokes=48,blade_count=8)
    CarryHandle(kit,r,z)
    AimAnimation(kit)
    return kit


SetFanBuilders=(BuildPedestalSetFan,BuildFloorTurboFan,BuildLargeDrumSetFan)

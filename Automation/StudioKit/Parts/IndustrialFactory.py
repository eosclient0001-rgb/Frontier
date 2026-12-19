"""Factory stair and pipe props, adapted from streamlinkinbox/Frontier's factory systems.

Dimensions and layouts follow the source presets, not a construction specification. All pieces are
static scene geometry. Heights are in metres, Z up. Rails are designed from a shared path so the
flight and deck meet; landing openings are deliberately not guarded across the walking path.
"""
import math
from Assembly import Part
from Geometry import FloorFrame, FrameAt
from Parts.Common import Beam, Sleeve, Outline

STEEL = 'MillScaleSteel'
GRATE = 'GalvanisedSteel'
RAIL = 'CraneYellow'
R = .019


def point(x, y, z, origin=(0, 0, 0), sign=1):
    return (origin[0] + sign*x, origin[1] + y, origin[2] + z)


def segment(kit, name, mat, a, b, radius=R):
    kit.Pipe(name, mat, [a,b], radius, Segments=12)


def beam_between(kit, name, mat, a, b, deep, tall):
    delta = tuple(b[i]-a[i] for i in range(3))
    length = math.sqrt(sum(v*v for v in delta))
    Beam(kit, name, mat, a, tuple(v/length for v in delta), length, deep, tall, Round=.003)


def FlightGeometry(rise, width, tread, origin=(0,0,0), sign=1, start_landing=False):
    """Shared source of truth for walkway and rail geometry (used by regression tests too)."""
    n = max(2, round(rise/.195))
    run = (n-1)*tread
    pitch = rise/n
    transition = min(.46, run*.26)
    def top(x):
        # Straight, crisp industrial handrail aligned exactly to +1.06 m at both deck junctions.
        return rise * (x / run) + 1.06
    def middle(x):
        # Straight, crisp industrial midrail aligned exactly to +0.53 m at both deck junctions.
        return rise * (x / run) + 0.53
    # On the upper face of the sloped stringer, not below it or suspended above it.
    def foot(x):
        if start_landing and x <= 1e-6:
            return 0.0
        drop = .135 / math.cos(math.atan2(rise, run+tread))
        h = drop*.85 + (rise+.015-drop*.85)*(x+.14)/(run-.10+.14)
        return min(rise,h)
    return {'n': n, 'run': run, 'pitch': pitch, 'top': top, 'mid': middle, 'foot': foot,
            'rail_y': width/2+.045, 'origin': origin, 'sign': sign}


def Flight(kit, tag, rise, width, tread, origin=(0,0,0), sign=1, start_landing=False):
    g = FlightGeometry(rise,width,tread,origin,sign,start_landing)
    run,n,pitch = g['run'],g['n'],g['pitch']
    for side in (-1,1):
        sy=side*g['rail_y']
        # The source uses a floor-mitered 10-inch channel web and sloping flanges,
        # rather than a rectangular bar. Local sketch Y is world up or down by side.
        half=width/2
        drop=.135/math.cos(math.atan2(rise,run+tread))
        web=[(-.14,0),(.10,0),(run+.04,rise-drop*1.15),
             (run+.04,rise+.015),(run-.10,rise+.015),(-.14,drop*.85)]
        webframe=FrameAt(point(0,side*half,0,origin,sign),(0,side,0),(sign,0,0))
        kit.Profile(tag+'.Stringer%d'%side,STEEL,webframe,
                    Outline([(x,-side*sign*h) for x,h in web]),.010)
        for label,a,b in (('Top',(-.14,drop*.85),(run-.10,rise+.015)),
                          ('Bottom',(.10,.008),(run+.04,rise-drop*1.15))):
            beam_between(kit,tag+'.Stringer%d.%sFlange'%(side,label),STEEL,
                         point(a[0],side*(half+.034),a[1],origin,sign),
                         point(b[0],side*(half+.034),b[1],origin,sign),.068,.012)
        kit.Block(tag+'.FootPlate%d'%side, STEEL,
                  FloorFrame(point(-.03,side*(half+.045),0,origin,sign)),.28,.12,.016,Round=0)
        for j,x in enumerate((-.10,.05)):
            kit.Prism(tag+'.Anchor%d.%d'%(side,j),'BrushedSteel',
                      FloorFrame(point(x,side*(half+.058),.016,origin,sign)),.009,6,.012)
        kit.Block(tag+'.TopClip%d'%side,GRATE,
                  FloorFrame(point(run+.015,side*(half+.038),rise-.16,origin,sign)),.065,.075,.16,Round=0)
        for j in range(4):
            x=run*j/3
            bottom=g['foot'](x)
            kit.Cylinder(tag+'.Rail%d.Post%d'%(side,j),RAIL,
                         FrameAt(point(x,sy,bottom,origin,sign),(0,0,1)), R, g['top'](x)-bottom, Segments=16)
        # Straight tubular handrail and midrail matching post tops and landing guard elevations.
        xs=[0, run]
        kit.Pipe(tag+'.Rail%d.Handrail'%side,RAIL,[point(x,sy,g['top'](x),origin,sign) for x in xs], R, Segments=14)
        kit.Pipe(tag+'.Rail%d.Midrail'%side,RAIL,[point(x,sy,g['mid'](x),origin,sign) for x in xs],R*.88,Segments=14)
        if not start_landing:
            # Closed rounded D-return connecting top handrail smoothly down into midrail at the stair foot.
            zTop, zMid = g['top'](0), g['mid'](0)
            zMidC = .5 * (zTop + zMid)
            radZ = .5 * (zTop - zMid)
            retPts = [point(-.065 * math.sin(math.pi * k / 8), sy, zMidC + radZ * math.cos(math.pi * k / 8), origin, sign)
                      for k in range(9)]
            kit.Pipe(tag+'.Rail%d.BottomReturn'%side, RAIL, retPts, R*.92, Segments=12)
        kit.Weld(tag+'.Stringer%d'%side,tag+'.FootPlate%d'%side,tag+'.Rail%d.*'%side)
    for i in range(n-1):
        # Source's 32 mm overlapping treads: open grating, full-width rear bar,
        # a yellow bullnose with down-turned lip, and bolted carrier end plates.
        depth=tread+.032
        x=i*tread+depth/2-.032; z=(i+1)*pitch
        for j in range(9):
            y=-width/2+.05+j*(width-.10)/8
            kit.Block(tag+'.Tread%d.Bar%d'%(i,j),GRATE,FloorFrame(point(x+.012,y,z-.030,origin,sign)),
                      depth-.037,.008,.028,Round=0)
        for j in range(1,max(3,int(depth/.055))):
            dx=-depth/2+.038+j/max(3,int(depth/.055))*(depth-.048)
            kit.Block(tag+'.Tread%d.Cross%d'%(i,j),GRATE,FloorFrame(point(x+dx,0,z-.029,origin,sign)),
                      .005,width-.016,.028,Round=0)
        kit.Block(tag+'.Tread%d.Rear'%i,GRATE,FloorFrame(point(x+depth/2-.004,0,z-.032,origin,sign)),
                  .008,width-.004,.032,Round=0)
        kit.Block(tag+'.Tread%d.Nose'%i,RAIL,FloorFrame(point(x-depth/2+.021,0,z-.007,origin,sign)),
                  .042,width-.012,.008,Round=0)
        kit.Block(tag+'.Tread%d.NoseLip'%i,RAIL,FloorFrame(point(x-depth/2+.004,0,z-.034,origin,sign)),
                  .008,width-.012,.034,Round=0)
        for side in (-1,1):
            kit.Block(tag+'.Tread%d.Carrier%d'%(i,side),STEEL,
                      FloorFrame(point(x+.01,side*(width/2-.008),z-.052,origin,sign)),
                      depth*.90,.016,.052,Round=0)
            for j,dx in enumerate((-depth*.25,depth*.26)):
                kit.Prism(tag+'.Tread%d.Bolt%d.%d'%(i,side,j),'BrushedSteel',
                          FrameAt(point(x+dx,side*(width/2+.006),z-.028,origin,sign),(0,side,0)),
                          .0065,6,.008)
    kit.Weld(tag+'.Stringer*',tag+'.Tread*',tag+'.FootPlate*',tag+'.Rail*')
    return g


def Deck(kit, tag, x0, x1, y0, y1, z, guards, omit_posts=()):
    """Grated rectangle; guards are explicit edge segments (x,y endpoints)."""
    # Source deck: 140 mm rim girders, light cross-joists and open grating.
    for y in (y0+.018,y1-.018):
        kit.Block(tag+'.RimY%s'%y,STEEL,FloorFrame(((x0+x1)/2,y,z-.14)),x1-x0,.036,.14,Round=0)
    for x in (x0+.018,x1-.018):
        kit.Block(tag+'.RimX%s'%x,STEEL,FloorFrame((x,(y0+y1)/2,z-.14)),.036,y1-y0-.072,.14,Round=0)
    count=max(2,int((x1-x0)/.075))
    for i in range(1,count):
        x=x0+(x1-x0)*i/count
        kit.Block(tag+'.Grate%d'%i,GRATE,FloorFrame((x,(y0+y1)/2,z-.035)),.012,y1-y0-.072,.035,Round=.001)
    joists=max(2,int((x1-x0)/.42))
    for i in range(1,joists):
        x=x0+(x1-x0)*i/joists
        kit.Block(tag+'.Joist%d'%i,GRATE,FloorFrame((x,(y0+y1)/2,z-.0995)),.022,y1-y0-.072,.095,Round=0)
    posts=set(omit_posts)
    for idx,(a,b) in enumerate(guards):
        a=(a[0],a[1],z);b=(b[0],b[1],z)
        # Top/mid-rails are co-linear with the flight termination at deck elevation +1.06/+0.53.
        for h,label,r in ((1.06,'Top',R),(.53,'Mid',R*.88)):
            segment(kit,tag+'.Guard%d.%s'%(idx,label),RAIL,(a[0],a[1],z+h),(b[0],b[1],z+h),r)
        distance=math.hypot(b[0]-a[0],b[1]-a[1]); parts=max(1,math.ceil(distance/1.0))
        for j in range(parts+1):
            x=a[0]+(b[0]-a[0])*j/parts;y=a[1]+(b[1]-a[1])*j/parts
            key=(round(x,5),round(y,5))
            if key not in posts:
                kit.Cylinder(tag+'.Guard%d.Post%d'%(idx,j),RAIL,FrameAt((x,y,z),(0,0,1)),R,1.06,Segments=16)
                posts.add(key)
        beam_between(kit,tag+'.Toe%d'%idx,RAIL,(a[0],a[1],z+.05),(b[0],b[1],z+.05),.012,.10)
    kit.Weld(tag+'.*')


def Columns(kit,tag,xs,ys,height, size=.13):
    """Source's anchored W columns: plinth, base plate, wide flanges and four anchors."""
    half=size/2; flange=size*.92/2; web=size*.09/2; lip=size*.12
    section=[(-flange,-half),(flange,-half),(flange,-half+lip),(web,-half+lip),
             (web,half-lip),(flange,half-lip),(flange,half),(-flange,half),
             (-flange,half-lip),(-web,half-lip),(-web,-half+lip),(-flange,-half+lip)]
    for i,x in enumerate(xs):
        for j,y in enumerate(ys):
            name='%s.%d%d'%(tag,i,j)
            kit.Block(name+'.Plinth','PowderCoatGrey',FloorFrame((x,y,0)),size*2.1,size*2.1,.09,Round=0)
            kit.Block(name+'.Base',STEEL,FloorFrame((x,y,.09)),size*1.75,size*1.75,.018,Round=0)
            kit.Profile(name+'.WBeam',STEEL,FloorFrame((x,y,.108)),Outline(section),height-.108)
            for sx in (-1,1):
                for sy in (-1,1):
                    kit.Prism(name+'.Anchor%d%d'%(sx,sy),'BrushedSteel',
                              FloorFrame((x+sx*size*.68,y+sy*size*.68,.108)),.01,6,.014)
            for side in (-1,1):
                kit.Block(name+'.Stiffener%d'%side,STEEL,
                          FloorFrame((x,y+side*size*.56,.09)),.01,size*.35,.09,Round=0)
    kit.Weld(tag+'.*')


def StraightDeck(kit,tag,x0,x1,width,z,closed_end=True):
    w=width/2+.045
    guards=[((x0,-w),(x1,-w)),((x0,w),(x1,w))]
    if closed_end: guards.append(((x1,-w),(x1,w)))
    # Flight head posts already occupy both entrance corners.
    omitted=[(round(x0,5),round(-w,5)),(round(x0,5),round(w,5))]
    if not closed_end:
        omitted.extend(((round(x1,5),round(-w,5)),(round(x1,5),round(w,5))))
    Deck(kit,tag,x0,x1,-w,w,z,guards,omitted)
    Columns(kit,tag+'.Columns',(x0+.12,x1-.12),(-w+.10,w-.10),z-.14)


def BoltedFlange(kit,tag,center,axis,r,mat):
    # A hollow flange sleeve, the bolts are outside the bore, aligned to the line's own axis.
    frame=FrameAt(center,axis)
    Sleeve(kit,tag+'.Ring',center,axis,r+.0005,r*1.62,.035,mat,.003,24)
    for i in range(8):
        a=math.tau*i/8
        p=frame.Place((math.cos(a)*r*1.35, math.sin(a)*r*1.35,.035))
        kit.Cylinder(tag+'.Bolt%d'%i,'ForgedSteel',FrameAt(p,axis),.006,.008,Segments=6)


def PipeLine(kit,tag,a,b,r,mat,flanges=True):
    delta=tuple(b[i]-a[i] for i in range(3)); length=math.sqrt(sum(v*v for v in delta)); axis=tuple(v/length for v in delta)
    kit.Cylinder(tag+'.Pipe',mat,FrameAt(a,axis),r,length,Inner=r-.008,Segments=24)
    if flanges:
        for i,d in enumerate((.12,length-.16)):
            center=tuple(a[j]+axis[j]*d for j in range(3))
            BoltedFlange(kit,tag+'.Flange%d'%i,center,axis,r,mat)


def Valve(kit,tag,x,y,z,mat):
    # Compact handwheel valve mounted on a horizontal pipe. Static only.
    kit.Cylinder(tag+'.Body',mat,FrameAt((x,y-.10,z),(0,1,0)),.095,.20,Segments=24)
    kit.Cylinder(tag+'.Bonnet','ForgedSteel',FrameAt((x,y,z+.065),(0,0,1)),.055,.11,Segments=20)
    kit.Cylinder(tag+'.Stem','ForgedSteel',FrameAt((x,y,z+.16),(0,0,1)),.012,.13,Segments=16)
    kit.Cylinder(tag+'.Wheel',RAIL,FrameAt((x,y,z+.28),(0,0,1)),.15,.018,Inner=.13,Segments=32)
    for i in range(4):
        a=math.tau*i/4
        segment(kit,tag+'.Spoke%d'%i,RAIL,(x,y,z+.289),(x+.14*math.cos(a),y+.14*math.sin(a),z+.289),.008)
    kit.Weld(tag+'.*')


def PipeSleeper(kit):
    for y in (-.94,.94):
        kit.Block('PipeSupport.Sleeper%s'%y,'PowderCoatGrey',FloorFrame((0,y,0)),1.0,.20,.24,Round=.012)
        kit.Block('PipeSupport.Cap%s'%y,STEEL,FloorFrame((0,y,.24)),1.0,.18,.022,Round=.003)
    for i,(x,r,mat) in enumerate(((-.28,.068,'RobotYellow'),(.02,.056,'ContainerGreen'),(.28,.046,'AnodizedBlue'))):
        if i == 1:
            PipeLine(kit,'Line1.A',(x,-1.55,.265+r),(x,.52,.265+r),r,mat,False)
            PipeLine(kit,'Line1.B',(x,.72,.265+r),(x,1.55,.265+r),r,mat,False)
            for k,y in enumerate((-1.43,1.39)):
                BoltedFlange(kit,'Line1.Flange%d'%k,(x,y,.265+r),(0,1,0),r,mat)
        else:
            PipeLine(kit,'Line%d'%i,(x,-1.55,.265+r),(x,1.55,.265+r),r,mat)
        for y in (-.94,.94):
            kit.Block('PipeSupport.Shoe%d%s'%(i,y),STEEL,FloorFrame((x,y,.262)),r*1.3,.10,.003,Round=.001)
    Valve(kit,'WaterValve',.02,.62,.321,'ContainerGreen')


def WeldRailJunctions(kit):
    """Turn naked rail intersections and sharp corners into smooth N-junction tubular hubs.

    Keeps PipeSolid.Points and CylinderSolid.Frame/Height intact for CAD metadata & tests while
    trimming tessellation spans to C1-tangent ports and adding watertight smooth-min hubs.
    """
    from Assembly import PipeSolid, CylinderSolid

    def dist3(a, b):
        return math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2])

    def unit3(v):
        l = math.hypot(v[0], v[1], v[2])
        return (v[0]/l, v[1]/l, v[2]/l) if l > 1e-12 else (0.0, 0.0, 1.0)

    def pt_seg_closest(p, a, b):
        ab = (b[0]-a[0], b[1]-a[1], b[2]-a[2])
        ab2 = ab[0]*ab[0] + ab[1]*ab[1] + ab[2]*ab[2]
        if ab2 <= 1e-12:
            return 0.0, a, dist3(p, a)
        t = ((p[0]-a[0])*ab[0] + (p[1]-a[1])*ab[1] + (p[2]-a[2])*ab[2]) / ab2
        t = max(0.0, min(1.0, t))
        q = (a[0]+ab[0]*t, a[1]+ab[1]*t, a[2]+ab[2]*t)
        return t * math.sqrt(ab2), q, dist3(p, q)

    def seg_seg_closest(a, b, c, d):
        u = (b[0]-a[0], b[1]-a[1], b[2]-a[2])
        v = (d[0]-c[0], d[1]-c[1], d[2]-c[2])
        w = (a[0]-c[0], a[1]-c[1], a[2]-c[2])
        uu = u[0]*u[0]+u[1]*u[1]+u[2]*u[2]
        vv = v[0]*v[0]+v[1]*v[1]+v[2]*v[2]
        uv = u[0]*v[0]+u[1]*v[1]+u[2]*v[2]
        uw = u[0]*w[0]+u[1]*w[1]+u[2]*w[2]
        vw = v[0]*w[0]+v[1]*w[1]+v[2]*w[2]
        denom = uu*vv - uv*uv
        if denom < 1e-10:
            return None
        s = max(0.0, min(1.0, (uv*vw - vv*uw) / denom))
        t = max(0.0, min(1.0, (uu*vw - uv*uw) / denom))
        p = (a[0]+u[0]*s, a[1]+u[1]*s, a[2]+u[2]*s)
        q = (c[0]+v[0]*t, c[1]+v[1]*t, c[2]+v[2]*t)
        return s * math.sqrt(uu), t * math.sqrt(vv), p, q, dist3(p, q)

    straight_recs = []
    curved_recs = []
    for s in kit.Solids:
        if s.Material != RAIL:
            continue
        cap = s.Caption
        if not ('.Rail' in cap or '.Guard' in cap or '.InnerJoin' in cap):
            continue
        if isinstance(s, PipeSolid):
            s.Segments = 20
            if len(s.Points) == 2:
                a, b = s.Points
                straight_recs.append({'solid': s, 'a': a, 'b': b, 'r': float(s.Radius), 'len': dist3(a, b), 'splits': []})
            elif len(s.Points) > 2:
                curved_recs.append({'solid': s, 'pts': list(s.Points), 'r': float(s.Radius), 'trim0': 0.0, 'trim1': 0.0})
        elif isinstance(s, CylinderSolid) and s.Inner is None:
            s.Segments = 20
            a = s.Frame.Place((0.0, 0.0, float(s.Start)))
            b = s.Frame.Place((0.0, 0.0, float(s.Height)))
            straight_recs.append({'solid': s, 'a': a, 'b': b, 'r': float(s.Radius), 'len': dist3(a, b), 'splits': []})

    # Collect interior splits where endpoints or crossing lines meet straight segments.
    all_endpoints = []
    for rec in straight_recs:
        all_endpoints.append(rec['a'])
        all_endpoints.append(rec['b'])
    for crec in curved_recs:
        all_endpoints.append(crec['pts'][0])
        all_endpoints.append(crec['pts'][-1])

    for rec in straight_recs:
        for p in all_endpoints:
            t_m, _q, d = pt_seg_closest(p, rec['a'], rec['b'])
            if d < 0.0025 and 0.01 < t_m < rec['len'] - 0.01:
                rec['splits'].append(t_m)

    for i in range(len(straight_recs)):
        for j in range(i + 1, len(straight_recs)):
            ri, rj = straight_recs[i], straight_recs[j]
            hit = seg_seg_closest(ri['a'], ri['b'], rj['a'], rj['b'])
            if hit is None:
                continue
            ti, tj, _pi, _pj, d = hit
            if d < 0.0025:
                if 0.01 < ti < ri['len'] - 0.01:
                    ri['splits'].append(ti)
                if 0.01 < tj < rj['len'] - 0.01:
                    rj['splits'].append(tj)

    # Break straight segments into sub-spans at sorted unique splits.
    spans = []
    for rec in straight_recs:
        pts_t = [0.0]
        for t in sorted(rec['splits']):
            if t - pts_t[-1] > 0.005 and rec['len'] - t > 0.005:
                pts_t.append(t)
        pts_t.append(rec['len'])
        u = unit3((rec['b'][0]-rec['a'][0], rec['b'][1]-rec['a'][1], rec['b'][2]-rec['a'][2]))
        rec['subspans'] = []
        for k in range(len(pts_t) - 1):
            t0, t1 = pts_t[k], pts_t[k + 1]
            p0 = (rec['a'][0]+u[0]*t0, rec['a'][1]+u[1]*t0, rec['a'][2]+u[2]*t0)
            p1 = (rec['a'][0]+u[0]*t1, rec['a'][1]+u[1]*t1, rec['a'][2]+u[2]*t1)
            sp = {'rec': rec, 'p0': p0, 'p1': p1, 'u': u, 't0': t0, 't1': t1, 'len': t1 - t0, 'r': rec['r'], 'trim0': 0.0, 'trim1': 0.0}
            rec['subspans'].append(sp)
            spans.append(sp)

    # Group nodes within 1.5 mm.
    nodes = []
    def get_node(pt):
        for nd in nodes:
            if dist3(nd['pos'], pt) < 0.0015:
                return nd
        nd = {'pos': pt, 'branches': []}
        nodes.append(nd)
        return nd

    for sp in spans:
        get_node(sp['p0'])['branches'].append(('span', sp, 0, sp['u'], sp['r'], sp['len']))
        get_node(sp['p1'])['branches'].append(('span', sp, 1, (-sp['u'][0], -sp['u'][1], -sp['u'][2]), sp['r'], sp['len']))

    for crec in curved_recs:
        pts = crec['pts']
        u0 = unit3((pts[1][0]-pts[0][0], pts[1][1]-pts[0][1], pts[1][2]-pts[0][2]))
        u1 = unit3((pts[-2][0]-pts[-1][0], pts[-2][1]-pts[-1][1], pts[-2][2]-pts[-1][2]))
        get_node(pts[0])['branches'].append(('curve', crec, 0, u0, crec['r'], dist3(pts[0], pts[1]) * 2.0))
        get_node(pts[-1])['branches'].append(('curve', crec, 1, u1, crec['r'], dist3(pts[-1], pts[-2]) * 2.0))

    hubs_to_add = []
    for nd in nodes:
        br = nd['branches']
        if len(br) < 2:
            continue
        # Skip pure straight 2-way colinear splice of identical radius.
        if len(br) == 2:
            d12 = br[0][3][0]*br[1][3][0] + br[0][3][1]*br[1][3][1] + br[0][3][2]*br[1][3][2]
            if d12 < -0.996 and abs(br[0][4] - br[1][4]) < 2e-4:
                continue

        min_ang = math.pi
        has_non_collinear = False
        for i in range(len(br)):
            for j in range(i + 1, len(br)):
                dotij = max(-1.0, min(1.0, br[i][3][0]*br[j][3][0] + br[i][3][1]*br[j][3][1] + br[i][3][2]*br[j][3][2]))
                if dotij > -0.994:
                    has_non_collinear = True
                    ang = math.acos(dotij)
                    if ang < min_ang:
                        min_ang = ang
        r_max = max(b[4] for b in br)
        long_spans = [b[5] for b in br if b[5] >= 0.14]
        min_span = min(long_spans) if long_spans else min(b[5] for b in br)
        if not has_non_collinear:
            d_clear = r_max * 1.4
        else:
            d_clear = min(0.056, r_max / math.tan(max(0.28, min_ang * 0.5)) + r_max * 0.68)
        d_clear = min(d_clear, min_span * 0.38)
        trim_d = max(0.0, d_clear - 0.001)

        hub_branches = []
        tag_prefix = 'Rail'
        for kind, ref, end_idx, u_dir, rad, slen in br:
            is_short = slen < 0.14
            b_trim = 0.0 if is_short else trim_d
            b_stub = min(0.014, slen * 0.20) if is_short else (d_clear + rad)
            if kind == 'span':
                tag_prefix = ref['rec']['solid'].Caption.split('.')[0]
                if end_idx == 0:
                    ref['trim0'] = max(ref['trim0'], b_trim)
                else:
                    ref['trim1'] = max(ref['trim1'], b_trim)
            else:
                if end_idx == 0:
                    ref['trim0'] = max(ref['trim0'], b_trim)
                else:
                    ref['trim1'] = max(ref['trim1'], b_trim)
            hub_branches.append((u_dir, rad, b_stub))
        hubs_to_add.append((tag_prefix, nd['pos'], hub_branches))

    for rec in straight_recs:
        s = rec['solid']
        if isinstance(s, PipeSolid):
            segs = []
            for sp in rec['subspans']:
                u = sp['u']
                a_t = sp['trim0']
                b_t = sp['len'] - sp['trim1']
                if b_t - a_t > 0.002:
                    pa = (sp['p0'][0]+u[0]*a_t, sp['p0'][1]+u[1]*a_t, sp['p0'][2]+u[2]*a_t)
                    pb = (sp['p0'][0]+u[0]*b_t, sp['p0'][1]+u[1]*b_t, sp['p0'][2]+u[2]*b_t)
                    segs.append([pa, pb])
            s.TessSegments = segs
        else:
            start_off = float(s.Start)
            spans_z = []
            for sp in rec['subspans']:
                z0 = start_off + sp['t0'] + sp['trim0']
                z1 = start_off + sp['t1'] - sp['trim1']
                if z1 - z0 > 0.002:
                    spans_z.append((z0, z1))
            s.TessSpans = spans_z

    for crec in curved_recs:
        s = crec['solid']
        pts = list(crec['pts'])
        if crec['trim0'] > 1e-4:
            u0 = unit3((pts[1][0]-pts[0][0], pts[1][1]-pts[0][1], pts[1][2]-pts[0][2]))
            d0 = min(crec['trim0'], dist3(pts[0], pts[1]) * 0.45)
            pts[0] = (pts[0][0]+u0[0]*d0, pts[0][1]+u0[1]*d0, pts[0][2]+u0[2]*d0)
        if crec['trim1'] > 1e-4:
            u1 = unit3((pts[-2][0]-pts[-1][0], pts[-2][1]-pts[-1][1], pts[-2][2]-pts[-1][2]))
            d1 = min(crec['trim1'], dist3(pts[-1], pts[-2]) * 0.45)
            pts[-1] = (pts[-1][0]+u1[0]*d1, pts[-1][1]+u1[1]*d1, pts[-1][2]+u1[2]*d1)
        s.TessSegments = [pts]

    for idx, (prefix, pos, hbr) in enumerate(hubs_to_add):
        kit.JunctionHub('%s.RailHub%d' % (prefix, idx), RAIL, pos, hbr, Subdiv=3)


def WeldStairStructure(kit, *tags):
    # Join the flight-to-landing steel and yellow-paint weldments at their designed junctions.
    # Other assemblies (pipes, vessels and valves) remain separate and are still inspected separately.
    prefixes=tuple(tag+'.' for tag in tags)
    kit.WeldGroups=[g for g in kit.WeldGroups if not any(p.startswith(prefixes) for p in g)]
    kit.Weld(*(tag+'*' for tag in tags))


def BuildMezzanineIndustrialStair():
    kit=Part('MezzanineIndustrialStair','Industrial Mezzanine Stair and Catwalk',
             'Steel channel flight, open-grated treads, supported dual-height rails and grated landing',
             'A 1.92 m rise flight inspired by the source factory staircase.')
    g=Flight(kit,'Flight',1.92,.98,.27)
    StraightDeck(kit,'Landing',g['run'],g['run']+1.24,.98,1.92)
    WeldRailJunctions(kit)
    WeldStairStructure(kit,'Flight','Landing')
    kit.Note('Static scene prop, not a certified stair or construction drawing.')
    return kit


def BuildSwitchbackIndustrialStair():
    kit=Part('SwitchbackIndustrialStair','Industrial Switchback Stair Tower',
             'Two grated flights · open turn landing · four columns · connected yellow rails',
             'Two 1.48 m rise flights with a 180-degree turn landing.')
    width=.86; cy=.51
    lower=Flight(kit,'Lower',1.48,width,.26,(0,-cy,0))
    run=lower['run']; landlen=1.06; outer=cy+width/2+.045
    # West edge is deliberately open to both flights. Guard all remaining exposed landing edges.
    Deck(kit,'TurnLanding',run,run+landlen,-outer,outer,1.48,
         [((run,-outer),(run+landlen,-outer)),((run+landlen,-outer),(run+landlen,outer)),((run+landlen,outer),(run,outer))],
         ((round(run,5),round(-outer,5)),(round(run,5),round(outer,5))))
    upper=Flight(kit,'Upper',1.48,width,.26,(run,cy,1.48),-1,True)
    # Join the two inner flight rails across the narrow gap between stair mouths,
    # not across either walking opening. Endpoints coincide with the two posts.
    inner=cy-(width/2+.045)
    for level,label,rad in ((1.06,'Top',R),(.53,'Mid',R*.88)):
        segment(kit,'TurnLanding.InnerJoin.'+label,RAIL,(run,-inner,1.48+level),
                (run,inner,1.48+level),rad)
    # Top deck occupies x < 0, with the upper stair entry on y in [inner, outer], a guard closing [-outer, inner]
    # at x = 0, and the x = -1.12 front mouth fully open for flush mezzanine catwalk docking.
    Deck(kit,'TopLanding',-1.12,0,-outer,outer,2.96,
         [((-1.12,-outer),(0,-outer)),((-1.12,outer),(0,outer)),((0,-outer),(0,inner))],
         ((0,round(inner,5)),(0,round(outer,5))))
    Columns(kit,'TowerTop',(-1.0,),(-outer+.10,outer-.10),2.82,.14)
    Columns(kit,'TowerMid',(run+landlen-.12,),(-outer+.10,outer-.10),1.34,.14)
    for side in (-1,1):
        a=(-1.0,side*(outer-.10),.16); b=(-1.0,-side*(outer-.10),2.78)
        segment(kit,'TowerBrace%d.Rod'%side,GRATE,a,b,.0085)
        axis=tuple((b[i]-a[i])/math.dist(a,b) for i in range(3))
        mid=tuple((a[i]+b[i])/2-axis[i]*.08 for i in range(3))
        Sleeve(kit,'TowerBrace%d.Turnbuckle'%side,mid,axis,.0086,.018,.16,STEEL,0,12)
    WeldRailJunctions(kit)
    WeldStairStructure(kit,'Lower','Upper','TurnLanding','TopLanding','TowerTop','TowerMid','TowerBrace-1','TowerBrace1')
    kit.Note('Static scene prop; layout is not a code-compliance or structural certification.')
    return kit


def BuildIndustrialPipeCrossover():
    kit=Part('IndustrialPipeCrossover','Industrial Pipe Crossover Stair Bridge',
             'Twin stairs and open grated bridge over three colour-coded flanged pipes',
             'A matched pair of 1.38 m rise flights crossing a pipe header.')
    rise=1.38; width=.94; run=FlightGeometry(rise,width,.265)['run']; half=.59
    Flight(kit,'LeftFlight',rise,width,.265,(-half-run,0,0))
    Flight(kit,'RightFlight',rise,width,.265,(half+run,0,0),-1)
    StraightDeck(kit,'Bridge',-half,half,width,rise,False)
    PipeSleeper(kit)
    WeldRailJunctions(kit)
    WeldStairStructure(kit,'LeftFlight','RightFlight','Bridge')
    kit.Note('Decorative piping and railings, not a certified access bridge or pressure system.')
    return kit


def ExpansionLoop(kit,tag,origin,y,z,r,mat):
    ox,oy,oz=origin
    radius=.16
    top=z+.48
    pts=[(-1.75,z),(-.76,z)]
    def arc(cx,cz,a,b):
        for i in range(1,9):
            angle=a+(b-a)*i/8
            pts.append((cx+radius*math.cos(angle),cz+radius*math.sin(angle)))
    arc(-.76,z+radius,-math.pi/2,0)
    pts.append((-.60,top-radius))
    arc(-.44,top-radius,math.pi,math.pi/2)
    pts.append((.44,top))
    arc(.44,top-radius,math.pi/2,0)
    pts.append((.60,z+radius))
    arc(.76,z+radius,math.pi,math.pi*1.5)
    pts.append((1.75,z))
    kit.Pipe(tag+'.ExpansionLoop',mat,[(ox+x,oy+y,oz+h) for x,h in pts],r,Segments=20)
    for i,x in enumerate((-1.63,1.59)):
        BoltedFlange(kit,tag+'.Flange%d'%i,(ox+x,oy+y,oz+z),(1,0,0),r,mat)


def Rack(kit,tag='Rack',shift=(0,0,0)):
    ox,oy,oz=shift
    for x in (-1.25,1.25):
        for y in (-.68,.68):
            kit.Block(tag+'.Foot%s%s'%(x,y),STEEL,FloorFrame((ox+x,oy+y,oz)),.22,.22,.018,Round=.006)
            kit.Block(tag+'.Column%s%s'%(x,y),STEEL,FloorFrame((ox+x,oy+y,oz+.018)),.12,.12,2.32,Round=.004)
        for z in (1.45,2.25):
            kit.Block(tag+'.Cross%s%s'%(x,z),STEEL,FloorFrame((ox+x,oy,oz+z-.08)),.12,1.48,.14,Round=.004)
    for i,(y,z,r,mat) in enumerate(((-.43,1.45,.07,'RobotYellow'),(0,1.45,.055,'ContainerGreen'),(.43,1.45,.045,'AnodizedBlue'),(-.25,2.25,.055,'SignalRed'),(.28,2.25,.048,'ContainerGreen'))):
        if i == 3:
            ExpansionLoop(kit,tag+'.Line%d'%i,shift,y,z+r+.063,r,mat)
        else:
            PipeLine(kit,tag+'.Line%d'%i,(ox-1.75,oy+y,oz+z+r+.063),(ox+1.75,oy+y,oz+z+r+.063),r,mat)
        for x in (-1.25,1.25):
            kit.Block(tag+'.Shoe%d%s'%(i,x),STEEL,FloorFrame((ox+x,oy+y,oz+z+.060)),.12,r*1.3,.003,Round=.001)
    for y in (-.68,.68):
        beam_between(kit,tag+'.Tie%s'%y,STEEL,(ox-1.25,oy+y,oz+2.27),(ox+1.25,oy+y,oz+2.27),.06,.06)
    kit.Weld(tag+'.Foot*',tag+'.Column*',tag+'.Cross*',tag+'.Tie*')


def BuildIndustrialPipeRack():
    kit=Part('IndustrialPipeRack','Two-Tier Industrial Pipe Rack',
             'Structural portal frames · five colour-coded lines · bolted flanges',
             'A two-level pipe rack inspired by the source factory system.')
    Rack(kit)
    kit.Note('Static scene prop; pipe colours are illustrative and convey no actual fluid or pressure rating.')
    return kit


def Manifold(kit,tag='Skid',origin=(0,0,0)):
    ox,oy,oz=origin
    for y in (-.43,.43):
        kit.Block(tag+'.BaseRail%s'%y,STEEL,FloorFrame((ox,oy+y,oz)),2.3,.10,.12,Round=.006)
    for x in (-1.05,1.05):
        kit.Block(tag+'.EndRail%s'%x,STEEL,FloorFrame((ox+x,oy,oz)),.10,.86,.12,Round=.006)
    kit.Cylinder(tag+'.Vessel','GalvanisedSteel',FrameAt((ox-.65,oy,oz+.27),(0,0,1)),.26,1.35,Segments=36)
    kit.Cylinder(tag+'.VesselTop','GalvanisedSteel',FrameAt((ox-.65,oy,oz+1.62),(0,0,1)),.245,.035,Segments=36)
    kit.Block(tag+'.VesselCross',STEEL,FloorFrame((ox-.65,oy,oz+.08)),.11,.86,.04,Round=.002)
    for x in (-.80,-.50):
        kit.Block(tag+'.VesselLeg%s'%x,STEEL,FloorFrame((ox+x,oy,oz+.12)),.08,.14,.17,Round=.004)
    PipeLine(kit,tag+'.Header',(ox-.39,oy,oz+.55),(ox+1.25,oy,oz+.55),.075,'AnodizedBlue')
    for x in (.18,.78):
        kit.Block(tag+'.HeaderPost%s'%x,STEEL,FloorFrame((ox+x,oy+.43,oz+.12)),.07,.07,.355,Round=.004)
        kit.Block(tag+'.HeaderSaddle%s'%x,STEEL,FloorFrame((ox+x,oy+.21,oz+.445)),.07,.44,.03,Round=.003)
    for i,x in enumerate((-.12,.22,.56,.90)):
        PipeLine(kit,tag+'.Branch%d.A'%i,(ox+x,oy-.60,oz+.55),(ox+x,oy-.42,oz+.55),.04,'AnodizedBlue',False)
        PipeLine(kit,tag+'.Branch%d.B'%i,(ox+x,oy-.22,oz+.55),(ox+x,oy+.02,oz+.55),.04,'AnodizedBlue',False)
        Valve(kit,tag+'.Valve%d'%i,ox+x,oy-.32,oz+.55,'AnodizedBlue')
    kit.Weld(tag+'.BaseRail*',tag+'.EndRail*',tag+'.VesselLeg*',tag+'.VesselCross',tag+'.Vessel*',tag+'.HeaderPost*',tag+'.HeaderSaddle*')
    kit.Weld(tag+'.Header.Pipe',tag+'.Branch*.B.Pipe',tag+'.Vessel')


def BuildIndustrialManifoldSkid():
    kit=Part('IndustrialManifoldSkid','Industrial Pressure Vessel and Manifold Skid',
             'Vertical vessel, four-branch header, flanges and handwheel valves on a steel skid',
             'Visual industrial manifold prop adapted from the factory source.')
    Manifold(kit)
    kit.Note('Static visual prop; not a pressure-vessel design or functional valve assembly.')
    return kit


def BuildIndustrialFactoryBay():
    kit=Part('IndustrialFactoryBay','Integrated Factory Stair and Pipe Bay',
             'Grated mezzanine stair beside two-tier overhead piping and a manifold skid',
             'Combined factory module based on the source integrated bay layout.')
    g=Flight(kit,'BayFlight',1.92,.98,.27,(0,-1.45,0))
    w=.98/2+.045; y=-1.45
    Deck(kit,'BayLanding',g['run'],g['run']+1.24,y-w,y+w,1.92,
         [((g['run'],y-w),(g['run']+1.24,y-w)),((g['run'],y+w),(g['run']+1.24,y+w)),((g['run']+1.24,y-w),(g['run']+1.24,y+w))],
         ((round(g['run'],5),round(y-w,5)),(round(g['run'],5),round(y+w,5))))
    Columns(kit,'BaySupports',(g['run']+.12,g['run']+1.12),(y-w+.10,y+w-.10),1.78)
    Rack(kit,'BayRack',(1.20,1.10,0))
    Manifold(kit,'BaySkid',(4.40,1.05,0))
    WeldRailJunctions(kit)
    WeldStairStructure(kit,'BayFlight','BayLanding','BaySupports')
    kit.Note('Static illustrative factory module, not a certified installation.')
    return kit


IndustrialFactoryBuilders=(BuildMezzanineIndustrialStair,BuildSwitchbackIndustrialStair,
                           BuildIndustrialPipeCrossover,BuildIndustrialPipeRack,
                           BuildIndustrialManifoldSkid,BuildIndustrialFactoryBay)

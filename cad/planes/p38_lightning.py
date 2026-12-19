"""SolidArc parametric CAD design: Lockheed P-38J Lightning Twin-Boom WW2 Fighter (11.53 m long, 15.85 m span)."""

from __future__ import annotations

import math
import aero_cad as C
from aero_cad import G, Air, TaggedPart, from_frontier, lerp

# Central pilot nacelle pod stations (z in [-0.20, +5.75])
POD_STATIONS = [
    {'u': 0.00, 'z': -0.25, 'cy': 1.98, 'rx': 0.08, 'ryTop': 0.18, 'ryBot': 0.16},
    {'u': 0.16, 'z': 0.72,  'cy': 1.96, 'rx': 0.40, 'ryTop': 0.50, 'ryBot': 0.46},
    {'u': 0.42, 'z': 2.28,  'cy': 1.96, 'rx': 0.58, 'ryTop': 0.62, 'ryBot': 0.58},
    {'u': 0.68, 'z': 3.84,  'cy': 1.92, 'rx': 0.56, 'ryTop': 0.58, 'ryBot': 0.56},
    {'u': 0.84, 'z': 4.80,  'cy': 1.88, 'rx': 0.44, 'ryTop': 0.44, 'ryBot': 0.44},
    {'u': 0.94, 'z': 5.40,  'cy': 1.86, 'rx': 0.28, 'ryTop': 0.28, 'ryBot': 0.28},
    {'u': 1.00, 'z': 5.76,  'cy': 1.86, 'rx': 0.05, 'ryTop': 0.05, 'ryBot': 0.05},
]

# Twin tail boom stations (z in [-5.75, +4.45]) — offset laterally to x = +/- 2.48 m!
def _boom_stations(x_off: float):
    raw = [
        {'u': 0.00, 'z': -5.75, 'cy': 2.02, 'rx': 0.08, 'ryTop': 0.24, 'ryBot': 0.18},
        {'u': 0.12, 'z': -4.52, 'cy': 2.02, 'rx': 0.22, 'ryTop': 0.36, 'ryBot': 0.30},
        {'u': 0.32, 'z': -2.48, 'cy': 2.02, 'rx': 0.32, 'ryTop': 0.44, 'ryBot': 0.38},
        {'u': 0.52, 'z': -0.44, 'cy': 2.02, 'rx': 0.40, 'ryTop': 0.50, 'ryBot': 0.44},
        {'u': 0.72, 'z': 1.60,  'cy': 2.00, 'rx': 0.48, 'ryTop': 0.56, 'ryBot': 0.52},
        {'u': 0.88, 'z': 3.22,  'cy': 1.98, 'rx': 0.46, 'ryTop': 0.52, 'ryBot': 0.52},
        {'u': 0.96, 'z': 4.04,  'cy': 1.96, 'rx': 0.38, 'ryTop': 0.40, 'ryBot': 0.42},
        {'u': 1.00, 'z': 4.45,  'cy': 1.96, 'rx': 0.34, 'ryTop': 0.34, 'ryBot': 0.34},
    ]
    return raw


def _add_offset_boom(part: TaggedPart, prefix: str, ev: C.FuselageEval, y_sa: float, bands, half_steps: int = 22):
    """Loft a multi-band streamlined tail boom shifted laterally by `y_sa` (port +Y in SolidArc)."""
    for bi, (u0, u1, mat, nu) in enumerate(bands):
        secs = []
        for iu in range(nu + 1):
            u = lerp(u0, u1, iu / nu)
            st = ev.sample(u)
            _x, pts = ev.ring_2d(u, half_steps=half_steps)
            shifted = [(py + y_sa, pz) for (py, pz) in pts]
            secs.append((G.EnsureCounterClockwise(G.PolygonLoop(shifted)), st['z']))
        bf = G.FrameAt((0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        part.Loft(f'{prefix}.B{bi}', mat, bf, secs, MatchVertices=True)


def build(include_detached: bool = False) -> TaggedPart:
    part = TaggedPart(
        'P38J_Lightning',
        'Lockheed P-38J Lightning — WW2 Twin-Boom Fighter',
        'Unmistakable twin-boom D-Day fighter-bomber · 11.53 m long, 15.85 m span · bare-aluminum '
        'airframe with D-Day invasion stripes, central pilot pod armed with 1× 20 mm cannon + '
        '4× .50-cal M2 Brownings, olive anti-glare nose, framed bubble canopy, twin Allison V-1710 '
        'booms with yellow spinners, counter-rotating 3-blade props, deep chin intercooler beards, '
        'bulbous side radiator scoops, dorsal turbosuperchargers, twin oval fins bridged by a '
        'straight tailplane, underwing drop tanks, and grounded tricycle landing gear.',
    )

    BOOM_X = 2.46
    ev_pod = C.FuselageEval(POD_STATIONS)
    ev_boom = C.FuselageEval(_boom_stations(0.0))

    with part.group('Body', crease=48.0):
        # 1. Central pilot nacelle pod (bare aluminum + olive anti-glare + dark nose cap)
        pod_bands = [
            (0.00, 0.72, 'aluBare', 18),
            (0.72, 0.77, 'white', 3),
            (0.77, 0.90, 'aluBare', 8),
            (0.90, 0.999, 'stealthDark', 8),
        ]
        ev_pod.add_segmented_hull(part, 'Pod', pod_bands, half_steps=26, crease=48.0)
        ev_pod.add_surface_patch(part, 'Pod.AntiGlare', 'olive', 0.62, 0.91, 0.68, 1.0, nu=14, nv=10, thickness=0.010, side=0)

        # Concentrated nose armament: 1× 20 mm Hispano AN/M2 + 4× .50-cal Brownings!
        part.Pipe('Pod.Cannon20', 'gunmetal',
                  [from_frontier(0.0, 1.88, 5.10), from_frontier(0.0, 1.88, 6.26)], 0.036, Segments=12)
        for gi, (gx, gy, gl) in enumerate(((-0.14, 1.96, 5.96), (0.14, 1.96, 5.96), (-0.18, 1.80, 5.88), (0.18, 1.80, 5.88))):
            part.Pipe(f'Pod.MG{gi}', 'gunmetal',
                      [from_frontier(gx, gy, 5.15), from_frontier(gx, gy, gl)], 0.024, Segments=10)

        # Framed bubble P-38 greenhouse canopy on top of central pod
        can_x0, can_x1 = 0.85, 3.65
        can_base_z = 2.40
        can_f = G.FrameAt((can_x0, 0.0, can_base_z), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        can_secs = []
        n_c = 18
        for i in range(n_c):
            t = i / (n_c - 1)
            rx = max(0.018, 0.42 * (math.sin(t * math.pi) ** 0.50))
            rz = max(0.018, 0.62 * (math.sin((t ** 0.72) * math.pi) ** 0.54))
            pts = Air.Oval(rx, rz, 0.0, 32, Power=2.25, Crown=1.0, Keel=0.14)
            can_secs.append((G.EnsureCounterClockwise(G.PolygonLoop(pts)), t * (can_x1 - can_x0)))
        part.Loft('Canopy.Glass', 'cockpitTint', can_f, can_secs, MatchVertices=True)
        part.Block('Canopy.Dash', 'dash',
                   G.FrameAt((2.95, 0.0, 2.38), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)), 0.34, 0.42, 0.16, Round=0.03)
        part.Block('Canopy.Seat', 'leather',
                   G.FrameAt((1.95, 0.0, 2.66), G.Normalize((0.94, 0.0, 0.32)), (0.0, 1.0, 0.0)), 0.30, 0.34, 0.06, Round=0.03)

        def cp(tv: float, ang: float, pad: float = 0.012):
            rx = max(0.018, 0.42 * (math.sin(tv * math.pi) ** 0.50)) + pad
            rz = max(0.018, 0.62 * (math.sin((tv ** 0.72) * math.pi) ** 0.54)) + pad
            return (lerp(can_x0, can_x1, tv), rx * Air.Fair(math.cos(ang), 2.25), can_base_z + rz * Air.Fair(math.sin(ang), 2.25))

        for hi, th in enumerate((0.76, 0.52, 0.28)):
            part.Pipe(f'Canopy.Arch{hi}', 'aluBare', [cp(th, i * math.pi / 22.0) for i in range(23)], 0.024, Segments=10)
        for side in (-1, 1):
            part.Pipe(f'Canopy.Sill{side:+d}', 'aluBare', [cp(i / 16.0, 0.05 if side == 1 else math.pi - 0.05) for i in range(1, 16)], 0.024, Segments=10)
        part.Pipe('Canopy.Mast', 'gunmetal',
                  [from_frontier(0.0, 2.48, 0.65), from_frontier(0.0, 3.32, 0.48)], 0.018, Segments=8)

        # Grounded nose tricycle landing gear (wheel bottom = 1.48 - 1.18 - 0.30 = 0.00!)
        C.add_cad_landing_gear(
            part, 'NoseGear', from_frontier(0.0, 1.48, 3.72),
            1.18, 0.30, 0.16, 1, 'dull', 'tire', 'polished',
            (0.0, 0.0, 0.0), door_side=1, door_mat='aluBare',
        )

        # 2. Twin slender Allison V-1710 tail booms with D-Day invasion stripes, yellow spinners & scoops!
        boom_bands = [
            (0.00, 0.14, 'aluBare', 8),
            (0.14, 0.20, 'white', 3),
            (0.20, 0.26, 'black', 3),
            (0.26, 0.32, 'white', 3),
            (0.32, 0.38, 'black', 3),
            (0.38, 0.44, 'white', 3),
            (0.44, 0.88, 'aluBare', 16),
            (0.88, 0.999, 'yellow', 8),
        ]
        for side in (-1, 1):
            bx = side * BOOM_X
            _add_offset_boom(part, f'Boom{side:+d}', ev_boom, bx, boom_bands, half_steps=24)
            # Olive anti-glare strip on inboard top of forward engine nacelle
            part.Block(f'Boom{side:+d}.Glare', 'olive',
                       G.FrameAt(from_frontier(bx, 2.46, 2.68), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                       2.10, 0.38, 0.12, Round=0.05)
            # Iconic P-38J deep chin "beard" intercooler scoop under each prop!
            C.add_scoop_fairing(part, f'Boom{side:+d}.Beard', 'aluBare', 'void',
                                from_frontier(bx, 1.38, 3.62), 0.56, 0.44, 1.95, segs=26)
            # Dorsal turbosupercharger blister housing aft of wing on top of boom
            C.add_teardrop_fairing(part, f'Boom{side:+d}.Turbo', 'exhaust',
                                   from_frontier(bx, 2.52, -0.35), 1.55, 0.22, 0.18, segs=20, n_stations=8)
            part.Cylinder(f'Boom{side:+d}.TurboWheel', 'gunmetal',
                          G.FrameAt(from_frontier(bx, 2.62, -0.35), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                          0.16, 0.06, Segments=16)
            # Signature twin bulbous oval side radiator scoops flanking each aft boom!
            for sc_s in (-1, 1):
                C.add_teardrop_fairing(part, f'Boom{side:+d}.RadScoop{sc_s:+d}', 'aluBare',
                                       from_frontier(bx + sc_s * 0.42, 2.02, -2.05), 2.15, 0.24, 0.36, segs=24, n_stations=12)
                part.Cylinder(f'Boom{side:+d}.RadMouth{sc_s:+d}', 'void',
                              G.FrameAt(from_frontier(bx + sc_s * 0.44, 2.02, -1.12), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                              0.18, 0.06, Segments=16)
            # Yellow spinner + counter-rotating 3-blade prop
            C.add_cad_propeller(
                part, f'Prop{side:+d}', from_frontier(bx, 1.96, 4.45),
                1.72, 3, 'prop', 'yellow', 'propTip',
                style='hydromatic', spinner_r=0.36, spinner_len=0.82, chord_mul=0.19,
                yaw_offset=0.25 if side == 1 else 0.78, hand=side,
            )
            # Grounded main tricycle landing gear under each boom (wheel bottom = 1.52 - 1.14 - 0.38 = 0.00!)
            C.add_cad_landing_gear(
                part, f'MainGear{side:+d}', from_frontier(bx, 1.52, 0.85),
                1.14, 0.38, 0.20, 1, 'dull', 'tire', 'polished',
                (0.0, 0.0, 0.0), door_side=side, door_mat='aluBare',
            )
            # Iconic symmetrical oval P-38 vertical fin (extends BOTH above and below boom!)
            C.add_cleaved_tailfin(
                part, f'Tail.VStabUp{side:+d}', from_frontier(bx, 2.02, -4.72),
                1.72, 1.88, 0.62, -0.22, 'aluBare',
                thick_ratio=0.09, dorsal_fillet=True, rounded_tip=True, beacon=False,
                rudder_frac=0.38, rudder_angle_deg=0.0, actuators=1, root_bury=0.18,
            )
            C.add_teardrop_fairing(part, f'Tail.VStabLo{side:+d}', 'aluBare',
                                   from_frontier(bx, 1.68, -5.05), 1.52, 0.085, 0.42, segs=18, n_stations=10)
            # High-contrast black unit fin triangle panel
            for fs in (-1, 1):
                tf = G.FrameAt((-5.02, bx + fs * 0.085, 2.86), (0.0, float(fs), 0.0), (1.0, 0.0, 0.0))
                part.Block(f'Tail.Stripe{side:+d}_{fs:+d}', 'black', tf, 0.68, 0.56, 0.016, Round=0.04)

        # 3. Straight horizontal stabilizer & elevator bridging the two oval tail booms!
        C.add_cleaved_wing(
            part, 'Tail.HStabBridge', from_frontier(-BOOM_X, 2.24, -4.92),
            1, BOOM_X * 2.0, 1.24, 1.24, 0.0, 0.0, 0.090, 'aluBare',
            camber=0.0, steps=16, rounded_tip=False,
            elevator={'in': 0.04, 'out': 0.96, 'hinge': 0.66, 'deflect': 0.0},
            twist_root=0.0, twist_tip=0.0, root_bury=0.22,
        )
        # Small outer oval tailplane tip extensions past each boom
        for side in (-1, 1):
            C.add_banded_wing(
                part, f'Tail.HStabTip{side:+d}', from_frontier(side * BOOM_X, 2.24, -4.92),
                side, 0.55, 1.18, 0.32, 0.0, 0.0, 0.085, [(0.0, 1.0, 'aluBare')],
                elliptical=True, camber=0.0, steps=12, n_span=8, root_bury=0.12,
            )

        # 4. Long-span tapered P-38 wings with D-Day invasion stripes + inboard drop tanks!
        outer_bands = [
            (0.00, 0.08, 'aluBare'),
            (0.08, 0.16, 'white'),
            (0.16, 0.24, 'black'),
            (0.24, 0.32, 'white'),
            (0.32, 0.40, 'black'),
            (0.40, 0.48, 'white'),
            (0.48, 1.00, 'aluBare'),
        ]
        for side in (-1, 1):
            # Inner center wing section connecting central pod to boom
            C.add_banded_wing(
                part, f'Wing.In{side:+d}', from_frontier(side * 0.46, 1.92, 1.96),
                side, BOOM_X - 0.46, 2.86, 2.58, -0.10, 0.04, 0.145, [(0.0, 1.0, 'aluBare')],
                elliptical=False, camber=0.022, steps=18, n_span=10, root_bury=0.24,
            )
            # Outer tapered striped wing outboard of each boom
            _rle, wst, wf, _eval_w = C.add_banded_wing(
                part, f'Wing.Out{side:+d}', from_frontier(side * BOOM_X, 1.96, 1.88),
                side, 7.92 - BOOM_X, 2.54, 1.02, -0.45, 0.56, 0.130, outer_bands,
                elliptical=False, camber=0.022, steps=18, n_span=20, root_bury=0.26,
            )
            if side == 1:
                C.add_wing_roundel(part, 'Roundel.WingPort', wf, wst, side, 3.35, 0.44, 0.68, camber=0.022, steps=18)
            # Twin 165-gal teardrop bare-aluminum drop tanks inboard of booms
            tx = side * 1.48
            C.add_teardrop_fairing(part, f'DropTank.Pylon{side:+d}', 'dull',
                                   from_frontier(tx, 1.62, 1.62), 0.92, 0.055, 0.28, segs=14, n_stations=6)
            C.add_teardrop_fairing(part, f'DropTank.Body{side:+d}', 'aluBare',
                                   from_frontier(tx, 1.24, 1.62), 2.55, 0.30, 0.30, segs=28, n_stations=14)

    return part

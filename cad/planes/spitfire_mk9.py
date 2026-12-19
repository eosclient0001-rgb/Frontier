"""SolidArc parametric CAD design: Supermarine Spitfire Mk IX WW2 Fighter (9.47 m long, 11.23 m span)."""

from __future__ import annotations

import math
import aero_cad as C
from aero_cad import G, Air, Assembly, TaggedPart, from_frontier, lerp

# Level flight fuselage stations (z in [-4.74, +4.73], centered around wing root)
STATIONS = [
    {'u': 0.00, 'z': -4.74, 'cy': 1.24, 'rx': 0.06, 'ryTop': 0.22, 'ryBot': 0.16},
    {'u': 0.16, 'z': -3.22, 'cy': 1.22, 'rx': 0.22, 'ryTop': 0.40, 'ryBot': 0.30},
    {'u': 0.36, 'z': -1.32, 'cy': 1.20, 'rx': 0.38, 'ryTop': 0.52, 'ryBot': 0.42},
    {'u': 0.54, 'z': 0.38,  'cy': 1.18, 'rx': 0.46, 'ryTop': 0.58, 'ryBot': 0.48},
    {'u': 0.68, 'z': 1.70,  'cy': 1.18, 'rx': 0.45, 'ryTop': 0.56, 'ryBot': 0.50},
    {'u': 0.84, 'z': 3.22,  'cy': 1.18, 'rx': 0.39, 'ryTop': 0.48, 'ryBot': 0.48},
    {'u': 0.94, 'z': 4.16,  'cy': 1.18, 'rx': 0.34, 'ryTop': 0.38, 'ryBot': 0.40},
    {'u': 0.985, 'z': 4.59, 'cy': 1.18, 'rx': 0.32, 'ryTop': 0.33, 'ryBot': 0.33},
    {'u': 1.00, 'z': 4.73,  'cy': 1.18, 'rx': 0.31, 'ryTop': 0.31, 'ryBot': 0.31},
]


def build(include_detached: bool = False) -> TaggedPart:
    part = TaggedPart(
        'Spitfire_MkIX',
        'Supermarine Spitfire Mk IX — WW2 D-Day Fighter',
        'Iconic British single-seat interceptor · 9.47 m long, 11.23 m span · true elliptical '
        'Mitchell airfoil wings and horizontal tailplanes with D-Day black-and-white invasion '
        'stripes, Rolls-Royce Merlin 66 two-stage nose with 6/side fishtail exhausts, sleek white '
        'spinner & 4-blade Rotol prop, twin 20 mm Hispano cannons, asymmetric underwing radiator & '
        'oil-cooler baths, framed Malcolm-hood teardrop canopy, and RAF roundels.',
    )
    ev = C.FuselageEval(STATIONS)

    with part.group('Body', crease=48.0):
        # 1. Slender segmented fuselage with D-Day aft invasion stripes & crisp Sky/white tail band
        bands = [
            (0.00, 0.16, 'skinA', 8),
            (0.16, 0.21, 'white', 3),   # Classic RAF sky/white fuselage band
            (0.21, 0.25, 'black', 3),
            (0.25, 0.29, 'white', 3),
            (0.29, 0.33, 'black', 3),
            (0.33, 0.37, 'white', 3),
            (0.37, 0.72, 'skinA', 16),
            (0.72, 0.999, 'skinB', 14), # Distinct slightly darker Merlin nose camo contrast
        ]
        ev.add_segmented_hull(part, 'Hull', bands, half_steps=26, crease=48.0)

        # Conformal curved matte anti-glare upper cowling & pale belly
        ev.add_surface_patch(part, 'Hull.AntiGlare', 'interior', 0.64, 0.94, 0.74, 1.0, nu=16, nv=10, thickness=0.009, side=0)
        for side in (-1, 1):
            ev.add_surface_patch(part, f'Hull.Belly{side:+d}', 'belly', 0.37, 0.94, 0.0, 0.32, nu=18, nv=10, thickness=0.009, side=side)
            # 6-per-side sculpted fishtail Merlin exhaust stubs on beveled fairing plate
            ev.add_surface_patch(part, f'Exhaust.Plate{side:+d}', 'gunmetal', 0.74, 0.92, 0.56, 0.68, nu=10, nv=6, thickness=0.012, side=side)
            for k in range(6):
                ex = 3.88 - k * 0.255
                eu = ev.u_at_x(ex)
                p0 = ev.pt_sa(eu, 0.62, side)
                axis = G.Normalize((-0.78, side * 0.62, -0.06))
                sf = G.FrameAt((p0[0] + 0.01, p0[1] - side * 0.01, p0[2]), axis, (0.0, 0.0, 1.0))
                part.Cylinder(f'Exhaust.Stack{side:+d}_{k}', 'exhaust', sf, 0.036, 0.165, Inner=0.024, Segments=12)
            # Plane-fitted RAF fuselage roundel
            C.add_fuselage_roundel(part, f'Roundel.Hull{side:+d}', ev, -1.62, 1.22, side, 0.34)

        # Elongated chin carburetor intake scoop (distinctive two-stage Merlin 66 feature!)
        C.add_scoop_fairing(part, 'Scoop.Carb', 'belly', 'gunmetal',
                            from_frontier(0.0, 0.72, 3.05), 0.22, 0.18, 1.65, segs=24)

        # 2. Framed rounded Malcolm-hood teardrop canopy + cockpit interior + radio mast
        can_x0, can_x1 = -1.05, 0.98
        can_base_z = 1.62
        can_f = G.FrameAt((can_x0, 0.0, can_base_z), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        n_c = 20
        can_secs = []
        for i in range(n_c):
            t = i / (n_c - 1)
            rx = max(0.014, 0.31 * (math.sin(t * math.pi) ** 0.56))
            rz = max(0.014, 0.48 * (math.sin((t ** 0.68) * math.pi) ** 0.58))
            pts = Air.Oval(rx, rz, 0.0, 32, Power=2.15, Crown=1.0, Keel=0.14)
            can_secs.append((G.EnsureCounterClockwise(G.PolygonLoop(pts)), t * (can_x1 - can_x0)))
        part.Loft('Canopy.Glass', 'cockpitTint', can_f, can_secs, MatchVertices=True)

        # Internal cockpit coaming, seat armor & leather headrest
        part.Block('Canopy.Dash', 'dash',
                   G.FrameAt((0.42, 0.0, 1.56), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)), 0.28, 0.28, 0.14, Round=0.03)
        part.Block('Canopy.Armor', 'interior',
                   G.FrameAt((-0.18, 0.0, 1.78), G.Normalize((0.95, 0.0, 0.30)), (0.0, 1.0, 0.0)), 0.24, 0.28, 0.04, Round=0.03)
        part.Block('Canopy.Headrest', 'leather',
                   G.FrameAt((-0.14, 0.0, 1.92), G.Normalize((0.95, 0.0, 0.30)), (0.0, 1.0, 0.0)), 0.16, 0.10, 0.04, Round=0.03)

        def can_pt(t_val: float, ang: float, pad: float = 0.0):
            tv = max(0.0, min(1.0, t_val))
            rx = max(0.014, 0.31 * (math.sin(tv * math.pi) ** 0.56))
            rz = max(0.014, 0.48 * (math.sin((tv ** 0.68) * math.pi) ** 0.58))
            return (lerp(can_x0, can_x1, tv), (rx + pad) * Air.Fair(math.cos(ang), 2.15), can_base_z + (rz + pad) * Air.Fair(math.sin(ang), 2.15))

        # Three crisp rounded canopy frame hoop arches (windscreen bow, sliding hoop, rear fairing bow)
        for hi, th in enumerate((0.76, 0.44, 0.22)):
            hpts = [can_pt(th, i * math.pi / 22.0, 0.012) for i in range(23)]
            part.Pipe(f'Canopy.Arch{hi}', 'skinA', hpts, 0.020, Segments=10)
        for side in (-1, 1):
            spts = [can_pt(i / 18.0, 0.06 if side == 1 else math.pi - 0.06, 0.010) for i in range(1, 18)]
            part.Pipe(f'Canopy.Sill{side:+d}', 'skinA', spts, 0.022, Segments=10)
        # Tall tapered Spitfire dorsal radio mast
        part.Pipe('Canopy.Mast', 'skinA',
                  [from_frontier(0.0, 1.66, -1.28), from_frontier(0.0, 2.48, -1.42)], 0.020, Segments=10)

        # 3. Crisp white parabolic spinner + 4-blade Rotol propeller with yellow tips
        C.add_cad_propeller(
            part, 'Prop', from_frontier(0.0, 1.18, 4.73),
            1.66, 4, 'prop', 'white', 'propTip',
            style='cuffed', spinner_r=0.33, spinner_len=0.78, chord_mul=0.185, yaw_offset=0.52,
        )

        # 4. Sweeping Karman root fillet + TRUE ELLIPTICAL MITCHELL WINGS with D-Day invasion stripes!
        C.add_teardrop_fairing(part, 'Karman.Root', 'skinA',
                               from_frontier(0.0, 0.90, 0.92), 3.35, 0.62, 0.28, segs=32, n_stations=14)
        wing_bands = [
            (0.00, 0.14, 'skinA'),
            (0.14, 0.21, 'white'),
            (0.21, 0.28, 'black'),
            (0.28, 0.35, 'white'),
            (0.35, 0.42, 'black'),
            (0.42, 0.49, 'white'),
            (0.49, 0.72, 'skinB'),
            (0.72, 1.00, 'skinA'),
        ]
        for side in (-1, 1):
            _rle, wst, wf, eval_w = C.add_banded_wing(
                part, f'Wing.{side:+d}', from_frontier(side * 0.40, 0.88, 1.25),
                side, 5.22, 2.68, 0.42, -0.18, 0.56, 0.125, wing_bands,
                elliptical=True, le_ratio=0.34, camber=0.024, steps=20, n_span=24, root_bury=0.22,
            )
            # Signature Spitfire protruding 20 mm Hispano Mk II cannon + teardrop fairing + stub blister!
            c_g, _th, _sw, _rz, _tw, le_x, wy, wz = eval_w(1.92)
            part.Pipe(f'Wing.CannonFair{side:+d}', 'skinA',
                      [(le_x - 0.18, wy, wz), (le_x + 0.58, wy, wz)], 0.048, Segments=14)
            part.Pipe(f'Wing.CannonBarrel{side:+d}', 'gunmetal',
                      [(le_x + 0.52, wy, wz), (le_x + 0.98, wy, wz)], 0.028, Segments=12)
            C.add_teardrop_fairing(part, f'Wing.CannonBlister{side:+d}', 'skinA',
                                   (le_x - 0.56, wy, wz + 0.11), 0.78, 0.09, 0.075, segs=18, n_stations=8)
            # Secondary .50-cal Browning outboard barrel stub
            _c2, _t2, _s2, _r2, _tw2, le2, wy2, wz2 = eval_w(2.52)
            part.Pipe(f'Wing.MG{side:+d}', 'gunmetal',
                      [(le2 - 0.08, wy2, wz2), (le2 + 0.30, wy2, wz2)], 0.020, Segments=10)
            # Symmetric Mk IX underwing boxy dual-radiator baths
            _cr, _tr, _sr, _rr, _twr, ler, wyr, wzr = eval_w(1.22)
            part.Block(f'Wing.Rad{side:+d}', 'belly',
                       G.FrameAt((ler - 1.15, wyr, wzr - 0.24), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                       1.12, 0.42, 0.28, Round=0.05)
            part.Block(f'Wing.RadMouth{side:+d}', 'void',
                       G.FrameAt((ler - 0.62, wyr, wzr - 0.24), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                       0.32, 0.20, 0.08, Round=0.03)
            # RAF wing upper roundels
            C.add_wing_roundel(part, f'Roundel.Wing{side:+d}', wf, wst, side, 3.38, 0.44, 0.64, camber=0.024, steps=20)
            # Outward-canted narrow-track Spitfire main gear (wheel bottom ~ y = -0.32 when level)
            C.add_cad_landing_gear(
                part, f'MainGear.{side:+d}', from_frontier(side * 0.92, 0.80, 1.38),
                0.86, 0.30, 0.14, 1, 'belly', 'tire', 'aluBare',
                (0.08, 0.0, side * 0.14), door_side=side, door_mat='belly',
            )

        # Tailwheel (bottom ~ y = 0.56 when level -> clean ~11 deg nose-up taildragger stance!)
        C.add_cad_landing_gear(
            part, 'TailGear', from_frontier(0.0, 1.02, -4.05),
            0.30, 0.13, 0.07, 1, 'dull', 'tire', 'aluBare', (-0.12, 0.0, 0.0),
        )

        # 5. Iconic rounded teardrop Spitfire vertical fin/rudder + elliptical horizontal tailplanes!
        C.add_cleaved_tailfin(
            part, 'Tail.VStab', from_frontier(0.0, 1.38, -3.95),
            1.78, 1.56, 0.52, -0.34, 'skinA',
            thick_ratio=0.09, dorsal_fillet=True, rounded_tip=True, beacon=False,
            rudder_frac=0.42, rudder_angle_deg=5.0, actuators=1, root_bury=0.14,
        )
        # RAF red/white/blue vertical fin flash strip
        for side in (-1, 1):
            for fi, (fx, fm) in enumerate(((-4.04, 'roundelRed'), (-4.16, 'white'), (-4.28, 'roundelBlue'))):
                ff = G.FrameAt((fx, side * 0.068, 2.02), (0.0, float(side), 0.0), (1.0, 0.0, 0.0))
                part.Block(f'Tail.Flash{side:+d}_{fi}', fm, ff, 0.12, 0.48, 0.014)
        for side in (-1, 1):
            C.add_banded_wing(
                part, f'Tail.HStab{side:+d}', from_frontier(side * 0.08, 1.36, -4.02),
                side, 1.62, 1.08, 0.24, -0.10, 0.0, 0.085, [(0.0, 1.0, 'skinA')],
                elliptical=True, le_ratio=0.38, camber=0.0, steps=14, n_span=14, root_bury=0.14,
            )

    return part

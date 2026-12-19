"""SolidArc parametric CAD design: Messerschmitt Bf 109G-6 WW2 Fighter (8.95 m long, 9.92 m span)."""

from __future__ import annotations

import math
import aero_cad as C
from aero_cad import G, Air, TaggedPart, from_frontier, lerp

STATIONS = [
    {'u': 0.00, 'z': -4.48, 'cy': 1.24, 'rx': 0.05, 'ryTop': 0.22, 'ryBot': 0.16},
    {'u': 0.18, 'z': -2.86, 'cy': 1.22, 'rx': 0.21, 'ryTop': 0.38, 'ryBot': 0.30},
    {'u': 0.38, 'z': -1.08, 'cy': 1.20, 'rx': 0.35, 'ryTop': 0.50, 'ryBot': 0.42},
    {'u': 0.56, 'z': 0.54,  'cy': 1.18, 'rx': 0.44, 'ryTop': 0.56, 'ryBot': 0.48},
    {'u': 0.72, 'z': 1.96,  'cy': 1.18, 'rx': 0.43, 'ryTop': 0.55, 'ryBot': 0.48},
    {'u': 0.86, 'z': 3.22,  'cy': 1.16, 'rx': 0.39, 'ryTop': 0.46, 'ryBot': 0.46},
    {'u': 0.96, 'z': 4.12,  'cy': 1.15, 'rx': 0.35, 'ryTop': 0.36, 'ryBot': 0.37},
    {'u': 1.00, 'z': 4.47,  'cy': 1.15, 'rx': 0.33, 'ryTop': 0.33, 'ryBot': 0.33},
]


def build(include_detached: bool = False) -> TaggedPart:
    part = TaggedPart(
        'Bf109_G6',
        'Messerschmitt Bf 109G-6 — WW2 Fighter',
        'Sleek inverted-V DB 605 fighter · 8.95 m long, 9.92 m span · slender oval fuselage with '
        'yellow lower chin cowling and rudder, twin MG-131 Beule gun-breech blisters, port curved '
        'supercharger intake elbow, 6/side low-slung exhaust stacks, deep chin oil-cooler scoop, '
        'angular framed Erla canopy, tapered squared-tip wings with underwing radiators, ventral '
        '300 L drop tank, and distinctive outward-splayed narrow-track main undercarriage.',
    )
    ev = C.FuselageEval(STATIONS)

    with part.group('Body', crease=44.0):
        # 1. Slender DB 605 fuselage with crisp neutral white rear theater band (no hate symbols!)
        bands = [
            (0.00, 0.14, 'ram', 6),
            (0.14, 0.21, 'white', 3),
            (0.21, 0.24, 'black', 2),
            (0.24, 0.72, 'ram', 18),
            (0.72, 0.999, 'skinB', 14),
        ]
        ev.add_segmented_hull(part, 'Hull', bands, half_steps=26, crease=44.0)

        # Classic yellow lower engine chin cowling + pale blue-grey underside + dark top stripe
        for side in (-1, 1):
            ev.add_surface_patch(part, f'Hull.YellowChin{side:+d}', 'yellow', 0.76, 0.985, 0.015, 0.36, nu=12, nv=10, thickness=0.012, side=side)
        ev.add_surface_patch(part, 'Hull.AntiGlare', 'interior', 0.68, 0.94, 0.74, 1.0, nu=14, nv=10, thickness=0.009, side=0)
        for side in (-1, 1):
            ev.add_surface_patch(part, f'Hull.Belly{side:+d}', 'belly', 0.24, 0.76, 0.0, 0.36, nu=16, nv=10, thickness=0.009, side=side)
            # Signature Bf 109G-6 twin MG-131 "Beule" (bump) breech blisters ahead of windscreen!
            C.add_teardrop_fairing(part, f'Hull.Beule{side:+d}', 'skinB',
                                   from_frontier(side * 0.26, 1.46, 1.98), 0.96, 0.16, 0.15, segs=22, n_stations=10)
            # Low-slung inverted-V 6-per-side exhaust stacks along lower-mid cowl
            ev.add_surface_patch(part, f'Exhaust.Plate{side:+d}', 'gunmetal', 0.76, 0.93, 0.36, 0.47, nu=10, nv=6, thickness=0.012, side=side)
            for k in range(6):
                ex = 3.74 - k * 0.225
                eu = ev.u_at_x(ex)
                p0 = ev.pt_sa(eu, 0.41, side)
                axis = G.Normalize((-0.74, side * 0.65, -0.14))
                sf = G.FrameAt((p0[0], p0[1] - side * 0.01, p0[2]), axis, (0.0, 0.0, 1.0))
                part.Cylinder(f'Exhaust.Stack{side:+d}_{k}', 'exhaust', sf, 0.032, 0.145, Inner=0.022, Segments=10)
            # Subtle twin dorsal cowling MG-131 gun troughs
            part.Pipe(f'Hull.MG{side:+d}', 'gunmetal',
                      [from_frontier(side * 0.14, 1.56, 2.35), from_frontier(side * 0.14, 1.50, 3.35)], 0.026, Segments=10)

        # Port-side iconic curved DB 605 supercharger intake scoop (+Y in SolidArc = port)
        C.add_scoop_fairing(part, 'Scoop.Supercharger', 'skinB', 'void',
                            from_frontier(0.42, 1.24, 2.75), 0.20, 0.18, 0.98, segs=22)
        # Deep squared chin oil-cooler radiator bath
        C.add_scoop_fairing(part, 'Scoop.ChinOil', 'yellow', 'void',
                            from_frontier(0.0, 0.72, 3.45), 0.36, 0.26, 1.38, segs=24)

        # 2. Angular framed Bf 109 Erla/Galland greenhouse canopy (flat-topped boxy cross-section w/ rounded edges!)
        can_x0, can_x1 = -0.82, 1.12
        can_base_z = 1.60
        can_f = G.FrameAt((can_x0, 0.0, can_base_z), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        can_secs = []
        n_c = 16
        for i in range(n_c):
            t = i / (n_c - 1)
            # Characteristic flat-ish crown with raked front windscreen & sloped rear fairing
            if t < 0.25:
                rz_f = lerp(0.08, 1.0, t / 0.25) ** 0.75
            elif t > 0.76:
                rz_f = lerp(1.0, 0.08, (t - 0.76) / 0.24) ** 0.75
            else:
                rz_f = 1.0
            rx = max(0.016, 0.33 * (math.sin(t * math.pi) ** 0.44))
            rz = max(0.016, 0.44 * rz_f)
            pts = Air.Oval(rx, rz, 0.0, 28, Power=3.2, Crown=1.0, Keel=0.12)
            can_secs.append((G.EnsureCounterClockwise(G.PolygonLoop(pts)), t * (can_x1 - can_x0)))
        part.Loft('Canopy.Glass', 'cockpitTint', can_f, can_secs, MatchVertices=True)

        # Internal Galland armored headrest + dash
        part.Block('Canopy.Dash', 'dash',
                   G.FrameAt((0.66, 0.0, 1.54), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)), 0.26, 0.28, 0.14, Round=0.03)
        part.Block('Canopy.Armor', 'interior',
                   G.FrameAt((-0.02, 0.0, 1.76), G.Normalize((0.94, 0.0, 0.32)), (0.0, 1.0, 0.0)), 0.26, 0.30, 0.04, Round=0.03)

        def c_pt(tv: float, ang: float, pad: float = 0.012):
            if tv < 0.25:
                rz_f = lerp(0.08, 1.0, tv / 0.25) ** 0.75
            elif tv > 0.76:
                rz_f = lerp(1.0, 0.08, (tv - 0.76) / 0.24) ** 0.75
            else:
                rz_f = 1.0
            rx = max(0.016, 0.33 * (math.sin(tv * math.pi) ** 0.44)) + pad
            rz = max(0.016, 0.44 * rz_f) + pad
            return (lerp(can_x0, can_x1, tv), rx * Air.Fair(math.cos(ang), 3.2), can_base_z + rz * Air.Fair(math.sin(ang), 3.2))

        for hi, th in enumerate((0.76, 0.48, 0.25)):
            part.Pipe(f'Canopy.Frame{hi}', 'ram', [c_pt(th, i * math.pi / 20.0) for i in range(21)], 0.022, Segments=10)
        for side in (-1, 1):
            part.Pipe(f'Canopy.Rail{side:+d}', 'ram', [c_pt(lerp(0.24, 0.76, i / 8.0), 0.56 if side == 1 else math.pi - 0.56) for i in range(9)], 0.018, Segments=8)
            part.Pipe(f'Canopy.Sill{side:+d}', 'ram', [c_pt(i / 14.0, 0.05 if side == 1 else math.pi - 0.05) for i in range(1, 14)], 0.022, Segments=10)
        part.Pipe('Canopy.Mast', 'ram',
                  [from_frontier(0.0, 1.62, -0.95), from_frontier(0.0, 2.38, -1.06)], 0.018, Segments=10)

        # 3. Sleek dark spinner with white tip ring + 3-blade broad VDM prop + central cannon bore
        C.add_cad_propeller(
            part, 'Prop', from_frontier(0.0, 1.15, 4.47),
            1.50, 3, 'prop', 'black', 'white',
            style='paddle', spinner_r=0.35, spinner_len=0.76, chord_mul=0.22, yaw_offset=0.45,
        )
        part.Cylinder('Prop.CannonBore', 'void',
                      G.FrameAt(from_frontier(0.0, 1.15, 5.18), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                      0.042, 0.12, Segments=14)

        # 4. Crisp tapered squared-tip Bf 109 wings with LE slats, underwing radiators & outward-splayed gear!
        for side in (-1, 1):
            _rle, _wst, _wf, eval_w = C.add_cleaved_wing(
                part, f'Wing.{side:+d}', from_frontier(side * 0.38, 0.88, 1.25),
                side, 4.58, 2.18, 0.96, -0.22, 0.48, 0.128, 'ram',
                camber=0.020, steps=18, rounded_tip=False,
                le_mat='skinB', le_frac=0.14, le_span=(0.48, 0.95),
                flaps=[{'in': 0.04, 'out': 0.48, 'hinge': 0.74, 'deflect': 16.0}],
                aileron={'in': 0.52, 'out': 0.94, 'hinge': 0.76, 'deflect': 0.0},
                root_bury=0.20,
            )
            # Signature slim underwing rectangular coolant radiators
            _cr, _tr, _sr, _rr, _twr, ler, wyr, wzr = eval_w(1.28)
            part.Block(f'Wing.Rad{side:+d}', 'belly',
                       G.FrameAt((ler - 1.28, wyr, wzr - 0.16), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                       0.86, 0.56, 0.18, Round=0.03)
            # Underwing MG-151/20 optional gunpod fairing (classic G-6 R6!)
            _cg, _tg, _sg, _rg, _twg, leg, wyg, wzg = eval_w(2.25)
            C.add_teardrop_fairing(part, f'Wing.GunPod{side:+d}', 'dull',
                                   (leg - 0.52, wyg, wzg - 0.19), 0.92, 0.085, 0.085, segs=18, n_stations=8)
            part.Pipe(f'Wing.PodBarrel{side:+d}', 'gunmetal',
                      [(leg - 0.08, wyg, wzg - 0.19), (leg + 0.42, wyg, wzg - 0.19)], 0.024, Segments=10)
            # Iconic Bf 109 narrow-track outward-splayed main gear mounted at the wing-root fuselage junction!
            C.add_cad_landing_gear(
                part, f'MainGear.{side:+d}', from_frontier(side * 0.54, 0.80, 1.48),
                0.88, 0.29, 0.14, 1, 'dull', 'tire', 'gunmetal',
                (0.10, 0.0, side * 0.28), door_side=side, door_mat='belly',
            )

        # Ventral 300 L centerline drop tank on streamlined ETC rack
        C.add_teardrop_fairing(part, 'DropTank.Pylon', 'dull',
                               from_frontier(0.0, 0.62, 0.85), 0.72, 0.06, 0.18, segs=14, n_stations=6)
        C.add_teardrop_fairing(part, 'DropTank.Body', 'belly',
                               from_frontier(0.0, 0.36, 0.85), 1.92, 0.23, 0.23, segs=28, n_stations=14)

        # Tailwheel
        C.add_cad_landing_gear(
            part, 'TailGear', from_frontier(0.0, 1.02, -3.90),
            0.30, 0.12, 0.07, 1, 'dull', 'tire', 'gunmetal', (-0.12, 0.0, 0.0),
        )

        # 5. Tall rounded-top vertical fin with signature yellow rudder + high-set horizontal tailplanes!
        C.add_cleaved_tailfin(
            part, 'Tail.VStab', from_frontier(0.0, 1.38, -3.72),
            1.68, 1.42, 0.56, -0.32, 'ram',
            thick_ratio=0.09, dorsal_fillet=False, rounded_tip=True, beacon=False,
            rudder_frac=0.40, rudder_angle_deg=0.0, actuators=1, root_bury=0.14,
        )
        # Yellow rudder accent band (classic JG-2/JG-26 Normandy theater marking)
        for side in (-1, 1):
            yf = G.FrameAt((-4.22, side * 0.055, 2.08), (0.0, float(side), 0.0), (1.0, 0.0, 0.0))
            part.Block(f'Tail.RudderYellow{side:+d}', 'yellow', yf, 0.42, 0.92, 0.020, Round=0.04)
        for side in (-1, 1):
            C.add_cleaved_wing(
                part, f'Tail.HStab{side:+d}', from_frontier(side * 0.10, 1.62, -3.88),
                side, 1.48, 0.86, 0.46, -0.14, 0.0, 0.085, 'ram',
                camber=0.0, steps=14, rounded_tip=True,
                elevator={'in': 0.08, 'out': 0.92, 'hinge': 0.66, 'deflect': 0.0},
                root_bury=0.12,
            )

    return part

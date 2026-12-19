"""SolidArc parametric CAD design: Boeing B-17G Flying Fortress WW2 Heavy Bomber (22.66 m long, 31.62 m span)."""

from __future__ import annotations

import math
import aero_cad as C
import aero_nose as N
from aero_cad import G, Air, TaggedPart, from_frontier, lerp

# Level-flight B-17G fuselage stations (z in [-11.33, +11.33])
STATIONS = [
    {'u': 0.00,  'z': -11.33, 'cy': 1.88, 'rx': 0.16, 'ryTop': 0.34, 'ryBot': 0.28},
    {'u': 0.08,  'z': -9.52,  'cy': 1.86, 'rx': 0.48, 'ryTop': 0.68, 'ryBot': 0.56},
    {'u': 0.24,  'z': -5.89,  'cy': 1.84, 'rx': 0.92, 'ryTop': 1.12, 'ryBot': 0.92},
    {'u': 0.46,  'z': -0.91,  'cy': 1.86, 'rx': 1.22, 'ryTop': 1.44, 'ryBot': 1.20},
    {'u': 0.68,  'z': 4.08,   'cy': 1.88, 'rx': 1.32, 'ryTop': 1.56, 'ryBot': 1.28, 'shoulder': 0.04},
    {'u': 0.78,  'z': 6.34,   'cy': 1.86, 'rx': 1.28, 'ryTop': 1.50, 'ryBot': 1.26},
    {'u': 0.84,  'z': 7.70,   'cy': 1.76, 'rx': 1.18, 'ryTop': 1.18, 'ryBot': 1.22},
    {'u': 0.895, 'z': 8.95,   'cy': 1.66, 'rx': 1.04, 'ryTop': 0.92, 'ryBot': 1.12},
    {'u': 0.945, 'z': 10.08,  'cy': 1.62, 'rx': 0.86, 'ryTop': 0.82, 'ryBot': 0.88},
    {'u': 0.980, 'z': 10.88,  'cy': 1.60, 'rx': 0.52, 'ryTop': 0.50, 'ryBot': 0.52},
    {'u': 1.00,  'z': 11.33,  'cy': 1.60, 'rx': 0.04, 'ryTop': 0.04, 'ryBot': 0.04},
]


def _add_twin_turret(part: TaggedPart, caption: str, center_sa, radius: float, dir_sa, base_mat='dull', flip_z=1.0):
    """Compact glazed B-17 turret dome (Sperry dorsal, ball ventral, or Bendix chin) with twin .50-cals."""
    cx, cy, cz = center_sa
    dx, dy, dz = G.Normalize(dir_sa)
    f = G.FrameAt((cx, cy, cz), (0.0, 0.0, flip_z), (dx, dy, 0.0))
    # Armored mounting collar ring
    part.Cylinder(f'{caption}.Collar', base_mat, f, radius * 1.06, radius * 0.24, Start=-radius * 0.14, Segments=26)
    # Revolved glass dome cap
    prof = [(0.0, radius * 0.96)]
    for i in range(1, 11):
        a = (i / 10.0) * math.pi * 0.5
        prof.append((radius * math.sin(a), radius * 0.96 * math.cos(a)))
    prof.append((radius, -radius * 0.08))
    prof.append((0.0, -radius * 0.08))
    part.Revolve(f'{caption}.Dome', 'cockpitTint', f, C.ccw_lathe(prof), Segments=26)
    # Machined turret framing ring & arch
    part.Torus(f'{caption}.Band', base_mat, G.FrameAt((cx, cy, cz + flip_z * radius * 0.12), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
               radius * 0.98, radius * 0.045, MajorSegments=24, MinorSegments=8) if hasattr(part, 'Torus') else None
    # Twin protruding .50-cal M2 Browning gun barrels
    for s in (-1, 1):
        off_y = s * radius * 0.28
        p0 = (cx + dx * radius * 0.25, cy + off_y, cz + flip_z * radius * 0.44)
        p1 = (cx + dx * (radius * 0.25 + 1.18), cy + off_y, cz + flip_z * radius * 0.44 + dz * 1.18)
        part.Pipe(f'{caption}.Gun{s:+d}', 'gunmetal', [p0, p1], 0.026, Segments=10)


def build(include_detached: bool = False) -> TaggedPart:
    part = TaggedPart(
        'Boeing_B17G',
        'Boeing B-17G Flying Fortress — WW2 Heavy Bomber',
        'Iconic 4-engine USAAF strategic bomber · 22.66 m long, 31.62 m span · SolidArc B-rep '
        'CutBody stepped rounded 6-pane cockpit windshield, glazed hemispherical Plexiglas '
        'bombardier nose dome with spider framing, Bendix twin-.50 chin turret, Sperry dorsal '
        'turret, ventral ball turret, Cheyenne tail stinger turret, 4× 9-cylinder Wright R-1820 '
        'Cyclone radials with 3-blade props, pneumatic de-icer boots, and soaring dorsal-fillet '
        'B-17 vertical stabilizer.',
    )
    ev = C.FuselageEval(STATIONS)
    u_join = 0.745
    u_dome = 0.945

    with part.group('Body', crease=46.0):
        # 1. Aft & mid-fuselage (u = 0.0 .. u_join) with classic olive drab upper + pale grey belly
        ev.add_segmented_hull(part, 'HullAft', [(0.00, u_join, 'skinA', 30)], half_steps=28, crease=46.0)
        for side in (-1, 1):
            ev.add_surface_patch(part, f'HullAft.Belly{side:+d}', 'dull', 0.06, u_join, 0.015, 0.34, nu=26, nv=12, thickness=0.012, side=side)

        # 2. Forward SolidArc B-rep CutBody nose with crisp rounded 6-pane stepped pilot windshield!
        panes_b17 = [
            {'bl': (0.865, 0.985), 'br': (0.848, 0.785), 'tr': (0.822, 0.842), 'tl': (0.838, 0.985),
             'off_tl': (0.20, 0.0, 0.06), 'off_tr': (0.14, 0.0, 0.04)},
            {'bl': (0.848, 0.785), 'br': (0.822, 0.675), 'tr': (0.806, 0.780), 'tl': (0.822, 0.842),
             'off_tl': (0.14, 0.0, 0.04), 'off_tr': (0.06, 0.0, 0.02)},
            {'bl': (0.822, 0.675), 'br': (0.790, 0.700), 'tr': (0.786, 0.788), 'tl': (0.806, 0.780),
             'off_tl': (0.06, 0.0, 0.02)},
        ]
        N.add_faceted_transport_nose(
            part, 'Nose', ev,
            u_join=u_join, u_radome=u_dome, panes=panes_b17,
            skin_mat='skinA', belly_mat='dull', belly_v=0.34,
            bezel_mat='dull', thickness=0.080, center_gap=0.046,
            eyebrows=False, bezel_w=0.040, corner_r=0.056, depth=0.068,
            antiglare=(0.865, 0.942, 0.72, 'interior'),
            interior_opts={
                'x_rear': 6.00, 'x_front': 8.20, 'z_floor': 1.15, 'z_ceil': 2.85,
                'half_w': 1.04, 'throttle_count': 4, 'vintage': True,
            },
            cap_radome_bulkhead=True,
        )

        # 3. Glazed hemispherical Plexiglas bombardier nose dome (u_dome .. 1.0) + framing ribs!
        ev.add_segmented_hull(part, 'NoseDome.Glass', [(u_dome, 0.999, 'cockpitTint', 12)], half_steps=28, crease=56.0)
        # Machined bulkhead collar ring at u_dome
        st_d = ev.sample(u_dome)
        _, ro = ev.ring_2d(u_dome, half_steps=28, scale=1.022)
        _, ri = ev.ring_2d(u_dome, half_steps=28, scale=0.965)
        part.Profile('NoseDome.Collar', 'dull',
                     G.FrameAt((st_d['z'] - 0.04, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                     G.EnsureCounterClockwise(G.PolygonLoop(ro)), 0.09,
                     Inner=G.EnsureCounterClockwise(G.PolygonLoop(ri)))
        # 6 curved radial spider-frame mullions tracing the Plexiglas dome + flat optical bombardier disc tip
        for mi in range(6):
            ang = mi * math.pi / 3.0
            v_m = clamp_v = max(0.08, min(0.96, 0.5 + 0.45 * math.sin(ang)))
            s_m = 1 if math.cos(ang) >= 0 else -1
            rpts = [ev.pt_sa(lerp(u_dome, 0.985, k / 8.0), v_m, s_m) for k in range(9)]
            part.Pipe(f'NoseDome.Rib{mi}', 'dull', rpts, 0.018, Segments=8)
        part.Cylinder('NoseDome.Optic', 'polished',
                      G.FrameAt(from_frontier(0.0, 1.60, 11.24), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                      0.18, 0.08, Inner=0.13, Segments=20)
        # Rounded navigator / cheek observation windows on forward nose flanks
        for side in (-1, 1):
            for wi, wu in enumerate((0.918, 0.880)):
                wp = ev.pt_sa(wu, 0.58, side)
                wf = G.FrameAt(wp, (0.0, float(side), 0.0), (1.0, 0.0, 0.0))
                part.Block(f'Nose.CheekWin{side:+d}_{wi}', 'cockpitTint', wf, 0.52, 0.34, 0.08, Round=0.09)
            # Waist-gunner open framed rectangular ports on aft fuselage + protruding .50-cal
            wgp = ev.pt_sa(0.32 if side == 1 else 0.35, 0.58, side)
            wgf = G.FrameAt(wgp, (0.0, float(side), 0.0), (1.0, 0.0, 0.0))
            part.Block(f'Hull.WaistWin{side:+d}', 'void', wgf, 0.96, 0.56, 0.08, Round=0.10)
            part.Pipe(f'Hull.WaistGun{side:+d}', 'gunmetal',
                      [wgp, (wgp[0] - 0.35, wgp[1] + side * 0.95, wgp[2])], 0.024, Segments=10)
            # Rounded fuselage roundel + radio room hatch
            C.add_fuselage_roundel(part, f'Roundel.Hull{side:+d}', ev, -2.55, 1.88, side, 0.68)

        # Radio-room skylight greenhouse + astrodome on top of fuselage
        part.Block('Hull.RadioWin', 'cockpitTint',
                   G.FrameAt(from_frontier(0.0, 3.24, 1.15), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                   1.28, 0.72, 0.14, Round=0.10)
        part.Cylinder('Hull.Astro', 'cockpitTint',
                      G.FrameAt(from_frontier(0.0, 2.54, 9.25), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                      0.28, 0.24, Segments=20)

        # 4. Iconic 4 defensive B-17G gun turrets (Chin, Dorsal Sperry, Ventral Ball, Cheyenne Tail)!
        _add_twin_turret(part, 'Turret.Chin', from_frontier(0.0, 0.78, 9.85), 0.42, (1.0, 0.0, 0.0), 'skinB', flip_z=-1.0)
        _add_twin_turret(part, 'Turret.Dorsal', from_frontier(0.0, 3.38, 5.25), 0.48, (-1.0, 0.0, 0.08), 'dull', flip_z=1.0)
        _add_twin_turret(part, 'Turret.Ball', from_frontier(0.0, 0.74, -0.35), 0.44, (-1.0, 0.0, -0.10), 'dull', flip_z=-1.0)
        # Cheyenne tail stinger glass greenhouse + twin aft .50-cals
        part.Block('Turret.TailGlass', 'cockpitTint',
                   G.FrameAt(from_frontier(0.0, 1.98, -10.85), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                   0.52, 0.42, 0.72, Round=0.10)
        for s in (-1, 1):
            part.Pipe(f'Turret.TailGun{s:+d}', 'gunmetal',
                      [from_frontier(s * 0.11, 1.88, -11.0), from_frontier(s * 0.11, 1.88, -12.35)], 0.024, Segments=10)

        # 5. Sweeping long-span tapered wings + 4× Wright R-1820 Cyclone radials + 3-blade props!
        C.add_teardrop_fairing(part, 'Karman.Root', 'skinA',
                               from_frontier(0.0, 1.15, 2.95), 6.20, 1.65, 0.48, segs=36, n_stations=16)
        for side in (-1, 1):
            _rle, wst, wf, eval_w = C.add_cleaved_wing(
                part, f'Wing.{side:+d}', from_frontier(side * 1.18, 1.48, 3.45),
                side, 14.6, 5.45, 2.15, -2.15, 1.18, 0.155, 'skinA',
                camber=0.028, steps=18, rounded_tip=True,
                le_mat='deice', le_frac=0.11, le_span=(0.20, 0.96),
                flaps=[{'in': 0.04, 'out': 0.50, 'hinge': 0.74, 'deflect': 12.0}],
                aileron={'in': 0.54, 'out': 0.94, 'hinge': 0.75, 'deflect': 0.0},
                root_bury=0.38,
            )
            if side == 1:
                C.add_wing_roundel(part, 'Roundel.WingPort', wf, wst, side, 10.6, 0.44, 1.15, camber=0.028, steps=18)
            # Inboard & outboard Wright R-1820 9-cylinder Cyclone radial engines
            for ei, (ex_abs, ez_face, lip_m) in enumerate(((3.35, 6.75, 'yellow'), (7.15, 5.95, 'dull'))):
                out_e = ex_abs - 1.18
                _ce, _the, _swe, _rze, _twe, _lex, wy, wz = eval_w(out_e)
                C.add_radial_engine(
                    part, f'Engine{side:+d}_{ei}', (ez_face, wy, wz - 0.04),
                    0.74, 3.45 if ei == 0 else 3.15, 9, 'skinA', lip_m,
                    cowl_flaps=True, scoops=True, belly_mat='dull', segs=40,
                )
                C.add_cad_propeller(
                    part, f'Prop{side:+d}_{ei}', (ez_face + 0.24, wy, wz - 0.04),
                    1.76, 3, 'prop', 'polished', 'propTip',
                    style='hydromatic', spinner_r=0.22, spinner_len=0.40, chord_mul=0.18,
                    yaw_offset=0.25 + ei * 0.55 + (0.0 if side == 1 else 0.40),
                )
            # Main taildragger gear tucked directly beneath inner nacelle (bottom ~ y = -0.78 when level)
            C.add_cad_landing_gear(
                part, f'MainGear.{side:+d}', from_frontier(side * 3.35, 1.12, 3.85),
                1.22, 0.68, 0.40, 1, 'dull', 'tire', 'aluBare',
                (0.06, 0.0, 0.0), twin_fork=True,
            )

        # Tailwheel (bottom ~ y = 0.72 when level -> authentic ~6.8 deg nose-up taildragger stance!)
        C.add_cad_landing_gear(
            part, 'TailGear', from_frontier(0.0, 1.56, -9.65),
            0.52, 0.30, 0.16, 1, 'dull', 'tire', 'aluBare', (-0.10, 0.0, 0.0),
        )

        # 6. Iconic towering B-17G vertical stabilizer with long sweeping concave dorsal fillet!
        C.add_cleaved_tailfin(
            part, 'Tail.VStab', from_frontier(0.0, 2.38, -8.35),
            4.25, 4.95, 1.55, -1.28, 'skinA',
            thick_ratio=0.095, dorsal_fillet=True, rounded_tip=True, beacon=False,
            le_mat='deice', le_frac=0.11, rudder_frac=0.34, rudder_angle_deg=0.0,
            actuators=2, root_bury=0.26,
        )
        for side in (-1, 1):
            C.add_cleaved_wing(
                part, f'Tail.HStab{side:+d}', from_frontier(side * 0.36, 2.16, -9.10),
                side, 5.15, 2.28, 0.92, -0.92, 0.0, 0.090, 'skinA',
                camber=0.0, steps=16, rounded_tip=True,
                le_mat='deice', le_frac=0.11,
                elevator={'in': 0.08, 'out': 0.92, 'hinge': 0.66, 'deflect': 0.0},
                root_bury=0.22,
            )

    return part

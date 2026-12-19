"""SolidArc parametric CAD design: Airbus A400M Atlas Tactical Airlifter (39.5 m long, 42.4 m span)."""

from __future__ import annotations

import math
import aero_cad as C
import aero_nose as N
from aero_cad import G, Assembly, TaggedPart, from_frontier, lerp

STATIONS = [
    {'u': 0.00,  'z': -19.75, 'cy': 4.95, 'rx': 0.24, 'ryTop': 0.44, 'ryBot': 0.26},
    {'u': 0.14,  'z': -14.2,  'cy': 4.10, 'rx': 1.58, 'ryTop': 1.48, 'ryBot': 1.02, 'flatBot': 0.65},
    {'u': 0.28,  'z': -8.7,   'cy': 3.15, 'rx': 2.52, 'ryTop': 2.48, 'ryBot': 2.15, 'flatBot': 0.55, 'boxy': 0.26},
    {'u': 0.38,  'z': -4.75,  'cy': 2.86, 'rx': 2.78, 'ryTop': 2.82, 'ryBot': 2.58, 'flatBot': 0.48, 'boxy': 0.24},
    {'u': 0.78,  'z': 11.05,  'cy': 2.86, 'rx': 2.78, 'ryTop': 2.82, 'ryBot': 2.58, 'flatBot': 0.48, 'boxy': 0.24},
    {'u': 0.855, 'z': 14.0,   'cy': 2.76, 'rx': 2.52, 'ryTop': 2.54, 'ryBot': 2.40, 'boxy': 0.16},
    {'u': 0.898, 'z': 15.7,   'cy': 2.52, 'rx': 2.12, 'ryTop': 1.98, 'ryBot': 2.14},
    {'u': 0.938, 'z': 17.3,   'cy': 2.12, 'rx': 1.58, 'ryTop': 1.28, 'ryBot': 1.66},
    {'u': 0.964, 'z': 18.33,  'cy': 1.98, 'rx': 1.28, 'ryTop': 1.12, 'ryBot': 1.28},
    {'u': 0.985, 'z': 19.16,  'cy': 1.92, 'rx': 0.86, 'ryTop': 0.78, 'ryBot': 0.86},
    {'u': 0.996, 'z': 19.59,  'cy': 1.90, 'rx': 0.44, 'ryTop': 0.40, 'ryBot': 0.44},
    {'u': 1.00,  'z': 19.75,  'cy': 1.89, 'rx': 0.02, 'ryTop': 0.02, 'ryBot': 0.02},
]


def build(include_detached: bool = False) -> TaggedPart:
    part = TaggedPart(
        'AirbusA400M',
        'Airbus A400M Atlas — Tactical Cargo Transport',
        'Four-engine heavy tactical turboprop airlifter · 39.5 m long, 42.4 m span · high anhedral '
        'cleaved wings with recessed 5-panel spoiler bays, 3-segment slotted Fowler flaps, outboard '
        'ailerons, 4× TP400-D6 nacelles with counter-rotating 8-blade FH386 scimitar propellers, '
        'tandem 12-wheel cheek sponsons, aerial refueling probe, and towering T-tail.',
    )
    part.Parameter('Flap.Deflect', 20.0, 0.0, 40.0, 'Fowler flap deflection in degrees')
    part.Parameter('Spoiler.Deploy', 20.0, 0.0, 55.0, 'Spoiler deployment in degrees')
    part.Parameter('Rudder.Deflect', 6.0, -28.0, 28.0, 'Rudder deflection in degrees')

    ev = C.FuselageEval(STATIONS)

    u_join = 0.785
    u_radome = 0.942
    with part.group('Hull', crease=44.0):
        ev.add_loft(part, 'Hull.Barrel', 'skinA', [lerp(0.0, u_join, i / 36) for i in range(37)], half_steps=22)

    with part.group('Airframe', crease=44.0):
        # Precision hollow SolidArc forward nose, 8-pane tactical cockpit, lower chin navigator windows,
        # full 3D sidestick flight deck, FLIR/EVS turret & matte-black smooth weather radome
        panes_a400 = [
            {'bl': (0.928, 0.990), 'br': (0.916, 0.818), 'tr': (0.888, 0.858), 'tl': (0.896, 0.990), 'wiper': True},
            {'bl': (0.916, 0.818), 'br': (0.898, 0.672), 'tr': (0.874, 0.772), 'tl': (0.888, 0.858), 'broken_stbd': include_detached},
            {'bl': (0.898, 0.672), 'br': (0.874, 0.576), 'tr': (0.858, 0.706), 'tl': (0.874, 0.772)},
            {'bl': (0.874, 0.576), 'br': (0.848, 0.608), 'tr': (0.844, 0.716), 'tl': (0.858, 0.706)},
        ]
        N.add_faceted_transport_nose(
            part, 'Nose', ev,
            u_join=u_join, u_radome=u_radome, panes=panes_a400,
            skin_mat='skinA', belly_mat='belly', belly_v=0.20,
            bezel_mat='gunmetal', thickness=0.115, center_gap=0.068,
            eyebrows=False, bezel_w=0.052, corner_r=0.072, depth=0.088,
            chin_windows=(0.918, 0.34, 0.64, 0.34, 0.11),
            door={'u': 0.805, 'v': 0.42, 'w': 0.98, 'h': 2.05, 'sides': (-1, 1)},
            interior_opts={
                'x_rear': 12.60, 'x_front': 16.60, 'z_floor': 1.95, 'z_ceil': 4.45,
                'half_w': 1.92, 'throttle_count': 4, 'sidestick': True,
            },
            sensor_opts={
                'pitot_uvs': [(0.908, 0.44), (0.898, 0.38)],
                'aoa_uv': (0.886, 0.46),
                'tat_uv': (0.872, 0.36),
                'static_uv': (0.860, 0.45),
                'scale': 1.15,
                'well_x_range': (12.95, 14.85),
                'well_w': 1.24,
            },
        )
        N.add_detailed_radome_intact(
            part, 'Radome', ev, u_radome, 'stealthDark',
            boot_mat='rubberSeal', lightning_strips=8, latch_count=6, half_steps=28,
        )
        # Gimbaled twin-lens FLIR / EVS infrared sensor turret tucked beneath forward chin
        flir_p = from_frontier(0.0, 0.44, 16.65)
        flir_f = G.FrameAt(flir_p, (0.0, 0.0, -1.0), (1.0, 0.0, 0.0))
        part.Cylinder('Airframe.FlirBase', 'gunmetal', flir_f, 0.24, 0.12, Segments=20)
        ball = [(max(0.0, 0.20 * math.sin(a)), 0.08 + 0.20 * (1.0 - math.cos(a))) for a in [i * math.pi / 12 for i in range(13)]]
        part.Revolve('Airframe.FlirBall', 'stealthDark', flir_f, C.ccw_lathe(ball), Segments=22)
        for ls in (-1, 1):
            lf = G.FrameAt(from_frontier(ls * 0.068, 0.16, 16.82), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
            part.Cylinder(f'Airframe.FlirLens{ls:+d}', 'polished', lf, 0.052, 0.045, Inner=0.036, Segments=16)
            part.Cylinder(f'Airframe.FlirOpt{ls:+d}', 'glass', lf, 0.038, 0.032, Segments=16)

        # Smooth dorsal refueling probe fairing pod + stepped boom + machined probe-and-drogue nozzle
        p_pr = ev.pt_sa(0.862, 0.955, 1)
        C.add_teardrop_fairing(part, 'Airframe.ProbePod', 'skinA',
                               (p_pr[0] + 0.15, p_pr[1] + 0.02, p_pr[2] + 0.05), 1.65, 0.16, 0.14, segs=24, n_stations=12)
        p_a = (p_pr[0] + 0.55, p_pr[1] + 0.02, p_pr[2] + 0.08)
        p_b = from_frontier(0.56, 5.26, 17.80)
        p_c = from_frontier(0.60, 5.32, 19.25)
        part.Pipe('Airframe.ProbeBoom', 'gunmetal', [p_a, p_b, p_c], 0.064, Segments=14)
        nf = G.FrameAt(from_frontier(0.60, 5.32, 19.22), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        noz_prof = [(0.0, 0.0), (0.072, 0.0), (0.072, 0.05), (0.118, 0.09), (0.132, 0.14),
                    (0.110, 0.21), (0.082, 0.24), (0.082, 0.29), (0.0, 0.29)]
        part.Revolve('Airframe.ProbeNozzle', 'polished', nf, C.ccw_lathe(noz_prof), Segments=24)
        tip_f = G.FrameAt(from_frontier(0.60, 5.32, 19.50), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        tip_prof = [(0.0, 0.0), (0.076, 0.0), (0.068, 0.08), (0.036, 0.15), (0.0, 0.17)]
        part.Revolve('Airframe.ProbeTip', 'stealthDark', tip_f, C.ccw_lathe(tip_prof), Segments=20)

        # Bulging dorsal wing-box blister fairing (semi-axes!)
        C.add_teardrop_fairing(part, 'Airframe.DorsalFairing', 'skinA',
                               from_frontier(0.0, 5.58, 1.80), 13.8, 2.48, 0.68, segs=44, n_stations=18, power=2.35, crown=0.95, keel=0.75)

        # Huge tandem-wheel cheek main-gear sponsons (tucked outside cargo bay flank, clear of tunnel!)
        for side in (-1, 1):
            C.add_teardrop_fairing(part, f'Airframe.Sponson{side:+d}', 'skinB',
                                   from_frontier(side * 2.74, 1.18, 0.40), 12.2, 0.84, 0.78, segs=36, n_stations=18, power=2.45)
            for bi, gz in enumerate((-1.85, 0.15, 2.15)):
                C.add_cad_landing_gear(
                    part, f'Airframe.MainGear{side:+d}_{bi}', from_frontier(side * 2.62, 1.12, gz),
                    0.96, 0.56, 0.34, 2, 'dull', 'tire', 'aluBare',
                    (0.18 if include_detached else 0.0, 0.0, -side * (0.06 if include_detached else 0.0)),
                )
            # APU recessed grille bezel on outer sponson cheek
            gf = G.FrameAt(from_frontier(side * 3.46, 1.36, -2.80), (0.0, float(side), 0.0), (1.0, 0.0, 0.0))
            part.Profile(f'Airframe.APUGrille{side:+d}', 'scorch', gf,
                         G.EnsureCounterClockwise(Assembly.RoundedRectangle(0.72, 0.44, 0.08)), 0.03, ArcSegments=5)

        for u in (0.76, 0.32):
            C.add_vhf_antenna(part, f'Airframe.VHF_{int(u * 100)}', ev.pt_sa(u, 1.0, 1), height=0.40, chord=0.36, mat='skinA')
        C.add_beacon(part, 'Airframe.BeaconTop', ev.pt_sa(0.82, 1.0, 1), radius=0.09)

        # Twin-wheel nose landing gear
        C.add_cad_landing_gear(
            part, 'Airframe.NoseGear', from_frontier(0.0, 1.18, 13.90),
            1.08, 0.48, 0.26, 2, 'dull', 'tire', 'aluBare',
            (0.42 if include_detached else 0.0, 0.08 if include_detached else 0.0, 0.05 if include_detached else 0.0),
            taxi_lights=True, door_side=1, door_mat='skinB',
        )

        # Broad high-mounted anhedral wings + 4× TP400-D6 nacelles + 8-blade counter-rotating scimitar props
        w_rx, w_ry, w_rz = 1.95, 5.45, 2.35
        w_span, w_rc, w_tc, w_sw, w_dih = 19.6, 6.15, 2.15, -5.25, -1.18
        for side in (-1, 1):
            snap = 1.0 if (not include_detached or side == -1) else 0.84
            droop = 0.0 if not include_detached else (-0.45 if side == 1 else -0.18)
            _rle, _st, _wf, eval_w = C.add_cleaved_wing(
                part, f'Wing.{side:+d}', from_frontier(side * w_rx, w_ry, w_rz),
                side, w_span, w_rc, w_tc, w_sw, w_dih, 0.135, 'skinA',
                camber=0.020, droop_z=droop, steps=18, rounded_tip=True,
                le_mat='deice', le_frac=0.12, le_span=(0.04, 0.96),
                flaps=[
                    {'in': 0.04, 'out': 0.19, 'hinge': 0.72, 'deflect': 20.0, 'drop': 0.10, 'aft': 0.16},
                    {'in': 0.24, 'out': 0.49, 'hinge': 0.72, 'deflect': 18.0, 'drop': 0.09, 'aft': 0.14},
                    {'in': 0.53, 'out': 0.68, 'hinge': 0.72, 'deflect': 16.0, 'drop': 0.08, 'aft': 0.12},
                ],
                aileron={'in': 0.72, 'out': 0.95, 'hinge': 0.74, 'deflect': -4.0 if side == 1 else 4.0},
                spoilers={'in': 0.24, 'out': 0.66, 'c0': 0.54, 'c1': 0.695, 'count': 5,
                          'angles': [0.0, 22.0, 0.0, 18.0, 0.0], 'depth': 0.088, 'panel_thick': 0.042},
                flap_tracks=[0.12, 0.28, 0.42, 0.56, 0.65],
                snap_frac=snap, root_bury=0.45,
            )
            for idx, ex_abs in enumerate((6.25, 11.95)):
                out_e = ex_abs - w_rx
                ce, _the, _sw, _rz, _tw, le_x, wy, wz = eval_w(out_e)
                hub_x = C.add_turboprop_nacelle(
                    part, f'Engine.{side:+d}_{idx}', (le_x + 0.20, wy, wz - 0.68),
                    0.94, 5.55, wz, le_x - 0.25 * ce, ce, side, 'skinA', 'skinB', segs=36,
                )
                # Down-between-engines (DBE) counter-rotating handings per A400M wing!
                hand = (1 if idx == 0 else -1) * side
                C.add_cad_propeller(
                    part, f'Prop.{side:+d}_{idx}', (hub_x, wy, wz - 0.62),
                    2.48, 8, 'prop', 'stealthDark', 'propTip',
                    style='scimitar', spinner_r=0.48, spinner_len=1.04, chord_mul=0.215,
                    yaw_offset=0.22 + idx * 0.40 + (0.18 if side == -1 else 0.0), hand=hand,
                )

        # Towering swept T-tail with torpedo bullet fairing & cleaved rudder + horizontal stabilizers
        C.add_cleaved_tailfin(
            part, 'Tail.VStab', from_frontier(0.0, 4.95, -14.8),
            8.25, 6.65, 3.05, -4.15, 'skinA',
            thick_ratio=0.098, dorsal_fillet=True, rounded_tip=False, bullet_fairing=True, beacon=True,
            le_mat='deice', le_frac=0.11, rudder_frac=0.28, rudder_angle_deg=6.0,
            actuators=4, root_bury=0.65,
        )
        for side in (-1, 1):
            C.add_cleaved_wing(
                part, f'Tail.HStab{side:+d}', from_frontier(side * 0.22, 13.15, -19.0),
                side, 9.8, 3.15, 1.55, -2.45, 0.0, 0.095, 'skinA',
                camber=0.0, steps=14, le_mat='deice', le_frac=0.11,
                elevator={'in': 0.06, 'out': 0.92, 'hinge': 0.68, 'deflect': 5.0},
                rounded_tip=True, twist_root=0.0, twist_tip=0.0,
                snap_frac=1.0 if (not include_detached or side == -1) else 0.88,
                root_bury=0.25,
            )

    return part

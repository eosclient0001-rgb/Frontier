"""SolidArc parametric CAD design: ATR 72-600 Regional Turboprop (25.8 m long, 27.1 m span)."""

from __future__ import annotations

import aero_cad as C
import aero_nose as N
from aero_cad import G, TaggedPart, from_frontier, lerp

STATIONS = [
    {'u': 0.00,  'z': -12.9,  'cy': 2.38, 'rx': 0.16, 'ryTop': 0.22, 'ryBot': 0.16},
    {'u': 0.12,  'z': -9.8,   'cy': 2.02, 'rx': 0.92, 'ryTop': 1.06, 'ryBot': 0.88},
    {'u': 0.22,  'z': -7.2,   'cy': 1.66, 'rx': 1.44, 'ryTop': 1.56, 'ryBot': 1.42},
    {'u': 0.78,  'z': 7.2,    'cy': 1.66, 'rx': 1.48, 'ryTop': 1.60, 'ryBot': 1.46},
    {'u': 0.85,  'z': 9.0,    'cy': 1.62, 'rx': 1.38, 'ryTop': 1.46, 'ryBot': 1.38},
    {'u': 0.895, 'z': 10.2,   'cy': 1.52, 'rx': 1.22, 'ryTop': 1.18, 'ryBot': 1.26},
    {'u': 0.935, 'z': 11.2,   'cy': 1.38, 'rx': 0.98, 'ryTop': 0.84, 'ryBot': 1.02},
    {'u': 0.962, 'z': 11.92,  'cy': 1.32, 'rx': 0.84, 'ryTop': 0.74, 'ryBot': 0.84},
    {'u': 0.984, 'z': 12.48,  'cy': 1.30, 'rx': 0.56, 'ryTop': 0.50, 'ryBot': 0.56},
    {'u': 0.996, 'z': 12.79,  'cy': 1.29, 'rx': 0.28, 'ryTop': 0.26, 'ryBot': 0.28},
    {'u': 1.00,  'z': 12.9,   'cy': 1.29, 'rx': 0.02, 'ryTop': 0.02, 'ryBot': 0.02},
]


def build(include_detached: bool = False) -> TaggedPart:
    part = TaggedPart(
        'ATR72_600',
        'ATR 72-600 — Regional Turboprop',
        'High-wing twin-turboprop regional airliner · 25.8 m long, 27.1 m span · straight-tapered '
        'cleaved wings with pneumatic black de-icer boots, recessed flaps, ailerons, PW127M nacelles '
        'with 4-blade Hamilton Standard clipped paddle propellers, cheek main-gear sponsons, and T-tail.',
    )
    part.Parameter('Flap.Deflect', 18.0, 0.0, 30.0, 'Flap deflection in degrees')
    part.Parameter('Rudder.Deflect', 6.0, -25.0, 25.0, 'Rudder deflection in degrees')

    ev = C.FuselageEval(STATIONS)

    u_join = 0.782
    u_radome = 0.935
    with part.group('Hull', crease=44.0):
        ev.add_loft(part, 'Hull.Barrel', 'skinA', [lerp(0.0, u_join, i / 32) for i in range(33)], half_steps=22)
        for side in (-1, 1):
            ev.add_surface_patch(part, f'Hull.Stripe{side:+d}', 'stripe', 0.16, u_join, 0.46, 0.51, nu=22, nv=6, thickness=0.016, side=side)

    with part.group('Airframe', crease=44.0):
        # Precision hollow SolidArc forward nose, 6-pane recessed cockpit, eyebrows, interior, plug doors & smooth radome
        panes_atr = [
            {'bl': (0.922, 0.988), 'br': (0.904, 0.768), 'tr': (0.878, 0.824), 'tl': (0.890, 0.988), 'wiper': True},
            {'bl': (0.904, 0.768), 'br': (0.876, 0.625), 'tr': (0.858, 0.762), 'tl': (0.878, 0.824), 'broken_stbd': include_detached},
            {'bl': (0.876, 0.625), 'br': (0.848, 0.668), 'tr': (0.844, 0.774), 'tl': (0.858, 0.762)},
        ]
        N.add_faceted_transport_nose(
            part, 'Nose', ev,
            u_join=u_join, u_radome=u_radome, panes=panes_atr,
            skin_mat='skinA', belly_mat='belly', belly_v=0.28,
            bezel_mat='polished', thickness=0.085, center_gap=0.046,
            stripe=(0.46, 0.51, 0.88, 'stripe'),
            eyebrows=True, bezel_w=0.040, corner_r=0.062, depth=0.068,
            door={'u': 0.810, 'v': 0.52, 'w': 0.78, 'h': 1.62, 'sides': (-1, 1)},
            interior_opts={
                'x_rear': 8.25, 'x_front': 10.75, 'z_floor': 0.96, 'z_ceil': 2.74,
                'half_w': 1.18, 'throttle_count': 4,
            },
            sensor_opts={
                'pitot_uvs': [(0.906, 0.44), (0.895, 0.37)],
                'aoa_uv': (0.884, 0.47),
                'tat_uv': (0.870, 0.39),
                'scale': 0.88,
                'well_x_range': (9.22, 10.42),
                'well_w': 0.74,
            },
        )
        N.add_detailed_radome_intact(
            part, 'Radome', ev, u_radome, 'skinB',
            boot_mat='rubberSeal', belly_mat='belly', belly_v=0.28,
            lightning_strips=6, latch_count=4, half_steps=26,
        )

        # Smooth dorsal wing-box saddle fairing (semi-axes!)
        C.add_teardrop_fairing(part, 'Airframe.DorsalFairing', 'skinA',
                               from_frontier(0.0, 3.06, 0.45), 6.2, 1.40, 0.42, segs=36, n_stations=16, power=2.25)
        # Avionics, beacon, APU
        for side in (-1, 1):
            # Smooth lower main-gear cheek blister sponsons (tucked outside hull flank, clear of tunnel!)
            C.add_teardrop_fairing(part, f'Airframe.Sponson{side:+d}', 'skinB',
                                   from_frontier(side * 1.42, 0.68, 0.25), 4.6, 0.46, 0.48, segs=32, n_stations=14, power=2.35)
            C.add_cad_landing_gear(
                part, f'Airframe.MainGear{side:+d}', from_frontier(side * 1.55, 0.78, -0.15),
                0.72, 0.38, 0.20, 2, 'white', 'tire', 'aluBare',
                (0.55 if include_detached else 0.0, 0.0, -side * (0.32 if include_detached else 0.0)),
            )
            # Beveled nose-gear bay doors
            C.add_beveled_bay_door(
                part, f'Airframe.NoseDoor{side:+d}', from_frontier(side * 0.46, 0.36, 9.82),
                1.18, 0.44, 0.042, side, 0.34, 'skinB', 'rib',
            )
        for u in (0.70, 0.28):
            C.add_vhf_antenna(part, f'Airframe.VHF_{int(u * 100)}', ev.pt_sa(u, 1.0, 1), height=0.32, chord=0.28, mat='white')
        C.add_beacon(part, 'Airframe.BeaconTop', ev.pt_sa(0.77, 1.0, 1), radius=0.072)
        apu_f = G.FrameAt(from_frontier(0.0, 2.38, -12.82), (-1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        part.Cylinder('Airframe.APU', 'titanium', apu_f, 0.16, 0.34, Inner=0.10, Segments=20)
        C.add_cad_landing_gear(
            part, 'Airframe.NoseGear', from_frontier(0.0, 0.56, 9.85),
            0.68, 0.26, 0.14, 2, 'white', 'tire', 'aluBare',
            (0.72 if include_detached else 0.0, -0.10 if include_detached else 0.0, 0.08 if include_detached else 0.0),
            taxi_lights=True,
        )

        # High-mounted straight-tapered ATR-72 wings + PW127M nacelles + 4-blade paddle props
        for side in (-1, 1):
            snap = 1.0 if (not include_detached or side == -1) else 0.80
            droop = 0.0 if not include_detached else (-0.32 if side == 1 else -0.10)
            _rle, _st, _wf, eval_w = C.add_cleaved_wing(
                part, f'Wing.{side:+d}', from_frontier(side * 0.98, 2.98, 0.55),
                side, 12.6, 2.75, 1.28, -0.75, 0.18, 0.145, 'skinA',
                camber=0.020, droop_z=droop, steps=18, rounded_tip=True,
                le_mat='deice', le_frac=0.13, le_span=(0.06, 0.96),
                flaps=[
                    {'in': 0.05, 'out': 0.22, 'hinge': 0.72, 'deflect': 18.0, 'drop': 0.05, 'aft': 0.08},
                    {'in': 0.31, 'out': 0.64, 'hinge': 0.72, 'deflect': 16.0, 'drop': 0.05, 'aft': 0.08},
                ],
                aileron={'in': 0.68, 'out': 0.95, 'hinge': 0.74, 'deflect': -4.0 if side == 1 else 4.0},
                flap_tracks=[0.14, 0.38, 0.56],
                snap_frac=snap, root_bury=0.35,
            )
            out_e = 4.35 - 0.98
            ce, _the, _sw, _rz, _tw, le_x, wy, wz = eval_w(out_e)
            hub_x = C.add_turboprop_nacelle(
                part, f'Engine.{side:+d}', (le_x + 0.28, wy, wz - 0.50),
                0.76, 4.75, wz, le_x - 0.25 * ce, ce, side, 'skinA', 'skinB', segs=40,
            )
            C.add_cad_propeller(
                part, f'Prop.{side:+d}', (hub_x, wy, wz - 0.46),
                2.06, 4, 'prop', 'polished', 'propTip',
                style='paddle', spinner_r=0.36, spinner_len=0.74, chord_mul=0.198,
                yaw_offset=0.42 if side == 1 else 0.78, stripe_mat='white',
            )

        # Swept T-tail vertical fin with bullet fairing & cleaved rudder + horizontal stabilizers
        C.add_cleaved_tailfin(
            part, 'Tail.VStab', from_frontier(0.0, 2.46, -9.95),
            4.65, 3.85, 1.55, -2.35, 'stripe',
            thick_ratio=0.095, dorsal_fillet=True, rounded_tip=False, bullet_fairing=True, beacon=True,
            le_mat='deice', le_frac=0.12, rudder_frac=0.28, rudder_angle_deg=6.0,
            actuators=3, root_bury=0.24,
        )
        for side in (-1, 1):
            C.add_cleaved_wing(
                part, f'Tail.HStab{side:+d}', from_frontier(side * 0.12, 7.02, -12.35),
                side, 4.15, 1.58, 0.86, -0.68, 0.0, 0.090, 'skinA',
                camber=0.0, steps=14, rounded_tip=True,
                le_mat='deice', le_frac=0.12,
                elevator={'in': 0.06, 'out': 0.92, 'hinge': 0.68, 'deflect': 4.0},
                twist_root=0.0, twist_tip=0.0, root_bury=0.16,
            )

    return part

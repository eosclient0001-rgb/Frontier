"""SolidArc parametric CAD design: Boeing 737-800 Commercial Airliner (36.4 m long, 35.8 m span)."""

from __future__ import annotations

import math
import aero_cad as C
import aero_nose as N
from aero_cad import G, Air, TaggedPart, from_frontier, lerp

STATIONS = [
    {'u': 0.00,  'z': -18.2, 'cy': 3.10, 'rx': 0.20, 'ryTop': 0.24, 'ryBot': 0.20},
    {'u': 0.08,  'z': -15.3, 'cy': 2.82, 'rx': 0.86, 'ryTop': 0.96, 'ryBot': 0.82},
    {'u': 0.16,  'z': -12.4, 'cy': 2.48, 'rx': 1.48, 'ryTop': 1.62, 'ryBot': 1.42},
    {'u': 0.25,  'z': -9.1,  'cy': 2.16, 'rx': 1.88, 'ryTop': 2.02, 'ryBot': 1.88, 'shoulder': 0.06},
    {'u': 0.52,  'z': 0.7,   'cy': 2.16, 'rx': 1.92, 'ryTop': 2.06, 'ryBot': 1.92, 'shoulder': 0.06},
    {'u': 0.80,  'z': 10.9,  'cy': 2.16, 'rx': 1.92, 'ryTop': 2.06, 'ryBot': 1.92, 'shoulder': 0.06},
    {'u': 0.855, 'z': 12.9,  'cy': 2.12, 'rx': 1.78, 'ryTop': 1.92, 'ryBot': 1.84},
    {'u': 0.892, 'z': 14.3,  'cy': 2.02, 'rx': 1.54, 'ryTop': 1.52, 'ryBot': 1.70},
    {'u': 0.925, 'z': 15.5,  'cy': 1.78, 'rx': 1.24, 'ryTop': 0.94, 'ryBot': 1.38},
    {'u': 0.958, 'z': 16.7,  'cy': 1.62, 'rx': 0.92, 'ryTop': 0.78, 'ryBot': 1.00},
    {'u': 0.985, 'z': 17.65, 'cy': 1.54, 'rx': 0.48, 'ryTop': 0.44, 'ryBot': 0.50},
    {'u': 1.00,  'z': 18.2,  'cy': 1.52, 'rx': 0.04, 'ryTop': 0.04, 'ryBot': 0.04},
]


def build(include_detached: bool = False) -> TaggedPart:
    part = TaggedPart(
        'Boeing737_800',
        'Boeing 737-800 — Narrow-Body Airliner',
        'Twin-turbofan commercial airliner · 36.4 m long, 35.8 m span · cleaved supercritical wings '
        'with recessed 5-panel spoiler bays, hydraulic actuators, segmented Fowler flaps, outboard '
        'ailerons, polished leading-edge slats, blended winglets, CFM56-7B turbofans, and cleaved '
        'empennage with deflected rudder & elevators.',
    )
    part.Parameter('Flap.Deflect', 22.0, 0.0, 40.0, 'Fowler flap deflection in degrees')
    part.Parameter('Spoiler.Deploy', 20.0, 0.0, 60.0, 'Flight spoiler deployment in degrees')
    part.Parameter('Rudder.Deflect', 7.0, -28.0, 28.0, 'Rudder deflection in degrees')

    ev = C.FuselageEval(STATIONS)

    # 1. Intact mid/aft fuselage barrel (up to u_join=0.808, exported into .solidarc;
    #    Three.js runtime keeps the hollow SDF-damaged drive-through cabin up to u=0.808).
    u_join = 0.808
    u_radome = 0.926
    with part.group('Hull', crease=44.0):
        us = [lerp(0.0, u_join, i / 36) for i in range(37)]
        ev.add_loft(part, 'Hull.Barrel', 'skinA', us, half_steps=22)
        for side in (-1, 1):
            ev.add_surface_patch(part, f'Hull.Stripe{side:+d}', 'stripe', 0.16, u_join, 0.46, 0.53, nu=26, nv=6, thickness=0.018, side=side)

    # 1b. Precision hollow SolidArc forward nose & 6-pane flat faceted cockpit (shared by .solidarc & runtime!)
    with part.group('Nose', crease=46.0):
        panes_737 = [
            {'bl': (0.916, 0.990), 'br': (0.898, 0.778), 'tr': (0.875, 0.832), 'tl': (0.887, 0.990), 'wiper': True},
            {'bl': (0.898, 0.778), 'br': (0.875, 0.635), 'tr': (0.858, 0.766), 'tl': (0.875, 0.832), 'broken_port': include_detached},
            {'bl': (0.875, 0.635), 'br': (0.848, 0.692), 'tr': (0.844, 0.784), 'tl': (0.858, 0.766)},
        ]
        N.add_faceted_transport_nose(
            part, 'Nose', ev,
            u_join=u_join, u_radome=u_radome, panes=panes_737,
            skin_mat='skinA', belly_mat='belly', belly_v=0.34,
            bezel_mat='polished', thickness=0.105, center_gap=0.056,
            stripe=(0.46, 0.53, 0.88, 'stripe'),
            eyebrows=True, bezel_w=0.046, corner_r=0.068, depth=0.076,
            cap_radome_bulkhead=False,
            door={'u': 0.834, 'v': 0.54, 'w': 0.88, 'h': 1.82, 'sides': (-1, 1)},
            interior_opts={
                'x_rear': 12.15, 'x_front': 15.10, 'z_floor': 1.48, 'z_ceil': 3.56,
                'half_w': 1.48, 'throttle_count': 2,
            },
            sensor_opts={
                'pitot_uvs': [(0.908, 0.43), (0.898, 0.36)],
                'aoa_uv': (0.885, 0.47),
                'tat_uv': (0.872, 0.39),
                'static_uv': (0.862, 0.46),
                'scale': 1.05,
                'well_x_range': (13.05, 14.62),
                'well_w': 0.98,
            },
        )

    # 1c. Smooth tangent-ogive intact radome (.solidarc + optional runtime intact mode)
    with part.group('RadomeIntact', crease=58.0):
        N.add_detailed_radome_intact(
            part, 'Radome', ev, u_radome, 'skinB',
            boot_mat='rubberSeal', belly_mat='belly', belly_v=0.34,
            lightning_strips=6, latch_count=4, half_steps=28,
        )

    # 1d. Exposed gimbaled flat-plate weather-radar bay (runtime exposedRadome mode)
    if include_detached:
        with part.group('RadomeExposed', crease=36.0):
            N.add_detailed_radome_exposed(part, 'RadarBay', ev, u_radome, half_steps=28)

    # 2. Forward & aft avionics, SATCOM, beacons, APU, nose gear + beveled bay doors
    with part.group('ForeDetails', crease=42.0):
        for u in (0.76, 0.62):
            C.add_vhf_antenna(part, f'Fore.VHF_{int(u * 100)}', ev.pt_sa(u, 1.0, 1), height=0.38, chord=0.34, mat='white')
        C.add_beacon(part, 'Fore.BeaconTop', ev.pt_sa(0.60, 1.0, 1), radius=0.085)
        # Twin-wheel nose landing gear & sleek beveled ribbed nose-gear doors
        C.add_cad_landing_gear(
            part, 'Fore.NoseGear', from_frontier(0.0, 0.86, 13.85),
            1.08, 0.42, 0.22, 2, 'white', 'tire', 'aluBare',
            (0.46, 0.14, 0.08), taxi_lights=True,
        )
        for side in (-1, 1):
            C.add_beveled_bay_door(
                part, f'Fore.NoseDoor{side:+d}', from_frontier(side * 0.62, 0.42, 13.82),
                1.48, 0.60, 0.048, side, 0.22, 'belly', 'rib',
            )
            part.Pipe(f'Fore.NoseDoorStrut{side:+d}', 'polished',
                      [from_frontier(side * 0.22, 0.64, 13.62), from_frontier(side * 0.54, 0.42, 13.62)],
                      0.018, Segments=8)

    with part.group('AftDetails', crease=42.0):
        for u in (0.42, 0.26):
            C.add_vhf_antenna(part, f'Aft.VHF_{int(u * 100)}', ev.pt_sa(u, 1.0, 1), height=0.38, chord=0.34, mat='white')
        sat_p = ev.pt_sa(0.35, 1.0, 1)
        C.add_teardrop_fairing(part, 'Aft.Satcom', 'white',
                               (sat_p[0], sat_p[1], sat_p[2] + 0.06), 3.10, 0.62, 0.26, segs=32, n_stations=14, keel=0.45)
        # Machined APU titanium exhaust nozzle at tailcone apex
        apu_f = G.FrameAt(from_frontier(0.0, 3.10, -18.08), (-1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        part.Cylinder('Aft.APU', 'titanium', apu_f, 0.21, 0.42, Inner=0.14, Segments=24)
        part.Cylinder('Aft.APUVoid', 'void', apu_f, 0.145, 0.10, Segments=20)

    # 3. Smooth bulging Karman belly wing-to-body saddle fairing (stays strictly below cabin floor y=1.18!)
    with part.group('Karman', crease=48.0):
        C.add_teardrop_fairing(part, 'Karman.Belly', 'panel',
                               from_frontier(0.0, 0.56, -0.15), 7.2, 2.08, 0.58, segs=40, n_stations=18, power=2.3, crown=0.92, keel=0.88)

    # 4. Swept low-mounted 737-800 wings (true cleaved flaps, ailerons, recessed 5-panel spoiler bays, LE slats, sharklet!)
    w_span = 15.6
    w_rc = 5.55
    w_tc = 1.48
    w_sweep = -6.4
    w_dih = 1.55
    for side in (-1, 1):
        gname = 'WingPort' if side == 1 else 'WingStbd'
        # Keep .solidarc 100% intact when include_detached is False!
        snap = 1.0 if not include_detached else (0.74 if side == 1 else 1.0)
        droop = 0.0 if not include_detached else (-0.42 if side == 1 else -0.14)
        with part.group(gname, crease=40.0):
            _rle, _st, _wf, eval_w = C.add_cleaved_wing(
                part, f'Wing.{gname}', from_frontier(side * 1.72, 1.12, 1.25),
                side, w_span, w_rc, w_tc, w_sweep, w_dih, 0.125, 'panel',
                camber=0.018, droop_z=droop, steps=18,
                le_mat='polished', le_frac=0.13, le_gap=0.005, le_span=(0.04, 0.96),
                flaps=[
                    {'in': 0.04, 'out': 0.21, 'hinge': 0.72, 'deflect': 22.0, 'drop': 0.09, 'aft': 0.16},
                    {'in': 0.26, 'out': 0.62, 'hinge': 0.72, 'deflect': 20.0, 'drop': 0.08, 'aft': 0.14},
                ],
                aileron={'in': 0.66, 'out': 0.94, 'hinge': 0.74, 'deflect': -5.0 if side == 1 else 5.0},
                spoilers={'in': 0.26, 'out': 0.62, 'c0': 0.54, 'c1': 0.695, 'count': 5,
                          'angles': [0.0, 22.0, 0.0, 18.0, 0.0], 'depth': 0.075, 'panel_thick': 0.036},
                flap_tracks=[0.14, 0.30, 0.44, 0.58],
                winglet={'height': 2.25, 'sweep': 1.25, 'tip_chord': 0.46, 'cant_deg': 16.0, 'mat': 'panel'} if snap >= 0.999 else None,
                snap_frac=snap, root_bury=0.38,
            )

        # CFM56-7B turbofan anchored strictly to exact wing underside at y = 5.25 m
        ex_abs = 5.25
        out_eng = ex_abs - 1.72
        c_e, th_e, _sw, _rz, _tw, le_x, wy, wz = eval_w(out_eng)
        eng_x = le_x + 1.30
        eng_z = 0.50 + (0.18 if not include_detached else 0.0)
        eg = 'EngPort' if side == 1 else 'EngStbd'
        with part.group(eg, crease=44.0):
            C.add_turbofan_nacelle(
                part, f'Engine.{eg}', (eng_x, wy, eng_z),
                1.16, 4.15, 'skinA', 'polished', 'titanium',
                blade_count=24, hamster_pouch=False,
                pylon={'top_z': wz + 0.02, 'aft_x': le_x - c_e * 0.68, 'mat': 'skinA'},
                strake_side=-side, segs=44,
            )

    # 5. Main twin-tire landing gear
    with part.group('MainGear', crease=42.0):
        C.add_cad_landing_gear(
            part, 'MainGear.Port', from_frontier(2.85, 1.05, -0.85),
            1.12, 0.56, 0.32, 2, 'white', 'tire', 'aluBare',
            (0.68, 0.0, -0.45), door_side=1, door_mat='belly',
        )
        if not include_detached:
            C.add_cad_landing_gear(
                part, 'MainGear.Stbd', from_frontier(-2.85, 1.05, -0.85),
                1.12, 0.56, 0.32, 2, 'white', 'tire', 'aluBare',
                (0.0, 0.0, 0.0), door_side=-1, door_mat='belly',
            )

    # 6. Vertical stabilizer (clean intact tip — NO protruding green sticks!) + cleaved rudder + horizontal stabs
    with part.group('Tail', crease=42.0):
        C.add_cleaved_tailfin(
            part, 'Tail.VStab', from_frontier(0.0, 3.25, -13.6),
            6.55, 5.45, 1.72, -3.75, 'stripe',
            thick_ratio=0.095, dorsal_fillet=True, rounded_tip=True, beacon=True,
            le_mat='polished', le_frac=0.11, rudder_frac=0.28, rudder_angle_deg=7.0,
            actuators=3, root_bury=0.55,
        )
        for side in (-1, 1):
            C.add_cleaved_wing(
                part, f'Tail.HStab{side:+d}', from_frontier(side * 0.42, 3.12, -14.8),
                side, 6.45, 2.95, 0.98, -2.45, 0.52, 0.090, 'panel',
                camber=0.0, steps=14, le_mat='polished', le_frac=0.12,
                elevator={'in': 0.08, 'out': 0.92, 'hinge': 0.68, 'deflect': 6.0},
                rounded_tip=True, twist_root=0.0, twist_tip=0.0,
                snap_frac=1.0 if (not include_detached or side == -1) else 0.90,
                root_bury=0.28,
            )

    # 7. Optional standalone detached crash components (runtime GLB only — never exported into intact .solidarc!)
    if include_detached:
        with part.group('WingDetached', crease=40.0):
            C.add_cleaved_wing(
                part, 'Detached.Wing', from_frontier(0.0, 0.0, 0.0),
                -1, 14.8, 5.05, 1.55, -5.8, 1.25, 0.125, 'panel',
                camber=0.018, steps=16, le_mat='polished', le_frac=0.13,
                flaps=[{'in': 0.04, 'out': 0.60, 'hinge': 0.72, 'deflect': 18.0, 'drop': 0.07, 'aft': 0.12}],
                flap_tracks=[0.16, 0.34, 0.52], snap_frac=0.78, root_bury=0.0,
            )
        with part.group('EngDetached', crease=44.0):
            C.add_turbofan_nacelle(
                part, 'Detached.Engine', from_frontier(0.0, 1.05, 0.0),
                1.16, 4.15, 'skinA', 'polished', 'titanium',
                blade_count=24, hamster_pouch=False, pylon=None, strake_side=-1, segs=40,
            )
        with part.group('MainGearDetached', crease=42.0):
            C.add_cad_landing_gear(
                part, 'Detached.Gear', from_frontier(0.0, 1.85, 0.0),
                1.65, 0.64, 0.36, 2, 'white', 'tire', 'aluBare',
                (0.35, 0.25, -0.22), door_side=-1, door_mat='belly',
            )

    return part

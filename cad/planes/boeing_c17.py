"""SolidArc parametric CAD design: Boeing C-17 Globemaster III (48.0 m long, 47.5 m span).

Intact modern strategic military sky-drop transport:
- Forward cockpit nose (u = 0.785 .. 0.936) built via SolidArc's native C++20 Parametric B-rep
  `LoftSectionSheet` -> `CutBody` (project & slice!) -> watertight chamfered thickening:
  6 sleek wraparound main pilot windows + 2 iconic angled trapezoidal eyebrow windows, flush
  chamfered satin-alloy bezels, dark EPDM pressure seals, recessed tinted sliced glazing,
  full 3D glass-cockpit flight deck, crew entry plug door, radome with lightning diverter
  strips, gimbaled chin FLIR turret, and flush dorsal UARRSI aerial refueling slipway.
- High-mounted 25-degree swept supercritical wings with tall blended winglets, 4 deep
  externally-blown flap-track fairings per wing, cleaved Fowler flaps/spoilers/ailerons,
  and 4 forward-slung Pratt & Whitney F117-PW-100 high-bypass turbofans.
- Bulging dorsal wing-box fairing, twin bulbous cheek main-gear sponsons with 12-wheel
  tandem triple-bogie main landing gear, twin-wheel nose gear, and towering swept T-tail
  with torpedo bullet fairing, cleaved rudder, and cleaved elevators.
- The hollow car-sized vehicle cargo bay (u = 0.00 .. 0.785) and separately pivoted animated
  open/close rear ramp, folding loading toes, upper clamshell pressure door, and telescoping
  hydraulic actuators are authored in Three.js (`buildDropshipC17`) from these exact STATIONS.
"""

from __future__ import annotations

import math

import aero_cad as C
import aero_nose as N
from aero_cad import Assembly, G, TaggedPart, from_frontier, lerp

# Exact shared fuselage stations (48.0 m: z = -24.0 .. +24.0, Frontier Y-up, +Z forward).
# Lower belly upsweep runs linearly from (z=-9.12, y=1.32) to (z=-14.88, y=3.30) (+18.97 deg)
# and upper clamshell arch rises to (z=-18.96, y=5.35) so the animated ramp & door close flush.
STATIONS = [
    {'u': 0.000, 'z': -24.00, 'cy': 6.26, 'rx': 0.14, 'ryTop': 0.32, 'ryBot': 0.20},
    {'u': 0.050, 'z': -21.60, 'cy': 6.08, 'rx': 0.78, 'ryTop': 0.56, 'ryBot': 0.34},
    {'u': 0.105, 'z': -18.96, 'cy': 5.78, 'rx': 1.56, 'ryTop': 0.89, 'ryBot': 0.43},
    {'u': 0.150, 'z': -16.80, 'cy': 5.42, 'rx': 2.36, 'ryTop': 1.25, 'ryBot': 1.15},
    {'u': 0.190, 'z': -14.88, 'cy': 4.98, 'rx': 2.86, 'ryTop': 1.69, 'ryBot': 1.68},
    {'u': 0.250, 'z': -12.00, 'cy': 4.46, 'rx': 3.06, 'ryTop': 2.21, 'ryBot': 2.15},
    {'u': 0.310, 'z':  -9.12, 'cy': 3.92, 'rx': 3.16, 'ryTop': 2.75, 'ryBot': 2.60, 'shoulder': 0.08},
    {'u': 0.720, 'z':  10.56, 'cy': 3.92, 'rx': 3.18, 'ryTop': 2.75, 'ryBot': 2.60, 'shoulder': 0.08},
    {'u': 0.785, 'z':  13.68, 'cy': 3.90, 'rx': 3.08, 'ryTop': 2.68, 'ryBot': 2.56, 'shoulder': 0.06},
    {'u': 0.855, 'z':  17.04, 'cy': 3.82, 'rx': 2.86, 'ryTop': 2.48, 'ryBot': 2.46},
    {'u': 0.898, 'z':  19.10, 'cy': 3.55, 'rx': 2.44, 'ryTop': 1.88, 'ryBot': 2.22},
    {'u': 0.936, 'z':  20.93, 'cy': 3.18, 'rx': 1.92, 'ryTop': 1.32, 'ryBot': 1.72},
    {'u': 0.970, 'z':  22.56, 'cy': 2.94, 'rx': 1.24, 'ryTop': 0.92, 'ryBot': 1.08},
    {'u': 0.992, 'z':  23.62, 'cy': 2.84, 'rx': 0.52, 'ryTop': 0.42, 'ryBot': 0.48},
    {'u': 1.000, 'z':  24.00, 'cy': 2.82, 'rx': 0.04, 'ryTop': 0.04, 'ryBot': 0.04},
]


def build(include_detached: bool = False) -> TaggedPart:
    part = TaggedPart(
        'BoeingC17',
        'Boeing C-17 Globemaster III — Heavy Strategic Dropship',
        'Modern 4-turbofan military strategic airlifter · 48.0 m long, 47.5 m span · SolidArc '
        'C++20 B-rep CutBody 6-pane + eyebrow cockpit nose, high 25-deg swept wings with tall '
        'blended winglets, 4× F117-PW-100 turbofans, 12-wheel sponson main gear, towering T-tail, '
        'and cavernous car-sized rear cargo bay with animated open/close ramp & clamshell door.',
    )
    part.Parameter('Flap.Deflect', 10.0, 0.0, 40.0, 'Externally-blown flap trim in degrees')
    part.Parameter('Rudder.Deflect', 0.0, -25.0, 25.0, 'Rudder deflection in degrees')

    ev = C.FuselageEval(STATIONS)
    u_join = 0.785
    u_radome = 0.936

    # Intact reference fuselage barrel for .solidarc export (Three.js runtime builds hollow
    # interior + animated open/close rear cargo ramp & clamshell door from the exact same STATIONS).
    with part.group('Hull', crease=44.0):
        us = [lerp(0.0, u_join, i / 38) for i in range(39)]
        ev.add_loft(part, 'Hull.Barrel', 'skinA', us, half_steps=26)

    with part.group('Airframe', crease=44.0):
        # 1. Iconic C-17 6-pane wraparound windshield + 2 angled eyebrow windows (SolidArc B-rep CutBody!)
        panes_c17 = [
            {'bl': (0.916, 0.988), 'br': (0.902, 0.790), 'tr': (0.874, 0.838), 'tl': (0.884, 0.988), 'wiper': True},
            {'bl': (0.902, 0.790), 'br': (0.878, 0.650), 'tr': (0.858, 0.768), 'tl': (0.874, 0.838)},
            {'bl': (0.878, 0.650), 'br': (0.850, 0.678), 'tr': (0.846, 0.780), 'tl': (0.858, 0.768)},
        ]
        N.add_faceted_transport_nose(
            part, 'Nose', ev,
            u_join=u_join, u_radome=u_radome, panes=panes_c17,
            skin_mat='skinA', belly_mat='belly', belly_v=0.14,
            bezel_mat='dull', thickness=0.125, center_gap=0.072,
            eyebrows=True,
            eyebrow_spec={'u': 0.852, 'v': 0.892, 'w': 0.72, 'h': 0.28, 'r': 0.115},
            bezel_w=0.042, corner_r=0.078, depth=0.095,
            door={'u': 0.818, 'v': 0.40, 'w': 1.02, 'h': 2.08, 'sides': (1,)},
            interior_opts={
                'x_rear': 14.10, 'x_front': 19.60, 'z_floor': 2.85, 'z_ceil': 5.85,
                'half_w': 2.25, 'throttle_count': 4, 'sidestick': True,
            },
            sensor_opts={
                'pitot_uvs': [(0.906, 0.48), (0.894, 0.41)],
                'aoa_uv': (0.884, 0.50),
                'tat_uv': (0.870, 0.40),
                'static_uv': (0.856, 0.49),
                'scale': 1.25,
                'well_x_range': (15.10, 17.55),
                'well_w': 1.38,
            },
        )

        # 2. Sleek intact weather radome with 8 lightning diverter strips & latch ring
        N.add_detailed_radome_intact(
            part, 'Radome', ev, u_radome, 'stealthDark',
            boot_mat='rubberSeal', lightning_strips=8, latch_count=8, half_steps=30,
        )

        # 3. Flush dorsal UARRSI aerial refueling boom receptacle slipway aft of cockpit
        ref_p = ev.pt_sa(0.812, 0.996, 1)
        rf = G.FrameAt((ref_p[0], 0.0, ref_p[2] + 0.02), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
        with part.group('Airframe', 24.0):
            part.Profile('Airframe.RefuelBezel', 'gunmetal', rf,
                         G.EnsureCounterClockwise(Assembly.RoundedRectangle(1.45, 0.72, 0.16)), 0.045, Start=-0.02,
                         Inner=G.EnsureCounterClockwise(Assembly.RoundedRectangle(1.12, 0.44, 0.10)), ArcSegments=6)
            part.Profile('Airframe.RefuelWell', 'void', rf,
                         G.EnsureCounterClockwise(Assembly.RoundedRectangle(1.10, 0.42, 0.10)), 0.025, Start=-0.03, ArcSegments=6)
            # Slipway guide stripes
            for si, ys in enumerate((-0.42, 0.42)):
                sf = G.FrameAt((ref_p[0] - 0.10, ys, ref_p[2] + 0.015), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
                part.Block(f'Airframe.RefuelStripe{si}', 'propTip', sf, 1.85, 0.075, 0.02)

        # 4. Gimbaled twin-lens FLIR / EVS sensor turret beneath forward chin
        flir_p = from_frontier(0.0, 1.32, 19.65)
        flir_f = G.FrameAt(flir_p, (0.0, 0.0, -1.0), (1.0, 0.0, 0.0))
        part.Cylinder('Airframe.FlirBase', 'gunmetal', flir_f, 0.28, 0.14, Segments=20)
        ball = [(max(0.0, 0.23 * math.sin(a)), 0.09 + 0.23 * (1.0 - math.cos(a))) for a in [i * math.pi / 12 for i in range(13)]]
        part.Revolve('Airframe.FlirBall', 'stealthDark', flir_f, C.ccw_lathe(ball), Segments=22)
        for ls in (-1, 1):
            lf = G.FrameAt(from_frontier(ls * 0.078, 1.00, 19.86), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
            part.Cylinder(f'Airframe.FlirLens{ls:+d}', 'polished', lf, 0.058, 0.048, Inner=0.040, Segments=16)
            part.Cylinder(f'Airframe.FlirOpt{ls:+d}', 'glass', lf, 0.042, 0.036, Segments=16)

        # 5. Sleek flush dorsal wing-box blister fairing (blended into y=6.67 crown, above ceiling ribs!)
        C.add_teardrop_fairing(
            part, 'Airframe.DorsalFairing', 'skinA',
            from_frontier(0.0, 6.56, 1.60), 14.8, 2.70, 0.46,
            segs=44, n_stations=18, power=2.35, crown=0.72, keel=0.22,
        )

        # 6. Twin bulbous cheek main-gear sponsons (full length 11.8 m covering all 3 bogies!) + 12-wheel gear
        for side in (-1, 1):
            C.add_teardrop_fairing(
                part, f'Airframe.Sponson{side:+d}', 'skinB',
                from_frontier(side * 3.16, 1.64, -0.30), 11.8, 0.96, 0.88,
                segs=36, n_stations=18, power=2.45,
            )
            # 3 tandem dual-tire bogies per side = 12 main wheels total (touching y = 0.0)
            for bi, gz in enumerate((-2.80, -0.25, 2.30)):
                C.add_cad_landing_gear(
                    part, f'Airframe.MainGear{side:+d}_{bi}', from_frontier(side * 3.06, 1.12, gz),
                    0.96, 0.56, 0.36, 2, 'dull', 'tire', 'aluBare',
                    (0.0, 0.0, 0.0),
                )
            # Forward sponson wheel-well seam panel
            df = G.FrameAt(from_frontier(side * 4.02, 1.72, -0.25), (0.0, float(side), 0.0), (1.0, 0.0, 0.0))
            part.Profile(f'Airframe.SponsonPanel{side:+d}', 'seam', df,
                         G.EnsureCounterClockwise(Assembly.RoundedRectangle(5.2, 0.65, 0.14)), 0.025,
                         Inner=G.EnsureCounterClockwise(Assembly.RoundedRectangle(5.05, 0.52, 0.10)), ArcSegments=5)

        # Twin-wheel nose landing gear (touching y = 0.0, open bay doors + taxi lights)
        C.add_cad_landing_gear(
            part, 'Airframe.NoseGear', from_frontier(0.0, 1.38, 16.30),
            1.14, 0.52, 0.28, 2, 'dull', 'tire', 'aluBare',
            (0.0, 0.0, 0.0), taxi_lights=True, door_side=1, door_mat='skinB',
        )

        # Dorsal VHF/SATCOM antennas & anti-collision beacon
        for u in (0.74, 0.34):
            C.add_vhf_antenna(part, f'Airframe.VHF_{int(u * 100)}', ev.pt_sa(u, 1.0, 1), height=0.44, chord=0.40, mat='skinA')
        C.add_beacon(part, 'Airframe.BeaconTop', ev.pt_sa(0.84, 1.0, 1), radius=0.10)
        sat_p = ev.pt_sa(0.46, 1.0, 1)
        C.add_teardrop_fairing(part, 'Airframe.Satcom', 'skinB', (sat_p[0], 0.0, sat_p[2] + 0.12),
                               1.65, 0.52, 0.22, segs=24, n_stations=10, keel=0.45)

        # 7. High-mounted 25-degree swept supercritical wings + tall winglets + 4× F117 turbofans!
        w_rx, w_ry, w_rz = 2.15, 6.20, 2.85
        w_span, w_rc, w_tc, w_sw, w_dih = 21.6, 6.85, 2.05, -8.25, -1.15
        for side in (-1, 1):
            _rle, _st, _wf, eval_w = C.add_cleaved_wing(
                part, f'Wing.{side:+d}', from_frontier(side * w_rx, w_ry, w_rz),
                side, w_span, w_rc, w_tc, w_sw, w_dih, 0.132, 'skinA',
                camber=0.020, droop_z=0.0, steps=18,
                le_mat='dull', le_frac=0.11, le_gap=0.005, le_span=(0.04, 0.96),
                flaps=[
                    {'in': 0.06, 'out': 0.22, 'hinge': 0.72, 'deflect': 10.0, 'drop': 0.06, 'aft': 0.10},
                    {'in': 0.28, 'out': 0.52, 'hinge': 0.72, 'deflect': 10.0, 'drop': 0.06, 'aft': 0.10},
                    {'in': 0.56, 'out': 0.70, 'hinge': 0.72, 'deflect': 8.0, 'drop': 0.05, 'aft': 0.08},
                ],
                aileron={'in': 0.74, 'out': 0.95, 'hinge': 0.74, 'deflect': 0.0},
                spoilers={'in': 0.24, 'out': 0.68, 'c0': 0.54, 'c1': 0.695, 'count': 4,
                          'angles': [0.0, 0.0, 0.0, 0.0], 'depth': 0.075, 'panel_thick': 0.036},
                flap_tracks=[0.14, 0.30, 0.46, 0.62],
                winglet={'height': 2.95, 'sweep': 1.55, 'tip_chord': 0.58, 'cant_deg': 18.0, 'mat': 'skinA'},
                snap_frac=1.0, root_bury=0.55,
            )
            # 2 massive Pratt & Whitney F117-PW-100 turbofans per wing on forward-slung pylons
            for idx, ex_abs in enumerate((7.55, 13.95)):
                out_e = ex_abs - w_rx
                ce, _the, _sw, _rz, _tw, le_x, wy, wz = eval_w(out_e)
                eng_r = 1.34
                eng_len = 4.95
                eng_x = le_x + 1.55
                eng_z = wz - 1.58
                C.add_turbofan_nacelle(
                    part, f'Engine.{side:+d}_{idx}', (eng_x, wy, eng_z),
                    eng_r, eng_len, 'skinA', 'polished', 'titanium',
                    blade_count=26, hamster_pouch=False,
                    pylon={'top_z': wz + 0.04, 'aft_x': le_x - ce * 0.68, 'mat': 'skinB'},
                    strake_side=-side, segs=40,
                )

        # 8. Towering swept T-tail vertical fin with torpedo bullet fairing + horizontal stabilizers
        # Keep root bury above the hollow tailcone cargo-bay ceiling!
        C.add_cleaved_tailfin(
            part, 'Tail.VStab', from_frontier(0.0, 6.52, -16.8),
            9.28, 7.25, 3.25, -4.85, 'skinA',
            thick_ratio=0.098, dorsal_fillet=True, rounded_tip=False, bullet_fairing=True, beacon=True,
            le_mat='dull', le_frac=0.10, rudder_frac=0.28, rudder_angle_deg=0.0,
            actuators=4, root_bury=0.20,
        )
        for side in (-1, 1):
            C.add_cleaved_wing(
                part, f'Tail.HStab{side:+d}', from_frontier(side * 0.24, 15.65, -21.65),
                side, 9.6, 3.25, 1.48, -2.95, -0.35, 0.092, 'skinA',
                camber=0.0, steps=14, le_mat='dull', le_frac=0.10,
                elevator={'in': 0.06, 'out': 0.92, 'hinge': 0.68, 'deflect': 0.0},
                rounded_tip=True, twist_root=0.0, twist_tip=0.0,
                snap_frac=1.0, root_bury=0.28,
            )

        # Signature yellow/dark USAF tail flash band on vertical stabilizer flanks
        for side in (-1, 1):
            tf = G.FrameAt(from_frontier(side * 0.185, 13.65, -22.35), (0.0, float(side), 0.0), (1.0, 0.0, 0.0))
            part.Block(f'Tail.Flash{side:+d}', 'propTip', tf, 2.65, 0.28, 0.05)

    return part

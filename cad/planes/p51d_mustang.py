"""SolidArc parametric CAD design: P-51D Mustang WW2 Fighter (9.8 m long, 11.3 m span)."""

from __future__ import annotations

import math
import aero_cad as C
from aero_cad import G, Air, Assembly, TaggedPart, clamp, from_frontier, lerp

STATIONS = [
    {'u': 0.00, 'z': -4.90, 'cy': 1.24, 'rx': 0.07, 'ryTop': 0.24, 'ryBot': 0.18},
    {'u': 0.16, 'z': -3.32, 'cy': 1.24, 'rx': 0.24, 'ryTop': 0.44, 'ryBot': 0.34},
    {'u': 0.36, 'z': -1.36, 'cy': 1.22, 'rx': 0.42, 'ryTop': 0.54, 'ryBot': 0.48},
    {'u': 0.56, 'z': 0.60,  'cy': 1.22, 'rx': 0.50, 'ryTop': 0.58, 'ryBot': 0.56, 'shoulder': -0.05},
    {'u': 0.76, 'z': 2.55,  'cy': 1.22, 'rx': 0.46, 'ryTop': 0.60, 'ryBot': 0.56},
    {'u': 0.90, 'z': 3.92,  'cy': 1.20, 'rx': 0.38, 'ryTop': 0.50, 'ryBot': 0.48},
    {'u': 0.97, 'z': 4.62,  'cy': 1.18, 'rx': 0.35, 'ryTop': 0.36, 'ryBot': 0.36},
    {'u': 1.00, 'z': 4.90,  'cy': 1.18, 'rx': 0.33, 'ryTop': 0.33, 'ryBot': 0.33},
]


def build(include_detached: bool = False) -> TaggedPart:
    part = TaggedPart(
        'P51D_Mustang',
        'North American P-51D Mustang — WW2 Fighter',
        'Single-seat long-range escort fighter · 9.8 m long, 11.3 m span · Packard Merlin V-12 cowling, '
        'yellow theater nose band, D-Day invasion stripes, conformal anti-glare deck, sculpted ventral '
        'Meredith-effect radiator scoop, 6-per-side swept shrouded exhaust stacks, blown teardrop bubble '
        'canopy with fitted windscreen bow arch, laminar-flow cleaved wings, 6× .50-cal Brownings, '
        '75-gal drop tank, parabolic spinner with 4-blade cuffed Hamilton Standard prop, and cleaved tail.',
    )
    part.Parameter('Flap.Deflect', 24.0, 0.0, 47.0, 'Flap deflection in degrees')
    part.Parameter('Rudder.Deflect', 6.0, -30.0, 30.0, 'Rudder deflection in degrees')

    ev = C.FuselageEval(STATIONS)

    # 1. Silky-smooth multi-band segmented fuselage (zero pixelated band edges!)
    with part.group('Body', crease=48.0):
        bands = [
            (0.00, 0.21, 'skinA', 8),
            (0.21, 0.24, 'white', 3),
            (0.24, 0.27, 'black', 3),
            (0.27, 0.30, 'white', 3),
            (0.30, 0.33, 'black', 3),
            (0.33, 0.36, 'white', 3),
            (0.36, 0.90, 'skinA', 18),
            (0.90, 0.999, 'yellow', 8),
        ]
        ev.add_segmented_hull(part, 'Hull', bands, half_steps=24, crease=48.0)

        # Conformal curved matte anti-glare deck panel ahead of windscreen (zero flat overhang!)
        ev.add_surface_patch(part, 'Hull.AntiGlare', 'interior', 0.67, 0.90, 0.72, 1.0, nu=16, nv=10, thickness=0.010, side=0)
        # Conformal bare-aluminum lower belly panel
        for side in (-1, 1):
            ev.add_surface_patch(part, f'Hull.Belly{side:+d}', 'belly', 0.36, 0.90, 0.02, 0.34, nu=20, nv=12, thickness=0.010, side=side)
            # Tapered teardrop stainless exhaust shroud + 6 angled hollow beveled fishtail exhaust stubs!
            ev.add_surface_patch(part, f'Exhaust.Shroud{side:+d}', 'gunmetal', 0.715, 0.895, 0.545, 0.675, nu=12, nv=6, thickness=0.008, side=side)
            ev.add_surface_patch(part, f'Exhaust.Plate{side:+d}', 'polished', 0.725, 0.885, 0.560, 0.660, nu=10, nv=6, thickness=0.014, side=side)
            for k in range(6):
                ex = 3.74 - k * 0.255
                eu = ev.u_at_x(ex)
                p0 = ev.pt_sa(eu, 0.61, side)
                axis = G.Normalize((-0.72, side * 0.69, -0.09))
                sf_e = G.FrameAt((p0[0] + 0.01, p0[1] - side * 0.01, p0[2]), axis, (0.0, 0.0, 1.0))
                part.Cylinder(f'Exhaust.Stack{side:+d}_{k}', 'exhaust', sf_e, 0.038, 0.175, Inner=0.025, Segments=12)
                part.Cylinder(f'Exhaust.Bore{side:+d}_{k}', 'void', sf_e, 0.026, 0.045, Start=0.02, Segments=10)
            # Recessed Merlin side carburetor intake cooling louver vents
            for lv in range(4):
                lu = 0.865 - lv * 0.018
                lp = ev.pt_sa(lu, 0.42, side)
                ln = ev.normal_sa(lu, 0.42, side)
                ln = (-ln[0], -ln[1], -ln[2])
                part.Block(f'Hull.Louver{side:+d}_{lv}', 'seam',
                           G.FrameAt(lp, ln, (1.0, 0.0, 0.0)), 0.055, 0.11, 0.012, Start=-0.006, Round=0.012)
            # Plane-fitted fuselage roundel (zero clipping!)
            C.add_fuselage_roundel(part, f'Roundel.Hull{side:+d}', ev, -0.98, 1.24, side, 0.34)

        # Crisp Dzus-fastener cowling seam collar rings (u=0.90 yellow nose band & u=0.72 firewall)
        for ci, cu in enumerate((0.90, 0.72)):
            st_c = ev.sample(cu)
            _, ro = ev.ring_2d(cu, half_steps=28, scale=1.012)
            _, ri = ev.ring_2d(cu, half_steps=28, scale=0.985)
            part.Profile(f'Hull.CowlRing{ci}', 'seam',
                         G.FrameAt((st_c['z'] - 0.012, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                         G.EnsureCounterClockwise(G.PolygonLoop(ro)), 0.024,
                         Inner=G.EnsureCounterClockwise(G.PolygonLoop(ri)))

        # Hollow chamfered chin carburetor intake scoop + iconic ventral Meredith-effect radiator belly fairing & exit flap
        C.add_scoop_fairing(part, 'Scoop.Chin', 'yellow', 'gunmetal',
                            from_frontier(0.0, 0.82, 4.48), 0.32, 0.22, 1.18, segs=32)
        cs_f = G.FrameAt(from_frontier(0.0, 0.82, 4.48), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        part.Profile('Scoop.ChinLip', 'polished', cs_f,
                     G.EnsureCounterClockwise(G.PolygonLoop(Air.Oval(0.165, 0.115, 0.0, 24, Power=2.3))), 0.045,
                     Inner=G.EnsureCounterClockwise(G.PolygonLoop(Air.Oval(0.125, 0.082, 0.0, 24, Power=2.3))))
        C.add_teardrop_fairing(part, 'Scoop.RadiatorBody', 'belly',
                               from_frontier(0.0, 0.72, -0.58), 3.05, 0.38, 0.38, segs=36, n_stations=16, power=2.45, crown=0.9, keel=1.0)
        C.add_scoop_fairing(part, 'Scoop.RadiatorIntake', 'belly', 'dull',
                            from_frontier(0.0, 0.62, 0.86), 0.60, 0.36, 1.12, segs=28)
        rf = G.FrameAt(from_frontier(0.0, 0.50, -1.78), G.Normalize((-0.30, 0.0, -0.95)), (1.0, 0.0, 0.0))
        part.Profile('Scoop.ExitFlap', 'dull', rf, G.EnsureCounterClockwise(Assembly.RoundedRectangle(0.46, 0.52, 0.06)), 0.036, ArcSegments=5)

        # Sleek blown teardrop Dallas-hood bubble canopy + curved sill frame + fitted windscreen bow arch!
        can_x0, can_x1 = -1.07, 1.33
        can_base_z = 1.66
        can_f = G.FrameAt((can_x0, 0.0, can_base_z), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        can_secs = []
        n_c = 18
        c_segs = 32
        for i in range(n_c):
            t = i / (n_c - 1)
            rx = max(0.014, 0.36 * (math.sin(t * math.pi) ** 0.50))
            rz = max(0.014, 0.56 * (math.sin((t ** 0.72) * math.pi) ** 0.56))
            pts = Air.Oval(rx, rz, 0.0, c_segs, Power=2.1, Crown=1.0, Keel=0.14)
            can_secs.append((G.EnsureCounterClockwise(G.PolygonLoop(pts)), t * (can_x1 - can_x0)))
        part.Loft('Canopy.Glass', 'cockpitTint', can_f, can_secs, MatchVertices=True)
        # Internal pilot cockpit tub, dark instrument coaming, K-14 reflector gunsight & armor headrest (cleanly inside!)
        part.Block('Canopy.Dash', 'dash',
                   G.FrameAt((0.72, 0.0, 1.56), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)), 0.32, 0.32, 0.14, Round=0.03)
        part.Block('Canopy.K14Sight', 'gunmetal',
                   G.FrameAt((0.74, 0.0, 1.72), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)), 0.09, 0.09, 0.10, Round=0.015)
        part.Block('Canopy.ArmorPlate', 'interior',
                   G.FrameAt((0.02, 0.0, 1.80), G.Normalize((0.96, 0.0, 0.28)), (0.0, 1.0, 0.0)), 0.26, 0.30, 0.040, Round=0.03)
        part.Block('Canopy.HeadPad', 'leather',
                   G.FrameAt((0.06, 0.0, 1.94), G.Normalize((0.96, 0.0, 0.28)), (0.0, 1.0, 0.0)), 0.18, 0.12, 0.045, Round=0.03)

        def can_dims(t_val: float) -> tuple[float, float]:
            tv = max(0.0, min(1.0, t_val))
            return (
                max(0.014, 0.36 * (math.sin(tv * math.pi) ** 0.50)),
                max(0.014, 0.56 * (math.sin((tv ** 0.72) * math.pi) ** 0.56)),
            )

        def can_pt(t_val: float, ang: float, pad: float = 0.0) -> tuple[float, float, float]:
            rx, rz = can_dims(t_val)
            x = lerp(can_x0, can_x1, max(0.0, min(1.0, t_val)))
            y = (rx + pad) * Air.Fair(math.cos(ang), 2.1)
            z = can_base_z + (rz + pad) * Air.Fair(math.sin(ang), 2.1)
            return (x, y, z)

        def hull_z_at(x: float, y_abs: float) -> float:
            u = ev.u_at_x(x)
            lo, hi = 0.50, 1.00
            for _ in range(12):
                mid = 0.5 * (lo + hi)
                pm = ev.pt_sa(u, mid, 1)
                if abs(pm[1]) > y_abs:
                    lo = mid
                else:
                    hi = mid
            return ev.pt_sa(u, 0.5 * (lo + hi), 1)[2]

        # Curved flush canopy sill ring tracing exact bubble-to-fuselage intersection seam!
        sill_ring = []
        for side in (-1, 1):
            sill_pts = []
            for i in range(1, n_c - 1):
                t = i / (n_c - 1)
                x = lerp(can_x0, can_x1, t)
                lo, hi = 0.0, math.pi * 0.49
                for _ in range(12):
                    mid = 0.5 * (lo + hi)
                    _, cy, cz = can_pt(t, mid, 0.0)
                    if cz < hull_z_at(x, abs(cy)):
                        lo = mid
                    else:
                        hi = mid
                _, cy, cz = can_pt(t, 0.5 * (lo + hi), 0.008)
                sill_pts.append((x, side * abs(cy), cz + 0.004))
            part.Pipe(f'Canopy.Sill{side:+d}', 'skinA', [
                (can_x0 + 0.04, 0.0, hull_z_at(can_x0 + 0.04, 0.0) - 0.008),
                *sill_pts,
                (can_x1 - 0.04, 0.0, hull_z_at(can_x1 - 0.04, 0.0) - 0.008),
            ], 0.022, Segments=10)
            sill_ring.append(sill_pts)

        # Fitted front armored windscreen bow arch traced mathematically along actual swept bubble surface!
        t_bow = 0.74
        bow_pts = []
        for i in range(25):
            a = i * math.pi / 24.0
            t_loc = t_bow - 0.055 * math.sin(a)
            px, py, pz = can_pt(t_loc, a, 0.010)
            hz = hull_z_at(px, abs(py))
            if pz >= hz - 0.03:
                bow_pts.append((px, py, max(pz, hz - 0.01)))
        part.Pipe('Canopy.BowArch', 'skinA', bow_pts, 0.022, Segments=12)

        # Twin angled P-51D front armored windscreen framing mullions + crisp front lip bow!
        for side in (-1, 1):
            a_top = math.pi * 0.5 - side * 0.46
            a_bot = math.pi * 0.5 - side * 0.62
            p_top = can_pt(t_bow - 0.055 * math.sin(a_top), a_top, 0.010)
            p_mid = can_pt(0.84, 0.5 * (a_top + a_bot), 0.010)
            bx, by, bz = can_pt(0.94, a_bot, 0.010)
            p_bot = (bx, by, hull_z_at(bx, abs(by)) - 0.018)
            part.Pipe(f'Canopy.WindStrut{side:+d}', 'skinA', [p_bot, p_mid, p_top], 0.016, Segments=10)

        # Dorsal swept whip antenna mast
        part.Pipe('Canopy.Antenna', 'gunmetal',
                  [from_frontier(0.0, 1.72, -1.35), from_frontier(0.0, 2.38, -1.62)], 0.014, Segments=8)

        # Parabolic spinner + 4-blade rubber-cuffed Hamilton Standard paddle prop
        C.add_cad_propeller(
            part, 'Prop', from_frontier(0.0, 1.18, 4.90),
            1.70, 4, 'prop', 'yellow', 'propTip',
            style='cuffed', spinner_r=0.355, spinner_len=0.86, chord_mul=0.195, yaw_offset=0.78,
        )

        # Smooth Karman wing-root fillets + laminar-flow cleaved wings + 6× .50-cal Brownings + drop tank
        C.add_teardrop_fairing(part, 'Karman.Root', 'skinA',
                               from_frontier(0.0, 0.96, 0.75), 3.10, 0.62, 0.30, segs=32, n_stations=14)
        for side in (-1, 1):
            snap = 1.0 if (not include_detached or side == -1) else 0.78
            droop = 0.0 if not include_detached else (-0.18 if side == 1 else 0.0)
            rle, wst, wf, eval_w = C.add_cleaved_wing(
                part, f'Wing.{side:+d}', from_frontier(side * 0.44, 0.96, 1.05),
                side, 5.25, 2.52, 1.18, -0.42, 0.48, 0.120, 'skinA',
                camber=0.022, droop_z=droop, steps=20, rounded_tip=True,
                le_mat='polished', le_frac=0.10, le_span=(0.06, 0.94),
                flaps=[{'in': 0.04, 'out': 0.48, 'hinge': 0.74, 'deflect': 24.0}],
                aileron={'in': 0.52, 'out': 0.93, 'hinge': 0.75, 'deflect': -6.0 if side == 1 else 6.0},
                snap_frac=snap, root_bury=0.22,
            )
            # 3 staggered .50-cal M2 Browning muzzles seated strictly at the exact wing LE chord!
            for g in range(3):
                out_g = 1.82 + g * 0.24
                if out_g < 5.25 * snap - 0.15:
                    _c, _th, _sw, _rz, _tw, le_x, wy, wz = eval_w(out_g)
                    part.Pipe(f'Wing.Gun{side:+d}_{g}', 'gunmetal',
                              [(le_x - 0.16, wy, wz), (le_x + 0.30 - g * 0.025, wy, wz)], 0.022, Segments=10)
            if side == -1:
                C.add_wing_roundel(part, 'Roundel.WingStbd', wf, wst, side, 3.20, 0.42, 0.56, camber=0.022, steps=20)
                # 75-gal teardrop aluminum underwing drop tank on streamlined airfoil pylon
                out_t = 1.72
                ct, tht, _sw, _rz, _tw, le_x, wy, wz = eval_w(out_t)
                C.add_teardrop_fairing(part, 'DropTank.Pylon', 'dull',
                                       (le_x - ct * 0.34, wy, wz - 0.22), 0.82, 0.045, 0.22, segs=16, n_stations=8)
                C.add_teardrop_fairing(part, 'DropTank.Body', 'belly',
                                       (le_x - ct * 0.34, wy, wz - 0.52), 1.98, 0.25, 0.25, segs=32, n_stations=16)

        # Undercarriage (starboard collapsed main gear + tailwheel)
        C.add_cad_landing_gear(
            part, 'MainGear.Stbd', from_frontier(-1.35, 0.92, 1.05),
            0.72, 0.32, 0.16, 1, 'belly', 'tire', 'aluBare',
            (0.42 if include_detached else 0.0, 0.0, -0.82 if include_detached else 0.0),
            door_side=-1, door_mat='belly',
        )
        if not include_detached:
            C.add_cad_landing_gear(
                part, 'MainGear.Port', from_frontier(1.35, 0.92, 1.05),
                0.72, 0.32, 0.16, 1, 'belly', 'tire', 'aluBare',
                (0.0, 0.0, 0.0), door_side=1, door_mat='belly',
            )
        C.add_cad_landing_gear(
            part, 'TailGear', from_frontier(0.0, 0.98, -4.15),
            0.32, 0.14, 0.08, 1, 'dull', 'tire', 'aluBare', (-0.12, 0.0, 0.0),
        )

        # Iconic P-51D vertical fin with sweeping dorsal fillet & cleaved rudder + horizontal stabilizers
        C.add_cleaved_tailfin(
            part, 'Tail.VStab', from_frontier(0.0, 1.40, -3.95),
            1.80, 1.68, 0.78, -0.40, 'skinA',
            thick_ratio=0.09, dorsal_fillet=True, rounded_tip=True, beacon=False,
            rudder_frac=0.32, rudder_angle_deg=6.0, actuators=2, root_bury=0.14,
        )
        for side in (-1, 1):
            C.add_cleaved_wing(
                part, f'Tail.HStab{side:+d}', from_frontier(side * 0.10, 1.38, -4.15),
                side, 1.98, 1.08, 0.58, -0.20, 0.0, 0.085, 'skinA',
                camber=0.0, steps=14, rounded_tip=True,
                elevator={'in': 0.08, 'out': 0.92, 'hinge': 0.66, 'deflect': 5.0},
                twist_root=0.0, twist_tip=0.0, root_bury=0.14,
            )

    return part

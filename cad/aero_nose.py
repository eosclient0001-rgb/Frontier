"""SolidArc StudioKit aerospace CAD library for high-detail aircraft noses & cockpits.

Every body emitted here is authored with pure SolidArc StudioKit parametric primitives
(`Loft`, `Revolve`, `Profile(..., Inner=...)`, `Cylinder(..., Inner=...)`, `Block(Round=...)`,
`Pipe`, `Common.Outline(..., Round=...)`, `Common.ChamferRing`, `Common.FilletRing`,
`Common.TaperCollar`, and `Part.Weld` -> `CombinationUnion` in `.solidarc`), so every
generated `.solidarc` document passes `ValidateSolidArc.ValidateDocument` and every mesh
solid is watertight/closed under `aero_cad.check_open_solids`.

Coordinate convention (SolidArc): +X = forward, +Y = port, +Z = up.
"""

from __future__ import annotations

import math
from typing import Callable

import aero_brep as B
import aero_cad as C
from aero_cad import Air, Assembly, Common, G, TaggedPart, ccw_lathe, clamp, lerp


# ---------------------------------------------------------------------------
# 2D / 3D CAD geometry utilities
# ---------------------------------------------------------------------------
def _v_add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _v_sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _v_scale(a, s: float):
    return (a[0] * s, a[1] * s, a[2] * s)


def _v_dot(a, b) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _v_cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _v_len(a) -> float:
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def _v_norm(a, fallback=(0.0, 0.0, 1.0)):
    ln = _v_len(a)
    return (a[0] / ln, a[1] / ln, a[2] / ln) if ln > 1e-10 else fallback


def _v_lerp(a, b, t: float):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def _min_edge_2d(pts: list[tuple[float, float]]) -> float:
    n = len(pts)
    best = 1e9
    for i in range(n):
        a = pts[i]
        b = pts[(i + 1) % n]
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        if d < best:
            best = d
    return best


def _ensure_ccw_2d(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    out = [(float(x), float(y)) for x, y in pts]
    if G.SignedArea(out) < 0.0:
        out.reverse()
    return out


def _offset_poly_2d(pts: list[tuple[float, float]], delta: float) -> list[tuple[float, float]]:
    """Exact mitered 2D polygon offset (delta > 0 expands outward, delta < 0 insets inward)
    with safe miter clamping so concave/acute corners never invert or spike."""
    ccw = _ensure_ccw_2d(pts)
    n = len(ccw)
    if abs(delta) < 1e-9 or n < 3:
        return ccw
    normals = []
    for i in range(n):
        x0, y0 = ccw[i]
        x1, y1 = ccw[(i + 1) % n]
        dx, dy = x1 - x0, y1 - y0
        ln = max(1e-9, math.hypot(dx, dy))
        # Outward normal for CCW polygon is (+dy, -dx)
        normals.append((dy / ln, -dx / ln))
    out = []
    for i in range(n):
        n0 = normals[(i - 1) % n]
        n1 = normals[i]
        mx, my = n0[0] + n1[0], n0[1] + n1[1]
        denom = n0[0] * mx + n0[1] * my
        if abs(denom) < 0.18:
            # Clamp extreme miter to 2.2x offset along averaged normal
            ml = max(1e-9, math.hypot(mx, my))
            scale = 2.2 * delta / ml
        else:
            scale = clamp(delta / denom, -2.2 * abs(delta), 2.2 * abs(delta))
        out.append((ccw[i][0] + mx * scale, ccw[i][1] + my * scale))
    # Guard against inward collapse flipping area
    if delta < 0.0 and (G.SignedArea(out) <= 1e-6 or _min_edge_2d(out) < 0.004):
        cx = sum(p[0] for p in ccw) / n
        cy = sum(p[1] for p in ccw) / n
        return [(cx + (p[0] - cx) * 0.25, cy + (p[1] - cy) * 0.25) for p in ccw]
    return out


def _safe_outline(pts: list[tuple[float, float]], corner_r: float):
    ccw = _ensure_ccw_2d(pts)
    r = clamp(corner_r, 0.0, _min_edge_2d(ccw) * 0.28)
    return Common.Outline(ccw, Round=r if r >= 0.0015 else 0.0)


def _eval_pwl(knots: list[tuple[float, float]], u: float) -> float:
    """Evaluate a piecewise-linear curve sorted by ascending u."""
    if u <= knots[0][0]:
        return knots[0][1]
    if u >= knots[-1][0]:
        return knots[-1][1]
    for i in range(len(knots) - 1):
        u0, v0 = knots[i]
        u1, v1 = knots[i + 1]
        if u <= u1:
            if abs(u1 - u0) < 1e-9:
                return 0.5 * (v0 + v1)
            return lerp(v0, v1, (u - u0) / (u1 - u0))
    return knots[-1][1]


def _best_fit_plane(corners_3d: list[tuple[float, float, float]], ref_out):
    """Return right-handed (origin, u_hat, v_hat, n_hat, pts_2d) for a quad/polygon with n_hat aligned to ref_out."""
    n = len(corners_3d)
    cx = sum(p[0] for p in corners_3d) / n
    cy = sum(p[1] for p in corners_3d) / n
    cz = sum(p[2] for p in corners_3d) / n
    origin = (cx, cy, cz)
    # Newell normal for exact best-fit plane
    nx = ny = nz = 0.0
    for i in range(n):
        a = corners_3d[i]
        b = corners_3d[(i + 1) % n]
        nx += (a[1] - b[1]) * (a[2] + b[2])
        ny += (a[2] - b[2]) * (a[0] + b[0])
        nz += (a[0] - b[0]) * (a[1] + b[1])
    n_hat = _v_norm((nx, ny, nz), ref_out)
    if _v_dot(n_hat, ref_out) < 0.0:
        n_hat = _v_scale(n_hat, -1.0)
    # Bottom edge gives clean horizontal axis u_hat projected into the plane
    raw_u = _v_sub(corners_3d[1], corners_3d[0])
    raw_u = _v_sub(raw_u, _v_scale(n_hat, _v_dot(raw_u, n_hat)))
    u_hat = _v_norm(raw_u, (0.0, 1.0, 0.0))
    v_hat = _v_norm(_v_cross(n_hat, u_hat))
    u_hat = _v_norm(_v_cross(v_hat, n_hat))
    pts_2d = []
    for p in corners_3d:
        d = _v_sub(p, origin)
        pts_2d.append((_v_dot(d, u_hat), _v_dot(d, v_hat)))
    return origin, u_hat, v_hat, n_hat, pts_2d


def _to_world(origin, u_hat, v_hat, n_hat, u: float, v: float, w: float):
    return (
        origin[0] + u_hat[0] * u + v_hat[0] * v + n_hat[0] * w,
        origin[1] + u_hat[1] * u + v_hat[1] * v + n_hat[1] * w,
        origin[2] + u_hat[2] * u + v_hat[2] * v + n_hat[2] * w,
    )


def _add_miter_prism(part: TaggedPart, caption: str, mat: str, p0, p1, n_hat, half_w: float, z_lo: float, z_hi: float):
    """Build a closed rectangular SolidArc structural bar/mullion connecting 3D p0 -> p1."""
    axis = _v_sub(p1, p0)
    length = _v_len(axis)
    if length < 1e-4:
        return
    t_hat = _v_scale(axis, 1.0 / length)
    n_proj = _v_norm(_v_sub(n_hat, _v_scale(t_hat, _v_dot(n_hat, t_hat))))
    s_hat = _v_norm(_v_cross(n_proj, t_hat))
    # Extrude rectangle along t_hat from 0 to length
    frame = G.FrameAt(p0, t_hat, s_hat)
    # In this frame: local X = s_hat, local Y = t_hat x s_hat = n_proj
    y_axis = _v_cross(t_hat, s_hat)
    sgn = 1.0 if _v_dot(y_axis, n_proj) >= 0.0 else -1.0
    ya, yb = sorted((sgn * z_lo, sgn * z_hi))
    pts = [(-half_w, ya), (half_w, ya), (half_w, yb), (-half_w, yb)]
    part.Profile(caption, mat, frame, _safe_outline(pts, min(half_w * 0.25, 0.006)), length, ArcSegments=3)


def _out_normal(ev: C.FuselageEval, u: float, v: float, side: int):
    """Return a guaranteed unit OUTWARD surface normal in SolidArc coords (+X fwd, +Y port, +Z up)."""
    st = ev.sample(u)
    pt = ev.pt_sa(u, v, side)
    n = _v_norm(ev.normal_sa(u, v, side), (0.0, float(side), 0.0))
    rad = (0.0, pt[1], pt[2] - st['cy'])
    if _v_dot(rad, rad) > 1e-8:
        if _v_dot(n, rad) < 0.0:
            n = _v_scale(n, -1.0)
    elif v >= 0.5 and n[2] < 0.0:
        n = _v_scale(n, -1.0)
    elif v < 0.5 and n[2] > 0.0:
        n = _v_scale(n, -1.0)
    return n


# ---------------------------------------------------------------------------
# 1. Thick hollow watertight variable-boundary UV shell (SolidArc Loft)
# ---------------------------------------------------------------------------
def add_thick_uv_shell(
    part: TaggedPart,
    caption: str,
    mat: str,
    ev: C.FuselageEval,
    u_vals: list[float],
    v_lo_fn: Callable[[float], float],
    v_hi_fn: Callable[[float], float],
    side: int,
    thickness: float = 0.095,
    nv: int = 16,
    outer_lift: float = 0.0,
    crease: float = 48.0,
):
    """Build a watertight thick curved fuselage shell strip on one side (`side` in {-1, +1})
    between `v_lo_fn(u)` and `v_hi_fn(u)` with exact inward thickness offset via SolidArc `Loft`."""
    us = sorted(u_vals)
    # Filter sections where v span is valid and x advances
    valid = []
    last_x = None
    for u in us:
        vl = clamp(v_lo_fn(u), 0.0, 1.0)
        vh = clamp(v_hi_fn(u), 0.0, 1.0)
        if vh - vl < 0.012:
            continue
        x = ev.sample(u)['z']
        if last_x is not None and abs(x - last_x) < 2e-4:
            continue
        last_x = x
        valid.append((u, x, vl, vh))
    if len(valid) < 2:
        return None

    x0 = valid[0][1]
    sections = []
    for u, x, vl, vh in valid:
        st = ev.sample(u)
        outer = []
        inner = []
        for i in range(nv + 1):
            v = lerp(vl, vh, i / nv)
            py, pz = ev.pt_yz(st, v, side)
            if v <= 1e-4:
                py = 0.0
                ny, nz = 0.0, -1.0
            elif v >= 1.0 - 1e-4:
                py = 0.0
                ny, nz = 0.0, 1.0
            else:
                n = _out_normal(ev, u, v, side)
                nl = math.hypot(n[1], n[2])
                if nl < 1e-5:
                    ny, nz = float(side), 0.0
                else:
                    ny, nz = n[1] / nl, n[2] / nl
            # Clamp inward offset near narrow nose cone so inner wall stays clean & non-self-intersecting
            eff_t = min(thickness, max(0.018, min(st['rx'], st['ryTop'], st['ryBot']) * 0.42))
            ox = py + ny * outer_lift
            oz = pz + nz * outer_lift
            ix = py - ny * eff_t
            iz = pz - nz * eff_t
            if v <= 1e-4 or v >= 1.0 - 1e-4:
                ox = 0.0
                ix = 0.0
            elif side * ix < 0.001:
                ix = side * 0.001
            outer.append((ox, oz))
            inner.append((ix, iz))
        ring = outer + list(reversed(inner))
        sections.append((G.EnsureCounterClockwise(G.PolygonLoop(ring)), x - x0))
    frame = G.FrameAt((x0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
    with part.group(part.current_group, crease):
        return part.Loft(caption, mat, frame, sections, MatchVertices=True)


# ---------------------------------------------------------------------------
# 2. Chamfered multi-tier flat planar cockpit window pane (Profile w/ Inner!)
# ---------------------------------------------------------------------------
def add_chamfered_window_pane(
    part: TaggedPart,
    caption: str,
    corners_3d: list[tuple[float, float, float]],
    ref_out,
    *,
    mask_mat: str = 'skinA',
    bezel_mat: str = 'polished',
    seal_mat: str = 'rubberSeal',
    glass_mat: str = 'cockpitTint',
    inner_mat: str = 'interior',
    mask_pad: float = 0.055,
    bezel_w: float = 0.044,
    seal_w: float = 0.022,
    depth: float = 0.072,
    corner_r: float = 0.052,
    broken: bool = False,
    wiper: bool = False,
    wiper_from_left: bool = True,
):
    """Build a razor-sharp, optically flat, deeply recessed SolidArc cockpit window assembly:
    painted structural mask collar -> 3-tier chamfered machined alloy retainer bezel ->
    45° mitered chamfer bevel edges -> EPDM rubber pressure gasket -> flat recessed laminated
    glass (or jagged shattered corner shards if broken) -> dark inner trim liner -> optional wiper."""
    origin, u_hat, v_hat, n_hat, pts_2d = _best_fit_plane(corners_3d, ref_out)
    q_nom = _ensure_ccw_2d(pts_2d)

    q_mask = _offset_poly_2d(q_nom, mask_pad)
    q_bez_o = _offset_poly_2d(q_nom, -0.004)
    q_bez_m = _offset_poly_2d(q_nom, -(bezel_w * 0.48))
    q_seal_o = _offset_poly_2d(q_nom, -bezel_w)
    q_glass = _offset_poly_2d(q_nom, -(bezel_w + seal_w))
    q_glass_exp = _offset_poly_2d(q_nom, -(bezel_w + seal_w * 0.35))

    frame = G.FrameAt(origin, n_hat, u_hat)
    # Match exact v_hat sign (FrameAt computes y = z x x = n_hat x u_hat = v_hat)
    l_mask = _safe_outline(q_mask, corner_r * 1.15)
    l_bo = _safe_outline(q_bez_o, corner_r)
    l_bm = _safe_outline(q_bez_m, corner_r * 0.88)
    l_so = _safe_outline(q_seal_o, corner_r * 0.76)
    l_gl = _safe_outline(q_glass, corner_r * 0.64)
    l_gle = _safe_outline(q_glass_exp, corner_r * 0.70)

    with part.group(part.current_group, 28.0):
        # 1. Outer painted structural mask collar bridging into curved nose shell (z: -0.102 -> +0.016)
        part.Profile(f'{caption}.Mask', mask_mat, frame, l_mask, 0.016, Start=-0.102, Inner=l_bo, ArcSegments=5)
        # 2. 3-tier chamfered machined alloy retainer bezel (true stepped 45° reveal!)
        part.Profile(f'{caption}.BezelOut', bezel_mat, frame, l_bo, 0.014, Start=-0.022, Inner=l_bm, ArcSegments=5)
        part.Profile(f'{caption}.BezelMid', bezel_mat, frame, l_bm, -0.006, Start=-0.050, Inner=l_so, ArcSegments=5)
        part.Profile(f'{caption}.BezelIn', 'dull', frame, l_so, -0.030, Start=-0.088, Inner=l_gl, ArcSegments=5)
        # 3. Recessed dark EPDM rubber pressure gasket
        part.Profile(f'{caption}.Seal', seal_mat, frame, l_so, -(depth - 0.042), Start=-depth, Inner=l_gl, ArcSegments=5)
        # 4. Inner flight-deck dark metallic surround trim liner
        part.Profile(f'{caption}.Inner', inner_mat, frame, l_bo, -0.068, Start=-0.140, Inner=l_gl, ArcSegments=5)
        # 5. Deeply recessed optically flat laminated glass (or shattered shards!)
        if not broken:
            part.Profile(f'{caption}.Glass', glass_mat, frame, l_gle, -(depth - 0.018), Start=-(depth - 0.008), ArcSegments=5)
        else:
            # Two crisp jagged shattered glass corner remnants gripping the rubber gasket
            if len(q_glass) >= 4:
                for si, idx in enumerate((0, 2)):
                    p_c = q_glass[idx]
                    p_a = (lerp(p_c[0], q_glass[(idx - 1) % 4][0], 0.36), lerp(p_c[1], q_glass[(idx - 1) % 4][1], 0.36))
                    p_b = (lerp(p_c[0], q_glass[(idx + 1) % 4][0], 0.28), lerp(p_c[1], q_glass[(idx + 1) % 4][1], 0.28))
                    shard = _ensure_ccw_2d([p_c, p_b, p_a])
                    if G.SignedArea(shard) > 1e-4:
                        part.Profile(f'{caption}.Shard{si}', glass_mat, frame, G.PolygonLoop(shard), -(depth - 0.018), Start=-(depth - 0.008))

    # 6. Articulated pantograph windshield wiper resting cleanly against the flat glass
    if wiper and len(pts_2d) >= 4:
        p_bl, p_br, p_tr, p_tl = pts_2d[0], pts_2d[1], pts_2d[2], pts_2d[3]
        if wiper_from_left:
            hub_2d = (lerp(p_bl[0], p_br[0], 0.20), lerp(p_bl[1], p_br[1], 0.20) - 0.028)
            tip_a = (lerp(p_bl[0], p_br[0], 0.72), lerp(p_bl[1], p_br[1], 0.72) + 0.085)
            blade_0 = (lerp(p_bl[0], p_br[0], 0.42), lerp(p_bl[1], p_br[1], 0.42) + 0.068)
            blade_1 = (lerp(p_bl[0], p_br[0], 0.90), lerp(p_bl[1], p_br[1], 0.90) + 0.115)
        else:
            hub_2d = (lerp(p_br[0], p_bl[0], 0.20), lerp(p_br[1], p_bl[1], 0.20) - 0.028)
            tip_a = (lerp(p_br[0], p_bl[0], 0.72), lerp(p_br[1], p_bl[1], 0.72) + 0.085)
            blade_0 = (lerp(p_br[0], p_bl[0], 0.42), lerp(p_br[1], p_bl[1], 0.42) + 0.068)
            blade_1 = (lerp(p_br[0], p_bl[0], 0.90), lerp(p_br[1], p_bl[1], 0.90) + 0.115)
        z_arm = 0.022
        z_blade = 0.014
        hw = _to_world(origin, u_hat, v_hat, n_hat, hub_2d[0], hub_2d[1], -0.02)
        part.Cylinder(f'{caption}.WiperHub', 'gunmetal', G.FrameAt(hw, n_hat, u_hat), 0.026, 0.056, Segments=10)
        part.Pipe(
            f'{caption}.WiperArmA', 'black',
            [_to_world(origin, u_hat, v_hat, n_hat, hub_2d[0], hub_2d[1], 0.018),
             _to_world(origin, u_hat, v_hat, n_hat, tip_a[0], tip_a[1], z_arm)],
            0.008, Segments=6,
        )
        part.Pipe(
            f'{caption}.WiperArmB', 'black',
            [_to_world(origin, u_hat, v_hat, n_hat, hub_2d[0] + 0.018, hub_2d[1] + 0.012, 0.014),
             _to_world(origin, u_hat, v_hat, n_hat, lerp(hub_2d[0], tip_a[0], 0.92), lerp(hub_2d[1], tip_a[1], 0.92) + 0.018, z_arm)],
            0.006, Segments=6,
        )
        part.Pipe(
            f'{caption}.WiperBlade', 'rubberSeal',
            [_to_world(origin, u_hat, v_hat, n_hat, blade_0[0], blade_0[1], z_blade),
             _to_world(origin, u_hat, v_hat, n_hat, blade_1[0], blade_1[1], z_blade)],
            0.011, Segments=6,
        )

    return origin, u_hat, v_hat, n_hat


# ---------------------------------------------------------------------------
# 3. Full 3D Flight Deck Interior (visible through tinted & broken panes!)
# ---------------------------------------------------------------------------
def add_flight_deck_interior(
    part: TaggedPart,
    caption: str,
    x_rear: float,
    x_front: float,
    z_floor: float,
    z_ceil: float,
    half_w: float,
    *,
    throttle_count: int = 2,
    vintage: bool = False,
    sidestick: bool = False,
):
    """Build a sealed, light-tight, detailed 3D SolidArc flight deck interior:
    floor, dark pressure walls, rear armored bulkhead with door & viewport, angled main
    instrument panel with 6 beveled MFD displays (or analog dials), wraparound matte-black
    glareshield + MCP bar, center throttle pedestal + levers, overhead panel, dual sculpted
    pilot seats with headrests & armrests, and dual control columns with U-yokes/sidesticks."""
    length = max(1.2, x_front - x_rear)
    xc = 0.5 * (x_rear + x_front)
    h = max(1.3, z_ceil - z_floor)
    w_in = max(1.25, half_w * 2.0 - 0.24)
    zf = G.FrameAt((xc, 0.0, z_floor), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))

    with part.group(part.current_group, 28.0):
        # Floor deck slab & lower dark tub skirt (blocks any light leaks from below)
        part.Block(f'{caption}.Floor', 'interior', zf, length, w_in, 0.07)
        # Rear armored flight-deck bulkhead + framed cockpit door + peephole
        bf = G.FrameAt((x_rear, 0.0, z_floor + h * 0.5), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        part.Block(f'{caption}.Bulkhead', 'interior', bf, w_in, h, 0.07)
        part.Block(f'{caption}.Door', 'dull', G.FrameAt((x_rear + 0.04, 0.0, z_floor + h * 0.44), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                   0.62, min(1.52, h * 0.80), 0.03, Round=0.04)
        # Forward firewall backing panel & side consoles tucked strictly inside tapering elliptic nose
        ff = G.FrameAt((x_front - 0.14, 0.0, z_floor + h * 0.22), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        part.Block(f'{caption}.FwdWall', 'void', ff, w_in * 0.56, h * 0.40, 0.06)

        # Side console liners (seals side cockpit walls inside the curved fuselage!)
        for s in (-1, 1):
            cf = G.FrameAt((x_rear + length * 0.38, s * (w_in * 0.38), z_floor + 0.28), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
            part.Block(f'{caption}.SideConsole{s:+d}', 'dash', cf, length * 0.62, 0.20, 0.26, Round=0.02)

        # Sloped main instrument panel + wraparound matte-black glareshield coaming + MCP autopilot bar
        x_ip = x_front - length * 0.30
        z_ip = z_floor + 0.68
        ip_w = w_in * 0.62
        ip_n = G.Normalize((-0.96, 0.0, 0.28))
        ip_f = G.FrameAt((x_ip, 0.0, z_ip), ip_n, (0.0, 1.0, 0.0))
        part.Block(f'{caption}.InstPanel', 'dash', ip_f, ip_w, 0.38, 0.08, Start=-0.08, Round=0.03)
        gs_f = G.FrameAt((x_ip - 0.04, 0.0, z_ip + 0.22), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
        part.Block(f'{caption}.Glareshield', 'dash', gs_f, 0.30, ip_w * 0.94, 0.028, Start=-0.028, Round=0.02)
        part.Block(f'{caption}.MCP', 'gunmetal',
                   G.FrameAt((x_ip - 0.12, 0.0, z_ip + 0.19), ip_n, (0.0, 1.0, 0.0)),
                   ip_w * 0.46, 0.095, 0.03, Start=-0.03, Round=0.015)

        if not vintage:
            # 5-6 modern recessed glass-cockpit MFD displays (PFD/ND/EICAS) facing aft into cockpit
            n_mfd = 6 if ip_w >= 1.75 else 5
            span_m = ip_w * 0.76
            mw = min(0.20, span_m / n_mfd * 0.76)
            for k in range(n_mfd):
                t = (k / max(1, n_mfd - 1)) - 0.5
                my = t * span_m
                mf = G.FrameAt((x_ip, my, z_ip + 0.01), ip_n, (0.0, 1.0, 0.0))
                part.Block(f'{caption}.MfdBezel{k}', 'interior', mf, mw + 0.028, mw + 0.028, 0.098, Start=0.078, Round=0.012)
                s_mat = 'mfdAmber' if k == n_mfd // 2 else 'mfdCyan'
                part.Block(f'{caption}.MfdScr{k}', s_mat, mf, mw, mw, 0.106, Start=0.094, Round=0.008)
        else:
            # Classic WW2 round beveled analog instrument dials
            for k in range(6):
                t = (k / 5.0) - 0.5
                df = G.FrameAt((x_ip, t * ip_w * 0.74, z_ip + 0.04), ip_n, (0.0, 1.0, 0.0))
                part.Cylinder(f'{caption}.Dial{k}', 'polished', df, 0.052, 0.102, Inner=0.040, Start=0.078, Segments=14)
                part.Cylinder(f'{caption}.DialFace{k}', 'lightLens', df, 0.040, 0.092, Start=0.078, Segments=14)

        # Center avionics pedestal + throttle quadrant levers + pitch trim wheels
        ped_x = x_ip - 0.42
        ped_f = G.FrameAt((ped_x, 0.0, z_floor + 0.30), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
        part.Block(f'{caption}.Pedestal', 'dash', ped_f, 0.88, 0.34, 0.46, Round=0.02)
        for ti in range(throttle_count):
            ty = (ti - (throttle_count - 1) * 0.5) * 0.048
            base = (ped_x + 0.14, ty, z_floor + 0.52)
            tip = (ped_x + 0.24, ty, z_floor + 0.74)
            part.Pipe(f'{caption}.ThrShaft{ti}', 'polished', [base, tip], 0.010, Segments=6)
            part.Cylinder(f'{caption}.ThrKnob{ti}', 'black' if ti % 2 == 0 else 'beaconRed',
                          G.FrameAt(tip, (0.0, 1.0, 0.0), (1.0, 0.0, 0.0)), 0.020, 0.020, Start=-0.020, Segments=10)
        for s in (-1, 1):
            part.Cylinder(f'{caption}.TrimWheel{s:+d}', 'black',
                          G.FrameAt((ped_x + 0.08, s * 0.18, z_floor + 0.42), (0.0, float(s), 0.0), (1.0, 0.0, 0.0)),
                          0.16, 0.032, Segments=18)

        # Overhead avionics breaker/switch panel angled down under cockpit crown
        ov_f = G.FrameAt((xc + 0.08, 0.0, z_ceil - 0.12), G.Normalize((-0.34, 0.0, -0.94)), (0.0, 1.0, 0.0))
        part.Block(f'{caption}.Overhead', 'dash', ov_f, w_in * 0.52, length * 0.56, 0.07, Round=0.02)

        # Dual sculpted pilot & co-pilot seats + control columns / U-yokes (or sidesticks)
        seat_y = min(0.56, w_in * 0.28)
        seat_x = x_rear + length * 0.40
        seat_mat = 'leather' if vintage else 'seatGrey'
        for s in (-1, 1):
            sy = s * seat_y
            # Pedestal base + seat cushion + reclined contoured backrest + headrest + armrests
            part.Block(f'{caption}.SeatBase{s:+d}', 'gunmetal',
                       G.FrameAt((seat_x, sy, z_floor + 0.22), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                       0.42, 0.40, 0.30, Round=0.02)
            part.Block(f'{caption}.SeatPan{s:+d}', seat_mat,
                       G.FrameAt((seat_x + 0.04, sy, z_floor + 0.40), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                       0.48, 0.46, 0.10, Round=0.04)
            bk_f = G.FrameAt((seat_x - 0.18, sy, z_floor + 0.72), G.Normalize((0.97, 0.0, 0.22)), (0.0, 1.0, 0.0))
            part.Block(f'{caption}.SeatBack{s:+d}', seat_mat, bk_f, 0.44, 0.58, 0.10, Round=0.04)
            hr_f = G.FrameAt((seat_x - 0.24, sy, z_floor + 1.08), G.Normalize((0.97, 0.0, 0.22)), (0.0, 1.0, 0.0))
            part.Block(f'{caption}.SeatHead{s:+d}', seat_mat, hr_f, 0.24, 0.20, 0.09, Round=0.03)
            for a_s in (-1, 1):
                part.Block(f'{caption}.SeatArm{s:+d}_{a_s:+d}', 'dash',
                           G.FrameAt((seat_x + 0.04, sy + a_s * 0.23, z_floor + 0.58), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                           0.34, 0.055, 0.045, Round=0.015)

            if not sidestick:
                # Dual control column + U-shaped pilot yoke horns
                yx = seat_x + 0.54
                part.Pipe(f'{caption}.Col{s:+d}', 'gunmetal',
                          [(yx, sy, z_floor + 0.06), (yx - 0.06, sy, z_floor + 0.68)], 0.028, Segments=10)
                part.Pipe(f'{caption}.Yoke{s:+d}', 'black',
                          [(yx - 0.06, sy - 0.18, z_floor + 0.80),
                           (yx - 0.06, sy - 0.16, z_floor + 0.68),
                           (yx - 0.06, sy + 0.16, z_floor + 0.68),
                           (yx - 0.06, sy + 0.18, z_floor + 0.80)],
                          0.020, Segments=8)
            else:
                sx_st = seat_x + 0.28
                sy_st = sy + s * 0.28
                part.Pipe(f'{caption}.Stick{s:+d}', 'black',
                          [(sx_st, sy_st, z_floor + 0.48), (sx_st - 0.02, sy_st, z_floor + 0.68)], 0.018, Segments=8)


# ---------------------------------------------------------------------------
# 4. Detailed SolidArc Intact & Exposed Radome + Weather Radar Antenna Bay
# ---------------------------------------------------------------------------
def add_detailed_radome_intact(
    part: TaggedPart,
    caption: str,
    ev: C.FuselageEval,
    u_radome: float,
    radome_mat: str = 'skinB',
    *,
    boot_mat: str | None = 'rubberSeal',
    belly_mat: str | None = None,
    belly_v: float | None = None,
    lightning_strips: int = 6,
    latch_count: int = 4,
    half_steps: int = 28,
):
    """Build a silky-smooth multi-station ogive SolidArc radome (ZERO blunt flat polygon tip!),
    machined bulkhead seam collar, snap-latch clasps, optional tip erosion boot, and flush
    tapered metallic lightning diverter strips."""
    st0 = ev.sample(u_radome)
    st_tip = ev.sample(1.0)
    x0 = st0['z']
    x_tip = st_tip['z']
    length = max(0.35, x_tip - x0)

    # Smooth cosine-clustered elliptical-ogive stations from x0 -> x_tip (exact tangent match at x0!)
    n_st = 20
    frame = G.FrameAt((x0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))

    def rad_ring(frac: float, scale: float = 1.0) -> list[tuple[float, float]]:
        # Blend exact ev.pt_yz cross-section with smooth tangent ogive near tip so seam matches 100% flush!
        fc = clamp(frac, 0.0, 0.9994)
        u = lerp(u_radome, 1.0, fc)
        st = dict(ev.sample(u))
        ogive = math.sqrt(max(1e-5, 1.0 - fc * fc)) ** 0.86
        w_og = fc * fc
        st['rx'] = max(0.008, lerp(st['rx'], st0['rx'] * ogive, w_og) * scale)
        st['ryTop'] = max(0.008, lerp(st['ryTop'], st0['ryTop'] * ogive, w_og) * scale)
        st['ryBot'] = max(0.008, lerp(st['ryBot'], st0['ryBot'] * ogive, w_og) * scale)
        st['cy'] = lerp(st['cy'], st_tip['cy'], w_og)
        pts = [ev.pt_yz(st, i / half_steps, 1) for i in range(half_steps + 1)]
        pts += [ev.pt_yz(st, i / half_steps, -1) for i in range(half_steps - 1, 0, -1)]
        return pts

    # Split slightly before tip for crisp dielectric erosion boot cap (when enabled)
    f_boot = 0.89 if boot_mat else 1.0
    secs = []
    for i in range(n_st + 1):
        t = i / n_st
        # Cluster stations tightly near the tip curvature!
        fc = math.sin(t * math.pi * 0.5) * f_boot
        pts = rad_ring(fc, 1.0)
        secs.append((G.EnsureCounterClockwise(G.PolygonLoop(pts)), fc * length))
    with part.group(part.current_group, 62.0):
        part.Loft(f'{caption}.Shell', radome_mat, frame, secs, MatchVertices=True)

        if boot_mat:
            b_secs = []
            for i in range(9):
                t = i / 8.0
                fc = lerp(f_boot, 0.9985, math.sin(t * math.pi * 0.5))
                b_secs.append((G.EnsureCounterClockwise(G.PolygonLoop(rad_ring(fc, 1.002))), fc * length))
            part.Loft(f'{caption}.ErosionBoot', boot_mat, frame, b_secs, MatchVertices=True)

        # Optional crisp matching lower-belly paint shell on radome
        if belly_mat and belly_v is not None and belly_v > 0.04:
            u_b = [lerp(u_radome, lerp(u_radome, 1.0, f_boot * 0.90), i / 14) for i in range(15)]
            for s in (-1, 1):
                add_thick_uv_shell(part, f'{caption}.Belly{s:+d}', belly_mat, ev, u_b,
                                   lambda _u: 0.0, lambda _u: belly_v, s, thickness=0.012, nv=10, outer_lift=0.014, crease=56.0)

    # Crisp machined bulkhead hinge/seam collar ring + snap-latch clasps
    c_frame = G.FrameAt((x0 - 0.022, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
    outer_r = rad_ring(0.0, 1.009)
    inner_r = rad_ring(0.0, 0.985)
    part.Profile(f'{caption}.SeamCollar', 'seam', c_frame,
                 G.EnsureCounterClockwise(G.PolygonLoop(outer_r)), 0.044,
                 Inner=G.EnsureCounterClockwise(G.PolygonLoop(inner_r)))
    for li in range(latch_count):
        ang = -math.pi * 0.25 + li * (math.pi * 1.5 / max(1, latch_count - 1)) if latch_count > 1 else 0.0
        ly = math.cos(ang) * (st0['rx'] + 0.012)
        lz = st0['cy'] + math.sin(ang) * ((st0['ryTop'] if math.sin(ang) >= 0 else st0['ryBot']) + 0.012)
        n_l = _v_norm((0.0, ly, lz - st0['cy']))
        part.Block(f'{caption}.Latch{li}', 'polished', G.FrameAt((x0, ly, lz), n_l, (1.0, 0.0, 0.0)),
                   0.11, 0.036, 0.018, Round=0.006)

    # Flush tapered metallic lightning diverter strips running along the radome meridian!
    for si in range(lightning_strips):
        ang = (si / lightning_strips) * math.pi * 2.0 + math.pi / lightning_strips
        ca, sa = math.cos(ang), math.sin(ang)
        pts_s = []
        for k in range(11):
            fc = lerp(0.02, f_boot * 0.88, k / 10.0)
            u = lerp(u_radome, 1.0, fc)
            st = ev.sample(u)
            ogive = math.sqrt(max(1e-5, 1.0 - fc * fc)) ** 0.86
            rx = lerp(st['rx'], st0['rx'] * ogive, fc * fc)
            rt = lerp(st['ryTop'], st0['ryTop'] * ogive, fc * fc)
            rb = lerp(st['ryBot'], st0['ryBot'] * ogive, fc * fc)
            cy = lerp(st['cy'], st_tip['cy'], fc * fc)
            pts_s.append((x0 + fc * length, ca * (rx + 0.006), cy + sa * ((rt if sa >= 0 else rb) + 0.006)))
        part.Pipe(f'{caption}.Lightning{si}', 'polished', pts_s, 0.0075, Segments=6)


def add_detailed_radome_exposed(
    part: TaggedPart,
    caption: str,
    ev: C.FuselageEval,
    u_radome: float,
    *,
    bulkhead_mat: str = 'rib',
    flange_mat: str = 'polished',
    rim_mat: str = 'dull',
    half_steps: int = 28,
):
    """Build a museum-grade exposed Boeing-737-class weather-radar nose bay (replaces the
    wireframe birdcage!): stepped elliptical machined aluminum mounting flange, 24 radial
    bolt-boss lugs, 4 latch clasps, top gooseneck radome hinge, concave zinc-chromate forward
    pressure bulkhead with concentric stiffener rings & 6 radial gussets, 2-axis gimbal-mounted
    flat-plate slotted-array weather radar antenna dish, R/T transceiver box, actuator strut,
    curved copper waveguides, braided avionics harnesses, and glide-slope loop antenna."""
    st0 = ev.sample(u_radome)
    x0 = st0['z']
    cy = st0['cy']
    rx, rt, rb = st0['rx'], st0['ryTop'], st0['ryBot']

    def ellipse_pts(sx: float, st_r: float, sb_r: float) -> list[tuple[float, float]]:
        pts = []
        for i in range(half_steps * 2):
            a = -math.pi * 0.5 + (i / (half_steps * 2)) * math.pi * 2.0
            ca, sa = math.cos(a), math.sin(a)
            pts.append((ca * sx, cy + (sa * st_r if sa >= 0 else sa * sb_r)))
        return pts

    f0 = G.FrameAt((x0 - 0.06, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
    f_mid = G.FrameAt((x0 + 0.01, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
    f_bh = G.FrameAt((x0 - 0.16, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))

    with part.group(part.current_group, 34.0):
        # 1. Stepped beveled elliptical aluminum radome mounting flange collar
        part.Profile(f'{caption}.FlangeOut', rim_mat, f0,
                     G.EnsureCounterClockwise(G.PolygonLoop(ellipse_pts(rx * 1.008, rt * 1.008, rb * 1.008))),
                     0.095, Inner=G.EnsureCounterClockwise(G.PolygonLoop(ellipse_pts(rx * 0.90, rt * 0.90, rb * 0.90))))
        part.Profile(f'{caption}.FlangeLip', flange_mat, f_mid,
                     G.EnsureCounterClockwise(G.PolygonLoop(ellipse_pts(rx * 0.96, rt * 0.96, rb * 0.96))),
                     0.060, Inner=G.EnsureCounterClockwise(G.PolygonLoop(ellipse_pts(rx * 0.89, rt * 0.89, rb * 0.89))))
        # Inner dark bay shroud tunnel + concave zinc-chromate pressure bulkhead disc
        part.Profile(f'{caption}.BayWall', 'interior', f_bh,
                     G.EnsureCounterClockwise(G.PolygonLoop(ellipse_pts(rx * 0.93, rt * 0.93, rb * 0.93))),
                     0.18, Inner=G.EnsureCounterClockwise(G.PolygonLoop(ellipse_pts(rx * 0.87, rt * 0.87, rb * 0.87))))
        part.Profile(f'{caption}.Bulkhead', bulkhead_mat, f_bh,
                     G.EnsureCounterClockwise(G.PolygonLoop(ellipse_pts(rx * 0.90, rt * 0.90, rb * 0.90))), 0.08)

        # Concentric stiffening ribs & 6 radial bulkhead gussets
        r_ref = min(rx, rt, rb)
        bh_ctr = (x0 - 0.075, 0.0, cy)
        bh_f = G.FrameAt(bh_ctr, (1.0, 0.0, 0.0), (0.0, 1.0, 0.0))
        for ri, frac in enumerate((0.46, 0.72)):
            rr = r_ref * frac
            part.Cylinder(f'{caption}.StiffRing{ri}', 'dull', bh_f, rr, 0.036, Inner=rr - 0.032, Segments=36)
        for gi in range(6):
            ang = gi * math.pi / 3.0 + math.pi / 6.0
            dy, dz = math.cos(ang), math.sin(ang)
            gf = G.FrameAt((x0 - 0.055, dy * r_ref * 0.56, cy + dz * r_ref * 0.56), (1.0, 0.0, 0.0), (0.0, dy, dz))
            part.Block(f'{caption}.Gusset{gi}', 'dull', gf, r_ref * 0.56, 0.036, 0.048, Round=0.008)

        # 24 radial perimeter bolt-boss lugs around the machined flange ring
        n_bolts = 24
        for bi in range(n_bolts):
            ang = (bi / n_bolts) * math.pi * 2.0
            ca, sa = math.cos(ang), math.sin(ang)
            by = ca * rx * 0.93
            bz = cy + sa * (rt if sa >= 0 else rb) * 0.93
            part.Cylinder(f'{caption}.Bolt{bi}', 'gunmetal',
                          G.FrameAt((x0 + 0.068, by, bz), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)), 0.015, 0.020, Segments=6)

        # Top gooseneck radome hinge arm + twin shear pins & 4 perimeter quick-release latch clasps
        part.Pipe(f'{caption}.TopHinge', 'polished',
                  [(x0 - 0.02, 0.0, cy + rt * 0.88),
                   (x0 + 0.22, 0.0, cy + rt * 0.98),
                   (x0 + 0.42, 0.0, cy + rt * 1.04)], 0.028, Segments=10)
        part.Cylinder(f'{caption}.HingePin', 'gunmetal',
                      G.FrameAt((x0 + 0.42, -0.09, cy + rt * 1.04), (0.0, 1.0, 0.0), (1.0, 0.0, 0.0)),
                      0.018, 0.18, Segments=10)
        for li, ang in enumerate((-2.3, -0.8, 0.5, 2.6)):
            ly = math.cos(ang) * (rx + 0.018)
            lz = cy + math.sin(ang) * ((rt if math.sin(ang) >= 0 else rb) + 0.018)
            n_l = _v_norm((0.0, ly, lz - cy))
            part.Block(f'{caption}.Latch{li}', flange_mat, G.FrameAt((x0 + 0.01, ly, lz), n_l, (1.0, 0.0, 0.0)),
                       0.12, 0.042, 0.022, Round=0.006)

        # 2. 2-axis machined radar pedestal, R/T transceiver housing & elevation gimbal yoke
        ped_z = cy - 0.08
        part.Cylinder(f'{caption}.MountPlate', 'dull',
                      G.FrameAt((x0 - 0.07, 0.0, ped_z), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)), 0.30, 0.055, Segments=24)
        Common.TaperCollar(part, f'{caption}.PedCollar', (x0 - 0.015, 0.0, ped_z), (1.0, 0.0, 0.0),
                           0.20, 0.13, 0.38, Material='gunmetal', Round=0.012, Segments=20)
        # Boxed R/T weather-radar drive unit
        part.Block(f'{caption}.DriveUnit', 'gunmetal',
                   G.FrameAt((x0 + 0.36, 0.0, ped_z), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                   0.34, 0.28, 0.30, Round=0.025)
        # Twin U-yoke gimbal arms cradling the antenna array
        for s in (-1, 1):
            part.Pipe(f'{caption}.YokeArm{s:+d}', 'dull',
                      [(x0 + 0.42, s * 0.12, ped_z),
                       (x0 + 0.62, s * 0.28, ped_z + 0.02),
                       (x0 + 0.78, s * 0.24, ped_z + 0.05)], 0.032, Segments=10)
        # Elevation hydraulic actuator strut
        part.Pipe(f'{caption}.Actuator', 'polished',
                  [(x0 + 0.38, 0.0, ped_z + 0.14), (x0 + 0.76, 0.04, ped_z + 0.24)], 0.016, Segments=8)

        # 3. Iconic flat-plate slotted-array weather radar antenna dish (pitched +7°, yawed -12°!)
        dish_ctr = (x0 + 0.88, 0.0, ped_z + 0.06)
        dish_axis = _v_norm((0.97, -0.20, 0.13))
        dish_f = G.FrameAt(dish_ctr, dish_axis, (0.0, 0.0, 1.0))
        dish_r = min(0.46, r_ref * 0.50)
        part.Cylinder(f'{caption}.DishRear', 'gunmetal', dish_f, dish_r * 0.94, 0.010, Start=-0.055, Segments=40)
        part.Cylinder(f'{caption}.DishFace', 'polished', dish_f, dish_r, 0.030, Start=0.008, Segments=40)
        Common.ChamferRing(part, f'{caption}.DishRim',
                           _v_add(dish_ctr, _v_scale(dish_axis, 0.018)), dish_axis,
                           dish_r + 0.012, 0.016, Material='dull', Segments=40, Inner=dish_r - 0.012)
        # Concentric milled dark waveguide slot rings + vertical/horizontal copper feed cross-bars
        for sr_i, sf in enumerate((0.28, 0.48, 0.68, 0.84)):
            part.Cylinder(f'{caption}.DishSlot{sr_i}', 'seam', dish_f,
                          dish_r * sf, 0.035, Start=0.029, Inner=dish_r * sf - 0.010, Segments=36)
        for bi_ang in (0.0, math.pi * 0.5):
            dy_b, dz_b = math.cos(bi_ang), math.sin(bi_ang)
            bf_d = G.FrameAt(_v_add(dish_ctr, _v_scale(dish_axis, 0.032)), dish_axis, (0.0, dy_b, dz_b))
            part.Block(f'{caption}.DishFeed{int(bi_ang * 10)}', 'brass', bf_d, dish_r * 1.82, 0.024, 0.010, Round=0.003)
        part.Cylinder(f'{caption}.DishHub', 'copper', dish_f, 0.068, 0.068, Start=0.018, Segments=20)

        # 4. Auxiliary avionics box (ILS glide-slope receiver), curved copper waveguides & braided harnesses
        part.Block(f'{caption}.AvionicsBox', 'stealthDark',
                   G.FrameAt((x0 + 0.14, 0.42, cy - 0.28), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                   0.24, 0.20, 0.34, Round=0.016)
        part.Block(f'{caption}.AvionicsBox2', 'dull',
                   G.FrameAt((x0 + 0.12, -0.44, cy - 0.22), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                   0.20, 0.26, 0.28, Round=0.016)
        part.Pipe(f'{caption}.WaveguideA', 'copper',
                  [(x0 - 0.06, 0.30, cy - 0.22), (x0 + 0.18, 0.26, ped_z - 0.08), (x0 + 0.36, 0.10, ped_z - 0.06)],
                  0.018, Segments=8)
        part.Pipe(f'{caption}.WaveguideB', 'copper',
                  [(x0 - 0.06, -0.28, cy + 0.18), (x0 + 0.20, -0.22, ped_z + 0.14), (x0 + 0.40, -0.08, ped_z + 0.08)],
                  0.016, Segments=8)
        part.Pipe(f'{caption}.HarnessA', 'rubberSeal',
                  [(x0 - 0.06, -0.52, cy - 0.34), (x0 + 0.24, -0.46, cy - 0.42), (x0 + 0.42, -0.18, cy - 0.38)],
                  0.014, Segments=8)
        part.Pipe(f'{caption}.HarnessB', 'rubberSeal',
                  [(x0 - 0.06, 0.48, cy + 0.28), (x0 + 0.16, 0.42, cy + 0.04), (x0 + 0.32, 0.16, ped_z + 0.12)],
                  0.012, Segments=8)
        # Compact curved lower fiberglass radome lip remnant / glide-slope dipole bar
        part.Pipe(f'{caption}.GlideDipole', 'polished',
                  [(x0 + 0.08, -0.34, cy - 0.56), (x0 + 0.54, -0.28, cy - 0.58),
                   (x0 + 0.54, 0.28, cy - 0.58), (x0 + 0.08, 0.34, cy - 0.56)],
                  0.012, Segments=8)


# ---------------------------------------------------------------------------
# 5. Recessed CAD Plug Cabin Door & Nose Sensor Suite (Pitot, AOA, TAT, Static)
# ---------------------------------------------------------------------------
def add_cad_plug_door(
    part: TaggedPart,
    caption: str,
    ev: C.FuselageEval,
    u_door: float,
    v_door: float,
    side: int,
    width: float,
    height: float,
    *,
    skin_mat: str = 'skinA',
    bezel_mat: str = 'polished',
    glass_mat: str = 'glass',
):
    """Build a crisp conformal curved flush plug boarding door seated accurately on the SolidArc nose
    flank, with recessed dark perimeter groove, chamfered squircle observation window, recessed
    handle pocket with silver lift lever, dual hinge knuckles, and red arming placard."""
    st = ev.sample(u_door)
    x_len = max(0.01, ev.sample(1.0)['z'] - ev.sample(0.0)['z'])
    du = 0.5 * width / x_len
    arc_v = max(0.5, math.pi * 0.5 * (st['rx'] + 0.5 * (st['ryTop'] + st['ryBot'])))
    dv = 0.5 * height / arc_v
    pad_u = 0.032 / x_len
    pad_v = 0.032 / arc_v

    u_seam = [lerp(u_door - du - pad_u, u_door + du + pad_u, i / 14) for i in range(15)]
    u_leaf = [lerp(u_door - du, u_door + du, i / 14) for i in range(15)]
    # Conformal dark perimeter seam + flush rounded-corner curved door leaf hugging the exact barrel!
    def leaf_span(t_norm: float) -> float:
        # Smooth squircle corner rounding along top/bottom ends
        at = abs(t_norm)
        if at <= 0.62:
            return 1.0
        s = clamp((at - 0.62) / 0.38, 0.0, 1.0)
        return math.sqrt(max(0.08, 1.0 - s * s * 0.85))

    add_thick_uv_shell(
        part, f'{caption}.Seam', 'seam', ev, u_seam,
        lambda u: v_door - (dv + pad_v) * leaf_span((u - u_door) / max(1e-5, du + pad_u)),
        lambda u: v_door + (dv + pad_v) * leaf_span((u - u_door) / max(1e-5, du + pad_u)),
        side, thickness=0.012, nv=12, outer_lift=0.008, crease=48.0,
    )
    add_thick_uv_shell(
        part, f'{caption}.Leaf', skin_mat, ev, u_leaf,
        lambda u: v_door - dv * leaf_span((u - u_door) / max(1e-5, du)),
        lambda u: v_door + dv * leaf_span((u - u_door) / max(1e-5, du)),
        side, thickness=0.012, nv=12, outer_lift=0.015, crease=48.0,
    )

    def local_frame(u_loc: float, v_loc: float, lift: float = 0.016):
        p = ev.pt_sa(u_loc, v_loc, side)
        nh = _out_normal(ev, u_loc, v_loc, side)
        tu = _v_norm(_v_sub(ev.pt_sa(u_loc + 0.006, v_loc, side), ev.pt_sa(u_loc - 0.006, v_loc, side)))
        tu = _v_norm(_v_sub(tu, _v_scale(nh, _v_dot(tu, nh))))
        return G.FrameAt(_v_add(p, _v_scale(nh, lift)), nh, tu), nh

    with part.group(part.current_group, 30.0):
        # Chamfered squircle observation window in upper door half
        wf, _ = local_frame(u_door, v_door + dv * 0.42, 0.016)
        wo = Assembly.RoundedRectangle(0.32, 0.42, 0.145)
        wi = Assembly.RoundedRectangle(0.22, 0.32, 0.100)
        part.Profile(f'{caption}.WinBezel', bezel_mat, wf, wo, 0.022, Start=-0.010, Inner=wi, ArcSegments=14)
        part.Profile(f'{caption}.WinGlass', glass_mat, wf, wi, 0.012, Start=-0.008, ArcSegments=14)
        # Recessed dark handle pocket + silver lever + red arming placard
        hu = u_door - du * 0.44
        hf, _ = local_frame(hu, v_door - dv * 0.08, 0.016)
        part.Block(f'{caption}.HandlePocket', 'gunmetal', hf, 0.14, 0.24, 0.016, Start=-0.008, Round=0.02)
        part.Block(f'{caption}.HandleLever', 'polished', hf, 0.045, 0.15, 0.026, Start=0.006, Round=0.01)
        pf_d, _ = local_frame(hu, v_door + dv * 0.20, 0.016)
        part.Block(f'{caption}.Placard', 'beaconRed', pf_d, 0.085, 0.048, 0.010, Start=-0.004, Round=0.006)
        # Dual forward hinge knuckle barrels
        for hi, fv in enumerate((-0.45, 0.45)):
            h_f, _ = local_frame(u_door + du * 0.88, v_door + dv * fv, 0.020)
            part.Block(f'{caption}.Hinge{hi}', bezel_mat, h_f, 0.036, 0.10, 0.018, Start=-0.006, Round=0.008)


def add_nose_sensor_suite(
    part: TaggedPart,
    caption: str,
    ev: C.FuselageEval,
    *,
    pitot_uvs: list[tuple[float, float]],
    aoa_uv: tuple[float, float] | None = None,
    tat_uv: tuple[float, float] | None = None,
    static_uv: tuple[float, float] | None = None,
    scale: float = 1.0,
    well_x_range: tuple[float, float] | None = None,
    well_w: float = 0.96,
):
    """Add crisp CNC-machined aerospace air-data probes on chamfered alloy backing plates
    (L-pitot-static probes, circular AOA vane, TAT scoop, flush static ports) plus an optional
    recessed dark nose-gear wheel well cavity with beveled perimeter lip."""
    for side in (-1, 1):
        for pi, (pu, pv) in enumerate(pitot_uvs):
            pt = ev.pt_sa(pu, pv, side)
            n_h = _out_normal(ev, pu, pv, side)
            pf = G.FrameAt(pt, n_h, (1.0, 0.0, 0.0))
            part.Block(f'{caption}.PitotPlate{side:+d}_{pi}', 'polished', pf,
                       0.16 * scale, 0.075 * scale, 0.016, Start=-0.006, Round=0.025 * scale)
            Common.TaperCollar(part, f'{caption}.PitotMast{side:+d}_{pi}',
                               _v_add(pt, _v_scale(n_h, 0.008)), n_h,
                               0.022 * scale, 0.013 * scale, 0.11 * scale, Material='polished', Segments=10)
            tip_base = _v_add(pt, _v_scale(n_h, 0.11 * scale))
            tip_fwd = _v_add(tip_base, (0.28 * scale, 0.0, 0.0))
            part.Pipe(f'{caption}.PitotTube{side:+d}_{pi}', 'polished', [tip_base, tip_fwd], 0.010 * scale, Segments=8)

        if aoa_uv is not None:
            pt = ev.pt_sa(aoa_uv[0], aoa_uv[1], side)
            n_h = _out_normal(ev, aoa_uv[0], aoa_uv[1], side)
            af = G.FrameAt(pt, n_h, (1.0, 0.0, 0.0))
            part.Cylinder(f'{caption}.AoaPlate{side:+d}', 'polished', af, 0.072 * scale, 0.014, Start=-0.005, Segments=16)
            part.Cylinder(f'{caption}.AoaBoss{side:+d}', 'gunmetal', af, 0.022 * scale, 0.028, Start=0.004, Segments=10)
            vf = G.FrameAt(_v_add(pt, _v_scale(n_h, 0.065 * scale)), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0))
            part.Block(f'{caption}.AoaVane{side:+d}', 'polished', vf, 0.14 * scale, 0.11 * scale, 0.010 * scale, Round=0.008)

        if tat_uv is not None and side == 1:
            pt = ev.pt_sa(tat_uv[0], tat_uv[1], side)
            n_h = _out_normal(ev, tat_uv[0], tat_uv[1], side)
            tf = G.FrameAt(pt, n_h, (1.0, 0.0, 0.0))
            part.Block(f'{caption}.TatPlate', 'polished', tf, 0.13 * scale, 0.095 * scale, 0.016, Start=-0.005, Round=0.02)
            Common.TaperCollar(part, f'{caption}.TatScoop', _v_add(pt, _v_scale(n_h, 0.008)), n_h,
                               0.028 * scale, 0.020 * scale, 0.095 * scale, Material='polished', Segments=10)

        if static_uv is not None:
            for si in range(2):
                pt = ev.pt_sa(static_uv[0] - si * 0.010, static_uv[1] + si * 0.012, side)
                n_h = _out_normal(ev, static_uv[0] - si * 0.010, static_uv[1], side)
                sf = G.FrameAt(pt, n_h, (1.0, 0.0, 0.0))
                part.Block(f'{caption}.Static{side:+d}_{si}', 'dull', sf,
                           0.085 * scale, 0.052 * scale, 0.010, Start=-0.004, Round=0.012)

    # Recessed dark nose-gear wheel well frame on underside keel
    if well_x_range is not None:
        x0, x1 = well_x_range
        xm = 0.5 * (x0 + x1)
        wl = max(0.6, x1 - x0)
        um = ev.u_at_x(xm)
        keel = ev.pt_sa(um, 0.0, 1)
        wf = G.FrameAt((xm, 0.0, keel[2] + 0.02), (0.0, 0.0, -1.0), (1.0, 0.0, 0.0))
        part.Profile(f'{caption}.WellLip', 'dull', wf,
                     Assembly.RoundedRectangle(wl + 0.14, well_w + 0.14, 0.12), 0.020,
                     Start=-0.020, Inner=Assembly.RoundedRectangle(wl, well_w, 0.08), ArcSegments=5)
        part.Block(f'{caption}.WellVoid', 'void',
                   G.FrameAt((xm, 0.0, keel[2] + 0.04), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)),
                   wl, well_w, 0.12, Round=0.04)


# ---------------------------------------------------------------------------
# 6. Master Faceted SolidArc Transport Nose Assembly
# ---------------------------------------------------------------------------
def add_faceted_transport_nose(
    part: TaggedPart,
    caption: str,
    ev: C.FuselageEval,
    *,
    u_join: float,
    u_radome: float,
    panes: list[dict],
    skin_mat: str = 'skinA',
    belly_mat: str = 'belly',
    belly_v: float = 0.34,
    bezel_mat: str = 'polished',
    thickness: float = 0.095,
    center_gap: float = 0.048,
    stripe: tuple[float, float, float, str] | None = None,
    pinstripe: tuple[float, float, float, str] | None = None,
    eyebrows: bool = False,
    chin_windows: tuple[float, float, float, float, float] | None = None,
    door: dict | None = None,
    antiglare: tuple[float, float, float, str] | None = None,
    interior_opts: dict | None = None,
    sensor_opts: dict | None = None,
    brow_step_fairing: bool = False,
    bezel_w: float = 0.044,
    corner_r: float = 0.048,
    depth: float = 0.072,
    cap_radome_bulkhead: bool = True,
    eyebrow_spec: dict | None = None,
):
    """Build a complete, hollow, museum-grade SolidArc forward transport fuselage (`u_join .. u_radome`)
    using SolidArc's native C++20 Parametric B-rep workflow:
    1. Fit smooth cubic NURBS station curves (`FitSpaceCurve`) and loft ONE continuous seamless
       upper port nose shell (`LoftSectionSheet`) from `u_join` to `u_radome`.
    2. Author exact rounded-corner 2D window curves (`Line` + `Arc` `SketchProfile`) for every
       cockpit pane, optional eyebrow window, and optional tactical chin window.
    3. Project & slice each curve through the curved NURBS nose surface via SolidArc `CutBody`,
       producing exact separate `Outside` (aperture-cut skin) and `Inside` (sliced glass) bodies.
    4. Thicken `Outside` into a watertight solid with a crisp 45-degree chamfered painted lip
       around every opening, seat a flush chamfered machined-metal bezel, dark EPDM rubber
       pressure seal, inner reveal liner, and recessed thickened separate sliced glass pane.
    5. Mirror cleanly across `y = 0` with analytical C2 `ny = 0` centerline normals (ZERO proud
       stick-on frame bars or overlapping mask slabs!)."""

    def _v_at_y(u: float, target_y: float) -> float:
        """Find `v` in [0.50, 1.0] on the port side (`+1`) where `pt_sa(u, v, +1)[1] == target_y`."""
        lo, hi = 0.50, 1.0
        for _ in range(22):
            mid = 0.5 * (lo + hi)
            if ev.pt_sa(u, mid, 1)[1] > target_y:
                lo = mid
            else:
                hi = mid
        return 0.5 * (lo + hi)

    def _inset_poly_2d(pts: list[tuple[float, float]], insets: list[float]) -> list[tuple[float, float]]:
        """Inset a 2D polygon inward by per-edge distances via shifted-line intersections."""
        n = len(pts)
        area2 = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
        sgn = 1.0 if area2 >= 0.0 else -1.0
        # Clamp insets so narrow windows never invert
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        max_in = 0.30 * min(max(xs) - min(xs), max(ys) - min(ys))
        lines = []
        for i in range(n):
            a = pts[i]
            b = pts[(i + 1) % n]
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = max(1e-9, math.hypot(dx, dy))
            # Inward normal for CCW polygon is (-dy/L, dx/L)
            nx, ny = sgn * (-dy / L), sgn * (dx / L)
            d = min(max(0.0, insets[i]), max_in)
            p0 = (a[0] + nx * d, a[1] + ny * d)
            lines.append((p0, (dx / L, dy / L)))
        out = []
        for i in range(n):
            p1, d1 = lines[(i - 1) % n]
            p2, d2 = lines[i]
            det = d1[0] * d2[1] - d1[1] * d2[0]
            if abs(det) < 1e-7:
                out.append(p2)
            else:
                rx, ry = p2[0] - p1[0], p2[1] - p1[1]
                t = (rx * d2[1] - ry * d2[0]) / det
                out.append((p1[0] + d1[0] * t, p1[1] + d1[1] * t))
        return out

    def _span_us(ua: float, ub: float, n: int, knots=()):
        s = {lerp(ua, ub, i / max(1, n)) for i in range(n + 1)}
        for k in knots:
            if ua < k < ub:
                s.add(k)
        return sorted(s)

    def _add_flush_wiper(wname: str, c_bl, c_br, c_tr, c_tl, n_out, from_left: bool, recess_d: float):
        """Crisp twin-link pantograph windshield wiper resting along the lower recessed glass."""
        p_bot = _v_lerp(c_bl, c_br, 0.20 if from_left else 0.80)
        p_bot2 = _v_lerp(c_bl, c_br, 0.27 if from_left else 0.73)
        p_tip = _v_lerp(c_bl, c_br, 0.78 if from_left else 0.22)
        up_v = _v_norm(_v_sub(_v_lerp(c_tl, c_tr, 0.5), _v_lerp(c_bl, c_br, 0.5)))
        d_arm = max(0.008, recess_d - 0.022)
        pivot1 = _v_add(_v_sub(p_bot, _v_scale(n_out, 0.004)), _v_scale(up_v, -0.016))
        pivot2 = _v_add(_v_sub(p_bot2, _v_scale(n_out, 0.004)), _v_scale(up_v, -0.016))
        elbow1 = _v_add(_v_sub(_v_lerp(p_bot, p_tip, 0.54), _v_scale(n_out, d_arm)), _v_scale(up_v, 0.095))
        elbow2 = _v_add(_v_sub(_v_lerp(p_bot, p_tip, 0.62), _v_scale(n_out, d_arm)), _v_scale(up_v, 0.095))
        b0 = _v_add(_v_sub(_v_lerp(p_bot, p_tip, 0.30), _v_scale(n_out, d_arm + 0.004)), _v_scale(up_v, 0.088))
        b1 = _v_add(_v_sub(_v_lerp(p_bot, p_tip, 0.90), _v_scale(n_out, d_arm + 0.004)), _v_scale(up_v, 0.112))
        with part.group(part.current_group, 24.0):
            part.Pipe(f'{wname}.ArmA', 'rubberSeal', [pivot1, elbow1], 0.011)
            part.Pipe(f'{wname}.ArmB', 'rubberSeal', [pivot2, elbow2], 0.009)
            part.Pipe(f'{wname}.Blade', 'rubberSeal', [b0, b1], 0.015)

    # 1. Build lower split belly band (`v in [0, belly_v]`) using exact fuselage evaluator
    u_lo = u_join
    u_hi = u_radome
    u_full_belly = _span_us(u_lo, u_hi, 24)
    if belly_v > 0.02:
        for side in (-1, 1):
            add_thick_uv_shell(part, f'{caption}.Belly{side:+d}', belly_mat, ev, u_full_belly,
                               lambda _u: 0.0, lambda _u: belly_v, side,
                               thickness=thickness, nv=10, crease=50.0)

    # 2. Sample ONE continuous smooth port-side NURBS nose sheet (`u in [u_lo, u_hi], v in [belly_v, 1.0]`)
    all_u = [uv[0] for p in panes for uv in (p['bl'], p['br'], p['tr'], p['tl'])]
    u_win_min = min(all_u)
    u_win_max = max(all_u)
    u_stations = _span_us(u_lo, u_hi, 14, [
        lerp(u_win_min, u_win_max, f) for f in (-0.15, 0.0, 0.25, 0.5, 0.75, 1.0, 1.15)
    ])
    # Deduplicate tightly spaced station stations so cubic loft stays well-conditioned
    clean_us = []
    for u in u_stations:
        if not clean_us or (u - clean_us[-1]) > (u_hi - u_lo) * 0.032:
            clean_us.append(u)
    if clean_us[-1] < u_hi - 1e-4:
        clean_us[-1] = u_hi

    nv_pts = 24
    stations = []
    for u in clean_us:
        row = []
        for iv in range(nv_pts):
            t = iv / (nv_pts - 1)
            v = lerp(belly_v, 1.0, t)
            px, py, pz = ev.pt_sa(u, v, 1)
            if iv == nv_pts - 1:
                py = 0.0
            row.append((px, py, pz))
        stations.append(row)

    cy_min = ev.sample(u_lo)['cy']
    cy_max = ev.sample(u_hi)['cy']

    # 3. Assemble projected rounded-corner window cut specs (port side, `y > 0`)
    scale_f = clamp(thickness / 0.095, 0.72, 1.45)
    pillar_half = 0.044 * scale_f
    chamfer_w = 0.018 * scale_f
    trim_bezel_w = min(max(bezel_w, 0.028 * scale_f), 0.036 * scale_f)
    trim_seal_w = 0.016 * scale_f
    win_corner_r = max(0.064, corner_r * scale_f * 1.40)
    y_center_cut = max(center_gap + 0.024, 0.062 * scale_f)

    cuts = []
    cut_meta = {}
    wiper_jobs = []
    n_panes = len(panes)
    for pi, p in enumerate(panes):
        bl_u, bl_v = p['bl']
        br_u, br_v = p['br']
        tr_u, tr_v = p['tr']
        tl_u, tl_v = p['tl']
        # Clamp centerline pane edge strictly inside port sheet leaving a sleek continuous A-pillar
        if pi == 0:
            bl_v = min(bl_v, _v_at_y(bl_u, y_center_cut))
            tl_v = min(tl_v, _v_at_y(tl_u, y_center_cut))
        c_bl = ev.pt_sa(bl_u, bl_v, 1)
        c_br = ev.pt_sa(br_u, br_v, 1)
        c_tr = ev.pt_sa(tr_u, tr_v, 1)
        c_tl = ev.pt_sa(tl_u, tl_v, 1)

        ctr = (
            0.25 * (c_bl[0] + c_br[0] + c_tr[0] + c_tl[0]),
            0.25 * (c_bl[1] + c_br[1] + c_tr[1] + c_tl[1]),
            0.25 * (c_bl[2] + c_br[2] + c_tr[2] + c_tl[2]),
        )
        uc = 0.25 * (bl_u + br_u + tr_u + tl_u)
        vc = 0.25 * (bl_v + br_v + tr_v + tl_v)
        n_out = _out_normal(ev, uc, vc, 1)
        mid_l = _v_lerp(c_bl, c_tl, 0.5)
        mid_r = _v_lerp(c_br, c_tr, 0.5)
        rx_raw = _v_sub(mid_r, mid_l)
        rx = _v_norm(_v_sub(rx_raw, _v_scale(n_out, _v_dot(rx_raw, n_out))))
        ry = _v_norm(_v_cross(n_out, rx))

        def _proj2(pt):
            d = _v_sub(pt, ctr)
            return (_v_dot(d, rx), _v_dot(d, ry))

        pts2_raw = [_proj2(c_bl), _proj2(c_br), _proj2(c_tr), _proj2(c_tl)]
        in_bot = 0.012 * scale_f
        in_right = pillar_half if pi < n_panes - 1 else 0.014 * scale_f
        in_top = 0.012 * scale_f
        in_left = 0.002 if pi == 0 else pillar_half
        pts2 = _inset_poly_2d(pts2_raw, [in_bot, in_right, in_top, in_left])

        nm = f'Win{pi}'
        spec = {
            'name': nm,
            'origin': ctr,
            'normal': n_out,
            'ref_x': rx,
            'corner_r': win_corner_r,
            'pts': pts2,
            'chamfer': chamfer_w,
            'bezel_w': trim_bezel_w,
            'seal_w': trim_seal_w,
        }
        cuts.append(spec)
        cut_meta[nm] = {
            'spec': spec,
            'broken_port': bool(p.get('broken_port')),
            'broken_stbd': bool(p.get('broken_stbd')),
            'glass_mat': 'cockpitTint',
        }
        if p.get('wiper'):
            wiper_jobs.append((pi, c_bl, c_br, c_tr, c_tl, n_out))

    # Optional eyebrow windows projected straight through the SAME NURBS nose sheet!
    if (eyebrows or eyebrow_spec is not None) and n_panes >= 2:
        eb = eyebrow_spec or {}
        eb_u = float(eb.get('u', lerp(panes[0]['tr'][0], panes[1]['tr'][0], 0.38) - 0.010))
        eb_v = min(0.955, float(eb.get('v', lerp(panes[0]['tr'][1], panes[1]['tr'][1], 0.38) + 0.095)))
        eb_w = float(eb.get('w', 0.44 * scale_f))
        eb_h = float(eb.get('h', 0.165 * scale_f))
        eb_r = float(eb.get('r', 0.072 * scale_f))
        pt = ev.pt_sa(eb_u, eb_v, 1)
        if pt[1] > y_center_cut + eb_h * 0.65:
            n_eb = _out_normal(ev, eb_u, eb_v, 1)
            tu = _v_norm(_v_sub(ev.pt_sa(eb_u - 0.008, eb_v - 0.012, 1), ev.pt_sa(eb_u + 0.008, eb_v + 0.012, 1)))
            tu = _v_norm(_v_sub(tu, _v_scale(n_eb, _v_dot(tu, n_eb))))
            hw, hh = 0.5 * eb_w, 0.5 * eb_h
            pts_eb = eb.get('pts') or [(-hw, -hh), (hw, -hh), (hw * 0.88, hh), (-hw * 0.90, hh)]
            spec_eb = {
                'name': 'Eyebrow',
                'origin': pt,
                'normal': n_eb,
                'ref_x': tu,
                'corner_r': eb_r,
                'pts': pts_eb,
                'chamfer': chamfer_w * 0.75,
                'bezel_w': trim_bezel_w * 0.80,
                'seal_w': trim_seal_w * 0.80,
            }
            cuts.append(spec_eb)
            cut_meta['Eyebrow'] = {
                'spec': spec_eb,
                'broken_port': False,
                'broken_stbd': False,
                'glass_mat': 'cockpitTint',
            }

    # Optional lower tactical chin navigator observation windows (Airbus A400M)
    if chin_windows is not None:
        cu, cv, cw, ch_h, c_r = chin_windows
        if cv > belly_v + 0.08 and cu < u_hi - 0.008:
            pt = ev.pt_sa(cu, cv, 1)
            n_ch = _out_normal(ev, cu, cv, 1)
            tu = _v_norm(_v_sub(ev.pt_sa(cu - 0.008, cv, 1), ev.pt_sa(cu + 0.008, cv, 1)))
            tu = _v_norm(_v_sub(tu, _v_scale(n_ch, _v_dot(tu, n_ch))))
            hw, hh = 0.5 * cw, 0.5 * ch_h
            spec_ch = {
                'name': 'ChinWin',
                'origin': pt,
                'normal': n_ch,
                'ref_x': tu,
                'corner_r': c_r,
                'pts': [(-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh)],
                'chamfer': chamfer_w * 0.90,
                'bezel_w': trim_bezel_w * 0.90,
                'seal_w': trim_seal_w * 0.90,
            }
            cuts.append(spec_ch)
            cut_meta['ChinWin'] = {
                'spec': spec_ch,
                'broken_port': False,
                'broken_stbd': False,
                'glass_mat': 'cockpitTint',
            }

    # 4. Execute SolidArc C++20 B-rep Loft -> CutBody (project & slice!) -> Tessellate
    raw_tag = f"{getattr(part, 'Name', caption)}_{caption}"
    cache_tag = ''.join(ch if ch.isalnum() or ch == '_' else '_' for ch in raw_tag)
    brep = B.run_brep_cut(
        cache_tag, stations, cuts,
        sag=0.0040 * clamp(scale_f, 0.85, 1.25),
        cy_min=cy_min, cy_max=cy_max, clamp_sym_y0=True,
    )

    skin_pos, skin_tris, matched_holes = B.build_chamfered_cut_skin(
        brep['OUTSIDE'], thickness=thickness, hole_configs=cuts, inside_meshes=brep,
    )
    # Paint the outer sheet & 45 deg chamfer lips in `skin_mat`, inner cabin shell in dark `interior`
    n_outer_tris = len(B._clean_sheet(brep['OUTSIDE'])[2])
    skin_tri_mats = [
        'interior' if (n_outer_tris <= ti < 2 * n_outer_tris) else skin_mat
        for ti in range(len(skin_tris))
    ]
    # 42 deg crease keeps curved NURBS nose silky-smooth while catching crisp 45 deg chamfer lips!
    with part.group(part.current_group, 42.0):
        part.Add(B.BrepMeshSolid(
            f'{caption}.BrepSkin+1', skin_mat, skin_pos, skin_tris,
            author_fn=B.make_loft_cut_author(f'{caption}.BrepSkin+1', stations, cuts, side=1),
            tri_materials=skin_tri_mats,
        ))
        m_pos, m_tris = B.mirror_mesh(skin_pos, skin_tris)
        part.Add(B.BrepMeshSolid(
            f'{caption}.BrepSkin-1', skin_mat, m_pos, m_tris,
            author_fn=B.make_loft_cut_author(f'{caption}.BrepSkin-1', stations, cuts, side=-1),
            tri_materials=skin_tri_mats,
        ))

    # Flush chamfered machined bezels, dark EPDM rubber pressure seals, inner liners & sliced glass
    for hole in matched_holes:
        nm = hole['name']
        meta = cut_meta.get(nm, {})
        spec = meta.get('spec')
        in_mesh = brep.get('INSIDE_' + nm)
        bez_p, seal_p, lin_p, _ = B.build_window_trim_and_glass(hole, None, thickness, broken=False)
        for side in (1, -1):
            is_broken = bool(meta.get('broken_port' if side == 1 else 'broken_stbd', False))
            _, _, _, gl_p = B.build_window_trim_and_glass(hole, in_mesh, thickness, broken=is_broken)
            bp, bt = bez_p if side == 1 else B.mirror_mesh(*bez_p)
            sp, st_ = seal_p if side == 1 else B.mirror_mesh(*seal_p)
            lp, lt = lin_p if side == 1 else B.mirror_mesh(*lin_p)
            gp, gt = gl_p if side == 1 else B.mirror_mesh(*gl_p)
            with part.group(part.current_group, 22.0):
                if bt:
                    part.Add(B.BrepMeshSolid(
                        f'{caption}.{nm}Bez{side:+d}', bezel_mat, bp, bt,
                        author_fn=(B.make_cut_profile_author(f'{caption}.{nm}Bez{side:+d}', spec, side, -0.025, 0.018, 0.04) if spec else None),
                    ))
                if st_:
                    part.Add(B.BrepMeshSolid(f'{caption}.{nm}Seal{side:+d}', 'rubberSeal', sp, st_))
                if lt:
                    part.Add(B.BrepMeshSolid(f'{caption}.{nm}Liner{side:+d}', 'interior', lp, lt))
            if gt:
                with part.group(part.current_group, 54.0):
                    part.Add(B.BrepMeshSolid(
                        f'{caption}.{nm}Glass{side:+d}', meta.get('glass_mat', 'cockpitTint'), gp, gt,
                        author_fn=(B.make_cut_profile_author(f'{caption}.{nm}Glass{side:+d}', spec, side, -0.046, 0.012) if spec else None),
                    ))

    # Windshield wipers (port + mirrored starboard)
    recess_d = chamfer_w + min(0.020, trim_bezel_w * 0.82) + 0.009
    for pi, c_bl, c_br, c_tr, c_tl, n_out in wiper_jobs:
        _add_flush_wiper(f'{caption}.Wiper{pi}+1', c_bl, c_br, c_tr, c_tl, n_out, True, recess_d)
        _add_flush_wiper(
            f'{caption}.Wiper{pi}-1',
            (c_bl[0], -c_bl[1], c_bl[2]), (c_br[0], -c_br[1], c_br[2]),
            (c_tr[0], -c_tr[1], c_tr[2]), (c_tl[0], -c_tl[1], c_tl[2]),
            (n_out[0], -n_out[1], n_out[2]), False, recess_d,
        )

    # Seamless fuselage stripe continuation from TS mid-cabin (conformal outward shell)
    for side in (-1, 1):
        if stripe is not None:
            sv0, sv1, su_max, smat = stripe
            if su_max > u_join + 0.002:
                u_st = _span_us(u_lo, su_max, 14)
                add_thick_uv_shell(part, f'{caption}.Stripe{side:+d}', smat, ev, u_st,
                                   lambda _u: sv0, lambda _u: sv1, side, thickness=0.008, nv=6, outer_lift=0.007, crease=50.0)
        if pinstripe is not None:
            pv0, pv1, pu_max, pmat = pinstripe
            if pu_max > u_join + 0.002:
                u_ps = _span_us(u_lo, pu_max, 14)
                add_thick_uv_shell(part, f'{caption}.PinStripe{side:+d}', pmat, ev, u_ps,
                                   lambda _u: pv0, lambda _u: pv1, side, thickness=0.008, nv=5, outer_lift=0.009, crease=50.0)

    # Flush machined lap-joint circumferential collar band hiding the TS-to-SolidArc station join
    st_j = ev.sample(u_join)
    _, r_out = ev.ring_2d(u_join, half_steps=28, scale=1.005)
    _, r_in = ev.ring_2d(u_join, half_steps=28, scale=0.985)
    part.Profile(f'{caption}.JoinStrap', 'seam',
                 G.FrameAt((st_j['z'] - 0.011, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                 G.EnsureCounterClockwise(G.PolygonLoop(r_out)), 0.022,
                 Inner=G.EnsureCounterClockwise(G.PolygonLoop(r_in)))

    # Smooth optional dorsal anti-glare matte deck ahead of windshield (e.g. C-47)
    if antiglare is not None:
        ag_u0, ag_u1, ag_v0, ag_mat = antiglare
        u_ag = [lerp(ag_u0, ag_u1, i / 14) for i in range(15)]
        for side in (-1, 1):
            add_thick_uv_shell(part, f'{caption}.AntiGlare{side:+d}', ag_mat, ev, u_ag,
                               lambda u: lerp(ag_v0, 0.90, clamp((u - ag_u0) / max(1e-4, ag_u1 - ag_u0), 0.0, 1.0) ** 1.8),
                               lambda _u: 1.0, side, thickness=0.010, nv=10, outer_lift=0.014, crease=52.0)

    # Optional internal cap plate behind radome bulkhead so light cannot leak through forward opening
    if cap_radome_bulkhead:
        st_r = ev.sample(u_radome)
        _, rr = ev.ring_2d(u_radome, half_steps=24, scale=0.94)
        part.Profile(f'{caption}.RadCap', 'void',
                     G.FrameAt((st_r['z'] - 0.14, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 1.0, 0.0)),
                     G.EnsureCounterClockwise(G.PolygonLoop(rr)), 0.06)

    # 3. Optional eyebrow windows (Boeing 737-800 & ATR 72-600)
    # 5. Full 3D Flight Deck Interior
    if interior_opts is not None:
        add_flight_deck_interior(part, f'{caption}.Deck', **interior_opts)

    # 6. Forward CAD plug cabin door(s)
    if door is not None:
        for side in door.get('sides', (-1, 1)):
            add_cad_plug_door(
                part, f'{caption}.Door{side:+d}', ev,
                door['u'], door['v'], side, door['w'], door['h'],
                skin_mat=skin_mat, bezel_mat=bezel_mat,
            )

    # 7. Nose sensor suite & optional nose-gear wheel well cavity
    if sensor_opts is not None:
        add_nose_sensor_suite(part, f'{caption}.Sensors', ev, **sensor_opts)

"""Hero photorealistic split AC condenser unit (Polyhaven-caliber fallback).

Built because Polyhaven is outside the sandbox network egress allowlist. Models real
beveled sheet-metal casing, circular fan shroud opening into an interior cavity with
a 3-blade twisted axial impeller fan, pleated aluminum/copper condenser coil fins,
concentric welded wire guard + radial spokes, stamped angled side louver bank, service
valve box, dual insulated refrigerant lines with brass flare nuts, condensate drain
hose, caution/model nameplate decal, and bolted heavy-gauge L-brackets with rubber pads.
"""

from __future__ import annotations

import math
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler

from quixel_materials import (
    get_ac_enamel_mat,
    get_ac_decal_mat,
    get_rust_iron_mat,
    get_simple_pbr,
    get_quixel_mat,
)


def _add_obj(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material, parent: bpy.types.Object,
             smooth: bool = False) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.parent = parent
    obj.data.materials.append(mat)
    parent.users_collection[0].objects.link(obj)
    return obj


def _box_bm(bm: bmesh.types.BMesh, size: tuple[float, float, float],
            center: tuple[float, float, float] = (0, 0, 0),
            rot: tuple[float, float, float] = (0, 0, 0), bevel: float = 0.0) -> None:
    m = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    if bevel > 0.0:
        verts = ret["verts"]
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)


def _cyl_bm(bm: bmesh.types.BMesh, r: float, depth: float, segs: int = 24,
            center: tuple[float, float, float] = (0, 0, 0),
            rot: tuple[float, float, float] = (0, 0, 0)) -> None:
    m = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs,
                          radius1=r, radius2=r, depth=depth, matrix=m)


def _torus_bm(bm: bmesh.types.BMesh, major_r: float, minor_r: float,
              major_seg: int = 36, minor_seg: int = 8,
              center: tuple[float, float, float] = (0, 0, 0),
              rot: tuple[float, float, float] = (0, 0, 0)) -> None:
    tf = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    rings = []
    for i in range(major_seg):
        a = (i / major_seg) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(minor_seg):
            b = (j / minor_seg) * math.tau
            rad = major_r + minor_r * math.cos(b)
            p = tf @ Vector((rad * ca, rad * sa, minor_r * math.sin(b)))
            ring.append(bm.verts.new(p))
        rings.append(ring)
    for i in range(major_seg):
        ni = (i + 1) % major_seg
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            bm.faces.new((rings[i][j], rings[ni][j], rings[ni][nj], rings[i][nj]))


def _tube_bm(bm: bmesh.types.BMesh, pts: list[tuple[float, float, float]], r: float, segs: int = 12) -> None:
    rings = []
    n = len(pts)
    for idx, pt in enumerate(pts):
        p = Vector(pt)
        if idx == 0:
            t = (Vector(pts[1]) - p).normalized()
        elif idx == n - 1:
            t = (p - Vector(pts[-2])).normalized()
        else:
            t = (Vector(pts[idx + 1]) - Vector(pts[idx - 1])).normalized()
        ref = Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))
        u = t.cross(ref).normalized()
        v = t.cross(u).normalized()
        ring = [bm.verts.new(p + (u * math.cos(a) + v * math.sin(a)) * r)
                for a in [k * math.tau / segs for k in range(segs)]]
        rings.append(ring)
    for i in range(n - 1):
        for j in range(segs):
            nj = (j + 1) % segs
            bm.faces.new((rings[i][j], rings[i][nj], rings[i + 1][nj], rings[i + 1][j]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])


def create_ac_unit(name: str, coll: bpy.types.Collection,
                   location: tuple[float, float, float] = (0, 0, 0),
                   rotation: tuple[float, float, float] = (0, 0, 0),
                   scale: float = 1.0,
                   include_brackets: bool = True,
                   weathering: str = "enamel") -> bpy.types.Object:
    """Create a photorealistic split AC condenser unit facing +Y (back mounts at Y=-D/2).

    Nominal physical size at scale=1.0: 0.96m W x 0.36m D x 0.66m H.
    """
    root = bpy.data.objects.new(name, None)
    root.empty_display_size = 0.25
    root.location = location
    root.rotation_euler = rotation
    root.scale = (scale, scale, scale)
    coll.objects.link(root)

    mat_body = get_ac_enamel_mat() if weathering == "enamel" else get_quixel_mat(weathering, uv_scale=2.2)
    mat_dark = get_simple_pbr("Mat_AC_InteriorDark", (0.045, 0.048, 0.052), rough=0.78, metal=0.45)
    mat_wire = get_simple_pbr("Mat_AC_WireGuard", (0.08, 0.085, 0.09), rough=0.38, metal=0.78)
    mat_coil = get_simple_pbr("Mat_AC_CoilAlu", (0.56, 0.58, 0.60), rough=0.34, metal=0.92,
                              bump_strength=0.10, bump_scale=120.0)
    mat_copper = get_simple_pbr("Mat_AC_Copper", (0.68, 0.36, 0.18), rough=0.28, metal=0.95)
    mat_brass = get_simple_pbr("Mat_AC_Brass", (0.76, 0.58, 0.24), rough=0.25, metal=0.94)
    mat_rubber = get_simple_pbr("Mat_AC_Rubber", (0.05, 0.05, 0.055), rough=0.88, metal=0.0,
                                bump_strength=0.18, bump_scale=65.0)
    mat_rust = get_rust_iron_mat()
    mat_blade = get_simple_pbr("Mat_AC_Blade", (0.11, 0.12, 0.13), rough=0.42, metal=0.15)
    mat_decal = get_ac_decal_mat()

    W, D, H = 0.96, 0.36, 0.66
    fan_x = -0.15
    fan_z = H * 0.50
    fan_r = 0.235

    # 1. Outer cabinet built with hollow front opening via solid side/top/bottom/divider panels.
    bm_cab = bmesh.new()
    # Rear plate + interior baffle box
    _box_bm(bm_cab, (W - 0.02, 0.02, H - 0.02), (0, -D / 2 + 0.01, H / 2), bevel=0.004)
    # Bottom pan with raised drip lip
    _box_bm(bm_cab, (W, D, 0.036), (0, 0, 0.018), bevel=0.005)
    # Top overhanging lid with rolled bevel rim
    _box_bm(bm_cab, (W + 0.024, D + 0.024, 0.034), (0, 0, H - 0.017), bevel=0.006)
    # Right solid compressor face (x from +0.145 to +0.48 — strictly non-overlapping!)
    _box_bm(bm_cab, (0.335, 0.024, H - 0.068), (0.3125, D / 2 - 0.012, H / 2), bevel=0.004)
    # Right side wall
    _box_bm(bm_cab, (0.024, D - 0.02, H - 0.068), (W / 2 - 0.012, 0, H / 2), bevel=0.004)
    # Single seamless stamped left-front plate with REAL circular fan cutout (ZERO coplanar Z-fighting!)
    fx0, fx1 = -W / 2, 0.142
    fz0, fz1 = 0.036, H - 0.034
    hole_segs = 40
    # Outer rectangle matched to circle rays around (fan_x, fan_z)
    f_out = []
    f_in = []
    b_out = []
    b_in = []
    for i in range(hole_segs):
        a = (i / hole_segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        # Intersect ray (fan_x, fan_z) + t*(ca, sa) with rectangle [fx0, fx1] x [fz0, fz1]
        ts = []
        if ca > 1e-6:
            ts.append((fx1 - fan_x) / ca)
        elif ca < -1e-6:
            ts.append((fx0 - fan_x) / ca)
        if sa > 1e-6:
            ts.append((fz1 - fan_z) / sa)
        elif sa < -1e-6:
            ts.append((fz0 - fan_z) / sa)
        t_hit = min(t for t in ts if t > 0)
        ox, oz = fan_x + ca * t_hit, fan_z + sa * t_hit
        ix, iz = fan_x + ca * fan_r, fan_z + sa * fan_r
        f_out.append(bm_cab.verts.new((ox, D / 2, oz)))
        f_in.append(bm_cab.verts.new((ix, D / 2, iz)))
        b_out.append(bm_cab.verts.new((ox, D / 2 - 0.022, oz)))
        b_in.append(bm_cab.verts.new((ix, D / 2 - 0.022, iz)))
    for i in range(hole_segs):
        ni = (i + 1) % hole_segs
        bm_cab.faces.new((f_in[i], f_out[i], f_out[ni], f_in[ni]))
        bm_cab.faces.new((b_out[i], b_in[i], b_in[ni], b_out[ni]))
        bm_cab.faces.new((b_in[i], f_in[i], f_in[ni], b_in[ni]))
    # Inner vertical divider between fan chamber and compressor compartment
    _box_bm(bm_cab, (0.018, D - 0.05, H - 0.072), (0.142, -0.01, H / 2))
    # Left side wall framed top/bottom bars around stamped intake louvers
    _box_bm(bm_cab, (0.024, D - 0.02, 0.095), (-W / 2 + 0.012, 0, H - 0.082), bevel=0.003)
    _box_bm(bm_cab, (0.024, D - 0.02, 0.095), (-W / 2 + 0.012, 0, 0.082), bevel=0.003)
    _box_bm(bm_cab, (0.024, 0.048, H - 0.25), (-W / 2 + 0.012, D / 2 - 0.044, H / 2), bevel=0.003)
    _box_bm(bm_cab, (0.024, 0.048, H - 0.25), (-W / 2 + 0.012, -D / 2 + 0.034, H / 2), bevel=0.003)
    # Angled intake louver slats on left side panel (12 real angled blades!)
    for i in range(12):
        lz = 0.13 + i * 0.036
        _box_bm(bm_cab, (0.010, D - 0.095, 0.022), (-W / 2 + 0.008, 0, lz), rot=(0, -0.58, 0))
    # Front compressor compartment recessed side vents (6 crisp slots on right lower face)
    for i in range(6):
        lz = 0.11 + i * 0.034
        _box_bm(bm_cab, (0.20, 0.012, 0.014), (0.31, D / 2 + 0.004, lz), rot=(0.45, 0, 0))
    # Recessed lifting handle pocket on right side panel
    _box_bm(bm_cab, (0.020, 0.13, 0.038), (W / 2 + 0.004, 0, H * 0.68), bevel=0.004)
    # Vertical front-panel seam strip + right service terminal cover box
    _box_bm(bm_cab, (0.008, 0.008, H - 0.07), (0.142, D / 2 + 0.003, H / 2))
    _box_bm(bm_cab, (0.065, 0.145, 0.21), (W / 2 + 0.026, -0.02, 0.24), bevel=0.006)
    _add_obj(f"{name}_Cabinet", bm_cab, mat_body, root, smooth=False)

    # 2. Dark circular inner throat cylinder tucked inside stamped hole + backing floor
    bm_shroud = bmesh.new()
    segs = 40
    for i in range(segs):
        a0 = (i / segs) * math.tau
        a1 = ((i + 1) / segs) * math.tau
        p0 = Vector((fan_x + math.cos(a0) * (fan_r - 0.002), D / 2 - 0.024, fan_z + math.sin(a0) * (fan_r - 0.002)))
        p1 = Vector((fan_x + math.cos(a1) * (fan_r - 0.002), D / 2 - 0.024, fan_z + math.sin(a1) * (fan_r - 0.002)))
        b0 = p0 + Vector((0, -0.10, 0))
        b1 = p1 + Vector((0, -0.10, 0))
        bm_shroud.faces.new([bm_shroud.verts.new(p) for p in (b0, b1, p1, p0)])
    _box_bm(bm_shroud, (0.58, 0.24, 0.56), (fan_x, -0.055, fan_z))
    _add_obj(f"{name}_Shroud", bm_shroud, mat_dark, root, smooth=True)

    # 3. Real pleated aluminum condenser coil fins visible behind the fan
    bm_coil = bmesh.new()
    for i in range(28):
        fx = fan_x - 0.25 + i * 0.0185
        _box_bm(bm_coil, (0.004, 0.06, 0.50), (fx, 0.045, fan_z))
    # Horizontal copper header tubes peeking across fins
    bm_cop = bmesh.new()
    for k in range(6):
        fz = 0.14 + k * 0.076
        _cyl_bm(bm_cop, 0.007, 0.52, segs=10, center=(fan_x, 0.065, fz), rot=(0, math.pi / 2, 0))
    _add_obj(f"{name}_CoilFins", bm_coil, mat_coil, root, smooth=False)
    _add_obj(f"{name}_CoilTubes", bm_cop, mat_copper, root, smooth=True)

    # 4. 3-blade twisted axial impeller fan + motor hub
    bm_fan = bmesh.new()
    _cyl_bm(bm_fan, 0.058, 0.075, segs=24, center=(fan_x, 0.115, fan_z), rot=(math.pi / 2, 0, 0))
    _cyl_bm(bm_fan, 0.024, 0.095, segs=16, center=(fan_x, 0.125, fan_z), rot=(math.pi / 2, 0, 0))
    for k in range(3):
        ang = k * math.tau / 3.0 + 0.35
        # Sculpt swept curved blade out of 5 radial segments
        prev = None
        for s_i in range(6):
            frac = 0.24 + s_i * 0.15
            rad = fan_r * frac
            chord = 0.065 + 0.055 * math.sin(frac * math.pi)
            twist = 0.42 - 0.16 * frac
            sweep = ang + frac * 0.26
            cx = fan_x + math.cos(sweep) * rad
            cz = fan_z + math.sin(sweep) * rad
            tx, tz = -math.sin(sweep), math.cos(sweep)
            dy = math.sin(twist) * chord * 0.5
            dc = math.cos(twist) * chord * 0.5
            v_lead = bm_fan.verts.new((cx + tx * dc, 0.125 + dy, cz + tz * dc))
            v_trail = bm_fan.verts.new((cx - tx * dc, 0.125 - dy, cz - tz * dc))
            if prev is not None:
                bm_fan.faces.new((prev[0], prev[1], v_trail, v_lead))
            prev = (v_lead, v_trail)
    bmesh.ops.solidify(bm_fan, geom=bm_fan.faces[:], thickness=0.006)
    _add_obj(f"{name}_FanImpeller", bm_fan, mat_blade, root, smooth=True)

    # 5. Concentric wire safety guard rings + 4 radial spokes + lip collar + corner screws
    bm_guard = bmesh.new()
    for rr in (0.042, 0.075, 0.108, 0.141, 0.174, 0.207, 0.238):
        _torus_bm(bm_guard, rr, 0.0032, major_seg=36, minor_seg=6,
                  center=(fan_x, D / 2 + 0.017, fan_z), rot=(math.pi / 2, 0, 0))
    _torus_bm(bm_guard, fan_r + 0.004, 0.009, major_seg=40, minor_seg=10,
              center=(fan_x, D / 2 + 0.003, fan_z), rot=(math.pi / 2, 0, 0))
    for k in range(4):
        ang = k * math.pi / 2 + math.pi / 4
        _cyl_bm(bm_guard, 0.0038, fan_r * 2.08, segs=8,
                center=(fan_x, D / 2 + 0.022, fan_z), rot=(0, ang, 0))
    # Corner hex bolts on cabinet front & top lid
    for bx in (-W / 2 + 0.03, 0.11, W / 2 - 0.03):
        for bz in (0.055, H - 0.055):
            _cyl_bm(bm_guard, 0.006, 0.009, segs=6, center=(bx, D / 2 + 0.004, bz), rot=(math.pi / 2, 0, 0))
    _add_obj(f"{name}_WireGuard", bm_guard, mat_wire, root, smooth=True)

    # 6. Dual brass service flare valves + insulated black rubber refrigerant pipes + drain hose
    bm_brass = bmesh.new()
    bm_pipe = bmesh.new()
    for vy, vr, pr in ((0.06, 0.020, 0.013), (-0.01, 0.015, 0.0095)):
        vz = 0.18 + (0.055 if vr > 0.017 else 0.0)
        _cyl_bm(bm_brass, vr, 0.052, segs=6, center=(W / 2 + 0.026, vy, vz), rot=(0, math.pi / 2, 0))
        _cyl_bm(bm_brass, vr * 0.72, 0.030, segs=6, center=(W / 2 + 0.056, vy, vz), rot=(0, math.pi / 2, 0))
        pts = [
            (W / 2 + 0.062, vy, vz),
            (W / 2 + 0.105, vy, vz - 0.02),
            (W / 2 + 0.115, vy - 0.04, vz - 0.14),
            (W / 2 + 0.095, -D / 2 + 0.03, -0.08),
            (W / 2 + 0.065, -D / 2 - 0.02, -0.34),
            (W / 2 + 0.065, -D / 2 - 0.03, -0.68),
        ]
        _tube_bm(bm_pipe, pts, pr, segs=12)
    # Corrugated condensate drain hose dropping beneath pan
    drain_pts = [
        (0.08, -0.02, 0.0),
        (0.08, -0.04, -0.10),
        (0.14, -0.10, -0.22),
        (0.24, -0.14, -0.45),
        (0.26, -0.16, -0.65),
    ]
    _tube_bm(bm_pipe, drain_pts, 0.011, segs=10)
    _add_obj(f"{name}_BrassValves", bm_brass, mat_brass, root, smooth=False)
    _add_obj(f"{name}_RefrigerantLines", bm_pipe, mat_rubber, root, smooth=True)

    # 7. Crisp printed nameplate + caution decal on upper right face
    bm_dec = bmesh.new()
    dw, dh = 0.21, 0.105
    dx, dy, dz = 0.31, D / 2 + 0.0025, H * 0.72
    vs = [
        bm_dec.verts.new((dx - dw / 2, dy, dz - dh / 2)),
        bm_dec.verts.new((dx + dw / 2, dy, dz - dh / 2)),
        bm_dec.verts.new((dx + dw / 2, dy, dz + dh / 2)),
        bm_dec.verts.new((dx - dw / 2, dy, dz + dh / 2)),
    ]
    f = bm_dec.faces.new(vs)
    uv = bm_dec.loops.layers.uv.new("UVMap")
    # Facing +Y means viewer looking toward -Y sees +X on the left; flip U so text reads left-to-right!
    for loop, coords in zip(f.loops, ((1, 0), (0, 0), (0, 1), (1, 1))):
        loop[uv].uv = coords
    _add_obj(f"{name}_Nameplate", bm_dec, mat_decal, root, smooth=False)

    # 8. Twin heavy welded L-brackets with triangular gussets + rubber damper pads
    if include_brackets:
        bm_brk = bmesh.new()
        bm_pad = bmesh.new()
        for bx in (-0.31, 0.31):
            # Vertical wall strap
            _box_bm(bm_brk, (0.048, 0.014, 0.44), (bx, -D / 2 - 0.012, -0.14), bevel=0.002)
            # Horizontal shelf arm
            _box_bm(bm_brk, (0.048, D + 0.06, 0.014), (bx, 0.01, -0.028), bevel=0.002)
            # Angled support gusset strut
            _box_bm(bm_brk, (0.036, 0.36, 0.018), (bx, -0.04, -0.16), rot=(-0.72, 0, 0))
            # Wall anchor bolts
            for bz in (-0.08, -0.28):
                _cyl_bm(bm_brk, 0.009, 0.020, segs=6, center=(bx, -D / 2 - 0.004, bz), rot=(math.pi / 2, 0, 0))
            # Rubber vibration damper feet at front and back corners
            for fy in (-D / 2 + 0.045, D / 2 - 0.045):
                _box_bm(bm_pad, (0.056, 0.052, 0.026), (bx, fy, -0.009), bevel=0.003)
        _add_obj(f"{name}_Brackets", bm_brk, mat_rust, root, smooth=False)
        _add_obj(f"{name}_DamperPads", bm_pad, mat_rubber, root, smooth=False)

    return root

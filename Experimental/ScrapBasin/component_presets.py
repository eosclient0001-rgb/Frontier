"""Modular photorealistic Scrap Basin shack component presets.

Every preset corresponds directly to the elements in the Scrap Basin demo
(main.js / forms.js) and uses real 4K Quixel Megascans colour variants from
quixel_materials.py. Coordinate convention: Blender Z-up, front faces +Y.

Categories:
  - Stands:  StiltDeck, BrickPlinth, ReinforcedSteelFrame, CantileverBalcony, ShopCounterUnit
  - Panels:  Sinusoid, BoxRib, StandingSeam, FlatPlate, CorTenRib, PatchworkSkirt
  - Doors:   CorrugatedMetal, TimberPlank, SteelBlast, RollUpShutter
  - Windows: MultiPaneCasement, BarredSecurity, LouveredShutter, BoardedPatch
  - Props:   AirConUnit, SatelliteDish, Clothesline, PorchFurniture, BarrelPlanter,
             RoofTank, Chimney, ShopAwningAndSign, ClutterCluster
"""

from __future__ import annotations

import math
import random
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler

from quixel_materials import (
    get_quixel_mat,
    get_wood_mat,
    get_concrete_mat,
    get_brick_mat,
    get_iron_mat,
    get_rust_iron_mat,
    get_simple_pbr,
    get_sign_mat,
    get_fabric_mat,
    WALL_VARIANTS,
    ROOF_VARIANTS,
    PATCH_VARIANTS,
)
from ac_unit_hero import create_ac_unit

STOREY_H = 3.24


def _root(name: str, coll: bpy.types.Collection,
          loc: tuple[float, float, float] = (0, 0, 0),
          rot: tuple[float, float, float] = (0, 0, 0)) -> bpy.types.Object:
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.3
    e.location = loc
    e.rotation_euler = rot
    coll.objects.link(e)
    return e


def _finish_obj(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material,
                parent: bpy.types.Object, smooth: bool = False,
                loc: tuple[float, float, float] = (0, 0, 0),
                rot: tuple[float, float, float] = (0, 0, 0)) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth and len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.parent = parent
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    parent.users_collection[0].objects.link(obj)
    return obj


def _box(bm: bmesh.types.BMesh, size: tuple[float, float, float],
         center: tuple[float, float, float] = (0, 0, 0),
         rot: tuple[float, float, float] = (0, 0, 0), bevel: float = 0.0) -> None:
    m = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    if bevel > 0.0:
        edges = list({e for v in ret["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)


def _cyl(bm: bmesh.types.BMesh, r1: float, r2: float, depth: float, segs: int = 16,
         center: tuple[float, float, float] = (0, 0, 0),
         rot: tuple[float, float, float] = (0, 0, 0)) -> None:
    m = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs,
                          radius1=r1, radius2=r2, depth=depth, matrix=m)


def _ibeam(bm: bmesh.types.BMesh, length: float, height: float, flange_w: float,
           thick: float, center: tuple[float, float, float], axis: str = "X") -> None:
    """Real rolled steel I-beam / H-beam profile along X, Y, or Z."""
    if axis == "X":
        _box(bm, (length, thick, height), center)
        _box(bm, (length, flange_w, thick), (center[0], center[1], center[2] + (height - thick) * 0.5))
        _box(bm, (length, flange_w, thick), (center[0], center[1], center[2] - (height - thick) * 0.5))
    elif axis == "Y":
        _box(bm, (thick, length, height), center)
        _box(bm, (flange_w, length, thick), (center[0], center[1], center[2] + (height - thick) * 0.5))
        _box(bm, (flange_w, length, thick), (center[0], center[1], center[2] - (height - thick) * 0.5))
    else:
        _box(bm, (thick, flange_w, length), center)
        _box(bm, (flange_w, thick, length), (center[0], center[1] + (height - thick) * 0.5, center[2]))
        _box(bm, (flange_w, thick, length), (center[0], center[1] - (height - thick) * 0.5, center[2]))


def _tube(bm: bmesh.types.BMesh, pts: list[tuple[float, float, float]], r: float, segs: int = 8) -> None:
    rings = []
    n = len(pts)
    for i, pt in enumerate(pts):
        p = Vector(pt)
        if i == 0:
            t = (Vector(pts[1]) - p).normalized()
        elif i == n - 1:
            t = (p - Vector(pts[-2])).normalized()
        else:
            t = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        u = t.cross(ref).normalized()
        v = t.cross(u).normalized()
        rings.append([bm.verts.new(p + (u * math.cos(a) + v * math.sin(a)) * r)
                      for a in [k * math.tau / segs for k in range(segs)]])
    for i in range(n - 1):
        for j in range(segs):
            nj = (j + 1) % segs
            bm.faces.new((rings[i][j], rings[i][nj], rings[i + 1][nj], rings[i + 1][j]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])


# ==============================================================================
# 1. CORRUGATED & CLADDING PANELS (real 3D rib profiles + 4K Quixel variants)
# ==============================================================================
def create_panel(name: str, coll: bpy.types.Collection,
                 width: float, height: float,
                 profile: str = "box_rib",
                 variant: str = "Q_CorrTeal_Orig",
                 parent: bpy.types.Object | None = None,
                 loc: tuple[float, float, float] = (0, 0, 0),
                 rot: tuple[float, float, float] = (0, 0, 0),
                 thickness: float = 0.016,
                 rib_depth: float = 0.036,
                 rib_pitch: float = 0.17,
                 add_rivets: bool = True) -> bpy.types.Object:
    """Create a vertical wall panel (spans X in [-w/2, w/2], Z in [-h/2, h/2], front faces +Y).

    Profiles: 'box_rib' (matches forms.js sheet()), 'sinusoid', 'standing_seam', 'flat_plate'.
    """
    bm = bmesh.new()
    ribs = max(2, int(round(width / rib_pitch)))
    pts: list[tuple[float, float]] = []

    if profile == "box_rib":
        for i in range(ribs):
            x0 = -width * 0.5 + i * (width / ribs)
            pw = width / ribs
            for u, y in ((0.0, 0.0), (0.28, 0.0), (0.42, rib_depth), (0.72, rib_depth), (0.86, 0.0)):
                pts.append((x0 + u * pw, y))
        pts.append((width * 0.5, 0.0))
    elif profile == "sinusoid":
        segs = max(12, ribs * 8)
        for i in range(segs + 1):
            t = i / segs
            x = -width * 0.5 + t * width
            y = (0.5 + 0.5 * math.sin(t * ribs * math.tau)) * rib_depth
            pts.append((x, y))
    elif profile == "standing_seam":
        for i in range(ribs):
            x0 = -width * 0.5 + i * (width / ribs)
            pw = width / ribs
            pts.extend([
                (x0, 0.0),
                (x0 + pw * 0.04, 0.0),
                (x0 + pw * 0.06, rib_depth * 0.9),
                (x0 + pw * 0.11, rib_depth * 0.9),
                (x0 + pw * 0.13, 0.0),
            ])
        pts.append((width * 0.5, 0.0))
    else:  # flat_plate
        pts = [(-width * 0.5, 0.0), (width * 0.5, 0.0)]

    # Build closed cross-section bottom & top and connect into solid manifold sheet.
    hz = height * 0.5
    front_bot = [bm.verts.new((x, y, -hz)) for x, y in pts]
    front_top = [bm.verts.new((x, y, hz)) for x, y in pts]
    back_bot = [bm.verts.new((x, y - thickness, -hz)) for x, y in pts]
    back_top = [bm.verts.new((x, y - thickness, hz)) for x, y in pts]
    n = len(pts)
    for i in range(n - 1):
        bm.faces.new((front_bot[i], front_bot[i + 1], front_top[i + 1], front_top[i]))
        bm.faces.new((back_bot[i + 1], back_bot[i], back_top[i], back_top[i + 1]))
        bm.faces.new((front_top[i], front_top[i + 1], back_top[i + 1], back_top[i]))
        bm.faces.new((back_bot[i], back_bot[i + 1], front_bot[i + 1], front_bot[i]))
    bm.faces.new((back_bot[0], front_bot[0], front_top[0], back_top[0]))
    bm.faces.new((front_bot[-1], back_bot[-1], back_top[-1], front_top[-1]))

    # Fastener bolt heads along upper & lower purlin rows
    if add_rivets and width > 0.35 and height > 0.35:
        step = max(2, n // 8)
        for rz in (-hz + 0.09, hz - 0.09):
            for idx in range(1, n - 1, step):
                px, py = pts[idx]
                _cyl(bm, 0.009, 0.009, 0.014, segs=6, center=(px, py + 0.006, rz), rot=(math.pi / 2, 0, 0))

    mat = get_quixel_mat(variant)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if profile == "sinusoid":
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    coll.objects.link(obj)
    return obj


# ==============================================================================
# 2. STAND / FOUNDATION PRESETS
# ==============================================================================
def create_stand_stilt_deck(name: str, coll: bpy.types.Collection,
                            loc=(0, 0, 0), rot=(0, 0, 0),
                            lift: float = 3.15, seed: int = 11) -> bpy.types.Object:
    """Demo stilt stand: concrete footings, 6 timber posts, steel I-beam bearers, knees, plank deck & ladder."""
    rng = random.Random(seed)
    root = _root(name, coll, loc, rot)
    bm_conc = bmesh.new()
    bm_wood = bmesh.new()
    bm_iron = bmesh.new()
    bm_rust = bmesh.new()

    for y in (-2.2, 0.7, 3.65):
        _ibeam(bm_iron, 7.04, 0.30, 0.24, 0.032, (0, y, lift - 0.16), axis="X")
        for sgn in (-1, 1):
            x = sgn * 2.68
            # Cast concrete footing pier with chamfered top plinth
            _box(bm_conc, (0.64, 0.64, 0.44), (x, y, 0.22), bevel=0.025)
            _box(bm_conc, (0.48, 0.48, 0.12), (x, y, 0.46), bevel=0.015)
            # Base anchor plate & bolts
            _box(bm_rust, (0.34, 0.34, 0.024), (x, y, 0.53))
            for bx in (-0.12, 0.12):
                for by in (-0.12, 0.12):
                    _cyl(bm_rust, 0.014, 0.014, 0.04, segs=6, center=(x + bx, y + by, 0.555))
            # Slightly skewed timber stilt column
            lean = (rng.random() - 0.5) * 0.09
            _box(bm_wood, (0.26, 0.28, lift - 0.54), (x, y, 0.52 + (lift - 0.54) * 0.5),
                 rot=(0, lean, 0), bevel=0.012)
            # Upper steel saddle collar + bolts
            _box(bm_rust, (0.33, 0.35, 0.19), (x, y, lift - 0.52), bevel=0.008)
            if y != 0.7:
                # Diagonal knee brace anchored cleanly from post face inward-upward to the I-beam flange!
                bm_b = bm_iron if rng.random() < 0.5 else bm_wood
                _box(bm_b, (0.14, 0.13, 1.28), (sgn * 2.28, y, lift - 0.74),
                     rot=(0, -sgn * 0.76, 0), bevel=0.006)
            # Subtle steel tie-rod cross strap under deck bays
            _cyl(bm_iron, 0.018, 0.018, 5.4, segs=8, center=(0, y, lift - 0.34), rot=(0, math.pi / 2, 0))

    # 17 uneven salvaged timber deck planks spanning front porch (+Y)
    for j in range(-8, 9):
        plen = 6.75 + rng.random() * 0.55
        py = 0.75 + (rng.random() - 0.5) * 0.14
        _box(bm_wood, (0.395, plen, 0.09), (j * 0.415, py, lift + 0.045),
             rot=(0, (rng.random() - 0.5) * 0.014, (rng.random() - 0.5) * 0.012), bevel=0.008)

    # Steep salvaged access ladder at demo position (x=-1.3, front deck y=4.7)
    for sgn in (-1, 1):
        _box(bm_iron, (0.095, 0.115, lift * 1.09 + 0.38),
             (-1.3 + sgn * 0.48, 4.72, lift * 0.50), rot=(0.31, 0, 0), bevel=0.006)
    h = 0.24
    while h < lift:
        ty = 4.72 + (lift * 0.5 - h) * 0.32
        _box(bm_wood, (0.98, 0.18, 0.065), (-1.3, ty, h), bevel=0.006)
        h += 0.31

    _finish_obj(f"{name}_Concrete", bm_conc, get_concrete_mat(), root)
    _finish_obj(f"{name}_Timber", bm_wood, get_wood_mat("creosote"), root)
    _finish_obj(f"{name}_Steel", bm_iron, get_iron_mat(), root)
    _finish_obj(f"{name}_RustHardware", bm_rust, get_rust_iron_mat(), root)
    return root


def create_stand_brick_plinth(name: str, coll: bpy.types.Collection,
                              loc=(0, 0, 0), rot=(0, 0, 0),
                              courses: int = 6, seed: int = 23) -> bpy.types.Object:
    """Demo brick plinth stand: running-bond clay brick piers + recessed mortar + steel bearers + deck."""
    rng = random.Random(seed)
    root = _root(name, coll, loc, rot)
    lift = courses * 0.21
    bm_red = bmesh.new()
    bm_ter = bmesh.new()
    bm_soot = bmesh.new()
    bm_mortar = bmesh.new()
    bm_wood = bmesh.new()
    bm_iron = bmesh.new()

    for y in (-2.2, 0.7, 3.65):
        _ibeam(bm_iron, 7.04, 0.28, 0.24, 0.030, (0, y, lift - 0.14), axis="X")
        for sgn in (-1, 1):
            x = sgn * 2.68
            # Recessed mortar core column
            _box(bm_mortar, (0.86, 0.86, lift - 0.05), (x, y, (lift - 0.05) * 0.5))
            # Individual running-bond brick courses with slight tilt/jitter
            for j in range(courses):
                for side in (-1, 1):
                    off = side * 0.23
                    bx = x + (off if j % 2 else 0.0)
                    by = y + (0.0 if j % 2 else off)
                    yaw = (0.0 if j % 2 else math.pi * 0.5) + (rng.random() - 0.5) * 0.05
                    target = rng.choice((bm_red, bm_ter, bm_ter, bm_soot))
                    _box(target, (0.43, 0.90, 0.19), (bx, by, 0.105 + j * 0.21),
                         rot=(0, 0, yaw), bevel=0.012)

    for j in range(-8, 9):
        _box(bm_wood, (0.395, 6.75 + rng.random() * 0.45, 0.085), (j * 0.415, 0.72, lift + 0.042), bevel=0.008)

    # Short front timber steps up onto brick deck
    for k in range(3):
        sz = (k + 1) * (lift / 4.0)
        sy = 4.58 - k * 0.30
        _box(bm_wood, (1.45, 0.28, 0.07), (-1.3, sy, sz), bevel=0.008)
        for sgn in (-1, 1):
            _box(bm_iron, (0.06, 0.24, sz), (-1.3 + sgn * 0.62, sy, sz * 0.5))

    _finish_obj(f"{name}_BrickRed", bm_red, get_brick_mat("red"), root)
    _finish_obj(f"{name}_BrickTerra", bm_ter, get_brick_mat("terracotta"), root)
    _finish_obj(f"{name}_BrickSoot", bm_soot, get_brick_mat("soot"), root)
    _finish_obj(f"{name}_Mortar", bm_mortar, get_concrete_mat(), root)
    _finish_obj(f"{name}_Timber", bm_wood, get_wood_mat("driftwood"), root)
    _finish_obj(f"{name}_Steel", bm_iron, get_iron_mat(), root)
    return root


def create_stand_steel_frame(name: str, coll: bpy.types.Collection,
                             loc=(0, 0, 0), rot=(0, 0, 0),
                             width: float = 5.4, depth: float = 4.4, height: float = 3.1) -> bpy.types.Object:
    """Modular heavy bolted steel H-column stand with X-tension bracing & gusset plates."""
    root = _root(name, coll, loc, rot)
    bm_iron = bmesh.new()
    bm_rust = bmesh.new()
    bm_conc = bmesh.new()

    hx, hy = width * 0.5, depth * 0.5
    for sx in (-hx, hx):
        for sy in (-hy, hy):
            _box(bm_conc, (0.58, 0.58, 0.28), (sx, sy, 0.14), bevel=0.02)
            _box(bm_rust, (0.42, 0.42, 0.026), (sx, sy, 0.293))
            _ibeam(bm_iron, height - 0.30, 0.20, 0.20, 0.024, (sx, sy, 0.30 + (height - 0.30) * 0.5), axis="Z")
    # Perimeter top bearers
    for sy in (-hy, hy):
        _ibeam(bm_iron, width + 0.36, 0.26, 0.20, 0.026, (0, sy, height), axis="X")
    for sx in (-hx, hx):
        _ibeam(bm_iron, depth + 0.36, 0.26, 0.20, 0.026, (sx, 0, height), axis="Y")
    # X-tension steel rods + center turnbuckles along sides and back
    diag = math.hypot(width, height - 0.45)
    ang_x = math.atan2(height - 0.45, width)
    for sy in (-hy,):
        for sgn in (-1, 1):
            _cyl(bm_rust, 0.022, 0.022, diag, segs=8, center=(0, sy, 0.35 + (height - 0.45) * 0.5),
                 rot=(0, math.pi * 0.5 + sgn * ang_x, 0))
        _cyl(bm_iron, 0.048, 0.048, 0.30, segs=8, center=(0, sy, 0.35 + (height - 0.45) * 0.5), rot=(0, math.pi * 0.5, 0))
    diag_y = math.hypot(depth, height - 0.45)
    ang_y = math.atan2(height - 0.45, depth)
    for sx in (-hx, hx):
        for sgn in (-1, 1):
            _cyl(bm_rust, 0.020, 0.020, diag_y, segs=8, center=(sx, 0, 0.35 + (height - 0.45) * 0.5),
                 rot=(math.pi * 0.5 + sgn * ang_y, 0, 0))
        # Corner gusset plates
        _box(bm_rust, (0.022, 0.50, 0.50), (sx, -hy + 0.22, height - 0.28))

    _finish_obj(f"{name}_Steel", bm_iron, get_iron_mat(), root)
    _finish_obj(f"{name}_Rust", bm_rust, get_rust_iron_mat(), root)
    _finish_obj(f"{name}_Footings", bm_conc, get_concrete_mat(), root)
    return root


def create_stand_balcony(name: str, coll: bpy.types.Collection,
                         loc=(0, 0, 0), rot=(0, 0, 0),
                         width: float = 5.6, depth: float = 1.9, seed: int = 31) -> bpy.types.Object:
    """Upper-storey cantilevered deck balcony with timber planks, skewed iron balusters & knee braces."""
    rng = random.Random(seed)
    root = _root(name, coll, loc, rot)
    bm_iron = bmesh.new()
    bm_wood = bmesh.new()

    _ibeam(bm_iron, width + 0.45, 0.19, 0.16, 0.024, (0, depth * 0.5, -0.08), axis="X")
    _ibeam(bm_iron, width + 0.45, 0.19, 0.16, 0.024, (0, -depth * 0.5, -0.08), axis="X")
    for sgn in (-1, 1):
        # Strut runs from back wall (y=-depth*0.42, z=-1.18) forward-upward to underside of outer balcony beam!
        _box(bm_wood, (0.13, 0.13, 1.72), (sgn * (width * 0.42), -0.10, -0.66),
             rot=(-0.82, 0, 0), bevel=0.006)
    n_planks = max(6, int(width / 0.34))
    for i in range(n_planks):
        px = -width * 0.5 + (i + 0.5) * (width / n_planks)
        _box(bm_wood, (width / n_planks - 0.022, depth, 0.075), (px, 0, 0.04), bevel=0.006)
    # Welded balusters & slightly sagging timber top rail
    posts = max(5, int(width / 1.1) + 1)
    for i in range(posts):
        px = -width * 0.5 + (i / (posts - 1)) * width
        _box(bm_iron, (0.068, 0.068, 1.14), (px, depth * 0.48, 0.58),
             rot=(0, (rng.random() - 0.5) * 0.12, 0), bevel=0.004)
    _box(bm_wood, (width + 0.1, 0.11, 0.085), (0, depth * 0.48, 1.14),
         rot=(0, (rng.random() - 0.5) * 0.03, 0), bevel=0.008)
    _box(bm_iron, (width, 0.045, 0.045), (0, depth * 0.48, 0.62))

    _finish_obj(f"{name}_Steel", bm_iron, get_iron_mat(), root)
    _finish_obj(f"{name}_Timber", bm_wood, get_wood_mat("driftwood"), root)
    return root


def create_shop_counter_unit(name: str, coll: bpy.types.Collection,
                             loc=(0, 0, 0), rot=(0, 0, 0),
                             accent_variant: str = "Q_CorrTeal_Orig",
                             seed: int = 41) -> bpy.types.Object:
    """Demo shop() counter stand: timber serving bar, corrugated apron, scrap cans & 3 welded barstools."""
    rng = random.Random(seed)
    root = _root(name, coll, loc, rot)
    bm_wood = bmesh.new()
    bm_iron = bmesh.new()
    bm_seat = bmesh.new()
    bm_cans = bmesh.new()

    # Main serving slab + front timber overhang
    for i in range(3):
        _box(bm_wood, (4.70, 0.30, 0.095), (0, 0.15 + i * 0.31, 0.90), bevel=0.01)
    # Recessed lower corrugated skirt apron
    create_panel(f"{name}_Apron", coll, 4.55, 0.84, profile="box_rib", variant=accent_variant,
                 parent=root, loc=(0, 0.08, 0.43), rib_depth=0.032, add_rivets=True)
    # Steel counter leg posts
    for sx in (-2.25, -0.75, 0.75, 2.25):
        _box(bm_iron, (0.08, 0.08, 0.86), (sx, 0.04, 0.43))
        _box(bm_iron, (0.06, 0.75, 0.06), (sx, 0.38, 0.82))
    # Scrap cans, oil tins & bottles lined on counter
    for i in range(-4, 5):
        if rng.random() < 0.28:
            continue
        ch = 0.20 + rng.random() * 0.22
        cr = 0.065 + rng.random() * 0.032
        _cyl(bm_cans, cr, cr, ch, segs=12, center=(i * 0.44, 0.32 + rng.random() * 0.25, 0.948 + ch * 0.5))
    # 3 welded barstools in front of counter
    for i in (-1, 0, 1):
        sx = i * 1.32
        sy = 1.24
        _cyl(bm_iron, 0.045, 0.045, 0.76, segs=12, center=(sx, sy, 0.38))
        for k in range(4):
            a = k * math.pi * 0.5 + 0.4
            _box(bm_iron, (0.34, 0.04, 0.035), (sx + math.cos(a) * 0.16, sy + math.sin(a) * 0.16, 0.025), rot=(0, 0, a))
        # Footrest hoop
        _cyl(bm_iron, 0.22, 0.22, 0.032, segs=18, center=(sx, sy, 0.28))
        _cyl(bm_seat, 0.27, 0.26, 0.075, segs=20, center=(sx, sy, 0.79))

    _finish_obj(f"{name}_WoodTop", bm_wood, get_wood_mat("cedar"), root)
    _finish_obj(f"{name}_Steel", bm_iron, get_iron_mat(), root)
    _finish_obj(f"{name}_Seats", bm_seat, get_quixel_mat(accent_variant, uv_scale=1.6), root)
    _finish_obj(f"{name}_Cans", bm_cans, get_quixel_mat("Q_Peel_Orange", uv_scale=3.0), root)
    return root


# ==============================================================================
# 3. DOOR PRESETS (recessed frame + jambs + heavy iron threshold + hardware)
# ==============================================================================
def create_door(name: str, coll: bpy.types.Collection,
                preset: str = "corrugated",
                variant: str = "Q_CorrTeal_Orig",
                loc=(0, 0, 0), rot=(0, 0, 0),
                parent: bpy.types.Object | None = None,
                width: float = 1.12, height: float = 2.26) -> bpy.types.Object:
    """Create a recessed door preset (origin at bottom-center of opening, front faces +Y)."""
    root = _root(name, coll, loc, rot)
    if parent is not None:
        root.parent = parent
    bm_frame = bmesh.new()
    bm_hw = bmesh.new()

    # Heavy recessed angle-iron jamb frame + dark reveal interior + threshold plate
    _box(bm_frame, (0.085, 0.30, height), (-width * 0.5 + 0.04, -0.02, height * 0.5), bevel=0.005)
    _box(bm_frame, (0.085, 0.30, height), (width * 0.5 - 0.04, -0.02, height * 0.5), bevel=0.005)
    _box(bm_frame, (width, 0.30, 0.085), (0, -0.02, height - 0.04), bevel=0.005)
    _box(bm_frame, (width + 0.16, 0.48, 0.09), (0, 0.10, 0.045), bevel=0.008)

    lw, lh = width - 0.17, height - 0.14
    if preset == "corrugated":
        create_panel(f"{name}_Leaf", coll, lw, lh, profile="sinusoid", variant=variant,
                     parent=root, loc=(0, -0.04, 0.08 + lh * 0.5), rib_depth=0.026, rib_pitch=0.14)
        # Welded angle-iron perimeter + Z-brace
        bm_z = bmesh.new()
        _box(bm_z, (0.06, 0.05, lh), (-lw * 0.5 + 0.03, 0.0, 0.08 + lh * 0.5))
        _box(bm_z, (0.06, 0.05, lh), (lw * 0.5 - 0.03, 0.0, 0.08 + lh * 0.5))
        _box(bm_z, (lw, 0.05, 0.06), (0, 0.0, 0.12))
        _box(bm_z, (lw, 0.05, 0.06), (0, 0.0, 0.08 + lh - 0.03))
        _box(bm_z, (lw, 0.05, 0.06), (0, 0.0, 1.08))
        _box(bm_z, (0.05, 0.045, 1.15), (0, 0.005, 0.62), rot=(0, 0.72, 0))
        _box(bm_z, (0.05, 0.045, 1.15), (0, 0.005, 1.56), rot=(0, -0.72, 0))
        _finish_obj(f"{name}_ZBrace", bm_z, get_rust_iron_mat(), root)
        # Lever handle + padlock hasp
        _box(bm_hw, (0.16, 0.09, 0.04), (lw * 0.34, 0.06, 1.02), bevel=0.004)
        _box(bm_hw, (0.06, 0.05, 0.10), (lw * 0.42, 0.06, 1.24))
    elif preset == "timber":
        bm_p = bmesh.new()
        n = 6
        pw = lw / n
        for i in range(n):
            px = -lw * 0.5 + (i + 0.5) * pw
            _box(bm_p, (pw - 0.010, 0.055, lh), (px, -0.04, 0.08 + lh * 0.5), bevel=0.005)
        for lz in (0.42, 1.08, 1.84):
            _box(bm_p, (lw - 0.04, 0.035, 0.14), (0, 0.0, lz), bevel=0.004)
        _box(bm_p, (0.11, 0.032, 0.96), (0, 0.002, 0.76), rot=(0, 0.68, 0))
        _finish_obj(f"{name}_Planks", bm_p, get_wood_mat("driftwood"), root)
        # Forged strap hinges + iron ring pull
        for hz in (0.42, 1.84):
            _box(bm_hw, (0.44, 0.018, 0.055), (-lw * 0.5 + 0.22, 0.024, hz))
        _cyl(bm_hw, 0.055, 0.055, 0.016, segs=16, center=(lw * 0.36, 0.05, 1.04), rot=(math.pi / 2, 0, 0))
    elif preset == "blast":
        # Heavy riveted flat steel door with small wired viewport slit + slide latch
        _box(bm_hw, (lw, 0.068, lh), (0, -0.03, 0.08 + lh * 0.5), bevel=0.008)
        bm_sl = bmesh.new()
        _box(bm_sl, (0.34, 0.025, 0.22), (0, 0.012, 1.66))
        _finish_obj(f"{name}_Viewport", bm_sl, get_simple_pbr("Mat_SmokedGlass", (0.10, 0.16, 0.20), rough=0.14, metal=0.15, coat=0.8), root)
        bm_v = bmesh.new()
        _box(bm_v, (0.42, 0.03, 0.05), (0, 0.016, 1.79))
        _box(bm_v, (0.42, 0.03, 0.05), (0, 0.016, 1.53))
        _box(bm_v, (lw - 0.02, 0.018, 0.36), (0, 0.018, 0.27))
        _box(bm_v, (0.52, 0.04, 0.055), (lw * 0.20, 0.038, 1.06))
        for rx in (-lw * 0.42, lw * 0.42):
            for rz in range(7):
                _cyl(bm_v, 0.012, 0.012, 0.016, segs=6, center=(rx, 0.012, 0.22 + rz * 0.31), rot=(math.pi / 2, 0, 0))
        _finish_obj(f"{name}_Rivets", bm_v, get_rust_iron_mat(), root)
        bm_leaf = bmesh.new()
        _box(bm_leaf, (lw, 0.068, lh), (0, -0.03, 0.08 + lh * 0.5), bevel=0.008)
        _finish_obj(f"{name}_Plate", bm_leaf, get_quixel_mat(variant, uv_scale=1.3), root)
        # Don't duplicate solid block inside bm_hw!
        bm_hw.clear()
        _box(bm_hw, (0.18, 0.09, 0.05), (lw * 0.34, 0.065, 1.06), bevel=0.004)
    else:  # rollup shutter (partially raised 35%)
        bm_sh = bmesh.new()
        _box(bm_frame, (width + 0.06, 0.36, 0.34), (0, 0.02, height - 0.14), bevel=0.015)
        bottom_z = height * 0.35
        n_slats = int((height - 0.28 - bottom_z) / 0.10)
        for k in range(n_slats):
            sz = bottom_z + (k + 0.5) * 0.10
            _box(bm_sh, (lw + 0.02, 0.038, 0.090), (0, -0.02, sz), rot=(0.08, 0, 0), bevel=0.004)
        _box(bm_hw, (lw + 0.03, 0.075, 0.07), (0, 0.0, bottom_z - 0.02))
        _box(bm_hw, (0.24, 0.06, 0.035), (0, 0.045, bottom_z - 0.02))
        _finish_obj(f"{name}_Slats", bm_sh, get_quixel_mat("Q_Seam_Galv", uv_scale=1.5), root)
        # Dark recessed doorway interior behind raised shutter
        bm_bg = bmesh.new()
        _box(bm_bg, (lw, 0.06, bottom_z), (0, -0.14, bottom_z * 0.5))
        _finish_obj(f"{name}_Interior", bm_bg, get_simple_pbr("Mat_DarkInt", (0.025, 0.022, 0.020), rough=0.95), root)

    # Hinges for hinged door variants
    if preset != "rollup":
        for hz in (0.40, 1.85):
            _cyl(bm_hw, 0.020, 0.020, 0.11, segs=10, center=(-lw * 0.5 - 0.01, 0.028, hz))

    _finish_obj(f"{name}_Frame", bm_frame, get_iron_mat(), root)
    if len(bm_hw.verts) > 0:
        _finish_obj(f"{name}_Hardware", bm_hw, get_rust_iron_mat(), root)
    else:
        bm_hw.free()
    return root


# ==============================================================================
# 4. WINDOW PRESETS (recessed reveal + sill + mullions + optional warm glow)
# ==============================================================================
def create_window(name: str, coll: bpy.types.Collection,
                  preset: str = "casement",
                  loc=(0, 0, 0), rot=(0, 0, 0),
                  parent: bpy.types.Object | None = None,
                  width: float = 1.82, height: float = 1.12,
                  lit: bool = False,
                  hood_variant: str = "Q_CorTen_Orig") -> bpy.types.Object:
    """Create a recessed window preset (origin at center of opening, front faces +Y)."""
    root = _root(name, coll, loc, rot)
    if parent is not None:
        root.parent = parent
    bm_frame = bmesh.new()
    bm_sill = bmesh.new()
    bm_glass = bmesh.new()

    hw, hh = width * 0.5, height * 0.5
    # Deep recessed steel window surround
    _box(bm_frame, (0.075, 0.28, height), (-hw + 0.035, 0.0, 0), bevel=0.004)
    _box(bm_frame, (0.075, 0.28, height), (hw - 0.035, 0.0, 0), bevel=0.004)
    _box(bm_frame, (width, 0.28, 0.075), (0, 0.0, hh - 0.035), bevel=0.004)
    _box(bm_frame, (width, 0.28, 0.075), (0, 0.0, -hh + 0.035), bevel=0.004)
    # Thick weathered timber projecting sill
    _box(bm_sill, (width + 0.22, 0.44, 0.085), (0, 0.09, -hh - 0.025), bevel=0.008)
    # Glass plane slightly recessed
    _box(bm_glass, (width - 0.14, 0.025, height - 0.14), (0, -0.06, 0))
    # Sloped corrugated rain-hood awning above window on welded brackets
    create_panel(f"{name}_Hood", coll, width + 0.30, 0.62, profile="box_rib", variant=hood_variant,
                 parent=root, loc=(0, 0.26, hh + 0.09), rot=(-1.24, 0, 0), rib_depth=0.022, rib_pitch=0.14, add_rivets=False)
    for sx in (-hw * 0.85, hw * 0.85):
        _box(bm_frame, (0.035, 0.40, 0.035), (sx, 0.20, hh - 0.02), rot=(-0.38, 0, 0))

    if preset == "casement":
        for mx in (-width * 0.165, width * 0.165):
            _box(bm_frame, (0.052, 0.10, height - 0.09), (mx, 0.01, 0))
        _box(bm_frame, (width - 0.09, 0.10, 0.052), (0, 0.01, hh * 0.42))
    elif preset == "barred":
        bm_bar = bmesh.new()
        n = max(4, int(width / 0.24))
        for i in range(n):
            bx = -hw + 0.16 + i * ((width - 0.32) / max(1, n - 1))
            _cyl(bm_bar, 0.014, 0.014, height - 0.08, segs=8, center=(bx, 0.10, 0))
        for bz in (-hh * 0.35, hh * 0.35):
            _box(bm_bar, (width - 0.06, 0.032, 0.042), (0, 0.10, bz))
        _finish_obj(f"{name}_Bars", bm_bar, get_rust_iron_mat(), root)
    elif preset == "louvered":
        bm_lv = bmesh.new()
        n = 9
        for k in range(n):
            lz = -hh + 0.12 + k * ((height - 0.24) / (n - 1))
            _box(bm_lv, (width - 0.16, 0.09, 0.016), (0, 0.01, lz), rot=(-0.62, 0, 0))
        # Hinged wooden storm shutters swung open either side
        for sgn in (-1, 1):
            sw = width * 0.42
            sx = sgn * (hw + sw * 0.46)
            _box(bm_sill, (sw, 0.042, height), (sx, 0.12, 0), rot=(0, 0, sgn * 0.18), bevel=0.005)
            for hz in (-hh * 0.55, hh * 0.55):
                _box(bm_frame, (sw * 0.65, 0.056, 0.045), (sx - sgn * sw * 0.12, 0.14, hz), rot=(0, 0, sgn * 0.18))
        _finish_obj(f"{name}_Louvers", bm_lv, get_quixel_mat("Q_Seam_Galv", uv_scale=1.6), root)
    else:  # boarded patch
        bm_brd = bmesh.new()
        _box(bm_brd, (width + 0.24, 0.036, 0.17), (0, 0.14, hh * 0.28), rot=(0, 0.08, 0), bevel=0.005)
        _box(bm_brd, (width + 0.28, 0.036, 0.16), (-0.04, 0.16, -hh * 0.18), rot=(0, -0.14, 0), bevel=0.005)
        _box(bm_brd, (width * 0.85, 0.034, 0.15), (0.08, 0.13, -hh * 0.54), rot=(0, 0.19, 0), bevel=0.005)
        _finish_obj(f"{name}_Boards", bm_brd, get_wood_mat("pallet"), root)
        create_panel(f"{name}_PatchStrip", coll, width * 0.44, height * 0.88, profile="flat_plate",
                     variant="Q_GalvRust_Orig", parent=root, loc=(width * 0.24, 0.18, 0.04), rot=(0, -0.09, 0), add_rivets=True)

    if lit:
        glass_mat = get_simple_pbr("Mat_LitWindowGlow", (0.98, 0.72, 0.28), rough=0.22,
                                   emission=(1.0, 0.68, 0.24), emission_str=3.2)
    else:
        glass_mat = get_simple_pbr("Mat_DustyGlass", (0.08, 0.13, 0.16), rough=0.18, metal=0.18, coat=0.75)

    _finish_obj(f"{name}_Frame", bm_frame, get_iron_mat(), root)
    _finish_obj(f"{name}_Sill", bm_sill, get_wood_mat("driftwood"), root)
    _finish_obj(f"{name}_Glass", bm_glass, glass_mat, root)
    return root


# ==============================================================================
# 5. ROOFTOP, PORCH & SHOPFRONT PROPS (straight from main.js)
# ==============================================================================
def create_satellite_dish(name: str, coll: bpy.types.Collection,
                          loc=(0, 0, 0), rot=(0, 0, 0),
                          parent: bpy.types.Object | None = None) -> bpy.types.Object:
    root = _root(name, coll, loc, rot)
    if parent is not None:
        root.parent = parent
    bm_dish = bmesh.new()
    bm_iron = bmesh.new()
    bm_blk = bmesh.new()

    # Tubular mast + base flange + U-bolts
    _cyl(bm_iron, 0.058, 0.058, 1.55, segs=14, center=(0, 0, 0.775))
    _box(bm_iron, (0.34, 0.34, 0.032), (0, 0, 0.016))
    # Parabolic spun dish tilted skyward at (-0.56 rad)
    tilt = Matrix.Translation((0, 0.10, 1.48)) @ Euler((-0.56, 0, 0), "XYZ").to_matrix().to_4x4()
    rings = []
    segs = 28
    for r_i in range(6):
        rad = 0.04 + (r_i / 5.0) * 0.96
        depth = (rad ** 2) * 0.28
        ring = [bm_dish.verts.new(tilt @ Vector((math.cos(k * math.tau / segs) * rad,
                                                 depth, math.sin(k * math.tau / segs) * rad)))
                for k in range(segs)]
        rings.append(ring)
    for r_i in range(5):
        for k in range(segs):
            nk = (k + 1) % segs
            bm_dish.faces.new((rings[r_i][k], rings[r_i][nk], rings[r_i + 1][nk], rings[r_i + 1][k]))
    bmesh.ops.solidify(bm_dish, geom=bm_dish.faces[:], thickness=0.022)
    # 3-strut feedhorn tripod + LNBF receiver
    lnb_local = Vector((0, 0.86, 0.02))
    lnb_world = tilt @ lnb_local
    for ang in (-0.75, 0.75, math.pi):
        base_pt = tilt @ Vector((math.cos(ang) * 0.72, 0.14, math.sin(ang) * 0.72))
        _tube(bm_iron, [tuple(base_pt), tuple(lnb_world)], 0.018, segs=6)
    _cyl(bm_blk, 0.082, 0.068, 0.24, segs=16, center=tuple(lnb_world), rot=(math.pi * 0.5 - 0.56, 0, 0))
    # Looping coax cable
    _tube(bm_blk, [tuple(lnb_world - Vector((0, 0.06, 0.05))),
                   (0.18, 0.35, 1.38), (0.14, 0.08, 0.90), (0.06, 0.06, 0.32), (0.06, 0.06, 0.02)], 0.012, segs=8)

    _finish_obj(f"{name}_Dish", bm_dish, get_quixel_mat("Q_GalvRust_White", uv_scale=1.2), root, smooth=True)
    _finish_obj(f"{name}_Mount", bm_iron, get_iron_mat(), root)
    _finish_obj(f"{name}_LNBF", bm_blk, get_simple_pbr("Mat_DishBlack", (0.045, 0.045, 0.05), rough=0.58), root, smooth=True)
    return root


def create_clothesline(name: str, coll: bpy.types.Collection,
                       loc=(0, 0, 0), rot=(0, 0, 0),
                       parent: bpy.types.Object | None = None,
                       span: float = 4.0, seed: int = 51) -> bpy.types.Object:
    """Demo porch clothesline: 2 steel poles, catenary wire & 5 sculpted shirts/trousers with clothespins."""
    rng = random.Random(seed)
    root = _root(name, coll, loc, rot)
    if parent is not None:
        root.parent = parent
    bm_iron = bmesh.new()
    bm_pin = bmesh.new()

    for sgn in (-1, 1):
        _cyl(bm_iron, 0.030, 0.030, 2.30, segs=10, center=(sgn * span * 0.5, 0, 1.15))
    # Sagging catenary wire
    pts = [(-span * 0.5 + (i / 16) * span, 0, 2.22 - 0.24 * math.sin((i / 16) * math.pi)) for i in range(17)]
    _tube(bm_iron, pts, 0.008, segs=6)

    pal = [
        ("white", (0.82, 0.76, 0.64)),
        ("teal",  (0.20, 0.44, 0.46)),
        ("gold",  (0.84, 0.58, 0.16)),
        ("red",   (0.68, 0.22, 0.16)),
        ("slate", (0.30, 0.40, 0.56)),
    ]
    for j in range(-2, 3):
        t = (j * 0.78) / span + 0.5
        cx = j * 0.78
        cy_z = 2.22 - 0.24 * math.sin(t * math.pi)
        lbl, rgb = pal[(j + 2 + seed) % len(pal)]
        bm_g = bmesh.new()
        is_shirt = rng.random() < 0.65
        gh = 0.72 if is_shirt else 0.90
        gw = 0.52 if is_shirt else 0.44
        sway = (rng.random() - 0.5) * 0.16
        # Sculpted hanging cloth sheet with soft sinusoidal drape folds
        nx, nz = 8, 10
        grid = []
        for iz in range(nz + 1):
            vz = iz / nz
            row = []
            for ix in range(nx + 1):
                ux = (ix / nx) - 0.5
                if not is_shirt and vz > 0.35 and abs(ux) < 0.07:
                    gap = 0.03 * (vz - 0.35)
                else:
                    gap = 0.0
                fx = cx + ux * (gw + gap)
                fy = 0.025 * math.sin(ux * 16.0 + j) * vz + sway * vz
                fz = cy_z - vz * gh
                row.append(bm_g.verts.new((fx, fy, fz)))
            grid.append(row)
        for iz in range(nz):
            for ix in range(nx):
                bm_g.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
        if is_shirt:
            for sgn in (-1, 1):
                _box(bm_g, (0.24, 0.028, 0.30), (cx + sgn * 0.32, 0.01, cy_z - 0.16), rot=(0.08, sgn * 0.48, 0))
        bmesh.ops.solidify(bm_g, geom=bm_g.faces[:], thickness=0.014)
        _finish_obj(f"{name}_Garment{j+2}", bm_g, get_fabric_mat(f"{lbl}_{seed}_{j}", rgb), root, smooth=True)
        for sgn in (-1, 1):
            _box(bm_pin, (0.024, 0.036, 0.095), (cx + sgn * 0.17, 0.008, cy_z + 0.01))

    _finish_obj(f"{name}_Posts", bm_iron, get_iron_mat(), root)
    _finish_obj(f"{name}_Pins", bm_pin, get_wood_mat("pallet"), root)
    return root


def create_porch_furniture(name: str, coll: bpy.types.Collection,
                           loc=(0, 0, 0), rot=(0, 0, 0),
                           parent: bpy.types.Object | None = None,
                           couch_rgb=(0.24, 0.42, 0.44)) -> bpy.types.Object:
    """Demo porch bench sofa with beveled cushions & armrests + round weathered timber side table."""
    root = _root(name, coll, loc, rot)
    if parent is not None:
        root.parent = parent
    bm_fab = bmesh.new()
    bm_iron = bmesh.new()
    bm_wood = bmesh.new()

    # Bench sofa frame + twin plump beveled seat cushions + backrest + armrests
    _box(bm_iron, (1.86, 0.78, 0.06), (0.55, 0, 0.24))
    for lx in (-0.30, 1.40):
        for ly in (-0.32, 0.32):
            _box(bm_iron, (0.06, 0.06, 0.26), (lx, ly, 0.13))
    for sx in (0.10, 1.00):
        _box(bm_fab, (0.86, 0.74, 0.19), (sx, 0.04, 0.37), bevel=0.055)
        _box(bm_fab, (0.86, 0.22, 0.56), (sx, -0.29, 0.71), rot=(-0.14, 0, 0), bevel=0.055)
    for sgn in (-1, 1):
        _box(bm_fab, (0.19, 0.80, 0.36), (0.55 + sgn * 0.96, 0.02, 0.49), bevel=0.04)
    # Round weathered cable-spool side table + tin mug
    _cyl(bm_iron, 0.055, 0.055, 0.68, segs=12, center=(-0.95, 0.10, 0.34))
    _cyl(bm_iron, 0.26, 0.26, 0.03, segs=16, center=(-0.95, 0.10, 0.015))
    _cyl(bm_wood, 0.40, 0.40, 0.075, segs=22, center=(-0.95, 0.10, 0.70))
    bm_mug = bmesh.new()
    _cyl(bm_mug, 0.055, 0.055, 0.12, segs=14, center=(-0.86, 0.14, 0.798))

    _finish_obj(f"{name}_Cushions", bm_fab, get_fabric_mat(name, couch_rgb), root, smooth=True)
    _finish_obj(f"{name}_Frame", bm_iron, get_iron_mat(), root)
    _finish_obj(f"{name}_Table", bm_wood, get_wood_mat("cedar"), root)
    _finish_obj(f"{name}_Mug", bm_mug, get_quixel_mat("Q_CorrRed_Orig", uv_scale=4.0), root)
    return root


def create_barrel_planter(name: str, coll: bpy.types.Collection,
                          loc=(0, 0, 0), rot=(0, 0, 0),
                          parent: bpy.types.Object | None = None, seed: int = 61) -> bpy.types.Object:
    """Half-cut rusted 55-gal rolled-rim drum planter with soil & spiky desert agave/cactus."""
    rng = random.Random(seed)
    root = _root(name, coll, loc, rot)
    if parent is not None:
        root.parent = parent
    bm_drum = bmesh.new()
    bm_rim = bmesh.new()
    bm_soil = bmesh.new()
    bm_leaf = bmesh.new()

    _cyl(bm_drum, 0.31, 0.29, 0.56, segs=24, center=(0, 0, 0.28))
    _cyl(bm_rim, 0.335, 0.335, 0.055, segs=24, center=(0, 0, 0.54))
    _cyl(bm_soil, 0.275, 0.275, 0.06, segs=18, center=(0, 0, 0.545))
    # 13 curved radiating succulent/agave blades
    for i in range(13):
        ang = (i / 13.0) * math.tau + rng.random() * 0.3
        tilt = 0.28 + rng.random() * 0.62
        bh = 0.45 + rng.random() * 0.38
        m = Matrix.Translation((0, 0, 0.56)) @ Euler((0, 0, ang), "XYZ").to_matrix().to_4x4() @ Euler((tilt, 0, 0), "XYZ").to_matrix().to_4x4()
        bmesh.ops.create_cone(bm_leaf, cap_ends=True, segments=6, radius1=0.072, radius2=0.008, depth=bh,
                              matrix=m @ Matrix.Translation((0, 0, bh * 0.5)) @ Matrix.Diagonal((1.0, 0.36, 1.0, 1.0)))

    _finish_obj(f"{name}_Drum", bm_drum, get_quixel_mat("Q_CorTen_Orig", uv_scale=1.5), root, smooth=True)
    _finish_obj(f"{name}_Rim", bm_rim, get_rust_iron_mat(), root, smooth=True)
    _finish_obj(f"{name}_Soil", bm_soil, get_simple_pbr("Mat_Soil", (0.14, 0.095, 0.06), rough=0.98, bump_strength=0.6, bump_scale=45), root)
    _finish_obj(f"{name}_Agave", bm_leaf, get_simple_pbr("Mat_Agave", (0.20, 0.34, 0.16), rough=0.68, bump_strength=0.14, bump_scale=30), root, smooth=True)
    return root


def create_roof_tank(name: str, coll: bpy.types.Collection,
                     loc=(0, 0, 0), rot=(0, 0, 0),
                     parent: bpy.types.Object | None = None,
                     variant: str = "Q_GalvRust_Orig") -> bpy.types.Object:
    """Riveted rooftop water tank with iron hoops, dome cap, hatch & outlet pipe."""
    root = _root(name, coll, loc, rot)
    if parent is not None:
        root.parent = parent
    bm_t = bmesh.new()
    bm_h = bmesh.new()

    _cyl(bm_t, 0.80, 0.80, 1.50, segs=28, center=(0, 0, 0.75))
    _cyl(bm_t, 0.84, 0.32, 0.24, segs=28, center=(0, 0, 1.62))
    _cyl(bm_h, 0.22, 0.22, 0.16, segs=16, center=(0.24, 0.18, 1.68))
    for hz in (0.16, 0.48, 0.80, 1.12, 1.42):
        _cyl(bm_h, 0.825, 0.825, 0.045, segs=28, center=(0, 0, hz))
    # Outlet pipe dropping from tank base
    _tube(bm_h, [(0.74, 0, 0.22), (0.98, 0, 0.22), (0.98, 0, -0.08)], 0.042, segs=10)

    _finish_obj(f"{name}_Shell", bm_t, get_quixel_mat(variant, uv_scale=1.1), root, smooth=True)
    _finish_obj(f"{name}_Hoops", bm_h, get_rust_iron_mat(), root, smooth=True)
    return root


def create_chimney(name: str, coll: bpy.types.Collection,
                   loc=(0, 0, 0), rot=(0, 0, 0),
                   parent: bpy.types.Object | None = None,
                   height: float = 2.65) -> bpy.types.Object:
    root = _root(name, coll, loc, rot)
    if parent is not None:
        root.parent = parent
    bm = bmesh.new()
    _box(bm, (0.58, 0.58, 0.12), (0, 0, 0.06))
    _cyl(bm, 0.17, 0.17, height, segs=18, center=(0, 0, height * 0.5))
    for hz in (0.75, 1.55, 2.25):
        if hz < height:
            _cyl(bm, 0.195, 0.195, 0.055, segs=18, center=(0, 0, hz))
    # Conical rain cap + 3 vertical struts
    for k in range(3):
        a = k * math.tau / 3.0
        _cyl(bm, 0.012, 0.012, 0.22, segs=6, center=(math.cos(a) * 0.15, math.sin(a) * 0.15, height + 0.10))
    _cyl(bm, 0.34, 0.02, 0.18, segs=18, center=(0, 0, height + 0.27))
    _finish_obj(f"{name}_Pipe", bm, get_rust_iron_mat(), root, smooth=True)
    return root


def create_shop_awning_and_sign(name: str, coll: bpy.types.Collection,
                                sign_text: str = "REPAIRS",
                                loc=(0, 0, 0), rot=(0, 0, 0),
                                parent: bpy.types.Object | None = None,
                                accent_variant: str = "Q_CorrTeal_Orig",
                                sign_bg=(24, 42, 39)) -> bpy.types.Object:
    root = _root(name, coll, loc, rot)
    if parent is not None:
        root.parent = parent
    # Striped alternating white/accent corrugated awning
    for i in range(-5, 6):
        v = "Q_CorrRed_Chalk" if i % 2 else accent_variant
        create_panel(f"{name}_Strip{i+5}", coll, 0.44, 1.92, profile="box_rib", variant=v,
                     parent=root, loc=(i * 0.44, 0.72, -0.35), rot=(-1.38, 0, 0), rib_depth=0.022, rib_pitch=0.14, add_rivets=False)
    # Framed painted weathered steel sign box mounted forward of balcony beam so upper floors never clip lettering!
    bm_fr = bmesh.new()
    _box(bm_fr, (4.76, 0.14, 1.08), (0, 1.76, 0.42), bevel=0.01)
    _finish_obj(f"{name}_SignFrame", bm_fr, get_iron_mat(), root)
    bm_pl = bmesh.new()
    vs = [
        bm_pl.verts.new((-2.30, 1.835, -0.06)),
        bm_pl.verts.new((2.30, 1.835, -0.06)),
        bm_pl.verts.new((2.30, 1.835, 0.90)),
        bm_pl.verts.new((-2.30, 1.835, 0.90)),
    ]
    f = bm_pl.faces.new(vs)
    uv = bm_pl.loops.layers.uv.new("UVMap")
    # Flip U for +Y-facing sign so lettering reads left-to-right from viewer at +Y.
    for lp, coords in zip(f.loops, ((1, 0), (0, 0), (0, 1), (1, 1))):
        lp[uv].uv = coords
    _finish_obj(f"{name}_SignFace", bm_pl, get_sign_mat(sign_text, bg_rgb=sign_bg), root)
    return root


def create_clutter_cluster(name: str, coll: bpy.types.Collection,
                           loc=(0, 0, 0), seed: int = 71,
                           parent: bpy.types.Object | None = None) -> bpy.types.Object:
    """Grounded salvage barrels, plastic crates, and treaded tyres beside shacks."""
    rng = random.Random(seed)
    root = _root(name, coll, loc)
    if parent is not None:
        root.parent = parent
    bm_d1 = bmesh.new()
    bm_d2 = bmesh.new()
    bm_hoop = bmesh.new()
    bm_crate = bmesh.new()
    bm_tyre = bmesh.new()

    for i, (dx, dy) in enumerate(((-0.55, 0.15), (0.35, -0.25), (1.05, 0.35))):
        target = bm_d1 if i % 2 == 0 else bm_d2
        _cyl(target, 0.30, 0.30, 0.90, segs=22, center=(dx, dy, 0.45))
        for hz in (0.14, 0.45, 0.76):
            _cyl(bm_hoop, 0.32, 0.32, 0.032, segs=22, center=(dx, dy, hz))
    # Crate
    _box(bm_crate, (0.68, 0.50, 0.44), (-1.25, 0.30, 0.22), rot=(0, 0, 0.25), bevel=0.015)
    # Treaded leaning tyre
    m = Matrix.Translation((0.25, 0.65, 0.36)) @ Euler((0.18, 0.0, 0.45), "XYZ").to_matrix().to_4x4()
    segs = 24
    ring_l = []
    for k in range(segs):
        a = k * math.tau / segs
        ca, sa = math.cos(a), math.sin(a)
        r_ring = []
        for j in range(10):
            b = j * math.tau / 10
            rad = 0.28 + 0.11 * math.cos(b)
            r_ring.append(bm_tyre.verts.new(m @ Vector((rad * ca, 0.11 * math.sin(b), rad * sa))))
        ring_l.append(r_ring)
    for k in range(segs):
        nk = (k + 1) % segs
        for j in range(10):
            nj = (j + 1) % 10
            bm_tyre.faces.new((ring_l[k][j], ring_l[nk][j], ring_l[nk][nj], ring_l[k][nj]))

    _finish_obj(f"{name}_DrumsA", bm_d1, get_quixel_mat("Q_CorrTeal_Cobalt", uv_scale=1.6), root, smooth=True)
    _finish_obj(f"{name}_DrumsB", bm_d2, get_quixel_mat("Q_CorTen_Orig", uv_scale=1.6), root, smooth=True)
    _finish_obj(f"{name}_Hoops", bm_hoop, get_rust_iron_mat(), root, smooth=True)
    _finish_obj(f"{name}_Crate", bm_crate, get_wood_mat("pallet"), root)
    _finish_obj(f"{name}_Tyre", bm_tyre, get_simple_pbr("Mat_Tyre", (0.045, 0.043, 0.042), rough=0.92, bump_strength=0.45, bump_scale=50), root, smooth=True)
    return root


# ==============================================================================
# 6. FULL DEMO SHACK ASSEMBLER (built strictly from modular component presets!)
# ==============================================================================
def assemble_demo_shack(name: str, coll: bpy.types.Collection,
                        loc=(0, 0, 0), rot=(0, 0, 0),
                        floors: int = 2,
                        stilts: bool = True,
                        has_shop: bool = False,
                        sign_text: str = "REPAIRS",
                        sign_bg=(24, 42, 39),
                        wall_vars: list[str] | None = None,
                        roof_vars: list[str] | None = None,
                        door_preset: str = "corrugated",
                        window_preset: str = "casement",
                        seed: int = 101) -> bpy.types.Object:
    """Assemble a photorealistic Scrap Basin shack from modular component presets.

    Follows main.js shack() proportions: 7m bearer stand, 4.7-6.7m wide storeys,
    recessed doorway + glazed front & side windows, sloped 7-sheet corrugated roof,
    porch awning, upper cantilevered balcony, hero AC condenser, dish, tank & clutter.
    """
    rng = random.Random(seed)
    root = _root(name, coll, loc, rot)

    if stilts:
        lift = 3.05 + rng.random() * 0.45
        create_stand_stilt_deck(f"{name}_Stand", coll, lift=lift, seed=seed).parent = root
    else:
        courses = 5 + (seed % 2)
        lift = courses * 0.21
        create_stand_brick_plinth(f"{name}_Stand", coll, courses=courses, seed=seed).parent = root

    w_pool = wall_vars or WALL_VARIANTS
    r_pool = roof_vars or ROOF_VARIANTS
    lean = (1 if seed % 2 else -1) * (0.045 + rng.random() * 0.035) if floors > 1 else 0.0

    for fi in range(floors):
        top = fi == floors - 1
        w = 6.25 if fi == 0 else 5.20 + rng.random() * 0.90
        sx = (rng.random() - 0.5) * 1.1 if fi > 0 else 0.0
        sy = (rng.random() - 0.3) * 0.55 if fi > 0 else 0.0
        yaw = (rng.random() - 0.5) * 0.14 if fi > 0 else 0.0
        roll = lean if top else 0.0
        sz = lift + fi * STOREY_H + 0.09
        wall_var = w_pool[(seed + fi * 5) % len(w_pool)]
        wall_var2 = w_pool[(seed + fi * 5 + 3) % len(w_pool)]
        roof_var = r_pool[(seed + fi * 3) % len(r_pool)]
        prof = "box_rib" if (fi + seed) % 2 == 0 else "sinusoid"

        s_root = _root(f"{name}_Storey{fi}", coll, (sx, sy, sz), (0, roll, yaw))
        s_root.parent = root

        # Dark structural backing shell (recessed behind front door & windows)
        bm_shell = bmesh.new()
        _box(bm_shell, (w - 0.12, 4.48, 3.0), (0, -0.18, 1.50))
        _finish_obj(f"{name}_S{fi}_Core", bm_shell, get_iron_mat(), s_root)

        # Front wall constructed around exact doorway (-1.37, w=1.12, h=2.26) and window (+1.00, w=1.82, h=1.12) cutouts!
        fy = 2.34
        segments = [
            (-w * 0.5, -1.93, 0.0, 3.0, wall_var),
            (-1.93, -0.81, 2.26, 3.0, wall_var2),
            (-0.81, 0.09, 0.0, 3.0, wall_var),
            (0.09, 1.91, 0.0, 1.13, wall_var2),
            (0.09, 1.91, 2.25, 3.0, wall_var),
            (1.91, w * 0.5, 0.0, 3.0, wall_var),
        ]
        bm_trim = bmesh.new()
        for idx, (x0, x1, z0, z1, pv) in enumerate(segments):
            create_panel(f"{name}_S{fi}_FW{idx}", coll, x1 - x0, z1 - z0, profile=prof, variant=pv,
                         parent=s_root, loc=((x0 + x1) * 0.5, fy, (z0 + z1) * 0.5), rib_depth=0.028, rib_pitch=0.16)
            _box(bm_trim, (0.065, 0.09, z1 - z0), (x0, fy + 0.04, (z0 + z1) * 0.5))

        # Modular Door & Window presets snapped neatly into exact cutouts!
        dp = door_preset if fi == 0 else ("timber" if seed % 2 else "corrugated")
        dv = PATCH_VARIANTS[(seed + fi * 4) % len(PATCH_VARIANTS)]
        create_door(f"{name}_S{fi}_Door", coll, preset=dp, variant=dv,
                    parent=s_root, loc=(-1.37, fy, 0.0))
        wp = window_preset if fi == 0 else ("barred" if seed % 2 else "louvered")
        create_window(f"{name}_S{fi}_FrontWin", coll, preset=wp,
                      parent=s_root, loc=(1.00, fy, 1.69), lit=(fi == 0 or rng.random() < 0.45),
                      hood_variant=roof_var)

        # Side walls + corner iron posts + side windows + leaning patchwork skirt strips
        for sgn in (-1, 1):
            ex = sgn * w * 0.5
            create_panel(f"{name}_S{fi}_Side{'R' if sgn > 0 else 'L'}", coll, 4.94, 3.0, profile=prof,
                         variant=wall_var if sgn > 0 else wall_var2, parent=s_root,
                         loc=(ex, 0.0, 1.50), rot=(0, 0, -sgn * math.pi * 0.5), rib_depth=0.028, rib_pitch=0.17)
            for cy in (-2.46, 2.46):
                _box(bm_trim, (0.18, 0.18, 3.08), (ex, cy, 1.52))
            _box(bm_trim, (0.17, 5.18, 0.18), (ex, 0.0, 0.24))
            create_window(f"{name}_S{fi}_SideWin{sgn}", coll, preset="barred" if sgn < 0 else "louvered",
                          parent=s_root, loc=(ex + sgn * 0.08, -0.35, 1.82), rot=(0, 0, -sgn * math.pi * 0.5),
                          width=1.68, height=0.94, lit=False, hood_variant=roof_var)
            # Patchwork skirt sheets along lower sides
            for j in range(-2, 3):
                pv = PATCH_VARIANTS[(seed + j + fi + (1 if sgn > 0 else 4)) % len(PATCH_VARIANTS)]
                sh = 0.85 + rng.random() * 0.45
                create_panel(f"{name}_S{fi}_Skirt{sgn}_{j+2}", coll, 0.96, sh, profile="flat_plate",
                             variant=pv, parent=s_root, loc=(ex + sgn * 0.14, j * 0.98, sh * 0.5),
                             rot=(0, sgn * 0.08, -sgn * math.pi * 0.5), add_rivets=True)
        # Rear wall
        create_panel(f"{name}_S{fi}_Back", coll, w, 3.0, profile="standing_seam",
                     variant=wall_var2, parent=s_root, loc=(0, -2.47, 1.50), rot=(0, 0, math.pi))

        # Front porch awning on iron pipes (ground or upper floor)
        pitch = 0.065 + rng.random() * 0.045
        rw = w + 1.05
        roof_z = 3.09 + 2.55 * math.tan(pitch)
        if top:
            # Sloped roof deck + 7 overlapping irregular Quixel 4K corrugated sheets!
            _box(bm_trim, (rw, 5.56, 0.10), (0, 0, roof_z - 0.05), rot=(pitch, 0, 0))
            for j in range(-3, 4):
                off = (rng.random() - 0.5) * 0.28
                rv = roof_var if rng.random() < 0.72 else r_pool[rng.randrange(len(r_pool))]
                create_panel(f"{name}_RoofSheet{j+3}", coll, rw / 7.0 + 0.04, 5.95 + rng.random() * 0.28,
                             profile="box_rib", variant=rv, parent=s_root,
                             loc=(j * rw / 7.0, off, roof_z + 0.03 + off * math.tan(pitch) + (j % 2) * 0.015),
                             rot=(math.pi * 0.5 + pitch, 0, 0), rib_depth=0.040, rib_pitch=0.16, add_rivets=False)
            for edge in (-1, 1):
                _box(bm_trim, (rw, 0.09, 0.14), (0, edge * 2.78, roof_z - 0.08 + edge * 2.78 * math.tan(pitch)), rot=(pitch, 0, 0))
        else:
            _box(bm_trim, (rw, 5.62, 0.22), (0, 0, 3.12))

        # Front porch roof + support columns (skip plain awning when shop striped awning occupies front!)
        if not (fi == 0 and has_shop):
            create_panel(f"{name}_S{fi}_PorchRoof", coll, w, 1.85, profile="sinusoid", variant=roof_var,
                         parent=s_root, loc=(0, 3.32, 2.66), rot=(-1.37, 0, 0), rib_depth=0.028, add_rivets=False)
        for sgn in (-1, 1):
            _cyl(bm_trim, 0.055, 0.055, 2.66, segs=12, center=(sgn * (w * 0.5 - 0.16), 4.00, 1.33))

        # Cantilever balcony deck on upper storeys
        if fi > 0:
            create_stand_balcony(f"{name}_S{fi}_Balcony", coll, loc=(0, 3.34, 0.0), width=w + 0.4, depth=1.88, seed=seed + fi).parent = s_root

        _finish_obj(f"{name}_S{fi}_Trim", bm_trim, get_iron_mat(), s_root)

        # Shopfront preset on ground storey when requested
        if fi == 0 and has_shop:
            create_shop_counter_unit(f"{name}_ShopCounter", coll, loc=(0, 2.72, 0.0),
                                     accent_variant=wall_var, seed=seed).parent = s_root
            create_shop_awning_and_sign(f"{name}_ShopSign", coll, sign_text=sign_text,
                                        loc=(0, 2.66, 2.72), accent_variant=wall_var, sign_bg=sign_bg).parent = s_root

        # Porch props (clothesline, bench sofa, barrel cactus)
        if fi > 0 or not has_shop:
            create_clothesline(f"{name}_S{fi}_Clothesline", coll, loc=(0, 4.18, 0.02),
                               span=min(4.0, w - 0.8), seed=seed + fi * 7).parent = s_root
        if not has_shop and fi == 0:
            create_porch_furniture(f"{name}_PorchSofa", coll, loc=(0.82, 3.34, 0.02),
                                   couch_rgb=(0.24, 0.42, 0.44) if seed % 2 else (0.58, 0.25, 0.18)).parent = s_root
        create_barrel_planter(f"{name}_S{fi}_Planter", coll, loc=(-2.02, 3.60, 0.02), seed=seed + fi).parent = s_root

        # HERO Photorealistic AC Condenser bolted to side wall!
        if fi == 0 or rng.random() < 0.65:
            side = 1 if (fi + seed) % 2 == 0 else -1
            ac_x = side * (w * 0.5 + 0.22)
            ac_rot_z = -side * math.pi * 0.5
            create_ac_unit(f"{name}_S{fi}_ACUnit", coll, location=(ac_x, 1.38, 1.62),
                           rotation=(0, 0, ac_rot_z), scale=1.22,
                           weathering="enamel" if fi == 0 else "Q_GalvRust_White").parent = s_root

        # Rooftop hardware on top floor
        if top:
            create_satellite_dish(f"{name}_Dish", coll, loc=(-1.25, 1.25, roof_z + 0.18),
                                  rot=(0, 0, -0.45 + rng.random() * 0.9)).parent = s_root
            create_roof_tank(f"{name}_WaterTank", coll, loc=(1.35, -0.90, roof_z + 0.06),
                             variant=r_pool[(seed + 2) % len(r_pool)]).parent = s_root
            create_chimney(f"{name}_Chimney", coll, loc=(-1.95, -0.25, roof_z + 0.02), height=2.45).parent = s_root

    # Ground-level scrap clutter around footings
    create_clutter_cluster(f"{name}_Clutter", coll, loc=(2.4, 4.35, 0.0), seed=seed).parent = root
    return root

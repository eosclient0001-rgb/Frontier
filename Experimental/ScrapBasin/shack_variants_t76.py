"""Scrap Basin T76 — Reference-Inspired Bare Shack & Shipping Container Variations (ZERO props).

Incorporates the user's 10 attached reference images:
  - FullCorrugated_T76      (RobHawkinsHobby / ee4a1cbc / bb7673d5): 100% corrugated exterior,
                            timber stud frame strictly INSIDE, bolted cobalt/mint/ochre scrap
                            armor patches, side-hugging stair to corner rooftop landing.
  - ContainerSingle_T76     (93937783): 20ft ISO cyan-blue shipping container w/ cargo doors,
                            cam-lock bars, corner castings, side steel stair to rooftop deck.
  - ContainerStack_T76      (b2ecea7a): 3-tier staggered vibrant containers (teal / crimson /
                            burnt tangerine) w/ diagonal steel fire-escape stairs & catwalks.
  - CantileverTwoStorey_T76 (6a67d455 Fallout 4 style): Ground shop bay + cantilevered upper
                            box on full-height vertical timber supports, side stair onto safety-yellow
                            tubular-rail landing deck leading into upper steel door.
  - LShapeCleanValley_T76   (7d00679f / 5ea16da5 + clean-cut L-roof fix): Low sleeper base,
                            vibrant green/ochre/red-oxide corrugated patchwork, true 45 deg
                            bmesh.ops.bisect_plane mitered '^' gable valley & hip intersection
                            with folded metal flashing (zero overlapping roof sheets!).

Usage:
  SHACK_T76_MODE=lineup|containers|corrugated|cantilever|lvalley|all \
    LD_LIBRARY_PATH=/tmp/bpy-stubs /tmp/blender-venv/bin/python -u Experimental/ScrapBasin/shack_variants_t76.py
"""
from __future__ import annotations

import json
import math
import os
import random
import sys

import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import shack_t74 as t74  # noqa: E402
import shack_variants_t75 as t75  # noqa: E402
import quixel_materials as quixel  # noqa: E402
from quixel_materials import QUIXEL_ROOT, QUIXEL_SETS, _load_image, get_simple_pbr  # noqa: E402

# ------------------------------------------------------------------------------
# VIBRANT WEATHERED 4K QUIXEL PALETTE (high chroma + real rust/peel/dust grime!)
# ------------------------------------------------------------------------------
T76_VIBRANT: dict[str, tuple] = {
    # (scan_key, H, S, V, tint_rgb, tint_fac, metal_ov, uv_sc, rough_min, dust_fac)
    "T76_IsoCyan":       ("ucmlcizew", 0.50, 0.92, 0.98, (0.06, 0.52, 0.72), 0.74, 0.34, 0.85, 0.44, 0.34),
    "T76_IsoTeal":       ("ucmlcizew", 0.50, 0.88, 0.74, (0.04, 0.36, 0.44), 0.72, 0.34, 0.88, 0.46, 0.36),
    "T76_IsoCrimson":    ("xhtnbhlg",  0.50, 1.05, 0.88, (0.64, 0.10, 0.08), 0.68, 0.28, 0.92, 0.48, 0.30),
    "T76_TangerineRust": ("tdljebpl",  0.49, 1.15, 0.98, (0.78, 0.30, 0.06), 0.68, 0.30, 0.75, 0.48, 0.28),
    "T76_BrickRedRoof":  ("ubynbe0dy", 0.50, 1.08, 0.88, (0.66, 0.14, 0.10), 0.66, 0.26, 0.86, 0.48, 0.30),
    "T76_CobaltPatch":   ("xhtnbhlg",  0.50, 0.96, 0.86, (0.16, 0.28, 0.68), 0.72, 0.38, 0.95, 0.44, 0.26),
    "T76_ForestGreen":   ("tj3rdiobw", 0.50, 0.95, 0.82, (0.12, 0.42, 0.20), 0.70, 0.28, 0.88, 0.50, 0.32),
    "T76_MustardOchre":  ("ubynbe0dy", 0.50, 1.02, 1.05, (0.78, 0.56, 0.12), 0.68, 0.22, 0.86, 0.52, 0.30),
    "T76_SafetyYellow":  ("xhtnbhlg",  0.50, 1.12, 1.18, (0.86, 0.68, 0.06), 0.80, 0.24, 1.10, 0.42, 0.22),
    "T76_MintPatina":    ("tj3rdiobw", 0.50, 0.86, 0.92, (0.18, 0.58, 0.50), 0.68, 0.36, 0.90, 0.44, 0.28),
    "T76_BurntOrange":   ("ucglcbdn",  0.50, 1.16, 1.06, (0.76, 0.34, 0.08), 0.64, 0.28, 0.80, 0.48, 0.26),
    "T76_SlateBlue":     ("ucmlcizew", 0.50, 0.62, 0.82, (0.28, 0.40, 0.54), 0.66, 0.40, 0.88, 0.46, 0.30),
}

VIBRANT_WALL_POOL = [
    "T76_IsoCyan", "T76_IsoTeal", "T76_IsoCrimson", "T76_TangerineRust",
    "T76_CobaltPatch", "T76_ForestGreen", "T76_MustardOchre", "T76_MintPatina",
    "T76_BurntOrange", "T76_SlateBlue", "T74_GalvBleach", "T74_CorTen_Sienna",
]
VIBRANT_ROOF_POOL = [
    "T76_TangerineRust", "T76_BrickRedRoof", "T76_BurntOrange", "T76_IsoCrimson",
    "T74_CorTen_Dark", "T76_SlateBlue", "T76_IsoTeal", "T76_MustardOchre",
]

_T76_MATS: dict[str, bpy.types.Material] = {}


def _reset_t76_scene_caches() -> None:
    """Drop Blender datablock caches before _setup_scene resets the scene."""
    _T76_MATS.clear()
    t74._T74_MATS.clear()
    t75._AXIS_TIMBER_CACHE.clear()
    quixel._MAT_CACHE.clear()
    quixel._IMAGE_CACHE.clear()


def get_mat(key: str) -> bpy.types.Material:
    if key in T74_KEYS:
        return t74.get_t74_mat(key)
    if key in _T76_MATS and _T76_MATS[key].name in bpy.data.materials:
        return _T76_MATS[key]

    scan_key, h, s, v, tint_rgb, tint_fac, metal_ov, uv_sc, r_min, dust_fac = T76_VIBRANT[key]
    cfg = QUIXEL_SETS[scan_key]
    folder = os.path.join(QUIXEL_ROOT, cfg["dir"])

    mat = bpy.data.materials.new(name=key)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    obj_info = nt.nodes.new("ShaderNodeObjectInfo")
    add_off = nt.nodes.new("ShaderNodeVectorMath")
    add_off.operation = "ADD"
    nt.links.new(geom.outputs["Position"], add_off.inputs[0])
    rc = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(obj_info.outputs["Random"], rc.inputs["X"])
    nt.links.new(obj_info.outputs["Random"], rc.inputs["Y"])
    nt.links.new(rc.outputs["Vector"], add_off.inputs[1])

    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(add_off.outputs["Vector"], sep.inputs["Vector"])
    add_uv = nt.nodes.new("ShaderNodeMath")
    add_uv.operation = "ADD"
    nt.links.new(sep.outputs["X"], add_uv.inputs[0])
    nt.links.new(sep.outputs["Y"], add_uv.inputs[1])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(add_uv.outputs["Value"], comb.inputs["X"])
    nt.links.new(sep.outputs["Z"], comb.inputs["Y"])

    sx, sy, sz = cfg["scale"]
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (sx * uv_sc, sy * uv_sc, sz * uv_sc)
    nt.links.new(comb.outputs["Vector"], mp.inputs["Vector"])

    def _tex(name_key: str, colorspace: str):
        p = os.path.join(folder, cfg[name_key])
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = _load_image(p, colorspace)
        n.extension = "REPEAT"
        nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
        return n

    albedo = _tex("base", "sRGB")
    if "orm" in cfg:
        orm_n = _tex("orm", "Non-Color")
        orm_sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(orm_n.outputs["Color"], orm_sep.inputs["Color"])
        ao_out = orm_sep.outputs["Red"]
        rough_out = orm_sep.outputs["Green"]
        metal_out = orm_sep.outputs["Blue"]
    else:
        ao_out = _tex("ao", "Non-Color").outputs["Color"] if "ao" in cfg else None
        rough_out = _tex("rough", "Non-Color").outputs["Color"]
        metal_out = _tex("metal", "Non-Color").outputs["Color"] if "metal" in cfg else None

    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    hsv.inputs["Hue"].default_value = h
    hsv.inputs["Saturation"].default_value = s
    hsv.inputs["Value"].default_value = v
    nt.links.new(albedo.outputs["Color"], hsv.inputs["Color"])

    # Rust-preserving vibrant paint mix: painted areas stay bold & vivid while rust edges bleed through!
    mix_t = nt.nodes.new("ShaderNodeMix")
    mix_t.data_type = "RGBA"
    mix_t.blend_type = "COLOR"
    mix_t.inputs["Factor"].default_value = tint_fac
    mix_t.inputs["B"].default_value = (*tint_rgb, 1.0)
    nt.links.new(hsv.outputs["Color"], mix_t.inputs["A"])

    mix_ov = nt.nodes.new("ShaderNodeMix")
    mix_ov.data_type = "RGBA"
    mix_ov.blend_type = "MIX"
    mix_ov.inputs["Factor"].default_value = tint_fac * 0.42
    mix_ov.inputs["B"].default_value = (*tint_rgb, 1.0)
    nt.links.new(mix_t.outputs["Result"], mix_ov.inputs["A"])

    # World-space lower dust & rust drip breakup so vibrant panels still read 100% weathered!
    sep_w = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Position"], sep_w.inputs["Vector"])
    d_mr = nt.nodes.new("ShaderNodeMapRange")
    d_mr.inputs["From Min"].default_value = 0.05
    d_mr.inputs["From Max"].default_value = 1.65
    d_mr.inputs["To Min"].default_value = dust_fac
    d_mr.inputs["To Max"].default_value = 0.0
    nt.links.new(sep_w.outputs["Z"], d_mr.inputs["Value"])

    # Scratched edge wear / vertical rain grime
    mp_st = nt.nodes.new("ShaderNodeMapping")
    mp_st.inputs["Scale"].default_value = (2.6, 2.6, 0.35)
    nt.links.new(geom.outputs["Position"], mp_st.inputs["Vector"])
    n_st = nt.nodes.new("ShaderNodeTexNoise")
    n_st.inputs["Scale"].default_value = 3.2
    n_st.inputs["Detail"].default_value = 8.0
    n_st.inputs["Roughness"].default_value = 0.72
    nt.links.new(mp_st.outputs["Vector"], n_st.inputs["Vector"])
    st_mr = nt.nodes.new("ShaderNodeMapRange")
    st_mr.inputs["From Min"].default_value = 0.36
    st_mr.inputs["From Max"].default_value = 0.78
    st_mr.inputs["To Min"].default_value = 0.68
    st_mr.inputs["To Max"].default_value = 1.04
    nt.links.new(n_st.outputs["Fac"], st_mr.inputs["Value"])

    mul_st = nt.nodes.new("ShaderNodeMix")
    mul_st.data_type = "RGBA"
    mul_st.blend_type = "MULTIPLY"
    mul_st.inputs["Factor"].default_value = 0.62
    nt.links.new(mix_ov.outputs["Result"], mul_st.inputs["A"])
    nt.links.new(st_mr.outputs["Result"], mul_st.inputs["B"])

    mix_d = nt.nodes.new("ShaderNodeMix")
    mix_d.data_type = "RGBA"
    mix_d.inputs["B"].default_value = (0.34, 0.25, 0.16, 1.0)
    nt.links.new(d_mr.outputs["Result"], mix_d.inputs["Factor"])
    nt.links.new(mul_st.outputs["Result"], mix_d.inputs["A"])

    if ao_out is not None:
        mix_ao = nt.nodes.new("ShaderNodeMix")
        mix_ao.data_type = "RGBA"
        mix_ao.blend_type = "MULTIPLY"
        mix_ao.inputs["Factor"].default_value = 0.65
        nt.links.new(mix_d.outputs["Result"], mix_ao.inputs["A"])
        nt.links.new(ao_out, mix_ao.inputs["B"])
        nt.links.new(mix_ao.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        nt.links.new(mix_d.outputs["Result"], bsdf.inputs["Base Color"])

    rm = nt.nodes.new("ShaderNodeMapRange")
    rm.inputs["From Min"].default_value = 0.0
    rm.inputs["From Max"].default_value = 1.0
    rm.inputs["To Min"].default_value = r_min
    rm.inputs["To Max"].default_value = 0.94
    nt.links.new(rough_out, rm.inputs["Value"])
    nt.links.new(rm.outputs["Result"], bsdf.inputs["Roughness"])

    if metal_out is not None:
        mm = nt.nodes.new("ShaderNodeMath")
        mm.operation = "MULTIPLY"
        mm.inputs[1].default_value = metal_ov * 1.35
        nt.links.new(metal_out, mm.inputs[0])
        nt.links.new(mm.outputs["Value"], bsdf.inputs["Metallic"])
    else:
        bsdf.inputs["Metallic"].default_value = metal_ov
    bsdf.inputs["Specular IOR Level"].default_value = 0.42

    norm = _tex("normal", "Non-Color")
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 1.05
    nt.links.new(norm.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    _T76_MATS[key] = mat
    return mat


T74_KEYS = set(t74.T74_PALETTE.keys())


def _warped_sheet_v(name: str, coll, parent, width: float, height: float, mat_key: str,
                    loc=(0, 0, 0), rot=(0, 0, 0), horizontal: bool = False,
                    profile: str = "sinusoid", rib_depth: float = 0.032, rib_pitch: float = 0.145,
                    bow: float = 0.014, corner_curl: float = 0.018, rng=None,
                    bisect_planes: list[tuple[Vector, Vector, bool]] | None = None):
    """Warped corrugated sheet supporting T76 vibrant mats AND razor-clean plane bisection!"""
    r = rng or random.Random(5)
    nu = max(14, int(round((height if horizontal else width) / 0.045)))
    nu = min(nu, 56)
    nv = 8
    span_u = height if horizontal else width
    span_v = width if horizontal else height
    ribs = max(1.0, span_u / rib_pitch)
    curls = [(r.random() - 0.5) * corner_curl * 2.0 for _ in range(4)]
    phase = r.random() * math.tau
    thick = 0.008

    def _rib_y(tu: float) -> float:
        if profile == "sinusoid":
            return math.sin(tu * ribs * math.tau) * rib_depth * 0.5
        elif profile == "box_rib":
            f = (tu * ribs) % 1.0
            if f < 0.22 or f > 0.86:
                return 0.0
            if f < 0.34:
                return ((f - 0.22) / 0.12) * rib_depth
            if f < 0.72:
                return rib_depth
            return ((0.86 - f) / 0.14) * rib_depth
        return 0.006 * math.sin(tu * math.pi * 3.0 + phase)

    def _pt(iu: int, iv: int, back: bool = False) -> Vector:
        tu, tv = iu / nu, iv / nv
        u, v = (tu - 0.5) * span_u, (tv - 0.5) * span_v
        c_bot = curls[0] * (1 - tu) + curls[1] * tu
        c_top = curls[2] * (1 - tu) + curls[3] * tu
        curl = (c_bot * (1 - tv) + c_top * tv) * max(abs(tu - 0.5) * 2, abs(tv - 0.5) * 2) ** 2
        belly = math.sin(tu * math.pi) * math.sin(tv * math.pi) * bow
        y = _rib_y(tu) + belly + curl - (thick if back else 0.0)
        return Vector((v, y, u)) if horizontal else Vector((u, y, v))

    bm = bmesh.new()
    fg = [[bm.verts.new(_pt(iu, iv, False)) for iu in range(nu + 1)] for iv in range(nv + 1)]
    bg = [[bm.verts.new(_pt(iu, iv, True)) for iu in range(nu + 1)] for iv in range(nv + 1)]
    for iv in range(nv):
        for iu in range(nu):
            bm.faces.new((fg[iv][iu], fg[iv][iu + 1], fg[iv + 1][iu + 1], fg[iv + 1][iu]))
            bm.faces.new((bg[iv][iu + 1], bg[iv][iu], bg[iv + 1][iu], bg[iv + 1][iu + 1]))
    for iu in range(nu):
        bm.faces.new((fg[nv][iu], fg[nv][iu + 1], bg[nv][iu + 1], bg[nv][iu]))
        bm.faces.new((bg[0][iu], bg[0][iu + 1], fg[0][iu + 1], fg[0][iu]))
    for iv in range(nv):
        bm.faces.new((bg[iv][0], fg[iv][0], fg[iv + 1][0], bg[iv + 1][0]))
        bm.faces.new((fg[iv][nu], bg[iv][nu], bg[iv + 1][nu], fg[iv + 1][nu]))

    # Transform to parent-local coordinates BEFORE bisecting so miter valley cuts are exact!
    if bisect_planes:
        xf = Matrix.Translation(Vector(loc)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=xf, verts=bm.verts)
        for p_co, p_no, clear_outer in bisect_planes:
            geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
            if not geom:
                break
            bmesh.ops.bisect_plane(
                bm, geom=geom, plane_co=p_co, plane_no=p_no,
                clear_outer=clear_outer, clear_inner=(not clear_outer),
            )
        if len(bm.verts) == 0:
            bm.free()
            return None
        finish_loc, finish_rot = (0, 0, 0), (0, 0, 0)
    else:
        finish_loc, finish_rot = loc, rot

    # The front skin sits at +Y, but the grid winding above points its normal at -Y.
    # Reverse the sheet faces once so the exterior normals face outward (also
    # corrects roof sheets after rotation and keeps the bisected cut faces consistent).
    if bm.faces:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
        bm.normal_update()
    return t75._finish_local(name, bm, get_mat(mat_key), parent, smooth=(profile == "sinusoid"),
                             loc=finish_loc, rot=finish_rot)


def _steel_stair_run(name: str, coll, parent, p_bot: Vector, p_top: Vector, width: float = 0.88,
                     rail_mat: str = "T74_CorTen_Char", both_rails: bool = True) -> None:
    """Reference-accurate tight-hugging diagonal steel open-tread stair with tubular handrails."""
    bm_st = bmesh.new()
    bm_tr = bmesh.new()
    bm_rl = bmesh.new()
    d = p_top - p_bot
    horiz = Vector((d.x, d.y, 0.0))
    if horiz.length < 0.05:
        bm_st.free(); bm_tr.free(); bm_rl.free()
        return
    perp = Vector((-horiz.y, horiz.x, 0.0)).normalized()
    drop = abs(d.z)
    steps = max(4, int(round(drop / 0.22)))
    for side in (-1.0, 1.0):
        off = perp * (side * width * 0.5)
        t74._beam_between(bm_st, p_bot + off, p_top + off, 0.048, 0.14)
        if both_rails or side > 0:
            for frac in (0.0, 0.33, 0.67, 1.0):
                pt = p_bot.lerp(p_top, frac) + off
                t74._cyl(bm_rl, 0.018, 0.96, pt + Vector((0, 0, 0.48)), segs=8)
            t74._beam_between(bm_rl, p_bot + off + Vector((0, 0, 0.94)), p_top + off + Vector((0, 0, 0.94)), 0.036, 0.036)
            t74._beam_between(bm_rl, p_bot + off + Vector((0, 0, 0.48)), p_top + off + Vector((0, 0, 0.48)), 0.026, 0.026)

    yaw = math.atan2(horiz.y, horiz.x)
    for k in range(steps):
        frac = (k + 0.5) / steps
        pt = p_bot.lerp(p_top, frac)
        t74._box(bm_tr, (0.24, width + 0.04, 0.034), pt + Vector((0, 0, 0.02)), rot=(0, 0, yaw), bevel=0.004)
    t75._finish_local(f"{name}_Stringers", bm_st, get_mat("T74_CorTen_Char"), parent)
    t75._finish_local(f"{name}_Treads", bm_tr, get_mat("T74_CorTen_Dark"), parent)
    t75._finish_local(f"{name}_Rails", bm_rl, get_mat(rail_mat), parent)


def _tubular_rail(name: str, coll, parent, p0: Vector, p1: Vector, z: float,
                  height: float = 0.98, mat_key: str = "T76_SafetyYellow") -> None:
    bm = bmesh.new()
    length = (p1 - p0).length
    n_p = max(2, int(round(length / 1.15)) + 1)
    for i in range(n_p):
        pt = p0.lerp(p1, i / (n_p - 1))
        t74._cyl(bm, 0.020, height, (pt.x, pt.y, z + height * 0.5), segs=8)
    for hz in (0.14, height * 0.52, height):
        t74._beam_between(bm, Vector((p0.x, p0.y, z + hz)), Vector((p1.x, p1.y, z + hz)), 0.034, 0.034)
    t75._finish_local(name, bm, get_mat(mat_key), parent)


def _flush_steel_door(name: str, coll, parent, origin: Vector, yaw: float,
                      w: float = 0.94, h: float = 2.04, mat_key: str = "T76_MintPatina") -> None:
    """Heavy riveted industrial steel door flush to frame (matching RobHawkins / 2Rust / Fallout 4)."""
    root = bpy.data.objects.new(name, None)
    root.parent = parent
    root.location = origin
    root.rotation_euler = (0, 0, yaw)
    coll.objects.link(root)

    bm_f = bmesh.new()
    bm_d = bmesh.new()
    # Outer steel channel jamb
    t74._box(bm_f, (0.075, 0.14, h + 0.08), (-w * 0.5, 0.02, h * 0.5))
    t74._box(bm_f, (0.075, 0.14, h + 0.08), (w * 0.5, 0.02, h * 0.5))
    t74._box(bm_f, (w + 0.15, 0.16, 0.08), (0.0, 0.02, h + 0.02))
    # Ribbed armor plate door + bolts + heavy lever handle
    t74._box(bm_d, (w - 0.04, 0.052, h - 0.02), (0.0, 0.015, h * 0.5), bevel=0.006)
    t74._box(bm_d, (w - 0.14, 0.025, 0.14), (0.0, 0.048, h * 0.16))
    t74._box(bm_d, (w - 0.14, 0.025, 0.14), (0.0, 0.048, h * 0.84))
    for rx in (-w * 0.38, w * 0.38):
        for rz in (0.16, 0.52, 0.96, 1.44, 1.82):
            t74._cyl(bm_f, 0.012, 0.022, (rx, 0.055, rz), rot=(math.pi * 0.5, 0, 0), segs=6)
    # Recessed small grated viewport window
    t74._box(bm_f, (0.42, 0.04, 0.28), (0.0, 0.048, 1.54))
    t74._box(bm_f, (0.16, 0.05, 0.032), (w * 0.32, 0.068, 1.02))
    t75._finish_local(f"{name}_Frame", bm_f, get_mat("T74_CorTen_Char"), root)
    t75._finish_local(f"{name}_Leaf", bm_d, get_mat(mat_key), root)


# ==============================================================================
# 1. FULL CORRUGATED SHACK (ZERO EXTERIOR TIMBER — WOOD FRAME STRICTLY INSIDE!)
# ==============================================================================
def build_full_corrugated_shack(name: str = "FullCorrugated_T76", loc=(0, 0, 0), rot_z: float = 0.0, seed: int = 501):
    rng = random.Random(seed)
    root, coll = t75._new_collection_root(name, loc=loc, rot_z=rot_z)
    w, d, h = 4.90, 3.80, 2.75
    z0 = 0.18

    # Low timber sleeper skids + dark rock base (just like 7d00679f / RobHawkins)
    bm_sk = bmesh.new()
    for sx in (-2.25, -0.75, 0.75, 2.25):
        t74._box(bm_sk, (0.20, d + 0.16, 0.18), (sx, 0.0, 0.09), bevel=0.008)
    # INTERIOR wood framing strictly INSIDE the metal shell (visible through doorway/window!)
    for ix in (-2.36, -0.80, 0.80, 2.36):
        for iy in (-1.82, 1.82):
            t74._box(bm_sk, (0.10, 0.10, h), (ix, iy, z0 + h * 0.5))
    t74._box(bm_sk, (w - 0.12, d - 0.12, 0.04), (0.0, 0.0, z0 + 0.02))
    t75._finish_local(f"{name}_InternalFrame", bm_sk, t75.get_axis_timber_mat("dark_post", "v"), root)

    # 100% continuous corrugated exterior wrapping ALL 4 walls (NO outside wood posts or girts!)
    def _corr_wall(wname, length, height, origin, yaw, openings, mk_choices):
        wm = Euler((0, 0, yaw), "XYZ").to_matrix()
        def _tw(u, v, z):
            return origin + wm @ Vector((u, v, z))
        # Build clean sheet strips across openings
        xs = [-length * 0.5 + i * (length / 5.0) for i in range(6)]
        for i in range(5):
            u0, u1 = xs[i], xs[i + 1]
            spans = [(0.0, height)]
            for ou0, ou1, oz0, oz1 in openings:
                if min(u1, ou1) - max(u0, ou0) > 0.08:
                    nxt = []
                    for s0, s1 in spans:
                        if s1 <= oz0 or s0 >= oz1:
                            nxt.append((s0, s1))
                        else:
                            if s0 < oz0: nxt.append((s0, oz0))
                            if s1 > oz1: nxt.append((oz1, s1))
                    spans = nxt
            for j, (s0, s1) in enumerate(spans):
                if s1 - s0 < 0.14:
                    continue
                cu, cz = (u0 + u1) * 0.5, (s0 + s1) * 0.5
                _warped_sheet_v(
                    f"{wname}_S{i}_{j}", coll, root,
                    width=(u1 - u0) + 0.08, height=(s1 - s0) + 0.04,
                    mat_key=rng.choice(mk_choices),
                    loc=_tw(cu, 0.015 + (i % 2) * 0.016, cz),
                    rot=((rng.random() - 0.5) * 0.01, (rng.random() - 0.5) * 0.012, yaw),
                    horizontal=False, profile="sinusoid", rib_depth=0.036, rib_pitch=0.135,
                    bow=0.010, corner_curl=0.014, rng=rng,
                )

    pal_fc = ["T76_TangerineRust", "T74_CorTen_Dark", "T76_SlateBlue", "T74_GalvBleach", "T76_MustardOchre"]
    _corr_wall(f"{name}_F", w, h, Vector((0, d * 0.5, z0)), 0.0, [(-1.35, -0.40, 0.0, 2.04), (0.65, 1.85, 1.05, 1.88)], pal_fc)
    _corr_wall(f"{name}_B", w, h, Vector((0, -d * 0.5, z0)), math.pi, [(-1.10, 0.20, 1.15, 1.90)], pal_fc)
    _corr_wall(f"{name}_L", d, h, Vector((-w * 0.5, 0, z0)), math.pi * 0.5, [(-0.55, 0.55, 1.10, 1.85)], pal_fc)
    _corr_wall(f"{name}_R", d, h, Vector((w * 0.5, 0, z0)), -math.pi * 0.5, [], pal_fc)

    # Folded galvanized metal corner trim angles wrapping all 4 edges cleanly!
    bm_tr = bmesh.new()
    for cx in (-w * 0.5, w * 0.5):
        for cy in (-d * 0.5, d * 0.5):
            t74._box(bm_tr, (0.14, 0.14, h + 0.04), (cx, cy, z0 + h * 0.5))
    t75._finish_local(f"{name}_CornerCaps", bm_tr, get_mat("T74_CorTen_Char"), root)

    # Bolted crooked scrap-metal armor patches (RobHawkins signature cobalt/mint/ochre plates!)
    bm_p1 = bmesh.new(); t74._box(bm_p1, (0.86, 0.024, 0.68), (0.10, d * 0.5 + 0.068, z0 + 1.52), rot=(0, 0.24, 0))
    t75._finish_local(f"{name}_PatchCobalt", bm_p1, get_mat("T76_CobaltPatch"), root)
    bm_p2 = bmesh.new(); t74._box(bm_p2, (0.72, 0.024, 0.56), (0.48, d * 0.5 + 0.088, z0 + 1.12), rot=(0, -0.32, 0))
    t75._finish_local(f"{name}_PatchMustard", bm_p2, get_mat("T76_MustardOchre"), root)
    bm_p3 = bmesh.new(); t74._box(bm_p3, (0.98, 0.024, 0.72), (-w * 0.5 - 0.065, 0.92, z0 + 0.96), rot=(0.14, 0, math.pi * 0.5))
    t75._finish_local(f"{name}_PatchCrimson", bm_p3, get_mat("T76_IsoCrimson"), root)

    _flush_steel_door(f"{name}_BlastDoor", coll, root, Vector((-0.88, d * 0.5 + 0.03, z0)), 0.0, mat_key="T76_MintPatina")
    t74._build_shack_window(f"{name}_FW", coll, root, Vector((1.25, d * 0.5 + 0.02, z0 + 1.46)), 0.0, 1.20, 0.83, "mesh", rng)
    t74._build_shack_window(f"{name}_BW", coll, root, Vector((0.45, -d * 0.5 - 0.02, z0 + 1.52)), math.pi, 1.30, 0.75, "barred_glass", rng)
    t74._build_shack_window(f"{name}_LW", coll, root, Vector((-w * 0.5 - 0.02, 0.0, z0 + 1.48)), math.pi * 0.5, 1.10, 0.75, "barred_glass", rng)

    # Low-pitch overhanging corrugated roof (tangerine rust + slate blue patch rectangles!)
    slope = math.radians(6.5)
    t74._build_roof_assembly(f"{name}_Roof", coll, root, Vector((0.0, 0.0, z0 + h + 0.08)),
                             width=w + 0.15, depth=d + 0.15, slope_rad=slope, rng=rng,
                             overhang_f=0.45, overhang_b=0.42, n_sheets=8)
    for k, (px, py, mk) in enumerate([(-1.2, -0.5, "T76_SlateBlue"), (1.1, 0.6, "T76_TangerineRust")]):
        _warped_sheet_v(f"{name}_RoofPatch{k}", coll, root, 1.15, 0.95, mk,
                        loc=(px, py, z0 + h + 0.24 + py * math.tan(slope)),
                        rot=(math.pi * 0.5 + slope, 0, 0.08 * (k - 0.5)), rib_depth=0.012, profile="flat", rng=rng)

    # Reference-faithful side-hugging exterior steel stair climbing up the RIGHT wall to a corner rooftop deck!
    lx0, lx1, ly0, ly1 = w * 0.5 - 1.35, w * 0.5 + 0.35, -0.65, d * 0.5 + 0.15
    lz = z0 + h + 0.16
    bm_ld = bmesh.new()
    t74._box(bm_ld, (lx1 - lx0, ly1 - ly0, 0.08), ((lx0 + lx1) * 0.5, (ly0 + ly1) * 0.5, lz), bevel=0.005)
    t74._box(bm_ld, (0.09, 0.09, lz), (lx1 - 0.08, ly0 + 0.12, lz * 0.5))
    t74._box(bm_ld, (0.09, 0.09, lz), (lx1 - 0.08, ly1 - 0.12, lz * 0.5))
    t75._finish_local(f"{name}_RoofLanding", bm_ld, t75.get_axis_timber_mat("silvered", "h"), root)
    _tubular_rail(f"{name}_LRail1", coll, root, Vector((lx0, ly1, 0)), Vector((lx1, ly1, 0)), lz + 0.04, 0.92, "T76_SafetyYellow")
    _tubular_rail(f"{name}_LRail2", coll, root, Vector((lx0, ly0, 0)), Vector((lx0, ly1, 0)), lz + 0.04, 0.92, "T76_SafetyYellow")
    _steel_stair_run(f"{name}_SideStair", coll, root,
                     Vector((w * 0.5 + 0.55, -2.55, 0.0)),
                     Vector((w * 0.5 + 0.55, ly0 + 0.02, lz)), width=0.86, rail_mat="T76_SafetyYellow")
    return root, coll


# ==============================================================================
# 2. ISO 20ft SHIPPING CONTAINER BUILDER (for single + staggered stack tower!)
# ==============================================================================
def build_iso_container(name: str, coll, parent, loc=(0, 0, 0), rot_z: float = 0.0,
                        length: float = 6.06, width: float = 2.44, height: float = 2.59,
                        color_key: str = "T76_IsoCyan", has_side_door: bool = True,
                        has_window: bool = True, add_skids: bool = False) -> bpy.types.Object:
    """Authentic ribbed ISO shipping container w/ corner castings, rails, cargo doors & cam-locks."""
    root = bpy.data.objects.new(name, None)
    root.parent = parent
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    coll.objects.link(root)
    z0 = 0.14 if add_skids else 0.0

    bm_sk = bmesh.new()
    if add_skids:
        for sx in (-length * 0.42, 0.0, length * 0.42):
            t74._box(bm_sk, (0.28, width + 0.10, 0.14), (sx, 0.0, 0.07), bevel=0.01)
    if len(bm_sk.verts) > 0:
        t75._finish_local(f"{name}_Skids", bm_sk, get_simple_pbr("T76_ConcSkid", (0.17, 0.14, 0.11), rough=0.96, bump_strength=0.5, bump_scale=22), root)
    else:
        bm_sk.free()

    # Heavy corner posts, top/bottom structural box rails, and ISO corner castings!
    bm_fr = bmesh.new()
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            px, py = sx * (length * 0.5 - 0.07), sy * (width * 0.5 - 0.07)
            t74._box(bm_fr, (0.14, 0.14, height), (px, py, z0 + height * 0.5), bevel=0.006)
            for cz in (z0 + 0.07, z0 + height - 0.07):
                t74._box(bm_fr, (0.175, 0.175, 0.155), (px, py, cz), bevel=0.008)
    for sy in (-1.0, 1.0):
        py = sy * (width * 0.5 - 0.06)
        t74._box(bm_fr, (length, 0.13, 0.16), (0.0, py, z0 + 0.08), bevel=0.005)
        t74._box(bm_fr, (length, 0.13, 0.13), (0.0, py, z0 + height - 0.065), bevel=0.005)
    for sx in (-1.0, 1.0):
        px = sx * (length * 0.5 - 0.06)
        t74._box(bm_fr, (0.13, width, 0.16), (px, 0.0, z0 + 0.08), bevel=0.005)
        t74._box(bm_fr, (0.13, width, 0.13), (px, 0.0, z0 + height - 0.065), bevel=0.005)
    t75._finish_local(f"{name}_Frame", bm_fr, get_mat(color_key), root)

    # Authentic deep trapezoidal box-rib corrugated steel panels on sides, back end, & roof!
    for sy, yaw in ((width * 0.5 - 0.06, 0.0), (-width * 0.5 + 0.06, math.pi)):
        # Optionally leave crisp side door / window cutouts on the front wall
        if sy > 0 and (has_side_door or has_window):
            segs = [(-length * 0.5 + 0.12, length * 0.5 - 0.12)]
            ops = []
            if has_side_door: ops.append((1.15, 2.08, 0.08, 2.12))
            if has_window: ops.append((-1.80, -0.55, 0.96, 1.82))
            for ou0, ou1, oz0, oz1 in ops:
                _warped_sheet_v(f"{name}_WallPatch_{int(ou0*10)}", coll, root,
                                ou1 - ou0, oz0 - 0.12, color_key,
                                loc=((ou0 + ou1) * 0.5, sy, z0 + 0.12 + (oz0 - 0.12) * 0.5),
                                rot=(0, 0, yaw), profile="box_rib", rib_depth=0.048, rib_pitch=0.28, bow=0.0, corner_curl=0.0)
                if height - oz1 > 0.22:
                    _warped_sheet_v(f"{name}_WallHdr_{int(ou0*10)}", coll, root,
                                    ou1 - ou0, height - 0.12 - oz1, color_key,
                                    loc=((ou0 + ou1) * 0.5, sy, z0 + oz1 + (height - 0.12 - oz1) * 0.5),
                                    rot=(0, 0, yaw), profile="box_rib", rib_depth=0.048, rib_pitch=0.28, bow=0.0, corner_curl=0.0)
            cuts = sorted([(-length * 0.5 + 0.12, -length * 0.5 + 0.12)] + [(o[0], o[1]) for o in ops] + [(length * 0.5 - 0.12, length * 0.5 - 0.12)])
            for idx in range(len(cuts) - 1):
                a, b = cuts[idx][1], cuts[idx + 1][0]
                if b - a > 0.12:
                    _warped_sheet_v(f"{name}_FS_{idx}", coll, root, b - a, height - 0.24, color_key,
                                    loc=((a + b) * 0.5, sy, z0 + height * 0.5),
                                    rot=(0, 0, yaw), profile="box_rib", rib_depth=0.048, rib_pitch=0.28, bow=0.0, corner_curl=0.0)
        else:
            _warped_sheet_v(f"{name}_Side_{int(sy*10)}", coll, root, length - 0.24, height - 0.24, color_key,
                            loc=(0.0, sy, z0 + height * 0.5), rot=(0, 0, yaw),
                            profile="box_rib", rib_depth=0.048, rib_pitch=0.28, bow=0.0, corner_curl=0.0)

    # Roof & closed left end
    _warped_sheet_v(f"{name}_Roof", coll, root, length - 0.18, width - 0.18, color_key,
                    loc=(0.0, 0.0, z0 + height - 0.05), rot=(math.pi * 0.5, 0, 0),
                    profile="box_rib", rib_depth=0.036, rib_pitch=0.28, bow=0.0, corner_curl=0.0)
    _warped_sheet_v(f"{name}_EndL", coll, root, width - 0.24, height - 0.24, color_key,
                    loc=(-length * 0.5 + 0.06, 0.0, z0 + height * 0.5), rot=(0, 0, math.pi * 0.5),
                    profile="box_rib", rib_depth=0.048, rib_pitch=0.26, bow=0.0, corner_curl=0.0)

    # Right end: double ISO cargo doors with 4 vertical galvanized cam-lock bars!
    _warped_sheet_v(f"{name}_CargoDoor", coll, root, width - 0.24, height - 0.24, color_key,
                    loc=(length * 0.5 - 0.06, 0.0, z0 + height * 0.5), rot=(0, 0, -math.pi * 0.5),
                    profile="box_rib", rib_depth=0.040, rib_pitch=0.26, bow=0.0, corner_curl=0.0)
    bm_bars = bmesh.new()
    ex = length * 0.5 - 0.01
    t74._box(bm_bars, (0.04, 0.03, height - 0.22), (ex, 0.0, z0 + height * 0.5))
    for by in (-0.82, -0.32, 0.32, 0.82):
        t74._cyl(bm_bars, 0.018, height - 0.26, (ex + 0.035, by, z0 + height * 0.5), segs=6)
        t74._box(bm_bars, (0.06, 0.14, 0.036), (ex + 0.055, by + 0.07, z0 + 1.05))
    t75._finish_local(f"{name}_CargoBars", bm_bars, get_mat("T74_GalvBleach"), root)

    if has_side_door:
        _flush_steel_door(f"{name}_SideDoor", coll, root, Vector((1.62, width * 0.5 + 0.02, z0 + 0.08)), 0.0,
                          w=0.90, h=2.02, mat_key="T74_GalvBleach")
    if has_window:
        t74._build_shack_window(f"{name}_SideWin", coll, root, Vector((-1.18, width * 0.5 + 0.02, z0 + 1.39)), 0.0,
                                1.25, 0.86, "barred_glass", random.Random(33))
    return root


def build_single_container_house(name: str = "ContainerSingle_T76", loc=(0, 0, 0), rot_z: float = 0.0):
    root, coll = t75._new_collection_root(name, loc=loc, rot_z=rot_z)
    build_iso_container(f"{name}_ISO", coll, root, color_key="T76_IsoCyan", add_skids=True)
    # Rooftop lookout deck planks + perimeter yellow tubular rail + diagonal side steel stair (matching 93937783!)
    z_r = 2.74
    bm_d = bmesh.new()
    t74._box(bm_d, (3.20, 2.38, 0.06), (1.35, 0.0, z_r + 0.03), bevel=0.005)
    t75._finish_local(f"{name}_RoofDeck", bm_d, t75.get_axis_timber_mat("silvered", "h"), root)
    _tubular_rail(f"{name}_RR1", coll, root, Vector((-0.25, 1.16, 0)), Vector((2.95, 1.16, 0)), z_r + 0.05, 0.94, "T76_SafetyYellow")
    _tubular_rail(f"{name}_RR2", coll, root, Vector((-0.25, -1.16, 0)), Vector((2.95, -1.16, 0)), z_r + 0.05, 0.94, "T76_SafetyYellow")
    _tubular_rail(f"{name}_RR3", coll, root, Vector((2.95, -1.16, 0)), Vector((2.95, 1.16, 0)), z_r + 0.05, 0.94, "T76_SafetyYellow")
    _steel_stair_run(f"{name}_RoofStair", coll, root,
                     Vector((-2.60, 1.72, 0.0)),
                     Vector((-0.35, 1.72, z_r + 0.03)), width=0.82, rail_mat="T76_SafetyYellow")
    return root, coll


def build_container_stack_tower(name: str = "ContainerStack_T76", loc=(0, 0, 0), rot_z: float = 0.0):
    """3-tier staggered vibrant ISO container tower w/ cantilevered catwalks & fire-escape stairs (b2ecea7a!)."""
    root, coll = t75._new_collection_root(name, loc=loc, rot_z=rot_z)
    h = 2.59
    build_iso_container(f"{name}_L1_Teal", coll, root, loc=(0.0, 0.0, 0.0), length=6.06, color_key="T76_IsoTeal",
                        has_side_door=True, has_window=False)
    build_iso_container(f"{name}_L2_Crimson", coll, root, loc=(0.95, 0.25, h), length=6.06, color_key="T76_IsoCrimson",
                        has_side_door=True, has_window=True)
    build_iso_container(f"{name}_L3_Orange", coll, root, loc=(-0.55, -0.08, h * 2.0), length=5.10, color_key="T76_TangerineRust",
                        has_side_door=True, has_window=True)

    # Cantilevered front steel grating catwalk decks + guardrails + side-hugging zigzag fire-escape stairs!
    bm_cw = bmesh.new()
    # L2 catwalk (x: -2.1..4.0, y: 1.48..2.38, z: h)
    t74._box(bm_cw, (6.10, 0.96, 0.08), (0.95, 1.92, h - 0.04))
    # L3 catwalk (x: -3.1..2.0, y: 1.15..2.05, z: 2*h)
    t74._box(bm_cw, (5.10, 0.96, 0.08), (-0.55, 1.58, h * 2.0 - 0.04))
    # Rooftop parapet steel framing (z: 3*h)
    t74._box(bm_cw, (5.10, 2.44, 0.06), (-0.55, -0.08, h * 3.0 + 0.03))
    t75._finish_local(f"{name}_Catwalks", bm_cw, get_mat("T74_CorTen_Dark"), root)

    _tubular_rail(f"{name}_L2Rail", coll, root, Vector((-2.08, 2.38, 0)), Vector((3.98, 2.38, 0)), h, 0.98, "T76_SafetyYellow")
    _tubular_rail(f"{name}_L3Rail", coll, root, Vector((-3.08, 2.04, 0)), Vector((1.98, 2.04, 0)), h * 2.0, 0.98, "T76_SafetyYellow")
    _tubular_rail(f"{name}_TopF", coll, root, Vector((-3.08, 1.12, 0)), Vector((1.98, 1.12, 0)), h * 3.0 + 0.06, 1.05, "T74_CorTen_Char")
    _tubular_rail(f"{name}_TopB", coll, root, Vector((-3.08, -1.28, 0)), Vector((1.98, -1.28, 0)), h * 3.0 + 0.06, 1.05, "T74_CorTen_Char")
    _tubular_rail(f"{name}_TopL", coll, root, Vector((-3.08, -1.28, 0)), Vector((-3.08, 1.12, 0)), h * 3.0 + 0.06, 1.05, "T74_CorTen_Char")
    _tubular_rail(f"{name}_TopR", coll, root, Vector((1.98, -1.28, 0)), Vector((1.98, 1.12, 0)), h * 3.0 + 0.06, 1.05, "T74_CorTen_Char")

    # Side-hugging zigzag steel fire-escape stairs linking ground -> L2 -> L3!
    _steel_stair_run(f"{name}_Stair1", coll, root, Vector((-3.45, 2.05, 0.0)), Vector((-1.40, 2.05, h)), width=0.84, rail_mat="T74_CorTen_Char")
    _steel_stair_run(f"{name}_Stair2", coll, root, Vector((3.45, 1.92, h)), Vector((1.40, 1.92, h * 2.0)), width=0.84, rail_mat="T74_CorTen_Char")
    return root, coll


# ==============================================================================
# 3. 2-STOREY CANTILEVERED SHACK (Fallout 4 / 6a67d455 style!)
# ==============================================================================
def build_cantilever_two_storey(name: str = "CantileverTwoStorey_T76", loc=(0, 0, 0), rot_z: float = 0.0, seed: int = 601):
    rng = random.Random(seed)
    root, coll = t75._new_collection_root(name, loc=loc, rot_z=rot_z)
    z0 = 0.14
    h1, h2 = 2.68, 2.48

    # Ground shop bay (X: -2.4..+2.4, Y: -1.7..+1.5)
    bm_b = bmesh.new()
    t74._box(bm_b, (4.96, 3.36, 0.16), (0.0, -0.10, 0.08), bevel=0.01)
    # Four plumb timber supports drop from the cantilevered upper front edge to grade.
    # Keep them vertical (rather than diagonal knee braces) and let them meet the upper floor.
    support_top = z0 + h1 + 0.06
    for kx in (-2.25, -0.75, 0.75, 2.25):
        t74._box(bm_b, (0.18, 0.18, support_top), (kx, 2.52, support_top * 0.5), bevel=0.010)
    # Side landing support posts (X: +2.4..+3.85, Y: -1.2..+1.65)
    for px in (3.78,):
        for py in (-1.10, 1.55):
            t74._box(bm_b, (0.14, 0.14, z0 + h1), (px, py, (z0 + h1) * 0.5), bevel=0.006)
    t74._box(bm_b, (1.58, 2.86, 0.12), (3.12, 0.22, z0 + h1 - 0.04))
    t75._finish_local(f"{name}_FrameSupports", bm_b, t75.get_axis_timber_mat("weathered", "v"), root)

    # Lower bay walls (mix of cobalt, burnt orange, dark timber, flush steel door, mesh window!)
    def _vwall(wname, width, height, origin, yaw, openings, pool):
        t74._wall_patchwork(wname, coll, root, width, height, origin, yaw, openings=openings, rng=rng, split_x=3, split_z=2)
    _vwall(f"{name}_G_F", 4.80, h1, Vector((0, 1.50, z0)), 0.0, [(-1.85, -0.35, 0.95, 2.02), (1.05, 1.98, 0.0, 2.04)], VIBRANT_WALL_POOL)
    t74._build_shack_window(f"{name}_G_Mesh", coll, root, Vector((-1.10, 1.50, z0 + 1.48)), 0.0, 1.50, 1.07, "mesh", rng)
    _flush_steel_door(f"{name}_G_Door", coll, root, Vector((1.52, 1.53, z0)), 0.0, mat_key="T76_SlateBlue")
    _vwall(f"{name}_G_B", 4.80, h1, Vector((0, -1.70, z0)), math.pi, [], VIBRANT_WALL_POOL)
    _vwall(f"{name}_G_L", 3.20, h1, Vector((-2.40, -0.10, z0)), math.pi * 0.5, [], VIBRANT_WALL_POOL)
    _vwall(f"{name}_G_R", 3.20, h1, Vector((2.40, -0.10, z0)), -math.pi * 0.5, [], VIBRANT_WALL_POOL)

    # Upper cantilevered box jutting +1.15m forward (Y: -1.65..+2.65)!
    z2 = z0 + h1
    _vwall(f"{name}_U_F", 4.80, h2, Vector((0, 2.65, z2)), 0.0, [(-1.75, 0.25, 0.96, 1.86)], VIBRANT_WALL_POOL)
    t74._build_shack_window(f"{name}_U_Win", coll, root, Vector((-0.75, 2.65, z2 + 1.41)), 0.0, 2.00, 0.90, "barred_glass", rng)
    _vwall(f"{name}_U_B", 4.80, h2, Vector((0, -1.65, z2)), math.pi, [(-0.8, 0.8, 0.98, 1.84)], VIBRANT_WALL_POOL)
    t74._build_shack_window(f"{name}_U_BW", coll, root, Vector((0.0, -1.65, z2 + 1.41)), math.pi, 1.60, 0.86, "mesh", rng)
    _vwall(f"{name}_U_L", 4.30, h2, Vector((-2.40, 0.50, z2)), math.pi * 0.5, [], VIBRANT_WALL_POOL)
    _vwall(f"{name}_U_R", 4.30, h2, Vector((2.40, 0.50, z2)), -math.pi * 0.5, [(-0.55, 0.40, 0.0, 2.04)], VIBRANT_WALL_POOL)
    _flush_steel_door(f"{name}_U_Door", coll, root, Vector((2.43, 0.57, z2)), -math.pi * 0.5, mat_key="T76_TangerineRust")

    # Vibrant corrugated accent patches slapped over front face for unmistakable Fallout pop
    bm_pf = bmesh.new()
    t74._box(bm_pf, (2.30, 0.03, 0.86), (-1.10, 1.56, z0 + 0.48))
    t75._finish_local(f"{name}_ShopApron", bm_pf, get_mat("T76_IsoTeal"), root)
    bm_pu = bmesh.new()
    t74._box(bm_pu, (1.65, 0.03, 2.25), (1.45, 2.71, z2 + 1.15))
    t75._finish_local(f"{name}_UpperAccent", bm_pu, get_mat("T76_IsoCrimson"), root)

    # Low staggered corrugated roof capping cantilevered 2nd storey
    t74._build_roof_assembly(f"{name}_Roof", coll, root, Vector((0.0, 0.50, z2 + h2 + 0.08)),
                             width=5.10, depth=4.55, slope_rad=math.radians(9.0), rng=rng,
                             overhang_f=0.55, overhang_b=0.40, n_sheets=8)

    # Safety-yellow tubular guardrail wrapping the upper side landing deck + side-hugging diagonal stair!
    _tubular_rail(f"{name}_UR1", coll, root, Vector((2.42, 1.62, 0)), Vector((3.86, 1.62, 0)), z2 + 0.02, 0.96, "T76_SafetyYellow")
    _tubular_rail(f"{name}_UR2", coll, root, Vector((3.86, -1.16, 0)), Vector((3.86, 1.62, 0)), z2 + 0.02, 0.96, "T76_SafetyYellow")
    _steel_stair_run(f"{name}_SideStair", coll, root,
                     Vector((3.22, -3.55, 0.0)),
                     Vector((3.22, -1.15, z2 + 0.02)), width=0.92, rail_mat="T76_SafetyYellow")
    return root, coll


# ==============================================================================
# 4. L-SHAPED VIBRANT SHACK WITH RAZOR-CUT 45 deg MITERED '^' GABLE ROOF VALLEY!
# ==============================================================================
def build_lshape_clean_valley(name: str = "LShapeCleanValley_T76", loc=(0, 0, 0), rot_z: float = 0.0, seed: int = 701):
    """True miter-cut L-shaped '^' roof intersection via exact bmesh.ops.bisect_plane!"""
    rng = random.Random(seed)
    root, coll = t75._new_collection_root(name, loc=loc, rot_z=rot_z)
    z0 = 0.22
    h_wall = 2.45
    span = 3.20
    half_s = span * 0.5
    pitch_deg = 22.0
    pitch = math.radians(pitch_deg)
    rise = half_s * math.tan(pitch)

    # Bar A (X: -3.2..+3.0, Y: -1.6..+1.6, ridge at Y=0)
    # Wing B (X: -0.2..+3.0, Y: 0.0..+4.4, ridge at X=+1.4)
    # EXACT 45 deg miter plane through (1.40, 0.00, 0.00) with normal (1, 1, 0):
    p_co = Vector((1.40, 0.00, 0.00))
    p_no = Vector((1.0, 1.0, 0.0)).normalized()

    # Low sleeper foundation skids matching 7d00679f
    bm_sk = bmesh.new()
    for sx in (-2.9, -1.4, 0.0, 1.4, 2.8):
        t74._box(bm_sk, (0.20, 3.40, 0.22), (sx, 0.0, 0.11), bevel=0.008)
    for sy in (1.7, 3.0, 4.2):
        t74._box(bm_sk, (3.40, 0.20, 0.22), (1.40, sy, 0.11), bevel=0.008)
    t75._finish_local(f"{name}_Sleepers", bm_sk, t75.get_axis_timber_mat("dark_post", "h"), root)

    # Walls with vibrant corrugated panels!
    def _w(wname, wlen, origin, yaw, ops):
        wm = Euler((0, 0, yaw), "XYZ").to_matrix()
        n = max(2, int(round(wlen / 1.4)))
        dw = wlen / n
        for i in range(n):
            u0, u1 = -wlen * 0.5 + i * dw, -wlen * 0.5 + (i + 1) * dw
            spans = [(0.0, h_wall)]
            for ou0, ou1, oz0, oz1 in ops:
                if min(u1, ou1) - max(u0, ou0) > 0.08:
                    nxt = []
                    for s0, s1 in spans:
                        if s1 <= oz0 or s0 >= oz1: nxt.append((s0, s1))
                        else:
                            if s0 < oz0: nxt.append((s0, oz0))
                            if s1 > oz1: nxt.append((oz1, s1))
                    spans = nxt
            for j, (s0, s1) in enumerate(spans):
                if s1 - s0 < 0.15: continue
                _warped_sheet_v(f"{wname}_{i}_{j}", coll, root,
                                (u1 - u0) + 0.06, (s1 - s0) + 0.04,
                                rng.choice(("T76_ForestGreen", "T76_MustardOchre", "T76_IsoCyan", "T76_TangerineRust", "T74_GalvBleach")),
                                loc=origin + wm @ Vector(((u0 + u1) * 0.5, 0.014 * (i % 2), (s0 + s1) * 0.5)),
                                rot=(0, 0, yaw), profile="sinusoid", rib_depth=0.032, rib_pitch=0.14,
                                bow=0.008, corner_curl=0.012, rng=rng)

    _w(f"{name}_ABack", 6.20, Vector((-0.10, -1.60, z0)), math.pi, [(-0.8, 0.4, 0.96, 1.78)])
    t74._build_shack_window(f"{name}_ABW", coll, root, Vector((0.10, -1.60, z0 + 1.37)), math.pi, 1.20, 0.82, "barred_glass", rng)
    _w(f"{name}_ALeft", 3.20, Vector((-3.20, 0.00, z0)), math.pi * 0.5, [(-0.5, 0.5, 0.96, 1.76)])
    t74._build_shack_window(f"{name}_ALW", coll, root, Vector((-3.20, 0.00, z0 + 1.36)), math.pi * 0.5, 1.00, 0.80, "boarded", rng)
    _w(f"{name}_AFrontL", 3.00, Vector((-1.70, 1.60, z0)), 0.0, [(-0.5, 0.5, 0.0, 2.02)])
    _flush_steel_door(f"{name}_Door", coll, root, Vector((-1.70, 1.62, z0)), 0.0, mat_key="T76_BrickRedRoof")
    _w(f"{name}_BRight", 6.00, Vector((3.00, 1.40, z0)), -math.pi * 0.5, [(-1.8, -0.7, 0.96, 1.78), (0.8, 1.8, 0.96, 1.78)])
    t74._build_shack_window(f"{name}_BRW1", coll, root, Vector((3.00, 0.15, z0 + 1.37)), -math.pi * 0.5, 1.10, 0.82, "mesh", rng)
    t74._build_shack_window(f"{name}_BRW2", coll, root, Vector((3.00, 2.70, z0 + 1.37)), -math.pi * 0.5, 1.00, 0.82, "barred_glass", rng)
    _w(f"{name}_BLeft", 2.80, Vector((-0.20, 3.00, z0)), math.pi * 0.5, [(-0.5, 0.5, 0.96, 1.76)])
    t74._build_shack_window(f"{name}_BLW", coll, root, Vector((-0.20, 3.00, z0 + 1.36)), math.pi * 0.5, 1.00, 0.80, "barred_glass", rng)
    _w(f"{name}_BFront", 3.20, Vector((1.40, 4.40, z0)), 0.0, [(-0.48, 0.48, 0.0, 2.02)])
    _flush_steel_door(f"{name}_BDoor", coll, root, Vector((1.40, 4.42, z0)), 0.0, mat_key="T76_IsoCyan")

    # End gable triangles (A left x=-3.20, A east x=+3.00, B front y=+4.40 — inner corner needs NONE!)
    t75._build_gable_end_triangle(f"{name}_GableA", coll, root, Vector((-3.20, 0.00, z0 + h_wall)), span, pitch_deg, axis="x")
    t75._build_gable_end_triangle(f"{name}_GableA_E", coll, root, Vector((3.00, 0.00, z0 + h_wall)), span, pitch_deg, axis="x")
    t75._build_gable_end_triangle(f"{name}_GableB", coll, root, Vector((1.40, 4.40, z0 + h_wall)), span, pitch_deg, axis="y")

    # Corner vertical trim posts (seals every exterior seam cleanly!)
    bm_cp = bmesh.new()
    for cx, cy in [(-3.20, -1.60), (-3.20, 1.60), (-0.20, 1.60), (-0.20, 4.40), (3.00, 4.40), (3.00, -1.60)]:
        t74._box(bm_cp, (0.12, 0.12, h_wall + 0.04), (cx, cy, z0 + h_wall * 0.5))
    t75._finish_local(f"{name}_CornerPosts", bm_cp, t75.get_axis_timber_mat("dark_post", "v"), root)

    # ---- RAZOR-CUT MITERED L-SHAPED '^' GABLE ROOFS ----
    # Two trim planes meet at the ridge crossing (1.40, 0):
    #   VALLEY x + y = 1.40 (normal 1,1,0)  -> A-north vs B-west in the west overlap;
    #   HIP    x - y = 1.40 (normal 1,-1,0) -> A-north vs B-east in the east overlap.
    # Bisect convention: clear_outer=True clears the POSITIVE side of plane_no,
    # so keep-positive <=> clear_outer=False.
    z_eave = z0 + h_wall + 0.04
    ov_e = 0.44
    slope_len = (half_s + ov_e) / math.cos(pitch)
    hip_no = Vector((1.0, -1.0, 0.0)).normalized()
    VAL_KEEP_W = (p_co, p_no, True)     # A-north west group:  keep x + y <= 1.40
    VAL_KEEP_E = (p_co, p_no, False)    # B-west:              keep x + y >= 1.40
    HIP_KEEP_N = (p_co, hip_no, False)  # A-north east group:  keep x - y >= 1.40
    HIP_KEEP_S = (p_co, hip_no, True)   # B-east:              keep x - y <= 1.40

    def _a_sheet(tag, i, n, x0, span_x, side, planes):
        sx = x0 + (i + 0.5) * span_x
        cy = side * (half_s + ov_e) * 0.5
        cz = z_eave + rise - abs(cy) * math.tan(pitch) + 0.068 + (i % 2) * 0.014
        _warped_sheet_v(f"{name}_RA_{tag}_{i}", coll, root, span_x + 0.06, slope_len,
                        rng.choice(VIBRANT_ROOF_POOL),
                        loc=(sx, cy, cz), rot=(math.pi * 0.5 - side * pitch, 0, 0),
                        profile="sinusoid", rib_depth=0.032, rib_pitch=0.14, bow=0.008, corner_curl=0.008,
                        rng=rng, bisect_planes=planes)

    # North slope strips are aligned AT the crossing x=1.40 so the valley and hip
    # cuts each land on whole strips — no strip ever straddles both trim lines.
    x_w0, x_w1 = -3.65, 1.40
    n_w = max(1, int(math.ceil((x_w1 - x_w0) / 0.88)))
    for i in range(n_w):
        _a_sheet("FW", i, n_w, x_w0, (x_w1 - x_w0) / n_w, 1.0, [VAL_KEEP_W])
    x_e0, x_e1 = 1.40, 3.44
    n_e = max(1, int(math.ceil((x_e1 - x_e0) / 0.88)))
    for i in range(n_e):
        _a_sheet("FE", i, n_e, x_e0, (x_e1 - x_e0) / n_e, 1.0, [HIP_KEEP_N])
    # South slope faces away from wing B — no competition, full span, untouched.
    x_s0, x_s1 = -3.65, 3.44
    n_s = max(1, int(math.ceil((x_s1 - x_s0) / 0.88)))
    for i in range(n_s):
        _a_sheet("B", i, n_s, x_s0, (x_s1 - x_s0) / n_s, -1.0, None)

    # Wing B sheets: east slope trimmed by the hip, west slope by the valley.
    sw = 0.88
    n_b = int(math.ceil(6.95 / sw))
    for side in (1.0, -1.0):  # +1 faces +X, -1 faces -X
        planes = [HIP_KEEP_S] if side > 0 else [VAL_KEEP_E]
        for i in range(n_b):
            sy = -2.05 + (i + 0.5) * (6.95 / n_b)
            cx = 1.40 + side * (half_s + ov_e) * 0.5
            cz = z_eave + rise - abs(cx - 1.40) * math.tan(pitch) + 0.068 + (i % 2) * 0.014
            _warped_sheet_v(f"{name}_RB_{'R' if side>0 else 'L'}_{i}", coll, root,
                            (6.95 / n_b) + 0.06, slope_len, rng.choice(VIBRANT_ROOF_POOL),
                            loc=(cx, sy, cz), rot=(math.pi * 0.5 - side * pitch, 0.0, -math.pi * 0.5),
                            profile="sinusoid", rib_depth=0.032, rib_pitch=0.14, bow=0.008, corner_curl=0.008, rng=rng,
                            bisect_planes=planes)

    # Clean mitered ridge caps + crisp diagonal HIP cap + concave VALLEY flashing!
    bm_fl = bmesh.new()
    # Ridge A (x: -3.65..+1.40 at y=0) + continuation east of the crossing (x: 1.40..+3.44)
    for side in (1.0, -1.0):
        t74._box(bm_fl, (5.08, 0.24, 0.020), (-1.12, side * 0.11 * math.cos(pitch), z_eave + rise + 0.11 - 0.11 * math.sin(pitch)),
                 rot=(-side * pitch, 0, 0))
        t74._box(bm_fl, (2.04, 0.24, 0.020), (2.42, side * 0.11 * math.cos(pitch), z_eave + rise + 0.11 - 0.11 * math.sin(pitch)),
                 rot=(-side * pitch, 0, 0))
    # Ridge B (y: 0.00..+4.85 at x=1.40)
    for side in (1.0, -1.0):
        t74._box(bm_fl, (0.24, 4.88, 0.020), (1.40 + side * 0.11 * math.cos(pitch), 2.42, z_eave + rise + 0.11 - 0.11 * math.sin(pitch)),
                 rot=(0, side * pitch, 0))
    # Outer 45 deg HIP cap running NE to the eave corner & inner 45 deg VALLEY channel!
    apex = Vector((1.40, 0.00, z_eave + rise + 0.115))
    hip_end = Vector((1.40 + half_s + ov_e, +(half_s + ov_e), z_eave - ov_e * math.tan(pitch) + 0.10))
    val_end = Vector((1.40 - half_s - ov_e, +(half_s + ov_e), z_eave - ov_e * math.tan(pitch) + 0.055))
    t74._beam_between(bm_fl, apex, hip_end, 0.22, 0.032)
    t74._beam_between(bm_fl, apex - Vector((0, 0, 0.035)), val_end, 0.24, 0.028)
    t75._finish_local(f"{name}_Flashing", bm_fl, get_mat("T74_CorTen_Char"), root)
    return root, coll


def _render(fname: str) -> None:
    p = os.path.join(HERE, fname)
    bpy.context.scene.render.filepath = p
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {p}")


def main() -> None:
    mode = os.environ.get("SHACK_T76_MODE", "all").lower()

    if mode in ("lineup", "all"):
        _reset_t76_scene_caches()
        t74._setup_scene(samples=36, res_x=1680, res_y=860, sun_elev_deg=20.0, sun_rot_deg=128.0, exposure=-1.24)
        t75._tune_galv_roughness()
        t74._add_hardpan_ground(seed=201)
        build_container_stack_tower("C1_Stack", loc=(-16.0, -0.4, 0.0), rot_z=math.radians(8.0))
        build_single_container_house("C2_SingleISO", loc=(-7.8, 0.2, 0.0), rot_z=math.radians(-6.0))
        build_cantilever_two_storey("C3_Cantilever", loc=(0.2, 0.0, 0.0), rot_z=math.radians(-8.0), seed=601)
        build_full_corrugated_shack("C4_FullCorr", loc=(8.2, 0.4, 0.0), rot_z=math.radians(10.0), seed=501)
        build_lshape_clean_valley("C5_LValley", loc=(16.5, -0.4, 0.0), rot_z=math.radians(-14.0), seed=701)
        t74._aim_cam((0.5, 38.5, 6.4), (0.3, 0.2, 2.8), lens=28.0)
        _render("shack_t76_lineup.png")
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "shack_variants_t76.blend"))
        objs = list(bpy.data.objects)
        verts = sum(len(o.data.vertices) for o in objs if o.type == "MESH")
        faces = sum(len(o.data.polygons) for o in objs if o.type == "MESH")
        with open(os.path.join(HERE, "stats_t76.json"), "w") as f:
            json.dump({"variants": 5, "objects": len(objs), "verts": verts, "faces": faces}, f, indent=2)
        print(f"SAVED shack_variants_t76.blend objects={len(objs)} verts={verts} faces={faces}")

    if mode in ("containers", "all"):
        _reset_t76_scene_caches()
        t74._setup_scene(samples=40, res_x=1280, res_y=820, sun_elev_deg=19.5, sun_rot_deg=126.0, exposure=-1.24)
        t75._tune_galv_roughness()
        t74._add_hardpan_ground(seed=202)
        build_container_stack_tower("StackHero", loc=(-2.8, 0.0, 0.0), rot_z=math.radians(6.0))
        build_single_container_house("ISOHero", loc=(4.8, 1.2, 0.0), rot_z=math.radians(-14.0))
        t74._aim_cam((8.8, 18.2, 4.6), (0.8, 0.4, 3.6), lens=32.0)
        _render("shack_t76_containers.png")

    if mode in ("corrugated", "all"):
        _reset_t76_scene_caches()
        t74._setup_scene(samples=40, res_x=1280, res_y=820, sun_elev_deg=19.0, sun_rot_deg=124.0, exposure=-1.24)
        t75._tune_galv_roughness()
        t74._add_hardpan_ground(seed=203)
        build_full_corrugated_shack(seed=501)
        t74._aim_cam((9.2, 10.6, 2.7), (0.3, 0.0, 1.85), lens=36.0)
        _render("shack_t76_full_corrugated.png")

    if mode in ("cantilever", "all"):
        _reset_t76_scene_caches()
        t74._setup_scene(samples=40, res_x=1280, res_y=820, sun_elev_deg=19.5, sun_rot_deg=126.0, exposure=-1.24)
        t75._tune_galv_roughness()
        t74._add_hardpan_ground(seed=204)
        build_cantilever_two_storey(seed=601)
        t74._aim_cam((10.4, 12.2, 3.2), (0.4, 0.4, 2.55), lens=35.0)
        _render("shack_t76_cantilever.png")

    if mode in ("lvalley", "all"):
        _reset_t76_scene_caches()
        t74._setup_scene(samples=40, res_x=1280, res_y=800, sun_elev_deg=28.0, sun_rot_deg=134.0, exposure=-1.22)
        t75._tune_galv_roughness()
        t74._add_hardpan_ground(seed=205)
        build_lshape_clean_valley(seed=701)
        # Elevated 3/4 view straight down onto the mitered 45 deg L-roof valley seam!
        t74._aim_cam((-7.8, 10.8, 7.6), (0.35, 1.15, 2.45), lens=38.0)
        _render("shack_t76_lvalley.png")


if __name__ == "__main__":
    main()

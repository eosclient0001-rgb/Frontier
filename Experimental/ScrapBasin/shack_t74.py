"""T74 bare photorealistic Scrap Basin shack (zero props, real-reference construction).

Built directly from real weathered corrugated shack photography and UE5 modular
breakdowns:
  - Asymmetrical two-volume silhouette (main raised bay + lower stepped annex + upper loft bay)
  - Exposed rough-sawn structural timber skeleton: stilts, V-braces, cross-girts,
    notched stair stringers, rafters projecting beneath sagging eaves
  - Patchwork collage cladding: mixed VERTICAL & HORIZONTAL corrugated sheets
    (box-rib, sinusoid, flat seam), weathered timber plank patches, batten strips,
    bent/peeled corners, slight organic bow/warping & stepped overlaps
  - Desaturated UV-bleached 4K Quixel Megascans with Z-height desert dust grime
    and oxidized iron streaks (ZERO candy/toy saturation)
  - True hollow interior visible through a slightly ajar weathered plank door &
    cracked/barred windows (studs, joists, plank floor, rafters, dusty glass)
  - ZERO props (no shopfront, sign, counter, stools, awning, AC, dish, tank,
    chimney, clothesline, sofa, planter, drums, crates, or tyres).

Modes via SHACK_T74_MODE env var: hero | closeup | rear | elevation | all
"""

from __future__ import annotations

import os
import sys
import math
import json
import random
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from quixel_materials import QUIXEL_ROOT, QUIXEL_SETS, _load_image, get_wood_mat, get_simple_pbr

_T74_MATS: dict[str, bpy.types.Material] = {}

# Real-world sun-bleached, oxidized, dust-muted palette mapped strictly onto the 7 Drive 4K scans.
# (scan_key, hue, sat, val, tint_rgb, tint_fac, metal_ov, uv_scale)
T74_PALETTE: dict[str, tuple] = {
    "T74_GalvRust":       ("tdljebpl", 0.50, 0.88, 0.86, None, 0.0, 0.62, 0.58),
    "T74_GalvBleach":     ("tdljebpl", 0.50, 0.42, 1.06, (0.64, 0.60, 0.52), 0.35, 0.48, 0.64),
    "T74_GalvOxide":      ("tdljebpl", 0.49, 1.05, 0.72, (0.36, 0.20, 0.12), 0.38, 0.44, 0.55),
    "T74_CorTen_Dark":    ("ucglcbdn", 0.49, 0.92, 0.68, None, 0.0, 0.26, 0.82),
    "T74_CorTen_Sienna":  ("ucglcbdn", 0.51, 0.96, 0.82, (0.48, 0.24, 0.12), 0.28, 0.24, 0.78),
    "T74_CorTen_Char":    ("ucglcbdn", 0.50, 0.55, 0.42, (0.20, 0.13, 0.10), 0.35, 0.34, 0.88),
    "T74_TealFaded":      ("ucmlcizew", 0.50, 0.54, 0.74, (0.28, 0.38, 0.38), 0.36, 0.34, 0.84),
    "T74_SlateDust":      ("ucmlcizew", 0.52, 0.28, 0.80, (0.38, 0.42, 0.44), 0.48, 0.40, 0.88),
    "T74_OliveDead":      ("ucmlcizew", 0.28, 0.42, 0.70, (0.32, 0.34, 0.24), 0.45, 0.30, 0.82),
    "T74_RedOxidised":    ("ubynbe0dy", 0.50, 0.58, 0.66, (0.42, 0.20, 0.15), 0.36, 0.28, 0.82),
    "T74_ClayChalk":      ("ubynbe0dy", 0.50, 0.18, 1.02, (0.64, 0.58, 0.48), 0.56, 0.20, 0.86),
    "T74_OchreFaded":     ("ubynbe0dy", 0.60, 0.56, 0.82, (0.58, 0.44, 0.24), 0.45, 0.24, 0.84),
    "T74_MossBlister":    ("tj3rdiobw", 0.50, 0.52, 0.68, None, 0.0, 0.38, 0.88),
    "T74_KhakiRust":      ("tj3rdiobw", 0.44, 0.38, 0.78, (0.46, 0.40, 0.30), 0.42, 0.32, 0.92),
    "T74_PeelOxblood":    ("xhtnbhlg", 0.50, 0.54, 0.60, None, 0.0, 0.26, 0.92),
    "T74_PeelSlateBlue":  ("xhtnbhlg", 0.11, 0.42, 0.62, (0.24, 0.30, 0.38), 0.56, 0.28, 0.95),
    "T74_SeamGunmetal":   ("tlbmdexn", 0.50, 0.35, 0.76, None, 0.0, 0.78, 1.0),
    "T74_SeamZinc":       ("tlbmdexn", 0.50, 0.12, 1.75, (0.52, 0.52, 0.50), 0.50, 0.84, 1.0),
}

WALL_POOL_METAL = [
    "T74_GalvRust", "T74_GalvBleach", "T74_CorTen_Dark", "T74_CorTen_Sienna",
    "T74_TealFaded", "T74_SlateDust", "T74_OliveDead", "T74_RedOxidised",
    "T74_ClayChalk", "T74_OchreFaded", "T74_MossBlister", "T74_KhakiRust",
    "T74_PeelOxblood", "T74_PeelSlateBlue", "T74_SeamZinc", "T74_GalvOxide",
]
ROOF_POOL_METAL = [
    "T74_CorTen_Dark", "T74_CorTen_Char", "T74_GalvRust", "T74_GalvOxide",
    "T74_CorTen_Sienna", "T74_RedOxidised", "T74_SlateDust", "T74_SeamGunmetal",
]


def get_t74_mat(key: str) -> bpy.types.Material:
    """Real 4K Quixel material tuned for weathered realism + world-space dust splash grime."""
    if key in _T74_MATS and _T74_MATS[key].name in bpy.data.materials:
        return _T74_MATS[key]

    scan_key, h, s, v, tint_rgb, tint_fac, metal_ov, uv_sc = T74_PALETTE[key]
    cfg = QUIXEL_SETS[scan_key]
    folder = os.path.join(QUIXEL_ROOT, cfg["dir"])

    mat = bpy.data.materials.new(name=key)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Use world Position with per-object random offset so neighboring salvaged sheets NEVER repeat!
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    obj_info = nt.nodes.new("ShaderNodeObjectInfo")
    add_off = nt.nodes.new("ShaderNodeVectorMath")
    add_off.operation = "ADD"
    nt.links.new(geom.outputs["Position"], add_off.inputs[0])
    rand_comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(obj_info.outputs["Random"], rand_comb.inputs["X"])
    nt.links.new(obj_info.outputs["Random"], rand_comb.inputs["Z"])
    nt.links.new(rand_comb.outputs["Vector"], add_off.inputs[1])

    mp = nt.nodes.new("ShaderNodeMapping")
    sx, sy, sz = cfg["scale"]
    mp.inputs["Scale"].default_value = (sx * uv_sc, sy * uv_sc, sz * uv_sc)
    nt.links.new(add_off.outputs["Vector"], mp.inputs["Vector"])

    def _tex(fname: str, cs: str):
        n = nt.nodes.new("ShaderNodeTexImage")
        n.projection = "BOX"
        n.projection_blend = 0.22
        n.image = _load_image(os.path.join(folder, fname), cs)
        nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
        return n

    base_n = _tex(cfg["base"], "sRGB")
    norm_n = _tex(cfg["normal"], "Non-Color")
    if "orm" in cfg:
        orm_n = _tex(cfg["orm"], "Non-Color")
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(orm_n.outputs["Color"], sep.inputs["Color"])
        ao_out, rough_out, metal_out = sep.outputs["Red"], sep.outputs["Green"], sep.outputs["Blue"]
    else:
        ao_out = _tex(cfg["ao"], "Non-Color").outputs["Color"]
        rough_out = _tex(cfg["rough"], "Non-Color").outputs["Color"]
        metal_out = _tex(cfg["metal"], "Non-Color").outputs["Color"] if "metal" in cfg else None

    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    hsv.inputs["Hue"].default_value = h
    hsv.inputs["Saturation"].default_value = s
    hsv.inputs["Value"].default_value = v
    nt.links.new(base_n.outputs["Color"], hsv.inputs["Color"])
    col_out = hsv.outputs["Color"]

    if tint_rgb is not None and tint_fac > 0.0:
        rust_mask = nt.nodes.new("ShaderNodeMapRange")
        rust_mask.clamp = True
        rust_mask.inputs["From Min"].default_value = 0.40
        rust_mask.inputs["From Max"].default_value = 0.74
        rust_mask.inputs["To Min"].default_value = tint_fac
        rust_mask.inputs["To Max"].default_value = tint_fac * 0.16
        nt.links.new(rough_out, rust_mask.inputs["Value"])
        mt = nt.nodes.new("ShaderNodeMix")
        mt.data_type = "RGBA"
        mt.blend_type = "COLOR" if scan_key in ("tlbmdexn", "tdljebpl") else "MIX"
        mt.inputs["B"].default_value = (*tint_rgb, 1.0)
        nt.links.new(rust_mask.outputs["Result"], mt.inputs["Factor"])
        nt.links.new(col_out, mt.inputs["A"])
        col_out = mt.outputs["Result"]

    # World-space desert grime & water-streak weathering (breaks CG flatness completely!).
    sep_pos = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Position"], sep_pos.inputs["Vector"])
    # Vertical rain-drip noise stretched along Z
    drip_mp = nt.nodes.new("ShaderNodeMapping")
    drip_mp.inputs["Scale"].default_value = (2.6, 2.6, 0.35)
    nt.links.new(geom.outputs["Position"], drip_mp.inputs["Vector"])
    drip_n = nt.nodes.new("ShaderNodeTexNoise")
    drip_n.inputs["Scale"].default_value = 2.8
    drip_n.inputs["Detail"].default_value = 8.0
    drip_n.inputs["Roughness"].default_value = 0.72
    nt.links.new(drip_mp.outputs["Vector"], drip_n.inputs["Vector"])

    # Lower Z dust splash (0..2.2m blends warm desert ochre dust into crevices)
    z_dust = nt.nodes.new("ShaderNodeMapRange")
    z_dust.clamp = True
    z_dust.inputs["From Min"].default_value = 0.25
    z_dust.inputs["From Max"].default_value = 2.6
    z_dust.inputs["To Min"].default_value = 0.44
    z_dust.inputs["To Max"].default_value = 0.08
    nt.links.new(sep_pos.outputs["Z"], z_dust.inputs["Value"])
    dust_mix = nt.nodes.new("ShaderNodeMix")
    dust_mix.data_type = "RGBA"
    dust_mix.inputs["B"].default_value = (0.34, 0.24, 0.145, 1.0)
    nt.links.new(z_dust.outputs["Result"], dust_mix.inputs["Factor"])
    nt.links.new(col_out, dust_mix.inputs["A"])

    # Subtle vertical streak grime variation
    streak_mr = nt.nodes.new("ShaderNodeMapRange")
    streak_mr.clamp = True
    streak_mr.inputs["From Min"].default_value = 0.48
    streak_mr.inputs["From Max"].default_value = 0.78
    streak_mr.inputs["To Min"].default_value = 0.0
    streak_mr.inputs["To Max"].default_value = 0.36
    nt.links.new(drip_n.outputs["Fac"], streak_mr.inputs["Value"])
    streak_mix = nt.nodes.new("ShaderNodeMix")
    streak_mix.data_type = "RGBA"
    streak_mix.blend_type = "MULTIPLY"
    streak_mix.inputs["B"].default_value = (0.32, 0.21, 0.14, 1.0)
    nt.links.new(streak_mr.outputs["Result"], streak_mix.inputs["Factor"])
    nt.links.new(dust_mix.outputs["Result"], streak_mix.inputs["A"])

    # Per-sheet tonal randomness + scanned 4K AO multiply
    obj_val = nt.nodes.new("ShaderNodeMapRange")
    obj_val.inputs["To Min"].default_value = 0.72
    obj_val.inputs["To Max"].default_value = 1.12
    nt.links.new(obj_info.outputs["Random"], obj_val.inputs["Value"])
    hsv_obj = nt.nodes.new("ShaderNodeHueSaturation")
    nt.links.new(obj_val.outputs["Result"], hsv_obj.inputs["Value"])
    nt.links.new(streak_mix.outputs["Result"], hsv_obj.inputs["Color"])

    ao_mul = nt.nodes.new("ShaderNodeMix")
    ao_mul.data_type = "RGBA"
    ao_mul.blend_type = "MULTIPLY"
    ao_mul.inputs["Factor"].default_value = 0.68
    nt.links.new(hsv_obj.outputs["Color"], ao_mul.inputs["A"])
    nt.links.new(ao_out, ao_mul.inputs["B"])
    nt.links.new(ao_mul.outputs["Result"], bsdf.inputs["Base Color"])

    # Matte dusty roughness floor raised slightly so walls never look wet/plastic!
    rm = nt.nodes.new("ShaderNodeMapRange")
    rm.clamp = True
    rm.inputs["To Min"].default_value = 0.38
    rm.inputs["To Max"].default_value = 0.94
    nt.links.new(rough_out, rm.inputs["Value"])
    nt.links.new(rm.outputs["Result"], bsdf.inputs["Roughness"])

    if metal_out is not None and scan_key in ("tlbmdexn", "tdljebpl", "tj3rdiobw"):
        mm = nt.nodes.new("ShaderNodeMath")
        mm.operation = "MULTIPLY"
        mm.inputs[1].default_value = metal_ov
        nt.links.new(metal_out, mm.inputs[0])
        nt.links.new(mm.outputs["Value"], bsdf.inputs["Metallic"])
    else:
        mm = nt.nodes.new("ShaderNodeMapRange")
        mm.clamp = True
        mm.inputs["From Min"].default_value = 0.32
        mm.inputs["From Max"].default_value = 0.72
        mm.inputs["To Min"].default_value = min(0.75, metal_ov + 0.25)
        mm.inputs["To Max"].default_value = 0.04
        nt.links.new(rough_out, mm.inputs["Value"])
        nt.links.new(mm.outputs["Result"], bsdf.inputs["Metallic"])

    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = 1.45
    nt.links.new(norm_n.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    _T74_MATS[key] = mat
    return mat


def get_dusty_timber_mat(tone: str = "silvered") -> bpy.types.Material:
    key = f"T74_Timber_{tone}"
    if key in _T74_MATS and _T74_MATS[key].name in bpy.data.materials:
        return _T74_MATS[key]
    pal = {
        "silvered": ((0.27, 0.22, 0.17), (0.12, 0.095, 0.072)),
        "weathered": ((0.22, 0.15, 0.095), (0.09, 0.058, 0.036)),
        "dry_pine": ((0.33, 0.24, 0.155), (0.16, 0.11, 0.068)),
        "dark_post": ((0.14, 0.10, 0.070), (0.055, 0.038, 0.025)),
    }[tone]
    mat = bpy.data.materials.new(name=key)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Gritty sun-bleached desert timber: fibrous multi-scale noise + contrast streaks multiplied into albedo
    # (zero zebra/bark squiggles, zero smooth MDF flatness!)
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    info = nt.nodes.new("ShaderNodeObjectInfo")
    mp_v = nt.nodes.new("ShaderNodeMapping")
    mp_v.inputs["Scale"].default_value = (12.0, 12.0, 1.8)
    nt.links.new(geom.outputs["Position"], mp_v.inputs["Vector"])

    n_coarse = nt.nodes.new("ShaderNodeTexNoise")
    n_coarse.inputs["Scale"].default_value = 2.6
    n_coarse.inputs["Detail"].default_value = 12.0
    n_coarse.inputs["Roughness"].default_value = 0.74
    n_coarse.inputs["Distortion"].default_value = 0.22
    nt.links.new(mp_v.outputs["Vector"], n_coarse.inputs["Vector"])

    n_fine = nt.nodes.new("ShaderNodeTexNoise")
    n_fine.inputs["Scale"].default_value = 16.0
    n_fine.inputs["Detail"].default_value = 14.0
    n_fine.inputs["Roughness"].default_value = 0.80
    nt.links.new(mp_v.outputs["Vector"], n_fine.inputs["Vector"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*pal[1], 1.0)
    mix.inputs["B"].default_value = (*pal[0], 1.0)
    nt.links.new(n_coarse.outputs["Fac"], mix.inputs["Factor"])

    # Dark fibrous weather cracks & sun-grey grain lines via ColorRamp multiply
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.30
    ramp.color_ramp.elements[0].color = (0.34, 0.30, 0.27, 1.0)
    ramp.color_ramp.elements[1].position = 0.74
    ramp.color_ramp.elements[1].color = (1.0, 0.99, 0.96, 1.0)
    nt.links.new(n_fine.outputs["Fac"], ramp.inputs["Fac"])

    mul_grain = nt.nodes.new("ShaderNodeMix")
    mul_grain.data_type = "RGBA"
    mul_grain.blend_type = "MULTIPLY"
    mul_grain.inputs["Factor"].default_value = 0.72
    nt.links.new(mix.outputs["Result"], mul_grain.inputs["A"])
    nt.links.new(ramp.outputs["Color"], mul_grain.inputs["B"])

    # Macro dirt/water-stain blotching across large spans
    n_stain = nt.nodes.new("ShaderNodeTexNoise")
    n_stain.inputs["Scale"].default_value = 1.65
    n_stain.inputs["Detail"].default_value = 8.0
    n_stain.inputs["Roughness"].default_value = 0.65
    nt.links.new(geom.outputs["Position"], n_stain.inputs["Vector"])
    sr = nt.nodes.new("ShaderNodeMapRange")
    sr.inputs["From Min"].default_value = 0.28
    sr.inputs["From Max"].default_value = 0.72
    sr.inputs["To Min"].default_value = 0.58
    sr.inputs["To Max"].default_value = 1.08
    nt.links.new(n_stain.outputs["Fac"], sr.inputs["Value"])

    mul_stain = nt.nodes.new("ShaderNodeMix")
    mul_stain.data_type = "RGBA"
    mul_stain.blend_type = "MULTIPLY"
    mul_stain.inputs["Factor"].default_value = 0.68
    nt.links.new(mul_grain.outputs["Result"], mul_stain.inputs["A"])
    nt.links.new(sr.outputs["Result"], mul_stain.inputs["B"])

    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    vmr = nt.nodes.new("ShaderNodeMapRange")
    vmr.inputs["To Min"].default_value = 0.74
    vmr.inputs["To Max"].default_value = 1.12
    nt.links.new(info.outputs["Random"], vmr.inputs["Value"])
    nt.links.new(vmr.outputs["Result"], hsv.inputs["Value"])
    nt.links.new(mul_stain.outputs["Result"], hsv.inputs["Color"])
    nt.links.new(hsv.outputs["Color"], bsdf.inputs["Base Color"])

    rm = nt.nodes.new("ShaderNodeMapRange")
    rm.inputs["To Min"].default_value = 0.80
    rm.inputs["To Max"].default_value = 0.96
    nt.links.new(n_fine.outputs["Fac"], rm.inputs["Value"])
    nt.links.new(rm.outputs["Result"], bsdf.inputs["Roughness"])

    b1 = nt.nodes.new("ShaderNodeBump")
    b1.inputs["Strength"].default_value = 0.34
    b1.inputs["Distance"].default_value = 0.012
    nt.links.new(n_coarse.outputs["Fac"], b1.inputs["Height"])
    b2 = nt.nodes.new("ShaderNodeBump")
    b2.inputs["Strength"].default_value = 0.28
    b2.inputs["Distance"].default_value = 0.005
    nt.links.new(n_fine.outputs["Fac"], b2.inputs["Height"])
    nt.links.new(b1.outputs["Normal"], b2.inputs["Normal"])
    nt.links.new(b2.outputs["Normal"], bsdf.inputs["Normal"])

    _T74_MATS[key] = mat
    return mat


def get_hardpan_mat() -> bpy.types.Material:
    key = "T74_HardpanGround"
    if key in _T74_MATS:
        return _T74_MATS[key]
    mat = bpy.data.materials.new(name=key)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = 0.14
    n_macro.inputs["Detail"].default_value = 8.0
    n_macro.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], n_macro.inputs["Vector"])

    n_mid = nt.nodes.new("ShaderNodeTexNoise")
    n_mid.inputs["Scale"].default_value = 2.4
    n_mid.inputs["Detail"].default_value = 12.0
    n_mid.inputs["Roughness"].default_value = 0.78
    nt.links.new(tc.outputs["Object"], n_mid.inputs["Vector"])

    n_grit = nt.nodes.new("ShaderNodeTexVoronoi")
    n_grit.inputs["Scale"].default_value = 26.0
    nt.links.new(tc.outputs["Object"], n_grit.inputs["Vector"])

    mix1 = nt.nodes.new("ShaderNodeMix")
    mix1.data_type = "RGBA"
    mix1.inputs["A"].default_value = (0.20, 0.14, 0.088, 1.0)
    mix1.inputs["B"].default_value = (0.37, 0.27, 0.175, 1.0)
    nt.links.new(n_macro.outputs["Fac"], mix1.inputs["Factor"])

    mix2 = nt.nodes.new("ShaderNodeMix")
    mix2.data_type = "RGBA"
    mix2.inputs["B"].default_value = (0.14, 0.10, 0.068, 1.0)
    nt.links.new(n_mid.outputs["Fac"], mix2.inputs["Factor"])
    nt.links.new(mix1.outputs["Result"], mix2.inputs["A"])
    nt.links.new(mix2.outputs["Result"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.96

    b1 = nt.nodes.new("ShaderNodeBump")
    b1.inputs["Strength"].default_value = 0.42
    b1.inputs["Distance"].default_value = 0.04
    nt.links.new(n_mid.outputs["Fac"], b1.inputs["Height"])
    b2 = nt.nodes.new("ShaderNodeBump")
    b2.inputs["Strength"].default_value = 0.35
    b2.inputs["Distance"].default_value = 0.015
    nt.links.new(n_grit.outputs["Distance"], b2.inputs["Height"])
    nt.links.new(b1.outputs["Normal"], b2.inputs["Normal"])
    nt.links.new(b2.outputs["Normal"], bsdf.inputs["Normal"])

    _T74_MATS[key] = mat
    return mat


def _finish(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material,
            parent: bpy.types.Object, smooth: bool = False,
            loc=(0, 0, 0), rot=(0, 0, 0)) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth and len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    o = bpy.data.objects.new(name, mesh)
    o.parent = parent
    o.location = loc
    o.rotation_euler = rot
    o.data.materials.append(mat)
    parent.users_collection[0].objects.link(o)
    return o


def _box(bm: bmesh.types.BMesh, size, center=(0, 0, 0), rot=(0, 0, 0), bevel: float = 0.0) -> None:
    m = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    if bevel > 0.0:
        edges = list({e for v in ret["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)


def _beam_between(bm: bmesh.types.BMesh, p0: Vector, p1: Vector, w: float, d: float, bevel: float = 0.005) -> None:
    """Create a rough-sawn structural timber beam connecting exact 3D points p0 and p1."""
    vec = p1 - p0
    length = vec.length
    if length < 1e-4:
        return
    mid = (p0 + p1) * 0.5
    q = Vector((0, 0, 1)).rotation_difference(vec.normalized())
    m = Matrix.Translation(mid) @ q.to_matrix().to_4x4() @ Matrix.Diagonal((w, d, length, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    if bevel > 0.0:
        edges = list({e for v in ret["verts"] for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)


def _cyl(bm: bmesh.types.BMesh, r: float, depth: float, center=(0, 0, 0), rot=(0, 0, 0), segs: int = 8) -> None:
    m = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=r, depth=depth, matrix=m)


def _warped_corrugated_sheet(name: str, coll: bpy.types.Collection, parent: bpy.types.Object,
                             width: float, height: float, mat_key: str,
                             loc=(0, 0, 0), rot=(0, 0, 0),
                             horizontal: bool = False,
                             profile: str = "sinusoid",
                             rib_depth: float = 0.032,
                             rib_pitch: float = 0.14,
                             bow: float = 0.016,
                             corner_curl: float = 0.022,
                             rng: random.Random | None = None) -> bpy.types.Object:
    """Real bent/warped corrugated metal sheet with multi-row subdivisions & real thickness.

    Breaks sterile CG perfection via subtle belly bow, peeled-up corner curls,
    slightly ragged end jitter, and nail heads along timber girt lines.
    """
    r = rng or random.Random(1)
    # Build in local (u in [-w/2, w/2], v in [-h/2, h/2]), normal pointing +Y.
    span_u = height if horizontal else width
    span_v = width if horizontal else height
    ribs = max(3, int(round(span_u / rib_pitch)))
    nu = ribs * (6 if profile == "sinusoid" else 4)
    nv = max(5, int(round(span_v / 0.42)))
    thick = 0.010

    # Random corner lift signature so adjacent sheets step & curl differently!
    curls = [(r.random() - 0.32) * corner_curl for _ in range(4)]
    phase = r.random() * math.tau
    edge_warp = (r.random() - 0.5) * 0.018

    def _rib_y(t_u: float) -> float:
        if profile == "sinusoid":
            return (0.5 + 0.5 * math.sin(t_u * ribs * math.tau)) * rib_depth
        elif profile == "box_rib":
            f = (t_u * ribs) % 1.0
            if f < 0.25 or f > 0.85:
                return 0.0
            elif f < 0.36:
                return ((f - 0.25) / 0.11) * rib_depth
            elif f < 0.72:
                return rib_depth
            return ((0.85 - f) / 0.13) * rib_depth
        else:  # flat battered tin sheet
            return 0.008 * math.sin(t_u * math.pi * 3.0 + phase)

    def _pt(iu: int, iv: int, back: bool = False) -> Vector:
        tu = iu / nu
        tv = iv / nv
        u = (tu - 0.5) * span_u
        v = (tv - 0.5) * span_v
        # Bilinear corner curl + mid-sheet belly bow + slight ripple warp
        c_bot = curls[0] * (1 - tu) + curls[1] * tu
        c_top = curls[2] * (1 - tu) + curls[3] * tu
        curl = (c_bot * (1 - tv) + c_top * tv) * max(abs(tu - 0.5) * 2, abs(tv - 0.5) * 2) ** 2
        belly = math.sin(tu * math.pi) * math.sin(tv * math.pi) * bow
        ripple = edge_warp * math.sin(tv * math.pi * 2.0 + phase) * (tu - 0.5)
        y = _rib_y(tu) + belly + curl + ripple - (thick if back else 0.0)
        # Map back to (x, y, z) accounting for vertical vs horizontal corrugation!
        if horizontal:
            return Vector((v, y, u))
        return Vector((u, y, v))

    bm = bmesh.new()
    fgrid = [[bm.verts.new(_pt(iu, iv, False)) for iu in range(nu + 1)] for iv in range(nv + 1)]
    bgrid = [[bm.verts.new(_pt(iu, iv, True)) for iu in range(nu + 1)] for iv in range(nv + 1)]
    for iv in range(nv):
        for iu in range(nu):
            bm.faces.new((fgrid[iv][iu], fgrid[iv][iu + 1], fgrid[iv + 1][iu + 1], fgrid[iv + 1][iu]))
            bm.faces.new((bgrid[iv][iu + 1], bgrid[iv][iu], bgrid[iv + 1][iu], bgrid[iv + 1][iu + 1]))
    for iu in range(nu):
        bm.faces.new((fgrid[nv][iu], fgrid[nv][iu + 1], bgrid[nv][iu + 1], bgrid[nv][iu]))
        bm.faces.new((bgrid[0][iu], bgrid[0][iu + 1], fgrid[0][iu + 1], fgrid[0][iu]))
    for iv in range(nv):
        bm.faces.new((bgrid[iv][0], fgrid[iv][0], fgrid[iv + 1][0], bgrid[iv + 1][0]))
        bm.faces.new((fgrid[iv][nu], bgrid[iv][nu], bgrid[iv + 1][nu], fgrid[iv + 1][nu]))

    # The outer skin is built at +Y, while the legacy grid winding points at -Y.
    # Invert only the sheet shell here so later nail-head meshes keep their own normals.
    if bm.faces:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
        bm.normal_update()

    # Subtle rusted roofing nail heads along 2 fastener lines
    if width > 0.45 and height > 0.45:
        for frac_v in (0.14, 0.86):
            iv_n = int(round(frac_v * nv))
            step_u = max(4, nu // 5)
            for iu_n in range(2, nu - 1, step_u):
                p = _pt(iu_n, iv_n, False)
                _cyl(bm, 0.008, 0.012, (p.x, p.y + 0.004, p.z), rot=(math.pi * 0.5, 0, 0), segs=6)

    obj = _finish(name, bm, get_t74_mat(mat_key), parent, smooth=(profile == "sinusoid"), loc=loc, rot=rot)
    return obj


def _plank_patch(name: str, coll: bpy.types.Collection, parent: bpy.types.Object,
                 width: float, height: float, horizontal: bool,
                 loc=(0, 0, 0), rot=(0, 0, 0), tone: str = "silvered",
                 rng: random.Random | None = None) -> bpy.types.Object:
    """Rough salvaged wood boards with real gaps, warping & nail battens."""
    r = rng or random.Random(2)
    bm = bmesh.new()
    if horizontal:
        n = max(3, int(round(height / 0.16)))
        pw = height / n
        for i in range(n):
            pz = -height * 0.5 + (i + 0.5) * pw
            _box(bm, (width + (r.random() - 0.5) * 0.06, 0.026, pw - 0.012 - r.random() * 0.008),
                 ((r.random() - 0.5) * 0.02, (r.random() - 0.5) * 0.010, pz),
                 rot=(0, (r.random() - 0.5) * 0.025, (r.random() - 0.5) * 0.018), bevel=0.004)
    else:
        n = max(3, int(round(width / 0.16)))
        pw = width / n
        for i in range(n):
            px = -width * 0.5 + (i + 0.5) * pw
            _box(bm, (pw - 0.012 - r.random() * 0.008, 0.026, height + (r.random() - 0.5) * 0.06),
                 (px, (r.random() - 0.5) * 0.010, (r.random() - 0.5) * 0.02),
                 rot=((r.random() - 0.5) * 0.018, (r.random() - 0.5) * 0.025, 0), bevel=0.004)
    return _finish(name, bm, get_dusty_timber_mat(tone), parent, loc=loc, rot=rot)


def _wall_patchwork(prefix: str, coll: bpy.types.Collection, parent: bpy.types.Object,
                    width: float, height: float,
                    origin: Vector, normal_yaw: float,
                    openings: list[tuple[float, float, float, float]] | None = None,
                    rng: random.Random | None = None,
                    include_battens: bool = True,
                    split_x: int = 3, split_z: int = 2) -> None:
    """Populate one wall face with overlapping mismatched salvaged sheets around cutouts.

    Each cell gets independent orientation (vertical/horizontal corrugation or timber planks),
    real 4K Quixel weathered finish, crooked tilt, bow warp, corner curl & nailed wooden battens.
    openings: list of (u0, u1, z0, z1) in wall-local coords (u in [-w/2, w/2], z in [0, h]).
    """
    r = rng or random.Random(3)
    ops = openings or []
    w_rot = Euler((0, 0, normal_yaw), "XYZ").to_matrix()

    def _to_world(u: float, out_y: float, z: float) -> tuple[float, float, float]:
        p = origin + w_rot @ Vector((u, out_y, z))
        return (p.x, p.y, p.z)

    # Create irregular subdivision grid lines along u and z
    us = [-width * 0.5]
    for i in range(1, split_x):
        us.append(-width * 0.5 + (i / split_x) * width + (r.random() - 0.5) * 0.42)
    us.append(width * 0.5)
    zs = [0.0]
    for k in range(1, split_z):
        zs.append((k / split_z) * height + (r.random() - 0.5) * 0.36)
    zs.append(height)

    # Helper to test if a rectangle hits any opening
    def _clips_opening(u0, u1, z0, z1) -> bool:
        for ou0, ou1, oz0, oz1 in ops:
            if u1 > ou0 + 0.02 and u0 < ou1 - 0.02 and z1 > oz0 + 0.02 and z0 < oz1 - 0.02:
                return True
        return False

    # Build clean non-overlapping pieces around any openings by splitting horizontally at opening bounds
    all_cells = []
    for iz in range(len(zs) - 1):
        z0, z1 = zs[iz], zs[iz + 1]
        for ix in range(len(us) - 1):
            u0, u1 = us[ix], us[ix + 1]
            # Carve out any overlapping opening deterministically
            rects = [(u0, u1, z0, z1)]
            for ou0, ou1, oz0, oz1 in ops:
                nxt = []
                for ru0, ru1, rz0, rz1 in rects:
                    if ru1 <= ou0 or ru0 >= ou1 or rz1 <= oz0 or rz0 >= oz1:
                        nxt.append((ru0, ru1, rz0, rz1))
                        continue
                    if ru0 < ou0:
                        nxt.append((ru0, ou0, rz0, rz1))
                    if ru1 > ou1:
                        nxt.append((ou1, ru1, rz0, rz1))
                    iu0, iu1 = max(ru0, ou0), min(ru1, ou1)
                    if rz0 < oz0:
                        nxt.append((iu0, iu1, rz0, oz0))
                    if rz1 > oz1:
                        nxt.append((iu0, iu1, oz1, rz1))
                rects = nxt
            all_cells.extend(rects)

    bm_batten = bmesh.new()
    for idx, (ru0, ru1, rz0, rz1) in enumerate(all_cells):
        cw, ch = ru1 - ru0, rz1 - rz0
        if cw < 0.14 or ch < 0.14:
            continue
        # Slight overlap on non-opening seams creates crisp dark real shadow ledges!
        pad_l = 0.045 if ru0 > -width * 0.5 + 0.02 and not any(abs(ru0 - o[1]) < 0.05 for o in ops) else 0.0
        pad_r = 0.045 if ru1 < width * 0.5 - 0.02 and not any(abs(ru1 - o[0]) < 0.05 for o in ops) else 0.0
        pad_b = 0.040 if rz0 > 0.02 and not any(abs(rz0 - o[3]) < 0.05 for o in ops) else 0.0
        pad_t = 0.040 if rz1 < height - 0.02 and not any(abs(rz1 - o[2]) < 0.05 for o in ops) else 0.0
        pw = cw + pad_l + pad_r
        ph = ch + pad_b + pad_t
        cu = (ru0 - pad_l + ru1 + pad_r) * 0.5
        cz = (rz0 - pad_b + rz1 + pad_t) * 0.5
        layer_off = 0.014 + (idx % 3) * 0.018 + r.random() * 0.012
        tilt_y = (r.random() - 0.5) * 0.026

        if r.random() < 0.24:
            _plank_patch(f"{prefix}_Wood{idx}", coll, parent, pw, ph,
                         horizontal=(r.random() < 0.55),
                         loc=_to_world(cu, layer_off, cz),
                         rot=(0, tilt_y, normal_yaw),
                         tone=r.choice(("silvered", "weathered", "dry_pine")), rng=r)
        else:
            mk = r.choice(WALL_POOL_METAL)
            prof = r.choice(("sinusoid", "sinusoid", "box_rib", "flat"))
            horiz = r.random() < 0.38
            _warped_corrugated_sheet(
                f"{prefix}_Sheet{idx}", coll, parent, pw, ph, mk,
                loc=_to_world(cu, layer_off, cz),
                rot=((r.random() - 0.5) * 0.016, tilt_y, normal_yaw),
                horizontal=horiz, profile=prof,
                rib_depth=0.028 if prof != "flat" else 0.010,
                rib_pitch=r.choice((0.12, 0.14, 0.16)),
                bow=0.010 + r.random() * 0.016,
                corner_curl=0.018 + r.random() * 0.020, rng=r,
            )

    # Exposed weathered rough-sawn horizontal timber girts & diagonal wind-brace strapping across tin!
    if include_battens:
        for bz in (0.12, height * 0.48, height - 0.10):
            # Break girt across openings cleanly
            segs = [(-width * 0.5, width * 0.5)]
            for ou0, ou1, oz0, oz1 in ops:
                if oz0 - 0.08 < bz < oz1 + 0.08:
                    nxt = []
                    for s0, s1 in segs:
                        if s1 <= ou0 or s0 >= ou1:
                            nxt.append((s0, s1))
                        else:
                            if s0 < ou0:
                                nxt.append((s0, ou0))
                            if s1 > ou1:
                                nxt.append((ou1, s1))
                    segs = nxt
            for s0, s1 in segs:
                if s1 - s0 > 0.35:
                    _box(bm_batten, (s1 - s0, 0.042, 0.088),
                         ((s0 + s1) * 0.5, 0.072, bz), rot=(0, (r.random() - 0.5) * 0.012, 0), bevel=0.005)
        # Diagonal brace board along one solid side bay (signature UE5 / real shack detail!)
        if not ops and width > 2.2:
            sgn = -1 if r.random() < 0.5 else 1
            _beam_between(bm_batten,
                          Vector((sgn * width * 0.46, 0.076, 0.16)),
                          Vector((-sgn * width * 0.08, 0.076, height - 0.18)), 0.036, 0.11, bevel=0.004)
        # Timber trim lintels around every door & window opening
        for ou0, ou1, oz0, oz1 in ops:
            ow, oh = ou1 - ou0, oz1 - oz0
            cu, cz = (ou0 + ou1) * 0.5, (oz0 + oz1) * 0.5
            _box(bm_batten, (0.095, 0.22, oh + 0.08), (ou0 - 0.04, 0.00, cz), bevel=0.006)
            _box(bm_batten, (0.095, 0.22, oh + 0.08), (ou1 + 0.04, 0.00, cz), bevel=0.006)
            _box(bm_batten, (ow + 0.26, 0.24, 0.105), (cu, 0.02, oz1 + 0.05), bevel=0.006)
            if oz0 > 0.2:
                _box(bm_batten, (ow + 0.26, 0.28, 0.085), (cu, 0.06, oz0 - 0.035), bevel=0.006)

    if len(bm_batten.verts) > 0:
        _finish(f"{prefix}_Battens", bm_batten, get_dusty_timber_mat("weathered"), parent,
                loc=tuple(origin), rot=(0, 0, normal_yaw))
    else:
        bm_batten.free()


def _build_ajar_door(name: str, coll: bpy.types.Collection, parent: bpy.types.Object,
                     origin: Vector, yaw: float, width: float = 0.96, height: float = 2.08,
                     ajar_deg: float = 26.0, rng: random.Random | None = None) -> None:
    """Weathered plank door hung slightly ajar on forged rusty hinges revealing dark interior."""
    r = rng or random.Random(9)
    # Hinge pivot sits on left jamb edge looking at door
    hinge_local = Vector((-width * 0.5 + 0.02, -0.02, 0.0))
    wm = Euler((0, 0, yaw), "XYZ").to_matrix()
    pivot_w = origin + wm @ hinge_local
    d_root = bpy.data.objects.new(name, None)
    d_root.parent = parent
    d_root.location = pivot_w
    d_root.rotation_euler = (0, 0, yaw + math.radians(-ajar_deg))  # opens inward!
    coll.objects.link(d_root)

    bm_w = bmesh.new()
    bm_i = bmesh.new()
    n = 6
    pw = (width - 0.04) / n
    for i in range(n):
        px = (i + 0.5) * pw
        _box(bm_w, (pw - 0.007, 0.042, height + 0.02), (px, 0.0, height * 0.5 + 0.005), bevel=0.005)
    for lz in (0.34, 1.04, 1.76):
        _box(bm_w, (width - 0.06, 0.032, 0.125), (width * 0.5 - 0.02, 0.032, lz), bevel=0.004)
    _beam_between(bm_w, Vector((0.08, 0.032, 0.40)), Vector((width - 0.12, 0.032, 1.00)), 0.095, 0.028)
    _beam_between(bm_w, Vector((0.08, 0.032, 1.70)), Vector((width - 0.12, 0.032, 1.10)), 0.095, 0.028)
    # Forged rusty strap hinges + padlock hasp + bent steel pull
    for hz in (0.34, 1.76):
        _box(bm_i, (0.42, 0.016, 0.048), (0.20, 0.052, hz))
        _cyl(bm_i, 0.016, 0.095, (0.01, 0.048, hz), segs=8)
    _box(bm_i, (0.065, 0.055, 0.13), (width - 0.12, 0.055, 1.02))
    _finish(f"{name}_Planks", bm_w, get_dusty_timber_mat("dry_pine"), d_root)
    _finish(f"{name}_Hardware", bm_i, get_t74_mat("T74_CorTen_Char"), d_root)


def _build_shack_window(name: str, coll: bpy.types.Collection, parent: bpy.types.Object,
                        origin: Vector, yaw: float, w: float, h: float,
                        style: str = "barred_glass", rng: random.Random | None = None) -> None:
    """Realistic weathered shack window: timber mullions, rebar bars, cracked dusty glass or slats."""
    r = rng or random.Random(12)
    root = bpy.data.objects.new(name, None)
    root.parent = parent
    root.location = origin
    root.rotation_euler = (0, 0, yaw)
    coll.objects.link(root)

    bm_w = bmesh.new()
    bm_i = bmesh.new()
    bm_g = bmesh.new()
    hw, hh = w * 0.5, h * 0.5

    # Inner sash mullions (slightly offset forward in Y to avoid coplanar intersection dots)
    _box(bm_w, (0.044, 0.068, h - 0.04), (0, -0.015, 0))
    _box(bm_w, (w - 0.04, 0.068, 0.044), (0, -0.022, 0.06))
    # Clear dusty window glass (oversized slightly into sash so panes seat cleanly!)
    glass_panes = [(-hw * 0.5, hh * 0.52), (hw * 0.5, hh * 0.52), (-hw * 0.5, -hh * 0.45), (hw * 0.5, -hh * 0.45)]
    skip = r.randrange(4) if style == "barred_glass" else -1
    for idx, (px, pz) in enumerate(glass_panes):
        if idx == skip:
            continue
        _box(bm_g, (hw - 0.02, 0.006, hh - 0.04), (px, -0.036, pz))

    if style == "barred_glass":
        n = max(4, int(w / 0.16))
        for i in range(n):
            bx = -hw + 0.10 + i * ((w - 0.20) / max(1, n - 1))
            _cyl(bm_i, 0.011, h - 0.02, (bx, 0.055, 0), segs=6)
        for bz in (-hh * 0.42, hh * 0.42):
            _box(bm_i, (w - 0.02, 0.024, 0.028), (0, 0.055, bz))
    elif style == "boarded":
        for i, bz in enumerate((-hh * 0.55, -0.02, hh * 0.52)):
            _box(bm_w, (w + 0.22, 0.030, 0.145),
                 ((r.random() - 0.5) * 0.08, 0.08 + i * 0.006, bz),
                 rot=(0, (r.random() - 0.5) * 0.18, 0), bevel=0.004)
    elif style == "mesh":
        # Crossed steel wire-screen bars
        for i in range(6):
            bx = -hw + 0.08 + i * ((w - 0.16) / 5.0)
            _cyl(bm_i, 0.006, h - 0.04, (bx, 0.03, 0), segs=5)
        for k in range(4):
            bz = -hh + 0.08 + k * ((h - 0.16) / 3.0)
            _cyl(bm_i, 0.006, w - 0.04, (0, 0.03, bz), rot=(0, math.pi * 0.5, 0), segs=5)

    _finish(f"{name}_Wood", bm_w, get_dusty_timber_mat("silvered"), root)
    if len(bm_i.verts) > 0:
        _finish(f"{name}_Iron", bm_i, get_t74_mat("T74_CorTen_Char"), root)
    else:
        bm_i.free()
    if len(bm_g.verts) > 0:
        _finish(f"{name}_Glass", bm_g,
                get_simple_pbr("T74_DustyGlass", (0.14, 0.16, 0.15), rough=0.12, metal=0.06,
                               transmission=0.88, ior=1.51, bump_strength=0.05, bump_scale=28), root)
    else:
        bm_g.free()


def _build_roof_assembly(name: str, coll: bpy.types.Collection, parent: bpy.types.Object,
                         center: Vector, width: float, depth: float, slope_rad: float,
                         rng: random.Random, overhang_f: float = 0.52, overhang_b: float = 0.42,
                         n_sheets: int = 8) -> None:
    """Exposed timber rafters + purlins + sagging staggered corrugated roof sheets."""
    r = rng
    bm_t = bmesh.new()
    # Rafters sloping downward toward -Y (back) or +Y (front): positive slope_rad = higher in front (+Y)!
    total_d = depth + overhang_f + overhang_b
    y_mid = (overhang_f - overhang_b) * 0.5

    def _roof_z(ly: float) -> float:
        return ly * math.tan(slope_rad)

    n_rafters = max(5, int(width / 0.72) + 1)
    for i in range(n_rafters):
        rx = -width * 0.5 - 0.12 + (i / (n_rafters - 1)) * (width + 0.24)
        p0 = center + Vector((rx, -depth * 0.5 - overhang_b, _roof_z(-depth * 0.5 - overhang_b) - 0.08))
        p1 = center + Vector((rx, depth * 0.5 + overhang_f, _roof_z(depth * 0.5 + overhang_f) - 0.08))
        _beam_between(bm_t, p0, p1, 0.072, 0.145, bevel=0.005)
    # Cross purlins resting on top of rafters
    for frac in (0.08, 0.34, 0.62, 0.90):
        ly = -depth * 0.5 - overhang_b + frac * total_d
        _box(bm_t, (width + 0.55, 0.075, 0.055),
             (center.x, center.y + ly, center.z + _roof_z(ly) + 0.005), bevel=0.004)
    _finish(f"{name}_Rafters", bm_t, get_dusty_timber_mat("dark_post"), parent)

    # Staggered overlapping rusty corrugated roof sheets (varying lengths, bows, heights & colours!)
    sw = (width + 0.68) / n_sheets
    for i in range(n_sheets):
        sx = center.x - (width + 0.68) * 0.5 + (i + 0.5) * sw
        extra_f = (r.random() - 0.35) * 0.28
        extra_b = (r.random() - 0.40) * 0.22
        sd = total_d + extra_f + extra_b
        ly = y_mid + (extra_f - extra_b) * 0.5
        sag = -0.022 * math.sin((i / max(1, n_sheets - 1)) * math.pi)
        mk = r.choice(ROOF_POOL_METAL)
        prof = r.choice(("sinusoid", "sinusoid", "box_rib"))
        _warped_corrugated_sheet(
            f"{name}_Sheet{i}", coll, parent,
            width=sw + 0.09, height=sd, mat_key=mk,
            loc=(sx, center.y + ly, center.z + _roof_z(ly) + 0.062 + (i % 2) * 0.020 + sag),
            # Positive slope_rad tilts the sheet's +Z (now +Y) edge UP in Z to match rafters rising toward front!
            rot=(math.pi * 0.5 + slope_rad + (r.random() - 0.5) * 0.018,
                 (r.random() - 0.5) * 0.018, (r.random() - 0.5) * 0.016),
            horizontal=False, profile=prof, rib_depth=0.036, rib_pitch=0.145,
            bow=0.018 + r.random() * 0.020, corner_curl=0.022 + r.random() * 0.022, rng=r,
        )


def build_bare_shack(name: str = "BareShack_T74", seed: int = 314) -> tuple[bpy.types.Object, bpy.types.Collection]:
    """Assemble the asymmetrical, bare, prop-free photorealistic Scrap Basin shack."""
    rng = random.Random(seed)
    coll = bpy.data.collections.new("BareShackT74")
    bpy.context.scene.collection.children.link(coll)
    root = bpy.data.objects.new(name, None)
    coll.objects.link(root)

    bm_post = bmesh.new()
    bm_deck = bmesh.new()
    bm_conc = bmesh.new()
    bm_bolt = bmesh.new()

    lift = 1.65  # Ground-hugging dramatic stilt height matching real township / UE5 reference!
    # Main volume footprint: X in [-2.55, +1.85] (w=4.40), Y in [-2.10, +1.70] (d=3.80), deck projects to Y=+3.10
    # Annex stepped lower wing: X in [+1.85, +4.15] (w=2.30), Y in [-1.85, +1.35] (d=3.20)
    post_xs = (-2.48, -0.35, 1.82, 4.08)
    post_ys = (-2.02, 1.56, 2.96)

    for px in post_xs:
        for py in post_ys:
            if px > 2.5 and py > 2.0:
                continue  # porch deck wraps around main bay only
            top_z = lift - 0.14 if (px < 2.2 or py < 1.8) else lift - 0.14
            # Rough weathered stone/concrete footing pad sunk flush into dusty earth (NOT gleaming white cubes!)
            _box(bm_conc, (0.42, 0.42, 0.24), (px, py, 0.04), rot=(0, 0, rng.random() * 0.25), bevel=0.03)
            # Slightly leaning rough timber stilt post
            lean_x = (rng.random() - 0.5) * 0.08
            lean_y = (rng.random() - 0.5) * 0.08
            _beam_between(bm_post, Vector((px, py, 0.0)), Vector((px + lean_x, py + lean_y, top_z)), 0.19, 0.19, bevel=0.012)
            # Iron base fishplate bolts
            _box(bm_bolt, (0.24, 0.24, 0.055), (px, py, top_z - 0.26), bevel=0.004)
            # Classic Y / V diagonal knee braces matching UE5 & real stilt shacks!
            if px in (-2.48, 4.08):
                dir_x = 1.0 if px < 0 else -1.0
                _beam_between(bm_post, Vector((px, py, 0.58)), Vector((px + dir_x * 0.88, py, top_z - 0.04)), 0.095, 0.11, bevel=0.005)
            if py in (-2.02, 2.96) and px <= 2.2:
                dir_y = 1.0 if py < 0 else -1.0
                _beam_between(bm_post, Vector((px, py, 0.62)), Vector((px, py + dir_y * 0.86, top_z - 0.04)), 0.095, 0.11, bevel=0.005)

    # Double longitudinal bearer girders + joists across main & annex bays
    for py in (-2.02, -0.22, 1.56):
        _box(bm_post, (6.95, 0.11, 0.20), (0.80, py, lift - 0.12), bevel=0.006)
    _box(bm_post, (4.70, 0.11, 0.20), (-0.34, 2.96, lift - 0.12), bevel=0.006)
    for jx in range(-12, 21):
        px = jx * 0.36
        if px < -2.65 or px > 4.25:
            continue
        _box(bm_post, (0.068, 5.28 if px < 1.98 else 3.68, 0.13),
             (px, 0.45 if px < 1.98 else -0.24, lift + 0.015), bevel=0.004)

    # Spaced rough-sawn deck planks (real visible gaps & ragged board ends!)
    n_dp = 24
    for i in range(n_dp):
        py = -2.18 + i * 0.23
        if py > 3.12:
            break
        w_row = 4.66 if py > 1.55 else 7.05
        cx_row = -0.34 if py > 1.55 else 0.82
        _box(bm_deck, (w_row + (rng.random() - 0.5) * 0.14, 0.195, 0.044),
             (cx_row + (rng.random() - 0.5) * 0.05, py, lift + 0.102 + (rng.random() - 0.5) * 0.008),
             rot=(0, (rng.random() - 0.5) * 0.010, (rng.random() - 0.5) * 0.008), bevel=0.005)

    # Wide notched rough-timber front porch stairs leading up onto left-front deck
    sx_c = -1.25
    st_top_y, st_bot_y = 3.05, 4.78
    st_top_z, st_bot_z = lift + 0.08, 0.0
    for sgn in (-1, 1):
        _beam_between(bm_post, Vector((sx_c + sgn * 0.68, st_bot_y, st_bot_z)),
                      Vector((sx_c + sgn * 0.68, st_top_y, st_top_z)), 0.075, 0.22, bevel=0.006)
    steps = 6
    for k in range(steps):
        t = (k + 0.5) / steps
        _box(bm_deck, (1.44 + (rng.random() - 0.5) * 0.05, 0.27, 0.052),
             (sx_c, st_bot_y + (st_top_y - st_bot_y) * t, st_bot_z + (st_top_z - st_bot_z) * t + 0.025),
             rot=(0, (rng.random() - 0.5) * 0.014, 0), bevel=0.006)

    # Porch corner support posts (holding main roof overhang above front deck)
    h_main_f, h_main_b = 3.12, 2.52
    h_annex_f, h_annex_b = 2.48, 2.02
    z0 = lift + 0.12
    for px in (-2.48, 1.80):
        _beam_between(bm_post, Vector((px, 2.94, z0)), Vector((px, 2.94, z0 + h_main_f + 0.12)), 0.13, 0.13, bevel=0.007)
    # Corner structural studs for main bay + annex bay (clearly visible from inside ajar door & corners!)
    for cx, cy, ch in (
        (-2.48, -2.02, h_main_b), (-2.48, 1.56, h_main_f),
        (1.80, -2.02, h_main_b), (1.80, 1.56, h_main_f),
        (4.06, -1.80, h_annex_b), (4.06, 1.28, h_annex_f),
    ):
        _beam_between(bm_post, Vector((cx, cy, z0)), Vector((cx, cy, z0 + ch)), 0.13, 0.13, bevel=0.006)
    # Interior stud framing walls inside dark room behind ajar door (catches stray golden sunlight!)
    for ix in (-1.6, -0.4, 0.7):
        _beam_between(bm_post, Vector((ix, -1.94, z0)), Vector((ix, -1.94, z0 + h_main_b)), 0.07, 0.11)
    for iy in (-1.2, -0.3, 0.6):
        _beam_between(bm_post, Vector((-2.40, iy, z0)), Vector((-2.40, iy, z0 + h_main_b + 0.35)), 0.07, 0.11)
        _beam_between(bm_post, Vector((1.72, iy, z0)), Vector((1.72, iy, z0 + h_main_b + 0.35)), 0.07, 0.11)

    _finish(f"{name}_Structure", bm_post, get_dusty_timber_mat("weathered"), root)
    _finish(f"{name}_DeckPlanks", bm_deck, get_dusty_timber_mat("silvered"), root)
    _finish(f"{name}_Footings", bm_conc, get_simple_pbr("T74_FootingStone", (0.17, 0.14, 0.105), rough=0.96, bump_strength=0.55, bump_scale=22), root)
    _finish(f"{name}_Bolts", bm_bolt, get_t74_mat("T74_CorTen_Char"), root)

    # Interior dark backing dust floor + ceiling underside (keeps light leak realistic, not empty void!)
    bm_in = bmesh.new()
    _box(bm_in, (4.18, 3.45, 0.02), (-0.34, -0.22, z0 + 0.015))
    _finish(f"{name}_InnerFloor", bm_in, get_dusty_timber_mat("dark_post"), root)

    # ---- MAIN BAY WALLS (X: -2.48..1.80, w=4.28; Y: -2.02..1.56, d=3.58) ----
    # Front wall (+Y at y=1.56): ajar door (-1.22, w=0.96, h=2.08) + barred cracked window (+0.62, w=1.28, h=0.96)
    _wall_patchwork(f"{name}_MainFront", coll, root, 4.28, h_main_f,
                    Vector((-0.34, 1.56, z0)), 0.0,
                    openings=[(-1.36, -0.40, 0.0, 2.08), (0.32, 1.60, 0.96, 1.92)],
                    rng=rng, split_x=4, split_z=2)
    _build_ajar_door(f"{name}_FrontDoor", coll, root, Vector((-1.22, 1.56, z0)), 0.0,
                     width=0.96, height=2.08, ajar_deg=28.0, rng=rng)
    _build_shack_window(f"{name}_MainFrontWin", coll, root, Vector((0.62, 1.56, z0 + 1.44)), 0.0,
                        w=1.28, h=0.96, style="barred_glass", rng=rng)

    # Left wall (-X at x=-2.48): patched boarded window
    _wall_patchwork(f"{name}_MainLeft", coll, root, 3.58, h_main_b + 0.36,
                    Vector((-2.48, -0.23, z0)), math.pi * 0.5,
                    openings=[(-0.55, 0.65, 1.02, 1.88)],
                    rng=rng, split_x=3, split_z=2)
    _build_shack_window(f"{name}_MainLeftWin", coll, root, Vector((-2.48, -0.18, z0 + 1.45)), math.pi * 0.5,
                        w=1.20, h=0.86, style="boarded", rng=rng)

    # Back wall (-Y at y=-2.02): mesh vent window high up
    _wall_patchwork(f"{name}_MainBack", coll, root, 4.28, h_main_b,
                    Vector((-0.34, -2.02, z0)), math.pi,
                    openings=[(-0.95, 0.35, 1.24, 1.88)],
                    rng=rng, split_x=4, split_z=2)
    _build_shack_window(f"{name}_MainBackWin", coll, root, Vector((-0.04, -2.02, z0 + 1.56)), math.pi,
                        w=1.30, h=0.64, style="mesh", rng=rng)

    # Upper right gable wall above annex roof (x=1.80, visible above lower annex wing!)
    _wall_patchwork(f"{name}_MainRightUpper", coll, root, 3.58, h_main_b + 0.45,
                    Vector((1.80, -0.23, z0)), -math.pi * 0.5,
                    openings=[], rng=rng, split_x=3, split_z=2)

    # Sloped triangular timber infill wedges sealing side walls tightly up under pitched rafters!
    bm_gab = bmesh.new()
    for gx, y0, y1, zb, zf in (
        (-2.48, -2.02, 1.56, z0 + h_main_b, z0 + h_main_f + 0.08),
        (1.80,  -2.02, 1.56, z0 + h_main_b, z0 + h_main_f + 0.08),
        (4.06,  -1.80, 1.28, z0 + h_annex_b, z0 + h_annex_f + 0.05),
    ):
        n_b = 14
        dy = (y1 - y0) / n_b
        for i in range(n_b):
            t = (i + 0.5) / n_b
            yc = y0 + (i + 0.5) * dy
            zt = zb + (zf - zb) * t
            z_base = zb - 0.14
            if zt > z_base + 0.04:
                _box(bm_gab, (0.044, dy - 0.008, zt - z_base), (gx, yc, (z_base + zt) * 0.5), bevel=0.004)
    _finish(f"{name}_GableWedges", bm_gab, get_dusty_timber_mat("weathered"), root)

    # Simple rough weathered porch rails — horizontal boards nailed cleanly to OUTER face of posts (zero Z-fighting!).
    bm_rail = bmesh.new()
    _beam_between(bm_rail, Vector((-2.54, 1.62, z0 + 0.88)), Vector((-2.54, 2.96, z0 + 0.86)), 0.042, 0.092)
    _beam_between(bm_rail, Vector((-2.54, 1.62, z0 + 0.44)), Vector((-2.54, 2.96, z0 + 0.44)), 0.038, 0.078)
    _beam_between(bm_rail, Vector((-0.25, 3.00, z0 + 0.86)), Vector((1.84, 3.00, z0 + 0.88)), 0.042, 0.092)
    _beam_between(bm_rail, Vector((-0.25, 3.00, z0 + 0.44)), Vector((1.84, 3.00, z0 + 0.44)), 0.038, 0.078)
    _beam_between(bm_rail, Vector((-0.25, 2.94, z0)), Vector((-0.25, 2.94, z0 + 0.94)), 0.088, 0.088)
    _beam_between(bm_rail, Vector((0.78, 2.94, z0)), Vector((0.78, 2.94, z0 + 0.92)), 0.075, 0.075)
    _finish(f"{name}_PorchRail", bm_rail, get_dusty_timber_mat("silvered"), root)

    # ---- STEPPED LOWER ANNEX WING (X: 1.80..4.06, w=2.26; Y: -1.80..1.28, d=3.08) ----
    _wall_patchwork(f"{name}_AnnexFront", coll, root, 2.26, h_annex_f,
                    Vector((2.93, 1.28, z0)), 0.0,
                    openings=[(-0.56, 0.56, 0.90, 1.72)],
                    rng=rng, split_x=2, split_z=2)
    _build_shack_window(f"{name}_AnnexFrontWin", coll, root, Vector((2.93, 1.28, z0 + 1.31)), 0.0,
                        w=1.12, h=0.82, style="mesh", rng=rng)
    _wall_patchwork(f"{name}_AnnexRight", coll, root, 3.08, h_annex_b + 0.24,
                    Vector((4.06, -0.26, z0)), -math.pi * 0.5,
                    openings=[(-0.48, 0.48, 0.88, 1.62)],
                    rng=rng, split_x=3, split_z=2)
    _build_shack_window(f"{name}_AnnexRightWin", coll, root, Vector((4.06, -0.26, z0 + 1.25)), -math.pi * 0.5,
                        w=0.96, h=0.74, style="barred_glass", rng=rng)
    _wall_patchwork(f"{name}_AnnexBack", coll, root, 2.26, h_annex_b,
                    Vector((2.93, -1.80, z0)), math.pi,
                    openings=[], rng=rng, split_x=2, split_z=2)

    # ---- ROOFS: overhanging sagging main porch roof + stepped annex lean-to roof ----
    main_slope = math.atan2(h_main_f - h_main_b, 3.58)
    _build_roof_assembly(f"{name}_MainRoof", coll, root,
                         Vector((-0.34, 0.22, z0 + (h_main_f + h_main_b) * 0.5 + 0.14)),
                         width=4.52, depth=4.48, slope_rad=main_slope, rng=rng,
                         overhang_f=0.78, overhang_b=0.48, n_sheets=8)

    annex_slope = math.atan2(h_annex_f - h_annex_b, 3.08)
    _build_roof_assembly(f"{name}_AnnexRoof", coll, root,
                         Vector((2.96, -0.26, z0 + (h_annex_f + h_annex_b) * 0.5 + 0.06)),
                         width=2.36, depth=3.08, slope_rad=annex_slope, rng=rng,
                         overhang_f=0.48, overhang_b=0.38, n_sheets=4)

    return root, coll


def _setup_scene(samples: int = 44, res_x: int = 1440, res_y: int = 900,
                 sun_elev_deg: float = 19.0, sun_rot_deg: float = 128.0,
                 exposure: float = -1.18, overcast: bool = False) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.032
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    except Exception:
        pass
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 3
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = exposure

    world = bpy.data.worlds.new("T74World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    if overcast:
        bg.inputs["Color"].default_value = (0.72, 0.74, 0.77, 1.0)
        bg.inputs["Strength"].default_value = 0.95
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
        sun_d = bpy.data.lights.new("ElevSun", "SUN")
        sun_d.energy = 2.6
        sun_d.angle = math.radians(10.0)
        sun_d.color = (1.0, 0.95, 0.88)
        sun_o = bpy.data.objects.new("ElevSun", sun_d)
        sun_o.rotation_euler = (math.radians(58), 0, math.radians(146))
        scene.collection.objects.link(sun_o)
    else:
        sky = nt.nodes.new("ShaderNodeTexSky")
        sky.sky_type = "MULTIPLE_SCATTERING"
        sky.sun_disc = True
        sky.sun_size = math.radians(0.7)
        sky.sun_intensity = 1.15
        sky.sun_elevation = math.radians(sun_elev_deg)
        sky.sun_rotation = math.radians(sun_rot_deg)
        sky.altitude = 450.0
        sky.air_density = 1.25
        if hasattr(sky, "aerosol_density"):
            sky.aerosol_density = 1.85
        sky.ozone_density = 1.2
        bg.inputs["Strength"].default_value = 0.72
        nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def _add_hardpan_ground(seed: int = 88) -> None:
    rng = random.Random(seed)
    bm = bmesh.new()
    segs = 64
    size = 240.0
    half = size * 0.5
    grid = []
    for iy in range(segs + 1):
        y = -half + (iy / segs) * size
        row = []
        for ix in range(segs + 1):
            x = -half + (ix / segs) * size
            r = math.hypot(x, y)
            flat = max(0.0, min(1.0, (r - 9.0) / 14.0))
            und = flat * (0.28 * math.sin(x * 0.08 + y * 0.05) + 0.16 * math.cos(y * 0.14 - x * 0.04))
            rim = max(0.0, (r - 85.0) / 70.0) ** 1.6 * 4.5
            row.append(bm.verts.new((x, y, und + rim)))
        grid.append(row)
    for iy in range(segs):
        for ix in range(segs):
            bm.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
    mesh = bpy.data.meshes.new("HardpanGround")
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new("HardpanGround", mesh)
    obj.data.materials.append(get_hardpan_mat())
    bpy.context.scene.collection.objects.link(obj)

    # Sparse embedded desert stones (pure terrain geology, zero props!)
    bm_r = bmesh.new()
    for _ in range(95):
        a = rng.random() * math.tau
        d = 4.6 + rng.random() * 20.0
        rx, ry = math.cos(a) * d, math.sin(a) * d
        rw = 0.08 + (rng.random() ** 3) * 0.45
        bmesh.ops.create_icosphere(
            bm_r, subdivisions=1, radius=rw * 0.5,
            matrix=Matrix.Translation((rx, ry, rw * 0.08))
            @ Euler((0, 0, rng.random() * math.tau), "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((1.35, 0.9, 0.36, 1.0)),
        )
    mr = bpy.data.meshes.new("FieldStones")
    bm_r.to_mesh(mr)
    bm_r.free()
    or_o = bpy.data.objects.new("FieldStones", mr)
    or_o.data.materials.append(get_simple_pbr("T74_FieldStone", (0.28, 0.21, 0.145), rough=0.95, bump_strength=0.45, bump_scale=28))
    bpy.context.scene.collection.objects.link(or_o)


def _aim_cam(loc, target, lens: float = 36.0) -> None:
    cd = bpy.data.cameras.new("CamT74")
    cd.lens = lens
    cd.clip_start = 0.05
    cd.clip_end = 900.0
    co = bpy.data.objects.new("CamT74", cd)
    co.location = loc
    co.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(co)
    bpy.context.scene.camera = co


def _render(name: str) -> None:
    path = os.path.join(HERE, name)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {path}")


def main() -> None:
    mode = os.environ.get("SHACK_T74_MODE", "all").lower()
    if mode in ("hero", "all"):
        _setup_scene(samples=42, res_x=1440, res_y=900, sun_elev_deg=18.0, sun_rot_deg=126.0, exposure=-1.26)
        _add_hardpan_ground()
        build_bare_shack("BareShack_T74", seed=314)
        _aim_cam((9.2, 13.8, 3.0), (0.65, 0.35, 3.05), lens=38.0)
        _render("shack_t74_hero.png")

    if mode in ("closeup", "all"):
        _setup_scene(samples=44, res_x=1280, res_y=800, sun_elev_deg=20.5, sun_rot_deg=124.0, exposure=-1.18)
        _add_hardpan_ground()
        build_bare_shack("BareShack_T74", seed=314)
        _aim_cam((2.9, 6.9, 3.15), (-0.15, 1.45, 3.05), lens=44.0)
        _render("shack_t74_closeup.png")

    if mode in ("rear", "all"):
        _setup_scene(samples=36, res_x=1280, res_y=800, sun_elev_deg=21.5, sun_rot_deg=295.0, exposure=-1.22)
        _add_hardpan_ground()
        build_bare_shack("BareShack_T74", seed=314)
        _aim_cam((-8.6, -12.8, 3.2), (0.65, -0.25, 2.85), lens=38.0)
        _render("shack_t74_rear.png")

    if mode in ("elevation", "all"):
        _setup_scene(samples=34, res_x=1280, res_y=720, exposure=0.55, overcast=True)
        _add_hardpan_ground()
        build_bare_shack("BareShack_T74", seed=314)
        _aim_cam((0.75, 16.5, 2.75), (0.75, 0.25, 2.78), lens=34.0)
        _render("shack_t74_elevation.png")
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "shack_t74.blend"))
        objs = list(bpy.data.objects)
        verts = sum(len(o.data.vertices) for o in objs if o.type == "MESH")
        faces = sum(len(o.data.polygons) for o in objs if o.type == "MESH")
        with open(os.path.join(HERE, "stats_t74.json"), "w") as f:
            json.dump({"objects": len(objs), "verts": verts, "faces": faces}, f, indent=2)
        print(f"SAVED shack_t74.blend objects={len(objs)} verts={verts} faces={faces}")


if __name__ == "__main__":
    main()

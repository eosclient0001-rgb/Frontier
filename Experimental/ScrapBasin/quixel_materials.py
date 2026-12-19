"""Real 4K Quixel Megascans material library with smart paint-vs-rust colour variants.

Loads the 7 extracted 4K Quixel archives from /tmp/quixel_4k/ (external links, never
packed into .blend so repository size stays small) and produces 25+ photorealistic
colour variations while preserving real photogrammetry rust blisters, chips, scratches,
and normal/roughness/AO detail. Also builds high-detail procedural companion materials
for timber, brick, concrete, dark iron, brass, rubber, glass, signage, and foliage.
"""

from __future__ import annotations

import os
import math
import bpy
import numpy as np

QUIXEL_ROOT = "/tmp/quixel_4k"
TEX_CACHE_DIR = "/tmp/scrap_basin_tex_t73"
os.makedirs(TEX_CACHE_DIR, exist_ok=True)

_IMAGE_CACHE: dict[tuple[str, str], bpy.types.Image] = {}
_MAT_CACHE: dict[str, bpy.types.Material] = {}

# Verified OpenGL (+Y) normal maps across all 7 Drive zips (both standard and UE packs).
QUIXEL_SETS = {
    "ubynbe0dy": {
        "label": "CorrSinusoid",
        "dir": "corrugated_metal_sheet_ubynbe0dy_4k_ue_high/Textures",
        "base": "T_ubynbe0dy_4K_B.png",
        "normal": "T_ubynbe0dy_4K_N.png",
        "orm": "T_ubynbe0dy_4K_ORM.png",
        "height": "T_ubynbe0dy_4K_H.png",
        "scale": (0.85, 0.85, 0.85),
        "default_metal": 0.35,
    },
    "ucmlcizew": {
        "label": "CorrBoxRib",
        "dir": "corrugated_metal_sheet_ucmlcizew_4k",
        "base": "Corrugated_Metal_Sheet_ucmlcizew_4K_BaseColor.jpg",
        "normal": "Corrugated_Metal_Sheet_ucmlcizew_4K_Normal.jpg",
        "ao": "Corrugated_Metal_Sheet_ucmlcizew_4K_AO.jpg",
        "rough": "Corrugated_Metal_Sheet_ucmlcizew_4K_Roughness.jpg",
        "height": "Corrugated_Metal_Sheet_ucmlcizew_4K_Displacement.jpg",
        "scale": (0.85, 0.85, 0.85),
        "default_metal": 0.38,
    },
    "tlbmdexn": {
        "label": "SeamPlate",
        "dir": "metal_sheet_tlbmdexn_4k",
        "base": "Metal_Sheet_tlbmdexn_4K_BaseColor.jpg",
        "normal": "Metal_Sheet_tlbmdexn_4K_Normal.jpg",
        "ao": "Metal_Sheet_tlbmdexn_4K_AO.jpg",
        "rough": "Metal_Sheet_tlbmdexn_4K_Roughness.jpg",
        "metal": "Metal_Sheet_tlbmdexn_4K_Metalness.jpg",
        "height": "Metal_Sheet_tlbmdexn_4K_Displacement.jpg",
        "scale": (1.0, 1.0, 1.0),
        "default_metal": 0.82,
    },
    "tj3rdiobw": {
        "label": "BlisteredSteel",
        "dir": "rusty_green_metal_sheet_tj3rdiobw_4k_ue_high/Textures",
        "base": "T_tj3rdiobw_4K_B.png",
        "normal": "T_tj3rdiobw_4K_N.png",
        "orm": "T_tj3rdiobw_4K_ORM.png",
        "height": "T_tj3rdiobw_4K_H.png",
        "scale": (0.9, 0.9, 0.9),
        "default_metal": 0.45,
    },
    "tdljebpl": {
        "label": "RawGalvRust",
        "dir": "rusty_metal_sheet_tdljebpl_4k_ue_high/Textures",
        "base": "T_tdljebpl_4k_B.png",
        "normal": "T_tdljebpl_4k_N.png",
        "orm": "T_tdljebpl_4k_ORM.png",
        "height": "T_tdljebpl_4k_H.png",
        "scale": (0.62, 0.62, 0.62),
        "default_metal": 0.68,
    },
    "ucglcbdn": {
        "label": "CorTenRib",
        "dir": "rusty_metal_sheet_ucglcbdn_4k",
        "base": "Rusty_Metal_Sheet_ucglcbdn_4K_BaseColor.jpg",
        "normal": "Rusty_Metal_Sheet_ucglcbdn_4K_Normal.jpg",
        "ao": "Rusty_Metal_Sheet_ucglcbdn_4K_AO.jpg",
        "rough": "Rusty_Metal_Sheet_ucglcbdn_4K_Roughness.jpg",
        "height": "Rusty_Metal_Sheet_ucglcbdn_4K_Displacement.jpg",
        "scale": (0.85, 0.85, 0.85),
        "default_metal": 0.25,
    },
    "xhtnbhlg": {
        "label": "PeelingPaint",
        "dir": "rusty_painted_metal_sheet_xhtnbhlg_4k",
        "base": "Rusty_Painted_Metal_Sheet_xhtnbhlg_4K_BaseColor.jpg",
        "normal": "Rusty_Painted_Metal_Sheet_xhtnbhlg_4K_Normal.jpg",
        "ao": "Rusty_Painted_Metal_Sheet_xhtnbhlg_4K_AO.jpg",
        "rough": "Rusty_Painted_Metal_Sheet_xhtnbhlg_4K_Roughness.jpg",
        "height": "Rusty_Painted_Metal_Sheet_xhtnbhlg_4K_Displacement.jpg",
        "scale": (0.95, 0.95, 0.95),
        "default_metal": 0.30,
    },
}

# Variant definition: (scan_key, hue_shift, sat_mult, val_mult, tint_rgb_or_None, tint_fac, metal_override)
# When tint_rgb is provided, painted areas receive a soft Color/Multiply tint while
# darker oxidized rust regions stay brown via roughness/hue masking inside the shader.
METAL_VARIANTS: dict[str, tuple] = {
    # 1. ubynbe0dy — Sinusoidal corrugated sheet (orig: faded terracotta red)
    "Q_CorrRed_Orig":      ("ubynbe0dy", 0.50, 1.00, 1.00, None, 0.0, 0.32),
    "Q_CorrRed_Ochre":     ("ubynbe0dy", 0.61, 1.08, 1.12, (0.86, 0.60, 0.20), 0.42, 0.28),
    "Q_CorrRed_Chalk":     ("ubynbe0dy", 0.50, 0.14, 1.48, (0.86, 0.80, 0.68), 0.65, 0.20),
    "Q_CorrRed_Sage":      ("ubynbe0dy", 0.78, 0.52, 1.02, (0.44, 0.56, 0.38), 0.52, 0.30),
    "Q_CorrRed_Slate":     ("ubynbe0dy", 0.06, 0.55, 0.88, (0.28, 0.38, 0.52), 0.58, 0.36),

    # 2. ucmlcizew — Box-rib corrugated sheet (orig: weathered teal)
    "Q_CorrTeal_Orig":     ("ucmlcizew", 0.50, 1.00, 1.00, None, 0.0, 0.36),
    "Q_CorrTeal_Cobalt":   ("ucmlcizew", 0.59, 1.18, 0.92, (0.14, 0.34, 0.62), 0.48, 0.38),
    "Q_CorrTeal_Cream":    ("ucmlcizew", 0.50, 0.12, 1.55, (0.88, 0.82, 0.66), 0.68, 0.22),
    "Q_CorrTeal_Olive":    ("ucmlcizew", 0.26, 0.78, 0.96, (0.44, 0.49, 0.25), 0.45, 0.34),
    "Q_CorrTeal_Orange":   ("ucmlcizew", 0.04, 1.15, 1.10, (0.78, 0.36, 0.16), 0.56, 0.30),

    # 3. tlbmdexn — Standing-seam bolted metal sheet (orig: charcoal gunmetal)
    "Q_Seam_Orig":         ("tlbmdexn", 0.50, 1.00, 1.00, None, 0.0, 0.82),
    "Q_Seam_Galv":         ("tlbmdexn", 0.50, 0.10, 2.35, (0.64, 0.66, 0.68), 0.55, 0.88),
    "Q_Seam_Bronze":       ("tlbmdexn", 0.50, 1.25, 1.75, (0.48, 0.34, 0.21), 0.62, 0.78),
    "Q_Seam_Navy":         ("tlbmdexn", 0.50, 1.20, 1.45, (0.16, 0.24, 0.40), 0.65, 0.72),

    # 4. tj3rdiobw — Heavily blistered rusty green steel plate (orig: olive moss)
    "Q_Green_Orig":        ("tj3rdiobw", 0.50, 1.00, 1.00, None, 0.0, 0.42),
    "Q_Green_Yellow":      ("tj3rdiobw", 0.44, 1.22, 1.22, (0.90, 0.68, 0.16), 0.46, 0.32),
    "Q_Green_Khaki":       ("tj3rdiobw", 0.43, 0.55, 1.18, (0.68, 0.58, 0.40), 0.42, 0.34),
    "Q_Green_Seafoam":     ("tj3rdiobw", 0.76, 0.82, 1.05, (0.28, 0.60, 0.56), 0.52, 0.38),
    "Q_Green_OxideRed":    ("tj3rdiobw", 0.34, 1.05, 0.90, (0.58, 0.20, 0.14), 0.55, 0.35),

    # 5. tdljebpl — Raw galvanized zinc + heavy rust streaks (orig: zinc/oxide)
    "Q_GalvRust_Orig":     ("tdljebpl", 0.50, 1.00, 1.00, None, 0.0, 0.68),
    "Q_GalvRust_White":    ("tdljebpl", 0.50, 0.22, 1.38, (0.86, 0.82, 0.74), 0.45, 0.50),
    "Q_GalvRust_Copper":   ("tdljebpl", 0.53, 1.25, 1.05, (0.72, 0.42, 0.24), 0.48, 0.72),
    "Q_GalvRust_BlueGrey": ("tdljebpl", 0.50, 0.55, 1.12, (0.40, 0.52, 0.60), 0.52, 0.66),

    # 6. ucglcbdn — Deeply rusted Cor-Ten corrugated (orig: burnt umber)
    "Q_CorTen_Orig":       ("ucglcbdn", 0.50, 1.00, 1.00, None, 0.0, 0.26),
    "Q_CorTen_Iron":       ("ucglcbdn", 0.47, 1.12, 0.72, (0.34, 0.16, 0.10), 0.40, 0.32),
    "Q_CorTen_Sienna":     ("ucglcbdn", 0.52, 1.20, 1.18, (0.68, 0.32, 0.16), 0.36, 0.24),

    # 7. xhtnbhlg — Peeling painted crimson sheet (orig: crimson oxblood)
    "Q_Peel_Orig":         ("xhtnbhlg", 0.50, 1.00, 1.00, None, 0.0, 0.28),
    "Q_Peel_Orange":       ("xhtnbhlg", 0.56, 1.15, 1.16, (0.88, 0.42, 0.12), 0.55, 0.26),
    "Q_Peel_Cobalt":       ("xhtnbhlg", 0.12, 0.98, 0.92, (0.16, 0.32, 0.58), 0.60, 0.30),
    "Q_Peel_Cream":        ("xhtnbhlg", 0.50, 0.14, 1.52, (0.88, 0.80, 0.66), 0.68, 0.18),
    "Q_Peel_Mustard":      ("xhtnbhlg", 0.62, 1.08, 1.22, (0.84, 0.66, 0.18), 0.58, 0.26),
}

# Curated palettes matching the Scrap Basin demo colour rhythm.
WALL_VARIANTS = [
    "Q_CorrRed_Orig", "Q_CorrTeal_Orig", "Q_CorrTeal_Cream", "Q_CorrRed_Ochre",
    "Q_CorrRed_Sage", "Q_CorrTeal_Cobalt", "Q_CorrTeal_Olive", "Q_CorrRed_Slate",
    "Q_Green_Orig", "Q_Green_Yellow", "Q_Green_Khaki", "Q_Green_Seafoam",
    "Q_Peel_Orig", "Q_Peel_Orange", "Q_Peel_Cobalt", "Q_Peel_Mustard",
    "Q_GalvRust_Orig", "Q_GalvRust_White", "Q_GalvRust_BlueGrey", "Q_CorTen_Orig",
]
ROOF_VARIANTS = [
    "Q_GalvRust_Orig", "Q_CorTen_Orig", "Q_CorrRed_Orig", "Q_CorrTeal_Orig",
    "Q_CorTen_Iron", "Q_CorrRed_Ochre", "Q_CorrTeal_Olive", "Q_GalvRust_Copper",
    "Q_Seam_Galv", "Q_Seam_Bronze", "Q_CorTen_Sienna", "Q_CorrRed_Slate",
]
PATCH_VARIANTS = [
    "Q_GalvRust_Orig", "Q_Green_Orig", "Q_Peel_Orig", "Q_Peel_Orange",
    "Q_CorTen_Orig", "Q_Seam_Orig", "Q_Green_Yellow", "Q_CorrTeal_Orig",
    "Q_CorrRed_Orig", "Q_GalvRust_Copper", "Q_Seam_Navy", "Q_Green_OxideRed",
]


def _load_image(path: str, colorspace: str) -> bpy.types.Image:
    key = (path, colorspace)
    if key in _IMAGE_CACHE:
        img = _IMAGE_CACHE[key]
        if img.name in bpy.data.images:
            return img
    if not os.path.exists(path):
        raise FileNotFoundError(f"Missing 4K Quixel map: {path}")
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    _IMAGE_CACHE[key] = img
    return img


def get_quixel_mat(variant_name: str, uv_scale: float = 1.0, box_blend: float = 0.25) -> bpy.types.Material:
    """Create or fetch a real 4K Quixel PBR material with optional colour variant tint."""
    cache_key = f"{variant_name}__{uv_scale:.2f}"
    if cache_key in _MAT_CACHE and _MAT_CACHE[cache_key].name in bpy.data.materials:
        return _MAT_CACHE[cache_key]
    if variant_name not in METAL_VARIANTS:
        raise KeyError(f"Unknown Quixel variant: {variant_name}")

    scan_key, h_shift, s_mult, v_mult, tint_rgb, tint_fac, metal_ov = METAL_VARIANTS[variant_name]
    cfg = QUIXEL_SETS[scan_key]
    folder = os.path.join(QUIXEL_ROOT, cfg["dir"])

    mat = bpy.data.materials.new(name=cache_key)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (920, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (580, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Object-space box mapping prevents UV distortion across arbitrary modular panels.
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.location = (-1080, 0)
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.location = (-880, 0)
    sx, sy, sz = cfg["scale"]
    mp.inputs["Scale"].default_value = (sx * uv_scale, sy * uv_scale, sz * uv_scale)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    def _tex(fname: str, cs: str, loc_y: int) -> bpy.types.Node:
        n = nt.nodes.new("ShaderNodeTexImage")
        n.location = (-580, loc_y)
        n.projection = "BOX"
        n.projection_blend = box_blend
        n.image = _load_image(os.path.join(folder, fname), cs)
        nt.links.new(mp.outputs["Vector"], n.inputs["Vector"])
        return n

    base_n = _tex(cfg["base"], "sRGB", 340)
    norm_n = _tex(cfg["normal"], "Non-Color", -440)

    if "orm" in cfg:
        orm_n = _tex(cfg["orm"], "Non-Color", -80)
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        sep.location = (-280, -80)
        nt.links.new(orm_n.outputs["Color"], sep.inputs["Color"])
        ao_out = sep.outputs["Red"]
        rough_out = sep.outputs["Green"]
        metal_out = sep.outputs["Blue"]
    else:
        ao_n = _tex(cfg["ao"], "Non-Color", 60)
        rough_n = _tex(cfg["rough"], "Non-Color", -190)
        ao_out = ao_n.outputs["Color"]
        rough_out = rough_n.outputs["Color"]
        if "metal" in cfg:
            metal_n = _tex(cfg["metal"], "Non-Color", -700)
            metal_out = metal_n.outputs["Color"]
        else:
            metal_out = None

    # Smart colour-variant pipeline: HSV shift + optional masked tint that protects rough rust spots.
    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    hsv.location = (-240, 360)
    hsv.inputs["Hue"].default_value = h_shift
    hsv.inputs["Saturation"].default_value = s_mult
    hsv.inputs["Value"].default_value = v_mult
    nt.links.new(base_n.outputs["Color"], hsv.inputs["Color"])
    color_out = hsv.outputs["Color"]

    if tint_rgb is not None and tint_fac > 0.0:
        # Rougher spots are oxidized rust blisters — mask tint weight down on them so rust stays brown!
        rust_ramp = nt.nodes.new("ShaderNodeMapRange")
        rust_ramp.location = (-260, 150)
        rust_ramp.clamp = True
        rust_ramp.inputs["From Min"].default_value = 0.42
        rust_ramp.inputs["From Max"].default_value = 0.78
        rust_ramp.inputs["To Min"].default_value = tint_fac
        rust_ramp.inputs["To Max"].default_value = tint_fac * 0.22
        nt.links.new(rough_out, rust_ramp.inputs["Value"])

        mix_tint = nt.nodes.new("ShaderNodeMix")
        mix_tint.data_type = "RGBA"
        mix_tint.blend_type = "COLOR" if scan_key in ("tlbmdexn", "tdljebpl") else "MIX"
        mix_tint.location = (20, 340)
        mix_tint.inputs["B"].default_value = (tint_rgb[0], tint_rgb[1], tint_rgb[2], 1.0)
        nt.links.new(rust_ramp.outputs["Result"], mix_tint.inputs["Factor"])
        nt.links.new(color_out, mix_tint.inputs["A"])
        color_out = mix_tint.outputs["Result"]

        # Slight luminance preservation when switching from dark charcoal/red to pale colours.
        if v_mult > 1.25:
            val_mix = nt.nodes.new("ShaderNodeMix")
            val_mix.data_type = "RGBA"
            val_mix.blend_type = "MULTIPLY"
            val_mix.location = (190, 360)
            val_mix.inputs["Factor"].default_value = 0.35
            nt.links.new(color_out, val_mix.inputs["A"])
            val_mix.inputs["B"].default_value = (tint_rgb[0], tint_rgb[1], tint_rgb[2], 1.0)
            color_out = val_mix.outputs["Result"]

    # Multiply real scanned 4K Quixel AO directly (Cycles path tracer already computes physical crevice AO!).
    ao_mul = nt.nodes.new("ShaderNodeMix")
    ao_mul.data_type = "RGBA"
    ao_mul.blend_type = "MULTIPLY"
    ao_mul.location = (320, 260)
    ao_mul.inputs["Factor"].default_value = 0.62
    nt.links.new(color_out, ao_mul.inputs["A"])
    nt.links.new(ao_out, ao_mul.inputs["B"])
    nt.links.new(ao_mul.outputs["Result"], bsdf.inputs["Base Color"])

    # Roughness remap keeps authentic glossy chipped bare metal vs matte chalky rust.
    r_map = nt.nodes.new("ShaderNodeMapRange")
    r_map.location = (240, -120)
    r_map.clamp = True
    r_map.inputs["From Min"].default_value = 0.0
    r_map.inputs["From Max"].default_value = 1.0
    r_map.inputs["To Min"].default_value = 0.24
    r_map.inputs["To Max"].default_value = 0.90
    nt.links.new(rough_out, r_map.inputs["Value"])
    nt.links.new(r_map.outputs["Result"], bsdf.inputs["Roughness"])

    if metal_out is not None and scan_key in ("tlbmdexn", "tdljebpl", "tj3rdiobw"):
        m_mix = nt.nodes.new("ShaderNodeMath")
        m_mix.operation = "MULTIPLY"
        m_mix.location = (240, -310)
        m_mix.inputs[1].default_value = max(0.35, metal_ov)
        nt.links.new(metal_out, m_mix.inputs[0])
        nt.links.new(m_mix.outputs["Value"], bsdf.inputs["Metallic"])
    else:
        # Rough oxide = dielectric, smooth chipped metal = metallic!
        m_map = nt.nodes.new("ShaderNodeMapRange")
        m_map.location = (240, -310)
        m_map.clamp = True
        m_map.inputs["From Min"].default_value = 0.28
        m_map.inputs["From Max"].default_value = 0.72
        m_map.inputs["To Min"].default_value = min(0.85, metal_ov + 0.35)
        m_map.inputs["To Max"].default_value = 0.06
        nt.links.new(rough_out, m_map.inputs["Value"])
        nt.links.new(m_map.outputs["Result"], bsdf.inputs["Metallic"])

    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.location = (240, -500)
    nm.inputs["Strength"].default_value = 1.25
    nt.links.new(norm_n.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    _MAT_CACHE[cache_key] = mat
    return mat


def _new_bsdf(name: str):
    if name in _MAT_CACHE and _MAT_CACHE[name].name in bpy.data.materials:
        return _MAT_CACHE[name], None, None
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (640, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (340, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    _MAT_CACHE[name] = mat
    return mat, nt, bsdf


def get_wood_mat(tone: str = "driftwood") -> bpy.types.Material:
    name = f"Mat_Wood_{tone}"
    mat, nt, bsdf = _new_bsdf(name)
    if nt is None:
        return mat
    pal = {
        "driftwood": ((0.29, 0.21, 0.14), (0.14, 0.095, 0.062)),
        "creosote":  ((0.14, 0.095, 0.062), (0.065, 0.042, 0.028)),
        "cedar":     ((0.36, 0.22, 0.12), (0.18, 0.095, 0.048)),
        "bleach":    ((0.46, 0.39, 0.30), (0.26, 0.21, 0.15)),
        "pallet":    ((0.40, 0.30, 0.19), (0.22, 0.15, 0.085)),
    }[tone]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.6, 11.0, 2.2)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 9.0
    noise.inputs["Detail"].default_value = 10.0
    noise.inputs["Roughness"].default_value = 0.65
    noise.inputs["Distortion"].default_value = 1.4
    nt.links.new(mp.outputs["Vector"], noise.inputs["Vector"])

    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = 3.8
    wave.inputs["Distortion"].default_value = 6.5
    wave.inputs["Detail"].default_value = 8.0
    nt.links.new(mp.outputs["Vector"], wave.inputs["Vector"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*pal[1], 1.0)
    mix.inputs["B"].default_value = (*pal[0], 1.0)
    nt.links.new(wave.outputs["Fac"], mix.inputs["Factor"])

    # Per-object tonal shift gives adjacent planks natural salvage variation.
    info = nt.nodes.new("ShaderNodeObjectInfo")
    hsv = nt.nodes.new("ShaderNodeHueSaturation")
    val_mr = nt.nodes.new("ShaderNodeMapRange")
    val_mr.inputs["To Min"].default_value = 0.78
    val_mr.inputs["To Max"].default_value = 1.18
    nt.links.new(info.outputs["Random"], val_mr.inputs["Value"])
    nt.links.new(val_mr.outputs["Result"], hsv.inputs["Value"])
    nt.links.new(mix.outputs["Result"], hsv.inputs["Color"])

    nt.links.new(hsv.outputs["Color"], bsdf.inputs["Base Color"])

    rm = nt.nodes.new("ShaderNodeMapRange")
    rm.inputs["To Min"].default_value = 0.68
    rm.inputs["To Max"].default_value = 0.94
    nt.links.new(noise.outputs["Fac"], rm.inputs["Value"])
    nt.links.new(rm.outputs["Result"], bsdf.inputs["Roughness"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.42
    bump.inputs["Distance"].default_value = 0.015
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def get_concrete_mat() -> bpy.types.Material:
    mat, nt, bsdf = _new_bsdf("Mat_ConcretePier")
    if nt is None:
        return mat
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 18.0
    n1.inputs["Detail"].default_value = 12.0
    n1.inputs["Roughness"].default_value = 0.72
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])

    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = 3.5
    n2.inputs["Detail"].default_value = 5.0
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (0.17, 0.15, 0.13, 1.0)
    mix.inputs["B"].default_value = (0.34, 0.30, 0.25, 1.0)
    nt.links.new(n2.outputs["Fac"], mix.inputs["Factor"])

    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.92
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.38
    b.inputs["Distance"].default_value = 0.012
    nt.links.new(n1.outputs["Fac"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def get_brick_mat(tone: str = "terracotta") -> bpy.types.Material:
    name = f"Mat_Brick_{tone}"
    mat, nt, bsdf = _new_bsdf(name)
    if nt is None:
        return mat
    pal = {
        "red":        ((0.36, 0.12, 0.075), (0.22, 0.072, 0.048)),
        "terracotta": ((0.46, 0.21, 0.12),  (0.30, 0.12, 0.075)),
        "soot":       ((0.19, 0.11, 0.08),  (0.11, 0.068, 0.05)),
    }[tone]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 26.0
    n.inputs["Detail"].default_value = 10.0
    n.inputs["Roughness"].default_value = 0.78
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*pal[1], 1.0)
    mix.inputs["B"].default_value = (*pal[0], 1.0)
    nt.links.new(n.outputs["Fac"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.89
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.48
    b.inputs["Distance"].default_value = 0.008
    nt.links.new(n.outputs["Fac"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def get_simple_pbr(name: str, rgb: tuple[float, float, float], rough: float = 0.5,
                   metal: float = 0.0, bump_strength: float = 0.0, bump_scale: float = 35.0,
                   emission: tuple[float, float, float] | None = None, emission_str: float = 0.0,
                   coat: float = 0.0, transmission: float = 0.0, ior: float = 1.45) -> bpy.types.Material:
    mat, nt, bsdf = _new_bsdf(name)
    if nt is None:
        return mat
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["IOR"].default_value = ior
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if emission is not None and emission_str > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_str
    if bump_strength > 0.0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = bump_scale
        n.inputs["Detail"].default_value = 8.0
        n.inputs["Roughness"].default_value = 0.65
        nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
        b = nt.nodes.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = bump_strength
        b.inputs["Distance"].default_value = 0.008
        nt.links.new(n.outputs["Fac"], b.inputs["Height"])
        nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def get_iron_mat() -> bpy.types.Material:
    """Weathered structural iron with subtle Quixel rust patch variation."""
    return get_quixel_mat("Q_Seam_Orig", uv_scale=1.6, box_blend=0.3)


def get_rust_iron_mat() -> bpy.types.Material:
    return get_quixel_mat("Q_CorTen_Iron", uv_scale=1.7, box_blend=0.3)


def get_ac_enamel_mat() -> bpy.types.Material:
    """Sun-bleached cream powder-coated AC sheet metal with subtle grime & dust."""
    mat, nt, bsdf = _new_bsdf("Mat_AC_Enamel")
    if nt is None:
        return mat
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 9.5
    n.inputs["Detail"].default_value = 10.0
    n.inputs["Roughness"].default_value = 0.68
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"])

    # Slight rusty grime specks via high threshold noise.
    spec = nt.nodes.new("ShaderNodeTexNoise")
    spec.inputs["Scale"].default_value = 24.0
    spec.inputs["Detail"].default_value = 9.0
    nt.links.new(tc.outputs["Object"], spec.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.clamp = True
    mr.inputs["From Min"].default_value = 0.60
    mr.inputs["From Max"].default_value = 0.78
    nt.links.new(spec.outputs["Fac"], mr.inputs["Value"])

    base_mix = nt.nodes.new("ShaderNodeMix")
    base_mix.data_type = "RGBA"
    base_mix.inputs["A"].default_value = (0.72, 0.67, 0.56, 1.0)
    base_mix.inputs["B"].default_value = (0.58, 0.52, 0.42, 1.0)
    nt.links.new(n.outputs["Fac"], base_mix.inputs["Factor"])

    rust_mix = nt.nodes.new("ShaderNodeMix")
    rust_mix.data_type = "RGBA"
    rust_mix.inputs["B"].default_value = (0.31, 0.14, 0.06, 1.0)
    nt.links.new(mr.outputs["Result"], rust_mix.inputs["Factor"])
    nt.links.new(base_mix.outputs["Result"], rust_mix.inputs["A"])

    nt.links.new(rust_mix.outputs["Result"], bsdf.inputs["Base Color"])

    rm = nt.nodes.new("ShaderNodeMapRange")
    rm.inputs["To Min"].default_value = 0.36
    rm.inputs["To Max"].default_value = 0.84
    nt.links.new(mr.outputs["Result"], rm.inputs["Value"])
    nt.links.new(rm.outputs["Result"], bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = 0.25
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.12
    b.inputs["Distance"].default_value = 0.004
    nt.links.new(spec.outputs["Fac"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def get_desert_sand_mat() -> bpy.types.Material:
    mat, nt, bsdf = _new_bsdf("Mat_BasinSand")
    if nt is None:
        return mat
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.0, 1.0, 1.0)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    n_macro = nt.nodes.new("ShaderNodeTexNoise")
    n_macro.inputs["Scale"].default_value = 0.18
    n_macro.inputs["Detail"].default_value = 6.0
    nt.links.new(mp.outputs["Vector"], n_macro.inputs["Vector"])

    n_grit = nt.nodes.new("ShaderNodeTexNoise")
    n_grit.inputs["Scale"].default_value = 28.0
    n_grit.inputs["Detail"].default_value = 10.0
    n_grit.inputs["Roughness"].default_value = 0.78
    nt.links.new(mp.outputs["Vector"], n_grit.inputs["Vector"])

    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.inputs["Scale"].default_value = 1.9
    wave.inputs["Distortion"].default_value = 4.2
    wave.inputs["Detail"].default_value = 4.0
    nt.links.new(mp.outputs["Vector"], wave.inputs["Vector"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (0.26, 0.145, 0.075, 1.0)
    mix.inputs["B"].default_value = (0.44, 0.275, 0.148, 1.0)
    nt.links.new(n_macro.outputs["Fac"], mix.inputs["Factor"])

    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.96

    b1 = nt.nodes.new("ShaderNodeBump")
    b1.inputs["Strength"].default_value = 0.22
    b1.inputs["Distance"].default_value = 0.04
    nt.links.new(wave.outputs["Fac"], b1.inputs["Height"])

    b2 = nt.nodes.new("ShaderNodeBump")
    b2.inputs["Strength"].default_value = 0.34
    b2.inputs["Distance"].default_value = 0.01
    nt.links.new(n_grit.outputs["Fac"], b2.inputs["Height"])
    nt.links.new(b1.outputs["Normal"], b2.inputs["Normal"])
    nt.links.new(b2.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _save_np_png(arr_u8: np.ndarray, filename: str) -> bpy.types.Image:
    """Round-trip numpy RGBA uint8 array through Blender PNG save to prevent black texture bug."""
    h, w, _ = arr_u8.shape
    path = os.path.join(TEX_CACHE_DIR, filename)
    img = bpy.data.images.new(filename, width=w, height=h, alpha=True)
    # Blender expects bottom-to-top rows.
    arr_f = (arr_u8[::-1].astype(np.float32) / 255.0).ravel()
    img.pixels.foreach_set(arr_f)
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    loaded = bpy.data.images.load(path, check_existing=True)
    loaded.colorspace_settings.name = "sRGB"
    return loaded


# Compact 5x7 crisp block bitmap font for painted scrap-metal signs & AC stencils.
_FONT_5X7 = {
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
    "4": ["10010", "10010", "10010", "11111", "00010", "00010", "00010"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}


def get_sign_mat(text: str, bg_rgb=(24, 42, 39), fg_rgb=(242, 194, 78)) -> bpy.types.Material:
    name = f"Mat_Sign_{text}"
    mat, nt, bsdf = _new_bsdf(name)
    if nt is None:
        return mat

    rng = np.random.default_rng(abs(hash(text)) % 2**32)
    w, h = 1024, 256
    img = np.zeros((h, w, 4), dtype=np.float32)
    img[:, :, 0] = bg_rgb[0] / 255.0
    img[:, :, 1] = bg_rgb[1] / 255.0
    img[:, :, 2] = bg_rgb[2] / 255.0
    img[:, :, 3] = 1.0

    # Painted border frame
    bw = 14
    mask_b = np.zeros((h, w), dtype=bool)
    mask_b[14:h - 14, 14:w - 14] = True
    mask_b[14 + bw:h - 14 - bw, 14 + bw:w - 14 - bw] = False
    for c in range(3):
        img[:, :, c] = np.where(mask_b, fg_rgb[c] / 255.0, img[:, :, c])

    # Smooth high-resolution painted lettering mask via multi-pass rounded blur + crisp threshold.
    text_mask = np.zeros((h, w), dtype=np.float32)
    chars = list(text.upper())
    scale_x = min(22, max(10, (w - 130) // max(1, len(chars) * 6)))
    scale_y = 22
    total_w = len(chars) * 6 * scale_x - scale_x
    sx0 = (w - total_w) // 2
    sy0 = (h - 7 * scale_y) // 2
    for idx, ch in enumerate(chars):
        glyph = _FONT_5X7.get(ch, _FONT_5X7[" "])
        gx0 = sx0 + idx * 6 * scale_x
        for gy, row in enumerate(glyph):
            for gx, bit in enumerate(row):
                if bit == "1":
                    y0 = sy0 + gy * scale_y
                    x0 = gx0 + gx * scale_x
                    text_mask[y0:y0 + scale_y, x0:x0 + scale_x] = 1.0
    # Separable box blur rounds pixel corners into bold painted stencil signage!
    for _ in range(2):
        k = 5
        pad = k // 2
        m_pad = np.pad(text_mask, ((0, 0), (pad, pad)), mode="edge")
        cs = np.cumsum(np.pad(m_pad, ((0, 0), (1, 0))), axis=1)
        text_mask = (cs[:, k:] - cs[:, :-k]) / k
        m_pad = np.pad(text_mask, ((pad, pad), (0, 0)), mode="edge")
        cs = np.cumsum(np.pad(m_pad, ((1, 0), (0, 0))), axis=0)
        text_mask = (cs[k:, :] - cs[:-k, :]) / k
    alpha_t = np.clip((text_mask - 0.48) / 0.12, 0.0, 1.0)
    for c in range(3):
        img[:, :, c] = img[:, :, c] * (1.0 - alpha_t) + (fg_rgb[c] / 255.0) * alpha_t

    # Edge rust chipping & grime streaks along top/bottom bolts
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    edge_d = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
    chip = rng.random((h // 4, w // 4))
    chip = np.repeat(np.repeat(chip, 4, axis=0), 4, axis=1)
    rust_m = (edge_d < 16 + chip * 26) & (chip > 0.48)
    for c, rv in enumerate((0.36, 0.14, 0.06)):
        img[:, :, c] = np.where(rust_m, rv, img[:, :, c])
    # Fine vertical grime streaks
    streak = rng.random((1, w // 8))
    streak = np.repeat(streak, 8, axis=1)
    fade = np.clip(1.0 - (yy / h) * 1.4, 0.0, 1.0)
    grime = (streak > 0.72) * fade * 0.35
    for c, gv in enumerate((0.28, 0.13, 0.06)):
        img[:, :, c] = img[:, :, c] * (1.0 - grime) + gv * grime
    # Slight paint grain
    grain = (rng.random((h, w)) - 0.5) * 0.06
    img[:, :, :3] = np.clip(img[:, :, :3] + grain[:, :, None], 0.0, 1.0)

    loaded = _save_np_png((img * 255).astype(np.uint8), f"sign_{text.lower()}.png")
    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = loaded
    nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.62
    bsdf.inputs["Metallic"].default_value = 0.28
    return mat


def get_ac_decal_mat() -> bpy.types.Material:
    mat, nt, bsdf = _new_bsdf("Mat_AC_Decal")
    if nt is None:
        return mat
    w, h = 512, 256
    img = np.ones((h, w, 4), dtype=np.float32)
    img[:, :, :3] = (0.86, 0.83, 0.76)
    # Navy header stripe
    img[18:84, 18:w - 18, :3] = (0.10, 0.20, 0.36)
    # Yellow caution bar bottom
    img[175:236, 18:w - 18, :3] = (0.90, 0.68, 0.12)
    # Stamp "AIRTEMP" & "4800"
    for label, sy, sc, col in [("AIRTEMP", 30, 6, (0.92, 0.92, 0.90)), ("4800", 104, 7, (0.16, 0.16, 0.18))]:
        sx = 38
        for ch in label:
            glyph = _FONT_5X7.get(ch, _FONT_5X7[" "])
            for gy, row in enumerate(glyph):
                for gx, bit in enumerate(row):
                    if bit == "1":
                        img[sy + gy * sc:sy + (gy + 1) * sc, sx + gx * sc:sx + (gx + 1) * sc, :3] = col
            sx += 6 * sc
    loaded = _save_np_png((img * 255).astype(np.uint8), "ac_decal.png")
    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = loaded
    nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.44
    return mat


def get_fabric_mat(name: str, rgb: tuple[float, float, float]) -> bpy.types.Material:
    mat, nt, bsdf = _new_bsdf(f"Mat_Fabric_{name}")
    if nt is None:
        return mat
    tc = nt.nodes.new("ShaderNodeTexCoord")
    w = nt.nodes.new("ShaderNodeTexWave")
    w.inputs["Scale"].default_value = 60.0
    w.inputs["Distortion"].default_value = 1.2
    nt.links.new(tc.outputs["Object"], w.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (rgb[0] * 0.80, rgb[1] * 0.80, rgb[2] * 0.80, 1.0)
    mix.inputs["B"].default_value = (min(1.0, rgb[0] * 1.12), min(1.0, rgb[1] * 1.12), min(1.0, rgb[2] * 1.12), 1.0)
    nt.links.new(w.outputs["Fac"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.90
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.45
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.14
    b.inputs["Distance"].default_value = 0.002
    nt.links.new(w.outputs["Fac"], b.inputs["Height"])
    nt.links.new(b.outputs["Normal"], bsdf.inputs["Normal"])
    return mat

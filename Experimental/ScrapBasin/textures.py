"""Procedural numpy PBR texture synthesis for Scrap Basin (albedo, roughness, bump, signage)."""

import math
import numpy as np
import bpy


# 5x7 crisp bitmap font (uppercase + digits + dash) for painted steel signs
FONT_5X7 = {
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
    "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}


def _fbm(h, w, seed=1, octaves=4, freq_x=4, freq_y=4):
    """Tileable smooth value-noise fBm in [0, 1]."""
    rng = np.random.default_rng(seed)
    out = np.zeros((h, w), dtype=np.float32)
    amp = 0.5
    total = 0.0
    for o in range(octaves):
        gx = max(2, freq_x * (2 ** o))
        gy = max(2, freq_y * (2 ** o))
        grid = rng.random((gy, gx), dtype=np.float32)
        yy = np.linspace(0, gy, h, endpoint=False)
        xx = np.linspace(0, gx, w, endpoint=False)
        yi = yy.astype(np.int32)
        xi = xx.astype(np.int32)
        yf = yy - yi
        xf = xx - xi
        # smoothstep
        sy = yf * yf * (3.0 - 2.0 * yf)
        sx = xf * xf * (3.0 - 2.0 * xf)
        yi1 = (yi + 1) % gy
        xi1 = (xi + 1) % gx
        top = grid[yi[:, None], xi[None, :]] * (1.0 - sx[None, :]) + grid[yi[:, None], xi1[None, :]] * sx[None, :]
        bot = grid[yi1[:, None], xi[None, :]] * (1.0 - sx[None, :]) + grid[yi1[:, None], xi1[None, :]] * sx[None, :]
        out += amp * (top * (1.0 - sy[:, None]) + bot * sy[:, None])
        total += amp
        amp *= 0.5
    return out / total


def _np_to_image(name, rgb_or_gray, colorspace="sRGB"):
    """Register float32 HxWx3 or HxW array as a packed Blender image (via PNG round-trip for Blender 5.0)."""
    import os
    tex_dir = "/tmp/scrap_basin_tex"
    os.makedirs(tex_dir, exist_ok=True)
    if rgb_or_gray.ndim == 2:
        h, w = rgb_or_gray.shape
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[..., 0] = np.clip(rgb_or_gray, 0.0, 1.0)
        rgba[..., 1] = np.clip(rgb_or_gray, 0.0, 1.0)
        rgba[..., 2] = np.clip(rgb_or_gray, 0.0, 1.0)
    else:
        h, w, _ = rgb_or_gray.shape
        rgba = np.ones((h, w, 4), dtype=np.float32)
        rgba[..., :3] = np.clip(rgb_or_gray, 0.0, 1.0)
    path = os.path.join(tex_dir, f"{name}.png")
    img = bpy.data.images.new(name, width=w, height=h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.flipud(rgba).ravel())
    img.update()
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    img.reload()
    img.pack()
    return img


def _make_pbr_mat(name, albedo_img, rough_img=None, bump_img=None, metallic=0.35,
                  bump_strength=0.32, scale=(1.0, 1.0, 1.0), base_rough=0.62,
                  box_map=True, coat=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = base_rough
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = scale
    nt.links.new(tc.outputs["Object" if box_map else "UV"], mp.inputs["Vector"])

    def _tex(img):
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        if box_map:
            node.projection = "BOX"
            node.projection_blend = 0.12
        nt.links.new(mp.outputs["Vector"], node.inputs["Vector"])
        return node

    t_col = _tex(albedo_img)
    # Subtle Ambient Occlusion crevice darkening for grounded contact shadows
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 4
    ao.inputs["Distance"].default_value = 0.55
    nt.links.new(t_col.outputs["Color"], ao.inputs["Color"])
    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = "RGBA"
    mix_ao.blend_type = "MULTIPLY"
    mix_ao.inputs["Factor"].default_value = 0.42
    nt.links.new(t_col.outputs["Color"], mix_ao.inputs[6])
    nt.links.new(ao.outputs["AO"], mix_ao.inputs[7])
    nt.links.new(mix_ao.outputs[2], bsdf.inputs["Base Color"])

    if rough_img is not None:
        t_r = _tex(rough_img)
        nt.links.new(t_r.outputs["Color"], bsdf.inputs["Roughness"])

    if bump_img is not None:
        t_b = _tex(bump_img)
        bmp = nt.nodes.new("ShaderNodeBump")
        bmp.inputs["Strength"].default_value = bump_strength
        bmp.inputs["Distance"].default_value = 0.04
        nt.links.new(t_b.outputs["Color"], bmp.inputs["Height"])
        nt.links.new(bmp.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def _corrugated_maps(tag, base_rgb, rust_rgb=(0.36, 0.12, 0.05), dust_rgb=(0.58, 0.38, 0.22),
                     seed=10, ridges=18, size=512, rust_amount=0.34, vertical_streaks=0.45):
    """Synthesize weathered painted corrugated steel albedo, roughness, and bump."""
    y = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]

    # Real geometry supplies the vertical corrugation ribs; texture supplies patina, vertical rain/rust streaks & seams!
    n_macro = _fbm(size, size, seed=seed, octaves=4, freq_x=4, freq_y=4)
    n_micro = _fbm(size, size, seed=seed + 7, octaves=4, freq_x=14, freq_y=14)
    n_streak = _fbm(size, size, seed=seed + 13, octaves=3, freq_x=22, freq_y=2)

    seam = np.exp(-((y - 0.5) / 0.008) ** 2) * 0.35 + np.exp(-((y - 0.99) / 0.008) ** 2) * 0.45
    rivet_y = np.abs(((y * 2.0) % 1.0) - 0.03) < 0.009
    rivet_x = np.abs(((x * ridges) % 1.0) - 0.5) < 0.07
    rivets = (rivet_y & rivet_x).astype(np.float32) * 0.30

    rust_mask = (
        (n_macro * 0.65 + n_micro * 0.35) * 0.88
        + n_streak * vertical_streaks * (0.35 + 0.65 * np.clip(y * 1.4 - 0.25, 0.0, 1.0))
        + seam * 0.42
    )
    rust = np.clip((rust_mask - (0.98 - rust_amount)) * 3.6, 0.0, 1.0)

    dust = np.clip((y - 0.62) * 1.5 + (n_micro - 0.5) * 0.28, 0.0, 0.55)

    base = np.array(base_rgb, dtype=np.float32)[None, None, :]
    r_col = np.array(rust_rgb, dtype=np.float32)[None, None, :]
    d_col = np.array(dust_rgb, dtype=np.float32)[None, None, :]

    alb = base * (0.86 + 0.26 * n_macro[..., None])
    alb = alb * (1.0 - rust[..., None]) + r_col * (0.82 + 0.36 * n_micro[..., None]) * rust[..., None]
    alb = alb * (1.0 - dust[..., None]) + d_col * dust[..., None]
    alb *= (1.0 - seam[..., None] * 0.25)
    alb = np.clip(alb, 0.0, 1.0)

    rough = 0.50 + 0.16 * n_micro + 0.34 * rust + 0.24 * dust
    rough = np.clip(rough, 0.30, 0.96)

    bump = np.clip(0.5 + (n_micro - 0.5) * 0.35 + rust * 0.16 - seam * 0.28 + rivets * 0.35, 0.0, 1.0)

    return (
        _np_to_image(f"{tag}_alb", alb, "sRGB"),
        _np_to_image(f"{tag}_rgh", rough, "Non-Color"),
        _np_to_image(f"{tag}_bmp", bump, "Non-Color"),
    )


def _timber_maps(tag="timber", base_rgb=(0.24, 0.14, 0.075), seed=40, size=512):
    y = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    n_grain = _fbm(size, size, seed=seed, octaves=4, freq_x=20, freq_y=4)
    n_fine = _fbm(size, size, seed=seed + 3, octaves=3, freq_x=4, freq_y=28)
    plank_seam = np.exp(-((((x * 6.0) % 1.0) - 0.02) / 0.015) ** 2)
    grain = np.sin((x * 38.0 + n_grain * 4.5) * math.pi) * 0.5 + 0.5
    dust = np.clip(_fbm(size, size, seed=seed + 11, octaves=3, freq_x=5, freq_y=5) * 0.45, 0.0, 0.4)
    base = np.array(base_rgb, dtype=np.float32)[None, None, :]
    alb = base * (0.68 + 0.45 * grain[..., None] * 0.7 + 0.25 * n_fine[..., None])
    alb = alb * (1.0 - dust[..., None] * 0.4) + np.array([0.48, 0.32, 0.19])[None, None, :] * (dust[..., None] * 0.4)
    alb *= (1.0 - plank_seam[..., None] * 0.6)
    rough = np.clip(0.76 + 0.18 * (1.0 - grain) + 0.06 * dust, 0.62, 0.96)
    bump = np.clip(grain * 0.45 + n_fine * 0.25 - plank_seam * 0.55 + 0.2, 0.0, 1.0)
    return (
        _np_to_image(f"{tag}_alb", alb, "sRGB"),
        _np_to_image(f"{tag}_rgh", rough, "Non-Color"),
        _np_to_image(f"{tag}_bmp", bump, "Non-Color"),
    )


def _steel_maps(tag, base_rgb, rust_amt=0.45, hazard=False, seed=80, size=512):
    y = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    n1 = _fbm(size, size, seed=seed, octaves=4, freq_x=6, freq_y=6)
    n2 = _fbm(size, size, seed=seed + 9, octaves=4, freq_x=18, freq_y=18)
    base = np.array(base_rgb, dtype=np.float32)[None, None, :]
    alb = base * (0.76 + 0.38 * n1[..., None])
    if hazard:
        stripe = (((x + y * 0.9) * 10.0) % 1.0) < 0.48
        yel = np.array([0.82, 0.47, 0.04], dtype=np.float32)
        blk = np.array([0.07, 0.065, 0.06], dtype=np.float32)
        alb = np.where(stripe[..., None], yel, blk) * (0.75 + 0.35 * n1[..., None])
    rust = np.clip((n1 * 0.65 + n2 * 0.35 - (0.92 - rust_amt)) * 3.8, 0.0, 1.0)
    alb = alb * (1.0 - rust[..., None]) + np.array([0.33, 0.11, 0.04])[None, None, :] * rust[..., None]
    rough = np.clip(0.38 + 0.25 * n2 + 0.42 * rust, 0.24, 0.94)
    bump = np.clip(0.5 + (n2 - 0.5) * 0.45 + rust * 0.18, 0.0, 1.0)
    return (
        _np_to_image(f"{tag}_alb", alb, "sRGB"),
        _np_to_image(f"{tag}_rgh", rough, "Non-Color"),
        _np_to_image(f"{tag}_bmp", bump, "Non-Color"),
    )


def _sand_maps(size=1024, seed=101):
    y = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    n_macro = _fbm(size, size, seed=seed, octaves=4, freq_x=5, freq_y=5)
    n_fine = _fbm(size, size, seed=seed + 5, octaves=4, freq_x=24, freq_y=24)
    ripples = np.sin((x * 16.0 + n_macro * 3.4) * 2.0 * math.pi) * 0.5 + 0.5
    pebbles = (n_fine > 0.72).astype(np.float32) * (n_fine - 0.72) * 3.0
    c_light = np.array([0.62, 0.36, 0.19], dtype=np.float32)
    c_dark = np.array([0.39, 0.20, 0.10], dtype=np.float32)
    t = np.clip(0.28 + 0.45 * n_macro + 0.18 * ripples - 0.18 * pebbles, 0.0, 1.0)
    alb = c_light * (1.0 - t[..., None]) + c_dark * t[..., None]
    rough = np.clip(0.84 + 0.12 * n_fine - 0.08 * pebbles, 0.72, 0.98)
    bump = np.clip(ripples * 0.42 + n_fine * 0.38 + pebbles * 0.32, 0.0, 1.0)
    return (
        _np_to_image("sand_alb", alb, "sRGB"),
        _np_to_image("sand_rgh", rough, "Non-Color"),
        _np_to_image("sand_bmp", bump, "Non-Color"),
    )


def _canyon_maps(size=512, seed=140):
    y = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    n1 = _fbm(size, size, seed=seed, octaves=4, freq_x=5, freq_y=5)
    n_strat = _fbm(size, size, seed=seed + 11, octaves=3, freq_x=4, freq_y=14)
    # Subtle eroded sandstone ledges (not high-contrast zebra stripes!)
    strata = np.sin((y * 7.5 + n1 * 1.9) * 2.0 * math.pi) * 0.5 + 0.5
    c_hi = np.array([0.74, 0.47, 0.27], dtype=np.float32)
    c_lo = np.array([0.52, 0.28, 0.16], dtype=np.float32)
    mix = np.clip(strata * 0.36 + n_strat * 0.42 + n1 * 0.22, 0.0, 1.0)
    alb = c_hi * (1.0 - mix[..., None]) + c_lo * mix[..., None]
    rough = np.clip(0.86 + 0.11 * n1, 0.80, 0.98)
    bump = np.clip(strata * 0.35 + n_strat * 0.45 + n1 * 0.2, 0.0, 1.0)
    return (
        _np_to_image("canyon_alb", alb, "sRGB"),
        _np_to_image("canyon_rgh", rough, "Non-Color"),
        _np_to_image("canyon_bmp", bump, "Non-Color"),
    )


def _sign_mat(text, bg_rgb=(0.07, 0.13, 0.12), fg_rgb=(0.95, 0.68, 0.18), w=512, h=160, seed=55):
    arr = np.ones((h, w, 3), dtype=np.float32)
    arr[...] = np.array(bg_rgb, dtype=np.float32)
    # Border frame
    pad = 10
    arr[pad:pad + 6, pad:w - pad] = fg_rgb
    arr[h - pad - 6:h - pad, pad:w - pad] = fg_rgb
    arr[pad:h - pad, pad:pad + 6] = fg_rgb
    arr[pad:h - pad, w - pad - 6:w - pad] = fg_rgb
    # Render bitmap text centred
    txt = text.upper()
    scale = min(14, max(6, (w - 60) // max(1, len(txt) * 6)))
    total_w = (len(txt) * 6 - 1) * scale
    ox = (w - total_w) // 2
    oy = (h - 7 * scale) // 2
    for ci, ch in enumerate(txt):
        glyph = FONT_5X7.get(ch, FONT_5X7[" "])
        for ry, row in enumerate(glyph):
            for rx, bit in enumerate(row):
                if bit == "1":
                    y0 = oy + ry * scale
                    x0 = ox + (ci * 6 + rx) * scale
                    arr[y0:y0 + scale, x0:x0 + scale] = fg_rgb
    # Weathering scratches & dust
    noise = _fbm(h, w, seed=seed, octaves=4, freq_x=10, freq_y=4)
    rust = np.clip((noise - 0.66) * 3.8, 0.0, 0.72)
    arr = arr * (1.0 - rust[..., None]) + np.array([0.30, 0.11, 0.05])[None, None, :] * rust[..., None]
    arr *= (0.78 + 0.3 * _fbm(h, w, seed=seed + 3, octaves=3, freq_x=6, freq_y=3)[..., None])
    alb = _np_to_image(f"sign_{text.lower()}", arr, "sRGB")
    mat = bpy.data.materials.new(f"Mat_Sign_{text.upper()}")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.64
    bsdf.inputs["Metallic"].default_value = 0.18
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = alb
    nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def _glass_mat(name, tint=(0.08, 0.14, 0.17), emissive=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*tint, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.15 if emissive is None else 0.0
    bsdf.inputs["Roughness"].default_value = 0.12 if emissive is None else 0.25
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.85
    if emissive is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emissive, 1.0)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def _tarp_mat(name, rgb, seed=99):
    size = 256
    n = _fbm(size, size, seed=seed, octaves=3, freq_x=8, freq_y=8)
    y = np.arange(size)[:, None]
    x = np.arange(size)[None, :]
    weave = (((x // 2) + (y // 2)) % 2).astype(np.float32) * 0.07
    base = np.array(rgb, dtype=np.float32)[None, None, :]
    alb = np.clip(base * (0.76 + 0.34 * n[..., None] + weave[..., None]), 0.0, 1.0)
    alb_img = _np_to_image(f"{name}_alb", alb, "sRGB")
    bmp_img = _np_to_image(f"{name}_bmp", np.clip(0.5 + weave * 3.0 + (n - 0.5) * 0.25, 0, 1), "Non-Color")
    return _make_pbr_mat(name, alb_img, bump_img=bmp_img, metallic=0.0, base_rough=0.86,
                         bump_strength=0.18, scale=(1.2, 1.2, 1.2))


def _brick_maps(size=512, seed=210):
    y = np.linspace(0.0, 1.0, size, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, size, dtype=np.float32)[None, :]
    rows = 12.0
    cols = 6.0
    ri = np.floor(y * rows)
    u = ((x * cols) + 0.5 * (ri % 2.0)) % 1.0
    v = (y * rows) % 1.0
    mortar = (u < 0.05) | (u > 0.95) | (v < 0.08) | (v > 0.92)
    n = _fbm(size, size, seed=seed, octaves=4, freq_x=8, freq_y=8)
    rng = np.random.default_rng(seed)
    brick_var = rng.uniform(0.75, 1.15, (int(rows) + 1, int(cols) + 2)).astype(np.float32)
    bv = brick_var[np.clip(ri.astype(np.int32), 0, int(rows)), np.clip(np.floor(x * cols).astype(np.int32), 0, int(cols))]
    brick_col = np.array([0.46, 0.19, 0.11], dtype=np.float32)[None, None, :] * bv[..., None] * (0.85 + 0.25 * n[..., None])
    mortar_col = np.array([0.52, 0.43, 0.34], dtype=np.float32)[None, None, :] * (0.8 + 0.25 * n[..., None])
    alb = np.where(mortar[..., None], mortar_col, brick_col)
    rough = np.where(mortar, 0.94, 0.84 + 0.1 * n).astype(np.float32)
    bump = np.where(mortar, 0.2, 0.72 + 0.2 * n).astype(np.float32)
    return (
        _np_to_image("brick_alb", alb, "sRGB"),
        _np_to_image("brick_rgh", rough, "Non-Color"),
        _np_to_image("brick_bmp", bump, "Non-Color"),
    )


def build_palette():
    """Create and return the full Scrap Basin material library."""
    mats = {}
    # Weathered corrugated steel panels matching basin.jpg palette
    panel_specs = {
        "teal":   ((0.12, 0.42, 0.44), 0.30, 11),
        "orange": ((0.76, 0.29, 0.06), 0.32, 23),
        "ochre":  ((0.76, 0.50, 0.14), 0.30, 31),
        "rust":   ((0.36, 0.14, 0.07), 0.55, 43),
        "cream":  ((0.68, 0.61, 0.47), 0.34, 59),
        "slate":  ((0.20, 0.28, 0.36), 0.38, 71),
        "crimson":((0.52, 0.13, 0.09), 0.36, 83),
    }
    for k, (rgb, rust_amt, sd) in panel_specs.items():
        alb, rgh, bmp = _corrugated_maps(f"corr_{k}", rgb, seed=sd, ridges=14, rust_amount=rust_amt)
        mats[f"corr_{k}"] = _make_pbr_mat(
            f"Mat_Corr_{k.title()}", alb, rgh, bmp,
            metallic=0.38, bump_strength=0.42, scale=(0.45, 0.45, 0.45),
        )

    # Smooth weathered painted steel (crane, containers, car shells)
    steel_specs = {
        "iron":       ((0.13, 0.11, 0.10), 0.48, False, 102, 0.68),
        "dark_steel": ((0.06, 0.06, 0.065), 0.35, False, 112, 0.72),
        "crane_ochre":((0.58, 0.31, 0.09), 0.52, False, 122, 0.56),
        "rust_heavy": ((0.29, 0.11, 0.05), 0.74, False, 132, 0.42),
        "steel_bare": ((0.38, 0.37, 0.35), 0.28, False, 142, 0.85),
        "cont_teal":  ((0.09, 0.27, 0.29), 0.46, False, 152, 0.45),
        "cont_rust":  ((0.40, 0.15, 0.08), 0.58, False, 162, 0.40),
        "hazard":     ((0.8, 0.45, 0.04),  0.34, True,  172, 0.35),
        "buggy_teal": ((0.09, 0.46, 0.45), 0.14, False, 182, 0.45),
        "buggy_orng": ((0.84, 0.34, 0.06), 0.12, False, 192, 0.35),
        "car_fade_bl":((0.19, 0.29, 0.33), 0.52, False, 202, 0.42),
        "car_fade_rd":((0.42, 0.14, 0.09), 0.55, False, 212, 0.38),
        "car_fade_wh":((0.58, 0.53, 0.43), 0.48, False, 222, 0.36),
        "car_fade_gn":((0.20, 0.29, 0.19), 0.52, False, 232, 0.36),
        "white_enamel":((0.76, 0.71, 0.61),0.26, False, 242, 0.32),
    }
    for k, (rgb, r_amt, haz, sd, met) in steel_specs.items():
        alb, rgh, bmp = _steel_maps(f"st_{k}", rgb, rust_amt=r_amt, hazard=haz, seed=sd)
        mats[k] = _make_pbr_mat(
            f"Mat_{k.title()}", alb, rgh, bmp,
            metallic=met, bump_strength=0.22, scale=(0.6, 0.6, 0.6),
            coat=0.25 if k.startswith("buggy_") else 0.0,
        )

    # Timber, brick, concrete, rubber
    t_alb, t_rgh, t_bmp = _timber_maps("timber", (0.25, 0.15, 0.08), seed=41)
    mats["timber"] = _make_pbr_mat("Mat_Timber", t_alb, t_rgh, t_bmp, metallic=0.0, bump_strength=0.32, scale=(0.8, 0.8, 0.8))

    td_alb, td_rgh, td_bmp = _timber_maps("timber_dark", (0.14, 0.085, 0.048), seed=57)
    mats["timber_dark"] = _make_pbr_mat("Mat_Timber_Dark", td_alb, td_rgh, td_bmp, metallic=0.0, bump_strength=0.36, scale=(0.8, 0.8, 0.8))

    b_alb, b_rgh, b_bmp = _brick_maps()
    mats["brick"] = _make_pbr_mat("Mat_Brick", b_alb, b_rgh, b_bmp, metallic=0.0, bump_strength=0.45, scale=(1.1, 1.1, 1.1))

    c_alb, c_rgh, c_bmp = _steel_maps("concrete", (0.44, 0.38, 0.30), rust_amt=0.14, seed=310)
    mats["concrete"] = _make_pbr_mat("Mat_Concrete", c_alb, c_rgh, c_bmp, metallic=0.0, bump_strength=0.3, scale=(0.9, 0.9, 0.9))

    r_alb, r_rgh, r_bmp = _steel_maps("rubber", (0.04, 0.038, 0.035), rust_amt=0.08, seed=320)
    mats["rubber"] = _make_pbr_mat("Mat_Rubber", r_alb, r_rgh, r_bmp, metallic=0.0, bump_strength=0.25, scale=(2.0, 2.0, 2.0), base_rough=0.88)

    # Terrain & canyon rock
    s_alb, s_rgh, s_bmp = _sand_maps()
    mats["sand"] = _make_pbr_mat("Mat_Sand", s_alb, s_rgh, s_bmp, metallic=0.0, bump_strength=0.48, scale=(0.075, 0.075, 0.075))

    m_alb, m_rgh, m_bmp = _canyon_maps()
    mats["canyon"] = _make_pbr_mat("Mat_Canyon", m_alb, m_rgh, m_bmp, metallic=0.0, bump_strength=0.42, scale=(0.014, 0.014, 0.014))

    # Tarp awnings
    mats["tarp_orange"] = _tarp_mat("Mat_Tarp_Orange", (0.76, 0.31, 0.07), seed=401)
    mats["tarp_cream"] = _tarp_mat("Mat_Tarp_Cream", (0.73, 0.62, 0.42), seed=409)
    mats["tarp_teal"] = _tarp_mat("Mat_Tarp_Teal", (0.14, 0.40, 0.42), seed=417)

    # Scrub sagebrush
    sc_alb, sc_rgh, sc_bmp = _steel_maps("scrub", (0.34, 0.29, 0.13), rust_amt=0.10, seed=450)
    mats["scrub"] = _make_pbr_mat("Mat_Scrub", sc_alb, sc_rgh, sc_bmp, metallic=0.0, bump_strength=0.25, base_rough=0.92)

    # Glass & warm practicals
    mats["glass_dark"] = _glass_mat("Mat_Glass_Dark", tint=(0.04, 0.08, 0.11))
    mats["glass_lit"] = _glass_mat("Mat_Glass_Lit", tint=(0.95, 0.64, 0.22), emissive=(1.0, 0.62, 0.18), strength=3.4)
    mats["lamp_head"] = _glass_mat("Mat_Lamp_Head", tint=(1.0, 0.92, 0.72), emissive=(1.0, 0.88, 0.60), strength=6.0)
    mats["beacon"] = _glass_mat("Mat_Beacon", tint=(1.0, 0.32, 0.05), emissive=(1.0, 0.28, 0.04), strength=5.0)
    mats["cable"] = _make_pbr_mat("Mat_Cable", r_alb, r_rgh, None, metallic=0.2, base_rough=0.72)

    # Hand-painted signs
    mats["sign_bar"] = _sign_mat("BAR", bg_rgb=(0.08, 0.12, 0.12), fg_rgb=(0.96, 0.70, 0.20), seed=501)
    mats["sign_parts"] = _sign_mat("PARTS", bg_rgb=(0.08, 0.18, 0.19), fg_rgb=(0.96, 0.78, 0.32), seed=511)
    mats["sign_fuel"] = _sign_mat("FUEL", bg_rgb=(0.45, 0.09, 0.06), fg_rgb=(0.98, 0.84, 0.42), seed=521)
    mats["sign_water"] = _sign_mat("WATER", bg_rgb=(0.07, 0.21, 0.24), fg_rgb=(0.92, 0.92, 0.85), seed=531)
    mats["sign_f04"] = _sign_mat("F-04", bg_rgb=(0.09, 0.27, 0.29), fg_rgb=(0.92, 0.84, 0.62), seed=541)

    return mats

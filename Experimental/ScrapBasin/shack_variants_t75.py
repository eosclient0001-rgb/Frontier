"""Scrap Basin T75 — Bare Photorealistic Shack Architectural Variations (ZERO props).

Builds 4 distinct prop-free bare shacks reusing T74's verified 4K Quixel Megascans palette
with directional wood-grain orientation (vertical vs horizontal), sealed door header stops,
and softer galvanized specular sheen:

  1. GableLonghouse_T75   — Long 3-bay house (8.4x3.4m), steep 22 deg '^' gable roof w/ ridge cap,
                            squat 0.58m stub supports on heavy stone blocks.
  2. TShapeCross_T75      — True T-shaped layout (7.6x3.0m rear bar + 3.4x3.8m projecting stem),
                            cross '^' gable roofs (18 deg + 20 deg), medium 1.40m V-braced stilts.
  3. SlopeButterfly_T75   — Split-wing house on real sloped terrain, tall downhill stilts (2.65m
                            w/ double cross-bracing) down to short uphill stilts (0.75m),
                            contrasting opposing roof angles (steep +25 deg vs inverted -11 deg).
  4. LCompoundSteep_T75   — Long L-shaped compound (7.8m main bar + 3.6m forward wing),
                            low 7 deg shed roof vs steep 28 deg '^' A-frame wing, stepped supports
                            (1.00m low deck transitioning to 2.15m high bay).

Usage:
  SHACK_T75_MODE=lineup|tshape|long|slope|lcompound|all \
    LD_LIBRARY_PATH=/tmp/bpy-stubs /tmp/blender-venv/bin/python -u Experimental/ScrapBasin/shack_variants_t75.py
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
from quixel_materials import get_simple_pbr  # noqa: E402

# Soften raw galvanized zinc sheen slightly so low-sun rear shots don't glare like chrome.
_AXIS_TIMBER_CACHE: dict[tuple[str, str], bpy.types.Material] = {}


def _tune_galv_roughness() -> None:
    for mk in ("T74_GalvBleach", "T74_SeamZinc", "T74_GalvRust"):
        mat = t74.get_t74_mat(mk)
        if not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "MAP_RANGE" and abs(node.inputs["To Min"].default_value - 0.38) < 0.12:
                node.inputs["To Min"].default_value = 0.50
                node.inputs["To Max"].default_value = 0.94
            if node.type == "BSDF_PRINCIPLED":
                # Keep subtle metallic hint without mirror-hot corners
                node.inputs["Specular IOR Level"].default_value = 0.36


def get_axis_timber_mat(tone: str = "silvered", axis: str = "v") -> bpy.types.Material:
    """Axis-aware sun-cracked desert timber ('v' vertical posts/doors, 'h' horizontal decks/rails/siding)."""
    key = (tone, axis)
    if key in _AXIS_TIMBER_CACHE and _AXIS_TIMBER_CACHE[key].name in bpy.data.materials:
        return _AXIS_TIMBER_CACHE[key]

    pal = {
        "silvered":  ((0.185, 0.165, 0.140), (0.095, 0.082, 0.068)),
        "weathered": ((0.145, 0.114, 0.082), (0.072, 0.054, 0.036)),
        "dark_post": ((0.098, 0.074, 0.052), (0.045, 0.032, 0.022)),
        "dry_pine":  ((0.215, 0.166, 0.110), (0.120, 0.088, 0.056)),
    }[tone]

    mat = bpy.data.materials.new(name=f"T75_Timber_{tone}_{axis}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    geom = nt.nodes.new("ShaderNodeNewGeometry")
    info = nt.nodes.new("ShaderNodeObjectInfo")
    mp = nt.nodes.new("ShaderNodeMapping")
    if axis == "v":
        mp.inputs["Scale"].default_value = (13.0, 13.0, 1.7)
    else:
        mp.inputs["Scale"].default_value = (1.7, 1.7, 13.0)
    nt.links.new(geom.outputs["Position"], mp.inputs["Vector"])

    n_coarse = nt.nodes.new("ShaderNodeTexNoise")
    n_coarse.inputs["Scale"].default_value = 2.6
    n_coarse.inputs["Detail"].default_value = 12.0
    n_coarse.inputs["Roughness"].default_value = 0.74
    n_coarse.inputs["Distortion"].default_value = 0.22
    nt.links.new(mp.outputs["Vector"], n_coarse.inputs["Vector"])

    n_fine = nt.nodes.new("ShaderNodeTexNoise")
    n_fine.inputs["Scale"].default_value = 17.0
    n_fine.inputs["Detail"].default_value = 14.0
    n_fine.inputs["Roughness"].default_value = 0.80
    nt.links.new(mp.outputs["Vector"], n_fine.inputs["Vector"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*pal[1], 1.0)
    mix.inputs["B"].default_value = (*pal[0], 1.0)
    nt.links.new(n_coarse.outputs["Fac"], mix.inputs["Factor"])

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

    _AXIS_TIMBER_CACHE[key] = mat
    return mat


def _finish_local(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material,
                  parent: bpy.types.Object, smooth: bool = False,
                  loc=(0, 0, 0), rot=(0, 0, 0)) -> bpy.types.Object:
    return t74._finish(name, bm, mat, parent, smooth=smooth, loc=loc, rot=rot)


def _new_collection_root(name: str, loc=(0, 0, 0), rot_z: float = 0.0):
    coll = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(coll)
    root = bpy.data.objects.new(name, None)
    root.location = loc
    root.rotation_euler = (0, 0, rot_z)
    coll.objects.link(root)
    return root, coll


def _build_sealed_door(name: str, coll, parent, origin: Vector, yaw: float,
                       width: float = 0.96, height: float = 2.08, ajar_deg: float = 24.0,
                       rng: random.Random | None = None) -> None:
    """Slightly ajar plank door with tight interior header stop (no top-hinge sky pinhole!)."""
    t74._build_ajar_door(name, coll, parent, origin, yaw, width=width, height=height, ajar_deg=ajar_deg, rng=rng)
    # Add overlapping dark timber top jamb stop behind the door header
    bm = bmesh.new()
    t74._box(bm, (width + 0.14, 0.12, 0.14), (0.0, -0.06, height + 0.02), bevel=0.004)
    _finish_local(f"{name}_HeaderStop", bm, get_axis_timber_mat("dark_post", "h"), parent, loc=origin, rot=(0, 0, yaw))


def _build_stilt_platform(name: str, coll, parent, x0: float, x1: float, y0: float, y1: float,
                          deck_z: float, xs: list[float], ys: list[float],
                          ground_z_fn=lambda x, y: 0.0, add_braces: bool = True,
                          rng: random.Random | None = None) -> None:
    """Variable-length timber stilts grounded cleanly to ground_z_fn(x, y) + bearers + joists + plank deck."""
    r = rng or random.Random(7)
    bm_post = bmesh.new()
    bm_horiz = bmesh.new()
    bm_deck = bmesh.new()
    bm_conc = bmesh.new()
    bm_bolt = bmesh.new()

    post_h = {}
    for px in xs:
        for py in ys:
            gz = ground_z_fn(px, py)
            stilt_len = max(0.28, (deck_z - 0.18) - gz)
            post_h[(px, py)] = (gz, stilt_len)
            # Sunk rough dark stone footing block centered on exact terrain height
            t74._box(bm_conc, (0.44 + r.random() * 0.06, 0.44 + r.random() * 0.06, 0.34),
                     (px, py, gz + 0.01), rot=(0, 0, (r.random() - 0.5) * 0.14), bevel=0.020)
            t74._box(bm_bolt, (0.185, 0.185, 0.055), (px, py, gz + 0.18))
            t74._box(bm_post, (0.155, 0.155, stilt_len),
                     (px, py, gz + 0.18 + stilt_len * 0.5),
                     rot=((r.random() - 0.5) * 0.018, (r.random() - 0.5) * 0.018, (r.random() - 0.5) * 0.04),
                     bevel=0.008)
            # Gusset collar at top bearing
            t74._box(bm_post, (0.215, 0.215, 0.13), (px, py, deck_z - 0.26), bevel=0.005)
            # Diagonal V-braces on outer bays (skip on ultra-short <0.52m stubs)
            if add_braces and stilt_len >= 0.58:
                br_drop = min(stilt_len * 0.62, 0.92)
                bz_low = deck_z - 0.24 - br_drop
                # Brace toward interior X
                dx = 0.62 if px == xs[0] else (-0.62 if px == xs[-1] else 0.0)
                if dx != 0.0 and (x1 - x0) > 1.2:
                    t74._beam_between(bm_post, Vector((px, py, bz_low)),
                                      Vector((px + dx, py, deck_z - 0.21)), 0.072, 0.078)
                dy = 0.56 if py == ys[0] else (-0.56 if py == ys[-1] else 0.0)
                if dy != 0.0 and (y1 - y0) > 1.2:
                    t74._beam_between(bm_post, Vector((px, py, bz_low)),
                                      Vector((px, py + dy, deck_z - 0.21)), 0.072, 0.078)

    # Tall downhill X-bracing between adjacent stilts whenever span posts exceed 1.72m!
    if add_braces:
        for iy, py in enumerate(ys):
            for ix in range(len(xs) - 1):
                xa, xb = xs[ix], xs[ix + 1]
                gza, ha = post_h[(xa, py)]
                gzb, hb = post_h[(xb, py)]
                if min(ha, hb) >= 1.65:
                    za0, zb0 = gza + 0.34, gzb + 0.34
                    za1, zb1 = deck_z - 0.32, deck_z - 0.32
                    t74._beam_between(bm_post, Vector((xa, py, za0)), Vector((xb, py, zb1)), 0.056, 0.068)
                    t74._beam_between(bm_post, Vector((xa, py, za1)), Vector((xb, py, zb0)), 0.056, 0.068)
        for ix, px in enumerate(xs):
            for iy in range(len(ys) - 1):
                ya, yb = ys[iy], ys[iy + 1]
                gza, ha = post_h[(px, ya)]
                gzb, hb = post_h[(px, yb)]
                if min(ha, hb) >= 1.65:
                    za0, zb0 = gza + 0.34, gzb + 0.34
                    za1, zb1 = deck_z - 0.32, deck_z - 0.32
                    t74._beam_between(bm_post, Vector((px, ya, za0)), Vector((px, yb, zb1)), 0.056, 0.068)
                    t74._beam_between(bm_post, Vector((px, ya, za1)), Vector((px, yb, zb0)), 0.056, 0.068)

    # Heavy perimeter & internal timber girder bearers running along X
    for py in ys:
        t74._box(bm_horiz, (x1 - x0 + 0.16, 0.16, 0.20), ((x0 + x1) * 0.5, py, deck_z - 0.16), bevel=0.008)
    # Cross joists spaced every ~0.48m along X
    n_j = max(4, int((x1 - x0) / 0.48) + 1)
    for i in range(n_j):
        jx = x0 + (i / (n_j - 1)) * (x1 - x0)
        t74._box(bm_horiz, (0.075, y1 - y0 + 0.10, 0.145), (jx, (y0 + y1) * 0.5, deck_z - 0.045), bevel=0.005)
    # Gapped weathered deck planks running along X (horizontal grain!)
    n_p = max(6, int((y1 - y0) / 0.185))
    pw = (y1 - y0) / n_p
    for i in range(n_p):
        py = y0 + (i + 0.5) * pw
        t74._box(bm_deck, (x1 - x0 + 0.14 + (r.random() - 0.5) * 0.06, pw - 0.015, 0.042),
                 ((x0 + x1) * 0.5 + (r.random() - 0.5) * 0.03, py, deck_z + 0.025 + (r.random() - 0.5) * 0.006),
                 bevel=0.004)

    _finish_local(f"{name}_Stilts", bm_post, get_axis_timber_mat("weathered", "v"), parent)
    _finish_local(f"{name}_Bearers", bm_horiz, get_axis_timber_mat("dark_post", "h"), parent)
    _finish_local(f"{name}_Deck", bm_deck, get_axis_timber_mat("silvered", "h"), parent)
    _finish_local(f"{name}_Footings", bm_conc, get_simple_pbr("T75_Footing", (0.16, 0.13, 0.10), rough=0.96, bump_strength=0.55, bump_scale=22), parent)
    _finish_local(f"{name}_Bolts", bm_bolt, t74.get_t74_mat("T74_CorTen_Char"), parent)


def _build_stair(name: str, coll, parent, x_center: float, y_top: float, z_top: float,
                 width: float = 1.24, dir_y: float = 1.0, ground_z_fn=lambda x, y: 0.0) -> None:
    """Rough timber stair automatically sized to exact drop from z_top down to ground_z_fn."""
    bm_s = bmesh.new()
    bm_t = bmesh.new()
    # Iteratively approximate run length for natural ~38 deg rise/run
    gz = ground_z_fn(x_center, y_top + dir_y * 1.6)
    drop = max(0.35, z_top - gz)
    run = max(0.55, drop * 1.18)
    gz = ground_z_fn(x_center, y_top + dir_y * run)
    drop = max(0.35, z_top - gz)
    run = max(0.55, drop * 1.18)
    steps = max(2, int(round(drop / 0.23)))
    for sx in (x_center - width * 0.5, x_center + width * 0.5):
        t74._beam_between(bm_s, Vector((sx, y_top, z_top - 0.08)),
                          Vector((sx, y_top + dir_y * run, gz + 0.02)), 0.068, 0.165)
    for k in range(steps):
        frac = (k + 0.6) / steps
        t74._box(bm_t, (width + 0.08, 0.24, 0.045),
                 (x_center, y_top + dir_y * run * frac, z_top - drop * frac + 0.025), bevel=0.005)
    _finish_local(f"{name}_Stringers", bm_s, get_axis_timber_mat("weathered", "h"), parent)
    _finish_local(f"{name}_Treads", bm_t, get_axis_timber_mat("silvered", "h"), parent)


def _build_railing(name: str, coll, parent, p0: Vector, p1: Vector, z_deck: float, height: float = 0.88) -> None:
    """Outer-face nailed deck railing (zero Z-fighting at post intersections!)."""
    bm_v = bmesh.new()
    bm_h = bmesh.new()
    d = p1 - p0
    length = d.length
    n_post = max(2, int(round(length / 1.15)) + 1)
    perp = Vector((-d.y, d.x, 0.0)).normalized()
    for i in range(n_post):
        pt = p0.lerp(p1, i / (n_post - 1))
        t74._box(bm_v, (0.085, 0.085, height + 0.04), (pt.x, pt.y, z_deck + height * 0.5), bevel=0.004)
    for hz in (height * 0.48, height - 0.05):
        a = p0 + perp * 0.058 + Vector((0, 0, z_deck + hz))
        b = p1 + perp * 0.058 + Vector((0, 0, z_deck + hz))
        t74._beam_between(bm_h, a, b, 0.040, 0.088)
    _finish_local(f"{name}_Posts", bm_v, get_axis_timber_mat("weathered", "v"), parent)
    _finish_local(f"{name}_Rails", bm_h, get_axis_timber_mat("silvered", "h"), parent)


def _build_gable_roof(name: str, coll, parent, center: Vector, length: float, span: float,
                      pitch_deg: float, axis: str = "x", rng: random.Random | None = None,
                      ov_end: float = 0.44, ov_eave: float = 0.52, n_sheets_per_side: int = 8) -> float:
    """Real '^' pitched gable roof with exposed rafters, ridge beam, purlins, staggered tin & V ridge cap!

    axis='x' -> ridge runs along X (slopes face +Y and -Y).
    axis='y' -> ridge runs along Y (slopes face -X and +X).
    center.z -> eave plate elevation (top of walls). Returns ridge peak Z above center.z.
    """
    r = rng or random.Random(21)
    pitch = math.radians(pitch_deg)
    half_s = span * 0.5
    rise = half_s * math.tan(pitch)

    r_root = bpy.data.objects.new(name, None)
    r_root.parent = parent
    r_root.location = center
    if axis == "y":
        r_root.rotation_euler = (0.0, 0.0, math.pi * 0.5)
    coll.objects.link(r_root)

    bm_t = bmesh.new()
    # Exposed ridge beam running full length
    t74._box(bm_t, (length + ov_end * 2 + 0.16, 0.095, 0.18), (0.0, 0.0, rise - 0.08), bevel=0.005)
    n_raf = max(5, int(length / 0.80) + 1)
    for i in range(n_raf):
        rx = -length * 0.5 - ov_end * 0.8 + (i / (n_raf - 1)) * (length + ov_end * 1.6)
        eave_z = -ov_eave * math.tan(pitch) - 0.08
        t74._beam_between(bm_t, Vector((rx, 0.0, rise - 0.08)), Vector((rx, half_s + ov_eave, eave_z)), 0.068, 0.135)
        t74._beam_between(bm_t, Vector((rx, 0.0, rise - 0.08)), Vector((rx, -half_s - ov_eave, eave_z)), 0.068, 0.135)
        # Collar tie under ridge
        if i % 2 == 0 and half_s > 0.9:
            t_z = rise * 0.35
            t_y = half_s * 0.65
            t74._box(bm_t, (0.055, t_y * 2.0, 0.095), (rx, 0.0, t_z), bevel=0.004)
    # Purlins on both slopes
    slope_len = (half_s + ov_eave) / math.cos(pitch)
    for side in (1.0, -1.0):
        for frac in (0.14, 0.48, 0.82):
            ly = side * frac * (half_s + ov_eave)
            lz = rise - abs(ly) * math.tan(pitch) + 0.005
            t74._box(bm_t, (length + ov_end * 2 + 0.25, 0.072, 0.052),
                     (0.0, ly, lz), rot=(-side * pitch, 0.0, 0.0), bevel=0.004)
    _finish_local(f"{name}_Rafters", bm_t, get_axis_timber_mat("dark_post", "h"), r_root)

    # Staggered overlapping corrugated sheets on BOTH slopes (front +Y slopes down -> Rx(90-pitch); back -Y -> Rx(90+pitch)!)
    sw = (length + ov_end * 2 + 0.18) / n_sheets_per_side
    for side in (1.0, -1.0):
        for i in range(n_sheets_per_side):
            sx = -(length + ov_end * 2 + 0.18) * 0.5 + (i + 0.5) * sw
            extra = (r.random() - 0.35) * 0.20
            sd = slope_len + extra + 0.08
            cy = side * (half_s + ov_eave + extra) * 0.5
            cz = rise - abs(cy) * math.tan(pitch) + 0.068 + (i % 2) * 0.018
            mk = r.choice(t74.ROOF_POOL_METAL)
            prof = r.choice(("sinusoid", "sinusoid", "box_rib"))
            t74._warped_corrugated_sheet(
                f"{name}_S{'F' if side > 0 else 'B'}{i}", coll, r_root,
                width=sw + 0.09, height=sd, mat_key=mk,
                loc=(sx, cy, cz),
                rot=(math.pi * 0.5 - side * pitch + (r.random() - 0.5) * 0.012,
                     (r.random() - 0.5) * 0.014, (r.random() - 0.5) * 0.012),
                horizontal=False, profile=prof, rib_depth=0.036, rib_pitch=0.145,
                bow=0.016 + r.random() * 0.016, corner_curl=0.020 + r.random() * 0.018, rng=r,
            )

    # Corrugated metal bent ridge cap sealing the '^' apex cleanly!
    bm_cap = bmesh.new()
    cap_len = length + ov_end * 2 + 0.24
    flange = 0.24
    for side in (1.0, -1.0):
        fy = side * flange * 0.5 * math.cos(pitch)
        fz = rise + 0.105 - flange * 0.5 * math.sin(pitch)
        t74._box(bm_cap, (cap_len, flange, 0.016), (0.0, fy, fz),
                 rot=(-side * pitch, 0.0, 0.0), bevel=0.002)
    _finish_local(f"{name}_RidgeCap", bm_cap, t74.get_t74_mat(r.choice(t74.ROOF_POOL_METAL)), r_root)
    return rise


def _build_gable_end_triangle(name: str, coll, parent, center: Vector, span: float, pitch_deg: float,
                              axis: str = "x", wall_drop: float = 0.12) -> None:
    """Vertical rough-plank triangular gable wall sealing '^' roof end cleanly."""
    pitch = math.radians(pitch_deg)
    half_s = span * 0.5
    rise = half_s * math.tan(pitch)
    bm = bmesh.new()
    n_b = max(10, int(span / 0.19))
    ds = span / n_b
    for i in range(n_b):
        sc = -half_s + (i + 0.5) * ds
        ht = (half_s - abs(sc)) * math.tan(pitch) + wall_drop + 0.04
        if ht <= 0.04:
            continue
        zc = center.z - wall_drop + ht * 0.5
        if axis == "x":
            t74._box(bm, (0.044, ds - 0.008, ht), (center.x, center.y + sc, zc), bevel=0.004)
        else:
            t74._box(bm, (ds - 0.008, 0.044, ht), (center.x + sc, center.y, zc), bevel=0.004)
    _finish_local(name, bm, get_axis_timber_mat("weathered", "v"), parent)


def _build_shed_roof(name: str, coll, parent, center: Vector, width: float, depth: float,
                     pitch_deg: float, high_side: str = "front",
                     ov_x: float = 0.44, ov_f: float = 0.52, ov_b: float = 0.42,
                     n_sheets: int = 8, rng: random.Random | None = None) -> None:
    """Single-pitch mono-shed roof with flexible pitch angle & slope side ('front' or 'back')."""
    r = rng or random.Random(31)
    slope_rad = math.radians(pitch_deg) if high_side == "front" else -math.radians(pitch_deg)
    # Reuse T74's verified exposed rafter + purlin + staggered sheet builder
    t74._build_roof_assembly(name, coll, parent, center, width=width + ov_x * 0.5, depth=depth,
                             slope_rad=slope_rad, rng=r, overhang_f=ov_f, overhang_b=ov_b, n_sheets=n_sheets)


def _build_shed_wedges(name: str, coll, parent, xs: list[float], y0: float, y1: float,
                       z_at_y0: float, z_at_y1: float) -> None:
    bm = bmesh.new()
    z_min = min(z_at_y0, z_at_y1) - 0.14
    n_b = max(12, int((y1 - y0) / 0.22))
    dy = (y1 - y0) / n_b
    for gx in xs:
        for i in range(n_b):
            t = (i + 0.5) / n_b
            yc = y0 + (i + 0.5) * dy
            zt = z_at_y0 + (z_at_y1 - z_at_y0) * t + 0.06
            ht = zt - z_min
            if ht > 0.05:
                t74._box(bm, (0.044, dy - 0.008, ht), (gx, yc, z_min + ht * 0.5), bevel=0.004)
    _finish_local(name, bm, get_axis_timber_mat("weathered", "v"), parent)


def _add_dark_floor(name: str, parent, x0: float, x1: float, y0: float, y1: float, z: float) -> None:
    bm = bmesh.new()
    t74._box(bm, (x1 - x0 - 0.08, y1 - y0 - 0.08, 0.02), ((x0 + x1) * 0.5, (y0 + y1) * 0.5, z + 0.015))
    _finish_local(name, bm, get_axis_timber_mat("dark_post", "h"), parent)


# ==============================================================================
# VARIANT 1: LONG 3-BAY GABLE ('^') HOUSE WITH SQUAT STUB SUPPORTS
# ==============================================================================
def build_long_gable_house(name: str = "GableLonghouse_T75", loc=(0, 0, 0), rot_z: float = 0.0, seed: int = 101):
    rng = random.Random(seed)
    root, coll = _new_collection_root(name, loc=loc, rot_z=rot_z)
    z0 = 0.58  # Low squat supports!
    x0, x1 = -4.20, 4.20   # 8.4m LONG 3-bay house!
    y0, y1 = -1.70, 1.70   # 3.4m deep + 1.15m front porch
    yp = 2.85
    h_wall = 2.55

    xs = [-4.05, -2.05, 0.0, 2.05, 4.05]
    ys = [-1.58, 1.58, 2.72]
    _build_stilt_platform(f"{name}_Base", coll, root, x0, x1, y0, yp, z0, xs, ys, add_braces=False, rng=rng)
    _add_dark_floor(f"{name}_InFloor", root, x0, x1, y0, y1, z0)
    _build_stair(f"{name}_Steps", coll, root, x_center=-1.20, y_top=yp + 0.05, z_top=z0, width=1.40, dir_y=1.0)

    # Full front porch posts supporting extended gable eaves!
    bm_p = bmesh.new()
    for px in xs:
        t74._box(bm_p, (0.125, 0.125, h_wall + 0.06), (px, yp - 0.12, z0 + h_wall * 0.5), bevel=0.006)
    t74._box(bm_p, (x1 - x0 + 0.25, 0.13, 0.15), (0.0, yp - 0.12, z0 + h_wall - 0.06), bevel=0.005)
    _finish_local(f"{name}_PorchPosts", bm_p, get_axis_timber_mat("weathered", "v"), root)

    # Simple segmented porch railings leaving wide stair opening around x=-1.20
    _build_railing(f"{name}_RailL", coll, root, Vector((-4.05, yp - 0.12, 0)), Vector((-1.95, yp - 0.12, 0)), z0)
    _build_railing(f"{name}_RailR", coll, root, Vector((-0.45, yp - 0.12, 0)), Vector((4.05, yp - 0.12, 0)), z0)

    # Walls: 8.4m long front with 1 ajar door + 3 varied windows!
    t74._wall_patchwork(f"{name}_Front", coll, root, 8.40, h_wall, Vector((0, y1, z0)), 0.0,
                        openings=[(-1.68, -0.72, 0.0, 2.08), (-3.55, -2.35, 0.90, 1.82),
                                  (0.25, 1.55, 0.90, 1.86), (2.40, 3.50, 0.94, 1.80)],
                        rng=rng, split_x=7, split_z=2)
    _build_sealed_door(f"{name}_Door", coll, root, Vector((-1.20, y1, z0)), 0.0, rng=rng)
    t74._build_shack_window(f"{name}_FW1", coll, root, Vector((-2.95, y1, z0 + 1.36)), 0.0, 1.20, 0.92, "mesh", rng)
    t74._build_shack_window(f"{name}_FW2", coll, root, Vector((0.90, y1, z0 + 1.38)), 0.0, 1.30, 0.96, "barred_glass", rng)
    t74._build_shack_window(f"{name}_FW3", coll, root, Vector((2.95, y1, z0 + 1.37)), 0.0, 1.10, 0.86, "boarded", rng)

    t74._wall_patchwork(f"{name}_Back", coll, root, 8.40, h_wall, Vector((0, y0, z0)), math.pi,
                        openings=[(-2.8, -1.6, 1.05, 1.75), (1.4, 2.6, 0.96, 1.80)],
                        rng=rng, split_x=7, split_z=2)
    t74._build_shack_window(f"{name}_BW1", coll, root, Vector((2.20, y0, z0 + 1.40)), math.pi, 1.20, 0.70, "mesh", rng)
    t74._build_shack_window(f"{name}_BW2", coll, root, Vector((-2.00, y0, z0 + 1.38)), math.pi, 1.20, 0.84, "barred_glass", rng)

    t74._wall_patchwork(f"{name}_Left", coll, root, 3.40, h_wall, Vector((x0, 0, z0)), math.pi * 0.5,
                        openings=[(-0.55, 0.55, 0.92, 1.78)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_LW", coll, root, Vector((x0, 0, z0 + 1.35)), math.pi * 0.5, 1.10, 0.86, "barred_glass", rng)

    t74._wall_patchwork(f"{name}_Right", coll, root, 3.40, h_wall, Vector((x1, 0, z0)), -math.pi * 0.5,
                        openings=[(-0.52, 0.52, 0.95, 1.72)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_RW", coll, root, Vector((x1, 0, z0 + 1.34)), -math.pi * 0.5, 1.04, 0.77, "boarded", rng)

    # Steep 22 deg '^' gable roof spanning the entire 8.4m house + porch shelter!
    # Center ridge over the house body (y=+0.45 offset shifts front slope smoothly over veranda!)
    pitch_deg = 22.0
    _build_gable_roof(f"{name}_Roof", coll, root, Vector((0.0, 0.0, z0 + h_wall + 0.02)),
                      length=8.40, span=3.40, pitch_deg=pitch_deg, axis="x",
                      rng=rng, ov_end=0.52, ov_eave=0.45, n_sheets_per_side=12)
    _build_gable_end_triangle(f"{name}_GableL", coll, root, Vector((x0, 0.0, z0 + h_wall)), 3.40, pitch_deg, axis="x")
    _build_gable_end_triangle(f"{name}_GableR", coll, root, Vector((x1, 0.0, z0 + h_wall)), 3.40, pitch_deg, axis="x")
    # Flat low-angle lean-to veranda awning tucked cleanly under the front eave at 9 deg!
    _build_shed_roof(f"{name}_PorchRoof", coll, root, Vector((0.0, 2.24, z0 + h_wall - 0.16)),
                     width=8.40, depth=1.18, pitch_deg=8.0, high_side="back",
                     ov_x=0.32, ov_f=0.34, ov_b=0.14, n_sheets=10, rng=rng)
    return root, coll


# ==============================================================================
# VARIANT 2: TRUE T-SHAPED CROSS-GABLE ('^' + '^') HOUSE, MEDIUM 1.40m STILTS
# ==============================================================================
def build_tshape_house(name: str = "TShapeCross_T75", loc=(0, 0, 0), rot_z: float = 0.0, seed: int = 202):
    rng = random.Random(seed)
    root, coll = _new_collection_root(name, loc=loc, rot_z=rot_z)
    z0 = 1.40  # Medium stilts!
    h_wall = 2.62

    # Rear horizontal bar of the T: X in [-3.80, +3.80] (7.6m), Y in [-2.60, +0.40] (3.0m)
    bx0, bx1, by0, by1 = -3.80, 3.80, -2.60, 0.40
    # Forward projecting stem of the T: X in [-1.70, +1.70] (3.4m), Y in [0.40, +4.00] (3.6m) + porch (+1.0m)
    sx0, sx1, sy0, sy1, syp = -1.70, 1.70, 0.40, 3.80, 4.90

    _build_stilt_platform(f"{name}_BarBase", coll, root, bx0, bx1, by0, by1, z0,
                          [-3.62, -1.70, 0.0, 1.70, 3.62], [-2.44, 0.24], add_braces=True, rng=rng)
    _build_stilt_platform(f"{name}_StemBase", coll, root, sx0, sx1, sy0, syp, z0,
                          [-1.56, 1.56], [1.95, 3.68, 4.74], add_braces=True, rng=rng)
    _add_dark_floor(f"{name}_BarFloor", root, bx0, bx1, by0, by1, z0)
    _add_dark_floor(f"{name}_StemFloor", root, sx0, sx1, sy0, sy1, z0)
    _build_stair(f"{name}_FrontStairs", coll, root, x_center=0.0, y_top=syp + 0.05, z_top=z0, width=1.42, dir_y=1.0)

    # Stem porch posts supporting projecting gable overhang
    bm_p = bmesh.new()
    for px in (-1.56, 1.56):
        t74._box(bm_p, (0.14, 0.14, h_wall + 0.04), (px, syp - 0.16, z0 + h_wall * 0.5), bevel=0.006)
    t74._box(bm_p, (3.40, 0.14, 0.16), (0.0, syp - 0.16, z0 + h_wall - 0.04), bevel=0.005)
    _finish_local(f"{name}_StemPosts", bm_p, get_axis_timber_mat("weathered", "v"), root)
    _build_railing(f"{name}_SRailL", coll, root, Vector((-1.56, 3.80, 0)), Vector((-1.56, syp - 0.16, 0)), z0)
    _build_railing(f"{name}_SRailR", coll, root, Vector((1.56, 3.80, 0)), Vector((1.56, syp - 0.16, 0)), z0)

    # Rear crossbar walls
    t74._wall_patchwork(f"{name}_BarBack", coll, root, 7.60, h_wall, Vector((0, by0, z0)), math.pi,
                        openings=[(-2.9, -1.7, 0.95, 1.80), (1.7, 2.9, 0.95, 1.80)], rng=rng, split_x=6, split_z=2)
    t74._build_shack_window(f"{name}_BBW1", coll, root, Vector((-2.30, by0, z0 + 1.38)), math.pi, 1.20, 0.85, "barred_glass", rng)
    t74._build_shack_window(f"{name}_BBW2", coll, root, Vector((2.30, by0, z0 + 1.38)), math.pi, 1.20, 0.85, "mesh", rng)

    # Exposed front cheeks flanking the T-stem!
    for side, wx in (("L", -2.75), ("R", 2.75)):
        t74._wall_patchwork(f"{name}_Cheek{side}", coll, root, 2.10, h_wall, Vector((wx, by1, z0)), 0.0,
                            openings=[(-0.48, 0.48, 0.92, 1.78)], rng=rng, split_x=2, split_z=2)
        t74._build_shack_window(f"{name}_CheekW{side}", coll, root, Vector((wx, by1, z0 + 1.35)), 0.0,
                                0.96, 0.86, "barred_glass" if side == "L" else "boarded", rng)

    t74._wall_patchwork(f"{name}_BarLeft", coll, root, 3.00, h_wall, Vector((bx0, -1.10, z0)), math.pi * 0.5,
                        openings=[(-0.50, 0.50, 0.95, 1.75)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_BLW", coll, root, Vector((bx0, -1.10, z0 + 1.35)), math.pi * 0.5, 1.00, 0.80, "mesh", rng)
    t74._wall_patchwork(f"{name}_BarRight", coll, root, 3.00, h_wall, Vector((bx1, -1.10, z0)), -math.pi * 0.5,
                        openings=[(-0.50, 0.50, 0.95, 1.75)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_BRW", coll, root, Vector((bx1, -1.10, z0 + 1.35)), -math.pi * 0.5, 1.00, 0.80, "barred_glass", rng)

    # Projecting stem walls
    t74._wall_patchwork(f"{name}_StemFront", coll, root, 3.40, h_wall, Vector((0, sy1, z0)), 0.0,
                        openings=[(-0.48, 0.48, 0.0, 2.08)], rng=rng, split_x=3, split_z=2)
    _build_sealed_door(f"{name}_StemDoor", coll, root, Vector((0.0, sy1, z0)), 0.0, rng=rng)

    t74._wall_patchwork(f"{name}_StemLeft", coll, root, 3.40, h_wall, Vector((sx0, 2.10, z0)), math.pi * 0.5,
                        openings=[(-0.55, 0.55, 0.94, 1.82)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_SLW", coll, root, Vector((sx0, 2.10, z0 + 1.38)), math.pi * 0.5, 1.10, 0.88, "barred_glass", rng)

    t74._wall_patchwork(f"{name}_StemRight", coll, root, 3.40, h_wall, Vector((sx1, 2.10, z0)), -math.pi * 0.5,
                        openings=[(-0.55, 0.55, 0.94, 1.82)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_SRW", coll, root, Vector((sx1, 2.10, z0 + 1.38)), -math.pi * 0.5, 1.10, 0.88, "mesh", rng)

    # True CROSS-GABLE '^' ROOFS (rear bar axis='x' @ 19 deg; front stem axis='y' @ 22 deg running over porch!)
    bar_pitch = 19.0
    stem_pitch = 22.0
    _build_gable_roof(f"{name}_BarRoof", coll, root, Vector((0.0, -1.10, z0 + h_wall + 0.02)),
                      length=7.60, span=3.00, pitch_deg=bar_pitch, axis="x",
                      rng=rng, ov_end=0.45, ov_eave=0.42, n_sheets_per_side=10)
    _build_gable_end_triangle(f"{name}_BarGableL", coll, root, Vector((bx0, -1.10, z0 + h_wall)), 3.00, bar_pitch, axis="x")
    _build_gable_end_triangle(f"{name}_BarGableR", coll, root, Vector((bx1, -1.10, z0 + h_wall)), 3.00, bar_pitch, axis="x")

    _build_gable_roof(f"{name}_StemRoof", coll, root, Vector((0.0, 1.82, z0 + h_wall + 0.04)),
                      length=6.00, span=3.40, pitch_deg=stem_pitch, axis="y",
                      rng=rng, ov_end=0.45, ov_eave=0.40, n_sheets_per_side=8)
    _build_gable_end_triangle(f"{name}_StemGableF", coll, root, Vector((0.0, sy1, z0 + h_wall + 0.02)), 3.40, stem_pitch, axis="y")
    return root, coll


# ==============================================================================
# VARIANT 3: HILLSIDE VARIABLE-LENGTH STILTS + OPPOSING DIFFERENT-ANGLE ROOFS
# ==============================================================================
def _slope_gz(x: float, y: float) -> float:
    """Gentle natural hillside rising toward -Y (rear uphill) and dropping toward +Y (front downhill)."""
    return max(-1.35, min(1.05, -0.22 * y - 0.02 * x))


def build_slope_mixed_angles_house(name: str = "SlopeButterfly_T75", loc=(0, 0, 0), rot_z: float = 0.0,
                                   on_slope: bool = True, seed: int = 303):
    rng = random.Random(seed)
    root, coll = _new_collection_root(name, loc=loc, rot_z=rot_z)
    gz_fn = _slope_gz if on_slope else (lambda x, y: 0.0)
    z0 = 1.85  # High deck — yields ~0.75m SHORT stilts uphill and ~2.65m TALL X-braced stilts downhill!

    # Split dual wing connected by a narrow timber breezeway deck
    _build_stilt_platform(f"{name}_Base", coll, root, -3.50, 3.50, -1.75, 2.75, z0,
                          [-3.32, -0.45, 0.55, 3.32], [-1.58, 1.55, 2.60],
                          ground_z_fn=gz_fn, add_braces=True, rng=rng)
    _add_dark_floor(f"{name}_FloorL", root, -3.45, -0.35, -1.70, 1.65, z0)
    _add_dark_floor(f"{name}_FloorR", root, 0.45, 3.45, -1.55, 1.50, z0)
    _build_stair(f"{name}_TallStairs", coll, root, x_center=0.05, y_top=2.80, z_top=z0,
                 width=1.30, dir_y=1.0, ground_z_fn=gz_fn)
    _build_railing(f"{name}_RailL", coll, root, Vector((-3.32, 2.60, 0)), Vector((-0.65, 2.60, 0)), z0)
    _build_railing(f"{name}_RailR", coll, root, Vector((0.75, 2.60, 0)), Vector((3.32, 2.60, 0)), z0)

    # LEFT TOWER WING (steep +25 deg shed sloping DOWN toward back -Y!)
    hl_b, hl_f = 2.40, 3.98
    t74._wall_patchwork(f"{name}_LF", coll, root, 3.10, hl_f, Vector((-1.90, 1.65, z0)), 0.0,
                        openings=[(-0.55, 0.55, 1.00, 1.92), (-0.42, 0.42, 2.45, 3.18)], rng=rng, split_x=3, split_z=3)
    t74._build_shack_window(f"{name}_LFW1", coll, root, Vector((-1.90, 1.65, z0 + 1.46)), 0.0, 1.10, 0.92, "barred_glass", rng)
    t74._build_shack_window(f"{name}_LFW2", coll, root, Vector((-1.90, 1.65, z0 + 2.82)), 0.0, 0.84, 0.73, "mesh", rng)
    t74._wall_patchwork(f"{name}_LB", coll, root, 3.10, hl_b, Vector((-1.90, -1.70, z0)), math.pi,
                        openings=[(-0.52, 0.52, 0.95, 1.75)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_LBW", coll, root, Vector((-1.90, -1.70, z0 + 1.35)), math.pi, 1.04, 0.80, "boarded", rng)
    t74._wall_patchwork(f"{name}_LL", coll, root, 3.35, hl_b, Vector((-3.45, -0.025, z0)), math.pi * 0.5,
                        openings=[(-0.50, 0.50, 0.95, 1.78)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_LLW", coll, root, Vector((-3.45, -0.025, z0 + 1.36)), math.pi * 0.5, 1.00, 0.83, "mesh", rng)
    t74._wall_patchwork(f"{name}_LR", coll, root, 3.35, hl_b, Vector((-0.35, -0.025, z0)), -math.pi * 0.5,
                        openings=[(-0.48, 0.48, 0.0, 2.08)], rng=rng, split_x=3, split_z=2)
    _build_sealed_door(f"{name}_LDoor", coll, root, Vector((-0.35, -0.025, z0)), -math.pi * 0.5, rng=rng)
    _build_shed_wedges(f"{name}_LWedges", coll, root, [-3.45, -0.35], -1.70, 1.65, z0 + hl_b, z0 + hl_f)

    # Steep +25 deg roof rising sharply toward front!
    _build_shed_roof(f"{name}_LRoof", coll, root, Vector((-1.90, 0.12, z0 + (hl_b + hl_f) * 0.5 + 0.14)),
                     width=3.26, depth=3.55, pitch_deg=25.0, high_side="front",
                     ov_x=0.38, ov_f=0.68, ov_b=0.40, n_sheets=6, rng=rng)

    # RIGHT WING (inverted opposing -12 deg butterfly pitch — HIGHER AT BACK, SLOPING DOWN TO FRONT!)
    hr_b, hr_f = 2.98, 2.34
    t74._wall_patchwork(f"{name}_RF", coll, root, 3.00, hr_f, Vector((1.95, 1.50, z0)), 0.0,
                        openings=[(-0.48, 0.48, 0.0, 2.04), (0.68, 1.38, 0.90, 1.72)], rng=rng, split_x=3, split_z=2)
    _build_sealed_door(f"{name}_RDoor", coll, root, Vector((1.95, 1.50, z0)), 0.0, rng=rng)
    t74._build_shack_window(f"{name}_RFW", coll, root, Vector((2.98, 1.50, z0 + 1.31)), 0.0, 0.70, 0.82, "barred_glass", rng)
    t74._wall_patchwork(f"{name}_RB", coll, root, 3.00, hr_b, Vector((1.95, -1.55, z0)), math.pi,
                        openings=[(-0.55, 0.55, 1.00, 1.85)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_RBW", coll, root, Vector((1.95, -1.55, z0 + 1.42)), math.pi, 1.10, 0.85, "barred_glass", rng)
    t74._wall_patchwork(f"{name}_RL", coll, root, 3.05, hr_f, Vector((0.45, -0.025, z0)), math.pi * 0.5,
                        openings=[], rng=rng, split_x=3, split_z=2)
    t74._wall_patchwork(f"{name}_RR", coll, root, 3.05, hr_f, Vector((3.45, -0.025, z0)), -math.pi * 0.5,
                        openings=[(-0.50, 0.50, 0.90, 1.72)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_RRW", coll, root, Vector((3.45, -0.025, z0 + 1.31)), -math.pi * 0.5, 1.00, 0.82, "boarded", rng)
    _build_shed_wedges(f"{name}_RWedges", coll, root, [0.45, 3.45], -1.55, 1.50, z0 + hr_b, z0 + hr_f)

    # Inverted -12 deg roof sloping DOWN toward front!
    _build_shed_roof(f"{name}_RRoof", coll, root, Vector((1.95, 0.02, z0 + (hr_b + hr_f) * 0.5 + 0.08)),
                     width=3.16, depth=3.20, pitch_deg=12.0, high_side="back",
                     ov_x=0.38, ov_f=0.58, ov_b=0.40, n_sheets=6, rng=rng)
    return root, coll


# ==============================================================================
# VARIANT 4: LONG L-SHAPED COMPOUND — LOW 7 deg SHED + STEEP 28 deg '^' WING + STEPPED STILTS
# ==============================================================================
def build_lcompound_house(name: str = "LCompoundSteep_T75", loc=(0, 0, 0), rot_z: float = 0.0, seed: int = 404):
    rng = random.Random(seed)
    root, coll = _new_collection_root(name, loc=loc, rot_z=rot_z)

    # Low long wing (X: -4.40..+1.80, 6.2m long, low stilts z0=1.00m, shallow 7 deg shed roof)
    z_low = 1.00
    h_lf, h_lb = 2.86, 2.42
    _build_stilt_platform(f"{name}_LowBase", coll, root, -4.40, 1.80, -1.75, 2.35, z_low,
                          [-4.22, -2.15, 0.0, 1.65], [-1.58, 1.35, 2.20], add_braces=True, rng=rng)
    _add_dark_floor(f"{name}_LowFloor", root, -4.38, 1.78, -1.72, 1.48, z_low)
    _build_stair(f"{name}_LowStair", coll, root, x_center=-2.80, y_top=2.40, z_top=z_low, width=1.22, dir_y=1.0)
    _build_railing(f"{name}_LowRail", coll, root, Vector((-2.05, 2.20, 0)), Vector((1.65, 2.20, 0)), z_low)

    t74._wall_patchwork(f"{name}_LFront", coll, root, 6.20, h_lf, Vector((-1.30, 1.48, z_low)), 0.0,
                        openings=[(-1.98, -1.02, 0.0, 2.06), (0.35, 1.65, 0.92, 1.82)], rng=rng, split_x=5, split_z=2)
    _build_sealed_door(f"{name}_LDoor", coll, root, Vector((-2.80, 1.48, z_low)), 0.0, rng=rng)
    t74._build_shack_window(f"{name}_LFW", coll, root, Vector((-0.30, 1.48, z_low + 1.37)), 0.0, 1.30, 0.90, "barred_glass", rng)
    t74._wall_patchwork(f"{name}_LBack", coll, root, 6.20, h_lb, Vector((-1.30, -1.72, z_low)), math.pi,
                        openings=[(-2.1, -0.9, 0.96, 1.76), (0.8, 1.9, 0.96, 1.76)], rng=rng, split_x=5, split_z=2)
    t74._build_shack_window(f"{name}_LBW1", coll, root, Vector((-2.65, -1.72, z_low + 1.36)), math.pi, 1.10, 0.80, "mesh", rng)
    t74._build_shack_window(f"{name}_LBW2", coll, root, Vector((0.20, -1.72, z_low + 1.36)), math.pi, 1.20, 0.80, "boarded", rng)
    t74._wall_patchwork(f"{name}_LLeft", coll, root, 3.20, h_lb, Vector((-4.38, -0.12, z_low)), math.pi * 0.5,
                        openings=[(-0.50, 0.50, 0.94, 1.74)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_LLW", coll, root, Vector((-4.38, -0.12, z_low + 1.34)), math.pi * 0.5, 1.00, 0.80, "barred_glass", rng)
    _build_shed_wedges(f"{name}_LWedge", coll, root, [-4.38], -1.72, 1.48, z_low + h_lb, z_low + h_lf)
    # Shallow 7.5 deg low-pitch long roof!
    _build_shed_roof(f"{name}_LowRoof", coll, root, Vector((-1.30, 0.25, z_low + (h_lb + h_lf) * 0.5 + 0.10)),
                     width=6.35, depth=3.35, pitch_deg=7.8, high_side="front",
                     ov_x=0.45, ov_f=0.72, ov_b=0.38, n_sheets=10, rng=rng)

    # Tall forward wing forming the 'L' (X: 1.80..4.80, Y: -1.75..3.90, TALL stilts z0=2.05m, STEEP 28 deg '^' gable!)
    z_hi = 2.05
    h_hi = 2.45
    _build_stilt_platform(f"{name}_HiBase", coll, root, 1.80, 4.80, -1.75, 3.90, z_hi,
                          [1.96, 4.64], [-1.58, 1.25, 3.74], add_braces=True, rng=rng)
    _add_dark_floor(f"{name}_HiFloor", root, 1.82, 4.78, -1.72, 3.85, z_hi)
    # Transition stair bridging LOW deck (1.00m) up to HIGH deck (2.05m)!
    _build_stair(f"{name}_BridgeStair", coll, root, x_center=3.30, y_top=3.95, z_top=z_hi, width=1.24, dir_y=1.0)

    t74._wall_patchwork(f"{name}_HiF", coll, root, 3.00, h_hi, Vector((3.30, 3.85, z_hi)), 0.0,
                        openings=[(-0.48, 0.48, 0.0, 2.04)], rng=rng, split_x=3, split_z=2)
    _build_sealed_door(f"{name}_HiDoor", coll, root, Vector((3.30, 3.85, z_hi)), 0.0, rng=rng)
    t74._wall_patchwork(f"{name}_HiB", coll, root, 3.00, h_hi, Vector((3.30, -1.72, z_hi)), math.pi,
                        openings=[(-0.55, 0.55, 0.90, 1.72)], rng=rng, split_x=3, split_z=2)
    t74._build_shack_window(f"{name}_HiBW", coll, root, Vector((3.30, -1.72, z_hi + 1.31)), math.pi, 1.10, 0.82, "barred_glass", rng)
    t74._wall_patchwork(f"{name}_HiL", coll, root, 5.57, h_hi, Vector((1.82, 1.065, z_hi)), math.pi * 0.5,
                        openings=[(0.6, 1.8, 0.92, 1.78)], rng=rng, split_x=4, split_z=2)
    t74._build_shack_window(f"{name}_HiLW", coll, root, Vector((1.82, 2.26, z_hi + 1.35)), math.pi * 0.5, 1.20, 0.86, "mesh", rng)
    t74._wall_patchwork(f"{name}_HiR", coll, root, 5.57, h_hi, Vector((4.78, 1.065, z_hi)), -math.pi * 0.5,
                        openings=[(-1.4, -0.3, 0.92, 1.72), (0.8, 1.8, 0.92, 1.72)], rng=rng, split_x=4, split_z=2)
    t74._build_shack_window(f"{name}_HiRW1", coll, root, Vector((4.78, 0.22, z_hi + 1.32)), -math.pi * 0.5, 1.10, 0.80, "boarded", rng)
    t74._build_shack_window(f"{name}_HiRW2", coll, root, Vector((4.78, 2.36, z_hi + 1.32)), -math.pi * 0.5, 1.00, 0.80, "barred_glass", rng)

    # Steep 28 deg '^' A-frame gable roof capping the tall wing!
    hi_pitch = 28.0
    _build_gable_roof(f"{name}_HiRoof", coll, root, Vector((3.30, 1.065, z_hi + h_hi + 0.02)),
                      length=5.65, span=3.00, pitch_deg=hi_pitch, axis="y",
                      rng=rng, ov_end=0.45, ov_eave=0.42, n_sheets_per_side=8)
    _build_gable_end_triangle(f"{name}_HiGableF", coll, root, Vector((3.30, 3.85, z_hi + h_hi)), 3.00, hi_pitch, axis="y")
    _build_gable_end_triangle(f"{name}_HiGableB", coll, root, Vector((3.30, -1.72, z_hi + h_hi)), 3.00, hi_pitch, axis="y")
    return root, coll


def _add_sloped_hillside_ground() -> None:
    """Real gentle sandy-rock slope matching _slope_gz(x, y) for the uneven-stilt variant."""
    bm = bmesh.new()
    segs = 64
    size = 190.0
    half = size * 0.5
    grid = []
    for iy in range(segs + 1):
        y = -half + (iy / segs) * size
        row = []
        for ix in range(segs + 1):
            x = -half + (ix / segs) * size
            gz = _slope_gz(x, y)
            r = math.hypot(x, y)
            und = max(0.0, min(1.0, (r - 12.0) / 14.0)) * 0.25 * math.sin(x * 0.09 + y * 0.06)
            row.append(bm.verts.new((x, y, gz + und)))
        grid.append(row)
    for iy in range(segs):
        for ix in range(segs):
            bm.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
    mesh = bpy.data.meshes.new("SlopedHardpan")
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new("SlopedHardpan", mesh)
    obj.data.materials.append(t74.get_hardpan_mat())
    bpy.context.scene.collection.objects.link(obj)


def _render_file(name: str) -> None:
    path = os.path.join(HERE, name)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {path}")


def main() -> None:
    mode = os.environ.get("SHACK_T75_MODE", "all").lower()

    if mode in ("lineup", "all"):
        t74._setup_scene(samples=36, res_x=1600, res_y=840, sun_elev_deg=19.5, sun_rot_deg=126.0, exposure=-1.24)
        _tune_galv_roughness()
        t74._add_hardpan_ground(seed=91)
        build_long_gable_house("V1_LongGable", loc=(-14.5, 0.5, 0.0), rot_z=math.radians(8.0), seed=101)
        build_tshape_house("V2_TShape", loc=(-4.5, -0.5, 0.0), rot_z=math.radians(-6.0), seed=202)
        build_slope_mixed_angles_house("V3_MixedAngles", loc=(5.0, 0.2, 0.0), rot_z=math.radians(-10.0), on_slope=False, seed=303)
        build_lcompound_house("V4_LCompound", loc=(15.4, -0.8, 0.0), rot_z=math.radians(12.0), seed=404)
        t74._aim_cam((0.5, 36.5, 5.8), (0.3, 0.3, 2.3), lens=28.0)
        _render_file("shack_t75_lineup.png")
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "shack_variants_t75.blend"))
        objs = list(bpy.data.objects)
        verts = sum(len(o.data.vertices) for o in objs if o.type == "MESH")
        faces = sum(len(o.data.polygons) for o in objs if o.type == "MESH")
        with open(os.path.join(HERE, "stats_t75.json"), "w") as f:
            json.dump({"variants": 4, "objects": len(objs), "verts": verts, "faces": faces}, f, indent=2)
        print(f"SAVED shack_variants_t75.blend objects={len(objs)} verts={verts} faces={faces}")

    if mode in ("long", "all"):
        t74._setup_scene(samples=40, res_x=1280, res_y=800, sun_elev_deg=18.5, sun_rot_deg=124.0, exposure=-1.24)
        _tune_galv_roughness()
        t74._add_hardpan_ground(seed=102)
        build_long_gable_house(seed=101)
        t74._aim_cam((10.5, 13.8, 2.8), (-0.2, 0.4, 2.3), lens=36.0)
        _render_file("shack_t75_long_gable.png")

    if mode in ("tshape", "all"):
        t74._setup_scene(samples=40, res_x=1280, res_y=800, sun_elev_deg=19.0, sun_rot_deg=128.0, exposure=-1.24)
        _tune_galv_roughness()
        t74._add_hardpan_ground(seed=103)
        build_tshape_house(seed=202)
        t74._aim_cam((10.6, 13.8, 4.6), (0.0, 0.8, 2.8), lens=36.0)
        _render_file("shack_t75_tshape.png")

    if mode in ("slope", "all"):
        t74._setup_scene(samples=40, res_x=1280, res_y=800, sun_elev_deg=19.0, sun_rot_deg=122.0, exposure=-1.22)
        _tune_galv_roughness()
        _add_sloped_hillside_ground()
        build_slope_mixed_angles_house(on_slope=True, seed=303)
        t74._aim_cam((10.2, 14.5, 3.0), (0.1, 0.2, 2.6), lens=36.0)
        _render_file("shack_t75_slope_tall.png")

    if mode in ("lcompound", "all"):
        t74._setup_scene(samples=40, res_x=1280, res_y=800, sun_elev_deg=18.5, sun_rot_deg=130.0, exposure=-1.24)
        _tune_galv_roughness()
        t74._add_hardpan_ground(seed=104)
        build_lcompound_house(seed=404)
        t74._aim_cam((12.4, 15.8, 3.9), (0.6, 0.8, 2.8), lens=35.0)
        _render_file("shack_t75_lcompound.png")


if __name__ == "__main__":
    main()

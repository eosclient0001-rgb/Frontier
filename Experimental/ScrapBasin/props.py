"""Hero landmarks, vehicles, boneyard props, canyon mesas, and terrain for Scrap Basin."""

import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
from house_presets import (
    _new_collection, add_box, add_cyl, add_beam_between,
    add_corrugated_sheet, add_sign_board,
)


def add_catenary_cable(col, name, p1, p2, sag, radius, mat, segs=16, parent=None):
    """Smooth sagging catenary wire/cable tube between two world/local endpoints."""
    a, b = Vector(p1), Vector(p2)
    curve_data = bpy.data.curves.new(name, type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 2
    spline = curve_data.splines.new("POLY")
    spline.points.add(segs)
    for i in range(segs + 1):
        t = i / segs
        pt = a.lerp(b, t)
        pt.z -= 4.0 * sag * t * (1.0 - t)
        spline.points[i].co = (pt.x, pt.y, pt.z, 1.0)
    obj = bpy.data.objects.new(name, curve_data)
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def build_derelict_car(col, name, location, rot, mat_body, mats, crushed=False, parent=None):
    """Recognizable beveled junkyard sedan/coupe shell with wheel arches, windshield pillars, and bumper."""
    root = bpy.data.objects.new(name, None)
    root.location = location
    root.rotation_euler = rot
    col.objects.link(root)
    if parent is not None:
        root.parent = parent

    s_z = 0.72 if crushed else 1.0
    # Lower body tub + hood/trunk slopes
    add_box(col, f"{name}_Tub", (0, 0, 0.56 * s_z), (1.82, 4.18, 0.64 * s_z), mat_body, bevel=0.06, parent=root)
    add_box(col, f"{name}_Hood", (0, 1.45, 0.88 * s_z), (1.76, 1.24, 0.14 * s_z), mat_body, rot=(-0.09, 0, 0), bevel=0.04, parent=root)
    add_box(col, f"{name}_Trunk", (0, -1.55, 0.90 * s_z), (1.72, 0.92, 0.14 * s_z), mat_body, rot=(0.06, 0, 0), bevel=0.04, parent=root)
    # Cabin roof + A/B/C pillars + dark broken glass
    add_box(col, f"{name}_Cabin", (0, -0.18, 1.18 * s_z), (1.46, 1.72, 0.54 * s_z), mats["dark_steel"], bevel=0.05, parent=root)
    add_box(col, f"{name}_Roof", (0, -0.22, 1.46 * s_z), (1.52, 1.78, 0.09 * s_z), mat_body, bevel=0.03, parent=root)
    for sx in (-0.72, 0.72):
        add_beam_between(col, f"{name}_AP{sx}", (sx, 0.88, 0.86 * s_z), (sx * 0.96, 0.55, 1.44 * s_z), 0.07, 0.07, mat_body, parent=root)
        add_beam_between(col, f"{name}_CP{sx}", (sx, -1.25, 0.88 * s_z), (sx * 0.96, -0.95, 1.44 * s_z), 0.11, 0.07, mat_body, parent=root)
    # Bumpers & grille & headlamp bezels
    add_box(col, f"{name}_BampF", (0, 2.14, 0.38 * s_z), (1.88, 0.18, 0.22 * s_z), mats["iron"], parent=root)
    add_box(col, f"{name}_Grille", (0, 2.10, 0.65 * s_z), (1.12, 0.08, 0.26 * s_z), mats["dark_steel"], parent=root)
    for sx in (-0.68, 0.68):
        add_cyl(col, f"{name}_HL{sx}", (sx, 2.10, 0.66 * s_z), 0.13, 0.08, mats["steel_bare"], rot=(math.pi * 0.5, 0, 0), verts=12, parent=root)
    # Wheels (missing one sometimes on crushed wrecks)
    for sx in (-0.90, 0.90):
        for sy in (-1.28, 1.24):
            if crushed and sx > 0 and sy < 0:
                continue
            add_cyl(col, f"{name}_Wh{sx}{sy}", (sx, sy, 0.33 * s_z), 0.34, 0.24, mats["rubber"], rot=(0, math.pi * 0.5, 0), verts=14, parent=root)
            add_cyl(col, f"{name}_Rim{sx}{sy}", (sx * 1.07, sy, 0.33 * s_z), 0.19, 0.08, mats["rust_heavy"], rot=(0, math.pi * 0.5, 0), verts=12, parent=root)
    return root


def build_iso_container(col, name, location, rot, mat_body, mat_rib, mats, sign_mat=None, parent=None):
    """Standalone ribbed 20ft ISO shipping container prop."""
    root = bpy.data.objects.new(name, None)
    root.location = location
    root.rotation_euler = rot
    col.objects.link(root)
    if parent is not None:
        root.parent = parent
    cw, cd, ch = 6.0, 2.48, 2.58
    add_box(col, f"{name}_Shell", (0, 0, ch * 0.5), (cw - 0.14, cd - 0.14, ch - 0.14), mat_body, bevel=0.015, parent=root)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                add_box(col, f"{name}_C{sx}{sy}{sz}", (sx * (cw * 0.5 - 0.09), sy * (cd * 0.5 - 0.09), ch * 0.5 + sz * (ch * 0.5 - 0.09)),
                        (0.22, 0.22, 0.22), mats["iron"], parent=root)
    add_corrugated_sheet(col, f"{name}_RF", (0, cd * 0.5, ch * 0.5), cw - 0.3, ch - 0.28, mat_rib,
                         rot=(math.pi * 0.5, 0, 0), ribs=18, amp=0.055, parent=root)
    add_corrugated_sheet(col, f"{name}_RB", (0, -cd * 0.5, ch * 0.5), cw - 0.3, ch - 0.28, mat_rib,
                         rot=(math.pi * 0.5, 0, math.pi), ribs=18, amp=0.055, parent=root)
    for dy in (-0.34, 0.34):
        add_cyl(col, f"{name}_Bar{dy}", (cw * 0.5 + 0.05, dy, ch * 0.5), 0.032, ch - 0.32, mats["steel_bare"], verts=8, parent=root)
    if sign_mat is not None:
        add_sign_board(col, f"{name}_Stn", (-1.5, cd * 0.5 + 0.08, ch * 0.65), 1.5, 0.52, sign_mat,
                       rot=(0, 0, math.pi), parent=root)
    return root


def build_magnet_crane(location, yaw, mats, parent_col=None):
    """Hero riveted Warren-truss gantry scrap crane with jib, cab, cables, chains, electromagnet & crushed-car bundle."""
    col = _new_collection("Hero_MagnetCrane", parent_col)
    root = bpy.data.objects.new("Hero_MagnetCrane", None)
    root.location = location
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)

    # Octagonal concrete pad + bolted slewing ring gear
    add_cyl(col, "Cr_Pad", (0, 0, 0.65), 4.1, 1.3, mats["concrete"], verts=8, parent=root, bevel=0.08)
    add_cyl(col, "Cr_Ring", (0, 0, 1.55), 2.75, 0.55, mats["iron"], verts=24, parent=root)
    for i in range(16):
        a = i * math.pi / 8.0
        add_cyl(col, f"Cr_Bolt{i}", (2.45 * math.cos(a), 2.45 * math.sin(a), 1.88), 0.11, 0.18, mats["steel_bare"], verts=8, parent=root)

    # Battered 4-leg open steel lattice tower (1.7m -> 2.1m up to slewing deck at z=9.2)
    b, t, z0, z1 = 2.15, 1.72, 1.8, 9.2
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_beam_between(col, f"Cr_Post{sx}{sy}", (sx * b, sy * b, z0), (sx * t, sy * t, z1), 0.34, 0.34, mats["crane_ochre"], parent=root)
    n_bays = 3
    for k in range(n_bays):
        za = z0 + k * (z1 - z0) / n_bays
        zb = z0 + (k + 1) * (z1 - z0) / n_bays
        ra = b + (t - b) * (k / n_bays)
        rb = b + (t - b) * ((k + 1) / n_bays)
        for s in (-1, 1):
            add_beam_between(col, f"Cr_GY{k}{s}", (-rb, s * rb, zb), (rb, s * rb, zb), 0.2, 0.2, mats["iron"], parent=root)
            add_beam_between(col, f"Cr_GX{k}{s}", (s * rb, -rb, zb), (s * rb, rb, zb), 0.2, 0.2, mats["iron"], parent=root)
            add_beam_between(col, f"Cr_DX1{k}{s}", (-ra, s * ra, za), (rb, s * rb, zb), 0.14, 0.14, mats["crane_ochre"], parent=root)
            add_beam_between(col, f"Cr_DX2{k}{s}", (ra, s * ra, za), (-rb, s * rb, zb), 0.14, 0.14, mats["crane_ochre"], parent=root)
            add_beam_between(col, f"Cr_DY1{k}{s}", (s * ra, -ra, za), (s * rb, rb, zb), 0.14, 0.14, mats["crane_ochre"], parent=root)
            add_beam_between(col, f"Cr_DY2{k}{s}", (s * ra, ra, za), (s * rb, -rb, zb), 0.14, 0.14, mats["crane_ochre"], parent=root)

    # Turntable housing + counterweight
    add_cyl(col, "Cr_Slew", (0, 0, 9.65), 2.5, 0.9, mats["dark_steel"], verts=20, parent=root)
    add_box(col, "Cr_House", (0, -1.6, 11.4), (3.4, 4.9, 2.7), mats["crane_ochre"], parent=root)
    add_box(col, "Cr_Counter", (0, -4.4, 11.2), (3.7, 2.0, 2.9), mats["hazard"], parent=root)
    add_box(col, "Cr_AFrameL", (-1.15, -0.3, 13.7), (0.34, 0.34, 3.8), mats["iron"], rot=(0.24, 0, 0), parent=root)
    add_box(col, "Cr_AFrameR", (1.15, -0.3, 13.7), (0.34, 0.34, 3.8), mats["iron"], rot=(0.24, 0, 0), parent=root)

    # Cantilevered operator cab with angled glass
    add_box(col, "Cr_CabBase", (-2.45, 1.55, 10.1), (1.95, 2.75, 0.95), mats["crane_ochre"], parent=root)
    add_box(col, "Cr_CabGl", (-2.45, 1.65, 11.2), (1.82, 2.45, 1.38), mats["glass_dark"], parent=root)
    add_box(col, "Cr_CabRoof", (-2.45, 1.55, 12.02), (2.15, 3.0, 0.22), mats["iron"], parent=root)
    for sx in (-3.32, -1.58):
        add_box(col, f"Cr_CabM{sx}", (sx, 2.86, 11.2), (0.11, 0.11, 1.48), mats["iron"], parent=root)

    # Long angled Warren-truss jib boom extending out toward +Y (16.5m reach!)
    boom_len = 16.5
    p_start = Vector((0, 0.2, 11.5))
    p_end = Vector((0, 15.6, 16.2))
    jib_dir = (p_end - p_start).normalized()
    segs = 7
    half_w = 1.05
    half_h = 0.92
    for sx in (-1, 1):
        for sh in (-1, 1):
            a = p_start + Vector((sx * half_w, 0, sh * (half_h if sh > 0 else 0.7)))
            b_pt = p_end + Vector((sx * 0.65, 0, sh * 0.45))
            add_beam_between(col, f"Cr_Chord{sx}{sh}", a, b_pt, 0.22, 0.22, mats["crane_ochre"], parent=root)
    for i in range(segs):
        t0, t1 = i / segs, (i + 1) / segs
        w0 = half_w + (0.65 - half_w) * t0
        w1 = half_w + (0.65 - half_w) * t1
        h0 = half_h + (0.45 - half_h) * t0
        h1 = half_h + (0.45 - half_h) * t1
        c0 = p_start.lerp(p_end, t0)
        c1 = p_start.lerp(p_end, t1)
        for sx in (-1, 1):
            # Warren diagonal on side truss
            if i % 2 == 0:
                add_beam_between(col, f"Cr_WD{i}{sx}", c0 + Vector((sx * w0, 0, -h0)), c1 + Vector((sx * w1, 0, h1)), 0.13, 0.13, mats["iron"], parent=root)
            else:
                add_beam_between(col, f"Cr_WD{i}{sx}", c0 + Vector((sx * w0, 0, h0)), c1 + Vector((sx * w1, 0, -h1)), 0.13, 0.13, mats["iron"], parent=root)
            add_beam_between(col, f"Cr_WV{i}{sx}", c1 + Vector((sx * w1, 0, -h1)), c1 + Vector((sx * w1, 0, h1)), 0.12, 0.12, mats["iron"], parent=root)
        # Cross ties top & bottom
        add_beam_between(col, f"Cr_CT{i}", c1 + Vector((-w1, 0, h1)), c1 + Vector((w1, 0, h1)), 0.12, 0.12, mats["iron"], parent=root)
        add_beam_between(col, f"Cr_CB{i}", c1 + Vector((-w1, 0, -h1)), c1 + Vector((w1, 0, -h1)), 0.12, 0.12, mats["iron"], parent=root)

    # Stay tie-rods from A-frame peak to boom tip
    for sx in (-1.0, 1.0):
        add_beam_between(col, f"Cr_Tie{sx}", (sx, -0.75, 15.3), (sx * 0.65, 15.2, 16.6), 0.065, 0.065, mats["steel_bare"], parent=root)

    # Dramatic sagging catenary power cables beneath boom
    add_catenary_cable(col, "Cr_Cab1", (-0.75, 1.4, 10.6), (-0.5, 12.2, 14.3), 1.9, 0.055, mats["cable"], parent=root)
    add_catenary_cable(col, "Cr_Cab2", (0.75, 2.0, 10.8), (0.5, 14.2, 15.0), 1.5, 0.045, mats["cable"], parent=root)

    # Pulley sheave block + forged hook + 4-chain sling + banded electromagnet drum
    tip = p_end + Vector((0, 0.05, -0.35))
    add_cyl(col, "Cr_Sheave", tip, 0.85, 0.42, mats["iron"], rot=(0, math.pi * 0.5, 0), verts=18, parent=root)
    add_cyl(col, "Cr_SheaveHub", tip, 0.28, 0.64, mats["steel_bare"], rot=(0, math.pi * 0.5, 0), verts=12, parent=root)
    mag_z = 8.45
    hook_z = 13.55
    add_cyl(col, "Cr_Rope", (0, tip.y, (tip.z + hook_z) * 0.5), 0.09, tip.z - hook_z, mats["dark_steel"], verts=10, parent=root)
    add_box(col, "Cr_Block", (0, tip.y, hook_z), (0.68, 0.48, 0.82), mats["hazard"], parent=root)
    add_cyl(col, "Cr_Hook", (0, tip.y, hook_z - 0.62), 0.26, 0.22, mats["iron"], rot=(0, math.pi * 0.5, 0), verts=14, parent=root)

    # Four chain slings splaying down to electromagnet padeyes
    for i in range(4):
        a = i * math.pi * 0.5 + math.pi * 0.25
        px = 1.95 * math.cos(a)
        py = tip.y + 1.95 * math.sin(a)
        add_beam_between(col, f"Cr_Chain{i}", (0, tip.y, hook_z - 0.72), (px, py, mag_z + 1.05), 0.095, 0.095, mats["steel_bare"], parent=root)
        add_box(col, f"Cr_Lug{i}", (px, py, mag_z + 0.92), (0.28, 0.28, 0.36), mats["iron"], parent=root)

    # Heavy circular electromagnet drum + cooling fins + hazard ring
    add_cyl(col, "Cr_MagDrum", (0, tip.y, mag_z), 2.35, 1.45, mats["crane_ochre"], verts=28, parent=root, bevel=0.06)
    add_cyl(col, "Cr_MagBand", (0, tip.y, mag_z + 0.32), 2.41, 0.32, mats["hazard"], verts=28, parent=root)
    add_cyl(col, "Cr_MagFace", (0, tip.y, mag_z - 0.76), 2.48, 0.26, mats["dark_steel"], verts=28, parent=root)
    for i in range(12):
        a = i * math.pi / 6.0
        add_box(col, f"Cr_Fin{i}", (2.36 * math.cos(a), tip.y + 2.36 * math.sin(a), mag_z - 0.1),
                (0.16, 0.24, 1.25), mats["iron"], rot=(0, 0, a), parent=root)

    # Tangled bundle of crushed car shells clinging beneath the magnet!
    build_derelict_car(col, "Cr_Wreck1", (-0.65, tip.y - 0.3, mag_z - 1.95), (0.28, -0.45, 0.55), mats["car_fade_wh"], mats, crushed=True, parent=root)
    build_derelict_car(col, "Cr_Wreck2", (0.75, tip.y + 0.45, mag_z - 2.35), (-0.36, 0.52, -1.8), mats["car_fade_rd"], mats, crushed=True, parent=root)
    for k in range(5):
        ang = k * 1.25
        add_box(col, f"Cr_Scrap{k}", (1.1 * math.cos(ang), tip.y + 1.1 * math.sin(ang), mag_z - 2.5 - (k % 2) * 0.45),
                (1.6, 0.48, 0.16), mats["rust_heavy"] if k % 2 else mats["iron"],
                rot=(0.4 * k, -0.3 * k, ang), parent=root)
    return root


def build_cargo_drone(location, rot, mats, parent_col=None):
    """Heavy Frontier quad-rotor cargo/survey drone."""
    col = _new_collection("Hero_CargoDrone", parent_col)
    root = bpy.data.objects.new("Hero_CargoDrone", None)
    root.location = location
    root.rotation_euler = rot
    col.objects.link(root)
    add_box(col, "Dr_Body", (0, 0, 0), (1.35, 1.65, 0.52), mats["white_enamel"], bevel=0.09, parent=root)
    add_box(col, "Dr_Stripe", (0, 0, 0.16), (1.39, 1.2, 0.16), mats["crane_ochre"], bevel=0.03, parent=root)
    add_box(col, "Dr_Pod", (0, 0.15, -0.48), (0.68, 0.72, 0.54), mats["dark_steel"], bevel=0.06, parent=root)
    add_cyl(col, "Dr_Lens", (0, 0.54, -0.48), 0.19, 0.16, mats["glass_dark"], rot=(math.pi * 0.5, 0, 0), verts=16, parent=root)
    # Landing skids
    for sx in (-0.65, 0.65):
        add_cyl(col, f"Dr_Skid{sx}", (sx, 0, -0.95), 0.045, 1.8, mats["iron"], rot=(math.pi * 0.5, 0, 0), verts=8, parent=root)
        add_beam_between(col, f"Dr_StrutF{sx}", (sx * 0.85, 0.55, -0.22), (sx, 0.55, -0.95), 0.055, 0.055, mats["iron"], parent=root)
        add_beam_between(col, f"Dr_StrutB{sx}", (sx * 0.85, -0.55, -0.22), (sx, -0.55, -0.95), 0.055, 0.055, mats["iron"], parent=root)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_beam_between(col, f"Dr_Arm{sx}{sy}", (sx * 0.55, sy * 0.55, 0.06), (sx * 1.65, sy * 1.45, 0.25), 0.14, 0.12, mats["dark_steel"], parent=root)
            add_cyl(col, f"Dr_Mot{sx}{sy}", (sx * 1.65, sy * 1.45, 0.36), 0.22, 0.26, mats["iron"], verts=14, parent=root)
            add_box(col, f"Dr_Bl1_{sx}{sy}", (sx * 1.65, sy * 1.45, 0.53), (1.75, 0.13, 0.025), mats["dark_steel"], rot=(0, 0, 0.45 * sx), bevel=0.005, parent=root)
            add_box(col, f"Dr_Bl2_{sx}{sy}", (sx * 1.65, sy * 1.45, 0.54), (0.13, 1.75, 0.025), mats["dark_steel"], rot=(0, 0, 0.45 * sx), bevel=0.005, parent=root)
            add_cyl(col, f"Dr_Led{sx}{sy}", (sx * 1.65, sy * 1.45, 0.18), 0.075, 0.06, mats["beacon"], verts=10, parent=root)
    return root


def build_baja_buggy(location, yaw, mats, parent_col=None):
    """Sleek open-frame Frontier desert rally buggy (foreground storytelling hero matching basin.jpg)."""
    col = _new_collection("Hero_BajaBuggy", parent_col)
    root = bpy.data.objects.new("Hero_BajaBuggy", None)
    root.location = location
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)

    # Low sculpted Baja body shell (teal + orange racing stripes!)
    add_box(col, "Bg_Chassis", (0, 0, 0.58), (1.68, 3.85, 0.36), mats["dark_steel"], bevel=0.05, parent=root)
    add_box(col, "Bg_Hood", (0, 1.15, 0.86), (1.52, 1.55, 0.28), mats["buggy_teal"], rot=(-0.13, 0, 0), bevel=0.07, parent=root)
    add_box(col, "Bg_Stripe", (0, 1.16, 0.99), (0.52, 1.48, 0.06), mats["buggy_orng"], rot=(-0.13, 0, 0), bevel=0.02, parent=root)
    for sx in (-0.82, 0.82):
        add_box(col, f"Bg_Side{sx}", (sx, -0.15, 0.84), (0.24, 2.25, 0.44), mats["buggy_teal"], bevel=0.05, parent=root)
        add_box(col, f"Bg_FendF{sx}", (sx * 1.05, 1.32, 0.94), (0.42, 0.82, 0.14), mats["buggy_orng"], bevel=0.04, parent=root)
        add_box(col, f"Bg_FendR{sx}", (sx * 1.08, -1.32, 0.98), (0.46, 0.98, 0.18), mats["buggy_teal"], bevel=0.04, parent=root)
    add_box(col, "Bg_RearDeck", (0, -1.25, 1.08), (1.42, 1.32, 0.32), mats["buggy_teal"], rot=(0.14, 0, 0), bevel=0.06, parent=root)
    add_box(col, "Bg_Skid", (0, 2.02, 0.46), (1.28, 0.45, 0.09), mats["steel_bare"], rot=(0.45, 0, 0), bevel=0.02, parent=root)

    # Exposed tubular roll cage + roof scoop + LED lightbar
    for sx in (-0.66, 0.66):
        add_beam_between(col, f"Bg_AP{sx}", (sx, 0.72, 0.94), (sx * 0.92, 0.18, 1.66), 0.075, 0.075, mats["steel_bare"], parent=root)
        add_beam_between(col, f"Bg_RoofR{sx}", (sx * 0.92, 0.18, 1.66), (sx * 0.90, -0.95, 1.62), 0.075, 0.075, mats["steel_bare"], parent=root)
        add_beam_between(col, f"Bg_CP{sx}", (sx * 0.90, -0.95, 1.62), (sx * 0.95, -1.85, 0.96), 0.075, 0.075, mats["steel_bare"], parent=root)
    add_box(col, "Bg_RoofPan", (0, -0.35, 1.68), (1.28, 1.15, 0.07), mats["buggy_orng"], bevel=0.02, parent=root)
    add_box(col, "Bg_LightBar", (0, 0.25, 1.75), (1.16, 0.14, 0.12), mats["lamp_head"], bevel=0.02, parent=root)
    for sx in (-0.54, 0.54):
        add_cyl(col, f"Bg_HeadL{sx}", (sx, 1.98, 0.76), 0.15, 0.14, mats["lamp_head"], rot=(math.pi * 0.5, 0, 0), verts=14, parent=root)

    # Chunky knobby off-road tires & deep-dish alloy rims
    for sx in (-1.08, 1.08):
        for sy, r_tire, w_tire in ((1.32, 0.50, 0.36), (-1.30, 0.54, 0.42)):
            add_cyl(col, f"Bg_Tire{sx}{sy}", (sx, sy, r_tire), r_tire, w_tire, mats["rubber"], rot=(0, math.pi * 0.5, 0), verts=22, parent=root)
            add_cyl(col, f"Bg_Rim{sx}{sy}", (sx + (0.04 if sx > 0 else -0.04), sy, r_tire), r_tire * 0.54, w_tire * 0.85, mats["steel_bare"], rot=(0, math.pi * 0.5, 0), verts=16, parent=root)
            add_beam_between(col, f"Bg_Arm{sx}{sy}", (sx * 0.5, sy, 0.52), (sx, sy, r_tire), 0.09, 0.09, mats["iron"], parent=root)
    return root


def build_canyon_terrain(mats, parent_col=None):
    """Sculpted desert basin floor with rutted dirt track, stratified red-ochre canyon mesas, and sagebrush."""
    col = _new_collection("Env_TerrainAndMesas", parent_col)
    # Expand basin terrain to comfortably carry distant canyon rim mesas
    size, segs = 560.0, 140
    mesh = bpy.data.meshes.new("Basin_Ground")
    bm = bmesh.new()
    verts = []
    for j in range(segs + 1):
        v = (j / segs - 0.5) * size
        row = []
        for i in range(segs + 1):
            u = (i / segs - 0.5) * size
            # Gentle curving packed-earth canyon road along x ≈ sin(y * 0.03) * 3.5
            road_x = math.sin(v * 0.024) * 3.2
            d = abs(u - road_x)
            # Depressed dual tire ruts along track
            rut = -0.14 * (math.exp(-((d - 1.35) / 0.55) ** 2) + math.exp(-((d - 2.6) / 0.85) ** 2))
            swell = 0.22 * math.sin(u * 0.09 + math.cos(v * 0.07)) * math.cos(v * 0.08)
            verge = 0.35 * max(0.0, min(1.0, (d - 4.5) / 14.0))
            rim = max(0.0, (math.hypot(u, v) - 185.0) / 85.0) ** 2 * 12.0
            row.append(bm.verts.new((u, v, swell * min(1.0, d / 6.0) + rut + verge + rim)))
        verts.append(row)
    for j in range(segs):
        for i in range(segs):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    ground = bpy.data.objects.new("Basin_Ground", mesh)
    ground.data.materials.append(mats["sand"])
    col.objects.link(ground)

    # 2. Distant Monument-Valley-style flat-topped mesas framing an open golden-sky canyon vista!
    rng = random.Random(77)
    mesa_specs = [
        (-112, 165, 34, 24, 38),
        (-68,  208, 30, 22, 32),
        (58,   192, 32, 24, 36),
        (106,  148, 38, 26, 44),
        (132,  76,  34, 24, 34),
        (118,  -38, 32, 22, 28),
        (-128, 88,  32, 22, 32),
        (-116, -24, 30, 22, 26),
        (18,   252, 42, 24, 26),   # low distant horizon mesa so golden sky shines wide!
        (-28,  248, 34, 20, 22),
    ]
    for idx, (mx, my, rx, ry, mh) in enumerate(mesa_specs):
        m = bpy.data.meshes.new(f"Mesa_{idx}")
        bm = bmesh.new()
        rings = 7
        segs_m = 20
        ring_v = []
        for k in range(rings + 1):
            t = k / rings
            # Steep terraced mesa profile: broad talus skirt -> sharp vertical cliff strata -> flat table top!
            if t < 0.35:
                rad = 1.65 - (t / 0.35) * 0.58
            elif t < 0.85:
                rad = 1.07 - (t - 0.35) * 0.36 + 0.06 * math.sin(t * 28.0)
            else:
                rad = 0.88 - (t - 0.85) * 0.25
            z = t * mh
            rv = []
            for s_i in range(segs_m):
                a = s_i * 2.0 * math.pi / segs_m
                jag = 0.84 + 0.28 * math.sin(a * 3.0 + idx) + 0.14 * math.cos(a * 5.0 - idx * 2)
                rv.append(bm.verts.new((mx + math.cos(a) * rx * rad * jag, my + math.sin(a) * ry * rad * jag, z - 0.6)))
            ring_v.append(rv)
        for k in range(rings):
            for s_i in range(segs_m):
                n_i = (s_i + 1) % segs_m
                bm.faces.new((ring_v[k][s_i], ring_v[k][n_i], ring_v[k + 1][n_i], ring_v[k + 1][s_i]))
        bm.faces.new(ring_v[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(m)
        bm.free()
        obj = bpy.data.objects.new(f"Mesa_{idx}", m)
        obj.data.materials.append(mats["canyon"])
        col.objects.link(obj)

    # 3. Dried desert sagebrush tufts & scattered rocks flanking road verges
    for i in range(60):
        side = -1 if i % 2 == 0 else 1
        ry_p = rng.uniform(-10, 52)
        rx_p = side * rng.uniform(5.2, 24.0)
        sz = rng.uniform(0.28, 0.85)
        add_box(col, f"Rock_{i}", (rx_p, ry_p, sz * 0.22), (sz * 1.4, sz * 1.1, sz * 0.62), mats["canyon"],
                rot=(rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), rng.uniform(0, 6.28)), bevel=sz * 0.14)
    for i in range(32):
        side = -1 if i % 2 == 0 else 1
        sy_p = rng.uniform(-8, 48)
        sx_p = side * rng.uniform(5.6, 20.0)
        for b in range(5):
            ang = b * 1.25 + rng.uniform(-0.2, 0.2)
            add_box(col, f"Scrub_{i}_{b}", (sx_p + math.cos(ang) * 0.14, sy_p + math.sin(ang) * 0.14, 0.28),
                    (0.08, 0.08, rng.uniform(0.45, 0.85)), mats["scrub"],
                    rot=(rng.uniform(-0.55, 0.55), rng.uniform(-0.55, 0.55), ang), bevel=0.0)
    return col


def build_catwalk(col, name, p1, p2, mats):
    """Elevated salvaged timber plank catwalk bridge with tubular handrails between two stilt decks."""
    a, b = Vector(p1), Vector(p2)
    vec = b - a
    length = vec.length
    yaw = math.atan2(vec.y, vec.x)
    mid = (a + b) * 0.5
    root = bpy.data.objects.new(name, None)
    root.location = mid
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)
    for sy in (-0.68, 0.68):
        add_box(col, f"{name}_Str{sy}", (0, sy, -0.08), (length, 0.12, 0.18), mats["iron"], parent=root)
        add_box(col, f"{name}_RTop{sy}", (0, sy, 0.96), (length, 0.07, 0.07), mats["timber"], parent=root)
        add_box(col, f"{name}_RMid{sy}", (0, sy, 0.48), (length, 0.05, 0.05), mats["iron"], parent=root)
        for i in range(max(2, int(length / 2.2) + 1)):
            px = (i / max(1, int(length / 2.2)) - 0.5) * length
            add_box(col, f"{name}_P{sy}{i}", (px, sy, 0.48), (0.075, 0.075, 1.05), mats["iron"], parent=root)
    n_planks = max(4, int(length / 0.36))
    for i in range(n_planks):
        px = (i / n_planks - 0.5) * length + 0.18
        add_box(col, f"{name}_Plk{i}", (px, 0, 0.04), (0.31, 1.48, 0.08), mats["timber"] if i % 2 else mats["timber_dark"], bevel=0.008, parent=root)
    return root


def build_dust_plume(col, origin, mats):
    """Subtle volumetric-shaded golden dust trail billowing behind the speeding Baja buggy."""
    mat = bpy.data.materials.new("Mat_DustPlume")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Color"].default_value = (0.82, 0.53, 0.28, 1.0)
    vol.inputs["Density"].default_value = 0.26
    vol.inputs["Anisotropy"].default_value = 0.45
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    rng = random.Random(303)
    ox, oy, oz = origin
    for i in range(11):
        t = i / 10.0
        r = 0.85 + t * 1.95
        mesh = bpy.data.meshes.new(f"Dust_{i}")
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
        bm.to_mesh(mesh)
        bm.free()
        for p in mesh.polygons:
            p.use_smooth = True
        obj = bpy.data.objects.new(f"Dust_{i}", mesh)
        obj.location = (ox - 1.4 - t * 6.5 + rng.uniform(-0.4, 0.4), oy - 0.9 - t * 4.5 + rng.uniform(-0.5, 0.5), oz + r * 0.58)
        obj.scale = (1.35, 1.15, 0.72)
        obj.data.materials.append(mat)
        col.objects.link(obj)

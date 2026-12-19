"""Four hero modular AAA house presets for Scrap Basin in Blender 5.0.1."""

import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler


def _new_collection(name, parent=None):
    col = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(col)
    return col


def _bevel_mesh(obj, width=0.015, segments=1):
    if width <= 0.0:
        return
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=width,
        segments=segments,
        affect="EDGES",
        clamp_overlap=True,
    )
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def add_box(col, name, pos, size, mat, rot=(0, 0, 0), bevel=0.014, parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Diagonal((*size, 1.0)))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pos
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if bevel > 0:
        _bevel_mesh(obj, width=min(bevel, min(size) * 0.16), segments=1)
    if parent is not None:
        obj.parent = parent
    return obj


def add_cyl(col, name, pos, radius, length, mat, rot=(0, 0, 0), verts=16, parent=None, bevel=0.0):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=verts,
        radius1=radius, radius2=radius, depth=length,
    )
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pos
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if bevel > 0:
        _bevel_mesh(obj, width=bevel, segments=1)
    if parent is not None:
        obj.parent = parent
    return obj


def add_corrugated_sheet(col, name, pos, width, length, mat, rot=(0, 0, 0),
                         ribs=10, amp=0.032, thickness=0.016, parent=None):
    """True extruded sinusoidal/trapezoidal metal sheet with thickness (real rib silhouettes)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    nx = ribs * 4 + 1
    top_f, top_b, bot_f, bot_b = [], [], [], []
    for i in range(nx):
        u = i / (nx - 1)
        x = (u - 0.5) * width
        ph = (u * ribs) % 1.0
        z = amp * (math.sin(ph * 2.0 * math.pi) * 0.5 + 0.5)
        # Trapezoidal flatten tops/valleys
        z = max(0.0, min(amp, (z - amp * 0.15) * 1.4))
        top_f.append(bm.verts.new((x, -length * 0.5, z)))
        top_b.append(bm.verts.new((x, length * 0.5, z)))
        bot_f.append(bm.verts.new((x, -length * 0.5, z - thickness)))
        bot_b.append(bm.verts.new((x, length * 0.5, z - thickness)))
    for i in range(nx - 1):
        bm.faces.new((top_f[i], top_f[i + 1], top_b[i + 1], top_b[i]))
        bm.faces.new((bot_b[i], bot_b[i + 1], bot_f[i + 1], bot_f[i]))
        bm.faces.new((bot_f[i], bot_f[i + 1], top_f[i + 1], top_f[i]))
        bm.faces.new((top_b[i], top_b[i + 1], bot_b[i + 1], bot_b[i]))
    bm.faces.new((bot_b[0], bot_f[0], top_f[0], top_b[0]))
    bm.faces.new((bot_f[-1], bot_b[-1], top_b[-1], top_f[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pos
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def add_sagging_tarp(col, name, pos, width, length, mat, rot=(0, 0, 0), sag=0.18, parent=None):
    """Catenary-draped canvas awning with subtle wind ripple."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    nu, nv = 12, 8
    grid = []
    for j in range(nv + 1):
        v = j / nv
        y = (v - 0.5) * length
        row = []
        for i in range(nu + 1):
            u = i / nu
            x = (u - 0.5) * width
            # droop greatest mid-span and toward outer edge
            c = 4.0 * u * (1.0 - u)
            z = -sag * (0.45 + 0.55 * v) * c - 0.04 * math.sin(u * math.pi * 5.0) * v
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pos
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    sol = obj.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.018
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def add_sign_board(col, name, pos, w, h, mat, rot=(0, 0, 0), parent=None):
    """Framed painted metal sign with proper frontal UV projection."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    v0 = bm.verts.new((-w * 0.5, 0, -h * 0.5))
    v1 = bm.verts.new((w * 0.5, 0, -h * 0.5))
    v2 = bm.verts.new((w * 0.5, 0, h * 0.5))
    v3 = bm.verts.new((-w * 0.5, 0, h * 0.5))
    f = bm.faces.new((v0, v1, v2, v3))
    uv = bm.loops.layers.uv.new("UVMap")
    coords = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for loop, c in zip(f.loops, coords):
        loop[uv].uv = c
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = pos
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    col.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def add_beam_between(col, name, p1, p2, w, d, mat, parent=None):
    a, b = Vector(p1), Vector(p2)
    vec = b - a
    length = vec.length
    if length < 1e-4:
        return None
    mid = (a + b) * 0.5
    quat = vec.normalized().to_track_quat("Z", "Y")
    return add_box(col, name, mid, (w, d, length), mat, rot=quat.to_euler(), bevel=min(0.01, w * 0.12), parent=parent)


def _add_window(col, name, pos, w, h, yaw, mats, lit=False, parent=None):
    """Recessed window assembly: timber/steel casing, sill, glazing, mullions, and hood flashing."""
    root = bpy.data.objects.new(name, None)
    root.location = pos
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)
    root.parent = parent
    glass = mats["glass_lit"] if lit else mats["glass_dark"]
    add_box(col, f"{name}_Glass", (0, -0.02, 0), (w - 0.1, 0.04, h - 0.1), glass, bevel=0.0, parent=root)
    # Outer casing frame
    add_box(col, f"{name}_Top", (0, 0.03, h * 0.5 - 0.04), (w + 0.08, 0.14, 0.08), mats["iron"], parent=root)
    add_box(col, f"{name}_Bot", (0, 0.09, -h * 0.5 + 0.03), (w + 0.18, 0.28, 0.07), mats["timber"], parent=root)
    for sx in (-1, 1):
        add_box(col, f"{name}_Jamb{sx}", (sx * (w * 0.5 - 0.04), 0.03, 0), (0.08, 0.14, h), mats["iron"], parent=root)
    # Mullions
    add_box(col, f"{name}_MullV", (0, 0.02, 0), (0.045, 0.08, h - 0.1), mats["iron"], bevel=0.004, parent=root)
    add_box(col, f"{name}_MullH", (0, 0.02, 0.08), (w - 0.1, 0.08, 0.045), mats["iron"], bevel=0.004, parent=root)
    # Angled rain hood
    add_corrugated_sheet(col, f"{name}_Hood", (0, 0.22, h * 0.5 + 0.10), w + 0.34, 0.44, mats["rust_heavy"],
                         rot=(-0.34, 0, 0), ribs=6, amp=0.02, parent=root)
    return root


def _add_door(col, name, pos, yaw, mat_panel, mats, parent=None):
    root = bpy.data.objects.new(name, None)
    root.location = pos
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)
    root.parent = parent
    w, h = 1.04, 2.18
    add_box(col, f"{name}_Panel", (0, 0.0, h * 0.5), (w, 0.07, h), mat_panel, parent=root)
    add_box(col, f"{name}_Kick", (0, 0.042, 0.22), (w - 0.06, 0.02, 0.38), mats["iron"], bevel=0.004, parent=root)
    add_box(col, f"{name}_Pane", (0, 0.042, 1.56), (0.46, 0.02, 0.52), mats["glass_dark"], bevel=0.004, parent=root)
    add_box(col, f"{name}_Bar", (0, 0.052, 1.56), (0.48, 0.025, 0.04), mats["iron"], bevel=0.004, parent=root)
    add_box(col, f"{name}_Handle", (0.36, 0.085, 1.02), (0.14, 0.06, 0.045), mats["steel_bare"], parent=root)
    add_box(col, f"{name}_Step", (0, 0.22, 0.06), (w + 0.24, 0.42, 0.12), mats["iron"], parent=root)
    for sx in (-1, 1):
        add_box(col, f"{name}_Frame{sx}", (sx * (w * 0.5 + 0.05), 0.04, h * 0.5), (0.1, 0.16, h + 0.08), mats["iron"], parent=root)
    add_box(col, f"{name}_Header", (0, 0.04, h + 0.05), (w + 0.2, 0.16, 0.1), mats["iron"], parent=root)
    return root


def _add_ladder(col, name, base_pos, height, yaw, mats, lean=0.22, parent=None):
    root = bpy.data.objects.new(name, None)
    root.location = base_pos
    root.rotation_euler = (lean, 0, yaw)
    col.objects.link(root)
    root.parent = parent
    for sx in (-0.34, 0.34):
        add_box(col, f"{name}_Rail{sx}", (sx, 0, height * 0.5 + 0.15), (0.065, 0.095, height + 0.55), mats["iron"], bevel=0.008, parent=root)
    steps = max(4, int(height / 0.32))
    for i in range(steps):
        z = 0.22 + i * (height / steps)
        add_cyl(col, f"{name}_Rung{i}", (0, 0, z), 0.025, 0.68, mats["timber"], rot=(0, math.pi * 0.5, 0), verts=10, parent=root)
    return root


def _add_ac_unit(col, name, pos, yaw, mats, parent=None):
    root = bpy.data.objects.new(name, None)
    root.location = pos
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)
    root.parent = parent
    add_box(col, f"{name}_Body", (0, 0, 0), (1.18, 0.48, 0.72), mats["white_enamel"], parent=root)
    add_cyl(col, f"{name}_FanRing", (-0.24, 0.25, 0), 0.27, 0.06, mats["dark_steel"], rot=(math.pi * 0.5, 0, 0), verts=18, parent=root)
    for k in range(-2, 3):
        add_box(col, f"{name}_Grl{k}", (-0.24, 0.28, k * 0.1), (0.50, 0.025, 0.024), mats["steel_bare"], bevel=0.002, parent=root)
    for k in range(5):
        add_box(col, f"{name}_Sl{k}", (0.28 + k * 0.055, 0.245, 0), (0.022, 0.03, 0.48), mats["iron"], bevel=0.002, parent=root)
    # L-brackets
    for sx in (-0.42, 0.42):
        add_box(col, f"{name}_BrV{sx}", (sx, -0.22, -0.45), (0.06, 0.06, 0.52), mats["iron"], parent=root)
        add_box(col, f"{name}_BrH{sx}", (sx, 0.0, -0.39), (0.06, 0.52, 0.06), mats["iron"], parent=root)
    return root


def _add_water_drum(col, name, pos, mats, radius=0.68, height=1.28, mat_key="cont_rust", parent=None):
    root = bpy.data.objects.new(name, None)
    root.location = pos
    col.objects.link(root)
    root.parent = parent
    # Steel cradle legs
    for sx in (-0.46, 0.46):
        for sy in (-0.46, 0.46):
            add_box(col, f"{name}_Leg{sx}{sy}", (sx, sy, 0.34), (0.08, 0.08, 0.68), mats["iron"], parent=root)
    add_box(col, f"{name}_Deck", (0, 0, 0.68), (1.15, 1.15, 0.08), mats["iron"], parent=root)
    add_cyl(col, f"{name}_Tank", (0, 0, 0.72 + height * 0.5), radius, height, mats[mat_key], verts=20, parent=root)
    for f in (0.15, 0.5, 0.85):
        add_cyl(col, f"{name}_Band{f}", (0, 0, 0.72 + height * f), radius + 0.028, 0.055, mats["iron"], verts=20, parent=root)
    add_cyl(col, f"{name}_Cap", (0, 0, 0.72 + height + 0.08), radius * 0.32, 0.16, mats["iron"], verts=14, parent=root)
    return root


def _add_dish(col, name, pos, yaw, mats, parent=None):
    root = bpy.data.objects.new(name, None)
    root.location = pos
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)
    root.parent = parent
    add_cyl(col, f"{name}_Mast", (0, 0, 0.55), 0.05, 1.1, mats["iron"], verts=10, parent=root)
    mesh = bpy.data.meshes.new(f"{name}_Dish")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=18, v_segments=10, radius=0.62)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    dish = bpy.data.objects.new(f"{name}_Dish", mesh)
    dish.location = (0, 0.05, 1.18)
    dish.scale = (1.0, 0.24, 1.0)
    dish.rotation_euler = (-0.52, 0, 0)
    dish.data.materials.append(mats["white_enamel"])
    col.objects.link(dish)
    dish.parent = root
    add_beam_between(col, f"{name}_Feed", (0, 0.05, 1.18), (0, 0.62, 1.48), 0.03, 0.03, mats["iron"], parent=root)
    add_cyl(col, f"{name}_Lnb", (0, 0.62, 1.48), 0.055, 0.12, mats["dark_steel"], rot=(1.0, 0, 0), verts=10, parent=root)
    return root


def _add_oil_drum(col, name, pos, mat, mats, rot=(0, 0, 0), parent=None):
    root = bpy.data.objects.new(name, None)
    root.location = pos
    root.rotation_euler = rot
    col.objects.link(root)
    root.parent = parent
    add_cyl(col, f"{name}_Cyl", (0, 0, 0.45), 0.29, 0.9, mat, verts=16, parent=root)
    for z in (0.04, 0.30, 0.60, 0.86):
        add_cyl(col, f"{name}_Rib{z}", (0, 0, z), 0.305, 0.035, mats["iron"], verts=16, parent=root)
    return root


def _add_shack_box(col, name, center, w, d, h, wall_mat, roof_mat, mats,
                   yaw=0, roll=0, pitch_roof=0.14, lit=False, door=True, seed=1, parent=None):
    """Reusable high-detail corrugated shack module with framing, door, windows, and sloped roof."""
    rng = random.Random(seed)
    root = bpy.data.objects.new(name, None)
    root.location = center
    root.rotation_euler = (0, roll, yaw)
    col.objects.link(root)
    root.parent = parent

    # Structural core + dark interior backing
    add_box(col, f"{name}_Core", (0, 0, h * 0.5), (w - 0.18, d - 0.18, h - 0.04), mats["iron"], bevel=0.0, parent=root)

    # Corner steel angle-iron posts & horizontal sill/header plates
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(col, f"{name}_Post{sx}{sy}", (sx * w * 0.5, sy * d * 0.5, h * 0.5), (0.16, 0.16, h + 0.08), mats["iron"], parent=root)
    for z in (0.08, h - 0.06):
        add_box(col, f"{name}_RingF{z}", (0, d * 0.5, z), (w + 0.16, 0.14, 0.14), mats["iron"], parent=root)
        add_box(col, f"{name}_RingB{z}", (0, -d * 0.5, z), (w + 0.16, 0.14, 0.14), mats["iron"], parent=root)
        add_box(col, f"{name}_RingL{z}", (-w * 0.5, 0, z), (0.14, d + 0.16, 0.14), mats["iron"], parent=root)
        add_box(col, f"{name}_RingR{z}", (w * 0.5, 0, z), (0.14, d + 0.16, 0.14), mats["iron"], parent=root)

    # Corrugated cladding panels on all 4 facades (mix in an accent rust/ochre patch panel!)
    accent_choices = [mats["corr_rust"], mats["corr_ochre"], mats["corr_cream"], wall_mat]
    for idx, (side_y, rot_z) in enumerate(((d * 0.5, 0), (-d * 0.5, math.pi))):
        n_pan = 3
        pw = w / n_pan
        for i in range(n_pan):
            px = (i - (n_pan - 1) * 0.5) * pw
            pmat = wall_mat if (i != 0 or rng.random() > 0.35) else rng.choice(accent_choices)
            add_corrugated_sheet(col, f"{name}_WallFB{idx}_{i}", (px, side_y, h * 0.5), pw + 0.04, h - 0.06, pmat,
                                 rot=(math.pi * 0.5, 0, rot_z), ribs=5, amp=0.036, parent=root)
    for idx, (side_x, rot_z) in enumerate(((w * 0.5, -math.pi * 0.5), (-w * 0.5, math.pi * 0.5))):
        n_pan = 2
        pd = d / n_pan
        for i in range(n_pan):
            py = (i - (n_pan - 1) * 0.5) * pd
            pmat = wall_mat if rng.random() > 0.3 else rng.choice(accent_choices)
            add_corrugated_sheet(col, f"{name}_WallLR{idx}_{i}", (side_x, py, h * 0.5), pd + 0.04, h - 0.06, pmat,
                                 rot=(math.pi * 0.5, 0, rot_z), ribs=5, amp=0.036, parent=root)

    # Door & front/side recessed windows
    if door:
        _add_door(col, f"{name}_Door", (-w * 0.22, d * 0.5 + 0.04, 0), 0, mats["corr_rust"], mats, parent=root)
        _add_window(col, f"{name}_WinF", (w * 0.22, d * 0.5 + 0.05, h * 0.56), 1.48, 1.05, 0, mats, lit=lit, parent=root)
    else:
        _add_window(col, f"{name}_WinF1", (-w * 0.22, d * 0.5 + 0.05, h * 0.55), 1.32, 1.02, 0, mats, lit=lit, parent=root)
        _add_window(col, f"{name}_WinF2", (w * 0.24, d * 0.5 + 0.05, h * 0.55), 1.32, 1.02, 0, mats, lit=False, parent=root)
    _add_window(col, f"{name}_WinR", (w * 0.5 + 0.05, 0.0, h * 0.58), 1.24, 0.92, -math.pi * 0.5, mats, lit=lit, parent=root)
    _add_window(col, f"{name}_WinL", (-w * 0.5 - 0.05, 0.0, h * 0.58), 1.24, 0.92, math.pi * 0.5, mats, lit=False, parent=root)

    # Sloped roof rafters + overhanging ribbed corrugated metal sheets with staggered patch ends
    roof_z = h + 0.14 + (d * 0.5) * math.tan(pitch_roof)
    for rx in (-w * 0.42, 0.0, w * 0.42):
        add_box(col, f"{name}_Rafter{rx}", (rx, 0, roof_z - 0.1), (0.1, d + 1.0, 0.12), mats["timber_dark"],
                rot=(-pitch_roof, 0, 0), parent=root)
    n_roof = 5
    rw = (w + 1.1) / n_roof
    for j in range(n_roof):
        ox = (j - (n_roof - 1) * 0.5) * rw
        rmat = roof_mat if j not in (1, 4) or rng.random() > 0.45 else mats["corr_rust"]
        jit = (rng.random() - 0.5) * 0.16
        add_corrugated_sheet(col, f"{name}_Roof{j}", (ox, jit, roof_z), rw + 0.06, d + 1.25 + rng.random() * 0.2,
                             rmat, rot=(-pitch_roof, 0, 0), ribs=5, amp=0.042, thickness=0.02, parent=root)
    # Fascia gutter edge
    add_box(col, f"{name}_FasciaF", (0, d * 0.5 + 0.62, roof_z - (d * 0.5 + 0.62) * math.tan(pitch_roof) - 0.06),
            (w + 1.16, 0.06, 0.14), mats["iron"], parent=root)

    return root, roof_z


def build_stilt_compound(location, yaw, mats, parent_col=None, seed=11):
    """Preset 01: Multi-storey hero stilt compound (3 stacked weathered shacks + deck + tarp + props)."""
    col = _new_collection("Preset_01_StiltCompound", parent_col)
    root = bpy.data.objects.new("Preset_StiltCompound", None)
    root.location = location
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)

    lift = 4.05
    # Concrete footing pads + battered timber/steel stilts + diagonal cross-bracing
    xs = (-2.65, 0.0, 2.65)
    ys = (-2.15, 0.55, 3.05)
    for x in xs:
        for y in ys:
            if x == 0.0 and y == 0.55:
                continue
            add_box(col, f"SC_Foot_{x}_{y}", (x, y, 0.22), (0.68, 0.68, 0.44), mats["concrete"], bevel=0.04, parent=root)
            add_box(col, f"SC_Cap_{x}_{y}", (x, y, 0.46), (0.36, 0.36, 0.08), mats["iron"], parent=root)
            post_mat = mats["timber"] if abs(x) > 0.1 else mats["iron"]
            add_box(col, f"SC_Post_{x}_{y}", (x, y, lift * 0.5 + 0.2), (0.26, 0.26, lift - 0.3), post_mat, parent=root)
            add_box(col, f"SC_Collar_{x}_{y}", (x, y, lift - 0.48), (0.36, 0.36, 0.16), mats["rust_heavy"], parent=root)

    # Diagonal X-bracing under stilts (front/back & side bays)
    for y in (-2.15, 3.05):
        add_beam_between(col, f"SC_XB1_{y}", (-2.65, y, 0.65), (0.0, y, lift - 0.4), 0.11, 0.11, mats["iron"], parent=root)
        add_beam_between(col, f"SC_XB2_{y}", (0.0, y, 0.65), (2.65, y, lift - 0.4), 0.11, 0.11, mats["iron"], parent=root)
    for x in (-2.65, 2.65):
        add_beam_between(col, f"SC_XS1_{x}", (x, -2.15, 0.8), (x, 0.55, lift - 0.4), 0.11, 0.11, mats["timber_dark"], parent=root)
        add_beam_between(col, f"SC_XS2_{x}", (x, 0.55, 0.8), (x, 3.05, lift - 0.4), 0.11, 0.11, mats["timber_dark"], parent=root)

    # Rim joists + planked timber deck
    for y in ys:
        add_box(col, f"SC_Joist_{y}", (0, y, lift - 0.18), (6.8, 0.24, 0.32), mats["iron"], parent=root)
    for i in range(18):
        px = -3.2 + i * 0.376
        add_box(col, f"SC_Plank_{i}", (px, 0.5, lift + 0.05), (0.33, 6.2 + (i % 3) * 0.12, 0.1),
                mats["timber"] if i % 2 else mats["timber_dark"], bevel=0.008, parent=root)

    # Salvaged access ladder up to flood deck
    _add_ladder(col, "SC_Ladder", (-1.55, 4.15, 0), lift + 0.2, 0, mats, lean=0.28, parent=root)

    # Front safety railing on deck
    for sx in (-3.15, -0.6, 1.3, 3.15):
        add_box(col, f"SC_RPost_{sx}", (sx, 3.45, lift + 0.58), (0.09, 0.09, 1.05), mats["iron"], parent=root)
    add_box(col, "SC_RTop", (1.25, 3.45, lift + 1.05), (3.95, 0.08, 0.08), mats["timber"], parent=root)
    add_box(col, "SC_RMid", (1.25, 3.45, lift + 0.58), (3.95, 0.06, 0.06), mats["iron"], parent=root)

    # Tier 1: Teal base cabin
    _add_shack_box(col, "SC_Tier1", (0, -0.1, lift + 0.1), 5.6, 4.3, 2.95,
                   mats["corr_teal"], mats["corr_rust"], mats, yaw=0.0, pitch_roof=0.04, lit=True, door=True, seed=seed, parent=root)

    # Tier 2: Offset Burnt-Orange middle cabin + cantilevered balcony + diagonal knees
    t2_z = lift + 3.15
    add_box(col, "SC_T2Deck", (-0.35, 1.25, t2_z), (5.8, 3.4, 0.14), mats["iron"], parent=root)
    add_beam_between(col, "SC_T2KneeL", (-2.6, 2.6, lift + 1.8), (-2.6, 2.6, t2_z), 0.12, 0.12, mats["iron"], parent=root)
    add_beam_between(col, "SC_T2KneeR", (2.1, 2.6, lift + 1.8), (2.1, 2.6, t2_z), 0.12, 0.12, mats["iron"], parent=root)
    _add_shack_box(col, "SC_Tier2", (-0.35, 0.05, t2_z + 0.08), 5.1, 4.0, 2.8,
                   mats["corr_orange"], mats["corr_teal"], mats, yaw=0.06, roll=0.015, pitch_roof=0.06, lit=True, door=True, seed=seed + 5, parent=root)
    # Balcony rail
    for x in (-2.9, -1.0, 0.8, 2.3):
        add_box(col, f"SC_BPost_{x}", (x, 2.8, t2_z + 0.56), (0.075, 0.075, 1.0), mats["iron"], parent=root)
    add_box(col, "SC_BTop", (-0.3, 2.8, t2_z + 1.02), (5.4, 0.07, 0.07), mats["timber"], parent=root)
    # Sagging terracotta shade tarp off Tier 2 balcony + corner support guy poles
    add_sagging_tarp(col, "SC_Tarp", (0.55, 2.55, t2_z + 2.75), 3.6, 2.3, mats["tarp_orange"], rot=(0.18, 0, 0.02), sag=0.22, parent=root)
    for px in (-1.1, 2.2):
        add_beam_between(col, f"SC_TarpPole{px}", (px, 2.8, t2_z + 1.02), (px, 3.62, t2_z + 2.55), 0.055, 0.055, mats["iron"], parent=root)

    # Tier 3: Compact Sun-Ochre & Teal Lookout Crow's Nest
    t3_z = t2_z + 3.05
    _, r3 = _add_shack_box(col, "SC_Tier3", (0.55, -0.35, t3_z), 3.85, 3.25, 2.45,
                           mats["corr_ochre"], mats["corr_slate"], mats, yaw=-0.08, roll=-0.03, pitch_roof=0.19, lit=False, door=False, seed=seed + 11, parent=root)

    # Rooftop hero dressing: water drum, satellite dish, exhaust chimney, radio mast, AC unit
    _add_water_drum(col, "SC_Tank", (-1.85, -0.9, t3_z - 0.12), mats, radius=0.66, height=1.22, mat_key="cont_rust", parent=root)
    _add_dish(col, "SC_Dish", (1.55, 0.5, t3_z + r3 - 0.15), 0.7, mats, parent=root)
    add_cyl(col, "SC_Flue", (-0.25, -0.85, t3_z + r3 + 0.65), 0.14, 1.8, mats["iron"], verts=12, parent=root)
    add_cyl(col, "SC_FlueCap", (-0.25, -0.85, t3_z + r3 + 1.62), 0.24, 0.1, mats["rust_heavy"], verts=12, parent=root)
    add_cyl(col, "SC_Mast", (0.55, -1.5, t3_z + r3 + 1.4), 0.04, 3.2, mats["steel_bare"], verts=8, parent=root)
    add_box(col, "SC_Cross1", (0.55, -1.5, t3_z + r3 + 2.55), (1.35, 0.035, 0.035), mats["steel_bare"], bevel=0.0, parent=root)
    add_box(col, "SC_Cross2", (0.55, -1.5, t3_z + r3 + 2.05), (0.85, 0.035, 0.035), mats["steel_bare"], bevel=0.0, parent=root)
    _add_ac_unit(col, "SC_AC1", (2.92, -1.25, lift + 1.85), -math.pi * 0.5, mats, parent=root)
    _add_ac_unit(col, "SC_AC2", (-2.95, -1.15, t2_z + 1.7), math.pi * 0.5, mats, parent=root)

    # Deck clutter (oil drums)
    _add_oil_drum(col, "SC_Drum1", (2.3, 2.75, lift + 0.1), mats["cont_teal"], mats, parent=root)
    _add_oil_drum(col, "SC_Drum2", (2.8, 2.35, lift + 0.1), mats["corr_orange"], mats, parent=root)
    return root


def build_salvage_shop(location, yaw, mats, parent_col=None, sign_key="sign_parts", seed=22):
    """Preset 02: Ground-level masonry-base salvage market / repair garage."""
    col = _new_collection("Preset_02_SalvageShop", parent_col)
    root = bpy.data.objects.new("Preset_SalvageShop", None)
    root.location = location
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)

    # Brick plinth foundation + concrete apron slab
    add_box(col, "SS_Apron", (0, 1.5, 0.08), (7.6, 8.2, 0.16), mats["concrete"], bevel=0.03, parent=root)
    add_box(col, "SS_Plinth", (0, -0.35, 0.48), (6.9, 5.2, 0.68), mats["brick"], bevel=0.025, parent=root)

    # Main corrugated workshop bay (Cream & Rust)
    _add_shack_box(col, "SS_Base", (0, -0.35, 0.82), 6.6, 4.9, 3.15,
                   mats["corr_cream"], mats["corr_rust"], mats, pitch_roof=0.08, lit=True, door=True, seed=seed, parent=root)

    # Extended service counter awning + poles + sagging fabric valance
    add_corrugated_sheet(col, "SS_Awning", (0, 3.15, 3.05), 7.2, 2.55, mats["corr_teal"],
                         rot=(-0.22, 0, 0), ribs=18, amp=0.038, parent=root)
    for sx in (-3.25, 0.0, 3.25):
        add_cyl(col, f"SS_Pole{sx}", (sx, 4.1, 1.48), 0.075, 2.85, mats["iron"], verts=10, parent=root)
    add_sagging_tarp(col, "SS_Cloth", (-1.55, 3.45, 2.72), 3.3, 1.6, mats["tarp_cream"], rot=(0.35, 0, 0), sag=0.14, parent=root)

    # Painted signage board mounted high on awning fascia
    add_box(col, "SS_SignBack", (0, 4.12, 3.48), (4.6, 0.12, 1.24), mats["iron"], parent=root)
    add_sign_board(col, "SS_Sign", (0, 4.2, 3.48), 4.4, 1.08, mats[sign_key], rot=(0, 0, math.pi), parent=root)

    # Shop counter & stools + barrels + spare tyres
    add_box(col, "SS_Counter", (1.2, 2.58, 0.66), (3.4, 0.92, 0.96), mats["timber"], parent=root)
    add_box(col, "SS_CounterTop", (1.2, 2.66, 1.18), (3.6, 1.12, 0.1), mats["timber_dark"], parent=root)
    for ix in (-0.1, 1.2, 2.5):
        add_cyl(col, f"SS_StoolLeg{ix}", (ix, 3.48, 0.42), 0.055, 0.68, mats["iron"], verts=10, parent=root)
        add_cyl(col, f"SS_StoolTop{ix}", (ix, 3.48, 0.78), 0.24, 0.06, mats["corr_orange"], verts=14, parent=root)
    _add_oil_drum(col, "SS_Drum1", (-2.65, 3.2, 0.16), mats["cont_rust"], mats, parent=root)
    _add_oil_drum(col, "SS_Drum2", (-2.02, 3.55, 0.16), mats["cont_teal"], mats, parent=root)
    # Stacked tyres
    for k in range(3):
        mesh = bpy.data.meshes.new(f"SS_Tire{k}")
        bpy.ops.mesh.primitive_torus_add(major_radius=0.34, minor_radius=0.14, major_segments=18, minor_segments=10,
                                         location=(-2.8, 2.1, 0.3 + k * 0.27))
        t = bpy.context.active_object
        t.name = f"SS_Tire{k}"
        t.data.materials.append(mats["rubber"])
        for c in list(t.users_collection):
            c.objects.unlink(t)
        col.objects.link(t)
        t.parent = root

    # Rooftop small shed loft + water drum + AC
    _, rz = _add_shack_box(col, "SS_Loft", (-1.15, -0.75, 4.18), 3.4, 3.3, 2.35,
                           mats["corr_orange"], mats["corr_slate"], mats, yaw=0.05, pitch_roof=0.15, lit=False, door=False, seed=seed + 7, parent=root)
    _add_water_drum(col, "SS_Tank", (1.95, -0.9, 4.05), mats, radius=0.62, height=1.18, mat_key="cont_teal", parent=root)
    _add_ac_unit(col, "SS_AC", (3.4, 0.2, 2.55), -math.pi * 0.5, mats, parent=root)
    _add_dish(col, "SS_Dish", (0.2, -0.6, 4.18 + rz - 0.1), -0.8, mats, parent=root)
    return root


def build_container_loft(location, yaw, mats, parent_col=None, seed=33):
    """Preset 03: Ribbed ISO 20ft shipping container duplex crowned with a timber/steel loft shack."""
    col = _new_collection("Preset_03_ContainerLoft", parent_col)
    root = bpy.data.objects.new("Preset_ContainerLoft", None)
    root.location = location
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)

    cw, cd, ch = 6.1, 2.6, 2.65
    # Concrete pier blocks
    for sx in (-2.75, 2.75):
        for sy in (-1.05, 1.05):
            add_box(col, f"CL_Pier{sx}{sy}", (sx, sy, 0.2), (0.6, 0.6, 0.4), mats["concrete"], bevel=0.03, parent=root)

    # ISO container structural shell & corner castings
    cz = 0.4 + ch * 0.5
    add_box(col, "CL_Box", (0, 0, cz), (cw - 0.14, cd - 0.14, ch - 0.14), mats["cont_teal"], bevel=0.015, parent=root)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                add_box(col, f"CL_Cast{sx}{sy}{sz}", (sx * (cw * 0.5 - 0.1), sy * (cd * 0.5 - 0.1), cz + sz * (ch * 0.5 - 0.1)),
                        (0.24, 0.24, 0.24), mats["iron"], parent=root)
    # Ribbed corrugated container flanks
    add_corrugated_sheet(col, "CL_RibF", (0, cd * 0.5, cz), cw - 0.35, ch - 0.28, mats["corr_teal"],
                         rot=(math.pi * 0.5, 0, 0), ribs=18, amp=0.055, parent=root)
    add_corrugated_sheet(col, "CL_RibB", (0, -cd * 0.5, cz), cw - 0.35, ch - 0.28, mats["corr_teal"],
                         rot=(math.pi * 0.5, 0, math.pi), ribs=18, amp=0.055, parent=root)
    # End double doors with vertical locking bars
    for dy in (-0.36, 0.36):
        add_cyl(col, f"CL_Lock{dy}", (cw * 0.5 + 0.05, dy, cz), 0.035, ch - 0.36, mats["steel_bare"], verts=8, parent=root)
    add_sign_board(col, "CL_Stencil", (-1.55, cd * 0.5 + 0.075, cz + 0.4), 1.65, 0.58, mats["sign_f04"],
                   rot=(0, 0, math.pi), parent=root)
    _add_window(col, "CL_CutWin", (1.2, cd * 0.5 + 0.07, cz + 0.2), 1.5, 0.92, 0, mats, lit=True, parent=root)

    # Welded roof terrace & safety guardrail
    rz = 0.4 + ch
    add_box(col, "CL_Terrace", (0, 0.35, rz + 0.08), (cw + 0.6, cd + 1.55, 0.14), mats["iron"], parent=root)
    for i in range(16):
        px = -3.0 + i * 0.4
        add_box(col, f"CL_TPlank{i}", (px, 0.35, rz + 0.18), (0.36, cd + 1.4, 0.07), mats["timber"], bevel=0.006, parent=root)
    for sx in (-3.1, -1.0, 1.1, 3.1):
        add_box(col, f"CL_GR{sx}", (sx, 2.35, rz + 0.68), (0.07, 0.07, 0.98), mats["iron"], parent=root)
    add_box(col, "CL_GRTop", (0, 2.35, rz + 1.12), (6.3, 0.065, 0.065), mats["timber"], parent=root)

    # Upper offset corrugated shack cabin
    _, r2 = _add_shack_box(col, "CL_Upper", (-0.55, -0.1, rz + 0.22), 4.45, 3.1, 2.6,
                           mats["corr_ochre"], mats["corr_orange"], mats, yaw=0.09, roll=0.02, pitch_roof=0.14, lit=True, door=True, seed=seed, parent=root)
    add_sagging_tarp(col, "CL_Tarp", (2.15, 0.55, rz + 2.6), 2.4, 2.6, mats["tarp_teal"], rot=(0.12, 0.26, 0), sag=0.18, parent=root)
    _add_ladder(col, "CL_Ladder", (2.15, 2.25, 0), rz + 0.18, 0, mats, lean=0.18, parent=root)
    _add_water_drum(col, "CL_Tank", (2.25, -0.65, rz + 0.22), mats, radius=0.58, height=1.1, mat_key="cont_rust", parent=root)
    add_cyl(col, "CL_Chim", (-2.1, -0.75, rz + 0.22 + r2 + 0.5), 0.12, 1.5, mats["iron"], verts=10, parent=root)
    _add_ac_unit(col, "CL_AC", (-3.15, 0.1, cz), math.pi * 0.5, mats, parent=root)
    return root


def build_pump_tower(location, yaw, mats, parent_col=None, seed=44):
    """Preset 04: Tall narrow 4-leg steel lattice water & radio lookout tower."""
    col = _new_collection("Preset_04_PumpTower", parent_col)
    root = bpy.data.objects.new("Preset_PumpTower", None)
    root.location = location
    root.rotation_euler = (0, 0, yaw)
    col.objects.link(root)

    base_r = 2.05
    top_r = 1.48
    h_deck = 6.2
    # Concrete pads & battered steel legs
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(col, f"PT_Pad{sx}{sy}", (sx * base_r, sy * base_r, 0.28), (0.85, 0.85, 0.56), mats["concrete"], bevel=0.05, parent=root)
            add_beam_between(col, f"PT_Leg{sx}{sy}", (sx * base_r, sy * base_r, 0.5),
                             (sx * top_r, sy * top_r, h_deck), 0.22, 0.22, mats["iron"], parent=root)
    # Two tiers of horizontal girts & X-bracing
    for z0, z1 in ((0.6, 3.3), (3.3, h_deck)):
        t0, t1 = (z0 - 0.5) / (h_deck - 0.5), (z1 - 0.5) / (h_deck - 0.5)
        r0 = base_r + (top_r - base_r) * t0
        r1 = base_r + (top_r - base_r) * t1
        for s in (-1, 1):
            add_beam_between(col, f"PT_GirtY{z1}{s}", (-r1, s * r1, z1), (r1, s * r1, z1), 0.14, 0.14, mats["iron"], parent=root)
            add_beam_between(col, f"PT_GirtX{z1}{s}", (s * r1, -r1, z1), (s * r1, r1, z1), 0.14, 0.14, mats["iron"], parent=root)
            add_beam_between(col, f"PT_X1Y{z0}{s}", (-r0, s * r0, z0), (r1, s * r1, z1), 0.085, 0.085, mats["rust_heavy"], parent=root)
            add_beam_between(col, f"PT_X2Y{z0}{s}", (r0, s * r0, z0), (-r1, s * r1, z1), 0.085, 0.085, mats["rust_heavy"], parent=root)
            add_beam_between(col, f"PT_X1X{z0}{s}", (s * r0, -r0, z0), (s * r1, r1, z1), 0.085, 0.085, mats["rust_heavy"], parent=root)
            add_beam_between(col, f"PT_X2X{z0}{s}", (s * r0, r0, z0), (s * r1, -r1, z1), 0.085, 0.085, mats["rust_heavy"], parent=root)

    # Central vertical supply pipe
    add_cyl(col, "PT_Pipe", (0.25, -0.35, h_deck * 0.5 + 0.4), 0.24, h_deck + 0.8, mats["rust_heavy"], verts=14, parent=root)
    for z in (1.6, 3.3, 4.9):
        add_cyl(col, f"PT_Flange{z}", (0.25, -0.35, z), 0.34, 0.1, mats["iron"], verts=14, parent=root)

    # Hazard-banded elevated platform deck & railing
    add_box(col, "PT_Deck", (0, 0, h_deck + 0.12), (4.65, 4.65, 0.24), mats["hazard"], parent=root)
    for sx in (-2.25, 0, 2.25):
        for sy in (-2.25, 2.25):
            add_box(col, f"PT_RP{sx}{sy}", (sx, sy, h_deck + 0.7), (0.075, 0.075, 1.05), mats["iron"], parent=root)
    for sy in (-2.25, 2.25):
        add_box(col, f"PT_RTY{sy}", (0, sy, h_deck + 1.18), (4.55, 0.065, 0.065), mats["iron"], parent=root)
    for sx in (-2.25, 2.25):
        add_box(col, f"PT_RTX{sx}", (sx, 0, h_deck + 1.18), (0.065, 4.55, 0.065), mats["iron"], parent=root)

    _add_ladder(col, "PT_Ladder", (0, 2.55, 0), h_deck + 0.25, 0, mats, lean=0.08, parent=root)

    # Riveted cylindrical WATER tank crowning the tower
    tz = h_deck + 0.24
    add_cyl(col, "PT_Tank", (0, 0, tz + 1.95), 1.85, 3.7, mats["cont_rust"], verts=24, parent=root)
    for z in (0.4, 1.1, 1.8, 2.5, 3.2):
        add_cyl(col, f"PT_Hoop{z}", (0, 0, tz + z), 1.90, 0.085, mats["iron"], verts=24, parent=root)
    # Conical tank roof cap
    mesh = bpy.data.meshes.new("PT_Roof")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=2.12, radius2=0.14, depth=1.12)
    bm.to_mesh(mesh)
    bm.free()
    roof = bpy.data.objects.new("PT_Roof", mesh)
    roof.location = (0, 0, tz + 4.35)
    roof.data.materials.append(mats["corr_teal"])
    col.objects.link(roof)
    roof.parent = root

    add_sign_board(col, "PT_Sign", (0, 1.96, tz + 1.95), 2.75, 0.72, mats["sign_water"],
                   rot=(0, 0, math.pi), parent=root)
    add_cyl(col, "PT_Antenna", (0, 0, tz + 5.7), 0.05, 2.1, mats["steel_bare"], verts=8, parent=root)
    add_cyl(col, "PT_Beacon", (0, 0, tz + 6.82), 0.14, 0.24, mats["beacon"], verts=12, parent=root)
    return root

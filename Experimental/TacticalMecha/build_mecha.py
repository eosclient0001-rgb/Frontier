"""High-detail tactical bipedal mecha — hard-surface armor, decals, walk + aim + burst-fire animation in Blender 5.0.1."""

import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector, Euler

OUT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(OUT_DIR))
import textures  # noqa: E402

FRAMES_DIR = Path("/tmp/tactical_mecha_frames_v2")
FRAMES_DIR.mkdir(parents=True, exist_ok=True)

RENDER_MODE = os.environ.get("MECHA_MODE", "full")  # preview | full
TOTAL_FRAMES = 90   # 4.5s @ 20 fps combat sequence: walk -> brace & aim -> burst fire -> recover
FPS = 20
RES_X = 768 if RENDER_MODE == "preview" else 640
RES_Y = 540 if RENDER_MODE == "preview" else 480
SAMPLES = 20 if RENDER_MODE == "preview" else 10
SHOT_FRAMES = [46, 53, 60, 68]


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, metallic=0.0, roughness=0.42, emission=None, emission_strength=0.0,
             coat=0.0, bump_scale=0.0, bump_strength=0.06, voronoi_scale=0.0, edge_wear=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    # Procedural AO dirt + subtle metallic edge scuffing for genuine photoreal industrial finish
    if edge_wear:
        ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
        ao.samples = 4
        ao.inputs["Distance"].default_value = 0.22
        ao.inputs["Color"].default_value = (*color, 1.0)
        mix_ao = nt.nodes.new("ShaderNodeMix")
        mix_ao.data_type = "RGBA"
        mix_ao.blend_type = "MULTIPLY"
        mix_ao.inputs["Factor"].default_value = 0.55
        mix_ao.inputs[6].default_value = (*color, 1.0)
        dark_col = (color[0] * 0.42, color[1] * 0.42, color[2] * 0.42, 1.0)
        mix_ao.inputs[7].default_value = dark_col
        # Use AO factor to darken crevices cleanly
        inv = nt.nodes.new("ShaderNodeMath")
        inv.operation = "SUBTRACT"
        inv.inputs[0].default_value = 1.0
        nt.links.new(ao.outputs["AO"], inv.inputs[1])
        nt.links.new(inv.outputs["Value"], mix_ao.inputs["Factor"])

        geom = nt.nodes.new("ShaderNodeNewGeometry")
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.565
        ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        ramp.color_ramp.elements[1].position = 0.640
        ramp.color_ramp.elements[1].color = (0.45, 0.45, 0.45, 1.0)
        nt.links.new(geom.outputs["Pointiness"], ramp.inputs["Fac"])

        mix_edge = nt.nodes.new("ShaderNodeMix")
        mix_edge.data_type = "RGBA"
        mix_edge.inputs[7].default_value = (min(1.0, color[0] * 1.45 + 0.025), min(1.0, color[1] * 1.45 + 0.025), min(1.0, color[2] * 1.45 + 0.025), 1.0)
        nt.links.new(ramp.outputs["Color"], mix_edge.inputs["Factor"])
        nt.links.new(mix_ao.outputs[2], mix_edge.inputs[6])
        nt.links.new(mix_edge.outputs[2], bsdf.inputs["Base Color"])

    if voronoi_scale > 0.0:
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.inputs["Scale"].default_value = voronoi_scale
        vor.inputs["Randomness"].default_value = 0.0
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.004
        nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    elif bump_scale > 0.0:
        tex = nt.nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = bump_scale
        tex.inputs["Detail"].default_value = 7.0
        tex.inputs["Roughness"].default_value = 0.62
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.006
        nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_image_mat(name, img, metallic=0.18, roughness=0.42, repeat=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    if repeat != 1.0:
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (repeat, repeat, 1.0)
        coord = nt.nodes.new("ShaderNodeTexCoord")
        nt.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def make_empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def bevel_obj(obj, width=0.010, segments=1):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(28)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier="Bevel")


def add_box(name, size, loc, mat, parent=None, rot=(0, 0, 0), bevel=0.008, smooth=False):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        bevel_obj(obj, width=min(bevel, min(size) * 0.24), segments=1)
    for p in obj.data.polygons:
        p.use_smooth = smooth
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_decal_quad(name, w, h, loc, rot, mat, parent):
    """UV-mapped flat decal plate slightly offset off armor faces for razor-sharp stencils."""
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (w, h, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_cyl(name, r, depth, loc, mat, parent=None, rot=(0, 0, 0), verts=14, bevel=0.0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        bevel_obj(obj, width=min(bevel, r * 0.25), segments=1)
    for p in obj.data.polygons:
        p.use_smooth = False
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_bolt_ring(prefix, loc, axis_rot, radius, bolt_r, count, mat, parent):
    grp = make_empty(prefix, loc=loc, rot=axis_rot, parent=parent)
    for i in range(count):
        a = (i / count) * 2.0 * math.pi
        add_cyl(f"{prefix}_B{i}", bolt_r, bolt_r * 1.4, (math.cos(a) * radius, math.sin(a) * radius, 0), mat, parent=grp, verts=6)
    return grp


def add_servo_drum(prefix, r, width, loc, m_dark, m_frame, m_steel, parent, rot=(0, math.pi / 2, 0)):
    """Multi-tiered machined mechanical servo joint with flanges, inner bolt ring & chrome bearing."""
    grp = make_empty(prefix, loc=loc, rot=rot, parent=parent)
    add_cyl(f"{prefix}_Main", r, width, (0, 0, 0), m_dark, parent=grp, verts=16, bevel=0.006)
    add_cyl(f"{prefix}_Rim", r * 0.86, width * 1.12, (0, 0, 0), m_frame, parent=grp, verts=16, bevel=0.004)
    add_cyl(f"{prefix}_Core", r * 0.42, width * 1.24, (0, 0, 0), m_steel, parent=grp, verts=12)
    for side in (-1, 1):
        add_bolt_ring(f"{prefix}_BR{side}", (0, 0, side * width * 0.59), (0, 0, 0), r * 0.65, r * 0.08, 6, m_steel, grp)
    return grp


def add_piston(prefix, p1, p2, r_outer, m_dark, m_steel, parent):
    """Two-stage realistic hydraulic actuator (sleeve + collar + bright chrome shaft + mount eyelets)."""
    a = Vector(p1)
    b = Vector(p2)
    diff = b - a
    length = diff.length
    if length < 1e-4:
        return None
    rot = diff.to_track_quat("Z", "Y").to_euler()
    grp = make_empty(prefix, loc=a, rot=rot, parent=parent)
    sleeve_len = length * 0.52
    add_cyl(f"{prefix}_Sleeve", r_outer, sleeve_len, (0, 0, sleeve_len * 0.5), m_dark, parent=grp, verts=12, bevel=0.002)
    add_cyl(f"{prefix}_Collar", r_outer * 1.25, r_outer * 1.1, (0, 0, sleeve_len), m_steel, parent=grp, verts=12)
    add_cyl(f"{prefix}_Shaft", r_outer * 0.58, length * 0.94, (0, 0, length * 0.5), m_steel, parent=grp, verts=10)
    add_cyl(f"{prefix}_EyeA", r_outer * 1.1, r_outer * 1.5, (0, 0, 0), m_dark, parent=grp, rot=(0, math.pi / 2, 0), verts=8)
    add_cyl(f"{prefix}_EyeB", r_outer * 1.1, r_outer * 1.5, (0, 0, length), m_dark, parent=grp, rot=(0, math.pi / 2, 0), verts=8)
    return grp


def add_cable(name, p1, p2, sag_vec, radius, mat, parent):
    """Flexible braided dark hydraulic hose curving cleanly between joints."""
    cd = bpy.data.curves.new(name, type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = radius
    cd.bevel_resolution = 3
    cd.resolution_u = 10
    sp = cd.splines.new("BEZIER")
    a = Vector(p1)
    b = Vector(p2)
    mid = (a + b) * 0.5 + Vector(sag_vec)
    sp.bezier_points.add(2)
    for bp, co in zip(sp.bezier_points, (a, mid, b)):
        bp.co = co
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, cd)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def add_rod(name, p1, p2, radius, mat, parent=None, verts=8):
    a = Vector(p1)
    b = Vector(p2)
    diff = b - a
    length = diff.length
    if length < 1e-4:
        return None
    mid = (a + b) * 0.5
    rot = diff.to_track_quat("Z", "Y").to_euler()
    return add_cyl(name, radius, length, mid, mat, parent=parent, rot=rot, verts=verts)


def add_beam(name, p1, p2, sx, sy, mat, parent=None, bevel=0.006):
    a = Vector(p1)
    b = Vector(p2)
    diff = b - a
    length = diff.length
    if length < 1e-4:
        return None
    mid = (a + b) * 0.5
    rot = diff.to_track_quat("Z", "Y").to_euler()
    return add_box(name, (sx, sy, length), mid, mat, parent=parent, rot=rot, bevel=bevel)


def add_prism(name, verts, faces, mat, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.012):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if bevel > 0:
        bevel_obj(obj, width=bevel, segments=1)
    for p in obj.data.polygons:
        p.use_smooth = False
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def build_wedge_plate(name, size, loc, mat, parent, rot=(0, 0, 0), taper_top=0.72, taper_bot=1.0, bevel=0.014):
    sx, sy, sz = size
    hx, hy, hz = sx * 0.5 * taper_bot, sy * 0.5 * taper_bot, sz * 0.5
    ht = sx * 0.5 * taper_top
    hy2 = sy * 0.5 * max(0.75, taper_top * 1.08)
    verts = [
        (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
        (-ht, -hy2, hz), (ht, -hy2, hz), (ht, hy2, hz), (-ht, hy2, hz),
    ]
    faces = [
        (0, 3, 2, 1), (4, 5, 6, 7),
        (0, 1, 5, 4), (2, 3, 7, 6),
        (0, 4, 7, 3), (1, 2, 6, 5),
    ]
    return add_prism(name, verts, faces, mat, parent=parent, loc=loc, rot=rot, bevel=bevel)


def add_bolted_armor_plate(prefix, size, loc, rot, m_olive, m_dark, m_steel, m_cyan, parent,
                           taper_top=0.70, taper_bot=0.88, side_sign=1.0, decal_mat=None):
    """Layered multi-piece tactical armor shield with inner dark frame, bolts, vents, LED slit & stencil."""
    grp = make_empty(prefix, loc=loc, rot=rot, parent=parent)
    sx, sy, sz = size
    # Dark inner recessed backing frame
    build_wedge_plate(f"{prefix}_SubFrame", (sx * 0.72, sy * 1.04, sz * 1.04), (-side_sign * sx * 0.14, 0, 0),
                      m_dark, grp, taper_top=taper_top, taper_bot=taper_bot, bevel=0.008)
    # Main chamfered olive outer armor shell
    build_wedge_plate(f"{prefix}_Shell", size, (0, 0, 0), m_olive, grp,
                      taper_top=taper_top, taper_bot=taper_bot, bevel=0.015)
    # Upper stepped reactive brow cap
    add_box(f"{prefix}_BrowCap", (sx * 0.45, sy * 0.72, sz * 0.14), (side_sign * sx * 0.22, 0.0, sz * 0.30),
            m_dark, grp, bevel=0.006)
    # Louvered side radiator vents (3 crisp angled fins!)
    for vi in range(3):
        add_box(f"{prefix}_Vent_{vi}", (0.025, sy * 0.28, 0.018),
                (side_sign * sx * 0.44, -sy * 0.12, sz * 0.08 - vi * 0.036),
                m_dark, grp, rot=(0, side_sign * 0.35, 0), bevel=0.002)
    # Recessed lower micro panel strip + glowing cyan status slit
    add_box(f"{prefix}_LEDFrm", (0.028, 0.10, 0.040), (side_sign * sx * 0.44, -sy * 0.20, -sz * 0.18),
            m_dark, grp, bevel=0.003)
    add_box(f"{prefix}_LED", (0.020, 0.070, 0.016), (side_sign * sx * 0.455, -sy * 0.20, -sz * 0.18),
            m_cyan, grp, bevel=0.001)
    # Corner machined steel hex fastener studs
    for cy in (-sy * 0.28, sy * 0.26):
        for cz in (-sz * 0.34, sz * 0.32):
            add_cyl(f"{prefix}_Bolt_{cy:.2f}_{cz:.2f}", 0.012, 0.022,
                    (side_sign * sx * 0.43, cy, cz), m_steel, grp, rot=(0, math.pi / 2, 0), verts=6)
    # Side grab handle / tie-down bar
    add_rod(f"{prefix}_Handle", (side_sign * sx * 0.48, sy * 0.18, sz * 0.10),
            (side_sign * sx * 0.48, sy * 0.18, -sz * 0.06), 0.008, m_steel, grp, verts=6)
    if decal_mat is not None:
        ry = math.pi / 2 if side_sign > 0 else -math.pi / 2
        add_decal_quad(f"{prefix}_Decal", sy * 0.48, sz * 0.20,
                       (side_sign * (sx * 0.465), 0.01, -sz * 0.02),
                       (math.pi / 2, 0, ry), decal_mat, grp)
    return grp


def build_truss_frame(prefix, w, h, d, loc, m_dark, m_frame, m_steel, parent):
    """Dense multi-layer hollow industrial chest cage with gussets, honeycomb bars & internal manifold."""
    grp = make_empty(prefix, loc=loc, parent=parent)
    t = 0.044
    for sx in (-w * 0.46, w * 0.46):
        for sy in (-d * 0.44, d * 0.44):
            add_box(f"{prefix}_P_{sx:.2f}_{sy:.2f}", (t, t, h), (sx, sy, 0), m_dark, parent=grp, bevel=0.004)
    for sz in (-h * 0.44, 0.0, h * 0.44):
        for sy in (-d * 0.44, d * 0.44):
            add_box(f"{prefix}_H_{sz:.2f}_{sy:.2f}", (w, t * 0.9, t * 0.9), (0, sy, sz), m_frame, parent=grp, bevel=0.004)
        for sx in (-w * 0.46, w * 0.46):
            add_box(f"{prefix}_D_{sz:.2f}_{sx:.2f}", (t * 0.85, d, t * 0.85), (sx, 0, sz), m_dark, parent=grp, bevel=0.004)
    # Dense geometric cross-truss ribs front & mid-depth
    for y_off in (-d * 0.40, 0.05):
        add_rod(f"{prefix}_X1_{y_off:.2f}", (-w * 0.42, y_off, -h * 0.42), (w * 0.42, y_off, h * 0.42), 0.018, m_frame, grp)
        add_rod(f"{prefix}_X2_{y_off:.2f}", (w * 0.42, y_off, -h * 0.42), (-w * 0.42, y_off, h * 0.42), 0.018, m_frame, grp)
        add_rod(f"{prefix}_X3_{y_off:.2f}", (-w * 0.42, y_off, 0), (0, y_off, h * 0.42), 0.014, m_dark, grp)
        add_rod(f"{prefix}_X4_{y_off:.2f}", (w * 0.42, y_off, 0), (0, y_off, h * 0.42), 0.014, m_dark, grp)
    # Central armored reactor manifold cylinder + cooling fins inside chest cage!
    add_cyl(f"{prefix}_Core", 0.095, h * 0.72, (0, 0.02, -0.02), m_dark, grp, verts=12)
    for rz in (-0.14, -0.06, 0.02, 0.10):
        add_cyl(f"{prefix}_Fin_{rz:.2f}", 0.118, 0.020, (0, 0.02, rz), m_steel, grp, verts=12)
    return grp


def cubic_bezier(p0, p1, p2, p3, t):
    u = 1.0 - t
    return (u ** 3) * p0 + 3 * (u ** 2) * t * p1 + 3 * u * (t ** 2) * p2 + (t ** 3) * p3


def cubic_bezier_tan(p0, p1, p2, p3, t):
    u = 1.0 - t
    return (3 * (u ** 2) * (p1 - p0) + 6 * u * t * (p2 - p1) + 3 * (t ** 2) * (p3 - p2)).normalized()


def build_segmented_ammo_chute(start_pt, end_pt, m_belt, m_dark, m_amber, m_steel, parent, count=26):
    """26 articulated beveled armor link segments + gleaming brass cartridge pips sweeping smoothly into mag!"""
    grp = make_empty("AmmoChute", parent=parent)
    p0 = Vector(start_pt)
    p3 = Vector(end_pt)
    p1 = Vector((-0.90, 0.18, -0.18))
    p2 = Vector((-0.62, -0.34, -0.66))

    # Inner dark flexible liner spine so zero daylight gaps show between plates
    cd = bpy.data.curves.new("AmmoInnerSpine", type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = 0.026
    cd.resolution_u = 16
    sp = cd.splines.new("BEZIER")
    sp.bezier_points.add(1)
    sp.bezier_points[0].co = p0
    sp.bezier_points[0].handle_right = p1
    sp.bezier_points[0].handle_left = p0 + (p0 - p1) * 0.25
    sp.bezier_points[1].co = p3
    sp.bezier_points[1].handle_left = p2
    sp.bezier_points[1].handle_right = p3 + (p3 - p2) * 0.25
    liner = bpy.data.objects.new("AmmoChuteLiner", cd)
    bpy.context.collection.objects.link(liner)
    liner.data.materials.append(m_belt)
    liner.parent = grp

    for i in range(count):
        t = i / (count - 1)
        pos = cubic_bezier(p0, p1, p2, p3, t)
        tan = cubic_bezier_tan(p0, p1, p2, p3, t)
        q = tan.to_track_quat("Z", "Y")
        rot = q.to_euler()
        # Wide ribbed armor link block
        add_box(f"ChuteLink_{i:02d}", (0.145, 0.056, 0.044), pos, m_dark if i % 2 == 0 else m_belt,
                parent=grp, rot=rot, bevel=0.005)
        # Side retention rivet rib + subtle brass cartridge glimpse!
        side_off = q @ Vector((0.068, 0.012, 0.0))
        add_cyl(f"ChuteShell_{i:02d}", 0.010, 0.040, pos + side_off, m_amber, parent=grp, rot=rot, verts=6)
        if i in (6, 13, 20):
            add_box(f"ChuteClamp_{i}", (0.162, 0.070, 0.052), pos, m_steel, parent=grp, rot=rot, bevel=0.004)
    return grp


def build_leg(side_name, sx, mats, decal_mat, parent):
    """Hyper-detailed bipedal leg with 2-stage pistons, servo drums, bolted olive thigh armor & 3-segment claw foot."""
    m_olive, m_dark, m_frame, m_steel, m_cyan, m_tan, m_amber, m_belt = mats
    hip = make_empty(f"Hip_{side_name}", loc=(sx * 0.26, 0.0, 0.02), parent=parent)

    add_servo_drum(f"HipServo_{side_name}", 0.115, 0.20, (sx * 0.05, 0.0, 0.0), m_dark, m_frame, m_steel, hip)
    # Multi-bar skeletal femur frame
    add_box(f"ThighCore_{side_name}", (0.145, 0.21, 0.70), (sx * 0.12, 0.01, -0.34), m_frame, hip, bevel=0.009)
    add_box(f"ThighRibF_{side_name}", (0.12, 0.05, 0.42), (sx * 0.12, -0.115, -0.38), m_dark, hip, bevel=0.006)
    add_piston(f"ThighRearPist_{side_name}", (sx * 0.04, 0.14, -0.06), (sx * 0.09, 0.10, -0.66), 0.026, m_dark, m_steel, hip)
    add_piston(f"ThighFrontPist_{side_name}", (sx * 0.17, -0.11, -0.06), (sx * 0.15, -0.10, -0.60), 0.019, m_dark, m_steel, hip)

    # Signature oversized bolted olive thigh shield with stencil & louvers
    add_bolted_armor_plate(
        f"ThighArmor_{side_name}",
        (0.24, 0.46, 0.72),
        (sx * 0.27, 0.01, -0.20),
        (0.03, sx * -0.20, sx * 0.08),
        m_olive, m_dark, m_steel, m_cyan, hip,
        taper_top=0.68, taper_bot=0.86, side_sign=sx,
        decal_mat=decal_mat if sx > 0 else None,
    )
    add_box(f"ThighKneeHood_{side_name}", (0.16, 0.12, 0.24), (sx * 0.13, -0.13, -0.58), m_olive, hip, rot=(-0.16, 0, 0), bevel=0.010)
    add_cable(f"KneeCable_{side_name}", (sx * 0.06, 0.16, -0.48), (sx * 0.06, 0.14, -0.82), (sx * 0.04, 0.12, -0.02), 0.014, m_belt, hip)

    # Articulated knee caliper + servo drum
    knee = make_empty(f"Knee_{side_name}", loc=(sx * 0.15, 0.02, -0.74), parent=hip)
    add_servo_drum(f"KneeServo_{side_name}", 0.110, 0.22, (0, 0, 0), m_dark, m_frame, m_steel, knee)
    add_box(f"KneeGuard_{side_name}", (0.15, 0.14, 0.21), (0, -0.12, 0.02), m_dark, knee, rot=(-0.18, 0, 0), bevel=0.010)
    add_box(f"KneeCapBar_{side_name}", (0.11, 0.04, 0.055), (0, -0.19, 0.02), m_steel, knee, rot=(-0.18, 0, 0), bevel=0.004)
    # Side caliper plates
    add_box(f"KneeCaliper_{side_name}", (0.040, 0.16, 0.30), (sx * 0.105, 0.0, -0.16), m_frame, knee, bevel=0.005)
    add_cyl(f"KneeSideBolt_{side_name}", 0.016, 0.05, (sx * 0.115, -0.03, -0.25), m_steel, knee, rot=(0, math.pi / 2, 0), verts=6)

    # Detailed slender armored shin cage + twin hydraulic calf actuators
    add_box(f"ShinUpper_{side_name}", (0.132, 0.185, 0.44), (0, 0.02, -0.24), m_dark, knee, rot=(-0.04, 0, 0), bevel=0.009)
    add_box(f"ShinLower_{side_name}", (0.105, 0.145, 0.44), (0, -0.01, -0.60), m_frame, knee, rot=(0.04, 0, 0), bevel=0.008)
    add_box(f"ShinFrontArmor_{side_name}", (0.112, 0.068, 0.48), (0, -0.115, -0.44), m_dark, knee, rot=(0.03, 0, 0), bevel=0.008)
    add_box(f"ShinDamper_{side_name}", (0.030, 0.036, 0.28), (-0.045, -0.105, -0.56), m_steel, knee, bevel=0.003)
    add_box(f"ShinVentBox_{side_name}", (0.095, 0.04, 0.12), (0, -0.15, -0.32), m_frame, knee, bevel=0.004)
    add_piston(f"CalfPistL_{side_name}", (-0.055, 0.11, -0.06), (-0.046, 0.09, -0.78), 0.022, m_dark, m_steel, knee)
    add_piston(f"CalfPistR_{side_name}", (0.055, 0.11, -0.06), (0.046, 0.09, -0.78), 0.022, m_dark, m_steel, knee)

    # Multi-segment ankle + hinged 3-toe claws grounded flat on z = 0.0!
    ankle = make_empty(f"Ankle_{side_name}", loc=(0, -0.01, -0.84), parent=knee)
    add_servo_drum(f"AnkleServo_{side_name}", 0.062, 0.145, (0, 0, 0), m_dark, m_frame, m_steel, ankle)
    add_box(f"AnkleCollar_{side_name}", (0.135, 0.15, 0.08), (0, -0.02, -0.035), m_frame, ankle, bevel=0.008)
    add_box(f"FootCore_{side_name}", (0.15, 0.25, 0.072), (0, -0.04, -0.064), m_dark, ankle, bevel=0.009)
    # Hinged front claw toes + heel spur
    toes = make_empty(f"Toes_{side_name}", loc=(0, -0.12, -0.068), parent=ankle)
    add_box(f"ToeL_{side_name}", (0.060, 0.21, 0.060), (-0.062, -0.09, -0.002), m_dark, toes, rot=(0.08, 0, 0.15), bevel=0.007)
    add_box(f"ToeR_{side_name}", (0.060, 0.21, 0.060), (0.062, -0.09, -0.002), m_dark, toes, rot=(0.08, 0, -0.15), bevel=0.007)
    add_box(f"ToeMid_{side_name}", (0.052, 0.18, 0.050), (0.0, -0.11, -0.006), m_steel, toes, rot=(0.12, 0, 0), bevel=0.005)
    add_box(f"Heel_{side_name}", (0.105, 0.19, 0.060), (0, 0.14, -0.068), m_dark, ankle, rot=(-0.08, 0, 0), bevel=0.007)
    return hip, knee, ankle, toes


def build_muzzle_flash(loc, parent):
    """Translucent fiery incandescent white-to-orange muzzle blast + real Cycles point light."""
    def make_flame_mat(name, core_col, edge_col, strength, fade_pow=1.6):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        mix = nt.nodes.new("ShaderNodeMixShader")
        transp = nt.nodes.new("ShaderNodeBsdfTransparent")
        emit = nt.nodes.new("ShaderNodeEmission")
        emit.inputs["Strength"].default_value = strength
        lw = nt.nodes.new("ShaderNodeLayerWeight")
        lw.inputs["Blend"].default_value = 0.55
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.05
        ramp.color_ramp.elements[0].color = (*core_col, 1.0)
        ramp.color_ramp.elements[1].position = 0.85
        ramp.color_ramp.elements[1].color = (*edge_col, 1.0)
        nt.links.new(lw.outputs["Facing"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], emit.inputs["Color"])
        # Fade edges smoothly into transparent orange plasma so zero hard cone silhouette!
        math_inv = nt.nodes.new("ShaderNodeMath")
        math_inv.operation = "SUBTRACT"
        math_inv.inputs[0].default_value = 1.0
        nt.links.new(lw.outputs["Facing"], math_inv.inputs[1])
        math_pow = nt.nodes.new("ShaderNodeMath")
        math_pow.operation = "POWER"
        math_pow.inputs[1].default_value = fade_pow
        nt.links.new(math_inv.outputs["Value"], math_pow.inputs[0])
        nt.links.new(math_pow.outputs["Value"], mix.inputs["Fac"])
        nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
        nt.links.new(emit.outputs["Emission"], mix.inputs[2])
        nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
        return mat

    m_core = make_flame_mat("FlashCoreMat", (1.0, 0.98, 0.82), (1.0, 0.58, 0.12), 42.0, 1.2)
    m_outer = make_flame_mat("FlashOuterMat", (1.0, 0.55, 0.08), (0.95, 0.14, 0.01), 22.0, 2.0)

    grp = make_empty("MuzzleFlash", loc=loc, parent=parent)
    # Forward tapered spear jet (wide near brake, razor-sharp plasma needle downrange along -Z!)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=0.14, radius2=0.01, depth=0.92, location=(0, 0, -0.46), rotation=(math.pi, 0, 0))
    core = bpy.context.active_object
    core.name = "FlashCore"
    core.data.materials.append(m_core)
    core.parent = grp

    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.26, radius2=0.015, depth=1.32, location=(0, 0, -0.62), rotation=(math.pi, 0, 0))
    outer = bpy.context.active_object
    outer.name = "FlashOuter"
    outer.data.materials.append(m_outer)
    outer.parent = grp

    # Dramatic jagged cross-brake side plumes blasting vertically & horizontally!
    for ang in (0, math.pi * 0.5, math.pi, math.pi * 1.5):
        bpy.ops.mesh.primitive_cone_add(
            vertices=8, radius1=0.10, radius2=0.008, depth=0.72,
            location=(math.cos(ang) * 0.28, math.sin(ang) * 0.28, -0.06),
            rotation=(
                math.pi / 2 if math.sin(ang) == 0 else (math.pi / 2 if math.sin(ang) < 0 else -math.pi / 2),
                0 if math.cos(ang) == 0 else (-math.pi / 2 if math.cos(ang) > 0 else math.pi / 2),
                0,
            ),
        )
        petal = bpy.context.active_object
        petal.name = f"FlashPetal_{ang:.2f}"
        petal.data.materials.append(m_outer)
        petal.parent = grp

    bpy.ops.object.light_add(type="POINT", location=(0, 0, -0.22))
    fl = bpy.context.active_object
    fl.name = "MuzzlePointLight"
    fl.data.color = (1.0, 0.48, 0.12)
    fl.data.shadow_soft_size = 0.22
    fl.data.energy = 0.0
    fl.parent = grp

    grp.scale = (0.001, 0.001, 0.001)
    return grp, fl


def build_rifle(mats, decal_mag, parent):
    """Hyper-detailed heavy bullpup tactical autocannon with slotted shroud, reflex sight, tan mag & muzzle flash."""
    m_olive, m_dark, m_frame, m_steel, m_cyan, m_tan, m_amber, m_belt = mats
    # Local -Z points downrange toward muzzle tip; +Y points UP toward top optic rail!
    gun = make_empty("TacticalRifle", loc=(0, 0, 0), parent=parent)
    length = 1.62

    # Heavy layered upper/lower receivers + cooling vents
    add_box("RifleReceiver", (0.112, 0.185, 0.90), (0, 0.0, 0.12), m_dark, gun, bevel=0.011)
    add_box("RifleSidePlate", (0.126, 0.088, 0.56), (0, -0.01, 0.16), m_frame, gun, bevel=0.006)
    add_box("RifleTanRail", (0.118, 0.044, 0.42), (0, 0.064, 0.24), m_tan, gun, bevel=0.005)
    # Picatinny top rail teeth
    add_box("TopRailBase", (0.064, 0.036, 0.98), (0, 0.106, 0.06), m_frame, gun, bevel=0.004)
    for ti in range(9):
        add_box(f"RailLug_{ti}", (0.072, 0.018, 0.036), (0, 0.126, -0.34 + ti * 0.10), m_dark, gun, bevel=0.002)
    # Holographic tactical reflex sight + dual laser box
    add_box("OpticBase", (0.072, 0.062, 0.18), (0, 0.155, 0.24), m_dark, gun, bevel=0.006)
    add_box("OpticHood", (0.078, 0.074, 0.11), (0, 0.205, 0.22), m_frame, gun, bevel=0.006)
    add_box("OpticLens", (0.058, 0.048, 0.012), (0, 0.202, 0.168), m_cyan, gun, bevel=0.001)
    add_box("LaserPod", (0.052, 0.050, 0.16), (-0.068, 0.072, -0.26), m_tan, gun, bevel=0.005)

    # Slotted ventilated heavy barrel shroud + fluted steel inner barrel + pronged brake
    add_box("BarrelShroud", (0.092, 0.132, 0.62), (0, 0.012, -0.46), m_dark, gun, bevel=0.008)
    for si in range(4):
        add_box(f"ShroudSlot_{si}", (0.102, 0.030, 0.055), (0, 0.032, -0.28 - si * 0.11), m_steel, gun, bevel=0.002)
    add_box("TanForeEnd", (0.096, 0.068, 0.28), (0, -0.058, -0.42), m_tan, gun, bevel=0.006)
    add_cyl("BarrelTube", 0.028, 0.78, (0, 0.015, -0.56), m_steel, gun, verts=12)
    # Aggressive quad-slot muzzle brake
    add_box("MuzzleBrake", (0.080, 0.102, 0.16), (0, 0.015, -0.90), m_dark, gun, bevel=0.006)
    add_cyl("MuzzleBore", 0.022, 0.08, (0, 0.015, -0.96), m_amber, gun, verts=10)

    # Heavy folding skeleton stock + cheek rest
    add_box("RifleStock", (0.092, 0.155, 0.34), (0, 0.01, 0.68), m_dark, gun, bevel=0.010)
    add_box("StockPad", (0.098, 0.185, 0.065), (0, 0.01, 0.86), m_frame, gun, bevel=0.006)
    # Grip & trigger guard
    add_box("RifleGrip", (0.056, 0.16, 0.072), (0, -0.145, 0.32), m_frame, gun, rot=(0.24, 0, 0), bevel=0.005)
    add_box("TrigGuard", (0.032, 0.08, 0.12), (0, -0.12, 0.22), m_dark, gun, bevel=0.003)

    # Desert-tan riveted magazine/feed housing with A-09 stencil!
    mag_local = Vector((0.0, -0.155, -0.02))
    add_box("TanMagBlock", (0.148, 0.24, 0.29), mag_local, m_tan, gun, bevel=0.012)
    add_box("TanMagLatch", (0.158, 0.052, 0.16), mag_local + Vector((0, -0.03, 0)), m_dark, gun, bevel=0.004)
    add_decal_quad("MagDecal", 0.22, 0.16, mag_local + Vector((0.077, 0.0, 0.01)),
                   (math.pi / 2, 0, math.pi / 2), decal_mag, gun)
    add_box("EjectPort", (0.022, 0.052, 0.13), (0.062, 0.03, 0.14), m_amber, gun, bevel=0.002)

    flash_grp, flash_light = build_muzzle_flash((0, 0.015, -0.99), gun)

    return gun, flash_grp, flash_light


def build_mecha():
    # Procedural industrial textures (original markings only!)
    img_thigh = textures.make_decal_image("Unit13Tex", "UNIT-13", bg_rgba=(0.065, 0.092, 0.068, 1.0),
                                          fg_rgba=(0.86, 0.89, 0.84, 1.0), text_scale=4)
    img_pauld = textures.make_decal_image("Mk4Tex", "MK-IV", bg_rgba=(0.065, 0.092, 0.068, 1.0),
                                          fg_rgba=(0.90, 0.72, 0.22, 1.0), stripe_rgba=(0.88, 0.62, 0.10, 1.0), text_scale=5)
    img_mag = textures.make_decal_image("MagTex", "A-09", bg_rgba=(0.24, 0.185, 0.125, 1.0),
                                        fg_rgba=(0.08, 0.07, 0.05, 1.0), text_scale=5)
    img_haz = textures.make_hazard_image("HazardTex")

    m_olive = make_mat("OliveArmor", (0.056, 0.088, 0.058), metallic=0.14, roughness=0.46, coat=0.14,
                       voronoi_scale=125.0, bump_strength=0.075, edge_wear=True)
    m_dark = make_mat("DarkGunmetal", (0.013, 0.015, 0.018), metallic=0.46, roughness=0.46,
                      bump_scale=36.0, bump_strength=0.06, edge_wear=True)
    m_frame = make_mat("ChassisFrame", (0.028, 0.031, 0.036), metallic=0.42, roughness=0.46,
                       bump_scale=24.0, bump_strength=0.055, edge_wear=True)
    m_steel = make_mat("MachinedSteel", (0.58, 0.62, 0.68), metallic=0.95, roughness=0.22)
    m_cyan = make_mat("MicroCyan", (0.14, 0.80, 1.0), emission=(0.14, 0.80, 1.0), emission_strength=11.0)
    m_tan = make_mat("DesertTan", (0.20, 0.148, 0.098), metallic=0.08, roughness=0.58,
                     bump_scale=46.0, bump_strength=0.07, edge_wear=True)
    m_amber = make_mat("BrassAccent", (0.86, 0.62, 0.18), metallic=0.94, roughness=0.22)
    m_purple = make_mat("TurretOptic", (0.48, 0.16, 0.68), metallic=0.78, roughness=0.08, coat=1.0)
    m_belt = make_mat("AmmoBeltRubber", (0.020, 0.020, 0.024), metallic=0.08, roughness=0.58,
                      bump_scale=72.0, bump_strength=0.08)

    d_thigh = make_image_mat("DecalThigh", img_thigh, metallic=0.22, roughness=0.40)
    d_pauld = make_image_mat("DecalPauld", img_pauld, metallic=0.22, roughness=0.40)
    d_mag = make_image_mat("DecalMag", img_mag, metallic=0.10, roughness=0.52)
    d_haz = make_image_mat("DecalHaz", img_haz, metallic=0.18, roughness=0.42)

    mats = (m_olive, m_dark, m_frame, m_steel, m_cyan, m_tan, m_amber, m_belt)

    root = make_empty("MechaRoot")
    pelvis = make_empty("Pelvis", loc=(0, 0, 1.66), parent=root)
    add_box("PelvisCore", (0.46, 0.36, 0.24), (0, 0.0, 0.0), m_dark, pelvis, bevel=0.014)
    add_box("PelvisBelt", (0.52, 0.38, 0.065), (0, 0.0, 0.10), m_frame, pelvis, bevel=0.008)
    add_box("CrotchGuard", (0.20, 0.28, 0.32), (0, -0.05, -0.15), m_frame, pelvis, bevel=0.015)
    add_box("CrotchPlate", (0.16, 0.06, 0.20), (0, -0.19, -0.14), m_olive, pelvis, bevel=0.008)
    add_box("PelvisRearPod", (0.36, 0.26, 0.30), (0, 0.22, -0.06), m_dark, pelvis, bevel=0.014)
    add_cyl("PelvisExhaustL", 0.042, 0.12, (0.11, 0.34, -0.12), m_steel, pelvis, rot=(math.pi / 2, 0, 0), verts=10)
    add_cyl("PelvisExhaustR", 0.042, 0.12, (-0.11, 0.34, -0.12), m_steel, pelvis, rot=(math.pi / 2, 0, 0), verts=10)

    hip_r, knee_r, ankle_r, toes_r = build_leg("R", -1.0, mats, d_thigh, pelvis)
    hip_l, knee_l, ankle_l, toes_l = build_leg("L", 1.0, mats, d_thigh, pelvis)

    # Torso (local z = 0.22 -> world z = 1.88)
    torso = make_empty("Torso", loc=(0, 0, 0.22), parent=pelvis)
    build_truss_frame("ChestTruss", 0.72, 0.56, 0.42, (0, 0.02, 0.38), m_dark, m_frame, m_steel, torso)
    add_piston("TorsoPistL", (0.18, 0.02, -0.14), (0.30, -0.02, 0.28), 0.026, m_dark, m_steel, torso)
    add_piston("TorsoPistR", (-0.18, 0.02, -0.14), (-0.30, -0.02, 0.28), 0.026, m_dark, m_steel, torso)
    add_cable("WaistCableL", (0.20, 0.18, -0.08), (0.34, 0.26, 0.24), (0.12, 0.10, -0.04), 0.016, m_belt, torso)
    add_cable("WaistCableR", (-0.20, 0.18, -0.08), (-0.34, 0.26, 0.24), (-0.12, 0.10, -0.04), 0.016, m_belt, torso)

    # Twin ribbed chest ammo/power pods + center buckle + dual cyan slits
    for sx in (-0.30, 0.28):
        add_box(f"ChestBox_{sx:.2f}", (0.28, 0.24, 0.25), (sx, -0.11, 0.20), m_frame, torso, bevel=0.011)
        add_box(f"ChestBoxFace_{sx:.2f}", (0.22, 0.042, 0.18), (sx, -0.23, 0.20), m_dark, torso, bevel=0.006)
        add_box(f"ChestRib_{sx:.2f}", (0.22, 0.022, 0.028), (sx, -0.25, 0.24), m_steel, torso, bevel=0.003)
    add_box("CenterLatch", (0.14, 0.10, 0.12), (0.0, -0.22, 0.20), m_dark, torso, bevel=0.006)
    add_box("ChestLED_L", (0.078, 0.020, 0.020), (0.25, -0.22, 0.56), m_cyan, torso, bevel=0.002)
    add_box("ChestLED_R", (0.078, 0.020, 0.020), (-0.25, -0.22, 0.56), m_cyan, torso, bevel=0.002)

    # Broad elevated shoulder yoke & armored collar caps
    add_box("CollarYoke", (1.30, 0.36, 0.17), (0, 0.02, 0.68), m_dark, torso, bevel=0.014)
    add_box("CollarCapL", (0.24, 0.30, 0.085), (0.46, -0.02, 0.74), m_olive, torso, rot=(0.0, 0.16, 0.0), bevel=0.009)
    add_box("CollarCapR", (0.24, 0.30, 0.085), (-0.46, -0.02, 0.74), m_dark, torso, rot=(0.0, -0.16, 0.0), bevel=0.009)
    add_box("CollarBraceL", (0.22, 0.095, 0.14), (0.26, -0.14, 0.58), m_frame, torso, rot=(0.24, 0, -0.28), bevel=0.008)
    add_box("CollarBraceR", (0.22, 0.095, 0.14), (-0.26, -0.14, 0.58), m_dark, torso, rot=(0.24, 0, 0.28), bevel=0.008)

    # Brass shoulder bandolier shells neatly seated flush against CollarBraceR
    for k in range(6):
        add_cyl(f"Bandolier_{k}", 0.014, 0.070, (-0.34 + k * 0.028, -0.175, 0.655 - k * 0.022),
                m_amber, torso, rot=(math.radians(24), math.radians(-38), 0), verts=8)

    # Armored reactor backpack (olive beveled shell, vents, twin vectored thrusters, battery canisters!)
    add_box("BackpackMain", (0.78, 0.36, 0.56), (0, 0.35, 0.44), m_dark, torso, bevel=0.016)
    build_wedge_plate("BackpackShell", (0.62, 0.17, 0.46), (0, 0.53, 0.46), m_olive, torso, taper_top=0.78, bevel=0.015)
    for vx in (-0.20, 0.20):
        add_box(f"BackVentBox_{vx:.2f}", (0.16, 0.07, 0.20), (vx, 0.60, 0.50), m_dark, torso, bevel=0.006)
        add_cyl(f"BackNozzle_{vx:.2f}", 0.074, 0.12, (vx, 0.58, 0.26), m_steel, torso, rot=(math.radians(78), 0, 0), verts=14)
        add_cyl(f"BackNozCore_{vx:.2f}", 0.050, 0.04, (vx, 0.64, 0.25), m_cyan, torso, rot=(math.radians(78), 0, 0), verts=12)
    add_cyl("BackCellL", 0.052, 0.32, (0.42, 0.34, 0.44), m_tan, torso, verts=12)
    add_box("BackFeedPort", (0.20, 0.24, 0.18), (-0.43, 0.28, 0.30), m_frame, torso, bevel=0.010)
    add_rod("BackRail", (-0.60, 0.22, 0.98), (-0.28, 0.22, 0.62), 0.022, m_dark, torso)

    # Spinning purple laser rangefinder turret + antennas
    turret = make_empty("SensorTurret", loc=(-0.34, 0.08, 0.80), parent=torso)
    add_cyl("TurretBase", 0.056, 0.062, (0, 0, 0), m_dark, turret, verts=14)
    add_cyl("TurretDome", 0.046, 0.052, (0, 0, 0.052), m_purple, turret, verts=14)
    add_box("TurretLensHood", (0.042, 0.058, 0.032), (0, -0.042, 0.052), m_dark, turret, bevel=0.004)

    ant_r = make_empty("AntennaR", loc=(-0.44, 0.18, 0.78), parent=torso)
    add_rod("AntRodR", (0, 0, 0), (-0.12, 0.04, 0.78), 0.006, m_frame, ant_r, verts=6)
    add_cyl("AntCoil", 0.018, 0.09, (-0.01, 0.0, 0.04), m_dark, ant_r, verts=8)
    add_cyl("AntStubMid", 0.010, 0.28, (0.04, 0.10, 0.92), m_dark, torso, verts=6)

    # Sculpted angular stealth helmet tucked inside collar yoke
    head = make_empty("Head", loc=(0, -0.02, 0.77), parent=torso)
    build_wedge_plate("HeadShell", (0.30, 0.32, 0.20), (0, -0.02, 0.04), m_frame, head, taper_top=0.78, bevel=0.014)
    add_box("HeadBrow", (0.26, 0.075, 0.072), (0, -0.16, 0.045), m_dark, head, bevel=0.006)
    add_box("HeadOpticL", (0.065, 0.020, 0.018), (0.055, -0.194, 0.022), m_cyan, head, bevel=0.001)
    add_box("HeadOpticR", (0.065, 0.020, 0.018), (-0.055, -0.194, 0.022), m_cyan, head, bevel=0.001)
    add_box("HeadCrest", (0.11, 0.24, 0.055), (0, -0.02, 0.135), m_dark, head, bevel=0.007)
    add_box("HeadCheekL", (0.055, 0.14, 0.11), (0.14, -0.08, 0.01), m_olive, head, bevel=0.006)
    add_box("HeadCheekR", (0.055, 0.14, 0.11), (-0.14, -0.08, 0.01), m_olive, head, bevel=0.006)

    # === WEAPON AIM PIVOT (mounted at right shoulder height so raising rotates arm + rifle cleanly!) ===
    aim_pivot = make_empty("WeaponAimPivot", loc=(-0.38, -0.34, 0.44), parent=torso)
    rifle, flash_grp, flash_light = build_rifle(mats, d_mag, aim_pivot)
    # Initial carry rest offset inside aim_pivot (tilted diagonally down-left across torso just like concept!)
    rifle.location = (0.48, 0.02, -0.44)
    rifle.rotation_euler = (math.radians(-62), 0.0, math.radians(-26))

    # RIGHT ARM (bolted pauldron with MK-IV stencil + servo humerus + forearm with hazard stripe!)
    sh_r = make_empty("ShoulderR", loc=(-0.72, 0.0, 0.56), parent=torso)
    add_servo_drum("ShServoR", 0.105, 0.19, (0, 0, 0), m_dark, m_frame, m_steel, sh_r)
    add_bolted_armor_plate("PauldronR", (0.34, 0.42, 0.50), (-0.14, 0.0, -0.10), (0, 0.12, 0),
                           m_olive, m_dark, m_steel, m_cyan, sh_r, side_sign=-1.0, decal_mat=d_pauld)
    elbow_r = make_empty("ElbowR", loc=(-0.22, 0.02, -0.52), parent=sh_r)
    add_beam("UpperArmR", (-0.06, 0, -0.08), (-0.20, 0.02, -0.50), 0.098, 0.118, m_frame, sh_r, bevel=0.008)
    add_servo_drum("ElbowServoR", 0.078, 0.15, (0, 0, 0), m_dark, m_frame, m_steel, elbow_r)
    add_beam("ForearmR", (0, 0, 0), (0.54, -0.32, 0.12), 0.092, 0.112, m_dark, elbow_r, bevel=0.008)
    add_decal_quad("ForearmHazardR", 0.16, 0.055, (0.24, -0.20, 0.07), (math.pi / 2, 0, -0.45), d_haz, elbow_r)
    add_box("HandR", (0.095, 0.105, 0.115), (0.54, -0.32, 0.12), m_dark, elbow_r, bevel=0.008)

    # LEFT ARM (slim skeletal guard arm — swings on walk, raises to brace rifle on fire!)
    sh_l = make_empty("ShoulderL", loc=(0.70, 0.0, 0.56), parent=torso)
    add_servo_drum("ShServoL", 0.105, 0.19, (0, 0, 0), m_dark, m_frame, m_steel, sh_l)
    add_bolted_armor_plate("PauldronL", (0.28, 0.38, 0.46), (0.12, 0.0, -0.10), (0, -0.12, 0),
                           m_olive, m_dark, m_steel, m_cyan, sh_l, side_sign=1.0)
    add_rod("UpperArmL", (0.06, 0.0, -0.08), (0.10, 0.02, -0.56), 0.048, m_frame, sh_l, verts=8)
    elbow_l = make_empty("ElbowL", loc=(0.10, 0.02, -0.56), parent=sh_l)
    add_servo_drum("ElbowServoL", 0.064, 0.125, (0, 0, 0), m_dark, m_frame, m_steel, elbow_l)
    add_rod("ForearmL", (0, 0, 0), (0.03, -0.04, -0.54), 0.040, m_frame, elbow_l, verts=8)
    add_box("ForearmShieldL", (0.068, 0.125, 0.36), (0.052, -0.02, -0.28), m_dark, elbow_l, bevel=0.007)
    add_box("HandL", (0.082, 0.092, 0.115), (0.03, -0.05, -0.58), m_dark, elbow_l, bevel=0.007)
    for fi in (-0.024, 0.0, 0.024):
        add_box(f"FingerL_{fi:.2f}", (0.016, 0.030, 0.086), (0.03 + fi, -0.068, -0.66), m_steel, elbow_l, bevel=0.003)

    # 26-link articulated sweeping ammo belt with brass pips
    chute = build_segmented_ammo_chute(
        start_pt=(-0.44, 0.28, 0.26),
        end_pt=(-0.02, -0.34, -0.14),
        m_belt=m_belt, m_dark=m_dark, m_amber=m_amber, m_steel=m_steel,
        parent=torso, count=26,
    )

    # High-velocity tracer bolt streaks (flying along firing line during bursts!)
    m_tracer = make_mat("TracerMat", (1.0, 0.90, 0.50), emission=(1.0, 0.72, 0.22), emission_strength=32.0)
    tracers = []
    for i in range(len(SHOT_FRAMES)):
        tr = add_cyl(f"Tracer_{i}", 0.018, 2.2, (0, -20.0, -20.0), m_tracer, rot=(math.pi / 2, 0, 0), verts=6)
        tracers.append(tr)

    # Spinning brass shell casings ejecting from rifle on each shot!
    shells = []
    for i in range(len(SHOT_FRAMES) * 2):
        sh = add_cyl(f"ShellCasing_{i}", 0.016, 0.088, (0, -20.0, -20.0), m_amber, verts=8)
        shells.append(sh)

    return {
        "root": root, "pelvis": pelvis, "torso": torso, "head": head,
        "turret": turret, "ant_r": ant_r,
        "hip_r": hip_r, "knee_r": knee_r, "ankle_r": ankle_r, "toes_r": toes_r,
        "hip_l": hip_l, "knee_l": knee_l, "ankle_l": ankle_l, "toes_l": toes_l,
        "sh_r": sh_r, "elbow_r": elbow_r, "sh_l": sh_l, "elbow_l": elbow_l,
        "aim_pivot": aim_pivot, "rifle": rifle,
        "flash_grp": flash_grp, "flash_light": flash_light,
        "chute": chute, "tracers": tracers, "shells": shells,
    }


def build_studio():
    """Bright robotics test-bay concrete tile floor that visibly scrolls underneath during the heavy walk!"""
    img_bay = textures.make_bay_floor_image("TestBayFloorTex")
    m_floor = make_image_mat("TestBayFloorMat", img_bay, metallic=0.0, roughness=0.26, repeat=12.0)
    bpy.ops.mesh.primitive_plane_add(size=42.0, location=(0, 0, 0.0))
    floor = bpy.context.active_object
    floor.name = "TestBayFloor"
    floor.data.materials.append(m_floor)

    world = bpy.data.worlds.new("StudioBayWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.70, 0.72, 0.76, 1.0)
    bg.inputs["Strength"].default_value = 0.48

    def add_area(name, loc, target, energy, color, size, size_y=None):
        bpy.ops.object.light_add(type="AREA", location=loc)
        lt = bpy.context.active_object
        lt.name = name
        lt.data.energy = energy
        lt.data.color = color
        lt.data.shape = "RECTANGLE"
        lt.data.size = size
        lt.data.size_y = size_y or size
        lt.rotation_euler = (Vector(target) - lt.location).to_track_quat("-Z", "Y").to_euler()
        return lt

    add_area("KeyLeft", (-4.8, -5.2, 6.2), (0.0, 0.0, 1.65), 720.0, (1.0, 0.99, 0.96), 4.0, 3.6)
    add_area("FillRight", (5.8, -4.4, 3.2), (0.0, 0.0, 1.55), 300.0, (0.88, 0.94, 1.0), 5.0, 3.6)
    add_area("RimBack", (0.6, 5.8, 4.8), (0.0, 0.0, 1.85), 540.0, (0.94, 0.97, 1.0), 6.0, 2.8)
    return floor


def smoothstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def setup_animation(rig, floor):
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = TOTAL_FRAMES
    scene.render.fps = FPS

    bpy.ops.object.camera_add(location=(2.05, -7.05, 1.42))
    cam = bpy.context.active_object
    cam.name = "HeroCamera"
    cam.data.lens = 48.0
    bpy.context.scene.camera = cam

    pelvis = rig["pelvis"]
    torso = rig["torso"]
    head = rig["head"]
    turret = rig["turret"]
    ant_r = rig["ant_r"]
    hip_r, knee_r, ankle_r, toes_r = rig["hip_r"], rig["knee_r"], rig["ankle_r"], rig["toes_r"]
    hip_l, knee_l, ankle_l, toes_l = rig["hip_l"], rig["knee_l"], rig["ankle_l"], rig["toes_l"]
    sh_r, elbow_r, sh_l, elbow_l = rig["sh_r"], rig["elbow_r"], rig["sh_l"], rig["elbow_l"]
    aim_pivot, rifle = rig["aim_pivot"], rig["rifle"]
    flash_grp, flash_light = rig["flash_grp"], rig["flash_light"]
    chute = rig["chute"]
    tracers = rig["tracers"]
    shells = rig["shells"]

    base_floor_y = 0.0

    # === RIFLE RAISE FROM DIAGONAL LOW-READY TO DEAD-AHEAD HORIZONTAL SHOULDER AIM (SLERP = zero flip!) ===
    q_carry = (-Vector((0.52, -0.18, -1.0)).normalized()).to_track_quat("Z", "Y")
    q_aim = (-Vector((0.0, -1.0, 0.0)).normalized()).to_track_quat("Z", "Y")

    # Keyframe every single frame for crisp walk impacts, recoil snaps, camera shakes & ballistic casings!
    for fr in range(1, TOTAL_FRAMES + 1):
        # Compute combat phase weights:
        #   walk:    frames 1..30 (2 heavy forward strides)
        #   aim_in:  frames 31..44 (plant crouch stance & shoulder rifle horizontal!)
        #   fire:    frames 45..76 (4 thunderous burst shots!)
        #   recover: frames 77..90 (lower back cleanly to frame 1 guard/walk)
        if fr <= 30:
            w_walk = 1.0
            w_aim = 0.0
        elif fr <= 44:
            t = smoothstep((fr - 30) / 14.0)
            w_walk = 1.0 - t
            w_aim = t
        elif fr <= 76:
            w_walk = 0.0
            w_aim = 1.0
        else:
            t = smoothstep((fr - 76) / 14.0)
            w_walk = t * 0.0
            w_aim = 1.0 - t

        # Floor scrolls backward (+Y) steadily during the 2 strides, slows cleanly on plant!
        if fr <= 30:
            floor_y = (fr - 1) * 0.22
        elif fr <= 42:
            floor_y = 29 * 0.22 + smoothstep((fr - 30) / 12.0) * 1.1
        else:
            floor_y = 29 * 0.22 + 1.1
        floor.location.y = base_floor_y + floor_y
        floor.keyframe_insert("location", frame=fr)

        # Heavy bipedal stride cycle (15 frames per stride -> 2 unmistakable stomping strides!)
        ph = ((fr - 1) / 30.0) * 2.0 * math.pi * 2.0
        walk_hr = -math.sin(ph) * math.radians(28)
        walk_hl = math.sin(ph) * math.radians(28)
        walk_kr = max(0.0, math.cos(ph)) * math.radians(40) + math.radians(6)
        walk_kl = max(0.0, -math.cos(ph)) * math.radians(40) + math.radians(6)
        walk_bounce = -abs(math.cos(ph)) * 0.085

        # Combat brace crouch stance (left leg stepped forward toward -Y, right anchored back!)
        aim_hr, aim_kr = math.radians(14), math.radians(20)
        aim_hl, aim_kl = math.radians(-18), math.radians(28)
        aim_bounce = -0.15

        hip_r.rotation_euler.x = lerp(aim_hr if w_walk == 0 else walk_hr, aim_hr, w_aim) if fr > 30 else walk_hr
        hip_l.rotation_euler.x = lerp(aim_hl if w_walk == 0 else walk_hl, aim_hl, w_aim) if fr > 30 else walk_hl
        knee_r.rotation_euler.x = lerp(aim_kr if w_walk == 0 else walk_kr, aim_kr, w_aim) if fr > 30 else walk_kr
        knee_l.rotation_euler.x = lerp(aim_kl if w_walk == 0 else walk_kl, aim_kl, w_aim) if fr > 30 else walk_kl
        if fr > 76:
            rec = smoothstep((fr - 76) / 14.0)
            hip_r.rotation_euler.x = lerp(aim_hr, 0.0, rec)
            hip_l.rotation_euler.x = lerp(aim_hl, 0.0, rec)
            knee_r.rotation_euler.x = lerp(aim_kr, math.radians(6), rec)
            knee_l.rotation_euler.x = lerp(aim_kl, math.radians(6), rec)

        # Reverse ankle compensation keeps soles planted flat on ground!
        ankle_r.rotation_euler.x = -(hip_r.rotation_euler.x + knee_r.rotation_euler.x) * 0.92
        ankle_l.rotation_euler.x = -(hip_l.rotation_euler.x + knee_l.rotation_euler.x) * 0.92
        toes_r.rotation_euler.x = max(0.0, -hip_r.rotation_euler.x) * 0.25 * w_walk
        toes_l.rotation_euler.x = max(0.0, -hip_l.rotation_euler.x) * 0.25 * w_walk

        # Instant burst recoil pulse whenever one of SHOT_FRAMES fires!
        recoil = 0.0
        flash_power = 0.0
        for sf in SHOT_FRAMES:
            df = fr - sf
            if 0 <= df <= 2:
                flash_power = max(flash_power, 1.0 if df == 0 else (0.55 if df == 1 else 0.18))
            if 0 <= df <= 5:
                recoil = max(recoil, math.exp(-df * 0.58))

        # Pelvis vertical height + counter-roll + forward lean
        pel_z = 1.66 + (walk_bounce * w_walk + aim_bounce * w_aim) - recoil * 0.025
        pelvis.location.z = pel_z
        pelvis.rotation_euler.y = math.sin(ph) * math.radians(4.0) * w_walk
        pelvis.rotation_euler.z = math.sin(ph) * math.radians(7.0) * w_walk + w_aim * math.radians(-10)
        pelvis.keyframe_insert("location", frame=fr)
        pelvis.keyframe_insert("rotation_euler", frame=fr)

        # Torso lean, recoil snap & counter-twist
        torso.rotation_euler.x = -math.radians(6.0) * w_walk - math.radians(7.5) * w_aim + recoil * math.radians(6.5)
        torso.rotation_euler.z = -math.sin(ph) * math.radians(8.5) * w_walk + w_aim * math.radians(10)
        torso.location.y = recoil * 0.06
        torso.keyframe_insert("location", frame=fr)
        torso.keyframe_insert("rotation_euler", frame=fr)

        # Head locks on target downrange during aim & fire!
        head.rotation_euler.z = math.sin(ph * 0.5) * math.radians(10) * w_walk - w_aim * math.radians(8)
        head.rotation_euler.x = w_aim * math.radians(6) + recoil * math.radians(-2)
        head.keyframe_insert("rotation_euler", frame=fr)

        # Turret rotates continuously across full sequence
        turret.rotation_euler.z = ((fr - 1) / TOTAL_FRAMES) * 4.0 * math.pi
        turret.keyframe_insert("rotation_euler", frame=fr)

        # Antenna flexes with footsteps & whips sharply backward on every gunshot!
        ant_r.rotation_euler.x = math.sin(ph * 2.0) * math.radians(3.5) * w_walk + recoil * math.radians(18.0)
        ant_r.keyframe_insert("rotation_euler", frame=fr)

        # Smooth quaternion weapon raise (carry diagonal across chest -> horizontal firing line -Y!)
        q_now = q_carry.slerp(q_aim, w_aim)
        e_now = q_now.to_euler("XYZ")
        rifle.location = (
            lerp(0.46, 0.02, w_aim),
            lerp(0.02, -0.34, w_aim) + recoil * 0.14,
            lerp(-0.42, 0.06, w_aim),
        )
        rifle.rotation_euler = (e_now.x - recoil * math.radians(4.5), e_now.y, e_now.z)
        rifle.keyframe_insert("location", frame=fr)
        rifle.keyframe_insert("rotation_euler", frame=fr)

        # Right shoulder & elbow lift dynamically behind shouldered stock!
        sh_r.rotation_euler.x = lerp(0.0, math.radians(-30), w_aim) + recoil * math.radians(6.0)
        elbow_r.rotation_euler.x = lerp(0.0, math.radians(-18), w_aim)
        sh_r.keyframe_insert("rotation_euler", frame=fr)
        elbow_r.keyframe_insert("rotation_euler", frame=fr)

        # Left skeletal arm swings on walk -> swings FORWARD toward rifle shroud (negative z = inward!)
        sh_l.rotation_euler.x = lerp(math.sin(ph) * math.radians(22) * w_walk, math.radians(-48), w_aim)
        sh_l.rotation_euler.z = lerp(0.0, math.radians(-26), w_aim)
        elbow_l.rotation_euler.x = lerp(math.radians(-12), math.radians(-36), w_aim)
        sh_l.keyframe_insert("rotation_euler", frame=fr)
        elbow_l.keyframe_insert("rotation_euler", frame=fr)

        # Ammo chute jolts slightly upward during burst recoil
        chute.location.z = recoil * 0.032 + walk_bounce * 0.18 * w_walk
        chute.keyframe_insert("location", frame=fr)

        # Tight spiky MUZZLE FLASH STAR + real Cycles orange blast light!
        if flash_power > 0.0:
            s_xy = 0.38 + flash_power * 0.28
            s_z = 0.48 + flash_power * 0.36
            flash_grp.scale = (s_xy, s_xy, s_z)
            flash_grp.rotation_euler.z = (fr * 2.1) % (2.0 * math.pi)
            flash_light.data.energy = 1600.0 * flash_power
        else:
            flash_grp.scale = (0.001, 0.001, 0.001)
            flash_light.data.energy = 0.0
        flash_grp.keyframe_insert("scale", frame=fr)
        flash_grp.keyframe_insert("rotation_euler", frame=fr)
        flash_light.data.keyframe_insert("energy", frame=fr)

        for obj in (hip_r, hip_l, knee_r, knee_l, ankle_r, ankle_l, toes_r, toes_l):
            obj.keyframe_insert("rotation_euler", frame=fr)

        # Dramatic cinematic camera arc showing full body, raised rifle, muzzle flash, tracer & brass casings!
        cam_shake = recoil * 0.06
        if fr <= 30:
            t_c = smoothstep((fr - 1) / 29.0)
            cam.location = (lerp(2.05, 2.55, t_c), lerp(-7.25, -6.55, t_c), lerp(1.42, 1.54, t_c))
            target = Vector((0.0, 0.0, 1.56))
        elif fr <= 44:
            t_c = smoothstep((fr - 30) / 14.0)
            cam.location = (lerp(2.55, 4.75, t_c), lerp(-6.55, -6.55, t_c), lerp(1.54, 1.56, t_c))
            target = Vector((lerp(0.0, -0.35, t_c), lerp(0.0, -0.95, t_c), lerp(1.56, 1.48, t_c)))
        elif fr <= 76:
            cam.location = (4.75 + cam_shake * 0.7, -6.55 + cam_shake, 1.56 + cam_shake * 0.5)
            target = Vector((-0.35, -0.95, 1.48))
        else:
            t_c = smoothstep((fr - 76) / 14.0)
            cam.location = (lerp(4.75, 2.05, t_c), lerp(-6.55, -7.25, t_c), lerp(1.56, 1.42, t_c))
            target = Vector((lerp(-0.35, 0.0, t_c), lerp(-0.95, 0.0, t_c), lerp(1.48, 1.56, t_c)))
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.keyframe_insert("location", frame=fr)
        cam.keyframe_insert("rotation_euler", frame=fr)

    # === TRACER BOLTS & BALLISTIC FLYING BRASS SHELL CASINGS ===
    for si, sf in enumerate(SHOT_FRAMES):
        tr = tracers[si]
        sh = shells[si]
        # Sample exact rifle muzzle world pos & axis right at shot frame sf!
        scene.frame_set(sf)
        bpy.context.view_layer.update()
        muzzle_w = rifle.matrix_world @ Vector((0.0, 0.015, -1.02))
        dir_w = (rifle.matrix_world.to_3x3() @ Vector((0.0, 0.0, -1.0))).normalized()
        eject_w = rifle.matrix_world @ Vector((0.09, 0.04, 0.14))
        right_w = (rifle.matrix_world.to_3x3() @ Vector((1.0, 0.0, 0.0))).normalized()
        rot_tr = dir_w.to_track_quat("Z", "Y").to_euler()

        for fr in range(1, TOTAL_FRAMES + 1):
            dt = fr - sf
            # High-velocity tracer bolt visible for 3 frames blasting downrange!
            if 0 <= dt <= 2:
                tr.location = muzzle_w + dir_w * (1.2 + dt * 4.2)
                tr.rotation_euler = rot_tr
                tr.scale = (1.0, 1.0, 1.2)
            else:
                tr.location = (0, -40, -40)
                tr.scale = (0.001, 0.001, 0.001)
            tr.keyframe_insert("location", frame=fr)
            tr.keyframe_insert("rotation_euler", frame=fr)
            tr.keyframe_insert("scale", frame=fr)

            # Spinning brass shell casing ejected right & upward on parabolic gravity arc!
            if 0 <= dt <= 16:
                t_s = dt / 20.0
                pos_s = eject_w + right_w * (t_s * 2.2) + Vector((0.0, t_s * 0.25, t_s * 1.45 - 4.9 * t_s * t_s))
                pos_s.z = max(0.02, pos_s.z)
                sh.location = pos_s
                sh.rotation_euler = (dt * 0.9, dt * 1.3, dt * 0.7)
                sh.scale = (1.5, 1.5, 1.5)
            else:
                sh.location = (0, -40, -40)
                sh.scale = (0.001, 0.001, 0.001)
            sh.keyframe_insert("location", frame=fr)
            sh.keyframe_insert("rotation_euler", frame=fr)
            sh.keyframe_insert("scale", frame=fr)

    scene.frame_set(1)


def configure_cycles():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.05
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.render.resolution_x = RES_X
    scene.render.resolution_y = RES_Y
    scene.render.resolution_percentage = 100
    scene.render.use_persistent_data = True
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"


def mesh_stats():
    verts = faces = 0
    for obj in bpy.data.objects:
        if obj.type == "MESH" and obj.name != "TestBayFloor":
            verts += len(obj.data.vertices)
            faces += len(obj.data.polygons)
    return verts, faces


def encode_mp4():
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    out_mp4 = OUT_DIR / "tactical_mecha.mp4"
    subprocess.run([
        ffmpeg, "-y",
        "-framerate", str(FPS),
        "-i", str(FRAMES_DIR / "frame_%04d.png"),
        "-c:v", "libx264",
        "-preset", "slow",
        "-crf", "20",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        str(out_mp4),
    ], check=True)
    return out_mp4


def main():
    clear_scene()
    rig = build_mecha()
    floor = build_studio()
    setup_animation(rig, floor)
    configure_cycles()

    verts, faces = mesh_stats()
    print(f"MECHA_V2_STATS verts={verts} faces={faces}")

    blend_path = OUT_DIR / "tactical_mecha.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    print(f"SAVED_BLEND {blend_path}")

    scene = bpy.context.scene
    if RENDER_MODE == "preview":
        for fr in (1, 10, 46):
            scene.frame_set(fr)
            out_p = OUT_DIR / f"preview_v2_{fr:04d}.png"
            scene.render.filepath = str(out_p)
            bpy.ops.render.render(write_still=True)
            print(f"SAVED_PREVIEW {out_p}")
        return

    for old in FRAMES_DIR.glob("frame_*.png"):
        old.unlink()
    scene.render.filepath = str(FRAMES_DIR / "frame_")
    bpy.ops.render.render(animation=True)
    # Use explosive muzzle-flash frame 46 as the hero poster OR front stride frame 1? Frame 46 is INSANE!
    shutil.copy2(FRAMES_DIR / "frame_0046.png", OUT_DIR / "poster.png")
    out_mp4 = encode_mp4()
    print(f"SAVED_MP4 {out_mp4} bytes={out_mp4.stat().st_size}")


if __name__ == "__main__":
    main()

"""Model, animate, and render a stylized low-poly coupe in real Blender 5.0.1 (Cycles CPU)."""

import math
import os
import subprocess
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

OUT_DIR = Path(__file__).resolve().parent
FRAMES_DIR = Path("/tmp/lowpoly_car_frames")
FRAMES_DIR.mkdir(parents=True, exist_ok=True)

RENDER_MODE = os.environ.get("CAR_MODE", "full")  # "preview" or "full"
TOTAL_FRAMES = 60  # 3.0s @ 20 fps seamless 360° orbit
FPS = 20
RES_X = 640
RES_Y = 360
SAMPLES = 10


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, base_color, metallic=0.0, roughness=0.4, emission=None, emission_strength=0.0, coat=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if "Coat Roughness" in bsdf.inputs:
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_mesh_object(name, verts, faces, material=None, parent=None, flat=True):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    if flat:
        for p in mesh.polygons:
            p.use_smooth = False
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if material:
        obj.data.materials.append(material)
    if parent:
        obj.parent = parent
    return obj


def mirror_profile_loft(name, stations, material, parent=None):
    """Loft a symmetric closed cross-section along Y (front = +Y, rear = -Y).
    Each station is (y, [(x_right, z), ...]) ordered bottom-center -> right side -> top-center.
    """
    verts = []
    ring_size = 0
    for y, right_pts in stations:
        # Build full closed ring around YZ mirror plane
        ring = []
        # Bottom center (first point has x == 0)
        ring.append((0.0, y, right_pts[0][1]))
        # Right side ascending (skip first & last if x == 0)
        for x, z in right_pts[1:-1]:
            ring.append((x, y, z))
        # Top center
        ring.append((0.0, y, right_pts[-1][1]))
        # Left side descending
        for x, z in reversed(right_pts[1:-1]):
            ring.append((-x, y, z))
        ring_size = len(ring)
        verts.extend(ring)

    faces = []
    n_st = len(stations)
    for i in range(n_st - 1):
        a = i * ring_size
        b = (i + 1) * ring_size
        for j in range(ring_size):
            jn = (j + 1) % ring_size
            faces.append((a + j, a + jn, b + jn, b + j))

    # Cap rear (i=0) and front (i=n_st-1)
    faces.append(tuple(reversed(range(0, ring_size))))
    front_start = (n_st - 1) * ring_size
    faces.append(tuple(range(front_start, front_start + ring_size)))

    obj = create_mesh_object(name, verts, faces, material=material, parent=parent, flat=True)
    # Recalculate outward normals cleanly
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def add_box(name, size, loc, material, parent=None, rot=(0.0, 0.0, 0.0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    for p in obj.data.polygons:
        p.use_smooth = False
    obj.data.materials.append(material)
    if parent:
        obj.parent = parent
    return obj


def build_wheel(name, loc, mat_tire, mat_rim, mat_caliper, parent):
    pivot = bpy.data.objects.new(name + "_Pivot", None)
    pivot.location = loc
    bpy.context.collection.objects.link(pivot)
    pivot.parent = parent

    side = 1.0 if loc[0] >= 0 else -1.0

    # Faceted low-poly tire (14 segments, subtle side chamfer)
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.35, depth=0.25, location=(0, 0, 0), rotation=(0, math.pi / 2, 0))
    tire = bpy.context.active_object
    tire.name = name + "_Tire"
    bpy.ops.object.modifier_add(type="BEVEL")
    tire.modifiers["Bevel"].width = 0.045
    tire.modifiers["Bevel"].segments = 1
    bpy.ops.object.modifier_apply(modifier="Bevel")
    for p in tire.data.polygons:
        p.use_smooth = False
    tire.data.materials.append(mat_tire)
    tire.parent = pivot

    # Recessed dark inner brake drum (lets 5 alloy spokes pop clearly in depth!)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.225, depth=0.16, location=(0, 0, 0), rotation=(0, math.pi / 2, 0))
    rim = bpy.context.active_object
    rim.name = name + "_Drum"
    for p in rim.data.polygons:
        p.use_smooth = False
    rim.data.materials.append(mat_tire)
    rim.parent = pivot

    # Crisp outer alloy lip ring
    bpy.ops.mesh.primitive_torus_add(
        major_segments=14, minor_segments=6,
        major_radius=0.232, minor_radius=0.024,
        location=(side * 0.108, 0, 0), rotation=(0, math.pi / 2, 0),
    )
    lip = bpy.context.active_object
    lip.name = name + "_Lip"
    for p in lip.data.polygons:
        p.use_smooth = False
    lip.data.materials.append(mat_rim)
    lip.parent = pivot

    # 5 crisp raised radial spokes standing proud of the dark drum
    spoke_x = side * 0.112
    for k in range(5):
        ang = k * (2 * math.pi / 5.0)
        sy = math.cos(ang) * 0.115
        sz = math.sin(ang) * 0.115
        spoke = add_box(
            f"{name}_Spoke{k}",
            (0.036, 0.22, 0.044),
            (spoke_x, sy, sz),
            mat_rim,
            parent=pivot,
            rot=(ang, 0.0, 0.0),
        )

    # Center lug cap
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.062, depth=0.038, location=(side * 0.126, 0, 0), rotation=(0, math.pi / 2, 0))
    cap = bpy.context.active_object
    cap.name = name + "_Cap"
    for p in cap.data.polygons:
        p.use_smooth = False
    cap.data.materials.append(mat_caliper)
    cap.parent = pivot

    return pivot


def build_car():
    # Materials — sleek sunset-amber coupe with obsidian trim & crisp cyan/crimson LED bars
    mat_paint = make_material("CarPaint", (0.84, 0.22, 0.05), metallic=0.62, roughness=0.22, coat=0.9)
    mat_trim = make_material("ObsidianTrim", (0.045, 0.048, 0.055), metallic=0.25, roughness=0.52)
    mat_glass = make_material("TintedGlass", (0.03, 0.05, 0.075), metallic=0.45, roughness=0.08, coat=1.0)
    mat_tire = make_material("TireRubber", (0.035, 0.036, 0.04), metallic=0.0, roughness=0.84)
    mat_rim = make_material("AlloyRim", (0.58, 0.62, 0.68), metallic=0.92, roughness=0.24)
    mat_caliper = make_material("CaliperAccent", (0.98, 0.62, 0.14), metallic=0.75, roughness=0.3)
    mat_drl = make_material("FrontDRL", (0.88, 0.96, 1.0), emission=(0.78, 0.94, 1.0), emission_strength=14.0)
    mat_tail = make_material("RearLED", (1.0, 0.08, 0.06), emission=(1.0, 0.06, 0.04), emission_strength=16.0)
    mat_plate = make_material("PlateMetal", (0.14, 0.16, 0.2), metallic=0.6, roughness=0.4)

    car_root = bpy.data.objects.new("AutospaceCoupe", None)
    bpy.context.collection.objects.link(car_root)

    body_root = bpy.data.objects.new("BodyAssembly", None)
    bpy.context.collection.objects.link(body_root)
    body_root.parent = car_root

    # 1. Sculpted low-poly wedge lower chassis (front = +Y, rear = -Y)
    chassis_stations = [
        (-2.08, [(0, 0.34), (0.72, 0.36), (0.84, 0.56), (0.78, 0.84), (0, 0.88)]),
        (-1.68, [(0, 0.28), (0.86, 0.28), (0.97, 0.56), (0.88, 0.92), (0, 0.95)]),
        (-0.95, [(0, 0.25), (0.88, 0.25), (0.95, 0.54), (0.87, 0.90), (0, 0.92)]),
        (0.55,  [(0, 0.24), (0.86, 0.24), (0.93, 0.52), (0.84, 0.86), (0, 0.88)]),
        (1.38,  [(0, 0.24), (0.85, 0.24), (0.95, 0.50), (0.83, 0.78), (0, 0.80)]),
        (1.94,  [(0, 0.26), (0.76, 0.26), (0.84, 0.44), (0.74, 0.62), (0, 0.65)]),
        (2.14,  [(0, 0.28), (0.62, 0.28), (0.68, 0.42), (0.60, 0.52), (0, 0.54)]),
    ]
    mirror_profile_loft("Chassis", chassis_stations, mat_paint, parent=body_root)

    # 2. Angled low-poly greenhouse cabin (matte dark glass look)
    cabin_stations = [
        (-1.42, [(0, 0.89), (0.74, 0.89), (0.62, 0.96), (0, 0.97)]),
        (-0.78, [(0, 0.89), (0.77, 0.89), (0.58, 1.24), (0, 1.26)]),
        (0.08,  [(0, 0.86), (0.77, 0.86), (0.59, 1.28), (0, 1.30)]),
        (0.76,  [(0, 0.82), (0.73, 0.82), (0.67, 0.88), (0, 0.89)]),
    ]
    mirror_profile_loft("CabinGlass", cabin_stations, mat_glass, parent=body_root)

    # Crisp thin roof cap floating cleanly on top of cabin
    roof_stations = [
        (-0.78, [(0, 1.22), (0.59, 1.22), (0.56, 1.28), (0, 1.30)]),
        (0.08,  [(0, 1.26), (0.60, 1.26), (0.57, 1.32), (0, 1.34)]),
    ]
    mirror_profile_loft("RoofPanel", roof_stations, mat_trim, parent=body_root)

    # 3. Side skirts, front splitter & rear diffuser
    add_box("FrontSplitter", (1.62, 0.30, 0.06), (0, 2.08, 0.24), mat_trim, parent=body_root)
    add_box("SideSkirtL", (0.14, 1.88, 0.08), (-0.88, 0.02, 0.23), mat_trim, parent=body_root)
    add_box("SideSkirtR", (0.14, 1.88, 0.08), (0.88, 0.02, 0.23), mat_trim, parent=body_root)
    add_box("RearDiffuser", (1.42, 0.28, 0.16), (0, -2.02, 0.30), mat_trim, parent=body_root)

    # Dual angled exhaust tips
    for sx in (-0.42, 0.42):
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.055, depth=0.18, location=(sx, -2.14, 0.30), rotation=(math.pi / 2, 0, 0))
        ex = bpy.context.active_object
        ex.name = f"Exhaust_{'R' if sx > 0 else 'L'}"
        ex.data.materials.append(mat_rim)
        ex.parent = body_root

    # 4. Recessed dark inner wheel-well liners (tucked flush behind wheels — zero overhang)
    for ax, ay in ((-0.65, 1.34), (0.65, 1.34), (-0.67, -1.32), (0.67, -1.32)):
        add_box(f"ArchWell_{ax:.2f}_{ay:.2f}", (0.16, 0.70, 0.40), (ax, ay, 0.42), mat_trim, parent=body_root)

    # 5. Sleek low-poly rear GT wing spoiler
    add_box("WingBlade", (1.62, 0.28, 0.046), (0, -1.96, 1.07), mat_trim, parent=body_root, rot=(-0.12, 0, 0))
    for sx in (-0.81, 0.81):
        add_box(f"WingEnd_{'R' if sx > 0 else 'L'}", (0.032, 0.34, 0.14), (sx, -1.96, 1.06), mat_paint, parent=body_root, rot=(-0.12, 0, 0))
    for sx in (-0.42, 0.42):
        add_box(f"WingStrut_{'R' if sx > 0 else 'L'}", (0.048, 0.18, 0.24), (sx, -1.90, 0.96), mat_trim, parent=body_root, rot=(0.24, 0, 0))

    # 6. Side mirrors
    for sx in (-0.90, 0.90):
        add_box(f"Mirror_{'R' if sx > 0 else 'L'}", (0.20, 0.14, 0.08), (sx, 0.54, 0.90), mat_trim, parent=body_root)

    # 7. Glowing full-width LED lightbars (tucked flush inside front nose & rear bumper)
    add_box("FrontLightBar", (1.22, 0.055, 0.052), (0, 2.12, 0.48), mat_drl, parent=body_root)
    for sx in (-0.48, 0.48):
        add_box(f"FrontVent_{'R' if sx > 0 else 'L'}", (0.28, 0.055, 0.10), (sx, 2.09, 0.34), mat_trim, parent=body_root)
    add_box("FrontGrille", (0.58, 0.055, 0.10), (0, 2.11, 0.34), mat_trim, parent=body_root)
    add_box("RearLightBar", (1.42, 0.055, 0.062), (0, -2.07, 0.78), mat_tail, parent=body_root)
    add_box("RearPlate", (0.42, 0.04, 0.12), (0, -2.09, 0.50), mat_plate, parent=body_root)

    # Hood accent crease
    add_box("HoodVents", (0.58, 0.26, 0.02), (0, 1.38, 0.79), mat_trim, parent=body_root, rot=(-0.22, 0, 0))

    # 8. Four faceted wheels
    wheel_coords = [
        ("Wheel_FL", (-0.87, 1.34, 0.35)),
        ("Wheel_FR", (0.87, 1.34, 0.35)),
        ("Wheel_RL", (-0.89, -1.32, 0.35)),
        ("Wheel_RR", (0.89, -1.32, 0.35)),
    ]
    wheels = [build_wheel(wname, wloc, mat_tire, mat_rim, mat_caliper, car_root) for wname, wloc in wheel_coords]

    return car_root, body_root, wheels


def build_stage():
    mat_floor = make_material("StudioFloor", (0.04, 0.045, 0.06), metallic=0.18, roughness=0.34)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=18.0, depth=0.1, location=(0, 0, -0.05))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    floor.data.materials.append(mat_floor)

    # Glowing minimalist lane/turntable ring around the car
    mat_ring = make_material("TurntableRing", (0.25, 0.78, 1.0), emission=(0.22, 0.76, 1.0), emission_strength=3.6)
    bpy.ops.mesh.primitive_torus_add(major_segments=64, minor_segments=8, major_radius=3.15, minor_radius=0.018, location=(0, 0, 0.008))
    ring = bpy.context.active_object
    ring.name = "TurntableRing"
    ring.data.materials.append(mat_ring)

    # Subtle outer concentric hairline ring
    mat_ring2 = make_material("OuterRing", (0.4, 0.44, 0.52), emission=(0.45, 0.5, 0.6), emission_strength=0.9)
    bpy.ops.mesh.primitive_torus_add(major_segments=64, minor_segments=6, major_radius=4.1, minor_radius=0.01, location=(0, 0, 0.004))
    ring2 = bpy.context.active_object
    ring2.name = "OuterRing"
    ring2.data.materials.append(mat_ring2)

    # Low-poly moving road stripes under the floor to reinforce forward motion
    mat_dash = make_material("LaneDash", (0.85, 0.88, 0.94), emission=(0.8, 0.86, 0.95), emission_strength=1.4)
    dashes = []
    for i in range(-4, 5):
        dash = add_box(f"Dash_{i}", (0.12, 0.85, 0.01), (0.0, i * 2.2, 0.003), mat_dash)
        dashes.append(dash)
    return dashes


def setup_lighting_and_world():
    world = bpy.data.worlds.new("StudioWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.012, 0.016, 0.028, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    def add_area(name, loc, target, energy, color, size, shape="RECTANGLE", size_y=None):
        bpy.ops.object.light_add(type="AREA", location=loc)
        lt = bpy.context.active_object
        lt.name = name
        lt.data.energy = energy
        lt.data.color = color
        lt.data.shape = shape
        lt.data.size = size
        if size_y:
            lt.data.size_y = size_y
        direction = Vector(target) - lt.location
        lt.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lt

    # Overhead soft studio key strip
    add_area("KeyStrip", (0.0, 0.5, 5.4), (0.0, 0.0, 0.6), 420.0, (0.94, 0.97, 1.0), 6.2, size_y=1.6)
    # Cool cyan rim from front-left to trace sharp low-poly facets
    add_area("RimCyan", (-4.8, 3.8, 2.2), (0.0, 0.0, 0.65), 260.0, (0.52, 0.86, 1.0), 3.6, size_y=1.8)
    # Warm amber kicker from rear-right to echo paint & taillight
    add_area("RimWarm", (4.6, -4.2, 2.0), (0.0, 0.0, 0.65), 220.0, (1.0, 0.62, 0.34), 3.4, size_y=1.6)
    # Soft low fill from right-front so tires & rims read clearly
    add_area("FillLow", (4.4, 3.6, 1.15), (0.0, 0.0, 0.45), 110.0, (0.82, 0.88, 1.0), 3.0, size_y=1.4)


def setup_camera_and_animation(body_root, wheels, dashes):
    cam_pivot = bpy.data.objects.new("CameraOrbit", None)
    bpy.context.collection.objects.link(cam_pivot)

    bpy.ops.object.camera_add(location=(5.45, 5.75, 2.15))
    cam = bpy.context.active_object
    cam.name = "HeroCamera"
    cam.data.lens = 42.0
    direction = Vector((0.0, 0.05, 0.56)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.parent = cam_pivot
    bpy.context.scene.camera = cam

    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = TOTAL_FRAMES
    scene.render.fps = FPS

    # Keyframe smooth seamless 360° camera orbit
    cam_pivot.rotation_euler = (0.0, 0.0, 0.0)
    cam_pivot.keyframe_insert(data_path="rotation_euler", frame=1)
    cam_pivot.rotation_euler = (0.0, 0.0, -2.0 * math.pi)
    cam_pivot.keyframe_insert(data_path="rotation_euler", frame=TOTAL_FRAMES + 1)

    # Set linear interpolation for smooth endless loop
    if cam_pivot.animation_data and cam_pivot.animation_data.action:
        for layer in cam_pivot.animation_data.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for fc in bag.fcurves:
                        for kp in fc.keyframe_points:
                            kp.interpolation = "LINEAR"

    # Spin all 4 wheels continuously forward (4 full revolutions per 96 frames)
    for w in wheels:
        w.rotation_euler = (0.0, 0.0, 0.0)
        w.keyframe_insert(data_path="rotation_euler", frame=1)
        w.rotation_euler = (-8.0 * math.pi, 0.0, 0.0)
        w.keyframe_insert(data_path="rotation_euler", frame=TOTAL_FRAMES + 1)
        if w.animation_data and w.animation_data.action:
            for layer in w.animation_data.action.layers:
                for strip in layer.strips:
                    for bag in strip.channelbags:
                        for fc in bag.fcurves:
                            for kp in fc.keyframe_points:
                                kp.interpolation = "LINEAR"

    # Subtle cruising road suspension micro-bounce on the body assembly
    for fr in range(1, TOTAL_FRAMES + 2, 12):
        phase = ((fr - 1) / TOTAL_FRAMES) * 2.0 * math.pi * 4.0
        body_root.location.z = math.sin(phase) * 0.016
        body_root.rotation_euler.x = math.cos(phase) * 0.008
        body_root.keyframe_insert(data_path="location", frame=fr)
        body_root.keyframe_insert(data_path="rotation_euler", frame=fr)

    # Loop moving lane dashes backward beneath the car
    for dash in dashes:
        start_y = dash.location.y
        dash.keyframe_insert(data_path="location", frame=1)
        dash.location.y = start_y - 2.2
        dash.keyframe_insert(data_path="location", frame=TOTAL_FRAMES + 1)
        if dash.animation_data and dash.animation_data.action:
            for layer in dash.animation_data.action.layers:
                for strip in layer.strips:
                    for bag in strip.channelbags:
                        for fc in bag.fcurves:
                            for kp in fc.keyframe_points:
                                kp.interpolation = "LINEAR"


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
    scene.cycles.transmission_bounces = 2
    scene.render.resolution_x = RES_X
    scene.render.resolution_y = RES_Y
    scene.render.resolution_percentage = 100
    scene.render.use_persistent_data = True
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"


def mesh_stats():
    verts = 0
    faces = 0
    for obj in bpy.data.objects:
        if obj.type == "MESH" and obj.name not in {"StudioFloor", "TurntableRing", "OuterRing"} and not obj.name.startswith("Dash_"):
            verts += len(obj.data.vertices)
            faces += len(obj.data.polygons)
    return verts, faces


def encode_mp4():
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    out_mp4 = OUT_DIR / "lowpoly_car.mp4"
    cmd = [
        ffmpeg, "-y",
        "-framerate", str(FPS),
        "-i", str(FRAMES_DIR / "frame_%04d.png"),
        "-c:v", "libx264",
        "-preset", "slow",
        "-crf", "22",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        str(out_mp4),
    ]
    subprocess.run(cmd, check=True)
    return out_mp4


def main():
    clear_scene()
    _, body_root, wheels = build_car()
    dashes = build_stage()
    setup_lighting_and_world()
    setup_camera_and_animation(body_root, wheels, dashes)
    configure_cycles()

    verts, faces = mesh_stats()
    print(f"MODEL_STATS verts={verts} faces={faces}")

    blend_path = OUT_DIR / "lowpoly_car.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
    print(f"SAVED_BLEND {blend_path}")

    scene = bpy.context.scene
    if RENDER_MODE == "preview":
        scene.frame_set(1)
        poster = OUT_DIR / "poster.png"
        scene.render.filepath = str(poster)
        bpy.ops.render.render(write_still=True)
        print(f"SAVED_POSTER {poster}")
        return

    # Full animation render
    for old in FRAMES_DIR.glob("frame_*.png"):
        old.unlink()
    scene.render.filepath = str(FRAMES_DIR / "frame_")
    bpy.ops.render.render(animation=True)
    # Copy frame 1 as poster
    poster = OUT_DIR / "poster.png"
    (FRAMES_DIR / "frame_0001.png").replace(poster) if False else None
    import shutil
    shutil.copy2(FRAMES_DIR / "frame_0001.png", poster)
    out_mp4 = encode_mp4()
    print(f"SAVED_MP4 {out_mp4} bytes={out_mp4.stat().st_size}")


if __name__ == "__main__":
    main()

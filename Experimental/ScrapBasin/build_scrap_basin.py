"""Build Scrap Basin preset house lineup, full hero scene, aerial overview, close-up & .blend/.glb exports."""

import json
import math
import os
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

OUT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(OUT_DIR))

import textures  # noqa: E402
import house_presets  # noqa: E402
import props  # noqa: E402

MODE = os.environ.get("SCRAP_MODE", "all")  # presets | scene | all


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = False
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.045
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.volume_bounces = 0
    scene.cycles.transparent_max_bounces = 4
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = -0.38
    scene.render.image_settings.file_format = "PNG"
    return scene


def setup_golden_sky(scene, sun_dir=(-0.58, 0.72, 0.24), sun_rot_deg=148.0, sun_elev_deg=11.5, haze_density=0.0):
    world = bpy.data.worlds.new("ScrapBasin_GoldenHour")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_disc = True
    sky.sun_elevation = math.radians(sun_elev_deg)
    sky.sun_rotation = math.radians(sun_rot_deg)
    sky.air_density = 2.2
    if hasattr(sky, "aerosol_density"):
        sky.aerosol_density = 6.0
    elif hasattr(sky, "dust_density"):
        sky.dust_density = 6.0
    sky.ozone_density = 1.5
    bg.inputs["Strength"].default_value = 0.56
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Warm crisp low directional key sun to sharpen corrugated shadows
    sun_data = bpy.data.lights.new("GoldenSun", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.74, 0.44)
    sun_data.angle = math.radians(1.6)
    sun = bpy.data.objects.new("GoldenSun", sun_data)
    sun.rotation_euler = Vector(sun_dir).normalized().to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(sun)


def add_camera(scene, name, loc, target, lens=32.0, dof_fstop=None):
    cam_d = bpy.data.cameras.new(name)
    cam_d.lens = lens
    cam_d.clip_start = 0.2
    cam_d.clip_end = 600.0
    if dof_fstop is not None:
        cam_d.dof.use_dof = True
        cam_d.dof.focus_distance = (Vector(target) - Vector(loc)).length
        cam_d.dof.aperture_fstop = dof_fstop
    cam = bpy.data.objects.new(name, cam_d)
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).normalized().to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def collection_stats(col):
    verts, faces, objs = 0, 0, 0
    for o in col.all_objects:
        if o.type == "MESH":
            verts += len(o.data.vertices)
            faces += len(o.data.polygons)
            objs += 1
    return {"objects": objs, "verts": verts, "faces": faces}


def render_presets():
    scene = reset_scene()
    setup_golden_sky(scene, sun_dir=(0.55, 0.68, -0.48), sun_rot_deg=218.0, sun_elev_deg=20.0, haze_density=0.0)
    mats = textures.build_palette()

    # Clean sandy turntable ground strip
    ground_col = house_presets._new_collection("StudioGround")
    house_presets.add_box(ground_col, "PresetFloor", (0, 0, -0.25), (160, 110, 0.5), mats["sand"], bevel=0.0)

    # Rotate +pi so front facades (+Y local) face the camera (-Y world)!
    p1 = house_presets.build_stilt_compound((-14.0, 0.0, 0.0), math.pi + 0.34, mats, seed=11)
    p2 = house_presets.build_salvage_shop((-4.2, -0.4, 0.0), math.pi - 0.16, mats, sign_key="sign_parts", seed=22)
    p3 = house_presets.build_container_loft((5.2, 0.4, 0.0), math.pi + 0.24, mats, seed=33)
    p4 = house_presets.build_pump_tower((13.6, -0.2, 0.0), math.pi - 0.22, mats, seed=44)

    stats = {}
    for c_name in ("Preset_01_StiltCompound", "Preset_02_SalvageShop", "Preset_03_ContainerLoft", "Preset_04_PumpTower"):
        stats[c_name] = collection_stats(bpy.data.collections[c_name])

    # Render 1: Side-by-side 4-preset lineup sheet (full silhouettes with breathing room)
    add_camera(scene, "PresetCam", (0.0, -45.5, 9.2), (0.0, 0.0, 5.8), lens=36.0)
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 820
    scene.cycles.samples = 36
    scene.render.filepath = str(OUT_DIR / "preset_houses_sheet.png")
    bpy.ops.render.render(write_still=True)

    # Render 2: Hero close-up on Preset 01 Stilt Compound
    add_camera(scene, "CloseCam", (-4.8, -17.5, 6.2), (-14.0, 0.0, 6.4), lens=34.0)
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 800
    scene.cycles.samples = 36
    scene.render.filepath = str(OUT_DIR / "scrap_basin_house_closeup.png")
    bpy.ops.render.render(write_still=True)

    # Save reusable preset library .blend (compact!)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_DIR / "scrap_basin_presets.blend"), compress=True)
    return stats


def render_hero_scene():
    scene = reset_scene()
    # Dramatic low golden-hour backlight behind the canyon gap + crisp warm side-key for readability
    setup_golden_sky(scene, sun_dir=(0.56, 0.65, -0.32), sun_rot_deg=18.0, sun_elev_deg=10.5, haze_density=0.0012)
    mats = textures.build_palette()

    # Terrain, curving rutted road, layered mesas & sagebrush
    props.build_canyon_terrain(mats)

    # Village District (front facades rotated to face the viewer & canyon track!)
    house_presets.build_stilt_compound((-11.5, 29.0, 0.0), math.pi - 0.72, mats, seed=11)
    house_presets.build_container_loft((-4.2, 41.0, 0.0), math.pi - 0.35, mats, seed=33)
    house_presets.build_salvage_shop((-17.0, 44.5, 0.0), math.pi - 0.85, mats, sign_key="sign_bar", seed=22)
    house_presets.build_pump_tower((-1.5, 57.5, 0.0), math.pi - 0.2, mats, seed=44)
    house_presets.build_stilt_compound((-21.5, 59.0, 0.0), math.pi - 0.55, mats, seed=55)
    house_presets.build_salvage_shop((11.5, 53.0, 0.0), math.pi + 0.62, mats, sign_key="sign_fuel", seed=66)
    house_presets.build_container_loft((-27.5, 36.0, 0.0), math.pi - 0.25, mats, seed=77)

    # Elevated catwalks & sagging power lines stitching the settlement together
    link_col = house_presets._new_collection("VillageLinks")
    props.build_catwalk(link_col, "Catwalk_A", (-9.0, 32.0, 4.15), (-5.2, 37.5, 3.25), mats)
    props.build_catwalk(link_col, "Catwalk_B", (-14.5, 32.2, 4.15), (-18.5, 40.2, 4.15), mats)
    props.add_catenary_cable(link_col, "Power_1", (-8.8, 30.0, 12.2), (-2.0, 54.0, 12.5), 2.4, 0.045, mats["cable"])
    props.add_catenary_cable(link_col, "Power_2", (-9.2, 29.0, 11.4), (-22.0, 22.0, 9.8), 1.8, 0.04, mats["cable"])
    props.add_catenary_cable(link_col, "Power_3", (-4.8, 39.5, 9.2), (11.0, 50.0, 7.6), 1.6, 0.04, mats["cable"])

    # Utility poles along left canyon edge
    for i, (px, py) in enumerate(((-9.8, 13.5), (-11.0, 22.5))):
        house_presets.add_cyl(link_col, f"Pole_{i}", (px, py, 5.2), 0.16, 10.4, mats["timber_dark"], verts=10)
        house_presets.add_box(link_col, f"Arm_{i}", (px, py, 9.8), (2.2, 0.16, 0.18), mats["iron"])
    props.add_catenary_cable(link_col, "Power_Lead", (-9.8, 13.5, 9.8), (-11.0, 22.5, 9.8), 1.2, 0.04, mats["cable"])

    # Dramatic towering scrap/car/container wall framing LEFT foreground (echoing basin.jpg!)
    yard_col = house_presets._new_collection("BoneyardStacks")
    props.build_iso_container(yard_col, "Cont_L1", (-11.2, 11.2, 0.0), (0.04, -0.05, 0.58), mats["cont_teal"], mats["corr_teal"], mats, sign_mat=mats["sign_f04"])
    props.build_iso_container(yard_col, "Cont_L2", (-12.5, 16.5, 2.55), (-0.06, 0.08, 0.25), mats["cont_rust"], mats["corr_rust"], mats)
    # Stacked derelict car wrecks on left framing edge
    props.build_derelict_car(yard_col, "Wreck_L1", (-7.6, 9.2, 0.0), (0.06, -0.14, -0.58), mats["car_fade_bl"], mats)
    props.build_derelict_car(yard_col, "Wreck_L2", (-8.5, 9.8, 1.38), (-0.12, 0.28, -0.82), mats["car_fade_rd"], mats, crushed=True)
    props.build_derelict_car(yard_col, "Wreck_L3", (-9.6, 10.2, 2.65), (0.15, -0.35, -0.45), mats["car_fade_wh"], mats, crushed=True)
    props.build_derelict_car(yard_col, "Wreck_L4", (-8.4, 15.2, 0.0), (0.04, 0.12, 0.85), mats["car_fade_gn"], mats)
    props.build_derelict_car(yard_col, "Wreck_L5", (-9.2, 15.8, 1.48), (0.22, -0.18, 0.32), mats["car_fade_bl"], mats, crushed=True)
    props.build_derelict_car(yard_col, "Wreck_L6", (-10.0, 12.8, 4.15), (-0.15, 0.22, -1.1), mats["car_fade_wh"], mats, crushed=True)
    # Right-side scrap pile underneath crane electromagnet
    props.build_derelict_car(yard_col, "Wreck_R1", (10.5, 21.8, 0.0), (0.08, 0.12, 1.15), mats["car_fade_gn"], mats)
    props.build_derelict_car(yard_col, "Wreck_R2", (11.6, 20.6, 1.25), (-0.28, 0.32, 0.45), mats["car_fade_rd"], mats, crushed=True)
    props.build_derelict_car(yard_col, "Wreck_R3", (12.8, 24.5, 0.0), (0.05, -0.18, -0.9), mats["car_fade_wh"], mats, crushed=True)
    props.build_iso_container(yard_col, "Cont_R1", (15.5, 31.0, 0.0), (0, 0.02, -0.62), mats["cont_rust"], mats["corr_rust"], mats)

    # Extra corrugated scrap slabs tucked strictly off the dirt road edges
    rng = random.Random(909)
    for i in range(14):
        side = -1 if i % 2 == 0 else 1
        x = side * rng.uniform(7.5, 13.5)
        y = rng.uniform(9.5, 25.0)
        house_presets.add_box(yard_col, f"ScrapP_{i}", (x, y, rng.uniform(0.14, 0.42)),
                              (rng.uniform(0.8, 1.8), rng.uniform(0.6, 1.3), rng.uniform(0.08, 0.22)),
                              mats["rust_heavy"] if i % 3 else mats["iron"],
                              rot=(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(0, 3.14)))

    # Hero Lattice Magnet Crane framed cleanly in RIGHT third, hoisting crushed car bundle across open golden sky!
    props.build_magnet_crane((22.5, 31.5, 0.0), 1.62, mats)

    # Hovering survey drone centered high in the golden sky gap between stilt village & crane
    props.build_cargo_drone((0.5, 33.5, 14.5), (0.08, -0.14, 0.42), mats)

    # Foreground hero desert Baja buggy racing toward the camera (front 3/4 view!) along rutted canyon track
    props.build_baja_buggy((3.2, 13.8, 0.0), math.pi + 0.44, mats)

    # Render 3: Hero Ultrawide Cinematic Shot (echoing basin.jpg!)
    add_camera(scene, "HeroCam", (-0.6, 0.2, 2.35), (1.8, 30.0, 6.2), lens=23.0)
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 680
    scene.cycles.samples = 40
    scene.render.filepath = str(OUT_DIR / "scrap_basin_hero.png")
    bpy.ops.render.render(write_still=True)

    # Render 4: High Aerial 3/4 Overview showing procedural district zoning
    add_camera(scene, "OverviewCam", (38.0, -20.0, 34.0), (-3.0, 34.0, 4.0), lens=32.0)
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 810
    scene.cycles.samples = 28
    scene.render.filepath = str(OUT_DIR / "scrap_basin_overview.png")
    bpy.ops.render.render(write_still=True)

    # Total scene mesh stats
    total_v, total_f, total_o = 0, 0, 0
    for o in bpy.data.objects:
        if o.type == "MESH":
            total_v += len(o.data.vertices)
            total_f += len(o.data.polygons)
            total_o += 1
    return {"objects": total_o, "verts": total_v, "faces": total_f}


def main():
    out_stats = {}
    if MODE in ("presets", "all"):
        out_stats["presets"] = render_presets()
    if MODE in ("scene", "all"):
        out_stats["scene"] = render_hero_scene()
    stats_path = OUT_DIR / "stats.json"
    prev = json.loads(stats_path.read_text()) if stats_path.exists() else {}
    prev.update(out_stats)
    stats_path.write_text(json.dumps(prev, indent=2))
    print("SCRAP_BASIN_BUILD_OK", json.dumps(prev))


if __name__ == "__main__":
    main()

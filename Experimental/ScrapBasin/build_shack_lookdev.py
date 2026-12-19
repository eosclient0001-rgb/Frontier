"""Cycles lookdev renderer for T73 photorealistic Scrap Basin shacks & modular presets.

Modes via SCRAP_T73_MODE env var:
  ac       -> ac_unit_closeup.png
  swatches -> quixel_color_variants_sheet.png
  catalog  -> components_catalog_sheet.png
  hero     -> shack_hero_stilt.png
  cluster  -> shack_hero_cluster.png
  all      -> renders all 5 shots + saves external-linked scrap_basin_components.blend
"""

from __future__ import annotations

import os
import sys
import math
import json
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from quixel_materials import (
    get_quixel_mat,
    get_desert_sand_mat,
    get_iron_mat,
    get_wood_mat,
    get_simple_pbr,
)
from ac_unit_hero import create_ac_unit
from component_presets import (
    create_panel,
    create_stand_stilt_deck,
    create_stand_brick_plinth,
    create_stand_steel_frame,
    create_stand_balcony,
    create_shop_counter_unit,
    create_door,
    create_window,
    create_satellite_dish,
    create_clothesline,
    create_porch_furniture,
    create_barrel_planter,
    create_roof_tank,
    create_chimney,
    create_clutter_cluster,
    assemble_demo_shack,
    _root,
    _finish_obj,
    _box,
    _cyl,
    _tube,
)


def _reset_scene(samples: int = 48, res_x: int = 1280, res_y: int = 800,
                 sun_elev_deg: float = 21.0, sun_rot_deg: float = 128.0,
                 exposure: float = -0.35, studio: bool = False) -> bpy.types.Collection:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.035
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    except Exception:
        pass
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transmission_bounces = 2
    scene.cycles.sample_clamp_indirect = 8.0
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

    world = bpy.data.worlds.new("LookdevWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    if studio:
        # Clean bright overcast outdoor sky + angled key sun for crisp catalog readability.
        bg.inputs["Color"].default_value = (0.76, 0.78, 0.80, 1.0)
        bg.inputs["Strength"].default_value = 1.05
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
        sun_d = bpy.data.lights.new("CatalogSun", "SUN")
        sun_d.energy = 3.2
        sun_d.angle = math.radians(4.5)
        sun_d.color = (1.0, 0.96, 0.90)
        sun_o = bpy.data.objects.new("CatalogSun", sun_d)
        sun_o.rotation_euler = (math.radians(52), 0, math.radians(142))
        scene.collection.objects.link(sun_o)
    else:
        sky = nt.nodes.new("ShaderNodeTexSky")
        sky.sky_type = "MULTIPLE_SCATTERING"
        sky.sun_disc = True
        sky.sun_size = math.radians(0.75)
        sky.sun_intensity = 1.15
        sky.sun_elevation = math.radians(sun_elev_deg)
        sky.sun_rotation = math.radians(sun_rot_deg)
        sky.altitude = 450.0
        sky.air_density = 1.25
        if "aerosol_density" in sky.inputs:
            pass
        if hasattr(sky, "aerosol_density"):
            sky.aerosol_density = 1.9
        sky.ozone_density = 1.2
        bg.inputs["Strength"].default_value = 0.65
        nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    coll = bpy.data.collections.new("Lookdev")
    scene.collection.children.link(coll)
    return coll


def _aim_camera(loc: tuple[float, float, float], target: tuple[float, float, float],
                lens: float = 42.0, dof_dist: float | None = None, fstop: float = 5.6) -> bpy.types.Object:
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = lens
    cam_d.clip_start = 0.05
    cam_d.clip_end = 900.0
    if dof_dist is not None:
        cam_d.dof.use_dof = True
        cam_d.dof.focus_distance = dof_dist
        cam_d.dof.aperture_fstop = fstop
    cam_o = bpy.data.objects.new("Cam", cam_d)
    cam_o.location = loc
    direction = Vector(target) - Vector(loc)
    cam_o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(cam_o)
    bpy.context.scene.camera = cam_o
    return cam_o


def _add_sand_ground(coll: bpy.types.Collection, size: float = 240.0, add_scrub: bool = True, seed: int = 99) -> None:
    rng = random.Random(seed)
    bm = bmesh.new()
    segs = 64
    half = size * 0.5
    grid = []
    for iy in range(segs + 1):
        y = -half + (iy / segs) * size
        row = []
        for ix in range(segs + 1):
            x = -half + (ix / segs) * size
            r = math.hypot(x, y)
            # Flat under shacks, gentle desert ripples & soft wide horizon basin rim (never sharp cone peaks).
            flat = max(0.0, min(1.0, (r - 14.0) / 18.0))
            swell = 0.04 * math.sin(x * 0.28) * math.cos(y * 0.34)
            dune = flat * (0.35 * math.sin(x * 0.045 + y * 0.03) + 0.22 * math.cos(y * 0.075))
            rim = max(0.0, (r - 85.0) / 70.0) ** 1.6 * 5.8
            row.append(bm.verts.new((x, y, swell * flat + dune + rim)))
        grid.append(row)
    for iy in range(segs):
        for ix in range(segs):
            bm.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
    mesh = bpy.data.meshes.new("BasinGround")
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new("BasinGround", mesh)
    obj.data.materials.append(get_desert_sand_mat())
    coll.objects.link(obj)

    if add_scrub:
        bm_s = bmesh.new()
        bm_r = bmesh.new()
        for _ in range(110):
            ang = rng.random() * math.tau
            dist = 6.2 + rng.random() * 26.0
            sx, sy = math.cos(ang) * dist, math.sin(ang) * dist
            if -7.0 < sx < 7.0 and -2.0 < sy < 9.5:
                continue
            for _ in range(9):
                bh = 0.28 + rng.random() * 0.48
                bmesh.ops.create_cone(
                    bm_s, cap_ends=True, segments=5, radius1=0.055, radius2=0.008, depth=bh,
                    matrix=Matrix.Translation((sx + (rng.random() - 0.5) * 0.42, sy + (rng.random() - 0.5) * 0.42, bh * 0.36))
                    @ Euler((0.45 + rng.random() * 0.65, (rng.random() - 0.5) * 0.6, rng.random() * math.tau), "XYZ").to_matrix().to_4x4(),
                )
        for _ in range(85):
            ang = rng.random() * math.tau
            dist = 4.2 + rng.random() * 22.0
            rx, ry = math.cos(ang) * dist, math.sin(ang) * dist
            if -5.0 < rx < 5.0 and 0.0 < ry < 8.0:
                continue
            rw = 0.14 + (rng.random() ** 3) * 0.72
            bmesh.ops.create_icosphere(bm_r, subdivisions=1, radius=rw * 0.5,
                                       matrix=Matrix.Translation((rx, ry, rw * 0.14))
                                       @ Euler((0, 0, rng.random() * math.tau), "XYZ").to_matrix().to_4x4()
                                       @ Matrix.Diagonal((1.2, 0.85, 0.42, 1.0)))
        for lbl, bm_g, mat in (
            ("DryScrub", bm_s, get_simple_pbr("Mat_DryScrub", (0.28, 0.22, 0.095), rough=0.94)),
            ("BasinRocks", bm_r, get_simple_pbr("Mat_SandRock", (0.31, 0.19, 0.11), rough=0.95, bump_strength=0.4, bump_scale=24)),
        ):
            m = bpy.data.meshes.new(lbl)
            bm_g.to_mesh(m)
            bm_g.free()
            o = bpy.data.objects.new(lbl, m)
            o.data.materials.append(mat)
            coll.objects.link(o)


def _render_to(filename: str) -> None:
    out = os.path.join(HERE, filename)
    bpy.context.scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {out}")


def render_ac_closeup() -> None:
    coll = _reset_scene(samples=32, res_x=1024, res_y=768, sun_elev_deg=26.0, sun_rot_deg=118.0, exposure=-0.25)
    # Corrugated Quixel weathered teal wall behind AC unit + concrete ground slab below
    wall_p = create_panel("AC_Wall", coll, 3.6, 2.8, profile="box_rib", variant="Q_CorrTeal_Orig",
                          loc=(0, -0.22, 0.65), rib_depth=0.036, rib_pitch=0.17)
    _ = wall_p
    bm_fl = bmesh.new()
    _box(bm_fl, (12.0, 12.0, 0.2), (0, 2.0, -0.85))
    mf = bpy.data.meshes.new("ACFloor")
    bm_fl.to_mesh(mf)
    bm_fl.free()
    fo = bpy.data.objects.new("ACFloor", mf)
    fo.data.materials.append(get_desert_sand_mat())
    coll.objects.link(fo)

    create_ac_unit("HeroAC", coll, location=(0, 0.0, 0.35), rotation=(0, 0, 0), scale=1.0, include_brackets=True)
    # Slight 3/4 view showing front fan shroud, wire guard, coil fins, nameplate, brass valves & insulated lines!
    _aim_camera((0.82, 1.48, 0.90), (0.04, -0.02, 0.62), lens=48.0)
    _render_to("ac_unit_closeup.png")


def render_quixel_swatches() -> None:
    coll = _reset_scene(samples=28, res_x=1600, res_y=940, sun_elev_deg=24.0, sun_rot_deg=122.0, exposure=-0.30, studio=False)
    # Dark neutral matte slate backing board so colours pop accurately.
    bm_bg = bmesh.new()
    _box(bm_bg, (22.0, 0.4, 14.0), (0, -0.45, 3.0))
    mbg = bpy.data.meshes.new("SwatchWall")
    bm_bg.to_mesh(mbg)
    bm_bg.free()
    obg = bpy.data.objects.new("SwatchWall", mbg)
    obg.data.materials.append(get_simple_pbr("Mat_SwatchBG", (0.09, 0.095, 0.105), rough=0.88))
    coll.objects.link(obg)

    cols = [
        ("sinusoid", ["Q_CorrRed_Orig", "Q_CorrRed_Ochre", "Q_CorrRed_Chalk", "Q_CorrRed_Sage"]),
        ("box_rib", ["Q_CorrTeal_Orig", "Q_CorrTeal_Cobalt", "Q_CorrTeal_Cream", "Q_CorrTeal_Orange"]),
        ("standing_seam", ["Q_Seam_Orig", "Q_Seam_Galv", "Q_Seam_Bronze", "Q_Seam_Navy"]),
        ("flat_plate", ["Q_Green_Orig", "Q_Green_Yellow", "Q_Green_Seafoam", "Q_Green_OxideRed"]),
        ("flat_plate", ["Q_GalvRust_Orig", "Q_GalvRust_White", "Q_GalvRust_Copper", "Q_GalvRust_BlueGrey"]),
        ("box_rib", ["Q_CorTen_Orig", "Q_CorTen_Iron", "Q_CorTen_Sienna", "Q_CorrRed_Slate"]),
        ("flat_plate", ["Q_Peel_Orig", "Q_Peel_Orange", "Q_Peel_Cobalt", "Q_Peel_Mustard"]),
    ]
    dx, dz = 1.66, 1.56
    for ci, (prof, variants) in enumerate(cols):
        cx = (ci - 3.0) * dx
        for ri, vname in enumerate(variants):
            cz = (1.5 - ri) * dz + 3.0
            create_panel(f"Sw_{ci}_{ri}_{vname}", coll, 1.46, 1.38, profile=prof, variant=vname,
                         loc=(cx, 0.0, cz), rot=(0, 0, -0.06), rib_depth=0.036, rib_pitch=0.16, add_rivets=True)
    _aim_camera((0.0, 14.8, 3.0), (0.0, 0.0, 3.0), lens=44.0)
    _render_to("quixel_color_variants_sheet.png")


def render_components_catalog() -> None:
    coll = _reset_scene(samples=32, res_x=1600, res_y=1020, exposure=-0.35, studio=True)
    # Clean graded concrete floor & light studio horizon wall
    bm_f = bmesh.new()
    _box(bm_f, (90, 90, 0.2), (0, 0, -0.1))
    mf = bpy.data.meshes.new("CatFloor")
    bm_f.to_mesh(mf)
    bm_f.free()
    of = bpy.data.objects.new("CatFloor", mf)
    of.data.materials.append(get_simple_pbr("Mat_CatFloor", (0.58, 0.55, 0.51), rough=0.90))
    coll.objects.link(of)

    # Row 1 (back, Y=-11): 5 STANDS
    create_stand_stilt_deck("Cat_StiltDeck", coll, loc=(-16.0, -11.0, 0), lift=2.65, seed=11)
    create_stand_brick_plinth("Cat_BrickPlinth", coll, loc=(-7.8, -11.0, 0), courses=6, seed=23)
    create_stand_steel_frame("Cat_SteelFrame", coll, loc=(0.2, -11.0, 0), width=5.0, depth=4.0, height=2.6)
    create_stand_balcony("Cat_Balcony", coll, loc=(8.2, -11.0, 1.35), width=5.0, depth=1.9, seed=31)
    create_shop_counter_unit("Cat_ShopCounter", coll, loc=(16.0, -11.5, 0), accent_variant="Q_CorrTeal_Orig", seed=41)

    # Row 2 (mid, Y=0): 4 DOORS (left) + 4 WINDOWS (right), mounted cleanly on neutral backing strips
    bm_back = bmesh.new()
    _box(bm_back, (34.0, 0.22, 3.0), (0.0, -0.25, 1.50))
    mb = bpy.data.meshes.new("CatDoorBack")
    bm_back.to_mesh(mb)
    bm_back.free()
    ob = bpy.data.objects.new("CatDoorBack", mb)
    ob.data.materials.append(get_simple_pbr("Mat_CatWall", (0.34, 0.32, 0.29), rough=0.88))
    coll.objects.link(ob)

    door_specs = [
        ("corrugated", "Q_CorrTeal_Orig"),
        ("timber", "Q_CorrRed_Orig"),
        ("blast", "Q_Green_Orig"),
        ("rollup", "Q_Seam_Galv"),
    ]
    for i, (dp, dv) in enumerate(door_specs):
        create_door(f"Cat_Door_{dp}", coll, preset=dp, variant=dv, loc=(-13.2 + i * 2.65, 0.0, 0.0))

    win_specs = [
        ("casement", True, "Q_CorrRed_Orig"),
        ("barred", False, "Q_CorTen_Orig"),
        ("louvered", False, "Q_CorrTeal_Olive"),
        ("boarded", False, "Q_GalvRust_Orig"),
    ]
    for i, (wp, lit, hv) in enumerate(win_specs):
        create_window(f"Cat_Win_{wp}", coll, preset=wp, loc=(0.8 + i * 3.45, 0.0, 1.62), lit=lit, hood_variant=hv)

    # Row 3 (front, Y=+8.5): 7 PROPS (AC Unit, Satellite Dish, Clothesline, Porch Furniture, Barrel Planter, Roof Tank, Chimney)
    create_ac_unit("Cat_AC", coll, location=(-12.6, 8.6, 0.72), scale=1.55)
    create_satellite_dish("Cat_Dish", coll, loc=(-8.6, 8.6, 0.0), rot=(0, 0, -0.35))
    create_clothesline("Cat_Clothesline", coll, loc=(-3.6, 8.6, 0.0), span=3.8, seed=55)
    create_porch_furniture("Cat_Furniture", coll, loc=(2.0, 8.6, 0.0), couch_rgb=(0.24, 0.42, 0.44))
    create_barrel_planter("Cat_Planter", coll, loc=(6.0, 8.6, 0.0), seed=61)
    create_roof_tank("Cat_Tank", coll, loc=(9.6, 8.6, 0.0), variant="Q_GalvRust_Orig")
    create_chimney("Cat_Chimney", coll, loc=(13.2, 8.6, 0.0), height=2.55)

    # High-angle wide overview keeping all 3 tiers crisp & legible
    _aim_camera((0.0, 32.5, 16.5), (0.0, -1.8, 1.8), lens=34.0)
    _render_to("components_catalog_sheet.png")


def render_hero_shack() -> None:
    coll = _reset_scene(samples=38, res_x=1280, res_y=800, sun_elev_deg=15.5, sun_rot_deg=124.0, exposure=-1.22)
    _add_sand_ground(coll, size=240.0, add_scrub=True, seed=99)

    assemble_demo_shack(
        "HeroStiltShack", coll, loc=(0, 0, 0), rot=(0, 0, 0),
        floors=2, stilts=True, has_shop=True, sign_text="REPAIRS", sign_bg=(20, 38, 35),
        wall_vars=["Q_CorrTeal_Orig", "Q_CorrRed_Orig", "Q_Green_Yellow", "Q_CorrTeal_Cream",
                   "Q_Peel_Cobalt", "Q_CorrRed_Ochre", "Q_GalvRust_Orig", "Q_CorrRed_Sage"],
        roof_vars=["Q_CorTen_Orig", "Q_GalvRust_Orig", "Q_CorrRed_Orig", "Q_CorTen_Iron", "Q_CorrTeal_Olive"],
        door_preset="corrugated", window_preset="casement", seed=108,
    )
    create_clutter_cluster("FG_ClutterL", coll, loc=(-4.8, 5.2, 0.0), seed=211)
    # Full-height 3/4 golden-hour framing: concrete footings through sloped roof, water tank, dish & chimney!
    _aim_camera((14.2, 19.6, 5.4), (0.1, 0.8, 5.9), lens=34.0)
    _render_to("shack_hero_stilt.png")


def _add_catwalk_and_wires(coll: bpy.types.Collection, p1: Vector, p2: Vector) -> None:
    root = _root("CatwalkAndWires", coll)
    mid = (p1 + p2) * 0.5
    diff = p2 - p1
    length = math.hypot(diff.x, diff.y)
    yaw = math.atan2(diff.y, diff.x)
    bm_w = bmesh.new()
    bm_i = bmesh.new()
    n = max(6, int(length / 0.36))
    for i in range(n):
        lx = ((i + 0.5) / n - 0.5) * length
        _box(bm_w, (length / n - 0.025, 1.55, 0.11), (lx, 0, 0))
    for sgn in (-1, 1):
        _box(bm_i, (length, 0.09, 0.09), (0, sgn * 0.72, 0.96))
        _box(bm_i, (length, 0.09, 0.09), (0, sgn * 0.72, -0.10))
        for k in range(5):
            px = (k / 4.0 - 0.5) * length
            _box(bm_i, (0.08, 0.08, 1.15), (px, sgn * 0.72, 0.45))
    _finish_obj("CatwalkPlanks", bm_w, get_wood_mat("driftwood"), root, loc=tuple(mid), rot=(0, 0, yaw))
    _finish_obj("CatwalkSteel", bm_i, get_iron_mat(), root, loc=tuple(mid), rot=(0, 0, yaw))

    # Drooping overhead power wires + poles
    bm_wire = bmesh.new()
    poles = [Vector((-8.4, 2.2, 9.8)), Vector((0.2, 2.0, 10.6)), Vector((8.6, 2.4, 8.8))]
    for pt in poles:
        _cyl(bm_wire, 0.075, 0.075, 3.8, segs=10, center=(pt.x, pt.y, pt.z - 1.9))
        _box(bm_wire, (1.45, 0.10, 0.12), (pt.x, pt.y, pt.z))
    for a, b in ((poles[0], poles[1]), (poles[1], poles[2])):
        for off in (-0.52, 0.52):
            pts = []
            for j in range(17):
                t = j / 16.0
                x = a.x + (b.x - a.x) * t
                y = a.y + (b.y - a.y) * t + off
                z = a.z + (b.z - a.z) * t - 1.05 * math.sin(t * math.pi)
                pts.append((x, y, z))
            _tube(bm_wire, pts, 0.024, segs=6)
    _finish_obj("PowerLines", bm_wire, get_simple_pbr("Mat_PowerWire", (0.04, 0.04, 0.045), rough=0.72), root)


def render_cluster_and_save() -> None:
    coll = _reset_scene(samples=36, res_x=1280, res_y=800, sun_elev_deg=15.0, sun_rot_deg=122.0, exposure=-1.24)
    _add_sand_ground(coll, size=280.0, add_scrub=True, seed=77)

    # Adjoining 3-shack Scrap Basin demo row with distinct stands, doors, windows & Quixel 4K colour schemes!
    assemble_demo_shack(
        "Shack_Left_Bar", coll, loc=(-8.4, 0.6, 0.0), rot=(0, 0, 0.10),
        floors=2, stilts=False, has_shop=True, sign_text="BAR", sign_bg=(28, 36, 48),
        wall_vars=["Q_CorrRed_Orig", "Q_CorrRed_Ochre", "Q_Peel_Cream", "Q_CorrTeal_Olive"],
        door_preset="timber", window_preset="barred", seed=201,
    )
    assemble_demo_shack(
        "Shack_Center_Parts", coll, loc=(0.2, -0.4, 0.0), rot=(0, 0, -0.04),
        floors=2, stilts=True, has_shop=True, sign_text="PARTS", sign_bg=(24, 42, 39),
        wall_vars=["Q_CorrTeal_Orig", "Q_CorrTeal_Cobalt", "Q_Green_Yellow", "Q_GalvRust_White"],
        door_preset="corrugated", window_preset="casement", seed=307,
    )
    assemble_demo_shack(
        "Shack_Right_Fuel", coll, loc=(8.6, 0.8, 0.0), rot=(0, 0, -0.14),
        floors=1, stilts=True, has_shop=True, sign_text="FUEL", sign_bg=(128, 36, 22),
        wall_vars=["Q_Peel_Orange", "Q_GalvRust_Orig", "Q_Green_Orig", "Q_CorTen_Sienna"],
        door_preset="rollup", window_preset="louvered", seed=419,
    )
    _add_catwalk_and_wires(coll, Vector((-5.1, 1.5, 4.35)), Vector((-3.1, 1.1, 4.55)))
    _add_catwalk_and_wires(coll, Vector((3.3, 1.1, 3.65)), Vector((5.3, 1.7, 3.45)))

    _aim_camera((16.8, 29.8, 6.8), (-0.1, 0.8, 5.3), lens=35.0)
    _render_to("shack_hero_cluster.png")

    blend_path = os.path.join(HERE, "scrap_basin_components.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"SAVED {blend_path}")


def main() -> None:
    mode = os.environ.get("SCRAP_T73_MODE", "all").lower()
    if mode in ("ac", "all"):
        render_ac_closeup()
    if mode in ("swatches", "all"):
        render_quixel_swatches()
    if mode in ("catalog", "all"):
        render_components_catalog()
    if mode in ("hero", "all"):
        render_hero_shack()
    if mode in ("cluster", "all"):
        render_cluster_and_save()

    # Record quick stats snapshot
    if mode in ("cluster", "all"):
        objs = list(bpy.data.objects)
        verts = sum(len(o.data.vertices) for o in objs if o.type == "MESH")
        faces = sum(len(o.data.polygons) for o in objs if o.type == "MESH")
        with open(os.path.join(HERE, "stats_t73.json"), "w") as f:
            json.dump({"cluster_objects": len(objs), "cluster_verts": verts, "cluster_faces": faces}, f, indent=2)
        print(f"STATS objects={len(objs)} verts={verts} faces={faces}")


if __name__ == "__main__":
    main()

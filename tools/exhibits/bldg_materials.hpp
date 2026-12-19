#pragma once
// Frontier C++20 Building & City Generator — Pure Textureless PBR Material Catalog
// Covers structural RC concrete, broken/charred fracture surfaces, rebar (only exposed
// during construction or fracture), all 12 reference architectural facades, physical
// architectural glass, construction cranes/scaffolding/shoring, and urban streetscape.
// Material keys match `MATERIAL_SPECS` in `src/scene/materials.ts` 1:1.

#include "comms_glb.hpp"
#include <string>
#include <unordered_map>

namespace frontier::bldg {

using comms::MatDef;

inline MatDef makeMat(const char* key, uint32_t hex, float rough, float metal,
                      float opacity = 1.0f, bool doubleSided = false,
                      uint32_t emHex = 0, float emStr = 0.0f,
                      float ior = 1.5f, float clearcoat = 0.0f, float irid = 0.0f) {
    MatDef m;
    m.key = key;
    m.hex = hex;
    m.roughness = rough;
    m.metalness = metal;
    m.opacity = opacity;
    m.doubleSided = doubleSided;
    m.emissiveHex = emHex;
    m.emissiveStrength = emStr;
    m.ior = ior;
    m.clearcoat = clearcoat;
    m.clearcoatRoughness = 0.018f;
    m.iridescence = irid;
    return m;
}

inline const std::unordered_map<std::string, MatDef>& buildingMaterialCatalog() {
    static const std::unordered_map<std::string, MatDef> kCat = [] {
        std::unordered_map<std::string, MatDef> c;
        auto add = [&](const MatDef& m) { c.emplace(m.key, m); };

        // --- Structural Concrete, Fracture & Rebar ---
        add(makeMat("bldg_concrete_raw",     0xA2A09A, 0.88f, 0.02f));
        add(makeMat("bldg_concrete_slab",    0x8E8C86, 0.90f, 0.03f));
        add(makeMat("bldg_concrete_dark",    0x5A5C5E, 0.92f, 0.04f));
        add(makeMat("bldg_concrete_light",   0xC7C4BC, 0.84f, 0.02f));
        add(makeMat("bldg_concrete_broken",  0x706B63, 0.96f, 0.02f));
        add(makeMat("bldg_concrete_charred", 0x262423, 0.97f, 0.04f));
        add(makeMat("bldg_rebar_dark",       0x3A3634, 0.56f, 0.78f));
        add(makeMat("bldg_rebar_rust",       0x6E3E26, 0.78f, 0.52f));
        add(makeMat("bldg_brick_infill",     0x9C553A, 0.88f, 0.03f));
        add(makeMat("bldg_rubble_dust",      0x847D72, 0.96f, 0.02f));

        // --- 12 Reference Architectural Facade Palettes ---
        // 1. Terracotta Fluted-Pier (Img 6)
        add(makeMat("bldg_terra_salmon",     0xCE6E52, 0.72f, 0.05f));
        add(makeMat("bldg_terra_deep",       0xB0573E, 0.76f, 0.05f));
        // 2. Staggered White & Amber-Ochre Stucco (Img 7)
        add(makeMat("bldg_stucco_white",     0xE8ECEF, 0.78f, 0.02f));
        add(makeMat("bldg_amber_ochre",      0xD08D4B, 0.76f, 0.04f));
        add(makeMat("bldg_spandrel_brown",   0x825134, 0.78f, 0.06f));
        // 3. Limestone & Bronze Shutter (Img 8)
        add(makeMat("bldg_limestone_cream",  0xDDD6C9, 0.74f, 0.03f));
        add(makeMat("bldg_bronze_anodized",  0x7A5740, 0.36f, 0.72f));
        add(makeMat("bldg_bronze_dark",      0x493529, 0.40f, 0.70f));
        // 4. Angled Terracotta Fin Curtain-Wall (Img 9)
        add(makeMat("bldg_terra_fin",        0xB85848, 0.62f, 0.12f));
        add(makeMat("bldg_terra_fin_lit",    0xE67E5A, 0.48f, 0.14f, 1.0f, false, 0xFF7B42, 0.75f));
        add(makeMat("bldg_slate_podium",     0x464B50, 0.72f, 0.16f));
        // 5. Sawtooth Brise-Soleil Pavilion (Img 10)
        add(makeMat("bldg_timber_warm",      0xC98D67, 0.66f, 0.06f));
        add(makeMat("bldg_timber_rib",       0xB0734F, 0.70f, 0.06f));
        add(makeMat("bldg_wall_charcoal",    0x33363A, 0.74f, 0.18f));
        // 6. Cobalt & Sky-Blue Checker (Img 11)
        add(makeMat("bldg_blue_cobalt",      0x3462B8, 0.68f, 0.06f));
        add(makeMat("bldg_blue_cornflower",  0x5F90D9, 0.70f, 0.05f));
        add(makeMat("bldg_blue_sky",         0x9BC8F2, 0.70f, 0.04f));
        add(makeMat("bldg_blue_ice",         0xCBE2F5, 0.72f, 0.04f));
        add(makeMat("bldg_blind_alu",        0xA6AEB5, 0.38f, 0.66f));
        // 7. Charcoal Brick & Cyan Chamfer-Reveal (Img 12)
        add(makeMat("bldg_charcoal_brick",   0x3B3E42, 0.84f, 0.08f));
        add(makeMat("bldg_charcoal_band",    0x2C2F33, 0.80f, 0.12f));
        add(makeMat("bldg_cyan_reveal",      0x14B8D4, 0.34f, 0.28f));
        add(makeMat("bldg_mural_purple",     0x7C5CC4, 0.58f, 0.08f));
        add(makeMat("bldg_mural_teal",       0x26C4B8, 0.54f, 0.10f));
        add(makeMat("bldg_mural_coral",      0xE86A78, 0.56f, 0.08f));
        // 8. Sculpted Emerald-Green Cantilever (Img 13)
        add(makeMat("bldg_emerald_panel",    0x2E6B4F, 0.52f, 0.18f));
        add(makeMat("bldg_emerald_deep",     0x204D38, 0.56f, 0.20f));
        add(makeMat("bldg_penthouse_stone",  0x5B5F63, 0.78f, 0.08f));
        // 9. Folded Copper Origami-Bay (Img 14)
        add(makeMat("bldg_copper_rose",      0xDC9775, 0.30f, 0.68f));
        add(makeMat("bldg_copper_rib",       0xB87354, 0.34f, 0.68f));
        add(makeMat("bldg_copper_shadow",    0x6E3E2B, 0.38f, 0.76f));
        // 10. Flowing Twisted Limestone Rib (Img 15)
        add(makeMat("bldg_sandstone_warm",   0xC7BFA9, 0.78f, 0.03f));
        add(makeMat("bldg_sandstone_shade",  0xA89F8A, 0.82f, 0.03f));
        // 11. White Diamond-Twist Precast (Img 16)
        add(makeMat("bldg_precast_white",    0xEAEBE6, 0.68f, 0.03f));
        add(makeMat("bldg_precast_shade",    0xCDD0CB, 0.72f, 0.04f));
        add(makeMat("bldg_perf_dark",        0x23272B, 0.52f, 0.64f));
        // 12. Faceted Origami-White & Timber Louver (Img 17)
        add(makeMat("bldg_origami_white",    0xF2EFEA, 0.60f, 0.04f));
        add(makeMat("bldg_walnut_louver",    0x4F3524, 0.58f, 0.14f));
        add(makeMat("bldg_travertine",       0xB6A68E, 0.72f, 0.05f));

        // --- Mullions, Interiors, Roofs & Architectural Lighting ---
        add(makeMat("bldg_frame_dark",       0x1E2226, 0.36f, 0.72f));
        add(makeMat("bldg_frame_alu",        0x9FA7AE, 0.32f, 0.80f));
        add(makeMat("bldg_interior_wall",    0xD4CEC2, 0.86f, 0.02f));
        add(makeMat("bldg_interior_floor",   0x5E5B55, 0.76f, 0.08f));
        add(makeMat("bldg_interior_dark",    0x272A2E, 0.88f, 0.04f));
        add(makeMat("bldg_curtain_sheer",    0xE8E6DF, 0.82f, 0.02f, 0.52f, true));
        add(makeMat("bldg_roof_membrane",    0x4A4E52, 0.90f, 0.04f));
        add(makeMat("bldg_hvac_grey",        0x8C949C, 0.44f, 0.64f));
        add(makeMat("bldg_light_warm",       0xFFE4B5, 0.18f, 0.04f, 1.0f, false, 0xFFB85C, 2.6f));
        add(makeMat("bldg_light_uplight",    0xFFD996, 0.18f, 0.04f, 1.0f, false, 0xFFAE42, 3.2f));
        add(makeMat("bldg_light_cool",       0xDDF0FF, 0.18f, 0.04f, 1.0f, false, 0x9BD4FF, 1.8f));

        // --- Physical Architectural Glass (real dielectric IOR/clearcoat/iridescence, BLEND for 3D interior depth!) ---
        add(makeMat("bldg_glass_curtain",    0x486985, 0.03f, 0.14f, 0.58f, true, 0, 0.0f, 1.54f, 1.0f, 0.22f));
        add(makeMat("bldg_glass_lobby",      0x88ADC4, 0.025f, 0.08f, 0.36f, true, 0, 0.0f, 1.52f, 1.0f, 0.16f));
        add(makeMat("bldg_glass_warm",       0x7A8C96, 0.03f, 0.10f, 0.48f, true, 0x261B0E, 0.18f, 1.52f, 1.0f, 0.18f));
        add(makeMat("bldg_glass_dark",       0x22303D, 0.025f, 0.18f, 0.72f, true, 0, 0.0f, 1.56f, 1.0f, 0.24f));
        add(makeMat("bldg_glass_balustrade", 0xB8D6E6, 0.02f, 0.06f, 0.32f, true, 0, 0.0f, 1.52f, 1.0f, 0.14f));
        add(makeMat("bldg_glass_shard",      0xA8CFE0, 0.02f, 0.16f, 0.62f, true, 0, 0.0f, 1.54f, 1.0f, 0.32f));

        // --- Construction Equipment, Scaffolding, Shoring & Cranes ---
        add(makeMat("bldg_crane_yellow",     0xE5A812, 0.38f, 0.32f));
        add(makeMat("bldg_crane_red",        0xC83C26, 0.40f, 0.30f));
        add(makeMat("bldg_crane_blue",       0x1C4FA1, 0.38f, 0.34f));
        add(makeMat("bldg_shore_orange",     0xE85A1B, 0.42f, 0.34f));
        add(makeMat("bldg_scaffold_galv",    0xB0B7BD, 0.36f, 0.78f));
        add(makeMat("bldg_toeboard_red",     0xB54534, 0.76f, 0.06f));
        add(makeMat("bldg_formwork_wood",    0xC89B54, 0.80f, 0.04f));
        add(makeMat("bldg_net_orange",       0xF26419, 0.78f, 0.04f, 0.56f, true));
        add(makeMat("bldg_tarp_tan",         0xC2A882, 0.86f, 0.02f, 1.0f, true));
        add(makeMat("bldg_site_blue",        0x266EA8, 0.46f, 0.28f));

        // --- Urban Streetscape & Apocalypse FX ---
        add(makeMat("bldg_asphalt",          0x2D3034, 0.92f, 0.04f));
        add(makeMat("bldg_asphalt_scorch",   0x1C1B1A, 0.97f, 0.03f));
        add(makeMat("bldg_road_stripe",      0xE2DFD5, 0.78f, 0.02f));
        add(makeMat("bldg_sidewalk",         0xA9A8A2, 0.88f, 0.02f));
        add(makeMat("bldg_curb",             0x8B8A84, 0.90f, 0.02f));
        add(makeMat("bldg_foliage_green",    0x3F6A36, 0.78f, 0.02f));
        add(makeMat("bldg_foliage_autumn",   0x5A7D3C, 0.76f, 0.02f));
        add(makeMat("bldg_trunk_bark",       0x4F3D2F, 0.90f, 0.02f));
        add(makeMat("bldg_blast_sphere",     0xFF4D1A, 0.28f, 0.04f, 0.22f, true, 0xFF3B0A, 1.6f));

        // --- v17 Paving, Curbs, Drainage, Potholes, City Props & Ground-Floor Podiums ---
        add(makeMat("bldg_paver_a",          0xBAB7AF, 0.86f, 0.02f));
        add(makeMat("bldg_paver_b",          0x9E9B93, 0.88f, 0.02f));
        add(makeMat("bldg_paver_c",          0xC8C1B4, 0.85f, 0.02f));
        add(makeMat("bldg_paver_border",     0x5E6266, 0.88f, 0.04f));
        add(makeMat("bldg_curb_light",       0xA3A098, 0.86f, 0.03f));
        add(makeMat("bldg_curb_dark",        0x828078, 0.88f, 0.03f));
        add(makeMat("bldg_gutter_conc",      0x686B6E, 0.90f, 0.04f));
        add(makeMat("bldg_tactile_yellow",   0xE6B41C, 0.62f, 0.04f));
        add(makeMat("bldg_road_yellow",      0xE8B21E, 0.72f, 0.02f));
        add(makeMat("bldg_parking_blue",     0x2366C4, 0.68f, 0.04f));
        add(makeMat("bldg_asphalt_patch",    0x1F2226, 0.90f, 0.05f));
        add(makeMat("bldg_gravel_sub",       0x6E665B, 0.96f, 0.02f));
        add(makeMat("bldg_puddle_wet",       0x2A3E4D, 0.02f, 0.08f, 0.72f, true, 0, 0.0f, 1.333f, 1.0f, 0.14f));
        add(makeMat("bldg_cast_iron",        0x2E3236, 0.46f, 0.84f));
        add(makeMat("bldg_hydrant_red",      0xC92A22, 0.34f, 0.28f));
        add(makeMat("bldg_signal_red",       0xFF3B30, 0.18f, 0.05f, 1.0f, false, 0xFF2419, 3.0f));
        add(makeMat("bldg_signal_amber",     0xFFB82E, 0.18f, 0.05f, 1.0f, false, 0xFF9F0A, 2.8f));
        add(makeMat("bldg_signal_green",     0x2CE574, 0.18f, 0.05f, 1.0f, false, 0x1ED760, 2.8f));
        add(makeMat("bldg_sign_green",       0x1D6B44, 0.42f, 0.24f));
        add(makeMat("bldg_awning_burgundy",  0x7D2B2E, 0.82f, 0.03f, 1.0f, true));
        add(makeMat("bldg_awning_forest",    0x264F3B, 0.82f, 0.03f, 1.0f, true));
        add(makeMat("bldg_soil_dark",        0x3D2E22, 0.96f, 0.01f));
        add(makeMat("bldg_brass_warm",       0xC9A45C, 0.28f, 0.86f));
        add(makeMat("bldg_granite_plinth",   0x4E5154, 0.54f, 0.12f));
        add(makeMat("bldg_terrain_grass",    0x4F6B40, 0.92f, 0.01f));
        add(makeMat("bldg_terrain_rock",     0x69645C, 0.94f, 0.02f));
        add(makeMat("bldg_spline_cyan",      0x00E5FF, 0.24f, 0.04f, 0.85f, true, 0x00D4FF, 1.8f));
        add(makeMat("bldg_spline_hub",       0xFF9D00, 0.24f, 0.04f, 0.88f, true, 0xFF8800, 2.0f));

        // --- v19 Architectural Street Props (Signals, Wayfinding, 3 Bus Shelters, Halo Lamp, Signs) ---
        add(makeMat("bldg_matte_black",      0x22262C, 0.38f, 0.42f));
        add(makeMat("bldg_halo_silver",      0xD6D1C8, 0.26f, 0.60f));
        add(makeMat("bldg_halo_ring",        0xFFF9EC, 0.14f, 0.02f, 1.0f, false, 0xFFF0CC, 3.0f));
        add(makeMat("bldg_wayfind_yellow",   0xF7C616, 0.34f, 0.12f));
        add(makeMat("bldg_lens_frosted",     0xD8DCE0, 0.26f, 0.06f));
        add(makeMat("bldg_sign_blue",        0x1A52A8, 0.36f, 0.16f));
        add(makeMat("bldg_oak_pale",         0xB89B74, 0.72f, 0.03f));
        add(makeMat("bldg_sign_white",       0xF4F5F6, 0.28f, 0.06f));
        add(makeMat("bldg_signal_dim_r",     0x3E1210, 0.26f, 0.10f));
        add(makeMat("bldg_signal_dim_a",     0x3E2E0E, 0.26f, 0.10f));
        add(makeMat("bldg_signal_dim_g",     0x0E381E, 0.26f, 0.10f));

        // --- v20 Shanty / Shack Houses (T74/T76 Weathered Tin, Timber & XPBD Plastic Tarps) ---
        add(makeMat("bldg_tin_galv",         0x9A9B96, 0.48f, 0.72f, 1.0f, true));
        add(makeMat("bldg_tin_rust",         0x6D3E28, 0.78f, 0.28f, 1.0f, true));
        add(makeMat("bldg_tin_rust_dark",    0x3D2419, 0.84f, 0.24f, 1.0f, true));
        add(makeMat("bldg_tin_sienna",       0x8C4B2C, 0.74f, 0.28f, 1.0f, true));
        add(makeMat("bldg_tin_teal",         0x4B6C6B, 0.62f, 0.38f, 1.0f, true));
        add(makeMat("bldg_tin_slate",        0x636E75, 0.60f, 0.42f, 1.0f, true));
        add(makeMat("bldg_tin_olive",        0x5E6346, 0.66f, 0.32f, 1.0f, true));
        add(makeMat("bldg_tin_oxblood",      0x6E352B, 0.70f, 0.28f, 1.0f, true));
        add(makeMat("bldg_tin_ochre",        0xA68248, 0.68f, 0.24f, 1.0f, true));
        add(makeMat("bldg_tin_chalk",        0xBFB6A3, 0.64f, 0.26f, 1.0f, true));
        add(makeMat("bldg_iso_cyan",         0x1783A8, 0.48f, 0.36f, 1.0f, true));
        add(makeMat("bldg_iso_teal",         0x156170, 0.50f, 0.36f, 1.0f, true));
        add(makeMat("bldg_iso_crimson",      0xB22A24, 0.52f, 0.30f, 1.0f, true));
        add(makeMat("bldg_iso_orange",       0xC95D1E, 0.52f, 0.30f, 1.0f, true));
        add(makeMat("bldg_iso_mustard",      0xCE9A2C, 0.54f, 0.24f, 1.0f, true));
        add(makeMat("bldg_iso_mint",         0x369582, 0.48f, 0.36f, 1.0f, true));
        add(makeMat("bldg_wood_drift",       0x7A6B58, 0.88f, 0.02f));
        add(makeMat("bldg_wood_sun",         0x9E8A6E, 0.86f, 0.02f));
        add(makeMat("bldg_wood_dark",        0x4B3E31, 0.90f, 0.02f));
        add(makeMat("bldg_wood_ply",         0xB4976C, 0.84f, 0.02f));
        add(makeMat("bldg_tarp_white",       0xDDD8CB, 0.28f, 0.04f, 1.0f, true));
        add(makeMat("bldg_tarp_slate",       0x3C5466, 0.24f, 0.06f, 1.0f, true));
        add(makeMat("bldg_tarp_blue",        0x27629E, 0.26f, 0.05f, 1.0f, true));
        add(makeMat("bldg_tarp_lime",        0x79A844, 0.32f, 0.04f, 1.0f, true));
        add(makeMat("bldg_tarp_peach",       0xC89F88, 0.44f, 0.03f, 1.0f, true));
        add(makeMat("bldg_tarp_purple",      0x5C4968, 0.36f, 0.04f, 1.0f, true));
        add(makeMat("bldg_tarp_red",         0xA6352E, 0.36f, 0.04f, 1.0f, true));
        add(makeMat("bldg_sand_hardpan",     0xC7AE8A, 0.94f, 0.01f));
        add(makeMat("bldg_tire_rubber",      0x242426, 0.88f, 0.04f));
        return c;
    }();
    return kCat;
}

} // namespace frontier::bldg

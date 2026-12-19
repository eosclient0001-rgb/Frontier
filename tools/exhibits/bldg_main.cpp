// Frontier C++20 Building, Construction & Nuclear-Fracture City Exhibits CLI
// Generates 21 standalone binary glTF 2.0 (.glb) exhibits (0 bitmap textures, pure PBR)
// plus compact `.fracture.bin` rigid-body trajectory sidecars for interactive WebGL detonation.
//
// Usage: frontier_buildings <output_directory>

#include "bldg_cities.hpp"
#include "bldg_materials.hpp"

#include <cstdio>
#include <filesystem>
#include <string>
#include <vector>

using namespace frontier::bldg;
using frontier::comms::writeExhibitGlbWithCatalog;

static bool saveExhibit(const std::string& dir, const std::string& id, BuiltBuilding&& bb,
                        bool saveFrac, size_t& totTris, size_t& totBytes, size_t& totShards) {
    const std::string glbPath = dir + "/" + id + ".glb";
    size_t tris = 0, bytes = 0;
    if (!writeExhibitGlbWithCatalog(glbPath, bb.root, buildingMaterialCatalog(), &tris, &bytes)) {
        std::fprintf(stderr, "  [ERR] Failed to write %s\n", glbPath.c_str());
        return false;
    }
    size_t fBytes = 0;
    if (saveFrac && !bb.fractureSim.shards.empty()) {
        const std::string fPath = dir + "/" + id + ".fracture.bin";
        if (!bb.fractureSim.writeBinary(fPath)) {
            std::fprintf(stderr, "  [ERR] Failed to write %s\n", fPath.c_str());
            return false;
        }
        fBytes = std::filesystem::file_size(fPath);
        totShards += bb.fractureSim.shards.size();
    }
    totTris += tris;
    totBytes += bytes;
    if (fBytes > 0) {
        std::printf("  [OK] %-26s %7zu tris | %6.2f MB | %3zu shards (%5.1f KB) | %3zu rebar\n",
                    id.c_str(), tris, bytes / (1024.0 * 1024.0),
                    bb.fractureSim.shards.size(), fBytes / 1024.0, bb.rebarBars);
    } else if (bb.rebarBars > 0) {
        std::printf("  [OK] %-26s %7zu tris | %6.2f MB | %3zu rebar bars\n",
                    id.c_str(), tris, bytes / (1024.0 * 1024.0), bb.rebarBars);
    } else {
        std::printf("  [OK] %-26s %7zu tris | %6.2f MB\n",
                    id.c_str(), tris, bytes / (1024.0 * 1024.0));
    }
    return true;
}

int main(int argc, char** argv) {
    const std::string outDir = (argc > 1) ? argv[1] : "../../public/buildings";
    std::filesystem::create_directories(outDir);
    std::printf("Frontier C++20 Building & City Exhibits -> %s\n", outDir.c_str());

    size_t totTris = 0, totBytes = 0, totShards = 0;
    bool ok = true;

    // --- A. 3 Full Urban Centre City Districts ---
    ok &= saveExhibit(outDir, "city_downtown",     buildCityDowntown(),     false, totTris, totBytes, totShards);
    ok &= saveExhibit(outDir, "city_construction", buildCityConstruction(), false, totTris, totBytes, totShards);
    ok &= saveExhibit(outDir, "city_apocalypse",   buildCityApocalypse(),   false, totTris, totBytes, totShards);

    // --- B. All 12 Reference Facade Buildings (Completed, ZERO rebar, proper ground floors!) ---
    struct FacadePreset {
        const char* id;
        FacadeStyle style;
        int bx, bz, floors;
        double bw, bd, gh, fh;
        bool penthouse, roofComms, mural;
    };
    const FacadePreset presets[12] = {
        {"bldg_terracotta_fluted",  FacadeStyle::TerracottaFluted,  5, 3,  6, 3.2, 3.2, 4.4, 3.25, false, false, false},
        {"bldg_amber_stagger",      FacadeStyle::AmberStagger,      5, 3,  6, 3.3, 3.2, 4.2, 3.20, false, false, false},
        {"bldg_limestone_bronze",   FacadeStyle::LimestoneBronze,   4, 3,  5, 3.3, 3.2, 4.5, 3.30, false, false, false},
        {"bldg_curtain_terracotta", FacadeStyle::CurtainTerracotta, 6, 4, 11, 3.1, 3.1, 4.8, 3.30, false, true,  false},
        {"bldg_sawtooth_timber",    FacadeStyle::SawtoothTimber,    7, 3,  3, 3.2, 3.2, 4.3, 3.45, false, false, false},
        {"bldg_cobalt_checker",     FacadeStyle::CobaltChecker,     5, 3,  6, 3.2, 3.1, 4.0, 3.15, false, false, false},
        {"bldg_charcoal_cyan",      FacadeStyle::CharcoalCyan,      5, 3,  5, 3.3, 3.2, 4.5, 3.20, false, false, true },
        {"bldg_emerald_cantilever", FacadeStyle::EmeraldCantilever, 5, 3,  7, 3.3, 3.2, 4.6, 3.40, true,  false, false},
        {"bldg_copper_origami",     FacadeStyle::CopperOrigami,     5, 4,  8, 3.2, 3.2, 4.4, 3.25, false, true,  false},
        {"bldg_limestone_wave",     FacadeStyle::LimestoneWave,     5, 4, 10, 3.2, 3.2, 4.6, 3.40, false, false, false},
        {"bldg_white_diamond",      FacadeStyle::WhiteDiamond,      5, 4, 10, 3.2, 3.2, 4.6, 3.35, false, true,  false},
        {"bldg_origami_white",      FacadeStyle::OrigamiWhite,      5, 3,  5, 3.5, 3.2, 4.6, 3.35, false, false, false},
    };
    for (int i = 0; i < 12; ++i) {
        const auto& p = presets[i];
        BuildingSpec s;
        s.name = p.id; s.facade = p.style;
        s.baysX = p.bx; s.baysZ = p.bz; s.floors = p.floors;
        s.bayW = p.bw; s.bayD = p.bd; s.groundH = p.gh; s.floorH = p.fh;
        s.state = BuildingState::Completed;
        s.hasSetbackPenthouse = p.penthouse;
        s.hasRoofComms = p.roofComms;
        s.hasCornerMural = p.mural;
        s.detailed = true;
        s.includePlinth = true;
        s.seed = 1000 + i * 37;
        ok &= saveExhibit(outDir, p.id, generateBuilding(s, false), false, totTris, totBytes, totShards);
    }

    // --- C. 3 Construction & Scaffolding Exhibits ---
    {
        // High-rise under construction: orange shoring props, safety netting, red tower crane, placing boom, hoist (Img 1–2!)
        BuildingSpec s;
        s.name = "bldg_const_highrise"; s.facade = FacadeStyle::TerracottaFluted;
        s.baysX = 5; s.baysZ = 4; s.bayW = 3.2; s.bayD = 3.2; s.floors = 9; s.groundH = 4.3;
        s.state = BuildingState::Construction; s.progress = 0.80;
        s.hasScaffold = true; s.hasCrane = true; s.craneColor = "bldg_crane_red";
        s.craneOffset = {10.4, 0, 5.2}; s.craneYaw = -2.25;
        s.hasPumpBoom = true; s.hasHoist = true; s.detailed = true; s.seed = 2001;
        ok &= saveExhibit(outDir, "bldg_const_highrise", generateBuilding(s, false), false, totTris, totBytes, totShards);
    }
    {
        // Full galvanized facade scaffolding w/ terracotta-red toe-boards & cobalt-blue crane (Img 5!)
        BuildingSpec s;
        s.name = "bldg_const_scaffold"; s.facade = FacadeStyle::CobaltChecker;
        s.baysX = 5; s.baysZ = 3; s.bayW = 3.1; s.bayD = 3.1; s.floors = 6; s.groundH = 4.1;
        s.state = BuildingState::Construction; s.progress = 0.86;
        s.hasScaffold = true; s.scaffoldAllSides = true; s.yellowProps = true;
        s.hasCrane = true; s.craneColor = "bldg_crane_blue";
        s.craneOffset = {10.2, 0, 4.4}; s.craneYaw = -1.95;
        s.detailed = true; s.seed = 2002;
        ok &= saveExhibit(outDir, "bldg_const_scaffold", generateBuilding(s, false), false, totTris, totBytes, totShards);
    }
    ok &= saveExhibit(outDir, "bldg_construction_kit", buildConstructionKit(), false, totTris, totBytes, totShards);

    // --- D. 3 Hero Blast-Fractured Exhibits (with live `.fracture.bin` detonation replay + noisy UV sphere!) ---
    {
        // 1. Corner Blast on 9F Terracotta-Fin Curtain-Wall Tower
        BuildingSpec s;
        s.name = "bldg_ruin_corner"; s.facade = FacadeStyle::CurtainTerracotta;
        s.baysX = 5; s.baysZ = 4; s.bayW = 3.1; s.bayD = 3.1; s.floors = 9; s.groundH = 4.5;
        s.state = BuildingState::Fractured; s.detailed = false; s.maxPhysicsShards = 260; s.seed = 3001;
        NoisyBlastSphere bs;
        bs.center = {6.4, 15.2, 5.8}; bs.radius = 8.4; bs.noiseAmp = 0.28; bs.noiseFreq = 2.1; bs.seed = 3001; bs.impulse = 18.5;
        s.blasts.push_back(bs);
        ok &= saveExhibit(outDir, "bldg_ruin_corner", generateBuilding(s, true), true, totTris, totBytes, totShards);
    }
    {
        // 2. Mid-Section Core Punch on 9F White Diamond-Twist Tower (surviving crown & exposed rebar!)
        BuildingSpec s;
        s.name = "bldg_ruin_core"; s.facade = FacadeStyle::WhiteDiamond;
        s.baysX = 5; s.baysZ = 4; s.bayW = 3.1; s.bayD = 3.1; s.floors = 9; s.groundH = 4.4;
        s.state = BuildingState::Fractured; s.detailed = false; s.maxPhysicsShards = 260; s.seed = 3002;
        NoisyBlastSphere bs;
        bs.center = {0.4, 14.8, 5.6}; bs.radius = 7.6; bs.noiseAmp = 0.30; bs.noiseFreq = 2.25; bs.seed = 3002; bs.impulse = 19.5;
        s.blasts.push_back(bs);
        ok &= saveExhibit(outDir, "bldg_ruin_core", generateBuilding(s, true), true, totTris, totBytes, totShards);
    }
    {
        // 3. Dual Overlapping Blast Collapse on 7F Folded Copper Origami Office
        BuildingSpec s;
        s.name = "bldg_ruin_cascade"; s.facade = FacadeStyle::CopperOrigami;
        s.baysX = 5; s.baysZ = 4; s.bayW = 3.1; s.bayD = 3.1; s.floors = 7; s.groundH = 4.3;
        s.state = BuildingState::Fractured; s.detailed = false; s.maxPhysicsShards = 280; s.seed = 3003;
        NoisyBlastSphere b1;
        b1.center = {-5.4, 14.2, 5.0}; b1.radius = 6.8; b1.noiseAmp = 0.28; b1.seed = 3003; b1.impulse = 17.5;
        NoisyBlastSphere b2;
        b2.center = {4.8, 8.8, 5.6};   b2.radius = 6.2; b2.noiseAmp = 0.32; b2.seed = 3009; b2.impulse = 16.5;
        s.blasts.push_back(b1);
        s.blasts.push_back(b2);
        ok &= saveExhibit(outDir, "bldg_ruin_cascade", generateBuilding(s, true), true, totTris, totBytes, totShards);
    }

    // --- E. 4 v17–v19 Small-Block Spline Road, Junction & Street-Props Exhibits ---
    ok &= saveExhibit(outDir, "road_junction_block", buildRoadJunctionBlock(), false, totTris, totBytes, totShards);
    ok &= saveExhibit(outDir, "road_hillside_block", buildRoadHillsideBlock(), false, totTris, totBytes, totShards);
    ok &= saveExhibit(outDir, "road_stress_junctions", buildRoadStressJunctions(), false, totTris, totBytes, totShards);
    ok &= saveExhibit(outDir, "road_props_kit", buildRoadPropsKit(), false, totTris, totBytes, totShards);

    std::printf("TOTAL: 25 exhibits | %zu tris | %.2f MB | %zu animated physics shards (0 textures, pure PBR)\n",
                totTris, totBytes / (1024.0 * 1024.0), totShards);
    return ok ? 0 : 1;
}

// ============================================================================
// Frontier Shack Engine v20 — Standalone C++20 GLB Generator CLI
// Compiles to exhibits/build/frontier_shacks and emits 12 lean, pure-PBR
// public/buildings/shack_*.glb exhibits (0 bitmap textures, 0 Blender).
// ============================================================================

#include "shack_builders.hpp"
#include "comms_glb.hpp"
#include <cstdio>
#include <filesystem>
#include <functional>
#include <string>
#include <vector>

int main(int argc, char** argv) {
    namespace fs = std::filesystem;
    using namespace frontier::comms;
    using namespace frontier::shack;

    const fs::path outDir = (argc >= 2) ? fs::path(argv[1]) : fs::path("../../public/buildings");
    fs::create_directories(outDir);

    const auto catalog = frontier::bldg::buildingMaterialCatalog();

    struct Entry {
        const char* id;
        const char* label;
        std::function<MeshBuilder()> build;
    };

    const std::vector<Entry> entries = {
        {"shack_t74_stilt",      "T74 Bare Stilt Shack",       buildT74Stilt},
        {"shack_t75_compounds",  "T75 Stilt Compounds Trio",   buildT75Compounds},
        {"shack_t76_containers", "T76 ISO Container Tower",    buildT76Containers},
        {"shack_t76_cantilever", "T76 Cantilever & L-Gable",   buildT76Cantilever},
        {"shack_plastic_tent",   "XPBD Plastic-Tarp Tent",     buildPlasticTent},
        {"shack_tarp_stilt",     "Tarp-Draped Stilt Shanties", buildTarpStilt},
        {"shack_van_standard",   "Standard Postal Step-Van",   buildVanStandard},
        {"shack_capsule_apollo", "Salvaged Apollo Capsule",    buildCapsuleApollo},
        {"shack_watchtower",     "Stilted Salvage Watchtower", buildWatchtower},
        {"shack_bar_truck",      "Desert Bar Truck Compound",  buildBarTruck},
        {"shack_pipe_alley",     "Pipe-Bridge Scrap Alley",    buildPipeAlley},
        {"shack_components_kit", "ScrapBasin Presets & AC",    buildComponentsKit},
    };

    size_t totalTris = 0;
    size_t totalBytes = 0;
    for (const auto& e : entries) {
        ExhibitNode root;
        root.name = e.id;
        root.mesh = e.build();
        size_t tris = 0, bytes = 0;
        const fs::path path = outDir / (std::string(e.id) + ".glb");
        if (!writeExhibitGlbWithCatalog(path.string(), root, catalog, &tris, &bytes)) {
            std::fprintf(stderr, "ERROR: failed to write %s\n", path.string().c_str());
            return 1;
        }
        totalTris += tris;
        totalBytes += bytes;
        std::printf("  [ok] %-22s  %7zu tris   %6.2f KB   (%s)\n",
                    e.id, tris, static_cast<double>(bytes) / 1024.0, e.label);
    }
    std::printf("Done: %zu shack exhibits | %zu total tris | %.2f MB\n",
                entries.size(), totalTris, static_cast<double>(totalBytes) / (1024.0 * 1024.0));
    return 0;
}

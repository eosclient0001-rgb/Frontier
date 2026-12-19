// Frontier C++20 Communications & Satellite Exhibits — CLI Generator
// Builds all 8 communication towers, satellite dishes, and modular equipment exhibits
// with position-based Verlet wire simulation, emitting:
//   - <outDir>/<id>.glb        (binary glTF 2.0, zero textures, hierarchical Az/El nodes, baked wires)
//   - <outDir>/<id>.wires.json (C++-relaxed wire polylines & node anchors for live WebGL wind sway)

#include "comms_dishes.hpp"
#include "comms_glb.hpp"

#include <cstdio>
#include <filesystem>
#include <functional>
#include <string>
#include <vector>

int main(int argc, char** argv) {
    using namespace frontier::comms;
    std::string outDir = "public/exhibits";
    if (argc >= 2 && argv[1] && argv[1][0] != '\0') {
        outDir = argv[1];
    }

    std::error_code ec;
    std::filesystem::create_directories(outDir, ec);
    if (ec) {
        std::fprintf(stderr, "ERROR: cannot create output directory '%s': %s\n", outDir.c_str(), ec.message().c_str());
        return 1;
    }

    const std::vector<std::function<BuiltExhibit()>> builders = {
        buildCellMonopole,
        buildUrbanSpineMast,
        buildSurveillanceRadar,
        buildTelemetryDish,
        buildAlpineRelay,
        buildVlaRadioDish,
        buildTrenchRelay,
        buildEquipmentKit,
    };

    size_t grandTris = 0;
    size_t grandBytes = 0;
    size_t grandWires = 0;
    std::printf("Frontier C++20 Comms & Satellite Exhibits -> %s\n", outDir.c_str());
    for (const auto& fn : builders) {
        BuiltExhibit ex = fn();
        const std::string glbPath = outDir + "/" + ex.id + ".glb";
        const std::string wirePath = outDir + "/" + ex.id + ".wires.json";
        size_t tris = 0, bytes = 0;
        if (!writeExhibitGlb(glbPath, ex.root, &tris, &bytes)) {
            std::fprintf(stderr, "ERROR: failed to write %s\n", glbPath.c_str());
            return 2;
        }
        if (!ex.wires.writeJson(wirePath)) {
            std::fprintf(stderr, "ERROR: failed to write %s\n", wirePath.c_str());
            return 3;
        }
        grandTris += tris;
        grandBytes += bytes;
        grandWires += ex.wires.wireCount();
        std::printf(
            "  [OK] %-24s %7zu tris | %6.2f MB | %3zu simulated wires\n",
            ex.id.c_str(), tris, static_cast<double>(bytes) / (1024.0 * 1024.0), ex.wires.wireCount()
        );
    }
    std::printf(
        "TOTAL: %zu exhibits | %zu tris | %.2f MB | %zu wires (0 textures, pure PBR)\n",
        builders.size(), grandTris, static_cast<double>(grandBytes) / (1024.0 * 1024.0), grandWires
    );
    return 0;
}

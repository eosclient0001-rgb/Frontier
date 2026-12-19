#pragma once
// Frontier C++20 Communications & Satellite Exhibits — Self-Contained Binary glTF 2.0 (.glb) Writer
// Zero external dependencies, zero bitmap textures, strict 4-byte chunk & accessor alignment,
// exact POSITION min/max bounds, hierarchical translation nodes, and PBR optical material extensions
// (KHR_materials_ior, KHR_materials_clearcoat, KHR_materials_transmission, KHR_materials_volume).

#include "comms_math.hpp"
#include "comms_mesh.hpp"

#include <cstdio>
#include <cstring>
#include <fstream>
#include <limits>
#include <map>
#include <sstream>
#include <string>
#include <unordered_map>
#include <vector>

namespace frontier::comms {

struct MatDef {
    std::string key;
    uint32_t hex = 0xCCCCCC;
    float roughness = 0.6f;
    float metalness = 0.1f;
    uint32_t emissiveHex = 0x000000;
    float emissiveStrength = 0.0f;
    bool doubleSided = false;
    // Physical optical properties (for real beacon Fresnel glass & dish/sensor optics)
    float transmission = 0.0f;
    float ior = 1.5f;
    float thickness = 0.0f;
    float clearcoat = 0.0f;
    float clearcoatRoughness = 0.04f;
    float iridescence = 0.0f;
    float opacity = 1.0f;
};

inline const std::unordered_map<std::string, MatDef>& materialCatalog() {
    static const std::unordered_map<std::string, MatDef> kCat = {
        {"comms_radome_white",   {"comms_radome_white",   0xE4E2DA, 0.44f, 0.06f}},
        {"comms_radome_warm",    {"comms_radome_warm",    0xD7D1C2, 0.50f, 0.06f}},
        {"comms_radome_grey",    {"comms_radome_grey",    0xC4C9CE, 0.48f, 0.10f}},
        {"comms_galv_steel",     {"comms_galv_steel",     0x8B939A, 0.46f, 0.72f}},
        {"comms_galv_dark",      {"comms_galv_dark",      0x5C646B, 0.54f, 0.68f}},
        {"comms_steel_bright",   {"comms_steel_bright",   0xB5BDC4, 0.30f, 0.86f}},
        {"comms_steel_truss",    {"comms_steel_truss",    0x9DA6AE, 0.42f, 0.74f}},
        {"comms_steel_dark",     {"comms_steel_dark",     0x353B42, 0.52f, 0.62f}},
        {"comms_rru_heatsink",   {"comms_rru_heatsink",   0x2D3238, 0.48f, 0.68f}},
        {"comms_cable_black",    {"comms_cable_black",    0x16181B, 0.74f, 0.08f}},
        {"comms_cable_yellow",   {"comms_cable_yellow",   0xD8A21E, 0.48f, 0.12f}},
        {"comms_cable_orange",   {"comms_cable_orange",   0xCF5E22, 0.50f, 0.12f}},
        {"comms_dish_white",     {"comms_dish_white",     0xCFD6DC, 0.46f, 0.24f}},
        {"comms_dish_alu",       {"comms_dish_alu",       0x9EA5AB, 0.40f, 0.62f}},
        {"comms_dish_weathered", {"comms_dish_weathered", 0x7A7E80, 0.64f, 0.46f}},
        {"comms_dish_rust",      {"comms_dish_rust",      0x7C4727, 0.84f, 0.26f}},
        {"comms_dish_bunker",    {"comms_dish_bunker",    0x5A5F62, 0.70f, 0.34f}},
        {"comms_concrete",       {"comms_concrete",       0x7A7E80, 0.88f, 0.02f}},
        {"comms_concrete_dark",  {"comms_concrete_dark",  0x4A4E52, 0.92f, 0.04f}},
        {"comms_concrete_pad",   {"comms_concrete_pad",   0x62676B, 0.86f, 0.04f}},
        {"comms_bunker_armor",   {"comms_bunker_armor",   0x4E5456, 0.68f, 0.36f}},
        {"comms_pipe_rust",      {"comms_pipe_rust",      0x584C44, 0.76f, 0.44f}},
        {"comms_cabinet_beige",  {"comms_cabinet_beige",  0xC8C4B6, 0.56f, 0.18f}},
        {"comms_cabinet_grey",   {"comms_cabinet_grey",   0x959BA1, 0.52f, 0.26f}},
        {"comms_label_blue",     {"comms_label_blue",     0x235EA8, 0.42f, 0.18f}},
        {"comms_hazard_yellow",  {"comms_hazard_yellow",  0xE0AD20, 0.46f, 0.12f}},
        {"comms_copper_ground",  {"comms_copper_ground",  0xB66E3C, 0.34f, 0.86f}},
        {"comms_geodesic_panel", {"comms_geodesic_panel", 0xD8E0E6, 0.36f, 0.16f}},
        {"comms_bird_dark",      {"comms_bird_dark",      0x1A1D21, 0.78f, 0.08f}},
        // Real physical Fresnel glass beacon dome + internal LED filament
        {"comms_beacon_glass",   {"comms_beacon_glass",   0xDC2626, 0.03f, 0.08f, 0x000000, 0.0f, false, 0.68f, 1.54f, 0.06f, 1.0f, 0.02f, 0.45f}},
        {"comms_beacon_emitter", {"comms_beacon_emitter", 0xFF5A52, 0.12f, 0.05f, 0xFF2A20, 2.8f}},
        {"comms_amber_glass",    {"comms_amber_glass",    0xF59E0B, 0.03f, 0.08f, 0x000000, 0.0f, false, 0.64f, 1.54f, 0.06f, 1.0f, 0.02f, 0.35f}},
        {"comms_amber_emitter",  {"comms_amber_emitter",  0xFFCC4D, 0.12f, 0.05f, 0xFF9914, 2.4f}},
        {"comms_optic_glass",    {"comms_optic_glass",    0x2B95CC, 0.025f, 0.12f, 0x000000, 0.0f, false, 0.65f, 1.72f, 0.05f, 1.0f, 0.015f, 0.85f}},
        {"comms_led_green",      {"comms_led_green",      0x22C55E, 0.14f, 0.06f, 0x16A34A, 1.8f}},
    };
    return kCat;
}

inline bool writeExhibitGlbWithCatalog(
    const std::string& path,
    const ExhibitNode& root,
    const std::unordered_map<std::string, MatDef>& extraCat,
    size_t* outTris = nullptr,
    size_t* outBytes = nullptr
) {
    struct BV { size_t offset; size_t length; int target; };
    struct Acc { int bv; int compType; size_t count; std::string type; bool hasMinMax; float mn[3]; float mx[3]; };
    struct Prim { int posAcc; int nrmAcc; int idxAcc; int matIdx; };
    struct MeshRec { std::string name; std::vector<Prim> prims; };
    struct NodeRec { std::string name; Vec3 t; bool hasT; std::array<double, 4> r; bool hasR; int meshIdx; std::vector<int> children; };

    std::vector<uint8_t> bin;
    std::vector<BV> bvs;
    std::vector<Acc> accs;
    std::vector<MeshRec> meshes;
    std::vector<NodeRec> nodes;
    std::vector<std::string> matOrder;
    std::map<std::string, int> matMap;
    size_t totalTris = 0;

    auto pad4 = [&]() {
        while (bin.size() % 4 != 0) bin.push_back(0);
    };
    auto appendBytes = [&](const void* data, size_t len, int target) -> int {
        pad4();
        const size_t off = bin.size();
        const auto* p = static_cast<const uint8_t*>(data);
        bin.insert(bin.end(), p, p + len);
        const int id = static_cast<int>(bvs.size());
        bvs.push_back({off, len, target});
        return id;
    };
    auto getMat = [&](const std::string& key) -> int {
        auto it = matMap.find(key);
        if (it != matMap.end()) return it->second;
        const int id = static_cast<int>(matOrder.size());
        matMap[key] = id;
        matOrder.push_back(key);
        return id;
    };

    auto visit = [&](auto&& self, const ExhibitNode& en) -> int {
        int meshIdx = -1;
        if (!en.mesh.empty()) {
            MeshRec mr;
            mr.name = en.name;
            for (const auto& [mKey, bk] : en.mesh.buckets()) {
                if (bk.indices.empty()) continue;
                const size_t vCount = bk.positions.size() / 3;
                float mn[3] = {
                    std::numeric_limits<float>::max(),
                    std::numeric_limits<float>::max(),
                    std::numeric_limits<float>::max(),
                };
                float mx[3] = {
                    std::numeric_limits<float>::lowest(),
                    std::numeric_limits<float>::lowest(),
                    std::numeric_limits<float>::lowest(),
                };
                for (size_t i = 0; i < vCount; ++i) {
                    for (int k = 0; k < 3; ++k) {
                        const float v = bk.positions[i * 3 + k];
                        if (v < mn[k]) mn[k] = v;
                        if (v > mx[k]) mx[k] = v;
                    }
                }
                const int bvPos = appendBytes(bk.positions.data(), bk.positions.size() * sizeof(float), 34962);
                const int bvNrm = appendBytes(bk.normals.data(), bk.normals.size() * sizeof(float), 34962);
                const int posAcc = static_cast<int>(accs.size());
                accs.push_back({bvPos, 5126, vCount, "VEC3", true, {mn[0], mn[1], mn[2]}, {mx[0], mx[1], mx[2]}});
                const int nrmAcc = static_cast<int>(accs.size());
                accs.push_back({bvNrm, 5126, vCount, "VEC3", false, {0,0,0}, {0,0,0}});

                int idxAcc = -1;
                if (vCount <= 65534) {
                    std::vector<uint16_t> idx16(bk.indices.size());
                    for (size_t i = 0; i < bk.indices.size(); ++i) idx16[i] = static_cast<uint16_t>(bk.indices[i]);
                    const int bvIdx = appendBytes(idx16.data(), idx16.size() * sizeof(uint16_t), 34963);
                    idxAcc = static_cast<int>(accs.size());
                    accs.push_back({bvIdx, 5123, idx16.size(), "SCALAR", false, {0,0,0}, {0,0,0}});
                } else {
                    const int bvIdx = appendBytes(bk.indices.data(), bk.indices.size() * sizeof(uint32_t), 34963);
                    idxAcc = static_cast<int>(accs.size());
                    accs.push_back({bvIdx, 5125, bk.indices.size(), "SCALAR", false, {0,0,0}, {0,0,0}});
                }
                mr.prims.push_back({posAcc, nrmAcc, idxAcc, getMat(mKey)});
                totalTris += bk.indices.size() / 3;
            }
            if (!mr.prims.empty()) {
                meshIdx = static_cast<int>(meshes.size());
                meshes.push_back(std::move(mr));
            }
        }
        const int myId = static_cast<int>(nodes.size());
        const bool hasT = (std::abs(en.translation.x) > 1e-7 || std::abs(en.translation.y) > 1e-7 || std::abs(en.translation.z) > 1e-7);
        const bool hasR = (std::abs(en.rotation[0]) > 1e-7 || std::abs(en.rotation[1]) > 1e-7 || std::abs(en.rotation[2]) > 1e-7 || std::abs(en.rotation[3] - 1.0) > 1e-7);
        nodes.push_back({en.name, en.translation, hasT, en.rotation, hasR, meshIdx, {}});
        for (const auto& ch : en.children) {
            const int cid = self(self, ch);
            nodes[myId].children.push_back(cid);
        }
        return myId;
    };
    const int rootIdx = visit(visit, root);
    pad4();

    // Detect which PBR extensions are used
    const auto& cat = materialCatalog();
    auto lookupMat = [&](const std::string& k) -> const MatDef* {
        auto e = extraCat.find(k);
        if (e != extraCat.end()) return &e->second;
        auto c = cat.find(k);
        if (c != cat.end()) return &c->second;
        return nullptr;
    };
    bool useIor = false, useClearcoat = false, useTrans = false, useVol = false, useIrid = false, useEmissiveStr = false;
    for (const auto& k : matOrder) {
        const MatDef* mdp = lookupMat(k);
        if (!mdp) continue;
        const auto& md = *mdp;
        if (md.transmission > 0.0f) { useTrans = true; if (md.thickness > 0.0f) useVol = true; }
        if (std::abs(md.ior - 1.5f) > 1e-4f) useIor = true;
        if (md.clearcoat > 0.0f) useClearcoat = true;
        if (md.iridescence > 0.0f) useIrid = true;
        if (md.emissiveStrength > 1.0f) useEmissiveStr = true;
    }

    auto fmtF = [](double v) -> std::string {
        char b[64];
        std::snprintf(b, sizeof(b), "%.6g", std::isfinite(v) ? v : 0.0);
        return b;
    };

    std::ostringstream js;
    js << "{\"asset\":{\"version\":\"2.0\",\"generator\":\"Frontier C++20 Comms Exhibits Generator\"}";
    std::vector<std::string> exts;
    if (useIor) exts.push_back("KHR_materials_ior");
    if (useClearcoat) exts.push_back("KHR_materials_clearcoat");
    if (useTrans) exts.push_back("KHR_materials_transmission");
    if (useVol) exts.push_back("KHR_materials_volume");
    if (useIrid) exts.push_back("KHR_materials_iridescence");
    if (useEmissiveStr) exts.push_back("KHR_materials_emissive_strength");
    if (!exts.empty()) {
        js << ",\"extensionsUsed\":[";
        for (size_t i = 0; i < exts.size(); ++i) js << (i ? "," : "") << "\"" << exts[i] << "\"";
        js << "]";
    }
    js << ",\"scene\":0,\"scenes\":[{\"name\":\"" << root.name << "\",\"nodes\":[" << rootIdx << "]}]";

    js << ",\"nodes\":[";
    for (size_t i = 0; i < nodes.size(); ++i) {
        const auto& n = nodes[i];
        js << (i ? "," : "") << "{\"name\":\"" << n.name << "\"";
        if (n.hasT) js << ",\"translation\":[" << fmtF(n.t.x) << "," << fmtF(n.t.y) << "," << fmtF(n.t.z) << "]";
        if (n.hasR) js << ",\"rotation\":[" << fmtF(n.r[0]) << "," << fmtF(n.r[1]) << "," << fmtF(n.r[2]) << "," << fmtF(n.r[3]) << "]";
        if (n.meshIdx >= 0) js << ",\"mesh\":" << n.meshIdx;
        if (!n.children.empty()) {
            js << ",\"children\":[";
            for (size_t c = 0; c < n.children.size(); ++c) js << (c ? "," : "") << n.children[c];
            js << "]";
        }
        js << "}";
    }
    js << "]";

    js << ",\"materials\":[";
    for (size_t i = 0; i < matOrder.size(); ++i) {
        const auto& k = matOrder[i];
        const MatDef* mdp = lookupMat(k);
        MatDef md = mdp ? *mdp : MatDef{k, 0xCCCCCC, 0.6f, 0.1f};
        const auto rgb = hexToLinearRgb(md.hex);
        const float alpha = (md.transmission > 0.0f) ? 1.0f : std::max(0.0f, std::min(1.0f, md.opacity));
        js << (i ? "," : "") << "{\"name\":\"" << md.key << "\",\"pbrMetallicRoughness\":{"
           << "\"baseColorFactor\":[" << fmtF(rgb[0]) << "," << fmtF(rgb[1]) << "," << fmtF(rgb[2]) << "," << fmtF(alpha) << "],"
           << "\"metallicFactor\":" << fmtF(md.metalness) << ",\"roughnessFactor\":" << fmtF(md.roughness) << "}";
        if (alpha < 0.999f) js << ",\"alphaMode\":\"BLEND\"";
        if (md.doubleSided) js << ",\"doubleSided\":true";
        if (md.emissiveStrength > 0.0f) {
            const auto ergb = hexToLinearRgb(md.emissiveHex);
            js << ",\"emissiveFactor\":[" << fmtF(ergb[0]) << "," << fmtF(ergb[1]) << "," << fmtF(ergb[2]) << "]";
        }
        std::vector<std::string> mexts;
        if (std::abs(md.ior - 1.5f) > 1e-4f) mexts.push_back("\"KHR_materials_ior\":{\"ior\":" + fmtF(md.ior) + "}");
        if (md.clearcoat > 0.0f) mexts.push_back("\"KHR_materials_clearcoat\":{\"clearcoatFactor\":" + fmtF(md.clearcoat) + ",\"clearcoatRoughnessFactor\":" + fmtF(md.clearcoatRoughness) + "}");
        if (md.transmission > 0.0f) mexts.push_back("\"KHR_materials_transmission\":{\"transmissionFactor\":" + fmtF(md.transmission) + "}");
        if (md.transmission > 0.0f && md.thickness > 0.0f) {
            mexts.push_back("\"KHR_materials_volume\":{\"thicknessFactor\":" + fmtF(md.thickness) + ",\"attenuationDistance\":0.28,\"attenuationColor\":[" + fmtF(rgb[0]) + "," + fmtF(rgb[1]) + "," + fmtF(rgb[2]) + "]}");
        }
        if (md.iridescence > 0.0f) mexts.push_back("\"KHR_materials_iridescence\":{\"iridescenceFactor\":" + fmtF(md.iridescence) + ",\"iridescenceIor\":1.65,\"iridescenceThicknessMaximum\":480}");
        if (md.emissiveStrength > 1.0f) mexts.push_back("\"KHR_materials_emissive_strength\":{\"emissiveStrength\":" + fmtF(md.emissiveStrength) + "}");
        if (!mexts.empty()) {
            js << ",\"extensions\":{";
            for (size_t e = 0; e < mexts.size(); ++e) js << (e ? "," : "") << mexts[e];
            js << "}";
        }
        js << "}";
    }
    js << "]";

    js << ",\"meshes\":[";
    for (size_t i = 0; i < meshes.size(); ++i) {
        const auto& m = meshes[i];
        js << (i ? "," : "") << "{\"name\":\"" << m.name << "\",\"primitives\":[";
        for (size_t p = 0; p < m.prims.size(); ++p) {
            const auto& pr = m.prims[p];
            js << (p ? "," : "") << "{\"attributes\":{\"POSITION\":" << pr.posAcc << ",\"NORMAL\":" << pr.nrmAcc
               << "},\"indices\":" << pr.idxAcc << ",\"material\":" << pr.matIdx << "}";
        }
        js << "]}";
    }
    js << "]";

    js << ",\"accessors\":[";
    for (size_t i = 0; i < accs.size(); ++i) {
        const auto& a = accs[i];
        js << (i ? "," : "") << "{\"bufferView\":" << a.bv << ",\"componentType\":" << a.compType
           << ",\"count\":" << a.count << ",\"type\":\"" << a.type << "\"";
        if (a.hasMinMax) {
            js << ",\"min\":[" << fmtF(a.mn[0]) << "," << fmtF(a.mn[1]) << "," << fmtF(a.mn[2])
               << "],\"max\":[" << fmtF(a.mx[0]) << "," << fmtF(a.mx[1]) << "," << fmtF(a.mx[2]) << "]";
        }
        js << "}";
    }
    js << "]";

    js << ",\"bufferViews\":[";
    for (size_t i = 0; i < bvs.size(); ++i) {
        const auto& b = bvs[i];
        js << (i ? "," : "") << "{\"buffer\":0,\"byteOffset\":" << b.offset
           << ",\"byteLength\":" << b.length << ",\"target\":" << b.target << "}";
    }
    js << "]";

    js << ",\"buffers\":[{\"byteLength\":" << bin.size() << "}]}";

    std::string jsonStr = js.str();
    while (jsonStr.size() % 4 != 0) jsonStr.push_back(' ');

    const uint32_t jLen = static_cast<uint32_t>(jsonStr.size());
    const uint32_t bLen = static_cast<uint32_t>(bin.size());
    const uint32_t totalLen = 12u + 8u + jLen + 8u + bLen;

    std::ofstream out(path, std::ios::binary);
    if (!out) return false;
    auto u32 = [&](uint32_t v) { out.write(reinterpret_cast<const char*>(&v), 4); };
    out.write("glTF", 4);
    u32(2u);
    u32(totalLen);
    u32(jLen);
    u32(0x4E4F534Au); // JSON
    out.write(jsonStr.data(), jLen);
    u32(bLen);
    u32(0x004E4942u); // BIN
    if (!bin.empty()) out.write(reinterpret_cast<const char*>(bin.data()), bLen);

    if (outTris) *outTris = totalTris;
    if (outBytes) *outBytes = totalLen;
    return out.good();
}

inline bool writeExhibitGlb(const std::string& path, const ExhibitNode& root, size_t* outTris = nullptr, size_t* outBytes = nullptr) {
    static const std::unordered_map<std::string, MatDef> kEmpty;
    return writeExhibitGlbWithCatalog(path, root, kEmpty, outTris, outBytes);
}

} // namespace frontier::comms

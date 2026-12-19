#pragma once
// Frontier C++20 Parametric Building Generator
// Builds realistic urban buildings with:
//   - Proper ground floors (recessed glazed storefronts/lobbies, double entry doors, canopies,
//     granite steps, bollards, rear loading roller doors, warm-lit 3D lobby interiors)
//   - Cast-in-place RC structural frame (subdivided fracture-ready slabs, square columns,
//     central elevator/stair shear-wall core, interior floor slabs & partition walls)
//   - All 12 reference architectural facades
//   - Rooftop mechanicals (parapets, elevator overrun, HVAC chillers, duct manifolds, optional
//     setback penthouse on Emerald Cantilever)
//   - STRICT REBAR RULE: zero rebar when Completed; protruding rebar starter cages on active
//     Construction tops; plastically bent rebar ONLY along fractured concrete cut faces!

#include "bldg_construction.hpp"
#include "bldg_facades.hpp"
#include "bldg_physics.hpp"

#include <algorithm>
#include <cmath>
#include <string>
#include <vector>

namespace frontier::bldg {

enum class BuildingState : uint8_t {
    Completed = 0,
    Construction = 1,
    Fractured = 2,
};

struct BuildingSpec {
    std::string name = "Building";
    FacadeStyle facade = FacadeStyle::CurtainTerracotta;
    int baysX = 5;
    int baysZ = 4;
    double bayW = 3.2;
    double bayD = 3.2;
    int floors = 8;          // total stories including ground floor (y=0..groundH is floor 0)
    double groundH = 4.4;
    double floorH = 3.25;
    double slabT = 0.28;
    double colW = 0.56;
    BuildingState state = BuildingState::Completed;
    double progress = 0.72;  // for Construction: fraction of facade/floors completed
    bool hasScaffold = true;
    bool scaffoldAllSides = false;
    bool hasCrane = false;
    std::string craneColor = "bldg_crane_yellow";
    Vec3 craneOffset{10.5, 0, 5.5};
    double craneYaw = 0.55;
    bool hasPumpBoom = false;
    bool hasHoist = false;
    bool yellowProps = false; // orange by default (Img 1), yellow option (Img 3)
    bool detailed = true;     // false on secondary city buildings for lean GLB size
    bool includePlinth = true;
    bool hasSetbackPenthouse = false;
    bool hasRoofComms = false;
    bool hasCornerMural = false; // crisp 3D geometric tile mural (Img 12!)
    bool emitBlastSphereViz = true;
    double foundationDepth = 0.0; // > 0 on inclined/hillside lots: extrudes dressed-granite stem wall down to -foundationDepth
    size_t maxPhysicsShards = 320;
    Vec3 worldPos{0, 0, 0};
    double yawRad = 0.0;
    uint64_t seed = 42;
    std::vector<NoisyBlastSphere> blasts; // in building-local coords (or world if transformed externally)
};

struct BuiltBuilding {
    ExhibitNode root;
    FractureSimulation fractureSim;
    size_t rebarBars = 0;
    size_t cutCount = 0;
    size_t detachedCount = 0;
    double totalHeight = 0.0;
    double width = 0.0;
    double depth = 0.0;
};

// Crisp 3D geometric color-blocked wall mural (pure beveled boxes, ZERO textures — Img 12!)
inline void emitGeometricMural(BldgWriter& w, double mw, double mh, double cx, double cy, double cz) {
    static constexpr const char* kCols[] = {
        "bldg_mural_purple", "bldg_cyan_reveal", "bldg_mural_teal",
        "bldg_mural_coral", "bldg_precast_white", "bldg_blue_cobalt"
    };
    w.box("bldg_frame_dark", mw, mh, 0.14, cx, cy, cz);
    const int nx = 8, ny = 5;
    const double dx = (mw - 0.16) / nx;
    const double dy = (mh - 0.16) / ny;
    for (int ix = 0; ix < nx; ++ix) {
        for (int iy = 0; iy < ny; ++iy) {
            const uint64_t h = hash3(ix, iy, 1212, 991);
            const char* col = kCols[h % 6];
            const double depth = 0.03 + (h % 3) * 0.018;
            const double tx = cx - (mw - 0.16) * 0.5 + (ix + 0.5) * dx;
            const double ty = cy - (mh - 0.16) * 0.5 + (iy + 0.5) * dy;
            w.trim(col, dx * 0.88, dy * 0.88, depth, tx, ty, cz + 0.075 + depth * 0.5);
        }
    }
}

// Distinct architectural street-level podium archetypes matched to the 12 reference facades
enum class PodiumStyle : uint8_t {
    MonumentalLobby = 0, // CurtainTerracotta, WhiteDiamond, LimestoneWave: brass-inlaid piers, revolving door, tie-rod glass marquee
    RetailMarquee = 1,   // TerracottaFluted, AmberStagger, LimestoneBronze, CobaltChecker: stone bulkhead, sloped awnings, blade signs
    GalleryColonnade = 2,// OrigamiWhite, EmeraldCantilever: deep recessed arcade, coffered timber soffit, sculptural piers
    CivicPavilion = 3,   // SawtoothTimber: stepped travertine terrace, wide timber marquee, planter troughs
    UrbanIndustrial = 4, // CharcoalCyan, CopperOrigami: steel grid transom, I-beam lintel cornice, industrial sconces
};

inline PodiumStyle podiumStyleFor(FacadeStyle f) {
    switch (f) {
        case FacadeStyle::CurtainTerracotta:
        case FacadeStyle::WhiteDiamond:
        case FacadeStyle::LimestoneWave:     return PodiumStyle::MonumentalLobby;
        case FacadeStyle::OrigamiWhite:
        case FacadeStyle::EmeraldCantilever: return PodiumStyle::GalleryColonnade;
        case FacadeStyle::SawtoothTimber:    return PodiumStyle::CivicPavilion;
        case FacadeStyle::CharcoalCyan:
        case FacadeStyle::CopperOrigami:     return PodiumStyle::UrbanIndustrial;
        default:                             return PodiumStyle::RetailMarquee;
    }
}

inline const char* awningMaterialFor(FacadeStyle f, int bay) {
    switch (f) {
        case FacadeStyle::TerracottaFluted: return (bay % 2 == 0) ? "bldg_awning_forest" : "bldg_wall_charcoal";
        case FacadeStyle::AmberStagger:     return (bay % 2 == 0) ? "bldg_awning_burgundy" : "bldg_awning_forest";
        case FacadeStyle::LimestoneBronze:  return "bldg_bronze_dark";
        case FacadeStyle::CobaltChecker:    return (bay % 2 == 0) ? "bldg_blue_cobalt" : "bldg_wall_charcoal";
        default:                            return "bldg_wall_charcoal";
    }
}

// Sculpted architectural planter box w/ dark soil & multi-cluster ornamental greenery
inline void addPodiumPlanter(MeshBuilder& mb, double x, double y, double z, double w, double d,
                             double h, const char* boxMat, const char* trimMat, uint64_t seed) {
    mb.addBoxI(boxMat, w, h, d, x, y + h * 0.5, z);
    mb.addBoxI(trimMat, w + 0.08, 0.07, d + 0.08, x, y + h - 0.02, z);
    mb.addBoxI("bldg_soil_dark", w - 0.14, 0.06, d - 0.14, x, y + h - 0.01, z);
    const int n = std::max(2, static_cast<int>(std::round(w * 2.1)));
    for (int i = 0; i < n; ++i) {
        const double u = (n == 1) ? 0.0 : lerp(-w * 0.34, w * 0.34, static_cast<double>(i) / (n - 1));
        const double r = 0.24 + ((seed + i * 17) % 3) * 0.055;
        const double oz = (((seed + i * 31) % 3) - 1) * std::min(0.10, d * 0.14);
        const char* fMat = ((seed + i) % 3 == 0) ? "bldg_foliage_autumn" : "bldg_foliage_green";
        mb.pushTranslate(x + u, y + h + r * 0.62, z + oz);
        mb.addGeodesicDome(fMat, r, 0);
        mb.pop();
    }
}

// Architectural up/down wall sconce mounted on a front/side pier (faces +Z)
inline void addWallSconce(MeshBuilder& mb, double x, double y, double z, const char* bodyMat) {
    mb.addBoxI("bldg_frame_dark", 0.12, 0.34, 0.04, x, y, z + 0.02);
    mb.addBoxI(bodyMat, 0.14, 0.28, 0.14, x, y, z + 0.10);
    mb.addBoxI("bldg_light_warm", 0.11, 0.04, 0.10, x, y + 0.15, z + 0.10);
    mb.addBoxI("bldg_light_warm", 0.11, 0.04, 0.10, x, y - 0.15, z + 0.10);
}

// Sloped ribbed architectural storefront fabric awning w/ side skirts & steel brackets (faces +Z)
inline void addStorefrontAwning(MeshBuilder& mb, double cx, double yTop, double zWall,
                                double width, double proj, double drop, const char* fabricMat) {
    const double hw = width * 0.5;
    const double yFront = yTop - drop;
    const double zFront = zWall + proj;
    // Main sloped awning canopy skin + subtle alternating raised ribs
    mb.addHexI(fabricMat,
               {-hw + cx, yTop - 0.05, zWall}, {hw + cx, yTop - 0.05, zWall},
               { hw + cx, yFront, zFront},     {-hw + cx, yFront, zFront},
               {-hw + cx, yTop, zWall},        {hw + cx, yTop, zWall},
               { hw + cx, yFront + 0.04, zFront}, {-hw + cx, yFront + 0.04, zFront});
    // Vertical scalloped/straight front valance skirt + crisp contrast bottom hem
    mb.addBoxI(fabricMat, width, 0.19, 0.035, cx, yFront - 0.08, zFront);
    mb.addBoxI("bldg_precast_white", width + 0.02, 0.03, 0.042, cx, yFront - 0.17, zFront);
    // Triangular closed fabric side gussets
    for (double sx : {-1.0, 1.0}) {
        const double x = cx + sx * (hw - 0.015);
        mb.addBar4("bldg_frame_dark", {x, yFront - 0.04, zWall}, {x, yFront + 0.01, zFront}, 0.016, true);
        mb.addBar4("bldg_frame_dark", {x, yTop - 0.02, zWall}, {x, yFront - 0.04, zWall}, 0.016, true);
        mb.addBar4("bldg_frame_dark", {x, yTop, zWall}, {x, yFront + 0.02, zFront}, 0.018, true);
        if (sx > 0) mb.addPolyFan(fabricMat, {{x, yTop, zWall}, {x, yFront, zFront}, {x, yFront, zWall}});
        else        mb.addPolyFan(fabricMat, {{x, yTop, zWall}, {x, yFront, zWall}, {x, yFront, zFront}});
    }
    // Top aluminum mounting cassette bar
    mb.addBoxI("bldg_frame_dark", width + 0.04, 0.08, 0.08, cx, yTop + 0.02, zWall + 0.04);
}

// 3-wing circular glass revolving-door drum for MonumentalLobby entrances
inline void addRevolvingDoor(MeshBuilder& mb, double cx, double yBot, double cz, double r, double h, const char* trimMat) {
    // Upper cylindrical canopy drum + recessed brass fascia & bottom threshold ring
    mb.addCylinder(trimMat, r + 0.06, r + 0.06, 0.22, 16, cx, yBot + h - 0.11, cz);
    mb.addCylinder("bldg_frame_dark", r + 0.09, r + 0.09, 0.06, 16, cx, yBot + h - 0.22, cz);
    mb.addCylinder("bldg_frame_dark", r + 0.05, r + 0.05, 0.05, 16, cx, yBot + 0.025, cz);
    mb.addCylinder("bldg_light_warm", r * 0.72, r * 0.72, 0.04, 12, cx, yBot + h - 0.24, cz);
    // Curved left/right glass drum side walls (4 mullions each) + central spindle
    mb.addCylinder(trimMat, 0.065, 0.065, h - 0.22, 8, cx, yBot + (h - 0.22) * 0.5, cz);
    for (int side = -1; side <= 1; side += 2) {
        const double a0 = (side > 0) ? -0.68 : (kPi - 0.68);
        const double a1 = (side > 0) ?  0.68 : (kPi + 0.68);
        for (int k = 0; k < 4; ++k) {
            const double t0 = a0 + (a1 - a0) * (k / 4.0);
            const double t1 = a0 + (a1 - a0) * ((k + 1) / 4.0);
            const Vec3 p0{cx + std::cos(t0) * r, yBot + 0.05, cz + std::sin(t0) * r};
            const Vec3 p1{cx + std::cos(t1) * r, yBot + 0.05, cz + std::sin(t1) * r};
            const Vec3 q1{p1.x, yBot + h - 0.22, p1.z};
            const Vec3 q0{p0.x, yBot + h - 0.22, p0.z};
            mb.addQuad4("bldg_glass_lobby", p0, p1, q1, q0);
            if (k == 0 || k == 2) mb.addBar4(trimMat, p0, q0, 0.024);
        }
        mb.addBar4(trimMat, {cx + std::cos(a1) * r, yBot + 0.05, cz + std::sin(a1) * r},
                            {cx + std::cos(a1) * r, yBot + h - 0.22, cz + std::sin(a1) * r}, 0.024);
    }
    // 3 revolving glass wings radiating from the central spindle
    for (int k = 0; k < 3; ++k) {
        const double ang = 0.42 + k * (kTwoPi / 3.0);
        mb.pushTRS({cx, yBot, cz}, {0, ang, 0});
        mb.addBoxI("bldg_glass_lobby", r - 0.08, h - 0.36, 0.03, (r - 0.08) * 0.5 + 0.04, (h - 0.28) * 0.5 + 0.05, 0);
        mb.addBoxI(trimMat, r - 0.06, 0.06, 0.05, r * 0.5, 0.14, 0);
        mb.addBoxI(trimMat, 0.58, 0.035, 0.07, r * 0.56, 1.05, 0); // push bar
        mb.pop();
    }
}

// Galvanized U-hoop urban bike rack & recessed cast-iron curb drain grate for standalone plinths
inline void addBikeRack(MeshBuilder& mb, double x, double y, double z, int hoops = 3) {
    mb.addBoxI("bldg_cast_iron", hoops * 0.62 + 0.25, 0.03, 0.72, x, y + 0.015, z);
    for (int i = 0; i < hoops; ++i) {
        const double hx = x - (hoops - 1) * 0.31 + i * 0.62;
        mb.addBar4("bldg_scaffold_galv", {hx, y, z - 0.26}, {hx, y + 0.74, z - 0.26}, 0.022, true);
        mb.addBar4("bldg_scaffold_galv", {hx, y, z + 0.26}, {hx, y + 0.74, z + 0.26}, 0.022, true);
        mb.addBar4("bldg_scaffold_galv", {hx, y + 0.74, z - 0.26}, {hx, y + 0.74, z + 0.26}, 0.022, true);
    }
}

inline void addPlinthGullyGrate(MeshBuilder& mb, double x, double y, double z) {
    // True recessed hollow gully pit + cast-iron frame + 6 spaced open grate bars (fitted inside split gutter gap!)
    const double hl = 0.34, hw = 0.19, fw = 0.036, pd = 0.42;
    const double il = hl - fw, iw = hw - fw;
    // Inward-facing dark concrete chamber walls + sump floor + shallow wet sheen
    mb.addQuad4("bldg_concrete_dark", {x - il, y, z - iw}, {x - il, y - pd, z - iw}, {x + il, y - pd, z - iw}, {x + il, y, z - iw});
    mb.addQuad4("bldg_concrete_dark", {x + il, y, z + iw}, {x + il, y - pd, z + iw}, {x - il, y - pd, z + iw}, {x - il, y, z + iw});
    mb.addQuad4("bldg_concrete_dark", {x + il, y, z - iw}, {x + il, y - pd, z - iw}, {x + il, y - pd, z + iw}, {x + il, y, z + iw});
    mb.addQuad4("bldg_concrete_dark", {x - il, y, z + iw}, {x - il, y - pd, z + iw}, {x - il, y - pd, z - iw}, {x - il, y, z - iw});
    mb.addQuad4("bldg_concrete_charred", {x - il, y - pd, z + iw}, {x + il, y - pd, z + iw}, {x + il, y - pd, z - iw}, {x - il, y - pd, z - iw});
    mb.addQuad4("bldg_puddle_wet", {x - il + 0.01, y - pd + 0.05, z + iw - 0.01}, {x + il - 0.01, y - pd + 0.05, z + iw - 0.01},
                {x + il - 0.01, y - pd + 0.05, z - iw + 0.01}, {x - il + 0.01, y - pd + 0.05, z - iw + 0.01});
    // 4-sided flush cast-iron rebate frame
    mb.addBoxI("bldg_cast_iron", hl * 2 + 0.06, 0.036, fw + 0.03, x, y - 0.010, z - hw);
    mb.addBoxI("bldg_cast_iron", hl * 2 + 0.06, 0.036, fw + 0.03, x, y - 0.010, z + hw);
    mb.addBoxI("bldg_cast_iron", fw + 0.03, 0.036, hw * 2 - fw, x - hl, y - 0.010, z);
    mb.addBoxI("bldg_cast_iron", fw + 0.03, 0.036, hw * 2 - fw, x + hl, y - 0.010, z);
    // Spaced cast-iron grate bars with genuine open-air slots above the dark pit
    for (int i = 0; i < 6; ++i) {
        const double bx = lerp(x - il + 0.048, x + il - 0.048, i / 5.0);
        mb.addBoxI("bldg_cast_iron", 0.028, 0.022, iw * 2.0, bx, y - 0.010, z);
    }
    mb.addBoxI("bldg_cast_iron", il * 2.0, 0.020, 0.024, x, y - 0.011, z);
}

inline BuiltBuilding generateBuilding(const BuildingSpec& spec, bool recordKeyframes = true) {
    BuiltBuilding out;
    out.root.name = "Exhibit_" + spec.name;
    const double W = spec.baysX * spec.bayW;
    const double D = spec.baysZ * spec.bayD;
    out.width = W;
    out.depth = D;
    const double upperFloors = std::max(1, spec.floors - 1);
    const double topY = spec.groundH + upperFloors * spec.floorH;
    out.totalHeight = topY + (spec.hasSetbackPenthouse ? spec.floorH * 1.15 : 2.6);

    const bool isConst = (spec.state == BuildingState::Construction);
    const bool isFrac = (spec.state == BuildingState::Fractured && !spec.blasts.empty());

    // Construction phasing thresholds (floor index 0 = ground, 1..floors-1 = upper)
    const int builtFloors = isConst
        ? std::max(3, static_cast<int>(std::round(spec.floors * clamp(spec.progress, 0.40, 0.96))))
        : spec.floors;
    const int cladTopFloor = isConst ? std::max(0, builtFloors - 4) : (spec.floors - 1);
    const int infillTopFloor = isConst ? std::max(cladTopFloor, builtFloors - 3) : (spec.floors - 1);

    ExhibitNode statNode{"Static", {}, {}, {}, {0, 0, 0, 1}};
    std::vector<SolidBlock> solids;
    BldgWriter w;
    if (isFrac) {
        w.solids = &solids;
        w.fractureDetails = spec.detailed;
    } else {
        w.direct = &statNode.mesh;
        w.fractureDetails = spec.detailed;
    }

    auto floorY = [&](int f) -> double {
        return (f == 0) ? 0.0 : (spec.groundH + (f - 1) * spec.floorH);
    };

    // 1. Optional raised TILED sidewalk plinth + segmented granite curbstones + gutter pan around standalone building
    if (spec.includePlinth) {
        MeshBuilder& pm = statNode.mesh;
        const double pw = W + (spec.hasCrane ? 16.0 : 7.0), pd = D + (spec.hasCrane ? 14.0 : 7.2);
        const double hpw = pw * 0.5, hpd = pd * 0.5;
        // Dark mortar sub-slab so thin tile grout lines read cleanly (zero textures!)
        pm.addBoxI("bldg_paver_border", pw, 0.20, pd, 0, -0.10, 0);
        // Running-bond multi-tone granite paving flagstones on top surface (skip interior under footprint)
        const double tw = 1.18, td = 1.18, gap = 0.032;
        const double hbw = W * 0.5 + 0.06, hbd = D * 0.5 + 0.06;
        const int nx = std::max(4, static_cast<int>(std::floor((pw - 0.56) / tw)));
        const int nz = std::max(4, static_cast<int>(std::floor((pd - 0.56) / td)));
        const double dx = (pw - 0.56) / nx, dz = (pd - 0.56) / nz;
        static constexpr const char* kPavers[3] = {"bldg_paver_a", "bldg_paver_b", "bldg_paver_c"};
        for (int ix = 0; ix < nx; ++ix) {
            for (int iz = 0; iz < nz; ++iz) {
                const double x0 = -hpw + 0.28 + ix * dx + gap * 0.5;
                const double x1 = -hpw + 0.28 + (ix + 1) * dx - gap * 0.5;
                const double z0 = -hpd + 0.28 + iz * dz + gap * 0.5;
                const double z1 = -hpd + 0.28 + (iz + 1) * dz - gap * 0.5;
                if (x0 > -hbw && x1 < hbw && z0 > -hbd && z1 < hbd) continue;
                const char* tMat = (ix == 0 || ix == nx - 1 || iz == 0 || iz == nz - 1)
                    ? "bldg_curb_light"
                    : kPavers[(hash3(ix, iz, 77, spec.seed) % 3)];
                pm.addQuad4(tMat, {x0, 0.008, z1}, {x1, 0.008, z1}, {x1, 0.008, z0}, {x0, 0.008, z0});
            }
        }
        // Segmented alternating granite curbstones wrapping all 4 edges of the plinth
        const double curbL = 1.12;
        auto emitCurbEdge = [&](double len, const Vec3& start, const Vec3& dir) {
            const int nc = std::max(4, static_cast<int>(std::round(len / curbL)));
            const double step = len / nc;
            const Vec3 perp{-dir.z, 0, dir.x};
            for (int i = 0; i < nc; ++i) {
                const Vec3 c = start + dir * ((i + 0.5) * step);
                const char* cm = (i % 2 == 0) ? "bldg_curb_light" : "bldg_curb_dark";
                const double hl = step * 0.482, hwC = 0.11;
                const Vec3 d = dir * hl, p = perp * hwC;
                pm.addHexI(cm,
                           c - d - p + Vec3{0, -0.22, 0}, c + d - p + Vec3{0, -0.22, 0},
                           c + d + p + Vec3{0, -0.22, 0}, c - d + p + Vec3{0, -0.22, 0},
                           c - d - p + Vec3{0,  0.015, 0}, c + d - p + Vec3{0,  0.015, 0},
                           c + d + p * 0.82 + Vec3{0, -0.005, 0}, c - d + p * 0.82 + Vec3{0, -0.005, 0});
            }
        };
        emitCurbEdge(pw, {-hpw, 0,  hpd + 0.11}, { 1, 0,  0});
        emitCurbEdge(pw, { hpw, 0, -hpd - 0.11}, {-1, 0,  0});
        emitCurbEdge(pd, { hpw + 0.11, 0,  hpd}, { 0, 0, -1});
        emitCurbEdge(pd, {-hpw - 0.11, 0, -hpd}, { 0, 0,  1});
        // Front concrete gutter pan split cleanly around the 2 recessed gully grates + slim asphalt kerb apron
        if (!isConst) {
            const double gxL = -hpw - 0.22, gxR = hpw + 0.22;
            const double drL = -W * 0.36, drR = W * 0.36, dhl = 0.34;
            const double gz = hpd + 0.45;
            auto gSpan = [&](double a, double b) {
                if (b > a + 0.02) pm.addBoxI("bldg_gutter_conc", b - a, 0.04, 0.46, 0.5 * (a + b), -0.20, gz);
            };
            gSpan(gxL, drL - dhl);
            gSpan(drL + dhl, drR - dhl);
            gSpan(drR + dhl, gxR);
            pm.addBoxI("bldg_asphalt", pw + 0.44, 0.03, 0.72, 0, -0.21, hpd + 1.04);
            addPlinthGullyGrate(pm, drL, -0.18, gz);
            addPlinthGullyGrate(pm, drR, -0.18, gz);
            // Architectural lit bollards along front curb leaving a wide welcoming entrance gap + bike rack
            const int nb = std::max(5, spec.baysX + 2);
            const double entryX = -W * 0.5 + (spec.baysX / 2 + 0.5) * spec.bayW;
            const double bikeX = -W * 0.36;
            for (int i = 0; i < nb; ++i) {
                const double bx = lerp(-W * 0.48, W * 0.48, static_cast<double>(i) / (nb - 1));
                if (std::abs(bx - entryX) < spec.bayW * 0.82) continue;
                if (spec.detailed && !isFrac && std::abs(bx - bikeX) < 1.32) continue;
                pm.addCylinder("bldg_cast_iron", 0.09, 0.11, 0.10, 6, bx, 0.05, D * 0.5 + 2.75);
                pm.addCylinder("bldg_frame_dark", 0.068, 0.072, 0.72, 6, bx, 0.44, D * 0.5 + 2.75);
                if (spec.detailed && !isFrac) {
                    pm.addCylinder("bldg_light_warm", 0.062, 0.062, 0.08, 6, bx, 0.72, D * 0.5 + 2.75);
                    pm.addCylinder("bldg_frame_dark", 0.072, 0.072, 0.04, 6, bx, 0.78, D * 0.5 + 2.75);
                }
            }
            if (spec.detailed && !isFrac) {
                addBikeRack(pm, -W * 0.36, 0.01, D * 0.5 + 2.05, 3);
            }
        }
    }

    // 1b. Optional deep dressed-granite retaining foundation stem wall (for buildings placed on inclined hills!)
    if (spec.foundationDepth > 0.05) {
        MeshBuilder& fm = statNode.mesh;
        const double fd = spec.foundationDepth;
        fm.addBoxI("bldg_granite_plinth", W + 0.48, fd, D + 0.48, 0, -fd * 0.5, 0);
        fm.addBoxI("bldg_concrete_dark", W + 0.62, 0.24, D + 0.62, 0, -0.10, 0);
        for (double ry = -1.2; ry > -fd + 0.3; ry -= 1.2) {
            fm.addBoxI("bldg_concrete_dark", W + 0.56, 0.08, D + 0.56, 0, ry, 0);
        }
    }

    // 2. Cast-in-place RC Structural Frame (subdivided bay-by-bay when fracturing for exact cuts!)
    const int slabSubX = isFrac ? std::max(2, spec.baysX) : 1;
    const int slabSubZ = isFrac ? std::max(2, spec.baysZ) : 1;
    for (int f = 0; f <= builtFloors; ++f) {
        const double y = floorY(f);
        const double t = (f == 0) ? 0.36 : spec.slabT;
        const double cy = (f == 0) ? (t * 0.5) : (y - t * 0.5);
        const std::string smat = (f == 0) ? "bldg_interior_floor" : (isConst && f >= builtFloors - 1 ? "bldg_concrete_raw" : "bldg_concrete_slab");
        const double dx = W / slabSubX;
        const double dz = D / slabSubZ;
        for (int ix = 0; ix < slabSubX; ++ix) {
            for (int iz = 0; iz < slabSubZ; ++iz) {
                const double sx = -W * 0.5 + (ix + 0.5) * dx;
                const double sz = -D * 0.5 + (iz + 0.5) * dz;
                w.box(smat, dx + 0.01, t, dz + 0.01, sx, cy, sz, true, isFrac, RebarAxis::SlabXZ);
            }
        }
    }

    // RC Columns on perimeter & interior structural grid
    const int colStepX = 1;
    const int colStepZ = 1;
    const int cSegY = isFrac ? 2 : 1;
    for (int f = 0; f < builtFloors; ++f) {
        const double y0 = floorY(f);
        const double fh = (f == 0) ? spec.groundH : spec.floorH;
        const double cw = (f == 0) ? (spec.colW * 1.18) : spec.colW;
        for (int ix = 0; ix <= spec.baysX; ix += colStepX) {
            const double x = -W * 0.5 + ix * spec.bayW;
            const double cx = clamp(x, -W * 0.5 + cw * 0.52, W * 0.5 - cw * 0.52);
            for (int iz = 0; iz <= spec.baysZ; iz += colStepZ) {
                const bool perim = (ix == 0 || ix == spec.baysX || iz == 0 || iz == spec.baysZ);
                if (!perim && ((ix % 2 != 0) || (iz % 2 != 0))) continue;
                const double z = -D * 0.5 + iz * spec.bayD;
                const double cz = clamp(z, -D * 0.5 + cw * 0.52, D * 0.5 - cw * 0.52);
                const std::string cmat = perim && !isConst && f == 0 ? podiumMaterialFor(spec.facade) : "bldg_concrete_raw";
                for (int sy = 0; sy < cSegY; ++sy) {
                    const double sh = fh / cSegY;
                    w.box(cmat, cw, sh, cw, cx, y0 + (sy + 0.5) * sh, cz, true, isFrac, RebarAxis::Y, false, "bldg_concrete_broken", "", 4);
                }
            }
        }
    }

    // Central RC Elevator / Stair Shear-Wall Core (visible inside open construction floors & blown-out apocalypse ruins!)
    const double coreW = clamp(W * 0.28, 2.8, 5.6);
    const double coreD = clamp(D * 0.28, 2.4, 4.8);
    const double coreT = 0.34;
    const int coreFloors = isConst ? builtFloors : spec.floors;
    for (int f = 0; f < coreFloors; ++f) {
        const double y0 = floorY(f);
        const double fh = (f == 0) ? spec.groundH : spec.floorH;
        const double cy = y0 + fh * 0.5;
        // Back (-Z) and side (+X/-X) shear walls; front (+Z) has elevator/stair door opening
        w.box("bldg_concrete_dark", coreW, fh, coreT, 0, cy, -coreD * 0.5, true, isFrac, RebarAxis::X, false, "bldg_concrete_broken", "", 4);
        w.box("bldg_concrete_dark", coreT, fh, coreD, -coreW * 0.5, cy, 0, true, isFrac, RebarAxis::Z, false, "bldg_concrete_broken", "", 4);
        w.box("bldg_concrete_dark", coreT, fh, coreD,  coreW * 0.5, cy, 0, true, isFrac, RebarAxis::Z, false, "bldg_concrete_broken", "", 4);
        const double doorW = coreW * 0.38;
        const double sw = (coreW - doorW) * 0.5;
        w.box("bldg_concrete_dark", sw, fh, coreT, -coreW * 0.5 + sw * 0.5, cy, coreD * 0.5, true, isFrac, RebarAxis::X);
        w.box("bldg_concrete_dark", sw, fh, coreT,  coreW * 0.5 - sw * 0.5, cy, coreD * 0.5, true, isFrac, RebarAxis::X);
        // Subtle interior warm ceiling light strip + partition wall on completed/fractured upper floors
        if (f <= cladTopFloor && spec.detailed && !isConst) {
            if (f == 0) {
                // Proper warm-lit lobby interior ceiling strip + reception desk!
                w.trim("bldg_light_warm", W * 0.62, 0.08, 0.36, 0, spec.groundH - spec.slabT - 0.05, D * 0.5 - 1.35);
                w.trim("bldg_light_warm", W * 0.42, 0.08, 0.28, 0, spec.groundH - spec.slabT - 0.05, 0.4);
                w.box("bldg_walnut_louver", clamp(W * 0.26, 2.2, 4.4), 1.08, 0.78, 0, 0.88, coreD * 0.5 + 1.45);
                w.box("bldg_interior_wall", coreW * 0.68, 2.1, 0.14, 0, 1.45, coreD * 0.5 + 0.22);
            } else if (!isFrac && ((f + static_cast<int>(spec.seed)) % 2 == 0)) {
                w.trim("bldg_light_warm", W * 0.38, 0.06, 0.22, ((f % 3) - 1) * W * 0.14, y0 + fh - spec.slabT - 0.04, D * 0.5 - 1.65);
            }
        }
    }

    // 3. Redesigned Architectural Ground Floor Podium Envelope (5 distinct archetypes!)
    const bool buildGroundEnvelope = !isConst || (spec.progress >= 0.56);
    if (buildGroundEnvelope) {
        const char* podMat = podiumMaterialFor(spec.facade);
        const PodiumStyle pStyle = podiumStyleFor(spec.facade);
        const bool isMon = (pStyle == PodiumStyle::MonumentalLobby);
        const bool isRet = (pStyle == PodiumStyle::RetailMarquee);
        const bool isGal = (pStyle == PodiumStyle::GalleryColonnade);
        const bool isCiv = (pStyle == PodiumStyle::CivicPavilion);
        const bool isInd = (pStyle == PodiumStyle::UrbanIndustrial);
        const char* accentTrim = (isMon || isGal) ? "bldg_brass_warm"
                               : (isCiv) ? "bldg_timber_warm"
                               : (spec.facade == FacadeStyle::CopperOrigami) ? "bldg_copper_rose"
                               : (spec.facade == FacadeStyle::CharcoalCyan) ? "bldg_cyan_reveal"
                               : "bldg_bronze_anodized";
        const char* baseStone = (isMon || isInd) ? "bldg_granite_plinth"
                              : (isGal || isCiv) ? "bldg_travertine"
                              : "bldg_granite_plinth";
        const char* soffitMat = (isGal || isCiv) ? "bldg_timber_warm"
                              : (isMon) ? "bldg_bronze_dark"
                              : "bldg_wall_charcoal";
        const double gh = spec.groundH;
        const double fasciaH = (spec.facade == FacadeStyle::OrigamiWhite) ? 0.88 : (isMon ? 0.82 : 0.74);
        const double openH = gh - fasciaH - 0.34;
        const double openY = 0.34 + openH * 0.5;
        const double recessZ = isGal ? 0.78 : (isCiv ? 0.56 : 0.28);
        const bool emitRich = spec.detailed && !isFrac && !isConst;
        MeshBuilder& dm = statNode.mesh;

        // Stepped multi-profile architectural podium entablature / cornice fascia around all 4 faces
        const double fY = gh - fasciaH * 0.5;
        w.box(podMat, W + 0.44, fasciaH, 0.50, 0, fY,  D * 0.5 + 0.10);
        w.box(podMat, W + 0.44, fasciaH, 0.50, 0, fY, -D * 0.5 - 0.10);
        w.box(podMat, 0.50, fasciaH, D + 0.44,  W * 0.5 + 0.10, fY, 0);
        w.box(podMat, 0.50, fasciaH, D + 0.44, -W * 0.5 - 0.10, fY, 0);
        // Projecting upper drip-edge cornice molding + slim metallic reveal inlay strip!
        w.box(isInd ? "bldg_frame_dark" : baseStone, W + 0.68, 0.14, 0.62, 0, gh - 0.05,  D * 0.5 + 0.14);
        w.box(isInd ? "bldg_frame_dark" : baseStone, W + 0.68, 0.14, 0.62, 0, gh - 0.05, -D * 0.5 - 0.14);
        w.box(isInd ? "bldg_frame_dark" : baseStone, 0.62, 0.14, D + 0.68,  W * 0.5 + 0.14, gh - 0.05, 0);
        w.box(isInd ? "bldg_frame_dark" : baseStone, 0.62, 0.14, D + 0.68, -W * 0.5 - 0.14, gh - 0.05, 0);
        w.trim(accentTrim, W + 0.52, 0.06, 0.54, 0, gh - fasciaH + 0.06, D * 0.5 + 0.12);
        w.trim(accentTrim, 0.54, 0.06, D + 0.52,  W * 0.5 + 0.12, gh - fasciaH + 0.06, 0);
        w.trim(accentTrim, 0.54, 0.06, D + 0.52, -W * 0.5 - 0.12, gh - fasciaH + 0.06, 0);

        // Dressed granite base plinth water-table + fluted/channeled pilaster claddings on every front pier!
        const int entryBay = spec.baysX / 2;
        for (int ix = 0; ix <= spec.baysX; ++ix) {
            const double px = clamp(-W * 0.5 + ix * spec.bayW, -W * 0.5 + 0.36, W * 0.5 - 0.36);
            const double pwP = (ix == 0 || ix == spec.baysX) ? 0.86 : 0.78;
            // Thick dressed-stone plinth boot at base of pier
            w.box(baseStone, pwP + 0.12, 0.68, 0.56, px, 0.34, D * 0.5 + 0.12);
            w.trim(accentTrim, pwP + 0.16, 0.05, 0.60, px, 0.69, D * 0.5 + 0.12);
            // Projecting fluted/stepped pilaster shaft framing the pier
            const double shH = openH - 0.36;
            w.box(podMat, pwP, shH, 0.44, px, 0.70 + shH * 0.5, D * 0.5 + 0.08);
            // Capital collar beneath entablature fascia
            w.box(baseStone, pwP + 0.10, 0.18, 0.52, px, gh - fasciaH - 0.09, D * 0.5 + 0.10);
            if (!isFrac && !isConst) {
                // Vertical inlaid metallic accent flute on center of pier + warm up/down sconce
                dm.addBoxI(accentTrim, 0.05, shH - 0.18, 0.04, px, 0.70 + shH * 0.5, D * 0.5 + 0.31);
                addWallSconce(dm, px, 2.38, D * 0.5 + 0.30, accentTrim);
                // Side return stone plinth boots on outer corners
                if (ix == 0 || ix == spec.baysX) {
                    const double sgn = (ix == 0) ? -1.0 : 1.0;
                    dm.addBoxI(baseStone, 0.24, 0.68, 0.88, sgn * (W * 0.5 + 0.12), 0.34, D * 0.5 - 0.08);
                    dm.addBoxI(podMat, 0.18, shH, 0.76, sgn * (W * 0.5 + 0.09), 0.70 + shH * 0.5, D * 0.5 - 0.08);
                }
            }
        }
        // Brass Siamese FDC fire-department standpipe on far-right front pier
        if (emitRich) {
            const double fx = W * 0.5 - 0.36, fz = D * 0.5 + 0.36;
            dm.addBoxI("bldg_cast_iron", 0.28, 0.28, 0.05, fx, 0.92, fz);
            dm.pushTRS({fx, 0.92, fz + 0.12}, {kPi * 0.5, 0, 0});
            dm.addCylinder("bldg_brass_warm", 0.048, 0.048, 0.20, 6, 0, 0, 0);
            dm.addCylinder("bldg_brass_warm", 0.045, 0.045, 0.14, 6, -0.09, 0.08, 0);
            dm.addCylinder("bldg_brass_warm", 0.045, 0.045, 0.14, 6,  0.09, 0.08, 0);
            dm.pop();
        }

        // GalleryColonnade / CivicPavilion: continuous coffered warm-timber soffit ceiling + downlight pucks!
        if ((isGal || isCiv) && !isFrac) {
            dm.addBoxI(soffitMat, W - 0.2, 0.12, recessZ + 0.35, 0, gh - fasciaH - 0.06, D * 0.5 - recessZ * 0.5 + 0.08);
        }

        // Rich 3D interior backdrop & ceiling coffers/pendants (visible through translucent ground glass!)
        if (emitRich) {
            for (int b = 0; b < spec.baysX; ++b) {
                const double bx = -W * 0.5 + (b + 0.5) * spec.bayW;
                // Hanging warm pendant globe/cylinder light fixtures behind each bay
                dm.addBar4("bldg_frame_dark", {bx, gh - 0.34, D * 0.5 - 1.35}, {bx, gh - 1.12, D * 0.5 - 1.35}, 0.015);
                dm.addCylinder("bldg_frame_dark", 0.14, 0.18, 0.22, 8, bx, gh - 1.20, D * 0.5 - 1.35);
                dm.addCylinder("bldg_light_warm", 0.14, 0.14, 0.08, 8, bx, gh - 1.32, D * 0.5 - 1.35);
                // Retail display plinths / low café counters in side bays
                if (b != entryBay) {
                    dm.addBoxI("bldg_interior_wall", spec.bayW * 0.58, 0.82, 0.56, bx, 0.76, D * 0.5 - 1.05);
                    dm.addBoxI("bldg_timber_warm", spec.bayW * 0.62, 0.06, 0.62, bx, 1.19, D * 0.5 - 1.05);
                    dm.addBoxI(accentTrim, 0.42, 0.52, 0.32, bx - 0.35, 1.48, D * 0.5 - 1.05);
                    dm.addBoxI("bldg_precast_white", 0.32, 0.72, 0.28, bx + 0.32, 1.58, D * 0.5 - 1.05);
                }
            }
            // Slatted wood concierge feature wall directly behind the lobby reception desk
            const double deskX = -W * 0.5 + (entryBay + 0.5) * spec.bayW;
            dm.addBoxI("bldg_granite_plinth", 2.6, 1.06, 0.72, deskX, 0.88, D * 0.5 - 2.35);
            dm.addBoxI("bldg_light_warm", 2.4, 0.06, 0.06, deskX, 0.42, D * 0.5 - 1.98);
            for (int s = -6; s <= 6; ++s) {
                dm.addBoxI("bldg_walnut_louver", 0.08, openH - 0.4, 0.10, deskX + s * 0.19, openY, D * 0.5 - 3.05);
            }
        }

        // Front (+Z) Storefront Bays & Grand Recessed Signature Entrance Portal
        for (int b = 0; b < spec.baysX; ++b) {
            const double bx = -W * 0.5 + (b + 0.5) * spec.bayW;
            const double ww = spec.bayW - 0.76;
            // Optional 3D geometric colorful mural wall on right storefront bay (Img 12!)
            if (spec.hasCornerMural && b == spec.baysX - 1 && !isFrac) {
                emitGeometricMural(w, ww + 0.18, openH + 0.08, bx, openY, D * 0.5 + 0.02);
                continue;
            }
            if (b == entryBay) {
                const double vestZ = D * 0.5 - (isMon ? 1.15 : 0.92);
                // Thickened architectural bronze/stone portal surround architrave framing the recessed vestibule
                w.box(accentTrim, ww + 0.24, 0.22, 0.36, bx, gh - fasciaH - 0.12, D * 0.5 + 0.18);
                w.box(accentTrim, 0.16, openH, 0.36, bx - ww * 0.5 - 0.04, openY, D * 0.5 + 0.16);
                w.box(accentTrim, 0.16, openH, 0.36, bx + ww * 0.5 + 0.04, openY, D * 0.5 + 0.16);
                // Vestibule side glazed/clad return cheeks + warm coffered vestibule soffit
                w.box(podMat, 0.12, openH, (D * 0.5 - vestZ), bx - ww * 0.5, openY, (D * 0.5 + vestZ) * 0.5);
                w.box(podMat, 0.12, openH, (D * 0.5 - vestZ), bx + ww * 0.5, openY, (D * 0.5 + vestZ) * 0.5);
                if (!isFrac) {
                    dm.addBoxI(soffitMat, ww, 0.12, (D * 0.5 - vestZ) + 0.2, bx, gh - fasciaH - 0.18, (D * 0.5 + vestZ) * 0.5);
                    dm.addBoxI("bldg_light_warm", ww * 0.65, 0.04, 0.22, bx, gh - fasciaH - 0.25, (D * 0.5 + vestZ) * 0.5);
                    // Dark recessed walk-off entrance mat inside vestibule
                    dm.addBoxI("bldg_interior_dark", ww * 0.86, 0.03, (D * 0.5 - vestZ) + 0.1, bx, 0.355, (D * 0.5 + vestZ) * 0.5);
                }
                // Clerestory glazed transom across the top of the portal
                const double doorH = std::min(2.52, openH * 0.78);
                if (openH - doorH > 0.25) {
                    emitWindowUnit(w, bx, 0.34 + doorH + (openH - doorH) * 0.5, vestZ, ww, openH - doorH, "bldg_glass_lobby", false, false, false, isMon ? "bldg_brass_warm" : "bldg_frame_dark");
                }
                // Signature 3-wing revolving door on MonumentalLobby; thick framed double doors + sidelights otherwise
                if (isMon && emitRich && ww >= 2.25) {
                    const double revR = std::min(1.06, ww * 0.42);
                    addRevolvingDoor(dm, bx, 0.34, vestZ + revR * 0.55, revR, doorH, "bldg_brass_warm");
                    const double sideW = (ww - revR * 2.04) * 0.5;
                    if (sideW > 0.12) {
                        dm.addBoxI("bldg_glass_lobby", sideW, doorH, 0.04, bx - revR - sideW * 0.5, 0.34 + doorH * 0.5, vestZ);
                        dm.addBoxI("bldg_glass_lobby", sideW, doorH, 0.04, bx + revR + sideW * 0.5, 0.34 + doorH * 0.5, vestZ);
                    }
                } else {
                    const char* dFrame = isGal ? "bldg_brass_warm" : "bldg_frame_dark";
                    emitWindowUnit(w, bx, 0.34 + doorH * 0.5, vestZ, ww, doorH, "bldg_glass_lobby", false, false, false, dFrame);
                    const double dw = std::min(1.05, ww * 0.36);
                    w.trim(dFrame, 0.09, doorH, 0.14, bx - dw, 0.34 + doorH * 0.5, vestZ + 0.03);
                    w.trim(dFrame, 0.09, doorH, 0.14, bx + dw, 0.34 + doorH * 0.5, vestZ + 0.03);
                    w.trim(dFrame, 0.06, doorH, 0.14, bx, 0.34 + doorH * 0.5, vestZ + 0.03);
                    // Deep brushed-metal kickplates + tall tubular push-pull door handles + intercom panel
                    w.trim(dFrame, dw * 2.0, 0.24, 0.09, bx, 0.34 + 0.12, vestZ + 0.04);
                    w.trim(accentTrim, 0.04, 1.05, 0.10, bx - 0.11, 1.44, vestZ + 0.10);
                    w.trim(accentTrim, 0.04, 1.05, 0.10, bx + 0.11, 1.44, vestZ + 0.10);
                    if (emitRich) {
                        dm.addBoxI("bldg_cast_iron", 0.16, 0.32, 0.06, bx + ww * 0.5 - 0.10, 1.38, D * 0.5 + 0.08);
                        dm.addBoxI("bldg_light_cool", 0.10, 0.08, 0.02, bx + ww * 0.5 - 0.10, 1.46, D * 0.5 + 0.115);
                    }
                }
                // Multi-tiered cantilevered entrance marquee canopy w/ tie-rod hangers, ribs & warm downlight pucks!
                const double canW = spec.bayW * (isCiv ? 1.55 : 1.34);
                const double canD = isMon ? 2.05 : (isCiv ? 2.15 : 1.72);
                const double canY = gh - fasciaH - 0.06;
                w.box("bldg_frame_dark", canW, 0.20, canD, bx, canY, D * 0.5 + canD * 0.5 + 0.14);
                w.trim(accentTrim, canW + 0.06, 0.06, 0.06, bx, canY - 0.08, D * 0.5 + canD + 0.14);
                if (!isFrac) {
                    // Ribbed coffered underside soffit + 3 recessed warm LED downlight pucks
                    dm.addBoxI(soffitMat, canW - 0.22, 0.05, canD - 0.22, bx, canY - 0.11, D * 0.5 + canD * 0.5 + 0.14);
                    for (int k = -1; k <= 1; ++k) {
                        dm.addCylinder("bldg_light_warm", 0.12, 0.12, 0.03, 8, bx + k * canW * 0.28, canY - 0.135, D * 0.5 + canD * 0.55 + 0.14);
                    }
                    // Glazed skylight roof panels + steel purlin ribs on MonumentalLobby/UrbanIndustrial canopies
                    if (isMon || isInd) {
                        dm.addBoxI("bldg_glass_balustrade", canW - 0.26, 0.04, canD - 0.26, bx, canY + 0.11, D * 0.5 + canD * 0.5 + 0.14);
                        for (int k = -2; k <= 2; ++k) {
                            dm.addBoxI("bldg_frame_dark", 0.06, 0.09, canD - 0.08, bx + k * canW * 0.21, canY + 0.12, D * 0.5 + canD * 0.5 + 0.14);
                        }
                    }
                    // Twin diagonal brushed-steel tension tie-rod hangers + wall clevis lugs
                    const double rodZ = D * 0.5 + canD * 0.80 + 0.14;
                    for (double sx : {-1.0, 1.0}) {
                        const double rx = bx + sx * (canW * 0.39);
                        dm.addBar4("bldg_frame_alu", {rx, canY + 0.10, rodZ}, {rx, gh + 0.15, D * 0.5 + 0.28}, 0.022, true);
                        dm.addBoxI(accentTrim, 0.14, 0.14, 0.14, rx, gh + 0.15, D * 0.5 + 0.32);
                        dm.addBoxI(accentTrim, 0.12, 0.12, 0.12, rx, canY + 0.12, rodZ);
                    }
                    // Backlit geometric horizontal lightbox signage emblem above canopy on fascia!
                    dm.addBoxI("bldg_frame_dark", canW * 0.64, 0.32, 0.12, bx, fY + 0.02, D * 0.5 + 0.38);
                    dm.addBoxI("bldg_light_warm", canW * 0.42, 0.08, 0.04, bx, fY + 0.06, D * 0.5 + 0.45);
                    dm.addBoxI(accentTrim, canW * 0.22, 0.05, 0.04, bx, fY - 0.05, D * 0.5 + 0.45);
                }
                // Wide 2-tier dressed-granite entrance landing steps + ADA accessible sloped side ramp w/ handrail!
                w.box(baseStone, spec.bayW * 1.18, 0.18, 0.92, bx, 0.25, D * 0.5 + 0.04);
                w.box("bldg_curb_light", spec.bayW * 1.32, 0.17, 1.38, bx, 0.085, D * 0.5 + 0.26);
                if (!isFrac && !isConst && spec.baysX >= 4) {
                    const double rX0 = bx + spec.bayW * 0.66, rX1 = rX0 + 1.55;
                    const double rZ0 = D * 0.5 + 0.42, rZ1 = D * 0.5 + 0.96;
                    dm.addHexI("bldg_curb_light",
                               {rX0, 0.0, rZ0}, {rX1, 0.0, rZ0}, {rX1, 0.0, rZ1}, {rX0, 0.0, rZ1},
                               {rX0, 0.33, rZ0}, {rX1, 0.02, rZ0}, {rX1, 0.02, rZ1}, {rX0, 0.33, rZ1});
                    dm.addBar4("bldg_frame_alu", {rX0, 1.16, rZ1}, {rX1, 0.88, rZ1}, 0.020, true);
                    dm.addBar4("bldg_frame_alu", {rX0, 0.33, rZ1}, {rX0, 1.16, rZ1}, 0.020, true);
                    dm.addBar4("bldg_frame_alu", {rX1, 0.02, rZ1}, {rX1, 0.88, rZ1}, 0.020, true);
                }
                // Flanking concrete & brass street planters with lush greenery (offset clear of ADA ramp when present)
                if (emitRich) {
                    addPodiumPlanter(dm, bx - spec.bayW * 0.58, 0.01, D * 0.5 + 1.05, 0.72, 0.72, 0.62, baseStone, accentTrim, spec.seed + 11);
                    const double rpX = (!isFrac && !isConst && spec.baysX >= 4) ? (bx + spec.bayW * 0.66 + 1.98) : (bx + spec.bayW * 0.58);
                    const double rpZ = (!isFrac && !isConst && spec.baysX >= 4) ? (D * 0.5 + 0.76) : (D * 0.5 + 1.05);
                    addPodiumPlanter(dm, rpX, 0.01, rpZ, 0.72, 0.72, 0.62, baseStone, accentTrim, spec.seed + 29);
                }
            } else {
                // Detailed architectural storefront bay: stone bulkhead dado + beveled sill + transom glazing + awning/sign
                const double bulkH = (isGal || isMon) ? 0.34 : 0.62;
                const double sillY = 0.34 + bulkH;
                const double gz = D * 0.5 - recessZ;
                const double gH = openH - bulkH;
                const char* fMat = isMon ? "bldg_frame_dark" : (isGal ? "bldg_bronze_dark" : "bldg_frame_dark");
                // Dressed-stone bulkhead dado wall w/ recessed dark kick reveal & projecting beveled granite sill
                w.box(baseStone, ww + 0.04, bulkH, 0.34, bx, 0.34 + bulkH * 0.5, gz + 0.08);
                w.trim("bldg_frame_dark", ww + 0.06, 0.09, 0.36, bx, 0.385, gz + 0.08);
                w.box("bldg_curb_light", ww + 0.12, 0.09, 0.44, bx, sillY + 0.02, gz + 0.12);
                // Main display shopfront glazing + slim transom bar + intermediate vertical mullions
                const double transH = std::min(0.68, gH * 0.24);
                const double mainH = gH - transH;
                emitWindowUnit(w, bx, sillY + 0.06 + mainH * 0.5, gz, ww, mainH, "bldg_glass_lobby", (b % 2 == 0), isInd, false, fMat);
                if (transH > 0.22) {
                    emitWindowUnit(w, bx, sillY + 0.06 + mainH + transH * 0.5, gz, ww, transH, "bldg_glass_curtain", false, false, false, fMat);
                    w.trim(fMat, ww, 0.10, 0.20, bx, sillY + 0.06 + mainH, gz + 0.02);
                    // Operable vertical aluminum clerestory louver mullions on industrial/limestone styles
                    if ((isInd || spec.facade == FacadeStyle::LimestoneBronze) && !isFrac) {
                        for (int l = -2; l <= 2; ++l) {
                            dm.addBoxI(accentTrim, 0.04, transH - 0.08, 0.12, bx + l * (ww * 0.19), sillY + 0.06 + mainH + transH * 0.5, gz + 0.08);
                        }
                    }
                }
                // Sloped ribbed fabric awning + projecting backlit blade sign on RetailMarquee bays!
                if (isRet && !isFrac && !isConst) {
                    addStorefrontAwning(dm, bx, sillY + 0.06 + mainH + 0.06, D * 0.5 + 0.28,
                                        ww + 0.08, 1.18, 0.62, awningMaterialFor(spec.facade, b));
                    if (b == 1 || (spec.baysX >= 5 && b == spec.baysX - 2)) {
                        // Slim perpendicular projecting blade sign bracket on adjacent pier
                        const double sx = bx + ww * 0.5 + 0.06;
                        dm.addBar4("bldg_frame_dark", {sx, 3.05, D * 0.5 + 0.28}, {sx, 3.05, D * 0.5 + 0.92}, 0.022, true);
                        dm.addBoxI("bldg_frame_dark", 0.08, 0.48, 0.56, sx, 2.78, D * 0.5 + 0.64);
                        dm.addBoxI("bldg_light_warm", 0.10, 0.22, 0.34, sx, 2.82, D * 0.5 + 0.64);
                    }
                }
                // Low wide planter trough along CivicPavilion / GalleryColonnade outer storefront bays
                if ((isCiv || isGal) && emitRich && (b == 0 || b == spec.baysX - 1)) {
                    addPodiumPlanter(dm, bx, 0.01, D * 0.5 + 0.72, ww * 0.86, 0.58, 0.56, baseStone, accentTrim, spec.seed + b * 41);
                }
                // Sidewalk subtle recess reveal soffit above storefront glazing
                if (!isFrac) {
                    dm.addBoxI(soffitMat, ww, 0.10, recessZ + 0.28, bx, gh - fasciaH - 0.05, (D * 0.5 + gz) * 0.5 + 0.10);
                }
            }
        }

        // Rear (-Z) ground floor: dressed-stone base + sectional slatted loading roller shutter w/ bollards + steel fire-exit door
        for (int b = 0; b < spec.baysX; ++b) {
            const double bx = -W * 0.5 + (b + 0.5) * spec.bayW;
            const double ww = spec.bayW - 0.76;
            if (b == spec.baysX / 2) {
                const double shH = openH * 0.86;
                w.box("bldg_hvac_grey", ww * 0.92, shH, 0.14, bx, 0.34 + shH * 0.5, -D * 0.5 + 0.18);
                w.box("bldg_frame_dark", ww + 0.12, 0.34, 0.36, bx, 0.34 + shH + 0.16, -D * 0.5 - 0.04); // shutter hood drum
                if (!isFrac) {
                    for (int s = 1; s <= 7; ++s) {
                        dm.addBoxI("bldg_frame_dark", ww * 0.90, 0.025, 0.17, bx, 0.34 + shH * (s / 8.0), -D * 0.5 + 0.17);
                    }
                    // Yellow safety bumper bollards flanking loading bay
                    for (double sx : {-1.0, 1.0}) {
                        dm.addCylinder("bldg_road_yellow", 0.085, 0.095, 0.92, 8, bx + sx * (ww * 0.5 + 0.16), 0.46, -D * 0.5 - 0.42);
                        dm.addCylinder("bldg_frame_dark", 0.090, 0.090, 0.14, 8, bx + sx * (ww * 0.5 + 0.16), 0.78, -D * 0.5 - 0.42);
                    }
                    dm.addBoxI("bldg_light_warm", 0.32, 0.12, 0.14, bx, 0.34 + shH + 0.42, -D * 0.5 - 0.24);
                }
            } else if (b == 0 && !isFrac) {
                // Recessed steel fire-exit / service door w/ overhead rain hood & landing
                w.box(podMat, ww, openH, 0.24, bx, openY, -D * 0.5 + 0.06);
                w.box(baseStone, ww + 0.08, 0.62, 0.30, bx, 0.31, -D * 0.5 - 0.02);
                dm.addBoxI("bldg_frame_dark", 1.18, 2.24, 0.14, bx, 1.46, -D * 0.5 - 0.06);
                dm.addBoxI("bldg_hvac_grey", 1.02, 2.12, 0.10, bx, 1.42, -D * 0.5 - 0.09);
                dm.addBoxI("bldg_frame_alu", 0.72, 0.05, 0.06, bx, 1.24, -D * 0.5 - 0.16);
                dm.addBoxI("bldg_frame_dark", 1.48, 0.10, 0.68, bx, 2.66, -D * 0.5 - 0.38);
                dm.addBoxI("bldg_light_cool", 0.24, 0.06, 0.12, bx, 2.60, -D * 0.5 - 0.40);
            } else {
                w.box(podMat, ww, openH, 0.24, bx, openY, -D * 0.5 + 0.06);
                w.box(baseStone, ww + 0.08, 0.62, 0.30, bx, 0.31, -D * 0.5 - 0.02);
            }
        }

        // Left/Right (+X/-X) ground floor: wrapped corner glazed storefronts (w/ bulkhead & sill) + ribbed louver utility bays!
        // NOTE: Keep `w.pushTRS` and `dm.pushTRS` strictly disjoint because `w.direct` aliases `dm` (nesting would double-transform `w.*`!).
        for (double sx : {-1.0, 1.0}) {
            const double syaw = sx > 0 ? kPi * 0.5 : -kPi * 0.5;
            const double bulkH = (isGal || isMon) ? 0.34 : 0.62;
            w.pushTRS({sx * W * 0.5, 0, 0}, {0, syaw, 0});
            for (int b = 0; b < spec.baysZ; ++b) {
                const double bz = -D * 0.5 + (b + 0.5) * spec.bayD;
                const double ww = spec.bayD - 0.76;
                const bool isCornerShop = (b == 0 || b == spec.baysZ - 1);
                w.box(baseStone, ww + 0.06, bulkH, 0.34, bz, 0.34 + bulkH * 0.5, -0.06);
                if (isCornerShop) {
                    w.box("bldg_curb_light", ww + 0.12, 0.08, 0.42, bz, 0.34 + bulkH + 0.02, -0.02);
                    emitWindowUnit(w, bz, 0.34 + bulkH + 0.06 + (openH - bulkH) * 0.5, -0.18, ww, openH - bulkH, "bldg_glass_lobby", false, true);
                } else {
                    w.box(podMat, ww, openH - bulkH, 0.24, bz, 0.34 + bulkH + (openH - bulkH) * 0.5, -0.06);
                }
            }
            w.pop();

            if (!isFrac) {
                dm.pushTRS({sx * W * 0.5, 0, 0}, {0, syaw, 0});
                for (int b = 0; b < spec.baysZ; ++b) {
                    const double bz = -D * 0.5 + (b + 0.5) * spec.bayD;
                    const double ww = spec.bayD - 0.76;
                    const bool isCornerShop = (b == 0 || b == spec.baysZ - 1);
                    if (isCornerShop) {
                        if (isRet && !isConst && ((sx > 0 && b == 0) || (sx < 0 && b == spec.baysZ - 1))) {
                            addStorefrontAwning(dm, bz, 0.34 + bulkH + (openH - bulkH) * 0.78, 0.20,
                                                ww + 0.04, 1.02, 0.54, awningMaterialFor(spec.facade, b + 1));
                        }
                    } else {
                        // Ribbed architectural dark-aluminum HVAC intake louver screen inside dressed stone frame (no blank walls!)
                        const double lw = ww * 0.72, lh = (openH - bulkH) * 0.58;
                        const double ly = 0.34 + bulkH + (openH - bulkH) * 0.56;
                        dm.addBoxI("bldg_frame_dark", lw + 0.14, lh + 0.14, 0.14, bz, ly, 0.04);
                        for (int l = 0; l < 6; ++l) {
                            dm.addBoxI("bldg_hvac_grey", lw, 0.06, 0.16, bz, ly - lh * 0.42 + l * (lh * 0.84 / 5.0), 0.08);
                        }
                    }
                }
                dm.pop();
            }
        }
    }

    // 4. Upper-Floor Facade Envelopes (all 4 faces)
    auto emitWallSide = [&](const Vec3& pos, double yaw, int nb, double bw, int f) {
        w.pushTRS(pos, {0, yaw, 0});
        for (int b = 0; b < nb; ++b) {
            const double bx = -(nb * bw) * 0.5 + (b + 0.5) * bw;
            if (f <= cladTopFloor) {
                w.pushT(bx, floorY(f), 0);
                emitFacadeBay(w, spec.facade, b, nb, f, spec.floors, bw, spec.floorH, spec.slabT, spec.detailed, spec.seed);
                w.pop();
            } else if (isConst && f <= infillTopFloor) {
                // Exposed terracotta/CMU brick infill wall with empty rough window opening (Img 5!)
                const double y0 = floorY(f);
                const double fh = spec.floorH - spec.slabT;
                const double ww = bw * 0.52;
                const double sw = (bw - ww) * 0.5;
                w.box("bldg_brick_infill", sw, fh, 0.20, bx - bw * 0.5 + sw * 0.5, y0 + fh * 0.5, -0.02);
                w.box("bldg_brick_infill", sw, fh, 0.20, bx + bw * 0.5 - sw * 0.5, y0 + fh * 0.5, -0.02);
                w.box("bldg_brick_infill", ww, 0.72, 0.20, bx, y0 + 0.36, -0.02);
            }
        }
        w.pop();
    };
    for (int f = 1; f < builtFloors; ++f) {
        emitWallSide({0, 0,  D * 0.5}, 0.0,        spec.baysX, spec.bayW, f);
        emitWallSide({0, 0, -D * 0.5}, kPi,        spec.baysX, spec.bayW, f);
        emitWallSide({ W * 0.5, 0, 0},  kPi * 0.5, spec.baysZ, spec.bayD, f);
        emitWallSide({-W * 0.5, 0, 0}, -kPi * 0.5, spec.baysZ, spec.bayD, f);
    }

    // 5. Rooftop Mechanicals (Completed & Fractured only!)
    if (!isConst) {
        const double ry = floorY(spec.floors);
        const double parH = 0.96, parT = 0.28;
        const char* pMat = podiumMaterialFor(spec.facade);
        w.box(pMat, W + 0.24, parH, parT, 0, ry + parH * 0.5, D * 0.5 - parT * 0.3);
        w.box(pMat, W + 0.24, parH, parT, 0, ry + parH * 0.5, -D * 0.5 + parT * 0.3);
        w.box(pMat, parT, parH, D + 0.24, W * 0.5 - parT * 0.3, ry + parH * 0.5, 0);
        w.box(pMat, parT, parH, D + 0.24, -W * 0.5 + parT * 0.3, ry + parH * 0.5, 0);
        w.box("bldg_roof_membrane", W - 0.5, 0.06, D - 0.5, 0, ry + 0.03, 0);
        // Optional recessed dark-stone setback penthouse w/ vertical louver fins (Img 13!)
        if (spec.hasSetbackPenthouse) {
            const double phW = W * 0.56, phD = D * 0.54, phH = spec.floorH * 1.05;
            w.box("bldg_penthouse_stone", phW, phH, phD, -W * 0.10, ry + phH * 0.5, -D * 0.08, true, isFrac, RebarAxis::Y);
            emitWindowUnit(w, -W * 0.10, ry + phH * 0.52, -D * 0.08 + phD * 0.5 + 0.02, phW * 0.72, phH * 0.68, "bldg_glass_warm", true, true);
            if (!isFrac && spec.detailed) {
                for (int i = 0; i < 10; ++i) {
                    const double lx = -W * 0.10 - phW * 0.46 + i * (phW * 0.92 / 9.0);
                    w.trim("bldg_frame_dark", 0.08, 0.95, 0.18, lx, ry + 0.48, D * 0.5 - 0.85);
                }
            }
        } else {
            // Elevator overrun & stair bulkhead
            w.box("bldg_concrete_light", coreW + 0.2, 2.35, coreD + 0.2, 0, ry + 1.18, 0, true, isFrac, RebarAxis::Y);
            w.box("bldg_frame_dark", coreW + 0.36, 0.14, coreD + 0.36, 0, ry + 2.40, 0);
        }
        // Twin rooftop HVAC chiller units + galvanized duct run
        if (!isFrac || spec.detailed) {
            const double hx = W * 0.26, hz = -D * 0.22;
            w.box("bldg_hvac_grey", 2.1, 1.15, 1.35, hx, ry + 0.58, hz);
            w.box("bldg_hvac_grey", 1.8, 0.95, 1.15, hx, ry + 0.48, hz + 1.85);
            w.trim("bldg_frame_dark", 1.9, 0.72, 0.06, hx, ry + 0.62, hz + 0.69);
            w.box("bldg_scaffold_galv", 0.48, 0.42, D * 0.44, hx - 1.35, ry + 0.36, 0);
        }
        // Optional compact rooftop cellular antenna mast (ties in v15 comms!)
        if (spec.hasRoofComms && !isFrac) {
            const double mx = -W * 0.34, mz = -D * 0.30;
            statNode.mesh.addBar4("bldg_scaffold_galv", {mx, ry, mz}, {mx, ry + 4.8, mz}, 0.065, true);
            for (int k = 0; k < 3; ++k) {
                const double a = k * (kTwoPi / 3.0);
                statNode.mesh.pushTRS({mx + std::cos(a) * 0.32, ry + 4.1, mz + std::sin(a) * 0.32}, {0, -a + kPi * 0.5, 0});
                statNode.mesh.addBoxI("bldg_precast_white", 0.24, 1.35, 0.10, 0, 0, 0);
                statNode.mesh.pop();
            }
            statNode.mesh.addBoxI("bldg_signal_red", 0.14, 0.18, 0.14, mx, ry + 4.95, mz);
        }
    }

    // 6. Construction Elements (ONLY when BuildingState::Construction!)
    if (isConst) {
        const std::string propMat = spec.yellowProps ? "bldg_crane_yellow" : "bldg_shore_orange";
        // Dense telescopic Acrow shoring props & H20 timber formwork on the top 2 curing stories (Img 1–3!)
        for (int f = std::max(1, builtFloors - 2); f < builtFloors; ++f) {
            addShoringFloor(statNode.mesh, W, D, floorY(f), floorY(f + 1) - spec.slabT, propMat, f == builtFloors - 1);
        }
        // Perimeter guardrails + orange safety debris netting on unfinished/open mid-upper stories (Img 1!)
        for (int f = std::max(1, cladTopFloor + 1); f <= builtFloors; ++f) {
            const bool net = (f < builtFloors - 1) || (f == builtFloors - 2);
            const bool bay = (f == builtFloors - 2) || (f == std::max(2, cladTopFloor + 2));
            addEdgeProtection(statNode.mesh, W, D, floorY(f), net, bay);
        }
        // Tan weather tarp draped along one upper slab edge (Img 1 left!)
        if (builtFloors >= 4) {
            const double ty = floorY(builtFloors - 1);
            statNode.mesh.addBoxI("bldg_tarp_tan", spec.bayW * 1.15, 1.18, 0.05, -W * 0.5 + spec.bayW * 0.58, ty - 0.55, D * 0.5 + 0.06);
        }

        // PROTRUDING REBAR STARTER CAGES atop every unfinished top column & central shear-wall core!
        const double topSlabY = floorY(builtFloors);
        for (int ix = 0; ix <= spec.baysX; ++ix) {
            const double x = clamp(-W * 0.5 + ix * spec.bayW, -W * 0.5 + spec.colW * 0.52, W * 0.5 - spec.colW * 0.52);
            for (int iz = 0; iz <= spec.baysZ; ++iz) {
                const bool perim = (ix == 0 || ix == spec.baysX || iz == 0 || iz == spec.baysZ);
                if (!perim && ((ix % 2 != 0) || (iz % 2 != 0))) continue;
                const double z = clamp(-D * 0.5 + iz * spec.bayD, -D * 0.5 + spec.colW * 0.52, D * 0.5 - spec.colW * 0.52);
                addRebarCageColumn(statNode.mesh, x, topSlabY, z, spec.colW, spec.colW, 2.55, 3, 3, 0.52);
                out.rebarBars += 8;
            }
        }
        addRebarCageWall(statNode.mesh, {-coreW * 0.5, 0, -coreD * 0.5}, {coreW * 0.5, 0, -coreD * 0.5}, topSlabY, coreT, 2.85, 0.48);
        addRebarCageWall(statNode.mesh, {-coreW * 0.5, 0, -coreD * 0.5}, {-coreW * 0.5, 0, coreD * 0.5}, topSlabY, coreT, 2.85, 0.48);
        addRebarCageWall(statNode.mesh, { coreW * 0.5, 0, -coreD * 0.5}, { coreW * 0.5, 0, coreD * 0.5}, topSlabY, coreT, 2.85, 0.48);
        // Blue site hopper & stacked timber on active pouring slab top
        statNode.mesh.addBoxI("bldg_site_blue", 1.35, 1.05, 1.05, -W * 0.18, topSlabY + 0.52, D * 0.24);
        statNode.mesh.addBoxI("bldg_formwork_wood", 2.2, 0.45, 0.95, W * 0.22, topSlabY + 0.22, D * 0.22);

        // Modular galvanized facade scaffolding with terracotta-red toe-boards (Img 5!)
        if (spec.hasScaffold) {
            const double scTop = floorY(std::max(2, std::min(builtFloors, infillTopFloor + 1)));
            statNode.mesh.pushTRS({0, 0, D * 0.5 + 0.28}, {0, 0, 0});
            addScaffoldRun(statNode.mesh, -W * 0.5, spec.scaffoldAllSides ? W * 0.5 : W * 0.12, 0, scTop, 1.05, 2.55, 2.25);
            statNode.mesh.pop();
            statNode.mesh.pushTRS({-W * 0.5 - 0.28, 0, 0}, {0, -kPi * 0.5, 0});
            addScaffoldRun(statNode.mesh, -D * 0.5, spec.scaffoldAllSides ? D * 0.5 : D * 0.35, 0, scTop, 1.05, 2.55, 2.25);
            statNode.mesh.pop();
            if (spec.scaffoldAllSides) {
                statNode.mesh.pushTRS({0, 0, -D * 0.5 - 0.28}, {0, kPi, 0});
                addScaffoldRun(statNode.mesh, -W * 0.5, W * 0.5, 0, scTop, 1.05, 2.55, 2.25);
                statNode.mesh.pop();
                statNode.mesh.pushTRS({W * 0.5 + 0.28, 0, 0}, {0, kPi * 0.5, 0});
                addScaffoldRun(statNode.mesh, -D * 0.5, D * 0.5, 0, scTop, 1.05, 2.55, 2.25);
                statNode.mesh.pop();
            }
        }
        // External Alimak construction hoist on right-front facade
        if (spec.hasHoist) {
            addExternalHoist(statNode.mesh, {W * 0.32, 0, D * 0.5 + 0.72}, 0.0, topSlabY + 1.8, 0.34);
        }
        // Red articulated concrete placing boom on top pouring slab
        if (spec.hasPumpBoom) {
            addConcretePlacingBoom(statNode.mesh, {0, topSlabY, -coreD * 0.15}, 4.8, 0.62);
        }
        // Tower crane with building tie-in collar struts!
        if (spec.hasCrane) {
            const double mastH = topSlabY + 12.5;
            std::vector<Vec3> ties;
            for (int f = 3; f <= builtFloors - 1; f += 3) {
                ties.push_back({clamp(spec.craneOffset.x, -W * 0.5, W * 0.5),
                                floorY(f),
                                clamp(spec.craneOffset.z, -D * 0.5, D * 0.5)});
            }
            out.root.children.push_back(buildTowerCrane(
                spec.name, spec.craneColor, spec.craneOffset, mastH,
                std::max(19.0, W * 1.15), 9.2, spec.craneYaw, ties
            ));
        }
        if (spec.includePlinth) {
            addSiteGearCluster(statNode.mesh, {-W * 0.22, 0, D * 0.5 + 1.9}, 0.15);
        }
    }

    // 7. Exact Noisy-UV-Sphere Boolean + Voronoi Fracture + Rigid-Body Collapse Physics!
    if (isFrac) {
        FractureResult fr = booleanSplitAndFracture(
            solids, spec.blasts, spec.seed, 0.0, spec.maxPhysicsShards, spec.emitBlastSphereViz
        );
        out.rebarBars = fr.rebarBars;
        out.cutCount = fr.cutCount;
        out.detachedCount = fr.detachedCount;

        // Also scatter subtle scorch disc on the ground beneath each blast projection
        for (const auto& b : spec.blasts) {
            statNode.mesh.addCylinder("bldg_asphalt_scorch", b.radius * 0.68, b.radius * 0.74, 0.02, 14, b.center.x, 0.01, b.center.z);
        }

        ExhibitNode surv{"SurvivingBuilding", {}, std::move(fr.surviving), {}, {0, 0, 0, 1}};
        ExhibitNode rebar{"ExposedRebar", {}, std::move(fr.exposedRebar), {}, {0, 0, 0, 1}};
        ExhibitNode viz{"BlastSphereViz", {}, std::move(fr.blastSphereViz), {}, {0, 0, 0, 1}};

        out.fractureSim = simulateDebrisPhysics(fr.shards, fr.colliderAABBs, 0.0, spec.seed, recordKeyframes);
        ExhibitNode settled{"SettledDebris", {}, {}, {}, {0, 0, 0, 1}};
        out.fractureSim.bakeSettled(settled.mesh);
        out.fractureSim.bakeRubbleTalus(settled.mesh, 0.0, spec.seed);

        out.root.children.push_back(std::move(surv));
        if (!rebar.mesh.empty()) out.root.children.push_back(std::move(rebar));
        if (!settled.mesh.empty()) out.root.children.push_back(std::move(settled));
        if (!viz.mesh.empty()) out.root.children.push_back(std::move(viz));
    }

    if (!statNode.mesh.empty()) {
        out.root.children.insert(out.root.children.begin(), std::move(statNode));
    }
    return out;
}

} // namespace frontier::bldg

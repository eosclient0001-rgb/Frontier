#pragma once
// Frontier C++20 Communications & Satellite Exhibits — Satellite Dishes & Deep-Space Arrays
//   5. buildTelemetryDish() — 13 m Weathered Parabolic Telemetry Dish (Ref Image 5)
//   6. buildAlpineRelay()   — 26 m Mountain-Top Relay Dish w/ Geodesic Radomes (Ref Image 6)
//   7. buildVlaRadioDish()  — 28 m VLA Deep-Space Radio Telescope (Ref Image 7)
//   8. buildTrenchRelay()   — 29 m Brutalist Trench Relay Dish & Twin Pipelines (Ref Image 8)

#include "comms_towers.hpp"

namespace frontier::comms {

struct DishSpec {
    double radius = 5.2;
    double depth = 1.65;
    double hubR = 0.95;
    int azSegs = 28;
    int radRings = 5;
    double trussDepth = 0.92;
    double focusZ = 4.25;
    bool latticeQuadrupod = false;   // true = VLA / Alpine open truss feed legs
    bool rustWeathered = false;      // true = Img 5 mottled grey/rust/alu panels
    bool segmentedRibs = true;
    bool centerSpire = false;        // Img 6 tall antenna spire atop Cassegrain cage
    bool twinBullGears = false;      // Img 5 circular twin elevation discs vs Img 7 gear arc
    std::string frontMat = "comms_dish_white";
    std::string frontAltMat = "comms_dish_alu";
    std::string backMat = "comms_dish_weathered";
    std::string trussMat = "comms_steel_truss";
    std::string ribMat = "comms_galv_dark";
    uint64_t seed = 7711;
};

// Reusable Parabolic Reflector Dish centered at vertex (0,0,0), boresight facing +Z.
// Includes segmented panels, raised radial/concentric ribs, 3D open backing space-frame truss,
// conical primary Cassegrain feed horn, quadrupod struts, and hyperbolic sub-reflector/LNB head.
inline void addParabolicDishAssembly(MeshBuilder& mb, const DishSpec& s) {
    Rng rng(s.seed);
    const double R = s.radius;
    const double r0 = std::min(s.hubR, R * 0.25);
    auto zOf = [&](double r) { return s.depth * (r * r) / (R * R); };
    auto pt = [&](double r, double a, double dz = 0.0) -> Vec3 {
        return {std::cos(a) * r, std::sin(a) * r, zOf(r) + dz};
    };

    // Segmented parabolic concave front reflector & closed rear shell + thick outer rim ring
    const double shellT = std::max(0.05, R * 0.012);
    for (int ri = 0; ri < s.radRings; ++ri) {
        const double ra = lerp(r0, R, static_cast<double>(ri) / s.radRings);
        const double rb = lerp(r0, R, static_cast<double>(ri + 1) / s.radRings);
        for (int ai = 0; ai < s.azSegs; ++ai) {
            const double a0 = (static_cast<double>(ai) / s.azSegs) * kTwoPi;
            const double a1 = (static_cast<double>(ai + 1) / s.azSegs) * kTwoPi;
            const Vec3 f00 = pt(ra, a0), f10 = pt(rb, a0), f11 = pt(rb, a1), f01 = pt(ra, a1);
            const Vec3 b00 = pt(ra, a0, -shellT), b10 = pt(rb, a0, -shellT), b11 = pt(rb, a1, -shellT), b01 = pt(ra, a1, -shellT);
            std::string fm = ((ai + ri) % 2 == 0) ? s.frontMat : s.frontAltMat;
            if (s.rustWeathered) {
                const double u = rng.uniform();
                if (u < 0.28) fm = "comms_dish_rust";
                else if (u < 0.62) fm = "comms_dish_weathered";
                else fm = "comms_dish_alu";
            }
            // Check winding at a=0: f10-f00 = +X, f01-f00 = +Y -> cross(+X, +Y) = +Z (front concave face)!
            mb.addFlatQuad(fm, f00, f10, f11, f01);
            mb.addFlatQuad(s.backMat, b10, b00, b01, b11);
            if (ri + 1 == s.radRings) {
                mb.addFlatQuad(s.ribMat, f10, b10, b11, f11);
            }
        }
    }

    // Raised outer rolled lip ring + concentric seam ribs on concave face
    mb.pushTRS({0, 0, zOf(R)}, {kPi * 0.5, 0, 0});
    mb.addTorusXZ(s.ribMat, R, std::max(0.055, R * 0.015), s.azSegs, 6);
    mb.pop();
    if (s.segmentedRibs) {
        const double ribR = std::max(0.016, R * 0.0038);
        const int radialSkip = (s.azSegs >= 28) ? 2 : 1;
        for (int ai = 0; ai < s.azSegs; ai += radialSkip) {
            const double a = (static_cast<double>(ai) / s.azSegs) * kTwoPi;
            for (int ri = 0; ri < s.radRings; ++ri) {
                const double ra = lerp(r0, R, static_cast<double>(ri) / s.radRings);
                const double rb = lerp(r0, R, static_cast<double>(ri + 1) / s.radRings);
                mb.addStrut(s.ribMat, pt(ra, a, ribR * 0.5), pt(rb, a, ribR * 0.5), ribR, ribR, 4);
            }
        }
        for (int ri = 1; ri < s.radRings; ++ri) {
            const double r = lerp(r0, R, static_cast<double>(ri) / s.radRings);
            mb.pushTRS({0, 0, zOf(r) + ribR * 0.4}, {kPi * 0.5, 0, 0});
            mb.addTorusXZ(s.ribMat, r, ribR * 0.9, s.azSegs, 4);
            mb.pop();
        }
    }

    // Open 3D radial & concentric backing space-frame truss behind the reflector!
    const int trussArms = std::max(8, s.azSegs / 2);
    const double strutR = std::max(0.028, R * 0.0068);
    const double ringA = lerp(r0, R, 0.36);
    const double ringB = lerp(r0, R, 0.70);
    const double ringC = R * 0.96;
    const double hubBackZ = -s.trussDepth;
    auto backNode = [&](double r, double a) -> Vec3 {
        const double frac = clamp((r - r0) / std::max(1e-6, R - r0), 0.0, 1.0);
        const double bz = lerp(hubBackZ, zOf(r) - s.trussDepth * 0.24, frac * frac);
        return {std::cos(a) * r, std::sin(a) * r, bz};
    };
    for (int i = 0; i < trussArms; ++i) {
        const double a = (static_cast<double>(i) / trussArms) * kTwoPi;
        const double aN = (static_cast<double>(i + 1) / trussArms) * kTwoPi;
        const Vec3 fH = pt(r0, a, -shellT);
        const Vec3 fA = pt(ringA, a, -shellT), fB = pt(ringB, a, -shellT), fC = pt(ringC, a, -shellT);
        const Vec3 kH{std::cos(a) * (r0 * 1.05), std::sin(a) * (r0 * 1.05), hubBackZ};
        const Vec3 kA = backNode(ringA, a), kB = backNode(ringB, a), kC = backNode(ringC, a);
        const Vec3 kAN = backNode(ringA, aN), kBN = backNode(ringB, aN), kCN = backNode(ringC, aN);

        // Radial bottom chord & front chord
        mb.addStrut(s.trussMat, kH, kA, strutR, strutR, 6);
        mb.addStrut(s.trussMat, kA, kB, strutR * 0.92, strutR * 0.85, 6);
        mb.addStrut(s.trussMat, kB, kC, strutR * 0.80, strutR * 0.72, 6);
        // Vertical web posts & Warren diagonals
        mb.addStrut(s.trussMat, kA, fA, strutR * 0.72, strutR * 0.72, 5);
        mb.addStrut(s.trussMat, kB, fB, strutR * 0.68, strutR * 0.68, 5);
        mb.addStrut(s.trussMat, kC, fC, strutR * 0.65, strutR * 0.65, 5);
        mb.addStrut(s.ribMat, kH, fA, strutR * 0.62, strutR * 0.62, 5);
        mb.addStrut(s.ribMat, kA, fB, strutR * 0.58, strutR * 0.58, 5);
        mb.addStrut(s.ribMat, kB, fC, strutR * 0.54, strutR * 0.54, 5);
        // Concentric hoop ties linking adjacent radial arms
        mb.addStrut(s.trussMat, kA, kAN, strutR * 0.82, strutR * 0.82, 5);
        mb.addStrut(s.trussMat, kB, kBN, strutR * 0.76, strutR * 0.76, 5);
        mb.addStrut(s.trussMat, kC, kCN, strutR * 0.70, strutR * 0.70, 5);
        (void)fH;
    }

    // Central structural hub drum & conical primary Cassegrain feed horn protruding +Z
    const double hornTipY = std::abs(hubBackZ) * 0.55 + R * 0.26;
    mb.pushTRS({0, 0, hubBackZ * 0.45}, {kPi * 0.5, 0, 0});
    mb.addCylinder(s.ribMat, r0 * 1.15, r0 * 1.25, std::abs(hubBackZ) + 0.18, 18, 0, 0, 0);
    mb.addCylinder("comms_steel_bright", r0 * 0.48, r0 * 0.78, R * 0.16, 16, 0, std::abs(hubBackZ) * 0.55 + R * 0.08, 0);
    mb.addCylinder("comms_radome_white", r0 * 0.24, r0 * 0.36, R * 0.12, 14, 0, std::abs(hubBackZ) * 0.55 + R * 0.20, 0);
    // Coaxial machined dark choke collar + recessed coated AR optical RF feed window at horn tip (+Z)
    mb.addCylinder("comms_steel_dark", r0 * 0.255, r0 * 0.255, std::max(0.05, R * 0.008), 16, 0, hornTipY, 0);
    mb.pushTRS({0, hornTipY + std::max(0.02, R * 0.003), 0}, {0, 0, 0}, {1.0, 0.32, 1.0});
    mb.addSphere("comms_optic_glass", r0 * 0.175, 8, 14, 0, false);
    mb.pop();
    mb.pop();

    // Quadrupod feed struts rising from mid-dish ring to Cassegrain sub-reflector apex at (0, 0, focusZ)
    const double rLeg = R * 0.62;
    const double apexR = std::max(0.32, R * 0.095);
    for (int i = 0; i < 4; ++i) {
        const double a = kPi * 0.25 + i * kPi * 0.5;
        const Vec3 base = pt(rLeg, a, 0.02);
        const Vec3 tip{std::cos(a) * apexR, std::sin(a) * apexR, s.focusZ};
        if (s.latticeQuadrupod) {
            // Twin-chord miniature lattice boom leg (Img 6 & 7!)
            const Vec3 tang{-std::sin(a), std::cos(a), 0};
            const Vec3 rad{std::cos(a), std::sin(a), 0};
            const double wB = R * 0.028, wT = R * 0.015;
            const Vec3 b1 = base - tang * wB, b2 = base + tang * wB, b3 = base - rad * wB * 1.1;
            const Vec3 t1 = tip - tang * wT, t2 = tip + tang * wT, t3 = tip - rad * wT * 1.1;
            const double lr = std::max(0.026, R * 0.0046);
            mb.addStrut("comms_steel_bright", b1, t1, lr, lr * 0.85, 5);
            mb.addStrut("comms_steel_bright", b2, t2, lr, lr * 0.85, 5);
            mb.addStrut("comms_steel_bright", b3, t3, lr, lr * 0.85, 5);
            const int segs = 7;
            for (int k = 0; k < segs; ++k) {
                const double u0 = static_cast<double>(k) / segs;
                const double u1 = static_cast<double>(k + 1) / segs;
                mb.addStrut(s.trussMat, lerp(b1, t1, u0), lerp(b2, t2, u1), lr * 0.55, lr * 0.55, 4);
                mb.addStrut(s.trussMat, lerp(b2, t2, u0), lerp(b3, t3, u1), lr * 0.55, lr * 0.55, 4);
                mb.addStrut(s.trussMat, lerp(b3, t3, u0), lerp(b1, t1, u1), lr * 0.55, lr * 0.55, 4);
            }
        } else {
            mb.addStrut("comms_steel_truss", base, tip, std::max(0.042, R * 0.012), std::max(0.032, R * 0.009), 8);
            // Mid-span cross tie ring (Img 5!)
            const double aN = a + kPi * 0.5;
            const Vec3 baseN = pt(rLeg, aN, 0.02);
            const Vec3 tipN{std::cos(aN) * apexR, std::sin(aN) * apexR, s.focusZ};
            mb.addStrut(s.ribMat, lerp(base, tip, 0.45), lerp(baseN, tipN, 0.45), std::max(0.016, R * 0.003), std::max(0.016, R * 0.003), 5);
        }
        // Leg anchor gusset foot on reflector panel
        mb.addBox(s.ribMat, R * 0.045, R * 0.045, R * 0.045, base.x, base.y, base.z);
    }

    // Secondary hyperbolic Cassegrain sub-reflector & LNB receiver canister
    mb.pushTRS({0, 0, s.focusZ}, {kPi * 0.5, 0, 0});
    mb.addCylinder("comms_steel_dark", apexR * 1.15, apexR * 1.48, apexR * 0.65, 16, 0, 0.15 * apexR, 0);
    mb.addCylinder("comms_steel_bright", apexR * 1.38, apexR * 0.42, apexR * 0.35, 16, 0, -0.32 * apexR, 0);
    mb.addCylinder("comms_radome_white", apexR * 0.55, apexR * 0.62, apexR * 0.55, 12, 0, 0.68 * apexR, 0);
    mb.pop();
    if (s.centerSpire) {
        mb.addStrut("comms_steel_bright", {0, 0, s.focusZ + apexR * 0.9}, {0, 0, s.focusZ + R * 0.28}, 0.032, 0.010, 6);
    }
}

// ---------------------------------------------------------------------------
// 5. WEATHERED PARABOLIC TELEMETRY DISH (Ref Image 5) — 13 m Az-El tracked!
// ---------------------------------------------------------------------------
inline BuiltExhibit buildTelemetryDish() {
    BuiltExhibit ex;
    ex.id = "comms_telemetry_dish";
    ex.root.name = "Exhibit_TelemetryDish";

    ExhibitNode stat{"Static", {}, {}, {}};
    ExhibitNode az{"AzimuthPivot", {0, 5.25, 0}, {}, {}};
    ExhibitNode el{"ElevationPivot", {0, 2.05, 0.45}, {}, {}};
    ExhibitNode glow{"BeaconGlow", {}, {}, {}};
    ExhibitNode bakedWires{"BakedWires", {}, {}, {}};
    MeshBuilder& mb = stat.mesh;
    MeshBuilder& am = az.mesh;
    MeshBuilder& em = el.mesh;

    // 4 concrete footing pads + splayed 4-leg tubular A-frame pedestal (Img 5!)
    mb.addBeveledBox("comms_concrete_pad", 8.8, 0.26, 8.8, 0, 0.13, 0, 0.05, "comms_concrete");
    const double legRBot = 3.25;
    const double legRTop = 1.05;
    for (int i = 0; i < 4; ++i) {
        const double a = kPi * 0.25 + i * kPi * 0.5;
        const Vec3 b{std::sin(a) * legRBot, 0.48, std::cos(a) * legRBot};
        const Vec3 t{std::sin(a) * legRTop, 4.95, std::cos(a) * legRTop};
        mb.addBox("comms_concrete_dark", 0.95, 0.36, 0.95, b.x, 0.36, b.z);
        mb.addCylinder("comms_galv_dark", 0.30, 0.34, 0.08, 12, b.x, 0.52, b.z);
        mb.addStrut("comms_galv_steel", b, t, 0.17, 0.14, 10);
        // Horizontal lower perimeter tie & mid diagonal X-bracing struts
        const double aN = a + kPi * 0.5;
        const Vec3 bN{std::sin(aN) * legRBot, 0.65, std::cos(aN) * legRBot};
        const Vec3 m = lerp(b, t, 0.48), mN = lerp(bN, {std::sin(aN) * legRTop, 4.95, std::cos(aN) * legRTop}, 0.48);
        mb.addStrut("comms_galv_dark", {b.x, 0.65, b.z}, bN, 0.055, 0.055, 6);
        mb.addStrut("comms_galv_dark", m, mN, 0.045, 0.045, 6);
        mb.addStrut("comms_galv_dark", {b.x, 0.65, b.z}, mN, 0.032, 0.032, 5);
        mb.addStrut("comms_galv_dark", bN, m, 0.032, 0.032, 5);
    }
    // Central vertical cylindrical riser & climbing ladder
    mb.addCylinder("comms_dish_weathered", 0.56, 0.64, 4.7, 16, 0, 2.6, 0);
    mb.addCylinder("comms_galv_dark", 1.18, 1.24, 0.45, 20, 0, 5.02, 0);
    mb.addBoltRing("comms_steel_bright", 1.12, 5.25, 0.025, 0.04, 18);
    mb.pushTranslate(0, 0, 0.72);
    addCagedLadder(mb, 0.35, 5.15, 0.42, 0.34, true, 1.8, 0.36);
    mb.pop();
    // Small base junction box
    mb.pushTranslate(-1.45, 0.26, 0.85);
    addBtsCabinet(mb, 0.85, 1.32, 0.65, "comms_cabinet_grey");
    mb.pop();

    // --- AZIMUTH PIVOT (y = 5.25 m): Grated service catwalk + twin elevation trunnion yoke ---
    am.addCylinder("comms_galv_dark", 1.05, 1.12, 0.32, 20, 0, 0.16, 0);
    am.addGrateDeck("comms_galv_steel", "comms_steel_dark", 4.15, 3.65, 0.16, 0, 0.36, -0.15, 0.22);
    am.addHandrailLoop("comms_steel_bright", {
        {-2.02, 0.44, 1.62}, {2.02, 0.44, 1.62}, {2.02, 0.44, -1.92}, {-2.02, 0.44, -1.92},
    }, 1.05, true, 0.12);
    // Twin triangular A-frame yoke arms + rear counterweight/equipment box
    for (double s : {-1.0, 1.0}) {
        am.addStrut("comms_dish_weathered", {s * 1.18, 0.42, 1.15}, {s * 1.24, 2.05, 0.45}, 0.14, 0.12, 8);
        am.addStrut("comms_dish_weathered", {s * 1.18, 0.42, -0.85}, {s * 1.24, 2.05, 0.45}, 0.14, 0.12, 8);
        am.pushTRS({s * 1.24, 2.05, 0.45}, {0, 0, kPi * 0.5});
        am.addCylinder("comms_steel_dark", 0.24, 0.24, 0.34, 12, 0, 0, 0);
        am.pop();
    }
    am.addBeveledBox("comms_cabinet_grey", 1.55, 0.95, 1.15, 0, 0.92, -0.85, 0.04);
    // Twin iconic weathered circular elevation bearing discs (Img 5!)
    for (double s : {-1.0, 1.0}) {
        am.pushTRS({s * 0.96, 1.98, 0.45}, {0, 0, kPi * 0.5});
        am.addCylinder("comms_dish_rust", 1.32, 1.32, 0.14, 22, 0, 0, 0);
        am.addTorusXZ("comms_steel_dark", 1.32, 0.04, 22, 6);
        am.pop();
    }
    // Hydraulic/jackscrew elevation actuator piston
    am.addStrut("comms_steel_bright", {0, 0.72, -0.62}, {0, 1.95, -0.15}, 0.068, 0.052, 8);

    // --- ELEVATION PIVOT (child of AzimuthPivot at (0, 2.05, 0.45)): Weathered Dish tilted ~42 deg up ---
    em.pushTRS({0, 0.95, 1.35}, {-0.72, 0, 0});
    DishSpec ds;
    ds.radius = 5.15;
    ds.depth = 1.62;
    ds.hubR = 0.88;
    ds.azSegs = 28;
    ds.radRings = 5;
    ds.trussDepth = 0.88;
    ds.focusZ = 4.25;
    ds.latticeQuadrupod = false;
    ds.rustWeathered = true;
    ds.segmentedRibs = true;
    ds.trussMat = "comms_galv_steel";
    ds.ribMat = "comms_galv_dark";
    ds.seed = 5051;
    addParabolicDishAssembly(em, ds);
    em.pop();
    // Side horizontal trunnion axle beam + twin steel cradle gussets tying dish back truss to elevation yoke
    em.addStrut("comms_steel_dark", {-1.28, 0, 0}, {1.28, 0, 0}, 0.12, 0.12, 10);
    for (double s : {-1.0, 1.0}) {
        em.addStrut("comms_galv_dark", {s * 1.05, 0, 0}, {s * 0.55, 0.58, 0.92}, 0.11, 0.10, 8);
        em.addStrut("comms_galv_dark", {s * 0.65, 0, 0}, {s * 0.35, 0.15, 0.48}, 0.09, 0.09, 6);
    }

    addAviationBeacon(mb, glow.mesh, 2.02, 6.72, -1.92, 0.65, false);

    // Dangling umbilical power/IF cables linking Azimuth catwalk up to moving Elevation hub (Img 5!)
    const Vec3 azOff{0, 5.25, 0};
    const Vec3 elOff{0, 5.25 + 2.05, 0.45};
    for (int i = 0; i < 4; ++i) {
        const Vec3 la{-0.65 + i * 0.18, 0.65, -0.35};
        const Vec3 lb{-0.48 + i * 0.14, 0.25, 0.35};
        ex.wires.addWire(azOff + la, elOff + lb, 0.022, 1.62, 0.72, 12, 1.15, {-0.4, -0.9, -0.4}, "comms_cable_black", "AzimuthPivot", la, "ElevationPivot", lb);
    }
    // Static dangling loop beneath pedestal (Img 5!)
    ex.wires.addWire({-1.15, 1.55, 0.75}, {-0.55, 2.45, 0.35}, 0.024, 1.55, 0.65, 12, 0.95, {-0.3, -0.7, 0.3});
    ex.wires.addWire({-1.08, 1.55, 0.68}, {-0.52, 2.15, 0.30}, 0.018, 1.68, 0.80, 12, 1.15, {-0.2, -0.8, 0.4});

    ex.wires.bakeToMesh(bakedWires.mesh, 5);
    az.children.push_back(std::move(el));
    ex.root.children.push_back(std::move(stat));
    ex.root.children.push_back(std::move(az));
    ex.root.children.push_back(std::move(glow));
    ex.root.children.push_back(std::move(bakedWires));
    return ex;
}

// ---------------------------------------------------------------------------
// 6. ALPINE RELAY OUTPOST (Ref Image 6) — 26 m circular armored turntable,
//    hazard apron, elevated bridge w/ yellow conduits, 4 geodesic radome beacons!
// ---------------------------------------------------------------------------
inline BuiltExhibit buildAlpineRelay() {
    BuiltExhibit ex;
    ex.id = "comms_alpine_relay";
    ex.root.name = "Exhibit_AlpineRelay";

    ExhibitNode stat{"Static", {}, {}, {}};
    ExhibitNode az{"AzimuthPivot", {0, 3.6, 0}, {}, {}};
    ExhibitNode el{"ElevationPivot", {0, 6.2, -0.6}, {}, {}};
    ExhibitNode glow{"BeaconGlow", {}, {}, {}};
    ExhibitNode bakedWires{"BakedWires", {}, {}, {}};
    MeshBuilder& mb = stat.mesh;
    MeshBuilder& am = az.mesh;
    MeshBuilder& em = el.mesh;

    // Massive terraced circular concrete bunker deck & ribbed radial skirt (Img 6!)
    mb.addCylinder("comms_concrete_dark", 14.8, 16.4, 2.4, 32, 0, 1.2, 0, true, true, false);
    mb.addCylinder("comms_concrete_pad", 13.9, 14.2, 0.42, 32, 0, 2.61, 0, true, true, false);
    // Yellow safety hazard perimeter ring + segmented dark inner apron
    mb.addTubeY("comms_hazard_yellow", 13.45, 13.85, 0.08, 32, 0, 2.84, 0);
    mb.addCylinder("comms_concrete_dark", 9.6, 10.2, 0.48, 28, 0, 3.06, 0, true, true, false);
    mb.addTubeY("comms_bunker_armor", 9.2, 9.8, 0.36, 28, 0, 3.42, 0);
    for (int i = 0; i < 24; ++i) {
        const double a = (static_cast<double>(i) / 24.0) * kTwoPi;
        mb.pushTRS({std::sin(a) * 15.2, 1.2, std::cos(a) * 15.2}, {0, a, 0});
        mb.addBox("comms_bunker_armor", 0.38, 2.45, 1.45, 0, 0, 0);
        mb.pop();
    }
    // 16 outer perimeter bollard railings around the concrete apron
    std::vector<Vec3> rimPts;
    for (int i = 0; i < 32; ++i) {
        const double a = (static_cast<double>(i) / 32.0) * kTwoPi;
        rimPts.emplace_back(std::sin(a) * 13.7, 2.86, std::cos(a) * 13.7);
    }
    mb.addHandrailLoop("comms_steel_dark", rimPts, 1.08, true, 0.14);

    // 4 perimeter lattice-mast geodesic radome beacons w/ glowing amber warning domes (Img 6!)
    for (int i = 0; i < 4; ++i) {
        const double a = kPi * 0.25 + i * kPi * 0.5;
        const double mr = 14.35;
        const double mx = std::sin(a) * mr;
        const double mz = std::cos(a) * mr;
        const double mh = (i % 2 == 0) ? 7.8 : 6.4;
        mb.addCylinder("comms_bunker_armor", 0.92, 1.08, 0.95, 10, mx, 3.25, mz, true, true, false);
        mb.addCylinder("comms_galv_dark", 0.34, 0.44, mh, 8, mx, 3.7 + mh * 0.5, mz);
        mb.addCylinder("comms_bunker_armor", 0.95, 0.62, 0.42, 10, mx, 3.7 + mh + 0.15, mz);
        mb.pushTranslate(mx, 3.7 + mh + 1.48, mz);
        mb.addGeodesicDome("comms_geodesic_panel", 1.28, 2, "comms_steel_dark", 0.022);
        mb.pop();
        addAviationBeacon(mb, glow.mesh, mx, 3.7 + mh + 2.74, mz, 1.25, true);
        // Amber side warning beacon on platform collar
        addAviationBeacon(mb, glow.mesh, std::sin(a) * 13.1, 2.88, std::cos(a) * 13.1, 0.72, true);
    }

    // Elevated angled steel access bridge & twin yellow armored power conduits (+Z foreground, Img 6!)
    const double brLen = 10.5;
    mb.pushTranslate(0, 2.95, 13.6 + brLen * 0.5);
    mb.addGrateDeck("comms_bunker_armor", "comms_steel_dark", 2.95, brLen, 0.26, 0, 0, 0, 0.36);
    mb.addHandrailLoop("comms_galv_steel", {{-1.42, 0.13, -brLen * 0.5}, {-1.42, 0.13, brLen * 0.5}}, 1.12, false, 0.14);
    mb.addHandrailLoop("comms_galv_steel", {{1.42, 0.13, -brLen * 0.5}, {1.42, 0.13, brLen * 0.5}}, 1.12, false, 0.14);
    for (double s : {-1.0, 1.0}) {
        // Thick bright-yellow industrial power conduits flanking the bridge deck!
        mb.addStrut("comms_cable_yellow", {s * 1.18, 0.28, -brLen * 0.5}, {s * 1.18, 0.28, brLen * 0.5}, 0.16, 0.16, 10);
        mb.addStrut("comms_cable_yellow", {s * 0.88, 0.22, -brLen * 0.5}, {s * 0.88, 0.22, brLen * 0.5}, 0.11, 0.11, 8);
    }
    mb.addBox("comms_concrete_dark", 3.6, 2.95, 1.4, 0, -1.48, brLen * 0.38);
    mb.pop();
    // 2 ground utility shelter buildings tucked onto the concrete pad flanks
    mb.pushTRS({-10.2, 2.82, 4.8}, {0, 0.45, 0});
    addBtsCabinet(mb, 2.8, 2.4, 1.9, "comms_bunker_armor");
    mb.pop();
    mb.pushTRS({10.2, 2.82, 4.8}, {0, -0.45, 0});
    addBtsCabinet(mb, 2.6, 2.2, 1.8, "comms_bunker_armor");
    mb.pop();

    // --- AZIMUTH PIVOT (y = 3.6 m): Heavy armored rotary yoke + drive turret ---
    am.addCylinder("comms_bunker_armor", 7.2, 7.6, 0.72, 24, 0, 0.36, 0, true, true, false);
    am.addBoltRing("comms_steel_bright", 7.05, 0.72, 0.06, 0.08, 32);
    for (double s : {-1.0, 1.0}) {
        // Massive angled box-girder trunnion piers
        am.addStrut("comms_galv_dark", {s * 4.4, 0.65, 3.2}, {s * 3.8, 6.2, -0.6}, 0.62, 0.48, 8);
        am.addStrut("comms_galv_dark", {s * 4.4, 0.65, -3.6}, {s * 3.8, 6.2, -0.6}, 0.62, 0.48, 8);
        am.addStrut("comms_steel_dark", {s * 4.4, 0.65, 3.2}, {s * 4.4, 0.65, -3.6}, 0.36, 0.36, 8);
        am.pushTRS({s * 3.8, 6.2, -0.6}, {0, 0, kPi * 0.5});
        am.addCylinder("comms_steel_dark", 0.78, 0.78, 1.15, 16, 0, 0, 0);
        am.pop();
    }
    am.addStrut("comms_steel_dark", {-3.8, 3.6, -1.8}, {3.8, 3.6, -1.8}, 0.32, 0.32, 8);
    am.addBeveledBox("comms_bunker_armor", 4.6, 2.6, 3.8, 0, 1.9, -1.8, 0.12);
    // Yellow catwalk power loops feeding into the rotary base
    for (double s : {-1.0, 1.0}) {
        ex.wires.addWire({s * 7.8, 3.2, 6.8}, {s * 4.6, 1.4 + 3.6, 2.6}, 0.085, 1.38, 1.2, 12, 0.65, {s * 0.4, -0.9, 0.4}, "comms_cable_yellow", "Static", {s * 7.8, 3.2, 6.8}, "AzimuthPivot", {s * 4.6, 1.4, 2.6});
    }

    // --- ELEVATION PIVOT (child of AzimuthPivot at (0, 6.2, -0.6)): Colossal 21 m dish! ---
    em.addStrut("comms_steel_dark", {-4.2, 0, 0}, {4.2, 0, 0}, 0.42, 0.42, 14);
    for (double s : {-1.0, 1.0}) {
        em.addStrut("comms_galv_dark", {s * 3.2, 0, 0}, {s * 1.45, 2.15, 2.65}, 0.32, 0.28, 8);
        em.addStrut("comms_galv_dark", {s * 2.1, 0, 0}, {s * 0.95, 1.15, 1.85}, 0.28, 0.24, 8);
        em.addStrut("comms_steel_dark", {s * 2.4, 0, 0}, {s * 0.6, -1.6, -2.6}, 0.20, 0.18, 6);
    }
    // Curved rear elevation counterweight arc
    em.pushTRS({0, -1.4, -1.8}, {0, 0, kPi * 0.5});
    em.addTorusXZ("comms_bunker_armor", 4.2, 0.34, 22, 8, -0.75, 1.50, false);
    em.pop();
    em.pushTRS({0, 2.8, 3.4}, {-0.88, 0, 0});
    DishSpec ds;
    ds.radius = 10.6;
    ds.depth = 3.25;
    ds.hubR = 1.65;
    ds.azSegs = 36;
    ds.radRings = 6;
    ds.trussDepth = 1.85;
    ds.focusZ = 8.4;
    ds.latticeQuadrupod = true;
    ds.centerSpire = true;
    ds.frontMat = "comms_dish_white";
    ds.frontAltMat = "comms_radome_grey";
    ds.backMat = "comms_bunker_armor";
    ds.trussMat = "comms_galv_dark";
    ds.ribMat = "comms_steel_dark";
    ds.seed = 6061;
    addParabolicDishAssembly(em, ds);
    em.pop();

    ex.wires.bakeToMesh(bakedWires.mesh, 5);
    az.children.push_back(std::move(el));
    ex.root.children.push_back(std::move(stat));
    ex.root.children.push_back(std::move(az));
    ex.root.children.push_back(std::move(glow));
    ex.root.children.push_back(std::move(bakedWires));
    return ex;
}

// ---------------------------------------------------------------------------
// 7. VLA DEEP-SPACE RADIO TELESCOPE (Ref Image 7) — 28 m iconic stepped bunker,
//    open tubular alidade gantry w/ stepped catwalks, curved bull-gear arc!
// ---------------------------------------------------------------------------
inline BuiltExhibit buildVlaRadioDish() {
    BuiltExhibit ex;
    ex.id = "comms_vla_radio";
    ex.root.name = "Exhibit_VlaRadioDish";

    ExhibitNode stat{"Static", {}, {}, {}};
    ExhibitNode az{"AzimuthPivot", {0, 4.95, 0}, {}, {}};
    ExhibitNode el{"ElevationPivot", {0, 9.15, 0.8}, {}, {}};
    ExhibitNode glow{"BeaconGlow", {}, {}, {}};
    ExhibitNode bakedWires{"BakedWires", {}, {}, {}};
    MeshBuilder& mb = stat.mesh;
    MeshBuilder& am = az.mesh;
    MeshBuilder& em = el.mesh;

    // Stepped white/concrete circular rotary pedestal bunker w/ recessed door & HVAC vents (Img 7!)
    mb.addCylinder("comms_concrete_pad", 8.8, 9.4, 0.45, 28, 0, 0.225, 0, true, true, false);
    mb.addCylinder("comms_concrete", 6.2, 6.5, 1.35, 24, 0, 1.12, 0, true, true, false);
    mb.addCylinder("comms_dish_white", 5.2, 5.4, 3.15, 24, 0, 3.35, 0, true, true, false);
    mb.addCylinder("comms_galv_dark", 5.55, 5.55, 0.28, 28, 0, 1.82, 0);
    mb.addCylinder("comms_steel_dark", 4.65, 4.85, 0.36, 28, 0, 4.92, 0);
    mb.addBoltRing("comms_steel_bright", 4.55, 5.10, 0.04, 0.05, 36);
    // Steel access door & small control louvers on pedestal wall
    mb.addBox("comms_steel_dark", 1.25, 2.25, 0.22, 0, 2.95, 5.28);
    mb.addBox("comms_radome_grey", 1.05, 2.08, 0.26, 0, 2.95, 5.30);
    mb.addBox("comms_hazard_yellow", 0.24, 0.16, 0.06, 0.95, 3.45, 5.26);
    for (int i = 0; i < 6; ++i) {
        const double a = kPi * 0.35 + i * 0.42;
        mb.pushTRS({std::sin(a) * 5.26, 3.2, std::cos(a) * 5.26}, {0, a, 0});
        mb.addBox("comms_rru_heatsink", 0.72, 0.62, 0.16, 0, 0, 0);
        mb.pop();
    }
    // Perimeter railing around lower concrete collar
    std::vector<Vec3> collarRail;
    for (int i = 0; i < 24; ++i) {
        const double a = (static_cast<double>(i) / 24.0) * kTwoPi;
        collarRail.emplace_back(std::sin(a) * 6.05, 1.82, std::cos(a) * 6.05);
    }
    mb.addHandrailLoop("comms_steel_dark", collarRail, 1.02, true, 0.10);

    // --- AZIMUTH PIVOT (y = 4.95 m): Iconic white VLA open tubular alidade A-frame gantry! ---
    am.addCylinder("comms_dish_white", 4.45, 4.65, 0.62, 24, 0, 0.31, 0);
    const double baseZ = 3.55, baseX = 3.85;
    for (double s : {-1.0, 1.0}) {
        const Vec3 fB{s * baseX, 0.58, baseZ};
        const Vec3 rB{s * baseX, 0.58, -baseZ};
        const Vec3 top{s * 3.15, 9.15, 0.8};
        const Vec3 midF = lerp(fB, top, 0.48), midR = lerp(rB, top, 0.48);
        am.addStrut("comms_dish_white", fB, top, 0.34, 0.28, 10);
        am.addStrut("comms_dish_white", rB, top, 0.34, 0.28, 10);
        am.addStrut("comms_dish_white", fB, rB, 0.26, 0.26, 8);
        am.addStrut("comms_dish_white", midF, midR, 0.20, 0.20, 8);
        am.addStrut("comms_galv_steel", fB, midR, 0.14, 0.14, 6);
        am.addStrut("comms_galv_steel", rB, midF, 0.14, 0.14, 6);
        // Trunnion pillow-block bearing housing
        am.addBeveledBox("comms_steel_dark", 0.95, 0.85, 1.25, top.x, top.y, top.z, 0.08);
    }
    // Cross-gantry horizontal beams & K-bracing
    am.addStrut("comms_dish_white", {-baseX, 0.58, baseZ}, {baseX, 0.58, baseZ}, 0.28, 0.28, 8);
    am.addStrut("comms_dish_white", {-baseX, 0.58, -baseZ}, {baseX, 0.58, -baseZ}, 0.28, 0.28, 8);
    am.addStrut("comms_dish_white", {-3.48, 4.65, 2.2}, {3.48, 4.65, 2.2}, 0.22, 0.22, 8);
    am.addStrut("comms_dish_white", {-3.48, 4.65, -1.4}, {3.48, 4.65, -1.4}, 0.22, 0.22, 8);
    am.addStrut("comms_galv_steel", {-baseX, 0.58, -baseZ}, {0, 4.65, -1.4}, 0.16, 0.16, 6);
    am.addStrut("comms_galv_steel", {baseX, 0.58, -baseZ}, {0, 4.65, -1.4}, 0.16, 0.16, 6);
    // Vertex receiver room / cryo-equipment cabin inside alidade + cantilevered grated catwalks (Img 7!)
    am.addBeveledBox("comms_radome_grey", 3.6, 2.4, 3.2, 0, 1.85, -0.4, 0.08);
    am.addGrateDeck("comms_galv_steel", "comms_steel_dark", 7.8, 1.45, 0.16, 0, 4.65, 2.85, 0.28);
    am.addHandrailLoop("comms_steel_bright", {
        {-3.85, 4.73, 3.52}, {3.85, 4.73, 3.52}, {3.85, 4.73, 2.18}, {-3.85, 4.73, 2.18},
    }, 1.05, true, 0.12);
    // External diagonal steel stairway climbing up the flank of the alidade (Img 7!)
    am.addStrut("comms_galv_dark", {3.95, 0.65, 3.35}, {3.75, 4.65, 2.55}, 0.08, 0.08, 6);
    am.addStrut("comms_galv_dark", {4.65, 0.65, 3.35}, {4.45, 4.65, 2.55}, 0.08, 0.08, 6);
    for (int st = 0; st < 12; ++st) {
        const double f = static_cast<double>(st) / 11.0;
        const Vec3 p = lerp({4.3, 0.72, 3.35}, {4.1, 4.60, 2.55}, f);
        am.addBox("comms_steel_dark", 0.72, 0.05, 0.24, p.x, p.y, p.z);
    }

    // --- ELEVATION PIVOT (child of AzimuthPivot at (0, 9.15, 0.8)): 23 m crisp white VLA dish! ---
    em.addStrut("comms_dish_white", {-3.4, 0, 0}, {3.4, 0, 0}, 0.36, 0.36, 12);
    for (double s : {-1.0, 1.0}) {
        em.addStrut("comms_dish_white", {s * 2.65, 0, 0}, {s * 1.45, 2.75, 2.45}, 0.24, 0.22, 8);
        em.addStrut("comms_dish_white", {s * 1.65, 0, 0}, {s * 0.95, 1.75, 1.65}, 0.22, 0.20, 8);
    }
    // Iconic curved toothed elevation bull-gear sector arc hanging underneath the dish (Img 7!)
    for (double s : {-1.0, 1.0}) {
        em.pushTRS({s * 1.15, 0, 0}, {0, 0, kPi * 0.5});
        em.addTorusXZ("comms_galv_dark", 5.85, 0.20, 24, 6, 1.85, 1.95, false);
        em.addTorusXZ("comms_steel_dark", 5.35, 0.14, 24, 6, 1.85, 1.95, false);
        em.pop();
        for (int k = 0; k <= 6; ++k) {
            const double a = 1.85 + (static_cast<double>(k) / 6.0) * 1.95;
            const Vec3 pOut{s * 1.15, -std::sin(a) * 5.85, std::cos(a) * 5.85};
            em.addStrut("comms_dish_white", {s * 1.15, 0, 0}, pOut, 0.14, 0.12, 6);
        }
    }
    // Primary parabolic dish aimed high ~52 deg up toward deep sky!
    em.pushTRS({0, 3.6, 3.2}, {-0.92, 0, 0});
    DishSpec ds;
    ds.radius = 11.4;
    ds.depth = 3.55;
    ds.hubR = 1.75;
    ds.azSegs = 36;
    ds.radRings = 6;
    ds.trussDepth = 2.05;
    ds.focusZ = 9.2;
    ds.latticeQuadrupod = true;
    ds.frontMat = "comms_radome_white";
    ds.frontAltMat = "comms_dish_white";
    ds.backMat = "comms_radome_grey";
    ds.trussMat = "comms_dish_white";
    ds.ribMat = "comms_galv_steel";
    ds.seed = 7071;
    addParabolicDishAssembly(em, ds);
    em.pop();

    // Sweeping dark cryogenic/IF umbilical festoon loops hanging from elevation hub down to alidade cabin
    const Vec3 azOff{0, 4.95, 0};
    const Vec3 elOff{0, 4.95 + 9.15, 0.8};
    for (int i = 0; i < 4; ++i) {
        const Vec3 la{-1.1 + i * 0.35, 3.1, -0.6};
        const Vec3 lb{-1.0 + i * 0.30, 0.2, 0.1};
        ex.wires.addWire(azOff + la, elOff + lb, 0.048, 1.48, 1.85, 14, 0.95, {-0.6, -1.1, -0.6}, "comms_cable_black", "AzimuthPivot", la, "ElevationPivot", lb);
    }

    ex.wires.bakeToMesh(bakedWires.mesh, 5);
    az.children.push_back(std::move(el));
    ex.root.children.push_back(std::move(stat));
    ex.root.children.push_back(std::move(az));
    ex.root.children.push_back(std::move(glow));
    ex.root.children.push_back(std::move(bakedWires));
    return ex;
}

// ---------------------------------------------------------------------------
// 8. BRUTALIST TRENCH RELAY DISH (Ref Image 8) — 29 m sloped fortress plinth,
//    recessed walkway, twin colossal riveted conduit pipelines, heavy dish!
// ---------------------------------------------------------------------------
inline BuiltExhibit buildTrenchRelay() {
    BuiltExhibit ex;
    ex.id = "comms_trench_array";
    ex.root.name = "Exhibit_TrenchRelay";

    ExhibitNode stat{"Static", {}, {}, {}};
    ExhibitNode az{"AzimuthPivot", {0, 6.2, -3.5}, {}, {}};
    ExhibitNode el{"ElevationPivot", {0, 5.4, 0.4}, {}, {}};
    ExhibitNode glow{"BeaconGlow", {}, {}, {}};
    ExhibitNode bakedWires{"BakedWires", {}, {}, {}};
    MeshBuilder& mb = stat.mesh;
    MeshBuilder& am = az.mesh;
    MeshBuilder& em = el.mesh;

    // Ground recessed concrete walkway slab + sloped brutalist rear fortress bunker (Img 8!)
    mb.addBeveledBox("comms_concrete_pad", 16.5, 0.45, 22.0, 0, 0.225, 1.0, 0.08, "comms_concrete_dark");
    mb.addLoftY("comms_bunker_armor", {
        {0.45, {{-8.6, 2.2}, {8.6, 2.2}, {8.6, -10.2}, {-8.6, -10.2}}},
        {6.20, {{-6.8, 0.6}, {6.8, 0.6}, {6.8, -8.8}, {-6.8, -8.8}}},
    }, "comms_concrete_pad", "comms_concrete_dark");
    // Heavy angled concrete buttress ribs along front wall of fortress plinth
    for (double sx : {-5.2, -2.6, 2.6, 5.2}) {
        mb.addLoftY("comms_concrete_dark", {
            {0.45, {{sx - 0.55, 3.2}, {sx + 0.55, 3.2}, {sx + 0.55, 1.4}, {sx - 0.55, 1.4}}},
            {5.95, {{sx - 0.42, 0.8}, {sx + 0.42, 0.8}, {sx + 0.42, 0.1}, {sx - 0.42, 0.1}}},
        });
    }
    // Recessed heavy blast door + overhead crane rail in center of trench end wall
    mb.addBox("comms_steel_dark", 3.4, 3.8, 0.55, 0, 2.35, 1.45);
    mb.addBox("comms_bunker_armor", 2.8, 3.3, 0.62, 0, 2.30, 1.50);
    mb.addBox("comms_hazard_yellow", 3.5, 0.24, 0.18, 0, 4.35, 1.42);
    // Flanking grated maintenance catwalk & handrails atop fortress plinth
    mb.addHandrailLoop("comms_steel_dark", {
        {-6.6, 6.22, 0.45}, {6.6, 6.22, 0.45}, {6.6, 6.22, -8.6}, {-6.6, 6.22, -8.6},
    }, 1.15, true, 0.16);

    // TWIN COLOSSAL RIVETED INDUSTRIAL CONDUIT PIPELINES flanking the recessed trench walkway (Img 8!)
    for (double s : {-1.0, 1.0}) {
        const double px = s * 4.45;
        mb.addStrut("comms_pipe_rust", {px, 2.15, 11.4}, {px, 2.15, -0.5}, 1.55, 1.55, 18, true);
        // Secondary upper smaller cooling pipe piggybacked atop each giant conduit
        mb.addStrut("comms_bunker_armor", {px + s * 0.95, 3.85, 11.4}, {px + s * 0.95, 3.85, 0.2}, 0.46, 0.46, 12, true);
        // Heavy bolted circumferential flange collars + concrete saddle cradles every 2.8 m
        for (double pz = 1.6; pz <= 10.6; pz += 2.8) {
            mb.pushTRS({px, 2.15, pz}, {kPi * 0.5, 0, 0});
            mb.addTorusXZ("comms_steel_dark", 1.62, 0.12, 18, 6);
            mb.pop();
            mb.addBox("comms_concrete_dark", 3.55, 1.45, 0.72, px, 1.15, pz);
            // Outer angled barbed-wire security fence stanchions rising beside the trench
            const Vec3 fp{s * 6.85, 0.45, pz};
            mb.addStrut("comms_steel_dark", fp, fp + Vec3{0, 3.4, 0}, 0.065, 0.055, 6);
            mb.addStrut("comms_steel_dark", fp + Vec3{0, 3.4, 0}, fp + Vec3{s * 0.55, 4.1, 0}, 0.045, 0.04, 5);
        }
        // Sagging horizontal perimeter cables spanning the trench stanchions (simulated!)
        for (double h : {2.1, 3.1, 3.85}) {
            const double ox = (h > 3.5) ? s * 7.25 : s * 6.85;
            ex.wires.addWire({ox, h, 1.6}, {ox, h, 10.6}, 0.018, 1.04, 0.14, 14, 1.25);
        }
        // Heavy draped overhead power feed lines jumping from giant pipe flanges up into fortress wall
        ex.wires.addWire({px - s * 1.1, 3.25, 4.4}, {s * 2.1, 5.15, 0.9}, 0.062, 1.34, 0.85, 12, 0.75, {0, -0.8, 0.2});
        ex.wires.addWire({px - s * 0.9, 3.10, 7.2}, {px - s * 0.9, 3.10, 4.4}, 0.048, 1.24, 0.45, 10, 0.65);
    }
    // Overhead bridge gantry truss spanning above the recessed trench walkway
    mb.addGrateDeck("comms_steel_dark", "comms_bunker_armor", 6.2, 1.35, 0.24, 0, 4.45, 6.2, 0.30);
    mb.addHandrailLoop("comms_steel_dark", {{-3.0, 4.57, 6.82}, {3.0, 4.57, 6.82}}, 1.02, false, 0.12);
    mb.addHandrailLoop("comms_steel_dark", {{-3.0, 4.57, 5.58}, {3.0, 4.57, 5.58}}, 1.02, false, 0.12);

    // --- AZIMUTH PIVOT (y = 6.2, z = -3.5): Armored heavy trunnion turntable ---
    am.addCylinder("comms_steel_dark", 4.35, 4.65, 0.78, 22, 0, 0.39, 0);
    for (double s : {-1.0, 1.0}) {
        am.addStrut("comms_bunker_armor", {s * 3.1, 0.65, 2.4}, {s * 2.75, 5.4, 0.4}, 0.52, 0.42, 8);
        am.addStrut("comms_bunker_armor", {s * 3.1, 0.65, -2.6}, {s * 2.75, 5.4, 0.4}, 0.52, 0.42, 8);
        am.pushTRS({s * 2.75, 5.4, 0.4}, {0, 0, kPi * 0.5});
        am.addCylinder("comms_steel_dark", 0.68, 0.68, 1.02, 14, 0, 0, 0);
        am.pop();
    }
    am.addBeveledBox("comms_bunker_armor", 3.6, 2.3, 3.2, 0, 1.85, -0.8, 0.10);

    // --- ELEVATION PIVOT (child of AzimuthPivot at (0, 5.4, 0.4)): Monumental weathered bunker dish! ---
    em.addStrut("comms_steel_dark", {-3.1, 0, 0}, {3.1, 0, 0}, 0.38, 0.38, 12);
    // Heavy armored cradle yoke trusses anchoring trunnion axle directly into the dish rear backing hub
    for (double s : {-1.0, 1.0}) {
        em.addStrut("comms_bunker_armor", {s * 2.45, 0, 0}, {s * 1.45, 2.35, 2.15}, 0.32, 0.28, 8);
        em.addStrut("comms_bunker_armor", {s * 1.55, 0, 0}, {s * 0.95, 1.45, 1.35}, 0.28, 0.24, 8);
        em.addStrut("comms_steel_dark", {s * 2.1, 0, 0}, {0, 2.05, 1.75}, 0.22, 0.20, 6);
    }
    em.addBeveledBox("comms_steel_dark", 2.6, 0.95, 1.65, 0, 0.95, 0.85, 0.08);
    em.pushTRS({0, 3.2, 2.9}, {-0.78, 0, 0});
    DishSpec ds;
    ds.radius = 10.2;
    ds.depth = 3.15;
    ds.hubR = 1.68;
    ds.azSegs = 32;
    ds.radRings = 6;
    ds.trussDepth = 1.85;
    ds.focusZ = 8.1;
    ds.latticeQuadrupod = true;
    ds.rustWeathered = false;
    ds.frontMat = "comms_dish_weathered";
    ds.frontAltMat = "comms_dish_bunker";
    ds.backMat = "comms_bunker_armor";
    ds.trussMat = "comms_steel_dark";
    ds.ribMat = "comms_pipe_rust";
    ds.seed = 8081;
    addParabolicDishAssembly(em, ds);
    em.pop();

    addAviationBeacon(mb, glow.mesh, -6.5, 7.4, 0.4, 0.95, true);
    addAviationBeacon(mb, glow.mesh, 6.5, 7.4, 0.4, 0.95, true);

    ex.wires.bakeToMesh(bakedWires.mesh, 5);
    az.children.push_back(std::move(el));
    ex.root.children.push_back(std::move(stat));
    ex.root.children.push_back(std::move(az));
    ex.root.children.push_back(std::move(glow));
    ex.root.children.push_back(std::move(bakedWires));
    return ex;
}

} // namespace frontier::comms

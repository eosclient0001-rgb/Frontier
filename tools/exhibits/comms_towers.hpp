#pragma once
// Frontier C++20 Communications & Satellite Exhibits — Towers & Modular Equipment Kit
//   1. buildCellMonopole()      — 22 m 5G Macro Monopole (Ref Images 1 & 2)
//   2. buildUrbanSpineMast()    — 30 m Multi-Carrier Spine Mast (Ref Image 3)
//   3. buildSurveillanceRadar() — 16 m Rotating Lattice Surveillance Radar (Ref Image 4)
//   4. buildEquipmentKit()      — 12 m Modular Telecom Equipment Showcase Plinth

#include "comms_parts.hpp"

namespace frontier::comms {

struct BuiltExhibit {
    ExhibitNode root;
    WireSimulator wires;
    std::string id;
};

// ---------------------------------------------------------------------------
// 1. 5G MACRO MONOPOLE (Ref Images 1 & 2) — dense multi-tier + heavy drip loops
// ---------------------------------------------------------------------------
inline BuiltExhibit buildCellMonopole() {
    BuiltExhibit ex;
    ex.id = "comms_cell_monopole";
    ex.root.name = "Exhibit_CellMonopole";

    ExhibitNode stat{"Static", {}, {}, {}};
    ExhibitNode glow{"BeaconGlow", {}, {}, {}};
    ExhibitNode bakedWires{"BakedWires", {}, {}, {}};
    MeshBuilder& mb = stat.mesh;
    Rng rng(104729);

    const double H = 21.5;
    const double rBot = 0.56;
    const double rTop = 0.24;
    auto poleR = [&](double y) { return lerp(rBot, rTop, clamp(y / H, 0.0, 1.0)); };
    ex.wires.addCylinderCollider(0, 0, rBot + 0.03, rTop + 0.03, 0, H);

    // Concrete compound foundation pad + perimeter security fence posts + base flange
    mb.addBeveledBox("comms_concrete_pad", 8.8, 0.28, 7.2, 0.6, 0.14, 0, 0.05, "comms_concrete");
    mb.addCylinder("comms_concrete_dark", 1.15, 1.32, 0.45, 12, 0, 0.44, 0, true, true, false);
    mb.addCylinder("comms_galv_dark", 0.88, 0.90, 0.09, 16, 0, 0.70, 0);
    mb.addBoltRing("comms_steel_bright", 0.76, 0.745, 0.028, 0.06, 16);
    for (int i = 0; i < 8; ++i) {
        const double a = (static_cast<double>(i) / 8.0) * kTwoPi;
        mb.pushTRS({std::sin(a) * 0.68, 0.96, std::cos(a) * 0.68}, {0, a, 0});
        mb.addBox("comms_galv_steel", 0.035, 0.46, 0.24, 0, 0, 0);
        mb.pop();
    }

    // Main 12-sided galvanized tapered steel monopole shaft + slip-joint seam collars
    mb.addCylinder("comms_galv_steel", rTop, rBot, H - 0.72, 12, 0, 0.72 + (H - 0.72) * 0.5, 0, true, true, false);
    for (double sy : {6.5, 12.2, 17.4}) {
        const double sr = poleR(sy);
        mb.addCylinder("comms_galv_dark", sr + 0.028, sr + 0.034, 0.24, 12, 0, sy, 0, true, true, false);
    }
    // Base cable entry port hood & yellow warning band
    mb.addBeveledBox("comms_steel_dark", 0.46, 0.52, 0.34, 0.0, 2.35, poleR(2.35) + 0.08, 0.02);
    mb.addCylinder("comms_hazard_yellow", poleR(14.0) + 0.014, poleR(13.7) + 0.014, 0.32, 12, 0, 13.85, 0, false, false, false);

    // Front safety-cage climbing ladder (+Z) running from y=2.2 to y=19.8 + cable step brackets
    mb.pushTranslate(0, 0, 0);
    {
        const double lz = 0.62;
        mb.pushTranslate(0, 0, lz);
        addCagedLadder(mb, 2.2, 19.6, 0.46, 0.34, true, 3.0, 0.38);
        mb.pop();
        for (double y = 2.6; y <= 19.4; y += 2.1) {
            const double pr = poleR(y);
            mb.addStrut("comms_galv_dark", {-0.20, y, pr}, {-0.20, y, lz}, 0.018, 0.018, 5);
            mb.addStrut("comms_galv_dark", {0.20, y, pr}, {0.20, y, lz}, 0.018, 0.018, 5);
        }
    }
    mb.pop();

    // Vertical corrugated black feeder trunk cable bundles running up two opposite flanks!
    for (int side = 0; side < 2; ++side) {
        const double baseA = (side == 0) ? 0.58 : -0.58;
        for (int k = 0; k < 7; ++k) {
            const double a = baseA + (k - 3) * 0.075;
            std::vector<Vec3> trunk;
            for (double y = 2.1; y <= 19.4; y += 1.0) {
                const double r = poleR(y) + 0.065 + (k % 2) * 0.036;
                trunk.emplace_back(std::sin(a) * r, y, std::cos(a) * r);
            }
            mb.addPolylineTube("comms_cable_black", trunk, 0.020, 5, false);
        }
        // Horizontal feeder hanger clamp straps
        for (double y = 3.2; y <= 19.0; y += 1.6) {
            const double r = poleR(y) + 0.085;
            mb.pushTRS({std::sin(baseA) * r, y, std::cos(baseA) * r}, {0, baseA, 0});
            mb.addBox("comms_steel_bright", 0.34, 0.032, 0.055, 0, 0, 0);
            mb.pop();
        }
    }

    // Helper: route a drooping U-shaped drip-loop coax jumper from an antenna port back to mast trunk
    auto connectPort = [&](const Vec3& port, double mastY, double yaw, double rCable = 0.015, double slack = 1.48, double extra = 0.46) {
        const double ta = yaw + rng.range(-0.35, 0.35);
        const double tr = poleR(mastY) + 0.11;
        const Vec3 target{std::sin(ta) * tr, mastY, std::cos(ta) * tr};
        const Vec3 outBias{std::sin(yaw) * rng.range(0.4, 1.3), -rng.range(0.2, 0.7), std::cos(yaw) * rng.range(0.4, 1.3)};
        ex.wires.addWire(port, target, rCable, slack, extra, 12, rng.range(0.85, 1.35), outBias);
    };

    // --- UPPER RAD CENTER (y = 18.2 m): 3-sector T-bar crossarms w/ twin tall sector antennas + RRUs ---
    const double yTop = 18.2;
    const double rTopRing = poleR(yTop);
    mb.addCylinder("comms_galv_dark", rTopRing + 0.09, rTopRing + 0.09, 0.28, 12, 0, yTop + 0.65, 0, true, true, false);
    mb.addCylinder("comms_galv_dark", rTopRing + 0.09, rTopRing + 0.09, 0.28, 12, 0, yTop - 0.65, 0, true, true, false);

    for (int sec = 0; sec < 3; ++sec) {
        const double yaw = sec * (kTwoPi / 3.0) + 0.42;
        mb.pushTRS({0, yTop, 0}, {0, yaw, 0});
        const double armZ = 1.12;
        const double barW = 2.45;
        // Heavy standoff boom + diagonal brace + horizontal twin-pipe T-bar
        mb.addStrut("comms_galv_steel", {0, 0.65, rTopRing}, {0, 0.65, armZ}, 0.048, 0.048, 8);
        mb.addStrut("comms_galv_steel", {0, -0.65, rTopRing}, {0, -0.65, armZ}, 0.048, 0.048, 8);
        mb.addStrut("comms_galv_dark", {0, -1.25, rTopRing}, {0, -0.65, armZ * 0.85}, 0.028, 0.028, 6);
        mb.addStrut("comms_galv_steel", {-barW * 0.5, 0.65, armZ}, {barW * 0.5, 0.65, armZ}, 0.040, 0.040, 8);
        mb.addStrut("comms_galv_steel", {-barW * 0.5, -0.65, armZ}, {barW * 0.5, -0.65, armZ}, 0.040, 0.040, 8);

        // Left & right tall 4G/5G sector antennas on T-bar
        for (double sx : {-0.88, 0.88}) {
            mb.pushTranslate(sx, 0.05 + rng.range(-0.12, 0.14), armZ);
            const auto ports = addSectorAntenna(
                mb, 0.40, 2.55 + rng.range(-0.15, 0.18), 0.17, 0.05, 0.22, 6,
                (sx < 0) ? "comms_radome_white" : "comms_radome_warm"
            );
            mb.pop();
            // Pair each port cleanly: outer 2 form tight U-loop to nearby RRU, rest sweep to mast!
            for (size_t i = 0; i < ports.size(); ++i) {
                connectPort(ports[i], yTop - rng.range(1.6, 2.9), yaw + sx * 0.25, 0.015, rng.range(1.38, 1.72), rng.range(0.45, 0.85));
            }
        }
        // Center finned 5G Massive MIMO AAU (Img 1 signature compact white/finned unit!)
        mb.pushTranslate(0.0, (sec == 0) ? 1.05 : -0.15, armZ + 0.02);
        const auto aauPorts = addMassiveMimoAAU(mb, 0.56, 0.88, 0.24, 0.20);
        mb.pop();
        for (const auto& p : aauPorts) {
            connectPort(p, yTop - rng.range(1.4, 2.4), yaw, 0.014, 1.48, 0.52);
        }
        // Rear-mounted RRUs & TMA tucked behind the T-bar (Img 1 & 2!)
        for (double rx : {-0.52, 0.52}) {
            mb.pushTRS({rx, -0.35 + rng.range(-0.2, 0.25), armZ - 0.10}, {0, kPi, 0});
            const auto rp = addRRU(mb, 0.36, 0.54, 0.19, 0.14);
            mb.pop();
            for (size_t i = 0; i < rp.size(); i += 2) {
                connectPort(rp[i], yTop - rng.range(1.5, 2.6), yaw, 0.013, 1.55, 0.42);
            }
        }
        mb.pushTranslate(0.32, -1.05, armZ - 0.06);
        const Vec3 tp = addTMABox(mb);
        mb.pop();
        connectPort(tp, yTop - 2.2, yaw, 0.012, 1.5, 0.35);
        mb.pop();
    }

    // --- MIDDLE / LOWER 5G CARRIER TIER (y = 14.2 m & 12.9 m, dual-stacked AAUs like Img 2!) ---
    for (int sub = 0; sub < 2; ++sub) {
        const double ym = (sub == 0) ? 14.4 : 13.0;
        const double rm = poleR(ym);
        mb.addCylinder("comms_galv_dark", rm + 0.075, rm + 0.075, 0.20, 12, 0, ym, 0, true, true, false);
        for (int sec = 0; sec < 3; ++sec) {
            const double yaw = sec * (kTwoPi / 3.0) + 0.95;
            mb.pushTRS({0, ym, 0}, {0, yaw, 0});
            mb.addStrut("comms_galv_steel", {0, 0, rm}, {0, 0, rm + 0.46}, 0.032, 0.032, 6);
            mb.addCylinder("comms_galv_steel", 0.030, 0.030, 1.12, 6, 0, 0, rm + 0.46);
            mb.pushTranslate(0, 0, rm + 0.46);
            const auto mp = addMassiveMimoAAU(mb, 0.50, 0.78, 0.22, 0.16, "comms_radome_grey");
            mb.pop();
            for (const auto& p : mp) {
                connectPort(p, ym - rng.range(0.75, 1.45), yaw, 0.013, 1.44, 0.36);
            }
            mb.pop();
        }
    }

    // --- TOP MICROWAVE BACKHAUL DRUM DISHES (Img 1!) + Lightning Rod + Red Aviation Beacon ---
    mb.pushTRS({0, 20.35, 0}, {0, -0.52, 0});
    mb.addStrut("comms_galv_steel", {0, 0, rTop}, {0, 0, rTop + 0.38}, 0.032, 0.032, 6);
    mb.pushTranslate(0, 0, rTop + 0.38);
    const Vec3 mwPort = addMicrowaveDish(mb, 0.58, 0.24, true);
    mb.pop();
    mb.pop();
    connectPort(mwPort, 18.6, -0.52, 0.015, 1.42, 0.38);

    mb.pushTRS({0, 16.2, 0}, {0, 2.35, 0});
    mb.addStrut("comms_galv_steel", {0, 0, poleR(16.2)}, {0, 0, poleR(16.2) + 0.34}, 0.028, 0.028, 6);
    mb.pushTranslate(0, 0, poleR(16.2) + 0.34);
    const Vec3 mw2 = addMicrowaveDish(mb, 0.40, 0.20, true);
    mb.pop();
    mb.pop();
    connectPort(mw2, 14.8, 2.35, 0.013, 1.45, 0.35);

    // Top mast cap + lightning rod w/ crossbars + red pulsing aviation obstruction beacon!
    mb.addCylinder("comms_galv_dark", rTop + 0.06, rTop + 0.06, 0.14, 12, 0, H, 0);
    addLightningRod(mb, 0, H + 0.07, 0, 2.85, true);
    addAviationBeacon(mb, glow.mesh, 0.36, 19.72, 1.04, 1.05, false);

    // Classic Img 1 coiled black slack loops zip-tied to the ladder & mast!
    ex.wires.addSlackCoil({-0.68, 16.8, 0.42}, {-0.78, 0, 0.62}, 0.28, 0.34, 0.015, 3, 0.22);
    ex.wires.addSlackCoil({0.64, 16.3, 0.44}, {0.80, 0, 0.60}, 0.26, 0.32, 0.015, 2, 0.22);
    ex.wires.addSlackCoil({0.18, 11.4, 0.68}, {0.26, 0, 0.96}, 0.30, 0.36, 0.014, 3, 0.18);
    ex.wires.addSlackCoil({-0.24, 6.2, 0.72}, {-0.32, 0, 0.94}, 0.32, 0.38, 0.015, 2, 0.16);
    // Small white distribution junction box strapped low on the mast (Img 1!)
    mb.pushTRS({-0.52, 6.8, 0.56}, {0, -0.72, 0});
    mb.addBeveledBox("comms_radome_grey", 0.34, 0.42, 0.16, 0, 0, 0, 0.016);
    mb.pop();

    // Ground BTS & Rectifier Equipment Cabinets + Overhead Ice Bridge!
    mb.pushTRS({2.95, 0.28, -0.85}, {0, -0.55, 0});
    addBtsCabinet(mb, 1.18, 1.92, 0.90, "comms_cabinet_beige");
    mb.pop();
    mb.pushTRS({3.05, 0.28, 0.92}, {0, -0.85, 0});
    addBtsCabinet(mb, 0.98, 1.78, 0.84, "comms_cabinet_grey");
    mb.pop();
    addIceBridge(mb, 0.55, 0.0, 2.75, 0.0, 2.45, 0.54);

    // Sweeping cable bundle drops from ice bridge into the BTS cabinet roof glands
    for (int i = 0; i < 4; ++i) {
        ex.wires.addWire({2.68, 2.38, -0.22 + i * 0.14}, {2.92, 2.18, -0.68 + i * 0.46}, 0.019, 1.18, 0.15, 8, 0.35);
    }

    ex.wires.bakeToMesh(bakedWires.mesh, 5);
    ex.root.children.push_back(std::move(stat));
    ex.root.children.push_back(std::move(glow));
    ex.root.children.push_back(std::move(bakedWires));
    return ex;
}

// ---------------------------------------------------------------------------
// 2. MULTI-CARRIER URBAN SPINE MAST (Ref Image 3) — 30 m slim dense 5-tier
// ---------------------------------------------------------------------------
inline BuiltExhibit buildUrbanSpineMast() {
    BuiltExhibit ex;
    ex.id = "comms_urban_spine";
    ex.root.name = "Exhibit_UrbanSpineMast";

    ExhibitNode stat{"Static", {}, {}, {}};
    ExhibitNode glow{"BeaconGlow", {}, {}, {}};
    ExhibitNode bakedWires{"BakedWires", {}, {}, {}};
    MeshBuilder& mb = stat.mesh;
    Rng rng(33921);

    const double H = 29.0;
    const double rBot = 0.52;
    const double rTop = 0.20;
    auto poleR = [&](double y) { return lerp(rBot, rTop, clamp(y / H, 0.0, 1.0)); };
    ex.wires.addCylinderCollider(0, 0, rBot + 0.08, rTop + 0.08, 0, H);

    // Compact urban concrete plinth + heavy bolted base plate
    mb.addBeveledBox("comms_concrete_pad", 5.8, 0.32, 5.8, 0, 0.16, 0, 0.06, "comms_concrete");
    mb.addCylinder("comms_concrete_dark", 1.02, 1.18, 0.52, 12, 0, 0.54, 0, true, true, false);
    mb.addCylinder("comms_steel_dark", 0.80, 0.82, 0.10, 16, 0, 0.84, 0);
    mb.addBoltRing("comms_steel_bright", 0.68, 0.89, 0.025, 0.055, 16);

    // Dark-coated galvanized tubular spine wrapped densely in vertical black feeder cables (Img 3!)
    mb.addCylinder("comms_galv_dark", rTop, rBot, H - 0.86, 12, 0, 0.86 + (H - 0.86) * 0.5, 0, true, true, false);
    for (int k = 0; k < 18; ++k) {
        const double a = (static_cast<double>(k) / 18.0) * kTwoPi;
        std::vector<Vec3> trunk;
        for (double y = 1.0; y <= H - 1.2; y += 1.4) {
            const double r = poleR(y) + 0.055 + (k % 3) * 0.028;
            trunk.emplace_back(std::sin(a) * r, y, std::cos(a) * r);
        }
        mb.addPolylineTube("comms_cable_black", trunk, 0.022, 5, false);
    }
    // Dense horizontal stainless steel wrap-clamp collars every 0.85 m (signature Img 3 silhouette!)
    for (double y = 1.6; y <= H - 1.2; y += 0.85) {
        const double r = poleR(y) + 0.135;
        mb.addTubeY("comms_steel_bright", r - 0.014, r + 0.014, 0.042, 14, 0, y, 0);
    }
    // Dual opposing climbing ladders along the spine
    mb.pushTranslate(0, 0, 0.52);
    addCagedLadder(mb, 2.0, H - 1.4, 0.40, 0.36, true, 3.2, 0.34, "comms_steel_dark");
    mb.pop();

    auto hook = [&](const Vec3& p, double yTgt, double yaw, double r = 0.014) {
        const double rT = poleR(yTgt) + 0.16;
        const double a = yaw + rng.range(-0.28, 0.28);
        ex.wires.addWire(p, {std::sin(a) * rT, yTgt, std::cos(a) * rT}, r, rng.range(1.36, 1.62), rng.range(0.32, 0.62), 10, rng.range(0.8, 1.3), {std::sin(yaw) * 0.7, -0.35, std::cos(yaw) * 0.7});
    };

    // 4 tightly-packed staggered carrier elevation rings (Img 3!)
    const double tierYs[4] = {26.8, 22.8, 18.6, 14.8};
    for (int t = 0; t < 4; ++t) {
        const double yt = tierYs[t];
        const double rt = poleR(yt);
        const int sectors = (t == 0) ? 4 : 3;
        for (int s = 0; s < sectors; ++s) {
            const double yaw = s * (kTwoPi / sectors) + t * 0.58 + 0.2;
            const double stand = (t % 2 == 0) ? 0.88 : 1.04;
            mb.pushTRS({0, yt, 0}, {0, yaw, 0});
            mb.addStrut("comms_galv_steel", {0, 0.55, rt}, {0, 0.55, stand}, 0.036, 0.036, 6);
            mb.addStrut("comms_galv_steel", {0, -0.55, rt}, {0, -0.55, stand}, 0.036, 0.036, 6);
            mb.addStrut("comms_galv_steel", {-0.62, 0.0, stand}, {0.62, 0.0, stand}, 0.030, 0.030, 6);

            // Primary tall sector antenna
            mb.pushTranslate(0.32, rng.range(-0.18, 0.22), stand);
            const auto sp = addSectorAntenna(mb, 0.36, 2.35 + (t == 0 ? 0.35 : -0.15), 0.16, 0.04, 0.18, 4, (t % 2 == 0) ? "comms_radome_grey" : "comms_radome_warm");
            mb.pop();
            for (const auto& p : sp) hook(p, yt - rng.range(1.2, 2.0), yaw + 0.15);

            // Adjacent compact 5G AAU or RRU
            mb.pushTranslate(-0.46, rng.range(-0.25, 0.45), stand);
            if ((t + s) % 2 == 0) {
                const auto ap = addMassiveMimoAAU(mb, 0.46, 0.86, 0.20, 0.16, "comms_radome_grey");
                for (size_t i = 0; i < ap.size(); i += 2) hook(ap[i], yt - 1.15, yaw - 0.15);
            } else {
                const auto rp = addRRU(mb, 0.32, 0.48, 0.16, 0.12);
                for (size_t i = 0; i < rp.size(); i += 2) hook(rp[i], yt - 0.95, yaw - 0.15);
            }
            mb.pop();

            // Extra lower-side RRU tucked close to mast
            mb.pushTranslate(-0.28, -0.95, stand * 0.62);
            const auto rp2 = addRRU(mb, 0.28, 0.42, 0.14, 0.10);
            mb.pop();
            hook(rp2[0], yt - 1.65, yaw);
            mb.pop();
        }
    }

    // 4 staggered small microwave backhaul dishes on lower section (Img 3!)
    const struct { double y, yaw, r; } dishes[4] = {
        {13.0, 1.38, 0.44}, {12.4, -1.62, 0.38}, {9.4, -1.48, 0.48}, {16.4, 2.85, 0.34}
    };
    for (const auto& d : dishes) {
        const double rd = poleR(d.y);
        mb.pushTRS({0, d.y, 0}, {0, d.yaw, 0});
        mb.addStrut("comms_galv_steel", {0, 0, rd}, {0, 0, rd + 0.56}, 0.028, 0.028, 6);
        mb.pushTranslate(0, 0, rd + 0.56);
        const Vec3 mp = addMicrowaveDish(mb, d.r, 0.20, true);
        mb.pop();
        mb.pop();
        hook(mp, d.y - 1.05, d.yaw, 0.013);
    }

    // Subtle perched crow silhouettes on top sector antennas (Img 3!)
    addPerchedBird(mb, 0.72, 28.25, 0.62, 0.4);
    addPerchedBird(mb, -0.98, 23.68, 0.32, -0.8);

    // Dual aviation beacons + slender lightning rod
    addLightningRod(mb, 0, H, 0, 2.2, false);
    addAviationBeacon(mb, glow.mesh, 0.28, H - 0.15, 0.0, 0.92, false);
    addAviationBeacon(mb, glow.mesh, -0.58, 16.8, 0.0, 0.78, false);

    // Compact twin curbside cabinets
    mb.pushTRS({-1.95, 0.32, 0.0}, {0, kPi * 0.5, 0});
    addBtsCabinet(mb, 1.05, 1.82, 0.82, "comms_cabinet_grey");
    mb.pop();
    addIceBridge(mb, -0.45, 0, -1.75, 0, 2.25, 0.42);

    ex.wires.bakeToMesh(bakedWires.mesh, 4);
    ex.root.children.push_back(std::move(stat));
    ex.root.children.push_back(std::move(glow));
    ex.root.children.push_back(std::move(bakedWires));
    return ex;
}

// ---------------------------------------------------------------------------
// 3. SURVEILLANCE RADAR TOWER (Ref Image 4) — 16 m tapered square lattice +
//    rotating curved white cosecant-squared reflector + backing space-frame!
// ---------------------------------------------------------------------------
inline BuiltExhibit buildSurveillanceRadar() {
    BuiltExhibit ex;
    ex.id = "comms_radar_tower";
    ex.root.name = "Exhibit_SurveillanceRadar";

    ExhibitNode stat{"Static", {}, {}, {}};
    ExhibitNode az{"AzimuthPivot", {0, 14.35, 0}, {}, {}};
    ExhibitNode glow{"BeaconGlow", {}, {}, {}};
    ExhibitNode bakedWires{"BakedWires", {}, {}, {}};
    MeshBuilder& mb = stat.mesh;
    MeshBuilder& am = az.mesh;

    const double towerH = 12.6;
    const double hwBot = 2.65;
    const double hwTop = 2.02;
    auto legHW = [&](double y) { return lerp(hwBot, hwTop, clamp(y / towerH, 0.0, 1.0)); };
    auto corner = [&](int idx, double y) -> Vec3 {
        const double hw = legHW(y);
        const double sx = (idx == 0 || idx == 3) ? -1.0 : 1.0;
        const double sz = (idx == 0 || idx == 1) ? 1.0 : -1.0;
        return {sx * hw, y, sz * hw};
    };

    // Concrete foundation pad + 4 raised anchor piers w/ bolted baseplates
    mb.addBeveledBox("comms_concrete_pad", 7.4, 0.28, 7.4, 0, 0.14, 0, 0.06, "comms_concrete");
    for (int i = 0; i < 4; ++i) {
        const Vec3 c = corner(i, 0.28);
        mb.addBox("comms_concrete_dark", 0.72, 0.34, 0.72, c.x, 0.45, c.z);
        mb.addBox("comms_galv_dark", 0.44, 0.05, 0.44, c.x, 0.64, c.z);
        mb.addStrut("comms_steel_truss", corner(i, 0.64), corner(i, towerH), 0.088, 0.072, 10);
    }

    // 4-bay open galvanized steel X-braced lattice tower (matching Img 4 proportions!)
    const double bayYs[5] = {0.64, 3.85, 7.05, 10.15, towerH};
    for (int b = 0; b < 4; ++b) {
        const double y0 = bayYs[b], y1 = bayYs[b + 1], ym = (y0 + y1) * 0.5;
        for (int f = 0; f < 4; ++f) {
            const int f1 = (f + 1) % 4;
            const Vec3 a0 = corner(f, y0), b0 = corner(f1, y0);
            const Vec3 a1 = corner(f, y1), b1 = corner(f1, y1);
            // Horizontal girt + full X-bracing diagonals + mid horizontal tie on upper bays
            mb.addStrut("comms_galv_steel", a1, b1, 0.044, 0.044, 6);
            mb.addStrut("comms_galv_steel", a0, b1, 0.030, 0.030, 6);
            mb.addStrut("comms_galv_steel", b0, a1, 0.030, 0.030, 6);
            // Central X-node gusset plate disc
            const Vec3 mid = (a0 + b0 + a1 + b1) * 0.25;
            mb.addBox("comms_galv_dark", 0.20, 0.20, 0.08, mid.x, mid.y, mid.z);
            (void)ym;
        }
        // Horizontal plan X-brace every bay for stiffness
        mb.addStrut("comms_galv_dark", corner(0, y1), corner(2, y1), 0.026, 0.026, 5);
        mb.addStrut("comms_galv_dark", corner(1, y1), corner(3, y1), 0.026, 0.026, 5);
    }

    // Mid-level grated rest platform (y = 10.15 m) & cantilevered top service deck (y = 12.6 m)
    const double midW = legHW(10.15) * 2.0 + 0.18;
    mb.addGrateDeck("comms_galv_steel", "comms_steel_dark", midW, midW, 0.14, 0, 10.15, 0, 0.26);
    const double topW = 4.65;
    mb.addGrateDeck("comms_galv_steel", "comms_steel_dark", topW, topW, 0.18, 0, towerH, 0, 0.24);
    // Steel knee brackets beneath cantilevered top platform
    for (int i = 0; i < 4; ++i) {
        const Vec3 c = corner(i, towerH - 0.65);
        const Vec3 o{c.x * 1.15, towerH - 0.08, c.z * 1.15};
        mb.addStrut("comms_galv_dark", c, o, 0.036, 0.036, 6);
    }
    const double rh = topW * 0.5 - 0.06;
    mb.addHandrailLoop("comms_steel_bright", {
        {-rh, towerH + 0.09, rh}, {rh, towerH + 0.09, rh},
        {rh, towerH + 0.09, -rh}, {-rh, towerH + 0.09, -rh},
    }, 1.12, true, 0.14);

    // Internal caged climbing ladder + twin corner waveguide/power conduit ladders
    mb.pushTranslate(0.72, 0, 1.38);
    addCagedLadder(mb, 0.64, towerH + 0.05, 0.42, 0.34, true, 2.4, 0.36);
    mb.pop();
    for (int k = 0; k < 4; ++k) {
        const double ox = -hwBot + 0.28 + k * 0.08;
        mb.addStrut("comms_cable_black", {ox, 0.64, hwBot - 0.22}, {-hwTop + 0.28 + k * 0.08, towerH + 0.2, hwTop - 0.22}, 0.024, 0.024, 5);
    }

    // Rectangular ventilated pedestal gearbox / drive house atop the deck (Img 4!)
    mb.addBeveledBox("comms_radome_grey", 2.08, 1.32, 1.88, 0, towerH + 0.75, 0, 0.05, "comms_galv_steel");
    for (double s : {-1.0, 1.0}) {
        mb.addBox("comms_steel_dark", 0.08, 0.86, 1.08, s * 1.04, towerH + 0.76, 0);
        for (int i = 0; i < 8; ++i) {
            mb.addBox("comms_rru_heatsink", 0.10, 0.04, 0.98, s * 1.05, towerH + 0.42 + i * 0.095, 0);
        }
    }
    mb.addCylinder("comms_steel_dark", 0.88, 0.94, 0.34, 24, 0, towerH + 1.54, 0);
    mb.addBoltRing("comms_steel_bright", 0.86, towerH + 1.71, 0.022, 0.032, 20);
    // 2 corner red obstruction beacons on the safety rail
    addAviationBeacon(mb, glow.mesh, -rh, towerH + 1.22, -rh, 0.72, false);
    addAviationBeacon(mb, glow.mesh, rh, towerH + 1.22, rh, 0.72, false);

    // Subtle simulated flex waveguide/power jumper loops between deck tray & drive house
    ex.wires.addWire({-1.65, towerH + 0.28, 1.45}, {-0.92, towerH + 0.55, 0.78}, 0.026, 1.26, 0.28, 10, 0.65);
    ex.wires.addWire({-1.52, towerH + 0.28, 1.52}, {-0.84, towerH + 0.42, 0.86}, 0.020, 1.32, 0.32, 10, 0.75);

    // --- ARTICULATED AZIMUTH PIVOT (y = 14.35 m): Curved White Cosecant-Squared Radar Reflector! ---
    am.addCylinder("comms_galv_dark", 0.76, 0.84, 0.36, 22, 0, 0.18, 0);
    am.addBeveledBox("comms_galv_steel", 1.85, 0.32, 1.28, 0, 0.48, 0, 0.04);

    // Curved parabolic-bar scanning reflector facing +Z (width ~9.2 m, height ~1.72 m, clipped trapezoid tips!)
    const int nU = 18;
    const int nV = 6;
    const double span = 9.2;
    const double hMid = 1.62;
    const double hTip = 1.18;
    auto surfPt = [&](double u, double v, double backOff = 0.0) -> Vec3 {
        // u in [-1, 1], v in [-1, 1]
        const double x = u * (span * 0.5);
        const double h = lerp(hMid, hTip, std::pow(std::abs(u), 1.6));
        const double y = 1.65 + v * (h * 0.5) + 0.14 * v * v;
        // Parabolic horizontal sweep curving forward (+Z) at tips & slight vertical dish concavity
        const double z = -0.95 + 1.18 * (u * u) + 0.26 * (v * v) - backOff;
        return {x, y, z};
    };

    for (int i = 0; i < nU; ++i) {
        const double u0 = -1.0 + 2.0 * i / nU;
        const double u1 = -1.0 + 2.0 * (i + 1) / nU;
        for (int j = 0; j < nV; ++j) {
            const double v0 = -1.0 + 2.0 * j / nV;
            const double v1 = -1.0 + 2.0 * (j + 1) / nV;
            const Vec3 f00 = surfPt(u0, v0), f10 = surfPt(u1, v0), f11 = surfPt(u1, v1), f01 = surfPt(u0, v1);
            const Vec3 b00 = surfPt(u0, v0, 0.07), b10 = surfPt(u1, v0, 0.07), b11 = surfPt(u1, v1, 0.07), b01 = surfPt(u0, v1, 0.07);
            // Front crisp white reflective face (+Z)
            am.addFlatQuad("comms_radome_white", f00, f10, f11, f01);
            // Rear painted backing panel (-Z)
            am.addFlatQuad("comms_dish_white", b10, b00, b01, b11);
            if (j == 0) am.addFlatQuad("comms_galv_steel", b00, b10, f10, f00);
            if (j + 1 == nV) am.addFlatQuad("comms_galv_steel", f01, f11, b11, b01);
            if (i == 0) am.addFlatQuad("comms_galv_steel", b00, f00, f01, b01);
            if (i + 1 == nU) am.addFlatQuad("comms_galv_steel", f10, b10, b11, f11);
        }
    }

    // Open tubular rear backing space-frame truss behind the curved reflector (Img 4!)
    const int ribs = 10;
    for (int r = 0; r <= ribs; ++r) {
        const double u = -1.0 + 2.0 * r / ribs;
        const Vec3 bot = surfPt(u, -0.95, 0.07);
        const Vec3 top = surfPt(u, 0.95, 0.07);
        const Vec3 spine = surfPt(u, 0.0, lerp(0.92, 0.34, std::abs(u)));
        am.addStrut("comms_steel_bright", bot, spine, 0.026, 0.026, 6);
        am.addStrut("comms_steel_bright", top, spine, 0.026, 0.026, 6);
        am.addStrut("comms_galv_steel", bot, top, 0.024, 0.024, 6);
        if (r < ribs) {
            const double uN = -1.0 + 2.0 * (r + 1) / ribs;
            const Vec3 botN = surfPt(uN, -0.95, 0.07);
            const Vec3 topN = surfPt(uN, 0.95, 0.07);
            const Vec3 spineN = surfPt(uN, 0.0, lerp(0.92, 0.34, std::abs(uN)));
            am.addStrut("comms_steel_bright", spine, spineN, 0.036, 0.036, 6);
            am.addStrut("comms_steel_bright", bot, botN, 0.028, 0.028, 6);
            am.addStrut("comms_steel_bright", top, topN, 0.028, 0.028, 6);
            am.addStrut("comms_galv_steel", bot, spineN, 0.020, 0.020, 5);
            am.addStrut("comms_galv_steel", top, spineN, 0.020, 0.020, 5);
        }
    }
    // Lower cradle struts linking reflector spine down to rotating turntable yoke
    for (double u : {-0.48, -0.18, 0.18, 0.48}) {
        const Vec3 p = surfPt(u, -0.88, 0.14);
        const Vec3 sp = surfPt(u, 0.0, lerp(0.92, 0.34, std::abs(u)));
        const Vec3 base{clamp(u * 1.4, -0.82, 0.82), 0.56, -0.42};
        am.addStrut("comms_steel_truss", base, p, 0.042, 0.036, 6);
        am.addStrut("comms_steel_truss", base, sp, 0.038, 0.034, 6);
    }
    // Forward V-truss boom & offset feed-horn waveguide head (Img 4!)
    const Vec3 feedPos{0.0, 1.56, 2.38};
    for (double s : {-1.0, 1.0}) {
        am.addStrut("comms_steel_bright", {s * 0.72, 0.56, 0.45}, feedPos + Vec3{s * 0.16, -0.14, 0}, 0.034, 0.026, 6);
        am.addStrut("comms_steel_bright", {s * 0.55, 0.82, -0.35}, feedPos + Vec3{s * 0.18, -0.02, 0}, 0.024, 0.020, 5);
        am.addStrut("comms_galv_steel", {s * 0.44, 0.96, 1.15}, {-s * 0.44, 0.96, 1.15}, 0.018, 0.018, 5);
    }
    am.addStrut("comms_steel_dark", {0, 0.58, 0.32}, feedPos + Vec3{0, -0.18, 0}, 0.044, 0.038, 6); // waveguide pipe
    am.addBeveledBox("comms_radome_white", 0.52, 0.48, 0.46, feedPos.x, feedPos.y, feedPos.z, 0.035);
    am.addBox("comms_optic_glass", 0.34, 0.28, 0.04, feedPos.x, feedPos.y + 0.02, feedPos.z - 0.23);
    am.addBox("comms_galv_dark", 0.40, 0.12, 0.32, feedPos.x, feedPos.y - 0.26, feedPos.z);

    ex.wires.bakeToMesh(bakedWires.mesh, 5);
    ex.root.children.push_back(std::move(stat));
    ex.root.children.push_back(std::move(az));
    ex.root.children.push_back(std::move(glow));
    ex.root.children.push_back(std::move(bakedWires));
    return ex;
}

// ---------------------------------------------------------------------------
// 4. MODULAR TELECOM EQUIPMENT KIT — Every individual part on one display plinth!
// ---------------------------------------------------------------------------
inline BuiltExhibit buildEquipmentKit() {
    BuiltExhibit ex;
    ex.id = "comms_equipment_kit";
    ex.root.name = "Exhibit_CommsEquipmentKit";

    ExhibitNode stat{"Static", {}, {}, {}};
    ExhibitNode glow{"BeaconGlow", {}, {}, {}};
    ExhibitNode bakedWires{"BakedWires", {}, {}, {}};
    MeshBuilder& mb = stat.mesh;

    mb.addBeveledBox("comms_concrete_pad", 12.6, 0.24, 5.8, 0, 0.12, 0, 0.05, "comms_concrete");
    // 2 rows of cleanly spaced mounting pedestals showcasing each standalone C++ part
    const double y0 = 0.24;
    // Overhead steel test gantry frame
    for (double sx : {-5.2, -1.7, 1.7, 5.2}) {
        mb.addCylinder("comms_galv_dark", 0.06, 0.065, 3.6, 8, sx, y0 + 1.8, -1.2);
    }
    mb.addStrut("comms_galv_steel", {-5.2, y0 + 3.4, -1.2}, {5.2, y0 + 3.4, -1.2}, 0.05, 0.05, 8);
    mb.addStrut("comms_galv_steel", {-5.2, y0 + 1.6, -1.2}, {5.2, y0 + 1.6, -1.2}, 0.04, 0.04, 8);

    // 1) Tall 4G/5G Sector Antenna
    mb.pushTranslate(-4.1, y0 + 2.1, -1.2);
    const auto p1 = addSectorAntenna(mb, 0.44, 2.65, 0.18, 0.04, 0.24, 6);
    mb.pop();
    for (size_t i = 0; i < p1.size(); ++i) {
        ex.wires.addWire(p1[i], {-3.55 + i * 0.06, y0 + 1.25, -1.05}, 0.016, 1.48, 0.36, 10, 0.9, {0, -0.3, 0.6});
    }
    // 2) 5G Massive MIMO AAU
    mb.pushTranslate(-2.55, y0 + 2.45, -1.2);
    mb.addCylinder("comms_galv_steel", 0.036, 0.036, 1.8, 8, 0, 0, 0);
    const auto p2 = addMassiveMimoAAU(mb, 0.62, 0.98, 0.26, 0.22);
    mb.pop();
    for (const auto& p : p2) ex.wires.addWire(p, {-2.55, y0 + 1.55, -1.12}, 0.015, 1.52, 0.35, 10, 0.9, {0, -0.3, 0.6});

    // 3) Finned RRU / RRH
    mb.pushTranslate(-0.85, y0 + 2.45, -1.2);
    mb.addCylinder("comms_galv_steel", 0.032, 0.032, 1.5, 8, 0, 0, 0);
    const auto p3 = addRRU(mb, 0.42, 0.62, 0.22, 0.16);
    mb.pop();
    for (const auto& p : p3) ex.wires.addWire(p, {-0.85, y0 + 1.70, -1.14}, 0.014, 1.48, 0.28, 8, 0.85, {0, -0.3, 0.5});

    // 4) TMA / Combiner Box
    mb.pushTranslate(0.55, y0 + 2.45, -1.2);
    mb.addCylinder("comms_galv_steel", 0.028, 0.028, 1.2, 8, 0, 0, 0);
    const Vec3 p4 = addTMABox(mb, 0.28, 0.38, 0.14, 0.12);
    mb.pop();
    ex.wires.addWire(p4, {0.55, y0 + 1.75, -1.16}, 0.014, 1.45, 0.24, 8, 0.8);

    // 5) Microwave Backhaul Drum Dish
    mb.pushTranslate(2.65, y0 + 2.45, -1.2);
    mb.addCylinder("comms_galv_steel", 0.042, 0.042, 1.9, 8, 0, 0, 0);
    const Vec3 p5 = addMicrowaveDish(mb, 0.72, 0.28, true);
    mb.pop();
    ex.wires.addWire(p5, {2.65, y0 + 1.55, -1.16}, 0.018, 1.42, 0.32, 10, 0.75);

    // 6) Aviation Beacons (Red & Amber) + Lightning Rod
    mb.addBeveledBox("comms_concrete_dark", 1.02, 1.05, 0.52, 4.42, y0 + 0.525, -1.2, 0.04);
    mb.addCylinder("comms_steel_dark", 0.14, 0.16, 0.08, 12, 4.22, y0 + 1.08, -1.2);
    mb.addCylinder("comms_steel_dark", 0.14, 0.16, 0.08, 12, 4.62, y0 + 1.08, -1.2);
    addAviationBeacon(mb, glow.mesh, 4.22, y0 + 1.12, -1.2, 1.35, false);
    addAviationBeacon(mb, glow.mesh, 4.62, y0 + 1.12, -1.2, 1.35, true);
    addLightningRod(mb, 5.2, y0 + 3.5, -1.2, 2.2, true);

    // Front row: Geodesic Radome, BTS Shelter Cabinet, Caged Ladder segment, Coiled Coax Drum
    mb.addCylinder("comms_concrete_dark", 0.78, 0.86, 0.45, 12, -4.1, y0 + 0.225, 1.35);
    mb.pushTranslate(-4.1, y0 + 1.32, 1.35);
    mb.addGeodesicDome("comms_geodesic_panel", 0.96, 2, "comms_steel_dark", 0.016);
    mb.pop();

    mb.pushTranslate(-1.2, y0, 1.35);
    addBtsCabinet(mb, 1.25, 1.96, 0.92, "comms_cabinet_beige");
    mb.pop();

    mb.pushTranslate(1.5, y0, 1.35);
    addCagedLadder(mb, 0, 3.4, 0.46, 0.34, true, 0.8, 0.38);
    mb.pop();

    // Wooden/steel coax cable spool + hanging slack coil loop
    mb.pushTranslate(3.9, y0, 1.35);
    mb.addCylinder("comms_galv_dark", 0.68, 0.68, 0.08, 18, 0, 0.04, 0);
    mb.addCylinder("comms_cable_black", 0.58, 0.58, 0.78, 18, 0, 0.47, 0);
    mb.addCylinder("comms_galv_dark", 0.68, 0.68, 0.08, 18, 0, 0.90, 0);
    for (int k = 0; k < 7; ++k) {
        mb.pushTranslate(0, 0.14 + k * 0.105, 0);
        mb.addTorusXZ("comms_cable_black", 0.58, 0.036, 20, 6);
        mb.pop();
    }
    mb.pop();
    ex.wires.addSlackCoil({-5.2, y0 + 2.6, -1.05}, {0, 0, 1}, 0.34, 0.42, 0.018, 3, 0.35);

    ex.wires.bakeToMesh(bakedWires.mesh, 5);
    ex.root.children.push_back(std::move(stat));
    ex.root.children.push_back(std::move(glow));
    ex.root.children.push_back(std::move(bakedWires));
    return ex;
}

} // namespace frontier::comms

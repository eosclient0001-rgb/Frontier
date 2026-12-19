#pragma once
// Frontier C++20 Communications & Satellite Exhibits — Reusable Telecom Equipment Parts
// Every component returns its exact world-space coax/power port locations so WireSimulator
// attaches authentic drooping U-shaped drip loops and jumper cables directly to the hardware!

#include "comms_math.hpp"
#include "comms_mesh.hpp"
#include "comms_wire_sim.hpp"

#include <string>
#include <vector>

namespace frontier::comms {

// 4G/5G Tall Rectangular Sector Antenna (Panel Antenna) facing +Z, mounted on a rear pipe at z=0.
// Returns world-space bottom RF coax connector port coordinates.
inline std::vector<Vec3> addSectorAntenna(
    MeshBuilder& mb,
    double width = 0.38,
    double height = 2.45,
    double depth = 0.16,
    double tiltRad = 0.05,   // slight mechanical downtilt toward +Z
    double standoffZ = 0.22,
    int portCount = 6,
    const std::string& radomeMat = "comms_radome_white",
    bool addMountPole = true
) {
    std::vector<Vec3> ports;
    if (addMountPole) {
        mb.addCylinder("comms_galv_steel", 0.036, 0.036, height * 1.12, 8, 0, 0, 0);
    }
    // Dual rear clamp collars + scissor mechanical downtilt scissor brackets
    for (double fy : {-0.38, 0.38}) {
        const double by = fy * height;
        mb.addCylinder("comms_galv_dark", 0.058, 0.058, 0.09, 8, 0, by, 0);
        const double armZ = standoffZ + (fy > 0 ? std::sin(tiltRad) * height * 0.38 : -std::sin(tiltRad) * height * 0.38);
        mb.addStrut("comms_galv_steel", {0, by, 0}, {0, by, armZ}, 0.022, 0.022, 6);
        mb.addBox("comms_galv_dark", width * 0.56, 0.075, 0.045, 0, by, armZ);
        if (fy > 0) {
            // Threaded downtilt turnbuckle rod
            mb.addStrut("comms_steel_bright", {0.06, by + 0.14, 0.02}, {0.06, by, armZ - 0.02}, 0.011, 0.011, 5);
        }
    }
    // Tilted fiberglass radome panel body
    mb.pushTRS({0, 0, standoffZ + depth * 0.5}, {tiltRad, 0, 0});
    mb.addBeveledBox(radomeMat, width, height, depth, 0, 0, 0, 0.024, "comms_radome_grey");
    // Dark anodized rear spine + recessed bottom connector bulkhead plate
    mb.addBox("comms_galv_dark", width * 0.72, height * 0.94, 0.018, 0, 0, -depth * 0.5 - 0.008);
    mb.addBox("comms_steel_dark", width * 0.90, 0.055, depth * 0.88, 0, -height * 0.5 + 0.02, 0);
    mb.addBox("comms_steel_dark", width * 0.88, 0.040, depth * 0.86, 0, height * 0.5 - 0.015, 0);
    // Subtle vertical side seam trim strips
    for (double s : {-1.0, 1.0}) {
        mb.addBox("comms_radome_grey", 0.012, height * 0.96, depth * 0.25, s * (width * 0.5 - 0.004), 0, -depth * 0.28);
    }
    // RET (Remote Electrical Tilt) actuator cylinder & bottom RF coax ports
    mb.addCylinder("comms_steel_bright", 0.020, 0.020, 0.11, 6, -width * 0.30, -height * 0.5 - 0.055, -depth * 0.22);
    const int n = std::max(2, portCount);
    for (int i = 0; i < n; ++i) {
        const double fx = (n == 1) ? 0.0 : (static_cast<double>(i) / (n - 1) - 0.5);
        const double px = fx * width * 0.72;
        const double pz = ((i % 2) == 0 ? 0.20 : -0.18) * depth;
        mb.addCylinder("comms_steel_bright", 0.014, 0.014, 0.048, 6, px, -height * 0.5 - 0.024, pz);
        ports.push_back(mb.toWorld({px, -height * 0.5 - 0.050, pz}));
    }
    mb.pop();
    return ports;
}

// Compact 5G Massive MIMO AAU (Active Antenna Unit) facing +Z with dense finned rear/side heatsink!
inline std::vector<Vec3> addMassiveMimoAAU(
    MeshBuilder& mb,
    double width = 0.52,
    double height = 0.86,
    double depth = 0.22,
    double standoffZ = 0.20,
    const std::string& radomeMat = "comms_radome_white"
) {
    std::vector<Vec3> ports;
    for (double fy : {-0.28, 0.28}) {
        mb.addStrut("comms_galv_steel", {0, fy * height, 0}, {0, fy * height, standoffZ}, 0.020, 0.020, 6);
    }
    mb.pushTRS({0, 0, standoffZ + depth * 0.5}, {0.06, 0, 0});
    mb.addBeveledBox(radomeMat, width, height, depth * 0.62, 0, 0, depth * 0.18, 0.024);
    // Dark finned aluminum heatsink backplate + louvered flank grilles (Img 1 & 2!)
    mb.addBox("comms_rru_heatsink", width * 0.94, height * 0.94, depth * 0.42, 0, 0, -depth * 0.28);
    const int fins = 8;
    for (int i = 0; i < fins; ++i) {
        const double fx = (static_cast<double>(i) / (fins - 1) - 0.5) * width * 0.86;
        mb.addBox("comms_steel_dark", 0.012, height * 0.92, depth * 0.26, fx, 0, -depth * 0.52);
    }
    // Signature twin perforated grey flank strips + small blue vendor badge on front (Img 1!)
    for (double s : {-1.0, 1.0}) {
        mb.addBox("comms_rru_heatsink", width * 0.20, height * 0.72, 0.016, s * width * 0.34, 0.02, depth * 0.49);
    }
    mb.addBox("comms_label_blue", 0.095, 0.032, 0.012, 0, -height * 0.22, depth * 0.495);
    mb.addBox("comms_steel_dark", width * 0.84, 0.048, depth * 0.72, 0, -height * 0.5 + 0.01, -0.02);
    for (int i = 0; i < 4; ++i) {
        const double px = (static_cast<double>(i) / 3.0 - 0.5) * width * 0.64;
        mb.addCylinder("comms_steel_bright", 0.014, 0.014, 0.042, 6, px, -height * 0.5 - 0.022, -0.02);
        ports.push_back(mb.toWorld({px, -height * 0.5 - 0.048, -0.02}));
    }
    mb.pop();
    return ports;
}

// Remote Radio Unit / Head (RRU / RRH) transceiver box with side cooling fins & bottom fiber/RF glands.
inline std::vector<Vec3> addRRU(
    MeshBuilder& mb,
    double w = 0.36, double h = 0.52, double d = 0.18,
    double standoffZ = 0.14
) {
    std::vector<Vec3> ports;
    mb.addStrut("comms_galv_steel", {0, h * 0.24, 0}, {0, h * 0.24, standoffZ}, 0.016, 0.016, 5);
    mb.addStrut("comms_galv_steel", {0, -h * 0.24, 0}, {0, -h * 0.24, standoffZ}, 0.016, 0.016, 5);
    mb.pushTranslate(0, 0, standoffZ + d * 0.5);
    mb.addBeveledBox("comms_cabinet_beige", w, h, d, 0, 0, 0, 0.018, "comms_radome_grey");
    for (double s : {-1.0, 1.0}) {
        for (int k = 0; k < 5; ++k) {
            const double fz = (static_cast<double>(k) / 4.0 - 0.5) * d * 0.72;
            mb.addBox("comms_rru_heatsink", 0.016, h * 0.84, 0.014, s * (w * 0.5 + 0.006), 0, fz);
        }
    }
    // Front twin vent slots + bottom port shroud
    mb.addBox("comms_rru_heatsink", w * 0.68, 0.022, 0.012, 0, h * 0.26, d * 0.5);
    mb.addBox("comms_rru_heatsink", w * 0.68, 0.022, 0.012, 0, h * 0.19, d * 0.5);
    mb.addBox("comms_steel_dark", w * 0.82, 0.045, d * 0.80, 0, -h * 0.5 + 0.01, 0);
    for (int i = 0; i < 4; ++i) {
        const double px = (static_cast<double>(i) / 3.0 - 0.5) * w * 0.58;
        mb.addCylinder("comms_steel_bright", 0.012, 0.012, 0.036, 6, px, -h * 0.5 - 0.018, 0);
        ports.push_back(mb.toWorld({px, -h * 0.5 - 0.042, 0}));
    }
    mb.pop();
    return ports;
}

// Compact TMA / RET / Combiner Diplexer Canister.
inline Vec3 addTMABox(MeshBuilder& mb, double w = 0.22, double h = 0.30, double d = 0.11, double standoffZ = 0.10) {
    mb.addStrut("comms_galv_steel", {0, 0, 0}, {0, 0, standoffZ}, 0.014, 0.014, 5);
    mb.addBeveledBox("comms_cabinet_grey", w, h, d, 0, 0, standoffZ + d * 0.5, 0.012);
    mb.addBox("comms_rru_heatsink", w * 0.86, h * 0.16, d * 0.86, 0, -h * 0.48, standoffZ + d * 0.5);
    return mb.toWorld({0, -h * 0.58, standoffZ + d * 0.5});
}

// Circular Point-to-Point Microwave Backhaul Drum Dish facing +Z (with radome shroud & rear ODU).
inline Vec3 addMicrowaveDish(MeshBuilder& mb, double radius = 0.52, double standoffZ = 0.28, bool addOdu = true) {
    mb.addStrut("comms_galv_steel", {0, 0, 0}, {0, 0, standoffZ}, 0.028, 0.028, 8);
    // Azimuth/elevation adjustment bracket
    mb.addBox("comms_galv_dark", radius * 0.52, radius * 0.48, 0.12, 0, 0, standoffZ);
    mb.pushTRS({0, 0, standoffZ + 0.14}, {kPi * 0.5, 0, 0});
    // Tapered rear aluminum parabolic reflector bucket
    mb.addCylinder("comms_galv_steel", radius, radius * 0.38, radius * 0.42, 22, 0, 0.0, 0, false, true, true);
    // Cylindrical shielded radome rim drum
    mb.addCylinder("comms_radome_grey", radius * 1.02, radius, radius * 0.34, 24, 0, radius * 0.36, 0, true, false, true, "comms_radome_warm");
    // Dark weather-seal clamping band around radome face
    mb.addTorusXZ("comms_steel_dark", radius * 1.02, 0.018, 24, 6);
    mb.pop();
    // Slight forward shift for drum clamp ring
    mb.pushTRS({0, 0, standoffZ + 0.14 + radius * 0.52}, {kPi * 0.5, 0, 0});
    mb.addTorusXZ("comms_galv_dark", radius * 1.02, 0.016, 22, 6);
    mb.pop();
    if (addOdu) {
        mb.addBeveledBox("comms_cabinet_grey", radius * 0.42, radius * 0.42, 0.14, 0, 0, standoffZ - 0.08, 0.014);
        mb.addBox("comms_rru_heatsink", radius * 0.38, radius * 0.38, 0.04, 0, 0, standoffZ - 0.16);
    }
    return mb.toWorld({0, -radius * 0.24, standoffZ - 0.08});
}

// Red/Amber Aviation Obstruction Fresnel Beacon with REAL translucent physical glass dome over glowing filament!
inline void addAviationBeacon(MeshBuilder& staticMb, MeshBuilder& glowMb, double x, double y, double z, double scale = 1.0, bool amber = false) {
    const double s = scale;
    staticMb.pushTranslate(x, y, z);
    staticMb.addCylinder("comms_galv_dark", 0.045 * s, 0.055 * s, 0.22 * s, 10, 0, 0.11 * s, 0);
    staticMb.addCylinder("comms_steel_dark", 0.13 * s, 0.14 * s, 0.09 * s, 16, 0, 0.24 * s, 0);
    staticMb.addBoltRing("comms_steel_bright", 0.115 * s, 0.285 * s, 0.010 * s, 0.012 * s, 8);
    // Outer translucent Fresnel physical glass globe + ribs
    const std::string gMat = amber ? "comms_amber_glass" : "comms_beacon_glass";
    const std::string eMat = amber ? "comms_amber_emitter" : "comms_beacon_emitter";
    staticMb.addCylinder(gMat, 0.105 * s, 0.115 * s, 0.19 * s, 18, 0, 0.38 * s, 0, false, false, true);
    staticMb.pushTranslate(0, 0.475 * s, 0);
    staticMb.addSphere(gMat, 0.105 * s, 8, 16, 0, true);
    staticMb.pop();
    for (int k = 0; k < 3; ++k) {
        staticMb.pushTranslate(0, (0.33 + k * 0.055) * s, 0);
        staticMb.addTorusXZ(gMat, 0.114 * s, 0.008 * s, 16, 5);
        staticMb.pop();
    }
    staticMb.pop();

    // Inner glowing emitter core on separate BeaconGlow node so WebGL can pulse intensity cleanly!
    glowMb.pushTranslate(x, y + 0.39 * s, z);
    glowMb.addCylinder(eMat, 0.048 * s, 0.052 * s, 0.13 * s, 12, 0, 0, 0);
    glowMb.addSphere(eMat, 0.052 * s, 6, 12, 0.065 * s, true);
    glowMb.pop();
}

// Tapered Lightning Rod / Omnidirectional Whip Mast.
inline void addLightningRod(MeshBuilder& mb, double x, double y, double z, double h = 2.6, bool crossBars = false) {
    mb.addCylinder("comms_steel_bright", 0.008, 0.026, h, 8, x, y + h * 0.5, z);
    mb.addCylinder("comms_copper_ground", 0.012, 0.018, 0.35, 8, x, y + h - 0.12, z);
    if (crossBars) {
        for (double fy : {0.55, 0.82}) {
            const double cy = y + h * fy;
            mb.addStrut("comms_steel_bright", {x - 0.28, cy, z}, {x + 0.28, cy, z}, 0.009, 0.009, 5);
            mb.addStrut("comms_steel_bright", {x, cy, z - 0.28}, {x, cy, z + 0.28}, 0.009, 0.009, 5);
        }
    }
}

// Climbing Ladder with optional OSHA safety-cage hoops & vertical strap bars (facing +Z at local z=0).
inline void addCagedLadder(
    MeshBuilder& mb,
    double y0, double y1,
    double width = 0.44,
    double rungStep = 0.34,
    bool cage = true,
    double cageStartY = 2.4,
    double cageR = 0.38,
    const std::string& mat = "comms_galv_steel"
) {
    const double h = y1 - y0;
    if (h <= 0.1) return;
    const double hw = width * 0.5;
    for (double s : {-1.0, 1.0}) {
        mb.addCylinder(mat, 0.018, 0.018, h, 6, s * hw, (y0 + y1) * 0.5, 0);
    }
    const int rungs = std::max(2, static_cast<int>(h / rungStep));
    for (int i = 0; i <= rungs; ++i) {
        const double ry = y0 + (static_cast<double>(i) / rungs) * h;
        mb.addStrut(mat, {-hw, ry, 0}, {hw, ry, 0}, 0.011, 0.011, 5);
    }
    if (!cage || y1 <= cageStartY + 0.4) return;
    const double cy0 = std::max(y0, cageStartY);
    const double hoopStep = 1.12;
    const int hoops = std::max(2, static_cast<int>((y1 - cy0) / hoopStep));
    const double cz = cageR * 0.78;
    for (int i = 0; i <= hoops; ++i) {
        const double hy = cy0 + (static_cast<double>(i) / hoops) * (y1 - cy0);
        const int segs = 10;
        for (int s = 0; s < segs; ++s) {
            const double a0 = -kPi * 0.65 + (static_cast<double>(s) / segs) * kPi * 1.30;
            const double a1 = -kPi * 0.65 + (static_cast<double>(s + 1) / segs) * kPi * 1.30;
            mb.addStrut(mat, {std::sin(a0) * cageR, hy, cz + std::cos(a0) * cageR},
                        {std::sin(a1) * cageR, hy, cz + std::cos(a1) * cageR}, 0.011, 0.011, 4);
        }
    }
    // 5 vertical cage strap bars connecting the hoops
    for (int b = 0; b < 5; ++b) {
        const double a = -kPi * 0.56 + (static_cast<double>(b) / 4.0) * kPi * 1.12;
        const double bx = std::sin(a) * cageR;
        const double bz = cz + std::cos(a) * cageR;
        mb.addCylinder(mat, 0.010, 0.010, y1 - cy0, 4, bx, (cy0 + y1) * 0.5, bz);
    }
}

// Ground-level Base Transceiver Station (BTS) / Rectifier Shelter Cabinet (resting on y=0).
inline void addBtsCabinet(MeshBuilder& mb, double w = 1.15, double h = 1.85, double d = 0.88, const std::string& bodyMat = "comms_cabinet_beige") {
    mb.addBox("comms_concrete_dark", w + 0.16, 0.14, d + 0.16, 0, 0.07, 0);
    mb.addBeveledBox(bodyMat, w, h, d, 0, 0.14 + h * 0.5, 0, 0.025, "comms_radome_grey");
    // Overhanging rain hood solar roof cap
    mb.addBox("comms_galv_steel", w + 0.10, 0.06, d + 0.14, 0, 0.14 + h + 0.03, 0.02);
    // Double door seam & recessed latch handle on +Z
    mb.addBox("comms_steel_dark", 0.014, h * 0.88, 0.012, 0, 0.14 + h * 0.5, d * 0.5 + 0.004);
    mb.addBox("comms_steel_dark", 0.038, 0.16, 0.026, 0.06, 0.14 + h * 0.52, d * 0.5 + 0.012);
    // HVAC louver grille on lower door + status LED strip
    for (int i = 0; i < 6; ++i) {
        mb.addBox("comms_rru_heatsink", w * 0.36, 0.020, 0.014, -w * 0.24, 0.42 + i * 0.055, d * 0.5 + 0.006);
    }
    mb.addBox("comms_led_green", 0.045, 0.018, 0.012, w * 0.26, 0.14 + h * 0.78, d * 0.5 + 0.008);
    mb.addBox("comms_hazard_yellow", 0.12, 0.10, 0.010, w * 0.26, 0.14 + h * 0.64, d * 0.5 + 0.006);
    // Side-mounted compact AC heat-exchanger box
    mb.addBeveledBox("comms_cabinet_grey", 0.24, 0.68, 0.48, w * 0.5 + 0.12, 0.14 + h * 0.62, 0, 0.018);
    mb.addCylinder("comms_rru_heatsink", 0.16, 0.16, 0.03, 12, w * 0.5 + 0.24, 0.14 + h * 0.62, 0, true, false, false);
}

// Overhead horizontal Ice Bridge cable tray spanning from a to b at elevation y.
inline void addIceBridge(MeshBuilder& mb, double x0, double z0, double x1, double z1, double y = 2.65, double w = 0.56) {
    const Vec3 a{x0, y, z0}, b{x1, y, z1};
    const Vec3 d = b - a;
    const double len = length(d);
    if (len < 0.2) return;
    const double yaw = std::atan2(d.x, d.z);
    mb.pushTRS((a + b) * 0.5, {0, yaw, 0});
    mb.addBox("comms_galv_steel", w, 0.045, len, 0, 0, 0);
    for (double s : {-1.0, 1.0}) {
        mb.addBox("comms_galv_dark", 0.045, 0.14, len, s * (w * 0.5 - 0.02), 0.07, 0);
    }
    const int rungs = std::max(2, static_cast<int>(len / 0.42));
    for (int i = 0; i <= rungs; ++i) {
        const double rz = (static_cast<double>(i) / rungs - 0.5) * len;
        mb.addBox("comms_steel_dark", w - 0.04, 0.024, 0.035, 0, -0.06, rz);
    }
    // 6 heavy black coaxial feeder trunk cables running atop the ice bridge
    for (int c = 0; c < 6; ++c) {
        const double cx = (static_cast<double>(c) / 5.0 - 0.5) * (w - 0.14);
        mb.addStrut("comms_cable_black", {cx, -0.10, -len * 0.5}, {cx, -0.10, len * 0.5}, 0.024, 0.024, 5);
    }
    // Support posts every ~2.2 m
    const int posts = std::max(2, static_cast<int>(std::ceil(len / 2.2)) + 1);
    for (int p = 0; p < posts; ++p) {
        const double pz = (static_cast<double>(p) / (posts - 1) - 0.5) * (len - 0.3);
        mb.addCylinder("comms_galv_dark", 0.045, 0.048, y, 8, 0, -y * 0.5, pz);
        mb.addBox("comms_galv_steel", w + 0.12, 0.06, 0.10, 0, -0.04, pz);
    }
    mb.pop();
}

// Tiny crisp crow/raven silhouette perched on top of an antenna (subtle scale cue from Img 3!).
inline void addPerchedBird(MeshBuilder& mb, double x, double y, double z, double yaw = 0.0) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addBox("comms_bird_dark", 0.09, 0.12, 0.24, 0, 0.10, 0);
    mb.addBox("comms_bird_dark", 0.075, 0.085, 0.10, 0, 0.18, 0.11);
    mb.addBox("comms_bird_dark", 0.025, 0.022, 0.07, 0, 0.18, 0.18);
    mb.pushTRS({0, 0.07, -0.16}, {-0.38, 0, 0});
    mb.addBox("comms_bird_dark", 0.065, 0.018, 0.16, 0, 0, 0);
    mb.pop();
    mb.pop();
}

} // namespace frontier::comms

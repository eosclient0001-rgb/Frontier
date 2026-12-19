#pragma once
// Frontier C++20 Construction Equipment, Scaffolding, Rebar Cages & Tower Cranes
// Modeled directly after user reference images 1–5:
//   - Protruding RC column & shear-wall rebar starter cages (vertical bars + stirrup hoops)
//   - Dense orange & yellow telescopic Acrow shoring props + timber H20 formwork beams
//   - Perimeter guardrails, translucent orange safety debris netting & cantilever catch fans
//   - Modular galvanized ringlock/H-frame facade scaffolding with terracotta-red toe-boards
//   - Hammerhead tower cranes (Red-Orange, Potain Yellow, Cobalt Blue) with slab tie-in struts,
//     climbing cage, A-frame cathead, pendant tie-rods, triangular lattice jib, glazed cab,
//     counterweights, animated `CraneSlewPivot_*` & `CraneTrolleyPivot_*` + hanging hook
//   - Red articulated folding concrete placing boom on yellow lattice pedestal
//   - External galvanized Alimak-style construction hoist mast & double cage car
//   - Ground-level site gear (hoarding, rebar bundles, timber crates, skip, site office)
//   - Toppled/snapped tower crane for the Nuclear / Apocalypse City scene

#include "comms_math.hpp"
#include "comms_mesh.hpp"

#include <algorithm>
#include <cmath>
#include <string>
#include <vector>

namespace frontier::bldg {

using namespace frontier::comms;

// ---------------------------------------------------------------------------
// 1. Rebar Starter Cages (ONLY emitted on active construction tops!)
// ---------------------------------------------------------------------------
inline void addRebarCageColumn(MeshBuilder& mb, double cx, double yBase, double cz,
                               double w, double d, double h, int nx = 3, int nz = 3,
                               double stirrupStep = 0.48, bool rustMix = true) {
    const double hx = std::max(0.06, w * 0.5 - 0.045);
    const double hz = std::max(0.06, d * 0.5 - 0.045);
    const double rV = 0.016;
    const double rH = 0.011;
    const std::string mV = rustMix ? "bldg_rebar_dark" : "bldg_rebar_rust";
    const std::string mH = "bldg_rebar_rust";

    // Perimeter longitudinal vertical bars
    for (int ix = 0; ix < nx; ++ix) {
        const double x = cx + ((nx == 1) ? 0.0 : lerp(-hx, hx, static_cast<double>(ix) / (nx - 1)));
        for (int iz = 0; iz < nz; ++iz) {
            if (ix > 0 && ix < nx - 1 && iz > 0 && iz < nz - 1) continue;
            const double z = cz + ((nz == 1) ? 0.0 : lerp(-hz, hz, static_cast<double>(iz) / (nz - 1)));
            // Slight realistic stagger at top lap-splice height
            const double dh = ((ix + iz) % 2 == 0) ? 0.0 : -0.18;
            mb.addBar4(mV, {x, yBase, z}, {x, yBase + std::max(0.5, h + dh), z}, rV);
        }
    }
    // Horizontal rectangular stirrup hoops (concentrated on lower 65% where tied)
    const double hoopTop = yBase + h * 0.68;
    for (double y = yBase + 0.14; y <= hoopTop; y += stirrupStep) {
        const Vec3 p0{cx - hx, y, cz - hz}, p1{cx + hx, y, cz - hz};
        const Vec3 p2{cx + hx, y, cz + hz}, p3{cx - hx, y, cz + hz};
        mb.addBar4(mH, p0, p1, rH);
        mb.addBar4(mH, p1, p2, rH);
        mb.addBar4(mH, p2, p3, rH);
        mb.addBar4(mH, p3, p0, rH);
    }
}

inline void addRebarCageWall(MeshBuilder& mb, const Vec3& a, const Vec3& b, double yBase,
                             double thickness, double h, double barStep = 0.44) {
    const Vec3 d = b - a;
    const double len = length(d);
    if (len < 0.25) return;
    const Vec3 tang = d / len;
    const Vec3 norm{-tang.z, 0, tang.x};
    const double off = std::max(0.04, thickness * 0.5 - 0.04);
    const int n = std::max(2, static_cast<int>(std::round(len / barStep)) + 1);
    for (int i = 0; i < n; ++i) {
        const Vec3 base = lerp(a, b, static_cast<double>(i) / (n - 1));
        const double dh = (i % 2 == 0) ? 0.0 : -0.15;
        mb.addBar4("bldg_rebar_dark", {base.x + norm.x * off, yBase, base.z + norm.z * off},
                   {base.x + norm.x * off, yBase + h + dh, base.z + norm.z * off}, 0.014);
        mb.addBar4("bldg_rebar_dark", {base.x - norm.x * off, yBase, base.z - norm.z * off},
                   {base.x - norm.x * off, yBase + h - dh * 0.5, base.z - norm.z * off}, 0.014);
    }
    for (double y = yBase + 0.22; y <= yBase + h * 0.62; y += 0.48) {
        mb.addBar4("bldg_rebar_rust", {a.x + norm.x * off, y, a.z + norm.z * off},
                   {b.x + norm.x * off, y, b.z + norm.z * off}, 0.010);
        mb.addBar4("bldg_rebar_rust", {a.x - norm.x * off, y, a.z - norm.z * off},
                   {b.x - norm.x * off, y, b.z - norm.z * off}, 0.010);
    }
}

// ---------------------------------------------------------------------------
// 2. Telescopic Acrow Shoring Props & H20 Timber Formwork (Images 1–3)
// ---------------------------------------------------------------------------
inline void addAcrowProp(MeshBuilder& mb, double x, double yBot, double yTop, double z,
                         const std::string& sleeveMat, bool tripod = false) {
    const double h = yTop - yBot;
    if (h < 0.4) return;
    const double yMid = yBot + h * 0.54;
    // Outer painted lower sleeve + silver inner threaded extension tube + U-head fork
    mb.addBar4(sleeveMat, {x, yBot, z}, {x, yMid, z}, 0.032);
    mb.addBar4("bldg_scaffold_galv", {x, yMid, z}, {x, yTop - 0.06, z}, 0.022);
    mb.addBoxI(sleeveMat, 0.14, 0.05, 0.14, x, yTop - 0.025, z);
    if (tripod) {
        for (int k = 0; k < 3; ++k) {
            const double a = k * (kTwoPi / 3.0) + 0.3;
            mb.addBar4(sleeveMat, {x + std::cos(a) * 0.34, yBot, z + std::sin(a) * 0.34},
                       {x, yBot + 0.58, z}, 0.018);
        }
    }
}

inline void addShoringFloor(MeshBuilder& mb, double w, double d, double yBot, double yTop,
                            const std::string& propMat, bool dense = true) {
    const double hx = w * 0.5 - 0.45;
    const double hz = d * 0.5 - 0.45;
    const double step = dense ? 1.55 : 2.35;
    const int nx = std::max(2, static_cast<int>(std::round((hx * 2.0) / step)) + 1);
    const int nz = std::max(2, static_cast<int>(std::round((hz * 2.0) / step)) + 1);
    for (int ix = 0; ix < nx; ++ix) {
        const double x = lerp(-hx, hx, static_cast<double>(ix) / (nx - 1));
        for (int iz = 0; iz < nz; ++iz) {
            const bool edge = (ix == 0 || ix == nx - 1 || iz == 0 || iz == nz - 1);
            // Keep perimeter & alternating interior lines dense for authentic silhouette at modest tri count
            if (!edge && ((ix + iz) % 2 != 0)) continue;
            const double z = lerp(-hz, hz, static_cast<double>(iz) / (nz - 1));
            addAcrowProp(mb, x, yBot, yTop - 0.16, z, propMat, edge && ((ix + iz) % 2 == 0));
        }
    }
    // Primary H20 timber/aluminum formwork ledger beams running along X beneath the curing slab
    for (int iz = 0; iz < nz; ++iz) {
        const double z = lerp(-hz, hz, static_cast<double>(iz) / (nz - 1));
        mb.addBoxI("bldg_formwork_wood", w + 0.4, 0.14, 0.10, 0, yTop - 0.09, z);
    }
    // Perimeter plywood formwork edge skirt
    mb.addBoxI("bldg_formwork_wood", w + 0.25, 0.28, 0.05, 0, yTop + 0.08, d * 0.5 + 0.10);
    mb.addBoxI("bldg_formwork_wood", w + 0.25, 0.28, 0.05, 0, yTop + 0.08, -d * 0.5 - 0.10);
    mb.addBoxI("bldg_formwork_wood", 0.05, 0.28, d + 0.25, w * 0.5 + 0.10, yTop + 0.08, 0);
    mb.addBoxI("bldg_formwork_wood", 0.05, 0.28, d + 0.25, -w * 0.5 - 0.10, yTop + 0.08, 0);
}

// Perimeter guardrails + bright-orange safety debris netting (Image 1)
inline void addEdgeProtection(MeshBuilder& mb, double w, double d, double ySlab, bool orangeNet, bool loadingBay = false) {
    const double hx = w * 0.5 - 0.08;
    const double hz = d * 0.5 - 0.08;
    const double h = 1.12;
    auto railSide = [&](const Vec3& a, const Vec3& b) {
        const double len = length(b - a);
        const int posts = std::max(2, static_cast<int>(std::round(len / 2.2)) + 1);
        for (int i = 0; i < posts; ++i) {
            const Vec3 p = lerp(a, b, static_cast<double>(i) / (posts - 1));
            mb.addBar4("bldg_shore_orange", {p.x, ySlab, p.z}, {p.x, ySlab + h, p.z}, 0.022);
        }
        mb.addBar4("bldg_shore_orange", {a.x, ySlab + h, a.z}, {b.x, ySlab + h, b.z}, 0.022);
        mb.addBar4("bldg_shore_orange", {a.x, ySlab + h * 0.52, a.z}, {b.x, ySlab + h * 0.52, b.z}, 0.018);
        if (orangeNet) {
            mb.addQuad4("bldg_net_orange",
                        {a.x, ySlab + 0.04, a.z}, {b.x, ySlab + 0.04, b.z},
                        {b.x, ySlab + h * 0.96, b.z}, {a.x, ySlab + h * 0.96, a.z});
        }
    };
    railSide({-hx, 0, hz}, {hx, 0, hz});
    railSide({hx, 0, -hz}, {-hx, 0, -hz});
    railSide({hx, 0, hz}, {hx, 0, -hz});
    railSide({-hx, 0, -hz}, {-hx, 0, hz});

    // Optional projecting orange cantilever loading bay / skip platform (Image 1 right side!)
    if (loadingBay) {
        const double bx = hx * 0.35, bz = hz + 0.95;
        mb.addBoxI("bldg_shore_orange", 2.4, 0.14, 1.9, bx, ySlab + 0.02, bz);
        mb.addBoxI("bldg_shore_orange", 0.08, 1.25, 1.9, bx - 1.16, ySlab + 0.68, bz);
        mb.addBoxI("bldg_shore_orange", 0.08, 1.25, 1.9, bx + 1.16, ySlab + 0.68, bz);
        mb.addBar4("bldg_frame_dark", {bx - 1.16, ySlab + 0.02, bz + 0.88}, {bx - 1.16, ySlab + 2.4, hz - 0.8}, 0.026);
        mb.addBar4("bldg_frame_dark", {bx + 1.16, ySlab + 0.02, bz + 0.88}, {bx + 1.16, ySlab + 2.4, hz - 0.8}, 0.026);
    }
}

// ---------------------------------------------------------------------------
// 3. Modular Galvanized Facade Scaffolding w/ Terracotta-Red Toe-Boards (Img 5)
// ---------------------------------------------------------------------------
// Draws a multi-lift scaffold run along local +X from x0..x1 at z = 0..depth, y = yBase..yTop.
inline void addScaffoldRun(MeshBuilder& mb, double x0, double x1, double yBase, double yTop,
                           double depth = 1.05, double bayW = 2.45, double liftH = 2.15) {
    const double len = x1 - x0;
    const double totH = yTop - yBase;
    if (len < 1.0 || totH < 1.0) return;
    const int nb = std::max(1, static_cast<int>(std::round(len / bayW)));
    const int nl = std::max(1, static_cast<int>(std::round(totH / liftH)));
    const double dx = len / nb;
    const double dy = totH / nl;

    // Vertical standards (inner z=0, outer z=depth) + base jacks
    for (int i = 0; i <= nb; ++i) {
        const double x = x0 + i * dx;
        mb.addBar4("bldg_scaffold_galv", {x, yBase, 0.0}, {x, yTop + 1.15, 0.0}, 0.026);
        mb.addBar4("bldg_scaffold_galv", {x, yBase, depth}, {x, yTop + 1.15, depth}, 0.026);
        mb.addBoxI("bldg_formwork_wood", 0.22, 0.05, depth + 0.22, x, yBase + 0.025, depth * 0.5);
    }
    // Lifts: steel deck planks, transoms, twin guardrails, terracotta-red toe-boards, diagonal braces
    for (int l = 1; l <= nl; ++l) {
        const double y = yBase + l * dy;
        // Continuous horizontal ledgers & outer guardrails
        mb.addBar4("bldg_scaffold_galv", {x0, y, 0.0}, {x1, y, 0.0}, 0.022);
        mb.addBar4("bldg_scaffold_galv", {x0, y, depth}, {x1, y, depth}, 0.022);
        mb.addBar4("bldg_scaffold_galv", {x0, y + 1.02, depth}, {x1, y + 1.02, depth}, 0.022);
        mb.addBar4("bldg_scaffold_galv", {x0, y + 0.52, depth}, {x1, y + 0.52, depth}, 0.017);
        // Steel perforated deck plank
        mb.addBoxI("bldg_scaffold_galv", len - 0.06, 0.055, depth - 0.14, (x0 + x1) * 0.5, y - 0.01, depth * 0.5);
        // Iconic terracotta-red wooden toe-board (Image 5!)
        mb.addBoxI("bldg_toeboard_red", len - 0.04, 0.17, 0.032, (x0 + x1) * 0.5, y + 0.095, depth - 0.03);
        // Transoms & alternating X-facade diagonal sway braces
        for (int i = 0; i <= nb; ++i) {
            const double x = x0 + i * dx;
            mb.addBar4("bldg_scaffold_galv", {x, y, 0.0}, {x, y, depth}, 0.020);
            if (i < nb && ((i + l) % 2 == 0)) {
                mb.addBar4("bldg_scaffold_galv", {x, y - dy, depth}, {x + dx, y, depth}, 0.018);
            }
        }
        // Internal diagonal access ladder in bay 0
        if (nb >= 1) {
            const double lx0 = x0 + 0.45, lx1 = x0 + dx - 0.45;
            mb.addBar4("bldg_scaffold_galv", {lx0, y - dy, depth * 0.42}, {lx1, y, depth * 0.42}, 0.016);
            mb.addBar4("bldg_scaffold_galv", {lx0, y - dy, depth * 0.68}, {lx1, y, depth * 0.68}, 0.016);
        }
    }
    // Top lift end tie-bars
    for (int i : {0, nb}) {
        const double x = x0 + i * dx;
        mb.addBar4("bldg_scaffold_galv", {x, yTop + 1.02, 0.0}, {x, yTop + 1.02, depth}, 0.020);
    }
}

// ---------------------------------------------------------------------------
// 4. Square Lattice Mast Helper (shared by Tower Cranes, Hoists & Pump Booms)
// ---------------------------------------------------------------------------
inline void addSquareLatticeMast(MeshBuilder& mb, const std::string& mat,
                                 const Vec3& base, double h, double w, int bays,
                                 double rChord = 0.075, double rDiag = 0.036, bool xBrace = false) {
    const double hw = w * 0.5;
    const Vec3 off[4] = {{-hw, 0, -hw}, {hw, 0, -hw}, {hw, 0, hw}, {-hw, 0, hw}};
    for (int c = 0; c < 4; ++c) {
        mb.addBar4(mat, base + off[c], base + off[c] + Vec3{0, h, 0}, rChord, true);
    }
    const double dy = h / std::max(1, bays);
    for (int b = 0; b <= bays; ++b) {
        const double y = base.y + b * dy;
        for (int c = 0; c < 4; ++c) {
            const Vec3 p0{base.x + off[c].x, y, base.z + off[c].z};
            const Vec3 p1{base.x + off[(c + 1) % 4].x, y, base.z + off[(c + 1) % 4].z};
            mb.addBar4(mat, p0, p1, rDiag);
            if (b < bays) {
                const Vec3 q0 = p0 + Vec3{0, dy, 0};
                const Vec3 q1 = p1 + Vec3{0, dy, 0};
                if ((b + c) % 2 == 0) mb.addBar4(mat, p0, q1, rDiag * 0.9);
                else mb.addBar4(mat, p1, q0, rDiag * 0.9);
                if (xBrace) {
                    if ((b + c) % 2 == 0) mb.addBar4(mat, p1, q0, rDiag * 0.78);
                    else mb.addBar4(mat, p0, q1, rDiag * 0.78);
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// 5. High-Detail Hammerhead Tower Crane (Red-Orange / Potain Yellow / Cobalt Blue)
//    Features cruciform steel undercarriage, stacked ballast blocks w/ tie-downs,
//    bolted mast splice collars, caged internal access ladder & rest platforms,
//    hydraulic telescoping climbing cage w/ rams, slab tie-in collars, toothed
//    slewing ring w/ twin slew-drive motors, raked panoramic cab w/ interior seat,
//    AC condenser & wiper, cathead spire w/ sheave, beacon & anemometer, twin-bar
//    pendant stays w/ clevis lugs, triangular jib w/ trolley rails, worklights,
//    wire ropes & nose sheave, 4-wheel flanged trolley, 4-fall striped hook block
//    w/ curved forged hook & latch, and counter-jib w/ grooved hoist winch drum,
//    motor, control cabinet & 6 stepped precast counterweight slabs.
// ---------------------------------------------------------------------------
inline void addCraneSheave(MeshBuilder& mb, const Vec3& center, double radius, double width, bool axisX = true) {
    mb.pushTRS(center, {0, 0, axisX ? kPi * 0.5 : 0});
    mb.addCylinder("bldg_cast_iron", radius, radius, width * 0.28, 10, 0, -width * 0.36, 0);
    mb.addCylinder("bldg_cast_iron", radius, radius, width * 0.28, 10, 0,  width * 0.36, 0);
    mb.addCylinder("bldg_frame_dark", radius * 0.78, radius * 0.78, width * 0.52, 10, 0, 0, 0);
    mb.addCylinder("bldg_scaffold_galv", radius * 0.24, radius * 0.24, width * 1.28, 6, 0, 0, 0);
    mb.pop();
}

inline void addCraneForgedHook(MeshBuilder& mb, const Vec3& swivelTop, double scale = 1.0) {
    const double s = scale;
    // Swivel nut + threaded shank
    mb.addCylinder("bldg_cast_iron", 0.085 * s, 0.085 * s, 0.16 * s, 6, swivelTop.x, swivelTop.y - 0.08 * s, swivelTop.z);
    mb.addCylinder("bldg_frame_dark", 0.052 * s, 0.058 * s, 0.24 * s, 6, swivelTop.x, swivelTop.y - 0.26 * s, swivelTop.z);
    // Curved multi-segment forged steel J-hook profile in XY plane
    const Vec3 pts[7] = {
        swivelTop + Vec3{ 0.00 * s, -0.36 * s, 0},
        swivelTop + Vec3{-0.11 * s, -0.46 * s, 0},
        swivelTop + Vec3{-0.15 * s, -0.62 * s, 0},
        swivelTop + Vec3{-0.04 * s, -0.76 * s, 0},
        swivelTop + Vec3{ 0.13 * s, -0.76 * s, 0},
        swivelTop + Vec3{ 0.24 * s, -0.64 * s, 0},
        swivelTop + Vec3{ 0.22 * s, -0.50 * s, 0},
    };
    const double rads[6] = {0.054, 0.058, 0.066, 0.062, 0.050, 0.032};
    for (int i = 0; i < 6; ++i) {
        mb.addBar4("bldg_cast_iron", pts[i], pts[i + 1], rads[i] * s, true);
    }
    // Spring safety latch closing the throat of the hook
    mb.addBar4("bldg_crane_yellow", swivelTop + Vec3{0.02 * s, -0.39 * s, 0}, pts[6] + Vec3{-0.02 * s, 0.0, 0}, 0.016 * s, true);
}

inline ExhibitNode buildTowerCrane(
    const std::string& idSuffix,
    const std::string& paintMat,
    const Vec3& basePos,
    double mastH,
    double jibLen,
    double counterLen,
    double initialYawRad = 0.4,
    const std::vector<Vec3>& buildingTieTargets = {}
) {
    ExhibitNode root{"Crane_" + idSuffix, basePos, {}, {}, {0, 0, 0, 1}};
    MeshBuilder& rm = root.mesh;
    const double mw = 1.65;
    const double mh = mw * 0.5;

    // 1. Heavy cruciform steel undercarriage + gussets + bolted corner pads + 4×2 stacked ballast blocks
    rm.addBoxI("bldg_concrete_dark", 5.6, 0.26, 2.05, 0, 0.13, 0);
    rm.addBoxI("bldg_concrete_dark", 2.05, 0.26, 5.6, 0, 0.13, 0);
    rm.addBoxI(paintMat, 5.2, 0.48, 1.48, 0, 0.50, 0);
    rm.addBoxI(paintMat, 1.48, 0.48, 5.2, 0, 0.50, 0);
    // Top/bottom I-beam steel flange strips & central bolted anchor collar
    rm.addBoxI("bldg_frame_dark", 5.28, 0.08, 1.62, 0, 0.74, 0);
    rm.addBoxI("bldg_frame_dark", 1.62, 0.08, 5.28, 0, 0.74, 0);
    rm.addBoxI("bldg_cast_iron", mw + 0.52, 0.16, mw + 0.52, 0, 0.84, 0);
    for (int k = 0; k < 4; ++k) {
        const double a = k * kPi * 0.5;
        const double ca = std::cos(a), sa = std::sin(a);
        // Outrigger leveling jack pad at tip of each cruciform arm
        rm.addCylinder("bldg_cast_iron", 0.34, 0.40, 0.22, 8, ca * 2.55, 0.11, sa * 2.55);
        // Diagonal steel knee-brace from cruciform arm up into the lower mast
        rm.addBar4(paintMat, {ca * 2.15, 0.72, sa * 2.15}, {ca * mh, 2.85, sa * mh}, 0.095, true);
        // Two stacked chamfered concrete ballast slabs + steel tie-down strap + lifting eyes
        const double bx = ca * 1.98, bz = sa * 1.98;
        rm.addBoxI("bldg_concrete_slab", 1.28, 0.48, 1.28, bx, 1.02, bz);
        rm.addBoxI("bldg_concrete_light", 1.20, 0.46, 1.20, bx, 1.50, bz);
        rm.addBoxI("bldg_frame_dark", 0.08, 1.02, 1.32, bx, 1.26, bz);
        rm.addBoxI("bldg_scaffold_galv", 0.06, 0.14, 0.14, bx + sa * 0.38, 1.80, bz - ca * 0.38);
        rm.addBoxI("bldg_scaffold_galv", 0.06, 0.14, 0.14, bx - sa * 0.38, 1.80, bz + ca * 0.38);
    }

    // 2. Main square lattice tower mast + bolted section splice flanges
    const double mastBaseY = 0.88;
    const int bays = std::max(6, static_cast<int>(std::round((mastH - mastBaseY) / 2.05)));
    addSquareLatticeMast(rm, paintMat, {0, mastBaseY, 0}, mastH - mastBaseY, mw, bays, 0.092, 0.042);
    const double bayH = (mastH - mastBaseY) / bays;
    for (int b = 2; b < bays; b += 2) {
        const double sy = mastBaseY + b * bayH;
        // Bolted splice fishplates on all 4 main mast chords
        for (double sx : {-mh, mh}) for (double sz : {-mh, mh}) {
            rm.addBoxI("bldg_frame_dark", 0.28, 0.14, 0.28, sx, sy, sz);
        }
    }

    // 3. Internal caged galvanized access ladder + periodic grated rest platforms
    const double lx = -0.32, lz = -0.44;
    rm.addBar4("bldg_scaffold_galv", {lx - 0.18, mastBaseY, lz}, {lx - 0.18, mastH, lz}, 0.020);
    rm.addBar4("bldg_scaffold_galv", {lx + 0.18, mastBaseY, lz}, {lx + 0.18, mastH, lz}, 0.020);
    for (double y = mastBaseY + 0.45; y < mastH - 0.3; y += 0.55) {
        rm.addBar4("bldg_scaffold_galv", {lx - 0.18, y, lz}, {lx + 0.18, y, lz}, 0.012);
    }
    for (double y = mastBaseY + 2.4; y < mastH - 1.2; y += 2.2) {
        // Safety cage hoop (5-segment polygon bow around ladder climber)
        Vec3 prev{lx - 0.24, y, lz + 0.06};
        for (int k = 1; k <= 5; ++k) {
            const double ang = kPi * (static_cast<double>(k) / 5.0);
            Vec3 cur{lx - std::cos(ang) * 0.34, y, lz + 0.28 + std::sin(ang) * 0.30};
            rm.addBar4("bldg_scaffold_galv", prev, cur, 0.011);
            prev = cur;
        }
    }
    for (double y = mastBaseY + 8.2; y < mastH - 5.2; y += 8.2) {
        rm.addBoxI("bldg_scaffold_galv", mw - 0.22, 0.07, mw - 0.68, 0, y, 0.24);
        rm.addBar4("bldg_frame_dark", {-mh + 0.12, y + 0.92, -0.08}, {mh - 0.12, y + 0.92, -0.08}, 0.018);
    }

    // 4. Hydraulic telescoping climbing cage collar + hydraulic rams + monorail beam + railed catwalk
    const double cageY = mastH - 4.45;
    addSquareLatticeMast(rm, paintMat, {0, cageY, 0}, 2.85, mw + 0.64, 2, 0.058, 0.030);
    // Corner yellow/dark climbing guide shoes & twin chrome hydraulic lifting cylinders
    for (double sx : {-(mh + 0.34), (mh + 0.34)}) {
        rm.addCylinder("bldg_shore_orange", 0.095, 0.095, 1.85, 8, sx, cageY + 1.05, 0);
        rm.addCylinder("bldg_frame_alu", 0.058, 0.058, 1.45, 8, sx, cageY + 2.25, 0);
        rm.addBoxI("bldg_frame_dark", 0.22, 0.22, 0.22, sx, cageY + 0.12, 0);
    }
    // Lower section-insertion monorail beam projecting from climbing cage
    rm.addBar4("bldg_frame_dark", {0, cageY + 0.55, -(mh + 0.32)}, {0, cageY + 0.55, -(mh + 1.85)}, 0.065, true);
    rm.addBoxI("bldg_scaffold_galv", mw + 1.56, 0.12, mw + 1.56, 0, cageY + 2.90, 0);
    const double cp = mh + 0.74;
    rm.addHandrailLoop("bldg_scaffold_galv", {
        {-cp, cageY + 2.96, -cp}, {cp, cageY + 2.96, -cp},
        { cp, cageY + 2.96,  cp}, {-cp, cageY + 2.96,  cp},
    }, 1.02, true, 0.14);
    // Climbing platform toe-board accent (high-vis yellow/dark stripe)
    rm.addBoxI("bldg_road_yellow", cp * 2.02, 0.14, 0.04, 0, cageY + 3.03,  cp);
    rm.addBoxI("bldg_road_yellow", cp * 2.02, 0.14, 0.04, 0, cageY + 3.03, -cp);
    rm.addBoxI("bldg_road_yellow", 0.04, 0.14, cp * 2.02,  cp, cageY + 3.03, 0);
    rm.addBoxI("bldg_road_yellow", 0.04, 0.14, cp * 2.02, -cp, cageY + 3.03, 0);

    // 5. Bolted tie-in anchorage collars + pinned gusset diagonal struts anchored to building slabs
    for (const auto& wt : buildingTieTargets) {
        const Vec3 lt = wt - basePos;
        const double ty = lt.y;
        const double ch = mh + 0.28;
        rm.addBoxI("bldg_frame_dark", ch * 2.0, 0.32, ch * 2.0, 0, ty, 0);
        rm.addBoxI(paintMat, ch * 2.12, 0.08, ch * 2.12, 0, ty + 0.16, 0);
        rm.addBoxI(paintMat, ch * 2.12, 0.08, ch * 2.12, 0, ty - 0.16, 0);
        const Vec3 dir = normalize({lt.x, 0, lt.z});
        const Vec3 perp{-dir.z, 0, dir.x};
        const Vec3 aL = perp * ch + Vec3{0, ty, 0}, bL = lt + perp * 1.55;
        const Vec3 aR = -perp * ch + Vec3{0, ty, 0}, bR = lt - perp * 1.55;
        rm.addBar4("bldg_frame_dark", aL, bL, 0.078, true);
        rm.addBar4("bldg_frame_dark", aR, bR, 0.078, true);
        rm.addBar4("bldg_frame_dark", {0, ty, 0}, lt, 0.070, true);
        // Wall anchor mounting baseplates
        rm.addBoxI("bldg_cast_iron", 0.42, 0.42, 0.42, bL.x, bL.y, bL.z);
        rm.addBoxI("bldg_cast_iron", 0.42, 0.42, 0.42, bR.x, bR.y, bR.z);
        rm.addBoxI("bldg_cast_iron", 0.42, 0.42, 0.42, lt.x, lt.y, lt.z);
    }

    // --- 6. SLEWING PIVOT (child at top of mast; smoothly slews in WebGL!) ---
    ExhibitNode slew{"CraneSlewPivot_" + idSuffix, {0, mastH, 0}, {}, {},
                     {0, std::sin(initialYawRad * 0.5), 0, std::cos(initialYawRad * 0.5)}};
    MeshBuilder& sm = slew.mesh;
    // Circular toothed slewing ring bearing + flange collars + twin vertical slew-drive motors
    sm.addCylinder("bldg_frame_dark", mh + 0.22, mh + 0.24, 0.24, 14, 0, 0.12, 0);
    sm.addCylinder("bldg_cast_iron",  mh + 0.30, mh + 0.30, 0.22, 16, 0, 0.35, 0);
    sm.addCylinder("bldg_frame_dark", mh + 0.22, mh + 0.24, 0.18, 14, 0, 0.54, 0);
    for (double sx : {-(mh + 0.18), (mh + 0.18)}) {
        sm.addCylinder("bldg_cast_iron", 0.18, 0.18, 0.44, 8, sx, 0.72, -0.45);
        sm.addCylinder("bldg_hvac_grey", 0.14, 0.14, 0.38, 8, sx, 1.08, -0.45);
    }
    // Slewing turret housing + bolted side gusset ribs
    sm.addBoxI(paintMat, mw + 0.48, 0.78, mw + 0.58, 0, 1.02, 0);
    sm.addBoxI("bldg_frame_dark", mw + 0.58, 0.10, mw + 0.68, 0, 1.40, 0);
    // Corner amber turntable warning lights
    sm.addBoxI("bldg_signal_amber", 0.12, 0.14, 0.12, -mh - 0.28, 1.48,  mh + 0.28);
    sm.addBoxI("bldg_signal_amber", 0.12, 0.14, 0.12, -mh - 0.28, 1.48, -mh - 0.28);

    // 7. High-detail raked panoramic operator cab + access landing + interior seat/console + AC condenser
    const double cabX = 1.72, cabY = 0.08, cabZ = 0.72;
    // Cantilevered twin steel outrigger brackets + grated side entry walkway & railing
    sm.addBoxI(paintMat, 1.08, 0.28, 0.28, 1.12, 0.68, cabZ + 0.42);
    sm.addBoxI(paintMat, 1.08, 0.28, 0.28, 1.12, 0.68, cabZ - 0.42);
    sm.addBoxI("bldg_scaffold_galv", 0.62, 0.07, 1.45, 1.05, cabY - 0.86, cabZ - 0.05);
    sm.addBar4("bldg_scaffold_galv", {0.82, cabY - 0.82, cabZ - 0.72}, {0.82, cabY + 0.12, cabZ - 0.72}, 0.018);
    sm.addBar4("bldg_scaffold_galv", {0.82, cabY + 0.12, cabZ - 0.72}, {1.28, cabY + 0.12, cabZ - 0.72}, 0.018);
    // Cab floor pan, lower sloped belly, rear insulated panel & overhanging white sun-visor roof
    sm.addBoxI("bldg_frame_dark", 1.24, 0.24, 1.66, cabX, cabY - 0.82, cabZ - 0.02);
    sm.addBoxI("bldg_precast_white", 1.26, 0.20, 1.98, cabX, cabY + 0.94, cabZ + 0.12); // visor protrudes forward!
    sm.addBoxI("bldg_frame_dark", 1.28, 0.08, 2.00, cabX, cabY + 0.84, cabZ + 0.12);
    sm.addBoxI("bldg_precast_white", 1.24, 1.62, 0.22, cabX, cabY + 0.06, cabZ - 0.76);
    // Subtle lower painted skirt band on side walls
    sm.addBoxI(paintMat, 0.06, 0.36, 1.46, cabX + 0.60, cabY - 0.56, cabZ - 0.02);
    sm.addBoxI(paintMat, 0.06, 0.36, 1.46, cabX - 0.60, cabY - 0.56, cabZ - 0.02);
    // Raked forward-leaning panoramic glazing shell + corner mullions + windshield wiper
    const double czBot = cabZ + 0.76, czTop = cabZ + 0.98;
    sm.addBoxI("bldg_glass_curtain", 1.14, 1.42, 1.44, cabX, cabY + 0.08, cabZ + 0.04);
    sm.addQuad4("bldg_glass_curtain",
                {cabX - 0.57, cabY - 0.70, czBot}, {cabX + 0.57, cabY - 0.70, czBot},
                {cabX + 0.57, cabY + 0.82, czTop}, {cabX - 0.57, cabY + 0.82, czTop});
    for (double sx : {-0.58, 0.58}) {
        sm.addBar4("bldg_frame_dark", {cabX + sx, cabY - 0.74, czBot}, {cabX + sx, cabY + 0.84, czTop}, 0.044, true);
        sm.addBar4("bldg_frame_dark", {cabX + sx, cabY - 0.74, cabZ - 0.66}, {cabX + sx, cabY + 0.84, cabZ - 0.66}, 0.044, true);
        sm.addBar4("bldg_frame_dark", {cabX + sx, cabY - 0.74, cabZ + 0.08}, {cabX + sx, cabY + 0.84, cabZ + 0.08}, 0.028);
    }
    sm.addBar4("bldg_frame_dark", {cabX - 0.58, cabY - 0.16, cabZ + 0.84}, {cabX + 0.58, cabY - 0.16, cabZ + 0.84}, 0.032);
    sm.addBar4("bldg_frame_dark", {cabX + 0.02, cabY + 0.78, czTop + 0.02}, {cabX - 0.18, cabY + 0.16, cabZ + 0.90}, 0.014); // wiper
    // Interior operator seat + dual joystick consoles (visible through translucent cab glass!)
    sm.addBoxI("bldg_interior_dark", 0.48, 0.14, 0.48, cabX, cabY - 0.32, cabZ - 0.18);
    sm.addBoxI("bldg_interior_dark", 0.46, 0.58, 0.14, cabX, cabY + 0.02, cabZ - 0.38);
    sm.addBoxI("bldg_cast_iron", 0.18, 0.32, 0.42, cabX - 0.34, cabY - 0.22, cabZ + 0.02);
    sm.addBoxI("bldg_cast_iron", 0.18, 0.32, 0.42, cabX + 0.34, cabY - 0.22, cabZ + 0.02);
    // Rear AC condenser box w/ fan grille + twin underside LED floodlight pods
    sm.addBoxI("bldg_hvac_grey", 0.78, 0.46, 0.34, cabX, cabY - 0.08, cabZ - 1.04);
    sm.addCylinder("bldg_cast_iron", 0.16, 0.16, 0.06, 8, cabX + 0.16, cabY - 0.08, cabZ - 1.22);
    sm.addBoxI("bldg_light_cool", 0.22, 0.12, 0.14, cabX - 0.36, cabY - 0.98, cabZ + 0.58);
    sm.addBoxI("bldg_light_cool", 0.22, 0.12, 0.14, cabX + 0.36, cabY - 0.98, cabZ + 0.58);

    // 8. A-frame cathead / apex spire + 3-tier bracing + ladder + pulley yoke + aviation beacon + anemometer
    const double apexH = 6.6;
    const Vec3 aTop{0, 1.42 + apexH, 0};
    const double ah = mw * 0.52;
    const Vec3 aBot[4] = {{-ah, 1.42, -ah}, {ah, 1.42, -ah}, {ah, 1.42, ah}, {-ah, 1.42, ah}};
    const Vec3 aEnd[4] = {{-ah * 0.24, aTop.y, -ah * 0.26}, {ah * 0.24, aTop.y, -ah * 0.26},
                          { ah * 0.24, aTop.y,  ah * 0.26}, {-ah * 0.24, aTop.y,  ah * 0.26}};
    for (int i = 0; i < 4; ++i) {
        sm.addBar4(paintMat, aBot[i], aEnd[i], 0.088, true);
        const int next = (i + 1) % 4;
        const double ts[3] = {0.33, 0.66, 0.96};
        for (int k = 0; k < 3; ++k) {
            const double t0 = (k == 0) ? 0.0 : ts[k - 1];
            const double t1 = ts[k];
            const Vec3 p0 = lerp(aBot[i], aEnd[i], t0), p1 = lerp(aBot[next], aEnd[next], t0);
            const Vec3 q0 = lerp(aBot[i], aEnd[i], t1), q1 = lerp(aBot[next], aEnd[next], t1);
            sm.addBar4(paintMat, q0, q1, 0.040);
            sm.addBar4(paintMat, (k % 2 == 0) ? p0 : p1, (k % 2 == 0) ? q1 : q0, 0.034);
        }
    }
    // Apex ladder up the -X face of cathead (twin sloped side stiles + 10 horizontal rungs)
    sm.addBar4("bldg_scaffold_galv", {-ah + 0.05, 1.45, -0.16}, {-ah * 0.28, aTop.y - 0.15, -0.16}, 0.018);
    sm.addBar4("bldg_scaffold_galv", {-ah + 0.05, 1.45,  0.16}, {-ah * 0.28, aTop.y - 0.15,  0.16}, 0.018);
    for (int k = 1; k <= 10; ++k) {
        const double t = k / 11.0;
        const double x = lerp(-ah + 0.05, -ah * 0.28, t);
        const double y = lerp(1.45, aTop.y - 0.15, t);
        sm.addBar4("bldg_scaffold_galv", {x, y, -0.16}, {x, y, 0.16}, 0.012);
    }
    // Twin-plate apex head yoke + hoist-rope guide sheave pulley + red aviation beacon + anemometer
    sm.addBoxI(paintMat, 0.14, 0.72, 1.38, -0.28, aTop.y + 0.28, 0);
    sm.addBoxI(paintMat, 0.14, 0.72, 1.38,  0.28, aTop.y + 0.28, 0);
    sm.addBoxI("bldg_frame_dark", 0.72, 0.16, 1.42, 0, aTop.y + 0.04, 0);
    addCraneSheave(sm, {0, aTop.y + 0.42, 0.0}, 0.28, 0.26, true);
    sm.addCylinder("bldg_scaffold_galv", 0.025, 0.035, 1.35, 6, 0, aTop.y + 1.02, 0);
    sm.addCylinder("bldg_signal_red", 0.14, 0.14, 0.30, 8, 0, aTop.y + 1.62, 0);
    sm.addBar4("bldg_scaffold_galv", {0.26, aTop.y + 0.62, 0.42}, {0.72, aTop.y + 1.15, 0.42}, 0.016);
    sm.addBoxI("bldg_frame_alu", 0.22, 0.08, 0.22, 0.74, aTop.y + 1.18, 0.42); // anemometer cross-cups

    // 9. Triangular lattice horizontal jib extending along +Z (w/ bottom trolley rails, nose taper, worklights & sign)
    const int jBays = std::max(8, static_cast<int>(std::round(jibLen / 2.1)));
    const double jdz = (jibLen - 0.6) / jBays;
    const double jw = 1.34, jh = 1.62, jy = 0.88;
    for (double sx : {-jw * 0.5, jw * 0.5}) {
        sm.addBar4(paintMat, {sx, jy, 0.6}, {sx, jy, jibLen}, 0.076, true);
        // Dark hardened steel trolley-wheel running rail capping the bottom chord
        sm.addBar4("bldg_cast_iron", {sx, jy - 0.085, 0.8}, {sx, jy - 0.085, jibLen - 0.2}, 0.034, true);
    }
    const double taperZ = jibLen - std::min(3.4, jibLen * 0.16);
    sm.addBar4(paintMat, {0, jy + jh, 0.6}, {0, jy + jh, taperZ}, 0.082, true);
    sm.addBar4(paintMat, {0, jy + jh, taperZ}, {0, jy + jh * 0.52, jibLen}, 0.074, true);
    for (int b = 0; b <= jBays; ++b) {
        const double z = 0.6 + b * jdz;
        const double curH = (z <= taperZ) ? jh : lerp(jh, jh * 0.52, (z - taperZ) / std::max(0.1, jibLen - taperZ));
        const Vec3 l{-jw * 0.5, jy, z}, r{jw * 0.5, jy, z}, t{0, jy + curH, z};
        sm.addBar4(paintMat, l, r, 0.038);
        sm.addBar4(paintMat, l, t, 0.036);
        sm.addBar4(paintMat, r, t, 0.036);
        if (b < jBays) {
            const double zn = z + jdz;
            const double nxtH = (zn <= taperZ) ? jh : lerp(jh, jh * 0.52, (zn - taperZ) / std::max(0.1, jibLen - taperZ));
            const Vec3 ln{-jw * 0.5, jy, zn}, rn{jw * 0.5, jy, zn}, tn{0, jy + nxtH, zn};
            sm.addBar4(paintMat, (b % 2 == 0) ? l : r, (b % 2 == 0) ? rn : ln, 0.028);
            if (b % 2 == 0) { sm.addBar4(paintMat, l, tn, 0.032); sm.addBar4(paintMat, r, tn, 0.032); }
            else            { sm.addBar4(paintMat, t, ln, 0.032); sm.addBar4(paintMat, t, rn, 0.032); }
        }
    }
    // Jib-tip nose pulley sheave + rubber bumper stops + red tip aviation beacon + horizontal hoist/trolley ropes
    sm.addBoxI(paintMat, jw + 0.16, 0.42, 0.52, 0, jy + 0.18, jibLen + 0.12);
    addCraneSheave(sm, {0, jy + 0.18, jibLen + 0.34}, 0.24, 0.22, true);
    sm.addCylinder("bldg_signal_red", 0.11, 0.11, 0.24, 6, 0, jy + jh * 0.52 + 0.28, jibLen);
    sm.addBoxI("bldg_interior_dark", 0.18, 0.22, 0.22, -jw * 0.5, jy - 0.12, jibLen - 0.45);
    sm.addBoxI("bldg_interior_dark", 0.18, 0.22, 0.22,  jw * 0.5, jy - 0.12, jibLen - 0.45);
    // Underside LED jib worklight pods every ~7.5 m + clean white accent nameboard panel on side
    for (double wz = 5.5; wz < jibLen - 2.0; wz += 7.5) {
        sm.addBoxI("bldg_frame_dark", 0.38, 0.10, 0.42, 0, jy - 0.06, wz);
        sm.addBoxI("bldg_light_cool", 0.30, 0.05, 0.34, 0, jy - 0.11, wz);
    }
    if (jibLen > 14.0) {
        const double sz0 = 4.2, sl = 3.8;
        sm.addBoxI("bldg_precast_white", 0.06, 0.56, sl,  jw * 0.38, jy + 0.62, sz0 + sl * 0.5);
        sm.addBoxI("bldg_precast_white", 0.06, 0.56, sl, -jw * 0.38, jy + 0.62, sz0 + sl * 0.5);
    }
    // Hoist wire rope from winch -> cathead sheave -> jib tip sheave; trolley travel cable along jib
    sm.addBar4("bldg_frame_dark", {0, jy + 1.05, -counterLen * 0.44}, {0, aTop.y + 0.62, 0}, 0.014);
    sm.addBar4("bldg_frame_dark", {0, jy + 0.06, 0.8}, {0, jy + 0.18, jibLen + 0.25}, 0.014);

    // 10. Counter-jib extending along -Z + grooved hoist winch drum, motor, brake, cabinet & 6 counterweight slabs
    const int cBays = std::max(4, static_cast<int>(std::round(counterLen / 2.0)));
    const double cw = 1.48;
    for (double sx : {-cw * 0.5, cw * 0.5}) {
        sm.addBar4(paintMat, {sx, jy, -0.6}, {sx, jy, -counterLen}, 0.105, true);
        sm.addBar4(paintMat, {sx, jy + 0.46, -0.6}, {sx, jy + 0.46, -counterLen + 2.8}, 0.048, true);
    }
    sm.addBoxI("bldg_scaffold_galv", cw - 0.08, 0.08, counterLen - 0.8, 0, jy + 0.04, -counterLen * 0.5);
    const double railEnd = -counterLen + 3.0;
    sm.addHandrailLoop("bldg_scaffold_galv", {{-cw * 0.5, jy + 0.08, -0.9}, {-cw * 0.5, jy + 0.08, railEnd}}, 1.02, false, 0.12);
    sm.addHandrailLoop("bldg_scaffold_galv", {{ cw * 0.5, jy + 0.08, -0.9}, { cw * 0.5, jy + 0.08, railEnd}}, 1.02, false, 0.12);
    for (int b = 1; b <= cBays; ++b) {
        const double z = lerp(-0.6, -counterLen, static_cast<double>(b) / cBays);
        sm.addBar4(paintMat, {-cw * 0.5, jy, z}, {cw * 0.5, jy, z}, 0.046);
    }
    // Hoist winch machinery skid: grooved wire-rope drum + flange discs + finned motor + gearbox + control cabinet
    const double wz = -counterLen * 0.44;
    sm.addBoxI("bldg_frame_dark", 1.32, 0.16, 1.95, 0, jy + 0.14, wz);
    sm.pushTRS({-0.08, jy + 0.68, wz + 0.15}, {0, 0, kPi * 0.5});
    sm.addCylinder("bldg_cast_iron",  0.44, 0.44, 0.72, 12, 0, 0, 0); // wound wire-rope drum
    sm.addCylinder(paintMat,          0.54, 0.54, 0.08, 12, 0, -0.38, 0);
    sm.addCylinder(paintMat,          0.54, 0.54, 0.08, 12, 0,  0.38, 0);
    sm.pop();
    sm.pushTRS({0.46, jy + 0.62, wz + 0.15}, {0, 0, kPi * 0.5});
    sm.addCylinder("bldg_hvac_grey", 0.24, 0.24, 0.48, 8, 0, 0, 0); // electric drive motor
    sm.pop();
    sm.addBoxI("bldg_precast_white", 0.52, 0.92, 0.48, -0.32, jy + 0.62, wz - 0.65); // electrical control cabinet
    sm.addBoxI("bldg_signal_green", 0.06, 0.06, 0.04, -0.32, jy + 0.92, wz - 0.90);
    // Steel cradle frame + 6 stepped precast concrete counterweight slabs w/ retaining pins & rear red beacon
    const int nCW = std::max(4, std::min(6, static_cast<int>(std::round(counterLen * 0.62))));
    for (int k = 0; k < nCW; ++k) {
        const double kz = -counterLen + 0.42 + k * 0.40;
        const double hSlab = (k == 0 || k == nCW - 1) ? 2.15 : 2.52;
        sm.addBoxI((k % 2 == 0) ? "bldg_concrete_light" : "bldg_concrete_slab", 1.88, hSlab, 0.32, 0, jy + 0.12, kz);
        sm.addBoxI("bldg_frame_dark", 1.94, 0.10, 0.36, 0, jy + 0.05, kz);
    }
    sm.addCylinder("bldg_frame_dark", 0.032, 0.032, 0.30, 5, 0, jy + 1.28, -counterLen + 0.42);
    sm.addCylinder("bldg_signal_red", 0.10, 0.10, 0.20, 6, 0, jy + 1.48, -counterLen + 0.42);

    // 11. Twin parallel steel pendant tie-rods w/ pinned clevis gusset lugs & turnbuckle sleeves
    auto addTwinPendant = [&](const Vec3& pA, const Vec3& pB, double r) {
        sm.addBar4("bldg_frame_dark", pA + Vec3{-0.09, 0, 0}, pB + Vec3{-0.09, 0, 0}, r, true);
        sm.addBar4("bldg_frame_dark", pA + Vec3{ 0.09, 0, 0}, pB + Vec3{ 0.09, 0, 0}, r, true);
        // Intermediate coupler turnbuckle & anchor clevis lug
        const Vec3 mid = lerp(pA, pB, 0.5);
        sm.addBoxI("bldg_cast_iron", 0.28, 0.16, 0.42, mid.x, mid.y, mid.z);
        sm.addBoxI(paintMat, 0.34, 0.38, 0.42, pB.x, pB.y - 0.06, pB.z);
    };
    addTwinPendant(aTop + Vec3{0, 0.32, 0.56}, {0, jy + jh, jibLen * 0.36}, 0.028);
    addTwinPendant(aTop + Vec3{0, 0.44, 0.56}, {0, jy + jh, std::min(taperZ - 0.5, jibLen * 0.76)}, 0.026);
    for (double sx : {-cw * 0.42, cw * 0.42}) {
        addTwinPendant(aTop + Vec3{sx * 0.35, 0.36, -0.56}, {sx, jy + 0.22, -counterLen * 0.84}, 0.028);
    }

    // --- 12. 4-WHEEL FLANGED TROLLEY + 4-FALL STRIPED HOOK BLOCK ---
    ExhibitNode trolley{"CraneTrolleyPivot_" + idSuffix, {0, jy - 0.14, jibLen * 0.56}, {}, {}, {0, 0, 0, 1}};
    MeshBuilder& tm = trolley.mesh;
    tm.addBoxI("bldg_frame_dark", jw + 0.24, 0.26, 1.48, 0, 0, 0);
    tm.addBoxI(paintMat, jw + 0.12, 0.12, 1.32, 0, 0.18, 0);
    // 4 flanged steel rail wheels gripping the twin bottom rails
    for (double sx : {-jw * 0.5, jw * 0.5}) {
        for (double sz : {-0.52, 0.52}) {
            addCraneSheave(tm, {sx, 0.05, sz}, 0.14, 0.14, true);
        }
    }
    // Twin trolley hoist guide sheaves underneath carriage
    addCraneSheave(tm, {-0.22, -0.14, 0}, 0.16, 0.12, true);
    addCraneSheave(tm, { 0.22, -0.14, 0}, 0.16, 0.12, true);

    const double dropL = std::min(12.5, mastH * 0.34);
    ExhibitNode hook{"CraneHookPivot_" + idSuffix, {0, -0.22, 0}, {}, {}, {0, 0, 0, 1}};
    MeshBuilder& hm = hook.mesh;
    // 4-part wire-rope falls converging cleanly into twin hook-block pulley sheaves
    for (double sx : {-1.0, 1.0}) {
        for (double sz : {-1.0, 1.0}) {
            hm.addBar4("bldg_frame_dark", {sx * 0.22, 0, sz * 0.12}, {sx * 0.11, -dropL, sz * 0.09}, 0.013);
        }
    }
    // Chamfered weighted hook block w/ twin recessed grooved sheaves & yellow/black hazard cheek stripes
    addCraneSheave(hm, {-0.11, -dropL - 0.14, 0}, 0.24, 0.12, true);
    addCraneSheave(hm, { 0.11, -dropL - 0.14, 0}, 0.24, 0.12, true);
    for (double sz : {-0.15, 0.15}) {
        hm.addBoxI(paintMat, 0.56, 0.68, 0.08, 0, -dropL - 0.24, sz);
        // High-vis diagonal-look horizontal black/yellow hazard bands on outer cheek plates
        hm.addBoxI("bldg_frame_dark", 0.58, 0.11, 0.09, 0, -dropL - 0.10, sz);
        hm.addBoxI("bldg_road_yellow", 0.58, 0.10, 0.09, 0, -dropL - 0.28, sz);
        hm.addBoxI("bldg_frame_dark", 0.58, 0.10, 0.09, 0, -dropL - 0.44, sz);
    }
    hm.addCylinder("bldg_cast_iron", 0.065, 0.065, 0.46, 6, 0, -dropL - 0.14, 0); // axle bolt
    hm.addBoxI("bldg_cast_iron", 0.48, 0.14, 0.34, 0, -dropL - 0.58, 0); // trunnion crossbar
    addCraneForgedHook(hm, {0, -dropL - 0.65, 0}, 1.05);

    trolley.children.push_back(std::move(hook));
    slew.children.push_back(std::move(trolley));
    root.children.push_back(std::move(slew));
    return root;
}

// ---------------------------------------------------------------------------
// 6. Red Articulated Concrete Placing Boom on Yellow Pedestal (Img 1, 2, 4)
// ---------------------------------------------------------------------------
inline void addConcretePlacingBoom(MeshBuilder& mb, const Vec3& base, double mastH, double yawRad) {
    mb.pushTRS(base, {0, yawRad, 0});
    addSquareLatticeMast(mb, "bldg_crane_yellow", {0, 0, 0}, mastH, 1.05, std::max(3, static_cast<int>(mastH / 1.4)), 0.058, 0.026);
    mb.addBoxI("bldg_crane_yellow", 1.55, 0.14, 1.55, 0, mastH, 0);
    mb.addHandrailLoop("bldg_scaffold_galv", {
        {-0.76, mastH + 0.07, -0.76}, {0.76, mastH + 0.07, -0.76},
        {0.76, mastH + 0.07, 0.76}, {-0.76, mastH + 0.07, 0.76}
    }, 0.88, true, 0.0);
    // Turret + counterweight box
    mb.addBoxI("bldg_crane_red", 0.95, 0.95, 1.25, 0, mastH + 0.62, 0);
    mb.addBar4("bldg_crane_red", {0, mastH + 0.75, -0.4}, {0, mastH + 0.75, -3.1}, 0.20, true);
    mb.addBoxI("bldg_concrete_light", 0.95, 1.15, 0.72, 0, mastH + 0.75, -3.25);
    // 3-stage folded red placing boom + hydraulic piston + drop hose
    const Vec3 j0{0, mastH + 1.05, 0.35};
    const Vec3 j1{0, mastH + 3.15, 5.2};
    const Vec3 j2{0, mastH + 1.15, 2.2};
    mb.addBar4("bldg_crane_red", j0, j1, 0.22, true);
    mb.addBar4("bldg_crane_red", j1, j2, 0.17, true);
    mb.addBar4("bldg_scaffold_galv", {0, mastH + 0.45, 0.65}, lerp(j0, j1, 0.45), 0.068);
    // Steel delivery pipeline running alongside boom + black rubber drop hose
    mb.addBar4("bldg_frame_dark", j0 + Vec3{0.26, 0, 0}, j1 + Vec3{0.26, 0, 0}, 0.065);
    mb.addBar4("bldg_frame_dark", j2, j2 + Vec3{0, -2.6, -0.35}, 0.068);
    mb.pop();
}

// ---------------------------------------------------------------------------
// 7. External Galvanized Construction Hoist (Alimak-style, Image 1)
// ---------------------------------------------------------------------------
inline void addExternalHoist(MeshBuilder& mb, const Vec3& base, double yawRad, double h, double carFrac = 0.38) {
    mb.pushTRS(base, {0, yawRad, 0});
    addSquareLatticeMast(mb, "bldg_scaffold_galv", {0, 0, 0}, h, 0.68, std::max(5, static_cast<int>(h / 1.4)), 0.042, 0.020, true);
    // Tie-back struts into building (-Z)
    for (double y = 4.2; y < h - 1.5; y += 5.4) {
        mb.addBar4("bldg_frame_dark", {-0.32, y, -0.32}, {-0.65, y, -1.35}, 0.032);
        mb.addBar4("bldg_frame_dark", { 0.32, y, -0.32}, { 0.65, y, -1.35}, 0.032);
    }
    // Hoist passenger/material cage car
    const double cy = clamp(carFrac, 0.08, 0.85) * h;
    mb.addBoxI("bldg_shore_orange", 1.55, 2.35, 1.35, 0, cy + 1.18, 0.98);
    mb.addBoxI("bldg_frame_dark", 1.62, 0.14, 1.42, 0, cy + 0.07, 0.98);
    mb.addBoxI("bldg_scaffold_galv", 1.62, 0.12, 1.42, 0, cy + 2.38, 0.98);
    mb.addBoxI("bldg_glass_curtain", 0.55, 0.95, 0.06, 0, cy + 1.45, 1.66);
    mb.pop();
}

// ---------------------------------------------------------------------------
// 8. Ground-Level Site Gear & Toppled Apocalypse Crane
// ---------------------------------------------------------------------------
inline void addSiteGearCluster(MeshBuilder& mb, const Vec3& pos, double yawRad = 0.0) {
    mb.pushTRS(pos, {0, yawRad, 0});
    // Stacked rebar bundle on timber dunnage
    for (double sx : {-1.4, 0.0, 1.4}) mb.addBoxI("bldg_formwork_wood", 0.16, 0.14, 0.72, sx, 0.07, 0);
    for (int r = 0; r < 4; ++r) {
        for (int c = 0; c < 3; ++c) {
            mb.addBar4("bldg_rebar_rust", {-2.4, 0.18 + c * 0.08, -0.22 + r * 0.14},
                       {2.4, 0.18 + c * 0.08, -0.22 + r * 0.14}, 0.026, true);
        }
    }
    // Open wooden formwork crate (Image 5!)
    mb.addBoxI("bldg_formwork_wood", 2.2, 0.85, 1.15, 0.2, 0.425, 1.85);
    mb.addBoxI("bldg_concrete_dark", 1.98, 0.72, 0.94, 0.2, 0.54, 1.85);
    // Blue steel construction dump skip
    mb.addBoxI("bldg_site_blue", 2.4, 1.05, 1.45, -2.9, 0.525, 1.75);
    mb.addBoxI("bldg_concrete_broken", 2.1, 0.55, 1.2, -2.9, 0.88, 1.75);
    mb.pop();
}

inline void addSitePortacabin(MeshBuilder& mb, const Vec3& pos, double yawRad = 0.0) {
    mb.pushTRS(pos, {0, yawRad, 0});
    mb.addBoxI("bldg_precast_shade", 5.8, 2.55, 2.45, 0, 1.38, 0);
    mb.addBoxI("bldg_site_blue", 5.92, 0.22, 2.58, 0, 2.68, 0);
    mb.addBoxI("bldg_frame_dark", 5.88, 0.16, 2.54, 0, 0.08, 0);
    mb.addBoxI("bldg_frame_dark", 0.92, 2.02, 0.08, -1.85, 1.18, 1.24);
    for (double wx : {0.1, 1.65}) {
        mb.addBoxI("bldg_frame_dark", 1.05, 0.95, 0.08, wx, 1.52, 1.24);
        mb.addBoxI("bldg_glass_curtain", 0.90, 0.80, 0.05, wx, 1.52, 1.26);
    }
    mb.pop();
}

inline void addToppledCrane(MeshBuilder& mb, const Vec3& base, double yawRad) {
    mb.pushTRS(base, {0, yawRad, 0});
    // Concrete ballast pad & snapped standing lower stump (7.2 m)
    mb.addBoxI("bldg_concrete_dark", 3.6, 0.55, 3.6, 0, 0.275, 0);
    addSquareLatticeMast(mb, "bldg_crane_yellow", {0, 0.4, 0}, 6.8, 1.55, 3, 0.085, 0.038);
    // Bent crumpled upper mast fallen diagonally DOWN into the rubble street (+Y pitched 116 deg forward!)
    mb.pushTRS({0, 7.0, 0.25}, {2.02, 0.14, -0.06});
    addSquareLatticeMast(mb, "bldg_crane_yellow", {0, 0, 0}, 14.2, 1.55, 6, 0.082, 0.036);
    // Mangled jib resting nearly flat across the intersection asphalt
    mb.pushTRS({0, 14.0, 0}, {-0.46, 0.72, 0.12});
    addSquareLatticeMast(mb, "bldg_crane_yellow", {0, 0, 0}, 10.5, 1.15, 5, 0.064, 0.030);
    mb.pop();
    mb.pop();
    // Fallen concrete counterweight slabs strewn next to the crash point
    mb.pushTRS({2.2, 0.48, 11.4}, {0.22, 0.68, 1.24});
    mb.addBoxI("bldg_concrete_light", 1.75, 2.1, 0.42, 0, 0, 0);
    mb.pop();
    mb.pushTRS({-0.8, 0.36, 12.8}, {-0.14, 1.42, 1.48});
    mb.addBoxI("bldg_concrete_light", 1.65, 2.0, 0.40, 0, 0, 0);
    mb.pop();
    mb.pop();
}

} // namespace frontier::bldg

#pragma once
// Frontier C++20 Urban Centre City Districts & Construction Equipment Kit
//   1. `city_downtown`         — Realistic Urban Centre (Completed + 1 active construction tower)
//   2. `city_construction`     — Multi-Tower Construction Canyon (Red/Yellow/Blue cranes, Img 1–5)
//   3. `city_apocalypse`       — Nuclear / Apocalypse City (Noisy-UV-sphere blast-fractured!)
//   4. `bldg_construction_kit` — Standalone showcase of cranes, scaffolding, shoring & rebar

#include "bldg_generator.hpp"
#include "bldg_roads.hpp"

#include <cmath>
#include <string>
#include <vector>

namespace frontier::bldg {

inline std::array<double, 4> quatY(double yaw) {
    return {0.0, std::sin(yaw * 0.5), 0.0, std::cos(yaw * 0.5)};
}

inline void addStreetTree(MeshBuilder& mb, double x, double z, double h, bool dead = false, uint64_t seed = 1) {
    mb.pushTranslate(x, 0.22, z);
    mb.addBoxI("bldg_curb", 1.15, 0.08, 1.15, 0, 0.04, 0);
    mb.addBar4("bldg_trunk_bark", {0, 0, 0}, {0, h * 0.46, 0}, 0.13, true);
    if (dead) {
        mb.addBar4("bldg_concrete_charred", {0, h * 0.40, 0}, {0.95, h * 0.72, 0.35}, 0.055);
        mb.addBar4("bldg_concrete_charred", {0, h * 0.44, 0}, {-0.85, h * 0.78, -0.45}, 0.05);
        mb.addBar4("bldg_concrete_charred", {0, h * 0.36, 0}, {0.15, h * 0.68, -0.82}, 0.048);
    } else {
        const char* fMat = (seed % 3 == 0) ? "bldg_foliage_autumn" : "bldg_foliage_green";
        mb.pushTranslate(0, h * 0.66, 0);
        mb.addGeodesicDome(fMat, h * 0.29, 1);
        mb.pop();
        mb.pushTranslate(0.45, h * 0.56, 0.32);
        mb.addGeodesicDome("bldg_foliage_autumn", h * 0.19, 1);
        mb.pop();
    }
    mb.pop();
}

inline void addStreetLamp(MeshBuilder& mb, double x, double z, double yawRad, bool bent = false) {
    if (!bent) {
        props::addStreetLampHalo(mb, x, 0.22, z, yawRad, 4.95);
        return;
    }
    mb.pushTRS({x, 0.22, z}, {0, yawRad, 0.38});
    mb.addBar4("bldg_matte_black", {0, 0, 0}, {0, 6.2, 0}, 0.075, true);
    mb.addBar4("bldg_matte_black", {0, 6.2, 0}, {0, 6.55, 1.35}, 0.052, true);
    mb.addBoxI("bldg_concrete_charred", 0.28, 0.10, 0.52, 0, 6.50, 1.48);
    mb.pop();
}

// Shared realistic 4-way urban intersection ground (72 m × 62 m): asphalt roads, crosswalks, sidewalks, curbs
inline void buildUrbanStreetGrid(MeshBuilder& mb, bool ruined, bool construction) {
    const double gw = 74.0, gd = 64.0;
    const double roadW = 13.0; // central N-S & E-W avenue width
    const double rw = roadW * 0.5;
    const char* asphMat = ruined ? "bldg_asphalt_scorch" : "bldg_asphalt";

    // Build exact boolean-cutout holes matching all 5 manholes & 12 gutter drains placed by addUrbanStreetDetailsV17!
    std::vector<ConvexHole2D> holes;
    const std::array<std::array<double, 3>, 5> mhs = {{
        {0.0, 0.0, 0.52}, {18.5, -2.1, 0.44}, {-21.0, 2.4, 0.44}, {2.2, 19.5, 0.44}, {-2.0, -20.5, 0.44}
    }};
    for (const auto& m : mhs) holes.push_back(makeCircleHole2D({m[0], m[1]}, m[2] + 0.025, 12));
    for (double sx : {-1.0, 1.0}) {
        for (double sz : {-1.0, 1.0}) {
            holes.push_back(makeRectHole2D({sx * (rw + 4.8),  sz * (rw - 0.22)}, {1, 0}, {0, sz}, 0.38, 0.20));
            holes.push_back(makeRectHole2D({sx * (rw + 18.5), sz * (rw - 0.22)}, {1, 0}, {0, sz}, 0.38, 0.20));
            holes.push_back(makeRectHole2D({sx * (rw - 0.22), sz * (rw + 6.2)},  {0, 1}, {sx, 0}, 0.38, 0.20));
        }
    }
    // Emit boolean-cut asphalt surface (6×6 subdivided for crisp shadows, y = 0) + 4 vertical cutaway rim edges
    const double hgw = gw * 0.5, hgd = gd * 0.5;
    const int aG = 6;
    for (int ix = 0; ix < aG; ++ix) {
        for (int iz = 0; iz < aG; ++iz) {
            const double x0 = lerp(-hgw, hgw, ix / static_cast<double>(aG));
            const double x1 = lerp(-hgw, hgw, (ix + 1) / static_cast<double>(aG));
            const double z0 = lerp(-hgd, hgd, iz / static_cast<double>(aG));
            const double z1 = lerp(-hgd, hgd, (iz + 1) / static_cast<double>(aG));
            emitPolyWithHoles(mb, asphMat, {{x0, z0}, {x1, z0}, {x1, z1}, {x0, z1}},
                              holes, [](double, double) { return 0.0; });
        }
    }
    mb.addQuad4(asphMat, {-hgw, -0.28,  hgd}, { hgw, -0.28,  hgd}, { hgw, 0.0,  hgd}, {-hgw, 0.0,  hgd});
    mb.addQuad4(asphMat, { hgw, -0.28,  hgd}, { hgw, -0.28, -hgd}, { hgw, 0.0, -hgd}, { hgw, 0.0,  hgd});
    mb.addQuad4(asphMat, { hgw, -0.28, -hgd}, {-hgw, -0.28, -hgd}, {-hgw, 0.0, -hgd}, { hgw, 0.0, -hgd});
    mb.addQuad4(asphMat, {-hgw, -0.28, -hgd}, {-hgw, -0.28,  hgd}, {-hgw, 0.0,  hgd}, {-hgw, 0.0, -hgd});

    // 4 raised quadrant sidewalk city blocks (set back 0.20 m behind curbstones so curb-inlet throats stay hollow!)
    const double qIn = rw + 0.20;
    const double qw = hgw - qIn;
    const double qd = hgd - qIn;
    const double qx = qIn + qw * 0.5;
    const double qz = qIn + qd * 0.5;
    for (double sx : {-1.0, 1.0}) {
        for (double sz : {-1.0, 1.0}) {
            mb.addBoxI(ruined ? "bldg_curb" : "bldg_sidewalk", qw, 0.22, qd, sx * qx, 0.11, sz * qz);
        }
    }

    // Crisp zebra crosswalk stripes & lane center dashes
    if (!ruined) {
        const double rw = roadW * 0.5;
        for (int i = -4; i <= 4; ++i) {
            const double off = i * 1.15;
            mb.addBoxI("bldg_road_stripe", 0.52, 0.02, 2.2, off, 0.01,  rw + 1.4);
            mb.addBoxI("bldg_road_stripe", 0.52, 0.02, 2.2, off, 0.01, -rw - 1.4);
            mb.addBoxI("bldg_road_stripe", 2.2, 0.02, 0.52,  rw + 1.4, 0.01, off);
            mb.addBoxI("bldg_road_stripe", 2.2, 0.02, 0.52, -rw - 1.4, 0.01, off);
        }
        for (double p = rw + 5.2; p < gw * 0.48; p += 5.2) {
            mb.addBoxI("bldg_road_stripe", 2.4, 0.02, 0.18,  p, 0.01, 0);
            mb.addBoxI("bldg_road_stripe", 2.4, 0.02, 0.18, -p, 0.01, 0);
        }
        for (double p = rw + 5.2; p < gd * 0.48; p += 5.2) {
            mb.addBoxI("bldg_road_stripe", 0.18, 0.02, 2.4, 0, 0.01,  p);
            mb.addBoxI("bldg_road_stripe", 0.18, 0.02, 2.4, 0, 0.01, -p);
        }
    } else {
        // Blast epicenter scorch crater ring & scattered cracked asphalt in intersection
        mb.addCylinder("bldg_concrete_charred", 9.5, 10.2, 0.03, 18, 0, 0.015, 0);
        mb.addCylinder("bldg_rubble_dust", 5.2, 5.8, 0.05, 14, 0, 0.025, 0);
        for (int i = -2; i <= 2; ++i) {
            mb.addBoxI("bldg_rubble_dust", 0.5, 0.02, 1.9, i * 1.6, 0.012, 8.1);
            mb.addBoxI("bldg_rubble_dust", 0.5, 0.02, 1.9, i * 1.6, 0.012, -8.1);
        }
    }

    // Streetlamps & urban trees lining the sidewalks
    const double lp = roadW * 0.5 + 1.1;
    addStreetLamp(mb, -lp - 9.0,  lp, 0.0, ruined);
    addStreetLamp(mb,  lp + 9.0,  lp, 0.0, false);
    addStreetLamp(mb, -lp - 9.0, -lp, kPi, false);
    addStreetLamp(mb,  lp + 9.0, -lp, kPi, ruined);
    addStreetLamp(mb,  lp,  lp + 11.0, -kPi * 0.5, ruined);
    addStreetLamp(mb, -lp, -lp - 11.0,  kPi * 0.5, false);

    if (!construction) {
        addStreetTree(mb, -lp - 4.0,  lp + 0.6, 5.2, ruined, 11);
        addStreetTree(mb,  lp + 4.0,  lp + 0.6, 4.8, ruined, 22);
        addStreetTree(mb, -lp - 15.0, lp + 0.6, 5.5, ruined, 33);
        addStreetTree(mb,  lp + 15.0, -lp - 0.6, 5.0, ruined, 44);
        addStreetTree(mb, -lp - 12.0, -lp - 0.6, 4.6, ruined, 55);
        addStreetTree(mb,  lp + 0.6, -lp - 16.0, 5.4, ruined, 66);
    }
}

// Enhanced v17 street-level details for the 3 city districts (segmented granite curbs, gutters,
// drain grates, manholes, ADA tactile curb ramps, curved LED lamps, traffic signals, fire hydrants,
// benches, parallel parking stripes, and toggleable Potholes_Light / Potholes_Extra).
inline void addUrbanStreetDetailsV17(ExhibitNode& cityRoot, MeshBuilder& mb, bool ruined, bool construction) {
    const double gw = 74.0, gd = 64.0, roadW = 13.0;
    const double rw = roadW * 0.5;
    const HeightFn flat = [](double, double) { return 0.0; };
    const double curbStep = 1.65;
    // Matching boolean drain holes so concrete gutter strips & curbstones leave genuine hollow openings!
    std::vector<ConvexHole2D> drainHoles;
    for (double sx : {-1.0, 1.0}) {
        for (double sz : {-1.0, 1.0}) {
            drainHoles.push_back(makeRectHole2D({sx * (rw + 4.8),  sz * (rw - 0.22)}, {1, 0}, {0, sz}, 0.38, 0.20));
            drainHoles.push_back(makeRectHole2D({sx * (rw + 18.5), sz * (rw - 0.22)}, {1, 0}, {0, sz}, 0.38, 0.20));
            drainHoles.push_back(makeRectHole2D({sx * (rw - 0.22), sz * (rw + 6.2)},  {0, 1}, {sx, 0}, 0.38, 0.20));
        }
    }
    // Segmented alternating granite curbstones + boolean-cut concrete gutter pans around the 4 quadrants
    for (double sx : {-1.0, 1.0}) {
        for (double sz : {-1.0, 1.0}) {
            const double lenX = gw * 0.5 - rw, lenZ = gd * 0.5 - rw;
            const double x0 = std::min(sx * rw, sx * gw * 0.5), x1 = std::max(sx * rw, sx * gw * 0.5);
            const double z0 = std::min(sz * rw, sz * gd * 0.5), z1 = std::max(sz * rw, sz * gd * 0.5);
            const double gz0 = std::min(sz * (rw - 0.42), sz * rw), gz1 = std::max(sz * (rw - 0.42), sz * rw);
            const double gx0 = std::min(sx * (rw - 0.42), sx * rw), gx1 = std::max(sx * (rw - 0.42), sx * rw);
            emitPolyWithHoles(mb, "bldg_gutter_conc", {{x0, gz0}, {x1, gz0}, {x1, gz1}, {x0, gz1}},
                              drainHoles, [](double, double) { return 0.004; });
            emitPolyWithHoles(mb, "bldg_gutter_conc", {{gx0, z0}, {gx1, z0}, {gx1, z1}, {gx0, z1}},
                              drainHoles, [](double, double) { return 0.004; });
            // Alternating granite curbstones split around ADA crosswalk drops & hollow curb-inlet drain throats!
            auto emitSplitCurbAxis = [&](bool alongX, double len, const std::vector<double>& inletCenters) {
                std::vector<double> cuts;
                const int n = static_cast<int>(std::floor(len / curbStep));
                for (int i = 0; i <= n; ++i) cuts.push_back(rw + i * (len / n));
                for (double ic : inletCenters) { cuts.push_back(ic - 0.38); cuts.push_back(ic + 0.38); }
                std::sort(cuts.begin(), cuts.end());
                std::vector<double> u;
                for (double v : cuts) if (u.empty() || v - u.back() > 0.05) u.push_back(v);
                for (size_t i = 0; i + 1 < u.size(); ++i) {
                    const double cmid = 0.5 * (u[i] + u[i + 1]);
                    const double clen = (u[i + 1] - u[i]) * 0.97;
                    bool isInlet = false;
                    for (double ic : inletCenters) if (std::abs(cmid - ic) < 0.36) isInlet = true;
                    if (isInlet) continue; // real hollow opening beneath addRecessedDrainGrate hood lintel!
                    const bool drop = (cmid < rw + 2.35 && !ruined);
                    const char* cm = drop ? "bldg_concrete_light" : ((i % 2 == 0) ? "bldg_curb_light" : "bldg_curb_dark");
                    if (alongX) mb.addBoxI(cm, clen, drop ? 0.04 : 0.24, 0.20, sx * cmid, drop ? 0.02 : 0.12, sz * (rw + 0.10));
                    else        mb.addBoxI(cm, 0.20, drop ? 0.04 : 0.24, clen, sx * (rw + 0.10), drop ? 0.02 : 0.12, sz * cmid);
                }
            };
            emitSplitCurbAxis(true,  lenX, {rw + 4.8, rw + 18.5});
            emitSplitCurbAxis(false, lenZ, {rw + 6.2});
            // Dropped-curb ADA tactile ramps aligned with the crosswalks
            if (!ruined) {
                addCurbRampADA(mb, {sx * (rw + 1.45), sz * rw}, {0, -sz}, flat, 1.55, 1.05, 0.015, 0.225);
                addCurbRampADA(mb, {sx * rw, sz * (rw + 1.45)}, {-sx, 0}, flat, 1.55, 1.05, 0.015, 0.225);
            }
            // True recessed hollow catch-basin drain grates fitted INSIDE the boolean-cut holes!
            addRecessedDrainGrate(mb, {sx * (rw + 4.8),  sz * (rw - 0.22)}, {1, 0}, {0, sz}, 0.76, 0.40, true, flat, 0.002, 0.22);
            addRecessedDrainGrate(mb, {sx * (rw + 18.5), sz * (rw - 0.22)}, {1, 0}, {0, sz}, 0.76, 0.40, true, flat, 0.002, 0.22);
            addRecessedDrainGrate(mb, {sx * (rw - 0.22), sz * (rw + 6.2)},  {0, 1}, {sx, 0}, 0.76, 0.40, true, flat, 0.002, 0.22);
            // Fire hydrants, benches, trash bins, upgraded v19 signals, fingerposts & wayfinding!
            const double sy = 0.22;
            if (!ruined) {
                if (sx * sz > 0) {
                    addTrafficSignalMast(mb, sx * (rw + 0.95), sy, sz * (rw + 0.95), std::atan2(-sx, -sz), 4.6, (sx > 0) ? 2 : 0, (sx > 0) ? 0 : 1);
                } else if (sx > 0 && sz < 0) {
                    props::addWayfindingFingerpostYellow(mb, sx * (rw + 1.05), sy, sz * (rw + 1.05), 0.35);
                } else {
                    props::addFingerpostGreen(mb, sx * (rw + 1.05), sy, sz * (rw + 1.05), -0.35);
                }
                addFireHydrant(mb, sx * (rw + 3.6), sy, sz * (rw + 0.72), (sz > 0) ? kPi : 0.0);
                addTrashBin(mb, sx * (rw + 2.8), sy, sz * (rw + 3.4));
                if (!construction && sz > 0) {
                    addParkBench(mb, sx * (rw + 7.5), sy, sz * (rw + 1.35), kPi);
                }
            } else {
                addFireHydrant(mb, sx * (rw + 3.8), sy, sz * (rw + 0.72), 0.2);
            }
            // Modern sleek road-arm LED lamps along outer avenue stretches
            if (!ruined) {
                addStreetLampCurved(mb, sx * (rw + 16.0), sy, sz * (rw + 0.85), (sz > 0) ? kPi : 0.0, 6.4, 1.85);
                addStreetLampCurved(mb, sx * (rw + 0.85), sy, sz * (rw + 16.5), (sx > 0) ? -kPi * 0.5 : kPi * 0.5, 6.4, 1.85);
            }
        }
    }
    // Feature all 3 architectural bus shelters + wayfinding totem + transit pole on intact city sidewalks
    // (centered cleanly between rw + 3.6 = 10.1 hydrants and lp + 9.0 = 16.6 Halo lamps!)
    if (!ruined && !construction) {
        props::addBusShelterWellington(mb, -13.2, 0.22, -rw - 1.80, 0.0, 0.90);
        props::addBusStopFlagManchester(mb, -10.8, 0.22, -rw - 0.85, 0.0);
        props::addBusShelterFortWashington(mb, 13.2, 0.22, -rw - 1.80, 0.0, 0.90);
        props::addTransitArrivalPole(mb, 15.6, 0.22, -rw - 0.85, 0.0);
        props::addBusShelterLesnaya(mb, -rw - 1.85, 0.22, -14.2, kPi * 0.5, 0.88);
        props::addWayfindingTotem(mb, rw + 2.25, 0.22, -rw - 2.35, -kPi * 0.25);
        props::addWayfindingTotem(mb, -rw - 2.25, 0.22, rw + 2.35, kPi * 0.75);
    }
    // Crisp double-yellow centerline dividers on intact downtown avenues + stop bars + manholes
    if (!ruined) {
        for (double sgn : {-1.0, 1.0}) {
            mb.addBoxI("bldg_road_stripe", 5.4, 0.018, 0.36, sgn * -3.3, 0.012, sgn * (rw + 3.05));
            mb.addBoxI("bldg_road_stripe", 0.36, 0.018, 5.4, sgn * (rw + 3.05), 0.012, sgn * 3.3);
        }
        // Parallel parking bays on the eastern & western flank avenues
        for (int k = 0; k < 3; ++k) {
            const double px = rw + 8.0 + k * 5.6;
            mb.addBoxI("bldg_road_stripe", 0.12, 0.018, 2.1,  px, 0.012,  rw - 1.15);
            mb.addBoxI("bldg_road_stripe", 0.12, 0.018, 2.1, -px, 0.012, -rw + 1.15);
            if (k == 0) {
                mb.addBoxI("bldg_parking_blue", 3.4, 0.016, 1.55, px + 2.8, 0.011, rw - 1.15);
            }
        }
    }
    const double mhY = ruined ? 0.042 : 0.0;
    addRecessedManhole(mb, {0.0, 0.0},     0.52, flat, mhY, 12);
    addRecessedManhole(mb, {18.5, -2.1},   0.44, flat, 0.0, 12);
    addRecessedManhole(mb, {-21.0, 2.4},   0.44, flat, 0.0, 12);
    addRecessedManhole(mb, {2.2, 19.5},    0.44, flat, 0.0, 12);
    addRecessedManhole(mb, {-2.0, -20.5},  0.44, flat, 0.0, 12);

    // Toggleable 3D multi-layered potholes (more & larger in construction & apocalypse districts!)
    ExhibitNode potL{"Potholes_Light", {0, 0, 0}, {}, {}, {0, 0, 0, 1}};
    ExhibitNode potE{"Potholes_Extra", {0, 0, 0}, {}, {}, {0, 0, 0, 1}};
    const std::vector<std::array<double, 4>> spots = {
        {13.5, -2.6, 0.62, 0.46}, {-15.2, 3.1, 0.58, 0.44}, {3.2, 14.8, 0.66, 0.50}, {-3.4, -15.6, 0.55, 0.42},
        {26.0, 2.8, 0.72, 0.52},  {-26.5, -2.8, 0.64, 0.48}, {-2.8, 25.5, 0.68, 0.52}, {2.9, -25.2, 0.60, 0.46},
        {19.8, 3.4, 0.78, 0.58},  {-19.4, -3.5, 0.74, 0.54}, {31.5, -3.1, 0.82, 0.62}, {-32.0, 2.5, 0.70, 0.55},
        {3.5, 30.2, 0.76, 0.58},  {-3.8, -30.5, 0.80, 0.60}, {11.2, 2.9, 0.58, 0.44}, {-11.8, -2.5, 0.64, 0.48},
    };
    const int nLight = ruined ? 7 : (construction ? 5 : 3);
    const int nExtra = ruined ? 9 : (construction ? 7 : 6);
    for (int i = 0; i < std::min<int>(nLight + nExtra, spots.size()); ++i) {
        const auto& s = spots[i];
        const double sc = ruined ? 1.28 : (construction ? 1.08 : 0.92);
        addPothole3D(i < nLight ? potL.mesh : potE.mesh, s[0], s[1], s[2] * sc, s[3] * sc,
                     i * 0.55, !ruined || (i % 2 == 0), flat, 9100 + i * 73);
    }
    cityRoot.children.push_back(std::move(potL));
    cityRoot.children.push_back(std::move(potE));
}

// Helper: wrap a BuiltBuilding into a placed child ExhibitNode at (x, y, z, yaw)
inline ExhibitNode placeBuildingNode(BuiltBuilding&& bb, const std::string& label, double x, double y, double z, double yaw) {
    bb.root.name = label;
    bb.root.translation = {x, y, z};
    bb.root.rotation = quatY(yaw);
    return std::move(bb.root);
}

// ---------------------------------------------------------------------------
// 1. `city_downtown` — Urban Centre (Completed Showcase + 1 Active Build)
// ---------------------------------------------------------------------------
inline BuiltBuilding buildCityDowntown() {
    BuiltBuilding out;
    out.root.name = "Exhibit_CityDowntown";
    ExhibitNode street{"Static", {}, {}, {}, {0, 0, 0, 1}};
    buildUrbanStreetGrid(street.mesh, false, false);
    addUrbanStreetDetailsV17(out.root, street.mesh, false, false);
    out.root.children.push_back(std::move(street));

    // NW Block: Hero 11F Terracotta-Fin Curtain-Wall Tower (Img 9!)
    {
        BuildingSpec s;
        s.name = "NW_CurtainTerra"; s.facade = FacadeStyle::CurtainTerracotta;
        s.baysX = 5; s.baysZ = 4; s.bayW = 3.1; s.bayD = 3.1; s.floors = 11; s.groundH = 4.6;
        s.detailed = false; s.includePlinth = false; s.hasRoofComms = true; s.seed = 101;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_NW_Curtain", -18.5, 0.22, -16.5, 0.0));
    }
    // NE Block: Hero 10F White Diamond-Twist Tower (Img 16!)
    {
        BuildingSpec s;
        s.name = "NE_WhiteDiamond"; s.facade = FacadeStyle::WhiteDiamond;
        s.baysX = 5; s.baysZ = 4; s.bayW = 3.0; s.bayD = 3.0; s.floors = 10; s.groundH = 4.4;
        s.detailed = false; s.includePlinth = false; s.seed = 202;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_NE_Diamond", 18.0, 0.22, -16.5, 0.0));
    }
    // SW Block: Folded Copper Origami 6F Office (Img 14!) + Charcoal-Cyan 5F Annex (Img 12!)
    {
        BuildingSpec s;
        s.name = "SW_Copper"; s.facade = FacadeStyle::CopperOrigami;
        s.baysX = 5; s.baysZ = 4; s.bayW = 3.0; s.bayD = 3.0; s.floors = 6; s.groundH = 4.2;
        s.detailed = false; s.includePlinth = false; s.seed = 303;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_SW_Copper", -17.5, 0.22, 16.0, kPi));
    }
    // SE Block: Active Construction 9F High-Rise w/ Yellow Tower Crane & Scaffolding!
    {
        BuildingSpec s;
        s.name = "SE_Const"; s.facade = FacadeStyle::EmeraldCantilever;
        s.baysX = 4; s.baysZ = 4; s.bayW = 3.1; s.bayD = 3.1; s.floors = 9; s.groundH = 4.2;
        s.state = BuildingState::Construction; s.progress = 0.78;
        s.hasScaffold = true; s.hasCrane = true; s.craneColor = "bldg_crane_yellow";
        s.craneOffset = {9.4, 0, -2.5}; s.craneYaw = -1.25; s.hasPumpBoom = true;
        s.detailed = false; s.includePlinth = false; s.seed = 404;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_SE_Const", 17.5, 0.22, 16.5, kPi));
    }
    // Extra outer flanking buildings for rich skyline silhouette
    {
        BuildingSpec s;
        s.name = "W_Origami"; s.facade = FacadeStyle::OrigamiWhite;
        s.baysX = 3; s.baysZ = 4; s.bayW = 3.1; s.bayD = 3.0; s.floors = 5; s.groundH = 4.0;
        s.detailed = false; s.includePlinth = false; s.seed = 505;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_W_Origami", -31.0, 0.22, 16.0, kPi * 0.5));
    }
    {
        BuildingSpec s;
        s.name = "E_Amber"; s.facade = FacadeStyle::AmberStagger;
        s.baysX = 3; s.baysZ = 4; s.bayW = 3.0; s.bayD = 3.0; s.floors = 7; s.groundH = 4.1;
        s.detailed = false; s.includePlinth = false; s.seed = 606;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_E_Amber", 30.8, 0.22, -16.5, -kPi * 0.5));
    }
    out.width = 74; out.depth = 64; out.totalHeight = 46;
    return out;
}

// ---------------------------------------------------------------------------
// 2. `city_construction` — Multi-Tower Construction District (Images 1–5!)
// ---------------------------------------------------------------------------
inline BuiltBuilding buildCityConstruction() {
    BuiltBuilding out;
    out.root.name = "Exhibit_CityConstruction";
    ExhibitNode street{"Static", {}, {}, {}, {0, 0, 0, 1}};
    buildUrbanStreetGrid(street.mesh, false, true);
    addUrbanStreetDetailsV17(out.root, street.mesh, false, true);
    // Site office portacabins & material yard in foreground quadrant
    addSitePortacabin(street.mesh, {-26.5, 0.22, 23.5}, 0.0);
    addSitePortacabin(street.mesh, {-26.5, 2.95, 23.5}, 0.0);
    addSiteGearCluster(street.mesh, {-17.0, 0.22, 24.5}, 0.2);
    addSiteGearCluster(street.mesh, {24.5, 0.22, 23.5}, -0.35);
    out.root.children.push_back(std::move(street));

    // NW: 10F High-Rise @ 80% w/ RED tower crane, orange shores, netting, Alimak hoist & red pump boom (Img 1–2!)
    {
        BuildingSpec s;
        s.name = "C_NW_Red"; s.facade = FacadeStyle::TerracottaFluted;
        s.baysX = 5; s.baysZ = 4; s.bayW = 3.1; s.bayD = 3.1; s.floors = 10; s.groundH = 4.2;
        s.state = BuildingState::Construction; s.progress = 0.80;
        s.hasScaffold = true; s.hasCrane = true; s.craneColor = "bldg_crane_red";
        s.craneOffset = {9.8, 0, 4.2}; s.craneYaw = -2.1; s.hasPumpBoom = true; s.hasHoist = true;
        s.detailed = false; s.includePlinth = false; s.seed = 701;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_Const_NW", -19.5, 0.22, -16.5, 0.0));
    }
    // NE: 8F Tower @ 62% w/ YELLOW Potain crane & yellow shoring props (Img 3–4!)
    {
        BuildingSpec s;
        s.name = "C_NE_Yellow"; s.facade = FacadeStyle::LimestoneBronze;
        s.baysX = 5; s.baysZ = 4; s.bayW = 3.0; s.bayD = 3.0; s.floors = 8; s.groundH = 4.2;
        s.state = BuildingState::Construction; s.progress = 0.62; s.yellowProps = true;
        s.hasScaffold = false; s.hasCrane = true; s.craneColor = "bldg_crane_yellow";
        s.craneOffset = {-9.5, 0, 5.2}; s.craneYaw = 0.85;
        s.detailed = false; s.includePlinth = false; s.seed = 702;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_Const_NE", 20.0, 0.22, -16.5, 0.0));
    }
    // SE: 7F Block @ 90% wrapped in FULL galvanized scaffolding w/ red toe-boards & BLUE crane (Img 5!)
    {
        BuildingSpec s;
        s.name = "C_SE_Blue"; s.facade = FacadeStyle::CobaltChecker;
        s.baysX = 4; s.baysZ = 4; s.bayW = 3.0; s.bayD = 3.0; s.floors = 7; s.groundH = 4.0;
        s.state = BuildingState::Construction; s.progress = 0.90;
        s.hasScaffold = true; s.scaffoldAllSides = false; s.hasCrane = true; s.craneColor = "bldg_crane_blue";
        s.craneOffset = {-8.8, 0, 4.5}; s.craneYaw = 1.65;
        s.detailed = false; s.includePlinth = false; s.seed = 703;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_Const_SE", 19.5, 0.22, 16.0, kPi));
    }
    // SW: 6F early-stage RC frame @ 50% (bare concrete slabs, columns, yellow props, huge rebar starter cages!)
    {
        BuildingSpec s;
        s.name = "C_SW_Frame"; s.facade = FacadeStyle::CharcoalCyan;
        s.baysX = 4; s.baysZ = 3; s.bayW = 3.1; s.bayD = 3.1; s.floors = 6; s.groundH = 4.2;
        s.state = BuildingState::Construction; s.progress = 0.50;
        s.hasScaffold = false; s.hasCrane = false; s.hasPumpBoom = true;
        s.detailed = false; s.includePlinth = false; s.seed = 704;
        out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), "Bldg_Const_SW", -18.5, 0.22, 14.5, kPi));
    }
    out.width = 74; out.depth = 64; out.totalHeight = 46;
    return out;
}

// ---------------------------------------------------------------------------
// 3. `city_apocalypse` — Nuclear / Apocalypse City (Noisy-UV-Sphere Fractured!)
//    Airburst centered above the intersection blows jagged craters out of all
//    4 surrounding towers, exposing bent rebar & spilling real 3D rubble piles!
//    Hero NW tower records live `*.fracture.bin` keyframes for interactive Detonate!
// ---------------------------------------------------------------------------
inline BuiltBuilding buildCityApocalypse() {
    BuiltBuilding out;
    out.root.name = "Exhibit_CityApocalypse";
    ExhibitNode street{"Static", {}, {}, {}, {0, 0, 0, 1}};
    buildUrbanStreetGrid(street.mesh, true, false);
    addUrbanStreetDetailsV17(out.root, street.mesh, true, false);
    // Toppled snapped yellow tower crane fallen across the central asphalt intersection
    addToppledCrane(street.mesh, {11.0, 0.22, 10.5}, -2.42);
    out.root.children.push_back(std::move(street));

    // Shared airburst epicenter in world space above the intersection!
    const Vec3 airburst{0.0, 14.5, 0.0};
    auto makeLocalBlast = [&](const Vec3& bldgPos, double yaw, double radius, double yShift, uint64_t seed) {
        const Vec3 d = (airburst + Vec3{0, yShift, 0}) - bldgPos;
        const double c = std::cos(-yaw), s = std::sin(-yaw);
        NoisyBlastSphere bs;
        bs.center = {d.x * c - d.z * s, d.y, d.x * s + d.z * c};
        bs.radius = radius;
        bs.noiseAmp = 0.26;
        bs.noiseFreq = 2.05;
        bs.seed = seed;
        bs.impulse = 17.5;
        bs.glassMargin = 8.5;
        return bs;
    };

    // NW Hero Tower (10F Curtain-Terracotta) — massive corner crater facing intersection!
    {
        BuildingSpec s;
        s.name = "A_NW"; s.facade = FacadeStyle::CurtainTerracotta;
        s.baysX = 4; s.baysZ = 4; s.bayW = 3.1; s.bayD = 3.1; s.floors = 10; s.groundH = 4.4;
        s.state = BuildingState::Fractured; s.detailed = false; s.includePlinth = false;
        s.maxPhysicsShards = 190; s.seed = 901; s.emitBlastSphereViz = false;
        // Local blast centered right near the front-right (+X, +Z) corner facing intersection
        NoisyBlastSphere bs;
        bs.center = {6.8, 16.5, 6.6}; bs.radius = 9.2; bs.noiseAmp = 0.28; bs.seed = 901; bs.impulse = 18.0; bs.glassMargin = 7.5;
        s.blasts.push_back(bs);
        auto bb = generateBuilding(s, false);
        out.rebarBars += bb.rebarBars;
        out.root.children.push_back(placeBuildingNode(std::move(bb), "Bldg_Apoc_NW", -15.2, 0.22, -14.2, 0.0));
    }
    // NE Hero Tower (9F White Diamond-Twist) — punched through mid-front facing intersection!
    {
        BuildingSpec s;
        s.name = "A_NE"; s.facade = FacadeStyle::WhiteDiamond;
        s.baysX = 4; s.baysZ = 4; s.bayW = 3.0; s.bayD = 3.0; s.floors = 9; s.groundH = 4.2;
        s.state = BuildingState::Fractured; s.detailed = false; s.includePlinth = false;
        s.maxPhysicsShards = 160; s.seed = 902; s.emitBlastSphereViz = false;
        NoisyBlastSphere bs;
        bs.center = {-6.2, 13.5, 6.0}; bs.radius = 8.4; bs.noiseAmp = 0.30; bs.seed = 902; bs.impulse = 16.5; bs.glassMargin = 8.0;
        s.blasts.push_back(bs);
        auto bb = generateBuilding(s, false);
        out.rebarBars += bb.rebarBars;
        out.root.children.push_back(placeBuildingNode(std::move(bb), "Bldg_Apoc_NE", 15.2, 0.22, -14.2, 0.0));
    }
    // SW Block (6F Copper Origami) — upper half sheared off by shockwave!
    {
        BuildingSpec s;
        s.name = "A_SW"; s.facade = FacadeStyle::CopperOrigami;
        s.baysX = 4; s.baysZ = 3; s.bayW = 3.0; s.bayD = 3.0; s.floors = 6; s.groundH = 4.1;
        s.state = BuildingState::Fractured; s.detailed = false; s.includePlinth = false;
        s.maxPhysicsShards = 135; s.seed = 903; s.emitBlastSphereViz = false;
        s.blasts.push_back(makeLocalBlast({-15.5, 0.22, 14.0}, kPi, 16.5, 1.5, 903));
        auto bb = generateBuilding(s, false);
        out.rebarBars += bb.rebarBars;
        out.root.children.push_back(placeBuildingNode(std::move(bb), "Bldg_Apoc_SW", -15.5, 0.22, 14.0, kPi));
    }
    // SE Block (7F Limestone-Bronze) — blasted lower/mid corner behind toppled crane!
    {
        BuildingSpec s;
        s.name = "A_SE"; s.facade = FacadeStyle::LimestoneBronze;
        s.baysX = 4; s.baysZ = 3; s.bayW = 3.0; s.bayD = 3.0; s.floors = 7; s.groundH = 4.1;
        s.state = BuildingState::Fractured; s.detailed = false; s.includePlinth = false;
        s.maxPhysicsShards = 135; s.seed = 904; s.emitBlastSphereViz = false;
        NoisyBlastSphere bs;
        bs.center = {6.0, 12.0, 5.2}; bs.radius = 7.8; bs.noiseAmp = 0.28; bs.seed = 904; bs.impulse = 16.0; bs.glassMargin = 7.0;
        s.blasts.push_back(bs);
        auto bb = generateBuilding(s, false);
        out.rebarBars += bb.rebarBars;
        out.root.children.push_back(placeBuildingNode(std::move(bb), "Bldg_Apoc_SE", 15.8, 0.22, 14.5, kPi));
    }

    // Export one toggleable giant central noisy UV airburst sphere visualizer above the intersection!
    ExhibitNode viz{"BlastSphereViz", {}, {}, {}, {0, 0, 0, 1}};
    NoisyBlastSphere central;
    central.center = airburst; central.radius = 12.8; central.noiseAmp = 0.26; central.noiseFreq = 2.0; central.seed = 900;
    central.emitVisualizer(viz.mesh, 20, 12);
    out.root.children.push_back(std::move(viz));

    out.width = 74; out.depth = 64; out.totalHeight = 38;
    return out;
}

// ---------------------------------------------------------------------------
// 4. `bldg_construction_kit` — Standalone Equipment, Scaffolding & Rebar Kit
// ---------------------------------------------------------------------------
inline BuiltBuilding buildConstructionKit() {
    BuiltBuilding out;
    out.root.name = "Exhibit_ConstructionKit";
    ExhibitNode stat{"Static", {}, {}, {}, {0, 0, 0, 1}};
    MeshBuilder& mb = stat.mesh;

    // Clean concrete display staging plinth (22 m × 12 m)
    mb.addBoxI("bldg_sidewalk", 24.0, 0.32, 14.0, 0, -0.16, 0);
    mb.addBoxI("bldg_curb", 24.4, 0.28, 14.4, 0, -0.18, 0);

    // 1. Galvanized Facade Scaffolding 2-bay × 3-lift showcase w/ terracotta-red toe-boards
    mb.pushTranslate(-7.5, 0, -3.5);
    addScaffoldRun(mb, -2.6, 2.6, 0, 6.45, 1.05, 2.6, 2.15);
    mb.pop();

    // 2. Red Articulated Concrete Placing Boom on yellow pedestal
    addConcretePlacingBoom(mb, {-1.2, 0, -3.2}, 4.5, 0.55);

    // 3. External Alimak Construction Hoist
    addExternalHoist(mb, {4.2, 0, -3.6}, 0.0, 8.2, 0.42);

    // 4. Orange & Yellow Acrow Shoring Prop Bay + H20 Timber Formwork + Rebar Cages on top
    mb.pushTranslate(-7.5, 0, 3.2);
    mb.addBoxI("bldg_concrete_slab", 4.2, 0.24, 3.2, 0, 0.12, 0);
    mb.addBoxI("bldg_concrete_slab", 4.2, 0.26, 3.2, 0, 3.15, 0);
    addShoringFloor(mb, 4.0, 3.0, 0.24, 3.02, "bldg_shore_orange", true);
    addEdgeProtection(mb, 4.0, 3.0, 3.28, true, false);
    addRebarCageColumn(mb, -1.5, 3.28, -1.1, 0.56, 0.56, 2.1, 3, 3, 0.42);
    addRebarCageColumn(mb,  1.5, 3.28,  1.1, 0.56, 0.56, 2.1, 3, 3, 0.42);
    mb.pop();

    // 5. Standalone Column & Shear-Wall Rebar Starter Cages on concrete footing blocks
    mb.addBoxI("bldg_concrete_raw", 1.1, 0.45, 1.1, -1.8, 0.225, 3.2);
    addRebarCageColumn(mb, -1.8, 0.45, 3.2, 0.68, 0.68, 3.2, 4, 4, 0.36);
    mb.addBoxI("bldg_concrete_raw", 2.8, 0.45, 0.72, 1.2, 0.225, 3.2);
    addRebarCageWall(mb, {0.0, 0, 3.2}, {2.4, 0, 3.2}, 0.45, 0.36, 2.9, 0.36);

    // 6. Site Office Portacabin + Rebar Bundle / Crate / Blue Dump Skip
    addSiteGearCluster(mb, {7.2, 0, 2.8}, -0.2);

    out.root.children.push_back(std::move(stat));
    // 7. Compact Demo Hammerhead Tower Crane (Potain Yellow)
    out.root.children.push_back(buildTowerCrane("Kit", "bldg_crane_yellow", {8.8, 0, -3.2}, 11.8, 12.5, 6.4, -0.65));

    out.width = 24; out.depth = 14; out.totalHeight = 19;
    return out;
}

// ---------------------------------------------------------------------------
// Helper: compact showcase lot building for the 3 small-block road exhibits
// ---------------------------------------------------------------------------
inline void placeRoadBlockBuilding(
    BuiltBuilding& out, MeshBuilder& groundMb,
    const std::string& label, FacadeStyle facade,
    double cx, double cz, double yaw,
    int baysX, int baysZ, double bayW, int floors,
    const HeightFn& hfn, uint64_t seed, bool addRetaining = false
) {
    const double W = baysX * bayW, D = baysZ * bayW;
    const LotElevation lot = sampleLotElevation(hfn, cx, cz, W * 0.56, D * 0.56);
    const double baseY = (lot.maxY - lot.minY < 0.08) ? (lot.centerY + 0.14) : (lot.maxY + 0.14);
    const double fDepth = (lot.maxY - lot.minY < 0.08) ? 0.0 : ((lot.maxY - lot.minY) + 2.2);

    // Subtle paved terrace slab right under the building footprint
    groundMb.pushTRS({cx, baseY - 0.06, cz}, {0, yaw, 0});
    groundMb.addBoxI("bldg_paver_b", W + 2.2, 0.14, D + 2.2, 0, 0, 0);
    groundMb.addBoxI("bldg_curb_light", W + 2.48, 0.16, D + 2.48, 0, -0.02, 0);
    groundMb.pop();

    // Optional concrete retaining wall + guardrail on sloped downhill terrace sides
    if (addRetaining && fDepth > 0.5) {
        const double cy = std::cos(yaw), sy = std::sin(yaw);
        auto rot = [&](double lx, double lz) -> Vec2 { return {cx + lx * cy + lz * sy, cz - lx * sy + lz * cy}; };
        const double hw = W * 0.5 + 1.25, hd = D * 0.5 + 1.25;
        const Vec2 c0 = rot(-hw, -hd), c1 = rot(hw, -hd), c2 = rot(hw, hd), c3 = rot(-hw, hd);
        addRetainingWall(groundMb, c0, c1, baseY, hfn, true);
        addRetainingWall(groundMb, c1, c2, baseY, hfn, true);
        addRetainingWall(groundMb, c2, c3, baseY, hfn, true);
        addRetainingWall(groundMb, c3, c0, baseY, hfn, true);
    }

    BuildingSpec s;
    s.name = label;
    s.facade = facade;
    s.baysX = baysX; s.baysZ = baysZ;
    s.bayW = bayW; s.bayD = bayW;
    s.floors = floors; s.groundH = 4.25; s.floorH = 3.15;
    s.state = BuildingState::Completed;
    s.includePlinth = false;
    s.detailed = true;
    s.foundationDepth = fDepth;
    s.seed = seed;
    out.root.children.push_back(placeBuildingNode(generateBuilding(s, false), label, cx, baseY, cz, yaw));
}

// ---------------------------------------------------------------------------
// 5. `road_junction_block` — Small-Block Multi-Curve Spline Hub (58×58 m, flat)
//    Demonstrates a 5-way single-point hub (3 curves meeting at origin),
//    a 3-way acute Y-junction (SW branch), parallel + 45° angled parking,
//    tiled sidewalks, alternating granite curbs, ADA ramps, drains, manholes,
//    strictly upright city props, toggleable potholes, and v17 ground floors!
// ---------------------------------------------------------------------------
inline BuiltBuilding buildRoadJunctionBlock() {
    BuiltBuilding out;
    out.root.name = "Exhibit_RoadJunctionBlock";
    const HeightFn flat = makeTerrainHeightFn(TerrainProfile::Flat, 29.0);

    RoadNetworkSpec rs;
    rs.name = "RoadNet_JunctionBlock";
    rs.halfExtent = 29.0;
    rs.heightFn = flat;
    rs.clusterRadius = 2.65;
    rs.filletRadius = 1.65;
    rs.potholesLight = 6;
    rs.potholesExtra = 10;
    rs.wetPuddles = true;
    rs.busShelterStyle = 2; // Lesnaya sculptural Y-branch shelter on hero road block!
    rs.seed = 1710;

    // 1. Curved E-W main boulevard w/ parallel parking bays (incl. blue ADA stall + pay station)
    rs.splines.push_back({"main_blvd",
        {{-28.5, 4.2}, {-13.5, 1.8}, {0.0, 0.0}, {13.5, -1.8}, {28.5, -4.0}},
        3.15, 2.35, true, true, true, ParkingMode::ParallelRight});
    // 2. Curved N-S cross avenue w/ 45° angled parking bays on north/south arms
    rs.splines.push_back({"cross_ave",
        {{-4.0, -28.5}, {-1.6, -13.0}, {0.0, 0.0}, {1.6, 13.0}, {4.0, 28.5}},
        2.90, 2.20, true, true, true, ParkingMode::AngledRight});
    // 3. Third diagonal spline converging into the EXACT SAME central hub (0, 0) -> 5-way junction!
    rs.splines.push_back({"diag_spur",
        {{0.0, 0.0}, {9.5, 9.2}, {19.0, 18.2}, {27.8, 26.8}},
        2.55, 2.00, false, true, true, ParkingMode::None});
    // 4. SW secondary branch sweeping into main_blvd -> 3-way curved Y/T-junction!
    rs.splines.push_back({"west_branch",
        {{-26.5, 25.0}, {-19.8, 13.8}, {-14.2, 2.0}},
        2.35, 1.85, false, true, true, ParkingMode::None});

    auto net = buildRoadNetwork(rs);
    std::printf("  [roads] road_junction_block: %d junctions (max degree %d), %d segments\n",
                net.junctionCount, net.maxJunctionDegree, net.segmentCount);
    MeshBuilder& gmb = net.root.mesh;

    // 4 compact 3-4 story showcase buildings displaying our brand-new v17 podium archetypes!
    placeRoadBlockBuilding(out, gmb, "Bldg_NW_Retail",     FacadeStyle::AmberStagger,   -17.8, -17.4,  0.12, 4, 3, 2.80, 4, flat, 701);
    placeRoadBlockBuilding(out, gmb, "Bldg_NE_Lobby",      FacadeStyle::LimestoneWave,   16.8, -16.5, -0.18, 4, 3, 2.85, 4, flat, 702);
    placeRoadBlockBuilding(out, gmb, "Bldg_SW_Pavilion",   FacadeStyle::SawtoothTimber,  -9.2,  18.2,  kPi - 0.14, 3, 3, 2.75, 3, flat, 703);
    placeRoadBlockBuilding(out, gmb, "Bldg_SE_Colonnade",  FacadeStyle::OrigamiWhite,    22.6,  10.0, -kPi * 0.66, 3, 2, 2.55, 3, flat, 704);

    out.root.children.push_back(std::move(net.root));
    out.width = 58.0; out.depth = 58.0; out.totalHeight = 16.5;
    return out;
}

// ---------------------------------------------------------------------------
// 6. `road_hillside_block` — Inclined / Mountain-Slope Spline Block (58×58 m)
//    Roads drape smoothly over a continuous ~7.5 m hillside incline with a
//    sloped 4-way X-junction & upper 3-way ridge junction, parallel parking,
//    strictly upright street props, retaining walls & deep granite building
//    foundation skirts so nothing floats!
// ---------------------------------------------------------------------------
inline BuiltBuilding buildRoadHillsideBlock() {
    BuiltBuilding out;
    out.root.name = "Exhibit_RoadHillsideBlock";
    const HeightFn hill = makeTerrainHeightFn(TerrainProfile::SteepRidge, 29.0);

    RoadNetworkSpec rs;
    rs.name = "RoadNet_HillsideBlock";
    rs.halfExtent = 29.0;
    rs.heightFn = hill;
    rs.clusterRadius = 2.65;
    rs.filletRadius = 1.65;
    rs.potholesLight = 5;
    rs.potholesExtra = 9;
    rs.wetPuddles = true;
    rs.busShelterStyle = 1; // Fort Washington louvered shelter on hillside block!
    rs.seed = 1720;

    // 1. Diagonal hill-climb spline climbing continuously from SE (+24,+27) to NW (-24,-27)
    rs.splines.push_back({"hill_spine",
        {{23.5, 27.5}, {10.5, 13.0}, {0.0, 0.0}, {-11.0, -12.5}, {-24.5, -27.5}},
        2.95, 2.20, true, true, true, ParkingMode::ParallelRight});
    // 2. Cross-contour curved street crossing at mid-slope (0, 0) -> sloped 4-way X-junction!
    rs.splines.push_back({"contour_mid",
        {{-27.5, 14.5}, {-13.0, 7.0}, {0.0, 0.0}, {13.5, -7.0}, {27.5, -14.5}},
        2.70, 2.05, false, true, true, ParkingMode::ParallelLeft});
    // 3. Upper ridge spur joining hill_spine at (-11, -12.5) -> sloped 3-way Y-junction!
    rs.splines.push_back({"ridge_spur",
        {{-11.0, -12.5}, {-3.2, -20.2}, {6.8, -27.5}},
        2.45, 1.90, false, true, true, ParkingMode::None});

    auto net = buildRoadNetwork(rs);
    std::printf("  [roads] road_hillside_block: %d junctions (max degree %d), %d segments\n",
                net.junctionCount, net.maxJunctionDegree, net.segmentCount);
    MeshBuilder& gmb = net.root.mesh;

    // 3 stepped hillside buildings seated on retaining terraces w/ deep dressed-granite foundation skirts!
    placeRoadBlockBuilding(out, gmb, "Bldg_Hill_Lower", FacadeStyle::TerracottaFluted,   0.0,  19.8,  kPi + 0.15, 4, 3, 2.75, 3, hill, 711, true);
    placeRoadBlockBuilding(out, gmb, "Bldg_Hill_MidE",  FacadeStyle::CobaltChecker,     20.4,   3.6, -kPi * 0.56, 3, 3, 2.65, 3, hill, 712, true);
    placeRoadBlockBuilding(out, gmb, "Bldg_Hill_Upper", FacadeStyle::EmeraldCantilever,-20.2,  -4.2,  kPi * 0.42, 4, 3, 2.75, 4, hill, 713, true);

    out.root.children.push_back(std::move(net.root));
    out.width = 58.0; out.depth = 58.0; out.totalHeight = 23.0;
    return out;
}

// ---------------------------------------------------------------------------
// 7. `road_stress_junctions` — 6-Way Starburst & Acute Crisscross Test Pad
//    Demonstrates 3 splines (6 arms) converging into ONE point at (-9, -3),
//    plus sharp acute (~32°-68°) crisscrossing roads, 45° angled & parallel
//    parking, heavy potholes, traffic cones, and unobstructed junction views!
// ---------------------------------------------------------------------------
inline BuiltBuilding buildRoadStressJunctions() {
    BuiltBuilding out;
    out.root.name = "Exhibit_RoadStressJunctions";
    const HeightFn flat = makeTerrainHeightFn(TerrainProfile::Flat, 30.0);

    RoadNetworkSpec rs;
    rs.name = "RoadNet_StressJunctions";
    rs.halfExtent = 30.0;
    rs.heightFn = flat;
    rs.clusterRadius = 2.65;
    rs.filletRadius = 1.45;
    rs.potholesLight = 7;
    rs.potholesExtra = 14;
    rs.wetPuddles = true;
    rs.emitTrees = false;
    rs.emitBusShelter = false;
    rs.seed = 1730;

    // 6-WAY STARBURST HUB centered at (-9, -3): 3 splines passing through exact same point!
    rs.splines.push_back({"star_ew",
        {{-29.0, -3.0}, {-9.0, -3.0}, {13.0, -3.0}, {29.0, -3.0}},
        2.60, 1.85, true, true, true, ParkingMode::ParallelRight});
    rs.splines.push_back({"star_diag_55",
        {{-26.5, -27.5}, {-17.5, -15.0}, {-9.0, -3.0}, {1.5, 11.0}, {13.5, 28.5}},
        2.35, 1.75, false, true, true, ParkingMode::None});
    rs.splines.push_back({"star_diag_122",
        {{9.5, -28.5}, {0.5, -15.5}, {-9.0, -3.0}, {-18.5, 10.5}, {-28.0, 26.5}},
        2.35, 1.75, false, true, true, ParkingMode::None});
    // ACUTE ~52° scissor crossing at (+14, -3) + curving down through SE!
    rs.splines.push_back({"acute_scissor",
        {{28.5, -22.5}, {21.2, -12.6}, {14.0, -3.0}, {6.8, 6.8}, {-1.5, 28.0}},
        2.35, 1.75, false, true, true, ParkingMode::AngledRight});
    // SHALLOW ~34° sweeping east-south cross curve creating crisp, well-spaced multi-angle crisscross!
    rs.splines.push_back({"acute_sweep",
        {{28.5, 13.5}, {17.0, 17.8}, {6.5, 22.8}, {-14.5, 27.5}},
        2.15, 1.60, false, true, true, ParkingMode::None});

    auto net = buildRoadNetwork(rs);
    std::printf("  [roads] road_stress_junctions: %d junctions (max degree %d), %d segments\n",
                net.junctionCount, net.maxJunctionDegree, net.segmentCount);
    MeshBuilder& gmb = net.root.mesh;

    // A few orange roadwork cones near the acute eastern crossing & 1 compact corner kiosk pavilion
    addTrafficCone(gmb, 19.5, 0.14, 0.4);
    addTrafficCone(gmb, 20.6, 0.14, 0.8);
    addTrafficCone(gmb, 21.7, 0.14, 1.2);
    placeRoadBlockBuilding(out, gmb, "Bldg_Stress_Ref", FacadeStyle::CharcoalCyan, -8.5, -22.5, 0.0, 3, 2, 2.6, 2, flat, 721);

    out.root.children.push_back(std::move(net.root));
    out.width = 60.0; out.depth = 60.0; out.totalHeight = 10.5;
    return out;
}

// ---------------------------------------------------------------------------
// 8. `road_props_kit` — Architectural Street Props Studio Showcase (24×14 m)
//    Displays all 12 reference-inspired procedural PBR street props side by
//    side: 3 bus shelters (Wellington, Fort Washington, Lesnaya), 4- & 3-
//    aspect flat-plate signals, classic hooded LED signals, yellow novelty
//    heart/smiley/clover signal, municipal wayfinding trio (oak totem, yellow
//    fingerpost, 7-segment arrival pole), forest-green car fingerpost,
//    Manchester bus-stop flag, rounded heart/snail/RIGHT WAY/STOP signs,
//    hollow-bore 2-band traffic cones, and sculptural Halo ring-LED lamps!
// ---------------------------------------------------------------------------
inline BuiltBuilding buildRoadPropsKit() {
    BuiltBuilding out;
    out.root.name = "Exhibit_RoadPropsKit";
    ExhibitNode kit;
    kit.name = "RoadPropsKit_Root";
    MeshBuilder& mb = kit.mesh;
    const HeightFn flat = makeTerrainHeightFn(TerrainProfile::Flat, 14.0);
    const double sy = 0.16;

    // Dark concrete diorama cutaway skirt (24.4 × 13.6 m, floor at y = -0.55; solid under sidewalk,
    // perimeter walls around front asphalt apron so the recessed manhole & drain pits stay truly hollow!)
    mb.addBoxI("bldg_concrete_dark", 24.4, 0.55, 10.4, 0, -0.275, -1.55); // under sidewalk (z in [-6.75, +3.65])
    mb.addBoxI("bldg_concrete_dark", 24.4, 0.14,  3.2, 0, -0.48,   5.20); // deep lower slab below asphalt pits
    mb.addBoxI("bldg_concrete_dark", 24.4, 0.55, 0.24, 0, -0.275,  6.72); // front skirt wall
    mb.addBoxI("bldg_concrete_dark", 0.24, 0.55,  3.2, -12.08, -0.275, 5.20); // left skirt wall
    mb.addBoxI("bldg_concrete_dark", 0.24, 0.55,  3.2,  12.08, -0.275, 5.20); // right skirt wall
    // Raised tiled sidewalk promenade (z in [-6.5, +3.6])
    mb.addBoxI("bldg_sidewalk", 24.0, sy, 10.1, 0, sy * 0.5, -1.45);
    for (int ix = -11; ix <= 11; ++ix) {
        mb.addBoxI("bldg_paver_b", 0.025, 0.006, 10.0, ix * 1.0, sy + 0.003, -1.45);
    }
    for (int iz = -6; iz <= 3; ++iz) {
        mb.addBoxI("bldg_paver_b", 23.9, 0.006, 0.025, 0, sy + 0.003, iz * 1.0);
    }
    // Alternating granite curbstones along z = +3.6..+3.82 (split for 2 recessed catch-basin drain inlets!)
    for (int k = 0; k < 24; ++k) {
        const double cx = -11.5 + k * 1.0;
        if (std::abs(cx + 5.0) < 0.45 || std::abs(cx - 5.0) < 0.45) continue;
        mb.addBoxI((k % 2 == 0) ? "bldg_curb_light" : "bldg_curb_dark", 0.96, sy + 0.01, 0.22, cx, (sy + 0.01) * 0.5, 3.71);
    }
    // Front asphalt roadway apron (z in [+3.82, +6.6]) w/ exact boolean-cut manhole & 2 catch-basin drains!
    std::vector<ConvexHole2D> holes;
    holes.push_back(makeCircleHole2D({0.0, 5.25}, 0.46, 12));
    holes.push_back(makeRectHole2D({-5.0, 4.04}, {1, 0}, {0, -1}, 0.37, 0.19));
    holes.push_back(makeRectHole2D({ 5.0, 4.04}, {1, 0}, {0, -1}, 0.37, 0.19));
    emitPolyWithHoles(mb, "bldg_asphalt", {{-12.0, 3.82}, {12.0, 3.82}, {12.0, 6.60}, {-12.0, 6.60}},
                      holes, [](double, double) { return 0.004; });
    addRecessedManhole(mb, {0.0, 5.25}, 0.44, flat, 0.012, 12);
    addRecessedDrainGrate(mb, {-5.0, 4.04}, {1, 0}, {0, -1}, 0.72, 0.38, true, flat, 0.002, sy);
    addRecessedDrainGrate(mb, { 5.0, 4.04}, {1, 0}, {0, -1}, 0.72, 0.38, true, flat, 0.002, sy);
    // Crisp dashed white lane divider stripe near front edge
    for (int k = -4; k <= 4; ++k) {
        mb.addBoxI("bldg_road_stripe", 1.55, 0.008, 0.12, k * 2.55, 0.010, 6.08);
    }

    // --- ROW 1 (Back, z = -3.0): 3 Architectural Bus Shelters + Flanking Halo Streetlamps ---
    props::addStreetLampHalo(mb, -10.8, sy, -2.9, 0.0, 4.75);
    props::addBusShelterWellington(mb, -6.2, sy, -3.0, 0.0, 1.0);
    props::addBusShelterFortWashington(mb, 0.0, sy, -3.0, 0.0, 1.0);
    props::addBusShelterLesnaya(mb, 6.3, sy, -3.0, 0.0, 1.0);
    props::addStreetLampHalo(mb, 10.8, sy, -2.9, 0.0, 4.75);

    // --- ROW 2A (Front-Left): Traffic Signals (Imgs 1, 2, 3, 10, 11) ---
    props::addTrafficSignalFlatMast(mb, -10.6, sy, 2.2, 0.0, 3.2, 4, 0, true);             // Img 11: 4-aspect mast-arm (red active)
    props::addTrafficSignalFlatMast(mb, -8.5, sy, 1.8, -kPi * 0.5, 0.0, 3, 2, false);      // Img 10: 3-aspect flat post (green active)
    props::addTrafficSignalHoodedPost(mb, -6.9, sy, 1.8, 0.0, false, false, 1, false, 0.0); // Img 3: matte-black modular hooded (amber)
    props::addTrafficSignalHoodedPost(mb, -5.5, sy, 1.8, 0.0, false, false, 2, true,  0.0); // Img 2: matte-black hooded (all 3 LEDs lit)
    props::addTrafficSignalHoodedPost(mb, -4.1, sy, 1.8, 0.0, true,  true,  0, true,  0.0); // Img 1: yellow novelty (heart/smiley/clover)

    // --- ROW 2B (Front-Center): Municipal Wayfinding Trio & Transit Signs (Imgs 4, 5, 9) ---
    props::addWayfindingTotem(mb, -2.0, sy, 1.8, 0.0);             // Img 5L: oak-base map totem w/ yellow 'i' crown
    props::addWayfindingFingerpostYellow(mb, -0.4, sy, 1.8, 0.0);  // Img 5C: yellow-collar 4-blade fingerpost
    props::addTransitArrivalPole(mb, 1.0, sy, 1.8, 0.0);           // Img 5R: e-ink 7-segment LED transit arrival pole
    props::addFingerpostGreen(mb, 2.6, sy, 1.8, 0.0);              // Img 4: forest-green 3-blade car fingerpost
    props::addBusStopFlagManchester(mb, 4.1, sy, 1.8, 0.0);        // Img 9: Manchester white pole-mounted bus-stop flag

    // --- ROW 2C (Front-Right): Rounded Signs, Hollow Cones & Hero Halo Lamp (Imgs 1, 12) ---
    props::addModernRoadSign(mb, 5.4, sy, 1.8, 0.0, 3);            // Img 1: round red-rim heart-arrow sign
    props::addModernRoadSign(mb, 6.7, sy, 1.8, 0.0, 4);            // Img 1: blue rounded-triangle snail sign
    props::addModernRoadSign(mb, 8.0, sy, 1.8, 0.0, 5);            // Img 1: paired "RIGHT WAY" arrow blades
    props::addModernRoadSign(mb, 9.3, sy, 1.8, 0.0, 0);            // Upgraded octagonal STOP + dual green blade cap
    props::addStreetLampHalo(mb, 10.6, sy, 1.8, 0.0, 3.55);        // Img 12: low pedestrian Halo lamp for close inspection!

    // Foreground hollow-bore 2-band traffic cones (1 tipped sideways to reveal hollow interior!) + companions
    props::addTrafficConeHollow(mb, 6.0, sy, 2.85, 0.15, 0.0, 1.05);
    props::addTrafficConeHollow(mb, 6.9, sy, 2.85, -0.40, 0.0, 0.90);
    props::addTrafficConeHollow(mb, 7.95, sy + 0.135, 2.85, 0.65, 1.48, 1.05);
    addFireHydrant(mb, -7.6, sy, 2.95, 0.0);
    // Stage secondary companion street furniture neatly BETWEEN the 3 shelters (zero sightline blocking!)
    addParkingPayStation(mb, -9.2, sy, -3.0, 0.0);
    addParkBench(mb, -3.15, sy, -3.1, 0.0);
    addTrashBin(mb, 3.05, sy, -3.1, 0.0);
    addStreetBikeRack(mb, 10.6, sy, -0.5, -kPi * 0.5, 3);

    out.root.children.push_back(std::move(kit));
    out.width = 24.4; out.depth = 13.6; out.totalHeight = 6.2;
    return out;
}

} // namespace frontier::bldg

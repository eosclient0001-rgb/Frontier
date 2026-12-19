#pragma once
// ============================================================================
// Frontier Shack Engine v20 — 12 Curated Procedural Shack & Shanty Exhibits
//
// Combines ScrapBasin T74 / T75 / T76 / Presets / Hero AC (excluding T72 basin
// & Hero Photorealistic Shacks) with all 7 attached reference sheets, driven by
// our standalone C++20 XPBD cloth/plastic-tarp simulator (zero Blender).
// ============================================================================

#include "shack_parts.hpp"

namespace frontier::shack {

// Helper: emit a complete rectangular patchwork shack box sitting on y = floorY.
// skipWallMask bits: 1=front(+Z), 2=back(-Z), 4=right(+X), 8=left(-X) to eliminate double-walls on abutments.
inline void addShackBox(MeshBuilder& mb, double cx, double floorY, double cz,
                        double W, double D, double H,
                        const std::vector<WallOpening>& frontOps,
                        const std::vector<WallOpening>& backOps,
                        const std::vector<WallOpening>& leftOps,
                        const std::vector<WallOpening>& rightOps,
                        bool vibrant, double woodFrac, bool timberInside, uint64_t seed,
                        uint8_t skipWallMask = 0, bool addFloorCap = true) {
    // Recessed solid dark floor slab & corner seal liner (prevents ground/seam light leaks)
    if (addFloorCap && W > 0.16 && D > 0.16) {
        mb.addBoxI("bldg_interior_dark", W - 0.08, 0.04, D - 0.08, cx, floorY + 0.02, cz);
    }
    // Front (+Z)
    if ((skipWallMask & 1) == 0) {
        mb.pushTranslate(cx, floorY, cz + D * 0.5);
        addPatchworkWall(mb, W, H, frontOps, vibrant, woodFrac, timberInside, seed + 1);
        mb.pop();
    }
    // Back (-Z)
    if ((skipWallMask & 2) == 0) {
        mb.pushTRS({cx, floorY, cz - D * 0.5}, {0, kPi, 0});
        addPatchworkWall(mb, W, H, backOps, vibrant, woodFrac, timberInside, seed + 2);
        mb.pop();
    }
    // Right (+X)
    if ((skipWallMask & 4) == 0) {
        mb.pushTRS({cx + W * 0.5, floorY, cz}, {0, kPi * 0.5, 0});
        addPatchworkWall(mb, D, H, rightOps, vibrant, woodFrac, timberInside, seed + 3);
        mb.pop();
    }
    // Left (-X)
    if ((skipWallMask & 8) == 0) {
        mb.pushTRS({cx - W * 0.5, floorY, cz}, {0, -kPi * 0.5, 0});
        addPatchworkWall(mb, D, H, leftOps, vibrant, woodFrac, timberInside, seed + 4);
        mb.pop();
    }
}

// ============================================================================
// 1. shack_t74_stilt — T74 Bare Stilt Shack (ScrapBasin T74 hero)
// ============================================================================
inline MeshBuilder buildT74Stilt() {
    MeshBuilder mb;
    addGroundPad(mb, 8.8, 7.6, "bldg_sand_hardpan", 12, 74);
    const double deckY = 1.05;
    addStiltPlatform(mb, -2.88, 2.58, -1.95, 2.25, deckY, flatZero, 0, 101);
    // Main cabin (x in [-1.25, 2.35], z in [-1.75, 1.45]) + flush-abutted lower annex (x in [-2.70, -1.25], skip +X wall)
    const double mainTop = deckY + 0.02 + 2.65;
    addShackBox(mb, 0.55, deckY + 0.02, -0.15, 3.60, 3.20, 2.65,
                {{0.75, 1.48, 1.08, 0.78, false, 0}, {-0.85, 0.98, 0.92, 1.94, true, 0}},
                {{0.0, 1.52, 1.12, 0.76, false, 0}},
                {},
                {{0.10, 1.48, 0.96, 0.76, false, 1}},
                false, 0.28, false, 110);
    const double anxTop = deckY + 0.02 + 2.15;
    addShackBox(mb, -1.975, deckY + 0.02, -0.35, 1.45, 2.60, 2.15,
                {{-0.05, 1.28, 0.72, 0.68, false, 2}},
                {},
                {{0.0, 1.28, 0.76, 0.66, false, 0}},
                {},
                false, 0.42, false, 120, 4); // skip +X wall at x=-1.25
    // 360-degree sealed stepped shed roofs (annex stops strictly flush at x=-1.255, zero intersection!)
    double mainRCz = 0.0, anxRCz = 0.0;
    const double mainYMid = addSealedShedRoof(mb, 0.55, mainTop, -0.15, 3.60, 3.20,
                                              0.32, 0.36, 0.72, 0.36, 11.5, false, 130, mainRCz);
    addSealedShedRoof(mb, -1.975, anxTop, -0.35, 1.45, 2.60,
                      0.32, -0.005, 0.38, 0.36, 9.0, false, 140, anxRCz,
                      true, false, true, true);
    // Front timber entry stair & porch rail
    addStairRun(mb, {-0.30, deckY, 2.25}, {-0.30, 0.0, 3.25}, 1.05, false, "bldg_wood_drift", true, false);
    addRailing(mb, {0.32, deckY, 2.15}, {2.45, deckY, 2.15}, 0.88, "bldg_wood_drift", true);
    // Front porch support posts trimmed strictly to exact sloped roof underside
    const double postZ = 1.98;
    const double postTop = shedRoofY(mainYMid, mainRCz, 11.5, postZ) - 0.055;
    const double postH = postTop - deckY;
    mb.addBoxI("bldg_wood_dark", 0.11, postH, 0.11,  2.38, deckY + postH * 0.5, postZ);
    mb.addBoxI("bldg_wood_dark", 0.11, postH, 0.11, -1.10, deckY + postH * 0.5, postZ);
    return mb;
}

// ============================================================================
// 2. shack_t75_compounds — T75 Stilt Compounds Trio (Longhouse, T-Shape, Hillside)
// ============================================================================
inline MeshBuilder buildT75Compounds() {
    MeshBuilder mb;
    addGroundPad(mb, 20.5, 10.5, "bldg_sand_hardpan", 22, 75);

    // V1: Longhouse (left) — 0.56 m squat stub footings, wide 21 deg gable + 9 deg front porch
    {
        const double ox = -6.0, oz = 0.0, dy = 0.56;
        addStiltPlatform(mb, ox - 3.3, ox + 3.3, oz - 1.8, oz + 2.35, dy, flatZero, 3, 201);
        addShackBox(mb, ox, dy + 0.02, oz - 0.15, 6.2, 3.0, 2.25,
                    {{-1.8, 0.96, 0.88, 1.90, true, 0}, {0.2, 1.38, 1.05, 0.72, false, 1}, {1.9, 1.38, 0.95, 0.72, false, 0}},
                    {{0.0, 1.38, 1.20, 0.72, false, 0}},
                    {{0.0, 1.38, 0.85, 0.72, false, 2}},
                    {{0.0, 1.38, 0.85, 0.72, false, 0}},
                    false, 0.30, false, 205);
        addGableRoof(mb, ox, dy + 2.27, oz - 0.15, 6.20, 3.00, 21.0, false, true, 0.0, 210);
        // Porch lean-to starts strictly flush at front wall z = oz + 1.36, well below main eave
        const double pPitch = 9.0, pRad = pPitch * kPi / 180.0;
        const double pRun = 1.08, pCz = oz + 1.36 + pRun * 0.5;
        const double pYMid = (dy + 2.10) - (pRun * 0.5) * std::tan(pRad);
        addShedRoof(mb, ox, pYMid, pCz, 6.50, pRun / std::cos(pRad), pPitch, false, 215);
        const double postZ = oz + 2.20;
        const double postH = shedRoofY(pYMid, pCz, pPitch, postZ) - 0.055 - dy;
        for (double px : {-2.9, -0.8, 1.2, 2.9}) {
            mb.addBoxI("bldg_wood_dark", 0.10, postH, 0.10, ox + px, dy + postH * 0.5, postZ);
        }
        addStairRun(mb, {ox - 1.8, dy, oz + 2.35}, {ox - 1.8, 0.0, oz + 3.10}, 0.95, false);
    }

    // V2: T-Shape Cross-Gable (center) — flush-abutted decks/boxes + exact 45-deg mitered roof valley!
    {
        const double ox = 0.3, oz = -0.3, dy = 1.35;
        addStiltPlatform(mb, ox - 2.35, ox + 2.35, oz - 1.65, oz + 1.45, dy, flatZero, 1, 220);
        addStiltPlatform(mb, ox - 1.25, ox + 1.25, oz + 1.45, oz + 3.05, dy, flatZero, 1, 221);
        addShackBox(mb, ox, dy + 0.02, oz - 0.10, 4.30, 2.60, 2.25,
                    {{-1.45, 1.35, 0.78, 0.68, false, 0}, {1.45, 1.35, 0.78, 0.68, false, 1}},
                    {{0.0, 1.35, 1.05, 0.70, false, 0}},
                    {{0.0, 1.35, 0.80, 0.68, false, 0}},
                    {{0.0, 1.35, 0.80, 0.68, false, 2}},
                    false, 0.25, false, 225);
        // Front wing z in [oz + 1.20, oz + 2.95] (skip -Z back wall at oz+1.20 -> zero overlap!)
        addShackBox(mb, ox, dy + 0.02, oz + 2.075, 2.10, 1.75, 2.25,
                    {{0.0, 0.96, 0.86, 1.88, true, 2, "bldg_tin_teal"}},
                    {},
                    {{0.0, 1.30, 0.70, 0.66, false, 0}},
                    {{0.0, 1.30, 0.70, 0.66, false, 0}},
                    false, 0.34, false, 228, 2);
        // Equal-pitch (20 deg) equal-eave (dy+2.27) gables -> front wing clips along exact 45-deg valley!
        // With yaw = +pi/2 around (ox, 0, oz+1.45), local +X points toward -Z; main ridge at z = oz-0.10 is local x = 1.55.
        // Offset ridge by (S_main - S_front)*0.5 = (2.60 - 2.10)*0.5 = 0.25 so both surfaces intersect cleanly!
        addGableRoof(mb, ox, dy + 2.27, oz - 0.10, 4.30, 2.60, 20.0, false, true, 0.0, 230);
        addGableRoof(mb, ox, dy + 2.27, oz + 1.45, 3.00, 2.10, 20.0, false, true, kPi * 0.5, 232,
                     1.55 - 0.25, 1.0, 0.22, 0.0, true, false);
        addStairRun(mb, {ox, dy, oz + 3.05}, {ox, 0.0, oz + 4.35}, 0.95, false, "bldg_wood_drift", true, true);
    }

    // V3: Hillside Split-Pitch (right) — smooth dirt wedge, flush-abutted wings, 360-deg sealed zero-overlap roofs!
    {
        const double ox = 6.2, oz = 0.0;
        auto slopeY = [&](double x, double) -> double {
            const double t = std::max(0.0, std::min(1.0, (x - (ox - 2.6)) / 5.2));
            return t * 1.48;
        };
        const double xL = ox - 2.9, xR = ox + 3.0, zF = oz + 3.1, zB = oz - 3.1, hR = 1.56;
        mb.addQuad4("bldg_soil_dark", {xL, 0, zF}, {xR, hR, zF}, {xR, hR, zB}, {xL, 0, zB});
        mb.addQuad4("bldg_soil_dark", {xR, 0, zF}, {xR, 0, zB}, {xR, hR, zB}, {xR, hR, zF});
        mb.addPolyFan("bldg_soil_dark", {{xL, 0, zF}, {xR, 0, zF}, {xR, hR, zF}});
        mb.addPolyFan("bldg_soil_dark", {{xL, 0, zB}, {xR, hR, zB}, {xR, 0, zB}});
        const double dy = 2.05;
        addStiltPlatform(mb, ox - 2.35, ox + 2.40, oz - 1.85, oz + 1.85, dy, slopeY, 2, 240);
        // Left wing: x in [ox - 2.00, ox + 0.85], H = 2.35 (skip +X wall at ox+0.85!)
        const double lTop = dy + 0.02 + 2.35;
        addShackBox(mb, ox - 0.575, dy + 0.02, oz, 2.85, 3.00, 2.35,
                    {{-0.55, 0.96, 0.86, 1.88, true, 0}, {0.65, 1.38, 0.82, 0.72, false, 0}},
                    {{0.0, 1.38, 0.95, 0.72, false, 1}},
                    {{0.0, 1.38, 0.85, 0.72, false, 0}},
                    {}, false, 0.26, false, 245, 4);
        // Right taller wing: x in [ox + 0.85, ox + 2.20], H = 3.22 (its -X wall rises strictly above left roof peak ~dy+3.14!)
        const double rTop = dy + 0.02 + 3.22;
        addShackBox(mb, ox + 1.525, dy + 0.02, oz, 1.35, 3.00, 3.22,
                    {{0.0, 1.68, 0.72, 0.68, false, 0}}, {}, {},
                    {{0.0, 1.68, 0.80, 0.68, false, 0}},
                    false, 0.22, false, 248);
        // Sealed opposing split-pitch roofs ending strictly on either side of x = ox + 0.85 (zero intersection!)
        double lRCz = 0.0, rRCz = 0.0;
        addSealedShedRoof(mb, ox - 0.575, lTop, oz, 2.85, 3.00,
                          0.34, -0.008, 0.36, 0.36, 13.5, false, 250, lRCz,
                          true, false, true, true);
        addSealedShedRoof(mb, ox + 1.525, rTop, oz, 1.35, 3.00,
                          -0.008, 0.34, 0.36, 0.36, -11.0, false, 252, rRCz,
                          true, true, true, true);
        // Dark steel step-flashing bar along x = ox + 0.85 sealing left roof-to-wall seam
        const double flRad = 13.5 * kPi / 180.0;
        mb.pushTRS({ox + 0.84, lTop + 0.07 + 1.5 * std::tan(flRad), oz}, {flRad, 0, 0});
        mb.addBoxI("bldg_tin_rust_dark", 0.07, 0.14, 3.74 / std::cos(flRad), 0, 0, 0);
        mb.pop();
        addStairRun(mb, {ox - 1.1, dy, oz + 1.85}, {ox - 1.1, slopeY(ox - 1.1, oz), oz + 3.45}, 0.90, false, "bldg_wood_drift", true, false);
    }
    return mb;
}

// ============================================================================
// 3. shack_t76_containers — T76 Vibrant Staggered 3-Storey ISO Container Tower
// ============================================================================
inline MeshBuilder buildT76Containers() {
    MeshBuilder mb;
    addGroundPad(mb, 16.4, 11.2, "bldg_sand_hardpan", 16, 76);
    // Main 3-storey staggered tower (lower stacked containers omit auto roofRail -> zero rails piercing upper boxes!)
    addIsoContainer(mb, "bldg_iso_crimson", -0.8, 0.0,  -0.4,  0.0,  5.6, 2.45, 2.52, true, true, false, "bldg_wayfind_yellow", 301);
    addIsoContainer(mb, "bldg_iso_cyan",     0.4, 2.52, -0.1,  0.36, 5.4, 2.42, 2.52, true, true, false, "bldg_wayfind_yellow", 302);
    addIsoContainer(mb, "bldg_iso_orange",  -0.3, 5.04, -0.5, -0.18, 4.4, 2.38, 2.46, true, true, true,  "bldg_wayfind_yellow", 303);
    // Exposed roof-deck railings strictly outside upper container footprints
    addRailing(mb, {-3.50, 2.54, -1.52}, {-3.50, 2.54,  0.72}, 0.96, "bldg_wayfind_yellow"); // crimson left end
    addRailing(mb, {-3.50, 2.54, -1.52}, {-2.35, 2.54, -1.52}, 0.96, "bldg_wayfind_yellow"); // crimson back-left
    addRailing(mb, {-3.50, 2.54,  0.72}, {-2.35, 2.54,  0.72}, 0.96, "bldg_wayfind_yellow"); // crimson front-left
    // Cyan 2nd-storey local frame: front catwalk deck + exposed right-end rail + ground->L2 stair (zero collision!)
    {
        const double cyaw = 0.36, cc = std::cos(cyaw), cs = std::sin(cyaw);
        auto cyanW = [&](double lx, double ly, double lz) -> Vec3 {
            return {0.4 + lx * cc + lz * cs, ly, -0.1 - lx * cs + lz * cc};
        };
        mb.pushTRS({0.4, 2.48, -0.1}, {0, cyaw, 0});
        mb.addBoxI("bldg_tin_galv", 5.4, 0.10, 0.92, 0, 0, 1.69); // abuts cyan front wall z=1.21 flush!
        addRailing(mb, {-2.65, 0.05, 2.11}, {1.62, 0.05, 2.11}, 0.96, "bldg_wayfind_yellow");
        addRailing(mb, {-2.65, 0.05, 1.25}, {-2.65, 0.05, 2.11}, 0.96, "bldg_wayfind_yellow");
        addRailing(mb, { 2.62, 0.05, 1.25}, { 2.62, 0.05, 2.11}, 0.96, "bldg_wayfind_yellow");
        // Support steel pipe struts under cantilevered cyan right tip
        addBeam(mb, "bldg_tin_rust_dark", {2.45, -2.48, -0.85}, {2.45, 0.04, -0.85}, 0.14, 0.14);
        addBeam(mb, "bldg_tin_rust_dark", {2.45, -2.48,  0.85}, {2.45, 0.04,  0.85}, 0.14, 0.14);
        addBeam(mb, "bldg_tin_rust_dark", {2.45, -2.48,  1.95}, {2.45, 0.00,  1.95}, 0.10, 0.10);
        // Exposed cyan roof-deck right-end rail (strictly clear of orange!)
        addRailing(mb, {2.60, 2.58, -1.11}, {2.60, 2.58,  1.11}, 0.96, "bldg_wayfind_yellow");
        addRailing(mb, {2.08, 2.58, -1.11}, {2.60, 2.58, -1.11}, 0.96, "bldg_wayfind_yellow");
        addRailing(mb, {2.08, 2.58,  1.11}, {2.60, 2.58,  1.11}, 0.96, "bldg_wayfind_yellow");
        mb.pop();
        addStairRun(mb, cyanW(2.12, 2.52, 2.14), cyanW(2.12, 0.0, 4.15), 0.92, true, "bldg_wayfind_yellow", true, true);
    }
    // L2->L3 stair ascending cleanly outside orange's left end (lx = -2.68, clear of hL = 2.20!)
    {
        const double oyaw = -0.18, oc = std::cos(oyaw), os = std::sin(oyaw);
        auto orgW = [&](double lx, double ly, double lz) -> Vec3 {
            return {-0.3 + lx * oc + lz * os, ly, -0.5 - lx * os + lz * oc};
        };
        addStairRun(mb, orgW(-2.68, 5.04, 0.75), orgW(-2.68, 2.52, -1.15), 0.84, true, "bldg_wayfind_yellow", true, true);
        mb.pushTRS({-0.3, 5.02, -0.5}, {0, oyaw, 0});
        mb.addBoxI("bldg_tin_galv", 0.96, 0.09, 0.96, -2.68, 0, 1.18);
        addBeam(mb, "bldg_tin_rust_dark", {-3.08, -5.02, 1.56}, {-3.08, -0.02, 1.56}, 0.09, 0.09);
        mb.pop();
    }
    // Companion single compact teal ISO unit (left, clean gap from crimson container!) w/ AC
    addIsoContainer(mb, "bldg_iso_teal", -5.65, 0.0, 2.45, 0.52, 3.8, 2.36, 2.46, true, true, true, "bldg_wayfind_yellow", 304);
    addAirTempAC(mb, -4.95, 1.55, 1.25, -kPi + 0.52, 0.88);
    addSatelliteDish(mb, 1.2, 7.52, -0.9, 0.55, 0.60, 0.48);
    addOilDrum(mb, "bldg_iso_mustard", -3.9, 0.0, -0.8);
    addOilDrum(mb, "bldg_iso_cyan",    -3.2, 0.0, -1.2);
    return mb;
}

// ============================================================================
// 4. shack_t76_cantilever — T76 Vibrant 2-Storey Cantilever & L-Shaped Gable
// ============================================================================
inline MeshBuilder buildT76Cantilever() {
    MeshBuilder mb;
    addGroundPad(mb, 15.6, 9.6, "bldg_sand_hardpan", 16, 77);

    // Left: 2-Storey Cantilevered Shack (outer steel corner posts strictly clear of ground walls!)
    {
        const double ox = -3.6, oz = 0.0;
        addShackBox(mb, ox - 0.55, 0.0, oz, 3.30, 3.00, 2.46,
                    {{-0.55, 0.96, 0.90, 1.90, true, 1, "bldg_iso_mustard"}, {0.72, 1.42, 0.96, 0.72, false, 0}},
                    {{0.0, 1.42, 1.05, 0.72, false, 0}},
                    {{0.0, 1.42, 0.85, 0.72, false, 1}},
                    {}, true, 0.14, true, 401);
        // Cantilevered upper floor deck (y in [2.46, 2.64], x in [ox-2.35, ox+2.85], z in [oz-1.70, oz+2.20])
        mb.addBoxI("bldg_wood_dark", 5.20, 0.18, 3.90, ox + 0.25, 2.55, oz + 0.25);
        // 4 full-height corner steel columns positioned strictly at deck perimeter outside ground walls
        for (double px : {ox - 2.27, ox + 2.77}) {
            for (double pz : {oz - 1.62, oz + 2.12}) {
                mb.addBoxI("bldg_tin_rust_dark", 0.13, 2.46, 0.13, px, 1.23, pz);
            }
        }
        addShackBox(mb, ox + 0.25, 2.64, oz + 0.25, 4.90, 3.60, 2.38,
                    {{-1.3, 1.38, 1.08, 0.74, false, 0}, {0.85, 1.38, 1.12, 0.74, false, 1}},
                    {{0.0, 1.38, 1.20, 0.74, false, 0}},
                    {{0.0, 1.38, 0.95, 0.72, false, 0}},
                    {{0.0, 0.96, 0.88, 1.88, true, 1, "bldg_iso_cyan"}},
                    true, 0.08, true, 402);
        addGableRoof(mb, ox + 0.25, 5.02, oz + 0.25, 4.90, 3.60, 19.0, true, true, 0.0, 403);
        // Exterior steel stair & landing on right side (flush at x = ox + 2.85, w/ outer support columns!)
        mb.addBoxI("bldg_tin_galv", 1.05, 0.10, 1.25, ox + 3.375, 2.55, oz + 0.25);
        mb.addBoxI("bldg_tin_rust_dark", 0.09, 2.50, 0.09, ox + 3.85, 1.25, oz - 0.32);
        mb.addBoxI("bldg_tin_rust_dark", 0.09, 2.50, 0.09, ox + 3.85, 1.25, oz + 0.82);
        addRailing(mb, {ox + 2.88, 2.60, oz - 0.35}, {ox + 3.86, 2.60, oz - 0.35}, 0.94, "bldg_wayfind_yellow");
        addRailing(mb, {ox + 3.86, 2.60, oz - 0.35}, {ox + 3.86, 2.60, oz + 0.85}, 0.94, "bldg_wayfind_yellow");
        addStairRun(mb, {ox + 3.375, 2.55, oz + 0.88}, {ox + 3.375, 0.0, oz + 3.15}, 0.92, true, "bldg_wayfind_yellow", true, true);
    }

    // Right: Crisp Full-Corrugated L-Shaped Gable Shack (flush decks/walls + exact 45-deg mitered valley!)
    {
        const double ox = 4.0, oz = -0.2;
        addStiltPlatform(mb, ox - 2.40, ox + 2.50, oz - 1.60, oz + 1.40, 0.42, flatZero, 3, 410);
        addStiltPlatform(mb, ox - 2.40, ox + 0.30, oz + 1.40, oz + 3.20, 0.42, flatZero, 3, 411);
        addShackBox(mb, ox, 0.44, oz - 0.10, 4.60, 2.60, 2.38,
                    {{1.25, 1.38, 1.05, 0.74, false, 0}},
                    {{0.0, 1.38, 1.25, 0.74, false, 0}},
                    {{0.0, 1.38, 0.88, 0.74, false, 0}},
                    {{0.0, 1.38, 0.88, 0.74, false, 1}},
                    true, 0.0, true, 412);
        // Front L-wing x in [ox-2.30, ox+0.20], z in [oz+1.20, oz+3.00] (skip -Z back wall at oz+1.20!)
        addShackBox(mb, ox - 1.05, 0.44, oz + 2.10, 2.50, 1.80, 2.38,
                    {{0.0, 0.98, 0.90, 1.92, true, 2, "bldg_iso_mint"}},
                    {},
                    {{0.0, 1.38, 0.82, 0.74, false, 0}},
                    {{0.0, 1.38, 0.82, 0.74, false, 0}},
                    true, 0.0, true, 413, 2);
        // Equal-pitch (22 deg) equal-eave (2.82) L-valley gables -> front wing clips strictly along 45-deg valley!
        // With yaw = +pi/2 around (ox-1.05, 0, oz+1.45), local +X -> -Z; main ridge oz-0.10 is local x = 1.55.
        addGableRoof(mb, ox, 2.82, oz - 0.10, 4.60, 2.60, 22.0, true, true, 0.0, 414);
        addGableRoof(mb, ox - 1.05, 2.82, oz + 1.45, 3.10, 2.50, 22.0, true, true, kPi * 0.5, 415,
                     1.55 - 0.05, 1.0, 0.22, 0.0, true, false);
        addStairRun(mb, {ox - 1.05, 0.42, oz + 3.20}, {ox - 1.05, 0.0, oz + 3.78}, 0.95, false);
    }
    return mb;
}

// ============================================================================
// 5. shack_plastic_tent — Ref 2: 6-Layer XPBD Plastic-Tarp Tent Shack!
// ============================================================================
inline MeshBuilder buildPlasticTent() {
    MeshBuilder mb;
    addGroundPad(mb, 8.6, 7.6, "bldg_sand_hardpan", 18, 502);

    // Crooked timber pole A-frame / hut skeleton + dark interior shadow block + burlap sacks
    const Vec3 peak{0.05, 2.65, -0.05};
    const Vec3 ridgeL{-1.55, 2.28, -0.20}, ridgeR{1.62, 2.32, -0.15};
    const Vec3 pFL{-1.85, 0.0, 1.32}, pFR{1.78, 0.0, 1.28};
    const Vec3 pBL{-1.95, 0.0, -1.65}, pBR{1.92, 0.0, -1.58};
    const Vec3 tFL{-1.62, 1.98, 1.05}, tFR{1.56, 2.02, 1.02};
    const Vec3 tBL{-1.68, 1.96, -1.25}, tBR{1.66, 2.00, -1.22};

    auto pole = [&](Vec3 a, Vec3 b, double r, const char* m = "bldg_wood_dark") {
        addBeam(mb, m, a, b, r * 2.0, r * 2.0);
    };
    pole(pFL, tFL, 0.052); pole(pFR, tFR, 0.052); pole(pBL, tBL, 0.052); pole(pBR, tBR, 0.052);
    pole(tFL, tFR, 0.048); pole(tBL, tBR, 0.048); pole(tFL, tBL, 0.048); pole(tFR, tBR, 0.048);
    pole(ridgeL, peak, 0.052, "bldg_wood_drift"); pole(peak, ridgeR, 0.052, "bldg_wood_drift");
    pole(tFL, ridgeL, 0.042); pole(tBL, ridgeL, 0.042); pole(tFR, ridgeR, 0.042); pole(tBR, ridgeR, 0.042);
    pole({-0.55, 0.0, 1.06}, {-0.48, 2.02, 1.04}, 0.042, "bldg_wood_drift");
    pole({ 0.58, 0.0, 1.04}, { 0.52, 2.02, 1.03}, 0.042, "bldg_wood_drift");
    // Extra protruding crooked aerial/guy poles (left-rear pole anchors overhead wire!)
    pole({1.45, 0.0, -0.55}, {2.05, 3.35, -0.45}, 0.038, "bldg_wood_sun");
    pole({-3.15, 0.0, -1.65}, {-3.35, 2.55, -1.78}, 0.040, "bldg_wood_drift");
    pole({-2.95, 0.0, 0.15}, {-1.60, 2.05, 0.45}, 0.034, "bldg_wood_drift");

    // Dark recessed interior box & inner peaked roof liner (zero gap visible between side tarps & purple hood!)
    mb.addBoxI("bldg_interior_dark", 2.75, 1.88, 1.92, 0.0, 0.94, -0.16);
    {
        const Vec3 iFL{-1.50, 1.94, 0.92}, iFR{1.48, 1.96, 0.90}, iBL{-1.54, 1.92, -1.12}, iBR{1.52, 1.96, -1.10};
        const Vec3 iRL{-1.38, 2.22, -0.14}, iRR{1.42, 2.24, -0.12};
        mb.addQuad4("bldg_interior_dark", iFL, iFR, iRR, iRL);
        mb.addQuad4("bldg_interior_dark", iBR, iBL, iRL, iRR);
        mb.addPolyFan("bldg_interior_dark", {iBL, iFL, iRL});
        mb.addPolyFan("bldg_interior_dark", {iFR, iBR, iRR});
    }
    mb.addBoxI("bldg_tarp_tan", 0.56, 0.42, 0.42, -0.25, 0.21, 0.55);
    mb.addBoxI("bldg_tarp_tan", 0.48, 0.36, 0.40,  0.22, 0.18, 0.62);
    mb.addBoxI("bldg_wood_ply", 0.62, 0.38, 0.48, -0.02, 0.19, 0.15);

    // Build XPBD collider world matching timber poles + smooth pitched roof OBBs!
    ClothWorld cw;
    cw.groundY = 0.015;
    cw.addAABB(-1.44, 1.42, 0.0, 1.88, -1.16, 0.94, 0.04);
    cw.addSphere(peak, 0.14);
    cw.addCapsule(ridgeL, peak, 0.09); cw.addCapsule(peak, ridgeR, 0.09);
    cw.addCapsule(tFL, ridgeL, 0.08);  cw.addCapsule(tFR, ridgeR, 0.08);
    cw.addCapsule(tBL, ridgeL, 0.08);  cw.addCapsule(tBR, ridgeR, 0.08);
    cw.addCapsule(tFL, tFR, 0.08);     cw.addCapsule(tBL, tBR, 0.08);
    cw.addCapsule(tFL, tBL, 0.08);     cw.addCapsule(tFR, tBR, 0.08);
    cw.addCapsule(pFL, tFL, 0.07);     cw.addCapsule(pFR, tFR, 0.07);
    cw.addCapsule(pBL, tBL, 0.07);     cw.addCapsule(pBR, tBR, 0.07);

    // Strictly nested 6-layer XPBD plastic tarps (zero interpenetration!)
    // --- Layer 1 (left side wall, strictly below eave y<=2.04): Peach/cream canvas ---
    {
        ClothPatch cp;
        cp.initGrid(22, 22, {-1.68, 2.02, -1.52}, {-1.64, 2.02, 1.24},
                            {-2.06, 0.04, -1.70}, {-1.92, 0.04, 1.38}, 0.95, 0.35, 0.12);
        cp.pinRowGathered(0, {-1.66, 2.02, -1.48}, {-1.62, 2.02, 1.22}, 0.88, 0.08, 3);
        cp.pinTo(2, 21, {-2.08, 0.06, -1.25});
        cp.pinTo(19, 21, {-1.95, 0.06, 1.05});
        cp.perturb(0.022, 601);
        cp.simulate(cw, {-1.2, 0.0, 0.3}, 66, 5, 1.0 / 60.0, 0.964, 0.032);
        cp.applyCrinkle(0.015, 10.5, 602);
        cp.emitTo(mb, "bldg_tarp_peach");
    }
    // --- Layer 2 (right side wall, strictly below eave y<=2.04): Ochre/tan burlap tarp ---
    {
        ClothPatch cp;
        cp.initGrid(22, 22, {1.62, 2.04, -1.48}, {1.60, 2.04, 1.22},
                            {2.04, 0.04, -1.66}, {1.92, 0.04, 1.36}, 0.95, 0.35, 0.12);
        cp.pinRowGathered(0, {1.60, 2.04, -1.44}, {1.58, 2.04, 1.20}, 0.86, 0.08, 3);
        cp.pinTo(2, 21, {2.08, 0.06, -1.20});
        cp.pinTo(19, 21, {1.96, 0.06, 1.08});
        cp.perturb(0.022, 611);
        cp.simulate(cw, {1.2, 0.0, 0.3}, 66, 5, 1.0 / 60.0, 0.964, 0.032);
        cp.applyCrinkle(0.015, 10.0, 612);
        cp.emitTo(mb, "bldg_tarp_tan");
    }
    // --- Layer 3 (rear full-wrap white torn-hem plastic wall sheet, z=-1.38) ---
    {
        ClothPatch cp;
        cp.initGrid(26, 20, {-2.02, 2.04, -1.36}, {2.02, 2.06, -1.34},
                            {-2.22, 0.04, -1.64}, {2.18, 0.04, -1.62}, 0.95, 0.34, 0.12);
        cp.pinRowGathered(0, {-1.98, 2.04, -1.36}, {1.98, 2.06, -1.34}, 0.84, 0.10, 3);
        cp.frayBottomHem(1, 623);
        cp.perturb(0.020, 621);
        cp.simulate(cw, {0.4, 0.0, -1.4}, 62, 5, 1.0 / 60.0, 0.964, 0.036);
        cp.applyCrinkle(0.015, 11.2, 622);
        cp.emitTo(mb, "bldg_tarp_white");
    }
    // --- Layer 4 (front parted doorway curtains, z=1.10, silky 20x24 pleated slate-blue!) ---
    for (int side = 0; side < 2; ++side) {
        const double sx = (side == 0) ? -1.0 : 1.0;
        ClothPatch cp;
        cp.initGrid(20, 24,
                    {sx * 0.04, 2.02, 1.10}, {sx * 1.78, 2.02, 1.10},
                    {sx * 0.04, 0.03, 1.14}, {sx * 1.88, 0.03, 1.16}, 0.95, 0.34, 0.10);
        cp.pinRowGathered(0, {sx * 0.08, 2.02, 1.10}, {sx * 1.68, 2.02, 1.10}, 0.72, 0.09, 2);
        // Tie inner mid-hem outward to doorway pole -> unmistakable parted V-arch tent entrance!
        cp.pinTo(0, 12, {sx * 0.68, 0.96, 1.16});
        cp.pinTo(0, 23, {sx * 0.88, 0.05, 1.22});
        cp.pinTo(19, 23, {sx * 1.88, 0.05, 1.24});
        cp.perturb(0.020, 651 + side * 7);
        cp.simulate(cw, {sx * 0.5, 0.0, 0.9}, 64, 5, 1.0 / 60.0, 0.962, 0.036);
        cp.applyCrinkle(0.016, 12.8, 652 + side * 7);
        cp.emitTo(mb, "bldg_tarp_slate");
    }
    // --- Layer 5 (front-left upper lime-green gathered swag canopy, cleanly IN FRONT at z=1.34!) ---
    {
        ClothPatch cp;
        cp.initGrid(26, 16, {-2.18, 2.12, 1.34}, {0.36, 2.18, 1.34},
                            {-2.28, 1.18, 1.56}, {0.30, 1.28, 1.56}, 0.94, 0.34, 0.11);
        cp.pinRowGathered(0, {-2.14, 2.12, 1.34}, {0.34, 2.18, 1.34}, 0.76, 0.14, 3);
        cp.pinTo(0, 15, {-2.32, 1.15, 1.52});
        cp.frayBottomHem(1, 633);
        cp.perturb(0.022, 631);
        cp.simulate(cw, {0.6, 0.0, 1.6}, 62, 5, 1.0 / 60.0, 0.962, 0.04);
        cp.applyCrinkle(0.016, 12.0, 632);
        cp.emitTo(mb, "bldg_tarp_lime");
    }
    // --- Layer 6 (topmost crown: deep purple glossy 30x26 peak hood draped cleanly over ALL eaves!) ---
    {
        ClothWorld cwRoof = cw;
        cwRoof.addAABB(-1.66, 1.66, 0.0, 2.08, -1.36, 1.34, 0.06);
        cwRoof.addOBB({0.0, 2.38, 0.0}, {1, 0, 0}, {0, 1, 0}, {0, 0, 1}, {1.35, 0.24, 0.95});
        ClothPatch cp;
        cp.initGrid(30, 26, {-2.25, 2.94, -1.68}, {2.28, 2.96, -1.64},
                            {-2.25, 2.94,  1.68}, {2.28, 2.96,  1.64}, 0.96, 0.38, 0.14);
        cp.pinTo(0, 0, {-2.12, 1.96, -1.58});
        cp.pinTo(29, 0, {2.12, 1.98, -1.54});
        cp.pinTo(0, 25, {-2.10, 2.04, 1.52});
        cp.pinTo(29, 25, {2.08, 2.06, 1.50});
        cp.perturb(0.022, 641);
        cp.simulate(cwRoof, {0.3, -2.2, 0.2}, 78, 5, 1.0 / 60.0, 0.958, 0.048);
        cp.applyCrinkle(0.014, 10.5, 642);
        cp.emitTo(mb, "bldg_tarp_purple");
    }

    // Ref 2 props: leaning coral-red salvage plywood boards, rooftop weighting tire & bucket, guy wires & stakes!
    mb.pushTRS({-2.18, 0.58, 0.95}, {-0.26, 0.38, -0.22});
    mb.addBoxI("bldg_tarp_red", 0.96, 1.22, 0.036, 0, 0, 0);
    mb.pop();
    mb.pushTRS({2.18, 0.54, 0.62}, {-0.22, -0.45, 0.28});
    mb.addBoxI("bldg_iso_orange", 0.88, 1.16, 0.036, 0, 0, 0);
    mb.pop();
    addRubberTire(mb, -0.68, 2.74, 0.18, 0.18, 0.4, 0.26, 0.088);
    mb.addCylinder("bldg_sign_white", 0.16, 0.12, 0.30, 12, 0.72, 2.78, -0.22); // rooftop bucket weight
    addOilDrum(mb, "bldg_tarp_blue", 2.72, 0.0, -0.65);
    // Wooden ground guy-line stakes + anchored wires (zero floating wire ends!)
    mb.addCylinder("bldg_wood_dark", 0.032, 0.018, 0.34, 6, 3.25, 0.12, 2.25);
    mb.addCylinder("bldg_wood_dark", 0.032, 0.018, 0.34, 6, -3.55, 0.12, 1.95);
    addCatenaryWire(mb, "bldg_matte_black", {2.05, 3.30, -0.45}, {-3.35, 2.50, -1.78}, 0.24, 0.010, 10);
    addCatenaryWire(mb, "bldg_matte_black", {2.08, 2.06, 1.50}, {3.25, 0.18, 2.25}, 0.06, 0.008, 6);
    addCatenaryWire(mb, "bldg_matte_black", {-2.10, 2.04, 1.52}, {-3.55, 0.18, 1.95}, 0.06, 0.008, 6);
    return mb;
}

// ============================================================================
// 6. shack_tarp_stilt — Refs 1 & 3: Twin Tarp-Draped Stilt Shanties!
// ============================================================================
inline MeshBuilder buildTarpStilt() {
    MeshBuilder mb;
    addGroundPad(mb, 15.6, 9.4, "bldg_sand_hardpan", 18, 603);

    // LEFT — Ref 1: Stilt plywood/tin shanty, 360-deg sealed shed roof, bunched white plastic fascia tarp,
    //               yellow vertical BATTERY banner, stoop bench, curtained door & window-sill rags!
    {
        const double ox = -3.8, oz = -0.2, dy = 0.88;
        addStiltPlatform(mb, ox - 2.1, ox + 2.1, oz - 1.65, oz + 2.05, dy, flatZero, 0, 701);
        const double boxTop = dy + 0.02 + 2.42;
        addShackBox(mb, ox, dy + 0.02, oz - 0.15, 3.80, 2.80, 2.42,
                    {{-0.95, 0.96, 0.92, 1.90, true, 3, "bldg_tarp_peach"}, {0.72, 1.44, 1.25, 0.80, false, 0}},
                    {{0.0, 1.44, 1.05, 0.76, false, 0}},
                    {{0.0, 1.44, 0.86, 0.74, false, 2}},
                    {{0.0, 1.44, 0.86, 0.74, false, 0}},
                    false, 0.48, false, 702);
        double rCz = 0.0;
        const double rYMid = addSealedShedRoof(mb, ox, boxTop, oz - 0.15, 3.80, 2.80,
                                               0.32, 0.32, 1.02, 0.32, 11.5, false, 703, rCz);
        const double eaveZ = oz + 2.14;
        const double tarpTopY = shedRoofY(rYMid, rCz, 11.5, eaveZ) - 0.02;
        // Bunched torn-fringe 34x16 white XPBD plastic fascia tarp anchored flush along front roof eave!
        {
            ClothWorld cw;
            cw.addAABB(ox - 1.95, ox + 1.95, dy, dy + 2.42, oz - 1.55, oz + 1.30, 0.05);
            ClothPatch cp;
            cp.initGrid(34, 16, {ox - 2.15, tarpTopY, eaveZ}, {ox + 1.56, tarpTopY, eaveZ},
                                {ox - 2.20, tarpTopY - 0.78, eaveZ + 0.12}, {ox + 1.62, tarpTopY - 0.78, eaveZ + 0.12}, 0.94, 0.34, 0.12);
            cp.pinRowGathered(0, {ox - 2.12, tarpTopY, eaveZ}, {ox + 1.54, tarpTopY, eaveZ}, 0.80, 0.14, 5);
            cp.frayBottomHem(2, 709);
            cp.perturb(0.022, 704);
            cp.simulate(cw, {0.9, 0.0, 1.4}, 60, 4, 1.0 / 60.0, 0.96, 0.03);
            cp.applyCrinkle(0.015, 11.5, 705);
            cp.emitTo(mb, "bldg_tarp_white");
        }
        // Tall vertical yellow ORIENTAL / BATTERY ad banner mounted cleanly outside right porch post!
        mb.addBoxI("bldg_wayfind_yellow", 0.62, 2.02, 0.034, ox + 1.92, dy + 1.18, oz + 2.06);
        mb.addBoxI("bldg_sign_blue", 0.56, 0.28, 0.040, ox + 1.92, dy + 2.02, oz + 2.06);
        addShackText3D(mb, "bldg_sign_white", "ORNT", ox + 1.92, dy + 2.02, oz + 2.088, 0.12, 0.010);
        const char* bWord = "BATTERY";
        for (int i = 0; i < 7; ++i) {
            char ch[2] = {bWord[i], 0};
            addShackText3D(mb, "bldg_iso_crimson", ch, ox + 1.92, dy + 1.72 - i * 0.21, oz + 2.088, 0.145, 0.010);
        }
        // Stoop bench + 3 window-sill XPBD rags + front steps + porch posts trimmed strictly to roof underside!
        mb.addBoxI("bldg_wood_sun", 1.25, 0.045, 0.36, ox + 0.72, dy + 0.44, oz + 1.62);
        for (double sx : {-0.48, 0.48}) mb.addBoxI("bldg_wood_dark", 0.07, 0.42, 0.32, ox + 0.72 + sx, dy + 0.21, oz + 1.62);
        const char* ragM[3] = {"bldg_tarp_red", "bldg_tarp_white", "bldg_tarp_blue"};
        for (int i = 0; i < 3; ++i) {
            const double rx = ox + 0.32 + i * 0.38;
            addSimClothesItem(mb, ragM[i], {rx - 0.14, dy + 1.04, oz + 1.38}, {rx + 0.14, dy + 1.04, oz + 1.38}, 0.36, false, {0.4, 0, 0.9}, 720 + i);
        }
        addStairRun(mb, {ox - 0.95, dy, oz + 2.05}, {ox - 0.95, 0.0, oz + 2.95}, 0.95, false);
        const double postZ = oz + 1.95;
        const double postH = shedRoofY(rYMid, rCz, 11.5, postZ) - 0.055 - dy;
        mb.addBoxI("bldg_wood_dark", 0.09, postH, 0.09, ox - 1.98, dy + postH * 0.5, postZ);
        mb.addBoxI("bldg_wood_dark", 0.09, postH, 0.09, ox + 1.98, dy + postH * 0.5, postZ);
    }

    // RIGHT — Ref 3: Asymmetric blue-tin gable w/ large diagonal cream XPBD awning tarp,
    //                tire-weighted white roof tarp, sealed olive vestibule, red banner, & 3 white T-shirts!
    {
        const double ox = 3.6, oz = -0.3, dy = 1.05;
        addStiltPlatform(mb, ox - 2.35, ox + 2.35, oz - 1.75, oz + 1.85, dy, flatZero, 1, 730);
        addShackBox(mb, ox, dy + 0.02, oz - 0.05, 4.10, 3.00, 2.36,
                    {{-1.05, 1.38, 1.05, 0.72, false, 0}, {0.95, 0.96, 0.88, 1.88, true, 2, "bldg_tin_olive"}},
                    {{0.0, 1.38, 1.15, 0.72, false, 0}},
                    {{0.0, 1.38, 0.85, 0.72, false, 1}},
                    {{0.0, 1.38, 0.85, 0.72, false, 0}},
                    true, 0.12, false, 731);
        addGableRoof(mb, ox, dy + 2.38, oz - 0.05, 4.10, 3.00, 22.0, false, true, 0.0, 732);
        // Supported olive-green side entry vestibule (flush at z = oz + 1.45, sealed shed roof!)
        addStiltPlatform(mb, ox + 0.30, ox + 1.60, oz + 1.85, oz + 2.50, dy, flatZero, 1, 734);
        mb.addBoxI("bldg_tin_olive", 1.15, 1.98, 0.98, ox + 0.95, dy + 1.01, oz + 1.945);
        mb.addBoxI("bldg_interior_dark", 0.72, 1.74, 0.06, ox + 0.95, dy + 0.89, oz + 2.42);
        double vRCz = 0.0;
        addSealedShedRoof(mb, ox + 0.95, dy + 2.00, oz + 1.945, 1.15, 0.98,
                          0.16, 0.16, 0.22, -0.005, 13.0, false, 733, vRCz,
                          true, true, true, false);
        // Tire-weighted white XPBD plastic roof tarp resting cleanly ON TOP of the 22 deg gable OBB!
        {
            const double rad = 22.0 * kPi / 180.0;
            const double cr = std::cos(rad), sr = std::sin(rad);
            ClothWorld cw;
            cw.addOBB({ox, dy + 2.70, oz + 0.78}, {1, 0, 0}, {0, cr, sr}, {0, -sr, cr}, {2.25, 0.10, 1.05});
            cw.addOBB({ox, dy + 2.70, oz - 0.88}, {1, 0, 0}, {0, cr, -sr}, {0, sr, cr}, {2.25, 0.10, 1.05});
            cw.addCapsule({ox - 2.25, dy + 3.12, oz - 0.05}, {ox + 2.25, dy + 3.12, oz - 0.05}, 0.12);
            ClothPatch cp;
            cp.initGrid(22, 18, {ox - 1.92, dy + 3.12, oz - 0.92}, {ox + 0.68, dy + 3.12, oz - 0.92},
                                {ox - 1.92, dy + 2.68, oz + 1.48}, {ox + 0.68, dy + 2.68, oz + 1.48}, 0.96, 0.36, 0.14);
            cp.pinTo(0, 6, {ox - 1.92, dy + 3.18, oz - 0.05});
            cp.pinTo(11, 6, {ox - 0.62, dy + 3.18, oz - 0.05});
            cp.pinTo(21, 6, {ox + 0.68, dy + 3.18, oz - 0.05});
            cp.perturb(0.018, 740);
            cp.simulate(cw, {0.3, -2.6, 0.2}, 62, 5, 1.0 / 60.0, 0.955, 0.068);
            cp.applyCrinkle(0.012, 10.5, 741);
            cp.emitTo(mb, "bldg_tarp_white");
            addRubberTire(mb, ox - 1.15, dy + 2.90, oz + 0.72, 0.38, 0.2, 0.25, 0.082);
            addRubberTire(mb, ox - 0.12, dy + 2.94, oz + 0.62, 0.38, 0.6, 0.25, 0.082);
        }
        // Large diagonal cream XPBD plastic awning tarp stretched from front-left eave to 2 crooked guyed poles!
        const Vec3 awP1{ox - 3.05, 0.0, oz + 2.95}, awT1{ox - 2.78, 2.38, oz + 2.82};
        const Vec3 awP2{ox - 0.25, 0.0, oz + 3.35}, awT2{ox - 0.15, 2.28, oz + 3.18};
        addBeam(mb, "bldg_wood_dark", awP1, awT1, 0.075, 0.075);
        addBeam(mb, "bldg_wood_dark", awP2, awT2, 0.075, 0.075);
        {
            ClothWorld cw;
            cw.addCapsule(awP1, awT1, 0.05); cw.addCapsule(awP2, awT2, 0.05);
            ClothPatch cp;
            cp.initGrid(18, 16, {ox - 2.15, dy + 2.40, oz + 1.52}, {ox + 0.45, dy + 2.40, oz + 1.52},
                                awT1, awT2, 0.96, 0.38, 0.14);
            cp.pin(0, 0); cp.pin(6, 0); cp.pin(12, 0); cp.pin(17, 0);
            cp.pin(0, 15); cp.pin(17, 15);
            cp.perturb(0.022, 745);
            cp.simulate(cw, {0.8, 0.3, 0.9}, 64, 5, 1.0 / 60.0, 0.962, 0.03);
            cp.applyCrinkle(0.014, 9.2, 746);
            cp.emitTo(mb, "bldg_tarp_tan");
        }
        // Red vertical banner under slatted gallery + blue drum + twin crooked aerial poles
        mb.addBoxI("bldg_tarp_red", 0.52, 0.88, 0.028, ox - 1.15, dy - 0.45, oz + 1.86);
        addOilDrum(mb, "bldg_tarp_blue", ox + 2.15, 0.0, oz + 1.95);
        addBeam(mb, "bldg_wood_drift", {ox - 1.85, dy + 2.4, oz - 1.45}, {ox - 2.25, dy + 5.15, oz - 1.65}, 0.048, 0.048);
        addBeam(mb, "bldg_wood_drift", {ox + 1.95, dy + 2.4, oz - 1.35}, {ox + 2.38, dy + 4.95, oz - 1.20}, 0.048, 0.048);
        addStairRun(mb, {ox + 0.95, dy, oz + 2.45}, {ox + 0.95, 0.0, oz + 3.45}, 0.90, false);
    }

    // Twin-shanty clothesline w/ 3 crisp WHITE XPBD T-shirts (Ref 3!) + anchored roof-to-pole power cable!
    addClothesline(mb, {-1.65, 2.35, 1.15}, {1.25, 2.28, 1.05}, 3, {0.8, 0.0, 1.2}, true, 755, true);
    addBeam(mb, "bldg_wood_dark", {-1.85, 3.30, -1.65}, {-1.85, 4.45, -1.65}, 0.055, 0.055);
    addCatenaryWire(mb, "bldg_matte_black", {-1.85, 4.40, -1.65}, {1.45, 5.45, -1.85}, 0.48, 0.012, 12);
    return mb;
}

// ============================================================================
// 7. shack_van_standard — Ref 4 top: White STANDARD Postal Step-Van House!
// ============================================================================
inline MeshBuilder buildVanStandard() {
    MeshBuilder mb;
    addGroundPad(mb, 11.4, 8.0, "bldg_sand_hardpan", 16, 404);
    const double vy = 0.42; // elevated on stacked brick cribbing piers!

    // 4 red-brick cribbing stacks (strictly inboard!) + full wheels outboard (zero overlap!)
    for (double vx : {-2.1, 2.05}) {
        for (double vz : {-0.80, 0.80}) {
            mb.addBoxI("bldg_brick_red", 0.56, vy, 0.42, vx, vy * 0.5, vz);
            addVehicleWheel(mb, vx, 0.36, (vz > 0 ? 1.18 : -1.18), 0.30, 0.115);
        }
    }
    // Boxy white Grumman-style postal step-van body
    mb.addBoxI("bldg_tin_chalk", 5.85, 2.18, 2.28, -0.15, vy + 1.09, 0.0);
    mb.addBoxI("bldg_tin_chalk", 1.05, 1.02, 2.16, 3.18, vy + 0.52, 0.0); // stub nose hood
    mb.addBoxI("bldg_matte_black", 0.14, 0.52, 1.32, 3.72, vy + 0.50, 0.0); // radiator grille
    mb.addBoxI("bldg_halo_silver", 0.24, 0.20, 2.38, 3.76, vy + 0.14, 0.0); // front bumper
    mb.addBoxI("bldg_halo_silver", 0.22, 0.20, 2.38, -3.14, vy + 0.14, 0.0); // rear bumper
    for (double sz : {-0.78, 0.78}) {
        mb.pushTRS({3.74, vy + 0.56, sz}, {0, 0, kPi * 0.5});
        mb.addCylinder("bldg_light_warm", 0.12, 0.12, 0.05, 10, 0, 0, 0);
        mb.pop();
    }
    // Backward-raked split windscreen w/ matte-black frame + sliding side door (front +Z)
    mb.pushTRS({2.86, vy + 1.56, 0.0}, {0, 0, 0.22});
    mb.addBoxI("bldg_matte_black", 0.10, 0.94, 2.08, 0, 0, 0);
    mb.addBoxI("bldg_glass_lobby", 0.12, 0.80, 1.92, 0, 0, 0);
    mb.addBoxI("bldg_matte_black", 0.14, 0.88, 0.07, 0, 0, 0); // center split post
    mb.pop();
    mb.addBoxI("bldg_matte_black", 1.12, 1.82, 0.04, 1.12, vy + 0.96, 1.14);
    mb.addBoxI("bldg_glass_lobby", 0.92, 0.76, 0.05, 1.12, vy + 1.46, 1.15);
    // Bold red beltline stripe & STANDARD side lettering!
    mb.addBoxI("bldg_iso_crimson", 5.88, 0.16, 0.03, -0.15, vy + 0.78, 1.14);
    addShackText3D(mb, "bldg_iso_crimson", "STANDARD", -0.96, vy + 1.42, 1.16, 0.34, 0.020);
    // Leaning wooden pallet ramp cleanly positioned in front of sliding door (clears front wheel!)
    addWoodenPallet(mb, 0.92, 0.16, 1.72, 0.26, kPi * 0.5, 1.12, 0.88);

    // Rooftop timber deck on 4 brick piers + corrugated penthouse loft + red/white STANDARD billboard!
    const double ry = vy + 2.18, dy = ry + 0.34;
    for (double px : {-2.45, 2.15}) {
        for (double pz : {-0.92, 0.92}) {
            mb.addBoxI("bldg_brick_red", 0.44, 0.34, 0.44, px, ry + 0.17, pz);
        }
    }
    mb.addBoxI("bldg_wood_drift", 5.95, 0.12, 2.75, -0.15, dy, 0.0);
    addRailing(mb, {-3.05, dy + 0.06, 1.32}, { 2.75, dy + 0.06, 1.32}, 0.88, "bldg_wood_sun", true);
    addRailing(mb, {-3.05, dy + 0.06, -1.32}, {2.75, dy + 0.06, -1.32}, 0.88, "bldg_wood_sun", true);
    // Corrugated penthouse loft on rear half of roof (360-deg sealed shed roof!)
    addShackBox(mb, -1.45, dy + 0.06, -0.08, 2.65, 2.15, 1.72,
                {{0.42, 0.96, 0.78, 0.62, false, 0}, {-0.62, 0.82, 0.78, 1.62, true, 1, "bldg_tin_slate"}},
                {}, {{0.0, 0.96, 0.72, 0.60, false, 2}}, {{0.0, 0.96, 0.72, 0.60, false, 0}},
                false, 0.20, false, 418);
    {
        double pRCz = 0.0;
        addSealedShedRoof(mb, -1.45, dy + 0.06 + 1.72, -0.08, 2.65, 2.15,
                          0.20, 0.20, 0.12, 0.24, 9.0, false, 419, pRCz);
    }
    // Giant red/white STANDARD rooftop billboard + vertical steel posts strictly in front of penthouse (z = 1.24)!
    mb.addBoxI("bldg_sign_white", 3.65, 0.86, 0.09, 0.35, dy + 2.48, 1.24);
    mb.addBoxI("bldg_iso_crimson", 3.72, 0.12, 0.11, 0.35, dy + 2.92, 1.24);
    mb.addBoxI("bldg_iso_crimson", 3.72, 0.12, 0.11, 0.35, dy + 2.04, 1.24);
    addShackText3D(mb, "bldg_iso_crimson", "STANDARD", 0.35, dy + 2.48, 1.30, 0.44, 0.024);
    for (double bx : {-1.15, 0.35, 1.85}) addBeam(mb, "bldg_tin_rust_dark", {bx, dy + 0.06, 1.24}, {bx, dy + 2.90, 1.24}, 0.06, 0.06);
    // Satellite dish, rooftop oil drums, stacked speakers & wire shopping cart w/ retro CRT TV!
    addSatelliteDish(mb, 1.85, dy + 0.06, -0.55, 0.45, 0.58, 0.46);
    addOilDrum(mb, "bldg_tarp_blue", 0.65, dy + 0.06, -0.78);
    addOilDrum(mb, "bldg_tin_rust",  1.28, dy + 0.06, -0.78);
    mb.addBoxI("bldg_matte_black", 0.52, 0.68, 0.42, -3.55, 0.34, 1.05); // stacked speakers
    mb.addBoxI("bldg_matte_black", 0.44, 0.54, 0.36, -3.55, 0.95, 1.05);
    // Shopping cart holding a wooden crate & CRT TV
    mb.pushTranslate(-1.95, 0.0, 2.25);
    mb.addBoxI("bldg_tin_galv", 0.92, 0.04, 0.56, 0, 0.32, 0);
    for (double sx : {-0.42, 0.42}) for (double sz : {-0.24, 0.24}) mb.addCylinder("bldg_tin_galv", 0.014, 0.014, 0.72, 6, sx, 0.48, sz);
    addRailing(mb, {-0.44, 0.34, -0.26}, { 0.44, 0.34, -0.26}, 0.48, "bldg_tin_galv");
    addRailing(mb, {-0.44, 0.34,  0.26}, { 0.44, 0.34,  0.26}, 0.48, "bldg_tin_galv");
    mb.addBoxI("bldg_wood_ply", 0.46, 0.34, 0.42, -0.18, 0.51, 0);
    mb.addBoxI("bldg_matte_black", 0.42, 0.36, 0.38, 0.20, 0.52, 0); // retro CRT TV
    mb.addBoxI("bldg_glass_lobby", 0.32, 0.24, 0.02, 0.20, 0.53, 0.195);
    mb.pop();
    return mb;
}

// ============================================================================
// 8. shack_capsule_apollo — Ref 4 bottom: Salvaged Apollo Capsule Hut!
// ============================================================================
inline MeshBuilder buildCapsuleApollo() {
    MeshBuilder mb;
    addGroundPad(mb, 10.2, 8.0, "bldg_sand_hardpan", 16, 408);

    // Base: vertical-log palisade timber shed (left/center) + corrugated metal locker annex (right)
    const double baseH = 2.25;
    mb.addBoxI("bldg_interior_dark", 3.15, baseH, 2.75, -0.55, baseH * 0.5, 0.0);
    Rng rng(808);
    // Vertical round palisade logs wrapping perimeter (skipping front doorway!)
    for (int i = -9; i <= 9; ++i) {
        const double lx = -0.55 + i * 0.175;
        if (std::abs(lx - (-0.85)) > 0.48) {
            mb.addCylinder(rng.pick(kWoodPool), 0.088, 0.082, baseH + rng.uniform(-0.08, 0.08), 8, lx, baseH * 0.5, 1.40);
        }
        mb.addCylinder(rng.pick(kWoodPool), 0.088, 0.082, baseH + rng.uniform(-0.08, 0.08), 8, lx, baseH * 0.5, -1.40);
    }
    for (int j = -7; j <= 7; ++j) {
        const double lz = j * 0.18;
        mb.addCylinder(rng.pick(kWoodPool), 0.088, 0.082, baseH + rng.uniform(-0.08, 0.08), 8, -2.18, baseH * 0.5, lz);
        mb.addCylinder(rng.pick(kWoodPool), 0.088, 0.082, baseH + rng.uniform(-0.08, 0.08), 8,  1.08, baseH * 0.5, lz);
    }
    mb.pushTranslate(-0.85, 0.96, 1.44);
    addShackDoor(mb, 0.88, 1.88, 0, "bldg_wood_sun", 809);
    mb.pop();
    mb.addBoxI("bldg_wood_dark", 3.55, 0.18, 3.15, -0.55, baseH + 0.08, 0.0); // timber cradle deck

    // Smooth revolved truncated-cone Apollo Command Module perched boldly on top!
    mb.pushTRS({-0.55, baseH + 0.16, 0.0}, {0.08, 0.22, -0.06}); // slight rakish salvage tilt
    // Blunt charred dark-rust heat shield dish
    addRevolveY(mb, "bldg_tin_rust_dark", {{0.02, -0.10}, {1.25, -0.06}, {1.88, 0.08}, {1.92, 0.30}}, 28, true);
    // Lower brushed silver/white metallic cone + upper dark thermal collar + docking tunnel
    addRevolveY(mb, "bldg_halo_silver", {{1.92, 0.30}, {1.58, 1.18}, {1.12, 2.18}}, 28, true);
    addRevolveY(mb, "bldg_tin_chalk",   {{1.93, 0.52}, {1.76, 0.92}}, 28, true);
    addRevolveY(mb, "bldg_matte_black", {{1.12, 2.18}, {0.72, 2.86}, {0.52, 3.04}}, 24, true, true);
    addRevolveY(mb, "bldg_tin_rust",    {{0.52, 3.04}, {0.42, 3.28}}, 20, true, true);
    // Trapezoidal crew hatch + dark recessed window facing front (+Z)
    mb.pushTRS({0.0, 1.28, 1.50}, {-0.38, 0, 0});
    mb.addBoxI("bldg_tin_rust_dark", 0.78, 0.86, 0.09, 0, 0, 0);
    mb.addBoxI("bldg_glass_lobby",   0.46, 0.40, 0.11, 0, 0.14, 0.01);
    mb.pop();
    // Tangent-plane US hull marking angled cleanly along the cone flank!
    mb.pushTRS({0.88, 1.38, 1.24}, {-0.38, 0.62, 0.0});
    addShackText3D(mb, "bldg_iso_crimson", "US", 0.0, 0.0, 0.04, 0.30, 0.022);
    mb.pop();
    // Quad RCS thruster cones projecting proudly off lower skirt
    for (int k = 0; k < 4; ++k) {
        const double a = kTwoPi * (k / 4.0) + 0.78;
        mb.pushTRS({std::cos(a) * 1.92, 0.64, std::sin(a) * 1.92}, {0, -a, -kPi * 0.5});
        addRevolveY(mb, "bldg_matte_black", {{0.06, 0.0}, {0.13, 0.22}}, 10, true);
        mb.pop();
    }
    // Yagi-Uda directional antenna mast mounted on nose cone!
    mb.addCylinder("bldg_tin_galv", 0.022, 0.022, 1.25, 8, 0, 3.85, 0);
    addBeam(mb, "bldg_tin_galv", {-0.75, 4.32, 0}, {0.75, 4.46, 0}, 0.020, 0.020);
    for (int e = -2; e <= 2; ++e) {
        const double ex = e * 0.30, len = 0.46 - e * 0.05;
        addBeam(mb, "bldg_halo_silver", {ex, 4.39 + e * 0.03, -len}, {ex, 4.39 + e * 0.03, len}, 0.014, 0.014);
    }
    mb.pop();

    // Right: Corrugated-metal locker annex (x in [1.20, 3.34], clear of palisade logs x<=1.17, sealed shed roof!)
    addShackBox(mb, 2.27, 0.0, -0.15, 2.14, 2.25, 2.12,
                {{0.0, 0.96, 0.86, 1.88, true, 1, "bldg_tin_slate"}},
                {}, {}, {{0.0, 1.32, 0.72, 0.62, false, 0}}, false, 0.15, false, 815);
    {
        double aRCz = 0.0;
        addSealedShedRoof(mb, 2.27, 2.12, -0.15, 2.14, 2.25,
                          0.0, 0.22, 0.22, 0.22, 8.0, false, 816, aRCz);
    }
    mb.addBoxI("bldg_iso_crimson", 0.56, 1.34, 0.62, 3.68, 0.67, 0.45); // filing cabinet
    for (int d = 0; d < 4; ++d) mb.addBoxI("bldg_halo_silver", 0.14, 0.024, 0.04, 3.68, 0.24 + d * 0.30, 0.77);
    addBoombox(mb, 1.05, 0.0, 1.65, 0.28, 0.64, 0.34, 0.22);
    addBoombox(mb, 1.08, 0.34, 1.64, -0.12, 0.54, 0.28, 0.18);
    addBoombox(mb, 1.72, 0.0, 1.58, -0.35, 0.52, 0.28, 0.18);
    mb.addBoxI("bldg_wood_ply", 0.95, 0.95, 0.06, 2.55, 0.48, 1.48);
    addShackText3D(mb, "bldg_matte_black", "M", 2.55, 0.48, 1.52, 0.56, 0.018);
    addClothesline(mb, {-2.25, 2.22, 0.95}, {-4.25, 1.95, 1.65}, 4, {0.6, 0, 1.0}, false, 822);
    addBeam(mb, "bldg_wood_dark", {-4.25, 0.0, 1.65}, {-4.25, 2.08, 1.65}, 0.07, 0.07);
    return mb;
}

// ============================================================================
// 9. shack_watchtower — Ref 5: Tall ~8.5 m Stilted Salvage Watchtower Shack!
// ============================================================================
inline MeshBuilder buildWatchtower() {
    MeshBuilder mb;
    addGroundPad(mb, 8.2, 8.2, "bldg_sand_hardpan", 16, 505);
    const double deckY = 4.65;
    const double sB = 1.62, sT = 1.24;

    // 4 battered blue-grey steel lattice legs + 3 tiers of girts & X-bracing
    for (double sx : {-1.0, 1.0}) {
        for (double sz : {-1.0, 1.0}) {
            mb.addBoxI("bldg_concrete_raw", 0.54, 0.30, 0.54, sx * sB, 0.04, sz * sB);
            addBeam(mb, "bldg_tin_slate", {sx * sB, 0.08, sz * sB}, {sx * sT, deckY, sz * sT}, 0.14, 0.14);
        }
    }
    const int tiers = 3;
    for (int t = 0; t < tiers; ++t) {
        const double u0 = static_cast<double>(t) / tiers, u1 = static_cast<double>(t + 1) / tiers;
        const double y0 = 0.25 + u0 * (deckY - 0.25), y1 = 0.25 + u1 * (deckY - 0.25);
        const double w0 = sB + (sT - sB) * u0, w1 = sB + (sT - sB) * u1;
        const Vec3 b[4] = {{-w0, y0, -w0}, {w0, y0, -w0}, {w0, y0, w0}, {-w0, y0, w0}};
        const Vec3 p[4] = {{-w1, y1, -w1}, {w1, y1, -w1}, {w1, y1, w1}, {-w1, y1, w1}};
        for (int k = 0; k < 4; ++k) {
            addBeam(mb, "bldg_tin_slate", p[k], p[(k + 1) % 4], 0.085, 0.085);
            addBeam(mb, "bldg_tin_rust_dark", b[k], p[(k + 1) % 4], 0.048, 0.048);
            addBeam(mb, "bldg_tin_rust_dark", b[(k + 1) % 4], p[k], 0.048, 0.048);
        }
    }
    // Lower mid-height service balcony + bolted rusty patch plates + vertical steel ladder (mounted cleanly on front edge!)
    mb.addBoxI("bldg_tin_rust", 2.35, 0.10, 0.92, 0.0, 2.35, 1.82);
    addRailing(mb, {-1.15, 2.40, 2.26}, {-0.38, 2.40, 2.26}, 0.92, "bldg_tin_slate");
    addRailing(mb, { 0.38, 2.40, 2.26}, { 1.15, 2.40, 2.26}, 0.92, "bldg_tin_slate");
    addBeam(mb, "bldg_tin_rust_dark", {-0.22, 0.0, 2.34}, {-0.22, deckY + 0.85, 2.46}, 0.036, 0.036);
    addBeam(mb, "bldg_tin_rust_dark", { 0.22, 0.0, 2.34}, { 0.22, deckY + 0.85, 2.46}, 0.036, 0.036);
    for (int r = 1; r <= 15; ++r) {
        const double ry = r * 0.30, rz = 2.34 + 0.12 * (ry / deckY);
        addBeam(mb, "bldg_tin_galv", {-0.22, ry, rz}, {0.22, ry, rz}, 0.022, 0.022);
    }

    // Cantilevered upper cabin deck + patchwork shack w/ propped-open yellow-framed awning window!
    mb.addBoxI("bldg_wood_dark", 3.65, 0.18, 4.15, 0.0, deckY + 0.06, 0.35);
    addShackBox(mb, 0.0, deckY + 0.16, -0.15, 3.15, 2.65, 2.38,
                {{-0.68, 0.96, 0.86, 1.88, true, 1, "bldg_tin_teal"}, {0.65, 1.44, 1.05, 0.82, false, 3}},
                {{0.0, 1.44, 0.98, 0.72, false, 0}},
                {{0.0, 1.44, 0.88, 0.76, false, 3}},
                {{0.0, 1.44, 0.88, 0.76, false, 0}},
                false, 0.18, false, 901);
    // Split upper-deck front railing cleanly around ladder top (x in [-0.36, +0.36])!
    addRailing(mb, {-1.78, deckY + 0.16, 2.38}, {-0.36, deckY + 0.16, 2.38}, 0.96, "bldg_tin_slate");
    addRailing(mb, { 0.36, deckY + 0.16, 2.38}, { 1.78, deckY + 0.16, 2.38}, 0.96, "bldg_tin_slate");
    addRailing(mb, {-1.78, deckY + 0.16, 1.15}, {-1.78, deckY + 0.16, 2.38}, 0.96, "bldg_tin_slate");
    addRailing(mb, { 1.78, deckY + 0.16, 1.15}, { 1.78, deckY + 0.16, 2.38}, 0.96, "bldg_tin_slate");
    double wRCz = 0.0;
    const double wYMid = addSealedShedRoof(mb, 0.0, deckY + 0.16 + 2.38, -0.15, 3.15, 2.65,
                                           0.25, 0.25, 0.06, 0.28, 8.0, false, 902, wRCz);
    // Curved rusted corrugated porch canopy starting strictly flush at front wall z = 1.20 (below main eave!)
    for (int s = 0; s < 5; ++s) {
        const double u = s / 5.0;
        const double cy = deckY + 2.48 - u * u * 0.42;
        const double cz = 1.34 + u * 1.16;
        mb.pushTRS({0.0, cy, cz}, {0.16 + u * 0.52 - kPi * 0.5, 0, 0});
        addCorrugatedSheet(mb, (s % 2 == 0) ? "bldg_tin_rust" : "bldg_tin_sienna", 3.45, 0.32, false, false, 0.14, 0.024, 0, 0, 910 + s);
        mb.pop();
    }
    // Strapped olive rain barrel + twin XPBD rag clusters flanking ladder opening + rooftop dish & hoist seated ON roof!
    addOilDrum(mb, "bldg_tin_olive", -1.32, deckY + 0.16, 1.78, 0.92, 0.32);
    addClothesline(mb, {-1.68, deckY + 1.05, 2.42}, {-0.48, deckY + 1.05, 2.42}, 2, {0.9, 0, 1.2}, false, 915);
    addClothesline(mb, { 0.48, deckY + 1.05, 2.42}, { 1.68, deckY + 1.05, 2.42}, 2, {0.9, 0, 1.2}, false, 916);
    addSatelliteDish(mb, -0.95, shedRoofY(wYMid, wRCz, 8.0, -0.55) + 0.06, -0.55, -0.45, 0.62, 0.52);
    // Yellow arched rooftop hoist frame w/ pulley hook anchored on sloped roof
    const double hBaseY = shedRoofY(wYMid, wRCz, 8.0, -0.35) + 0.05;
    const Vec3 hPts[5] = {{0.85, hBaseY, -0.35}, {0.85, hBaseY + 1.12, 0.15}, {0.85, hBaseY + 1.44, 0.85},
                          {0.85, hBaseY + 1.12, 1.55}, {0.85, hBaseY + 0.54, 1.85}};
    for (int i = 0; i < 4; ++i) addBeam(mb, "bldg_wayfind_yellow", hPts[i], hPts[i + 1], 0.095, 0.095);
    addBeam(mb, "bldg_matte_black", {0.85, hBaseY + 0.54, 1.85}, {0.85, hBaseY - 0.24, 1.85}, 0.018, 0.018);
    // Mast antenna seated cleanly on sloped roof + sagging guy cables
    const double mBaseY = shedRoofY(wYMid, wRCz, 8.0, -1.15) + 0.05;
    mb.addCylinder("bldg_tin_galv", 0.028, 0.018, 2.15, 8, -0.25, mBaseY + 1.075, -1.15);
    addCatenaryWire(mb, "bldg_matte_black", {-0.25, mBaseY + 1.98, -1.15}, {2.95, 0.05, -2.85}, 0.35, 0.010, 10);
    addCatenaryWire(mb, "bldg_matte_black", {-0.25, mBaseY + 1.98, -1.15}, {-3.15, 0.05, -2.45}, 0.35, 0.010, 10);
    return mb;
}

// ============================================================================
// 10. shack_bar_truck — Ref 6: Desert Food-Truck / Container BAR Compound!
// ============================================================================
inline MeshBuilder buildBarTruck() {
    MeshBuilder mb;
    addGroundPad(mb, 15.8, 10.6, "bldg_sand_hardpan", 18, 606);

    // Sky-blue & burnt-orange step-van BAR (front-left)
    mb.pushTranslate(-2.2, 0.0, 1.55);
    const double vy = 0.38;
    for (double vx : {-1.85, 1.75}) for (double vz : {-1.08, 1.08}) {
        addVehicleWheel(mb, vx, 0.36, vz, 0.31, 0.11);
    }
    mb.addBoxI("bldg_iso_cyan", 5.2, 1.18, 2.22, -0.1, vy + 0.59, 0.0);
    mb.addBoxI("bldg_iso_orange", 5.2, 1.04, 2.22, -0.1, vy + 1.68, 0.0);
    mb.addBoxI("bldg_glass_lobby", 0.08, 0.80, 1.88, 2.52, vy + 1.62, 0.0);
    mb.addBoxI("bldg_interior_dark", 2.45, 0.88, 0.08, -0.35, vy + 1.52, 1.11); // serving hatch
    mb.addBoxI("bldg_wood_sun", 2.68, 0.08, 0.42, -0.35, vy + 1.06, 1.28); // serving counter
    for (int t = 0; t < 3; ++t) mb.addCylinder("bldg_brass_warm", 0.025, 0.025, 0.24, 6, -0.95 + t * 0.28, vy + 1.22, 1.18);
    // Rusted corrugated serving awning starting strictly flush at van wall z = 1.12 + glowing festoon bulbs + OPEN sign!
    {
        const double aPitch = 18.0, aRad = aPitch * kPi / 180.0;
        const double aRun = 1.48, aCz = 1.12 + aRun * 0.5;
        const double aYMid = (vy + 2.28) - (aRun * 0.5) * std::tan(aRad);
        addShedRoof(mb, -0.25, aYMid, aCz, 3.65, aRun / std::cos(aRad), aPitch, false, 608);
    }
    for (int b = 0; b < 7; ++b) {
        const double bx = -1.85 + b * 0.54;
        mb.addCylinder("bldg_halo_ring", 0.042, 0.042, 0.06, 8, bx, vy + 1.92, 2.52);
    }
    mb.addBoxI("bldg_matte_black", 0.88, 0.34, 0.04, 1.48, vy + 1.58, 1.14);
    addShackText3D(mb, "bldg_signal_red", "OPEN", 1.48, vy + 1.58, 1.17, 0.20, 0.014);
    // Fold-down rusty steel deck + bar stools + 3-tire stack
    mb.addBoxI("bldg_tin_rust", 3.45, 0.12, 1.85, -0.35, 0.32, 2.08);
    for (int s = 0; s < 3; ++s) {
        const double sx = -1.15 + s * 0.80;
        mb.addCylinder("bldg_tin_rust_dark", 0.032, 0.032, 0.72, 8, sx, 0.72, 1.68);
        mb.addCylinder("bldg_iso_crimson", 0.19, 0.19, 0.06, 12, sx, 1.09, 1.68);
    }
    addStairRun(mb, {1.42, 0.32, 2.08}, {2.05, 0.0, 2.08}, 0.85, true);
    mb.pop();

    // Vintage crimson gas pump + 3-tire stack + barrel bench
    addGasPump(mb, -5.85, 0.0, 2.45, 0.42);
    for (int k = 0; k < 3; ++k) addRubberTire(mb, 0.95, 0.11 + k * 0.22, 3.35, 0, k * 0.3, 0.28, 0.10);
    addOilDrum(mb, "bldg_iso_cyan", -5.25, 0.0, -0.35);
    addOilDrum(mb, "bldg_iso_orange", -4.45, 0.0, -0.35);

    // Mustard-ochre 20 ft ISO container (no auto roofRail -> zero rails piercing charcoal!) + stacked charcoal upper container!
    addIsoContainer(mb, "bldg_iso_mustard", 1.85, 0.0,  -2.05, 0.0, 6.2, 2.48, 2.58, true, true, false, "bldg_tin_rust_dark", 615);
    addIsoContainer(mb, "bldg_matte_black", 2.35, 2.58, -2.05, 0.0, 4.4, 2.42, 2.48, true, true, true,  "bldg_wayfind_yellow", 616);
    // Exposed mustard roof-deck railings strictly outside charcoal container footprint (x in [0.15, 4.55])
    addRailing(mb, {-1.16, 2.60, -3.20}, { 0.08, 2.60, -3.20}, 0.96, "bldg_tin_rust_dark"); // left-back
    addRailing(mb, {-1.16, 2.60, -0.90}, { 0.08, 2.60, -0.90}, 0.96, "bldg_tin_rust_dark"); // left-front
    addRailing(mb, {-1.16, 2.60, -3.20}, {-1.16, 2.60, -1.95}, 0.96, "bldg_tin_rust_dark"); // left end (stair opening at -1.95..-0.90!)
    addRailing(mb, { 4.62, 2.60, -3.20}, { 4.86, 2.60, -3.20}, 0.96, "bldg_tin_rust_dark"); // right-back
    addRailing(mb, { 4.86, 2.60, -3.20}, { 4.86, 2.60, -0.90}, 0.96, "bldg_tin_rust_dark"); // right end
    addRailing(mb, { 4.62, 2.60, -0.90}, { 4.86, 2.60, -0.90}, 0.96, "bldg_tin_rust_dark"); // right-front
    addStairRun(mb, {-1.25, 2.58, -1.35}, {-2.85, 0.0, -1.35}, 0.92, true, "bldg_wayfind_yellow", true, true);
    addBeachUmbrella(mb, 3.45, 5.06, -1.95, 0.16, 1.32, 2.05);
    mb.addCylinder("bldg_tin_rust_dark", 0.09, 0.09, 2.25, 10, -0.45, 3.70, -2.85); // exhaust stack clear of charcoal!

    // Giant 3D marquee B A R letters standing proudly on a dark steel truss header (zero railing overlap!)
    mb.addBoxI("bldg_matte_black", 3.65, 0.18, 0.28, 1.85, 5.14, -0.82);
    mb.addBoxI("bldg_matte_black", 3.55, 0.92, 0.08, 1.85, 5.88, -0.96);
    addShackText3D(mb, "bldg_signal_amber", "BAR", 1.85, 5.88, -0.80, 1.25, 0.24, 4.6);

    // Elevated corrugated water tank on steel trestle (right flank!)
    addWaterTank(mb, "bldg_tin_rust", "bldg_tin_galv", 5.95, 0.0, 0.45, 0.92, 1.72, 2.65, false);
    return mb;
}

// ============================================================================
// 11. shack_pipe_alley — Ref 7: Scrap-Town Overhead Pipe-Bridge Alley!
// ============================================================================
inline MeshBuilder buildPipeAlley() {
    MeshBuilder mb;
    addGroundPad(mb, 11.2, 11.6, "bldg_sand_hardpan", 20, 707);

    // Left & right staggered 2-storey shanty alley walls (360-deg sealed shed roofs!)
    addShackBox(mb, -3.55, 0.0, -0.8, 3.0, 8.6, 5.2,
                {}, {}, {},
                {{-2.1, 0.96, 0.92, 1.90, true, 0}, {0.3, 1.48, 1.15, 0.80, false, 0}, {2.5, 0.96, 0.90, 1.88, true, 3, "bldg_tarp_tan"},
                 {-1.4, 3.85, 1.05, 0.78, false, 1}, {1.6, 3.85, 1.10, 0.78, false, 0}},
                false, 0.22, false, 711);
    {
        double lRCz = 0.0;
        addSealedShedRoof(mb, -3.55, 5.20, -0.8, 3.0, 8.6, 0.26, 0.26, 0.26, 0.26, 7.0, false, 712, lRCz);
    }

    addShackBox(mb, 3.55, 0.0, -0.4, 3.0, 8.2, 4.8,
                {}, {},
                {{-1.8, 1.48, 1.08, 0.78, false, 0}, {0.8, 0.96, 0.90, 1.88, true, 1, "bldg_tin_teal"}, {2.8, 1.48, 0.95, 0.76, false, 2},
                 {-0.6, 3.55, 1.12, 0.76, false, 0}, {1.9, 3.55, 0.96, 0.76, false, 1}},
                {}, false, 0.26, false, 713);
    {
        double rRCz = 0.0;
        addSealedShedRoof(mb, 3.55, 4.80, -0.4, 3.0, 8.2, 0.26, 0.26, 0.26, 0.26, -8.0, false, 714, rRCz);
    }

    // Massive overhead flanged rusted-iron & olive industrial pipeline (terminates flush at inner alley walls x=+-2.05!)
    for (double py : {3.35, 4.05}) {
        const char* pm = (py < 3.6) ? "bldg_tin_rust" : "bldg_tin_olive";
        const double pr = (py < 3.6) ? 0.34 : 0.22;
        const double pz = (py < 3.6) ? -0.45 : -0.15;
        mb.pushTRS({0.0, py, pz}, {0, 0, kPi * 0.5});
        mb.addCylinder(pm, pr, pr, 4.10, 16, 0, 0, 0);
        for (double fx : {-1.98, -0.68, 0.68, 1.98}) {
            mb.addCylinder("bldg_tin_rust_dark", pr + 0.08, pr + 0.08, 0.11, 16, 0, fx, 0);
        }
        mb.pop();
    }
    // 90 deg L-drop standpipe down left alley wall w/ clean flanged elbow sphere joint
    mb.addCylinder("bldg_tin_rust", 0.34, 0.34, 3.35, 16, -1.62, 1.675, -0.45);
    mb.pushTranslate(-1.62, 3.35, -0.45);
    mb.addGeodesicDome("bldg_tin_rust", 0.35, 2);
    mb.pop();
    mb.addCylinder("bldg_tin_rust_dark", 0.42, 0.42, 0.12, 16, -1.62, 2.98, -0.45);
    mb.addCylinder("bldg_tin_rust_dark", 0.42, 0.42, 0.12, 16, -1.62, 1.45, -0.45);
    // Bold yellow Z4 stencil sign hung right off the pipeline!
    mb.addBoxI("bldg_wayfind_yellow", 1.15, 0.78, 0.06, 0.15, 3.35, -0.02);
    addShackText3D(mb, "bldg_matte_black", "Z4", 0.15, 3.35, 0.025, 0.52, 0.020);

    // Teal & rust corrugated lean-to awnings lining both sides of the alley
    mb.pushTRS({-1.52, 2.38, 1.85}, {0, 0, -0.34});
    mb.pushTRS({0, 0, 0}, {-kPi * 0.5, 0, 0});
    addCorrugatedSheet(mb, "bldg_tin_teal", 1.18, 2.85, false, false, 0.14, 0.026, 0, 0.014, 718);
    mb.pop(); mb.pop();
    mb.pushTRS({1.52, 2.42, -1.65}, {0, 0, 0.36});
    mb.pushTRS({0, 0, 0}, {-kPi * 0.5, 0, 0});
    addCorrugatedSheet(mb, "bldg_tin_sienna", 1.22, 3.15, false, false, 0.14, 0.026, 0, 0.014, 719);
    mb.pop(); mb.pop();

    // XPBD-simulated bright white/cream 24x18 overhead shade canopy + 2 flapping vertical alley banners!
    {
        ClothWorld cw;
        ClothPatch cp;
        cp.initGrid(24, 18, {-1.98, 4.35, 1.05}, {1.98, 4.25, 1.05},
                            {-1.98, 4.25, 3.35}, {1.98, 4.32, 3.35}, 0.95, 0.36, 0.13);
        cp.pin(0, 0); cp.pin(8, 0); cp.pin(16, 0); cp.pin(23, 0);
        cp.pin(0, 17); cp.pin(8, 17); cp.pin(16, 17); cp.pin(23, 17);
        cp.perturb(0.024, 725);
        cp.simulate(cw, {0.4, 0.3, 1.5}, 62, 5, 1.0 / 60.0, 0.96, 0.03);
        cp.applyCrinkle(0.016, 9.5, 726);
        cp.emitTo(mb, "bldg_tarp_white");
    }
    addSimClothesItem(mb, "bldg_tarp_red",  {-1.85, 4.15, 0.55}, {-1.15, 4.15, 0.55}, 1.45, false, {1.1, 0, 1.8}, 727);
    addSimClothesItem(mb, "bldg_tarp_blue", { 1.15, 3.95, 2.15}, { 1.85, 3.95, 2.15}, 1.38, false, {-0.8, 0, 2.0}, 728);

    // Timber scaffolding frame hugging right alley wall (z in [0.45, 3.25], strictly clear of sienna awning z <= -0.08!)
    for (double sz : {0.45, 1.85, 3.25}) {
        addBeam(mb, "bldg_wood_drift", {1.52, 0.0, sz}, {1.52, 3.85, sz}, 0.075, 0.075);
        addBeam(mb, "bldg_wood_drift", {1.52, 2.45, sz}, {2.04, 2.45, sz}, 0.065, 0.065);
    }
    addBeam(mb, "bldg_wood_sun", {1.76, 2.52, 0.35}, {1.76, 2.52, 3.35}, 0.42, 0.045);
    addBeam(mb, "bldg_wood_drift", {1.52, 0.80, 0.45}, {1.52, 2.45, 1.85}, 0.048, 0.048);

    // Clustered drums strictly clear of right timber scaffold (z in [0.45, 3.25]) + hanging cables
    addOilDrum(mb, "bldg_tarp_blue",   -1.42, 0.0,  2.45);
    addOilDrum(mb, "bldg_tin_rust",     1.42, 0.0, -0.55);
    addOilDrum(mb, "bldg_iso_mustard",  1.32, 0.0, -1.25);
    addWoodenPallet(mb, -1.25, 0.0, -2.55, 0, 0.22);
    addCatenaryWire(mb, "bldg_matte_black", {-2.05, 4.95, 3.55}, {2.05, 4.65, -2.85}, 0.55, 0.012, 12);
    addCatenaryWire(mb, "bldg_matte_black", {-2.05, 4.65, -2.95}, {2.05, 4.75, 2.95}, 0.48, 0.012, 12);
    return mb;
}

// ============================================================================
// 12. shack_components_kit — ScrapBasin Presets, Hero AC & Modular Kit Plaza!
// ============================================================================
inline MeshBuilder buildComponentsKit() {
    MeshBuilder mb;
    addGroundPad(mb, 19.6, 11.0, "bldg_sand_hardpan", 14, 1212);

    // 1. Elevated WATER tower (left) — rusted cylinder, teal conical cap, X-braced 4-leg trestle + standoff plaque!
    addWaterTank(mb, "bldg_tin_rust", "bldg_iso_teal", -6.4, 0.0, -1.4, 1.15, 2.15, 3.35, true);
    mb.addBoxI("bldg_matte_black", 1.98, 0.56, 0.07, -6.4, 4.55, -0.10);
    for (double sx : {-0.72, 0.72}) addBeam(mb, "bldg_tin_rust_dark", {-6.4 + sx, 4.55, -0.12}, {-6.4 + sx, 4.55, -0.50}, 0.045, 0.045);
    addShackText3D(mb, "bldg_sign_white", "WATER", -6.4, 4.55, -0.04, 0.34, 0.020);

    // 2. PARTS shop kiosk (center-left) — 360-deg sealed shed roof, flush striped awning, counter, mounted PARTS sign & dish!
    {
        const double ox = -1.6, oz = -1.4;
        addShackBox(mb, ox, 0.0, oz, 3.6, 2.6, 2.45,
                    {{-0.55, 1.48, 1.85, 0.86, false, 0}, {1.05, 0.96, 0.88, 1.88, true, 1, "bldg_iso_cyan"}},
                    {}, {{0.0, 1.42, 0.78, 0.72, false, 1}}, {{0.0, 1.42, 0.78, 0.72, false, 0}},
                    true, 0.20, false, 1220);
        double kRCz = 0.0;
        const double kYMid = addSealedShedRoof(mb, ox, 2.45, oz, 3.6, 2.6, 0.30, 0.30, 0.45, 0.35, 10.0, false, 1221, kRCz);
        const double aPitch = 22.0, aRad = aPitch * kPi / 180.0;
        const double aRun = 1.02, aCz = oz + 1.32 + aRun * 0.5;
        const double aYMid = 2.18 - (aRun * 0.5) * std::tan(aRad);
        addShedRoof(mb, ox - 0.55, aYMid, aCz, 2.25, aRun / std::cos(aRad), aPitch, true, 1222);
        mb.addBoxI("bldg_wood_sun", 2.15, 0.08, 0.42, ox - 0.55, 1.02, oz + 1.48);
        const double sZ = oz + 1.24, sBaseY = shedRoofY(kYMid, kRCz, 10.0, sZ) + 0.06;
        mb.addBoxI("bldg_wayfind_yellow", 1.95, 0.52, 0.07, ox, sBaseY + 0.38, sZ);
        for (double sx : {-0.76, 0.76}) addBeam(mb, "bldg_tin_rust_dark", {ox + sx, sBaseY, sZ}, {ox + sx, sBaseY + 0.62, sZ}, 0.05, 0.05);
        addShackText3D(mb, "bldg_matte_black", "PARTS", ox, sBaseY + 0.38, sZ + 0.05, 0.34, 0.018);
        addSatelliteDish(mb, ox + 1.15, shedRoofY(kYMid, kRCz, 10.0, oz - 0.35) + 0.06, oz - 0.35, 0.35, 0.58, 0.44);
    }

    // 3. 2-Storey F-04 Cabin (right)
    {
        const double ox = 3.8, oz = -1.4;
        addStiltPlatform(mb, ox - 1.65, ox + 1.65, oz - 1.45, oz + 1.45, 0.48, flatZero, 3, 1230);
        addShackBox(mb, ox, 0.50, oz, 3.0, 2.6, 2.25,
                    {{-0.55, 0.96, 0.86, 1.88, true, 0}, {0.65, 1.38, 0.82, 0.70, false, 1}},
                    {}, {{0.0, 1.38, 0.78, 0.70, false, 0}}, {{0.0, 1.38, 0.78, 0.70, false, 0}},
                    false, 0.35, false, 1231);
        mb.addBoxI("bldg_wood_dark", 3.12, 0.10, 2.72, ox, 2.75, oz); // sealed mid-floor fascia band!
        addShackBox(mb, ox + 0.15, 2.80, oz, 2.7, 2.4, 2.05,
                    {{0.0, 1.15, 1.05, 0.72, false, 3}}, {}, {}, {}, true, 0.15, false, 1232);
        addGableRoof(mb, ox + 0.15, 4.85, oz, 2.70, 2.40, 20.0, false, true, 0.0, 1233);
        mb.addBoxI("bldg_sign_white", 0.92, 0.36, 0.05, ox + 0.15, 4.58, oz + 1.28);
        addShackText3D(mb, "bldg_matte_black", "F-04", ox + 0.15, 4.58, oz + 1.32, 0.22, 0.015);
    }

    // 4. Front display row (leaves PARTS kiosk 100% unobstructed in center!):
    //    Left: 2.15x Hero AIRTEMP 4800 AC condenser on pedestal
    mb.addBoxI("bldg_concrete_raw", 2.25, 0.48, 1.15, -5.8, 0.24, 2.85);
    addAirTempAC(mb, -5.8, 0.56, 2.85, 0.18, 2.15);

    //    5-item XPBD clothesline spanning cleanly behind AC between WATER tower & PARTS kiosk
    addClothesline(mb, {-5.35, 2.55, -0.55}, {-3.45, 2.48, -0.35}, 5, {0.5, 0, 1.2}, false, 1244);

    //    Center-right front (in open gap between PARTS & F-04): 3-color glossy 22x22 XPBD plastic tarp swatch rack
    addBeam(mb, "bldg_wood_dark", {-0.35, 0.0, 3.35}, {-0.35, 2.15, 3.35}, 0.08, 0.08);
    addBeam(mb, "bldg_wood_dark", { 2.75, 0.0, 3.35}, { 2.75, 2.15, 3.35}, 0.08, 0.08);
    addBeam(mb, "bldg_wood_dark", {-0.35, 2.12, 3.35}, { 2.75, 2.12, 3.35}, 0.07, 0.07);
    const char* swM[3] = {"bldg_tarp_slate", "bldg_tarp_lime", "bldg_tarp_purple"};
    for (int i = 0; i < 3; ++i) {
        const double sx = 0.20 + i * 1.00;
        ClothWorld cw;
        ClothPatch cp;
        cp.initGrid(22, 22, {sx - 0.44, 2.10, 3.38}, {sx + 0.44, 2.10, 3.38},
                            {sx - 0.48, 0.40, 3.46}, {sx + 0.48, 0.40, 3.46}, 0.95, 0.34, 0.11);
        cp.pinRowGathered(0, {sx - 0.42, 2.10, 3.38}, {sx + 0.42, 2.10, 3.38}, 0.72, 0.10, 3);
        cp.perturb(0.02, 1260 + i);
        cp.simulate(cw, {0.6, 0, 1.3}, 56, 5, 1.0 / 60.0, 0.96, 0.02);
        cp.applyCrinkle(0.015, 12.0, 1265 + i);
        cp.emitTo(mb, swM[i]);
    }

    //    Far right front (angled slightly inward): Modular 4-Style Window Sample Board!
    mb.pushTRS({5.85, 0.0, 3.15}, {0, -0.28, 0});
    mb.addBoxI("bldg_wood_drift", 5.8, 1.85, 0.16, 0, 0.92, 0);
    for (int i = 0; i < 4; ++i) {
        mb.pushTranslate(-2.05 + i * 1.36, 1.02, 0.11);
        addShackWindow(mb, 0.92, 0.72, i, 1250 + i);
        mb.pop();
    }
    mb.pop();
    return mb;
}

} // namespace frontier::shack

#pragma once
// Frontier C++20 Architectural Facade Library — All 12 Reference Styles (Images 6–17)
// Every facade emits via `BldgWriter`, which seamlessly writes either directly to a compact
// indexed `MeshBuilder` (completed/construction) OR into exact closed convex `SolidBlock`s
// (fractured/apocalypse) so every facade can be realistically boolean-sliced & shattered!

#include "bldg_fracture.hpp"

#include <cmath>
#include <string>
#include <vector>

namespace frontier::bldg {

enum class FacadeStyle : uint8_t {
    TerracottaFluted = 0,   // Img 6:  Concave cove-fluted terracotta piers & shadow gaps
    AmberStagger = 1,       // Img 7:  White stucco, staggered amber-ochre panels + warm uplights & brown spandrels
    LimestoneBronze = 2,    // Img 8:  Cream limestone grid & progressive-width anodized bronze shutters
    CurtainTerracotta = 3,  // Img 9:  Dark curtain-wall w/ angled ribbed terracotta fins & slate podium
    SawtoothTimber = 4,     // Img 10: Folded/sawtooth warm fluted timber piers & louvered corner screen
    CobaltChecker = 5,      // Img 11: Staggered cobalt/cornflower/sky/ice-blue panels & slatted roller blinds
    CharcoalCyan = 6,       // Img 12: Charcoal brick, cyan splayed reveals, open casements & 3D mural
    EmeraldCantilever = 7,  // Img 13: Stepped outward-splaying emerald piers, uplights & glass Juliet rails
    CopperOrigami = 8,      // Img 14: Staggered folded brushed rose-copper bays & ribbed panels
    LimestoneWave = 9,      // Img 15: Sinusoidally twisted & flaring pale sandstone vertical ribs
    WhiteDiamond = 10,      // Img 16: Reversing white diamond/hourglass precast piers & dark vent strips
    OrigamiWhite = 11,      // Img 17: Alternating pyramidal white origami frames, walnut louvers & travertine band
};

inline const char* facadeId(FacadeStyle s) {
    static constexpr const char* kIds[] = {
        "terracotta_fluted", "amber_stagger", "limestone_bronze", "curtain_terracotta",
        "sawtooth_timber", "cobalt_checker", "charcoal_cyan", "emerald_cantilever",
        "copper_origami", "limestone_wave", "white_diamond", "origami_white",
    };
    return kIds[static_cast<int>(s) % 12];
}

struct BldgWriter {
    MeshBuilder* direct = nullptr;      // non-null when emitting straight to mesh
    std::vector<SolidBlock>* solids = nullptr; // non-null when collecting fracture-ready convex solids
    std::vector<Mat4> stack{Mat4::identity()};
    bool fractureDetails = true;

    const Mat4& top() const { return stack.back(); }
    void push(const Mat4& m) { stack.push_back(stack.back() * m); }
    void pushTRS(const Vec3& t, const Vec3& e = {}, const Vec3& s = {1, 1, 1}) { push(Mat4::fromTRS(t, e, s)); }
    void pushT(double x, double y, double z) { push(Mat4::translation({x, y, z})); }
    void pop() { if (stack.size() > 1) stack.pop_back(); }

    void box(const std::string& mat, double w, double h, double d,
             double cx = 0, double cy = 0, double cz = 0,
             bool structural = false, bool hasRebar = false, RebarAxis rAx = RebarAxis::None,
             bool isGlass = false, const std::string& fracMat = "bldg_concrete_broken",
             const std::string& sideMat = "", int rebarCount = 4) {
        if (w < 1e-4 || h < 1e-4 || d < 1e-4) return;
        const Mat4 M = top() * Mat4::translation({cx, cy, cz});
        if (solids) {
            SolidBlock sb;
            sb.poly = ConvexPoly::fromBox(M, w, h, d, mat, sideMat);
            sb.fractureMat = fracMat;
            sb.isStructural = structural;
            sb.isGlass = isGlass;
            sb.hasRebar = hasRebar;
            sb.rebarAxis = rAx;
            sb.rebarCount = rebarCount;
            sb.density = isGlass ? 2500.0 : (structural ? 2400.0 : 1750.0);
            sb.finalize();
            solids->push_back(std::move(sb));
        } else if (direct) {
            direct->pushMatrix(M);
            direct->addBoxI(mat, w, h, d, 0, 0, 0);
            direct->pop();
        }
    }

    // General 8-corner hexahedron in local space: b0..b3 bottom (-Y), t0..t3 top (+Y),
    // ordered (x0,z0),(x1,z0),(x1,z1),(x0,z1) so +Z is outward facade front.
    void hex(const std::string& mat,
             const Vec3& b0, const Vec3& b1, const Vec3& b2, const Vec3& b3,
             const Vec3& t0, const Vec3& t1, const Vec3& t2, const Vec3& t3,
             const std::string& sideMat = "", const std::string& fracMat = "bldg_concrete_broken",
             bool structural = false) {
        const Mat4& M = top();
        if (solids) {
            SolidBlock sb;
            sb.poly = ConvexPoly::fromHex(
                M.transformPoint(b0), M.transformPoint(b1), M.transformPoint(b2), M.transformPoint(b3),
                M.transformPoint(t0), M.transformPoint(t1), M.transformPoint(t2), M.transformPoint(t3),
                mat, sideMat
            );
            sb.fractureMat = fracMat;
            sb.isStructural = structural;
            sb.density = 1850.0;
            sb.finalize();
            solids->push_back(std::move(sb));
        } else if (direct) {
            direct->pushMatrix(M);
            direct->addHexI(mat, b0, b1, b2, b3, t0, t1, t2, t3);
            direct->pop();
        }
    }

    // Fine mullion/louver bar (always emitted as thin box/solid if fracturing so nothing vanishes, or direct bar4)
    void trim(const std::string& mat, double w, double h, double d,
              double cx, double cy, double cz, bool isGlass = false) {
        if (solids && !fractureDetails) return;
        box(mat, w, h, d, cx, cy, cz, false, false, RebarAxis::None, isGlass, "bldg_frame_dark");
    }
};

// Reusable recessed aluminum-framed window unit centered at (cx, cy, zPlane), facing +Z.
inline void emitWindowUnit(BldgWriter& w, double cx, double cy, double zPlane,
                           double ww, double wh, const std::string& glassMat,
                           bool asymmetricSplit = true, bool transom = false,
                           bool openCasement = false, const std::string& frameMat = "bldg_frame_dark",
                           bool sheerBacking = false) {
    const double ft = 0.068;
    const double fd = 0.14;
    // Outer frame rails
    w.trim(frameMat, ww, ft, fd, cx, cy + wh * 0.5 - ft * 0.5, zPlane);
    w.trim(frameMat, ww, ft, fd, cx, cy - wh * 0.5 + ft * 0.5, zPlane);
    w.trim(frameMat, ft, wh, fd, cx - ww * 0.5 + ft * 0.5, cy, zPlane);
    w.trim(frameMat, ft, wh, fd, cx + ww * 0.5 - ft * 0.5, cy, zPlane);
    // Vertical mullion
    const double splitX = asymmetricSplit ? (cx + ww * 0.18) : cx;
    if (ww > 0.72) w.trim(frameMat, ft * 0.85, wh - ft, fd * 0.9, splitX, cy, zPlane);
    // Horizontal transom
    if (transom && wh > 1.4) {
        const double ty = cy - wh * 0.22;
        w.trim(frameMat, ww - ft, ft * 0.8, fd * 0.85, cx, ty, zPlane);
    }
    // Primary glazing pane
    w.trim(glassMat, ww - ft * 1.4, wh - ft * 1.4, 0.032, cx, cy, zPlane - 0.015, true);
    if (sheerBacking && !w.solids) {
        w.trim("bldg_curtain_sheer", (ww - ft * 1.8) * 0.52, wh - ft * 1.8, 0.018,
               cx - ww * 0.12, cy, zPlane - 0.14, true);
    }
    // Optional cracked-open 3D casement sash (Img 12!)
    if (openCasement && ww > 0.85 && !w.solids) {
        const double sw = std::min(0.56, ww * 0.34);
        w.pushTRS({cx - ww * 0.5 + ft, cy, zPlane + 0.04}, {0, 0.88, 0});
        w.trim(frameMat, sw, ft * 0.8, 0.06, sw * 0.5, wh * 0.44, 0);
        w.trim(frameMat, sw, ft * 0.8, 0.06, sw * 0.5, -wh * 0.44, 0);
        w.trim(frameMat, ft * 0.8, wh * 0.92, 0.06, sw, 0, 0);
        w.trim(glassMat, sw - 0.06, wh * 0.84, 0.025, sw * 0.5, 0, 0, true);
        w.pop();
    }
}

// Emits ONE single facade bay in local space:
//   x in [-bw/2, +bw/2], y in [0, fh], z = 0 is outer structural slab line (+Z faces outward).
inline void emitFacadeBay(BldgWriter& w, FacadeStyle style,
                          int bayIdx, int totalBays, int floorIdx, int totalFloors,
                          double bw, double fh, double slabT, bool detailed, uint64_t seed) {
    const bool oddF = (floorIdx % 2) != 0;
    const bool oddB = (bayIdx % 2) != 0;
    const uint64_t h = hash3(bayIdx, floorIdx, static_cast<int>(style), seed);
    const double u01 = static_cast<double>(h & 0xFFFF) / 65535.0;
    const std::string gCool = (u01 < 0.28) ? "bldg_glass_warm" : "bldg_glass_curtain";
    const double winH = fh - slabT;
    const double winY = winH * 0.5;
    (void)totalBays;

    switch (style) {
    // 1. Img 6 — Terracotta Fluted-Pier (warm salmon-terracotta w/ concave cove-fluted pilasters)
    case FacadeStyle::TerracottaFluted: {
        const double pw = bw * 0.16;
        const double gap = 0.035;
        // Stepped horizontal spandrel cornice band across top of bay
        w.box("bldg_terra_salmon", bw - gap, slabT + 0.18, 0.42, 0, fh - (slabT + 0.18) * 0.5, 0.16, false, false, RebarAxis::None, false, "bldg_terra_deep");
        w.box("bldg_terra_deep", bw - gap, 0.09, 0.48, 0, fh - 0.14, 0.19);
        // Bottom sill apron
        w.box("bldg_terra_salmon", bw - gap, 0.34, 0.28, 0, 0.17, 0.08);
        // Left & right concave cove-fluted pilaster piers (center spine + angled recessed cove flanks!)
        for (double s : {-1.0, 1.0}) {
            const double px = s * (bw * 0.5 - pw * 0.5);
            w.box("bldg_terra_salmon", pw * 0.72, fh - slabT - gap, 0.40, px, (fh - slabT) * 0.5, 0.15, false, false, RebarAxis::None, false, "bldg_terra_deep");
            // Angled concave inner flute cheek receding toward glass jamb
            const double ix0 = px - s * pw * 0.36;
            const double ix1 = px - s * pw * 0.96;
            const double y0 = 0.30, y1 = fh - slabT - 0.12;
            const double zBack = -0.18, zOut = 0.34, zIn = 0.06;
            if (s < 0) {
                w.hex("bldg_terra_deep", {ix0, y0, zBack}, {ix1, y0, zBack}, {ix1, y0, zIn}, {ix0, y0, zOut},
                                         {ix0, y1, zBack}, {ix1, y1, zBack}, {ix1, y1, zIn}, {ix0, y1, zOut});
            } else {
                w.hex("bldg_terra_deep", {ix1, y0, zBack}, {ix0, y0, zBack}, {ix0, y0, zOut}, {ix1, y0, zIn},
                                         {ix1, y1, zBack}, {ix0, y1, zBack}, {ix0, y1, zOut}, {ix1, y1, zIn});
            }
        }
        // Dark shadow-gap reveal transom & recessed tall window
        emitWindowUnit(w, 0, 0.34 + (winH - 0.46) * 0.5, -0.02, bw - pw * 1.9, winH - 0.46, gCool, true, false);
        break;
    }

    // 2. Img 7 — Staggered White & Amber-Ochre Stucco w/ warm uplights & brown spandrel aprons
    case FacadeStyle::AmberStagger: {
        const double dir = oddF ? 1.0 : -1.0;
        const double ww = bw * 0.38;
        const double aw = bw * 0.28; // ochre-amber accent panel
        const double wx = dir * (bw * 0.04);
        const double ax = wx - dir * (ww * 0.5 + aw * 0.5);
        const double apH = 0.62; // rich brown spandrel apron beneath window sill
        const double topBand = slabT + 0.14;
        // White stucco surround: top band + remaining side pier(s)
        w.box("bldg_stucco_white", bw, topBand, 0.32, 0, fh - topBand * 0.5, 0.14);
        const double rMin = std::min(wx - ww * 0.5, ax - aw * 0.5);
        const double rMax = std::max(wx + ww * 0.5, ax + aw * 0.5);
        const double leftW = (rMin - (-bw * 0.5));
        const double rightW = (bw * 0.5 - rMax);
        if (leftW > 0.04) w.box("bldg_stucco_white", leftW, fh - topBand, 0.32, -bw * 0.5 + leftW * 0.5, (fh - topBand) * 0.5, 0.14);
        if (rightW > 0.04) w.box("bldg_stucco_white", rightW, fh - topBand, 0.32, bw * 0.5 - rightW * 0.5, (fh - topBand) * 0.5, 0.14);
        // Subtle recessed horizontal drip score line
        w.trim("bldg_frame_alu", bw, 0.04, 0.06, 0, fh - 0.02, 0.31);
        // Recessed ochre-amber side panel + warm linear architectural uplight bar at its base!
        w.box("bldg_amber_ochre", aw, fh - topBand, 0.16, ax, (fh - topBand) * 0.5, 0.02);
        if (detailed) w.trim("bldg_light_uplight", aw * 0.78, 0.055, 0.06, ax, 0.04, 0.12);
        // Recessed chocolate-brown apron panel under window + projecting galvanized drip sill
        w.box("bldg_spandrel_brown", ww, apH, 0.16, wx, apH * 0.5, 0.02);
        w.trim("bldg_frame_alu", ww + 0.04, 0.055, 0.22, wx, apH + 0.02, 0.14);
        // Deeply recessed asymmetric dual-pane window
        emitWindowUnit(w, wx, apH + (fh - topBand - apH) * 0.5, -0.04, ww, fh - topBand - apH, gCool, true, true);
        break;
    }

    // 3. Img 8 — Limestone & Bronze Progressive Sliding-Shutter
    case FacadeStyle::LimestoneBronze: {
        const double frac = clamp(static_cast<double>(floorIdx) / std::max(1, totalFloors - 1), 0.0, 1.0);
        const double gap = 0.032;
        const double topH = slabT + 0.16;
        const double ww = bw * 0.34;
        const double bronzeW = bw * lerp(0.08, 0.28, frac); // narrow at bottom -> wide on top floors!
        const double openW = ww + bronzeW;
        const double ox = 0.0;
        const double sideW = (bw - openW) * 0.5;
        // Pale cream limestone precast cladding panels with sharp reveal lines
        w.box("bldg_limestone_cream", bw - gap, topH - gap * 0.5, 0.30, 0, fh - topH * 0.5, 0.12);
        w.box("bldg_limestone_cream", sideW - gap * 0.5, fh - topH, 0.30, -bw * 0.5 + sideW * 0.5, (fh - topH) * 0.5, 0.12);
        w.box("bldg_limestone_cream", sideW - gap * 0.5, fh - topH, 0.30,  bw * 0.5 - sideW * 0.5, (fh - topH) * 0.5, 0.12);
        // Dark anodized bronze transom header inside recess
        w.box("bldg_bronze_dark", openW, 0.18, 0.22, ox, fh - topH - 0.09, 0.02);
        // Sliding bronze anodized shutter panel beside tall recessed window
        const double bx = ox + openW * 0.5 - bronzeW * 0.5;
        w.box("bldg_bronze_anodized", bronzeW - 0.02, fh - topH - 0.18, 0.14, bx, (fh - topH - 0.18) * 0.5, 0.01);
        const double wx = ox - openW * 0.5 + ww * 0.5;
        emitWindowUnit(w, wx, (fh - topH - 0.18) * 0.5, -0.05, ww, fh - topH - 0.18, gCool, false, true, false, "bldg_bronze_dark");
        break;
    }

    // 4. Img 9 — Angled Terracotta Fin Curtain-Wall (sleek dark grid + warm edge-lit ribbed fins)
    case FacadeStyle::CurtainTerracotta: {
        // Horizontal dark-bronze curtain-wall spandrel transom
        w.box("bldg_frame_dark", bw, slabT + 0.06, 0.24, 0, fh - (slabT + 0.06) * 0.5, 0.04);
        // Projecting angled/curved ribbed terracotta fin occupying left 34% of every bay!
        const double finW = bw * 0.34;
        const double fx0 = -bw * 0.5;
        const double fx1 = fx0 + finW;
        const double y0 = 0.0, y1 = fh - slabT;
        // Wedge profile sweeping from z=0.46 (left leading edge) smoothly back to z=0.04 (right edge)
        w.hex("bldg_terra_fin",
              {fx0, y0, -0.08}, {fx1, y0, -0.08}, {fx1, y0, 0.06}, {fx0, y0, 0.48},
              {fx0, y1, -0.08}, {fx1, y1, -0.08}, {fx1, y1, 0.06}, {fx0, y1, 0.48},
              "bldg_terra_deep", "bldg_terra_deep");
        // Glowing warm linear wash highlight along leading edge (matches evening/twilight Img 9!)
        w.trim("bldg_terra_fin_lit", 0.08, y1 - 0.04, 0.14, fx0 + 0.04, y1 * 0.5, 0.44);
        // Subtle horizontal rib creases on terracotta fin (when detailed)
        if (detailed && !w.solids) {
            for (int r = 1; r <= 4; ++r) {
                const double ry = (static_cast<double>(r) / 5.0) * y1;
                w.trim("bldg_terra_deep", finW * 0.94, 0.025, 0.18, (fx0 + fx1) * 0.5, ry, 0.26);
            }
        }
        // Tall dark-framed blue-grey curtain-wall glazing filling remaining 66%
        const double gx = fx1 + (bw - finW) * 0.5;
        emitWindowUnit(w, gx, y1 * 0.5, -0.02, bw - finW, y1, gCool, false, true);
        break;
    }

    // 5. Img 10 — Sawtooth Brise-Soleil Pavilion (folded warm fluted timber baffles + downlights)
    case FacadeStyle::SawtoothTimber: {
        // Thin dark metal projecting floor-slab cornice
        w.box("bldg_wall_charcoal", bw, 0.18, 0.58, 0, fh - 0.09, 0.26);
        const double hB = fh - 0.18;
        // Left corner bay gets the signature horizontal louvered timber screen (Img 10 left!)
        if (bayIdx == 0 && detailed && !w.solids) {
            w.box("bldg_wall_charcoal", bw, hB, 0.18, 0, hB * 0.5, -0.06);
            const int nLouv = 11;
            for (int l = 0; l < nLouv; ++l) {
                const double ly = (static_cast<double>(l) + 0.5) / nLouv * hB;
                w.trim((l % 2 == 0) ? "bldg_timber_warm" : "bldg_timber_rib", bw - 0.06, 0.075, 0.26, 0, ly, 0.34);
            }
            w.trim("bldg_frame_dark", 0.07, hB, 0.32, -bw * 0.5 + 0.035, hB * 0.5, 0.34);
            w.trim("bldg_frame_dark", 0.07, hB, 0.32,  bw * 0.5 - 0.035, hB * 0.5, 0.34);
            break;
        }
        // Alternating angled/folded warm timber baffle pier protruding outward like a sawtooth!
        const double pw = bw * 0.44;
        const double px0 = -bw * 0.5;
        const double px1 = px0 + pw;
        w.hex("bldg_timber_warm",
              {px0, 0, -0.14}, {px1, 0, -0.14}, {px1, 0, 0.08}, {px0, 0, 0.62},
              {px0, hB, -0.14}, {px1, hB, -0.14}, {px1, hB, 0.08}, {px0, hB, 0.62},
              "bldg_timber_rib", "bldg_timber_rib");
        // Warm recessed soffit downlight strip grazing top of sawtooth baffle
        if (detailed) w.trim("bldg_light_uplight", pw * 0.72, 0.045, 0.08, px0 + pw * 0.38, hB - 0.03, 0.44);
        // Dark charcoal recessed back wall + tall window in right 56%
        const double wx = px1 + (bw - pw) * 0.5;
        w.box("bldg_wall_charcoal", bw - pw, hB, 0.14, wx, hB * 0.5, -0.22);
        emitWindowUnit(w, wx, hB * 0.48, -0.12, (bw - pw) * 0.86, hB * 0.90, gCool, true, false);
        break;
    }

    // 6. Img 11 — Cobalt & Sky-Blue Checker-Panel w/ roller-shutter boxes & slatted blinds
    case FacadeStyle::CobaltChecker: {
        static constexpr const char* kBlues[4] = {
            "bldg_blue_cobalt", "bldg_blue_cornflower", "bldg_blue_sky", "bldg_blue_ice"
        };
        const std::string cL = kBlues[(bayIdx * 3 + floorIdx) % 4];
        const std::string cR = kBlues[(bayIdx * 3 + floorIdx + 2) % 4];
        // Crisp dark horizontal drip line separating stories
        w.trim("bldg_frame_dark", bw, 0.08, 0.34, 0, fh - 0.04, 0.14);
        const double hP = fh - 0.08;
        const double ww = bw * 0.28;
        const double wx = (oddF ? 0.16 : -0.16) * bw;
        const double lw = (wx - ww * 0.5) - (-bw * 0.5);
        const double rw = (bw * 0.5) - (wx + ww * 0.5);
        if (lw > 0.04) w.box(cL, lw, hP, 0.28, -bw * 0.5 + lw * 0.5, hP * 0.5, 0.10);
        if (rw > 0.04) w.box(cR, rw, hP, 0.28,  bw * 0.5 - rw * 0.5, hP * 0.5, 0.10);
        // Dark charcoal roller-shutter box above narrow deeply recessed vertical window
        const double boxH = 0.48;
        w.box("bldg_frame_dark", ww, boxH, 0.24, wx, hP - boxH * 0.5, 0.06);
        const double wh = hP - boxH;
        emitWindowUnit(w, wx, wh * 0.5, -0.06, ww, wh, gCool, false, false);
        // Slatted horizontal aluminum venetian blind pulled down to varied height!
        const double blindFrac = (u01 < 0.22) ? 0.12 : lerp(0.55, 0.92, u01);
        const double bh = wh * blindFrac;
        w.trim("bldg_blind_alu", ww - 0.14, bh, 0.035, wx, wh - bh * 0.5, 0.01);
        if (detailed && !w.solids && bh > 0.4) {
            const int slats = std::min(7, std::max(2, static_cast<int>(bh * 4.0)));
            for (int s = 1; s < slats; ++s) {
                const double sy = wh - (static_cast<double>(s) / slats) * bh;
                w.trim("bldg_frame_dark", ww - 0.15, 0.02, 0.042, wx, sy, 0.015);
            }
        }
        break;
    }

    // 7. Img 12 — Charcoal Brick & Bright-Cyan Splayed Chamfer Reveals + open casements
    case FacadeStyle::CharcoalCyan: {
        const double ww = bw * (oddB ? 0.54 : 0.36);
        const double wx = (oddF ? 0.06 : -0.06) * bw;
        const double apBot = 0.36, apTop = slabT + 0.14;
        const double lw = (wx - ww * 0.5) - (-bw * 0.5);
        const double rw = (bw * 0.5) - (wx + ww * 0.5);
        // Dark charcoal-graphite brickwork surround
        w.box("bldg_charcoal_brick", bw, apTop, 0.34, 0, fh - apTop * 0.5, 0.14);
        w.box("bldg_charcoal_brick", bw, apBot, 0.34, 0, apBot * 0.5, 0.14);
        if (lw > 0.04) w.box("bldg_charcoal_brick", lw, fh - apTop - apBot, 0.34, -bw * 0.5 + lw * 0.5, apBot + (fh - apTop - apBot) * 0.5, 0.14);
        if (rw > 0.04) w.box("bldg_charcoal_brick", rw, fh - apTop - apBot, 0.34,  bw * 0.5 - rw * 0.5, apBot + (fh - apTop - apBot) * 0.5, 0.14);
        // Dark metal angled sill & header flashing
        w.trim("bldg_charcoal_band", ww, 0.08, 0.38, wx, apBot, 0.16);
        w.trim("bldg_charcoal_band", ww, 0.08, 0.38, wx, fh - apTop, 0.16);
        // Subtle crisp mortar-course accent bands across charcoal brick
        if (detailed && !w.solids) {
            w.trim("bldg_charcoal_band", bw, 0.03, 0.02, 0, fh * 0.5, 0.315);
            w.trim("bldg_charcoal_band", bw, 0.03, 0.02, 0, fh - 0.02, 0.315);
        }
        // Signature bright-turquoise/cyan angled beveled window jamb reveal fins!
        const double jy0 = apBot + 0.04, jy1 = fh - apTop - 0.04;
        const double revW = 0.22;
        const double xL = wx - ww * 0.5, xR = wx + ww * 0.5;
        w.hex("bldg_cyan_reveal",
              {xL, jy0, -0.04}, {xL + revW, jy0, -0.04}, {xL + revW, jy0, -0.01}, {xL, jy0, 0.31},
              {xL, jy1, -0.04}, {xL + revW, jy1, -0.04}, {xL + revW, jy1, -0.01}, {xL, jy1, 0.31});
        w.hex("bldg_cyan_reveal",
              {xR - revW, jy0, -0.04}, {xR, jy0, -0.04}, {xR, jy0, 0.31}, {xR - revW, jy0, -0.01},
              {xR - revW, jy1, -0.04}, {xR, jy1, -0.04}, {xR, jy1, 0.31}, {xR - revW, jy1, -0.01});
        emitWindowUnit(w, wx, (jy0 + jy1) * 0.5, -0.05, ww - revW * 1.6, jy1 - jy0, gCool, true, true, (u01 > 0.72));
        break;
    }

    // 8. Img 13 — Sculpted Emerald-Green Cantilevered Splaying Piers + glass Juliet balconies
    case FacadeStyle::EmeraldCantilever: {
        const double stepShift = oddF ? (bw * 0.24) : 0.0;
        const double pw = bw * 0.36;
        // Horizontal dark spandrel beam + emerald deep slab edge
        w.box("bldg_emerald_deep", bw, slabT + 0.14, 0.38, 0, fh - (slabT + 0.14) * 0.5, 0.14);
        // Sculpted outward-splaying emerald pier (narrower at bottom, flaring outward & forward at top!)
        const double px = -bw * 0.5 + pw * 0.5 + stepShift;
        const double zBot = 0.22, zTop = 0.58;
        const double x0b = px - pw * 0.48, x1b = px + pw * 0.48;
        const double x0t = px - pw * 0.52, x1t = px + pw * 0.52;
        w.hex("bldg_emerald_panel",
              {x0b, 0, -0.06}, {x1b, 0, -0.06}, {x1b, 0, zBot}, {x0b, 0, zBot},
              {x0t, fh, -0.06}, {x1t, fh, -0.06}, {x1t, fh, zTop}, {x0t, fh, zTop},
              "bldg_emerald_deep", "bldg_emerald_deep");
        // Warm recessed uplight dot washer right at the base step of every emerald pier!
        if (detailed) w.trim("bldg_light_uplight", 0.18, 0.06, 0.10, px, 0.05, zBot + 0.02);
        // Tall recessed window behind the remaining opening
        const double wx = oddF ? (-bw * 0.5 + (bw - pw) * 0.22) : (px + pw * 0.5 + (bw - pw) * 0.5);
        const double ww = bw - pw;
        emitWindowUnit(w, clamp(wx, -bw * 0.5 + ww * 0.5, bw * 0.5 - ww * 0.5), winY, -0.06, ww, winH,
                       (u01 < 0.55) ? "bldg_glass_warm" : gCool, true, false);
        // Frameless glass Juliet balustrade in front of window lower 34%
        w.trim("bldg_glass_balustrade", ww * 0.92, winH * 0.34, 0.028,
               clamp(wx, -bw * 0.5 + ww * 0.5, bw * 0.5 - ww * 0.5), winH * 0.17, 0.14, true);
        break;
    }

    // 9. Img 14 — Folded Copper Origami-Bay (running-bond staggered rose-copper + ribbed panels)
    case FacadeStyle::CopperOrigami: {
        const double shift = oddF ? (bw * 0.32) : 0.0;
        const double xL = -bw * 0.5;
        const double xR =  bw * 0.5;
        // Thin metallic slab hood edge projecting outward across bay top (angled deeper toward left!)
        const double zL = oddF ? 0.14 : 0.58;
        const double zR = oddF ? 0.58 : 0.14;
        w.hex("bldg_copper_shadow",
              {xL, fh - 0.18, -0.08}, {xR, fh - 0.18, -0.08}, {xR, fh - 0.18, zR}, {xL, fh - 0.18, zL},
              {xL, fh,        -0.08}, {xR, fh,        -0.08}, {xR, fh,        zR}, {xL, fh,        zL});
        const double hB = fh - 0.18;
        // Projecting brushed rose-copper beveled fin wedge on side
        const double finW = bw * 0.24;
        const double ribW = bw * 0.24;
        if (!oddF) {
            w.hex("bldg_copper_rose",
                  {xL, 0, -0.08}, {xL + finW, 0, -0.08}, {xL + finW, 0, 0.18}, {xL, 0, 0.42},
                  {xL, hB, -0.08}, {xL + finW, hB, -0.08}, {xL + finW, hB, 0.52}, {xL, hB, 0.58},
                  "bldg_copper_shadow");
            // Vertically corrugated/ribbed copper blind panel on right
            const double rx = xR - ribW * 0.5;
            w.box("bldg_copper_rib", ribW, hB, 0.16, rx, hB * 0.5, 0.06);
            if (detailed && !w.solids) {
                for (int r = 0; r < 4; ++r) {
                    const double ox = rx + lerp(-ribW * 0.36, ribW * 0.36, r / 3.0);
                    w.trim("bldg_copper_rose", 0.032, hB - 0.04, 0.05, ox, hB * 0.5, 0.15);
                }
            }
            emitWindowUnit(w, xL + finW + (bw - finW - ribW) * 0.5, hB * 0.5, -0.02, bw - finW - ribW, hB, gCool, true, true, false, "bldg_copper_shadow");
        } else {
            (void)shift;
            w.hex("bldg_copper_rose",
                  {xR - finW, 0, -0.08}, {xR, 0, -0.08}, {xR, 0, 0.42}, {xR - finW, 0, 0.18},
                  {xR - finW, hB, -0.08}, {xR, hB, -0.08}, {xR, hB, 0.58}, {xR - finW, hB, 0.52},
                  "bldg_copper_shadow");
            const double rx = xL + ribW * 0.5;
            w.box("bldg_copper_rib", ribW, hB, 0.16, rx, hB * 0.5, 0.06);
            if (detailed && !w.solids) {
                for (int r = 0; r < 4; ++r) {
                    const double ox = rx + lerp(-ribW * 0.36, ribW * 0.36, r / 3.0);
                    w.trim("bldg_copper_rose", 0.032, hB - 0.04, 0.05, ox, hB * 0.5, 0.15);
                }
            }
            emitWindowUnit(w, xL + ribW + (bw - finW - ribW) * 0.5, hB * 0.5, -0.02, bw - finW - ribW, hB, gCool, true, true, false, "bldg_copper_shadow");
        }
        break;
    }

    // 10. Img 15 — Flowing Twisted Limestone Rib (sinusoidally twisting vertical sandstone fins)
    case FacadeStyle::LimestoneWave: {
        // Split each wide bay into 2 slender flowing rib+slot modules for crisp Img 15 rhythm!
        const int sub = 2;
        const double sw = bw / sub;
        for (int k = 0; k < sub; ++k) {
            const double sx = -bw * 0.5 + (k + 0.5) * sw;
            const double phase = (bayIdx * sub + k) * 0.55;
            const double yBot = floorIdx * fh;
            auto waveZ = [&](double y) { return 0.34 + 0.24 * std::sin(y * 0.52 + phase); };
            auto waveW = [&](double y) { return sw * (0.28 + 0.16 * std::cos(y * 0.52 + phase)); };
            // 2 vertical loft segments per floor for smooth flowing twist (1 segment when fracturing for speed)
            const int segs = w.solids ? 1 : 2;
            for (int s = 0; s < segs; ++s) {
                const double t0 = static_cast<double>(s) / segs;
                const double t1 = static_cast<double>(s + 1) / segs;
                const double ly0 = t0 * fh, ly1 = t1 * fh;
                const double zb = waveZ(yBot + ly0), zt = waveZ(yBot + ly1);
                const double wb = waveW(yBot + ly0), wt = waveW(yBot + ly1);
                const double rx = sx - sw * 0.5;
                w.hex("bldg_sandstone_warm",
                      {rx, ly0, -0.08}, {rx + sw * 0.42, ly0, -0.08}, {rx + wb, ly0, zb}, {rx, ly0, zb * 0.72},
                      {rx, ly1, -0.08}, {rx + sw * 0.42, ly1, -0.08}, {rx + wt, ly1, zt}, {rx, ly1, zt * 0.72},
                      "bldg_sandstone_shade");
            }
            // Delicate horizontal drip ledge between floors
            w.box("bldg_sandstone_shade", sw, 0.14, 0.42, sx, fh - 0.07, 0.16);
            // Tall slender reflective glass slot between ribs
            emitWindowUnit(w, sx + sw * 0.18, winY, -0.04, sw * 0.62, fh - 0.14, gCool, false, false);
        }
        break;
    }

    // 11. Img 16 — White Diamond-Twist Precast w/ dark vertical perforated vent strips
    case FacadeStyle::WhiteDiamond: {
        const double pw = bw * 0.42;
        const double px0 = -bw * 0.5;
        const double px1 = px0 + pw;
        // Reversing diagonal twist/fold every floor creates the iconic diamond hourglass!
        const bool flip = oddF;
        const double zBL = flip ? 0.56 : 0.10;
        const double zBR = flip ? 0.10 : 0.56;
        const double zTL = flip ? 0.10 : 0.56;
        const double zTR = flip ? 0.56 : 0.10;
        w.hex("bldg_precast_white",
              {px0, 0, -0.08}, {px1, 0, -0.08}, {px1, 0, zBR}, {px0, 0, zBL},
              {px0, fh, -0.08}, {px1, fh, -0.08}, {px1, fh, zTR}, {px0, fh, zTL},
              "bldg_precast_shade");
        // Angled precast horizontal spandrel ledge
        w.box("bldg_precast_shade", bw - pw, slabT, 0.34, px1 + (bw - pw) * 0.5, fh - slabT * 0.5, 0.12);
        // Dark vertical perforated ventilation screen strip beside window (Img 16!)
        const double vw = (bw - pw) * 0.22;
        const double vx = px1 + vw * 0.5;
        w.box("bldg_perf_dark", vw, winH, 0.10, vx, winY, -0.01);
        emitWindowUnit(w, vx + vw * 0.5 + (bw - pw - vw) * 0.5, winY, -0.04, bw - pw - vw, winH, gCool, false, true);
        break;
    }

    // 12. Img 17 — Faceted Origami-White Pyramidal Frames + dark walnut horizontal louvers
    case FacadeStyle::OrigamiWhite: {
        const double xL = -bw * 0.5, xR = bw * 0.5;
        const double fw = bw * 0.22; // chamfered origami jamb depth
        const double fhT = 0.36;
        // Asymmetric diagonal peaks reversing each floor (creates crisp bright/shaded triangles!)
        const double zTL = oddF ? 0.16 : 0.62;
        const double zTR = oddF ? 0.62 : 0.16;
        const double zBL = oddF ? 0.62 : 0.16;
        const double zBR = oddF ? 0.16 : 0.62;
        // Top beveled origami frame beam
        w.hex("bldg_origami_white",
              {xL, fh - fhT, -0.08}, {xR, fh - fhT, -0.08}, {xR - fw * 0.5, fh - fhT, 0.04}, {xL + fw * 0.5, fh - fhT, 0.04},
              {xL, fh,       -0.08}, {xR, fh,       -0.08}, {xR,            fh,       zTR},  {xL,            fh,       zTL},
              "bldg_precast_shade");
        // Bottom beveled sill beam
        w.hex("bldg_origami_white",
              {xL, 0,   -0.08}, {xR, 0,   -0.08}, {xR,            0,   zBR},  {xL,            0,   zBL},
              {xL, 0.22,-0.08}, {xR, 0.22,-0.08}, {xR - fw * 0.5, 0.22, 0.04},{xL + fw * 0.5, 0.22, 0.04},
              "bldg_precast_shade");
        // Left & right chamfered vertical origami cheek fins
        w.hex("bldg_origami_white",
              {xL, 0, -0.08}, {xL + fw, 0.22, -0.08}, {xL + fw, 0.22, 0.04}, {xL, 0, zBL},
              {xL, fh,-0.08}, {xL + fw, fh - fhT, -0.08}, {xL + fw, fh - fhT, 0.04}, {xL, fh, zTL},
              "bldg_precast_shade");
        w.hex("bldg_origami_white",
              {xR - fw, 0.22, -0.08}, {xR, 0, -0.08}, {xR, 0, zBR}, {xR - fw, 0.22, 0.04},
              {xR - fw, fh - fhT, -0.08}, {xR, fh, -0.08}, {xR, fh, zTR}, {xR - fw, fh - fhT, 0.04},
              "bldg_precast_shade");
        // Dark warm-walnut slatted horizontal louver shutter panel on right 28% of window opening!
        const double openW = bw - fw * 2.0;
        const double openH = fh - fhT - 0.22;
        const double oy = 0.22 + openH * 0.5;
        const double lw = openW * 0.28;
        const double lx = xR - fw - lw * 0.5;
        w.box("bldg_walnut_louver", lw, openH, 0.12, lx, oy, -0.02);
        if (detailed && !w.solids) {
            for (int r = 1; r <= 7; ++r) {
                const double ry = 0.22 + (static_cast<double>(r) / 8.0) * openH;
                w.trim("bldg_frame_dark", lw - 0.04, 0.022, 0.14, lx, ry, -0.015);
            }
        }
        // Wide deeply recessed window w/ subtle sheer curtain backing
        const double ww = openW - lw;
        emitWindowUnit(w, xL + fw + ww * 0.5, oy, -0.04, ww, openH, gCool, true, false, false, "bldg_frame_dark", detailed);
        break;
    }
    }
}

// Primary podium / fascia material matching each facade's ground floor aesthetic
inline const char* podiumMaterialFor(FacadeStyle s) {
    switch (s) {
        case FacadeStyle::TerracottaFluted:  return "bldg_terra_deep";
        case FacadeStyle::AmberStagger:      return "bldg_stucco_white";
        case FacadeStyle::LimestoneBronze:   return "bldg_limestone_cream";
        case FacadeStyle::CurtainTerracotta: return "bldg_slate_podium";
        case FacadeStyle::SawtoothTimber:    return "bldg_wall_charcoal";
        case FacadeStyle::CobaltChecker:     return "bldg_concrete_light";
        case FacadeStyle::CharcoalCyan:      return "bldg_charcoal_band";
        case FacadeStyle::EmeraldCantilever: return "bldg_emerald_deep";
        case FacadeStyle::CopperOrigami:     return "bldg_copper_shadow";
        case FacadeStyle::LimestoneWave:     return "bldg_sandstone_shade";
        case FacadeStyle::WhiteDiamond:      return "bldg_precast_shade";
        case FacadeStyle::OrigamiWhite:      return "bldg_travertine";
    }
    return "bldg_concrete_dark";
}

} // namespace frontier::bldg

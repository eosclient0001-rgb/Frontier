#pragma once
// ============================================================================
// Frontier Building Engine v19 — Architectural Street Props Suite
//
// Pure procedural indexed PBR 3D geometry (0 bitmap textures), modeled from
// the 12 reference images:
//   1. Novelty / rounded sign suite + hollow 2-band cone + yellow hooded signal
//      (red heart / amber smiley / green 4-leaf clover)
//   2. Classic matte-black 3-aspect modular hooded LED traffic light
//   3. Deep sculpted cutaway tunnel visors w/ concentric 3D LED dot matrices
//   4. Deep forest-green directional fingerpost w/ sleeve collars & car icons
//   5. Municipal wayfinding suite: pale-oak-base map totem w/ yellow 'i' crown,
//      yellow-collar 4-blade fingerpost, & e-ink 7-segment transit arrival pole
//   6. Bus shelter Style A ("Wellington"): razor-thin matte-black cantilever,
//      clear rear/side glass, twin folded perch seats, dark route-map monolith
//   7. Bus shelter Style B ("Fort Washington"): louvered-roof anthracite portal,
//      warm cedar slatted bench, backlit white transit map & integrated bin
//   8. Bus shelter Style C ("Lesnaya"): sculptural curved Y-branch tree columns,
//      frosted skylight canopy, floating pale-oak bench w/ armrest loop,
//      freestanding illuminated MUPI map lightbox & suspended LED arrival box
//   9. Pole-mounted rectangular bus stop flag sign w/ twin bolted clamps & bus
//  10. Sleek flat-plate wrap-around 3-aspect traffic signal w/ silver pinstripes
//  11. Sleek flat-plate 4-aspect mast-arm traffic signal w/ frosted inactive lenses
//  12. Sculptural champagne-silver "Halo" trumpet ring-LED streetlamp
// ============================================================================

#include "comms_mesh.hpp"
#include "bldg_materials.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <string>
#include <utility>
#include <vector>

namespace frontier::bldg::props {

using frontier::comms::MeshBuilder;
using frontier::comms::Vec3;
using frontier::comms::kPi;
using frontier::comms::kTwoPi;

inline double clampd(double v, double lo, double hi) { return std::max(lo, std::min(hi, v)); }
inline double lerpd(double a, double b, double t) { return a + (b - a) * t; }

// Emit a quad whose outward normal faces toward `target` (in local coordinates)
inline void quadToward(MeshBuilder& mb, const std::string& mat,
                       Vec3 a, Vec3 b, Vec3 c, Vec3 d, Vec3 target) {
    const Vec3 ab{b.x - a.x, b.y - a.y, b.z - a.z};
    const Vec3 ac{c.x - a.x, c.y - a.y, c.z - a.z};
    const Vec3 n{ab.y * ac.z - ab.z * ac.y, ab.z * ac.x - ab.x * ac.z, ab.x * ac.y - ab.y * ac.x};
    const Vec3 to{target.x - a.x, target.y - a.y, target.z - a.z};
    if (n.x * to.x + n.y * to.y + n.z * to.z >= 0.0) mb.addQuad4(mat, a, b, c, d);
    else                                              mb.addQuad4(mat, a, d, c, b);
}

// Smooth revolved surface of revolution around +Y (outward normal points away from Y axis when flipInside == false)
inline void addLathe(MeshBuilder& mb, const std::string& mat,
                     const std::vector<std::pair<double, double>>& prof,
                     int segs, bool flipInside = false, double yBias = 0.0) {
    if (prof.size() < 2 || segs < 3) return;
    for (size_t j = 0; j + 1 < prof.size(); ++j) {
        const double r0 = prof[j].first, y0 = prof[j].second;
        const double r1 = prof[j + 1].first, y1 = prof[j + 1].second;
        if (std::abs(r1 - r0) < 1e-6 && std::abs(y1 - y0) < 1e-6) continue;
        // Outward normal direction in (r, y) for ascending y is (+dy, -dr)
        const double dr = r1 - r0, dy = y1 - y0;
        const double nr = (flipInside ? -1.0 : 1.0) * dy;
        const double ny = (flipInside ? -1.0 : 1.0) * (-dr) + yBias;
        for (int i = 0; i < segs; ++i) {
            const double a0 = kTwoPi * (static_cast<double>(i) / segs);
            const double a1 = kTwoPi * (static_cast<double>((i + 1) % segs) / segs);
            const double am = 0.5 * (a0 + a1);
            const Vec3 p00{std::cos(a0) * r0, y0, std::sin(a0) * r0};
            const Vec3 p10{std::cos(a1) * r0, y0, std::sin(a1) * r0};
            const Vec3 p11{std::cos(a1) * r1, y1, std::sin(a1) * r1};
            const Vec3 p01{std::cos(a0) * r1, y1, std::sin(a0) * r1};
            const Vec3 mid{(p00.x + p10.x + p11.x + p01.x) * 0.25,
                           (y0 + y1) * 0.5,
                           (p00.z + p10.z + p11.z + p01.z) * 0.25};
            const Vec3 tgt{mid.x + std::cos(am) * nr, mid.y + ny, mid.z + std::sin(am) * nr};
            quadToward(mb, mat, p00, p10, p11, p01, tgt);
        }
    }
}

// Annular horizontal disc lying in XZ plane at y, facing +Y (or -Y if faceDown)
inline void addDiscRingXZ(MeshBuilder& mb, const std::string& mat,
                          double rIn, double rOut, double y, int segs, bool faceDown = false) {
    const double dirY = faceDown ? -1.0 : 1.0;
    for (int i = 0; i < segs; ++i) {
        const double a0 = kTwoPi * (static_cast<double>(i) / segs);
        const double a1 = kTwoPi * (static_cast<double>((i + 1) % segs) / segs);
        const Vec3 i0{std::cos(a0) * rIn, y, std::sin(a0) * rIn};
        const Vec3 i1{std::cos(a1) * rIn, y, std::sin(a1) * rIn};
        const Vec3 o1{std::cos(a1) * rOut, y, std::sin(a1) * rOut};
        const Vec3 o0{std::cos(a0) * rOut, y, std::sin(a0) * rOut};
        quadToward(mb, mat, i0, o0, o1, i1, {0, y + dirY, 0});
    }
}

// Annular vertical ring lying in XY plane at z, facing +Z (or -Z)
inline void addDiscRingXY(MeshBuilder& mb, const std::string& mat,
                          double rIn, double rOut, double z, int segs, bool faceBack = false, double phaseRad = 0.0) {
    const double dirZ = faceBack ? -1.0 : 1.0;
    for (int i = 0; i < segs; ++i) {
        const double a0 = phaseRad + kTwoPi * (static_cast<double>(i) / segs);
        const double a1 = phaseRad + kTwoPi * (static_cast<double>((i + 1) % segs) / segs);
        const Vec3 i0{std::cos(a0) * rIn, std::sin(a0) * rIn, z};
        const Vec3 i1{std::cos(a1) * rIn, std::sin(a1) * rIn, z};
        const Vec3 o1{std::cos(a1) * rOut, std::sin(a1) * rOut, z};
        const Vec3 o0{std::cos(a0) * rOut, std::sin(a0) * rOut, z};
        quadToward(mb, mat, i0, o0, o1, i1, {0, 0, z + dirZ});
    }
}

// Filled vertical disc lying in XY plane at z, facing +Z (or -Z)
inline void addDiscXY(MeshBuilder& mb, const std::string& mat,
                      double r, double z, int segs, bool faceBack = false) {
    std::vector<Vec3> pts;
    pts.reserve(segs);
    for (int i = 0; i < segs; ++i) {
        const double a = (faceBack ? -kTwoPi : kTwoPi) * (static_cast<double>(i) / segs);
        pts.push_back({std::cos(a) * r, std::sin(a) * r, z});
    }
    mb.addPolyFan(mat, pts);
}

// Extrude any CCW 2D polygon in the XY plane along Z in [z0, z1]
inline void extrudePolyXY(MeshBuilder& mb, const std::string& matFront,
                          const std::string& matEdge, const std::string& matBack,
                          const std::vector<std::pair<double, double>>& pts,
                          double z0, double z1, bool emitFront = true, bool emitBack = true) {
    const size_t n = pts.size();
    if (n < 3) return;
    double cx = 0, cy = 0;
    for (const auto& p : pts) { cx += p.first; cy += p.second; }
    cx /= n; cy /= n;
    const double zm = 0.5 * (z0 + z1);
    if (emitFront) {
        std::vector<Vec3> f; f.reserve(n);
        for (const auto& p : pts) f.push_back({p.first, p.second, z1});
        mb.addPolyFan(matFront, f);
    }
    if (emitBack) {
        std::vector<Vec3> b; b.reserve(n);
        for (size_t i = n; i-- > 0;) b.push_back({pts[i].first, pts[i].second, z0});
        mb.addPolyFan(matBack, b);
    }
    if (z1 - z0 > 1e-6) {
        for (size_t i = 0; i < n; ++i) {
            const auto& a = pts[i];
            const auto& b = pts[(i + 1) % n];
            const double ex = b.first - a.first, ey = b.second - a.second;
            const double mx = 0.5 * (a.first + b.first), my = 0.5 * (a.second + b.second);
            // Outward normal for CCW polygon is (+ey, -ex)
            Vec3 tgt{mx + ey, my - ex, zm};
            if ((tgt.x - cx) * (mx - cx) + (tgt.y - cy) * (my - cy) < 0.0) {
                tgt = {mx - ey, my + ex, zm};
            }
            quadToward(mb, matEdge,
                       {a.first, a.second, z0}, {b.first, b.second, z0},
                       {b.first, b.second, z1}, {a.first, a.second, z1}, tgt);
        }
    }
}

inline std::vector<std::pair<double, double>> makeRoundedRect2D(double w, double h, double cr, int arcSegs = 3) {
    const double hw = w * 0.5, hh = h * 0.5;
    cr = clampd(cr, 0.0, std::min(hw, hh) - 1e-4);
    std::vector<std::pair<double, double>> out;
    if (cr < 1e-4) {
        return {{-hw, -hh}, {hw, -hh}, {hw, hh}, {-hw, hh}};
    }
    const double cx[4] = {hw - cr, hw - cr, -hw + cr, -hw + cr};
    const double cy[4] = {-hh + cr, hh - cr, hh - cr, -hh + cr};
    const double a0[4] = {-kPi * 0.5, 0.0, kPi * 0.5, kPi};
    for (int c = 0; c < 4; ++c) {
        for (int s = 0; s <= arcSegs; ++s) {
            const double a = a0[c] + (kPi * 0.5) * (static_cast<double>(s) / arcSegs);
            out.emplace_back(cx[c] + std::cos(a) * cr, cy[c] + std::sin(a) * cr);
        }
    }
    return out;
}

inline std::vector<std::pair<double, double>> makeRoundedTri2D(double side, double cr, int arcSegs = 3) {
    const double r = side / std::sqrt(3.0);
    const double ri = std::max(1e-4, r - cr * 2.0);
    // Vertices at 90°, 210°, 330° (pointing +Y)
    const double vx[3] = {0.0, -ri * std::cos(kPi / 6.0), ri * std::cos(kPi / 6.0)};
    const double vy[3] = {ri,  -ri * std::sin(kPi / 6.0), -ri * std::sin(kPi / 6.0)};
    const double sa[3] = {kPi / 6.0, kPi / 6.0 + kTwoPi / 3.0, kPi / 6.0 + 2.0 * kTwoPi / 3.0};
    std::vector<std::pair<double, double>> out;
    for (int c = 0; c < 3; ++c) {
        for (int s = 0; s <= arcSegs; ++s) {
            const double a = sa[c] + (kTwoPi / 3.0) * (static_cast<double>(s) / arcSegs);
            out.emplace_back(vx[c] + std::cos(a) * cr, vy[c] + std::sin(a) * cr);
        }
    }
    return out;
}

// Pentagon chevron directional blade centered vertically around y = 0, spanning x in [-hw, +hw]
inline std::vector<std::pair<double, double>> makeArrowBlade2D(double len, double h, double tipLen, bool pointRight) {
    const double hw = len * 0.5, hh = h * 0.5;
    tipLen = clampd(tipLen, 0.0, len * 0.45);
    if (pointRight) {
        return {{-hw, -hh}, {hw - tipLen, -hh}, {hw, 0.0}, {hw - tipLen, hh}, {-hw, hh}};
    }
    return {{-hw + tipLen, -hh}, {hw, -hh}, {hw, hh}, {-hw + tipLen, hh}, {-hw, 0.0}};
}

// True thin-walled sculpted elliptical-cutaway cylindrical traffic-light tunnel visor (projects toward +Z!)
// Centered around (0, 0, zBase), sweeping from -spanAng to +spanAng around 12 o'clock (+Y).
inline void addTunnelVisor(MeshBuilder& mb, const std::string& matOuter, const std::string& matInner,
                           double rOut, double zBase, double lenTop, double lenBot,
                           double thick = 0.011, int segs = 14) {
    const double rIn = std::max(0.01, rOut - thick);
    const double span = 2.15; // ~123 deg each side from +Y (open at bottom 6 o'clock!)
    auto proj = [&](double ang) -> double {
        const double u = clampd(std::abs(ang) / span, 0.0, 1.0);
        const double smooth = 0.5 * (1.0 + std::cos(u * kPi));
        return lenBot + (lenTop - lenBot) * std::pow(smooth, 0.85);
    };
    for (int i = 0; i < segs; ++i) {
        const double a0 = lerpd(-span, span, static_cast<double>(i) / segs);
        const double a1 = lerpd(-span, span, static_cast<double>(i + 1) / segs);
        const double am = 0.5 * (a0 + a1);
        const double l0 = proj(a0), l1 = proj(a1);
        const double s0 = std::sin(a0), c0 = std::cos(a0);
        const double s1 = std::sin(a1), c1 = std::cos(a1);
        const Vec3 ob0{s0 * rOut, c0 * rOut, zBase},       ob1{s1 * rOut, c1 * rOut, zBase};
        const Vec3 of0{s0 * rOut, c0 * rOut, zBase + l0},  of1{s1 * rOut, c1 * rOut, zBase + l1};
        const Vec3 ib0{s0 * rIn,  c0 * rIn,  zBase},       ib1{s1 * rIn,  c1 * rIn,  zBase};
        const Vec3 if0{s0 * rIn,  c0 * rIn,  zBase + l0},  if1{s1 * rIn,  c1 * rIn,  zBase + l1};
        const Vec3 outTgt{std::sin(am) * (rOut + 1.0), std::cos(am) * (rOut + 1.0), zBase + 0.5 * (l0 + l1)};
        const Vec3 inTgt{0.0, 0.0, zBase + 0.5 * (l0 + l1)};
        quadToward(mb, matOuter, ob0, ob1, of1, of0, outTgt);
        quadToward(mb, matInner, ib0, ib1, if1, if0, inTgt);
        // Front curved lip bezel strip
        quadToward(mb, matOuter, of0, of1, if1, if0, {std::sin(am) * rOut, std::cos(am) * rOut, zBase + l0 + 1.0});
        // Lower end-caps
        if (i == 0) {
            quadToward(mb, matOuter, ob0, of0, if0, ib0, {std::sin(a0 - 0.5), std::cos(a0 - 0.5), zBase + 0.5 * l0});
        }
        if (i == segs - 1) {
            quadToward(mb, matOuter, ob1, of1, if1, ib1, {std::sin(a1 + 0.5), std::cos(a1 + 0.5), zBase + 0.5 * l1});
        }
    }
}

// Recessed concentric 3D LED dot-matrix traffic-light lens (facing +Z, centered at (0, cy, zFace))
inline void addLedLensMatrix(MeshBuilder& mb, const std::string& matBg, const std::string& matLed,
                             const std::string& matBezel, double cy, double r, double zFace,
                             bool lit, bool dotMatrix = true) {
    mb.pushTranslate(0, cy, zFace);
    // Dark recessed circular housing cavity + crisp thin outer bezel ring
    addDiscRingXY(mb, matBezel, r * 0.90, r * 1.02, 0.008, 16);
    addDiscXY(mb, lit ? matBg : matLed, r * 0.91, 0.002, 16);
    if (dotMatrix && lit) {
        const double pip = r * 0.095;
        mb.addBoxI(matLed, pip, pip, 0.009, 0, 0, 0.007);
        const int counts[3] = {6, 12, 16};
        const double radii[3] = {r * 0.27, r * 0.52, r * 0.76};
        for (int ri = 0; ri < 3; ++ri) {
            for (int k = 0; k < counts[ri]; ++k) {
                const double a = kTwoPi * (static_cast<double>(k) / counts[ri]) + ri * 0.18;
                mb.addBoxI(matLed, pip, pip, 0.009, std::cos(a) * radii[ri], std::sin(a) * radii[ri], 0.007);
            }
        }
    } else if (dotMatrix) {
        // Subtle dim concentric LED rings when unlit (like reference image 3!)
        const double pip = r * 0.068;
        for (int k = 0; k < 10; ++k) {
            const double a = kTwoPi * (k / 10.0);
            mb.addBoxI("bldg_matte_black", pip, pip, 0.004, std::cos(a) * r * 0.58, std::sin(a) * r * 0.58, 0.005);
        }
    }
    mb.pop();
}

// Crisp extruded 3D heart polygon in XY (centered at 0,0, size ~2*s)
inline void addHeart3D(MeshBuilder& mb, const std::string& mat, double cx, double cy, double z, double s, double thick = 0.012) {
    mb.pushTranslate(cx, cy, z);
    // Twin circular top lobes + pointed lower triangle + center bridge
    const double lr = s * 0.48;
    const double lx = s * 0.42, ly = s * 0.22;
    mb.pushTranslate(-lx, ly, thick * 0.5);
    addDiscXY(mb, mat, lr, 0.0, 12);
    mb.pop();
    mb.pushTranslate( lx, ly, thick * 0.5);
    addDiscXY(mb, mat, lr, 0.0, 12);
    mb.pop();
    std::vector<Vec3> tri{
        {-s * 0.87, ly - lr * 0.25, thick * 0.5},
        {0.0, -s * 0.88, thick * 0.5},
        { s * 0.87, ly - lr * 0.25, thick * 0.5},
        {0.0, ly + lr * 0.10, thick * 0.5},
    };
    mb.addPolyFan(mat, tri);
    if (thick > 0.002) {
        mb.pushTranslate(-lx, ly, 0);
        mb.pushTRS({0, 0, 0}, {kPi * 0.5, 0, 0});
        mb.addCylinder(mat, lr, lr, thick, 10, 0, 0, 0);
        mb.pop(); mb.pop();
        mb.pushTranslate( lx, ly, 0);
        mb.pushTRS({0, 0, 0}, {kPi * 0.5, 0, 0});
        mb.addCylinder(mat, lr, lr, thick, 10, 0, 0, 0);
        mb.pop(); mb.pop();
    }
    mb.pop();
}

// Novelty LED icon glyphs for img 1's yellow-housing traffic signal (0=heart, 1=smiley, 2=4-leaf clover)
inline void addNoveltyLedGlyph(MeshBuilder& mb, int kind, double cy, double r, double zFace) {
    mb.pushTranslate(0, cy, zFace);
    addDiscRingXY(mb, "bldg_matte_black", r * 0.89, r * 1.02, 0.008, 16);
    addDiscXY(mb, "bldg_concrete_charred", r * 0.90, 0.002, 16);
    if (kind == 0) {
        addHeart3D(mb, "bldg_signal_red", 0, -r * 0.04, 0.009, r * 0.62, 0.006);
    } else if (kind == 1) {
        // Glowing amber smiley: outer ring + twin eyes + 7-dot curved smile!
        addDiscRingXY(mb, "bldg_signal_amber", r * 0.66, r * 0.78, 0.009, 16);
        mb.addBoxI("bldg_signal_amber", r * 0.14, r * 0.18, 0.008, -r * 0.25, r * 0.18, 0.009);
        mb.addBoxI("bldg_signal_amber", r * 0.14, r * 0.18, 0.008,  r * 0.25, r * 0.18, 0.009);
        for (int i = 0; i < 7; ++i) {
            const double a = lerpd(kPi * 1.18, kPi * 1.82, i / 6.0);
            mb.addBoxI("bldg_signal_amber", r * 0.11, r * 0.11, 0.008, std::cos(a) * r * 0.42, std::sin(a) * r * 0.36 + r * 0.02, 0.009);
        }
    } else {
        // Glowing green 4-leaf clover + slim curved stem!
        for (int k = 0; k < 4; ++k) {
            const double a = kPi * 0.25 + k * (kPi * 0.5);
            mb.pushTranslate(std::cos(a) * r * 0.32, std::sin(a) * r * 0.32 + r * 0.04, 0.009);
            addDiscXY(mb, "bldg_signal_green", r * 0.28, 0.0, 10);
            mb.pop();
        }
        mb.addBoxI("bldg_signal_green", r * 0.10, r * 0.38, 0.006, r * 0.03, -r * 0.46, 0.009);
    }
    mb.pop();
}

// Crisp pure-3D 7-segment LED digit (0..9) in XY plane facing +Z
inline void add7SegDigit(MeshBuilder& mb, const std::string& mat, int digit,
                         double cx, double cy, double z, double w, double h, double t) {
    // Bit order: a(top), b(tr), c(br), d(bot), e(bl), f(tl), g(mid)
    static constexpr uint8_t kMask[10] = {
        0b0111111, 0b0000110, 0b1011011, 0b1001111, 0b1100110,
        0b1101101, 0b1111101, 0b0000111, 0b1111111, 0b1101111
    };
    const uint8_t m = kMask[std::abs(digit) % 10];
    const double hw = w * 0.5, hh = h * 0.5, qh = h * 0.25;
    if (m & 1)  mb.addBoxI(mat, w - t * 0.6, t, t * 0.7, cx, cy + hh - t * 0.5, z);
    if (m & 2)  mb.addBoxI(mat, t, hh - t * 0.8, t * 0.7, cx + hw - t * 0.5, cy + qh, z);
    if (m & 4)  mb.addBoxI(mat, t, hh - t * 0.8, t * 0.7, cx + hw - t * 0.5, cy - qh, z);
    if (m & 8)  mb.addBoxI(mat, w - t * 0.6, t, t * 0.7, cx, cy - hh + t * 0.5, z);
    if (m & 16) mb.addBoxI(mat, t, hh - t * 0.8, t * 0.7, cx - hw + t * 0.5, cy - qh, z);
    if (m & 32) mb.addBoxI(mat, t, hh - t * 0.8, t * 0.7, cx - hw + t * 0.5, cy + qh, z);
    if (m & 64) mb.addBoxI(mat, w - t * 0.8, t, t * 0.7, cx, cy, z);
}

// Minimalist crisp 3D side-profile bus icon (XY plane, centered at (cx, cy, z), facing +Z or -Z)
inline void addBusIcon3D(MeshBuilder& mb, const std::string& matBody, const std::string& matCut,
                         double cx, double cy, double z, double w, double h, double zSign = 1.0) {
    const double d = 0.008;
    const double z1 = z + zSign * d * 0.5;
    mb.addBoxI(matBody, w, h * 0.74, d, cx, cy + h * 0.08, z);
    // 4 clean rectangular side windows
    for (int i = 0; i < 4; ++i) {
        const double wx = lerpd(cx - w * 0.34, cx + w * 0.34, i / 3.0);
        mb.addBoxI(matCut, w * 0.16, h * 0.28, d * 0.6, wx, cy + h * 0.20, z1);
    }
    // 2 crisp circular wheels
    for (double sx : {-0.28, 0.28}) {
        mb.pushTranslate(cx + sx * w, cy - h * 0.29, z + zSign * 0.002);
        addDiscXY(mb, matBody, h * 0.18, zSign * 0.004, 10, zSign < 0);
        addDiscXY(mb, matCut,  h * 0.09, zSign * 0.006, 8,  zSign < 0);
        mb.pop();
    }
}

// Minimalist crisp 3D side-profile car icon (XY plane, facing +Z or -Z)
inline void addCarIcon3D(MeshBuilder& mb, const std::string& matBody, const std::string& matCut,
                         double cx, double cy, double z, double w, double h, bool faceRight, double zSign = 1.0) {
    const double d = 0.006;
    const double dir = faceRight ? 1.0 : -1.0;
    mb.addBoxI(matBody, w, h * 0.42, d, cx, cy - h * 0.05, z);
    mb.addBoxI(matBody, w * 0.56, h * 0.38, d, cx - dir * w * 0.04, cy + h * 0.28, z);
    mb.addBoxI(matCut,  w * 0.42, h * 0.22, d * 0.6, cx - dir * w * 0.04, cy + h * 0.28, z + zSign * 0.003);
    for (double sx : {-0.29, 0.29}) {
        mb.pushTranslate(cx + sx * w, cy - h * 0.26, z);
        addDiscXY(mb, matBody, h * 0.17, zSign * 0.004, 8, zSign < 0);
        mb.pop();
    }
}

// Crisp small 3D arrow glyph pointing in direction (dx, dy) in XY plane (for wayfinding signs!)
inline void addArrowGlyph3D(MeshBuilder& mb, const std::string& mat,
                            double cx, double cy, double z, double s, double angRad) {
    mb.pushTRS({cx, cy, z}, {0, 0, angRad});
    mb.addBoxI(mat, s * 0.86, s * 0.18, 0.007, -s * 0.06, 0, 0);
    mb.pushTRS({s * 0.22, s * 0.14, 0}, {0, 0, -kPi * 0.25});
    mb.addBoxI(mat, s * 0.46, s * 0.17, 0.007, 0, 0, 0);
    mb.pop();
    mb.pushTRS({s * 0.22, -s * 0.14, 0}, {0, 0,  kPi * 0.25});
    mb.addBoxI(mat, s * 0.46, s * 0.17, 0.007, 0, 0, 0);
    mb.pop();
    mb.pop();
}

// Minimalist crisp 3D stroked capital letters (3x5 bitmap extruded into clean merged bars, 0 textures!)
inline void addBlockText3D(MeshBuilder& mb, const std::string& mat, const char* text,
                           double cx, double cy, double z, double charH, double depth = 0.008) {
    auto glyph = [](char ch) -> const char* {
        switch (ch) {
            case 'S': return "111" "100" "111" "001" "111";
            case 'T': return "111" "010" "010" "010" "010";
            case 'O': return "111" "101" "101" "101" "111";
            case 'P': return "111" "101" "111" "100" "100";
            case 'R': return "110" "101" "110" "101" "101";
            case 'I': return "111" "010" "010" "010" "111";
            case 'G': return "111" "100" "101" "101" "111";
            case 'H': return "101" "101" "111" "101" "101";
            case 'W': return "101" "101" "101" "111" "010";
            case 'A': return "010" "101" "111" "101" "101";
            case 'Y': return "101" "101" "010" "010" "010";
            case 'B': return "110" "101" "110" "101" "110";
            case 'U': return "101" "101" "101" "101" "111";
            default:  return "000" "000" "000" "000" "000";
        }
    };
    size_t len = 0;
    while (text[len]) ++len;
    if (len == 0) return;
    const double cell = charH / 5.0;
    const double adv = cell * 3.85;
    const double startX = cx - (len * adv - cell * 0.85) * 0.5 + cell * 0.5;
    const double topY = cy + charH * 0.5 - cell * 0.5;
    for (size_t i = 0; i < len; ++i) {
        const double ox = startX + i * adv;
        if (text[i] == 'W') {
            // Crisp 3-stroke true 'W' (two outer stems + two angled lower V diagonals!)
            mb.addBoxI(mat, cell * 0.85, charH, depth, ox + 0.0, cy, z);
            mb.addBoxI(mat, cell * 0.85, charH, depth, ox + cell * 2.0, cy, z);
            mb.addBoxI(mat, cell * 0.72, charH * 0.56, depth, ox + cell * 1.0, cy - charH * 0.22, z);
            mb.addBoxI(mat, cell * 2.4, cell * 0.85, depth, ox + cell * 1.0, cy - charH * 0.5 + cell * 0.42, z);
            continue;
        }
        const char* g = glyph(text[i]);
        for (int r = 0; r < 5; ++r) {
            int c = 0;
            while (c < 3) {
                if (g[r * 3 + c] == '1') {
                    int c1 = c;
                    while (c1 < 3 && g[r * 3 + c1] == '1') ++c1;
                    const int span = c1 - c;
                    mb.addBoxI(mat, span * cell * 1.03, cell * 1.04, depth,
                               ox + (c + (span - 1) * 0.5) * cell, topY - r * cell, z);
                    c = c1;
                } else {
                    ++c;
                }
            }
        }
    }
}

// Crisp procedural 3D architectural transit/city schematic map (0 textures!) in XY plane centered at (0, cy, zFace)
inline void addTransitMapPanel3D(MeshBuilder& mb, const std::string& matBg,
                                 double cx, double cy, double zFace, double w, double h,
                                 bool darkMode, bool radialMode) {
    mb.pushTranslate(cx, cy, zFace);
    mb.addBoxI(matBg, w, h, 0.008, 0, 0, 0.0);
    const char* gridM = darkMode ? "bldg_wall_charcoal" : "bldg_concrete_light";
    const char* parkM = darkMode ? "bldg_awning_forest" : "bldg_terrain_grass";
    const char* dotM  = darkMode ? "bldg_sign_white"    : "bldg_matte_black";
    // Subtle city park green patches
    mb.addBoxI(parkM, w * 0.24, h * 0.18, 0.004, -w * 0.24,  h * 0.22, 0.005);
    mb.addBoxI(parkM, w * 0.18, h * 0.22, 0.004,  w * 0.26, -h * 0.18, 0.005);
    mb.addBoxI(parkM, w * 0.16, h * 0.12, 0.004, -w * 0.28, -h * 0.24, 0.005);
    if (radialMode) {
        // Subtle soft-grey background street-grid lines behind the radial metro schematic!
        for (int i = -2; i <= 2; ++i) {
            mb.addBoxI(gridM, w * 0.90, 0.007, 0.003, 0, i * h * 0.16, 0.0045);
            mb.addBoxI(gridM, 0.007, h * 0.90, 0.003, i * w * 0.16, 0, 0.0045);
        }
        // Subtle outer soft park-ring + Moscow/Lesnaya-style concentric metro ring line + crisscrossing radial transit lines!
        const double mr = std::min(w, h) * 0.25;
        addDiscRingXY(mb, "bldg_bronze_anodized", mr - 0.015, mr + 0.015, 0.0085, 20);
        const char* cols[5] = {"bldg_hydrant_red", "bldg_sign_blue", "bldg_sign_green", "bldg_wayfind_yellow", "bldg_shore_orange"};
        const double angs[5] = {0.28, 1.12, -0.48, 2.02, -1.22};
        for (int i = 0; i < 5; ++i) {
            mb.pushTRS({(i - 2.0) * 0.022, (i % 2 == 0 ? 0.01 : -0.01), 0.009}, {0, 0, angs[i]});
            mb.addBoxI(cols[i], std::min(w, h) * 0.86, 0.015, 0.004, 0, 0, 0);
            mb.pop();
        }
        for (int k = 0; k < 8; ++k) {
            const double a = kTwoPi * (k / 8.0);
            mb.addBoxI("bldg_sign_white", 0.028, 0.028, 0.006, std::cos(a) * mr, std::sin(a) * mr, 0.011);
            mb.addBoxI(dotM, 0.016, 0.016, 0.007, std::cos(a) * mr, std::sin(a) * mr, 0.012);
        }
    } else {
        // Crisp orthogonal + diagonal schematic street grid & highlighted amber/yellow transit spine
        for (int i = -2; i <= 2; ++i) {
            mb.addBoxI(gridM, w * 0.88, 0.009, 0.003, 0, i * h * 0.16, 0.005);
            mb.addBoxI(gridM, 0.009, h * 0.88, 0.003, i * w * 0.16, 0, 0.005);
        }
        const char* hi1 = darkMode ? "bldg_signal_amber" : "bldg_hydrant_red";
        const char* hi2 = darkMode ? "bldg_wayfind_yellow" : "bldg_sign_blue";
        mb.addBoxI(hi1, 0.018, h * 0.78, 0.005,  w * 0.04, 0, 0.008);
        mb.addBoxI(hi2, w * 0.62, 0.016, 0.005, -w * 0.08, -h * 0.06, 0.008);
        mb.addBoxI("bldg_sign_green", 0.016, h * 0.42, 0.005, -w * 0.22, h * 0.12, 0.008);
        for (int i = -3; i <= 3; ++i) {
            mb.addBoxI(dotM, 0.024, 0.024, 0.006, w * 0.04, i * h * 0.11, 0.010);
        }
    }
    mb.pop();
}

// Sweep a rectangular curved steel ribbon along a 2D (y, z) spline centered at x = xCenter
inline void addCurvedRibbonYZ(MeshBuilder& mb, const std::string& mat,
                              double xCenter, double widthX, double thick,
                              const std::vector<std::pair<double, double>>& yzPts) {
    if (yzPts.size() < 2) return;
    const double hx = widthX * 0.5, ht = thick * 0.5;
    std::vector<std::pair<double, double>> nrm(yzPts.size());
    for (size_t i = 0; i < yzPts.size(); ++i) {
        const auto& p0 = yzPts[i > 0 ? i - 1 : 0];
        const auto& p1 = yzPts[i + 1 < yzPts.size() ? i + 1 : yzPts.size() - 1];
        double dy = p1.first - p0.first, dz = p1.second - p0.second;
        const double l = std::max(1e-7, std::hypot(dy, dz));
        nrm[i] = {-dz / l, dy / l};
    }
    for (size_t i = 0; i + 1 < yzPts.size(); ++i) {
        const double y0 = yzPts[i].first,     z0 = yzPts[i].second;
        const double y1 = yzPts[i + 1].first, z1 = yzPts[i + 1].second;
        const double ny0 = nrm[i].first * ht,     nz0 = nrm[i].second * ht;
        const double ny1 = nrm[i + 1].first * ht, nz1 = nrm[i + 1].second * ht;
        const Vec3 a0{xCenter - hx, y0 - ny0, z0 - nz0}, b0{xCenter + hx, y0 - ny0, z0 - nz0};
        const Vec3 c0{xCenter + hx, y0 + ny0, z0 + nz0}, d0{xCenter - hx, y0 + ny0, z0 + nz0};
        const Vec3 a1{xCenter - hx, y1 - ny1, z1 - nz1}, b1{xCenter + hx, y1 - ny1, z1 - nz1};
        const Vec3 c1{xCenter + hx, y1 + ny1, z1 + nz1}, d1{xCenter - hx, y1 + ny1, z1 + nz1};
        const double ym = 0.5 * (y0 + y1), zm = 0.5 * (z0 + z1);
        quadToward(mb, mat, a0, b0, b1, a1, {xCenter, ym - (ny0 + ny1) * 4, zm - (nz0 + nz1) * 4});
        quadToward(mb, mat, d0, c0, c1, d1, {xCenter, ym + (ny0 + ny1) * 4, zm + (nz0 + nz1) * 4});
        quadToward(mb, mat, a0, d0, d1, a1, {xCenter - hx - 1.0, ym, zm});
        quadToward(mb, mat, b0, c0, c1, b1, {xCenter + hx + 1.0, ym, zm});
    }
}

// ===========================================================================
// 1. TRAFFIC SIGNALS (Reference Images 1, 2, 3, 10, 11)
// ===========================================================================

// Emit a sleek minimalist flat-plate wrap-around signal head (imgs 10 & 11) facing +Z, centered at (0,0,0)
inline void emitFlatSignalHead(MeshBuilder& mb, int aspects, int activeAspect, double scale = 1.0) {
    aspects = std::max(2, std::min(4, aspects));
    const double w = 0.30 * scale;
    const double pitch = 0.29 * scale;
    const double h = aspects * pitch + 0.14 * scale;
    const double d = 0.17 * scale;
    // Flat vertical anodized matte-black front plate with sleek tapered wrap-around rear housing
    mb.addBoxI("bldg_matte_black", w, h, 0.024 * scale, 0, 0, d * 0.45);
    mb.addBoxI("bldg_matte_black", w * 0.86, h * 0.96, d * 0.82, 0, 0, 0.0);
    // Razor-thin crisp silver horizontal separator pinstripes between every aspect (signature of imgs 10 & 11!)
    for (int i = 1; i < aspects; ++i) {
        const double sy = h * 0.5 - 0.07 * scale - i * pitch;
        mb.addBoxI("bldg_halo_silver", w + 0.008 * scale, 0.011 * scale, 0.012 * scale, 0, sy, d * 0.45 + 0.011 * scale);
        mb.addBoxI("bldg_halo_silver", 0.010 * scale, 0.010 * scale, d * 0.78, -w * 0.435, sy, 0.0);
        mb.addBoxI("bldg_halo_silver", 0.010 * scale, 0.010 * scale, d * 0.78,  w * 0.435, sy, 0.0);
    }
    const char* onMats[4] = {"bldg_signal_red", "bldg_signal_amber", "bldg_signal_green", "bldg_signal_green"};
    for (int i = 0; i < aspects; ++i) {
        const double ly = h * 0.5 - 0.07 * scale - (i + 0.5) * pitch;
        const bool isOn = (i == (activeAspect % aspects));
        // Flush frosted-white circular LED diffuser when OFF; vivid glowing LED dot-matrix when ON!
        addLedLensMatrix(mb, "bldg_concrete_charred",
                         isOn ? onMats[i] : "bldg_lens_frosted",
                         "bldg_matte_black", ly, 0.102 * scale, d * 0.45 + 0.011 * scale,
                         isOn, isOn);
    }
}

// Sleek modern flat-plate wrap-around mast-arm OR post-mounted traffic signal (imgs 10 & 11)
// +Z faces outward over the roadway / oncoming intersection.
inline void addTrafficSignalFlatMast(MeshBuilder& mb, double x, double y, double z, double yaw,
                                     double armL = 4.2, int aspects = 3, int activeAspect = 2,
                                     bool showMastArm = true) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    const double poleH = showMastArm ? 5.55 : 3.55;
    // Sleek chamfered octagonal black cast-metal base plinth (embedded -0.22 m for slopes!)
    addLathe(mb, "bldg_matte_black", {
        {0.23, -0.24}, {0.22, 0.10}, {0.16, 0.24}, {0.105, 0.30}
    }, 8);
    mb.addCylinder("bldg_matte_black", 0.105, 0.078, poleH, 10, 0, poleH * 0.5, 0);
    mb.addCylinder("bldg_matte_black", 0.088, 0.088, 0.05, 10, 0, poleH + 0.02, 0);

    // Near-side sleek wrap-around signal head + flush dark auxiliary controller box below it
    const double headY = showMastArm ? 3.15 : 2.95;
    mb.pushTRS({0.14, headY, 0.0}, {0, kPi * 0.5, 0});
    emitFlatSignalHead(mb, aspects, activeAspect, 0.96);
    mb.pop();
    mb.addBoxI("bldg_matte_black", 0.18, 0.62, 0.26, -0.14, headY - 0.18, 0.0);
    mb.addBoxI("bldg_matte_black", 0.14, 0.56, 0.22,  0.11, headY - 0.86, 0.0);
    // Crisp pedestrian push-button box w/ glowing cool indicator
    mb.addBoxI("bldg_matte_black", 0.11, 0.20, 0.09, 0.0, 1.18, 0.11);
    mb.addBoxI("bldg_wayfind_yellow", 0.07, 0.09, 0.02, 0.0, 1.14, 0.16);

    if (showMastArm && armL > 1.0) {
        // Slim tapered matte-black cantilever mast arm extending toward +Z (slightly rising like img 11!)
        mb.addBar4("bldg_matte_black", {0, poleH - 0.20, 0}, {0, poleH + 0.26, armL}, 0.058, true);
        mb.addCylinder("bldg_matte_black", 0.12, 0.12, 0.28, 10, 0, poleH - 0.20, 0);
        // Primary overhead mast-arm flat-plate signal head (facing +X oncoming lane)
        mb.pushTRS({0.0, poleH - 0.30, armL * 0.56}, {0, kPi * 0.5, 0});
        emitFlatSignalHead(mb, aspects, activeAspect, 1.06);
        mb.pop();
        mb.pushTRS({0.0, poleH - 0.14, armL * 0.92}, {0, kPi * 0.5, 0});
        emitFlatSignalHead(mb, std::min(3, aspects), activeAspect, 1.02);
        mb.pop();
    }
    mb.pop();
}

// Emit a classic modular 3-aspect hooded traffic-light head (imgs 1, 2, 3) facing +Z
inline void emitHoodedSignalHead(MeshBuilder& mb, bool yellowBackplate, bool noveltyIcons,
                                 int activeAspect, bool allLit = false, double scale = 1.0) {
    const double modW = 0.30 * scale;
    const double modH = 0.29 * scale;
    const double gap = 0.012 * scale;
    const double d = 0.19 * scale;
    const double totH = 3 * modH + 2 * gap;
    if (yellowBackplate) {
        // Vibrant yellow rectangular backplate with 4 tiny corner mounting rivets (img 1!)
        const auto bp = makeRoundedRect2D(modW + 0.06 * scale, totH + 0.08 * scale, 0.025 * scale, 2);
        extrudePolyXY(mb, "bldg_wayfind_yellow", "bldg_wayfind_yellow", "bldg_matte_black", bp,
                      d * 0.42, d * 0.50);
        for (double sx : {-1.0, 1.0}) {
            for (double sy : {-1.0, 1.0}) {
                mb.addBoxI("bldg_halo_silver", 0.016 * scale, 0.016 * scale, 0.012 * scale,
                           sx * (modW * 0.5 - 0.01), sy * (totH * 0.5 + 0.005), d * 0.51);
            }
        }
    }
    const char* onMats[3]  = {"bldg_signal_red",   "bldg_signal_amber", "bldg_signal_green"};
    const char* dimMats[3] = {"bldg_signal_dim_r", "bldg_signal_dim_a", "bldg_signal_dim_g"};
    const char* shellM = yellowBackplate ? "bldg_wayfind_yellow" : "bldg_matte_black";
    for (int i = 0; i < 3; ++i) {
        const double ly = (1 - i) * (modH + gap);
        mb.addBoxI(shellM, modW, modH, d, 0, ly, 0.0);
        // 4 tiny chrome corner fasteners on matte-black modular face (img 2!)
        if (!yellowBackplate) {
            for (double sx : {-1.0, 1.0}) {
                for (double sy : {-1.0, 1.0}) {
                    mb.addBoxI("bldg_halo_silver", 0.013 * scale, 0.013 * scale, 0.008 * scale,
                               sx * modW * 0.42, ly + sy * modH * 0.42, d * 0.5 + 0.004);
                }
            }
        }
        const double zF = d * 0.5 + (yellowBackplate ? 0.006 * scale : 0.0);
        const bool isOn = allLit || (i == (activeAspect % 3));
        if (noveltyIcons) {
            addNoveltyLedGlyph(mb, i, ly, 0.112 * scale, zF);
        } else {
            addLedLensMatrix(mb, "bldg_concrete_charred", isOn ? onMats[i] : dimMats[i],
                             "bldg_matte_black", ly, 0.112 * scale, zF, isOn, true);
        }
        // True thin-walled sculpted elliptical-cutaway tunnel visor projecting toward +Z!
        mb.pushTranslate(0, ly, zF);
        addTunnelVisor(mb, "bldg_matte_black", isOn ? dimMats[i] : "bldg_concrete_charred",
                       0.120 * scale, 0.0, 0.24 * scale, 0.032 * scale, 0.010 * scale, 12);
        mb.pop();
    }
}

// Post-mounted (or mast-arm) classic modular hooded LED traffic light (imgs 1, 2, 3)
inline void addTrafficSignalHoodedPost(MeshBuilder& mb, double x, double y, double z, double yaw,
                                       bool yellowBackplate = false, bool noveltyIcons = false,
                                       int activeAspect = 1, bool allLit = false, double mastArmL = 0.0) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    const double poleH = (mastArmL > 0.5) ? 5.35 : 3.15;
    const char* poleM = yellowBackplate ? "bldg_halo_silver" : "bldg_matte_black";
    addLathe(mb, "bldg_matte_black", {
        {0.20, -0.22}, {0.19, 0.08}, {0.12, 0.18}, {0.068, 0.24}
    }, 10);
    mb.addCylinder(poleM, 0.068, 0.056, poleH, 10, 0, poleH * 0.5, 0);
    mb.addCylinder(poleM, 0.066, 0.066, 0.04, 10, 0, poleH + 0.02, 0);

    if (mastArmL > 0.5) {
        mb.addBar4("bldg_matte_black", {0, poleH - 0.18, 0}, {0, poleH + 0.16, mastArmL}, 0.062, true);
        mb.pushTRS({0, poleH - 0.36, mastArmL * 0.52}, {0, kPi * 0.5, 0});
        emitHoodedSignalHead(mb, yellowBackplate, noveltyIcons, activeAspect, allLit, 1.0);
        mb.pop();
        mb.pushTRS({0, poleH - 0.24, mastArmL * 0.90}, {0, kPi * 0.5, 0});
        emitHoodedSignalHead(mb, yellowBackplate, noveltyIcons, activeAspect, allLit, 1.0);
        mb.pop();
        // Side-mounted near-side head w/ twin pole collar clamps
        mb.addCylinder("bldg_matte_black", 0.082, 0.082, 0.06, 10, 0, 2.75, 0);
        mb.addCylinder("bldg_matte_black", 0.082, 0.082, 0.06, 10, 0, 3.35, 0);
        mb.pushTRS({0.18, 3.05, 0}, {0, kPi * 0.5, 0});
        emitHoodedSignalHead(mb, yellowBackplate, noveltyIcons, activeAspect, allLit, 0.92);
        mb.pop();
    } else if (yellowBackplate) {
        // Top-mounted yellow novelty signal on brushed silver post (img 1!)
        mb.addCylinder("bldg_halo_silver", 0.074, 0.074, 0.06, 10, 0, poleH - 0.02, 0);
        mb.pushTranslate(0, poleH + 0.44, 0.04);
        emitHoodedSignalHead(mb, true, noveltyIcons, activeAspect, allLit, 1.0);
        mb.pop();
    } else {
        // Side-clamped modular black hooded traffic light w/ twin bolted collars (imgs 2 & 3!)
        mb.addCylinder("bldg_matte_black", 0.082, 0.082, 0.06, 10, 0, poleH - 0.72, 0);
        mb.addCylinder("bldg_matte_black", 0.082, 0.082, 0.06, 10, 0, poleH - 0.22, 0);
        mb.pushTranslate(0, poleH - 0.42, 0.14);
        emitHoodedSignalHead(mb, false, false, activeAspect, allLit, 1.02);
        mb.pop();
    }
    mb.pop();
}

// ===========================================================================
// 2. DIRECTIONAL SIGNS & MUNICIPAL WAYFINDING SUITE (Imgs 1, 4, 5, 9)
// ===========================================================================

// Deep forest-green 3-blade directional fingerpost w/ sleeve collars & white car icons (img 4!)
inline void addFingerpostGreen(MeshBuilder& mb, double x, double y, double z, double yaw) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    const double h = 2.85;
    mb.addCylinder("bldg_matte_black", 0.11, 0.075, 0.26, 10, 0, -0.06, 0);
    mb.addCylinder("bldg_matte_black", 0.055, 0.055, h, 10, 0, h * 0.5, 0);
    mb.addCylinder("bldg_sign_green",  0.062, 0.062, 0.032, 12, 0, h + 0.015, 0); // green top cap!

    auto addBlade = [&](double by, double angY, bool pointRight, double bLen) {
        mb.pushTRS({0, by, 0}, {0, angY, 0});
        // Wrap-around forest-green cylindrical sleeve collar
        mb.addCylinder("bldg_sign_green", 0.072, 0.072, 0.20, 12, 0, 0, 0);
        const double bh = 0.20;
        const double tip = 0.12;
        const double dir = pointRight ? 1.0 : -1.0;
        const auto poly = makeArrowBlade2D(bLen, bh, tip, pointRight);
        mb.pushTranslate(dir * (0.062 + bLen * 0.5), 0, 0);
        extrudePolyXY(mb, "bldg_sign_green", "bldg_emerald_deep", "bldg_sign_green", poly, -0.010, 0.010);
        // Front & back crisp white geometric text bars, thin vertical divider & car silhouette!
        for (double zs : {-1.0, 1.0}) {
            const double zf = zs * 0.012;
            const double innerX = -dir * bLen * 0.26;
            const double divX   = -dir * bLen * 0.07;
            const double textX  =  dir * bLen * 0.17;
            addCarIcon3D(mb, "bldg_sign_white", "bldg_sign_green", innerX, 0.0, zf, 0.12, 0.065, pointRight, zs);
            mb.addBoxI("bldg_sign_white", 0.008, bh * 0.62, 0.005, divX, 0.0, zf);
            mb.addBoxI("bldg_sign_white", bLen * 0.30, 0.034, 0.005, textX,  0.032, zf);
            mb.addBoxI("bldg_sign_white", bLen * 0.19, 0.020, 0.005, textX - dir * bLen * 0.04, -0.030, zf);
        }
        mb.pop();
        mb.pop();
    };
    addBlade(h - 0.28,  0.14, true,  0.62);
    addBlade(h - 0.56, -0.06, true,  0.66);
    addBlade(h - 0.32,  0.08, false, 0.60);
    mb.pop();
}

// Architectural pale-oak-base municipal wayfinding map totem w/ yellow 'i' crown (img 5 left!)
inline void addWayfindingTotem(MeshBuilder& mb, double x, double y, double z, double yaw) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    const double w = 0.64, d = 0.14;
    // Recessed dark base shoe (embedded for sloped sidewalks)
    mb.addBoxI("bldg_matte_black", w + 0.04, 0.28, d + 0.04, 0, -0.10, 0);
    // Bottom third: warm natural pale-oak timber monolith (0.04 .. 0.88 m)
    const double hWood = 0.84;
    mb.addBoxI("bldg_oak_pale", w, hWood, d, 0, 0.04 + hWood * 0.5, 0);
    // Subtle dark recessed 3-line typographic city emblem on wood base (front & back)
    for (double zs : {-1.0, 1.0}) {
        const double zf = zs * (d * 0.5 + 0.005);
        mb.addBoxI("bldg_matte_black", 0.24, 0.052, 0.008, -0.04, 0.54, zf);
        mb.addBoxI("bldg_matte_black", 0.24, 0.052, 0.008, -0.04, 0.46, zf);
        mb.addBoxI("bldg_matte_black", 0.24, 0.052, 0.008, -0.04, 0.38, zf);
    }
    // Middle slate-charcoal monolith (0.88 .. 2.38 m)
    const double hMid = 1.50;
    mb.addBoxI("bldg_matte_black", w, hMid, d, 0, 0.88 + hMid * 0.5, 0);
    // Top crown band: vibrant signal-yellow wrapped cap (2.38 .. 2.66 m)
    const double hTop = 0.28;
    mb.addBoxI("bldg_wayfind_yellow", w + 0.006, hTop, d + 0.006, 0, 2.38 + hTop * 0.5, 0);

    for (double zs : {-1.0, 1.0}) {
        const double zf = zs * (d * 0.5 + 0.006);
        mb.pushTranslate(0, 0, 0);
        // Crisp black circular 'i' information emblem centered in yellow crown!
        mb.pushTranslate(0, 2.52, zf);
        addDiscRingXY(mb, "bldg_matte_black", 0.052, 0.064, 0.0, 14, zs < 0);
        mb.addBoxI("bldg_matte_black", 0.018, 0.048, 0.006, 0, -0.014, 0);
        mb.addBoxI("bldg_matte_black", 0.018, 0.018, 0.006, 0,  0.028, 0);
        mb.pop();
        // 4 stacked directional destination rows (white arrow + title + yellow walk-time bar)
        const double aDirs[4] = {kPi * 0.5, 0.0, kPi, -kPi * 0.75};
        for (int r = 0; r < 4; ++r) {
            const double ry = 2.22 - r * 0.14;
            addArrowGlyph3D(mb, "bldg_sign_white", -w * 0.34, ry, zf, 0.065, aDirs[r]);
            mb.addBoxI("bldg_sign_white", w * 0.48, 0.024, 0.005, 0.04, ry + 0.022, zf);
            mb.addBoxI("bldg_halo_silver", w * 0.36, 0.015, 0.004, 0.00, ry - 0.004, zf);
            mb.addBoxI("bldg_wayfind_yellow", w * 0.18, 0.013, 0.004, -0.06, ry - 0.026, zf);
        }
        // Lower-middle crisp 3D geometric city street-grid & green-park map!
        if (zs > 0) {
            addTransitMapPanel3D(mb, "bldg_concrete_charred", 0, 1.32, zf, w * 0.88, 0.72, true, false);
        } else {
            mb.pushTRS({0, 1.32, zf}, {0, kPi, 0});
            addTransitMapPanel3D(mb, "bldg_concrete_charred", 0, 0, 0, w * 0.88, 0.72, true, false);
            mb.pop();
        }
        mb.pop();
    }
    mb.pop();
}

// Yellow-collar brushed-silver 4-blade municipal wayfinding fingerpost (img 5 center!)
inline void addWayfindingFingerpostYellow(MeshBuilder& mb, double x, double y, double z, double yaw) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    // Bolted circular flange base + wider lower brushed sleeve + slim upper silver mast
    mb.addCylinder("bldg_halo_silver", 0.15, 0.14, 0.22, 12, 0, -0.06, 0);
    mb.addCylinder("bldg_halo_silver", 0.068, 0.068, 1.05, 12, 0, 0.56, 0);
    mb.addCylinder("bldg_scaffold_galv", 0.044, 0.044, 2.25, 12, 0, 2.18, 0);
    // Vibrant signal-yellow finial cap & stacked square hub collar
    mb.addCylinder("bldg_wayfind_yellow", 0.052, 0.052, 0.09, 12, 0, 3.34, 0);
    mb.addBoxI("bldg_wayfind_yellow", 0.16, 0.30, 0.16, 0, 3.10, 0);
    // 4 radiating dark matte-charcoal rectangular directional blades w/ white arrows & yellow accents
    auto addArm = [&](double by, double angY, bool right, double len) {
        mb.pushTRS({0, by, 0}, {0, angY, 0});
        const double dir = right ? 1.0 : -1.0;
        const double cx = dir * (0.07 + len * 0.5);
        mb.addBoxI("bldg_matte_black", len, 0.145, 0.024, cx, 0, 0);
        for (double zs : {-1.0, 1.0}) {
            const double zf = zs * 0.015;
            addArrowGlyph3D(mb, "bldg_sign_white", dir * (0.07 + len - 0.09), 0.0, zf, 0.062, right ? 0.0 : kPi);
            mb.addBoxI("bldg_sign_white", len * 0.54, 0.024, 0.005, cx - dir * 0.06,  0.026, zf);
            mb.addBoxI("bldg_wayfind_yellow", len * 0.34, 0.015, 0.005, cx - dir * 0.12, -0.024, zf);
        }
        mb.pop();
    };
    addArm(3.18,  0.08, false, 0.68);
    addArm(3.01, -0.10, false, 0.58);
    addArm(3.18, -0.08, true,  0.66);
    addArm(3.01,  0.14, true,  0.56);
    mb.pop();
}

// Slim e-ink / 7-segment LED transit arrival flag pole w/ yellow banner (img 5 right!)
inline void addTransitArrivalPole(MeshBuilder& mb, double x, double y, double z, double yaw) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addCylinder("bldg_halo_silver", 0.12, 0.10, 0.22, 10, 0, -0.06, 0);
    mb.addCylinder("bldg_scaffold_galv", 0.044, 0.044, 2.55, 10, 0, 1.28, 0);
    mb.addCylinder("bldg_wayfind_yellow", 0.052, 0.052, 0.08, 10, 0, 2.58, 0);
    // Dark charcoal vertical display box mounted cleanly to +X of pole
    const double bw = 0.52, bh = 0.72, bd = 0.075, bx = 0.04 + bw * 0.5, by = 2.16;
    mb.addBoxI("bldg_wayfind_yellow", 0.09, 0.04, 0.08, 0.04, by + bh * 0.36, 0);
    mb.addBoxI("bldg_matte_black",    0.09, 0.04, 0.08, 0.04, by - bh * 0.36, 0);
    mb.addBoxI("bldg_matte_black", bw, bh, bd, bx, by, 0);
    mb.addBoxI("bldg_wayfind_yellow", bw + 0.006, 0.13, bd + 0.006, bx, by + bh * 0.5 - 0.065, 0);
    for (double zs : {-1.0, 1.0}) {
        const double zf = zs * (bd * 0.5 + 0.006);
        // Stop title bar inside yellow banner
        mb.addBoxI("bldg_matte_black", bw * 0.62, 0.024, 0.004, bx - 0.04, by + bh * 0.5 - 0.05, zf);
        // Row 1: Blue tram badge + glowing amber 7-segment countdown "17   10"
        mb.pushTranslate(bx - 0.17, by + 0.14, zf);
        addDiscXY(mb, "bldg_sign_blue", 0.042, 0.0, 12, zs < 0);
        mb.pop();
        mb.addBoxI("bldg_sign_white", 0.24, 0.036, 0.005, bx + 0.04, by + 0.14, zf);
        mb.addBoxI("bldg_concrete_charred", bw * 0.88, 0.13, 0.004, bx, by + 0.01, zf - zs * 0.002);
        add7SegDigit(mb, "bldg_signal_amber", 1, bx - 0.16, by + 0.01, zf + zs * 0.002, 0.042, 0.088, 0.011);
        add7SegDigit(mb, "bldg_signal_amber", 7, bx - 0.10, by + 0.01, zf + zs * 0.002, 0.042, 0.088, 0.011);
        add7SegDigit(mb, "bldg_signal_amber", 1, bx + 0.10, by + 0.01, zf + zs * 0.002, 0.034, 0.070, 0.009);
        add7SegDigit(mb, "bldg_signal_amber", 0, bx + 0.15, by + 0.01, zf + zs * 0.002, 0.034, 0.070, 0.009);
        // Row 2: Green bus badge + glowing amber 7-segment countdown "56   05"
        mb.pushTranslate(bx - 0.17, by - 0.13, zf);
        addDiscXY(mb, "bldg_sign_green", 0.042, 0.0, 12, zs < 0);
        mb.pop();
        mb.addBoxI("bldg_sign_white", 0.20, 0.036, 0.005, bx + 0.02, by - 0.13, zf);
        mb.addBoxI("bldg_concrete_charred", bw * 0.88, 0.13, 0.004, bx, by - 0.25, zf - zs * 0.002);
        add7SegDigit(mb, "bldg_signal_amber", 5, bx - 0.16, by - 0.25, zf + zs * 0.002, 0.042, 0.088, 0.011);
        add7SegDigit(mb, "bldg_signal_amber", 6, bx - 0.10, by - 0.25, zf + zs * 0.002, 0.042, 0.088, 0.011);
        add7SegDigit(mb, "bldg_signal_amber", 0, bx + 0.10, by - 0.25, zf + zs * 0.002, 0.034, 0.070, 0.009);
        add7SegDigit(mb, "bldg_signal_amber", 5, bx + 0.15, by - 0.25, zf + zs * 0.002, 0.034, 0.070, 0.009);
    }
    mb.pop();
}

// Pole-mounted white rectangular "Manchester" bus-stop flag sign w/ twin bolted clamps & bus icon (img 9!)
inline void addBusStopFlagManchester(MeshBuilder& mb, double x, double y, double z, double yaw) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addCylinder("bldg_concrete_dark", 0.11, 0.08, 0.22, 10, 0, -0.06, 0);
    mb.addCylinder("bldg_concrete_dark", 0.046, 0.046, 2.75, 10, 0, 1.38, 0);
    mb.addCylinder("bldg_matte_black",   0.052, 0.052, 0.03, 10, 0, 2.76, 0);
    // Twin bolted wrap-around brushed-aluminum clamp collars + 4-bolt vertical channel
    const double bw = 0.44, bh = 0.68, by = 2.28, bx = -0.075 - bw * 0.5;
    mb.addCylinder("bldg_halo_silver", 0.060, 0.060, 0.052, 12, 0, by + 0.20, 0);
    mb.addCylinder("bldg_halo_silver", 0.060, 0.060, 0.052, 12, 0, by - 0.20, 0);
    mb.addBoxI("bldg_halo_silver", 0.08, 0.046, 0.044, -0.05, by + 0.20, 0);
    mb.addBoxI("bldg_halo_silver", 0.08, 0.046, 0.044, -0.05, by - 0.20, 0);
    mb.addBoxI("bldg_halo_silver", 0.036, 0.56, 0.034, -0.082, by, 0);
    // Crisp pure-white rounded-corner rectangular flag blade
    const auto poly = makeRoundedRect2D(bw, bh, 0.028, 3);
    mb.pushTranslate(bx, by, 0);
    extrudePolyXY(mb, "bldg_sign_white", "bldg_halo_silver", "bldg_sign_white", poly, -0.011, 0.011);
    for (double zs : {-1.0, 1.0}) {
        const double zf = zs * 0.014;
        // Bold black top header box w/ 3D white side-profile bus silhouette & "BUS STOP" text!
        mb.addBoxI("bldg_matte_black", bw * 0.80, 0.19, 0.005, 0, 0.16, zf);
        addBusIcon3D(mb, "bldg_sign_white", "bldg_matte_black", 0, 0.20, zf + zs * 0.003, bw * 0.58, 0.088, zs);
        if (zs > 0) {
            addBlockText3D(mb, "bldg_sign_white", "BUS STOP", 0, 0.11, zf + 0.004, 0.044, 0.005);
        } else {
            mb.pushTRS({0, 0.11, zf - 0.004}, {0, kPi, 0});
            addBlockText3D(mb, "bldg_sign_white", "BUS STOP", 0, 0, 0, 0.044, 0.005);
            mb.pop();
        }
        // Clean dark horizontal divider rules, stop-name bars & route-number blocks
        mb.addBoxI("bldg_matte_black", bw * 0.60, 0.022, 0.004, -0.02,  0.02, zf);
        mb.addBoxI("bldg_matte_black", bw * 0.52, 0.018, 0.004, -0.04, -0.02, zf);
        mb.addBoxI("bldg_matte_black", bw * 0.80, 0.008, 0.004,  0.00, -0.065, zf);
        mb.addBoxI("bldg_matte_black", bw * 0.64, 0.018, 0.004, -0.02, -0.12, zf);
        mb.addBoxI("bldg_matte_black", bw * 0.80, 0.008, 0.004,  0.00, -0.175, zf);
        for (int k = 0; k < 3; ++k) {
            mb.addBoxI("bldg_matte_black", 0.088, 0.038, 0.004, (k - 1) * 0.115, -0.225, zf);
        }
        // Tiny inverted black "Night Bus" badge
        mb.addBoxI("bldg_matte_black", 0.11, 0.052, 0.005, -0.11, -0.285, zf);
        mb.addBoxI("bldg_sign_white",  0.075, 0.014, 0.003, -0.11, -0.275, zf + zs * 0.003);
        mb.addBoxI("bldg_sign_white",  0.055, 0.014, 0.003, -0.11, -0.296, zf + zs * 0.003);
        mb.addBoxI("bldg_matte_black", 0.075, 0.030, 0.004,  0.02, -0.285, zf);
        mb.addBoxI("bldg_matte_black", 0.075, 0.030, 0.004,  0.12, -0.285, zf);
    }
    mb.pop();
    mb.pop();
}

// Upgraded crisp octagonal STOP sign OR speed-limit / parking sign w/ rounded trim & bolted channel
inline void addModernRoadSign(MeshBuilder& mb, double x, double y, double z, double yaw, int kind) {
    // kind: 0 = octagonal STOP + dual green blade cap, 1 = round red-rim regulatory, 2 = blue rounded-rect P,
    //       3 = img 1 round red-rim heart-arrow sign, 4 = img 1 blue rounded-triangle snail sign,
    //       5 = img 1 paired "RIGHT WAY" left/right white arrow blades w/ black border trim
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addCylinder("bldg_matte_black", 0.10, 0.075, 0.22, 8, 0, -0.05, 0);
    const double poleH = (kind == 0) ? 2.88 : 2.38;
    mb.addCylinder("bldg_halo_silver", 0.036, 0.036, poleH, 10, 0, poleH * 0.5, 0);
    mb.addCylinder("bldg_matte_black", 0.042, 0.042, 0.025, 10, 0, poleH + 0.012, 0);

    if (kind == 0) {
        // Crisp 8-sided STOP sign w/ inner white reflective pinstripe + rear bolted clip
        const double r = 0.34, cy = 2.22;
        mb.addCylinder("bldg_halo_silver", 0.048, 0.048, 0.05, 10, 0, cy + 0.16, 0);
        mb.addCylinder("bldg_halo_silver", 0.048, 0.048, 0.05, 10, 0, cy - 0.16, 0);
        std::vector<std::pair<double, double>> oct;
        for (int i = 0; i < 8; ++i) {
            const double a = kPi / 8.0 + i * (kTwoPi / 8.0);
            oct.emplace_back(std::cos(a) * r, std::sin(a) * r);
        }
        mb.pushTranslate(0, cy, 0.048);
        extrudePolyXY(mb, "bldg_hydrant_red", "bldg_halo_silver", "bldg_halo_silver", oct, -0.010, 0.010);
        addDiscRingXY(mb, "bldg_sign_white", r * 0.82, r * 0.90, 0.013, 8, false, kPi / 8.0);
        addBlockText3D(mb, "bldg_sign_white", "STOP", 0, 0.0, 0.015, 0.145, 0.009);
        mb.pop();
        // Dual crossed forest-green street-name cap blades on top
        mb.addCylinder("bldg_sign_green", 0.048, 0.048, 0.18, 10, 0, 2.74, 0);
        mb.addBoxI("bldg_sign_green", 0.72, 0.15, 0.024, 0, 2.74, 0);
        mb.addBoxI("bldg_sign_green", 0.024, 0.15, 0.72, 0, 2.90, 0);
        mb.addBoxI("bldg_sign_white", 0.48, 0.036, 0.028, 0, 2.74, 0);
        mb.addBoxI("bldg_sign_white", 0.028, 0.036, 0.48, 0, 2.90, 0);
    } else if (kind == 1 || kind == 3) {
        // Crisp circular white regulatory plate w/ bold red outer ring & inner white rim (img 1 top-right!)
        const double r = 0.34, cy = poleH + 0.16;
        mb.pushTranslate(0, cy, 0.042);
        mb.pushTRS({0, 0, 0}, {kPi * 0.5, 0, 0});
        mb.addCylinder("bldg_halo_silver", r, r, 0.018, 20, 0, 0, 0);
        mb.pop();
        addDiscXY(mb, "bldg_sign_white", r * 0.99, 0.011, 20);
        addDiscRingXY(mb, "bldg_hydrant_red", r * 0.78, r * 0.95, 0.013, 20);
        // Tiny mounting rivets
        mb.addBoxI("bldg_halo_silver", 0.016, 0.016, 0.008, 0,  r * 0.86, 0.016);
        mb.addBoxI("bldg_halo_silver", 0.016, 0.016, 0.008, 0, -r * 0.86, 0.016);
        if (kind == 3) {
            // Raised dark-charcoal 3D heart pierced diagonally by vivid red arrow (img 1!)
            addHeart3D(mb, "bldg_matte_black", 0, -0.01, 0.016, 0.16, 0.016);
            mb.pushTRS({0, 0.01, 0.030}, {0, 0, kPi * 0.24});
            mb.addBoxI("bldg_hydrant_red", 0.34, 0.052, 0.016, -0.02, 0, 0);
            std::vector<std::pair<double, double>> ah{{0.10, -0.072}, {0.22, 0.0}, {0.10, 0.072}};
            extrudePolyXY(mb, "bldg_hydrant_red", "bldg_hydrant_red", "bldg_hydrant_red", ah, -0.008, 0.008);
            mb.pop();
        } else {
            // Realistic crisp "50" / dark speed-limit 7-segment numerals
            add7SegDigit(mb, "bldg_matte_black", 5, -0.085, 0, 0.017, 0.11, 0.22, 0.026);
            add7SegDigit(mb, "bldg_matte_black", 0,  0.085, 0, 0.017, 0.11, 0.22, 0.026);
        }
        mb.pop();
    } else if (kind == 2) {
        // Blue rounded-rect "P" parking sign w/ white pinstripe
        const double cy = 2.26;
        mb.pushTranslate(0, cy, 0.044);
        extrudePolyXY(mb, "bldg_sign_blue", "bldg_halo_silver", "bldg_halo_silver",
                      makeRoundedRect2D(0.44, 0.54, 0.035, 3), -0.010, 0.010);
        extrudePolyXY(mb, "bldg_sign_white", "bldg_sign_white", "bldg_sign_white",
                      makeRoundedRect2D(0.39, 0.49, 0.028, 3), 0.010, 0.012, true, false);
        extrudePolyXY(mb, "bldg_sign_blue", "bldg_sign_blue", "bldg_sign_blue",
                      makeRoundedRect2D(0.36, 0.46, 0.024, 3), 0.012, 0.014, true, false);
        // Clean "P" glyph
        mb.addBoxI("bldg_sign_white", 0.058, 0.28, 0.008, -0.06, 0.0, 0.018);
        mb.addBoxI("bldg_sign_white", 0.14, 0.052, 0.008,  0.00, 0.115, 0.018);
        mb.addBoxI("bldg_sign_white", 0.14, 0.052, 0.008,  0.00, 0.005, 0.018);
        mb.addBoxI("bldg_sign_white", 0.054, 0.15, 0.008,  0.068, 0.060, 0.018);
        mb.pop();
    } else if (kind == 4) {
        // Blue rounded-corner equilateral triangle warning sign w/ 3D white spiral snail (img 1 bottom-left!)
        const double cy = poleH + 0.12;
        mb.pushTranslate(0, cy, 0.044);
        extrudePolyXY(mb, "bldg_halo_silver", "bldg_halo_silver", "bldg_halo_silver",
                      makeRoundedTri2D(0.76, 0.055, 3), -0.010, 0.010);
        extrudePolyXY(mb, "bldg_sign_blue", "bldg_sign_blue", "bldg_sign_blue",
                      makeRoundedTri2D(0.72, 0.048, 3), 0.010, 0.014, true, false);
        // Angled silver slope wedge along bottom of triangle (true triangular ramp matching img 1!)
        extrudePolyXY(mb, "bldg_halo_silver", "bldg_halo_silver", "bldg_halo_silver",
                      {{-0.24, -0.175}, {0.26, -0.175}, {0.26, -0.075}}, 0.014, 0.020, true, false);
        // Raised 3D white stylized snail (body + spiral shell ring + neck + twin tiny antennae!)
        mb.pushTRS({0.0, -0.02, 0.020}, {0, 0, 0.18});
        mb.addBoxI("bldg_sign_white", 0.28, 0.068, 0.014, 0.02, -0.065, 0);
        mb.addBoxI("bldg_sign_white", 0.058, 0.14, 0.014, 0.13, 0.02, 0);
        mb.addBoxI("bldg_sign_white", 0.014, 0.072, 0.012, 0.115, 0.11, 0);
        mb.addBoxI("bldg_sign_white", 0.014, 0.072, 0.012, 0.150, 0.11, 0);
        mb.pushTranslate(-0.02, 0.02, 0.006);
        addDiscXY(mb, "bldg_sign_white", 0.105, 0.006, 14);
        addDiscRingXY(mb, "bldg_sign_blue", 0.062, 0.078, 0.010, 14);
        addDiscRingXY(mb, "bldg_sign_blue", 0.022, 0.036, 0.010, 12);
        mb.pop();
        mb.pop();
        mb.pop();
    } else {
        // Paired "RIGHT WAY" left & right white arrow blades w/ thin matte-black border rim (img 1 bottom-right!)
        auto addPairBlade = [&](double by, bool right) {
            mb.pushTranslate(0, by, 0.044);
            extrudePolyXY(mb, "bldg_matte_black", "bldg_matte_black", "bldg_halo_silver",
                          makeArrowBlade2D(0.76, 0.19, 0.11, right), -0.010, 0.010);
            extrudePolyXY(mb, "bldg_sign_white", "bldg_sign_white", "bldg_sign_white",
                          makeArrowBlade2D(0.71, 0.15, 0.095, right), 0.010, 0.013, true, false);
            // Crisp 3D block "RIGHT WAY" lettering (0 textures!)
            const double shift = right ? -0.032 : 0.032;
            addBlockText3D(mb, "bldg_matte_black", "RIGHT WAY", shift, 0.0, 0.016, 0.076, 0.007);
            mb.pop();
        };
        addPairBlade(poleH - 0.02, true);
        addPairBlade(poleH - 0.25, false);
    }
    mb.pop();
}

// True HOLLOW-BORE bright-orange safety traffic cone w/ twin white reflective bands (img 1 mid-right!)
inline void addTrafficConeHollow(MeshBuilder& mb, double x, double y, double z,
                                 double yaw = 0.0, double tiltX = 0.0, double scale = 1.0) {
    mb.pushTRS({x, y, z}, {tiltX, yaw, 0});
    mb.pushTRS({0, 0, 0}, {0, 0, 0});
    const double bs = 0.34 * scale, bh = 0.038 * scale, h = 0.62 * scale;
    const double rB = 0.135 * scale, rT = 0.036 * scale, wt = 0.010 * scale;
    // Orange beveled square base plate w/ open circular cutout underneath (4 rim strips around bore!)
    const double ro = rB - wt;
    mb.addBoxI("bldg_shore_orange", bs, bh, bs * 0.5 - ro, 0, bh * 0.5, -(bs * 0.25 + ro * 0.5));
    mb.addBoxI("bldg_shore_orange", bs, bh, bs * 0.5 - ro, 0, bh * 0.5,  (bs * 0.25 + ro * 0.5));
    mb.addBoxI("bldg_shore_orange", bs * 0.5 - ro, bh, ro * 2, -(bs * 0.25 + ro * 0.5), bh * 0.5, 0);
    mb.addBoxI("bldg_shore_orange", bs * 0.5 - ro, bh, ro * 2,  (bs * 0.25 + ro * 0.5), bh * 0.5, 0);
    // Outer tapered shell + top rounded rim + TRUE HOLLOW inner bore (visible when tilted or viewed from above!)
    addLathe(mb, "bldg_shore_orange", {
        {rB, bh}, {lerpd(rB, rT, 0.36), lerpd(bh, h, 0.36)},
        {lerpd(rB, rT, 0.52), lerpd(bh, h, 0.52)},
        {lerpd(rB, rT, 0.64), lerpd(bh, h, 0.64)},
        {lerpd(rB, rT, 0.78), lerpd(bh, h, 0.78)},
        {rT, h}, {rT - wt * 0.5, h + 0.004 * scale}, {rT - wt, h}
    }, 12);
    // Inner hollow tapered bore (slightly darker interior shadow)
    addLathe(mb, "bldg_toeboard_red", {
        {rB - wt, 0.0}, {rT - wt, h}
    }, 12, true);
    // Twin crisp bright-white retro-reflective wrap bands!
    addLathe(mb, "bldg_sign_white", {
        {lerpd(rB, rT, 0.36) + 0.003 * scale, lerpd(bh, h, 0.36)},
        {lerpd(rB, rT, 0.52) + 0.003 * scale, lerpd(bh, h, 0.52)}
    }, 12);
    addLathe(mb, "bldg_sign_white", {
        {lerpd(rB, rT, 0.65) + 0.003 * scale, lerpd(bh, h, 0.65)},
        {lerpd(rB, rT, 0.78) + 0.003 * scale, lerpd(bh, h, 0.78)}
    }, 12);
    mb.pop();
    mb.pop();
}

// ===========================================================================
// 3. THREE ARCHITECTURAL BUS SHELTERS (Reference Images 6, 7, 8)
//    All open toward +Z (the roadway), centered at (x, y, z).
// ===========================================================================

// Style A — "Wellington Street": ultra-minimalist matte-black chamfered cantilever glass shelter (img 6!)
inline void addBusShelterWellington(MeshBuilder& mb, double x, double y, double z, double yaw, double scale = 1.0) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    const double w = 3.60 * scale, d = 1.24 * scale, h = 2.42 * scale;
    const double hw = w * 0.5, hd = d * 0.5;
    // Recessed concrete leveling sub-plinth (top strictly at y = -0.006 so invisible on flat sidewalks, grounds slopes!)
    mb.addBoxI("bldg_concrete_dark", w + 0.04 * scale, 0.28, d + 0.04 * scale, 0, -0.146, 0);
    // 2 sleek vertical matte-black end piers + cantilevered bottom floor bracket rails
    for (double sx : {-1.0, 1.0}) {
        mb.addBoxI("bldg_matte_black", 0.09 * scale, h, 0.14 * scale, sx * (hw - 0.14 * scale), h * 0.5, -hd + 0.09 * scale);
        mb.addBoxI("bldg_matte_black", 0.05 * scale, 0.03 * scale, d * 0.92, sx * (hw - 0.03 * scale), 0.015, 0.0);
    }
    // Razor-thin matte-black cantilevered roof canopy w/ chamfered outer fascia & angled front nameplate notch
    mb.addBoxI("bldg_matte_black", w + 0.36 * scale, 0.068 * scale, d + 0.34 * scale, 0, h, 0.08 * scale);
    mb.addBoxI("bldg_matte_black", w + 0.16 * scale, 0.085 * scale, d * 0.86, 0, h - 0.065 * scale, -0.02 * scale);
    // Dropped front nameplate fascia tab ("Wellington Street") w/ crisp white text strip
    mb.addBoxI("bldg_matte_black", w * 0.28, 0.13 * scale, 0.045 * scale, w * 0.02, h - 0.14 * scale, hd + 0.14 * scale);
    mb.addBoxI("bldg_sign_white",  w * 0.20, 0.036 * scale, 0.052 * scale, w * 0.02, h - 0.14 * scale, hd + 0.14 * scale);
    // Top-left dark fascia band w/ white bus icon + 3 circular A / B / C stop-bay badges!
    mb.addBoxI("bldg_matte_black", w * 0.28, 0.16 * scale, 0.04 * scale, -hw + w * 0.20, h - 0.15 * scale, -hd + 0.11 * scale);
    addBusIcon3D(mb, "bldg_sign_white", "bldg_matte_black", -hw + 0.34 * scale, h - 0.15 * scale, -hd + 0.14 * scale, 0.14 * scale, 0.08 * scale);
    for (int k = 0; k < 3; ++k) {
        mb.pushTranslate(-hw + (0.62 + k * 0.15) * scale, h - 0.15 * scale, -hd + 0.14 * scale);
        addDiscXY(mb, "bldg_sign_white", 0.048 * scale, 0.0, 10);
        mb.pop();
    }
    // 3 crystal-clear frameless glass rear panels + 2 cantilevered glass side windbreak wings
    const double glassH = h - 0.42 * scale;
    const double rearW = w * 0.68;
    for (int i = 0; i < 3; ++i) {
        const double px = -hw + 0.20 * scale + (i + 0.5) * (rearW / 3.0);
        mb.addBoxI("bldg_glass_balustrade", (rearW / 3.0) - 0.02 * scale, glassH, 0.026 * scale,
                   px, 0.26 * scale + glassH * 0.5, -hd + 0.09 * scale);
    }
    for (double sx : {-1.0, 1.0}) {
        mb.addBoxI("bldg_glass_balustrade", 0.024 * scale, h - 0.14 * scale, d * 0.88,
                   sx * (hw - 0.03 * scale), (h - 0.14 * scale) * 0.5 + 0.02, 0.0);
    }
    // Low horizontal matte-black rear beam + twin cantilevered folded-steel perch bench seats!
    mb.addBoxI("bldg_matte_black", rearW + 0.08 * scale, 0.13 * scale, 0.06 * scale, -hw + 0.20 * scale + rearW * 0.5, 0.46 * scale, -hd + 0.10 * scale);
    mb.addBoxI("bldg_matte_black", rearW + 0.08 * scale, 0.055 * scale, 0.05 * scale, -hw + 0.20 * scale + rearW * 0.5, 0.18 * scale, -hd + 0.10 * scale);
    for (int s = 0; s < 2; ++s) {
        const double bx = -hw + 0.96 * scale + s * 0.72 * scale;
        mb.addBoxI("bldg_matte_black", 0.64 * scale, 0.032 * scale, 0.34 * scale, bx, 0.42 * scale, -hd + 0.28 * scale);
        mb.addBoxI("bldg_matte_black", 0.026 * scale, 0.18 * scale, 0.32 * scale, bx - 0.31 * scale, 0.48 * scale, -hd + 0.26 * scale);
        mb.addBoxI("bldg_matte_black", 0.026 * scale, 0.18 * scale, 0.32 * scale, bx + 0.31 * scale, 0.48 * scale, -hd + 0.26 * scale);
    }
    // Full-height dark matte-black right-side monolithic timetable & schematic amber route-map panel!
    const double mw = w * 0.26, mx = hw - 0.18 * scale - mw * 0.5;
    mb.addBoxI("bldg_matte_black", mw, h - 0.06 * scale, 0.12 * scale, mx, (h - 0.06 * scale) * 0.5, -hd + 0.11 * scale);
    addTransitMapPanel3D(mb, "bldg_concrete_charred", mx, 1.02 * scale, -hd + 0.175 * scale, mw * 0.80, 1.15 * scale, true, false);
    // Departure timetable rows above map
    for (int r = 0; r < 4; ++r) {
        const double ry = 1.98 * scale - r * 0.072 * scale;
        mb.addBoxI("bldg_sign_white", mw * 0.52, 0.016 * scale, 0.005, mx - mw * 0.10, ry, -hd + 0.18 * scale);
        mb.addBoxI("bldg_wayfind_yellow", mw * 0.14, 0.016 * scale, 0.005, mx + mw * 0.28, ry, -hd + 0.18 * scale);
    }
    mb.pop();
}

// Style B — "Fort Washington": louvered-roof anthracite portal shelter w/ cedar bench & bin (img 7!)
inline void addBusShelterFortWashington(MeshBuilder& mb, double x, double y, double z, double yaw, double scale = 1.0) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    const double w = 3.65 * scale, d = 1.32 * scale, h = 2.48 * scale;
    const double hw = w * 0.5, hd = d * 0.5;
    // Recessed concrete leveling sub-plinth (top at y = -0.006, invisible on flat sidewalks, grounds slopes!)
    mb.addBoxI("bldg_concrete_dark", w + 0.04 * scale, 0.28, d + 0.04 * scale, 0, -0.146, 0);
    // 4 heavy notched dark-anthracite square portal columns w/ bolted base plates
    for (double sx : {-1.0, 1.0}) {
        for (double sz : {-1.0, 1.0}) {
            const double px = sx * (hw - 0.10 * scale), pz = sz * (hd - 0.10 * scale);
            mb.addBoxI("bldg_wall_charcoal", 0.18 * scale, h, 0.14 * scale, px, h * 0.5, pz);
            mb.addBoxI("bldg_matte_black",   0.26 * scale, 0.045 * scale, 0.22 * scale, px, 0.022, pz);
        }
    }
    // Deep sloped anthracite perimeter roof frame + front station nameplate fascia ("Fort Washington")
    mb.addBoxI("bldg_wall_charcoal", w + 0.16 * scale, 0.18 * scale, 0.14 * scale, 0, h - 0.02 * scale,  hd - 0.06 * scale);
    mb.addBoxI("bldg_wall_charcoal", w + 0.16 * scale, 0.14 * scale, 0.14 * scale, 0, h - 0.06 * scale, -hd + 0.06 * scale);
    for (double sx : {-1.0, 0.0, 1.0}) {
        mb.addBoxI("bldg_matte_black", 0.08 * scale, 0.12 * scale, d + 0.08 * scale, sx * (hw - 0.08 * scale), h - 0.02 * scale, 0);
    }
    mb.addBoxI("bldg_sign_white", w * 0.20, 0.038 * scale, 0.014 * scale, hw - 0.56 * scale, h - 0.02 * scale, hd + 0.015 * scale);
    // Signature 26 spaced brushed-aluminum roof brise-soleil louvers!
    const int nLouvers = 26;
    for (int i = 0; i < nLouvers; ++i) {
        const double lx = lerpd(-hw + 0.18 * scale, hw - 0.18 * scale, static_cast<double>(i) / (nLouvers - 1));
        mb.addBoxI("bldg_halo_silver", 0.034 * scale, 0.042 * scale, d - 0.12 * scale, lx, h + 0.055 * scale, 0.0);
    }
    // Solid matte-charcoal 3-panel rear wall w/ crisp hairline seams
    mb.addBoxI("bldg_matte_black", w - 0.16 * scale, h - 0.12 * scale, 0.08 * scale, 0, (h - 0.12 * scale) * 0.5, -hd + 0.06 * scale);
    for (double sx : {-w * 0.16, w * 0.16}) {
        mb.addBoxI("bldg_concrete_dark", 0.014 * scale, h - 0.14 * scale, 0.095 * scale, sx, (h - 0.12 * scale) * 0.5, -hd + 0.06 * scale);
    }
    // Left-side framed vertical black-and-white bus-stop end sign w/ bold white circular bus icon!
    mb.addBoxI("bldg_matte_black", 0.04 * scale, h - 0.30 * scale, d - 0.28 * scale, -hw + 0.10 * scale, h * 0.48, 0.0);
    mb.addBoxI("bldg_sign_white",  0.048 * scale, h - 0.38 * scale, 0.018 * scale, -hw + 0.10 * scale, h * 0.48,  hd - 0.18 * scale);
    mb.addBoxI("bldg_sign_white",  0.048 * scale, h - 0.38 * scale, 0.018 * scale, -hw + 0.10 * scale, h * 0.48, -hd + 0.18 * scale);
    mb.pushTRS({-hw + 0.072 * scale, 1.62 * scale, 0.0}, {0, -kPi * 0.5, 0});
    addDiscRingXY(mb, "bldg_sign_white", 0.14 * scale, 0.165 * scale, 0.0, 14);
    addBusIcon3D(mb, "bldg_sign_white", "bldg_matte_black", 0, 0, 0.004, 0.18 * scale, 0.10 * scale);
    mb.addBoxI("bldg_sign_white", 0.30 * scale, 0.028 * scale, 0.005, 0, -0.26 * scale, 0.004);
    mb.addBoxI("bldg_halo_silver", 0.36 * scale, 0.018 * scale, 0.005, 0, -0.34 * scale, 0.004);
    mb.pop();
    // Cantilevered warm cedar slatted bench + sloped slatted backrest spanning left two bays!
    const double bw = 2.08 * scale, bx = -hw + 0.26 * scale + bw * 0.5;
    for (int i = 0; i < 3; ++i) {
        mb.addBoxI("bldg_timber_warm", bw, 0.038 * scale, 0.115 * scale, bx, 0.44 * scale, -hd + (0.24 + i * 0.13) * scale);
        mb.addBoxI("bldg_timber_warm", bw, 0.115 * scale, 0.038 * scale, bx, (0.56 + i * 0.13) * scale, -hd + (0.16 - i * 0.015) * scale);
    }
    for (double sx : {-0.72, 0.0, 0.72}) {
        mb.addBoxI("bldg_matte_black", 0.06 * scale, 0.08 * scale, 0.42 * scale, bx + sx * scale, 0.39 * scale, -hd + 0.34 * scale);
    }
    // Crisp bright-white backlit rectangular city transit-map display frame on right rear wall!
    const double mx = hw - 0.76 * scale, my = 1.48 * scale;
    mb.addBoxI("bldg_wall_charcoal", 0.92 * scale, 1.06 * scale, 0.05 * scale, mx, my, -hd + 0.11 * scale);
    addTransitMapPanel3D(mb, "bldg_sign_white", mx, my, -hd + 0.14 * scale, 0.80 * scale, 0.94 * scale, false, true);
    // Integrated sleek dark-steel wall-mounted litter bin on right inner return pier!
    mb.addBoxI("bldg_wall_charcoal", 0.28 * scale, 0.62 * scale, 0.24 * scale, hw - 0.26 * scale, 0.52 * scale, 0.08 * scale);
    mb.addBoxI("bldg_concrete_charred", 0.20 * scale, 0.14 * scale, 0.25 * scale, hw - 0.26 * scale, 0.66 * scale, 0.08 * scale);
    mb.pop();
}

// Style C — "Lesnaya Street": sculptural curved Y-branch tree-column cantilever shelter (img 8!)
inline void addBusShelterLesnaya(MeshBuilder& mb, double x, double y, double z, double yaw, double scale = 1.0) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    const double w = 3.95 * scale, d = 1.42 * scale, h = 2.50 * scale;
    const double hw = w * 0.5, hd = d * 0.5;
    // Recessed concrete leveling sub-plinth (top at y = -0.006, compact footprint under columns & lightbox)
    mb.addBoxI("bldg_concrete_dark", w + 0.02 * scale, 0.28, 0.44 * scale, 0, -0.146, -0.18 * scale);
    // 2 dramatic sculptural matte-black curved Y-branch tree columns (flaring forward & back to hold the roof!)
    for (double cx : {-0.52 * scale, 0.92 * scale}) {
        // Vertical lower pier stem
        mb.addBoxI("bldg_matte_black", 0.11 * scale, 1.48 * scale, 0.14 * scale, cx, 0.74 * scale, -0.16 * scale);
        // Forward-sweeping curved upper branch ribbon
        addCurvedRibbonYZ(mb, "bldg_matte_black", cx, 0.095 * scale, 0.075 * scale, {
            {1.35 * scale, -0.16 * scale},
            {1.68 * scale, -0.12 * scale},
            {1.98 * scale,  0.02 * scale},
            {2.22 * scale,  0.24 * scale},
            {2.40 * scale,  0.48 * scale},
        });
        // Rear-sweeping curved upper branch ribbon
        addCurvedRibbonYZ(mb, "bldg_matte_black", cx, 0.095 * scale, 0.075 * scale, {
            {1.35 * scale, -0.16 * scale},
            {1.72 * scale, -0.22 * scale},
            {2.06 * scale, -0.38 * scale},
            {2.40 * scale, -0.58 * scale},
        });
    }
    // Thick crisp matte-black perimeter fascia roof frame enclosing a frosted translucent white-grey skylight!
    mb.addBoxI("bldg_matte_black", w + 0.24 * scale, 0.14 * scale, 0.11 * scale, 0.04 * scale, h,  hd);
    mb.addBoxI("bldg_matte_black", w + 0.24 * scale, 0.14 * scale, 0.11 * scale, 0.04 * scale, h, -hd + 0.04 * scale);
    mb.addBoxI("bldg_matte_black", 0.11 * scale, 0.14 * scale, d + 0.08 * scale, -hw - 0.02 * scale, h, 0.02 * scale);
    mb.addBoxI("bldg_matte_black", 0.11 * scale, 0.14 * scale, d + 0.08 * scale,  hw + 0.10 * scale, h, 0.02 * scale);
    mb.addBoxI("bldg_lens_frosted", w - 0.02 * scale, 0.036 * scale, d - 0.12 * scale, 0.04 * scale, h + 0.01 * scale, 0.02 * scale);
    mb.addBoxI("bldg_matte_black",  w - 0.02 * scale, 0.055 * scale, 0.06 * scale, 0.04 * scale, h - 0.03 * scale, -0.14 * scale);
    mb.addBoxI("bldg_matte_black",  w - 0.02 * scale, 0.055 * scale, 0.06 * scale, 0.04 * scale, h - 0.03 * scale,  0.34 * scale);
    // Crisp white front & left-side station-name fascia bars
    mb.addBoxI("bldg_sign_white", w * 0.24, 0.042 * scale, 0.014 * scale, 0.18 * scale, h, hd + 0.06 * scale);
    mb.addBoxI("bldg_sign_white", 0.014 * scale, 0.038 * scale, d * 0.44, -hw - 0.08 * scale, h, 0.02 * scale);
    // Floating frameless clear rear glass windscreen clamped to the 2 vertical Y-column piers!
    const double gw = 1.32 * scale, gx = 0.20 * scale;
    mb.addBoxI("bldg_glass_balustrade", gw, 1.48 * scale, 0.026 * scale, gx, 1.24 * scale, -0.18 * scale);
    for (double cx : {-0.46 * scale, 0.86 * scale}) {
        mb.addBoxI("bldg_matte_black", 0.09 * scale, 0.05 * scale, 0.07 * scale, cx, 1.72 * scale, -0.17 * scale);
        mb.addBoxI("bldg_matte_black", 0.09 * scale, 0.05 * scale, 0.07 * scale, cx, 0.82 * scale, -0.17 * scale);
    }
    // Floating cantilevered pale-oak contour bench w/ single sleek black curved tubular center armrest loop!
    mb.addBoxI("bldg_oak_pale", 1.56 * scale, 0.065 * scale, 0.44 * scale, gx, 0.46 * scale, 0.08 * scale);
    mb.addBoxI("bldg_matte_black", 1.48 * scale, 0.045 * scale, 0.34 * scale, gx, 0.41 * scale, 0.04 * scale);
    addCurvedRibbonYZ(mb, "bldg_matte_black", gx - 0.12 * scale, 0.028 * scale, 0.028 * scale, {
        {0.49 * scale, -0.04 * scale},
        {0.62 * scale, -0.02 * scale},
        {0.67 * scale,  0.08 * scale},
        {0.62 * scale,  0.18 * scale},
        {0.49 * scale,  0.20 * scale},
    });
    // Tall freestanding left-side illuminated MUPI radial city-map lightbox (thick matte-black bezel!)
    const double lw = 1.06 * scale, lh = 1.76 * scale, lx = -1.24 * scale, ly = 1.10 * scale;
    mb.addBoxI("bldg_matte_black", lw, lh, 0.14 * scale, lx, ly, -0.16 * scale);
    addTransitMapPanel3D(mb, "bldg_sign_white", lx, ly + 0.04 * scale, -0.086 * scale, lw * 0.86, lh * 0.84, false, true);
    mb.pushTRS({lx, ly + 0.04 * scale, -0.234 * scale}, {0, kPi, 0});
    addTransitMapPanel3D(mb, "bldg_sign_white", 0, 0, 0, lw * 0.86, lh * 0.84, false, true);
    mb.pop();
    // Suspended dual-sided dark LED real-time bus arrival box hanging on twin slim rods beneath front-right canopy!
    const double sx = 1.38 * scale, sy = 2.16 * scale, sz = 0.42 * scale;
    mb.addCylinder("bldg_matte_black", 0.012 * scale, 0.012 * scale, 0.28 * scale, 6, sx - 0.22 * scale, 2.34 * scale, sz);
    mb.addCylinder("bldg_matte_black", 0.012 * scale, 0.012 * scale, 0.28 * scale, 6, sx + 0.22 * scale, 2.34 * scale, sz);
    mb.addBoxI("bldg_matte_black", 0.68 * scale, 0.22 * scale, 0.075 * scale, sx, sy, sz);
    for (int r = 0; r < 3; ++r) {
        const double ry = sy + (1 - r) * 0.056 * scale;
        mb.addBoxI("bldg_light_warm", 0.36 * scale, 0.018 * scale, 0.082 * scale, sx - 0.08 * scale, ry, sz);
        mb.addBoxI("bldg_signal_amber", 0.12 * scale, 0.020 * scale, 0.082 * scale, sx + 0.20 * scale, ry, sz);
    }
    mb.pop();
}

// ===========================================================================
// 4. SCULPTURAL STREETLAMPS (Reference Images 10, 11, 12)
// ===========================================================================

// Sculptural warm champagne-silver "Halo" trumpet ring-LED streetlamp (img 12!)
inline void addStreetLampHalo(MeshBuilder& mb, double x, double y, double z, double yaw = 0.0, double h = 4.65) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    const double rBase = 0.088, rNeck = 0.068, rDisc = 0.48, rHaloIn = 0.33;
    const double flareStart = h - 0.56;
    // Recessed cast mounting flange + smooth champagne-silver tapered cylindrical shaft + crisp collar seam
    addLathe(mb, "bldg_matte_black", {{0.16, -0.22}, {0.15, 0.04}, {0.10, 0.08}}, 16);
    addLathe(mb, "bldg_halo_silver", {{rBase, 0.04}, {rNeck, flareStart}}, 20);
    mb.addCylinder("bldg_concrete_dark", rNeck + 0.004, rNeck + 0.004, 0.012, 20, 0, flareStart, 0);
    // Graceful exponential trumpet/mushroom flare sweeping into the wide circular disc underside!
    std::vector<std::pair<double, double>> flare;
    const int steps = 10;
    for (int i = 0; i <= steps; ++i) {
        const double u = static_cast<double>(i) / steps;
        const double r = lerpd(rNeck, rHaloIn, std::pow(u, 2.35));
        const double yy = lerpd(flareStart, h - 0.042, 1.0 - std::pow(1.0 - u, 1.45));
        flare.emplace_back(r, yy);
    }
    addLathe(mb, "bldg_halo_silver", flare, 28, false, -0.15);
    // Continuous vivid glowing warm-white annular LED ring halo recessed on the outer underside perimeter!
    addDiscRingXZ(mb, "bldg_halo_ring", rHaloIn - 0.01, rDisc - 0.008, h - 0.042, 28, true);
    // Razor-thin glowing outer edge band + crisp dark slate-charcoal top cap disc!
    addLathe(mb, "bldg_halo_ring",   {{rDisc, h - 0.042}, {rDisc, h - 0.020}}, 28);
    addLathe(mb, "bldg_matte_black", {{rDisc + 0.004, h - 0.020}, {rDisc + 0.004, h + 0.014}, {rDisc - 0.012, h + 0.022}}, 28);
    addDiscRingXZ(mb, "bldg_matte_black", 0.001, rDisc - 0.012, h + 0.022, 28, false);
    mb.pop();
}

// Sleek minimalist matte-black tapered road-arm luminaire (companion to imgs 10–11 for wide avenues!)
inline void addStreetLampSleekArm(MeshBuilder& mb, double x, double y, double z, double yaw, double h = 6.2, double armL = 1.85) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    addLathe(mb, "bldg_matte_black", {{0.20, -0.22}, {0.19, 0.08}, {0.11, 0.22}, {0.078, 0.28}}, 10);
    mb.addCylinder("bldg_matte_black", 0.078, 0.052, h, 10, 0, h * 0.5, 0);
    mb.addCylinder("bldg_matte_black", 0.062, 0.062, 0.04, 10, 0, h + 0.02, 0);
    // Sleek straight slightly-raked cantilevered arm + razor-thin matte-black architectural LED blade
    mb.addBar4("bldg_matte_black", {0, h - 0.16, 0}, {0, h + 0.18, armL}, 0.036, true);
    mb.addBoxI("bldg_matte_black", 0.28, 0.068, 0.72, 0, h + 0.19, armL + 0.18);
    mb.addBoxI("bldg_light_warm",  0.22, 0.026, 0.58, 0, h + 0.148, armL + 0.18);
    mb.pop();
}

} // namespace frontier::bldg::props

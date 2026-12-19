#pragma once
// ============================================================================
// Frontier Shack Engine v20 — Procedural Salvage Architecture & Props Library
//
// Pure procedural indexed PBR geometry (0 bitmap textures), modeled after the
// ScrapBasin T74/T75/T76 shacks, hero AC condenser, modular props kit, and the
// 7 attached shack/tarp/salvage-vehicle reference sheets.
// ============================================================================

#include "shack_cloth_sim.hpp"
#include "bldg_materials.hpp"
#include <array>
#include <functional>

namespace frontier::shack {

using HeightFn = std::function<double(double, double)>;

inline double flatZero(double, double) { return 0.0; }

// Curated T74 oxidized salvage metal pool & T76 vibrant weathered metal pool
inline constexpr const char* kT74WallMetal[10] = {
    "bldg_tin_galv", "bldg_tin_rust", "bldg_tin_sienna", "bldg_tin_teal",
    "bldg_tin_slate", "bldg_tin_olive", "bldg_tin_oxblood", "bldg_tin_ochre",
    "bldg_tin_chalk", "bldg_tin_rust_dark"
};
inline constexpr const char* kT74RoofMetal[6] = {
    "bldg_tin_rust_dark", "bldg_tin_rust", "bldg_tin_sienna",
    "bldg_tin_galv", "bldg_tin_oxblood", "bldg_tin_slate"
};
inline constexpr const char* kT76VibrantMetal[8] = {
    "bldg_iso_cyan", "bldg_iso_teal", "bldg_iso_crimson", "bldg_iso_orange",
    "bldg_iso_mustard", "bldg_iso_mint", "bldg_tin_chalk", "bldg_tin_slate"
};
inline constexpr const char* kWoodPool[4] = {
    "bldg_wood_drift", "bldg_wood_sun", "bldg_wood_dark", "bldg_wood_ply"
};

// Emit a rectangular timber/steel beam strictly between world/local points p0 and p1
inline void addBeam(MeshBuilder& mb, const std::string& mat, Vec3 p0, Vec3 p1, double w, double h) {
    const Vec3 d = p1 - p0;
    const double len = length(d);
    if (len < 1e-5) return;
    const Vec3 fwd = d * (1.0 / len);
    const Vec3 upRef = (std::abs(fwd.y) > 0.94) ? Vec3{1, 0, 0} : Vec3{0, 1, 0};
    const Vec3 right = normalize(cross(upRef, fwd)) * (w * 0.5);
    const Vec3 up = normalize(cross(fwd, right)) * (h * 0.5);
    const Vec3 a0 = p0 - right - up, a1 = p0 + right - up, a2 = p0 + right + up, a3 = p0 - right + up;
    const Vec3 b0 = p1 - right - up, b1 = p1 + right - up, b2 = p1 + right + up, b3 = p1 - right + up;
    mb.addQuad4(mat, a0, b0, b1, a1);
    mb.addQuad4(mat, a1, b1, b2, a2);
    mb.addQuad4(mat, a2, b2, b3, a3);
    mb.addQuad4(mat, a3, b3, b0, a0);
    mb.addQuad4(mat, a0, a1, a2, a3);
    mb.addQuad4(mat, b0, b3, b2, b1);
}

// Smooth revolved surface around +Y (profile = vector of (radius, y))
inline void addRevolveY(MeshBuilder& mb, const std::string& mat,
                        const std::vector<std::pair<double, double>>& prof,
                        int segs = 20, bool smooth = true, bool capTop = false, bool capBot = false) {
    const int m = static_cast<int>(prof.size());
    if (m < 2 || segs < 3) return;
    if (!smooth) {
        for (int j = 0; j + 1 < m; ++j) {
            const double r0 = prof[j].first, y0 = prof[j].second;
            const double r1 = prof[j + 1].first, y1 = prof[j + 1].second;
            for (int i = 0; i < segs; ++i) {
                const double a0 = kTwoPi * (static_cast<double>(i) / segs);
                const double a1 = kTwoPi * (static_cast<double>((i + 1) % segs) / segs);
                mb.addQuad4(mat,
                            {std::cos(a0) * r0, y0, std::sin(a0) * r0},
                            {std::cos(a0) * r1, y1, std::sin(a0) * r1},
                            {std::cos(a1) * r1, y1, std::sin(a1) * r1},
                            {std::cos(a1) * r0, y0, std::sin(a1) * r0});
            }
        }
        return;
    }
    const Mat4& M = mb.top();
    const Vec3 orig = M.transformPoint({0, 0, 0});
    auto& bk = mb.bucket(mat);
    const uint32_t base = static_cast<uint32_t>(bk.positions.size() / 3);
    std::vector<double> nr(m), ny(m);
    for (int j = 0; j < m; ++j) {
        const int j0 = std::max(0, j - 1), j1 = std::min(m - 1, j + 1);
        const double dr = prof[j1].first - prof[j0].first;
        const double dy = prof[j1].second - prof[j0].second;
        const double l = std::max(1e-8, std::hypot(dr, dy));
        nr[j] = dy / l;
        ny[j] = -dr / l;
    }
    for (int j = 0; j < m; ++j) {
        const double r = prof[j].first, y = prof[j].second;
        for (int i = 0; i <= segs; ++i) {
            const double a = kTwoPi * (static_cast<double>(i) / segs);
            const double ca = std::cos(a), sa = std::sin(a);
            const Vec3 wp = M.transformPoint({ca * r, y, sa * r});
            const Vec3 wn = normalize(M.transformPoint({ca * nr[j], ny[j], sa * nr[j]}) - orig);
            bk.pushVertex(wp, wn);
        }
    }
    const int stride = segs + 1;
    for (int j = 0; j + 1 < m; ++j) {
        for (int i = 0; i < segs; ++i) {
            const uint32_t a = base + static_cast<uint32_t>(j * stride + i);
            const uint32_t b = base + static_cast<uint32_t>((j + 1) * stride + i);
            const uint32_t c = base + static_cast<uint32_t>((j + 1) * stride + i + 1);
            const uint32_t d = base + static_cast<uint32_t>(j * stride + i + 1);
            bk.indices.push_back(a); bk.indices.push_back(b); bk.indices.push_back(c);
            bk.indices.push_back(a); bk.indices.push_back(c); bk.indices.push_back(d);
        }
    }
    if (capTop && prof.back().first > 1e-4) {
        std::vector<Vec3> pts;
        for (int i = segs - 1; i >= 0; --i) {
            const double a = kTwoPi * (static_cast<double>(i) / segs);
            pts.push_back({std::cos(a) * prof.back().first, prof.back().second, std::sin(a) * prof.back().first});
        }
        mb.addPolyFan(mat, pts);
    }
    if (capBot && prof.front().first > 1e-4) {
        std::vector<Vec3> pts;
        for (int i = 0; i < segs; ++i) {
            const double a = kTwoPi * (static_cast<double>(i) / segs);
            pts.push_back({std::cos(a) * prof.front().first, prof.front().second, std::sin(a) * prof.front().first});
        }
        mb.addPolyFan(mat, pts);
    }
}

// Smooth torus ring lying in XZ plane (center at 0,0,0)
inline void addTorusXZ(MeshBuilder& mb, const std::string& mat, double R, double r, int segU = 18, int segV = 10) {
    const Mat4& M = mb.top();
    const Vec3 orig = M.transformPoint({0, 0, 0});
    auto& bk = mb.bucket(mat);
    const uint32_t base = static_cast<uint32_t>(bk.positions.size() / 3);
    for (int i = 0; i <= segU; ++i) {
        const double u = kTwoPi * (static_cast<double>(i) / segU);
        const double cu = std::cos(u), su = std::sin(u);
        for (int j = 0; j <= segV; ++j) {
            const double v = kTwoPi * (static_cast<double>(j) / segV);
            const double cv = std::cos(v), sv = std::sin(v);
            const Vec3 p{(R + r * cv) * cu, r * sv, (R + r * cv) * su};
            const Vec3 n{cv * cu, sv, cv * su};
            bk.pushVertex(M.transformPoint(p), normalize(M.transformPoint(n) - orig));
        }
    }
    const int st = segV + 1;
    for (int i = 0; i < segU; ++i) {
        for (int j = 0; j < segV; ++j) {
            const uint32_t a = base + static_cast<uint32_t>(i * st + j);
            const uint32_t b = base + static_cast<uint32_t>((i + 1) * st + j);
            const uint32_t c = base + static_cast<uint32_t>((i + 1) * st + j + 1);
            const uint32_t d = base + static_cast<uint32_t>(i * st + j + 1);
            bk.indices.push_back(a); bk.indices.push_back(c); bk.indices.push_back(b);
            bk.indices.push_back(a); bk.indices.push_back(d); bk.indices.push_back(c);
        }
    }
}

// ===========================================================================
// True Warped Sinusoidal / Box-Rib Corrugated Sheet (XY plane, normal +Z!)
// Centered at (0,0,0), spanning x in [-w/2, +w/2], y in [-h/2, +h/2].
// Includes subtle belly bow + random peeled-up corner curl (T74 style!).
// Optional vertex-Y clipping function yMaxFn(x) / yMinFn(x) for clean gables & valleys!
// ===========================================================================
inline void addCorrugatedSheet(MeshBuilder& mb, const std::string& mat,
                               double w, double h, bool horizontal = false,
                               bool boxRib = false, double ribPitch = 0.145, double ribDepth = 0.028,
                               double bow = 0.014, double curl = 0.018, uint64_t seed = 42) {
    if (w < 0.04 || h < 0.04) return;
    Rng rng(seed);
    const double spanU = horizontal ? h : w;
    const double spanV = horizontal ? w : h;
    const int ribs = std::max(2, static_cast<int>(std::round(spanU / ribPitch)));
    const int nu = std::min(44, ribs * (boxRib ? 4 : 4));
    const int nv = std::max(2, std::min(5, static_cast<int>(std::round(spanV / 0.55))));
    const double c00 = rng.uniform(-0.3, 0.7) * curl;
    const double c10 = rng.uniform(-0.3, 0.7) * curl;
    const double c01 = rng.uniform(-0.3, 0.7) * curl;
    const double c11 = rng.uniform(-0.3, 0.7) * curl;
    const double ph = rng.uniform(0.0, kTwoPi);

    auto ribZ = [&](double tu) -> double {
        if (!boxRib) return (0.5 + 0.5 * std::sin(tu * ribs * kTwoPi + ph)) * ribDepth;
        const double f = std::fmod(tu * ribs, 1.0);
        if (f < 0.22 || f > 0.84) return 0.0;
        if (f < 0.34) return ((f - 0.22) / 0.12) * ribDepth;
        if (f < 0.72) return ribDepth;
        return ((0.84 - f) / 0.12) * ribDepth;
    };

    const int n = (nu + 1) * (nv + 1);
    std::vector<Vec3> pts(n), nrm(n, {0, 0, 0});
    auto at = [&](int i, int j) { return j * (nu + 1) + i; };
    for (int j = 0; j <= nv; ++j) {
        const double tv = static_cast<double>(j) / nv;
        const double v = (tv - 0.5) * spanV;
        for (int i = 0; i <= nu; ++i) {
            const double tu = static_cast<double>(i) / nu;
            const double u = (tu - 0.5) * spanU;
            const double belly = std::sin(tu * kPi) * std::sin(tv * kPi) * bow;
            const double cLift = (1 - tu) * (1 - tv) * c00 + tu * (1 - tv) * c10
                               + (1 - tu) * tv * c01       + tu * tv * c11;
            const double z = ribZ(tu) + belly + cLift;
            pts[at(i, j)] = horizontal ? Vec3{v, u, z} : Vec3{u, v, z};
        }
    }
    for (int j = 0; j < nv; ++j) {
        for (int i = 0; i < nu; ++i) {
            const int a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
            const Vec3 f1 = cross(pts[b] - pts[a], pts[c] - pts[a]);
            const Vec3 f2 = cross(pts[c] - pts[a], pts[d] - pts[a]);
            nrm[a] += f1 + f2; nrm[b] += f1; nrm[c] += f1 + f2; nrm[d] += f2;
        }
    }
    const Mat4& M = mb.top();
    const Vec3 orig = M.transformPoint({0, 0, 0});
    auto& bk = mb.bucket(mat);
    const uint32_t base = static_cast<uint32_t>(bk.positions.size() / 3);
    for (int k = 0; k < n; ++k) {
        const Vec3 wp = M.transformPoint(pts[k]);
        const Vec3 ln = (lengthSq(nrm[k]) > 1e-12) ? normalize(nrm[k]) : Vec3{0, 0, 1};
        bk.pushVertex(wp, normalize(M.transformPoint(ln) - orig));
    }
    for (int j = 0; j < nv; ++j) {
        for (int i = 0; i < nu; ++i) {
            const uint32_t a = base + static_cast<uint32_t>(at(i, j));
            const uint32_t b = base + static_cast<uint32_t>(at(i + 1, j));
            const uint32_t c = base + static_cast<uint32_t>(at(i + 1, j + 1));
            const uint32_t d = base + static_cast<uint32_t>(at(i, j + 1));
            bk.indices.push_back(a); bk.indices.push_back(b); bk.indices.push_back(c);
            bk.indices.push_back(a); bk.indices.push_back(c); bk.indices.push_back(d);
        }
    }
}

// Individual weathered horizontal or vertical timber plank strip patch (XY plane, normal +Z)
inline void addPlankPatch(MeshBuilder& mb, double w, double h, bool vertical, uint64_t seed) {
    if (w < 0.05 || h < 0.05) return;
    Rng rng(seed);
    const double pw = 0.145;
    const double gap = 0.012;
    const int cnt = std::max(1, static_cast<int>(std::round((vertical ? w : h) / pw)));
    const double step = (vertical ? w : h) / cnt;
    const char* baseM = rng.pick(kWoodPool);
    for (int i = 0; i < cnt; ++i) {
        const char* m = (rng.uniform() < 0.72) ? baseM : rng.pick(kWoodPool);
        const double thick = rng.uniform(0.018, 0.028);
        const double zOff = rng.uniform(0.0, 0.008);
        const double pos = -(vertical ? w : h) * 0.5 + (i + 0.5) * step;
        if (vertical) mb.addBoxI(m, step - gap, h - 0.006, thick, pos, 0, thick * 0.5 + zOff);
        else          mb.addBoxI(m, w - 0.006, step - gap, thick, 0, pos, thick * 0.5 + zOff);
    }
}

// ===========================================================================
// Salvage Windows, Doors & Patchwork Walls (T74/T75/T76 style!)
// ===========================================================================
struct WallOpening {
    double cx, cy, w, h; // centered relative to wall bottom-center (x in [-W/2, W/2], y in [0, H])
    bool isDoor;
    int style; // door: 0=Z-plank, 1=steel, 2=painted, 3=open curtain; win: 0=barred, 1=shuttered, 2=boarded, 3=awning yellow
    const char* tintMat = "bldg_wood_sun";
};

inline void addShackWindow(MeshBuilder& mb, double w, double h, int style, uint64_t seed) {
    // Centered at (0,0,0), outward normal +Z
    const char* frameM = (style == 3) ? "bldg_wayfind_yellow" : "bldg_wood_dark";
    const double ft = 0.065, fd = 0.11;
    // Recessed dark interior room backing + faint warm glass pane
    mb.addBoxI("bldg_interior_dark", w - 0.04, h - 0.04, 0.03, 0, 0, -0.05);
    if (style != 2) mb.addBoxI("bldg_glass_dark", w - 0.08, h - 0.08, 0.014, 0, 0, -0.015);
    // Outer perimeter timber/metal frame + overhanging drip sill
    mb.addBoxI(frameM, w + 0.14, ft, fd + 0.03, 0,  h * 0.5, 0.02);
    mb.addBoxI(frameM, w + 0.16, ft, fd + 0.05, 0, -h * 0.5, 0.03);
    mb.addBoxI(frameM, ft, h, fd, -w * 0.5, 0, 0.015);
    mb.addBoxI(frameM, ft, h, fd,  w * 0.5, 0, 0.015);
    if (style == 0 || style == 1) {
        // Security rebar grid (authentic T74/T76 barred window!)
        const int nv = std::max(3, static_cast<int>(std::round(w / 0.14)));
        for (int i = 1; i < nv; ++i) {
            const double bx = -w * 0.5 + w * (static_cast<double>(i) / nv);
            mb.addCylinder("bldg_tin_rust_dark", 0.009, 0.009, h - 0.04, 6, bx, 0, 0.025);
        }
        mb.addBoxI("bldg_tin_rust_dark", w - 0.04, 0.020, 0.018, 0, -h * 0.14, 0.026);
        mb.addBoxI("bldg_tin_rust_dark", w - 0.04, 0.020, 0.018, 0,  h * 0.22, 0.026);
        mb.addBoxI(frameM, 0.045, h - 0.04, 0.045, 0, 0, 0.005); // center mullion
    }
    if (style == 1) {
        // Hinged weathered twin timber plank shutters swung open on both sides!
        for (double sx : {-1.0, 1.0}) {
            mb.pushTRS({sx * (w * 0.5 + 0.03), 0, 0.05}, {0, sx * -0.25, 0});
            mb.pushTranslate(sx * (w * 0.24), 0, 0);
            addPlankPatch(mb, w * 0.46, h - 0.04, true, seed + (sx > 0 ? 11 : 23));
            mb.addBoxI("bldg_wood_dark", w * 0.46, 0.05, 0.035, 0,  h * 0.28, 0.025);
            mb.addBoxI("bldg_wood_dark", w * 0.46, 0.05, 0.035, 0, -h * 0.28, 0.025);
            mb.pop(); mb.pop();
        }
    } else if (style == 2) {
        // Boarded-up solid salvage backing + overlapping crooked planks (no hollow slits!)
        mb.addBoxI("bldg_wood_dark", w - 0.02, h - 0.02, 0.028, 0, 0, 0.008);
        Rng rng(seed);
        for (int i = 0; i < 5; ++i) {
            const double py = -h * 0.38 + i * (h * 0.19);
            mb.pushTRS({rng.uniform(-0.02, 0.02), py, 0.042 + i * 0.004}, {0, 0, rng.uniform(-0.14, 0.14)});
            mb.addBoxI(rng.pick(kWoodPool), w + 0.14, h * 0.22 + 0.02, 0.024, 0, 0, 0);
            mb.pop();
        }
    } else if (style == 3) {
        // Propped-open hinged yellow-framed awning window (Ref 5 watchtower!)
        mb.pushTRS({0, h * 0.46, 0.05}, {-0.58, 0, 0});
        mb.addBoxI("bldg_glass_lobby", w - 0.10, h * 0.88, 0.016, 0, -h * 0.46, 0);
        mb.addBoxI("bldg_wayfind_yellow", w - 0.04, 0.05, 0.04, 0, -h * 0.02, 0);
        mb.addBoxI("bldg_wayfind_yellow", w - 0.04, 0.05, 0.04, 0, -h * 0.90, 0);
        mb.addBoxI("bldg_wayfind_yellow", 0.05, h * 0.90, 0.04, -w * 0.47, -h * 0.46, 0);
        mb.addBoxI("bldg_wayfind_yellow", 0.05, h * 0.90, 0.04,  w * 0.47, -h * 0.46, 0);
        mb.pop();
        for (double sx : {-0.44, 0.44}) {
            addBeam(mb, "bldg_wood_dark", {sx * w, -h * 0.42, 0.04}, {sx * w, -h * 0.24, 0.44}, 0.022, 0.022);
        }
    }
}

inline void addShackDoor(MeshBuilder& mb, double w, double h, int style, const char* tintMat, uint64_t seed) {
    // Centered at (0,0,0), bottom at -h/2, outward normal +Z
    const double ft = 0.075, fd = 0.115;
    mb.addBoxI("bldg_interior_dark", w - 0.04, h - 0.04, 0.03, 0, 0, -0.055);
    mb.addBoxI("bldg_wood_dark", w + 0.16, ft, fd + 0.03, 0, h * 0.5, 0.02);
    mb.addBoxI("bldg_wood_dark", ft, h, fd, -w * 0.5, 0, 0.015);
    mb.addBoxI("bldg_wood_dark", ft, h, fd,  w * 0.5, 0, 0.015);
    if (style == 0 || style == 2) {
        // Z-braced plank door w/ twin iron strap hinges (T74!)
        const char* dm = (style == 2) ? tintMat : "bldg_wood_sun";
        mb.addBoxI(dm, w - 0.04, h - 0.04, 0.034, 0, 0, 0.004);
        for (int i = -2; i <= 2; ++i) {
            mb.addBoxI("bldg_wood_dark", 0.008, h - 0.05, 0.038, i * (w * 0.16), 0, 0.004);
        }
        for (double sy : {-0.32, 0.0, 0.32}) {
            mb.addBoxI(dm, w - 0.08, 0.085, 0.024, 0, sy * h, 0.028);
        }
        addBeam(mb, dm, {-w * 0.38, -h * 0.02, 0.032}, {w * 0.36, h * 0.30, 0.032}, 0.075, 0.022);
        addBeam(mb, dm, {w * 0.36, -h * 0.30, 0.032}, {-w * 0.38, -h * 0.02, 0.032}, 0.075, 0.022);
        // Iron strap hinges + latch
        for (double sy : {-0.32, 0.32}) {
            mb.addBoxI("bldg_tin_rust_dark", 0.24, 0.036, 0.012, w * 0.28, sy * h, 0.044);
        }
        mb.addBoxI("bldg_matte_black", 0.08, 0.028, 0.04, -w * 0.34, -0.04, 0.042);
    } else if (style == 1) {
        // Flush corrugated steel / plywood container door w/ small peep louver (T76!)
        mb.addBoxI(tintMat, w - 0.04, h - 0.04, 0.036, 0, 0, 0.005);
        mb.addBoxI("bldg_tin_rust_dark", w * 0.42, 0.20, 0.018, 0, h * 0.24, 0.028);
        mb.addBoxI("bldg_halo_silver", 0.11, 0.024, 0.042, -w * 0.32, -0.05, 0.032);
    } else {
        // Dark open doorway w/ XPBD-simulated draped cloth curtain (Ref 1!)
        addSimClothesItem(mb, tintMat, {-w * 0.42, h * 0.44, 0.02}, {w * 0.24, h * 0.44, 0.02},
                          h * 0.86, false, {0.4, 0, -0.5}, seed);
    }
}

// Build a patchwork wall lying in XY plane, x in [-W/2, +W/2], y in [0, H], facing +Z.
// Automatically skips door/window opening rectangles and builds mixed warped corrugated tin & planks!
inline void addPatchworkWall(MeshBuilder& mb, double W, double H,
                             const std::vector<WallOpening>& openings,
                             bool vibrant, double woodFrac, bool timberInside, uint64_t seed) {
    Rng rng(seed);
    // Solid dark recessed backing so no gaps leak light through sheet seams
    mb.addBoxI("bldg_interior_dark", W - 0.06, H - 0.06, 0.03, 0, H * 0.5, -0.045);
    // Exposed timber corner posts, bottom plate, top plate & mid-girt (T74 style)
    const double zFr = timberInside ? -0.035 : 0.018;
    const double ft = 0.085;
    mb.addBoxI("bldg_wood_dark", ft, H, ft, -W * 0.5 + ft * 0.5, H * 0.5, zFr);
    mb.addBoxI("bldg_wood_dark", ft, H, ft,  W * 0.5 - ft * 0.5, H * 0.5, zFr);
    mb.addBoxI("bldg_wood_dark", W, ft, ft, 0, ft * 0.5, zFr);
    mb.addBoxI("bldg_wood_dark", W, ft, ft, 0, H - ft * 0.5, zFr);

    // Split wall into a crisp rectangular grid aligned with all opening boundaries + random seams!
    std::vector<double> xs{-W * 0.5, W * 0.5};
    std::vector<double> ys{0.0, H};
    for (const auto& op : openings) {
        xs.push_back(std::max(-W * 0.5, op.cx - op.w * 0.5));
        xs.push_back(std::min( W * 0.5, op.cx + op.w * 0.5));
        ys.push_back(std::max(0.0, op.cy - op.h * 0.5));
        ys.push_back(std::min(H,   op.cy + op.h * 0.5));
    }
    const int extraX = std::max(2, static_cast<int>(std::round(W / 1.05)));
    for (int i = 1; i < extraX; ++i) {
        const double x = -W * 0.5 + W * (static_cast<double>(i) / extraX) + rng.uniform(-0.16, 0.16);
        bool ok = true;
        for (double ex : xs) if (std::abs(ex - x) < 0.28) ok = false;
        if (ok) xs.push_back(x);
    }
    const double midY = H * rng.uniform(0.42, 0.58);
    {
        bool ok = true;
        for (double ey : ys) if (std::abs(ey - midY) < 0.28) ok = false;
        if (ok) ys.push_back(midY);
    }
    std::sort(xs.begin(), xs.end());
    std::sort(ys.begin(), ys.end());

    for (size_t ix = 0; ix + 1 < xs.size(); ++ix) {
        for (size_t iy = 0; iy + 1 < ys.size(); ++iy) {
            const double cx = 0.5 * (xs[ix] + xs[ix + 1]);
            const double cy = 0.5 * (ys[iy] + ys[iy + 1]);
            const double cw = xs[ix + 1] - xs[ix];
            const double ch = ys[iy + 1] - ys[iy];
            if (cw < 0.08 || ch < 0.08) continue;
            bool insideOp = false;
            for (const auto& op : openings) {
                if (std::abs(cx - op.cx) < op.w * 0.48 && std::abs(cy - op.cy) < op.h * 0.48) {
                    insideOp = true; break;
                }
            }
            if (insideOp) continue;
            const double zSheet = rng.uniform(0.008, 0.022);
            mb.pushTranslate(cx, cy, zSheet);
            if (rng.uniform() < woodFrac) {
                addPlankPatch(mb, cw + 0.015, ch + 0.015, rng.uniform() < 0.35, rng.nextU64());
            } else {
                const char* m = vibrant ? rng.pick(kT76VibrantMetal) : rng.pick(kT74WallMetal);
                addCorrugatedSheet(mb, m, cw + 0.025, ch + 0.025, rng.uniform() < 0.28,
                                   rng.uniform() < 0.30, 0.14, 0.024, 0.011, 0.016, rng.nextU64());
            }
            mb.pop();
        }
    }
    for (const auto& op : openings) {
        mb.pushTranslate(op.cx, op.cy, 0.015);
        if (op.isDoor) addShackDoor(mb, op.w, op.h, op.style, op.tintMat, rng.nextU64());
        else           addShackWindow(mb, op.w, op.h, op.style, rng.nextU64());
        mb.pop();
    }
}

// ===========================================================================
// Stilt Platform, Stairs, Railings & Roof Assemblies
// ===========================================================================
// braceMode: 0 = knee braces (T74), 1 = V-braces, 2 = X-braces (T75 tall), 3 = squat stub blocks
inline void addStiltPlatform(MeshBuilder& mb, double x0, double x1, double z0, double z1,
                             double deckY, const HeightFn& hfn, int braceMode, uint64_t seed) {
    Rng rng(seed);
    const double W = x1 - x0, D = z1 - z0;
    const int nx = std::max(2, static_cast<int>(std::round(W / 1.75)) + 1);
    const int nz = std::max(2, static_cast<int>(std::round(D / 1.75)) + 1);
    std::vector<double> xs(nx), zs(nz);
    for (int i = 0; i < nx; ++i) xs[i] = x0 + 0.14 + (W - 0.28) * (static_cast<double>(i) / (nx - 1));
    for (int j = 0; j < nz; ++j) zs[j] = z0 + 0.14 + (D - 0.28) * (static_cast<double>(j) / (nz - 1));

    // Bearer beams along X, transverse joists along Z, and spaced plank decking!
    const double bY = deckY - 0.16;
    for (double z : zs) mb.addBoxI("bldg_wood_dark", W + 0.10, 0.14, 0.11, 0.5 * (x0 + x1), bY, z);
    const int nJoist = std::max(4, static_cast<int>(std::round(W / 0.48)));
    for (int i = 0; i <= nJoist; ++i) {
        const double x = x0 + W * (static_cast<double>(i) / nJoist);
        mb.addBoxI("bldg_wood_drift", 0.065, 0.09, D + 0.14, x, deckY - 0.055, 0.5 * (z0 + z1));
    }
    const int nPlank = std::max(6, static_cast<int>(std::round(D / 0.17)));
    const double ps = D / nPlank;
    for (int j = 0; j < nPlank; ++j) {
        const double z = z0 + (j + 0.5) * ps;
        mb.addBoxI(rng.uniform() < 0.78 ? "bldg_wood_drift" : "bldg_wood_sun",
                   W + 0.16, 0.032, ps - 0.012, 0.5 * (x0 + x1), deckY, z);
    }

    // Stilt posts + concrete footing pads seated strictly into hfn(x, z)
    for (int i = 0; i < nx; ++i) {
        for (int j = 0; j < nz; ++j) {
            const double x = xs[i], z = zs[j];
            const double gy = hfn(x, z);
            const double ph = bY - gy;
            if (ph < 0.06) continue;
            // Concrete footing pad (embedded -0.10 m into sand/slope!)
            mb.addBoxI("bldg_concrete_raw", 0.34, 0.22, 0.34, x, gy + 0.01, z);
            mb.addBoxI("bldg_wood_dark", 0.13, ph, 0.13, x, gy + ph * 0.5, z);
            if (ph > 0.65 && braceMode != 3) {
                mb.addBoxI("bldg_wood_drift", 0.17, 0.07, 0.17, x, bY - 0.10, z); // timber collar
            }
        }
    }
    // Perimeter bracing (knee / V / X)
    auto braceSpan = [&](double ax, double az, double bx, double bz) {
        const double ga = hfn(ax, az) + 0.12, gb = hfn(bx, bz) + 0.12;
        const double ha = bY - ga, hb = bY - gb;
        if (std::min(ha, hb) < 0.55) return;
        const double mx = 0.5 * (ax + bx), mz = 0.5 * (az + bz);
        if (braceMode == 0) {
            addBeam(mb, "bldg_wood_drift", {ax, bY - std::min(0.68, ha * 0.6), az}, {ax + (bx - ax) * 0.38, bY - 0.04, az + (bz - az) * 0.38}, 0.065, 0.065);
            addBeam(mb, "bldg_wood_drift", {bx, bY - std::min(0.68, hb * 0.6), bz}, {bx + (ax - bx) * 0.38, bY - 0.04, bz + (az - bz) * 0.38}, 0.065, 0.065);
        } else if (braceMode == 1) {
            addBeam(mb, "bldg_wood_drift", {mx, bY - 0.05, mz}, {ax, ga + 0.05, az}, 0.065, 0.065);
            addBeam(mb, "bldg_wood_drift", {mx, bY - 0.05, mz}, {bx, gb + 0.05, bz}, 0.065, 0.065);
        } else if (braceMode == 2) {
            addBeam(mb, "bldg_wood_drift", {ax, ga + 0.06, az}, {bx, bY - 0.06, bz}, 0.062, 0.062);
            addBeam(mb, "bldg_wood_drift", {bx, gb + 0.06, bz}, {ax, bY - 0.06, az}, 0.062, 0.062);
        }
    };
    for (int i = 0; i + 1 < nx; ++i) {
        braceSpan(xs[i], zs.front(), xs[i + 1], zs.front());
        braceSpan(xs[i], zs.back(),  xs[i + 1], zs.back());
    }
    for (int j = 0; j + 1 < nz; ++j) {
        braceSpan(xs.front(), zs[j], xs.front(), zs[j + 1]);
        braceSpan(xs.back(),  zs[j], xs.back(),  zs[j + 1]);
    }
}

inline void addStairRun(MeshBuilder& mb, Vec3 topCenter, Vec3 botCenter, double width,
                        bool steel, const char* railMat = "bldg_wayfind_yellow", bool railL = false, bool railR = false) {
    const Vec3 d = botCenter - topCenter;
    const double horiz = std::hypot(d.x, d.z);
    const double rise = topCenter.y - botCenter.y;
    if (horiz < 0.1 || rise < 0.12) return;
    const Vec3 fwd{d.x / horiz, 0, d.z / horiz};
    const Vec3 rt{-fwd.z, 0, fwd.x};
    const char* strM = steel ? "bldg_tin_rust_dark" : "bldg_wood_dark";
    const char* trdM = steel ? "bldg_tin_galv"      : "bldg_wood_drift";
    const double hw = width * 0.5;
    addBeam(mb, strM, topCenter - rt * hw, botCenter - rt * hw, steel ? 0.045 : 0.065, steel ? 0.12 : 0.16);
    addBeam(mb, strM, topCenter + rt * hw, botCenter + rt * hw, steel ? 0.045 : 0.065, steel ? 0.12 : 0.16);
    const int steps = std::max(2, static_cast<int>(std::round(rise / 0.21)));
    for (int i = 1; i <= steps; ++i) {
        const double t = static_cast<double>(i) / (steps + 1);
        const Vec3 p = topCenter * (1.0 - t) + botCenter * t;
        addBeam(mb, trdM, p - rt * (hw - 0.02), p + rt * (hw - 0.02), 0.23, 0.036);
    }
    auto addRail = [&](double sgn) {
        const Vec3 off = rt * (sgn * hw);
        addBeam(mb, railMat, topCenter + off + Vec3{0, 0.90, 0}, botCenter + off + Vec3{0, 0.90, 0}, 0.026, 0.026);
        addBeam(mb, railMat, topCenter + off + Vec3{0, 0.48, 0}, botCenter + off + Vec3{0, 0.48, 0}, 0.020, 0.020);
        for (int i = 0; i <= 3; ++i) {
            const double t = i / 3.0;
            const Vec3 p = topCenter * (1.0 - t) + botCenter * t + off;
            addBeam(mb, railMat, p, p + Vec3{0, 0.92, 0}, 0.024, 0.024);
        }
    };
    if (railL) addRail(-1.0);
    if (railR) addRail( 1.0);
}

inline void addRailing(MeshBuilder& mb, Vec3 a, Vec3 b, double h, const char* mat, bool timber = false) {
    const double len = length(b - a);
    if (len < 0.15) return;
    const double t = timber ? 0.048 : 0.026;
    const int posts = std::max(2, static_cast<int>(std::round(len / 1.05)) + 1);
    for (int i = 0; i < posts; ++i) {
        const double u = static_cast<double>(i) / (posts - 1);
        const Vec3 p = a * (1.0 - u) + b * u;
        addBeam(mb, mat, p, p + Vec3{0, h, 0}, t, t);
    }
    addBeam(mb, mat, a + Vec3{0, h, 0}, b + Vec3{0, h, 0}, t, t);
    addBeam(mb, mat, a + Vec3{0, h * 0.50, 0}, b + Vec3{0, h * 0.50, 0}, t * 0.85, t * 0.85);
}

// Exact centerplane Y of a shed roof centered at (yMid, cz) sloping down toward +Z by pitchDeg
inline double shedRoofY(double yMid, double cz, double pitchDeg, double z) {
    return yMid - (z - cz) * std::tan(pitchDeg * kPi / 180.0);
}

// Compute roof centerplane yMid so the low wall plate edge at lowEdgeZ sits cleanly at boxTopY + clearance
inline double shedRoofYMidForBox(double boxTopY, double boxCz, double boxD,
                                 double roofCz, double pitchDeg, double clearance = 0.065) {
    const double rad = pitchDeg * kPi / 180.0;
    const double lowZ = (pitchDeg >= 0.0) ? (boxCz + boxD * 0.5) : (boxCz - boxD * 0.5);
    return (boxTopY + clearance) + (lowZ - roofCz) * std::tan(rad);
}

// Sloped shed roof centered at (cx, yMid, cz) in XZ, width along X, depth along Z, sloping down toward +Z by pitchDeg
inline void addShedRoof(MeshBuilder& mb, double cx, double yMid, double cz,
                        double W, double D, double pitchDeg, bool vibrant, uint64_t seed) {
    Rng rng(seed);
    const double rad = pitchDeg * kPi / 180.0;
    mb.pushTRS({cx, yMid, cz}, {rad, 0, 0});
    // Exposed timber rafters running along Z + transverse purlins
    const int nRaf = std::max(4, static_cast<int>(std::round(W / 0.68)));
    for (int i = 0; i <= nRaf; ++i) {
        const double rx = -W * 0.5 + 0.12 + (W - 0.24) * (static_cast<double>(i) / nRaf);
        mb.addBoxI("bldg_wood_dark", 0.068, 0.11, D + 0.04, rx, -0.06, 0);
    }
    for (double pz : {-D * 0.36, 0.0, D * 0.36}) {
        mb.addBoxI("bldg_wood_drift", W - 0.02, 0.055, 0.065, 0, 0.012, pz);
    }
    // Overlapping warped corrugated tin panels spanning X (clamped strictly inside [-W/2, +W/2])
    const int nPanels = std::max(3, static_cast<int>(std::round(W / 0.88)));
    const double pw = W / nPanels;
    for (int i = 0; i < nPanels; ++i) {
        const double xL = std::max(-W * 0.5, -W * 0.5 + i * pw - 0.03);
        const double xR = std::min( W * 0.5, -W * 0.5 + (i + 1) * pw + 0.03);
        const double px = 0.5 * (xL + xR);
        const double overD = D + rng.uniform(-0.02, 0.04);
        const char* m = vibrant ? rng.pick(kT76VibrantMetal) : rng.pick(kT74RoofMetal);
        mb.pushTRS({px, 0.048 + (i % 2) * 0.010, 0.0}, {-kPi * 0.5, 0, 0});
        addCorrugatedSheet(mb, m, xR - xL, overD, false, false, 0.135, 0.028, 0.008, 0.012, rng.nextU64());
        mb.pop();
    }
    mb.pop();
}

// 360-degree watertight shed roof + solid inner attic wedge + exterior cladded trapezoidal side/high walls.
// Returns yMid of the emitted shed roof so callers can trim porch posts strictly to shedRoofY(yMid, roofCz, pitchDeg, z).
inline double addSealedShedRoof(MeshBuilder& mb, double boxCx, double boxTopY, double boxCz,
                                double boxW, double boxD,
                                double overL, double overR, double overF, double overB,
                                double pitchDeg, bool vibrant, uint64_t seed,
                                double& outRoofCz,
                                bool sealL = true, bool sealR = true,
                                bool sealF = true, bool sealB = true) {
    Rng rng(seed);
    const double rad = pitchDeg * kPi / 180.0;
    const double cosR = std::max(0.25, std::cos(rad));
    const double x0 = boxCx - boxW * 0.5, x1 = boxCx + boxW * 0.5;
    const double zB = boxCz - boxD * 0.5, zF = boxCz + boxD * 0.5;
    const double rx0 = x0 - overL, rx1 = x1 + overR;
    const double rzB = zB - overB, rzF = zF + overF;
    const double roofCx = 0.5 * (rx0 + rx1);
    const double roofCz = 0.5 * (rzB + rzF);
    const double roofW  = rx1 - rx0;
    const double roofD  = (rzF - rzB) / cosR;
    const double yMid   = shedRoofYMidForBox(boxTopY, boxCz, boxD, roofCz, pitchDeg, 0.068);
    outRoofCz = roofCz;

    // 1. Emit the corrugated sloped roof strictly spanning [rx0, rx1] x [rzB, rzF]
    addShedRoof(mb, roofCx, yMid, roofCz, roofW, roofD, pitchDeg, vibrant, seed);

    // 2. Compute exact wall-top Y under the roof sheet (never pokes through top corrugated metal at +0.048/cosR!)
    const double yRoofB = shedRoofY(yMid, roofCz, pitchDeg, zB) + 0.020 / cosR;
    const double yRoofF = shedRoofY(yMid, roofCz, pitchDeg, zF) + 0.020 / cosR;
    const double yBase  = boxTopY - 0.04;

    // 3. Solid recessed dark inner attic prism sealing all 6 faces (zero light leaks from any angle!)
    const double ins = 0.045;
    const double ix0 = x0 + ins, ix1 = x1 - ins, izB = zB + ins, izF = zF - ins;
    const double iyB = shedRoofY(yMid, roofCz, pitchDeg, izB) + 0.008 / cosR;
    const double iyF = shedRoofY(yMid, roofCz, pitchDeg, izF) + 0.008 / cosR;
    const Vec3 b00{ix0, yBase, izB}, b10{ix1, yBase, izB}, b11{ix1, yBase, izF}, b01{ix0, yBase, izF};
    const Vec3 t00{ix0, iyB,   izB}, t10{ix1, iyB,   izB}, t11{ix1, iyF,   izF}, t01{ix0, iyF,   izF};
    mb.addQuad4("bldg_interior_dark", b00, b10, b11, b01); // bottom
    mb.addQuad4("bldg_interior_dark", t01, t11, t10, t00); // sloped top liner
    mb.addQuad4("bldg_interior_dark", b00, t00, t10, b10); // back -Z
    mb.addQuad4("bldg_interior_dark", b11, t11, t01, b01); // front +Z
    mb.addQuad4("bldg_interior_dark", b01, t01, t00, b00); // left -X
    mb.addQuad4("bldg_interior_dark", b10, t10, t11, b11); // right +X

    // 4. Exterior cladded side-wall trapezoids (segmented vertical corrugated strips + raking fascia trim!)
    auto emitSideTrap = [&](double sx) {
        const double wx = (sx > 0) ? (x1 + 0.014) : (x0 - 0.014);
        const int segs = std::max(2, static_cast<int>(std::round(boxD / 1.18)));
        const double sd = boxD / segs;
        for (int i = 0; i < segs; ++i) {
            const double za = zB + i * sd;
            const double zb = zB + (i + 1) * sd;
            const char* sm = vibrant ? rng.pick(kT76VibrantMetal) : rng.pick(kT74WallMetal);
            const double ribPitch = 0.14, ribDepth = 0.022;
            const double ph = rng.uniform(0.0, kTwoPi);
            const int nu = std::max(6, std::min(28, static_cast<int>(std::round(sd / ribPitch)) * 4));
            const Mat4& M = mb.top();
            const Vec3 orig = M.transformPoint({0, 0, 0});
            auto& bk = mb.bucket(sm);
            const uint32_t base = static_cast<uint32_t>(bk.positions.size() / 3);
            for (int k = 0; k <= nu; ++k) {
                const double t = static_cast<double>(k) / nu;
                const double z = za + (zb - za) * t;
                const double ang = (z / ribPitch) * kTwoPi + ph;
                const double rib = (0.5 + 0.5 * std::sin(ang)) * ribDepth;
                const double drdz = 0.5 * (kTwoPi / ribPitch) * ribDepth * std::cos(ang);
                const Vec3 wn = normalize(M.transformPoint(normalize(Vec3{sx, 0.0, -drdz})) - orig);
                const double x = wx + sx * (0.004 + rib);
                const double yt = shedRoofY(yMid, roofCz, pitchDeg, z) + 0.020 / cosR;
                bk.pushVertex(M.transformPoint({x, boxTopY - 0.01, z}), wn);
                bk.pushVertex(M.transformPoint({x, yt,             z}), wn);
            }
            for (int k = 0; k < nu; ++k) {
                const uint32_t b0 = base + static_cast<uint32_t>(k * 2);
                const uint32_t t0 = b0 + 1, b1 = b0 + 2, t1 = b0 + 3;
                if (sx > 0) {
                    bk.indices.push_back(b1); bk.indices.push_back(b0); bk.indices.push_back(t0);
                    bk.indices.push_back(b1); bk.indices.push_back(t0); bk.indices.push_back(t1);
                } else {
                    bk.indices.push_back(b0); bk.indices.push_back(b1); bk.indices.push_back(t1);
                    bk.indices.push_back(b0); bk.indices.push_back(t1); bk.indices.push_back(t0);
                }
            }
        }
        addBeam(mb, "bldg_wood_dark", {wx, yRoofB - 0.02, zB}, {wx, yRoofF - 0.02, zF}, 0.075, 0.085);
        addBeam(mb, "bldg_wood_dark", {wx, boxTopY + 0.005, zB}, {wx, boxTopY + 0.005, zF}, 0.07, 0.07);
    };
    if (sealL) emitSideTrap(-1.0);
    if (sealR) emitSideTrap( 1.0);

    // 5. Exterior cladded end-wall clerestory infills (back -Z & front +Z, flush above wall top plate!)
    auto emitEndWall = [&](double sz, double zPlane, double yTop) {
        const double yStart = boxTopY - 0.005;
        const double h = yTop - yStart;
        if (h < 0.015) return;
        const double wz = zPlane + sz * 0.016;
        if (h > 0.22) {
            mb.pushTRS({boxCx, yStart, wz}, {0, (sz < 0) ? kPi : 0.0, 0});
            const int segs = std::max(2, static_cast<int>(std::round(boxW / 1.15)));
            const double sw = boxW / segs;
            for (int i = 0; i < segs; ++i) {
                const char* em = vibrant ? rng.pick(kT76VibrantMetal)
                                         : ((i % 2 == 0) ? rng.pick(kT74WallMetal) : "bldg_wood_drift");
                mb.pushTranslate(-boxW * 0.5 + (i + 0.5) * sw, h * 0.5, 0.008);
                addCorrugatedSheet(mb, em, sw + 0.02, h, false, false, 0.14, 0.022, 0.0, 0.0, rng.nextU64());
                mb.pop();
            }
            mb.pop();
        } else {
            mb.addBoxI("bldg_wood_dark", boxW + 0.02, h, 0.085, boxCx, yStart + h * 0.5, zPlane);
        }
        addBeam(mb, "bldg_wood_dark", {x0, yTop - 0.015, wz}, {x1, yTop - 0.015, wz}, 0.075, 0.085);
    };
    if (sealB) emitEndWall(-1.0, zB, yRoofB);
    if (sealF) emitEndWall( 1.0, zF, yRoofF);
    return yMid;
}

// One valley-mitered corrugated slope in local gable space (ridge along X at z=0, y=yRidge).
// If valleyClipSlope > 0, clips the +X end along x <= valleyRidgeX - |z| * valleyClipSlope (zero penetration!).
inline void addGableSlopeMitered(MeshBuilder& mb, double xMin, double xMax, double halfS,
                                 double yRidge, double pitchDeg, double side,
                                 bool vibrant, double valleyRidgeX, double valleyClipSlope, uint64_t seed) {
    Rng rng(seed);
    const double rad = pitchDeg * kPi / 180.0;
    const double tanR = std::tan(rad), cosR = std::cos(rad), sinR = std::sin(rad);
    auto maxXAtZ = [&](double zAbs) -> double {
        return (valleyClipSlope > 0.0) ? std::min(xMax, valleyRidgeX - zAbs * valleyClipSlope) : xMax;
    };
    // Rafters along slope (clamped so none enter the main roof valley!)
    const int nRaf = std::max(3, static_cast<int>(std::round((xMax - xMin) / 0.68)));
    for (int i = 0; i <= nRaf; ++i) {
        const double rx = xMin + 0.12 + (xMax - xMin - 0.24) * (static_cast<double>(i) / nRaf);
        const double zMaxAbs = (valleyClipSlope > 0.0)
            ? std::min(halfS, (valleyRidgeX - rx) / valleyClipSlope)
            : halfS;
        if (zMaxAbs < 0.08) continue;
        const Vec3 p0{rx, yRidge - 0.05, 0.0};
        const Vec3 p1{rx, yRidge - zMaxAbs * tanR - 0.05, side * zMaxAbs};
        addBeam(mb, "bldg_wood_dark", p0, p1, 0.068, 0.105);
    }
    // Single smooth indexed miter-clipped corrugated sheet divided into overlapping panels along X
    const int nPanels = std::max(3, static_cast<int>(std::round((xMax - xMin) / 0.88)));
    const double pw = (xMax - xMin) / nPanels;
    for (int p = 0; p < nPanels; ++p) {
        const double px0 = xMin + p * pw - 0.025;
        const double px1 = xMin + (p + 1) * pw + 0.025;
        if (px0 >= maxXAtZ(0.0) - 0.02) continue;
        const char* mat = vibrant ? rng.pick(kT76VibrantMetal) : rng.pick(kT74RoofMetal);
        const double ribPitch = 0.135, ribDepth = 0.026;
        const double yOff = 0.048 + (p % 2) * 0.009;
        const double ph = rng.uniform(0.0, kTwoPi);
        const int nu = std::max(8, std::min(32, static_cast<int>(std::round((px1 - px0) / ribPitch)) * 4));
        const int nv = 16;
        const Mat4& M = mb.top();
        const Vec3 orig = M.transformPoint({0, 0, 0});
        auto& bk = mb.bucket(mat);
        const uint32_t base = static_cast<uint32_t>(bk.positions.size() / 3);
        const Vec3 ln = normalize(Vec3{0.0, cosR, side * sinR});
        const Vec3 wn = normalize(M.transformPoint(ln) - orig);
        for (int j = 0; j <= nv; ++j) {
            const double tv = static_cast<double>(j) / nv;
            const double zAbs = tv * halfS;
            const double z = side * zAbs;
            const double clipX = maxXAtZ(zAbs);
            const double rowX1 = std::min(px1, clipX);
            const double rowX0 = std::min(px0, rowX1);
            for (int i = 0; i <= nu; ++i) {
                const double tu = static_cast<double>(i) / nu;
                const double x = rowX0 + (rowX1 - rowX0) * tu;
                const double rib = (0.5 + 0.5 * std::sin((x / ribPitch) * kTwoPi + ph)) * ribDepth;
                const double y = yRidge - zAbs * tanR + (yOff + rib) / cosR;
                bk.pushVertex(M.transformPoint({x, y, z}), wn);
            }
        }
        for (int j = 0; j < nv; ++j) {
            for (int i = 0; i < nu; ++i) {
                const uint32_t a = base + static_cast<uint32_t>(j * (nu + 1) + i);
                const uint32_t b = a + 1;
                const uint32_t c = base + static_cast<uint32_t>((j + 1) * (nu + 1) + i + 1);
                const uint32_t d = base + static_cast<uint32_t>((j + 1) * (nu + 1) + i);
                if (side > 0) {
                    bk.indices.push_back(a); bk.indices.push_back(d); bk.indices.push_back(c);
                    bk.indices.push_back(a); bk.indices.push_back(c); bk.indices.push_back(b);
                } else {
                    bk.indices.push_back(a); bk.indices.push_back(b); bk.indices.push_back(c);
                    bk.indices.push_back(a); bk.indices.push_back(c); bk.indices.push_back(d);
                }
            }
        }
    }
}

// Symmetric '^' gable roof w/ ridge along X (length L along X, horizontal span S along Z, eaves at yEave).
// Optional valleyRidgeX / valleyClipSlope miter-clips the +X end cleanly against an intersecting main gable!
inline void addGableRoof(MeshBuilder& mb, double cx, double yEave, double cz,
                         double L, double S, double pitchDeg, bool vibrant, bool sealGables,
                         double yaw = 0.0, uint64_t seed = 99,
                         double valleyRidgeX = 1e9, double valleyClipSlope = 0.0,
                         double overNegX = 0.22, double overPosX = 0.22,
                         bool sealNegX = true, bool sealPosX = true) {
    Rng rng(seed);
    const double rad = pitchDeg * kPi / 180.0;
    const double halfS = S * 0.5 + 0.28; // eave overhang
    const double rise = (S * 0.5) * std::tan(rad);
    const double yRidge = yEave + rise;
    const double xMin = -L * 0.5 - overNegX;
    const double xMax =  L * 0.5 + overPosX;

    mb.pushTRS({cx, 0, cz}, {0, yaw, 0});
    if (valleyClipSlope > 0.0) {
        addGableSlopeMitered(mb, xMin, xMax, halfS, yRidge, pitchDeg, -1.0, vibrant, valleyRidgeX, valleyClipSlope, rng.nextU64());
        addGableSlopeMitered(mb, xMin, xMax, halfS, yRidge, pitchDeg,  1.0, vibrant, valleyRidgeX, valleyClipSlope, rng.nextU64());
        const double rEnd = std::min(xMax, valleyRidgeX);
        if (rEnd > xMin) {
            mb.addBoxI("bldg_tin_rust_dark", rEnd - xMin + 0.04, 0.08, 0.24, 0.5 * (xMin + rEnd), yRidge + 0.075, 0);
        }
        // Crisp wide valley flashing strips cleanly covering cut corrugated rib ends along both diagonals
        for (double side : {-1.0, 1.0}) {
            const double zE = std::min(halfS, (valleyRidgeX - xMin) / valleyClipSlope);
            const Vec3 v0{rEnd, yRidge + 0.075, 0.0};
            const Vec3 v1{valleyRidgeX - zE * valleyClipSlope, yRidge - zE * std::tan(rad) + 0.075, side * zE};
            addBeam(mb, "bldg_tin_rust_dark", v0, v1, 0.24, 0.095);
        }
    } else {
        const double slopeLen = halfS / std::cos(rad);
        for (double side : {-1.0, 1.0}) {
            const double midZ = side * halfS * 0.5;
            const double midY = yRidge - std::tan(rad) * (halfS * 0.5);
            addShedRoof(mb, 0.5 * (xMin + xMax), midY, midZ, xMax - xMin, slopeLen + 0.04, side * pitchDeg, vibrant, rng.nextU64());
        }
        mb.addBoxI("bldg_tin_rust_dark", xMax - xMin + 0.04, 0.08, 0.24, 0.5 * (xMin + xMax), yRidge + 0.075, 0);
    }
    // Solid dark ceiling cap closing the attic from beneath
    const double ceilEnd = (valleyClipSlope > 0.0) ? std::min(L * 0.5, valleyRidgeX - S * 0.45 * valleyClipSlope) : L * 0.5;
    if (ceilEnd > -L * 0.5 + 0.05) {
        mb.addBoxI("bldg_interior_dark", ceilEnd + L * 0.5 - 0.04, 0.06, S - 0.04, 0.5 * (-L * 0.5 + ceilEnd), yEave - 0.01, 0);
    }
    if (sealGables) {
        auto emitGableTri = [&](double sx) {
            const double gx = sx * (L * 0.5 + 0.008);
            const double ix = sx * (L * 0.5 - 0.045);
            const char* gm = vibrant ? rng.pick(kT76VibrantMetal) : "bldg_wood_drift";
            const Vec3 pL{gx, yEave - 0.02, -S * 0.5}, pR{gx, yEave - 0.02, S * 0.5}, pT{gx, yRidge + 0.03, 0};
            const Vec3 iL{ix, yEave - 0.02, -S * 0.48}, iR{ix, yEave - 0.02, S * 0.48}, iT{ix, yRidge + 0.01, 0};
            if (sx > 0) {
                mb.addPolyFan(gm, {pR, pL, pT});
                mb.addPolyFan("bldg_interior_dark", {iL, iR, iT});
            } else {
                mb.addPolyFan(gm, {pL, pR, pT});
                mb.addPolyFan("bldg_interior_dark", {iR, iL, iT});
            }
            addBeam(mb, "bldg_wood_dark", pL, pT, 0.08, 0.09);
            addBeam(mb, "bldg_wood_dark", pR, pT, 0.08, 0.09);
            addBeam(mb, "bldg_wood_dark", pL, pR, 0.08, 0.08);
        };
        if (sealNegX) emitGableTri(-1.0);
        if (sealPosX) emitGableTri( 1.0);
    }
    mb.pop();
}

// ===========================================================================
// ISO 20 ft Shipping Container (T76 style: trapezoidal corrugated ribs, corner
// castings, flush door, barred window, optional yellow tubular rooftop rails!)
// ===========================================================================
inline void addIsoContainer(MeshBuilder& mb, const std::string& mat,
                            double x, double y, double z, double yaw,
                            double L = 5.4, double W = 2.42, double H = 2.52,
                            bool frontDoor = true, bool frontWin = true,
                            bool roofRail = true, const char* railMat = "bldg_wayfind_yellow",
                            uint64_t seed = 55) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    const double hL = L * 0.5, hW = W * 0.5;
    // Heavy structural frame rails & 4 corner twist-lock posts
    mb.addBoxI(mat, L, 0.16, W, 0, 0.08, 0);
    mb.addBoxI(mat, L, 0.16, W, 0, H - 0.08, 0);
    mb.addBoxI("bldg_interior_dark", L - 0.18, H - 0.24, W - 0.18, 0, H * 0.5, 0);
    for (double sx : {-1.0, 1.0}) {
        for (double sz : {-1.0, 1.0}) {
            mb.addBoxI(mat, 0.18, H, 0.18, sx * (hL - 0.09), H * 0.5, sz * (hW - 0.09));
            mb.addBoxI("bldg_tin_rust_dark", 0.20, 0.19, 0.20, sx * (hL - 0.09), 0.095, sz * (hW - 0.09));
            mb.addBoxI("bldg_tin_rust_dark", 0.20, 0.19, 0.20, sx * (hL - 0.09), H - 0.095, sz * (hW - 0.09));
        }
    }
    // Deep box-rib corrugated sidewalls (front +Z, back -Z, roof +Y, left/right ends)
    mb.pushTranslate(0, H * 0.5, hW + 0.002);
    addCorrugatedSheet(mb, mat, L - 0.36, H - 0.34, false, true, 0.18, 0.038, 0.0, 0.0, seed);
    mb.pop();
    mb.pushTRS({0, H * 0.5, -hW - 0.002}, {0, kPi, 0});
    addCorrugatedSheet(mb, mat, L - 0.36, H - 0.34, false, true, 0.18, 0.038, 0.0, 0.0, seed + 1);
    mb.pop();
    mb.pushTRS({0, H + 0.005, 0}, {-kPi * 0.5, 0, 0});
    addCorrugatedSheet(mb, mat, L - 0.28, W - 0.24, false, true, 0.22, 0.024, 0.0, 0.0, seed + 2);
    mb.pop();
    for (double sx : {-1.0, 1.0}) {
        mb.pushTRS({sx * (hL - 0.015), H * 0.5, 0}, {0, sx * kPi * 0.5, 0});
        addCorrugatedSheet(mb, mat, W - 0.34, H - 0.34, false, true, 0.18, 0.030, 0.0, 0.0, seed + (sx > 0 ? 3 : 4));
        if (sx > 0) {
            // Twin cargo door lock rods on right end!
            for (double rx : {-0.52, -0.20, 0.20, 0.52}) {
                mb.addCylinder("bldg_tin_galv", 0.016, 0.016, H - 0.30, 6, rx, 0, 0.048);
            }
        }
        mb.pop();
    }
    if (frontDoor) {
        mb.pushTranslate(-hL + 1.25, 1.12, hW + 0.035);
        addShackDoor(mb, 0.90, 1.96, 1, "bldg_wood_ply", seed + 10);
        mb.pop();
    }
    if (frontWin) {
        mb.pushTranslate(hL - 1.55, 1.48, hW + 0.035);
        addShackWindow(mb, 1.15, 0.78, 0, seed + 20);
        mb.pop();
    }
    if (roofRail) {
        addRailing(mb, {-hL + 0.1, H + 0.02, -hW + 0.1}, { hL - 0.1, H + 0.02, -hW + 0.1}, 0.98, railMat);
        addRailing(mb, {-hL + 0.1, H + 0.02, -hW + 0.1}, {-hL + 0.1, H + 0.02,  hW - 0.1}, 0.98, railMat);
        addRailing(mb, { hL - 0.1, H + 0.02, -hW + 0.1}, { hL - 0.1, H + 0.02,  hW - 0.1}, 0.98, railMat);
        if (seed != 616) {
            addRailing(mb, {-hL + 0.1, H + 0.02,  hW - 0.1}, { hL - 1.3, H + 0.02,  hW - 0.1}, 0.98, railMat);
        }
    }
    mb.pop();
}

// ===========================================================================
// Salvage Props & Full A-Z / 0-9 Crisp 3D Extruded Sign Lettering (0 textures)
// ===========================================================================
inline void addCatenaryWire(MeshBuilder& mb, const std::string& mat, Vec3 a, Vec3 b, double sag, double r = 0.011, int segs = 10) {
    Vec3 prev = a;
    for (int i = 1; i <= segs; ++i) {
        const double t = static_cast<double>(i) / segs;
        Vec3 cur = a * (1.0 - t) + b * t;
        cur.y -= sag * 4.0 * t * (1.0 - t);
        addBeam(mb, mat, prev, cur, r * 2.0, r * 2.0);
        prev = cur;
    }
}

inline void addRubberTire(MeshBuilder& mb, double x, double y, double z, double rx = 0, double ry = 0, double R = 0.27, double r = 0.095) {
    mb.pushTRS({x, y, z}, {rx, ry, 0});
    addTorusXZ(mb, "bldg_tire_rubber", R, r, 16, 8);
    mb.pop();
}

// Complete step-van wheel w/ rubber torus tire, dark steel rim dish & brushed hubcap (axle along local +Z)
inline void addVehicleWheel(MeshBuilder& mb, double x, double y, double z, double R = 0.30, double r = 0.115) {
    mb.pushTRS({x, y, z}, {kPi * 0.5, 0, 0});
    addTorusXZ(mb, "bldg_tire_rubber", R, r, 18, 10);
    mb.addCylinder("bldg_matte_black", R - r * 0.35, R - r * 0.35, r * 1.45, 16, 0, 0, 0);
    mb.addCylinder("bldg_halo_silver", R * 0.38, R * 0.34, r * 1.62, 14, 0, 0, 0);
    mb.pop();
}

inline void addOilDrum(MeshBuilder& mb, const std::string& mat, double x, double y, double z, double h = 0.88, double r = 0.29) {
    mb.pushTranslate(x, y, z);
    mb.addCylinder(mat, r, r, h, 14, 0, h * 0.5, 0);
    for (double f : {0.02, 0.34, 0.66, 0.98}) {
        mb.addCylinder("bldg_tin_rust_dark", r + 0.014, r + 0.014, 0.028, 14, 0, h * f, 0);
    }
    mb.addCylinder("bldg_halo_silver", 0.032, 0.032, 0.022, 8, r * 0.52, h + 0.01, 0);
    mb.pop();
}

inline void addWaterTank(MeshBuilder& mb, const std::string& tankMat, const std::string& capMat,
                         double x, double y, double z, double r = 0.88, double h = 1.65,
                         double trestleH = 0.0, bool conicalCap = false) {
    mb.pushTranslate(x, y, z);
    if (trestleH > 0.2) {
        const double sB = r * 1.18, sT = r * 0.92;
        for (double sx : {-1.0, 1.0}) {
            for (double sz : {-1.0, 1.0}) {
                mb.addBoxI("bldg_concrete_raw", 0.38, 0.24, 0.38, sx * sB, 0.02, sz * sB);
                addBeam(mb, "bldg_tin_rust", {sx * sB, 0.05, sz * sB}, {sx * sT, trestleH, sz * sT}, 0.11, 0.11);
            }
        }
        const int tiers = std::max(1, static_cast<int>(std::round(trestleH / 1.45)));
        for (int t = 0; t < tiers; ++t) {
            const double u0 = static_cast<double>(t) / tiers, u1 = static_cast<double>(t + 1) / tiers;
            const double y0 = u0 * trestleH + 0.12, y1 = u1 * trestleH;
            const double w0 = sB + (sT - sB) * u0, w1 = sB + (sT - sB) * u1;
            const Vec3 b[4] = {{-w0, y0, -w0}, {w0, y0, -w0}, {w0, y0, w0}, {-w0, y0, w0}};
            const Vec3 p[4] = {{-w1, y1, -w1}, {w1, y1, -w1}, {w1, y1, w1}, {-w1, y1, w1}};
            for (int k = 0; k < 4; ++k) {
                addBeam(mb, "bldg_tin_rust_dark", p[k], p[(k + 1) % 4], 0.065, 0.065);
                addBeam(mb, "bldg_tin_rust_dark", b[k], p[(k + 1) % 4], 0.042, 0.042);
                addBeam(mb, "bldg_tin_rust_dark", b[(k + 1) % 4], p[k], 0.042, 0.042);
            }
        }
        // Top timber platform + vertical rung ladder
        mb.addBoxI("bldg_wood_drift", sT * 2.5, 0.09, sT * 2.5, 0, trestleH + 0.04, 0);
        addBeam(mb, "bldg_tin_rust_dark", {-0.20, 0.0, sB + 0.14}, {-0.20, trestleH + 0.9, sT + 0.28}, 0.036, 0.036);
        addBeam(mb, "bldg_tin_rust_dark", { 0.20, 0.0, sB + 0.14}, { 0.20, trestleH + 0.9, sT + 0.28}, 0.036, 0.036);
        const int rungs = std::max(4, static_cast<int>(trestleH / 0.30));
        for (int k = 1; k <= rungs; ++k) {
            const double u = static_cast<double>(k) / (rungs + 1);
            const double rz = sB + 0.14 + (sT + 0.14 - sB) * u;
            addBeam(mb, "bldg_tin_galv", {-0.20, u * trestleH, rz}, {0.20, u * trestleH, rz}, 0.022, 0.022);
        }
    }
    const double ty = (trestleH > 0.2) ? trestleH + 0.09 : 0.0;
    // Corrugated horizontal-ribbed cylindrical drum
    std::vector<std::pair<double, double>> prof;
    const int ribs = std::max(8, static_cast<int>(std::round(h / 0.11)));
    for (int i = 0; i <= ribs * 2; ++i) {
        const double u = static_cast<double>(i) / (ribs * 2);
        const double rr = r + ((i % 2 == 0) ? -0.018 : 0.018);
        prof.emplace_back(rr, ty + u * h);
    }
    addRevolveY(mb, tankMat, prof, 20, true, !conicalCap, true);
    if (conicalCap) {
        addRevolveY(mb, capMat, {{r + 0.08, ty + h - 0.02}, {0.02, ty + h + r * 0.58}}, 20, true, false, false);
        mb.addCylinder("bldg_tin_galv", 0.016, 0.016, 0.72, 6, 0, ty + h + r * 0.58 + 0.34, 0);
    } else {
        mb.addCylinder(capMat, r * 0.28, r * 0.28, 0.08, 12, r * 0.22, ty + h + 0.04, r * 0.12); // hatch lid
    }
    // Down-feed rusted water pipe
    addBeam(mb, "bldg_tin_galv", {r * 0.88, ty + 0.14, 0}, {r * 1.16, 0.0, 0}, 0.06, 0.06);
    mb.pop();
}

// Revolved parabolic satellite dish + 3 tripod feed struts + LNB head (facing +Z tilted up by pitchRad)
inline void addSatelliteDish(MeshBuilder& mb, double x, double y, double z, double yaw, double pitchRad = 0.55, double r = 0.48) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addCylinder("bldg_tin_rust_dark", 0.028, 0.028, 0.42, 8, 0, 0.18, 0);
    mb.pushTRS({0, 0.40, 0.08}, {-pitchRad + kPi * 0.5, 0, 0});
    std::vector<std::pair<double, double>> prof;
    for (int i = 0; i <= 6; ++i) {
        const double u = i / 6.0;
        prof.emplace_back(u * r, u * u * r * 0.36);
    }
    addRevolveY(mb, "bldg_tin_chalk", prof, 18, true);
    const Vec3 lnb{0, r * 0.62, 0};
    mb.addCylinder("bldg_matte_black", 0.04, 0.028, 0.11, 8, lnb.x, lnb.y, lnb.z);
    for (int k = 0; k < 3; ++k) {
        const double a = kTwoPi * (k / 3.0);
        addBeam(mb, "bldg_tin_rust_dark", {std::cos(a) * r * 0.88, r * 0.28, std::sin(a) * r * 0.88}, lnb, 0.012, 0.012);
    }
    mb.pop(); mb.pop();
}

// Full A-Z + 0-9 crisp horizontal-run-merged 3D extruded block lettering (XY plane, facing +Z, 0 textures!)
inline void addShackText3D(MeshBuilder& mb, const std::string& mat, const char* text,
                           double cx, double cy, double z, double charH, double depth = 0.018, double spacing = 3.9) {
    auto glyph = [](char ch) -> const char* {
        switch (ch) {
            case 'A': return "010" "101" "111" "101" "101";
            case 'B': return "110" "101" "110" "101" "110";
            case 'C': return "011" "100" "100" "100" "011";
            case 'D': return "110" "101" "101" "101" "110";
            case 'E': return "111" "100" "110" "100" "111";
            case 'F': return "111" "100" "110" "100" "100";
            case 'G': return "111" "100" "101" "101" "111";
            case 'H': return "101" "101" "111" "101" "101";
            case 'I': return "111" "010" "010" "010" "111";
            case 'J': return "001" "001" "001" "101" "010";
            case 'K': return "101" "101" "110" "101" "101";
            case 'L': return "100" "100" "100" "100" "111";
            case 'N': return "111" "101" "101" "101" "101";
            case 'O': return "111" "101" "101" "101" "111";
            case 'P': return "111" "101" "111" "100" "100";
            case 'R': return "110" "101" "110" "101" "101";
            case 'S': return "111" "100" "111" "001" "111";
            case 'T': return "111" "010" "010" "010" "010";
            case 'U': return "101" "101" "101" "101" "111";
            case 'V': return "101" "101" "101" "101" "010";
            case 'X': return "101" "101" "010" "101" "101";
            case 'Y': return "101" "101" "010" "010" "010";
            case 'Z': return "111" "001" "010" "100" "111";
            case '0': return "111" "101" "101" "101" "111";
            case '1': return "010" "110" "010" "010" "111";
            case '2': return "111" "001" "111" "100" "111";
            case '3': return "111" "001" "111" "001" "111";
            case '4': return "101" "101" "111" "001" "001";
            case '5': return "111" "100" "111" "001" "111";
            case '6': return "111" "100" "111" "101" "111";
            case '7': return "111" "001" "001" "010" "010";
            case '8': return "111" "101" "111" "101" "111";
            case '9': return "111" "101" "111" "001" "111";
            case '-': return "000" "000" "111" "000" "000";
            default:  return "000" "000" "000" "000" "000";
        }
    };
    size_t len = 0; while (text[len]) ++len;
    if (len == 0) return;
    const double cell = charH / 5.0;
    const double adv = cell * spacing;
    const double startX = cx - (len * adv - cell * (spacing - 3.0)) * 0.5 + cell * 0.5;
    const double topY = cy + charH * 0.5 - cell * 0.5;
    for (size_t i = 0; i < len; ++i) {
        const double ox = startX + i * adv;
        if (text[i] == 'Z') {
            mb.addBoxI(mat, cell * 2.9, cell * 0.88, depth, ox + cell * 1.0, topY, z);
            mb.addBoxI(mat, cell * 2.9, cell * 0.88, depth, ox + cell * 1.0, topY - 4.0 * cell, z);
            addBeam(mb, mat, {ox + cell * 2.1, topY - cell * 0.2, z}, {ox - cell * 0.1, topY - cell * 3.8, z}, cell * 0.85, depth);
            continue;
        }
        if (text[i] == 'M' || text[i] == 'W') {
            const bool isW = (text[i] == 'W');
            mb.addBoxI(mat, cell * 0.85, charH, depth, ox, cy, z);
            mb.addBoxI(mat, cell * 0.85, charH, depth, ox + cell * 2.0, cy, z);
            mb.addBoxI(mat, cell * 0.72, charH * 0.58, depth, ox + cell * 1.0, cy + (isW ? -charH * 0.21 : charH * 0.21), z);
            mb.addBoxI(mat, cell * 2.4, cell * 0.85, depth, ox + cell * 1.0, cy + (isW ? -charH * 0.5 + cell * 0.42 : charH * 0.5 - cell * 0.42), z);
            continue;
        }
        const char* g = glyph(text[i]);
        for (int r = 0; r < 5; ++r) {
            int c = 0;
            while (c < 3) {
                if (g[r * 3 + c] == '1') {
                    int c1 = c;
                    while (c1 < 3 && g[r * 3 + c1] == '1') ++c1;
                    mb.addBoxI(mat, (c1 - c) * cell * 1.03, cell * 1.04, depth,
                               ox + (c + (c1 - c - 1) * 0.5) * cell, topY - r * cell, z);
                    c = c1;
                } else ++c;
            }
        }
    }
}

// Hero AIRTEMP 4800 Split AC Condenser (ac_unit_closeup.png!) — centered at (0,0,0), facing +Z
inline void addAirTempAC(MeshBuilder& mb, double x, double y, double z, double yaw, double scale = 1.0) {
    mb.pushTRS({x, y, z}, {0, yaw, 0}, {scale, scale, scale});
    const double w = 0.86, h = 0.58, d = 0.32;
    mb.addBoxI("bldg_tin_chalk", w, h, d, 0, h * 0.5, 0);
    mb.addBoxI("bldg_tin_chalk", w + 0.04, 0.036, d + 0.04, 0, h + 0.015, 0);
    mb.addBoxI("bldg_tin_chalk", w + 0.02, 0.026, d + 0.02, 0, 0.012, 0);
    // Vertical front panel seam
    mb.addBoxI("bldg_tin_rust_dark", 0.008, h - 0.02, 0.008, 0.0, h * 0.5, d * 0.5 + 0.003);
    // Left AIRTEMP 4800 nameplate badge + horizontal vent louvers
    mb.addBoxI("bldg_sign_white", 0.28, 0.14, 0.010, -0.21, 0.42, d * 0.5 + 0.004);
    mb.addBoxI("bldg_sign_blue",  0.26, 0.046, 0.008, -0.21, 0.455, d * 0.5 + 0.009);
    mb.addBoxI("bldg_wayfind_yellow", 0.26, 0.024, 0.008, -0.21, 0.372, d * 0.5 + 0.009);
    addShackText3D(mb, "bldg_sign_white", "AIRTEMP", -0.21, 0.455, d * 0.5 + 0.014, 0.028, 0.005);
    addShackText3D(mb, "bldg_matte_black", "4800", -0.24, 0.412, d * 0.5 + 0.014, 0.028, 0.005);
    for (int i = 0; i < 6; ++i) {
        mb.addBoxI("bldg_halo_silver", 0.27, 0.016, 0.014, -0.21, 0.10 + i * 0.036, d * 0.5 + 0.006);
    }
    // Right circular recessed fan shroud + rear copper/alu coil fins + 3-blade impeller + wire grille!
    const double fx = 0.21, fy = 0.30, fr = 0.21;
    mb.pushTranslate(fx, fy, d * 0.5 + 0.004);
    mb.pushTRS({0, 0, 0}, {kPi * 0.5, 0, 0});
    mb.addCylinder("bldg_interior_dark", fr, fr, 0.02, 20, 0, 0, 0);
    addTorusXZ(mb, "bldg_matte_black", fr, 0.010, 20, 6);
    mb.pop();
    for (int i = -6; i <= 6; ++i) {
        const double lx = i * 0.028;
        const double ly = std::sqrt(std::max(0.0, fr * fr - lx * lx)) * 1.9;
        mb.addBoxI((i % 3 == 0) ? "bldg_copper_panel" : "bldg_halo_silver", 0.007, ly, 0.005, lx, 0, 0.008);
    }
    // 3 twisted fan blades + hub
    mb.pushTRS({0, 0, 0.016}, {kPi * 0.5, 0, 0});
    mb.addCylinder("bldg_matte_black", 0.048, 0.042, 0.028, 12, 0, 0, 0);
    mb.pop();
    for (int k = 0; k < 3; ++k) {
        mb.pushTRS({0, 0, 0.018}, {0.28, 0, kTwoPi * (k / 3.0) + 0.35});
        mb.addBoxI("bldg_matte_black", 0.088, fr * 0.84, 0.012, 0, fr * 0.44, 0);
        mb.pop();
    }
    // Concentric circular wire grille guard + diagonal crosswires
    for (double rf : {0.38, 0.62, 0.84}) {
        mb.pushTRS({0, 0, 0.028}, {kPi * 0.5, 0, 0});
        addTorusXZ(mb, "bldg_matte_black", fr * rf, 0.004, 18, 5);
        mb.pop();
    }
    mb.pushTRS({0, 0, 0.030}, {0, 0, 0.78});
    mb.addBoxI("bldg_matte_black", fr * 2.02, 0.008, 0.006, 0, 0, 0);
    mb.addBoxI("bldg_matte_black", 0.008, fr * 2.02, 0.006, 0, 0, 0);
    mb.pop();
    mb.pop();
    // Side brass valve junction box + curved insulated hoses + rusty wall brackets
    mb.addBoxI("bldg_tin_chalk", 0.09, 0.19, 0.12, -w * 0.5 - 0.04, 0.18, 0.04);
    mb.addCylinder("bldg_brass_warm", 0.020, 0.020, 0.06, 6, -w * 0.5 - 0.09, 0.21, 0.04);
    addCatenaryWire(mb, "bldg_matte_black", {-w * 0.5 - 0.09, 0.21, 0.04}, {-w * 0.5 - 0.18, -0.26, -0.06}, 0.08, 0.014, 6);
    for (double sx : {-0.28, 0.28}) {
        mb.addBoxI("bldg_tin_rust", 0.04, 0.032, 0.40, sx, -0.018, -0.02);
        addBeam(mb, "bldg_tin_rust", {sx, -0.02, 0.14}, {sx, -0.32, -0.18}, 0.032, 0.032);
    }
    mb.pop();
}

inline void addWoodenPallet(MeshBuilder& mb, double x, double y, double z, double rx = 0, double ry = 0, double L = 1.25, double W = 0.95) {
    mb.pushTRS({x, y, z}, {rx, ry, 0});
    for (int i = 0; i < 6; ++i) {
        const double px = -L * 0.5 + 0.08 + (L - 0.16) * (i / 5.0);
        mb.addBoxI("bldg_wood_sun", 0.14, 0.026, W, px, 0.11, 0);
    }
    for (double sz : {-W * 0.42, 0.0, W * 0.42}) {
        mb.addBoxI("bldg_wood_dark", L, 0.09, 0.06, 0, 0.055, sz);
    }
    mb.pop();
}

inline void addBoombox(MeshBuilder& mb, double x, double y, double z, double yaw = 0, double w = 0.56, double h = 0.30, double d = 0.18) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addBoxI("bldg_halo_silver", w, h, d, 0, h * 0.5, 0);
    mb.addBoxI("bldg_matte_black", w * 0.30, h * 0.52, 0.02, 0, h * 0.44, d * 0.5 + 0.005);
    for (double sx : {-0.32, 0.32}) {
        mb.pushTRS({sx * w, h * 0.48, d * 0.5 + 0.008}, {kPi * 0.5, 0, 0});
        mb.addCylinder("bldg_matte_black", h * 0.36, h * 0.36, 0.018, 12, 0, 0, 0);
        mb.addCylinder("bldg_halo_silver", h * 0.12, h * 0.12, 0.024, 10, 0, 0.005, 0);
        mb.pop();
    }
    addBeam(mb, "bldg_matte_black", {-w * 0.34, h + 0.06, 0}, {w * 0.34, h + 0.06, 0}, 0.022, 0.022);
    mb.pop();
}

inline void addBeachUmbrella(MeshBuilder& mb, double x, double y, double z, double tilt = 0.18, double r = 1.25, double h = 2.05) {
    mb.pushTRS({x, y, z}, {tilt, 0.4, -tilt * 0.6});
    mb.addCylinder("bldg_halo_silver", 0.024, 0.024, h, 8, 0, h * 0.5, 0);
    const int gores = 10;
    const Vec3 apex{0, h + 0.36, 0};
    for (int i = 0; i < gores; ++i) {
        const double a0 = kTwoPi * (static_cast<double>(i) / gores);
        const double a1 = kTwoPi * (static_cast<double>((i + 1) % gores) / gores);
        const char* gm = (i % 2 == 0) ? "bldg_iso_cyan" : "bldg_sign_white";
        const Vec3 p0{std::cos(a0) * r, h - 0.14, std::sin(a0) * r};
        const Vec3 p1{std::cos(a1) * r, h - 0.14, std::sin(a1) * r};
        const Vec3 v0{p0.x * 1.02, p0.y - 0.22, p0.z * 1.02};
        const Vec3 v1{p1.x * 1.02, p1.y - 0.22, p1.z * 1.02};
        mb.addPolyFan(gm, {apex, p1, p0});
        mb.addQuad4(gm, p0, p1, v1, v0);
    }
    mb.pop();
}

inline void addGasPump(MeshBuilder& mb, double x, double y, double z, double yaw = 0) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addBoxI("bldg_concrete_dark", 0.58, 0.12, 0.48, 0, 0.06, 0);
    mb.addBoxI("bldg_iso_crimson", 0.48, 1.38, 0.36, 0, 0.80, 0);
    mb.addBoxI("bldg_matte_black", 0.34, 0.36, 0.04, 0, 1.18, 0.18);
    mb.addBoxI("bldg_sign_white",  0.26, 0.10, 0.02, 0, 1.24, 0.205);
    mb.addBoxI("bldg_halo_silver", 0.32, 0.08, 0.02, 0, 0.62, 0.185);
    // Vintage glowing round star globe on top!
    mb.pushTRS({0, 1.72, 0}, {kPi * 0.5, 0, 0});
    mb.addCylinder("bldg_iso_crimson", 0.23, 0.23, 0.10, 14, 0, 0, 0);
    mb.addCylinder("bldg_sign_white",  0.17, 0.17, 0.11, 14, 0, 0, 0);
    mb.pop();
    addCatenaryWire(mb, "bldg_matte_black", {0.26, 1.20, 0.0}, {0.26, 0.52, 0.16}, 0.16, 0.016, 6);
    mb.pop();
}

inline void addClothesline(MeshBuilder& mb, Vec3 a, Vec3 b, int count, Vec3 wind, bool shirts, uint64_t seed, bool allWhite = false) {
    Rng rng(seed);
    const char* cols[6] = {"bldg_tarp_white", "bldg_tarp_blue", "bldg_tarp_red", "bldg_tarp_peach", "bldg_tarp_lime", "bldg_tarp_tan"};
    const double sag = std::min(0.26, length(b - a) * 0.09);
    addCatenaryWire(mb, "bldg_matte_black", a, b, sag, 0.008, 10);
    for (int i = 0; i < count; ++i) {
        const double t0 = 0.12 + 0.76 * (static_cast<double>(i) / count);
        const double t1 = t0 + 0.58 / count;
        Vec3 p0 = a * (1.0 - t0) + b * t0; p0.y -= sag * 4.0 * t0 * (1.0 - t0);
        Vec3 p1 = a * (1.0 - t1) + b * t1; p1.y -= sag * 4.0 * t1 * (1.0 - t1);
        const char* m = allWhite ? "bldg_tarp_white" : rng.pick(cols);
        addSimClothesItem(mb, m, p0, p1, shirts ? 0.54 : rng.uniform(0.36, 0.58), shirts, wind, rng.nextU64());
    }
}

// Clean desert hardpan / dirt diorama pad (seated to y = -0.25 with subtle scattered pebbles/scraps!)
inline void addGroundPad(MeshBuilder& mb, double W, double D, const char* mat = "bldg_sand_hardpan",
                         int debrisCount = 14, uint64_t seed = 7) {
    mb.addBoxI("bldg_concrete_dark", W + 0.36, 0.24, D + 0.36, 0, -0.14, 0);
    mb.addBoxI(mat, W, 0.06, D, 0, -0.03, 0);
    Rng rng(seed);
    for (int i = 0; i < debrisCount; ++i) {
        const double x = rng.uniform(-W * 0.44, W * 0.44);
        const double z = rng.uniform(-D * 0.44, D * 0.44);
        const double s = rng.uniform(0.08, 0.24);
        mb.pushTRS({x, 0.02, z}, {rng.uniform(-0.15, 0.15), rng.uniform(0, kTwoPi), rng.uniform(-0.15, 0.15)});
        mb.addBoxI(rng.uniform() < 0.5 ? "bldg_concrete_raw" : "bldg_wood_drift", s * 1.4, s * 0.35, s * 0.9, 0, 0, 0);
        mb.pop();
    }
}

} // namespace frontier::shack

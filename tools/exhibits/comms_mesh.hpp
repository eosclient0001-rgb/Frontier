#pragma once
// Frontier C++20 Communications & Satellite Exhibits — Procedural PBR Mesh Batcher
// Collects per-material indexed triangles with clean outward normals and hierarchical
// node support (Static, AzimuthPivot, ElevationPivot, BeaconGlow, BakedWires).

#include "comms_math.hpp"

#include <cstdint>
#include <map>
#include <string>
#include <unordered_map>
#include <vector>

namespace frontier::comms {

struct PrimitiveBucket {
    std::string material;
    std::vector<float> positions; // xyz * N
    std::vector<float> normals;   // xyz * N
    std::vector<uint32_t> indices;

    uint32_t pushVertex(const Vec3& p, const Vec3& n) {
        const uint32_t id = static_cast<uint32_t>(positions.size() / 3);
        const auto safe = [](double v) -> float {
            return std::isfinite(v) ? static_cast<float>(v) : 0.0f;
        };
        positions.push_back(safe(p.x));
        positions.push_back(safe(p.y));
        positions.push_back(safe(p.z));
        normals.push_back(safe(n.x));
        normals.push_back(safe(n.y));
        normals.push_back(safe(n.z));
        return id;
    }
};

class MeshBuilder {
public:
    MeshBuilder() { stack_.push_back(Mat4::identity()); }

    const Mat4& top() const { return stack_.back(); }

    void pushMatrix(const Mat4& m) { stack_.push_back(stack_.back() * m); }
    void pushTRS(const Vec3& t, const Vec3& eulerYXZ = {}, const Vec3& sc = {1, 1, 1}) {
        pushMatrix(Mat4::fromTRS(t, eulerYXZ, sc));
    }
    void pushTranslate(double x, double y, double z) {
        pushMatrix(Mat4::translation({x, y, z}));
    }
    void pushRotY(double a) { pushMatrix(Mat4::rotationY(a)); }
    void pushRotX(double a) { pushMatrix(Mat4::rotationX(a)); }
    void pushRotZ(double a) { pushMatrix(Mat4::rotationZ(a)); }
    void pop() {
        if (stack_.size() > 1) stack_.pop_back();
    }

    Vec3 toWorld(const Vec3& p) const { return stack_.back().transformPoint(p); }

    bool empty() const {
        for (const auto& kv : buckets_) {
            if (!kv.second.indices.empty()) return false;
        }
        return true;
    }

    const std::map<std::string, PrimitiveBucket>& buckets() const { return buckets_; }

    PrimitiveBucket& bucket(const std::string& mat) {
        auto& b = buckets_[mat];
        if (b.material.empty()) b.material = mat;
        return b;
    }

    // CCW outward triangle in local space (flips automatically if transform is mirrored).
    void addFlatTri(const std::string& mat, const Vec3& a, const Vec3& b, const Vec3& c) {
        const Mat4& M = stack_.back();
        const Vec3 wa = M.transformPoint(a);
        const Vec3 wb = M.transformPoint(b);
        const Vec3 wc = M.transformPoint(c);
        const Vec3 cr = cross(wb - wa, wc - wa);
        if (lengthSq(cr) < 1e-18) return;
        const Vec3 wn = normalize(cr);
        auto& bk = bucket(mat);
        const uint32_t i0 = bk.pushVertex(wa, wn);
        const uint32_t i1 = bk.pushVertex(wb, wn);
        const uint32_t i2 = bk.pushVertex(wc, wn);
        bk.indices.push_back(i0);
        bk.indices.push_back(i1);
        bk.indices.push_back(i2);
    }

    void addFlatQuad(const std::string& mat, const Vec3& a, const Vec3& b, const Vec3& c, const Vec3& d) {
        addFlatTri(mat, a, b, c);
        addFlatTri(mat, a, c, d);
    }

    // Indexed 4-vertex flat quad (saves 33% vertex memory over split triangles; identical outward flat normal).
    void addQuad4(const std::string& mat, const Vec3& a, const Vec3& b, const Vec3& c, const Vec3& d) {
        const Mat4& M = stack_.back();
        const Vec3 wa = M.transformPoint(a);
        const Vec3 wb = M.transformPoint(b);
        const Vec3 wc = M.transformPoint(c);
        const Vec3 wd = M.transformPoint(d);
        Vec3 cr = cross(wb - wa, wc - wa);
        if (lengthSq(cr) < 1e-18) cr = cross(wc - wa, wd - wa);
        if (lengthSq(cr) < 1e-18) return;
        const Vec3 wn = normalize(cr);
        auto& bk = bucket(mat);
        const uint32_t i0 = bk.pushVertex(wa, wn);
        const uint32_t i1 = bk.pushVertex(wb, wn);
        const uint32_t i2 = bk.pushVertex(wc, wn);
        const uint32_t i3 = bk.pushVertex(wd, wn);
        bk.indices.push_back(i0); bk.indices.push_back(i1); bk.indices.push_back(i2);
        bk.indices.push_back(i0); bk.indices.push_back(i2); bk.indices.push_back(i3);
    }

    // Indexed convex polygon fan (already in local space, CCW outward).
    void addPolyFan(const std::string& mat, const std::vector<Vec3>& pts) {
        if (pts.size() < 3) return;
        const Mat4& M = stack_.back();
        std::vector<Vec3> wp(pts.size());
        for (size_t i = 0; i < pts.size(); ++i) wp[i] = M.transformPoint(pts[i]);
        Vec3 cr{0, 0, 0};
        for (size_t i = 1; i + 1 < wp.size(); ++i) cr += cross(wp[i] - wp[0], wp[i + 1] - wp[0]);
        if (lengthSq(cr) < 1e-16) return;
        const Vec3 wn = normalize(cr);
        auto& bk = bucket(mat);
        const uint32_t base = static_cast<uint32_t>(bk.positions.size() / 3);
        for (const auto& p : wp) bk.pushVertex(p, wn);
        for (size_t i = 1; i + 1 < wp.size(); ++i) {
            bk.indices.push_back(base);
            bk.indices.push_back(base + static_cast<uint32_t>(i));
            bk.indices.push_back(base + static_cast<uint32_t>(i + 1));
        }
    }

    // Compact 24-vertex indexed axis-aligned box centered at (cx, cy, cz).
    void addBoxI(const std::string& mat, double w, double h, double d, double cx = 0, double cy = 0, double cz = 0) {
        const double x0 = cx - w * 0.5, x1 = cx + w * 0.5;
        const double y0 = cy - h * 0.5, y1 = cy + h * 0.5;
        const double z0 = cz - d * 0.5, z1 = cz + d * 0.5;
        addQuad4(mat, {x0, y0, z1}, {x1, y0, z1}, {x1, y1, z1}, {x0, y1, z1});
        addQuad4(mat, {x1, y0, z0}, {x0, y0, z0}, {x0, y1, z0}, {x1, y1, z0});
        addQuad4(mat, {x1, y0, z1}, {x1, y0, z0}, {x1, y1, z0}, {x1, y1, z1});
        addQuad4(mat, {x0, y0, z0}, {x0, y0, z1}, {x0, y1, z1}, {x0, y1, z0});
        addQuad4(mat, {x0, y1, z1}, {x1, y1, z1}, {x1, y1, z0}, {x0, y1, z0});
        addQuad4(mat, {x0, y0, z0}, {x1, y0, z0}, {x1, y0, z1}, {x0, y0, z1});
    }

    // General 8-corner indexed hexahedron: b0..b3 bottom CCW viewed from +Y? Use (x0,z0),(x1,z0),(x1,z1),(x0,z1).
    void addHexI(const std::string& mat,
                 const Vec3& b0, const Vec3& b1, const Vec3& b2, const Vec3& b3,
                 const Vec3& t0, const Vec3& t1, const Vec3& t2, const Vec3& t3) {
        addQuad4(mat, b0, b1, b2, b3); // bottom (-Y)
        addQuad4(mat, t0, t3, t2, t1); // top (+Y)
        addQuad4(mat, b3, b2, t2, t3); // front (+Z)
        addQuad4(mat, b1, b0, t0, t1); // back (-Z)
        addQuad4(mat, b2, b1, t1, t2); // right (+X)
        addQuad4(mat, b0, b3, t3, t0); // left (-X)
    }

    // Compact 4-sided square tube (ideal for rebar, scaffolding bars, crane lattice diagonals).
    void addBar4(const std::string& mat, const Vec3& a, const Vec3& b, double r, bool cap = false) {
        const Vec3 d = b - a;
        if (lengthSq(d) < 1e-12) return;
        Vec3 ex, ey, ez;
        basisFromY(d, ex, ey, ez);
        const Vec3 a0 = a + (-ex - ez) * r, a1 = a + (ex - ez) * r;
        const Vec3 a2 = a + (ex + ez) * r,  a3 = a + (-ex + ez) * r;
        const Vec3 b0 = b + (-ex - ez) * r, b1 = b + (ex - ez) * r;
        const Vec3 b2 = b + (ex + ez) * r,  b3 = b + (-ex + ez) * r;
        addQuad4(mat, a3, a2, b2, b3);
        addQuad4(mat, a1, a0, b0, b1);
        addQuad4(mat, a2, a1, b1, b2);
        addQuad4(mat, a0, a3, b3, b0);
        if (cap) {
            addQuad4(mat, a0, a1, a2, a3);
            addQuad4(mat, b0, b3, b2, b1);
        }
    }

    void addSmoothTri(
        const std::string& mat,
        const Vec3& a, const Vec3& b, const Vec3& c,
        const Vec3& na, const Vec3& nb, const Vec3& nc
    ) {
        const Mat4& M = stack_.back();
        const Vec3 wa = M.transformPoint(a);
        const Vec3 wb = M.transformPoint(b);
        const Vec3 wc = M.transformPoint(c);
        if (lengthSq(cross(wb - wa, wc - wa)) < 1e-18) return;
        auto& bk = bucket(mat);
        const uint32_t i0 = bk.pushVertex(wa, normalize(M.transformDir(na)));
        const uint32_t i1 = bk.pushVertex(wb, normalize(M.transformDir(nb)));
        const uint32_t i2 = bk.pushVertex(wc, normalize(M.transformDir(nc)));
        bk.indices.push_back(i0);
        bk.indices.push_back(i1);
        bk.indices.push_back(i2);
    }

    void addSmoothQuad(
        const std::string& mat,
        const Vec3& a, const Vec3& b, const Vec3& c, const Vec3& d,
        const Vec3& na, const Vec3& nb, const Vec3& nc, const Vec3& nd
    ) {
        addSmoothTri(mat, a, b, c, na, nb, nc);
        addSmoothTri(mat, a, c, d, na, nc, nd);
    }

    // Axis-aligned box centered at (cx, cy, cz).
    void addBox(const std::string& mat, double w, double h, double d, double cx = 0, double cy = 0, double cz = 0) {
        const double x0 = cx - w * 0.5, x1 = cx + w * 0.5;
        const double y0 = cy - h * 0.5, y1 = cy + h * 0.5;
        const double z0 = cz - d * 0.5, z1 = cz + d * 0.5;
        // +Z, -Z, +X, -X, +Y, -Y (all CCW outward)
        addFlatQuad(mat, {x0, y0, z1}, {x1, y0, z1}, {x1, y1, z1}, {x0, y1, z1});
        addFlatQuad(mat, {x1, y0, z0}, {x0, y0, z0}, {x0, y1, z0}, {x1, y1, z0});
        addFlatQuad(mat, {x1, y0, z1}, {x1, y0, z0}, {x1, y1, z0}, {x1, y1, z1});
        addFlatQuad(mat, {x0, y0, z0}, {x0, y0, z1}, {x0, y1, z1}, {x0, y1, z0});
        addFlatQuad(mat, {x0, y1, z1}, {x1, y1, z1}, {x1, y1, z0}, {x0, y1, z0});
        addFlatQuad(mat, {x0, y0, z0}, {x1, y0, z0}, {x1, y0, z1}, {x0, y0, z1});
    }

    // Multi-ring vertical lofted prism (each ring has same vertex count in XZ).
    void addLoftY(
        const std::string& sideMat,
        const std::vector<std::pair<double, std::vector<std::pair<double, double>>>>& tiers,
        const std::string& topMat = "",
        const std::string& botMat = ""
    ) {
        if (tiers.size() < 2) return;
        const size_t n = tiers[0].second.size();
        if (n < 3) return;
        // Ensure CW in (x, z) so cross((p_j - p_i), +Y) points outward.
        // Wait: for x=sin(a), z=cos(a), increasing a moves +Z -> +X (CCW from +Y).
        // Let's verify: p0=(0,0,1), p1=(1,0,0), p0_top=(0,1,1): (p1-p0)x(p0_top-p0) = (1,0,-1)x(0,1,0) = (1,0,1) OUTWARD!
        // For increasing a, signed area sum(x_i*z_j - x_j*z_i) = sin(a0)*cos(a1) - sin(a1)*cos(a0) = sin(a0-a1) < 0.
        double area2 = 0.0;
        for (size_t i = 0; i < n; ++i) {
            const auto& [x0, z0] = tiers[0].second[i];
            const auto& [x1, z1] = tiers[0].second[(i + 1) % n];
            area2 += x0 * z1 - x1 * z0;
        }
        const bool reverseOrder = (area2 > 0.0);

        auto ringPts = [&](size_t t) {
            std::vector<Vec3> out;
            out.reserve(n);
            const double y = tiers[t].first;
            for (size_t i = 0; i < n; ++i) {
                const auto& [x, z] = tiers[t].second[reverseOrder ? (n - 1 - i) : i];
                out.emplace_back(x, y, z);
            }
            return out;
        };

        std::vector<std::vector<Vec3>> rings;
        for (size_t t = 0; t < tiers.size(); ++t) rings.push_back(ringPts(t));

        for (size_t t = 0; t + 1 < rings.size(); ++t) {
            for (size_t i = 0; i < n; ++i) {
                const size_t j = (i + 1) % n;
                addFlatQuad(sideMat, rings[t][i], rings[t][j], rings[t + 1][j], rings[t + 1][i]);
            }
        }
        auto cap = [&](const std::vector<Vec3>& r, const std::string& m, bool isTop) {
            if (m.empty()) return;
            Vec3 cen{};
            for (const auto& p : r) cen += p;
            cen *= (1.0 / static_cast<double>(n));
            for (size_t i = 0; i < n; ++i) {
                const size_t j = (i + 1) % n;
                if (isTop) addFlatTri(m, cen, r[i], r[j]);
                else addFlatTri(m, cen, r[j], r[i]);
            }
        };
        cap(rings.back(), topMat.empty() ? sideMat : topMat, true);
        cap(rings.front(), botMat.empty() ? sideMat : botMat, false);
    }

    // Crisp chamfered / beveled rectangular box centered at (cx, cy, cz).
    void addBeveledBox(
        const std::string& mat,
        double w, double h, double d,
        double cx = 0, double cy = 0, double cz = 0,
        double bevel = 0.03,
        const std::string& topMat = ""
    ) {
        const double hw = w * 0.5, hd = d * 0.5;
        const double bv = std::min({bevel, hw * 0.35, hd * 0.35, h * 0.28});
        auto makeRing = [&](double s) {
            const double b = bv * s;
            const double xw = hw - (bv - b);
            const double zd = hd - (bv - b);
            return std::vector<std::pair<double, double>>{
                {cx - xw + bv, cz + zd}, {cx + xw - bv, cz + zd},
                {cx + xw, cz + zd - bv}, {cx + xw, cz - zd + bv},
                {cx + xw - bv, cz - zd}, {cx - xw + bv, cz - zd},
                {cx - xw, cz - zd + bv}, {cx - xw, cz + zd - bv},
            };
        };
        const double y0 = cy - h * 0.5, y1 = cy + h * 0.5;
        const auto inset = makeRing(0.35);
        const auto full = makeRing(1.0);
        addLoftY(mat, {{y0, inset}, {y0 + bv, full}, {y1 - bv, full}, {y1, inset}},
                 topMat.empty() ? mat : topMat, mat);
    }

    // Vertical cylinder along +Y centered at (cx, cy, cz).
    void addCylinder(
        const std::string& mat,
        double rTop, double rBot, double h, int segs,
        double cx = 0, double cy = 0, double cz = 0,
        bool capTop = true, bool capBot = true, bool smooth = true,
        const std::string& capMat = ""
    ) {
        segs = std::max(3, segs);
        const double y0 = cy - h * 0.5;
        const double y1 = cy + h * 0.5;
        const double dr = rBot - rTop;
        const double sl = std::hypot(dr, h);
        const double nr = (sl > 1e-12) ? (h / sl) : 1.0;
        const double ny = (sl > 1e-12) ? (dr / sl) : 0.0;
        const std::string cm = capMat.empty() ? mat : capMat;

        for (int i = 0; i < segs; ++i) {
            const double a0 = (static_cast<double>(i) / segs) * kTwoPi;
            const double a1 = (static_cast<double>(i + 1) / segs) * kTwoPi;
            const double s0 = std::sin(a0), c0 = std::cos(a0);
            const double s1 = std::sin(a1), c1 = std::cos(a1);
            const Vec3 b0{cx + s0 * rBot, y0, cz + c0 * rBot};
            const Vec3 b1{cx + s1 * rBot, y0, cz + c1 * rBot};
            const Vec3 t1{cx + s1 * rTop, y1, cz + c1 * rTop};
            const Vec3 t0{cx + s0 * rTop, y1, cz + c0 * rTop};
            if (smooth) {
                const Vec3 n0{s0 * nr, ny, c0 * nr};
                const Vec3 n1{s1 * nr, ny, c1 * nr};
                if (rBot > 1e-9 && rTop > 1e-9) {
                    addSmoothQuad(mat, b0, b1, t1, t0, n0, n1, n1, n0);
                } else if (rTop <= 1e-9 && rBot > 1e-9) {
                    const Vec3 nm = normalize(n0 + n1);
                    addSmoothTri(mat, b0, b1, {cx, y1, cz}, n0, n1, nm);
                } else if (rBot <= 1e-9 && rTop > 1e-9) {
                    const Vec3 nm = normalize(n0 + n1);
                    addSmoothTri(mat, {cx, y0, cz}, t1, t0, nm, n1, n0);
                }
            } else {
                addFlatQuad(mat, b0, b1, t1, t0);
            }
            if (capTop && rTop > 1e-9) addFlatTri(cm, {cx, y1, cz}, t0, t1);
            if (capBot && rBot > 1e-9) addFlatTri(cm, {cx, y0, cz}, b1, b0);
        }
    }

    // Hollow circular tube / cylindrical ring along +Y.
    void addTubeY(
        const std::string& mat,
        double rIn, double rOut, double h, int segs,
        double cx = 0, double cy = 0, double cz = 0
    ) {
        const double y0 = cy - h * 0.5, y1 = cy + h * 0.5;
        for (int i = 0; i < segs; ++i) {
            const double a0 = (static_cast<double>(i) / segs) * kTwoPi;
            const double a1 = (static_cast<double>(i + 1) / segs) * kTwoPi;
            const double s0 = std::sin(a0), c0 = std::cos(a0);
            const double s1 = std::sin(a1), c1 = std::cos(a1);
            const Vec3 ob0{cx + s0 * rOut, y0, cz + c0 * rOut};
            const Vec3 ob1{cx + s1 * rOut, y0, cz + c1 * rOut};
            const Vec3 ot1{cx + s1 * rOut, y1, cz + c1 * rOut};
            const Vec3 ot0{cx + s0 * rOut, y1, cz + c0 * rOut};
            const Vec3 ib0{cx + s0 * rIn, y0, cz + c0 * rIn};
            const Vec3 ib1{cx + s1 * rIn, y0, cz + c1 * rIn};
            const Vec3 it1{cx + s1 * rIn, y1, cz + c1 * rIn};
            const Vec3 it0{cx + s0 * rIn, y1, cz + c0 * rIn};
            const Vec3 no0{s0, 0, c0}, no1{s1, 0, c1};
            addSmoothQuad(mat, ob0, ob1, ot1, ot0, no0, no1, no1, no0);
            addSmoothQuad(mat, ib1, ib0, it0, it1, -no1, -no0, -no0, -no1);
            addFlatQuad(mat, ot0, ot1, it1, it0);
            addFlatQuad(mat, ib0, ib1, ob1, ob0);
        }
    }

    // Horizontal circular torus ring in the XZ plane (centered at origin).
    void addTorusXZ(
        const std::string& mat,
        double majorR, double minorR,
        int majorSegs = 24, int minorSegs = 8,
        double arcStart = 0.0, double arcLen = kTwoPi,
        bool smooth = true
    ) {
        const bool closed = std::abs(arcLen - kTwoPi) < 1e-6;
        for (int i = 0; i < majorSegs; ++i) {
            const double u0 = arcStart + (static_cast<double>(i) / majorSegs) * arcLen;
            const double u1 = arcStart + (static_cast<double>(i + 1) / majorSegs) * arcLen;
            const Vec3 r0{std::sin(u0), 0.0, std::cos(u0)};
            const Vec3 r1{std::sin(u1), 0.0, std::cos(u1)};
            const Vec3 c0 = r0 * majorR;
            const Vec3 c1 = r1 * majorR;
            for (int j = 0; j < minorSegs; ++j) {
                const double v0 = (static_cast<double>(j) / minorSegs) * kTwoPi;
                const double v1 = (static_cast<double>(j + 1) / minorSegs) * kTwoPi;
                const Vec3 n00 = r0 * std::cos(v0) + Vec3{0, std::sin(v0), 0};
                const Vec3 n01 = r0 * std::cos(v1) + Vec3{0, std::sin(v1), 0};
                const Vec3 n10 = r1 * std::cos(v0) + Vec3{0, std::sin(v0), 0};
                const Vec3 n11 = r1 * std::cos(v1) + Vec3{0, std::sin(v1), 0};
                const Vec3 p00 = c0 + n00 * minorR;
                const Vec3 p01 = c0 + n01 * minorR;
                const Vec3 p10 = c1 + n10 * minorR;
                const Vec3 p11 = c1 + n11 * minorR;
                // Check winding at u=0, v=0: r=(0,0,1), tangent_u=(1,0,0), tangent_v=(0,1,0) -> tu x tv = (0,0,1) outward!
                if (smooth) addSmoothQuad(mat, p00, p10, p11, p01, n00, n10, n11, n01);
                else addFlatQuad(mat, p00, p10, p11, p01);
            }
        }
        (void)closed;
    }

    // Cylindrical strut spanning exact local endpoints a -> b.
    void addStrut(
        const std::string& mat,
        const Vec3& a, const Vec3& b,
        double rA, double rB = -1.0,
        int segs = 6, bool cap = false
    ) {
        if (rB < 0.0) rB = rA;
        const Vec3 d = b - a;
        const double len = length(d);
        if (len < 1e-6) return;
        Vec3 bx, by, bz;
        basisFromY(d, bx, by, bz);
        pushMatrix(Mat4::fromBasis((a + b) * 0.5, bx, by, bz));
        addCylinder(mat, rB, rA, len, segs, 0, 0, 0, cap, cap, segs >= 10);
        pop();
    }

    // Parallel-transport swept cylindrical tube along an arbitrary 3D polyline (for cables/wires).
    void addPolylineTube(
        const std::string& mat,
        const std::vector<Vec3>& pts,
        double radius,
        int radialSegs = 5,
        bool capEnds = false
    ) {
        if (pts.size() < 2 || radius <= 0.0) return;
        const size_t n = pts.size();
        std::vector<Vec3> tangents(n);
        for (size_t i = 0; i < n; ++i) {
            if (i == 0) tangents[i] = normalize(pts[1] - pts[0]);
            else if (i + 1 == n) tangents[i] = normalize(pts[n - 1] - pts[n - 2]);
            else tangents[i] = normalize(pts[i + 1] - pts[i - 1]);
        }
        Vec3 nx, ny, nz;
        basisFromY(tangents[0], nx, ny, nz);
        std::vector<Vec3> frameX(n), frameZ(n);
        frameX[0] = nx;
        frameZ[0] = nz;
        for (size_t i = 1; i < n; ++i) {
            // Parallel transport previous normal onto plane perpendicular to tangents[i].
            Vec3 tx = frameX[i - 1] - tangents[i] * dot(frameX[i - 1], tangents[i]);
            if (lengthSq(tx) < 1e-10) {
                basisFromY(tangents[i], frameX[i], ny, frameZ[i]);
            } else {
                frameX[i] = normalize(tx);
                frameZ[i] = cross(frameX[i], tangents[i]);
            }
        }
        std::vector<double> cs(radialSegs), sn(radialSegs);
        for (int j = 0; j < radialSegs; ++j) {
            const double a = (static_cast<double>(j) / radialSegs) * kTwoPi;
            sn[j] = std::sin(a);
            cs[j] = std::cos(a);
        }
        for (size_t i = 0; i + 1 < n; ++i) {
            for (int j = 0; j < radialSegs; ++j) {
                const int j1 = (j + 1) % radialSegs;
                const Vec3 n00 = frameX[i] * sn[j] + frameZ[i] * cs[j];
                const Vec3 n01 = frameX[i] * sn[j1] + frameZ[i] * cs[j1];
                const Vec3 n10 = frameX[i + 1] * sn[j] + frameZ[i + 1] * cs[j];
                const Vec3 n11 = frameX[i + 1] * sn[j1] + frameZ[i + 1] * cs[j1];
                addSmoothQuad(
                    mat,
                    pts[i] + n00 * radius,
                    pts[i] + n01 * radius,
                    pts[i + 1] + n11 * radius,
                    pts[i + 1] + n10 * radius,
                    n00, n01, n11, n10
                );
            }
        }
        if (capEnds) {
            for (int j = 0; j < radialSegs; ++j) {
                const int j1 = (j + 1) % radialSegs;
                const Vec3 a0 = pts[0] + (frameX[0] * sn[j] + frameZ[0] * cs[j]) * radius;
                const Vec3 a1 = pts[0] + (frameX[0] * sn[j1] + frameZ[0] * cs[j1]) * radius;
                addFlatTri(mat, pts[0], a1, a0);
                const Vec3 b0 = pts.back() + (frameX.back() * sn[j] + frameZ.back() * cs[j]) * radius;
                const Vec3 b1 = pts.back() + (frameX.back() * sn[j1] + frameZ.back() * cs[j1]) * radius;
                addFlatTri(mat, pts.back(), b0, b1);
            }
        }
    }

    // Faceted geodesic icosphere (frequency 1 = 80 tris, 2 = 320 tris) for alpine radomes!
    void addGeodesicDome(const std::string& mat, double radius, int subdiv = 2, const std::string& frameMat = "", double strutR = 0.0) {
        const double phi = (1.0 + std::sqrt(5.0)) * 0.5;
        std::vector<Vec3> verts = {
            {-1, phi, 0}, {1, phi, 0}, {-1, -phi, 0}, {1, -phi, 0},
            {0, -1, phi}, {0, 1, phi}, {0, -1, -phi}, {0, 1, -phi},
            {phi, 0, -1}, {phi, 0, 1}, {-phi, 0, -1}, {-phi, 0, 1},
        };
        for (auto& v : verts) v = normalize(v);
        std::vector<std::array<int, 3>> tris = {
            {0,11,5},{0,5,1},{0,1,7},{0,7,10},{0,10,11},
            {1,5,9},{5,11,4},{11,10,2},{10,7,6},{7,1,8},
            {3,9,4},{3,4,2},{3,2,6},{3,6,8},{3,8,9},
            {4,9,5},{2,4,11},{6,2,10},{8,6,7},{9,8,1},
        };
        for (int s = 0; s < subdiv; ++s) {
            std::map<std::pair<int, int>, int> midCache;
            auto mid = [&](int a, int b) {
                const auto key = a < b ? std::make_pair(a, b) : std::make_pair(b, a);
                auto it = midCache.find(key);
                if (it != midCache.end()) return it->second;
                const int id = static_cast<int>(verts.size());
                verts.push_back(normalize(verts[a] + verts[b]));
                midCache[key] = id;
                return id;
            };
            std::vector<std::array<int, 3>> next;
            next.reserve(tris.size() * 4);
            for (const auto& t : tris) {
                const int a = mid(t[0], t[1]);
                const int b = mid(t[1], t[2]);
                const int c = mid(t[2], t[0]);
                next.push_back({t[0], a, c});
                next.push_back({t[1], b, a});
                next.push_back({t[2], c, b});
                next.push_back({a, b, c});
            }
            tris = std::move(next);
        }
        std::map<std::pair<int, int>, bool> edges;
        for (const auto& t : tris) {
            const Vec3 p0 = verts[t[0]] * radius;
            const Vec3 p1 = verts[t[1]] * radius;
            const Vec3 p2 = verts[t[2]] * radius;
            // Ensure outward winding
            if (dot(cross(p1 - p0, p2 - p0), p0) >= 0.0) addFlatTri(mat, p0, p1, p2);
            else addFlatTri(mat, p0, p2, p1);
            if (!frameMat.empty() && strutR > 0.0) {
                for (int e = 0; e < 3; ++e) {
                    const int u = t[e], v = t[(e + 1) % 3];
                    const auto key = u < v ? std::make_pair(u, v) : std::make_pair(v, u);
                    if (!edges[key]) {
                        edges[key] = true;
                        addStrut(frameMat, verts[u] * (radius + strutR * 0.25), verts[v] * (radius + strutR * 0.25), strutR, strutR, 4);
                    }
                }
            }
        }
    }

    // Smooth UV sphere (used only for Fresnel beacon domes & spherical optical lenses).
    void addSphere(const std::string& mat, double radius, int latSegs = 12, int lonSegs = 18, double cy = 0.0, bool hemiTopOnly = false) {
        const double thetaMax = hemiTopOnly ? (kPi * 0.5) : kPi;
        for (int i = 0; i < latSegs; ++i) {
            const double t0 = (static_cast<double>(i) / latSegs) * thetaMax;
            const double t1 = (static_cast<double>(i + 1) / latSegs) * thetaMax;
            const double st0 = std::sin(t0), ct0 = std::cos(t0);
            const double st1 = std::sin(t1), ct1 = std::cos(t1);
            for (int j = 0; j < lonSegs; ++j) {
                const double p0 = (static_cast<double>(j) / lonSegs) * kTwoPi;
                const double p1 = (static_cast<double>(j + 1) / lonSegs) * kTwoPi;
                const Vec3 n00{st0 * std::sin(p0), ct0, st0 * std::cos(p0)};
                const Vec3 n01{st0 * std::sin(p1), ct0, st0 * std::cos(p1)};
                const Vec3 n10{st1 * std::sin(p0), ct1, st1 * std::cos(p0)};
                const Vec3 n11{st1 * std::sin(p1), ct1, st1 * std::cos(p1)};
                const Vec3 c{0, cy, 0};
                if (i == 0) addSmoothTri(mat, c + n00 * radius, c + n10 * radius, c + n11 * radius, n00, n10, n11);
                else if (!hemiTopOnly && i + 1 == latSegs) addSmoothTri(mat, c + n00 * radius, c + n10 * radius, c + n01 * radius, n00, n10, n01);
                else addSmoothQuad(mat, c + n00 * radius, c + n10 * radius, c + n11 * radius, c + n01 * radius, n00, n10, n11, n01);
            }
        }
    }

    // Ring of hex flange bolts centered at (0, y, 0).
    void addBoltRing(const std::string& mat, double rRing, double y, double boltR, double boltH, int count) {
        for (int i = 0; i < count; ++i) {
            const double a = (static_cast<double>(i) / count) * kTwoPi;
            addCylinder(mat, boltR, boltR * 1.05, boltH, 6, std::sin(a) * rRing, y + boltH * 0.5, std::cos(a) * rRing, true, false, false);
        }
    }

    // Open-bar metallic grating floor deck centered at (cx, y, cz).
    void addGrateDeck(const std::string& frameMat, const std::string& grateMat, double w, double d, double thick, double cx, double y, double cz, double step = 0.24) {
        addBox(frameMat, w, thick, 0.08, cx, y, cz + d * 0.5 - 0.04);
        addBox(frameMat, w, thick, 0.08, cx, y, cz - d * 0.5 + 0.04);
        addBox(frameMat, 0.08, thick, d, cx + w * 0.5 - 0.04, y, cz);
        addBox(frameMat, 0.08, thick, d, cx - w * 0.5 + 0.04, y, cz);
        addBox(grateMat, w - 0.14, thick * 0.25, d - 0.14, cx, y + thick * 0.2, cz);
        const int nx = std::max(2, static_cast<int>(w / step));
        for (int i = 1; i < nx; ++i) {
            const double x = cx - w * 0.5 + (static_cast<double>(i) / nx) * w;
            addBox(frameMat, 0.022, thick * 0.72, d - 0.08, x, y + thick * 0.08, cz);
        }
        const int nz = std::max(2, static_cast<int>(d / (step * 1.8)));
        for (int j = 1; j < nz; ++j) {
            const double z = cz - d * 0.5 + (static_cast<double>(j) / nz) * d;
            addBox(frameMat, w - 0.08, thick * 0.52, 0.020, cx, y + thick * 0.04, z);
        }
    }

    // Tubular safety handrail loop along 3D perimeter waypoints (resting at p.y).
    void addHandrailLoop(const std::string& mat, const std::vector<Vec3>& pts, double h = 1.08, bool closed = true, double kickH = 0.12) {
        const size_t n = pts.size();
        if (n < 2) return;
        const size_t segs = closed ? n : n - 1;
        for (size_t i = 0; i < segs; ++i) {
            const Vec3& a = pts[i];
            const Vec3& b = pts[(i + 1) % n];
            const double len = length(b - a);
            const int posts = std::max(1, static_cast<int>(std::round(len / 1.35)));
            for (int p = 0; p < posts; ++p) {
                const Vec3 base = lerp(a, b, static_cast<double>(p) / posts);
                addStrut(mat, base, base + Vec3{0, h, 0}, 0.024, 0.024, 6);
            }
            if (!closed && i + 1 == segs) addStrut(mat, b, b + Vec3{0, h, 0}, 0.024, 0.024, 6);
            addStrut(mat, a + Vec3{0, h, 0}, b + Vec3{0, h, 0}, 0.026, 0.026, 6);
            addStrut(mat, a + Vec3{0, h * 0.54, 0}, b + Vec3{0, h * 0.54, 0}, 0.019, 0.019, 5);
            if (kickH > 0.01) {
                addStrut(mat, a + Vec3{0, kickH * 0.5, 0}, b + Vec3{0, kickH * 0.5, 0}, 0.018, 0.018, 4);
            }
        }
    }

    size_t triangleCount() const {
        size_t t = 0;
        for (const auto& kv : buckets_) t += kv.second.indices.size() / 3;
        return t;
    }

private:
    std::vector<Mat4> stack_;
    std::map<std::string, PrimitiveBucket> buckets_;
};

// Hierarchical node tree exported directly into glTF 2.0 (preserves exact articulation pivots).
struct ExhibitNode {
    std::string name;
    Vec3 translation{0, 0, 0};
    MeshBuilder mesh;
    std::vector<ExhibitNode> children;
    std::array<double, 4> rotation{0, 0, 0, 1}; // optional XYZW unit quaternion
};

} // namespace frontier::comms

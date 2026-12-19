#pragma once
// ============================================================================
// Frontier Building Engine v17 — Spline-Based Procedural Road & Street System
//
// Features:
//  - 2D Catmull-Rom / cubic Bezier road splines with automatic curve-curve
//    intersection detection and N-way hub clustering (2, 3, 4, 5, 6+ curves
//    meeting at a single point form one unified N-way junction).
//  - Automatic per-arm curb-edge trimming & quadratic Bezier fillet curb returns
//    supporting sharp acute (25°-90°) crisscrossing roads without self-overlap.
//  - Continuous heightFn(x, z) incline/hill/mountain conformity (Flat,
//    GentleSlope, SteepRidge) with crowned asphalt, concrete cutaway diorama
//    skirt, retaining walls, and building lot foundation-depth solver.
//  - Segmented alternating granite curbstones, concrete gutter pans, running-bond
//    tiled sidewalk paving (auto-culled at overlapping corridors/junctions),
//    dropped-curb ADA ramps with raised yellow tactile dome strips.
//  - Parallel & 45-degree angled parking bays (including blue accessible stalls,
//    wheel stops, crisp stall dividers & protective curb bulb-outs).
//  - Recessed cast-iron stormwater drain grates w/ curb-inlet hoods, circular
//    bolted utility manholes, and flush sidewalk handhole hatches.
//  - Real 3D multi-layered potholes (jagged cracked asphalt rim, recessed gravel
//    sub-base, loose aggregate chunks, optional physical wet puddle water)
//    emitted into toggleable `Potholes_Light` and `Potholes_Extra` nodes.
//  - Crisp road markings (dashed white, double yellow, zebra crosswalks, stop
//    bars, lane arrows, yield triangles) and strictly upright city props
//    (curved LED streetlamps, mast-arm traffic signals, fire hydrants, benches,
//    bins, bike racks, utility cabinets, postboxes, STOP/street/speed signs,
//    parking pay-station, glass bus shelter, tree pits w/ grates, cones).
//  - Toggleable `RoadSplineViz` overlay displaying spline curves & hub beacons.
// ============================================================================

#include "comms_mesh.hpp"
#include "bldg_materials.hpp"
#include "bldg_street_props.hpp"
#include <algorithm>
#include <array>
#include <cmath>
#include <functional>
#include <limits>
#include <string>
#include <vector>

namespace frontier::bldg {

struct Vec2 {
    double x = 0.0;
    double z = 0.0;
};

inline Vec2 operator+(const Vec2& a, const Vec2& b) { return {a.x + b.x, a.z + b.z}; }
inline Vec2 operator-(const Vec2& a, const Vec2& b) { return {a.x - b.x, a.z - b.z}; }
inline Vec2 operator*(const Vec2& a, double s) { return {a.x * s, a.z * s}; }
inline Vec2 operator/(const Vec2& a, double s) { return {a.x / s, a.z / s}; }
inline double dot2(const Vec2& a, const Vec2& b) { return a.x * b.x + a.z * b.z; }
inline double cross2(const Vec2& a, const Vec2& b) { return a.x * b.z - a.z * b.x; }
inline double len2Sq(const Vec2& a) { return a.x * a.x + a.z * a.z; }
inline double len2(const Vec2& a) { return std::sqrt(len2Sq(a)); }
inline Vec2 norm2(const Vec2& a) {
    const double l = len2(a);
    return (l > 1e-9) ? Vec2{a.x / l, a.z / l} : Vec2{1.0, 0.0};
}
inline Vec2 rightPerp(const Vec2& t) { return {-t.z, t.x}; } // right of +t in XZ when +Y is up
inline Vec2 lerp2(const Vec2& a, const Vec2& b, double u) { return {a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u}; }

// Emit a quad strictly guaranteed to face upward (+Y > 0) — prevents inverted faces on arbitrary angles/slopes!
inline void addQuad4Up(MeshBuilder& mb, const std::string& mat,
                       const Vec3& a, const Vec3& b, const Vec3& c, const Vec3& d) {
    const Vec3 ab{b.x - a.x, b.y - a.y, b.z - a.z};
    const Vec3 ac{c.x - a.x, c.y - a.y, c.z - a.z};
    const double ny = ab.z * ac.x - ab.x * ac.z;
    if (ny >= 0.0) mb.addQuad4(mat, a, b, c, d);
    else           mb.addQuad4(mat, a, d, c, b);
}

// Emit an oriented extruded curb/block prism with top sloping smoothly across endpoints (a0->a1) and side width (inner->outer)
inline void addOrientedPrism(MeshBuilder& mb, const std::string& mat,
                             const Vec3& in0, const Vec3& out0,
                             const Vec3& out1, const Vec3& in1,
                             double yBot0, double yBot1) {
    // Choose ordering matching addHexI: (x0,z0),(x1,z0),(x1,z1),(x0,z1) so top normal points +Y
    const Vec3 e1{out0.x - in0.x, 0, out0.z - in0.z};
    const Vec3 e2{in1.x - in0.x, 0, in1.z - in0.z};
    const double ny = e1.z * e2.x - e1.x * e2.z;
    Vec3 t0 = in0, t1 = out0, t2 = out1, t3 = in1;
    Vec3 b0{t0.x, yBot0, t0.z}, b1{t1.x, yBot0, t1.z}, b2{t2.x, yBot1, t2.z}, b3{t3.x, yBot1, t3.z};
    if (ny > 0.0) {
        std::swap(t1, t3);
        std::swap(b1, b3);
    }
    mb.addHexI(mat, b0, b1, b2, b3, t0, t1, t2, t3);
}

// Emit a quad whose outward normal faces toward `target` (guarantees inward-facing hollow pit walls & outward skirts!)
inline void addQuadFacing(MeshBuilder& mb, const std::string& mat,
                          const Vec3& a, const Vec3& b, const Vec3& c, const Vec3& d,
                          const Vec3& target) {
    const Vec3 ab{b.x - a.x, b.y - a.y, b.z - a.z};
    const Vec3 ac{c.x - a.x, c.y - a.y, c.z - a.z};
    const Vec3 n{ab.y * ac.z - ab.z * ac.y, ab.z * ac.x - ab.x * ac.z, ab.x * ac.y - ab.y * ac.x};
    const Vec3 to{target.x - a.x, target.y - a.y, target.z - a.z};
    if (n.x * to.x + n.y * to.y + n.z * to.z >= 0.0) mb.addQuad4(mat, a, b, c, d);
    else                                              mb.addQuad4(mat, a, d, c, b);
}

inline void addTri3Up(MeshBuilder& mb, const std::string& mat,
                      const Vec3& a, const Vec3& b, const Vec3& c) {
    const double area2 = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
    if (std::abs(area2) < 1e-8) return;
    addQuad4Up(mb, mat, a, b, c, c);
}

// ---------------------------------------------------------------------------
// Exact 2D Polygon CSG Boolean Subtraction & Ear-Clipping Triangulation
// (XZ plane; positive signedArea2D means cross2(v1-v0, v2-v0) > 0, i.e. CCW in (x,z))
// ---------------------------------------------------------------------------
using Poly2 = std::vector<Vec2>;

inline double signedArea2D(const Poly2& p) {
    if (p.size() < 3) return 0.0;
    double a = 0.0;
    for (size_t i = 0; i < p.size(); ++i) {
        const Vec2& u = p[i];
        const Vec2& v = p[(i + 1) % p.size()];
        a += u.x * v.z - v.x * u.z;
    }
    return 0.5 * a;
}

inline Poly2 cleanPoly2D(const Poly2& in, double eps = 1e-3) {
    Poly2 out;
    out.reserve(in.size());
    const double eps2 = eps * eps;
    for (const Vec2& v : in) {
        if (out.empty() || len2Sq(v - out.back()) > eps2) out.push_back(v);
    }
    while (out.size() > 1 && len2Sq(out.front() - out.back()) <= eps2) out.pop_back();
    if (out.size() < 3) return out;
    // Remove nearly-collinear redundant vertices
    Poly2 res;
    res.reserve(out.size());
    for (size_t i = 0; i < out.size(); ++i) {
        const Vec2& prev = out[(i + out.size() - 1) % out.size()];
        const Vec2& cur  = out[i];
        const Vec2& next = out[(i + 1) % out.size()];
        const Vec2 e0 = norm2(cur - prev);
        const Vec2 e1 = norm2(next - cur);
        if (std::abs(cross2(e0, e1)) > 1e-4 || dot2(e0, e1) < 0.0) res.push_back(cur);
    }
    return res;
}

inline void ensureCCW2D(Poly2& p) {
    if (signedArea2D(p) < 0.0) std::reverse(p.begin(), p.end());
}

inline bool pointInPoly2D(const Vec2& pt, const Poly2& poly) {
    if (poly.size() < 3) return false;
    bool inside = false;
    for (size_t i = 0, j = poly.size() - 1; i < poly.size(); j = i++) {
        const Vec2& a = poly[i];
        const Vec2& b = poly[j];
        if (((a.z > pt.z) != (b.z > pt.z)) &&
            (pt.x < (b.x - a.x) * (pt.z - a.z) / (b.z - a.z + 1e-18) + a.x)) {
            inside = !inside;
        }
    }
    return inside;
}

inline double distToPolyEdges2D(const Vec2& pt, const Poly2& poly) {
    double best2 = 1e18;
    for (size_t i = 0; i < poly.size(); ++i) {
        const Vec2& a = poly[i];
        const Vec2& b = poly[(i + 1) % poly.size()];
        const Vec2 ab = b - a;
        const double l2 = std::max(1e-12, len2Sq(ab));
        const double u = clamp(dot2(pt - a, ab) / l2, 0.0, 1.0);
        best2 = std::min(best2, len2Sq(pt - (a + ab * u)));
    }
    return std::sqrt(best2);
}

inline double distToPolyline2D(const Vec2& pt, const std::vector<Vec2>& line) {
    double best2 = 1e18;
    for (size_t i = 0; i + 1 < line.size(); ++i) {
        const Vec2 ab = line[i + 1] - line[i];
        const double l2 = std::max(1e-12, len2Sq(ab));
        const double u = clamp(dot2(pt - line[i], ab) / l2, 0.0, 1.0);
        best2 = std::min(best2, len2Sq(pt - (line[i] + ab * u)));
    }
    return std::sqrt(best2);
}

// Sutherland-Hodgman clip keeping half-plane cross2(eb - ea, p - ea) >= 0 (left of ea->eb)
inline Poly2 clipPolyHalfPlane(const Poly2& poly, const Vec2& ea, const Vec2& eb) {
    Poly2 out;
    if (poly.size() < 3) return out;
    const Vec2 ed = eb - ea;
    auto eval = [&](const Vec2& p) -> double { return cross2(ed, p - ea); };
    const double eps = -1e-7;
    out.reserve(poly.size() + 1);
    for (size_t i = 0; i < poly.size(); ++i) {
        const Vec2& cur = poly[i];
        const Vec2& nxt = poly[(i + 1) % poly.size()];
        const double dc = eval(cur), dn = eval(nxt);
        const bool ic = dc >= eps, in = dn >= eps;
        if (ic && in) {
            out.push_back(nxt);
        } else if (ic && !in) {
            const double t = dc / (dc - dn);
            out.push_back(lerp2(cur, nxt, clamp(t, 0.0, 1.0)));
        } else if (!ic && in) {
            const double t = dc / (dc - dn);
            out.push_back(lerp2(cur, nxt, clamp(t, 0.0, 1.0)));
            out.push_back(nxt);
        }
    }
    return out;
}

// Intersect convex `subj` with convex CCW `clip`
inline Poly2 intersectConvex2D(Poly2 subj, const Poly2& clipCCW) {
    for (size_t i = 0; i < clipCCW.size() && subj.size() >= 3; ++i) {
        subj = clipPolyHalfPlane(subj, clipCCW[i], clipCCW[(i + 1) % clipCCW.size()]);
    }
    return cleanPoly2D(subj, 5e-4);
}

struct ConvexHole2D {
    Poly2 pts; // strictly CCW (signedArea2D > 0)
    Vec2 bbMin{ 1e9,  1e9};
    Vec2 bbMax{-1e9, -1e9};
    void finish() {
        ensureCCW2D(pts);
        bbMin = { 1e9,  1e9};
        bbMax = {-1e9, -1e9};
        for (const Vec2& v : pts) {
            bbMin.x = std::min(bbMin.x, v.x); bbMin.z = std::min(bbMin.z, v.z);
            bbMax.x = std::max(bbMax.x, v.x); bbMax.z = std::max(bbMax.z, v.z);
        }
    }
    bool overlaps(const Vec2& pMin, const Vec2& pMax) const {
        return !(pMax.x < bbMin.x - 1e-4 || pMin.x > bbMax.x + 1e-4 ||
                 pMax.z < bbMin.z - 1e-4 || pMin.z > bbMax.z + 1e-4);
    }
};

inline ConvexHole2D makeCircleHole2D(Vec2 c, double r, int sides = 12) {
    ConvexHole2D h;
    h.pts.reserve(sides);
    for (int i = 0; i < sides; ++i) {
        const double a = kTwoPi * (static_cast<double>(i) / sides);
        h.pts.push_back({c.x + std::cos(a) * r, c.z + std::sin(a) * r});
    }
    h.finish();
    return h;
}

inline ConvexHole2D makeRectHole2D(Vec2 c, Vec2 axisX, Vec2 axisZ, double halfX, double halfZ) {
    ConvexHole2D h;
    const Vec2 ux = norm2(axisX) * halfX;
    const Vec2 uz = norm2(axisZ) * halfZ;
    h.pts = {c - ux - uz, c + ux - uz, c + ux + uz, c - ux + uz};
    h.finish();
    return h;
}

inline void polyBounds2D(const Poly2& p, Vec2& mn, Vec2& mx) {
    mn = { 1e9,  1e9}; mx = {-1e9, -1e9};
    for (const Vec2& v : p) {
        mn.x = std::min(mn.x, v.x); mn.z = std::min(mn.z, v.z);
        mx.x = std::max(mx.x, v.x); mx.z = std::max(mx.z, v.z);
    }
}

// Exact 2D convex-minus-convex boolean difference: returns convex non-overlapping fragments of `subj \ hole`
inline std::vector<Poly2> subtractHole2D(const Poly2& subj, const ConvexHole2D& hole) {
    std::vector<Poly2> out;
    if (subj.size() < 3) return out;
    Vec2 mn, mx; polyBounds2D(subj, mn, mx);
    if (!hole.overlaps(mn, mx) || hole.pts.size() < 3) {
        out.push_back(subj);
        return out;
    }
    Poly2 rem = subj;
    bool touched = false;
    for (size_t i = 0; i < hole.pts.size() && rem.size() >= 3; ++i) {
        const Vec2& ea = hole.pts[i];
        const Vec2& eb = hole.pts[(i + 1) % hole.pts.size()];
        // Outside of CCW hole = right of ea->eb = left of eb->ea
        Poly2 outside = clipPolyHalfPlane(rem, eb, ea);
        if (outside.size() >= 3 && std::abs(signedArea2D(outside)) > 1e-6) {
            out.push_back(cleanPoly2D(outside, 5e-4));
        }
        rem = clipPolyHalfPlane(rem, ea, eb);
        if (rem.size() < 3) {
            // `subj` lay completely outside this edge of `hole` -> unchanged!
            return {subj};
        }
        touched = true;
    }
    if (!touched || std::abs(signedArea2D(rem)) <= 1e-6) return {subj};
    // Discard `rem` (it is the exact boolean-cut interior of the hole!)
    std::vector<Poly2> filtered;
    filtered.reserve(out.size());
    for (auto& f : out) if (f.size() >= 3 && std::abs(signedArea2D(f)) > 1e-6) filtered.push_back(std::move(f));
    return filtered;
}

inline std::vector<Poly2> subtractHoles2D(const Poly2& convexSubj, const std::vector<ConvexHole2D>& holes) {
    Poly2 start = cleanPoly2D(convexSubj, 5e-4);
    if (start.size() < 3 || std::abs(signedArea2D(start)) <= 1e-6) return {};
    ensureCCW2D(start);
    std::vector<Poly2> pieces{std::move(start)};
    Vec2 smn, smx; polyBounds2D(pieces[0], smn, smx);
    for (const auto& h : holes) {
        if (!h.overlaps(smn, smx)) continue;
        std::vector<Poly2> next;
        for (const auto& pc : pieces) {
            auto sub = subtractHole2D(pc, h);
            for (auto& sp : sub) next.push_back(std::move(sp));
        }
        pieces = std::move(next);
        if (pieces.empty()) break;
    }
    return pieces;
}

// Emit a convex 2D polygon after exact boolean subtraction of all overlapping `holes`, lifting vertices via `yFn`
template <typename YFn>
inline void emitPolyWithHoles(MeshBuilder& mb, const std::string& mat,
                              const Poly2& convexSubj,
                              const std::vector<ConvexHole2D>& holes,
                              const YFn& yFn) {
    const auto pieces = subtractHoles2D(convexSubj, holes);
    for (const auto& pc : pieces) {
        if (pc.size() < 3) continue;
        const Vec3 v0{pc[0].x, yFn(pc[0].x, pc[0].z), pc[0].z};
        if (pc.size() == 4) {
            const Vec3 v1{pc[1].x, yFn(pc[1].x, pc[1].z), pc[1].z};
            const Vec3 v2{pc[2].x, yFn(pc[2].x, pc[2].z), pc[2].z};
            const Vec3 v3{pc[3].x, yFn(pc[3].x, pc[3].z), pc[3].z};
            addQuad4Up(mb, mat, v0, v1, v2, v3);
        } else {
            for (size_t i = 1; i + 1 < pc.size(); ++i) {
                const Vec3 v1{pc[i].x, yFn(pc[i].x, pc[i].z), pc[i].z};
                const Vec3 v2{pc[i + 1].x, yFn(pc[i + 1].x, pc[i + 1].z), pc[i + 1].z};
                addTri3Up(mb, mat, v0, v1, v2);
            }
        }
    }
}

// Exact 2D ear-clipping triangulation of any simple polygon (convex OR concave!)
inline std::vector<std::array<Vec2, 3>> triangulatePoly2D(Poly2 poly) {
    std::vector<std::array<Vec2, 3>> tris;
    poly = cleanPoly2D(poly, 1e-3);
    if (poly.size() < 3) return tris;
    ensureCCW2D(poly);
    std::vector<size_t> idx(poly.size());
    for (size_t i = 0; i < poly.size(); ++i) idx[i] = i;

    auto ptInTri = [](const Vec2& p, const Vec2& a, const Vec2& b, const Vec2& c) -> bool {
        const double c1 = cross2(b - a, p - a);
        const double c2 = cross2(c - b, p - b);
        const double c3 = cross2(a - c, p - c);
        return (c1 >= -1e-6 && c2 >= -1e-6 && c3 >= -1e-6);
    };

    int guard = static_cast<int>(poly.size() * poly.size()) + 16;
    while (idx.size() > 3 && guard-- > 0) {
        bool clipped = false;
        const size_t n = idx.size();
        for (size_t i = 0; i < n; ++i) {
            const Vec2& a = poly[idx[(i + n - 1) % n]];
            const Vec2& b = poly[idx[i]];
            const Vec2& c = poly[idx[(i + 1) % n]];
            if (cross2(b - a, c - a) <= 1e-7) continue; // reflex or collinear
            bool anyInside = false;
            for (size_t j = 0; j < n; ++j) {
                if (j == i || j == (i + n - 1) % n || j == (i + 1) % n) continue;
                const Vec2& p = poly[idx[j]];
                if (len2Sq(p - a) < 1e-8 || len2Sq(p - b) < 1e-8 || len2Sq(p - c) < 1e-8) continue;
                if (ptInTri(p, a, b, c)) { anyInside = true; break; }
            }
            if (!anyInside) {
                tris.push_back({a, b, c});
                idx.erase(idx.begin() + static_cast<std::ptrdiff_t>(i));
                clipped = true;
                break;
            }
        }
        if (!clipped) {
            // Degenerate/slightly-self-touching fallback: clip sharpest convex vertex to terminate cleanly
            size_t best = 0;
            double bestA = -1e18;
            for (size_t i = 0; i < n; ++i) {
                const double ar = cross2(poly[idx[i]] - poly[idx[(i + n - 1) % n]],
                                         poly[idx[(i + 1) % n]] - poly[idx[(i + n - 1) % n]]);
                if (ar > bestA) { bestA = ar; best = i; }
            }
            tris.push_back({poly[idx[(best + n - 1) % n]], poly[idx[best]], poly[idx[(best + 1) % n]]});
            idx.erase(idx.begin() + static_cast<std::ptrdiff_t>(best));
        }
    }
    if (idx.size() == 3) {
        const Vec2& a = poly[idx[0]], b = poly[idx[1]], c = poly[idx[2]];
        if (std::abs(cross2(b - a, c - a)) > 1e-7) tris.push_back({a, b, c});
    }
    return tris;
}

// ---------------------------------------------------------------------------
// Terrain Height Profile Functions (Flat / GentleSlope / SteepRidge)
// ---------------------------------------------------------------------------
enum class TerrainProfile : uint8_t {
    Flat = 0,
    GentleSlope = 1,
    SteepRidge = 2,
};

using HeightFn = std::function<double(double, double)>;

inline HeightFn makeTerrainHeightFn(TerrainProfile profile, double halfExtent = 30.0) {
    switch (profile) {
        case TerrainProfile::Flat:
            return [](double, double) { return 0.0; };
        case TerrainProfile::GentleSlope:
            // Smooth ~12% incline rising toward -Z (plus subtle rolling cross-contour)
            return [halfExtent](double x, double z) {
                const double u = clamp((-z + halfExtent * 0.65) / (halfExtent * 1.45), 0.0, 1.25);
                const double ramp = u * u * (3.0 - 2.0 * std::min(1.0, u)) * 5.2 + std::max(0.0, u - 1.0) * 1.6;
                const double roll = 0.55 * std::sin(x * 0.095) * std::cos(z * 0.065);
                return ramp + roll;
            };
        case TerrainProfile::SteepRidge:
            // Dramatic ~18% hillside + gentle rounded saddle climbing from SE (+X,+Z) up to NW (-X,-Z)
            return [](double x, double z) {
                const double diag = (-0.68 * z - 0.52 * x + 20.0) * 0.145;
                const double ridge = 1.65 * std::exp(-((x + 12.0) * (x + 12.0) + (z + 12.0) * (z + 12.0)) / 360.0);
                const double swell = 0.45 * std::sin(x * 0.11 + 0.5) * std::sin(z * 0.09);
                return std::max(0.0, diag + ridge + swell);
            };
    }
    return [](double, double) { return 0.0; };
}

struct LotElevation {
    double minY = 0.0;
    double maxY = 0.0;
    double centerY = 0.0;
    double avgY = 0.0;
};

inline LotElevation sampleLotElevation(const HeightFn& hfn, double cx, double cz, double hw, double hd) {
    LotElevation e;
    e.centerY = hfn(cx, cz);
    e.minY = 1e9;
    e.maxY = -1e9;
    double sum = 0.0;
    int cnt = 0;
    for (int ix = -1; ix <= 1; ++ix) {
        for (int iz = -1; iz <= 1; ++iz) {
            const double y = hfn(cx + ix * hw, cz + iz * hd);
            e.minY = std::min(e.minY, y);
            e.maxY = std::max(e.maxY, y);
            sum += y;
            ++cnt;
        }
    }
    e.avgY = sum / std::max(1, cnt);
    return e;
}

// ---------------------------------------------------------------------------
// Strictly Upright City Street Props (seated at y = terrain/sidewalk top)
// ---------------------------------------------------------------------------
inline void addStreetLampCurved(MeshBuilder& mb, double x, double y, double z, double yaw, double h = 6.4, double armL = 1.85) {
    props::addStreetLampSleekArm(mb, x, y, z, yaw, h, armL);
}

inline void addTrafficSignalMast(MeshBuilder& mb, double x, double y, double z, double yaw, double armL = 4.2, int activeAspect = 2, int style = 0) {
    if (style % 3 == 0) {
        props::addTrafficSignalFlatMast(mb, x, y, z, yaw, armL, 3, activeAspect, true);
    } else if (style % 3 == 1) {
        props::addTrafficSignalFlatMast(mb, x, y, z, yaw, armL, 4, activeAspect, true);
    } else {
        props::addTrafficSignalHoodedPost(mb, x, y, z, yaw, false, false, activeAspect, false, armL);
    }
}

inline void addFireHydrant(MeshBuilder& mb, double x, double y, double z, double yaw = 0.0) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addCylinder("bldg_cast_iron", 0.18, 0.16, 0.24, 8, 0, -0.02, 0);
    mb.addCylinder("bldg_hydrant_red", 0.135, 0.135, 0.52, 8, 0, 0.34, 0);
    mb.addCylinder("bldg_hydrant_red", 0.175, 0.155, 0.08, 8, 0, 0.62, 0);
    mb.addCylinder("bldg_hydrant_red", 0.125, 0.055, 0.12, 8, 0, 0.72, 0);
    mb.addCylinder("bldg_brass_warm", 0.048, 0.048, 0.06, 6, 0, 0.80, 0); // top pentagon operating nut
    // Twin side hose discharge nozzles + front pumper steamer nozzle
    mb.pushTRS({0, 0.44, 0}, {0, 0, kPi * 0.5});
    mb.addCylinder("bldg_hydrant_red", 0.055, 0.055, 0.38, 6, 0, 0, 0);
    mb.addCylinder("bldg_brass_warm", 0.062, 0.062, 0.04, 6, 0,  0.19, 0);
    mb.addCylinder("bldg_brass_warm", 0.062, 0.062, 0.04, 6, 0, -0.19, 0);
    mb.pop();
    mb.pushTRS({0, 0.42, 0.12}, {kPi * 0.5, 0, 0});
    mb.addCylinder("bldg_brass_warm", 0.068, 0.068, 0.10, 6, 0, 0, 0);
    mb.pop();
    mb.pop();
}

inline void addParkBench(MeshBuilder& mb, double x, double y, double z, double yaw) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    for (double sx : {-0.68, 0.68}) {
        mb.addBoxI("bldg_cast_iron", 0.08, 0.62, 0.46, sx, 0.14, 0.0);
        mb.addBoxI("bldg_cast_iron", 0.07, 0.52, 0.07, sx, 0.64, -0.22);
        mb.addBoxI("bldg_cast_iron", 0.07, 0.22, 0.42, sx, 0.54, 0.0); // armrest
    }
    for (int i = 0; i < 4; ++i) {
        mb.addBoxI("bldg_timber_warm", 1.58, 0.045, 0.085, 0, 0.44, -0.15 + i * 0.105);
    }
    for (int i = 0; i < 3; ++i) {
        mb.addBoxI("bldg_timber_warm", 1.58, 0.085, 0.042, 0, 0.58 + i * 0.11, -0.22 - i * 0.02);
    }
    mb.pop();
}

inline void addTrashBin(MeshBuilder& mb, double x, double y, double z, double yaw = 0.0) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addCylinder("bldg_cast_iron", 0.24, 0.22, 0.18, 8, 0, -0.02, 0);
    mb.addCylinder("bldg_frame_dark", 0.22, 0.23, 0.72, 8, 0, 0.42, 0);
    mb.addCylinder("bldg_sign_green", 0.235, 0.235, 0.08, 8, 0, 0.68, 0);
    mb.addCylinder("bldg_cast_iron", 0.25, 0.18, 0.14, 8, 0, 0.85, 0);
    mb.pop();
}

inline void addStreetBikeRack(MeshBuilder& mb, double x, double y, double z, double yaw, int hoops = 3) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addBoxI("bldg_cast_iron", hoops * 0.58 + 0.22, 0.10, 0.68, 0, -0.02, 0);
    for (int i = 0; i < hoops; ++i) {
        const double hx = -(hoops - 1) * 0.29 + i * 0.58;
        mb.addBar4("bldg_scaffold_galv", {hx, 0.0, -0.24}, {hx, 0.74, -0.24}, 0.022, true);
        mb.addBar4("bldg_scaffold_galv", {hx, 0.0,  0.24}, {hx, 0.74,  0.24}, 0.022, true);
        mb.addBar4("bldg_scaffold_galv", {hx, 0.74, -0.24}, {hx, 0.74,  0.24}, 0.022, true);
    }
    mb.pop();
}

inline void addUtilityCabinet(MeshBuilder& mb, double x, double y, double z, double yaw) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addBoxI("bldg_concrete_dark", 1.12, 0.36, 0.62, 0, -0.02, 0);
    mb.addBoxI("bldg_hvac_grey", 0.96, 1.32, 0.48, 0, 0.82, 0);
    mb.addBoxI("bldg_frame_dark", 1.00, 0.06, 0.52, 0, 1.50, 0);
    mb.addBoxI("bldg_frame_dark", 0.03, 1.18, 0.03, 0, 0.82, 0.25);
    mb.addBoxI("bldg_road_yellow", 0.14, 0.14, 0.02, 0.24, 1.12, 0.25); // high-voltage badge
    mb.pop();
}

inline void addParkingPayStation(MeshBuilder& mb, double x, double y, double z, double yaw) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addBoxI("bldg_cast_iron", 0.44, 0.26, 0.38, 0, -0.02, 0);
    mb.addBoxI("bldg_frame_dark", 0.36, 1.52, 0.28, 0, 0.86, 0);
    mb.addBoxI("bldg_parking_blue", 0.38, 0.24, 0.30, 0, 1.54, 0);
    mb.addBoxI("bldg_light_cool", 0.20, 0.16, 0.03, 0, 1.18, 0.15);
    mb.addBoxI("bldg_frame_dark", 0.34, 0.05, 0.34, 0, 1.72, 0); // solar cap
    mb.pop();
}

inline void addStreetSignPost(MeshBuilder& mb, double x, double y, double z, double yaw, int kind) {
    props::addModernRoadSign(mb, x, y, z, yaw, kind);
}

inline void addBusShelter(MeshBuilder& mb, double x, double y, double z, double yaw, int style = 0) {
    const int s = ((style % 3) + 3) % 3;
    if (s == 0)      props::addBusShelterWellington(mb, x, y, z, yaw, 0.92);
    else if (s == 1) props::addBusShelterFortWashington(mb, x, y, z, yaw, 0.92);
    else             props::addBusShelterLesnaya(mb, x, y, z, yaw, 0.88);
}

inline void addStreetTreePit(MeshBuilder& mb, double x, double y, double z, double scale, uint64_t seed) {
    mb.pushTranslate(x, y, z);
    // Cast-iron perimeter frame + slotted grate + dark soil bed
    mb.addBoxI("bldg_cast_iron", 1.48, 0.18, 1.48, 0, -0.07, 0);
    mb.addBoxI("bldg_soil_dark", 1.24, 0.19, 1.24, 0, -0.065, 0);
    for (int i = -2; i <= 2; ++i) {
        if (i == 0) continue;
        mb.addBoxI("bldg_cast_iron", 1.32, 0.03, 0.06, 0, 0.03, i * 0.26);
        mb.addBoxI("bldg_cast_iron", 0.06, 0.03, 1.32, i * 0.26, 0.03, 0);
    }
    const double th = 2.6 * scale;
    mb.addCylinder("bldg_trunk_bark", 0.16 * scale, 0.10 * scale, th, 7, 0, th * 0.5, 0);
    const char* fMat = (seed % 4 == 0) ? "bldg_foliage_autumn" : "bldg_foliage_green";
    const double cr = 1.25 * scale;
    mb.pushTranslate(0, th + cr * 0.65, 0);
    mb.addGeodesicDome(fMat, cr, 1);
    mb.pop();
    mb.pushTranslate(cr * 0.52, th + cr * 0.42, cr * 0.28);
    mb.addGeodesicDome(fMat, cr * 0.72, 1);
    mb.pop();
    mb.pushTranslate(-cr * 0.48, th + cr * 0.50, -cr * 0.30);
    mb.addGeodesicDome(fMat, cr * 0.76, 1);
    mb.pop();
    mb.pop();
}

inline void addTrafficCone(MeshBuilder& mb, double x, double y, double z, double yaw = 0.0) {
    props::addTrafficConeHollow(mb, x, y, z, yaw, 0.0, 1.0);
}

// ---------------------------------------------------------------------------
// True Recessed Stormwater Catch-Basin Drain & Manhole (fitted INSIDE exact
// boolean-cut holes in the asphalt/gutter/terrain — genuine hollow pits,
// open-slot grate bars, recessed rebate frames, and inset ribbed covers!)
// ---------------------------------------------------------------------------
inline void addRecessedDrainGrate(MeshBuilder& mb, Vec2 center, Vec2 tanDir, Vec2 outToCurb,
                                  double len, double wid, bool curbInlet,
                                  const HeightFn& hfn, double surfYOff = 0.0, double walkYOff = 0.145) {
    const Vec2 t = norm2(tanDir);
    const Vec2 o = norm2(outToCurb);
    const double hl = len * 0.5, hw = wid * 0.5;
    const double pitDepth = 0.58;
    const double frameW = 0.042;
    const double rebateDrop = 0.032;
    auto pt = [&](double lt, double lo, double dy) -> Vec3 {
        const Vec2 p = center + t * lt + o * lo;
        return {p.x, hfn(p.x, p.z) + surfYOff + dy, p.z};
    };
    const double cy = hfn(center.x, center.z) + surfYOff;
    const Vec3 pitMid{center.x, cy - pitDepth * 0.45, center.z};

    // 1. Real hollow rectangular catch-basin chamber (4 inward-facing walls + dark wet sump floor)
    const double il = hl - frameW, iw = hw - frameW;
    const Vec2 c0{-il, -iw}, c1{il, -iw}, c2{il, iw}, c3{-il, iw};
    const Vec2 corners[4] = {c0, c1, c2, c3};
    for (int k = 0; k < 4; ++k) {
        const Vec2 a = corners[k], b = corners[(k + 1) % 4];
        // Extend outer curb-side throat slightly taller when `curbInlet` is true (leaves hollow dark mouth)
        addQuadFacing(mb, "bldg_concrete_dark",
                      pt(a.x, a.z, -rebateDrop), pt(b.x, b.z, -rebateDrop),
                      pt(b.x, b.z, -0.22), pt(a.x, a.z, -0.22), pitMid);
        addQuadFacing(mb, "bldg_concrete_charred",
                      pt(a.x, a.z, -0.22), pt(b.x, b.z, -0.22),
                      pt(b.x, b.z, -pitDepth), pt(a.x, a.z, -pitDepth), pitMid);
    }
    // Dark recessed sump bottom + shallow wet water sheen
    addQuad4Up(mb, "bldg_concrete_charred",
               pt(-il, -iw, -pitDepth), pt(il, -iw, -pitDepth),
               pt(il, iw, -pitDepth), pt(-il, iw, -pitDepth));
    addQuad4Up(mb, "bldg_puddle_wet",
               pt(-il + 0.01, -iw + 0.01, -pitDepth + 0.05), pt(il - 0.01, -iw + 0.01, -pitDepth + 0.05),
               pt(il - 0.01, iw - 0.01, -pitDepth + 0.05), pt(-il + 0.01, iw - 0.01, -pitDepth + 0.05));

    // 2. 4-sided flush cast-iron angle-iron rebate frame seating cleanly over the boolean cutout edge
    const double ol = hl + 0.042, ow = hw + 0.042;
    auto emitFrameRail = [&](double lt0, double lt1, double lo0, double lo1) {
        const Vec2 pA = center + t * lt0 + o * lo0;
        const Vec2 pB = center + t * lt1 + o * lo1;
        addOrientedPrism(mb, "bldg_cast_iron",
                         pt(lt0, lo0, 0.008), pt(lt1, lo0, 0.008),
                         pt(lt1, lo1, 0.008), pt(lt0, lo1, 0.008),
                         hfn(pA.x, pA.z) + surfYOff - rebateDrop,
                         hfn(pB.x, pB.z) + surfYOff - rebateDrop);
    };
    emitFrameRail(-ol,  ol, -ow, -iw); // road-side rim
    emitFrameRail(-ol,  ol,  iw,  ow); // curb-side rim
    emitFrameRail(-ol, -il, -iw,  iw); // -t end rim
    emitFrameRail( il,  ol, -iw,  iw); // +t end rim

    // 3. Individual spaced cast-iron grate bars spanning the REAL open pit (visible dark gaps between bars!)
    const double barTop = -0.002, barBot = -0.028;
    const int nBars = std::max(5, static_cast<int>(std::round((2.0 * il) / 0.095)) - 1);
    for (int i = 0; i < nBars; ++i) {
        const double lt = lerp(-il + 0.055, il - 0.055, static_cast<double>(i) / std::max(1, nBars - 1));
        const double bw = 0.017;
        addOrientedPrism(mb, "bldg_cast_iron",
                         pt(lt - bw, -iw, barTop), pt(lt + bw, -iw, barTop),
                         pt(lt + bw,  iw, barTop), pt(lt - bw,  iw, barTop),
                         hfn((center + t * lt - o * iw).x, (center + t * lt - o * iw).z) + surfYOff + barBot,
                         hfn((center + t * lt + o * iw).x, (center + t * lt + o * iw).z) + surfYOff + barBot);
    }
    // Single slim central longitudinal tie-bar stiffener
    const double tw = 0.016;
    addOrientedPrism(mb, "bldg_cast_iron",
                     pt(-il, -tw, barTop - 0.002), pt(il, -tw, barTop - 0.002),
                     pt( il,  tw, barTop - 0.002), pt(-il, tw, barTop - 0.002),
                     hfn((center - t * il).x, (center - t * il).z) + surfYOff + barBot,
                     hfn((center + t * il).x, (center + t * il).z) + surfYOff + barBot);

    // 4. Hollow curb-inlet stormwater throat cavity behind curb face + heavy cast-iron hood lintel plate
    if (curbInlet) {
        const double thBack = hw + 0.19;
        const double hoodBot = walkYOff - surfYOff - 0.036;
        const double hoodTop = walkYOff - surfYOff + 0.018;
        const Vec3 thMid = pt(0, hw + 0.095, hoodBot * 0.5);
        // Dark back wall & left/right cheek walls of the recessed throat opening
        addQuadFacing(mb, "bldg_concrete_charred",
                      pt(-hl, thBack, 0.0), pt(hl, thBack, 0.0),
                      pt(hl, thBack, hoodBot), pt(-hl, thBack, hoodBot), thMid);
        addQuadFacing(mb, "bldg_concrete_dark",
                      pt(-hl, hw, 0.0), pt(-hl, thBack, 0.0),
                      pt(-hl, thBack, hoodBot), pt(-hl, hw, hoodBot), thMid);
        addQuadFacing(mb, "bldg_concrete_dark",
                      pt(hl, hw, 0.0), pt(hl, thBack, 0.0),
                      pt(hl, thBack, hoodBot), pt(hl, hw, hoodBot), thMid);
        // Heavy cast-iron lintel hood cap slab flush with sidewalk/curb top
        addOrientedPrism(mb, "bldg_cast_iron",
                         pt(-hl - 0.04, hw - 0.02, hoodTop), pt(hl + 0.04, hw - 0.02, hoodTop),
                         pt( hl + 0.04, thBack,    hoodTop), pt(-hl - 0.04, thBack,   hoodTop),
                         hfn(center.x, center.z) + surfYOff + hoodBot,
                         hfn(center.x, center.z) + surfYOff + hoodBot);
    }
}

// Backwards-compatible wrapper (used where yaw aligns +Z with curb direction)
inline void addDrainGrate(MeshBuilder& mb, double x, double y, double z, double yaw, bool curbInlet = true) {
    const Vec2 o{std::sin(yaw), std::cos(yaw)};
    const Vec2 t{std::cos(yaw), -std::sin(yaw)};
    const HeightFn flat = [y](double, double) { return y; };
    addRecessedDrainGrate(mb, {x, z}, t, o, 0.76, 0.40, curbInlet, flat, 0.0, 0.145);
}

inline void addRecessedManhole(MeshBuilder& mb, Vec2 center, double r,
                               const HeightFn& hfn, double surfYOff = 0.026, int sides = 12) {
    const double rHole = r + 0.025;       // matches exact boolean hole in asphalt/terrain
    const double rCollar = rHole + 0.095; // weathered concrete adjustment collar ring framing the boolean cutout
    const double rOuter = rHole + 0.045;  // flush outer cast-iron flange collar
    const double rInner = rHole - 0.048;  // inner rebate edge & cylindrical shaft wall
    const double rCover = rInner - 0.020; // crisp 2.0 cm open shadow groove revealing the hollow shaft!
    const double rebateDrop = 0.038;
    const double shaftDepth = 0.56;
    auto rpt = [&](double rad, double ang, double dy) -> Vec3 {
        const Vec2 p{center.x + std::cos(ang) * rad, center.z + std::sin(ang) * rad};
        return {p.x, hfn(p.x, p.z) + surfYOff + dy, p.z};
    };
    const Vec3 shaftMid{center.x, hfn(center.x, center.z) + surfYOff - shaftDepth * 0.4, center.z};

    for (int i = 0; i < sides; ++i) {
        const double a0 = kTwoPi * (static_cast<double>(i) / sides);
        const double a1 = kTwoPi * (static_cast<double>((i + 1) % sides) / sides);
        // 0. Weathered dark-concrete adjustment collar flush around the boolean-cut asphalt rim
        addQuad4Up(mb, "bldg_concrete_dark",
                   rpt(rCollar, a0, 0.004), rpt(rCollar, a1, 0.004),
                   rpt(rOuter,  a1, 0.004), rpt(rOuter,  a0, 0.004));
        // 1. Flush cast-iron annular frame collar (top flange + inner rebate vertical drop + recessed shelf)
        addQuad4Up(mb, "bldg_hvac_grey",
                   rpt(rOuter, a0, 0.009), rpt(rOuter, a1, 0.009),
                   rpt(rInner, a1, 0.009), rpt(rInner, a0, 0.009));
        addQuadFacing(mb, "bldg_concrete_dark",
                      rpt(rInner, a0, 0.009), rpt(rInner, a1, 0.009),
                      rpt(rInner, a1, -rebateDrop), rpt(rInner, a0, -rebateDrop), shaftMid);
        // Outer slim bevel collar wall
        const Vec3 outMid{center.x + std::cos(0.5 * (a0 + a1)) * (rOuter + 1.0),
                          hfn(center.x, center.z) + surfYOff,
                          center.z + std::sin(0.5 * (a0 + a1)) * (rOuter + 1.0)};
        addQuadFacing(mb, "bldg_frame_dark",
                      rpt(rOuter, a0, 0.009), rpt(rOuter, a1, 0.009),
                      rpt(rOuter, a1, -0.012), rpt(rOuter, a0, -0.012), outMid);
        // 2. Real hollow cylindrical concrete shaft plunging beneath the cover (visible through perimeter groove!)
        addQuadFacing(mb, "bldg_concrete_charred",
                      rpt(rInner, a0, -rebateDrop), rpt(rInner, a1, -rebateDrop),
                      rpt(rInner, a1, -shaftDepth), rpt(rInner, a0, -shaftDepth), shaftMid);
        addTri3Up(mb, "bldg_concrete_charred",
                  {center.x, hfn(center.x, center.z) + surfYOff - shaftDepth, center.z},
                  rpt(rInner, a0, -shaftDepth), rpt(rInner, a1, -shaftDepth));
        // 3. Separate inset cast-iron manhole cover disc seated inside the rebate frame (recessed at -0.006)
        addTri3Up(mb, "bldg_cast_iron",
                  {center.x, hfn(center.x, center.z) + surfYOff - 0.006, center.z},
                  rpt(rCover, a0, -0.006), rpt(rCover, a1, -0.006));
        addQuadFacing(mb, "bldg_frame_dark",
                      rpt(rCover, a0, -0.006), rpt(rCover, a1, -0.006),
                      rpt(rCover, a1, -rebateDrop), rpt(rCover, a0, -rebateDrop), outMid);
    }
    // 4. Crisp slope-conforming concentric tread rings + cross waffle ribs + center medallion + twin pry-keyholes!
    for (int i = 0; i < 8; ++i) {
        const double a0 = kTwoPi * (i / 8.0), a1 = kTwoPi * ((i + 1) / 8.0);
        addQuad4Up(mb, "bldg_concrete_dark",
                   rpt(rCover * 0.78, a0, 0.003), rpt(rCover * 0.78, a1, 0.003),
                   rpt(rCover * 0.68, a1, 0.003), rpt(rCover * 0.68, a0, 0.003));
        addQuad4Up(mb, "bldg_concrete_dark",
                   rpt(rCover * 0.36, a0, 0.003), rpt(rCover * 0.36, a1, 0.003),
                   rpt(rCover * 0.28, a1, 0.003), rpt(rCover * 0.28, a0, 0.003));
    }
    auto lidRect = [&](const std::string& mat, double cxL, double czL, double hx, double hz, double dy) {
        auto lp = [&](double dx, double dz) -> Vec3 {
            const double px = center.x + cxL + dx, pz = center.z + czL + dz;
            return {px, hfn(px, pz) + surfYOff + dy, pz};
        };
        addQuad4Up(mb, mat, lp(-hx, -hz), lp(hx, -hz), lp(hx, hz), lp(-hx, hz));
    };
    lidRect("bldg_concrete_dark", 0, 0, rCover * 0.74, 0.024, 0.004);
    lidRect("bldg_concrete_dark", 0, 0, 0.024, rCover * 0.74, 0.004);
    lidRect("bldg_concrete_charred",  rCover * 0.84, 0, 0.040, 0.018, 0.002);
    lidRect("bldg_concrete_charred", -rCover * 0.84, 0, 0.040, 0.018, 0.002);
}

// Backwards-compatible wrapper
inline void addManholeCover(MeshBuilder& mb, double x, double y, double z, double r = 0.46) {
    const HeightFn flat = [y](double, double) { return y; };
    addRecessedManhole(mb, {x, z}, r, flat, 0.0, 12);
}

inline void addSidewalkHandhole(MeshBuilder& mb, double x, double y, double z, double yaw) {
    mb.pushTRS({x, y, z}, {0, yaw, 0});
    mb.addBoxI("bldg_cast_iron", 0.68, 0.03, 0.46, 0, 0.012, 0);
    mb.addBoxI("bldg_frame_dark", 0.58, 0.034, 0.36, 0, 0.015, 0);
    mb.addBoxI("bldg_cast_iron", 0.04, 0.038, 0.36, 0, 0.017, 0);
    mb.pop();
}

// ---------------------------------------------------------------------------
// Genuine 3D Multi-Layered Pothole (cracked halo, jagged rim, gravel, wet puddle)
// ---------------------------------------------------------------------------
inline void addPothole3D(MeshBuilder& mb, double cx, double cz, double rx, double rz,
                         double yaw, bool wet, const HeightFn& hfn, uint64_t seed) {
    const int N = 8;
    const double cy = std::cos(yaw), sy = std::sin(yaw);
    auto toWorld = [&](double lx, double lz, double dy) -> Vec3 {
        const double wx = cx + lx * cy - lz * sy;
        const double wz = cz + lx * sy + lz * cy;
        return {wx, hfn(wx, wz) + dy, wz};
    };
    std::array<double, N> wob{};
    for (int i = 0; i < N; ++i) {
        wob[i] = 0.72 + (static_cast<double>(hash3(i, 19, 3, seed) % 100) / 100.0) * 0.46;
    }
    const Vec3 centerGravel = toWorld(0, 0, 0.016);
    const Vec3 centerWet    = toWorld(0, 0, 0.025);
    for (int i = 0; i < N; ++i) {
        const int j = (i + 1) % N;
        const double a0 = kTwoPi * (static_cast<double>(i) / N);
        const double a1 = kTwoPi * (static_cast<double>(j) / N);
        const double c0 = std::cos(a0), s0 = std::sin(a0);
        const double c1 = std::cos(a1), s1 = std::sin(a1);
        const double r0 = wob[i], r1 = wob[j];
        // 1. Weathered cracked asphalt outer halo (flush)
        const Vec3 h0 = toWorld(c0 * rx * r0 * 1.38, s0 * rz * r0 * 1.38, 0.018);
        const Vec3 h1 = toWorld(c1 * rx * r1 * 1.38, s1 * rz * r1 * 1.38, 0.018);
        // 2. Jagged raised/broken asphalt lip edge (gives crisp real 3D recessed rim shadow!)
        const Vec3 e0 = toWorld(c0 * rx * r0 * 1.00, s0 * rz * r0 * 1.00, 0.044);
        const Vec3 e1 = toWorld(c1 * rx * r1 * 1.00, s1 * rz * r1 * 1.00, 0.044);
        // 3. Inner broken fracture wall sloping down into crater trough
        const Vec3 t0 = toWorld(c0 * rx * r0 * 0.78, s0 * rz * r0 * 0.78, 0.017);
        const Vec3 t1 = toWorld(c1 * rx * r1 * 0.78, s1 * rz * r1 * 0.78, 0.017);
        addQuad4Up(mb, "bldg_asphalt_patch", h0, h1, e1, e0);
        addQuad4Up(mb, "bldg_concrete_charred", e0, e1, t1, t0);
        // 4. Coarse exposed gravel sub-base floor
        addQuad4Up(mb, "bldg_gravel_sub", t0, t1, centerGravel, centerGravel);
        if (wet) {
            const Vec3 w0 = toWorld(c0 * rx * r0 * 0.74, s0 * rz * r0 * 0.74, 0.028);
            const Vec3 w1 = toWorld(c1 * rx * r1 * 0.74, s1 * rz * r1 * 0.74, 0.028);
            addQuad4Up(mb, "bldg_puddle_wet", w0, w1, centerWet, centerWet);
        }
    }
    // 5. Loose broken asphalt/gravel chunk pebbles scattered near rim & basin
    for (int k = 0; k < 6; ++k) {
        const double ang = static_cast<double>(hash3(k, 7, 13, seed) % 360) * kPi / 180.0;
        const double dist = (k < 4 ? 0.42 : 0.92) + (static_cast<double>(hash3(k, 23, 5, seed) % 40) / 100.0);
        const Vec3 p = toWorld(std::cos(ang) * rx * dist, std::sin(ang) * rz * dist, k < 4 ? 0.028 : 0.048);
        const double ps = 0.065 + (k % 3) * 0.028;
        mb.addBoxI(k % 2 == 0 ? "bldg_gravel_sub" : "bldg_concrete_charred", ps, ps * 0.55, ps * 0.85, p.x, p.y, p.z);
    }
}

// ---------------------------------------------------------------------------
// Dropped-Curb ADA Paving Ramp w/ Flared Side Wings & Yellow Tactile Dome Strip
// ---------------------------------------------------------------------------
inline void addCurbRampADA(MeshBuilder& mb, const Vec2& curbCenter, const Vec2& outToRoad,
                           const HeightFn& hfn, double width = 1.65, double depth = 1.05,
                           double roadYOff = 0.008, double walkYOff = 0.145) {
    const Vec2 dir = norm2(outToRoad);
    const Vec2 tan = {-dir.z, dir.x};
    const double hw = width * 0.5;
    const double flare = 0.36;
    auto pt = [&](const Vec2& p, double dy) -> Vec3 { return {p.x, hfn(p.x, p.z) + dy, p.z}; };

    const Vec2 fL = curbCenter - tan * hw;
    const Vec2 fR = curbCenter + tan * hw;
    const Vec2 bL = fL - dir * depth;
    const Vec2 bR = fR - dir * depth;
    const Vec2 wL = fL - tan * flare;
    const Vec2 wR = fR + tan * flare;
    // Main sloped concrete ramp plane
    addQuad4Up(mb, "bldg_concrete_light", pt(bL, walkYOff), pt(bR, walkYOff), pt(fR, roadYOff), pt(fL, roadYOff));
    // Left & right sloped triangular curb flare cheeks
    addQuad4Up(mb, "bldg_curb_dark", pt(bL, walkYOff), pt(fL, roadYOff), pt(wL, walkYOff), pt(wL, walkYOff));
    addQuad4Up(mb, "bldg_curb_dark", pt(bR, walkYOff), pt(wR, walkYOff), pt(fR, roadYOff), pt(fR, roadYOff));
    // Safety-yellow tactile warning dome strip near bottom of ramp (0.10..0.52 m back from curb lip)
    const double d0 = 0.08, d1 = 0.48;
    const double y0 = lerp(roadYOff, walkYOff, d0 / depth) + 0.014;
    const double y1 = lerp(roadYOff, walkYOff, d1 / depth) + 0.014;
    const Vec2 t0L = curbCenter - tan * (hw - 0.06) - dir * d0;
    const Vec2 t0R = curbCenter + tan * (hw - 0.06) - dir * d0;
    const Vec2 t1L = curbCenter - tan * (hw - 0.06) - dir * d1;
    const Vec2 t1R = curbCenter + tan * (hw - 0.06) - dir * d1;
    addQuad4Up(mb, "bldg_tactile_yellow", pt(t1L, y1), pt(t1R, y1), pt(t0R, y0), pt(t0L, y0));
    // Crisp tactile truncated-dome ribs (1 row x 4 raised strips — clean & low-poly)
    const double dr = lerp(d0 + 0.12, d1 - 0.12, 0.5);
    const double yr = lerp(y0, y1, 0.5) + 0.008;
    for (int c = 0; c < 4; ++c) {
        const double u = lerp(-hw + 0.22, hw - 0.22, static_cast<double>(c) / 3.0);
        const Vec2 bp = curbCenter + tan * u - dir * dr;
        mb.addBoxI("bldg_tactile_yellow", 0.065, 0.020, 0.065, bp.x, hfn(bp.x, bp.z) + yr, bp.z);
    }
}

inline ConvexHole2D makeCurbRampHole2D(const Vec2& curbCenter, const Vec2& outToRoad,
                                       double width = 1.65, double depth = 1.05, double flare = 0.36) {
    const Vec2 dir = norm2(outToRoad);
    const Vec2 tan = {-dir.z, dir.x};
    const double hw = width * 0.5;
    ConvexHole2D h;
    // Slight 0.02 m overlap across the curb edge so sidewalk mortar & pavers cut cleanly right behind the flare!
    const Vec2 fL = curbCenter - tan * (hw + flare) + dir * 0.02;
    const Vec2 fR = curbCenter + tan * (hw + flare) + dir * 0.02;
    const Vec2 bR = curbCenter + tan * hw - dir * depth;
    const Vec2 bL = curbCenter - tan * hw - dir * depth;
    h.pts = {fL, fR, bR, bL};
    h.finish();
    return h;
}

// ---------------------------------------------------------------------------
// Spline Road Network Definitions & Automatic N-Way Junction Solver
// ---------------------------------------------------------------------------
enum class ParkingMode : uint8_t {
    None = 0,
    ParallelLeft = 1,
    ParallelRight = 2,
    ParallelBoth = 3,
    AngledRight = 4,
    AngledLeft = 5,
};

struct RoadSpline {
    std::string id;
    std::vector<Vec2> ctrl;    // Catmull-Rom control points (2+ points; 2 = straight, 3+ = smooth curve)
    double halfWidth = 3.2;    // half carriageway width (excl. sidewalk & parking pocket)
    double sidewalkW = 2.4;    // sidewalk width on each side
    bool doubleYellow = true;  // double yellow centerline (vs dashed white)
    bool hasSidewalks = true;
    bool hasProps = true;
    ParkingMode parking = ParkingMode::None;
};

struct RoadNetworkSpec {
    std::string name;
    double halfExtent = 30.0;
    double sampleStep = 1.15;
    double clusterRadius = 2.55; // merges multiple intersecting/ending curves at one point into ONE N-way hub
    double filletRadius = 1.65;
    HeightFn heightFn = [](double, double) { return 0.0; };
    std::vector<RoadSpline> splines;
    int potholesLight = 5;
    int potholesExtra = 11;
    bool wetPuddles = true;
    bool emitTerrain = true;
    bool emitTrafficSignals = true;
    bool emitBusShelter = true;
    int busShelterStyle = 0; // 0 = Wellington, 1 = Fort Washington, 2 = Lesnaya
    bool emitTrees = true;
    bool emitSplineViz = true;
    uint64_t seed = 1701;
};

struct SamplePt {
    Vec2 p;
    Vec2 t; // unit forward tangent
    double s = 0.0;
};

inline Vec2 catmullRom(const Vec2& p0, const Vec2& p1, const Vec2& p2, const Vec2& p3, double u) {
    const double u2 = u * u, u3 = u2 * u;
    return {
        0.5 * ((2.0 * p1.x) + (-p0.x + p2.x) * u + (2.0 * p0.x - 5.0 * p1.x + 4.0 * p2.x - p3.x) * u2 + (-p0.x + 3.0 * p1.x - 3.0 * p2.x + p3.x) * u3),
        0.5 * ((2.0 * p1.z) + (-p0.z + p2.z) * u + (2.0 * p0.z - 5.0 * p1.z + 4.0 * p2.z - p3.z) * u2 + (-p0.z + 3.0 * p1.z - 3.0 * p2.z + p3.z) * u3),
    };
}

inline std::vector<SamplePt> sampleSpline(const std::vector<Vec2>& ctrl, double step) {
    std::vector<SamplePt> out;
    if (ctrl.size() < 2) return out;
    std::vector<Vec2> raw;
    for (size_t i = 0; i + 1 < ctrl.size(); ++i) {
        const Vec2 p0 = (i == 0) ? (ctrl[0] * 2.0 - ctrl[1]) : ctrl[i - 1];
        const Vec2 p1 = ctrl[i];
        const Vec2 p2 = ctrl[i + 1];
        const Vec2 p3 = (i + 2 >= ctrl.size()) ? (ctrl.back() * 2.0 - ctrl[ctrl.size() - 2]) : ctrl[i + 2];
        const double approxLen = std::max(0.5, len2(p2 - p1) * 1.15);
        const int segs = std::max(2, static_cast<int>(std::ceil(approxLen / step)));
        for (int k = 0; k < segs; ++k) {
            raw.push_back(catmullRom(p0, p1, p2, p3, static_cast<double>(k) / segs));
        }
    }
    raw.push_back(ctrl.back());
    double acc = 0.0;
    for (size_t i = 0; i < raw.size(); ++i) {
        if (i > 0) acc += len2(raw[i] - raw[i - 1]);
        const Vec2 prev = raw[i == 0 ? 0 : i - 1];
        const Vec2 next = raw[i + 1 < raw.size() ? i + 1 : i];
        out.push_back({raw[i], norm2(next - prev), acc});
    }
    return out;
}

inline SamplePt evalPolylineAtS(const std::vector<SamplePt>& pts, double s) {
    if (pts.empty()) return {};
    if (s <= pts.front().s) return pts.front();
    if (s >= pts.back().s) return pts.back();
    size_t lo = 0, hi = pts.size() - 1;
    while (lo + 1 < hi) {
        const size_t mid = (lo + hi) / 2;
        if (pts[mid].s <= s) lo = mid; else hi = mid;
    }
    const double span = std::max(1e-9, pts[hi].s - pts[lo].s);
    const double u = (s - pts[lo].s) / span;
    return {lerp2(pts[lo].p, pts[hi].p, u), norm2(pts[hi].p - pts[lo].p), s};
}

inline std::vector<SamplePt> slicePolyline(const std::vector<SamplePt>& pts, double s0, double s1, double step) {
    std::vector<SamplePt> out;
    if (s1 <= s0 + 0.15 || pts.size() < 2) return out;
    const int n = std::max(2, static_cast<int>(std::ceil((s1 - s0) / step)));
    for (int i = 0; i <= n; ++i) {
        out.push_back(evalPolylineAtS(pts, lerp(s0, s1, static_cast<double>(i) / n)));
    }
    for (size_t i = 0; i < out.size(); ++i) {
        const Vec2 prev = out[i == 0 ? 0 : i - 1].p;
        const Vec2 next = out[i + 1 < out.size() ? i + 1 : i].p;
        out[i].t = norm2(next - prev);
    }
    return out;
}

inline bool segmentIntersect2D(const Vec2& a0, const Vec2& a1, const Vec2& b0, const Vec2& b1,
                               double& tA, double& tB, Vec2& hit) {
    const Vec2 r = a1 - a0;
    const Vec2 s = b1 - b0;
    const double denom = cross2(r, s);
    if (std::abs(denom) < 1e-8) return false;
    const Vec2 qp = b0 - a0;
    tA = cross2(qp, s) / denom;
    tB = cross2(qp, r) / denom;
    if (tA >= -1e-4 && tA <= 1.0001 && tB >= -1e-4 && tB <= 1.0001) {
        tA = clamp(tA, 0.0, 1.0);
        tB = clamp(tB, 0.0, 1.0);
        hit = a0 + r * tA;
        return true;
    }
    return false;
}

struct BuiltRoadNetwork {
    ExhibitNode root;
    int junctionCount = 0;
    int maxJunctionDegree = 0;
    int segmentCount = 0;
};

struct RoadSegInternal {
    int splineIdx = 0;
    double halfW = 3.2;
    double sideW = 2.4;
    double sStart = 0.0;
    double sEnd = 0.0;
    int hubStart = -1;
    int hubEnd = -1;
    double trimStart = 0.0;
    double trimEnd = 0.0;
    // Extra arc-length sidewalk setback past `trimStart`/`trimEnd` on acute corners (L = -rightPerp, R = +rightPerp)
    double sideExtraStartL = 0.0;
    double sideExtraStartR = 0.0;
    double sideExtraEndL = 0.0;
    double sideExtraEndR = 0.0;
    std::vector<SamplePt> fullPts;
};

struct HubArm {
    int segIdx = -1;
    bool atStart = true;   // true = seg departs hub along +s; false = enters hub (outward dir is -t)
    double angle = 0.0;    // atan2(outDir.z, outDir.x)
    Vec2 outDir;
    double halfW = 3.2;
    double sideW = 2.4;
    double trimDist = 0.0;
    Vec2 cutCenter;
    Vec2 cutLeft;
    Vec2 cutRight;
};

struct RoadHub {
    Vec2 pos;
    double maxR = 0.0;
    std::vector<HubArm> arms;
    Poly2 ring;            // exact closed CCW outer curb perimeter of unified hub asphalt
    Poly2 asphaltRing;     // inset by gutterW along fillets so curved gutter pan meets asphalt cleanly
    Vec2 bbMin{ 1e9,  1e9};
    Vec2 bbMax{-1e9, -1e9};
};

// Build complete procedural spline road network into an ExhibitNode tree
inline BuiltRoadNetwork buildRoadNetwork(const RoadNetworkSpec& spec) {
    BuiltRoadNetwork res;
    res.root = ExhibitNode{spec.name.empty() ? "RoadNetwork" : spec.name, {0, 0, 0}, {}, {}, {0, 0, 0, 1}};
    MeshBuilder& mb = res.root.mesh;
    ExhibitNode potLightNode{"Potholes_Light", {0, 0, 0}, {}, {}, {0, 0, 0, 1}};
    ExhibitNode potExtraNode{"Potholes_Extra", {0, 0, 0}, {}, {}, {0, 0, 0, 1}};
    ExhibitNode splineVizNode{"RoadSplineViz", {0, 0, 0}, {}, {}, {0, 0, 0, 1}};

    const HeightFn& hfn = spec.heightFn;
    const size_t nSp = spec.splines.size();
    std::vector<std::vector<SamplePt>> curves(nSp);
    std::vector<std::vector<double>> splits(nSp);
    for (size_t i = 0; i < nSp; ++i) {
        curves[i] = sampleSpline(spec.splines[i].ctrl, spec.sampleStep);
        if (!curves[i].empty()) {
            splits[i].push_back(0.0);
            splits[i].push_back(curves[i].back().s);
        }
    }

    // 1. Collect all curve-curve intersections + near-endpoint hits
    std::vector<Vec2> rawNodes;
    for (size_t i = 0; i < nSp; ++i) {
        if (curves[i].size() < 2) continue;
        rawNodes.push_back(curves[i].front().p);
        rawNodes.push_back(curves[i].back().p);
        for (size_t j = i + 1; j < nSp; ++j) {
            if (curves[j].size() < 2) continue;
            for (size_t ai = 0; ai + 1 < curves[i].size(); ++ai) {
                for (size_t bj = 0; bj + 1 < curves[j].size(); ++bj) {
                    double tA = 0, tB = 0;
                    Vec2 hit;
                    if (segmentIntersect2D(curves[i][ai].p, curves[i][ai + 1].p,
                                           curves[j][bj].p, curves[j][bj + 1].p, tA, tB, hit)) {
                        splits[i].push_back(lerp(curves[i][ai].s, curves[i][ai + 1].s, tA));
                        splits[j].push_back(lerp(curves[j][bj].s, curves[j][bj + 1].s, tB));
                        rawNodes.push_back(hit);
                    }
                }
            }
        }
    }
    // Also detect near-endpoint T-junction touches (endpoint within clusterRadius of another curve interior)
    for (size_t i = 0; i < nSp; ++i) {
        if (curves[i].size() < 2) continue;
        for (const Vec2 ep : {curves[i].front().p, curves[i].back().p}) {
            for (size_t j = 0; j < nSp; ++j) {
                if (i == j || curves[j].size() < 2) continue;
                double bestD2 = spec.clusterRadius * spec.clusterRadius;
                double bestS = -1.0;
                for (size_t bj = 0; bj + 1 < curves[j].size(); ++bj) {
                    const Vec2 a = curves[j][bj].p, b = curves[j][bj + 1].p;
                    const Vec2 ab = b - a;
                    const double l2 = std::max(1e-9, len2Sq(ab));
                    const double u = clamp(dot2(ep - a, ab) / l2, 0.0, 1.0);
                    const Vec2 proj = a + ab * u;
                    const double d2 = len2Sq(ep - proj);
                    if (d2 < bestD2) {
                        bestD2 = d2;
                        bestS = lerp(curves[j][bj].s, curves[j][bj + 1].s, u);
                    }
                }
                if (bestS >= 0.0) splits[j].push_back(bestS);
            }
        }
    }

    // 2. Cluster raw node points into unified N-way hubs (greedy centroid clustering)
    std::vector<RoadHub> hubs;
    std::vector<int> hubCounts;
    for (const Vec2& p : rawNodes) {
        int found = -1;
        double bestD = spec.clusterRadius;
        for (size_t h = 0; h < hubs.size(); ++h) {
            const double d = len2(hubs[h].pos - p);
            if (d < bestD) { bestD = d; found = static_cast<int>(h); }
        }
        if (found < 0) {
            RoadHub nh; nh.pos = p;
            hubs.push_back(std::move(nh));
            hubCounts.push_back(1);
        } else {
            const int c = hubCounts[found];
            hubs[found].pos = (hubs[found].pos * c + p) / (c + 1);
            hubCounts[found] = c + 1;
        }
    }
    auto findHub = [&](const Vec2& p) -> int {
        int best = -1;
        double bestD = spec.clusterRadius * 1.45;
        for (size_t h = 0; h < hubs.size(); ++h) {
            const double d = len2(hubs[h].pos - p);
            if (d < bestD) { bestD = d; best = static_cast<int>(h); }
        }
        return best;
    };

    // 3. Sort/dedup split s-values on each spline and create road segments
    std::vector<RoadSegInternal> segs;
    for (size_t i = 0; i < nSp; ++i) {
        if (curves[i].size() < 2) continue;
        auto& sp = splits[i];
        std::sort(sp.begin(), sp.end());
        std::vector<double> uniq;
        for (double s : sp) {
            if (uniq.empty() || s - uniq.back() > 0.75) uniq.push_back(s);
            else uniq.back() = 0.5 * (uniq.back() + s);
        }
        for (size_t k = 0; k + 1 < uniq.size(); ++k) {
            const double s0 = uniq[k], s1 = uniq[k + 1];
            if (s1 - s0 < 1.2) continue;
            const Vec2 p0 = evalPolylineAtS(curves[i], s0).p;
            const Vec2 p1 = evalPolylineAtS(curves[i], s1).p;
            const int h0 = findHub(p0);
            const int h1 = findHub(p1);
            if (h0 >= 0 && h0 == h1) continue;
            RoadSegInternal seg;
            seg.splineIdx = static_cast<int>(i);
            seg.halfW = spec.splines[i].halfWidth;
            seg.sideW = spec.splines[i].hasSidewalks ? spec.splines[i].sidewalkW : 0.0;
            seg.sStart = s0;
            seg.sEnd = s1;
            seg.hubStart = h0;
            seg.hubEnd = h1;
            seg.fullPts = slicePolyline(curves[i], s0, s1, spec.sampleStep);
            if (seg.fullPts.size() < 2) continue;
            segs.push_back(std::move(seg));
        }
    }

    // 4. Attach directed arms to every hub, sort CCW by departure angle & run iterative tangent-arc trim solver
    const double kCurbW = 0.19;
    const double kGutterW = 0.36;
    const double kCrown = 0.028;
    const double kWalkY = 0.145;
    static constexpr const char* kPaverMats[3] = {"bldg_paver_a", "bldg_paver_b", "bldg_paver_c"};

    // Map (arm.atStart, armIsRight) -> segment-local side (-1 = -rightPerp, +1 = +rightPerp) & extra-setback ref
    auto armSegSide = [](bool atStart, bool armIsRight) -> int {
        return atStart ? (armIsRight ? 1 : -1) : (armIsRight ? -1 : 1);
    };
    auto segSideExtraRef = [](RoadSegInternal& seg, bool atStart, int side) -> double& {
        if (atStart) return (side < 0) ? seg.sideExtraStartL : seg.sideExtraStartR;
        return (side < 0) ? seg.sideExtraEndL : seg.sideExtraEndR;
    };
    auto evalArmCut = [&](const RoadHub& hub, HubArm& arm) {
        auto& seg = segs[arm.segIdx];
        const double segLen = seg.sEnd - seg.sStart;
        const double hubOff = len2((arm.atStart ? seg.fullPts.front().p : seg.fullPts.back().p) - hub.pos);
        const double localTrim = clamp(arm.trimDist - hubOff * 0.35, 0.25, std::max(0.45, segLen * 0.47));
        if (arm.atStart) seg.trimStart = localTrim;
        else             seg.trimEnd   = localTrim;
        const double sCut = arm.atStart ? (seg.sStart + seg.trimStart) : (seg.sEnd - seg.trimEnd);
        const SamplePt sp = evalPolylineAtS(curves[seg.splineIdx], sCut);
        arm.cutCenter = sp.p;
        arm.outDir = arm.atStart ? sp.t : (sp.t * -1.0);
        const Vec2 rP = rightPerp(arm.outDir);
        arm.cutLeft = sp.p - rP * arm.halfW;
        arm.cutRight = sp.p + rP * arm.halfW;
    };
    auto desiredFilletR = [&](double dAng) -> double {
        if (dAng < 0.72) return std::min(spec.filletRadius, 0.85);
        if (dAng < 1.05) return std::min(spec.filletRadius, 1.15);
        return clamp(spec.filletRadius, 0.90, 2.25);
    };

    for (size_t si = 0; si < segs.size(); ++si) {
        const auto& seg = segs[si];
        if (seg.hubStart >= 0) {
            const Vec2 d = norm2(seg.fullPts[std::min<size_t>(2, seg.fullPts.size() - 1)].p - hubs[seg.hubStart].pos);
            hubs[seg.hubStart].arms.push_back({static_cast<int>(si), true, std::atan2(d.z, d.x), d, seg.halfW, seg.sideW, 0, {}, {}, {}});
        }
        if (seg.hubEnd >= 0) {
            const size_t n = seg.fullPts.size();
            const Vec2 d = norm2(seg.fullPts[n > 2 ? n - 3 : 0].p - hubs[seg.hubEnd].pos);
            hubs[seg.hubEnd].arms.push_back({static_cast<int>(si), false, std::atan2(d.z, d.x), d, seg.halfW, seg.sideW, 0, {}, {}, {}});
        }
    }
    for (auto& hub : hubs) {
        std::sort(hub.arms.begin(), hub.arms.end(), [](const HubArm& a, const HubArm& b) {
            return a.angle < b.angle;
        });
        const size_t m = hub.arms.size();
        if (m < 2) continue;
        res.junctionCount++;
        res.maxJunctionDegree = std::max(res.maxJunctionDegree, static_cast<int>(m));
        // Initial analytic trim seed
        for (size_t k = 0; k < m; ++k) {
            auto& a = hub.arms[k];
            auto& b = hub.arms[(k + 1) % m];
            double dAng = b.angle - a.angle;
            if (dAng <= 0.0) dAng += kTwoPi;
            const double desR = desiredFilletR(dAng);
            double needA = a.halfW + 0.85, needB = b.halfW + 0.85;
            if (dAng < kPi - 0.14) {
                const double sT = std::max(0.20, std::sin(dAng));
                const double tTan = desR / std::max(0.18, std::tan(dAng * 0.5));
                needA = std::max(needA, (a.halfW * std::cos(dAng) + b.halfW) / sT + tTan);
                needB = std::max(needB, (b.halfW * std::cos(dAng) + a.halfW) / sT + tTan);
            }
            const double maxA = std::max(1.2, (segs[a.segIdx].sEnd - segs[a.segIdx].sStart) * 0.47);
            const double maxB = std::max(1.2, (segs[b.segIdx].sEnd - segs[b.segIdx].sStart) * 0.47);
            a.trimDist = std::max(a.trimDist, std::min(needA, maxA));
            b.trimDist = std::max(b.trimDist, std::min(needB, maxB));
        }
        // Iterative exact-curb-line intersection refinement (accounts for spline curvature & cluster offset!)
        for (int iter = 0; iter < 4; ++iter) {
            for (auto& arm : hub.arms) evalArmCut(hub, arm);
            for (size_t k = 0; k < m; ++k) {
                auto& a = hub.arms[k];
                auto& b = hub.arms[(k + 1) % m];
                const double dAng = [&]() {
                    double v = std::atan2(cross2(a.outDir, b.outDir), dot2(a.outDir, b.outDir));
                    return (v <= 0.0) ? (v + kTwoPi) : v;
                }();
                if (dAng < kPi - 0.14 && dAng > 0.22) {
                    const Vec2 d0 = a.outDir * -1.0;
                    const Vec2 d1 = b.outDir * -1.0;
                    const double det = cross2(d0, d1); // = sin(dAng) > 0.14
                    if (det > 0.14) {
                        const double sA = cross2(b.cutLeft - a.cutRight, d1) / det;
                        const double sB = cross2(b.cutLeft - a.cutRight, d0) / det;
                        const double desR = desiredFilletR(dAng);
                        const double reqT = desR / std::max(0.18, std::tan(dAng * 0.5));
                        const double maxA = std::max(1.2, (segs[a.segIdx].sEnd - segs[a.segIdx].sStart) * 0.47);
                        const double maxB = std::max(1.2, (segs[b.segIdx].sEnd - segs[b.segIdx].sStart) * 0.47);
                        if (sA < reqT) a.trimDist = std::min(maxA, a.trimDist + (reqT - sA) * 0.85 + 0.04);
                        if (sB < reqT) b.trimDist = std::min(maxB, b.trimDist + (reqT - sB) * 0.85 + 0.04);
                    }
                }
            }
        }
        for (auto& arm : hub.arms) {
            evalArmCut(hub, arm);
            hub.maxR = std::max(hub.maxR, len2(arm.cutCenter - hub.pos) + arm.halfW + 0.5);
        }
    }

    // 4b. Solve exact tangent circular-arc (or smooth Hermite) curb fillets & hub perimeter rings!
    struct WedgeGeom {
        size_t hubIdx = 0;
        size_t armIdxA = 0;
        size_t armIdxB = 0;
        double dAng = kPi * 0.5;
        bool isConvexCorner = true; // true when dAng < pi - 0.14 (building-corner wedge, concave curb arc)
        double filletR = 1.0;
        Vec2 vCurb{};
        Vec2 vOuter{};
        Vec2 arcCenter{};
        double sA = 0.0, sB = 0.0;
        double tTan = 0.0;
        double tAOut = 0.0, tBOut = 0.0;
        double extraSideA = 0.0, extraSideB = 0.0;
        bool validCorner = false;
        std::vector<Vec2> filletEdge;  // curb road-face points from a.cutRight -> b.cutLeft
        std::vector<Vec2> filletOut;   // exact unit normals pointing from curb INTO sidewalk
        std::vector<double> filletS;   // cumulative arc length along filletEdge
        std::vector<double> dropSpans; // pairs [s0, s1] along filletS for dropped-curb apex ADA ramp
        Poly2 cornerPoly;              // watertight non-self-intersecting corner sidewalk polygon
        std::vector<Vec2> outerEdge;   // outer boundary of cornerPoly (for grounding skirt)
        Vec2 rampCenter{};
        bool hasApexRamp = false;
    };
    std::vector<WedgeGeom> wedges;

    for (size_t hi = 0; hi < hubs.size(); ++hi) {
        auto& hub = hubs[hi];
        const size_t m = hub.arms.size();
        if (m < 2) continue;
        hub.ring.clear();
        hub.asphaltRing.clear();

        for (size_t k = 0; k < m; ++k) {
            const auto& a = hub.arms[k];
            const auto& b = hub.arms[(k + 1) % m];
            const Vec2 dA = norm2(a.outDir), dB = norm2(b.outDir);
            const Vec2 nA = rightPerp(dA);          // outward from arm a into wedge (a, b)
            const Vec2 nB = rightPerp(dB) * -1.0;   // outward from arm b into wedge (a, b)
            const Vec2 p0 = a.cutRight, p2 = b.cutLeft;
            double dAng = std::atan2(cross2(dA, dB), dot2(dA, dB));
            if (dAng <= 0.0) dAng += kTwoPi;

            hub.ring.push_back(a.cutLeft);
            hub.ring.push_back(a.cutRight);
            hub.asphaltRing.push_back(a.cutCenter - nA * (a.halfW - kGutterW));
            hub.asphaltRing.push_back(a.cutCenter + nA * (a.halfW - kGutterW));

            WedgeGeom w;
            w.hubIdx = hi;
            w.armIdxA = k;
            w.armIdxB = (k + 1) % m;
            w.dAng = dAng;

            auto pushFilletPt = [&](Vec2 p, Vec2 n) {
                n = norm2(n);
                if (!w.filletEdge.empty() && len2Sq(p - w.filletEdge.back()) < 1e-4) return;
                w.filletEdge.push_back(p);
                w.filletOut.push_back(n);
            };
            auto pushLineSubdiv = [&](Vec2 u0, Vec2 u1, Vec2 n) {
                const double L = len2(u1 - u0);
                const int steps = std::max(1, static_cast<int>(std::ceil(L / 1.15)));
                for (int s = 0; s <= steps; ++s) pushFilletPt(lerp2(u0, u1, static_cast<double>(s) / steps), n);
            };

            bool builtArc = false;
            if (dAng < kPi - 0.14 && dAng > 0.18) {
                const Vec2 d0 = dA * -1.0, d1 = dB * -1.0;
                const double det = cross2(d0, d1);
                if (det > 0.14) {
                    const double sA = cross2(p2 - p0, d1) / det;
                    const double sB = cross2(p2 - p0, d0) / det;
                    if (sA >= 0.02 && sB >= 0.02) {
                        const Vec2 vCurb = p0 - dA * sA;
                        const double halfTan = std::tan(dAng * 0.5);
                        const double tMax = std::min(sA, sB);
                        const double desR = desiredFilletR(dAng);
                        const double R = std::min(desR, tMax * halfTan);
                        const double tTan = (halfTan > 1e-5) ? (R / halfTan) : 0.0;
                        w.isConvexCorner = true;
                        w.vCurb = vCurb;
                        w.sA = sA; w.sB = sB;
                        w.filletR = R;
                        w.tTan = tTan;
                        const Vec2 T0 = vCurb + dA * tTan;
                        const Vec2 T2 = vCurb + dB * tTan;
                        if (len2(T0 - p0) > 0.05) pushLineSubdiv(p0, T0, nA);
                        else pushFilletPt(p0, nA);
                        if (R >= kCurbW + 0.18) {
                            const Vec2 C = T0 + nA * R;
                            w.arcCenter = C;
                            const double ang0 = std::atan2(T0.z - C.z, T0.x - C.x);
                            const double sweep = -(kPi - dAng); // strictly negative in atan2(z,x): sweeps from T0 -> T2 facing hub
                            const int arcSteps = clamp(static_cast<int>(std::ceil(std::abs(sweep) * R / 0.45)), 4, 10);
                            for (int f = 1; f < arcSteps; ++f) {
                                const double ang = ang0 + sweep * (static_cast<double>(f) / arcSteps);
                                const Vec2 q{C.x + std::cos(ang) * R, C.z + std::sin(ang) * R};
                                const Vec2 radOut{-std::cos(ang), -std::sin(ang)}; // exact radial normal INTO sidewalk!
                                pushFilletPt(q, radOut);
                            }
                        } else {
                            // Ultra-tight fallback: clean single chamfer between T0 and T2 (never self-crosses curbW!)
                            pushFilletPt(T0, nA);
                            pushFilletPt(T2, nB);
                            w.arcCenter = vCurb + norm2(dA + dB) * (kCurbW + 0.35);
                        }
                        if (len2(p2 - T2) > 0.05) pushLineSubdiv(T2, p2, nB);
                        else pushFilletPt(p2, nB);
                        builtArc = true;
                    }
                }
            }
            if (!builtArc) {
                // Smooth cubic Hermite fillet for straight (~180°) or reflex (>180°) edges (e.g. T-junction outer curb)
                w.isConvexCorner = false;
                const double chord = len2(p2 - p0);
                const double hL = clamp(chord * 0.40, 0.20, 4.2);
                const Vec2 m0 = dA * (-hL);
                const Vec2 m1 = dB * ( hL);
                const int steps = clamp(static_cast<int>(std::ceil(chord / 1.10)), 3, 12);
                pushFilletPt(p0, nA);
                for (int f = 1; f < steps; ++f) {
                    const double u = static_cast<double>(f) / steps;
                    const double u2 = u * u, u3 = u2 * u;
                    const Vec2 q = p0 * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u)
                                 + p2 * (-2 * u3 + 3 * u2)    + m1 * (u3 - u2);
                    const Vec2 qTan = norm2(p0 * (6 * u2 - 6 * u) + m0 * (3 * u2 - 4 * u + 1)
                                          + p2 * (-6 * u2 + 6 * u) + m1 * (3 * u2 - 2 * u));
                    // Always right-hand outward-to-sidewalk normal (NEVER flipped against hub.pos!)
                    const Vec2 outN{qTan.z, -qTan.x};
                    pushFilletPt(q, outN);
                }
                pushFilletPt(p2, nB);
                w.arcCenter = (p0 + p2) * 0.5 + norm2(nA + nB) * 1.0;
            }
            // Guarantee exact tangent endpoint normals
            if (!w.filletOut.empty()) {
                w.filletOut.front() = nA;
                w.filletOut.back() = nB;
            }
            // Compute cumulative arc length along filletEdge
            w.filletS.resize(w.filletEdge.size(), 0.0);
            for (size_t i = 1; i < w.filletEdge.size(); ++i) {
                w.filletS[i] = w.filletS[i - 1] + len2(w.filletEdge[i] - w.filletEdge[i - 1]);
            }
            // Append interior fillet vertices to hub perimeter ring & gutter-inset asphaltRing
            for (size_t i = 1; i + 1 < w.filletEdge.size(); ++i) {
                hub.ring.push_back(w.filletEdge[i]);
                hub.asphaltRing.push_back(w.filletEdge[i] - w.filletOut[i] * kGutterW);
            }
            wedges.push_back(std::move(w));
        }
        hub.ring = cleanPoly2D(hub.ring, 5e-3);
        ensureCCW2D(hub.ring);
        polyBounds2D(hub.ring, hub.bbMin, hub.bbMax);
    }

    // Exact 2D check: is point `p` inside any unified hub asphalt polygon or any trimmed road segment carriageway?
    auto isInsideAnyRoad = [&](const Vec2& p, int skipSegIdx, double margin = 0.05) -> bool {
        for (const auto& hub : hubs) {
            if (hub.ring.size() < 3) continue;
            if (p.x >= hub.bbMin.x - margin && p.x <= hub.bbMax.x + margin &&
                p.z >= hub.bbMin.z - margin && p.z <= hub.bbMax.z + margin) {
                if (pointInPoly2D(p, hub.ring)) return true;
                if (margin > 1e-4 && distToPolyEdges2D(p, hub.ring) < margin) return true;
            }
        }
        for (size_t si = 0; si < segs.size(); ++si) {
            if (static_cast<int>(si) == skipSegIdx) continue;
            const auto& seg = segs[si];
            const double s0 = seg.sStart + seg.trimStart;
            const double s1 = seg.sEnd - seg.trimEnd;
            if (s1 <= s0 + 0.1) continue;
            const double rw = seg.halfW + margin;
            const double rw2 = rw * rw;
            for (size_t k = 0; k + 1 < seg.fullPts.size(); ++k) {
                if (seg.fullPts[k + 1].s < s0 - 0.15 || seg.fullPts[k].s > s1 + 0.15) continue;
                const Vec2 a = seg.fullPts[k].p, b = seg.fullPts[k + 1].p;
                const Vec2 ab = b - a;
                const double l2 = std::max(1e-9, len2Sq(ab));
                const double u = clamp(dot2(p - a, ab) / l2, 0.0, 1.0);
                if (len2Sq(p - (a + ab * u)) < rw2) return true;
            }
        }
        return false;
    };

    // 4c. Build exact watertight corner sidewalk polygons & propagate acute-corner `sideExtra` setbacks!
    for (auto& w : wedges) {
        const auto& hub = hubs[w.hubIdx];
        const auto& a = hub.arms[w.armIdxA];
        const auto& b = hub.arms[w.armIdxB];
        if (a.sideW <= 0.2 || b.sideW <= 0.2 || w.filletEdge.size() < 2) continue;
        const Vec2 dA = norm2(a.outDir);
        const Vec2 nA = rightPerp(dA);
        const double offA = kCurbW + a.sideW;
        const double offB = kCurbW + b.sideW;
        auto& segA = segs[a.segIdx];
        auto& segB = segs[b.segIdx];
        const double remA = std::max(0.0, (segA.sEnd - segA.trimEnd) - (segA.sStart + segA.trimStart));
        const double remB = std::max(0.0, (segB.sEnd - segB.trimEnd) - (segB.sStart + segB.trimStart));
        // Reserve at most half of a trimmed segment that connects two hubs so opposite corners meet cleanly at midpoint!
        const double capA = (segA.hubStart >= 0 && segA.hubEnd >= 0) ? (remA * 0.50) : std::max(0.0, remA - 0.15);
        const double capB = (segB.hubStart >= 0 && segB.hubEnd >= 0) ? (remB * 0.50) : std::max(0.0, remB - 0.15);

        if (w.isConvexCorner) {
            const double sT = std::max(0.18, std::sin(w.dAng));
            const double cT = std::cos(w.dAng);
            w.tAOut = (offA * cT + offB) / sT;
            w.tBOut = (offB * cT + offA) / sT;
            w.vOuter = w.vCurb + dA * w.tAOut + nA * offA;
            // Acute corner: push straight sidewalk start back to where the two outer edges meet at `vOuter`!
            w.extraSideA = clamp(w.tAOut - w.sA, 0.0, capA);
            w.extraSideB = clamp(w.tBOut - w.sB, 0.0, capB);
            // Pull vOuter inward if it landed inside another crossing road
            const Vec2 arcMid = w.filletEdge[w.filletEdge.size() / 2] + w.filletOut[w.filletEdge.size() / 2] * (kCurbW + 0.08);
            if (isInsideAnyRoad(w.vOuter, -1, kCurbW + 0.06)) {
                double lo = 0.0, hi = 1.0;
                for (int it = 0; it < 12; ++it) {
                    const double mid = 0.5 * (lo + hi);
                    if (isInsideAnyRoad(lerp2(arcMid, w.vOuter, mid), -1, kCurbW + 0.06)) hi = mid; else lo = mid;
                }
                w.vOuter = lerp2(arcMid, w.vOuter, std::max(0.05, lo));
            }
            const int sideA = armSegSide(a.atStart, true);
            const int sideB = armSegSide(b.atStart, false);
            double& refA = segSideExtraRef(segA, a.atStart, sideA);
            double& refB = segSideExtraRef(segB, b.atStart, sideB);
            refA = std::max(refA, w.extraSideA);
            refB = std::max(refB, w.extraSideB);
        } else {
            w.extraSideA = 0.0;
            w.extraSideB = 0.0;
            const size_t midI = w.filletEdge.size() / 2;
            w.vOuter = w.filletEdge[midI] + w.filletOut[midI] * (0.5 * (offA + offB));
        }
        w.validCorner = true;
    }

    // Build closed corner sidewalk polygons using the exact clamped per-segment polyline points (0 gap, 0 overlap!)
    for (auto& w : wedges) {
        if (!w.validCorner) continue;
        const auto& hub = hubs[w.hubIdx];
        const auto& a = hub.arms[w.armIdxA];
        const auto& b = hub.arms[w.armIdxB];
        const auto& segA = segs[a.segIdx];
        const auto& segB = segs[b.segIdx];
        const int sideA = armSegSide(a.atStart, true);
        const int sideB = armSegSide(b.atStart, false);
        const double offA = kCurbW + a.sideW;
        const double offB = kCurbW + b.sideW;
        const double remA = std::max(0.0, (segA.sEnd - segA.trimEnd) - (segA.sStart + segA.trimStart));
        const double remB = std::max(0.0, (segB.sEnd - segB.trimEnd) - (segB.sStart + segB.trimStart));
        const double exA = std::min(w.extraSideA, remA);
        const double exB = std::min(w.extraSideB, remB);

        auto evalSegEdge = [&](const RoadSegInternal& seg, bool atStart, int side, double distFromTrim, double offset, Vec2& outPt, Vec2& outN) {
            const double sBase = atStart ? (seg.sStart + seg.trimStart) : (seg.sEnd - seg.trimEnd);
            const double s = atStart ? (sBase + distFromTrim) : (sBase - distFromTrim);
            const SamplePt sp = evalPolylineAtS(curves[seg.splineIdx], s);
            outN = rightPerp(sp.t) * static_cast<double>(side);
            outPt = sp.p + outN * (seg.halfW + offset);
        };

        auto pushPoly = [&](Poly2& p, Vec2 v) {
            if (p.empty() || len2Sq(v - p.back()) > 1e-4) p.push_back(v);
        };

        if (w.isConvexCorner) {
            // Walk inner edge: S0_in (along a at exA) -> a.cutRight+kCurbW -> fillet innerArc -> b.cutLeft+kCurbW -> S2_in (along b at exB)
            const int nA = (exA > 0.06) ? std::max(1, static_cast<int>(std::ceil(exA / 1.15))) : 0;
            Vec2 s0Out{}, s0In{}, s0N{};
            evalSegEdge(segA, a.atStart, sideA, exA, kCurbW, s0In, s0N);
            s0Out = s0In + s0N * a.sideW;
            if (nA > 0) {
                for (int i = nA; i >= 1; --i) {
                    Vec2 pt{}, nn{};
                    evalSegEdge(segA, a.atStart, sideA, exA * (static_cast<double>(i) / nA), kCurbW, pt, nn);
                    pushPoly(w.cornerPoly, pt);
                }
            }
            for (size_t i = 0; i < w.filletEdge.size(); ++i) {
                pushPoly(w.cornerPoly, w.filletEdge[i] + w.filletOut[i] * kCurbW);
            }
            const int nB = (exB > 0.06) ? std::max(1, static_cast<int>(std::ceil(exB / 1.15))) : 0;
            if (nB > 0) {
                for (int i = 1; i <= nB; ++i) {
                    Vec2 pt{}, nn{};
                    evalSegEdge(segB, b.atStart, sideB, exB * (static_cast<double>(i) / nB), kCurbW, pt, nn);
                    pushPoly(w.cornerPoly, pt);
                }
            }
            Vec2 s2In{}, s2Out{}, s2N{};
            evalSegEdge(segB, b.atStart, sideB, exB, kCurbW, s2In, s2N);
            s2Out = s2In + s2N * b.sideW;

            // Clamp outer corners against opposing short-segment midpoint normal if this wedge hit capA/capB
            const Vec2 capANorm = norm2(a.outDir); // points outward along a; keep dot(p - s0In, capANorm) <= 0
            const Vec2 capBNorm = norm2(b.outDir);
            const bool clampedA = (w.tAOut - w.sA > remA * 0.50 - 0.02) && (segA.hubStart >= 0 && segA.hubEnd >= 0);
            const bool clampedB = (w.tBOut - w.sB > remB * 0.50 - 0.02) && (segB.hubStart >= 0 && segB.hubEnd >= 0);

            pushPoly(w.cornerPoly, s2Out);
            w.outerEdge.push_back(s2Out);
            // Insert exact outer apex vOuter when not practically identical to s0Out/s2Out
            const Vec2 vOut = w.vOuter;
            if (len2(vOut - s2Out) > 0.08 && len2(vOut - s0Out) > 0.08) {
                // Only add vOuter if it lies strictly on the outside (same side of both straight sidewalks)
                const bool okA = (dot2(vOut - w.filletEdge.front(), w.filletOut.front()) >= kCurbW - 0.05);
                const bool okB = (dot2(vOut - w.filletEdge.back(),  w.filletOut.back())  >= kCurbW - 0.05);
                if (okA && okB) {
                    pushPoly(w.cornerPoly, vOut);
                    w.outerEdge.push_back(vOut);
                }
            }
            pushPoly(w.cornerPoly, s0Out);
            w.outerEdge.push_back(s0Out);

            w.cornerPoly = cleanPoly2D(w.cornerPoly, 5e-3);
            ensureCCW2D(w.cornerPoly);
            // Clip against opposing-hub midpoint planes when clamped on a short inter-hub stub
            if (clampedA && w.cornerPoly.size() >= 3) {
                // Keep dot(p - s0In, capANorm) <= 0  <=>  cross2(rightPerp(capANorm)*-1, p - s0In) >= 0
                const Vec2 lp = rightPerp(capANorm);
                w.cornerPoly = clipPolyHalfPlane(w.cornerPoly, s0In, s0In + lp);
            }
            if (clampedB && w.cornerPoly.size() >= 3) {
                const Vec2 lp = rightPerp(capBNorm);
                w.cornerPoly = clipPolyHalfPlane(w.cornerPoly, s2In, s2In + lp);
            }
            w.cornerPoly = cleanPoly2D(w.cornerPoly, 5e-3);
        } else {
            // Convex/reflex outer edge: diverging normals -> exact parallel-offset arc strip (never self-crosses!)
            const size_t nf = w.filletEdge.size();
            for (size_t i = 0; i < nf; ++i) {
                pushPoly(w.cornerPoly, w.filletEdge[i] + w.filletOut[i] * kCurbW);
            }
            for (size_t i = nf; i-- > 0;) {
                const double u = static_cast<double>(i) / std::max<size_t>(1, nf - 1);
                const double off = lerp(offA, offB, u);
                const Vec2 op = w.filletEdge[i] + w.filletOut[i] * off;
                pushPoly(w.cornerPoly, op);
                w.outerEdge.push_back(op);
            }
            w.cornerPoly = cleanPoly2D(w.cornerPoly, 5e-3);
        }
    }

    // 4d. Pre-collect ALL boolean-cut manholes, stormwater drains, curb-inlet throats & ADA curb ramps!
    struct ManholeRec { Vec2 p; double r; double yOff; };
    struct DrainRec { Vec2 p; Vec2 tan; Vec2 outN; double len; double wid; bool curbInlet; };
    struct RampRec { Vec2 curbC; Vec2 outToRoad; double w; double d; double flare; double roadYOff; double walkYOff; };
    struct Span1D { double s0; double s1; }; // local ds from trimmed segment start `s0`

    std::vector<ManholeRec> manholes;
    std::vector<DrainRec> drains;
    std::vector<RampRec> ramps;
    std::vector<ConvexHole2D> roadHoles;
    std::vector<ConvexHole2D> sidewalkHoles;
    std::vector<std::array<std::vector<Span1D>, 2>> curbInlets(segs.size()); // [seg][side<0?0:1]
    std::vector<std::array<std::vector<Span1D>, 2>> curbDrops(segs.size());
    std::vector<Vec2> placedProps;

    auto nearAnyHole = [&](Vec2 p, double minDist) -> bool {
        const double d2 = minDist * minDist;
        for (const auto& mh : manholes) if (len2Sq(p - mh.p) < d2 + mh.r * mh.r) return true;
        for (const auto& dr : drains)   if (len2Sq(p - dr.p) < d2 + dr.len * dr.len * 0.25) return true;
        return false;
    };
    auto nearAnyRamp = [&](Vec2 p, double minDist) -> bool {
        const double d2 = minDist * minDist;
        for (const auto& rm : ramps) if (len2Sq(p - rm.curbC) < d2) return true;
        return false;
    };

    // Hub central manholes (r = 0.48 m)
    for (const auto& hub : hubs) {
        if (hub.arms.size() < 2) continue;
        manholes.push_back({hub.pos, 0.48, kCrown});
        roadHoles.push_back(makeCircleHole2D(hub.pos, 0.48 + 0.025, 12));
    }

    // Per-wedge ADA crosswalk ramps (1 centered diagonal apex ramp on tight acute corners; 2 separate ramps otherwise!)
    for (auto& w : wedges) {
        if (!w.validCorner) continue;
        const auto& hub = hubs[w.hubIdx];
        if (hub.arms.size() < 3) continue;
        const auto& a = hub.arms[w.armIdxA];
        const auto& b = hub.arms[w.armIdxB];
        const auto& segA = segs[a.segIdx];
        const auto& segB = segs[b.segIdx];
        const double lenA = (segA.sEnd - segA.trimEnd) - (segA.sStart + segA.trimStart);
        const double lenB = (segB.sEnd - segB.trimEnd) - (segB.sStart + segB.trimStart);
        const bool okA = (lenA >= 4.8 && a.sideW > 0.9);
        const bool okB = (lenB >= 4.8 && b.sideW > 0.9);
        const Vec2 nA = rightPerp(a.outDir);
        const Vec2 nB = rightPerp(b.outDir) * -1.0;
        const Vec2 xwA = a.cutCenter + a.outDir * 1.15 + nA * a.halfW;
        const Vec2 xwB = b.cutCenter + b.outDir * 1.15 + nB * b.halfW;

        if (okA && okB && (w.dAng < 1.12 || len2(xwA - xwB) < 2.25)) {
            // Single shared diagonal apex ADA ramp seated right into the circular corner nose!
            const size_t midI = w.filletEdge.size() / 2;
            const Vec2 rc = w.filletEdge[midI];
            const Vec2 rn = w.filletOut[midI] * -1.0; // toward road
            const double arcL = w.filletS.empty() ? 0.0 : w.filletS.back();
            const double depthAvail = len2(w.vOuter - rc) - kCurbW;
            if (arcL >= 1.20 && depthAvail >= 0.72) {
                const double rw = clamp(arcL * 0.44, 0.86, 1.22);
                const double rd = clamp(depthAvail * 0.50, 0.55, 0.84);
                ramps.push_back({rc, rn, rw, rd, 0.24, 0.004, kWalkY});
                sidewalkHoles.push_back(makeCurbRampHole2D(rc, rn, rw, rd, 0.26));
                const double sMid = w.filletS[midI];
                w.dropSpans.push_back(std::max(0.0, sMid - rw * 0.5 - 0.26));
                w.dropSpans.push_back(std::min(arcL, sMid + rw * 0.5 + 0.26));
                w.hasApexRamp = true;
                w.rampCenter = rc;
            }
        } else {
            auto addArmRamp = [&](const HubArm& arm, bool isRight, double trimLen) {
                const int sIdx = armSegSide(arm.atStart, isRight) < 0 ? 0 : 1;
                const double dsC = arm.atStart ? 1.15 : (trimLen - 1.15);
                const auto& seg = segs[arm.segIdx];
                const double s0 = seg.sStart + seg.trimStart;
                const SamplePt sp = evalPolylineAtS(curves[seg.splineIdx], s0 + dsC);
                const Vec2 outN = rightPerp(sp.t) * static_cast<double>(armSegSide(arm.atStart, isRight));
                const Vec2 rc = sp.p + outN * seg.halfW;
                if (isInsideAnyRoad(rc + outN * 0.55, arm.segIdx, 0.06)) return;
                const double rw = 1.44;
                const double rd = clamp(arm.sideW * 0.48, 0.62, 0.96);
                ramps.push_back({rc, outN * -1.0, rw, rd, 0.28, 0.004, kWalkY});
                sidewalkHoles.push_back(makeCurbRampHole2D(rc, outN * -1.0, rw, rd, 0.30));
                curbDrops[arm.segIdx][sIdx].push_back({std::max(0.05, dsC - rw * 0.5 - 0.26),
                                                       std::min(trimLen - 0.05, dsC + rw * 0.5 + 0.26)});
            };
            if (okA) addArmRamp(a, true, lenA);
            if (okB) addArmRamp(b, false, lenB);
        }
    }

    // Per-segment mid-block manholes, stormwater catch-basin drains (with curb-inlet spans!) & ADA parking ramps
    for (size_t si = 0; si < segs.size(); ++si) {
        const auto& seg = segs[si];
        const auto& sp = spec.splines[seg.splineIdx];
        const double s0 = seg.sStart + seg.trimStart;
        const double s1 = seg.sEnd - seg.trimEnd;
        const double segLen = s1 - s0;
        if (segLen < 4.0) continue;
        const double hw = seg.halfW;
        const bool parkL = (sp.parking == ParkingMode::ParallelLeft || sp.parking == ParkingMode::ParallelBoth || sp.parking == ParkingMode::AngledLeft) && segLen >= 13.5;
        const bool parkR = (sp.parking == ParkingMode::ParallelRight || sp.parking == ParkingMode::ParallelBoth || sp.parking == ParkingMode::AngledRight) && segLen >= 13.5;

        if (segLen >= 9.0) {
            const SamplePt mPt = evalPolylineAtS(curves[seg.splineIdx], s0 + segLen * 0.52);
            const Vec2 mp = mPt.p - rightPerp(mPt.t) * (hw * 0.36);
            if (!nearAnyHole(mp, 1.35)) {
                const double yOff = kCrown * (1.0 - 0.36);
                manholes.push_back({mp, 0.42, yOff});
                roadHoles.push_back(makeCircleHole2D(mp, 0.42 + 0.025, 12));
            }
        }
        for (int side : {-1, 1}) {
            const int sIdx = (side < 0) ? 0 : 1;
            const bool hasPark = (side < 0) ? parkL : parkR;
            const bool isAngled = (side < 0) ? (sp.parking == ParkingMode::AngledLeft) : (sp.parking == ParkingMode::AngledRight);
            const double exS = (side < 0) ? seg.sideExtraStartL : seg.sideExtraStartR;
            const double exE = (side < 0) ? seg.sideExtraEndL   : seg.sideExtraEndR;
            const double parkMarginS = std::max(4.4, exS + 2.4);
            const double parkMarginE = std::max(4.4, exE + 2.4);
            const bool activePark = hasPark && (segLen - parkMarginS - parkMarginE >= 6.8);

            // Stormwater drains seated cleanly inside the concrete gutter pan (every ~12 m)
            for (double ds = 3.8; ds < segLen - 3.4; ds += 12.0) {
                if (activePark && ds > parkMarginS - 0.8 && ds < segLen - parkMarginE + 0.8) continue;
                const SamplePt a = evalPolylineAtS(curves[seg.splineIdx], s0 + ds);
                const Vec2 outN = rightPerp(a.t) * static_cast<double>(side);
                const Vec2 gp = a.p + outN * (hw - kGutterW * 0.56);
                if (nearAnyHole(gp, 1.25) || nearAnyRamp(a.p + outN * hw, 1.55)) continue;
                if (isInsideAnyRoad(a.p + outN * (hw + 0.25), static_cast<int>(si), 0.06)) continue;
                const double dLen = 0.74, dWid = 0.36;
                const bool inlet = (seg.sideW > 0.2);
                drains.push_back({gp, a.t, outN, dLen, dWid, inlet});
                roadHoles.push_back(makeRectHole2D(gp, a.t, outN, dLen * 0.5, dWid * 0.5));
                if (inlet) {
                    curbInlets[si][sIdx].push_back({ds - dLen * 0.5, ds + dLen * 0.5});
                }
            }
            // ADA curb ramp next to first parallel accessible parking stall
            if (activePark && !isAngled && seg.sideW > 1.2) {
                const double parkDepth = 2.35;
                const double dsMid = parkMarginS + 1.4 + 2.6;
                if (dsMid < segLen - parkMarginE - 2.0) {
                    const SamplePt mA = evalPolylineAtS(curves[seg.splineIdx], s0 + dsMid);
                    const Vec2 outN = rightPerp(mA.t) * static_cast<double>(side);
                    const Vec2 rc = mA.p + outN * (hw + parkDepth);
                    if (!isInsideAnyRoad(rc + outN * 0.5, static_cast<int>(si), 0.06)) {
                        ramps.push_back({rc, outN * -1.0, 1.32, std::min(0.90, seg.sideW * 0.48), 0.26, -0.004, kWalkY});
                        sidewalkHoles.push_back(makeCurbRampHole2D(rc, outN * -1.0, 1.32, std::min(0.90, seg.sideW * 0.48), 0.26));
                        curbDrops[si][sIdx].push_back({dsMid - 0.74, dsMid + 0.74});
                    }
                }
            }
        }
    }

    // 5. Continuous Sloped / Flat Terrain Base Sheet (with boolean holes punched beneath manholes & drains!)
    if (spec.emitTerrain) {
        const double E = spec.halfExtent;
        const int G = 40;
        const double cell = (2.0 * E) / G;
        double minTerrainY = 1e9;
        for (int ix = 0; ix <= G; ++ix) {
            for (int iz = 0; iz <= G; ++iz) {
                minTerrainY = std::min(minTerrainY, hfn(-E + ix * cell, -E + iz * cell));
            }
        }
        const double skirtBot = minTerrainY - 2.6;
        const bool isSloped = (spec.heightFn(E * 0.5, -E * 0.5) > 0.35);
        for (int ix = 0; ix < G; ++ix) {
            for (int iz = 0; iz < G; ++iz) {
                const double x0 = -E + ix * cell, x1 = x0 + cell;
                const double z0 = -E + iz * cell, z1 = z0 + cell;
                const double y00 = hfn(x0, z0) - 0.22;
                const double y10 = hfn(x1, z0) - 0.22;
                const double y01 = hfn(x0, z1) - 0.22;
                const double avgH = 0.25 * (y00 + y10 + (hfn(x1, z1) - 0.22) + y01);
                const double slope = (std::abs(y10 - y00) + std::abs(y01 - y00)) / cell;
                const char* tMat = (slope > 0.30 || avgH > 5.8) ? "bldg_terrain_rock"
                                 : ((isSloped || avgH > 0.05) ? "bldg_terrain_grass" : "bldg_paver_border");
                emitPolyWithHoles(mb, tMat, {{x0, z0}, {x1, z0}, {x1, z1}, {x0, z1}}, roadHoles,
                                  [&](double x, double z) { return hfn(x, z) - 0.22; });
            }
        }
        // Solid architectural granite cutaway vertical walls wrapping the 4 diorama edges
        auto emitSkirtEdge = [&](Vec2 a, Vec2 b) {
            for (int i = 0; i < G; ++i) {
                const Vec2 p0 = lerp2(a, b, static_cast<double>(i) / G);
                const Vec2 p1 = lerp2(a, b, static_cast<double>(i + 1) / G);
                const double y0 = hfn(p0.x, p0.z) - 0.22;
                const double y1 = hfn(p1.x, p1.z) - 0.22;
                mb.addQuad4("bldg_granite_plinth", {p0.x, skirtBot, p0.z}, {p1.x, skirtBot, p1.z},
                            {p1.x, y1, p1.z}, {p0.x, y0, p0.z});
            }
        };
        emitSkirtEdge({-E,  E}, { E,  E});
        emitSkirtEdge({ E,  E}, { E, -E});
        emitSkirtEdge({ E, -E}, {-E, -E});
        emitSkirtEdge({-E, -E}, {-E,  E});
    }

    // Helper: emit segmented alternating granite curbstones along a polyline (with exact ADA drop & hollow curb-inlet spans!)
    // curbState: 0 = normal curbstone, 1 = dropped ADA lip, 2 = hollow curb-inlet throat (lintel emitted by addRecessedDrainGrate!)
    auto emitSegmentedCurb = [&](const std::vector<Vec2>& edgePts, const std::vector<Vec2>& toSidewalk,
                                 const std::vector<uint8_t>& stateMask, double roadYOff, double walkYOff,
                                 bool cullOther, int skipSeg) {
        if (edgePts.size() < 2) return;
        for (size_t i = 0; i + 1 < edgePts.size(); ++i) {
            const Vec2 a = edgePts[i], b = edgePts[i + 1];
            if (len2Sq(b - a) < 1e-4) continue;
            const Vec2 s0 = toSidewalk[i], s1 = toSidewalk[i + 1];
            const Vec2 midTest = (a + b) * 0.5 + norm2(s0 + s1) * (kCurbW * 0.55);
            if (cullOther && isInsideAnyRoad(midTest, skipSeg, 0.015)) continue;
            const uint8_t st = (i < stateMask.size()) ? stateMask[i] : 0;
            if (st == 2) continue; // real hollow opening — catch-basin hood lintel spans overhead!
            const Vec2 o0 = a + s0 * kCurbW, o1 = b + s1 * kCurbW;
            if (dot2(o1 - o0, b - a) <= 1e-4) continue; // prevent inverted sliver on extreme curvature
            const bool drop = (st == 1);
            const double topH = drop ? (roadYOff + 0.010) : (walkYOff + 0.014);
            const double ya = hfn(a.x, a.z), yb = hfn(b.x, b.z);
            const char* cm = drop ? "bldg_concrete_light" : ((i % 2 == 0) ? "bldg_curb_light" : "bldg_curb_dark");
            addOrientedPrism(mb, cm,
                             {a.x, ya + topH - 0.008, a.z}, {o0.x, hfn(o0.x, o0.z) + topH, o0.z},
                             {o1.x, hfn(o1.x, o1.z) + topH, o1.z}, {b.x, yb + topH - 0.008, b.z},
                             ya - 0.28, yb - 0.28);
        }
    };

    // Helper: emit vertical outer concrete grounding skirt along an outer sidewalk polyline so nothing hovers!
    auto emitOuterSidewalkSkirt = [&](const Vec2& p0, const Vec2& p1, const Vec2& outHint) {
        if (len2Sq(p1 - p0) < 1e-4) return;
        const double y0 = hfn(p0.x, p0.z), y1 = hfn(p1.x, p1.z);
        const Vec2 mid = (p0 + p1) * 0.5 + outHint * 1.0;
        addQuadFacing(mb, "bldg_concrete_dark",
                      {p0.x, y0 + kWalkY - 0.002, p0.z}, {p1.x, y1 + kWalkY - 0.002, p1.z},
                      {p1.x, y1 - 0.28, p1.z}, {p0.x, y0 - 0.28, p0.z},
                      {mid.x, 0.5 * (y0 + y1), mid.z});
    };

    // 6. Emit Unified N-Way Junction Polygons (boolean-cut!), Continuous Curved Gutters, Curbs, Tiled Corners & Crosswalks!
    int signalCounter = 0;
    for (size_t hi = 0; hi < hubs.size(); ++hi) {
        const auto& hub = hubs[hi];
        const size_t m = hub.arms.size();
        if (m < 2) continue;

        // Emit ear-clipped hub asphalt (recursively subdivided when long so curved hillsides never poke through!)
        const double invR = 1.0 / std::max(1.5, hub.maxR * 0.85);
        auto hubY = [&](double x, double z) -> double {
            const double d = std::min(1.0, len2(Vec2{x, z} - hub.pos) * invR);
            return hfn(x, z) + kCrown * (1.0 - d * d) + 0.002;
        };
        const auto hubTris = triangulatePoly2D(hub.ring);
        auto emitSubdivTri = [&](auto&& self, Vec2 a, Vec2 b, Vec2 c, int depth) -> void {
            const double maxE = std::max({len2Sq(b - a), len2Sq(c - b), len2Sq(a - c)});
            if (depth > 0 && maxE > 9.0) { // split edges > 3.0 m
                const Vec2 ab = (a + b) * 0.5, bc = (b + c) * 0.5, ca = (c + a) * 0.5;
                self(self, a, ab, ca, depth - 1);
                self(self, ab, b, bc, depth - 1);
                self(self, ca, bc, c, depth - 1);
                self(self, ab, bc, ca, depth - 1);
                return;
            }
            emitPolyWithHoles(mb, "bldg_asphalt", {a, b, c}, roadHoles, hubY);
        };
        for (const auto& tri : hubTris) emitSubdivTri(emitSubdivTri, tri[0], tri[1], tri[2], 3);

        // Central painted mini-roundabout / box-junction ring on 5+ way starburst hubs!
        if (m >= 5) {
            const double rr = 1.65;
            for (int k = 0; k < 16; ++k) {
                const double a0 = kTwoPi * (k / 16.0), a1 = kTwoPi * ((k + 1) / 16.0);
                const Vec2 i0 = hub.pos + Vec2{std::cos(a0), std::sin(a0)} * (rr - 0.34);
                const Vec2 i1 = hub.pos + Vec2{std::cos(a1), std::sin(a1)} * (rr - 0.34);
                const Vec2 o0 = hub.pos + Vec2{std::cos(a0), std::sin(a0)} * rr;
                const Vec2 o1 = hub.pos + Vec2{std::cos(a1), std::sin(a1)} * rr;
                emitPolyWithHoles(mb, (k % 2 == 0) ? "bldg_road_stripe" : "bldg_road_yellow",
                                  {i0, i1, o1, o0}, roadHoles,
                                  [&](double x, double z) { return hubY(x, z) + 0.012; });
            }
        }

        // Zebra crosswalk stripes + crisp white stop bar on every trimmed junction arm!
        if (m >= 3) {
            for (const auto& arm : hub.arms) {
                const auto& aSeg = segs[arm.segIdx];
                const double aTrimLen = (aSeg.sEnd - aSeg.trimEnd) - (aSeg.sStart + aSeg.trimStart);
                if (aTrimLen < 4.8) continue;
                const Vec2 outT = arm.outDir;
                const Vec2 rP = rightPerp(outT);
                const Vec2 xwC = arm.cutCenter + outT * 1.15;
                const double xwLen = 1.80;
                const int nStripes = std::max(4, static_cast<int>(std::round((arm.halfW * 2.0 - 0.5) / 0.78)));
                auto stripeY = [&](double x, double z) -> double {
                    const double lat = std::min(1.0, std::abs(dot2(Vec2{x, z} - arm.cutCenter, rP)) / std::max(0.5, arm.halfW));
                    return hfn(x, z) + kCrown * (1.0 - lat * lat) + 0.016;
                };
                for (int s = 0; s < nStripes; ++s) {
                    const double u = lerp(-arm.halfW + 0.48, arm.halfW - 0.48, static_cast<double>(s) / (nStripes - 1));
                    const Vec2 sc = xwC + rP * u;
                    emitPolyWithHoles(mb, "bldg_road_stripe",
                                      {sc - rP * 0.21 - outT * (xwLen * 0.5), sc + rP * 0.21 - outT * (xwLen * 0.5),
                                       sc + rP * 0.21 + outT * (xwLen * 0.5), sc - rP * 0.21 + outT * (xwLen * 0.5)},
                                      roadHoles, stripeY);
                }
                const Vec2 sbC = arm.cutCenter + outT * 2.48 + rP * (arm.halfW * 0.48);
                emitPolyWithHoles(mb, "bldg_road_stripe",
                                  {sbC - rP * (arm.halfW * 0.42) - outT * 0.21, sbC + rP * (arm.halfW * 0.42) - outT * 0.21,
                                   sbC + rP * (arm.halfW * 0.42) + outT * 0.21, sbC - rP * (arm.halfW * 0.42) + outT * 0.21},
                                  roadHoles, stripeY);
            }
        }
    }

    // 6b. Emit every corner's continuous curved gutter pan, exact granite curb return, clipped paving tiles, skirt & corner props!
    for (size_t wi = 0; wi < wedges.size(); ++wi) {
        const auto& w = wedges[wi];
        if (!w.validCorner) continue;
        const auto& hub = hubs[w.hubIdx];
        const auto& a = hub.arms[w.armIdxA];
        const auto& b = hub.arms[w.armIdxB];
        const size_t m = hub.arms.size();

        // Check whether this wedge forms a microscopic stranded inter-hub sliver island (< 1.8 m²) trapped between adjacent hubs
        const auto rawTris = (w.cornerPoly.size() >= 3) ? triangulatePoly2D(w.cornerPoly) : std::vector<std::array<Vec2, 3>>{};
        std::vector<std::array<Vec2, 3>> cTris;
        double cornerArea = 0.0;
        for (const auto& tri : rawTris) {
            const Vec2 cent = (tri[0] + tri[1] + tri[2]) * (1.0 / 3.0);
            if (isInsideAnyRoad(cent, -1, 0.03)) continue;
            cornerArea += std::abs(signedArea2D({tri[0], tri[1], tri[2]}));
            cTris.push_back(tri);
        }
        const auto& segA_ = segs[a.segIdx];
        const auto& segB_ = segs[b.segIdx];
        const double remA_ = (segA_.sEnd - segA_.trimEnd) - (segA_.sStart + segA_.trimStart);
        const double remB_ = (segB_.sEnd - segB_.trimEnd) - (segB_.sStart + segB_.trimStart);
        const bool isMicroIsland = (segA_.hubStart >= 0 && segA_.hubEnd >= 0 && segB_.hubStart >= 0 && segB_.hubEnd >= 0)
                                && (remA_ < 3.8 && remB_ < 3.8) && (cornerArea < 3.2);
        if (isMicroIsland) {
            // Fill the tiny unwalkable triangular pocket (incl. fillet curb strip) flush with asphalt!
            for (const auto& tri : rawTris) {
                emitPolyWithHoles(mb, "bldg_asphalt", {tri[0], tri[1], tri[2]}, roadHoles,
                                  [&](double x, double z) { return hfn(x, z) + 0.008; });
            }
            for (size_t i = 0; i + 1 < w.filletEdge.size(); ++i) {
                emitPolyWithHoles(mb, "bldg_asphalt",
                                  {w.filletEdge[i], w.filletEdge[i + 1],
                                   w.filletEdge[i + 1] + w.filletOut[i + 1] * (kCurbW + 0.02),
                                   w.filletEdge[i]     + w.filletOut[i]     * (kCurbW + 0.02)},
                                  roadHoles, [&](double x, double z) { return hfn(x, z) + 0.008; });
            }
            // Mark both short inter-hub inner edges so no stray stub curbstone or gutter sliver floats inside the asphalt plaza
            const int sAIdx = armSegSide(a.atStart, true) < 0 ? 0 : 1;
            const int sBIdx = armSegSide(b.atStart, false) < 0 ? 0 : 1;
            curbInlets[a.segIdx][sAIdx].push_back({-0.5, remA_ + 0.5});
            curbInlets[b.segIdx][sBIdx].push_back({-0.5, remB_ + 0.5});
            continue;
        }

        // Subdivide fillet curbstone polyline at EXACT drop-span endpoints so apex ADA ramps never leave sharp curb ears!
        std::vector<double> fS = w.filletS;
        for (double ds : w.dropSpans) fS.push_back(ds);
        std::sort(fS.begin(), fS.end());
        std::vector<Vec2> splitEdge, splitOut;
        std::vector<double> splitS;
        for (double sv : fS) {
            if (!splitS.empty() && sv - splitS.back() < 0.04) continue;
            // Interpolate along w.filletS
            size_t j = 0;
            while (j + 1 < w.filletS.size() && w.filletS[j + 1] < sv) ++j;
            if (j + 1 >= w.filletS.size()) {
                splitEdge.push_back(w.filletEdge.back());
                splitOut.push_back(w.filletOut.back());
            } else {
                const double denom = std::max(1e-7, w.filletS[j + 1] - w.filletS[j]);
                const double u = clamp((sv - w.filletS[j]) / denom, 0.0, 1.0);
                splitEdge.push_back(lerp2(w.filletEdge[j], w.filletEdge[j + 1], u));
                splitOut.push_back(norm2(lerp2(w.filletOut[j], w.filletOut[j + 1], u)));
            }
            splitS.push_back(sv);
        }
        std::vector<uint8_t> fMask(splitEdge.size() > 0 ? splitEdge.size() - 1 : 0, 0);
        for (size_t i = 0; i < fMask.size(); ++i) {
            const double sm = 0.5 * (splitS[i] + splitS[i + 1]);
            for (size_t d = 0; d + 1 < w.dropSpans.size(); d += 2) {
                if (sm >= w.dropSpans[d] && sm <= w.dropSpans[d + 1]) { fMask[i] = 1; break; }
            }
        }
        emitSegmentedCurb(splitEdge, splitOut, fMask, 0.002, kWalkY, true, -1);

        // Continuous curved concrete gutter pan hugging the inside of the fillet curb!
        const double invR = 1.0 / std::max(1.5, hub.maxR * 0.85);
        auto gutY = [&](double x, double z) -> double {
            const double d = std::min(1.0, len2(Vec2{x, z} - hub.pos) * invR);
            return hfn(x, z) + kCrown * (1.0 - d * d) + 0.008;
        };
        for (size_t i = 0; i + 1 < w.filletEdge.size(); ++i) {
            const Vec2 e0 = w.filletEdge[i], e1 = w.filletEdge[i + 1];
            const Vec2 g0 = e0 - w.filletOut[i] * kGutterW;
            const Vec2 g1 = e1 - w.filletOut[i + 1] * kGutterW;
            const Vec2 gMid = (e0 + e1) * 0.5 + norm2(w.filletOut[i] + w.filletOut[i + 1]) * (kCurbW * 0.55);
            if (dot2(g1 - g0, e1 - e0) > 1e-4 && !isInsideAnyRoad(gMid, -1, 0.02)) {
                emitPolyWithHoles(mb, "bldg_gutter_conc", {e0, e1, g1, g0}, roadHoles, gutY);
            }
        }

        // Exact ear-clipped corner sidewalk mortar sub-base + razor-clipped granite paving tiles (with ADA ramp holes cut out!)
        if (!cTris.empty() && cornerArea > 0.08) {
            for (const auto& tri : cTris) {
                emitPolyWithHoles(mb, "bldg_paver_border", {tri[0], tri[1], tri[2]}, sidewalkHoles,
                                  [&](double x, double z) { return hfn(x, z) + 0.122; });
            }
            // Bisector-aligned 1.12 m paving slab grid clipped cleanly inside every ear triangle of cornerPoly!
            const Vec2 bis = norm2(w.isConvexCorner ? (a.outDir + b.outDir) : a.outDir);
            const Vec2 uAx = (len2Sq(bis) > 1e-4) ? bis : norm2(a.outDir);
            const Vec2 vAx = rightPerp(uAx);
            const Vec2 origin = w.filletEdge[w.filletEdge.size() / 2];
            double uMin = 1e9, uMax = -1e9, vMin = 1e9, vMax = -1e9;
            for (const Vec2& p : w.cornerPoly) {
                const double u = dot2(p - origin, uAx), v = dot2(p - origin, vAx);
                uMin = std::min(uMin, u); uMax = std::max(uMax, u);
                vMin = std::min(vMin, v); vMax = std::max(vMax, v);
            }
            const double tileSz = 1.12;
            const double grout = 0.026;
            const int iu0 = static_cast<int>(std::floor(uMin / tileSz));
            const int iu1 = static_cast<int>(std::ceil(uMax / tileSz));
            const int iv0 = static_cast<int>(std::floor(vMin / tileSz));
            const int iv1 = static_cast<int>(std::ceil(vMax / tileSz));
            for (int iu = iu0; iu < iu1; ++iu) {
                for (int iv = iv0; iv < iv1; ++iv) {
                    const double a0 = iu * tileSz + grout, a1 = (iu + 1) * tileSz - grout;
                    const double b0 = iv * tileSz + grout, b1 = (iv + 1) * tileSz - grout;
                    Poly2 cell{
                        origin + uAx * a0 + vAx * b0,
                        origin + uAx * a1 + vAx * b0,
                        origin + uAx * a1 + vAx * b1,
                        origin + uAx * a0 + vAx * b1
                    };
                    ensureCCW2D(cell);
                    const char* pMat = kPaverMats[hash3(iu + 99, iv + 99, static_cast<int>(wi), spec.seed + 53) % 3];
                    for (const auto& tri : cTris) {
                        Poly2 tc{tri[0], tri[1], tri[2]};
                        ensureCCW2D(tc);
                        Poly2 clipped = intersectConvex2D(cell, tc);
                        if (clipped.size() >= 3 && std::abs(signedArea2D(clipped)) > 0.004) {
                            emitPolyWithHoles(mb, pMat, clipped, sidewalkHoles,
                                              [&](double x, double z) { return hfn(x, z) + kWalkY; });
                        }
                    }
                }
            }
            // Outer vertical concrete grounding skirt along the outer boundary of the corner sidewalk!
            for (size_t i = 0; i + 1 < w.outerEdge.size(); ++i) {
                const Vec2 p0 = w.outerEdge[i], p1 = w.outerEdge[i + 1];
                const Vec2 mid = (p0 + p1) * 0.5;
                if (isInsideAnyRoad(mid, -1, 0.04)) continue;
                const Vec2 edgeN = norm2(rightPerp(p1 - p0));
                const Vec2 outHint = pointInPoly2D(mid + edgeN * 0.15, w.cornerPoly) ? (edgeN * -1.0) : edgeN;
                emitOuterSidewalkSkirt(p0, p1, outHint);
            }
            // Place mast-arm traffic signal OR STOP sign strictly INSIDE cornerPoly, clear of curb & ADA ramps!
            if (m >= 3 && w.dAng > 0.55) {
                const size_t midI = w.filletEdge.size() / 2;
                const Vec2 fPt = w.filletEdge[midI];
                const Vec2 fOut = w.filletOut[midI];
                const Vec2 cornerPt = fPt + fOut * (w.hasApexRamp ? 1.45 : 1.05);
                bool propOK = pointInPoly2D(cornerPt, w.cornerPoly)
                           && distToPolyline2D(cornerPt, w.filletEdge) >= 0.55
                           && distToPolyEdges2D(cornerPt, w.cornerPoly) >= 0.25
                           && !nearAnyRamp(cornerPt, 1.35)
                           && std::abs(cornerPt.x) < spec.halfExtent - 2.0
                           && std::abs(cornerPt.z) < spec.halfExtent - 2.0;
                for (const Vec2& pp : placedProps) if (len2Sq(cornerPt - pp) < 3.6) propOK = false;
                if (propOK) {
                    const double cy = hfn(cornerPt.x, cornerPt.z) + kWalkY;
                    const double yawToRoad = std::atan2(-fOut.x, -fOut.z);
                    if (spec.emitTrafficSignals && m <= 4 && (w.armIdxA % 2 == 0)) {
                        const int sc = signalCounter++;
                        addTrafficSignalMast(mb, cornerPt.x, cy, cornerPt.z, yawToRoad, std::min(4.0, a.halfW + 0.65), (sc % 2 == 0) ? 2 : 0, sc);
                    } else if (w.armIdxA % 2 == 1) {
                        const int sk = (static_cast<int>(w.hubIdx) + static_cast<int>(w.armIdxA)) % 3;
                        if (sk == 0)      addStreetSignPost(mb, cornerPt.x, cy, cornerPt.z, yawToRoad, 0);
                        else if (sk == 1) props::addFingerpostGreen(mb, cornerPt.x, cy, cornerPt.z, yawToRoad);
                        else              props::addWayfindingFingerpostYellow(mb, cornerPt.x, cy, cornerPt.z, yawToRoad);
                    }
                    placedProps.push_back(cornerPt);
                }
            }
        }
    }

    // 7. Emit Trimmed Road Segments: Crowned Asphalt, Gutters, Split Curbs, Tiled Sidewalks, Parking, Markings & Props!
    struct PotholeCand { Vec2 p; double yaw; };
    std::vector<PotholeCand> potCands;
    bool placedBusShelter = false;
    bool placedTotem = false;
    bool placedArrival = false;
    int lampCount = 0;

    for (size_t si = 0; si < segs.size(); ++si) {
        const auto& seg = segs[si];
        const auto& sp = spec.splines[seg.splineIdx];
        const double s0 = seg.sStart + seg.trimStart;
        const double s1 = seg.sEnd - seg.trimEnd;
        if (s1 <= s0 + 0.35) continue;
        res.segmentCount++;
        const auto pts = slicePolyline(curves[seg.splineIdx], s0, s1, 1.38);
        if (pts.size() < 2) continue;
        const double segLen = s1 - s0;
        const double hw = seg.halfW;

        const bool parkL = (sp.parking == ParkingMode::ParallelLeft || sp.parking == ParkingMode::ParallelBoth || sp.parking == ParkingMode::AngledLeft) && segLen >= 13.5;
        const bool parkR = (sp.parking == ParkingMode::ParallelRight || sp.parking == ParkingMode::ParallelBoth || sp.parking == ParkingMode::AngledRight) && segLen >= 13.5;
        const bool angledL = (sp.parking == ParkingMode::AngledLeft);
        const bool angledR = (sp.parking == ParkingMode::AngledRight);

        // Asphalt crowned carriageway + concrete gutters (with exact boolean-cut manhole & drain holes!)
        for (size_t i = 0; i + 1 < pts.size(); ++i) {
            const Vec2 c0 = pts[i].p, c1 = pts[i + 1].p;
            const Vec2 tMid = norm2(c1 - c0);
            const Vec2 rMid = rightPerp(tMid);
            const Vec2 r0 = rightPerp(pts[i].t), r1 = rightPerp(pts[i + 1].t);
            const Vec2 l0 = c0 - r0 * hw, l1 = c1 - r1 * hw;
            const Vec2 rt0 = c0 + r0 * hw, rt1 = c1 + r1 * hw;
            const Vec2 gl0 = c0 - r0 * (hw - kGutterW), gl1 = c1 - r1 * (hw - kGutterW);
            const Vec2 gr0 = c0 + r0 * (hw - kGutterW), gr1 = c1 + r1 * (hw - kGutterW);
            const double invAsph = 1.0 / std::max(0.4, hw - kGutterW);
            auto asphY = [&](double x, double z) -> double {
                const double lat = std::min(1.0, std::abs(dot2(Vec2{x, z} - c0, rMid)) * invAsph);
                return hfn(x, z) + kCrown * (1.0 - lat * lat) + 0.002;
            };
            auto gutY = [&](double x, double z) -> double {
                const double lat = std::abs(dot2(Vec2{x, z} - c0, rMid));
                const double u = clamp((lat - (hw - kGutterW)) / kGutterW, 0.0, 1.0);
                return hfn(x, z) + lerp(0.002, -0.004, u);
            };
            emitPolyWithHoles(mb, "bldg_asphalt", {gl0, c0, c1, gl1}, roadHoles, asphY);
            emitPolyWithHoles(mb, "bldg_asphalt", {c0, gr0, gr1, c1}, roadHoles, asphY);
            const bool microGutterL = (seg.hubStart >= 0 && seg.hubEnd >= 0 && segLen < 3.8)
                                   && !curbInlets[si][0].empty() && curbInlets[si][0].back().s0 < 0.0;
            const bool microGutterR = (seg.hubStart >= 0 && seg.hubEnd >= 0 && segLen < 3.8)
                                   && !curbInlets[si][1].empty() && curbInlets[si][1].back().s0 < 0.0;
            emitPolyWithHoles(mb, microGutterL ? "bldg_asphalt" : "bldg_gutter_conc", {l0, gl0, gl1, l1}, roadHoles, gutY);
            emitPolyWithHoles(mb, microGutterR ? "bldg_asphalt" : "bldg_gutter_conc", {gr0, rt0, rt1, gr1}, roadHoles, gutY);
        }

        // Centerline road markings (boolean-cut around manholes!) + lane arrows + pothole candidates
        const double markS0 = (seg.hubStart >= 0 && hubs[seg.hubStart].arms.size() >= 3) ? 2.8 : 0.4;
        const double markS1 = segLen - ((seg.hubEnd >= 0 && hubs[seg.hubEnd].arms.size() >= 3) ? 2.8 : 0.4);
        if (markS1 > markS0 + 0.8) {
            auto markY = [&](double x, double z) { return hfn(x, z) + kCrown + 0.016; };
            if (sp.doubleYellow) {
                for (double off : {-0.11, 0.11}) {
                    for (double ds = markS0; ds < markS1; ds += 1.4) {
                        const double de = std::min(markS1, ds + 1.42);
                        const auto a = evalPolylineAtS(pts, s0 + ds), b = evalPolylineAtS(pts, s0 + de);
                        const Vec2 ra = rightPerp(a.t), rb = rightPerp(b.t);
                        emitPolyWithHoles(mb, "bldg_road_yellow",
                                          {a.p + ra * (off - 0.048), a.p + ra * (off + 0.048),
                                           b.p + rb * (off + 0.048), b.p + rb * (off - 0.048)},
                                          roadHoles, markY);
                    }
                }
            } else {
                for (double ds = markS0; ds < markS1; ds += 3.6) {
                    const double de = std::min(markS1, ds + 1.9);
                    const auto a = evalPolylineAtS(pts, s0 + ds), b = evalPolylineAtS(pts, s0 + de);
                    const Vec2 ra = rightPerp(a.t), rb = rightPerp(b.t);
                    emitPolyWithHoles(mb, "bldg_road_stripe",
                                      {a.p - ra * 0.06, a.p + ra * 0.06, b.p + rb * 0.06, b.p - rb * 0.06},
                                      roadHoles, markY);
                }
            }
            if (segLen >= 14.5) {
                for (int end = 0; end < 2; ++end) {
                    const double ds = (end == 0) ? (markS0 + 3.2) : (markS1 - 3.2);
                    if (ds <= markS0 || ds >= markS1) continue;
                    const auto a = evalPolylineAtS(pts, s0 + ds);
                    const Vec2 dir = (end == 0) ? (a.t * -1.0) : a.t;
                    const Vec2 side = rightPerp(dir);
                    const Vec2 ac = a.p + side * (hw * 0.50);
                    if (nearAnyHole(ac, 1.35)) continue;
                    auto arrY = [&](double x, double z) { return hfn(x, z) + kCrown * 0.72 + 0.015; };
                    emitPolyWithHoles(mb, "bldg_road_stripe",
                                      {ac - dir * 1.15 - side * 0.09, ac - dir * 1.15 + side * 0.09,
                                       ac + dir * 0.35 + side * 0.09, ac + dir * 0.35 - side * 0.09},
                                      roadHoles, arrY);
                    emitPolyWithHoles(mb, "bldg_road_stripe",
                                      {ac + dir * 0.25 - side * 0.36, ac + dir * 0.25 + side * 0.36, ac + dir * 1.05},
                                      roadHoles, arrY);
                }
            }
            for (double ds = markS0 + 1.8; ds < markS1 - 1.8; ds += 4.2) {
                const auto pPt = evalPolylineAtS(pts, s0 + ds);
                const double laneOff = ((static_cast<int>(ds) + si) % 2 == 0 ? 1.0 : -1.0) * (hw * 0.48);
                const Vec2 pp = pPt.p + rightPerp(pPt.t) * laneOff;
                if (!nearAnyHole(pp, 1.45)) potCands.push_back({pp, std::atan2(pPt.t.x, pPt.t.z)});
            }
        }

        // Left (-1) & Right (+1) sides: optional parking pocket, exact split curbstones, tiled sidewalk, skirt & props!
        for (int side : {-1, 1}) {
            const int sIdx = (side < 0) ? 0 : 1;
            const double exS = (side < 0) ? seg.sideExtraStartL : seg.sideExtraStartR;
            const double exE = (side < 0) ? seg.sideExtraEndL   : seg.sideExtraEndR;
            const bool hasPark = (side < 0) ? parkL : parkR;
            const bool isAngled = (side < 0) ? angledL : angledR;
            const double parkMarginS = std::max(4.4, exS + 2.4);
            const double parkMarginE = std::max(4.4, exE + 2.4);
            const bool activePark = hasPark && (segLen - parkMarginS - parkMarginE >= 6.8);
            const double parkDepth = activePark ? (isAngled ? 3.35 : 2.35) : 0.0;
            const double sw = seg.sideW;

            // Collect exact ds sample stations including every curb-inlet throat, ADA ramp drop, parking flare & sidewalk setback!
            std::vector<double> dsList;
            for (const auto& pt : pts) dsList.push_back(pt.s - s0);
            for (const auto& spn : curbInlets[si][sIdx]) { dsList.push_back(spn.s0); dsList.push_back(spn.s1); }
            for (const auto& spn : curbDrops[si][sIdx])  { dsList.push_back(spn.s0); dsList.push_back(spn.s1); }
            if (activePark) {
                for (int k = 0; k <= 4; ++k) {
                    const double t = 1.4 * (k / 4.0);
                    dsList.push_back(parkMarginS + t);
                    dsList.push_back(segLen - parkMarginE - t);
                }
            }
            if (exS > 0.04 && exS < segLen - 0.04) dsList.push_back(exS);
            if (exE > 0.04 && exE < segLen - 0.04) dsList.push_back(segLen - exE);
            std::sort(dsList.begin(), dsList.end());
            std::vector<double> dsUniq;
            for (double v : dsList) {
                v = clamp(v, 0.0, segLen);
                if (dsUniq.empty() || v - dsUniq.back() > 0.04) dsUniq.push_back(v);
            }
            if (dsUniq.size() < 2) continue;

            auto evalParkOff = [&](double ds) -> double {
                if (!activePark) return 0.0;
                const double tIn = clamp((ds - parkMarginS) / 1.4, 0.0, 1.0);
                const double tOut = clamp((segLen - parkMarginE - ds) / 1.4, 0.0, 1.0);
                const double f = std::min(tIn, tOut);
                return parkDepth * (f * f * (3.0 - 2.0 * f));
            };

            std::vector<Vec2> curbEdge, curbOut;
            curbEdge.reserve(dsUniq.size()); curbOut.reserve(dsUniq.size());
            for (double ds : dsUniq) {
                const SamplePt a = evalPolylineAtS(curves[seg.splineIdx], s0 + ds);
                const Vec2 outN = rightPerp(a.t) * static_cast<double>(side);
                curbEdge.push_back(a.p + outN * (hw + evalParkOff(ds)));
                curbOut.push_back(outN);
            }
            std::vector<uint8_t> curbState(dsUniq.size() - 1, 0);
            for (size_t i = 0; i + 1 < dsUniq.size(); ++i) {
                const double dm = 0.5 * (dsUniq[i] + dsUniq[i + 1]);
                for (const auto& spn : curbDrops[si][sIdx])  if (dm >= spn.s0 && dm <= spn.s1) curbState[i] = 1;
                for (const auto& spn : curbInlets[si][sIdx]) if (dm >= spn.s0 && dm <= spn.s1) curbState[i] = 2;
                // Fill asphalt parking pocket strip (boolean-cut!)
                const double pOff0 = evalParkOff(dsUniq[i]), pOff1 = evalParkOff(dsUniq[i + 1]);
                if (pOff0 > 0.03 || pOff1 > 0.03) {
                    const SamplePt a0 = evalPolylineAtS(curves[seg.splineIdx], s0 + dsUniq[i]);
                    const SamplePt a1 = evalPolylineAtS(curves[seg.splineIdx], s0 + dsUniq[i + 1]);
                    emitPolyWithHoles(mb, "bldg_asphalt_patch",
                                      {a0.p + curbOut[i] * hw, curbEdge[i], curbEdge[i + 1], a1.p + curbOut[i + 1] * hw},
                                      roadHoles, [&](double x, double z) { return hfn(x, z) - 0.005; });
                }
            }
            if (sw > 0.2) {
                const bool microStub = (seg.hubStart >= 0 && seg.hubEnd >= 0 && segLen < 2.2 && (segLen - exS - exE) <= 0.06);
                if (!microStub) emitSegmentedCurb(curbEdge, curbOut, curbState, -0.002, kWalkY, true, static_cast<int>(si));
                // Straight running-bond tiled sidewalk strictly on [exS .. segLen - exE] (0 overlap with cornerPoly!)
                const double swStart = exS;
                const double swEnd = segLen - exE;
                if (swEnd > swStart + 0.06) {
                    const int rows = std::max(2, static_cast<int>(std::round(sw / 0.96)));
                    const double rw = sw / rows;
                    // Build exact paving stations sharing parking-bay flare knots so curb & sidewalk never diverge!
                    std::vector<double> swRaw{swStart, swEnd};
                    const int nSt = std::max(1, static_cast<int>(std::ceil((swEnd - swStart) / 1.30)));
                    for (int k = 1; k < nSt; ++k) swRaw.push_back(lerp(swStart, swEnd, static_cast<double>(k) / nSt));
                    if (activePark) {
                        for (int k = 0; k <= 4; ++k) {
                            const double t = 1.4 * (k / 4.0);
                            const double a = parkMarginS + t, b = segLen - parkMarginE - t;
                            if (a > swStart && a < swEnd) swRaw.push_back(a);
                            if (b > swStart && b < swEnd) swRaw.push_back(b);
                        }
                    }
                    std::sort(swRaw.begin(), swRaw.end());
                    std::vector<double> swStations;
                    for (double v : swRaw) {
                        if (swStations.empty() || v - swStations.back() > 0.14) swStations.push_back(v);
                    }
                    if (swStations.size() >= 2 && std::abs(swStations.back() - swEnd) > 0.02) swStations.back() = swEnd;
                    for (size_t i = 0; i + 1 < swStations.size(); ++i) {
                        const double d0 = swStations[i];
                        const double d1 = swStations[i + 1];
                        const SamplePt a0 = evalPolylineAtS(curves[seg.splineIdx], s0 + d0);
                        const SamplePt a1 = evalPolylineAtS(curves[seg.splineIdx], s0 + d1);
                        const Vec2 oN0 = rightPerp(a0.t) * static_cast<double>(side);
                        const Vec2 oN1 = rightPerp(a1.t) * static_cast<double>(side);
                        const Vec2 c0 = a0.p + oN0 * (hw + evalParkOff(d0));
                        const Vec2 c1 = a1.p + oN1 * (hw + evalParkOff(d1));
                        const Vec2 e0 = c0 + oN0 * kCurbW, e1 = c1 + oN1 * kCurbW;
                        const Vec2 o0 = c0 + oN0 * (kCurbW + sw), o1 = c1 + oN1 * (kCurbW + sw);
                        const Vec2 mid = (e0 + e1 + o0 + o1) * 0.25;
                        if (isInsideAnyRoad(mid, static_cast<int>(si), 0.08)) continue;
                        emitPolyWithHoles(mb, "bldg_paver_border", {e0, o0, o1, e1}, sidewalkHoles,
                                          [&](double x, double z) { return hfn(x, z) + 0.122; });
                        for (int r = 0; r < rows; ++r) {
                            const double u0 = (r * rw + 0.025) / sw;
                            const double u1 = ((r + 1) * rw - 0.025) / sw;
                            const Vec2 q0 = lerp2(e0, o0, u0), q1 = lerp2(e0, o0, u1);
                            const Vec2 q2 = lerp2(e1, o1, u1), q3 = lerp2(e1, o1, u0);
                            const Vec2 t0 = lerp2(q0, q3, 0.028), t3 = lerp2(q0, q3, 0.972);
                            const Vec2 t1 = lerp2(q1, q2, 0.028), t2 = lerp2(q1, q2, 0.972);
                            const char* pMat = (r == 0) ? "bldg_curb_light"
                                             : kPaverMats[hash3(static_cast<int>(i), r, side + 3, spec.seed + si) % 3];
                            emitPolyWithHoles(mb, pMat, {t0, t1, t2, t3}, sidewalkHoles,
                                              [&](double x, double z) { return hfn(x, z) + kWalkY; });
                        }
                        // Grounded vertical outer sidewalk skirt (plus thick retaining backing on steep slopes!)
                        const double outerY0 = hfn(o0.x, o0.z), outerY1 = hfn(o1.x, o1.z);
                        if (std::abs(outerY1 - outerY0) > 0.14) {
                            addOrientedPrism(mb, "bldg_concrete_dark",
                                             {o0.x, outerY0 + 0.16, o0.z}, {o0.x + oN0.x * 0.18, outerY0 + 0.16, o0.z + oN0.z * 0.18},
                                             {o1.x + oN1.x * 0.18, outerY1 + 0.16, o1.z + oN1.z * 0.18}, {o1.x, outerY1 + 0.16, o1.z},
                                             outerY0 - 0.55, outerY1 - 0.55);
                        } else {
                            emitOuterSidewalkSkirt(o0, o1, norm2(oN0 + oN1));
                        }
                    }
                }
            }

            // Parking bay stall dividers, wheel-stop bumpers & blue accessible stall
            if (activePark) {
                const double usable = segLen - parkMarginS - parkMarginE - 2.8;
                if (!isAngled) {
                    const double stallL = 5.2;
                    const int nStalls = std::max(1, static_cast<int>(std::floor(usable / stallL)));
                    for (int k = 0; k <= nStalls; ++k) {
                        const double ds = parkMarginS + 1.4 + k * stallL;
                        const auto a = evalPolylineAtS(curves[seg.splineIdx], s0 + ds);
                        const Vec2 outN = rightPerp(a.t) * static_cast<double>(side);
                        const Vec2 p0 = a.p + outN * (hw + 0.08), p1 = a.p + outN * (hw + parkDepth - 0.08);
                        addQuad4Up(mb, "bldg_road_stripe",
                                   {p0.x - a.t.x * 0.06, hfn(p0.x, p0.z) + 0.012, p0.z - a.t.z * 0.06},
                                   {p1.x - a.t.x * 0.06, hfn(p1.x, p1.z) + 0.012, p1.z - a.t.z * 0.06},
                                   {p1.x + a.t.x * 0.06, hfn(p1.x, p1.z) + 0.012, p1.z + a.t.z * 0.06},
                                   {p0.x + a.t.x * 0.06, hfn(p0.x, p0.z) + 0.012, p0.z + a.t.z * 0.06});
                        if (k < nStalls) {
                            const auto mA = evalPolylineAtS(curves[seg.splineIdx], s0 + ds + stallL * 0.5);
                            const Vec2 mOut = rightPerp(mA.t) * static_cast<double>(side);
                            const Vec2 b0 = a.p + outN * (hw + 0.08), b1 = evalPolylineAtS(curves[seg.splineIdx], s0 + ds + stallL).p + outN * (hw + 0.08);
                            addQuad4Up(mb, "bldg_road_stripe",
                                       {b0.x, hfn(b0.x, b0.z) + 0.012, b0.z}, {b1.x, hfn(b1.x, b1.z) + 0.012, b1.z},
                                       {b1.x + outN.x * 0.09, hfn(b1.x, b1.z) + 0.012, b1.z + outN.z * 0.09},
                                       {b0.x + outN.x * 0.09, hfn(b0.x, b0.z) + 0.012, b0.z + outN.z * 0.09});
                            if (k == 0) {
                                const Vec2 c = mA.p + mOut * (hw + parkDepth * 0.5);
                                const double cy = hfn(c.x, c.z) + 0.011;
                                const Vec2 uT = mA.t * (stallL * 0.36), uO = mOut * (parkDepth * 0.34);
                                addQuad4Up(mb, "bldg_parking_blue",
                                           {c.x - uT.x - uO.x, cy, c.z - uT.z - uO.z}, {c.x + uT.x - uO.x, cy, c.z + uT.z - uO.z},
                                           {c.x + uT.x + uO.x, cy, c.z + uT.z + uO.z}, {c.x - uT.x + uO.x, cy, c.z - uT.z + uO.z});
                                addQuad4Up(mb, "bldg_precast_white",
                                           {c.x - mA.t.x * 0.32 - mOut.x * 0.32, cy + 0.004, c.z - mA.t.z * 0.32 - mOut.z * 0.32},
                                           {c.x + mA.t.x * 0.32 - mOut.x * 0.32, cy + 0.004, c.z + mA.t.z * 0.32 - mOut.z * 0.32},
                                           {c.x + mA.t.x * 0.32 + mOut.x * 0.32, cy + 0.004, c.z + mA.t.z * 0.32 + mOut.z * 0.32},
                                           {c.x - mA.t.x * 0.32 + mOut.x * 0.32, cy + 0.004, c.z - mA.t.z * 0.32 + mOut.z * 0.32});
                                const Vec2 signP = mA.p + mOut * (hw + parkDepth + 0.55) + mA.t * 1.1;
                                addStreetSignPost(mb, signP.x, hfn(signP.x, signP.z) + kWalkY, signP.z, std::atan2(-mOut.x, -mOut.z), 2);
                                placedProps.push_back(signP);
                            }
                        }
                    }
                    const auto kp = evalPolylineAtS(curves[seg.splineIdx], s0 + 0.5 * (parkMarginS + segLen - parkMarginE));
                    const Vec2 kOut = rightPerp(kp.t) * static_cast<double>(side);
                    const Vec2 kPos = kp.p + kOut * (hw + parkDepth + 0.65);
                    if (sw > 1.1 && !isInsideAnyRoad(kPos, static_cast<int>(si), 0.1) && !nearAnyRamp(kPos, 1.35)) {
                        addParkingPayStation(mb, kPos.x, hfn(kPos.x, kPos.z) + kWalkY, kPos.z, std::atan2(-kOut.x, -kOut.z));
                        placedProps.push_back(kPos);
                    }
                } else {
                    const double stallPitch = 3.15;
                    const int nStalls = std::max(1, static_cast<int>(std::floor((usable - 1.5) / stallPitch)));
                    for (int k = 0; k <= nStalls; ++k) {
                        const double ds = parkMarginS + 1.4 + k * stallPitch;
                        const auto a = evalPolylineAtS(curves[seg.splineIdx], s0 + ds);
                        const Vec2 outN = rightPerp(a.t) * static_cast<double>(side);
                        const Vec2 angDir = norm2(outN * 0.78 + a.t * 0.62);
                        const Vec2 p0 = a.p + outN * (hw + 0.08);
                        const Vec2 p1 = p0 + angDir * (parkDepth * 1.18);
                        const Vec2 pSide = rightPerp(angDir) * 0.06;
                        addQuad4Up(mb, "bldg_road_stripe",
                                   {p0.x - pSide.x, hfn(p0.x, p0.z) + 0.013, p0.z - pSide.z},
                                   {p1.x - pSide.x, hfn(p1.x, p1.z) + 0.013, p1.z - pSide.z},
                                   {p1.x + pSide.x, hfn(p1.x, p1.z) + 0.013, p1.z + pSide.z},
                                   {p0.x + pSide.x, hfn(p0.x, p0.z) + 0.013, p0.z + pSide.z});
                        if (k < nStalls) {
                            const Vec2 wc = p0 + a.t * (stallPitch * 0.48) + angDir * (parkDepth * 0.88);
                            const double wy = hfn(wc.x, wc.z) + 0.06;
                            mb.pushTRS({wc.x, wy, wc.z}, {0, std::atan2(angDir.x, angDir.z), 0});
                            mb.addBoxI(k == 0 ? "bldg_parking_blue" : "bldg_concrete_light", 1.55, 0.13, 0.18, 0, 0, 0);
                            mb.pop();
                        }
                    }
                }
            }

            // Strictly upright city props spaced cleanly along the straight sidewalk (never overlapping ramps, drains or each other!)
            if (sp.hasProps && sw >= 1.5 && segLen - exS - exE >= 5.5) {
                int propIdx = 0;
                const double pStart = std::max(4.4, exS + 1.2);
                const double pEnd = segLen - std::max(3.6, exE + 1.2);
                for (double ds = pStart; ds < pEnd; ds += 6.2, ++propIdx) {
                    const auto a = evalPolylineAtS(curves[seg.splineIdx], s0 + ds);
                    const Vec2 outN = rightPerp(a.t) * static_cast<double>(side);
                    // Skip curved parking-bay bulb-out taper transitions so benches/cabinets sit strictly on flat full-width paving!
                    if (activePark && ((ds > parkMarginS - 0.8 && ds < parkMarginS + 2.0) ||
                                       (ds > segLen - parkMarginE - 2.0 && ds < segLen - parkMarginE + 0.8))) continue;
                    const bool inPark = activePark && ds > parkMarginS && ds < segLen - parkMarginE;
                    const double pShift = evalParkOff(ds);
                    const Vec2 pp = a.p + outN * (hw + pShift + kCurbW + std::min(0.68, sw * 0.34));
                    if (isInsideAnyRoad(pp, static_cast<int>(si), 0.32)) continue;
                    if (nearAnyRamp(pp, 1.45) || nearAnyHole(pp, 1.05)) continue;
                    if (std::abs(pp.x) > spec.halfExtent - 2.2 || std::abs(pp.z) > spec.halfExtent - 2.2) continue;
                    bool tooClose = false;
                    for (const Vec2& prev : placedProps) if (len2Sq(pp - prev) < 6.76) { tooClose = true; break; }
                    if (tooClose) continue;
                    const double py = hfn(pp.x, pp.z) + kWalkY;
                    const double yawRoad = std::atan2(-outN.x, -outN.z);
                    const int slot = (propIdx + static_cast<int>(si) * 3 + (side > 0 ? 2 : 0)) % 6;
                    if (slot == 0) {
                        if ((lampCount++ % 2) == 0) {
                            props::addStreetLampHalo(mb, pp.x, py, pp.z, yawRoad, 4.75);
                        } else {
                            addStreetLampCurved(mb, pp.x, py, pp.z, yawRoad, 6.1, 1.75);
                        }
                    } else if ((slot == 1 || !placedBusShelter) && !inPark && spec.emitBusShelter && !placedBusShelter && sw >= 2.0 && segLen >= 9.5) {
                        const Vec2 bp = a.p + outN * (hw + pShift + kCurbW + sw * 0.54);
                        addBusShelter(mb, bp.x, hfn(bp.x, bp.z) + kWalkY, bp.z, yawRoad, spec.busShelterStyle);
                        // Pair a crisp pole-mounted Manchester bus-stop flag ~2.65 m upstream of the shelter!
                        const Vec2 fp = pp + a.t * 2.65;
                        if (!isInsideAnyRoad(fp, static_cast<int>(si), 0.30) && !nearAnyRamp(fp, 1.1)
                            && std::abs(fp.x) < spec.halfExtent - 2.0 && std::abs(fp.z) < spec.halfExtent - 2.0) {
                            props::addBusStopFlagManchester(mb, fp.x, hfn(fp.x, fp.z) + kWalkY, fp.z, yawRoad);
                            placedProps.push_back(fp);
                        }
                        placedBusShelter = true;
                    } else if (slot == 1 && !placedTotem && sw >= 1.9) {
                        props::addWayfindingTotem(mb, pp.x + outN.x * 0.25, py, pp.z + outN.z * 0.25, yawRoad);
                        placedTotem = true;
                    } else if (slot == 2) {
                        addParkBench(mb, pp.x + outN.x * 0.42, py, pp.z + outN.z * 0.42, yawRoad);
                    } else if (slot == 3) {
                        if (!placedArrival) {
                            props::addTransitArrivalPole(mb, pp.x, py, pp.z, yawRoad);
                            placedArrival = true;
                        } else {
                            addFireHydrant(mb, pp.x, py, pp.z, yawRoad);
                        }
                    } else if (slot == 4 && spec.emitTrees && sw >= 2.1) {
                        addStreetTreePit(mb, pp.x + outN.x * 0.35, py, pp.z + outN.z * 0.35, 0.88 + ((propIdx + si) % 3) * 0.08, spec.seed + propIdx * 19 + si * 7);
                    } else {
                        const int sub = (propIdx + static_cast<int>(si) + (side > 0 ? 1 : 0)) % 4;
                        if (sub == 0)      addStreetBikeRack(mb, pp.x + outN.x * 0.42, py, pp.z + outN.z * 0.42, yawRoad, 3);
                        else if (sub == 1) addTrashBin(mb, pp.x, py, pp.z, yawRoad);
                        else if (sub == 2) addUtilityCabinet(mb, pp.x + outN.x * 0.52, py, pp.z + outN.z * 0.52, yawRoad);
                        else               addStreetSignPost(mb, pp.x, py, pp.z, yawRoad, 1);
                    }
                    placedProps.push_back(pp);
                }
            }
        }
    }

    // 7b. Place the actual recessed 3D manholes, catch-basin drain grates & ADA curb ramps INSIDE the boolean-cut holes!
    for (const auto& mh : manholes) {
        addRecessedManhole(mb, mh.p, mh.r, hfn, mh.yOff, 12);
    }
    for (const auto& dr : drains) {
        addRecessedDrainGrate(mb, dr.p, dr.tan, dr.outN, dr.len, dr.wid, dr.curbInlet, hfn, -0.002, kWalkY);
    }
    for (const auto& rm : ramps) {
        addCurbRampADA(mb, rm.curbC, rm.outToRoad, hfn, rm.w, rm.d, rm.roadYOff, rm.walkYOff);
    }

    // 8. Emit real 3D potholes into toggleable `Potholes_Light` and `Potholes_Extra` child nodes!
    // Deterministic permutation of candidate spots so potholes spread nicely across the whole network
    const int totalPots = spec.potholesLight + spec.potholesExtra;
    for (int k = 0; k < totalPots && !potCands.empty(); ++k) {
        const size_t idx = (static_cast<size_t>(k) * 3 + hash3(k, 5, 9, spec.seed)) % potCands.size();
        const auto cand = potCands[idx];
        potCands.erase(potCands.begin() + static_cast<std::ptrdiff_t>(idx));
        const double rx = 0.46 + (hash3(k, 1, 2, spec.seed) % 35) * 0.012;
        const double rz = 0.36 + (hash3(k, 3, 4, spec.seed) % 28) * 0.011;
        const bool wet = spec.wetPuddles && ((k % 3) != 1);
        MeshBuilder& target = (k < spec.potholesLight) ? potLightNode.mesh : potExtraNode.mesh;
        addPothole3D(target, cand.p.x, cand.p.z, rx, rz, cand.yaw + (k % 5) * 0.25, wet, hfn, spec.seed + k * 97);
    }

    // 9. Emit toggleable `RoadSplineViz` overlay (cyan spline ribbons + amber N-way junction hub beacons!)
    if (spec.emitSplineViz) {
        for (size_t i = 0; i < nSp; ++i) {
            const auto& pts = curves[i];
            for (size_t k = 0; k + 1 < pts.size(); k += 2) {
                const size_t kn = std::min(pts.size() - 1, k + 2);
                const Vec3 a{pts[k].p.x, hfn(pts[k].p.x, pts[k].p.z) + 0.65, pts[k].p.z};
                const Vec3 b{pts[kn].p.x, hfn(pts[kn].p.x, pts[kn].p.z) + 0.65, pts[kn].p.z};
                splineVizNode.mesh.addBar4("bldg_spline_cyan", a, b, 0.095, true);
            }
            // Control-point vertical pins
            for (const Vec2& cp : spec.splines[i].ctrl) {
                const double cy = hfn(cp.x, cp.z);
                splineVizNode.mesh.addCylinder("bldg_spline_cyan", 0.22, 0.22, 0.85, 6, cp.x, cy + 0.42, cp.z);
            }
        }
        for (const auto& hub : hubs) {
            if (hub.arms.size() < 2) continue;
            const double hy = hfn(hub.pos.x, hub.pos.z);
            const double r = 0.55 + hub.arms.size() * 0.14;
            splineVizNode.mesh.addCylinder("bldg_spline_hub", r, r * 0.72, 1.45, 8, hub.pos.x, hy + 0.75, hub.pos.z);
        }
    }

    res.root.children.push_back(std::move(potLightNode));
    res.root.children.push_back(std::move(potExtraNode));
    res.root.children.push_back(std::move(splineVizNode));
    return res;
}

// ---------------------------------------------------------------------------
// Stepped Concrete Retaining Wall Helper (for sloped/hillside building terraces)
// ---------------------------------------------------------------------------
inline void addRetainingWall(MeshBuilder& mb, const Vec2& a, const Vec2& b, double topY, const HeightFn& hfn, bool guardrail = true) {
    const Vec2 d = norm2(b - a);
    const Vec2 p = rightPerp(d) * 0.22;
    const double len = len2(b - a);
    const int segs = std::max(1, static_cast<int>(std::ceil(len / 2.5)));
    for (int i = 0; i < segs; ++i) {
        const Vec2 q0 = lerp2(a, b, static_cast<double>(i) / segs);
        const Vec2 q1 = lerp2(a, b, static_cast<double>(i + 1) / segs);
        const double b0 = hfn(q0.x, q0.z) - 0.35;
        const double b1 = hfn(q1.x, q1.z) - 0.35;
        if (topY <= std::min(b0, b1) + 0.25) continue;
        addOrientedPrism(mb, "bldg_concrete_slab",
                         {q0.x - p.x, topY, q0.z - p.z}, {q0.x + p.x, topY, q0.z + p.z},
                         {q1.x + p.x, topY, q1.z + p.z}, {q1.x - p.x, topY, q1.z - p.z}, b0, b1);
        addOrientedPrism(mb, "bldg_curb_light",
                         {q0.x - p.x * 1.25, topY + 0.14, q0.z - p.z * 1.25}, {q0.x + p.x * 1.25, topY + 0.14, q0.z + p.z * 1.25},
                         {q1.x + p.x * 1.25, topY + 0.14, q1.z + p.z * 1.25}, {q1.x - p.x * 1.25, topY + 0.14, q1.z - p.z * 1.25}, topY - 0.02, topY - 0.02);
        if (guardrail) {
            mb.addBar4("bldg_scaffold_galv", {q0.x, topY + 0.14, q0.z}, {q0.x, topY + 1.05, q0.z}, 0.028, true);
            mb.addBar4("bldg_scaffold_galv", {q0.x, topY + 1.02, q0.z}, {q1.x, topY + 1.02, q1.z}, 0.026, true);
            mb.addBar4("bldg_scaffold_galv", {q0.x, topY + 0.62, q0.z}, {q1.x, topY + 0.62, q1.z}, 0.020, true);
        }
    }
}

} // namespace frontier::bldg

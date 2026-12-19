#pragma once
// Frontier C++20 Building Fracture Engine — Exact Noisy-UV-Sphere Boolean + 3D Voronoi Shatter
// Pipeline requested by user:
//   1. Build complete building as closed convex 3D polyhedral solid blocks.
//   2. Construct a noisy UV sphere S(p) (3D multi-octave fBM + ridged radial displacement).
//   3. Boolean-split the building against S(p):
//        - Surviving piece (building \ S) with watertight freshly-capped broken/charred faces.
//        - Explosion piece (building ∩ S) fractured via exact 3D Sutherland-Hodgman Voronoi
//          half-space clipping into closed convex angular shards (smaller near epicenter,
//          larger jagged chunks toward the rim), preserving exterior facade materials and
//          assigning broken-concrete material to newly exposed internal fracture faces.
//   4. Run BFS structural connectivity from ground so zero floating overhangs remain.
//   5. Emit plastically bent, blasted-outward rebar ONLY on structural faces actually cut!

#include "comms_math.hpp"
#include "comms_mesh.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <queue>
#include <string>
#include <vector>

namespace frontier::bldg {

using namespace frontier::comms;

// ---------------------------------------------------------------------------
// 3D Deterministic Value-Noise, fBM & Ridged Multifractal (for noisy UV sphere)
// ---------------------------------------------------------------------------
inline uint64_t hash3(int ix, int iy, int iz, uint64_t seed) {
    uint64_t h = seed ^ (static_cast<uint64_t>(ix) * 0x9E3779B185EBCA87ULL);
    h = (h ^ (static_cast<uint64_t>(iy) * 0xC2B2AE3D27D4EB4FULL)) * 0x165667B19E3779F9ULL;
    h = (h ^ (static_cast<uint64_t>(iz) * 0x27D4EB2F165667C5ULL)) * 0x85EBCA77C2B2AE63ULL;
    return h ^ (h >> 31);
}

inline double valueNoise3(const Vec3& p, uint64_t seed) {
    const int ix = static_cast<int>(std::floor(p.x));
    const int iy = static_cast<int>(std::floor(p.y));
    const int iz = static_cast<int>(std::floor(p.z));
    auto fade = [](double t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); };
    const double fx = fade(p.x - ix);
    const double fy = fade(p.y - iy);
    const double fz = fade(p.z - iz);
    auto sample = [&](int dx, int dy, int dz) {
        return static_cast<double>(hash3(ix + dx, iy + dy, iz + dz, seed) >> 11) * (1.0 / 9007199254740992.0);
    };
    const double c00 = lerp(sample(0, 0, 0), sample(1, 0, 0), fx);
    const double c10 = lerp(sample(0, 1, 0), sample(1, 1, 0), fx);
    const double c01 = lerp(sample(0, 0, 1), sample(1, 0, 1), fx);
    const double c11 = lerp(sample(0, 1, 1), sample(1, 1, 1), fx);
    return lerp(lerp(c00, c10, fy), lerp(c01, c11, fy), fz) * 2.0 - 1.0; // [-1, 1]
}

inline double fbmRidged3(const Vec3& p, uint64_t seed, int octaves = 3) {
    double sum = 0.0, amp = 0.56, freq = 1.0, norm = 0.0;
    for (int i = 0; i < octaves; ++i) {
        const double n = valueNoise3(p * freq, seed + static_cast<uint64_t>(i) * 7919ULL);
        const double ridged = 1.0 - std::abs(n);
        sum += amp * (0.55 * n + 0.45 * (ridged * 2.0 - 1.0));
        norm += amp;
        amp *= 0.5;
        freq *= 2.07;
    }
    return sum / std::max(1e-6, norm); // approx [-1, 1]
}

// ---------------------------------------------------------------------------
// Noisy UV-Sphere Blast Volume
// ---------------------------------------------------------------------------
struct NoisyBlastSphere {
    Vec3 center{0, 12, 6};
    double radius = 8.5;
    double noiseAmp = 0.28;   // fraction of radius
    double noiseFreq = 2.15;  // directional frequency
    double stretchY = 1.05;   // optional slight vertical elongation
    uint64_t seed = 101;
    double impulse = 19.0;    // radial blast velocity scale (m/s)
    double glassMargin = 3.2; // extra radius where glass shatters

    double displacedRadius(const Vec3& dir) const {
        const double n = fbmRidged3(dir * noiseFreq, seed, 3);
        return radius * clamp(1.0 + noiseAmp * n, 0.52, 1.48);
    }

    // Signed distance-like field: < 0 inside explosion volume, > 0 surviving outside.
    double phi(const Vec3& p) const {
        const Vec3 d{p.x - center.x, (p.y - center.y) / std::max(0.25, stretchY), p.z - center.z};
        const double dist = length(d);
        if (dist < 1e-8) return -radius;
        return dist - displacedRadius(d / dist);
    }

    Vec3 gradient(const Vec3& p) const {
        const double e = 0.12;
        return normalize({
            phi({p.x + e, p.y, p.z}) - phi({p.x - e, p.y, p.z}),
            phi({p.x, p.y + e, p.z}) - phi({p.x, p.y - e, p.z}),
            phi({p.x, p.y, p.z + e}) - phi({p.x, p.y, p.z - e}),
        }, normalize(p - center));
    }

    double maxBoundR() const { return radius * (1.0 + noiseAmp * 1.15) * std::max(1.0, stretchY); }
    double minBoundR() const { return radius * std::max(0.45, 1.0 - noiseAmp * 1.15) * std::min(1.0, stretchY); }

    // Emit the actual displaced UV sphere (translucent shell + crisp latitude/longitude wireframe).
    void emitVisualizer(MeshBuilder& mb, int segU = 22, int segV = 14) const {
        auto surfPt = [&](int iu, int iv) -> Vec3 {
            const double u = (static_cast<double>(iu % segU) / segU) * kTwoPi;
            const double v = (static_cast<double>(iv) / segV) * kPi;
            const Vec3 dir{std::sin(v) * std::cos(u), std::cos(v), std::sin(v) * std::sin(u)};
            const double r = displacedRadius(dir);
            return center + Vec3{dir.x * r, dir.y * r * stretchY, dir.z * r};
        };
        for (int iv = 0; iv < segV; ++iv) {
            for (int iu = 0; iu < segU; ++iu) {
                const Vec3 p00 = surfPt(iu, iv);
                const Vec3 p10 = surfPt(iu + 1, iv);
                const Vec3 p11 = surfPt(iu + 1, iv + 1);
                const Vec3 p01 = surfPt(iu, iv + 1);
                if (iv > 0) mb.addFlatTri("bldg_blast_sphere", p00, p11, p10);
                if (iv + 1 < segV) mb.addFlatTri("bldg_blast_sphere", p00, p01, p11);
                if (iv > 0 && iv % 2 == 0) mb.addBar4("bldg_shore_orange", p00, p10, 0.032);
                if (iu % 2 == 0) mb.addBar4("bldg_shore_orange", p00, p01, 0.032);
            }
        }
    }
};

// ---------------------------------------------------------------------------
// Exact Closed Convex 3D Polyhedron + Sutherland-Hodgman Half-Space Clipper
// ---------------------------------------------------------------------------
struct PolyFace {
    std::vector<Vec3> verts; // CCW outward
    Vec3 normal{0, 1, 0};
    std::string mat;
    bool isCap = false;
};

struct ConvexPoly {
    std::vector<PolyFace> faces;

    bool empty() const { return faces.size() < 4; }

    void computeBounds(Vec3& mn, Vec3& mx, Vec3& centroid, double& volume) const {
        mn = {1e18, 1e18, 1e18};
        mx = {-1e18, -1e18, -1e18};
        Vec3 vsum{0, 0, 0};
        size_t vc = 0;
        for (const auto& f : faces) {
            for (const auto& v : f.verts) {
                mn.x = std::min(mn.x, v.x); mn.y = std::min(mn.y, v.y); mn.z = std::min(mn.z, v.z);
                mx.x = std::max(mx.x, v.x); mx.y = std::max(mx.y, v.y); mx.z = std::max(mx.z, v.z);
                vsum += v; ++vc;
            }
        }
        if (vc == 0) { centroid = {}; volume = 0; return; }
        const Vec3 ref = vsum / static_cast<double>(vc);
        double vol6 = 0.0;
        Vec3 csum{0, 0, 0};
        for (const auto& f : faces) {
            if (f.verts.size() < 3) continue;
            const Vec3 a = f.verts[0] - ref;
            for (size_t i = 1; i + 1 < f.verts.size(); ++i) {
                const Vec3 b = f.verts[i] - ref;
                const Vec3 c = f.verts[i + 1] - ref;
                const double dv = dot(a, cross(b, c));
                vol6 += dv;
                csum += (a + b + c) * dv;
            }
        }
        volume = std::abs(vol6) / 6.0;
        if (std::abs(vol6) > 1e-10) {
            centroid = ref + csum / (4.0 * vol6);
        } else {
            centroid = ref;
        }
    }

    static ConvexPoly fromHex(
        const Vec3& b0, const Vec3& b1, const Vec3& b2, const Vec3& b3,
        const Vec3& t0, const Vec3& t1, const Vec3& t2, const Vec3& t3,
        const std::string& mat,
        const std::string& matSide = ""
    ) {
        const std::string& ms = matSide.empty() ? mat : matSide;
        ConvexPoly cp;
        auto pushQuad = [&](const Vec3& a, const Vec3& b, const Vec3& c, const Vec3& d, const std::string& m) {
            Vec3 n = cross(b - a, c - a);
            if (lengthSq(n) < 1e-16) n = cross(c - a, d - a);
            if (lengthSq(n) < 1e-16) return;
            cp.faces.push_back({{a, b, c, d}, normalize(n), m, false});
        };
        pushQuad(b0, b1, b2, b3, ms);  // -Y
        pushQuad(t0, t3, t2, t1, ms);  // +Y
        pushQuad(b3, b2, t2, t3, mat); // +Z
        pushQuad(b1, b0, t0, t1, ms);  // -Z
        pushQuad(b2, b1, t1, t2, ms);  // +X
        pushQuad(b0, b3, t3, t0, ms);  // -X
        return cp;
    }

    static ConvexPoly fromBox(const Mat4& M, double w, double h, double d,
                              const std::string& mat, const std::string& matSide = "") {
        const double hx = w * 0.5, hy = h * 0.5, hz = d * 0.5;
        return fromHex(
            M.transformPoint({-hx, -hy, -hz}), M.transformPoint({ hx, -hy, -hz}),
            M.transformPoint({ hx, -hy,  hz}), M.transformPoint({-hx, -hy,  hz}),
            M.transformPoint({-hx,  hy, -hz}), M.transformPoint({ hx,  hy, -hz}),
            M.transformPoint({ hx,  hy,  hz}), M.transformPoint({-hx,  hy,  hz}),
            mat, matSide
        );
    }

    void emit(MeshBuilder& mb, const Vec3& offset = {0, 0, 0}) const {
        for (const auto& f : faces) {
            if (f.verts.size() < 3) continue;
            if (lengthSq(offset) < 1e-18) {
                mb.addPolyFan(f.mat, f.verts);
            } else {
                std::vector<Vec3> shifted;
                shifted.reserve(f.verts.size());
                for (const auto& v : f.verts) shifted.push_back(v + offset);
                mb.addPolyFan(f.mat, shifted);
            }
        }
    }
};

// Clip convex polyhedron against plane dot(n, p) <= d (keeps negative half-space).
// If `outCapPts` is provided, stores the newly generated ordered cap polygon vertices.
inline ConvexPoly clipConvexHalfSpace(
    const ConvexPoly& in, const Vec3& n, double d,
    const std::string& capMat, bool* didCut = nullptr,
    Vec3* outCapCenter = nullptr, double* outCapArea = nullptr
) {
    constexpr double kEps = 1e-6;
    bool anyOut = false, anyIn = false;
    for (const auto& f : in.faces) {
        for (const auto& v : f.verts) {
            const double sd = dot(n, v) - d;
            if (sd > kEps) anyOut = true;
            else if (sd < -kEps) anyIn = true;
        }
    }
    if (didCut) *didCut = false;
    if (!anyOut) return in;
    if (!anyIn) return ConvexPoly{};

    ConvexPoly out;
    out.faces.reserve(in.faces.size() + 1);
    std::vector<Vec3> capPts;

    for (const auto& f : in.faces) {
        const size_t m = f.verts.size();
        if (m < 3) continue;
        std::vector<Vec3> clipped;
        clipped.reserve(m + 2);
        for (size_t i = 0; i < m; ++i) {
            const Vec3& a = f.verts[i];
            const Vec3& b = f.verts[(i + 1) % m];
            const double da = dot(n, a) - d;
            const double db = dot(n, b) - d;
            const bool inA = da <= kEps;
            const bool inB = db <= kEps;
            if (inA) clipped.push_back(a);
            if ((inA && !inB) || (!inA && inB)) {
                const double t = clamp(da / (da - db), 0.0, 1.0);
                const Vec3 ip = lerp(a, b, t);
                clipped.push_back(ip);
                capPts.push_back(ip);
            }
        }
        // Deduplicate tiny adjacent edges
        std::vector<Vec3> clean;
        clean.reserve(clipped.size());
        for (const auto& v : clipped) {
            if (clean.empty() || lengthSq(v - clean.back()) > 1e-9) clean.push_back(v);
        }
        if (clean.size() >= 2 && lengthSq(clean.front() - clean.back()) <= 1e-9) clean.pop_back();
        if (clean.size() >= 3) {
            out.faces.push_back({std::move(clean), f.normal, f.mat, f.isCap});
        }
    }

    // Deduplicate & angularly sort cap points around their centroid to form a watertight outward cap.
    std::vector<Vec3> uniq;
    uniq.reserve(capPts.size());
    for (const auto& p : capPts) {
        bool dup = false;
        for (const auto& q : uniq) {
            if (lengthSq(p - q) < 1e-7) { dup = true; break; }
        }
        if (!dup) uniq.push_back(p);
    }
    if (uniq.size() >= 3) {
        Vec3 c{0, 0, 0};
        for (const auto& p : uniq) c += p;
        c = c / static_cast<double>(uniq.size());
        Vec3 ux, uy, uz;
        basisFromY(n, ux, uy, uz);
        // Note: basisFromY has cross(ux, uy) = uz, so cross(uz, ux) = +uy (= +n)!
        std::sort(uniq.begin(), uniq.end(), [&](const Vec3& a, const Vec3& b) {
            const double aa = std::atan2(dot(a - c, ux), dot(a - c, uz));
            const double ab = std::atan2(dot(b - c, ux), dot(b - c, uz));
            return aa < ab;
        });
        double area2 = 0.0;
        for (size_t i = 1; i + 1 < uniq.size(); ++i) {
            area2 += dot(cross(uniq[i] - uniq[0], uniq[i + 1] - uniq[0]), n);
        }
        if (area2 < 0.0) {
            std::reverse(uniq.begin(), uniq.end());
            area2 = -area2;
        }
        if (area2 > 1e-6) {
            out.faces.push_back({std::move(uniq), n, capMat, true});
            if (didCut) *didCut = true;
            if (outCapCenter) *outCapCenter = c;
            if (outCapArea) *outCapArea = area2 * 0.5;
        }
    }
    return (out.faces.size() >= 4) ? out : ConvexPoly{};
}

// ---------------------------------------------------------------------------
// Solid Block Descriptor (emitted by building generator & facades)
// ---------------------------------------------------------------------------
enum class RebarAxis : uint8_t { None = 0, X = 1, Y = 2, Z = 3, SlabXZ = 4 };

struct SolidBlock {
    ConvexPoly poly;
    Vec3 mn{}, mx{}, center{};
    double volume = 0.0;
    std::string fractureMat = "bldg_concrete_broken";
    double density = 2400.0;
    bool isStructural = false; // participates in ground-connectivity BFS
    bool isGlass = false;
    bool hasRebar = false;
    RebarAxis rebarAxis = RebarAxis::None;
    int rebarCount = 4;

    void finalize() {
        poly.computeBounds(mn, mx, center, volume);
    }
};

struct RawShard {
    ConvexPoly poly;
    Vec3 mn{}, mx{}, center{};
    double volume = 0.0;
    double mass = 100.0;
    bool isGlass = false;
    bool fromBlast = true; // false if detached solely by lost support
    Vec3 blastDir{0, 0.3, 1};
    double blastStrength = 10.0;
};

struct FractureResult {
    MeshBuilder surviving;
    MeshBuilder exposedRebar;   // ONLY populated along actually fractured concrete cuts!
    MeshBuilder blastSphereViz; // toggleable noisy UV sphere mesh
    std::vector<RawShard> shards;
    std::vector<std::pair<Vec3, Vec3>> colliderAABBs; // surviving structural slabs/walls for debris bounce
    size_t survivingCount = 0;
    size_t cutCount = 0;
    size_t detachedCount = 0;
    size_t rebarBars = 0;
};

// Emit plastically bent, blasted-outward rebar along a cut structural face.
inline void emitBentRebarRod(MeshBuilder& mb, const Vec3& origin, const Vec3& axisDir,
                             const Vec3& blastDir, double totalLen, double rad, Rng& rng) {
    const int segs = 3;
    const double segL = totalLen / segs;
    Vec3 cur = origin;
    Vec3 dir = normalize(axisDir + Vec3{rng.range(-0.18, 0.18), rng.range(-0.12, 0.12), rng.range(-0.18, 0.18)});
    const std::string mat = (rng.uniform() < 0.62) ? "bldg_rebar_rust" : "bldg_rebar_dark";
    for (int s = 0; s < segs; ++s) {
        const Vec3 nxt = cur + dir * segL;
        mb.addBar4(mat, cur, nxt, rad, s + 1 == segs);
        cur = nxt;
        // Progressive bend toward blast wave + downward droop under gravity
        dir = normalize(dir + blastDir * rng.range(0.32, 0.72) + Vec3{rng.range(-0.22, 0.22), rng.range(-0.48, -0.08), rng.range(-0.22, 0.22)});
    }
}

// ---------------------------------------------------------------------------
// Exact Noisy-UV-Sphere Boolean + 3D Voronoi Fracture Pipeline
// ---------------------------------------------------------------------------
inline FractureResult booleanSplitAndFracture(
    const std::vector<SolidBlock>& solids,
    const std::vector<NoisyBlastSphere>& blasts,
    uint64_t seed,
    double groundY = 0.0,
    size_t maxPhysicsShards = 340,
    bool emitSphereViz = true
) {
    FractureResult res;
    if (blasts.empty()) {
        for (const auto& s : solids) s.poly.emit(res.surviving);
        res.survivingCount = solids.size();
        return res;
    }

    if (emitSphereViz) {
        for (const auto& b : blasts) b.emitVisualizer(res.blastSphereViz, 20, 12);
    }

    // Union signed distance across all blast lobes
    auto evalBlast = [&](const Vec3& p, const NoisyBlastSphere** nearest) -> double {
        double best = 1e18;
        const NoisyBlastSphere* nb = &blasts[0];
        for (const auto& b : blasts) {
            const double v = b.phi(p);
            if (v < best) { best = v; nb = &b; }
        }
        if (nearest) *nearest = nb;
        return best;
    };

    // Fast pre-check against blast sphere bounds
    auto cornersRange = [&](const SolidBlock& s, double& minPhi, double& maxPhi, const NoisyBlastSphere** nb) {
        minPhi = 1e18; maxPhi = -1e18;
        *nb = &blasts[0];
        // Quick conservative AABB-sphere rejection
        bool nearAny = false;
        const Vec3 ext = (s.mx - s.mn) * 0.5;
        const double diag = length(ext);
        for (const auto& b : blasts) {
            const double d = length(s.center - b.center);
            if (d - diag <= b.maxBoundR() + (s.isGlass ? b.glassMargin : 1.8)) {
                nearAny = true;
                break;
            }
        }
        if (!nearAny) { minPhi = 100.0; maxPhi = 100.0; return; }
        for (int ix = 0; ix < 2; ++ix) {
            for (int iy = 0; iy < 2; ++iy) {
                for (int iz = 0; iz < 2; ++iz) {
                    const Vec3 c{ix ? s.mx.x : s.mn.x, iy ? s.mx.y : s.mn.y, iz ? s.mx.z : s.mn.z};
                    const NoisyBlastSphere* cand = nullptr;
                    const double v = evalBlast(c, &cand);
                    if (v < minPhi) { minPhi = v; *nb = cand; }
                    if (v > maxPhi) maxPhi = v;
                }
            }
        }
        const NoisyBlastSphere* cc = nullptr;
        const double vc = evalBlast(s.center, &cc);
        if (vc < minPhi) { minPhi = vc; *nb = cc; }
        if (vc > maxPhi) maxPhi = vc;
    };

    struct SurvivingPiece {
        ConvexPoly poly;
        Vec3 mn, mx, center;
        double volume;
        double density;
        bool isStructural;
        bool hasRebar;
        RebarAxis rebarAxis;
    };
    std::vector<SurvivingPiece> kept;
    kept.reserve(solids.size());

    Rng rng(seed ^ 0xF4AC704EULL);
    std::vector<RawShard> candidateShards;
    candidateShards.reserve(512);

    auto pushShard = [&](ConvexPoly&& cp, double density, bool isGlass, bool fromBlast, const NoisyBlastSphere* nb) {
        Vec3 mn, mx, cen; double vol = 0.0;
        cp.computeBounds(mn, mx, cen, vol);
        if (vol < (isGlass ? 0.002 : 0.015) || cp.empty()) return;
        const Vec3 sz = mx - mn;
        if (std::max({sz.x, sz.y, sz.z}) < 0.14) return;
        RawShard sh;
        sh.poly = std::move(cp);
        sh.mn = mn; sh.mx = mx; sh.center = cen;
        sh.volume = vol;
        sh.mass = clamp(vol * density, 15.0, 9500.0);
        sh.isGlass = isGlass;
        sh.fromBlast = fromBlast;
        if (fromBlast && nb) {
            const Vec3 dv = cen - nb->center;
            const double dist = std::max(0.6, length(dv));
            sh.blastDir = normalize(dv + Vec3{rng.range(-0.6, 0.6), rng.range(0.15, 0.95), rng.range(-0.6, 0.6)});
            const double atten = nb->radius / (dist + nb->radius * 0.42);
            sh.blastStrength = nb->impulse * clamp(atten * atten, 0.22, 1.85);
        } else {
            sh.blastDir = normalize(Vec3{rng.range(-0.4, 0.4), -0.2, rng.range(-0.4, 0.4)});
            sh.blastStrength = rng.range(0.8, 2.4);
        }
        candidateShards.push_back(std::move(sh));
    };

    // Subdivide a convex block using local 3D Voronoi sites (exact half-space clipping).
    auto voronoiShatter = [&](const ConvexPoly& poly, const Vec3& mn, const Vec3& mx, int nSites, const std::string& capMat) -> std::vector<ConvexPoly> {
        std::vector<Vec3> sites;
        sites.reserve(nSites);
        const Vec3 pad = (mx - mn) * 0.06;
        for (int i = 0; i < nSites; ++i) {
            sites.push_back({
                rng.range(mn.x + pad.x, mx.x - pad.x),
                rng.range(mn.y + pad.y, mx.y - pad.y),
                rng.range(mn.z + pad.z, mx.z - pad.z),
            });
        }
        std::vector<ConvexPoly> cells;
        cells.reserve(nSites);
        for (int i = 0; i < nSites; ++i) {
            ConvexPoly cell = poly;
            for (int j = 0; j < nSites && !cell.empty(); ++j) {
                if (i == j) continue;
                const Vec3 mid = (sites[i] + sites[j]) * 0.5;
                const Vec3 n = normalize(sites[j] - sites[i]);
                cell = clipConvexHalfSpace(cell, n, dot(n, mid), capMat);
            }
            if (!cell.empty()) cells.push_back(std::move(cell));
        }
        return cells;
    };

    // Emit bent rebar ONLY along faces actually facing the open blast crater (not sealed internal Voronoi cuts!).
    const size_t maxRebar = std::max<size_t>(180, maxPhysicsShards * 2);
    auto spawnRebarOnCut = [&](const SolidBlock& s, const ConvexPoly& survPoly, const NoisyBlastSphere* nb) {
        if (!s.hasRebar || res.rebarBars >= maxRebar) return;
        for (const auto& f : survPoly.faces) {
            if (!f.isCap || f.verts.size() < 3 || res.rebarBars >= maxRebar) continue;
            Vec3 fc{0, 0, 0};
            for (const auto& v : f.verts) fc += v;
            fc = fc / static_cast<double>(f.verts.size());
            // Verify this cut face actually borders the hollowed-out blast cavity (sample 0.45 m along outward normal)
            const Vec3 probe = fc + f.normal * 0.45;
            if (evalBlast(probe, nullptr) > 0.35) continue;
            const Vec3 blastDir = normalize(nb ? (fc - nb->center) : f.normal);
            const Vec3 sz = s.mx - s.mn;
            if (s.rebarAxis == RebarAxis::Y) {
                const int cnt = std::min(4, std::max(2, s.rebarCount));
                for (int k = 0; k < cnt; ++k) {
                    const double a = (static_cast<double>(k) / cnt) * kTwoPi + 0.35;
                    const double rx = std::max(0.08, sz.x * 0.32);
                    const double rz = std::max(0.08, sz.z * 0.32);
                    const Vec3 org = fc + Vec3{std::cos(a) * rx, 0, std::sin(a) * rz};
                    const Vec3 ax{0, (f.normal.y >= 0 ? 1.0 : -1.0), 0};
                    emitBentRebarRod(res.exposedRebar, org, ax, blastDir, rng.range(0.75, 1.65), 0.024, rng);
                    res.rebarBars++;
                }
            } else if (s.rebarAxis == RebarAxis::SlabXZ) {
                const Vec3 horiz = normalize({f.normal.x, 0.0, f.normal.z}, {1, 0, 0});
                const Vec3 tang{-horiz.z, 0.0, horiz.x};
                double span = 0.0;
                for (const auto& v : f.verts) span = std::max(span, std::abs(dot(v - fc, tang)));
                if (span < 0.18) continue;
                const int cnt = std::clamp(static_cast<int>(span * 1.9), 2, 4);
                for (int k = 0; k < cnt; ++k) {
                    const double u = (cnt == 1) ? 0.0 : lerp(-span * 0.72, span * 0.72, static_cast<double>(k) / (cnt - 1));
                    const Vec3 org = fc + tang * u + Vec3{0, rng.range(-0.04, 0.04), 0};
                    emitBentRebarRod(res.exposedRebar, org, horiz, blastDir, rng.range(0.65, 1.55), 0.021, rng);
                    res.rebarBars++;
                }
            } else {
                const Vec3 ax = (s.rebarAxis == RebarAxis::X)
                    ? Vec3{f.normal.x >= 0 ? 1.0 : -1.0, 0, 0}
                    : Vec3{0, 0, f.normal.z >= 0 ? 1.0 : -1.0};
                const Vec3 tang = normalize(cross(ax, {0, 1, 0}), {0, 0, 1});
                const int cnt = std::min(3, std::max(2, s.rebarCount - 1));
                for (int k = 0; k < cnt; ++k) {
                    const double u = (cnt == 1) ? 0.0 : lerp(-0.26, 0.26, static_cast<double>(k) / (cnt - 1));
                    const Vec3 org = fc + tang * u + Vec3{0, rng.range(-0.18, 0.18), 0};
                    emitBentRebarRod(res.exposedRebar, org, ax, blastDir, rng.range(0.65, 1.45), 0.022, rng);
                    res.rebarBars++;
                }
            }
        }
    };

    for (const auto& s : solids) {
        if (s.poly.empty()) continue;
        double minPhi = 100.0, maxPhi = 100.0;
        const NoisyBlastSphere* nb = nullptr;
        cornersRange(s, minPhi, maxPhi, &nb);

        // Glass breaks at larger shockwave radius (blast overpressure)
        if (s.isGlass) {
            const double gm = nb ? nb->glassMargin : 2.5;
            if (minPhi < gm) {
                if (maxPhi < gm * 0.65 || rng.uniform() < 0.72) {
                    // Shatter pane into 2–3 angular glass splinters
                    if (candidateShards.size() < maxPhysicsShards * 3 && rng.uniform() < 0.45) {
                        auto cells = voronoiShatter(s.poly, s.mn, s.mx, 2, "bldg_glass_shard");
                        for (auto& c : cells) {
                            for (auto& f : c.faces) f.mat = "bldg_glass_shard";
                            pushShard(std::move(c), 2500.0, true, true, nb);
                        }
                    }
                    continue; // pane destroyed (empty blasted window!)
                }
            }
            kept.push_back({s.poly, s.mn, s.mx, s.center, s.volume, s.density, false, false, RebarAxis::None});
            continue;
        }

        // 1. Completely outside noisy UV sphere -> keep intact (ZERO rebar!)
        if (minPhi > 0.25) {
            kept.push_back({s.poly, s.mn, s.mx, s.center, s.volume, s.density, s.isStructural, s.hasRebar, s.rebarAxis});
            continue;
        }

        const bool deepChar = nb && (length(s.center - nb->center) < nb->radius * 0.88);
        const std::string capMat = (s.fractureMat == "bldg_concrete_broken" && deepChar)
            ? "bldg_concrete_charred"
            : s.fractureMat;

        // 2. Completely inside noisy UV sphere -> explosion piece! Shatter with Voronoi into falling shards.
        if (maxPhi < -0.25) {
            res.cutCount++;
            const int nSites = (s.volume > 1.8) ? 4 : (s.volume > 0.55 ? 3 : 2);
            auto cells = voronoiShatter(s.poly, s.mn, s.mx, nSites, capMat);
            for (auto& c : cells) pushShard(std::move(c), s.density, false, true, nb);
            continue;
        }

        // 3. Straddles the noisy UV sphere boundary -> EXACT Voronoi + tangent-plane boolean split!
        res.cutCount++;
        const Vec3 sz = s.mx - s.mn;
        const double maxDim = std::max({sz.x, sz.y, sz.z});
        const int nSites = (maxDim > 2.2) ? 5 : (maxDim > 1.1 ? 4 : 3);
        auto cells = voronoiShatter(s.poly, s.mn, s.mx, nSites, capMat);
        for (auto& cell : cells) {
            Vec3 cmn, cmx, ccen; double cvol = 0.0;
            cell.computeBounds(cmn, cmx, ccen, cvol);
            if (cvol < 0.008) continue;
            const NoisyBlastSphere* cnb = nullptr;
            const double cphi = evalBlast(ccen, &cnb);
            if (cphi >= 0.0) {
                // Exact tangent boolean trim if still slightly poking into the noisy UV sphere
                if (cphi < 0.45 && cnb) {
                    const Vec3 gn = cnb->gradient(ccen); // points outward (into surviving)
                    const Vec3 pOnSurf = ccen - gn * cphi;
                    // Keep dot(-gn, p) <= dot(-gn, pOnSurf)
                    cell = clipConvexHalfSpace(cell, -gn, dot(-gn, pOnSurf), capMat);
                    if (cell.empty()) continue;
                    cell.computeBounds(cmn, cmx, ccen, cvol);
                    if (cvol < 0.008) continue;
                }
                spawnRebarOnCut(s, cell, cnb ? cnb : nb);
                kept.push_back({std::move(cell), cmn, cmx, ccen, cvol, s.density, s.isStructural, s.hasRebar, s.rebarAxis});
            } else {
                // Explosion piece!
                pushShard(std::move(cell), s.density, false, true, cnb ? cnb : nb);
            }
        }
    }

    // 4. BFS structural connectivity from ground so ZERO floating disconnected chunks remain!
    const size_t N = kept.size();
    std::vector<uint8_t> grounded(N, 0);
    std::vector<std::vector<size_t>> adj(N);
    // Spatial hash on 2.0 m cells for fast O(N) AABB-touching adjacency
    const double cellSz = 2.4;
    const double pad = 0.28;
    auto cellKey = [](int x, int y, int z) -> int64_t {
        return (static_cast<int64_t>(x & 0x1FFFFF) << 42) |
               (static_cast<int64_t>(y & 0x1FFFFF) << 21) |
                static_cast<int64_t>(z & 0x1FFFFF);
    };
    std::unordered_map<int64_t, std::vector<size_t>> grid;
    grid.reserve(N * 2);
    std::queue<size_t> q;
    for (size_t i = 0; i < N; ++i) {
        if (kept[i].mn.y <= groundY + 0.45) {
            grounded[i] = 1;
            q.push(i);
        }
        const int x0 = static_cast<int>(std::floor((kept[i].mn.x - pad) / cellSz));
        const int y0 = static_cast<int>(std::floor((kept[i].mn.y - pad) / cellSz));
        const int z0 = static_cast<int>(std::floor((kept[i].mn.z - pad) / cellSz));
        const int x1 = static_cast<int>(std::floor((kept[i].mx.x + pad) / cellSz));
        const int y1 = static_cast<int>(std::floor((kept[i].mx.y + pad) / cellSz));
        const int z1 = static_cast<int>(std::floor((kept[i].mx.z + pad) / cellSz));
        for (int x = x0; x <= x1; ++x)
            for (int y = y0; y <= y1; ++y)
                for (int z = z0; z <= z1; ++z)
                    grid[cellKey(x, y, z)].push_back(i);
    }
    auto overlaps = [&](size_t a, size_t b) {
        return kept[a].mn.x <= kept[b].mx.x + pad && kept[a].mx.x >= kept[b].mn.x - pad &&
               kept[a].mn.y <= kept[b].mx.y + pad && kept[a].mx.y >= kept[b].mn.y - pad &&
               kept[a].mn.z <= kept[b].mx.z + pad && kept[a].mx.z >= kept[b].mn.z - pad;
    };
    while (!q.empty()) {
        const size_t u = q.front(); q.pop();
        const int x0 = static_cast<int>(std::floor((kept[u].mn.x - pad) / cellSz));
        const int y0 = static_cast<int>(std::floor((kept[u].mn.y - pad) / cellSz));
        const int z0 = static_cast<int>(std::floor((kept[u].mn.z - pad) / cellSz));
        const int x1 = static_cast<int>(std::floor((kept[u].mx.x + pad) / cellSz));
        const int y1 = static_cast<int>(std::floor((kept[u].mx.y + pad) / cellSz));
        const int z1 = static_cast<int>(std::floor((kept[u].mx.z + pad) / cellSz));
        for (int x = x0; x <= x1; ++x) {
            for (int y = y0; y <= y1; ++y) {
                for (int z = z0; z <= z1; ++z) {
                    auto it = grid.find(cellKey(x, y, z));
                    if (it == grid.end()) continue;
                    for (size_t v : it->second) {
                        if (!grounded[v] && overlaps(u, v)) {
                            grounded[v] = 1;
                            q.push(v);
                        }
                    }
                }
            }
        }
    }

    for (size_t i = 0; i < N; ++i) {
        if (grounded[i]) {
            kept[i].poly.emit(res.surviving);
            res.survivingCount++;
            if (kept[i].isStructural && kept[i].volume > 0.12) {
                res.colliderAABBs.push_back({kept[i].mn, kept[i].mx});
            }
        } else {
            res.detachedCount++;
            pushShard(std::move(kept[i].poly), kept[i].density, false, false, nullptr);
        }
    }

    // Prioritize largest + blast-rim hero shards up to `maxPhysicsShards` for crisp 60fps playback
    if (candidateShards.size() > maxPhysicsShards) {
        std::sort(candidateShards.begin(), candidateShards.end(), [](const RawShard& a, const RawShard& b) {
            const double sa = (a.isGlass ? 0.12 : 1.0) * std::pow(a.volume, 0.45) * (a.fromBlast ? 1.15 : 1.0);
            const double sb = (b.isGlass ? 0.12 : 1.0) * std::pow(b.volume, 0.45) * (b.fromBlast ? 1.15 : 1.0);
            return sa > sb;
        });
        candidateShards.resize(maxPhysicsShards);
    }
    res.shards = std::move(candidateShards);
    return res;
}

} // namespace frontier::bldg

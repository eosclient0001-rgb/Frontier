#pragma once
// ============================================================================
// Frontier Shack Engine v20 — Standalone C++20 XPBD / Verlet Cloth & Plastic
// Tarp Physics Simulator (zero Blender dependency, pure deterministic math!)
//
// Features:
//  - Anisotropic structural, shear & bending distance constraints (tuned for
//    thin glossy polyethylene tarps w/ crisp diagonal tension creases as well
//    as softer draped woven cloth & laundry garments).
//  - 3D collision resolution against ground plane, capsules (timber poles,
//    ridge beams, rafters, awning rails), spheres (peak caps, weighting tires,
//    stones), and oriented boxes (slanted roofs, shack walls, leaning boards).
//  - Edge-gather pleating (drawstring pin compression), catenary swag drapes,
//    unpinned full-gravity over-frame tent draping, frayed torn bottom hems,
//    aerodynamic cross-wind + turbulence, and post-settle micro-crinkle.
//  - Area-weighted smooth vertex normals emitted directly into MeshBuilder so
//    every plastic fold catches continuous satin-specular PBR shading.
// ============================================================================

#include "comms_mesh.hpp"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>

namespace frontier::shack {

using frontier::comms::MeshBuilder;
using frontier::comms::Vec3;
using frontier::comms::Mat4;
using frontier::comms::kPi;
using frontier::comms::kTwoPi;
using frontier::comms::dot;
using frontier::comms::cross;
using frontier::comms::length;
using frontier::comms::lengthSq;
using frontier::comms::normalize;

struct Rng {
    uint64_t s;
    explicit Rng(uint64_t seed = 1337ULL) : s(seed ? seed : 0x9E3779B97F4A7C15ULL) {}
    uint64_t nextU64() {
        uint64_t x = s;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        return (s = x);
    }
    double uniform(double lo = 0.0, double hi = 1.0) {
        const double u = static_cast<double>(nextU64() >> 11) * (1.0 / 9007199254740992.0);
        return lo + (hi - lo) * u;
    }
    int range(int lo, int hiInclusive) {
        if (hiInclusive <= lo) return lo;
        return lo + static_cast<int>(nextU64() % static_cast<uint64_t>(hiInclusive - lo + 1));
    }
    template <size_t N>
    const char* pick(const char* const (&arr)[N]) {
        return arr[nextU64() % N];
    }
};

struct CapsuleCol { Vec3 a, b; double r; };
struct SphereCol  { Vec3 c; double r; };
struct BoxCol {
    Vec3 c;
    Vec3 ax, ay, az; // orthonormal basis
    Vec3 he;         // half extents along ax, ay, az
};

struct ClothWorld {
    double groundY = 0.015;
    std::vector<CapsuleCol> capsules;
    std::vector<SphereCol>  spheres;
    std::vector<BoxCol>     boxes;

    void addCapsule(Vec3 a, Vec3 b, double r) { capsules.push_back({a, b, r}); }
    void addSphere(Vec3 c, double r) { spheres.push_back({c, r}); }
    void addAABB(double x0, double x1, double y0, double y1, double z0, double z1, double pad = 0.03) {
        boxes.push_back({
            {0.5 * (x0 + x1), 0.5 * (y0 + y1), 0.5 * (z0 + z1)},
            {1, 0, 0}, {0, 1, 0}, {0, 0, 1},
            {0.5 * std::abs(x1 - x0) + pad, 0.5 * std::abs(y1 - y0) + pad, 0.5 * std::abs(z1 - z0) + pad}
        });
    }
    void addOBB(Vec3 center, Vec3 ax, Vec3 ay, Vec3 az, Vec3 halfExt) {
        boxes.push_back({center, normalize(ax), normalize(ay), normalize(az), halfExt});
    }

    // Push a particle p outside every collider (with extra thickness margin) and return true if hit
    bool resolve(Vec3& p, double margin = 0.028) const {
        bool hit = false;
        // 1. Spheres
        for (const auto& sp : spheres) {
            const Vec3 d = p - sp.c;
            const double rr = sp.r + margin;
            const double l2 = lengthSq(d);
            if (l2 < rr * rr) {
                const double l = std::sqrt(std::max(1e-12, l2));
                p = sp.c + ((l > 1e-6) ? (d * (rr / l)) : Vec3{0, rr, 0});
                hit = true;
            }
        }
        // 2. Capsules (poles, ridge beams, rafters)
        for (const auto& cap : capsules) {
            const Vec3 ab = cap.b - cap.a;
            const double ab2 = std::max(1e-12, lengthSq(ab));
            const double t = std::max(0.0, std::min(1.0, dot(p - cap.a, ab) / ab2));
            const Vec3 q = cap.a + ab * t;
            const Vec3 d = p - q;
            const double rr = cap.r + margin;
            const double l2 = lengthSq(d);
            if (l2 < rr * rr) {
                const double l = std::sqrt(std::max(1e-12, l2));
                p = q + ((l > 1e-6) ? (d * (rr / l)) : Vec3{0, rr, 0});
                hit = true;
            }
        }
        // 3. Oriented boxes (walls, pitched roofs, crates)
        for (const auto& b : boxes) {
            const Vec3 rel = p - b.c;
            const double lx = dot(rel, b.ax), ly = dot(rel, b.ay), lz = dot(rel, b.az);
            const double hx = b.he.x + margin, hy = b.he.y + margin, hz = b.he.z + margin;
            if (std::abs(lx) < hx && std::abs(ly) < hy && std::abs(lz) < hz) {
                const double dx = hx - std::abs(lx);
                const double dy = hy - std::abs(ly);
                const double dz = hz - std::abs(lz);
                if (dy <= dx && dy <= dz)      p = p + b.ay * ((ly >= 0 ? 1.0 : -1.0) * dy);
                else if (dx <= dy && dx <= dz) p = p + b.ax * ((lx >= 0 ? 1.0 : -1.0) * dx);
                else                           p = p + b.az * ((lz >= 0 ? 1.0 : -1.0) * dz);
                hit = true;
            }
        }
        // 4. Ground plane (puddles smoothly on dirt!)
        if (p.y < groundY + margin * 0.65) {
            p.y = groundY + margin * 0.65;
            hit = true;
        }
        return hit;
    }
};

struct ClothConstraint {
    int i, j;
    double rest;
    double stiff; // 0..1 PBD compliance weight
};

struct ClothPatch {
    int nu = 0, nv = 0; // columns (u), rows (v)
    std::vector<Vec3> pos, prev;
    std::vector<double> invM;
    std::vector<uint8_t> skipCell; // (nu-1)*(nv-1) optional cutout mask (e.g. T-shirt silhouette / torn hem)
    std::vector<ClothConstraint> cons;

    int idx(int u, int v) const { return v * nu + u; }

    void initGrid(int nu_, int nv_, Vec3 p00, Vec3 p10, Vec3 p01, Vec3 p11,
                  double kStruct = 0.96, double kShear = 0.36, double kBend = 0.14) {
        nu = nu_; nv = nv_;
        const int n = nu * nv;
        pos.resize(n); prev.resize(n); invM.assign(n, 1.0);
        skipCell.assign(static_cast<size_t>((nu - 1) * (nv - 1)), 0);
        cons.clear();
        for (int v = 0; v < nv; ++v) {
            const double tv = static_cast<double>(v) / (nv - 1);
            const Vec3 a = p00 * (1.0 - tv) + p01 * tv;
            const Vec3 b = p10 * (1.0 - tv) + p11 * tv;
            for (int u = 0; u < nu; ++u) {
                const double tu = static_cast<double>(u) / (nu - 1);
                pos[idx(u, v)] = prev[idx(u, v)] = a * (1.0 - tu) + b * tu;
            }
        }
        auto addC = [&](int a, int b, double k) {
            const double d = length(pos[a] - pos[b]);
            if (d > 1e-6) cons.push_back({a, b, d, k});
        };
        for (int v = 0; v < nv; ++v) {
            for (int u = 0; u < nu; ++u) {
                const int a = idx(u, v);
                if (u + 1 < nu) addC(a, idx(u + 1, v), kStruct);
                if (v + 1 < nv) addC(a, idx(u, v + 1), kStruct);
                if (u + 1 < nu && v + 1 < nv) {
                    addC(a, idx(u + 1, v + 1), kShear);
                    addC(idx(u + 1, v), idx(u, v + 1), kShear);
                }
                if (u + 2 < nu) addC(a, idx(u + 2, v), kBend);
                if (v + 2 < nv) addC(a, idx(u, v + 2), kBend);
            }
        }
    }

    void pin(int u, int v) {
        if (u >= 0 && u < nu && v >= 0 && v < nv) invM[idx(u, v)] = 0.0;
    }

    void pinTo(int u, int v, Vec3 target) {
        if (u >= 0 && u < nu && v >= 0 && v < nv) {
            const int k = idx(u, v);
            pos[k] = prev[k] = target;
            invM[k] = 0.0;
        }
    }

    // Gather a whole row (e.g. top edge v=0) inward around its midpoint to create deep accordion pleats!
    void pinRowGathered(int v, Vec3 a, Vec3 b, double gatherFrac = 0.80, double sagMid = 0.08, int stride = 1) {
        const Vec3 mid = (a + b) * 0.5;
        const Vec3 aG = mid + (a - mid) * gatherFrac;
        const Vec3 bG = mid + (b - mid) * gatherFrac;
        for (int u = 0; u < nu; u += stride) {
            const double t = static_cast<double>(u) / (nu - 1);
            Vec3 q = aG * (1.0 - t) + bG * t;
            q.y -= sagMid * 4.0 * t * (1.0 - t);
            pinTo(u, v, q);
        }
        pinTo(nu - 1, v, bG);
    }

    void perturb(double amp, uint64_t seed) {
        Rng rng(seed);
        for (int i = 0; i < nu * nv; ++i) {
            if (invM[i] == 0.0) continue;
            const Vec3 j{rng.uniform(-amp, amp), rng.uniform(-amp, amp), rng.uniform(-amp, amp)};
            pos[i] = pos[i] + j;
            prev[i] = pos[i];
        }
    }

    void simulate(const ClothWorld& world, Vec3 wind = {1.2, 0.0, 0.6},
                  int steps = 65, int subIters = 5, double dt = 1.0 / 60.0,
                  double damping = 0.968, double margin = 0.028, double gravity = -9.81) {
        const double dt2 = dt * dt;
        const int n = nu * nv;
        for (int s = 0; s < steps; ++s) {
            const double tm = s * dt;
            const double gust = 0.72 + 0.28 * std::sin(tm * 3.1 + 0.4);
            for (int i = 0; i < n; ++i) {
                if (invM[i] == 0.0) continue;
                const Vec3 cur = pos[i];
                const Vec3 vel = (cur - prev[i]) * damping;
                prev[i] = cur;
                // Gentle aerodynamic turbulence breaks symmetry into organic diagonal pleats
                const double turb = std::sin(cur.x * 2.7 + tm * 2.1) * std::cos(cur.z * 2.4 - tm * 1.6);
                const Vec3 acc{
                    wind.x * gust + turb * 1.15,
                    gravity + wind.y * gust + std::sin(cur.x * 3.3 + cur.y * 2.9) * 0.45,
                    wind.z * gust + std::cos(cur.x * 2.1 + cur.z * 2.8) * 1.05
                };
                pos[i] = cur + vel + acc * dt2;
            }
            for (int it = 0; it < subIters; ++it) {
                for (const auto& c : cons) {
                    const double w1 = invM[c.i], w2 = invM[c.j];
                    const double ws = w1 + w2;
                    if (ws <= 0.0) continue;
                    const Vec3 d = pos[c.j] - pos[c.i];
                    const double l = std::sqrt(std::max(1e-12, lengthSq(d)));
                    const double diff = ((l - c.rest) / l) * c.stiff / ws;
                    const Vec3 corr = d * diff;
                    if (w1 > 0.0) pos[c.i] = pos[c.i] + corr * w1;
                    if (w2 > 0.0) pos[c.j] = pos[c.j] - corr * w2;
                }
                for (int i = 0; i < n; ++i) {
                    if (invM[i] == 0.0) continue;
                    const Vec3 before = pos[i];
                    if (world.resolve(pos[i], margin)) {
                        // High surface friction against rough timber/roofs prevents sliding off!
                        prev[i] = pos[i] - (before - prev[i]) * 0.25;
                    }
                }
            }
        }
    }

    // Add fine polyethylene micro-crinkle ripples along the settled surface normal
    void applyCrinkle(double amp, double freq, uint64_t seed) {
        if (amp <= 1e-6) return;
        const int n = nu * nv;
        std::vector<Vec3> nrm(n, {0, 0, 0});
        for (int v = 0; v < nv - 1; ++v) {
            for (int u = 0; u < nu - 1; ++u) {
                const int a = idx(u, v), b = idx(u + 1, v), c = idx(u + 1, v + 1), d = idx(u, v + 1);
                const Vec3 f1 = cross(pos[b] - pos[a], pos[c] - pos[a]);
                const Vec3 f2 = cross(pos[c] - pos[a], pos[d] - pos[a]);
                nrm[a] += f1 + f2; nrm[b] += f1; nrm[c] += f1 + f2; nrm[d] += f2;
            }
        }
        const double ph = static_cast<double>(seed % 997) * 0.037;
        for (int v = 0; v < nv; ++v) {
            for (int u = 0; u < nu; ++u) {
                const int i = idx(u, v);
                if (invM[i] == 0.0) continue;
                const double l = length(nrm[i]);
                if (l < 1e-9) continue;
                const Vec3 nn = nrm[i] * (1.0 / l);
                const Vec3 p = pos[i];
                const double wave = std::sin(p.x * freq + p.y * freq * 0.8 + ph)
                                  * std::cos(p.z * freq * 1.1 - p.y * freq * 0.7 + ph * 1.7)
                                  + 0.45 * std::sin((p.x - p.z) * freq * 1.9 + ph * 0.6);
                pos[i] = p + nn * (wave * amp);
            }
        }
    }

    // Fray the bottom row(s) of a tarp for authentic weathered torn-plastic fringe (Ref 1!)
    void frayBottomHem(int rows, uint64_t seed) {
        Rng rng(seed);
        for (int u = 0; u < nu - 1; ++u) {
            const int cut = rng.range(0, rows);
            for (int k = 0; k < cut; ++k) {
                const int v = nv - 2 - k;
                if (v >= 0) skipCell[static_cast<size_t>(v * (nu - 1) + u)] = 1;
            }
        }
    }

    // Emit indexed smooth-normal triangles directly into MeshBuilder's material bucket
    void emitTo(MeshBuilder& mb, const std::string& mat) const {
        const int n = nu * nv;
        std::vector<Vec3> nrm(n, {0, 0, 0});
        for (int v = 0; v < nv - 1; ++v) {
            for (int u = 0; u < nu - 1; ++u) {
                if (skipCell[static_cast<size_t>(v * (nu - 1) + u)]) continue;
                const int a = idx(u, v), b = idx(u + 1, v), c = idx(u + 1, v + 1), d = idx(u, v + 1);
                const Vec3 f1 = cross(pos[b] - pos[a], pos[c] - pos[a]);
                const Vec3 f2 = cross(pos[c] - pos[a], pos[d] - pos[a]);
                nrm[a] += f1 + f2; nrm[b] += f1; nrm[c] += f1 + f2; nrm[d] += f2;
            }
        }
        const Mat4& M = mb.top();
        auto& bk = mb.bucket(mat);
        const uint32_t base = static_cast<uint32_t>(bk.positions.size() / 3);
        const Vec3 origin = M.transformPoint({0, 0, 0});
        for (int i = 0; i < n; ++i) {
            const Vec3 wp = M.transformPoint(pos[i]);
            const Vec3 ln = (lengthSq(nrm[i]) > 1e-12) ? normalize(nrm[i]) : Vec3{0, 1, 0};
            const Vec3 wn = normalize(M.transformPoint(ln) - origin);
            bk.pushVertex(wp, wn);
        }
        for (int v = 0; v < nv - 1; ++v) {
            for (int u = 0; u < nu - 1; ++u) {
                if (skipCell[static_cast<size_t>(v * (nu - 1) + u)]) continue;
                const uint32_t a = base + static_cast<uint32_t>(idx(u, v));
                const uint32_t b = base + static_cast<uint32_t>(idx(u + 1, v));
                const uint32_t c = base + static_cast<uint32_t>(idx(u + 1, v + 1));
                const uint32_t d = base + static_cast<uint32_t>(idx(u, v + 1));
                bk.indices.push_back(a); bk.indices.push_back(b); bk.indices.push_back(c);
                bk.indices.push_back(a); bk.indices.push_back(c); bk.indices.push_back(d);
            }
        }
    }
};

// Convenience: XPBD-simulated hanging T-shirt or rag pinned along top shoulder edge between `a` and `b`
inline void addSimClothesItem(MeshBuilder& mb, const std::string& mat,
                              Vec3 a, Vec3 b, double dropH, bool isShirt,
                              Vec3 wind, uint64_t seed) {
    ClothWorld w;
    w.groundY = -10.0;
    ClothPatch cp;
    const int nu = isShirt ? 7 : 6;
    const int nv = 7;
    const Vec3 aB{a.x, a.y - dropH, a.z};
    const Vec3 bB{b.x, b.y - dropH, b.z};
    cp.initGrid(nu, nv, a, b, aB, bB, 0.94, 0.34, 0.14);
    if (isShirt) {
        // Carve out lower left & right armpit cells for unmistakable T-shirt silhouette!
        for (int v = 2; v < nv - 1; ++v) {
            cp.skipCell[static_cast<size_t>(v * (nu - 1) + 0)] = 1;
            cp.skipCell[static_cast<size_t>(v * (nu - 1) + (nu - 2))] = 1;
        }
        cp.pin(1, 0); cp.pin(nu - 2, 0);
    } else {
        cp.pin(0, 0); cp.pin(nu - 1, 0);
        if (seed % 2 == 0) cp.pin(nu / 2, 0);
    }
    cp.perturb(0.014, seed);
    cp.simulate(w, wind, 40, 4, 1.0 / 60.0, 0.96, 0.01);
    cp.applyCrinkle(0.006, 14.0, seed + 7);
    cp.emitTo(mb, mat);
}

} // namespace frontier::shack

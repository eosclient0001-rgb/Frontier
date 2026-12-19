#pragma once
// Frontier C++20 Rigid-Body Fracture & Collapse Physics Engine
// Simulates fractured Voronoi building shards under radial blast impulse, gravity,
// surviving-floor-slab AABB collisions, dynamic 2D rubble heightfield accumulation,
// and chunk-to-chunk impulse resolution with Coulomb friction & sleeping.
// Exports both:
//   1. `SettledDebris` baked directly into the standalone `.glb` (for UE/Unity/Godot/Blender).
//   2. Compact binary `*.fracture.bin` (local per-shard meshes + quantized keyframes at 60fps
//      playback quality so WebGL can detonate, scrub, rewind, and play in slow-motion!).

#include "bldg_fracture.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <map>
#include <string>
#include <unordered_map>
#include <vector>

namespace frontier::bldg {

struct Quat {
    double x = 0, y = 0, z = 0, w = 1;
    void normalize() {
        const double l = std::sqrt(x * x + y * y + z * z + w * w);
        if (l < 1e-12) { x = y = z = 0; w = 1; return; }
        x /= l; y /= l; z /= l; w /= l;
    }
    Vec3 rotate(const Vec3& v) const {
        const Vec3 u{x, y, z};
        const Vec3 t = 2.0 * cross(u, v);
        return v + w * t + cross(u, t);
    }
    static Quat integrate(const Quat& q, const Vec3& omega, double dt) {
        const double hx = omega.x * 0.5 * dt;
        const double hy = omega.y * 0.5 * dt;
        const double hz = omega.z * 0.5 * dt;
        Quat r{
            q.x + ( q.w * hx + q.y * hz - q.z * hy),
            q.y + ( q.w * hy + q.z * hx - q.x * hz),
            q.z + ( q.w * hz + q.x * hy - q.y * hx),
            q.w + (-q.x * hx - q.y * hy - q.z * hz),
        };
        r.normalize();
        return r;
    }
};

struct RigidShard {
    ConvexPoly localPoly; // centered at origin (centroid subtracted)
    Vec3 pos0{};
    Vec3 pos{};
    Vec3 vel{};
    Quat quat{};
    Vec3 angVel{};
    Vec3 halfExt{};
    double boundR = 0.25;
    double mass = 100.0;
    double invMass = 0.01;
    bool isGlass = false;
    bool sleeping = false;
    int sleepFrames = 0;
};

struct FractureKeyPose {
    float px, py, pz;
    float qx, qy, qz, qw;
};

struct FractureSimulation {
    std::vector<RigidShard> shards;
    std::vector<float> keyTimes;
    // frames[frameIdx * shardCount + shardIdx]
    std::vector<FractureKeyPose> frames;

    // Bake all settled shards into a MeshBuilder for standalone GLB export.
    void bakeSettled(MeshBuilder& out) const {
        for (const auto& s : shards) {
            for (const auto& f : s.localPoly.faces) {
                if (f.verts.size() < 3) continue;
                std::vector<Vec3> wp;
                wp.reserve(f.verts.size());
                for (const auto& v : f.verts) wp.push_back(s.pos + s.quat.rotate(v));
                out.addPolyFan(f.mat, wp);
            }
        }
    }

    // Also scatter realistic fine talus rubble mound mounds under dense settled shard clusters.
    void bakeRubbleTalus(MeshBuilder& out, double groundY, uint64_t seed) const {
        if (shards.empty()) return;
        Rng rng(seed ^ 0xA0BB1E5ULL);
        // Group settled shard footprint counts on a 1.8 m grid
        const double cs = 1.8;
        std::map<std::pair<int, int>, double> pile;
        for (const auto& s : shards) {
            if (s.isGlass || s.pos.y > groundY + 4.5) continue;
            const int gx = static_cast<int>(std::floor(s.pos.x / cs));
            const int gz = static_cast<int>(std::floor(s.pos.z / cs));
            const double w = clamp(s.boundR * 0.48, 0.08, 0.45);
            pile[{gx, gz}] += w;
            pile[{gx + 1, gz}] += w * 0.25;
            pile[{gx - 1, gz}] += w * 0.25;
            pile[{gx, gz + 1}] += w * 0.25;
            pile[{gx, gz - 1}] += w * 0.25;
        }
        // Emit crisp angular low-poly pyramidal dust/gravel talus aprons for visual continuity under chunks
        for (const auto& [cell, acc] : pile) {
            if (acc < 0.28) continue;
            const double h = clamp(acc * 0.34, 0.14, 1.45);
            const double cx = (cell.first + 0.5) * cs + rng.range(-0.25, 0.25);
            const double cz = (cell.second + 0.5) * cs + rng.range(-0.25, 0.25);
            const double r = cs * rng.range(0.68, 0.98);
            const Vec3 apex{cx + rng.range(-0.25, 0.25), groundY + h, cz + rng.range(-0.25, 0.25)};
            Vec3 ring[5];
            for (int i = 0; i < 5; ++i) {
                const double a = (static_cast<double>(i) / 5.0) * kTwoPi + rng.range(-0.18, 0.18);
                const double ri = r * rng.range(0.76, 1.16);
                ring[i] = {cx + std::cos(a) * ri, groundY, cz + std::sin(a) * ri};
            }
            const std::string mat = (rng.uniform() < 0.58) ? "bldg_rubble_dust" : "bldg_concrete_broken";
            for (int i = 0; i < 5; ++i) {
                out.addFlatTri(mat, ring[i], apex, ring[(i + 1) % 5]);
            }
        }
    }

    // Compact binary sidecar `*.fracture.bin` (magic "FRAC", version 1):
    //   uint32 magic ("FRAC"), uint32 version (1), uint32 shardCount, uint32 frameCount, uint32 matCount
    //   float32 keyTimes[frameCount]
    //   For each material: uint16 nameLen, char name[nameLen]
    //   uint32 triCount; packed per-triangle (non-indexed for simple fast dynamic vertex xform?
    //   No! Even smaller: packed indexed per-material vertices carrying uint16 shardId!):
    //   Actually, per-material buckets:
    //     uint32 vCount, uint32 iCount
    //     float32 localPos[vCount*3], float32 localNrm[vCount*3], uint16 shardIdx[vCount] (pad4)
    //     uint32 indices[iCount] (or uint16 if vCount<=65534; here always uint32 for simplicity & speed)
    //   Frames: for each frame, for each shard: float32 pos[3], int16 quat[4] (scaled by 32767) -> 20 B!
    bool writeBinary(const std::string& path) const {
        struct MatBuf {
            std::vector<float> pos;
            std::vector<float> nrm;
            std::vector<uint16_t> sid;
            std::vector<uint32_t> idx;
        };
        std::map<std::string, MatBuf> buckets;
        for (size_t si = 0; si < shards.size(); ++si) {
            const uint16_t sid = static_cast<uint16_t>(si);
            for (const auto& f : shards[si].localPoly.faces) {
                if (f.verts.size() < 3) continue;
                Vec3 cr{0, 0, 0};
                for (size_t i = 1; i + 1 < f.verts.size(); ++i)
                    cr += cross(f.verts[i] - f.verts[0], f.verts[i + 1] - f.verts[0]);
                if (lengthSq(cr) < 1e-16) continue;
                const Vec3 n = normalize(cr);
                auto& b = buckets[f.mat];
                const uint32_t base = static_cast<uint32_t>(b.pos.size() / 3);
                for (const auto& v : f.verts) {
                    b.pos.push_back(static_cast<float>(v.x));
                    b.pos.push_back(static_cast<float>(v.y));
                    b.pos.push_back(static_cast<float>(v.z));
                    b.nrm.push_back(static_cast<float>(n.x));
                    b.nrm.push_back(static_cast<float>(n.y));
                    b.nrm.push_back(static_cast<float>(n.z));
                    b.sid.push_back(sid);
                }
                for (size_t i = 1; i + 1 < f.verts.size(); ++i) {
                    b.idx.push_back(base);
                    b.idx.push_back(base + static_cast<uint32_t>(i));
                    b.idx.push_back(base + static_cast<uint32_t>(i + 1));
                }
            }
        }

        std::ofstream out(path, std::ios::binary);
        if (!out) return false;
        auto wU32 = [&](uint32_t v) { out.write(reinterpret_cast<const char*>(&v), 4); };
        auto wF32 = [&](float v) { out.write(reinterpret_cast<const char*>(&v), 4); };
        auto wI16 = [&](int16_t v) { out.write(reinterpret_cast<const char*>(&v), 2); };

        out.write("FRAC", 4);
        wU32(1u);
        wU32(static_cast<uint32_t>(shards.size()));
        wU32(static_cast<uint32_t>(keyTimes.size()));
        wU32(static_cast<uint32_t>(buckets.size()));
        for (float t : keyTimes) wF32(t);

        for (const auto& [name, b] : buckets) {
            const uint32_t nl = static_cast<uint32_t>(name.size());
            wU32(nl);
            out.write(name.data(), nl);
            const uint32_t vc = static_cast<uint32_t>(b.sid.size());
            const uint32_t ic = static_cast<uint32_t>(b.idx.size());
            wU32(vc);
            wU32(ic);
            out.write(reinterpret_cast<const char*>(b.pos.data()), b.pos.size() * sizeof(float));
            out.write(reinterpret_cast<const char*>(b.nrm.data()), b.nrm.size() * sizeof(float));
            out.write(reinterpret_cast<const char*>(b.sid.data()), b.sid.size() * sizeof(uint16_t));
            out.write(reinterpret_cast<const char*>(b.idx.data()), b.idx.size() * sizeof(uint32_t));
        }

        for (const auto& kp : frames) {
            wF32(kp.px); wF32(kp.py); wF32(kp.pz);
            wI16(static_cast<int16_t>(clamp(std::round(kp.qx * 32767.0), -32767.0, 32767.0)));
            wI16(static_cast<int16_t>(clamp(std::round(kp.qy * 32767.0), -32767.0, 32767.0)));
            wI16(static_cast<int16_t>(clamp(std::round(kp.qz * 32767.0), -32767.0, 32767.0)));
            wI16(static_cast<int16_t>(clamp(std::round(kp.qw * 32767.0), -32767.0, 32767.0)));
        }
        return out.good();
    }
};

inline FractureSimulation simulateDebrisPhysics(
    const std::vector<RawShard>& rawShards,
    const std::vector<std::pair<Vec3, Vec3>>& colliders,
    double groundY,
    uint64_t seed,
    bool recordKeyframes = true
) {
    FractureSimulation sim;
    const size_t N = rawShards.size();
    if (N == 0) return sim;

    Rng rng(seed ^ 0x51A4D999ULL);
    sim.shards.resize(N);
    for (size_t i = 0; i < N; ++i) {
        const auto& r = rawShards[i];
        auto& s = sim.shards[i];
        s.pos0 = r.center;
        s.pos = r.center;
        s.mass = r.mass;
        s.invMass = 1.0 / std::max(1.0, r.mass);
        s.isGlass = r.isGlass;
        s.halfExt = (r.mx - r.mn) * 0.5;
        // Effective resting radius (closer to shortest axis so flat slabs settle flat-ish, not hovering!)
        s.boundR = clamp(
            0.35 * std::min({s.halfExt.x, s.halfExt.y, s.halfExt.z}) +
            0.40 * std::pow(s.halfExt.x * s.halfExt.y * s.halfExt.z + 1e-6, 1.0 / 3.0) +
            0.12 * std::max({s.halfExt.x, s.halfExt.y, s.halfExt.z}),
            0.09, 1.15
        );
        // Recenter local vertices around centroid
        s.localPoly.faces.reserve(r.poly.faces.size());
        for (const auto& f : r.poly.faces) {
            PolyFace lf = f;
            for (auto& v : lf.verts) v -= r.center;
            s.localPoly.faces.push_back(std::move(lf));
        }
        // Apply realistic radial shockwave blast impulse (or gentle gravity release for detached blocks)
        const double jitter = rng.range(0.72, 1.28);
        const double massFactor = clamp(std::pow(320.0 / std::max(30.0, s.mass), 0.24), 0.45, 1.65);
        s.vel = r.blastDir * (r.blastStrength * jitter * massFactor * (r.isGlass ? 1.45 : 1.0));
        if (r.fromBlast) s.vel.y += rng.range(1.2, 5.2) * massFactor;
        const double spin = (r.fromBlast ? rng.range(2.2, 8.8) : rng.range(0.4, 2.2)) * massFactor;
        s.angVel = normalize({rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)}) * spin;
    }

    // Dynamic 2D rubble heightmap (records resting volume of settled shards so piles build 3D height!)
    const double hmCell = 1.1;
    std::unordered_map<int64_t, double> heightMap;
    auto hmKey = [](int x, int z) -> int64_t {
        return (static_cast<int64_t>(x) << 32) ^ static_cast<uint32_t>(z);
    };
    auto sampleGround = [&](double x, double z) -> double {
        const int gx = static_cast<int>(std::floor(x / hmCell));
        const int gz = static_cast<int>(std::floor(z / hmCell));
        auto it = heightMap.find(hmKey(gx, gz));
        return groundY + (it != heightMap.end() ? it->second : 0.0);
    };
    auto depositRubble = [&](const RigidShard& s) {
        if (s.isGlass) return;
        const int gx = static_cast<int>(std::floor(s.pos.x / hmCell));
        const int gz = static_cast<int>(std::floor(s.pos.z / hmCell));
        const double dh = clamp(s.boundR * 0.42, 0.04, 0.28);
        heightMap[hmKey(gx, gz)] = std::min(3.2, heightMap[hmKey(gx, gz)] + dh);
        heightMap[hmKey(gx + 1, gz)] = std::min(3.2, heightMap[hmKey(gx + 1, gz)] + dh * 0.22);
        heightMap[hmKey(gx - 1, gz)] = std::min(3.2, heightMap[hmKey(gx - 1, gz)] + dh * 0.22);
        heightMap[hmKey(gx, gz + 1)] = std::min(3.2, heightMap[hmKey(gx, gz + 1)] + dh * 0.22);
        heightMap[hmKey(gx, gz - 1)] = std::min(3.2, heightMap[hmKey(gx, gz - 1)] + dh * 0.22);
    };

    // Sample times (16 crisp frames covering launch, arcs, slab bounces, and final rest)
    const std::vector<int> sampleSteps = {
        0, 6, 12, 20, 30, 42, 56, 72, 92, 116, 145, 180, 220, 270, 325, 390
    };
    const double dt = 1.0 / 60.0;
    const int totalSteps = 600; // record 16 keyframes through 6.5 s, keep full slab/ground physics settling to 10 s
    size_t nextSample = 0;

    auto recordFrame = [&](double t) {
        sim.keyTimes.push_back(static_cast<float>(t));
        for (const auto& s : sim.shards) {
            sim.frames.push_back({
                static_cast<float>(s.pos.x), static_cast<float>(s.pos.y), static_cast<float>(s.pos.z),
                static_cast<float>(s.quat.x), static_cast<float>(s.quat.y), static_cast<float>(s.quat.z), static_cast<float>(s.quat.w)
            });
        }
    };

    if (recordKeyframes) { recordFrame(0.0); nextSample = 1; }

    // Pre-index static surviving structural AABBs on a coarse 3D grid (3.2 m)
    const double cCell = 3.2;
    auto cKey = [](int x, int y, int z) -> int64_t {
        return (static_cast<int64_t>(x & 0x1FFFFF) << 42) |
               (static_cast<int64_t>(y & 0x1FFFFF) << 21) |
                static_cast<int64_t>(z & 0x1FFFFF);
    };
    std::unordered_map<int64_t, std::vector<uint32_t>> cGrid;
    for (uint32_t ci = 0; ci < colliders.size(); ++ci) {
        const auto& [mn, mx] = colliders[ci];
        const int x0 = static_cast<int>(std::floor(mn.x / cCell));
        const int y0 = static_cast<int>(std::floor(mn.y / cCell));
        const int z0 = static_cast<int>(std::floor(mn.z / cCell));
        const int x1 = static_cast<int>(std::floor(mx.x / cCell));
        const int y1 = static_cast<int>(std::floor(mx.y / cCell));
        const int z1 = static_cast<int>(std::floor(mx.z / cCell));
        for (int x = x0; x <= x1; ++x)
            for (int y = y0; y <= y1; ++y)
                for (int z = z0; z <= z1; ++z)
                    cGrid[cKey(x, y, z)].push_back(ci);
    }

    for (int step = 1; step <= totalSteps; ++step) {
        int awake = 0;
        for (size_t i = 0; i < N; ++i) {
            auto& s = sim.shards[i];
            if (s.sleeping) continue;
            awake++;
            // Gravity + gentle air drag
            s.vel.y -= 9.81 * dt;
            const double drag = s.isGlass ? 0.992 : 0.997;
            s.vel *= drag;
            s.angVel *= 0.992;
            s.pos += s.vel * dt;
            s.quat = Quat::integrate(s.quat, s.angVel, dt);

            bool touched = false;
            // After initial 10 frames (so shards cleanly exit the blast cut without sticking), collide with surviving slabs
            if (step > 10 && !colliders.empty()) {
                const int gx = static_cast<int>(std::floor(s.pos.x / cCell));
                const int gy = static_cast<int>(std::floor(s.pos.y / cCell));
                const int gz = static_cast<int>(std::floor(s.pos.z / cCell));
                auto it = cGrid.find(cKey(gx, gy, gz));
                if (it != cGrid.end()) {
                    for (uint32_t ci : it->second) {
                        const auto& [mn, mx] = colliders[ci];
                        const Vec3 cl{
                            clamp(s.pos.x, mn.x, mx.x),
                            clamp(s.pos.y, mn.y, mx.y),
                            clamp(s.pos.z, mn.z, mx.z),
                        };
                        const Vec3 diff = s.pos - cl;
                        const double d2 = lengthSq(diff);
                        const double rr = s.boundR * 0.85;
                        if (d2 < rr * rr && d2 > 1e-10) {
                            const double d = std::sqrt(d2);
                            const Vec3 n = diff / d;
                            s.pos += n * (rr - d);
                            const double vn = dot(s.vel, n);
                            if (vn < 0.0) {
                                const double rest = s.isGlass ? 0.08 : 0.16;
                                s.vel -= n * ((1.0 + rest) * vn);
                                // Tangential friction
                                const Vec3 vt = s.vel - n * dot(s.vel, n);
                                s.vel -= vt * 0.36;
                                s.angVel *= 0.72;
                                touched = true;
                            }
                        }
                    }
                }
            }

            // Ground plane + dynamic rubble pile heightfield collision
            const double gyFloor = sampleGround(s.pos.x, s.pos.z);
            const double restY = gyFloor + s.boundR * 0.62;
            if (s.pos.y < restY) {
                s.pos.y = restY;
                if (s.vel.y < 0.0) {
                    const double rest = s.isGlass ? 0.06 : 0.14;
                    s.vel.y = -s.vel.y * rest;
                    if (std::abs(s.vel.y) < 0.45) s.vel.y = 0.0;
                    s.vel.x *= 0.64;
                    s.vel.z *= 0.64;
                    s.angVel *= 0.58;
                    touched = true;
                }
            }

            // Sleep check
            if (touched && lengthSq(s.vel) < 0.12 && lengthSq(s.angVel) < 0.25) {
                s.sleepFrames++;
                if (s.sleepFrames >= 12) {
                    s.sleeping = true;
                    s.vel = {};
                    s.angVel = {};
                    if (s.pos.y <= gyFloor + s.boundR + 0.35) depositRubble(s);
                }
            } else {
                s.sleepFrames = 0;
            }
        }

        // Light shard-to-shard separation on a 1.6 m spatial hash (prevents flat pancake stacking)
        if (awake > 1 && (step % 2 == 0)) {
            const double sc = 1.6;
            std::unordered_map<int64_t, std::vector<uint32_t>> sGrid;
            for (uint32_t i = 0; i < N; ++i) {
                const auto& p = sim.shards[i].pos;
                sGrid[cKey(static_cast<int>(std::floor(p.x / sc)),
                           static_cast<int>(std::floor(p.y / sc)),
                           static_cast<int>(std::floor(p.z / sc)))].push_back(i);
            }
            for (const auto& [k, list] : sGrid) {
                (void)k;
                if (list.size() < 2) continue;
                const size_t m = std::min<size_t>(list.size(), 10);
                for (size_t a = 0; a < m; ++a) {
                    auto& sa = sim.shards[list[a]];
                    for (size_t b = a + 1; b < m; ++b) {
                        auto& sb = sim.shards[list[b]];
                        if (sa.sleeping && sb.sleeping) continue;
                        const Vec3 d = sb.pos - sa.pos;
                        const double minD = (sa.boundR + sb.boundR) * 0.72;
                        const double d2 = lengthSq(d);
                        if (d2 < minD * minD && d2 > 1e-8) {
                            const double dist = std::sqrt(d2);
                            const Vec3 n = d / dist;
                            const double pen = (minD - dist) * 0.42;
                            if (!sa.sleeping) sa.pos -= n * pen;
                            if (!sb.sleeping) sb.pos += n * pen;
                            const double rvn = dot(sb.vel - sa.vel, n);
                            if (rvn < 0.0) {
                                const double imp = -0.58 * rvn;
                                if (!sa.sleeping) sa.vel -= n * imp;
                                if (!sb.sleeping) sb.vel += n * imp;
                            }
                        }
                    }
                }
            }
        }

        if (recordKeyframes && nextSample < sampleSteps.size() && step == sampleSteps[nextSample]) {
            recordFrame(step * dt);
            nextSample++;
        }
    }

    // Snap any stubborn high-arc shard onto ground and sync the final recorded keyframe with SettledDebris
    for (auto& s : sim.shards) {
        const double restY = sampleGround(s.pos.x, s.pos.z) + s.boundR * 0.58;
        if (!s.sleeping || s.pos.y < restY) {
            s.pos.y = restY;
            s.sleeping = true;
        }
    }
    if (recordKeyframes && sim.frames.size() >= N) {
        const size_t base = sim.frames.size() - N;
        for (size_t i = 0; i < N; ++i) {
            sim.frames[base + i] = {
                static_cast<float>(sim.shards[i].pos.x), static_cast<float>(sim.shards[i].pos.y), static_cast<float>(sim.shards[i].pos.z),
                static_cast<float>(sim.shards[i].quat.x), static_cast<float>(sim.shards[i].quat.y), static_cast<float>(sim.shards[i].quat.z), static_cast<float>(sim.shards[i].quat.w)
            };
        }
    }
    return sim;
}

} // namespace frontier::bldg

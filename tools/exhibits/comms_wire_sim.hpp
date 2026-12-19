#pragma once
// Frontier C++20 Communications & Satellite Exhibits — Position-Based Verlet Wire Simulator
// Relaxes hanging coax jumper cables, U-shaped drip loops, coiled slack loops, and
// satellite dish umbilical harnesses under gravity + distance constraints + vertical
// cylinder (mast) exclusion. Exports BOTH baked rest-pose tubes inside the GLB AND
// companion JSON polyline specs for live wind-driven WebGL Verlet animation!

#include "comms_math.hpp"
#include "comms_mesh.hpp"

#include <cstdio>
#include <fstream>
#include <string>
#include <vector>

namespace frontier::comms {

struct WireColliderCyl {
    double x = 0.0;
    double z = 0.0;
    double rBot = 0.0;
    double rTop = 0.0;
    double y0 = 0.0;
    double y1 = 100.0;
};

struct WireChain {
    std::string material = "comms_cable_black";
    std::string nodeA = "Static"; // coordinate space of endpoint A (for moving dish umbilicals)
    std::string nodeB = "Static"; // coordinate space of endpoint B
    Vec3 localA{};
    Vec3 localB{};
    double radius = 0.018;
    double slackRatio = 1.25;     // total length = dist(A,B) * slackRatio (plus minExtra)
    double windScale = 1.0;       // susceptibility to lateral wind sway in live WebGL sim
    std::vector<Vec3> points;     // C++-relaxed equilibrium points in world/exhibit root space
    double restSegLen = 0.1;
};

class WireSimulator {
public:
    void addCylinderCollider(double x, double z, double rBot, double rTop, double y0, double y1) {
        colliders_.push_back({x, z, rBot, rTop, y0, y1});
    }

    // Add a hanging catenary/Verlet wire strand between world points A and B (both optionally
    // tagged with their parent articulated node & local coordinates for WebGL dish tracking).
    void addWire(
        const Vec3& worldA,
        const Vec3& worldB,
        double radius = 0.018,
        double slackRatio = 1.28,
        double minExtraLen = 0.18,
        int segments = 12,
        double windScale = 1.0,
        const Vec3& outwardBias = {0, 0, 0},
        const std::string& mat = "comms_cable_black",
        const std::string& nodeA = "Static",
        const Vec3& localA = {},
        const std::string& nodeB = "Static",
        const Vec3& localB = {}
    ) {
        segments = std::max(4, segments);
        const double dist = length(worldB - worldA);
        if (dist < 0.02) return;
        const double totalLen = std::max(dist * slackRatio, dist + minExtraLen);
        const double segLen = totalLen / static_cast<double>(segments);

        const int count = segments + 1;
        std::vector<Vec3> pos(count), prev(count);
        const double initSag = std::sqrt(std::max(0.0, totalLen * totalLen - dist * dist)) * 0.42;
        for (int i = 0; i < count; ++i) {
            const double t = static_cast<double>(i) / segments;
            const double arch = 4.0 * t * (1.0 - t); // 0 at ends, 1 at center
            Vec3 p = lerp(worldA, worldB, t);
            p.y -= initSag * arch;
            p += outwardBias * (arch * 0.45);
            pos[i] = p;
            prev[i] = p;
        }

        // Damped Verlet relaxation with Gauss-Seidel distance constraints & mast push-out.
        const double dt = 0.022;
        const Vec3 grav = Vec3{0.0, -9.81, 0.0} + outwardBias * 3.8;
        const double damping = 0.88;
        const int steps = 56;
        const int iters = 10;

        for (int s = 0; s < steps; ++s) {
            for (int i = 1; i + 1 < count; ++i) {
                const Vec3 vel = (pos[i] - prev[i]) * damping;
                prev[i] = pos[i];
                pos[i] += vel + grav * (dt * dt);
            }
            for (int it = 0; it < iters; ++it) {
                pos[0] = worldA;
                pos[count - 1] = worldB;
                for (int i = 0; i < segments; ++i) {
                    const Vec3 diff = pos[i + 1] - pos[i];
                    const double d = length(diff);
                    if (d < 1e-8) continue;
                    const double err = (d - segLen) / d;
                    const bool pin0 = (i == 0);
                    const bool pin1 = (i + 1 == segments);
                    if (pin0 && pin1) continue;
                    if (pin0) {
                        pos[i + 1] -= diff * err;
                    } else if (pin1) {
                        pos[i] += diff * err;
                    } else {
                        pos[i] += diff * (err * 0.5);
                        pos[i + 1] -= diff * (err * 0.5);
                    }
                }
                // Keep cables outside vertical mast/pole shafts.
                for (int i = 1; i + 1 < count; ++i) {
                    for (const auto& c : colliders_) {
                        if (pos[i].y < c.y0 || pos[i].y > c.y1) continue;
                        const double f = clamp((pos[i].y - c.y0) / std::max(1e-6, c.y1 - c.y0), 0.0, 1.0);
                        const double rMin = lerp(c.rBot, c.rTop, f) + radius * 1.45;
                        const double dx = pos[i].x - c.x;
                        const double dz = pos[i].z - c.z;
                        const double r = std::hypot(dx, dz);
                        if (r < rMin) {
                            const double inv = (r > 1e-6) ? (1.0 / r) : 1.0;
                            const double ux = (r > 1e-6) ? dx * inv : 1.0;
                            const double uz = (r > 1e-6) ? dz * inv : 0.0;
                            pos[i].x = c.x + ux * rMin;
                            pos[i].z = c.z + uz * rMin;
                        }
                    }
                }
            }
        }
        pos[0] = worldA;
        pos[count - 1] = worldB;

        WireChain wc;
        wc.material = mat;
        wc.nodeA = nodeA;
        wc.nodeB = nodeB;
        wc.localA = (nodeA == "Static") ? worldA : localA;
        wc.localB = (nodeB == "Static") ? worldB : localB;
        wc.radius = radius;
        wc.slackRatio = slackRatio;
        wc.windScale = windScale;
        wc.points = std::move(pos);
        wc.restSegLen = segLen;
        chains_.push_back(std::move(wc));
    }

    // Add a classic telecom slack-cable coil loop zip-tied to the mast/ladder (Img 1 signature!).
    void addSlackCoil(
        const Vec3& center,
        const Vec3& normal,
        double radiusX,
        double radiusY,
        double wireR = 0.015,
        int turns = 2,
        double windScale = 0.18,
        const std::string& mat = "comms_cable_black"
    ) {
        Vec3 bx, by, bz;
        // Local plane: normal is outward radial; by = world +Y projected onto plane.
        const Vec3 n = normalize(normal);
        Vec3 up = Vec3{0, 1, 0} - n * dot({0, 1, 0}, n);
        up = (lengthSq(up) > 1e-6) ? normalize(up) : Vec3{1, 0, 0};
        const Vec3 right = normalize(cross(up, n));
        (void)bx; (void)by; (void)bz;

        const int segsPerTurn = 14;
        const int total = turns * segsPerTurn;
        std::vector<Vec3> pts;
        pts.reserve(total + 1);
        for (int i = 0; i <= total; ++i) {
            const double a = (static_cast<double>(i) / segsPerTurn) * kTwoPi;
            const double wobble = 1.0 + 0.08 * std::sin(a * 2.0 + i * 0.37);
            const double depth = (static_cast<double>(i) / total - 0.5) * wireR * 2.6 * turns;
            // Slightly egg-shaped drooping loop anchored near top (a = 0 -> top)
            const double sx = std::sin(a) * radiusX * wobble;
            const double sy = (std::cos(a) - 1.0) * radiusY * wobble; // hangs down from anchor!
            pts.push_back(center + right * sx + up * sy + n * depth);
        }
        WireChain wc;
        wc.material = mat;
        wc.nodeA = "Static";
        wc.nodeB = "Static";
        wc.localA = pts.front();
        wc.localB = pts.back();
        wc.radius = wireR;
        wc.windScale = windScale;
        wc.restSegLen = (kTwoPi * std::hypot(radiusX, radiusY) * 0.707) / segsPerTurn;
        wc.points = std::move(pts);
        chains_.push_back(std::move(wc));
    }

    // Bake all C++-simulated wire polylines into cylindrical tubes inside the target MeshBuilder.
    void bakeToMesh(MeshBuilder& mb, int radialSegs = 5) const {
        for (const auto& c : chains_) {
            mb.addPolylineTube(c.material, c.points, c.radius, radialSegs, false);
        }
    }

    // Export companion JSON for real-time interactive Verlet wind sway in HTML/WebGL.
    bool writeJson(const std::string& path) const {
        std::ofstream f(path);
        if (!f) return false;
        f << "{\n  \"generator\": \"Frontier C++20 WireSimulator (Verlet/PBD)\",\n  \"wires\": [\n";
        char buf[256];
        for (size_t i = 0; i < chains_.size(); ++i) {
            const auto& c = chains_[i];
            std::snprintf(
                buf, sizeof(buf),
                "    {\"mat\":\"%s\",\"nodeA\":\"%s\",\"nodeB\":\"%s\",\"r\":%.4f,\"seg\":%.4f,\"wind\":%.3f,"
                "\"localA\":[%.4f,%.4f,%.4f],\"localB\":[%.4f,%.4f,%.4f],\"pts\":[",
                c.material.c_str(), c.nodeA.c_str(), c.nodeB.c_str(),
                c.radius, c.restSegLen, c.windScale,
                c.localA.x, c.localA.y, c.localA.z,
                c.localB.x, c.localB.y, c.localB.z
            );
            f << buf;
            for (size_t k = 0; k < c.points.size(); ++k) {
                const auto& p = c.points[k];
                std::snprintf(buf, sizeof(buf), "%.4f,%.4f,%.4f%s", p.x, p.y, p.z, (k + 1 < c.points.size()) ? "," : "");
                f << buf;
            }
            f << "]}" << ((i + 1 < chains_.size()) ? ",\n" : "\n");
        }
        f << "  ]\n}\n";
        return f.good();
    }

    size_t wireCount() const { return chains_.size(); }

private:
    std::vector<WireColliderCyl> colliders_;
    std::vector<WireChain> chains_;
};

} // namespace frontier::comms

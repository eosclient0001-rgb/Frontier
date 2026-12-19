#pragma once
// Frontier C++20 Communications & Satellite Exhibits — Vector, Matrix & PRNG Math
// Right-handed Y-up coordinate system (1 unit = 1 meter, +Z forward).

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>

namespace frontier::comms {

inline constexpr double kPi = 3.14159265358979323846;
inline constexpr double kTwoPi = 2.0 * kPi;
inline constexpr double kDeg2Rad = kPi / 180.0;

struct Vec3 {
    double x = 0.0;
    double y = 0.0;
    double z = 0.0;

    constexpr Vec3() = default;
    constexpr Vec3(double x_, double y_, double z_) : x(x_), y(y_), z(z_) {}

    constexpr Vec3 operator+(const Vec3& o) const { return {x + o.x, y + o.y, z + o.z}; }
    constexpr Vec3 operator-(const Vec3& o) const { return {x - o.x, y - o.y, z - o.z}; }
    constexpr Vec3 operator-() const { return {-x, -y, -z}; }
    constexpr Vec3 operator*(double s) const { return {x * s, y * s, z * s}; }
    constexpr Vec3 operator/(double s) const { return {x / s, y / s, z / s}; }
    Vec3& operator+=(const Vec3& o) { x += o.x; y += o.y; z += o.z; return *this; }
    Vec3& operator-=(const Vec3& o) { x -= o.x; y -= o.y; z -= o.z; return *this; }
    Vec3& operator*=(double s) { x *= s; y *= s; z *= s; return *this; }
};

inline constexpr Vec3 operator*(double s, const Vec3& v) { return v * s; }

inline constexpr double dot(const Vec3& a, const Vec3& b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
}

inline constexpr Vec3 cross(const Vec3& a, const Vec3& b) {
    return {
        a.y * b.z - a.z * b.y,
        a.z * b.x - a.x * b.z,
        a.x * b.y - a.y * b.x,
    };
}

inline double lengthSq(const Vec3& v) { return dot(v, v); }
inline double length(const Vec3& v) { return std::sqrt(lengthSq(v)); }

inline Vec3 normalize(const Vec3& v, const Vec3& fallback = {0.0, 1.0, 0.0}) {
    const double l = length(v);
    if (l < 1e-12 || !std::isfinite(l)) return fallback;
    return v / l;
}

inline Vec3 lerp(const Vec3& a, const Vec3& b, double t) {
    return a + (b - a) * t;
}

inline double lerp(double a, double b, double t) {
    return a + (b - a) * t;
}

inline double clamp(double v, double lo, double hi) {
    return std::max(lo, std::min(hi, v));
}

// Column-major 4x4 affine transform matrix (matches glTF / Three.js conventions).
struct Mat4 {
    std::array<double, 16> m{
        1, 0, 0, 0,
        0, 1, 0, 0,
        0, 0, 1, 0,
        0, 0, 0, 1,
    };

    static Mat4 identity() { return Mat4{}; }

    static Mat4 translation(const Vec3& t) {
        Mat4 r;
        r.m[12] = t.x; r.m[13] = t.y; r.m[14] = t.z;
        return r;
    }

    static Mat4 rotationX(double a) {
        Mat4 r;
        const double c = std::cos(a), s = std::sin(a);
        r.m[5] = c;  r.m[9] = -s;
        r.m[6] = s;  r.m[10] = c;
        return r;
    }

    static Mat4 rotationY(double a) {
        Mat4 r;
        const double c = std::cos(a), s = std::sin(a);
        r.m[0] = c;  r.m[8] = s;
        r.m[2] = -s; r.m[10] = c;
        return r;
    }

    static Mat4 rotationZ(double a) {
        Mat4 r;
        const double c = std::cos(a), s = std::sin(a);
        r.m[0] = c;  r.m[4] = -s;
        r.m[1] = s;  r.m[5] = c;
        return r;
    }

    // YXZ Euler matching Three.js Euler(rx, ry, rz, 'YXZ'): M = T * Ry * Rx * Rz.
    static Mat4 fromTRS(const Vec3& t, const Vec3& eulerYXZ, const Vec3& sc = {1, 1, 1}) {
        Mat4 r = translation(t) * rotationY(eulerYXZ.y) * rotationX(eulerYXZ.x) * rotationZ(eulerYXZ.z);
        for (int i = 0; i < 3; ++i) {
            r.m[0 + i] *= sc.x;
            r.m[4 + i] *= sc.y;
            r.m[8 + i] *= sc.z;
        }
        return r;
    }

    static Mat4 fromBasis(const Vec3& origin, const Vec3& xAxis, const Vec3& yAxis, const Vec3& zAxis) {
        Mat4 r;
        r.m[0] = xAxis.x; r.m[1] = xAxis.y; r.m[2] = xAxis.z; r.m[3] = 0.0;
        r.m[4] = yAxis.x; r.m[5] = yAxis.y; r.m[6] = yAxis.z; r.m[7] = 0.0;
        r.m[8] = zAxis.x; r.m[9] = zAxis.y; r.m[10] = zAxis.z; r.m[11] = 0.0;
        r.m[12] = origin.x; r.m[13] = origin.y; r.m[14] = origin.z; r.m[15] = 1.0;
        return r;
    }

    Mat4 operator*(const Mat4& b) const {
        Mat4 r{};
        for (int c = 0; c < 4; ++c) {
            for (int row = 0; row < 4; ++row) {
                r.m[c * 4 + row] =
                    m[0 * 4 + row] * b.m[c * 4 + 0] +
                    m[1 * 4 + row] * b.m[c * 4 + 1] +
                    m[2 * 4 + row] * b.m[c * 4 + 2] +
                    m[3 * 4 + row] * b.m[c * 4 + 3];
            }
        }
        return r;
    }

    Vec3 transformPoint(const Vec3& p) const {
        return {
            m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12],
            m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13],
            m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14],
        };
    }

    Vec3 transformDir(const Vec3& v) const {
        return {
            m[0] * v.x + m[4] * v.y + m[8] * v.z,
            m[1] * v.x + m[5] * v.y + m[9] * v.z,
            m[2] * v.x + m[6] * v.y + m[10] * v.z,
        };
    }
};

// Build an orthonormal right-handed frame whose +Y axis aligns with `dir`.
inline void basisFromY(const Vec3& dir, Vec3& outX, Vec3& outY, Vec3& outZ) {
    outY = normalize(dir, {0.0, 1.0, 0.0});
    const Vec3 ref = (std::abs(outY.y) < 0.92) ? Vec3{0.0, 1.0, 0.0} : Vec3{1.0, 0.0, 0.0};
    outX = normalize(cross(ref, outY));
    outZ = cross(outX, outY);
}

// Fast deterministic SplitMix64 PRNG for reproducible wire jitter & weathered panel seeding.
struct Rng {
    uint64_t state;
    explicit Rng(uint64_t seed = 0x9E3779B97F4A7C15ULL) : state(seed) {}

    uint64_t nextU64() {
        uint64_t z = (state += 0x9E3779B97F4A7C15ULL);
        z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ULL;
        z = (z ^ (z >> 27)) * 0x94D049BB133111EBULL;
        return z ^ (z >> 31);
    }

    double uniform() {
        return static_cast<double>((nextU64() >> 11)) * (1.0 / 9007199254740992.0);
    }

    double range(double lo, double hi) {
        return lo + (hi - lo) * uniform();
    }
};

// Convert sRGB [0..1] channel to linear PBR space for glTF 2.0 baseColorFactor.
inline double srgbToLinear(double c) {
    c = clamp(c, 0.0, 1.0);
    return (c <= 0.04045) ? (c / 12.92) : std::pow((c + 0.055) / 1.055, 2.4);
}

inline std::array<float, 3> hexToLinearRgb(uint32_t hex) {
    const double r = ((hex >> 16) & 0xFF) / 255.0;
    const double g = ((hex >> 8) & 0xFF) / 255.0;
    const double b = (hex & 0xFF) / 255.0;
    return {
        static_cast<float>(srgbToLinear(r)),
        static_cast<float>(srgbToLinear(g)),
        static_cast<float>(srgbToLinear(b)),
    };
}

} // namespace frontier::comms

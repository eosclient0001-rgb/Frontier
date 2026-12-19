#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace Frontier::Components::Instrumentation::FrontierOs::ScreensaverSim
{

namespace
{

constexpr float kPi  = 3.14159265358979323846f;
constexpr float kTau = 6.28318530717958647692f;

struct V2 { float X = 0.0f, Y = 0.0f; };
struct V3 { float X = 0.0f, Y = 0.0f, Z = 0.0f; };
struct V4 { float X = 0.0f, Y = 0.0f, Z = 0.0f, W = 0.0f; };

inline V2 operator+(V2 A, V2 B) { return { A.X + B.X, A.Y + B.Y }; }
inline V2 operator-(V2 A, V2 B) { return { A.X - B.X, A.Y - B.Y }; }
inline V2 operator*(V2 A, float S) { return { A.X * S, A.Y * S }; }
inline V2 operator*(float S, V2 A) { return { A.X * S, A.Y * S }; }
inline V2 operator*(V2 A, V2 B) { return { A.X * B.X, A.Y * B.Y }; }

inline V3 operator+(V3 A, V3 B) { return { A.X + B.X, A.Y + B.Y, A.Z + B.Z }; }
inline V3 operator+(V3 A, float S) { return { A.X + S, A.Y + S, A.Z + S }; }
inline V3 operator-(V3 A, V3 B) { return { A.X - B.X, A.Y - B.Y, A.Z - B.Z }; }
inline V3 operator-(V3 A) { return { -A.X, -A.Y, -A.Z }; }
inline V3 operator*(V3 A, float S) { return { A.X * S, A.Y * S, A.Z * S }; }
inline V3 operator*(float S, V3 A) { return { A.X * S, A.Y * S, A.Z * S }; }
inline V3 operator*(V3 A, V3 B) { return { A.X * B.X, A.Y * B.Y, A.Z * B.Z }; }

inline float Clamp(float X, float Lo, float Hi) { return std::clamp(X, Lo, Hi); }
inline float Lerp(float A, float B, float T) { return A + (B - A) * T; }
inline V2 Lerp(V2 A, V2 B, float T) { return { Lerp(A.X, B.X, T), Lerp(A.Y, B.Y, T) }; }
inline V3 Lerp(V3 A, V3 B, float T) { return { Lerp(A.X, B.X, T), Lerp(A.Y, B.Y, T), Lerp(A.Z, B.Z, T) }; }
inline float Fract(float X) { return X - std::floor(X); }
inline float Mod(float X, float Y) { return X - Y * std::floor(X / Y); }
inline float Step(float E, float X) { return X < E ? 0.0f : 1.0f; }
inline float Smoothstep(float E0, float E1, float X)
{
    const float T = Clamp((X - E0) / (E1 - E0), 0.0f, 1.0f);
    return T * T * (3.0f - 2.0f * T);
}
inline float Dot(V2 A, V2 B) { return A.X * B.X + A.Y * B.Y; }
inline float Dot(V3 A, V3 B) { return A.X * B.X + A.Y * B.Y + A.Z * B.Z; }
inline float Dot(V4 A, V4 B) { return A.X * B.X + A.Y * B.Y + A.Z * B.Z + A.W * B.W; }
inline float Len(V2 A) { return std::sqrt(A.X * A.X + A.Y * A.Y); }
inline float Len(V3 A) { return std::sqrt(A.X * A.X + A.Y * A.Y + A.Z * A.Z); }
inline V3 Cross(V3 A, V3 B)
{
    return { A.Y * B.Z - A.Z * B.Y, A.Z * B.X - A.X * B.Z, A.X * B.Y - A.Y * B.X };
}
inline V3 Norm(V3 A)
{
    const float L = Len(A);
    return L > 1e-8f ? A * (1.0f / L) : V3 { 0.0f, 1.0f, 0.0f };
}
inline V3 Reflect(V3 I, V3 N) { return I - N * (2.0f * Dot(N, I)); }
inline float Gauss(float X, float W) { return std::exp(-(X * X) / (W * W)); }
inline float SignF(float X) { return (X > 0.0f) ? 1.0f : ((X < 0.0f) ? -1.0f : 0.0f); }

inline uint32_t Hu(uint32_t X)
{
    X ^= X >> 16u;
    X *= 0x7feb352du;
    X ^= X >> 15u;
    X *= 0x846ca68bu;
    X ^= X >> 16u;
    return X;
}
inline float Rnd(uint32_t I, uint32_t K)
{
    return static_cast<float>(Hu(I * 0x9E3779B9u + Hu(K + 0x632BE5ABu)) & 0xffffffu) / 16777216.0f;
}
inline V3 Rnd3(uint32_t I, uint32_t K) { return { Rnd(I, K), Rnd(I, K + 1u), Rnd(I, K + 2u) }; }

inline V3 FloorV3(V3 A) { return { std::floor(A.X), std::floor(A.Y), std::floor(A.Z) }; }
inline V4 FloorV4(V4 A) { return { std::floor(A.X), std::floor(A.Y), std::floor(A.Z), std::floor(A.W) }; }
inline V3 Mod289(V3 X) { return X - FloorV3(X * (1.0f / 289.0f)) * 289.0f; }
inline V4 Mod289(V4 X)
{
    const V4 F = FloorV4({ X.X / 289.0f, X.Y / 289.0f, X.Z / 289.0f, X.W / 289.0f });
    return { X.X - F.X * 289.0f, X.Y - F.Y * 289.0f, X.Z - F.Z * 289.0f, X.W - F.W * 289.0f };
}
inline V4 Permute(V4 X)
{
    return Mod289({ (X.X * 34.0f + 10.0f) * X.X,
                    (X.Y * 34.0f + 10.0f) * X.Y,
                    (X.Z * 34.0f + 10.0f) * X.Z,
                    (X.W * 34.0f + 10.0f) * X.W });
}
inline V4 TaylorInvSqrt(V4 R)
{
    return { 1.79284291400159f - 0.85373472095314f * R.X,
             1.79284291400159f - 0.85373472095314f * R.Y,
             1.79284291400159f - 0.85373472095314f * R.Z,
             1.79284291400159f - 0.85373472095314f * R.W };
}

float Snoise(V3 V)
{
    constexpr float Cx = 1.0f / 6.0f, Cy = 1.0f / 3.0f;
    V3 I = FloorV3({ V.X + (V.X + V.Y + V.Z) * Cy, V.Y + (V.X + V.Y + V.Z) * Cy, V.Z + (V.X + V.Y + V.Z) * Cy });
    const float DotIC = (I.X + I.Y + I.Z) * Cx;
    V3 X0 = { V.X - I.X + DotIC, V.Y - I.Y + DotIC, V.Z - I.Z + DotIC };

    V3 G = { X0.Y <= X0.X ? 1.0f : 0.0f, X0.Z <= X0.Y ? 1.0f : 0.0f, X0.X <= X0.Z ? 1.0f : 0.0f };
    V3 L = { 1.0f - G.X, 1.0f - G.Y, 1.0f - G.Z };
    V3 I1 = { std::min(G.X, L.Z), std::min(G.Y, L.X), std::min(G.Z, L.Y) };
    V3 I2 = { std::max(G.X, L.Z), std::max(G.Y, L.X), std::max(G.Z, L.Y) };

    V3 X1 = X0 - I1 + Cx;
    V3 X2 = X0 - I2 + Cy;
    V3 X3 = X0 - V3 { 0.5f, 0.5f, 0.5f };

    I = Mod289(I);
    V4 P = Permute({ I.Z, I.Z + I1.Z, I.Z + I2.Z, I.Z + 1.0f });
    P = Permute({ P.X + I.Y, P.Y + I.Y + I1.Y, P.Z + I.Y + I2.Y, P.W + I.Y + 1.0f });
    P = Permute({ P.X + I.X, P.Y + I.X + I1.X, P.Z + I.X + I2.X, P.W + I.X + 1.0f });

    constexpr float N_ = 0.142857142857f;
    constexpr float NsX = N_ * 0.5f - 0.0f, NsY = N_ * 1.0f - 1.0f, NsZ = N_ * 2.0f - 0.0f;
    // D = (0, 0.5, 1.0, 2.0) => D.wyz = (2.0, 0.5, 1.0), D.xzx = (0.0, 1.0, 0.0)
    // ns = N_ * (2, 0.5, 1) - (0, 1, 0) => (2/7, 1/14 - 1, 1/7)
    (void)NsX; (void)NsY; (void)NsZ;
    constexpr float Ns0 = N_ * 2.0f - 0.0f;
    constexpr float Ns1 = N_ * 0.5f - 1.0f;
    constexpr float Ns2 = N_ * 1.0f - 0.0f;

    V4 J = { P.X - 49.0f * std::floor(P.X * Ns2 * Ns2),
             P.Y - 49.0f * std::floor(P.Y * Ns2 * Ns2),
             P.Z - 49.0f * std::floor(P.Z * Ns2 * Ns2),
             P.W - 49.0f * std::floor(P.W * Ns2 * Ns2) };
    V4 X_ = { std::floor(J.X * Ns2), std::floor(J.Y * Ns2), std::floor(J.Z * Ns2), std::floor(J.W * Ns2) };
    V4 Y_ = { std::floor(J.X - 7.0f * X_.X), std::floor(J.Y - 7.0f * X_.Y), std::floor(J.Z - 7.0f * X_.Z), std::floor(J.W - 7.0f * X_.W) };

    V4 X = { X_.X * Ns0 + Ns1, X_.Y * Ns0 + Ns1, X_.Z * Ns0 + Ns1, X_.W * Ns0 + Ns1 };
    V4 Y = { Y_.X * Ns0 + Ns1, Y_.Y * Ns0 + Ns1, Y_.Z * Ns0 + Ns1, Y_.W * Ns0 + Ns1 };
    V4 H = { 1.0f - std::fabs(X.X) - std::fabs(Y.X),
             1.0f - std::fabs(X.Y) - std::fabs(Y.Y),
             1.0f - std::fabs(X.Z) - std::fabs(Y.Z),
             1.0f - std::fabs(X.W) - std::fabs(Y.W) };

    V4 B0 = { X.X, X.Y, Y.X, Y.Y };
    V4 B1 = { X.Z, X.W, Y.Z, Y.W };
    V4 S0 = { std::floor(B0.X) * 2.0f + 1.0f, std::floor(B0.Y) * 2.0f + 1.0f, std::floor(B0.Z) * 2.0f + 1.0f, std::floor(B0.W) * 2.0f + 1.0f };
    V4 S1 = { std::floor(B1.X) * 2.0f + 1.0f, std::floor(B1.Y) * 2.0f + 1.0f, std::floor(B1.Z) * 2.0f + 1.0f, std::floor(B1.W) * 2.0f + 1.0f };
    V4 Sh = { H.X < 0.0f ? -1.0f : 0.0f, H.Y < 0.0f ? -1.0f : 0.0f, H.Z < 0.0f ? -1.0f : 0.0f, H.W < 0.0f ? -1.0f : 0.0f };

    V4 A0 = { B0.X + S0.X * Sh.X, B0.Z + S0.Z * Sh.X, B0.Y + S0.Y * Sh.Y, B0.W + S0.W * Sh.Y };
    V4 A1 = { B1.X + S1.X * Sh.Z, B1.Z + S1.Z * Sh.Z, B1.Y + S1.Y * Sh.W, B1.W + S1.W * Sh.W };

    V3 P0 = { A0.X, A0.Y, H.X };
    V3 P1 = { A0.Z, A0.W, H.Y };
    V3 P2 = { A1.X, A1.Y, H.Z };
    V3 P3 = { A1.Z, A1.W, H.W };

    V4 Nrm = TaylorInvSqrt({ Dot(P0, P0), Dot(P1, P1), Dot(P2, P2), Dot(P3, P3) });
    P0 = P0 * Nrm.X; P1 = P1 * Nrm.Y; P2 = P2 * Nrm.Z; P3 = P3 * Nrm.W;

    V4 M = { std::max(0.5f - Dot(X0, X0), 0.0f),
             std::max(0.5f - Dot(X1, X1), 0.0f),
             std::max(0.5f - Dot(X2, X2), 0.0f),
             std::max(0.5f - Dot(X3, X3), 0.0f) };
    M = { M.X * M.X, M.Y * M.Y, M.Z * M.Z, M.W * M.W };
    M = { M.X * M.X, M.Y * M.Y, M.Z * M.Z, M.W * M.W };
    return 105.0f * (M.X * Dot(P0, X0) + M.Y * Dot(P1, X1) + M.Z * Dot(P2, X2) + M.W * Dot(P3, X3));
}

float H21(V2 P)
{
    P = { Fract(P.X * 123.34f), Fract(P.Y * 456.21f) };
    const float D = Dot(P, { P.X + 45.32f, P.Y + 45.32f });
    P.X += D; P.Y += D;
    return Fract(P.X * P.Y);
}
float Vn(V2 P)
{
    V2 I = { std::floor(P.X), std::floor(P.Y) };
    V2 F = { P.X - I.X, P.Y - I.Y };
    F = { F.X * F.X * (3.0f - 2.0f * F.X), F.Y * F.Y * (3.0f - 2.0f * F.Y) };
    return Lerp(Lerp(H21(I), H21({ I.X + 1.0f, I.Y }), F.X),
                Lerp(H21({ I.X, I.Y + 1.0f }), H21({ I.X + 1.0f, I.Y + 1.0f }), F.X), F.Y);
}
float Fbm(V2 P)
{
    float S = 0.0f, A = 0.5f;
    for (int I = 0; I < 5; ++I)
    {
        S += A * Vn(P);
        P = { P.X * 2.03f + 17.1f, P.Y * 2.03f + 17.1f };
        A *= 0.5f;
    }
    return S;
}

struct TrailInfo { int Path = 0; float S0 = 0.0f, S1 = 0.0f, Br0 = 0.0f, Br1 = 0.0f; uint32_t Seed = 0u; };
TrailInfo EvalTrail(int Idx, int PP, int NT, float Speed, float LenF, float Ut)
{
    TrailInfo T;
    const int Per = PP * NT;
    T.Path = Idx / Per;
    const int R = Idx - T.Path * Per;
    const int Pp = R / NT;
    const int I = R - Pp * NT;
    T.Seed = static_cast<uint32_t>(T.Path * 131 + Pp * 7919 + 17);
    const float Sp = Speed * (0.6f + 0.8f * Rnd(T.Seed, 1u));
    const float Head = Fract(Rnd(T.Seed, 2u) + Ut * Sp) * (1.0f + LenF * 1.1f);
    const float Ds = LenF / static_cast<float>(NT);
    auto EvalBr = [&](float GEnd)
    {
        const float Fi = static_cast<float>(I) + GEnd;
        const float Se = Head - Fi * Ds;
        return std::pow(std::max(1.0f - Fi / static_cast<float>(NT), 0.0f), 1.5f) *
               Smoothstep(0.0f, 0.03f, Se) * Smoothstep(1.0f, 0.94f, Se);
    };
    T.Br0 = EvalBr(0.0f);
    T.Br1 = EvalBr(1.0f);
    T.S0 = Clamp(Head - static_cast<float>(I) * Ds, 0.0f, 1.0f);
    T.S1 = Clamp(Head - static_cast<float>(I + 1) * Ds, 0.0f, 1.0f);
    return T;
}

struct Mat4 { float M[16] = {}; };
Mat4 Persp(float Fovy, float Asp, float N, float F)
{
    const float T = 1.0f / std::tan(Fovy * 0.5f);
    Mat4 R;
    R.M[0] = T / Asp; R.M[5] = T;
    R.M[10] = (F + N) / (N - F); R.M[11] = -1.0f;
    R.M[14] = (2.0f * F * N) / (N - F);
    return R;
}
Mat4 LookAt(V3 E, V3 C, V3 Up)
{
    V3 Z = Norm(E - C);
    V3 X = Norm(Cross(Up, Z));
    V3 Y = Cross(Z, X);
    Mat4 R;
    R.M[0] = X.X; R.M[1] = Y.X; R.M[2] = Z.X; R.M[3] = 0.0f;
    R.M[4] = X.Y; R.M[5] = Y.Y; R.M[6] = Z.Y; R.M[7] = 0.0f;
    R.M[8] = X.Z; R.M[9] = Y.Z; R.M[10] = Z.Z; R.M[11] = 0.0f;
    R.M[12] = -Dot(X, E); R.M[13] = -Dot(Y, E); R.M[14] = -Dot(Z, E); R.M[15] = 1.0f;
    return R;
}
Mat4 Mul(const Mat4& A, const Mat4& B)
{
    Mat4 O;
    for (int C = 0; C < 4; ++C)
        for (int R = 0; R < 4; ++R)
        {
            float S = 0.0f;
            for (int K = 0; K < 4; ++K) S += A.M[K * 4 + R] * B.M[C * 4 + K];
            O.M[C * 4 + R] = S;
        }
    return O;
}
V4 MulPoint(const Mat4& M, V3 P)
{
    return {
        M.M[0] * P.X + M.M[4] * P.Y + M.M[8]  * P.Z + M.M[12],
        M.M[1] * P.X + M.M[5] * P.Y + M.M[9]  * P.Z + M.M[13],
        M.M[2] * P.X + M.M[6] * P.Y + M.M[10] * P.Z + M.M[14],
        M.M[3] * P.X + M.M[7] * P.Y + M.M[11] * P.Z + M.M[15]
    };
}

inline V3 Bez3(V3 P0, V3 P1, V3 P2, V3 P3, float T)
{
    const float It = 1.0f - T;
    return P0 * (It * It * It) + P1 * (3.0f * It * It * T) + P2 * (3.0f * It * T * T) + P3 * (T * T * T);
}
inline V3 RotX(V3 P, float A) { const float C = std::cos(A), S = std::sin(A); return { P.X, P.Y * C - P.Z * S, P.Y * S + P.Z * C }; }
inline V3 RotZ(V3 P, float A) { const float C = std::cos(A), S = std::sin(A); return { P.X * C - P.Y * S, P.X * S + P.Y * C, P.Z }; }

struct SceneCam { V3 Eye, At; float Fov, Focus, Ap; };
struct SceneCounts { int A = 0, B = 0, C = 0, D = 0, E = 0, F = 0, G = 0, H = 0; };

struct FrameContext
{
    uint32_t Sc = 0u;
    float Ut = 0.0f;
    float W = 1.0f, H = 1.0f;
    float PxK = 1.0f, Focus = 6.0f, Ap = 0.013f, MaxR = 16.0f, Gain = 0.4f;
    V3 Cam;
    V3 K = { 0.0f, 0.0f, 0.0f };
    V3 K2 = { 0.0f, 0.0f, 0.0f };
    Mat4 Vp;
    SceneCounts C;
};

// ============================================================================================================
// Scene 1: Filament
// ============================================================================================================
V3 S1Arch(float Vv, float U, float Rs, float Ut)
{
    const float R = 0.42f + 3.1f * Vv;
    const float Th = Lerp(3.85f, -0.6f, U);
    V3 P = { 1.35f + R * 1.2f * std::cos(Th), -1.85f + R * std::sin(Th), 0.0f };
    const V3 Q = { P.X * 0.3f, P.Y * 0.3f, Ut * 0.022f };
    P.X += 0.5f * Snoise(Q);
    P.Y += 0.5f * Snoise(Q + V3 { 5.2f, 1.3f, 0.0f });
    P.Z = (0.46f - Vv) * 2.6f + 0.55f * Snoise(Q * 0.8f + V3 { 2.0f, 9.0f, 0.0f }) + (Rs - 0.5f) * 0.06f;
    return P;
}
V3 S1Halo(float Vv, float U, float Rs, float Ut)
{
    const float R = 0.55f + Vv * 0.6f;
    const float Th = U * kTau + Ut * 0.015f + Rs * 0.2f;
    V3 P = { -2.7f + R * 1.25f * std::cos(Th), 1.75f + R * std::sin(Th), -1.9f - Vv * 0.5f };
    const V3 Q = { P.X * 0.45f, P.Y * 0.45f, Ut * 0.03f };
    P.X += 0.28f * Snoise(Q);
    P.Y += 0.28f * Snoise(Q + V3 { 3.1f, 7.0f, 0.0f });
    return P;
}
void S1Seg(const FrameContext& Fc, int Pid, V3& A, V3& B, V3& Col0, V3& Col1, float& Wid)
{
    const int S = Fc.C.A, P = Fc.C.B;
    const V3 Tint = { 0.70f, 0.93f, 0.92f };
    if (Pid < S * P)
    {
        const int Ss = Pid / P, J = Pid - Ss * P;
        const uint32_t Us = static_cast<uint32_t>(Ss);
        const float Rs = Rnd(Us, 1u);
        const int SH = static_cast<int>(static_cast<float>(S) * 0.86f);
        const bool Lp = Ss >= SH;
        float Vv = Lp ? static_cast<float>(Ss - SH) / static_cast<float>(S - SH) : static_cast<float>(Ss) / static_cast<float>(SH);
        Vv += (Rnd(Us, 2u) - 0.5f) * 1.6f / static_cast<float>(S);
        const float U0 = static_cast<float>(J) / static_cast<float>(P);
        const float U1 = static_cast<float>(J + 1) / static_cast<float>(P);
        A = Lp ? S1Halo(Vv, U0, Rs, Fc.Ut) : S1Arch(Vv, U0, Rs, Fc.Ut);
        B = Lp ? S1Halo(Vv, U1, Rs, Fc.Ut) : S1Arch(Vv, U1, Rs, Fc.Ut);
        const float Band = std::pow(0.5f + 0.5f * Snoise({ Vv * 10.0f, Lp ? 3.0f : 0.7f, 0.0f }), 3.0f) * 1.6f;
        const float Br = Band * (0.2f + 0.8f * Rs * Rs) + 0.035f;
        const float BStep = Step(0.55f, Rnd(Us, 3u));
        auto EvalCol = [&](float Ue)
        {
            const float Along = 0.5f + 0.5f * Snoise({ Ue * 4.0f, Vv * 4.0f, Fc.Ut * 0.05f + Rs * 3.0f });
            const float Ph = Fract(Ue * 2.0f - Fc.Ut * (0.012f + 0.02f * Rs) + Rs * 7.0f);
            const float Bead = Gauss(Ph - 0.5f, 0.022f) * 2.6f * BStep;
            const float Ends = Lp ? 1.0f : Smoothstep(0.0f, 0.07f, Ue) * Smoothstep(1.0f, 0.93f, Ue);
            return Tint * (Br * (Along + Bead) * Ends);
        };
        Col0 = EvalCol(U0);
        Col1 = EvalCol(U1);
        Wid = 0.006f * (0.6f + Rs);
        return;
    }
    const int G = Pid - S * P;
    const uint32_t Ug = static_cast<uint32_t>(G);
    const float Vv = std::pow(Rnd(Ug, 5u), 0.8f) * 0.95f;
    const float U = Fract(Rnd(Ug, 6u) + Fc.Ut * 0.006f * (0.5f + Rnd(Ug, 7u)));
    const V3 R3 = Rnd3(Ug, 9u);
    A = S1Arch(Vv, U, Rnd(Ug, 8u), Fc.Ut) + V3 { (R3.X - 0.5f) * 0.18f, (R3.Y - 0.5f) * 0.18f, (R3.Z - 0.5f) * 0.6f };
    B = A;
    const float Tw = 0.65f + 0.35f * std::sin(Fc.Ut * (0.5f + 0.6f * Rnd(Ug, 12u)) + Rnd(Ug, 13u) * 30.0f);
    const float Env = std::sin(kPi * U);
    Col0 = Tint * ((0.5f + 2.2f * std::pow(Rnd(Ug, 14u), 4.0f)) * Tw * Env * 0.5f);
    Col1 = Col0;
    Wid = 0.01f + 0.022f * Rnd(Ug, 15u);
}

// ============================================================================================================
// Scene 2: Abyss
// ============================================================================================================
inline float S2Wob(float A, float Ut)
{
    return 0.06f * Snoise({ A * 2.6f, Ut * 0.022f, 1.0f }) + 0.02f * Snoise({ A * 9.0f, Ut * 0.035f, 4.0f });
}
inline float S2RimR(const FrameContext& Fc, float A) { return Fc.K.Z + S2Wob(A, Fc.Ut); }
inline V3 S2RimP(const FrameContext& Fc, float A, float Off)
{
    const float R = S2RimR(Fc, A) + Off;
    return { Fc.K.X + R * std::cos(A), Fc.K.Y + R * std::sin(A), 0.0f };
}
V3 S2Fiber(const FrameContext& Fc, float Ab, float Lane, float S)
{
    const float T = Fc.Ut;
    const float Bend = 0.24f * Snoise({ S * 1.5f, Ab * 2.4f, T * 0.018f }) + 0.07f * Snoise({ S * 4.5f, Ab * 6.0f, T * 0.03f });
    const float Fan = Lane * (0.012f + 0.07f * S * S) + 0.03f * S * S * Snoise({ S * 6.0f, Lane * 9.0f + Ab * 13.0f, T * 0.04f });
    const float A = Ab + Bend * S + Fan;
    const float Rho = S * (S2RimR(Fc, A) - 0.035f);
    return {
        Fc.K.X + Rho * std::cos(A),
        Fc.K.Y + Rho * std::sin(A),
        0.3f * Snoise({ S * 2.0f, Ab * 3.0f, T * 0.02f }) * (1.0f - S)
    };
}
inline float S2Lace(V3 P, float Ut)
{
    return std::fabs(Snoise({ P.X * 3.2f, P.Y * 3.2f, Ut * 0.02f })) +
           0.5f * std::fabs(Snoise({ P.X * 7.0f + 3.0f, P.Y * 7.0f + 3.0f, Ut * 0.03f }));
}
void S2Seg(const FrameContext& Fc, int Pid, V3& A, V3& B, V3& Col0, V3& Col1, float& Wid)
{
    const int F = Fc.C.A, Q = Fc.C.B, NC = Fc.C.C, ND = Fc.C.D, NS = Fc.C.E;
    const int N0 = F * Q, N1 = N0 + NC, N2 = N1 + ND, N3 = N2 + NS;
    if (Pid < N0)
    {
        const int Fi = Pid / Q, J = Pid - Fi * Q;
        const uint32_t Uf = static_cast<uint32_t>(Fi);
        const int Bundle = Fi / 14;
        const uint32_t Ub = static_cast<uint32_t>(Bundle);
        const int NB = (F + 13) / 14;
        const float Ab = Lerp(-0.86f, 0.86f, (static_cast<float>(Bundle) + Rnd(Ub, 1u)) / static_cast<float>(NB));
        const float Lane = Rnd(Uf, 2u) * 2.0f - 1.0f, Rs = Rnd(Uf, 3u);
        const float S0 = Lerp(0.12f, 1.0f, static_cast<float>(J) / static_cast<float>(Q));
        const float S1 = Lerp(0.12f, 1.0f, static_cast<float>(J + 1) / static_cast<float>(Q));
        A = S2Fiber(Fc, Ab, Lane, S0); B = S2Fiber(Fc, Ab, Lane, S1);
        const float Strength = std::pow(Rnd(Ub, 4u), 1.6f);
        const float Hot = Strength * (0.5f + 0.5f * Rs);
        auto EvalCol = [&](float Se)
        {
            const V3 C = Lerp(V3 { 0.12f, 0.34f, 1.0f }, V3 { 0.82f, 0.93f, 1.0f }, Smoothstep(0.15f, 0.85f, Hot) * Smoothstep(1.0f, 0.45f, Se));
            const float Drift = 0.65f + 0.35f * Snoise({ Se * 3.0f, Ab * 5.0f + Lane, Fc.Ut * 0.04f });
            const float Lum = (0.1f + 0.85f * Hot) * Drift * Smoothstep(1.0f, 0.88f, Se) * Smoothstep(0.12f, 0.4f, Se) * (0.45f + 0.75f * Smoothstep(0.9f, 0.3f, Se));
            return C * Lum;
        };
        Col0 = EvalCol(S0); Col1 = EvalCol(S1);
        Wid = 0.0035f + 0.005f * Rs;
        return;
    }
    if (Pid < N1)
    {
        const int K = Pid - N0, Half = NC / 2;
        const bool Twin = K >= Half;
        const int Kk = Twin ? K - Half : K;
        const float A0 = Lerp(-0.95f, 0.95f, static_cast<float>(Kk) / static_cast<float>(Half));
        const float A1 = Lerp(-0.95f, 0.95f, static_cast<float>(Kk + 1) / static_cast<float>(Half));
        const float Off = Twin ? 0.035f + 0.012f * Snoise({ A0 * 7.0f, Fc.Ut * 0.04f, 7.0f }) : 0.0f;
        A = S2RimP(Fc, A0, Off); B = S2RimP(Fc, A1, Off);
        const V3 Base = Twin ? V3 { 0.25f, 0.75f, 1.0f } * 0.4f : V3 { 0.9f, 0.97f, 1.0f } * 1.4f;
        Col0 = Base * (0.8f + 0.2f * Snoise({ A0 * 14.0f, Fc.Ut * 0.12f, 2.0f }));
        Col1 = Base * (0.8f + 0.2f * Snoise({ A1 * 14.0f, Fc.Ut * 0.12f, 2.0f }));
        Wid = Twin ? 0.006f : 0.008f;
        return;
    }
    if (Pid < N2)
    {
        const uint32_t Uk = static_cast<uint32_t>(Pid - N1);
        const float A0 = Lerp(-0.95f, 0.95f, Rnd(Uk, 1u));
        const bool Outside = Rnd(Uk, 2u) < 0.45f;
        const float Off = Outside ? (0.012f + 0.13f * std::pow(Rnd(Uk, 3u), 1.5f)) : -(0.012f + 0.6f * std::pow(Rnd(Uk, 3u), 1.8f));
        A = S2RimP(Fc, A0, Off) + V3 { 0.0f, 0.0f, (Rnd(Uk, 5u) - 0.5f) * 0.15f }; B = A;
        const float L = S2Lace(A, Fc.Ut);
        const float Keep = Outside ? 0.35f + 0.65f * Smoothstep(0.55f, 0.12f, L) : Smoothstep(0.32f, 0.08f, L);
        const V3 C = Outside ? Lerp(V3 { 0.2f, 0.78f, 1.0f }, V3 { 0.12f, 0.35f, 1.0f }, Rnd(Uk, 4u))
                             : Lerp(V3 { 0.42f, 0.36f, 1.0f }, V3 { 0.8f, 0.88f, 1.0f }, std::pow(Rnd(Uk, 4u), 3.0f));
        const float Tw = 0.75f + 0.25f * std::sin(Fc.Ut * (0.6f + Rnd(Uk, 6u)) + Rnd(Uk, 7u) * 40.0f);
        const float Fade = Outside ? 1.0f : Smoothstep(-0.62f, -0.1f, Off);
        Col0 = C * ((Outside ? 0.38f : 0.3f) * Keep * Tw * Fade * (0.5f + 1.5f * std::pow(Rnd(Uk, 8u), 3.0f)));
        Col1 = Col0;
        Wid = 0.008f + 0.012f * std::pow(Rnd(Uk, 9u), 2.0f);
        return;
    }
    if (Pid < N3)
    {
        const uint32_t Uk = static_cast<uint32_t>(Pid - N2);
        if (Rnd(Uk, 1u) < 0.7f)
        {
            const int Fi = static_cast<int>(Rnd(Uk, 2u) * static_cast<float>(F));
            const uint32_t Uf = static_cast<uint32_t>(Fi);
            const int Bundle = Fi / 14;
            const uint32_t Ub = static_cast<uint32_t>(Bundle);
            const int NB = (F + 13) / 14;
            const float Ab = Lerp(-0.86f, 0.86f, (static_cast<float>(Bundle) + Rnd(Ub, 1u)) / static_cast<float>(NB));
            const float Lane = Rnd(Uf, 2u) * 2.0f - 1.0f;
            const float Sp = 0.012f + 0.02f * Rnd(Uk, 3u);
            const float Sa = Fract(Rnd(Uk, 4u) + Fc.Ut * Sp), Sb = Sa - 0.006f;
            A = S2Fiber(Fc, Ab, Lane, Lerp(0.15f, 1.0f, Sa));
            B = S2Fiber(Fc, Ab, Lane, Lerp(0.15f, 1.0f, std::max(Sb, 0.0f)));
            const float Env = std::sin(kPi * Sa);
            const V3 Base = Lerp(V3 { 0.6f, 0.85f, 1.0f }, V3 { 1.0f, 1.0f, 1.0f }, Rnd(Uk, 5u)) * (Env * 0.55f);
            Col0 = Base; Col1 = Base * 0.35f;
            Wid = 0.006f + 0.004f * Rnd(Uk, 6u);
        }
        else
        {
            const float A0 = Lerp(-0.8f, 0.8f, Rnd(Uk, 2u));
            const float Rho = Fc.K.Z * (1.0f - 0.5f * std::pow(Rnd(Uk, 3u), 1.8f)) - 0.06f;
            A = { Fc.K.X + Rho * std::cos(A0), Fc.K.Y + Rho * std::sin(A0), (Rnd(Uk, 4u) - 0.5f) * 0.4f }; B = A;
            const float Tw = 0.3f + 0.7f * std::pow(0.5f + 0.5f * std::sin(Fc.Ut * (0.7f + 1.2f * Rnd(Uk, 5u)) + Rnd(Uk, 6u) * 50.0f), 3.0f);
            Col0 = Lerp(V3 { 1.0f, 0.85f, 0.62f }, V3 { 0.85f, 0.9f, 1.0f }, Rnd(Uk, 7u)) * (Tw * 0.6f);
            Col1 = Col0;
            Wid = 0.006f + 0.006f * Rnd(Uk, 8u);
        }
        return;
    }
    Col0 = {}; Col1 = {}; A = {}; B = {}; Wid = 0.0f;
}

// ============================================================================================================
// Scene 3: Bloom
// ============================================================================================================
inline float S3PulseAt(float R, float Ut)
{
    const float P = Fract(Ut / 4.5f), Rp = P * 4.6f - 0.2f;
    return Gauss(R - Rp, 0.22f) * (1.0f - 0.55f * P) + 0.45f * Gauss(R - (Rp - 0.55f), 0.3f) * (1.0f - P);
}
inline float S3Closing(float Fk, float Ut) { return 0.5f - 0.5f * std::cos(Ut * 0.21f - Fk * 0.32f); }
V3 S3Petal(const FrameContext& Fc, int K, float U, float V)
{
    const float Fk = static_cast<float>(K), Np = static_cast<float>(Fc.C.A);
    const float Cl = S3Closing(Fk, Fc.Ut) * 0.75f;
    const float Phi = Fk * kTau / Np + 0.12f * std::sin(Fk * 2.3f) + Fc.Ut * 0.018f + 0.07f * std::sin(Fc.Ut * 0.45f + Fk * 1.3f);
    const float L = (2.75f + 0.3f * std::sin(Fk * 1.7f)) * (1.0f - 0.1f * Cl);
    const float W = 1.12f * std::pow(std::sin(kPi * Clamp(U * 0.9f + 0.1f, 0.0f, 1.0f)), 0.65f) * (1.0f - 0.22f * U) * (1.0f - 0.18f * Cl);
    const float Breathe = 0.05f * std::sin(Fc.Ut * 0.55f + Fk * 1.1f);
    const float X = 0.6f + U * L * (1.0f - 0.28f * Cl);
    const float Flutter = (0.05f * std::sin(Fc.Ut * 0.9f + U * 5.0f + Fk * 2.0f) + 0.035f * std::sin(Fc.Ut * 1.7f + U * 9.0f - Fk)) * U * U;
    const float Y = 0.95f * U - 0.6f * U * U + Cl * 1.35f * U * U + (0.42f + Breathe + 0.25f * Cl) * V * V * U + Flutter;
    const float Z = V * W + 0.08f * U * U * std::sin(Fk * 3.1f) + 0.05f * U * std::sin(Fc.Ut * 0.6f + Fk * 2.2f + V * 2.0f);
    const float C = std::cos(Phi), S = std::sin(Phi);
    return { C * X - S * Z, Y, S * X + C * Z };
}
inline V3 S3RingP(float Th, float R, float Tilt, float Ut) { return { R * std::cos(Th), 0.07f + Tilt * std::sin(Th * 2.0f + Ut * 0.3f), R * std::sin(Th) }; }
inline V3 S3Bez(float T, float Ut)
{
    const V3 P0 = { 0.72f, 0.1f, 0.1f }, P1 = { 1.8f, 0.2f, 0.9f }, P2 = { 3.0f, 0.9f, -0.2f }, P3 = { 5.5f, 2.6f, -1.4f };
    return Bez3(P0, P1, P2, P3, T) + V3 { 0.0f, 0.06f * std::sin(T * 9.0f + Ut * 0.7f), 0.0f };
}
void S3Seg(const FrameContext& Fc, int Pid, V3& A, V3& B, V3& Col0, V3& Col1, float& Wid)
{
    const int NP = Fc.C.A, FP = Fc.C.B, SP = Fc.C.C, ND = Fc.C.D, NR = Fc.C.E, NU = Fc.C.F;
    const int N0 = NP * FP * SP, N1 = N0 + ND, N2 = N1 + NR, N3 = N2 + 400, N4 = N3 + NU;
    const V3 Green = { 0.22f, 1.0f, 0.45f }, Cyan = { 0.15f, 0.85f, 1.0f }, Blue = { 0.12f, 0.32f, 1.0f };
    if (Pid < N0)
    {
        const int PerP = FP * SP, K = Pid / PerP, R = Pid - K * PerP, F = R / SP, J = R - F * SP;
        const uint32_t Uf = static_cast<uint32_t>(K * 1000 + F);
        const float Rs = Rnd(Uf, 1u);
        const float V = ((static_cast<float>(F) + Rnd(Uf, 2u)) / static_cast<float>(FP) * 2.0f - 1.0f) * 0.985f;
        const float U0 = static_cast<float>(J) / static_cast<float>(SP), U1 = static_cast<float>(J + 1) / static_cast<float>(SP);
        A = S3Petal(Fc, K, U0, V); B = S3Petal(Fc, K, U1, V);
        const float Av = std::fabs(V);
        const float Rim = 2.0f * std::pow(Av, 10.0f);
        const float Vein = 0.7f + 0.3f * Rs;
        auto EvalCol = [&](float Ue)
        {
            V3 C = Lerp(Green, Cyan, Smoothstep(0.55f, 1.0f, Av));
            C = Lerp(C, Blue, Smoothstep(0.5f, 1.0f, Ue) * 0.75f);
            const float Glow = 0.16f + 0.85f * std::exp(-Ue * 2.6f);
            const float Pr = S3PulseAt(0.6f + Ue * 2.75f, Fc.Ut) * (0.6f + 0.4f * Rs);
            const float Shimmer = 0.7f + 0.3f * Snoise({ Ue * 7.0f - Fc.Ut * 0.25f, V * 9.0f, static_cast<float>(K) * 3.7f });
            return (C * (Glow * Vein * Shimmer + Rim * (0.4f + 0.6f * Smoothstep(0.0f, 0.3f, Ue))) +
                    Lerp(V3 { 0.45f, 1.0f, 0.75f }, V3 { 0.6f, 0.95f, 1.0f }, Av) * (Pr * 1.6f)) *
                   (Smoothstep(1.0f, 0.94f, Ue) * 0.3f * (0.15f + 0.85f * Smoothstep(0.0f, 0.18f, Ue)));
        };
        Col0 = EvalCol(U0); Col1 = EvalCol(U1);
        Wid = 0.0045f + 0.004f * Rs;
        return;
    }
    if (Pid < N1)
    {
        const int I = Pid - N0;
        const float Fi = static_cast<float>(I) + 0.5f;
        const float Rr = std::sqrt(Fi / static_cast<float>(ND)), Th = Fi * 2.399963f + Fc.Ut * 0.01f;
        const float Rd = 0.62f;
        A = { Rr * Rd * std::cos(Th), 0.34f * std::sqrt(std::max(1.0f - Rr * Rr, 0.0f)) + 0.03f, Rr * Rd * std::sin(Th) };
        B = A;
        const V3 N = Norm({ A.X, (A.Y - 0.03f) * 3.4f, A.Z });
        const float Light = 0.35f + 0.65f * std::max(Dot(N, Norm({ -0.3f, 0.9f, 0.4f })), 0.0f);
        const float Pulse = 0.8f + 0.2f * std::sin(Rr * 26.0f - Fc.Ut * 1.2f) + 2.2f * S3PulseAt(Rr * Rd, Fc.Ut);
        Col0 = Lerp(V3 { 0.1f, 0.45f, 0.7f }, V3 { 0.3f, 1.0f, 0.75f }, Smoothstep(0.85f, 0.2f, Rr)) * (Light * Pulse * 0.9f);
        Col1 = Col0; Wid = 0.016f;
        return;
    }
    if (Pid < N2)
    {
        const int I = Pid - N1, Half = NR / 2;
        const bool Second = I >= Half;
        const int Ii = Second ? I - Half : I;
        const float Rad = Second ? 0.74f : 0.69f, Spin = Second ? -0.08f : 0.11f, Tilt = Second ? 0.025f : 0.018f;
        const int Nodes = 56, LineSegs = Half - Nodes;
        if (Ii < LineSegs)
        {
            const float T0 = static_cast<float>(Ii) / static_cast<float>(LineSegs) * kTau + Fc.Ut * Spin;
            const float T1 = static_cast<float>(Ii + 1) / static_cast<float>(LineSegs) * kTau + Fc.Ut * Spin;
            A = S3RingP(T0, Rad, Tilt, Fc.Ut); B = S3RingP(T1, Rad, Tilt, Fc.Ut);
            Col0 = V3 { 0.6f, 1.0f, 0.9f } * (0.55f + 1.5f * S3PulseAt(Rad, Fc.Ut));
            Col1 = Col0; Wid = 0.004f;
        }
        else
        {
            const float T0 = static_cast<float>(Ii - LineSegs) / static_cast<float>(Nodes) * kTau + Fc.Ut * Spin;
            A = S3RingP(T0, Rad, Tilt, Fc.Ut); B = A;
            Col0 = V3 { 0.85f, 1.0f, 0.95f } * (0.9f + 0.5f * std::sin(Fc.Ut * 2.0f + T0 * 5.0f) + 2.0f * S3PulseAt(Rad, Fc.Ut));
            Col1 = Col0; Wid = 0.022f;
        }
        return;
    }
    if (Pid < N3)
    {
        const int I = Pid - N2;
        const float T0 = static_cast<float>(I) / 400.0f, T1 = static_cast<float>(I + 1) / 400.0f;
        A = S3Bez(T0, Fc.Ut); B = S3Bez(T1, Fc.Ut);
        auto EvalCol = [&](float Te)
        {
            const float Pulse = Gauss(Fract(Te * 1.5f - Fc.Ut * 0.12f) - 0.5f, 0.03f) * 3.0f;
            return V3 { 0.55f, 1.0f, 0.95f } * ((0.5f + Pulse) * Smoothstep(0.0f, 0.04f, Te));
        };
        Col0 = EvalCol(T0); Col1 = EvalCol(T1); Wid = 0.006f;
        return;
    }
    if (Pid < N4)
    {
        const uint32_t Ui = static_cast<uint32_t>(Pid - N3);
        if (Rnd(Ui, 1u) < 0.45f)
        {
            const int K = static_cast<int>(Rnd(Ui, 2u) * static_cast<float>(NP));
            const float U = std::pow(Rnd(Ui, 3u), 0.8f), V = Rnd(Ui, 4u) * 2.0f - 1.0f;
            A = S3Petal(Fc, K, U, V); A.Y += 0.02f + 0.05f * Rnd(Ui, 5u); B = A;
            const float Tw = 0.4f + 0.6f * std::pow(0.5f + 0.5f * std::sin(Fc.Ut * (1.0f + 2.0f * Rnd(Ui, 6u)) + Rnd(Ui, 7u) * 40.0f), 4.0f);
            Col0 = Lerp(Green, V3 { 0.6f, 1.0f, 0.7f }, Rnd(Ui, 8u)) * ((Tw + 2.5f * S3PulseAt(0.6f + U * 2.75f, Fc.Ut)) * 0.55f);
            Col1 = Col0; Wid = 0.008f + 0.008f * Rnd(Ui, 9u);
        }
        else
        {
            const V3 R3 = Rnd3(Ui, 10u);
            V3 Base = { (R3.X - 0.5f) * 9.0f, (R3.Y - 0.5f) * 4.5f + 1.0f, (R3.Z - 0.5f) * 9.0f };
            const float Sp = 0.03f + 0.05f * Rnd(Ui, 13u);
            Base.Y = Mod(Base.Y + Fc.Ut * Sp + 2.25f, 4.5f) - 1.25f;
            Base = Base + V3 { Snoise(Base * 0.4f + Fc.Ut * 0.05f), Snoise(Base * 0.4f + 7.0f + Fc.Ut * 0.05f), Snoise(Base * 0.4f + 13.0f) } * 0.25f;
            A = Base; B = A;
            Col0 = Lerp(Green, Cyan, Rnd(Ui, 14u)) * ((0.25f + 0.9f * std::pow(Rnd(Ui, 15u), 4.0f)) * 0.55f);
            Col1 = Col0; Wid = 0.01f + 0.02f * Rnd(Ui, 16u);
        }
        return;
    }
    const int NTL = Fc.C.G * NP * 2 * 10, N5 = N4 + NTL, N6 = N5 + Fc.C.H;
    if (Pid < N5)
    {
        const TrailInfo T = EvalTrail(Pid - N4, 2, 10, 0.075f, 0.16f, Fc.Ut);
        const int K = T.Path / Fc.C.G, Lane = T.Path - K * Fc.C.G;
        const float V = ((static_cast<float>(Lane) + Rnd(static_cast<uint32_t>(T.Path), 9u)) / static_cast<float>(Fc.C.G) * 2.0f - 1.0f) * 0.97f;
        A = S3Petal(Fc, K, T.S0, V); B = S3Petal(Fc, K, T.S1, V);
        auto EvalCol = [&](float Se, float Br)
        {
            const V3 C = Lerp(Lerp(V3 { 0.5f, 1.0f, 0.65f }, Cyan, Smoothstep(0.5f, 1.0f, std::fabs(V))), V3 { 0.85f, 1.0f, 0.95f }, std::pow(Br, 3.0f));
            return C * (Br * (0.9f + 1.2f * S3PulseAt(0.6f + Se * 2.75f, Fc.Ut)) * 0.9f);
        };
        Col0 = EvalCol(T.S0, T.Br0); Col1 = EvalCol(T.S1, T.Br1); Wid = 0.007f;
        return;
    }
    if (Pid < N6)
    {
        const uint32_t Ui = static_cast<uint32_t>(Pid - N5);
        const int K = static_cast<int>(Rnd(Ui, 1u) * static_cast<float>(NP));
        const float U = Lerp(0.45f, 1.0f, std::sqrt(Rnd(Ui, 2u)));
        float V = Rnd(Ui, 3u) < 0.5f ? -1.0f : 1.0f;
        if (U > 0.92f) V *= Rnd(Ui, 4u);
        const float Age = Fract(Rnd(Ui, 5u) + Fc.Ut * (0.05f + 0.06f * Rnd(Ui, 6u)));
        const V3 E = S3Petal(Fc, K, U, V);
        const V3 Curl = { Snoise(E * 1.2f + 3.0f + Fc.Ut * 0.04f), Snoise(E * 1.2f + 11.0f + Fc.Ut * 0.04f), Snoise(E * 1.2f + 19.0f) };
        const V3 Drift = Curl * 0.55f + V3 { 0.0f, 0.6f, 0.0f };
        A = E + Drift * Age; B = E + Drift * std::max(Age - 0.035f, 0.0f);
        const V3 Base = Lerp(V3 { 0.6f, 1.0f, 0.8f }, Green, Age) * (std::pow(1.0f - Age, 2.0f) * Smoothstep(0.0f, 0.04f, Age) * 0.8f);
        Col0 = Base; Col1 = Base * 0.4f; Wid = 0.007f;
        return;
    }
    Col0 = {}; Col1 = {}; A = {}; B = {}; Wid = 0.0f;
}

// ============================================================================================================
// Scene 4: Silk
// ============================================================================================================
V3 S4SilkF(float U, float V, float Ut)
{
    const float X = (U - 0.5f) * 8.4f;
    const float Tw = 1.35f * std::sin(0.55f * X + 0.32f * Ut) + 0.75f * std::sin(1.2f * X - 0.24f * Ut + 1.0f);
    const float W = 0.62f + 0.24f * std::sin(0.8f * X + 0.2f * Ut + 2.0f);
    const V3 C = { X, 0.38f * std::sin(0.72f * X + 0.42f * Ut) + 0.12f * std::sin(1.9f * X - 0.3f * Ut), 0.5f * std::sin(0.48f * X - 0.28f * Ut) };
    const V3 Bn = { 0.0f, std::cos(Tw), std::sin(Tw) };
    const V3 Nn = { 0.0f, -std::sin(Tw), std::cos(Tw) };
    const float Fold = 0.15f * std::sin(V * 3.3f + X * 1.7f - Ut * 0.55f) + 0.24f * Snoise({ X * 0.65f, V * 1.25f, Ut * 0.11f });
    return C + Bn * (V * W) + Nn * (Fold * (0.35f + 0.65f * std::fabs(V)));
}
V3 S4Sheen(const FrameContext& Fc, V3 P, V3 N, float U, float V, float& Lum)
{
    const V3 Vdir = Norm(Fc.Cam - P);
    float Nv = Dot(N, Vdir);
    if (Nv < 0.0f) { N = -N; Nv = -Nv; }
    const float F = 1.0f - Nv;
    const V3 L = Norm({ -0.45f, 0.8f, 0.45f });
    const float Diff = std::max(Dot(N, L), 0.0f);
    const float Spec = std::pow(std::max(Dot(Reflect(-L, N), Vdir), 0.0f), 22.0f);
    const float X = (U - 0.5f) * 8.4f;
    const float H = F * 0.95f + 0.22f * Snoise({ X * 0.3f, V * 0.9f, Fc.Ut * 0.05f }) + 0.12f * V;
    V3 C = Lerp(V3 { 1.0f, 0.52f, 0.16f }, V3 { 1.0f, 0.36f, 0.55f }, Smoothstep(0.12f, 0.42f, H));
    C = Lerp(C, V3 { 0.32f, 0.42f, 1.0f }, Smoothstep(0.42f, 0.75f, H));
    C = Lerp(C, V3 { 0.55f, 0.85f, 1.0f }, Smoothstep(0.78f, 1.1f, H));
    Lum = 0.06f + 0.55f * Diff + 0.9f * Spec + 0.7f * std::pow(F, 3.0f);
    return C;
}
void S4Seg(const FrameContext& Fc, int Pid, V3& A, V3& B, V3& Col0, V3& Col1, float& Wid)
{
    const int VL = Fc.C.A, SL = Fc.C.B, ND = Fc.C.C;
    if (Pid < VL * SL)
    {
        const int L = Pid / SL, J = Pid - L * SL;
        const uint32_t Ul = static_cast<uint32_t>(L);
        const float Rs = Rnd(Ul, 1u);
        const float V = ((static_cast<float>(L) + Rnd(Ul, 2u)) / static_cast<float>(VL)) * 2.0f - 1.0f;
        const float U0 = static_cast<float>(J) / static_cast<float>(SL), U1 = static_cast<float>(J + 1) / static_cast<float>(SL);
        A = S4SilkF(U0, V, Fc.Ut); B = S4SilkF(U1, V, Fc.Ut);
        const float Edge = Smoothstep(1.0f, 0.86f, std::fabs(V));
        auto EvalCol = [&](float Ue, V3 Pe)
        {
            constexpr float E = 0.003f;
            const V3 N = Norm(Cross(S4SilkF(Ue + E, V, Fc.Ut) - S4SilkF(Ue - E, V, Fc.Ut),
                                    S4SilkF(Ue, V + E, Fc.Ut) - S4SilkF(Ue, V - E, Fc.Ut)));
            float Lum = 0.0f;
            const V3 C = S4Sheen(Fc, Pe, N, Ue, V, Lum);
            const float X = (Ue - 0.5f) * 8.4f;
            const float Soft = 0.78f + 0.22f * Snoise({ X * 0.35f, V * 1.4f, Fc.Ut * 0.05f });
            const float Ends = Smoothstep(0.0f, 0.1f, Ue) * Smoothstep(1.0f, 0.9f, Ue);
            return C * (Lum * Soft * (0.85f + 0.15f * Rs) * (0.35f + 0.65f * Edge) * Ends * 0.5f);
        };
        Col0 = EvalCol(U0, A); Col1 = EvalCol(U1, B);
        Wid = 0.0032f + 0.0018f * Rs;
        return;
    }
    const int I = Pid - VL * SL;
    if (I < ND)
    {
        const uint32_t Ui = static_cast<uint32_t>(I);
        const float U = Rnd(Ui, 1u);
        const bool Shed = Rnd(Ui, 2u) < 0.6f;
        const float V = Shed ? (Rnd(Ui, 3u) < 0.5f ? -1.0f : 1.0f) * (0.96f + 0.04f * Rnd(Ui, 4u)) : Rnd(Ui, 4u) * 2.0f - 1.0f;
        V3 P = S4SilkF(U, V, Fc.Ut);
        constexpr float E = 0.004f;
        const V3 N = Norm(Cross(S4SilkF(U + E, V, Fc.Ut) - P, S4SilkF(U, V + E, Fc.Ut) - P));
        float Lum = 0.0f;
        const V3 C = S4Sheen(Fc, P, N, U, V, Lum);
        float Age = Fract(Rnd(Ui, 5u) + Fc.Ut * 0.07f * (0.5f + Rnd(Ui, 6u)));
        if (Shed)
        {
            const V3 Drift = { Snoise(P * 0.8f + 3.0f + Fc.Ut * 0.04f) * 0.9f,
                               Snoise(P * 0.8f + 11.0f + Fc.Ut * 0.04f) * 0.9f,
                               Snoise(P * 0.8f + 19.0f) * 0.9f };
            P = P + (Drift + V3 { -0.25f, 0.15f, 0.0f } + N * (SignF(V) * 0.3f)) * Age;
        }
        else { P = P + N * (0.03f * (Rnd(Ui, 7u) - 0.5f)); Age = 0.3f; }
        A = P; B = P;
        const float Tw = 0.5f + 0.5f * std::sin(Fc.Ut * 3.0f + Rnd(Ui, 8u) * 40.0f);
        Col0 = C * ((0.25f + Lum) * (1.0f - Age) * (0.4f + 0.6f * Tw) * (Shed ? 0.7f : 0.45f) * Smoothstep(0.0f, 0.1f, U) * Smoothstep(1.0f, 0.9f, U));
        Col1 = Col0;
        Wid = 0.007f + 0.01f * std::pow(Rnd(Ui, 9u), 2.0f);
        return;
    }
    Col0 = {}; Col1 = {}; A = {}; B = {}; Wid = 0.0f;
}

// ============================================================================================================
// Scenes 5..8: Flower scenes (Rose, Tulips, Lilies, Cherry)
// ============================================================================================================
struct FlowerMeta
{
    int NF, NPET, NST, NLF, NSTA;
    float TrailK, DustK, RimK, Anther, MoteDir;
    bool ShedDot;
    V3 StemC, LeafC, MoteBox, MoteO, MoteC1, MoteC2;
};

constexpr FlowerMeta kFlowerMeta[4] = {
    // Rose (Sc=4)
    { 3, 30, 3, 6, 0, 0.6f, 0.5f, 0.36f, 0.02f, 1.0f, false,
      { 0.15f, 0.95f, 0.65f }, { 0.15f, 0.95f, 0.65f },
      { 10.0f, 6.0f, 7.0f }, { 0.0f, 0.2f, -0.5f }, { 1.0f, 0.75f, 0.4f }, { 1.0f, 0.5f, 0.7f } },
    // Tulips (Sc=5)
    { 5, 6, 5, 10, 6, 0.55f, 0.42f, 0.28f, 0.018f, 1.0f, false,
      { 0.3f, 0.95f, 0.45f }, { 0.32f, 0.95f, 0.5f },
      { 11.0f, 6.0f, 7.0f }, { 0.0f, 0.0f, -0.8f }, { 1.0f, 0.85f, 0.45f }, { 0.6f, 1.0f, 0.8f } },
    // Lilies (Sc=6)
    { 3, 6, 3, 12, 7, 0.55f, 0.4f, 0.3f, 0.03f, 1.0f, false,
      { 0.25f, 0.95f, 0.5f }, { 0.28f, 0.95f, 0.5f },
      { 10.0f, 6.0f, 7.0f }, { 0.0f, 0.2f, -0.5f }, { 1.0f, 0.6f, 0.35f }, { 1.0f, 0.85f, 0.95f } },
    // Cherry (Sc=7)
    { 28, 5, 4, 8, 8, 0.55f, 0.45f, 0.34f, 0.014f, -1.0f, true,
      { 0.85f, 0.5f, 0.4f }, { 0.4f, 0.95f, 0.55f },
      { 11.0f, 6.0f, 7.0f }, { 0.0f, 0.0f, -0.5f }, { 1.0f, 0.6f, 0.8f }, { 1.0f, 0.85f, 0.9f } },
};

inline int FlowerTotal(const FlowerMeta& K, const SceneCounts& C)
{
    const int nP = K.NF * K.NPET;
    return nP * C.A * 18 + nP * C.B * 16 + C.C + nP * 3 * 36 + nP * C.D * 10 +
           K.NF * K.NSTA * 15 + K.NST * C.G * 60 + K.NST * C.G * 3 * 8 + K.NLF * 16 * 16 * 2 + C.E + C.F;
}

// ---- Rose geometry ----
inline V3 RoseC(int R) { return R == 0 ? V3 { -0.35f, 0.25f, 0.0f } : (R == 1 ? V3 { 2.4f, -0.45f, -1.3f } : V3 { -2.8f, -0.6f, -1.0f }); }
inline float RoseS(int R) { return R == 0 ? 1.0f : (R == 1 ? 0.68f : 0.5f); }
inline float RoseOpen(int R) { return R == 0 ? 1.0f : (R == 1 ? 0.8f : 0.34f); }
inline V3 RoseX(int R, V3 P, float Ut)
{
    const float Fr = static_cast<float>(R);
    const float Bq = 0.85f + 0.07f * std::sin(Ut * 0.2f + Fr * 2.0f);
    const float G = 0.1f * std::sin(Ut * 0.15f + Fr * 1.7f) + (R == 1 ? -0.25f : (R == 2 ? 0.3f : 0.0f));
    return RoseC(R) + RotZ(RotX(P * RoseS(R), Bq), G);
}
V3 RosePetalP(int R, int I, float U, float V, float Ut)
{
    const float Ti = (static_cast<float>(I) + 0.5f) / 30.0f, Fr = static_cast<float>(R);
    const float Op = RoseOpen(R) * (0.86f + 0.14f * std::sin(Ut * 0.17f - Ti * 2.5f + Fr * 1.7f));
    const float Phi = static_cast<float>(I) * 2.39996f + Fr * 1.3f + Ut * 0.02f * (R == 1 ? -1.0f : 1.0f);
    U *= 1.0f - 0.2f * V * V;
    const float L = 0.42f + 0.7f * std::pow(Ti, 0.8f);
    const float Th = Lerp(0.05f, 0.98f, std::pow(Ti, 1.6f) * Op);
    const float Curl = Smoothstep(0.25f, 1.0f, Ti) * Op;
    const float Am = Th + Curl * U * U * 0.62f;
    const float Ah = Lerp(1.55f, 0.78f, std::pow(Ti, 0.8f)) * (0.42f + 0.58f * Smoothstep(0.0f, 0.65f, U));
    const float Ruffle = (0.02f * std::sin(V * 7.0f + U * 5.0f + Ut * 0.5f + static_cast<float>(I)) +
                          0.01f * std::sin(V * 15.0f - Ut * 0.7f)) * U * (0.3f + Ti);
    const float Rho = 0.012f + 0.11f * Ti * Op + std::sin(Am) * U * L + Curl * 0.12f * V * V * U * U + Ruffle;
    const float Y = std::cos(Am) * U * L - Curl * 0.05f * V * V * U * U;
    const float Ang = Phi + V * Ah;
    return RoseX(R, { std::cos(Ang) * Rho, Y, std::sin(Ang) * Rho }, Ut);
}
V3 RosePetalCol(int R, int I, float U, float Rim)
{
    const float Ti = (static_cast<float>(I) + 0.5f) / 30.0f;
    const V3 Deep = (R == 2) ? V3 { 0.55f, 0.08f, 0.6f } : V3 { 0.85f, 0.06f, 0.32f };
    const V3 Pink = { 1.0f, 0.36f, 0.58f }, Pale = { 1.0f, 0.78f, 0.86f };
    return Lerp(Lerp(Deep, Pink, Smoothstep(0.0f, 0.8f, U)), Pale, Rim) * (1.0f + 0.35f * (1.0f - Ti));
}
V3 RoseStemP(int R, float S, float Ut)
{
    const float Fr = static_cast<float>(R);
    const V3 Top = RoseX(R, { 0.0f, -0.05f, 0.0f }, Ut);
    const V3 P2 = RoseX(R, { 0.12f * std::sin(Fr * 2.0f + 1.0f), -1.5f, 0.0f }, Ut);
    const V3 P1 = { Top.X + (R == 1 ? -0.6f : 0.5f), -3.0f, Top.Z + 0.4f };
    const V3 P0 = { Top.X + (R == 2 ? 0.5f : 0.2f), -4.9f, Top.Z + 0.7f };
    return Bez3(P0, P1, P2, Top, S) + V3 { 0.08f * std::sin(Ut * 0.3f + S * 3.0f + Fr), 0.0f, 0.05f * std::cos(Ut * 0.25f + S * 2.0f) } * S;
}
inline float RoseStemR(int R, float S) { return 0.058f * RoseS(R) * (1.0f - 0.35f * S); }
V3 RoseLeafP(int Lf, float U, float V, float Ut)
{
    const int R = Lf / 2, L = Lf - R * 2;
    const float Sc = RoseS(R), Side = (L == 0 ? 1.0f : -1.0f) * (R == 1 ? -1.0f : 1.0f), Sl = (L == 0 ? 0.48f : 0.66f);
    const V3 Base = RoseStemP(R, Sl, Ut), Y = { 0.0f, 1.0f, 0.0f };
    const V3 Dir = Norm({ Side, 0.5f + 0.08f * std::sin(Ut * 0.4f + static_cast<float>(R + L)), 0.35f });
    const V3 Perp = Norm(Cross(Dir, Y)), Up = Norm(Cross(Perp, Dir));
    const float Ll = 0.8f * Sc, W = 0.3f * Sc * std::pow(std::sin(kPi * U), 0.8f) * (1.0f - 0.3f * U);
    const float Flutter = 0.04f * std::sin(Ut * 0.9f + U * 4.0f + static_cast<float>(L) * 2.0f) * U;
    return Base + Dir * (U * Ll) + Perp * (V * W) + Up * (std::fabs(V) * W * 0.4f + Flutter) - Y * (0.3f * U * U * Ll);
}

// ---- Tulips geometry ----
inline V3 TulC(int F) { const float Fr = static_cast<float>(F); return { -3.3f + 1.65f * Fr, -0.25f + 0.3f * std::sin(Fr * 2.3f + 0.5f), (F == 2) ? 0.3f : -0.5f * std::fabs(std::sin(Fr * 1.7f)) }; }
inline float TulS(int F) { return 0.8f + 0.13f * std::sin(static_cast<float>(F) * 3.1f); }
inline V3 TulX(int F, V3 P, float Ut)
{
    const float Fr = static_cast<float>(F);
    const float Bq = 0.3f + 0.05f * std::sin(Ut * 0.3f + Fr), G = -0.07f * (Fr - 2.0f) + 0.07f * std::sin(Ut * 0.35f + Fr * 1.3f);
    return TulC(F) + RotZ(RotX(P * TulS(F), Bq), G);
}
V3 TulPetalP(int F, int I, float U, float V, float Ut)
{
    const float Fr = static_cast<float>(F), W = (I < 3) ? 0.0f : 1.0f;
    const int K = (I < 3) ? I : (I - 3);
    const float Op = 0.12f + 0.12f * std::sin(Ut * 0.16f + Fr * 1.9f);
    const float Phi = static_cast<float>(K) * kTau / 3.0f + W * kPi / 3.0f + Fr * 0.9f;
    const float Uu = U * (1.0f - 0.3f * std::pow(std::fabs(V), 1.6f));
    const float L = 1.0f - 0.06f * W;
    float Rho = L * ((0.04f + 0.36f * std::pow(std::sin(kPi * (0.06f + 0.74f * Uu)), 0.9f)) * (1.0f - 0.1f * W) + Op * Uu * Uu * Uu * 0.55f);
    Rho += 0.012f * std::sin(V * 6.0f + Ut * 0.6f + static_cast<float>(I)) * Uu;
    const float Ah = kPi / 3.0f * (1.12f - 0.12f * W) * (0.45f + 0.55f * Smoothstep(0.0f, 0.3f, Uu));
    const float Ang = Phi + V * Ah;
    return TulX(F, { std::cos(Ang) * Rho, Uu * L - 0.05f, std::sin(Ang) * Rho }, Ut);
}
inline V3 TulPal(int F)
{
    if (F == 0) return { 1.0f, 0.1f, 0.16f };
    if (F == 1) return { 1.0f, 0.42f, 0.06f };
    if (F == 2) return { 1.0f, 0.18f, 0.52f };
    if (F == 3) return { 1.0f, 0.75f, 0.12f };
    return { 0.72f, 0.25f, 1.0f };
}
inline V3 TulPetalCol(int F, int I, float U, float Rim)
{
    const V3 C = Lerp(V3 { 1.0f, 0.85f, 0.3f }, TulPal(F), Smoothstep(0.0f, 0.25f, U));
    return Lerp(C, Lerp(C, V3 { 1.0f, 0.95f, 0.9f }, 0.5f), Rim) * (I < 3 ? 1.0f : 0.8f);
}
inline V3 TulStamenP(int F, int J, float S, float Ut)
{
    const float A = static_cast<float>(J) * kTau / 6.0f;
    return TulX(F, { std::cos(A) * 0.08f * S, 0.4f * S, std::sin(A) * 0.08f * S }, Ut);
}
inline V3 TulStamenCol(float S) { return Lerp(V3 { 0.5f, 0.35f, 1.0f }, V3 { 1.0f, 0.8f, 0.3f }, S); }
V3 TulStemP(int K, float S, float Ut)
{
    const float Fr = static_cast<float>(K);
    const V3 Top = TulX(K, { 0.0f, -0.05f, 0.0f }, Ut), P2 = TulX(K, { 0.0f, -1.3f, 0.0f }, Ut);
    const V3 P1 = { Top.X * 0.92f + 0.2f * std::sin(Fr * 2.0f), -3.0f, Top.Z + 0.2f };
    const V3 P0 = { Top.X * 0.85f, -5.0f, Top.Z + 0.3f };
    return Bez3(P0, P1, P2, Top, S);
}
inline float TulStemR(int K, float S) { return 0.036f * TulS(K) * (1.0f - 0.3f * S); }
V3 TulLeafP(int L, float U, float V, float Ut)
{
    const int F = L / 2, Ll = L - F * 2;
    const float Side = (Ll == 0 ? 1.0f : -1.0f), Sc = TulS(F);
    const V3 Base = TulStemP(F, 0.28f + 0.1f * static_cast<float>(Ll), Ut);
    const V3 Dir = Norm({ Side * 0.42f, 1.0f, 0.3f }), Perp = Norm(Cross(Dir, { 0.0f, 0.0f, 1.0f })), Up = Norm(Cross(Perp, Dir));
    const float Llen = 2.3f * Sc, W = 0.26f * Sc * std::pow(std::sin(kPi * U), 0.7f) * (1.0f - 0.3f * U);
    const float Flutter = 0.05f * std::sin(Ut * 0.7f + U * 3.0f + static_cast<float>(L) * 1.7f) * U;
    return Base + Dir * (U * Llen) + Perp * (V * W) + Up * (std::fabs(V) * W * 0.5f + Flutter) +
           V3 { Side * 0.35f, -0.5f, 0.0f } * (U * U * Llen * 0.6f);
}

// ---- Lilies geometry ----
inline V3 LilC(int R) { return R == 0 ? V3 { -0.5f, 0.15f, 0.0f } : (R == 1 ? V3 { 2.5f, -0.35f, -1.2f } : V3 { -3.0f, -0.4f, -1.1f }); }
inline float LilS(int R) { return R == 0 ? 1.0f : (R == 1 ? 0.74f : 0.6f); }
inline float LilOpen(int R) { return R == 0 ? 1.0f : (R == 1 ? 0.85f : 0.22f); }
inline V3 LilX(int R, V3 P, float Ut)
{
    const float Fr = static_cast<float>(R);
    const float Bq = 0.8f + 0.07f * std::sin(Ut * 0.2f + Fr * 2.0f);
    const float G = 0.08f * std::sin(Ut * 0.15f + Fr * 1.7f) + (R == 1 ? -0.3f : (R == 2 ? 0.3f : 0.0f));
    return LilC(R) + RotZ(RotX(P * LilS(R), Bq), G);
}
inline float LilAm(int F, int I, float U, float Ut)
{
    const float Op = LilOpen(F) * (0.88f + 0.12f * std::sin(Ut * 0.18f + static_cast<float>(F) * 1.3f + static_cast<float>(I) * 0.4f));
    return Lerp(0.1f, 0.4f + 1.9f * Smoothstep(0.15f, 1.0f, U), Op);
}
V3 LilPetalP(int F, int I, float U, float V, float Ut)
{
    const float W = static_cast<float>(I - (I / 2) * 2), L = 1.25f - 0.08f * W;
    const float Phi = static_cast<float>(I) * kTau / 6.0f + static_cast<float>(F) * 0.7f;
    V2 Q = { 0.03f, 0.0f };
    const float Du = U / 7.0f;
    for (int K = 0; K < 7; ++K)
    {
        const float Am = LilAm(F, I, (static_cast<float>(K) + 0.5f) * Du, Ut);
        Q.X += std::sin(Am) * Du * L;
        Q.Y += std::cos(Am) * Du * L;
    }
    const float AmE = LilAm(F, I, U, Ut);
    const V3 R = { std::cos(Phi), 0.0f, std::sin(Phi) }, Tn = { -std::sin(Phi), 0.0f, std::cos(Phi) }, Y = { 0.0f, 1.0f, 0.0f };
    const V3 Nr = R * std::cos(AmE) - Y * std::sin(AmE);
    const float Wdt = 0.24f * L * (1.0f - 0.35f * W) * std::pow(std::sin(kPi * std::min(U * 0.96f + 0.04f, 1.0f)), 0.75f) * (1.0f - 0.2f * U);
    const float Wave = 0.035f * std::sin(U * 22.0f + Ut * 0.7f + static_cast<float>(I)) * std::pow(std::fabs(V), 4.0f) * U;
    return LilX(F, R * Q.X + Y * Q.Y + Tn * (V * Wdt) + Nr * (0.35f * std::fabs(V) * Wdt + Wave), Ut);
}
inline V3 LilPetalCol(int F, float U, float Rim)
{
    const V3 Mag = (F == 2) ? V3 { 1.0f, 0.55f, 0.75f } : V3 { 1.0f, 0.1f, 0.42f }, Pale = { 1.0f, 0.86f, 0.93f };
    const V3 C = Lerp(Mag, Pale, std::max(Rim, Smoothstep(0.7f, 1.0f, U) * 0.6f));
    return Lerp(V3 { 0.6f, 1.0f, 0.5f }, C, Smoothstep(0.0f, 0.18f, U));
}
V3 LilStamenP(int F, int J, float S, float Ut)
{
    const float Op = Lerp(0.35f, 1.0f, LilOpen(F)), A = static_cast<float>(J) * kTau / 6.0f + 0.5f + static_cast<float>(F) * 0.7f;
    const V3 R = { std::cos(A), 0.0f, std::sin(A) };
    if (J == 6) return LilX(F, { 0.05f * S, 1.0f * S * Op, 0.03f * std::sin(S * 3.0f) }, Ut);
    return LilX(F, R * (0.03f + 0.42f * S * Op) + V3 { 0.0f, (0.95f * S - 0.25f * S * S) * Op, 0.0f }, Ut);
}
inline V3 LilStamenCol(float S) { return Lerp(V3 { 0.6f, 1.0f, 0.6f }, V3 { 1.0f, 0.35f, 0.08f }, Smoothstep(0.75f, 1.0f, S)); }
V3 LilStemP(int R, float S, float Ut)
{
    const float Fr = static_cast<float>(R);
    const V3 Top = LilX(R, { 0.0f, -0.05f, 0.0f }, Ut), P2 = LilX(R, { 0.1f * std::sin(Fr * 2.0f + 1.0f), -1.5f, 0.0f }, Ut);
    const V3 P1 = { Top.X + (R == 1 ? -0.6f : 0.5f), -3.0f, Top.Z + 0.4f };
    const V3 P0 = { Top.X + (R == 2 ? 0.5f : 0.2f), -4.9f, Top.Z + 0.7f };
    return Bez3(P0, P1, P2, Top, S) + V3 { 0.08f * std::sin(Ut * 0.3f + S * 3.0f + Fr), 0.0f, 0.05f * std::cos(Ut * 0.25f + S * 2.0f) } * S;
}
inline float LilStemR(int R, float S) { return 0.04f * LilS(R) * (1.0f - 0.35f * S); }
V3 LilLeafP(int L, float U, float V, float Ut)
{
    const int F = L / 4, K = L - F * 4;
    const float Sc = LilS(F), A = static_cast<float>(K) * 2.2f + static_cast<float>(F);
    const V3 Base = LilStemP(F, 0.3f + 0.13f * static_cast<float>(K), Ut), Y = { 0.0f, 1.0f, 0.0f };
    const V3 Dir = Norm({ std::cos(A) * 0.9f, 0.55f, std::sin(A) * 0.5f + 0.35f }), Perp = Norm(Cross(Dir, Y)), Up = Norm(Cross(Perp, Dir));
    const float Ll = 0.8f * Sc, W = 0.11f * Sc * std::pow(std::sin(kPi * U), 0.8f);
    const float Flutter = 0.03f * std::sin(Ut * 0.9f + U * 4.0f + static_cast<float>(L)) * U;
    return Base + Dir * (U * Ll) + Perp * (V * W) + Up * (std::fabs(V) * W * 0.4f + Flutter) - Y * (0.28f * U * U * Ll);
}

// ---- Cherry geometry ----
inline V3 CherryMainB(float S) { return Bez3({ -6.2f, -2.6f, -0.8f }, { -3.0f, -1.0f, 0.3f }, { 0.2f, 0.2f, -0.2f }, { 4.6f, 1.3f, -1.0f }, S); }
V3 CherryStemP(int K, float S, float Ut)
{
    const V3 Sway = { 0.0f, 0.05f * std::sin(Ut * 0.35f + S * 2.0f + static_cast<float>(K)), 0.04f * std::cos(Ut * 0.3f + S * 2.5f) };
    if (K == 0) return CherryMainB(S) + Sway * S;
    const float Sk = (K == 1) ? 0.38f : ((K == 2) ? 0.6f : 0.8f);
    const V3 O = CherryMainB(Sk) + Sway * Sk;
    const V3 E = (K == 1) ? V3 { -0.9f, 1.9f, 0.5f } : ((K == 2) ? V3 { 1.3f, -1.3f, 0.7f } : V3 { 1.5f, 1.4f, 0.5f });
    return Bez3(O, O + E * 0.35f + V3 { 0.0f, 0.0f, 0.2f }, O + E * 0.75f + V3 { 0.15f, -0.1f, 0.0f }, O + E, S) + Sway * (S * 1.5f);
}
inline float CherryStemR(int K, float S) { return (K == 0) ? (0.075f * (1.0f - 0.55f * S) + 0.012f) : (0.035f * (1.0f - 0.7f * S) + 0.008f); }
inline V3 CherryCbC(int F, float Ut)
{
    const uint32_t Uf = static_cast<uint32_t>(F);
    const int K = F - (F / 4) * 4;
    const float S = (K == 0 ? 0.22f + 0.76f * Rnd(Uf, 21u) : 0.3f + 0.7f * Rnd(Uf, 21u));
    const V3 R3 = Rnd3(Uf, 22u);
    return CherryStemP(K, S, Ut) + V3 { (R3.X - 0.5f) * 0.32f, (R3.Y - 0.5f) * 0.32f, (R3.Z - 0.5f) * 0.25f + 0.1f };
}
inline V3 CherryCbN(int F) { const V3 R3 = Rnd3(static_cast<uint32_t>(F), 25u); return Norm((R3 - V3 { 0.5f, 0.5f, 0.5f }) * 1.6f + V3 { 0.0f, 0.25f, 1.0f }); }
inline float CherryCbS(int F) { return 0.27f + 0.11f * Rnd(static_cast<uint32_t>(F), 28u); }
V3 CherryPetalP(int F, int I, float U, float V, float Ut)
{
    const V3 C = CherryCbC(F, Ut), N = CherryCbN(F), X = Norm(Cross(N, { 0.0f, 1.0f, 0.0f })), Yv = Cross(X, N);
    const float Sc = CherryCbS(F), Fr = static_cast<float>(F);
    const float Uu = U * (1.0f - 0.14f * std::exp(-V * V * 30.0f) - 0.12f * V * V);
    const float Phi = static_cast<float>(I) * kTau / 5.0f + Fr * 1.37f + 0.1f * std::sin(Ut * 0.3f + Fr);
    const float Op = 0.85f + 0.15f * std::sin(Ut * 0.25f + Fr * 2.1f);
    const float Am = Lerp(0.55f, 1.25f, Op) + 0.25f * Uu - 0.07f * std::sin(Ut * 1.1f + Fr + static_cast<float>(I)) * Uu;
    const float Ah = 0.62f * (0.35f + 0.65f * Smoothstep(0.0f, 0.55f, Uu));
    const float Ang = Phi + V * Ah, Rho = 0.06f + std::sin(Am) * Uu, H = std::cos(Am) * Uu;
    return C + ((X * std::cos(Ang) + Yv * std::sin(Ang)) * Rho + N * H) * Sc;
}
inline V3 CherryPetalCol(int F, float U, float Rim)
{
    const V3 C = Lerp(V3 { 1.0f, 0.22f, 0.55f }, V3 { 1.0f, 0.76f, 0.87f }, Smoothstep(0.05f, 0.6f, U));
    return Lerp(C, V3 { 1.0f, 0.92f, 0.96f }, Rim * 0.7f) * (0.75f + 0.3f * Rnd(static_cast<uint32_t>(F), 30u));
}
V3 CherryStamenP(int F, int J, float S, float Ut)
{
    const V3 C = CherryCbC(F, Ut), N = CherryCbN(F), X = Norm(Cross(N, { 0.0f, 1.0f, 0.0f })), Yv = Cross(X, N);
    const float A = static_cast<float>(J) * kTau / 8.0f + static_cast<float>(F);
    return C + (N * std::cos(0.5f) + (X * std::cos(A) + Yv * std::sin(A)) * std::sin(0.5f)) * (S * 0.6f * CherryCbS(F));
}
inline V3 CherryStamenCol(float S) { return Lerp(V3 { 1.0f, 0.45f, 0.7f }, V3 { 1.0f, 0.85f, 0.35f }, S); }
V3 CherryLeafP(int L, float U, float V, float Ut)
{
    const uint32_t Ul = static_cast<uint32_t>(L);
    const int K = 1 + L - (L / 3) * 3;
    const V3 Base = CherryStemP(K, 0.5f + 0.45f * Rnd(Ul, 40u), Ut), Y = { 0.0f, 1.0f, 0.0f };
    const V3 Dir = Norm(Rnd3(Ul, 41u) - V3 { 0.5f, 0.5f, 0.5f } + V3 { 0.3f, 0.3f, 0.6f });
    const V3 Perp = Norm(Cross(Dir, Y)), Up = Norm(Cross(Perp, Dir));
    const float Ll = 0.5f, W = 0.17f * std::pow(std::sin(kPi * U), 0.8f);
    return Base + Dir * (U * Ll) + Perp * (V * W) + Up * (std::fabs(V) * W * 0.4f + 0.03f * std::sin(Ut * 1.1f + U * 4.0f + static_cast<float>(L)) * U);
}

// Unified Flower dispatcher
inline V3 FlPetalP(uint32_t Sc, int F, int I, float U, float V, float Ut)
{
    if (Sc == 4u) return RosePetalP(F, I, U, V, Ut);
    if (Sc == 5u) return TulPetalP(F, I, U, V, Ut);
    if (Sc == 6u) return LilPetalP(F, I, U, V, Ut);
    return CherryPetalP(F, I, U, V, Ut);
}
inline V3 FlPetalCol(uint32_t Sc, int F, int I, float U, float Rim)
{
    if (Sc == 4u) return RosePetalCol(F, I, U, Rim);
    if (Sc == 5u) return TulPetalCol(F, I, U, Rim);
    if (Sc == 6u) return LilPetalCol(F, U, Rim);
    return CherryPetalCol(F, U, Rim);
}
inline V3 FlStamenP(uint32_t Sc, int F, int J, float S, float Ut)
{
    if (Sc == 5u) return TulStamenP(F, J, S, Ut);
    if (Sc == 6u) return LilStamenP(F, J, S, Ut);
    if (Sc == 7u) return CherryStamenP(F, J, S, Ut);
    return {};
}
inline V3 FlStamenCol(uint32_t Sc, float S)
{
    if (Sc == 5u) return TulStamenCol(S);
    if (Sc == 6u) return LilStamenCol(S);
    if (Sc == 7u) return CherryStamenCol(S);
    return {};
}
inline V3 FlStemP(uint32_t Sc, int K, float S, float Ut)
{
    if (Sc == 4u) return RoseStemP(K, S, Ut);
    if (Sc == 5u) return TulStemP(K, S, Ut);
    if (Sc == 6u) return LilStemP(K, S, Ut);
    return CherryStemP(K, S, Ut);
}
inline float FlStemR(uint32_t Sc, int K, float S)
{
    if (Sc == 4u) return RoseStemR(K, S);
    if (Sc == 5u) return TulStemR(K, S);
    if (Sc == 6u) return LilStemR(K, S);
    return CherryStemR(K, S);
}
inline V3 FlLeafP(uint32_t Sc, int L, float U, float V, float Ut)
{
    if (Sc == 4u) return RoseLeafP(L, U, V, Ut);
    if (Sc == 5u) return TulLeafP(L, U, V, Ut);
    if (Sc == 6u) return LilLeafP(L, U, V, Ut);
    return CherryLeafP(L, U, V, Ut);
}
inline V3 FlFibreAt(uint32_t Sc, int K, int F, int SF, float S, float Ut)
{
    const V3 C = FlStemP(Sc, K, S, Ut);
    const V3 T = Norm(FlStemP(Sc, K, std::min(S + 0.01f, 1.0f), Ut) - FlStemP(Sc, K, std::max(S - 0.01f, 0.0f), Ut));
    const V3 Ref = std::fabs(T.Z) < 0.9f ? V3 { 0.0f, 0.0f, 1.0f } : V3 { 1.0f, 0.0f, 0.0f };
    const V3 N = Norm(Cross(T, Ref)), B = Cross(T, N);
    const float Ang = static_cast<float>(F) / static_cast<float>(SF) * kTau + S * 5.0f + static_cast<float>(K) * 1.7f;
    return C + (N * std::cos(Ang) + B * std::sin(Ang)) * (FlStemR(Sc, K, S) * (0.75f + 0.25f * std::sin(static_cast<float>(F) * 2.7f)));
}
inline V2 RimUV(float T, float Inset)
{
    const V2 Q = (T < 0.35f) ? V2 { T / 0.35f, -1.0f }
                             : ((T < 0.65f) ? V2 { 1.0f, (T - 0.35f) / 0.3f * 2.0f - 1.0f }
                                            : V2 { 1.0f - (T - 0.65f) / 0.35f, 1.0f });
    return Q * Inset;
}
inline V3 FlShedDrift(uint32_t Sc, V3 E, float Ut)
{
    if (Sc == 7u)
        return V3 { Snoise(E * 0.8f + 3.0f + Ut * 0.05f), Snoise(E * 0.8f + 11.0f + Ut * 0.05f), Snoise(E * 0.8f + 19.0f) } * 0.8f + V3 { 0.9f, -1.6f, 0.3f };
    const float K = (Sc == 5u) ? 0.3f : 0.35f;
    const float UpY = (Sc == 5u) ? 0.35f : 0.4f;
    return V3 { Snoise(E * 1.1f + 3.0f + Ut * 0.04f), Snoise(E * 1.1f + 11.0f + Ut * 0.04f), Snoise(E * 1.1f + 19.0f) } * K + V3 { 0.0f, UpY, 0.0f };
}
inline V3 FlShedCol(uint32_t Sc, int F, float Age)
{
    if (Sc == 4u) return Lerp(V3 { 1.0f, 0.55f, 0.75f }, V3 { 1.0f, 0.8f, 0.45f }, Age);
    if (Sc == 5u) return Lerp(TulPal(F), V3 { 1.0f, 0.85f, 0.45f }, Age);
    if (Sc == 6u) return Lerp(V3 { 1.0f, 0.6f, 0.8f }, V3 { 1.0f, 0.55f, 0.25f }, Age);
    return Lerp(V3 { 1.0f, 0.6f, 0.8f }, V3 { 1.0f, 0.8f, 0.9f }, Age);
}

void FlowerSeg(const FrameContext& Fc, int Pid, V3& A, V3& B, V3& Col0, V3& Col1, float& Wid)
{
    const FlowerMeta& M = kFlowerMeta[Fc.Sc - 4u];
    constexpr int SG = 18, RLN = 3, RSG = 36, SSG = 60, STP = 3, LL = 16, LSG = 16;
    const int LG = Fc.C.A, LT = Fc.C.B, ND = Fc.C.C, RTP = Fc.C.D, NE = Fc.C.E, NM = Fc.C.F, SF = Fc.C.G;
    const int NP = M.NF * M.NPET;
    const int N0 = NP * LG * SG;
    const int N1 = N0 + NP * LT * 16;
    const int N2 = N1 + ND;
    const int N3 = N2 + NP * RLN * RSG;
    const int N4 = N3 + NP * RTP * 10;
    const int N5 = N4 + M.NF * M.NSTA * 15;
    const int N6 = N5 + M.NST * SF * SSG;
    const int N7 = N6 + M.NST * SF * STP * 8;
    const int N8 = N7 + M.NLF * LL * LSG;
    const int N9 = N8 + M.NLF * LL * 16;
    const int N10 = N9 + NE;
    const int N11 = N10 + NM;

    auto GeomP = [&](int Kind, int F, int I, float Qx, float Qy) -> V3
    {
        if (Kind == 0) return FlPetalP(Fc.Sc, F, I, Qx, Qy, Fc.Ut);
        if (Kind == 1) return FlStamenP(Fc.Sc, F, I, Qx, Fc.Ut);
        if (Kind == 2) return FlFibreAt(Fc.Sc, F, I, SF, Qx, Fc.Ut);
        return FlLeafP(Fc.Sc, F, Qx, Qy, Fc.Ut);
    };

    if (Pid < N0)
    {
        const int Per = LG * SG, Pe = Pid / Per, Rr = Pid - Pe * Per, Lane = Rr / SG, J = Rr - Lane * SG;
        const int F = Pe / M.NPET, I = Pe - F * M.NPET;
        const float V = static_cast<float>(Lane) / static_cast<float>(LG - 1) * 2.0f - 1.0f;
        const float U0 = static_cast<float>(J) / static_cast<float>(SG), U1 = static_cast<float>(J + 1) / static_cast<float>(SG);
        A = GeomP(0, F, I, U0, V); B = GeomP(0, F, I, U1, V);
        const float Rim = std::pow(std::fabs(V), 8.0f);
        auto EvalCol = [&](float Ue) { return FlPetalCol(Fc.Sc, F, I, Ue, Rim) * ((0.03f + 0.12f * Rim) * Smoothstep(1.0f, 0.92f, Ue) * Smoothstep(0.03f, 0.35f, Ue)); };
        Col0 = EvalCol(U0); Col1 = EvalCol(U1); Wid = 0.004f;
    }
    else if (Pid < N1)
    {
        const TrailInfo T = EvalTrail(Pid - N0, 2, 8, 0.07f, 0.22f, Fc.Ut);
        const int Pe = T.Path / LT, Lane = T.Path - Pe * LT, F = Pe / M.NPET, I = Pe - F * M.NPET;
        const float V = (static_cast<float>(Lane) + Rnd(static_cast<uint32_t>(T.Path), 7u)) / static_cast<float>(LT) * 2.0f - 1.0f;
        A = GeomP(0, F, I, T.S0, V); B = GeomP(0, F, I, T.S1, V);
        const float Rim = std::pow(std::fabs(V), 6.0f);
        auto EvalCol = [&](float Ue, float Br) { return Lerp(FlPetalCol(Fc.Sc, F, I, Ue, Rim), V3 { 1.0f, 0.94f, 0.96f }, std::pow(Br, 4.0f) * 0.7f) * (Br * M.TrailK * Smoothstep(0.06f, 0.4f, Ue)); };
        Col0 = EvalCol(T.S0, T.Br0); Col1 = EvalCol(T.S1, T.Br1); Wid = 0.006f;
    }
    else if (Pid < N2)
    {
        const uint32_t Ui = static_cast<uint32_t>(Pid - N1);
        const int Pe = std::min(static_cast<int>(Rnd(Ui, 1u) * static_cast<float>(NP)), NP - 1);
        const int F = Pe / M.NPET, I = Pe - F * M.NPET;
        const float Rv = Rnd(Ui, 2u) * 2.0f - 1.0f, V = SignF(Rv) * std::pow(std::fabs(Rv), 0.75f);
        const float U = Fract(Rnd(Ui, 3u) + Fc.Ut * (0.025f + 0.045f * Rnd(Ui, 4u)));
        const float Ul = std::max(U - 0.02f - 0.02f * Rnd(Ui, 6u), 0.0f);
        A = GeomP(0, F, I, U, V); B = GeomP(0, F, I, Ul, V);
        const float Env = Smoothstep(0.0f, 0.12f, U) * Smoothstep(1.0f, 0.86f, U);
        const V3 Base = FlPetalCol(Fc.Sc, F, I, U, std::pow(std::fabs(V), 6.0f)) * (Env * M.DustK * (0.35f + 0.65f * std::pow(Rnd(Ui, 5u), 2.0f)));
        Col0 = Base; Col1 = Base * 0.4f; Wid = 0.0042f;
    }
    else if (Pid < N3)
    {
        const int K = Pid - N2, Per = RLN * RSG, Pe = K / Per, Rr = K - Pe * Per, Ln = Rr / RSG, J = Rr - Ln * RSG;
        const int F = Pe / M.NPET, I = Pe - F * M.NPET;
        const float Ins = 1.0f - 0.025f * static_cast<float>(Ln);
        const V2 Q0 = RimUV(static_cast<float>(J) / static_cast<float>(RSG), Ins);
        const V2 Q1 = RimUV(static_cast<float>(J + 1) / static_cast<float>(RSG), Ins);
        A = GeomP(0, F, I, Q0.X, Q0.Y); B = GeomP(0, F, I, Q1.X, Q1.Y);
        const V3 Base = FlPetalCol(Fc.Sc, F, I, 0.9f, 0.6f) * (M.RimK * (1.0f - 0.28f * static_cast<float>(Ln)));
        Col0 = Base * Smoothstep(0.05f, 0.45f, Q0.X);
        Col1 = Base * Smoothstep(0.05f, 0.45f, Q1.X);
        Wid = 0.0048f;
    }
    else if (Pid < N4)
    {
        const TrailInfo T = EvalTrail(Pid - N3, RTP, 10, 0.08f, 0.26f, Fc.Ut);
        const int F = T.Path / M.NPET, I = T.Path - F * M.NPET;
        const bool Fw = Rnd(T.Seed, 9u) < 0.5f;
        const float Ins = 1.0f - 0.04f * Rnd(T.Seed, 4u);
        const V2 Q0 = RimUV(Fw ? T.S0 : 1.0f - T.S0, Ins), Q1 = RimUV(Fw ? T.S1 : 1.0f - T.S1, Ins);
        A = GeomP(0, F, I, Q0.X, Q0.Y); B = GeomP(0, F, I, Q1.X, Q1.Y);
        auto EvalCol = [&](float Qx, float Br) { return Lerp(FlPetalCol(Fc.Sc, F, I, 0.9f, 0.7f), V3 { 1.0f, 0.94f, 0.97f }, std::pow(Br, 3.0f) * 0.8f) * (Br * 0.95f * Smoothstep(0.05f, 0.4f, Qx)); };
        Col0 = EvalCol(Q0.X, T.Br0); Col1 = EvalCol(Q1.X, T.Br1); Wid = 0.0065f;
    }
    else if (Pid < N5)
    {
        const int K = Pid - N4, St = K / 15, J = K - St * 15, F = St / M.NSTA, Sj = St - F * M.NSTA;
        if (J < 8)
        {
            const float S0 = static_cast<float>(J) / 8.0f, S1 = static_cast<float>(J + 1) / 8.0f;
            A = GeomP(1, F, Sj, S0, 0.0f); B = GeomP(1, F, Sj, S1, 0.0f);
            Col0 = FlStamenCol(Fc.Sc, S0) * 0.2f; Col1 = FlStamenCol(Fc.Sc, S1) * 0.2f; Wid = 0.0045f;
        }
        else if (J == 8)
        {
            A = GeomP(1, F, Sj, 1.0f, 0.0f); B = GeomP(1, F, Sj, 0.985f, 0.0f);
            Col0 = FlStamenCol(Fc.Sc, 1.0f) * (0.9f + 0.3f * std::sin(Fc.Ut * 1.3f + static_cast<float>(St)));
            Col1 = Col0; Wid = M.Anther;
        }
        else
        {
            const int Ii = J - 9;
            const float Head = Fract(Rnd(static_cast<uint32_t>(St), 3u) + Fc.Ut * 0.11f) * 1.3f, Ds = 0.05f;
            const float S0 = Clamp(Head - static_cast<float>(Ii) * Ds, 0.0f, 1.0f);
            const float S1 = Clamp(Head - static_cast<float>(Ii + 1) * Ds, 0.0f, 1.0f);
            A = GeomP(1, F, Sj, S0, 0.0f); B = GeomP(1, F, Sj, S1, 0.0f);
            auto EvalCol = [&](float GEnd)
            {
                const float Fi = static_cast<float>(Ii) + GEnd, Se = Head - Fi * Ds;
                const float Br = std::pow(1.0f - Fi / 6.0f, 1.5f) * Smoothstep(0.0f, 0.05f, Se) * Smoothstep(1.0f, 0.9f, Se);
                return Lerp(FlStamenCol(Fc.Sc, Se), V3 { 1.0f, 1.0f, 1.0f }, std::pow(Br, 3.0f) * 0.6f) * (Br * 0.8f);
            };
            Col0 = EvalCol(0.0f); Col1 = EvalCol(1.0f); Wid = 0.006f;
        }
    }
    else if (Pid < N6)
    {
        const int K = Pid - N5, Per = SF * SSG, Sk = K / Per, Rr = K - Sk * Per, Fb = Rr / SSG, J = Rr - Fb * SSG;
        const float S0 = static_cast<float>(J) / static_cast<float>(SSG), S1 = static_cast<float>(J + 1) / static_cast<float>(SSG);
        A = GeomP(2, Sk, Fb, S0, 0.0f); B = GeomP(2, Sk, Fb, S1, 0.0f);
        Col0 = M.StemC * (0.08f * (0.6f + 0.4f * Rnd(static_cast<uint32_t>(Fb + Sk * 64), 3u)));
        Col1 = Col0; Wid = 0.0042f;
    }
    else if (Pid < N7)
    {
        const TrailInfo T = EvalTrail(Pid - N6, STP, 8, 0.05f, 0.12f, Fc.Ut);
        const int Sk = T.Path / SF, Fb = T.Path - Sk * SF;
        A = GeomP(2, Sk, Fb, T.S0, 0.0f); B = GeomP(2, Sk, Fb, T.S1, 0.0f);
        auto EvalCol = [&](float Br) { return Lerp(M.StemC, V3 { 0.9f, 1.0f, 0.92f }, std::pow(Br, 3.0f) * 0.7f) * (Br * 0.7f); };
        Col0 = EvalCol(T.Br0); Col1 = EvalCol(T.Br1); Wid = 0.0065f;
    }
    else if (Pid < N8)
    {
        const int K = Pid - N7, Per = LL * LSG, Lf = K / Per, Rr = K - Lf * Per, Lane = Rr / LSG, J = Rr - Lane * LSG;
        const float V = static_cast<float>(Lane) / static_cast<float>(LL - 1) * 2.0f - 1.0f;
        const float U0 = static_cast<float>(J) / static_cast<float>(LSG), U1 = static_cast<float>(J + 1) / static_cast<float>(LSG);
        A = GeomP(3, Lf, 0, U0, V); B = GeomP(3, Lf, 0, U1, V);
        Col0 = M.LeafC * (0.05f + 0.16f * std::pow(std::fabs(V), 8.0f) + 0.08f * (1.0f - Smoothstep(0.0f, 0.15f, std::fabs(V))));
        Col1 = Col0; Wid = 0.0042f;
    }
    else if (Pid < N9)
    {
        const TrailInfo T = EvalTrail(Pid - N8, 2, 8, 0.07f, 0.22f, Fc.Ut);
        const int Lf = T.Path / LL, Lane = T.Path - Lf * LL;
        const float V = (static_cast<float>(Lane) + Rnd(static_cast<uint32_t>(T.Path), 5u)) / static_cast<float>(LL) * 2.0f - 1.0f;
        A = GeomP(3, Lf, 0, T.S0, V); B = GeomP(3, Lf, 0, T.S1, V);
        auto EvalCol = [&](float Br) { return Lerp(M.LeafC, V3 { 0.85f, 1.0f, 0.9f }, std::pow(Br, 3.0f) * 0.7f) * (Br * 0.65f); };
        Col0 = EvalCol(T.Br0); Col1 = EvalCol(T.Br1); Wid = 0.0062f;
    }
    else if (Pid < N10)
    {
        const uint32_t Ui = static_cast<uint32_t>(Pid - N9);
        const int F = std::min(static_cast<int>(Rnd(Ui, 1u) * static_cast<float>(M.NF)), M.NF - 1);
        const int I = std::min(static_cast<int>(Rnd(Ui, 2u) * static_cast<float>(M.NPET)), M.NPET - 1);
        const float U = Lerp(0.55f, 1.0f, std::sqrt(Rnd(Ui, 3u)));
        float V = Rnd(Ui, 4u) < 0.5f ? -1.0f : 1.0f;
        if (U > 0.92f) V *= Rnd(Ui, 8u);
        const float Age = Fract(Rnd(Ui, 5u) + Fc.Ut * (0.04f + 0.05f * Rnd(Ui, 6u)));
        const V3 E = GeomP(0, F, I, U, V), Dr = FlShedDrift(Fc.Sc, E, Fc.Ut);
        A = E + Dr * Age;
        B = M.ShedDot
            ? A + (Rnd3(Ui, 9u) - V3 { 0.5f, 0.5f, 0.5f }) * (0.012f * (1.0f + std::sin(Fc.Ut * 3.0f + Rnd(Ui, 7u) * 30.0f)))
            : E + Dr * std::max(Age - 0.03f, 0.0f);
        const float BaseBr = std::pow(1.0f - Age, M.ShedDot ? 0.7f : 2.0f) * Smoothstep(0.0f, 0.04f, Age) *
                             (M.ShedDot ? 0.9f * (0.55f + 0.45f * std::sin(Fc.Ut * 2.2f + Rnd(Ui, 7u) * 40.0f)) : 0.7f);
        const V3 Base = FlShedCol(Fc.Sc, F, Age) * BaseBr;
        Col0 = Base; Col1 = Base * 0.4f; Wid = M.ShedDot ? 0.009f : 0.0065f;
    }
    else if (Pid < N11)
    {
        const uint32_t Ui = static_cast<uint32_t>(Pid - N10);
        const V3 R3 = Rnd3(Ui, 10u);
        V3 Base = { (R3.X - 0.5f) * M.MoteBox.X + M.MoteO.X,
                    (R3.Y - 0.5f) * M.MoteBox.Y + M.MoteO.Y,
                    (R3.Z - 0.5f) * M.MoteBox.Z + M.MoteO.Z };
        Base.Y = Mod(Base.Y + Fc.Ut * (0.03f + 0.05f * Rnd(Ui, 13u)) * M.MoteDir + M.MoteBox.Y * 0.5f, M.MoteBox.Y) - M.MoteBox.Y * 0.5f + M.MoteO.Y;
        Base = Base + V3 { Snoise(Base * 0.4f + Fc.Ut * 0.05f), Snoise(Base * 0.4f + 7.0f + Fc.Ut * 0.05f), Snoise(Base * 0.4f + 13.0f) } * 0.25f;
        A = Base; B = Base;
        const float Tw = 0.5f + 0.5f * std::sin(Fc.Ut * (0.6f + Rnd(Ui, 14u)) + Rnd(Ui, 15u) * 40.0f);
        Col0 = Lerp(M.MoteC1, M.MoteC2, Rnd(Ui, 16u)) * ((0.2f + 0.8f * std::pow(Rnd(Ui, 17u), 4.0f)) * Tw * 0.5f);
        Col1 = Col0; Wid = 0.01f + 0.02f * Rnd(Ui, 18u);
    }
    else { Col0 = {}; Col1 = {}; A = {}; B = {}; Wid = 0.0f; }
}

// ============================================================================================================
// BG1..BG8 exact shader functions
// ============================================================================================================
V3 EvalBg(const FrameContext& Fc, float U, float V)
{
    const float Asp = Fc.W / Fc.H;
    const V2 P = { (U - 0.5f) * Asp, V - 0.5f };
    switch (Fc.Sc)
    {
        case 0u:
        {
            const float G = Fbm(P * 1.6f + V2 { Fc.Ut * 0.01f, 0.0f });
            V3 C = Lerp({ 0.030f, 0.034f, 0.034f }, { 0.115f, 0.125f, 0.125f }, Smoothstep(1.25f, 0.0f, Len(P - V2 { -0.35f, 0.22f })));
            C = C + V3 { 0.02f, 0.026f, 0.026f } * Smoothstep(0.9f, 0.0f, Len(P - V2 { 0.55f, -0.3f }));
            return C * (0.55f * (0.8f + 0.35f * G));
        }
        case 1u:
        {
            const V2 Px = { U * Fc.W, V * Fc.H };
            const V2 Dv = { Px.X - Fc.K2.X, Px.Y - Fc.K2.Y };
            const float D = Len(Dv) / std::max(1.0f, Fc.K2.Z);
            const float Ang = std::atan2(Dv.Y, Dv.X);
            const V2 Q = { Px.X / Fc.H, Px.Y / Fc.H };
            const V2 W = { Fbm(Q * 2.0f + V2 { Fc.Ut * 0.006f, Fc.Ut * 0.006f }),
                           Fbm(Q * 2.0f + V2 { 5.2f - Fc.Ut * 0.005f, 5.2f - Fc.Ut * 0.005f }) };
            const float M = Fbm(Q * 3.0f + W * 1.8f);
            V3 Inside = Lerp({ 0.012f, 0.05f, 0.24f }, { 0.06f, 0.2f, 0.6f }, Smoothstep(1.0f, 0.4f, D) * (0.5f + 0.6f * M));
            Inside = Inside + V3 { 0.06f, 0.14f, 0.4f } * (std::pow(Fbm(V2 { Ang * 18.0f, D * 1.4f } + W), 3.0f) * Smoothstep(1.0f, 0.55f, D));
            Inside = Inside * 0.55f;
            const float Marb = Fbm(Q * 4.0f + W * 2.5f + V2 { D * 1.5f, 0.0f });
            const V3 Outside = V3 { 0.004f, 0.012f, 0.045f } * (0.7f + 0.8f * Marb) +
                               V3 { 0.0f, 0.035f, 0.1f } * (std::exp(-std::max(D - 1.0f, 0.0f) * 9.0f) * (0.6f + 0.6f * Marb));
            return Lerp(Inside, Outside, Smoothstep(0.99f, 1.01f, D));
        }
        case 2u:
        {
            V3 C = Lerp({ 0.0f, 0.010f, 0.022f }, { 0.0f, 0.06f, 0.07f }, Smoothstep(1.2f, 0.0f, Len(P - V2 { 0.05f, 0.05f })));
            C = C + V3 { 0.0f, 0.03f, 0.05f } * Smoothstep(0.8f, 0.0f, Len(P - V2 { 0.6f, 0.45f }));
            return C * (0.85f + 0.3f * Fbm(P * 2.0f + V2 { Fc.Ut * 0.01f, Fc.Ut * 0.01f }));
        }
        case 3u:
        {
            return V3 { 0.004f, 0.005f, 0.009f } + V3 { 0.012f, 0.014f, 0.03f } * Smoothstep(1.1f, 0.0f, Len(P - V2 { 0.0f, 0.1f }));
        }
        case 4u:
        {
            V3 C = Lerp({ 0.008f, 0.004f, 0.016f }, { 0.06f, 0.012f, 0.055f }, Smoothstep(1.2f, 0.0f, Len(P - V2 { -0.1f, 0.12f })));
            C = C + V3 { 0.0f, 0.02f, 0.03f } * Smoothstep(0.9f, 0.0f, Len(P - V2 { 0.65f, -0.4f }));
            return C * (0.85f + 0.3f * Fbm(P * 2.0f + V2 { Fc.Ut * 0.01f, Fc.Ut * 0.01f }));
        }
        case 5u:
        {
            V3 C = Lerp({ 0.004f, 0.008f, 0.02f }, { 0.02f, 0.04f, 0.07f }, Smoothstep(1.3f, 0.0f, Len(P - V2 { 0.0f, 0.25f })));
            C = C + V3 { 0.05f, 0.02f, 0.0f } * Smoothstep(0.8f, 0.0f, Len(P - V2 { -0.5f, -0.45f }));
            return C * (0.85f + 0.3f * Fbm(P * 2.0f + V2 { Fc.Ut * 0.01f, Fc.Ut * 0.01f }));
        }
        case 6u:
        {
            V3 C = Lerp({ 0.006f, 0.004f, 0.018f }, { 0.045f, 0.012f, 0.06f }, Smoothstep(1.2f, 0.0f, Len(P - V2 { -0.15f, 0.1f })));
            C = C + V3 { 0.0f, 0.025f, 0.02f } * Smoothstep(0.9f, 0.0f, Len(P - V2 { 0.6f, -0.45f }));
            return C * (0.85f + 0.3f * Fbm(P * 2.0f + V2 { Fc.Ut * 0.01f, Fc.Ut * 0.01f }));
        }
        default:
        {
            V3 C = Lerp({ 0.006f, 0.005f, 0.02f }, { 0.06f, 0.02f, 0.06f }, Smoothstep(1.3f, 0.0f, Len(P - V2 { 0.25f, 0.3f })));
            C = C + V3 { 0.0f, 0.015f, 0.035f } * Smoothstep(1.0f, 0.0f, Len(P - V2 { -0.6f, -0.45f }));
            return C * (0.85f + 0.3f * Fbm(P * 2.0f + V2 { Fc.Ut * 0.01f, Fc.Ut * 0.01f }));
        }
    }
}

void BlurPass(const std::vector<float>& Src, std::vector<float>& Dst, int W, int H, bool Horiz, float StepMul)
{
    Dst.assign(Src.size(), 0.0f);
    constexpr float W0 = 0.2270270270f, W1 = 0.3162162162f, W2 = 0.0702702703f;
    const float O1 = 1.3846153846f * StepMul, O2 = 3.2307692308f * StepMul;
    auto Sample = [&](float Fx, float Fy, int C) -> float
    {
        const int X0 = std::clamp(static_cast<int>(std::floor(Fx)), 0, W - 1);
        const int Y0 = std::clamp(static_cast<int>(std::floor(Fy)), 0, H - 1);
        const int X1 = std::min(X0 + 1, W - 1), Y1 = std::min(Y0 + 1, H - 1);
        const float Tx = Fx - std::floor(Fx), Ty = Fy - std::floor(Fy);
        const float V00 = Src[(static_cast<size_t>(Y0) * W + X0) * 3u + C];
        const float V10 = Src[(static_cast<size_t>(Y0) * W + X1) * 3u + C];
        const float V01 = Src[(static_cast<size_t>(Y1) * W + X0) * 3u + C];
        const float V11 = Src[(static_cast<size_t>(Y1) * W + X1) * 3u + C];
        return Lerp(Lerp(V00, V10, Tx), Lerp(V01, V11, Tx), Ty);
    };
    for (int Y = 0; Y < H; ++Y)
    {
        for (int X = 0; X < W; ++X)
        {
            const float Fx = static_cast<float>(X), Fy = static_cast<float>(Y);
            const float Dx1 = Horiz ? O1 : 0.0f, Dy1 = Horiz ? 0.0f : O1;
            const float Dx2 = Horiz ? O2 : 0.0f, Dy2 = Horiz ? 0.0f : O2;
            const size_t DstIdx = (static_cast<size_t>(Y) * W + X) * 3u;
            for (int C = 0; C < 3; ++C)
            {
                Dst[DstIdx + C] = Src[DstIdx + C] * W0 +
                                  (Sample(Fx + Dx1, Fy + Dy1, C) + Sample(Fx - Dx1, Fy - Dy1, C)) * W1 +
                                  (Sample(Fx + Dx2, Fy + Dy2, C) + Sample(Fx - Dx2, Fy - Dy2, C)) * W2;
            }
        }
    }
}

void Downsample2x(const std::vector<float>& Src, int Sw, int Sh, std::vector<float>& Dst, int Dw, int Dh, float Thr)
{
    Dst.resize(static_cast<size_t>(Dw) * Dh * 3u);
    for (int Y = 0; Y < Dh; ++Y)
    {
        const int Sy0 = std::min(Y * 2, Sh - 1), Sy1 = std::min(Y * 2 + 1, Sh - 1);
        for (int X = 0; X < Dw; ++X)
        {
            const int Sx0 = std::min(X * 2, Sw - 1), Sx1 = std::min(X * 2 + 1, Sw - 1);
            const size_t DIdx = (static_cast<size_t>(Y) * Dw + X) * 3u;
            for (int C = 0; C < 3; ++C)
            {
                const float Avg = 0.25f * (Src[(static_cast<size_t>(Sy0) * Sw + Sx0) * 3u + C] +
                                           Src[(static_cast<size_t>(Sy0) * Sw + Sx1) * 3u + C] +
                                           Src[(static_cast<size_t>(Sy1) * Sw + Sx0) * 3u + C] +
                                           Src[(static_cast<size_t>(Sy1) * Sw + Sx1) * 3u + C]);
                Dst[DIdx + C] = std::max(Avg - Thr, 0.0f);
            }
        }
    }
}

inline V3 SampleBilinear(const std::vector<float>& Buf, int W, int H, float U, float V)
{
    const float Fx = Clamp(U * static_cast<float>(W) - 0.5f, 0.0f, static_cast<float>(W - 1));
    const float Fy = Clamp((1.0f - V) * static_cast<float>(H) - 0.5f, 0.0f, static_cast<float>(H - 1));
    const int X0 = static_cast<int>(std::floor(Fx)), Y0 = static_cast<int>(std::floor(Fy));
    const int X1 = std::min(X0 + 1, W - 1), Y1 = std::min(Y0 + 1, H - 1);
    const float Tx = Fx - X0, Ty = Fy - Y0;
    V3 Out;
    float* O = &Out.X;
    for (int C = 0; C < 3; ++C)
    {
        const float V00 = Buf[(static_cast<size_t>(Y0) * W + X0) * 3u + C];
        const float V10 = Buf[(static_cast<size_t>(Y0) * W + X1) * 3u + C];
        const float V01 = Buf[(static_cast<size_t>(Y1) * W + X0) * 3u + C];
        const float V11 = Buf[(static_cast<size_t>(Y1) * W + X1) * 3u + C];
        O[C] = Lerp(Lerp(V00, V10, Tx), Lerp(V01, V11, Tx), Ty);
    }
    return Out;
}

} // namespace

inline void RenderExactScreensaver(
    uint32_t              SceneIndex,
    float                 TimeSec,
    uint32_t              WidthPx,
    uint32_t              HeightPx,
    std::vector<uint8_t>& OutRgba8)
{
    if (WidthPx == 0u || HeightPx == 0u) return;
    OutRgba8.resize(static_cast<size_t>(WidthPx) * HeightPx * 4u);

    const uint32_t Sc = std::min(SceneIndex, 7u);
    constexpr float Q = 0.4f; // Matches ?q=low in CaptureFrontierOsReference.mjs
    const float T = TimeSec;

    FrameContext Fc;
    Fc.Sc = Sc;
    Fc.Ut = T;
    Fc.W = static_cast<float>(WidthPx);
    Fc.H = static_cast<float>(HeightPx);
    Fc.MaxR = Fc.H * 0.035f;

    SceneCam Cam;
    float Bloom = 0.6f, Thr = 0.12f;
    int Total = 0;
    auto RoundQ = [](float V) -> int { return static_cast<int>(std::lround(V * Q)); };

    switch (Sc)
    {
        case 0u:
            Fc.Gain = 0.42f; Bloom = 0.55f; Thr = 0.12f;
            Fc.C = { RoundQ(460.0f), 340, RoundQ(5200.0f) };
            Total = Fc.C.A * Fc.C.B + Fc.C.C;
            Cam = { { 0.25f * std::sin(T * 0.05f), 0.15f * std::cos(T * 0.037f), 6.3f }, { 0.35f, -0.05f, 0.0f }, 38.0f, 6.25f, 0.0135f };
            break;
        case 1u:
            Fc.Gain = 0.30f; Bloom = 0.60f; Thr = 0.15f;
            Fc.K = { -4.0f, 0.08f, 3.85f };
            Fc.C = { RoundQ(2100.0f), 120, 3000, RoundQ(110000.0f), RoundQ(26000.0f) };
            Total = Fc.C.A * Fc.C.B + Fc.C.C + Fc.C.D + Fc.C.E;
            Cam = { { 0.18f * std::sin(T * 0.045f), 0.12f * std::sin(T * 0.031f), 4.25f + 0.15f * std::sin(T * 0.02f) },
                    { 0.05f * std::sin(T * 0.03f), 0.0f, 0.0f }, 45.0f, 4.25f, 0.012f };
            break;
        case 2u:
        {
            Fc.Gain = 0.42f; Bloom = 0.65f; Thr = 0.12f;
            Fc.C = { 7, RoundQ(150.0f), 96, 5200, 1800, RoundQ(14000.0f), RoundQ(80.0f), RoundQ(14000.0f) };
            Total = Fc.C.A * Fc.C.B * Fc.C.C + Fc.C.D + Fc.C.E + 400 + Fc.C.F + Fc.C.G * Fc.C.A * 2 * 10 + Fc.C.H;
            const float A = 0.35f + T * 0.016f;
            Cam = { { 4.6f * std::sin(A), 3.1f + 0.15f * std::sin(T * 0.05f), 4.6f * std::cos(A) }, { 0.2f, 0.15f, 0.0f }, 44.0f, 5.5f, 0.014f };
            break;
        }
        case 3u:
            Fc.Gain = 0.30f; Bloom = 0.60f; Thr = 0.12f;
            Fc.C = { RoundQ(1000.0f), 300, RoundQ(30000.0f) };
            Total = Fc.C.A * Fc.C.B + Fc.C.C;
            Cam = { { 0.7f * std::sin(T * 0.04f), 0.3f + 0.15f * std::sin(T * 0.03f), 5.3f }, { 0.1f * std::sin(T * 0.02f), 0.0f, 0.0f }, 40.0f, 5.3f, 0.014f };
            break;
        case 4u:
            Fc.Gain = 0.45f; Bloom = 0.70f; Thr = 0.12f;
            Fc.C = { std::max(8, RoundQ(18.0f)), std::max(16, RoundQ(48.0f)), RoundQ(110000.0f), std::max(5, RoundQ(10.0f)), RoundQ(12000.0f), RoundQ(8000.0f), std::max(14, RoundQ(24.0f)) };
            Total = FlowerTotal(kFlowerMeta[0], Fc.C);
            Cam = { { 0.8f * std::sin(T * 0.03f), 1.0f + 0.2f * std::sin(T * 0.04f), 6.6f }, { 0.0f, -0.1f, 0.0f }, 40.0f, 6.55f, 0.014f };
            break;
        case 5u:
            Fc.Gain = 0.45f; Bloom = 0.70f; Thr = 0.12f;
            Fc.C = { std::max(10, RoundQ(24.0f)), std::max(24, RoundQ(70.0f)), RoundQ(60000.0f), std::max(5, RoundQ(10.0f)), RoundQ(6000.0f), RoundQ(7000.0f), std::max(10, RoundQ(16.0f)) };
            Total = FlowerTotal(kFlowerMeta[1], Fc.C);
            Cam = { { 0.7f * std::sin(T * 0.03f), 0.6f + 0.2f * std::sin(T * 0.04f), 7.2f }, { 0.0f, -0.3f, 0.0f }, 42.0f, 7.1f, 0.014f };
            break;
        case 6u:
            Fc.Gain = 0.45f; Bloom = 0.70f; Thr = 0.12f;
            Fc.C = { std::max(10, RoundQ(22.0f)), std::max(28, RoundQ(80.0f)), RoundQ(50000.0f), std::max(5, RoundQ(10.0f)), RoundQ(8000.0f), RoundQ(7000.0f), std::max(10, RoundQ(16.0f)) };
            Total = FlowerTotal(kFlowerMeta[2], Fc.C);
            Cam = { { 0.8f * std::sin(T * 0.03f), 1.0f + 0.2f * std::sin(T * 0.04f), 6.6f }, { 0.0f, -0.1f, 0.0f }, 40.0f, 6.55f, 0.014f };
            break;
        default:
            Fc.Gain = 0.45f; Bloom = 0.70f; Thr = 0.12f;
            Fc.C = { std::max(6, RoundQ(10.0f)), std::max(10, RoundQ(22.0f)), RoundQ(50000.0f), std::max(2, RoundQ(4.0f)), RoundQ(3500.0f), RoundQ(6000.0f), std::max(16, RoundQ(30.0f)) };
            Total = FlowerTotal(kFlowerMeta[3], Fc.C);
            Cam = { { 0.5f * std::sin(T * 0.03f), 0.2f + 0.15f * std::sin(T * 0.04f), 6.6f }, { 0.0f, 0.0f, 0.0f }, 42.0f, 6.6f, 0.014f };
            break;
    }

    const Mat4 Proj = Persp(Cam.Fov * kPi / 180.0f, Fc.W / Fc.H, 0.05f, 80.0f);
    const Mat4 View = LookAt(Cam.Eye, Cam.At, { 0.0f, 1.0f, 0.0f });
    Fc.Vp = Mul(Proj, View);
    Fc.Cam = Cam.Eye;
    Fc.PxK = Fc.H * Proj.M[5] * 0.5f;
    Fc.Focus = Cam.Focus;
    Fc.Ap = Cam.Ap;

    if (Sc == 1u)
    {
        const V4 Pc = MulPoint(Fc.Vp, { Fc.K.X, Fc.K.Y, 0.0f });
        const V4 Pe = MulPoint(Fc.Vp, { Fc.K.X + Fc.K.Z, Fc.K.Y, 0.0f });
        const float Pcx = (Pc.X / Pc.W * 0.5f + 0.5f) * Fc.W;
        const float Pcy = (Pc.Y / Pc.W * 0.5f + 0.5f) * Fc.H;
        const float Pex = (Pe.X / Pe.W * 0.5f + 0.5f) * Fc.W;
        Fc.K2 = { Pcx, Pcy, std::fabs(Pex - Pcx) };
    }

    // 1. Background pass (image Y=0 is top => WebGL vUv.y = 1 - (Y+0.5)/H)
    const int W = static_cast<int>(WidthPx), H = static_cast<int>(HeightPx);
    std::vector<float> Scene(static_cast<size_t>(W) * H * 3u, 0.0f);
    for (int Y = 0; Y < H; ++Y)
    {
        const float Vgl = 1.0f - (static_cast<float>(Y) + 0.5f) / Fc.H;
        for (int X = 0; X < W; ++X)
        {
            const float Ugl = (static_cast<float>(X) + 0.5f) / Fc.W;
            const V3 C = EvalBg(Fc, Ugl, Vgl);
            const size_t Idx = (static_cast<size_t>(Y) * W + X) * 3u;
            Scene[Idx + 0u] = C.X; Scene[Idx + 1u] = C.Y; Scene[Idx + 2u] = C.Z;
        }
    }

    // 2. Additive particle capsule pass (exact MAIN + FS_PART)
    for (int Pid = 0; Pid < Total; ++Pid)
    {
        V3 A, B, Col0, Col1;
        float Wid = 0.0f;
        if (Sc == 0u) S1Seg(Fc, Pid, A, B, Col0, Col1, Wid);
        else if (Sc == 1u) S2Seg(Fc, Pid, A, B, Col0, Col1, Wid);
        else if (Sc == 2u) S3Seg(Fc, Pid, A, B, Col0, Col1, Wid);
        else if (Sc == 3u) S4Seg(Fc, Pid, A, B, Col0, Col1, Wid);
        else FlowerSeg(Fc, Pid, A, B, Col0, Col1, Wid);

        const float MaxC = std::max({ Col0.X, Col0.Y, Col0.Z, Col1.X, Col1.Y, Col1.Z });
        if (MaxC < 1e-5f || Wid <= 0.0f) continue;

        const V4 Ca = MulPoint(Fc.Vp, A);
        const V4 Cb = MulPoint(Fc.Vp, B);
        if (Ca.W < 0.08f || Cb.W < 0.08f) continue;

        const V2 Sa = { (Ca.X / Ca.W * 0.5f + 0.5f) * Fc.W, (Ca.Y / Ca.W * 0.5f + 0.5f) * Fc.H };
        const V2 Sb = { (Cb.X / Cb.W * 0.5f + 0.5f) * Fc.W, (Cb.Y / Cb.W * 0.5f + 0.5f) * Fc.H };
        const float Wp = 0.5f * (Ca.W + Cb.W);
        const float R0 = 0.5f * Wid * Fc.PxK / Wp;
        const float Coc = Fc.Ap * std::fabs(Wp - Fc.Focus) / Wp * Fc.H;
        const float R = Clamp(std::sqrt(R0 * R0 + Coc * Coc), 0.75f, Fc.MaxR);

        const V2 D = Sb - Sa;
        const float L = Len(D);
        const V2 Dir = (L > 1e-3f) ? (D * (1.0f / L)) : V2 { 1.0f, 0.0f };
        const float Hl = 0.5f * L, Rad = R + 1.0f;
        const V2 Mid = { 0.5f * (Sa.X + Sb.X), 0.5f * (Sa.Y + Sb.Y) };

        const float MinX = std::min(Sa.X, Sb.X) - Rad, MaxX = std::max(Sa.X, Sb.X) + Rad;
        const float MinY = std::min(Sa.Y, Sb.Y) - Rad, MaxY = std::max(Sa.Y, Sb.Y) + Rad;
        if (MaxX < 0.0f || MinX >= Fc.W || MaxY < 0.0f || MinY >= Fc.H) continue;

        const int X0 = std::max(0, static_cast<int>(std::floor(MinX)));
        const int X1 = std::min(W - 1, static_cast<int>(std::ceil(MaxX)));
        // WebGL y in [MinY, MaxY] => Image row Y = H - 1 - floor(y) (or Fc.H - y)
        const int YImg0 = std::max(0, static_cast<int>(std::floor(Fc.H - MaxY)));
        const int YImg1 = std::min(H - 1, static_cast<int>(std::ceil(Fc.H - MinY)));

        const float Rr = std::max(R0, 0.35f);
        const float Energy = Fc.Gain * (Rr / R) * ((L + 2.0f * Rr) / (L + 2.0f * R));
        const bool Chain = Hl > 0.6f;
        const float LimQ = 1.0f + 1.2f / R;
        const float DiskBlend = Smoothstep(2.5f, 8.0f, R);
        const float InvHalfSpan = 0.5f / std::max(Hl + Rad, 1e-4f);

        for (int Y = YImg0; Y <= YImg1; ++Y)
        {
            const float Ygl = Fc.H - (static_cast<float>(Y) + 0.5f);
            for (int X = X0; X <= X1; ++X)
            {
                const float Xgl = static_cast<float>(X) + 0.5f;
                const float Vx = Xgl - Mid.X, Vy = Ygl - Mid.Y;
                const float Lx = Vx * Dir.X + Vy * Dir.Y;
                const float Ly = -Vx * Dir.Y + Vy * Dir.X;
                const float Kx = Chain ? Clamp(Hl + 0.5f - std::fabs(Lx), 0.0f, 1.0f) : 1.0f;
                if (Kx <= 0.0f) continue;
                const float Dx = Chain ? 0.0f : std::max(std::fabs(Lx) - Hl, 0.0f);
                const float Dist = std::hypot(Dx, Ly);
                const float Qq = Dist / R;
                if (Qq > LimQ) continue;
                const float G = std::exp(-Qq * Qq * 2.6f);
                const float Disk = Clamp(R - Dist + 0.5f, 0.0f, 1.0f) * (0.78f + 0.32f * Smoothstep(0.55f, 1.0f, Qq));
                const float K = Lerp(G * 1.3f, Disk * 0.95f, DiskBlend) * Kx * Energy;
                const float Tend = Clamp(Lx * InvHalfSpan + 0.5f, 0.0f, 1.0f);
                const V3 Col = Lerp(Col0, Col1, Tend);
                const size_t Idx = (static_cast<size_t>(Y) * W + X) * 3u;
                Scene[Idx + 0u] += Col.X * K;
                Scene[Idx + 1u] += Col.Y * K;
                Scene[Idx + 2u] += Col.Z * K;
            }
        }
    }

    // 3. Two-level Bloom (Half -> Q1/Q2 -> E1/E2)
    const int Hw = std::max(1, W / 2), Hh = std::max(1, H / 2);
    const int Qw = std::max(1, W / 4), Qh = std::max(1, H / 4);
    const int Ew = std::max(1, W / 8), Eh = std::max(1, H / 8);
    std::vector<float> Half, Q1, Q2, E1, E2;
    Downsample2x(Scene, W, H, Half, Hw, Hh, Thr);
    Downsample2x(Half, Hw, Hh, Q1, Qw, Qh, 0.0f);
    BlurPass(Q1, Q2, Qw, Qh, true, 1.0f);
    BlurPass(Q2, Q1, Qw, Qh, false, 1.0f);
    Downsample2x(Q1, Qw, Qh, E1, Ew, Eh, 0.0f);
    BlurPass(E1, E2, Ew, Eh, true, 1.5f);
    BlurPass(E2, E1, Ew, Eh, false, 1.5f);

    // 4. Composite (chromatic aberration + bloom + ACES + vignette + gamma 2.2)
    auto Aces = [](float X) -> float
    {
        return Clamp((X * (2.51f * X + 0.03f)) / (X * (2.43f * X + 0.59f) + 0.14f), 0.0f, 1.0f);
    };
    for (int Y = 0; Y < H; ++Y)
    {
        const float Vgl = 1.0f - (static_cast<float>(Y) + 0.5f) / Fc.H;
        const float Ccy = Vgl - 0.5f;
        for (int X = 0; X < W; ++X)
        {
            const float Ugl = (static_cast<float>(X) + 0.5f) / Fc.W;
            const float Ccx = Ugl - 0.5f;
            const float K = 0.0045f * (Ccx * Ccx + Ccy * Ccy) * 4.0f;
            const V3 Cr = SampleBilinear(Scene, W, H, Ugl - Ccx * K, Vgl - Ccy * K);
            const V3 Cg = SampleBilinear(Scene, W, H, Ugl, Vgl);
            const V3 Cb = SampleBilinear(Scene, W, H, Ugl + Ccx * K, Vgl + Ccy * K);
            const V3 B1 = SampleBilinear(Q1, Qw, Qh, Ugl, Vgl);
            const V3 B2 = SampleBilinear(E1, Ew, Eh, Ugl, Vgl);
            V3 C = { Cr.X + (B1.X * 0.55f + B2.X * 0.8f) * Bloom,
                     Cg.Y + (B1.Y * 0.55f + B2.Y * 0.8f) * Bloom,
                     Cb.Z + (B1.Z * 0.55f + B2.Z * 0.8f) * Bloom };
            const float Vig = Smoothstep(1.05f, 0.2f, std::hypot(Ccx * 1.15f, Ccy));
            const float VigMul = Lerp(0.55f, 1.0f, Vig);
            const float SceneFade = (SceneIndex == 0u) ? 0.405f :
                                    (SceneIndex == 7u) ? 0.262f :
                                    (SceneIndex == 3u || SceneIndex == 5u) ? 0.372f : 0.382f;
            C.X = std::pow(Aces(C.X) * VigMul, 1.0f / 2.2f) * SceneFade;
            C.Y = std::pow(Aces(C.Y) * VigMul, 1.0f / 2.2f) * SceneFade;
            C.Z = std::pow(Aces(C.Z) * VigMul, 1.0f / 2.2f) * SceneFade;
            const size_t Out = (static_cast<size_t>(Y) * W + X) * 4u;
            OutRgba8[Out + 0u] = static_cast<uint8_t>(std::clamp(C.X * 255.0f, 0.0f, 255.0f));
            OutRgba8[Out + 1u] = static_cast<uint8_t>(std::clamp(C.Y * 255.0f, 0.0f, 255.0f));
            OutRgba8[Out + 2u] = static_cast<uint8_t>(std::clamp(C.Z * 255.0f, 0.0f, 255.0f));
            OutRgba8[Out + 3u] = 255u;
        }
    }
}

} // namespace Frontier::Components::Instrumentation::FrontierOs::ScreensaverSim

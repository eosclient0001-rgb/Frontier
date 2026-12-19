/*============================================================================================================================================
                                                    FRONTIEROSSCREENSAVER.SLANG
============================================================================================================================================*/
// 1:1 Slang port of all 8 FrontierOS particle screensavers (Filament, Abyss, Bloom, Silk, Rose, Tulips, Lilies, Cherry blossom)
// plus half-float capsule-DOF additive accumulation, 2-level bloom, ACES tonemap, vignette, chromatic aberration & film grain.

struct ScreensaverUniformBlock
{
    float4x4 ViewProj;
    float4   ResTimeScene;  // x = W, y = H, z = uT, w = SceneIndex (0..7)
    float4   CamPosPxK;     // xyz = uCam, w = uPxK
    float4   DofGain;       // x = uFocus, y = uAperture, z = uMaxR, w = uGain
    float4   Counts0;       // x = uA, y = uB, z = uC, w = uD
    float4   Counts1;       // x = uE, y = uF, z = uG, w = uH
    float4   SceneK;        // xyz = uK, w = unused
    float4   PostParams;    // x = Exposure, y = Bloom, z = Fade, w = Threshold
    float4   PassDir;       // xy = uDir / uPx, zw = unused
};

[[vk::binding(0, 0)]] ConstantBuffer<ScreensaverUniformBlock> SaverUniforms;
[[vk::binding(1, 0)]] Sampler2D                             SourceTex0;
[[vk::binding(2, 0)]] Sampler2D                             BloomTex1;
[[vk::binding(3, 0)]] Sampler2D                             BloomTex2;

static const float PI  = 3.14159265;
static const float TAU = 6.28318530;

// ------------------------------------------------------------------------------------------------------------
// Shared noise, hash, trail and flower helpers
// ------------------------------------------------------------------------------------------------------------
uint Hu(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float Rnd(uint i, uint k) { return float(Hu(i * 0x9E3779B9u + Hu(k + 0x632BE5ABu)) & 0xffffffu) / 16777216.0; }
float3 Rnd3(uint i, uint k) { return float3(Rnd(i, k), Rnd(i, k + 1u), Rnd(i, k + 2u)); }

float3 Mod289(float3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
float4 Mod289(float4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
float4 Permute(float4 x) { return Mod289(((x * 34.0) + 10.0) * x); }
float4 TaylorInvSqrt(float4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float SNoise(float3 v)
{
    const float2 C = float2(1.0 / 6.0, 1.0 / 3.0);
    const float4 D = float4(0.0, 0.5, 1.0, 2.0);
    float3 i  = floor(v + dot(v, C.yyy));
    float3 x0 = v - i + dot(i, C.xxx);
    float3 g  = step(x0.yzx, x0.xyz);
    float3 l  = 1.0 - g;
    float3 i1 = min(g.xyz, l.zxy);
    float3 i2 = max(g.xyz, l.zxy);
    float3 x1 = x0 - i1 + C.xxx;
    float3 x2 = x0 - i2 + C.yyy;
    float3 x3 = x0 - D.yyy;
    i = Mod289(i);
    float4 p = Permute(Permute(Permute(
        i.z + float4(0.0, i1.z, i2.z, 1.0)) +
        i.y + float4(0.0, i1.y, i2.y, 1.0)) +
        i.x + float4(0.0, i1.x, i2.x, 1.0));
    float  n_ = 0.142857142857;
    float3 ns = n_ * D.wyz - D.xzx;
    float4 j  = p - 49.0 * floor(p * ns.z * ns.z);
    float4 x_ = floor(j * ns.z);
    float4 y_ = floor(j - 7.0 * x_);
    float4 x  = x_ * ns.x + ns.yyyy;
    float4 y  = y_ * ns.x + ns.yyyy;
    float4 h  = 1.0 - abs(x) - abs(y);
    float4 b0 = float4(x.xy, y.xy);
    float4 b1 = float4(x.zw, y.zw);
    float4 s0 = floor(b0) * 2.0 + 1.0;
    float4 s1 = floor(b1) * 2.0 + 1.0;
    float4 sh = -step(h, float4(0.0, 0.0, 0.0, 0.0));
    float4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    float4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    float3 p0 = float3(a0.xy, h.x);
    float3 p1 = float3(a0.zw, h.y);
    float3 p2 = float3(a1.xy, h.z);
    float3 p3 = float3(a1.zw, h.w);
    float4 norm = TaylorInvSqrt(float4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    float4 m = max(0.5 - float4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 105.0 * dot(m * m, float4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float Gauss(float x, float w) { return exp(-x * x / (w * w)); }
float H21(float2 p) { p = frac(p * float2(123.34, 456.21)); p += dot(p, p + 45.32); return frac(p.x * p.y); }
float Vn(float2 p)
{
    float2 i = floor(p), f = frac(p);
    f = f * f * (3.0 - 2.0 * f);
    return lerp(lerp(H21(i), H21(i + float2(1, 0)), f.x), lerp(H21(i + float2(0, 1)), H21(i + float2(1, 1)), f.x), f.y);
}
float Fbm(float2 p)
{
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; ++i) { s += a * Vn(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
}

float3 Bez3(float3 p0, float3 p1, float3 p2, float3 p3, float t)
{
    float it = 1.0 - t;
    return it * it * it * p0 + 3.0 * it * it * t * p1 + 3.0 * it * t * t * p2 + t * t * t * p3;
}
float3 RotX(float3 p, float a) { return float3(p.x, p.y * cos(a) - p.z * sin(a), p.y * sin(a) + p.z * cos(a)); }
float3 RotZ(float3 p, float a) { return float3(p.x * cos(a) - p.y * sin(a), p.x * sin(a) + p.y * cos(a), p.z); }

struct Trail
{
    int   path;
    float s0;
    float s1;
    float br;
    uint  seed;
};

Trail TrailAt(int idx, int PP, int NT, float speed, float len, float uT, float gEnd)
{
    Trail T;
    int per = PP * NT;
    T.path  = idx / per;
    int r   = idx - T.path * per;
    int pp  = r / NT;
    int i   = r - pp * NT;
    T.seed  = uint(T.path * 131 + pp * 7919 + 17);
    float sp   = speed * (0.6 + 0.8 * Rnd(T.seed, 1u));
    float head = frac(Rnd(T.seed, 2u) + uT * sp) * (1.0 + len * 1.1);
    float ds   = len / float(NT);
    float fi   = float(i) + gEnd;
    float se   = head - fi * ds;
    T.br   = pow(max(1.0 - fi / float(NT), 0.0), 1.5) * smoothstep(0.0, 0.03, se) * smoothstep(1.0, 0.94, se);
    T.s0   = clamp(head - float(i) * ds, 0.0, 1.0);
    T.s1   = clamp(head - float(i + 1) * ds, 0.0, 1.0);
    return T;
}

// ------------------------------------------------------------------------------------------------------------
// Scene 1: Filament
// ------------------------------------------------------------------------------------------------------------
float3 S1Arch(float vv, float u, float rs, float uT)
{
    float  r  = 0.42 + 3.1 * vv;
    float  th = lerp(3.85, -0.6, u);
    float3 p  = float3(1.35 + r * 1.2 * cos(th), -1.85 + r * sin(th), 0.0);
    float3 q  = float3(p.xy * 0.3, uT * 0.022);
    p.x += 0.5 * SNoise(q);
    p.y += 0.5 * SNoise(q + float3(5.2, 1.3, 0.0));
    p.z  = (0.46 - vv) * 2.6 + 0.55 * SNoise(q * 0.8 + float3(2.0, 9.0, 0.0)) + (rs - 0.5) * 0.06;
    return p;
}
float3 S1Halo(float vv, float u, float rs, float uT)
{
    float  r  = 0.55 + vv * 0.6;
    float  th = u * TAU + uT * 0.015 + rs * 0.2;
    float3 p  = float3(-2.7 + r * 1.25 * cos(th), 1.75 + r * sin(th), -1.9 - vv * 0.5);
    float3 q  = float3(p.xy * 0.45, uT * 0.03);
    p.xy += 0.28 * float2(SNoise(q), SNoise(q + float3(3.1, 7.0, 0.0)));
    return p;
}
void SegScene1(int pid, float uT, float gEnd, out float3 a, out float3 b, out float3 col, out float wid)
{
    int S = int(SaverUniforms.Counts0.x), P = int(SaverUniforms.Counts0.y);
    float3 tint = float3(0.70, 0.93, 0.92);
    if (pid < S * P)
    {
        int s = pid / P, j = pid - s * P;
        uint us = uint(s);
        float rs = Rnd(us, 1u);
        int SH = int(float(S) * 0.86);
        bool lp = s >= SH;
        float vv = lp ? float(s - SH) / float(S - SH) : float(s) / float(SH);
        vv += (Rnd(us, 2u) - 0.5) * 1.6 / float(S);
        float u0 = float(j) / float(P), u1 = float(j + 1) / float(P);
        a = lp ? S1Halo(vv, u0, rs, uT) : S1Arch(vv, u0, rs, uT);
        b = lp ? S1Halo(vv, u1, rs, uT) : S1Arch(vv, u1, rs, uT);
        float ue    = lerp(u0, u1, gEnd);
        float band  = pow(0.5 + 0.5 * SNoise(float3(vv * 10.0, lp ? 3.0 : 0.7, 0.0)), 3.0) * 1.6;
        float br    = band * (0.2 + 0.8 * rs * rs) + 0.035;
        float along = 0.5 + 0.5 * SNoise(float3(ue * 4.0, vv * 4.0, uT * 0.05 + rs * 3.0));
        float ph    = frac(ue * 2.0 - uT * (0.012 + 0.02 * rs) + rs * 7.0);
        float bead  = Gauss(ph - 0.5, 0.022) * 2.6 * step(0.55, Rnd(us, 3u));
        float ends  = lp ? 1.0 : smoothstep(0.0, 0.07, ue) * smoothstep(1.0, 0.93, ue);
        col = tint * br * (along + bead) * ends;
        wid = 0.006 * (0.6 + rs);
        return;
    }
    int g = pid - S * P; uint ug = uint(g);
    float vv = pow(Rnd(ug, 5u), 0.8) * 0.95;
    float u  = frac(Rnd(ug, 6u) + uT * 0.006 * (0.5 + Rnd(ug, 7u)));
    a = S1Arch(vv, u, Rnd(ug, 8u), uT) + (Rnd3(ug, 9u) - 0.5) * float3(0.18, 0.18, 0.6);
    b = a;
    float tw  = 0.65 + 0.35 * sin(uT * (0.5 + 0.6 * Rnd(ug, 12u)) + Rnd(ug, 13u) * 30.0);
    float env = sin(PI * u);
    col = tint * (0.5 + 2.2 * pow(Rnd(ug, 14u), 4.0)) * tw * env * 0.5;
    wid = 0.01 + 0.022 * Rnd(ug, 15u);
}

// ------------------------------------------------------------------------------------------------------------
// Scene 2: Abyss
// ------------------------------------------------------------------------------------------------------------
float S2Wob(float a, float uT) { return 0.06 * SNoise(float3(a * 2.6, uT * 0.022, 1.0)) + 0.02 * SNoise(float3(a * 9.0, uT * 0.035, 4.0)); }
float S2RimR(float a, float uT) { return SaverUniforms.SceneK.z + S2Wob(a, uT); }
float3 S2RimP(float a, float off, float uT) { float R = S2RimR(a, uT) + off; return float3(SaverUniforms.SceneK.x + R * cos(a), SaverUniforms.SceneK.y + R * sin(a), 0.0); }
float3 S2Fiber(float ab, float lane, float s, float uT)
{
    float bend = 0.24 * SNoise(float3(s * 1.5, ab * 2.4, uT * 0.018)) + 0.07 * SNoise(float3(s * 4.5, ab * 6.0, uT * 0.03));
    float fan  = lane * (0.012 + 0.07 * s * s) + 0.03 * s * s * SNoise(float3(s * 6.0, lane * 9.0 + ab * 13.0, uT * 0.04));
    float a    = ab + bend * s + fan;
    float rho  = s * (S2RimR(a, uT) - 0.035);
    float3 p   = float3(SaverUniforms.SceneK.x + rho * cos(a), SaverUniforms.SceneK.y + rho * sin(a), 0.0);
    p.z = 0.3 * SNoise(float3(s * 2.0, ab * 3.0, uT * 0.02)) * (1.0 - s);
    return p;
}
float S2Lace(float3 p, float uT) { return abs(SNoise(float3(p.xy * 3.2, uT * 0.02))) + 0.5 * abs(SNoise(float3(p.xy * 7.0 + 3.0, uT * 0.03))); }
void SegScene2(int pid, float uT, float gEnd, out float3 a, out float3 b, out float3 col, out float wid)
{
    int F = int(SaverUniforms.Counts0.x), Q = int(SaverUniforms.Counts0.y), NC = int(SaverUniforms.Counts0.z), ND = int(SaverUniforms.Counts0.w), NS = int(SaverUniforms.Counts1.x);
    int n0 = F * Q, n1 = n0 + NC, n2 = n1 + ND, n3 = n2 + NS;
    if (pid < n0)
    {
        int f = pid / Q, j = pid - f * Q; uint uf = uint(f);
        int bundle = f / 14; uint ub = uint(bundle); int NB = (F + 13) / 14;
        float ab = lerp(-0.86, 0.86, (float(bundle) + Rnd(ub, 1u)) / float(NB));
        float lane = Rnd(uf, 2u) * 2.0 - 1.0, rs = Rnd(uf, 3u);
        float s0 = lerp(0.12, 1.0, float(j) / float(Q)), s1 = lerp(0.12, 1.0, float(j + 1) / float(Q));
        a = S2Fiber(ab, lane, s0, uT); b = S2Fiber(ab, lane, s1, uT);
        float se = lerp(s0, s1, gEnd);
        float hot = pow(Rnd(ub, 4u), 1.6) * (0.5 + 0.5 * rs);
        float3 c = lerp(float3(0.12, 0.34, 1.0), float3(0.82, 0.93, 1.0), smoothstep(0.15, 0.85, hot) * smoothstep(1.0, 0.45, se));
        float drift = 0.65 + 0.35 * SNoise(float3(se * 3.0, ab * 5.0 + lane, uT * 0.04));
        float lum = (0.1 + 0.85 * hot) * drift * smoothstep(1.0, 0.88, se) * smoothstep(0.12, 0.4, se) * (0.45 + 0.75 * smoothstep(0.9, 0.3, se));
        col = c * lum; wid = 0.0035 + 0.005 * rs;
        return;
    }
    if (pid < n1)
    {
        int k = pid - n0; int half_ = NC / 2; bool twin = k >= half_; int kk = twin ? k - half_ : k;
        float a0 = lerp(-0.95, 0.95, float(kk) / float(half_)), a1 = lerp(-0.95, 0.95, float(kk + 1) / float(half_));
        float off = twin ? 0.035 + 0.012 * SNoise(float3(a0 * 7.0, uT * 0.04, 7.0)) : 0.0;
        a = S2RimP(a0, off, uT); b = S2RimP(a1, off, uT);
        float ae = lerp(a0, a1, gEnd);
        float flick = 0.8 + 0.2 * SNoise(float3(ae * 14.0, uT * 0.12, 2.0));
        col = (twin ? float3(0.25, 0.75, 1.0) * 0.4 : float3(0.9, 0.97, 1.0) * 1.4) * flick;
        wid = twin ? 0.006 : 0.008;
        return;
    }
    if (pid < n2)
    {
        int k = pid - n1; uint uk = uint(k);
        float a0 = lerp(-0.95, 0.95, Rnd(uk, 1u));
        bool outside = Rnd(uk, 2u) < 0.45;
        float off = outside ? 0.012 + 0.13 * pow(Rnd(uk, 3u), 1.5) : -(0.012 + 0.6 * pow(Rnd(uk, 3u), 1.8));
        a = S2RimP(a0, off, uT) + float3(0.0, 0.0, (Rnd(uk, 5u) - 0.5) * 0.15); b = a;
        float L = S2Lace(a, uT);
        float keep = outside ? 0.35 + 0.65 * smoothstep(0.55, 0.12, L) : smoothstep(0.32, 0.08, L);
        float3 c = outside ? lerp(float3(0.2, 0.78, 1.0), float3(0.12, 0.35, 1.0), Rnd(uk, 4u))
                           : lerp(float3(0.42, 0.36, 1.0), float3(0.8, 0.88, 1.0), pow(Rnd(uk, 4u), 3.0));
        float tw = 0.75 + 0.25 * sin(uT * (0.6 + Rnd(uk, 6u)) + Rnd(uk, 7u) * 40.0);
        float fade = outside ? 1.0 : smoothstep(-0.62, -0.1, off);
        col = c * (outside ? 0.38 : 0.3) * keep * tw * fade * (0.5 + 1.5 * pow(Rnd(uk, 8u), 3.0));
        wid = 0.008 + 0.012 * pow(Rnd(uk, 9u), 2.0);
        return;
    }
    if (pid < n3)
    {
        int k = pid - n2; uint uk = uint(k);
        if (Rnd(uk, 1u) < 0.7)
        {
            int f = int(Rnd(uk, 2u) * float(F)); uint uf = uint(f); int bundle = f / 14; uint ub = uint(bundle); int NB = (F + 13) / 14;
            float ab = lerp(-0.86, 0.86, (float(bundle) + Rnd(ub, 1u)) / float(NB));
            float lane = Rnd(uf, 2u) * 2.0 - 1.0;
            float sp = 0.012 + 0.02 * Rnd(uk, 3u);
            float sA = frac(Rnd(uk, 4u) + uT * sp), sB = sA - 0.006;
            a = S2Fiber(ab, lane, lerp(0.15, 1.0, sA), uT); b = S2Fiber(ab, lane, lerp(0.15, 1.0, max(sB, 0.0)), uT);
            float env = sin(PI * sA);
            col = lerp(float3(0.6, 0.85, 1.0), float3(1.0, 1.0, 1.0), Rnd(uk, 5u)) * env * (1.0 - 0.65 * gEnd) * 0.55;
            wid = 0.006 + 0.004 * Rnd(uk, 6u);
        }
        else
        {
            float a0 = lerp(-0.8, 0.8, Rnd(uk, 2u));
            float rho = SaverUniforms.SceneK.z * (1.0 - 0.5 * pow(Rnd(uk, 3u), 1.8)) - 0.06;
            a = float3(SaverUniforms.SceneK.x + rho * cos(a0), SaverUniforms.SceneK.y + rho * sin(a0), (Rnd(uk, 4u) - 0.5) * 0.4); b = a;
            float tw = 0.3 + 0.7 * pow(0.5 + 0.5 * sin(uT * (0.7 + 1.2 * Rnd(uk, 5u)) + Rnd(uk, 6u) * 50.0), 3.0);
            col = lerp(float3(1.0, 0.85, 0.62), float3(0.85, 0.9, 1.0), Rnd(uk, 7u)) * tw * 0.6;
            wid = 0.006 + 0.006 * Rnd(uk, 8u);
        }
        return;
    }
    a = float3(0, 0, 0); b = a; col = a; wid = 0.0;
}

// ------------------------------------------------------------------------------------------------------------
// Scene 3: Bloom
// ------------------------------------------------------------------------------------------------------------
float S3PulseAt(float r, float uT)
{
    float p = frac(uT / 4.5), Rp = p * 4.6 - 0.2;
    return Gauss(r - Rp, 0.22) * (1.0 - 0.55 * p) + 0.45 * Gauss(r - (Rp - 0.55), 0.3) * (1.0 - p);
}
float3 S3Petal(int k, float u, float v, float uT, float NP)
{
    float fk = float(k);
    float cl = (0.5 - 0.5 * cos(uT * 0.21 - fk * 0.32)) * 0.75;
    float phi = fk * TAU / NP + 0.12 * sin(fk * 2.3) + uT * 0.018 + 0.07 * sin(uT * 0.45 + fk * 1.3);
    float L = (2.75 + 0.3 * sin(fk * 1.7)) * (1.0 - 0.1 * cl);
    float w = 1.12 * pow(sin(PI * clamp(u * 0.9 + 0.1, 0.0, 1.0)), 0.65) * (1.0 - 0.22 * u) * (1.0 - 0.18 * cl);
    float breathe = 0.05 * sin(uT * 0.55 + fk * 1.1);
    float x = 0.6 + u * L * (1.0 - 0.28 * cl);
    float flutter = (0.05 * sin(uT * 0.9 + u * 5.0 + fk * 2.0) + 0.035 * sin(uT * 1.7 + u * 9.0 - fk)) * u * u;
    float y = 0.95 * u - 0.6 * u * u + cl * 1.35 * u * u + (0.42 + breathe + 0.25 * cl) * v * v * u + flutter;
    float z = v * w + 0.08 * u * u * sin(fk * 3.1) + 0.05 * u * sin(uT * 0.6 + fk * 2.2 + v * 2.0);
    float c = cos(phi), s = sin(phi);
    return float3(c * x - s * z, y, s * x + c * z);
}
void SegScene3(int pid, float uT, float gEnd, out float3 a, out float3 b, out float3 col, out float wid)
{
    int NP = int(SaverUniforms.Counts0.x), FP = int(SaverUniforms.Counts0.y), SP = int(SaverUniforms.Counts0.z), ND = int(SaverUniforms.Counts0.w);
    int NR = int(SaverUniforms.Counts1.x), NU = int(SaverUniforms.Counts1.y), VG = int(SaverUniforms.Counts1.z), NH = int(SaverUniforms.Counts1.w);
    int n0 = NP * FP * SP, n1 = n0 + ND, n2 = n1 + NR, n3 = n2 + 400, n4 = n3 + NU;
    int n5 = n4 + VG * NP * 2 * 10, n6 = n5 + NH;
    float3 green = float3(0.22, 1.0, 0.45), cyan = float3(0.15, 0.85, 1.0), blue = float3(0.12, 0.32, 1.0);
    a = float3(0, 0, 0); b = a; col = a; wid = 0.0;
    if (pid < n0)
    {
        int perP = FP * SP; int k = pid / perP; int r = pid - k * perP; int f = r / SP; int j = r - f * SP;
        uint uf = uint(k * 1000 + f); float rs = Rnd(uf, 1u);
        float v = ((float(f) + Rnd(uf, 2u)) / float(FP) * 2.0 - 1.0) * 0.985;
        float u0 = float(j) / float(SP), u1 = float(j + 1) / float(SP);
        a = S3Petal(k, u0, v, uT, float(NP)); b = S3Petal(k, u1, v, uT, float(NP));
        float ue = lerp(u0, u1, gEnd), av = abs(v);
        float3 c = lerp(green, cyan, smoothstep(0.55, 1.0, av));
        c = lerp(c, blue, smoothstep(0.5, 1.0, ue) * 0.75);
        float glow = 0.16 + 0.85 * exp(-ue * 2.6);
        float pr = S3PulseAt(0.6 + ue * 2.75, uT) * (0.6 + 0.4 * rs);
        float shimmer = 0.7 + 0.3 * SNoise(float3(ue * 7.0 - uT * 0.25, v * 9.0, float(k) * 3.7));
        col = (c * (glow * (0.7 + 0.3 * rs) * shimmer + 2.0 * pow(av, 10.0) * (0.4 + 0.6 * smoothstep(0.0, 0.3, ue)))
            + lerp(float3(0.45, 1.0, 0.75), float3(0.6, 0.95, 1.0), av) * pr * 1.6)
            * smoothstep(1.0, 0.94, ue) * 0.3 * (0.15 + 0.85 * smoothstep(0.0, 0.18, ue));
        wid = 0.0045 + 0.004 * rs;
    }
    else if (pid < n1)
    {
        int i = pid - n0; float fi = float(i) + 0.5; float rr = sqrt(fi / float(ND)); float th = fi * 2.399963 + uT * 0.01;
        float Rd = 0.62;
        a = float3(rr * Rd * cos(th), 0.34 * sqrt(max(1.0 - rr * rr, 0.0)) + 0.03, rr * Rd * sin(th)); b = a;
        float3 n = normalize(float3(a.x, (a.y - 0.03) * 3.4, a.z));
        float light = 0.35 + 0.65 * max(dot(n, normalize(float3(-0.3, 0.9, 0.4))), 0.0);
        float pulse = 0.8 + 0.2 * sin(rr * 26.0 - uT * 1.2) + 2.2 * S3PulseAt(rr * Rd, uT);
        col = lerp(float3(0.1, 0.45, 0.7), float3(0.3, 1.0, 0.75), smoothstep(0.85, 0.2, rr)) * light * pulse * 0.9;
        wid = 0.016;
    }
    else if (pid < n2)
    {
        int i = pid - n1; int half_ = NR / 2; bool second = i >= half_; int ii = second ? i - half_ : i;
        float rad = second ? 0.74 : 0.69, spin = second ? -0.08 : 0.11, tilt = second ? 0.025 : 0.018;
        int nodes = 56, lineSegs = half_ - nodes;
        if (ii < lineSegs)
        {
            float t0 = float(ii) / float(lineSegs) * TAU + uT * spin, t1 = float(ii + 1) / float(lineSegs) * TAU + uT * spin;
            a = float3(rad * cos(t0), 0.07 + tilt * sin(t0 * 2.0 + uT * 0.3), rad * sin(t0));
            b = float3(rad * cos(t1), 0.07 + tilt * sin(t1 * 2.0 + uT * 0.3), rad * sin(t1));
            col = float3(0.6, 1.0, 0.9) * (0.55 + 1.5 * S3PulseAt(rad, uT)); wid = 0.004;
        }
        else
        {
            float t0 = float(ii - lineSegs) / float(nodes) * TAU + uT * spin;
            a = float3(rad * cos(t0), 0.07 + tilt * sin(t0 * 2.0 + uT * 0.3), rad * sin(t0)); b = a;
            col = float3(0.85, 1.0, 0.95) * (0.9 + 0.5 * sin(uT * 2.0 + t0 * 5.0) + 2.0 * S3PulseAt(rad, uT)); wid = 0.022;
        }
    }
    else if (pid < n3)
    {
        int i = pid - n2; float t0 = float(i) / 400.0, t1 = float(i + 1) / 400.0;
        a = Bez3(float3(0.72, 0.1, 0.1), float3(1.8, 0.2, 0.9), float3(3.0, 0.9, -0.2), float3(5.5, 2.6, -1.4), t0)
          + float3(0.0, 0.06 * sin(t0 * 9.0 + uT * 0.7), 0.0);
        b = Bez3(float3(0.72, 0.1, 0.1), float3(1.8, 0.2, 0.9), float3(3.0, 0.9, -0.2), float3(5.5, 2.6, -1.4), t1)
          + float3(0.0, 0.06 * sin(t1 * 9.0 + uT * 0.7), 0.0);
        float te = lerp(t0, t1, gEnd);
        float pulse = Gauss(frac(te * 1.5 - uT * 0.12) - 0.5, 0.03) * 3.0;
        col = float3(0.55, 1.0, 0.95) * (0.5 + pulse) * smoothstep(0.0, 0.04, te); wid = 0.006;
    }
    else if (pid < n4)
    {
        int i = pid - n3; uint ui = uint(i);
        if (Rnd(ui, 1u) < 0.45)
        {
            int k = int(Rnd(ui, 2u) * float(NP)); float u = pow(Rnd(ui, 3u), 0.8), v = Rnd(ui, 4u) * 2.0 - 1.0;
            a = S3Petal(k, u, v, uT, float(NP)); a.y += 0.02 + 0.05 * Rnd(ui, 5u); b = a;
            float tw = 0.4 + 0.6 * pow(0.5 + 0.5 * sin(uT * (1.0 + 2.0 * Rnd(ui, 6u)) + Rnd(ui, 7u) * 40.0), 4.0);
            col = lerp(green, float3(0.6, 1.0, 0.7), Rnd(ui, 8u)) * (tw + 2.5 * S3PulseAt(0.6 + u * 2.75, uT)) * 0.55;
            wid = 0.008 + 0.008 * Rnd(ui, 9u);
        }
        else
        {
            float3 bs = (Rnd3(ui, 10u) - 0.5) * float3(9.0, 4.5, 9.0) + float3(0.0, 1.0, 0.0);
            bs.y = fmod(bs.y + uT * (0.03 + 0.05 * Rnd(ui, 13u)) + 2.25, 4.5) - 1.25;
            if (bs.y < -1.25) bs.y += 4.5;
            bs += 0.25 * float3(SNoise(bs * 0.4 + uT * 0.05), SNoise(bs * 0.4 + 7.0 + uT * 0.05), SNoise(bs * 0.4 + 13.0));
            a = bs; b = bs;
            col = lerp(green, cyan, Rnd(ui, 14u)) * (0.25 + 0.9 * pow(Rnd(ui, 15u), 4.0)) * 0.55;
            wid = 0.01 + 0.02 * Rnd(ui, 16u);
        }
    }
    else if (pid < n5)
    {
        Trail T = TrailAt(pid - n4, 2, 10, 0.075, 0.16, uT, gEnd);
        int k = T.path / VG, lane = T.path - k * VG;
        float v = ((float(lane) + Rnd(uint(T.path), 9u)) / float(VG) * 2.0 - 1.0) * 0.97;
        a = S3Petal(k, T.s0, v, uT, float(NP)); b = S3Petal(k, T.s1, v, uT, float(NP));
        float se = lerp(T.s0, T.s1, gEnd);
        float3 c = lerp(lerp(float3(0.5, 1.0, 0.65), cyan, smoothstep(0.5, 1.0, abs(v))), float3(0.85, 1.0, 0.95), pow(T.br, 3.0));
        col = c * T.br * (0.9 + 1.2 * S3PulseAt(0.6 + se * 2.75, uT)) * 0.9; wid = 0.007;
    }
    else if (pid < n6)
    {
        int i = pid - n5; uint ui = uint(i);
        int k = int(Rnd(ui, 1u) * float(NP)); float u = lerp(0.45, 1.0, sqrt(Rnd(ui, 2u))); float v = Rnd(ui, 3u) < 0.5 ? -1.0 : 1.0;
        if (u > 0.92) v *= Rnd(ui, 4u);
        float age = frac(Rnd(ui, 5u) + uT * (0.05 + 0.06 * Rnd(ui, 6u)));
        float3 E = S3Petal(k, u, v, uT, float(NP));
        float3 curl = float3(SNoise(E * 1.2 + 3.0 + uT * 0.04), SNoise(E * 1.2 + 11.0 + uT * 0.04), SNoise(E * 1.2 + 19.0));
        float3 drift = curl * 0.55 + float3(0.0, 0.6, 0.0);
        a = E + drift * age; b = E + drift * max(age - 0.035, 0.0);
        col = lerp(float3(0.6, 1.0, 0.8), green, age) * pow(1.0 - age, 2.0) * smoothstep(0.0, 0.04, age) * (1.0 - 0.6 * gEnd) * 0.8;
        wid = 0.007;
    }
}

// ------------------------------------------------------------------------------------------------------------
// Scene 4: Silk
// ------------------------------------------------------------------------------------------------------------
float3 S4Silk(float u, float v, float uT)
{
    float  x   = (u - 0.5) * 8.4;
    float  tw  = 1.35 * sin(0.55 * x + 0.32 * uT) + 0.75 * sin(1.2 * x - 0.24 * uT + 1.0);
    float  W   = 0.62 + 0.24 * sin(0.8 * x + 0.2 * uT + 2.0);
    float3 c   = float3(x, 0.38 * sin(0.72 * x + 0.42 * uT) + 0.12 * sin(1.9 * x - 0.3 * uT), 0.5 * sin(0.48 * x - 0.28 * uT));
    float3 bn  = float3(0.0, cos(tw), sin(tw));
    float3 nn  = float3(0.0, -sin(tw), cos(tw));
    float  fold= 0.15 * sin(v * 3.3 + x * 1.7 - uT * 0.55) + 0.24 * SNoise(float3(x * 0.65, v * 1.25, uT * 0.11));
    return c + bn * (v * W) + nn * fold * (0.35 + 0.65 * abs(v));
}
float3 S4Sheen(float3 p, float3 N, float u, float v, float uT, out float lum)
{
    float3 V = normalize(SaverUniforms.CamPosPxK.xyz - p);
    float  nv = dot(N, V); if (nv < 0.0) { N = -N; nv = -nv; }
    float  f = 1.0 - nv;
    float3 L = normalize(float3(-0.45, 0.8, 0.45));
    float  diff = max(dot(N, L), 0.0);
    float  spec = pow(max(dot(reflect(-L, N), V), 0.0), 22.0);
    float  x = (u - 0.5) * 8.4;
    float  h = f * 0.95 + 0.22 * SNoise(float3(x * 0.3, v * 0.9, uT * 0.05)) + 0.12 * v;
    float3 c = lerp(float3(1.0, 0.52, 0.16), float3(1.0, 0.36, 0.55), smoothstep(0.12, 0.42, h));
    c = lerp(c, float3(0.32, 0.42, 1.0), smoothstep(0.42, 0.75, h));
    c = lerp(c, float3(0.55, 0.85, 1.0), smoothstep(0.78, 1.1, h));
    lum = 0.06 + 0.55 * diff + 0.9 * spec + 0.7 * pow(f, 3.0);
    return c;
}
void SegScene4(int pid, float uT, float gEnd, out float3 a, out float3 b, out float3 col, out float wid)
{
    int VL = int(SaverUniforms.Counts0.x), SL = int(SaverUniforms.Counts0.y), ND = int(SaverUniforms.Counts0.z);
    if (pid < VL * SL)
    {
        int l = pid / SL, j = pid - l * SL; uint ul = uint(l); float rs = Rnd(ul, 1u);
        float v = ((float(l) + Rnd(ul, 2u)) / float(VL)) * 2.0 - 1.0;
        float u0 = float(j) / float(SL), u1 = float(j + 1) / float(SL);
        a = S4Silk(u0, v, uT); b = S4Silk(u1, v, uT);
        float ue = lerp(u0, u1, gEnd); float3 pe = gEnd > 0.5 ? b : a;
        float e = 0.003;
        float3 N = normalize(cross(S4Silk(ue + e, v, uT) - S4Silk(ue - e, v, uT), S4Silk(ue, v + e, uT) - S4Silk(ue, v - e, uT)));
        float lum; float3 c = S4Sheen(pe, N, ue, v, uT, lum);
        float x = (ue - 0.5) * 8.4;
        float soft = 0.78 + 0.22 * SNoise(float3(x * 0.35, v * 1.4, uT * 0.05));
        float edge = smoothstep(1.0, 0.86, abs(v));
        float ends = smoothstep(0.0, 0.1, ue) * smoothstep(1.0, 0.9, ue);
        col = c * lum * soft * (0.85 + 0.15 * rs) * (0.35 + 0.65 * edge) * ends * 0.5;
        wid = 0.0032 + 0.0018 * rs;
        return;
    }
    int i = pid - VL * SL; uint ui = uint(i);
    if (i < ND)
    {
        float u = Rnd(ui, 1u); bool shed = Rnd(ui, 2u) < 0.6;
        float v = shed ? (Rnd(ui, 3u) < 0.5 ? -1.0 : 1.0) * (0.96 + 0.04 * Rnd(ui, 4u)) : Rnd(ui, 4u) * 2.0 - 1.0;
        float3 p = S4Silk(u, v, uT);
        float e = 0.004; float3 N = normalize(cross(S4Silk(u + e, v, uT) - p, S4Silk(u, v + e, uT) - p));
        float lum; float3 c = S4Sheen(p, N, u, v, uT, lum);
        float age = frac(Rnd(ui, 5u) + uT * 0.07 * (0.5 + Rnd(ui, 6u)));
        if (shed)
        {
            float3 drift = float3(SNoise(p * 0.8 + 3.0 + uT * 0.04), SNoise(p * 0.8 + 11.0 + uT * 0.04), SNoise(p * 0.8 + 19.0)) * 0.9;
            p += (drift + float3(-0.25, 0.15, 0.0) + N * sign(v) * 0.3) * age;
        }
        else { p += N * 0.03 * (Rnd(ui, 7u) - 0.5); age = 0.3; }
        a = p; b = p;
        float tw = 0.5 + 0.5 * sin(uT * 3.0 + Rnd(ui, 8u) * 40.0);
        col = c * (0.25 + lum) * (1.0 - age) * (0.4 + 0.6 * tw) * (shed ? 0.7 : 0.45) * smoothstep(0.0, 0.1, u) * smoothstep(1.0, 0.9, u);
        wid = 0.007 + 0.01 * pow(Rnd(ui, 9u), 2.0);
        return;
    }
    a = float3(0, 0, 0); b = a; col = a; wid = 0.0;
}

// ------------------------------------------------------------------------------------------------------------
// Unified Flower Scenes 5..8 (Rose, Tulips, Lilies, Cherry Blossom)
// ------------------------------------------------------------------------------------------------------------
float3 RoseC(int r) { return r == 0 ? float3(-0.35, 0.25, 0.0) : (r == 1 ? float3(2.4, -0.45, -1.3) : float3(-2.8, -0.6, -1.0)); }
float  RoseS(int r) { return r == 0 ? 1.0 : (r == 1 ? 0.68 : 0.5); }
float  RoseOpen(int r) { return r == 0 ? 1.0 : (r == 1 ? 0.8 : 0.34); }
float3 RoseX(int r, float3 p, float uT)
{
    float fr = float(r);
    float bq = 0.85 + 0.07 * sin(uT * 0.2 + fr * 2.0), g = 0.1 * sin(uT * 0.15 + fr * 1.7) + (r == 1 ? -0.25 : (r == 2 ? 0.3 : 0.0));
    return RoseC(r) + RotZ(RotX(p * RoseS(r), bq), g);
}
float3 TulC(int f) { float fr = float(f); return float3(-3.3 + 1.65 * fr, -0.25 + 0.3 * sin(fr * 2.3 + 0.5), f == 2 ? 0.3 : -0.5 * abs(sin(fr * 1.7))); }
float  TulS(int f) { return 0.8 + 0.13 * sin(float(f) * 3.1); }
float3 TulX(int f, float3 p, float uT)
{
    float fr = float(f);
    float bq = 0.3 + 0.05 * sin(uT * 0.3 + fr), g = -0.07 * (fr - 2.0) + 0.07 * sin(uT * 0.35 + fr * 1.3);
    return TulC(f) + RotZ(RotX(p * TulS(f), bq), g);
}
float3 TulPal(int f) { return f == 0 ? float3(1.0, 0.1, 0.16) : (f == 1 ? float3(1.0, 0.42, 0.06) : (f == 2 ? float3(1.0, 0.18, 0.52) : (f == 3 ? float3(1.0, 0.75, 0.12) : float3(0.72, 0.25, 1.0)))); }
float3 LilC(int r) { return r == 0 ? float3(-0.5, 0.15, 0.0) : (r == 1 ? float3(2.5, -0.35, -1.2) : float3(-3.0, -0.4, -1.1)); }
float  LilS(int r) { return r == 0 ? 1.0 : (r == 1 ? 0.74 : 0.6); }
float  LilOpen(int r) { return r == 0 ? 1.0 : (r == 1 ? 0.85 : 0.22); }
float3 LilX(int r, float3 p, float uT)
{
    float fr = float(r);
    float bq = 0.8 + 0.07 * sin(uT * 0.2 + fr * 2.0), g = 0.08 * sin(uT * 0.15 + fr * 1.7) + (r == 1 ? -0.3 : (r == 2 ? 0.3 : 0.0));
    return LilC(r) + RotZ(RotX(p * LilS(r), bq), g);
}
float3 CbMainB(float s) { return Bez3(float3(-6.2, -2.6, -0.8), float3(-3.0, -1.0, 0.3), float3(0.2, 0.2, -0.2), float3(4.6, 1.3, -1.0), s); }

float3 FlwStemP(int sc, int k, float s, float uT)
{
    if (sc == 4)
    {
        float fr = float(k);
        float3 top = RoseX(k, float3(0.0, -0.05, 0.0), uT), p2 = RoseX(k, float3(0.12 * sin(fr * 2.0 + 1.0), -1.5, 0.0), uT);
        float3 p1  = float3(top.x + (k == 1 ? -0.6 : 0.5), -3.0, top.z + 0.4), p0 = float3(top.x + (k == 2 ? 0.5 : 0.2), -4.9, top.z + 0.7);
        return Bez3(p0, p1, p2, top, s) + float3(0.08 * sin(uT * 0.3 + s * 3.0 + fr), 0.0, 0.05 * cos(uT * 0.25 + s * 2.0)) * s;
    }
    if (sc == 5)
    {
        float fr = float(k);
        float3 top = TulX(k, float3(0.0, -0.05, 0.0), uT), p2 = TulX(k, float3(0.0, -1.3, 0.0), uT);
        float3 p1  = float3(top.x * 0.92 + 0.2 * sin(fr * 2.0), -3.0, top.z + 0.2), p0 = float3(top.x * 0.85, -5.0, top.z + 0.3);
        return Bez3(p0, p1, p2, top, s);
    }
    if (sc == 6)
    {
        float fr = float(k);
        float3 top = LilX(k, float3(0.0, -0.05, 0.0), uT), p2 = LilX(k, float3(0.1 * sin(fr * 2.0 + 1.0), -1.5, 0.0), uT);
        float3 p1  = float3(top.x + (k == 1 ? -0.6 : 0.5), -3.0, top.z + 0.4), p0 = float3(top.x + (k == 2 ? 0.5 : 0.2), -4.9, top.z + 0.7);
        return Bez3(p0, p1, p2, top, s) + float3(0.08 * sin(uT * 0.3 + s * 3.0 + fr), 0.0, 0.05 * cos(uT * 0.25 + s * 2.0)) * s;
    }
    float3 sway = float3(0.0, 0.05 * sin(uT * 0.35 + s * 2.0 + float(k)), 0.04 * cos(uT * 0.3 + s * 2.5));
    if (k == 0) return CbMainB(s) + sway * s;
    float sk = k == 1 ? 0.38 : (k == 2 ? 0.6 : 0.8);
    float3 o = CbMainB(sk) + sway * sk;
    float3 e = k == 1 ? float3(-0.9, 1.9, 0.5) : (k == 2 ? float3(1.3, -1.3, 0.7) : float3(1.5, 1.4, 0.5));
    return Bez3(o, o + e * 0.35 + float3(0.0, 0.0, 0.2), o + e * 0.75 + float3(0.15, -0.1, 0.0), o + e, s) + sway * s * 1.5;
}

float FlwStemR(int sc, int k, float s)
{
    if (sc == 4) return 0.058 * RoseS(k) * (1.0 - 0.35 * s);
    if (sc == 5) return 0.036 * TulS(k) * (1.0 - 0.3 * s);
    if (sc == 6) return 0.04 * LilS(k) * (1.0 - 0.35 * s);
    return k == 0 ? 0.075 * (1.0 - 0.55 * s) + 0.012 : 0.035 * (1.0 - 0.7 * s) + 0.008;
}

float3 CbC(int f, float uT)
{
    uint uf = uint(f); int k = f - (f / 4) * 4;
    float s = k == 0 ? 0.22 + 0.76 * Rnd(uf, 21u) : 0.3 + 0.7 * Rnd(uf, 21u);
    return FlwStemP(7, k, s, uT) + (Rnd3(uf, 22u) - 0.5) * float3(0.32, 0.32, 0.25) + float3(0.0, 0.0, 0.1);
}
float3 CbN(int f) { return normalize((Rnd3(uint(f), 25u) - 0.5) * 1.6 + float3(0.0, 0.25, 1.0)); }
float  CbS(int f) { return 0.27 + 0.11 * Rnd(uint(f), 28u); }

float3 FlwPetalP(int sc, int f, int i, float u, float v, float uT)
{
    if (sc == 4)
    {
        float ti = (float(i) + 0.5) / 30.0, fr = float(f);
        float op = RoseOpen(f) * (0.86 + 0.14 * sin(uT * 0.17 - ti * 2.5 + fr * 1.7));
        float phi = float(i) * 2.39996 + fr * 1.3 + uT * 0.02 * (f == 1 ? -1.0 : 1.0);
        u *= 1.0 - 0.2 * v * v;
        float L = 0.42 + 0.7 * pow(ti, 0.8);
        float th = lerp(0.05, 0.98, pow(ti, 1.6) * op);
        float curl = smoothstep(0.25, 1.0, ti) * op;
        float am = th + curl * u * u * 0.62;
        float Ah = lerp(1.55, 0.78, pow(ti, 0.8)) * (0.42 + 0.58 * smoothstep(0.0, 0.65, u));
        float ruffle = (0.02 * sin(v * 7.0 + u * 5.0 + uT * 0.5 + float(i)) + 0.01 * sin(v * 15.0 - uT * 0.7)) * u * (0.3 + ti);
        float rho = 0.012 + 0.11 * ti * op + sin(am) * u * L + curl * 0.12 * v * v * u * u + ruffle;
        float y = cos(am) * u * L - curl * 0.05 * v * v * u * u;
        float ang = phi + v * Ah;
        return RoseX(f, float3(cos(ang) * rho, y, sin(ang) * rho), uT);
    }
    if (sc == 5)
    {
        float fr = float(f), w = i < 3 ? 0.0 : 1.0; int k = i < 3 ? i : i - 3;
        float op = 0.12 + 0.12 * sin(uT * 0.16 + fr * 1.9);
        float phi = float(k) * TAU / 3.0 + w * PI / 3.0 + fr * 0.9;
        float uu = u * (1.0 - 0.3 * pow(abs(v), 1.6));
        float L = 1.0 - 0.06 * w;
        float rho = L * ((0.04 + 0.36 * pow(sin(PI * (0.06 + 0.74 * uu)), 0.9)) * (1.0 - 0.1 * w) + op * uu * uu * uu * 0.55);
        rho += 0.012 * sin(v * 6.0 + uT * 0.6 + float(i)) * uu;
        float Ah = PI / 3.0 * (1.12 - 0.12 * w) * (0.45 + 0.55 * smoothstep(0.0, 0.3, uu));
        float ang = phi + v * Ah;
        return TulX(f, float3(cos(ang) * rho, uu * L - 0.05, sin(ang) * rho), uT);
    }
    if (sc == 6)
    {
        float w = float(i - (i / 2) * 2), L = 1.25 - 0.08 * w;
        float phi = float(i) * TAU / 6.0 + float(f) * 0.7;
        float op = LilOpen(f) * (0.88 + 0.12 * sin(uT * 0.18 + float(f) * 1.3 + float(i) * 0.4));
        float2 q = float2(0.03, 0.0); float du = u / 7.0;
        for (int k = 0; k < 7; ++k)
        {
            float uk = (float(k) + 0.5) * du;
            float am = lerp(0.1, 0.4 + 1.9 * smoothstep(0.15, 1.0, uk), op);
            q += float2(sin(am), cos(am)) * du * L;
        }
        float amE = lerp(0.1, 0.4 + 1.9 * smoothstep(0.15, 1.0, u), op);
        float3 R = float3(cos(phi), 0.0, sin(phi)), Tn = float3(-sin(phi), 0.0, cos(phi)), Y = float3(0.0, 1.0, 0.0);
        float3 Nr = R * cos(amE) - Y * sin(amE);
        float wdt = 0.24 * L * (1.0 - 0.35 * w) * pow(sin(PI * min(u * 0.96 + 0.04, 1.0)), 0.75) * (1.0 - 0.2 * u);
        float wave = 0.035 * sin(u * 22.0 + uT * 0.7 + float(i)) * pow(abs(v), 4.0) * u;
        return LilX(f, R * q.x + Y * q.y + Tn * (v * wdt) + Nr * (0.35 * abs(v) * wdt + wave), uT);
    }
    float3 C = CbC(f, uT), N = CbN(f), X = normalize(cross(N, float3(0.0, 1.0, 0.0))), Yv = cross(X, N);
    float scf = CbS(f), fr = float(f);
    float uu  = u * (1.0 - 0.14 * exp(-v * v * 30.0) - 0.12 * v * v);
    float phi = float(i) * TAU / 5.0 + fr * 1.37 + 0.1 * sin(uT * 0.3 + fr);
    float op  = 0.85 + 0.15 * sin(uT * 0.25 + fr * 2.1);
    float am  = lerp(0.55, 1.25, op) + 0.25 * uu - 0.07 * sin(uT * 1.1 + fr + float(i)) * uu;
    float Ah  = 0.62 * (0.35 + 0.65 * smoothstep(0.0, 0.55, uu));
    float ang = phi + v * Ah, rho = 0.06 + sin(am) * uu, h = cos(am) * uu;
    return C + ((X * cos(ang) + Yv * sin(ang)) * rho + N * h) * scf;
}

float3 FlwPetalCol(int sc, int f, int i, float u, float rim)
{
    if (sc == 4)
    {
        float ti = (float(i) + 0.5) / 30.0;
        float3 deep = f == 2 ? float3(0.55, 0.08, 0.6) : float3(0.85, 0.06, 0.32);
        return lerp(lerp(deep, float3(1.0, 0.36, 0.58), smoothstep(0.0, 0.8, u)), float3(1.0, 0.78, 0.86), rim) * (1.0 + 0.35 * (1.0 - ti));
    }
    if (sc == 5)
    {
        float3 c = lerp(float3(1.0, 0.85, 0.3), TulPal(f), smoothstep(0.0, 0.25, u));
        return lerp(c, lerp(c, float3(1.0, 0.95, 0.9), 0.5), rim) * (i < 3 ? 1.0 : 0.8);
    }
    if (sc == 6)
    {
        float3 mag = f == 2 ? float3(1.0, 0.55, 0.75) : float3(1.0, 0.1, 0.42);
        float3 c = lerp(mag, float3(1.0, 0.86, 0.93), max(rim, smoothstep(0.7, 1.0, u) * 0.6));
        return lerp(float3(0.6, 1.0, 0.5), c, smoothstep(0.0, 0.18, u));
    }
    float3 c = lerp(float3(1.0, 0.22, 0.55), float3(1.0, 0.76, 0.87), smoothstep(0.05, 0.6, u));
    return lerp(c, float3(1.0, 0.92, 0.96), rim * 0.7) * (0.75 + 0.3 * Rnd(uint(f), 30u));
}

float3 FlwStamenP(int sc, int f, int j, float s, float uT)
{
    if (sc == 5) { float a = float(j) * TAU / 6.0; return TulX(f, float3(cos(a) * 0.08 * s, 0.4 * s, sin(a) * 0.08 * s), uT); }
    if (sc == 6)
    {
        float op = lerp(0.35, 1.0, LilOpen(f)), a = float(j) * TAU / 6.0 + 0.5 + float(f) * 0.7;
        float3 R = float3(cos(a), 0.0, sin(a));
        if (j == 6) return LilX(f, float3(0.05 * s, 1.0 * s * op, 0.03 * sin(s * 3.0)), uT);
        return LilX(f, R * (0.03 + 0.42 * s * op) + float3(0.0, (0.95 * s - 0.25 * s * s) * op, 0.0), uT);
    }
    float3 C = CbC(f, uT), N = CbN(f), X = normalize(cross(N, float3(0.0, 1.0, 0.0))), Yv = cross(X, N);
    float a = float(j) * TAU / 8.0 + float(f);
    return C + (N * cos(0.5) + (X * cos(a) + Yv * sin(a)) * sin(0.5)) * s * 0.6 * CbS(f);
}

float3 FlwLeafP(int sc, int lf, float u, float v, float uT)
{
    if (sc == 4)
    {
        int r = lf / 2, l = lf - r * 2;
        float scf = RoseS(r), side = (l == 0 ? 1.0 : -1.0) * (r == 1 ? -1.0 : 1.0), sl = l == 0 ? 0.48 : 0.66;
        float3 bs = FlwStemP(4, r, sl, uT), Y = float3(0.0, 1.0, 0.0);
        float3 dir = normalize(float3(side, 0.5 + 0.08 * sin(uT * 0.4 + float(r + l)), 0.35));
        float3 perp = normalize(cross(dir, Y)), up = normalize(cross(perp, dir));
        float Ll = 0.8 * scf, w = 0.3 * scf * pow(sin(PI * u), 0.8) * (1.0 - 0.3 * u);
        float flutter = 0.04 * sin(uT * 0.9 + u * 4.0 + float(l) * 2.0) * u;
        return bs + dir * (u * Ll) + perp * (v * w) + up * (abs(v) * w * 0.4 + flutter) - Y * (0.3 * u * u * Ll);
    }
    if (sc == 5)
    {
        int f = lf / 2, ll = lf - f * 2; float side = ll == 0 ? 1.0 : -1.0, scf = TulS(f);
        float3 bs = FlwStemP(5, f, 0.28 + 0.1 * float(ll), uT);
        float3 dir = normalize(float3(side * 0.42, 1.0, 0.3)), perp = normalize(cross(dir, float3(0.0, 0.0, 1.0))), up = normalize(cross(perp, dir));
        float Ll = 2.3 * scf, w = 0.26 * scf * pow(sin(PI * u), 0.7) * (1.0 - 0.3 * u);
        float flutter = 0.05 * sin(uT * 0.7 + u * 3.0 + float(lf) * 1.7) * u;
        return bs + dir * (u * Ll) + perp * (v * w) + up * (abs(v) * w * 0.5 + flutter) + float3(side * 0.35, -0.5, 0.0) * (u * u * Ll * 0.6);
    }
    if (sc == 6)
    {
        int f = lf / 4, k = lf - f * 4; float scf = LilS(f), a = float(k) * 2.2 + float(f);
        float3 bs = FlwStemP(6, f, 0.3 + 0.13 * float(k), uT), Y = float3(0.0, 1.0, 0.0);
        float3 dir = normalize(float3(cos(a) * 0.9, 0.55, sin(a) * 0.5 + 0.35)), perp = normalize(cross(dir, Y)), up = normalize(cross(perp, dir));
        float Ll = 0.8 * scf, w = 0.11 * scf * pow(sin(PI * u), 0.8);
        float flutter = 0.03 * sin(uT * 0.9 + u * 4.0 + float(lf)) * u;
        return bs + dir * (u * Ll) + perp * (v * w) + up * (abs(v) * w * 0.4 + flutter) - Y * (0.28 * u * u * Ll);
    }
    uint ul = uint(lf); int k = 1 + lf - (lf / 3) * 3;
    float3 bs = FlwStemP(7, k, 0.5 + 0.45 * Rnd(ul, 40u), uT), Y = float3(0.0, 1.0, 0.0);
    float3 dir = normalize(Rnd3(ul, 41u) - 0.5 + float3(0.3, 0.3, 0.6)), perp = normalize(cross(dir, Y)), up = normalize(cross(perp, dir));
    float Ll = 0.5, w = 0.17 * pow(sin(PI * u), 0.8);
    return bs + dir * (u * Ll) + perp * (v * w) + up * (abs(v) * w * 0.4 + 0.03 * sin(uT * 1.1 + u * 4.0 + float(lf)) * u);
}

float2 RimUV(float t, float inset)
{
    float2 q = t < 0.35 ? float2(t / 0.35, -1.0)
             : (t < 0.65 ? float2(1.0, (t - 0.35) / 0.3 * 2.0 - 1.0) : float2(1.0 - (t - 0.65) / 0.35, 1.0));
    return q * inset;
}

float3 FlwFibreAt(int sc, int k, int f, int SF, float s, float uT)
{
    float3 c = FlwStemP(sc, k, s, uT);
    float3 T = normalize(FlwStemP(sc, k, min(s + 0.01, 1.0), uT) - FlwStemP(sc, k, max(s - 0.01, 0.0), uT));
    float3 N = normalize(cross(T, abs(T.z) < 0.9 ? float3(0.0, 0.0, 1.0) : float3(1.0, 0.0, 0.0)));
    float3 B = cross(T, N);
    float  ang = float(f) / float(SF) * TAU + s * 5.0 + float(k) * 1.7;
    return c + (N * cos(ang) + B * sin(ang)) * FlwStemR(sc, k, s) * (0.75 + 0.25 * sin(float(f) * 2.7));
}

void SegFlower(int sc, int pid, float uT, float gEnd, out float3 a, out float3 b, out float3 col, out float wid)
{
    int NF   = sc == 4 ? 3 : (sc == 5 ? 5 : (sc == 6 ? 3 : 28));
    int NPET = sc == 4 ? 30 : (sc == 5 ? 6 : (sc == 6 ? 6 : 5));
    int NST  = sc == 4 ? 3 : (sc == 5 ? 5 : (sc == 6 ? 3 : 4));
    int NLF  = sc == 4 ? 6 : (sc == 5 ? 10 : (sc == 6 ? 12 : 8));
    int NSTA = sc == 4 ? 0 : (sc == 5 ? 6 : (sc == 6 ? 7 : 8));
    float TRAILK  = sc == 4 ? 0.6 : 0.55;
    float DUSTK   = sc == 4 ? 0.5 : (sc == 5 ? 0.42 : (sc == 6 ? 0.4 : 0.45));
    float RIMK    = sc == 4 ? 0.36 : (sc == 5 ? 0.28 : (sc == 6 ? 0.3 : 0.34));
    float ANTHER  = sc == 4 ? 0.02 : (sc == 5 ? 0.018 : (sc == 6 ? 0.03 : 0.014));
    float MOTEDIR = sc == 7 ? -1.0 : 1.0;
    bool  SHEDDOT = sc == 7;
    float3 STEMC  = sc == 4 ? float3(0.15, 0.95, 0.65) : (sc == 5 ? float3(0.3, 0.95, 0.45) : (sc == 6 ? float3(0.25, 0.95, 0.5) : float3(0.85, 0.5, 0.4)));
    float3 LEAFC  = sc == 4 ? float3(0.15, 0.95, 0.65) : (sc == 5 ? float3(0.32, 0.95, 0.5) : (sc == 6 ? float3(0.28, 0.95, 0.5) : float3(0.4, 0.95, 0.55)));
    float3 MOTEBOX = (sc == 5 || sc == 7) ? float3(11.0, 6.0, 7.0) : float3(10.0, 6.0, 7.0);
    float3 MOTEO   = sc == 5 ? float3(0.0, 0.0, -0.8) : (sc == 7 ? float3(0.0, 0.0, -0.5) : float3(0.0, 0.2, -0.5));
    float3 MOTEC1  = sc == 4 ? float3(1.0, 0.75, 0.4) : (sc == 5 ? float3(1.0, 0.85, 0.45) : float3(1.0, 0.6, 0.8));
    float3 MOTEC2  = sc == 4 ? float3(1.0, 0.5, 0.7)  : (sc == 5 ? float3(0.6, 1.0, 0.8)   : float3(1.0, 0.85, 0.9));

    const int SG = 18, RLN = 3, RSG = 36, SSG = 60, STP = 3, LL = 16, LSG = 16;
    int LG = int(SaverUniforms.Counts0.x), LT = int(SaverUniforms.Counts0.y), ND = int(SaverUniforms.Counts0.z),
        RTP = int(SaverUniforms.Counts0.w), NE = int(SaverUniforms.Counts1.x), NM = int(SaverUniforms.Counts1.y), SF = int(SaverUniforms.Counts1.z);
    int nP = NF * NPET;
    int n0 = nP * LG * SG, n1 = n0 + nP * LT * 16, n2 = n1 + ND, n3 = n2 + nP * RLN * RSG, n4 = n3 + nP * RTP * 10;
    int n5 = n4 + NF * NSTA * 15, n6 = n5 + NST * SF * SSG, n7 = n6 + NST * SF * STP * 8, n8 = n7 + NLF * LL * LSG;
    int n9 = n8 + NLF * LL * 16, n10 = n9 + NE, n11 = n10 + NM;

    a = float3(0, 0, 0); b = a; col = a; wid = 0.0;
    int K = -1, F = 0, I = 0, M = 0; float4 UV = float4(0, 0, 0, 0); float AGE = 0.0; uint SU = 0u;

    if (pid < n0)
    {
        int per = LG * SG; int pe = pid / per; int rr = pid - pe * per; int lane = rr / SG; int j = rr - lane * SG;
        int f = pe / NPET, i = pe - f * NPET;
        float v = float(lane) / float(LG - 1) * 2.0 - 1.0, u0 = float(j) / float(SG), u1 = float(j + 1) / float(SG);
        K = 0; F = f; I = i; UV = float4(u0, v, u1, v);
        float ue = lerp(u0, u1, gEnd), rim = pow(abs(v), 8.0);
        col = FlwPetalCol(sc, f, i, ue, rim) * (0.03 + 0.12 * rim) * smoothstep(1.0, 0.92, ue) * smoothstep(0.03, 0.35, ue); wid = 0.004;
    }
    else if (pid < n1)
    {
        Trail T = TrailAt(pid - n0, 2, 8, 0.07, 0.22, uT, gEnd);
        int pe = T.path / LT, lane = T.path - pe * LT; int f = pe / NPET, i = pe - f * NPET;
        float v = (float(lane) + Rnd(uint(T.path), 7u)) / float(LT) * 2.0 - 1.0;
        K = 0; F = f; I = i; UV = float4(T.s0, v, T.s1, v);
        float ue = lerp(T.s0, T.s1, gEnd);
        col = lerp(FlwPetalCol(sc, f, i, ue, pow(abs(v), 6.0)), float3(1.0, 0.94, 0.96), pow(T.br, 4.0) * 0.7) * T.br * TRAILK * smoothstep(0.06, 0.4, ue); wid = 0.006;
    }
    else if (pid < n2)
    {
        uint ui = uint(pid - n1);
        int pe = min(int(Rnd(ui, 1u) * float(nP)), nP - 1); int f = pe / NPET, i = pe - f * NPET;
        float rv = Rnd(ui, 2u) * 2.0 - 1.0, v = sign(rv) * pow(abs(rv), 0.75);
        float u = frac(Rnd(ui, 3u) + uT * (0.025 + 0.045 * Rnd(ui, 4u))), ul = max(u - 0.02 - 0.02 * Rnd(ui, 6u), 0.0);
        K = 0; F = f; I = i; UV = float4(u, v, ul, v);
        col = FlwPetalCol(sc, f, i, u, pow(abs(v), 6.0)) * (smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.86, u)) * DUSTK * (0.35 + 0.65 * pow(Rnd(ui, 5u), 2.0)) * (1.0 - 0.6 * gEnd); wid = 0.0042;
    }
    else if (pid < n3)
    {
        int k = pid - n2; int per = RLN * RSG; int pe = k / per; int rr = k - pe * per; int ln = rr / RSG; int j = rr - ln * RSG;
        int f = pe / NPET, i = pe - f * NPET; float ins = 1.0 - 0.025 * float(ln);
        float2 q0 = RimUV(float(j) / float(RSG), ins), q1 = RimUV(float(j + 1) / float(RSG), ins), qe = lerp(q0, q1, gEnd);
        K = 0; F = f; I = i; UV = float4(q0, q1);
        col = FlwPetalCol(sc, f, i, 0.9, 0.6) * RIMK * (1.0 - 0.28 * float(ln)) * smoothstep(0.05, 0.45, qe.x); wid = 0.0048;
    }
    else if (pid < n4)
    {
        Trail T = TrailAt(pid - n3, RTP, 10, 0.08, 0.26, uT, gEnd);
        int f = T.path / NPET, i = T.path - f * NPET;
        bool fw = Rnd(T.seed, 9u) < 0.5; float ins = 1.0 - 0.04 * Rnd(T.seed, 4u);
        float2 q0 = RimUV(fw ? T.s0 : 1.0 - T.s0, ins), q1 = RimUV(fw ? T.s1 : 1.0 - T.s1, ins), qe = lerp(q0, q1, gEnd);
        K = 0; F = f; I = i; UV = float4(q0, q1);
        col = lerp(FlwPetalCol(sc, f, i, 0.9, 0.7), float3(1.0, 0.94, 0.97), pow(T.br, 3.0) * 0.8) * T.br * 0.95 * smoothstep(0.05, 0.4, qe.x); wid = 0.0065;
    }
    else if (pid < n5)
    {
        int k = pid - n4; int st = k / 15; int j = k - st * 15; int f = st / NSTA, sj = st - f * NSTA;
        float3 sc0 = sc == 5 ? float3(0.5, 0.35, 1.0) : (sc == 6 ? float3(0.6, 1.0, 0.6) : float3(1.0, 0.45, 0.7));
        float3 sc1 = sc == 5 ? float3(1.0, 0.8, 0.3)  : (sc == 6 ? float3(1.0, 0.35, 0.08) : float3(1.0, 0.85, 0.35));
        float  stS = sc == 6 ? smoothstep(0.75, 1.0, 1.0) : 1.0;
        if (j < 8)
        {
            float s0 = float(j) / 8.0, s1 = float(j + 1) / 8.0;
            K = 1; F = f; I = sj; UV = float4(s0, 0.0, s1, 0.0);
            float se = lerp(s0, s1, gEnd);
            col = lerp(sc0, sc1, sc == 6 ? smoothstep(0.75, 1.0, se) : se) * 0.2; wid = 0.0045;
        }
        else if (j == 8)
        {
            K = 1; F = f; I = sj; UV = float4(1.0, 0.0, 0.985, 0.0);
            col = lerp(sc0, sc1, stS) * (0.9 + 0.3 * sin(uT * 1.3 + float(st))); wid = ANTHER;
        }
        else
        {
            int ii = j - 9; float head = frac(Rnd(uint(st), 3u) + uT * 0.11) * 1.3, ds = 0.05;
            float fi = float(ii) + gEnd, se = head - fi * ds;
            float br = pow(1.0 - fi / 6.0, 1.5) * smoothstep(0.0, 0.05, se) * smoothstep(1.0, 0.9, se);
            K = 1; F = f; I = sj; UV = float4(clamp(head - float(ii) * ds, 0.0, 1.0), 0.0, clamp(head - float(ii + 1) * ds, 0.0, 1.0), 0.0);
            col = lerp(lerp(sc0, sc1, sc == 6 ? smoothstep(0.75, 1.0, se) : se), float3(1.0, 1.0, 1.0), pow(br, 3.0) * 0.6) * br * 0.8; wid = 0.006;
        }
    }
    else if (pid < n6)
    {
        int k = pid - n5; int per = SF * SSG; int sk = k / per; int rr = k - sk * per; int fb = rr / SSG; int j = rr - fb * SSG;
        K = 2; F = sk; I = fb; UV = float4(float(j) / float(SSG), 0.0, float(j + 1) / float(SSG), 0.0);
        col = STEMC * 0.08 * (0.6 + 0.4 * Rnd(uint(fb + sk * 64), 3u)); wid = 0.0042;
    }
    else if (pid < n7)
    {
        Trail T = TrailAt(pid - n6, STP, 8, 0.05, 0.12, uT, gEnd);
        K = 2; F = T.path / SF; I = T.path - F * SF; UV = float4(T.s0, 0.0, T.s1, 0.0);
        col = lerp(STEMC, float3(0.9, 1.0, 0.92), pow(T.br, 3.0) * 0.7) * T.br * 0.7; wid = 0.0065;
    }
    else if (pid < n8)
    {
        int k = pid - n7; int per = LL * LSG; int lf = k / per; int rr = k - lf * per; int lane = rr / LSG; int j = rr - lane * LSG;
        float v = float(lane) / float(LL - 1) * 2.0 - 1.0;
        K = 3; F = lf; UV = float4(float(j) / float(LSG), v, float(j + 1) / float(LSG), v);
        col = LEAFC * (0.05 + 0.16 * pow(abs(v), 8.0) + 0.08 * (1.0 - smoothstep(0.0, 0.15, abs(v)))); wid = 0.0042;
    }
    else if (pid < n9)
    {
        Trail T = TrailAt(pid - n8, 2, 8, 0.07, 0.22, uT, gEnd);
        int lf = T.path / LL, lane = T.path - lf * LL;
        float v = (float(lane) + Rnd(uint(T.path), 5u)) / float(LL) * 2.0 - 1.0;
        K = 3; F = lf; UV = float4(T.s0, v, T.s1, v);
        col = lerp(LEAFC, float3(0.85, 1.0, 0.9), pow(T.br, 3.0) * 0.7) * T.br * 0.65; wid = 0.0062;
    }
    else if (pid < n10)
    {
        uint ui = uint(pid - n9);
        int f = min(int(Rnd(ui, 1u) * float(NF)), NF - 1), i = min(int(Rnd(ui, 2u) * float(NPET)), NPET - 1);
        float u = lerp(0.55, 1.0, sqrt(Rnd(ui, 3u))), v = Rnd(ui, 4u) < 0.5 ? -1.0 : 1.0; if (u > 0.92) v *= Rnd(ui, 8u);
        float age = frac(Rnd(ui, 5u) + uT * (0.04 + 0.05 * Rnd(ui, 6u)));
        K = 0; F = f; I = i; UV = float4(u, v, u, v); M = 1; AGE = age; SU = ui;
        float3 shC = sc == 4 ? lerp(float3(1.0, 0.55, 0.75), float3(1.0, 0.8, 0.45), age)
                   : (sc == 5 ? lerp(TulPal(f), float3(1.0, 0.85, 0.45), age)
                   : (sc == 6 ? lerp(float3(1.0, 0.6, 0.8), float3(1.0, 0.55, 0.25), age) : lerp(float3(1.0, 0.6, 0.8), float3(1.0, 0.8, 0.9), age)));
        col = shC * pow(1.0 - age, SHEDDOT ? 0.7 : 2.0) * smoothstep(0.0, 0.04, age) * (1.0 - 0.6 * gEnd)
            * (SHEDDOT ? 0.9 * (0.55 + 0.45 * sin(uT * 2.2 + Rnd(ui, 7u) * 40.0)) : 0.7);
        wid = SHEDDOT ? 0.009 : 0.0065;
    }
    else if (pid < n11)
    {
        uint ui = uint(pid - n10);
        float3 bs = (Rnd3(ui, 10u) - 0.5) * MOTEBOX + MOTEO;
        bs.y = fmod(bs.y + uT * (0.03 + 0.05 * Rnd(ui, 13u)) * MOTEDIR + MOTEBOX.y * 0.5, MOTEBOX.y);
        if (bs.y < 0.0) bs.y += MOTEBOX.y;
        bs.y = bs.y - MOTEBOX.y * 0.5 + MOTEO.y;
        bs += 0.25 * float3(SNoise(bs * 0.4 + uT * 0.05), SNoise(bs * 0.4 + 7.0 + uT * 0.05), SNoise(bs * 0.4 + 13.0));
        a = bs; b = bs;
        float tw = 0.5 + 0.5 * sin(uT * (0.6 + Rnd(ui, 14u)) + Rnd(ui, 15u) * 40.0);
        col = lerp(MOTEC1, MOTEC2, Rnd(ui, 16u)) * (0.2 + 0.8 * pow(Rnd(ui, 17u), 4.0)) * tw * 0.5; wid = 0.01 + 0.02 * Rnd(ui, 18u);
        return;
    }

    if (K < 0) return;
    if (K == 0)      a = FlwPetalP(sc, F, I, UV.x, UV.y, uT);
    else if (K == 1) a = FlwStamenP(sc, F, I, UV.x, uT);
    else if (K == 2) a = FlwFibreAt(sc, F, I, SF, UV.x, uT);
    else             a = FlwLeafP(sc, F, UV.x, UV.y, uT);

    if (M == 1)
    {
        float3 E = a;
        float3 dr = (sc == 7)
            ? float3(SNoise(E * 0.8 + 3.0 + uT * 0.05), SNoise(E * 0.8 + 11.0 + uT * 0.05), SNoise(E * 0.8 + 19.0)) * 0.8 + float3(0.9, -1.6, 0.3)
            : float3(SNoise(E * 1.1 + 3.0 + uT * 0.04), SNoise(E * 1.1 + 11.0 + uT * 0.04), SNoise(E * 1.1 + 19.0)) * (sc == 5 ? 0.3 : 0.35) + float3(0.0, sc == 5 ? 0.35 : 0.4, 0.0);
        a = E + dr * AGE;
        b = SHEDDOT ? a + (Rnd3(SU, 9u) - 0.5) * 0.012 * (1.0 + sin(uT * 3.0 + Rnd(SU, 7u) * 30.0)) : E + dr * max(AGE - 0.03, 0.0);
    }
    else
    {
        if (K == 0)      b = FlwPetalP(sc, F, I, UV.z, UV.w, uT);
        else if (K == 1) b = FlwStamenP(sc, F, I, UV.z, uT);
        else if (K == 2) b = FlwFibreAt(sc, F, I, SF, UV.z, uT);
        else             b = FlwLeafP(sc, F, UV.z, UV.w, uT);
    }
}

// ------------------------------------------------------------------------------------------------------------
// Vertex & Fragment Entry Points: Background, Capsule Particles, Bloom Copy/Blur, Composite
// ------------------------------------------------------------------------------------------------------------
struct FullscreenOut { float4 ClipPos : SV_Position; float2 Uv : TEXCOORD0; };

[shader("vertex")]
FullscreenOut BgVertexEntry(uint VertexId : SV_VertexID)
{
    const float2 P[3] = { float2(-1.0, -1.0), float2(3.0, -1.0), float2(-1.0, 3.0) };
    FullscreenOut Out;
    float2 p = P[VertexId];
    Out.Uv      = p * 0.5 + 0.5;
    Out.ClipPos = float4(p, 0.0, 1.0);
    return Out;
}

[shader("fragment")]
float4 BgFragmentEntry(FullscreenOut Input) : SV_Target0
{
    int    sc   = int(SaverUniforms.ResTimeScene.w + 0.5);
    float2 uRes = SaverUniforms.ResTimeScene.xy;
    float  uT   = SaverUniforms.ResTimeScene.z;
    float2 p    = (Input.Uv - 0.5) * float2(uRes.x / max(uRes.y, 1.0), 1.0);
    float3 c    = float3(0.0, 0.0, 0.0);

    if (sc == 0)
    {
        float g = Fbm(p * 1.6 + float2(uT * 0.01, 0.0));
        c = lerp(float3(0.030, 0.034, 0.034), float3(0.115, 0.125, 0.125), smoothstep(1.25, 0.0, length(p - float2(-0.35, 0.22))));
        c += float3(0.02, 0.026, 0.026) * smoothstep(0.9, 0.0, length(p - float2(0.55, -0.3)));
        c *= 0.55 * (0.8 + 0.35 * g);
    }
    else if (sc == 1)
    {
        float2 px = Input.Uv * uRes;
        float2 dv = px - SaverUniforms.SceneK.xy;
        float  d  = length(dv) / max(SaverUniforms.SceneK.z, 1.0);
        float  ang= atan2(dv.y, dv.x);
        float2 q  = px / max(uRes.y, 1.0);
        float2 w  = float2(Fbm(q * 2.0 + uT * 0.006), Fbm(q * 2.0 + 5.2 - uT * 0.005));
        float  m  = Fbm(q * 3.0 + w * 1.8);
        float3 inside = lerp(float3(0.012, 0.05, 0.24), float3(0.06, 0.2, 0.6), smoothstep(1.0, 0.4, d) * (0.5 + 0.6 * m));
        inside += float3(0.06, 0.14, 0.4) * pow(Fbm(float2(ang * 18.0, d * 1.4) + w), 3.0) * smoothstep(1.0, 0.55, d);
        inside *= 0.55;
        float marb = Fbm(q * 4.0 + w * 2.5 + float2(d * 1.5, 0.0));
        float3 outside = float3(0.004, 0.012, 0.045) * (0.7 + 0.8 * marb) + float3(0.0, 0.035, 0.1) * exp(-max(d - 1.0, 0.0) * 9.0) * (0.6 + 0.6 * marb);
        c = lerp(inside, outside, smoothstep(0.99, 1.01, d));
    }
    else if (sc == 2)
    {
        c = lerp(float3(0.0, 0.010, 0.022), float3(0.0, 0.06, 0.07), smoothstep(1.2, 0.0, length(p - float2(0.05, 0.05))));
        c += float3(0.0, 0.03, 0.05) * smoothstep(0.8, 0.0, length(p - float2(0.6, 0.45)));
        c *= 0.85 + 0.3 * Fbm(p * 2.0 + uT * 0.01);
    }
    else if (sc == 3)
    {
        c = float3(0.004, 0.005, 0.009) + float3(0.012, 0.014, 0.03) * smoothstep(1.1, 0.0, length(p - float2(0.0, 0.1)));
    }
    else if (sc == 4)
    {
        c = lerp(float3(0.008, 0.004, 0.016), float3(0.06, 0.012, 0.055), smoothstep(1.2, 0.0, length(p - float2(-0.1, 0.12))));
        c += float3(0.0, 0.02, 0.03) * smoothstep(0.9, 0.0, length(p - float2(0.65, -0.4)));
        c *= 0.85 + 0.3 * Fbm(p * 2.0 + uT * 0.01);
    }
    else if (sc == 5)
    {
        c = lerp(float3(0.004, 0.008, 0.02), float3(0.02, 0.04, 0.07), smoothstep(1.3, 0.0, length(p - float2(0.0, 0.25))));
        c += float3(0.05, 0.02, 0.0) * smoothstep(0.8, 0.0, length(p - float2(-0.5, -0.45)));
        c *= 0.85 + 0.3 * Fbm(p * 2.0 + uT * 0.01);
    }
    else if (sc == 6)
    {
        c = lerp(float3(0.006, 0.004, 0.018), float3(0.045, 0.012, 0.06), smoothstep(1.2, 0.0, length(p - float2(-0.15, 0.1))));
        c += float3(0.0, 0.025, 0.02) * smoothstep(0.9, 0.0, length(p - float2(0.6, -0.45)));
        c *= 0.85 + 0.3 * Fbm(p * 2.0 + uT * 0.01);
    }
    else
    {
        c = lerp(float3(0.006, 0.005, 0.02), float3(0.06, 0.02, 0.06), smoothstep(1.3, 0.0, length(p - float2(0.25, 0.3))));
        c += float3(0.0, 0.015, 0.035) * smoothstep(1.0, 0.0, length(p - float2(-0.6, -0.45)));
        c *= 0.85 + 0.3 * Fbm(p * 2.0 + uT * 0.01);
    }
    return float4(c, 1.0);
}

struct ParticleOut
{
    float4 ClipPos : SV_Position;
    float3 Col     : TEXCOORD0;
    float2 Local   : TEXCOORD1;
    float  HalfLen : TEXCOORD2;
    float  Radius  : TEXCOORD3;
};

[shader("vertex")]
ParticleOut ParticleVertexEntry(uint VertexId : SV_VertexID, uint InstanceId : SV_InstanceID)
{
    ParticleOut Out;
    int    sc     = int(SaverUniforms.ResTimeScene.w + 0.5);
    float2 uRes   = SaverUniforms.ResTimeScene.xy;
    float  uT     = SaverUniforms.ResTimeScene.z;
    float2 corner = float2(float(VertexId & 1u) * 2.0 - 1.0, float(VertexId >> 1u) * 2.0 - 1.0);
    float  gEnd   = corner.x < 0.0 ? 0.0 : 1.0;

    float3 a = float3(0, 0, 0), b = float3(0, 0, 0), col = float3(0, 0, 0);
    float  wid = 0.0;
    int    pid = int(InstanceId);

    if (sc == 0)      SegScene1(pid, uT, gEnd, a, b, col, wid);
    else if (sc == 1) SegScene2(pid, uT, gEnd, a, b, col, wid);
    else if (sc == 2) SegScene3(pid, uT, gEnd, a, b, col, wid);
    else if (sc == 3) SegScene4(pid, uT, gEnd, a, b, col, wid);
    else              SegFlower(sc, pid, uT, gEnd, a, b, col, wid);

    float4 ca = mul(SaverUniforms.ViewProj, float4(a, 1.0));
    float4 cb = mul(SaverUniforms.ViewProj, float4(b, 1.0));
    if (ca.w < 0.08 || cb.w < 0.08 || max(col.r, max(col.g, col.b)) < 1e-5)
    {
        Out.ClipPos = float4(3.0, 3.0, 3.0, 1.0);
        Out.Col = float3(0, 0, 0); Out.Local = float2(0, 0); Out.HalfLen = 0.0; Out.Radius = 1.0;
        return Out;
    }

    float2 sa  = (ca.xy / ca.w * 0.5 + 0.5) * uRes;
    float2 sb  = (cb.xy / cb.w * 0.5 + 0.5) * uRes;
    float  w   = 0.5 * (ca.w + cb.w);
    float  r0  = 0.5 * wid * SaverUniforms.CamPosPxK.w / w;
    float  coc = SaverUniforms.DofGain.y * abs(w - SaverUniforms.DofGain.x) / w * uRes.y;
    float  r   = clamp(sqrt(r0 * r0 + coc * coc), 0.75, SaverUniforms.DofGain.z);
    float2 d   = sb - sa;
    float  L   = length(d);
    float2 dir = L > 1e-3 ? d / L : float2(1.0, 0.0);
    float2 nrm = float2(-dir.y, dir.x);
    float  hl  = 0.5 * L, R = r + 1.0;
    float2 loc = float2(corner.x * (hl + R), corner.y * R);
    float2 pix = 0.5 * (sa + sb) + dir * loc.x + nrm * loc.y;

    Out.ClipPos = float4(pix / uRes * 2.0 - 1.0, 0.0, 1.0);
    Out.Local   = loc;
    Out.HalfLen = hl;
    Out.Radius  = r;
    float rr    = max(r0, 0.35);
    Out.Col     = col * SaverUniforms.DofGain.w * (rr / r) * ((L + 2.0 * rr) / (L + 2.0 * r));
    return Out;
}

[shader("fragment")]
float4 ParticleFragmentEntry(ParticleOut Input) : SV_Target0
{
    bool  chain = Input.HalfLen > 0.6;
    float dx    = chain ? 0.0 : max(abs(Input.Local.x) - Input.HalfLen, 0.0);
    float d     = length(float2(dx, Input.Local.y));
    float q     = d / Input.Radius;
    float kx    = chain ? clamp(Input.HalfLen + 0.5 - abs(Input.Local.x), 0.0, 1.0) : 1.0;
    if (q > 1.0 + 1.2 / Input.Radius || kx <= 0.0) discard;
    float g    = exp(-q * q * 2.6);
    float disk = clamp(Input.Radius - d + 0.5, 0.0, 1.0) * (0.78 + 0.32 * smoothstep(0.55, 1.0, q));
    float k    = lerp(g * 1.3, disk * 0.95, smoothstep(2.5, 8.0, Input.Radius));
    return float4(Input.Col * k * kx, 1.0);
}

[shader("fragment")]
float4 BloomCopyFragmentEntry(FullscreenOut Input) : SV_Target0
{
    float2 uPx  = SaverUniforms.PassDir.xy;
    float  uThr = SaverUniforms.PostParams.w;
    float3 c    = SourceTex0.Sample(Input.Uv + uPx * float2(-0.5, -0.5)).rgb
                + SourceTex0.Sample(Input.Uv + uPx * float2( 0.5, -0.5)).rgb
                + SourceTex0.Sample(Input.Uv + uPx * float2(-0.5,  0.5)).rgb
                + SourceTex0.Sample(Input.Uv + uPx * float2( 0.5,  0.5)).rgb;
    return float4(max(c * 0.25 - uThr, float3(0, 0, 0)), 1.0);
}

[shader("fragment")]
float4 BloomBlurFragmentEntry(FullscreenOut Input) : SV_Target0
{
    float2 d = SaverUniforms.PassDir.xy;
    float3 c = SourceTex0.Sample(Input.Uv).rgb * 0.2270270270;
    c += (SourceTex0.Sample(Input.Uv + d * 1.3846153846).rgb + SourceTex0.Sample(Input.Uv - d * 1.3846153846).rgb) * 0.3162162162;
    c += (SourceTex0.Sample(Input.Uv + d * 3.2307692308).rgb + SourceTex0.Sample(Input.Uv - d * 3.2307692308).rgb) * 0.0702702703;
    return float4(c, 1.0);
}

[shader("fragment")]
float4 CompositeFragmentEntry(FullscreenOut Input) : SV_Target0
{
    float2 cc = Input.Uv - 0.5;
    float  k  = 0.0045 * dot(cc, cc) * 4.0;
    float3 c  = float3(
        SourceTex0.Sample(Input.Uv - cc * k).r,
        SourceTex0.Sample(Input.Uv).g,
        SourceTex0.Sample(Input.Uv + cc * k).b);
    float3 b1 = BloomTex1.Sample(Input.Uv).rgb;
    float3 b2 = BloomTex2.Sample(Input.Uv).rgb;
    c += (b1 * 0.55 + b2 * 0.8) * SaverUniforms.PostParams.y;
    c *= SaverUniforms.PostParams.x;
    c  = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), float3(0, 0, 0), float3(1, 1, 1));
    float vig = smoothstep(1.05, 0.2, length(cc * float2(1.15, 1.0)));
    c *= lerp(0.55, 1.0, vig);
    c  = pow(c, float3(1.0 / 2.2, 1.0 / 2.2, 1.0 / 2.2));
    float2 p  = Input.ClipPos.xy + frac(SaverUniforms.ResTimeScene.z * 7.13) * 100.0;
    p         = frac(p * float2(443.897, 441.423));
    p        += dot(p, p.yx + 19.19);
    float  gr = frac((p.x + p.y) * p.x);
    c += (gr - 0.5) * 0.035;
    return float4(saturate(c * SaverUniforms.PostParams.z), 1.0);
}

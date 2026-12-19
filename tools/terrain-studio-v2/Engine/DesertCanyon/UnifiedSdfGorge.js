/*==========================================================================================================================================
  UnifiedSdfGorge.js — Single Unified GPU-Raymarched 3D SDF Engine for Preset #12 (`overhanging-water-gorge`)
  ------------------------------------------------------------------------------------------------------------------------------------------
  Bakes ONE complete Rock Formation 2.0 stack (all stacked-rock cliff courses, backing buttresses, bank ledges, cantilevered brows,
  cliff-to-cliff arches/bridges, boolean-subtracted basal undercuts & skylight chimneys, AND protruding river boulders) into a SINGLE
  WebGL2 `RGBA16F` `sampler3D` volume using the repository's proven `ROCK2_BAKE_FS` shader.
  Renders it directly via smooth trilinear GPU raymarching with C1 irregular sandstone strata, 4-tap SDF normals + hit-point micro-grain
  (ZERO faceted mesh edges!), soft 3D SDF shadows, 3D SDF AO, warm sandstone + turquoise water upward bounce light, exact `uTerrainTex`
  wet waterline shading, ZERO distance fog, and exact `gl_FragDepth` compositing against `GpuErosionEngine5079`'s terrain + water pass.
  Also runs real half-resolution ping-pong GPU volumetric 3D SDF erosion (wind abrasion + rain wash + fluvial waterline undercut +
  thermal smoothing + dust deposition), respecting the user's `uGuideTex` erosion lock mask.
==========================================================================================================================================*/

import { compileRock2Stack, packRock2StackGpuBuffers } from '../RockCliff/RockFormationStackEngine.js';
import { ROCK2_BAKE_FS } from '../RockCliff/RockFormation2Viewport.js';

export const UNIFIED_SDF_QUALITIES = Object.freeze({
    fast:  { id: 'fast',  label: 'Fast (176×48×120)',  nx: 176, ny: 48, nz: 120, slicesPerFrame: 12, maxSteps: 168, shadowSteps: 12 },
    hq:    { id: 'hq',    label: 'HQ (240×64×160)',    nx: 240, ny: 64, nz: 160, slicesPerFrame: 10, maxSteps: 224, shadowSteps: 18 },
    ultra: { id: 'ultra', label: 'Ultra (304×80×200)', nx: 304, ny: 80, nz: 200, slicesPerFrame: 8,  maxSteps: 264, shadowSteps: 22 }
});

const MAX_LAYERS_PER_PASS = 24;

const FULLSCREEN_NDC_VS = `#version 300 es
precision highp float;
out vec2 vNdc;
void main() {
    vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
    vNdc = p;
    gl_Position = vec4(p, 0.0, 1.0);
}
`;

// Half-res ping-pong GPU volumetric 3D SDF erosion shader:
// outDelta = vec4(deltaM, abradedAmt, wetAmt, sandDustAmt)
const UNIFIED_SDF_ERODE_FS = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;

in vec2 vNdc;
out vec4 outDelta;

uniform sampler3D uBaseVol;
uniform sampler3D uPrevDelta;
uniform sampler2D uTerrainTex;
uniform sampler2D uGuideTex;

uniform vec3 uWorldMin;
uniform vec3 uWorldMax;
uniform vec3 uErodeRes;
uniform float uWorldScale;
uniform float uSliceZNorm;
uniform float uSpan;
uniform float uGridRes;

uniform vec2 uWindDirXZ;
uniform vec4 uRates;       // (windRate, rainRate, thermalRate, waterRate)
uniform vec4 uRockProps;   // (hardness, strataStrength, strataFreq, seed)
uniform float uTileLocked; // > 0.5 skips erosion across entire tile

float hash11(float n) {
    return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
}

float noise3(vec3 q) {
    vec3 i = floor(q);
    vec3 f = fract(q);
    f = f * f * (3.0 - 2.0 * f);
    float n = i.x + i.y * 57.0 + i.z * 113.0;
    float a = hash11(n + 0.0);
    float b = hash11(n + 1.0);
    float c = hash11(n + 57.0);
    float d = hash11(n + 58.0);
    float e = hash11(n + 113.0);
    float g = hash11(n + 114.0);
    float h = hash11(n + 170.0);
    float k = hash11(n + 171.0);
    return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), mix(mix(e, g, f.x), mix(h, k, f.x), f.y), f.z);
}

vec4 fetchTexBilinear(sampler2D tex, vec2 uv) {
    vec2 p = clamp(uv, vec2(0.0), vec2(1.0)) * (uGridRes - 1.0);
    ivec2 i0 = ivec2(floor(p));
    ivec2 i1 = min(i0 + 1, ivec2(uGridRes) - 1);
    vec2 f = fract(p);
    vec4 c00 = texelFetch(tex, i0, 0);
    vec4 c10 = texelFetch(tex, ivec2(i1.x, i0.y), 0);
    vec4 c01 = texelFetch(tex, ivec2(i0.x, i1.y), 0);
    vec4 c11 = texelFetch(tex, i1, 0);
    return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}

void main() {
    vec3 uvw = vec3(vNdc * 0.5 + 0.5, uSliceZNorm);
    vec4 prev = texture(uPrevDelta, uvw);
    if (uTileLocked > 0.5) {
        outDelta = prev;
        return;
    }

    float baseD = texture(uBaseVol, uvw).r * uWorldScale;
    float curD = baseD + prev.r;
    // Narrow-band skip: keep deep interior & far open air untouched
    if (abs(curD) > 16.0) {
        outDelta = prev;
        return;
    }

    vec3 pw = mix(uWorldMin, uWorldMax, uvw);
    vec2 tuv = pw.xz / max(uSpan, 1.0) + 0.5;
    vec4 gGuide = fetchTexBilinear(uGuideTex, tuv);
    float lockW = smoothstep(0.86, 0.94, gGuide.b);
    float actW = 1.0 - lockW;
    if (actW < 0.005) {
        outDelta = prev;
        return;
    }

    // World-space axis-aware outward normal of the combined SDF at half-res
    vec3 stepUvw = vec3(1.0) / max(uErodeRes, vec3(4.0));
    vec3 twoStepW = max(2.0 * stepUvw * max(uWorldMax - uWorldMin, vec3(1.0)), vec3(1e-3));
    float dx = ((texture(uBaseVol, uvw + vec3(stepUvw.x, 0.0, 0.0)).r - texture(uBaseVol, uvw - vec3(stepUvw.x, 0.0, 0.0)).r) * uWorldScale
             + (texture(uPrevDelta, uvw + vec3(stepUvw.x, 0.0, 0.0)).r - texture(uPrevDelta, uvw - vec3(stepUvw.x, 0.0, 0.0)).r)) / twoStepW.x;
    float dy = ((texture(uBaseVol, uvw + vec3(0.0, stepUvw.y, 0.0)).r - texture(uBaseVol, uvw - vec3(0.0, stepUvw.y, 0.0)).r) * uWorldScale
             + (texture(uPrevDelta, uvw + vec3(0.0, stepUvw.y, 0.0)).r - texture(uPrevDelta, uvw - vec3(0.0, stepUvw.y, 0.0)).r)) / twoStepW.y;
    float dz = ((texture(uBaseVol, uvw + vec3(0.0, 0.0, stepUvw.z)).r - texture(uBaseVol, uvw - vec3(0.0, 0.0, stepUvw.z)).r) * uWorldScale
             + (texture(uPrevDelta, uvw + vec3(0.0, 0.0, stepUvw.z)).r - texture(uPrevDelta, uvw - vec3(0.0, 0.0, stepUvw.z)).r)) / twoStepW.z;
    vec3 gVec = vec3(dx, dy, dz);
    vec3 N = gVec / max(length(gVec), 1e-4);

    // Sample live terrain & water depth once: rock buried underneath the desert floor/riverbed stays
    // physically shielded from sub-aerial wind & rain so grounded cliffs and boulders never erode upward from below.
    vec4 tHere = fetchTexBilinear(uTerrainTex, tuv);
    float gH = tHere.r + tHere.g + tHere.b;
    float waterD = tHere.a;
    float waterSurf = gH + waterD;
    float hasWater = smoothstep(0.08, 0.45, waterD);
    float exposedW = smoothstep(gH - 1.8, gH + 1.8, pw.y);

    // Local stratigraphic erodibility: softer horizontal shale beds etch much faster than resistant caprock!
    float warp = (noise3(vec3(pw.x * 0.0085, pw.y * 0.005, pw.z * 0.0085)) - 0.5) * 5.8 + pw.x * 0.018;
    float sy = (pw.y + warp) * 0.135;
    float bi = floor(sy);
    float bf = fract(sy);
    float bedH = mix(hash11(bi), hash11(bi + 1.0), smoothstep(0.14, 0.86, bf));
    float hardness = clamp(mix(0.24, 0.92, bedH) * mix(0.62, 1.35, clamp(uRockProps.x, 0.0, 1.0)), 0.12, 0.96);
    float erodibility = (1.16 - hardness) * mix(0.60, 1.45, clamp(uRockProps.y, 0.0, 1.0));
    float pocket = noise3(pw * 0.048 + vec3(uRockProps.w * 0.013, 0.0, -uRockProps.w * 0.009));

    // Narrow band Gaussian weight focused tightly on the active exposed surface (no artificial thickness clamps!)
    float bandW = exp(-curD * curD * 0.020) * actW * exposedW;

    // 1. Directional wind abrasion (saltation; soft recessed beds notch strongly into natural overhangs!)
    vec2 wDir = normalize(length(uWindDirXZ) > 1e-4 ? uWindDirXZ : vec2(0.7, 0.7));
    float windFace = clamp(dot(N.xz, -wDir), 0.0, 1.0);
    float windSide = (1.0 - abs(N.y)) * (0.40 + 0.60 * windFace);
    float windInc = uRates.x * 0.155 * bandW * windSide * erodibility * mix(0.55, 1.60, pocket);

    // 2. Rain & sheetwash dissolution (wears steep/upward faces & widens vertical joints)
    float rainFace = smoothstep(-0.22, 0.88, N.y) * mix(0.55, 1.28, 1.0 - abs(N.y));
    float joint = 1.0 - abs(noise3(vec3(pw.x * 0.068, pw.y * 0.018, pw.z * 0.068)) * 2.0 - 1.0);
    float rainInc = uRates.y * 0.120 * bandW * rainFace * erodibility * mix(0.65, 1.70, joint * joint);

    // 3. Fluvial waterline undercut from live GPU uTerrainTex water depth!
    float distToSurf = pw.y - waterSurf;
    float notchRel = (distToSurf - 0.6) / 2.8;
    float notchBand = exp(-(notchRel * notchRel)) * hasWater * (1.0 - smoothstep(0.35, 0.82, N.y));
    float waterInc = uRates.w * 0.210 * bandW * notchBand * (1.08 - hardness * 0.65);

    // 4. Gentle thermal relaxation (laplacian smoothing of sharp spikes only when thermalRate > 0)
    float lap = 0.0;
    if (uRates.z > 0.001) {
        float avgD = (
            texture(uPrevDelta, uvw + vec3(stepUvw.x, 0.0, 0.0)).r +
            texture(uPrevDelta, uvw - vec3(stepUvw.x, 0.0, 0.0)).r +
            texture(uPrevDelta, uvw + vec3(0.0, stepUvw.y, 0.0)).r +
            texture(uPrevDelta, uvw - vec3(0.0, stepUvw.y, 0.0)).r +
            texture(uPrevDelta, uvw + vec3(0.0, 0.0, stepUvw.z)).r +
            texture(uPrevDelta, uvw - vec3(0.0, 0.0, stepUvw.z)).r
        ) / 6.0;
        lap = (avgD - prev.r) * clamp(uRates.z * 0.14, 0.0, 0.25) * bandW;
    }

    // 5. Wind-blown ochre sand dust deposition on sheltered upward ledges (washed clean by rain/water)
    float ledgeUp = smoothstep(0.55, 0.90, N.y);
    float leeW = 1.0 - windFace * 0.72;
    float dustGain = uRates.x * 0.024 * bandW * ledgeUp * leeW * (1.0 - hasWater);
    float dustLoss = (uRates.y * 0.032 * rainFace + notchBand * 0.18 + windInc * 0.20);
    float nextDust = clamp(prev.a + dustGain - dustLoss, 0.0, 0.95);

    // Full-range volumetric recession bounded only by the narrow-band SDF envelope (~15 m/side at |grad|~0.64)
    // so wider arches & buttressed joints erode visibly into sculpted natural spans without snapping through.
    float nextDelta = clamp(prev.r + windInc + rainInc + waterInc + lap, -1.8, 9.5);
    float nextAbr = clamp(prev.g + (windInc + rainInc + waterInc) * 0.28 - uRates.z * 0.004, 0.0, 1.0);
    float nextWet = clamp(prev.b * 0.92 + notchBand * 0.42 + uRates.y * 0.06 * smoothstep(0.15, 0.85, N.y) * bandW, 0.0, 1.0);

    outDelta = vec4(nextDelta, nextAbr, nextWet, nextDust);
}
`;

// Fullscreen raymarch shader for the single unified stacked-rock 3D SDF (ZERO fog, ZERO facets, exact gl_FragDepth!)
const UNIFIED_SDF_RAYMARCH_FS = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;

in vec2 vNdc;
out vec4 outColor;

uniform sampler3D uBaseVol;
uniform sampler3D uDeltaVol;
uniform sampler2D uTerrainTex;
uniform sampler2D uGuideTex;

uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uCameraPos;
uniform vec3 uWorldMin;
uniform vec3 uWorldMax;
uniform vec3 uInvWorldSize;
uniform float uWorldScale;
uniform float uHasDelta;

uniform vec3 uSunDir;
uniform vec3 uSunLin;
uniform vec3 uGroundAmb;
uniform vec3 uSkyAmb;
uniform vec3 uRockA;
uniform vec3 uRockB;
uniform vec3 uFineCol;

uniform float uSpan;
uniform float uGridRes;
uniform float uStrataFreq;
uniform float uStrataStrength;
uniform float uSnowAmt;
uniform float uMaskOverlay;
uniform float uTileLocked;
uniform int uMaxSteps;
uniform int uShadowSteps;
uniform int uViewMode;

float hash11(float n) {
    return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
}

float hash31(vec3 p) {
    return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
}

float noise3(vec3 q) {
    vec3 i = floor(q);
    vec3 f = fract(q);
    f = f * f * (3.0 - 2.0 * f);
    float c00 = mix(hash31(i + vec3(0.0, 0.0, 0.0)), hash31(i + vec3(1.0, 0.0, 0.0)), f.x);
    float c10 = mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x);
    float c01 = mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x);
    float c11 = mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x);
    return mix(mix(c00, c10, f.y), mix(c01, c11, f.y), f.z);
}

vec4 fetchTexBilinear(sampler2D tex, vec2 uv) {
    vec2 p = clamp(uv, vec2(0.0), vec2(1.0)) * (uGridRes - 1.0);
    ivec2 i0 = ivec2(floor(p));
    ivec2 i1 = min(i0 + 1, ivec2(uGridRes) - 1);
    vec2 f = fract(p);
    vec4 c00 = texelFetch(tex, i0, 0);
    vec4 c10 = texelFetch(tex, ivec2(i1.x, i0.y), 0);
    vec4 c01 = texelFetch(tex, ivec2(i0.x, i1.y), 0);
    vec4 c11 = texelFetch(tex, i1, 0);
    return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}

// Fast coarse base SDF (for empty-space skipping when > 9 m from the rock surface)
float readCoarseSdf(vec3 pw, out vec3 uvw) {
    uvw = (pw - uWorldMin) * uInvWorldSize;
    vec3 clamped = clamp(uvw, vec3(0.0), vec3(1.0));
    float dBase = texture(uBaseVol, clamped).r * uWorldScale;
    if (uHasDelta > 0.5) {
        dBase += texture(uDeltaVol, clamped).r;
    }
    // Smooth outward distance margin if clamped outside AABB
    vec3 outside = max(max(uWorldMin - pw, pw - uWorldMax), vec3(0.0));
    return dBase + length(outside);
}

// Full-detail C1 continuous sandstone SDF (zero crisscross sin grid, irregular strata + domain-warped Navajo jointing!)
float evalDetailSdf(vec3 pw) {
    vec3 uvw;
    float d = readCoarseSdf(pw, uvw);
    if (abs(d) > 8.5) return d;

    float sStr = clamp(uStrataStrength, 0.25, 1.45);
    float warp = (noise3(vec3(pw.x * 0.0085, pw.y * 0.005, pw.z * 0.0085)) - 0.5) * 5.8 + pw.x * 0.018;

    // Coarse irregular Zion/Navajo sandstone bench strata (thick resistant ledges vs recessed shale beds)
    float sy0 = (pw.y + warp) * 0.135 * (uStrataFreq / 9.5);
    float b0 = floor(sy0);
    float f0 = fract(sy0);
    float bed0 = mix(hash11(b0), hash11(b0 + 1.0), smoothstep(0.14, 0.86, f0)) - 0.5;

    // Medium irregular laminar bedding seams
    float sy1 = (pw.y + warp * 1.15) * 0.42 * (uStrataFreq / 9.5);
    float b1 = floor(sy1);
    float f1 = fract(sy1);
    float bed1 = mix(hash11(b1 + 19.3), hash11(b1 + 20.3), smoothstep(0.16, 0.84, f1)) - 0.5;

    // Subtle domain-warped vertical Navajo sandstone jointing & fractured rock angularity
    float jw = (noise3(vec3(pw.x * 0.028 + 3.1, pw.y * 0.012, pw.z * 0.028 - 1.7)) - 0.5) * 4.2;
    float joint = noise3(vec3((pw.x + jw) * 0.072, pw.y * 0.022, (pw.z - jw) * 0.072));
    float crease = 1.0 - abs(joint * 2.0 - 1.0);
    float fluting = pow(max(1e-4, crease), 2.2) * 0.92 - 0.24;

    float env = 1.0 - smoothstep(2.8, 8.2, abs(d));
    return d + (bed0 * 1.82 + bed1 * 0.56 + fluting) * sStr * env;
}

vec3 calcSdfNormal(vec3 p, float eps) {
    vec2 k = vec2(1.0, -1.0);
    vec3 g = k.xyy * evalDetailSdf(p + k.xyy * eps) +
             k.yyx * evalDetailSdf(p + k.yyx * eps) +
             k.yxy * evalDetailSdf(p + k.yxy * eps) +
             k.xxx * evalDetailSdf(p + k.xxx * eps);
    float len = length(g);
    return len > 1e-5 ? (g / len) : vec3(0.0, 1.0, 0.0);
}

// Hit-point-only tactile micro-relief normal perturbation (fine sedimentary laminae + sandstone grit, near zero cost!)
float evalMicroHeight(vec3 p) {
    float lam = noise3(vec3(p.x * 0.14, p.y * 1.35, p.z * 0.14));
    float grit = noise3(p * 0.62);
    float crack = 1.0 - abs(noise3(vec3(p.x * 0.26, p.y * 0.09, p.z * 0.26)) * 2.0 - 1.0);
    float crack3 = crack * crack * crack;
    return lam * 0.52 + grit * 0.28 - crack3 * 0.24;
}

float calcSdfAo(vec3 p, vec3 N) {
    float occ = 0.0;
    float wt = 1.0;
    for (int i = 1; i <= 5; i++) {
        float dd = float(i) * 3.4;
        float sd = evalDetailSdf(p + N * dd);
        occ += wt * clamp((dd - sd) / dd, 0.0, 1.0);
        wt *= 0.54;
    }
    return clamp(1.0 - occ * 0.52, 0.34, 1.0);
}

float calcSdfShadow(vec3 p, vec3 N, vec3 L) {
    float sh = 1.0;
    float st = 2.6;
    for (int i = 0; i < 24; i++) {
        if (i >= uShadowSteps) break;
        vec3 sp = p + N * 1.3 + L * st;
        if (any(lessThan(sp, uWorldMin - vec3(6.0))) || any(greaterThan(sp, uWorldMax + vec3(6.0)))) break;
        vec3 suvw;
        float sd = readCoarseSdf(sp, suvw);
        if (abs(sd) < 6.0) sd = evalDetailSdf(sp);
        if (sd < 0.06) return 0.22;
        sh = min(sh, clamp(0.22 + 4.4 * sd / st, 0.22, 1.0));
        st += max(2.2, sd * 0.78);
        if (st > 320.0) break;
    }
    return sh;
}

float calcTerrainShadow(vec3 wp, vec3 L) {
    float hl = length(L.xz);
    if (hl < 1e-4) return 1.0;
    vec2 dir = L.xz / hl;
    float sunSlope = L.y / hl;
    vec2 uv0 = wp.xz / max(uSpan, 1.0) + 0.5;
    float cell = uSpan / max(uGridRes, 1.0);
    float horizon = -1e5;
    float t = cell * 3.0;
    for (int i = 0; i < 12; i++) {
        vec2 suv = uv0 + dir * (t / uSpan);
        if (suv.x <= 0.0 || suv.x >= 1.0 || suv.y <= 0.0 || suv.y >= 1.0) break;
        vec4 th = fetchTexBilinear(uTerrainTex, suv);
        float sh = th.r + th.g + th.b;
        horizon = max(horizon, (sh - (wp.y + 1.0)) / t);
        t = t * 1.38 + cell * 0.4;
        if (t > uSpan * 0.48) break;
    }
    float pen = clamp(0.10 + 0.22 * abs(sunSlope), 0.10, 0.30);
    return mix(0.32, 1.0, 1.0 - smoothstep(sunSlope - pen, sunSlope + pen, horizon));
}

void main() {
    vec4 farH = uInvViewProj * vec4(vNdc, 1.0, 1.0);
    float farWDen = abs(farH.w) < 1e-5 ? 1e-5 : farH.w;
    vec3 farW = farH.xyz / farWDen;
    vec3 ro = uCameraPos;
    vec3 rd = normalize(farW - ro);

    // Ray-AABB intersection (works both outside and directly inside the gorge box!)
    vec3 safeRd = vec3(
        abs(rd.x) < 1e-6 ? (rd.x < 0.0 ? -1e-6 : 1e-6) : rd.x,
        abs(rd.y) < 1e-6 ? (rd.y < 0.0 ? -1e-6 : 1e-6) : rd.y,
        abs(rd.z) < 1e-6 ? (rd.z < 0.0 ? -1e-6 : 1e-6) : rd.z
    );
    vec3 invRd = 1.0 / safeRd;
    vec3 t0 = (uWorldMin - ro) * invRd;
    vec3 t1 = (uWorldMax - ro) * invRd;
    float tNear = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z));
    float tFar  = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
    if (tFar <= max(0.0, tNear)) discard;

    float t = max(0.35, tNear);
    float tMax = min(tFar, t + 4200.0);
    float tPrev = t;
    bool hit = false;

    for (int i = 0; i < 280; i++) {
        if (i >= uMaxSteps || t > tMax) break;
        vec3 p = ro + rd * t;
        vec3 uvw;
        float dCoarse = readCoarseSdf(p, uvw);
        if (dCoarse > 9.0) {
            tPrev = t;
            t += dCoarse * 0.84;
            continue;
        }
        float d = evalDetailSdf(p);
        if (d < 0.12) {
            // 4-step binary refinement for crisp razor-smooth silhouettes & zero banding
            float lo = tPrev;
            float hi = t;
            for (int b = 0; b < 4; b++) {
                float mid = 0.5 * (lo + hi);
                if (evalDetailSdf(ro + rd * mid) < 0.0) hi = mid;
                else lo = mid;
            }
            t = 0.5 * (lo + hi);
            hit = true;
            break;
        }
        tPrev = t;
        t += max(0.28, d * 0.48);
    }

    if (!hit) discard;

    vec3 p = ro + rd * t;
    // Exact hardware depth compositing against terrain + turquoise water pass
    vec4 clip = uViewProj * vec4(p, 1.0);
    gl_FragDepth = clamp(0.5 * (clip.z / max(1e-5, clip.w)) + 0.5, 0.0001, 0.9999);

    float distFade = 1.0 - smoothstep(140.0, 560.0, t);
    float nEps = mix(0.46, 0.92, smoothstep(80.0, 750.0, t));
    vec3 N = calcSdfNormal(p, nEps);

    // Subtle crisp hit-point sandstone micro-normal (fades cleanly in the distance to avoid shimmer)
    if (distFade > 0.02) {
        float me = 0.18;
        float h0 = evalMicroHeight(p);
        vec3 mGrad = vec3(
            evalMicroHeight(p + vec3(me, 0.0, 0.0)) - h0,
            evalMicroHeight(p + vec3(0.0, me, 0.0)) - h0,
            evalMicroHeight(p + vec3(0.0, 0.0, me)) - h0
        ) / me;
        mGrad -= N * dot(mGrad, N);
        N = normalize(N - mGrad * (0.20 * distFade));
    }

    vec3 uvwHit = clamp((p - uWorldMin) * uInvWorldSize, vec3(0.0), vec3(1.0));
    vec4 deltaState = (uHasDelta > 0.5) ? texture(uDeltaVol, uvwHit) : vec4(0.0);
    vec2 tuv = p.xz / max(uSpan, 1.0) + 0.5;
    vec4 tHere = fetchTexBilinear(uTerrainTex, tuv);
    float gH = tHere.r + tHere.g + tHere.b;
    float waterD = tHere.a;
    float waterSurf = gH + waterD;

    vec3 L = normalize(uSunDir);
    vec3 V = normalize(ro - p);
    float ao = calcSdfAo(p, N);
    float shSdf = calcSdfShadow(p, N, L);
    float shTer = calcTerrainShadow(p, L);
    float sh = min(shSdf, shTer);
    float ndl = max(0.0, dot(N, L));

    // Irregular warped horizontal sedimentary lithology coloring matching active preset palette!
    float warp = (noise3(vec3(p.x * 0.0085, p.y * 0.005, p.z * 0.0085)) - 0.5) * 5.8 + p.x * 0.018;
    float wy = p.y + warp;
    float bandIdx = floor(wy * uStrataFreq * 0.14);
    float bandHash = fract(sin(bandIdx * 78.233 + 11.4) * 43758.5453);
    float macroBand = fract(sin(floor(wy * 0.105 + 2.3) * 31.71) * 43758.5453);
    float fineBand = fract(sin(floor(wy * 1.15 + 5.7) * 53.17) * 43758.5453);

    float litMix = clamp(mix(0.24, 0.86, bandHash * 0.58 + macroBand * 0.30 + fineBand * 0.12) + clamp(N.y, -0.45, 0.45) * 0.18, 0.06, 0.96);
    vec3 baseLin = mix(uRockA, uRockB, litMix);
    float bandShade = mix(0.70, 1.18, bandHash * 0.72 + fineBand * 0.28);
    baseLin *= mix(1.0, bandShade, clamp(1.0 - abs(N.y), 0.0, 1.0) * 0.58);

    // Subtle dark desert varnish streaks on steep lower walls
    float varnish = noise3(vec3(p.x * 0.09, p.y * 0.012, p.z * 0.09));
    float steepMask = 1.0 - smoothstep(0.18, 0.65, abs(N.y));
    baseLin *= mix(1.0, 0.76, smoothstep(0.56, 0.86, varnish) * steepMask * 0.42);

    // Freshly eroded wind/rain-scoured bright sandstone exposure from live 3D SDF erosion volume
    vec3 freshRock = mix(uRockB, uFineCol, 0.38) * 1.24;
    baseLin = mix(baseLin, freshRock, clamp(deltaState.g * 0.52, 0.0, 0.52));

    // Wind-blown loose ochre sand dust on flat ledges + foot sediment transition seam
    float footSed = smoothstep(0.12, 2.4, tHere.g + tHere.b) * (1.0 - smoothstep(-1.0, 6.2, abs(p.y - gH))) * 0.44;
    float ledgeDust = (0.16 + deltaState.a * 0.56) * smoothstep(0.68, 0.94, N.y);
    float wetBand = smoothstep(0.04, 0.26, waterD) * (1.0 - smoothstep(waterSurf + 0.15, waterSurf + 5.2, p.y));
    float totalWet = clamp(max(wetBand, deltaState.b * 0.72), 0.0, 1.0);
    baseLin = mix(baseLin, uFineCol, clamp(ledgeDust + footSed, 0.0, 0.58) * (1.0 - totalWet));

    if (uSnowAmt > 0.01) {
        float snowMask = smoothstep(0.62, 0.84, N.y) * clamp(uSnowAmt, 0.0, 1.0) * smoothstep(32.0, 95.0, p.y);
        baseLin = mix(baseLin, vec3(0.86, 0.90, 0.96), snowMask * 0.88);
    }

    // Darken wet sandstone & add crisp wet waterline Fresnel specular
    baseLin *= mix(1.0, 0.42, totalWet);

    // Rich overhang & skylight-grotto bounce lighting: warm glowing amber-terracotta walls + turquoise river upward bounce!
    float underMask = 1.0 - smoothstep(-0.82, 0.18, N.y);
    float nearWater = smoothstep(0.03, 0.35, waterD) * (1.0 - smoothstep(waterSurf, waterSurf + 84.0, p.y));
    float footAo = mix(0.76, 1.0, smoothstep(-1.5, 8.5, abs(p.y - gH)));
    vec3 warmBounce = uGroundAmb * vec3(1.65, 1.05, 0.76) + vec3(0.14, 0.055, 0.025) * underMask;
    vec3 aquaBounce = vec3(0.08, 0.34, 0.38) * nearWater * underMask;
    vec3 bounceCol = warmBounce + aquaBounce;
    vec3 amb = mix(bounceCol, uSkyAmb * 1.08, 0.5 + 0.5 * N.y) * ao * footAo;

    // Gentle sunlit-top exposure balance so sunlit sandstone caps stay richly saturated terracotta (never blown out!)
    vec3 sunEff = uSunLin * mix(0.92, 0.72, smoothstep(0.55, 0.95, N.y));
    vec3 H = normalize(L + V);
    float fres = pow(max(1e-4, 1.0 - max(0.0, dot(N, V))), 4.0);
    float wetSpec = (pow(max(1e-4, dot(N, H)), 56.0) * 0.52 * sh + fres * 0.16) * totalWet;

    vec3 lit = baseLin * (sunEff * ndl * sh + amb) + uSunLin * wetSpec;

    // Optional diagnostic view mode tinting (e.g. when viewing erosion delta heatmap)
    if (uViewMode != 0) {
        float erVis = clamp(deltaState.r / 4.5, 0.0, 1.0);
        vec3 clay = vec3(0.28, 0.30, 0.34) * (0.35 + 0.85 * ndl * sh) * ao;
        lit = mix(clay, vec3(0.96, 0.36, 0.14), erVis * 0.82);
    }

    // User erosion-lock mask overlay
    if (uMaskOverlay > 0.5) {
        vec4 gGuide = fetchTexBilinear(uGuideTex, tuv);
        float lockW = max(uTileLocked > 0.5 ? 1.0 : 0.0, smoothstep(0.86, 0.94, gGuide.b));
        if (lockW > 0.02) {
            lit = mix(lit, vec3(0.18, 0.52, 0.96), lockW * 0.34);
        }
    }

    // ZERO distance fog — crisp clear canyon rock at every zoom distance!
    // Exact ACES filmic tone map + gamma matching TERRAIN_RENDER_FRAG & ROCK2_FRAG
    vec3 x = max(vec3(0.0), lit);
    vec3 mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
    outColor = vec4(pow(max(vec3(1e-6), clamp(mapped, 0.0, 1.0)), vec3(1.0 / 2.2)), 1.0);
}
`;

function compileShader(gl, type, src, label)
{
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
    {
        const log = gl.getShaderInfoLog(sh) || 'unknown';
        gl.deleteShader(sh);
        throw new Error(`UnifiedSdfGorge ${label} shader compile failed:\n${log}`);
    }
    return sh;
}

function createProgram(gl, vsSrc, fsSrc, label)
{
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, `${label}.VS`);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, `${label}.FS`);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    {
        const log = gl.getProgramInfoLog(prog) || 'unknown';
        gl.deleteProgram(prog);
        throw new Error(`UnifiedSdfGorge ${label} link failed:\n${log}`);
    }
    return prog;
}

function make3dTexRgba16f(gl, nx, ny, nz)
{
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, nx, ny, nz, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.bindTexture(gl.TEXTURE_3D, null);
    return tex;
}

function make2dTexRgba32f(gl)
{
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
}

export class UnifiedSdfGorge
{
    constructor(gl, emptyVao)
    {
        this.gl = gl;
        this.emptyVao = emptyVao;
        this.qualityId = 'hq';
        this.quality = UNIFIED_SDF_QUALITIES.hq;
        this.gpuSupported = false;
        this.ready = false;
        this.baking = false;
        this.hasDelta = false;
        this.progress = 0;

        this.localMin = [-20.5, -1.1, -12.6];
        this.localMax = [19.5, 7.7, 13.0];
        this.worldScale = 20.0;
        this.worldOffset = [0, 0, 0];

        this.stats = {
            layers: 0,
            blocks: 0,
            planes: 0,
            windSteps: 0,
            rainSteps: 0,
            waterSteps: 0,
            erodeOps: 0,
            bakeMs: 0,
            resLabel: this.quality.label
        };

        this.baseVolTex = null;
        this.scratchVolTex = null;
        this.dummyVolTex = null;
        this.deltaTex = [null, null];
        this.deltaIdx = 0;
        this.erodeRes = [1, 1, 1];
        this.fbo = null;

        this.layerTex = null;
        this.blockTex = null;
        this.planeTex = null;

        this.bakeProg = null;
        this.erodeProg = null;
        this.rayProg = null;
        this.bakeQueue = null;
        this._bakeStartMs = 0;
        this._uBake = {};
        this._uErode = {};
        this._uRay = {};

        this._initGpu();
    }

    _initGpu()
    {
        const gl = this.gl;
        if (!gl || typeof gl.texImage3D !== 'function' || typeof gl.framebufferTextureLayer !== 'function') return;
        const extFloat = gl.getExtension('EXT_color_buffer_float');
        const extHalf = gl.getExtension('EXT_color_buffer_half_float');
        if (!extFloat && !extHalf) return;

        // Probe RGBA16F 3D FBO completeness
        const testTex = make3dTexRgba16f(gl, 4, 4, 4);
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, testTex, 0, 0);
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteTexture(testTex);
        if (status !== gl.FRAMEBUFFER_COMPLETE)
        {
            gl.deleteFramebuffer(fbo);
            return;
        }

        try
        {
            this.bakeProg = createProgram(gl, FULLSCREEN_NDC_VS, ROCK2_BAKE_FS, 'Bake');
            this.erodeProg = createProgram(gl, FULLSCREEN_NDC_VS, UNIFIED_SDF_ERODE_FS, 'Erode');
            this.rayProg = createProgram(gl, FULLSCREEN_NDC_VS, UNIFIED_SDF_RAYMARCH_FS, 'Raymarch');
        }
        catch (err)
        {
            console.warn('[UnifiedSdfGorge] GPU init failed, using QEF fallback:', err);
            gl.deleteFramebuffer(fbo);
            return;
        }

        this.fbo = fbo;
        this.layerTex = make2dTexRgba32f(gl);
        this.blockTex = make2dTexRgba32f(gl);
        this.planeTex = make2dTexRgba32f(gl);
        this.dummyVolTex = make3dTexRgba16f(gl, 1, 1, 1);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.viewport(0, 0, 1, 1);
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.dummyVolTex, 0, 0);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        // Cache uniform locations
        for (const name of ['uLayerTex', 'uBlockTex', 'uPlaneTex', 'uPrevVol', 'uHasPrevVol', 'uLayerStart', 'uLayerCount', 'uForceFirstUnion', 'uBoolMaskOnly', 'uVolMin', 'uVolMax', 'uSliceZNorm'])
        {
            this._uBake[name] = gl.getUniformLocation(this.bakeProg, name);
        }
        for (const name of ['uBaseVol', 'uPrevDelta', 'uTerrainTex', 'uGuideTex', 'uWorldMin', 'uWorldMax', 'uErodeRes', 'uWorldScale', 'uSliceZNorm', 'uSpan', 'uGridRes', 'uWindDirXZ', 'uRates', 'uRockProps', 'uTileLocked'])
        {
            this._uErode[name] = gl.getUniformLocation(this.erodeProg, name);
        }
        for (const name of ['uBaseVol', 'uDeltaVol', 'uTerrainTex', 'uGuideTex', 'uViewProj', 'uInvViewProj', 'uCameraPos', 'uWorldMin', 'uWorldMax', 'uInvWorldSize', 'uWorldScale', 'uHasDelta', 'uSunDir', 'uSunLin', 'uGroundAmb', 'uSkyAmb', 'uRockA', 'uRockB', 'uFineCol', 'uSpan', 'uGridRes', 'uStrataFreq', 'uStrataStrength', 'uSnowAmt', 'uMaskOverlay', 'uTileLocked', 'uMaxSteps', 'uShadowSteps', 'uViewMode'])
        {
            this._uRay[name] = gl.getUniformLocation(this.rayProg, name);
        }

        this.gpuSupported = true;
    }

    _allocVolumes(needScratch)
    {
        const gl = this.gl;
        const { nx, ny, nz } = this.quality;
        const ex = Math.max(16, nx >> 1);
        const ey = Math.max(8, ny >> 1);
        const ez = Math.max(16, nz >> 1);

        const sizeChanged = !this.baseVolTex
            || this._allocDims?.[0] !== nx
            || this._allocDims?.[1] !== ny
            || this._allocDims?.[2] !== nz;

        if (sizeChanged)
        {
            if (this.baseVolTex) gl.deleteTexture(this.baseVolTex);
            if (this.scratchVolTex) { gl.deleteTexture(this.scratchVolTex); this.scratchVolTex = null; }
            if (this.deltaTex[0]) gl.deleteTexture(this.deltaTex[0]);
            if (this.deltaTex[1]) gl.deleteTexture(this.deltaTex[1]);

            this.baseVolTex = make3dTexRgba16f(gl, nx, ny, nz);
            this.deltaTex[0] = make3dTexRgba16f(gl, ex, ey, ez);
            this.deltaTex[1] = make3dTexRgba16f(gl, ex, ey, ez);
            this.erodeRes = [ex, ey, ez];
            this._allocDims = [nx, ny, nz];
        }
        if (needScratch && !this.scratchVolTex)
        {
            this.scratchVolTex = make3dTexRgba16f(gl, nx, ny, nz);
        }
    }

    setQuality(qualityId)
    {
        const next = UNIFIED_SDF_QUALITIES[qualityId] || UNIFIED_SDF_QUALITIES.hq;
        if (next.id === this.qualityId && this.ready) return false;
        this.qualityId = next.id;
        this.quality = next;
        this.stats.resLabel = next.label;
        return true;
    }

    setTransform(worldOffset, worldScale)
    {
        this.worldOffset = [worldOffset[0] || 0, worldOffset[1] || 0, worldOffset[2] || 0];
        this.worldScale = Math.max(0.1, worldScale || 20.0);
    }

    _getWorldBounds()
    {
        const s = this.worldScale;
        const [ox, oy, oz] = this.worldOffset;
        const wMin = [this.localMin[0] * s + ox, this.localMin[1] * s + oy, this.localMin[2] * s + oz];
        const wMax = [this.localMax[0] * s + ox, this.localMax[1] * s + oy, this.localMax[2] * s + oz];
        return { wMin, wMax };
    }

    /** Compiles a Rock Formation 2.0 stack document and queues progressive GPU 3D volume baking. */
    loadDocument(doc, boundsLocal, worldScale = 20.0, worldOffset = [0, 0, 0], precompiled = null)
    {
        if (!this.gpuSupported || !doc) return false;
        const gl = this.gl;
        const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;

        const compiled = precompiled || compileRock2Stack(doc);
        const packed = packRock2StackGpuBuffers(compiled);
        if (packed.totalPlanes > maxTex || packed.blockTexHeight > maxTex || packed.numLayers > maxTex)
        {
            console.warn(`[UnifiedSdfGorge] Packed buffers exceed MAX_TEXTURE_SIZE=${maxTex}`, packed.numLayers, packed.blockTexHeight, packed.totalPlanes);
            return false;
        }

        const b = boundsLocal || compiled.bounds || { minX: -20, minY: -1, minZ: -12, maxX: 20, maxY: 7.5, maxZ: 12 };
        this.localMin = [b.minX, b.minY, b.minZ];
        this.localMax = [b.maxX, b.maxY, b.maxZ];
        this.setTransform(worldOffset, worldScale);

        const passes = [];
        for (let start = 0; start < packed.numLayers; start += MAX_LAYERS_PER_PASS)
        {
            passes.push({
                layerStart: start,
                layerCount: Math.min(MAX_LAYERS_PER_PASS, packed.numLayers - start)
            });
        }
        const needScratch = passes.length > 1;
        this._allocVolumes(needScratch);

        // Upload RGBA32F packed stack data (NEAREST, no float-linear extension needed)
        const prevUnpack = gl.getParameter(gl.UNPACK_ALIGNMENT);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.bindTexture(gl.TEXTURE_2D, this.layerTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, Math.max(1, packed.numLayers), 0, gl.RGBA, gl.FLOAT, packed.numLayers > 0 ? packed.layerTexData : new Float32Array(8));
        gl.bindTexture(gl.TEXTURE_2D, this.blockTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 11, Math.max(1, packed.blockTexHeight), 0, gl.RGBA, gl.FLOAT, packed.blockTexHeight > 0 ? packed.blockTexData : new Float32Array(44));
        gl.bindTexture(gl.TEXTURE_2D, this.planeTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, Math.max(1, packed.totalPlanes), 0, gl.RGBA, gl.FLOAT, packed.totalPlanes > 0 ? packed.planeTexData : new Float32Array(4));
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, prevUnpack);

        // Assign alternating scratch/base targets so final pass ALWAYS lands inside `this.baseVolTex`
        const passTargets = [];
        const totalP = passes.length;
        for (let i = 0; i < totalP; i++)
        {
            const fromEnd = totalP - 1 - i;
            const target = (fromEnd % 2 === 0) ? this.baseVolTex : this.scratchVolTex;
            const prev = (i === 0) ? this.dummyVolTex : passTargets[i - 1].target;
            passTargets.push({ ...passes[i], target, prev, hasPrev: i > 0 ? 1 : 0 });
        }

        this.bakeQueue = {
            passes: passTargets,
            passIdx: 0,
            sliceZ: 0,
            totalSlices: Math.max(1, totalP * this.quality.nz),
            doneSlices: 0
        };
        this.baking = true;
        this.ready = false;
        this.progress = 0;
        this._bakeStartMs = performance.now();
        this.stats.layers = packed.numLayers;
        this.stats.blocks = packed.blockTexHeight;
        this.stats.planes = packed.totalPlanes;
        this.stats.resLabel = this.quality.label;
        this.resetErosion();
        return true;
    }

    /** Clears live 3D SDF erosion delta volume back to the pristine baked stacked-rock SDF. */
    resetErosion()
    {
        if (!this.gpuSupported || !this.deltaTex[0] || !this.fbo) return;
        const gl = this.gl;
        const [ex, ey, ez] = this.erodeRes;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.viewport(0, 0, ex, ey);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        for (let t = 0; t < 2; t++)
        {
            for (let z = 0; z < ez; z++)
            {
                gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.deltaTex[t], 0, z);
                gl.clear(gl.COLOR_BUFFER_BIT);
            }
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.deltaIdx = 0;
        this.hasDelta = false;
        this.stats.windSteps = 0;
        this.stats.rainSteps = 0;
        this.stats.waterSteps = 0;
        this.stats.erodeOps = 0;
    }

    /** Advances progressive GPU Z-slice baking by up to `maxSlices` slices. Returns true while still baking. */
    stepBake(maxSlices = null)
    {
        if (!this.baking || !this.bakeQueue) return false;
        const gl = this.gl;
        const q = this.bakeQueue;
        const { nx, ny, nz } = this.quality;
        const budget = Math.max(1, maxSlices ?? this.quality.slicesPerFrame);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.viewport(0, 0, nx, ny);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
        gl.useProgram(this.bakeProg);
        gl.bindVertexArray(this.emptyVao);

        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.layerTex); gl.uniform1i(this._uBake.uLayerTex, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.blockTex); gl.uniform1i(this._uBake.uBlockTex, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.planeTex); gl.uniform1i(this._uBake.uPlaneTex, 2);
        gl.uniform3fv(this._uBake.uVolMin, this.localMin);
        gl.uniform3fv(this._uBake.uVolMax, this.localMax);
        gl.uniform1i(this._uBake.uForceFirstUnion, 0);
        gl.uniform1i(this._uBake.uBoolMaskOnly, 0);

        let ran = 0;
        let boundPassIdx = -1;
        while (ran < budget && q.passIdx < q.passes.length)
        {
            const pass = q.passes[q.passIdx];
            if (boundPassIdx !== q.passIdx)
            {
                gl.activeTexture(gl.TEXTURE3);
                gl.bindTexture(gl.TEXTURE_3D, pass.hasPrev ? pass.prev : this.dummyVolTex);
                gl.uniform1i(this._uBake.uPrevVol, 3);
                gl.uniform1i(this._uBake.uHasPrevVol, pass.hasPrev);
                gl.uniform1i(this._uBake.uLayerStart, pass.layerStart);
                gl.uniform1i(this._uBake.uLayerCount, pass.layerCount);
                boundPassIdx = q.passIdx;
            }
            gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, pass.target, 0, q.sliceZ);
            gl.uniform1f(this._uBake.uSliceZNorm, (q.sliceZ + 0.5) / nz);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            q.sliceZ++;
            q.doneSlices++;
            ran++;
            if (q.sliceZ >= nz)
            {
                q.sliceZ = 0;
                q.passIdx++;
            }
        }

        // Unbind 3D sampler before returning so later passes never hit feedback-loop hazards
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_3D, null);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindVertexArray(null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        this.progress = Math.min(1, q.doneSlices / q.totalSlices);
        if (q.passIdx >= q.passes.length)
        {
            this.baking = false;
            this.ready = true;
            this.bakeQueue = null;
            this.stats.bakeMs = Math.round(performance.now() - this._bakeStartMs);
            // Free temporary scratch volume if no longer needed (saves ~20 MB VRAM on GTX 1650 SUPER!)
            if (this.scratchVolTex)
            {
                gl.deleteTexture(this.scratchVolTex);
                this.scratchVolTex = null;
            }
            return false;
        }
        return true;
    }

    /** Executes `steps` fast half-res GPU volumetric 3D SDF erosion updates coupled to `terrainTex` & `guideTex`. */
    stepErosion(steps, params)
    {
        if (!this.gpuSupported || !this.ready || steps <= 0) return;
        const {
            terrainTex, guideTex, span, gridRes,
            windDirXZ = [0.7, 0.7],
            windRate = 0, rainRate = 0, thermalRate = 0, waterRate = 0,
            hardness = 0.5, strataStrength = 0.85, strataFreq = 9.5, seed = 42,
            tileLocked = false
        } = params;
        if (tileLocked || (windRate <= 1e-4 && rainRate <= 1e-4 && thermalRate <= 1e-4 && waterRate <= 1e-4)) return;

        const gl = this.gl;
        const [ex, ey, ez] = this.erodeRes;
        const { wMin, wMax } = this._getWorldBounds();
        const u = this._uErode;

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.viewport(0, 0, ex, ey);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
        gl.useProgram(this.erodeProg);
        gl.bindVertexArray(this.emptyVao);

        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, this.baseVolTex); gl.uniform1i(u.uBaseVol, 0);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, terrainTex);      gl.uniform1i(u.uTerrainTex, 2);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, guideTex);        gl.uniform1i(u.uGuideTex, 3);

        gl.uniform3fv(u.uWorldMin, wMin);
        gl.uniform3fv(u.uWorldMax, wMax);
        gl.uniform3f(u.uErodeRes, ex, ey, ez);
        gl.uniform1f(u.uWorldScale, this.worldScale);
        gl.uniform1f(u.uSpan, span);
        gl.uniform1f(u.uGridRes, gridRes);
        gl.uniform2f(u.uWindDirXZ, windDirXZ[0], windDirXZ[1]);
        gl.uniform4f(u.uRates, windRate, rainRate, thermalRate, waterRate);
        gl.uniform4f(u.uRockProps, hardness, strataStrength, strataFreq, seed);
        gl.uniform1f(u.uTileLocked, 0.0);

        const n = Math.min(8, Math.max(1, Math.round(steps)));
        for (let s = 0; s < n; s++)
        {
            const srcIdx = this.deltaIdx;
            const dstIdx = 1 - srcIdx;
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_3D, this.deltaTex[srcIdx]);
            gl.uniform1i(u.uPrevDelta, 1);

            for (let z = 0; z < ez; z++)
            {
                gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.deltaTex[dstIdx], 0, z);
                gl.uniform1f(u.uSliceZNorm, (z + 0.5) / ez);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
            }
            this.deltaIdx = dstIdx;
        }

        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, null);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, null);
        gl.bindVertexArray(null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        this.hasDelta = true;
        this.stats.erodeOps += n;
        if (windRate > 0.05) this.stats.windSteps += n;
        if (rainRate > 0.05) this.stats.rainSteps += n;
        if (waterRate > 0.05) this.stats.waterSteps += n;
    }

    /** Raymarches the unified 3D SDF directly into the active framebuffer with exact `gl_FragDepth`. */
    render(params)
    {
        if (!this.gpuSupported || !this.ready || !this.baseVolTex) return;
        const gl = this.gl;
        const u = this._uRay;
        const { wMin, wMax } = this._getWorldBounds();
        const invSize = [
            1.0 / Math.max(1e-4, wMax[0] - wMin[0]),
            1.0 / Math.max(1e-4, wMax[1] - wMin[1]),
            1.0 / Math.max(1e-4, wMax[2] - wMin[2])
        ];

        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(true);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
        gl.useProgram(this.rayProg);
        gl.bindVertexArray(this.emptyVao);

        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, this.baseVolTex);
        gl.uniform1i(u.uBaseVol, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, this.hasDelta ? this.deltaTex[this.deltaIdx] : this.dummyVolTex);
        gl.uniform1i(u.uDeltaVol, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, params.terrainTex);
        gl.uniform1i(u.uTerrainTex, 2);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, params.guideTex);
        gl.uniform1i(u.uGuideTex, 3);

        gl.uniformMatrix4fv(u.uViewProj, false, params.viewProj);
        gl.uniformMatrix4fv(u.uInvViewProj, false, params.invViewProj);
        gl.uniform3fv(u.uCameraPos, params.eye);
        gl.uniform3fv(u.uWorldMin, wMin);
        gl.uniform3fv(u.uWorldMax, wMax);
        gl.uniform3fv(u.uInvWorldSize, invSize);
        gl.uniform1f(u.uWorldScale, this.worldScale);
        gl.uniform1f(u.uHasDelta, this.hasDelta ? 1.0 : 0.0);

        gl.uniform3fv(u.uSunDir, params.sunDir);
        gl.uniform3fv(u.uSunLin, params.sunLin);
        gl.uniform3fv(u.uGroundAmb, params.groundAmb);
        gl.uniform3fv(u.uSkyAmb, params.skyAmb);
        gl.uniform3fv(u.uRockA, params.rockA);
        gl.uniform3fv(u.uRockB, params.rockB);
        gl.uniform3fv(u.uFineCol, params.fineCol);

        gl.uniform1f(u.uSpan, params.span);
        gl.uniform1f(u.uGridRes, params.gridRes);
        gl.uniform1f(u.uStrataFreq, params.strataFreq ?? 9.5);
        gl.uniform1f(u.uStrataStrength, params.strataStrength ?? 0.92);
        gl.uniform1f(u.uSnowAmt, params.snowAmt ?? 0.0);
        gl.uniform1f(u.uMaskOverlay, params.maskOverlay ? 1.0 : 0.0);
        gl.uniform1f(u.uTileLocked, params.tileLocked ? 1.0 : 0.0);
        gl.uniform1i(u.uMaxSteps, this.quality.maxSteps);
        gl.uniform1i(u.uShadowSteps, this.quality.shadowSteps);
        gl.uniform1i(u.uViewMode, params.viewMode ?? 0);

        gl.drawArrays(gl.TRIANGLES, 0, 3);

        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, null);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, null);
        gl.bindVertexArray(null);
    }

    clear()
    {
        this.baking = false;
        this.ready = false;
        this.bakeQueue = null;
        this.progress = 0;
    }

    dispose()
    {
        const gl = this.gl;
        if (!gl) return;
        for (const t of [this.baseVolTex, this.scratchVolTex, this.dummyVolTex, this.deltaTex[0], this.deltaTex[1], this.layerTex, this.blockTex, this.planeTex])
        {
            if (t) gl.deleteTexture(t);
        }
        for (const p of [this.bakeProg, this.erodeProg, this.rayProg])
        {
            if (p) gl.deleteProgram(p);
        }
        if (this.fbo) gl.deleteFramebuffer(this.fbo);
        this.baseVolTex = this.scratchVolTex = this.dummyVolTex = null;
        this.deltaTex = [null, null];
        this.gpuSupported = false;
        this.ready = false;
    }
}

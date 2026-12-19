/*==========================================================================================================================================
                                        DESERT CANYON VIEWER — REAL TERRAIN STUDIO v2 + ROCK 2.0 SHOWCASE
   Drives the actual GpuErosionEngine5079 (512×512 WebGL2 GPGPU spline-guided hydraulic erosion, 2.5D shallow-water settling, spike-free
   dry-aeolian wind saltation with 2-pass angle-of-repose relaxation, thermal talus, snow settling, GrassSystem5079 oasis grass), real
   TerrainLayerStack + WorldMask2D + TerrainLandformPrimitives + StratigraphicColumn, smooth organic radial falloff into an infinite flat
   desert horizon plain, real GPU channel readback (height, slope, curvature, erosionCut, coarseTalus, fineSed, water, flowSpeed) driving
   geologically-accurate Rock Formation 2.0 placement (NO random scatter!), and wind- & rain-eroded Rock 2.0 QEF Dual Contouring meshes
   baked asynchronously via a parallel Web Worker pool (with main-thread fallback).
==========================================================================================================================================*/

import { GpuErosionEngine5079, TERRAIN_RESOLUTION_OPTIONS } from '../Simulation/GpuErosionEngine5079.js';
import { DEFAULT_EROSION_PARAMS } from '../Simulation/ErosionPresets5079.js';
import { createStrataColumnPreset } from '../Simulation/StratigraphicColumn.js';
import { createRng } from '../Simulation/Prng.js';
import { WorldMask2D } from '../WorldMask2D.js';
import {
    EvaluateTerrainRegion,
    Fbm2D,
    SampleCatmullRomPolyline,
    Smoothstep,
    Clamp,
    Mix
} from '../TerrainLayerStack.js';
import {
    DESERT_CANYON_PRESETS,
    DESERT_CANYON_MAP,
    LIGHTING_PRESETS,
    WORLD_SPAN_M,
    SAND_PALETTES,
    OASIS_TYPES,
    DUNE_STYLES,
    resolveSandPalette
} from './DesertCanyonPresets.js';
import {
    DESERT_ROCK2_MAP,
    buildDesertRock2Document,
    GORGE_UNIFIED_BOUNDS_LOCAL
} from './DesertRock2Presets.js';
import { UnifiedSdfGorge, UNIFIED_SDF_QUALITIES } from './UnifiedSdfGorge.js';
import { OasisFoliageSystem } from './OasisFoliageSystem.js';
import { embedRock2FormationsIntoHeightfield } from './Rock2TerrainEmbed.js';
import { WindErosionVisuals } from './WindErosionVisuals.js';
import {
    getPresetOverhangDefaults,
    buildOverhangField,
    combineOverhangFields,
    applyOverhangBrush,
    sampleVecDispBilinear
} from './CanyonOverhangField.js';
import {
    RELIEF_LAYERS,
    RELIEF_PRESETS,
    createDefaultReliefConfig,
    matchReliefPreset,
    applyRockSurfaceRelief
} from './RockSurfaceRelief.js';
import {
    GRID_MODES,
    DEFAULT_GRID_SLOTS,
    getGridLayout,
    compositeTileBuffers,
    buildUserErosionMask
} from './CompositeGridBuilder.js';
import { windCompassFromAzimuth } from '../Simulation/WindFieldDebug.js';

const DEG2RAD = Math.PI / 180;
const _tmpDispPick = [0, 0, 0, 0];

function syncRangeFill(rangeEl)
{
    if (!rangeEl) return;
    const min = Number(rangeEl.min);
    const max = Number(rangeEl.max);
    const val = Number(rangeEl.value);
    const t = max > min ? Clamp((val - min) / (max - min), 0, 1) : 0;
    rangeEl.style.setProperty('--fill', `${(t * 100).toFixed(2)}%`);
    rangeEl.style.setProperty('--fraction', t.toFixed(4));
}

/*==========================================================================================================================================
                                                INLINE GLSL (LINEAR + ACES + GAMMA PARITY)
==========================================================================================================================================*/
const SKY_VERT = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vNdc;
void main() {
  vNdc = POS[gl_VertexID];
  gl_Position = vec4(vNdc, 0.9999, 1.0);
}
`;

const SKY_FRAG = `#version 300 es
precision highp float;
in vec2 vNdc;
out vec4 outColor;
uniform mat4 uInvViewProj;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSkyZ;
uniform vec3 uSkyH;
uniform vec3 uFogLin;
void main() {
  vec4 pFar = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 rd = normalize(pFar.xyz / max(abs(pFar.w), 1e-5) - uCameraPos);
  float elev = clamp(rd.y, 0.0, 1.0);
  vec3 skyZLin = pow(max(uSkyZ, vec3(0.0)), vec3(2.2));
  vec3 skyHLin = pow(max(uSkyH, vec3(0.0)), vec3(2.2));
  vec3 sky = mix(skyHLin, skyZLin, pow(elev, 0.54));
  // Crisp clean sky horizon (no milky close-up fog washout)
  float horBand = exp(-abs(rd.y) * 14.0);
  sky = mix(sky, skyHLin * 1.06, horBand * 0.22);
  if (rd.y < 0.0) {
    sky = mix(skyHLin * 0.92, skyHLin * 0.62, clamp(-rd.y * 4.5, 0.0, 1.0));
  }
  vec3 L = normalize(uSunDir);
  float mu = max(0.0, dot(rd, L));
  sky += vec3(1.0, 0.88, 0.66) * (pow(mu, 18.0) * 0.22 + pow(mu, 640.0) * 2.6) * smoothstep(-0.04, 0.04, rd.y);
  vec3 x = max(vec3(0.0), sky);
  vec3 mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  outColor = vec4(pow(max(vec3(1e-6), clamp(mapped, 0.0, 1.0)), vec3(1.0 / 2.2)), 1.0);
}
`;

const PLAIN_VERT = `#version 300 es
precision highp float;
const vec2 POS[6] = vec2[6](
  vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
  vec2(-1.0, -1.0), vec2( 1.0,  1.0), vec2(-1.0,  1.0)
);
uniform mat4 uViewProj;
uniform float uRadius;
out vec3 vWorldPos;
void main() {
  vec2 xz = POS[gl_VertexID] * uRadius;
  vWorldPos = vec3(xz.x, -0.02, xz.y);
  gl_Position = uViewProj * vec4(vWorldPos, 1.0);
}
`;

const PLAIN_FRAG = `#version 300 es
precision highp float;
in vec3 vWorldPos;
out vec4 outColor;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunLin;
uniform vec3 uSkyAmb;
uniform vec3 uPlainAlbedo;
uniform vec3 uFogLin;
uniform float uSpan;
void main() {
  float halfS = uSpan * 0.494;
  if (abs(vWorldPos.x) < halfS && abs(vWorldPos.z) < halfS) discard;
  vec3 N = vec3(0.0, 1.0, 0.0);
  vec3 L = normalize(uSunDir);
  vec3 lit = uPlainAlbedo * (uSunLin * max(0.0, dot(N, L)) + uSkyAmb);
  // Zero close/mid-range fog — keep plain crisp when zooming in and out (soft clip only at far 10–12 km edge)
  float camDist = length(uCameraPos - vWorldPos);
  float edgeFade = smoothstep(9000.0, 12000.0, camDist);
  lit = mix(lit, uFogLin, edgeFade * 0.55);
  vec3 x = max(vec3(0.0), lit);
  vec3 mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  outColor = vec4(pow(max(vec3(1e-6), clamp(mapped, 0.0, 1.0)), vec3(1.0 / 2.2)), 1.0);
}
`;

/*------------------------------------------------------------------------------------------------------------------------------------------
  Vast 3D Mega-Dune Horizon (preset flag: vastDuneHorizon) — concentric displaced CHEBYSHEV-square annulus wrapping the playable tile
  from just outside its edge out to ~15 km. Long-wavelength barchanoid / seif / star-dune ridge interference ONLY (zero short-wavelength
  fake sand ripple normals or albedo noise). Palette-matched to TERRAIN_RENDER_FRAG (same sun/sky ambient, ACES-ish curve, fog horizon).
------------------------------------------------------------------------------------------------------------------------------------------*/
const DUNE_FIELD_GLSL = `
uniform float uSpan;
uniform float uAmp;
float horizonDuneHeight(vec2 p)
{
    float r = max(abs(p.x), abs(p.y));
    float inner = uSpan * 0.5;
    float rise = smoothstep(inner * 1.04, inner + 1080.0, r);
    float farFade = 1.0 - smoothstep(7000.0, 15000.0, r) * 0.60;
    float env = rise * farFade;
    if (env <= 0.001) return 0.0;
    // Primary monumental barchanoid ridge system (crest-normal ~2.6 km wavelength, phase-skewed slipface profile)
    vec2 ax = vec2(0.910, 0.415);
    // Secondary oblique set (~1.7 km) — giant star-dune interference
    vec2 bx = vec2(-0.512, 0.859);
    // Tertiary streamlined seif set (~3.9 km)
    vec2 cx = vec2(0.279, -0.960);
    float t1 = dot(p, ax) * 0.00241;
    float t2 = dot(p, bx) * 0.00370 + 2.17;
    float t3 = dot(p, cx) * 0.00161 + 5.63;
    // Phase-skewed raised sines → asymmetric windward/slipface crests (smooth everywhere, zero cusps)
    float w1 = pow(max(0.0, 0.5 + 0.5 * sin(t1 + 0.55 * sin(t1))), 2.05);
    float w2 = pow(max(0.0, 0.5 + 0.5 * sin(t2 + 0.45 * sin(t2))), 2.45);
    float w3 = pow(max(0.0, 0.5 + 0.5 * sin(t3 + 0.35 * sin(t3))), 1.65);
    // Longitudinal crest swell & pinch like a real erg chain
    float ang = atan(p.y, p.x);
    float swell = 0.80 + 0.26 * sin(ang * 3.0 + 1.7) * sin(r * 0.00050 + 0.9) + 0.10 * sin(ang * 7.0 + 0.4);
    float h = (w1 * 0.78 + w2 * 0.22 + w3 * 0.30) * swell * env;
    // Foothill pediment skirt easing out of the playable tile edge
    h += 0.10 * smoothstep(inner * 1.01, inner + 430.0, r) * (1.0 - smoothstep(inner + 430.0, inner + 1650.0, r));
    return h * uAmp;
}
`;

const HORIZON_DUNE_VERT = `#version 300 es
precision highp float;
` + DUNE_FIELD_GLSL + `
uniform mat4 uViewProj;
layout(location = 0) in vec3 aPos;
out vec3 vWorldPos;
void main() {
    float h = horizonDuneHeight(aPos.xz);
    vec3 wp = vec3(aPos.x, h, aPos.z);
    vWorldPos = wp;
    gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

const HORIZON_DUNE_FRAG = `#version 300 es
precision highp float;
` + DUNE_FIELD_GLSL + `
in vec3 vWorldPos;
out vec4 outColor;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunLin;
uniform vec3 uSkyAmb;
uniform vec3 uPlainAlbedo;
uniform vec3 uFogLin;
void main() {
    float halfS = uSpan * 0.494;
    if (abs(vWorldPos.x) < halfS && abs(vWorldPos.z) < halfS) discard;
    // Per-pixel finite-difference normals from the same analytic field (smooth, zero fake ripple detail)
    const float e = 18.0;
    float hC = horizonDuneHeight(vWorldPos.xz);
    float hX = horizonDuneHeight(vWorldPos.xz + vec2(e, 0.0));
    float hZ = horizonDuneHeight(vWorldPos.xz + vec2(0.0, e));
    vec3 N = normalize(vec3(hC - hX, e, hC - hZ));
    vec3 L = normalize(uSunDir);
    float ndl = dot(N, L);
    // Wrapped diffuse terminator for soft sand lee faces (matches Dune Rake look)
    float wrapTerm = clamp((ndl + 0.38) / 1.38, 0.0, 1.0);
    float sunTerm = max(ndl, 0.0) * 0.78 + wrapTerm * wrapTerm * 0.46;
    vec3 lit = uPlainAlbedo * (uSunLin * sunTerm + uSkyAmb);
    // Distance haze swallows the far erg into the fog horizon
    float camDist = length(uCameraPos - vWorldPos);
    float haze = smoothstep(1500.0, 12500.0, camDist);
    lit = mix(lit, uFogLin, haze * 0.94);
    vec3 x = max(vec3(0.0), lit);
    vec3 mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
    outColor = vec4(pow(max(vec3(1e-6), clamp(mapped, 0.0, 1.0)), vec3(1.0 / 2.2)), 1.0);
}
`;

const ROCK2_VERT = `#version 300 es
precision highp float;
precision highp sampler2D;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform mat3 uNormalMat;
uniform sampler2D uTerrainTex;
uniform sampler2D uInitTerrainTex;
uniform sampler2D uGuideTex;
uniform float uSpan;
uniform float uGridRes;
uniform vec2 uBoundsY;
uniform vec2 uWindDirXZ;
uniform vec2 uPendingErode;
uniform vec2 uSimStrength;
uniform float uStrataFreq;
uniform float uCoupled;
out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vColor;
out float vMaskLock;

vec4 sampleTexBilinear(sampler2D tex, vec2 uv) {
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
  vec4 wp = uModel * vec4(aPos, 1.0);
  vec3 wnRaw = uNormalMat * aNormal;
  vec3 wn = wnRaw / max(length(wnRaw), 1e-6);
  vec2 uv = wp.xz / max(uSpan, 1.0) + 0.5;
  vec4 gGuide = sampleTexBilinear(uGuideTex, uv);
  float lock = smoothstep(0.86, 0.94, gGuide.b);
  vMaskLock = lock;

  if (uCoupled > 0.5) {
    float actW = 1.0 - lock;
    float yNorm = clamp((aPos.y - uBoundsY.x) / max(0.05, uBoundsY.y - uBoundsY.x), 0.0, 1.0);
    // 1. Live GPU bedrock/terrain foot tracking: as terrain incises or aggrades underneath, lower anchored piers
    //    & overhang stems settle seamlessly with the evolving GPU heightfield (while suspended arch crowns hold!)
    vec4 tNow = sampleTexBilinear(uTerrainTex, uv);
    vec4 tInit = sampleTexBilinear(uInitTerrainTex, uv);
    float dh = (tNow.r + tNow.g + tNow.b) - (tInit.r + tInit.g + tInit.b);
    float footW = 1.0 - smoothstep(0.04, 0.46, yNorm);
    wp.y += clamp(dh, -18.0, 12.0) * footW * 0.72 * actW;

    // 2. Live continuous strata-guided wind & rain surface erosion recession for unbaked pending GPU steps
    //    (smoothly resets to 0 when the stateful background Rock2RealtimeSimulator 3D SDF mesh hot-swaps in!)
    float bedIdx = floor(wp.y * uStrataFreq * 0.14);
    float bedHash = fract(sin(bedIdx * 78.233 + 11.4) * 43758.5453);
    float softBed = mix(1.35, 0.35, bedHash);
    float windFace = 0.25 + 0.75 * max(0.0, dot(wn.xz, -uWindDirXZ));
    float sideW = clamp(1.0 - abs(wn.y), 0.0, 1.0);
    float rainFace = 0.20 + 0.80 * clamp(wn.y * 0.65 + sideW * 0.55, 0.0, 1.0);
    float wRec = uPendingErode.x * uSimStrength.x * windFace * softBed * (0.35 + 0.65 * sideW) * 0.14;
    float rRec = uPendingErode.y * uSimStrength.y * rainFace * softBed * 0.16;
    // Also subtly undercut right near live water/sediment surge zones
    float waterUndercut = smoothstep(0.15, 1.8, tNow.a) * (1.0 - smoothstep(-1.0, 6.0, wp.y - (tNow.r + tNow.g + tNow.b + tNow.a))) * 0.85 * sideW;
    float recess = clamp((wRec + rRec + waterUndercut) * actW, 0.0, 2.4);
    wp.xyz -= wn * recess;
  }

  vWorldPos = wp.xyz;
  vNormal = wn;
  vColor = aColor;
  gl_Position = uViewProj * wp;
}
`;

const ROCK2_FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vColor;
in float vMaskLock;
out vec4 outColor;
uniform sampler2D uTerrainTex;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunLin;
uniform vec3 uGroundAmb;
uniform vec3 uSkyAmb;
uniform vec3 uFogLin;
uniform vec3 uTint;
uniform float uTintAmt;
uniform vec3 uRockA;
uniform vec3 uRockB;
uniform vec3 uFineCol;
uniform float uMatchTerrain;
uniform vec2 uTotalErode;
uniform float uMaskOverlay;
uniform float uSpan;
uniform float uGridRes;
uniform float uStrataFreq;
uniform float uSnowAmt;

vec4 sampleTerrain(vec2 uv) {
  vec2 p = clamp(uv, vec2(0.0), vec2(1.0)) * (uGridRes - 1.0);
  ivec2 i0 = ivec2(floor(p));
  ivec2 i1 = min(i0 + 1, ivec2(uGridRes) - 1);
  vec2 f = fract(p);
  vec4 c00 = texelFetch(uTerrainTex, i0, 0);
  vec4 c10 = texelFetch(uTerrainTex, ivec2(i1.x, i0.y), 0);
  vec4 c01 = texelFetch(uTerrainTex, ivec2(i0.x, i1.y), 0);
  vec4 c11 = texelFetch(uTerrainTex, i1, 0);
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}

float sampleH(vec2 uv) {
  vec4 t = sampleTerrain(uv);
  return t.r + t.g + t.b;
}

float terrainShadow(vec3 wp, vec3 L) {
  float hl = length(L.xz);
  if (hl < 1e-4) return 1.0;
  vec2 dir = L.xz / hl;
  float sunSlope = L.y / hl;
  vec2 uv0 = wp.xz / max(uSpan, 1.0) + 0.5;
  float cell = uSpan / max(uGridRes, 1.0);
  float horizon = -1e5;
  float t = cell * 2.4;
  for (int i = 0; i < 16; i++) {
    vec2 suv = uv0 + dir * (t / uSpan);
    if (suv.x <= 0.0 || suv.x >= 1.0 || suv.y <= 0.0 || suv.y >= 1.0) break;
    float sh = sampleH(suv);
    horizon = max(horizon, (sh - (wp.y + 0.8)) / t);
    t = t * 1.28 + cell * 0.25;
    if (t > uSpan * 0.55) break;
  }
  float pen = clamp(0.10 + 0.22 * abs(sunSlope), 0.10, 0.30);
  return mix(0.24, 1.0, 1.0 - smoothstep(sunSlope - pen, sunSlope + pen, horizon));
}

void main() {
  vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 L = normalize(uSunDir);
  vec3 baseLin = pow(max(vColor, vec3(0.0)), vec3(2.2));
  if (uTintAmt > 0.001) {
    baseLin = mix(baseLin, pow(max(uTint, vec3(0.0)), vec3(2.2)), uTintAmt);
  }
  // Crisp flat horizontal sedimentary bedding bands (pure stepped color, zero bitmap noise)
  float bandIdx = floor(vWorldPos.y * uStrataFreq * 0.14);
  float bandHash = fract(sin(bandIdx * 78.233 + 11.4) * 43758.5453);
  float macroBand = fract(sin(floor(vWorldPos.y * 0.11 + 2.3) * 31.71) * 43758.5453);
  if (uMatchTerrain > 0.001) {
    // Match active terrain flat-lithology sandstone palette (rockA deep shadow strata -> rockB sunlit ledges)
    float litMix = clamp(mix(0.28, 0.88, bandHash * 0.65 + macroBand * 0.35) + clamp(N.y, -0.5, 0.5) * 0.22, 0.08, 0.96);
    vec3 palLin = mix(uRockA, uRockB, litMix);
    baseLin = mix(baseLin, palLin, uMatchTerrain);
  }
  float bandShade = mix(0.76, 1.18, bandHash);
  baseLin *= mix(1.0, bandShade, clamp(1.0 - abs(N.y), 0.0, 1.0) * 0.52);

  if (uSnowAmt > 0.01) {
    float snowMask = smoothstep(0.62, 0.84, N.y) * clamp(uSnowAmt, 0.0, 1.0) * smoothstep(28.0, 95.0, vWorldPos.y);
    baseLin = mix(baseLin, vec3(0.86, 0.90, 0.96), snowMask * 0.90);
  }

  // Live terrain fluid & sediment co-simulation shading (wet waterline + deposited wind-blown sand dust!)
  vec4 tHere = sampleTerrain(vWorldPos.xz / max(uSpan, 1.0) + 0.5);
  float gH = tHere.r + tHere.g + tHere.b;
  float waterD = tHere.a;
  float waterSurf = gH + waterD;
  float wetBand = smoothstep(0.04, 0.28, waterD) * (1.0 - smoothstep(waterSurf + 0.2, waterSurf + 4.8, vWorldPos.y));
  float dustAmt = clamp((uTotalErode.x * 0.014 + tHere.b * 0.12) * smoothstep(0.58, 0.88, N.y), 0.0, 0.52) * (1.0 - wetBand);
  float footSed = smoothstep(0.15, 2.2, tHere.g + tHere.b) * (1.0 - smoothstep(0.0, 5.5, abs(vWorldPos.y - gH))) * 0.42;
  baseLin = mix(baseLin, uFineCol, clamp(dustAmt + footSed * 0.65, 0.0, 0.60));
  baseLin *= mix(1.0, 0.44, wetBand);

  float sh = terrainShadow(vWorldPos, L);
  float ndl = max(0.0, dot(N, L));
  // Rich downward-facing overhang/arch cavern bounce darkening + soft ground-contact crevice AO
  float underMask = 1.0 - smoothstep(-0.78, 0.10, N.y);
  float underAo = mix(1.0, 0.70, underMask);
  float footAo = mix(0.74, 1.0, smoothstep(-1.5, 9.5, abs(vWorldPos.y - gH)));
  vec3 canyonBounce = mix(vec3(1.16, 0.88, 0.72), vec3(0.76, 1.08, 1.12), (1.0 - smoothstep(10.0, 64.0, vWorldPos.y)) * underMask * 0.46);
  vec3 amb = mix(uGroundAmb * canyonBounce, uSkyAmb, 0.5 + 0.5 * N.y) * underAo * footAo;
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 H = normalize(L + V);
  float wetSpec = pow(max(0.0, dot(N, H)), 48.0) * wetBand * 0.42 * sh;
  vec3 lit = baseLin * (uSunLin * ndl * sh + amb) + uSunLin * wetSpec;
  if (uMaskOverlay > 0.5 && vMaskLock > 0.02) {
    lit = mix(lit, vec3(0.18, 0.52, 0.96), vMaskLock * 0.34);
  }

  // Zero distance fog — keep rock meshes crisp when zooming in and out
  vec3 x = max(vec3(0.0), lit);
  vec3 mapped = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  outColor = vec4(pow(max(vec3(1e-6), clamp(mapped, 0.0, 1.0)), vec3(1.0 / 2.2)), 1.0);
}
`;

/*==========================================================================================================================================
                                                MINIMAL COLUMN-MAJOR MAT4 / GL HELPERS
==========================================================================================================================================*/
function compileProg(gl, vsSrc, fsSrc, label)
{
    const compile = (type, src) =>
    {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
        {
            const info = gl.getShaderInfoLog(sh);
            gl.deleteShader(sh);
            throw new Error(`${label} shader compile error: ${info}`);
        }
        return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    {
        throw new Error(`${label} program link error: ${gl.getProgramInfoLog(prog)}`);
    }
    return prog;
}

function mat4Perspective(fovRad, aspect, near, far)
{
    const f = 1 / Math.tan(fovRad * 0.5);
    const nf = 1 / (near - far);
    return new Float32Array([
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (far + near) * nf, -1,
        0, 0, 2 * far * near * nf, 0
    ]);
}

function mat4LookAt(eye, target)
{
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    const zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl; zy /= zl; zz /= zl;
    let xx = zz, xy = 0, xz = -zx;
    let xl = Math.hypot(xx, xz);
    if (xl < 1e-5) { xx = 1; xz = 0; xl = 1; }
    xx /= xl; xz /= xl;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
        xx, yx, zx, 0,
        xy, yy, zy, 0,
        xz, yz, zz, 0,
        -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
        -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
        -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
        1
    ]);
}

function mat4Mul(a, b)
{
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++)
    {
        const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
        out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
        out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
        out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
        out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
}

function mat4Invert(m)
{
    const out = new Float32Array(16);
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
    const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
    const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (Math.abs(det) < 1e-10) return out;
    det = 1 / det;
    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
}

function mat4TRS(tx, ty, tz, yawRad, sx, sy = sx, sz = sx)
{
    const c = Math.cos(yawRad), s = Math.sin(yawRad);
    return new Float32Array([
        c * sx, 0, -s * sx, 0,
        0, sy, 0, 0,
        s * sz, 0, c * sz, 0,
        tx, ty, tz, 1
    ]);
}

function mat3RotY(yawRad, sx = 1, sy = 1, sz = 1)
{
    // Exact inverse-transpose normal matrix for R_y(yaw) * diag(sx, sy, sz)
    const c = Math.cos(yawRad), s = Math.sin(yawRad);
    const ix = 1 / Math.max(1e-4, Math.abs(sx));
    const iy = 1 / Math.max(1e-4, Math.abs(sy));
    const iz = 1 / Math.max(1e-4, Math.abs(sz));
    return new Float32Array([
        c * ix, 0, -s * ix,
        0, iy, 0,
        s * iz, 0, c * iz
    ]);
}

function hash01(ix, iz, seed)
{
    let h = Math.imul(ix ^ seed, 374761393) + Math.imul(iz, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function distToPolyline2D(px, pz, poly)
{
    let bestD2 = Infinity;
    let bestSeg = 0;
    let bestT = 0;
    for (let i = 0; i < poly.length - 1; i++)
    {
        const ax = poly[i][0], az = poly[i][1];
        const bx = poly[i + 1][0], bz = poly[i + 1][1];
        const dx = bx - ax, dz = bz - az;
        const l2 = dx * dx + dz * dz || 1;
        const t = Clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
        const cx = ax + dx * t - px, cz = az + dz * t - pz;
        const d2 = cx * cx + cz * cz;
        if (d2 < bestD2) { bestD2 = d2; bestSeg = i; bestT = t; }
    }
    return { dist: Math.sqrt(bestD2), seg: bestSeg, t: bestT, along: (bestSeg + bestT) / Math.max(1, poly.length - 1) };
}

/*==========================================================================================================================================
                                                ROCK 2.0 ASYNC WEB WORKER POOL
==========================================================================================================================================*/
class Rock2BakePool
{
    constructor(count = 4)
    {
        this.workers = [];
        this.idle = [];
        this.queue = [];
        this.pending = new Map();
        this.nextJobId = 1;
        this.useWorkers = typeof Worker !== 'undefined';
        if (this.useWorkers)
        {
            const url = new URL('./DesertRock2Worker.js?v=20261218q', import.meta.url);
            for (let i = 0; i < count; i++)
            {
                try
                {
                    const w = new Worker(url, { type: 'module' });
                    w.onmessage = (ev) => this._onMsg(w, ev.data);
                    w.onerror = () => this._onWorkerErr(w);
                    this.workers.push(w);
                    this.idle.push(w);
                }
                catch
                {
                    this.useWorkers = false;
                    break;
                }
            }
        }
    }

    _onMsg(worker, msg)
    {
        const job = this.pending.get(msg.jobId);
        this.pending.delete(msg.jobId);
        if (worker && this.workers.includes(worker)) this.idle.push(worker);
        if (job)
        {
            if (msg.ok) job.resolve(msg.result);
            else job.reject(new Error(msg.error || 'Rock 2.0 worker failed'));
        }
        this._pump();
    }

    _onWorkerErr(worker)
    {
        const idx = this.workers.indexOf(worker);
        if (idx >= 0) this.workers.splice(idx, 1);
        const ii = this.idle.indexOf(worker);
        if (ii >= 0) this.idle.splice(ii, 1);
        for (const [id, job] of this.pending.entries())
        {
            if (job.worker === worker)
            {
                this.pending.delete(id);
                job.reject(new Error('Rock 2.0 worker crashed'));
            }
        }
        if (this.workers.length === 0) this.useWorkers = false;
        this._pump();
    }

    isBusy()
    {
        return this.pending.size > 0 || this.queue.length > 0;
    }

    _pickWorker(affinityKey)
    {
        if (affinityKey && this.workers.length > 1)
        {
            let h = 2166136261;
            for (let i = 0; i < affinityKey.length; i++) h = Math.imul(h ^ affinityKey.charCodeAt(i), 16777619);
            const preferred = this.workers[(h >>> 0) % this.workers.length];
            const pi = this.idle.indexOf(preferred);
            if (pi >= 0) { this.idle.splice(pi, 1); return preferred; }
        }
        return this.idle.pop();
    }

    bake(req)
    {
        return new Promise((resolve, reject) =>
        {
            this.queue.push({ req, resolve, reject });
            this._pump();
        });
    }

    _pump()
    {
        while (this.queue.length > 0 && this.useWorkers && this.idle.length > 0)
        {
            const item = this.queue.shift();
            const worker = this._pickWorker(item.req?.affinityKey);
            const jobId = this.nextJobId++;
            this.pending.set(jobId, { ...item, worker });
            worker.postMessage({ ...item.req, jobId });
        }
        if (!this.useWorkers && this.queue.length > 0)
        {
            const item = this.queue.shift();
            import('./DesertRock2Worker.js?v=20261218q')
                .then(mod => item.resolve(mod.bakeDesertRock2Sync(item.req)))
                .catch(item.reject)
                .finally(() => this._pump());
        }
    }

    clearQueue()
    {
        while (this.queue.length > 0)
        {
            const item = this.queue.shift();
            item.reject(new Error('cancelled'));
        }
    }
}

/*==========================================================================================================================================
                                                MAIN VIEWER APPLICATION
==========================================================================================================================================*/
export class DesertCanyonViewerApp
{
    constructor(canvas)
    {
        this.canvas = canvas;
        this.gl = canvas.getContext('webgl2', {
            antialias: true,
            alpha: false,
            depth: true,
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false
        });
        if (!this.gl) throw new Error('WebGL2 is required for the Desert Canyons Viewer.');
        if (!this.gl.getExtension('EXT_color_buffer_float'))
        {
            throw new Error('EXT_color_buffer_float is required for GpuErosionEngine5079.');
        }

        // Detect hardware GPU vs software rasterizer so users can confirm real GPU execution
        const dbgInfo = this.gl.getExtension('WEBGL_debug_renderer_info');
        const rawRenderer = dbgInfo ? String(this.gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) || '') : String(this.gl.getParameter(this.gl.RENDERER) || '');
        const isLikelySoftware = /swiftshader|llvmpipe|software|softpipe|microsoft basic render/i.test(rawRenderer);
        const cleanRenderer = rawRenderer.replace(/^ANGLE \((?:[^,]+,\s*)?([^,)]+).*$/, '$1').trim().slice(0, 42);
        this.gpuLabel = isLikelySoftware
            ? `Software GL (${cleanRenderer || 'CPU fallback — slow'})`
            : `WebGL2 GPU · ${cleanRenderer || 'Hardware'}`;

        const urlParams = new URLSearchParams(window.location.search);
        this.maxTexSize = Math.max(512, this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) || 4096);
        this.resOptions = TERRAIN_RESOLUTION_OPTIONS.filter(r => r <= this.maxTexSize);
        if (this.resOptions.length === 0) this.resOptions = [256, 512];
        const reqRes = Number(urlParams.get('res'));
        // Multi-landscape grid mode: default to '1x1' (keeps #11 and #12 separated on their own for fast iteration;
        // use ?grid=2x1 or ?grid=2x2 or the Landscape Grid buttons to combine tiles into one unified GPU terrain).
        const reqGrid = urlParams.get('grid');
        this.gridMode = (reqGrid && GRID_MODES[reqGrid]) ? reqGrid : '1x1';
        this.gridSlots = [...DEFAULT_GRID_SLOTS];
        this.tileLocks = [false, false, false, false];
        this.gridLayout = getGridLayout(this.gridMode);
        this.worldSpan = this.gridLayout.worldSpan;

        // Default to 1024x1024 on hardware GPUs; 512 on software GL
        const defaultRes = (!isLikelySoftware && this.resOptions.includes(1024))
            ? 1024
            : (this.resOptions.includes(512) ? 512 : this.resOptions[0]);
        this.gridRes = this.resOptions.includes(reqRes) ? reqRes : defaultRes;
        this.gpu = new GpuErosionEngine5079(this.gl, null, {
            gridSize: this.gridRes,
            worldSpan: this.worldSpan
        });
        this.gridRes = this.gpu.gridRes;
        this._configureParticleBudget(this.gridRes);
        this.gpu.params.climateEnabled = false;
        this.gpu.params.seasonalClimateMode = 'off';
        this.gpu.params.showParticles = false;
        this.gpu.params.showWater = true;
        this.gpu.params.showOutcrops = false;
        this.initBed = null;
        this._readRawBuf = null;
        this._readVelBuf = null;
        this._lastStatusUiMs = 0;
        this._preReliefBed = null;
        this._preReliefCoarse = null;
        this._preReliefFine = null;
        this._preReliefWater = null;
        this._baseGuideBytes = null;
        this.userMaskBytes = null;
        this._overhangBoost = null;
        this.reliefConfig = createDefaultReliefConfig('havasu-gorge');
        this.showMaskOverlay = false;
        this.activeTileAnchors = [];
        this.tileRockSim = Array.from({ length: 4 }, () => ({ bakedW: 8, bakedR: 4, liveW: 8, liveR: 4, erodedM3: new Map() }));
        this.pendingTalusDeposits = [];
        this.initTerrainTex = this._createRgba32fTexture(4);

        this.progSky = compileProg(this.gl, SKY_VERT, SKY_FRAG, 'DesertSky');
        this.progPlain = compileProg(this.gl, PLAIN_VERT, PLAIN_FRAG, 'DesertPlain');
        this.progHorizon = compileProg(this.gl, HORIZON_DUNE_VERT, HORIZON_DUNE_FRAG, 'DesertHorizonDunes');
        this.horizonMesh = this._createHorizonDuneMesh();
        this.progRock2 = compileProg(this.gl, ROCK2_VERT, ROCK2_FRAG, 'DesertRock2');
        this.emptyVao = this.gl.createVertexArray();
        this.roadTex = this._createRgba8Texture(this.gridRes);
        this.guideTex = this._createRgba8Texture(this.gridRes);
        this.vecDispTex = this._createRgba32fTexture(4);
        this.gpu.erosionGuideTex = this.guideTex;
        this.windVisuals = new WindErosionVisuals(this.gl, this.worldSpan);
        this.unifiedSdf = new UnifiedSdfGorge(this.gl, this.emptyVao);
        this.oasisFoliage = new OasisFoliageSystem(this.gl);
        const reqSdfQ = urlParams.get('sdf');
        this.unifiedSdfQuality = (reqSdfQ && UNIFIED_SDF_QUALITIES[reqSdfQ]) ? reqSdfQ : (isLikelySoftware ? 'fast' : 'hq');
        this.unifiedSdf.setQuality(this.unifiedSdfQuality);
        this.unifiedSdfTile = null;
        this._unifiedSdfErodeAccum = { w: 0, r: 0, t: 0, h: 0 };

        // Default to Preset #11 (S-Bend Cathedral Canyon — unified Rock 2.0 bedrock)
        const defIdx = Math.max(0, DESERT_CANYON_PRESETS.findIndex(p => p.index === 11 || p.id === 's-bend-cathedral-canyon'));
        this._defaultMapIndex = defIdx;
        // 3D canyon wall push/pull displacement & interactive sculpt brush state
        this.overhangParams = getPresetOverhangDefaults(DESERT_CANYON_PRESETS[defIdx].id);
        this.overhangField = null;
        this.overhangSculpt = null;
        this.vecDispRgba = null;
        this.vecDispRes = 0;
        this.hasManualSculpt = false;
        this._overhangDirty = false;
        this._lastOverhangRebuildMs = 0;
        this.roadBytes = null;
        this.brushMode = 'orbit'; // 'orbit' | 'push' | 'pull' | 'smooth'
        this.brushRadius = 34;
        this.brushStrength = 1.0;
        this.brushHover = null;   // { x, y, z, nx, nz }
        this._lastInvViewProj = null;
        this._lastEye = [0, 140, 360];

        const workerCount = Math.min(4, Math.max(2, (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency - 1 : 4));
        this.rockPool = new Rock2BakePool(workerCount);
        this.rockMeshCache = new Map();
        this.activeRockInstances = [];
        this.activeRoadPolys = [];
        this.activeAnchors = {};
        this.channels = null; // { res, bed, coarse, fine, water, cut, flow, slope, curv, minH, maxH, erodedReady }

        this.mapIndex = defIdx;
        this.seed = DESERT_CANYON_PRESETS[defIdx].defaultSeed;
        this.lightingKey = DESERT_CANYON_PRESETS[defIdx].defaultLighting;
        this.cameraPreset = 'hero';
        this.viewMode = 0; // 0 Shaded, 1 Erosion/Sediment, 3 Water Flow, 6 2.5D Hydro, 7 Spline Mask, 2 Hardness, 8 AO
        this.weatheringMode = 'basic'; // 'plain' | 'basic' | 'full'
        // Real Rock2RealtimeSimulator sparse-SDF wind & rain erosion ON BY DEFAULT!
        this.rockErosionEnabled = true;
        this.showWater = true;
        this.showSnow = true;
        this.showRocks = true;
        this.sandPaletteId = 'sahara-gold';
        this.sandCustomHex = '#e4b062';
        this.sandPaletteOverride = false;
        this.oasisType = 'braided-channel';
        this.oasisCount = 1;
        this.duneStyle = 'transverse-erg';
        this.oasisScale = 1.0;
        this.showPalms = true;
        this.showReeds = true;
        this.showBoulders = true;
        this._oasisMeta = null;
        this.showCalvedRocks = false; // Off by default: prevents stale/unmatched rigid boulders
        this.showGrass = true;
        this.showParticles = false;
        this.showWindStreamlines = false;
        this.showWindChips = false;
        this._windVisualsDirty = false;
        this._lastWindRebuildMs = 0;
        this.snowAmount = 0.0;

        this.loadToken = 0;
        this.phaseQueue = [];
        this.totalPlanSteps = 0;
        this.donePlanSteps = 0;
        this.activePhaseLabel = 'Idle';
        this.livePlaying = false;
        this.phasePaused = false;
        this.liveAgents = {
            hydraulic: false,
            wind: true,
            water: false,
            thermal: false,
            snow: false,
            chemical: false,
        };
        this.baseSimParams = null;
        this.rocksPending = 0;
        this.rocksTotal = 0;
        this.embeddedRockCount = 0;
        this.lastStepReadback = 0;

        // Mutually exclusive camera systems: 'orbit' (LMB rotate around target, RMB/MMB/Shift pan, wheel zoom; WASD/QE off)
        // OR 'fly' (Unreal-style eye-centered freelook + 3D WASD/QE + Shift boost + wheel speed/dolly; NO orbit pivot!).
        this.cameraMode = 'orbit';
        this.target = [0, 32, -85];
        this.goalTarget = [0, 32, -85];
        this.yaw = 0.0;
        this.goalYaw = 0.0;
        this.pitch = 0.08;
        this.goalPitch = 0.08;
        this.dist = 370;
        this.goalDist = 370;
        this.flyPos = [0, 140, 360];
        this.goalFlyPos = [0, 140, 360];
        this.flyYaw = 0.0;
        this.goalFlyYaw = 0.0;
        this.flyPitch = -0.08;
        this.goalFlyPitch = -0.08;
        this.flySpeed = 160;
        this.rmbDown = false;
        this.keys = new Set();
        this.dragging = null;
        this.lastPtr = [0, 0];

        this.startTime = performance.now();
        this.lastFrame = this.startTime;

        this._bindUi();
        this._bindInput();
        this._resize();
        window.addEventListener('resize', () => this._resize());

        const params = new URLSearchParams(window.location.search);
        const reqMap = params.get('map');
        const reqSeed = Number(params.get('seed'));
        let initIdx = defIdx;
        if (reqMap)
        {
            const byId = DESERT_CANYON_PRESETS.findIndex(p => p.id === reqMap || String(p.index) === reqMap);
            if (byId >= 0) initIdx = byId;
        }
        const gpuBadge = document.getElementById('dc-gpu-badge');
        if (gpuBadge) gpuBadge.textContent = `${this.gpuLabel} · ${this.gpu.params.particleCount.toLocaleString()} particles`;
        const initSeed = Number.isFinite(reqSeed) && reqSeed > 0 ? Math.floor(reqSeed) : DESERT_CANYON_PRESETS[initIdx].defaultSeed;
        this.loadMap(initIdx, initSeed, true);

        const tick = (now) =>
        {
            this._frame(now);
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }

    _createRgba8Texture(res)
    {
        const gl = this.gl;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, res, res, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(res * res * 4));
        gl.bindTexture(gl.TEXTURE_2D, null);
        return tex;
    }

    _createRgba32fTexture(res)
    {
        const gl = this.gl;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, res, res, 0, gl.RGBA, gl.FLOAT, new Float32Array(res * res * 4));
        gl.bindTexture(gl.TEXTURE_2D, null);
        return tex;
    }

    _configureParticleBudget(res)
    {
        if (!this.gpu?.params) return;
        // Because WORLD_SPAN_M is 1000 m (4x Studio v2's 500 m reference area), autoScaleParticleDensity
        // would silently spawn 106,496 particles/step (4x slower). Keep a crisp, responsive budget.
        const isSoft = Boolean(this.gpu._isSoftwareGl);
        const pc = isSoft
            ? 16384
            : (res >= 2048 ? 49152 : res >= 1024 ? 40960 : res >= 768 ? 32768 : 26624);
        this.gpu.params.autoScaleParticleDensity = false;
        this.gpu.params.particleCount = pc;
    }

    _applyResolution(newRes)
    {
        const r = this.resOptions.includes(newRes) ? newRes : this.gridRes;
        if (r === this.gridRes) { this._syncResolutionUi(this.gridRes); return; }
        const errBox = document.getElementById('dc-error');
        if (errBox) errBox.hidden = true;
        try
        {
            this.gpu.setResolution(r);
            this.gridRes = this.gpu.gridRes;
            this._configureParticleBudget(this.gridRes);
            const gpuBadge = document.getElementById('dc-gpu-badge');
            if (gpuBadge) gpuBadge.textContent = `${this.gpuLabel} · ${this.gpu.params.particleCount.toLocaleString()} particles`;
            this.gl.deleteTexture(this.roadTex);
            this.gl.deleteTexture(this.guideTex);
            this.roadTex = this._createRgba8Texture(this.gridRes);
            this.guideTex = this._createRgba8Texture(this.gridRes);
            this.gpu.erosionGuideTex = this.guideTex;
            const savedOh = { ...this.overhangParams };
            this.loadMap(this.mapIndex, this.seed, false);
            this.overhangParams = savedOh;
            this._rebuildOverhangField(true);
            this._syncControlsUi();
        }
        catch (err)
        {
            this.gridRes = this.gpu.gridRes;
            this._syncResolutionUi(this.gridRes);
            if (errBox)
            {
                errBox.hidden = false;
                errBox.textContent = `Could not allocate ${r}×${r} GPU buffers (${err?.message || err}). Staying at ${this.gridRes}×${this.gridRes}.`;
            }
        }
    }

    _rebuildOverhangField(resetSculpt = false)
    {
        if (!this.channels) return;
        const preset = DESERT_CANYON_PRESETS[this.mapIndex];
        const p = this.gpu.params;
        const maxRes = 512;
        const field = buildOverhangField(this.channels, this.overhangParams, {
            worldSpan: this.worldSpan,
            maxRes,
            falloffInner: this.gridMode === '1x1' ? preset.falloff.inner : 0.80,
            falloffOuter: this.gridMode === '1x1' ? preset.falloff.outer : 0.96,
            seed: this.seed,
            roadBytes: this.roadBytes && this.roadBytes.length === this.channels.res * this.channels.res * 4 ? this.roadBytes : null,
            overhangBoost: this._overhangBoost,
            strataEnabled: Boolean(p.strataColumnEnabled),
            strataBeds: p.strataBeds,
            strataBaseM: p.strataColumnBaseM,
            strataDip: p.strataDip ?? 5.5,
            strataStrike: p.strataStrike ?? 22.0,
            strataScale: p.relief ?? 185,
            windAzimuth: p.windAzimuth ?? 28,
            windCutWeight: this.overhangParams.enabled ? 1.0 : 0.0,
        });
        this.overhangField = field;
        const R = field.res;
        if (resetSculpt || !this.overhangSculpt || this.overhangSculpt.length !== R * R * 3)
        {
            this.overhangSculpt = new Float32Array(R * R * 3);
            this.hasManualSculpt = false;
        }
        if (!this.vecDispRgba || this.vecDispRes !== R)
        {
            this.vecDispRgba = new Float32Array(R * R * 4);
            this.vecDispRes = R;
            this.gl.deleteTexture(this.vecDispTex);
            this.vecDispTex = this._createRgba32fTexture(R);
        }
        combineOverhangFields(this.vecDispRgba, field.procDisp, this.overhangSculpt, this.overhangParams.enabled);
        this._uploadOverhangTex(null);
        this._overhangDirty = false;
        this._lastOverhangRebuildMs = performance.now();

        const stEl = document.getElementById('dc-oh-stats');
        if (stEl)
        {
            if (this.overhangParams.enabled)
            {
                const st = field.stats;
                stEl.textContent = `Out +${st.maxOutM.toFixed(1)} m · In −${st.maxInM.toFixed(1)} m · ${R}×${R} field${this.hasManualSculpt ? ' · sculpted' : ''}`;
            }
            else
            {
                stEl.textContent = this.hasManualSculpt ? `Manual sculpt only (${R}×${R} field)` : 'Procedural overhangs off · flat heightmap walls';
            }
        }
    }

    _uploadOverhangTex(dirty)
    {
        if (!this.vecDispTex || !this.vecDispRgba || this.vecDispRes <= 0) return;
        const gl = this.gl;
        const R = this.vecDispRes;
        gl.bindTexture(gl.TEXTURE_2D, this.vecDispTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        if (!dirty)
        {
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, R, R, gl.RGBA, gl.FLOAT, this.vecDispRgba);
        }
        else
        {
            const w = dirty.x1 - dirty.x0 + 1;
            const h = dirty.z1 - dirty.z0 + 1;
            const sub = new Float32Array(w * h * 4);
            for (let z = 0; z < h; z++)
            {
                const srcOff = ((dirty.z0 + z) * R + dirty.x0) * 4;
                sub.set(this.vecDispRgba.subarray(srcOff, srcOff + w * 4), z * w * 4);
            }
            gl.texSubImage2D(gl.TEXTURE_2D, 0, dirty.x0, dirty.z0, w, h, gl.RGBA, gl.FLOAT, sub);
        }
        gl.bindTexture(gl.TEXTURE_2D, null);
    }

    _raycastTerrain(clientX, clientY)
    {
        if (!this.channels || !this._lastInvViewProj) return null;
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ny = 1 - ((clientY - rect.top) / rect.height) * 2;
        const m = this._lastInvViewProj;
        const unproj = (zNdc) =>
        {
            const x = m[0] * nx + m[4] * ny + m[8] * zNdc + m[12];
            const y = m[1] * nx + m[5] * ny + m[9] * zNdc + m[13];
            const z = m[2] * nx + m[6] * ny + m[10] * zNdc + m[14];
            const w = m[3] * nx + m[7] * ny + m[11] * zNdc + m[15] || 1e-6;
            return [x / w, y / w, z / w];
        };
        const pNear = unproj(-1);
        const pFar = unproj(1);
        let dx = pFar[0] - pNear[0], dy = pFar[1] - pNear[1], dz = pFar[2] - pNear[2];
        const dl = Math.hypot(dx, dy, dz) || 1;
        dx /= dl; dy /= dl; dz /= dl;

        const half = this.worldSpan * 0.5;
        const useVd = Boolean(this.vecDispRgba && this.vecDispRes > 1 && (this.overhangParams.enabled || this.hasManualSculpt));
        const surfaceYAt = (wx, wz) =>
        {
            const base = this.sampleChannels(wx, wz).h;
            if (!useVd) return base;
            // Fixed-point 1-step inverse shift so ray-picking catches protruding overhangs & recessed alcoves accurately
            sampleVecDispBilinear(this.vecDispRgba, this.vecDispRes, this.worldSpan, wx, wz, _tmpDispPick);
            const s2 = this.sampleChannels(wx - _tmpDispPick[0], wz - _tmpDispPick[2]).h;
            return s2 + _tmpDispPick[1];
        };

        let prevT = 2.0;
        let prevDiff = 1e6;
        const maxT = 4600;
        let step = 4.0;
        for (let t = 4.0; t <= maxT; t += step)
        {
            const wx = pNear[0] + dx * t;
            const wy = pNear[1] + dy * t;
            const wz = pNear[2] + dz * t;
            if (Math.abs(wx) <= half && Math.abs(wz) <= half)
            {
                const sy = surfaceYAt(wx, wz);
                const diff = wy - sy;
                if (diff <= 0 && prevDiff > 0)
                {
                    let lo = prevT, hi = t;
                    for (let k = 0; k < 6; k++)
                    {
                        const mid = 0.5 * (lo + hi);
                        const mx = pNear[0] + dx * mid, my = pNear[1] + dy * mid, mz = pNear[2] + dz * mid;
                        if (my - surfaceYAt(mx, mz) <= 0) hi = mid; else lo = mid;
                    }
                    const ht = 0.5 * (lo + hi);
                    const hx = pNear[0] + dx * ht, hy = pNear[1] + dy * ht, hz = pNear[2] + dz * ht;
                    // Fallback horizontal normal points toward camera if picking a flatter edge
                    const cx = this._lastEye[0] - hx, cz = this._lastEye[2] - hz;
                    const cl = Math.hypot(cx, cz) || 1;
                    return { x: hx, y: hy, z: hz, nx: cx / cl, nz: cz / cl };
                }
                prevDiff = diff;
            }
            prevT = t;
            step = t < 260 ? 3.5 : t < 700 ? 6.0 : 12.0;
        }
        return null;
    }

    _strokeOverhangBrush(hit)
    {
        if (!hit) return;
        if (this.brushMode === 'mask-lock' || this.brushMode === 'mask-unlock')
        {
            this._strokeMaskBrush(hit, this.brushMode === 'mask-lock');
            return;
        }
        if (!this.overhangField || !this.overhangSculpt) return;
        const res = applyOverhangBrush(this.overhangSculpt, this.overhangField, this.worldSpan, {
            mode: this.brushMode,
            x: hit.x,
            y: hit.y,
            z: hit.z,
            radius: this.brushRadius,
            strength: this.brushStrength,
            fallbackNx: hit.nx,
            fallbackNz: hit.nz,
        });
        if (!res.modified) return;
        this.hasManualSculpt = true;
        combineOverhangFields(
            this.vecDispRgba,
            this.overhangField.procDisp,
            this.overhangSculpt,
            this.overhangParams.enabled,
            res.x0, res.z0, res.x1, res.z1, this.vecDispRes
        );
        this._uploadOverhangTex(res);
    }

    _resize()
    {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
        const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
        if (this.canvas.width !== w || this.canvas.height !== h)
        {
            this.canvas.width = w;
            this.canvas.height = h;
        }
    }

    _sunDir()
    {
        const lt = LIGHTING_PRESETS[this.lightingKey] || LIGHTING_PRESETS.golden;
        const az = lt.az * DEG2RAD, el = lt.el * DEG2RAD;
        return new Float32Array([
            Math.cos(el) * Math.sin(az),
            Math.sin(el),
            Math.cos(el) * Math.cos(az)
        ]);
    }

    _organicFalloff(wx, wz, seed, foCfg, span = this.worldSpan)
    {
        const half = span * 0.5;
        const rRad = Math.hypot(wx, wz) / half;
        // In multi-landscape grids use a soft rounded-square falloff so all 4 quadrant corners keep full terrain
        const r = this.gridMode !== '1x1'
            ? Mix(rRad, Math.max(Math.abs(wx), Math.abs(wz)) / half, 0.72)
            : rRad;
        const warpMask = 1.0 - Smoothstep(0.82, 0.96, r);
        const warp = (Fbm2D(wx * 0.0028 + seed * 0.13, wz * 0.0028 - seed * 0.09, 3, 0.5, 2.0, seed) - 0.5) * 2.0 * (foCfg?.warp ?? 0.08) * warpMask;
        return 1.0 - Smoothstep(foCfg?.inner ?? 0.58, foCfg?.outer ?? 0.96, r + warp);
    }

    _readGpuChannelsToCpu(includeAux = false)
    {
        const gl = this.gl;
        const R = this.gpu.gridRes;
        const n = R * R;
        if (!this._readRawBuf || this._readRawBuf.length !== n * 4)
        {
            this._readRawBuf = new Float32Array(n * 4);
        }
        const raw = this._readRawBuf;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.gpu.fboTerrainSingle[this.gpu.terrainIdx]);
        gl.readBuffer(gl.COLOR_ATTACHMENT0);
        gl.readPixels(0, 0, R, R, gl.RGBA, gl.FLOAT, raw);

        // Reuse cached CPU initBed instead of stalling the GPU with a second readPixels of fboInitialTerrain
        const initBed = (this.initBed && this.initBed.length === n) ? this.initBed : null;
        let rawVel = null;
        const preset = DESERT_CANYON_PRESETS[this.mapIndex];
        const needVel = Boolean(includeAux && (this.showWindStreamlines || this.showWindChips || (preset?.rockSpecs?.length > 0)));
        if (needVel && this.gpu.fboTerrainIntegrate?.[this.gpu.terrainIdx])
        {
            if (!this._readVelBuf || this._readVelBuf.length !== n * 4)
            {
                this._readVelBuf = new Float32Array(n * 4);
            }
            rawVel = this._readVelBuf;
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.gpu.fboTerrainIntegrate[this.gpu.terrainIdx]);
            gl.readBuffer(gl.COLOR_ATTACHMENT1);
            gl.readPixels(0, 0, R, R, gl.RGBA, gl.FLOAT, rawVel);
            gl.readBuffer(gl.COLOR_ATTACHMENT0);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        const prev = (this.channels && this.channels.res === R) ? this.channels : null;
        const bed = prev ? prev.bed : new Float32Array(n);
        const coarse = prev ? prev.coarse : new Float32Array(n);
        const fine = prev ? prev.fine : new Float32Array(n);
        const water = prev ? prev.water : new Float32Array(n);
        const cut = prev ? prev.cut : new Float32Array(n);
        const flow = prev ? prev.flow : new Float32Array(n);
        let minH = Infinity, maxH = -Infinity;
        for (let i = 0; i < n; i++)
        {
            const b = Math.max(0, raw[i * 4]);
            const c = Math.max(0, raw[i * 4 + 1]);
            const f = Math.max(0, raw[i * 4 + 2]);
            const w = Math.max(0, raw[i * 4 + 3]);
            bed[i] = b; coarse[i] = c; fine[i] = f; water[i] = w;
            const h = b + c + f;
            if (h < minH) minH = h;
            if (h > maxH) maxH = h;
            cut[i] = initBed ? Math.max(0, initBed[i] - b) : 0;
            flow[i] = rawVel ? Math.max(0, rawVel[i * 4 + 2] + rawVel[i * 4 + 3] * 0.5) : 0;
        }
        return {
            res: R, bed, coarse, fine, water, cut, flow,
            minH: Number.isFinite(minH) ? minH : 0,
            maxH: Math.max((Number.isFinite(minH) ? minH : 0) + 1, Number.isFinite(maxH) ? maxH : 1),
            erodedReady: includeAux
        };
    }

    _getActivePalette(preset)
    {
        if (!preset) return null;
        if (preset.id === 'sand-dunes-oasis')
        {
            return resolveSandPalette(this.sandPaletteId || preset.defaultSandPalette || 'sahara-gold', this.sandCustomHex);
        }
        if (this.sandPaletteOverride)
        {
            const sp = resolveSandPalette(this.sandPaletteId, this.sandCustomHex);
            const base = preset.palette;
            if (base)
            {
                return {
                    ...base,
                    fine: sp.fine,
                    coarse: sp.coarse,
                    plainAlbedo: sp.plainAlbedo,
                    boulderA: sp.boulderA,
                    boulderB: sp.boulderB,
                    waterStyle: preset.materialTheme === 9 ? sp.waterStyle : 1.0,
                    oasisMode: preset.materialTheme === 9 ? sp.oasisMode : 1.0
                };
            }
            return sp;
        }
        return preset.palette || null;
    }

    _rebuildOasisFoliage(preset)
    {
        if (!this.oasisFoliage) return;
        if (preset?.hasOasisFoliage && this.channels && this.gridMode === '1x1')
        {
            const oType = preset.id === 'sand-dunes-oasis' ? this.oasisType : 'crescent-spring';
            this.oasisFoliage.rebuild({
                channels: this.channels,
                worldSpan: this.worldSpan,
                seed: this.seed,
                oasisType: oType,
                oasisCount: this.oasisCount,
                palmAnchors: this._oasisMeta?.palmAnchors || [],
                boulderZones: this._oasisMeta?.boulderZones || []
            });
        }
        else
        {
            this.oasisFoliage.clear();
        }
    }

    _createHorizonDuneMesh()
    {
        // Concentric CHEBYSHEV-square rings (max(|x|,|z|) = r) so the mega-dune rise lines up perfectly with the
        // square playable tile & discard boundary on every side — corners included. Uniform ~170 m radial spacing
        // and dense angular tessellation keep the 1.6-2.6 km wavelength ridge field alias-free out to the far rim
        // (geometric spacing left 600-1100 m gaps out there → the far skyline read as a stair-stepped wall).
        const NR = 84, NS = 300;
        const rStart = 400.0, rEnd = 15000.0;
        const verts = new Float32Array((NR + 1) * NS * 3);
        let p = 0;
        for (let k = 0; k <= NR; k++)
        {
            const r = rStart + (rEnd - rStart) * (k / NR);
            for (let j = 0; j < NS; j++)
            {
                const theta = (j / NS) * Math.PI * 2;
                const c = Math.cos(theta), st = Math.sin(theta);
                const m = Math.max(Math.abs(c), Math.abs(st));
                verts[p++] = (r * c) / m;
                verts[p++] = 0;
                verts[p++] = (r * st) / m;
            }
        }
        const idx = new Uint16Array(NR * NS * 6);
        let q = 0;
        for (let k = 0; k < NR; k++)
        {
            for (let j = 0; j < NS; j++)
            {
                const j1 = (j + 1) % NS;
                const a = k * NS + j, b = k * NS + j1;
                const c2 = (k + 1) * NS + j, d = (k + 1) * NS + j1;
                idx[q++] = a; idx[q++] = c2; idx[q++] = b;
                idx[q++] = b; idx[q++] = c2; idx[q++] = d;
            }
        }
        const gl = this.gl;
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const vbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
        const ibo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        return { vao, vbo, ibo, count: idx.length };
    }

    _syncFromGpu(includeAux = true)
    {
        this.lastStepReadback = this.gpu.stepCount;
        this.channels = this._readGpuChannelsToCpu(includeAux);
        this._flushPendingTalusToGpu();
        this._rebuildOverhangField(false);
        const curPreset = DESERT_CANYON_PRESETS[this.mapIndex];
        this._rebuildRockInstances(curPreset, this.seed);
        this._rebuildOasisFoliage(curPreset);
        this._rebuildWindVisuals(false);
        this._syncRock2ToSimulation(false);
    }

    _evaluateLandformLayers(layers, R, span = WORLD_SPAN_M)
    {
        const world = new WorldMask2D();
        world.seaLevel = 0;
        const mask = world.addMaskLayer({ id: 'desert-mask', name: 'Desert Region' });
        const h = span * 0.54;
        world.paintPolygonMeters(mask, [[-h, -h], [h, -h], [h, h], [-h, h]], false, 0.0, 1);
        const reg = world.addTerrainRegion({
            id: 'desert-reg',
            name: 'Desert',
            maskLayerId: mask.id,
            bounds: { x: -span * 0.5, z: -span * 0.5, width: span, depth: span },
            resolution: Math.min(R, R >= 1024 ? 512 : R >= 768 ? 384 : 256),
            baseElevation: 0.0,
            slabThickness: 0.0,
            shorelineBevel: 0.0,
            maxRelief: 280.0,
            stack: layers
        });
        EvaluateTerrainRegion(world, reg);
        const rt = reg.runtime;
        const out = new Float32Array(R * R);
        const nx = rt.nx, nz = rt.nz;
        const baseY = rt.baseFloorY ?? 0;
        for (let z = 0; z < R; z++)
        {
            const fz = (z / (R - 1)) * (nz - 1);
            const z0 = Math.floor(fz), z1 = Math.min(nz - 1, z0 + 1), tz = fz - z0;
            for (let x = 0; x < R; x++)
            {
                const fx = (x / (R - 1)) * (nx - 1);
                const x0 = Math.floor(fx), x1 = Math.min(nx - 1, x0 + 1), tx = fx - x0;
                const v00 = rt.heights[z0 * nx + x0];
                const v10 = rt.heights[z0 * nx + x1];
                const v01 = rt.heights[z1 * nx + x0];
                const v11 = rt.heights[z1 * nx + x1];
                out[z * R + x] = Math.max(0, Mix(Mix(v00, v10, tx), Mix(v01, v11, tx), tz) - baseY);
            }
        }
        return out;
    }

    _applySplinesToBuffers(splines, stageWanted, preset, seed, R, span, skipEdgeFade, bed, fine, water, guideBytes)
    {
        const half = span * 0.5;
        const step = span / (R - 1);
        for (const sp of splines)
        {
            if (stageWanted != null && (sp.stage || 'main') !== stageWanted) continue;
            const poly = SampleCatmullRomPolyline(sp.points, 12);
            const hw = Math.max(8, sp.width * 0.5);
            const bank = Clamp(sp.bankSmooth ?? 0.5, 0.12, 1.0);
            const warpAmp = sp.warpAmp ?? 0.44;
            const maxReach = hw * (1.0 + bank) * (1.0 + warpAmp * 0.6);
            const sMin = sp.springRange?.[0] ?? 0.7;
            const sMax = sp.springRange?.[1] ?? 1.0;
            const noFade = skipEdgeFade || sp.noEdgeFade === true;
            for (let z = 0; z < R; z++)
            {
                const wz = -half + z * step;
                for (let x = 0; x < R; x++)
                {
                    const wx = -half + x * step;
                    const q = distToPolyline2D(wx, wz, poly);
                    if (q.dist >= maxReach) continue;
                    const edgeWarp = (Fbm2D(wx * 0.011 + seed * 0.07, wz * 0.011 - seed * 0.05, 3, 0.5, 2.0, seed) - 0.5) * hw * warpAmp;
                    const d = Math.max(0, q.dist + edgeWarp);
                    const reach = hw * (1.0 + bank);
                    if (d >= reach) continue;
                    const nd = d / reach;
                    const prof = Math.pow(1.0 - Smoothstep(0, 1, nd), Mix(2.0, 0.85, bank));
                    const i = z * R + x;
                    const rFrac = Math.hypot(wx, wz) / half;
                    const wide = !!preset.wideSplines;
                    const edgeFade = noFade ? 1.0 : (1.0 - Smoothstep(wide ? 0.68 : 0.56, wide ? 0.90 : 0.84, rFrac));
                    const core = (1.0 - Smoothstep(hw * 0.25, hw * 1.05, d)) * edgeFade;
                    const targetHere = (sp.targetY != null)
                        ? Mix(sp.targetY, sp.targetYEnd ?? sp.targetY, q.along)
                        : null;

                    if (sp.mode === 'canyon')
                    {
                        bed[i] = Math.max(4.5, bed[i] - (sp.seedDepth || 48) * prof * edgeFade);
                        fine[i] *= (1.0 - core * 0.65);
                    }
                    else if (sp.mode === 'river')
                    {
                        const rivFade = noFade ? 1.0 : (1.0 - Smoothstep(wide ? 0.68 : 0.52, wide ? 0.88 : 0.78, rFrac));
                        const prevB = bed[i];
                        if (targetHere != null)
                        {
                            bed[i] = Mix(prevB, targetHere, prof * 0.94 * rivFade);
                        }
                        else
                        {
                            bed[i] = Math.max(5.0, prevB - (sp.seedDepth || 10) * prof * rivFade);
                        }
                        const lowEnough = targetHere == null || bed[i] < targetHere + 3.4;
                        if (sp.waterSeed && core > 0.20 && lowEnough && rivFade > 0.15)
                        {
                            water[i] = Math.max(water[i], sp.waterSeed * core * rivFade);
                        }
                    }
                    else if (sp.mode === 'lake')
                    {
                        const target = targetHere ?? 8.0;
                        bed[i] = Mix(bed[i], target, prof * 0.92 * edgeFade);
                        if (sp.waterSeed && prof > 0.18)
                        {
                            water[i] = Math.max(water[i], sp.waterSeed * prof * edgeFade);
                        }
                    }
                    else if (sp.mode === 'grade' || sp.mode === 'erg')
                    {
                        const target = targetHere ?? 12.0;
                        bed[i] = Mix(bed[i], target, prof * (sp.mode === 'erg' ? 0.86 : (wide ? 0.82 : 0.72)) * edgeFade);
                    }

                    if (sp.fineSeed && prof > 0.15)
                    {
                        const jit = (hash01(x, z, seed ^ 0x33) - 0.5) * 0.12;
                        fine[i] = Math.max(fine[i], Math.max(0, (sp.fineSeed + jit) * prof * edgeFade));
                    }
                    if (sp.guideErode)
                    {
                        const rb = Math.round(Clamp(core * sp.guideErode, 0, 1) * 255);
                        if (rb > guideBytes[i * 4]) guideBytes[i * 4] = rb;
                    }
                    if (sp.guideSpring && q.along >= sMin && q.along <= sMax)
                    {
                        const gb = Math.round(Clamp(core * sp.guideSpring, 0, 1) * 255);
                        if (gb > guideBytes[i * 4 + 1]) guideBytes[i * 4 + 1] = gb;
                    }
                    if (sp.guideErg)
                    {
                        const ab = Math.round(Clamp(prof * sp.guideErg * edgeFade, 0, 1) * 255);
                        if (ab > guideBytes[i * 4 + 3]) guideBytes[i * 4 + 3] = ab;
                    }
                    if (sp.guideSink && q.along >= 0.45 && core > 0.35)
                    {
                        guideBytes[i * 4] = Math.max(guideBytes[i * 4], 244);
                        guideBytes[i * 4 + 3] = Math.max(guideBytes[i * 4 + 3], 252);
                    }
                }
            }
        }
    }

    _resampleChannel(src, srcR, dstR)
    {
        if (srcR === dstR) return new Float32Array(src);
        const out = new Float32Array(dstR * dstR);
        const sc = (srcR - 1) / (dstR - 1);
        for (let z = 0; z < dstR; z++)
        {
            const fz = z * sc, z0 = Math.floor(fz), z1 = Math.min(srcR - 1, z0 + 1), tz = fz - z0;
            for (let x = 0; x < dstR; x++)
            {
                const fx = x * sc, x0 = Math.floor(fx), x1 = Math.min(srcR - 1, x0 + 1), tx = fx - x0;
                const a = src[z0 * srcR + x0], b = src[z0 * srcR + x1];
                const c = src[z1 * srcR + x0], d = src[z1 * srcR + x1];
                out[z * dstR + x] = a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
            }
        }
        return out;
    }

    _buildSingleTileBuffer(preset, seed, R, isComposite)
    {
        // Per-preset world span (e.g. #13 vast 2.2 km erg) — composite grids stay on the standard tile span
        const spanM = (!isComposite && preset && Number.isFinite(preset.worldSpanM) && preset.worldSpanM > 0) ? preset.worldSpanM : WORLD_SPAN_M;
        const n = R * R;
        const rng = createRng(seed ^ (preset.index * 9973));
        const feats = preset.buildFeatures(rng);
        let bed = new Float32Array(n);
        let coarse = new Float32Array(n);
        let fine = new Float32Array(n);
        let water = new Float32Array(n);

        if (typeof preset.customTerrainFn === 'function')
        {
            const guideBytes = new Uint8Array(n * 4);
            const roadBytes = new Uint8Array(n * 4);
            const customMeta = preset.customTerrainFn({
                res: R,
                worldSpan: spanM,
                seed,
                options: {
                    oasisType: this.oasisType,
                    oasisCount: this.oasisCount,
                    duneStyle: this.duneStyle,
                    oasisScale: this.oasisScale,
                    relief: preset.terrainParams.relief,
                    windAzimuth: preset.terrainParams.windAzimuth
                },
                bed,
                coarse,
                fine,
                water,
                guideBytes
            });
            return { preset, res: R, bed, coarse, fine, water, guideBytes, roadBytes, embeddedCount: 0, anchors: feats.anchors || {}, roadPolys: [], customMeta };
        }

        if (preset.baseLandscape)
        {
            this.gpu.applyLandscapePreset(preset.baseLandscape);
            Object.assign(this.gpu.params, preset.terrainParams);
            this.gpu.params.seed = seed;
            this.gpu.params.climateEnabled = false;
            this.gpu.params.seasonalClimateMode = 'off';
            this.gpu.resetSimulation();
            const cpu0 = this._readGpuChannelsToCpu(false);
            bed = this._resampleChannel(cpu0.bed, cpu0.res, R);
            coarse = this._resampleChannel(cpu0.coarse, cpu0.res, R);
            fine = this._resampleChannel(cpu0.fine, cpu0.res, R);
            water = this._resampleChannel(cpu0.water, cpu0.res, R);
            if (feats.landforms.length > 0)
            {
                const addH = this._evaluateLandformLayers(feats.landforms, R, spanM);
                for (let i = 0; i < n; i++) bed[i] += addH[i];
            }
        }
        else
        {
            const baseH = feats.landforms.length > 0 ? this._evaluateLandformLayers(feats.landforms, R, spanM) : new Float32Array(n);
            const floorM = preset.baseFloorM ?? 14;
            const initFine = preset.initialFineM ?? 0.35;
            const cell = spanM / (R - 1);
            for (let z = 0; z < R; z++)
            {
                for (let x = 0; x < R; x++)
                {
                    const i = z * R + x;
                    bed[i] = floorM + baseH[i];
                    if (initFine > 0)
                    {
                        const hL = baseH[z * R + Math.max(0, x - 1)];
                        const hR = baseH[z * R + Math.min(R - 1, x + 1)];
                        const hD = baseH[Math.max(0, z - 1) * R + x];
                        const hU = baseH[Math.min(R - 1, z + 1) * R + x];
                        const sl = Math.hypot((hR - hL) / (2 * cell), (hU - hD) / (2 * cell));
                        const flat = 1.0 - Smoothstep(0.18, 0.44, sl);
                        const jit = (hash01(x, z, seed) - 0.5) * 0.06;
                        fine[i] = Math.max(0, (initFine + jit) * flat);
                    }
                }
            }
        }

        const guideBytes = new Uint8Array(n * 4);
        const roadBytes = new Uint8Array(n * 4);
        const skipFade = isComposite || preset.id === 'overhanging-water-gorge';
        this._applySplinesToBuffers(feats.splines, 'pre', preset, seed, R, spanM, skipFade, bed, fine, water, guideBytes);

        let embeddedCount = 0;
        const maxSdfRes = isComposite ? 320 : 512;
        if (Array.isArray(feats.embeddedRock2) && feats.embeddedRock2.length > 0)
        {
            embeddedCount += embedRock2FormationsIntoHeightfield(feats.embeddedRock2, {
                res: R, worldSpan: spanM, seed, bed, coarse, fine, water, stageFilter: 'main', maxSdfRes, microReliefScale: 0
            });
        }
        this._applySplinesToBuffers(feats.splines, 'main', preset, seed, R, spanM, skipFade, bed, fine, water, guideBytes);
        // Optional organic uneven ground/riverbed roughness (prevents flat extruded pathway floors; adds riffles & rocky banks!)
        if (preset.floorRoughness)
        {
            const fr = preset.floorRoughness;
            const sc = fr.scale ?? 0.044;
            const rAmp = fr.riverAmp ?? 2.4;
            const bAmp = fr.bankAmp ?? 5.0;
            const stepM = fr.terraceM ?? 2.4;
            const vnoise = (px, pz, s) =>
            {
                const ix = Math.floor(px), iz = Math.floor(pz);
                const fx = px - ix, fz = pz - iz;
                const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
                const a = hash01(ix, iz, s), b = hash01(ix + 1, iz, s);
                const c = hash01(ix, iz + 1, s), d = hash01(ix + 1, iz + 1, s);
                return (a + (b - a) * ux) + ((c - a) + (a - b - c + d) * ux) * uz;
            };
            const halfT = spanM * 0.5;
            const stepT = spanM / (R - 1);
            for (let z = 0; z < R; z++)
            {
                const wz = -halfT + z * stepT;
                const ez = 1.0 - Smoothstep(0.24, 0.46, Math.abs(wz / spanM));
                for (let x = 0; x < R; x++)
                {
                    const i = z * R + x;
                    if (bed[i] > 42) continue; // Only roughen floor/river/lower banks (keep tall cliff spines crisp)
                    const wx = -halfT + x * stepT;
                    const ex = 1.0 - Smoothstep(0.28, 0.47, Math.abs(wx / spanM));
                    const edgeFade = ex * ez;
                    if (edgeFade <= 0.001) continue;
                    const n1 = vnoise(wx * sc * 0.55 + 3.1, wz * sc * 0.55 - 1.7, seed + 811) - 0.5;
                    const n2 = vnoise(wx * sc * 1.45 - 6.4, wz * sc * 1.45 + 4.9, seed + 823) - 0.5;
                    const n3 = vnoise(wx * sc * 3.20 + 9.2, wz * sc * 3.20 - 8.3, seed + 839) - 0.5;
                    const raw = n1 * 1.15 + n2 * 0.65 + n3 * 0.30;
                    const isWet = water[i] > 0.25 ? 1.0 : 0.0;
                    const elevFade = 1.0 - Smoothstep(26, 42, bed[i]);
                    const amp = (isWet > 0.5 ? rAmp : bAmp) * edgeFade * elevFade;
                    let delta = raw * 2.0 * amp;
                    // Subtle stepped sedimentary bedrock shelf feel on dry rocky banks
                    if (isWet < 0.5 && stepM > 0.4)
                    {
                        const hCand = bed[i] + delta;
                        const stepped = Math.round(hCand / stepM) * stepM;
                        delta += (stepped - hCand) * 0.22 * edgeFade;
                    }
                    bed[i] = Math.max(0.4, bed[i] + delta);
                    if (isWet < 0.5 && n2 > 0.08)
                    {
                        coarse[i] = Math.max(coarse[i], (n2 - 0.08) * 1.6 * edgeFade * elevFade);
                    }
                }
            }
        }
        if (Array.isArray(feats.embeddedRock2) && feats.embeddedRock2.length > 0)
        {
            embeddedCount += embedRock2FormationsIntoHeightfield(feats.embeddedRock2, {
                res: R, worldSpan: spanM, seed, bed, coarse, fine, water, stageFilter: 'river-ledge', maxSdfRes, microReliefScale: 0
            });
        }
        // Subtle low submerged boulder mounds hidden inside unified 3D SDF river boulders so GPU water deflects cleanly
        if (Array.isArray(feats.waterDeflectors) && feats.waterDeflectors.length > 0)
        {
            const halfW = spanM * 0.5;
            const cellM = spanM / (R - 1);
            for (const b of feats.waterDeflectors)
            {
                const rad = Math.max(2.0, (b.r || 8.0) * 0.78);
                const r2Max = rad * rad;
                const x0 = Math.max(0, Math.floor((b.x - rad + halfW) / cellM));
                const x1 = Math.min(R - 1, Math.ceil((b.x + rad + halfW) / cellM));
                const z0 = Math.max(0, Math.floor((b.z - rad + halfW) / cellM));
                const z1 = Math.min(R - 1, Math.ceil((b.z + rad + halfW) / cellM));
                for (let gz = z0; gz <= z1; gz++)
                {
                    const dz = (gz * cellM - halfW) - b.z;
                    for (let gx = x0; gx <= x1; gx++)
                    {
                        const dx = (gx * cellM - halfW) - b.x;
                        const d2 = dx * dx + dz * dz;
                        if (d2 >= r2Max) continue;
                        const t = 1.0 - d2 / r2Max;
                        const bump = (b.baseY ?? 4.0) + t * t * 4.8 * (b.sy ?? 1.0);
                        const idx = gz * R + gx;
                        if (bump > bed[idx])
                        {
                            const prev = bed[idx];
                            bed[idx] = bump;
                            water[idx] = Math.max(0, water[idx] - (bump - prev));
                        }
                    }
                }
            }
        }

        if (preset.ergBasinSandM > 0)
        {
            const maxBed = preset.ergBasinMaxBedM ?? 22;
            for (let z = 0; z < R; z++)
            {
                for (let x = 0; x < R; x++)
                {
                    const i = z * R + x;
                    if (bed[i] > maxBed)
                    {
                        fine[i] *= 1.0 - Smoothstep(maxBed, maxBed + 8, bed[i]);
                    }
                    else
                    {
                        const mask = 1.0 - Smoothstep(maxBed - 6, maxBed, bed[i]);
                        const jit = (hash01(x, z, seed ^ 0x99) - 0.5) * 0.14;
                        fine[i] = Math.max(fine[i], Math.max(0, (preset.ergBasinSandM + jit) * mask));
                        guideBytes[i * 4 + 3] = Math.max(guideBytes[i * 4 + 3], Math.round(mask * 255));
                    }
                }
            }
        }

        const half = spanM * 0.5;
        const step = spanM / (R - 1);
        const roadPolys = [];
        const sampleHLocal = (wx, wz) =>
        {
            const ix = Clamp(Math.round((wx + half) / step), 0, R - 1);
            const iz = Clamp(Math.round((wz + half) / step), 0, R - 1);
            const idx = iz * R + ix;
            return bed[idx] + coarse[idx] + fine[idx];
        };
        for (const rd of feats.roads)
        {
            const poly = SampleCatmullRomPolyline(rd.points, 14);
            roadPolys.push({ poly, widthM: rd.widthM, kind: rd.kind });
            const rawY = poly.map(p => sampleHLocal(p[0], p[1]));
            const smoothY = new Float32Array(rawY.length);
            for (let k = 0; k < rawY.length; k++)
            {
                let sum = 0, wSum = 0;
                for (let d = -9; d <= 9; d++)
                {
                    const j = Clamp(k + d, 0, rawY.length - 1);
                    const wt = Math.exp(-(d * d) / 28);
                    sum += rawY[j] * wt; wSum += wt;
                }
                smoothY[k] = sum / wSum;
            }
            const hw = rd.widthM * 0.5;
            const gradeReach = hw * 2.8;
            const kindByte = rd.kind === 'asphalt' ? 255 : 0;
            for (let z = 0; z < R; z++)
            {
                const wz = -half + z * step;
                for (let x = 0; x < R; x++)
                {
                    const wx = -half + x * step;
                    const q = distToPolyline2D(wx, wz, poly);
                    if (q.dist >= gradeReach) continue;
                    const rFrac = Math.hypot(wx, wz) / half;
                    const endFade = isComposite ? 1.0 : (1.0 - Smoothstep(0.74, 0.92, rFrac));
                    const i = z * R + x;
                    if (water[i] > 0.12) continue;
                    const ty = Mix(smoothY[q.seg], smoothY[Math.min(smoothY.length - 1, q.seg + 1)], q.t);
                    const cur = bed[i] + coarse[i] + fine[i];
                    const diff = ty - cur;
                    if (Math.abs(diff) < 12.0)
                    {
                        const gw = (1.0 - Smoothstep(hw * 0.4, gradeReach, q.dist)) * 0.48 * endFade;
                        const delta = diff * gw;
                        bed[i] = Math.max(0.0, bed[i] + delta * 0.72);
                        fine[i] = Math.max(0.0, fine[i] + delta * 0.28);
                    }
                    const prot = (1.0 - Smoothstep(hw * 0.6, gradeReach, q.dist)) * endFade * 0.85;
                    guideBytes[i * 4 + 2] = Math.max(guideBytes[i * 4 + 2], Math.round(prot * 255));
                    const mask = (1.0 - Smoothstep(hw * 0.45, hw * 1.15, q.dist)) * endFade;
                    const mb = Math.round(mask * 255);
                    if (mb > roadBytes[i * 4]) { roadBytes[i * 4] = mb; roadBytes[i * 4 + 1] = kindByte; }
                }
            }
        }
        return { preset, res: R, bed, coarse, fine, water, guideBytes, roadBytes, embeddedCount, anchors: feats.anchors || {}, roadPolys };
    }

    _uploadMergedGuideTex()
    {
        if (!this._baseGuideBytes) return;
        const R = this.gridRes;
        const n = R * R;
        const merged = new Uint8Array(this._baseGuideBytes);
        if (this.userMaskBytes && this.userMaskBytes.length === n)
        {
            for (let i = 0; i < n; i++)
            {
                const um = this.userMaskBytes[i];
                if (um > merged[i * 4 + 2]) merged[i * 4 + 2] = um;
            }
        }
        const gl = this.gl;
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.bindTexture(gl.TEXTURE_2D, this.guideTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, R, R, 0, gl.RGBA, gl.UNSIGNED_BYTE, merged);
        gl.bindTexture(gl.TEXTURE_2D, null);
        this.gpu.erosionGuideTex = this.guideTex;
    }

    _strokeMaskBrush(hit, lock)
    {
        const R = this.gridRes;
        if (!this.userMaskBytes || this.userMaskBytes.length !== R * R)
        {
            this.userMaskBytes = new Uint8Array(R * R);
        }
        const half = this.worldSpan * 0.5;
        const step = this.worldSpan / (R - 1);
        const rad = Math.max(12, this.brushRadius);
        const ix0 = Clamp(Math.floor((hit.x - rad + half) / step), 0, R - 1);
        const ix1 = Clamp(Math.ceil((hit.x + rad + half) / step), 0, R - 1);
        const iz0 = Clamp(Math.floor((hit.z - rad + half) / step), 0, R - 1);
        const iz1 = Clamp(Math.ceil((hit.z + rad + half) / step), 0, R - 1);
        let changed = false;
        for (let iz = iz0; iz <= iz1; iz++)
        {
            const wz = -half + iz * step;
            const dz = wz - hit.z;
            const row = iz * R;
            for (let ix = ix0; ix <= ix1; ix++)
            {
                const wx = -half + ix * step;
                const d = Math.hypot(wx - hit.x, dz);
                if (d > rad) continue;
                const t = 1.0 - Smoothstep(rad * 0.55, rad, d);
                const cur = this.userMaskBytes[row + ix];
                const next = lock
                    ? Math.max(cur, Math.round(t * 255))
                    : Math.min(cur, Math.round((1.0 - t) * 255));
                if (next !== cur) { this.userMaskBytes[row + ix] = next; changed = true; }
            }
        }
        if (changed) this._uploadMergedGuideTex();
    }

    _applyMaskPattern(pattern)
    {
        const R = this.gridRes;
        if (pattern === 'all') this.tileLocks.fill(false);
        else if (pattern === 'west' && this.gridLayout.cols > 1)
        {
            this.tileLocks = [false, true, false, true];
        }
        else if (pattern === 'east' && this.gridLayout.cols > 1)
        {
            this.tileLocks = [true, false, true, false];
        }
        else if (pattern === 'north' && this.gridLayout.rows > 1)
        {
            this.tileLocks = [false, false, true, true];
        }
        else if (pattern === 'south' && this.gridLayout.rows > 1)
        {
            this.tileLocks = [true, true, false, false];
        }
        else if (pattern === 'invert')
        {
            this.tileLocks = this.tileLocks.map(v => !v);
        }
        this.userMaskBytes = buildUserErosionMask(R, this.worldSpan, this.gridLayout, this.tileLocks, this.userMaskBytes, pattern);
        if (pattern !== 'all') this.showMaskOverlay = true;
        this._uploadMergedGuideTex();
        this._renderGridSlotsUi();
        this._syncControlsUi();
    }

    _openMapStandalone(idx)
    {
        const target = DESERT_CANYON_PRESETS[idx];
        if (!target) return;
        const switchToSingle = (target.id === 'overhanging-water-gorge' || target.id === 'sand-dunes-oasis' || idx === this.mapIndex) && this.gridMode !== '1x1';
        if (switchToSingle)
        {
            this.gridMode = '1x1';
            this.gridLayout = this._resolveGridLayout(target);
            this.worldSpan = this.gridLayout.worldSpan;
            this.gpu.params.worldSpan = this.worldSpan;
            if (this.windVisuals) this.windVisuals.worldSpan = this.worldSpan;
            this._renderGridSlotsUi();
            this._syncResolutionUi(this.gridRes);
        }
        else if (idx === this.mapIndex)
        {
            return;
        }
        this.loadMap(idx, target.defaultSeed, false);
    }

    _setGridMode(modeId)
    {
        if (!GRID_MODES[modeId] || modeId === this.gridMode) return;
        this.gridMode = modeId;
        this.gridLayout = this._resolveGridLayout(DESERT_CANYON_PRESETS[this.mapIndex]);
        this.worldSpan = this.gridLayout.worldSpan;
        this.gpu.params.worldSpan = this.worldSpan;
        if (this.windVisuals) this.windVisuals.worldSpan = this.worldSpan;
        this.loadMap(this.mapIndex, this.seed, false);
        this._renderGridSlotsUi();
        this._syncResolutionUi(this.gridRes);
        this._syncControlsUi();
    }

    _reapplyRelief(reErode = false)
    {
        if (!this._preReliefBed || this._preReliefBed.length !== this.gridRes * this.gridRes) return;
        const R = this.gridRes;
        const n = R * R;
        const preset = DESERT_CANYON_PRESETS[this.mapIndex];
        const bed = new Float32Array(n);
        const coarse = new Float32Array(this._preReliefCoarse || n);
        const fine = new Float32Array(this._preReliefFine || n);
        const water = new Float32Array(this._preReliefWater || n);
        if (preset.skipRockRelief)
        {
            bed.set(this._preReliefBed);
        }
        else
        {
            applyRockSurfaceRelief(this._preReliefBed, bed, water, {
                res: R,
                worldSpan: this.worldSpan,
                seed: this.seed,
                config: this.reliefConfig,
                windAzimuthDeg: this.gpu.params.windAzimuth ?? 28
            });
        }
        const heights = new Float32Array(n);
        let minH = Infinity, maxH = -Infinity;
        for (let i = 0; i < n; i++)
        {
            const hTop = bed[i] + coarse[i] + fine[i];
            heights[i] = hTop;
            if (hTop < minH) minH = hTop;
            if (hTop > maxH) maxH = hTop;
        }
        const half = this.worldSpan * 0.5;
        this.gpu.uploadFromRegionRuntime({
            id: preset.id,
            bounds: { x: -half, z: -half, width: this.worldSpan, depth: this.worldSpan },
            runtime: { nx: R, nz: R, baseFloorY: 0, heights, bedrock: bed, coarseTalus: coarse, fineSand: fine, water }
        });
        this._configureParticleBudget(R);
        this.initBed = new Float32Array(bed);
        this.gpu.stepCount = 0;
        this.lastStepReadback = 0;
        this.channels = {
            res: R, bed, coarse, fine, water,
            cut: new Float32Array(n),
            flow: new Float32Array(n),
            minH, maxH: Math.max(minH + 1, maxH),
            erodedReady: false
        };
        this._rebuildOverhangField(false);
        this._windVisualsDirty = true;
        if (reErode)
        {
            this._queueErosionPhases(preset);
        }
        else
        {
            this.phaseQueue = [];
            this.livePlaying = false;
            this.activePhaseLabel = 'Relief Updated';
        }
        this._updateStatusUi(true);
    }

    _resolveGridLayout(preset)
    {
        const layout = getGridLayout(this.gridMode);
        if (this.gridMode === '1x1' && preset && Number.isFinite(preset.worldSpanM) && preset.worldSpanM > 0)
        {
            const half = preset.worldSpanM * 0.5;
            const tiles = layout.tiles.map(t => t.slot === 0
                ? { ...t, span: preset.worldSpanM, x0: -half, x1: half, z0: -half, z1: half, halfSpan: half }
                : t);
            return { ...layout, worldSpan: preset.worldSpanM, tileSpan: preset.worldSpanM, tiles };
        }
        return layout;
    }

    _buildInitialTerrain(preset, seed)
    {
        const R = this.gridRes;
        const n = R * R;
        this.gridLayout = this._resolveGridLayout(preset);
        this.worldSpan = this.gridLayout.worldSpan;
        this.gridSlots[0] = preset.id;
        if (this.windVisuals) this.windVisuals.worldSpan = this.worldSpan;

        let bed, coarse, fine, water, guideBytes, roadBytes;
        let overhangBoost = null;
        this.embeddedRockCount = 0;
        this.activeRoadPolys = [];
        this.activeAnchors = {};
        this.activeTileAnchors = [];

        if (this.gridMode === '1x1')
        {
            const tr = this._buildSingleTileBuffer(preset, seed, R, false);
            bed = tr.bed; coarse = tr.coarse; fine = tr.fine; water = tr.water;
            guideBytes = tr.guideBytes; roadBytes = tr.roadBytes;
            this.embeddedRockCount = tr.embeddedCount;
            this.activeAnchors = tr.anchors;
            this.activeTileAnchors[0] = tr.anchors;
            this.activeRoadPolys = tr.roadPolys;
            this._oasisMeta = tr.customMeta || null;
        }
        else
        {
            this._oasisMeta = null;
            const tileR = Math.min(512, Math.max(256, Math.round(R * 0.52)));
            const tileResults = [];
            for (const tile of this.gridLayout.tiles)
            {
                const slotId = this.gridSlots[tile.slot] || DEFAULT_GRID_SLOTS[tile.slot] || preset.id;
                const tp = DESERT_CANYON_MAP[slotId] || preset;
                const tSeed = tile.slot === 0 ? seed : ((seed + tile.slot * 7919) | 0);
                const tr = this._buildSingleTileBuffer(tp, tSeed, tileR, true);
                this.embeddedRockCount += tr.embeddedCount;
                tileResults.push({ tile, ...tr });
            }
            const comp = compositeTileBuffers(tileResults, this.gridLayout, R, seed);
            bed = comp.bed; coarse = comp.coarse; fine = comp.fine; water = comp.water;
            guideBytes = comp.guideBytes; roadBytes = comp.roadBytes;
            overhangBoost = comp.overhangBoost;
            this.activeTileAnchors = comp.tileAnchors || [];
            this.activeAnchors = this.activeTileAnchors[0] || {};
            if (comp.connectorSplines.length > 0)
            {
                this._applySplinesToBuffers(comp.connectorSplines, null, preset, seed, R, this.worldSpan, true, bed, fine, water, guideBytes);
            }
        }

        // Apply primary preset simulation/strata parameters cleanly (in case any baseLandscape tile mutated them)
        Object.assign(this.gpu.params, DEFAULT_EROSION_PARAMS, preset.terrainParams);
        this.gpu.params.worldSpan = this.worldSpan;
        this.gpu.params.seed = seed;
        this.gpu.params.climateEnabled = false;
        this.gpu.params.seasonalClimateMode = 'off';
        const useStrataCol = preset.useStrataColumn === true;
        this.gpu.params.materialTheme = preset.materialTheme;
        this.gpu.params.strataLayerEnabled = true;
        this.gpu.params.strataColumnEnabled = useStrataCol;
        this.gpu.params.strataColumnPreset = preset.strataColumnPreset || 'grand-canyon';
        this.gpu.params.strataColumnBaseM = preset.strataColumnBaseM ?? 0;
        this.gpu.params.strataColumnColorStrength = useStrataCol ? (preset.strataColumnColorStrength ?? 0.36) : 0.0;
        this.gpu.params.strataBeds = createStrataColumnPreset(this.gpu.params.strataColumnPreset);
        this.gpu._strataFastSig = null;
        this.gpu.params.showOutcrops = this.showCalvedRocks;
        this.gpu.params.showWater = this.showWater;
        this.gpu.params.waterLayerEnabled = this.showWater;
        this.gpu.params.showParticles = this.showParticles;
        this.gpu.params.snowfallRate = 0.0;
        this.gpu.params.snowline = 0.99;
        // When paired with #12 overhanging water gorge, keep evaporation slightly lower so river runs deep into the cave
        const hasGorge = this.gridMode !== '1x1' && this.gridLayout.tiles.some(t => this.gridSlots[t.slot] === 'overhanging-water-gorge');
        if (hasGorge)
        {
            this.gpu.params.evaporation = Math.min(this.gpu.params.evaporation, 0.14);
            this.gpu.params.lakeRetention = Math.max(this.gpu.params.lakeRetention, 0.72);
            this.gpu.params.headwaterFlow = Math.max(this.gpu.params.headwaterFlow, 0.74);
        }

        // Smooth outer-perimeter falloff to y = 0 (strictly 0 past outer; zero internal seam trench!)
        const half = this.worldSpan * 0.5;
        const step = this.worldSpan / (R - 1);
        const foCfg = this.gridMode === '1x1' ? preset.falloff : { inner: 0.84, outer: 0.98, warp: 0.07 };
        for (let z = 0; z < R; z++)
        {
            const wz = -half + z * step;
            for (let x = 0; x < R; x++)
            {
                const wx = -half + x * step;
                const i = z * R + x;
                const fo = this._organicFalloff(wx, wz, seed, foCfg, this.worldSpan);
                bed[i] *= fo;
                coarse[i] *= fo;
                fine[i] *= fo;
                water[i] *= Smoothstep(0.24, 0.62, fo);
            }
        }

        // Cache clean pre-relief channels so toggling any of the 8 non-uniform surface relief layers is instant (~0.3 s)
        this._preReliefBed = new Float32Array(bed);
        this._preReliefCoarse = new Float32Array(coarse);
        this._preReliefFine = new Float32Array(fine);
        this._preReliefWater = new Float32Array(water);
        this._overhangBoost = overhangBoost;
        this._baseGuideBytes = new Uint8Array(guideBytes);

        // Apply selected non-uniform geological surface detail layers (skip on smooth sweeping mega-dunes!)
        this._reliefDirty = false;
        if (!preset.skipRockRelief)
        {
            applyRockSurfaceRelief(this._preReliefBed, bed, water, {
                res: R,
                worldSpan: this.worldSpan,
                seed,
                config: this.reliefConfig,
                windAzimuthDeg: this.gpu.params.windAzimuth ?? 28
            });
        }

        const gl = this.gl;
        this.roadBytes = roadBytes;
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.bindTexture(gl.TEXTURE_2D, this.roadTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, R, R, 0, gl.RGBA, gl.UNSIGNED_BYTE, roadBytes);
        gl.bindTexture(gl.TEXTURE_2D, null);

        this.userMaskBytes = buildUserErosionMask(R, this.worldSpan, this.gridLayout, this.tileLocks, null, null);
        this._uploadMergedGuideTex();

        const heights = new Float32Array(n);
        let minH = Infinity, maxH = -Infinity;
        for (let i = 0; i < n; i++)
        {
            const hTop = bed[i] + coarse[i] + fine[i];
            heights[i] = hTop;
            if (hTop < minH) minH = hTop;
            if (hTop > maxH) maxH = hTop;
        }
        const uploadRegion = {
            id: preset.id,
            bounds: { x: -half, z: -half, width: this.worldSpan, depth: this.worldSpan },
            runtime: { nx: R, nz: R, baseFloorY: 0, heights, bedrock: bed, coarseTalus: coarse, fineSand: fine, water }
        };
        this.gpu.uploadFromRegionRuntime(uploadRegion);
        // Snapshot initial [bed, coarse, fine, water] on the GPU so ROCK2_VERT tracks live terrain dh = hNow - hInit
        // and keeps anchored arch piers & overhanging stems locked seamlessly to the evolving eroded ground!
        const initPack = new Float32Array(n * 4);
        for (let i = 0; i < n; i++)
        {
            initPack[i * 4] = bed[i];
            initPack[i * 4 + 1] = coarse[i];
            initPack[i * 4 + 2] = fine[i];
            initPack[i * 4 + 3] = water[i];
        }
        gl.bindTexture(gl.TEXTURE_2D, this.initTerrainTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, R, R, 0, gl.RGBA, gl.FLOAT, initPack);
        gl.bindTexture(gl.TEXTURE_2D, null);
        this._configureParticleBudget(R);
        this.initBed = new Float32Array(bed);
        this.gpu.stepCount = 0;
        this.snowAmount = 0.0;
        this.channels = {
            res: R, bed, coarse, fine, water,
            cut: new Float32Array(n),
            flow: new Float32Array(n),
            minH, maxH: Math.max(minH + 1, maxH),
            erodedReady: false
        };
        // Snapshot the preset's clean baseline rates so temporary phases (like a 2.5D water
        // fill with lakeRetention=0.96 / evaporation=0.04) never leak into later hydraulic play.
        {
            const bp = this.gpu.params;
            const keepOasis = preset.keepOasisWater === true;
            this.baseSimParams = {
                erosionStrength: bp.erosionStrength ?? DEFAULT_EROSION_PARAMS.erosionStrength,
                rainIntensity: bp.rainIntensity ?? DEFAULT_EROSION_PARAMS.rainIntensity,
                evaporation: keepOasis ? (bp.evaporation ?? 0.015) : Math.max(0.20, bp.evaporation ?? DEFAULT_EROSION_PARAMS.evaporation),
                lakeRetention: keepOasis ? (bp.lakeRetention ?? 0.97) : Math.min(0.50, bp.lakeRetention ?? 0.36),
                headwaterFlow: bp.headwaterFlow ?? 0.0,
                dryAeolianMode: bp.dryAeolianMode ?? 0.45,
                pipeFlowBlend: bp.pipeFlowBlend ?? DEFAULT_EROSION_PARAMS.pipeFlowBlend,
                rockfallRate: bp.rockfallRate ?? DEFAULT_EROSION_PARAMS.rockfallRate,
                snowfallRate: bp.snowfallRate ?? 0.0,
                snowline: bp.snowline ?? 0.65,
            };
        }
        this.overhangParams = getPresetOverhangDefaults(preset.id);
        this._rebuildOverhangField(true);
        this._rebuildOasisFoliage(preset);
        // Never enable streamline overlays or floating debris automatically; wind erodes terrain directly.
        this.showWindStreamlines = false;
        this.showWindChips = false;
        this.gpu.params.showParticles = false;
        this._windVisualsDirty = true;
        this._renderStrataHardnessPanel();
    }

    sampleChannels(wx, wz)
    {
        const ct = this.channels;
        if (!ct) return { h: 0, water: 0, slope: 0, curv: 0, coarse: 0, fine: 0, cut: 0, flow: 0, nearWater: 0 };
        const R = ct.res;
        const half = this.worldSpan * 0.5;
        const u = Clamp((wx + half) / this.worldSpan, 0, 1);
        const v = Clamp((wz + half) / this.worldSpan, 0, 1);
        const fx = u * (R - 1), fz = v * (R - 1);
        const x0 = Math.floor(fx), z0 = Math.floor(fz);
        const x1 = Math.min(R - 1, x0 + 1), z1 = Math.min(R - 1, z0 + 1);
        const tx = fx - x0, tz = fz - z0;
        const atH = (ix, iz) => { const i = iz * R + ix; return ct.bed[i] + ct.coarse[i] + ct.fine[i]; };
        const h = Mix(Mix(atH(x0, z0), atH(x1, z0), tx), Mix(atH(x0, z1), atH(x1, z1), tx), tz);
        const i00 = z0 * R + x0;
        const xm = Math.max(0, x0 - 1), xp = Math.min(R - 1, x0 + 1);
        const zm = Math.max(0, z0 - 1), zp = Math.min(R - 1, z0 + 1);
        const cell = this.worldSpan / (R - 1);
        const gx = (atH(xp, z0) - atH(xm, z0)) / (2 * cell);
        const gz = (atH(x0, zp) - atH(x0, zm)) / (2 * cell);
        const hC = atH(x0, z0);
        const curv = (hC - 0.25 * (atH(xm, z0) + atH(xp, z0) + atH(x0, zm) + atH(x0, zp))) / cell;
        const stepW = Math.max(1, Math.round(14 / cell));
        let nearWater = 0;
        for (const [dx, dz] of [[stepW, 0], [-stepW, 0], [0, stepW], [0, -stepW]])
        {
            const nx = Clamp(x0 + dx, 0, R - 1), nz = Clamp(z0 + dz, 0, R - 1);
            if (ct.water[nz * R + nx] > nearWater) nearWater = ct.water[nz * R + nx];
        }
        return {
            h, water: ct.water[i00], slope: Math.hypot(gx, gz), curv,
            coarse: ct.coarse[i00], fine: ct.fine[i00],
            cut: ct.cut[i00], flow: ct.flow[i00], nearWater
        };
    }

    _minRoadDist(wx, wz)
    {
        let best = Infinity;
        for (const r of this.activeRoadPolys)
        {
            const d = distToPolyline2D(wx, wz, r.poly).dist - r.widthM * 0.5;
            if (d < best) best = d;
        }
        return best;
    }

    _queueErosionPhases(preset)
    {
        this.phaseQueue = preset.erosionPhases.map(ph => ({ ...ph, remaining: ph.steps }));
        this.totalPlanSteps = preset.erosionPhases.reduce((s, p) => s + p.steps, 0);
        this.donePlanSteps = 0;
        this.activePhaseLabel = this.phaseQueue[0]?.label || 'Ready';
    }

    _applyPhaseMode(mode, extraParams = {})
    {
        const p = this.gpu.params;
        const b = this.baseSimParams;
        if (b)
        {
            p.erosionStrength = b.erosionStrength;
            p.rainIntensity = b.rainIntensity;
            p.evaporation = b.evaporation;
            p.lakeRetention = b.lakeRetention;
            p.headwaterFlow = b.headwaterFlow;
            p.dryAeolianMode = b.dryAeolianMode;
            p.pipeFlowBlend = b.pipeFlowBlend;
            p.rockfallRate = b.rockfallRate;
        }
        p.simHydraulicPlaying = false;
        p.simWindPlaying = false;
        p.simRockfallPlaying = false;
        p.simCryoPlaying = false;
        p.simChemicalPlaying = false;
        if (mode === 'hydraulic')
        {
            p.emitterMode = 'sky-rain';
            p.simHydraulicPlaying = true;
            p.dryAeolianMode = 0.0;
            p.evaporation = Math.max(0.20, b?.evaporation ?? 0.24);
            p.lakeRetention = Math.min(0.50, b?.lakeRetention ?? 0.40);
        }
        else if (mode === 'water')
        {
            p.emitterMode = 'sky-rain';
            p.simHydraulicPlaying = true;
            p.dryAeolianMode = 0.0;
            p.erosionStrength = 0.08;
            p.rainIntensity = extraParams.rainIntensity ?? 0.06;
            p.lakeRetention = extraParams.lakeRetention ?? 0.94;
            p.headwaterFlow = extraParams.headwaterFlow ?? 0.78;
            p.evaporation = extraParams.evaporation ?? 0.05;
        }
        else if (mode === 'wind')
        {
            p.emitterMode = 'aeolian-wind';
            p.simWindPlaying = true;
            // Loose sand repose still runs (2 passes) inside GpuErosionEngine5079!
            p.dryAeolianMode = extraParams.dryAeolianMode ?? (b?.dryAeolianMode > 0.05 ? b.dryAeolianMode : 0.62);
            p.windShiftMode = extraParams.windShiftMode ?? 1;
        }
        else if (mode === 'snow')
        {
            p.emitterMode = 'glacial-blizzard';
            p.simCryoPlaying = true;
            p.snowfallRate = extraParams.snowfallRate ?? 0.78;
            p.snowline = extraParams.snowline ?? 0.42;
            p.showSnow = true;
        }
        else if (mode === 'thermal')
        {
            p.emitterMode = 'rockfall-avalanche';
            p.simRockfallPlaying = true;
            p.rockfallRate = Math.max(0.55, b?.rockfallRate ?? 0.65);
        }
        else if (mode === 'chemical')
        {
            p.emitterMode = 'mixed';
            p.simChemicalPlaying = true;
        }
        Object.assign(p, extraParams);
    }

    _getActiveLiveAgentNames()
    {
        const labels = {
            hydraulic: 'Rain',
            wind: 'Wind',
            water: 'Water',
            thermal: 'Talus',
            snow: 'Snow',
            chemical: 'Chem',
        };
        return Object.keys(labels).filter(k => this.liveAgents[k]).map(k => labels[k]);
    }

    _hasAnyLiveAgent()
    {
        const a = this.liveAgents;
        return Boolean(a.hydraulic || a.wind || a.water || a.thermal || a.snow || a.chemical);
    }

    _togglePlayPause()
    {
        if (this.phaseQueue.length > 0)
        {
            this.phasePaused = !this.phasePaused;
            this._updateStatusUi(true);
            if (this.phasePaused && this.gpu.stepCount !== this.lastStepReadback && typeof this._syncFromGpu === 'function')
            {
                this._syncFromGpu(true);
            }
            return;
        }
        if (!this.livePlaying && !this._hasAnyLiveAgent())
        {
            this.activePhaseLabel = 'Select 1+ agent to play';
            this._updateStatusUi(true);
            return;
        }
        this.livePlaying = !this.livePlaying;
        if (this.livePlaying)
        {
            this.activePhaseLabel = `Live · ${this._getActiveLiveAgentNames().join(' + ')}`;
            this._updateStatusUi(true);
        }
        else
        {
            this.activePhaseLabel = 'Paused';
            this._updateStatusUi(true);
            // Sync eroded heightfield & 3D wind-carved overhangs ONCE on pause instead of stalling live playback
            if (this.gpu.stepCount !== this.lastStepReadback && typeof this._syncFromGpu === 'function')
            {
                this._syncFromGpu(true);
            }
        }
    }

    _syncLiveAgentsUi()
    {
        const names = this._getActiveLiveAgentNames();
        document.querySelectorAll('[data-live-agent]').forEach(btn =>
        {
            const on = Boolean(this.liveAgents[btn.dataset.liveAgent]);
            btn.classList.toggle('is-active', on);
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        document.querySelectorAll('[data-agent-switch]').forEach(inp =>
        {
            inp.checked = Boolean(this.liveAgents[inp.dataset.agentSwitch]);
        });
        const badge = document.getElementById('dc-agents-badge');
        if (badge) badge.textContent = `${names.length} Active`;
    }

    _applyLiveAgents()
    {
        const p = this.gpu.params;
        const b = this.baseSimParams;
        const a = this.liveAgents;

        const hydOn = Boolean(a.hydraulic || a.water);
        const windOn = Boolean(a.wind);
        const waterOn = Boolean(a.water);
        const thermOn = Boolean(a.thermal);
        const snowOn = Boolean(a.snow);
        const chemOn = Boolean(a.chemical);

        p.simHydraulicPlaying = hydOn;
        p.simWindPlaying = windOn;
        p.simRockfallPlaying = thermOn;
        p.simCryoPlaying = snowOn;
        p.simChemicalPlaying = chemOn;

        p.erosionStrength = (a.hydraulic || !waterOn)
            ? (b?.erosionStrength ?? DEFAULT_EROSION_PARAMS.erosionStrength)
            : 0.14;
        p.rainIntensity = a.hydraulic
            ? Math.max(0.65, b?.rainIntensity ?? 0.90)
            : (waterOn ? 0.08 : 0.0);
        p.evaporation = waterOn
            ? 0.08
            : (a.hydraulic ? Math.max(0.20, b?.evaporation ?? 0.24) : (b?.evaporation ?? 0.24));
        p.lakeRetention = waterOn
            ? 0.88
            : (a.hydraulic ? Math.min(0.50, b?.lakeRetention ?? 0.40) : (b?.lakeRetention ?? 0.38));
        p.headwaterFlow = waterOn
            ? 0.72
            : (a.hydraulic ? (b?.headwaterFlow ?? 0.0) : 0.0);
        p.dryAeolianMode = windOn ? (hydOn ? 0.36 : 0.68) : 0.0;
        p.windShiftMode = 1;
        p.rockfallRate = thermOn ? Math.max(0.55, b?.rockfallRate ?? 0.65) : (b?.rockfallRate ?? 0.0);
        if (snowOn)
        {
            p.snowfallRate = Math.max(0.55, b?.snowfallRate ?? 0.72);
            p.snowline = (b?.snowline && b.snowline < 0.75) ? b.snowline : 0.44;
            p.showSnow = true;
        }
        else
        {
            p.snowfallRate = 0.0;
        }

        const count = [hydOn, windOn, thermOn, snowOn].filter(Boolean).length;
        if (count >= 2) p.emitterMode = 'mixed';
        else if (windOn) p.emitterMode = 'aeolian-wind';
        else if (hydOn) p.emitterMode = 'sky-rain';
        else if (thermOn) p.emitterMode = 'rockfall-avalanche';
        else if (snowOn) p.emitterMode = 'glacial-blizzard';
        else p.emitterMode = 'mixed';
    }

    _uploadRock2Mesh(res)
    {
        const gl = this.gl;
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const mkBuf = (data, loc, size) =>
        {
            const b = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, b);
            gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
            return b;
        };
        const bPos = mkBuf(res.positions, 0, 3);
        const bNrm = mkBuf(res.normals, 1, 3);
        const bCol = mkBuf(res.colors, 2, 3);
        const bIdx = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, res.indices, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        return { vao, buffers: [bPos, bNrm, bCol, bIdx], indexCount: res.indices.length, bounds: res.bounds, stats: res.stats };
    }

    _cachePutRock2(key, entry)
    {
        if (this.rockMeshCache.size >= 64)
        {
            const inUse = new Set(this.activeRockInstances.map(i => i.mesh));
            for (const [k, old] of this.rockMeshCache.entries())
            {
                if (inUse.has(old)) continue;
                this.gl.deleteVertexArray(old.vao);
                for (const b of old.buffers) this.gl.deleteBuffer(b);
                this.rockMeshCache.delete(k);
                if (this.rockMeshCache.size < 64) break;
            }
        }
        this.rockMeshCache.set(key, entry);
    }

    _activeTileRockContexts(preset, seed)
    {
        if (this.gridMode === '1x1')
        {
            return [{ tile: { slot: 0, cx: 0, cz: 0, span: this.worldSpan }, preset, seed }];
        }
        return this.gridLayout.tiles.map((tile) =>
        {
            const slotId = this.gridSlots[tile.slot] || DEFAULT_GRID_SLOTS[tile.slot] || preset.id;
            const tp = DESERT_CANYON_MAP[slotId] || preset;
            const tSeed = tile.slot === 0 ? seed : ((seed + tile.slot * 7919) | 0);
            return { tile, preset: tp, seed: tSeed };
        });
    }

    _snapshotRockSimParams()
    {
        const p = this.gpu?.params || {};
        return {
            windAzimuth: p.windAzimuth ?? 22,
            windSpeed: p.windSpeed ?? 0.72,
            windErosionRate: p.windErosionRate ?? 1.10,
            windAbrasion: p.windAbrasion ?? 1.15,
            windDeflation: p.windDeflation ?? 0.60,
            windDeposition: p.windDeposition ?? 0.44,
            windTurbulence: p.windTurbulence ?? 0.48,
            windShiftMode: p.windShiftMode ?? 1,
            windShiftRange: p.windShiftRange ?? 36,
            rainIntensity: p.rainIntensity ?? 0.80,
            erosionStrength: p.erosionStrength ?? 0.74,
            sedimentCapacity: p.sedimentCapacity ?? 0.88,
            depositionRate: p.depositionRate ?? 0.46,
            evaporation: p.evaporation ?? 0.14,
            headwaterFlow: p.headwaterFlow ?? 0.70,
            rockHardness: p.rockHardness ?? 0.52,
            strataStrength: p.strataStrength ?? 0.74
        };
    }

    _dispatchRock2Bakes(preset, seed, token, preserveExisting = false, resetSessions = false)
    {
        this.rockPool.clearQueue();
        if (!preserveExisting) this.activeRockInstances = [];
        const bakedBySlotKey = (preserveExisting && this._bakedByPreset) ? new Map(this._bakedByPreset) : new Map();
        this._bakedByPreset = bakedBySlotKey;

        // Collect unique Rock 2.0 bake requests across ALL active grid tiles (1x1, 2x1, 2x2)
        const jobs = [];
        const seen = new Set();
        const contexts = this._activeTileRockContexts(preset, seed);
        const simParams = this._snapshotRockSimParams();
        for (const ctx of contexts)
        {
            const specs = Array.isArray(ctx.preset.rockSpecs) ? ctx.preset.rockSpecs : [];
            const hero = specs.filter(s => s.anchor || (s.x != null && s.z != null));
            const other = specs.filter(s => !s.anchor && (s.x == null || s.z == null));
            const sim = this.tileRockSim[ctx.tile.slot] || { bakedW: 8, bakedR: 4, liveW: 8, liveR: 4, erodedM3: new Map() };
            const windSteps = this.rockErosionEnabled ? Math.min(60, Math.round(sim.liveW)) : 0;
            const rainSteps = this.rockErosionEnabled ? Math.min(44, Math.round(sim.liveR)) : 0;
            for (const sp of [...hero, ...other])
            {
                const slotKey = `${ctx.tile.slot}:${sp.presetId}`;
                if (seen.has(slotKey)) continue;
                seen.add(slotKey);
                const def = DESERT_ROCK2_MAP[sp.presetId];
                const baseRes = def?.defaultRes || 60;
                const hiDetail = sp.presetId.startsWith('r2-gorge-') || sp.presetId === 'r2-double-sandstone-arch';
                const res = this.weatheringMode === 'full'
                    ? Math.max(52, baseRes - 4)
                    : Math.min(baseRes, hiDetail ? 56 : 54);
                const rSeed = (ctx.seed + sp.presetId.length * 131 + ctx.preset.index * 41) | 0;
                const cacheKey = `${sp.presetId}:${rSeed}:${this.weatheringMode}:${res}:${windSteps}:${rainSteps}:${Math.round(simParams.windAzimuth / 15)}`;
                // Skip if this exact mesh erosion state is already bound in bakedBySlotKey
                const existing = bakedBySlotKey.get(slotKey);
                if (preserveExisting && existing && existing._cacheKey === cacheKey) continue;
                jobs.push({
                    slot: ctx.tile.slot, slotKey, presetId: sp.presetId, rSeed, res,
                    windSteps, rainSteps, cacheKey,
                    affinityKey: `${sp.presetId}:${rSeed}:${this.weatheringMode}:${res}`
                });
            }
        }

        this.rocksTotal = jobs.length;
        this.rocksPending = jobs.length;
        if (jobs.length === 0)
        {
            this._updateRockErosionUi();
            this._updateStatusUi();
            return;
        }

        const onReady = (job, meshEntry, shedDeltaM3 = 0) =>
        {
            if (token !== this.loadToken) return;
            meshEntry._cacheKey = job.cacheKey;
            meshEntry._windSteps = job.windSteps;
            meshEntry._rainSteps = job.rainSteps;
            bakedBySlotKey.set(job.slotKey, meshEntry);
            const sim = this.tileRockSim[job.slot];
            if (sim)
            {
                if (job.windSteps > sim.bakedW || !preserveExisting) sim.bakedW = job.windSteps;
                if (job.rainSteps > sim.bakedR || !preserveExisting) sim.bakedR = job.rainSteps;
                sim.erodedM3.set(job.presetId, meshEntry.stats?.erodedVolumeM3 || 0);
            }
            this.rocksPending = Math.max(0, this.rocksPending - 1);
            this._rebuildRockInstances(preset, seed, bakedBySlotKey);
            // 2-way mass transfer: queue real shed coarse talus debris onto GPU terrain beneath newly eroded rocks!
            if (preserveExisting && shedDeltaM3 > 1.0 && !this.tileLocks?.[job.slot])
            {
                for (const inst of this.activeRockInstances)
                {
                    if (inst.slot !== job.slot || inst.presetId !== job.presetId) continue;
                    const rad = Math.max(18, Math.min(64, inst.scale * 3.8));
                    const depthM = Math.max(0.12, Math.min(1.6, shedDeltaM3 * 0.018));
                    this.pendingTalusDeposits.push({ wx: inst.wx, wz: inst.wz, radius: rad, depthM });
                }
            }
            if (this.rocksPending === 0 && this.pendingTalusDeposits.length > 0 && !this.livePlaying && this.phaseQueue.length === 0)
            {
                if (this.gpu.stepCount === this.lastStepReadback && this.channels)
                {
                    this._flushPendingTalusToGpu();
                }
                else
                {
                    this._syncFromGpu(true);
                }
            }
            this._updateRockErosionUi();
            this._updateStatusUi();
        };

        for (const job of jobs)
        {
            const cached = this.rockMeshCache.get(job.cacheKey);
            if (cached)
            {
                onReady(job, cached, 0);
                continue;
            }
            this.rockPool.bake({
                presetId: job.presetId,
                seed: job.rSeed,
                weatheringMode: this.weatheringMode,
                resolution: job.res,
                windSteps: job.windSteps,
                rainSteps: job.rainSteps,
                simParams,
                resetSession: resetSessions,
                affinityKey: job.affinityKey
            }).then((out) =>
            {
                if (token !== this.loadToken) return;
                const entry = this._uploadRock2Mesh(out);
                this._cachePutRock2(job.cacheKey, entry);
                onReady(job, entry, out.stats?.shedDeltaM3 || 0);
            }).catch(() =>
            {
                if (token === this.loadToken)
                {
                    this.rocksPending = Math.max(0, this.rocksPending - 1);
                    this._updateRockErosionUi();
                    this._updateStatusUi();
                }
            });
        }
        this._updateRockErosionUi();
    }

    _scoreChannelRole(role, s, hn)
    {
        if (s.water > 0.04) return -1;
        if (role === 'talus-toe')
        {
            // Coarse scree deposited at cliff bases (high coarseTalus, moderate foot-slope, concave toe)
            if (s.slope < 0.08 || s.slope > 0.56) return -1;
            const talus = Clamp(s.coarse / 0.35, 0, 2.0);
            const slopeScore = 1.0 - Math.abs(s.slope - 0.28) / 0.28;
            const toeScore = Clamp(-s.curv * 4.5 + 0.5, 0, 1.2);
            return talus * 1.8 + slopeScore * 0.8 + toeScore * 0.6;
        }
        if (role === 'erosion-ridge')
        {
            // Exposed bedrock outcrops carved by hydraulic/wind erosion (positive curvature, low sand cover)
            if (s.fine > 0.85 || hn < 0.14) return -1;
            const cutScore = Clamp(s.cut / 1.5, 0, 2.0);
            const ridgeScore = Clamp(s.curv * 6.0 + 0.2, 0, 1.5);
            const bareScore = 1.0 - Clamp(s.fine / 0.85, 0, 1.0);
            return cutScore * 1.4 + ridgeScore * 1.1 + bareScore * 0.7;
        }
        if (role === 'bank-edge')
        {
            // Directly flanking 2.5D settled rivers/lakes/oases (dry foot, deep water nearby)
            if (s.nearWater < 0.15) return -1;
            return Clamp(s.nearWater / 1.5, 0, 2.0) + Clamp(s.coarse / 0.3, 0, 1.0);
        }
        if (role === 'bare-plateau')
        {
            // Elevated bare dark plateau rock rims (zero sand basin — Map 05 Tassili!)
            if (hn < 0.34 || s.fine > 0.22 || s.slope > 0.42) return -1;
            const rimScore = 1.0 - Math.abs(s.slope - 0.18) / 0.24;
            return hn * 1.2 + rimScore * 1.0 + Clamp(s.cut / 1.0, 0, 0.8);
        }
        return -1;
    }

    _rebuildRockInstances(preset, seed, bakedBySlotKey = this._bakedByPreset)
    {
        if (!bakedBySlotKey || !this.channels) return;
        const ct = this.channels;
        const spanH = Math.max(1, ct.maxH - ct.minH);
        const placed = [];
        const list = [];
        const contexts = this._activeTileRockContexts(preset, seed);

        const sampleYaw = (sp, rng) =>
        {
            if (typeof sp.yawDeg === 'number') return sp.yawDeg * DEG2RAD;
            if (Array.isArray(sp.yawDeg)) return rng.range(sp.yawDeg[0], sp.yawDeg[1]) * DEG2RAD;
            return rng.range(0, 360) * DEG2RAD;
        };

        for (const ctx of contexts)
        {
            const tp = ctx.preset;
            const tile = ctx.tile;
            const specs = Array.isArray(tp.rockSpecs) ? tp.rockSpecs : [];
            if (specs.length === 0) continue;
            const scTile = tile.span / WORLD_SPAN_M;
            const scYTile = this.gridMode === '1x1' ? 1.0 : Math.max(0.92, scTile);
            const rng = createRng(ctx.seed ^ 0x77b1 ^ (tp.index * 541));
            const tileAnchors = this.activeTileAnchors?.[tile.slot] || (tile.slot === 0 ? (this.activeAnchors || {}) : {});
            const anchorCoords = Object.values(tileAnchors);

            // 0. Exact tile-local placed Rock 2.0 formations (e.g. #12 spline-aligned overhanging brows, bridges & sea arches)
            for (const sp of specs)
            {
                if (sp.x == null || sp.z == null) continue;
                const mesh = bakedBySlotKey.get(`${tile.slot}:${sp.presetId}`);
                if (!mesh) continue;
                let sx, sy, sz;
                if (Array.isArray(sp.scale) && sp.scale.length === 3)
                {
                    sx = sp.scale[0] * scTile;
                    sy = sp.scale[1] * scYTile;
                    sz = sp.scale[2] * scTile;
                }
                else if (Array.isArray(sp.scale))
                {
                    const u = rng.range(sp.scale[0], sp.scale[1]);
                    sx = u * scTile; sy = u * scYTile; sz = u * scTile;
                }
                else
                {
                    const u = Number(sp.scale ?? 10);
                    sx = u * scTile; sy = u * scYTile; sz = u * scTile;
                }
                const wx = tile.cx + sp.x * scTile;
                const wz = tile.cz + sp.z * scTile;
                const yaw = sampleYaw(sp, rng);
                const localH = Math.max(0.5, mesh.bounds.maxY - mesh.bounds.minY);
                const seatY = sp.baseY != null ? sp.baseY : this.sampleChannels(wx, wz).h;
                const wy = seatY - mesh.bounds.minY * sy - localH * sy * (sp.embed ?? 0.0);
                // Keep exact local origin (0,0,0) for direct-placed pieces so cantilever/overhang stems stay anchored precisely!
                const rad = Math.max(
                    (mesh.bounds.maxX - mesh.bounds.minX) * sx,
                    (mesh.bounds.maxZ - mesh.bounds.minZ) * sz
                ) * 0.5;
                list.push({
                    mesh, wx, wz, scale: Math.max(sx, sy, sz), sx, sy, sz, yaw, slot: tile.slot,
                    presetId: sp.presetId, model: mat4TRS(wx, wy, wz, yaw, sx, sy, sz),
                    nrmMat: mat3RotY(yaw, sx, sy, sz),
                    tint: sp.tint || [1, 1, 1], tintAmt: sp.tintAmt ?? 0.0,
                    matchTerrain: sp.matchTerrainPalette ? 0.90 : 0.0,
                    rockA: tp.palette?.rockA || preset.palette?.rockA || [0.46, 0.24, 0.14],
                    rockB: tp.palette?.rockB || preset.palette?.rockB || [0.78, 0.48, 0.28],
                    fineCol: tp.palette?.fine || preset.palette?.fine || [0.80, 0.60, 0.38]
                });
                placed.push([wx, wz, rad * 0.45]);
            }

            // 1. Place anchored hero formations immediately (matches reference composition on Maps 1–9)
            for (const sp of specs)
            {
                if (!sp.anchor) continue;
                const mesh = bakedBySlotKey.get(`${tile.slot}:${sp.presetId}`);
                if (!mesh) continue;
                const localH = Math.max(0.5, mesh.bounds.maxY - mesh.bounds.minY);
                const cx = (mesh.bounds.minX + mesh.bounds.maxX) * 0.5;
                const cz = (mesh.bounds.minZ + mesh.bounds.maxZ) * 0.5;
                const radLocal = Math.max(mesh.bounds.maxX - mesh.bounds.minX, mesh.bounds.maxZ - mesh.bounds.minZ) * 0.5;
                const a = tileAnchors[sp.anchor] || [tile.cx, tile.cz];
                const wx = a[0] + (sp.offset?.[0] || 0) * scTile;
                const wz = a[1] + (sp.offset?.[1] || 0) * scTile;
                const scale = rng.range(sp.scale[0], sp.scale[1]) * scTile;
                const yaw = sampleYaw(sp, rng);
                const s = this.sampleChannels(wx, wz);
                const sL = this.sampleChannels(wx - radLocal * scale * 0.6, wz);
                const sR = this.sampleChannels(wx + radLocal * scale * 0.6, wz);
                const seatY = sp.presetId === 'r2-natural-stone-bridge'
                    ? Math.max(sL.h, sR.h) - localH * scale * 0.56
                    : Math.min(s.h, (sL.h + sR.h) * 0.5);
                const wy = seatY - mesh.bounds.minY * scale - localH * scale * (sp.embed ?? 0.22);
                const c = Math.cos(yaw) * scale, sn = Math.sin(yaw) * scale;
                const tx = wx - (cx * c + cz * sn);
                const tz = wz - (-cx * sn + cz * c);
                list.push({
                    mesh, wx, wz, scale, yaw, cx, cz, slot: tile.slot, embed: sp.embed ?? 0.22,
                    presetId: sp.presetId, model: mat4TRS(tx, wy, tz, yaw, scale),
                    nrmMat: mat3RotY(yaw), tint: sp.tint || [1, 1, 1], tintAmt: sp.tintAmt ?? 0.0,
                    matchTerrain: sp.matchTerrainPalette ? 0.90 : 0.0,
                    rockA: tp.palette?.rockA || preset.palette?.rockA || [0.46, 0.24, 0.14],
                    rockB: tp.palette?.rockB || preset.palette?.rockB || [0.78, 0.48, 0.28],
                    fineCol: tp.palette?.fine || preset.palette?.fine || [0.80, 0.60, 0.38]
                });
                placed.push([wx, wz, radLocal * scale * 0.72]);
            }

            // 2. Place channel-driven secondary formations STRICTLY from post-erosion GPU channels (NO random scatter!)
            if (ct.erodedReady)
            {
                const stride = this.gridMode === '1x1' ? 56 : 36;
                const half = tile.span * 0.36;
                const cellStep = (half * 2) / (stride - 1);
                for (const sp of specs)
                {
                    if (sp.anchor || sp.x != null || !sp.role) continue;
                    const mesh = bakedBySlotKey.get(`${tile.slot}:${sp.presetId}`);
                    if (!mesh) continue;
                    const localH = Math.max(0.5, mesh.bounds.maxY - mesh.bounds.minY);
                    const cx = (mesh.bounds.minX + mesh.bounds.maxX) * 0.5;
                    const cz = (mesh.bounds.minZ + mesh.bounds.maxZ) * 0.5;
                    const radLocal = Math.max(mesh.bounds.maxX - mesh.bounds.minX, mesh.bounds.maxZ - mesh.bounds.minZ) * 0.5;

                    const candidates = [];
                    for (let gz = 0; gz < stride; gz++)
                    {
                        for (let gx = 0; gx < stride; gx++)
                        {
                            const jx = (hash01(gx, gz, ctx.seed ^ 0x41) - 0.5) * cellStep * 0.45;
                            const jz = (hash01(gx, gz, ctx.seed ^ 0x82) - 0.5) * cellStep * 0.45;
                            const wx = tile.cx - half + gx * cellStep + jx;
                            const wz = tile.cz - half + gz * cellStep + jz;
                            if (Math.hypot(wx - tile.cx, wz - tile.cz) > tile.span * 0.34) continue;
                            const s = this.sampleChannels(wx, wz);
                            const hn = (s.h - ct.minH) / spanH;
                            const sc = this._scoreChannelRole(sp.role, s, hn);
                            if (sc > 0.15)
                            {
                                candidates.push({ wx, wz, h: s.h, score: sc + hash01(gx, gz, ctx.seed) * 0.18 });
                            }
                        }
                    }
                    candidates.sort((a, b) => b.score - a.score);

                    let made = 0;
                    for (const cand of candidates)
                    {
                        if (made >= sp.count) break;
                        const scale = rng.range(sp.scale[0], sp.scale[1]) * scTile;
                        const myR = radLocal * scale * 0.78;
                        if (this._minRoadDist(cand.wx, cand.wz) < Math.max((sp.minRoadDist ?? 28) * scTile, myR * 0.65)) continue;
                        let bad = false;
                        if (sp.minAnchorDist)
                        {
                            for (const [ax, az] of anchorCoords)
                            {
                                if (Math.hypot(cand.wx - ax, cand.wz - az) < sp.minAnchorDist * scTile) { bad = true; break; }
                            }
                        }
                        if (bad) continue;
                        for (const [px, pz, pr] of placed)
                        {
                            if (Math.hypot(cand.wx - px, cand.wz - pz) < Math.max(38 * scTile, (myR + pr) * 1.15)) { bad = true; break; }
                        }
                        if (bad) continue;
                        const yaw = rng.float() * Math.PI * 2;
                        const wy = cand.h - mesh.bounds.minY * scale - localH * scale * (sp.embed ?? 0.30);
                        const c = Math.cos(yaw) * scale, sn = Math.sin(yaw) * scale;
                        const tx = cand.wx - (cx * c + cz * sn);
                        const tz = cand.wz - (-cx * sn + cz * c);
                        list.push({
                            mesh, wx: cand.wx, wz: cand.wz, scale, yaw, cx, cz, slot: tile.slot, embed: sp.embed ?? 0.30,
                            presetId: sp.presetId, model: mat4TRS(tx, wy, tz, yaw, scale),
                            nrmMat: mat3RotY(yaw), tint: sp.tint || [1, 1, 1], tintAmt: sp.tintAmt ?? 0.0,
                            matchTerrain: 0.0,
                            rockA: tp.palette?.rockA || preset.palette?.rockA || [0.46, 0.24, 0.14],
                            rockB: tp.palette?.rockB || preset.palette?.rockB || [0.78, 0.48, 0.28],
                            fineCol: tp.palette?.fine || preset.palette?.fine || [0.80, 0.60, 0.38]
                        });
                        placed.push([cand.wx, cand.wz, myR]);
                        made++;
                    }
                }
            }
        }
        this.activeRockInstances = list;
    }

    _accumulateRockSimSteps(dw, dr)
    {
        if (!this.rockErosionEnabled || (dw <= 0 && dr <= 0)) return false;
        const preset = DESERT_CANYON_PRESETS[this.mapIndex];
        const contexts = this._activeTileRockContexts(preset, this.seed);
        let readyForSync = false;
        for (const ctx of contexts)
        {
            if (this.tileLocks?.[ctx.tile.slot]) continue;
            if (!Array.isArray(ctx.preset.rockSpecs) || ctx.preset.rockSpecs.length === 0) continue;
            const sim = this.tileRockSim[ctx.tile.slot];
            if (!sim) continue;
            sim.liveW = Math.min(60, sim.liveW + dw);
            sim.liveR = Math.min(44, sim.liveR + dr);
            if ((sim.liveW - sim.bakedW) >= 4 || (sim.liveR - sim.bakedR) >= 3) readyForSync = true;
        }
        return readyForSync;
    }

    _syncRock2ToSimulation(force = false)
    {
        if (!this.rockErosionEnabled) return;
        if (!force && this.rockPool.isBusy()) return;
        const preset = DESERT_CANYON_PRESETS[this.mapIndex];
        const contexts = this._activeTileRockContexts(preset, this.seed);
        let needBake = false;
        for (const ctx of contexts)
        {
            if (this.tileLocks?.[ctx.tile.slot]) continue;
            if (!Array.isArray(ctx.preset.rockSpecs) || ctx.preset.rockSpecs.length === 0) continue;
            const sim = this.tileRockSim[ctx.tile.slot];
            if (!sim) continue;
            if (Math.round(sim.liveW) > sim.bakedW || Math.round(sim.liveR) > sim.bakedR)
            {
                needBake = true;
                break;
            }
        }
        if (needBake)
        {
            this._dispatchRock2Bakes(preset, this.seed, this.loadToken, true, false);
        }
    }

    _flushPendingTalusToGpu()
    {
        if (!this.pendingTalusDeposits || this.pendingTalusDeposits.length === 0) return;
        const ch = this.channels;
        if (!ch || ch.res !== this.gpu.gridRes) { this.pendingTalusDeposits.length = 0; return; }
        const R = ch.res;
        const half = this.worldSpan * 0.5;
        const step = this.worldSpan / (R - 1);
        const deposits = this.pendingTalusDeposits.splice(0, this.pendingTalusDeposits.length);
        let minX = R, maxX = -1, minZ = R, maxZ = -1;
        for (const dep of deposits)
        {
            const rCells = Math.ceil(dep.radius / step);
            const cx = Math.round((dep.wx + half) / step);
            const cz = Math.round((dep.wz + half) / step);
            const x0 = Math.max(1, cx - rCells), x1 = Math.min(R - 2, cx + rCells);
            const z0 = Math.max(1, cz - rCells), z1 = Math.min(R - 2, cz + rCells);
            const invR2 = 1 / Math.max(1e-4, dep.radius * dep.radius);
            for (let z = z0; z <= z1; z++)
            {
                const dz = (-half + z * step) - dep.wz;
                for (let x = x0; x <= x1; x++)
                {
                    const dx = (-half + x * step) - dep.wx;
                    const d2 = (dx * dx + dz * dz) * invR2;
                    if (d2 >= 1.0) continue;
                    const i = z * R + x;
                    // Respect erosion mask lock & avoid dumping loose talus into deep active river thalweg
                    if (this.userMaskBytes && this.userMaskBytes[i] > 220) continue;
                    if (ch.water[i] > 2.2) continue;
                    const w = (1 - d2) * (1 - d2);
                    // Ring-biased debris apron around overhang/arch drip perimeter & pier base
                    const ring = 0.55 + 0.45 * Smoothstep(0.10, 0.55, d2);
                    ch.coarse[i] += dep.depthM * w * ring;
                    if (x < minX) minX = x; if (x > maxX) maxX = x;
                    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
                }
            }
        }
        if (maxX < minX || maxZ < minZ) return;
        const bw = maxX - minX + 1, bh = maxZ - minZ + 1;
        const patch = new Float32Array(bw * bh * 4);
        for (let rz = 0; rz < bh; rz++)
        {
            const gz = minZ + rz;
            for (let rx = 0; rx < bw; rx++)
            {
                const gi = gz * R + (minX + rx);
                const po = (rz * bw + rx) * 4;
                patch[po] = ch.bed[gi];
                patch[po + 1] = ch.coarse[gi];
                patch[po + 2] = ch.fine[gi];
                patch[po + 3] = ch.water[gi];
            }
        }
        const gl = this.gl;
        for (const tex of this.gpu.terrainTex)
        {
            if (!tex) continue;
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, minX, minZ, bw, bh, gl.RGBA, gl.FLOAT, patch);
        }
        gl.bindTexture(gl.TEXTURE_2D, null);
    }

    _dispatchUnifiedSdf(preset, seed)
    {
        this.unifiedSdfTile = null;
        this._unifiedSdfErodeAccum = { w: 0, r: 0, t: 0, h: 0 };
        if (!this.unifiedSdf) return;
        const contexts = this._activeTileRockContexts(preset, seed);
        const match = contexts.find(ctx => Boolean(ctx.preset.unifiedSdfPresetId));
        if (!match)
        {
            this.unifiedSdf.clear();
            return;
        }
        const scTile = match.tile.span / WORLD_SPAN_M;
        const baseScale = match.preset.unifiedSdfScale || 20.0;
        const off = match.preset.unifiedSdfOffset || [0, 0, 0];
        const worldOffset = [match.tile.cx + off[0] * scTile, off[1] || 0, match.tile.cz + off[2] * scTile];
        const worldScale = baseScale * scTile;

        if (!this.unifiedSdf.gpuSupported)
        {
            // Rare fallback for WebGL2 contexts without RGBA16F 3D FBO support: enqueue single QEF mesh of the same stack
            this.unifiedSdf.clear();
            this._enqueueUnifiedSdfQefFallback(match, worldScale, worldOffset);
            return;
        }

        const doc = buildDesertRock2Document(match.preset.unifiedSdfPresetId, match.seed, 'plain');
        const bounds = match.preset.unifiedSdfPresetId === 'r2-gorge-unified-sdf' ? GORGE_UNIFIED_BOUNDS_LOCAL : null;
        this.unifiedSdf.setQuality(this.unifiedSdfQuality);
        const ok = this.unifiedSdf.loadDocument(doc, bounds, worldScale, worldOffset);
        if (!ok)
        {
            this.unifiedSdf.clear();
            this._enqueueUnifiedSdfQefFallback(match, worldScale, worldOffset);
            return;
        }
        this.unifiedSdfTile = { slot: match.tile.slot, preset: match.preset, seed: match.seed };
        // Kick off a generous first slice batch so #12 appears quickly without frame stalls
        this.unifiedSdf.stepBake(Math.max(12, this.unifiedSdf.quality.slicesPerFrame));
    }

    _enqueueUnifiedSdfQefFallback(ctx, worldScale, worldOffset)
    {
        const token = this.loadToken;
        const presetId = ctx.preset.unifiedSdfPresetId;
        const rSeed = ctx.seed;
        const res = 76;
        const cacheKey = `${presetId}:${rSeed}:plain:${res}:0:0:0`;
        this.rocksTotal = Math.max(this.rocksTotal, 1);
        this.rocksPending++;
        this.rockPool.bake({
            presetId,
            seed: rSeed,
            weatheringMode: 'plain',
            resolution: res,
            windSteps: 0,
            rainSteps: 0,
            simParams: this._snapshotRockSimParams(),
            resetSession: true,
            affinityKey: `${presetId}:${rSeed}`
        }).then((out) =>
        {
            if (token !== this.loadToken || !out) return;
            const mesh = this._uploadRock2Mesh(out);
            mesh._cacheKey = cacheKey;
            const pal = ctx.preset.palette || {};
            this.activeRockInstances.push({
                mesh, wx: worldOffset[0], wz: worldOffset[2], scale: worldScale,
                sx: worldScale, sy: worldScale, sz: worldScale, yaw: 0, slot: ctx.tile.slot,
                presetId, model: mat4TRS(worldOffset[0], worldOffset[1], worldOffset[2], 0, worldScale, worldScale, worldScale),
                nrmMat: mat3RotY(0, worldScale, worldScale, worldScale),
                tint: [1, 1, 1], tintAmt: 0.0, matchTerrain: 0.92,
                rockA: pal.rockA || [0.31, 0.15, 0.09],
                rockB: pal.rockB || [0.78, 0.49, 0.31],
                fineCol: pal.fine || [0.84, 0.70, 0.53]
            });
            this.rocksPending = Math.max(0, this.rocksPending - 1);
            this._updateRockErosionUi();
            this._updateStatusUi(true);
        }).catch(() => { this.rocksPending = Math.max(0, this.rocksPending - 1); });
    }

    _stepUnifiedSdfErosion(dw, dr, dt = 0, dh = 0, force = false)
    {
        if (!this.rockErosionEnabled || !this.unifiedSdf || !this.unifiedSdf.ready || !this.unifiedSdfTile) return;
        const locked = Boolean(this.tileLocks?.[this.unifiedSdfTile.slot]);
        if (locked) return;
        const acc = this._unifiedSdfErodeAccum;
        acc.w += dw; acc.r += dr; acc.t += dt; acc.h += dh;
        const total = acc.w + acc.r + acc.t + acc.h;
        if (!force && total < 0.50) return;
        const steps = force ? Math.max(1, Math.min(8, Math.round(total))) : Math.max(1, Math.min(4, Math.ceil(total)));
        if (steps <= 0) return;
        const p = this.gpu.params;
        const wAz = (p.windAzimuth ?? 28) * DEG2RAD;
        const norm = Math.max(0.5, total);
        this.unifiedSdf.stepErosion(steps, {
            terrainTex: this.gpu.terrainTex[this.gpu.terrainIdx],
            guideTex: this.guideTex,
            span: this.worldSpan,
            gridRes: this.gpu.gridRes,
            windDirXZ: [Math.sin(wAz), Math.cos(wAz)],
            windRate: (acc.w / norm) * (p.windErosionRate ?? 1.15),
            rainRate: (acc.r / norm) * (p.rainIntensity ?? 0.72),
            thermalRate: (acc.t / norm) * 0.85,
            waterRate: ((acc.h + acc.r * 0.5) / norm) * 1.15,
            hardness: p.rockHardness ?? 0.50,
            strataStrength: p.strataStrength ?? 0.92,
            strataFreq: p.strataFreq ?? 9.8,
            seed: this.unifiedSdfTile.seed || this.seed,
            tileLocked: false
        });
        acc.w = 0; acc.r = 0; acc.t = 0; acc.h = 0;
    }

    erodeRock2Meshes(deltaWind = 6, deltaRain = 4)
    {
        if (!this.rockErosionEnabled) return;
        this._accumulateRockSimSteps(deltaWind, deltaRain);
        this._syncRock2ToSimulation(true);
        this._stepUnifiedSdfErosion(deltaWind * 0.55, deltaRain * 0.55, 0.25, deltaRain * 0.45, true);
        this._updateRockErosionUi();
    }

    _updateRockErosionUi()
    {
        const badge = document.getElementById('dc-rock-erosion-badge');
        const stats = document.getElementById('dc-rock-erosion-stats');
        let maxW = 0, maxR = 0, totalM3 = 0;
        for (const sim of this.tileRockSim)
        {
            maxW = Math.max(maxW, Math.round(sim.bakedW));
            maxR = Math.max(maxR, Math.round(sim.bakedR));
            for (const v of sim.erodedM3.values()) totalM3 += v;
        }
        const hasUni = Boolean(this.unifiedSdf && (this.unifiedSdf.ready || this.unifiedSdf.baking) && this.unifiedSdfTile);
        if (badge)
        {
            if (hasUni && this.unifiedSdf.baking) badge.textContent = `BAKE ${Math.round(this.unifiedSdf.progress * 100)}%`;
            else if (hasUni) badge.textContent = this.rockErosionEnabled ? `1 SDF · ${this.unifiedSdf.stats.erodeOps}E` : '1 SDF · LOCK';
            else if (!this.rockErosionEnabled) badge.textContent = 'OFF';
            else badge.textContent = this.rocksPending > 0 ? `SYNC (${this.rocksPending})` : `${maxW}W · ${maxR}R`;
        }
        if (stats)
        {
            if (hasUni)
            {
                const st = this.unifiedSdf.stats;
                stats.textContent = this.unifiedSdf.baking
                    ? `Baking 1 unified stacked-rock 3D SDF (${st.resLabel}) · ${Math.round(this.unifiedSdf.progress * 100)}%`
                    : `1 unified SDF (${st.resLabel}) · ${st.layers} layers / ${st.blocks} rocks · ${st.windSteps}W · ${st.rainSteps}R · ${st.waterSteps}H`;
            }
            else
            {
                const n3d = this.activeRockInstances.length;
                const nEmb = this.embeddedRockCount || 0;
                stats.textContent = `${n3d} coupled 3D · ${nEmb} embedded · ${totalM3.toFixed(0)} m³ SDF eroded`;
            }
        }
    }

    loadMap(index, seed, snapCamera = false)
    {
        this.mapIndex = Clamp(index | 0, 0, DESERT_CANYON_PRESETS.length - 1);
        const preset = DESERT_CANYON_PRESETS[this.mapIndex];
        this.seed = Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : preset.defaultSeed;
        this.lightingKey = preset.defaultLighting;
        this.livePlaying = false;
        this.phasePaused = false;
        this.lastStepReadback = 0;
        this.loadToken++;
        const token = this.loadToken;
        this.initBed = null;
        this.tileRockSim = Array.from({ length: 4 }, () => ({ bakedW: 8, bakedR: 4, liveW: 8, liveR: 4, erodedM3: new Map() }));
        this.pendingTalusDeposits = [];

        this._buildInitialTerrain(preset, this.seed);
        this._queueErosionPhases(preset);
        this._dispatchRock2Bakes(preset, this.seed, token, false, true);
        this._dispatchUnifiedSdf(preset, this.seed);
        this._setCameraFromPreset('hero', snapCamera);
        this._renderMapListActive();
        this._syncControlsUi();
        this._updateRockErosionUi();
        this._updateStatusUi();
    }

    enqueueExtraErosion(mode, steps, extraParams = {})
    {
        this.phasePaused = false;
        const labels = {
            hydraulic: '+Hydraulic',
            wind: '+Wind Erosion',
            water: '+2.5D Water',
            thermal: '+Thermal Talus',
            snow: '+Snow Settling'
        };
        if (mode === 'snow') this.snowAmount = Math.min(1.0, this.snowAmount + 0.45);
        this.phaseQueue.push({ mode, label: labels[mode] || mode, steps, remaining: steps, params: extraParams });
        this.totalPlanSteps += steps;
        this.activePhaseLabel = this.phaseQueue[0]?.label || labels[mode];
        // Also erode unlocked 3D Rock Formation 2.0 SDF meshes (overhangs, bridges, arches) in the background worker pool!
        if (this.rockErosionEnabled && (mode === 'wind' || mode === 'hydraulic' || mode === 'water' || mode === 'thermal'))
        {
            if (mode === 'wind' || mode === 'hydraulic') this.erodeRock2Meshes(mode === 'wind' ? 6 : 2, mode === 'hydraulic' ? 4 : 1);
            else this._stepUnifiedSdfErosion(0, mode === 'water' ? 0.5 : 0.2, mode === 'thermal' ? 2.5 : 0.1, mode === 'water' ? 3.0 : 0, true);
        }
        this._updateStatusUi();
    }

    _setCameraMode(mode)
    {
        const next = (mode === 'fly') ? 'fly' : 'orbit';
        if (next !== this.cameraMode)
        {
            if (next === 'fly')
            {
                // Exact lossless pose transfer: Orbit (target, yaw, pitch, dist) -> Fly (eye, flyYaw, flyPitch)
                const eye = [
                    this.target[0] + Math.cos(this.pitch) * Math.sin(this.yaw) * this.dist,
                    this.target[1] + Math.sin(this.pitch) * this.dist,
                    this.target[2] + Math.cos(this.pitch) * Math.cos(this.yaw) * this.dist
                ];
                this.flyPos = [...eye];
                this.goalFlyPos = [...eye];
                this.flyYaw = this.yaw;
                this.goalFlyYaw = this.yaw;
                this.flyPitch = Clamp(-this.pitch, -1.45, 1.45);
                this.goalFlyPitch = this.flyPitch;
            }
            else
            {
                // Exact lossless pose transfer: Fly (eye, flyYaw, flyPitch) -> Orbit (target, yaw, pitch, dist)
                const cp = Math.cos(this.flyPitch);
                const fwd = [-cp * Math.sin(this.flyYaw), Math.sin(this.flyPitch), -cp * Math.cos(this.flyYaw)];
                const d = Clamp(this.dist, 40, 1200);
                const tgt = [this.flyPos[0] + fwd[0] * d, this.flyPos[1] + fwd[1] * d, this.flyPos[2] + fwd[2] * d];
                this.target = [...tgt];
                this.goalTarget = [...tgt];
                this.yaw = this.flyYaw;
                this.goalYaw = this.flyYaw;
                this.pitch = Clamp(-this.flyPitch, -1.25, 1.42);
                this.goalPitch = this.pitch;
                this.dist = d;
                this.goalDist = d;
            }
            this.cameraMode = next;
        }
        this.keys.clear();
        this.dragging = null;
        this.rmbDown = false;
        this._syncCameraModeUi();
    }

    _syncCameraModeUi()
    {
        const isFly = this.cameraMode === 'fly';
        document.querySelectorAll('[data-cam-mode]').forEach(b => b.classList.toggle('is-active', b.dataset.camMode === this.cameraMode));
        const hint = document.getElementById('dc-cam-hint');
        if (hint)
        {
            hint.textContent = isFly
                ? `Fly (Unreal) · Drag look · WASD move · Q/E down/up · Shift boost · RMB+Scroll speed (${Math.round(this.flySpeed)} m/s) · C switch`
                : 'Orbit · Left-drag rotate · Right/Shift-drag pan · Scroll zoom · (WASD disabled in Orbit) · C switch to Fly';
        }
    }

    _getCameraPose()
    {
        if (this.cameraMode === 'fly')
        {
            const cp = Math.cos(this.flyPitch);
            const fwd = [-cp * Math.sin(this.flyYaw), Math.sin(this.flyPitch), -cp * Math.cos(this.flyYaw)];
            const eye = [...this.flyPos];
            const look = [eye[0] + fwd[0] * 100, eye[1] + fwd[1] * 100, eye[2] + fwd[2] * 100];
            return { eye, look };
        }
        const eye = [
            this.target[0] + Math.cos(this.pitch) * Math.sin(this.yaw) * this.dist,
            this.target[1] + Math.sin(this.pitch) * this.dist,
            this.target[2] + Math.cos(this.pitch) * Math.cos(this.yaw) * this.dist
        ];
        return { eye, look: [...this.target] };
    }

    _setCameraFromPreset(key, snap = false)
    {
        const preset = DESERT_CANYON_PRESETS[this.mapIndex];
        let p = preset.cameras[key] || preset.cameras.hero;
        if (this.gridMode !== '1x1')
        {
            const layout = this.gridLayout;
            const t0 = layout.tiles[0];
            const gorgeTile = layout.tiles.find(t => this.gridSlots[t.slot] === 'overhanging-water-gorge');
            const sc0 = t0.span / WORLD_SPAN_M;
            if (key === 'hero')
            {
                p = this.gridMode === '2x2'
                    ? { pos: [-540, 520, 820], target: [20, 38, -60] }
                    : { pos: [-190, 290, 610], target: [95, 42, 18] };
            }
            else if (key === 'seam')
            {
                const sz = this.gridMode === '2x2' ? t0.cz + 68 * sc0 : 68;
                p = { pos: [-175, 118, sz + 245], target: [115, 30, sz - 6] };
            }
            else if (key === 'cave')
            {
                const gt = gorgeTile || layout.tiles[Math.min(1, layout.tiles.length - 1)];
                const gsc = gt.span / WORLD_SPAN_M;
                p = {
                    pos: [gt.cx + 36 * gsc, 22, gt.cz - 20 * gsc],
                    target: [gt.cx + 235 * gsc, 42, gt.cz + 34 * gsc]
                };
            }
            else if (key === 'ground')
            {
                const base = preset.cameras.ground || preset.cameras.hero;
                p = {
                    pos: [t0.cx + base.pos[0] * sc0, base.pos[1], t0.cz + base.pos[2] * sc0],
                    target: [t0.cx + base.target[0] * sc0, base.target[1], t0.cz + base.target[2] * sc0]
                };
            }
            else if (key === 'aerial')
            {
                p = { pos: [this.worldSpan * 0.36, this.worldSpan * 0.44, this.worldSpan * 0.48], target: [0, 36, 0] };
            }
            else if (key === 'falloff')
            {
                p = { pos: [this.worldSpan * 0.72, this.worldSpan * 0.38, this.worldSpan * 0.68], target: [0, 24, 0] };
            }
        }
        else if (key === 'cave')
        {
            p = preset.cameras.cave || preset.cameras.ground || preset.cameras.hero;
        }
        else if (key === 'seam')
        {
            p = preset.cameras.aerial || preset.cameras.hero;
        }
        this.cameraPreset = key;
        const gh = this.sampleChannels(p.pos[0], p.pos[2]).h;
        const minClear = (key === 'ground' || key === 'cave') ? 8 : 14;
        const py = Math.max(p.pos[1], gh + minClear);
        const dx = p.pos[0] - p.target[0];
        const dy = py - p.target[1];
        const dz = p.pos[2] - p.target[2];
        const d = Math.max(10, Math.hypot(dx, dy, dz));
        const orbitYaw = Math.atan2(dx, dz);
        const orbitPitch = Clamp(Math.asin(Clamp(dy / d, -0.95, 0.95)), -1.25, 1.42);
        this.goalTarget = [...p.target];
        this.goalDist = d;
        this.goalYaw = orbitYaw;
        this.goalPitch = orbitPitch;
        // Keep Fly (Unreal) goals synchronized so switching presets works cleanly in either camera mode
        this.goalFlyPos = [p.pos[0], py, p.pos[2]];
        this.goalFlyYaw = orbitYaw;
        this.goalFlyPitch = Clamp(-orbitPitch, -1.45, 1.45);
        if (snap)
        {
            this.target = [...this.goalTarget];
            this.dist = this.goalDist;
            this.yaw = this.goalYaw;
            this.pitch = this.goalPitch;
            this.flyPos = [...this.goalFlyPos];
            this.flyYaw = this.goalFlyYaw;
            this.flyPitch = this.goalFlyPitch;
        }
        document.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('is-active', b.dataset.cam === key));
    }

    _stepCamera(dt)
    {
        const k = 1 - Math.exp(-dt * 12);
        if (this.cameraMode === 'fly')
        {
            // Unreal-style eye-centered 3D Fly mode ONLY (orbit pivot is completely inactive)
            const boost = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) ? 2.8 : 1.0;
            const speed = this.flySpeed * boost * dt;
            const cp = Math.cos(this.goalFlyPitch);
            const fx = -cp * Math.sin(this.goalFlyYaw);
            const fy = Math.sin(this.goalFlyPitch);
            const fz = -cp * Math.cos(this.goalFlyYaw);
            const rx = Math.cos(this.goalFlyYaw);
            const rz = -Math.sin(this.goalFlyYaw);
            if (this.keys.has('KeyW')) { this.goalFlyPos[0] += fx * speed; this.goalFlyPos[1] += fy * speed; this.goalFlyPos[2] += fz * speed; }
            if (this.keys.has('KeyS')) { this.goalFlyPos[0] -= fx * speed; this.goalFlyPos[1] -= fy * speed; this.goalFlyPos[2] -= fz * speed; }
            if (this.keys.has('KeyD')) { this.goalFlyPos[0] += rx * speed; this.goalFlyPos[2] += rz * speed; }
            if (this.keys.has('KeyA')) { this.goalFlyPos[0] -= rx * speed; this.goalFlyPos[2] -= rz * speed; }
            if (this.keys.has('KeyE')) this.goalFlyPos[1] += speed;
            if (this.keys.has('KeyQ')) this.goalFlyPos[1] -= speed;

            for (let i = 0; i < 3; i++) this.flyPos[i] += (this.goalFlyPos[i] - this.flyPos[i]) * k;
            this.flyYaw += (this.goalFlyYaw - this.flyYaw) * k;
            this.flyPitch += (this.goalFlyPitch - this.flyPitch) * k;
            return;
        }
        // Pure Orbit mode ONLY (WASD/QE disabled so rotation & fly never compete!)
        for (let i = 0; i < 3; i++) this.target[i] += (this.goalTarget[i] - this.target[i]) * k;
        this.yaw += (this.goalYaw - this.yaw) * k;
        this.pitch += (this.goalPitch - this.pitch) * k;
        this.dist += (this.goalDist - this.dist) * k;
    }

    _stepSimulationBudget()
    {
        const isSoft = this.gpu._isSoftwareGl;
        const budget = isSoft ? 1 : (this.gridRes >= 2048 ? 1 : this.gridRes >= 1024 ? 3 : this.gridRes >= 512 ? 6 : 12);
        let ran = 0;
        let finishedQueue = false;
        while (ran < budget && this.phaseQueue.length > 0 && !this.phasePaused)
        {
            const ph = this.phaseQueue[0];
            this.activePhaseLabel = ph.label;
            this._applyPhaseMode(ph.mode, ph.params || {});
            const take = Math.min(ph.remaining, budget - ran);
            if (ph.mode === 'thermal')
            {
                this.gpu.stepThermalTalusOnly(take);
            }
            else
            {
                this.gpu.stepSimulation(take, { suppressSeasonalClimate: true });
            }
            if (ph.mode === 'wind')
            {
                this._accumulateRockSimSteps(take * 0.14, 0);
                this._stepUnifiedSdfErosion(take * 0.10, 0, 0, 0);
            }
            else if (ph.mode === 'hydraulic' || ph.mode === 'water')
            {
                this._accumulateRockSimSteps(0, take * 0.08);
                this._stepUnifiedSdfErosion(0, ph.mode === 'hydraulic' ? take * 0.07 : 0, 0, ph.mode === 'water' ? take * 0.12 : take * 0.05);
            }
            else if (ph.mode === 'thermal')
            {
                this._accumulateRockSimSteps(take * 0.05, take * 0.04);
                this._stepUnifiedSdfErosion(0, 0, take * 0.08, 0);
            }
            ph.remaining -= take;
            this.donePlanSteps += take;
            ran += take;
            if (ph.remaining <= 0)
            {
                this.phaseQueue.shift();
                if (this.phaseQueue.length === 0) finishedQueue = true;
            }
        }
        if (finishedQueue)
        {
            this.activePhaseLabel = 'Ready';
            this._syncFromGpu(true);
            this._syncRock2ToSimulation(true);
            this._updateStatusUi(true);
        }
        else if (ran > 0)
        {
            this._updateStatusUi(false);
        }
        else if (this.livePlaying)
        {
            if (!this._hasAnyLiveAgent())
            {
                this.livePlaying = false;
                this.activePhaseLabel = 'Select 1+ agent to play';
                this._updateStatusUi(true);
                return;
            }
            this._applyLiveAgents();
            const liveTake = isSoft ? 1 : (this.gridRes >= 2048 ? 1 : 2);
            const onlyThermal = this.liveAgents.thermal && !this.liveAgents.hydraulic && !this.liveAgents.water && !this.liveAgents.wind && !this.liveAgents.snow && !this.liveAgents.chemical;
            if (onlyThermal && typeof this.gpu.stepThermalTalusOnly === 'function')
            {
                this.gpu.stepThermalTalusOnly(liveTake);
            }
            else
            {
                this.gpu.stepSimulation(liveTake, { suppressSeasonalClimate: true });
            }
            // Co-simulate 3D Rock 2.0 formations live with zero blocking gl.readPixels:
            // ROCK2_VERT animates pending wind/rain recession & foot tracking immediately on the GPU every frame,
            // and once enough steps accumulate an idle worker incrementally steps Rock2RealtimeSimulator's 3D SDF!
            const dw = (this.liveAgents.wind ? 0.16 : 0) + (this.liveAgents.thermal ? 0.05 : 0);
            const dr = ((this.liveAgents.hydraulic || this.liveAgents.water || this.liveAgents.chemical) ? 0.10 : 0) + (this.liveAgents.thermal ? 0.04 : 0);
            if (this._accumulateRockSimSteps(liveTake * dw, liveTake * dr))
            {
                this._syncRock2ToSimulation(false);
            }
            this._stepUnifiedSdfErosion(
                this.liveAgents.wind ? liveTake * 0.26 : 0,
                (this.liveAgents.hydraulic || this.liveAgents.chemical) ? liveTake * 0.18 : 0,
                this.liveAgents.thermal ? liveTake * 0.14 : 0,
                (this.liveAgents.water || this.liveAgents.hydraulic) ? liveTake * 0.24 : 0
            );
            this.activePhaseLabel = `Live · ${this._getActiveLiveAgentNames().join(' + ')}`;
            this._updateStatusUi(false);
        }
    }

    _rebuildWindVisuals(resetParticles = false)
    {
        if (!this.windVisuals || !this.channels) return;
        if (!this.showWindStreamlines && !this.showWindChips)
        {
            this._windVisualsDirty = true;
            return;
        }
        const p = this.gpu.params;
        const useVd = Boolean(this.vecDispRgba && this.vecDispRes > 1 && (this.overhangParams.enabled || this.hasManualSculpt));
        this.windVisuals.rebuild(this.channels, {
            ...p,
            windPhase: this.gpu.windPhase ?? (this.gpu.stepCount || 0) * 0.65,
            vecDisp: useVd ? this.vecDispRgba : null,
            vecDispRes: useVd ? this.vecDispRes : 0,
        }, resetParticles);
        this._windVisualsDirty = false;
        this._lastWindRebuildMs = performance.now();
    }

    _frame(now)
    {
        const dt = Math.min(0.05, (now - this.lastFrame) * 0.001);
        this.lastFrame = now;
        this._stepCamera(dt);
        if (this.unifiedSdf && this.unifiedSdf.baking)
        {
            const still = this.unifiedSdf.stepBake();
            if (!still)
            {
                this._updateRockErosionUi();
                this._updateStatusUi(true);
            }
            else
            {
                this._updateStatusUi(false);
            }
        }
        this._stepSimulationBudget();
        if (this._overhangDirty && now - this._lastOverhangRebuildMs >= 55)
        {
            this._rebuildOverhangField(false);
            this._windVisualsDirty = true;
        }
        if (this._windVisualsDirty && (this.showWindStreamlines || this.showWindChips) && now - this._lastWindRebuildMs >= 90)
        {
            this._rebuildWindVisuals(false);
        }
        if (this.windVisuals && this.showWindChips)
        {
            const windActive = (this.phaseQueue[0]?.mode === 'wind' && !this.phasePaused) || (this.livePlaying && this.liveAgents.wind);
            this.windVisuals.step(dt, {
                windActive,
                windSpeed: this.gpu.params.windSpeed ?? 0.65,
                windAbrasion: this.gpu.params.windAbrasion ?? 0.95,
            });
        }
        this._render((now - this.startTime) * 0.001);
    }

    _render(timeSec)
    {
        const gl = this.gl;
        const W = this.canvas.width, H = this.canvas.height;
        const preset = DESERT_CANYON_PRESETS[this.mapIndex];
        const lt = LIGHTING_PRESETS[this.lightingKey] || LIGHTING_PRESETS.golden;
        const sunDir = this._sunDir();
        const activePal = this._getActivePalette(preset);
        const plainAlbedo = this.viewMode === 0
            ? (activePal?.plainAlbedo || preset.plainAlbedo || [0.35, 0.22, 0.14])
            : [0.06, 0.065, 0.075];
        const isWarmErg = preset.materialTheme === 6 || preset.materialTheme === 9;
        // Exact sunColor & hemisphere ambient matching TERRAIN_RENDER_FRAG for a 0-seam perimeter join
        const terrainSunLin = isWarmErg ? [2.48, 2.16, 1.82] : [2.35, 2.20, 1.98];
        let groundAmb = isWarmErg ? [0.145, 0.095, 0.108] : [0.18, 0.15, 0.13];
        if (activePal && (isWarmErg || preset.materialTheme === 5) && (activePal.oasisMode ?? 1.0) > 1.5 && activePal.fine)
        {
            const f = activePal.fine;
            groundAmb = [
                0.045 * 0.28 + (f[0] * 0.22 + 0.02) * 0.72,
                0.052 * 0.28 + (f[1] * 0.22 + 0.018) * 0.72,
                0.068 * 0.28 + (f[2] * 0.22 + 0.024) * 0.72
            ];
        }
        const skyAmb = isWarmErg ? [0.28, 0.33, 0.48] : [0.36, 0.44, 0.56];

        const pose = this._getCameraPose();
        const eye = pose.eye;
        const lookTarget = pose.look;
        const prevEyeY = eye[1];
        if (Math.hypot(eye[0], eye[2]) < this.worldSpan * 0.56)
        {
            const sEye = this.sampleChannels(eye[0], eye[2]);
            eye[1] = Math.max(eye[1], sEye.h + sEye.water + 1.5);
        }
        else
        {
            eye[1] = Math.max(eye[1], 1.8);
        }
        if (this.cameraMode === 'fly' && eye[1] !== prevEyeY)
        {
            lookTarget[1] += (eye[1] - prevEyeY);
        }

        const proj = mat4Perspective(48 * DEG2RAD, W / Math.max(1, H), 1.5, 36000);
        const view = mat4LookAt(eye, lookTarget);
        const viewProj = mat4Mul(proj, view);
        const invViewProj = mat4Invert(viewProj);
        this._lastInvViewProj = invViewProj;
        this._lastEye = eye;

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, W, H);
        gl.clearColor(lt.skyH[0], lt.skyH[1], lt.skyH[2], 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        // 1. Sky dome
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
        gl.useProgram(this.progSky);
        gl.bindVertexArray(this.emptyVao);
        gl.uniformMatrix4fv(gl.getUniformLocation(this.progSky, 'uInvViewProj'), false, invViewProj);
        gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uCameraPos'), eye);
        gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uSunDir'), sunDir);
        gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uSkyZ'), this.viewMode === 0 ? lt.skyZ : [0.06, 0.07, 0.09]);
        gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uSkyH'), this.viewMode === 0 ? lt.skyH : [0.11, 0.12, 0.14]);
        gl.uniform3fv(gl.getUniformLocation(this.progSky, 'uFogLin'), this.viewMode === 0 ? lt.fogLin : [0.05, 0.055, 0.065]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // 2. Infinite outer desert backdrop — vast 3D mega-dune horizon for erg presets (closed Chebyshev annulus), flat plain otherwise
        const outerFogLin = this.viewMode === 0 ? lt.fogLin : [0.05, 0.055, 0.065];
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        if (preset.vastDuneHorizon && this.horizonMesh)
        {
            gl.useProgram(this.progHorizon);
            gl.bindVertexArray(this.horizonMesh.vao);
            gl.uniformMatrix4fv(gl.getUniformLocation(this.progHorizon, 'uViewProj'), false, viewProj);
            gl.uniform1f(gl.getUniformLocation(this.progHorizon, 'uSpan'), this.worldSpan);
            gl.uniform1f(gl.getUniformLocation(this.progHorizon, 'uAmp'), 240.0);
            gl.uniform3fv(gl.getUniformLocation(this.progHorizon, 'uCameraPos'), eye);
            gl.uniform3fv(gl.getUniformLocation(this.progHorizon, 'uSunDir'), sunDir);
            gl.uniform3fv(gl.getUniformLocation(this.progHorizon, 'uSunLin'), terrainSunLin);
            gl.uniform3fv(gl.getUniformLocation(this.progHorizon, 'uSkyAmb'), skyAmb);
            gl.uniform3fv(gl.getUniformLocation(this.progHorizon, 'uPlainAlbedo'), plainAlbedo);
            gl.uniform3fv(gl.getUniformLocation(this.progHorizon, 'uFogLin'), outerFogLin);
            gl.drawElements(gl.TRIANGLES, this.horizonMesh.count, gl.UNSIGNED_SHORT, 0);
            gl.bindVertexArray(null);
        }
        else
        {
            gl.useProgram(this.progPlain);
            gl.bindVertexArray(this.emptyVao);
            gl.uniformMatrix4fv(gl.getUniformLocation(this.progPlain, 'uViewProj'), false, viewProj);
            gl.uniform1f(gl.getUniformLocation(this.progPlain, 'uRadius'), 12000);
            gl.uniform3fv(gl.getUniformLocation(this.progPlain, 'uCameraPos'), eye);
            gl.uniform3fv(gl.getUniformLocation(this.progPlain, 'uSunDir'), sunDir);
            gl.uniform3fv(gl.getUniformLocation(this.progPlain, 'uSunLin'), terrainSunLin);
            gl.uniform3fv(gl.getUniformLocation(this.progPlain, 'uSkyAmb'), skyAmb);
            gl.uniform3fv(gl.getUniformLocation(this.progPlain, 'uPlainAlbedo'), plainAlbedo);
            gl.uniform3fv(gl.getUniformLocation(this.progPlain, 'uFogLin'), outerFogLin);
            gl.uniform1f(gl.getUniformLocation(this.progPlain, 'uSpan'), this.worldSpan);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

        // 3. REAL GpuErosionEngine5079 terrain (single or unified multi-landscape grid)
        this.gpu.params.showWater = this.showWater;
        this.gpu.params.waterLayerEnabled = this.showWater;
        this.gpu.params.showSnow = this.showSnow;
        this.gpu.params.showOutcrops = this.showCalvedRocks;
        this.gpu.params.showParticles = this.showParticles;
        const useVd = Boolean(this.vecDispTex && this.vecDispRes > 1 && (this.overhangParams.enabled || this.hasManualSculpt));
        const brushCode = this.brushMode === 'push' ? 4
            : this.brushMode === 'pull' ? 5
            : this.brushMode === 'smooth' ? 6
            : this.brushMode === 'mask-lock' ? 7
            : this.brushMode === 'mask-unlock' ? 8
            : 0;
        const brushLocal = (brushCode > 0 && this.brushHover)
            ? [this.brushHover.x, this.brushHover.z, this.brushRadius, brushCode]
            : null;
        this.gpu.renderTerrain(viewProj, eye, sunDir, timeSec, {}, {
            viewMode: this.viewMode,
            showWater: this.showWater,
            fogEnabled: false,
            worldHorizon: this.viewMode === 0 ? lt.fogLin : [0.05, 0.055, 0.065],
            edgeFalloff: [this.gridMode === '1x1' ? preset.falloff.inner : 0.84, this.gridMode === '1x1' ? preset.falloff.outer : 0.98, this.gridMode === '1x1' ? 1.0 : 2.0],
            edgePlainCol: plainAlbedo,
            roadTex: this.roadTex,
            maskPreviewTex: this.guideTex,
            maskOverlay: this.showMaskOverlay,
            vecDispTex: useVd ? this.vecDispTex : null,
            maxMeshLod: this.gridRes >= 2048 ? 1536 : this.gridRes,
            brushLocal,
            palette: activePal,
            noFoliage: preset.noFoliage === true
        });

        // 3b. Single Unified GPU-Raymarched 3D SDF (Preset #12 stacked-rock gorge — 1 continuous SDF, zero facets, exact gl_FragDepth!)
        if (this.showRocks && this.unifiedSdf && this.unifiedSdf.ready && this.unifiedSdfTile)
        {
            const up = this.unifiedSdfTile.preset || preset;
            const pal = up.palette || preset.palette || {};
            this.unifiedSdf.render({
                viewProj,
                invViewProj,
                eye,
                sunDir,
                sunLin: terrainSunLin,
                groundAmb,
                skyAmb,
                rockA: pal.rockA || [0.075, 0.020, 0.009],
                rockB: pal.rockB || [0.57, 0.21, 0.075],
                fineCol: pal.fine || [0.68, 0.45, 0.25],
                terrainTex: this.gpu.terrainTex[this.gpu.terrainIdx],
                guideTex: this.guideTex,
                span: this.worldSpan,
                gridRes: this.gpu.gridRes,
                strataFreq: this.gpu.params.strataFreq ?? up.terrainParams?.strataFreq ?? 9.8,
                strataStrength: this.gpu.params.strataStrength ?? up.terrainParams?.strataStrength ?? 0.92,
                snowAmt: this.showSnow ? this.snowAmount : 0.0,
                maskOverlay: this.showMaskOverlay,
                tileLocked: Boolean(this.tileLocks?.[this.unifiedSdfTile.slot]),
                viewMode: this.viewMode
            });
        }

        // 4. REAL Wind- & Rain-Eroded Rock Formation 2.0 QEF meshes (overhang brows, cantilevers, bridges & sea arches)
        if (this.showRocks && this.viewMode === 0 && this.activeRockInstances.length > 0)
        {
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
            gl.useProgram(this.progRock2);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.gpu.terrainTex[this.gpu.terrainIdx]);
            gl.uniform1i(gl.getUniformLocation(this.progRock2, 'uTerrainTex'), 0);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.initTerrainTex);
            gl.uniform1i(gl.getUniformLocation(this.progRock2, 'uInitTerrainTex'), 1);
            gl.activeTexture(gl.TEXTURE2);
            gl.bindTexture(gl.TEXTURE_2D, this.guideTex);
            gl.uniform1i(gl.getUniformLocation(this.progRock2, 'uGuideTex'), 2);
            gl.uniformMatrix4fv(gl.getUniformLocation(this.progRock2, 'uViewProj'), false, viewProj);
            gl.uniform3fv(gl.getUniformLocation(this.progRock2, 'uCameraPos'), eye);
            gl.uniform3fv(gl.getUniformLocation(this.progRock2, 'uSunDir'), sunDir);
            gl.uniform3fv(gl.getUniformLocation(this.progRock2, 'uSunLin'), terrainSunLin);
            gl.uniform3fv(gl.getUniformLocation(this.progRock2, 'uGroundAmb'), groundAmb);
            gl.uniform3fv(gl.getUniformLocation(this.progRock2, 'uSkyAmb'), skyAmb);
            gl.uniform3fv(gl.getUniformLocation(this.progRock2, 'uFogLin'), lt.fogLin);
            gl.uniform1f(gl.getUniformLocation(this.progRock2, 'uSpan'), this.worldSpan);
            gl.uniform1f(gl.getUniformLocation(this.progRock2, 'uGridRes'), this.gpu.gridRes);
            gl.uniform1f(gl.getUniformLocation(this.progRock2, 'uStrataFreq'), preset.terrainParams.strataFreq ?? 9.5);
            gl.uniform1f(gl.getUniformLocation(this.progRock2, 'uSnowAmt'), this.showSnow ? this.snowAmount : 0.0);
            const wAz = (this.gpu.params.windAzimuth ?? 22) * DEG2RAD;
            gl.uniform2f(gl.getUniformLocation(this.progRock2, 'uWindDirXZ'), Math.sin(wAz), Math.cos(wAz));
            gl.uniform2f(gl.getUniformLocation(this.progRock2, 'uSimStrength'), this.gpu.params.windErosionRate ?? 1.0, this.gpu.params.erosionStrength ?? 0.75);
            gl.uniform1f(gl.getUniformLocation(this.progRock2, 'uMaskOverlay'), this.showMaskOverlay ? 1.0 : 0.0);
            gl.uniform1f(gl.getUniformLocation(this.progRock2, 'uCoupled'), this.rockErosionEnabled ? 1.0 : 0.0);

            const uModel = gl.getUniformLocation(this.progRock2, 'uModel');
            const uNrm = gl.getUniformLocation(this.progRock2, 'uNormalMat');
            const uTint = gl.getUniformLocation(this.progRock2, 'uTint');
            const uTintAmt = gl.getUniformLocation(this.progRock2, 'uTintAmt');
            const uRockA = gl.getUniformLocation(this.progRock2, 'uRockA');
            const uRockB = gl.getUniformLocation(this.progRock2, 'uRockB');
            const uFineCol = gl.getUniformLocation(this.progRock2, 'uFineCol');
            const uMatchTerrain = gl.getUniformLocation(this.progRock2, 'uMatchTerrain');
            const uBoundsY = gl.getUniformLocation(this.progRock2, 'uBoundsY');
            const uPendingErode = gl.getUniformLocation(this.progRock2, 'uPendingErode');
            const uTotalErode = gl.getUniformLocation(this.progRock2, 'uTotalErode');
            gl.enable(gl.CULL_FACE);
            gl.cullFace(gl.BACK);
            let lastVao = null;
            for (const inst of this.activeRockInstances)
            {
                if (inst.mesh.vao !== lastVao) { gl.bindVertexArray(inst.mesh.vao); lastVao = inst.mesh.vao; }
                const sim = this.tileRockSim[inst.slot ?? 0] || { bakedW: 0, bakedR: 0, liveW: 0, liveR: 0 };
                const meshW = inst.mesh._windSteps ?? sim.bakedW;
                const meshR = inst.mesh._rainSteps ?? sim.bakedR;
                const locked = Boolean(this.tileLocks?.[inst.slot ?? 0]);
                const pendW = (this.rockErosionEnabled && !locked) ? Math.max(0, sim.liveW - meshW) : 0;
                const pendR = (this.rockErosionEnabled && !locked) ? Math.max(0, sim.liveR - meshR) : 0;
                gl.uniformMatrix4fv(uModel, false, inst.model);
                gl.uniformMatrix3fv(uNrm, false, inst.nrmMat);
                gl.uniform3fv(uTint, inst.tint);
                gl.uniform1f(uTintAmt, inst.tintAmt);
                gl.uniform3fv(uRockA, inst.rockA || preset.palette?.rockA || [0.46, 0.24, 0.14]);
                gl.uniform3fv(uRockB, inst.rockB || preset.palette?.rockB || [0.78, 0.48, 0.28]);
                gl.uniform3fv(uFineCol, inst.fineCol || preset.palette?.fine || [0.80, 0.60, 0.38]);
                gl.uniform1f(uMatchTerrain, inst.matchTerrain ?? 0.0);
                gl.uniform2f(uBoundsY, inst.mesh.bounds?.minY ?? 0, inst.mesh.bounds?.maxY ?? 1);
                gl.uniform2f(uPendingErode, pendW, pendR);
                gl.uniform2f(uTotalErode, Math.max(0, sim.liveW - 8), Math.max(0, sim.liveR - 4));
                gl.drawElements(gl.TRIANGLES, inst.mesh.indexCount, gl.UNSIGNED_INT, 0);
            }
            gl.bindVertexArray(null);
            gl.activeTexture(gl.TEXTURE0);
        }

        // 5. Dedicated instanced 3D Oasis Date Palms, Shoreline Reeds & Sandstone Boulders (#10 & #13)
        if (this.oasisFoliage && this.oasisFoliage.ready && this.viewMode === 0 && preset.hasOasisFoliage && this.gridMode === '1x1')
        {
            const wAz = (this.gpu.params.windAzimuth ?? 164) * DEG2RAD;
            this.oasisFoliage.render({
                viewProj,
                eye,
                sunDir,
                sunLin: terrainSunLin,
                skyAmb,
                groundAmb,
                terrainTex: this.gpu.terrainTex[this.gpu.terrainIdx],
                worldSpan: this.worldSpan,
                gridRes: this.gpu.gridRes,
                timeSec,
                palette: activePal,
                windDirXZ: [Math.cos(wAz), Math.sin(wAz)],
                windSpeed: this.gpu.params.windSpeed ?? 0.72,
                showPalms: this.showPalms,
                showReeds: this.showReeds,
                showBoulders: this.showBoulders
            });
        }

        // 5b. Optional GrassSystem5079 oasis grass & particles (and optional RockCalving5079 when toggled on)
        if (this.showCalvedRocks && this.viewMode === 0 && this.phaseQueue.length === 0)
        {
            this.gpu.renderRocks(viewProj, eye, sunDir, timeSec, {}, { viewMode: 0, fogEnabled: false });
        }
        if (this.showGrass && this.viewMode === 0 && preset.showGrass)
        {
            this.gpu.renderGrass(viewProj, eye, sunDir, timeSec, {}, { viewMode: 0, fogEnabled: false });
        }
        if (this.windVisuals && (this.showWindStreamlines || this.showWindChips))
        {
            const windActive = (this.phaseQueue[0]?.mode === 'wind' && !this.phasePaused) || (this.livePlaying && this.liveAgents.wind);
            this.windVisuals.render(viewProj, eye, sunDir, terrainSunLin, skyAmb, this.viewMode === 0 ? lt.fogLin : [0.05, 0.055, 0.065], timeSec, {
                showStreamlines: this.showWindStreamlines,
                showChips: this.showWindChips,
                streamOpacity: windActive ? 0.86 : 0.66,
                streamWidth: windActive ? 1.12 : 0.96,
            });
        }
        if (this.showParticles)
        {
            this.gpu.renderParticles(viewProj, eye, [0, 0], 0, this.worldSpan, this.worldSpan);
        }
        gl.bindVertexArray(null);
    }

    _exportObj()
    {
        const useVd = Boolean(this.vecDispRgba && this.vecDispRes > 1 && (this.overhangParams.enabled || this.hasManualSculpt));
        const stride = this.gridRes >= 2048 ? 4 : this.gridRes >= 1024 ? 2 : 1;
        const mesh = this.gpu.extractMeshForExport(stride, useVd ? this.vecDispRgba : null, useVd ? this.vecDispRes : 0);
        if (!mesh || !mesh.positions) return;
        const preset = DESERT_CANYON_PRESETS[this.mapIndex];
        const lines = [`# Frontier Terrain Studio v2 — ${preset.name} (seed ${this.seed})`];
        const p = mesh.positions;
        for (let i = 0; i < p.length; i += 3) lines.push(`v ${p[i].toFixed(3)} ${p[i + 1].toFixed(3)} ${p[i + 2].toFixed(3)}`);
        const idx = mesh.indices;
        for (let i = 0; i < idx.length; i += 3) lines.push(`f ${idx[i] + 1} ${idx[i + 1] + 1} ${idx[i + 2] + 1}`);
        const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${preset.id}_s${this.seed}.obj`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }

    _bindUi()
    {
        // Map dropdown (Project Zero .studio-select)
        const mapSel = document.getElementById('dc-map-select');
        const mapBadge = document.getElementById('dc-map-count-badge');
        if (mapBadge) mapBadge.textContent = `${DESERT_CANYON_PRESETS.length} Maps`;
        if (mapSel)
        {
            mapSel.textContent = '';
            DESERT_CANYON_PRESETS.forEach((p, idx) =>
            {
                const opt = document.createElement('option');
                opt.value = String(idx);
                opt.textContent = `${String(p.index).padStart(2, '0')} · ${p.name}`;
                mapSel.appendChild(opt);
            });
            mapSel.addEventListener('change', () =>
            {
                const idx = Clamp(Number(mapSel.value) || 0, 0, DESERT_CANYON_PRESETS.length - 1);
                this._openMapStandalone(idx);
            });
        }
        // Quick standalone map switcher (#11 S-Bend vs #12 Overhanging Gorge 1 SDF) for fast iteration
        document.querySelectorAll('[data-quick-map]').forEach(btn =>
        {
            btn.addEventListener('click', () =>
            {
                const id = btn.dataset.quickMap;
                const idx = DESERT_CANYON_PRESETS.findIndex(p => p.id === id || String(p.index) === id);
                if (idx >= 0) this._openMapStandalone(idx);
            });
        });
        // Unified 3D SDF volume resolution selector (Fast / HQ / Ultra)
        const sdfSel = document.getElementById('dc-sdf-quality');
        if (sdfSel)
        {
            sdfSel.value = this.unifiedSdfQuality;
            sdfSel.addEventListener('change', () =>
            {
                const q = UNIFIED_SDF_QUALITIES[sdfSel.value] ? sdfSel.value : 'hq';
                if (q === this.unifiedSdfQuality) return;
                this.unifiedSdfQuality = q;
                this._dispatchUnifiedSdf(DESERT_CANYON_PRESETS[this.mapIndex], this.seed);
                this._updateRockErosionUi();
                this._updateStatusUi(true);
            });
        }
        // Mutually exclusive camera mode toggle: Orbit vs Fly (Unreal)
        document.querySelectorAll('[data-cam-mode]').forEach(btn =>
        {
            btn.addEventListener('click', () => this._setCameraMode(btn.dataset.camMode));
        });
        this._syncCameraModeUi();

        const seedIn = document.getElementById('dc-seed');
        seedIn?.addEventListener('change', () =>
        {
            const v = Math.max(1, Math.floor(Number(seedIn.value) || 1));
            this.loadMap(this.mapIndex, v, false);
        });
        document.getElementById('dc-seed-rand')?.addEventListener('click', () =>
        {
            this.loadMap(this.mapIndex, 1000 + Math.floor(Math.random() * 89999), false);
        });

        // Resolution dropdown + Project Zero pill slider (commits on release so dragging doesn't freeze on 4K)
        const resLabels = {
            256: '256 × 256 · Fast Preview',
            512: '512 × 512 · Standard HQ',
            768: '768 × 768 · Crisp Detail',
            1024: '1024 × 1024 · Ultra 1K',
            2048: '2048 × 2048 · Extreme 2K',
            4096: '4096 × 4096 · Master 4K',
        };
        const resSel = document.getElementById('dc-res-select');
        const resSlider = document.getElementById('dc-res-slider');
        if (resSel)
        {
            resSel.textContent = '';
            for (const r of this.resOptions)
            {
                const opt = document.createElement('option');
                opt.value = String(r);
                opt.textContent = resLabels[r] || `${r} × ${r}`;
                resSel.appendChild(opt);
            }
            resSel.addEventListener('change', () =>
            {
                const r = Number(resSel.value);
                this._applyResolution(r);
            });
        }
        if (resSlider)
        {
            resSlider.min = '0';
            resSlider.max = String(Math.max(0, this.resOptions.length - 1));
            resSlider.step = '1';
            resSlider.addEventListener('input', () =>
            {
                const idx = Clamp(Math.round(Number(resSlider.value)), 0, this.resOptions.length - 1);
                this._syncResolutionUi(this.resOptions[idx], true);
            });
            resSlider.addEventListener('change', () =>
            {
                const idx = Clamp(Math.round(Number(resSlider.value)), 0, this.resOptions.length - 1);
                this._applyResolution(this.resOptions[idx]);
            });
        }

        // Helper binding Project Zero .pill-range + .value-pill numeric input pair
        const bindPillSlider = (rangeId, numId, { scale = 1, decimals = 2, onValue }) =>
        {
            const range = document.getElementById(rangeId);
            const num = document.getElementById(numId);
            if (!range) return;
            const min = Number(range.min);
            const max = Number(range.max);
            const emit = (raw) =>
            {
                const v = Clamp(raw, min, max);
                range.value = String(v);
                syncRangeFill(range);
                if (num)
                {
                    const disp = v * scale;
                    num.value = decimals === 0 ? String(Math.round(disp)) : disp.toFixed(decimals);
                }
                onValue(v);
            };
            range.addEventListener('input', () => emit(parseFloat(range.value)));
            num?.addEventListener('change', () =>
            {
                const parsed = parseFloat(num.value);
                if (Number.isFinite(parsed)) emit(parsed / scale);
                else emit(parseFloat(range.value));
            });
        };

        // 3D Canyon Walls (Push / Pull) controls
        const ohTog = document.getElementById('dc-tog-overhang');
        ohTog?.addEventListener('change', () =>
        {
            this.overhangParams.enabled = ohTog.checked;
            const badge = document.getElementById('dc-oh-badge');
            if (badge) badge.textContent = ohTog.checked ? 'ON' : 'OFF';
            if (this.overhangField && this.vecDispRgba)
            {
                combineOverhangFields(this.vecDispRgba, this.overhangField.procDisp, this.overhangSculpt, this.overhangParams.enabled);
                this._uploadOverhangTex(null);
                this._overhangDirty = ohTog.checked;
                this._windVisualsDirty = true;
            }
        });
        const bindOh = (id, key, decimals = 1) => bindPillSlider(id, `${id}-num`, {
            decimals,
            onValue: (v) => { this.overhangParams[key] = v; this._overhangDirty = true; }
        });
        bindOh('dc-oh-strength', 'strength', 2);
        bindOh('dc-oh-top', 'topProtrude', 1);
        bindOh('dc-oh-mid', 'midRecess', 1);
        bindOh('dc-oh-base', 'baseRecess', 1);
        bindOh('dc-oh-strata', 'strataLedge', 2);
        bindOh('dc-oh-noise', 'noiseScale', 2);

        document.querySelectorAll('[data-brush]').forEach(btn =>
        {
            btn.addEventListener('click', () =>
            {
                this.brushMode = btn.dataset.brush || 'orbit';
                if (this.brushMode === 'orbit') this.brushHover = null;
                this.canvas.classList.toggle('is-sculpting', this.brushMode !== 'orbit');
                this._syncControlsUi();
            });
        });
        bindPillSlider('dc-oh-brad', 'dc-oh-brad-num', { decimals: 0, onValue: (v) => { this.brushRadius = v; } });
        bindPillSlider('dc-oh-bstr', 'dc-oh-bstr-num', { decimals: 1, onValue: (v) => { this.brushStrength = v; } });

        document.getElementById('dc-oh-reset-sculpt')?.addEventListener('click', () =>
        {
            if (this.overhangSculpt && this.overhangField && this.vecDispRgba)
            {
                this.overhangSculpt.fill(0);
                this.hasManualSculpt = false;
                combineOverhangFields(this.vecDispRgba, this.overhangField.procDisp, this.overhangSculpt, this.overhangParams.enabled);
                this._uploadOverhangTex(null);
                this._windVisualsDirty = true;
            }
        });
        document.getElementById('dc-oh-sync')?.addEventListener('click', () =>
        {
            this._syncFromGpu(true);
            this._updateStatusUi(true);
        });
        document.getElementById('dc-oh-reset-proc')?.addEventListener('click', () =>
        {
            const preset = DESERT_CANYON_PRESETS[this.mapIndex];
            this.overhangParams = getPresetOverhangDefaults(preset.id);
            this._rebuildOverhangField(false);
            this._windVisualsDirty = true;
            this._syncControlsUi();
        });

        document.querySelectorAll('[data-erode]').forEach(btn =>
        {
            btn.addEventListener('click', () =>
            {
                const mode = btn.dataset.erode;
                if (mode === 'reset') { this.loadMap(this.mapIndex, this.seed, false); return; }
                const steps = mode === 'thermal' ? 18 : mode === 'water' ? 35 : mode === 'snow' ? 45 : mode === 'wind' ? 80 : 70;
                const extra = mode === 'water'
                    ? { lakeRetention: 0.88, headwaterFlow: 0.70, evaporation: 0.10 }
                    : mode === 'wind'
                        ? { windShiftMode: 1, windShiftRange: 42 }
                        : {};
                this.enqueueExtraErosion(mode, steps, extra);
            });
        });

        document.getElementById('dc-channel-view')?.addEventListener('change', (ev) =>
        {
            this.viewMode = Number(ev.target.value) || 0;
            this._syncControlsUi();
        });

        document.getElementById('dc-weather-select')?.addEventListener('change', (ev) =>
        {
            const wm = ev.target.value;
            if (wm === this.weatheringMode) return;
            this.weatheringMode = wm;
            this._dispatchRock2Bakes(DESERT_CANYON_PRESETS[this.mapIndex], this.seed, this.loadToken, true);
            this._syncControlsUi();
            this._updateStatusUi();
        });

        const rockErTog = document.getElementById('dc-tog-rock-erosion');
        rockErTog?.addEventListener('change', () =>
        {
            this.rockErosionEnabled = rockErTog.checked;
            this._dispatchRock2Bakes(DESERT_CANYON_PRESETS[this.mapIndex], this.seed, this.loadToken, true);
            this._updateRockErosionUi();
            this._updateStatusUi();
        });
        document.getElementById('dc-rock-erode-now')?.addEventListener('click', () =>
        {
            if (!this.rockErosionEnabled)
            {
                this.rockErosionEnabled = true;
                if (rockErTog) rockErTog.checked = true;
            }
            this.erodeRock2Meshes(8, 5);
        });

        const bindToggle = (id, prop) =>
        {
            const el = document.getElementById(id);
            if (!el) return;
            el.checked = Boolean(this[prop]);
            el.addEventListener('change', () => { this[prop] = el.checked; });
        };
        bindToggle('dc-tog-water', 'showWater');
        bindToggle('dc-tog-snow', 'showSnow');
        bindToggle('dc-tog-rocks', 'showRocks');
        bindToggle('dc-tog-calved', 'showCalvedRocks');
        bindToggle('dc-tog-grass', 'showGrass');
        bindToggle('dc-tog-particles', 'showParticles');
        bindToggle('dc-tog-mask-overlay', 'showMaskOverlay');

        // Multi-landscape grid mode (1x1 / 2x1 / 2x2 = 4 landscapes simulated as 1 unified GPU terrain)
        document.querySelectorAll('[data-grid-mode]').forEach(btn =>
        {
            btn.addEventListener('click', () =>
            {
                this._setGridMode(btn.dataset.gridMode);
            });
        });

        // Non-uniform rock surface relief: preset dropdown + 8 multi-select chips + strength slider
        const relSel = document.getElementById('dc-relief-preset');
        if (relSel)
        {
            relSel.textContent = '';
            for (const rp of RELIEF_PRESETS)
            {
                const opt = document.createElement('option');
                opt.value = rp.id;
                opt.textContent = rp.label;
                relSel.appendChild(opt);
            }
            const customOpt = document.createElement('option');
            customOpt.value = 'custom';
            customOpt.textContent = 'Custom Mix (Multi-Select)';
            relSel.appendChild(customOpt);
            relSel.addEventListener('change', () =>
            {
                if (relSel.value === 'custom') return;
                this.reliefConfig = createDefaultReliefConfig(relSel.value);
                this._reliefDirty = false;
                this._renderReliefUi();
                this._reapplyRelief(false);
            });
        }
        const relLayersEl = document.getElementById('dc-relief-layers');
        if (relLayersEl)
        {
            relLayersEl.textContent = '';
            for (const layer of RELIEF_LAYERS)
            {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'dc-relief-chip';
                btn.dataset.reliefLayer = layer.id;
                btn.title = layer.hint;
                const dot = document.createElement('span');
                dot.className = 'dc-relief-dot';
                const lbl = document.createElement('span');
                lbl.textContent = layer.short;
                btn.appendChild(dot);
                btn.appendChild(lbl);
                btn.addEventListener('click', () =>
                {
                    this.reliefConfig.enabled[layer.id] = !this.reliefConfig.enabled[layer.id];
                    this.reliefConfig.presetId = matchReliefPreset(this.reliefConfig.enabled);
                    const onCount = RELIEF_LAYERS.filter(l => this.reliefConfig.enabled[l.id]).length;
                    if (onCount > 0 && this.reliefConfig.strength <= 0.01) this.reliefConfig.strength = 1.0;
                    this._reliefDirty = true;
                    this._renderReliefUi();
                });
                relLayersEl.appendChild(btn);
            }
        }
        const relStr = document.getElementById('dc-relief-strength');
        const relNum = document.getElementById('dc-relief-strength-num');
        const setRelStrength = (val) =>
        {
            const v = Clamp(Number(val) || 0, 0, 2.5);
            this.reliefConfig.strength = v;
            if (relStr) { relStr.value = String(v); syncRangeFill(relStr); }
            if (relNum) relNum.value = v.toFixed(2);
            this._reliefDirty = true;
            this._renderReliefUi();
        };
        if (relStr) relStr.addEventListener('input', () => setRelStrength(relStr.value));
        if (relNum) relNum.addEventListener('change', () => setRelStrength(relNum.value));
        document.getElementById('dc-relief-apply')?.addEventListener('click', () =>
        {
            this._reliefDirty = false;
            this._renderReliefUi();
            this._reapplyRelief(false);
        });
        document.getElementById('dc-relief-reerode')?.addEventListener('click', () =>
        {
            this._reliefDirty = false;
            this._renderReliefUi();
            this._reapplyRelief(true);
        });

        // Erosion masking quick side/pattern buttons
        document.querySelectorAll('[data-mask-pat]').forEach(btn =>
        {
            btn.addEventListener('click', () =>
            {
                this._applyMaskPattern(btn.dataset.maskPat);
            });
        });
        const bindWindTog = (id, prop) =>
        {
            const el = document.getElementById(id);
            if (!el) return;
            el.checked = Boolean(this[prop]);
            el.addEventListener('change', () =>
            {
                this[prop] = el.checked;
                if (this[prop]) this._rebuildWindVisuals(prop === 'showWindChips' && !this.windVisuals?._seeded);
            });
        };
        bindWindTog('dc-tog-streamlines', 'showWindStreamlines');
        bindWindTog('dc-tog-windchips', 'showWindChips');

        bindPillSlider('dc-wind-az', 'dc-wind-az-num', {
            decimals: 0,
            onValue: (v) =>
            {
                this.gpu.params.windAzimuth = v;
                const c = windCompassFromAzimuth(v);
                const lbl = document.getElementById('dc-wind-az-val');
                if (lbl) lbl.textContent = `from ${c.fromPoint}`;
                const bd = document.getElementById('dc-wind-dir-badge');
                if (bd) bd.textContent = `${Math.round(v)}°`;
                this._windVisualsDirty = true;
            }
        });
        bindPillSlider('dc-wind-spd', 'dc-wind-spd-num', {
            scale: 100, decimals: 0,
            onValue: (v) => { this.gpu.params.windSpeed = v; this._windVisualsDirty = true; }
        });
        bindPillSlider('dc-wind-abr', 'dc-wind-abr-num', {
            decimals: 2,
            onValue: (v) => { this.gpu.params.windAbrasion = v; this._windVisualsDirty = true; }
        });
        bindPillSlider('dc-wind-rate', 'dc-wind-rate-num', {
            decimals: 2,
            onValue: (v) => { this.gpu.params.windErosionRate = v; }
        });

        document.getElementById('dc-view-hardness-btn')?.addEventListener('click', () =>
        {
            this.viewMode = this.viewMode === 2 ? 0 : 2;
            const sel = document.getElementById('dc-channel-view');
            if (sel) sel.value = String(this.viewMode);
            this._syncControlsUi();
        });

        document.getElementById('dc-light-select')?.addEventListener('change', (ev) =>
        {
            this.lightingKey = ev.target.value;
        });

        // Sand Dunes & Oasis controls (12 global desert sand palettes + custom hex + 5 oasis types + 4 dune forms)
        const swatchBox = document.getElementById('dc-sand-swatches');
        if (swatchBox)
        {
            swatchBox.textContent = '';
            for (const sp of SAND_PALETTES)
            {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'dc-swatch';
                btn.dataset.sandPal = sp.id;
                btn.style.background = sp.swatchHex;
                btn.title = `${sp.name} (${sp.region})`;
                btn.setAttribute('aria-label', `${sp.name} — ${sp.region}`);
                btn.addEventListener('click', () =>
                {
                    this.sandPaletteId = sp.id;
                    this.sandCustomHex = sp.swatchHex;
                    if (DESERT_CANYON_PRESETS[this.mapIndex]?.id !== 'sand-dunes-oasis') this.sandPaletteOverride = true;
                    this._renderOasisUi();
                });
                swatchBox.appendChild(btn);
            }
        }
        document.getElementById('dc-sand-custom')?.addEventListener('input', (ev) =>
        {
            this.sandCustomHex = ev.target.value || '#e4b062';
            this.sandPaletteId = 'custom';
            if (DESERT_CANYON_PRESETS[this.mapIndex]?.id !== 'sand-dunes-oasis') this.sandPaletteOverride = true;
            this._renderOasisUi();
        });
        document.getElementById('dc-sand-reset')?.addEventListener('click', () =>
        {
            const cur = DESERT_CANYON_PRESETS[this.mapIndex];
            this.sandPaletteId = cur?.defaultSandPalette || 'sahara-gold';
            this.sandCustomHex = resolveSandPalette(this.sandPaletteId).swatchHex;
            this.sandPaletteOverride = false;
            this._renderOasisUi();
        });
        const rebuildOasisMap = () =>
        {
            const cur = DESERT_CANYON_PRESETS[this.mapIndex];
            if (cur?.id === 'sand-dunes-oasis')
            {
                this.loadMap(this.mapIndex, this.seed, false);
            }
            else
            {
                const idx13 = DESERT_CANYON_PRESETS.findIndex(p => p.id === 'sand-dunes-oasis');
                if (idx13 >= 0) this._openMapStandalone(idx13);
            }
        };
        const oasisSel = document.getElementById('dc-oasis-type');
        if (oasisSel)
        {
            oasisSel.textContent = '';
            for (const ot of OASIS_TYPES)
            {
                const opt = document.createElement('option');
                opt.value = ot.id;
                opt.textContent = ot.name;
                oasisSel.appendChild(opt);
            }
            oasisSel.addEventListener('change', () =>
            {
                this.oasisType = oasisSel.value;
                if (this.oasisType !== 'none' && this.oasisCount <= 0) this.oasisCount = 1;
                this._renderOasisUi();
                rebuildOasisMap();
            });
        }
        const duneSel = document.getElementById('dc-dune-style');
        if (duneSel)
        {
            duneSel.textContent = '';
            for (const ds of DUNE_STYLES)
            {
                const opt = document.createElement('option');
                opt.value = ds.id;
                opt.textContent = ds.name;
                duneSel.appendChild(opt);
            }
            duneSel.addEventListener('change', () =>
            {
                this.duneStyle = duneSel.value;
                this._renderOasisUi();
                rebuildOasisMap();
            });
        }
        document.querySelectorAll('[data-oasis-count]').forEach(btn =>
        {
            btn.addEventListener('click', () =>
            {
                const n = Clamp(Math.round(Number(btn.dataset.oasisCount) || 0), 0, 6);
                this.oasisCount = n;
                if (n > 0 && this.oasisType === 'none') this.oasisType = 'braided-channel';
                this._renderOasisUi();
                rebuildOasisMap();
            });
        });
        const oScaleR = document.getElementById('dc-oasis-scale');
        const oScaleN = document.getElementById('dc-oasis-scale-num');
        const applyOasisScale = (raw, commit) =>
        {
            this.oasisScale = Clamp(Number(raw) || 1.0, 0.60, 1.40);
            if (oScaleR) { oScaleR.value = String(this.oasisScale); syncRangeFill(oScaleR); }
            if (oScaleN) oScaleN.value = this.oasisScale.toFixed(2);
            if (commit && DESERT_CANYON_PRESETS[this.mapIndex]?.id === 'sand-dunes-oasis') rebuildOasisMap();
        };
        oScaleR?.addEventListener('input', () => applyOasisScale(oScaleR.value, false));
        oScaleR?.addEventListener('change', () => applyOasisScale(oScaleR.value, true));
        oScaleN?.addEventListener('change', () => applyOasisScale(oScaleN.value, true));
        document.getElementById('dc-tog-palms')?.addEventListener('change', (ev) => { this.showPalms = Boolean(ev.target.checked); });
        document.getElementById('dc-tog-reeds')?.addEventListener('change', (ev) => { this.showReeds = Boolean(ev.target.checked); });
        document.getElementById('dc-tog-boulders')?.addEventListener('change', (ev) => { this.showBoulders = Boolean(ev.target.checked); });

        document.querySelectorAll('[data-cam]').forEach(btn =>
        {
            btn.addEventListener('click', () => this._setCameraFromPreset(btn.dataset.cam, false));
        });

        document.getElementById('dc-open-studio')?.addEventListener('click', () =>
        {
            const p = DESERT_CANYON_PRESETS[this.mapIndex];
            window.open(`./index.html?desertPreset=${encodeURIComponent(p.id)}&seed=${this.seed}`, '_blank');
        });
        document.getElementById('dc-open-rock2')?.addEventListener('click', () =>
        {
            const p = DESERT_CANYON_PRESETS[this.mapIndex];
            window.open(`./index.html?ws=rock2&rock2Desert=${encodeURIComponent(p.heroRockId)}&seed=${this.seed}`, '_blank');
        });
        document.getElementById('dc-export-obj')?.addEventListener('click', () => this._exportObj());

        document.getElementById('dc-play-btn')?.addEventListener('click', () => this._togglePlayPause());
        const setAgent = (agent, enabled) =>
        {
            if (!(agent in this.liveAgents)) return;
            this.liveAgents[agent] = Boolean(enabled);
            if (!this._hasAnyLiveAgent() && this.livePlaying)
            {
                this.livePlaying = false;
                this.activePhaseLabel = 'Select 1+ agent to play';
            }
            this._syncLiveAgentsUi();
            this._updateStatusUi();
        };
        document.querySelectorAll('[data-live-agent]').forEach(btn =>
        {
            btn.addEventListener('click', () =>
            {
                const agent = btn.dataset.liveAgent;
                setAgent(agent, !this.liveAgents[agent]);
            });
        });
        document.querySelectorAll('[data-agent-switch]').forEach(inp =>
        {
            inp.addEventListener('change', () => setAgent(inp.dataset.agentSwitch, inp.checked));
        });
        document.getElementById('dc-toggle-drawer')?.addEventListener('click', () =>
        {
            document.getElementById('dc-drawer')?.classList.toggle('is-collapsed');
        });
    }

    _renderGridSlotsUi()
    {
        const spanMeta = document.getElementById('dc-grid-span-meta');
        if (spanMeta)
        {
            const nTiles = this.gridLayout.tiles.length;
            const spanTxt = this.worldSpan >= 1000 ? `${(this.worldSpan / 1000).toFixed(2)} km` : `${this.worldSpan} m`;
            spanMeta.textContent = `${spanTxt} · ${nTiles} ${nTiles === 1 ? 'tile' : 'tiles'}`;
        }
        document.querySelectorAll('[data-grid-mode]').forEach(b =>
        {
            b.classList.toggle('is-active', b.dataset.gridMode === this.gridMode);
        });
        const host = document.getElementById('dc-grid-slots');
        if (!host) return;
        host.textContent = '';
        for (const tile of this.gridLayout.tiles)
        {
            const row = document.createElement('div');
            row.className = 'dc-tile-row';

            const tag = document.createElement('span');
            tag.className = 'dc-tile-tag';
            tag.textContent = tile.label.split(' ')[0];
            tag.title = tile.label;

            const sel = document.createElement('select');
            sel.className = 'studio-select';
            sel.style.flex = '1';
            sel.style.minWidth = '0';
            for (const p of DESERT_CANYON_PRESETS)
            {
                const opt = document.createElement('option');
                opt.value = p.id;
                opt.textContent = `${String(p.index).padStart(2, '0')} · ${p.name}`;
                sel.appendChild(opt);
            }
            sel.value = this.gridSlots[tile.slot] || DEFAULT_GRID_SLOTS[tile.slot] || DESERT_CANYON_PRESETS[0].id;
            sel.addEventListener('change', () =>
            {
                const nextId = sel.value;
                this.gridSlots[tile.slot] = nextId;
                if (tile.slot === 0)
                {
                    const idx = DESERT_CANYON_PRESETS.findIndex(p => p.id === nextId);
                    if (idx >= 0) this.loadMap(idx, DESERT_CANYON_PRESETS[idx].defaultSeed, false);
                }
                else
                {
                    this.loadMap(this.mapIndex, this.seed, false);
                }
            });

            const lockBtn = document.createElement('button');
            lockBtn.type = 'button';
            const locked = Boolean(this.tileLocks[tile.slot]);
            lockBtn.className = `dc-lock-btn${locked ? ' is-locked' : ''}`;
            lockBtn.textContent = locked ? 'Locked' : 'Erode';
            lockBtn.title = locked
                ? 'Tile is protected (erosion mask locked). Click to allow erosion.'
                : 'Click to mask/freeze this tile so erosion only affects other tiles.';
            lockBtn.addEventListener('click', () =>
            {
                this.tileLocks[tile.slot] = !this.tileLocks[tile.slot];
                if (this.tileLocks.some(Boolean)) this.showMaskOverlay = true;
                this.userMaskBytes = buildUserErosionMask(this.gridRes, this.worldSpan, this.gridLayout, this.tileLocks, null, null);
                this._uploadMergedGuideTex();
                this._renderGridSlotsUi();
                this._syncControlsUi();
            });

            row.appendChild(tag);
            row.appendChild(sel);
            row.appendChild(lockBtn);
            host.appendChild(row);
        }
    }

    _renderReliefUi()
    {
        const onCount = RELIEF_LAYERS.filter(l => this.reliefConfig.enabled[l.id]).length;
        const badge = document.getElementById('dc-relief-badge');
        if (badge)
        {
            badge.textContent = this._reliefDirty ? `${onCount} ON · Apply` : `${onCount} ON`;
        }
        const relSel = document.getElementById('dc-relief-preset');
        if (relSel) relSel.value = this.reliefConfig.presetId || matchReliefPreset(this.reliefConfig.enabled);
        const relStr = document.getElementById('dc-relief-strength');
        const relNum = document.getElementById('dc-relief-strength-num');
        if (relStr) { relStr.value = String(this.reliefConfig.strength); syncRangeFill(relStr); }
        if (relNum) relNum.value = Number(this.reliefConfig.strength).toFixed(2);
        document.querySelectorAll('[data-relief-layer]').forEach(btn =>
        {
            btn.classList.toggle('is-on', Boolean(this.reliefConfig.enabled[btn.dataset.reliefLayer]));
        });
    }

    _renderMapListActive()
    {
        const p = DESERT_CANYON_PRESETS[this.mapIndex];
        const mapSel = document.getElementById('dc-map-select');
        if (mapSel) mapSel.value = String(this.mapIndex);
        const tagsEl = document.getElementById('dc-map-tags');
        if (tagsEl)
        {
            tagsEl.textContent = '';
            for (const tag of (p.tags || []))
            {
                const sp = document.createElement('span');
                sp.textContent = tag;
                tagsEl.appendChild(sp);
            }
        }
        const t = document.getElementById('dc-title');
        const s = document.getElementById('dc-subtitle');
        const si = document.getElementById('dc-seed');
        if (t) t.textContent = `${String(p.index).padStart(2, '0')} · ${p.name}`;
        if (s) s.textContent = p.subtitle;
        if (si) si.value = String(this.seed);
        document.querySelectorAll('[data-quick-map]').forEach(b =>
        {
            const active = this.gridMode === '1x1' && (b.dataset.quickMap === p.id || b.dataset.quickMap === String(p.index));
            b.classList.toggle('is-active', active);
        });
        const oasisPanel = document.getElementById('dc-oasis-panel');
        const reliefPanel = document.getElementById('dc-relief-panel');
        if (oasisPanel && (p.id === 'sand-dunes-oasis' || p.id === 'crescent-dunes-oasis')) oasisPanel.open = true;
        if (reliefPanel && p.id === 'sand-dunes-oasis') reliefPanel.open = false;
        this._renderOasisUi();
    }

    _renderOasisUi()
    {
        const p = DESERT_CANYON_PRESETS[this.mapIndex];
        const useSand = p?.id === 'sand-dunes-oasis' || this.sandPaletteOverride;
        const sp = resolveSandPalette(this.sandPaletteId, this.sandCustomHex);
        const badge = document.getElementById('dc-sand-pal-badge');
        if (badge) badge.textContent = useSand ? sp.name : 'Map Default';
        const reg = document.getElementById('dc-sand-pal-region');
        if (reg) reg.textContent = useSand ? sp.region : 'Click swatch to tint';
        document.querySelectorAll('[data-sand-pal]').forEach(btn =>
        {
            btn.classList.toggle('is-active', useSand && btn.dataset.sandPal === this.sandPaletteId);
        });
        const cIn = document.getElementById('dc-sand-custom');
        const cHex = document.getElementById('dc-sand-custom-hex');
        if (cIn && sp.swatchHex) cIn.value = sp.swatchHex;
        if (cHex && sp.swatchHex) cHex.textContent = sp.swatchHex.toUpperCase();
        const countMeta = document.getElementById('dc-oasis-count-meta');
        if (countMeta)
        {
            countMeta.textContent = this.oasisCount <= 0
                ? 'Pure sand sea'
                : `${this.oasisCount} ${this.oasisCount === 1 ? 'oasis' : 'oases'}`;
        }
        document.querySelectorAll('[data-oasis-count]').forEach(btn =>
        {
            btn.classList.toggle('is-active', Number(btn.dataset.oasisCount) === this.oasisCount);
        });
        const oSel = document.getElementById('dc-oasis-type');
        if (oSel) oSel.value = this.oasisType;
        const oDesc = document.getElementById('dc-oasis-desc');
        if (oDesc)
        {
            const meta = OASIS_TYPES.find(o => o.id === this.oasisType);
            oDesc.textContent = meta ? meta.desc : '';
        }
        const dSel = document.getElementById('dc-dune-style');
        if (dSel) dSel.value = this.duneStyle;
        const oScaleR = document.getElementById('dc-oasis-scale');
        const oScaleN = document.getElementById('dc-oasis-scale-num');
        if (oScaleR) { oScaleR.value = String(this.oasisScale); syncRangeFill(oScaleR); }
        if (oScaleN) oScaleN.value = this.oasisScale.toFixed(2);
    }

    _syncResolutionUi(displayRes = this.gridRes, previewing = false)
    {
        const idx = Math.max(0, this.resOptions.indexOf(displayRes));
        const resSel = document.getElementById('dc-res-select');
        const resSlider = document.getElementById('dc-res-slider');
        const resNum = document.getElementById('dc-res-num');
        const resMeta = document.getElementById('dc-res-meta');
        const resWarn = document.getElementById('dc-res-warn');
        if (resSel && !previewing) resSel.value = String(displayRes);
        if (resSlider)
        {
            resSlider.value = String(idx);
            syncRangeFill(resSlider);
        }
        if (resNum) resNum.value = String(displayRes);
        if (resMeta)
        {
            const mpp = this.worldSpan / Math.max(1, displayRes - 1);
            resMeta.textContent = `${mpp.toFixed(2)} m/px${previewing && displayRes !== this.gridRes ? ' · release to apply' : ''}`;
        }
        if (resWarn) resWarn.hidden = displayRes < 2048;
    }

    _syncControlsUi()
    {
        this._syncResolutionUi(this.gridRes, false);
        this._renderGridSlotsUi();
        this._renderReliefUi();
        const wSel = document.getElementById('dc-weather-select');
        if (wSel) wSel.value = this.weatheringMode;
        const lSel = document.getElementById('dc-light-select');
        if (lSel) lSel.value = this.lightingKey;
        document.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('is-active', b.dataset.cam === this.cameraPreset));
        document.querySelectorAll('[data-brush]').forEach(b => b.classList.toggle('is-active', b.dataset.brush === this.brushMode));
        const setChk = (id, v) => { const e = document.getElementById(id); if (e) e.checked = Boolean(v); };
        setChk('dc-tog-rock-erosion', this.rockErosionEnabled);
        this._updateRockErosionUi();
        setChk('dc-tog-mask-overlay', this.showMaskOverlay);
        setChk('dc-tog-streamlines', this.showWindStreamlines);
        setChk('dc-tog-windchips', this.showWindChips);
        setChk('dc-tog-particles', this.showParticles);
        setChk('dc-tog-grass', this.showGrass);
        setChk('dc-tog-palms', this.showPalms);
        setChk('dc-tog-reeds', this.showReeds);
        setChk('dc-tog-boulders', this.showBoulders);
        this._renderOasisUi();
        setChk('dc-tog-overhang', this.overhangParams.enabled);
        const ohBadge = document.getElementById('dc-oh-badge');
        if (ohBadge) ohBadge.textContent = this.overhangParams.enabled ? 'ON' : 'OFF';

        const setPill = (rangeId, numId, val, scale = 1, decimals = 2) =>
        {
            const r = document.getElementById(rangeId);
            const n = document.getElementById(numId);
            if (r) { r.value = String(val); syncRangeFill(r); }
            if (n)
            {
                const d = val * scale;
                n.value = decimals === 0 ? String(Math.round(d)) : d.toFixed(decimals);
            }
        };
        const oh = this.overhangParams;
        setPill('dc-oh-strength', 'dc-oh-strength-num', oh.strength, 1, 2);
        setPill('dc-oh-top', 'dc-oh-top-num', oh.topProtrude, 1, 1);
        setPill('dc-oh-mid', 'dc-oh-mid-num', oh.midRecess, 1, 1);
        setPill('dc-oh-base', 'dc-oh-base-num', oh.baseRecess, 1, 1);
        setPill('dc-oh-strata', 'dc-oh-strata-num', oh.strataLedge, 1, 2);
        setPill('dc-oh-noise', 'dc-oh-noise-num', oh.noiseScale, 1, 2);
        setPill('dc-oh-brad', 'dc-oh-brad-num', this.brushRadius, 1, 0);
        setPill('dc-oh-bstr', 'dc-oh-bstr-num', this.brushStrength, 1, 1);

        const p = this.gpu.params;
        const az = Number(p.windAzimuth ?? 28);
        const spd = Number(p.windSpeed ?? 0.65);
        const abr = Number(p.windAbrasion ?? 0.90);
        const wRate = Number(p.windErosionRate ?? 1.25);
        setPill('dc-wind-az', 'dc-wind-az-num', az, 1, 0);
        const azVal = document.getElementById('dc-wind-az-val');
        if (azVal) azVal.textContent = `from ${windCompassFromAzimuth(az).fromPoint}`;
        const wdBadge = document.getElementById('dc-wind-dir-badge');
        if (wdBadge) wdBadge.textContent = `${Math.round(az)}°`;
        setPill('dc-wind-spd', 'dc-wind-spd-num', spd, 100, 0);
        setPill('dc-wind-abr', 'dc-wind-abr-num', abr, 1, 2);
        setPill('dc-wind-rate', 'dc-wind-rate-num', wRate, 1, 2);
        this._syncLiveAgentsUi();
        const hBtn = document.getElementById('dc-view-hardness-btn');
        if (hBtn)
        {
            hBtn.classList.toggle('is-active', this.viewMode === 2);
            hBtn.textContent = this.viewMode === 2 ? 'Hardness View: ON' : 'View Layer Hardness';
        }
    }

    _renderStrataHardnessPanel()
    {
        const wrap = document.getElementById('dc-strata-list');
        if (!wrap) return;
        const p = this.gpu.params;
        const beds = Array.isArray(p.strataBeds) ? p.strataBeds : [];
        const baseM = Number(p.strataColumnBaseM ?? 0);
        wrap.textContent = '';
        if (!p.strataColumnEnabled || beds.length === 0)
        {
            const empty = document.createElement('div');
            empty.className = 'dc-hint';
            empty.textContent = 'Enable an authored strata map (e.g. Map 11) to tune per-layer hardness.';
            wrap.appendChild(empty);
            return;
        }
        // Compute bottom..top elevation for each bed, then display top-to-bottom (youngest/caprock on top)
        const ranges = [];
        let y = baseM;
        for (let i = 0; i < beds.length; i++)
        {
            const top = y + (Number(beds[i].thicknessM) || 10);
            ranges.push({ i, bed: beds[i], bot: Math.round(y), top: Math.round(top) });
            y = top;
        }
        for (let r = ranges.length - 1; r >= 0; r--)
        {
            const { i, bed, bot, top } = ranges[r];
            const row = document.createElement('div');
            row.className = 'dc-bed-row';
            const sw = document.createElement('span');
            sw.className = 'dc-bed-swatch';
            sw.style.background = bed.color || '#b87c52';
            const meta = document.createElement('div');
            meta.className = 'dc-bed-meta';
            const name = document.createElement('span');
            name.className = 'dc-bed-name';
            name.textContent = bed.label || `Layer ${i + 1}`;
            const elev = document.createElement('span');
            elev.className = 'dc-bed-elev';
            elev.textContent = `${bot}–${top}m · H ${Number(bed.hardness).toFixed(2)}`;
            meta.appendChild(name);
            meta.appendChild(elev);
            const slider = document.createElement('input');
            slider.type = 'range';
            slider.className = 'pill-range dc-bed-slider';
            slider.min = '0.08';
            slider.max = '0.98';
            slider.step = '0.02';
            slider.value = String(bed.hardness ?? 0.55);
            syncRangeFill(slider);
            slider.title = `Hardness for ${name.textContent} (soft = fast wind chipping & inward recess, hard = protruding ledge)`;
            slider.addEventListener('input', () =>
            {
                const nh = Clamp(Number(slider.value), 0.08, 0.98);
                syncRangeFill(slider);
                elev.textContent = `${bot}–${top}m · H ${nh.toFixed(2)}`;
                const cur = Array.isArray(this.gpu.params.strataBeds) ? this.gpu.params.strataBeds : [];
                this.gpu.params.strataBeds = cur.map((b, idx) => (idx === i ? { ...b, hardness: nh } : b));
                this.gpu._strataFastSig = null;
                this._overhangDirty = true;
                this._windVisualsDirty = true;
            });
            row.appendChild(sw);
            row.appendChild(meta);
            row.appendChild(slider);
            wrap.appendChild(row);
        }
    }

    _updateStatusUi(force = true)
    {
        if (!force)
        {
            const now = performance.now();
            if (now - this._lastStatusUiMs < 100) return;
            this._lastStatusUiMs = now;
        }
        else
        {
            this._lastStatusUiMs = performance.now();
        }
        const playBtn = document.getElementById('dc-play-btn');
        const bar = document.getElementById('dc-pill-fill');
        const txt = document.getElementById('dc-pill-text');
        const pct = this.totalPlanSteps > 0 ? Math.min(100, (this.donePlanSteps / this.totalPlanSteps) * 100) : 100;
        if (bar) bar.style.width = `${pct.toFixed(1)}%`;
        const isRunning = (this.phaseQueue.length > 0 && !this.phasePaused) || this.livePlaying;
        if (playBtn)
        {
            playBtn.textContent = isRunning ? '❚❚' : '▶';
            playBtn.classList.toggle('active', isRunning);
        }
        if (txt)
        {
            const phaseTxt = (this.phaseQueue.length > 0 && this.phasePaused)
                ? `Paused · ${this.phaseQueue[0].label}`
                : this.activePhaseLabel;
            const hasUni = Boolean(this.unifiedSdf && (this.unifiedSdf.ready || this.unifiedSdf.baking) && this.unifiedSdfTile);
            const uniStr = hasUni
                ? (this.unifiedSdf.baking
                    ? ` · Baking 1 SDF ${Math.round(this.unifiedSdf.progress * 100)}%`
                    : ` · 1 Unified SDF (${this.unifiedSdf.stats.layers}L)`)
                : '';
            const rockStr = this.rocksTotal === 0
                ? (uniStr || (this.embeddedRockCount > 0 ? ` · ${this.embeddedRockCount} Embedded Rock 2.0` : ' · Pure Terrain'))
                : (this.rocksPending > 0
                    ? ` · Eroding Rock 2.0 ${this.rocksTotal - this.rocksPending}/${this.rocksTotal}${uniStr}`
                    : ` · ${this.activeRockInstances.length} Rock 2.0${uniStr}`);
            txt.textContent = `${phaseTxt} · ${this.gpu.stepCount} st${rockStr}`;
        }
    }

    _bindInput()
    {
        const c = this.canvas;
        c.addEventListener('contextmenu', e => e.preventDefault());
        c.addEventListener('pointerdown', (e) =>
        {
            c.setPointerCapture(e.pointerId);
            if (e.button === 2) this.rmbDown = true;
            if (e.button === 0 && !e.shiftKey && !e.altKey && this.brushMode !== 'orbit')
            {
                this.dragging = 'sculpt';
                const hit = this._raycastTerrain(e.clientX, e.clientY);
                this.brushHover = hit;
                if (hit) this._strokeOverhangBrush(hit);
            }
            else if (this.cameraMode === 'fly')
            {
                // Unreal-style Fly mode ONLY: MMB/Shift-drag trucks, LMB/RMB-drag rotates eye in place
                this.dragging = (e.button === 1 || e.shiftKey) ? 'fly-truck' : 'fly-look';
            }
            else if (e.button === 0 && e.altKey)
            {
                this.dragging = 'orbit';
            }
            else
            {
                // Pure Orbit mode ONLY: LMB orbits target, RMB/MMB/Shift pans target
                this.dragging = (e.button === 2 || e.button === 1 || e.shiftKey) ? 'pan' : 'orbit';
            }
            this.lastPtr = [e.clientX, e.clientY];
        });
        c.addEventListener('pointermove', (e) =>
        {
            if (this.dragging === 'sculpt')
            {
                const hit = this._raycastTerrain(e.clientX, e.clientY);
                this.brushHover = hit;
                if (hit) this._strokeOverhangBrush(hit);
                this.lastPtr = [e.clientX, e.clientY];
                return;
            }
            if (!this.dragging)
            {
                if (this.brushMode !== 'orbit') this.brushHover = this._raycastTerrain(e.clientX, e.clientY);
                return;
            }
            const dx = e.clientX - this.lastPtr[0];
            const dy = e.clientY - this.lastPtr[1];
            this.lastPtr = [e.clientX, e.clientY];
            if (this.dragging === 'fly-look')
            {
                this.goalFlyYaw -= dx * 0.0042;
                this.goalFlyPitch = Clamp(this.goalFlyPitch - dy * 0.0038, -1.45, 1.45);
            }
            else if (this.dragging === 'fly-truck')
            {
                const sc = Math.max(0.18, this.flySpeed * 0.0022);
                const rx = Math.cos(this.goalFlyYaw), rz = -Math.sin(this.goalFlyYaw);
                this.goalFlyPos[0] -= rx * dx * sc;
                this.goalFlyPos[2] -= rz * dx * sc;
                this.goalFlyPos[1] += dy * sc;
            }
            else if (this.dragging === 'orbit')
            {
                this.goalYaw -= dx * 0.0055;
                this.goalPitch = Clamp(this.goalPitch + dy * 0.0045, -1.25, 1.42);
            }
            else if (this.dragging === 'pan')
            {
                const sc = this.goalDist * 0.0014;
                const rx = Math.cos(this.goalYaw), rz = -Math.sin(this.goalYaw);
                this.goalTarget[0] -= rx * dx * sc;
                this.goalTarget[2] -= rz * dx * sc;
                this.goalTarget[1] += dy * sc;
            }
        });
        const up = (e) =>
        {
            if (e && e.button === 2) this.rmbDown = false;
            if (this.dragging === 'sculpt' && this.brushMode !== 'mask-lock' && this.brushMode !== 'mask-unlock')
            {
                this._windVisualsDirty = true;
            }
            this.dragging = null;
        };
        const clearInput = () => { this.keys.clear(); this.dragging = null; this.rmbDown = false; };
        c.addEventListener('pointerleave', () => { if (!this.dragging) this.brushHover = null; });
        c.addEventListener('pointerup', up);
        c.addEventListener('pointercancel', up);
        window.addEventListener('blur', clearInput);
        document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });
        c.addEventListener('wheel', (e) =>
        {
            e.preventDefault();
            if (this.cameraMode === 'fly')
            {
                if (this.rmbDown || this.dragging === 'fly-look')
                {
                    // Exact Unreal Engine behavior: scroll while holding RMB adjusts fly speed
                    this.flySpeed = Clamp(this.flySpeed * Math.exp(-e.deltaY * 0.0012), 20, 1800);
                    this._syncCameraModeUi();
                }
                else
                {
                    // Scroll without drag dollies cleanly forward/backward along look ray
                    const cp = Math.cos(this.goalFlyPitch);
                    const step = -e.deltaY * Math.max(0.08, this.flySpeed * 0.0012);
                    this.goalFlyPos[0] += -cp * Math.sin(this.goalFlyYaw) * step;
                    this.goalFlyPos[1] += Math.sin(this.goalFlyPitch) * step;
                    this.goalFlyPos[2] += -cp * Math.cos(this.goalFlyYaw) * step;
                }
            }
            else
            {
                this.goalDist = Clamp(this.goalDist * Math.exp(e.deltaY * 0.0011), 6, 6800);
            }
        }, { passive: false });

        window.addEventListener('keydown', (e) =>
        {
            if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
            if (e.code === 'Space')
            {
                e.preventDefault();
                this._togglePlayPause();
                return;
            }
            if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey)
            {
                this._setCameraMode(this.cameraMode === 'fly' ? 'orbit' : 'fly');
                return;
            }
            if (e.code === 'KeyR' || e.code === 'Digit1') { this._setCameraFromPreset('hero', false); return; }
            if (e.code === 'Digit2') { this._setCameraFromPreset('ground', false); return; }
            if (e.code === 'Digit3') { this._setCameraFromPreset('cave', false); return; }
            if (e.code === 'Digit4') { this._setCameraFromPreset('aerial', false); return; }
            if (e.code === 'Digit5') { this._setCameraFromPreset('falloff', false); return; }
            // Only record WASD/QE/Shift keys while in Fly (Unreal) mode so Orbit never drifts
            if (this.cameraMode === 'fly')
            {
                this.keys.add(e.code);
            }
        });
        window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    }
}

export const DESERT_VIEWER_SHADERS = { SKY_VERT, SKY_FRAG, PLAIN_VERT, PLAIN_FRAG, ROCK2_VERT, ROCK2_FRAG };

if (typeof document !== 'undefined')
{
    const canvas = document.getElementById('dc-canvas');
    if (canvas)
    {
        try
        {
            window.__desertApp = new DesertCanyonViewerApp(canvas);
        }
        catch (err)
        {
            const el = document.getElementById('dc-error');
            if (el) { el.hidden = false; el.textContent = err?.message || String(err); }
            console.error(err);
        }
    }
}

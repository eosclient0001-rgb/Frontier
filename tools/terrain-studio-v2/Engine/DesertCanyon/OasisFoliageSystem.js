/*==========================================================================================================================================
                                     OASIS FOLIAGE & BOULDER SYSTEM — PURE WEBGL2 INSTANCED RENDERER
   Renders three lightweight, live-terrain-grounded instanced 3D asset classes for desert oasis presets (#10 & #13):
     1. Curved Date Palm Trees (ringed tapered trunk + 14 arching pinnate feathery fronds with V-fold leaflets + projected sun shadows)
     2. Dense Shoreline Reed / Sedge Clumps (7 curved tapered blades per tuft tightly hugging actual oasis water banks & islands)
     3. Scattered Faceted Sandstone Boulders & Pebble Clusters (palette-matched to the active desert sand palette + sand-dust top coat)
   Every instance queries live `uTerrainTex` in the vertex shader so assets stay glued to the evolving eroded sand in real time.
==========================================================================================================================================*/

import { createRng } from '../Simulation/Prng.js';
import { Clamp, Smoothstep, Mix } from '../TerrainLayerStack.js';

function compileShader(gl, type, src, label)
{
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
    {
        const log = gl.getShaderInfoLog(sh) || 'unknown';
        gl.deleteShader(sh);
        throw new Error(`OasisFoliage ${label} compile error: ${log}`);
    }
    return sh;
}

function createProgram(gl, vsSrc, fsSrc, label)
{
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, `${label} VS`);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, `${label} FS`);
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
        throw new Error(`OasisFoliage ${label} link error: ${log}`);
    }
    return prog;
}

function hash2(ix, iz, seed)
{
    let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) * (1 / 4294967296);
}

function vnoise2(x, z, seed)
{
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * ux + ((c - a) + (a - b - c + d) * ux) * uz;
}

/*------------------------------------------------------------------------------------------------------------------------------------------
  Procedural 3D Meshes (interleaved/separate Float32Arrays: pos vec3, nrm vec3, meta vec2)
------------------------------------------------------------------------------------------------------------------------------------------*/

/** Builds a unit-height (0..1) ringed, tapered palm trunk + 14 arching pinnate feathery fronds.
 *  meta.x = height fraction t [0..1] for bend/sway; meta.y = part code (0 = trunk, 1 = dry skirt, 2 = live frond, 3 = crown tip). */
function buildDatePalmMesh()
{
    const pos = [];
    const nrm = [];
    const meta = [];
    const idx = [];
    let vCount = 0;

    const pushV = (x, y, z, nx, ny, nz, m0, m1) =>
    {
        const nl = Math.hypot(nx, ny, nz) || 1;
        pos.push(x, y, z);
        nrm.push(nx / nl, ny / nl, nz / nl);
        meta.push(m0, m1);
        return vCount++;
    };

    // 1. Segmented ringed tapered trunk (y = -0.05 .. 0.90)
    const rings = 12;
    const sides = 7;
    const trunkBase = vCount;
    for (let r = 0; r <= rings; r++)
    {
        const t = r / rings;
        const y = Mix(-0.05, 0.90, t);
        const flare = Math.exp(-t * 9.0) * 0.022;
        const ringBulge = (r % 2 === 0 ? 1.0 : 0.90);
        const rad = (Mix(0.036, 0.017, Math.pow(t, 0.72)) + flare) * ringBulge;
        for (let s = 0; s < sides; s++)
        {
            const a = (s / sides) * Math.PI * 2;
            const ca = Math.cos(a), sa = Math.sin(a);
            pushV(ca * rad, y, sa * rad, ca, 0.14, sa, Math.max(0, t), 0.0);
        }
    }
    for (let r = 0; r < rings; r++)
    {
        for (let s = 0; s < sides; s++)
        {
            const sn = (s + 1) % sides;
            const a = trunkBase + r * sides + s;
            const b = trunkBase + r * sides + sn;
            const c = trunkBase + (r + 1) * sides + s;
            const d = trunkBase + (r + 1) * sides + sn;
            idx.push(a, c, b, b, c, d);
        }
    }

    // 2. Arching pinnate feathery fronds (3 tiers: 4 dead skirt + 6 sweeping mid + 5 upper + 3 central shoots)
    const addFrond = (az, len, pitchUp, droop, leafletPairs, widthMax, partCode, yOff = 0) =>
    {
        const ca = Math.cos(az), sa = Math.sin(az);
        const sx = -sa, sz = ca;
        const originY = 0.89 + yOff;

        // Tapered central spine ribbon
        const spineSegs = 6;
        const spBase = vCount;
        for (let k = 0; k <= spineSegs; k++)
        {
            const u = k / spineSegs;
            const reach = len * u;
            const y = originY + reach * pitchUp - len * droop * u * u;
            const rx = ca * reach, rz = sa * reach;
            const hw = Mix(0.012, 0.002, u);
            const swayT = 0.90 + u * 0.45;
            pushV(rx - sx * hw, y, rz - sz * hw, -sx * 0.2, 0.96, -sz * 0.2, swayT, partCode);
            pushV(rx + sx * hw, y, rz + sz * hw, sx * 0.2, 0.96, sz * 0.2, swayT, partCode);
        }
        for (let k = 0; k < spineSegs; k++)
        {
            const a = spBase + k * 2, b = a + 1, c = a + 2, d = a + 3;
            idx.push(a, c, b, b, c, d);
        }

        // Angled V-fold feathery leaflets on both sides of the rachis (gives authentic palm-frond silhouette!)
        for (let p = 1; p <= leafletPairs; p++)
        {
            const u0 = p / (leafletPairs + 1.0);
            const u1 = Math.min(0.99, u0 + 0.105);
            const env = Math.sin(Math.pow(u0, 0.78) * Math.PI);
            const leafLen = widthMax * (0.28 + 0.78 * env);
            const reach0 = len * u0;
            const reach1 = len * u1;
            const y0 = originY + reach0 * pitchUp - len * droop * u0 * u0;
            const y1 = originY + reach1 * pitchUp - len * droop * u1 * u1;
            const swayT = 0.90 + u0 * 0.52;
            const leafPart = u0 > 0.65 && partCode > 1.5 ? 3.0 : partCode;

            for (const side of [-1, 1])
            {
                const tipX = ca * (reach0 + leafLen * 0.42) + sx * side * leafLen;
                const tipZ = sa * (reach0 + leafLen * 0.42) + sz * side * leafLen;
                const tipY = y0 - leafLen * (partCode < 1.5 ? 0.58 : 0.34);
                const nx = sx * side * 0.36 + ca * 0.12;
                const ny = 0.88;
                const nz = sz * side * 0.36 + sa * 0.12;
                const v0 = pushV(ca * reach0, y0, sa * reach0, nx, ny, nz, swayT, leafPart);
                const v1 = pushV(ca * reach1, y1, sa * reach1, nx, ny, nz, swayT, leafPart);
                const v2 = pushV(tipX, tipY, tipZ, nx, ny * 0.75, nz, swayT + 0.08, leafPart);
                idx.push(v0, v1, v2);
            }
        }
    };

    // Drooping golden-brown dried frond skirt beneath crown
    for (let i = 0; i < 4; i++) addFrond(i * 1.57 + 0.35, 0.24, -0.05, 0.62, 5, 0.085, 1.0, -0.045);
    // Main broad sweeping outer fronds
    for (let i = 0; i < 6; i++) addFrond(i * 1.047 + 0.12, 0.44, 0.32, 0.54, 7, 0.145, 2.0, -0.01);
    // Upper arching sunlit fronds
    for (let i = 0; i < 5; i++) addFrond(i * 1.256 + 0.58, 0.39, 0.62, 0.48, 7, 0.135, 2.0, 0.02);
    // Young upright central crown shoots
    for (let i = 0; i < 3; i++) addFrond(i * 2.094 + 0.92, 0.28, 0.96, 0.34, 5, 0.095, 3.0, 0.04);

    return {
        positions: new Float32Array(pos),
        normals: new Float32Array(nrm),
        meta: new Float32Array(meta),
        indices: new Uint16Array(idx)
    };
}

/** Builds a 7-blade curved shoreline reed/sedge tuft (unit height 0..1). */
function buildReedTuftMesh()
{
    const blades = [
        { az: 0.00, lean: 0.22, h: 1.00, w: 0.085, ox: 0.00, oz: 0.00 },
        { az: 0.92, lean: 0.38, h: 0.88, w: 0.078, ox: 0.16, oz: 0.08 },
        { az: 1.85, lean: 0.32, h: 0.94, w: 0.082, ox: -0.10, oz: 0.16 },
        { az: 2.74, lean: 0.45, h: 0.78, w: 0.074, ox: -0.18, oz: -0.04 },
        { az: 3.68, lean: 0.30, h: 0.90, w: 0.080, ox: -0.06, oz: -0.17 },
        { az: 4.58, lean: 0.42, h: 0.82, w: 0.076, ox: 0.14, oz: -0.14 },
        { az: 5.46, lean: 0.26, h: 0.96, w: 0.082, ox: 0.09, oz: 0.13 }
    ];
    const pos = [], nrm = [], meta = [], idx = [];
    let vc = 0;
    const segs = 3;
    blades.forEach((b, bi) =>
    {
        const ca = Math.cos(b.az), sa = Math.sin(b.az);
        const sx = -sa, sz = ca;
        const base = vc;
        const bh = (bi + 0.5) / blades.length;
        for (let s = 0; s <= segs; s++)
        {
            const t = s / segs;
            const y = b.h * (t - 0.10 * t * t);
            const fwd = b.h * b.lean * t * t;
            const cx = b.ox + ca * fwd, cz = b.oz + sa * fwd;
            const nx = -ca * 0.4, ny = 0.88, nz = -sa * 0.4;
            const nl = Math.hypot(nx, ny, nz);
            if (s < segs)
            {
                const hw = b.w * (1.0 - 0.70 * t);
                pos.push(cx - sx * hw, y, cz - sz * hw, cx + sx * hw, y, cz + sz * hw);
                nrm.push(nx / nl, ny / nl, nz / nl, nx / nl, ny / nl, nz / nl);
                meta.push(t, bh, t, bh);
                vc += 2;
            }
            else
            {
                pos.push(cx, y, cz);
                nrm.push(nx / nl, ny / nl, nz / nl);
                meta.push(1.0, bh);
                vc += 1;
            }
        }
        for (let s = 0; s < segs - 1; s++)
        {
            const i0 = base + s * 2;
            idx.push(i0, i0 + 1, i0 + 2, i0 + 2, i0 + 1, i0 + 3);
        }
        const ll = base + (segs - 1) * 2;
        idx.push(ll, ll + 1, ll + 2);
    });
    return {
        positions: new Float32Array(pos),
        normals: new Float32Array(nrm),
        meta: new Float32Array(meta),
        indices: new Uint16Array(idx)
    };
}

/** Builds a faceted angular desert sandstone boulder mesh (flat-ish bedded proportions, ~unit radius). */
function buildSandstoneBoulderMesh()
{
    const t = (1 + Math.sqrt(5)) * 0.5;
    let verts = [
        [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
        [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
        [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
    ].map(v => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; });
    let tris = [
        [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
        [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
        [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
        [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]
    ];
    // 1 level of icosphere subdivision (80 crisp flat-shaded sandstone facets)
    const midCache = new Map();
    const mid = (a, b) =>
    {
        const k = a < b ? `${a}_${b}` : `${b}_${a}`;
        if (midCache.has(k)) return midCache.get(k);
        const va = verts[a], vb = verts[b];
        const mx = (va[0] + vb[0]) * 0.5, my = (va[1] + vb[1]) * 0.5, mz = (va[2] + vb[2]) * 0.5;
        const l = Math.hypot(mx, my, mz) || 1;
        const id = verts.length;
        verts.push([mx / l, my / l, mz / l]);
        midCache.set(k, id);
        return id;
    };
    const nextTris = [];
    for (const [a, b, c] of tris)
    {
        const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
        nextTris.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    tris = nextTris;

    // Deterministic angular plane cuts + flat stratified bottom/top
    const planes = [
        [0, 1, 0, 0.58], [0, -1, 0, 0.42],
        [0.82, 0.34, 0.46, 0.78], [-0.76, 0.42, 0.48, 0.76],
        [0.24, 0.28, -0.92, 0.74], [-0.32, 0.30, 0.90, 0.80],
        [0.64, -0.22, -0.74, 0.82], [-0.68, -0.18, -0.70, 0.80]
    ];
    verts = verts.map(([x, y, z]) =>
    {
        let px = x * 1.12, py = y * 0.72, pz = z * 0.96;
        for (const [nx, ny, nz, d] of planes)
        {
            const proj = px * nx + py * ny + pz * nz;
            if (proj > d)
            {
                const k = proj - d;
                px -= nx * k * 0.82;
                py -= ny * k * 0.82;
                pz -= nz * k * 0.82;
            }
        }
        // Subtle horizontal sedimentary ledge step
        const n = Math.sin(px * 4.3 + pz * 3.1) * 0.04 + Math.cos(py * 9.5) * 0.025;
        return [px + x * n, py, pz + z * n];
    });

    // Unshared vertices for crisp flat-faceted sandstone planes
    const pos = [], nrm = [], meta = [], idx = [];
    let vc = 0;
    for (const [ia, ib, ic] of tris)
    {
        const a = verts[ia], b = verts[ib], c = verts[ic];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        for (const p of [a, b, c])
        {
            pos.push(p[0], p[1], p[2]);
            nrm.push(nx / nl, ny / nl, nz / nl);
            meta.push(Clamp(p[1] + 0.5, 0, 1), 0.5);
        }
        idx.push(vc, vc + 1, vc + 2);
        vc += 3;
    }
    return {
        positions: new Float32Array(pos),
        normals: new Float32Array(nrm),
        meta: new Float32Array(meta),
        indices: new Uint16Array(idx)
    };
}

/** Builds a soft radial shadow quad (-1..1 in XZ) subdivided slightly so it drapes cleanly onto dunes. */
function buildShadowDiscMesh()
{
    const segs = 12;
    const pos = [0, 0, 0];
    const nrm = [0, 1, 0];
    const meta = [0, 0];
    const idx = [];
    for (let i = 0; i <= segs; i++)
    {
        const a = (i / segs) * Math.PI * 2;
        pos.push(Math.cos(a), 0, Math.sin(a));
        nrm.push(0, 1, 0);
        meta.push(1, i / segs);
        if (i > 0) idx.push(0, i + 1, i);
    }
    return {
        positions: new Float32Array(pos),
        normals: new Float32Array(nrm),
        meta: new Float32Array(meta),
        indices: new Uint16Array(idx)
    };
}

/*------------------------------------------------------------------------------------------------------------------------------------------
  GLSL ES 3.00 Shaders (sample live uTerrainTex RGBA32F for exact ground locking!)
------------------------------------------------------------------------------------------------------------------------------------------*/
const SAMPLE_TERRAIN_GLSL = `
vec4 sampleTerr(sampler2D tex, vec2 worldXZ, float span, float res) {
    vec2 uv = clamp(worldXZ / max(span, 1.0) + 0.5, vec2(0.001), vec2(0.999));
    vec2 fc = uv * res - 0.5;
    ivec2 i0 = clamp(ivec2(floor(fc)), ivec2(0), ivec2(int(res) - 1));
    ivec2 i1 = clamp(i0 + ivec2(1), ivec2(0), ivec2(int(res) - 1));
    vec2 f = fract(fc);
    vec4 a = texelFetch(tex, i0, 0);
    vec4 b = texelFetch(tex, ivec2(i1.x, i0.y), 0);
    vec4 c = texelFetch(tex, ivec2(i0.x, i1.y), 0);
    vec4 d = texelFetch(tex, i1, 0);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

const PALM_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aMeta;    // (tAlong, partCode)
layout(location = 3) in vec4 iInstA;   // (wx, wz, heightM, yaw)
layout(location = 4) in vec4 iInstB;   // (leanAmt, leanAz, crownScale, varHash)

uniform sampler2D uTerrainTex;
uniform mat4 uViewProj;
uniform vec4 uDomain;     // (worldSpan, gridRes, timeSec, windSpeed)
uniform vec2 uWindDirXZ;

out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec3 vMeta; // (tAlong, partCode, varHash)

${SAMPLE_TERRAIN_GLSL}

void main() {
    vec2 wxz = iInstA.xy;
    vec4 terr = sampleTerr(uTerrainTex, wxz, uDomain.x, uDomain.y);
    if (terr.a > 0.28) {
        vWorldPos = vec3(0.0); vWorldNormal = vec3(0.0, 1.0, 0.0); vMeta = vec3(0.0);
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    float groundY = terr.r + terr.g + terr.b;
    float H = iInstA.z;
    float yaw = iInstA.w;
    float lean = iInstB.x;
    float leanAz = iInstB.y;
    float cSc = iInstB.z;
    float vh = iInstB.w;
    float t = aMeta.x;
    float isFrond = step(0.5, aMeta.y);

    vec3 p = aPos;
    p.xz *= mix(1.0, cSc, isFrond);
    float cy = cos(yaw), sy = sin(yaw);
    vec3 rp = vec3(p.x * cy - p.z * sy, p.y, p.x * sy + p.z * cy) * H;
    vec3 rn = vec3(aNormal.x * cy - aNormal.z * sy, aNormal.y, aNormal.x * sy + aNormal.z * cy);

    // Graceful natural parabolic palm trunk curve + live wind sway
    float ct = min(t, 1.0);
    float curve = lean * ct * ct * H;
    vec2 lDir = vec2(cos(leanAz), sin(leanAz));
    rp.xz += lDir * curve;
    rp.y -= curve * 0.16;

    float tSec = uDomain.z;
    float wSpd = clamp(uDomain.w, 0.05, 1.5);
    float gust = sin(tSec * (1.35 + wSpd * 0.9) + wxz.x * 0.03 + wxz.y * 0.02 + vh * 6.2831);
    float sway = gust * (0.018 + 0.022 * wSpd) * t * t * H;
    float flutter = isFrond * sin(tSec * 3.8 + aPos.x * 18.0 + vh * 12.0) * 0.012 * H * max(0.0, t - 0.85);
    rp.xz += uWindDirXZ * sway;
    rp.y += flutter;

    vec3 wp = vec3(wxz.x, groundY - 0.35, wxz.y) + rp;
    float nl = length(rn);
    vWorldNormal = nl > 1e-4 ? (rn / nl) : vec3(0.0, 1.0, 0.0);
    vWorldPos = wp;
    vMeta = vec3(t, aMeta.y, vh);
    gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

const PALM_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec3 vMeta;
layout(location = 0) out vec4 outColor;

uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunLin;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;

void main() {
    float part = vMeta.y;
    float vh = vMeta.z;
    vec3 N = normalize(length(vWorldNormal) > 1e-4 ? vWorldNormal : vec3(0.0, 1.0, 0.0));
    if (!gl_FrontFacing && part > 0.5) N = -N;
    vec3 L = normalize(length(uSunDir) > 1e-4 ? uSunDir : vec3(0.5, 0.7, 0.3));
    vec3 V = normalize(length(uCameraPos - vWorldPos) > 1e-4 ? (uCameraPos - vWorldPos) : vec3(0.0, 1.0, 0.0));

    vec3 col;
    if (part < 0.5) {
        // Textured fibrous dark date-palm trunk
        float ring = 0.5 + 0.5 * sin(vMeta.x * 95.0);
        col = mix(vec3(0.085, 0.056, 0.036), vec3(0.145, 0.102, 0.068), ring * 0.65 + vh * 0.35);
    } else if (part < 1.5) {
        // Dried straw-brown lower skirt fronds
        col = mix(vec3(0.19, 0.135, 0.062), vec3(0.28, 0.21, 0.10), vh);
    } else if (part < 2.5) {
        // Rich date-palm olive-emerald fronds
        col = mix(vec3(0.036, 0.092, 0.022), vec3(0.078, 0.165, 0.036), vh * 0.7 + clamp(vMeta.x - 0.85, 0.0, 0.5) * 0.6);
    } else {
        // Sunlit chartreuse-olive frond tips & young crown shoots
        col = mix(vec3(0.072, 0.165, 0.034), vec3(0.148, 0.245, 0.056), vh);
    }

    float ndotl = max(0.0, dot(N, L));
    float wrap = part > 0.5 ? max(0.0, (dot(N, L) + 0.38) / 1.38) : ndotl;
    float sss = part > 0.5 ? pow(max(0.0, dot(-L, V) * 0.5 + 0.5), 2.5) * 0.38 : 0.0;
    vec3 amb = mix(uGroundAmb * 0.85, uSkyAmb * 0.95, 0.5 + 0.5 * N.y);
    float crownAo = part > 0.5 ? mix(0.55, 1.08, clamp((vMeta.x - 0.85) * 1.9, 0.0, 1.0)) : 1.0;
    vec3 lit = col * (uSunLin * wrap + amb + vec3(0.22, 0.30, 0.08) * sss) * crownAo;

    // Match studio ACES-like gentle exposure rolloff + sRGB encoding
    lit = (lit * (2.51 * lit + 0.03)) / (lit * (2.43 * lit + 0.59) + 0.14);
    outColor = vec4(pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}
`;

const REED_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aMeta;    // (bladeT, bladeHash)
layout(location = 3) in vec4 iInstA;   // (wx, wz, heightM, yaw)
layout(location = 4) in vec2 iInstB;   // (widthScale, dryVar)

uniform sampler2D uTerrainTex;
uniform mat4 uViewProj;
uniform vec4 uDomain;     // (worldSpan, gridRes, timeSec, windSpeed)
uniform vec2 uWindDirXZ;
uniform vec3 uCameraPos;

out vec3 vNormal;
out vec3 vMeta; // (bladeT, dryVar, bladeHash)

${SAMPLE_TERRAIN_GLSL}

void main() {
    vec2 wxz = iInstA.xy;
    vec4 terr = sampleTerr(uTerrainTex, wxz, uDomain.x, uDomain.y);
    if (terr.a > 0.42) {
        vNormal = vec3(0.0, 1.0, 0.0); vMeta = vec3(0.0);
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    float groundY = terr.r + terr.g + terr.b;
    float camD = length(uCameraPos.xz - wxz);
    float fade = 1.0 - smoothstep(uDomain.x * 0.78, uDomain.x * 1.18, camD);
    if (fade < 0.05) {
        vNormal = vec3(0.0, 1.0, 0.0); vMeta = vec3(0.0);
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    float h = iInstA.z * fade;
    float w = iInstB.x;
    float yaw = iInstA.w;
    float cy = cos(yaw), sy = sin(yaw);
    vec3 lp = vec3(aPos.x * w, aPos.y * h, aPos.z * w);
    vec3 rp = vec3(lp.x * cy - lp.z * sy, lp.y, lp.x * sy + lp.z * cy);
    vec3 rn = vec3(aNormal.x * cy - aNormal.z * sy, aNormal.y, aNormal.x * sy + aNormal.z * cy);

    float t = aMeta.x;
    float gust = sin(uDomain.z * 2.2 + dot(wxz, uWindDirXZ) * 0.09 + yaw) * (0.20 + 0.35 * uDomain.w);
    rp.xz += uWindDirXZ * gust * t * t * h;

    vec3 wp = vec3(wxz.x, groundY - 0.14, wxz.y) + rp;
    vNormal = rn;
    vMeta = vec3(t, iInstB.y, aMeta.y);
    gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

const REED_FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vMeta;
layout(location = 0) out vec4 outColor;

uniform vec3 uSunDir;
uniform vec3 uSunLin;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;

void main() {
    float t = clamp(vMeta.x, 0.0, 1.0);
    float dry = clamp(vMeta.y, 0.0, 1.0);
    float bh = vMeta.z;
    vec3 N = normalize(length(vNormal) > 1e-4 ? vNormal : vec3(0.0, 1.0, 0.0));
    vec3 L = normalize(length(uSunDir) > 1e-4 ? uSunDir : vec3(0.5, 0.7, 0.3));

    vec3 greenBase = vec3(0.042, 0.098, 0.024);
    vec3 greenTip  = vec3(0.145, 0.245, 0.052);
    vec3 strawBase = vec3(0.125, 0.105, 0.042);
    vec3 strawTip  = vec3(0.325, 0.265, 0.105);
    vec3 cGreen = mix(greenBase, greenTip, pow(max(1e-4, t), 0.75));
    vec3 cStraw = mix(strawBase, strawTip, pow(max(1e-4, t), 0.75));
    vec3 col = mix(cGreen, cStraw, clamp(dry + bh * 0.22 + t * 0.20, 0.0, 0.92));

    float wrap = max(0.0, (dot(N, L) + 0.45) / 1.45);
    vec3 amb = mix(uGroundAmb, uSkyAmb, 0.5 + 0.5 * N.y);
    float rootAo = mix(0.45, 1.05, t);
    vec3 lit = col * (uSunLin * wrap + amb) * rootAo;
    lit = (lit * (2.51 * lit + 0.03)) / (lit * (2.43 * lit + 0.59) + 0.14);
    outColor = vec4(pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}
`;

const BOULDER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aMeta;
layout(location = 3) in vec4 iInstA;   // (wx, wz, sx, sy)
layout(location = 4) in vec3 iInstB;   // (sz, yaw, shadeVar)

uniform sampler2D uTerrainTex;
uniform mat4 uViewProj;
uniform vec4 uDomain;

out vec3 vNormal;
out vec2 vVar; // (heightFrac, shadeVar)

${SAMPLE_TERRAIN_GLSL}

void main() {
    vec2 wxz = iInstA.xy;
    vec4 terr = sampleTerr(uTerrainTex, wxz, uDomain.x, uDomain.y);
    float groundY = terr.r + terr.g + terr.b;
    float yaw = iInstB.y;
    float cy = cos(yaw), sy = sin(yaw);
    vec3 sc = vec3(iInstA.z, iInstA.w, iInstB.x);
    vec3 lp = aPos * sc;
    vec3 rp = vec3(lp.x * cy - lp.z * sy, lp.y, lp.x * sy + lp.z * cy);
    vec3 invN = aNormal / max(sc, vec3(0.05));
    vec3 rn = vec3(invN.x * cy - invN.z * sy, invN.y, invN.x * sy + invN.z * cy);

    // Seat firmly into the sand so boulders never float on sloped dunes
    float embed = sc.y * 0.28;
    vec3 wp = vec3(wxz.x, groundY + embed, wxz.y) + rp;
    float nl = length(rn);
    vNormal = nl > 1e-4 ? (rn / nl) : vec3(0.0, 1.0, 0.0);
    vVar = vec2(aMeta.x, iInstB.z);
    gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

const BOULDER_FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec2 vVar;
layout(location = 0) out vec4 outColor;

uniform vec3 uSunDir;
uniform vec3 uSunLin;
uniform vec3 uSkyAmb;
uniform vec3 uGroundAmb;
uniform vec3 uBoulderA;
uniform vec3 uBoulderB;
uniform vec3 uSandCol;

void main() {
    vec3 N = normalize(length(vNormal) > 1e-4 ? vNormal : vec3(0.0, 1.0, 0.0));
    vec3 L = normalize(length(uSunDir) > 1e-4 ? uSunDir : vec3(0.5, 0.7, 0.3));
    float up = smoothstep(0.58, 0.90, N.y);
    float band = 0.5 + 0.5 * sin(vVar.x * 16.0 + vVar.y * 6.0);
    vec3 col = mix(uBoulderA, uBoulderB, clamp(0.28 + 0.45 * vVar.y + 0.27 * band, 0.0, 1.0));
    col = mix(col, uSandCol * 0.92, up * 0.34);

    float ndotl = max(0.0, dot(N, L));
    vec3 amb = mix(uGroundAmb * 0.78, uSkyAmb * 0.85, 0.5 + 0.5 * N.y);
    float baseAo = mix(0.58, 1.0, smoothstep(0.0, 0.45, vVar.x));
    vec3 lit = col * (uSunLin * ndotl + amb) * baseAo;
    lit = (lit * (2.51 * lit + 0.03)) / (lit * (2.43 * lit + 0.59) + 0.14);
    outColor = vec4(pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}
`;

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec2 aMeta;    // (edgeFrac 0..1, angFrac)
layout(location = 3) in vec4 iShad;    // (wx, wz, radX, castLen)
layout(location = 4) in float iAlpha;

uniform sampler2D uTerrainTex;
uniform mat4 uViewProj;
uniform vec4 uDomain;
uniform vec3 uSunDir;
uniform vec2 uShadowMask; // (showPalms, showBoulders)

out vec2 vEdge; // (edgeFrac, alpha)

${SAMPLE_TERRAIN_GLSL}

void main() {
    float vis = iAlpha >= 0.0 ? uShadowMask.x : uShadowMask.y;
    if (vis < 0.5) {
        vEdge = vec2(1.0, 0.0);
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    vec2 sunXZ = -uSunDir.xz;
    float sl = length(sunXZ);
    vec2 sDir = sl > 1e-4 ? (sunXZ / sl) : vec2(-1.0, 0.0);
    vec2 sPerp = vec2(-sDir.y, sDir.x);
    float sunSlope = clamp(1.0 / max(0.28, uSunDir.y), 0.7, 2.8);
    float len = iShad.w * sunSlope;
    float shift = len * 0.52;
    vec2 off = sDir * (aPos.x * (iShad.z + len * 0.5) + shift) + sPerp * (aPos.z * iShad.z);
    vec2 wxz = iShad.xy + off;
    vec4 terr = sampleTerr(uTerrainTex, wxz, uDomain.x, uDomain.y);
    float surfY = terr.r + terr.g + terr.b;
    float waterFade = 1.0 - smoothstep(0.05, 0.35, terr.a);
    vec3 wp = vec3(wxz.x, surfY + 0.16, wxz.y);
    vEdge = vec2(aMeta.x, abs(iAlpha) * waterFade);
    gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

const SHADOW_FS = `#version 300 es
precision highp float;
in vec2 vEdge;
layout(location = 0) out vec4 outColor;

void main() {
    float a = (1.0 - smoothstep(0.18, 1.0, vEdge.x)) * vEdge.y;
    if (a < 0.01) discard;
    outColor = vec4(0.04, 0.032, 0.028, a);
}
`;

/*------------------------------------------------------------------------------------------------------------------------------------------
  OasisFoliageSystem Class
------------------------------------------------------------------------------------------------------------------------------------------*/
export class OasisFoliageSystem
{
    constructor(gl)
    {
        this.gl = gl;
        this.palmCount = 0;
        this.reedCount = 0;
        this.boulderCount = 0;
        this.shadowCount = 0;
        this.ready = false;

        this.progPalm = createProgram(gl, PALM_VS, PALM_FS, 'Palm');
        this.progReed = createProgram(gl, REED_VS, REED_FS, 'Reed');
        this.progBoulder = createProgram(gl, BOULDER_VS, BOULDER_FS, 'Boulder');
        this.progShadow = createProgram(gl, SHADOW_VS, SHADOW_FS, 'Shadow');

        this.palmMesh = this._createBaseMesh(buildDatePalmMesh());
        this.reedMesh = this._createBaseMesh(buildReedTuftMesh());
        this.boulderMesh = this._createBaseMesh(buildSandstoneBoulderMesh());
        this.shadowMesh = this._createBaseMesh(buildShadowDiscMesh());

        this.palmInstBufA = this._attachInstBuf(this.palmMesh.vao, 3, 4);
        this.palmInstBufB = this._attachInstBuf(this.palmMesh.vao, 4, 4);
        this.reedInstBufA = this._attachInstBuf(this.reedMesh.vao, 3, 4);
        this.reedInstBufB = this._attachInstBuf(this.reedMesh.vao, 4, 2);
        this.boulderInstBufA = this._attachInstBuf(this.boulderMesh.vao, 3, 4);
        this.boulderInstBufB = this._attachInstBuf(this.boulderMesh.vao, 4, 3);
        this.shadowInstBufA = this._attachInstBuf(this.shadowMesh.vao, 3, 4);
        this.shadowInstBufB = this._attachInstBuf(this.shadowMesh.vao, 4, 1);

        gl.bindVertexArray(null);
    }

    _createBaseMesh(data)
    {
        const gl = this.gl;
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        const mk = (arr, loc, size) =>
        {
            const buf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
            return buf;
        };
        const bPos = mk(data.positions, 0, 3);
        const bNrm = mk(data.normals, 1, 3);
        const bMeta = mk(data.meta, 2, 2);
        const bIdx = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
        return { vao, bPos, bNrm, bMeta, bIdx, indexCount: data.indices.length };
    }

    _attachInstBuf(vao, loc, size)
    {
        const gl = this.gl;
        gl.bindVertexArray(vao);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, 16, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        gl.vertexAttribDivisor(loc, 1);
        return buf;
    }

    clear()
    {
        this.palmCount = 0;
        this.reedCount = 0;
        this.boulderCount = 0;
        this.shadowCount = 0;
        this.ready = false;
    }

    /** Populates palm groves, shoreline reed clumps, and sandstone boulders strictly from actual terrain water & slope. */
    rebuild({ channels, worldSpan = 1000, seed = 13042, oasisType = 'braided-channel', oasisCount = 1, palmAnchors = [], boulderZones = [] })
    {
        if (!channels || !channels.water || oasisType === 'none' || oasisCount <= 0)
        {
            this.clear();
            return;
        }
        const R = channels.res;
        const { bed, coarse, fine, water } = channels;
        const half = worldSpan * 0.5;
        const cell = worldSpan / (R - 1);
        const rng = createRng(seed ^ 0x0a515);

        const hAt = (ix, iz) =>
        {
            const cx = Clamp(ix, 0, R - 1), cz = Clamp(iz, 0, R - 1);
            const i = cz * R + cx;
            return bed[i] + coarse[i] + fine[i];
        };
        const wAt = (ix, iz) => water[Clamp(iz, 0, R - 1) * R + Clamp(ix, 0, R - 1)];
        const slopeAt = (ix, iz) => Math.hypot((hAt(ix + 1, iz) - hAt(ix - 1, iz)) / (2 * cell), (hAt(ix, iz + 1) - hAt(ix, iz - 1)) / (2 * cell));

        const palmsA = [], palmsB = [];
        const reedsA = [], reedsB = [];
        const bldA = [], bldB = [];
        const shA = [], shB = [];
        const palmPts = [];

        // 1. Scan strided coarse grid (~260×260) to collect actual shoreline cells across 1..6 oases
        const stride = Math.max(1, Math.round(R / 260));
        const shoreCells = [];
        const dryNearCells = [];
        const searchR1 = Math.max(2, Math.round(Math.max(10.0, cell * 3.5) / cell));
        const searchR2 = Math.max(4, Math.round(30.0 / cell));
        const maxScanR = half * 0.78;

        if (oasisType !== 'none' && oasisCount > 0)
        {
            for (let iz = 6; iz < R - 6; iz += stride)
            {
                const wz = -half + iz * cell;
                for (let ix = 6; ix < R - 6; ix += stride)
                {
                    const wx = -half + ix * cell;
                    if (Math.hypot(wx, wz) > maxScanR) continue;
                    const wd = wAt(ix, iz);
                    if (wd > 0.24) continue;
                    const sl = slopeAt(ix, iz);
                    if (sl > 0.56) continue;
                    // Check nearest water within 9 m (reed rim) and 28 m (palm zone)
                    let near1 = false;
                    let near2 = false;
                    for (let k = 0; k < 8; k++)
                    {
                        const a = k * 0.785398;
                        const dx1 = Math.round(Math.cos(a) * searchR1);
                        const dz1 = Math.round(Math.sin(a) * searchR1);
                        if (wAt(ix + dx1, iz + dz1) > 0.22) { near1 = true; near2 = true; break; }
                    }
                    if (!near1)
                    {
                        for (let k = 0; k < 8; k++)
                        {
                            const a = k * 0.785398 + 0.39;
                            const dx2 = Math.round(Math.cos(a) * searchR2);
                            const dz2 = Math.round(Math.sin(a) * searchR2);
                            if (wAt(ix + dx2, iz + dz2) > 0.24) { near2 = true; break; }
                        }
                    }
                    if (near1) shoreCells.push([wx, wz, sl, wd]);
                    else if (near2 && sl < 0.32) dryNearCells.push([wx, wz, sl]);
                }
            }

            // 2. Dense organic shoreline reed/sedge tufts along all channels & sandbar island margins (scales with oasis count)
            // Deterministic shuffle so every oasis (1..6) receives balanced reed coverage before hitting maxReeds
            for (let i = shoreCells.length - 1; i > 0; i--)
            {
                const j = Math.floor(rng.float() * (i + 1));
                const tmp = shoreCells[i]; shoreCells[i] = shoreCells[j]; shoreCells[j] = tmp;
            }
            const maxReeds = Math.min(9200, 3400 + Math.max(0, oasisCount - 1) * 1450);
            if (shoreCells.length > 0)
            {
                const tuftsPerCell = Clamp(Math.ceil(maxReeds / shoreCells.length), 1, 5);
                for (let s = 0; s < shoreCells.length && reedsA.length / 4 < maxReeds; s++)
                {
                    const [cx, cz] = shoreCells[s];
                    // Natural FBM patchiness so some shoreline edges stay clean bare damp sand!
                    const patch = vnoise2(cx * 0.028 + 4.1, cz * 0.028 - 3.7, seed + 503);
                    if (patch < 0.30) continue;
                    const count = Math.max(1, Math.round(tuftsPerCell * Smoothstep(0.28, 0.78, patch)));
                    for (let k = 0; k < count && reedsA.length / 4 < maxReeds; k++)
                    {
                        const rx = cx + rng.signed() * 6.5;
                        const rz = cz + rng.signed() * 6.5;
                        const ix = Math.round((rx + half) / cell);
                        const iz = Math.round((rz + half) / cell);
                        if (ix < 2 || ix >= R - 2 || iz < 2 || iz >= R - 2) continue;
                        if (wAt(ix, iz) > 0.28) continue;
                        const h = rng.range(1.75, 4.15) * (0.72 + 0.48 * patch);
                        const w = rng.range(2.2, 4.4);
                        reedsA.push(rx, rz, h, rng.float() * Math.PI * 2);
                        reedsB.push(w, rng.range(0.08, 0.72));
                    }
                }
            }

            // 3. Clustered multi-height Date Palm groves (anchored first, then supplemented near shoreline if needed)
            const tryAddPalm = (px, pz, minSep = 8.5) =>
            {
                const ix = Math.round((px + half) / cell);
                const iz = Math.round((pz + half) / cell);
                if (ix < 4 || ix >= R - 4 || iz < 4 || iz >= R - 4) return false;
                if (wAt(ix, iz) > 0.14) return false;
                if (slopeAt(ix, iz) > 0.36) return false;
                for (let i = 0; i < palmPts.length; i++)
                {
                    if (Math.hypot(px - palmPts[i][0], pz - palmPts[i][1]) < minSep) return false;
                }
                const h = rng.range(12.5, 22.5);
                const lean = rng.range(0.06, 0.26);
                const leanAz = rng.float() * Math.PI * 2;
                const crownSc = rng.range(0.92, 1.32);
                const vh = rng.float();
                palmsA.push(px, pz, h, rng.float() * Math.PI * 2);
                palmsB.push(lean, leanAz, crownSc, vh);
                palmPts.push([px, pz]);
                // Soft elongated cast shadow projected along -sunDir.xz (anchors every palm crisply to the sand!)
                const cOffX = Math.cos(leanAz) * lean * h * 0.45;
                const cOffZ = Math.sin(leanAz) * lean * h * 0.45;
                shA.push(px + cOffX, pz + cOffZ, h * 0.32 * crownSc, h * 0.85);
                shB.push(0.54);
                return true;
            };

            const maxPalms = Math.min(280, 92 + Math.max(0, oasisCount - 1) * 44);
            for (const [ax, az, rad, cnt] of palmAnchors)
            {
                let placed = 0;
                for (let tries = 0; tries < cnt * 14 && placed < cnt && palmPts.length < maxPalms; tries++)
                {
                    const a = rng.float() * Math.PI * 2;
                    const r = Math.sqrt(rng.float()) * rad;
                    if (tryAddPalm(ax + Math.cos(a) * r, az + Math.sin(a) * r, 7.8)) placed++;
                }
            }
            // Fallback fill for presets without explicit anchors (e.g. Preset #10 crescent-dunes-oasis)
            if (palmAnchors.length === 0 && dryNearCells.length > 0)
            {
                const target = 42;
                for (let tries = 0; tries < 900 && palmPts.length < target; tries++)
                {
                    const c = dryNearCells[Math.floor(rng.float() * dryNearCells.length)];
                    tryAddPalm(c[0] + rng.signed() * 8, c[1] + rng.signed() * 8, 12.0);
                }
            }
        }

        // 4. Scattered faceted warm sandstone boulders & small pebble specks (matches reference clusters!)
        const tryAddBoulder = (bx, bz, minR, maxR, allowWet = false) =>
        {
            const ix = Math.round((bx + half) / cell);
            const iz = Math.round((bz + half) / cell);
            if (ix < 4 || ix >= R - 4 || iz < 4 || iz >= R - 4) return false;
            if (!allowWet && wAt(ix, iz) > 0.16) return false;
            if (slopeAt(ix, iz) > 0.44) return false;
            const s = rng.range(minR, maxR);
            const sx = s * rng.range(0.85, 1.45);
            const sy = s * rng.range(0.55, 1.05);
            const sz = s * rng.range(0.80, 1.35);
            bldA.push(bx, bz, sx, sy);
            bldB.push(sz, rng.float() * Math.PI * 2, rng.float());
            if (s > 1.8)
            {
                shA.push(bx, bz, Math.max(sx, sz) * 0.92, sy * 1.15);
                shB.push(-0.48); // negative alpha encodes boulder shadow for independent toggle
            }
            return true;
        };

        for (const [zx, zz, rad, cnt] of boulderZones)
        {
            for (let k = 0; k < cnt; k++)
            {
                const a = rng.float() * Math.PI * 2;
                const r = Math.sqrt(rng.float()) * rad;
                const bx = zx + Math.cos(a) * r;
                const bz = zz + Math.sin(a) * r;
                const isHero = rng.float() < 0.24;
                if (tryAddBoulder(bx, bz, isHero ? 3.8 : 1.0, isHero ? 7.6 : 2.8))
                {
                    // Add 1–3 tiny companion pebbles right next to each hero boulder
                    if (isHero)
                    {
                        const pCnt = rng.int(1, 3);
                        for (let p = 0; p < pCnt; p++)
                        {
                            tryAddBoulder(bx + rng.signed() * 9.5, bz + rng.signed() * 9.5, 0.85, 2.2);
                        }
                    }
                }
            }
        }
        // Sparse small desert pebble scatter near oases & sandbars
        if (oasisType !== 'none' && oasisCount > 0)
        {
            const pCnt = Math.min(220, 75 + Math.max(0, oasisCount - 1) * 32);
            for (let k = 0; k < pCnt; k++)
            {
                tryAddBoulder(rng.signed() * half * 0.72, rng.signed() * half * 0.72, 0.8, 2.2);
            }
        }

        // Upload instance buffers to GPU
        const gl = this.gl;
        const upload = (buf, arr) =>
        {
            gl.bindBuffer(gl.ARRAY_BUFFER, buf);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
        };
        this.palmCount = palmsA.length / 4;
        this.reedCount = reedsA.length / 4;
        this.boulderCount = bldA.length / 4;
        this.shadowCount = shA.length / 4;
        if (this.palmCount > 0) { upload(this.palmInstBufA, palmsA); upload(this.palmInstBufB, palmsB); }
        if (this.reedCount > 0) { upload(this.reedInstBufA, reedsA); upload(this.reedInstBufB, reedsB); }
        if (this.boulderCount > 0) { upload(this.boulderInstBufA, bldA); upload(this.boulderInstBufB, bldB); }
        if (this.shadowCount > 0) { upload(this.shadowInstBufA, shA); upload(this.shadowInstBufB, shB); }
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        this.ready = (this.palmCount + this.reedCount + this.boulderCount) > 0;
    }

    render({
        viewProj,
        eye,
        sunDir,
        sunLin,
        skyAmb,
        groundAmb,
        terrainTex,
        worldSpan,
        gridRes,
        timeSec,
        palette,
        windDirXZ = [-0.96, 0.28],
        windSpeed = 0.72,
        showPalms = true,
        showReeds = true,
        showBoulders = true
    })
    {
        if (!this.ready || !terrainTex) return;
        const gl = this.gl;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, terrainTex);

        // 1. Soft projected directional shadows draped on the sand (multiply/alpha blend, depthWrite off)
        if ((showPalms || showBoulders) && this.shadowCount > 0)
        {
            const p = this.progShadow;
            gl.useProgram(p);
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(false);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.disable(gl.CULL_FACE);
            gl.uniform1i(gl.getUniformLocation(p, 'uTerrainTex'), 0);
            gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uViewProj'), false, viewProj);
            gl.uniform4f(gl.getUniformLocation(p, 'uDomain'), worldSpan, gridRes, timeSec, windSpeed);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSunDir'), sunDir);
            gl.uniform2f(gl.getUniformLocation(p, 'uShadowMask'), showPalms ? 1.0 : 0.0, showBoulders ? 1.0 : 0.0);
            gl.bindVertexArray(this.shadowMesh.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, this.shadowMesh.indexCount, gl.UNSIGNED_SHORT, 0, this.shadowCount);
            gl.disable(gl.BLEND);
            gl.depthMask(true);
        }

        // 2. Faceted palette-matched sandstone boulders & pebbles
        if (showBoulders && this.boulderCount > 0)
        {
            const p = this.progBoulder;
            gl.useProgram(p);
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
            gl.enable(gl.CULL_FACE);
            gl.cullFace(gl.BACK);
            const bA = palette?.boulderA || palette?.rockA || [0.09, 0.03, 0.01];
            const bB = palette?.boulderB || palette?.rockB || [0.36, 0.12, 0.03];
            const sand = palette?.fine || [0.68, 0.42, 0.14];
            gl.uniform1i(gl.getUniformLocation(p, 'uTerrainTex'), 0);
            gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uViewProj'), false, viewProj);
            gl.uniform4f(gl.getUniformLocation(p, 'uDomain'), worldSpan, gridRes, timeSec, windSpeed);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSunDir'), sunDir);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSunLin'), sunLin);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSkyAmb'), skyAmb);
            gl.uniform3fv(gl.getUniformLocation(p, 'uGroundAmb'), groundAmb);
            gl.uniform3fv(gl.getUniformLocation(p, 'uBoulderA'), bA);
            gl.uniform3fv(gl.getUniformLocation(p, 'uBoulderB'), bB);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSandCol'), sand);
            gl.bindVertexArray(this.boulderMesh.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, this.boulderMesh.indexCount, gl.UNSIGNED_SHORT, 0, this.boulderCount);
        }

        // 3. Shoreline reed / sedge clumps (double-sided curved 3D blades)
        if (showReeds && this.reedCount > 0)
        {
            const p = this.progReed;
            gl.useProgram(p);
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
            gl.disable(gl.CULL_FACE);
            gl.uniform1i(gl.getUniformLocation(p, 'uTerrainTex'), 0);
            gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uViewProj'), false, viewProj);
            gl.uniform4f(gl.getUniformLocation(p, 'uDomain'), worldSpan, gridRes, timeSec, windSpeed);
            gl.uniform2f(gl.getUniformLocation(p, 'uWindDirXZ'), windDirXZ[0], windDirXZ[1]);
            gl.uniform3fv(gl.getUniformLocation(p, 'uCameraPos'), eye);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSunDir'), sunDir);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSunLin'), sunLin);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSkyAmb'), skyAmb);
            gl.uniform3fv(gl.getUniformLocation(p, 'uGroundAmb'), groundAmb);
            gl.bindVertexArray(this.reedMesh.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, this.reedMesh.indexCount, gl.UNSIGNED_SHORT, 0, this.reedCount);
        }

        // 4. Curved Date Palm trees (ringed trunk + double-sided arching feathery fronds)
        if (showPalms && this.palmCount > 0)
        {
            const p = this.progPalm;
            gl.useProgram(p);
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
            gl.disable(gl.CULL_FACE);
            gl.uniform1i(gl.getUniformLocation(p, 'uTerrainTex'), 0);
            gl.uniformMatrix4fv(gl.getUniformLocation(p, 'uViewProj'), false, viewProj);
            gl.uniform4f(gl.getUniformLocation(p, 'uDomain'), worldSpan, gridRes, timeSec, windSpeed);
            gl.uniform2f(gl.getUniformLocation(p, 'uWindDirXZ'), windDirXZ[0], windDirXZ[1]);
            gl.uniform3fv(gl.getUniformLocation(p, 'uCameraPos'), eye);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSunDir'), sunDir);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSunLin'), sunLin);
            gl.uniform3fv(gl.getUniformLocation(p, 'uSkyAmb'), skyAmb);
            gl.uniform3fv(gl.getUniformLocation(p, 'uGroundAmb'), groundAmb);
            gl.bindVertexArray(this.palmMesh.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, this.palmMesh.indexCount, gl.UNSIGNED_SHORT, 0, this.palmCount);
        }

        gl.enable(gl.CULL_FACE);
        gl.bindVertexArray(null);
    }

    dispose()
    {
        const gl = this.gl;
        for (const m of [this.palmMesh, this.reedMesh, this.boulderMesh, this.shadowMesh])
        {
            if (!m) continue;
            gl.deleteBuffer(m.bPos); gl.deleteBuffer(m.bNrm); gl.deleteBuffer(m.bMeta); gl.deleteBuffer(m.bIdx);
            gl.deleteVertexArray(m.vao);
        }
        for (const b of [
            this.palmInstBufA, this.palmInstBufB,
            this.reedInstBufA, this.reedInstBufB,
            this.boulderInstBufA, this.boulderInstBufB,
            this.shadowInstBufA, this.shadowInstBufB
        ])
        {
            if (b) gl.deleteBuffer(b);
        }
        for (const p of [this.progPalm, this.progReed, this.progBoulder, this.progShadow])
        {
            if (p) gl.deleteProgram(p);
        }
    }
}

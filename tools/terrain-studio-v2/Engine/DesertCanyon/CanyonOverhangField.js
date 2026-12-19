/*==========================================================================================================================================
                                                     CANYON OVERHANG FIELD (3D PUSH / PULL)
   Generates and interactively sculpts an RGBA32F 3D vector displacement field (dx, dy, dz, signedPushPull) for canyon & cliff walls,
   transforming vertical heightmap cliffs into true overhanging cornices, protruding caprock eyebrows, recessed soft-strata alcoves,
   and basal undercut notches — rendered directly by GpuErosionEngine5079's uVecDispTex pipeline with full 3D cross-product normals.

   Zero external dependencies; runs identically in browser WebGL2 and headless Node verification.
==========================================================================================================================================*/

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
}

export const DEFAULT_OVERHANG_PARAMS = Object.freeze({
    enabled: true,
    strength: 1.0,
    topProtrude: 11.5,   // meters outward on upper cliff / caprock brow
    midRecess: 9.5,      // meters inward on mid-wall alcoves / soft beds
    baseRecess: 6.5,     // meters inward on basal undercut notches
    strataLedge: 0.55,   // 0..1.5 extra alternating push/pull from strata hardness
    noiseScale: 1.0,     // 0.4..2.2 spatial frequency of protruding vs recessed bays
});

const PRESET_OVERHANG_TUNING = Object.freeze({
    's-bend-cathedral-canyon': { strength: 0.90, topProtrude: 10.5, midRecess: 8.5,  baseRecess: 5.5, strataLedge: 0.28, noiseScale: 1.05 },
    'overhanging-water-gorge': { strength: 1.38, topProtrude: 22.0, midRecess: 18.0, baseRecess: 15.5, strataLedge: 0.44, noiseScale: 1.05 },
    'emerald-slot-oasis':      { strength: 0.90, topProtrude: 9.5,  midRecess: 9.0,  baseRecess: 6.5, strataLedge: 0.48, noiseScale: 1.10 },
    'valley-of-fire-canyon':   { strength: 0.92, topProtrude: 11.0, midRecess: 9.0,  baseRecess: 6.0, strataLedge: 0.48, noiseScale: 0.95 },
    'monument-spire-corridor': { strength: 0.90, topProtrude: 10.5, midRecess: 8.8,  baseRecess: 6.0, strataLedge: 0.45, noiseScale: 0.95 },
    'twin-razor-fins':         { strength: 0.85, topProtrude: 9.5,  midRecess: 8.2,  baseRecess: 5.5, strataLedge: 0.45, noiseScale: 1.02 },
    'bryce-wall-street-hoodoos':{ strength: 0.90, topProtrude: 10.0, midRecess: 9.5, baseRecess: 6.2, strataLedge: 0.55, noiseScale: 1.15 },
    'twin-sandstone-arches':   { strength: 0.88, topProtrude: 10.2, midRecess: 8.5,  baseRecess: 5.8, strataLedge: 0.45, noiseScale: 0.95 },
    'pale-granite-pass':       { strength: 0.70, topProtrude: 8.0,  midRecess: 6.0,  baseRecess: 3.8, strataLedge: 0.25, noiseScale: 0.90 },
    'tassili-red-erg':         { strength: 0.66, topProtrude: 8.2,  midRecess: 6.8,  baseRecess: 4.2, strataLedge: 0.35, noiseScale: 0.88 },
    'capitol-monolith-dome':   { strength: 0.66, topProtrude: 8.2,  midRecess: 6.5,  baseRecess: 4.2, strataLedge: 0.35, noiseScale: 0.88 },
    'crescent-dunes-oasis':    { strength: 0.34, topProtrude: 4.0,  midRecess: 3.0,  baseRecess: 1.8, strataLedge: 0.14, noiseScale: 0.88 },
    'sand-dunes-oasis':        { enabled: false, strength: 0.0, topProtrude: 0.0, midRecess: 0.0, baseRecess: 0.0, strataLedge: 0.0, noiseScale: 0.85 },
});

export function getPresetOverhangDefaults(presetId) {
    const t = PRESET_OVERHANG_TUNING[presetId];
    return t ? { ...DEFAULT_OVERHANG_PARAMS, ...t } : { ...DEFAULT_OVERHANG_PARAMS };
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   Fast deterministic 3D value noise & 2-octave fBM (for natural buttress-by-buttress overhang variation)
---------------------------------------------------------------------------------------------------------------------------------------- */
function hash3(ix, iy, iz, seed) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1274126177);
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) * (1 / 4294967296);
}

function vnoise3(x, y, z, seed) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const uz = fz * fz * (3 - 2 * fz);
    const c000 = hash3(ix, iy, iz, seed),     c100 = hash3(ix + 1, iy, iz, seed);
    const c010 = hash3(ix, iy + 1, iz, seed), c110 = hash3(ix + 1, iy + 1, iz, seed);
    const c001 = hash3(ix, iy, iz + 1, seed), c101 = hash3(ix + 1, iy, iz + 1, seed);
    const c011 = hash3(ix, iy + 1, iz + 1, seed), c111 = hash3(ix + 1, iy + 1, iz + 1, seed);
    const x00 = c000 + (c100 - c000) * ux;
    const x10 = c010 + (c110 - c010) * ux;
    const x01 = c001 + (c101 - c001) * ux;
    const x11 = c011 + (c111 - c011) * ux;
    const y0 = x00 + (x10 - x00) * uy;
    const y1 = x01 + (x11 - x01) * uy;
    return y0 + (y1 - y0) * uz;
}

function fbm3(x, y, z, seed) {
    return vnoise3(x, y, z, seed) * 0.68 + vnoise3(x * 2.07 + 17.3, y * 1.93 - 9.1, z * 2.11 + 5.7, seed + 131) * 0.32;
}

function buildStrataHardnessSampler(strataBeds, baseM, enabled) {
    if (!enabled || !Array.isArray(strataBeds) || strataBeds.length === 0) return null;
    const tops = new Float32Array(strataBeds.length);
    const hard = new Float32Array(strataBeds.length);
    let y = Number(baseM) || 0;
    for (let i = 0; i < strataBeds.length; i++) {
        y += Math.max(0.5, Number(strataBeds[i].thicknessM) || 10);
        tops[i] = y;
        hard[i] = clamp(Number(strataBeds[i].hardness ?? 0.55), 0.05, 0.99);
    }
    const last = strataBeds.length - 1;
    const rawAt = (ey) => {
        for (let i = 0; i < last; i++) {
            if (ey <= tops[i]) return hard[i];
        }
        return hard[last];
    };
    // 5-tap smooth vertical filter across ~9 m prevents razor-sharp 1-row folds on ultra-steep cliff contacts while keeping bold strata ledges
    return (ey) => (
        rawAt(ey - 4.4) * 0.12 +
        rawAt(ey - 2.2) * 0.22 +
        rawAt(ey)       * 0.32 +
        rawAt(ey + 2.2) * 0.22 +
        rawAt(ey + 4.4) * 0.12
    );
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   Procedural 3D Canyon Overhang Field
   Computes displacement at workR = min(channels.res, maxRes) (default 512) so even 2048/4096 terrains stay fast (~30 ms) and light on VRAM.
   TERRAIN_RENDER_VERT/FRAG sample uVecDispTex bilinearly using textureSize(uVecDispTex, 0).
---------------------------------------------------------------------------------------------------------------------------------------- */
const PROBE_DISTS_M = [4, 9, 16, 25, 36, 50, 66];

export function buildOverhangField(channels, params = DEFAULT_OVERHANG_PARAMS, opts = {}) {
    const srcR = channels.res;
    const maxRes = Math.max(128, Math.min(1024, opts.maxRes || 512));
    const R = Math.min(srcR, maxRes);
    const n = R * R;
    const worldSpan = Number(opts.worldSpan || 1000);
    const half = worldSpan * 0.5;
    const cell = worldSpan / Math.max(1, R - 1);
    const invCell = 1 / cell;
    const innerFrac = Number(opts.falloffInner ?? 0.66);
    const outerFrac = Math.min(0.96, Number(opts.falloffOuter ?? 0.94));
    const seed = Math.floor(Number(opts.seed ?? 1042)) | 0;

    const procDisp = new Float32Array(n * 4);
    const wallNormalXZ = new Float32Array(n * 2);
    const wallMaskArr = new Float32Array(n);
    const hGrid = new Float32Array(n);
    const dryGrid = new Float32Array(n);

    const { bed, coarse, fine, water, cut } = channels;
    const roadBytes = opts.roadBytes || null; // optional Uint8Array(srcR*srcR*4)
    const boostSrc = opts.overhangBoost || null; // optional Float32Array(srcR*srcR) per-tile overhang multiplier
    const cutGrid = cut ? new Float32Array(n) : null;
    const boostGrid = boostSrc ? new Float32Array(n) : null;
    const scaleIdx = (srcR - 1) / Math.max(1, R - 1);

    for (let z = 0; z < R; z++) {
        const sz = Math.min(srcR - 1, Math.round(z * scaleIdx));
        const sRow = sz * srcR;
        const dRow = z * R;
        for (let x = 0; x < R; x++) {
            const sx = Math.min(srcR - 1, Math.round(x * scaleIdx));
            const si = sRow + sx;
            hGrid[dRow + x] = bed[si] + coarse[si] + fine[si];
            if (cutGrid) cutGrid[dRow + x] = Math.max(0, cut[si] || 0);
            if (boostGrid) boostGrid[dRow + x] = Math.max(0.25, Math.min(2.6, boostSrc[si] || 1.0));
            const wDepth = water ? water[si] : 0;
            let dry = 1.0 - smoothstep(0.03, 0.24, wDepth);
            if (roadBytes) {
                const rm = roadBytes[si * 4] * (1 / 255);
                if (rm > 0.02) dry *= (1.0 - smoothstep(0.02, 0.35, rm));
            }
            dryGrid[dRow + x] = dry;
        }
    }

    // 2-pass separable box blur for coherent outward cliff wall normals (avoids 1-texel spike normals)
    const hTmp = new Float32Array(n);
    const hSm = new Float32Array(hGrid);
    const blurRad = Math.max(1, Math.min(4, Math.round(3.6 / cell)));
    for (let pass = 0; pass < 2; pass++) {
        for (let z = 0; z < R; z++) {
            const row = z * R;
            for (let x = 0; x < R; x++) {
                const x0 = Math.max(0, x - blurRad);
                const x1 = Math.min(R - 1, x + blurRad);
                let sum = 0;
                for (let k = x0; k <= x1; k++) sum += hSm[row + k];
                hTmp[row + x] = sum / (x1 - x0 + 1);
            }
        }
        for (let z = 0; z < R; z++) {
            const z0 = Math.max(0, z - blurRad);
            const z1 = Math.min(R - 1, z + blurRad);
            const invC = 1 / (z1 - z0 + 1);
            const row = z * R;
            for (let x = 0; x < R; x++) {
                let sum = 0;
                for (let k = z0; k <= z1; k++) sum += hTmp[k * R + x];
                hSm[row + x] = sum * invC;
            }
        }
    }

    const strength = clamp(Number(params.strength ?? 1.0), 0, 2.0);
    const topProtrude = clamp(Number(params.topProtrude ?? 11.5), -20, 28);
    const midRecess = clamp(Number(params.midRecess ?? 9.5), -18, 26);
    const baseRecess = clamp(Number(params.baseRecess ?? 6.5), -14, 22);
    const strataLedge = clamp(Number(params.strataLedge ?? 0.55), 0, 1.8);
    const noiseScale = clamp(Number(params.noiseScale ?? 1.0), 0.35, 2.4);
    const enabled = params.enabled !== false && strength > 0.001;
    const sampleHard = buildStrataHardnessSampler(opts.strataBeds, opts.strataBaseM, opts.strataEnabled);
    const strikeRad = (Number(opts.strataStrike ?? 22) * Math.PI) / 180;
    const sinStrike = Math.sin(strikeRad);
    const cosStrike = Math.cos(strikeRad);
    const tanDip = Math.tan(clamp(Number(opts.strataDip ?? 5.5), -35, 35) * Math.PI / 180);
    const invStrataScale = 1.0 / Math.max(40.0, Number(opts.strataScale ?? 175));
    const windAzRad = (Number(opts.windAzimuth ?? 28) * Math.PI) / 180;
    const windDirX = Math.cos(windAzRad);
    const windDirZ = Math.sin(windAzRad);
    const windCutWeight = clamp(Number(opts.windCutWeight ?? 1.0), 0, 2.5);

    const kFreq = 0.0115 * noiseScale;
    const inv2Cell = 0.5 / cell;
    const invHalf = 1 / half;
    const activeIdx = [];
    let maxOutM = 0;
    let maxInM = 0;
    let overhangCells = 0;
    let recessCells = 0;

    for (let z = 1; z < R - 1; z++) {
        const wz = -half + z * cell;
        const rz = wz * invHalf;
        const row = z * R;
        for (let x = 1; x < R - 1; x++) {
            const wx = -half + x * cell;
            const rFrac = Math.hypot(wx * invHalf, rz);
            if (rFrac >= outerFrac) continue;

            const i = row + x;
            const gxS = (hSm[i + 1] - hSm[i - 1]) * inv2Cell;
            const gzS = (hSm[i + R] - hSm[i - R]) * inv2Cell;
            const slS = Math.hypot(gxS, gzS);
            if (slS < 0.24) continue;

            // Outward unit normal pointing downhill into open canyon air
            const invG = 1 / slS;
            const nx = -gxS * invG;
            const nz = -gzS * invG;
            wallNormalXZ[i * 2] = nx;
            wallNormalXZ[i * 2 + 1] = nz;

            const gxR = (hGrid[i + 1] - hGrid[i - 1]) * inv2Cell;
            const gzR = (hGrid[i + R] - hGrid[i - R]) * inv2Cell;
            const slR = Math.hypot(gxR, gzR);
            const sl = Math.max(slR * 0.92, slS * 1.18);

            const rimFade = 1.0 - smoothstep(innerFrac + 0.06, outerFrac - 0.02, rFrac);
            const wallMask = smoothstep(0.32, 1.28, sl) * rimFade * dryGrid[i];
            if (wallMask <= 0.002) continue;
            wallMaskArr[i] = wallMask;
            if (!enabled) continue;

            const hC = hGrid[i];
            // March forward (+n, into open canyon) to find local cliff foot & smooth distance to opposite canyon wall
            let footY = hC;
            let frontClear = 72.0;
            let prevDistF = 0.0;
            for (let p = 0; p < PROBE_DISTS_M.length; p++) {
                const dist = PROBE_DISTS_M[p];
                const px = Math.round(x + nx * dist * invCell);
                const pz = Math.round(z + nz * dist * invCell);
                if (px < 0 || px >= R || pz < 0 || pz >= R) break;
                const hp = hSm[pz * R + px];
                if (hp < footY) {
                    footY = hp;
                } else {
                    const rise = hp - footY;
                    if (rise > 4.0) {
                        const t = smoothstep(4.0, 12.0, rise);
                        const est = prevDistF + (dist - prevDistF) * (1.0 - t * 0.65);
                        if (est < frontClear) frontClear = est;
                        if (rise > 12.0) break;
                    }
                }
                prevDistF = dist;
            }
            // March backward (-n, into rock plateau/fin) to find local cliff rim & smooth fin thickness
            let rimY = hC;
            let backThick = 72.0;
            let prevDistB = 0.0;
            for (let p = 0; p < PROBE_DISTS_M.length; p++) {
                const dist = PROBE_DISTS_M[p];
                const px = Math.round(x - nx * dist * invCell);
                const pz = Math.round(z - nz * dist * invCell);
                if (px < 0 || px >= R || pz < 0 || pz >= R) break;
                const hp = hSm[pz * R + px];
                if (hp > rimY) {
                    rimY = hp;
                } else {
                    const drop = rimY - hp;
                    if (drop > 4.0) {
                        const t = smoothstep(4.0, 12.0, drop);
                        const est = prevDistB + (dist - prevDistB) * (1.0 - t * 0.65);
                        if (est < backThick) backThick = est;
                        if (drop > 12.0) break;
                    }
                }
                prevDistB = dist;
            }

            const wallH = rimY - footY;
            if (wallH < 9.0) continue;
            const hFade = smoothstep(9.0, 26.0, wallH);
            const hScale = clamp(wallH / 56.0, 0.44, 1.32);
            const u = clamp((hC - footY) / Math.max(12.0, wallH), 0, 1);

            // Vertical profile envelopes along the cliff face
            // Top brow overhangs boldly on upper ~60..95% of wall, tapering cleanly onto flat mesa rim
            const envTop = smoothstep(0.56, 0.80, u) * (1.0 - smoothstep(0.93, 1.005, u));
            // Mid-wall alcove pulls inward across ~24..78% of wall
            const envMid = smoothstep(0.22, 0.44, u) * (1.0 - smoothstep(0.62, 0.80, u));
            // Basal undercut notch hugs ~4..42% of wall, staying 0 right at floor/river contact (u < 0.035)
            const envBase = smoothstep(0.035, 0.14, u) * (1.0 - smoothstep(0.28, 0.45, u));

            // Organic buttress-to-alcove 3D noise patches (so *some* brows jut strongly and *some* bays tuck deeply inward)
            const nxC = wx * kFreq, nyC = hC * kFreq * 0.58, nzC = wz * kFreq;
            const patchTop = clamp((fbm3(nxC + 3.1, nyC * 0.45, nzC - 2.7, seed + 17) - 0.18) * 1.65, 0.05, 1.35);
            const patchMid = clamp((fbm3(nxC * 1.18 - 11.4, nyC * 0.82 + 4.0, nzC * 1.18 + 8.9, seed + 59) - 0.16) * 1.72, 0.05, 1.38);
            const patchBase = clamp((fbm3(nxC * 1.28 + 19.2, nyC * 0.40, nzC * 1.28 - 14.5, seed + 103) - 0.22) * 1.70, 0.0, 1.32);

            // Strata hardness coupling: soft beds undercut deeply inward; hard caprock beds jut outward
            let topBias = 1.0;
            let recBias = 1.0;
            let strataOff = 0.0;
            if (sampleHard) {
                // Match shader dip, strike, broad folding & lens wobble so overhang ledges never form dead-level rings
                const across = wx * sinStrike + wz * cosStrike;
                const shx = wx * invStrataScale, shz = wz * invStrataScale;
                const foldWarp = (fbm3(shx * 0.68, 0.0, shz * 0.68, seed + 193) - 0.5) * 30.0
                    + (fbm3(shx * 2.35, hC * 0.008, shz * 2.35, seed + 307) - 0.5) * 14.0;
                const stratY = hC + across * tanDip + foldWarp;
                const bh = sampleHard(stratY);
                const soft = clamp((0.68 - bh) / 0.52, 0, 1);
                const hard = clamp((bh - 0.42) / 0.50, 0, 1);
                topBias = 0.58 + 0.68 * hard;
                recBias = 0.52 + 0.96 * soft;
                const ledgeFade = smoothstep(0.05, 0.15, u) * (1.0 - smoothstep(0.93, 1.0, u));
                const ledgePatch = 0.35 + 1.05 * vnoise3(nxC * 1.65, nyC * 0.48, nzC * 1.65, seed + 211);
                strataOff = (bh - 0.54) * 2.0 * strataLedge * 4.4 * ledgeFade * ledgePatch;
            } else {
                // Subtle geological horizontal rib undulation even on maps without an authored strata column
                const rib = Math.sin(hC * 0.19 + fbm3(nxC * 0.9, 0.0, nzC * 0.9, seed + 271) * 4.2);
                const ledgeFade = smoothstep(0.06, 0.16, u) * (1.0 - smoothstep(0.93, 1.0, u));
                strataOff = rib * strataLedge * 2.6 * ledgeFade;
            }

            // Real GPU wind-erosion horizontal undercutting: wherever GPU bedrock loss `cut`
            // is recorded on a wind-exposed steep cliff, soft strata retreat physically inward.
            let erosionCutIn = 0.0;
            if (cutGrid && windCutWeight > 0.01) {
                const cLoss = cutGrid[i];
                if (cLoss > 0.04) {
                    const stoss = Math.max(0.0, -(nx * windDirX + nz * windDirZ));
                    const tang = Math.sqrt(Math.max(0.0, 1.0 - (nx * windDirX + nz * windDirZ) ** 2));
                    const wExpose = clamp(0.25 + 0.75 * stoss + 0.55 * tang, 0.2, 1.35);
                    const softMul = sampleHard ? clamp(0.30 + 1.15 * (1.0 - sampleHard(hC)), 0.3, 1.35) : 0.75;
                    const bandMask = smoothstep(0.04, 0.14, u) * (1.0 - smoothstep(0.90, 0.99, u));
                    erosionCutIn = Math.min(8.5, Math.sqrt(cLoss) * 1.45 * wExpose * softMul * windCutWeight * bandMask);
                }
            }

            const tileBoost = boostGrid ? boostGrid[i] : 1.0;
            let d = (
                topProtrude * envTop * patchTop * topBias
                - midRecess * envMid * patchMid * recBias
                - baseRecess * envBase * patchBase * recBias
                + strataOff
                - erosionCutIn
            ) * strength * tileBoost * wallMask * hFade * hScale;

            // Self-intersection guard against opposite canyon walls and thin fin/spire back-faces
            // (relaxed slightly when tileBoost > 1.25 so narrow overhanging water gorges can pinch tightly overhead)
            const outCap = tileBoost > 1.2 ? 32.0 : 22.0;
            const inCap = tileBoost > 1.2 ? 26.0 : 18.5;
            const clearFrac = tileBoost > 1.2 ? 0.38 : 0.28;
            if (d > 0) {
                d = Math.min(d, outCap, frontClear * clearFrac);
                if (d > maxOutM) maxOutM = d;
                if (d > 2.0) overhangCells++;
            } else if (d < 0) {
                d = -Math.min(-d, inCap, backThick * 0.28);
                if (-d > maxInM) maxInM = -d;
                if (d < -2.0) recessCells++;
            }

            const o = i * 4;
            procDisp[o] = nx * d;
            // Subtle downward droop on heavy protruding caprock eyebrows
            procDisp[o + 1] = d > 0 ? -d * 0.13 * envTop : d * 0.04;
            procDisp[o + 2] = nz * d;
            procDisp[o + 3] = clamp(d / 14.0, -1, 1);
            activeIdx.push(i);
        }
    }

    // 4 gentle smoothing passes over the displacement field to eliminate 1-row sawtooth creases on ultra-steep cliffs
    if (enabled && activeIdx.length > 0) {
        const scratch = new Float32Array(n * 4);
        const passes = R >= 384 ? 4 : 3;
        for (let pass = 0; pass < passes; pass++) {
            for (let k = 0; k < activeIdx.length; k++) {
                const i = activeIdx[k];
                const o = i * 4;
                const oL = o - 4, oR = o + 4, oU = o - R * 4, oD = o + R * 4;
                const m = 0.68 + 0.32 * wallMaskArr[i];
                scratch[o]     = (procDisp[o]     * 0.36 + (procDisp[oL]     + procDisp[oR]     + procDisp[oU]     + procDisp[oD])     * 0.16) * m;
                scratch[o + 1] = (procDisp[o + 1] * 0.36 + (procDisp[oL + 1] + procDisp[oR + 1] + procDisp[oU + 1] + procDisp[oD + 1]) * 0.16) * m;
                scratch[o + 2] = (procDisp[o + 2] * 0.36 + (procDisp[oL + 2] + procDisp[oR + 2] + procDisp[oU + 2] + procDisp[oD + 2]) * 0.16) * m;
                scratch[o + 3] = (procDisp[o + 3] * 0.36 + (procDisp[oL + 3] + procDisp[oR + 3] + procDisp[oU + 3] + procDisp[oD + 3]) * 0.16) * m;
            }
            for (let k = 0; k < activeIdx.length; k++) {
                const o = activeIdx[k] * 4;
                procDisp[o] = scratch[o];
                procDisp[o + 1] = scratch[o + 1];
                procDisp[o + 2] = scratch[o + 2];
                procDisp[o + 3] = scratch[o + 3];
            }
        }
    }

    return {
        res: R,
        procDisp,
        wallNormalXZ,
        wallMask: wallMaskArr,
        hGrid,
        stats: {
            res: R,
            activeCells: activeIdx.length,
            overhangCells,
            recessCells,
            maxOutM: Number(maxOutM.toFixed(2)),
            maxInM: Number(maxInM.toFixed(2)),
        },
    };
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   Combine procedural displacement + manual 3D sculpt displacement into an RGBA32F buffer ready for uVecDispTex
---------------------------------------------------------------------------------------------------------------------------------------- */
export function combineOverhangFields(outRgba, procDisp, sculptDisp, enabled, x0 = 0, z0 = 0, x1 = -1, z1 = -1, R = 0) {
    const n = outRgba.length >>> 2;
    if (x1 < 0 || R <= 0) {
        for (let i = 0; i < n; i++) {
            const o = i * 4;
            const s = i * 3;
            const px = enabled ? procDisp[o] : 0;
            const py = enabled ? procDisp[o + 1] : 0;
            const pz = enabled ? procDisp[o + 2] : 0;
            const pa = enabled ? procDisp[o + 3] : 0;
            const sx = sculptDisp ? sculptDisp[s] : 0;
            const sy = sculptDisp ? sculptDisp[s + 1] : 0;
            const sz = sculptDisp ? sculptDisp[s + 2] : 0;
            outRgba[o] = clamp(px + sx, -30, 30);
            outRgba[o + 1] = clamp(py + sy, -10, 10);
            outRgba[o + 2] = clamp(pz + sz, -30, 30);
            outRgba[o + 3] = clamp(pa, -1, 1);
        }
        return;
    }
    for (let z = z0; z <= z1; z++) {
        const row = z * R;
        for (let x = x0; x <= x1; x++) {
            const i = row + x;
            const o = i * 4;
            const s = i * 3;
            const px = enabled ? procDisp[o] : 0;
            const py = enabled ? procDisp[o + 1] : 0;
            const pz = enabled ? procDisp[o + 2] : 0;
            const pa = enabled ? procDisp[o + 3] : 0;
            outRgba[o] = clamp(px + sculptDisp[s], -30, 30);
            outRgba[o + 1] = clamp(py + sculptDisp[s + 1], -10, 10);
            outRgba[o + 2] = clamp(pz + sculptDisp[s + 2], -30, 30);
            outRgba[o + 3] = clamp(pa, -1, 1);
        }
    }
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   Interactive 3D Push / Pull / Smooth Wall Brush
   Uses 3D elevation-aware falloff so painting the upper wall pushes only the brow outward, while painting the mid/lower wall recesses it!
---------------------------------------------------------------------------------------------------------------------------------------- */
export function applyOverhangBrush(sculptDisp, field, worldSpan, brush) {
    const R = field.res;
    const half = worldSpan * 0.5;
    const cell = worldSpan / Math.max(1, R - 1);
    const radius = clamp(Number(brush.radius || 32), 6, 140);
    const strength = clamp(Number(brush.strength || 1.0), 0.1, 3.0);
    const mode = brush.mode; // 'push' | 'pull' | 'smooth'
    const hx = brush.x, hy = brush.y, hz = brush.z;
    const fbNx = brush.fallbackNx || 0;
    const fbNz = brush.fallbackNz || 0;
    const pad = radius + cell * 2;
    const x0 = clamp(Math.floor((hx - pad + half) / cell), 1, R - 2);
    const x1 = clamp(Math.ceil((hx + pad + half) / cell), 1, R - 2);
    const z0 = clamp(Math.floor((hz - pad + half) / cell), 1, R - 2);
    const z1 = clamp(Math.ceil((hz + pad + half) / cell), 1, R - 2);
    if (x0 > x1 || z0 > z1) return { modified: false, x0, z0, x1, z1 };

    const { wallNormalXZ, hGrid, procDisp } = field;
    const sign = mode === 'push' ? 1.0 : -1.0;
    const stepM = 1.65 * strength;
    let modified = false;

    if (mode === 'smooth') {
        const w = x1 - x0 + 1;
        const h = z1 - z0 + 1;
        const tmp = new Float32Array(w * h * 3);
        for (let z = z0; z <= z1; z++) {
            for (let x = x0; x <= x1; x++) {
                const i = z * R + x;
                const s = i * 3;
                const ti = ((z - z0) * w + (x - x0)) * 3;
                tmp[ti]     = sculptDisp[s];
                tmp[ti + 1] = sculptDisp[s + 1];
                tmp[ti + 2] = sculptDisp[s + 2];
            }
        }
        const blend = clamp(0.28 * strength, 0.05, 0.65);
        for (let z = z0 + 1; z < z1; z++) {
            const wz = -half + z * cell;
            for (let x = x0 + 1; x < x1; x++) {
                const wx = -half + x * cell;
                const i = z * R + x;
                const wy = hGrid[i] + procDisp[i * 4 + 1] + sculptDisp[i * 3 + 1];
                const d = Math.hypot(wx - hx, (wy - hy) * 1.05, wz - hz) / radius;
                if (d >= 1.0) continue;
                const f = (1 - d) * (1 - d) * blend;
                const ti = ((z - z0) * w + (x - x0)) * 3;
                const s = i * 3;
                for (let c = 0; c < 3; c++) {
                    const avg = (tmp[ti - 3 + c] + tmp[ti + 3 + c] + tmp[ti - w * 3 + c] + tmp[ti + w * 3 + c]) * 0.25;
                    sculptDisp[s + c] += (avg - tmp[ti + c]) * f;
                }
                modified = true;
            }
        }
        return { modified, x0, z0, x1, z1 };
    }

    for (let z = z0; z <= z1; z++) {
        const wz = -half + z * cell;
        const row = z * R;
        for (let x = x0; x <= x1; x++) {
            const wx = -half + x * cell;
            const i = row + x;
            const s = i * 3;
            const o = i * 4;
            const wy = hGrid[i] + procDisp[o + 1] + sculptDisp[s + 1];
            // Include vertical distance so sculpting top of cliff does not drag its base
            const dist3 = Math.hypot(wx + procDisp[o] + sculptDisp[s] - hx, (wy - hy) * 1.12, wz + procDisp[o + 2] + sculptDisp[s + 2] - hz);
            const t = dist3 / radius;
            if (t >= 1.0) continue;

            let nx = wallNormalXZ[i * 2];
            let nz = wallNormalXZ[i * 2 + 1];
            let nLen = Math.hypot(nx, nz);
            if (nLen < 0.25) {
                nx = fbNx;
                nz = fbNz;
                nLen = Math.hypot(nx, nz);
                if (nLen < 0.25) continue;
            }
            nx /= nLen;
            nz /= nLen;

            // Smooth bell falloff
            const fall = (1 - t * t) * (1 - t * t);
            const delta = sign * stepM * fall;
            sculptDisp[s]     = clamp(sculptDisp[s] + nx * delta, -28, 28);
            sculptDisp[s + 1] = clamp(sculptDisp[s + 1] + (sign > 0 ? -0.08 * delta : 0.03 * delta), -8, 8);
            sculptDisp[s + 2] = clamp(sculptDisp[s + 2] + nz * delta, -28, 28);
            modified = true;
        }
    }
    return { modified, x0, z0, x1, z1 };
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   Bilinear helper for sampling RGBA32F vector displacement at arbitrary world (wx, wz)
---------------------------------------------------------------------------------------------------------------------------------------- */
export function sampleVecDispBilinear(dispRgba, dispRes, worldSpan, wx, wz, out) {
    if (!dispRgba || dispRes <= 1) {
        out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0;
        return out;
    }
    const half = worldSpan * 0.5;
    const fx = clamp(((wx + half) / worldSpan) * (dispRes - 1), 0, dispRes - 1.0001);
    const fz = clamp(((wz + half) / worldSpan) * (dispRes - 1), 0, dispRes - 1.0001);
    const x0 = fx | 0, z0 = fz | 0;
    const x1 = x0 + 1 < dispRes ? x0 + 1 : x0;
    const z1 = z0 + 1 < dispRes ? z0 + 1 : z0;
    const tx = fx - x0, tz = fz - z0;
    const i00 = (z0 * dispRes + x0) * 4, i10 = (z0 * dispRes + x1) * 4;
    const i01 = (z1 * dispRes + x0) * 4, i11 = (z1 * dispRes + x1) * 4;
    const w00 = (1 - tx) * (1 - tz), w10 = tx * (1 - tz), w01 = (1 - tx) * tz, w11 = tx * tz;
    out[0] = dispRgba[i00] * w00 + dispRgba[i10] * w10 + dispRgba[i01] * w01 + dispRgba[i11] * w11;
    out[1] = dispRgba[i00 + 1] * w00 + dispRgba[i10 + 1] * w10 + dispRgba[i01 + 1] * w01 + dispRgba[i11 + 1] * w11;
    out[2] = dispRgba[i00 + 2] * w00 + dispRgba[i10 + 2] * w10 + dispRgba[i01 + 2] * w01 + dispRgba[i11 + 2] * w11;
    out[3] = dispRgba[i00 + 3] * w00 + dispRgba[i10 + 3] * w10 + dispRgba[i01 + 3] * w01 + dispRgba[i11 + 3] * w11;
    return out;
}

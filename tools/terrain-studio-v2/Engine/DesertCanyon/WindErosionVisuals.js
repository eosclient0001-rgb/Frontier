/*==========================================================================================================================================
  WindErosionVisuals.js — Physically-Driven 3D Wind Streamlines & Wall-Chipped Particle System
  ------------------------------------------------------------------------------------------------------------------------------------------
  Drives two coupled WebGL2 visual layers strictly from the live GPU terrain heightfield readback (`bed`, `coarse`, `fine`, `water`),
  the exact CPU mirror of `TERRAIN_INTEGRATE_FRAG`'s obstacle-wrapping wind solver (`Simulation/WindFieldDebug.js`), and the active
  authored stratigraphic column (`Simulation/StratigraphicColumn.js`, per-layer hardness, fracture, and mineral colour):

    1. Animated 3D Wind Erosion Streamlines — RK2-traced multi-altitude billboarded triangle ribbons that wrap around monoliths,
       funnel through the canyon corridor, compress over crests, and separate in lee wakes. Coloured by local wind speed & exact
       adjacent canyon-wall abrasion intensity (calm/deposit blue -> channeled cyan -> fast saltation amber -> active soft-layer
       wall abrasion coral-orange) with animated pulses travelling downwind at local flow speed.

    2. Wall-Chipped Sandstone Shards & Dust Plumes — up to 3,600 live instanced particles emitted via CDF weighted strictly by
       physical differential wall abrasion rate (steepness × wind exposure × (stoss + tangential shear) × (1 − sand shield) ×
       fracture / (0.09 + 3.4 × hardness²) × speed²). Soft fractured shale/mudstone seams visibly shed angular, sun-shaded
       tumbling rock chips (coloured from the exact detached strata bed, popping outward along the cliff normal, drifting with
       the wrapped wind, falling under 9.81 m/s² gravity, and bouncing onto talus aprons) alongside elongated wind-streaked
       saltation sand & silt-dust wisps.

  Zero external dependencies. Also exports pure-CPU builders for deterministic headless verification & raster proofing.
==========================================================================================================================================*/

import {
    sampleWindVector,
    WIND_SPEED_REF_MAX,
    fbm2D
} from '../Simulation/WindFieldDebug.js';
import { hexToRgb } from '../Simulation/StratigraphicColumn.js';
import { sampleVecDispBilinear } from './CanyonOverhangField.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const _tmpVd = [0, 0, 0, 0];
const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const srgbToLin = (c) => Math.pow(clamp(c, 0, 1), 2.2);

/* ----------------------------------------------------------------------------------------------------------------------------------------
   Precomputed Bed Table & Exact GPU `evalRockHardness3D` CPU Mirror
---------------------------------------------------------------------------------------------------------------------------------------- */
export function buildStrataLookup(params = {}) {
    const enabled = params.strataLayerEnabled !== false && params.strataColumnEnabled === true;
    const rawBeds = Array.isArray(params.strataBeds) ? params.strataBeds : [];
    const baseM = Number.isFinite(Number(params.strataColumnBaseM)) ? Number(params.strataColumnBaseM) : 0;
    const baseHardness = clamp(Number(params.rockHardness ?? 0.56), 0.05, 0.98);
    const strataStrength = clamp(Number(params.strataStrength ?? 0.78), 0, 1);
    const strataFreq = Math.max(0.2, Number(params.strataFreq ?? 10.5));
    const relief = Math.max(1.0, Number(params.relief ?? 175));
    const dipRad = (Number(params.strataDip ?? 0) * Math.PI) / 180;
    const strikeRad = (Number(params.strataStrike ?? 0) * Math.PI) / 180;
    const sinStrike = Math.sin(strikeRad);
    const cosStrike = Math.cos(strikeRad);
    const tanDip = Math.tan(dipRad);
    const seed = Number(params.seed ?? 0);

    const beds = [];
    let top = 0;
    for (let i = 0; i < Math.min(16, rawBeds.length); i++) {
        const b = rawBeds[i];
        const thick = Math.max(0.5, Number(b.thicknessM) || 10);
        top += thick;
        const rgb = hexToRgb(b.color || '#b87c52');
        beds.push({
            index: i,
            topM: top,
            bottomM: top - thick,
            hardness: clamp(Number(b.hardness ?? 0.55), 0.04, 0.99),
            fracture: clamp(Number(b.fracture ?? 0.50), 0.02, 1.0),
            porosity: clamp(Number(b.porosity ?? 0.16), 0.01, 1.0),
            linR: srgbToLin(rgb[0]),
            linG: srgbToLin(rgb[1]),
            linB: srgbToLin(rgb[2]),
            label: b.label || `Bed ${i + 1}`,
        });
    }
    return {
        enabled: enabled && beds.length > 0,
        beds,
        baseM,
        baseHardness,
        strataStrength,
        strataFreq,
        relief,
        sinStrike,
        cosStrike,
        tanDip,
        seed,
    };
}

export function sampleBedPropertiesAt(lookup, wx, y, wz) {
    const acrossStrike = wx * lookup.sinStrike + wz * lookup.cosStrike;
    const warp = (fbm2D((wx / lookup.relief) * 2.2 + lookup.seed, (wz / lookup.relief) * 2.2 + lookup.seed, 3, 0.55) - 0.5) * 14.0;
    const stratY = y + acrossStrike * lookup.tanDip + warp;

    if (lookup.enabled) {
        const localM = stratY - lookup.baseM;
        const beds = lookup.beds;
        let idx = beds.length - 1;
        if (localM <= 0) {
            idx = 0;
        } else {
            for (let i = 0; i < beds.length; i++) {
                if (localM <= beds[i].topM) { idx = i; break; }
            }
        }
        const bed = beds[idx];
        let bedH = bed.hardness;
        const blendM = 0.45;
        if (idx + 1 < beds.length) {
            const dTop = bed.topM - localM;
            if (dTop < blendM) bedH = mix(bedH, beds[idx + 1].hardness, 0.5 * (1 - clamp(dTop / blendM, 0, 1)));
        }
        if (idx > 0) {
            const dBot = localM - bed.bottomM;
            if (dBot < blendM) bedH = mix(beds[idx - 1].hardness, bedH, 0.5 + 0.5 * clamp(dBot / blendM, 0, 1));
        }
        return {
            hardness: clamp(mix(lookup.baseHardness, bedH, lookup.strataStrength), 0.04, 0.99),
            fracture: bed.fracture,
            bedIndex: idx,
            linR: bed.linR,
            linG: bed.linG,
            linB: bed.linB,
        };
    }

    const phase1 = (stratY / lookup.relief) * lookup.strataFreq * Math.PI * 2;
    const phase2 = phase1 * 2.7 + 1.3;
    const sq = smoothstep(-0.28, 0.28, Math.sin(phase1));
    const rib = 0.5 + 0.5 * Math.sin(phase2);
    const stratHard = mix(0.10, 0.96, 0.72 * sq + 0.28 * rib);
    const h = mix(
        lookup.baseHardness,
        mix(lookup.baseHardness * 0.35 + 0.05, Math.min(0.98, lookup.baseHardness * 0.55 + 0.46), stratHard),
        lookup.strataStrength
    );
    return {
        hardness: clamp(h, 0.04, 0.99),
        fracture: clamp(0.66 - 0.38 * h, 0.14, 0.88),
        bedIndex: -1,
        linR: mix(0.16, 0.48, h),
        linG: mix(0.07, 0.24, h),
        linB: mix(0.035, 0.11, h),
    };
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   Heightfield Helper & Cached Wind Vector Grid (exact mirror of WindFieldDebug / GPU shader)
---------------------------------------------------------------------------------------------------------------------------------------- */
function makeHeightSampler(channels, worldSpan) {
    const R = channels.res;
    const { bed, coarse, fine } = channels;
    const half = worldSpan * 0.5;
    const invSpan = (R - 1) / worldSpan;
    return (wx, wz) => {
        const fx = clamp((wx + half) * invSpan, 0, R - 1.0001);
        const fz = clamp((wz + half) * invSpan, 0, R - 1.0001);
        const x0 = fx | 0, z0 = fz | 0;
        const x1 = x0 + 1 < R ? x0 + 1 : x0;
        const z1 = z0 + 1 < R ? z0 + 1 : z0;
        const tx = fx - x0, tz = fz - z0;
        const i00 = z0 * R + x0, i10 = z0 * R + x1;
        const i01 = z1 * R + x0, i11 = z1 * R + x1;
        const h00 = bed[i00] + coarse[i00] + fine[i00];
        const h10 = bed[i10] + coarse[i10] + fine[i10];
        const h01 = bed[i01] + coarse[i01] + fine[i01];
        const h11 = bed[i11] + coarse[i11] + fine[i11];
        return mix(mix(h00, h10, tx), mix(h01, h11, tx), tz);
    };
}

export function buildWindFlowGrid(channels, params, worldSpan = 1000, gridN = 96) {
    const heightAt = makeHeightSampler(channels, worldSpan);
    const R = channels.res;
    const cellSize = worldSpan / Math.max(1, R - 1);
    const half = worldSpan * 0.5;
    const step = worldSpan / Math.max(1, gridN - 1);
    const windP = {
        azimuthDeg: Number(params.windAzimuth ?? 28),
        windSpeed: clamp(Number(params.windSpeed ?? 0.65), 0.05, 1.0),
        turbulence: clamp(Number(params.windTurbulence ?? 0.48), 0, 1),
        streamlining: clamp(Number(params.windStreamlining ?? 0.78), 0, 1),
        seed: Number(params.seed ?? 0),
        cellSize,
        phase: Number(params.windPhase ?? 0),
    };

    const count = gridN * gridN;
    const dirX = new Float32Array(count);
    const dirZ = new Float32Array(count);
    const speed = new Float32Array(count);
    const exposure = new Float32Array(count);
    const slopeAlong = new Float32Array(count);
    const wrapDeflect = new Float32Array(count);
    const surfH = new Float32Array(count);

    for (let j = 0; j < gridN; j++) {
        const wz = -half + j * step;
        for (let i = 0; i < gridN; i++) {
            const wx = -half + i * step;
            const s = sampleWindVector(windP, wx, wz, heightAt);
            const idx = j * gridN + i;
            dirX[idx] = s.dirX;
            dirZ[idx] = s.dirZ;
            speed[idx] = s.speed;
            exposure[idx] = s.exposure;
            slopeAlong[idx] = s.slopeAlong;
            wrapDeflect[idx] = s.wrapDeflect;
            surfH[idx] = s.height;
        }
    }
    return {
        gridN, worldSpan, half, step, windP,
        dirX, dirZ, speed, exposure, slopeAlong, wrapDeflect, surfH,
        heightAt,
    };
}

export function sampleFlowGrid(flow, wx, wz, out) {
    const N = flow.gridN;
    const fx = clamp((wx + flow.half) / flow.step, 0, N - 1.0001);
    const fz = clamp((wz + flow.half) / flow.step, 0, N - 1.0001);
    const x0 = fx | 0, z0 = fz | 0;
    const x1 = x0 + 1 < N ? x0 + 1 : x0;
    const z1 = z0 + 1 < N ? z0 + 1 : z0;
    const tx = fx - x0, tz = fz - z0;
    const w00 = (1 - tx) * (1 - tz), w10 = tx * (1 - tz);
    const w01 = (1 - tx) * tz, w11 = tx * tz;
    const i00 = z0 * N + x0, i10 = z0 * N + x1;
    const i01 = z1 * N + x0, i11 = z1 * N + x1;
    let dx = flow.dirX[i00] * w00 + flow.dirX[i10] * w10 + flow.dirX[i01] * w01 + flow.dirX[i11] * w11;
    let dz = flow.dirZ[i00] * w00 + flow.dirZ[i10] * w10 + flow.dirZ[i01] * w01 + flow.dirZ[i11] * w11;
    const dl = Math.hypot(dx, dz);
    if (dl > 1e-4) { dx /= dl; dz /= dl; } else { dx = 1; dz = 0; }
    out.dirX = dx;
    out.dirZ = dz;
    out.speed = flow.speed[i00] * w00 + flow.speed[i10] * w10 + flow.speed[i01] * w01 + flow.speed[i11] * w11;
    out.exposure = flow.exposure[i00] * w00 + flow.exposure[i10] * w10 + flow.exposure[i01] * w01 + flow.exposure[i11] * w11;
    out.slopeAlong = flow.slopeAlong[i00] * w00 + flow.slopeAlong[i10] * w10 + flow.slopeAlong[i01] * w01 + flow.slopeAlong[i11] * w11;
    out.wrapDeflect = flow.wrapDeflect[i00] * w00 + flow.wrapDeflect[i10] * w10 + flow.wrapDeflect[i01] * w01 + flow.wrapDeflect[i11] * w11;
    out.surfH = flow.surfH[i00] * w00 + flow.surfH[i10] * w10 + flow.surfH[i01] * w01 + flow.surfH[i11] * w11;
    return out;
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   Physical Wall-Chipping Spawn Table (weighted strictly by differential wind abrasion rate)
---------------------------------------------------------------------------------------------------------------------------------------- */
export function buildWallChipSpawnTable(channels, flow, strataLookup, params = {}, worldSpan = 1000) {
    const R = channels.res;
    const { bed, coarse, fine, water } = channels;
    const half = worldSpan * 0.5;
    const cell = worldSpan / Math.max(1, R - 1);
    // Stride keeps table build < 4 ms even on 512×512 grids while capturing every thin 9m cliff seam
    const stride = R >= 480 ? 2 : 1;
    const abrasionScale = clamp(Number(params.windErosionRate ?? 0.9) * Number(params.windAbrasion ?? 0.95), 0.15, 2.4);
    const falloffOuter = worldSpan * 0.44;
    const tmp = { dirX: 1, dirZ: 0, speed: 0, exposure: 0, slopeAlong: 0, wrapDeflect: 0, surfH: 0 };

    // Collect top weighted cliff-wall cells (packed as parallel arrays for fast CDF binary search)
    const cap = 16000;
    const px = new Float32Array(cap);
    const py = new Float32Array(cap);
    const pz = new Float32Array(cap);
    const nx = new Float32Array(cap);
    const ny = new Float32Array(cap);
    const nz = new Float32Array(cap);
    const cr = new Float32Array(cap);
    const cg = new Float32Array(cap);
    const cb = new Float32Array(cap);
    const wt = new Float32Array(cap);
    const hardArr = new Float32Array(cap);
    const fracArr = new Float32Array(cap);
    let count = 0;

    // Also store a coarse 96×96 abrasion-intensity lookup so streamlines light up bright orange near active eroding walls
    const aN = flow.gridN;
    const abrasionGrid = new Float32Array(aN * aN);

    const hAtIdx = (ix, iz) => {
        const k = iz * R + ix;
        return bed[k] + coarse[k] + fine[k];
    };

    const margin = Math.max(2, stride);
    for (let z = margin; z < R - margin; z += stride) {
        const wz = -half + z * cell;
        for (let x = margin; x < R - margin; x += stride) {
            const wx = -half + x * cell;
            if (Math.hypot(wx, wz) > falloffOuter) continue;
            const k = z * R + x;
            if (water[k] > 0.04) continue;
            const fineHere = fine[k];
            if (fineHere > 1.1) continue;

            const gx = (hAtIdx(x + 1, z) - hAtIdx(x - 1, z)) / (2 * cell);
            const gz = (hAtIdx(x, z + 1) - hAtIdx(x, z - 1)) / (2 * cell);
            const slope = Math.hypot(gx, gz);
            if (slope < 0.36) continue;

            const steep = smoothstep(0.36, 1.30, slope);
            const invN = 1.0 / Math.hypot(gx, 1.0, gz);
            const outNx = -gx * invN;
            const outNy = invN;
            const outNz = -gz * invN;

            sampleFlowGrid(flow, wx, wz, tmp);
            if (tmp.exposure < 0.16) continue;
            const slopeAlong = gx * tmp.dirX + gz * tmp.dirZ;
            const tangential = Math.max(0, slope - Math.abs(slopeAlong));
            const stoss = smoothstep(-0.18, 0.72, slopeAlong);
            const graze = smoothstep(0.18, 1.05, tangential) * (0.45 + 0.55 * clamp(Number(params.windStreamlining ?? 0.8), 0, 1));
            const faceGate = Math.max(stoss, graze * 0.88);
            if (faceGate < 0.08) continue;

            const rockY = bed[k];
            const prop = sampleBedPropertiesAt(strataLookup, wx, rockY, wz);
            const sandShield = 1.0 - smoothstep(0.06, 0.78, fineHere);
            const hardnessResist = 0.09 + 3.40 * prop.hardness * prop.hardness;
            const fracFactor = 0.22 + 1.48 * prop.fracture;
            const speedNorm = tmp.speed / WIND_SPEED_REF_MAX;

            const rate = steep * tmp.exposure * (0.28 + 0.95 * stoss + 0.82 * graze + 0.35 * tmp.wrapDeflect)
                * sandShield * fracFactor * (speedNorm * speedNorm) * abrasionScale / hardnessResist;
            if (rate < 0.012) continue;

            // Scatter max abrasion rate into the streamline abrasion grid
            const ax = clamp(((wx + half) / worldSpan) * (aN - 1), 0, aN - 1) | 0;
            const az = clamp(((wz + half) / worldSpan) * (aN - 1), 0, aN - 1) | 0;
            const aVal = clamp(rate * 0.65, 0, 1.4);
            const ai = az * aN + ax;
            if (aVal > abrasionGrid[ai]) abrasionGrid[ai] = aVal;

            const vd = params.vecDisp && params.vecDispRes > 1
                ? sampleVecDispBilinear(params.vecDisp, params.vecDispRes, worldSpan, wx, wz, _tmpVd)
                : null;
            const sxW = vd ? wx + vd[0] : wx;
            const syW = (vd ? rockY + vd[1] : rockY) + Math.min(0.6, coarse[k] * 0.5);
            const szW = vd ? wz + vd[2] : wz;

            // Reservoir/stride guard if more than 16k active cells
            if (count < cap) {
                px[count] = sxW;
                py[count] = syW;
                pz[count] = szW;
                nx[count] = outNx;
                ny[count] = outNy;
                nz[count] = outNz;
                cr[count] = prop.linR;
                cg[count] = prop.linG;
                cb[count] = prop.linB;
                wt[count] = rate;
                hardArr[count] = prop.hardness;
                fracArr[count] = prop.fracture;
                count++;
            } else {
                // Keep strongest eroding faces when table is saturated (deterministic hash slot)
                const slot = ((x * 73856093) ^ (z * 19349663)) >>> 0;
                const j = slot % cap;
                if (rate > wt[j]) {
                    px[j] = sxW; py[j] = syW; pz[j] = szW;
                    nx[j] = outNx; ny[j] = outNy; nz[j] = outNz;
                    cr[j] = prop.linR; cg[j] = prop.linG; cb[j] = prop.linB;
                    wt[j] = rate; hardArr[j] = prop.hardness; fracArr[j] = prop.fracture;
                }
            }
        }
    }

    // Max-biased 3×3 dilation followed by gentle 3×3 smooth so thin vertical eroding walls
    // keep vivid abrasion signal on adjacent streamlines (within ~12–25 m) without washing out.
    const tmpG = new Float32Array(aN * aN);
    for (let z = 0; z < aN; z++) {
        const zm = z > 0 ? z - 1 : z, zp = z + 1 < aN ? z + 1 : z;
        for (let x = 0; x < aN; x++) {
            const xm = x > 0 ? x - 1 : x, xp = x + 1 < aN ? x + 1 : x;
            const c = abrasionGrid[z * aN + x];
            const mx = Math.max(
                c,
                abrasionGrid[z * aN + xm] * 0.78, abrasionGrid[z * aN + xp] * 0.78,
                abrasionGrid[zm * aN + x] * 0.78, abrasionGrid[zp * aN + x] * 0.78,
                abrasionGrid[zm * aN + xm] * 0.58, abrasionGrid[zm * aN + xp] * 0.58,
                abrasionGrid[zp * aN + xm] * 0.58, abrasionGrid[zp * aN + xp] * 0.58
            );
            tmpG[z * aN + x] = mx;
        }
    }
    for (let z = 0; z < aN; z++) {
        const zm = z > 0 ? z - 1 : z, zp = z + 1 < aN ? z + 1 : z;
        for (let x = 0; x < aN; x++) {
            const xm = x > 0 ? x - 1 : x, xp = x + 1 < aN ? x + 1 : x;
            const avg = (
                tmpG[z * aN + x] * 0.36
                + (tmpG[z * aN + xm] + tmpG[z * aN + xp] + tmpG[zm * aN + x] + tmpG[zp * aN + x]) * 0.11
                + (tmpG[zm * aN + xm] + tmpG[zm * aN + xp] + tmpG[zp * aN + xm] + tmpG[zp * aN + xp]) * 0.05
            );
            abrasionGrid[z * aN + x] = clamp(avg * 1.15, 0, 1.0);
        }
    }

    // Build cumulative distribution function (CDF) for O(log N) weighted sampling
    const cdf = new Float32Array(count);
    let totalW = 0;
    let softWeight = 0, hardWeight = 0;
    for (let i = 0; i < count; i++) {
        totalW += wt[i];
        cdf[i] = totalW;
        if (hardArr[i] < 0.35) softWeight += wt[i];
        else if (hardArr[i] > 0.70) hardWeight += wt[i];
    }
    if (totalW > 1e-9) {
        const inv = 1.0 / totalW;
        for (let i = 0; i < count; i++) cdf[i] *= inv;
        if (count > 0) cdf[count - 1] = 1.0;
    }

    return {
        count, px, py, pz, nx, ny, nz, cr, cg, cb, wt, cdf,
        totalWeight: totalW,
        softShare: totalW > 0 ? softWeight / totalW : 0,
        hardShare: totalW > 0 ? hardWeight / totalW : 0,
        abrasionGrid,
    };
}

function sampleAbrasionGrid(flow, grid, wx, wz) {
    const N = flow.gridN;
    const fx = clamp((wx + flow.half) / flow.step, 0, N - 1.0001);
    const fz = clamp((wz + flow.half) / flow.step, 0, N - 1.0001);
    const x0 = fx | 0, z0 = fz | 0;
    const x1 = x0 + 1 < N ? x0 + 1 : x0;
    const z1 = z0 + 1 < N ? z0 + 1 : z0;
    const tx = fx - x0, tz = fz - z0;
    const i00 = z0 * N + x0, i10 = z0 * N + x1;
    const i01 = z1 * N + x0, i11 = z1 * N + x1;
    return mix(mix(grid[i00], grid[i10], tx), mix(grid[i01], grid[i11], tx), tz);
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   RK2 3D Wind Streamline Ribbon Builder (terrain-following + multi-altitude canyon bands)
---------------------------------------------------------------------------------------------------------------------------------------- */
export function buildWindStreamlines(flow, abrasionGrid, strataLookup, opts = {}) {
    const az = (Number(flow.windP.azimuthDeg) || 0) * Math.PI / 180;
    const baseX = Math.cos(az);
    const baseZ = Math.sin(az);
    const perpX = -baseZ;
    const perpZ = baseX;
    const bound = flow.half * 0.86;
    const stepLen = opts.stepLen ?? 8.0;
    const maxSteps = opts.maxSteps ?? 108;

    // 4 altitude bands anchored cleanly inside the canyon & skimming just over crests (no high sky clutter)
    const bands = opts.bands ?? [
        { clearanceM: 6.5,  lines: 20, phaseOff: 0.0, maxRimCapM: 18 },
        { clearanceM: 18.0, lines: 24, phaseOff: 1.7, maxRimCapM: 22 },
        { clearanceM: 38.0, lines: 20, phaseOff: 3.4, maxRimCapM: 26 },
        { clearanceM: 64.0, lines: 14, phaseOff: 5.1, maxRimCapM: 28 },
    ];
    // 2 staggered launch rows so leeward & mid-canyon corridors stay evenly traced
    const launchOffsets = [-bound * 0.90, -bound * 0.22];

    const s1 = { dirX: 1, dirZ: 0, speed: 0, exposure: 0, slopeAlong: 0, wrapDeflect: 0, surfH: 0 };
    const s2 = { dirX: 1, dirZ: 0, speed: 0, exposure: 0, slopeAlong: 0, wrapDeflect: 0, surfH: 0 };

    const lines = [];
    let lineIdx = 0;
    for (const band of bands) {
        for (let row = 0; row < launchOffsets.length; row++) {
            const nLines = row === 0 ? band.lines : Math.max(8, Math.floor(band.lines * 0.65));
            const alongStart = launchOffsets[row];
            for (let k = 0; k < nLines; k++) {
                const u = nLines > 1 ? (k / (nLines - 1)) * 2 - 1 : 0;
                const stagger = ((k * 0.6180339 + row * 0.37) % 1 - 0.5) * 24.0;
                const cross = u * bound * 0.86 + (row === 1 ? (bound / nLines) * 0.55 : 0);
                let x = baseX * (alongStart + stagger) + perpX * cross;
                let z = baseZ * (alongStart + stagger) + perpZ * cross;
                // Pull corner seeds gently inside the circular falloff rim
                const r0 = Math.hypot(x, z);
                if (r0 > bound * 0.98) {
                    const sc = (bound * 0.96) / r0;
                    x *= sc; z *= sc;
                }

                const pts = [];
                let arc = 0;
                const gh0 = flow.heightAt(x, z);
                const rimCompress = (gh) => {
                    // Gently hug crests closely instead of soaring 64 m into empty sky above high rims
                    const highT = smoothstep(95, 190, gh);
                    return gh + mix(band.clearanceM, Math.min(band.clearanceM, band.maxRimCapM), highT);
                };
                let smoothY = rimCompress(gh0);
                const stepsHere = row === 0 ? maxSteps : Math.floor(maxSteps * 0.66);
                for (let st = 0; st < stepsHere; st++) {
                    if (Math.hypot(x, z) > bound * 1.02) break;
                    sampleFlowGrid(flow, x, z, s1);
                    const mx = x + s1.dirX * stepLen * 0.5;
                    const mz = z + s1.dirZ * stepLen * 0.5;
                    sampleFlowGrid(flow, mx, mz, s2);

                    const gh = flow.heightAt(x, z);
                    // Look slightly ahead so streamlines lift smoothly before rising cliffs instead of kinking vertically
                    const ghAhead = flow.heightAt(x + s1.dirX * 18, z + s1.dirZ * 18);
                    const ghAhead2 = flow.heightAt(x + s1.dirX * 36, z + s1.dirZ * 36);
                    const envH = Math.max(gh, ghAhead * 0.92 + gh * 0.08, ghAhead2 * 0.72 + gh * 0.28);
                    const targetY = rimCompress(envH);
                    const follow = band.clearanceM < 25 ? 0.22 : 0.14;
                    smoothY = mix(smoothY, targetY, follow);
                    const minClear = gh + Math.min(4.2, band.clearanceM * 0.55);
                    if (smoothY < minClear) smoothY = minClear;

                    const spdNorm = clamp(s1.speed / WIND_SPEED_REF_MAX, 0, 1);
                    let abr = abrasionGrid ? sampleAbrasionGrid(flow, abrasionGrid, x, z) : 0;
                    if (abr > 0.015 && strataLookup && band.clearanceM < 55) {
                        const nearBed = sampleBedPropertiesAt(strataLookup, x, gh, z);
                        const softBoost = mix(1.45, 0.62, nearBed.hardness);
                        abr = clamp(abr * softBoost * (band.clearanceM < 24 ? 1.30 : 0.95), 0, 1);
                    } else if (band.clearanceM >= 55) {
                        abr *= 0.35;
                    }

                    pts.push(x, smoothY, z, arc, spdNorm, abr);

                    x += s2.dirX * stepLen;
                    z += s2.dirZ * stepLen;
                    arc += stepLen;
                }
                const nPts = pts.length / 6;
                if (nPts >= 8) {
                    // 3-pass gentle Laplacian smoothing for silky aerodynamic CFD curves (keeps ground clearance)
                    for (let pass = 0; pass < 3; pass++) {
                        let prevY = pts[1];
                        for (let i = 1; i < nPts - 1; i++) {
                            const o = i * 6;
                            const curY = pts[o + 1];
                            const nextY = pts[o + 7];
                            const ny = prevY * 0.25 + curY * 0.50 + nextY * 0.25;
                            const minC = flow.heightAt(pts[o], pts[o + 2]) + 3.0;
                            pts[o + 1] = ny < minC ? minC : ny;
                            prevY = curY;
                        }
                    }
                    lines.push({
                        pts,
                        count: nPts,
                        phase: band.phaseOff + lineIdx * 0.83,
                        bandClearance: band.clearanceM,
                    });
                    lineIdx++;
                }
            }
        }
    }

    // Pack into non-indexed billboarded TRIANGLES (11 floats/vert: pos3, tan3, side, arc, spd, abr, fadePhase)
    // Note: keep phase in separate float -> 12 floats/vert (3 vec4 attributes)
    let totalTris = 0;
    for (const l of lines) totalTris += (l.count - 1) * 2;
    const verts = new Float32Array(totalTris * 3 * 12);
    let o = 0;
    const writeV = (px, py, pz, tx, ty, tz, side, arc, spd, abr, fade, phase) => {
        verts[o++] = px; verts[o++] = py; verts[o++] = pz; verts[o++] = side;
        verts[o++] = tx; verts[o++] = ty; verts[o++] = tz; verts[o++] = fade;
        verts[o++] = arc; verts[o++] = spd; verts[o++] = abr; verts[o++] = phase;
    };

    for (const l of lines) {
        const p = l.pts;
        const n = l.count;
        const phase = l.phase;
        for (let i = 0; i < n - 1; i++) {
            const i0 = i * 6, i1 = (i + 1) * 6;
            const ip = Math.max(0, i - 1) * 6;
            const inx = Math.min(n - 1, i + 2) * 6;

            let t0x = p[i1] - p[ip], t0y = p[i1 + 1] - p[ip + 1], t0z = p[i1 + 2] - p[ip + 2];
            const l0 = Math.hypot(t0x, t0y, t0z) || 1;
            t0x /= l0; t0y /= l0; t0z /= l0;

            let t1x = p[inx] - p[i0], t1y = p[inx + 1] - p[i0 + 1], t1z = p[inx + 2] - p[i0 + 2];
            const l1 = Math.hypot(t1x, t1y, t1z) || 1;
            t1x /= l1; t1y /= l1; t1z /= l1;

            const u0 = i / (n - 1), u1 = (i + 1) / (n - 1);
            const f0 = smoothstep(0.0, 0.14, u0) * (1 - smoothstep(0.84, 1.0, u0));
            const f1 = smoothstep(0.0, 0.14, u1) * (1 - smoothstep(0.84, 1.0, u1));

            const x0 = p[i0], y0 = p[i0 + 1], z0 = p[i0 + 2], a0 = p[i0 + 3], s0 = p[i0 + 4], e0 = p[i0 + 5];
            const x1 = p[i1], y1 = p[i1 + 1], z1 = p[i1 + 2], a1 = p[i1 + 3], s1v = p[i1 + 4], e1 = p[i1 + 5];

            writeV(x0, y0, z0, t0x, t0y, t0z, -1, a0, s0, e0, f0, phase);
            writeV(x0, y0, z0, t0x, t0y, t0z,  1, a0, s0, e0, f0, phase);
            writeV(x1, y1, z1, t1x, t1y, t1z,  1, a1, s1v, e1, f1, phase);

            writeV(x0, y0, z0, t0x, t0y, t0z, -1, a0, s0, e0, f0, phase);
            writeV(x1, y1, z1, t1x, t1y, t1z,  1, a1, s1v, e1, f1, phase);
            writeV(x1, y1, z1, t1x, t1y, t1z, -1, a1, s1v, e1, f1, phase);
        }
    }

    return {
        lines,
        vertexData: verts,
        vertexCount: totalTris * 3,
        lineCount: lines.length,
    };
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   WebGL2 ES 3.00 Shaders (Streamline Ribbons + Faceted Wall-Chipped Shards & Dust Wisps)
---------------------------------------------------------------------------------------------------------------------------------------- */
const STREAMLINE_VERT = `#version 300 es
precision highp float;

layout(location = 0) in vec4 aPosSide;  // xyz world pos, w ribbon side (-1/+1)
layout(location = 1) in vec4 aTanFade;  // xyz unit tangent, w end fade (0..1)
layout(location = 2) in vec4 aFlowMeta; // x arcLenM, y speedNorm, z abrasionNorm, w phase

uniform mat4 uViewProj;
uniform vec3 uCameraPos;
uniform float uWidthScale;

out float vSide;
out float vFade;
out float vArc;
out float vSpeed;
out float vAbrasion;
out float vPhase;
out float vCamDist;

void main() {
  vec3 pos = aPosSide.xyz;
  vec3 tanDir = aTanFade.xyz;
  vec3 toCam = uCameraPos - pos;
  float camDist = max(1.0, length(toCam));
  vec3 viewDir = toCam / camDist;

  vec3 right = cross(viewDir, tanDir);
  float rl = length(right);
  right = rl > 1e-4 ? right / rl : vec3(1.0, 0.0, 0.0);

  float energy = max(aFlowMeta.y, aFlowMeta.z * 1.15);
  float distScale = clamp(camDist / 340.0, 0.24, 1.75);
  float halfW = mix(0.36, 1.04, clamp(energy, 0.0, 1.0)) * distScale * uWidthScale * (0.48 + 0.52 * aTanFade.w);
  vec3 worldPos = pos + right * (aPosSide.w * halfW);

  vSide = aPosSide.w;
  vFade = aTanFade.w;
  vArc = aFlowMeta.x;
  vSpeed = aFlowMeta.y;
  vAbrasion = aFlowMeta.z;
  vPhase = aFlowMeta.w;
  vCamDist = camDist;

  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

const STREAMLINE_FRAG = `#version 300 es
precision highp float;

in float vSide;
in float vFade;
in float vArc;
in float vSpeed;
in float vAbrasion;
in float vPhase;
in float vCamDist;

uniform float uTime;
uniform float uOpacity;
uniform vec3 uFogLin;

out vec4 outColor;

void main() {
  float across = 1.0 - smoothstep(0.10, 1.0, abs(vSide));
  if (across <= 0.004) discard;
  float core = 1.0 - smoothstep(0.0, 0.42, abs(vSide));

  // Travelling downwind flow pulses moving at proportional local speed
  float wave = fract(vArc * 0.0145 - uTime * (0.30 + 0.56 * vSpeed) + vPhase * 0.15915);
  float tail = smoothstep(0.06, 0.72, wave) * (1.0 - smoothstep(0.82, 0.99, wave));
  float head = smoothstep(0.68, 0.86, wave) * (1.0 - smoothstep(0.88, 0.98, wave));
  float ribbonPulse = 0.20 + 0.80 * tail;

  // Soft near-camera fade so low ground-level orbits never get crossed by a thick ribbon right in front of the lens
  float nearFade = smoothstep(18.0, 62.0, vCamDist);

  // Scientific wind-erosion ramp: calm/deposit steel-blue -> channeled cyan -> fast amber -> active wall-abrasion coral-orange
  vec3 cCalm = vec3(0.04, 0.20, 0.56);
  vec3 cFlow = vec3(0.03, 0.56, 0.68);
  vec3 cFast = vec3(0.88, 0.44, 0.05);
  vec3 cAbr  = vec3(0.98, 0.11, 0.025);

  vec3 col = mix(cCalm, cFlow, smoothstep(0.08, 0.48, vSpeed));
  col = mix(col, cFast, smoothstep(0.48, 0.88, vSpeed));
  float abrMask = smoothstep(0.10, 0.68, vAbrasion);
  col = mix(col, cAbr, abrMask * 0.92);
  col = mix(col, vec3(1.0, 0.90, 0.68), head * core * (0.55 + 0.45 * abrMask));

  float alpha = across * vFade * nearFade * ribbonPulse * uOpacity * mix(0.40, 0.94, max(vSpeed * 0.72, abrMask));
  alpha += head * core * vFade * nearFade * uOpacity * (0.34 + 0.36 * abrMask);
  alpha = clamp(alpha, 0.0, 0.95);

  // Zero distance fog — keep streamlines crisp when zooming in and out
  vec3 linearOut = col;
  // Subtle sRGB encode to match DesertCanyonViewerApp ACES-lit swapchain (gamma ~2.2)
  vec3 srgbOut = pow(max(vec3(0.0), linearOut), vec3(1.0 / 2.2));
  outColor = vec4(srgbOut, alpha);
}
`;

const CHIP_VERT = `#version 300 es
precision highp float;

// Instanced particle attributes (12 floats / particle)
layout(location = 0) in vec4 aPosSize;  // xyz world pos, w base size (m)
layout(location = 1) in vec4 aVelAlpha; // xyz velocity (m/s), w opacity/life fade (0..1)
layout(location = 2) in vec4 aColKind;  // rgb linear albedo, w < 0 => rock chip (-angle - 1.0), w >= 0 => dust wisp

uniform mat4 uViewProj;
uniform vec3 uCameraPos;

out vec2 vUv;
out vec4 vColor;
out float vKind;  // 0 = rock chip, 1 = dust wisp
out float vAngle;
out float vCamDist;

void main() {
  float alpha = aVelAlpha.w;
  if (alpha <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vUv = vec2(0.0);
    vColor = vec4(0.0);
    vKind = 0.0;
    vAngle = 0.0;
    vCamDist = 1000.0;
    return;
  }

  const vec2 corners[6] = vec2[6](
    vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0),
    vec2(-1.0, -1.0), vec2( 1.0,  1.0), vec2(-1.0,  1.0)
  );
  vec2 corner = corners[gl_VertexID % 6];
  vUv = corner;

  vec3 pos = aPosSize.xyz;
  vec3 toCam = uCameraPos - pos;
  float camDist = max(1.0, length(toCam));
  vec3 viewDir = toCam / camDist;

  bool isChip = aColKind.w < 0.0;
  vKind = isChip ? 0.0 : 1.0;
  vAngle = isChip ? (-aColKind.w - 1.0) : 0.0;
  vCamDist = camDist;

  float distScale = clamp(camDist / 210.0, 0.72, 2.85);
  float baseSz = aPosSize.w * distScale;

  vec3 vel = aVelAlpha.xyz;
  float spd = length(vel);
  vec3 velDir = spd > 0.25 ? vel / spd : vec3(1.0, -0.2, 0.0);

  vec3 right;
  vec3 up;
  float wX = baseSz;
  float wY = baseSz;
  if (isChip) {
    vec3 worldUp = abs(viewDir.y) < 0.96 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    right = normalize(cross(worldUp, viewDir));
    up = cross(viewDir, right);
    wX = baseSz * 1.12;
    wY = baseSz * 0.88;
  } else {
    // Stretch saltation sand / dust wisp along its exact local velocity vector
    vec3 along = velDir - viewDir * dot(velDir, viewDir);
    float al = length(along);
    up = al > 1e-3 ? along / al : normalize(cross(viewDir, vec3(0.0, 1.0, 0.0)));
    right = cross(viewDir, up);
    wX = baseSz * 0.72;
    wY = baseSz * clamp(1.8 + spd * 0.14, 1.8, 5.2);
  }

  vec3 worldPos = pos + right * (corner.x * wX) + up * (corner.y * wY);
  gl_Position = uViewProj * vec4(worldPos, 1.0);
  vColor = vec4(aColKind.rgb, alpha);
}
`;

const CHIP_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
in vec4 vColor;
in float vKind;
in float vAngle;
in float vCamDist;

uniform vec3 uSunDir;
uniform vec3 uSunLin;
uniform vec3 uSkyAmb;
uniform vec3 uFogLin;

out vec4 outColor;

void main() {
  vec3 linCol;
  float alpha = vColor.a;

  if (vKind < 0.5) {
    // Irregular angular faceted 5-sided chipped sandstone shard (tumbles with vAngle)
    float ca = cos(vAngle), sa = sin(vAngle);
    vec2 p = vec2(ca * vUv.x - sa * vUv.y, sa * vUv.x + ca * vUv.y);
    float d = -1.0;
    d = max(d, dot(p, vec2( 0.00,  1.00)) - 0.68);
    d = max(d, dot(p, vec2( 0.94,  0.34)) - 0.62);
    d = max(d, dot(p, vec2( 0.55, -0.84)) - 0.72);
    d = max(d, dot(p, vec2(-0.62, -0.78)) - 0.58);
    d = max(d, dot(p, vec2(-0.92,  0.39)) - 0.66);
    if (d > 0.0) discard;
    float edgeAA = smoothstep(0.0, -0.10, d);
    // Crisp faceted 3D normal shading from chip plane
    vec3 fakeN = normalize(vec3(p.x * 1.15, p.y * 1.15 + 0.35, 0.78));
    float ndl = max(0.0, dot(fakeN, normalize(vec3(uSunDir.x, max(0.25, uSunDir.y), 0.55))));
    linCol = vColor.rgb * (uSunLin * ndl * 0.95 + uSkyAmb * 0.75 + vec3(0.10));
    alpha *= edgeAA * 0.96;
  } else {
    // Elongated soft tapered wind-blown sand/dust wisp
    float r2 = vUv.x * vUv.x * 1.35 + vUv.y * vUv.y * 0.95;
    if (r2 > 1.0) discard;
    float soft = pow(max(1e-4, 1.0 - r2), 1.65);
    float ndl = 0.55 + 0.45 * clamp(uSunDir.y, 0.0, 1.0);
    vec3 dustAlb = mix(vColor.rgb, vec3(0.68, 0.48, 0.28), 0.55);
    linCol = dustAlb * (uSunLin * ndl * 0.62 + uSkyAmb * 0.82);
    alpha *= soft * 0.44;
  }

  // Zero distance fog — keep wind-eroded chips crisp at every zoom distance
  // Reinhard + gamma encode matching main scene
  vec3 mapped = linCol / (1.0 + linCol * 0.55);
  vec3 srgb = pow(max(vec3(0.0), mapped), vec3(1.0 / 2.2));
  outColor = vec4(srgb, clamp(alpha, 0.0, 1.0));
}
`;

export const WIND_VISUAL_SHADERS = Object.freeze({
    STREAMLINE_VERT,
    STREAMLINE_FRAG,
    CHIP_VERT,
    CHIP_FRAG,
});

function compileProgram(gl, vsSrc, fsSrc, label) {
    const mk = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            throw new Error(`${label} shader compile failed:\n${gl.getShaderInfoLog(s)}`);
        }
        return s;
    };
    const p = gl.createProgram();
    const vs = mk(gl.VERTEX_SHADER, vsSrc);
    const fs = mk(gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        throw new Error(`${label} program link failed:\n${gl.getProgramInfoLog(p)}`);
    }
    return p;
}

/* ----------------------------------------------------------------------------------------------------------------------------------------
   WindErosionVisuals Controller
---------------------------------------------------------------------------------------------------------------------------------------- */
const MAX_CHIPS = 3400;

export class WindErosionVisuals {
    constructor(gl, worldSpan = 1000) {
        this.gl = gl;
        this.worldSpan = worldSpan;
        this.flow = null;
        this.spawnTable = null;
        this.strataLookup = null;
        this.channels = null;
        this.streamlineVertexCount = 0;
        this.streamlineCount = 0;

        // Deterministic fast LCG/xorshift RNG for chipping particle motion
        this._rng = 0x51a7c93d;

        // Streamline WebGL2 resources
        this.progStream = compileProgram(gl, STREAMLINE_VERT, STREAMLINE_FRAG, 'WindStreamlines');
        this.uStream = {
            viewProj: gl.getUniformLocation(this.progStream, 'uViewProj'),
            cameraPos: gl.getUniformLocation(this.progStream, 'uCameraPos'),
            widthScale: gl.getUniformLocation(this.progStream, 'uWidthScale'),
            time: gl.getUniformLocation(this.progStream, 'uTime'),
            opacity: gl.getUniformLocation(this.progStream, 'uOpacity'),
            fogLin: gl.getUniformLocation(this.progStream, 'uFogLin'),
        };
        this.streamVao = gl.createVertexArray();
        this.streamVbo = gl.createBuffer();
        gl.bindVertexArray(this.streamVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.streamVbo);
        const sStride = 12 * 4;
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, sStride, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, sStride, 16);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 4, gl.FLOAT, false, sStride, 32);
        gl.bindVertexArray(null);

        // Instanced wall-chip particle WebGL2 resources
        this.progChip = compileProgram(gl, CHIP_VERT, CHIP_FRAG, 'WindWallChips');
        this.uChip = {
            viewProj: gl.getUniformLocation(this.progChip, 'uViewProj'),
            cameraPos: gl.getUniformLocation(this.progChip, 'uCameraPos'),
            sunDir: gl.getUniformLocation(this.progChip, 'uSunDir'),
            sunLin: gl.getUniformLocation(this.progChip, 'uSunLin'),
            skyAmb: gl.getUniformLocation(this.progChip, 'uSkyAmb'),
            fogLin: gl.getUniformLocation(this.progChip, 'uFogLin'),
        };
        this.chipVao = gl.createVertexArray();
        this.chipVbo = gl.createBuffer();
        this.chipGpuBuf = new Float32Array(MAX_CHIPS * 12);
        gl.bindVertexArray(this.chipVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.chipVbo);
        gl.bufferData(gl.ARRAY_BUFFER, this.chipGpuBuf.byteLength, gl.DYNAMIC_DRAW);
        const cStride = 12 * 4;
        for (let loc = 0; loc < 3; loc++) {
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, cStride, loc * 16);
            gl.vertexAttribDivisor(loc, 1);
        }
        gl.bindVertexArray(null);

        // SoA CPU simulation state for chipped shards & dust wisps
        this.px = new Float32Array(MAX_CHIPS);
        this.py = new Float32Array(MAX_CHIPS);
        this.pz = new Float32Array(MAX_CHIPS);
        this.vx = new Float32Array(MAX_CHIPS);
        this.vy = new Float32Array(MAX_CHIPS);
        this.vz = new Float32Array(MAX_CHIPS);
        this.age = new Float32Array(MAX_CHIPS);
        this.life = new Float32Array(MAX_CHIPS);
        this.size = new Float32Array(MAX_CHIPS);
        this.angle = new Float32Array(MAX_CHIPS);
        this.spin = new Float32Array(MAX_CHIPS);
        this.cr = new Float32Array(MAX_CHIPS);
        this.cg = new Float32Array(MAX_CHIPS);
        this.cb = new Float32Array(MAX_CHIPS);
        this.isChip = new Uint8Array(MAX_CHIPS);
        this.bounces = new Uint8Array(MAX_CHIPS);
        this._tmpFlow = { dirX: 1, dirZ: 0, speed: 0, exposure: 0, slopeAlong: 0, wrapDeflect: 0, surfH: 0 };
        this._seeded = false;
    }

    _rand() {
        let x = this._rng | 0;
        x ^= x << 13;
        x ^= x >>> 17;
        x ^= x << 5;
        this._rng = x;
        return ((x >>> 0) / 4294967296);
    }

    rebuild(channels, params, resetParticles = false) {
        if (!channels || !channels.bed) return;
        this.channels = channels;
        this.strataLookup = buildStrataLookup(params);
        this.flow = buildWindFlowGrid(channels, params, this.worldSpan, 80);
        this.spawnTable = buildWallChipSpawnTable(channels, this.flow, this.strataLookup, params, this.worldSpan);
        const built = buildWindStreamlines(this.flow, this.spawnTable.abrasionGrid, this.strataLookup);
        this.streamlineVertexCount = built.vertexCount;
        this.streamlineCount = built.lineCount;

        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.streamVbo);
        gl.bufferData(gl.ARRAY_BUFFER, built.vertexData, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        if (resetParticles || !this._seeded) {
            this._rng = ((Number(params.seed) || 11042) * 2654435761) >>> 0 || 1;
            for (let i = 0; i < MAX_CHIPS; i++) {
                this._spawnParticle(i, true);
            }
            this._seeded = true;
        }
    }

    _pickSpawnIndex() {
        const st = this.spawnTable;
        if (!st || st.count <= 0) return -1;
        const r = this._rand();
        const cdf = st.cdf;
        let lo = 0, hi = st.count - 1;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (cdf[mid] < r) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    _spawnParticle(i, preAge = false) {
        const st = this.spawnTable;
        if (!st || st.count <= 0 || !this.flow) {
            this.age[i] = 1;
            this.life[i] = 0;
            return;
        }
        const k = this._pickSpawnIndex();
        if (k < 0) return;

        const jitter = 2.6;
        const x = st.px[k] + (this._rand() - 0.5) * jitter;
        const z = st.pz[k] + (this._rand() - 0.5) * jitter;
        let y = st.py[k] + (this._rand() - 0.5) * 1.4;
        let colR = st.cr[k], colG = st.cg[k], colB = st.cb[k];
        // On ultra-steep cliff faces where one texel spans > 4 m vertically, pick the softest
        // exposed bed among 3 local vertical candidates so chips detach from EVERY thin soft seam.
        if (st.ny[k] < 0.72 && this.strataLookup) {
            const hA = this.flow.heightAt(x + 2.2, z);
            const hB = this.flow.heightAt(x - 2.2, z);
            const hC = this.flow.heightAt(x, z + 2.2);
            const hD = this.flow.heightAt(x, z - 2.2);
            const loY = Math.min(st.py[k], hA, hB, hC, hD);
            const hiY = Math.max(st.py[k], hA, hB, hC, hD);
            if (hiY - loY > 4.0) {
                let bestScore = -1;
                for (let c = 0; c < 3; c++) {
                    const cy = loY + this._rand() * (hiY - loY);
                    const bp = sampleBedPropertiesAt(this.strataLookup, x, cy, z);
                    const sc = (0.25 + bp.fracture) / (0.09 + 3.4 * bp.hardness * bp.hardness);
                    if (sc > bestScore) {
                        bestScore = sc;
                        y = cy;
                        colR = bp.linR; colG = bp.linG; colB = bp.linB;
                    }
                }
            }
        }
        const onx = st.nx[k], ony = st.ny[k], onz = st.nz[k];

        const f = sampleFlowGrid(this.flow, x, z, this._tmpFlow);
        const windMps = (8.0 + 30.0 * clamp(f.speed / WIND_SPEED_REF_MAX, 0.08, 1.15));
        const chip = this._rand() < 0.56;
        this.isChip[i] = chip ? 1 : 0;
        this.bounces[i] = 0;

        // Start slightly offset off the rock face along the outward cliff normal so it clears the depth buffer
        this.px[i] = x + onx * 1.35;
        this.py[i] = y + ony * 1.15 + 0.35;
        this.pz[i] = z + onz * 1.35;

        if (chip) {
            // Spall outward from the fractured soft layer with an upward/downward pop + initial wind kick
            const pop = 3.2 + this._rand() * 7.8;
            this.vx[i] = onx * pop + f.dirX * windMps * (0.28 + this._rand() * 0.24) + (this._rand() - 0.5) * 3.0;
            this.vy[i] = ony * pop * 0.55 + 0.8 + this._rand() * 4.2;
            this.vz[i] = onz * pop + f.dirZ * windMps * (0.28 + this._rand() * 0.24) + (this._rand() - 0.5) * 3.0;
            this.size[i] = 0.42 + Math.pow(this._rand(), 1.65) * 1.18;
            this.life[i] = 2.4 + this._rand() * 3.8;
            this.angle[i] = this._rand() * Math.PI * 2;
            this.spin[i] = (this._rand() - 0.5) * 11.5;
        } else {
            // Abraded sand/silt dust wisp peels off the wall and whips briskly downwind
            const pop = 2.0 + this._rand() * 4.5;
            this.vx[i] = onx * pop + f.dirX * windMps * (0.65 + this._rand() * 0.50);
            this.vy[i] = ony * pop * 0.25 + (this._rand() - 0.38) * 3.2;
            this.vz[i] = onz * pop + f.dirZ * windMps * (0.65 + this._rand() * 0.50);
            this.size[i] = 1.05 + this._rand() * 2.15;
            this.life[i] = 2.0 + this._rand() * 3.6;
            this.angle[i] = 0;
            this.spin[i] = 0;
        }

        // Inherit the exact detached strata bed's linear RGB with subtle mineral variation
        const shade = 0.82 + this._rand() * 0.38;
        this.cr[i] = clamp(colR * shade, 0.01, 1.2);
        this.cg[i] = clamp(colG * shade, 0.01, 1.2);
        this.cb[i] = clamp(colB * shade, 0.01, 1.2);
        this.age[i] = preAge ? this._rand() * this.life[i] : 0;
        if (preAge) {
            // Advance pre-aged particles smoothly so the canyon starts with an active natural cascade
            const t = this.age[i];
            if (chip) {
                this.px[i] += this.vx[i] * t * 0.55;
                this.py[i] = Math.max(this.flow.heightAt(this.px[i], this.pz[i]) + 0.6, this.py[i] + this.vy[i] * t - 4.9 * t * t * 0.35);
                this.pz[i] += this.vz[i] * t * 0.55;
                this.vy[i] -= 9.81 * t * 0.35;
            } else {
                this.px[i] += this.vx[i] * t * 0.72;
                this.pz[i] += this.vz[i] * t * 0.72;
                this.py[i] = Math.max(this.flow.heightAt(this.px[i], this.pz[i]) + 1.4, this.py[i] + this.vy[i] * t * 0.5);
            }
        }
    }

    step(dt, opts = {}) {
        if (!this.flow || !this.spawnTable || this.spawnTable.count <= 0) return;
        const hdt = clamp(dt, 0.001, 0.045);
        const windActive = Boolean(opts.windActive);
        const windSpeed = clamp(Number(opts.windSpeed ?? 0.65), 0.1, 1.0);
        const abrasion = clamp(Number(opts.windAbrasion ?? 0.95), 0.0, 1.5);
        const speedMult = (windActive ? 1.25 : 0.85) * (0.65 + 0.75 * windSpeed);
        const activeCount = Math.floor(
            MAX_CHIPS * clamp((windActive ? 1.0 : 0.68) * (0.28 + 0.68 * Math.sqrt(Math.max(0.02, abrasion))), 0.0, 1.0)
        );
        const half = this.worldSpan * 0.48;
        const heightAt = this.flow.heightAt;
        const f = this._tmpFlow;
        const buf = this.chipGpuBuf;

        for (let i = 0; i < MAX_CHIPS; i++) {
            const o = i * 12;
            if (i >= activeCount || this.life[i] <= 0.001) {
                buf[o + 7] = 0;
                continue;
            }
            let age = this.age[i] + hdt;
            const life = this.life[i];
            if (age >= life || Math.abs(this.px[i]) > half || Math.abs(this.pz[i]) > half) {
                this._spawnParticle(i, false);
                age = this.age[i];
            }
            this.age[i] = age;

            let x = this.px[i], y = this.py[i], z = this.pz[i];
            let vx = this.vx[i], vy = this.vy[i], vz = this.vz[i];
            sampleFlowGrid(this.flow, x, z, f);
            const targetW = (8.0 + 30.0 * clamp(f.speed / WIND_SPEED_REF_MAX, 0.08, 1.15)) * speedMult;
            const wx = f.dirX * targetW;
            const wz = f.dirZ * targetW;
            const chip = this.isChip[i] === 1;

            if (chip) {
                const drag = 0.68 * hdt;
                vx += (wx - vx) * drag;
                vz += (wz - vz) * drag;
                vy -= 9.81 * hdt;
                x += vx * hdt;
                y += vy * hdt;
                z += vz * hdt;
                this.angle[i] += this.spin[i] * hdt;

                const gh = heightAt(x, z);
                if (y <= gh + 0.35) {
                    y = gh + 0.35;
                    if (this.bounces[i] < 2 && Math.hypot(vx, vy, vz) > 2.2) {
                        const eps = 2.0;
                        const gx = (heightAt(x + eps, z) - heightAt(x - eps, z)) / (2 * eps);
                        const gz = (heightAt(x, z + eps) - heightAt(x, z - eps)) / (2 * eps);
                        const inv = 1.0 / Math.hypot(gx, 1.0, gz);
                        const nx = -gx * inv, ny = inv, nz = -gz * inv;
                        const vn = vx * nx + vy * ny + vz * nz;
                        if (vn < 0) {
                            const e = 0.28;
                            vx = (vx - (1 + e) * vn * nx) * 0.62;
                            vy = (vy - (1 + e) * vn * ny) * 0.62;
                            vz = (vz - (1 + e) * vn * nz) * 0.62;
                        }
                        this.spin[i] *= 0.45;
                        this.bounces[i]++;
                    } else {
                        vx *= 0.45; vy = 0; vz *= 0.45;
                        this.spin[i] *= 0.2;
                        // Fade settled chips out slightly sooner
                        this.age[i] = Math.min(life, this.age[i] + hdt * 1.4);
                    }
                }
            } else {
                const drag = Math.min(0.92, 4.1 * hdt);
                vx += (wx - vx) * drag;
                vz += (wz - vz) * drag;
                vy += (-0.95 + Math.sin(age * 5.2 + i) * 1.6) * hdt;
                x += vx * hdt;
                y += vy * hdt;
                z += vz * hdt;
                const gh = heightAt(x, z);
                if (y < gh + 1.2) {
                    y = gh + 1.2;
                    vy = Math.max(0.4, vy + 2.2 * hdt);
                }
            }

            this.px[i] = x; this.py[i] = y; this.pz[i] = z;
            this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;

            const u = age / life;
            const fade = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.76, 1.0, u));

            buf[o] = x; buf[o + 1] = y; buf[o + 2] = z; buf[o + 3] = this.size[i];
            buf[o + 4] = vx; buf[o + 5] = vy; buf[o + 6] = vz; buf[o + 7] = fade;
            buf[o + 8] = this.cr[i]; buf[o + 9] = this.cg[i]; buf[o + 10] = this.cb[i];
            const wrappedAngle = ((this.angle[i] % 6.2831853) + 6.2831853) % 6.2831853;
            buf[o + 11] = chip ? (-wrappedAngle - 1.0) : 1.0;
        }

        const gl = this.gl;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.chipVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }

    render(viewProj, eye, sunDir, sunLin, skyAmb, fogLin, timeSec, opts = {}) {
        const gl = this.gl;
        const showStreamlines = Boolean(opts.showStreamlines);
        const showChips = Boolean(opts.showChips);
        if (!showStreamlines && !showChips) return;

        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

        if (showStreamlines && this.streamlineVertexCount > 0) {
            gl.useProgram(this.progStream);
            gl.bindVertexArray(this.streamVao);
            gl.uniformMatrix4fv(this.uStream.viewProj, false, viewProj);
            gl.uniform3fv(this.uStream.cameraPos, eye);
            gl.uniform1f(this.uStream.widthScale, opts.streamWidth ?? 1.0);
            gl.uniform1f(this.uStream.time, timeSec);
            gl.uniform1f(this.uStream.opacity, opts.streamOpacity ?? 0.86);
            gl.uniform3fv(this.uStream.fogLin, fogLin);
            gl.drawArrays(gl.TRIANGLES, 0, this.streamlineVertexCount);
        }

        if (showChips && this.spawnTable && this.spawnTable.count > 0) {
            gl.useProgram(this.progChip);
            gl.bindVertexArray(this.chipVao);
            gl.uniformMatrix4fv(this.uChip.viewProj, false, viewProj);
            gl.uniform3fv(this.uChip.cameraPos, eye);
            gl.uniform3fv(this.uChip.sunDir, sunDir);
            gl.uniform3fv(this.uChip.sunLin, sunLin);
            gl.uniform3fv(this.uChip.skyAmb, skyAmb);
            gl.uniform3fv(this.uChip.fogLin, fogLin);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, MAX_CHIPS);
        }

        gl.bindVertexArray(null);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
    }

    dispose() {
        const gl = this.gl;
        if (this.streamVao) gl.deleteVertexArray(this.streamVao);
        if (this.streamVbo) gl.deleteBuffer(this.streamVbo);
        if (this.progStream) gl.deleteProgram(this.progStream);
        if (this.chipVao) gl.deleteVertexArray(this.chipVao);
        if (this.chipVbo) gl.deleteBuffer(this.chipVbo);
        if (this.progChip) gl.deleteProgram(this.progChip);
    }
}

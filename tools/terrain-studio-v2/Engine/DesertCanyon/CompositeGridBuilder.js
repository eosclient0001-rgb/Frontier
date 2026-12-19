/*==========================================================================================================================================
  CompositeGridBuilder.js — Unified Multi-Landscape Grid (1×1, 2×1, 2×2 = 4 Landscapes) & Erosion Masking
  ------------------------------------------------------------------------------------------------------------------------------------------
  Stitches 1, 2, or 4 Desert Canyon presets into ONE continuous GPU heightfield (`GpuErosionEngine5079`) so all landscapes simulate
  simultaneously using the exact same hydraulic, thermal, wind, and water physics — zero seam cracks, and water flows directly across
  tile boundaries (e.g. Preset #11 S-Bend Cathedral Canyon -> Preset #12 Overhanging Water Gorge & Cave System).
==========================================================================================================================================*/

import { WORLD_SPAN_M } from './DesertCanyonPresets.js';

export const GRID_MODES = Object.freeze({
    '1x1': { id: '1x1', label: '1×1 Single (1)',        cols: 1, rows: 1, worldSpan: 1000, tileSpan: 1000, overlap: 0 },
    '2x1': { id: '2x1', label: '2×1 Linked (2)',        cols: 2, rows: 1, worldSpan: 1600, tileSpan: 860,  overlap: 90 },
    '2x2': { id: '2x2', label: '2×2 Grid (4 Maps)',     cols: 2, rows: 2, worldSpan: 1800, tileSpan: 980,  overlap: 100 }
});

export const DEFAULT_GRID_SLOTS = Object.freeze([
    's-bend-cathedral-canyon',  // Slot 0 (NW / West / Single) — #11
    'overhanging-water-gorge',  // Slot 1 (NE / East)          — #12 Narrow overhanging water gorge & cave
    'tassili-red-erg',          // Slot 2 (SW)                 — #05 Sweeping dunes & mesa overhang
    'twin-sandstone-arches'     // Slot 3 (SE)                 — #04 Slickrock canyon & natural arches
]);

export function getGridSlotLabels(modeId)
{
    if (modeId === '2x1') return ['West (Left)', 'East (Right)'];
    if (modeId === '2x2') return ['NW (Top-Left)', 'NE (Top-Right)', 'SW (Bot-Left)', 'SE (Bot-Right)'];
    return ['Center'];
}

/**
 * Returns the world-space rectangle & center of each tile in a square `worldSpan × worldSpan` GPU grid.
 * In `2x1`, tiles sit side-by-side at true 1:1 scale across X = [-worldSpan/2, +worldSpan/2], centered on Z = 0,
 * with generous overlap so their shared border at X = 0 blends seamlessly and north/south rims frame both canyons.
 */
export function getGridLayout(modeId)
{
    const cfg = GRID_MODES[modeId] || GRID_MODES['1x1'];
    const tiles = [];
    if (cfg.id === '1x1')
    {
        tiles.push({ slot: 0, label: 'Center', cx: 0, cz: 0, span: cfg.tileSpan, col: 0, row: 0, x0: -500, x1: 500, z0: -500, z1: 500 });
    }
    else if (cfg.id === '2x1')
    {
        const q = cfg.worldSpan * 0.25; // 400
        const hs = cfg.tileSpan * 0.5;
        tiles.push({ slot: 0, label: 'West', cx: -q, cz: 0, span: cfg.tileSpan, col: 0, row: 0, x0: -cfg.worldSpan * 0.5, x1: 0, z0: -cfg.worldSpan * 0.5, z1: cfg.worldSpan * 0.5, halfSpan: hs });
        tiles.push({ slot: 1, label: 'East', cx:  q, cz: 0, span: cfg.tileSpan, col: 1, row: 0, x0: 0, x1: cfg.worldSpan * 0.5, z0: -cfg.worldSpan * 0.5, z1: cfg.worldSpan * 0.5, halfSpan: hs });
    }
    else
    {
        const q = cfg.worldSpan * 0.25; // 450
        const hs = cfg.tileSpan * 0.5;
        const hw = cfg.worldSpan * 0.5;
        tiles.push({ slot: 0, label: 'NW', cx: -q, cz: -q, span: cfg.tileSpan, col: 0, row: 0, x0: -hw, x1: 0,   z0: -hw, z1: 0,   halfSpan: hs });
        tiles.push({ slot: 1, label: 'NE', cx:  q, cz: -q, span: cfg.tileSpan, col: 1, row: 0, x0: 0,   x1: hw,  z0: -hw, z1: 0,   halfSpan: hs });
        tiles.push({ slot: 2, label: 'SW', cx: -q, cz:  q, span: cfg.tileSpan, col: 0, row: 1, x0: -hw, x1: 0,   z0: 0,   z1: hw,  halfSpan: hs });
        tiles.push({ slot: 3, label: 'SE', cx:  q, cz:  q, span: cfg.tileSpan, col: 1, row: 1, x0: 0,   x1: hw,  z0: 0,   z1: hw,  halfSpan: hs });
    }
    return { ...cfg, tiles };
}

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function smoothstep(e0, e1, x)
{
    const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
}

function sampleBilinear(arr, R, fx, fz)
{
    const maxI = R - 1;
    const u = clamp(fx, 0, maxI);
    const v = clamp(fz, 0, maxI);
    const x0 = Math.floor(u), z0 = Math.floor(v);
    const x1 = Math.min(maxI, x0 + 1), z1 = Math.min(maxI, z0 + 1);
    const tx = u - x0, tz = v - z0;
    const a = arr[z0 * R + x0], b = arr[z0 * R + x1];
    const c = arr[z1 * R + x0], d = arr[z1 * R + x1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}

function hash2(ix, iz, seed)
{
    let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function vnoise2(x, z, seed)
{
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

/**
 * Composites an array of evaluated local tile buffers (`{ tile, preset, res, bed, coarse, fine, water, guideBytes, roadBytes }`)
 * into ONE unified `R × R` world terrain with organically warped smoothstep seam blending.
 * Also returns `overhangBoost` (`Float32Array` of `R*R`, multiplier `1.0..2.2` for narrow overhanging gorge tiles)
 * and `tileAnchors` (world-space per-tile Rock 2.0 anchor dictionaries keyed by slot).
 */
export function compositeTileBuffers(tileResults, layout, R, seed)
{
    const n = R * R;
    const bed = new Float32Array(n);
    const coarse = new Float32Array(n);
    const fine = new Float32Array(n);
    const water = new Float32Array(n);
    const wSum = new Float32Array(n);
    const guideBytes = new Uint8Array(n * 4);
    const roadBytes = new Uint8Array(n * 4);
    const overhangBoost = new Float32Array(n).fill(1.0);
    const worldSpan = layout.worldSpan;
    const half = worldSpan * 0.5;
    const step = worldSpan / (R - 1);
    const blendM = layout.overlap > 0 ? layout.overlap * 1.15 : 80;

    // 1. Accumulate softly-weighted overlapping tiles
    for (let z = 0; z < R; z++)
    {
        const wz = -half + z * step;
        const row = z * R;
        for (let x = 0; x < R; x++)
        {
            const wx = -half + x * step;
            const i = row + x;
            // Subtle organic seam warp so tile junctions look like natural geological transitions, not straight lines
            const sw = (vnoise2(wx * 0.0065 + 3.1, wz * 0.0065 - 7.4, seed ^ 0x45d9) - 0.5) * 42.0;
            const px = wx + sw;
            const pz = wz - sw * 0.72;

            let bestW = 0;
            let boostAcc = 0;
            let gR = 0, gG = 0, gB = 0, gA = 0;
            let rR = 0, rG = 0;

            for (const tr of tileResults)
            {
                const t = tr.tile;
                // Weight is 1 deep inside the tile's owned quadrant and smoothly fades across shared internal borders
                let wt = 1.0;
                if (layout.cols > 1)
                {
                    if (t.col === 0) wt *= 1.0 - smoothstep(-blendM, blendM, px);
                    else             wt *= smoothstep(-blendM, blendM, px);
                }
                if (layout.rows > 1)
                {
                    if (t.row === 0) wt *= 1.0 - smoothstep(-blendM, blendM, pz);
                    else             wt *= smoothstep(-blendM, blendM, pz);
                }
                if (wt <= 0.0005) continue;

                // Map world (wx, wz) into tile's local [-500..+500] heightfield coordinates
                // In 2x1, clamp/stretch smoothly beyond the ±tileSpan/2 Z band into continuous canyon rim plateau
                const lx = (wx - t.cx) / t.span; // [-0.5..+0.5]
                const lzRaw = (wz - t.cz) / t.span;
                const lz = clamp(lzRaw, -0.495, 0.495);
                const tR = tr.res;
                const fx = clamp(lx + 0.5, 0, 1) * (tR - 1);
                const fz = (lz + 0.5) * (tR - 1);

                let bVal = sampleBilinear(tr.bed, tR, fx, fz);
                const cVal = sampleBilinear(tr.coarse, tR, fx, fz);
                const fVal = sampleBilinear(tr.fine, tR, fx, fz);
                const wVal = sampleBilinear(tr.water, tR, fx, fz);

                // In 2x1 mode, smoothly taper north/south margins beyond the paired canyon strip DOWN into the low open
                // desert floor (never inflating a giant featureless plateau landmass around the narrow cliff walls!)
                let northSouthRim = 0;
                if (layout.id === '2x1' && Math.abs(lzRaw) > 0.44)
                {
                    northSouthRim = smoothstep(0.44, 0.66, Math.abs(lzRaw));
                    const floorH = 12 + 4 * vnoise2(wx * 0.008 + 1.7, wz * 0.008 - 2.9, seed + 19);
                    bVal = bVal + (Math.min(bVal, floorH) - bVal) * northSouthRim;
                }

                bed[i] += bVal * wt;
                coarse[i] += cVal * wt * (1.0 - northSouthRim);
                fine[i] += fVal * wt * (1.0 - northSouthRim * 0.65);
                water[i] += wVal * wt * (1.0 - northSouthRim);
                wSum[i] += wt;
                boostAcc += (tr.preset.overhangBoost ?? 1.0) * wt;

                // Nearest/max guide & road channels
                const ix = clamp(Math.round(fx), 0, tR - 1);
                const iz = clamp(Math.round(fz), 0, tR - 1);
                const gi = (iz * tR + ix) * 4;
                if (northSouthRim < 0.25)
                {
                    const gw = wt > 0.25 ? 1.0 : wt * 4.0;
                    gR = Math.max(gR, tr.guideBytes[gi] * gw);
                    gG = Math.max(gG, tr.guideBytes[gi + 1] * gw);
                    gB = Math.max(gB, tr.guideBytes[gi + 2] * gw);
                    gA = Math.max(gA, tr.guideBytes[gi + 3] * gw);
                    if (wt > bestW && tr.roadBytes[gi] > 0)
                    {
                        bestW = wt;
                        rR = tr.roadBytes[gi];
                        rG = tr.roadBytes[gi + 1];
                    }
                }
            }

            if (wSum[i] > 1e-4)
            {
                const inv = 1.0 / wSum[i];
                bed[i] *= inv;
                coarse[i] *= inv;
                fine[i] *= inv;
                water[i] *= inv;
                overhangBoost[i] = boostAcc * inv;
            }
            const o = i * 4;
            guideBytes[o] = Math.round(clamp(gR, 0, 255));
            guideBytes[o + 1] = Math.round(clamp(gG, 0, 255));
            guideBytes[o + 2] = Math.round(clamp(gB, 0, 255));
            guideBytes[o + 3] = Math.round(clamp(gA, 0, 255));
            roadBytes[o] = rR;
            roadBytes[o + 1] = rG;
        }
    }

    // 2. Transform per-tile Rock 2.0 anchors into composite world coordinates (keyed by slot)
    const tileAnchors = [];
    for (const tr of tileResults)
    {
        const sc = tr.tile.span / WORLD_SPAN_M;
        const { cx, cz } = tr.tile;
        const mapped = {};
        for (const [k, pt] of Object.entries(tr.anchors || {}))
        {
            if (Array.isArray(pt) && pt.length >= 2)
            {
                mapped[k] = [cx + pt[0] * sc, cz + pt[1] * sc];
            }
        }
        tileAnchors[tr.tile.slot] = mapped;
    }

    // 3. Detect linked river seams (Preset #11 on West/NW + Preset #12 on East/NE) and return connector splines
    const connectorSplines = [];
    const byCoord = (c, r) => tileResults.find(tr => tr.tile.col === c && tr.tile.row === r);
    for (let r = 0; r < layout.rows; r++)
    {
        const left = byCoord(0, r);
        const right = byCoord(1, r);
        if (left && right && left.preset.id === 's-bend-cathedral-canyon' && right.preset.id === 'overhanging-water-gorge')
        {
            const sl = left.tile.span / WORLD_SPAN_M;
            const sr = right.tile.span / WORLD_SPAN_M;
            const pA = [left.tile.cx + 340 * sl, left.tile.cz + 42 * sl];
            const pB = [left.tile.cx + 425 * sl, left.tile.cz + 82 * sl];
            const pM = [0, (left.tile.cz + right.tile.cz) * 0.5 + 84 * sr];
            const pC = [right.tile.cx - 395 * sr, right.tile.cz + 82 * sr];
            const pD = [right.tile.cx - 285 * sr, right.tile.cz + 62 * sr];
            connectorSplines.push({
                mode: 'river',
                width: 28,
                targetY: 10.2,
                targetYEnd: 9.2,
                bankSmooth: 0.32,
                warpAmp: 0.28,
                guideErode: 1.0,
                guideSpring: 0.88,
                springRange: [0.0, 1.0],
                waterSeed: 4.8,
                fineSeed: 0.6,
                noEdgeFade: true,
                points: [pA, pB, pM, pC, pD]
            });
        }
    }

    return { bed, coarse, fine, water, guideBytes, roadBytes, overhangBoost, tileAnchors, connectorSplines };
}

/**
 * Generates an `R × R` Uint8Array erosion lock mask (`0` = erode normally, `255` = completely locked/frozen)
 * from per-tile lock booleans and an optional preset pattern (`'all' | 'west' | 'east' | 'north' | 'south'`).
 * Applies a subtle soft feather band across boundaries to prevent razor-sharp vertical cliffs between sides.
 */
export function buildUserErosionMask(R, worldSpan, layout, tileLocks, existingMask = null, pattern = null)
{
    const n = R * R;
    const out = existingMask && existingMask.length === n ? existingMask : new Uint8Array(n);
    const half = worldSpan * 0.5;
    const step = worldSpan / (R - 1);
    const feather = 18.0;

    if (pattern === 'all') { out.fill(0); return out; }
    if (pattern === 'invert')
    {
        for (let i = 0; i < n; i++) out[i] = 255 - out[i];
        return out;
    }

    for (let z = 0; z < R; z++)
    {
        const wz = -half + z * step;
        const row = z * R;
        for (let x = 0; x < R; x++)
        {
            const wx = -half + x * step;
            let lock = 0;
            if (pattern === 'west')       lock = smoothstep(-feather, feather, wx);
            else if (pattern === 'east')  lock = 1.0 - smoothstep(-feather, feather, wx);
            else if (pattern === 'north') lock = smoothstep(-feather, feather, wz);
            else if (pattern === 'south') lock = 1.0 - smoothstep(-feather, feather, wz);
            else
            {
                // Combine per-tile lock switches
                for (const t of layout.tiles)
                {
                    if (!tileLocks[t.slot]) continue;
                    let inside = 1.0;
                    if (layout.cols > 1) inside *= (t.col === 0 ? 1.0 - smoothstep(-feather, feather, wx) : smoothstep(-feather, feather, wx));
                    if (layout.rows > 1) inside *= (t.row === 0 ? 1.0 - smoothstep(-feather, feather, wz) : smoothstep(-feather, feather, wz));
                    if (inside > lock) lock = inside;
                }
            }
            out[row + x] = Math.round(clamp(lock, 0, 1) * 255);
        }
    }
    return out;
}

/*==========================================================================================================================================
  RockSurfaceRelief.js — Non-Uniform, Composable Geological Surface Detail Layers (Zero Uniform Grids)
  ------------------------------------------------------------------------------------------------------------------------------------------
  Replaces uniform sinusoidal crisscross/waffle cracks with 8 real, physically-inspired, non-repeating heightfield relief layers that can
  be toggled individually or stacked together in any combination, plus curated preset recipes.
  - Zero periodic sin()/cos() grid patterns; every noise octave uses non-orthogonal rotation + domain warping.
  - Pure geometric bedrock relief (no painted noisy albedo texture) — preserves the flat-lithology rendering rule and gives GPU hydraulic,
    thermal, and wind erosion authentic micro-crevices, blocks, chimneys, and cavities to carve into.
  - Works seamlessly across both embedded Rock 2.0 formations AND the surrounding canyon / multi-tile composite terrain as one surface.
==========================================================================================================================================*/

export const RELIEF_LAYERS = Object.freeze([
    {
        id: 'crags',
        label: 'Domain-Warped Crags',
        short: 'Crags',
        hint: 'Rotated multi-octave fBM & soft ridges — breaks smooth SDF cliffs into organic, uneven rock masses.'
    },
    {
        id: 'plates',
        label: 'Voronoi Sandstone Plates',
        short: 'Plates',
        hint: 'Heavily warped, high-jitter irregular fracture blocks with sparse gaps — sandstone slab look with zero waffle grid.'
    },
    {
        id: 'terraces',
        label: 'Stepped Strata Terraces',
        short: 'Terraces',
        hint: 'Irregular fold-warped miniature sedimentary bench ledges inspired by stacked canyon walls.'
    },
    {
        id: 'fluting',
        label: 'Vertical Cliff Fluting',
        short: 'Fluting',
        hint: 'Down-slope-aligned irregular vertical streaks, rain chimneys & recessed ribs on steep gorge walls.'
    },
    {
        id: 'tafoni',
        label: 'Tafoni / Honeycomb Pits',
        short: 'Tafoni',
        hint: 'Patchy wind- and salt-etched recessed cavities & alcoves on steep sandstone and sea-cave walls.'
    },
    {
        id: 'facets',
        label: 'Angular Cleavage Facets',
        short: 'Facets',
        hint: 'Broken, multi-directional flat planar rock faces & cantilevered slab edges.'
    },
    {
        id: 'scour',
        label: 'Aeolian Wind Scour',
        short: 'Wind Scour',
        hint: 'Softly warped directional sandblast grooves along cliff shoulders and exposed benches.'
    },
    {
        id: 'spalling',
        label: 'Exfoliation Spalling',
        short: 'Spalling',
        hint: 'Curved, nested sandstone peel sheets & onion-skin shell breaks on broad monolith domes.'
    }
]);

export const RELIEF_PRESETS = Object.freeze([
    { id: 'utah-natural',    label: 'Utah Natural (Default)',  strength: 1.0,  layers: ['crags', 'plates', 'fluting'] },
    { id: 'havasu-gorge',    label: 'Havasu Gorge & Cave',     strength: 1.15, layers: ['crags', 'terraces', 'fluting', 'tafoni'] },
    { id: 'cantilever-slab', label: 'Cantilever Slab Desert',  strength: 1.10, layers: ['plates', 'facets', 'terraces', 'scour'] },
    { id: 'zion-monolith',   label: 'Zion Monolith',           strength: 1.05, layers: ['crags', 'fluting', 'spalling', 'terraces'] },
    { id: 'weathered-cave',  label: 'Coastal Arch & Cavern',   strength: 1.25, layers: ['crags', 'terraces', 'tafoni', 'plates'] },
    { id: 'smooth-none',     label: 'None (Pure Erosion)',     strength: 0.0,  layers: [] }
]);

export function createDefaultReliefConfig(presetId = 'havasu-gorge')
{
    const p = RELIEF_PRESETS.find(x => x.id === presetId) || RELIEF_PRESETS[0];
    const enabled = {};
    for (const l of RELIEF_LAYERS) enabled[l.id] = p.layers.includes(l.id);
    return { presetId: p.id, strength: p.strength, enabled };
}

export function matchReliefPreset(enabled)
{
    const active = RELIEF_LAYERS.filter(l => enabled[l.id]).map(l => l.id).sort().join(',');
    for (const p of RELIEF_PRESETS)
    {
        if ([...p.layers].sort().join(',') === active) return p.id;
    }
    return 'custom';
}

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function smoothstep(e0, e1, x)
{
    const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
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
    const a = hash2(ix, iz, seed);
    const b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed);
    const d = hash2(ix + 1, iz + 1, seed);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

// Fast 2D jittered Voronoi returning nearest feature distance, edge distance (d2-d1), and cell hash [0,1]
function voronoi2(x, z, seed, jitter = 0.92, out)
{
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    let d1 = 9.0, d2 = 9.0, bestH = 0.0;
    let bestOx = 0.0, bestOz = 0.0;
    for (let dz = -1; dz <= 1; dz++)
    {
        const cz = iz + dz;
        for (let dx = -1; dx <= 1; dx++)
        {
            const cx = ix + dx;
            const h1 = hash2(cx, cz, seed);
            const h2 = hash2(cx, cz, (seed + 1013904223) | 0);
            const ox = dx + 0.5 + (h1 - 0.5) * jitter;
            const oz = dz + 0.5 + (h2 - 0.5) * jitter;
            const rx = ox - fx;
            const rz = oz - fz;
            const dd = rx * rx + rz * rz;
            if (dd < d1)
            {
                d2 = d1;
                d1 = dd;
                bestH = h1;
                bestOx = rx;
                bestOz = rz;
            }
            else if (dd < d2)
            {
                d2 = dd;
            }
        }
    }
    const r1 = Math.sqrt(d1);
    const r2 = Math.sqrt(d2);
    out.f1 = r1;
    out.edge = r2 - r1;
    out.id = bestH;
    out.rx = bestOx;
    out.rz = bestOz;
}

/**
 * Applies the selected non-uniform relief layers directly on top of `baseBed` into `outBed`.
 * - Leaves flat submerged riverbeds (`water > 0.25`) and very low outer apron (`baseBed < 3.0`) untouched.
 * - Uses an optional `embedMask` (or elevation+slope weighting) so cliffs & caprock get rich detail while
 *   sandy valley floors stay clean and flowing water stays undisturbed.
 */
export function applyRockSurfaceRelief(baseBed, outBed, water, opts)
{
    const {
        res: R,
        worldSpan = 1000,
        seed = 1042,
        config,
        windAzimuthDeg = 28
    } = opts;
    const n = R * R;
    const strength = clamp(Number(config?.strength ?? 0), 0, 2.5);
    const en = config?.enabled || {};
    const anyOn = strength > 0.005 && RELIEF_LAYERS.some(l => en[l.id]);
    if (!anyOn)
    {
        if (outBed !== baseBed) outBed.set(baseBed);
        return;
    }

    const useCrags = Boolean(en.crags);
    const usePlates = Boolean(en.plates);
    const useTerraces = Boolean(en.terraces);
    const useFluting = Boolean(en.fluting);
    const useTafoni = Boolean(en.tafoni);
    const useFacets = Boolean(en.facets);
    const useScour = Boolean(en.scour);
    const useSpalling = Boolean(en.spalling);

    // Gentle soft normalization when many layers are stacked so 6+ toggles enrich without exploding height
    const activeCount = (useCrags ? 1 : 0) + (usePlates ? 1 : 0) + (useTerraces ? 1 : 0) +
        (useFluting ? 1 : 0) + (useTafoni ? 1 : 0) + (useFacets ? 1 : 0) + (useScour ? 1 : 0) + (useSpalling ? 1 : 0);
    const stackNorm = activeCount > 3 ? 1.0 / Math.pow(activeCount / 3.0, 0.36) : 1.0;
    const master = strength * stackNorm;

    const half = worldSpan * 0.5;
    const step = worldSpan / (R - 1);
    const inv2Step = 0.5 / step;
    const fineOct = step <= 1.25 ? 1.0 : (step <= 1.85 ? 0.65 : 0.30);

    const wRad = (windAzimuthDeg * Math.PI) / 180;
    const wDirX = Math.sin(wRad);
    const wDirZ = Math.cos(wRad);

    const s1 = (seed ^ 0x2c1b3c6d) | 0;
    const s2 = (seed ^ 0x517cc1b7) | 0;
    const s3 = (seed ^ 0x9e3779b9) | 0;
    const s4 = (seed ^ 0x85ebca6b) | 0;
    const s5 = (seed ^ 0xc2b2ae35) | 0;
    const vor = { f1: 0, edge: 0, id: 0, rx: 0, rz: 0 };

    if (outBed !== baseBed) outBed.set(baseBed);

    // Preserve 1-cell border
    for (let z = 1; z < R - 1; z++)
    {
        const wz = -half + z * step;
        const row = z * R;
        for (let x = 1; x < R - 1; x++)
        {
            const i = row + x;
            const hC = baseBed[i];
            if (hC < 3.5) continue;
            const wD = water ? water[i] : 0;
            if (wD > 0.35) continue;
            const dryW = 1.0 - smoothstep(0.05, 0.35, wD);

            const gx = (baseBed[i + 1] - baseBed[i - 1]) * inv2Step;
            const gz = (baseBed[i + R] - baseBed[i - R]) * inv2Step;
            const slope = Math.hypot(gx, gz);

            // Protect ultra-flat outer plain & sandy valley floor; engage on slopes AND elevated caprock mesas
            const elevRock = smoothstep(22.0, 52.0, hC);
            const slopeRock = smoothstep(0.14, 0.48, slope);
            const rockMask = Math.max(slopeRock, elevRock * 0.62) * smoothstep(3.5, 11.0, hC) * dryW;
            if (rockMask <= 0.008) continue;

            const steepW = smoothstep(0.32, 1.35, slope);
            const flatCapW = elevRock * (1.0 - smoothstep(0.18, 0.58, slope));
            const wx = -half + x * step;

            // Shared organic low-frequency domain warp (prevents any straight lines or grid alignment)
            const px = wx * 0.017, pz = wz * 0.017;
            const wx1 = (vnoise2(px * 0.63 + 4.1, pz * 0.63 - 2.3, s1) - 0.5) * 2.1;
            const wz1 = (vnoise2(px * 0.63 - 7.7, pz * 0.63 + 5.9, s2) - 0.5) * 2.1;
            const ax = px + wx1;
            const az = pz + wz1;
            let delta = 0.0;

            // 1. Domain-Warped Crags (non-orthogonally rotated 4-octave fBM + soft ridge)
            if (useCrags)
            {
                const n0 = vnoise2(ax * 0.866 - az * 0.500, ax * 0.500 + az * 0.866, s1 + 7);
                const bx = (ax * 0.799 - az * 0.602) * 2.07 + 11.3;
                const bz = (ax * 0.602 + az * 0.799) * 2.07 - 6.7;
                const n1 = vnoise2(bx, bz, s2 + 13);
                const cx = (bx * 0.326 - bz * 0.946) * 2.13 - 4.9;
                const cz = (bx * 0.946 + bz * 0.326) * 2.13 + 15.2;
                const n2 = vnoise2(cx, cz, s3 + 29);
                let cr = ((n0 * 0.54 + n1 * 0.30 + n2 * 0.16) - 0.5) * 0.70
                    + (((1 - Math.abs(n0 * 2 - 1)) * 0.62 + (1 - Math.abs(n1 * 2 - 1)) * 0.38) - 0.5) * 0.30;
                if (fineOct > 0.35)
                {
                    const dx = (cx * -0.588 - cz * 0.809) * 2.19 + 8.4;
                    const dz = (cx * 0.809 - cz * 0.588) * 2.19 - 12.1;
                    cr += (vnoise2(dx, dz, s4 + 41) - 0.5) * 0.14 * fineOct;
                }
                delta += cr * 3.8 * (0.14 + 0.86 * steepW);
            }

            // 2. Irregular Voronoi Sandstone Plates (strongly warped, high-jitter, patchy skip — zero waffle!)
            if (usePlates)
            {
                const vx = wx * 0.029 + wx1 * 1.15;
                const vz = wz * 0.029 + wz1 * 1.15;
                // Rotate input 23 deg + secondary micro-warp so cell seams wiggle like natural sandstone cracks
                const vrx = vx * 0.920 - vz * 0.391 + (vnoise2(vx * 1.9, vz * 1.9, s3) - 0.5) * 0.42;
                const vrz = vx * 0.391 + vz * 0.920 + (vnoise2(vx * 1.9 + 13.7, vz * 1.9 - 8.2, s4) - 0.5) * 0.42;
                voronoi2(vrx, vrz, s5, 0.94, vor);
                // Patch mask so fractures cluster organically instead of uniformly tiling the entire canyon
                const patch = smoothstep(0.28, 0.72, vnoise2(wx * 0.0085 - 3.2, wz * 0.0085 + 9.4, s2 + 53));
                const crackW = 0.065 + 0.055 * vnoise2(vrx * 1.4, vrz * 1.4, s1 + 71);
                const crack = (1.0 - smoothstep(0.012, crackW, vor.edge)) * patch;
                const slabStep = (vor.id - 0.5) * 1.35 * patch * smoothstep(0.04, 0.22, vor.edge);
                const plateWeight = 0.52 * flatCapW + 0.78 * steepW + 0.20;
                delta += (slabStep - crack * 2.15) * plateWeight;
            }

            // 3. Stepped Strata Terraces (non-uniform, fold-warped miniature sedimentary bench ledges)
            if (useTerraces && steepW > 0.05)
            {
                const fold = (vnoise2(ax * 0.55 + 2.1, az * 0.55 - 6.3, s4) - 0.5) * 14.0;
                const sy = (hC + fold + (wx * 0.055 + wz * 0.032)) * 0.22;
                // Variable thickness per bed using floor hash + slight warp (no ruler-even stairsteps)
                const bIdx = Math.floor(sy);
                const frac = sy - bIdx;
                const bVar = 0.45 + 0.95 * hash2(bIdx, Math.floor(hC * 0.02), s3 + 17);
                const edgeP = 0.30 + 0.38 * hash2(bIdx + 19, 3, s5);
                const ledge = (smoothstep(edgeP - 0.14, edgeP + 0.10, frac) - 0.5) * 2.0 * bVar;
                const tPatch = 0.35 + 0.65 * vnoise2(wx * 0.014, wz * 0.014 + hC * 0.04, s1 + 89);
                const midSteep = steepW * (1.0 - smoothstep(1.9, 3.6, slope) * 0.45);
                delta += ledge * 1.45 * midSteep * tPatch;
            }

            // 4. Vertical Cliff Fluting & Rain Chimneys (projected perpendicular to local slope gradient!)
            if (useFluting && steepW > 0.10 && slope > 1e-4)
            {
                // Along-cliff coordinate (tangent perpendicular to steepest descent) creates true vertical flutes/ribs
                const invS = 1.0 / slope;
                const tx = -gz * invS;
                const tz = gx * invS;
                const along = wx * tx + wz * tz;
                const across = wx * (gx * invS) + wz * (gz * invS);
                const fWarp = (vnoise2(wx * 0.038 + 5.2, wz * 0.038 - 3.9, s2 + 101) - 0.5) * 6.5;
                // Multi-scale irregular vertical ribs (stretched heavily along slope descent direction)
                const fl0 = vnoise2((along + fWarp) * 0.11, across * 0.016 + 2.7, s4 + 61);
                const fl1 = vnoise2((along - fWarp * 0.6) * 0.24 + 17.1, across * 0.028 - 8.3, s5 + 73);
                const rib = (1.0 - Math.abs(fl0 * 2 - 1)) * 0.62 + (fl1 - 0.5) * 0.76 - 0.30;
                const chimney = -Math.pow(clamp(1.0 - fl0 * 2.2, 0, 1), 2.0) * 1.65;
                const fPatch = 0.25 + 0.75 * vnoise2(wx * 0.012 + 9.1, wz * 0.012 - 11.4, s3 + 113);
                delta += (rib * 1.9 + chimney) * steepW * fPatch * (0.65 + 0.35 * fineOct);
            }

            // 5. Tafoni / Honeycomb Cavities (patchy recessed pits on steep sandstone & cave flanks)
            if (useTafoni && steepW > 0.12)
            {
                const tx = wx * 0.092 + wx1 * 0.8;
                const tz = wz * 0.092 + wz1 * 0.8;
                voronoi2(tx + hC * 0.035, tz - hC * 0.028, s3 + 197, 0.96, vor);
                const cluster = smoothstep(0.50, 0.80, vnoise2(wx * 0.019 - 6.4, wz * 0.019 + hC * 0.02, s1 + 149));
                // Only hollow out ~60% of Voronoi cells and vary pit radius
                if (vor.id > 0.36 && cluster > 0.02)
                {
                    const rad = 0.22 + 0.28 * hash2(Math.floor(tx), Math.floor(tz), s5 + 211);
                    const pit = smoothstep(rad, 0.0, vor.f1);
                    delta -= pit * pit * 2.4 * cluster * steepW;
                }
            }

            // 6. Angular Cleavage Facets (tilted planar flat-slab blocks like desert overhang concept art)
            if (useFacets)
            {
                const fx = wx * 0.024 + wx1 * 0.55;
                const fz = wz * 0.024 + wz1 * 0.55;
                voronoi2(fx * 0.819 - fz * 0.574, fx * 0.574 + fz * 0.819, s2 + 263, 0.90, vor);
                const tiltX = (vor.id - 0.5) * 2.2;
                const tiltZ = (hash2(Math.floor(fx), Math.floor(fz), s4 + 277) - 0.5) * 2.2;
                const plane = clamp(vor.rx * tiltX + vor.rz * tiltZ, -1.2, 1.2);
                const bevel = smoothstep(0.0, 0.14, vor.edge);
                const fW = smoothstep(0.32, 0.76, vnoise2(wx * 0.011, wz * 0.011 + 4.3, s5 + 281));
                delta += plane * bevel * 2.1 * fW * (0.25 + 0.75 * steepW);
            }

            // 7. Aeolian Wind Scour (softly warped directional wind-abrasion grooves along shoulders)
            if (useScour)
            {
                const alongW = wx * wDirX + wz * wDirZ;
                const crossW = -wx * wDirZ + wz * wDirX;
                const sw = (vnoise2(wx * 0.021 + 3.3, wz * 0.021 - 7.1, s1 + 311) - 0.5) * 9.0;
                const sc0 = vnoise2(alongW * 0.014, (crossW + sw) * 0.095, s4 + 317) - 0.5;
                const sc1 = vnoise2(alongW * 0.026 + 7.2, (crossW - sw * 0.5) * 0.19, s3 + 331) - 0.5;
                const shoulderW = smoothstep(0.10, 0.45, slope) * (1.0 - smoothstep(1.2, 2.8, slope) * 0.4);
                delta += (sc0 * 1.6 + sc1 * 0.85) * shoulderW * (0.35 + 0.65 * elevRock);
            }

            // 8. Exfoliation Spalling (curved nested sandstone shell peel sheets on monolith walls)
            if (useSpalling && steepW > 0.15)
            {
                const sx = wx * 0.015 + wx1 * 0.9;
                const sz = wz * 0.015 + wz1 * 0.9;
                voronoi2(sx, sz + hC * 0.012, s4 + 389, 0.92, vor);
                const shell = (vor.f1 * 3.2) % 1.0;
                const stepLip = smoothstep(0.76, 0.88, shell) - smoothstep(0.88, 0.98, shell) * 0.6;
                const spPatch = smoothstep(0.42, 0.78, vnoise2(wx * 0.009 + 14.2, wz * 0.009 - 5.8, s2 + 401));
                delta += (stepLip - 0.25) * 2.2 * spPatch * steepW;
            }

            outBed[i] = Math.max(2.0, hC + delta * rockMask * master);
        }
    }
}

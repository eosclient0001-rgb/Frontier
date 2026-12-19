/*==========================================================================================================================================
                                        DESERT CANYON — 10 REFERENCE-MATCHED PROCEDURAL PRESETS
   Each preset faithfully reproduces one of the user's desert canyon reference photographs using Terrain Studio v2's real engines:
     - TerrainLayerStack + TerrainLandformPrimitives macro-topography (or EROSION_LANDSCAPES['desert-oasis-erg'] for Map 10)
     - Opt-in RGBA spline-guided erosion mask (uErosionGuideTex: R=river/canyon/lake erode, G=spring water, B=trail protect, A=wind erg)
     - Spike-free GpuErosionEngine5079 phases (hydraulic incision, 2.5D shallow-water settling, thermal talus, dry-aeolian wind + snow)
     - Exact flat linear mineral palettes matching each reference photo (zero bitmap textures, slope-gated visible sedimentation)
     - Smooth organic radial falloff to y = 0 (no square cutoff)
     - Wind- & rain-eroded Rock Formation 2.0 SDF+QEF assemblies placed via hero anchors + real GPU channel scoring (NO random scatter!)
==========================================================================================================================================*/

import { CreateTerrainLayer } from '../TerrainLayerStack.js';
import { createRng } from '../Simulation/Prng.js';
import { GORGE_UNIFIED_SCALE, GORGE_UNIFIED_RIVER_BOULDERS, sampleGorgeCenterlineLocal } from './DesertRock2Presets.js';
import {
    SAND_PALETTES,
    OASIS_TYPES,
    DUNE_STYLES,
    resolveSandPalette,
    generateSandDunesOasisTerrain
} from './SandDunesOasisGenerator.js';

export { SAND_PALETTES, OASIS_TYPES, DUNE_STYLES, resolveSandPalette };

export const WORLD_SPAN_M = 1000;

const srgb = (r, g, b) => [
    Math.pow(r / 255, 2.2),
    Math.pow(g / 255, 2.2),
    Math.pow(b / 255, 2.2)
];

export const LIGHTING_PRESETS = Object.freeze({
    golden: { label: 'Golden', az: 52,  el: 26, skyZ: [0.22, 0.44, 0.78], skyH: [0.88, 0.74, 0.60], fogLin: srgb(218, 186, 154) },
    oasis:  { label: 'Dune Rake', az: 104, el: 25, skyZ: [0.16, 0.42, 0.80], skyH: [0.90, 0.80, 0.66], fogLin: srgb(226, 200, 166) },
    crisp:  { label: 'Crisp',  az: 44,  el: 44, skyZ: [0.10, 0.36, 0.84], skyH: [0.68, 0.84, 0.96], fogLin: srgb(184, 212, 236) },
    noon:   { label: 'Noon',   az: 34,  el: 56, skyZ: [0.14, 0.44, 0.86], skyH: [0.76, 0.88, 0.96], fogLin: srgb(198, 218, 234) },
    misty:  { label: 'Misty',  az: 48,  el: 38, skyZ: [0.62, 0.74, 0.80], skyH: [0.86, 0.90, 0.92], fogLin: srgb(212, 222, 226) },
    sunset: { label: 'Sunset', az: 168, el: 12, skyZ: [0.26, 0.24, 0.48], skyH: [0.96, 0.56, 0.42], fogLin: srgb(232, 148, 118) }
});

function jitterPts(rng, pts, amp)
{
    return pts.map(([x, z], i) =>
    {
        const k = (i === 0 || i === pts.length - 1) ? 0.25 : 1.0;
        return [x + rng.signed() * amp * k, z + rng.signed() * amp * k];
    });
}

export const DESERT_CANYON_PRESETS = [
    /*--------------------------------------------------------------------------------------------------------------------------------------
      01 · Ref 1 (Valley of Fire / Zion): Rugged crimson-terracotta stratified canyon ridges left & right framing a wide gently-sloping
      valley floor with a natural winding pale peach-cream sandy wash / shallow 2.5D river (spline-guided hydraulic erosion + talus!).
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 1,
        id: 'valley-of-fire-canyon',
        name: 'Red-Rock Wash Canyon',
        subtitle: 'Ref 01 · Crimson stratified ridges framing a spline-guided winding sandy wash & 2.5D river',
        tags: ['Canyon', 'River', 'Wash', 'Trail'],
        defaultSeed: 1042,
        defaultLighting: 'crisp',
        baseLandscape: null,
        fallbackLandform: 'canyons',
        materialTheme: 3,
        strataColumnPreset: 'grand-canyon',
        useStrataColumn: true,
        palette: {
            rockA:  srgb(122, 46, 30),
            rockB:  srgb(202, 96, 56),
            coarse: srgb(154, 70, 42),
            fine:   srgb(228, 184, 144)
        },
        plainAlbedo: srgb(186, 112, 74),
        baseFloorM: 18,
        initialFineM: 0.12,
        falloff: { inner: 0.62, outer: 0.96, warp: 0.11 },
        showGrass: false,
        heroRockId: 'r2-red-canyon-wall',
        terrainParams: {
            relief: 145,
            roughness: 0.56,
            rockHardness: 0.48,
            strataStrength: 0.92,
            strataFreq: 11.5,
            strataDip: 5.0,
            headwaterFlow: 0.72,
            lakeRetention: 0.64,
            windAzimuth: 38,
            windSpeed: 0.36
        },
        erosionPhases: [
            { mode: 'hydraulic', label: 'Spline Hydraulic', steps: 95, params: { rainIntensity: 0.76, erosionStrength: 0.74, sedimentCapacity: 0.85, depositionRate: 0.58, headwaterFlow: 0.78, lakeRetention: 0.68, evaporation: 0.22 } },
            { mode: 'thermal',   label: 'Talus Aprons',     steps: 20 },
            { mode: 'water',     label: '2.5D Wash River',  steps: 26, params: { headwaterFlow: 0.82, lakeRetention: 0.78, evaporation: 0.06, rainIntensity: 0.06 } }
        ],
        buildFeatures(rng)
        {
            const washPts = jitterPts(rng, [[24, 340], [-36, 185], [44, 35], [-42, -110], [28, -265], [-18, -360]], 24);
            return {
                roads: [
                    { kind: 'dirt', widthM: 11, points: washPts.map(([x, z]) => [x + 22, z]) }
                ],
                splines: [
                    { mode: 'river', width: 58, seedDepth: 9, bankSmooth: 0.72, guideErode: 1.0, guideSpring: 0.85, springRange: [0.68, 1.0], waterSeed: 1.4, fineSeed: 2.2, points: washPts }
                ],
                landforms: [
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Canyon Ridge Massif', archetype: 'ridges', combine: 'add',
                        centerX: 0, centerZ: -20, radiusM: 460, lengthM: 480, heightM: 122, azimuthDeg: 12, ridgeSharpness: 0.68, detailRoughness: 0.36,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 110, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'West Crimson Escarpment', archetype: 'stepped_butte', combine: 'add',
                        centerX: -225, centerZ: -35, radiusM: 185, heightM: 68, footprintPower: 1.85, cliffSteepness: 0.76, talusApron: 0.64, strataSteps: 6, detailRoughness: 0.62,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'East Stepped Canyon Butte', archetype: 'stepped_butte', combine: 'add',
                        centerX: 235, centerZ: -55, radiusM: 165, heightM: 66, footprintPower: 1.9, cliffSteepness: 0.78, talusApron: 0.62, strataSteps: 6, detailRoughness: 0.58,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('multifractal', {
                        name: 'Stratified Valley Undulation', combine: 'add', amplitude: 22, scale: 2.8, octaves: 5, warp: 0.36,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 140, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('terrace', {
                        name: 'Redwall Cliff-Bench Strata', bedCount: 8, strength: 0.42, dipDeg: 4.5, strikeDeg: 18
                    })
                ],
                anchors: {}
            };
        },
        rockSpecs: [
            { presetId: 'r2-red-canyon-wall',      count: 4, role: 'erosion-ridge', scale: [12, 17], embed: 0.30, tint: [0.80, 0.34, 0.20], tintAmt: 0.42 },
            { presetId: 'r2-desert-boulder-scree', count: 10, role: 'talus-toe',    scale: [3.2, 5.8], embed: 0.32, tint: [0.72, 0.30, 0.18], tintAmt: 0.38 }
        ],
        cameras: {
            hero:    { pos: [12, 54, 285],   target: [0, 32, -85] },
            ground:  { pos: [18, 28, 195],   target: [-6, 26, -75] },
            aerial:  { pos: [290, 305, 330], target: [0, 30, -20] },
            falloff: { pos: [590, 290, 560], target: [0, 18, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      02 · Ref 2 (Emerald Slot Canyon Oasis): Tall sheer overhanging warm-terracotta stratified slot gorge with an upper stepped waterfall
      pool feeding a sunken glowing crystal turquoise-emerald 2.5D lagoon + mossy lush green ledges!
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 2,
        id: 'emerald-slot-oasis',
        name: 'Emerald Slot Canyon Oasis',
        subtitle: 'Ref 02 · Overhanging terracotta slot gorge, waterfall step & 2.5D turquoise oasis lagoon',
        tags: ['Slot Canyon', 'Oasis', 'Lake', 'Waterfall'],
        defaultSeed: 2088,
        defaultLighting: 'noon',
        baseLandscape: null,
        fallbackLandform: 'slot_canyon',
        materialTheme: 9,
        strataColumnPreset: 'painted-desert',
        useStrataColumn: false,
        palette: {
            rockA:  srgb(96, 44, 24),
            rockB:  srgb(186, 98, 52),
            coarse: srgb(130, 66, 38),
            fine:   srgb(198, 148, 102)
        },
        plainAlbedo: srgb(148, 86, 52),
        baseFloorM: 6,
        initialFineM: 0.25,
        falloff: { inner: 0.56, outer: 0.94, warp: 0.11 },
        showGrass: true,
        heroRockId: 'r2-slot-overhang-cliff',
        terrainParams: {
            relief: 140,
            roughness: 0.52,
            rockHardness: 0.54,
            strataStrength: 0.94,
            strataFreq: 13.0,
            headwaterFlow: 0.94,
            lakeRetention: 0.99,
            evaporation: 0.06,
            windAzimuth: 25,
            windSpeed: 0.22
        },
        erosionPhases: [
            { mode: 'hydraulic', label: 'Slot Gorge Carve', steps: 75, params: { rainIntensity: 0.62, erosionStrength: 0.68, headwaterFlow: 0.92, lakeRetention: 0.99, evaporation: 0.06 } },
            { mode: 'thermal',   label: 'Ledge Talus',      steps: 14 },
            { mode: 'water',     label: 'Waterfall & Pool', steps: 52, params: { headwaterFlow: 0.98, lakeRetention: 0.99, evaporation: 0.02, rainIntensity: 0.08 } }
        ],
        buildFeatures(rng)
        {
            const px = rng.signed() * 14, pz = 24 + rng.signed() * 12;
            return {
                roads: [],
                splines: [
                    // Narrow receding upper sinuous canyon + waterfall feeder stream
                    { mode: 'canyon', width: 78, seedDepth: 112, bankSmooth: 0.26, guideErode: 1.0, guideSpring: 0.95, springRange: [0.62, 1.0], waterSeed: 4.0, points: jitterPts(rng, [[px, pz - 45], [px - 18, -115], [px + 22, -210], [px - 12, -320]], 14) },
                    // Lower sunken emerald lagoon amphitheater basin
                    { mode: 'lake',   width: 148, targetY: 8.5, bankSmooth: 0.34, guideErode: 0.85, guideSpring: 1.0, springRange: [0.0, 1.0], waterSeed: 9.2, fineSeed: 0.8, points: [[px - 22, pz - 18], [px, pz], [px + 24, pz + 24]] },
                    // Forward sinuous slot viewing approach
                    { mode: 'canyon', width: 92, seedDepth: 118, bankSmooth: 0.28, guideErode: 0.55, points: jitterPts(rng, [[px, pz + 40], [px + 12, 155], [px - 16, 265], [px + 6, 355]], 12) }
                ],
                landforms: [
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Continuous Sandstone Canyon Plateau', archetype: 'badlands', combine: 'add',
                        heightM: 108, fluteDepth: 0.72, strataSteps: 9, ridgeSharpness: 0.68, detailRoughness: 0.44,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('voronoi', {
                        name: 'Sculpted Canyon Rim Blocks', combine: 'add', variant: 0, amplitude: 38, scale: 2.6, jitter: 0.84, sharpness: 0.58, warp: 0.34,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 120, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('multifractal', {
                        name: 'Stratified Plateau Relief', combine: 'add', amplitude: 24, scale: 3.1, octaves: 5, warp: 0.38,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 130, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('terrace', {
                        name: 'Horizontal Slot-Canyon Strata', bedCount: 10, strength: 0.52, dipDeg: 2.5, strikeDeg: 14
                    })
                ],
                anchors: { pool: [px, pz] }
            };
        },
        rockSpecs: [
            { presetId: 'r2-slot-overhang-cliff',  count: 1, anchor: 'pool', offset: [-76, -8],  scale: [14.5, 16.0], yawDeg: [80, 90], embed: 0.22, tint: [0.70, 0.36, 0.20], tintAmt: 0.45 },
            { presetId: 'r2-slot-overhang-cliff',  count: 1, anchor: 'pool', offset: [78, -12],  scale: [14.5, 16.0], yawDeg: [-90, -80], embed: 0.22, tint: [0.70, 0.36, 0.20], tintAmt: 0.45 },
            { presetId: 'r2-natural-stone-bridge', count: 1, anchor: 'pool', offset: [0, -108],  scale: [11.5, 12.5], yawDeg: [-6, 6], embed: 0.14, tint: [0.72, 0.38, 0.22], tintAmt: 0.42 },
            { presetId: 'r2-desert-boulder-scree', count: 6, role: 'bank-edge', scale: [3.2, 5.2], embed: 0.30, tint: [0.68, 0.36, 0.20], tintAmt: 0.42 }
        ],
        cameras: {
            hero:    { pos: [4, 34, 152],    target: [0, 28, -48] },
            ground:  { pos: [2, 24, 112],    target: [0, 26, -55] },
            aerial:  { pos: [265, 305, 320], target: [0, 34, -15] },
            falloff: { pos: [590, 290, 550], target: [0, 20, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      03 · Ref 3 (Pale Granite Boulder Pass): Warm pale buff/oatmeal-tan eroded rocky desert hills rising steeply left & to a jagged peak
      on the right, framing a clean gently-sloping natural compacted gravel pass trail (ZERO red rock, ZERO cut pit!).
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 3,
        id: 'pale-granite-pass',
        name: 'Pale Granite Boulder Pass',
        subtitle: 'Ref 03 · Pale buff eroded granite hills, jagged right peak & smooth natural gravel pass',
        tags: ['Granite', 'Pass Road', 'Talus'],
        defaultSeed: 3115,
        defaultLighting: 'crisp',
        baseLandscape: null,
        fallbackLandform: 'rocky_terrain',
        materialTheme: 5,
        strataColumnPreset: 'alpine-limestone-shale',
        useStrataColumn: false,
        palette: {
            rockA:  srgb(142, 114, 80),
            rockB:  srgb(220, 188, 140),
            coarse: srgb(168, 142, 108),
            fine:   srgb(198, 178, 148)
        },
        plainAlbedo: srgb(192, 168, 134),
        baseFloorM: 16,
        initialFineM: 0.35,
        falloff: { inner: 0.60, outer: 0.96, warp: 0.11 },
        showGrass: false,
        heroRockId: 'r2-granite-boulder-cluster',
        terrainParams: {
            relief: 140,
            roughness: 0.62,
            rockHardness: 0.58,
            strataStrength: 0.52,
            strataFreq: 7.5,
            windAzimuth: 24,
            windSpeed: 0.38,
            dryAeolianMode: 0.45
        },
        erosionPhases: [
            { mode: 'hydraulic', label: 'Hillside Rills',  steps: 85, params: { rainIntensity: 0.72, erosionStrength: 0.64, sedimentCapacity: 0.78, depositionRate: 0.54, evaporation: 0.48 } },
            { mode: 'thermal',   label: 'Gravel Scree',    steps: 26 },
            { mode: 'wind',      label: 'Dry Dust Sweep',  steps: 36, params: { windSpeed: 0.44, windSandSupply: 0.30, dryAeolianMode: 0.45, windShiftMode: 0 } }
        ],
        buildFeatures(rng)
        {
            const passPts = jitterPts(rng, [[12, 360], [-8, 165], [14, -10], [-16, -185], [10, -355]], 22);
            return {
                roads: [
                    { kind: 'dirt', widthM: 18, points: passPts }
                ],
                splines: [],
                landforms: [
                    CreateTerrainLayer('landform_primitive', {
                        name: 'West Sloping Granite Ridge', archetype: 'ridges', combine: 'add',
                        centerX: -195, centerZ: -35, radiusM: 170, lengthM: 430, heightM: 94, azimuthDeg: 18, ridgeSharpness: 0.70, detailRoughness: 0.32,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 115, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'East Jagged Granite Peak', archetype: 'knife_arete', combine: 'add',
                        centerX: 185, centerZ: -85, radiusM: 165, lengthM: 360, heightM: 122, azimuthDeg: -22, detailRoughness: 0.30,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 115, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('multifractal', {
                        name: 'Granite Boulder Hillside Relief', combine: 'add', amplitude: 26, scale: 2.9, octaves: 5, warp: 0.38,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 140, edgeFloor: 0.0 }
                    })
                ],
                anchors: {}
            };
        },
        rockSpecs: [
            { presetId: 'r2-granite-dome-tor',        count: 4, role: 'erosion-ridge', scale: [9.5, 14.5], embed: 0.32, minRoadDist: 52, tint: [0.84, 0.72, 0.54], tintAmt: 0.50 },
            { presetId: 'r2-granite-boulder-cluster', count: 8, role: 'talus-toe',     scale: [4.8, 8.8], embed: 0.32, minRoadDist: 34, tint: [0.82, 0.70, 0.52], tintAmt: 0.48 }
        ],
        cameras: {
            hero:    { pos: [6, 44, 248],    target: [12, 46, -65] },
            ground:  { pos: [4, 26, 178],    target: [16, 42, -60] },
            aerial:  { pos: [295, 310, 340], target: [0, 36, -20] },
            falloff: { pos: [590, 290, 560], target: [0, 20, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      04 · Ref 4 (Double Arch, Arches NP): Looking UP from inside a flat fiery-orange sandstone alcove amphitheater through TWO soaring
      intertwined Rock 2.0 sandstone arches, with a layered sandstone dome/buttress visible through the upper sky window!
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 4,
        id: 'twin-sandstone-arches',
        name: 'Twin Sandstone Arches',
        subtitle: 'Ref 04 · Soaring intertwined Rock 2.0 double arch over a flat Navajo slickrock amphitheater',
        tags: ['Arches', 'Slickrock', 'Wind'],
        defaultSeed: 4207,
        defaultLighting: 'golden',
        baseLandscape: null,
        fallbackLandform: 'batholith_dome',
        materialTheme: 0,
        strataColumnPreset: 'grand-canyon',
        useStrataColumn: true,
        palette: {
            rockA:  srgb(138, 54, 28),
            rockB:  srgb(220, 108, 50),
            coarse: srgb(168, 76, 42),
            fine:   srgb(194, 102, 60)
        },
        plainAlbedo: srgb(186, 98, 58),
        baseFloorM: 14,
        initialFineM: 0.55,
        falloff: { inner: 0.58, outer: 0.95, warp: 0.11 },
        showGrass: false,
        heroRockId: 'r2-double-sandstone-arch',
        terrainParams: {
            relief: 120,
            roughness: 0.44,
            rockHardness: 0.56,
            strataStrength: 0.88,
            strataFreq: 10.5,
            windAzimuth: 32,
            windSpeed: 0.48,
            dryAeolianMode: 0.55
        },
        erosionPhases: [
            { mode: 'hydraulic', label: 'Alcove Runoff',   steps: 55, params: { rainIntensity: 0.56, erosionStrength: 0.48, evaporation: 0.48 } },
            { mode: 'thermal',   label: 'Slickrock Talus', steps: 18 },
            { mode: 'wind',      label: 'Aeolian Polish',  steps: 45, params: { windSpeed: 0.52, windSandSupply: 0.35, dryAeolianMode: 0.55, windShiftMode: 0 } }
        ],
        buildFeatures(rng)
        {
            const ax = rng.signed() * 14, az = -12 + rng.signed() * 12;
            return {
                roads: [],
                splines: [
                    { mode: 'grade', width: 225, targetY: 16.0, bankSmooth: 0.58, fineSeed: 1.4, points: [[ax - 45, az + 145], [ax, az + 25], [ax + 15, az - 85]] }
                ],
                landforms: [
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Navajo Slickrock Canyon Base', archetype: 'badlands', combine: 'add',
                        heightM: 76, fluteDepth: 0.62, strataSteps: 7, ridgeSharpness: 0.64, detailRoughness: 0.42,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 105, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Background Buttress Dome (Through Arch)', archetype: 'stepped_butte', combine: 'add',
                        centerX: ax + 135, centerZ: az - 175, radiusM: 138, heightM: 74, footprintPower: 1.75, cliffSteepness: 0.72, talusApron: 0.58, strataSteps: 6, detailRoughness: 0.62,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'West Amphitheater Slickrock Rim', archetype: 'stepped_butte', combine: 'add',
                        centerX: ax - 245, centerZ: az - 55, radiusM: 165, heightM: 58, footprintPower: 1.85, cliffSteepness: 0.72, talusApron: 0.65, strataSteps: 5, detailRoughness: 0.62,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 105, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('multifractal', {
                        name: 'Gentle Slickrock Bench Floor', combine: 'add', amplitude: 18, scale: 2.5, octaves: 5, warp: 0.36,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 150, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('terrace', {
                        name: 'Cross-Bedded Navajo Ledges', bedCount: 8, strength: 0.44, dipDeg: 3.5, strikeDeg: 22
                    })
                ],
                anchors: { arch: [ax, az] }
            };
        },
        rockSpecs: [
            { presetId: 'r2-double-sandstone-arch', count: 1, anchor: 'arch', offset: [0, 0], scale: [14.5, 16.0], yawDeg: [-14, 14], embed: 0.14, tint: [0.88, 0.42, 0.20], tintAmt: 0.42 },
            { presetId: 'r2-navajo-buttress-dome',  count: 1, anchor: 'arch', offset: [96, -118], scale: [11.0, 13.0], yawDeg: [-20, 20], embed: 0.28, tint: [0.88, 0.44, 0.22], tintAmt: 0.40 },
            { presetId: 'r2-desert-boulder-scree',  count: 6, role: 'talus-toe', scale: [3.4, 6.2], embed: 0.34, minAnchorDist: 70, tint: [0.82, 0.36, 0.18], tintAmt: 0.42 }
        ],
        cameras: {
            hero:    { pos: [10, 28, 142],   target: [0, 58, -16] },
            ground:  { pos: [-12, 22, 108],  target: [2, 62, -14] },
            aerial:  { pos: [265, 285, 315], target: [0, 38, -20] },
            falloff: { pos: [590, 290, 550], target: [0, 18, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      05 · Ref 5 (Tassili n'Ajjer): Elevated dark-maroon fractured rock overlook looking down across a VIVID BURNT-ORANGE smooth sand sea
      winding around & between sprawling dark charcoal-maroon flat-topped plateau mesas & distant horizon mesa wall!
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 5,
        id: 'tassili-red-erg',
        name: 'Tassili Red Erg & Mesas',
        subtitle: 'Ref 05 · Vivid burnt-orange wind-swept erg winding between dark varnished plateau mesas',
        tags: ['Dunes', 'Erg', 'Mesas', 'Wind'],
        defaultSeed: 5309,
        defaultLighting: 'sunset',
        baseLandscape: null,
        fallbackLandform: 'flat_mesa',
        materialTheme: 6,
        strataColumnPreset: 'painted-desert',
        useStrataColumn: false,
        palette: {
            rockA:  srgb(62, 40, 38),
            rockB:  srgb(112, 74, 68),
            coarse: srgb(88, 54, 48),
            fine:   srgb(228, 104, 52)
        },
        plainAlbedo: srgb(214, 98, 52),
        baseFloorM: 10,
        initialFineM: 0.0, // Sand is placed ONLY inside the winding erg basin (guide.a), keeping mesas crisp dark bare rock!
        ergBasinSandM: 4.8,
        ergBasinMaxBedM: 28,
        falloff: { inner: 0.62, outer: 0.96, warp: 0.14 },
        showGrass: false,
        heroRockId: 'r2-tassili-mesa-castle',
        terrainParams: {
            relief: 128,
            roughness: 0.56,
            rockHardness: 0.68,
            strataStrength: 0.78,
            strataFreq: 9.0,
            windAzimuth: 36,
            windSpeed: 0.78,
            windSandSupply: 0.72,
            dryAeolianMode: 0.92,
            windShiftMode: 0
        },
        erosionPhases: [
            { mode: 'thermal', label: 'Mesa Scree',       steps: 22 },
            { mode: 'wind',    label: 'Erg Saltation',    steps: 105, params: { windSpeed: 0.80, windSandSupply: 0.72, dryAeolianMode: 0.92, windShiftMode: 0 } }
        ],
        buildFeatures(rng)
        {
            const ergPts = jitterPts(rng, [[-340, 145], [-120, 45], [85, 85], [275, -35], [140, -175], [-135, -145], [-340, -195]], 28);
            return {
                roads: [],
                splines: [
                    { mode: 'erg', width: 210, targetY: 12.0, bankSmooth: 0.56, guideErg: 1.0, fineSeed: 4.8, points: ergPts }
                ],
                landforms: [
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Sweeping Sahara Erg Floor', archetype: 'dunes', combine: 'add',
                        heightM: 14, foldCount: 5, ridgeSharpness: 0.62, meanderAmp: 0.58, detailRoughness: 0.18,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 120, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Foreground Overlook Escarpment', archetype: 'stepped_butte', combine: 'add',
                        centerX: -12, centerZ: 285, radiusM: 165, heightM: 76, footprintPower: 1.85, cliffSteepness: 0.84, talusApron: 0.44, strataSteps: 5, detailRoughness: 0.66,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 90, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'West Tassili Jagged Escarpment', archetype: 'hogback_range', combine: 'add',
                        centerX: -275, centerZ: 15, radiusM: 135, lengthM: 310, heightM: 88, azimuthDeg: 14, detailRoughness: 0.64,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 90, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'East Flanking Rock Ridge', archetype: 'tilted_cuesta', combine: 'add',
                        centerX: 295, centerZ: 65, radiusM: 125, lengthM: 240, heightM: 72, azimuthDeg: -22, detailRoughness: 0.62,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 90, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Central Island Rock Ridge', archetype: 'stepped_butte', combine: 'add',
                        centerX: -24 + rng.signed() * 24, centerZ: -28 + rng.signed() * 22, radiusM: 78, heightM: 56, footprintPower: 1.75, cliffSteepness: 0.82, talusApron: 0.48, strataSteps: 4, detailRoughness: 0.68,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 60, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'East Island Outcrop', archetype: 'knife_arete', combine: 'add',
                        centerX: 118 + rng.signed() * 22, centerZ: 28 + rng.signed() * 20, radiusM: 58, lengthM: 115, heightM: 48, azimuthDeg: 38, detailRoughness: 0.66,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 55, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'North-West Horizon Tassili Wall', archetype: 'stepped_butte', combine: 'add',
                        centerX: -155, centerZ: -295, radiusM: 165, heightM: 94, footprintPower: 1.9, cliffSteepness: 0.86, talusApron: 0.42, strataSteps: 6, detailRoughness: 0.66,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'North-East Horizon Tassili Wall', archetype: 'hogback_range', combine: 'add',
                        centerX: 145, centerZ: -305, radiusM: 145, lengthM: 290, heightM: 98, azimuthDeg: -8, detailRoughness: 0.64,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('multifractal', {
                        name: 'Tassili Plateau Roughness', combine: 'add', amplitude: 10, scale: 3.4, octaves: 4, warp: 0.36,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 140, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('terrace', {
                        name: 'Dark Sandstone Mesa Ledges', bedCount: 7, strength: 0.36, dipDeg: 2.0, strikeDeg: 10
                    })
                ],
                anchors: {}
            };
        },
        rockSpecs: [
            // Placed strictly on exposed bare elevated plateau rims (NEVER inside the orange sand basin!)
            { presetId: 'r2-tassili-mesa-castle', count: 5, role: 'bare-plateau', scale: [10, 15], embed: 0.32, tint: [0.34, 0.22, 0.20], tintAmt: 0.55 }
        ],
        cameras: {
            hero:    { pos: [14, 118, 255],  target: [0, 38, -120] },
            ground:  { pos: [-16, 98, 205],  target: [12, 34, -120] },
            aerial:  { pos: [310, 305, 345], target: [0, 32, -20] },
            falloff: { pos: [600, 290, 560], target: [0, 18, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      06 · Ref 6 (Park Avenue / Monument Spire Corridor): Flat dusty-brick terracotta desert valley floor rising into MASSIVE vertical
      deeply-fluted sandstone wall monoliths on left & right with a narrow gap framing a slender spire, plus a clean flat desert access road!
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 6,
        id: 'monument-spire-corridor',
        name: 'Monument Spire Corridor',
        subtitle: 'Ref 06 · Towering fluted vertical terracotta monoliths & sweeping scree talus aprons',
        tags: ['Monoliths', 'Spires', 'Talus'],
        defaultSeed: 6418,
        defaultLighting: 'golden',
        baseLandscape: null,
        fallbackLandform: 'flat_mesa',
        materialTheme: 3,
        strataColumnPreset: 'grand-canyon',
        useStrataColumn: true,
        palette: {
            rockA:  srgb(106, 46, 34),
            rockB:  srgb(168, 78, 56),
            coarse: srgb(144, 66, 46),
            fine:   srgb(176, 92, 60)
        },
        plainAlbedo: srgb(172, 90, 58),
        baseFloorM: 12,
        initialFineM: 0.85,
        falloff: { inner: 0.62, outer: 0.96, warp: 0.10 },
        showGrass: false,
        heroRockId: 'r2-monument-spire-tower',
        terrainParams: {
            relief: 120,
            roughness: 0.42,
            rockHardness: 0.62,
            strataStrength: 0.90,
            strataFreq: 12.0,
            windAzimuth: 28,
            windSpeed: 0.42,
            dryAeolianMode: 0.50
        },
        erosionPhases: [
            { mode: 'hydraulic', label: 'Talus Wash',    steps: 45, params: { rainIntensity: 0.52, erosionStrength: 0.48, evaporation: 0.52 } },
            { mode: 'thermal',   label: 'Debris Cones',  steps: 26 },
            { mode: 'wind',      label: 'Desert Breeze', steps: 40, params: { windSpeed: 0.44, windSandSupply: 0.30, dryAeolianMode: 0.50, windShiftMode: 0 } }
        ],
        buildFeatures(rng)
        {
            const gx = rng.signed() * 14;
            return {
                roads: [],
                splines: [
                    { mode: 'grade', width: 210, targetY: 14.0, bankSmooth: 0.62, fineSeed: 1.4, points: [[gx, 320], [gx + 10, 120], [gx + 12, -80]] }
                ],
                landforms: [
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Undulating Red Desert Floor', archetype: 'hills', combine: 'add',
                        heightM: 20, detailRoughness: 0.34,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 120, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'West Monolith Talus Apron', archetype: 'stepped_butte', combine: 'add',
                        centerX: gx - 108, centerZ: -65, radiusM: 124, heightM: 46, footprintPower: 1.85, cliffSteepness: 0.72, talusApron: 0.82, strataSteps: 4, detailRoughness: 0.58,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 80, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'East Monolith Talus Apron', archetype: 'stepped_butte', combine: 'add',
                        centerX: gx + 128, centerZ: -85, radiusM: 118, heightM: 44, footprintPower: 1.85, cliffSteepness: 0.72, talusApron: 0.82, strataSteps: 4, detailRoughness: 0.58,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 80, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Distant Horizon Silhouette Butte', archetype: 'stepped_butte', combine: 'add',
                        centerX: gx - 195, centerZ: -315, radiusM: 135, heightM: 64, footprintPower: 1.9, cliffSteepness: 0.80, talusApron: 0.64, strataSteps: 5, detailRoughness: 0.62,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 90, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('multifractal', {
                        name: 'Arid Valley Floor Relief', combine: 'add', amplitude: 10, scale: 2.8, octaves: 4, warp: 0.32,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 160, edgeFloor: 0.0 }
                    })
                ],
                anchors: { west: [gx - 88, -58], east: [gx + 114, -78], gap: [gx + 14, -185] }
            };
        },
        rockSpecs: [
            { presetId: 'r2-monument-spire-tower', count: 1, anchor: 'west', offset: [0, 0], scale: [18.5, 20.5], yawDeg: [-10, 10], embed: 0.20, tint: [0.64, 0.28, 0.20], tintAmt: 0.52 },
            { presetId: 'r2-monument-mitten-butte', count: 1, anchor: 'east', offset: [0, 0], scale: [17.5, 19.5], yawDeg: [165, 190], embed: 0.20, tint: [0.64, 0.28, 0.20], tintAmt: 0.52 },
            { presetId: 'r2-monument-spire-tower', count: 1, anchor: 'gap',  offset: [0, 0], scale: [13.5, 15.5], yawDeg: [-25, 25], embed: 0.22, tint: [0.68, 0.30, 0.22], tintAmt: 0.48 },
            { presetId: 'r2-desert-boulder-scree', count: 10, role: 'talus-toe', scale: [3.4, 6.4], embed: 0.32, minRoadDist: 36, tint: [0.62, 0.28, 0.20], tintAmt: 0.48 }
        ],
        cameras: {
            hero:    { pos: [14, 28, 195],   target: [-4, 68, -72] },
            ground:  { pos: [18, 20, 138],   target: [-8, 66, -70] },
            aerial:  { pos: [305, 300, 345], target: [0, 36, -45] },
            falloff: { pos: [600, 290, 560], target: [0, 18, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      07 · Ref 7 + Ref 8 (Capitol Monolith Dome & Sheer Cliff): Towering steep multi-buttressed rose-salmon sandstone monolith dome rising
      against bright crisp blue sky, with a sheer stratified overhanging cliff wall on the right (Ref 8) & calm 2.5D rainwater desert lake!
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 7,
        id: 'capitol-monolith-dome',
        name: 'Capitol Monolith & Lake',
        subtitle: 'Ref 07/08 · Towering rose-salmon monolith dome, sheer right cliff & calm 2.5D desert lake',
        tags: ['Monolith', 'Cliff', 'Lake'],
        defaultSeed: 7523,
        defaultLighting: 'crisp',
        baseLandscape: null,
        fallbackLandform: 'batholith_dome',
        materialTheme: 9,
        strataColumnPreset: 'painted-desert',
        useStrataColumn: false,
        palette: {
            rockA:  srgb(138, 76, 60),
            rockB:  srgb(214, 138, 108),
            coarse: srgb(166, 98, 76),
            fine:   srgb(206, 146, 110)
        },
        plainAlbedo: srgb(198, 138, 104),
        baseFloorM: 16,
        initialFineM: 0.45,
        falloff: { inner: 0.58, outer: 0.95, warp: 0.11 },
        showGrass: true,
        heroRockId: 'r2-navajo-buttress-dome',
        terrainParams: {
            relief: 148,
            roughness: 0.48,
            rockHardness: 0.58,
            strataStrength: 0.88,
            strataFreq: 10.0,
            headwaterFlow: 0.78,
            lakeRetention: 0.98,
            windAzimuth: 30,
            windSpeed: 0.34
        },
        erosionPhases: [
            { mode: 'hydraulic', label: 'Dome Runoff',     steps: 70, params: { rainIntensity: 0.66, erosionStrength: 0.58, headwaterFlow: 0.82, lakeRetention: 0.98, evaporation: 0.14 } },
            { mode: 'thermal',   label: 'Buttress Scree',  steps: 18 },
            { mode: 'water',     label: '2.5D Basin Lake', steps: 40, params: { headwaterFlow: 0.88, lakeRetention: 0.99, evaporation: 0.02, rainIntensity: 0.06 } }
        ],
        buildFeatures(rng)
        {
            const dx = rng.signed() * 14, dz = -95 + rng.signed() * 14;
            return {
                roads: [],
                splines: [
                    { mode: 'lake', width: 175, targetY: 8.5, bankSmooth: 0.52, guideErode: 0.7, guideSpring: 0.92, springRange: [0.0, 1.0], waterSeed: 6.4, points: [[-105, 88], [-62, 108], [-18, 92]] }
                ],
                landforms: [
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Rose Sandstone Slickrock Skirt', archetype: 'hills', combine: 'add',
                        heightM: 34, detailRoughness: 0.36,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 115, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('ridged', {
                        name: 'Eroded Sandstone Ribs', combine: 'add', amplitude: 22, scale: 2.5, octaves: 5, sharpness: 0.56, warp: 0.38,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 130, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Capitol Monolith Base Massif', archetype: 'stepped_butte', combine: 'add',
                        centerX: dx, centerZ: dz, radiusM: 158, heightM: 86, footprintPower: 1.75, cliffSteepness: 0.76, talusApron: 0.56, strataSteps: 6, detailRoughness: 0.62,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'East Overhanging Rim Escarpment', archetype: 'stepped_butte', combine: 'add',
                        centerX: 225, centerZ: -18, radiusM: 148, heightM: 82, footprintPower: 1.80, cliffSteepness: 0.80, talusApron: 0.52, strataSteps: 6, detailRoughness: 0.62,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 85, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('multifractal', {
                        name: 'Slickrock Foreground Bench', combine: 'add', amplitude: 14, scale: 2.8, octaves: 4, warp: 0.34,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 150, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('terrace', {
                        name: 'Wingate Monolith Bedding', bedCount: 9, strength: 0.44, dipDeg: 3.0, strikeDeg: 16
                    })
                ],
                anchors: { dome: [dx, dz], cliff: [162, 12] }
            };
        },
        rockSpecs: [
            { presetId: 'r2-navajo-buttress-dome', count: 1, anchor: 'dome',  offset: [0, 8], scale: [18.5, 20.5], yawDeg: [-14, 14], embed: 0.28, tint: [0.84, 0.52, 0.40], tintAmt: 0.46 },
            { presetId: 'r2-red-canyon-wall',      count: 1, anchor: 'cliff', offset: [0, 0], scale: [16.5, 18.5], yawDeg: [-95, -80], embed: 0.24, tint: [0.76, 0.44, 0.30], tintAmt: 0.46 },
            { presetId: 'r2-desert-boulder-scree', count: 8, role: 'talus-toe', scale: [3.2, 5.8], embed: 0.32, tint: [0.80, 0.48, 0.36], tintAmt: 0.44 }
        ],
        cameras: {
            hero:    { pos: [12, 34, 212],   target: [0, 74, -85] },
            ground:  { pos: [8, 22, 148],    target: [0, 72, -85] },
            aerial:  { pos: [305, 300, 345], target: [0, 38, -20] },
            falloff: { pos: [600, 290, 560], target: [0, 18, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      08 · Ref 10 (Twin Razor Flatiron Fins): Opposite-tilted dark-crimson razor monolith fins erupting from a vivid rust-coral red flat
      desert basin with angular dark scree boulders & a sweeping pale misty mountain range across the distant back horizon!
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 8,
        id: 'twin-razor-fins',
        name: 'Twin Razor Flatiron Fins',
        subtitle: 'Ref 10 · Opposite-tilted jagged dark fins erupting from a vivid red basin & misty range',
        tags: ['Flatirons', 'Razor Fins', 'Basin'],
        defaultSeed: 8614,
        defaultLighting: 'misty',
        baseLandscape: null,
        fallbackLandform: 'hogback_range',
        materialTheme: 0,
        strataColumnPreset: 'painted-desert',
        useStrataColumn: false,
        palette: {
            rockA:  srgb(126, 62, 54),
            rockB:  srgb(162, 168, 174), // Pale misty grey distant ridge summits (exact Ref 10!)
            coarse: srgb(108, 86, 84),
            fine:   srgb(208, 76, 54)    // Vivid rust-coral red flat basin floor!
        },
        plainAlbedo: srgb(198, 78, 56),
        baseFloorM: 12,
        initialFineM: 1.65,
        falloff: { inner: 0.62, outer: 0.96, warp: 0.12 },
        showGrass: false,
        heroRockId: 'r2-razor-dike-fins',
        terrainParams: {
            relief: 145,
            roughness: 0.50,
            rockHardness: 0.68,
            strataStrength: 0.62,
            strataFreq: 6.5,
            strataDip: 22.0,
            windAzimuth: 48,
            windSpeed: 0.42,
            dryAeolianMode: 0.45
        },
        erosionPhases: [
            { mode: 'hydraulic', label: 'Distant Range',  steps: 60, params: { rainIntensity: 0.64, erosionStrength: 0.58, evaporation: 0.48 } },
            { mode: 'thermal',   label: 'Angular Scree',  steps: 22 },
            { mode: 'wind',      label: 'Red Basin Wind', steps: 42, params: { windSpeed: 0.46, windSandSupply: 0.30, dryAeolianMode: 0.45, windShiftMode: 0 } }
        ],
        buildFeatures(rng)
        {
            const fx = rng.signed() * 14, fz = -24 + rng.signed() * 12;
            return {
                roads: [],
                splines: [
                    { mode: 'grade', width: 340, targetY: 12.0, bankSmooth: 0.56, fineSeed: 2.2, points: [[-180, 110], [0, 80], [180, 110]] }
                ],
                landforms: [
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Distant North-West Misty Peak', archetype: 'knife_arete', combine: 'add',
                        centerX: -235, centerZ: -255, radiusM: 145, lengthM: 280, heightM: 128, azimuthDeg: 26, detailRoughness: 0.52,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Distant North Misty Massif', archetype: 'hogback_range', combine: 'add',
                        centerX: 0, centerZ: -315, radiusM: 155, lengthM: 360, heightM: 138, azimuthDeg: 4, detailRoughness: 0.54,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Distant North-East Misty Peak', archetype: 'knife_arete', combine: 'add',
                        centerX: 245, centerZ: -245, radiusM: 145, lengthM: 280, heightM: 126, azimuthDeg: -24, detailRoughness: 0.52,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('multifractal', {
                        name: 'Red Desert Basin Floor', combine: 'add', amplitude: 9, scale: 3.2, octaves: 4, warp: 0.34,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 160, edgeFloor: 0.0 }
                    })
                ],
                anchors: { fins: [fx, fz] }
            };
        },
        rockSpecs: [
            { presetId: 'r2-razor-dike-fins',      count: 1, anchor: 'fins', offset: [0, 0], scale: [18.0, 20.5], yawDeg: [-8, 8], embed: 0.24, tint: [0.48, 0.26, 0.22], tintAmt: 0.56 },
            { presetId: 'r2-desert-boulder-scree', count: 8, role: 'erosion-ridge', scale: [3.2, 6.2], embed: 0.34, minAnchorDist: 55, tint: [0.46, 0.40, 0.40], tintAmt: 0.58 }
        ],
        cameras: {
            hero:    { pos: [6, 32, 185],    target: [0, 56, -32] },
            ground:  { pos: [4, 22, 138],    target: [2, 58, -32] },
            aerial:  { pos: [305, 300, 345], target: [0, 32, -45] },
            falloff: { pos: [600, 290, 560], target: [0, 18, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      09 · Ref 9 (Bryce Wall Street & Hoodoos): Looking straight through a narrow deep shadowed burnt-orange vertical canyon slot along a
      clean winding compacted sandy dirt trail toward glowing sunlit cream-white & coral hoodoo spires in the open amphitheater ahead!
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 9,
        id: 'bryce-wall-street-hoodoos',
        name: 'Bryce Slot & Hoodoos',
        subtitle: 'Ref 09 · Narrow shadowed canyon corridor & dirt trail framing sunlit cream hoodoo spires',
        tags: ['Hoodoos', 'Slot Canyon', 'Trail'],
        defaultSeed: 9731,
        defaultLighting: 'crisp',
        baseLandscape: null,
        fallbackLandform: 'badlands',
        materialTheme: 0,
        strataColumnPreset: 'painted-desert',
        useStrataColumn: false,
        palette: {
            rockA:  srgb(118, 52, 30),
            rockB:  srgb(198, 106, 58),
            coarse: srgb(154, 78, 46),
            fine:   srgb(218, 168, 124)
        },
        plainAlbedo: srgb(178, 104, 62),
        baseFloorM: 10,
        initialFineM: 0.35,
        falloff: { inner: 0.58, outer: 0.95, warp: 0.11 },
        showGrass: false,
        heroRockId: 'r2-bryce-hoodoo-colonnade',
        terrainParams: {
            relief: 138,
            roughness: 0.56,
            rockHardness: 0.42,
            strataStrength: 0.94,
            strataFreq: 13.5,
            windAzimuth: 58,
            windSpeed: 0.36,
            dryAeolianMode: 0.42
        },
        erosionPhases: [
            { mode: 'hydraulic', label: 'Slot & Rills',   steps: 72, params: { rainIntensity: 0.68, erosionStrength: 0.68, evaporation: 0.46 } },
            { mode: 'thermal',   label: 'Wall Talus',     steps: 18 },
            { mode: 'wind',      label: 'Canyon Draft',   steps: 32, params: { windSpeed: 0.40, windSandSupply: 0.25, dryAeolianMode: 0.42, windShiftMode: 0 } }
        ],
        buildFeatures(rng)
        {
            const trailPts = jitterPts(rng, [[6, 265], [-10, 145], [8, 35], [-6, -75], [4, -185]], 10);
            return {
                roads: [
                    { kind: 'dirt', widthM: 11, points: trailPts }
                ],
                splines: [
                    { mode: 'canyon', width: 82, seedDepth: 112, bankSmooth: 0.24, guideErode: 1.0, fineSeed: 1.6, points: jitterPts(rng, [[4, 330], [-12, 185], [10, 45], [-6, -85]], 10) },
                    { mode: 'grade',  width: 265, targetY: 16, bankSmooth: 0.50, guideErode: 0.45, fineSeed: 1.4, points: [[-95, -185], [0, -215], [95, -185]] }
                ],
                landforms: [
                    CreateTerrainLayer('landform_primitive', {
                        name: 'Bryce Fluted Badlands Plateau', archetype: 'badlands', combine: 'add',
                        heightM: 108, fluteDepth: 0.86, strataSteps: 10, ridgeSharpness: 0.78, detailRoughness: 0.48,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 95, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('voronoi', {
                        name: 'Amphitheater Rim Buttresses', combine: 'add', variant: 0, amplitude: 32, scale: 2.8, jitter: 0.84, sharpness: 0.62, warp: 0.36,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 120, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('multifractal', {
                        name: 'Badlands Rim Relief', combine: 'add', amplitude: 22, scale: 3.2, octaves: 5, warp: 0.40,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 135, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('terrace', {
                        name: 'Claron Limestone Hoodoo Tiers', bedCount: 11, strength: 0.50, dipDeg: 2.0, strikeDeg: 12
                    })
                ],
                anchors: { bowl: [0, -175], slot: [0, 58] }
            };
        },
        rockSpecs: [
            { presetId: 'r2-red-canyon-wall',        count: 1, anchor: 'slot', offset: [-66, 0],  scale: [13.5, 15.0], yawDeg: [84, 92], embed: 0.20, tint: [0.68, 0.30, 0.16], tintAmt: 0.50 },
            { presetId: 'r2-red-canyon-wall',        count: 1, anchor: 'slot', offset: [66, -12], scale: [13.5, 15.0], yawDeg: [-92, -84], embed: 0.20, tint: [0.68, 0.30, 0.16], tintAmt: 0.50 },
            { presetId: 'r2-bryce-hoodoo-colonnade', count: 1, anchor: 'bowl', offset: [0, -12],  scale: [14.5, 16.5], yawDeg: [-12, 12], embed: 0.24, tint: [0.96, 0.88, 0.78], tintAmt: 0.45 },
            { presetId: 'r2-bryce-hoodoo-solo',      count: 1, anchor: 'bowl', offset: [-72, -38], scale: [12.0, 14.0], yawDeg: [10, 35], embed: 0.24, tint: [0.94, 0.82, 0.70], tintAmt: 0.42 },
            { presetId: 'r2-bryce-hoodoo-solo',      count: 1, anchor: 'bowl', offset: [74, -42],  scale: [11.5, 13.5], yawDeg: [-35, -10], embed: 0.24, tint: [0.94, 0.82, 0.70], tintAmt: 0.42 }
        ],
        cameras: {
            hero:    { pos: [2, 32, 168],    target: [0, 52, -165] },
            ground:  { pos: [-2, 22, 118],   target: [0, 54, -165] },
            aerial:  { pos: [295, 305, 335], target: [0, 38, -25] },
            falloff: { pos: [595, 290, 555], target: [0, 18, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      10 · Ref 11 (Sunset Crescent Dunes & Oasis): Pure sweeping golden-apricot sand dunes sculpted by spike-free real GPU dry-aeolian wind
      + 2-pass 33.9° avalanche slipfaces, cradling a serene curved emerald 2.5D oasis lagoon + lush shoreline grass (ZERO random rocks!).
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 10,
        id: 'crescent-dunes-oasis',
        name: 'Crescent Dunes & Oasis',
        subtitle: 'Ref 11 · Pure sweeping golden sunset dunes, 2.5D emerald oasis & shoreline grass',
        tags: ['Dunes', 'Oasis', 'Wind', 'Lake'],
        defaultSeed: 1024,
        defaultLighting: 'sunset',
        baseLandscape: 'desert-oasis-erg',
        fallbackLandform: 'barchan_dune',
        materialTheme: 9,
        strataColumnPreset: 'painted-desert',
        useStrataColumn: false,
        palette: null, // Uses the exact stock desert-oasis-erg golden-apricot & emerald palette!
        plainAlbedo: [0.54, 0.34, 0.16],
        falloff: { inner: 0.58, outer: 0.96, warp: 0.12 },
        showGrass: true,
        hasOasisFoliage: true,
        keepOasisWater: true,
        vastDuneHorizon: true,
        heroRockId: 'r2-desert-boulder-scree',
        terrainParams: {
            relief: 132,
            roughness: 0.44,
            windAzimuth: 30,
            windSpeed: 0.82,
            windSandSupply: 0.88,
            dryAeolianMode: 0.96,
            windShiftMode: 0,
            oasisSpring: true,
            headwaterFlow: 0.84,
            lakeRetention: 0.99,
            evaporation: 0.14
        },
        erosionPhases: [
            { mode: 'wind',  label: 'Aeolian Saltation', steps: 110, params: { windSpeed: 0.82, windSandSupply: 0.88, dryAeolianMode: 0.96, windShiftMode: 0, oasisSpring: true, lakeRetention: 0.99 } },
            { mode: 'water', label: 'Artesian Oasis',    steps: 36,  params: { oasisSpring: true, headwaterFlow: 0.90, lakeRetention: 0.99, evaporation: 0.02, rainIntensity: 0.04 } }
        ],
        buildFeatures()
        {
            return {
                roads: [],
                splines: [],
                landforms: [],
                anchors: {}
            };
        },
        // Pure sweeping dunes & emerald oasis — ZERO intrusive rock formations!
        rockSpecs: [],
        cameras: {
            hero:    { pos: [-18, 92, 295],  target: [4, 28, -35] },
            ground:  { pos: [-38, 38, 178],  target: [8, 22, -30] },
            aerial:  { pos: [305, 295, 345], target: [0, 26, 0] },
            falloff: { pos: [600, 290, 560], target: [0, 16, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      11 · S-Bend Cathedral Canyon (Zion / Big Bend + Stepped River Gorge Refs):
      100% UNIFIED TERRAIN + EMBEDDED ROCK FORMATION 2.0 SIMULATION — ZERO scattered rocks, ZERO grass/vegetation!
      Every monumental cliff, the towering left cathedral monolith fin, the right Angels Landing knife-ridge prow, the sweeping curved north
      amphitheater rim wall, the west flank escarpment, the sunlit pale-buff foreground overlook ledge, and the flat stepped riverside
      sandstone slabs are authored as genuine Rock Formation 2.0 Pure-SDF assemblies (`r2-zion-*`), sphere-traced & smooth-unioned directly
      into `bedrock` BEFORE uploading to GpuErosionEngine5079, so hydraulic erosion, thermal talus aprons, 2.5D emerald-teal S-bend river
      flow, and wind erosion simulate the terrain and Rock 2.0 cliffs together as ONE single geological world!
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 11,
        id: 's-bend-cathedral-canyon',
        name: 'S-Bend Cathedral Canyon',
        subtitle: 'Ref 12 · S-curve canyon with Rock 2.0 cliffs embedded & simulated as one (no vegetation)',
        tags: ['Unified Rock 2.0', 'S-Bend', 'River', 'No Veg'],
        defaultSeed: 11042,
        defaultLighting: 'crisp',
        baseLandscape: null,
        fallbackLandform: 'canyons',
        materialTheme: 9, // Crystal emerald-teal canyon river water; `noFoliage: true` suppresses all green shoreline foliage/moss!
        noFoliage: true,
        strataColumnPreset: 'zion-cathedral',
        useStrataColumn: true,
        strataColumnBaseM: 8,
        strataColumnColorStrength: 0.24,
        defaultShowWindStreamlines: false,
        defaultShowWindChips: false,
        palette: {
            rockA:  srgb(88, 52, 36),   // Deep burnt-umber/sienna shadowed Navajo sandstone & recessed shale
            rockB:  srgb(206, 150, 106), // Warm sunlit golden-ochre tan stratified cliff ledges
            coarse: srgb(138, 92, 64),  // Warm dusty russet-tan talus & scree aprons wrapping monolith bases
            fine:   srgb(218, 188, 150) // Pale warm buff-beige sandy alluvial point-bars & sunlit overlook caprock
        },
        plainAlbedo: srgb(150, 104, 72),
        baseFloorM: 18,
        initialFineM: 0.22,
        wideSplines: true,
        falloff: { inner: 0.64, outer: 0.96, warp: 0.12 },
        showGrass: false, // Explicitly NO grass or vegetation!
        heroRockId: 'r2-zion-cathedral-monolith',
        terrainParams: {
            relief: 185,
            roughness: 0.58,
            rockHardness: 0.50,
            strataStrength: 0.72,
            strataFreq: 12.0,
            strataDip: 5.5,
            strataStrike: 28.0,
            faultWeakness: 0.56,
            erosionStrength: 0.78,
            rainIntensity: 0.88,
            sedimentCapacity: 0.88,
            depositionRate: 0.48,
            evaporation: 0.22,
            particleInertia: 0.42,
            talusAngle: 0.64,
            rockfallRate: 0.62,
            pipeFlowBlend: 0.58,
            headwaterFlow: 0.55,
            lakeRetention: 0.46,
            windAzimuth: 28,
            windSpeed: 0.74,
            windErosionRate: 1.25,
            windAbrasion: 1.20,
            windStreamlining: 0.86,
            windFluting: 0.72,
            windCurtainHeight: 0.58,
            windSandSupply: 0.78,
            windTurbulence: 0.58,
            windDeposition: 0.48,
            windDeflation: 0.62,
            windShiftMode: 1,
            windShiftRange: 42,
            dryAeolianMode: 0.48
        },
        erosionPhases: [
            { mode: 'hydraulic', label: 'Unified Rock+Terrain Hydraulic',  steps: 110, params: { rainIntensity: 0.88, erosionStrength: 0.78, sedimentCapacity: 0.88, depositionRate: 0.48, headwaterFlow: 0.58, lakeRetention: 0.44, evaporation: 0.22, simRockfallPlaying: true, rockfallRate: 0.48 } },
            { mode: 'thermal',   label: 'Cliff Talus Aprons',              steps: 28 },
            { mode: 'wind',      label: 'Differential Wind Wall Abrasion', steps: 72, params: { windSpeed: 0.78, windErosionRate: 1.25, windAbrasion: 1.20, windSandSupply: 0.82, windCurtainHeight: 0.60, windStreamlining: 0.88, windFluting: 0.74, windTurbulence: 0.58, dryAeolianMode: 0.56, windShiftMode: 1, windShiftRange: 42 } },
            { mode: 'water',     label: '2.5D S-Bend River',               steps: 28, params: { headwaterFlow: 0.66, lakeRetention: 0.86, evaporation: 0.12, rainIntensity: 0.04 } }
        ],
        buildFeatures(rng)
        {
            // S-shaped / horseshoe meandering canyon river entering through the open NW canyon gorge (top-left),
            // wrapping around the left cathedral monolith, sweeping across the wide pale sandy foreground point-bar,
            // wrapping tightly around the north prow of the right Angels Landing fin, and exiting cleanly off the right!
            const riverPts = [
                [-295, -245],
                [-238, -148],
                [-210,  -24],
                [-170,   92],
                [ -76,  144],
                [  22,   90],
                [  52,  -24],
                [  96, -112],
                [ 178, -120],
                [ 258,  -56],
                [ 326,   20],
                [ 386,   76],
                [ 455,   84]
            ];
            // Wide unobstructed warm pale-beige sandy inner alluvial point-bars hugging the inside curves of the S-bend
            const barCenterPts = [[-136, 78], [-58, 110], [16, 56], [30, -18]];
            const barWestPts   = [[-202, -88], [-180, 14], [-146, 84]];
            const barEastPts   = [[202, -74], [252, -10], [282, 56]];
            const valleyPts = [
                [-295, -245],
                [-208,  -75],
                [-145,   88],
                [ -28,  118],
                [  52,   -8],
                [ 132, -122],
                [ 248,  -62],
                [ 328,   78]
            ];
            return {
                roads: [],
                splines: [
                    // Stage 'pre': establish the sweeping broad valley floor & NW entrance gorge before embedding Rock 2.0 walls
                    { stage: 'pre', mode: 'grade', width: 162, targetY: 18.5, targetYEnd: 15.0, bankSmooth: 0.62, points: valleyPts },
                    { stage: 'pre', mode: 'grade', width: 165, targetY: 20.0, bankSmooth: 0.66, points: [[-185, -205], [-25, -200], [145, -172]] },
                    // Stage 'main': wide sweeping pale sandy alluvial point-bars inside the S-bend curves
                    { stage: 'main', mode: 'grade', width: 96, targetY: 16.4, targetYEnd: 15.2, bankSmooth: 0.58, fineSeed: 3.4, points: barCenterPts },
                    { stage: 'main', mode: 'grade', width: 54, targetY: 17.2, targetYEnd: 16.4, bankSmooth: 0.52, fineSeed: 2.2, points: barWestPts },
                    { stage: 'main', mode: 'grade', width: 68, targetY: 15.0, targetYEnd: 14.0, bankSmooth: 0.56, fineSeed: 2.6, points: barEastPts },
                    // Stage 'main': crisp gently-sloping slender S-bend emerald-teal canyon river guided by uErosionGuideTex
                    { stage: 'main', mode: 'river', width: 34, targetY: 14.4, targetYEnd: 9.6, bankSmooth: 0.34, warpAmp: 0.22, guideErode: 1.0, guideSpring: 0.90, springRange: [0.0, 0.90], waterSeed: 4.2, fineSeed: 0.9, points: riverPts }
                ],
                landforms: [
                    CreateTerrainLayer('multifractal', {
                        name: 'Alluvial Canyon Floor Undulation', combine: 'add', amplitude: 14, scale: 2.6, octaves: 5, warp: 0.36,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 120, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('ridged', {
                        name: 'Subtle Bedrock Strike Ribs', combine: 'add', amplitude: 10, scale: 3.4, octaves: 4, sharpness: 0.52, warp: 0.32,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 130, edgeFloor: 0.0 }
                    })
                ],
                // Genuine Rock Formation 2.0 assemblies embedded directly into bedrock & simulated WITH the terrain as ONE!
                embeddedRock2: [
                    // 1. Sweeping 3-tier curved amphitheater canyon rim wall enclosing the far north & east (open NW river gorge!)
                    {
                        presetId: 'r2-zion-canyon-rim-wall',
                        stage: 'main',
                        x: 0, z: -12, baseY: 16, yawDeg: 0,
                        scaleX: 22.8, scaleY: 14.8, scaleZ: 22.8,
                        centerMode: 'origin',
                        weatheringMode: 'plain',
                        filletM: 14, skirtM: 46, skirtH: 34, coarseToeSeed: 0.95,
                        relaxPasses: 1, maxSlopeTan: 3.4,
                        seedOffset: 101
                    },
                    // 2. Towering free-standing Zion Cathedral Monolith Fin seated cleanly inside the LEFT S-bend loop (Image 2 left hero!)
                    {
                        presetId: 'r2-zion-cathedral-monolith',
                        stage: 'main',
                        x: -96, z: -66, baseY: 14, yawDeg: -10,
                        scaleX: 19.0, scaleY: 17.5, scaleZ: 18.2,
                        weatheringMode: 'plain',
                        filletM: 12, skirtM: 42, skirtH: 30, coarseToeSeed: 0.95,
                        relaxPasses: 1, maxSlopeTan: 3.6,
                        seedOffset: 202
                    },
                    // 3. Dramatic serrated Angels Landing Knife-Ridge Prow Fin inside the RIGHT S-bend loop (Image 2 right hero!)
                    {
                        presetId: 'r2-zion-angels-fin',
                        stage: 'main',
                        x: 148, z: 92, baseY: 13, yawDeg: 14,
                        scaleX: 15.8, scaleY: 16.6, scaleZ: 15.8,
                        weatheringMode: 'plain',
                        filletM: 12, skirtM: 40, skirtH: 28, coarseToeSeed: 0.95,
                        relaxPasses: 1, maxSlopeTan: 3.6,
                        seedOffset: 303
                    },
                    // 4. Sunlit stepped west flank canyon wall closing the far-left edge (stops south of the NW river entrance gorge!)
                    {
                        presetId: 'r2-zion-west-flank-wall',
                        stage: 'main',
                        x: -312, z: 12, baseY: 15, yawDeg: -10,
                        scaleX: 20.0, scaleY: 16.2, scaleZ: 27.5,
                        weatheringMode: 'plain',
                        filletM: 14, skirtM: 42, skirtH: 28, coarseToeSeed: 0.85,
                        relaxPasses: 1, maxSlopeTan: 3.6,
                        seedOffset: 404
                    },
                    // 5. Elevated sunlit pale-buff flat-topped sandstone overlook ledge anchoring the bottom-left foreground (Image 2!)
                    {
                        presetId: 'r2-zion-overlook-ledge',
                        stage: 'main',
                        x: -120, z: 260, baseY: 14, yawDeg: 26,
                        scaleX: 25.0, scaleY: 20.2, scaleZ: 20.0,
                        weatheringMode: 'plain',
                        filletM: 10, skirtM: 28, skirtH: 18, coarseToeSeed: 0.55,
                        topFineSeed: 1.65, topFineMinY: 92, topFineMinNy: 0.86,
                        relaxPasses: 1, maxSlopeTan: 3.8,
                        seedOffset: 505
                    },
                    // 6. Smaller jagged foreground caprock shoulder at far bottom-right edge (frames Image 2 bottom-right!)
                    {
                        presetId: 'r2-zion-overlook-ledge',
                        stage: 'main',
                        x: 242, z: 292, baseY: 14, yawDeg: -38,
                        scaleX: 16.0, scaleY: 14.5, scaleZ: 14.0,
                        weatheringMode: 'plain',
                        filletM: 10, skirtM: 24, skirtH: 16, coarseToeSeed: 0.55,
                        topFineSeed: 0.90, topFineMinY: 74, topFineMinNy: 0.86,
                        relaxPasses: 1, maxSlopeTan: 3.8,
                        seedOffset: 606
                    },
                    // 7–10. Sleek low flat stepped riverside sandstone slab ledges jutting right into the emerald waterline (Image 1!)
                    //       Leaves the broad sweeping pale sandy inner point-bar 100% open & unobstructed in hero overview!
                    {
                        presetId: 'r2-zion-stepped-ledges',
                        stage: 'river-ledge',
                        x: 8, z: 10, baseY: 12.6, yawDeg: -10,
                        scaleX: 8.6, scaleY: 4.2, scaleZ: 9.8,
                        weatheringMode: 'plain',
                        filletM: 3.2, skirtM: 5, skirtH: 1.8, coarseToeSeed: 0.42,
                        topFineSeed: 0.55, topFineMinY: 14, topFineMinNy: 0.92,
                        seedOffset: 707
                    },
                    {
                        presetId: 'r2-zion-stepped-ledges',
                        stage: 'river-ledge',
                        x: 74, z: -2, baseY: 12.2, yawDeg: 162,
                        scaleX: 8.8, scaleY: 4.4, scaleZ: 10.0,
                        weatheringMode: 'plain',
                        filletM: 3.2, skirtM: 5, skirtH: 1.8, coarseToeSeed: 0.42,
                        topFineSeed: 0.50, topFineMinY: 14, topFineMinNy: 0.92,
                        seedOffset: 808
                    },
                    {
                        presetId: 'r2-zion-stepped-ledges',
                        stage: 'river-ledge',
                        x: 36, z: -64, baseY: 11.8, yawDeg: -22,
                        scaleX: 8.4, scaleY: 3.8, scaleZ: 9.4,
                        weatheringMode: 'plain',
                        filletM: 3.2, skirtM: 5, skirtH: 1.8, coarseToeSeed: 0.42,
                        topFineSeed: 0.45, topFineMinY: 14, topFineMinNy: 0.92,
                        seedOffset: 909
                    },
                    {
                        presetId: 'r2-zion-stepped-ledges',
                        stage: 'river-ledge',
                        x: -182, z: 16, baseY: 12.8, yawDeg: 168,
                        scaleX: 8.4, scaleY: 3.6, scaleZ: 9.4,
                        weatheringMode: 'plain',
                        filletM: 3.2, skirtM: 5, skirtH: 1.8, coarseToeSeed: 0.42,
                        seedOffset: 1010
                    }
                ],
                anchors: {
                    monolith: [-96, -66],
                    fin: [148, 92]
                }
            };
        },
        // ZERO scattered or separate un-simulated rock meshes — every cliff & monolith is embedded above & simulated as ONE!
        rockSpecs: [],
        cameras: {
            // Hero = Image 2: elevated Zion / Big Bend overlook framing the pale buff bottom-left ledge looking down the S-bend!
            hero:    { pos: [-68, 226, 356], target: [20, 56, -62] },
            // Ground = Image 1: low riverside bank looking straight down the emerald river framed by stepped sandstone slabs & canyon walls!
            ground:  { pos: [32, 24, 68],    target: [68, 48, -108] },
            aerial:  { pos: [330, 345, 365], target: [0, 48, -20] },
            falloff: { pos: [625, 315, 585], target: [0, 24, 0] }
        }
    },
    {
        index: 12,
        id: 'overhanging-water-gorge',
        name: 'Overhanging Gorge & Arch Pass (1 SDF)',
        subtitle: 'Single unified stacked-rock 3D SDF gorge — cliffs, overhangs, 7 arches, skylights & river boulders in 1 GPU SDF (zero facets)',
        tags: ['1 Unified SDF', 'Stacked Rocks', 'Arches', 'Fast Iterate'],
        defaultSeed: 4042,
        defaultLighting: 'crisp',
        baseLandscape: null,
        fallbackLandform: 'canyons',
        materialTheme: 9, // Crystal emerald-teal turquoise canyon water matching #11 (noFoliage suppresses green shore moss)
        noFoliage: true,
        defaultReliefPreset: 'havasu-gorge',
        overhangBoost: 0.0, // Overhangs live directly in the true 3D unified stacked-rock SDF (no 2.5D heightfield stretching!)
        strataColumnPreset: 'zion-cathedral',
        useStrataColumn: true,
        strataColumnBaseM: 8,
        strataColumnColorStrength: 0.24,
        defaultShowWindStreamlines: false,
        defaultShowWindChips: false,
        // Single unified GPU-raymarched 3D SDF (replaces separate rock/arch meshes & spiky heightfield embeds!)
        unifiedSdfPresetId: 'r2-gorge-unified-sdf',
        unifiedSdfScale: GORGE_UNIFIED_SCALE,
        unifiedSdfOffset: [0, 0, 0],
        palette: {
            rockA:  srgb(78, 38, 24),    // Deep shaded sienna-umber Navajo sandstone crevices
            rockB:  srgb(198, 126, 78),  // Rich sunlit burnt-terracotta stratified stacked-rock cliffs
            coarse: srgb(134, 82, 54),   // Dusty russet sandstone talus along the gorge floor
            fine:   srgb(214, 178, 136)  // Warm ochre desert sand glowing beneath shallow turquoise water
        },
        plainAlbedo: srgb(148, 100, 68),
        baseFloorM: 16, // Low uneven open undulating desert floor — NO giant flat plateau landmass!
        initialFineM: 0.28,
        floorRoughness: { riverAmp: 1.8, bankAmp: 3.6, scale: 0.048, terraceM: 1.8 },
        wideSplines: true,
        falloff: { inner: 0.68, outer: 0.96, warp: 0.10 },
        showGrass: false,
        heroRockId: 'r2-gorge-unified-sdf',
        terrainParams: {
            relief: 68,
            roughness: 0.42,
            rockHardness: 0.50,
            strataStrength: 0.92,
            strataFreq: 9.8,
            strataDip: 3.5,
            strataStrike: 18.0,
            faultWeakness: 0.46,
            erosionStrength: 0.68,
            rainIntensity: 0.72,
            sedimentCapacity: 0.86,
            depositionRate: 0.48,
            evaporation: 0.12,
            particleInertia: 0.44,
            talusAngle: 0.68,
            rockfallRate: 0.28,
            pipeFlowBlend: 0.66,
            headwaterFlow: 0.78,
            lakeRetention: 0.84,
            windAzimuth: 28,
            windSpeed: 0.70,
            windErosionRate: 1.15,
            windAbrasion: 1.18,
            windStreamlining: 0.80,
            windFluting: 0.72,
            windCurtainHeight: 0.56,
            windSandSupply: 0.72,
            windTurbulence: 0.54,
            windDeposition: 0.44,
            windDeflation: 0.54,
            windShiftMode: 1,
            windShiftRange: 34,
            dryAeolianMode: 0.36
        },
        // Fast lean floor+river settling (92 steps) so standalone #12 opens & iterates in ~1 second!
        erosionPhases: [
            { mode: 'hydraulic', label: 'Riverbed & Waterfall Shaping', steps: 34, params: { rainIntensity: 0.55, erosionStrength: 0.58, sedimentCapacity: 0.82, depositionRate: 0.48, headwaterFlow: 0.78, lakeRetention: 0.82, evaporation: 0.10, simRockfallPlaying: false } },
            { mode: 'thermal',   label: 'Bank Gravel Settling',         steps: 10 },
            { mode: 'wind',      label: 'Desert Sand Ripples',          steps: 18, params: { windSpeed: 0.70, windErosionRate: 0.82, windAbrasion: 0.88, dryAeolianMode: 0.40 } },
            { mode: 'water',     label: 'Turquoise Gorge & Pool Fill',  steps: 30, params: { headwaterFlow: 0.86, lakeRetention: 0.90, evaporation: 0.06, rainIntensity: 0.01 } }
        ],
        buildFeatures(rng)
        {
            // Sample the EXACT winding river centerline used by `r2-gorge-unified-sdf` (1 unit = 20 m)
            // so the GPU turquoise river, waterfall drop, plunge pool & hidden embankments align 1:1 with the 3D SDF!
            const S = GORGE_UNIFIED_SCALE;
            const cPt = (xW) => [xW, sampleGorgeCenterlineLocal(xW / S).z * S];
            const bPt = (xW, side, latW) =>
            {
                const c = sampleGorgeCenterlineLocal(xW / S);
                return [xW + c.nx * side * latW, c.z * S + c.nz * side * latW];
            };

            const upperPts = [[-475, 84], cPt(-360), cPt(-260), cPt(-170), cPt(-90), cPt(-20), cPt(12)];
            const dropPts  = [cPt(0), cPt(20), cPt(40), cPt(68)];
            const poolPts  = [cPt(52), cPt(110), cPt(175), cPt(240)];
            const covePts  = [cPt(225), cPt(290), cPt(360), [450, 56]];
            const corridor = [[-475, 84], cPt(-360), cPt(-240), cPt(-120), cPt(0), cPt(120), cPt(240), cPt(360), [450, 56]];
            const bankXs   = [-320, -240, -160, -80, 0, 80, 160, 240, 300];
            const northBank = bankXs.map((x) => bPt(x, -1, 86));
            const southBank = bankXs.map((x) => bPt(x,  1, 86));

            return {
                roads: [],
                splines: [
                    // Stage 'pre': subtle low embankments tucked completely INSIDE the 3D SDF cliff footprints (keeps water channeled!)
                    { stage: 'pre',  mode: 'grade', width: 96,  targetY: 26.0, targetYEnd: 25.0, bankSmooth: 0.45, warpAmp: 0.14, noEdgeFade: true, points: northBank },
                    { stage: 'pre',  mode: 'grade', width: 96,  targetY: 26.0, targetYEnd: 25.0, bankSmooth: 0.45, warpAmp: 0.14, noEdgeFade: true, points: southBank },
                    // Gentle graded floor trough along the open river corridor
                    { stage: 'pre',  mode: 'grade', width: 82,  targetY: 14.5, targetYEnd: 9.0,  bankSmooth: 0.42, warpAmp: 0.22, noEdgeFade: true, points: corridor },
                    // Stage 'main': upper sweeping turquoise river channel (9.4 -> 8.2 m, links #11 West exit if ever placed in 2x1)
                    { stage: 'main', mode: 'river', width: 28,  targetY: 9.4,  targetYEnd: 8.2,  bankSmooth: 0.24, warpAmp: 0.26, guideErode: 1.0, guideSpring: 0.96, springRange: [0.0, 0.95], waterSeed: 5.0, fineSeed: 1.2, noEdgeFade: true, points: upperPts },
                    // Crisp waterfall drop (8.2 -> 3.0 m) right underneath Arch 4 (Waterfall Natural Bridge, x ~ +28 m)!
                    { stage: 'main', mode: 'river', width: 34,  targetY: 8.2,  targetYEnd: 3.0,  bankSmooth: 0.22, warpAmp: 0.20, guideErode: 1.0, guideSpring: 0.92, springRange: [0.0, 0.50], waterSeed: 6.4, fineSeed: 1.5, noEdgeFade: true, points: dropPts },
                    // Glowing turquoise plunge pool framed by the high bridge & double sea-arch (refs 2 & 5!)
                    { stage: 'main', mode: 'lake',  width: 62,  targetY: 2.9,  targetYEnd: 2.0,  bankSmooth: 0.28, warpAmp: 0.22, guideErode: 0.95, waterSeed: 7.4, fineSeed: 1.9, noEdgeFade: true, points: poolPts },
                    // Open East skylight grotto exit & gentle drain sink
                    { stage: 'main', mode: 'river', width: 46,  targetY: 1.9,  targetYEnd: 0.8,  bankSmooth: 0.26, warpAmp: 0.20, guideErode: 1.0, guideSink: true, waterSeed: 6.2, fineSeed: 1.5, noEdgeFade: true, points: covePts }
                ],
                landforms: [
                    // Gentle uneven open undulating desert bedrock surrounding the gorge (NO giant plateau!)
                    CreateTerrainLayer('multifractal', {
                        name: 'Uneven Desert Floor Undulation', combine: 'add', amplitude: 12, scale: 3.2, octaves: 5, warp: 0.38,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 110, edgeFloor: 0.0 }
                    }),
                    CreateTerrainLayer('ridged', {
                        name: 'Low Sandstone Strike Ripples', combine: 'add', amplitude: 7, scale: 4.5, octaves: 4, sharpness: 0.52, warp: 0.32,
                        seed: rng.int(100, 9999), falloff: { mode: 'soft', distance: 120, edgeFloor: 0.0 }
                    })
                ],
                // ZERO spiky heightfield rock embeds — all stacked cliffs, brows, arches & boulders are in the 1 unified 3D SDF!
                embeddedRock2: [],
                // Low submerged riverbed mounds under each SDF river boulder so GPU shallow water naturally deflects around them
                waterDeflectors: GORGE_UNIFIED_RIVER_BOULDERS,
                anchors: {
                    waterfall: cPt(28),
                    pool: cPt(120),
                    seaArch: cPt(204),
                    grotto: cPt(242)
                }
            };
        },
        // ZERO separate placed rock/arch meshes — 100% ONE single unified GPU-raymarched 3D SDF (`unifiedSdfPresetId`)!
        rockSpecs: [],
        cameras: {
            // Hero: crisp 3/4 view showcasing the unified stacked-rock gorge, West Gateway Arch, open sky ribbon & desert floor!
            hero:    { pos: [-445, 228, 365], target: [0, 46, 0] },
            // Ground: low turquoise river view at the West entrance gazing up through the stacked-rock arches & open sky!
            ground:  { pos: [-290, 22, 60],   target: [-20, 44, -22] },
            // Cave: inside the plunge pool gazing right through the double sea-arch & under the high natural bridge!
            cave:    { pos: [46, 18, -14],    target: [240, 42, 36] },
            aerial:  { pos: [-45, 515, 425],  target: [0, 42, 0] },
            falloff: { pos: [-560, 295, 500], target: [0, 24, 0] }
        }
    },

    /*--------------------------------------------------------------------------------------------------------------------------------------
      13 · Vast Sand Dunes & Multi-Oasis Erg: 2.2×2.2 km playable/erodible desert framed by a 30×30 km endless 3D sweeping mega-dune
      horizon, monumental smooth-sweeping 34° slipface sand dunes (zero fake procedural sand ripples), 12 global desert sand palettes +
      arbitrary custom hex picker, and 0, 1, or many (up to 6) geologically authentic oases (braided wadi, interdune lagoon chain,
      meandering wadi ribbon, artesian crescent & islet, terraced guelta pools, or mixed/assorted) with instanced 3D date palms,
      dense shoreline reeds, and palette-matched sandstone boulders.
    --------------------------------------------------------------------------------------------------------------------------------------*/
    {
        index: 13,
        id: 'sand-dunes-oasis',
        name: 'Sand Dunes & Oasis',
        subtitle: 'Vast 2.2 km erg + endless 30 km mega-dunes · 12+ sand palettes · 0–6 oases & 3D palms',
        tags: ['Vast Dunes', 'Oasis', 'Palettes', 'Palms', 'Multi-Oasis'],
        defaultSeed: 13042,
        defaultLighting: 'oasis',
        worldSpanM: 2200,
        vastDuneHorizon: true,
        baseLandscape: null,
        fallbackLandform: 'barchan_dune',
        materialTheme: 9,
        strataColumnPreset: 'painted-desert',
        useStrataColumn: false,
        palette: resolveSandPalette('sahara-gold'),
        plainAlbedo: resolveSandPalette('sahara-gold').plainAlbedo,
        defaultSandPalette: 'sahara-gold',
        defaultOasisType: 'braided-channel',
        defaultOasisCount: 1,
        defaultDuneStyle: 'transverse-erg',
        defaultOasisScale: 1.0,
        falloff: { inner: 0.78, outer: 0.99, warp: 0.06 },
        showGrass: false, // Dedicated OasisFoliageSystem provides dense shoreline reeds, date palms & boulders
        hasOasisFoliage: true,
        skipRockRelief: true, // Keep monumental dunes pure & smooth (no rocky cliff fractures or waffle)
        keepOasisWater: true, // Preserve hydrostatic oasis water table without clamping evaporation high
        baseFloorM: 14,
        initialFineM: 0.0,
        heroRockId: 'r2-desert-boulder-scree',
        terrainParams: {
            relief: 225,
            roughness: 0.34,
            windAzimuth: 164, // [-0.96, +0.28] — sharp 34° lee slipfaces face left/camera under Dune Rake cross-light
            windSpeed: 0.65,
            windSandSupply: 0.50,
            windErosionRate: 0.38,
            dryAeolianMode: 0.92,
            windShiftMode: 0,
            oasisSpring: true,
            headwaterFlow: 0.56,
            lakeRetention: 0.98,
            evaporation: 0.012,
            rainIntensity: 0.0,
            erosionStrength: 0.24,
            pipeFlowBlend: 0.72,
            rockHardness: 0.64,
            strataStrength: 0.20,
            strataFreq: 6.0
        },
        customTerrainFn: ({ res, worldSpan, seed, options, bed, coarse, fine, water, guideBytes }) =>
        {
            return generateSandDunesOasisTerrain({
                res,
                worldSpan,
                seed,
                oasisType: options?.oasisType || 'braided-channel',
                oasisCount: options?.oasisCount ?? 1,
                duneStyle: options?.duneStyle || 'transverse-erg',
                relief: options?.relief ?? 225,
                oasisScale: options?.oasisScale ?? 1.0,
                windAzimuth: options?.windAzimuth ?? 164,
                bed,
                coarse,
                fine,
                water,
                guideBytes
            });
        },
        erosionPhases: [
            // Gentle settle preserves clean smooth mega-dunes (no noisy wind ripples) & flat braided oasis channels
            { mode: 'wind',  label: 'Aeolian Settle',    steps: 10, params: { windSpeed: 0.50, windSandSupply: 0.42, windErosionRate: 0.30, dryAeolianMode: 0.92, windShiftMode: 0, oasisSpring: true, lakeRetention: 0.98, evaporation: 0.01 } },
            { mode: 'water', label: 'Oasis Water Table', steps: 16, params: { oasisSpring: true, headwaterFlow: 0.52, lakeRetention: 0.98, evaporation: 0.01, rainIntensity: 0.0 } }
        ],
        strataLayers: [
            { name: 'Aeolian Quartz Sand',     hardness: 0.26, thickness: 18, color: '#e4b062' },
            { name: 'Compacted Calcrete Base', hardness: 0.62, thickness: 24, color: '#b07642' },
            { name: 'Nubian Sandstone Bed',    hardness: 0.84, thickness: 36, color: '#6e3d20' }
        ],
        buildFeatures: () => ({
            landforms: [],
            splines: [],
            roads: [],
            anchors: {}
        }),
        buildRocks: () => [],
        cameras: {
            hero:    { pos: [65, 315, 790],      target: [-10, 26, -180] },
            ground:  { pos: [88, 52, 365],       target: [-18, 22, -160] },
            cave:    { pos: [-410, 185, 320],    target: [140, 38, -90] },
            aerial:  { pos: [0, 1260, 780],      target: [0, 20, -40] },
            falloff: { pos: [-1180, 520, 1080],  target: [0, 28, 0] }
        }
    }
];

export const DESERT_CANYON_MAP = Object.freeze(
    Object.fromEntries(DESERT_CANYON_PRESETS.map(p => [p.id, p]))
);

/**
 * Builds a genuine editable Terrain Studio v2 layer stack for any of the 10 presets
 * so `?desertPreset=<id>&seed=<seed>` opens straight into the full TerrainWorldEditor Outliner.
 */
export function buildEditableTerrainStudioStack(preset, seed, bounds)
{
    const rng = createRng(seed ^ (preset.index * 9973));
    const feats = preset.buildFeatures(rng);
    const cx = bounds.x + bounds.width * 0.5;
    const cz = bounds.z + bounds.depth * 0.5;
    const sx = bounds.width / WORLD_SPAN_M;
    const sz = bounds.depth / WORLD_SPAN_M;
    const mapPt = ([x, z]) => [Math.round(cx + x * sx), Math.round(cz + z * sz)];
    const stack = [];

    if (feats.landforms.length > 0)
    {
        for (const lf of feats.landforms)
        {
            const copy = { ...lf };
            if (Number.isFinite(copy.centerX)) copy.centerX = Math.round(cx + copy.centerX * sx);
            if (Number.isFinite(copy.centerZ)) copy.centerZ = Math.round(cz + copy.centerZ * sz);
            if (Number.isFinite(copy.radiusM)) copy.radiusM = Math.round(copy.radiusM * Math.min(sx, sz));
            if (Number.isFinite(copy.lengthM)) copy.lengthM = Math.round(copy.lengthM * Math.min(sx, sz));
            stack.push(copy);
        }
    }
    else
    {
        stack.push(CreateTerrainLayer('landform_primitive', {
            name: `${preset.name} Base`,
            archetype: preset.fallbackLandform || 'barchan_dune',
            coverageMode: 'full_terrain',
            combine: 'replace',
            heightM: preset.terrainParams.relief || 132,
            seed,
            falloff: { mode: 'soft', distance: Math.round(Math.min(bounds.width, bounds.depth) * 0.22), edgeFloor: 0.0 }
        }));
    }

    for (const sp of feats.splines)
    {
        const sMode = sp.mode === 'erg' ? 'grade' : sp.mode;
        stack.push(CreateTerrainLayer('spline', {
            name: `Spline · ${sp.mode}`,
            splineMode: sMode,
            width: Math.round(sp.width * Math.min(sx, sz)),
            amount: sp.seedDepth || 24,
            bankSmooth: sp.bankSmooth ?? 0.5,
            meander: 0.14,
            seed: rng.int(100, 9999),
            falloff: { mode: 'soft', distance: 90, edgeFloor: 0.0 },
            points: sp.points.map(mapPt)
        }));
    }
    for (const rd of feats.roads)
    {
        stack.push(CreateTerrainLayer('spline', {
            name: rd.kind === 'asphalt' ? 'Desert Access Road' : 'Natural Desert Trail',
            splineMode: 'road',
            width: Math.round(rd.widthM * 1.45 * Math.min(sx, sz)),
            amount: 4,
            bankSmooth: 0.85,
            meander: 0.02,
            seed: rng.int(100, 9999),
            falloff: { mode: 'none', distance: 60, edgeFloor: 1.0 },
            points: rd.points.map(mapPt)
        }));
    }

    stack.push(CreateTerrainLayer('stratigraphic-beds', {
        name: 'Stratigraphic Column',
        strataColumnEnabled: preset.useStrataColumn !== false,
        strataColumnPreset: preset.strataColumnPreset || 'grand-canyon',
        strataStrength: preset.terrainParams.strataStrength ?? 0.86,
        strataFreq: preset.terrainParams.strataFreq ?? 10.0,
        strataDip: preset.terrainParams.strataDip ?? 4.0
    }));
    const hasHyd = preset.erosionPhases.some(p => p.mode === 'hydraulic' || p.mode === 'water');
    const hasWind = preset.erosionPhases.some(p => p.mode === 'wind');
    const hasThm = preset.erosionPhases.some(p => p.mode === 'thermal');
    if (hasHyd)
    {
        stack.push(CreateTerrainLayer('sim-hydraulic', {
            name: 'Spline-Guided Hydraulic & 2.5D Water',
            headwaterFlow: preset.terrainParams.headwaterFlow ?? 0.72,
            lakeRetention: preset.terrainParams.lakeRetention ?? 0.68,
            enabled: true
        }));
    }
    if (hasThm)
    {
        stack.push(CreateTerrainLayer('sim-thermal-fracture', {
            name: 'Thermal Talus & Scree Aprons',
            enabled: true
        }));
    }
    if (hasWind)
    {
        stack.push(CreateTerrainLayer('sim-wind', {
            name: 'Spike-Free Aeolian Wind & Saltation',
            windAzimuth: preset.terrainParams.windAzimuth ?? 34,
            windSpeed: preset.terrainParams.windSpeed ?? 0.80,
            windSandSupply: preset.terrainParams.windSandSupply ?? 0.78,
            dryAeolianMode: preset.terrainParams.dryAeolianMode ?? 0.92,
            windShiftMode: 0,
            emitterMode: 'aeolian-wind',
            enabled: !hasHyd
        }));
    }
    return stack;
}

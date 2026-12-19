import * as THREE from 'three';
import {
  addCurledSteelPetals,
  addFractureSplinters,
  createBreakableDeckGap,
  evalDamageSDF,
  generateShipDamage,
  inRaceTunnelCore,
} from './damage';
import { MeshBatcher, v3, type Vec3 } from './geom';
import { addBarnacleCluster, addStaghornCoral, addTableCoral, addTubeSponge } from './marineLife';
import { MaterialLibrary, type MaterialKey } from './materials';
import {
  addAnchorWindlass,
  addBulkheadLadder,
  addFireMonitorTower,
  addFunnelDetail,
  addGravityDavitBoat,
  addHvacUnit,
  addInclinedStaircase,
  addLifebuoy,
  addLifeRaftCluster,
  addNavLightBox,
  addSatcomRadome,
  addStanchionRailing,
  addAutocannonTurret,
} from './modernDetails';
import { addBollard, addCowlVent, addOilDrum, addPorthole } from './props';
import { solveVerletRope } from './rigging';
import { clamp, createRng, lerp, noise2D, smoothstep } from './rng';
import { DEFAULT_DAMAGE, type DamageConfig, type EnvironmentVariant } from './types';

function addSkewedPropeller(b: MeshBatcher, bladeMat: MaterialKey, hubMat: MaterialKey, radius: number, blades = 4): void {
  b.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  b.addLathe(hubMat, [[radius * 0.14, -radius * 0.26], [radius * 0.22, -radius * 0.10], [radius * 0.20, radius * 0.16], [radius * 0.02, radius * 0.30]], 10, true, true);
  b.popMatrix();
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    b.pushTransform([0, 0, 0], [0, 0, a]);
    const poly: Array<[number, number]> = [
      [-radius * 0.08, radius * 0.16],
      [radius * 0.10, radius * 0.16],
      [radius * 0.28, radius * 0.58],
      [radius * 0.20, radius * 0.94],
      [0, radius],
      [-radius * 0.18, radius * 0.86],
      [-radius * 0.20, radius * 0.48],
    ];
    b.pushTransform([0, 0, 0], [-Math.PI * 0.5, 0.44, 0]);
    b.addExtrudedPoly(bladeMat, poly, -0.04, 0.04, true);
    b.popMatrix();
    b.popMatrix();
  }
}

function addAirfoilRudder(b: MeshBatcher, mat: MaterialKey, h: number, chord: number, thick: number): void {
  const poly: Array<[number, number]> = [];
  const segs = 10;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const hw = thick * 0.5 * Math.sin(Math.pow(t, 0.65) * Math.PI);
    poly.push([hw, (0.35 - t) * chord]);
  }
  for (let i = segs - 1; i >= 1; i--) {
    const t = i / segs;
    const hw = thick * 0.5 * Math.sin(Math.pow(t, 0.65) * Math.PI);
    poly.push([-hw, (0.35 - t) * chord]);
  }
  b.addExtrudedPoly(mat, poly, -h * 0.5, h * 0.5, true);
}

function addTornSteelShards(
  b: MeshBatcher,
  evalHull: (u: number, v: number, side: 1 | -1) => Vec3,
  cu: number,
  cv: number,
  ru: number,
  rv: number,
  side: 1 | -1,
  count: number,
  matA: MaterialKey,
  matB: MaterialKey,
  seed: number
): void {
  const rng = createRng(seed);
  for (let s = 0; s < count; s++) {
    const ang = (s / count) * Math.PI * 2 + seed * 0.2;
    const su = clamp(cu + Math.cos(ang) * ru, 0.03, 0.97);
    const sv = clamp(cv + Math.sin(ang) * rv, 0.08, 0.96);
    const p = evalHull(su, sv, side);
    const shLen = 0.45 + rng() * 0.55;
    const shW = 0.24 + rng() * 0.28;
    b.pushTransform([p.x, p.y, p.z], [ang + Math.PI, (s % 2 === 0 ? -1 : 1) * side * 0.5, 0]);
    b.addExtrudedPoly(s % 3 === 0 ? matA : matB, [[-shW * 0.5, 0], [shW * 0.5, 0], [0, shLen]], -0.035, 0.035);
    b.popMatrix();
  }
}

function addModernBioFouling(
  b: MeshBatcher,
  evalHull: (u: number, v: number, side: 1 | -1) => Vec3,
  seed: number,
  count: number
): void {
  const rng = createRng(seed);
  for (let k = 0; k < count; k++) {
    const u = lerp(0.10, 0.90, rng());
    const v = lerp(0.45, 0.95, rng());
    const side: 1 | -1 = k % 2 === 0 ? 1 : -1;
    const p = evalHull(u, v, side);
    b.pushTransform([p.x + side * 0.08, p.y, p.z], [0, rng() * Math.PI * 2, side * -1.1]);
    if (k % 3 === 0) addBarnacleCluster(b, seed + k * 31, 0.55 + rng() * 0.55, 5);
    else if (k % 3 === 1) addTableCoral(b, seed + k * 37, 0.55 + rng() * 0.5);
    else if (k % 2 === 0) addStaghornCoral(b, seed + k * 41, 0.60 + rng() * 0.55, false);
    else addTubeSponge(b, seed + k * 43, 0.55 + rng() * 0.5);
    b.popMatrix();
  }
}

/**
 * 1. Coastal Bulk Oil / Chemical Tanker (~46m) — *MT Caldera* / *MT Bosphorus*.
 * Deep oxide-maroon & charcoal hull, bulbous bow, tall aft bridge tower, 4 parallel
 * flanged cargo pipelines & manifold, horizontal cylindrical deck pressure tanks,
 * dome hatches, elevated flying catwalk with buckled breach section, & jagged hull gash!
 */
export function buildOilTanker(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  damage: DamageConfig = DEFAULT_DAMAGE
): THREE.Group {
  const b = new MeshBatcher();
  const isO = variant === 'ocean';
  const hullA: MaterialKey = isO ? 'steel_hull_teal_dark' : 'hull_tanker_maroon';
  const hullB: MaterialKey = isO ? 'steel_rust_ocean' : 'hull_tanker_black';
  const antifoul: MaterialKey = isO ? 'steel_antifoul_ocean' : 'steel_antifoul_red';
  const deckMat: MaterialKey = isO ? 'steel_deck_ocean' : 'steel_deck_dark';
  const superA: MaterialKey = isO ? 'steel_super_ocean' : 'steel_super_cream';
  const superB: MaterialKey = 'steel_super_grey';
  const rustD: MaterialKey = isO ? 'steel_rust_ocean' : 'steel_rust_deep';
  const rustM: MaterialKey = isO ? 'steel_rust_deep' : 'steel_rust_mid';
  const rustO: MaterialKey = isO ? 'steel_rust_mid' : 'steel_rust_orange';
  const bronze: MaterialKey = isO ? 'bronze_verdigris' : 'bronze_propeller';

  const LEN = 46.0;
  const MAX_HB = 5.05;

  const sheerY = (u: number): number => {
    const uc = clamp(u, 0, 1);
    const lowDeck = 4.65;
    const poop = (1 - smoothstep(0.24, 0.28, uc)) * 1.65;
    const fore = smoothstep(0.80, 0.85, uc) * 1.85;
    return lowDeck + poop + fore + Math.pow(smoothstep(0.82, 1.0, uc), 2.0) * 0.65;
  };

  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    let z = (uc - 0.5) * LEN;
    const hb =
      uc < 0.22
        ? MAX_HB * Math.pow(Math.sin((uc / 0.22) * Math.PI * 0.5), 0.52)
        : uc < 0.72
          ? MAX_HB
          : MAX_HB * Math.pow(Math.max(0, 1 - Math.pow((uc - 0.72) / 0.28, 1.75)), 0.66);
    const bilge = Math.pow(Math.sin(vc * Math.PI * 0.5), 0.36);
    const flare = smoothstep(0.72, 1.0, uc) * vc * vc * 0.24;
    const bowRake = smoothstep(0.78, 1.0, uc) * vc * 2.25;
    const bulbV = Math.exp(-Math.pow((vc - 0.18) / 0.15, 2));
    const bulbZ = Math.pow(smoothstep(0.85, 1.0, uc), 1.6) * bulbV * 2.3;
    const sternAp = smoothstep(0.16, 0.0, uc) * (1 - smoothstep(0.02, 0.46, vc)) * 4.2;
    const sternPinch = smoothstep(0.22, 0.0, uc) * (1 - smoothstep(0.12, 0.60, vc)) * 0.90;
    z += bowRake + bulbZ + sternAp;
    return {
      x: side * hb * bilge * (1 + flare) * (1 - sternPinch),
      y: lerp(0.1, sheerY(uc), Math.pow(vc, 0.92)) + smoothstep(0.18, 0.0, uc) * (1 - vc) * 1.4,
      z,
    };
  };

  // Seed-driven procedural hull damage + guaranteed clear port-to-starboard drive-through tunnel!
  const zones = generateShipDamage('oil-tanker', damage, { u: 0.54, v: 0.44, ru: 0.115, rv: 0.44, uJitter: 0.012 }, 3);
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;
  const breachDist = (u: number, v: number, side: 1 | -1): number => evalDamageSDF(u, v, side, zones) + 1.0;

  const nu = 64, nv = 16;
  for (const side of [-1, 1] as const) {
    const pts: Vec3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const row: Vec3[] = [];
      for (let j = 0; j <= nv; j++) row.push(evalHull(i / nu, j / nv, side));
      pts.push(row);
    }
    b.addThickShellGrid(
      pts, 0.22,
      (i, j) => breachDist((i + 0.5) / nu, (j + 0.5) / nv, side) >= 1.0,
      (i, j) => {
        const u = (i + 0.5) / nu, v = (j + 0.5) / nv;
        const bd = breachDist(u, v, side);
        if (bd < 1.16) return rustO;
        if (bd < 1.30) return rustM;
        if (v < 0.36) return antifoul;
        if (v < 0.43) return 'steel_boottop_dark';
        if (v > 0.87 && v < 0.93) return superB;
        const streak = noise2D(u * 4.2 + side * 3.1, v * 16.5, 913) * 0.65 + noise2D(u * 13.0, v * 7.5, 917) * 0.35;
        const wlRust = Math.exp(-Math.pow((v - 0.46) / 0.14, 2)) * 0.28 + Math.max(0, 0.6 - bd * 0.25);
        if (streak + wlRust > 0.82) return rustM;
        if (streak + wlRust > 0.64) return rustD;
        return u > 0.26 && u < 0.80 && v < 0.68 ? hullB : hullA;
      },
      'steel_frame_inner', rustO, side === 1,
      { u0: true, u1: true, v0: false, v1: true },
      (i, j) => breachDist(i / nu, j / nv, side) - 1.0
    );
    // Internal transverse steel web frames (CARVED CLEAR inside the drive-through tunnel!)
    for (let r = 8; r < 24; r++) {
      const u = r / 30;
      if (inRaceTunnelCore(u, zones, 0.84)) continue;
      const rPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const p = evalHull(u, k / 8, side);
        rPts.push(v3(p.x - side * 0.24, p.y + 0.08, p.z));
      }
      b.addCurvedBeam('steel_frame_inner', rPts, 0.14, 0.34);
    }
  }
  addCurledSteelPetals(b, evalHull, zones, hullA, 'steel_frame_inner', rustO, damage.severity);
  // Smooth continuous reinforced tunnel floor slab seated flush INSIDE the hull breach!
  b.addBox(deckMat, MAX_HB * 1.62, 0.20, tun.ru * LEN * 1.85, 0, 0.34, tunZ);
  for (const sgn of [-1, 1] as const) {
    addFractureSplinters(b, v3(sgn * MAX_HB * 0.92, 4.1, tunZ), v3(sgn, 0.15, 0), rustM, 4, 9150 + sgn * 13, [0.45, 1.15], 0.045);
  }
  void addTornSteelShards;

  // Main low cargo deck + raised poop & forecastle slabs
  const mainPoly = MeshBatcher.roundedSuperstructurePoly(4.85, 4.4, -LEN * 0.24, LEN * 0.32, 0.8, 0.8, 3);
  b.addExtrudedPoly(deckMat, mainPoly, 4.25, 4.58, false, true, true);
  const poopPoly = MeshBatcher.roundedSuperstructurePoly(4.7, 3.6, -LEN * 0.48, -LEN * 0.22, 1.4, 0.8, 4);
  b.addExtrudedPoly(deckMat, poopPoly, 5.95, 6.28, false, true, true);
  const forePoly = MeshBatcher.roundedSuperstructurePoly(4.1, 1.4, LEN * 0.30, LEN * 0.50, 0.5, 1.4, 4);
  b.addExtrudedPoly(deckMat, forePoly, 6.15, 6.50, false, true, true);
  // Internal wing-tank bulkheads positioned aft & forward of the clear drive-through tunnel!
  b.addBox('steel_frame_inner', 0.28, 3.8, 4.8, 0, 2.35, -7.2);
  b.addBox('steel_frame_inner', 0.28, 3.8, 4.8, 0, 2.35, 11.4);

  // 4 parallel flanged steel cargo pipelines running along the long low tanker deck!
  const pipeMats: MaterialKey[] = [superB, rustM, 'funnel_crimson', rustD];
  for (let p = 0; p < 4; p++) {
    const px = lerp(-1.45, 1.45, p / 3);
    const py = 4.92 + (p === 1 || p === 2 ? 0.22 : 0);
    b.addTube(pipeMats[p], [v3(px, py, -10.5), v3(px, py, 14.0)], 0.14, 7, true, true);
    for (let z = -8; z <= 12; z += 4.0) {
      b.pushTransform([px, py, z], [Math.PI * 0.5, 0, 0]);
      b.addCylinder(rustD, 0.21, 0.21, 0.08, 8);
      b.popMatrix();
    }
  }
  // Midship transverse cargo manifold + 2 large horizontal cylindrical deck pressure tanks!
  for (const side of [-1, 1] as const) {
    b.addTube(superB, [v3(0, 5.35, 1.6), v3(side * 4.2, 5.35, 1.6), v3(side * 4.2, 4.7, 1.6)], 0.15, 6, true, true);
    b.pushTransform([side * 4.2, 5.65, 1.6]);
    b.addTorus('funnel_crimson', 0.22, 0.04, 8, 4); // handwheel valve
    b.popMatrix();
    // Cylindrical pressurized deck tank on twin curved saddle cradles
    b.pushTransform([side * 2.85, 5.75, 7.6], [Math.PI * 0.5, 0, 0]);
    b.addLathe(superA, [[0.01, -4.1], [0.85, -3.75], [1.05, -3.1], [1.05, 3.1], [0.85, 3.75], [0.01, 4.1]], 12, true, true);
    b.popMatrix();
    for (const sz of [5.4, 9.8]) {
      b.addBox(rustD, 1.95, 0.72, 0.28, side * 2.85, 4.92, sz);
    }
  }
  // 6 circular bolted tank dome hatches
  for (const side of [-1, 1] as const) {
    for (const hz of [-6.8, -2.0, 2.8]) {
      b.addCylinder(rustM, 0.62, 0.68, 0.42, 10, side * 3.15, 4.78, hz);
      b.addCylinder(superB, 0.66, 0.66, 0.10, 10, side * 3.15, 5.04, hz);
    }
  }

  // Iconic elevated central flying catwalk with buckled section over the breach!
  for (const [z0, z1, drop] of [[-10.2, 0.2, 0], [0.6, 5.2, -0.55], [5.6, 13.8, 0]] as const) {
    const cy = 6.45 + drop;
    b.addBox(rustM, 1.15, 0.12, z1 - z0, 0, cy, (z0 + z1) * 0.5);
    for (const side of [-1, 1] as const) {
      b.addTube(superB, [v3(side * 0.54, cy + 0.88, z0), v3(side * 0.54, cy + 0.88, z1)], 0.03, 4);
      for (let sz = z0; sz <= z1; sz += 2.6) {
        b.addCylinder(rustD, 0.04, 0.04, 1.9 + drop, 5, side * 0.46, cy - 0.95 - drop * 0.5, sz);
      }
    }
  }
  // Midship hose-handling crane
  b.addCylinder(rustD, 0.42, 0.48, 3.2, 10, -2.4, 6.2, -2.8);
  b.addTube(superB, [v3(-2.4, 7.6, -2.8), v3(-5.8, 10.4, 3.6)], (t) => lerp(0.24, 0.12, t), 6, true, true);

  // Tall sleek aft 4-tier tanker bridge tower + overhanging wings + funnel + radar mast!
  const bZ = -15.6;
  const t1 = MeshBatcher.roundedSuperstructurePoly(3.8, 3.4, bZ - 4.2, bZ + 4.4, 0.8, 0.6, 4);
  b.addExtrudedPoly(superA, t1, 6.25, 9.2, true, true, true, deckMat, rustM);
  const t2 = MeshBatcher.roundedSuperstructurePoly(3.2, 2.8, bZ - 3.2, bZ + 3.6, 0.6, 0.5, 4);
  b.addExtrudedPoly(superA, t2, 9.2, 11.8, true, true, true, deckMat, rustM);
  const t3 = MeshBatcher.roundedSuperstructurePoly(2.6, 2.4, bZ - 2.2, bZ + 3.2, 0.5, 0.4, 4);
  b.addExtrudedPoly(superA, t3, 11.8, 14.2, true, true, true, deckMat, superB);
  // Wide tanker bridge wings with diagonal structural knee-brackets & safety handrails (non-blocky!)
  b.addBox(superA, 10.6, 0.92, 1.85, 0, 14.55, bZ + 2.2);
  b.addBox(superB, 10.8, 0.12, 2.02, 0, 15.05, bZ + 2.2);
  for (const side of [-1, 1] as const) {
    b.addTube(rustD, [v3(side * 2.4, 12.1, bZ + 2.2), v3(side * 4.9, 14.1, bZ + 2.2)], 0.12, 5);
    b.addTube(rustD, [v3(side * 2.4, 12.9, bZ + 1.6), v3(side * 4.6, 14.1, bZ + 1.6)], 0.09, 5);
    // Stanchioned perimeter railings, stairs, nav lights, lifebuoys & davit lifeboats!
    addStanchionRailing(b, superB, [v3(side * 3.85, 9.22, bZ - 4.0), v3(side * 3.85, 9.22, bZ + 4.2), v3(0, 9.22, bZ + 4.2)], 0.94, 1.65, 910 + side * 3);
    addStanchionRailing(b, superB, [v3(side * 3.25, 11.82, bZ - 3.0), v3(side * 3.25, 11.82, bZ + 3.4), v3(0, 11.82, bZ + 3.4)], 0.94, 1.65, 920 + side * 3);
    addInclinedStaircase(b, rustD, superB, v3(side * 3.6, 6.28, bZ + 2.8), v3(side * 3.6, 9.2, bZ + 0.2), 0.72);
    addInclinedStaircase(b, rustD, superB, v3(side * 3.0, 9.2, bZ - 2.6), v3(side * 3.0, 11.8, bZ - 0.2), 0.70);
    addNavLightBox(b, superB, v3(side * 5.25, 15.1, bZ + 3.1), side);
    addLifebuoy(b, v3(side * 3.92, 9.75, bZ + 0.8), 'x', 0.28);
    b.pushTransform([side * 3.65, 6.28, bZ - 0.4]);
    addGravityDavitBoat(b, superB, 'iron_cast', 'lifeboat_orange', superB, rustM, side, 4.0, side < 0 ? 'dangling' : 'stowed', 0.88);
    b.popMatrix();
    b.pushTransform([side * 4.0, 6.28, bZ + 5.6]);
    addLifeRaftCluster(b, rustD, 2);
    b.popMatrix();
    b.pushTransform([side * 2.55, 14.22, bZ - 0.6]);
    addFireMonitorTower(b, superB, 'funnel_crimson', 1.95);
    b.popMatrix();
  }
  // Recessed cabin windows across tier 2 & tier 3 front/sides
  for (const [wy, zw] of [[10.55, bZ + 3.62], [13.05, bZ + 3.22]] as const) {
    for (let k = -2; k <= 2; k++) {
      b.addBox('glass_dark', 0.48, 0.56, 0.08, k * 0.92, wy, zw);
    }
  }
  b.addBox(superA, 4.9, 2.1, 3.4, 0, 15.25, bZ + 1.4);
  b.addBox('glass_dark', 4.98, 0.92, 3.48, 0, 15.6, bZ + 1.4);
  b.addBox(rustM, 5.4, 0.22, 4.0, 0, 16.38, bZ + 1.5);
  // Portholes on lower tiers
  for (const side of [-1, 1] as const) {
    for (let k = 0; k < 4; k++) {
      b.pushTransform([side * 3.82, 7.8, bZ - 2.4 + k * 1.6], [0, side * Math.PI * 0.5, 0]);
      addPorthole(b, 'iron_rusted', 'glass_dark', 0.20);
      b.popMatrix();
    }
  }
  // Bold raked louvered oval tanker funnel + exhausts + SATCOM radome + HVAC + sagging antenna cables!
  b.pushTransform([0, 14.2, bZ - 2.4]);
  addFunnelDetail(b, 'funnel_crimson', 'funnel_cap_black', 'interior_void', 0.88, 1.48, 5.8, 0.20);
  b.popMatrix();
  b.pushTransform([-1.8, 16.45, bZ + 1.8]); addSatcomRadome(b, superB, 0.54, 0.44); b.popMatrix();
  b.pushTransform([1.45, 14.22, bZ - 0.4]); addHvacUnit(b, superB, 'interior_void', 1.6, 0.72, 1.15); b.popMatrix();
  addBulkheadLadder(b, superB, v3(0.45, 14.25, bZ - 1.1), 4.6, 'x');
  // Bent tapered radar mast atop wheelhouse
  b.addTube(superB, [v3(0, 16.45, bZ + 0.8), v3(0.45, 20.8, bZ + 0.2), v3(0.95, 23.2, bZ - 0.1)], (t) => lerp(0.18, 0.04, t), 6, true, true);
  b.addBox(superB, 2.6, 0.14, 0.18, 0.65, 21.8, bZ + 0.05);
  b.addTube('iron_cast', solveVerletRope(v3(0.6, 22.0, bZ + 0.1), v3(0, 7.6, 21.5), 1.024, 18), 0.022, 4);
  b.addTube('iron_cast', solveVerletRope(v3(0.4, 21.0, bZ + 0.2), v3(0, 19.6, bZ - 3.6), 1.03, 10), 0.02, 3);
  // Forecastle anchor windlass, bollards & cowl vents
  b.pushTransform([0, 6.50, 18.2]); addAnchorWindlass(b, 'iron_cast', rustD, 0.92); b.popMatrix();
  for (const side of [-1, 1] as const) {
    b.pushTransform([side * 1.9, 6.52, 19.8]);
    addBollard(b, 'iron_rusted', 0.85);
    b.popMatrix();
    b.pushTransform([side * 2.5, 6.50, 15.6]);
    addCowlVent(b, superB, 'interior_void', rustD, 0.92);
    b.popMatrix();
  }
  // Stern propeller & rudder
  b.pushTransform([0, 1.85, -LEN * 0.5 + 1.8]);
  addSkewedPropeller(b, bronze, 'iron_rusted', 1.45, 4);
  b.popMatrix();
  b.pushTransform([0, 1.90, -LEN * 0.5 - 0.1], [0, -0.38, 0]);
  addAirfoilRudder(b, antifoul, 2.95, 1.45, 0.28);
  b.popMatrix();

  if (isO) addModernBioFouling(b, evalHull, 9200, 16);
  const shipName = isO ? 'ModernTanker_MT_Bosphorus' : 'ModernTanker_MT_Caldera';
  const root = new THREE.Group();
  root.name = shipName;
  root.add(b.build('Tanker_HullAndSuper', mats));
  // Interactive breakable steel grate spanning the open buckled catwalk drop over the tunnel!
  root.add(createBreakableDeckGap(
    mats, `tanker_catwalk_${variant}`, shipName,
    v3(0, 6.10, tunZ), 3.2, 4.4, 'steel-grate', variant, 9250 + damage.seed
  ));
  root.userData.tunnelPortal = {
    id: `tanker_tunnel_${variant}`,
    ship: shipName,
    kind: 'tunnel',
    entry: [MAX_HB + 3.4, 0.62, tunZ],
    center: [0, 0.62, tunZ],
    exit: [-(MAX_HB + 3.4), 0.62, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 4.1,
  };
  return root;
}

/**
 * 2. Mid-Century Steel Naval Patrol Corvette (~44m) — *RNS Halberd* / *RNS Bastion*.
 * Razor-sharp flared clipper warship bow, matte battleship-grey hull, massive torpedo
 * breach exposing curved steel ribs & boiler drum, stepped armored bridge, bent tripod
 * lattice radar mast, twin raked funnels, twin rotary deck gun turrets with elevated
 * barrels, triple torpedo tubes, and stern depth-charge racks!
 */
export function buildNavalCorvette(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  damage: DamageConfig = DEFAULT_DAMAGE
): THREE.Group {
  const b = new MeshBatcher();
  const isO = variant === 'ocean';
  const hullA: MaterialKey = isO ? 'hull_navy_ocean' : 'hull_navy_grey';
  const hullB: MaterialKey = isO ? 'steel_hull_teal_dark' : 'hull_navy_dark';
  const antifoul: MaterialKey = isO ? 'steel_antifoul_ocean' : 'steel_antifoul_red';
  const deckMat: MaterialKey = isO ? 'steel_deck_ocean' : 'hull_navy_dark';
  const rustD: MaterialKey = isO ? 'steel_rust_ocean' : 'steel_rust_deep';
  const rustM: MaterialKey = isO ? 'steel_rust_deep' : 'steel_rust_mid';
  const rustO: MaterialKey = isO ? 'steel_rust_mid' : 'steel_rust_orange';
  const bronze: MaterialKey = isO ? 'bronze_verdigris' : 'bronze_propeller';

  const LEN = 44.0;
  const MAX_HB = 3.85;

  const sheerY = (u: number): number => {
    const uc = clamp(u, 0, 1);
    return 3.75 + smoothstep(0.56, 0.62, uc) * 1.15 + Math.pow(smoothstep(0.62, 1.0, uc), 1.7) * 1.55;
  };

  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    let z = (uc - 0.5) * LEN;
    const hb =
      uc < 0.25
        ? MAX_HB * lerp(0.62, 1.0, Math.pow(uc / 0.25, 0.65))
        : uc < 0.54
          ? MAX_HB
          : MAX_HB * Math.pow(Math.max(0, 1 - Math.pow((uc - 0.54) / 0.46, 1.38)), 0.78);
    // Dramatic flared warship clipper bow & knuckle crease
    const flare = smoothstep(0.50, 1.0, uc) * Math.pow(vc, 1.6) * 0.48;
    const rake = smoothstep(0.66, 1.0, uc) * Math.pow(vc, 1.05) * 3.85;
    const sternLift = smoothstep(0.24, 0.0, uc) * (1 - vc) * 1.55;
    z += rake;
    return {
      x: side * hb * Math.pow(Math.sin(vc * Math.PI * 0.5), 0.58) * (1 + flare),
      y: lerp(0.12, sheerY(uc), Math.pow(vc, 0.94)) + sternLift,
      z,
    };
  };

  // Seed-driven procedural hull damage + guaranteed clear port-to-starboard torpedo-breach drive-through tunnel!
  const zones = generateShipDamage('naval-corvette', damage, { u: 0.46, v: 0.46, ru: 0.12, rv: 0.44, uJitter: 0.012 }, 3);
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;
  const breachDist = (u: number, v: number, side: 1 | -1): number => evalDamageSDF(u, v, side, zones) + 1.0;

  const nu = 64, nv = 16;
  for (const side of [-1, 1] as const) {
    const pts: Vec3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const row: Vec3[] = [];
      for (let j = 0; j <= nv; j++) row.push(evalHull(i / nu, j / nv, side));
      pts.push(row);
    }
    b.addThickShellGrid(
      pts, 0.20,
      (i, j) => breachDist((i + 0.5) / nu, (j + 0.5) / nv, side) >= 1.0,
      (i, j) => {
        const u = (i + 0.5) / nu, v = (j + 0.5) / nv;
        const bd = breachDist(u, v, side);
        if (bd < 1.16) return rustO;
        if (bd < 1.30) return rustM;
        if (v < 0.36) return antifoul;
        if (v < 0.42) return 'steel_boottop_dark';
        const streak = noise2D(u * 4.6 + side * 4.2, v * 18.0, 933) * 0.65 + noise2D(u * 15.0, v * 8.0, 937) * 0.35;
        const wlRust = Math.exp(-Math.pow((v - 0.45) / 0.12, 2)) * 0.24;
        if (streak + wlRust > 0.84) return rustM;
        if (streak + wlRust > 0.66) return rustD;
        return v < 0.64 && u > 0.18 && u < 0.78 ? hullB : hullA;
      },
      'steel_frame_inner', rustO, side === 1,
      { u0: true, u1: true, v0: false, v1: true },
      (i, j) => breachDist(i / nu, j / nv, side) - 1.0
    );
    for (let r = 8; r < 22; r++) {
      const u = r / 30;
      if (inRaceTunnelCore(u, zones, 0.84)) continue;
      const rPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const p = evalHull(u, k / 8, side);
        rPts.push(v3(p.x - side * 0.20, p.y + 0.06, p.z));
      }
      b.addCurvedBeam('steel_frame_inner', rPts, 0.12, 0.28);
    }
  }
  addCurledSteelPetals(b, evalHull, zones, hullA, 'steel_frame_inner', rustO, damage.severity);
  // Smooth continuous reinforced tunnel floor slab seated flush INSIDE the hull breach!
  b.addBox(deckMat, MAX_HB * 1.56, 0.20, tun.ru * LEN * 1.85, 0, 0.32, tunZ);
  // Exposed cylindrical boiler drum pushed cleanly aft of the drive-through tunnel core!
  b.pushTransform([0, 2.05, tunZ - 6.8], [Math.PI * 0.5, 0, 0]);
  b.addCylinder(rustD, 1.35, 1.35, 4.6, 12);
  b.popMatrix();

  // Flat wide warship transom stern + twin propellers on angled struts + rudder
  const tPts: Vec3[][] = [];
  for (let j = 0; j <= 6; j++) {
    const v = j / 6;
    const pS = evalHull(0.002, v, -1), pP = evalHull(0.002, v, 1);
    tPts.push([0, 0.25, 0.5, 0.75, 1].map((f) => ({ x: lerp(pS.x, pP.x, f), y: pP.y, z: pP.z - (1 - Math.pow(f * 2 - 1, 2)) * 0.25 })));
  }
  b.addThickShellGrid(tPts, 0.20, () => true, (j) => (j < 2 ? antifoul : hullA), 'steel_frame_inner', rustO, false);
  for (const side of [-1, 1] as const) {
    b.pushTransform([side * 1.35, 1.05, -LEN * 0.46]);
    addSkewedPropeller(b, bronze, 'iron_rusted', 0.88, 3);
    b.popMatrix();
    b.addTube(rustD, [v3(side * 1.35, 1.05, -LEN * 0.45), v3(side * 1.15, 2.35, -LEN * 0.44)], 0.08, 5);
  }
  b.pushTransform([0, 1.45, -LEN * 0.49], [0, 0.34, 0]);
  addAirfoilRudder(b, antifoul, 2.35, 1.35, 0.24);
  b.popMatrix();

  // Stepped main & raised forecastle deck slabs
  const aftDeck = MeshBatcher.roundedSuperstructurePoly(3.6, 2.5, -LEN * 0.49, 4.2, 0.4, 0.6, 3);
  b.addExtrudedPoly(deckMat, aftDeck, 3.45, 3.76, false, true, true);
  const foreDeck = MeshBatcher.roundedSuperstructurePoly(3.4, 0.7, 3.6, LEN * 0.54, 0.4, 0.8, 3);
  b.addExtrudedPoly(deckMat, foreDeck, 4.55, 4.92, false, true, true);

  // Helper: non-blocky sloped armored rotary naval gun turret with twin tapering barrels!
  const addGunTurret = (x: number, y: number, z: number, yaw: number, elev: number, sc = 1.0) => {
    b.pushTransform([x, y, z], [0, yaw, 0], [sc, sc, sc]);
    // Circular armored barbette ring
    b.addCylinder(hullB, 1.38, 1.46, 0.65, 12, 0, 0.32, 0);
    // Tapered rounded-front armored gunhouse shield
    const house = MeshBatcher.roundedSuperstructurePoly(1.45, 1.18, -1.55, 1.45, 0.55, 0.52, 4);
    b.addExtrudedPoly(hullA, house, 0.62, 1.72, true, true, true, hullB, hullB);
    const roof = MeshBatcher.roundedSuperstructurePoly(1.22, 0.96, -1.35, 1.12, 0.45, 0.42, 4);
    b.addExtrudedPoly(hullB, roof, 1.70, 2.02, true, true, true);
    // Twin long elevated tapering naval rifle barrels with recoil jackets!
    for (const side of [-1, 1] as const) {
      b.pushTransform([side * 0.36, 1.28, 1.25], [-elev, 0, 0]);
      b.pushTransform([0, 0, 0.65], [Math.PI * 0.5, 0, 0]);
      b.addCylinder('iron_cast', 0.15, 0.19, 1.4, 8);
      b.popMatrix();
      b.addTube('iron_cast', [v3(0, 0, 0), v3(0, 0, 4.4)], (t) => lerp(0.14, 0.068, t), 8, true, true);
      b.popMatrix();
    }
    b.popMatrix();
  };
  // Forward & aft superfiring twin turrets (aimed dramatically askew!)
  addGunTurret(0, 4.95, 14.2, 0.58, 0.34, 1.02);
  addGunTurret(0, 4.95, -11.5, -2.35, 0.18, 0.92);

  // Stepped curved-front armored warship bridge superstructure (z = 2.0..10.2)
  const b1 = MeshBatcher.roundedSuperstructurePoly(2.9, 2.2, 1.2, 9.8, 0.9, 0.6, 4);
  b.addExtrudedPoly(hullA, b1, 4.88, 7.6, true, true, true, deckMat, hullB);
  const b2 = MeshBatcher.roundedSuperstructurePoly(2.35, 1.8, 2.6, 8.8, 0.8, 0.5, 4);
  b.addExtrudedPoly(hullA, b2, 7.6, 10.1, true, true, true, deckMat, hullB);
  // Sloped armored pilothouse bridge + recessed slit windows + circular gun-director tub
  const b3 = MeshBatcher.roundedSuperstructurePoly(2.85, 2.1, 4.8, 8.6, 1.0, 0.5, 4);
  b.addExtrudedPoly(hullA, b3, 10.1, 11.7, true, true, true, hullB, hullB);
  const bWin = MeshBatcher.roundedSuperstructurePoly(2.90, 2.15, 5.4, 8.66, 1.0, 0.5, 4);
  b.addExtrudedPoly('glass_dark', bWin, 10.85, 11.35, true, false, false);
  // Bridge roof brow overhang, portholes & thin side deck railings
  const bRoof = MeshBatcher.roundedSuperstructurePoly(3.05, 2.35, 4.6, 8.95, 1.0, 0.5, 4);
  b.addExtrudedPoly(hullB, bRoof, 11.68, 11.88, true, true, true);
  for (const side of [-1, 1] as const) {
    for (let k = 0; k < 4; k++) {
      b.pushTransform([side * 2.68, 6.45, 2.4 + k * 1.9], [0, side * Math.PI * 0.5, 0]);
      addPorthole(b, 'iron_cast', 'glass_dark', 0.19);
      b.popMatrix();
    }
    addStanchionRailing(b, hullB, [v3(side * 2.85, 7.62, 1.4), v3(side * 2.85, 7.62, 9.4)], 0.90, 1.6, 940 + side * 5);
    addStanchionRailing(b, hullB, [v3(side * 2.32, 10.12, 2.8), v3(side * 2.32, 10.12, 8.4)], 0.90, 1.6, 950 + side * 5);
    addInclinedStaircase(b, rustD, hullB, v3(side * 2.6, 4.92, 9.4), v3(side * 2.6, 7.6, 6.8), 0.65);
    addNavLightBox(b, hullB, v3(side * 2.75, 11.4, 8.55), side);
    addLifebuoy(b, v3(side * 2.92, 8.15, 7.4), 'x', 0.26);
    b.pushTransform([side * 2.75, 3.78, -6.2]);
    addGravityDavitBoat(b, hullB, 'iron_cast', 'steel_super_cream', hullB, rustM, side, 3.6, side < 0 ? 'dangling' : 'stowed', 0.80);
    b.popMatrix();
    b.pushTransform([side * 2.45, 3.78, -14.8]);
    addLifeRaftCluster(b, rustD, 2);
    b.popMatrix();
  }
  // Rangefinder director dome atop bridge
  b.addCylinder(hullB, 0.72, 0.78, 0.85, 10, 0, 12.15, 6.9);
  b.pushTransform([0, 12.45, 6.9], [0, 0, Math.PI * 0.5]);
  b.addCylinder('iron_cast', 0.12, 0.12, 2.4, 6);
  b.popMatrix();
  // Open circular AA gun wing tubs populated with real twin-barrel AA autocannons!
  for (const side of [-1, 1] as const) {
    b.addCylinder(hullA, 0.92, 0.82, 0.85, 10, side * 3.15, 8.1, 5.2);
    b.addCylinder(deckMat, 0.82, 0.82, 0.08, 10, side * 3.15, 8.45, 5.2);
    b.pushTransform([side * 3.15, 8.48, 5.2]);
    addAutocannonTurret(b, hullB, 'iron_cast', side * 1.15, 0.52);
    b.popMatrix();
  }

  // Tall bent tripod lattice radar mast behind the bridge!
  const mTop = v3(0.65, 18.8, 3.2);
  b.addTube(hullA, [v3(0, 10.1, 4.4), mTop], (t) => lerp(0.24, 0.10, t), 7, true, true);
  b.addTube(hullA, [v3(-1.35, 10.1, 2.8), v3(0.32, 14.8, 3.8)], (t) => lerp(0.14, 0.08, t), 6, true, true);
  b.addTube(hullA, [v3(1.35, 10.1, 2.8), v3(0.32, 14.8, 3.8)], (t) => lerp(0.14, 0.08, t), 6, true, true);
  // Crow's nest & sweeping curved rotating radar crossbar frame
  b.addCylinder(hullB, 0.65, 0.52, 0.55, 8, 0.35, 15.1, 3.7);
  b.addBox(hullA, 3.8, 0.22, 0.28, mTop.x, mTop.y, mTop.z);
  b.addBox('iron_cast', 2.8, 0.65, 0.08, mTop.x, mTop.y + 0.52, mTop.z);

  // Aft deckhouse pedestal (extending solidly under BOTH twin raked funnels!) + anchor windlass + sagging radio wires!
  b.addBox(hullA, 4.2, 1.35, 15.6, 0, 4.42, -6.2);
  for (const fz of [0.2, -5.8]) {
    b.pushTransform([0, 5.05, fz]);
    addFunnelDetail(b, hullA, 'funnel_cap_black', 'interior_void', 0.66, 1.24, 5.4, 0.22);
    b.popMatrix();
  }
  b.pushTransform([0, 4.92, 18.8]); addAnchorWindlass(b, 'iron_cast', rustD, 0.82); b.popMatrix();
  b.pushTransform([1.45, 10.12, 3.6]); addHvacUnit(b, hullB, 'interior_void', 1.35, 0.62, 0.95); b.popMatrix();
  b.addTube('iron_cast', solveVerletRope(mTop.clone().add(v3(0, -0.8, 0)), v3(0, 6.2, 22.8), 1.022, 16), 0.02, 3);
  b.addTube('iron_cast', solveVerletRope(mTop.clone().add(v3(0, -1.0, 0)), v3(0, 5.2, -19.8), 1.026, 16), 0.02, 3);
  // Midship triple-tube rotary torpedo launcher bank!
  b.pushTransform([0, 5.55, -2.8], [0, 0.72, 0]);
  b.addCylinder(hullB, 0.92, 0.98, 0.55, 10, 0, -0.25, 0);
  for (const sx of [-0.52, 0, 0.52]) {
    b.pushTransform([sx, 0.25, 0], [Math.PI * 0.5, 0, 0]);
    b.addCylinder(hullA, 0.24, 0.24, 4.4, 8);
    b.popMatrix();
  }
  b.popMatrix();
  // Stern twin depth-charge roll-off racks loaded with cylindrical drums
  for (const side of [-1, 1] as const) {
    b.addBox(rustD, 0.68, 0.52, 3.2, side * 1.15, 4.02, -19.2);
    for (let d = 0; d < 4; d++) {
      b.pushTransform([side * 1.15, 4.08, -20.2 + d * 0.68], [0, 0, Math.PI * 0.5]);
      addOilDrum(b, hullB, rustD, 0.22, 0.54);
      b.popMatrix();
    }
  }

  if (isO) addModernBioFouling(b, evalHull, 9400, 16);
  const shipName = isO ? 'ModernCorvette_RNS_Bastion' : 'ModernCorvette_RNS_Halberd';
  const root = new THREE.Group();
  root.name = shipName;
  root.add(b.build('Corvette_HullAndSuper', mats));
  root.add(createBreakableDeckGap(
    mats, `corvette_grate_${variant}`, shipName,
    v3(0, 3.84, -16.6), 3.1, 3.6, 'steel-grate', variant, 9450 + damage.seed
  ));
  root.userData.tunnelPortal = {
    id: `corvette_tunnel_${variant}`,
    ship: shipName,
    kind: 'tunnel',
    entry: [MAX_HB + 3.2, 0.58, tunZ],
    center: [0, 0.58, tunZ],
    exit: [-(MAX_HB + 3.2), 0.58, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 3.3,
  };
  return root;
}

/**
 * 3. Decommissioned Diesel-Electric Submarine (~36m) — *S-47 Narwhal* / *S-19 Leviathan*.
 * Sculpted smooth teardrop/cigar pressure hull, torpedo-tube shutter nose, perforated-style
 * deck casing with open escape hatch, airfoil conning tower (sail) with crooked diving planes,
 * bent periscopes & snorkel mast, huge ragged breach exposing thick curved circular ring
 * frames & crushed tank, cruciform stern fins, and skewed 5-blade bronze propeller!
 */
export function buildSubmarine(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  damage: DamageConfig = DEFAULT_DAMAGE
): THREE.Group {
  const b = new MeshBatcher();
  const isO = variant === 'ocean';
  const hullA: MaterialKey = isO ? 'hull_sub_ocean' : 'hull_sub_charcoal';
  const deckMat: MaterialKey = isO ? 'hull_navy_ocean' : 'hull_sub_deck';
  const lowerMat: MaterialKey = isO ? 'steel_antifoul_ocean' : 'steel_antifoul_red';
  const rustD: MaterialKey = isO ? 'steel_rust_ocean' : 'steel_rust_deep';
  const rustM: MaterialKey = isO ? 'steel_rust_deep' : 'steel_rust_mid';
  const rustO: MaterialKey = isO ? 'steel_rust_mid' : 'steel_rust_orange';
  const bronze: MaterialKey = isO ? 'bronze_verdigris' : 'bronze_propeller';

  const LEN = 36.0;
  const MAX_R = 2.68;

  const evalSubRadius = (u: number): number => {
    const uc = clamp(u, 0, 1);
    if (uc > 0.78) {
      // Smooth rounded elliptical hydro-nose
      const t = (1 - uc) / 0.22;
      return MAX_R * Math.pow(Math.max(0.001, t), 0.44);
    }
    if (uc < 0.36) {
      // Graceful long tapering teardrop stern cone
      const t = uc / 0.36;
      return MAX_R * (0.14 + 0.86 * Math.pow(t, 0.78));
    }
    return MAX_R;
  };

  // Evaluate cylindrical-oval submarine outer hull (v in [0, 1] from keel -Y to crown +Y)
  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    const r = evalSubRadius(uc);
    const ang = vc * Math.PI; // 0 = bottom, PI = top
    const z = (uc - 0.5) * LEN;
    return {
      x: side * Math.sin(ang) * r * 0.96,
      y: MAX_R - Math.cos(ang) * r * 1.04,
      z,
    };
  };

  // Seed-driven procedural damage + guaranteed wide-open port-to-starboard drive-through rib-cage tunnel!
  const zones = generateShipDamage('submarine', damage, { u: 0.36, v: 0.50, ru: 0.135, rv: 0.38, uJitter: 0.012 }, 2);
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;
  const breachDist = (u: number, v: number, side: 1 | -1): number => evalDamageSDF(u, v, side, zones) + 1.0;

  const nu = 54, nv = 16;
  for (const side of [-1, 1] as const) {
    const pts: Vec3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const row: Vec3[] = [];
      for (let j = 0; j <= nv; j++) row.push(evalHull(i / nu, j / nv, side));
      pts.push(row);
    }
    b.addThickShellGrid(
      pts, 0.20,
      (i, j) => breachDist((i + 0.5) / nu, (j + 0.5) / nv, side) >= 1.0,
      (i, j) => {
        const u = (i + 0.5) / nu, v = (j + 0.5) / nv;
        const bd = breachDist(u, v, side);
        if (bd < 1.16) return rustO;
        if (bd < 1.30) return rustM;
        if (v < 0.30) return lowerMat;
        const streak = noise2D(u * 4.4 + side * 3.8, v * 17.5, 953) * 0.65 + noise2D(u * 14.5, v * 7.2, 959) * 0.35;
        const wlRust = Math.exp(-Math.pow((v - 0.36) / 0.14, 2)) * 0.24;
        if (streak + wlRust > 0.84) return rustM;
        if (streak + wlRust > 0.66) return rustD;
        return hullA;
      },
      'steel_frame_inner', rustO, side === 1,
      { u0: true, u1: true, v0: false, v1: false },
      (i, j) => breachDist(i / nu, j / nv, side) - 1.0
    );
  }
  addCurledSteelPetals(b, evalHull, zones, hullA, 'steel_frame_inner', rustO, damage.severity);

  // Thick circular internal steel pressure-hull ring frames (CARVED CLEAR inside the drive-through tunnel!)
  for (let r = 6; r < 26; r++) {
    const u = r / 30;
    if (inRaceTunnelCore(u, zones, 0.82)) continue;
    const rad = evalSubRadius(u) - 0.26;
    if (rad < 0.6) continue;
    b.pushTransform([0, MAX_R, (u - 0.5) * LEN], [Math.PI * 0.5, 0, 0]);
    b.addTorus('steel_frame_inner', rad, 0.13, 18, 5);
    b.popMatrix();
  }
  // Smooth continuous reinforced tunnel floor slab & ballast cylinder shifted cleanly forward of tunnel!
  b.addBox(deckMat, MAX_R * 1.62, 0.18, tun.ru * LEN * 1.85, 0, 0.36, tunZ);
  b.pushTransform([0, MAX_R - 0.15, 4.8], [Math.PI * 0.5, 0.08, 0.12]);
  b.addCylinder(rustD, 1.35, 1.35, 5.2, 12);
  b.popMatrix();

  // 4 recessed torpedo-tube shutter doors recessed cleanly inside the rounded nose
  for (const sx of [-0.62, 0.62]) {
    for (const sy of [-0.52, 0.52]) {
      b.pushTransform([sx, MAX_R + sy, LEN * 0.475], [Math.PI * 0.5, 0, 0]);
      b.addCylinder('iron_cast', 0.34, 0.34, 0.22, 10);
      b.addCylinder('interior_void', 0.26, 0.26, 0.26, 10);
      b.popMatrix();
    }
  }

  // Sleek flush tapered top deck casing hugging the submarine's parallel mid-body (ends inside curved nose/stern!)
  const casingPts: Array<[number, number]> = MeshBatcher.roundedSuperstructurePoly(0.92, 0.38, -LEN * 0.28, LEN * 0.30, 1.2, 1.4, 5);
  b.addExtrudedPoly(deckMat, casingPts, MAX_R * 1.72, MAX_R * 2.02, true, true, true);
  // Flood-vent dark slots along casing sides
  for (const side of [-1, 1] as const) {
    for (let z = -7.5; z <= 8.5; z += 2.0) {
      b.addBox('interior_void', 0.08, 0.18, 0.78, side * 0.90, MAX_R * 1.90, z);
    }
  }
  // Open aft escape hatch (lid hinged 64° ajar directly on the aft rim!) + closed fore hatch
  b.addCylinder('iron_rusted', 0.54, 0.60, 0.36, 10, 0, MAX_R * 2.14, -7.8);
  b.pushTransform([0, MAX_R * 2.30, -8.32], [-1.12, 0, 0]);
  b.pushTransform([0, 0.04, 0.52], [0, 0, 0]);
  b.addCylinder('iron_cast', 0.55, 0.55, 0.10, 10);
  b.popMatrix();
  b.popMatrix();
  b.addCylinder('iron_rusted', 0.54, 0.60, 0.32, 10, 0, MAX_R * 2.12, 8.2);

  // Iconic streamlined tall NACA-airfoil Conning Tower (Sail)!
  const sailPoly: Array<[number, number]> = [];
  const sSegs = 14;
  for (let i = 0; i <= sSegs; i++) {
    const t = i / sSegs;
    const hw = 0.98 * Math.sin(Math.pow(t, 0.58) * Math.PI);
    sailPoly.push([hw, lerp(5.4, -2.8, t)]);
  }
  for (let i = sSegs - 1; i >= 1; i--) {
    const t = i / sSegs;
    const hw = 0.98 * Math.sin(Math.pow(t, 0.58) * Math.PI);
    sailPoly.push([-hw, lerp(5.4, -2.8, t)]);
  }
  b.addExtrudedPoly(hullA, sailPoly, MAX_R * 1.78, MAX_R * 1.78 + 4.25, true, true, true, hullA, rustM);
  // Recessed dark navigation bridge slit & twin curved sail-mounted diving hydroplanes (pitched askew!)
  b.addBox('glass_dark', 1.35, 0.38, 1.8, 0, MAX_R * 1.78 + 3.55, 3.8);
  for (const side of [-1, 1] as const) {
    b.pushTransform([side * 0.85, MAX_R * 1.78 + 2.65, 2.2], [side * 0.32, 0, side * -Math.PI * 0.5]);
    addAirfoilRudder(b, hullA, 2.15, 1.35, 0.22);
    b.popMatrix();
    // Bow diving hydroplanes
    b.pushTransform([side * 2.15, MAX_R + 0.15, 13.4], [-0.28, 0, side * -Math.PI * 0.5]);
    addAirfoilRudder(b, hullA, 1.85, 1.25, 0.18);
    b.popMatrix();
  }
  // Bent twin steel periscope masts, snorkel tube & radar antenna atop the sail!
  const sailTop = MAX_R * 1.78 + 4.22;
  b.addTube('steel_super_grey', [v3(0, sailTop, 2.4), v3(0.18, sailTop + 3.4, 2.3), v3(0.42, sailTop + 5.2, 2.15)], (t) => lerp(0.13, 0.06, t), 6, true, true);
  b.addBox('iron_cast', 0.22, 0.26, 0.42, 0.42, sailTop + 5.22, 2.30); // periscope optic head
  b.addTube('iron_rusted', [v3(-0.26, sailTop, 1.3), v3(-0.48, sailTop + 4.1, 1.15)], (t) => lerp(0.11, 0.065, t), 6, true, true);
  b.addTube(rustM, [v3(0.24, sailTop, 0.2), v3(0.24, sailTop + 2.9, 0.05)], 0.16, 7, true, true); // snorkel mast
  b.addCylinder('iron_cast', 0.28, 0.22, 0.32, 8, 0.24, sailTop + 3.05, 0.05);

  // Cruciform stern stabilizer fins + skewed 5-blade bronze submarine propeller!
  const finZ = -LEN * 0.44;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.pushTransform([0, MAX_R, finZ], [0, 0, a]);
    b.pushTransform([0, 1.35, 0], [0, i === 0 ? 0.32 : 0, 0]);
    addAirfoilRudder(b, hullA, 2.45, 2.2, 0.26);
    b.popMatrix();
    b.popMatrix();
  }
  b.pushTransform([0, MAX_R, -LEN * 0.505]);
  addSkewedPropeller(b, bronze, 'iron_cast', 1.52, 5);
  b.popMatrix();

  // Conning-tower bulkhead climb ladder, lifebuoy & casing safety grab-wire rails!
  addBulkheadLadder(b, 'iron_cast', v3(0, MAX_R * 2.02, -2.82), 3.6, 'x');
  addLifebuoy(b, v3(0.95, MAX_R * 2.02 + 2.8, 1.2), 'x', 0.24);
  for (const side of [-1, 1] as const) {
    addStanchionRailing(b, 'iron_cast', [v3(side * 0.82, MAX_R * 2.02, 5.6), v3(side * 0.62, MAX_R * 2.02, 10.2)], 0.52, 1.5, 960 + side * 3);
    addNavLightBox(b, 'iron_cast', v3(side * 0.82, MAX_R * 1.78 + 3.85, 3.6), side);
  }
  if (isO) addModernBioFouling(b, evalHull, 9600, 16);
  const shipName = isO ? 'ModernSubmarine_S19_Leviathan' : 'ModernSubmarine_S47_Narwhal';
  const root = new THREE.Group();
  root.name = shipName;
  root.add(b.build('Submarine_HullAndSail', mats));
  root.add(createBreakableDeckGap(
    mats, `sub_casing_${variant}`, shipName,
    v3(0, MAX_R * 2.06, -4.8), 2.1, 3.4, 'steel-grate', variant, 9650 + damage.seed
  ));
  root.userData.tunnelPortal = {
    id: `sub_tunnel_${variant}`,
    ship: shipName,
    kind: 'tunnel',
    entry: [MAX_R + 3.0, 0.58, tunZ],
    center: [0, 0.58, tunZ],
    exit: [-(MAX_R + 3.0), 0.58, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 3.1,
  };
  return root;
}

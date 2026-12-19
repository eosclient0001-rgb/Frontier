import * as THREE from 'three';
import {
  createBreakableDeckGap,
  evalDamageSDF,
  generateShipDamage,
  inRaceTunnelCore,
} from './damage';
import { MeshBatcher, v3, type Vec3 } from './geom';
import { addBarnacleCluster, addStaghornCoral, addTableCoral, addTubeSponge } from './marineLife';
import { MaterialLibrary, type MaterialKey } from './materials';
import { addBarrel, addCapstan, addCrate, addSternLantern, getPropPalette } from './props';
import {
  addBelayingPinRail,
  addBlockAndTackle,
  addCleatBelayed,
  addFlemishCoil,
  addFrayedRopeEnd,
  addRobandLashings,
  addSparCloveHitch,
  addStayMouseCollar,
  addTrefoilKnot,
  DynamicRopeBuilder,
  getRigPalette,
  solveVerletRope,
} from './rigging';
import { clamp, createRng, lerp, noise2D, smoothstep } from './rng';
import { DEFAULT_DAMAGE, type AnimatedRig, type DamageConfig, type EnvironmentVariant } from './types';

export interface MoreOldShipResult {
  group: THREE.Group;
  animated: AnimatedRig[];
}

function addHullFouling(
  b: MeshBatcher,
  evalHull: (u: number, v: number, side: 1 | -1) => Vec3,
  seed: number,
  count: number
): void {
  const rng = createRng(seed);
  for (let k = 0; k < count; k++) {
    const u = lerp(0.10, 0.90, rng());
    const v = lerp(0.55, 0.96, rng());
    const side: 1 | -1 = k % 2 === 0 ? 1 : -1;
    const p = evalHull(u, v, side);
    b.pushTransform([p.x + side * 0.08, p.y, p.z], [0, rng() * Math.PI * 2, side * -1.0]);
    if (k % 3 === 0) addBarnacleCluster(b, seed + k * 29, 0.5 + rng() * 0.45, 5);
    else if (k % 3 === 1) addStaghornCoral(b, seed + k * 37, 0.55 + rng() * 0.5, k % 2 === 0);
    else if (k % 2 === 0) addTableCoral(b, seed + k * 41, 0.5 + rng() * 0.45);
    else addTubeSponge(b, seed + k * 43, 0.5 + rng() * 0.45);
    b.popMatrix();
  }
}

/** Smooth-normal tattered horizontal bamboo-battened Chinese junk lug sail! */
function addJunkBattenedSail(
  b: MeshBatcher,
  sailMat: MaterialKey,
  trimMat: MaterialKey,
  battenMat: MaterialKey,
  ropeMat: MaterialKey,
  width: number,
  drop: number,
  battenCount: number,
  seed: number
): { leechPoints: THREE.Vector3[]; boomTip: THREE.Vector3 } {
  const nu = 16;
  const nv = 12;
  const grid: Vec3[][] = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    // Slight curved flared trapezoid silhouette typical of Ming junk sails
    const wTop = width * 0.88;
    const wBot = width * 1.06;
    const row: Vec3[] = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const w = lerp(wTop, wBot, v);
      const x = (u - 0.34) * w; // lug sail extends ~66% aft of mast!
      const battenWave = Math.abs(Math.sin(v * battenCount * Math.PI)) * 0.14;
      const billow = Math.sin(v * Math.PI * 0.92) * 0.68 * Math.sin(u * Math.PI) + battenWave;
      const dropScale = 0.82 + 0.18 * Math.sin(u * Math.PI * 0.85);
      row.push({ x, y: -v * drop * dropScale, z: billow });
    }
    grid.push(row);
  }
  const nrm: Vec3[][] = [];
  for (let i = 0; i <= nu; i++) {
    const row: Vec3[] = [];
    const ip = Math.max(0, i - 1), inx = Math.min(nu, i + 1);
    for (let j = 0; j <= nv; j++) {
      const jp = Math.max(0, j - 1), jnx = Math.min(nv, j + 1);
      const dux = grid[inx][j].x - grid[ip][j].x, duy = grid[inx][j].y - grid[ip][j].y, duz = grid[inx][j].z - grid[ip][j].z;
      const dvx = grid[i][jnx].x - grid[i][jp].x, dvy = grid[i][jnx].y - grid[i][jp].y, dvz = grid[i][jnx].z - grid[i][jp].z;
      const nx = dvy * duz - dvz * duy, ny = dvz * dux - dvx * duz, nz = dvx * duy - dvy * duz;
      const l = Math.hypot(nx, ny, nz) || 1;
      row.push({ x: nx / l, y: ny / l, z: nz / l });
    }
    nrm.push(row);
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      // Torn bottom-edge wreck holes
      if (j > nv - 4 && noise2D(i * 0.9 + seed, j * 1.4, seed) > 0.16) continue;
      if (i > nu - 3 && j > 3 && j < 8 && noise2D(i * 1.5, j * 1.2, seed + 17) > 0.12) continue;
      const isBand = j === 0 || j === nv - 1 || j === Math.floor(nv / 2);
      b.addSmoothQuad(isBand ? trimMat : sailMat, grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j], nrm[i][j], nrm[i][j + 1], nrm[i + 1][j + 1], nrm[i + 1][j]);
    }
  }

  // Prominent curved horizontal bamboo battens spanning across the lug sail!
  const leechPoints: THREE.Vector3[] = [];
  for (let k = 0; k <= battenCount; k++) {
    const v = k / battenCount;
    const j = Math.round(v * nv);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= nu; i += 2) {
      const p = grid[i][j];
      pts.push(v3(p.x, p.y, p.z + 0.05));
    }
    const r = k === 0 || k === battenCount ? 0.095 : 0.048;
    b.addTube(battenMat, pts, r, 5, true, true);
    const last = pts[pts.length - 1];
    leechPoints.push(last);
    // Tiny knotted euphroe tying collar on each batten's trailing leech end!
    addTrefoilKnot(b, ropeMat, last, 0.024, 0.95, 10, 3);
  }
  return { leechPoints, boomTip: leechPoints[leechPoints.length - 1] };
}

/**
 * 1. Ming-Era Chinese Treasure Junk (~29m) — *Golden Phoenix* / *Jade Dragon*.
 * Broad flat-bottomed flared hull with iconic high sweeping vermilion/gold transom
 * stern gallery, blunt upturned shovel bow with painted twin bow eyes, 3 raked junk
 * masts carrying bamboo-battened lug sails with fan-like euphroe sheetlet tackles,
 * seed-driven procedural breach forming a wide port-to-starboard drive-through tunnel,
 * and a breakable wooden cargo hatch gap!
 */
export function buildChineseJunk(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  gravity: THREE.Vector3 = v3(0, -1, 0),
  damage: DamageConfig = DEFAULT_DAMAGE
): MoreOldShipResult {
  const isO = variant === 'ocean';
  const oakA: MaterialKey = isO ? 'oak_wet_mid' : 'oak_weathered';
  const oakDark: MaterialKey = isO ? 'oak_wet_dark' : 'oak_dark';
  const ribMat: MaterialKey = isO ? 'oak_wet_rib' : 'oak_rib_inner';
  const splMat: MaterialKey = isO ? 'oak_wet_mid' : 'oak_splinter';
  const deckMat: MaterialKey = isO ? 'oak_wet_dark' : 'oak_deck_mid';
  const trimRed: MaterialKey = isO ? 'oak_wet_trim' : 'junk_vermilion';
  const trimGold: MaterialKey = isO ? 'oak_wet_trim' : 'junk_gold';
  const sailMat: MaterialKey = isO ? 'sail_canvas_wet' : 'sail_canvas';
  const mastMat: MaterialKey = isO ? 'mast_pine_wet' : 'mast_pine';
  const rigPal = getRigPalette(variant);
  const pp = getPropPalette(variant);
  const grav = gravity.clone().normalize();
  const wind = isO ? v3(0.08, 0.01, -0.04) : v3(0.10, 0, 0.05);
  const b = new MeshBatcher();
  const dyn = new DynamicRopeBuilder(variant);

  const LEN = 29.0;
  const MAX_HB = 4.65;
  const shipName = isO ? 'OldJunk_Jade_Dragon' : 'OldJunk_Golden_Phoenix';

  // Seed-driven procedural damage + guaranteed wide port-to-starboard drive-through tunnel at u=0.66 (cleanly clear of mainmast at u=0.49!)
  const zones = generateShipDamage('chinese-junk', damage, { u: 0.66, v: 0.50, ru: 0.125, rv: 0.40, uJitter: 0.010 }, 2);
  const tun = zones[0];
  const rng = createRng(7101 + damage.seed);

  const sheerY = (u: number): number => {
    const uc = clamp(u, 0, 1);
    const base = 3.95;
    const highStern = (1 - smoothstep(0.22, 0.34, uc)) * 2.85 + Math.pow(smoothstep(0.36, 0.0, uc), 1.8) * 1.45;
    const shovelBow = Math.pow(smoothstep(0.68, 1.0, uc), 1.8) * 2.05;
    return base + highStern + shovelBow;
  };
  const deckY = (u: number): number => (u < 0.28 ? sheerY(u) - 0.85 : 3.25 + Math.pow((u - 0.54) * 2, 2) * 0.65);

  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    const z = (uc - 0.5) * LEN;
    // Characteristic broad blunt upturned transom bow & wide flared stern!
    const hb =
      uc < 0.28
        ? MAX_HB * lerp(0.76, 1.0, Math.pow(uc / 0.28, 0.65))
        : uc < 0.72
          ? MAX_HB
          : MAX_HB * lerp(1.0, 0.48, Math.pow((uc - 0.72) / 0.28, 1.45));
    const sh = sheerY(uc);
    // Flat-bottomed hard-chine junk cross-section flaring cleanly outward
    const flatBot = vc < 0.14 ? lerp(0.45, 0.86, vc / 0.14) : lerp(0.86, 1.06, Math.pow((vc - 0.14) / 0.86, 0.75));
    const bowRake = smoothstep(0.78, 1.0, uc) * Math.pow(vc, 1.2) * 2.15;
    const sternRake = smoothstep(0.18, 0.0, uc) * Math.pow(vc, 1.1) * -1.45;
    const keelLift = Math.pow(smoothstep(0.78, 1.0, uc), 2.0) * (1 - vc) * 1.45 + Math.pow(smoothstep(0.20, 0.0, uc), 2.0) * (1 - vc) * 1.15;
    return { x: side * hb * flatBot, y: lerp(0.14, sh, Math.pow(vc, 0.92)) + keelLift, z: z + bowRake + sternRake };
  };

  // Curved thick structural bulkheads/ribs (CARVED CLEAR inside the drive-through tunnel core!)
  for (let r = 1; r < 27; r++) {
    const u = r / 27;
    if (inRaceTunnelCore(u, zones, 0.82)) {
      // Only leave tiny dramatic overhead arch stub ribs near the sheer so the tunnel is 100% drive-through!
      for (const side of [-1, 1] as const) {
        const p0 = evalHull(u, 0.84, side), p1 = evalHull(u, 0.98, side);
        b.addCurvedBeam(ribMat, [v3(p0.x - side * 0.1, p0.y, p0.z), v3(p1.x - side * 0.1, p1.y, p1.z)], 0.16, 0.22, undefined, true, true, splMat, true, false);
      }
      continue;
    }
    for (const side of [-1, 1] as const) {
      const brk = evalDamageSDF(u, 0.80, side, zones) < 0;
      const vTop = brk ? lerp(0.45, 0.92, rng()) : 0.98;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 7; k++) {
        const p = evalHull(u, (k / 7) * vTop, side);
        pts.push(v3(p.x - side * 0.10, p.y + 0.03, p.z));
      }
      b.addCurvedBeam(ribMat, pts, 0.16, 0.22, undefined, true, true, splMat, false, brk);
    }
  }

  // 16 discrete curved plank strakes with vermilion & gold sheer frieze + procedural breaches!
  const strakes = 16;
  for (const side of [-1, 1] as const) {
    for (let s = 0; s < strakes; s++) {
      const vm = (s + 0.5) / strakes;
      const isRed = s === 13 || s === 14;
      const isGold = s === 15;
      const baseH = (1 / strakes) * (vm < 0.35 ? 1.18 : 0.94);
      let run: THREE.Vector3[] = [];
      let wasB = false;
      const flush = (bE: boolean) => {
        if (run.length >= 2) {
          const mat = isGold ? trimGold : isRed ? trimRed : (s === 8 ? oakDark : s % 3 === 0 ? oakDark : oakA);
          b.addCurvedBeam(mat, run, s === 8 ? 0.20 : 0.12, (t) => {
            const p = run[Math.min(run.length - 1, Math.floor(t * (run.length - 1)))];
            return sheerY(clamp(p.z / LEN + 0.5, 0, 1)) * baseH;
          }, undefined, true, true, splMat, wasB, bE);
        }
        run = [];
      };
      for (let i = 0; i <= 44; i++) {
        const u = i / 44;
        if (evalDamageSDF(u, vm, side, zones) < 0) {
          flush(true);
          wasB = true;
        } else {
          const p = evalHull(u, vm, side);
          run.push(v3(p.x, p.y, p.z));
        }
      }
      flush(false);
    }
    // Iconic traditional painted twin apotropaic dragon eyes centered cleanly on the blunt bow cheeks!
    const eyeP = evalHull(0.91, 0.78, side);
    b.pushTransform([eyeP.x + side * 0.12, eyeP.y, eyeP.z], [0, side * 0.22, Math.PI * 0.5]);
    b.addCylinder('radome_white', 0.42, 0.42, 0.05, 14);
    b.addCylinder('interior_void', 0.20, 0.20, 0.08, 12);
    b.popMatrix();
  }

  // Blunt flared transom bow bulkhead & grand ornate high stern transom with twin overhanging galleries!
  for (const [endU, isStern] of [[0.002, true], [0.998, false]] as const) {
    const tPts: Vec3[][] = [];
    for (let j = 0; j <= 8; j++) {
      const v = j / 8;
      const pS = evalHull(endU, v, -1), pP = evalHull(endU, v, 1);
      const row: Vec3[] = [];
      for (let i = 0; i <= 6; i++) {
        const f = lerp(-1, 1, i / 6);
        row.push({ x: lerp(pS.x, pP.x, i / 6), y: pP.y, z: pP.z + (isStern ? -1 : 1) * (1 - f * f) * 0.22 });
      }
      tPts.push(row);
    }
    b.addThickShellGrid(tPts, 0.22, () => true, (j) => (j >= 7 ? trimGold : j >= 4 ? trimRed : oakDark), oakDark, splMat, !isStern);
  }
  // Ornate twin golden stern lanterns mounted solidly on iron posts atop the stern transom rail!
  const stTop = evalHull(0.002, 1.0, 1);
  for (const sx of [-1.85, 0, 1.85]) {
    const postH = sx === 0 ? 0.85 : 0.55;
    b.addCylinder(trimGold, 0.05, 0.065, postH + 0.35, 6, sx, stTop.y + postH * 0.35, stTop.z - 0.14);
    b.pushTransform([sx, stTop.y + postH, stTop.z - 0.14], [-0.08, 0, sx * 0.04]);
    addSternLantern(b, pp, sx === 0 ? 0.98 : 0.74);
    b.popMatrix();
  }
  b.addBox(trimGold, 6.2, 0.22, 1.35, 0, stTop.y - 1.45, stTop.z - 0.65);
  b.addBox('glass_dark', 4.6, 0.92, 0.25, 0, stTop.y - 2.15, stTop.z - 0.16);
  // Sweeping fenestrated hanging junk rudder
  b.pushTransform([0, 0.25, -LEN * 0.49], [0, -0.35, 0]);
  b.addExtrudedPoly(oakDark, [[-0.14, 0], [0.14, 0], [0.08, -1.95], [-0.08, -1.95]], 0.1, 4.8);
  b.popMatrix();

  // Flat-ish cambered deck + wide breakable cargo hatch hole at u=0.42 AND open tunnel roof!
  const gapU0 = 0.35, gapU1 = 0.47, gapHW = 1.95;
  const dNu = 38, dNx = 8;
  const dPts: Vec3[][] = [];
  for (let i = 0; i <= dNu; i++) {
    const u = i / dNu;
    const dy = deckY(u);
    const vE = clamp(dy / sheerY(u), 0.2, 0.95);
    const pS = evalHull(u, vE, -1), pP = evalHull(u, vE, 1);
    const row: Vec3[] = [];
    for (let j = 0; j <= dNx; j++) {
      const f = lerp(-1, 1, j / dNx);
      row.push({ x: lerp(pS.x * 0.94, pP.x * 0.94, j / dNx), y: dy + (1 - f * f) * 0.14, z: pP.z });
    }
    dPts.push(row);
  }
  b.addThickShellGrid(
    dPts, 0.12,
    (i, j) => {
      const u = (i + 0.5) / dNu;
      const x = dPts[i][j].x;
      // Leave clean open hole beneath the breakable deck gap & keep drive-through tunnel floor clean!
      if (u > gapU0 && u < gapU1 && Math.abs(x) < gapHW) return false;
      if (inRaceTunnelCore(u, zones, 0.72) && Math.abs(x) < 2.2) return true; // intact overhead bridge deck framing tunnel!
      return true;
    },
    (_, j) => (j % 3 === 0 ? oakA : deckMat),
    oakDark, splMat, false
  );
  // Smooth continuous reinforced lower hull floor planking seated flush INSIDE the drive-through tunnel!
  const tunZ = (tun.u - 0.5) * LEN;
  b.addBox(deckMat, MAX_HB * 1.56, 0.18, tun.ru * LEN * 1.65, 0, 0.35, tunZ);
  // Painted curved portal hazard arch trim around the junk's tunnel opening
  b.addBox(trimRed, 6.2, 2.5, 0.22, 0, deckY(0.32) + 1.25, (0.28 - 0.5) * LEN);
  b.addBox('interior_void', 1.15, 1.85, 0.28, 0, deckY(0.32) + 0.92, (0.28 - 0.5) * LEN);
  b.pushTransform([-2.4, deckY(0.76) + 0.14, (0.76 - 0.5) * LEN]);
  addCapstan(b, pp, 0.85);
  b.popMatrix();
  b.pushTransform([2.2, deckY(0.32) + 0.14, (0.32 - 0.5) * LEN], [0.2, 0.4, 1.1]);
  addBarrel(b, pp, 0.30, 0.86);
  b.popMatrix();

  // --- 3 Iconic Unstayed/Lightly-Stayed Raked Junk Masts + Bamboo-Battened Lug Sails & Euphroe Rigging! ---
  const addJunkMast = (u: number, h: number, rBot: number, rake: number, sailW: number, sailH: number, yaw: number, withSail: boolean, seed: number) => {
    const z = (u - 0.5) * LEN;
    const dy = deckY(u);
    const fullH = h + dy - 0.5;
    b.pushTransform([0, 0.5, z], [-rake, 0, 0]);
    b.addSplinteredMast(mastMat, splMat, rBot, rBot * 0.54, fullH, 10, true, false, seed);
    for (let w = 1; w <= 3; w++) {
      const wy = dy - 0.5 + w * 2.5;
      if (wy < fullH - 0.8) addSparCloveHitch(b, rigPal.standing, v3(0, wy, 0), v3(0, 1, 0), rBot * 0.85, 0.024, 3.0, false, undefined, 4);
    }
    b.popMatrix();
    const mHead = v3(0, dy + h * 0.82, z - Math.sin(rake) * (dy + h * 0.82 - 0.5));
    const pinRail = v3(0, dy + 0.88, z - rBot - 0.72);
    addBelayingPinRail(b, rigPal, pinRail, 0, 1.5, 4, seed);
    addFlemishCoil(b, rigPal.running, v3(-rBot - 0.72, dy + 0.14, z), 0.44, 0.028, 3.8, seed);

    if (withSail) {
      const sy = dy + h * 0.74;
      const sz = z - Math.sin(rake) * (sy - 0.5);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI * 0.5 + yaw, 0.24));
      const m4 = new THREE.Matrix4().compose(v3(0.28, sy, sz), q, v3(1, 1, 1));
      addSparCloveHitch(b, rigPal.standing, v3(0, sy, sz), v3(0, 1, 0), rBot * 0.76, 0.036, 3.5, true, grav, 4);
      addBlockAndTackle(b, rigPal, mHead, v3(0.28, sy + 0.18, sz), 0.22, 0.022, 3, 1.02, grav);
      b.pushTransform([0.28, sy, sz], [0, Math.PI * 0.5 + yaw, 0.24]);
      const { leechPoints } = addJunkBattenedSail(b, sailMat, isO ? 'sail_canvas_wet' : 'sail_stripe_red', mastMat, rigPal.knot, sailW, sailH, 6, seed);
      b.popMatrix();

      // Fan-like multiple euphroe sheetlet lines connecting EVERY bamboo batten's leech end to one master sheet block!
      const masterBlock = v3(-1.85, dy + 1.45, z - sailW * 0.58);
      const deckCleat = v3(-2.15, dy + 0.28, z - sailW * 0.62);
      addCleatBelayed(b, rigPal, deckCleat, [0, 0.3, 0], 1.1, true, true);
      addBlockAndTackle(b, rigPal, masterBlock, deckCleat.clone().add(v3(0, 0.14, 0)), 0.24, 0.022, 3, 1.02, grav);
      for (let k = 0; k < leechPoints.length; k++) {
        const wp = leechPoints[k].clone().applyMatrix4(m4);
        b.addTube(rigPal.running, solveVerletRope(wp, masterBlock, 1.035 + k * 0.008, 12, { gravity: grav, wind }), 0.018, 3);
      }
    }
    return { mHead, base: v3(0, dy + 1.1, z), rBot };
  };

  // Foremast raked forward (+0.16), giant mainmast, aft mizzenmast — placed clear of u=0.58 tunnel!
  const fore = addJunkMast(0.84, 10.6, 0.26, -0.16, 6.2, 5.4, 0.28, true, 721);
  const main = addJunkMast(0.49, 15.8, 0.38, 0.06, 9.2, 7.8, -0.22, true, 723);
  const miz = addJunkMast(0.18, 9.8, 0.24, 0.12, 5.8, 4.8, 0.34, true, 725);
  // Light sagging preventer stays connecting the 3 junk masts with stay-mouse collars!
  const noseM = addStayMouseCollar(b, rigPal, main.mHead, v3(0, 1, 0), main.rBot * 0.72, new THREE.Vector3().subVectors(fore.base, main.mHead), 0.04);
  dyn.addCatenary(rigPal.standing, noseM, fore.base, 1.03, 0.04, 18, { gravity: grav, wind, swayAmp: 0.14, seed: 727 });
  dyn.addCatenary(rigPal.standing, miz.mHead, main.base, 1.032, 0.034, 18, { gravity: grav, wind, swayAmp: 0.14, seed: 728 });
  const snapJ = dyn.addDangling(rigPal.running, main.mHead.clone().add(v3(0.4, -0.2, 0.3)), 7.2, 0.026, 12, { gravity: grav, wind, floorY: deckY(0.5) + 0.2, seed: 729, swayAmp: 0.28 });
  addFrayedRopeEnd(b, rigPal.knot, snapJ[snapJ.length - 1], v3(0, -1, 0), 0.026, 7);

  if (isO) addHullFouling(b, evalHull, 7300, 16);

  const root = new THREE.Group();
  root.name = shipName;
  root.add(b.build('Junk_HullAndRig', mats));
  const dynBuilt = dyn.build('Junk_DynamicRopes', mats);
  root.add(dynBuilt.group);

  // Independent breakable wooden deck-drop gap spanning the open hold hatch!
  const gapZ = ((gapU0 + gapU1) * 0.5 - 0.5) * LEN;
  const breakGap = createBreakableDeckGap(
    mats, `junk_hatch_${variant}`, shipName,
    v3(0, deckY(0.41) + 0.08, gapZ), gapHW * 1.92, (gapU1 - gapU0) * LEN * 0.94,
    'wood-planks', variant, 7400 + damage.seed
  );
  root.add(breakGap);

  // Expose exact local-space drive-through portal metadata
  root.userData.tunnelPortal = {
    id: `junk_tunnel_${variant}`,
    ship: shipName,
    kind: 'tunnel',
    entry: [MAX_HB + 3.2, 0.55, tunZ],
    center: [0, 0.55, tunZ],
    exit: [-(MAX_HB + 3.2), 0.55, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 3.1,
  };
  return { group: root, animated: [dynBuilt.rig] };
}

/**
 * 2. Ancient Greco-Roman War Trireme (~27m) — *Aegis* / *Poseidon*.
 * Sleek narrow oar-driven warship with heavy bronze triple-bladed battering ram,
 * high sweeping recurved multi-plume aphlaston stern tail, painted bow eyes, outboard
 * rowing outrigger (apostis) bristling with 3 staggered tiers of snapped oars, bronze-rimmed
 * hoplite shields, wide breached drive-through midship gap, breakable central catwalk gap,
 * and square-rigged mast + artemon bow mast with full simulated catenary rigging!
 */
export function buildRomanTrireme(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  gravity: THREE.Vector3 = v3(0, -1, 0),
  damage: DamageConfig = DEFAULT_DAMAGE
): MoreOldShipResult {
  const isO = variant === 'ocean';
  const oakA: MaterialKey = isO ? 'oak_wet_mid' : 'oak_weathered';
  const oakDark: MaterialKey = isO ? 'oak_wet_dark' : 'oak_dark';
  const ribMat: MaterialKey = isO ? 'oak_wet_rib' : 'oak_rib_inner';
  const splMat: MaterialKey = isO ? 'oak_wet_mid' : 'oak_splinter';
  const redMat: MaterialKey = isO ? 'oak_wet_trim' : 'junk_vermilion';
  const bronze: MaterialKey = isO ? 'bronze_verdigris' : 'trireme_bronze';
  const sailMat: MaterialKey = isO ? 'sail_canvas_wet' : 'sail_canvas';
  const mastMat: MaterialKey = isO ? 'mast_pine_wet' : 'mast_pine';
  const rigPal = getRigPalette(variant);
  const pp = getPropPalette(variant);
  const grav = gravity.clone().normalize();
  const wind = isO ? v3(0.08, 0.01, -0.04) : v3(0.11, 0, 0.05);
  const b = new MeshBatcher();
  const dyn = new DynamicRopeBuilder(variant);

  const LEN = 27.0;
  const MAX_HB = 2.65;
  const shipName = isO ? 'OldTrireme_Poseidon' : 'OldTrireme_Aegis';

  const zones = generateShipDamage('roman-trireme', damage, { u: 0.63, v: 0.60, ru: 0.115, rv: 0.40, uJitter: 0.012 }, 2);
  const tun = zones[0];
  const rng = createRng(7501 + damage.seed);

  const sheerY = (u: number): number => {
    const uc = clamp(u, 0, 1);
    return 1.95 + Math.pow(smoothstep(0.28, 0.0, uc), 2.1) * 2.15 + Math.pow(smoothstep(0.78, 1.0, uc), 2.2) * 0.95;
  };
  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    const z = (uc - 0.5) * LEN;
    const hb =
      uc < 0.24
        ? MAX_HB * Math.pow(uc / 0.24, 0.62)
        : uc < 0.72
          ? MAX_HB
          : MAX_HB * Math.pow(Math.max(0.02, (1 - uc) / 0.28), 0.74);
    const section = Math.pow(Math.sin(vc * Math.PI * 0.5), 0.56);
    const sternLift = Math.pow(smoothstep(0.22, 0.0, uc), 2.4) * (1 - vc) * 1.45;
    return { x: side * hb * section, y: lerp(0.14 + sternLift, sheerY(uc), Math.pow(vc, 0.92)), z };
  };

  // Continuous keel extending forward into the fierce TRIPLE-BLADED BRONZE BATTERING RAM (embolon)!
  const ramBase = v3(0, 0.55, LEN * 0.48);
  const ramTip = v3(0, 0.42, LEN * 0.50 + 3.25);
  b.addCurvedBeam(oakDark, [v3(0, 0.16, -LEN * 0.46), v3(0, 0.14, 0), v3(0, 0.32, LEN * 0.46), ramBase], 0.32, 0.48);
  // Sculpted bronze flared triple-finned ram casing
  b.addTube(bronze, [ramBase.clone().add(v3(0, 0, -0.5)), ramBase.clone().lerp(ramTip, 0.55), ramTip], (t) => lerp(0.42, 0.12, t), 8, true, true, 1.35);
  for (const dy of [-0.18, 0, 0.18]) {
    b.addTube(bronze, [ramBase.clone().add(v3(0, dy, 0.2)), ramTip.clone().add(v3(0, dy * 0.55, 0.22))], 0.048, 5, true, true);
  }
  // Curved upright stolos bow ornament curving smoothly above the ram
  const bowTop = evalHull(0.985, 1.0, 1);
  b.addTube(redMat, [ramBase.clone().add(v3(0, 0.35, -0.15)), v3(0, bowTop.y + 0.55, bowTop.z + 0.35), v3(0, bowTop.y + 1.65, bowTop.z - 0.15)], (t) => lerp(0.24, 0.09, t), 7, true, true);

  // Iconic high recurved multi-plume Aphlaston swan-tail stern ornament (-Z end)!
  const stBase = evalHull(0.015, 1.0, 1);
  for (let p = -2; p <= 2; p++) {
    const spread = p * 0.18;
    const lenMul = 1 - Math.abs(p) * 0.10;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const a = t * Math.PI * 1.15;
      pts.push(v3(
        spread * (0.3 + t * 1.4),
        stBase.y + t * 3.4 * lenMul + Math.sin(a) * 0.45,
        stBase.z - Math.sin(a) * 1.25 + Math.pow(t, 2.2) * 1.95
      ));
    }
    b.addTube(p === 0 ? bronze : redMat, pts, (t) => lerp(0.14, 0.032, t), 5, true, true);
  }

  // Curved rib frames (carved cleanly clear inside the drive-through breach tunnel!)
  for (let r = 2; r < 27; r++) {
    const u = r / 28;
    if (inRaceTunnelCore(u, zones, 0.85)) continue;
    for (const side of [-1, 1] as const) {
      const brk = evalDamageSDF(u, 0.78, side, zones) < 0;
      const vTop = brk ? lerp(0.45, 0.90, rng()) : 0.98;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 6; k++) {
        const p = evalHull(u, (k / 6) * vTop, side);
        pts.push(v3(p.x - side * 0.07, p.y + 0.02, p.z));
      }
      b.addCurvedBeam(ribMat, pts, 0.11, 0.15, undefined, true, true, splMat, false, brk);
    }
  }

  // 12 discrete curved oak hull strakes + crimson trim band + outboard apostis oar outrigger + snapped oars + hoplite shields!
  const strakes = 12;
  for (const side of [-1, 1] as const) {
    for (let s = 0; s < strakes; s++) {
      const vm = (s + 0.5) / strakes;
      const baseH = (1 / strakes) * (vm < 0.35 ? 1.2 : 0.96);
      let run: THREE.Vector3[] = [];
      let wasB = false;
      const flush = (bE: boolean) => {
        if (run.length >= 2) {
          const mat = s >= 10 ? redMat : s === 5 ? oakDark : (s % 3 === 0 ? oakDark : oakA);
          b.addCurvedBeam(mat, run, s === 5 ? 0.16 : 0.09, (t) => {
            const p = run[Math.min(run.length - 1, Math.floor(t * (run.length - 1)))];
            return sheerY(clamp(p.z / LEN + 0.5, 0, 1)) * baseH;
          }, undefined, true, true, splMat, wasB, bE);
        }
        run = [];
      };
      for (let i = 0; i <= 42; i++) {
        const u = i / 42;
        if (evalDamageSDF(u, vm, side, zones) < 0) {
          flush(true);
          wasB = true;
        } else {
          const p = evalHull(u, vm, side);
          run.push(v3(p.x, p.y, p.z));
        }
      }
      flush(false);
    }

    // Painted Greco-Roman marble eye (ophthalmos) centered cleanly on bow cheek
    const ep = evalHull(0.88, 0.78, side);
    b.pushTransform([ep.x + side * 0.10, ep.y, ep.z], [0, side * 0.14, Math.PI * 0.5]);
    b.addCylinder('radome_white', 0.34, 0.34, 0.04, 12);
    b.addCylinder('interior_void', 0.16, 0.16, 0.075, 10);
    b.popMatrix();

    // Terraced outboard rowing outrigger (apostis) & 3 staggered tiers of snapped tapering oars!
    for (let oi = 0; oi < 11; oi++) {
      const ou = lerp(0.18, 0.80, oi / 10);
      if (evalDamageSDF(ou, 0.80, side, zones) < 0.05) continue;
      for (let tier = 0; tier < 3; tier++) {
        if (rng() < 0.38) continue;
        const ov = 0.56 + tier * 0.18;
        const op = evalHull(ou + tier * 0.012, ov, side);
        const len = lerp(2.6, 4.4, rng());
        const tip = v3(op.x + side * len, op.y - lerp(0.6, 1.5, rng()), op.z + (rng() - 0.5) * 1.1);
        b.addTube(oakA, [v3(op.x - side * 0.5, op.y + 0.18, op.z), v3(op.x, op.y, op.z), tip], (t) => lerp(0.044, 0.022, t), 4, true, true);
      }
      // Bronze-rimmed round hoplite aspis shields slung along the intact outrigger rail
      if (oi % 2 === 0 && rng() > 0.25) {
        const sp = evalHull(ou, 0.96, side);
        b.pushTransform([sp.x + side * 0.22, sp.y + 0.18, sp.z], [(rng() - 0.5) * 0.25, 0, Math.PI * 0.5]);
        b.addCylinder(bronze, 0.42, 0.42, 0.05, 10);
        b.addCylinder(redMat, 0.32, 0.32, 0.065, 10);
        b.popMatrix();
        addTrefoilKnot(b, rigPal.knot, v3(sp.x + side * 0.20, sp.y + 0.42, sp.z), 0.022, 0.9, 10, 3);
      }
    }

    // Twin broad stern steering oars lashed with knotted hemp collars!
    const stP = evalHull(0.14, 0.86, side);
    b.addTube(oakDark, [v3(stP.x, stP.y + 0.85, stP.z + 0.2), v3(stP.x + side * 0.45, -0.35, stP.z - 1.15)], 0.078, 6, true, true);
    addSparCloveHitch(b, rigPal.knot, v3(stP.x + side * 0.14, stP.y + 0.2, stP.z - 0.2), v3(0, 1, 0), 0.09, 0.026, 3.0, true, grav, 4);
  }

  // Raised central fighting deck catwalk (trimmed cleanly inside narrow bow; flush tunnel floor inside hull!)
  const tunZ = (tun.u - 0.5) * LEN;
  b.addBox(oakA, 2.2, 0.10, 6.2, 0, 2.15, -LEN * 0.32);
  b.addBox(oakA, 1.45, 0.10, 3.2, 0, 2.15, LEN * 0.37);
  b.addBox(oakDark, MAX_HB * 1.50, 0.16, tun.ru * LEN * 1.75, 0, 0.32, tunZ);
  b.pushTransform([0.85, 0.55, -7.2], [0.1, 0.5, -0.2]);
  addCrate(b, pp, 0.72, 0.54, 0.58, false);
  b.popMatrix();

  // --- Snapped Mainmast (u=0.48) + Raked Artemon Foremast (u=0.82) + Simulated Knotted Rigging! ---
  const mZ = -0.5;
  const mH = 12.2;
  b.pushTransform([0, 0.45, mZ]);
  b.addSplinteredMast(mastMat, splMat, 0.26, 0.14, mH, 10, true, false, 761);
  b.popMatrix();
  for (const wy of [3.2, 6.4, 9.2]) addSparCloveHitch(b, rigPal.standing, v3(0, wy, mZ), v3(0, 1, 0), 0.22, 0.024, 3.0, false, undefined, 4);
  const mHead = v3(0, 9.8, mZ);
  const yY = 8.85, yLen = 11.4, yRoll = 0.34, yYaw = -0.26;
  addSparCloveHitch(b, rigPal.standing, v3(0, yY, mZ), v3(0, 1, 0), 0.22, 0.036, 3.5, true, grav, 4);
  b.pushTransform([0, yY, mZ + 0.26], [0, yYaw, yRoll]);
  b.pushTransform([0, 0, 0], [0, 0, -Math.PI * 0.5]);
  b.addSplinteredMast(mastMat, splMat, 0.12, 0.06, yLen * 0.5, 7, false, false, 763);
  b.popMatrix();
  b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
  b.addSplinteredMast(mastMat, splMat, 0.12, 0.06, yLen * 0.46, 7, true, false, 765);
  b.popMatrix();
  addRobandLashings(b, rigPal.knot, v3(-yLen * 0.40, 0, 0), v3(yLen * 0.40, 0, 0), 0.10, 0.08, 0.018, 10);
  // Crimson-bordered tattered square trireme sail (smooth normal)
  const sNu = 18, sNv = 8;
  const sg: Vec3[][] = [];
  for (let i = 0; i <= sNu; i++) {
    const u = i / sNu;
    const hem = clamp(0.28 + Math.pow(Math.abs(Math.sin(u * Math.PI * 3.0 + 7)), 0.72) * 0.62, 0.15, 1.0);
    const row: Vec3[] = [];
    for (let j = 0; j <= sNv; j++) {
      const v = j / sNv;
      row.push({ x: (u - 0.5) * yLen * 0.84, y: -0.14 - v * 4.8 * hem, z: 0.14 + Math.sin(v * Math.PI * 0.88) * 0.88 * Math.sin(u * Math.PI) });
    }
    sg.push(row);
  }
  for (let i = 0; i < sNu; i++) {
    for (let j = 0; j < sNv; j++) {
      const mat = i < 2 || i >= sNu - 2 || j === 0 ? (isO ? 'sail_canvas_wet' : 'sail_stripe_red') : sailMat;
      b.addFlatQuad(mat, sg[i][j], sg[i][j + 1], sg[i + 1][j + 1], sg[i + 1][j]);
    }
  }
  b.popMatrix();

  // Raked forward artemon bow mast
  const aBase = v3(0, 1.65, LEN * 0.34);
  b.pushTransform(aBase, [0.58, 0, 0]);
  b.addSplinteredMast(mastMat, splMat, 0.17, 0.09, 6.2, 8, true, false, 769);
  b.popMatrix();

  // Knotted forestay (to bow stolos), backstay (to stern aphlaston), 2-per-side shrouds to cleats & halyard tackle!
  const bowTie = v3(0, bowTop.y + 0.55, bowTop.z + 0.25);
  const stTie = v3(0, stBase.y + 1.45, stBase.z - 0.65);
  const noseF = addStayMouseCollar(b, rigPal, mHead, v3(0, 1, 0), 0.19, new THREE.Vector3().subVectors(bowTie, mHead), 0.04);
  addSparCloveHitch(b, rigPal.knot, bowTie, v3(0, 1, -0.2), 0.18, 0.034, 3.0, true, grav, 4);
  dyn.addCatenary(rigPal.standing, noseF, bowTie, 1.028, 0.04, 20, { gravity: grav, wind, swayAmp: 0.14, seed: 771 });
  addSparCloveHitch(b, rigPal.knot, stTie, v3(0, 1, 0.3), 0.18, 0.032, 3.0, true, grav, 4);
  dyn.addCatenary(rigPal.standing, mHead.clone().add(v3(0, -0.15, -0.2)), stTie, 1.03, 0.036, 20, { gravity: grav, wind, swayAmp: 0.15, seed: 772 });
  addBlockAndTackle(b, rigPal, mHead.clone().add(v3(0, -0.6, -0.3)), v3(0, 2.35, mZ - 1.15), 0.20, 0.02, 3, 1.02, grav);
  for (const side of [-1, 1] as const) {
    for (const su of [0.42, 0.50]) {
      const gp = evalHull(su, 0.96, side);
      const cp = v3(gp.x - side * 0.08, gp.y + 0.08, gp.z);
      addCleatBelayed(b, rigPal, cp, [0, 0, side * 0.25], 0.9, true, false);
      b.addTube(rigPal.standing, solveVerletRope(mHead.clone().add(v3(side * 0.18, -0.25, 0)), cp, 1.025, 14, { gravity: grav, wind }), 0.03, 4);
    }
  }
  const yq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yYaw, yRoll));
  dyn.addCatenary(rigPal.running, v3(yLen * 0.46, 0, 0).applyQuaternion(yq).add(v3(0, yY, mZ + 0.26)), v3(1.55, 2.25, -7.8), 1.055, 0.022, 16, { gravity: grav, wind, swayAmp: 0.18, seed: 775 });
  dyn.addCatenary(rigPal.running, v3(-yLen * 0.42, 0, 0).applyQuaternion(yq).add(v3(0, yY, mZ + 0.26)), v3(-1.55, 2.25, -7.8), 1.055, 0.022, 16, { gravity: grav, wind, swayAmp: 0.18, seed: 776 });

  if (isO) addHullFouling(b, evalHull, 7800, 14);

  const root = new THREE.Group();
  root.name = shipName;
  root.add(b.build('Trireme_HullAndRig', mats));
  const dynBuilt = dyn.build('Trireme_DynamicRopes', mats);
  root.add(dynBuilt.group);

  const breakGap = createBreakableDeckGap(
    mats, `trireme_catwalk_${variant}`, shipName,
    v3(0, 2.18, -3.5), 2.1, 4.2, 'wood-planks', variant, 7900 + damage.seed
  );
  root.add(breakGap);

  root.userData.tunnelPortal = {
    id: `trireme_tunnel_${variant}`,
    ship: shipName,
    kind: 'tunnel',
    entry: [MAX_HB + 3.0, 0.5, tunZ],
    center: [0, 0.5, tunZ],
    exit: [-(MAX_HB + 3.0), 0.5, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 2.8,
  };
  return { group: root, animated: [dynBuilt.rig] };
}

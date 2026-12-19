import * as THREE from 'three';
import {
  createBreakableDeckGap,
  evalDamageSDF,
  generateShipDamage,
  inRaceTunnelCore,
} from './damage';
import { MeshBatcher, v3, type Vec3 } from './geom';
import { addBarnacleCluster, addSeaFan, addStaghornCoral, addTableCoral, addTubeSponge } from './marineLife';
import { MaterialLibrary, type MaterialKey } from './materials';
import {
  addAdmiraltyAnchor,
  addBarrel,
  addBelfry,
  addCapstan,
  addCrate,
  addHelmWheel,
  addNavalCannon,
  addSternLantern,
  getPropPalette,
} from './props';
import {
  addBelayingPinRail,
  addBlockAndTackle,
  addCleatBelayed,
  addFlemishCoil,
  addFrayedRopeEnd,
  addGammoningLashing,
  addPulleyBlock,
  addRobandLashings,
  addShroudAndRatlineWeb,
  addSparCloveHitch,
  addStayMouseCollar,
  addTrefoilKnot,
  DynamicRopeBuilder,
  getRigPalette,
  solveDanglingRope,
  solveVerletRope,
  type RigPalette,
} from './rigging';
import { clamp, createRng, lerp, noise2D, smoothstep } from './rng';
import { DEFAULT_DAMAGE, type AnimatedRig, type DamageConfig, type EnvironmentVariant } from './types';

export interface HistoricShipResult {
  group: THREE.Group;
  animated: AnimatedRig[];
}

interface FleetWoodPalette {
  oakA: MaterialKey;
  oakB: MaterialKey;
  oakDark: MaterialKey;
  rib: MaterialKey;
  splinter: MaterialKey;
  deck: MaterialKey;
  trim: MaterialKey;
  mast: MaterialKey;
  sailA: MaterialKey;
  sailB: MaterialKey;
  iron: MaterialKey;
  ironRust: MaterialKey;
  brass: MaterialKey;
  glass: MaterialKey;
  voidMat: MaterialKey;
}

function getFleetPalette(variant: EnvironmentVariant, trimOverride?: MaterialKey): FleetWoodPalette {
  if (variant === 'ocean') {
    return {
      oakA: 'oak_wet_mid',
      oakB: 'oak_wet_moss',
      oakDark: 'oak_wet_dark',
      rib: 'oak_wet_rib',
      splinter: 'oak_wet_mid',
      deck: 'oak_wet_dark',
      trim: 'oak_wet_trim',
      mast: 'mast_pine_wet',
      sailA: 'sail_canvas_wet',
      sailB: 'oak_wet_moss',
      iron: 'iron_cast',
      ironRust: 'steel_rust_ocean',
      brass: 'bronze_verdigris',
      glass: 'glass_dark',
      voidMat: 'interior_void',
    };
  }
  return {
    oakA: 'oak_weathered',
    oakB: 'oak_bleached',
    oakDark: 'oak_dark',
    rib: 'oak_rib_inner',
    splinter: 'oak_splinter',
    deck: 'oak_deck_mid',
    trim: trimOverride ?? 'oak_trim_ochre',
    mast: 'mast_pine',
    sailA: 'sail_canvas',
    sailB: 'sail_stripe_red',
    iron: 'iron_cast',
    ironRust: 'iron_rusted',
    brass: 'brass_tarnished',
    glass: 'glass_dark',
    voidMat: 'interior_void',
  };
}

/** Smooth-normal tattered billowing square or quadrilateral sail with optional vertical wool stripes. */
function addSmoothTatteredSail(
  b: MeshBatcher,
  matA: MaterialKey,
  matB: MaterialKey | null,
  width: number,
  drop: number,
  seed: number,
  billowAmt = 0.92,
  triangular = false
): void {
  const nu = 22;
  const nv = 10;
  const grid: Vec3[][] = [];
  const hemFrac: number[] = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const lobes =
      0.28 +
      Math.pow(Math.abs(Math.sin(u * Math.PI * 3.1 + seed)), 0.72) * 0.56 +
      Math.sin(u * Math.PI * 6.8 - seed * 1.3) * 0.12;
    const shapeEnv = triangular ? Math.sin(u * Math.PI * 0.95) * 0.85 + 0.15 : Math.sin(u * Math.PI) * 0.34 + 0.66;
    hemFrac.push(clamp(lobes * shapeEnv, triangular ? 0.06 : 0.16, 1.0));
  }
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const x = (u - 0.5) * width;
    const maxDrop = drop * hemFrac[i];
    const row: Vec3[] = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const y = -v * maxDrop;
      const billow = Math.sin(v * Math.PI * 0.88) * billowAmt * Math.sin(u * Math.PI);
      const fold = Math.sin(u * Math.PI * 7.0 + v * 1.9 + seed) * 0.16 * v;
      row.push({ x, y, z: billow + fold });
    }
    grid.push(row);
  }
  const nrm: Vec3[][] = [];
  for (let i = 0; i <= nu; i++) {
    const row: Vec3[] = [];
    const ip = Math.max(0, i - 1), inx = Math.min(nu, i + 1);
    for (let j = 0; j <= nv; j++) {
      const jp = Math.max(0, j - 1), jnx = Math.min(nv, j + 1);
      const dux = grid[inx][j].x - grid[ip][j].x;
      const duy = grid[inx][j].y - grid[ip][j].y;
      const duz = grid[inx][j].z - grid[ip][j].z;
      const dvx = grid[i][jnx].x - grid[i][jp].x;
      const dvy = grid[i][jnx].y - grid[i][jp].y;
      const dvz = grid[i][jnx].z - grid[i][jp].z;
      const nx = dvy * duz - dvz * duy;
      const ny = dvz * dux - dvx * duz;
      const nz = dvx * duy - dvy * duz;
      const l = Math.hypot(nx, ny, nz) || 1;
      row.push({ x: nx / l, y: ny / l, z: nz / l });
    }
    nrm.push(row);
  }
  for (let i = 0; i < nu; i++) {
    const stripeMat = matB && Math.floor(i / 3) % 2 === 1 ? matB : matA;
    for (let j = 0; j < nv; j++) {
      b.addSmoothQuad(
        stripeMat,
        grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j],
        nrm[i][j], nrm[i][j + 1], nrm[i + 1][j + 1], nrm[i + 1][j]
      );
    }
  }
}

/**
 * Smooth-normal tattered billowing sail draped strictly downward from a sloped spar
 * [p0, p1] (ideal for diagonal lateen & gaff sails so cloth always hangs under gravity!).
 */
function addDrapedSailSpan(
  b: MeshBatcher,
  matA: MaterialKey,
  matB: MaterialKey | null,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  drop: number,
  seed: number,
  billowAmt = 0.85,
  triangular = false
): void {
  const nu = 22;
  const nv = 10;
  const span = new THREE.Vector3().subVectors(p1, p0);
  const side = new THREE.Vector3().crossVectors(span, v3(0, 1, 0));
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  const hemFrac: number[] = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const lobes =
      0.28 +
      Math.pow(Math.abs(Math.sin(u * Math.PI * 3.1 + seed)), 0.72) * 0.56 +
      Math.sin(u * Math.PI * 6.8 - seed * 1.3) * 0.12;
    const shapeEnv = triangular
      ? Math.pow(Math.max(0.02, 1 - u * 0.94), 0.72) * (0.28 + 0.72 * Math.sin(u * Math.PI))
      : Math.sin(u * Math.PI) * 0.34 + 0.66;
    hemFrac.push(clamp(lobes * shapeEnv, triangular ? 0.06 : 0.16, 1.0));
  }
  const grid: Vec3[][] = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const top = new THREE.Vector3().lerpVectors(p0, p1, u);
    const maxD = drop * hemFrac[i];
    const row: Vec3[] = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const billow = Math.sin(v * Math.PI * 0.88) * billowAmt * Math.sin(u * Math.PI);
      const fold = Math.sin(u * Math.PI * 7.0 + v * 1.9 + seed) * 0.14 * v;
      row.push({
        x: top.x + side.x * (billow + fold),
        y: top.y - v * maxD,
        z: top.z + side.z * (billow + fold),
      });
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
    const mat = matB && Math.floor(i / 3) % 2 === 1 ? matB : matA;
    for (let j = 0; j < nv; j++) {
      b.addSmoothQuad(mat, grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j], nrm[i][j], nrm[i][j + 1], nrm[i + 1][j + 1], nrm[i + 1][j]);
    }
  }
}

function addHullBioFouling(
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
    if (k % 3 === 0) addBarnacleCluster(b, seed + k * 29, 0.45 + rng() * 0.45, 5);
    else if (k % 3 === 1) addStaghornCoral(b, seed + k * 37, 0.55 + rng() * 0.55, k % 2 === 0);
    else if (k % 6 === 2) addTableCoral(b, seed + k * 41, 0.50 + rng() * 0.45);
    else addTubeSponge(b, seed + k * 43, 0.55 + rng() * 0.5);
    b.popMatrix();
  }
  void addSeaFan;
}

/**
 * 1. 15th-Century Iberian Lateen Caravel (~23m) — *Santa Clara* / *Nossa Senhora*.
 * Plump rounded bluff bow, high sweeping sterncastle with crimson-ochre trim, exposed
 * breached oak ribcage, discrete plank strakes, and twin iconic sweeping diagonal
 * lateen yards lashed with parrel collars, robands, pulley tackles & simulated rigging.
 */
export function buildCaravel(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  gravity: THREE.Vector3 = v3(0, -1, 0),
  damage: DamageConfig = DEFAULT_DAMAGE
): HistoricShipResult {
  const pal = getFleetPalette(variant, 'oak_caravel_red');
  const rigPal = getRigPalette(variant);
  const pp = getPropPalette(variant);
  const grav = gravity.clone().normalize();
  const wind = variant === 'ocean' ? v3(0.08, 0.01, -0.04) : v3(0.11, 0, 0.06);
  const rng = createRng(6101);
  const b = new MeshBatcher();
  const dyn = new DynamicRopeBuilder(variant);

  const LEN = 23.0;
  const MAX_HB = 3.62;

  const sheerY = (u: number): number => {
    const uc = clamp(u, 0, 1);
    const base = 3.75;
    const sternCastle = (1 - smoothstep(0.24, 0.34, uc)) * 1.85;
    const foreRise = Math.pow(smoothstep(0.62, 1.0, uc), 1.8) * 1.35;
    const sternSweep = Math.pow(smoothstep(0.38, 0.0, uc), 1.7) * 0.95;
    return base + sternCastle + foreRise + sternSweep;
  };

  const deckY = (u: number): number => (u < 0.28 ? sheerY(u) - 0.72 : 3.05 + Math.pow((u - 0.54) * 2, 2) * 0.52);

  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    const z = (uc - 0.5) * LEN;
    const hb =
      uc < 0.28
        ? MAX_HB * lerp(0.56, 1.0, Math.pow(Math.sin((uc / 0.28) * Math.PI * 0.5), 0.78))
        : uc < 0.62
          ? MAX_HB
          : MAX_HB * Math.pow(Math.max(0, 1 - Math.pow((uc - 0.62) / 0.38, 1.95)), 0.62);
    const sh = sheerY(uc);
    const bilge = Math.pow(Math.sin(vc * Math.PI * 0.5), 0.58);
    const tumble = 1 - Math.pow(smoothstep(0.48, 1.0, vc), 1.5) * 0.24;
    const bowRake = smoothstep(0.76, 1.0, uc) * Math.pow(vc, 1.15) * 1.65;
    const sternRake = smoothstep(0.14, 0.0, uc) * vc * -1.05;
    return {
      x: side * hb * bilge * tumble,
      y: lerp(0.18, sh, Math.pow(vc, 0.92)) + Math.pow(smoothstep(0.84, 1.0, uc), 2.1) * (1 - vc) * 1.05,
      z: z + bowRake + sternRake,
    };
  };

  const zones = generateShipDamage('caravel', damage, { u: 0.62, v: 0.56, ru: 0.145, rv: 0.42, uJitter: 0.014 }, 2);
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;
  const inBreach = (u: number, v: number, side: 1 | -1): boolean => evalDamageSDF(u, v, side, zones) < 0;

  // Keel, curved sweeping stempost & sternpost + rudder
  b.addCurvedBeam(pal.oakDark, [v3(0, 0.18, -LEN * 0.48), v3(0, 0.14, 0), v3(0, 0.25, LEN * 0.44)], 0.36, 0.48);
  const stemPts: THREE.Vector3[] = [];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10;
    const p = evalHull(0.996, t, 1);
    stemPts.push(v3(0, p.y, p.z + 0.08 + Math.pow(t, 2.0) * 0.34));
  }
  b.addCurvedBeam(pal.oakDark, stemPts, 0.34, 0.48);

  // Curved exposed oak ribcage frames (30 frames, jagged snapped tops inside breaches!)
  for (let r = 1; r < 29; r++) {
    const u = r / 29;
    if (inRaceTunnelCore(u, zones, 0.82)) continue;
    for (const side of [-1, 1] as const) {
      const broken = inBreach(u, 0.85, side);
      const vTop = broken ? lerp(0.58, 0.98, rng()) : 0.98;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const p = evalHull(u, (k / 8) * vTop, side);
        pts.push(v3(p.x - side * 0.08, p.y + 0.03, p.z));
      }
      b.addCurvedBeam(pal.rib, pts, 0.14, 0.19, undefined, true, true, pal.splinter, false, broken);
    }
  }

  // 16 discrete curved planking strakes with splintered broken ends
  const strakes = 16;
  for (const side of [-1, 1] as const) {
    for (let s = 0; s < strakes; s++) {
      const vm = (s + 0.5) / strakes;
      const isWale = s === 7 || s === 9 || s === 13;
      const isTrim = s === 15;
      const thick = isWale ? 0.18 : 0.10;
      const baseH = (1 / strakes) * (vm < 0.38 ? 1.18 : 0.92);
      const jitter = (rng() - 0.5) * 0.035;
      let run: THREE.Vector3[] = [];
      let wasBrk = false;
      const flush = (brkE: boolean) => {
        if (run.length >= 2) {
          const mat = isWale ? pal.oakDark : isTrim ? pal.trim : (s * 5 + Math.round(run[0].z)) % 3 === 0 ? pal.oakB : pal.oakA;
          b.addCurvedBeam(mat, run, thick, (t) => {
            const p = run[Math.min(run.length - 1, Math.floor(t * (run.length - 1)))];
            return sheerY(clamp(p.z / LEN + 0.5, 0, 1)) * baseH * (isWale ? 1.15 : 1.0);
          }, undefined, true, true, pal.splinter, wasBrk, brkE);
        }
        run = [];
      };
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        if (inBreach(clamp(u + jitter, 0, 1), vm, side)) {
          flush(true);
          wasBrk = true;
        } else {
          const p = evalHull(u, vm, side);
          run.push(v3(p.x + side * (isWale ? 0.06 : 0), p.y, p.z));
        }
      }
      flush(false);
    }
  }

  // Canted planked flat-arch transom stern + trim rails + rudder + single brass lantern
  const tPts: Vec3[][] = [];
  for (let j = 0; j <= 8; j++) {
    const v = j / 8;
    const pS = evalHull(0.002, v, -1);
    const pP = evalHull(0.002, v, 1);
    const row: Vec3[] = [];
    for (let i = 0; i <= 6; i++) {
      const f = lerp(-1, 1, i / 6);
      row.push({
        x: lerp(pS.x, pP.x, i / 6),
        y: pP.y + (v > 0.85 ? (1 - f * f) * 0.35 : 0),
        z: pP.z - (1 - f * f) * 0.16,
      });
    }
    tPts.push(row);
  }
  b.addThickShellGrid(tPts, 0.20, () => true, (j) => (j >= 7 ? pal.trim : j % 3 === 0 ? pal.oakDark : pal.oakA), pal.oakDark, pal.splinter, false);
  const topStern = evalHull(0.002, 1.0, 1);
  b.pushTransform([0, topStern.y + 0.42, topStern.z - 0.16], [-0.15, 0, 0.22]);
  addSternLantern(b, pp, 0.88);
  b.popMatrix();
  // Kicked rudder
  const spBot = evalHull(0.002, 0.0, 1);
  b.pushTransform([0, 0.15, spBot.z + 0.15], [0, -0.45, 0]);
  b.addExtrudedPoly(pal.oakDark, [[-0.12, 0], [0.12, 0], [0.08, -1.25], [-0.08, -1.25]], 0.05, 3.6);
  b.popMatrix();

  // Cambered stepped deck with collapsed waist hole & exposed deck beams
  const dNu = 34, dNx = 8;
  const dPts: Vec3[][] = [];
  for (let i = 0; i <= dNu; i++) {
    const u = i / dNu;
    const dy = deckY(u);
    const vE = clamp(dy / sheerY(u), 0.2, 0.95);
    const pS = evalHull(u, vE, -1), pP = evalHull(u, vE, 1);
    const row: Vec3[] = [];
    for (let j = 0; j <= dNx; j++) {
      const f = lerp(-1, 1, j / dNx);
      row.push({ x: lerp(pS.x * 0.9, pP.x * 0.9, j / dNx), y: dy + (1 - f * f) * 0.18, z: pP.z });
    }
    dPts.push(row);
  }
  b.addThickShellGrid(
    dPts, 0.10,
    (i, j) => {
      const u = (i + 0.5) / dNu, f = lerp(-1, 1, (j + 0.5) / dNx);
      if (u > 0.42 && u < 0.68 && f > -0.1 && noise2D(u * 15, f * 6, 619) > 0.05) return false;
      return true;
    },
    (_, j) => (j % 3 === 0 ? pal.oakB : pal.deck),
    pal.oakDark, pal.splinter, false
  );
  // Sterncastle bulkhead, helm, capstan & cargo barrels
  const scZ = (0.28 - 0.5) * LEN;
  b.addBox(pal.oakA, 4.4, 1.85, 0.18, 0, deckY(0.32) + 0.92, scZ + 0.1);
  b.addBox(pal.voidMat, 0.82, 1.38, 0.22, 0, deckY(0.32) + 0.72, scZ + 0.1);
  b.addBox(pal.trim, 4.6, 0.10, 0.16, 0, deckY(0.24) + 0.85, scZ);
  b.pushTransform([0, deckY(0.42) + 0.16, (0.42 - 0.5) * LEN]);
  addCapstan(b, pp, 0.76);
  b.popMatrix();
  b.pushTransform([0, deckY(0.18) + 0.16, (0.18 - 0.5) * LEN]);
  addHelmWheel(b, pp, 0.56);
  b.popMatrix();
  b.pushTransform([-1.35, deckY(0.64) + 0.14, (0.64 - 0.5) * LEN], [0.2, 0.5, 1.2]);
  addBarrel(b, pp, 0.28, 0.82);
  b.popMatrix();

  // --- Iconic Twin Sweeping Diagonal Lateen Masts & Full Simulated Rigging ---
  const addLateenMast = (u: number, h: number, rBot: number, yardLen: number, yardPitch: number, yardYaw: number, withSail: boolean, seed: number) => {
    const z = (u - 0.5) * LEN;
    const dy = deckY(u);
    const baseY = 1.2;
    const fullH = h + (dy - baseY);
    b.pushTransform([0, baseY, z]);
    b.addSplinteredMast(pal.mast, pal.splinter, rBot, rBot * 0.52, fullH, 10, true, false, seed);
    b.popMatrix();
    for (let w = 1; w <= 3; w++) {
      const wy = dy + w * 2.2;
      if (wy < baseY + fullH - 0.8) addSparCloveHitch(b, rigPal.standing, v3(0, wy, z), v3(0, 1, 0), rBot * 0.85, 0.024, 3.0, false, undefined, 4);
    }
    const mastHead = v3(0, dy + h * 0.78, z);
    const pinRail = v3(0, dy + 0.82, z - rBot - 0.68);
    addBelayingPinRail(b, rigPal, pinRail, 0, 1.45, 4, seed);
    addFlemishCoil(b, rigPal.running, v3(-rBot - 0.72, dy + 0.14, z), 0.44, 0.028, 3.8, seed);

    // Iconic Iberian lateen yard: low forward tack (+Z), soaring high aft peak (-Z)!
    const yPivot = v3(rBot + 0.16, dy + h * 0.64, z);
    const yDir = v3(Math.sin(yardYaw), Math.sin(yardPitch), -Math.cos(yardPitch) * Math.cos(yardYaw)).normalize();
    const yFwd = yPivot.clone().addScaledVector(yDir, -yardLen * 0.38); // low forward tack
    const yAft = yPivot.clone().addScaledVector(yDir, yardLen * 0.62);  // soaring high aft peak
    b.addTube(pal.mast, [yFwd, yPivot, yAft], (t) => lerp(rBot * 0.34, rBot * 0.18, Math.abs(t - 0.36) * 1.4), 7, true, true);
    // Heavy knotted parrel lashing collar & spliced overlap lashing binding yard to mast!
    addSparCloveHitch(b, rigPal.standing, v3(0, yPivot.y, z), v3(0, 1, 0), rBot * 0.82, 0.036, 3.5, true, grav, 4);
    addSparCloveHitch(b, rigPal.knot, yPivot, yDir, rBot * 0.36, 0.028, 4.0, true, grav, 4);
    addSparCloveHitch(b, rigPal.knot, yAft.clone().lerp(yPivot, 0.08), yDir, rBot * 0.20, 0.022, 2.5, true, grav, 4);
    addSparCloveHitch(b, rigPal.knot, yFwd.clone().lerp(yPivot, 0.08), yDir, rBot * 0.20, 0.022, 2.5, true, grav, 4);
    // Halyard block & tackle tying yard sling down to fife pinrail!
    addBlockAndTackle(b, rigPal, mastHead.clone().add(v3(0.28, -0.35, 0)), pinRail.clone().add(v3(0.25, 0.2, 0)), 0.22, 0.022, 3, 1.05, grav);

    // Shredded smooth-normal billowing triangular lateen sail tied to the yard with robands!
    if (withSail) {
      const s0 = yFwd.clone().lerp(yPivot, 0.08);
      const s1 = yAft.clone().lerp(yPivot, 0.08);
      addRobandLashings(b, rigPal.knot, s0, s1, rBot * 0.26, rBot * 0.22, 0.018, 10);
      b.addTube(rigPal.running, [s0.clone().add(v3(0.08, -0.09, 0)), s1.clone().add(v3(0.08, -0.09, 0))], 0.022, 4);
      addDrapedSailSpan(b, pal.sailA, pal.sailB, s0.clone().add(v3(0.08, -0.10, 0)), s1.clone().add(v3(0.08, -0.10, 0)), 5.4, seed + 5, 0.88, true);
    }

    // Sagging tack & peak vang ropes tied to deck cleats
    const stbdCleat = v3(evalHull(clamp(u - 0.12, 0.08, 0.92), 0.88, -1).x + 0.2, dy + 0.55, z - 2.4);
    addCleatBelayed(b, rigPal, stbdCleat, [0, 0, -Math.PI * 0.5], 1.0, true, true);
    dyn.addCatenary(rigPal.running, yAft, stbdCleat, 1.055, 0.024, 18, { gravity: grav, wind, swayAmp: 0.18, seed });
    const tackEnd = v3(0, deckY(clamp(u + 0.20, 0.1, 0.92)) + 0.35, z + 3.6);
    dyn.addCatenary(rigPal.running, yFwd, tackEnd, 1.045, 0.024, 16, { gravity: grav, wind, swayAmp: 0.14, seed: seed + 3 });

    // Verlet-simulated shrouds & knotted ratlines with paired 3-hole deadeyes!
    for (const side of [-1, 1] as const) {
      if (side === 1 && u > 0.45) {
        dyn.addDangling(rigPal.standing, mastHead.clone().add(v3(rBot * 0.6, 0, 0)), h * 0.62, 0.032, 10, { gravity: grav, wind, floorY: dy + 0.2, seed: seed + 19, swayAmp: 0.26 });
        continue;
      }
      const ch = evalHull(u - 0.02, 0.82, side);
      addShroudAndRatlineWeb(b, rigPal, {
        mastHead,
        mastRadius: rBot,
        channelCenter: v3(ch.x + side * 0.38, ch.y, ch.z),
        hullSide: side,
        shroudSpan: 2.3,
        shroudCount: 3,
        shroudRadius: 0.032,
        ratlineRungs: 8,
        snappedIndices: side === 1 ? [1] : [],
        gravity: grav,
        wind,
        deckY: dy + 0.2,
        deadeyeScale: 0.78,
        seed: seed + (side > 0 ? 7 : 29),
        dynamicCollector: dyn,
      });
    }
    return { mastHead, pinRail, base: v3(0, dy + 1.1, z), rBot };
  };

  const main = addLateenMast(0.56, 12.6, 0.30, 15.2, 0.56, 0.18, true, 701);
  const miz = addLateenMast(0.24, 9.2, 0.23, 10.4, 0.48, -0.22, true, 709);

  // Knotted forestay (with stay-mouse collar) & mizzen stay!
  const stemTop = stemPts[stemPts.length - 1];
  const mouseM = addStayMouseCollar(b, rigPal, main.mastHead, v3(0, 1, 0), main.rBot * 0.76, new THREE.Vector3().subVectors(stemTop, main.mastHead), 0.044);
  addSparCloveHitch(b, rigPal.standing, stemTop, v3(0, 1, 0.35), 0.19, 0.038, 3.0, true, grav, 4);
  dyn.addCatenary(rigPal.standing, mouseM, stemTop, 1.026, 0.044, 20, { gravity: grav, wind, swayAmp: 0.14, seed: 711 });
  const mouseZ = addStayMouseCollar(b, rigPal, miz.mastHead, v3(0, 1, 0), miz.rBot * 0.76, new THREE.Vector3().subVectors(main.base, miz.mastHead), 0.036);
  addSparCloveHitch(b, rigPal.standing, main.base, v3(0, 1, 0), main.rBot, 0.034, 3.0, true, grav, 4);
  dyn.addCatenary(rigPal.standing, mouseZ, main.base, 1.024, 0.036, 18, { gravity: grav, wind, swayAmp: 0.12, seed: 712 });

  if (variant === 'ocean') addHullBioFouling(b, evalHull, 6200, 14);

  b.addBox(pal.deck, MAX_HB * 1.56, 0.16, tun.ru * LEN * 1.8, 0, 0.34, tunZ);
  const root = new THREE.Group();
  root.name = variant === 'ocean' ? 'OldCaravel_Nossa_Senhora' : 'OldCaravel_Santa_Clara';
  root.add(b.build('Caravel_HullAndRig', mats));
  const dynBuilt = dyn.build('Caravel_DynamicRopes', mats);
  root.add(dynBuilt.group);
  root.add(createBreakableDeckGap(
    mats, `caravel_hatch_${variant}`, root.name,
    v3(0, deckY(0.46) + 0.10, (0.46 - 0.5) * LEN), 2.8, 3.2, 'wood-planks', variant, 6250 + damage.seed
  ));
  root.userData.tunnelPortal = {
    id: `caravel_tunnel_${variant}`,
    ship: root.name,
    kind: 'tunnel',
    entry: [MAX_HB + 3.0, 0.56, tunZ],
    center: [0, 0.56, tunZ],
    exit: [-(MAX_HB + 3.0), 0.56, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 2.9,
  };
  return { group: root, animated: [dynBuilt.rig] };
}

/**
 * 2. 19th-Century Two-Masted Clipper Brigantine (~28m) — *Black Swan* / *Albatross*.
 * Sleek concave clipper bow with long raked bowsprit & gammoning, overhanging counter
 * stern, deckhouse cabin, square-rigged foremast + fore-and-aft gaff-rigged mainmast
 * (boom + gaff + block-and-tackle sheets & halyards + full Verlet knotted rigging!).
 */
export function buildBrigantine(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  gravity: THREE.Vector3 = v3(0, -1, 0),
  damage: DamageConfig = DEFAULT_DAMAGE
): HistoricShipResult {
  const pal = getFleetPalette(variant, 'oak_trim_ochre');
  const rigPal = getRigPalette(variant);
  const pp = getPropPalette(variant);
  const grav = gravity.clone().normalize();
  const wind = variant === 'ocean' ? v3(0.07, 0.01, -0.05) : v3(0.10, 0, 0.05);
  const rng = createRng(6301);
  const b = new MeshBatcher();
  const dyn = new DynamicRopeBuilder(variant);

  const LEN = 28.0;
  const MAX_HB = 3.55;

  const sheerY = (u: number): number => {
    const uc = clamp(u, 0, 1);
    return 3.65 + Math.pow(smoothstep(0.55, 1.0, uc), 1.9) * 1.45 + Math.pow(smoothstep(0.35, 0.0, uc), 1.8) * 0.92;
  };
  const deckY = (u: number): number => sheerY(u) - 0.86;

  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    const z = (uc - 0.5) * LEN;
    // Sleek fine clipper entrance + graceful overhanging counter stern
    const hb =
      uc < 0.30
        ? MAX_HB * lerp(0.46, 1.0, Math.pow(uc / 0.30, 0.62))
        : uc < 0.58
          ? MAX_HB
          : MAX_HB * Math.pow(Math.max(0, 1 - Math.pow((uc - 0.58) / 0.42, 1.45)), 0.78);
    const flare = smoothstep(0.55, 1.0, uc) * vc * vc * 0.24;
    const concaveBow = smoothstep(0.70, 1.0, uc) * Math.pow(vc, 1.45) * 2.85;
    const counterStern = smoothstep(0.22, 0.0, uc) * smoothstep(0.25, 1.0, vc) * -2.25;
    const section = Math.pow(Math.sin(vc * Math.PI * 0.5), 0.72) * (1 + flare);
    return {
      x: side * hb * section,
      y: lerp(0.16, sheerY(uc), Math.pow(vc, 0.94)) + Math.pow(smoothstep(0.82, 1.0, uc), 2.1) * (1 - vc) * 0.85,
      z: z + concaveBow + counterStern,
    };
  };

  const zones = generateShipDamage('brigantine', damage, { u: 0.58, v: 0.54, ru: 0.14, rv: 0.42, uJitter: 0.014 }, 2);
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;
  const inBreach = (u: number, v: number, side: 1 | -1): boolean => evalDamageSDF(u, v, side, zones) < 0;

  // Keel, sweeping concave clipper stempost, counter transom & rudder
  b.addCurvedBeam(pal.oakDark, [v3(0, 0.14, -LEN * 0.44), v3(0, 0.12, 0), v3(0, 0.24, LEN * 0.46)], 0.34, 0.46);
  const stemPts: THREE.Vector3[] = [];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10;
    const p = evalHull(0.996, t, 1);
    stemPts.push(v3(0, p.y, p.z + 0.08 + Math.pow(t, 2.0) * 0.42));
  }
  b.addCurvedBeam(pal.oakDark, stemPts, 0.30, 0.46);

  // Curved oak ribcage frames
  for (let r = 1; r < 33; r++) {
    const u = r / 33;
    if (inRaceTunnelCore(u, zones, 0.82)) continue;
    for (const side of [-1, 1] as const) {
      const brk = inBreach(u, 0.84, side);
      const vTop = brk ? lerp(0.55, 0.96, rng()) : 0.98;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const p = evalHull(u, (k / 8) * vTop, side);
        pts.push(v3(p.x - side * 0.08, p.y + 0.02, p.z));
      }
      b.addCurvedBeam(pal.rib, pts, 0.13, 0.18, undefined, true, true, pal.splinter, false, brk);
    }
  }

  // 16 sleek curved hull strakes (dark tarred-oak clipper topsides with crisp light ochre sheer stripe!)
  const strakes = 16;
  const topHull: MaterialKey = variant === 'ocean' ? 'oak_wet_dark' : 'oak_longship_tar';
  for (const side of [-1, 1] as const) {
    for (let s = 0; s < strakes; s++) {
      const vm = (s + 0.5) / strakes;
      const isStripe = s === 13;
      const isLower = s < 6;
      const baseH = (1 / strakes) * (vm < 0.38 ? 1.18 : 0.92);
      const jit = (rng() - 0.5) * 0.032;
      let run: THREE.Vector3[] = [];
      let wasB = false;
      const flush = (bE: boolean) => {
        if (run.length >= 2) {
          const mat = isStripe ? pal.trim : isLower ? (variant === 'ocean' ? 'steel_antifoul_ocean' : 'steel_antifoul_red') : (s % 4 === 0 ? pal.oakA : topHull);
          b.addCurvedBeam(mat, run, s === 12 ? 0.15 : 0.10, (t) => {
            const p = run[Math.min(run.length - 1, Math.floor(t * (run.length - 1)))];
            return sheerY(clamp(p.z / LEN + 0.5, 0, 1)) * baseH;
          }, undefined, true, true, pal.splinter, wasB, bE);
        }
        run = [];
      };
      for (let i = 0; i <= 42; i++) {
        const u = i / 42;
        if (inBreach(clamp(u + jit, 0, 1), vm, side)) {
          flush(true);
          wasB = true;
        } else {
          const p = evalHull(u, vm, side);
          run.push(v3(p.x, p.y, p.z));
        }
      }
      flush(false);
    }
  }

  // Elliptical canted transom + rudder
  const tPts: Vec3[][] = [];
  for (let j = 0; j <= 7; j++) {
    const v = j / 7;
    const pS = evalHull(0.002, v, -1), pP = evalHull(0.002, v, 1);
    const row: Vec3[] = [];
    for (let i = 0; i <= 6; i++) {
      const f = lerp(-1, 1, i / 6);
      row.push({ x: lerp(pS.x, pP.x, i / 6), y: pP.y, z: pP.z - (1 - f * f) * 0.24 });
    }
    tPts.push(row);
  }
  b.addThickShellGrid(tPts, 0.18, () => true, (j) => (j === 6 ? pal.trim : topHull), pal.oakDark, pal.splinter, false);
  b.pushTransform([0, 0.18, -LEN * 0.45], [0, 0.36, 0]);
  b.addExtrudedPoly(pal.oakDark, [[-0.12, 0], [0.12, 0], [0.08, -1.15], [-0.08, -1.15]], 0.05, 3.2);
  b.popMatrix();

  // Flush cambered deck with collapsed waist patch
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
      row.push({ x: lerp(pS.x * 0.92, pP.x * 0.92, j / dNx), y: dy + (1 - f * f) * 0.16, z: pP.z });
    }
    dPts.push(row);
  }
  b.addThickShellGrid(
    dPts, 0.10,
    (i, j) => {
      const u = (i + 0.5) / dNu, f = lerp(-1, 1, (j + 0.5) / dNx);
      if (u > 0.40 && u < 0.62 && f > -0.15 && noise2D(u * 16, f * 7, 639) > 0.08) return false;
      return true;
    },
    (_, j) => (j % 3 === 0 ? pal.oakB : pal.deck),
    pal.oakDark, pal.splinter, false
  );

  // Low aft deckhouse cabin with pitched mahogany skylight, brass portholes, helm wheel, capstan & belfry
  const cabZ = (0.20 - 0.5) * LEN;
  const cabY = deckY(0.20) + 0.14;
  b.addBox(pal.oakA, 2.85, 0.88, 3.8, 0, cabY + 0.44, cabZ);
  b.addBox(pal.oakDark, 3.06, 0.14, 4.02, 0, cabY + 0.94, cabZ);
  b.addBox(pal.trim, 1.55, 0.22, 2.15, 0, cabY + 1.12, cabZ);
  b.addBox(pal.glass, 1.38, 0.18, 1.98, 0, cabY + 1.16, cabZ);
  for (const side of [-1, 1] as const) {
    for (const pz of [-1.0, 0, 1.0]) {
      b.pushTransform([side * 1.44, cabY + 0.48, cabZ + pz], [0, 0, Math.PI * 0.5]);
      b.addCylinder(pal.brass, 0.13, 0.13, 0.08, 8);
      b.addCylinder(pal.glass, 0.09, 0.09, 0.10, 8);
      b.popMatrix();
    }
  }
  b.pushTransform([0, deckY(0.10) + 0.14, (0.10 - 0.5) * LEN]);
  addHelmWheel(b, pp, 0.64);
  b.popMatrix();
  b.pushTransform([0, deckY(0.54) + 0.14, (0.54 - 0.5) * LEN]);
  addCapstan(b, pp, 0.80);
  b.popMatrix();
  b.pushTransform([0, deckY(0.82) + 0.14, (0.82 - 0.5) * LEN]);
  addBelfry(b, pp, 0.78);
  b.popMatrix();
  b.pushTransform([-1.65, deckY(0.60) + 0.12, (0.60 - 0.5) * LEN], [0, -Math.PI * 0.5, 0]);
  addNavalCannon(b, pp, 0.74, true);
  b.popMatrix();
  // Port hanging anchor
  const catP = evalHull(0.88, 0.96, 1);
  b.addCurvedBeam(pal.oakDark, [v3(catP.x - 0.3, catP.y, catP.z), v3(catP.x + 1.0, catP.y + 0.2, catP.z + 0.3)], 0.20, 0.22);
  addBlockAndTackle(b, rigPal, v3(catP.x + 1.0, catP.y + 0.1, catP.z + 0.3), v3(catP.x + 1.0, catP.y - 1.15, catP.z + 0.25), 0.20, 0.02, 3, 1.03, grav);
  b.pushTransform([catP.x + 1.0, catP.y - 2.35, catP.z + 0.25], [0.2, 0.5, -0.2]);
  addAdmiraltyAnchor(b, pp, 2.55);
  b.popMatrix();

  // Long raked clipper bowsprit + crisscross gammoning lashing + bobstay!
  const spBase = v3(0, sheerY(0.92) - 0.52, (0.92 - 0.5) * LEN);
  const spLen = 10.2;
  const spAng = 0.36;
  const spAxis = v3(0, Math.sin(spAng), Math.cos(spAng)).normalize();
  b.pushTransform(spBase, [Math.PI * 0.5 - spAng, 0, 0]);
  b.addSplinteredMast(pal.mast, pal.splinter, 0.30, 0.14, spLen, 10, true, false, 731);
  b.popMatrix();
  addGammoningLashing(b, rigPal, spBase.clone().addScaledVector(spAxis, 3.4), stemPts[9].clone().add(v3(0, -0.3, -0.3)), 0.25, 0.032, 5);
  const spMid = spBase.clone().addScaledVector(spAxis, 6.2);
  const spOuter = spBase.clone().addScaledVector(spAxis, 9.0);
  addSparCloveHitch(b, rigPal.standing, spMid, spAxis, 0.21, 0.032, 3.0, false, undefined, 4);
  addSparCloveHitch(b, rigPal.standing, spOuter, spAxis, 0.16, 0.028, 3.0, true, grav, 4);
  b.addTube(rigPal.standing, solveVerletRope(spMid, stemPts[6], 1.018, 16, { gravity: grav }), 0.038, 4, true, true);
  addTrefoilKnot(b, rigPal.knot, stemPts[6].clone().add(v3(0, 0, 0.14)), 0.04, 0.95, 14, 3);

  // --- Foremast (Square-Rigged: 2 crooked yards + shredded sail) ---
  const fU = 0.68, fZ = (fU - 0.5) * LEN, fDY = deckY(fU), fRake = 0.10, fH = 15.0;
  const fAxis = v3(0, Math.cos(fRake), -Math.sin(fRake)).normalize();
  b.pushTransform([0, 1.3, fZ], [-fRake, 0, 0]);
  b.addSplinteredMast(pal.mast, pal.splinter, 0.33, 0.16, fH + fDY - 1.3, 12, true, false, 733);
  b.pushTransform([0, fDY - 1.3 + 9.4, 0]);
  b.addCylinder(pal.oakDark, 1.08, 1.08, 0.10, 10);
  b.popMatrix();
  b.popMatrix();
  const fHead = v3(0, fDY + 9.2, fZ - Math.sin(fRake) * (fDY + 7.9));
  const fCap = v3(0, fDY + 12.8, fZ - Math.sin(fRake) * (fDY + 11.5));
  const fPin = v3(0, fDY + 0.85, fZ - 0.95);
  addBelayingPinRail(b, rigPal, fPin, 0, 1.55, 4, 733);
  addFlemishCoil(b, rigPal.running, v3(-0.95, fDY + 0.14, fZ - 0.4), 0.45, 0.028, 4.0, 1.1);

  const addSquareYard = (cy: THREE.Vector3, len: number, roll: number, yaw: number, withSail: boolean, r: number, seed: number) => {
    addSparCloveHitch(b, rigPal.standing, cy, fAxis, r * 1.4, 0.032, 3.0, true, grav, 4);
    b.pushTransform([cy.x, cy.y, cy.z + 0.24], [0, yaw, roll]);
    b.pushTransform([0, 0, 0], [0, 0, -Math.PI * 0.5]);
    b.addSplinteredMast(pal.mast, pal.splinter, r, r * 0.45, len * 0.5, 8, false, false, seed);
    b.popMatrix();
    b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
    b.addSplinteredMast(pal.mast, pal.splinter, r, r * 0.45, len * 0.46, 8, true, false, seed + 1);
    b.popMatrix();
    if (withSail) {
      addRobandLashings(b, rigPal.knot, v3(-len * 0.40, 0, 0), v3(len * 0.40, 0, 0), r * 0.72, r * 0.72, 0.018, 9);
      b.pushTransform([0, -0.14, 0.12], [0.10, 0, 0]);
      addSmoothTatteredSail(b, pal.sailA, null, len * 0.84, 4.2, seed + 2, 0.86, false);
      b.popMatrix();
    }
    b.popMatrix();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll));
    return {
      port: v3(len * 0.46, 0, 0).applyQuaternion(q).add(cy).add(v3(0, 0, 0.24)),
      stbd: v3(-len * 0.42, 0, 0).applyQuaternion(q).add(cy).add(v3(0, 0, 0.24)),
    };
  };
  const fyLo = addSquareYard(fHead.clone().add(v3(0, -0.7, 0)), 10.6, -0.44, 0.26, true, 0.15, 741);
  const fyHi = addSquareYard(fCap.clone().add(v3(0, -0.4, 0)), 7.2, 0.32, -0.22, false, 0.11, 743);
  addSparCloveHitch(b, rigPal.knot, fCap, fAxis, 0.19, 0.024, 2.5, false, undefined, 4);
  b.addTube(rigPal.running, solveVerletRope(fCap, fyLo.port, 1.04, 8, { gravity: grav }), 0.022, 4);
  b.addTube(rigPal.running, solveVerletRope(fCap, fyLo.stbd, 1.04, 8, { gravity: grav }), 0.022, 4);

  // --- Mainmast (Fore-and-Aft Gaff-Rigged: Boom + Gaff + Shredded Sail + Tackles!) ---
  const mU = 0.36, mZ = (mU - 0.5) * LEN, mDY = deckY(mU), mRake = 0.12, mH = 15.6;
  const mAxis = v3(0, Math.cos(mRake), -Math.sin(mRake)).normalize();
  b.pushTransform([0, 1.3, mZ], [-mRake, 0, 0]);
  b.addSplinteredMast(pal.mast, pal.splinter, 0.35, 0.16, mH + mDY - 1.3, 12, true, false, 735);
  b.popMatrix();
  const mHead = v3(0, mDY + 9.8, mZ - Math.sin(mRake) * (mDY + 8.5));
  const mCap = v3(0, mDY + 13.6, mZ - Math.sin(mRake) * (mDY + 12.3));
  const mBase = v3(0, mDY + 1.2, mZ);
  const mPin = v3(0, mDY + 0.85, mZ + 0.95);
  addBelayingPinRail(b, rigPal, mPin, 0, 1.55, 4, 735);
  // Long lower main boom swinging slightly starboard-aft
  const boomRoot = v3(0, mDY + 2.25, mZ - 0.45);
  const boomTip = v3(-2.6, mDY + 2.75, mZ - 11.4);
  b.addTube(pal.mast, [boomRoot, boomTip], (t) => lerp(0.16, 0.10, t), 8, true, true);
  addSparCloveHitch(b, rigPal.standing, boomRoot.clone().add(v3(0, 0, 0.32)), mAxis, 0.34, 0.034, 3.5, true, grav, 4);
  // Boom sheet double-block tackle tied straight down to the stern deck cleat!
  const sternCleat = v3(-1.35, deckY(0.06) + 0.22, (0.06 - 0.5) * LEN);
  addCleatBelayed(b, rigPal, sternCleat, [0, 0.2, 0], 1.15, true, false);
  addBlockAndTackle(b, rigPal, boomTip.clone().lerp(boomRoot, 0.14), sternCleat.clone().add(v3(0, 0.15, 0)), 0.24, 0.022, 3, 1.06, grav);

  // Angled upper gaff spar + peak & throat halyard block tackles + shredded gaff sail!
  const gaffRoot = mHead.clone().add(v3(0, -1.05, -0.35));
  const gaffPeak = v3(-2.2, mHead.y + 3.4, mZ - 8.2);
  const gaffDir = new THREE.Vector3().subVectors(gaffPeak, gaffRoot).normalize();
  b.addTube(pal.mast, [gaffRoot, gaffPeak], (t) => lerp(0.13, 0.08, t), 7, true, true);
  addSparCloveHitch(b, rigPal.knot, gaffRoot.clone().add(v3(0, 0, 0.24)), mAxis, 0.28, 0.03, 3.5, true, grav, 4);
  addBlockAndTackle(b, rigPal, mCap, gaffPeak.clone().lerp(gaffRoot, 0.25), 0.22, 0.022, 3, 1.08, grav);
  const g0 = gaffRoot.clone().lerp(gaffPeak, 0.08);
  const g1 = gaffPeak.clone().lerp(gaffRoot, 0.08);
  addRobandLashings(b, rigPal.knot, g0, g1, 0.12, 0.09, 0.017, 8);
  b.addTube(rigPal.running, [g0.clone().add(v3(0, -0.09, 0)), g1.clone().add(v3(0, -0.09, 0))], 0.02, 4);
  addDrapedSailSpan(b, pal.sailA, null, g0.clone().add(v3(0, -0.10, 0)), g1.clone().add(v3(0, -0.10, 0)), 4.6, 749, 0.78, false);
  void gaffDir;

  // Topping lift & sagging foreyard braces tied off to pinrails
  dyn.addCatenary(rigPal.running, mCap, boomTip, 1.035, 0.024, 18, { gravity: grav, wind, swayAmp: 0.18, seed: 751 });
  dyn.addCatenary(rigPal.running, fyLo.stbd, mPin.clone().add(v3(-0.6, 0.1, 0)), 1.045, 0.024, 18, { gravity: grav, wind, swayAmp: 0.16, seed: 752 });
  dyn.addCatenary(rigPal.running, fyHi.port, mHead.clone().add(v3(0.4, 0, 0)), 1.048, 0.02, 18, { gravity: grav, wind, swayAmp: 0.18, seed: 753 });
  const snapBrace = dyn.addDangling(rigPal.running, fyLo.port, 7.6, 0.024, 12, { gravity: grav, wind, floorY: fDY + 0.15, seed: 754, swayAmp: 0.28 });
  addFrayedRopeEnd(b, rigPal.knot, snapBrace[snapBrace.length - 1], v3(0, -1, 0), 0.026, 4);

  // Shroud & knotted ratline webs on both masts
  for (const side of [-1, 1] as const) {
    const chF = evalHull(fU - 0.02, 0.82, side);
    addShroudAndRatlineWeb(b, rigPal, {
      mastHead: fHead, mastRadius: 0.33, mastAxis: fAxis,
      channelCenter: v3(chF.x + side * 0.40, chF.y, chF.z), hullSide: side,
      shroudSpan: 2.9, shroudCount: 4, shroudRadius: 0.036, ratlineRungs: 10,
      snappedIndices: side === 1 ? [2] : [], gravity: grav, wind, deckY: fDY + 0.2, deadeyeScale: 0.86, seed: 760 + side * 11, dynamicCollector: dyn,
    });
    const chM = evalHull(mU - 0.02, 0.82, side);
    addShroudAndRatlineWeb(b, rigPal, {
      mastHead: mHead, mastRadius: 0.35, mastAxis: mAxis,
      channelCenter: v3(chM.x + side * 0.40, chM.y, chM.z), hullSide: side,
      shroudSpan: 3.1, shroudCount: 4, shroudRadius: 0.036, ratlineRungs: 10,
      snappedIndices: side === -1 ? [1] : [], gravity: grav, wind, deckY: mDY + 0.2, deadeyeScale: 0.86, seed: 780 + side * 13, dynamicCollector: dyn,
    });
  }

  // Standing stays with woven stay-mouse collars & clove-hitches!
  const tieStay = (from: THREE.Vector3, fAx: THREE.Vector3, fR: number, to: THREE.Vector3, tAx: THREE.Vector3, tR: number, r: number, seed: number) => {
    const nose = addStayMouseCollar(b, rigPal, from, fAx, fR, new THREE.Vector3().subVectors(to, from), r);
    addSparCloveHitch(b, rigPal.standing, to, tAx, tR, r * 0.9, 3.0, true, grav, 4);
    dyn.addCatenary(rigPal.standing, nose, to, 1.026, r, 20, { gravity: grav, wind, swayAmp: 0.14, seed });
  };
  tieStay(fHead, fAxis, 0.25, spMid, spAxis, 0.21, 0.044, 791);
  tieStay(fCap, fAxis, 0.19, spOuter, spAxis, 0.16, 0.032, 792);
  tieStay(mHead, mAxis, 0.27, v3(0, fDY + 1.25, fZ), fAxis, 0.33, 0.046, 793);
  tieStay(mCap, mAxis, 0.19, fHead, fAxis, 0.25, 0.032, 794);
  void mBase;

  if (variant === 'ocean') addHullBioFouling(b, evalHull, 6400, 16);

  b.addBox(pal.deck, MAX_HB * 1.56, 0.16, tun.ru * LEN * 1.8, 0, 0.34, tunZ);
  const root = new THREE.Group();
  root.name = variant === 'ocean' ? 'OldBrigantine_Albatross' : 'OldBrigantine_Black_Swan';
  root.add(b.build('Brigantine_HullAndRig', mats));
  const dynBuilt = dyn.build('Brigantine_DynamicRopes', mats);
  root.add(dynBuilt.group);
  root.add(createBreakableDeckGap(
    mats, `brigantine_hatch_${variant}`, root.name,
    v3(0, deckY(0.42) + 0.10, (0.42 - 0.5) * LEN), 2.8, 3.4, 'wood-planks', variant, 6450 + damage.seed
  ));
  root.userData.tunnelPortal = {
    id: `brigantine_tunnel_${variant}`,
    ship: root.name,
    kind: 'tunnel',
    entry: [MAX_HB + 3.0, 0.56, tunZ],
    center: [0, 0.56, tunZ],
    exit: [-(MAX_HB + 3.0), 0.56, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 2.9,
  };
  return { group: root, animated: [dynBuilt.rig] };
}

/**
 * 3. 10th-Century Norse Viking Longship / Drakkar (~22m) — *Hrafn* / *Jormungandr*.
 * Symmetrical double-ended clinker-planked open hull sweeping high into a sculpted
 * dragon-head prow and spiral serpent-tail stern, breached oak ribcage, lashed round
 * painted wooden shields, snapped oars, side steering oar, striped tattered wool sail,
 * and historically authentic knotted clove-hitch / cleat-belayed sagging rigging!
 */
export function buildVikingLongship(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  gravity: THREE.Vector3 = v3(0, -1, 0),
  damage: DamageConfig = DEFAULT_DAMAGE
): HistoricShipResult {
  const pal = getFleetPalette(variant, 'oak_trim_ochre');
  const rigPal = getRigPalette(variant);
  const pp = getPropPalette(variant);
  const grav = gravity.clone().normalize();
  const wind = variant === 'ocean' ? v3(0.08, 0.01, -0.04) : v3(0.11, 0, 0.05);
  const rng = createRng(6501);
  const b = new MeshBatcher();
  const dyn = new DynamicRopeBuilder(variant);

  const LEN = 22.0;
  const MAX_HB = 2.48;
  const hullDark: MaterialKey = variant === 'ocean' ? 'oak_wet_dark' : 'oak_longship_tar';

  const sheerY = (u: number): number => {
    const s = Math.abs(u - 0.5) * 2; // 0 midships, 1 at ends
    return 1.38 + Math.pow(s, 2.35) * 2.45;
  };

  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    const s = Math.abs(uc - 0.5) * 2;
    const z = (uc - 0.5) * LEN;
    const hb = MAX_HB * Math.pow(Math.max(0, 1 - Math.pow(s, 1.85)), 0.72);
    const keelRise = Math.pow(s, 2.8) * 2.15;
    const sh = sheerY(uc);
    // Broad graceful shallow Norse wineglass-U clinker section
    const flare = Math.pow(Math.sin(vc * Math.PI * 0.5), 0.62) * (1 + vc * vc * 0.14);
    const endCurve = Math.sign(uc - 0.5) * Math.pow(s, 3.0) * (1 - vc) * -0.85;
    return {
      x: side * hb * flare,
      y: lerp(0.12 + keelRise, sh, Math.pow(vc, 0.88)),
      z: z + endCurve,
    };
  };

  const zones = generateShipDamage('longship', damage, { u: 0.64, v: 0.62, ru: 0.145, rv: 0.44, uJitter: 0.014 }, 2);
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;
  const inBreach = (u: number, v: number, side: 1 | -1): boolean => evalDamageSDF(u, v, side, zones) < 0;

  // Continuous sweeping curved keel rising into prow & sternpost
  const keelPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const p = evalHull(i / 20, 0, 1);
    keelPts.push(v3(0, p.y, p.z));
  }
  b.addCurvedBeam(hullDark, keelPts, 0.24, 0.34);

  // Sculpted soaring Dragon-Head Prow (+Z end) with continuous curved neck, roaring jaws, eyes & dorsal crest spines!
  const prowBase = evalHull(0.995, 1.0, 1);
  const neckPts: THREE.Vector3[] = [
    v3(0, prowBase.y - 0.55, prowBase.z - 0.28),
    v3(0, prowBase.y + 0.45, prowBase.z + 0.28),
    v3(0, prowBase.y + 1.50, prowBase.z + 0.58),
    v3(0, prowBase.y + 2.38, prowBase.z + 0.42),
    v3(0, prowBase.y + 2.86, prowBase.z + 0.22),
    v3(0, prowBase.y + 3.08, prowBase.z + 0.58),
    v3(0, prowBase.y + 3.30, prowBase.z + 1.08),
  ];
  b.addTube(hullDark, neckPts, (t) => lerp(0.24, 0.065, Math.pow(t, 1.25)), 10, true, true, 1.38);
  const head = neckPts[4];
  // Sculpted lower jaw curving smoothly out beneath the brow
  b.addTube(hullDark, [neckPts[3].clone().add(v3(0, 0.12, 0.08)), head.clone().add(v3(0, -0.14, 0.22)), head.clone().add(v3(0, -0.26, 0.72)), head.clone().add(v3(0, -0.16, 1.02))], (t) => lerp(0.14, 0.04, t), 7, true, true);
  // Swept-back curved carved horns, curled nose-tip scroll & ochre dorsal mane ridge spikes
  for (const sgn of [-1, 1] as const) {
    b.addTube(pal.trim, [head.clone().add(v3(sgn * 0.12, 0.10, -0.02)), head.clone().add(v3(sgn * 0.24, 0.42, -0.35)), head.clone().add(v3(sgn * 0.30, 0.72, -0.58))], (t) => lerp(0.058, 0.016, t), 5, true, true);
    b.addSphere(pal.trim, 0.048, 6, 4, sgn * 0.13, head.y + 0.10, head.z + 0.16);
  }
  for (let k = 0; k < 5; k++) {
    const p = neckPts[1].clone().lerp(neckPts[4], k / 4);
    b.addTube(pal.trim, [p.clone().add(v3(0, 0, -0.14)), p.clone().add(v3(0, 0.16, -0.44))], (t) => lerp(0.05, 0.014, t), 4, true, true);
  }

  // Sculpted tight spiral Serpent-Tail Stern (-Z end)!
  const stBase = evalHull(0.005, 1.0, 1);
  const tailPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const ang = t * Math.PI * 2.55;
    const rad = lerp(0.85, 0.14, t);
    tailPts.push(v3(
      0,
      stBase.y + 0.1 + t * 1.95 - Math.cos(ang) * rad * 0.55,
      stBase.z - 0.15 - Math.sin(ang) * rad * 0.85
    ));
  }
  b.addTube(hullDark, tailPts, (t) => lerp(0.22, 0.045, t), 7, true, true, 1.25);

  // Delicate curved open U-shaped ash/oak ribcage frames (24 frames!)
  for (let r = 2; r < 25; r++) {
    const u = r / 26;
    if (inRaceTunnelCore(u, zones, 0.84)) continue;
    for (const side of [-1, 1] as const) {
      const brk = inBreach(u, 0.85, side);
      const vTop = brk ? lerp(0.55, 0.96, rng()) : 0.98;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 7; k++) {
        const p = evalHull(u, (k / 7) * vTop, side);
        pts.push(v3(p.x - side * 0.06, p.y + 0.02, p.z));
      }
      b.addCurvedBeam(pal.rib, pts, 0.10, 0.14, undefined, true, true, pal.splinter, false, brk);
    }
    // Transverse rowing thwarts / cross-beams (some snapped crookedly!)
    if (r >= 6 && r <= 20 && r % 2 === 0 && r !== 13) {
      const pS = evalHull(u, 0.72, -1), pP = evalHull(u, 0.72, 1);
      if (inBreach(u, 0.78, 1)) {
        b.addCurvedBeam(pal.oakA, [v3(pS.x + 0.1, pS.y, pS.z), v3(pS.x * 0.15, pS.y - 0.12, pS.z)], 0.14, 0.10, undefined, true, true, pal.splinter, false, true);
      } else {
        b.addCurvedBeam(pal.oakA, [v3(pS.x + 0.1, pS.y, pS.z), v3(pP.x - 0.1, pP.y, pP.z)], 0.24, 0.09);
      }
    }
  }

  // 11 stepped clinker-overlapping curved hull strakes
  const strakes = 11;
  for (const side of [-1, 1] as const) {
    for (let s = 0; s < strakes; s++) {
      const vm = (s + 0.5) / strakes;
      const baseH = (1 / strakes) * (vm < 0.4 ? 1.24 : 1.04); // slight clinker overlap!
      const jit = (rng() - 0.5) * 0.03;
      let run: THREE.Vector3[] = [];
      let wasB = false;
      const flush = (bE: boolean) => {
        if (run.length >= 2) {
          const mat = s === strakes - 1 ? pal.trim : s % 3 === 0 ? pal.oakA : hullDark;
          b.addCurvedBeam(mat, run, 0.085, (t) => {
            const p = run[Math.min(run.length - 1, Math.floor(t * (run.length - 1)))];
            return sheerY(clamp(p.z / LEN + 0.5, 0, 1)) * baseH * 0.72;
          }, undefined, true, true, pal.splinter, wasB, bE);
        }
        run = [];
      };
      for (let i = 0; i <= 38; i++) {
        const u = i / 38;
        if (inBreach(clamp(u + jit, 0, 1), vm, side)) {
          flush(true);
          wasB = true;
        } else {
          const p = evalHull(u, vm, side);
          // Subtle clinker outward lap step per strake
          run.push(v3(p.x + side * (s % 2) * 0.025, p.y, p.z));
        }
      }
      flush(false);
    }

    // Row of weathered painted round wooden Viking shields lashed along the intact gunwale!
    for (let si = 0; si < 9; si++) {
      const su = lerp(0.20, 0.80, si / 8);
      if (inBreach(su, 0.90, side) || (si === 5 && side === -1)) continue;
      const sp = evalHull(su, 0.96, side);
      const tilt = (rng() - 0.5) * 0.35;
      const sMat: MaterialKey = variant === 'ocean' ? (si % 2 === 0 ? 'oak_wet_trim' : 'oak_wet_moss') : (si % 3 === 0 ? 'shield_blue' : si % 3 === 1 ? 'shield_ochre' : 'oak_caravel_red');
      b.pushTransform([sp.x + side * 0.14, sp.y - 0.08, sp.z], [tilt, 0, Math.PI * 0.5]);
      b.addCylinder(sMat, 0.44, 0.44, 0.055, 12);
      b.addTorus(pal.oakDark, 0.44, 0.032, 12, 4);
      // Domed forged-iron central shield boss
      b.addLathe(pal.ironRust, [[0.14, 0.02], [0.12, 0.08], [0.06, 0.12], [0.01, 0.13]], 8, true, true);
      b.popMatrix();
      // Knotted hemp tie lashing each shield rim onto the gunwale!
      addTrefoilKnot(b, rigPal.knot, v3(sp.x + side * 0.12, sp.y + 0.18, sp.z), 0.026, 0.95, 12, 3);
    }

    // 3 snapped tapering wooden oars protruding askew out of oarports
    for (const ou of [0.34, 0.52, 0.68]) {
      if (inBreach(ou, 0.85, side)) continue;
      const op = evalHull(ou, 0.88, side);
      const oTip = v3(op.x + side * lerp(2.2, 3.8, rng()), op.y - lerp(0.5, 1.4, rng()), op.z + (rng() - 0.5) * 1.4);
      b.addTube(pal.oakB, [v3(op.x - side * 0.8, op.y + 0.25, op.z), v3(op.x, op.y, op.z), oTip], (t) => lerp(0.048, 0.028, t), 5, true, true);
    }
  }

  // Side steering oar (steerboard) lashed to starboard quarter with heavy knotted hemp collar!
  const steerP = evalHull(0.18, 0.88, -1);
  const steerTip = v3(steerP.x - 0.75, -0.35, steerP.z - 0.65);
  b.addTube(pal.oakDark, [v3(steerP.x - 0.15, steerP.y + 0.75, steerP.z + 0.1), v3(steerP.x - 0.35, steerP.y, steerP.z), steerTip], 0.075, 6, true, true);
  b.addBox(pal.oakDark, 0.08, 1.15, 0.42, steerTip.x - 0.05, steerTip.y + 0.45, steerTip.z - 0.05);
  addSparCloveHitch(b, rigPal.knot, v3(steerP.x - 0.28, steerP.y, steerP.z), v3(0, 1, 0), 0.09, 0.028, 3.5, true, grav, 4);

  // Interior floorboards, mast-fish (kjerringa) timber & crates
  b.addBox(pal.deck, 1.9, 0.08, 11.2, 0, 0.42, 0);
  b.addBox(hullDark, 0.78, 0.38, 2.4, 0, 0.58, 0);
  b.pushTransform([0.72, 0.48, -2.8], [0.1, 0.4, -0.2]);
  addCrate(b, pp, 0.75, 0.56, 0.62, false);
  b.popMatrix();

  // --- Snapped Single Mast, Crooked Yard, Striped Tattered Wool Sail & Authentic Norse Rigging ---
  const mH = 11.2;
  b.pushTransform([0, 0.45, 0]);
  b.addSplinteredMast(pal.mast, pal.splinter, 0.26, 0.14, mH, 10, true, false, 801);
  b.popMatrix();
  for (const wy of [2.6, 5.2, 7.6]) {
    addSparCloveHitch(b, rigPal.standing, v3(0, wy, 0), v3(0, 1, 0), lerp(0.26, 0.14, wy / mH), 0.024, 3.0, false, undefined, 4);
  }
  const mHead = v3(0, 8.85, 0);
  // Crooked square yard slung with heavy rope parrel collar + striped cream/crimson tattered wool sail!
  const yY = 7.95, yLen = 10.4, yRoll = -0.38, yYaw = 0.28;
  addSparCloveHitch(b, rigPal.standing, v3(0, yY, 0), v3(0, 1, 0), 0.22, 0.036, 3.5, true, grav, 4);
  b.pushTransform([0, yY, 0.24], [0, yYaw, yRoll]);
  b.pushTransform([0, 0, 0], [0, 0, -Math.PI * 0.5]);
  b.addSplinteredMast(pal.mast, pal.splinter, 0.12, 0.06, yLen * 0.5, 8, false, false, 803);
  b.popMatrix();
  b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
  b.addSplinteredMast(pal.mast, pal.splinter, 0.12, 0.06, yLen * 0.46, 8, true, false, 805);
  b.popMatrix();
  addRobandLashings(b, rigPal.knot, v3(-yLen * 0.40, 0, 0), v3(yLen * 0.40, 0, 0), 0.10, 0.08, 0.018, 10);
  b.pushTransform([0, -0.14, 0.10], [0.12, 0, 0]);
  addSmoothTatteredSail(b, pal.sailA, pal.sailB, yLen * 0.84, 4.6, 807, 0.96, false);
  b.popMatrix();
  b.popMatrix();

  const yq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yYaw, yRoll));
  const yPort = v3(yLen * 0.46, 0, 0).applyQuaternion(yq).add(v3(0, yY, 0.24));
  const yStbd = v3(-yLen * 0.42, 0, 0).applyQuaternion(yq).add(v3(0, yY, 0.24));

  // Heavy knotted forestay lashed straight around the dragon's neck + backstay lashed to serpent tail!
  const prowTie = neckPts[2];
  const tailTie = tailPts[5];
  const noseF = addStayMouseCollar(b, rigPal, mHead, v3(0, 1, 0), 0.20, new THREE.Vector3().subVectors(prowTie, mHead), 0.042);
  addSparCloveHitch(b, rigPal.knot, prowTie, v3(0, 1, 0.18), 0.20, 0.036, 3.5, true, grav, 4);
  dyn.addCatenary(rigPal.standing, noseF, prowTie, 1.028, 0.042, 20, { gravity: grav, wind, swayAmp: 0.15, seed: 811 });

  addSparCloveHitch(b, rigPal.knot, tailTie, v3(0, 1, -0.22), 0.18, 0.034, 3.0, true, grav, 4);
  dyn.addCatenary(rigPal.standing, mHead.clone().add(v3(0, -0.15, -0.2)), tailTie, 1.032, 0.038, 20, { gravity: grav, wind, swayAmp: 0.16, seed: 812 });

  // 3-per-side Norse shrouds tied with toggle-hitches directly to horned wooden gunwale cleats (1 snapped dangling!)
  for (const side of [-1, 1] as const) {
    for (let s = 0; s < 3; s++) {
      const su = lerp(0.42, 0.56, s / 2);
      const top = mHead.clone().add(v3(side * 0.18, -0.25 - s * 0.05, (s - 1) * 0.12));
      if (side === 1 && s === 1) {
        const dp = dyn.addDangling(rigPal.standing, top, 6.2, 0.032, 10, { gravity: grav, wind, floorY: 0.55, seed: 821, swayAmp: 0.26 });
        addFrayedRopeEnd(b, rigPal.running, dp[dp.length - 1], v3(0, -1, 0), 0.032, 5);
        continue;
      }
      const gp = evalHull(su, 0.96, side);
      const cleatP = v3(gp.x - side * 0.08, gp.y + 0.06, gp.z);
      addCleatBelayed(b, rigPal, cleatP, [0, 0, side * 0.3], 0.95, true, false);
      b.addTube(rigPal.standing, solveVerletRope(top, cleatP, 1.03 + s * 0.015, 10, { gravity: grav, wind }), 0.032, 4, true, true);
      addTrefoilKnot(b, rigPal.knot, cleatP.clone().add(v3(0, 0.12, 0)), 0.032, 0.9, 12, 3);
    }
  }
  // Halyard block tackle + sagging yard braces tied to cleats + Flemish coil
  addBlockAndTackle(b, rigPal, mHead.clone().add(v3(0, -0.6, -0.28)), v3(0, 0.95, -0.78), 0.20, 0.022, 2, 1.06, grav);
  addFlemishCoil(b, rigPal.running, v3(-0.65, 0.48, -0.6), 0.44, 0.028, 4.0, 0.5);
  const braceStbd = evalHull(0.28, 0.96, -1);
  const bracePort = evalHull(0.28, 0.96, 1);
  dyn.addCatenary(rigPal.running, yStbd, v3(braceStbd.x, braceStbd.y + 0.12, braceStbd.z), 1.055, 0.024, 18, { gravity: grav, wind, swayAmp: 0.18, seed: 825 });
  dyn.addCatenary(rigPal.running, yPort, v3(bracePort.x, bracePort.y + 0.12, bracePort.z), 1.06, 0.024, 18, { gravity: grav, wind, swayAmp: 0.20, seed: 826 });
  // One loose slack rope trailing from yardarm onto deck
  const loose = solveDanglingRope(v3(0.8, yY - 2.2, 0.3), 4.8, 10, { gravity: grav, wind, floorY: 0.52, seed: 830 });
  b.addTube(rigPal.running, loose, 0.022, 3, true, true);

  if (variant === 'ocean') addHullBioFouling(b, evalHull, 6600, 12);

  b.addBox(pal.deck, MAX_HB * 1.52, 0.14, tun.ru * LEN * 1.85, 0, 0.32, tunZ);
  const root = new THREE.Group();
  root.name = variant === 'ocean' ? 'OldLongship_Jormungandr' : 'OldLongship_Hrafn';
  root.add(b.build('Longship_HullAndRig', mats));
  const dynBuilt = dyn.build('Longship_DynamicRopes', mats);
  root.add(dynBuilt.group);
  root.add(createBreakableDeckGap(
    mats, `longship_planks_${variant}`, root.name,
    v3(0, 1.05, -2.6), 2.4, 3.0, 'wood-planks', variant, 6650 + damage.seed
  ));
  root.userData.tunnelPortal = {
    id: `longship_tunnel_${variant}`,
    ship: root.name,
    kind: 'tunnel',
    entry: [MAX_HB + 3.0, 0.48, tunZ],
    center: [0, 0.48, tunZ],
    exit: [-(MAX_HB + 3.0), 0.48, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 2.6,
  };
  return { group: root, animated: [dynBuilt.rig] };
}

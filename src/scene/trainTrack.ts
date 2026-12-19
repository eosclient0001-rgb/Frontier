import * as THREE from 'three';
import { addFernCluster, addHangingVine } from './envProps';
import { MeshBatcher, v3 } from './geom';
import type { MaterialKey } from './materials';
import { createRng, lerp } from './rng';
import { TRAIN_GAUGE, TRAIN_RAIL_H, addExtrudedZ, addOrganicLump, addQuadFacing, type TrainPalette } from './trainCommon';
import type { TrainVariant } from './types';

export interface TrackOptions {
  variant?: TrainVariant;
  concreteTies?: boolean;
  thirdRail?: boolean;
  withBallast?: boolean;
  tieSpacing?: number;
  seed?: number;
  overgrowth?: number; // 0..1
  sandDrifts?: boolean;
  warpEnd?: boolean;
  noRightRailAfter?: number; // optional broken gap z
}

const HALF_G = TRAIN_GAUGE * 0.5 + 0.036; // centerline of each rail head (inner gauge edge = ±0.7175)

function ballastMat(v: TrainVariant): MaterialKey {
  if (v === 'desert') return 'train_ballast_tan';
  if (v === 'forest') return 'train_ballast_moss';
  if (v === 'arctic') return 'train_snow_crust';
  return 'train_ballast_grey';
}

function tieMat(v: TrainVariant, concrete: boolean): MaterialKey {
  if (concrete) return 'train_sleeper_conc';
  return v === 'forest' ? 'jungle_bark' : 'train_sleeper_wood';
}

function railMat(v: TrainVariant): MaterialKey {
  return v === 'clean' ? 'train_rail_steel' : 'train_rail_rust';
}

/**
 * Adds a crisp standard-gauge (1.435 m) straight track segment centered on `x = 0, z ∈ [zStart, zEnd]`
 * with the running railhead top strictly at `y = 0.0` (so every train wheel sits flush on `y = 0`!).
 */
export function addStraightTrackSegment(b: MeshBatcher, zStart: number, zEnd: number, opts: TrackOptions = {}): void {
  const variant = opts.variant ?? 'city';
  const len = Math.abs(zEnd - zStart);
  if (len < 0.2) return;
  const z0 = Math.min(zStart, zEnd);
  const z1 = Math.max(zStart, zEnd);
  const zm = (z0 + z1) * 0.5;
  const concrete = opts.concreteTies ?? (variant === 'city');
  const tieSp = opts.tieSpacing ?? 0.72;
  const rng = createRng(opts.seed ?? 9101);
  const over = opts.overgrowth ?? (variant === 'forest' ? 0.72 : variant === 'city' ? 0.10 : 0.0);
  const doSand = opts.sandDrifts ?? (variant === 'desert');

  const railBotY = -TRAIN_RAIL_H; // -0.172
  const tieH = 0.15;
  const tieCY = railBotY - tieH * 0.5; // -0.247

  // Trapezoidal crushed-stone ballast embankment
  if (opts.withBallast !== false) {
    const prof: Array<[number, number]> = [
      [-2.35, -0.58],
      [2.35, -0.58],
      [1.68, railBotY - 0.05],
      [-1.68, railBotY - 0.05],
    ];
    addExtrudedZ(b, ballastMat(variant), prof, z0, z1);
  }

  // Railway sleepers / crossties + steel tie plates
  const tMat = tieMat(variant, concrete);
  const count = Math.max(1, Math.floor(len / tieSp));
  for (let i = 0; i <= count; i++) {
    const tz = lerp(z0 + 0.18, z1 - 0.18, i / Math.max(1, count));
    const jitter = variant === 'clean' ? 0 : (rng() - 0.5) * 0.025;
    if (variant !== 'clean' && rng() < 0.04) continue; // occasional rotted missing sleeper
    b.addBox(tMat, concrete ? 2.52 : 2.58, tieH, concrete ? 0.24 : 0.22, jitter, tieCY, tz);
    // Steel tie-plates/Pandrol clip pads under both rails
    b.addBox('train_underframe', 0.24, 0.026, 0.28, -HALF_G, railBotY + 0.01, tz);
    b.addBox('train_underframe', 0.24, 0.026, 0.28, HALF_G, railBotY + 0.01, tz);

    // Overgrowth: delicate low mossy cushions & ferns sprouting right between the weathered sleepers!
    if (over > 0 && rng() < over * 0.42) {
      const mx = (rng() - 0.5) * 2.5;
      const mr = 0.14 + rng() * 0.24;
      b.pushTransform([mx, railBotY - 0.05, tz], [0, rng() * Math.PI, 0]);
      addOrganicLump(b, rng() < 0.65 ? 'jungle_moss' : 'train_moss_bright', mr * 1.35, mr * 0.26, mr * 1.15, Math.floor(rng() * 9999), 0.22, 7, 4);
      b.popMatrix();
      if (variant === 'forest' && rng() < over * 0.30) {
        addFernCluster(b, v3(mx, railBotY - 0.06, tz), 0.36 + rng() * 0.44, Math.floor(rng() * 9999));
      }
    }
    // Desert: occasional low drifted sand tongue partially burying sleepers!
    if (doSand && rng() < 0.14) {
      const sx = (rng() - 0.5) * 2.1;
      const sr = 0.32 + rng() * 0.46;
      b.pushTransform([sx, railBotY - 0.09, tz], [0, rng() * Math.PI, 0]);
      addOrganicLump(b, 'train_dust_sand', sr * 1.9, sr * 0.15, sr * 1.4, Math.floor(rng() * 9999), 0.16, 7, 4);
      b.popMatrix();
    }
  }

  // Twin Vignoles flat-bottom I-profile steel rails (foot + web + shiny/rusted crown at y = 0!)
  const rSideMat = railMat(variant);
  const rTopMat: MaterialKey = variant === 'clean' ? 'train_rail_steel' : variant === 'city' ? 'train_stainless_dull' : rSideMat;
  for (const s of [-1, 1]) {
    const rx = s * HALF_G;
    const endZ = s === 1 && opts.noRightRailAfter !== undefined ? Math.min(z1, opts.noRightRailAfter) : z1;
    const rLen = Math.max(0.2, endZ - z0);
    const rMid = (z0 + endZ) * 0.5;
    if (opts.warpEnd && len > 4) {
      const straightEnd = endZ - 2.6;
      const sLen = Math.max(0.2, straightEnd - z0);
      b.addBox(rSideMat, 0.135, 0.036, sLen, rx, railBotY + 0.018, (z0 + straightEnd) * 0.5);
      b.addBox(rSideMat, 0.038, 0.092, sLen, rx, railBotY + 0.082, (z0 + straightEnd) * 0.5);
      b.addBox(rTopMat, 0.074, 0.048, sLen, rx, -0.024, (z0 + straightEnd) * 0.5);
      // Twisted peeled-up snapped rail ribbon at viaduct break / derailment!
      b.addTube(
        rSideMat,
        [
          v3(rx, -0.06, straightEnd),
          v3(rx + s * 0.25, 0.18 * s, straightEnd + 1.1),
          v3(rx + s * 0.85, -0.65 + (s > 0 ? 0.9 : 0), straightEnd + 2.4),
        ],
        0.048,
        6,
        true,
        true
      );
    } else {
      b.addBox(rSideMat, 0.135, 0.036, rLen, rx, railBotY + 0.018, rMid);
      b.addBox(rSideMat, 0.038, 0.092, rLen, rx, railBotY + 0.082, rMid);
      b.addBox(rTopMat, 0.074, 0.048, rLen, rx, -0.024, rMid);
    }
  }

  // Optional electrified 3rd power rail with yellow protective fiberglass cover board (city metro!)
  if (opts.thirdRail) {
    const tx = HALF_G + 0.48;
    b.addBox('train_rail_steel', 0.06, 0.10, len, tx, 0.02, zm);
    b.addBox('train_safety_yellow', 0.18, 0.04, len, tx, 0.16, zm);
    for (let z = z0 + 0.6; z < z1 - 0.3; z += 2.6) {
      b.addBox('train_underframe', 0.08, 0.34, 0.08, tx + 0.06, 0.0, z);
    }
  }
}

/**
 * Adds a smooth curved/sweeping railway track following an ordered list of 3D railhead center points.
 */
export function addCurvedTrack(b: MeshBatcher, pts: THREE.Vector3[], opts: TrackOptions = {}): void {
  if (pts.length < 2) return;
  const variant = opts.variant ?? 'forest';
  const concrete = opts.concreteTies ?? false;
  const tMat = tieMat(variant, concrete);
  const rMat = railMat(variant);
  const bMat = ballastMat(variant);
  const railBotY = -TRAIN_RAIL_H;
  const up = v3(0, 1, 0);

  const leftPts: THREE.Vector3[] = [];
  const rightPts: THREE.Vector3[] = [];
  let accumTie = 0;
  const tieSp = opts.tieSpacing ?? 0.78;

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(pts.length - 1, i + 1)];
    const tan = new THREE.Vector3(pNext.x - pPrev.x, pNext.y - pPrev.y, pNext.z - pPrev.z).normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();
    leftPts.push(v3(p.x - right.x * HALF_G, p.y - 0.055, p.z - right.z * HALF_G));
    rightPts.push(v3(p.x + right.x * HALF_G, p.y - 0.055, p.z + right.z * HALF_G));

    if (i > 0) {
      const prev = pts[i - 1];
      const segLen = Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
      const steps = Math.max(1, Math.floor((accumTie + segLen) / tieSp));
      for (let k = 0; k < steps; k++) {
        const dist = (k + 1) * tieSp - accumTie;
        if (dist > segLen) break;
        const u = dist / Math.max(1e-4, segLen);
        const mx = lerp(prev.x, p.x, u);
        const my = lerp(prev.y, p.y, u);
        const mz = lerp(prev.z, p.z, u);
        const yaw = Math.atan2(tan.x, tan.z);
        b.pushTransform([mx, my + railBotY - 0.075, mz], [0, yaw, 0]);
        b.addBox(tMat, 2.56, 0.15, 0.22);
        b.popMatrix();
      }
      accumTie = (accumTie + segLen) % tieSp;

      if (opts.withBallast !== false) {
        const prevTan = new THREE.Vector3(
          pts[i].x - pts[Math.max(0, i - 2)].x,
          pts[i].y - pts[Math.max(0, i - 2)].y,
          pts[i].z - pts[Math.max(0, i - 2)].z
        ).normalize();
        const prevRight = new THREE.Vector3().crossVectors(prevTan, up).normalize();
        const p0L = v3(prev.x - prevRight.x * 2.1, prev.y - 0.22, prev.z - prevRight.z * 2.1);
        const p0R = v3(prev.x + prevRight.x * 2.1, prev.y - 0.22, prev.z + prevRight.z * 2.1);
        const p1R = v3(p.x + right.x * 2.1, p.y - 0.22, p.z + right.z * 2.1);
        const p1L = v3(p.x - right.x * 2.1, p.y - 0.22, p.z - right.z * 2.1);
        addQuadFacing(b, bMat, p0L, p0R, p1R, p1L, up);
      }
    }
  }
  b.addTube(rMat, leftPts, 0.052, 6, true, true);
  b.addTube(rMat, rightPts, 0.052, 6, true, true);
}

/**
 * Overhead catenary electrification portal gantry spanning `spanW` (centered at `x = 0, z = 0`, base at `y = -0.45`).
 */
export function addCatenaryPortal(b: MeshBatcher, spanW: number, height: number, pal: TrainPalette, wireSpanZ = 0, broken = false): void {
  const hw = spanW * 0.5;
  const mastMat = pal.grime;
  for (const s of [-1, 1]) {
    b.addBox('city_concrete', 0.62, 0.55, 0.62, s * hw, -0.22, 0);
    // Lattice H-beam vertical mast
    b.addBox(mastMat, 0.26, height, 0.14, s * hw, height * 0.5 - 0.2, 0);
    b.addBox(mastMat, 0.10, height, 0.28, s * hw, height * 0.5 - 0.2, 0);
    // Diagonal knee brace
    b.pushTransform([s * (hw - 0.58), height - 0.85, 0], [0, 0, s * 0.72]);
    b.addBox(mastMat, 0.12, 1.55, 0.12);
    b.popMatrix();
  }
  // Horizontal open cross-arm truss beam
  const beamY = height - 0.28;
  b.pushTransform([0, beamY, 0], [0, 0, broken ? 0.14 : 0]);
  b.addBox(mastMat, spanW + 0.4, 0.12, 0.16, 0, 0.20, 0);
  b.addBox(mastMat, spanW + 0.4, 0.12, 0.16, 0, -0.18, 0);
  const bays = Math.max(4, Math.floor(spanW / 1.1));
  for (let i = 0; i <= bays; i++) {
    const bx = lerp(-hw + 0.3, hw - 0.3, i / bays);
    b.addBox(mastMat, 0.06, 0.38, 0.06, bx, 0, 0);
  }
  // Ceramic ribbed insulator discs & contact-wire dropper hangers
  for (const ix of spanW > 7 ? [-hw * 0.48, hw * 0.48] : [0]) {
    b.addCylinder('city_stripe_white', 0.085, 0.085, 0.32, 8, ix, -0.38, 0);
    b.addCylinder('train_rail_steel', 0.025, 0.025, 0.42, 6, ix, -0.72, 0);
    if (wireSpanZ > 0) {
      b.addBox('train_underframe', 0.022, 0.022, wireSpanZ, ix, -0.92, wireSpanZ * 0.5);
      b.addBox('train_underframe', 0.018, 0.018, wireSpanZ, ix, -0.32, wireSpanZ * 0.5);
    }
  }
  b.popMatrix();
}

/**
 * Iconic American/post-apocalyptic railroad crossing signal (X-crossbuck, twin hooded flashing lanterns,
 * striped red-and-white counterweighted barrier gate arm, & relay cabinet). Base at `(0, 0, 0)`.
 */
export function addRailCrossingSignal(b: MeshBatcher, pal: TrainPalette, gateAngle = 0.22, snapped = false, tilt = 0.04): void {
  b.pushTransform([0, 0, 0], [tilt * 0.5, 0, tilt]);
  // Concrete plinth + galvanized steel pole
  b.addBox('city_concrete', 0.62, 0.24, 0.62, 0, 0.12, 0);
  b.addCylinder(pal.stainless, 0.068, 0.078, 3.85, 10, 0, 2.08, 0);
  // Iconic white/red tilted X-crossbuck blades
  for (const ang of [Math.PI * 0.25, -Math.PI * 0.25]) {
    b.pushTransform([0, 3.45, 0.09], [0, 0, ang]);
    b.addBox('city_stripe_white', 1.48, 0.22, 0.035);
    b.addBox(pal.underframe, 1.32, 0.055, 0.042);
    b.popMatrix();
  }
  // Horizontal crossbar + twin round black target discs + hooded red flashing lenses
  b.pushTransform([0, 2.52, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder(pal.stainless, 0.04, 0.04, 0.96, 8);
  b.popMatrix();
  for (const s of [-0.46, 0.46]) {
    b.pushTransform([s, 2.52, 0.10], [Math.PI * 0.5, 0, 0]);
    b.addCylinder(pal.underframe, 0.24, 0.24, 0.04, 14);
    b.addCylinder(pal.taillight, 0.13, 0.13, 0.08, 12, 0, 0.04, 0);
    b.popMatrix();
  }
  // Counterweighted red-and-white striped barrier gate mechanism (extending toward +X)
  b.addBox(pal.underframe, 0.34, 0.38, 0.30, 0.12, 1.18, 0.14);
  b.pushTransform([0.16, 1.18, 0.28], [0, 0, gateAngle]);
  b.addBox(pal.underframe, 0.68, 0.12, 0.12, -0.36, 0, 0); // counterweight arm
  b.addCylinder(pal.underframe, 0.18, 0.18, 0.10, 10, -0.68, 0, 0);
  const segs = snapped ? 4 : 8;
  for (let i = 0; i < segs; i++) {
    b.addBox(i % 2 === 0 ? 'train_safety_red' : 'city_stripe_white', 0.46, 0.11, 0.035, 0.25 + i * 0.46, 0, 0);
  }
  b.popMatrix();
  // Adjacent silver-grey trackside relay bungalow box
  b.addBox(pal.stainless, 1.15, 1.48, 0.88, -1.45, 0.74, -0.35);
  b.addBox(pal.grime, 1.24, 0.10, 0.96, -1.45, 1.50, -0.35);
  b.popMatrix();
}

/**
 * Elevated urban concrete box-girder subway viaduct with parapet crash walls, flared T-piers,
 * and optional broken ragged concrete end. Top rail-bed surface is at `y = -0.34` (so tracks at `y = 0` rest flush!).
 */
export function addConcreteViaduct(b: MeshBatcher, zStart: number, zEnd: number, width: number, groundY: number, pierSpacing = 16): void {
  const z0 = Math.min(zStart, zEnd);
  const z1 = Math.max(zStart, zEnd);
  const len = z1 - z0;
  const zm = (z0 + z1) * 0.5;
  const hw = width * 0.5;
  const mat: MaterialKey = 'city_concrete';
  const grime: MaterialKey = 'train_grime_dark';

  // Box-girder concrete deck slab & flared parapet acoustic/crash walls
  const deckProf: Array<[number, number]> = [
    [-hw + 0.65, -1.65],
    [hw - 0.65, -1.65],
    [hw, -0.68],
    [hw, 0.72],
    [hw - 0.34, 0.72],
    [hw - 0.34, -0.32],
    [-hw + 0.34, -0.32],
    [-hw + 0.34, 0.72],
    [-hw, 0.72],
    [-hw, -0.68],
  ];
  addExtrudedZ(b, mat, deckProf, z0, z1);
  // Dark weathered expansion drip-strip along outer cornice
  for (const s of [-1, 1]) {
    b.addBox(grime, 0.08, 0.14, len, s * (hw + 0.02), -0.62, zm);
    b.addBox(grime, 0.38, 0.08, len, s * (hw - 0.17), 0.75, zm);
  }

  // Reinforced-concrete hammerhead T-piers down to groundY
  const pierH = Math.max(0.5, -1.65 - groundY);
  const nPiers = Math.max(2, Math.floor(len / pierSpacing) + 1);
  for (let i = 0; i < nPiers; i++) {
    const pz = lerp(z0 + 2.4, z1 - 2.4, i / Math.max(1, nPiers - 1));
    // Hammerhead cross-cap
    b.addBox(mat, width - 0.9, 0.88, 1.85, 0, -2.06, pz);
    // Twin octagonal/chamfered columns (or central sturdy pier for single-track)
    if (width > 6.5) {
      for (const s of [-1, 1]) {
        b.addBox(mat, 1.38, pierH, 1.38, s * (hw * 0.48), groundY + pierH * 0.5, pz);
        b.addBox(grime, 1.62, 0.42, 1.62, s * (hw * 0.48), groundY + 0.21, pz);
      }
    } else {
      b.addBox(mat, 1.65, pierH, 1.55, 0, groundY + pierH * 0.5, pz);
      b.addBox(grime, 1.98, 0.42, 1.85, 0, groundY + 0.21, pz);
    }
  }
}

/**
 * Iconic weathered Pratt/Warren through-truss steel railway bridge (railhead at `y = 0`, span along Z).
 */
export function addSteelTrussBridge(
  b: MeshBatcher,
  len: number,
  groundY: number,
  variant: TrainVariant,
  brokenAfterZ?: number
): void {
  const hw = 2.65;
  const topY = 6.15;
  const botY = -0.52;
  const steel: MaterialKey = variant === 'clean' ? 'train_bridge_steel' : 'train_rust_heavy';
  const dark: MaterialKey = 'train_underframe';
  const z0 = -len * 0.5;
  const zEnd = brokenAfterZ !== undefined ? brokenAfterZ : len * 0.5;
  const activeLen = Math.max(4, zEnd - z0);
  const zm = (z0 + zEnd) * 0.5;
  const bays = Math.max(3, Math.round(activeLen / 4.2));

  // Heavy lower plate-girder deck chords & top chord ending cleanly at the two slanted hip-post peaks!
  const topZ0 = lerp(z0, zEnd, 1 / bays);
  const topZ1 = lerp(z0, zEnd, (bays - 1) / bays);
  const topLen = Math.max(2, topZ1 - topZ0);
  const topMid = (topZ0 + topZ1) * 0.5;
  for (const s of [-1, 1]) {
    b.addBox(steel, 0.36, 0.62, activeLen, s * hw, botY, zm);
    b.addBox(steel, 0.32, 0.38, topLen + 0.36, s * hw, topY, topMid);
  }
  for (let i = 0; i <= bays; i++) {
    const bz = lerp(z0, zEnd, i / bays);
    b.addBox(dark, hw * 2.08, 0.34, 0.26, 0, botY, bz);
    if (i > 0 && i < bays) {
      // Vertical steel truss posts, gusset plates & overhead portal sway tie-beams
      for (const s of [-1, 1]) {
        b.addBox(steel, 0.24, topY - botY, 0.24, s * hw, (topY + botY) * 0.5, bz);
        b.addBox(dark, 0.34, 0.48, 0.48, s * hw, topY - 0.08, bz);
      }
      b.addBox(steel, hw * 2.0, 0.24, 0.22, 0, topY, bz);
    }
    if (i < bays) {
      const bzNext = lerp(z0, zEnd, (i + 1) / bays);
      const midZ = (bz + bzNext) * 0.5;
      const dz = bzNext - bz;
      const dy = topY - botY;
      const diagLen = Math.hypot(dz, dy);
      // Force end bays (i=0 & i=bays-1) to slant strictly inward like a true Pratt through-truss!
      const sign = i === 0 ? 1 : i === bays - 1 ? -1 : i % 2 === 0 ? 1 : -1;
      const ang = Math.atan2(dz, dy) * sign;
      for (const s of [-1, 1]) {
        b.pushTransform([s * hw, (topY + botY) * 0.5, midZ], [ang, 0, 0]);
        b.addBox(steel, i === 0 || i === bays - 1 ? 0.28 : 0.18, diagLen, i === 0 || i === bays - 1 ? 0.28 : 0.20);
        b.popMatrix();
      }
    }
    // Hanging moss vines dripping off the forest truss bridge!
    if (variant === 'forest' && i > 0 && i < bays) {
      const sTop = i % 2 === 0 ? 1 : -1;
      const dropTop = 1.6 + (i % 3) * 0.9;
      addHangingVine(b, v3(sTop * hw, topY - 0.15, bz), v3(sTop * (hw - 0.35), topY - 0.15 - dropTop, bz + 0.45), 0.35, 0.036);
      const dropBot = 1.4 + (i % 2) * 0.8;
      addHangingVine(b, v3(-sTop * hw, botY - 0.2, bz), v3(-sTop * (hw + 0.28), botY - 0.2 - dropBot, bz - 0.35), 0.3, 0.032);
    }
  }
  // Twin rail stringers & dense timber bridge deck ties
  for (const s of [-1, 1]) {
    b.addBox(dark, 0.18, 0.28, activeLen, s * HALF_G, -0.32, zm);
  }
  addStraightTrackSegment(b, z0, zEnd, { variant, withBallast: false, concreteTies: false, tieSpacing: 0.48, warpEnd: brokenAfterZ !== undefined });

  // Massive weathered masonry stone abutment piers at both ends
  const pierH = Math.max(0.8, botY - 0.2 - groundY);
  for (const az of [z0 - 1.2, len * 0.5 + 1.2]) {
    b.addBox('city_concrete', hw * 2.4, pierH, 3.2, 0, groundY + pierH * 0.5, az);
    b.addBox(dark, hw * 2.55, 0.36, 3.45, 0, botY - 0.28, az);
  }
}

/**
 * Heavy bolted end-of-track steel friction buffer stop with red-and-white hazard cross-beam.
 * Front bumper face sits at `z = 0`, resting on rails at `y = 0`.
 */
export function addBufferStop(b: MeshBatcher): void {
  for (const s of [-1, 1]) {
    b.pushTransform([s * HALF_G, 0.52, -0.58], [0.68, 0, 0]);
    b.addBox('train_underframe', 0.12, 1.55, 0.12);
    b.popMatrix();
    b.pushTransform([s * HALF_G, 0.52, 0.52], [-0.62, 0, 0]);
    b.addBox('train_underframe', 0.12, 1.48, 0.12);
    b.popMatrix();
  }
  b.addBox('train_safety_red', 2.45, 0.36, 0.22, 0, 0.94, 0);
  for (const sx of [-0.65, 0, 0.65]) {
    b.addBox('city_stripe_white', 0.32, 0.37, 0.24, sx, 0.94, 0);
  }
}

/**
 * Weathered leaning timber railway telegraph/utility pole with double cross-arms.
 */
export function addRailwayTelegraphPole(b: MeshBatcher, height: number, tiltX: number, tiltZ: number): void {
  b.pushTransform([0, 0, 0], [tiltX, 0, tiltZ]);
  b.addCylinder('jungle_bark', 0.095, 0.155, height, 8, 0, height * 0.5, 0);
  for (const cy of [height - 0.45, height - 1.15]) {
    b.addBox('jungle_bark', 1.85, 0.11, 0.11, 0, cy, 0);
    for (const ix of [-0.78, -0.32, 0.32, 0.78]) {
      b.addCylinder('city_stripe_white', 0.036, 0.044, 0.12, 6, ix, cy + 0.10, 0);
    }
  }
  b.popMatrix();
}

/**
 * Tall layered temperate conifer / pine / spruce tree for the misty overgrown Forest Apocalypse railway!
 */
export function addPineTree(b: MeshBatcher, pos: THREE.Vector3, height: number, seed: number): void {
  const rng = createRng(seed);
  const trunkH = height * 0.48;
  const leanX = (rng() - 0.5) * 0.05;
  const leanZ = (rng() - 0.5) * 0.05;
  const baseR = height * 0.026 + 0.06;

  b.pushTransform([pos.x, pos.y, pos.z], [leanX, rng() * Math.PI * 2, leanZ]);
  b.addCylinder('jungle_bark', baseR * 0.35, baseR, trunkH, 7, 0, trunkH * 0.5, 0);

  const tiers = 7 + Math.floor(rng() * 3);
  const mats: MaterialKey[] = ['train_pine_dark', 'train_pine_mid', 'jungle_leaf_dark'];
  for (let t = 0; t < tiers; t++) {
    const u = t / (tiers - 1);
    const ty = lerp(height * 0.26, height * 0.90, u);
    const r = lerp(height * 0.23, height * 0.055, u) * (0.88 + rng() * 0.22);
    const ch = lerp(height * 0.27, height * 0.18, u);
    const mat = mats[Math.min(2, Math.floor(u * 2.0 + rng() * 0.85))];
    b.pushTransform([(rng() - 0.5) * 0.10, ty, (rng() - 0.5) * 0.10], [0, t * 0.82 + rng() * 0.5, 0]);
    b.addCylinder(mat, 0.015, r, ch, 9, 0, 0, 0, false, true);
    b.popMatrix();
  }
  b.popMatrix();
}

/**
 * Fallen moss-blanketed timber log with sprouting ferns.
 */
export function addMossyLog(b: MeshBatcher, pos: THREE.Vector3, yaw: number, len: number, r: number, seed: number): void {
  b.pushTransform([pos.x, pos.y + r * 0.72, pos.z], [0, yaw, Math.PI * 0.5]);
  b.addCylinder('jungle_bark', r * 0.86, r, len, 8);
  b.popMatrix();
  for (let i = -1; i <= 1; i++) {
    const d = i * len * 0.28;
    const mx = pos.x + Math.cos(yaw) * d;
    const mz = pos.z - Math.sin(yaw) * d;
    b.pushTransform([mx, pos.y + r * 1.4, mz], [0, yaw + i, 0]);
    addOrganicLump(b, 'train_moss_bright', r * 1.3, r * 0.38, r * 0.85, seed + i * 17, 0.22, 7, 4);
    b.popMatrix();
    if (i === 0) addFernCluster(b, v3(mx, pos.y + r * 1.35, mz), 0.72, seed + 41);
  }
}

/**
 * Trackside tri-aspect railway signal mast with hooded red/amber/green lamps & service ladder.
 */
export function addSignalMast(b: MeshBatcher, height: number, aspect: 'red' | 'amber' | 'green' | 'off', pal: TrainPalette): void {
  b.addBox('city_concrete', 0.52, 0.24, 0.52, 0, 0.12, 0);
  b.addCylinder(pal.grime, 0.08, 0.10, height, 8, 0, height * 0.5, 0);
  // Vertical oblong target housing
  const hy = height - 0.55;
  b.addBox(pal.underframe, 0.48, 1.28, 0.30, 0, hy, 0.18);
  const cols: MaterialKey[] = [
    aspect === 'red' ? 'train_taillight' : 'train_glass',
    aspect === 'amber' ? 'train_headlight' : 'train_glass',
    aspect === 'green' ? 'train_metro_teal' : 'train_glass',
  ];
  for (let i = 0; i < 3; i++) {
    b.pushTransform([0, hy + 0.36 - i * 0.36, 0.34], [Math.PI * 0.5, 0, 0]);
    b.addCylinder(cols[i], 0.10, 0.10, 0.06, 10);
    b.popMatrix();
  }
}

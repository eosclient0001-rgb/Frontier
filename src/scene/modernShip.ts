import * as THREE from 'three';
import {
  addCurledSteelPetals,
  createBreakableDeckGap,
  evalDamageSDF,
  generateShipDamage,
  inRaceTunnelCore,
  type DamageZone,
} from './damage';
import { catenaryPoints, MeshBatcher, v3, type Vec3 } from './geom';
import { addBarnacleCluster, addStaghornCoral, addTableCoral, addTubeSponge } from './marineLife';
import { MaterialLibrary, type MaterialKey } from './materials';
import {
  addFireMonitorTower,
  addHvacUnit,
  addLifebuoy,
  addLifeRaftCluster,
  addNavLightBox,
  addSatcomRadome,
} from './modernDetails';
import {
  addAnchorChain,
  addAnchorWindlass,
  addBollard,
  addCoiledRope,
  addCorrugatedContainer,
  addCowlVent,
  addDeckWinch,
  addModernLifeboat,
  addOilDrum,
  addPorthole,
  addStocklessAnchor,
  getPropPalette,
} from './props';
import { clamp, createRng, lerp, noise2D, smoothstep } from './rng';
import { DEFAULT_DAMAGE, type DamageConfig, type EnvironmentVariant } from './types';

export interface ModernShipResult {
  group: THREE.Group;
  bowGroup?: THREE.Group;
  sternGroup?: THREE.Group;
  hawsePort: THREE.Vector3;
  hawseStarboard: THREE.Vector3;
}

interface ModernPalette {
  hullA: MaterialKey;
  hullB: MaterialKey;
  boot: MaterialKey;
  antifoul: MaterialKey;
  rustDeep: MaterialKey;
  rustMid: MaterialKey;
  rustOrange: MaterialKey;
  frameInner: MaterialKey;
  superA: MaterialKey;
  superB: MaterialKey;
  deckA: MaterialKey;
  deckB: MaterialKey;
  funnelMain: MaterialKey;
  funnelBand: MaterialKey;
  funnelCap: MaterialKey;
  iron: MaterialKey;
  ironRust: MaterialKey;
  cable: MaterialKey;
  bronze: MaterialKey;
  glass: MaterialKey;
  voidMat: MaterialKey;
  lifeboat: MaterialKey;
  fouling: MaterialKey;
}

function getModernPalette(variant: EnvironmentVariant): ModernPalette {
  if (variant === 'ocean') {
    return {
      hullA: 'steel_hull_teal',
      hullB: 'steel_hull_teal_dark',
      boot: 'steel_boottop_dark',
      antifoul: 'steel_antifoul_ocean',
      rustDeep: 'steel_rust_ocean',
      rustMid: 'steel_rust_deep',
      rustOrange: 'steel_rust_mid',
      frameInner: 'steel_frame_inner',
      superA: 'steel_super_ocean',
      superB: 'steel_super_grey',
      deckA: 'steel_deck_ocean',
      deckB: 'steel_deck_dark',
      funnelMain: 'funnel_ochre',
      funnelBand: 'steel_super_ocean',
      funnelCap: 'funnel_cap_black',
      iron: 'iron_cast',
      ironRust: 'steel_rust_ocean',
      cable: 'steel_cable',
      bronze: 'bronze_verdigris',
      glass: 'glass_dark',
      voidMat: 'interior_void',
      lifeboat: 'steel_rust_mid',
      fouling: 'algae_encrust',
    };
  }
  return {
    hullA: 'steel_hull_slate',
    hullB: 'steel_hull_slate_faded',
    boot: 'steel_boottop_dark',
    antifoul: 'steel_antifoul_red',
    rustDeep: 'steel_rust_deep',
    rustMid: 'steel_rust_mid',
    rustOrange: 'steel_rust_orange',
    frameInner: 'steel_frame_inner',
    superA: 'steel_super_cream',
    superB: 'steel_super_grey',
    deckA: 'steel_deck_green',
    deckB: 'steel_deck_dark',
    funnelMain: 'funnel_crimson',
    funnelBand: 'steel_super_cream',
    funnelCap: 'funnel_cap_black',
    iron: 'iron_cast',
    ironRust: 'iron_rusted',
    cable: 'steel_cable',
    bronze: 'bronze_propeller',
    glass: 'glass_dark',
    voidMat: 'interior_void',
    lifeboat: 'lifeboat_orange',
    fouling: 'steel_rust_orange',
  };
}

const LEN = 56.0;
const HALF_LEN = LEN * 0.5;
const MAX_HB = 5.45;
const BASE_DEPTH = 6.2;

export function modernHalfBeam(u: number): number {
  const uc = clamp(u, 0, 1);
  if (uc < 0.25) {
    // Graceful full cruiser stern rounding cleanly to 0 at u=0
    const t = uc / 0.25;
    return MAX_HB * Math.pow(Math.sin(t * Math.PI * 0.5), 0.56);
  }
  if (uc <= 0.67) {
    return MAX_HB;
  }
  // Fine ocean-going entrance to stem
  const t = (uc - 0.67) / 0.33;
  return MAX_HB * Math.pow(Math.max(0, 1 - Math.pow(t, 1.72)), 0.72);
}

export function modernSheerY(u: number): number {
  const uc = clamp(u, 0, 1);
  const fcastle = smoothstep(0.76, 0.825, uc) * 1.48;
  const bowSweep = Math.pow(smoothstep(0.60, 1.0, uc), 2.15) * 1.85;
  const sternSweep = Math.pow(smoothstep(0.30, 0.0, uc), 1.9) * 0.92;
  const poopStep = (1 - smoothstep(0.18, 0.24, uc)) * 0.35;
  return BASE_DEPTH + fcastle + bowSweep + sternSweep + poopStep;
}

export function evalModernHull(u: number, v: number, side: 1 | -1): Vec3 {
  const uc = clamp(u, 0, 1);
  const vc = clamp(v, 0, 1);
  let z = (uc - 0.5) * LEN;
  const hb = modernHalfBeam(uc);
  const sheer = modernSheerY(uc);

  // Raked bow stem (+Z overhang at sheer)
  const bowMask = smoothstep(0.68, 1.0, uc);
  const bowRake = bowMask * bowMask * Math.pow(vc, 1.25) * 3.2;

  // Cruiser stern counter overhang above v=0.46, clean open propeller aperture below
  const sternMask = smoothstep(0.24, 0.0, uc);
  const sternCounter = sternMask * smoothstep(0.38, 0.92, vc) * -1.95;
  const sternAperture = smoothstep(0.18, 0.0, uc) * (1 - smoothstep(0.02, 0.48, vc)) * 5.4;

  // Smooth rounded teardrop bulbous bow at forefoot (zero tip crease)
  const bulbU = smoothstep(0.85, 1.0, uc);
  const bulbV = Math.exp(-Math.pow((vc - 0.165) / 0.135, 2));
  const bulbZ = Math.pow(bulbU, 1.55) * bulbV * 2.75;
  const bulbArch = Math.sin(clamp((1 - uc) / 0.15, 0, 1) * Math.PI);
  const bulbX = Math.pow(bulbArch, 0.72) * smoothstep(0.85, 0.94, uc) * bulbV * 0.98 * smoothstep(0.0, 0.06, 1 - uc);

  z += bowRake + sternCounter + sternAperture + bulbZ;

  // Transverse cross-section: flat rise-of-floor -> rounded turn of bilge -> curved topsides + flare
  let sx: number;
  let sy: number;
  if (vc < 0.18) {
    const t = vc / 0.18;
    sx = t * 0.72;
    sy = t * 0.045; // gentle rise of floor
  } else if (vc < 0.40) {
    const t = (vc - 0.18) / 0.22;
    const a = t * Math.PI * 0.5;
    sx = 0.72 + Math.sin(a) * 0.28;
    sy = 0.045 + (1 - Math.cos(a)) * 0.22;
  } else {
    const t = (vc - 0.40) / 0.60;
    sx = 1.0 + Math.sin(t * Math.PI) * 0.018;
    sy = 0.265 + t * 0.735;
  }

  // Graceful bow flare above waterline + fine V-section below
  const bowFlare = bowMask * Math.pow(smoothstep(0.32, 1.0, vc), 1.65) * 0.42;
  const bowVPinch = bowMask * (1 - smoothstep(0.0, 0.52, vc)) * 0.58;
  sx = sx * (1 - bowVPinch + bowFlare);

  // Stern hydrodynamic skeg pinch below counter (revealing propeller cleanly!)
  const sternPinch = sternMask * (1 - smoothstep(0.12, 0.62, vc)) * 0.94;
  sx *= 1 - sternPinch;

  // Raise forefoot smoothly into the bulbous bow & stem
  const keelRiseBow = Math.pow(smoothstep(0.84, 1.0, uc), 2.4) * (1 - bulbV * 0.75) * 0.55;
  const keelRiseStern = Math.pow(smoothstep(0.20, 0.0, uc), 1.8) * (1 - smoothstep(0.0, 0.52, vc)) * 2.15;
  const y = sy * sheer + keelRiseBow * (1 - vc) * 3.0 + keelRiseStern * 1.4;
  const x = side * (hb * sx + bulbX);
  return { x, y, z };
}

type Breach = DamageZone;

function breachDistance(u: number, v: number, side: 1 | -1, breaches: Breach[]): number {
  return evalDamageSDF(u, v, side, breaches) + 1.0;
}

function splitBreakU(v: number, side: 1 | -1, baseBreak: number, seed: number): number {
  return (
    baseBreak +
    Math.sin(v * 11 + side * 1.3 + seed) * 0.022 +
    Math.cos(v * 23 - seed * 2.1) * 0.011 +
    noise2D(v * 14, side * 3.7, seed) * 0.016
  );
}

/**
 * Adds a sleek 4-blade skewed twisted bronze propeller on exposed shaft & stern tube.
 * Center at origin, shaft pointing along Z.
 */
function addPropeller(b: MeshBatcher, bronzeMat: MaterialKey, ironMat: MaterialKey, radius = 1.62): void {
  // Stern tube bossing & tapered propeller hub cone
  b.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  b.addCylinder(ironMat, 0.24, 0.26, 2.2, 12, 0, 0.95, 0);
  b.addLathe(bronzeMat, [
    [0.02, -0.58],
    [0.24, -0.34],
    [0.34, 0.0],
    [0.30, 0.34],
    [0.24, 0.42],
  ], 14, false, true);
  b.popMatrix();

  // 4 twisted hydrofoil curved blades
  const blades = 4;
  for (let k = 0; k < blades; k++) {
    const baseAng = (k / blades) * Math.PI * 2;
    b.pushTransform([0, 0, 0], [0, 0, baseAng]);
    const rings: Vec3[][] = [];
    const nr = 7;
    const ns = 8;
    for (let r = 0; r <= nr; r++) {
      const f = r / nr;
      const rad = lerp(0.24, radius, f);
      const chord = Math.sin(Math.pow(f, 0.65) * Math.PI * 0.92 + 0.14) * radius * 0.46;
      const thick = lerp(0.085, 0.018, Math.pow(f, 0.7));
      const pitch = lerp(0.72, 0.34, f); // hydrodynamic helical twist
      const skew = Math.pow(f, 1.8) * radius * 0.28; // graceful backward sweep
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const ring: Vec3[] = [];
      for (let s = 0; s < ns; s++) {
        const a = (s / ns) * Math.PI * 2;
        const lx = Math.cos(a) * chord * 0.5 - skew;
        const lz = -Math.sin(a) * thick * 0.5;
        // Rotate (lx, lz) by helical pitch angle
        const rx = lx * cp - lz * sp;
        const rz = lx * sp + lz * cp;
        ring.push({ x: rx, y: rad, z: rz });
      }
      rings.push(ring);
    }
    b.addLoftRings(bronzeMat, rings, true, true, false, true);
    b.popMatrix();
  }
}

/** Streamlined airfoil-section semi-balanced rudder (hinge along Y at origin). */
function addRudder(b: MeshBatcher, mat: MaterialKey, height = 3.1, chord = 1.65, thick = 0.32): void {
  const poly: Array<[number, number]> = [];
  const segs = 14;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    // NACA-style symmetric airfoil nose toward +Z, sharp trailing edge toward -Z
    const t = (1 - ca) * 0.5; // 0 at leading edge, 1 at trailing edge
    const halfT = thick * 0.5 * (1 - Math.pow(t, 1.35)) * Math.sin(Math.pow(1 - t, 0.65) * Math.PI);
    const z = lerp(chord * 0.32, -chord * 0.68, t);
    const x = Math.sign(sa) * Math.abs(halfT);
    poly.push([x, z]);
  }
  b.addExtrudedPoly(mat, poly, -height * 0.5, height * 0.5, true, true, true);
}

/** External inclined ship stairway between two deck heights with treads & handrails. */
function addCompanionStairs(
  b: MeshBatcher,
  steelMat: MaterialKey,
  railMat: MaterialKey,
  width: number,
  height: number,
  run: number
): void {
  const steps = Math.max(4, Math.round(height / 0.28));
  const p0 = v3(0, 0, 0);
  const p1 = v3(0, height, run);
  for (const sx of [-1, 1]) {
    const x = sx * width * 0.5;
    b.addCurvedBeam(steelMat, [v3(x, 0, 0), v3(x, height, run)], 0.045, 0.16);
    // Handrail posts & sloped top rail
    const r0 = v3(x, 0.92, 0);
    const r1 = v3(x, height + 0.92, run);
    b.addTube(railMat, [r0, r1], 0.024, 5);
    b.addTube(railMat, [v3(x, 0.48, 0), v3(x, height + 0.48, run)], 0.016, 5);
    for (let k = 0; k <= 2; k++) {
      const t = k / 2;
      b.addCylinder(railMat, 0.018, 0.018, 0.92, 5, x, lerp(p0.y, p1.y, t) + 0.46, lerp(p0.z, p1.z, t));
    }
  }
  for (let i = 1; i <= steps; i++) {
    const t = i / (steps + 1);
    b.addBox(steelMat, width - 0.04, 0.032, 0.24, 0, t * height, t * run);
  }
}

/** Sleek C-curved crescent lifeboat davit arm pair (facing outward along `side` = ±X). */
function addLifeboatDavits(
  b: MeshBatcher,
  steelMat: MaterialKey,
  cableMat: MaterialKey,
  side: 1 | -1,
  span = 4.6,
  withBoat = false,
  pal?: ModernPalette
): void {
  for (const sz of [-span * 0.5, span * 0.5]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const a = t * Math.PI * 0.72;
      const x = side * (0.15 + Math.sin(a * 0.75) * 0.35 + Math.pow(t, 2.2) * 1.45);
      const y = Math.pow(t, 0.78) * 3.15 - Math.pow(Math.max(0, t - 0.75) / 0.25, 2) * 0.22;
      pts.push(v3(x, y, sz));
    }
    b.addCurvedBeam(steelMat, pts, 0.14, (t) => lerp(0.28, 0.13, t));
    b.addBox(steelMat, 0.48, 0.16, 0.44, side * 0.18, 0.08, sz);
    // Dangling wire fall cable from davit tip
    const tip = pts[pts.length - 1];
    const dropLen = withBoat && sz > 0 ? 1.15 : 2.35;
    const end = v3(tip.x + side * 0.18, tip.y - dropLen, sz + (sz > 0 ? -0.15 : 0.25));
    b.addTube(cableMat, catenaryPoints(tip, end, 0.12, 6), 0.022, 5);
  }
  if (withBoat && pal) {
    // Hanging crookedly by one davit arm!
    b.pushTransform([side * 1.55, 1.35, -0.35], [0.24, side * 0.12, side * 0.28]);
    addModernLifeboat(b, pal.lifeboat, pal.superB, 'oak_dark', pal.rustMid, 5.4, 2.0, 0.92);
    b.popMatrix();
  }
}

/** Stanchion pipe railing along a polyline with optional damaged/sagging gaps. */
function addPipeRailing(
  b: MeshBatcher,
  mat: MaterialKey,
  pts: THREE.Vector3[],
  height = 0.96,
  seed = 1,
  damageProb = 0.14
): void {
  const rng = createRng(seed);
  if (pts.length < 2) return;
  for (let i = 0; i < pts.length; i++) {
    if (rng() < damageProb * 0.6) continue;
    const p = pts[i];
    const tilt = (rng() - 0.5) * 0.14;
    b.addTube(mat, [p, v3(p.x + tilt * 0.5, p.y + height, p.z + tilt * 0.3)], 0.02, 5, false, true);
  }
  for (const frac of [0.35, 0.68, 1.0]) {
    let run: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length; i++) {
      const broken = i > 0 && i < pts.length - 1 && rng() < damageProb;
      if (broken) {
        if (run.length >= 2) b.addTube(mat, run, frac === 1 ? 0.026 : 0.016, 5);
        run = [];
      } else {
        const sag = rng() < 0.2 ? -0.14 : 0;
        run.push(v3(pts[i].x, pts[i].y + height * frac + sag, pts[i].z));
      }
    }
    if (run.length >= 2) b.addTube(mat, run, frac === 1 ? 0.026 : 0.016, 5);
  }
}

/**
 * Builds the iconic curved-front 4-tier superstructure, bridge wings, raked teardrop funnel,
 * cowl vents, lifeboat davits, and bent radar mast inside local ship coordinates.
 */
function buildSuperstructure(b: MeshBatcher, pal: ModernPalette, variant: EnvironmentVariant): void {
  const zBase = -11.8; // center around u = 0.29 (classic 3/4 aft freighter)
  const deckY = modernSheerY(0.29) + 0.04;

  // --- Tier 1: Accommodation Deckhouse ---
  const t1Poly = MeshBatcher.roundedSuperstructurePoly(4.55, 4.35, zBase - 5.2, zBase + 4.8, 1.25, 0.95, 5);
  b.addExtrudedPoly(pal.superA, t1Poly, deckY, deckY + 2.65, true, true, true, pal.deckA, pal.deckB);
  // Subtle rust apron along base of tier 1
  const t1Trim = MeshBatcher.roundedSuperstructurePoly(4.62, 4.42, zBase - 5.26, zBase + 4.86, 1.27, 0.98, 5);
  b.addExtrudedPoly(pal.rustMid, t1Trim, deckY, deckY + 0.42, true, false, false);
  // Overhanging boat-deck cornice slab
  const t1Cap = MeshBatcher.roundedSuperstructurePoly(4.82, 4.65, zBase - 5.45, zBase + 5.15, 1.32, 1.02, 5);
  b.addExtrudedPoly(pal.deckA, t1Cap, deckY + 2.58, deckY + 2.82, true, true, true, pal.deckA, pal.superB);

  // Portholes along Tier 1 sides
  for (const side of [-1, 1] as const) {
    for (let k = 0; k < 5; k++) {
      const pz = lerp(zBase - 3.6, zBase + 3.2, k / 4);
      const px = side * lerp(4.52, 4.38, k / 4);
      b.pushTransform([px, deckY + 1.48, pz], [0, side * Math.PI * 0.5, 0]);
      addPorthole(b, pal.ironRust, k === 2 ? pal.voidMat : pal.glass, 0.25);
      b.popMatrix();
    }
    // Recessed watertight door aft-side
    b.addBox(pal.rustDeep, 0.14, 1.82, 0.88, side * 4.54, deckY + 1.02, zBase - 4.35);
    b.addBox(pal.superB, 0.08, 1.66, 0.72, side * 4.58, deckY + 1.02, zBase - 4.35);
  }
  // Curved bow-front portholes
  for (let k = -2; k <= 2; k++) {
    const x = k * 1.35;
    const u = x / 4.35;
    const z = zBase + 4.8 + (1 - u * u) * 1.25;
    const yaw = Math.atan2(2 * u * 1.25 / 4.35, 1);
    b.pushTransform([x, deckY + 1.52, z + 0.03], [0, -yaw, 0]);
    addPorthole(b, pal.ironRust, k === 0 ? pal.voidMat : pal.glass, 0.26);
    b.popMatrix();
  }

  // --- Tier 2: Boat Deckhouse ---
  const t2Y = deckY + 2.82;
  const t2Poly = MeshBatcher.roundedSuperstructurePoly(3.55, 3.65, zBase - 3.8, zBase + 3.85, 1.08, 0.85, 5);
  b.addExtrudedPoly(pal.superA, t2Poly, t2Y, t2Y + 2.48, true, true, true, pal.deckA, pal.superB);
  const t2Trim = MeshBatcher.roundedSuperstructurePoly(3.61, 3.71, zBase - 3.85, zBase + 3.90, 1.10, 0.87, 5);
  b.addExtrudedPoly(pal.rustDeep, t2Trim, t2Y, t2Y + 0.30, true, false, false);
  const t2Cap = MeshBatcher.roundedSuperstructurePoly(3.85, 3.95, zBase - 4.1, zBase + 4.2, 1.16, 0.92, 5);
  b.addExtrudedPoly(pal.deckA, t2Cap, t2Y + 2.42, t2Y + 2.66, true, true, true);

  // Side cabin windows + portholes on Tier 2
  for (const side of [-1, 1] as const) {
    for (let k = 0; k < 4; k++) {
      const pz = lerp(zBase - 2.3, zBase + 2.4, k / 3);
      b.pushTransform([side * 3.60, t2Y + 1.38, pz], [0, side * Math.PI * 0.5, 0]);
      addPorthole(b, pal.ironRust, k === 1 ? pal.voidMat : pal.glass, 0.23);
      b.popMatrix();
    }
    // Curved crescent lifeboat davits flanking Boat Deck
    b.pushTransform([side * 4.32, t2Y, zBase - 0.85]);
    addLifeboatDavits(b, pal.superB, pal.cable, side, 4.4, side === 1, pal);
    b.popMatrix();
  }

  // Forward companionway stairs linking Tier 1 -> Boat Deck & Boat Deck -> Bridge Deck
  for (const side of [-1, 1] as const) {
    b.pushTransform([side * 3.85, deckY, zBase + 5.1], [0, side * -0.15, 0]);
    addCompanionStairs(b, pal.rustDeep, pal.superB, 0.72, 2.82, -2.6);
    b.popMatrix();
  }
  b.pushTransform([-2.95, t2Y, zBase + 4.45]);
  addCompanionStairs(b, pal.rustDeep, pal.superB, 0.68, 2.66, -2.35);
  b.popMatrix();

  // --- Tier 3: Bridge Deck & Swept Open Bridge Wings ---
  const t3Y = t2Y + 2.66;
  const whPoly = MeshBatcher.roundedSuperstructurePoly(2.95, 3.15, zBase - 0.6, zBase + 3.45, 0.96, 0.68, 5);
  // Lower solid wheelhouse apron (below panoramic windows)
  b.addExtrudedPoly(pal.superA, whPoly, t3Y, t3Y + 1.18, true, true, true);
  // Dark recessed wheelhouse interior band
  const whInner = MeshBatcher.roundedSuperstructurePoly(2.74, 2.94, zBase - 0.45, zBase + 3.24, 0.90, 0.62, 5);
  b.addExtrudedPoly(pal.voidMat, whInner, t3Y + 1.15, t3Y + 2.28, true, false, false);
  // Panoramic angled window mullions & alternating intact dark glass / smashed open frames
  const winCount = 9;
  for (let i = 0; i <= winCount; i++) {
    const t = lerp(-1, 1, i / winCount);
    const x = t * 2.82;
    const z = zBase + 3.38 + (1 - t * t) * 0.96;
    // Raked mullion leaning slightly forward at top
    b.addCurvedBeam(pal.superA, [v3(x, t3Y + 1.14, z), v3(x, t3Y + 2.30, z + 0.24)], 0.14, 0.18);
    if (i < winCount) {
      const broken = i === 2 || i === 5 || (variant === 'ocean' && i === 6);
      if (!broken) {
        const tn = lerp(-1, 1, (i + 0.5) / winCount);
        const gx = tn * 2.82;
        const gz = zBase + 3.34 + (1 - tn * tn) * 0.95;
        const yaw = -Math.atan2(2 * tn * 0.96 / 2.82, 1);
        b.pushTransform([gx, t3Y + 1.72, gz + 0.10], [-0.19, yaw, 0]);
        b.addBox(pal.glass, 0.56, 1.06, 0.04);
        b.popMatrix();
      }
    }
  }
  // Aft wheelhouse wall & side wraparound window mullions
  b.addBox(pal.superA, 5.9, 1.18, 0.42, 0, t3Y + 1.72, zBase - 0.38);
  for (const side of [-1, 1] as const) {
    for (let k = 0; k <= 3; k++) {
      const sz = lerp(zBase - 0.1, zBase + 2.85, k / 3);
      b.addBox(pal.superA, 0.14, 1.16, 0.14, side * 3.02, t3Y + 1.72, sz);
      if (k < 3 && !(k === 1 && side === -1)) {
        b.addBox(pal.glass, 0.05, 1.04, 0.82, side * 2.98, t3Y + 1.72, sz + 0.49);
      }
    }
  }
  // Upper sloped flared visor brow overhanging wheelhouse windows
  const browPoly = MeshBatcher.roundedSuperstructurePoly(3.15, 3.45, zBase - 0.82, zBase + 3.92, 1.14, 0.78, 5);
  b.addExtrudedPoly(pal.superA, browPoly, t3Y + 2.24, t3Y + 2.64, true, true, true, pal.deckA, pal.superB);
  const browLip = MeshBatcher.roundedSuperstructurePoly(3.22, 3.55, zBase - 0.86, zBase + 4.18, 1.22, 0.82, 5);
  b.addExtrudedPoly(pal.superB, browLip, t3Y + 2.48, t3Y + 2.68, true, true, true, pal.deckA, pal.rustDeep);

  // Swept open bridge wings extending to ±5.35m with tapered brackets & curved dodgers
  for (const side of [-1, 1] as const) {
    const wingPoly = MeshBatcher.roundedSuperstructurePoly(1.05, 1.05, zBase + 0.8, zBase + 3.1, 0.35, 0.35, 3);
    void wingPoly;
    b.addBox(pal.deckA, 2.35, 0.22, 2.05, side * 4.22, t3Y + 0.02, zBase + 1.95);
    // Curved diagonal support knee under each bridge wing
    b.addCurvedBeam(pal.superB, [
      v3(side * 3.15, t3Y - 1.15, zBase + 1.95),
      v3(side * 4.15, t3Y - 0.35, zBase + 1.95),
      v3(side * 5.25, t3Y - 0.06, zBase + 1.95),
    ], 0.18, 0.26);
    // Forward wing dodger wall + side cab shield
    b.addBox(pal.superA, 2.35, 1.08, 0.14, side * 4.22, t3Y + 0.62, zBase + 2.92);
    b.addBox(pal.superA, 0.14, 1.08, 2.05, side * 5.34, t3Y + 0.62, zBase + 1.95);
    b.addBox(pal.rustMid, 2.38, 0.12, 0.18, side * 4.22, t3Y + 1.18, zBase + 2.92);
    // Navigation wing pelorus / light pedestal
    b.addCylinder(pal.ironRust, 0.14, 0.18, 1.12, 8, side * 4.95, t3Y + 0.68, zBase + 2.35);
    b.addBox(side === 1 ? 'funnel_crimson' : 'steel_deck_green', 0.24, 0.28, 0.32, side * 5.44, t3Y + 1.05, zBase + 2.65);
  }

  // --- Iconic Raked Teardrop Funnel (Smokestack) ---
  const funZ = zBase - 1.95;
  const funBaseY = t3Y - 0.10;
  const funH = 5.35;
  const funRings = 11;
  const funSegs = 20;
  const rake = -0.27; // dramatic aftward rake
  const buildTeardropRing = (t: number, scale = 1.0): Vec3[] => {
    const rx = lerp(1.18, 0.88, t) * scale;
    const rz = lerp(2.15, 1.62, t) * scale;
    const cy = funBaseY + t * funH;
    const cz = funZ + t * funH * rake;
    const ring: Vec3[] = [];
    for (let s = 0; s < funSegs; s++) {
      const a = (s / funSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Teardrop pinch slightly toward aft (-Z)
      const zLocal = -sa * rz;
      const aftPinch = zLocal < 0 ? 1 - Math.abs(sa) * 0.22 : 1;
      const slantY = t > 0.78 ? -sa * 0.28 * ((t - 0.78) / 0.22) : 0;
      ring.push({ x: ca * rx * aftPinch, y: cy + slantY, z: cz + zLocal });
    }
    return ring;
  };
  // Lower main funnel casing (0..0.54)
  const rLow: Vec3[][] = [];
  for (let i = 0; i <= 5; i++) rLow.push(buildTeardropRing((i / 5) * 0.54));
  b.addLoftRings(pal.funnelMain, rLow, true, true, false, false);
  // Crisp livery stripe band (0.54..0.72)
  const rBand: Vec3[][] = [];
  for (let i = 0; i <= 2; i++) rBand.push(buildTeardropRing(lerp(0.54, 0.72, i / 2), 1.008));
  b.addLoftRings(pal.funnelBand, rBand, true, true, false, false);
  // Upper slanted matte-black cowl cap (0.72..1.0)
  const rCap: Vec3[][] = [];
  for (let i = 0; i <= 3; i++) rCap.push(buildTeardropRing(lerp(0.72, 1.0, i / 3), 1.012));
  b.addLoftRings(pal.funnelCap, rCap, true, true, false, true, undefined, pal.voidMat);
  // 3 protruding tapered exhaust uptakes inside funnel top
  const topY = funBaseY + funH;
  const topZ = funZ + funH * rake;
  b.addCylinder(pal.ironRust, 0.30, 0.36, 1.05, 12, 0, topY + 0.32, topZ + 0.42, true, false, pal.voidMat);
  b.addCylinder(pal.ironRust, 0.19, 0.22, 0.82, 10, -0.32, topY + 0.18, topZ - 0.45, true, false, pal.voidMat);
  b.pushTransform([0.34, topY + 0.14, topZ - 0.48], [0, 0, 0.22]); // bent uptake!
  b.addCylinder(pal.ironRust, 0.17, 0.20, 0.78, 10, 0, 0, 0, true, false, pal.voidMat);
  b.popMatrix();
  // Funnel exterior vertical ladder & guy stays
  const ladBot = v3(1.18, funBaseY + 0.1, funZ);
  const ladTop = v3(0.90, topY - 0.25, topZ);
  b.addTube(pal.ironRust, [ladBot, ladTop], 0.025, 5);
  b.addTube(pal.ironRust, [v3(1.15, funBaseY + 0.1, funZ + 0.32), v3(0.87, topY - 0.25, topZ + 0.32)], 0.025, 5);
  for (let r = 1; r <= 12; r++) {
    const f = r / 13;
    b.addTube(pal.ironRust, [
      new THREE.Vector3().lerpVectors(ladBot, ladTop, f),
      new THREE.Vector3(lerp(1.15, 0.87, f), lerp(funBaseY + 0.1, topY - 0.25, f), lerp(funZ + 0.32, topZ + 0.32, f)),
    ], 0.015, 4);
  }
  for (const sx of [-1, 1]) {
    b.addTube(pal.cable, catenaryPoints(
      v3(sx * 0.92, topY - 0.65, topZ + 0.2),
      v3(sx * 3.45, t3Y + 0.15, zBase - 3.35),
      0.18, 8
    ), 0.018, 4);
  }
  // Rusted-through breach/scar patch on funnel flank
  b.pushTransform([-0.98, funBaseY + 2.8, funZ - 0.3], [0, -0.3, 0.18]);
  b.addBox(pal.rustDeep, 0.14, 1.35, 1.12);
  b.popMatrix();

  // --- Curved Gooseneck Cowl Ventilators around funnel & poop ---
  const ventSpots: Array<[number, number, number, number, number]> = [
    [-2.35, t3Y, zBase - 2.65, 2.05, 0.35],
    [2.35, t3Y, zBase - 2.65, 1.95, -0.55],
    [-2.65, t3Y, zBase - 1.15, 1.72, 0.12],
    [2.65, t3Y, zBase - 1.15, 1.72, 0.22],
    [-2.15, t2Y, zBase - 4.45, 2.15, -2.6],
    [2.15, t2Y, zBase - 4.45, 1.85, 2.9],
  ];
  for (const [vx, vy, vz, vh, vyaw] of ventSpots) {
    b.pushTransform([vx, vy, vz], [0, vyaw, 0]);
    addCowlVent(b, pal.superA, pal.voidMat, pal.rustMid, vh, 0.20);
    b.popMatrix();
  }

  // --- Monkey Island & Bent Tapered Tripod Radar Mast ---
  const miY = t3Y + 2.68;
  const railPts: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const t = lerp(-1, 1, i / 7);
    railPts.push(v3(t * 2.95, miY, zBase + 3.55 + (1 - t * t) * 0.98));
  }
  addPipeRailing(b, pal.superB, railPts, 0.88, 301, 0.22);

  // Bent tapered tripod mast
  const mastZ = zBase + 1.65;
  const mastBend = variant === 'ocean' ? -0.34 : 0.24;
  b.pushTransform([0, miY, mastZ], [-0.14, 0, mastBend * 0.5]);
  const mainMastPts = [
    v3(0, 0, 0),
    v3(0, 2.8, -0.25),
    v3(mastBend * 1.4, 5.2, -0.55),
    v3(mastBend * 3.1, 7.6, -0.78),
  ];
  b.addTube(pal.superB, mainMastPts, (t) => lerp(0.19, 0.045, t), 9);
  // Tripod side legs
  for (const sx of [-1, 1]) {
    b.addTube(pal.superB, [v3(sx * 1.15, 0, -0.55), v3(0, 2.85, -0.25)], (t) => lerp(0.11, 0.075, t), 7);
  }
  // Curved crosstree yardarms
  const yardY = 3.9;
  b.addTube(pal.superB, [v3(-2.45 + mastBend, yardY - 0.12, -0.35), v3(mastBend * 0.8, yardY + 0.05, -0.40), v3(2.45 + mastBend, yardY - 0.22, -0.35)], 0.048, 6);
  // Radar scanner platform & twisted slotted waveguide radar bar
  const radP = v3(mastBend * 0.6, 3.05, 0.28);
  b.addCylinder(pal.ironRust, 0.42, 0.36, 0.26, 10, radP.x, radP.y, radP.z);
  b.pushTransform([radP.x, radP.y + 0.32, radP.z], [0.18, 0.62, -0.22]);
  b.addBox(pal.superA, 2.15, 0.14, 0.22);
  b.popMatrix();
  // Direction finder crossed loop
  b.pushTransform([mastBend * 2.1, 6.2, -0.66], [0, 0.4, 0]);
  b.addTorus(pal.ironRust, 0.34, 0.025, 12, 5);
  b.popMatrix();
  b.popMatrix();

  // --- Bridge & Boat Deck Railings ---
  for (const side of [-1, 1] as const) {
    const r1: THREE.Vector3[] = [];
    for (let k = 0; k <= 6; k++) r1.push(v3(side * 4.55, t2Y, lerp(zBase - 5.2, zBase + 4.8, k / 6)));
    addPipeRailing(b, pal.superB, r1, 0.92, 400 + side * 11, 0.20);
  }
}

/** Twin A-frame goalpost derrick kingpost with cross-bridge, winches, and 2 angled cargo booms. */
function addDerrickKingpost(
  b: MeshBatcher,
  pal: ModernPalette,
  u: number,
  boomConfigs: Array<{ side: 1 | -1; yaw: number; pitch: number; len: number; snapped?: boolean }>
): void {
  const z = (u - 0.5) * LEN;
  const y0 = modernSheerY(u);
  const h = 11.4;
  // Raised winch house table
  b.addBox(pal.deckB, 4.6, 1.35, 3.1, 0, y0 + 0.67, z);
  b.addBox(pal.rustMid, 4.72, 0.16, 3.22, 0, y0 + 1.36, z);
  const topY = y0 + 1.44;
  // Twin tapered goalpost masts with rusted base collars
  for (const sx of [-1, 1] as const) {
    const x = sx * 1.65;
    b.addCylinder(pal.rustDeep, 0.39, 0.44, 1.45, 10, x, topY + 0.72, z);
    b.addCylinder(pal.superB, 0.23, 0.34, h - 1.2, 10, x, topY + 1.2 + (h - 1.2) * 0.5, z);
    b.addCylinder(pal.rustMid, 0.29, 0.30, 0.32, 10, x, topY + h * 0.48, z);
    // Winch seated on table
    b.pushTransform([x * 0.72, topY, z + sx * 0.55], [0, sx > 0 ? 0 : Math.PI, 0]);
    addDeckWinch(b, pal.rustDeep, pal.ironRust, pal.cable, 0.76);
    b.popMatrix();
  }
  // Curved horizontal crosstree bridge beam
  b.addCurvedBeam(pal.superB, [
    v3(-2.45, topY + h - 0.65, z),
    v3(0, topY + h - 0.35, z),
    v3(2.45, topY + h - 0.65, z),
  ], 0.38, 0.44);
  // Central tapered topmast stub
  b.addCylinder(pal.superB, 0.08, 0.15, 3.2, 8, 0, topY + h + 1.15, z);

  // Angled tapered tubular cargo derrick booms + sagging topping-lift wire cables
  for (const cfg of boomConfigs) {
    const base = v3(cfg.side * 1.55, topY + 0.55, z + 0.42);
    const mastHead = v3(cfg.side * 1.65, topY + h - 0.45, z);
    const dir = new THREE.Vector3(
      Math.sin(cfg.yaw) * Math.cos(cfg.pitch),
      Math.sin(cfg.pitch),
      Math.cos(cfg.yaw) * Math.cos(cfg.pitch)
    );
    const tip = base.clone().addScaledVector(dir, cfg.len);
    if (cfg.snapped) {
      const mid = base.clone().addScaledVector(dir, cfg.len * 0.52);
      const dropTip = mid.clone().add(v3(cfg.side * 2.4, -cfg.len * 0.42, dir.z * cfg.len * 0.25));
      b.addTube(pal.superB, [base, mid], (t) => lerp(0.18, 0.15, t), 9);
      b.addTube(pal.rustMid, [mid, dropTip], (t) => lerp(0.15, 0.09, t), 9);
      b.addTube(pal.cable, catenaryPoints(mastHead, mid, 0.85, 8), 0.022, 5);
      b.addTube(pal.cable, catenaryPoints(mastHead, dropTip, 1.45, 10), 0.018, 4);
    } else {
      b.addTube(pal.superB, [base, tip], (t) => lerp(0.19, 0.10, t), 9);
      b.addTube(pal.cable, catenaryPoints(mastHead, tip, 0.42, 8), 0.022, 5);
      // Hanging cargo runner cable + pulley hook block
      const hookP = v3(tip.x, Math.max(y0 + 0.8, tip.y - 4.8), tip.z);
      b.addTube(pal.cable, catenaryPoints(tip, hookP, 0.22, 6), 0.018, 4);
      b.addCylinder(pal.ironRust, 0.18, 0.18, 0.14, 8, hookP.x, hookP.y, hookP.z);
    }
  }
}

/** Raised cargo hold coaming with external stiffeners & partially collapsed buckled hatch covers. */
function addCargoHold(
  b: MeshBatcher,
  pal: ModernPalette,
  u0: number,
  u1: number,
  halfW: number,
  collapsed: boolean,
  variant: EnvironmentVariant
): void {
  const z0 = (u0 - 0.5) * LEN;
  const z1 = (u1 - 0.5) * LEN;
  const zc = (z0 + z1) * 0.5;
  const hLen = z1 - z0;
  const y0 = modernSheerY((u0 + u1) * 0.5) - 0.06;
  const coamH = 1.18;
  const wallT = 0.24;

  // 4 coaming walls + dark cavernous hold liner drop
  b.addBox(pal.rustMid, wallT, coamH, hLen, halfW, y0 + coamH * 0.5, zc);
  b.addBox(pal.rustMid, wallT, coamH, hLen, -halfW, y0 + coamH * 0.5, zc);
  b.addBox(pal.rustMid, halfW * 2 + wallT, coamH, wallT, 0, y0 + coamH * 0.5, z0);
  b.addBox(pal.rustMid, halfW * 2 + wallT, coamH, wallT, 0, y0 + coamH * 0.5, z1);
  // Top beveled coaming rim
  b.addBox(pal.rustDeep, wallT + 0.18, 0.14, hLen + 0.18, halfW, y0 + coamH + 0.05, zc);
  b.addBox(pal.rustDeep, wallT + 0.18, 0.14, hLen + 0.18, -halfW, y0 + coamH + 0.05, zc);
  // External triangular vertical stiffener brackets along coaming
  const stiffs = 5;
  for (let i = 0; i < stiffs; i++) {
    const sz = lerp(z0 + 0.55, z1 - 0.55, i / (stiffs - 1));
    for (const side of [-1, 1] as const) {
      b.addBox(pal.rustDeep, 0.34, coamH * 0.86, 0.09, side * (halfW + 0.20), y0 + coamH * 0.43, sz);
    }
  }
  // Dark interior hold floor / inner walls
  b.addBox(pal.voidMat, halfW * 1.92, 0.25, hLen * 0.94, 0, 1.35, zc);

  // Folding corrugated MacGregor hatch cover panels (some intact, some collapsed crookedly!)
  const panels = 4;
  const pLen = hLen / panels;
  for (let i = 0; i < panels; i++) {
    const pz = z0 + (i + 0.5) * pLen;
    if (collapsed && (i === 1 || i === 2)) {
      if (i === 1) {
        // Buckled & crashed halfway down into the hold!
        b.pushTransform([0.38, y0 - 0.55, pz + 0.22], [0.42, 0.14, -0.58]);
        b.addBox(pal.rustOrange, halfW * 1.88, 0.18, pLen * 0.92);
        b.popMatrix();
      }
      continue;
    }
    const tilt = i === 0 ? 0.04 : -0.09;
    b.pushTransform([0, y0 + coamH + 0.06, pz], [tilt, 0, i === 3 ? 0.08 : 0]);
    b.addBox(i % 2 === 0 ? pal.hullB : pal.rustMid, halfW * 1.94, 0.18, pLen * 0.92);
    // Corrugation ribs across hatch cover
    for (let r = -2; r <= 2; r++) {
      b.addBox(pal.rustDeep, halfW * 1.88, 0.06, 0.12, 0, 0.11, r * pLen * 0.16);
    }
    b.popMatrix();
  }

  // Spilled cargo oil drums inside the hold for realism when looking in
  const drumMat: MaterialKey = variant === 'ocean' ? 'steel_rust_ocean' : 'container_teal';
  b.pushTransform([-1.1, 1.55, zc - 0.6], [0.2, 0.8, 1.4]);
  addOilDrum(b, drumMat, pal.rustDeep);
  b.popMatrix();
  b.pushTransform([0.9, 1.55, zc + 0.9], [0, 0.3, 0.15]);
  addOilDrum(b, 'container_ochre', pal.rustDeep);
  b.popMatrix();
}

/**
 * Builds one contiguous longitudinal hull section [uMin, uMax] with thick double-sided
 * plating, jagged breach cutouts, staggered weathered plate materials, internal curved
 * steel web frames, longitudinal stringers, bulkheads, bulwarks, rubbing strakes & decks.
 */
function buildHullSection(
  b: MeshBatcher,
  pal: ModernPalette,
  uMin: number,
  uMax: number,
  breaches: Breach[],
  variant: EnvironmentVariant,
  jaggedStart?: { base: number; seed: number },
  jaggedEnd?: { base: number; seed: number },
  hasPropulsion = false,
  hasBowGear = false,
  holds: Array<{ u0: number; u1: number; hw: number; collapsed: boolean }> = []
): void {
  const nu = Math.max(18, Math.round((uMax - uMin) * 124));
  const nv = 28;
  const rng = createRng(variant === 'ocean' ? 7711 : 3311);

  for (const side of [-1, 1] as const) {
    const pts: Vec3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const u = lerp(uMin, uMax, i / nu);
      const row: Vec3[] = [];
      for (let j = 0; j <= nv; j++) {
        const v = j / nv;
        const p = evalModernHull(u, v, side);
        // Subtle hull plating oil-canning / impact denting near breaches
        const bd = breachDistance(u, v, side, breaches);
        if (bd < 1.38) {
          const dent = Math.pow(clamp(1 - (bd - 0.85) / 0.53, 0, 1), 2) * 0.28;
          const n = noise2D(u * 38, v * 28, 412);
          p.x -= side * dent * (0.4 + n * 0.9);
        }
        row.push(p);
      }
      pts.push(row);
    }

    const cellActive = (i: number, j: number): boolean => {
      const u = lerp(uMin, uMax, (i + 0.5) / nu);
      const v = (j + 0.5) / nv;
      if (jaggedStart && u < splitBreakU(v, side, jaggedStart.base, jaggedStart.seed)) return false;
      if (jaggedEnd && u > splitBreakU(v, side, jaggedEnd.base, jaggedEnd.seed)) return false;
      if (breachDistance(u, v, side, breaches) < 1.0) return false;
      return true;
    };

    // Continuous signed distance for boundary-vertex snapping -> zero voxel stair-stepping!
    const smoothMask = (i: number, j: number): number => {
      const u = lerp(uMin, uMax, i / nu);
      const v = j / nv;
      let d = breachDistance(u, v, side, breaches) - 1.0;
      if (jaggedStart) d = Math.min(d, (u - splitBreakU(v, side, jaggedStart.base, jaggedStart.seed)) * 18);
      if (jaggedEnd) d = Math.min(d, (splitBreakU(v, side, jaggedEnd.base, jaggedEnd.seed) - u) * 18);
      return d;
    };

    const outerMat = (i: number, j: number): MaterialKey => {
      const u = lerp(uMin, uMax, (i + 0.5) / nu);
      const v = (j + 0.5) / nv;
      // Concentrated corroded rust rim right around torn breach edges & split fracture
      const bd = breachDistance(u, v, side, breaches);
      if (bd < 1.16) return pal.rustOrange;
      if (bd < 1.28) return pal.rustMid;
      if (jaggedStart && u - splitBreakU(v, side, jaggedStart.base, jaggedStart.seed) < 0.018) return pal.rustMid;
      if (jaggedEnd && splitBreakU(v, side, jaggedEnd.base, jaggedEnd.seed) - u < 0.018) return pal.rustMid;

      // Stately weathered ship livery: crisp horizontal hull bands + selective rusted plates & streaks
      const strake = Math.floor(v * 7);
      const plate = Math.floor(u * 14 + (strake % 2) * 0.5);
      const pn = noise2D(plate * 1.9 + side * 7, strake * 3.1, variant === 'ocean' ? 811 : 211);
      // Rust streaks run vertically down from hawsepipes (u ~ 0.91) and bulwark scuppers
      const hawseStreak = Math.exp(-Math.pow((u - 0.915) / 0.018, 2)) * smoothstep(0.35, 0.85, v);
      const waterRust = Math.exp(-Math.pow((v - 0.44) / 0.055, 2)) * (0.45 + 0.55 * noise2D(u * 10, side * 4, 307));

      if (v < 0.37) {
        if (pn > 0.56 || waterRust > 0.65) return pal.rustDeep;
        return pal.antifoul;
      }
      if (v < 0.44) {
        return waterRust > 0.58 ? pal.rustDeep : pal.boot;
      }
      // Subtle crisp sheer accent pinstripe along upper gunwale
      if (v > 0.88 && v < 0.93 && pn < 0.38) {
        return pal.superB;
      }
      if (hawseStreak > 0.42) return pal.rustMid;
      if (waterRust > 0.52) return pal.rustMid;
      // Ocean algae bio-fouling bands along select plates near waterline
      if (variant === 'ocean' && v < 0.68 && pn > 0.28) return pal.fouling;
      // Selective horizontal-strake rust patches (keeps ~65% stately slate/teal hull identity!)
      if (pn > 0.50) return pal.rustMid;
      if (pn > 0.34) return pal.rustDeep;
      return (plate + strake) % 4 === 0 ? pal.hullB : pal.hullA;
    };

    b.addThickShellGrid(
      pts,
      0.24,
      cellActive,
      outerMat,
      pal.frameInner,
      pal.rustOrange,
      side === 1,
      { u0: true, u1: true, v0: false, v1: true },
      smoothMask
    );

    // --- Curved Sweeping Bulwark above sheer (with rusted-away damaged gaps!) ---
    const bulH = 1.06;
    const bNu = Math.max(12, Math.round((uMax - uMin) * 60));
    const bPts: Vec3[][] = [];
    for (let i = 0; i <= bNu; i++) {
      const u = lerp(uMin, uMax, i / bNu);
      const base = evalModernHull(u, 1.0, side);
      const below = evalModernHull(u, 0.90, side);
      const dx = base.x - below.x;
      const dy = Math.max(0.1, base.y - below.y);
      const flareX = clamp(dx / dy, -0.45, 0.45);
      const hLocal = u > 0.78 || u < 0.16 ? bulH * 1.12 : bulH;
      bPts.push([
        base,
        { x: base.x + flareX * hLocal * 0.5, y: base.y + hLocal * 0.5, z: base.z },
        { x: base.x + flareX * hLocal, y: base.y + hLocal, z: base.z },
      ]);
    }
    b.addThickShellGrid(
      bPts,
      0.13,
      (i) => {
        const u = lerp(uMin, uMax, (i + 0.5) / bNu);
        if (jaggedStart && u < splitBreakU(1.0, side, jaggedStart.base, jaggedStart.seed)) return false;
        if (jaggedEnd && u > splitBreakU(1.0, side, jaggedEnd.base, jaggedEnd.seed)) return false;
        if (breachDistance(u, 0.96, side, breaches) < 1.12) return false;
        // Occasional ragged corroded bulwark gaps along waist
        if (u > 0.42 && u < 0.76 && noise2D(u * 22, side * 7, 512) > 0.46) return false;
        return true;
      },
      (i, j) => (j === 1 ? pal.rustMid : ((i % 5 === 0) ? pal.rustDeep : pal.hullA)),
      pal.rustDeep,
      pal.rustOrange,
      side === 1,
      { u0: true, u1: true, v0: false, v1: true }
    );

    // Curved rubbing strakes / belting along topsides + bilge keel
    for (const rv of [0.58, 0.92]) {
      let run: THREE.Vector3[] = [];
      for (let i = 0; i <= 44; i++) {
        const u = lerp(uMin, uMax, i / 44);
        const ok =
          (!jaggedStart || u > splitBreakU(rv, side, jaggedStart.base, jaggedStart.seed) + 0.01) &&
          (!jaggedEnd || u < splitBreakU(rv, side, jaggedEnd.base, jaggedEnd.seed) - 0.01) &&
          breachDistance(u, rv, side, breaches) > 1.06;
        if (ok) {
          const p = evalModernHull(u, rv, side);
          run.push(v3(p.x + side * 0.07, p.y, p.z));
        } else {
          if (run.length >= 2) b.addCurvedBeam(pal.rustDeep, run, 0.14, 0.14);
          run = [];
        }
      }
      if (run.length >= 2) b.addCurvedBeam(pal.rustDeep, run, 0.14, 0.14);
    }

    // --- Internal Curved Steel Transverse Web Frames (exposed in breaches & split!) ---
    const frameStep = 1.45 / LEN;
    for (let u = Math.max(0.06, uMin + 0.01); u <= Math.min(0.95, uMax - 0.01); u += frameStep) {
      const fPts: THREE.Vector3[] = [];
      const inGap =
        (jaggedStart && u < jaggedStart.base - 0.01) ||
        (jaggedEnd && u > jaggedEnd.base + 0.01) ||
        inRaceTunnelCore(u, breaches, 0.84);
      if (inGap) continue;
      const inBreach = breachDistance(u, 0.62, side, breaches) < 0.95;
      const maxV = inBreach && rng() > 0.52 ? lerp(0.55, 0.88, rng()) : 0.99;
      for (let k = 0; k <= 12; k++) {
        const v = (k / 12) * maxV;
        const p = evalModernHull(u, v, side);
        const bend = inBreach && k > 6 ? (rng() - 0.5) * 0.22 * ((k - 6) / 6) : 0;
        fPts.push(v3(p.x - side * 0.22 + bend, p.y + (v < 0.2 ? 0.18 : 0), p.z + bend * 0.7));
      }
      b.addCurvedBeam(pal.frameInner, fPts, 0.12, 0.34, undefined, false, true, pal.rustOrange, false, maxV < 0.99);
    }

    // Longitudinal internal side stringers (skipping cleanly across the drive-through tunnel!)
    for (const sv of [0.38, 0.62, 0.82]) {
      let sPts: THREE.Vector3[] = [];
      const u0 = Math.max(0.08, uMin + 0.015);
      const u1 = Math.min(0.93, uMax - 0.015);
      for (let i = 0; i <= 24; i++) {
        const u = lerp(u0, u1, i / 24);
        if (inRaceTunnelCore(u, breaches, 0.84)) {
          if (sPts.length >= 2) b.addCurvedBeam(pal.rustDeep, sPts, 0.14, 0.24);
          sPts = [];
          continue;
        }
        const p = evalModernHull(u, sv, side);
        sPts.push(v3(p.x - side * 0.28, p.y, p.z));
      }
      if (sPts.length >= 2) b.addCurvedBeam(pal.rustDeep, sPts, 0.14, 0.24);
    }

    // Internal bulwark triangular brackets
    for (let u = Math.max(0.08, uMin + 0.02); u <= Math.min(0.94, uMax - 0.02); u += 2.2 / LEN) {
      if (jaggedStart && u < splitBreakU(1.0, side, jaggedStart.base, jaggedStart.seed)) continue;
      if (jaggedEnd && u > splitBreakU(1.0, side, jaggedEnd.base, jaggedEnd.seed)) continue;
      const p = evalModernHull(u, 1.0, side);
      b.addBox(pal.rustDeep, 0.28, 0.82, 0.09, p.x - side * 0.22, p.y + 0.42, p.z);
    }

    // True 3D curled/peeled torn steel petals around breach rims & tunnel portals
    if (side === 1) {
      const localZones = breaches.filter((br) => br.u >= uMin + 0.02 && br.u <= uMax - 0.02);
      if (localZones.length > 0) {
        addCurledSteelPetals(b, evalModernHull, localZones, pal.hullA, pal.frameInner, pal.rustOrange, 0.62);
      }
    }

    // Bilge keel midships
    const bk0 = Math.max(uMin, 0.30);
    const bk1 = Math.min(uMax, 0.68);
    if (bk1 - bk0 > 0.04) {
      const bkPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const p = evalModernHull(lerp(bk0, bk1, i / 16), 0.28, side);
        bkPts.push(v3(p.x + side * 0.16, p.y - 0.12, p.z));
      }
      b.addCurvedBeam(pal.rustDeep, bkPts, 0.10, 0.42);
    }

    // Hull-side circular portholes aft near crew quarters
    for (const pu of [0.10, 0.14, 0.18, 0.22, 0.26, 0.30]) {
      if (pu < uMin + 0.01 || pu > uMax - 0.01) continue;
      const p = evalModernHull(pu, 0.84, side);
      b.pushTransform([p.x + side * 0.05, p.y, p.z], [0, side * Math.PI * 0.5, 0]);
      addPorthole(b, pal.ironRust, pal.glass, 0.22);
      b.popMatrix();
    }
  }

  // --- Curved Steel Weather Deck (with clean hold & split cutouts) ---
  const dNu = Math.max(12, Math.round((uMax - uMin) * 76));
  const dNx = 12;
  const dPts: Vec3[][] = [];
  for (let i = 0; i <= dNu; i++) {
    const u = lerp(uMin, uMax, i / dNu);
    const yBase = modernSheerY(u) - 0.04;
    const pP = evalModernHull(u, 1.0, 1);
    const pS = evalModernHull(u, 1.0, -1);
    const row: Vec3[] = [];
    for (let j = 0; j <= dNx; j++) {
      const f = lerp(-1, 1, j / dNx);
      const x = f < 0 ? pS.x * -f * 0.985 : pP.x * f * 0.985;
      const camber = (1 - f * f) * 0.18; // authentic curved naval deck camber for drainage
      row.push({ x, y: yBase + camber, z: pP.z });
    }
    dPts.push(row);
  }
  // Check winding for deck grid: i increases +Z, j increases +X. (0,0,1) x (1,0,0) = (0,+1,0) -> flipWinding = false!
  b.addThickShellGrid(
    dPts,
    0.16,
    (i, j) => {
      const u = lerp(uMin, uMax, (i + 0.5) / dNu);
      const f = lerp(-1, 1, (j + 0.5) / dNx);
      const side: 1 | -1 = f >= 0 ? 1 : -1;
      if (jaggedStart && u < splitBreakU(0.95, side, jaggedStart.base, jaggedStart.seed)) return false;
      if (jaggedEnd && u > splitBreakU(0.95, side, jaggedEnd.base, jaggedEnd.seed)) return false;
      const x = Math.abs(f) * modernHalfBeam(u);
      for (const h of holds) {
        if (u > h.u0 && u < h.u1 && x < h.hw * 0.96) return false;
      }
      return true;
    },
    (i, j) => {
      const u = lerp(uMin, uMax, (i + 0.5) / dNu);
      const n = noise2D(i * 0.6, j * 0.9, 144);
      if (n > 0.36) return pal.rustMid;
      if (n < -0.32) return pal.rustDeep;
      return u > 0.78 ? pal.deckB : pal.deckA;
    },
    pal.frameInner,
    pal.rustOrange,
    false,
    { u0: true, u1: true, v0: true, v1: true }
  );

  // Double-bottom inner tank-top floor
  const fU0 = Math.max(0.14, uMin + 0.01);
  const fU1 = Math.min(0.88, uMax - 0.01);
  if (fU1 > fU0) {
    const fz = ((fU0 + fU1) * 0.5 - 0.5) * LEN;
    const fl = (fU1 - fU0) * LEN;
    b.addBox(pal.frameInner, 6.8, 0.22, fl, 0, 1.05, fz);
  }

  // Ribbed transverse watertight bulkheads + jagged hanging girders at split ends
  for (const bu of [0.16, 0.40, 0.62, 0.80]) {
    if (bu < uMin + 0.02 || bu > uMax - 0.02) continue;
    const poly: Array<[number, number]> = [];
    for (let k = 0; k <= 10; k++) {
      const p = evalModernHull(bu, k / 10, 1);
      poly.push([p.x * 0.94, p.y - 0.08]);
    }
    for (let k = 10; k >= 0; k--) {
      const p = evalModernHull(bu, k / 10, -1);
      poly.push([p.x * 0.94, p.y - 0.08]);
    }
    b.pushTransform([0, 0, (bu - 0.5) * LEN], [-Math.PI * 0.5, 0, 0]);
    b.addExtrudedPoly(pal.frameInner, poly, -0.14, 0.14);
    b.popMatrix();
  }

  // Protruding twisted broken longitudinal steel girders at split fracture ends!
  const addBrokenGirders = (breakU: number, dirZ: 1 | -1) => {
    const z = (breakU - 0.5) * LEN;
    for (let g = 0; g < 9; g++) {
      const gx = lerp(-4.4, 4.4, g / 8);
      const gy = 1.6 + (g % 3) * 1.9 + rng() * 0.5;
      const gLen = 0.85 + rng() * 1.65;
      b.addCurvedBeam(pal.rustMid, [
        v3(gx, gy, z - dirZ * 0.5),
        v3(gx + (rng() - 0.5) * 0.45, gy - rng() * 0.55, z + dirZ * gLen),
      ], 0.14, 0.22, undefined, true, true, pal.rustOrange, false, true);
    }
  };
  if (jaggedStart) addBrokenGirders(jaggedStart.base, -1);
  if (jaggedEnd) addBrokenGirders(jaggedEnd.base, 1);

  // Cargo holds inside this section
  for (const h of holds) {
    addCargoHold(b, pal, h.u0, h.u1, h.hw, h.collapsed, variant);
  }

  // --- Stern Propulsion & Rudder ---
  if (hasPropulsion) {
    const sternZ = -HALF_LEN;
    // Narrow skeg fin
    b.addBox(pal.antifoul, 0.42, 3.0, 4.4, 0, 1.85, sternZ + 5.8);
    // Solepiece heel bar supporting rudder bottom
    b.addBox(pal.rustDeep, 0.46, 0.34, 4.6, 0, 0.32, sternZ + 2.2);
    // Exposed 4-blade skewed bronze propeller clearly framed in aperture
    b.pushTransform([0, 2.08, sternZ + 2.05]);
    addPropeller(b, pal.bronze, pal.ironRust, 1.68);
    b.popMatrix();
    // Streamlined airfoil rudder turned dramatically 26° askew
    b.pushTransform([0, 2.12, sternZ - 0.10], [0, 0.45, 0]);
    addRudder(b, pal.antifoul, 3.45, 1.72, 0.32);
    b.addCylinder(pal.ironRust, 0.16, 0.16, 2.5, 8, 0, 2.35, 0);
    b.popMatrix();
    // Poop deck mooring bollards & spare coiled rope
    const poopY = modernSheerY(0.06);
    for (const sx of [-1, 1]) {
      b.pushTransform([sx * 2.2, poopY, sternZ + 2.8]);
      addBollard(b, pal.ironRust, 1.0);
      b.popMatrix();
    }
    b.pushTransform([0.8, poopY, sternZ + 4.2]);
    addCoiledRope(b, variant === 'ocean' ? 'rope_hemp_wet' : 'rope_hemp', 0.62);
    b.popMatrix();
  }

  // --- Bow Anchor Gear & Forecastle ---
  if (hasBowGear) {
    const pp = getPropPalette(variant);
    const fcY = modernSheerY(0.89);
    const fcZ = (0.89 - 0.5) * LEN;
    // Heavy anchor windlass
    b.pushTransform([0, fcY, fcZ]);
    addAnchorWindlass(b, pal.rustDeep, pal.ironRust, 1.02);
    b.popMatrix();
    // Forecastle mooring bollards & coiled rope & twin cowl vents
    for (const sx of [-1, 1] as const) {
      b.pushTransform([sx * 2.15, modernSheerY(0.86), (0.86 - 0.5) * LEN]);
      addBollard(b, pal.ironRust, 1.08);
      b.popMatrix();
      b.pushTransform([sx * 1.35, modernSheerY(0.83), (0.83 - 0.5) * LEN], [0, sx * 0.4, 0]);
      addCowlVent(b, pal.superA, pal.voidMat, pal.rustMid, 1.65, 0.18);
      b.popMatrix();
      // Oval hawsepipe bolster embossed on flared bow cheek
      const hp = evalModernHull(0.915, 0.84, sx);
      b.pushTransform([hp.x + sx * 0.12, hp.y, hp.z], [0, sx * -0.45, Math.PI * 0.5]);
      b.addTorus(pal.rustDeep, 0.46, 0.13, 12, 6);
      b.addCylinder(pal.voidMat, 0.34, 0.34, 0.12, 10, 0, 0, 0);
      b.popMatrix();
    }
    // Port stockless anchor jammed crookedly inside its hawsepipe
    const hpPort = evalModernHull(0.915, 0.80, 1);
    b.pushTransform([hpPort.x + 0.35, hpPort.y - 2.15, hpPort.z + 0.15], [0.22, 0.95, 0.32]);
    addStocklessAnchor(b, pp, 2.55, 0.35);
    b.popMatrix();
    // Anchor chain from windlass across forecastle into port & starboard hawsepipes
    const hpStbd = evalModernHull(0.915, 0.96, -1);
    addAnchorChain(b, pal.ironRust, [
      v3(0.62, fcY + 0.45, fcZ + 0.25),
      v3(1.15, fcY + 0.08, fcZ + 1.8),
      v3(1.75, fcY + 0.18, hpPort.z + 0.4),
    ], 0.30, 0.042);
    addAnchorChain(b, pal.ironRust, [
      v3(-0.62, fcY + 0.45, fcZ + 0.25),
      v3(-1.15, fcY + 0.08, fcZ + 1.8),
      v3(hpStbd.x * 0.72, fcY + 0.18, hpStbd.z + 0.4),
    ], 0.30, 0.042);
    // Foremast / jackstaff at bow
    b.pushTransform([0, modernSheerY(0.955), (0.955 - 0.5) * LEN], [0.16, 0, -0.14]);
    b.addCylinder(pal.superB, 0.055, 0.12, 4.4, 8, 0, 2.2, 0);
    b.popMatrix();
    // Forecastle coiled rope & companion ladder down forecastle break
    b.pushTransform([0.2, modernSheerY(0.84), (0.84 - 0.5) * LEN]);
    addCoiledRope(b, variant === 'ocean' ? 'rope_hemp_wet' : 'rope_hemp', 0.58);
    b.popMatrix();
    b.pushTransform([2.85, modernSheerY(0.76), (0.76 - 0.5) * LEN]);
    addCompanionStairs(b, pal.rustDeep, pal.superB, 0.68, 1.55, 1.75);
    b.popMatrix();
  }

  // Ocean marine bio-fouling clinging directly to the sunken hull plates & decks
  if (variant === 'ocean') {
    for (let k = 0; k < 28; k++) {
      const u = lerp(Math.max(0.08, uMin + 0.02), Math.min(0.94, uMax - 0.02), rng());
      const v = lerp(0.45, 0.96, rng());
      const side: 1 | -1 = rng() > 0.5 ? 1 : -1;
      if (breachDistance(u, v, side, breaches) < 1.05) continue;
      const p = evalModernHull(u, v, side);
      b.pushTransform([p.x + side * 0.06, p.y, p.z], [0, rng() * Math.PI * 2, side * -1.35]);
      addBarnacleCluster(b, 900 + k * 37, 0.65 + rng() * 0.75, 6);
      b.popMatrix();
    }
    for (let k = 0; k < 14; k++) {
      const u = lerp(Math.max(0.10, uMin + 0.03), Math.min(0.92, uMax - 0.03), rng());
      const side: 1 | -1 = rng() > 0.5 ? 1 : -1;
      const p = evalModernHull(u, 0.98, side);
      const y = modernSheerY(u);
      b.pushTransform([p.x * (0.7 + rng() * 0.25), y, p.z], [0, rng() * Math.PI * 2, side * -0.18]);
      if (k % 3 === 0) addStaghornCoral(b, 4400 + k * 41, 0.75 + rng() * 0.75, k % 2 === 0);
      else if (k % 3 === 1) addTableCoral(b, 4600 + k * 43, 0.7 + rng() * 0.65);
      else addTubeSponge(b, 4800 + k * 47, 0.75 + rng() * 0.7);
      b.popMatrix();
    }
  }
}

/**
 * Builds the 56m hero Modern Steel Coastal Freighter.
 * - Desert variant: cleanly split ("broken back") around midships into independent
 *   `sternGroup` and `bowGroup` tilted at dramatic contrasting wreck angles!
 * - Ocean variant: intact-but-hogged dramatic hull with massive starboard/port collision
 *   breach gashes, bent superstructure radar mast, and encrusted coral/barnacles.
 */
export function buildModernFreighter(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  split: boolean,
  damage: DamageConfig = DEFAULT_DAMAGE
): ModernShipResult {
  const pal = getModernPalette(variant);
  const root = new THREE.Group();
  root.name = variant === 'ocean' ? 'ModernFreighter_SS_Kestrel' : 'ModernFreighter_MV_Pelagic';

  // Seed-driven procedural damage + guaranteed wide drive-through tunnel (through Hold #2 when intact,
  // or forward bow hold when split — plus the massive jagged split chasm between stern & bow halves!)
  const breaches: Breach[] = generateShipDamage(
    `freighter-${variant}`,
    damage,
    { u: split ? 0.70 : 0.68, v: 0.42, ru: 0.095, rv: 0.42, uJitter: 0.012 },
    4
  );
  const tun = breaches[0];
  const tunZ = (tun.u - 0.5) * LEN;

  const hpPort = evalModernHull(0.915, 0.82, 1);
  const hpStbd = evalModernHull(0.915, 0.82, -1);

  if (split) {
    // --- Stern & Superstructure Half (u: 0 .. 0.54) ---
    const sternHullB = new MeshBatcher();
    const sternSuperB = new MeshBatcher();
    buildHullSection(
      sternHullB, pal, 0.0, 0.555, breaches, variant,
      undefined, { base: 0.525, seed: 707 },
      true, false,
      [{ u0: 0.415, u1: 0.498, hw: 2.95, collapsed: true }]
    );
    buildSuperstructure(sternSuperB, pal, variant);
    // Extra AAA modern superstructure fittings (radomes, HVAC, lifebuoys, nav lights, life rafts, fire monitors)
    sternSuperB.pushTransform([-2.2, 16.55, -10.8]); addSatcomRadome(sternSuperB, pal.superB, 0.58, 0.46); sternSuperB.popMatrix();
    sternSuperB.pushTransform([2.2, 16.55, -10.8]); addSatcomRadome(sternSuperB, pal.superB, 0.48, 0.40); sternSuperB.popMatrix();
    sternSuperB.pushTransform([0, 14.05, -13.2]); addHvacUnit(sternSuperB, pal.superB, pal.voidMat, 1.8, 0.74, 1.25); sternSuperB.popMatrix();
    for (const side of [-1, 1] as const) {
      addLifebuoy(sternSuperB, v3(side * 4.7, 10.6, -12.0), 'x', 0.28);
      addNavLightBox(sternSuperB, pal.superB, v3(side * 5.2, 15.6, -9.2), side);
      sternSuperB.pushTransform([side * 4.2, 6.25, -7.8]); addLifeRaftCluster(sternSuperB, pal.rustDeep, 2); sternSuperB.popMatrix();
      sternSuperB.pushTransform([side * 2.8, 14.05, -15.6]); addFireMonitorTower(sternSuperB, pal.superB, 'funnel_crimson', 1.8); sternSuperB.popMatrix();
    }
    // Aft kingpost pair right forward of superstructure
    addDerrickKingpost(sternSuperB, pal, 0.402, [
      { side: 1, yaw: 0.28, pitch: 0.34, len: 10.6 },
      { side: -1, yaw: -0.62, pitch: -0.18, len: 10.2, snapped: true },
    ]);
    // 1 tilted rusted container wedged on stern main deck
    sternSuperB.pushTransform([-2.05, modernSheerY(0.45) + 0.05, (0.45 - 0.5) * LEN], [0.06, 0.22, -0.18]);
    addCorrugatedContainer(sternSuperB, 'container_teal', pal.rustMid, pal.voidMat, 5.2, 2.25, 2.35, true);
    sternSuperB.popMatrix();

    const sternGroup = new THREE.Group();
    sternGroup.name = 'Freighter_SternSection';
    sternGroup.add(sternHullB.build('Stern_HullAndFrames', mats));
    sternGroup.add(sternSuperB.build('Stern_Superstructure', mats));
    root.add(sternGroup);

    // --- Bow & Forward Hold Half (u: 0.52 .. 1.0) ---
    const bowHullB = new MeshBatcher();
    const bowDeckB = new MeshBatcher();
    buildHullSection(
      bowHullB, pal, 0.525, 1.0, breaches, variant,
      { base: 0.562, seed: 707 }, undefined,
      false, true,
      [{ u0: 0.625, u1: 0.748, hw: 2.75, collapsed: true }]
    );
    // Forward kingpost pair between holds
    addDerrickKingpost(bowDeckB, pal, 0.602, [
      { side: 1, yaw: 0.52, pitch: 0.24, len: 10.8, snapped: true },
      { side: -1, yaw: -0.34, pitch: 0.42, len: 10.5 },
    ]);
    // Tilted corrugated container seated cleanly over forward hatch (clear of kingpost!)
    bowDeckB.pushTransform([0.95, modernSheerY(0.71) + 1.15, (0.71 - 0.5) * LEN], [-0.08, -0.18, 0.14]);
    addCorrugatedContainer(bowDeckB, 'container_ochre', pal.rustMid, pal.voidMat, 5.2, 2.2, 2.25, false);
    bowDeckB.popMatrix();

    const bowGroup = new THREE.Group();
    bowGroup.name = 'Freighter_BowSection';
    bowDeckB.addBox(pal.deckA, 9.2, 0.22, tun.ru * LEN * 1.85, 0, 0.36, tunZ);
    bowGroup.add(bowHullB.build('Bow_HullAndFrames', mats));
    bowGroup.add(bowDeckB.build('Bow_DeckMachinery', mats));
    // Interactive breakable cargo-hold hatch grate over the forward open hold!
    bowGroup.add(createBreakableDeckGap(
      mats, `freighter_hold2_${variant}`, root.name,
      v3(0, modernSheerY(0.686) + 0.68, (0.686 - 0.5) * LEN), 4.9, 5.2, 'steel-grate', variant, 8100 + damage.seed
    ));
    bowGroup.userData.tunnelPortal = {
      id: `freighter_bow_tunnel_${variant}`,
      ship: root.name,
      kind: 'tunnel',
      entry: [modernHalfBeam(tun.u) + 3.6, 0.72, tunZ],
      center: [0, 0.72, tunZ],
      exit: [-(modernHalfBeam(tun.u) + 3.6), 0.72, tunZ],
      width: tun.ru * LEN * 1.75,
      height: 5.0,
    };
    root.add(bowGroup);

    return {
      group: root,
      bowGroup,
      sternGroup,
      hawsePort: v3(hpPort.x + 0.38, hpPort.y - 0.05, hpPort.z + 0.1),
      hawseStarboard: v3(hpStbd.x - 0.42, hpStbd.y - 0.05, hpStbd.z + 0.1),
    };
  }

  // --- Intact-but-heavily-breached Ocean / Single-piece Freighter ---
  const hullB = new MeshBatcher();
  const deckB = new MeshBatcher();
  buildHullSection(
    hullB, pal, 0.0, 1.0, breaches, variant,
    undefined, undefined,
    true, true,
    [
      { u0: 0.425, u1: 0.565, hw: 3.05, collapsed: true },
      { u0: 0.625, u1: 0.748, hw: 2.75, collapsed: true },
    ]
  );
  buildSuperstructure(deckB, pal, variant);
  // Extra AAA modern superstructure fittings
  deckB.pushTransform([-2.2, 16.55, -10.8]); addSatcomRadome(deckB, pal.superB, 0.58, 0.46); deckB.popMatrix();
  deckB.pushTransform([2.2, 16.55, -10.8]); addSatcomRadome(deckB, pal.superB, 0.48, 0.40); deckB.popMatrix();
  deckB.pushTransform([0, 14.05, -13.2]); addHvacUnit(deckB, pal.superB, pal.voidMat, 1.8, 0.74, 1.25); deckB.popMatrix();
  for (const side of [-1, 1] as const) {
    addLifebuoy(deckB, v3(side * 4.7, 10.6, -12.0), 'x', 0.28);
    addNavLightBox(deckB, pal.superB, v3(side * 5.2, 15.6, -9.2), side);
    deckB.pushTransform([side * 4.2, 6.25, -7.8]); addLifeRaftCluster(deckB, pal.rustDeep, 2); deckB.popMatrix();
    deckB.pushTransform([side * 2.8, 14.05, -15.6]); addFireMonitorTower(deckB, pal.superB, 'funnel_crimson', 1.8); deckB.popMatrix();
  }
  addDerrickKingpost(deckB, pal, 0.402, [
    { side: 1, yaw: 0.42, pitch: 0.28, len: 10.6 },
    { side: -1, yaw: -0.78, pitch: -0.32, len: 10.2, snapped: true },
  ]);
  addDerrickKingpost(deckB, pal, 0.595, [
    { side: 1, yaw: 0.18, pitch: 0.48, len: 10.8 },
    { side: -1, yaw: -0.45, pitch: 0.22, len: 10.4, snapped: true },
  ]);
  // Two weathered containers on deck (one popped open)
  deckB.pushTransform([1.45, modernSheerY(0.50) + 0.08, (0.50 - 0.5) * LEN], [0.08, 0.18, -0.16]);
  addCorrugatedContainer(deckB, 'container_maroon', pal.rustMid, pal.voidMat, 5.2, 2.25, 2.35, true);
  deckB.popMatrix();
  deckB.pushTransform([-1.55, modernSheerY(0.68) + 0.08, (0.68 - 0.5) * LEN], [-0.08, -0.22, 0.14]);
  addCorrugatedContainer(deckB, 'container_teal', pal.rustMid, pal.voidMat, 5.2, 2.25, 2.35, false);
  deckB.popMatrix();

  hullB.addBox(pal.deckA, 9.2, 0.22, tun.ru * LEN * 1.85, 0, 0.36, tunZ);
  root.add(hullB.build('Freighter_HullAndFrames', mats));
  root.add(deckB.build('Freighter_SuperstructureAndCranes', mats));
  root.add(createBreakableDeckGap(
    mats, `freighter_hold2_${variant}`, root.name,
    v3(0, modernSheerY(0.686) + 0.68, (0.686 - 0.5) * LEN), 4.9, 5.2, 'steel-grate', variant, 8200 + damage.seed
  ));
  root.userData.tunnelPortal = {
    id: `freighter_tunnel_${variant}`,
    ship: root.name,
    kind: 'tunnel',
    entry: [modernHalfBeam(tun.u) + 3.6, 0.72, tunZ],
    center: [0, 0.72, tunZ],
    exit: [-(modernHalfBeam(tun.u) + 3.6), 0.72, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 5.0,
  };

  return {
    group: root,
    hawsePort: v3(hpPort.x + 0.38, hpPort.y - 0.05, hpPort.z + 0.1),
    hawseStarboard: v3(hpStbd.x - 0.42, hpStbd.y - 0.05, hpStbd.z + 0.1),
  };
}

/**
 * Secondary modern wreck: non-blocky 15m rusted steel fishing trawler / coastal tugboat
 * with flared curved spoon bow, cruiser stern, exposed ribs on a breached flank, curved
 * wheelhouse with broken windows, raked stumpy funnel, and stern A-frame gantry.
 */
export function buildAuxTrawler(mats: MaterialLibrary, variant: EnvironmentVariant): THREE.Group {
  const pal = getModernPalette(variant);
  const hullMat: MaterialKey = variant === 'ocean' ? 'steel_hull_teal' : 'trawler_blue';
  const b = new MeshBatcher();
  const len = 15.2;
  const maxHB = 2.35;
  const nu = 36;
  const nv = 12;

  const evalPt = (u: number, v: number, side: 1 | -1): Vec3 => {
    const z = (u - 0.5) * len;
    const hb =
      u < 0.28
        ? maxHB * Math.pow(Math.sin((u / 0.28) * Math.PI * 0.5), 0.58)
        : u < 0.60
          ? maxHB
          : maxHB * Math.pow(Math.max(0, 1 - Math.pow((u - 0.60) / 0.40, 1.65)), 0.72);
    const sheer = 2.15 + Math.pow(smoothstep(0.55, 1.0, u), 2.0) * 1.15 + Math.pow(smoothstep(0.32, 0, u), 2.0) * 0.45;
    const flare = smoothstep(0.62, 1.0, u) * v * v * 0.36;
    const rake = smoothstep(0.72, 1.0, u) * v * 1.15;
    const x = side * hb * Math.pow(Math.sin(v * Math.PI * 0.5), 0.78) * (1 + flare);
    const y = sheer * (1 - Math.cos(v * Math.PI * 0.52)) + Math.pow(smoothstep(0.84, 1.0, u), 2.2) * (1 - v) * 0.9;
    return { x, y, z: z + rake };
  };

  for (const side of [-1, 1] as const) {
    const pts: Vec3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const row: Vec3[] = [];
      for (let j = 0; j <= nv; j++) row.push(evalPt(i / nu, j / nv, side));
      pts.push(row);
    }
    b.addThickShellGrid(
      pts,
      0.12,
      (i, j) => {
        const u = i / nu, v = j / nv;
        if (side === -1 && u > 0.36 && u < 0.72 && v > 0.45 + Math.sin(u * 28) * 0.14) return false;
        return true;
      },
      (i, j) => {
        const u = i / nu, v = j / nv;
        if (v < 0.38) return pal.antifoul;
        const plate = Math.floor(u * 10);
        const strake = Math.floor(v * 5);
        const n = noise2D(plate * 2.1 + side * 5, strake * 2.7, 505);
        if (n > 0.42) return pal.rustMid;
        if (n > 0.24) return pal.rustDeep;
        return hullMat;
      },
      pal.frameInner,
      pal.rustOrange,
      side === 1,
      { u0: true, u1: true, v0: false, v1: true }
    );
    // Exposed ribs inside trawler hull
    for (let r = 3; r < 14; r++) {
      const u = r / 15;
      const rPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const p = evalPt(u, k / 8, side);
        rPts.push(v3(p.x - side * 0.12, p.y + 0.05, p.z));
      }
      b.addCurvedBeam(pal.frameInner, rPts, 0.08, 0.18);
    }
    // Hanging black rubber tire fenders along intact gunwale
    for (const fu of [0.34, 0.50, 0.66]) {
      const p = evalPt(fu, 0.90, side);
      b.pushTransform([p.x + side * 0.14, p.y - 0.12, p.z], [0, 0, Math.PI * 0.5]);
      b.addTorus('rubber_black', 0.28, 0.11, 10, 5);
      b.popMatrix();
    }
  }
  // Curved-front small wheelhouse + recessed trawler deck
  const tDeckPoly = MeshBatcher.roundedSuperstructurePoly(2.15, 1.95, -len * 0.44, len * 0.42, 0.95, 1.15, 5);
  b.addExtrudedPoly(pal.deckA, tDeckPoly, 2.02, 2.24, true, true, true);
  const whPoly = MeshBatcher.roundedSuperstructurePoly(1.45, 1.32, -0.8, 2.35, 0.55, 0.48, 4);
  b.addExtrudedPoly(pal.superA, whPoly, 2.25, 4.15, true, true, true, pal.deckA, pal.superB);
  // Dark window band + overhanging roof visor
  const whWin = MeshBatcher.roundedSuperstructurePoly(1.49, 1.36, -0.5, 2.40, 0.57, 0.49, 4);
  b.addExtrudedPoly(pal.glass, whWin, 3.35, 3.92, true, false, false);
  const whRoof = MeshBatcher.roundedSuperstructurePoly(1.62, 1.52, -0.95, 2.68, 0.66, 0.52, 4);
  b.addExtrudedPoly(pal.rustMid, whRoof, 4.12, 4.30, true, true, true);
  // Raked stumpy smokestack
  b.pushTransform([0, 4.95, -0.15], [-0.22, 0, 0], [0.75, 1, 1.15]);
  b.addCylinder(pal.funnelMain, 0.42, 0.50, 1.65, 12);
  b.addCylinder(pal.funnelCap, 0.43, 0.43, 0.42, 12, 0, 0.92, 0);
  b.popMatrix();
  // Bent mast & curved stern trawl A-frame gantry
  b.addTube(pal.superB, [v3(0, 4.25, 1.65), v3(0.42, 7.15, 1.35)], (t) => lerp(0.11, 0.04, t), 7);
  b.addTube(pal.rustMid, [
    v3(-1.55, 2.35, -5.6),
    v3(-1.15, 4.85, -6.1),
    v3(0, 5.25, -6.2),
    v3(1.15, 4.85, -6.1),
    v3(1.55, 2.35, -5.6),
  ], 0.11, 7);
  // Small propeller & rudder
  b.pushTransform([0, 0.82, -len * 0.46]);
  addPropeller(b, pal.bronze, pal.ironRust, 0.62);
  b.popMatrix();
  b.pushTransform([0, 0.85, -len * 0.51], [0, -0.35, 0]);
  addRudder(b, pal.antifoul, 1.25, 0.72, 0.16);
  b.popMatrix();

  return b.build(variant === 'ocean' ? 'AuxTrawler_Ocean' : 'AuxTrawler_Desert', mats);
}

import * as THREE from 'three';
import {
  createBreakableDeckGap,
  evalDamageSDF,
  generateShipDamage,
  inRaceTunnelCore,
  type DamageZone,
} from './damage';
import { catenaryPoints, MeshBatcher, v3, type Vec3 } from './geom';
import { addBarnacleCluster, addSeaFan, addStaghornCoral, addTableCoral, addTubeSponge } from './marineLife';
import { MaterialLibrary, type MaterialKey } from './materials';
import {
  addAdmiraltyAnchor,
  addBarrel,
  addBelfry,
  addCannonBarrel,
  addCannonballPile,
  addCapstan,
  addCoiledRope,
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
  addSeizingWrap,
  addShroudAndRatlineWeb,
  addSparCloveHitch,
  addStayMouseCollar,
  addTrefoilKnot,
  DynamicRopeBuilder,
  getRigPalette,
  solveVerletRope,
  type RigPalette,
} from './rigging';
import { clamp, createRng, lerp, noise2D, smoothstep } from './rng';
import { DEFAULT_DAMAGE, type AnimatedRig, type DamageConfig, type EnvironmentVariant } from './types';

export interface OldShipResult {
  group: THREE.Group;
  bowGroup?: THREE.Group;
  sternGroup?: THREE.Group;
  bowHawse: THREE.Vector3;
  animated?: AnimatedRig[];
}

interface OldPalette {
  oakA: MaterialKey;
  oakB: MaterialKey;
  oakDark: MaterialKey;
  rib: MaterialKey;
  splinter: MaterialKey;
  deck: MaterialKey;
  trim: MaterialKey;
  mast: MaterialKey;
  rope: MaterialKey;
  sail: MaterialKey;
  iron: MaterialKey;
  ironRust: MaterialKey;
  brass: MaterialKey;
  glass: MaterialKey;
  voidMat: MaterialKey;
}

function getOldPalette(variant: EnvironmentVariant): OldPalette {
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
      rope: 'rope_hemp_wet',
      sail: 'sail_canvas_wet',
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
    trim: 'oak_trim_ochre',
    mast: 'mast_pine',
    rope: 'rope_hemp',
    sail: 'sail_canvas',
    iron: 'iron_cast',
    ironRust: 'iron_rusted',
    brass: 'brass_tarnished',
    glass: 'glass_dark',
    voidMat: 'interior_void',
  };
}

const LEN = 34.0;
const HALF_LEN = LEN * 0.5;
const MAX_HB = 4.48;

/** Sweeping classic 18th-c. galleon/frigate sheer line (high poop aft, sweeping waist, raised forecastle). */
export function oldSheerY(u: number): number {
  const uc = clamp(u, 0, 1);
  const base = 5.45;
  const waistDip = -Math.sin(clamp((uc - 0.18) / 0.66, 0, 1) * Math.PI) * 0.42;
  const quarterStep = (1 - smoothstep(0.31, 0.37, uc)) * 1.15;
  const poopStep = (1 - smoothstep(0.14, 0.20, uc)) * 1.25;
  const sternSweep = Math.pow(smoothstep(0.42, 0.0, uc), 1.85) * 1.45;
  const foreStep = smoothstep(0.73, 0.79, uc) * 0.95;
  const bowSweep = Math.pow(smoothstep(0.62, 1.0, uc), 2.0) * 1.15;
  return base + waistDip + quarterStep + poopStep + sternSweep + foreStep + bowSweep;
}

/** Main gun-deck / weather-deck height (without upper poop/forecastle steps). */
export function oldMainDeckY(u: number): number {
  const uc = clamp(u, 0, 1);
  return 4.35 + Math.pow((uc - 0.52) * 2, 2) * 0.72;
}

export function oldDeckLevelY(u: number): number {
  const uc = clamp(u, 0, 1);
  if (uc < 0.17) return oldSheerY(uc) - 0.85;
  if (uc < 0.34) return oldSheerY(uc) - 0.88;
  if (uc > 0.76) return oldSheerY(uc) - 0.82;
  return oldMainDeckY(uc);
}

/**
 * Parametric 18th-century wooden hull with authentic pronounced tumblehome,
 * apple-cheeked rounded bluff bow, curved sweeping stem, and pear-shaped canted stern.
 */
export function evalOldHull(u: number, v: number, side: 1 | -1): Vec3 {
  const uc = clamp(u, 0, 1);
  const vc = clamp(v, 0, 1);
  let z = (uc - 0.5) * LEN;

  // Longitudinal half-beam envelope: classic cod's-head (full forward) & mackerel-tail (tapered aft)
  let hb: number;
  if (uc < 0.38) {
    const t = uc / 0.38;
    hb = MAX_HB * lerp(0.64, 1.0, Math.pow(Math.sin(t * Math.PI * 0.5), 0.78));
  } else if (uc < 0.64) {
    hb = MAX_HB * (1 + Math.sin(((uc - 0.38) / 0.26) * Math.PI) * 0.03);
  } else {
    const t = (uc - 0.64) / 0.36;
    // Full apple-cheeked rounded bow converging crisply to stempost at u=1
    hb = MAX_HB * Math.pow(Math.max(0, 1 - Math.pow(t, 1.95)), 0.56);
  }

  // Sweeping curved stempost (+Z) and canted overhanging transom stern (-Z)
  const bowMask = smoothstep(0.66, 1.0, uc);
  const stemCurve = bowMask * bowMask * Math.pow(vc, 1.35) * 2.55;
  const sternMask = smoothstep(0.24, 0.0, uc);
  const sternCant = sternMask * vc * -2.25;
  z += stemCurve + sternCant;

  // Classic tumblehome cross-section: rounded deep wineglass bilge -> widest at v=0.52 -> curving INWARD toward rail!
  const bulge = Math.sin(clamp(vc / 0.54, 0, 1) * Math.PI * 0.5);
  const tumble = vc > 0.48 ? Math.pow((vc - 0.48) / 0.52, 1.55) * lerp(0.26, 0.40, sternMask) : 0;
  // Subtle flare right at the extreme bow cheeks
  const bowFlare = bowMask * Math.pow(smoothstep(0.6, 1.0, vc), 1.6) * 0.16;
  // Classic hollow garboard (wineglass entry near keel aft)
  const garboardPinch = (1 - smoothstep(0.0, 0.28, vc)) * (0.28 + sternMask * 0.48 + bowMask * 0.22);
  let sx = bulge * (1 - tumble + bowFlare) * (1 - garboardPinch);
  // Stern narrows dramatically below waterline toward sternpost skeg
  sx *= 1 - sternMask * (1 - smoothstep(0.05, 0.52, vc)) * 0.78;
  sx = clamp(sx, 0, 1.2);

  const sheer = oldSheerY(uc);
  const sy = Math.pow(vc, 1.08);
  const keelRiseBow = Math.pow(smoothstep(0.80, 1.0, uc), 2.3) * (1 - vc) * 2.1;
  const keelRiseStern = Math.pow(smoothstep(0.14, 0.0, uc), 1.9) * (1 - vc) * 0.85;
  const y = 0.28 + sy * (sheer - 0.28) + keelRiseBow + keelRiseStern;
  const x = side * hb * sx;
  return { x, y, z };
}

type DecayZone = DamageZone;

function inDecayZone(u: number, v: number, side: 1 | -1, zones: DecayZone[]): boolean {
  return evalDamageSDF(u, v, side, zones) < 0;
}

function oldSplitU(v: number, side: 1 | -1, baseBreak: number): number {
  return baseBreak + Math.sin(v * 13 + side * 1.6) * 0.032 + Math.cos(v * 25) * 0.015;
}

/** Iconic rounded D-shaped fighting top (crow's nest) around a mast at y=0. Forward is +Z. */
function addFightingTop(b: MeshBatcher, pal: OldPalette, radius = 1.65): void {
  const poly: Array<[number, number]> = [];
  const segs = 12;
  // Curved semicircle forward (+Z)
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    poly.push([Math.cos(a) * radius, Math.sin(a) * radius * 0.92]);
  }
  // Straight/slightly tapered aft edge (-Z)
  poly.push([-radius * 0.92, -radius * 0.58]);
  poly.push([radius * 0.92, -radius * 0.58]);
  b.addExtrudedPoly(pal.oakDark, poly, 0, 0.14, false, true, true, pal.deck, pal.oakDark);
  // Radial stiffening battens & curved rim rail
  for (let i = 0; i < segs; i += 2) {
    const [x, z] = poly[i];
    b.addCurvedBeam(pal.rib, [v3(x * 0.25, 0.14, z * 0.25), v3(x * 0.98, 0.14, z * 0.98)], 0.07, 0.06);
  }
  // Crosstrees & trestletrees underneath
  for (const sx of [-0.42, 0.42]) b.addBox(pal.oakDark, 0.14, 0.24, radius * 1.55, sx, -0.14, 0.15);
  for (const sz of [-0.35, 0.35]) b.addBox(pal.oakDark, radius * 1.95, 0.18, 0.14, 0, -0.26, sz);
  // Aft rim stanchions & rail
  const aftRail: THREE.Vector3[] = [];
  for (let k = -2; k <= 2; k++) {
    const x = k * radius * 0.42;
    if (k === 1) continue; // missing broken stanchion!
    b.addCylinder(pal.oakDark, 0.032, 0.04, 0.72, 6, x, 0.48, -radius * 0.54);
    aftRail.push(v3(x, 0.84, -radius * 0.54));
  }
  if (aftRail.length >= 2) b.addTube(pal.oakA, aftRail, 0.042, 6);
}

/** Smooth-normal billowing draped tattered shredded sailcloth hanging from a yard along X. */
function addTatteredSail(b: MeshBatcher, mat: MaterialKey, width = 8.4, drop = 4.6, seed = 42): void {
  const nu = 34;
  const nv = 14;
  const grid: Vec3[][] = [];
  const hemFrac: number[] = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    // Dramatic smooth-curved ragged tattered ribbon hem (zero blocky rectangular holes!)
    const lobes =
      0.26 +
      Math.pow(Math.abs(Math.sin(u * Math.PI * 3.4 + seed)), 0.72) * 0.56 +
      Math.sin(u * Math.PI * 7.8 - seed * 1.4) * 0.14;
    const edgeTaper = Math.sin(u * Math.PI) * 0.38 + 0.62;
    hemFrac.push(clamp(lobes * edgeTaper, 0.14, 1.0));
  }
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const x = (u - 0.5) * width;
    const maxDrop = drop * hemFrac[i];
    const row: Vec3[] = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const y = -v * maxDrop - Math.sin(u * Math.PI) * 0.24 * v;
      const billow = Math.sin(v * Math.PI * 0.88) * 1.18 * Math.sin(u * Math.PI);
      const fold = Math.sin(u * Math.PI * 8.0 + v * 2.0) * 0.18 * v;
      row.push({ x, y, z: billow + fold });
    }
    grid.push(row);
  }
  // Smooth vertex normals via central differences for soft natural linen cloth shading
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
      // Quad (p00, p01, p11, p10) has geometric normal (dv x du) -> match so DoubleSide isn't inverted!
      const nx = dvy * duz - dvz * duy;
      const ny = dvz * dux - dvx * duz;
      const nz = dvx * duy - dvy * dux;
      const l = Math.hypot(nx, ny, nz) || 1;
      row.push({ x: nx / l, y: ny / l, z: nz / l });
    }
    nrm.push(row);
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      b.addSmoothQuad(
        mat,
        grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j],
        nrm[i][j], nrm[i][j + 1], nrm[i + 1][j + 1], nrm[i + 1][j]
      );
    }
  }
}

/** Builds ornate canted transom stern, 2-tier arched stern galleries, quarter galleries, lanterns & rudder. */
function buildOrnateStern(b: MeshBatcher, pal: OldPalette, variant: EnvironmentVariant): void {
  const pp = getPropPalette(variant);
  const nv = 12;
  // Planked curved/canted transom skin spanning u=0 across both sides
  const pts: Vec3[][] = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    const pS = evalOldHull(0.002, v, -1);
    const pP = evalOldHull(0.002, v, 1);
    const row: Vec3[] = [];
    for (let i = 0; i <= 10; i++) {
      const f = lerp(-1, 1, i / 10);
      const x = f < 0 ? pS.x * -f : pP.x * f;
      const archY = v > 0.85 ? (1 - f * f) * 0.55 * ((v - 0.85) / 0.15) : 0; // classic arched taffrail crest!
      const curveZ = -(1 - f * f) * 0.28; // slight graceful stern round-up
      row.push({ x, y: pP.y + archY, z: pP.z + curveZ });
    }
    pts.push(row);
  }
  // j increases +Y, i increases +X. (0,1,0) x (1,0,0) = (0,0,-1) aftward outward -> flipWinding = false!
  b.addThickShellGrid(
    pts,
    0.26,
    () => true,
    (j) => (j >= nv - 2 ? pal.trim : (j % 3 === 0 ? pal.oakDark : pal.oakA)),
    pal.oakDark,
    pal.splinter,
    false
  );

  // Decorative curved taffrail crest molding along top edge of transom + sweeping vertical corner fashion-pieces
  const topCurve: THREE.Vector3[] = pts[nv].map((p) => v3(p.x, p.y + 0.08, p.z - 0.06));
  b.addCurvedBeam(pal.trim, topCurve, 0.28, 0.36);
  for (const side of [-1, 1] as const) {
    const cornerPts: THREE.Vector3[] = [];
    for (let j = 0; j <= nv; j++) {
      const p = evalOldHull(0.004, j / nv, side);
      cornerPts.push(v3(p.x + side * 0.08, p.y, p.z - 0.02));
    }
    b.addCurvedBeam(pal.oakDark, cornerPts, 0.28, 0.34);
  }
  // Sculpted upper taffrail frieze: recessed dark backdrop, central oval crest medallion, & radiating gilt ribs
  const fz = pts[nv - 1][5];
  b.pushTransform([0, fz.y - 0.42, fz.z - 0.06], [-0.26, 0, 0]);
  b.addBox(pal.oakDark, 2.85, 0.92, 0.14);
  b.pushTransform([0, 0.05, -0.09], [Math.PI * 0.5, 0, 0], [0.68, 1, 0.95]);
  b.addTorus(pal.trim, 0.44, 0.085, 16, 6);
  b.addCylinder(pal.oakA, 0.36, 0.36, 0.08, 14);
  b.popMatrix();
  for (let r = -3; r <= 3; r++) {
    if (r === 0) continue;
    const rx = r * 0.42;
    const rh = 0.72 - Math.abs(r) * 0.08;
    b.addBox(pal.trim, 0.08, rh, 0.18, rx, 0, -0.04);
  }
  b.popMatrix();

  // 2 tiers of recessed stern gallery windows with arched lintels & balcony walk ledges
  for (const tier of [
    { v: 0.62, wins: 5, h: 1.05, broken: [1, 3] },
    { v: 0.81, wins: 4, h: 1.02, broken: [2] },
  ]) {
    const pEdge = evalOldHull(0.002, tier.v, 1);
    const hw = pEdge.x * 0.88;
    // Protruding curved balcony walk gallery ledge + decorative molding rail
    const ledgePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const f = lerp(-1, 1, i / 10);
      ledgePts.push(v3(f * (hw + 0.32), pEdge.y - tier.h * 0.54, pEdge.z - 0.42 - (1 - f * f) * 0.28));
    }
    b.addCurvedBeam(pal.trim, ledgePts, 0.68, 0.24);
    const topMolding = ledgePts.map((p) => v3(p.x, p.y + tier.h + 0.14, p.z + 0.18));
    b.addCurvedBeam(pal.trim, topMolding, 0.32, 0.18);

    // Individual recessed mullioned stern windows
    const span = hw * 1.84;
    const winW = span / tier.wins;
    for (let w = 0; w <= tier.wins; w++) {
      const f = lerp(-1, 1, w / tier.wins);
      const x = f * hw * 0.92;
      const cz = pEdge.z - 0.22 - (1 - f * f) * 0.26;
      // Vertical decorative mullion pillar (canted slightly aft)
      b.addCurvedBeam(pal.trim, [
        v3(x, pEdge.y - tier.h * 0.48, cz + 0.12),
        v3(x, pEdge.y + tier.h * 0.52, cz - 0.18),
      ], 0.13, 0.18);
      if (w < tier.wins) {
        const fc = lerp(-1, 1, (w + 0.5) / tier.wins);
        const gx = fc * hw * 0.92;
        const gz = pEdge.z - 0.16 - (1 - fc * fc) * 0.26;
        const isBroken = tier.broken.includes(w);
        b.pushTransform([gx, pEdge.y + 0.02, gz], [-0.28, 0, 0]);
        b.addBox(isBroken ? pal.voidMat : pal.glass, winW * 0.80, tier.h * 0.88, 0.06);
        if (!isBroken) {
          // Cross muntin bars inside intact glass pane
          b.addBox(pal.trim, winW * 0.82, 0.045, 0.09, 0, 0.06, -0.02);
          b.addBox(pal.trim, 0.045, tier.h * 0.88, 0.09, 0, 0, -0.02);
        }
        b.popMatrix();
      }
    }
  }

  // Projecting curved quarter galleries flanking both aft corners with mullioned glass & ogee cupola domes
  for (const side of [-1, 1] as const) {
    const pMid = evalOldHull(0.042, 0.77, side);
    b.pushTransform([pMid.x + side * 0.22, pMid.y, pMid.z], [0, side * 0.14, side * -0.18]);
    // Tapered carved drop bracket below turret
    b.addLathe(pal.trim, [
      [0.03, -1.68],
      [0.18, -1.42],
      [0.32, -1.16],
      [0.44, -0.96],
    ], 12, false, true);
    b.addCylinder(pal.oakA, 0.46, 0.40, 1.95, 12, 0, 0, 0);
    b.addCylinder(pal.glass, 0.47, 0.42, 0.92, 12, 0, 0.22, 0);
    // Crisp decorative molding rings & vertical window mullions around turret glass
    for (const ry of [-0.26, 0.22, 0.70, 0.98]) {
      b.pushTransform([0, ry, 0]);
      b.addTorus(pal.trim, ry > 0.8 ? 0.50 : 0.47, 0.038, 14, 5);
      b.popMatrix();
    }
    for (let m = 0; m < 6; m++) {
      const a = (m / 6) * Math.PI * 2;
      b.addCylinder(pal.trim, 0.025, 0.025, 0.96, 5, Math.cos(a) * 0.47, 0.22, Math.sin(a) * 0.47);
    }
    // Graceful curved ogee cupola turret roof + finial ball
    b.addLathe(pal.trim, [
      [0.52, 0.98],
      [0.46, 1.24],
      [0.32, 1.48],
      [0.14, 1.72],
      [0.05, 1.92],
      [0.09, 2.02],
      [0.02, 2.16],
    ], 12, true, true);
    b.popMatrix();
  }

  // 3 ornate hexagonal stern lanterns atop the arched taffrail (port lantern tilted crookedly!)
  const topMid = evalOldHull(0.002, 1.0, 1);
  for (const [f, tilt, sc] of [[-0.62, 0.44, 0.78], [0, -0.08, 0.98], [0.62, -0.22, 0.78]] as const) {
    const lx = f * topMid.x * 0.72;
    const ly = topMid.y + (1 - f * f) * 0.55 + 0.14;
    const lz = topMid.z - 0.18 - (1 - f * f) * 0.26;
    b.pushTransform([lx, ly, lz], [-0.15, 0, tilt]);
    addSternLantern(b, pp, sc);
    b.popMatrix();
  }

  // Heavy canted sternpost & tapered wooden rudder kicked 24° askew on iron pintle straps
  const spBot = evalOldHull(0.002, 0.0, 1);
  const spTop = evalOldHull(0.002, 0.58, 1);
  b.addCurvedBeam(pal.oakDark, [v3(0, 0.05, spBot.z + 0.4), v3(0, spTop.y, spTop.z + 0.1)], 0.46, 0.62);
  b.pushTransform([0, 0.15, spBot.z + 0.25], [0, 0.42, 0]);
  const rudPoly: Array<[number, number]> = [
    [-0.16, 0],
    [0.16, 0],
    [0.10, -1.65],
    [-0.10, -1.65],
  ];
  b.addExtrudedPoly(pal.oakDark, rudPoly, 0.05, 4.65);
  for (let k = 0; k < 4; k++) {
    b.addBox(pal.ironRust, 0.40, 0.14, 1.35, 0, 0.8 + k * 1.05, -0.62);
  }
  b.popMatrix();
}

/** Builds sweeping curved stempost, beakhead cutwater, swooping golden headrails, scroll figurehead & snapped bowsprit. */
function buildOrnateBow(b: MeshBatcher, pal: OldPalette, variant: EnvironmentVariant): THREE.Vector3 {
  const pp = getPropPalette(variant);
  // Sweeping curved stempost & cutwater knee rising from keel to beakhead tip
  const stemPts: THREE.Vector3[] = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    const p = evalOldHull(0.998, t, 1);
    const beak = Math.pow(Math.max(0, t - 0.52) / 0.48, 1.9) * 3.85;
    stemPts.push(v3(0, p.y - 0.1 + beak * 0.42, p.z + 0.12 + beak));
  }
  b.addCurvedBeam(pal.oakDark, stemPts, 0.44, (t) => lerp(0.58, 0.92, smoothstep(0.45, 0.9, t)) * (1 - smoothstep(0.9, 1, t) * 0.45));

  // 3 pairs of swooping curved decorative headrails connecting bow cheeks to cutwater beakhead
  const tip = stemPts[stemPts.length - 1];
  for (const side of [-1, 1] as const) {
    for (const [rv, ty] of [[0.76, -0.45], [0.87, 0.05], [0.97, 0.55]] as const) {
      const p0 = evalOldHull(0.88, rv, side);
      const p1 = evalOldHull(0.96, rv + 0.03, side);
      const pMid = v3(p1.x * 0.62, lerp(p1.y, tip.y + ty, 0.45) - 0.35, lerp(p1.z, tip.z, 0.52));
      const pEnd = v3(side * 0.24, tip.y + ty, tip.z - 0.25);
      b.addTube(rv === 0.97 ? pal.trim : pal.oakDark, [v3(p0.x, p0.y, p0.z), v3(p1.x, p1.y, p1.z), pMid, pEnd], rv === 0.97 ? 0.12 : 0.085, 6);
    }
  }

  // Sleek sculpted curving fiddlehead / winged-scroll figurehead beneath bowsprit
  const figPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const a = t * Math.PI * 1.85;
    const spiral = (1 - t * 0.55);
    figPts.push(v3(
      0,
      tip.y - 0.15 + Math.pow(t, 0.72) * 1.05 + Math.sin(a) * 0.42 * spiral,
      tip.z - 0.25 + Math.pow(t, 0.68) * 1.35 + (1 - Math.cos(a)) * 0.35 * spiral
    ));
  }
  b.addTube(pal.trim, figPts, (t) => lerp(0.22, 0.055, Math.pow(t, 0.85)), 9, true, true, 0.68);

  // Massive soaring snapped bowsprit (raked upward ~27°)
  const rigPal = getRigPalette(variant);
  const spritBase = v3(0, oldSheerY(0.93) - 0.65, (0.93 - 0.5) * LEN);
  const spritLen = 12.2;
  const spritPitch = Math.PI * 0.5 - 0.47; // tilt forward from +Y toward +Z
  const spritAxis = v3(0, Math.sin(0.47), Math.cos(0.47)).normalize();
  b.pushTransform(spritBase, [spritPitch, 0, 0]);
  b.addSplinteredMast(pal.mast, pal.splinter, 0.38, 0.19, spritLen, 12, true, false, 41);
  // Crooked hanging spritsail yard lashed beneath bowsprit
  b.pushTransform([0, 7.6, 0.1], [0, 0.22, 0.55]);
  b.addSplinteredMast(pal.mast, pal.splinter, 0.13, 0.07, 4.2, 8, true, false, 53);
  b.pushTransform([0, 0, 0], [0, 0, Math.PI]);
  b.addSplinteredMast(pal.mast, pal.splinter, 0.13, 0.06, 3.6, 8, true, false, 57);
  b.popMatrix();
  b.popMatrix();
  b.popMatrix();

  // Authentic helical tarred-rope gammoning woolding collars along the bowsprit
  for (const d of [3.2, 5.8, 7.6, 8.8]) {
    const r = lerp(0.38, 0.19, d / spritLen);
    const cp = spritBase.clone().addScaledVector(spritAxis, d);
    addSparCloveHitch(b, d === 7.6 ? rigPal.knot : rigPal.standing, cp, spritAxis, r, 0.036, 3.5, d === 8.8, v3(0, -1, 0), 4);
  }
  // Crisscross X-pattern gammoning lashing binding the bowsprit tightly down to the curved stemhead knee!
  const gamSprit = spritBase.clone().addScaledVector(spritAxis, 4.15);
  const gamStem = stemPts[10].clone().add(v3(0, 0.05, -0.35));
  addGammoningLashing(b, rigPal, gamSprit, gamStem, 0.31, 0.036, 5);

  // Double catenary tarred bobstays tying mid-bowsprit down to the cutwater knee with seizing knots
  const spritMid = spritBase.clone().addScaledVector(spritAxis, 7.5);
  const spritOuter = spritBase.clone().addScaledVector(spritAxis, 9.6);
  const bob1 = solveVerletRope(spritMid.clone().add(v3(0, -0.22, 0)), stemPts[6], 1.018, 16);
  const bob2 = solveVerletRope(spritOuter.clone().add(v3(0, -0.20, 0)), stemPts[8], 1.022, 16);
  b.addTube(rigPal.standing, bob1, 0.048, 5, true, true);
  b.addTube(rigPal.standing, bob2, 0.040, 4, true, true);
  addTrefoilKnot(b, rigPal.knot, stemPts[6].clone().add(v3(0, 0.05, 0.14)), 0.048, 1.0, 14, 3);
  addTrefoilKnot(b, rigPal.knot, stemPts[8].clone().add(v3(0, 0.05, 0.14)), 0.042, 1.0, 14, 3);

  // Bowsprit shrouds sagging cleanly from outer bowsprit back to port & starboard bow cheeks
  for (const side of [-1, 1] as const) {
    const cheek = evalOldHull(0.92, 0.80, side);
    const cp = v3(cheek.x + side * 0.04, cheek.y, cheek.z);
    const sh = solveVerletRope(spritMid.clone().add(v3(side * 0.22, -0.05, 0)), cp, 1.022, 16);
    b.addTube(rigPal.standing, sh, 0.032, 4, true, true);
    addTrefoilKnot(b, rigPal.knot, cp, 0.036, 0.95, 14, 3);
  }

  // Cathead timber projecting port + paired double-block rope tackle directly suspending the Admiralty anchor ring!
  const catP = evalOldHull(0.89, 0.96, 1);
  const catTip = v3(catP.x + 1.35, catP.y + 0.35, catP.z + 0.45);
  b.addCurvedBeam(pal.oakDark, [v3(catP.x - 0.5, catP.y, catP.z), catTip], 0.26, 0.28);
  const ancRing = v3(catP.x + 1.24, catP.y - 1.18, catP.z + 0.48);
  addSparCloveHitch(b, rigPal.knot, catTip.clone().add(v3(-0.22, 0, -0.06)), v3(1, 0.2, 0.25), 0.18, 0.032, 3.0, false, undefined, 4);
  addBlockAndTackle(b, rigPal, catTip.clone().add(v3(0, -0.12, 0)), ancRing, 0.24, 0.025, 3, 1.012);
  // Heavy anchor cable hawser snaking from the anchor ring up into the port hawsehole
  const portHawse = evalOldHull(0.92, 0.84, 1);
  const hawserPts = solveVerletRope(ancRing, v3(portHawse.x + 0.06, portHawse.y, portHawse.z), 1.055, 16);
  b.addTube(rigPal.standing, hawserPts, 0.044, 5, true, true);
  b.pushTransform([catP.x + 1.35, catP.y - 2.95, catP.z + 0.35], [0.22, 0.65, -0.25]);
  addAdmiraltyAnchor(b, pp, 3.35);
  b.popMatrix();

  const hawse = evalOldHull(0.92, 0.84, -1);
  return v3(hawse.x - 0.2, hawse.y, hawse.z + 0.1);
}

/**
 * Builds one contiguous section [uMin, uMax] of the wooden galleon with:
 * - Curved keel/keelson & dense curved double-sawn oak ribcage frames (staggered snapped tips!)
 * - 22 discrete curved individual horizontal planking strakes with splintered broken ends
 * - 3 thick protruding dark wales (rubbing strakes)
 * - Recessed gunports with hinged lids & cast-iron cannons
 * - Cambered decks, exposed curved deck beams, hanging knees, and hold cargo
 */
function buildOldHullSection(
  b: MeshBatcher,
  pal: OldPalette,
  uMin: number,
  uMax: number,
  decayZones: DecayZone[],
  variant: EnvironmentVariant,
  splitStart?: number,
  splitEnd?: number
): void {
  const rng = createRng(variant === 'ocean' ? 6011 : 1811);
  const pp = getPropPalette(variant);

  // Gunport positions along main gun deck (u centers)
  const gunPortsU = [0.20, 0.28, 0.36, 0.44, 0.52, 0.60, 0.68, 0.76];
  const isGunPort = (u: number, v: number): boolean => {
    if (v < 0.63 || v > 0.745) return false;
    for (const gu of gunPortsU) {
      if (Math.abs(u - gu) < 0.019) return true;
    }
    return false;
  };

  // Heavy sweeping keel & keelson spine
  const kPts: THREE.Vector3[] = [];
  const kU0 = Math.max(0.01, uMin);
  const kU1 = Math.min(0.99, uMax);
  for (let i = 0; i <= 24; i++) {
    const p = evalOldHull(lerp(kU0, kU1, i / 24), 0.0, 1);
    kPts.push(v3(0, p.y - 0.05, p.z));
  }
  b.addCurvedBeam(pal.oakDark, kPts, 0.46, 0.62);
  b.addCurvedBeam(pal.rib, kPts.map((p) => v3(0, p.y + 0.52, p.z)), 0.38, 0.42);

  for (const side of [-1, 1] as const) {
    // --- 48 Dense Thick Curved Double-Sawn Oak Ribs (the unmistakable shipwreck ribcage!) ---
    const ribStep = 0.70 / LEN;
    let ribIdx = 0;
    for (let u = Math.max(0.03, uMin + 0.008); u <= Math.min(0.97, uMax - 0.008); u += ribStep) {
      ribIdx++;
      if (splitStart !== undefined && u < splitStart - 0.008) continue;
      if (splitEnd !== undefined && u > splitEnd + 0.008) continue;
      if (inRaceTunnelCore(u, decayZones, 0.80)) continue;
      const inUpperDecay = inDecayZone(u, 0.88, side, decayZones);
      const inMidDecay = inDecayZone(u, 0.58, side, decayZones);
      // Staggered dramatic jagged snapped rib heights in decay zones!
      let maxV = 1.0;
      let snapped = false;
      if (inUpperDecay) {
        if (inMidDecay && rng() < 0.22) {
          maxV = lerp(0.28, 0.56, rng());
          snapped = true;
        } else {
          maxV = lerp(0.62, 0.99, Math.pow(rng(), 0.75));
          snapped = maxV < 0.96;
        }
      }
      const rPts: THREE.Vector3[] = [];
      const segs = 12;
      const lean = snapped ? (rng() - 0.5) * 0.14 : 0;
      for (let k = 0; k <= segs; k++) {
        const v = (k / segs) * maxV;
        const p = evalOldHull(u, v, side);
        rPts.push(v3(p.x - side * 0.14 + lean * v * v, p.y + (v < 0.12 ? 0.18 : 0), p.z + lean * 0.5 * v));
      }
      const ribMat = ribIdx % 4 === 0 ? pal.oakDark : pal.rib;
      b.addCurvedBeam(
        ribMat,
        rPts,
        (t) => lerp(0.24, 0.17, t),
        (t) => lerp(0.30, 0.20, t),
        undefined,
        false,
        true,
        snapped ? pal.splinter : pal.oakDark,
        false,
        snapped
      );
    }

    // --- 22 Discrete Curved Individual Horizontal Timber Planking Strakes! ---
    const strakes = 21;
    const sampleN = Math.max(18, Math.round((uMax - uMin) * 92));
    for (let s = 0; s < strakes; s++) {
      const vMid = (s + 0.5) / strakes;
      const isWale = s === 9 || s === 11 || s === 16; // iconic protruding dark rubbing strakes!
      const isTrimStrake = s === 19 || s === 20;
      const thick = isWale ? 0.22 : 0.12;
      // Tighter caulking height along sharply curving lower bilge so intact bottom never shows thin slits
      const baseH = (1 / strakes) * (vMid < 0.38 ? 1.18 : 0.92);
      const strakeJaggedOffset = (rng() - 0.5) * 0.036; // planks break at different staggered lengths!

      let runPts: THREE.Vector3[] = [];
      let runUps: THREE.Vector3[] = [];
      const flushRun = (brokenStart: boolean, brokenEnd: boolean) => {
        if (runPts.length >= 2) {
          const mat = isWale
            ? pal.oakDark
            : isTrimStrake
              ? pal.trim
              : (s * 7 + Math.round(runPts[0].z)) % 3 === 0
                ? pal.oakB
                : pal.oakA;
          b.addCurvedBeam(
            mat,
            runPts,
            thick,
            (t) => {
              const p = runPts[Math.min(runPts.length - 1, Math.floor(t * (runPts.length - 1)))];
              const uEst = clamp(p.z / LEN + 0.5, 0, 1);
              return oldSheerY(uEst) * baseH * (isWale ? 1.18 : 1.0);
            },
            runUps,
            true,
            true,
            brokenStart || brokenEnd ? pal.splinter : pal.oakDark,
            brokenStart,
            brokenEnd
          );
        }
        runPts = [];
        runUps = [];
      };

      let wasBroken = false;
      for (let i = 0; i <= sampleN; i++) {
        const u = lerp(uMin, uMax, i / sampleN);
        const uTest = clamp(u + strakeJaggedOffset, 0, 1);
        const cutBySplitStart = splitStart !== undefined && u < oldSplitU(vMid, side, splitStart) + strakeJaggedOffset * 0.8;
        const cutBySplitEnd = splitEnd !== undefined && u > oldSplitU(vMid, side, splitEnd) + strakeJaggedOffset * 0.8;
        const missing =
          cutBySplitStart ||
          cutBySplitEnd ||
          inDecayZone(uTest, vMid, side, decayZones) ||
          isGunPort(u, vMid);

        if (missing) {
          if (runPts.length >= 2) flushRun(wasBroken, !isGunPort(u, vMid));
          else { runPts = []; runUps = []; }
          wasBroken = !isGunPort(u, vMid);
        } else {
          const p = evalOldHull(u, vMid, side);
          const pUp = evalOldHull(u, Math.min(1, vMid + 0.03), side);
          const pDn = evalOldHull(u, Math.max(0, vMid - 0.03), side);
          const up = v3(pUp.x - pDn.x, pUp.y - pDn.y, pUp.z - pDn.z).normalize();
          // Outer normal points roughly (up x tang), offset plank outside ribs
          const out = isWale ? 0.08 : 0.0;
          runPts.push(v3(p.x + side * out, p.y, p.z));
          runUps.push(up);
        }
      }
      flushRun(wasBroken, false);
    }

    // --- Gunport Framed Surrounds, Hinged Port Lids & Protruding Cast-Iron Cannons ---
    for (let gi = 0; gi < gunPortsU.length; gi++) {
      const gu = gunPortsU[gi];
      if (gu < uMin + 0.02 || gu > uMax - 0.02) continue;
      if (splitStart !== undefined && gu < splitStart + 0.02) continue;
      if (splitEnd !== undefined && gu > splitEnd - 0.02) continue;
      if (inDecayZone(gu, 0.69, side, decayZones)) continue;
      const p = evalOldHull(gu, 0.688, side);
      const pPrev = evalOldHull(Math.max(0.01, gu - 0.015), 0.688, side);
      const pNext = evalOldHull(Math.min(0.99, gu + 0.015), 0.688, side);
      const hullYaw = Math.atan2(pNext.x - pPrev.x, pNext.z - pPrev.z);
      const pw = 0.78, ph = 0.72;
      b.pushTransform([p.x + side * 0.04, p.y, p.z], [0, hullYaw + side * Math.PI * 0.5, 0]);
      // Framed dark gunport backing & surround
      b.addBox(pal.voidMat, pw * 0.92, ph * 0.92, 0.14);
      b.addBox(pal.oakDark, pw + 0.14, 0.10, 0.18, 0, ph * 0.5, 0);
      b.addBox(pal.oakDark, pw + 0.14, 0.10, 0.18, 0, -ph * 0.5, 0);
      b.addBox(pal.oakDark, 0.10, ph, 0.18, -pw * 0.5, 0, 0);
      b.addBox(pal.oakDark, 0.10, ph, 0.18, pw * 0.5, 0, 0);
      // Hinged port lid (some propped open, some hanging askew!)
      if ((gi + (side > 0 ? 1 : 0)) % 3 !== 0) {
        const lidPitch = gi % 2 === 0 ? -1.28 : -0.35;
        const lidRoll = gi === 2 ? 0.34 : 0; // crooked broken hinge!
        b.pushTransform([0, ph * 0.5, 0.08], [lidPitch, 0, lidRoll]);
        b.addBox(pal.oakA, pw * 0.94, ph * 0.92, 0.075, 0, -ph * 0.46, 0);
        b.addBox(pal.ironRust, 0.06, ph * 0.75, 0.10, -pw * 0.28, -ph * 0.40, 0.02);
        b.addBox(pal.ironRust, 0.06, ph * 0.75, 0.10, pw * 0.28, -ph * 0.40, 0.02);
        b.popMatrix();
      }
      // Run-out cast-iron naval cannon muzzle poking through intact gunports!
      if (gi % 2 === 0) {
        b.pushTransform([0, -0.08, -0.32], [0.02, 0, 0]);
        addCannonBarrel(b, pp, 0.76, 10);
        b.popMatrix();
      }
      b.popMatrix();
    }

    // Channels (chainwales), paired 3-hole deadeyes & laced lanyards are built in addShroudAndRatlineWeb!
  }

  // --- Curved Transverse Deck Beams & Hanging Knees (exposed inside collapsed deck holes!) ---
  for (let u = Math.max(0.06, uMin + 0.015); u <= Math.min(0.94, uMax - 0.015); u += 1.48 / LEN) {
    if (splitStart !== undefined && u < splitStart + 0.01) continue;
    if (splitEnd !== undefined && u > splitEnd - 0.01) continue;
    const dy = oldDeckLevelY(u);
    const sheer = oldSheerY(u);
    const vEst = clamp((dy - 0.28) / (sheer - 0.28), 0.2, 0.96);
    const pS = evalOldHull(u, vEst, -1);
    const pP = evalOldHull(u, vEst, 1);
    const brokenMid = u > 0.38 && u < 0.68 && rng() < 0.38;
    if (brokenMid) {
      b.addCurvedBeam(pal.rib, [
        v3(pS.x + 0.2, dy - 0.12, pS.z),
        v3(pS.x * 0.35, dy - 0.02, pS.z),
      ], 0.22, 0.24, undefined, true, true, pal.splinter, false, true);
      b.addCurvedBeam(pal.rib, [
        v3(pP.x - 0.2, dy - 0.12, pP.z),
        v3(pP.x * 0.25, dy - 0.18, pP.z),
      ], 0.22, 0.24, undefined, true, true, pal.splinter, false, true);
    } else {
      const bPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 6; k++) {
        const f = lerp(-1, 1, k / 6);
        bPts.push(v3(lerp(pS.x + 0.18, pP.x - 0.18, k / 6), dy - 0.12 + (1 - f * f) * 0.22, pP.z));
      }
      b.addCurvedBeam(pal.rib, bPts, 0.22, 0.24);
    }
  }

  // --- Cambered Stepped Planked Decks (with ragged collapsed breach holes into hold!) ---
  const dNu = Math.max(12, Math.round((uMax - uMin) * 56));
  const dNx = 10;
  const dPts: Vec3[][] = [];
  for (let i = 0; i <= dNu; i++) {
    const u = lerp(uMin, uMax, i / dNu);
    const dy = oldDeckLevelY(u);
    const vEst = clamp((dy - 0.28) / (oldSheerY(u) - 0.28), 0.2, 0.96);
    const pS = evalOldHull(u, vEst, -1);
    const pP = evalOldHull(u, vEst, 1);
    const row: Vec3[] = [];
    for (let j = 0; j <= dNx; j++) {
      const f = lerp(-1, 1, j / dNx);
      row.push({ x: lerp(pS.x * 0.92, pP.x * 0.92, j / dNx), y: dy + (1 - f * f) * 0.22, z: pP.z });
    }
    dPts.push(row);
  }
  b.addThickShellGrid(
    dPts,
    0.11,
    (i, j) => {
      const u = lerp(uMin, uMax, (i + 0.5) / dNu);
      const f = lerp(-1, 1, (j + 0.5) / dNx);
      if (splitStart !== undefined && u < splitStart + 0.015) return false;
      if (splitEnd !== undefined && u > splitEnd - 0.015) return false;
      // Open waist cargo hatch hole
      if (u > 0.54 && u < 0.68 && Math.abs(f) < 0.42) return false;
      // Ragged collapsed waist breach letting you peer straight down into the ribbed hold!
      const n = noise2D(u * 18, f * 7.5, variant === 'ocean' ? 921 : 421);
      if (u > 0.36 && u < 0.72 && f > -0.25 && n > 0.08) return false;
      if (u > 0.19 && u < 0.32 && f > 0.15 && n > 0.35) return false;
      return true;
    },
    (_, j) => (j % 4 === 0 ? pal.oakB : (j % 3 === 1 ? pal.oakA : pal.deck)),
    pal.oakDark,
    pal.splinter,
    false
  );

  // Dark inner hold floor/ceiling + tumbled cargo barrels & crates
  const hU0 = Math.max(0.24, uMin + 0.03);
  const hU1 = Math.min(0.78, uMax - 0.03);
  if (hU1 > hU0 + 0.06) {
    const hz = ((hU0 + hU1) * 0.5 - 0.5) * LEN;
    b.addBox(pal.oakDark, 4.4, 0.2, (hU1 - hU0) * LEN, 0, 1.35, hz);
    for (let k = 0; k < 5; k++) {
      const bu = lerp(hU0 + 0.03, hU1 - 0.03, rng());
      b.pushTransform([(rng() - 0.5) * 2.8, 1.48, (bu - 0.5) * LEN], [rng() * 0.8, rng() * 3, rng() * 1.4]);
      addBarrel(b, pp, 0.30, 0.88, 12);
      b.popMatrix();
    }
  }

  // --- Classic Deck Furniture & Turned-Baluster Break Railings ---
  // Quarterdeck helm wheel, binnacle & handrail break (u = 0.22..0.34)
  if (uMin <= 0.26 && uMax >= 0.24) {
    const qY = oldDeckLevelY(0.24) + 0.18;
    const qZ = (0.24 - 0.5) * LEN;
    b.pushTransform([0, qY, qZ], [0, 0, 0.06]);
    addHelmWheel(b, pp, 0.72);
    b.popMatrix();
    b.pushTransform([0, qY, qZ + 0.88]);
    b.addBox(pal.oakDark, 0.52, 0.96, 0.42, 0, 0.48, 0);
    b.addCylinder(pal.brass, 0.16, 0.18, 0.22, 8, 0, 1.06, 0);
    b.popMatrix();
    // Poop deck bulkhead & turned-baluster break rail at u=0.17
    if (uMin <= 0.18) {
      const pY = oldDeckLevelY(0.15) + 0.15;
      const pZ = (0.17 - 0.5) * LEN;
      const hw = evalOldHull(0.17, 0.86, 1).x * 0.86;
      for (let k = -4; k <= 4; k++) {
        if (k === 2) continue;
        b.addCylinder(pal.trim, 0.038, 0.052, 0.92, 6, (k / 4) * hw, pY + 0.46, pZ);
      }
      b.addBox(pal.trim, hw * 2.02, 0.10, 0.16, 0, pY + 0.94, pZ);
      // Bulkhead cabin wall beneath poop deck
      b.addBox(pal.oakA, hw * 1.96, 1.55, 0.22, 0, oldDeckLevelY(0.22) + 0.82, pZ + 0.18);
      b.addBox(pal.voidMat, 0.88, 1.38, 0.26, 0, oldDeckLevelY(0.22) + 0.74, pZ + 0.18);
    }
  }
  if (uMin <= 0.35 && uMax >= 0.33) {
    const qY = oldDeckLevelY(0.32) + 0.16;
    const qZ = (0.34 - 0.5) * LEN;
    const hw = evalOldHull(0.34, 0.84, 1).x * 0.88;
    for (let k = -5; k <= 5; k++) {
      if (k === 0 || k === -1) continue; // ladderway gap
      b.addCylinder(pal.trim, 0.038, 0.05, 0.88, 6, (k / 5) * hw, qY + 0.44, qZ);
    }
    b.addBox(pal.oakDark, hw * 0.9, 0.10, 0.15, -hw * 0.55, qY + 0.90, qZ);
    b.addBox(pal.oakDark, hw * 0.9, 0.10, 0.15, hw * 0.55, qY + 0.90, qZ);
  }

  // Waist capstan, smashed cargo grating, cannons on stepped carriages & coiled ropes
  if (uMin <= 0.45 && uMax >= 0.43) {
    b.pushTransform([0, oldDeckLevelY(0.44) + 0.20, (0.44 - 0.5) * LEN]);
    addCapstan(b, pp, 0.96);
    b.popMatrix();
  }
  if (uMin <= 0.68 && uMax >= 0.54) {
    const hy = oldMainDeckY(0.61) + 0.16;
    const hz = (0.61 - 0.5) * LEN;
    // Hatch coaming + partially smashed slatted grating
    b.addBox(pal.oakDark, 2.95, 0.34, 0.18, 0, hy + 0.14, hz - 2.15);
    b.addBox(pal.oakDark, 2.95, 0.34, 0.18, 0, hy + 0.14, hz + 2.15);
    b.addBox(pal.oakDark, 0.18, 0.34, 4.45, -1.42, hy + 0.14, hz);
    b.addBox(pal.oakDark, 0.18, 0.34, 4.45, 1.42, hy + 0.14, hz);
    for (let g = -4; g <= 0; g++) {
      b.addBox(pal.oakA, 2.75, 0.06, 0.14, 0, hy + 0.28, hz + g * 0.42);
    }
    // 2 intact-carriage naval cannons on the intact starboard waist side + knotted hemp breeching ropes!
    const rigPal = getRigPalette(variant);
    for (const [cu, side, yaw] of [[0.48, -1, -Math.PI * 0.5], [0.64, -1, -Math.PI * 0.42]] as const) {
      const cy = oldMainDeckY(cu) + 0.12;
      const cz = (cu - 0.5) * LEN;
      b.pushTransform([side * 2.15, cy, cz], [0, yaw, 0]);
      addNavalCannon(b, pp, 0.88, true);
      b.popMatrix();
      // Heavy knotted breeching rope looping around cannon cascabel back to twin hull ringbolts
      const hullA = evalOldHull(cu - 0.025, 0.72, side);
      const hullB = evalOldHull(cu + 0.025, 0.72, side);
      const casc = v3(side * 1.15, cy + 0.56, cz);
      b.addTube(rigPal.standing, solveVerletRope(v3(hullA.x - side * 0.2, cy + 0.55, hullA.z), casc, 1.08, 8, { floorY: cy + 0.1 }), 0.036, 4);
      b.addTube(rigPal.standing, solveVerletRope(casc, v3(hullB.x - side * 0.2, cy + 0.55, hullB.z), 1.08, 8, { floorY: cy + 0.1 }), 0.036, 4);
      addTrefoilKnot(b, rigPal.knot, casc, 0.04, 0.95, 14, 3);
    }
    // Cannonball pile & crates
    b.pushTransform([-2.4, oldMainDeckY(0.56) + 0.14, (0.56 - 0.5) * LEN]);
    addCannonballPile(b, pp);
    b.popMatrix();
    b.pushTransform([1.85, oldMainDeckY(0.46) + 0.12, (0.46 - 0.5) * LEN], [0.1, 0.4, -0.25]);
    addCrate(b, pp, 0.92, 0.72, 0.78, true);
    b.popMatrix();
  }

  // Forecastle break belfry with bronze bell & coiled anchor hawser
  if (uMin <= 0.79 && uMax >= 0.77) {
    const fY = oldDeckLevelY(0.79) + 0.18;
    const fZ = (0.78 - 0.5) * LEN;
    b.pushTransform([0, fY, fZ]);
    addBelfry(b, pp, 1.02);
    b.popMatrix();
    b.pushTransform([-1.25, fY, fZ + 1.85]);
    addCoiledRope(b, pal.rope, 0.68, 4.0, 0.055);
    b.popMatrix();
  }

  // Ocean marine fouling directly on the exposed oak ribs & beams
  if (variant === 'ocean') {
    for (let k = 0; k < 22; k++) {
      const u = lerp(Math.max(0.08, uMin + 0.02), Math.min(0.94, uMax - 0.02), rng());
      const v = lerp(0.48, 0.96, rng());
      const side: 1 | -1 = rng() > 0.5 ? 1 : -1;
      const p = evalOldHull(u, v, side);
      b.pushTransform([p.x + side * 0.08, p.y, p.z], [0, rng() * Math.PI * 2, side * -1.2]);
      addBarnacleCluster(b, 5100 + k * 41, 0.55 + rng() * 0.65, 6);
      b.popMatrix();
    }
    for (let k = 0; k < 15; k++) {
      const u = lerp(Math.max(0.10, uMin + 0.02), Math.min(0.90, uMax - 0.02), rng());
      const side: 1 | -1 = rng() > 0.5 ? 1 : -1;
      const p = evalOldHull(u, 0.94, side);
      b.pushTransform([p.x * 0.85, p.y - 0.1, p.z], [0, rng() * Math.PI * 2, side * -0.25]);
      const pick = k % 4;
      if (pick === 0) addStaghornCoral(b, 5300 + k * 31, 0.72 + rng() * 0.7, k % 2 === 0);
      else if (pick === 1) addSeaFan(b, 5500 + k * 37, 0.85 + rng() * 0.75);
      else if (pick === 2) addTableCoral(b, 5700 + k * 43, 0.65 + rng() * 0.6);
      else addTubeSponge(b, 5900 + k * 47, 0.7 + rng() * 0.65);
      b.popMatrix();
    }
  }
}

interface MastAnchors {
  mastHead: THREE.Vector3;
  mastCap: THREE.Vector3;
  mastBase: THREE.Vector3;
  mastAxis: THREE.Vector3;
  pinRail: THREE.Vector3;
  rBot: number;
  yardPort?: THREE.Vector3;
  yardStbd?: THREE.Vector3;
  sailClewPort?: THREE.Vector3;
  sailClewStbd?: THREE.Vector3;
}

/**
 * Builds a snapped tapering mast with alternating iron hoops & helical rope woolding bands,
 * optional fighting top, crooked yard lashed with parrel sling & sail robands, fife belaying
 * pinrail with coiled ropes, and Verlet-simulated shroud & knotted ratline webs with paired
 * 3-hole deadeyes and laced lanyards.
 */
function addGalleonMast(
  b: MeshBatcher,
  pal: OldPalette,
  rigPal: RigPalette,
  u: number,
  height: number,
  rBot: number,
  rTop: number,
  rake: number,
  topH: number | null,
  yardCfg: { y: number; len: number; roll: number; yaw: number; withSail?: boolean } | null,
  shroudSpan: number,
  seed: number,
  gravity: THREE.Vector3,
  wind: THREE.Vector3,
  dyn: DynamicRopeBuilder,
  skipPortChannel = false
): MastAnchors {
  const z = (u - 0.5) * LEN;
  const baseY = 1.65;
  const deckY = oldDeckLevelY(u);
  const fullH = height + (deckY - baseY);
  const mastAxis = v3(0, Math.cos(rake), -Math.sin(rake)).normalize();

  b.pushTransform([0, baseY, z], [-rake, 0, 0]);
  b.addSplinteredMast(pal.mast, pal.splinter, rBot, rTop, fullH, 14, true, false, seed);
  // Alternating iron bands & raised multi-turn helical rope woolding bindings around lower mast
  for (let w = 1; w <= 5; w++) {
    const wy = (deckY - baseY) + w * 2.1;
    if (wy > fullH - 0.8) break;
    const wr = lerp(rBot, rTop, wy / fullH);
    if (w % 2 === 1) {
      b.addCylinder(pal.ironRust, wr + 0.025, wr + 0.025, 0.14, 12, 0, wy, 0);
    } else {
      addSparCloveHitch(b, rigPal.standing, v3(0, wy, 0), v3(0, 1, 0), wr, 0.026, 3.5, false, undefined, 4);
    }
  }
  if (topH !== null) {
    const ty = (deckY - baseY) + topH;
    b.pushTransform([0, ty, 0]);
    addFightingTop(b, pal, rBot * 3.85);
    b.popMatrix();
  }

  let yardPort: THREE.Vector3 | undefined;
  let yardStbd: THREE.Vector3 | undefined;
  let sailClewPort: THREE.Vector3 | undefined;
  let sailClewStbd: THREE.Vector3 | undefined;

  if (yardCfg) {
    const yy = (deckY - baseY) + yardCfg.y;
    const halfY = yardCfg.len * 0.5;
    const halfLeft = halfY * 0.92;
    const yMat = new THREE.Matrix4().compose(v3(0, baseY, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-rake, 0, 0)), v3(1, 1, 1));
    const localYMat = new THREE.Matrix4().compose(v3(0, yy, rBot + 0.18), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yardCfg.yaw, yardCfg.roll)), v3(1, 1, 1));
    const yardWorld = new THREE.Matrix4().multiplyMatrices(yMat, localYMat);

    // Heavy rope sling / parrel truss wrapping the yard center tightly to the mast!
    const mastYr = lerp(rBot, rTop, yy / fullH);
    addSparCloveHitch(b, rigPal.standing, v3(0, yy, 0.06), v3(0, 1, 0), mastYr + 0.08, 0.042, 3.5, true, v3(0, -1, 0), 4);
    addSparCloveHitch(b, rigPal.knot, v3(0, yy + 0.08, rBot + 0.14), v3(1, 0, 0), rBot * 0.44, 0.032, 3.0, false, undefined, 4);

    b.pushTransform([0, yy, rBot + 0.18], [0, yardCfg.yaw, yardCfg.roll]);
    b.pushTransform([0, 0, 0], [0, 0, -Math.PI * 0.5]);
    b.addSplinteredMast(pal.mast, pal.splinter, rBot * 0.44, rBot * 0.18, halfY, 9, false, false, seed + 3);
    b.popMatrix();
    b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
    b.addSplinteredMast(pal.mast, pal.splinter, rBot * 0.44, rBot * 0.19, halfLeft, 9, true, false, seed + 9);
    b.popMatrix();

    // Clove-hitch yardarm collars + lift/brace pulley blocks near both tips
    const pTipL = v3(halfY * 0.90, 0, 0);
    const sTipL = v3(-halfLeft * 0.88, 0, 0);
    addSparCloveHitch(b, rigPal.knot, pTipL, v3(1, 0, 0), rBot * 0.21, 0.024, 2.5, true, v3(0, -1, 0), 4);
    addSparCloveHitch(b, rigPal.knot, sTipL, v3(1, 0, 0), rBot * 0.21, 0.024, 2.5, true, v3(0, -1, 0), 4);
    addPulleyBlock(b, rigPal, pTipL.clone().add(v3(0, 0.14, 0)), v3(-0.3, 1, 0), 0.20, false);
    addPulleyBlock(b, rigPal, sTipL.clone().add(v3(0, 0.14, 0)), v3(0.3, 1, 0), 0.20, false);

    yardPort = pTipL.clone().applyMatrix4(yardWorld);
    yardStbd = sTipL.clone().applyMatrix4(yardWorld);

    if (yardCfg.withSail) {
      const sailW = yardCfg.len * 0.86;
      const sailDrop = 5.2;
      // Head bolt-rope running along yard + evenly spaced knotted roband lashings tying the sail to the yard!
      b.addTube(rigPal.running, [v3(-sailW * 0.48, -0.14, 0.14), v3(sailW * 0.48, -0.14, 0.14)], 0.026, 4);
      addRobandLashings(
        b,
        rigPal.knot,
        v3(-sailW * 0.46, 0, 0),
        v3(sailW * 0.46, 0, 0),
        rBot * 0.30,
        rBot * 0.30,
        0.020,
        11
      );
      b.pushTransform([0, -0.18, 0.16], [0.12, 0, 0]);
      addTatteredSail(b, pal.sail, sailW, sailDrop, seed + 17);
      b.popMatrix();
      // Approximate lower clew attachment corners (knotted clewline/sheet points)
      sailClewPort = v3(sailW * 0.44, -sailDrop * 0.56, 0.55).applyMatrix4(yardWorld);
      sailClewStbd = v3(-sailW * 0.44, -sailDrop * 0.56, 0.55).applyMatrix4(yardWorld);
      addTrefoilKnot(b, rigPal.knot, v3(sailW * 0.44, -sailDrop * 0.56, 0.55), 0.036, 1.0, 14, 3);
      addTrefoilKnot(b, rigPal.knot, v3(-sailW * 0.44, -sailDrop * 0.56, 0.55), 0.036, 1.0, 14, 3);
    }
    b.popMatrix();
  }
  b.popMatrix();

  // Fife belaying pinrail with turned pins, figure-eight wraps & hanging coils just aft of mast base + Flemish coil!
  const pinRail = v3(0, deckY + 0.92, z - rBot - 0.82);
  addBelayingPinRail(b, rigPal, pinRail, 0, Math.min(2.1, rBot * 4.4), 5, seed);
  addFlemishCoil(b, rigPal.running, v3(-rBot - 0.88, deckY + 0.16, z - 0.35), 0.52, 0.030, 4.2, seed * 0.4);
  // Horned cleats bolted on inner starboard/port bulwark abreast mast
  const stbdBul = evalOldHull(u, 0.88, -1);
  addCleatBelayed(b, rigPal, v3(stbdBul.x + 0.24, deckY + 0.65, z), [0, 0, -Math.PI * 0.5], 1.15, true, true);

  const attachH = topH !== null ? deckY + topH - 0.14 : deckY + height * 0.72;
  const attachZ = z - Math.sin(rake) * (attachH - baseY);
  const mastHead = v3(0, attachH, attachZ);
  const capH = Math.min(baseY + fullH - 0.45, attachH + 2.6);
  const capZ = z - Math.sin(rake) * (capH - baseY);
  const mastCap = v3(0, capH, capZ);
  const mastBase = v3(0, deckY + 1.35, z);

  // Yardarm lifts running from mast cap down to both yardarm tips (with natural sag & cap clove hitch!)
  if (yardPort && yardStbd) {
    const capR = lerp(rBot, rTop, (capH - baseY) / fullH);
    addSparCloveHitch(b, rigPal.knot, mastCap, mastAxis, capR, 0.028, 3.0, false, undefined, 4);
    b.addTube(rigPal.running, solveVerletRope(mastCap.clone().add(v3(0.22, 0, 0)), yardPort, 1.03, 10, { gravity, wind, iterations: 24 }), 0.026, 4);
    b.addTube(rigPal.running, solveVerletRope(mastCap.clone().add(v3(-0.22, 0, 0)), yardStbd, 1.035, 10, { gravity, wind, iterations: 24 }), 0.026, 4);
  }

  // Verlet-simulated shroud & knotted ratline webs with paired 3-hole deadeyes & laced lanyards!
  for (const side of [-1, 1] as const) {
    if (side === 1 && skipPortChannel) {
      // Torn-away decayed port channel: 2 snapped shrouds dangle dynamically from the masthead!
      for (let s = 0; s < 2; s++) {
        dyn.addDangling(rigPal.standing, mastHead.clone().add(v3(rBot * 0.6, -0.15, (s - 0.5) * 0.35)), height * (0.58 + s * 0.16), 0.038, 12, {
          gravity,
          wind,
          floorY: deckY + 0.25,
          seed: seed + s * 41,
          swayAmp: 0.28,
        });
      }
      continue;
    }
    const chanP = evalOldHull(u - 0.025, 0.80, side);
    addShroudAndRatlineWeb(b, rigPal, {
      mastHead,
      mastRadius: rBot,
      mastAxis,
      channelCenter: v3(chanP.x + side * 0.44, chanP.y, chanP.z),
      hullSide: side,
      shroudSpan,
      shroudCount: shroudSpan > 3.6 ? 5 : 4,
      shroudRadius: rBot > 0.38 ? 0.042 : 0.036,
      ratlineRungs: topH && topH > 9 ? 13 : 9,
      snappedIndices: side === 1 ? [2] : [],
      gravity,
      wind,
      deckY: deckY + 0.25,
      deadeyeScale: rBot > 0.38 ? 1.02 : 0.88,
      seed: seed + (side > 0 ? 17 : 53),
      dynamicCollector: dyn,
    });
  }

  return { mastHead, mastCap, mastBase, mastAxis, pinRail, rBot, yardPort, yardStbd, sailClewPort, sailClewStbd };
}

/**
 * Helper adding a heavy standing stay with a real stay-mouse eye collar at the masthead,
 * Verlet catenary sag (optional subtle dynamic sway), and a clove-hitch knot at the lower anchor.
 */
function addKnottedStay(
  b: MeshBatcher,
  dyn: DynamicRopeBuilder,
  rigPal: RigPalette,
  mastHead: THREE.Vector3,
  mastAxis: THREE.Vector3,
  mastR: number,
  target: THREE.Vector3,
  targetAxis: THREE.Vector3,
  targetR: number,
  ropeR: number,
  slack: number,
  gravity: THREE.Vector3,
  wind: THREE.Vector3,
  swayAmp: number,
  seed: number
): void {
  const dirHint = new THREE.Vector3().subVectors(target, mastHead);
  const mouseNose = addStayMouseCollar(b, rigPal, mastHead, mastAxis, mastR * 0.76, dirHint, ropeR);
  addSparCloveHitch(b, rigPal.standing, target, targetAxis, targetR, ropeR * 0.92, 3.0, true, gravity, 4);
  addSeizingWrap(b, rigPal.knot, target.clone().addScaledVector(dirHint.clone().normalize(), -targetR - 0.18), dirHint, ropeR * 0.98, ropeR * 0.35, 3);
  if (swayAmp > 0) {
    dyn.addCatenary(rigPal.standing, mouseNose, target, slack, ropeR, 20, { gravity, wind, swayAmp, seed });
  } else {
    b.addTube(rigPal.standing, solveVerletRope(mouseNose, target, slack, 20, { gravity, wind }), ropeR, 5, true, true);
  }
}

/**
 * Builds the 34m hero 18th-Century Three-Masted Wooden Galleon / Frigate with full
 * physics-simulated rigging (Verlet-sagged stays, shrouds & ratlines, paired 3-hole
 * deadeyes & laced lanyards, stay-mouse eye collars, clove-hitch & trefoil knots,
 * crisscross bowsprit gammoning, pulley block tackles, robands, belaying pinrails,
 * figure-eight cleats, Flemish coils, and live wind/current swaying dynamic ropes).
 */
export function buildOldGalleon(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  split: boolean,
  gravity: THREE.Vector3 = v3(0, -1, 0),
  damage: DamageConfig = DEFAULT_DAMAGE
): OldShipResult {
  const pal = getOldPalette(variant);
  const rigPal = getRigPalette(variant);
  const grav = gravity.clone().normalize();
  const wind = variant === 'ocean' ? v3(0.08, 0.01, -0.04) : v3(0.10, 0, 0.05);
  const root = new THREE.Group();
  root.name = variant === 'ocean' ? 'OldFrigate_HMS_Meridian' : 'OldGalleon_San_Aurelio';
  const animated: AnimatedRig[] = [];

  // Seed-driven procedural decay + wide unobstructed port-to-starboard waist drive-through tunnel (u=0.61)!
  const decayZones: DecayZone[] = generateShipDamage(
    `galleon-${variant}`,
    damage,
    { u: 0.61, v: 0.50, ru: 0.125, rv: 0.44, uJitter: 0.012 },
    3
  );
  const tun = decayZones[0];
  const tunZ = (tun.u - 0.5) * LEN;

  const spritAxis = v3(0, Math.sin(0.47), Math.cos(0.47)).normalize();
  const spritBase = v3(0, oldSheerY(0.93) - 0.65, (0.93 - 0.5) * LEN);

  if (split) {
    const breakU = 0.41;
    // --- Stern Half (u: 0 .. 0.43) ---
    const sB = new MeshBatcher();
    const sDyn = new DynamicRopeBuilder(variant);
    buildOldHullSection(sB, pal, 0.0, breakU + 0.04, decayZones, variant, undefined, breakU);
    buildOrnateStern(sB, pal, variant);
    const mizzen = addGalleonMast(sB, pal, rigPal, 0.21, 9.2, 0.30, 0.18, 0.08, 6.2, null, 2.8, 101, grav, wind, sDyn);
    // Snapped mizzen stay draping down into the midship break with real sway!
    const snapMiz = sDyn.addDangling(rigPal.standing, mizzen.mastHead.clone().add(v3(0, -0.1, 0.45)), 8.6, 0.044, 14, {
      gravity: grav, wind, floorY: oldMainDeckY(0.32) + 0.15, seed: 12, swayAmp: 0.24,
    });
    addFrayedRopeEnd(sB, rigPal.running, snapMiz[snapMiz.length - 1], v3(0, -1, 0.4), 0.044, 3);
    const sternGroup = new THREE.Group();
    sternGroup.name = 'Frigate_SternSection';
    sternGroup.add(sB.build('Frigate_SternHullAndMizzen', mats));
    const sDynBuilt = sDyn.build('Frigate_SternDynamicRopes', mats);
    sternGroup.add(sDynBuilt.group);
    animated.push(sDynBuilt.rig);
    root.add(sternGroup);

    // --- Bow & Midship Half (u: 0.41 .. 1.0) ---
    const bB = new MeshBatcher();
    const bDyn = new DynamicRopeBuilder(variant);
    buildOldHullSection(bB, pal, breakU, 1.0, decayZones, variant, breakU + 0.035, undefined);
    const bowHawse = buildOrnateBow(bB, pal, variant);
    const main = addGalleonMast(
      bB, pal, rigPal, 0.52, 16.5, 0.42, 0.22, 0.06, 11.4,
      { y: 10.6, len: 11.8, roll: 0.62, yaw: 0.34, withSail: true },
      4.2, 202, grav, wind, bDyn
    );
    const fore = addGalleonMast(
      bB, pal, rigPal, 0.77, 13.4, 0.36, 0.19, 0.03, 9.2,
      { y: 8.6, len: 9.2, roll: -0.42, yaw: -0.26, withSail: false },
      3.4, 303, grav, wind, bDyn
    );
    const spritFore = spritBase.clone().addScaledVector(spritAxis, 7.2);
    const spritJib = spritBase.clone().addScaledVector(spritAxis, 10.6);
    addKnottedStay(bB, bDyn, rigPal, main.mastHead, main.mastAxis, main.rBot, fore.mastBase, fore.mastAxis, fore.rBot, 0.056, 1.024, grav, wind, 0.14, 21);
    addKnottedStay(bB, bDyn, rigPal, fore.mastHead, fore.mastAxis, fore.rBot, spritFore, spritAxis, 0.26, 0.052, 1.028, grav, wind, 0.16, 33);
    addKnottedStay(bB, bDyn, rigPal, fore.mastCap, fore.mastAxis, fore.rBot * 0.75, spritJib, spritAxis, 0.21, 0.036, 1.032, grav, wind, 0.18, 44);
    addKnottedStay(bB, bDyn, rigPal, main.mastCap, main.mastAxis, main.rBot * 0.75, fore.mastHead, fore.mastAxis, fore.rBot * 0.85, 0.040, 1.030, grav, wind, 0.16, 55);
    // Dangling snapped main yard brace & clewlines
    if (main.yardPort) {
      bDyn.addDangling(rigPal.running, main.yardPort, 7.8, 0.028, 12, { gravity: grav, wind, floorY: oldMainDeckY(0.5) + 0.15, seed: 61, swayAmp: 0.30 });
    }
    if (main.yardStbd) {
      bDyn.addCatenary(rigPal.running, main.yardStbd, fore.pinRail.clone().add(v3(-0.6, 0, 0)), 1.12, 0.028, 12, { gravity: grav, wind, swayAmp: 0.15, seed: 62 });
    }
    bB.addBox(pal.deck, 7.2, 0.18, tun.ru * LEN * 1.85, 0, 0.42, tunZ);
    const bowGroup = new THREE.Group();
    bowGroup.name = 'Frigate_BowSection';
    bowGroup.add(bB.build('Frigate_BowHullAndMasts', mats));
    const bDynBuilt = bDyn.build('Frigate_BowDynamicRopes', mats);
    bowGroup.add(bDynBuilt.group);
    animated.push(bDynBuilt.rig);
    bowGroup.add(createBreakableDeckGap(
      mats, `frigate_waist_${variant}`, root.name,
      v3(0, oldMainDeckY(0.58) + 0.12, (0.58 - 0.5) * LEN), 3.4, 3.6, 'wood-planks', variant, 8350 + damage.seed
    ));
    bowGroup.userData.tunnelPortal = {
      id: `frigate_tunnel_${variant}`,
      ship: root.name,
      kind: 'tunnel',
      entry: [7.6, 0.70, tunZ],
      center: [0, 0.70, tunZ],
      exit: [-7.6, 0.70, tunZ],
      width: tun.ru * LEN * 1.75,
      height: 3.4,
    };
    root.add(bowGroup);

    return { group: root, bowGroup, sternGroup, bowHawse, animated };
  }

  // --- Continuous Desert Galleon ---
  const hullB = new MeshBatcher();
  const rigB = new MeshBatcher();
  const dyn = new DynamicRopeBuilder(variant);
  buildOldHullSection(hullB, pal, 0.0, 1.0, decayZones, variant);
  buildOrnateStern(hullB, pal, variant);
  const bowHawse = buildOrnateBow(hullB, pal, variant);

  const mizzen = addGalleonMast(rigB, pal, rigPal, 0.21, 9.8, 0.30, 0.18, 0.09, 6.4, null, 2.8, 111, grav, wind, dyn);
  const main = addGalleonMast(
    rigB, pal, rigPal, 0.50, 18.2, 0.44, 0.22, 0.06, 12.6,
    { y: 11.4, len: 12.8, roll: -0.58, yaw: 0.28, withSail: true },
    4.4, 222, grav, wind, dyn, true // port waist ribs are torn away -> dramatic dangling snapped shrouds!
  );
  const fore = addGalleonMast(
    rigB, pal, rigPal, 0.77, 13.8, 0.36, 0.19, 0.03, 9.6,
    { y: 8.8, len: 9.6, roll: 0.48, yaw: -0.35, withSail: false },
    3.4, 333, grav, wind, dyn
  );

  const spritFore = spritBase.clone().addScaledVector(spritAxis, 7.2);
  const spritJib = spritBase.clone().addScaledVector(spritAxis, 10.6);

  // Heavy standing stays with stay-mouse eye collars, exact catenary gravity sag, dynamic sway & clove-hitch terminations!
  addKnottedStay(rigB, dyn, rigPal, mizzen.mastHead, mizzen.mastAxis, mizzen.rBot, main.mastBase, main.mastAxis, main.rBot, 0.048, 1.022, grav, wind, 0.11, 11);
  addKnottedStay(rigB, dyn, rigPal, main.mastHead, main.mastAxis, main.rBot, fore.mastBase, fore.mastAxis, fore.rBot, 0.058, 1.024, grav, wind, 0.13, 22);
  addKnottedStay(rigB, dyn, rigPal, fore.mastHead, fore.mastAxis, fore.rBot, spritFore, spritAxis, 0.26, 0.052, 1.028, grav, wind, 0.15, 33);
  addKnottedStay(rigB, dyn, rigPal, fore.mastCap, fore.mastAxis, fore.rBot * 0.74, spritJib, spritAxis, 0.21, 0.036, 1.032, grav, wind, 0.17, 44);
  addKnottedStay(rigB, dyn, rigPal, main.mastCap, main.mastAxis, main.rBot * 0.74, fore.mastHead, fore.mastAxis, fore.rBot * 0.85, 0.042, 1.028, grav, wind, 0.14, 55);
  // Mizzen spring stay & main halyard block tackle down to main fife pinrail!
  addKnottedStay(rigB, dyn, rigPal, main.mastHead.clone().add(v3(0, -0.35, -0.1)), main.mastAxis, main.rBot, mizzen.mastCap, mizzen.mastAxis, mizzen.rBot * 0.78, 0.034, 1.026, grav, wind, 0.12, 66);
  addBlockAndTackle(rigB, rigPal, main.mastHead.clone().add(v3(0, -0.8, -0.62)), main.pinRail.clone().add(v3(0, 0.25, 0)), 0.26, 0.024, 3, 1.02, grav);

  // Running yard braces & sail clew sheets physically tying off to pinrails & cleats (with dynamic sway!)
  if (main.yardPort && main.yardStbd) {
    dyn.addCatenary(rigPal.running, main.yardStbd, mizzen.pinRail.clone().add(v3(-0.65, 0.15, 0)), 1.045, 0.028, 18, { gravity: grav, wind, swayAmp: 0.16, seed: 71 });
    dyn.addCatenary(rigPal.running, main.yardPort, mizzen.pinRail.clone().add(v3(0.65, 0.15, 0)), 1.055, 0.028, 18, { gravity: grav, wind, swayAmp: 0.18, seed: 72 });
  }
  if (fore.yardPort && fore.yardStbd) {
    dyn.addCatenary(rigPal.running, fore.yardStbd, main.pinRail.clone().add(v3(-0.72, 0.15, 0)), 1.045, 0.026, 18, { gravity: grav, wind, swayAmp: 0.14, seed: 73 });
    const snapFore = dyn.addDangling(rigPal.running, fore.yardPort, 8.2, 0.026, 14, { gravity: grav, wind, floorY: oldMainDeckY(0.72) + 0.18, seed: 74, swayAmp: 0.30 });
    addFrayedRopeEnd(rigB, rigPal.knot, snapFore[snapFore.length - 1], v3(0.2, -1, 0), 0.028, 9);
  }
  if (main.sailClewPort && main.sailClewStbd) {
    dyn.addCatenary(rigPal.running, main.sailClewStbd, v3(-2.6, oldMainDeckY(0.38) + 0.65, (0.38 - 0.5) * LEN), 1.065, 0.026, 18, { gravity: grav, wind, floorY: oldMainDeckY(0.42) + 0.15, swayAmp: 0.22, seed: 81 });
    const snapClew = dyn.addDangling(rigPal.running, main.sailClewPort, 5.4, 0.026, 12, { gravity: grav, wind, floorY: oldMainDeckY(0.48) + 0.15, seed: 82, swayAmp: 0.28 });
    addFrayedRopeEnd(rigB, rigPal.knot, snapClew[snapClew.length - 1], v3(0, -1, 0.2), 0.026, 15);
  }

  // Snapped dangling topmast stay draping into the waist
  const snapStay = dyn.addDangling(rigPal.standing, main.mastHead.clone().add(v3(0.4, -0.25, -0.5)), 11.4, 0.040, 16, {
    gravity: grav, wind, floorY: oldMainDeckY(0.45) + 0.18, seed: 91, swayAmp: 0.26,
  });
  addFrayedRopeEnd(rigB, rigPal.running, snapStay[snapStay.length - 1], v3(0.3, -1, -0.2), 0.040, 19);

  // Fallen snapped topmast spar leaning diagonally across the port waist (clove-hitch placed on EXACT spar axis!)
  const fPos = v3(1.6, oldMainDeckY(0.60) + 0.2, (0.60 - 0.5) * LEN);
  const fRot = new THREE.Euler(0.22, 0.45, -1.18);
  const fMat = new THREE.Matrix4().compose(fPos, new THREE.Quaternion().setFromEuler(fRot), v3(1, 1, 1));
  const fAxis = v3(0, 1, 0).applyEuler(fRot).normalize();
  rigB.pushTransform(fPos, [0.22, 0.45, -1.18]);
  rigB.addSplinteredMast(pal.mast, pal.splinter, 0.21, 0.11, 10.4, 10, true, true, 444);
  rigB.popMatrix();
  const fallenMid = v3(0, 3.8, 0).applyMatrix4(fMat);
  addSparCloveHitch(rigB, rigPal.knot, fallenMid, fAxis, lerp(0.21, 0.11, 3.8 / 10.4), 0.026, 3.0, true, grav, 4);
  rigB.addTube(rigPal.running, solveVerletRope(fallenMid, main.pinRail.clone().add(v3(0.8, 0, 0)), 1.07, 16, { gravity: grav, floorY: oldMainDeckY(0.55) + 0.15 }), 0.026, 4);

  hullB.addBox(pal.deck, 7.2, 0.18, tun.ru * LEN * 1.85, 0, 0.42, tunZ);
  root.add(hullB.build('Galleon_HullAndRibcage', mats));
  root.add(rigB.build('Galleon_MastsAndRigging', mats));
  const dynBuilt = dyn.build('Galleon_DynamicRopes', mats);
  root.add(dynBuilt.group);
  animated.push(dynBuilt.rig);
  // Breakable weathered oak plank bridge spanning the collapsed waist hatch gap!
  root.add(createBreakableDeckGap(
    mats, `galleon_waist_${variant}`, root.name,
    v3(0, oldMainDeckY(0.47) + 0.12, (0.47 - 0.5) * LEN), 3.6, 3.8, 'wood-planks', variant, 8300 + damage.seed
  ));
  root.userData.tunnelPortal = {
    id: `galleon_tunnel_${variant}`,
    ship: root.name,
    kind: 'tunnel',
    entry: [7.6, 0.70, tunZ],
    center: [0, 0.70, tunZ],
    exit: [-7.6, 0.70, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 3.4,
  };
  return { group: root, bowHawse, animated };
}

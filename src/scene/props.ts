import * as THREE from 'three';
import { MeshBatcher, v3, type Vec3 } from './geom';
import type { MaterialKey } from './materials';
import { clamp, createRng, lerp, smoothstep } from './rng';
import type { EnvironmentVariant } from './types';

export interface PropPalette {
  wood: MaterialKey;
  woodDark: MaterialKey;
  woodLight: MaterialKey;
  splinter: MaterialKey;
  iron: MaterialKey;
  ironRust: MaterialKey;
  brass: MaterialKey;
  rope: MaterialKey;
  carriage: MaterialKey;
  rustMid: MaterialKey;
  rustOrange: MaterialKey;
  superLight: MaterialKey;
  dark: MaterialKey;
  glass: MaterialKey;
}

export function getPropPalette(variant: EnvironmentVariant): PropPalette {
  if (variant === 'ocean') {
    return {
      wood: 'oak_wet_mid',
      woodDark: 'oak_wet_dark',
      woodLight: 'oak_wet_moss',
      splinter: 'oak_wet_rib',
      iron: 'iron_cast',
      ironRust: 'steel_rust_ocean',
      brass: 'bronze_verdigris',
      rope: 'rope_hemp_wet',
      carriage: 'steel_antifoul_ocean',
      rustMid: 'steel_rust_ocean',
      rustOrange: 'steel_rust_deep',
      superLight: 'steel_super_ocean',
      dark: 'interior_void',
      glass: 'glass_dark',
    };
  }
  return {
    wood: 'barrel_wood',
    woodDark: 'oak_dark',
    woodLight: 'oak_bleached',
    splinter: 'oak_splinter',
    iron: 'iron_cast',
    ironRust: 'iron_rusted',
    brass: 'brass_tarnished',
    rope: 'rope_hemp',
    carriage: 'carriage_red',
    rustMid: 'steel_rust_mid',
    rustOrange: 'steel_rust_orange',
    superLight: 'steel_super_cream',
    dark: 'interior_void',
    glass: 'glass_dark',
  };
}

/** Lathe-turned curved-belly wooden barrel with 4 raised iron hoops. Base at y=0. */
export function addBarrel(
  b: MeshBatcher,
  pal: PropPalette,
  radius = 0.28,
  height = 0.86,
  segs = 14
): void {
  const profile: Array<[number, number]> = [
    [radius * 0.78, 0],
    [radius * 0.84, height * 0.08],
    [radius * 0.96, height * 0.28],
    [radius * 1.0, height * 0.5],
    [radius * 0.96, height * 0.72],
    [radius * 0.84, height * 0.92],
    [radius * 0.78, height],
  ];
  b.addLathe(pal.wood, profile, segs, true, true);
  // 4 raised iron hoops
  const hoopFracs = [0.11, 0.30, 0.70, 0.89];
  for (const f of hoopFracs) {
    const belly = Math.sin(f * Math.PI);
    const hr = lerp(radius * 0.80, radius * 1.005, Math.pow(belly, 0.55)) + 0.011;
    b.addCylinder(pal.ironRust, hr, hr, 0.036, segs, 0, height * f, 0, true, true);
  }
}

/** Framed slatted wooden cargo crate with corner battens. Base at y=0. */
export function addCrate(
  b: MeshBatcher,
  pal: PropPalette,
  w = 0.95,
  h = 0.78,
  d = 0.82,
  damaged = false
): void {
  const cy = h * 0.5;
  b.addBox(damaged ? pal.dark : pal.woodDark, w * 0.90, h * 0.90, d * 0.90, 0, cy, 0);
  const frame = 0.075;
  // 4 corner vertical posts
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.addBox(pal.woodLight, frame, h, frame, sx * (w * 0.5 - frame * 0.4), cy, sz * (d * 0.5 - frame * 0.4));
    }
  }
  // Top & bottom rails
  for (const sy of [-1, 1]) {
    const ry = cy + sy * (h * 0.5 - frame * 0.4);
    for (const sz of [-1, 1]) {
      b.addBox(pal.wood, w, frame, frame, 0, ry, sz * (d * 0.5 - frame * 0.4));
    }
    for (const sx of [-1, 1]) {
      b.addBox(pal.wood, frame, frame, d, sx * (w * 0.5 - frame * 0.4), ry, 0);
    }
  }
  // Slats on front/back & sides
  const slats = 4;
  for (let i = 0; i < slats; i++) {
    const sy = lerp(frame * 1.1, h - frame * 1.1, i / (slats - 1));
    const sh = (h - frame * 2) / slats * 0.78;
    if (!(damaged && i === 2)) {
      b.addBox(pal.wood, w - frame * 0.8, sh, 0.032, 0, sy, d * 0.5 - 0.02);
    }
    b.addBox(pal.wood, w - frame * 0.8, sh, 0.032, 0, sy, -d * 0.5 + 0.02);
    b.addBox(pal.woodLight, 0.032, sh, d - frame * 0.8, w * 0.5 - 0.02, sy, 0);
    if (!(damaged && i === 1)) {
      b.addBox(pal.woodLight, 0.032, sh, d - frame * 0.8, -w * 0.5 + 0.02, sy, 0);
    }
  }
  // Top lid slats
  for (let i = 0; i < 4; i++) {
    if (damaged && i === 2) continue;
    const sz = lerp(-d * 0.36, d * 0.36, i / 3);
    b.addBox(pal.woodLight, w - 0.04, 0.032, d * 0.2, 0, h - 0.018, sz);
  }
}

/** 18th-century cast-iron naval cannon barrel (muzzle pointing +Z). Center at trunnions. */
export function addCannonBarrel(b: MeshBatcher, pal: PropPalette, scale = 1.0, segs = 14): void {
  const s = scale;
  // Lathe is along Y -> rotate +90deg around X so +Y becomes +Z
  const profile: Array<[number, number]> = [
    [0.01, -0.95 * s],
    [0.068 * s, -0.91 * s], // cascabel button
    [0.042 * s, -0.84 * s], // neck
    [0.165 * s, -0.78 * s], // breech cascabel ring
    [0.205 * s, -0.73 * s],
    [0.195 * s, -0.68 * s],
    [0.175 * s, -0.35 * s], // first reinforce
    [0.190 * s, -0.32 * s], // astragal ring
    [0.170 * s, -0.29 * s],
    [0.148 * s, 0.22 * s],  // second reinforce
    [0.162 * s, 0.25 * s],  // chase astragal
    [0.140 * s, 0.28 * s],
    [0.112 * s, 0.96 * s],  // chase taper
    [0.128 * s, 1.00 * s],  // neck ring
    [0.106 * s, 1.04 * s],
    [0.155 * s, 1.14 * s],  // muzzle swell
    [0.142 * s, 1.24 * s],  // muzzle lip
    [0.088 * s, 1.24 * s],  // bore rim
    [0.084 * s, 1.02 * s],  // recessed bore
  ];
  b.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  b.addLathe(pal.iron, profile, segs, false, true);
  b.popMatrix();
  // Trunnions along X
  b.pushTransform([0, -0.02 * s, -0.06 * s], [0, 0, Math.PI * 0.5]);
  b.addCylinder(pal.iron, 0.055 * s, 0.055 * s, 0.54 * s, 8);
  b.popMatrix();
}

/** Complete naval cannon mounted on a stepped 4-truck wooden carriage. Base at y=0, barrel points +Z. */
export function addNavalCannon(
  b: MeshBatcher,
  pal: PropPalette,
  scale = 1.0,
  withCarriage = true
): void {
  const s = scale;
  if (!withCarriage) {
    b.pushTransform([0, 0.16 * s, 0]);
    addCannonBarrel(b, pal, s);
    b.popMatrix();
    return;
  }
  // Base bed & axles
  b.addBox(pal.carriage, 0.62 * s, 0.09 * s, 1.26 * s, 0, 0.22 * s, -0.10 * s);
  b.addBox(pal.woodDark, 0.86 * s, 0.10 * s, 0.12 * s, 0, 0.16 * s, 0.34 * s);
  b.addBox(pal.woodDark, 0.90 * s, 0.10 * s, 0.12 * s, 0, 0.16 * s, -0.52 * s);
  // 4 wooden trucks (wheels)
  for (const sx of [-1, 1]) {
    for (const [z, r] of [[0.34, 0.155], [-0.52, 0.14]] as const) {
      b.pushTransform([sx * 0.42 * s, r * s, z * s], [0, 0, Math.PI * 0.5]);
      b.addCylinder(pal.woodDark, r * s, r * s, 0.09 * s, 12);
      b.addCylinder(pal.ironRust, r * 0.34 * s, r * 0.34 * s, 0.12 * s, 8);
      b.popMatrix();
    }
  }
  // Stepped side cheeks (4 tiers stepping down toward breech -Z)
  const steps = [
    { z: 0.24, len: 0.52, h: 0.44 },
    { z: -0.12, len: 0.28, h: 0.35 },
    { z: -0.38, len: 0.26, h: 0.26 },
    { z: -0.62, len: 0.24, h: 0.18 },
  ];
  for (const sx of [-1, 1]) {
    for (const st of steps) {
      b.addBox(pal.carriage, 0.085 * s, st.h * s, st.len * s, sx * 0.25 * s, (0.26 + st.h * 0.5) * s, st.z * s);
    }
    // Iron capsquare strap over trunnion
    b.addBox(pal.ironRust, 0.10 * s, 0.04 * s, 0.18 * s, sx * 0.25 * s, 0.72 * s, 0.08 * s);
  }
  // Barrel slightly elevated
  b.pushTransform([0, 0.67 * s, 0.14 * s], [-0.04, 0, 0]);
  addCannonBarrel(b, pal, s);
  b.popMatrix();
}

/** Pyramid or small cluster of iron cannonballs. Base at y=0. */
export function addCannonballPile(b: MeshBatcher, pal: PropPalette, r = 0.095): void {
  const offs = [
    [-r * 1.05, r, -r * 0.6],
    [r * 1.05, r, -r * 0.6],
    [0, r, r * 1.2],
    [0, r * 2.6, 0],
  ];
  for (const [x, y, z] of offs) {
    b.addSphere(pal.iron, r, 10, 7, x, y, z);
  }
}

/** Classic historic Admiralty anchor with sweeping curved fluke arms and wooden stock. Crown at y=0. */
export function addAdmiraltyAnchor(b: MeshBatcher, pal: PropPalette, height = 3.2): void {
  const s = height / 3.2;
  // Tapered vertical shank
  b.addCylinder(pal.ironRust, 0.085 * s, 0.135 * s, 2.85 * s, 10, 0, 1.55 * s, 0);
  // Sweeping curved crescent arms in XY plane
  const armPts: THREE.Vector3[] = [];
  const segs = 18;
  for (let i = 0; i <= segs; i++) {
    const t = lerp(-1, 1, i / segs);
    const x = t * 1.18 * s;
    const y = (0.14 + Math.pow(Math.abs(t), 2.15) * 0.92) * s;
    armPts.push(v3(x, y, 0));
  }
  b.addTube(pal.ironRust, armPts, (t) => lerp(0.055, 0.13, Math.sin(t * Math.PI)) * s, 10);
  // Triangular arrowhead fluke palms at arm tips
  for (const sx of [-1, 1]) {
    b.pushTransform([sx * 1.08 * s, 0.96 * s, 0], [0, 0, sx * -0.52]);
    const poly: Array<[number, number]> = [
      [0, 0.28 * s],
      [-0.24 * s, -0.18 * s],
      [0.24 * s, -0.18 * s],
    ];
    b.pushTransform([0, 0, 0], [-Math.PI * 0.5, 0, 0]);
    b.addExtrudedPoly(pal.ironRust, poly, -0.04 * s, 0.04 * s);
    b.popMatrix();
    b.popMatrix();
  }
  // Wooden stock perpendicular to arms (along Z) near top of shank
  const stockPts = [
    v3(0, 2.68 * s, -1.22 * s),
    v3(0, 2.71 * s, 0),
    v3(0, 2.68 * s, 1.22 * s),
  ];
  b.addCurvedBeam(
    pal.woodDark,
    stockPts,
    (t) => lerp(0.14, 0.24, Math.sin(t * Math.PI)) * s,
    (t) => lerp(0.14, 0.26, Math.sin(t * Math.PI)) * s
  );
  // Iron hoops binding wooden stock
  for (const f of [-0.92, -0.46, 0.46, 0.92]) {
    const k = lerp(0.16, 0.25, 1 - Math.abs(f));
    b.addBox(pal.iron, k * s + 0.03, k * s + 0.03, 0.06 * s, 0, 2.69 * s, f * s);
  }
  // Top mooring ring
  b.pushTransform([0, 3.16 * s, 0], [Math.PI * 0.5, 0, 0]);
  b.addTorus(pal.ironRust, 0.28 * s, 0.055 * s, 14, 7);
  b.popMatrix();
}

/** Massive modern Hall stockless ship anchor. Crown at y=0, flukes in XY. */
export function addStocklessAnchor(b: MeshBatcher, pal: PropPalette, height = 2.6, flukeTilt = 0.25): void {
  const s = height / 2.6;
  // Tapered shank
  b.addCylinder(pal.ironRust, 0.11 * s, 0.17 * s, 2.15 * s, 8, 0, 1.25 * s, 0);
  // Heavy flared crown block & twin pivoting curved flukes
  b.pushTransform([0, 0.34 * s, 0], [flukeTilt, 0, 0]);
  b.addBox(pal.ironRust, 1.38 * s, 0.36 * s, 0.42 * s, 0, 0, 0);
  for (const sx of [-1, 1]) {
    b.pushTransform([sx * 0.52 * s, 0.58 * s, 0], [0, 0, sx * -0.14]);
    const flukePoly: Array<[number, number]> = [
      [0, 0.78 * s],
      [-0.28 * s, -0.58 * s],
      [0.28 * s, -0.58 * s],
    ];
    b.pushTransform([0, 0, 0], [-Math.PI * 0.5, 0, 0]);
    b.addExtrudedPoly(pal.ironRust, flukePoly, -0.11 * s, 0.11 * s);
    b.popMatrix();
    b.popMatrix();
  }
  b.popMatrix();
  // Shackle ring at top
  b.pushTransform([0, 2.46 * s, 0], [Math.PI * 0.5, 0, 0]);
  b.addTorus(pal.ironRust, 0.20 * s, 0.058 * s, 12, 6);
  b.popMatrix();
}

/** Genuine interlocking alternating-90° sleek oval stud-link anchor chain along a 3D curve. */
export function addAnchorChain(
  b: MeshBatcher,
  mat: MaterialKey,
  points: THREE.Vector3[],
  linkLength = 0.36,
  wireRadius = 0.032
): void {
  if (points.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(points);
  const totalLen = curve.getLength();
  const pitch = linkLength * 0.66;
  const count = Math.min(260, Math.max(2, Math.floor(totalLen / pitch)));
  const up = new THREE.Vector3(0, 1, 0);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  // Elongated oval stadium-like link with clean uniform slender iron wire thickness
  const aLen = linkLength * 0.44;
  const bWid = linkLength * 0.24;
  const segs = 12;
  const ovalPts: THREE.Vector3[] = [];
  for (let s = 0; s <= segs; s++) {
    const ang = (s / segs) * Math.PI * 2;
    ovalPts.push(v3(Math.cos(ang) * aLen, 0, Math.sin(ang) * bWid));
  }
  const one = new THREE.Vector3(1, 1, 1);

  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t).normalize();
    const ref = Math.abs(tang.dot(up)) > 0.92 ? new THREE.Vector3(1, 0, 0) : up;
    const side = new THREE.Vector3().crossVectors(tang, ref).normalize();
    const norm = new THREE.Vector3().crossVectors(side, tang).normalize();
    if (i % 2 === 1) {
      m.makeBasis(tang, side, norm.clone().negate());
    } else {
      m.makeBasis(tang, norm, side);
    }
    q.setFromRotationMatrix(m);
    m.compose(p, q, one);
    b.pushMatrix(m);
    b.addTube(mat, ovalPts, wireRadius, 5, false, false);
    b.popMatrix();
  }
}

/** Iconic curved Dorade gooseneck cowl ventilator. Base at y=0, mouth faces +Z. */
export function addCowlVent(
  b: MeshBatcher,
  outerMat: MaterialKey,
  innerMat: MaterialKey,
  collarMat: MaterialKey,
  height = 1.85,
  pipeR = 0.21
): void {
  // Deck flange collar
  b.addCylinder(collarMat, pipeR * 1.28, pipeR * 1.38, 0.14, 12, 0, 0.07, 0);
  b.addCylinder(outerMat, pipeR, pipeR, height * 0.52, 12, 0, height * 0.26 + 0.10, 0, false, false);
  // 90-degree smooth flared cowl scoop curving toward +Z
  const pts: THREE.Vector3[] = [];
  const segs = 10;
  const baseY = height * 0.52 + 0.08;
  const bendR = pipeR * 2.25;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = t * Math.PI * 0.52;
    pts.push(v3(0, baseY + Math.sin(a) * bendR, (1 - Math.cos(a)) * bendR));
  }
  b.addTube(
    outerMat,
    pts,
    (t) => pipeR * (1 + Math.pow(t, 1.85) * 1.15),
    14,
    false,
    true,
    0.88
  );
  // Recessed dark scoop disc & rolled lip at mouth
  const tip = pts[pts.length - 1];
  const mouthR = pipeR * 2.15;
  b.pushTransform([tip.x, tip.y, tip.z + 0.02], [Math.PI * 0.5, 0, 0], [1, 1, 0.88]);
  b.addTorus(collarMat, mouthR, pipeR * 0.14, 16, 6);
  b.addCylinder(innerMat, mouthR * 0.90, mouthR * 0.90, 0.06, 14);
  b.popMatrix();
}

/** Twin-post heavy ship mooring bitts/bollard. Base at y=0, posts along Z. */
export function addBollard(b: MeshBatcher, mat: MaterialKey, scale = 1.0): void {
  const s = scale;
  b.addBox(mat, 0.44 * s, 0.09 * s, 0.98 * s, 0, 0.045 * s, 0);
  for (const sz of [-0.26, 0.26]) {
    b.addCylinder(mat, 0.125 * s, 0.145 * s, 0.42 * s, 10, 0, 0.28 * s, sz * s);
    b.addCylinder(mat, 0.175 * s, 0.145 * s, 0.075 * s, 10, 0, 0.50 * s, sz * s);
  }
}

/** Modern deck cargo winch (drum axis along X). Base at y=0. */
export function addDeckWinch(b: MeshBatcher, frameMat: MaterialKey, drumMat: MaterialKey, cableMat: MaterialKey, scale = 1.0): void {
  const s = scale;
  b.addBox(frameMat, 1.55 * s, 0.12 * s, 1.15 * s, 0, 0.06 * s, 0);
  for (const sx of [-0.52, 0.52]) {
    b.addBox(frameMat, 0.12 * s, 0.86 * s, 0.92 * s, sx * s, 0.52 * s, 0);
  }
  // Cable drum + wound wire
  b.pushTransform([0, 0.58 * s, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder(cableMat, 0.30 * s, 0.30 * s, 0.84 * s, 14);
  for (const sx of [-0.42, 0.42]) {
    b.addCylinder(drumMat, 0.46 * s, 0.46 * s, 0.06 * s, 14, 0, sx * s, 0);
  }
  // Dual concave warping ends
  for (const sx of [-0.78, 0.78]) {
    b.addCylinder(drumMat, 0.22 * s, 0.17 * s, 0.32 * s, 12, 0, sx * s, 0);
  }
  // Shaft
  b.addCylinder(drumMat, 0.09 * s, 0.09 * s, 1.95 * s, 8);
  b.popMatrix();
  // Gearbox / motor housing
  b.addCylinder(frameMat, 0.28 * s, 0.28 * s, 0.46 * s, 12, 0.32 * s, 0.34 * s, -0.52 * s);
}

/** Forecastle anchor windlass (axis along X). Base at y=0. */
export function addAnchorWindlass(b: MeshBatcher, frameMat: MaterialKey, ironMat: MaterialKey, scale = 1.0): void {
  const s = scale;
  b.addBox(frameMat, 2.85 * s, 0.16 * s, 1.35 * s, 0, 0.08 * s, 0);
  for (const sx of [-1.05, 0, 1.05]) {
    b.addBox(frameMat, 0.18 * s, 1.08 * s, 1.05 * s, sx * s, 0.66 * s, 0);
  }
  b.pushTransform([0, 0.76 * s, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder(ironMat, 0.12 * s, 0.12 * s, 3.25 * s, 10);
  // Twin gypsy chain wheels + brake drums
  for (const sx of [-0.62, 0.62]) {
    b.addCylinder(ironMat, 0.48 * s, 0.48 * s, 0.22 * s, 14, 0, sx * s, 0);
    b.addCylinder(frameMat, 0.34 * s, 0.34 * s, 0.28 * s, 12, 0, sx * 0.52 * s, 0);
  }
  // Warping heads
  for (const sx of [-1.42, 1.42]) {
    b.addCylinder(ironMat, 0.28 * s, 0.22 * s, 0.38 * s, 12, 0, sx * s, 0);
  }
  b.popMatrix();
  // Brake handwheels
  for (const sx of [-0.36, 0.36]) {
    b.addCylinder(ironMat, 0.03 * s, 0.03 * s, 0.42 * s, 6, sx * s, 1.24 * s, -0.35 * s);
    b.pushTransform([sx * s, 1.46 * s, -0.35 * s]);
    b.addTorus(ironMat, 0.18 * s, 0.025 * s, 10, 5);
    b.popMatrix();
  }
}

/** Smooth circular porthole with raised rim, dark recess, and eyebrow visor. Facing +Z. */
export function addPorthole(b: MeshBatcher, rimMat: MaterialKey, glassMat: MaterialKey, radius = 0.24): void {
  b.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  b.addTorus(rimMat, radius, radius * 0.18, 12, 5);
  b.addCylinder(glassMat, radius * 0.88, radius * 0.88, 0.05, 12);
  b.popMatrix();
  // Tiny curved eyebrow rain shield
  b.addBox(rimMat, radius * 1.65, 0.028, 0.08, 0, radius * 1.18, 0.04);
}

/** 20ft corrugated steel shipping container (length along Z). Base at y=0. */
export function addCorrugatedContainer(
  b: MeshBatcher,
  wallMat: MaterialKey,
  rustMat: MaterialKey,
  darkMat: MaterialKey,
  len = 5.9,
  width = 2.4,
  height = 2.48,
  doorOpen = false
): void {
  const cy = height * 0.5;
  // Core interior box (slightly inset so corrugation ribs stand out in crisp relief)
  b.addBox(doorOpen ? darkMat : wallMat, width - 0.12, height - 0.12, len - 0.14, 0, cy, doorOpen ? -0.08 : 0);
  // 4 corner posts + top/bottom edge rails
  const post = 0.14;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.addBox(rustMat, post, height, post, sx * (width * 0.5 - post * 0.5), cy, sz * (len * 0.5 - post * 0.5));
    }
    b.addBox(wallMat, post, post, len, sx * (width * 0.5 - post * 0.5), height - post * 0.5, 0);
    b.addBox(rustMat, post, post, len, sx * (width * 0.5 - post * 0.5), post * 0.5, 0);
  }
  for (const sz of [-1, 1]) {
    b.addBox(wallMat, width, post, post, 0, height - post * 0.5, sz * (len * 0.5 - post * 0.5));
    b.addBox(rustMat, width, post, post, 0, post * 0.5, sz * (len * 0.5 - post * 0.5));
  }
  // Real 3D vertical corrugation ribs along both long sides + roof
  const ribs = 16;
  for (let i = 0; i < ribs; i++) {
    const z = lerp(-len * 0.45, len * 0.45, i / (ribs - 1));
    const useMat = (i === 3 || i === 11 || i === 12) ? rustMat : wallMat;
    b.addBox(useMat, 0.065, height - 0.28, 0.15, width * 0.5 - 0.03, cy, z);
    b.addBox(useMat, 0.065, height - 0.28, 0.15, -width * 0.5 + 0.03, cy, z);
    b.addBox(i % 5 === 0 ? rustMat : wallMat, width - 0.26, 0.055, 0.16, 0, height - 0.025, z);
  }
  // Closed back end corrugations (-Z)
  for (let i = 0; i < 6; i++) {
    const x = lerp(-width * 0.38, width * 0.38, i / 5);
    b.addBox(wallMat, 0.15, height - 0.28, 0.065, x, cy, -len * 0.5 + 0.03);
  }
  // Double rear doors at +Z
  for (const sx of [-1, 1]) {
    const hingeX = sx * (width * 0.5 - 0.08);
    const angle = doorOpen ? (sx === 1 ? -1.15 : 0.22) : 0;
    b.pushTransform([hingeX, cy, len * 0.5 - 0.04], [0, angle, 0]);
    const dw = width * 0.5 - 0.11;
    b.addBox(wallMat, dw, height - 0.26, 0.08, -sx * dw * 0.5, 0, 0);
    // Locking bar
    b.addCylinder(rustMat, 0.025, 0.025, height - 0.36, 6, -sx * dw * 0.72, 0, 0.065);
    b.popMatrix();
  }
}

/** 55-gallon steel oil drum with rolled ribs. Base at y=0. */
export function addOilDrum(b: MeshBatcher, bodyMat: MaterialKey, rustMat: MaterialKey, r = 0.29, h = 0.88): void {
  b.addCylinder(bodyMat, r, r, h, 14, 0, h * 0.5, 0);
  for (const f of [0.03, 0.34, 0.66, 0.97]) {
    b.addCylinder(f === 0.03 || f === 0.97 ? rustMat : bodyMat, r + 0.016, r + 0.016, 0.035, 14, 0, h * f, 0);
  }
}

/** Stacked spiral coil of hemp rope or hawser. Base at y=0. */
export function addCoiledRope(b: MeshBatcher, mat: MaterialKey, radius = 0.55, turns = 3.5, ropeR = 0.048): void {
  const pts: THREE.Vector3[] = [];
  const segs = 28;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = t * turns * Math.PI * 2;
    const r = lerp(radius * 0.42, radius, (t * 1.4) % 1);
    const y = ropeR + Math.floor(t * 2.1) * ropeR * 1.45 + Math.sin(a * 2) * 0.01;
    pts.push(v3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  b.addTube(mat, pts, ropeR, 6);
}

/** Historic wooden ship's helm wheel on stanchion post. Base at y=0, wheel faces Z. */
export function addHelmWheel(b: MeshBatcher, pal: PropPalette, radius = 0.68, brokenMask = 0b00100100): void {
  // Pedestal stanchions & axle drum
  b.addBox(pal.woodDark, 0.92, 0.10, 0.56, 0, 0.05, 0);
  for (const sz of [-0.20, 0.20]) {
    b.addBox(pal.wood, 0.16, 0.98, 0.10, 0, 0.54, sz);
  }
  b.pushTransform([0, 0.96, 0], [Math.PI * 0.5, 0, 0]);
  b.addCylinder(pal.woodDark, 0.18, 0.18, 0.42, 12);
  b.addCylinder(pal.rope, 0.20, 0.20, 0.24, 10);
  b.popMatrix();
  // Spoked wheel at z = -0.28
  b.pushTransform([0, 0.96, -0.28]);
  b.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  b.addTorus(pal.wood, radius, 0.048, 20, 7);
  b.addTorus(pal.brass, radius * 0.88, 0.018, 16, 5);
  b.addCylinder(pal.woodDark, 0.13, 0.13, 0.12, 12);
  b.popMatrix();
  const spokes = 8;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const isBroken = (brokenMask & (1 << i)) !== 0;
    const len = isBroken ? radius * 0.88 : radius * 1.24;
    b.pushTransform([0, 0, 0], [0, 0, a]);
    b.addCylinder(isBroken ? pal.splinter : pal.woodLight, 0.022, 0.032, len, 7, 0, len * 0.5 + 0.06, 0);
    b.popMatrix();
  }
  b.popMatrix();
}

/** Historic vertical fluted capstan. Base at y=0. */
export function addCapstan(b: MeshBatcher, pal: PropPalette, scale = 1.0): void {
  const s = scale;
  b.addCylinder(pal.ironRust, 0.58 * s, 0.64 * s, 0.10 * s, 12, 0, 0.05 * s, 0);
  b.addCylinder(pal.woodDark, 0.30 * s, 0.44 * s, 0.88 * s, 12, 0, 0.50 * s, 0);
  // 6 whelp ribs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.pushTransform([Math.cos(a) * 0.36 * s, 0.48 * s, Math.sin(a) * 0.36 * s], [0, -a, 0]);
    b.addBox(pal.wood, 0.14 * s, 0.72 * s, 0.09 * s);
    b.popMatrix();
  }
  // Drumhead
  b.addCylinder(pal.wood, 0.50 * s, 0.46 * s, 0.24 * s, 10, 0, 1.02 * s, 0);
  b.addCylinder(pal.ironRust, 0.52 * s, 0.52 * s, 0.04 * s, 10, 0, 1.12 * s, 0);
  // 1 surviving jammed capstan bar
  b.pushTransform([0, 1.02 * s, 0], [0, 0.4, Math.PI * 0.5]);
  b.addCylinder(pal.woodLight, 0.032 * s, 0.042 * s, 1.45 * s, 7, 0, 0.95 * s, 0);
  b.popMatrix();
}

/** Historic ship's belfry canopy with bronze bell. Base at y=0. */
export function addBelfry(b: MeshBatcher, pal: PropPalette, scale = 1.0): void {
  const s = scale;
  for (const sx of [-0.34, 0.34]) {
    b.addCylinder(pal.woodDark, 0.045 * s, 0.06 * s, 1.12 * s, 8, sx * s, 0.56 * s, 0);
  }
  // Curved arched gable hood
  const hoodPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = lerp(-1, 1, i / 8);
    hoodPts.push(v3(t * 0.52 * s, (1.06 + (1 - t * t) * 0.28) * s, 0));
  }
  b.addCurvedBeam(pal.wood, hoodPts, 0.56 * s, 0.07 * s);
  // Bronze bell via lathe
  b.pushTransform([0, 0.66 * s, 0]);
  b.addLathe(pal.brass, [
    [0.20 * s, 0],
    [0.14 * s, 0.08 * s],
    [0.11 * s, 0.24 * s],
    [0.08 * s, 0.32 * s],
    [0.02 * s, 0.36 * s],
  ], 12, false, true);
  b.popMatrix();
}

/** Ornate hexagonal historic stern lantern on iron bracket. Base at y=0. */
export function addSternLantern(b: MeshBatcher, pal: PropPalette, scale = 1.0): void {
  const s = scale;
  b.addCylinder(pal.ironRust, 0.04 * s, 0.055 * s, 0.45 * s, 7, 0, 0.22 * s, 0);
  b.addCylinder(pal.brass, 0.20 * s, 0.10 * s, 0.18 * s, 6, 0, 0.48 * s, 0);
  b.addCylinder(pal.glass, 0.24 * s, 0.17 * s, 0.46 * s, 6, 0, 0.78 * s, 0);
  // Corner ribs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p0 = v3(Math.cos(a) * 0.18 * s, 0.54 * s, Math.sin(a) * 0.18 * s);
    const p1 = v3(Math.cos(a) * 0.25 * s, 1.02 * s, Math.sin(a) * 0.25 * s);
    b.addTube(pal.brass, [p0, p1], 0.022 * s, 5);
  }
  // Domed finial cupola
  b.addLathe(pal.brass, [
    [0.28 * s, 1.00 * s],
    [0.22 * s, 1.14 * s],
    [0.10 * s, 1.24 * s],
    [0.02 * s, 1.42 * s],
  ], 8, true, true);
}

/** Classic curved safety-orange/weathered modern double-ended lifeboat. Keel at y=0, bow +Z. */
export function addModernLifeboat(
  b: MeshBatcher,
  hullMat: MaterialKey,
  trimMat: MaterialKey,
  benchMat: MaterialKey,
  rustMat: MaterialKey,
  len = 6.2,
  beam = 2.25,
  depth = 1.05
): void {
  const nu = 22;
  const nv = 10;
  for (const side of [-1, 1] as const) {
    const pts: Vec3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const z = (u - 0.5) * len;
      const env = Math.pow(Math.sin(u * Math.PI), 0.62);
      const sheer = depth + Math.pow(Math.abs(u - 0.5) * 2, 2.4) * 0.34;
      const row: Vec3[] = [];
      for (let j = 0; j <= nv; j++) {
        const v = j / nv;
        const x = side * beam * 0.5 * env * Math.sin(v * Math.PI * 0.5);
        const y = sheer * (1 - Math.cos(v * Math.PI * 0.5)) * (0.35 + 0.65 * env) + (1 - env) * 0.35;
        row.push({ x, y, z });
      }
      pts.push(row);
    }
    b.addThickShellGrid(
      pts,
      0.065,
      () => true,
      (i, j) => (j === nv - 1 ? trimMat : ((i + j) % 7 === 0 ? rustMat : hullMat)),
      trimMat,
      rustMat,
      side === 1,
      { u0: true, u1: true, v0: false, v1: true }
    );
  }
  // Keel bar & benches (thwarts)
  b.addBox(rustMat, 0.12, 0.14, len * 0.78, 0, 0.04, 0);
  for (let k = -2; k <= 2; k++) {
    const u = 0.5 + k * 0.14;
    const bw = beam * Math.pow(Math.sin(u * Math.PI), 0.62) * 0.88;
    b.addBox(benchMat, bw, 0.065, 0.28, 0, depth * 0.66, (u - 0.5) * len);
  }
}

/** Wrecked 18th-c. curved clinker wooden ship's longboat with exposed ribs & broken thwarts. Keel at y=0, bow +Z. */
export function addWoodenLongboat(b: MeshBatcher, pal: PropPalette, len = 6.8, beam = 2.15, depth = 0.92): void {
  const nu = 22;
  const nv = 10;
  const evalPt = (u: number, v: number, side: number): Vec3 => {
    const z = (u - 0.5) * len;
    const envBow = Math.pow(clamp(1 - Math.pow(Math.max(0, (u - 0.55) / 0.45), 1.7), 0, 1), 0.62);
    const envStern = lerp(0.52, 1.0, smoothstep(0, 0.35, u));
    const env = envBow * envStern;
    const sheer = depth + Math.pow(Math.abs(u - 0.48) * 2, 2.2) * 0.32;
    const x = side * beam * 0.5 * env * Math.pow(Math.sin(v * Math.PI * 0.5), 0.85);
    const y = sheer * (1 - Math.cos(v * Math.PI * 0.5)) * (0.28 + 0.72 * envBow) + (1 - envBow) * 0.38;
    return { x, y, z };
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
      0.055,
      (i, j) => {
        const u = i / nu;
        const v = j / nv;
        // Breach missing planks on starboard flank so curved ribs show
        if (side === -1 && u > 0.28 && u < 0.74 && v > 0.38 + Math.sin(u * 23) * 0.14) return false;
        if (side === 1 && u > 0.58 && u < 0.82 && v > 0.68) return false;
        return true;
      },
      (_, j) => (j % 3 === 0 ? pal.woodLight : pal.wood),
      pal.woodDark,
      pal.splinter,
      side === 1,
      { u0: true, u1: true, v0: false, v1: true }
    );
    // Exposed curved interior oak ribs
    for (let r = 2; r < 14; r++) {
      const u = r / 15;
      const ribPts: THREE.Vector3[] = [];
      const topV = side === -1 && r % 3 === 0 ? 0.84 : 1.0;
      for (let k = 0; k <= 8; k++) {
        const p = evalPt(u, (k / 8) * topV, side);
        ribPts.push(v3(p.x * 0.96, p.y + 0.02, p.z));
      }
      b.addCurvedBeam(pal.woodDark, ribPts, 0.075, 0.085, undefined, false, true, pal.splinter, false, topV < 1);
    }
  }
  // Keel & broken thwarts
  b.addBox(pal.woodDark, 0.12, 0.15, len * 0.82, 0, 0.05, -0.15);
  for (const [u, broken] of [[0.24, false], [0.44, true], [0.64, false]] as const) {
    const p = evalPt(u, 0.78, 1);
    if (!broken) b.addBox(pal.woodLight, p.x * 1.9, 0.055, 0.24, 0, p.y, p.z);
    else {
      b.pushTransform([p.x * 0.35, p.y - 0.12, p.z], [0, 0.14, 0.32]);
      b.addBox(pal.woodLight, p.x * 1.05, 0.055, 0.22);
      b.popMatrix();
    }
  }
  // Small flat transom
  const poly: Array<[number, number]> = [];
  for (let k = 0; k <= 6; k++) { const p = evalPt(0, k / 6, 1); poly.push([p.x, p.y]); }
  for (let k = 6; k >= 0; k--) { const p = evalPt(0, k / 6, -1); poly.push([p.x, p.y]); }
  b.pushTransform([0, 0, -len * 0.5], [-Math.PI * 0.5, 0, 0]);
  b.addExtrudedPoly(pal.wood, poly, -0.04, 0.04);
  b.popMatrix();
}

/** Gnarled wind-twisted dead desert scrub / driftwood shrub. Base at y=0. */
export function addDeadScrub(b: MeshBatcher, mat: MaterialKey, seed: number, scale = 1.0): void {
  const rng = createRng(seed);
  const stems = 3 + Math.floor(rng() * 3);
  for (let s = 0; s < stems; s++) {
    const ang = (s / stems) * Math.PI * 2 + (rng() - 0.5) * 0.7;
    const h = (0.7 + rng() * 0.9) * scale;
    const lean = (0.35 + rng() * 0.65) * scale;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      pts.push(v3(
        Math.cos(ang) * lean * Math.pow(t, 1.3) + (rng() - 0.5) * 0.18 * scale * t,
        h * Math.pow(t, 0.85),
        Math.sin(ang) * lean * Math.pow(t, 1.3) + (rng() - 0.5) * 0.18 * scale * t
      ));
    }
    b.addTube(mat, pts, (t) => lerp(0.055, 0.012, t) * scale, 5, false, true);
    // Secondary twig
    const mid = pts[3];
    const ang2 = ang + (rng() > 0.5 ? 0.8 : -0.8);
    b.addTube(mat, [
      mid,
      mid.clone().add(v3(Math.cos(ang2) * 0.25 * scale, 0.22 * scale, Math.sin(ang2) * 0.25 * scale)),
      mid.clone().add(v3(Math.cos(ang2) * 0.45 * scale, 0.34 * scale, Math.sin(ang2) * 0.45 * scale)),
    ], (t) => lerp(0.028, 0.008, t) * scale, 4, false, true);
  }
}

/** Scattered splintered shipwreck timber planks and broken rib stubs. */
export function addTimberDebris(b: MeshBatcher, pal: PropPalette, seed: number, count = 4, radius = 2.6): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * radius;
    const len = 1.1 + rng() * 2.8;
    const w = 0.16 + rng() * 0.18;
    const th = 0.06 + rng() * 0.07;
    const mat = rng() > 0.55 ? pal.woodLight : (rng() > 0.3 ? pal.wood : pal.woodDark);
    const yaw = rng() * Math.PI * 2;
    const pitch = (rng() - 0.5) * 0.42;
    const roll = (rng() - 0.5) * 0.45;
    b.pushTransform([Math.cos(a) * d, th * 0.4 + Math.max(0, Math.sin(pitch)) * len * 0.18, Math.sin(a) * d], [pitch, yaw, roll]);
    const pts = [
      v3(0, 0, -len * 0.5),
      v3(0, (rng() - 0.3) * 0.14, 0),
      v3(0, 0, len * 0.5),
    ];
    b.addCurvedBeam(mat, pts, w, th, undefined, true, true, pal.splinter, rng() > 0.3, rng() > 0.25);
    b.popMatrix();
  }
}

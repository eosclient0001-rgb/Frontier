import * as THREE from 'three';
import { MeshBatcher } from './geom';
import { MaterialLibrary, type MaterialKey } from './materials';
import { clamp, createRng, fbm2D, fbm3D, lerp, ridged2D, smootherstep, smoothstep } from './rng';
import type { HeightFn, HullFootprint } from './types';

function footprintOffset(x: number, z: number, fp: HullFootprint): number {
  const dx = x - fp.cx;
  const dz = z - fp.cz;
  const c = Math.cos(-fp.yaw);
  const s = Math.sin(-fp.yaw);
  // Local ship coords: lx = across beam, lz = along length
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const nz = lz / fp.halfLen;
  const nx = lx / fp.halfBeam;
  const dist = Math.hypot(nx * 0.88, nz * 0.92);
  if (dist > 2.8) return 0;

  // Inner trough / scour directly under & on leeward side
  const inner = 1 - smoothstep(0.65, 1.45, dist);
  // Asymmetric windward drift piled cleanly against hull flank
  const sideBias = smoothstep(-0.2, 0.95, (lx * fp.driftSide) / fp.halfBeam);
  const ring = Math.exp(-Math.pow((dist - 1.08) / 0.58, 2));
  const drift = ring * sideBias * fp.driftHeight;
  const leeScour = ring * (1 - sideBias) * -fp.scourDepth;
  return drift + leeScour - inner * fp.scourDepth * 0.35;
}

/**
 * Sweeping Namib / Skeleton Coast barchan dune field with crisp curved ridge crests,
 * broad windward troughs, and hull-hugging sand drifts & scour pockets.
 */
export function createDesertHeightFn(footprints: HullFootprint[]): HeightFn {
  return (x: number, z: number): number => {
    // Broad sweeping barchan ridges oriented diagonally
    const wx = x + fbm2D(x * 0.0085, z * 0.0085, 3, 411) * 28;
    const wz = z + fbm2D(x * 0.0085 + 17, z * 0.0085 - 11, 3, 523) * 28;
    const phase = wx * 0.026 + wz * 0.017;
    const wave = 1 - Math.abs(Math.sin(phase));
    const primaryDune = Math.pow(wave, 1.45) * 9.5;

    // Secondary crossing ridge for natural desert depth
    const ridge2 = ridged2D(x * 0.011 + 4.2, z * 0.011 - 2.1, 3, 733, 1.55) * 6.2;

    // Gentle flattening in the immediate central hero arena so all 13 wrecks compose cleanly
    const rCenter = Math.hypot(x - 2, z - 2);
    const bowl = smoothstep(22, 82, rCenter);
    const midRoll = fbm2D(x * 0.024, z * 0.024, 3, 911) * 2.1;

    // Subtle sculpted wind-ripple corrugations (visible in low golden-hour sun!)
    const ripple = Math.sin((wx * 0.72 + wz * 0.48)) * 0.075 * (1 - smoothstep(52, 110, rCenter));

    // Distant framing dune rise for majestic horizon silhouette
    const rimRise = smoothstep(74, 154, rCenter) * (10 + ridged2D(x * 0.012, z * 0.012, 2, 1201, 1.5) * 14);

    let h = lerp(midRoll * 0.65 + (primaryDune + ridge2) * 0.28, primaryDune + ridge2 + midRoll, bowl);
    h += ripple + rimRise;

    // Slightly elevate modern freighter's grounding ridge on the back-left (-X, -Z)
    const ridgeBump = Math.exp(-Math.pow((x + 12) / 34, 2) - Math.pow((z + 10) / 28, 2)) * 3.4;
    h += ridgeBump;

    // Gently lower foreground galleon dune trough (+X, +Z) for dramatic framing
    const trough = Math.exp(-Math.pow((x - 16) / 24, 2) - Math.pow((z - 14) / 22, 2)) * -1.8;
    h += trough;

    for (const fp of footprints) {
      h += footprintOffset(x, z, fp);
    }
    return h;
  };
}

/**
 * Tiered underwater continental shelf: elevated coral reef plateau dropping off sharply
 * across a dramatic curved canyon cliff into a deep rippled silt abyss!
 */
export function createOceanHeightFn(footprints: HullFootprint[]): HeightFn {
  return (x: number, z: number): number => {
    // Curved diagonal canyon cliff edge running roughly along (z - 0.35*x = 12)
    const warp = fbm2D(x * 0.018, z * 0.018, 3, 2111) * 11;
    const cliffCoord = (z - x * 0.28) + warp;
    // Upper shelf (cliffCoord < 8) sits around y = 0..-2; deep abyssal floor (cliffCoord > 22) drops to y = -13
    const drop = smootherstep(4, 24, cliffCoord);
    let h = lerp(1.2, -12.5, drop);

    // Subtle stepped limestone reef terraces along the upper shelf
    const shelfNoise = fbm2D(x * 0.028, z * 0.028, 4, 2459) * 3.6;
    const ridge = ridged2D(x * 0.022 + 3.1, z * 0.022, 3, 2803, 1.5) * 4.4;
    h += (shelfNoise + ridge * 0.45) * (1 - drop * 0.55);

    // Raised rocky ridge on +X where the split wooden frigate sits perched
    const reefKnoll = Math.exp(-Math.pow((x - 20) / 17, 2) - Math.pow((z + 4) / 15, 2)) * 3.8;
    h += reefKnoll;

    // Steady shelf ledge under the modern freighter's stern/midships (-X, -Z)
    const freighterShelf = Math.exp(-Math.pow((x + 12) / 20, 2) - Math.pow((z + 12) / 18, 2));
    h = lerp(h, 0.8 + shelfNoise * 0.25, freighterShelf * 0.55);

    // Deep sculpted current-ripples in the silt basin
    const rCenter = Math.hypot(x, z);
    const ripple = Math.sin(x * 0.55 + z * 0.62 + warp * 0.35) * 0.14 * (1 - smoothstep(48, 105, rCenter));
    h += ripple * (0.35 + 0.65 * drop);

    // Framing distant canyon walls behind the wrecks (negative Z)
    const backWall = smoothstep(-40, -108, z) * (14 + ridged2D(x * 0.018, z * 0.018, 3, 3109, 1.6) * 16);
    h += backWall;

    // Side reef ridges far out
    const sideWall = smoothstep(68, 134, Math.abs(x)) * (8 + ridge * 1.4) * (1 - drop * 0.7);
    h += sideWall;

    for (const fp of footprints) {
      h += footprintOffset(x, z, fp);
    }
    return h;
  };
}

export function sampleNormal(heightFn: HeightFn, x: number, z: number, eps = 0.6): THREE.Vector3 {
  const hL = heightFn(x - eps, z);
  const hR = heightFn(x + eps, z);
  const hD = heightFn(x, z - eps);
  const hU = heightFn(x, z + eps);
  return new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();
}

/**
 * Builds a high-resolution terrain mesh with non-uniform radial density (extra-fine mesh
 * around the central shipwrecks for crisp ripples, drifts & reef edges, stretching smoothly
 * out to 320m so no floating slab border is ever visible inside atmospheric fog).
 */
export function buildTerrainMesh(
  name: string,
  heightFn: HeightFn,
  mat: THREE.MeshStandardMaterial,
  size = 320,
  segs = 176,
  materialKey: MaterialKey = 'sand_dune'
): THREE.Mesh {
  const half = size * 0.5;
  const count = (segs + 1) * (segs + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const indices: number[] = [];

  // Smoothly compress spacing near origin using cubic warp
  const warpCoord = (u: number): number => {
    const s = u * 2 - 1; // [-1, 1]
    return half * (0.48 * s + 0.52 * s * s * s);
  };

  let ptr = 0;
  for (let iz = 0; iz <= segs; iz++) {
    const z = warpCoord(iz / segs);
    for (let ix = 0; ix <= segs; ix++) {
      const x = warpCoord(ix / segs);
      const y = heightFn(x, z);
      positions[ptr] = x;
      positions[ptr + 1] = y;
      positions[ptr + 2] = z;
      ptr += 3;
    }
  }

  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * (segs + 1) + ix;
      const b = a + 1;
      const c = a + (segs + 1);
      const d = c + 1;
      // CCW when viewed from +Y: (a, c, b) -> (0,0,1) x (1,0,0) = (0,1,0)
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.userData.materialKey = materialKey;
  return mesh;
}

/**
 * Adds a smooth angle-of-repose sand or silt drift mound (used to spill drifts organically
 * inside breached ship hulls, decks, and along windward bilges).
 */
export function addSedimentDrift(
  b: MeshBatcher,
  mat: MaterialKey,
  rx: number,
  height: number,
  rz: number,
  seed = 101
): void {
  const segs = 16;
  const rings = 6;
  const pts: { x: number; y: number; z: number }[][] = [];
  for (let j = 0; j <= rings; j++) {
    const f = j / rings;
    const row: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const warp = 1 + Math.sin(a * 2 + seed) * 0.16 + Math.cos(a * 3 - seed * 0.7) * 0.09;
      const rr = f * warp;
      const dome = Math.pow(Math.max(0, 1 - f * f), 1.45) * height;
      const crest = Math.sin(a * 2 + seed * 1.3) * 0.10 * height * (1 - f) * f;
      // Tuck outer skirt cleanly deep beneath sloped terrain so no floating rim edge ever shows
      const skirtDrop = Math.pow(f, 3.0) * 1.45;
      row.push({ x: Math.cos(a) * rx * rr, y: dome + crest - skirtDrop, z: -Math.sin(a) * rz * rr });
    }
    pts.push(row);
  }
  // Smooth dome upward normals
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segs; i++) {
      const a = pts[j][i], b0 = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i];
      const nOf = (p: { x: number; y: number; z: number }) => {
        const nx = p.x / (rx * rx + 0.01) * height * 1.6;
        const nz = p.z / (rz * rz + 0.01) * height * 1.6;
        const l = Math.hypot(nx, 1, nz);
        return { x: nx / l, y: 1 / l, z: nz / l };
      };
      // As j increases radially outward and i goes CCW, (d-a)x(b0-a) points +Y
      b.addSmoothQuad(mat, a, d, c, b0, nOf(a), nOf(d), nOf(c), nOf(b0));
    }
  }
}

/**
 * Generates stratified sandstone desert outcrops & talus boulder clusters avoiding
 * the immediate central hull interiors.
 */
export function buildDesertRocks(
  mats: MaterialLibrary,
  heightFn: HeightFn,
  footprints: HullFootprint[]
): THREE.Group {
  const b = new MeshBatcher();
  const rng = createRng(5501);

  const isClear = (x: number, z: number, pad: number): boolean => {
    for (const fp of footprints) {
      const dx = x - fp.cx, dz = z - fp.cz;
      const c = Math.cos(-fp.yaw), s = Math.sin(-fp.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < fp.halfBeam + pad && Math.abs(lz) < fp.halfLen + pad) return false;
    }
    return true;
  };

  // Hero stratified flat-topped sandstone outcrops framing the expanded graveyard
  const heroRocks: Array<[number, number, number, number, number, number]> = [
    [-74, 24, 10.5, 5.2, 8.0, 0.4],
    [66, -36, 12.5, 6.0, 9.2, -0.7],
    [-34, -62, 13.5, 7.0, 9.8, 0.2],
    [58, 42, 8.8, 4.2, 6.8, 1.1],
    [-16, 56, 6.8, 2.6, 5.4, -0.5],
    [74, 8, 12.8, 6.4, 9.4, 0.85],
    [-76, -18, 14.5, 7.6, 10.8, -0.3],
    [14, -66, 11.2, 5.4, 8.6, 1.4],
  ];

  heroRocks.forEach(([x, z, rx, ry, rz, yaw], i) => {
    const y = heightFn(x, z);
    const seed = 6100 + i * 97;
    b.pushTransform([x, y - ry * 0.28, z], [(rng() - 0.5) * 0.14, yaw, (rng() - 0.5) * 0.14]);
    b.addRock(
      i % 2 === 0 ? 'rock_sandstone_warm' : 'rock_sandstone_dark',
      rx, ry, rz,
      (nx, ny, nz) => fbm3D(nx * 2.1, ny * 1.4, nz * 2.1, 3, seed) * 0.24,
      24, 16,
      0.085,
      true,
      'rock_sandstone_warm'
    );
    b.popMatrix();
  });

  // Scattered angular sandstone boulders & talus
  for (let i = 0; i < 62; i++) {
    const a = rng() * Math.PI * 2;
    const dist = 12 + Math.pow(rng(), 0.78) * 68;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    if (!isClear(x, z, 3.2)) continue;
    const s = 0.55 + Math.pow(rng(), 2.2) * 3.1;
    const y = heightFn(x, z);
    const seed = 7200 + i * 53;
    b.pushTransform([x, y - s * 0.26, z], [rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4]);
    b.addRock(
      rng() > 0.42 ? 'rock_sandstone_warm' : 'rock_sandstone_dark',
      s * (0.9 + rng() * 0.6),
      s * (0.45 + rng() * 0.45),
      s * (0.8 + rng() * 0.6),
      (nx, ny, nz) => fbm3D(nx * 2.4, ny * 2.0, nz * 2.4, 2, seed) * 0.28,
      16, 11,
      0.055,
      rng() > 0.6
    );
    b.popMatrix();
  }

  return b.build('Desert_SandstoneOutcrops', mats);
}

/**
 * Generates dramatic underwater basalt & limestone reef cliffs, canyon pillars,
 * and algae-capped boulders framing the sunken shipwrecks.
 */
export function buildOceanRocks(
  mats: MaterialLibrary,
  heightFn: HeightFn,
  footprints: HullFootprint[]
): { group: THREE.Group; reefSpots: Array<{ x: number; y: number; z: number }> } {
  const b = new MeshBatcher();
  const rng = createRng(8801);
  const reefSpots: Array<{ x: number; y: number; z: number }> = [];

  const isClear = (x: number, z: number, pad: number): boolean => {
    for (const fp of footprints) {
      const dx = x - fp.cx, dz = z - fp.cz;
      const c = Math.cos(-fp.yaw), s = Math.sin(-fp.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < fp.halfBeam + pad && Math.abs(lz) < fp.halfLen + pad) return false;
    }
    return true;
  };

  // Dramatic canyon rim buttresses & rocky crags framing the expanded 9-ship abyssal graveyard
  const crags: Array<[number, number, number, number, number, number]> = [
    [-58, 12, 8.2, 5.6, 7.0, 0.3],
    [62, 14, 9.8, 7.0, 8.0, -0.2],
    [56, -38, 11.2, 7.8, 8.6, 0.6],
    [-66, -24, 12.4, 8.8, 9.8, -0.8],
    [-16, -54, 13.0, 9.2, 9.6, 0.4],
    [18, -56, 10.5, 7.4, 8.4, 1.2],
    [-60, 40, 10.2, 6.6, 8.4, -0.4],
    [64, 34, 10.8, 7.2, 8.8, 0.7],
    [-12, 52, 6.8, 4.0, 5.6, 0.1],
    [38, 46, 6.8, 4.2, 5.8, -0.6],
    [21, -5, 5.4, 3.6, 4.8, 0.5], // rocky pinnacle right beneath the split frigate!
  ];

  crags.forEach(([x, z, rx, ry, rz, yaw], i) => {
    const y = heightFn(x, z);
    const seed = 9300 + i * 89;
    b.pushTransform([x, y - ry * 0.25, z], [(rng() - 0.5) * 0.2, yaw, (rng() - 0.5) * 0.2]);
    b.addRock(
      i % 2 === 0 ? 'rock_basalt' : 'rock_limestone',
      rx, ry, rz,
      (nx, ny, nz) => fbm3D(nx * 2.2, ny * 1.6, nz * 2.2, 3, seed) * 0.28,
      24, 16,
      0.08,
      i % 3 === 0,
      'rock_moss_cap'
    );
    b.popMatrix();
    if (i < 10) {
      for (let k = 0; k < 4; k++) {
        const a = rng() * Math.PI * 2;
        const rr = rng() * Math.min(rx, rz) * 0.55;
        reefSpots.push({ x: x + Math.cos(a) * rr, y: y + ry * 0.52, z: z + Math.sin(a) * rr });
      }
    }
  });

  // Scattered reef boulders
  for (let i = 0; i < 72; i++) {
    const a = rng() * Math.PI * 2;
    const dist = 10 + Math.pow(rng(), 0.75) * 56;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    if (!isClear(x, z, 3.5)) continue;
    // Keep foreground establishing corridor clear
    if (x > 2 && x < 20 && z > 10 && z < 32) continue;
    const s = 0.65 + Math.pow(rng(), 2.0) * 3.0;
    const y = heightFn(x, z);
    const seed = 10400 + i * 61;
    b.pushTransform([x, y - s * 0.25, z], [rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5]);
    b.addRock(
      rng() > 0.45 ? 'rock_limestone' : 'rock_basalt',
      s * (0.9 + rng() * 0.65),
      s * (0.55 + rng() * 0.55),
      s * (0.8 + rng() * 0.65),
      (nx, ny, nz) => fbm3D(nx * 2.5, ny * 2.2, nz * 2.5, 2, seed) * 0.26,
      16, 11,
      0.045,
      false,
      rng() > 0.4 ? 'rock_moss_cap' : undefined
    );
    b.popMatrix();
    if (s > 1.3 && reefSpots.length < 75) {
      reefSpots.push({ x, y: y + s * 0.38, z });
    }
  }

  return { group: b.build('Ocean_ReefFormations', mats), reefSpots };
}

/** Smooth circular turntable studio plinth for isolated AAA ship inspection. */
export function buildStudioPlinth(mats: MaterialLibrary, radius = 38): THREE.Group {
  const b = new MeshBatcher();
  b.addCylinder('studio_floor', radius, radius + 1.2, 0.8, 64, 0, -0.4, 0);
  b.pushTransform([0, 0.02, 0]);
  b.addTorus('studio_ring', radius * 0.94, 0.14, 64, 8);
  b.addTorus('studio_ring', radius * 0.62, 0.06, 56, 6);
  b.addTorus('studio_ring', radius * 0.30, 0.05, 40, 6);
  b.popMatrix();
  return b.build('Studio_Plinth', mats, false, true);
}

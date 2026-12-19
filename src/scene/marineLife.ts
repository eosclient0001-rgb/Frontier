import * as THREE from 'three';
import { MeshBatcher, v3, type Vec3 } from './geom';
import { MaterialLibrary, type MaterialKey } from './materials';
import { clamp, createRng, lerp, noise3D } from './rng';
import type { AnimatedRig } from './types';

/** Recursive branching staghorn coral built from smooth tapered tubes. Base at y=0. */
export function addStaghornCoral(b: MeshBatcher, seed: number, scale = 1.0, pale = false): void {
  const rng = createRng(seed);
  const baseMat: MaterialKey = pale ? 'coral_staghorn_tip' : 'coral_staghorn';
  const tipMat: MaterialKey = 'coral_staghorn_tip';

  const grow = (origin: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, depth: number) => {
    const pts: THREE.Vector3[] = [];
    const segs = 4;
    const cur = origin.clone();
    const d = dir.clone().normalize();
    for (let i = 0; i <= segs; i++) {
      pts.push(cur.clone());
      d.x += (rng() - 0.5) * 0.28;
      d.y += 0.22;
      d.z += (rng() - 0.5) * 0.28;
      d.normalize();
      cur.addScaledVector(d, len / segs);
    }
    const r1 = depth === 0 ? r0 * 0.42 : r0 * 0.62;
    b.addTube(depth === 0 ? tipMat : baseMat, pts, (t) => lerp(r0, r1, t), depth === 2 ? 6 : 5, false, true);
    if (depth > 0) {
      const branches = 2 + (rng() > 0.55 ? 1 : 0);
      for (let i = 0; i < branches; i++) {
        const spawn = pts[Math.max(1, segs - 1 + (i === 0 ? 1 : 0))];
        const yaw = rng() * Math.PI * 2;
        const spread = 0.45 + rng() * 0.48;
        const nd = d.clone().add(v3(Math.cos(yaw) * spread, 0.35 + rng() * 0.25, Math.sin(yaw) * spread)).normalize();
        grow(spawn, nd, len * (0.64 + rng() * 0.18), r1 * 0.92, depth - 1);
      }
    }
  };

  const trunks = 2 + Math.floor(rng() * 2);
  for (let t = 0; t < trunks; t++) {
    const a = (t / trunks) * Math.PI * 2 + rng() * 0.6;
    grow(
      v3(Math.cos(a) * 0.06 * scale, 0, Math.sin(a) * 0.06 * scale),
      v3(Math.cos(a) * 0.55, 0.85, Math.sin(a) * 0.55),
      (0.52 + rng() * 0.26) * scale,
      0.065 * scale,
      2
    );
  }
}

/** Tiered undulating table/plate coral with scalloped organic rims. Base at y=0. */
export function addTableCoral(b: MeshBatcher, seed: number, scale = 1.0): void {
  const rng = createRng(seed);
  const tiers = 2 + (rng() > 0.45 ? 1 : 0);
  b.addCylinder('coral_table', 0.16 * scale, 0.24 * scale, 0.38 * scale, 8, 0, 0.18 * scale, 0);
  for (let t = 0; t < tiers; t++) {
    const r = (0.72 + rng() * 0.55) * scale * (1 - t * 0.22);
    const yBase = (0.30 + t * 0.26) * scale;
    const ox = (rng() - 0.5) * 0.35 * scale * t;
    const oz = (rng() - 0.5) * 0.35 * scale * t;
    const segs = 18;
    const rings = 4;
    const grid: Vec3[][] = [];
    for (let i = 0; i <= rings; i++) {
      const f = i / rings;
      const row: Vec3[] = [];
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2;
        const scallop = 1 + Math.sin(a * 5 + seed + t * 2.1) * 0.11 + Math.cos(a * 8 - seed) * 0.06;
        const rr = r * f * scallop;
        const ripple = Math.sin(a * 6 + t * 1.7) * 0.065 * scale * f;
        const dish = Math.pow(f, 1.8) * 0.14 * scale;
        row.push({ x: ox + Math.cos(a) * rr, y: yBase + dish + ripple, z: oz - Math.sin(a) * rr });
      }
      grid.push(row);
    }
    b.addThickShellGrid(
      grid,
      0.048 * scale,
      () => true,
      () => 'coral_table',
      'rock_limestone',
      'coral_staghorn_tip',
      false,
      { u0: false, u1: true, v0: false, v1: false }
    );
  }
}

/** Grooved hemispherical brain coral mound. Base at y=0. */
export function addBrainCoral(b: MeshBatcher, seed: number, scale = 1.0): void {
  const rx = 0.58 * scale;
  const ry = 0.44 * scale;
  const rz = 0.54 * scale;
  b.pushTransform([0, ry * 0.35, 0]);
  b.addRock(
    'coral_brain',
    rx, ry, rz,
    (nx, ny, nz) => {
      const n = noise3D(nx * 4.5, ny * 4.5, nz * 4.5, seed);
      const ridge = Math.sin((nx * 9 + nz * 7 + n * 4.2)) * 0.055;
      return n * 0.11 + ridge;
    },
    14,
    10
  );
  b.popMatrix();
}

/** Clustered curved hollow tube sponges with flared rims. Base at y=0. */
export function addTubeSponge(b: MeshBatcher, seed: number, scale = 1.0): void {
  const rng = createRng(seed);
  const count = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.5;
    const h = (0.55 + rng() * 0.72) * scale;
    const r = (0.095 + rng() * 0.055) * scale;
    const lean = (0.16 + rng() * 0.24) * scale;
    const ox = Math.cos(a) * 0.12 * scale;
    const oz = Math.sin(a) * 0.12 * scale;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      pts.push(v3(ox + Math.cos(a) * lean * t * t, h * t, oz + Math.sin(a) * lean * t * t));
    }
    b.addTube('sponge_amber', pts, (t) => r * (0.72 + Math.sin(t * Math.PI * 0.85) * 0.45 + Math.pow(t, 4) * 0.22), 9, false, false);
    // Dark recessed aperture at rim
    const tip = pts[pts.length - 1];
    b.addCylinder('interior_void', r * 0.92, r * 0.72, 0.08 * scale, 8, tip.x, tip.y - 0.02 * scale, tip.z);
    b.pushTransform([tip.x, tip.y, tip.z], [0, -a, -lean / h * 0.6]);
    b.addTorus('sponge_amber', r * 1.12, r * 0.22, 10, 5);
    b.popMatrix();
  }
}

/** Delicate planar branching gorgonian sea fan. Base at y=0, fan spreads in XY. */
export function addSeaFan(b: MeshBatcher, seed: number, scale = 1.0): void {
  const rng = createRng(seed);
  const grow = (o: THREE.Vector3, ang: number, len: number, r0: number, depth: number) => {
    const mid = o.clone().add(v3(Math.sin(ang) * len * 0.52, Math.cos(ang) * len * 0.52, (rng() - 0.5) * 0.08 * scale));
    const end = o.clone().add(v3(Math.sin(ang) * len, Math.cos(ang) * len, (rng() - 0.5) * 0.14 * scale));
    b.addTube('coral_fan', [o, mid, end], (t) => lerp(r0, r0 * 0.55, t), 4, false, true);
    if (depth > 0) {
      for (const s of [-1, 1]) {
        grow(end, clamp(ang + s * (0.28 + rng() * 0.34), -1.22, 1.22), len * (0.68 + rng() * 0.16), r0 * 0.58, depth - 1);
      }
      if (depth === 2 && rng() > 0.3) {
        grow(mid, ang + (rng() > 0.5 ? 0.52 : -0.52), len * 0.65, r0 * 0.52, 1);
      }
    }
  };
  grow(v3(0, 0, 0), (rng() - 0.5) * 0.2, 0.42 * scale, 0.042 * scale, 3);
}

/** Encrusted barnacle cluster hugging a surface (normal along +Y). */
export function addBarnacleCluster(b: MeshBatcher, seed: number, scale = 1.0, count = 7): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * 0.34 * scale;
    const r = (0.055 + rng() * 0.085) * scale;
    const h = r * (0.65 + rng() * 0.55);
    b.addCylinder('barnacle', r * 0.44, r, h, 7, Math.cos(a) * d, h * 0.42, Math.sin(a) * d, true, false, 'interior_void');
  }
}

/**
 * Builds swaying giant kelp stalks with curved leaf blades using a vertex-animated
 * shader hook or lightweight per-stalk sway pivot for smooth real-time motion AND
 * clean static .glb export!
 */
export function buildKelpForest(
  mats: MaterialLibrary,
  placements: Array<{ x: number; y: number; z: number; height: number; seed: number }>
): { group: THREE.Group; rig: AnimatedRig } {
  const root = new THREE.Group();
  root.name = 'Marine_KelpForest';
  const stalks: Array<{ obj: THREE.Object3D; phase: number; amp: number }> = [];

  // Build 4 reusable sculpted kelp stalk archetypes (so draw calls & GLB size stay lean!)
  const archetypes: THREE.BufferGeometry[] = [];
  for (let a = 0; a < 4; a++) {
    const rng = createRng(9100 + a * 71);
    const mb = new MeshBatcher();
    const h = 1.0; // unit normalized height, scaled per instance
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      pts.push(v3(
        Math.sin(t * 4.2 + a * 1.4) * 0.14,
        t * h,
        Math.cos(t * 3.5 + a * 2.1) * 0.14
      ));
    }
    mb.addTube('kelp_olive', pts, (t) => lerp(0.022, 0.008, t), 5, false, true);
    // Slender, graceful, undulating giant-kelp ribbon fronds + tiny gas bladders
    const blades = 16;
    for (let k = 2; k <= blades; k++) {
      const t = k / (blades + 1);
      const fi = t * 10;
      const i0 = Math.min(9, Math.floor(fi));
      const base = new THREE.Vector3().lerpVectors(pts[i0], pts[i0 + 1], fi - i0);
      const yaw = k * 2.39996 + a * 0.9;
      const dx = Math.cos(yaw), dz = Math.sin(yaw);
      const px = -dz, pz = dx;
      // Tiny spherical pneumatocyst gas bladder at frond base
      mb.addSphere('kelp_olive', 0.024, 6, 4, base.x + dx * 0.03, base.y + 0.01, base.z + dz * 0.03);
      const bLen = (0.48 + Math.sin(t * Math.PI) * 0.58) * (0.8 + rng() * 0.35);
      const bW = bLen * 0.105; // graceful slender kelp ribbon, NOT wide corn leaf!
      const segs = 6;
      for (let s = 0; s < segs; s++) {
        const f0 = s / segs, f1 = (s + 1) / segs;
        const w0 = Math.sin(Math.pow(f0, 0.72) * Math.PI) * bW;
        const w1 = Math.sin(Math.pow(f1, 0.72) * Math.PI) * bW;
        const r0 = 0.03 + f0 * bLen, r1 = 0.03 + f1 * bLen;
        // Graceful upward-then-drooping ribbon arc with wavy marine current ruffle
        const y0 = Math.sin(f0 * Math.PI * 0.85) * 0.055 - f0 * f0 * 0.095 + Math.sin(f0 * 9 + k) * 0.012;
        const y1 = Math.sin(f1 * Math.PI * 0.85) * 0.055 - f1 * f1 * 0.095 + Math.sin(f1 * 9 + k) * 0.012;
        const a0 = { x: base.x + dx * r0 + px * w0, y: base.y + y0, z: base.z + dz * r0 + pz * w0 };
        const b0 = { x: base.x + dx * r0 - px * w0, y: base.y + y0, z: base.z + dz * r0 - pz * w0 };
        const c0 = { x: base.x + dx * r1 - px * w1, y: base.y + y1, z: base.z + dz * r1 - pz * w1 };
        const d0 = { x: base.x + dx * r1 + px * w1, y: base.y + y1, z: base.z + dz * r1 + pz * w1 };
        mb.addFlatQuad('kelp_olive', a0, b0, c0, d0);
      }
    }
    const g = mb.build('kelp_arch', mats);
    const mesh = g.children[0] as THREE.Mesh;
    archetypes.push(mesh.geometry);
  }

  const kelpMat = mats.get('kelp_olive');
  placements.forEach((p, idx) => {
    const geo = archetypes[idx % archetypes.length];
    const m = new THREE.Mesh(geo, kelpMat);
    m.name = `Kelp_${idx}`;
    m.position.set(p.x, p.y - 0.15, p.z);
    const horiz = clamp(1.1 + p.height * 0.14, 1.4, 2.5);
    m.scale.set(horiz, p.height, horiz);
    m.rotation.y = (p.seed * 1.73) % (Math.PI * 2);
    m.castShadow = false;
    m.receiveShadow = true;
    m.userData.materialKey = 'kelp_olive';
    root.add(m);
    stalks.push({ obj: m, phase: p.seed * 0.71, amp: 0.045 + (idx % 5) * 0.01 });
  });

  const rig: AnimatedRig = {
    update(elapsed: number) {
      for (let i = 0; i < stalks.length; i++) {
        const s = stalks[i];
        s.obj.rotation.z = Math.sin(elapsed * 0.85 + s.phase) * s.amp;
        s.obj.rotation.x = Math.cos(elapsed * 0.62 + s.phase * 1.3) * s.amp * 0.7;
      }
    },
  };
  return { group: root, rig };
}

/**
 * Builds streamlined schooling fish (smooth lofted fusiform body + dorsal + forked tail)
 * circling gently around the sunken wrecks.
 */
export function buildFishShoals(
  mats: MaterialLibrary,
  schools: Array<{ cx: number; cy: number; cz: number; radius: number; count: number; matKey: 'fish_silver' | 'fish_amber'; seed: number; speed: number }>
): { group: THREE.Group; rig: AnimatedRig } {
  const root = new THREE.Group();
  root.name = 'Marine_FishShoals';

  // Sculpt one clean fish mesh (nose at +Z, length ~0.48m)
  const mb = new MeshBatcher();
  const bodyPts = [
    v3(0, 0, -0.22),
    v3(0, 0, -0.10),
    v3(0, 0, 0.05),
    v3(0, 0, 0.16),
    v3(0, 0, 0.24),
  ];
  const radii = [0.012, 0.042, 0.068, 0.048, 0.008];
  mb.addTube('fish_silver', bodyPts, (t) => {
    const f = t * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(f));
    return lerp(radii[i], radii[i + 1], f - i);
  }, 7, true, true, 1.55);
  // Forked tail fin & dorsal fin
  mb.addFlatTri('fish_silver', v3(0, 0, -0.20), v3(0, 0.095, -0.32), v3(0, 0, -0.27));
  mb.addFlatTri('fish_silver', v3(0, 0, -0.20), v3(0, 0, -0.27), v3(0, -0.095, -0.32));
  mb.addFlatTri('fish_silver', v3(0, 0.05, 0.07), v3(0, 0.125, -0.03), v3(0, 0.04, -0.08));
  const fishGeo = (mb.build('fish_proto', mats).children[0] as THREE.Mesh).geometry;

  interface FishState {
    mesh: THREE.InstancedMesh;
    count: number;
    cx: number; cy: number; cz: number;
    radius: number; speed: number;
    offsets: Array<{ ang: number; dr: number; dy: number; scale: number; bobPhase: number }>;
  }
  const states: FishState[] = [];
  const dummy = new THREE.Object3D();

  schools.forEach((sc, sIdx) => {
    const rng = createRng(sc.seed);
    const mat = mats.get(sc.matKey).clone();
    mat.side = THREE.DoubleSide;
    mat.userData.materialKey = sc.matKey;
    const im = new THREE.InstancedMesh(fishGeo, mat, sc.count);
    im.name = `FishSchool_${sIdx}`;
    im.userData.materialKey = sc.matKey;
    const offsets: FishState['offsets'] = [];
    for (let i = 0; i < sc.count; i++) {
      offsets.push({
        ang: rng() * Math.PI * 2,
        dr: (rng() - 0.5) * 4.2,
        dy: (rng() - 0.5) * 2.8,
        scale: 0.72 + rng() * 0.85,
        bobPhase: rng() * Math.PI * 2,
      });
    }
    root.add(im);
    states.push({ mesh: im, count: sc.count, cx: sc.cx, cy: sc.cy, cz: sc.cz, radius: sc.radius, speed: sc.speed, offsets });
  });

  const update = (elapsed: number) => {
    for (const st of states) {
      for (let i = 0; i < st.count; i++) {
        const o = st.offsets[i];
        const a = o.ang + elapsed * st.speed;
        const r = st.radius + o.dr + Math.sin(elapsed * 0.4 + o.bobPhase) * 0.6;
        const x = st.cx + Math.cos(a) * r;
        const z = st.cz + Math.sin(a) * r;
        const y = st.cy + o.dy + Math.sin(elapsed * 1.1 + o.bobPhase) * 0.35;
        dummy.position.set(x, y, z);
        // Tangent to circle for nose (+Z)
        const dir = st.speed >= 0 ? -1 : 1;
        dummy.rotation.set(0, -a + (dir > 0 ? 0 : Math.PI) + Math.sin(elapsed * 6.5 + o.bobPhase) * 0.08, 0);
        dummy.scale.setScalar(o.scale);
        dummy.updateMatrix();
        st.mesh.setMatrixAt(i, dummy.matrix);
      }
      st.mesh.instanceMatrix.needsUpdate = true;
    }
  };
  update(0);

  return { group: root, rig: { update } };
}

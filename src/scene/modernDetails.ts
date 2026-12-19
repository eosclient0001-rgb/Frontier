import * as THREE from 'three';
import { MeshBatcher, v3 } from './geom';
import type { MaterialKey } from './materials';
import { addModernLifeboat } from './props';
import { solveVerletRope } from './rigging';
import { createRng, lerp } from './rng';

/**
 * Shared high-detail procedural architectural kit for modern steel vessels:
 * stanchioned multi-rail pipe railings, inclined companionway staircases, vertical
 * ladders, crescent gravity lifeboat davits (with sagging Verlet cables & lifeboats),
 * anchor windlasses, SATCOM radomes, lifebuoys, hooded nav lights, louvered funnels,
 * HVAC units, life-raft canisters, AA autocannons, fire monitors & knuckle-boom cranes.
 */

export function addStanchionRailing(
  b: MeshBatcher,
  mat: MaterialKey,
  pts: THREE.Vector3[],
  height = 0.96,
  postSpacing = 1.65,
  seed = 11,
  damageProb = 0.14
): void {
  if (pts.length < 2) return;
  const rng = createRng(seed);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const c = pts[i + 1];
    const dist = a.distanceTo(c);
    if (dist < 0.25) continue;
    const steps = Math.max(1, Math.round(dist / postSpacing));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const p = new THREE.Vector3().lerpVectors(a, c, t);
      const bent = rng() < damageProb ? (rng() - 0.5) * 0.42 : 0;
      const top = p.clone().add(v3(bent, height * (1 - Math.abs(bent) * 0.25), bent * 0.5));
      b.addTube(mat, [p, top], 0.028, 4);
      if (s < steps && rng() > damageProb * 0.65) {
        const pn = new THREE.Vector3().lerpVectors(a, c, (s + 1) / steps);
        const sag = rng() < damageProb ? -0.18 : 0;
        const mid = new THREE.Vector3().lerpVectors(p, pn, 0.5);
        b.addTube(mat, [p.clone().add(v3(bent, height, 0)), mid.clone().add(v3(0, height + sag, 0)), pn.clone().add(v3(0, height, 0))], 0.028, 4);
        b.addTube(mat, [p.clone().add(v3(bent * 0.5, height * 0.5, 0)), pn.clone().add(v3(0, height * 0.5, 0))], 0.020, 3);
      }
    }
  }
}

export function addInclinedStaircase(
  b: MeshBatcher,
  steelMat: MaterialKey,
  railMat: MaterialKey,
  bottom: THREE.Vector3,
  top: THREE.Vector3,
  width = 0.72
): void {
  const dir = new THREE.Vector3().subVectors(top, bottom);
  const len = dir.length();
  if (len < 0.4) return;
  const side = new THREE.Vector3().crossVectors(dir, v3(0, 1, 0));
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  const hw = width * 0.5;
  for (const sgn of [-1, 1] as const) {
    const off = side.clone().multiplyScalar(sgn * hw);
    b.addCurvedBeam(steelMat, [bottom.clone().add(off), top.clone().add(off)], 0.06, 0.14);
    b.addTube(railMat, [bottom.clone().add(off).add(v3(0, 0.92, 0)), top.clone().add(off).add(v3(0, 0.92, 0))], 0.026, 4);
    b.addTube(railMat, [bottom.clone().add(off), bottom.clone().add(off).add(v3(0, 0.92, 0))], 0.024, 4);
    b.addTube(railMat, [top.clone().add(off), top.clone().add(off).add(v3(0, 0.92, 0))], 0.024, 4);
  }
  const treads = Math.max(4, Math.round(len / 0.36));
  for (let i = 1; i < treads; i++) {
    const t = i / treads;
    const p = new THREE.Vector3().lerpVectors(bottom, top, t);
    b.addCurvedBeam(steelMat, [p.clone().addScaledVector(side, -hw), p.clone().addScaledVector(side, hw)], 0.18, 0.035);
  }
}

export function addBulkheadLadder(
  b: MeshBatcher,
  mat: MaterialKey,
  base: THREE.Vector3,
  height: number,
  axis: 'x' | 'z' = 'x',
  width = 0.42
): void {
  const hw = width * 0.5;
  for (const sgn of [-1, 1] as const) {
    const dx = axis === 'x' ? sgn * hw : 0;
    const dz = axis === 'z' ? sgn * hw : 0;
    b.addTube(mat, [v3(base.x + dx, base.y, base.z + dz), v3(base.x + dx, base.y + height, base.z + dz)], 0.022, 4);
  }
  const rungs = Math.max(3, Math.round(height / 0.34));
  for (let i = 1; i < rungs; i++) {
    const y = base.y + (i / rungs) * height;
    const p0 = v3(base.x - (axis === 'x' ? hw : 0), y, base.z - (axis === 'z' ? hw : 0));
    const p1 = v3(base.x + (axis === 'x' ? hw : 0), y, base.z + (axis === 'z' ? hw : 0));
    b.addTube(mat, [p0, p1], 0.016, 3);
  }
}

export function addGravityDavitBoat(
  b: MeshBatcher,
  steelMat: MaterialKey,
  cableMat: MaterialKey,
  boatMat: MaterialKey,
  trimMat: MaterialKey,
  rustMat: MaterialKey,
  side: 1 | -1,
  span = 4.4,
  mode: 'stowed' | 'dangling' | 'empty' = 'stowed',
  scale = 0.92
): void {
  const sc = scale;
  const tips: THREE.Vector3[] = [];
  for (const sz of [-span * 0.5 * sc, span * 0.5 * sc]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      pts.push(v3(
        side * (0.12 + Math.pow(t, 1.9) * 1.48) * sc,
        (Math.pow(t, 0.78) * 2.85 - Math.pow(Math.max(0, t - 0.72) / 0.28, 2) * 0.18) * sc,
        sz
      ));
    }
    b.addCurvedBeam(steelMat, pts, 0.13 * sc, (t) => lerp(0.26, 0.12, t) * sc);
    b.addBox(rustMat, 0.42 * sc, 0.16 * sc, 0.38 * sc, side * 0.14 * sc, 0.08 * sc, sz);
    tips.push(pts[pts.length - 1]);
  }
  if (mode === 'stowed') {
    for (const tip of tips) {
      b.addTube(cableMat, [tip, tip.clone().add(v3(0, -1.05 * sc, 0))], 0.022, 4);
    }
    b.pushTransform([side * 1.45 * sc, 1.38 * sc, 0], [0.02, 0, side * 0.06], [sc, sc, sc]);
    addModernLifeboat(b, boatMat, trimMat, 'oak_dark', rustMat, span * 1.15, 1.85, 0.88);
    b.popMatrix();
  } else if (mode === 'dangling') {
    // Crookedly suspended by forward cable while aft cable snapped limp!
    b.addTube(cableMat, [tips[1], tips[1].clone().add(v3(0, -1.1 * sc, 0))], 0.022, 4);
    b.addTube(cableMat, solveVerletRope(tips[0], tips[0].clone().add(v3(side * 0.35, -3.2 * sc, -0.25)), 1.06, 10), 0.02, 4);
    b.pushTransform([side * 1.62 * sc, 0.92 * sc, 0.35 * sc], [0.38, side * 0.15, side * 0.24], [sc, sc, sc]);
    addModernLifeboat(b, boatMat, trimMat, 'oak_dark', rustMat, span * 1.15, 1.85, 0.88);
    b.popMatrix();
  } else {
    for (let i = 0; i < 2; i++) {
      const tip = tips[i];
      b.addTube(cableMat, solveVerletRope(tip, tip.clone().add(v3(side * 0.22, -(2.4 + i * 0.7) * sc, 0.18)), 1.08, 8), 0.02, 3);
    }
  }
}

export function addAnchorWindlass(b: MeshBatcher, steelMat: MaterialKey, rustMat: MaterialKey, sc = 1.0): void {
  b.addBox(rustMat, 2.2 * sc, 0.26 * sc, 1.15 * sc, 0, 0.13 * sc, 0);
  b.addBox(steelMat, 0.32 * sc, 0.88 * sc, 0.92 * sc, -0.78 * sc, 0.62 * sc, 0);
  b.addBox(steelMat, 0.32 * sc, 0.88 * sc, 0.92 * sc, 0.78 * sc, 0.62 * sc, 0);
  b.addBox(rustMat, 0.62 * sc, 0.72 * sc, 0.74 * sc, 0, 0.56 * sc, 0);
  b.pushTransform([0, 0.72 * sc, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder(steelMat, 0.34 * sc, 0.34 * sc, 2.85 * sc, 10);
  b.addCylinder(rustMat, 0.48 * sc, 0.48 * sc, 0.28 * sc, 10, 0, -0.48 * sc, 0);
  b.addCylinder(rustMat, 0.48 * sc, 0.48 * sc, 0.28 * sc, 10, 0, 0.48 * sc, 0);
  b.popMatrix();
}

export function addLifebuoy(b: MeshBatcher, pos: THREE.Vector3, facing: 'x' | 'z' = 'x', r = 0.30): void {
  b.pushTransform(pos, facing === 'z' ? [Math.PI * 0.5, 0, 0] : [0, 0, Math.PI * 0.5]);
  b.addTorus('lifebuoy_orange', r, r * 0.24, 12, 5);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.addCylinder('radome_white', r * 0.26, r * 0.26, r * 0.22, 6, Math.cos(a) * r, 0, Math.sin(a) * r);
  }
  b.popMatrix();
}

export function addNavLightBox(b: MeshBatcher, steelMat: MaterialKey, pos: THREE.Vector3, side: 1 | -1): void {
  b.addBox(steelMat, 0.24, 0.30, 0.38, pos.x, pos.y, pos.z);
  b.addCylinder(side > 0 ? 'funnel_crimson' : 'nav_green', 0.085, 0.085, 0.16, 8, pos.x + side * 0.04, pos.y, pos.z + 0.14);
}

export function addHvacUnit(b: MeshBatcher, bodyMat: MaterialKey, louverMat: MaterialKey, w: number, h: number, d: number): void {
  b.addBox(bodyMat, w, h, d, 0, h * 0.5, 0);
  b.addBox(louverMat, w * 0.76, h * 0.62, d + 0.04, 0, h * 0.52, 0);
  b.addCylinder(louverMat, Math.min(w, d) * 0.26, Math.min(w, d) * 0.28, 0.14, 8, 0, h + 0.07, 0);
}

export function addLifeRaftCluster(b: MeshBatcher, cradleMat: MaterialKey, count = 3): void {
  const span = (count - 1) * 0.78;
  b.addBox(cradleMat, span + 0.75, 0.28, 0.62, 0, 0.14, 0);
  for (let i = 0; i < count; i++) {
    const x = -span * 0.5 + i * 0.78;
    b.pushTransform([x, 0.54, 0], [Math.PI * 0.5, 0, 0]);
    b.addLathe('radome_white', [[0.01, -0.58], [0.28, -0.48], [0.30, 0.48], [0.01, 0.58]], 8, true, true);
    b.popMatrix();
  }
}

export function addFunnelDetail(
  b: MeshBatcher,
  mainMat: MaterialKey,
  capMat: MaterialKey,
  louverMat: MaterialKey,
  rX: number,
  rZ: number,
  height: number,
  rake = 0.18
): void {
  b.pushTransform([0, 0, 0], [-rake, 0, 0]);
  b.pushTransform([0, 0, 0], [0, 0, 0], [rX, 1, rZ]);
  b.addCylinder(mainMat, 0.78, 1.0, height, 14, 0, height * 0.5, 0);
  b.addCylinder(capMat, 0.80, 0.80, height * 0.22, 14, 0, height * 0.90, 0);
  b.addCylinder('interior_void', 0.64, 0.64, 0.12, 12, 0, height + 0.04, 0);
  b.popMatrix();
  // Twin exhaust inner stacks + recessed side intake louver grilles + steam whistle pipe!
  for (const sz of [-rZ * 0.28, rZ * 0.28]) {
    b.addCylinder(capMat, rX * 0.24, rX * 0.26, 0.65, 8, 0, height + 0.28, sz);
  }
  for (const side of [-1, 1] as const) {
    b.addBox(louverMat, 0.08, height * 0.34, rZ * 0.78, side * rX * 0.89, height * 0.44, 0);
  }
  b.addTube(capMat, [v3(0, height * 0.15, rZ * 0.98), v3(0, height * 0.96, rZ * 0.82)], 0.055, 5);
  b.addCylinder('brass_tarnished', 0.11, 0.08, 0.28, 6, 0, height * 0.78, rZ * 0.92);
  b.popMatrix();
}

export function addAutocannonTurret(b: MeshBatcher, hullMat: MaterialKey, darkMat: MaterialKey, yaw = 0.4, elev = 0.28): void {
  b.pushTransform([0, 0, 0], [0, yaw, 0]);
  b.addCylinder(darkMat, 0.24, 0.34, 0.55, 8, 0, 0.28, 0);
  b.addBox(hullMat, 0.92, 0.72, 0.10, 0, 0.68, 0.34); // sloped splinter shield
  b.pushTransform([0, 0.66, 0.12], [-elev, 0, 0]);
  for (const sx of [-0.14, 0.14]) {
    b.addTube(darkMat, [v3(sx, 0, -0.15), v3(sx, 0, 1.55)], (t) => lerp(0.055, 0.026, t), 6, true, true);
  }
  b.popMatrix();
  b.popMatrix();
}

export function addFireMonitorTower(b: MeshBatcher, steelMat: MaterialKey, redMat: MaterialKey, height = 3.6): void {
  b.addCylinder(steelMat, 0.22, 0.26, height, 8, 0, height * 0.5, 0);
  b.addCylinder(steelMat, 0.68, 0.58, 0.12, 8, 0, height, 0);
  b.pushTransform([0, height + 0.82, 0]);
  b.addTorus(steelMat, 0.66, 0.026, 10, 4);
  b.popMatrix();
  b.addCylinder(redMat, 0.12, 0.14, 0.52, 6, 0, height + 0.32, 0);
  b.addTube(redMat, [v3(0, height + 0.56, 0), v3(0.45, height + 0.78, 0.35)], (t) => lerp(0.09, 0.04, t), 5, true, true);
}

export function addKnuckleBoomCrane(b: MeshBatcher, baseMat: MaterialKey, boomMat: MaterialKey, yaw = 0.35, sc = 1.0): void {
  b.pushTransform([0, 0, 0], [0, yaw, 0], [sc, sc, sc]);
  b.addCylinder(baseMat, 0.52, 0.62, 2.8, 10, 0, 1.4, 0);
  b.addBox(boomMat, 0.88, 0.92, 1.25, 0, 3.1, 0);
  b.addBox('glass_dark', 0.58, 0.62, 0.72, 0.56, 3.18, 0.25); // operator cab
  b.addTube(boomMat, [v3(0, 3.3, 0.35), v3(0, 6.4, 4.4)], (t) => lerp(0.28, 0.20, t), 6, true, true);
  b.addTube(baseMat, [v3(0, 3.0, 0.85), v3(0, 5.1, 2.7)], 0.09, 5); // hydraulic ram
  b.addTube(boomMat, [v3(0, 6.4, 4.4), v3(0, 5.2, 8.2)], (t) => lerp(0.20, 0.10, t), 6, true, true);
  b.addTube(baseMat, solveVerletRope(v3(0, 5.1, 8.1), v3(0.25, 2.2, 8.4), 1.04, 8), 0.024, 3);
  b.popMatrix();
}

export function addSatcomRadome(b: MeshBatcher, steelMat: MaterialKey, r = 0.58, pedH = 0.65): void {
  b.addCylinder(steelMat, r * 0.42, r * 0.52, pedH, 8, 0, pedH * 0.5, 0);
  b.addSphere('radome_white', r, 10, 7, 0, pedH + r * 0.78, 0);
}

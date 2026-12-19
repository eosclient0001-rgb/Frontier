import * as THREE from 'three';
import { MaterialLibrary, type MaterialKey } from './materials';
import { clamp, lerp } from './rng';
import type { SceneStats } from './types';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Bucket {
  pos: number[];
  norm: number[];
}

const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _n0 = new THREE.Vector3();
const _n1 = new THREE.Vector3();
const _n2 = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _fn = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _nm = new THREE.Matrix3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

function safeNormalize(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z);
  if (len < 1e-8) return [0, 1, 0];
  return [x / len, y / len, z / len];
}

export function v3(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z);
}

/**
 * Generates a physics-like hanging catenary curve between `a` and `b`.
 */
export function catenaryPoints(
  a: THREE.Vector3,
  b: THREE.Vector3,
  sag: number,
  segments = 12,
  sway?: THREE.Vector3
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    const drop = 4 * t * (1 - t) * sag;
    p.y -= drop;
    if (sway) {
      p.addScaledVector(sway, Math.sin(t * Math.PI));
    }
    pts.push(p);
  }
  return pts;
}

/**
 * High-performance deterministic geometry batcher that groups geometry by MaterialKey
 * inside a logical AAA node (e.g. Hull_OuterPlating, Superstructure, Rigging), keeping
 * crisp hard edges vs smooth curved normals by construction (zero muddy auto-averaging
 * across 90-degree corners, zero faceted blobs on curved hulls).
 */
export class MeshBatcher {
  private readonly buckets = new Map<MaterialKey, Bucket>();
  private readonly stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private cur = this.stack[0];
  private readonly curNormal = new THREE.Matrix3();
  private hasTransform = false;

  private updateNormalMatrix(): void {
    this.curNormal.getNormalMatrix(this.cur);
  }

  pushMatrix(m?: THREE.Matrix4): void {
    const next = this.cur.clone();
    if (m) next.multiply(m);
    this.stack.push(next);
    this.cur = next;
    this.hasTransform = true;
    this.updateNormalMatrix();
  }

  pushTransform(
    pos?: [number, number, number] | THREE.Vector3,
    rot?: [number, number, number] | THREE.Euler,
    scale?: [number, number, number] | THREE.Vector3
  ): void {
    if (pos) {
      if (Array.isArray(pos)) _p.set(pos[0], pos[1], pos[2]);
      else _p.copy(pos);
    } else _p.set(0, 0, 0);

    if (rot) {
      if (Array.isArray(rot)) _q.setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ'));
      else _q.setFromEuler(rot);
    } else _q.identity();

    if (scale) {
      if (Array.isArray(scale)) _s.set(scale[0], scale[1], scale[2]);
      else _s.copy(scale);
    } else _s.set(1, 1, 1);

    _m.compose(_p, _q, _s);
    this.pushMatrix(_m);
  }

  popMatrix(): void {
    if (this.stack.length <= 1) return;
    this.stack.pop();
    this.cur = this.stack[this.stack.length - 1];
    this.hasTransform = this.stack.length > 1;
    this.updateNormalMatrix();
  }

  private bucket(mat: MaterialKey): Bucket {
    let b = this.buckets.get(mat);
    if (!b) {
      b = { pos: [], norm: [] };
      this.buckets.set(mat, b);
    }
    return b;
  }

  private emitRaw(
    b: Bucket,
    ax: number, ay: number, az: number, anx: number, any: number, anz: number,
    bx: number, by: number, bz: number, bnx: number, bny: number, bnz: number,
    cx: number, cy: number, cz: number, cnx: number, cny: number, cnz: number
  ): void {
    if (!this.hasTransform) {
      b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      b.norm.push(anx, any, anz, bnx, bny, bnz, cnx, cny, cnz);
      return;
    }
    _v0.set(ax, ay, az).applyMatrix4(this.cur);
    _v1.set(bx, by, bz).applyMatrix4(this.cur);
    _v2.set(cx, cy, cz).applyMatrix4(this.cur);
    _n0.set(anx, any, anz).applyMatrix3(this.curNormal).normalize();
    _n1.set(bnx, bny, bnz).applyMatrix3(this.curNormal).normalize();
    _n2.set(cnx, cny, cnz).applyMatrix3(this.curNormal).normalize();
    b.pos.push(_v0.x, _v0.y, _v0.z, _v1.x, _v1.y, _v1.z, _v2.x, _v2.y, _v2.z);
    b.norm.push(_n0.x, _n0.y, _n0.z, _n1.x, _n1.y, _n1.z, _n2.x, _n2.y, _n2.z);
  }

  addFlatTri(mat: MaterialKey, a: Vec3, b: Vec3, c: Vec3): void {
    _e1.set(b.x - a.x, b.y - a.y, b.z - a.z);
    _e2.set(c.x - a.x, c.y - a.y, c.z - a.z);
    _fn.crossVectors(_e1, _e2);
    const len = _fn.length();
    if (len < 1e-10) return;
    _fn.divideScalar(len);
    this.emitRaw(
      this.bucket(mat),
      a.x, a.y, a.z, _fn.x, _fn.y, _fn.z,
      b.x, b.y, b.z, _fn.x, _fn.y, _fn.z,
      c.x, c.y, c.z, _fn.x, _fn.y, _fn.z
    );
  }

  addSmoothTri(mat: MaterialKey, a: Vec3, b: Vec3, c: Vec3, na: Vec3, nb: Vec3, nc: Vec3): void {
    const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z;
    const e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    if (cx * cx + cy * cy + cz * cz < 1e-16) return;
    this.emitRaw(
      this.bucket(mat),
      a.x, a.y, a.z, na.x, na.y, na.z,
      b.x, b.y, b.z, nb.x, nb.y, nb.z,
      c.x, c.y, c.z, nc.x, nc.y, nc.z
    );
  }

  addFlatQuad(mat: MaterialKey, a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
    this.addFlatTri(mat, a, b, c);
    this.addFlatTri(mat, a, c, d);
  }

  addSmoothQuad(
    mat: MaterialKey,
    a: Vec3, b: Vec3, c: Vec3, d: Vec3,
    na: Vec3, nb: Vec3, nc: Vec3, nd: Vec3
  ): void {
    this.addSmoothTri(mat, a, b, c, na, nb, nc);
    this.addSmoothTri(mat, a, c, d, na, nc, nd);
  }

  /**
   * Builds a solid axis-aligned box centered at (cx, cy, cz) with crisp hard normals.
   */
  addBox(
    mat: MaterialKey,
    sx: number, sy: number, sz: number,
    cx = 0, cy = 0, cz = 0
  ): void {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const x0 = cx - hx, x1 = cx + hx;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;
    const p000 = { x: x0, y: y0, z: z0 };
    const p100 = { x: x1, y: y0, z: z0 };
    const p010 = { x: x0, y: y1, z: z0 };
    const p110 = { x: x1, y: y1, z: z0 };
    const p001 = { x: x0, y: y0, z: z1 };
    const p101 = { x: x1, y: y0, z: z1 };
    const p011 = { x: x0, y: y1, z: z1 };
    const p111 = { x: x1, y: y1, z: z1 };
    // +X
    this.addFlatQuad(mat, p101, p100, p110, p111);
    // -X
    this.addFlatQuad(mat, p000, p001, p011, p010);
    // +Y
    this.addFlatQuad(mat, p011, p111, p110, p010);
    // -Y
    this.addFlatQuad(mat, p000, p100, p101, p001);
    // +Z
    this.addFlatQuad(mat, p001, p101, p111, p011);
    // -Z
    this.addFlatQuad(mat, p100, p000, p010, p110);
  }

  /**
   * Builds a tapered cylinder along Y centered at (cx, cy, cz) with smooth sides
   * and crisp flat endcaps.
   */
  addCylinder(
    mat: MaterialKey,
    rTop: number,
    rBot: number,
    height: number,
    radialSegs = 12,
    cx = 0, cy = 0, cz = 0,
    capTop = true,
    capBot = true,
    capMat?: MaterialKey
  ): void {
    const y0 = cy - height * 0.5;
    const y1 = cy + height * 0.5;
    const dr = rBot - rTop;
    const slopeLen = Math.hypot(height, dr) || 1;
    const ny = dr / slopeLen;
    const nr = height / slopeLen;
    const cMat = capMat ?? mat;

    const topPts: Vec3[] = [];
    const botPts: Vec3[] = [];
    const norms: Vec3[] = [];
    for (let i = 0; i <= radialSegs; i++) {
      const a = (i / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Use (cos, -sin) so increasing i goes CCW when viewed from +Y -> outward normal!
      topPts.push({ x: cx + ca * rTop, y: y1, z: cz - sa * rTop });
      botPts.push({ x: cx + ca * rBot, y: y0, z: cz - sa * rBot });
      norms.push({ x: ca * nr, y: ny, z: -sa * nr });
    }
    for (let i = 0; i < radialSegs; i++) {
      this.addSmoothQuad(
        mat,
        botPts[i], botPts[i + 1], topPts[i + 1], topPts[i],
        norms[i], norms[i + 1], norms[i + 1], norms[i]
      );
      if (capTop && rTop > 1e-5) {
        this.addFlatTri(cMat, { x: cx, y: y1, z: cz }, topPts[i], topPts[i + 1]);
      }
      if (capBot && rBot > 1e-5) {
        this.addFlatTri(cMat, { x: cx, y: y0, z: cz }, botPts[i + 1], botPts[i]);
      }
    }
  }

  /**
   * Tapering cylinder (mast/spar/yard) along Y from y=0 to y=height with a jagged
   * splintered broken top (and optionally bottom) so snapped masts never look cleanly sawed.
   */
  addSplinteredMast(
    mat: MaterialKey,
    splinterMat: MaterialKey,
    rBot: number,
    rTop: number,
    height: number,
    radialSegs = 14,
    breakTop = true,
    breakBot = false,
    seed = 7
  ): void {
    const teeth = radialSegs;
    const topY: number[] = [];
    const botY: number[] = [];
    const splinterLen = Math.min(height * 0.22, Math.max(0.45, rTop * 4.8));
    const botSplinterLen = Math.min(height * 0.22, Math.max(0.45, rBot * 4.2));

    for (let i = 0; i < teeth; i++) {
      const h1 = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 39.346 + seed * 11.135) * 24634.6345;
      const r2 = h2 - Math.floor(h2);
      const toothTop = (i % 2 === 0 ? 0.45 + r1 * 0.55 : r1 * 0.35) * splinterLen;
      const toothBot = (i % 2 === 1 ? 0.45 + r2 * 0.55 : r2 * 0.35) * botSplinterLen;
      topY.push(breakTop ? height - splinterLen * 0.35 + toothTop : height);
      botY.push(breakBot ? botSplinterLen * 0.35 - toothBot : 0);
    }

    const botPts: Vec3[] = [];
    const topPts: Vec3[] = [];
    const norms: Vec3[] = [];
    for (let i = 0; i <= teeth; i++) {
      const idx = i % teeth;
      const a = (i / teeth) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ty = topY[idx];
      const by = botY[idx];
      const rt = lerp(rBot, rTop, clamp(ty / (height || 1), 0, 1.1));
      const rb = lerp(rBot, rTop, clamp(by / (height || 1), -0.1, 1));
      topPts.push({ x: ca * rt, y: ty, z: -sa * rt });
      botPts.push({ x: ca * rb, y: by, z: -sa * rb });
      norms.push({ x: ca, y: 0, z: -sa });
    }
    for (let i = 0; i < teeth; i++) {
      this.addSmoothQuad(
        mat,
        botPts[i], botPts[i + 1], topPts[i + 1], topPts[i],
        norms[i], norms[i + 1], norms[i + 1], norms[i]
      );
      if (breakTop) {
        const apex = { x: 0, y: height - splinterLen * 0.15, z: 0 };
        this.addFlatTri(splinterMat, apex, topPts[i], topPts[i + 1]);
      } else {
        this.addFlatTri(mat, { x: 0, y: height, z: 0 }, topPts[i], topPts[i + 1]);
      }
      if (breakBot) {
        const apex = { x: 0, y: botSplinterLen * 0.15, z: 0 };
        this.addFlatTri(splinterMat, apex, botPts[i + 1], botPts[i]);
      } else {
        this.addFlatTri(mat, { x: 0, y: 0, z: 0 }, botPts[i + 1], botPts[i]);
      }
    }
  }

  /**
   * Axisymmetric smooth lathe revolved around Y. `profile` is array of [radius, y]
   * ordered bottom-to-top. Duplicate a [r, y] point to create a crisp crease.
   */
  addLathe(
    mat: MaterialKey,
    profile: Array<[number, number]>,
    radialSegs = 16,
    capBottom = true,
    capTop = true
  ): void {
    const n = profile.length;
    if (n < 2) return;
    const profNorms: Array<[number, number]> = [];
    for (let j = 0; j < n; j++) {
      const [r, y] = profile[j];
      const prev = j > 0 ? profile[j - 1] : null;
      const next = j < n - 1 ? profile[j + 1] : null;
      const samePrev = prev && Math.hypot(r - prev[0], y - prev[1]) < 1e-5;
      const sameNext = next && Math.hypot(r - next[0], y - next[1]) < 1e-5;
      let p0 = prev && !samePrev ? prev : profile[j];
      let p1 = next && !sameNext ? next : profile[j];
      if (p0 === p1 && prev) p0 = prev;
      if (p0 === p1 && next) p1 = next;
      const dr = p1[0] - p0[0];
      const dy = p1[1] - p0[1];
      // Outward normal for bottom-to-top profile: (dy, -dr)
      const len = Math.hypot(dy, dr) || 1;
      profNorms.push([dy / len, -dr / len]);
    }

    for (let j = 0; j < n - 1; j++) {
      const [r0, y0] = profile[j];
      const [r1, y1] = profile[j + 1];
      if (Math.hypot(r1 - r0, y1 - y0) < 1e-6) continue;
      const [nr0, ny0] = profNorms[j];
      const [nr1, ny1] = profNorms[j + 1];
      for (let i = 0; i < radialSegs; i++) {
        const a0 = (i / radialSegs) * Math.PI * 2;
        const a1 = ((i + 1) / radialSegs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const p00 = { x: c0 * r0, y: y0, z: -s0 * r0 };
        const p10 = { x: c1 * r0, y: y0, z: -s1 * r0 };
        const p11 = { x: c1 * r1, y: y1, z: -s1 * r1 };
        const p01 = { x: c0 * r1, y: y1, z: -s0 * r1 };
        const n00 = { x: c0 * nr0, y: ny0, z: -s0 * nr0 };
        const n10 = { x: c1 * nr0, y: ny0, z: -s1 * nr0 };
        const n11 = { x: c1 * nr1, y: ny1, z: -s1 * nr1 };
        const n01 = { x: c0 * nr1, y: ny1, z: -s0 * nr1 };
        if (r0 > 1e-5) {
          this.addSmoothTri(mat, p00, p10, p11, n00, n10, n11);
        }
        if (r1 > 1e-5) {
          this.addSmoothTri(mat, p00, p11, p01, n00, n11, n01);
        }
      }
    }

    if (capBottom && profile[0][0] > 1e-5) {
      const [r0, y0] = profile[0];
      const c = { x: 0, y: y0, z: 0 };
      for (let i = 0; i < radialSegs; i++) {
        const a0 = (i / radialSegs) * Math.PI * 2;
        const a1 = ((i + 1) / radialSegs) * Math.PI * 2;
        this.addFlatTri(
          mat,
          c,
          { x: Math.cos(a1) * r0, y: y0, z: -Math.sin(a1) * r0 },
          { x: Math.cos(a0) * r0, y: y0, z: -Math.sin(a0) * r0 }
        );
      }
    }
    if (capTop && profile[n - 1][0] > 1e-5) {
      const [rt, yt] = profile[n - 1];
      const c = { x: 0, y: yt, z: 0 };
      for (let i = 0; i < radialSegs; i++) {
        const a0 = (i / radialSegs) * Math.PI * 2;
        const a1 = ((i + 1) / radialSegs) * Math.PI * 2;
        this.addFlatTri(
          mat,
          c,
          { x: Math.cos(a0) * rt, y: yt, z: -Math.sin(a0) * rt },
          { x: Math.cos(a1) * rt, y: yt, z: -Math.sin(a1) * rt }
        );
      }
    }
  }

  /**
   * Smooth sphere (UV) centered at (cx, cy, cz) with optional non-uniform scale.
   */
  addSphere(
    mat: MaterialKey,
    r: number,
    uSegs = 12,
    vSegs = 8,
    cx = 0, cy = 0, cz = 0,
    sx = 1, sy = 1, sz = 1
  ): void {
    const profile: Array<[number, number]> = [];
    for (let j = 0; j <= vSegs; j++) {
      const phi = -Math.PI * 0.5 + (j / vSegs) * Math.PI;
      profile.push([Math.max(0, Math.cos(phi) * r), Math.sin(phi) * r]);
    }
    this.pushTransform([cx, cy, cz], undefined, [sx, sy, sz]);
    this.addLathe(mat, profile, uSegs, false, false);
    this.popMatrix();
  }

  /**
   * Parallel-transport (twist-free Bishop frame) smooth tube along a 3D curve.
   */
  addTube(
    mat: MaterialKey,
    points: THREE.Vector3[],
    radiusFn: number | ((t: number) => number),
    radialSegs = 8,
    capStart = true,
    capEnd = true,
    ellipseRatio = 1
  ): void {
    const m = points.length;
    if (m < 2) return;
    const tangents: THREE.Vector3[] = [];
    for (let i = 0; i < m; i++) {
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(m - 1, i + 1)];
      const t = new THREE.Vector3().subVectors(next, prev);
      if (t.lengthSq() < 1e-12) t.set(0, 1, 0);
      else t.normalize();
      tangents.push(t);
    }

    const normals: THREE.Vector3[] = [];
    const binormals: THREE.Vector3[] = [];
    const t0 = tangents[0];
    const ref = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const n0 = new THREE.Vector3().crossVectors(t0, ref).normalize();
    const b0 = new THREE.Vector3().crossVectors(t0, n0).normalize();
    normals.push(n0);
    binormals.push(b0);

    const rotQ = new THREE.Quaternion();
    for (let i = 1; i < m; i++) {
      const prevT = tangents[i - 1];
      const curT = tangents[i];
      const prevN = normals[i - 1].clone();
      const dot = clamp(prevT.dot(curT), -1, 1);
      if (dot < 0.999999) {
        const axis = new THREE.Vector3().crossVectors(prevT, curT);
        if (axis.lengthSq() > 1e-12) {
          axis.normalize();
          rotQ.setFromAxisAngle(axis, Math.acos(dot));
          prevN.applyQuaternion(rotQ);
        }
      }
      prevN.addScaledVector(curT, -prevN.dot(curT)).normalize();
      const curB = new THREE.Vector3().crossVectors(curT, prevN).normalize();
      normals.push(prevN);
      binormals.push(curB);
    }

    const rings: Vec3[][] = [];
    const rNorms: Vec3[][] = [];
    for (let i = 0; i < m; i++) {
      const t = i / (m - 1);
      const r = typeof radiusFn === 'number' ? radiusFn : radiusFn(t);
      const p = points[i];
      const n = normals[i];
      const b = binormals[i];
      const ring: Vec3[] = [];
      const rn: Vec3[] = [];
      for (let j = 0; j <= radialSegs; j++) {
        // Check winding: (n, b, tang) is right-handed because b = t x n -> n x b = t!
        // As j increases with angle a, dP/da = -sin(a)*n + cos(a)*b.
        // Cross (dP/dt) x (dP/da) = t x (-sin*n + cos*b) = -sin*b - cos*n = -radial (INWARD).
        // So (dP/da) x (dP/dt) is OUTWARD -> quad (p[i][j], p[i][j+1], p[i+1][j+1], p[i+1][j])!
        const a = (j / radialSegs) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const rx = r * ca;
        const ry = r * sa * ellipseRatio;
        ring.push({
          x: p.x + n.x * rx + b.x * ry,
          y: p.y + n.y * rx + b.y * ry,
          z: p.z + n.z * rx + b.z * ry,
        });
        const nx = (ca * n.x + (sa / ellipseRatio) * b.x);
        const ny = (ca * n.y + (sa / ellipseRatio) * b.y);
        const nz = (ca * n.z + (sa / ellipseRatio) * b.z);
        const [snx, sny, snz] = safeNormalize(nx, ny, nz);
        rn.push({ x: snx, y: sny, z: snz });
      }
      rings.push(ring);
      rNorms.push(rn);
    }

    for (let i = 0; i < m - 1; i++) {
      for (let j = 0; j < radialSegs; j++) {
        this.addSmoothQuad(
          mat,
          rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j],
          rNorms[i][j], rNorms[i][j + 1], rNorms[i + 1][j + 1], rNorms[i + 1][j]
        );
      }
    }
    if (capStart) {
      const c = points[0];
      for (let j = 0; j < radialSegs; j++) {
        this.addFlatTri(mat, c, rings[0][j + 1], rings[0][j]);
      }
    }
    if (capEnd) {
      const c = points[m - 1];
      for (let j = 0; j < radialSegs; j++) {
        this.addFlatTri(mat, c, rings[m - 1][j], rings[m - 1][j + 1]);
      }
    }
  }

  /**
   * Swept rectangular-section curved beam along `points` oriented by `upDirs`
   * (or fallback world Y). Crisp hard normals along each of the 4 beam faces —
   * ideal for curved oak ribs, steel transverse web frames, individual curved hull
   * planking strakes, wales, keel, stempost, and deck beams.
   */
  addCurvedBeam(
    mat: MaterialKey,
    points: THREE.Vector3[],
    widthFn: number | ((t: number) => number),   // along binormal (sideways)
    depthFn: number | ((t: number) => number),   // along normal (outward/up)
    upDirs?: THREE.Vector3[],
    capStart = true,
    capEnd = true,
    endCapMat?: MaterialKey,
    splinterStart = false,
    splinterEnd = false
  ): void {
    const m = points.length;
    if (m < 2) return;
    const cMat = endCapMat ?? mat;
    const corners: [Vec3, Vec3, Vec3, Vec3][] = [];
    for (let i = 0; i < m; i++) {
      const t = i / (m - 1);
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(m - 1, i + 1)];
      const tang = new THREE.Vector3().subVectors(next, prev);
      if (tang.lengthSq() < 1e-12) tang.set(0, 1, 0);
      else tang.normalize();

      let up = upDirs ? upDirs[i].clone() : new THREE.Vector3(0, 1, 0);
      if (Math.abs(up.dot(tang)) > 0.96) {
        up.set(1, 0, 0);
      }
      // side = up x tang -> then (side, n, tang) right-handed (side x n = tang)
      const side = new THREE.Vector3().crossVectors(up, tang).normalize();
      const n = new THREE.Vector3().crossVectors(tang, side).normalize();

      const hw = (typeof widthFn === 'number' ? widthFn : widthFn(t)) * 0.5;
      const hd = (typeof depthFn === 'number' ? depthFn : depthFn(t)) * 0.5;
      const p = points[i];

      let j0 = 0, j1 = 0, j2 = 0, j3 = 0;
      if (splinterEnd && i === m - 1) {
        const sp = Math.max(hw, hd) * 2.8;
        j0 = sp * 0.85; j1 = -sp * 0.25; j2 = sp * 0.55; j3 = -sp * 0.45;
      } else if (splinterStart && i === 0) {
        const sp = Math.max(hw, hd) * 2.8;
        j0 = -sp * 0.75; j1 = sp * 0.3; j2 = -sp * 0.5; j3 = sp * 0.4;
      }

      // Order CCW around +tang: c0=(+s,+n), c1=(-s,+n), c2=(-s,-n), c3=(+s,-n)
      const mk = (ks: number, kn: number, jt: number): Vec3 => ({
        x: p.x + side.x * hw * ks + n.x * hd * kn + tang.x * jt,
        y: p.y + side.y * hw * ks + n.y * hd * kn + tang.y * jt,
        z: p.z + side.z * hw * ks + n.z * hd * kn + tang.z * jt,
      });
      corners.push([mk(1, 1, j0), mk(-1, 1, j1), mk(-1, -1, j2), mk(1, -1, j3)]);
    }

    for (let i = 0; i < m - 1; i++) {
      const a = corners[i];
      const b = corners[i + 1];
      for (let f = 0; f < 4; f++) {
        const fn = (f + 1) % 4;
        // (a[fn] - a[f]) x (b[f] - a[f]) points outward because c0..c3 are CCW around +tang
        this.addFlatQuad(mat, a[f], a[fn], b[fn], b[f]);
      }
    }
    if (capStart) {
      const a = corners[0];
      this.addFlatQuad(cMat, a[0], a[3], a[2], a[1]);
    }
    if (capEnd) {
      const b = corners[m - 1];
      this.addFlatQuad(cMat, b[0], b[1], b[2], b[3]);
    }
  }

  /**
   * Closed or partial torus in the XZ plane (axis along Y), centered at origin.
   */
  addTorus(
    mat: MaterialKey,
    majorR: number,
    minorR: number,
    majorSegs = 14,
    minorSegs = 7,
    arc = Math.PI * 2,
    capEnds = false
  ): void {
    const pts: THREE.Vector3[] = [];
    const closed = arc >= Math.PI * 2 - 1e-4;
    for (let i = 0; i <= majorSegs; i++) {
      const a = (i / majorSegs) * arc;
      pts.push(new THREE.Vector3(Math.cos(a) * majorR, 0, Math.sin(a) * majorR));
    }
    if (closed) {
      // Exact analytic ring avoiding seam twist
      for (let i = 0; i < majorSegs; i++) {
        const a0 = (i / majorSegs) * Math.PI * 2;
        const a1 = ((i + 1) / majorSegs) * Math.PI * 2;
        const ca0 = Math.cos(a0), sa0 = Math.sin(a0);
        const ca1 = Math.cos(a1), sa1 = Math.sin(a1);
        for (let j = 0; j < minorSegs; j++) {
          const b0 = (j / minorSegs) * Math.PI * 2;
          const b1 = ((j + 1) / minorSegs) * Math.PI * 2;
          const cb0 = Math.cos(b0), sb0 = Math.sin(b0);
          const cb1 = Math.cos(b1), sb1 = Math.sin(b1);
          const pt = (ca: number, sa: number, cb: number, sb: number): [Vec3, Vec3] => {
            const rr = majorR + minorR * cb;
            return [
              { x: ca * rr, y: minorR * sb, z: -sa * rr },
              { x: ca * cb, y: sb, z: -sa * cb },
            ];
          };
          const [p00, n00] = pt(ca0, sa0, cb0, sb0);
          const [p10, n10] = pt(ca1, sa1, cb0, sb0);
          const [p11, n11] = pt(ca1, sa1, cb1, sb1);
          const [p01, n01] = pt(ca0, sa0, cb1, sb1);
          this.addSmoothQuad(mat, p00, p10, p11, p01, n00, n10, n11, n01);
        }
      }
    } else {
      this.addTube(mat, pts, minorR, minorSegs, capEnds, capEnds);
    }
  }

  /**
   * Extrudes a 2D closed polygon (CCW in XZ when viewed from +Y, i.e., x=right, z=down-screen:
   * (x0, -z0) standard math CCW) from y0 to y1, with optional per-edge smooth/hard walls.
   */
  addExtrudedPoly(
    mat: MaterialKey,
    polyXZ: Array<[number, number]>,
    y0: number,
    y1: number,
    smoothSides = false,
    capBot = true,
    capTop = true,
    topMat?: MaterialKey,
    botMat?: MaterialKey
  ): void {
    const n = polyXZ.length;
    if (n < 3) return;
    // Ensure CCW when viewed from +Y: signed area = sum((x_i)*(z_{i+1}) - (x_{i+1})*(z_i))
    // In XZ with +Y up, viewing from +Y has +X right and +Z down. CCW in that view means
    // negative signed area in standard (x, z) formula!
    let area2 = 0;
    for (let i = 0; i < n; i++) {
      const [x0, z0] = polyXZ[i];
      const [x1, z1] = polyXZ[(i + 1) % n];
      area2 += x0 * z1 - x1 * z0;
    }
    const pts = area2 > 0 ? [...polyXZ].reverse() : polyXZ;

    const vNorms: Vec3[] = [];
    if (smoothSides) {
      for (let i = 0; i < n; i++) {
        const [xp, zp] = pts[(i - 1 + n) % n];
        const [xc, zc] = pts[i];
        const [xn, zn] = pts[(i + 1) % n];
        // Edge (dx, dz): outward normal when viewed from +Y (CCW) is (-dz, dx)
        const dx1 = xc - xp, dz1 = zc - zp;
        const dx2 = xn - xc, dz2 = zn - zc;
        const [nx, , nz] = safeNormalize(-dz1 - dz2, 0, dx1 + dx2);
        vNorms.push({ x: nx, y: 0, z: nz });
      }
    }

    for (let i = 0; i < n; i++) {
      const inext = (i + 1) % n;
      const [x0, z0] = pts[i];
      const [x1, z1] = pts[inext];
      const b0 = { x: x0, y: y0, z: z0 };
      const b1 = { x: x1, y: y0, z: z1 };
      const t1 = { x: x1, y: y1, z: z1 };
      const t0 = { x: x0, y: y1, z: z0 };
      if (smoothSides) {
        this.addSmoothQuad(mat, b0, b1, t1, t0, vNorms[i], vNorms[inext], vNorms[inext], vNorms[i]);
      } else {
        this.addFlatQuad(mat, b0, b1, t1, t0);
      }
    }

    // Centroid fan (works for convex & star-shaped polygons like rounded superstructures)
    let cx = 0, cz = 0;
    for (const [x, z] of pts) { cx += x; cz += z; }
    cx /= n; cz /= n;
    const tMat = topMat ?? mat;
    const bMat = botMat ?? mat;
    if (capTop) {
      const ct = { x: cx, y: y1, z: cz };
      for (let i = 0; i < n; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[(i + 1) % n];
        this.addFlatTri(tMat, ct, { x: x0, y: y1, z: z0 }, { x: x1, y: y1, z: z1 });
      }
    }
    if (capBot) {
      const cb = { x: cx, y: y0, z: cz };
      for (let i = 0; i < n; i++) {
        const [x0, z0] = pts[i];
        const [x1, z1] = pts[(i + 1) % n];
        this.addFlatTri(bMat, cb, { x: x1, y: y0, z: z1 }, { x: x0, y: y0, z: z0 });
      }
    }
  }

  /**
   * Lofts between stacked closed 3D rings (all same length, CCW when viewed from +axis).
   */
  addLoftRings(
    mat: MaterialKey,
    rings: Vec3[][],
    smoothAround = true,
    smoothAlong = true,
    capStart = false,
    capEnd = false,
    startCapMat?: MaterialKey,
    endCapMat?: MaterialKey
  ): void {
    const nr = rings.length;
    if (nr < 2) return;
    const ns = rings[0].length;
    const norms: Vec3[][] = [];

    for (let r = 0; r < nr; r++) {
      const row: Vec3[] = [];
      for (let s = 0; s < ns; s++) {
        const sp = (s - 1 + ns) % ns;
        const sn = (s + 1) % ns;
        const rp = Math.max(0, r - 1);
        const rn = Math.min(nr - 1, r + 1);
        const dsx = rings[r][sn].x - rings[r][sp].x;
        const dsy = rings[r][sn].y - rings[r][sp].y;
        const dsz = rings[r][sn].z - rings[r][sp].z;
        const drx = rings[rn][s].x - rings[rp][s].x;
        const dry = rings[rn][s].y - rings[rp][s].y;
        const drz = rings[rn][s].z - rings[rp][s].z;
        const [nx, ny, nz] = safeNormalize(
          dsy * drz - dsz * dry,
          dsz * drx - dsx * drz,
          dsx * dry - dsy * drx
        );
        row.push({ x: nx, y: ny, z: nz });
      }
      norms.push(row);
    }

    for (let r = 0; r < nr - 1; r++) {
      for (let s = 0; s < ns; s++) {
        const sn = (s + 1) % ns;
        const a = rings[r][s], b = rings[r][sn], c = rings[r + 1][sn], d = rings[r + 1][s];
        if (smoothAround && smoothAlong) {
          this.addSmoothQuad(mat, a, b, c, d, norms[r][s], norms[r][sn], norms[r + 1][sn], norms[r + 1][s]);
        } else {
          this.addFlatQuad(mat, a, b, c, d);
        }
      }
    }

    const cap = (ring: Vec3[], flip: boolean, cMat: MaterialKey) => {
      let cx = 0, cy = 0, cz = 0;
      for (const p of ring) { cx += p.x; cy += p.y; cz += p.z; }
      const c = { x: cx / ns, y: cy / ns, z: cz / ns };
      for (let s = 0; s < ns; s++) {
        const sn = (s + 1) % ns;
        if (flip) this.addFlatTri(cMat, c, ring[sn], ring[s]);
        else this.addFlatTri(cMat, c, ring[s], ring[sn]);
      }
    };
    if (capStart) cap(rings[0], true, startCapMat ?? mat);
    if (capEnd) cap(rings[nr - 1], false, endCapMat ?? mat);
  }

  /**
   * Builds a thick double-sided parametric shell grid with optional ragged breach cutouts!
   * Emits smooth outer shell, smooth inward-offset inner shell, AND crisp hard-edged rim walls
   * along every boundary edge (both outer borders and internal breach holes).
   *
   * `pts` is indexed `pts[i][j]` for `i in [0..nu]`, `j in [0..nv]`.
   * When `flipWinding = false`, outer normal follows `(dP/du) x (dP/dv)`.
   * When `flipWinding = true`, outer normal follows `(dP/dv) x (dP/du)`.
   */
  addThickShellGrid(
    pts: Vec3[][],
    thickness: number | ((i: number, j: number) => number),
    cellActive: (i: number, j: number) => boolean,
    outerMat: (i: number, j: number) => MaterialKey,
    innerMat: MaterialKey,
    rimMat: MaterialKey,
    flipWinding: boolean,
    closeBorders = { u0: true, u1: true, v0: false, v1: true },
    smoothMask?: (i: number, j: number) => number // < 0 inside hole, >= 0 solid; snaps boundary verts to 0 contour!
  ): void {
    const nu = pts.length - 1;
    const nv = pts[0].length - 1;
    if (nu < 1 || nv < 1) return;

    const active: boolean[][] = Array.from({ length: nu }, (_, i) =>
      Array.from({ length: nv }, (_, j) => cellActive(i, j))
    );

    // Clone & optionally relax/snap active boundary vertices onto the exact jagged
    // fracture isocontour so curved breaches & split lines NEVER look voxel stair-stepped!
    const workPts: Vec3[][] = pts.map((row) => row.map((p) => ({ x: p.x, y: p.y, z: p.z })));
    if (smoothMask) {
      const phi: number[][] = Array.from({ length: nu + 1 }, (_, i) =>
        Array.from({ length: nv + 1 }, (_, j) => smoothMask(i, j))
      );
      for (let i = 1; i < nu; i++) {
        for (let j = 1; j < nv; j++) {
          let actN = 0;
          let inactN = 0;
          for (let di = -1; di <= 0; di++) {
            for (let dj = -1; dj <= 0; dj++) {
              if (active[i + di][j + dj]) actN++;
              else inactN++;
            }
          }
          if (actN > 0 && inactN > 0) {
            const p0 = pts[i][j];
            const f0 = phi[i][j];
            let sx = 0, sy = 0, sz = 0, sw = 0;
            const nbrs = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]];
            for (const [ni, nj] of nbrs) {
              const fn = phi[ni][nj];
              if ((f0 >= 0) !== (fn >= 0)) {
                const denom = f0 - fn;
                const t = Math.abs(denom) > 1e-6 ? clamp(f0 / denom, 0.05, 0.92) : 0.5;
                const pn = pts[ni][nj];
                sx += lerp(p0.x, pn.x, t);
                sy += lerp(p0.y, pn.y, t);
                sz += lerp(p0.z, pn.z, t);
                sw += 1;
              }
            }
            if (sw > 0) {
              workPts[i][j] = { x: sx / sw, y: sy / sw, z: sz / sw };
            }
          }
        }
      }
    }

    // Smooth outer normals computed from original un-warped parametric grid (keeps hull shading silky!)
    const nrm: Vec3[][] = Array.from({ length: nu + 1 }, () =>
      Array.from({ length: nv + 1 }, () => ({ x: 0, y: 0, z: 0 }))
    );
    const inPts: Vec3[][] = Array.from({ length: nu + 1 }, () =>
      new Array<Vec3>(nv + 1)
    );
    const inNrm: Vec3[][] = Array.from({ length: nu + 1 }, () =>
      new Array<Vec3>(nv + 1)
    );

    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const ip = Math.max(0, i - 1), inx = Math.min(nu, i + 1);
        const jp = Math.max(0, j - 1), jnx = Math.min(nv, j + 1);
        const dux = pts[inx][j].x - pts[ip][j].x;
        const duy = pts[inx][j].y - pts[ip][j].y;
        const duz = pts[inx][j].z - pts[ip][j].z;
        const dvx = pts[i][jnx].x - pts[i][jp].x;
        const dvy = pts[i][jnx].y - pts[i][jp].y;
        const dvz = pts[i][jnx].z - pts[i][jp].z;
        let nx = duy * dvz - duz * dvy;
        let ny = duz * dvx - dux * dvz;
        let nz = dux * dvy - duy * dvx;
        if (flipWinding) { nx = -nx; ny = -ny; nz = -nz; }
        if ((!closeBorders.v0 && j === 0 && Math.abs(pts[i][j].x) < 0.008) || (!closeBorders.v1 && j === nv && Math.abs(pts[i][j].x) < 0.008)) {
          nx = 0;
        }
        const [snx, sny, snz] = safeNormalize(nx, ny, nz);
        nrm[i][j] = { x: snx, y: sny, z: snz };
        inNrm[i][j] = { x: -snx, y: -sny, z: -snz };
        const th = typeof thickness === 'number' ? thickness : thickness(i, j);
        inPts[i][j] = {
          x: workPts[i][j].x - snx * th,
          y: workPts[i][j].y - sny * th,
          z: workPts[i][j].z - snz * th,
        };
      }
    }

    const isAct = (i: number, j: number): boolean =>
      i >= 0 && i < nu && j >= 0 && j < nv && active[i][j];

    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        if (!active[i][j]) continue;
        const p00 = workPts[i][j], p10 = workPts[i + 1][j], p11 = workPts[i + 1][j + 1], p01 = workPts[i][j + 1];
        const n00 = nrm[i][j], n10 = nrm[i + 1][j], n11 = nrm[i + 1][j + 1], n01 = nrm[i][j + 1];
        const q00 = inPts[i][j], q10 = inPts[i + 1][j], q11 = inPts[i + 1][j + 1], q01 = inPts[i][j + 1];
        const m00 = inNrm[i][j], m10 = inNrm[i + 1][j], m11 = inNrm[i + 1][j + 1], m01 = inNrm[i][j + 1];
        const om = outerMat(i, j);

        if (!flipWinding) {
          this.addSmoothQuad(om, p00, p10, p11, p01, n00, n10, n11, n01);
          this.addSmoothQuad(innerMat, q00, q01, q11, q10, m00, m01, m11, m10);
          // Rim walls (outward = away from active cell)
          if (!isAct(i - 1, j) && (i > 0 || closeBorders.u0)) this.addFlatQuad(rimMat, p00, p01, q01, q00);
          if (!isAct(i + 1, j) && (i < nu - 1 || closeBorders.u1)) this.addFlatQuad(rimMat, p11, p10, q10, q11);
          if (!isAct(i, j - 1) && (j > 0 || closeBorders.v0)) this.addFlatQuad(rimMat, p10, p00, q00, q10);
          if (!isAct(i, j + 1) && (j < nv - 1 || closeBorders.v1)) this.addFlatQuad(rimMat, p01, p11, q11, q01);
        } else {
          this.addSmoothQuad(om, p00, p01, p11, p10, n00, n01, n11, n10);
          this.addSmoothQuad(innerMat, q00, q10, q11, q01, m00, m10, m11, m01);
          if (!isAct(i - 1, j) && (i > 0 || closeBorders.u0)) this.addFlatQuad(rimMat, p01, p00, q00, q01);
          if (!isAct(i + 1, j) && (i < nu - 1 || closeBorders.u1)) this.addFlatQuad(rimMat, p10, p11, q11, q10);
          if (!isAct(i, j - 1) && (j > 0 || closeBorders.v0)) this.addFlatQuad(rimMat, p00, p10, q10, q00);
          if (!isAct(i, j + 1) && (j < nv - 1 || closeBorders.v1)) this.addFlatQuad(rimMat, p11, p01, q01, q11);
        }
      }
    }
  }

  /**
   * Builds a curved rounded-front rectangle polygon in XZ (for non-blocky curved modern
   * superstructure tiers). Front is +Z, aft is -Z.
   */
  static roundedSuperstructurePoly(
    halfWidthAft: number,
    halfWidthFwd: number,
    zAft: number,
    zFwd: number,
    bowCurve: number,
    cornerRadius = 0.65,
    cornerSegs = 4
  ): Array<[number, number]> {
    const pts: Array<[number, number]> = [];
    const rAft = Math.min(cornerRadius * 0.75, halfWidthAft * 0.4, (zFwd - zAft) * 0.25);
    const rFwd = Math.min(cornerRadius, halfWidthFwd * 0.45, (zFwd - zAft) * 0.3);

    // Build CCW in XZ viewed from +Y (note: addExtrudedPoly normalizes winding automatically)
    // Aft-port corner (+X, -Z) -> aft-starboard (-X, -Z)
    for (let i = 0; i <= cornerSegs; i++) {
      const a = (i / cornerSegs) * Math.PI * 0.5;
      pts.push([halfWidthAft - rAft + Math.cos(a) * rAft, zAft + rAft - Math.sin(a) * rAft]);
    }
    for (let i = 0; i <= cornerSegs; i++) {
      const a = Math.PI * 0.5 + (i / cornerSegs) * Math.PI * 0.5;
      pts.push([-halfWidthAft + rAft + Math.cos(a) * rAft, zAft + rAft - Math.sin(a) * rAft]);
    }
    // Starboard side forward to fwd-starboard corner (-X, +Z)
    for (let i = 0; i <= cornerSegs; i++) {
      const a = Math.PI + (i / cornerSegs) * Math.PI * 0.5;
      pts.push([-halfWidthFwd + rFwd + Math.cos(a) * rFwd, zFwd - rFwd - Math.sin(a) * rFwd]);
    }
    // Smoothly curved bow front face (-X -> +X)
    const frontSegs = 10;
    for (let i = 1; i < frontSegs; i++) {
      const t = i / frontSegs;
      const x = lerp(-halfWidthFwd + rFwd, halfWidthFwd - rFwd, t);
      const u = (x / Math.max(halfWidthFwd, 0.01));
      const bulge = (1 - u * u) * bowCurve;
      pts.push([x, zFwd + bulge]);
    }
    // Fwd-port corner (+X, +Z)
    for (let i = 0; i <= cornerSegs; i++) {
      const a = Math.PI * 1.5 + (i / cornerSegs) * Math.PI * 0.5;
      pts.push([halfWidthFwd - rFwd + Math.cos(a) * rFwd, zFwd - rFwd - Math.sin(a) * rFwd]);
    }
    return pts;
  }

  /**
   * Builds a sculpted irregular organic rock / boulder using a subdivided icosahedron/sphere
   * perturbed by `displace(nx, ny, nz)` with optional horizontal stratification.
   */
  addRock(
    mat: MaterialKey,
    rx: number, ry: number, rz: number,
    displace: (nx: number, ny: number, nz: number) => number,
    uSegs = 16,
    vSegs = 11,
    strataStrength = 0.0,
    flatTop = false,
    capMat?: MaterialKey
  ): void {
    const grid: Vec3[][] = [];
    for (let j = 0; j <= vSegs; j++) {
      const v = j / vSegs;
      const phi = -Math.PI * 0.5 + v * Math.PI;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const row: Vec3[] = [];
      for (let i = 0; i <= uSegs; i++) {
        const theta = (i / uSegs) * Math.PI * 2;
        const nx = cp * Math.cos(theta);
        const ny = sp;
        const nz = -cp * Math.sin(theta);
        let d = 1 + displace(nx, ny, nz);
        if (strataStrength > 0) {
          const step = Math.sin(ny * 16 + displace(nx * 2, 0, nz * 2) * 2.2);
          d += Math.sign(step) * Math.pow(Math.abs(step), 0.55) * strataStrength;
        }
        let y = ny * ry * d;
        if (flatTop && y > ry * 0.52) {
          y = lerp(ry * 0.52, y, 0.22);
        }
        row.push({ x: nx * rx * d, y, z: nz * rz * d });
      }
      grid.push(row);
    }

    // Smooth averaged vertex normals for organic sculpted rock (no chunky low-poly faceting!)
    const nrm: Vec3[][] = Array.from({ length: vSegs + 1 }, () =>
      Array.from({ length: uSegs + 1 }, () => ({ x: 0, y: 0, z: 0 }))
    );
    const accum = (j0: number, i0: number, j1: number, i1: number, j2: number, i2: number) => {
      const a = grid[j0][i0], b = grid[j1][i1], c = grid[j2][i2];
      const fx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
      const fy = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      const fz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      for (const [jj, ii] of [[j0, i0], [j1, i1], [j2, i2]] as const) {
        nrm[jj][ii].x += fx; nrm[jj][ii].y += fy; nrm[jj][ii].z += fz;
      }
    };
    for (let j = 0; j < vSegs; j++) {
      for (let i = 0; i < uSegs; i++) {
        if (j > 0) accum(j, i, j, i + 1, j + 1, i + 1);
        if (j < vSegs - 1) accum(j, i, j + 1, i + 1, j + 1, i);
      }
    }
    // Weld seam i=0 and i=uSegs
    for (let j = 0; j <= vSegs; j++) {
      const sx = nrm[j][0].x + nrm[j][uSegs].x;
      const sy = nrm[j][0].y + nrm[j][uSegs].y;
      const sz = nrm[j][0].z + nrm[j][uSegs].z;
      nrm[j][0] = { x: sx, y: sy, z: sz };
      nrm[j][uSegs] = { x: sx, y: sy, z: sz };
      for (let i = 0; i <= uSegs; i++) {
        const [nx, ny, nz] = safeNormalize(nrm[j][i].x, nrm[j][i].y, nrm[j][i].z);
        nrm[j][i] = { x: nx, y: ny, z: nz };
      }
    }
    for (let j = 0; j < vSegs; j++) {
      for (let i = 0; i < uSegs; i++) {
        const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
        const na = nrm[j][i], nb = nrm[j][i + 1], nc = nrm[j + 1][i + 1], nd = nrm[j + 1][i];
        const avgNy = (na.y + nb.y + nc.y + nd.y) * 0.25;
        const useMat = capMat && avgNy > 0.56 && j > vSegs * 0.52 ? capMat : mat;
        if (j > 0) this.addSmoothTri(useMat, a, b, c, na, nb, nc);
        if (j < vSegs - 1) this.addSmoothTri(useMat, a, c, d, na, nc, nd);
      }
    }
  }

  /**
   * Builds a THREE.Group containing one indexed, shadow-casting THREE.Mesh per MaterialKey.
   * Deduplicates identical quantized (position, normal) vertices while preserving all
   * intentional hard-edge normal splits — shrinking GPU memory & .glb size by ~2.5x!
   */
  build(name: string, mats: MaterialLibrary, castShadow = true, receiveShadow = true): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    for (const [key, b] of this.buckets.entries()) {
      if (b.pos.length === 0) continue;
      const vCount = b.pos.length / 3;
      const vMap = new Map<string, number>();
      const uPos: number[] = [];
      const uNorm: number[] = [];
      const indices = new Uint32Array(vCount);
      for (let i = 0; i < vCount; i++) {
        const px = b.pos[i * 3], py = b.pos[i * 3 + 1], pz = b.pos[i * 3 + 2];
        const nx = b.norm[i * 3], ny = b.norm[i * 3 + 1], nz = b.norm[i * 3 + 2];
        const k = `${Math.round(px * 2000)}|${Math.round(py * 2000)}|${Math.round(pz * 2000)}|${Math.round(nx * 500)}|${Math.round(ny * 500)}|${Math.round(nz * 500)}`;
        let idx = vMap.get(k);
        if (idx === undefined) {
          idx = uPos.length / 3;
          vMap.set(k, idx);
          uPos.push(px, py, pz);
          uNorm.push(nx, ny, nz);
        }
        indices[i] = idx;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(uPos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(uNorm, 3));
      if (uPos.length / 3 < 65535) {
        geo.setIndex(new THREE.BufferAttribute(new Uint16Array(indices), 1));
      } else {
        geo.setIndex(new THREE.BufferAttribute(indices, 1));
      }
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      const mat = mats.get(key);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `${name}_${key}`;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.userData.materialKey = key;
      group.add(mesh);
    }
    return group;
  }

  /**
   * Merges all triangles from this batcher into an existing target batcher (with optional transform).
   */
  isEmpty(): boolean {
    for (const b of this.buckets.values()) {
      if (b.pos.length > 0) return false;
    }
    return true;
  }
}

export function computeSceneStats(root: THREE.Object3D): SceneStats {
  let triangles = 0;
  let vertices = 0;
  let meshes = 0;
  let exportableMeshes = 0;
  const matSet = new Set<string>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    exportableMeshes++;
    const geo = mesh.geometry;
    const pos = geo.getAttribute('position');
    if (pos) vertices += pos.count;
    if (geo.index) triangles += geo.index.count / 3;
    else if (pos) triangles += pos.count / 3;
    const mat = mesh.material as THREE.Material;
    if (mat && mat.name) matSet.add(mat.name);
    else if (mesh.userData.materialKey) matSet.add(String(mesh.userData.materialKey));
  });

  return {
    triangles: Math.round(triangles),
    vertices,
    meshes,
    materials: matSet.size,
    exportableMeshes,
  };
}

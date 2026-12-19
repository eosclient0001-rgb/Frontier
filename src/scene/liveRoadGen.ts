// Frontier v17 — Interactive Client-Side Spline Road & Junction Lab
// Mirrors the C++20 `exhibits/bldg_roads.hpp` algorithm in pure TypeScript + Three.js:
//   - Catmull-Rom road splines with automatic curve-curve intersection detection
//   - N-way hub clustering (2, 3, 4, 5, 6+ arms meeting at a single point)
//   - Per-arm curb trimming + quadratic Bezier fillet curb returns
//   - Continuous terrain heightFn(x, z) (flat / ramp / ridge, 0-22% incline grade)
//   - Segmented alternating granite curbstones, tiled sidewalks, gutters, ADA ramps
//   - Parallel & 45-degree angled parking bays (incl. blue accessible stall)
//   - Drain grates, circular manholes, road markings & strictly upright city props
//   - Real 3D multi-layered potholes (random + click-on-road custom placement + wet puddles)
//   - Toggleable spline overlay & sloped-foundation corner buildings
//   - 0 bitmap textures, 100% pure PBR via `MATERIAL_SPECS` (exportable as GLB!)

import * as THREE from 'three';
import { MATERIAL_SPECS, type MaterialKey, type MaterialLibrary } from './materials';
import type { BuildingController, CameraPreset, RoadLabConfig, RoadPotholeLevel } from './types';

interface V2 { x: number; z: number }
interface SPt { p: V2; t: V2; s: number }

const add2 = (a: V2, b: V2): V2 => ({ x: a.x + b.x, z: a.z + b.z });
const sub2 = (a: V2, b: V2): V2 => ({ x: a.x - b.x, z: a.z - b.z });
const mul2 = (a: V2, s: number): V2 => ({ x: a.x * s, z: a.z * s });
const dot2 = (a: V2, b: V2): number => a.x * b.x + a.z * b.z;
const cross2 = (a: V2, b: V2): number => a.x * b.z - a.z * b.x;
const len2 = (a: V2): number => Math.hypot(a.x, a.z);
const norm2 = (a: V2): V2 => { const l = Math.hypot(a.x, a.z); return l > 1e-8 ? { x: a.x / l, z: a.z / l } : { x: 1, z: 0 }; };
const rightP = (t: V2): V2 => ({ x: -t.z, z: t.x });
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;
const lerp2 = (a: V2, b: V2, u: number): V2 => ({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u });
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function hashU(a: number, b: number, seed: number): number {
  let h = (a * 374761393 + b * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return (h ^ (h >>> 16)) >>> 0;
}

class BucketMesh {
  private buckets = new Map<MaterialKey, { pos: number[]; nrm: number[]; idx: number[] }>();
  private getB(mat: MaterialKey) {
    let b = this.buckets.get(mat);
    if (!b) { b = { pos: [], nrm: [], idx: [] }; this.buckets.set(mat, b); }
    return b;
  }
  quad(mat: MaterialKey, a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number]): void {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const bk = this.getB(mat);
    const i0 = bk.pos.length / 3;
    bk.pos.push(...a, ...b, ...c, ...d);
    bk.nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    bk.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  quadUp(mat: MaterialKey, a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number]): void {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny >= 0) this.quad(mat, a, b, c, d);
    else this.quad(mat, a, d, c, b);
  }
  triUp(mat: MaterialKey, a: [number, number, number], b: [number, number, number], c: [number, number, number]): void {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny >= 0) this.quad(mat, a, b, c, c);
    else this.quad(mat, a, c, b, b);
  }
  box(mat: MaterialKey, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, yaw = 0): void {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const co = Math.cos(yaw), si = Math.sin(yaw);
    const pt = (x: number, y: number, z: number): [number, number, number] => [cx + x * co + z * si, cy + y, cz - x * si + z * co];
    const b0 = pt(-hx, -hy, -hz), b1 = pt(hx, -hy, -hz), b2 = pt(hx, -hy, hz), b3 = pt(-hx, -hy, hz);
    const t0 = pt(-hx, hy, -hz), t1 = pt(hx, hy, -hz), t2 = pt(hx, hy, hz), t3 = pt(-hx, hy, hz);
    this.quad(mat, t0, t3, t2, t1);
    this.quad(mat, b0, b1, b2, b3);
    this.quad(mat, b3, b2, t2, t3);
    this.quad(mat, b1, b0, t0, t1);
    this.quad(mat, b2, b1, t1, t2);
    this.quad(mat, b0, b3, t3, t0);
  }
  prism(mat: MaterialKey, a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], yb0: number, yb1: number): void {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const t0 = a, t1 = ny >= 0 ? b : d, t2 = c, t3 = ny >= 0 ? d : b;
    const b0: [number, number, number] = [t0[0], yb0, t0[2]];
    const b1: [number, number, number] = [t1[0], ny >= 0 ? yb0 : yb1, t1[2]];
    const b2: [number, number, number] = [t2[0], yb1, t2[2]];
    const b3: [number, number, number] = [t3[0], ny >= 0 ? yb1 : yb0, t3[2]];
    this.quad(mat, t0, t1, t2, t3);
    this.quad(mat, b0, b1, t1, t0);
    this.quad(mat, b1, b2, t2, t1);
    this.quad(mat, b2, b3, t3, t2);
    this.quad(mat, b3, b0, t0, t3);
  }
  bar(mat: MaterialKey, a: [number, number, number], b: [number, number, number], r: number): void {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const l = Math.hypot(dx, dy, dz);
    if (l < 1e-4) return;
    const fx = dx / l, fy = dy / l, fz = dz / l;
    const upx = Math.abs(fy) > 0.9 ? 1 : 0, upy = Math.abs(fy) > 0.9 ? 0 : 1, upz = 0;
    let rx = upy * fz - upz * fy, ry = upz * fx - upx * fz, rz = upx * fy - upy * fx;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx = (rx / rl) * r; ry = (ry / rl) * r; rz = (rz / rl) * r;
    const ux = (fy * rz - fz * ry), uy = (fz * rx - fx * rz), uz = (fx * ry - fy * rx);
    const p = (o: [number, number, number], sr: number, su: number): [number, number, number] => [o[0] + rx * sr + ux * su, o[1] + ry * sr + uy * su, o[2] + rz * sr + uz * su];
    this.quad(mat, p(a, -1, 1), p(a, 1, 1), p(b, 1, 1), p(b, -1, 1));
    this.quad(mat, p(a, 1, 1), p(a, 1, -1), p(b, 1, -1), p(b, 1, 1));
    this.quad(mat, p(a, 1, -1), p(a, -1, -1), p(b, -1, -1), p(b, 1, -1));
    this.quad(mat, p(a, -1, -1), p(a, -1, 1), p(b, -1, 1), p(b, -1, -1));
  }
  toGroup(name: string, mats: MaterialLibrary): THREE.Group {
    const g = new THREE.Group();
    g.name = name;
    for (const [k, bk] of this.buckets) {
      if (bk.idx.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(bk.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(bk.nrm, 3));
      geo.setIndex(bk.idx);
      const m = new THREE.Mesh(geo, k in MATERIAL_SPECS ? mats.get(k) : mats.get('bldg_concrete_raw'));
      m.name = `${name}_${k}`;
      const noCast = k === 'bldg_road_stripe' || k === 'bldg_road_yellow' || k === 'bldg_parking_blue' || k === 'bldg_puddle_wet' || k.startsWith('bldg_spline_') || k === 'bldg_tactile_yellow';
      m.castShadow = !noCast;
      m.receiveShadow = !k.startsWith('bldg_spline_');
      if (k === 'bldg_asphalt' || k === 'bldg_asphalt_patch') m.userData.isRoadSurface = true;
      g.add(m);
    }
    return g;
  }
}

function makeHeightFn(cfg: RoadLabConfig, halfE: number): (x: number, z: number) => number {
  const g = clamp(cfg.inclineGrade, 0, 22) / 100;
  if (cfg.hillShape === 'flat' || g < 0.002) return () => 0;
  if (cfg.hillShape === 'ramp') {
    return (x, z) => {
      const u = clamp((-z + halfE * 0.72) / (halfE * 1.44), 0, 1.25);
      const rise = u * u * (3 - 2 * Math.min(1, u)) * (halfE * 1.35 * g) + Math.max(0, u - 1) * halfE * 0.35 * g;
      return rise + Math.sin(x * 0.1) * 0.32 * g * 6;
    };
  }
  return (x, z) => {
    const diag = Math.max(0, (-0.68 * z - 0.52 * x + halfE * 0.7) * g * 0.92);
    const crest = (halfE * 0.42 * g) * Math.exp(-((x + 10) ** 2 + (z + 10) ** 2) / 340);
    return diag + crest;
  };
}

function sampleCR(ctrl: V2[], step: number): SPt[] {
  const raw: V2[] = [];
  for (let i = 0; i + 1 < ctrl.length; i++) {
    const p0 = i === 0 ? sub2(mul2(ctrl[0], 2), ctrl[1]) : ctrl[i - 1];
    const p1 = ctrl[i], p2 = ctrl[i + 1];
    const p3 = i + 2 >= ctrl.length ? sub2(mul2(ctrl[ctrl.length - 1], 2), ctrl[ctrl.length - 2]) : ctrl[i + 2];
    const segs = Math.max(2, Math.ceil((len2(sub2(p2, p1)) * 1.15) / step));
    for (let k = 0; k < segs; k++) {
      const u = k / segs, u2 = u * u, u3 = u2 * u;
      raw.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
        z: 0.5 * (2 * p1.z + (-p0.z + p2.z) * u + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * u2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * u3),
      });
    }
  }
  raw.push(ctrl[ctrl.length - 1]);
  const out: SPt[] = [];
  let acc = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i > 0) acc += len2(sub2(raw[i], raw[i - 1]));
    out.push({ p: raw[i], t: norm2(sub2(raw[Math.min(raw.length - 1, i + 1)], raw[Math.max(0, i - 1)])), s: acc });
  }
  return out;
}

function evalS(pts: SPt[], s: number): SPt {
  if (s <= pts[0].s) return pts[0];
  const last = pts[pts.length - 1];
  if (s >= last.s) return last;
  let lo = 0, hi = pts.length - 1;
  while (lo + 1 < hi) { const m = (lo + hi) >> 1; if (pts[m].s <= s) lo = m; else hi = m; }
  const u = (s - pts[lo].s) / Math.max(1e-8, pts[hi].s - pts[lo].s);
  return { p: lerp2(pts[lo].p, pts[hi].p, u), t: norm2(sub2(pts[hi].p, pts[lo].p)), s };
}

function addPothole(bm: BucketMesh, cx: number, cz: number, rx: number, rz: number, yaw: number, wet: boolean, hfn: (x: number, z: number) => number, seed: number) {
  const N = 9, co = Math.cos(yaw), si = Math.sin(yaw);
  const w = (lx: number, lz: number, dy: number): [number, number, number] => {
    const wx = cx + lx * co - lz * si, wz = cz + lx * si + lz * co;
    return [wx, hfn(wx, wz) + dy, wz];
  };
  const wob = Array.from({ length: N }, (_, i) => 0.72 + (hashU(i, 19, seed) % 100) * 0.0046);
  const cG = w(0, 0, 0.022), cW = w(0, 0, 0.032);
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const a0 = (Math.PI * 2 * i) / N, a1 = (Math.PI * 2 * j) / N;
    const r0 = wob[i], r1 = wob[j];
    const h0 = w(Math.cos(a0) * rx * r0 * 1.38, Math.sin(a0) * rz * r0 * 1.38, 0.022);
    const h1 = w(Math.cos(a1) * rx * r1 * 1.38, Math.sin(a1) * rz * r1 * 1.38, 0.022);
    const e0 = w(Math.cos(a0) * rx * r0, Math.sin(a0) * rz * r0, 0.052);
    const e1 = w(Math.cos(a1) * rx * r1, Math.sin(a1) * rz * r1, 0.052);
    const t0 = w(Math.cos(a0) * rx * r0 * 0.76, Math.sin(a0) * rz * r0 * 0.76, 0.020);
    const t1 = w(Math.cos(a1) * rx * r1 * 0.76, Math.sin(a1) * rz * r1 * 0.76, 0.020);
    bm.quadUp('bldg_asphalt_patch', h0, h1, e1, e0);
    bm.quadUp('bldg_concrete_charred', e0, e1, t1, t0);
    bm.triUp('bldg_gravel_sub', t0, t1, cG);
    if (wet) {
      bm.triUp('bldg_puddle_wet', w(Math.cos(a0) * rx * r0 * 0.72, Math.sin(a0) * rz * r0 * 0.72, 0.034), w(Math.cos(a1) * rx * r1 * 0.72, Math.sin(a1) * rz * r1 * 0.72, 0.034), cW);
    }
  }
  for (let k = 0; k < 4; k++) {
    const ang = (hashU(k, 7, seed) % 360) * Math.PI / 180;
    const p = w(Math.cos(ang) * rx * 0.65, Math.sin(ang) * rz * 0.65, 0.042);
    bm.box('bldg_gravel_sub', p[0], p[1], p[2], 0.09, 0.05, 0.08, ang);
  }
}

export function buildLiveRoadLab(
  cfg: RoadLabConfig,
  mats: MaterialLibrary
): { group: THREE.Group; controller: BuildingController; cameras: CameraPreset[]; plinthRadius: number; junctionCount: number; maxDegree: number } {
  const halfE = 28;
  const hfn = makeHeightFn(cfg, halfE);
  const bm = new BucketMesh();
  const potBm = new BucketMesh();
  const vizBm = new BucketMesh();

  const ang = clamp(cfg.crossingAngleDeg, 25, 90) * Math.PI / 180;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  interface SplineDef { ctrl: V2[]; hw: number; sw: number; dy: boolean; park: 'none' | 'parallel' | 'angled' }
  const splines: SplineDef[] = [];
  const pMain = cfg.parking === 'none' ? 'none' : cfg.parking === 'angled' ? 'angled' : 'parallel';
  const pCross = cfg.parking === 'both' ? 'angled' : cfg.parking === 'angled' ? 'angled' : 'none';

  if (cfg.preset === 'junction_hub') {
    splines.push(
      { ctrl: [{ x: -27.5, z: 3.6 }, { x: -12, z: 1.5 }, { x: 0, z: 0 }, { x: 12, z: -1.5 }, { x: 27.5, z: -3.6 }], hw: 3.0, sw: 2.2, dy: true, park: pMain },
      { ctrl: [{ x: -ca * 27.5, z: -sa * 27.5 }, { x: -ca * 12, z: -sa * 12 }, { x: 0, z: 0 }, { x: ca * 12, z: sa * 12 }, { x: ca * 27.5, z: sa * 27.5 }], hw: 2.75, sw: 2.0, dy: true, park: pCross },
      { ctrl: [{ x: 0, z: 0 }, { x: 12, z: -9 }, { x: 26, z: -20 }], hw: 2.4, sw: 1.8, dy: false, park: 'none' },
      { ctrl: [{ x: -25, z: 24 }, { x: -18, z: 12 }, { x: -13, z: 1.6 }], hw: 2.25, sw: 1.75, dy: false, park: 'none' },
    );
  } else if (cfg.preset === 'hillside') {
    splines.push(
      { ctrl: [{ x: 22, z: 26.5 }, { x: 10, z: 12 }, { x: 0, z: 0 }, { x: -10, z: -12 }, { x: -23, z: -26.5 }], hw: 2.9, sw: 2.1, dy: true, park: pMain },
      { ctrl: [{ x: -26.5, z: 13 }, { x: -12, z: 6 }, { x: 0, z: 0 }, { x: 12, z: -6 }, { x: 26.5, z: -13 }], hw: 2.6, sw: 1.95, dy: false, park: pCross },
      { ctrl: [{ x: -10, z: -12 }, { x: -2, z: -20 }, { x: 8, z: -26.5 }], hw: 2.35, sw: 1.8, dy: false, park: 'none' },
    );
  } else if (cfg.preset === 'starburst_6') {
    const a1 = ang, a2 = Math.min(Math.PI - 0.38, ang * 2);
    splines.push(
      { ctrl: [{ x: -27.5, z: 0 }, { x: 0, z: 0 }, { x: 27.5, z: 0 }], hw: 2.55, sw: 1.85, dy: true, park: pMain },
      { ctrl: [{ x: -Math.cos(a1) * 27, z: -Math.sin(a1) * 27 }, { x: 0, z: 0 }, { x: Math.cos(a1) * 27, z: Math.sin(a1) * 27 }], hw: 2.35, sw: 1.75, dy: false, park: 'none' },
      { ctrl: [{ x: -Math.cos(a2) * 27, z: -Math.sin(a2) * 27 }, { x: 0, z: 0 }, { x: Math.cos(a2) * 27, z: Math.sin(a2) * 27 }], hw: 2.35, sw: 1.75, dy: false, park: 'none' },
    );
  } else {
    // Crisscross angled test at user-selected crossingAngleDeg
    splines.push(
      { ctrl: [{ x: -27.5, z: -2 }, { x: -8, z: -2 }, { x: 12, z: -2 }, { x: 27.5, z: -2 }], hw: 2.5, sw: 1.8, dy: true, park: pMain },
      { ctrl: [{ x: -8 - ca * 26, z: -2 - sa * 26 }, { x: -8, z: -2 }, { x: -8 + ca * 26, z: -2 + sa * 26 }], hw: 2.3, sw: 1.7, dy: false, park: 'none' },
      { ctrl: [{ x: -8 + ca * 24, z: -2 - sa * 24 }, { x: -8, z: -2 }, { x: -8 - ca * 24, z: -2 + sa * 24 }], hw: 2.3, sw: 1.7, dy: false, park: 'none' },
      { ctrl: [{ x: 12 - ca * 22, z: -2 - sa * 22 }, { x: 12, z: -2 }, { x: 12 + ca * 22, z: -2 + sa * 22 }], hw: 2.25, sw: 1.65, dy: false, park: pCross },
    );
  }

  // 1. Terrain mesh + vertical cutaway skirt
  const G = 26, cell = (2 * halfE) / G;
  let minY = 1e9;
  for (let ix = 0; ix <= G; ix++) for (let iz = 0; iz <= G; iz++) minY = Math.min(minY, hfn(-halfE + ix * cell, -halfE + iz * cell));
  const botY = minY - 2.4;
  for (let ix = 0; ix < G; ix++) {
    for (let iz = 0; iz < G; iz++) {
      const x0 = -halfE + ix * cell, x1 = x0 + cell, z0 = -halfE + iz * cell, z1 = z0 + cell;
      const y00 = hfn(x0, z0) - 0.14, y10 = hfn(x1, z0) - 0.14, y11 = hfn(x1, z1) - 0.14, y01 = hfn(x0, z1) - 0.14;
      const avg = (y00 + y10 + y11 + y01) * 0.25;
      const sl = (Math.abs(y10 - y00) + Math.abs(y01 - y00)) / cell;
      const tm: MaterialKey = sl > 0.28 || avg > 5.4 ? 'bldg_terrain_rock' : avg > 0.2 ? 'bldg_terrain_grass' : 'bldg_paver_border';
      bm.quadUp(tm, [x0, y01, z1], [x1, y11, z1], [x1, y10, z0], [x0, y00, z0]);
    }
  }
  const skirt = (a: V2, b: V2) => {
    for (let i = 0; i < G; i++) {
      const p0 = lerp2(a, b, i / G), p1 = lerp2(a, b, (i + 1) / G);
      bm.quad('bldg_granite_plinth', [p0.x, botY, p0.z], [p1.x, botY, p1.z], [p1.x, hfn(p1.x, p1.z) - 0.14, p1.z], [p0.x, hfn(p0.x, p0.z) - 0.14, p0.z]);
    }
  };
  skirt({ x: -halfE, z: halfE }, { x: halfE, z: halfE });
  skirt({ x: halfE, z: halfE }, { x: halfE, z: -halfE });
  skirt({ x: halfE, z: -halfE }, { x: -halfE, z: -halfE });
  skirt({ x: -halfE, z: -halfE }, { x: -halfE, z: halfE });

  // 2. Sample splines, intersect & cluster hubs
  const curves = splines.map((sp) => sampleCR(sp.ctrl, 1.35));
  const splits = curves.map((c) => [0, c[c.length - 1].s]);
  const rawNodes: V2[] = [];
  for (let i = 0; i < curves.length; i++) {
    rawNodes.push(curves[i][0].p, curves[i][curves[i].length - 1].p);
    for (let j = i + 1; j < curves.length; j++) {
      for (let a = 0; a + 1 < curves[i].length; a++) {
        const a0 = curves[i][a].p, a1 = curves[i][a + 1].p, r = sub2(a1, a0);
        for (let b = 0; b + 1 < curves[j].length; b++) {
          const b0 = curves[j][b].p, b1 = curves[j][b + 1].p, s = sub2(b1, b0);
          const den = cross2(r, s);
          if (Math.abs(den) < 1e-7) continue;
          const qp = sub2(b0, a0), tA = cross2(qp, s) / den, tB = cross2(qp, r) / den;
          if (tA >= -1e-4 && tA <= 1.0001 && tB >= -1e-4 && tB <= 1.0001) {
            splits[i].push(lerp(curves[i][a].s, curves[i][a + 1].s, clamp(tA, 0, 1)));
            splits[j].push(lerp(curves[j][b].s, curves[j][b + 1].s, clamp(tB, 0, 1)));
            rawNodes.push(add2(a0, mul2(r, clamp(tA, 0, 1))));
          }
        }
      }
    }
  }
  const clusterR = 2.6;
  for (let i = 0; i < curves.length; i++) {
    for (const ep of [curves[i][0].p, curves[i][curves[i].length - 1].p]) {
      for (let j = 0; j < curves.length; j++) {
        if (i === j) continue;
        let bd = clusterR * clusterR, bs = -1;
        for (let b = 0; b + 1 < curves[j].length; b++) {
          const a0 = curves[j][b].p, ab = sub2(curves[j][b + 1].p, a0);
          const u = clamp(dot2(sub2(ep, a0), ab) / Math.max(1e-8, dot2(ab, ab)), 0, 1);
          const d = dot2(sub2(ep, add2(a0, mul2(ab, u))), sub2(ep, add2(a0, mul2(ab, u))));
          if (d < bd) { bd = d; bs = lerp(curves[j][b].s, curves[j][b + 1].s, u); }
        }
        if (bs >= 0) splits[j].push(bs);
      }
    }
  }
  // 2b. Compact 2D convex-minus-convex boolean helpers for recessed manholes & stormwater drains in Road Lab
  const signedArea2 = (p: V2[]): number => {
    let a = 0;
    for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length]; a += u.x * v.z - v.x * u.z; }
    return 0.5 * a;
  };
  const ensureCCW2 = (p: V2[]): V2[] => (signedArea2(p) < 0 ? p.slice().reverse() : p);
  const pointInPoly2 = (pt: V2, poly: V2[]): boolean => {
    let ins = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (((a.z > pt.z) !== (b.z > pt.z)) && pt.x < ((b.x - a.x) * (pt.z - a.z)) / (b.z - a.z + 1e-18) + a.x) ins = !ins;
    }
    return ins;
  };
  const clipHalf2 = (poly: V2[], ea: V2, eb: V2): V2[] => {
    const out: V2[] = [];
    if (poly.length < 3) return out;
    const ed = sub2(eb, ea);
    for (let i = 0; i < poly.length; i++) {
      const c = poly[i], n = poly[(i + 1) % poly.length];
      const dc = cross2(ed, sub2(c, ea)), dn = cross2(ed, sub2(n, ea));
      if (dc >= -1e-7 && dn >= -1e-7) out.push(n);
      else if (dc >= -1e-7 && dn < -1e-7) out.push(lerp2(c, n, clamp(dc / (dc - dn), 0, 1)));
      else if (dc < -1e-7 && dn >= -1e-7) { out.push(lerp2(c, n, clamp(dc / (dc - dn), 0, 1))); out.push(n); }
    }
    return out;
  };
  interface Hole2 { pts: V2[]; x0: number; z0: number; x1: number; z1: number }
  const makeHole2 = (raw: V2[]): Hole2 => {
    const pts = ensureCCW2(raw);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const v of pts) { x0 = Math.min(x0, v.x); z0 = Math.min(z0, v.z); x1 = Math.max(x1, v.x); z1 = Math.max(z1, v.z); }
    return { pts, x0, z0, x1, z1 };
  };
  const emitCut = (mat: MaterialKey, subj: V2[], holes: Hole2[], yOf: (x: number, z: number) => number): void => {
    let pcs: V2[][] = [ensureCCW2(subj)];
    for (const h of holes) {
      let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9;
      for (const v of subj) { bx0 = Math.min(bx0, v.x); bz0 = Math.min(bz0, v.z); bx1 = Math.max(bx1, v.x); bz1 = Math.max(bz1, v.z); }
      if (bx1 < h.x0 || bx0 > h.x1 || bz1 < h.z0 || bz0 > h.z1) continue;
      const next: V2[][] = [];
      for (const pc of pcs) {
        let rem = pc;
        const frags: V2[][] = [];
        let outsideAll = false;
        for (let i = 0; i < h.pts.length; i++) {
          const ea = h.pts[i], eb = h.pts[(i + 1) % h.pts.length];
          const out = clipHalf2(rem, eb, ea);
          if (out.length >= 3 && Math.abs(signedArea2(out)) > 1e-5) frags.push(out);
          rem = clipHalf2(rem, ea, eb);
          if (rem.length < 3) { outsideAll = true; break; }
        }
        if (outsideAll || Math.abs(signedArea2(rem)) <= 1e-5) next.push(pc);
        else next.push(...frags);
      }
      pcs = next;
      if (pcs.length === 0) return;
    }
    for (const pc of pcs) {
      if (pc.length < 3) continue;
      const v0: [number, number, number] = [pc[0].x, yOf(pc[0].x, pc[0].z), pc[0].z];
      for (let i = 1; i + 1 < pc.length; i++) {
        bm.triUp(mat, v0, [pc[i].x, yOf(pc[i].x, pc[i].z), pc[i].z], [pc[i + 1].x, yOf(pc[i + 1].x, pc[i + 1].z), pc[i + 1].z]);
      }
    }
  };
  const addQuadFacing = (mat: MaterialKey, a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], tgt: [number, number, number]): void => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nx = ab[1] * ac[2] - ab[2] * ac[1], ny = ab[2] * ac[0] - ab[0] * ac[2], nz = ab[0] * ac[1] - ab[1] * ac[0];
    const dotT = nx * (tgt[0] - a[0]) + ny * (tgt[1] - a[1]) + nz * (tgt[2] - a[2]);
    if (dotT >= 0) bm.quad(mat, a, b, c, d);
    else bm.quad(mat, a, d, c, b);
  };
  const addRecessedManholeTS = (c: V2, r: number, yOff: number): void => {
    const rH = r + 0.025, rCol = rH + 0.085, rOut = rH + 0.04, rIn = rH - 0.045, rCov = rIn - 0.02, N = 12, dep = 0.52;
    const rp = (rad: number, ang: number, dy: number): [number, number, number] => {
      const x = c.x + Math.cos(ang) * rad, z = c.z + Math.sin(ang) * rad;
      return [x, hfn(x, z) + yOff + dy, z];
    };
    const mid: [number, number, number] = [c.x, hfn(c.x, c.z) + yOff - dep * 0.4, c.z];
    for (let i = 0; i < N; i++) {
      const a0 = (Math.PI * 2 * i) / N, a1 = (Math.PI * 2 * (i + 1)) / N;
      bm.quadUp('bldg_concrete_dark', rp(rCol, a0, 0.004), rp(rCol, a1, 0.004), rp(rOut, a1, 0.004), rp(rOut, a0, 0.004));
      bm.quadUp('bldg_hvac_grey', rp(rOut, a0, 0.009), rp(rOut, a1, 0.009), rp(rIn, a1, 0.009), rp(rIn, a0, 0.009));
      addQuadFacing('bldg_concrete_dark', rp(rIn, a0, 0.009), rp(rIn, a1, 0.009), rp(rIn, a1, -0.036), rp(rIn, a0, -0.036), mid);
      addQuadFacing('bldg_concrete_charred', rp(rIn, a0, -0.036), rp(rIn, a1, -0.036), rp(rIn, a1, -dep), rp(rIn, a0, -dep), mid);
      bm.triUp('bldg_cast_iron', [c.x, hfn(c.x, c.z) + yOff - 0.006, c.z], rp(rCov, a0, -0.006), rp(rCov, a1, -0.006));
      if (i % 2 === 0) {
        const a2 = (Math.PI * 2 * (i + 2)) / N;
        bm.quadUp('bldg_concrete_dark', rp(rCov * 0.74, a0, 0.003), rp(rCov * 0.74, a2, 0.003), rp(rCov * 0.64, a2, 0.003), rp(rCov * 0.64, a0, 0.003));
      }
    }
    bm.triUp('bldg_concrete_charred', [c.x, hfn(c.x, c.z) + yOff - dep, c.z], rp(rIn, 0, -dep), rp(rIn, Math.PI, -dep));
  };
  const addRecessedDrainTS = (c: V2, tDir: V2, oDir: V2, len = 0.74, wid = 0.36): void => {
    const t = norm2(tDir), o = norm2(oDir), hl = len * 0.5, hw = wid * 0.5, il = hl - 0.04, iw = hw - 0.04, dep = 0.50;
    const pt = (lt: number, lo: number, dy: number): [number, number, number] => {
      const x = c.x + t.x * lt + o.x * lo, z = c.z + t.z * lt + o.z * lo;
      return [x, hfn(x, z) + dy, z];
    };
    const mid = pt(0, 0, -dep * 0.45);
    const cs: Array<[number, number]> = [[-il, -iw], [il, -iw], [il, iw], [-il, iw]];
    for (let k = 0; k < 4; k++) {
      const a = cs[k], b = cs[(k + 1) % 4];
      addQuadFacing('bldg_concrete_dark', pt(a[0], a[1], -0.02), pt(b[0], b[1], -0.02), pt(b[0], b[1], -dep), pt(a[0], a[1], -dep), mid);
    }
    bm.quadUp('bldg_concrete_charred', pt(-il, -iw, -dep), pt(il, -iw, -dep), pt(il, iw, -dep), pt(-il, iw, -dep));
    bm.quadUp('bldg_puddle_wet', pt(-il, -iw, -dep + 0.05), pt(il, -iw, -dep + 0.05), pt(il, iw, -dep + 0.05), pt(-il, iw, -dep + 0.05));
    const yaw = Math.atan2(o.x, o.z), cy = hfn(c.x, c.z);
    for (let i = 0; i < 6; i++) {
      const lt = lerp(-il + 0.045, il - 0.045, i / 5);
      bm.box('bldg_cast_iron', c.x + t.x * lt, cy - 0.008, c.z + t.z * lt, 0.03, 0.022, iw * 2, yaw);
    }
    bm.box('bldg_cast_iron', c.x + o.x * (hw + 0.09), cy + 0.145, c.z + o.z * (hw + 0.09), len + 0.08, 0.042, 0.22, yaw);
  };

  const hubs: Array<{ pos: V2; cnt: number; maxR: number; ring: V2[]; arms: Array<{ si: number; atStart: boolean; ang: number; out: V2; hw: number; sw: number; trim: number; cC: V2; cL: V2; cR: V2 }> }> = [];
  for (const p of rawNodes) {
    let fi = -1, bd = clusterR;
    for (let h = 0; h < hubs.length; h++) { const d = len2(sub2(hubs[h].pos, p)); if (d < bd) { bd = d; fi = h; } }
    if (fi < 0) hubs.push({ pos: { ...p }, cnt: 1, maxR: 0, ring: [], arms: [] });
    else { hubs[fi].pos = mul2(add2(mul2(hubs[fi].pos, hubs[fi].cnt), p), 1 / (hubs[fi].cnt + 1)); hubs[fi].cnt++; }
  }
  const findHub = (p: V2) => {
    let fi = -1, bd = clusterR * 1.45;
    for (let h = 0; h < hubs.length; h++) { const d = len2(sub2(hubs[h].pos, p)); if (d < bd) { bd = d; fi = h; } }
    return fi;
  };
  const segs: Array<{ sp: number; hw: number; sw: number; s0: number; s1: number; h0: number; h1: number; t0: number; t1: number; ex0L: number; ex0R: number; ex1L: number; ex1R: number; pts: SPt[] }> = [];
  for (let i = 0; i < curves.length; i++) {
    const sp = splits[i].slice().sort((a, b) => a - b);
    const uniq: number[] = [];
    for (const s of sp) if (uniq.length === 0 || s - uniq[uniq.length - 1] > 0.8) uniq.push(s);
    for (let k = 0; k + 1 < uniq.length; k++) {
      const s0 = uniq[k], s1 = uniq[k + 1];
      if (s1 - s0 < 1.2) continue;
      const h0 = findHub(evalS(curves[i], s0).p), h1 = findHub(evalS(curves[i], s1).p);
      if (h0 >= 0 && h0 === h1) continue;
      const n = Math.max(2, Math.ceil((s1 - s0) / 1.35));
      const pts = Array.from({ length: n + 1 }, (_, q) => evalS(curves[i], lerp(s0, s1, q / n)));
      segs.push({ sp: i, hw: splines[i].hw, sw: splines[i].sw, s0, s1, h0, h1, t0: 0, t1: 0, ex0L: 0, ex0R: 0, ex1L: 0, ex1R: 0, pts });
    }
  }
  for (let si = 0; si < segs.length; si++) {
    const sg = segs[si];
    if (sg.h0 >= 0) { const d = norm2(sub2(sg.pts[Math.min(2, sg.pts.length - 1)].p, hubs[sg.h0].pos)); hubs[sg.h0].arms.push({ si, atStart: true, ang: Math.atan2(d.z, d.x), out: d, hw: sg.hw, sw: sg.sw, trim: 0, cC: d, cL: d, cR: d }); }
    if (sg.h1 >= 0) { const d = norm2(sub2(sg.pts[Math.max(0, sg.pts.length - 3)].p, hubs[sg.h1].pos)); hubs[sg.h1].arms.push({ si, atStart: false, ang: Math.atan2(d.z, d.x), out: d, hw: sg.hw, sw: sg.sw, trim: 0, cC: d, cL: d, cR: d }); }
  }
  let junctionCount = 0, maxDegree = 0;
  for (const hub of hubs) {
    hub.arms.sort((a, b) => a.ang - b.ang);
    const m = hub.arms.length;
    if (m < 2) continue;
    junctionCount++;
    maxDegree = Math.max(maxDegree, m);
    for (let k = 0; k < m; k++) {
      const a = hub.arms[k], b = hub.arms[(k + 1) % m];
      let dA = b.ang - a.ang; if (dA <= 0) dA += Math.PI * 2;
      const st = Math.sin(dA);
      let nA = a.hw + 1.5, nB = b.hw + 1.5;
      if (st > 0.2 && dA < Math.PI - 0.12) {
        nA = Math.max(nA, (a.hw * Math.cos(dA) + b.hw) / st + 1.0);
        nB = Math.max(nB, (b.hw * Math.cos(dA) + a.hw) / st + 1.0);
      } else if (st <= 0.2) { nA = nB = (a.hw + b.hw) * 2.1; }
      const maxT = Math.max(a.hw, b.hw) * 3.1 + 1.6;
      a.trim = Math.max(a.trim, clamp(nA, a.hw * 0.9, maxT));
      b.trim = Math.max(b.trim, clamp(nB, b.hw * 0.9, maxT));
    }
    for (const arm of hub.arms) {
      const sg = segs[arm.si];
      arm.trim = Math.min(arm.trim, Math.max(1.0, (sg.s1 - sg.s0) * 0.44));
      if (arm.atStart) sg.t0 = Math.max(sg.t0, arm.trim);
      else sg.t1 = Math.max(sg.t1, arm.trim);
      const sp = evalS(curves[sg.sp], arm.atStart ? sg.s0 + sg.t0 : sg.s1 - sg.t1);
      arm.cC = sp.p;
      arm.out = arm.atStart ? sp.t : mul2(sp.t, -1);
      const rp = rightP(arm.out);
      arm.cL = sub2(sp.p, mul2(rp, arm.hw));
      arm.cR = add2(sp.p, mul2(rp, arm.hw));
      hub.maxR = Math.max(hub.maxR, arm.trim + arm.hw * 0.4);
    }
  }

  const insideRoad = (p: V2, skip: number, margin = 0.08): boolean => {
    for (const hub of hubs) {
      if (hub.arms.length < 2) continue;
      if (len2(sub2(p, hub.pos)) < hub.maxR * 0.66 + margin) return true;
    }
    for (let si = 0; si < segs.length; si++) {
      if (si === skip) continue;
      const sg = segs[si], rw2 = (sg.hw + margin) ** 2;
      for (let k = 0; k + 1 < sg.pts.length; k++) {
        const a = sg.pts[k].p, ab = sub2(sg.pts[k + 1].p, a);
        const u = clamp(dot2(sub2(p, a), ab) / Math.max(1e-8, dot2(ab, ab)), 0, 1);
        const dx = p.x - (a.x + ab.x * u), dz = p.z - (a.z + ab.z * u);
        if (dx * dx + dz * dz < rw2) return true;
      }
    }
    return false;
  };

  // 3. Exact tangent circular-arc corner fillets, V_outer corner sidewalks, unified boolean-cut hubs, crosswalks & manholes
  const kCurbW = 0.19;
  const roadHoles: Hole2[] = [];
  const mhRecs: Array<{ p: V2; r: number }> = [];
  const drRecs: Array<{ p: V2; t: V2; o: V2; si: number; side: number; ds: number }> = [];
  const setEx = (sg: typeof segs[0], atStart: boolean, armIsRight: boolean, v: number) => {
    const side = atStart ? (armIsRight ? 1 : -1) : (armIsRight ? -1 : 1);
    if (atStart) { if (side < 0) sg.ex0L = Math.max(sg.ex0L, v); else sg.ex0R = Math.max(sg.ex0R, v); }
    else { if (side < 0) sg.ex1L = Math.max(sg.ex1L, v); else sg.ex1R = Math.max(sg.ex1R, v); }
  };
  const makeCircleH = (c: V2, r: number): Hole2 => makeHole2(Array.from({ length: 12 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 12;
    return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
  }));
  const makeRectH = (c: V2, t: V2, o: V2, hl: number, hw: number): Hole2 => {
    const ut = mul2(norm2(t), hl), uo = mul2(norm2(o), hw);
    return makeHole2([sub2(sub2(c, ut), uo), sub2(add2(c, ut), uo), add2(add2(c, ut), uo), add2(sub2(c, ut), uo)]);
  };

  interface TSFillet { hubIdx: number; k: number; edge: V2[]; out: V2[]; vOut: V2; exA: number; exB: number; isConv: boolean; }
  const tsFillets: TSFillet[] = [];
  for (let hi = 0; hi < hubs.length; hi++) {
    const hub = hubs[hi], m = hub.arms.length;
    if (m < 2) continue;
    mhRecs.push({ p: hub.pos, r: 0.44 });
    roadHoles.push(makeCircleH(hub.pos, 0.465));
    // Iterative curb-line intersection trim refinement
    for (let it = 0; it < 3; it++) {
      for (const arm of hub.arms) {
        const sg = segs[arm.si], sl = sg.s1 - sg.s0;
        arm.trim = clamp(arm.trim, 0.8, Math.max(1.0, sl * 0.46));
        if (arm.atStart) sg.t0 = arm.trim; else sg.t1 = arm.trim;
        const sp = evalS(curves[sg.sp], arm.atStart ? sg.s0 + sg.t0 : sg.s1 - sg.t1);
        arm.cC = sp.p; arm.out = arm.atStart ? sp.t : mul2(sp.t, -1);
        const rp = rightP(arm.out);
        arm.cL = sub2(sp.p, mul2(rp, arm.hw)); arm.cR = add2(sp.p, mul2(rp, arm.hw));
      }
      for (let k = 0; k < m; k++) {
        const a = hub.arms[k], b = hub.arms[(k + 1) % m];
        let dAng = Math.atan2(cross2(a.out, b.out), dot2(a.out, b.out)); if (dAng <= 0) dAng += Math.PI * 2;
        if (dAng < Math.PI - 0.14 && dAng > 0.22) {
          const d0 = mul2(a.out, -1), d1 = mul2(b.out, -1), det = cross2(d0, d1);
          if (det > 0.14) {
            const sA = cross2(sub2(b.cL, a.cR), d1) / det, sB = cross2(sub2(b.cL, a.cR), d0) / det;
            const reqT = 1.25 / Math.max(0.2, Math.tan(dAng * 0.5));
            if (sA < reqT) a.trim += (reqT - sA) * 0.8 + 0.04;
            if (sB < reqT) b.trim += (reqT - sB) * 0.8 + 0.04;
          }
        }
      }
    }
    hub.ring = [];
    for (let k = 0; k < m; k++) {
      const a = hub.arms[k], b = hub.arms[(k + 1) % m];
      const dA = norm2(a.out), dB = norm2(b.out), nA = rightP(dA), nB = mul2(rightP(dB), -1);
      const p0 = a.cR, p2 = b.cL;
      hub.ring.push(a.cL, a.cR);
      let dAng = Math.atan2(cross2(dA, dB), dot2(dA, dB)); if (dAng <= 0) dAng += Math.PI * 2;
      const edge: V2[] = [], out: V2[] = [];
      let isConv = false, vOut = add2(mul2(add2(p0, p2), 0.5), mul2(norm2(add2(nA, nB)), kCurbW + 0.5 * (a.sw + b.sw)));
      let exA = 0, exB = 0;
      if (dAng < Math.PI - 0.14 && dAng > 0.2) {
        const d0 = mul2(dA, -1), d1 = mul2(dB, -1), det = cross2(d0, d1);
        const sA = det > 0.14 ? cross2(sub2(p2, p0), d1) / det : -1;
        const sB = det > 0.14 ? cross2(sub2(p2, p0), d0) / det : -1;
        if (sA >= 0.02 && sB >= 0.02) {
          isConv = true;
          const vC = sub2(p0, mul2(dA, sA)), ht = Math.tan(dAng * 0.5);
          const R = Math.min(dAng < 0.9 ? 0.95 : 1.45, Math.min(sA, sB) * ht);
          const tT = R / Math.max(1e-5, ht), T0 = add2(vC, mul2(dA, tT)), T2 = add2(vC, mul2(dB, tT));
          edge.push(p0); out.push(nA);
          if (len2(sub2(T0, p0)) > 0.06) { edge.push(T0); out.push(nA); }
          if (R >= kCurbW + 0.15) {
            const C = add2(T0, mul2(nA, R)), ang0 = Math.atan2(T0.z - C.z, T0.x - C.x), sweep = -(Math.PI - dAng);
            for (let f = 1; f < 5; f++) {
              const ang = ang0 + sweep * (f / 5);
              edge.push({ x: C.x + Math.cos(ang) * R, z: C.z + Math.sin(ang) * R });
              out.push({ x: -Math.cos(ang), z: -Math.sin(ang) });
            }
          }
          if (len2(sub2(p2, T2)) > 0.06) { edge.push(T2); out.push(nB); }
          edge.push(p2); out.push(nB);
          const offA = kCurbW + a.sw, offB = kCurbW + b.sw, sT = Math.max(0.2, Math.sin(dAng)), cT = Math.cos(dAng);
          const tAOut = (offA * cT + offB) / sT, tBOut = (offB * cT + offA) / sT;
          vOut = add2(add2(vC, mul2(dA, tAOut)), mul2(nA, offA));
          const remA = Math.max(0, (segs[a.si].s1 - segs[a.si].t1) - (segs[a.si].s0 + segs[a.si].t0));
          const remB = Math.max(0, (segs[b.si].s1 - segs[b.si].t1) - (segs[b.si].s0 + segs[b.si].t0));
          exA = clamp(tAOut - sA, 0, remA * 0.48);
          exB = clamp(tBOut - sB, 0, remB * 0.48);
          setEx(segs[a.si], a.atStart, true, exA);
          setEx(segs[b.si], b.atStart, false, exB);
        }
      }
      if (edge.length < 2) {
        const chord = len2(sub2(p2, p0)), hL = clamp(chord * 0.38, 0.2, 3.8);
        const m0 = mul2(dA, -hL), m1 = mul2(dB, hL);
        edge.push(p0); out.push(nA);
        for (let f = 1; f < 5; f++) {
          const u = f / 5, u2 = u * u, u3 = u2 * u;
          const q = {
            x: p0.x * (2 * u3 - 3 * u2 + 1) + m0.x * (u3 - 2 * u2 + u) + p2.x * (-2 * u3 + 3 * u2) + m1.x * (u3 - u2),
            z: p0.z * (2 * u3 - 3 * u2 + 1) + m0.z * (u3 - 2 * u2 + u) + p2.z * (-2 * u3 + 3 * u2) + m1.z * (u3 - u2),
          };
          const qt = norm2({
            x: p0.x * (6 * u2 - 6 * u) + m0.x * (3 * u2 - 4 * u + 1) + p2.x * (-6 * u2 + 6 * u) + m1.x * (3 * u2 - 2 * u),
            z: p0.z * (6 * u2 - 6 * u) + m0.z * (3 * u2 - 4 * u + 1) + p2.z * (-6 * u2 + 6 * u) + m1.z * (3 * u2 - 2 * u),
          });
          edge.push(q); out.push({ x: qt.z, z: -qt.x });
        }
        edge.push(p2); out.push(nB);
      }
      for (let i = 1; i + 1 < edge.length; i++) hub.ring.push(edge[i]);
      tsFillets.push({ hubIdx: hi, k, edge, out, vOut, exA, exB, isConv });
    }
    hub.ring = ensureCCW2(hub.ring);
  }

  // Exact hub-ring + trimmed-segment occupancy check
  const insideRoadExact = (p: V2, skip: number, margin = 0.05): boolean => {
    for (const hub of hubs) if (hub.ring.length >= 3 && pointInPoly2(p, hub.ring)) return true;
    for (let si = 0; si < segs.length; si++) {
      if (si === skip) continue;
      const sg = segs[si], s0 = sg.s0 + sg.t0, s1 = sg.s1 - sg.t1, rw2 = (sg.hw + margin) ** 2;
      if (s1 <= s0 + 0.1) continue;
      for (let k = 0; k + 1 < sg.pts.length; k++) {
        if (sg.pts[k + 1].s < s0 || sg.pts[k].s > s1) continue;
        const a = sg.pts[k].p, ab = sub2(sg.pts[k + 1].p, a);
        const u = clamp(dot2(sub2(p, a), ab) / Math.max(1e-8, dot2(ab, ab)), 0, 1);
        const dx = p.x - (a.x + ab.x * u), dz = p.z - (a.z + ab.z * u);
        if (dx * dx + dz * dz < rw2) return true;
      }
    }
    return false;
  };

  // Pre-collect mid-segment gutter drains for boolean cutouts & curb-inlet splits
  for (let si = 0; si < segs.length; si++) {
    const sg = segs[si], s0 = sg.s0 + sg.t0, s1 = sg.s1 - sg.t1, len = s1 - s0;
    if (len < 7.5) continue;
    for (const side of [-1, 1]) {
      const ds = len * 0.5;
      const hasPark = splines[sg.sp].park !== 'none' && len >= 12.5;
      if (side === 1 && hasPark) continue;
      const a = evalS(curves[sg.sp], s0 + ds), out = mul2(rightP(a.t), side);
      const gp = add2(a.p, mul2(out, sg.hw - 0.2));
      drRecs.push({ p: gp, t: a.t, o: out, si, side, ds });
      roadHoles.push(makeRectH(gp, a.t, out, 0.37, 0.18));
    }
  }

  for (const hub of hubs) {
    const m = hub.arms.length;
    if (m < 2) continue;
    const invR = 1 / Math.max(1.5, hub.maxR * 0.85);
    const hubY = (x: number, z: number) => {
      const d = Math.min(1, Math.hypot(x - hub.pos.x, z - hub.pos.z) * invR);
      return hfn(x, z) + 0.028 * (1 - d * d) + 0.002;
    };
    for (let i = 0; i < hub.ring.length; i++) {
      const a = hub.ring[i], b = hub.ring[(i + 1) % hub.ring.length];
      emitCut('bldg_asphalt', [hub.pos, a, b], roadHoles, hubY);
    }
    if (m >= 5) {
      for (let k = 0; k < 12; k++) {
        const a0 = (Math.PI * 2 * k) / 12, a1 = (Math.PI * 2 * (k + 1)) / 12;
        const i0 = add2(hub.pos, { x: Math.cos(a0) * 1.25, z: Math.sin(a0) * 1.25 });
        const o0 = add2(hub.pos, { x: Math.cos(a0) * 1.58, z: Math.sin(a0) * 1.58 });
        const o1 = add2(hub.pos, { x: Math.cos(a1) * 1.58, z: Math.sin(a1) * 1.58 });
        const i1 = add2(hub.pos, { x: Math.cos(a1) * 1.25, z: Math.sin(a1) * 1.25 });
        bm.quadUp(k % 2 === 0 ? 'bldg_road_stripe' : 'bldg_road_yellow', [i0.x, hfn(i0.x, i0.z) + 0.036, i0.z], [o0.x, hfn(o0.x, o0.z) + 0.036, o0.z], [o1.x, hfn(o1.x, o1.z) + 0.036, o1.z], [i1.x, hfn(i1.x, i1.z) + 0.036, i1.z]);
      }
    }
    if (m >= 3) {
      for (const arm of hub.arms) {
        const sg = segs[arm.si], tLen = (sg.s1 - sg.t1) - (sg.s0 + sg.t0);
        if (tLen < 4.5) continue;
        const rp = rightP(arm.out), xc = add2(arm.cC, mul2(arm.out, 1.1));
        for (let s = -2; s <= 2; s++) {
          const sc = add2(xc, mul2(rp, s * (arm.hw * 0.34)));
          bm.box('bldg_road_stripe', sc.x, hfn(sc.x, sc.z) + 0.035, sc.z, 0.38, 0.02, 1.75, Math.atan2(arm.out.x, arm.out.z));
        }
        for (const sgn of [-1, 1]) {
          const rc = add2(xc, mul2(rp, sgn * (arm.hw + 0.28)));
          if (!insideRoadExact(rc, arm.si, 0.04)) {
            bm.box('bldg_tactile_yellow', rc.x, hfn(rc.x, rc.z) + 0.09, rc.z, 0.42, 0.06, 1.35, Math.atan2(arm.out.x, arm.out.z));
          }
        }
      }
    }
  }

  // Emit exact fillet curbstones, curved gutter pans & non-overlapping V_outer corner sidewalks + corner traffic signals!
  const pavers: MaterialKey[] = ['bldg_paver_a', 'bldg_paver_b', 'bldg_paver_c'];
  for (let fi = 0; fi < tsFillets.length; fi++) {
    const fl = tsFillets[fi], hub = hubs[fl.hubIdx], m = hub.arms.length;
    const a = hub.arms[fl.k], b = hub.arms[(fl.k + 1) % m];
    const pm = pavers[fi % 3];
    for (let i = 0; i + 1 < fl.edge.length; i++) {
      const p0 = fl.edge[i], p1 = fl.edge[i + 1], n0 = fl.out[i], n1 = fl.out[i + 1];
      const o0 = add2(p0, mul2(n0, kCurbW)), o1 = add2(p1, mul2(n1, kCurbW));
      const midT = add2(mul2(add2(p0, p1), 0.5), mul2(norm2(add2(n0, n1)), kCurbW * 0.55));
      if (!insideRoadExact(midT, -1, 0.02)) {
        bm.prism(i % 2 === 0 ? 'bldg_curb_light' : 'bldg_curb_dark',
          [p0.x, hfn(p0.x, p0.z) + 0.14, p0.z], [o0.x, hfn(o0.x, o0.z) + 0.15, o0.z],
          [o1.x, hfn(o1.x, o1.z) + 0.15, o1.z], [p1.x, hfn(p1.x, p1.z) + 0.14, p1.z],
          hfn(p0.x, p0.z) - 0.16, hfn(p1.x, p1.z) - 0.16);
      }
      if (fl.isConv) {
        if (!insideRoadExact(mul2(add2(add2(o0, o1), fl.vOut), 1 / 3), -1, 0.02)) {
          bm.triUp(pm, [o0.x, hfn(o0.x, o0.z) + 0.14, o0.z], [o1.x, hfn(o1.x, o1.z) + 0.14, o1.z], [fl.vOut.x, hfn(fl.vOut.x, fl.vOut.z) + 0.14, fl.vOut.z]);
        }
      } else {
        const w0 = add2(o0, mul2(n0, lerp(a.sw, b.sw, i / (fl.edge.length - 1))));
        const w1 = add2(o1, mul2(n1, lerp(a.sw, b.sw, (i + 1) / (fl.edge.length - 1))));
        bm.quadUp(pm, [o0.x, hfn(o0.x, o0.z) + 0.14, o0.z], [w0.x, hfn(w0.x, w0.z) + 0.14, w0.z], [w1.x, hfn(w1.x, w1.z) + 0.14, w1.z], [o1.x, hfn(o1.x, o1.z) + 0.14, o1.z]);
      }
    }
    if (fl.isConv) {
      const i0 = add2(fl.edge[0], mul2(fl.out[0], kCurbW)), i2 = add2(fl.edge[fl.edge.length - 1], mul2(fl.out[fl.out.length - 1], kCurbW));
      const s0In = add2(i0, mul2(a.out, fl.exA)), s2In = add2(i2, mul2(b.out, fl.exB));
      if (fl.exA > 0.04) bm.triUp(pm, [s0In.x, hfn(s0In.x, s0In.z) + 0.14, s0In.z], [i0.x, hfn(i0.x, i0.z) + 0.14, i0.z], [fl.vOut.x, hfn(fl.vOut.x, fl.vOut.z) + 0.14, fl.vOut.z]);
      if (fl.exB > 0.04) bm.triUp(pm, [i2.x, hfn(i2.x, i2.z) + 0.14, i2.z], [s2In.x, hfn(s2In.x, s2In.z) + 0.14, s2In.z], [fl.vOut.x, hfn(fl.vOut.x, fl.vOut.z) + 0.14, fl.vOut.z]);
    }
    if (cfg.showProps && m >= 3 && fl.k % 2 === 0) {
      const mi = Math.floor(fl.edge.length / 2), out = fl.out[mi];
      const cp = add2(fl.edge[mi], mul2(out, 0.95));
      if (!insideRoadExact(cp, -1, 0.25) && Math.abs(cp.x) < halfE - 2 && Math.abs(cp.z) < halfE - 2) {
        const cy = hfn(cp.x, cp.z) + 0.14, yaw = Math.atan2(-out.x, -out.z);
        // Sleek v19 flat-plate wrap-around mast-arm traffic signal w/ frosted lenses & silver pinstripes
        bm.box('bldg_matte_black', cp.x, cy + 0.06, cp.z, 0.36, 0.38, 0.36, yaw);
        bm.box('bldg_matte_black', cp.x, cy + 2.75, cp.z, 0.16, 5.5, 0.16, yaw);
        bm.box('bldg_matte_black', cp.x - out.x * 1.55, cy + 5.38, cp.z - out.z * 1.55, 0.10, 0.10, 3.2, yaw);
        const hx = cp.x - out.x * 2.25, hz = cp.z - out.z * 2.25;
        bm.box('bldg_matte_black', hx, cy + 4.92, hz, 0.18, 0.96, 0.28, yaw);
        bm.box('bldg_halo_silver', hx, cy + 5.08, hz, 0.20, 0.016, 0.29, yaw);
        bm.box('bldg_halo_silver', hx, cy + 4.76, hz, 0.20, 0.016, 0.29, yaw);
        bm.box(fl.k === 0 ? 'bldg_lens_frosted' : 'bldg_signal_red', hx, cy + 5.22, hz, 0.21, 0.18, 0.18, yaw);
        bm.box('bldg_lens_frosted', hx, cy + 4.92, hz, 0.21, 0.18, 0.18, yaw);
        bm.box(fl.k === 0 ? 'bldg_signal_green' : 'bldg_lens_frosted', hx, cy + 4.62, hz, 0.21, 0.18, 0.18, yaw);
        // Near-side wrap-around head
        bm.box('bldg_matte_black', cp.x, cy + 3.05, cp.z, 0.22, 0.88, 0.28, yaw);
        bm.box(fl.k === 0 ? 'bldg_signal_green' : 'bldg_signal_red', cp.x, cy + (fl.k === 0 ? 2.78 : 3.32), cp.z, 0.25, 0.17, 0.17, yaw);
      }
    }
  }
  for (const mh of mhRecs) addRecessedManholeTS(mh.p, mh.r, 0.03);
  for (const dr of drRecs) addRecessedDrainTS(dr.p, dr.t, dr.o);

  // 4. Trimmed road segments, curbs, setback tiled sidewalks, parking & props
  const potCands: Array<{ p: V2; yaw: number }> = [];
  for (let si = 0; si < segs.length; si++) {
    const sg = segs[si], sp = splines[sg.sp];
    const s0 = sg.s0 + sg.t0, s1 = sg.s1 - sg.t1;
    if (s1 <= s0 + 0.5) continue;
    const n = Math.max(2, Math.ceil((s1 - s0) / 1.25));
    const pts = Array.from({ length: n + 1 }, (_, q) => evalS(curves[sg.sp], lerp(s0, s1, q / n)));
    const len = s1 - s0, hw = sg.hw, sw = sg.sw;
    const hasPark = sp.park !== 'none' && len >= 12.5;
    const parkD = hasPark ? (sp.park === 'angled' ? 3.1 : 2.2) : 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], ra = rightP(a.t), rb = rightP(b.t);
      const l0 = sub2(a.p, mul2(ra, hw)), l1 = sub2(b.p, mul2(rb, hw));
      const r0 = add2(a.p, mul2(ra, hw)), r1 = add2(b.p, mul2(rb, hw));
      const asphY = (x: number, z: number) => hfn(x, z) + 0.014;
      emitCut('bldg_asphalt', [l0, a.p, b.p, l1], roadHoles, asphY);
      emitCut('bldg_asphalt', [a.p, r0, r1, b.p], roadHoles, asphY);
      for (const side of [-1, 1]) {
        const ds = a.s - s0, dsN = b.s - s0, dm = 0.5 * (ds + dsN);
        const exS = side < 0 ? sg.ex0L : sg.ex0R, exE = side < 0 ? sg.ex1L : sg.ex1R;
        const pOff = (side === 1 && hasPark && ds > Math.max(3.6, exS + 2.0) && ds < len - Math.max(3.6, exE + 2.0)) ? parkD : 0;
        const pOffN = (side === 1 && hasPark && dsN > Math.max(3.6, exS + 2.0) && dsN < len - Math.max(3.6, exE + 2.0)) ? parkD : 0;
        const oa = mul2(ra, side), ob = mul2(rb, side);
        const e0 = add2(a.p, mul2(oa, hw + pOff)), e1 = add2(b.p, mul2(ob, hw + pOffN));
        if (pOff > 0 || pOffN > 0) {
          const k0 = add2(a.p, mul2(oa, hw)), k1 = add2(b.p, mul2(ob, hw));
          bm.quadUp('bldg_asphalt_patch', [k0.x, hfn(k0.x, k0.z), k0.z], [e0.x, hfn(e0.x, e0.z) - 0.005, e0.z], [e1.x, hfn(e1.x, e1.z) - 0.005, e1.z], [k1.x, hfn(k1.x, k1.z), k1.z]);
        }
        const mid = mul2(add2(e0, e1), 0.5);
        if (insideRoadExact(add2(mid, mul2(oa, 0.25)), si, 0.04)) continue;
        const c0 = add2(e0, mul2(oa, 0.19)), c1 = add2(e1, mul2(ob, 0.19));
        const w0 = add2(e0, mul2(oa, 0.19 + sw)), w1 = add2(e1, mul2(ob, 0.19 + sw));
        const isInlet = drRecs.some(d => d.si === si && d.side === side && Math.abs(dm - d.ds) < 0.45);
        if (!isInlet) {
          bm.prism(i % 2 === 0 ? 'bldg_curb_light' : 'bldg_curb_dark', [e0.x, hfn(e0.x, e0.z) + 0.145, e0.z], [c0.x, hfn(c0.x, c0.z) + 0.155, c0.z], [c1.x, hfn(c1.x, c1.z) + 0.155, c1.z], [e1.x, hfn(e1.x, e1.z) + 0.145, e1.z], hfn(e0.x, e0.z) - 0.16, hfn(e1.x, e1.z) - 0.16);
        }
        if (dm >= exS && dm <= len - exE) {
          const pm = pavers[hashU(i, si * 5 + side, cfg.seed) % 3];
          bm.quadUp(pm, [c0.x, hfn(c0.x, c0.z) + 0.14, c0.z], [w0.x, hfn(w0.x, w0.z) + 0.14, w0.z], [w1.x, hfn(w1.x, w1.z) + 0.14, w1.z], [c1.x, hfn(c1.x, c1.z) + 0.14, c1.z]);
        }
      }
    }
    // Road markings (double yellow / dashed white) + parking stripes + drains + props + pothole spots
    for (let ds = 2.6; ds < len - 2.6; ds += sp.dy ? 1.8 : 3.4) {
      const a = evalS(curves[sg.sp], s0 + ds), yaw = Math.atan2(a.t.x, a.t.z);
      if (sp.dy) {
        const rp = rightP(a.t);
        for (const o of [-0.1, 0.1]) {
          const p = add2(a.p, mul2(rp, o));
          bm.box('bldg_road_yellow', p.x, hfn(p.x, p.z) + 0.044, p.z, 0.09, 0.015, 1.82, yaw);
        }
      } else {
        bm.box('bldg_road_stripe', a.p.x, hfn(a.p.x, a.p.z) + 0.044, a.p.z, 0.12, 0.015, 1.75, yaw);
      }
    }
    if (hasPark) {
      const pitch = sp.park === 'angled' ? 3.2 : 5.0;
      const nS = Math.max(1, Math.floor((len - 7.8) / pitch));
      for (let k = 0; k <= nS; k++) {
        const a = evalS(curves[sg.sp], s0 + 4.0 + k * pitch), out = rightP(a.t);
        const dir = sp.park === 'angled' ? norm2(add2(mul2(out, 0.78), mul2(a.t, 0.62))) : out;
        const c = add2(add2(a.p, mul2(out, hw)), mul2(dir, parkD * 0.55));
        bm.box('bldg_road_stripe', c.x, hfn(c.x, c.z) + 0.025, c.z, 0.11, 0.015, parkD * 1.05, Math.atan2(dir.x, dir.z));
        if (k === 0 && sp.park === 'parallel') {
          const mA = evalS(curves[sg.sp], s0 + 4.0 + pitch * 0.5);
          const bc = add2(mA.p, mul2(rightP(mA.t), hw + parkD * 0.5));
          bm.box('bldg_parking_blue', bc.x, hfn(bc.x, bc.z) + 0.022, bc.z, parkD * 0.65, 0.015, pitch * 0.62, Math.atan2(mA.t.x, mA.t.z));
        }
      }
    }
    for (let ds = 4.2; ds < len - 3.6; ds += 4.2) {
      const a = evalS(curves[sg.sp], s0 + ds), rp = rightP(a.t);
      potCands.push({ p: add2(a.p, mul2(rp, ((Math.floor(ds) + si) % 2 === 0 ? 1 : -1) * hw * 0.45)), yaw: Math.atan2(a.t.x, a.t.z) });
    }
    if (cfg.showProps && len >= 7.5) {
      for (const side of [-1, 1]) {
        let pi = 0;
        for (let ds = 5.0; ds < len - 4.0; ds += 7.2, pi++) {
          const a = evalS(curves[sg.sp], s0 + ds), out = mul2(rightP(a.t), side);
          const pOff = (side === 1 && hasPark && ds > 3.0 && ds < len - 3.0) ? parkD : 0;
          const pp = add2(a.p, mul2(out, hw + pOff + 0.65));
          if (insideRoad(pp, si, 0.25) || Math.abs(pp.x) > halfE - 2 || Math.abs(pp.z) > halfE - 2) continue;
          const py = hfn(pp.x, pp.z) + 0.14, yaw = Math.atan2(-out.x, -out.z);
          const slot = (pi + si) % 4;
          if (slot === 0) {
            // Sculptural v19 champagne-silver "Halo" ring-LED streetlamp
            bm.box('bldg_matte_black', pp.x, py - 0.04, pp.z, 0.24, 0.24, 0.24, yaw);
            bm.box('bldg_halo_silver', pp.x, py + 2.15, pp.z, 0.14, 4.3, 0.14, yaw);
            bm.box('bldg_halo_silver', pp.x, py + 4.42, pp.z, 0.44, 0.22, 0.44, yaw);
            bm.box('bldg_halo_ring',   pp.x, py + 4.58, pp.z, 0.88, 0.045, 0.88, yaw);
            bm.box('bldg_matte_black', pp.x, py + 4.62, pp.z, 0.90, 0.036, 0.90, yaw);
          } else if (slot === 1) {
            // Red fire hydrant (drains are boolean-cut & recessed via drRecs!)
            bm.box('bldg_hydrant_red', pp.x, py + 0.34, pp.z, 0.26, 0.68, 0.26, yaw);
            bm.box('bldg_brass_warm', pp.x, py + 0.72, pp.z, 0.12, 0.08, 0.12, yaw);
          } else if (slot === 2 && pi === 2 && si === 0) {
            // Municipal v19 pale-oak-base wayfinding totem w/ yellow 'i' crown
            const tx = pp.x + out.x * 0.28, tz = pp.z + out.z * 0.28;
            bm.box('bldg_oak_pale', tx, py + 0.44, tz, 0.62, 0.88, 0.14, yaw);
            bm.box('bldg_matte_black', tx, py + 1.62, tz, 0.62, 1.48, 0.14, yaw);
            bm.box('bldg_wayfind_yellow', tx, py + 2.50, tz, 0.64, 0.28, 0.15, yaw);
          } else {
            // Timber park bench w/ matte-black frame
            bm.box('bldg_timber_warm', pp.x + out.x * 0.42, py + 0.42, pp.z + out.z * 0.42, 1.45, 0.08, 0.42, yaw);
            bm.box('bldg_timber_warm', pp.x + out.x * 0.60, py + 0.72, pp.z + out.z * 0.60, 1.45, 0.34, 0.07, yaw);
            bm.box('bldg_matte_black', pp.x + out.x * 0.42, py + 0.16, pp.z + out.z * 0.42, 1.25, 0.38, 0.36, yaw);
          }
        }
      }
    }
  }

  // 5. Optional compact corner reference buildings seated cleanly on sloped retaining skirts!
  if (cfg.showBuildings && (cfg.preset === 'junction_hub' || cfg.preset === 'hillside')) {
    const lots: Array<[number, number, number, MaterialKey, MaterialKey]> = cfg.preset === 'junction_hub'
      ? [[-16.5, -16.5, 0.1, 'bldg_terra_salmon', 'bldg_awning_burgundy'], [18.5, 14.5, -Math.PI * 0.75, 'bldg_limestone_cream', 'bldg_awning_forest'], [-10, 19, Math.PI, 'bldg_timber_warm', 'bldg_wall_charcoal']]
      : [[0, 19, Math.PI, 'bldg_terra_salmon', 'bldg_awning_forest'], [19.5, 4, -Math.PI * 0.55, 'bldg_blue_cobalt', 'bldg_awning_burgundy'], [-19.5, -4, Math.PI * 0.45, 'bldg_emerald_deep', 'bldg_wall_charcoal']];
    for (const [bx, bz, byaw, wallMat, awnMat] of lots) {
      if (insideRoad({ x: bx, z: bz }, -1, 4.8)) continue;
      let maxH = -1e9, minH = 1e9;
      for (const ox of [-4.2, 4.2]) for (const oz of [-3.4, 3.4]) { const y = hfn(bx + ox, bz + oz); maxH = Math.max(maxH, y); minH = Math.min(minH, y); }
      const baseY = maxH + 0.14, fd = Math.max(0.2, maxH - minH + 2.0);
      bm.box('bldg_granite_plinth', bx, baseY - fd * 0.5, bz, 8.8, fd, 7.2, byaw);
      bm.box('bldg_granite_plinth', bx, baseY + 1.8, bz, 8.4, 3.6, 6.8, byaw);
      bm.box('bldg_glass_lobby', bx, baseY + 1.9, bz, 8.5, 2.2, 5.2, byaw);
      bm.box(awnMat, bx + Math.sin(byaw) * 4.0, baseY + 3.05, bz + Math.cos(byaw) * 4.0, 7.2, 0.28, 1.35, byaw);
      bm.box(wallMat, bx, baseY + 7.2, bz, 8.4, 7.2, 6.8, byaw);
      bm.box('bldg_glass_curtain', bx, baseY + 7.2, bz, 8.55, 5.6, 5.4, byaw);
      bm.box('bldg_frame_dark', bx, baseY + 10.95, bz, 8.8, 0.35, 7.2, byaw);
    }
  }

  // 6. Real 3D Potholes (procedural count + user click-on-road custom potholes!)
  const pool = potCands.slice();
  for (let k = 0; k < cfg.potholeCount && pool.length > 0; k++) {
    const idx = (k * 3 + hashU(k, 5, cfg.seed)) % pool.length;
    const c = pool.splice(idx, 1)[0];
    addPothole(potBm, c.p.x, c.p.z, 0.48 + (k % 4) * 0.1, 0.38 + (k % 3) * 0.08, c.yaw + k * 0.4, cfg.wetPuddles && k % 3 !== 1, hfn, cfg.seed + k * 71);
  }
  cfg.customPotholes.forEach(([px, pz], k) => {
    addPothole(potBm, px, pz, 0.62, 0.48, k * 0.7, cfg.wetPuddles, hfn, cfg.seed + 5000 + k * 37);
  });

  // 7. Spline & N-way hub visualization overlay
  for (const c of curves) {
    for (let k = 0; k + 1 < c.length; k++) {
      vizBm.bar('bldg_spline_cyan', [c[k].p.x, hfn(c[k].p.x, c[k].p.z) + 0.68, c[k].p.z], [c[k + 1].p.x, hfn(c[k + 1].p.x, c[k + 1].p.z) + 0.68, c[k + 1].p.z], 0.095);
    }
  }
  for (const hub of hubs) {
    if (hub.arms.length < 2) continue;
    const r = 0.7 + hub.arms.length * 0.16;
    vizBm.box('bldg_spline_hub', hub.pos.x, hfn(hub.pos.x, hub.pos.z) + 0.85, hub.pos.z, r, 1.5, r, Math.PI * 0.25);
  }

  const root = new THREE.Group();
  root.name = `Asset_RoadLab_${cfg.preset}`;
  root.add(bm.toGroup('RoadLab_Static', mats));
  const potGroup = potBm.toGroup('Potholes_All', mats);
  const vizGroup = vizBm.toGroup('RoadSplineViz', mats);
  vizGroup.visible = cfg.showSplines;
  root.add(potGroup, vizGroup);

  const controller: BuildingController = {
    hasFractureSim: () => false,
    hasBlastSphere: () => false,
    hasCranes: () => false,
    hasPotholes: () => true,
    hasSplineViz: () => true,
    getDuration: () => 0,
    getTime: () => 0,
    getShardCount: () => 0,
    detonate: () => {},
    setIntact: () => {},
    setSettled: () => {},
    setTime: () => {},
    setPlaying: () => {},
    setSpeed: () => {},
    setShowBlastSphere: () => {},
    setCranesActive: () => {},
    setPotholeLevel: (lvl: RoadPotholeLevel) => { potGroup.visible = lvl > 0; },
    setShowSplines: (v: boolean) => { vizGroup.visible = v; },
  };

  const cameras: CameraPreset[] = [
    { id: 'hero', label: 'Aerial 3/4', position: [38, 30, 42], target: [0, 2.5, 0], fov: 44 },
    { id: 'top', label: 'Plan View', position: [0, 56, 10], target: [0, 2.0, 0], fov: 44 },
    { id: 'hub', label: 'Junction Close', position: [14, 11, 16], target: [0, hfn(0, 0) + 0.8, 0], fov: 46 },
    { id: 'slope', label: 'Incline Side', position: [44, 13, 6], target: [0, 3.0, -4], fov: 44 },
  ];

  return { group: root, controller, cameras, plinthRadius: 46, junctionCount, maxDegree };
}

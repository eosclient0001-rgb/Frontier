import * as THREE from 'three';
import { addCurledSteelPetals, evalDamageSDF, inRaceTunnelCore, type DamageZone } from './damage';
import { MeshBatcher, catenaryPoints, v3, type Vec3 } from './geom';
import type { MaterialKey } from './materials';
import { clamp, createRng, lerp } from './rng';
import type { AircraftVariant } from './types';

export interface AircraftPalette {
  skinA: MaterialKey;
  skinB: MaterialKey;
  panel: MaterialKey;
  belly: MaterialKey;
  dull: MaterialKey;
  polished: MaterialKey;
  seam: MaterialKey;
  stripe: MaterialKey;
  rib: MaterialKey;
  interior: MaterialKey;
  weather: MaterialKey;
  rim: MaterialKey;
  glass: MaterialKey;
  scorch: MaterialKey;
  prop: MaterialKey;
  propTip: MaterialKey;
  tire: MaterialKey;
  wood: MaterialKey;
  linen: MaterialKey;
  linenDark: MaterialKey;
}

export function getAircraftPalette(
  variant: AircraftVariant,
  scheme: 'commercial' | 'olive' | 'stealth' | 'cargo' | 'ww1'
): AircraftPalette {
  const weather: MaterialKey =
    variant === 'jungle' ? 'jungle_moss' :
    variant === 'arctic' ? 'arctic_snow' :
    variant === 'city' ? 'air_white_soot' :
    variant === 'ocean' ? 'steel_rust_ocean' : 'air_ochre';

  const base: AircraftPalette = {
    skinA: variant === 'city' ? 'air_white_dirty' : 'air_white',
    skinB: variant === 'city' ? 'air_white_soot' : 'air_white_dirty',
    panel: variant === 'city' ? 'air_white_soot' : 'air_alu_panel',
    belly: variant === 'jungle' ? 'air_alu_dull' : 'air_alu_bare',
    dull: 'air_alu_dull',
    polished: variant === 'ocean' ? 'air_alu_dull' : 'air_alu_polished',
    seam: 'air_alu_seam',
    stripe: variant === 'jungle' ? 'air_crimson' : variant === 'city' ? 'air_navy' : 'air_teal',
    rib: 'air_alu_rib',
    interior: 'air_alu_dark',
    weather,
    rim: variant === 'ocean' ? 'steel_rust_ocean' : variant === 'city' ? 'air_alu_dull' : 'air_alu_bare',
    glass: 'air_cockpit_glass',
    scorch: 'air_scorch',
    prop: 'air_prop_black',
    propTip: 'air_prop_yellow',
    tire: 'rubber_black',
    wood: 'air_wood_spruce',
    linen: variant === 'jungle' || variant === 'ocean' ? 'air_linen_dark' : 'air_linen',
    linenDark: 'air_linen_dark',
  };

  if (scheme === 'olive') {
    return {
      ...base,
      skinA: 'air_olive',
      skinB: variant === 'desert' ? 'air_ochre' : variant === 'arctic' ? 'air_white_dirty' : 'air_olive_dark',
      panel: 'air_olive_dark',
      belly: variant === 'ocean' ? 'air_alu_dull' : 'air_alu_bare',
      stripe: 'air_prop_yellow',
    };
  }
  if (scheme === 'stealth') {
    return {
      ...base,
      skinA: 'air_stealth_grey',
      skinB: 'air_stealth_dark',
      panel: 'air_stealth_ram',
      belly: 'air_stealth_grey',
      stripe: 'air_stealth_dark',
      seam: 'air_stealth_dark',
      glass: 'air_canopy_gold',
    };
  }
  if (scheme === 'cargo') {
    return {
      ...base,
      skinA: variant === 'desert' ? 'air_white_dirty' : 'air_cargo_grey',
      skinB: 'air_alu_dull',
      panel: 'air_stealth_grey',
      belly: 'air_alu_dull',
      stripe: 'air_stealth_dark',
      seam: 'air_alu_dark',
    };
  }
  if (scheme === 'ww1') {
    return {
      ...base,
      skinA: 'air_olive',
      skinB: base.linen,
      panel: 'air_mahogany',
      belly: base.linen,
      stripe: variant === 'arctic' ? 'air_roundel_red' : 'air_olive_dark',
      rib: 'air_wood_spruce',
      rim: 'air_wood_spruce',
      seam: 'air_mahogany',
    };
  }
  return base;
}

/* ============================================================================
 * 1. FRITSCH-CARLSON MONOTONE CUBIC HERMITE FUSELAGE LOFT
 * ============================================================================ */

export interface FuselageStation {
  u: number;          // 0 = tail, 1 = nose
  z: number;          // local meters
  cy: number;         // centerline Y
  rx: number;         // half-width X
  ryTop: number;      // upper half-height above cy
  ryBot: number;      // lower half-height below cy
  /** 0 = smooth ellipse, 1 = sharp stealth diamond chine. */
  chine?: number;
  /** Vertical position (0..1) of chine crease (default 0.45). */
  chineV?: number;
  /** Flat lower belly blend (0..1). */
  flatBot?: number;
  /** Superellipse boxiness (0 = ellipse n=2, 1 = rounded box n=4.2). */
  boxy?: number;
  /** Optional double-bubble waist width bulge (-0.1..0.2). */
  shoulder?: number;
}

/** Computes overshoot-free monotone cubic Hermite tangents for a 1D curve (xs strictly increasing). */
function monotoneTangents(xs: number[], ys: number[]): number[] {
  const n = xs.length;
  const m = new Array<number>(n).fill(0);
  if (n < 2) return m;
  const d = new Array<number>(n - 1);
  for (let i = 0; i < n - 1; i++) {
    d[i] = (ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]);
  }
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      const h0 = xs[i] - xs[i - 1];
      const h1 = xs[i + 1] - xs[i];
      m[i] = (3 * (h0 + h1)) / ((2 * h1 + h0) / d[i - 1] + (h1 + 2 * h0) / d[i]);
    }
  }
  // Fritsch-Carlson monotonicity clamp
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(d[i]) < 1e-8) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const s = a * a + b * b;
      if (s > 9) {
        const tau = 3 / Math.sqrt(s);
        m[i] = tau * a * d[i];
        m[i + 1] = tau * b * d[i];
      }
    }
  }
  return m;
}

function evalHermite(xs: number[], ys: number[], ms: number[], x: number): number {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let i = 0;
  while (i < n - 2 && x > xs[i + 1]) i++;
  const h = Math.max(1e-6, xs[i + 1] - xs[i]);
  const t = (x - xs[i]) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * ms[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * ms[i + 1];
}

export interface FuselageEvaluator {
  sampleStation: (u: number) => FuselageStation;
  evalPt: (u: number, v: number, side: 1 | -1) => Vec3;
  evalNormal: (u: number, v: number, side: 1 | -1) => THREE.Vector3;
  zMin: number;
  zMax: number;
}

/** Smooth C1 monotone cubic Hermite fuselage cross-section evaluator (v=0 keel, v=1 crown). */
export function makeFuselageEvaluator(stations: readonly FuselageStation[]): FuselageEvaluator {
  const us = stations.map((s) => s.u);
  const zs = stations.map((s) => s.z);
  const cys = stations.map((s) => s.cy);
  const rxs = stations.map((s) => s.rx);
  const rts = stations.map((s) => s.ryTop);
  const rbs = stations.map((s) => s.ryBot);
  const chs = stations.map((s) => s.chine ?? 0);
  const cvs = stations.map((s) => s.chineV ?? 0.45);
  const fbs = stations.map((s) => s.flatBot ?? 0);
  const bxs = stations.map((s) => s.boxy ?? 0);
  const shs = stations.map((s) => s.shoulder ?? 0);

  const mZ = monotoneTangents(us, zs);
  const mCy = monotoneTangents(us, cys);
  const mRx = monotoneTangents(us, rxs);
  const mRt = monotoneTangents(us, rts);
  const mRb = monotoneTangents(us, rbs);
  const mCh = monotoneTangents(us, chs);
  const mCv = monotoneTangents(us, cvs);
  const mFb = monotoneTangents(us, fbs);
  const mBx = monotoneTangents(us, bxs);
  const mSh = monotoneTangents(us, shs);

  const sampleStation = (u: number): FuselageStation => {
    const uc = clamp(u, us[0], us[us.length - 1]);
    return {
      u: uc,
      z: evalHermite(us, zs, mZ, uc),
      cy: evalHermite(us, cys, mCy, uc),
      rx: Math.max(0, evalHermite(us, rxs, mRx, uc)),
      ryTop: Math.max(0, evalHermite(us, rts, mRt, uc)),
      ryBot: Math.max(0, evalHermite(us, rbs, mRb, uc)),
      chine: clamp(evalHermite(us, chs, mCh, uc), 0, 1),
      chineV: clamp(evalHermite(us, cvs, mCv, uc), 0.15, 0.85),
      flatBot: clamp(evalHermite(us, fbs, mFb, uc), 0, 1),
      boxy: clamp(evalHermite(us, bxs, mBx, uc), 0, 1),
      shoulder: evalHermite(us, shs, mSh, uc),
    };
  };

  const evalPt = (u: number, v: number, side: 1 | -1): Vec3 => {
    const st = sampleStation(u);
    const vc = clamp(v, 0, 1);
    const ang = -Math.PI * 0.5 + vc * Math.PI;
    let sx = Math.max(0, Math.cos(ang));
    let sy = Math.sin(ang);

    const bx = st.boxy ?? 0;
    if (bx > 0.001) {
      const p = lerp(1.0, 0.46, bx);
      sx = Math.pow(sx, p);
      sy = Math.sign(sy) * Math.pow(Math.abs(sy), p);
    }

    const sh = st.shoulder ?? 0;
    if (Math.abs(sh) > 0.001) {
      sx *= 1 + sh * Math.sin(vc * Math.PI) * Math.sin(vc * Math.PI * 2);
    }

    const ch = st.chine ?? 0;
    if (ch > 0.001) {
      const cv = st.chineV ?? 0.45;
      let dx: number;
      let dy: number;
      if (vc < cv) {
        const t = vc / cv; // 0 keel -> 1 chine tip
        dx = Math.pow(t, 0.88);
        dy = -1 + Math.pow(t, 0.72) * 1.02;
      } else {
        const t = (vc - cv) / (1 - cv); // 0 chine tip -> 1 crown
        dx = Math.pow(1 - t, 0.68);
        dy = 0.02 + Math.sin(t * Math.PI * 0.5) * 0.98;
      }
      sx = lerp(sx, dx, ch);
      sy = lerp(sy, dy, ch);
    }

    let y = st.cy + (sy >= 0 ? sy * st.ryTop : sy * st.ryBot);
    const fb = st.flatBot ?? 0;
    if (fb > 0.001 && sy < -0.55) {
      const floorY = st.cy - st.ryBot * (1 - fb * 0.28);
      if (y < floorY) y = lerp(y, floorY, 0.85);
    }
    const xAbs = vc <= 1e-4 || vc >= 1 - 1e-4 ? 0 : Math.max(0.001, sx * st.rx);
    return { x: side * xAbs, y, z: st.z };
  };

  const evalNormal = (u: number, v: number, side: 1 | -1): THREE.Vector3 => {
    const du = 0.004;
    const dv = 0.01;
    const u0 = clamp(u - du, 0, 1);
    const u1 = clamp(u + du, 0, 1);
    const v0 = clamp(v - dv, 0, 1);
    const v1 = clamp(v + dv, 0, 1);
    const pu0 = evalPt(u0, v, side);
    const pu1 = evalPt(u1, v, side);
    const pv0 = evalPt(u, v0, side);
    const pv1 = evalPt(u, v1, side);
    const tu = v3(pu1.x - pu0.x, pu1.y - pu0.y, pu1.z - pu0.z);
    const tv = v3(pv1.x - pv0.x, pv1.y - pv0.y, pv1.z - pv0.z);
    const n = new THREE.Vector3().crossVectors(tu, tv);
    if (side > 0) n.negate();
    if (n.lengthSq() < 1e-10) return v3(side, 0, 0);
    return n.normalize();
  };

  return { sampleStation, evalPt, evalNormal, zMin: zs[0], zMax: zs[zs.length - 1] };
}

/** Builds a non-uniform u array clustered densely at nose (u~1), tail (u~0), & optional focal points. */
function buildClusteredU(uMin: number, uMax: number, count: number, clusterNose = true, clusterTail = true): number[] {
  const arr: number[] = [];
  for (let i = 0; i <= count; i++) {
    let t = i / count;
    if (clusterNose && uMax > 0.9 && t > 0.65) {
      const k = (t - 0.65) / 0.35;
      t = 0.65 + 0.35 * Math.pow(k, 0.72);
    }
    if (clusterTail && uMin < 0.1 && t < 0.25) {
      const k = t / 0.25;
      t = 0.25 * (1 - Math.pow(1 - k, 0.78));
    }
    arr.push(lerp(uMin, uMax, t));
  }
  return arr;
}

export interface CockpitHoleSpec {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  /** Optional swept bottom-sill lift toward nose or aft: returns min v at given u. */
  vMinFn?: (u: number) => number;
  /** Optional top-brow curve: returns max v at given u. */
  vMaxFn?: (u: number) => number;
  /** Exact 2D parametric polygon inclusion test (handles arbitrary slanted V-chevron panes!). */
  contains?: (u: number, v: number) => boolean;
}

export interface LoftedFuselageOpts {
  nu?: number;
  nv?: number;
  uMin?: number;
  uMax?: number;
  thickness?: number;
  stripeV?: [number, number] | null;
  stripeU?: [number, number];
  /** Optional secondary thin pinstripe above/below cheatline. */
  pinStripe?: boolean;
  bellyV?: number | ((u: number) => number);
  /** Optional smooth custom outer skin classifier (replaces default blocky camo!). */
  customMat?: (u: number, v: number, side: 1 | -1) => MaterialKey | null;
  /** Optional recessed open cockpit windshield cavity. */
  cockpitHole?: CockpitHoleSpec | null;
  /** Optional radome seam ring station u (e.g. 0.92). */
  radomeSeamU?: number | null;
  /** Number of thin circumferential fuselage panel-line seam rings. */
  panelRingCount?: number;
  /** Internal structural ring-frames (visible through breaches!). */
  ringCount?: number;
  /** Internal longitudinal Z-stringers. */
  stringerCount?: number;
  /** Optional max u for stringers so none poke through tapered noses. */
  stringerUMax?: number;
  /** Cabin floor height v (null to omit). */
  floorV?: number | null;
  floorHoleU?: [number, number] | null;
  /** Add curved overhead luggage stowage bins & insulation inside commercial breaches. */
  overheadBins?: boolean;
  /** Add subtle alternate panel-tone fuselage rings for realism. */
  panelVariation?: boolean;
  petals?: boolean;
  severity?: number;
  capTail?: boolean;
  capNose?: boolean;
  /** Add rounded hemispherical nose dome if uMax=1. */
  noseDome?: boolean;
  /** Open-split fracture crown at uMin or uMax. */
  fractureAtUMin?: boolean;
  fractureAtUMax?: boolean;
  /** Darkening material for nose cone ahead of radomeSeamU (e.g. stealth/cargo). */
  radomeMat?: MaterialKey | null;
}

export function addLoftedFuselage(
  b: MeshBatcher,
  stations: readonly FuselageStation[],
  zones: readonly DamageZone[],
  pal: AircraftPalette,
  opts: LoftedFuselageOpts = {}
): FuselageEvaluator {
  const {
    nu = 68,
    nv = 28,
    uMin = 0,
    uMax = 1,
    thickness = 0.09,
    stripeV = [0.47, 0.54],
    stripeU = [0.08, 0.87],
    pinStripe = true,
    bellyV = 0.34,
    customMat = null,
    cockpitHole = null,
    radomeSeamU = null,
    panelRingCount = 12,
    ringCount = 26,
    stringerCount = 10,
    stringerUMax = Math.min(uMax - 0.05, 0.90),
    floorV = 0.28,
    floorHoleU = null,
    overheadBins = false,
    panelVariation = true,
    petals = true,
    severity = 0.62,
    capTail = false,
    capNose = false,
    fractureAtUMin = false,
    fractureAtUMax = false,
    radomeMat = null,
  } = opts;

  const ev = makeFuselageEvaluator(stations);
  const segsU = Math.max(8, Math.round(nu * (uMax - uMin)));
  const uVals = buildClusteredU(uMin, uMax, segsU, uMax > 0.92, uMin < 0.08);

  const inCockpitHole = (u: number, v: number): number => {
    if (!cockpitHole) return 1.0;
    if (cockpitHole.contains) return cockpitHole.contains(u, v) ? -1.0 : 1.0;
    const vLo = cockpitHole.vMinFn ? cockpitHole.vMinFn(u) : cockpitHole.v0;
    const vHi = cockpitHole.vMaxFn ? cockpitHole.vMaxFn(u) : cockpitHole.v1;
    const du = Math.max(cockpitHole.u0 - u, u - cockpitHole.u1) / Math.max(0.015, (cockpitHole.u1 - cockpitHole.u0) * 0.5);
    const dv = Math.max(vLo - v, v - vHi) / Math.max(0.03, (vHi - vLo) * 0.5);
    return Math.max(du, dv);
  };

  for (const side of [-1, 1] as const) {
    const grid: Vec3[][] = [];
    for (let i = 0; i <= segsU; i++) {
      const u = uVals[i];
      const row: Vec3[] = [];
      for (let j = 0; j <= nv; j++) {
        row.push(ev.evalPt(u, j / nv, side));
      }
      grid.push(row);
    }

    const maskAt = (u: number, v: number): number => {
      const ch = inCockpitHole(u, v);
      if (u <= 0.01 || u >= 0.992) return Math.min(1.0, ch);
      return Math.min(evalDamageSDF(u, v, side, zones), ch);
    };

    b.addThickShellGrid(
      grid,
      (i, j) => {
        const u = uVals[i];
        const v = j / nv;
        if (cockpitHole && inCockpitHole(u, v) < 0.15) return thickness * 0.45;
        return thickness;
      },
      (i, j) => maskAt((uVals[i] + uVals[i + 1]) * 0.5, (j + 0.5) / nv) >= 0,
      (i, j) => {
        const u = (uVals[i] + uVals[i + 1]) * 0.5;
        const v = (j + 0.5) / nv;
        const d = evalDamageSDF(u, v, side, zones);
        if (d < 0.09) return pal.scorch;
        if (d < 0.18) return pal.dull;
        if (radomeMat && radomeSeamU && u >= radomeSeamU) return radomeMat;
        if (customMat) {
          const cm = customMat(u, v, side);
          if (cm) return cm;
        }
        if (stripeV && u >= stripeU[0] && u <= stripeU[1]) {
          if (v >= stripeV[0] && v <= stripeV[1]) return pal.stripe;
          if (pinStripe && Math.abs(v - (stripeV[1] + 0.022)) < 0.008) return pal.dull;
        }
        const bv = typeof bellyV === 'function' ? bellyV(u) : bellyV;
        if (v < bv) return pal.belly;
        if (panelVariation && u > 0.14 && u < 0.84) {
          const band = Math.floor(u * 14);
          if (band % 5 === 2 && v > 0.58 && v < 0.82) return pal.panel;
        }
        return pal.skinA;
      },
      pal.interior,
      pal.rim,
      side > 0,
      { u0: capTail && uMin > 0.01, u1: capNose && uMax < 0.99, v0: false, v1: false },
      (i, j) => maskAt(uVals[i], j / nv)
    );
  }

  // Subtle thin circumferential riveted skin-panel seam rings (gives real stressed-skin scale!)
  const addSeamRing = (u: number, rad: number, mat: MaterialKey) => {
    const st = ev.sampleStation(u);
    if (st.rx < 0.25) return;
    for (const side of [-1, 1] as const) {
      let run: THREE.Vector3[] = [];
      const flush = () => {
        if (run.length >= 2) b.addTube(mat, run, rad, 4, false, false);
        run = [];
      };
      const steps = 20;
      for (let k = 0; k <= steps; k++) {
        const v = k / steps;
        if (evalDamageSDF(u, v, side, zones) < 0.16 || inCockpitHole(u, v) < 0.12) {
          flush();
          continue;
        }
        const p = ev.evalPt(u, v, side);
        const n = ev.evalNormal(u, v, side);
        run.push(v3(p.x + n.x * 0.006, p.y + n.y * 0.006, p.z + n.z * 0.006));
      }
      flush();
    }
  };
  if (panelRingCount > 0) {
    for (let r = 1; r < panelRingCount; r++) {
      const u = lerp(Math.max(uMin + 0.04, 0.12), Math.min(uMax - 0.06, 0.84), r / panelRingCount);
      if (inRaceTunnelCore(u, zones, 0.96)) continue;
      addSeamRing(u, Math.max(0.004, thickness * 0.055), pal.panel);
    }
  }
  if (radomeSeamU && radomeSeamU > uMin + 0.01 && radomeSeamU < uMax - 0.01) {
    addSeamRing(radomeSeamU, Math.max(0.009, thickness * 0.13), pal.seam);
  }

  // Dense internal C-channel aluminum ring-frames (only emitted near damage or open ends to stay crisp & lean!)
  const isNearBreach = (u: number): boolean => {
    if (fractureAtUMin && u < uMin + 0.12) return true;
    if (fractureAtUMax && u > uMax - 0.12) return true;
    for (const z of zones) {
      if (Math.abs(u - z.u) < z.ru * 2.15) return true;
    }
    return false;
  };
  if (ringCount > 0) {
    for (let r = 1; r < ringCount; r++) {
      const u = lerp(uMin + 0.015, Math.min(uMax - 0.015, stringerUMax + 0.03), r / ringCount);
      if (inRaceTunnelCore(u, zones, 0.92) || !isNearBreach(u)) continue;
      const st = ev.sampleStation(u);
      if (st.rx < 0.28) continue;
      const pts: THREE.Vector3[] = [];
      const steps = 22;
      for (let k = 0; k <= steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const side: 1 | -1 = Math.sin(a) >= 0 ? 1 : -1;
        const v = 0.5 - 0.5 * Math.cos(a);
        const p = ev.evalPt(u, v, side);
        pts.push(v3(p.x * 0.92, lerp(st.cy, p.y, 0.92), p.z));
      }
      b.addTube(pal.rib, pts, Math.max(0.026, thickness * 0.48), 5, false, false);
    }
  }

  // Dense internal longitudinal Z-stringers (strictly clipped inside stringerUMax & only around breaches!)
  if (stringerCount > 0) {
    const sMax = Math.min(uMax - 0.015, stringerUMax);
    for (const side of [-1, 1] as const) {
      for (let s = 1; s <= stringerCount; s++) {
        const v = lerp(0.14, 0.92, s / (stringerCount + 1));
        let run: THREE.Vector3[] = [];
        const flush = () => {
          if (run.length >= 2) b.addTube(pal.rib, run, Math.max(0.016, thickness * 0.26), 4, false, false);
          run = [];
        };
        const samples = 48;
        for (let i = 0; i <= samples; i++) {
          const u = lerp(uMin + 0.01, sMax, i / samples);
          const st = ev.sampleStation(u);
          if (st.rx < 0.30 || inRaceTunnelCore(u, zones, 0.89) || !isNearBreach(u)) {
            flush();
            continue;
          }
          const p = ev.evalPt(u, v, side);
          run.push(v3(p.x * 0.91, lerp(st.cy, p.y, 0.91), p.z));
        }
        flush();
      }
    }
  }

  // Cabin floor deck + longitudinal under-floor keel beams
  if (floorV !== null) {
    for (let i = 0; i < segsU; i++) {
      const u0 = uVals[i];
      const u1 = uVals[i + 1];
      const um = (u0 + u1) * 0.5;
      if (um < 0.14 || um > 0.88) continue;
      if (floorHoleU && um > floorHoleU[0] && um < floorHoleU[1]) continue;
      const pL0 = ev.evalPt(u0, floorV, 1);
      const pL1 = ev.evalPt(u1, floorV, 1);
      const pR0 = ev.evalPt(u0, floorV, -1);
      const pR1 = ev.evalPt(u1, floorV, -1);
      if (Math.abs(pL0.x) < 0.30 || Math.abs(pL1.x) < 0.30) continue;
      b.addFlatQuad(
        pal.interior,
        { x: pR0.x * 0.92, y: pR0.y, z: pR0.z },
        { x: pR1.x * 0.92, y: pR1.y, z: pR1.z },
        { x: pL1.x * 0.92, y: pL1.y, z: pL1.z },
        { x: pL0.x * 0.92, y: pL0.y, z: pL0.z }
      );
      if (overheadBins && i % 2 === 0 && !inRaceTunnelCore(um, zones, 0.96) && isNearBreach(um)) {
        for (const side of [-1, 1] as const) {
          const ob0 = ev.evalPt(um, 0.80, side);
          const dz = Math.abs(pL1.z - pL0.z) * 1.95;
          if (Math.abs(ob0.x) > 0.75) {
            b.pushTransform([ob0.x * 0.76, ob0.y - 0.14, ob0.z], [0, 0, side * 0.35]);
            b.addBox('air_alu_panel', 0.42, 0.28, dz);
            b.popMatrix();
          }
        }
      }
    }
  }

  // Contour-anchored curled torn-aluminum petals
  if (petals && zones.length > 0) {
    const clipZones = zones.filter((z) => z.u >= uMin + 0.02 && z.u <= uMax - 0.02);
    if (clipZones.length > 0) {
      addCurledSteelPetals(b, ev.evalPt, clipZones, pal.skinA, pal.interior, pal.rim, severity * 0.88);
    }
  }

  // Rich ragged fracture crowns at split-fuselage ends (Refs 4 & 6!)
  if (fractureAtUMin) addFractureCrown(b, ev, uMin, -1, pal, 411);
  if (fractureAtUMax) addFractureCrown(b, ev, uMax, 1, pal, 422);

  return ev;
}

/** Dense Hollywood-grade jagged torn-fuselage end crown: protruding stringers, bent skin tongues, insulation & cables! */
export function addFractureCrown(
  b: MeshBatcher,
  ev: FuselageEvaluator,
  uEdge: number,
  dirZ: 1 | -1,
  pal: AircraftPalette,
  seed: number
): void {
  const rng = createRng(seed);
  const st = ev.sampleStation(uEdge);
  if (st.rx < 0.35) return;
  const rAvg = (st.rx + st.ryTop) * 0.5;

  // 18 protruding twisted stringer ribs
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (rng() - 0.5) * 0.22;
    const side: 1 | -1 = Math.sin(a) >= 0 ? 1 : -1;
    const v = 0.5 - 0.5 * Math.cos(a);
    const p0 = ev.evalPt(uEdge, v, side);
    const n = ev.evalNormal(uEdge, v, side);
    const len = rAvg * lerp(0.28, 0.92, rng());
    const bend = (rng() - 0.42) * rAvg * 0.36;
    const p1 = v3(p0.x + n.x * bend * 0.4, p0.y + n.y * bend * 0.4 - len * 0.14, p0.z + dirZ * len * 0.55);
    const p2 = v3(p0.x + n.x * bend + (rng() - 0.5) * 0.25, p0.y + n.y * bend - len * 0.32, p0.z + dirZ * len);
    b.addTube(i % 3 === 0 ? pal.dull : pal.rib, [v3(p0.x, p0.y, p0.z), p1, p2], lerp(0.022, 0.044, rng()), 4, true, true);
  }

  // 12 torn bent outward-curled aluminum skin tongues + tan insulation wedges
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + rng() * 0.4;
    const side: 1 | -1 = Math.sin(a) >= 0 ? 1 : -1;
    const v0 = clamp(0.5 - 0.5 * Math.cos(a - 0.14), 0.04, 0.96);
    const v1 = clamp(0.5 - 0.5 * Math.cos(a + 0.14), 0.04, 0.96);
    const p0 = ev.evalPt(uEdge, v0, side);
    const p1 = ev.evalPt(uEdge, v1, side);
    const n = ev.evalNormal(uEdge, (v0 + v1) * 0.5, side);
    const len = rAvg * lerp(0.22, 0.68, rng());
    const curl = lerp(-0.18, 0.45, rng()) * rAvg;
    const mid = v3((p0.x + p1.x) * 0.5 + n.x * curl, (p0.y + p1.y) * 0.5 + n.y * curl, p0.z + dirZ * len);
    const mat: MaterialKey = i % 4 === 0 ? 'air_insulation' : i % 3 === 0 ? pal.scorch : pal.skinA;
    b.addFlatTri(mat, v3(p0.x, p0.y, p0.z), v3(p1.x, p1.y, p1.z), mid);
    b.addFlatTri(pal.interior, v3(p1.x, p1.y, p1.z), v3(p0.x, p0.y, p0.z), mid.clone().addScaledVector(n, -0.04));
  }

  // 8 drooping wiring harnesses & hydraulic hoses
  for (let i = 0; i < 8; i++) {
    const side: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const v = lerp(0.45, 0.92, rng());
    const p0 = ev.evalPt(uEdge, v, side);
    const p1 = v3(p0.x * lerp(0.5, 0.95, rng()), st.cy - st.ryBot * lerp(0.1, 0.75, rng()), p0.z + dirZ * lerp(0.15, 1.1, rng()));
    addDanglingCable(b, v3(p0.x * 0.92, p0.y, p0.z), p1, lerp(0.35, 0.95, rng()), lerp(0.018, 0.032, rng()), i % 3 === 0 ? 'air_alu_dull' : 'steel_cable');
  }
}

/* ============================================================================
 * 2. SCULPTED RECESSED MULTI-PANE COCKPIT GREENHOUSE + FULL FLIGHT DECK INTERIOR
 * ============================================================================ */

export interface CockpitPaneSpec {
  /** 4 corners (u, v) on starboard/port (side applied automatically): bottom-inner, bottom-outer, top-outer, top-inner. */
  bl: [number, number];
  br: [number, number];
  tr: [number, number];
  tl: [number, number];
  /** Optional broken/missing pane (shows dark cockpit directly inside!). */
  brokenPort?: boolean;
  brokenStbd?: boolean;
  /** Add articulated windshield wiper parked along lower sill. */
  wiper?: boolean;
}

/**
 * Builds a precision 3D deeply-recessed faceted cockpit windshield right over `cockpitHole`!
 * Features thick beveled aluminum pillars (zero floating boxes!), polished inner chrome trim,
 * 0.24 m deep dark window-well jambs, flat glossy slanted glazing (with optional shattered panes),
 * articulated black wipers, plus a complete flight-deck interior (glareshield, dash, pedestal,
 * twin contoured pilot seats, yokes, overhead panel, & rear bulkhead).
 */
/** Computes an exact 2D parametric quad-union fuselage cutout for arbitrary slanted V-chevron cockpit panes! */
export function cockpitHoleFromPanes(panes: readonly CockpitPaneSpec[]): CockpitHoleSpec {
  let u0 = 1;
  let u1 = 0;
  let v0 = 1;
  let v1 = 0;
  for (const pn of panes) {
    for (const [u, v] of [pn.bl, pn.br, pn.tr, pn.tl]) {
      if (u < u0) u0 = u;
      if (u > u1) u1 = u;
      if (v < v0) v0 = v;
      if (v > v1) v1 = v;
    }
  }
  const quads = panes.map((pn) => {
    const pts: Array<[number, number]> = [
      [pn.bl[0], pn.bl[1] > 0.94 ? 1.02 : pn.bl[1]],
      [pn.br[0], pn.br[1]],
      [pn.tr[0], pn.tr[1]],
      [pn.tl[0], pn.tl[1] > 0.94 ? 1.02 : pn.tl[1]],
    ];
    // Ensure consistent CCW winding in (u, v) plane
    let area2 = 0;
    for (let i = 0; i < 4; i++) {
      const a = pts[i], c = pts[(i + 1) % 4];
      area2 += a[0] * c[1] - c[0] * a[1];
    }
    if (area2 < 0) pts.reverse();
    return pts;
  });
  // Slight pad (+0.004 in u,v edge distance) so every fuselage cell overlapping a pane is culled; perimeter apron seals the seam!
  const contains = (u: number, v: number): boolean => {
    for (const q of quads) {
      let inside = true;
      for (let i = 0; i < 4; i++) {
        const a = q[i], c = q[(i + 1) % 4];
        const eu = c[0] - a[0], ev = c[1] - a[1];
        const len = Math.hypot(eu, ev) || 1;
        const cross = ((u - a[0]) * ev - (v - a[1]) * eu) / len;
        if (cross > 0.004) {
          inside = false;
          break;
        }
      }
      if (inside) return true;
    }
    return false;
  };
  return { u0, u1, v0, v1: v1 > 0.94 ? 1.02 : v1, contains };
}

/** Generates a smooth C1-continuous rounded-corner 3D polygon from 4 quad corners using quadratic fillet arcs. */
function roundQuadCorners3D(
  pts: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
  cornerFrac = 0.22,
  arcSegs = 4
): THREE.Vector3[][] {
  const corners: THREE.Vector3[][] = [];
  for (let k = 0; k < 4; k++) {
    const prev = pts[(k + 3) % 4];
    const cur = pts[k];
    const next = pts[(k + 1) % 4];
    const dPrev = new THREE.Vector3().subVectors(prev, cur);
    const dNext = new THREE.Vector3().subVectors(next, cur);
    const lPrev = dPrev.length();
    const lNext = dNext.length();
    const rad = cornerFrac * Math.min(lPrev, lNext);
    const pIn = cur.clone().addScaledVector(dPrev, rad / Math.max(1e-5, lPrev));
    const pOut = cur.clone().addScaledVector(dNext, rad / Math.max(1e-5, lNext));
    const arc: THREE.Vector3[] = [];
    for (let s = 0; s <= arcSegs; s++) {
      const t = s / arcSegs;
      const it = 1 - t;
      arc.push(
        v3(
          it * it * pIn.x + 2 * it * t * cur.x + t * t * pOut.x,
          it * it * pIn.y + 2 * it * t * cur.y + t * t * pOut.y,
          it * it * pIn.z + 2 * it * t * cur.z + t * t * pOut.z
        )
      );
    }
    corners.push(arc);
  }
  return corners;
}

export function addSculptedCockpit(
  b: MeshBatcher,
  ev: FuselageEvaluator,
  panes: readonly CockpitPaneSpec[],
  pal: AircraftPalette,
  opts: {
    depth?: number;
    collarWidth?: number;
    frameMat?: MaterialKey;
    glassMat?: MaterialKey;
    interiorU?: number;
    floorY?: number;
    eyebrows?: boolean;
    /** Fractional corner fillet radius for each pane's inner glass aperture (default 0.18). */
    cornerFrac?: number;
    /** Optional forward u clamp (e.g. radomeSeamU) so frames never protrude past an open/painted radome seam. */
    maxU?: number;
  } = {}
): void {
  const {
    depth = 0.20,
    collarWidth = 0.078,
    frameMat = pal.dull,
    glassMat = pal.glass,
    eyebrows = false,
    cornerFrac = 0.18,
    maxU = 0.994,
  } = opts;

  const toV3 = (u: number, v: number, side: 1 | -1, push: number): THREE.Vector3 => {
    const cu = clamp(u, 0.01, maxU);
    const cv = clamp(v, 0.02, 0.999);
    const p = ev.evalPt(cu, cv, side);
    const n = ev.evalNormal(cu, cv, side);
    return v3(p.x + n.x * push, p.y + n.y * push, p.z + n.z * push);
  };
  const toV3N = (u: number, v: number, side: 1 | -1, push: number): { p: THREE.Vector3; n: THREE.Vector3 } => {
    const cu = clamp(u, 0.01, maxU);
    const cv = clamp(v, 0.02, 0.999);
    const p = ev.evalPt(cu, cv, side);
    const n = ev.evalNormal(cu, cv, side).clone();
    if (cv >= 0.996) {
      n.x = 0;
      if (n.lengthSq() > 1e-8) n.normalize();
    }
    return { p: v3(p.x + n.x * push, p.y + n.y * push, p.z + n.z * push), n };
  };

  const addTriOut = (mat: MaterialKey, a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, refN: THREE.Vector3) => {
    const triN = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, a));
    if (triN.dot(refN) >= 0) b.addFlatTri(mat, a, c, d);
    else b.addFlatTri(mat, a, d, c);
  };
  const addQuadOut = (mat: MaterialKey, a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3, refN: THREE.Vector3) => {
    const triN = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, a));
    if (triN.dot(refN) >= 0) b.addFlatQuad(mat, a, c, d, e);
    else b.addFlatQuad(mat, a, e, d, c);
  };
  const addSmoothTriOut = (
    mat: MaterialKey,
    a: { p: THREE.Vector3; n: THREE.Vector3 },
    c: { p: THREE.Vector3; n: THREE.Vector3 },
    d: { p: THREE.Vector3; n: THREE.Vector3 },
    refN: THREE.Vector3
  ) => {
    const triN = new THREE.Vector3().subVectors(c.p, a.p).cross(new THREE.Vector3().subVectors(d.p, a.p));
    if (triN.dot(refN) >= 0) b.addSmoothTri(mat, a.p, c.p, d.p, a.n, c.n, d.n);
    else b.addSmoothTri(mat, a.p, d.p, c.p, a.n, d.n, c.n);
  };
  const addSmoothQuadOut = (
    mat: MaterialKey,
    a: { p: THREE.Vector3; n: THREE.Vector3 },
    c: { p: THREE.Vector3; n: THREE.Vector3 },
    d: { p: THREE.Vector3; n: THREE.Vector3 },
    e: { p: THREE.Vector3; n: THREE.Vector3 },
    refN: THREE.Vector3
  ) => {
    const triN = new THREE.Vector3().subVectors(c.p, a.p).cross(new THREE.Vector3().subVectors(d.p, a.p));
    if (triN.dot(refN) >= 0) b.addSmoothQuad(mat, a.p, c.p, d.p, e.p, a.n, c.n, d.n, e.n);
    else b.addSmoothQuad(mat, a.p, e.p, d.p, c.p, a.n, e.n, d.n, c.n);
  };

  /** Offset a convex/simple 2D UV quad inward (positive distM) in approximate world meters. */
  const insetQuadUV = (
    quad: readonly [number, number][],
    duPerM: number,
    dvPerM: number,
    distsM: readonly [number, number, number, number]
  ): Array<[number, number]> => {
    const cu = (quad[0][0] + quad[1][0] + quad[2][0] + quad[3][0]) * 0.25;
    const cv = (quad[0][1] + quad[1][1] + quad[2][1] + quad[3][1]) * 0.25;
    // Build offset edge lines in metric space (x = (u-cu)/duPerM, y = (v-cv)/dvPerM)
    const ptsM = quad.map(([u, v]) => [(u - cu) / duPerM, (v - cv) / dvPerM] as [number, number]);
    const lines: Array<{ px: number; py: number; dx: number; dy: number }> = [];
    for (let k = 0; k < 4; k++) {
      const a = ptsM[k];
      const c = ptsM[(k + 1) % 4];
      const ex = c[0] - a[0];
      const ey = c[1] - a[1];
      const len = Math.hypot(ex, ey) || 1;
      let nx = -ey / len;
      let ny = ex / len;
      const mx = (a[0] + c[0]) * 0.5;
      const my = (a[1] + c[1]) * 0.5;
      if (nx * -mx + ny * -my < 0) {
        nx = -nx;
        ny = -ny;
      }
      lines.push({ px: a[0] + nx * distsM[k], py: a[1] + ny * distsM[k], dx: ex / len, dy: ey / len });
    }
    const out: Array<[number, number]> = [];
    for (let k = 0; k < 4; k++) {
      const l1 = lines[(k + 3) % 4];
      const l2 = lines[k];
      const det = l1.dx * l2.dy - l1.dy * l2.dx;
      let ix = ptsM[k][0] * 0.85;
      let iy = ptsM[k][1] * 0.85;
      if (Math.abs(det) > 1e-4) {
        const t = ((l2.px - l1.px) * l2.dy - (l2.py - l1.py) * l2.dx) / det;
        ix = l1.px + l1.dx * t;
        iy = l1.py + l1.dy * t;
      }
      out.push([clamp(cu + ix * duPerM, 0.01, maxU), clamp(cv + iy * dvPerM, 0.02, 0.996)]);
    }
    return out;
  };

  /** Generate a smooth C1 rounded-corner subdivided UV loop from a 4-point UV quad. */
  const roundedQuadLoopUV = (
    q: readonly [number, number][],
    duPerM: number,
    dvPerM: number,
    cFrac: number,
    arcSegs = 5,
    edgeSubs = 4
  ): Array<[number, number]> => {
    const cu = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) * 0.25;
    const cv = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) * 0.25;
    const pm = q.map(([u, v]) => [(u - cu) / duPerM, (v - cv) / dvPerM] as [number, number]);
    const corners: Array<Array<[number, number]>> = [];
    for (let k = 0; k < 4; k++) {
      const prev = pm[(k + 3) % 4];
      const cur = pm[k];
      const next = pm[(k + 1) % 4];
      const dpx = prev[0] - cur[0], dpy = prev[1] - cur[1];
      const dnx = next[0] - cur[0], dny = next[1] - cur[1];
      const lp = Math.hypot(dpx, dpy) || 1;
      const ln = Math.hypot(dnx, dny) || 1;
      const rad = clamp(cFrac * Math.min(lp, ln), 0.015, Math.min(lp, ln) * 0.36);
      const ax = cur[0] + (dpx * rad) / lp, ay = cur[1] + (dpy * rad) / lp;
      const bx = cur[0] + (dnx * rad) / ln, by = cur[1] + (dny * rad) / ln;
      const arc: Array<[number, number]> = [];
      for (let s = 0; s <= arcSegs; s++) {
        const t = s / arcSegs;
        const it = 1 - t;
        arc.push([it * it * ax + 2 * it * t * cur[0] + t * t * bx, it * it * ay + 2 * it * t * cur[1] + t * t * by]);
      }
      corners.push(arc);
    }
    const loop: Array<[number, number]> = [];
    for (let k = 0; k < 4; k++) {
      const arc = corners[k];
      const nextArc = corners[(k + 1) % 4];
      for (let s = 0; s <= arcSegs; s++) {
        loop.push([cu + arc[s][0] * duPerM, cv + arc[s][1] * dvPerM]);
      }
      const pA = arc[arcSegs];
      const pB = nextArc[0];
      for (let e = 1; e < edgeSubs; e++) {
        const t = e / edgeSubs;
        loop.push([cu + lerp(pA[0], pB[0], t) * duPerM, cv + lerp(pA[1], pB[1], t) * dvPerM]);
      }
    }
    return loop;
  };

  const mapRingN = (lp: readonly [number, number][], side: 1 | -1, push: number) => lp.map(([u, v]) => toV3N(u, v, side, push));

  const ringBand = (
    mat: MaterialKey,
    a: readonly { p: THREE.Vector3; n: THREE.Vector3 }[],
    c: readonly { p: THREE.Vector3; n: THREE.Vector3 }[],
    smooth = true
  ) => {
    const n = a.length;
    for (let i = 0; i < n; i++) {
      const inx = (i + 1) % n;
      const ref = a[i].n.clone().add(c[i].n).normalize();
      if (smooth) addSmoothQuadOut(mat, a[i], a[inx], c[inx], c[i], ref);
      else addQuadOut(mat, a[i].p, a[inx].p, c[inx].p, c[i].p, ref);
    }
  };

  // Subtle recessed bezel height proportional to aircraft scale, strictly hugging the unbroken curved fuselage
  const lipH = clamp(depth * 0.14, 0.024, 0.032);
  const glassPush = 0.015;
  const skirtPush = 0.008;
  const pillarHalf = clamp(collarWidth * 0.56, 0.032, 0.052);
  const retainerMat: MaterialKey = frameMat === pal.skinA ? pal.dull : frameMat;

  for (const side of [-1, 1] as const) {
    for (let pi = 0; pi < panes.length; pi++) {
      const pn = panes[pi];
      const baseQ: Array<[number, number]> = [
        [clamp(pn.bl[0], 0.01, maxU - 0.004), clamp(pn.bl[1], 0.02, 0.992)],
        [clamp(pn.br[0], 0.01, maxU - 0.004), clamp(pn.br[1], 0.02, 0.992)],
        [clamp(pn.tr[0], 0.01, maxU - 0.004), clamp(pn.tr[1], 0.02, 0.992)],
        [clamp(pn.tl[0], 0.01, maxU - 0.004), clamp(pn.tl[1], 0.02, 0.992)],
      ];
      const cu = (baseQ[0][0] + baseQ[1][0] + baseQ[2][0] + baseQ[3][0]) * 0.25;
      const cv = (baseQ[0][1] + baseQ[1][1] + baseQ[2][1] + baseQ[3][1]) * 0.25;
      const p0 = ev.evalPt(cu, cv, side);
      const pU = ev.evalPt(clamp(cu + 0.005, 0.01, 0.995), cv, side);
      const pV = ev.evalPt(cu, clamp(cv + 0.012, 0.02, 0.998), side);
      const mPerU = Math.max(2.0, Math.hypot(pU.x - p0.x, pU.y - p0.y, pU.z - p0.z) / 0.005);
      const mPerV = Math.max(0.8, Math.hypot(pV.x - p0.x, pV.y - p0.y, pV.z - p0.z) / 0.012);
      const duPerM = 1 / mPerU;
      const dvPerM = 1 / mPerV;

      // Edge indices: 0=bottom(bl->br), 1=right(br->tr), 2=top(tr->tl), 3=left(tl->bl)
      const isCenterLeft = pi === 0;
      const padOuter: [number, number, number, number] = [
        pillarHalf * 0.45,
        pi < panes.length - 1 ? pillarHalf * 0.55 : pillarHalf * 0.40,
        pillarHalf * 0.45,
        isCenterLeft ? pillarHalf * 0.72 : pillarHalf * 0.55,
      ];
      const qSkirt = insetQuadUV(baseQ, duPerM, dvPerM, padOuter);
      const qBezel = insetQuadUV(baseQ, duPerM, dvPerM, [
        padOuter[0] + 0.020,
        padOuter[1] + 0.020,
        padOuter[2] + 0.020,
        padOuter[3] + 0.020,
      ]);
      const qSeal = insetQuadUV(baseQ, duPerM, dvPerM, [
        padOuter[0] + 0.044,
        padOuter[1] + 0.042,
        padOuter[2] + 0.044,
        padOuter[3] + 0.044,
      ]);
      const qGlass = insetQuadUV(baseQ, duPerM, dvPerM, [
        padOuter[0] + 0.068,
        padOuter[1] + 0.064,
        padOuter[2] + 0.068,
        padOuter[3] + 0.066,
      ]);

      const lpSkirt = roundedQuadLoopUV(qSkirt, duPerM, dvPerM, cornerFrac * 1.18, 5, 4);
      const lpBezel = roundedQuadLoopUV(qBezel, duPerM, dvPerM, cornerFrac * 1.10, 5, 4);
      const lpSeal = roundedQuadLoopUV(qSeal, duPerM, dvPerM, cornerFrac * 1.00, 5, 4);
      const lpGlass = roundedQuadLoopUV(qGlass, duPerM, dvPerM, cornerFrac * 0.90, 5, 4);

      const rSkirt = mapRingN(lpSkirt, side, skirtPush);
      const rBezel = mapRingN(lpBezel, side, lipH);
      const rSealTop = mapRingN(lpSeal, side, lipH + 0.004);
      const rGlassRim = mapRingN(lpGlass, side, glassPush);

      // 1. Sleek flush dark rubber outer weather-seal chamfer -> machined anodized retainer frame -> recessed beveled jamb!
      ringBand('air_rubber_seal', rSkirt, rBezel, true);
      ringBand(retainerMat, rBezel, rSealTop, true);
      const nPts = lpGlass.length;
      const gCu = lpGlass.reduce((s, q) => s + q[0], 0) / nPts;
      const gCv = lpGlass.reduce((s, q) => s + q[1], 0) / nPts;
      const paneAvgN = new THREE.Vector3();
      for (const [gu, gv] of qGlass) paneAvgN.add(ev.evalNormal(gu, gv, side));
      paneAvgN.normalize();

      for (let i = 0; i < nPts; i++) {
        const inx = (i + 1) % nPts;
        const isTop = lpGlass[i][1] > gCv;
        const isBot = lpGlass[i][1] < gCv - 0.025;
        const jambMat: MaterialKey = isTop ? 'interior_void' : isBot ? 'air_cockpit_dash' : 'air_rubber_seal';
        const ref = rSealTop[i].n.clone().add(rGlassRim[i].n).normalize();
        addQuadOut(jambMat, rSealTop[i].p, rSealTop[inx].p, rGlassRim[inx].p, rGlassRim[i].p, ref);
      }

      // 2. Multi-ring surface-conforming laminated glass (zero fuselage chord poke-through, distinct flat-pane sheen!)
      const isBroken = side > 0 ? pn.brokenPort : pn.brokenStbd;
      const baseGlassMat: MaterialKey = isBroken ? 'interior_void' : glassMat;
      const makeGlassNode = (u: number, v: number, pushOff = 0): { p: THREE.Vector3; n: THREE.Vector3 } => {
        const nd = toV3N(u, v, side, glassPush + pushOff);
        // Blend 78% toward pane's flat normal so each pane reflects its own distinct crisp optical plane
        nd.n.lerp(paneAvgN, 0.78).normalize();
        return nd;
      };
      const ringFactors = [1.0, 0.68, 0.34];
      const gRings = ringFactors.map((f) =>
        lpGlass.map(([u, v]) => makeGlassNode(lerp(gCu, u, f), lerp(gCv, v, f), 0))
      );
      const gCenter = makeGlassNode(gCu, gCv, 0);
      for (let r = 0; r < gRings.length - 1; r++) {
        const outerR = gRings[r];
        const innerR = gRings[r + 1];
        for (let i = 0; i < nPts; i++) {
          const inx = (i + 1) % nPts;
          addSmoothQuadOut(baseGlassMat, outerR[i], outerR[inx], innerR[inx], innerR[i], paneAvgN);
        }
      }
      const innermost = gRings[gRings.length - 1];
      for (let i = 0; i < nPts; i++) {
        const inx = (i + 1) % nPts;
        addSmoothTriOut(baseGlassMat, gCenter, innermost[i], innermost[inx], paneAvgN);
      }
      // Subtle dark perimeter-hugging remaining glass tooth if shattered (no giant pale diagonal triangle!)
      if (isBroken) {
        for (const startIdx of [2, Math.floor(nPts * 0.52)]) {
          const iA = startIdx % nPts;
          const iB = (startIdx + 5) % nPts;
          const pA = gRings[0][iA].p.clone().addScaledVector(paneAvgN, 0.002);
          const pB = gRings[0][iB].p.clone().addScaledVector(paneAvgN, 0.002);
          const tip = gRings[1][(startIdx + 2) % nPts].p.clone().addScaledVector(paneAvgN, 0.002);
          addTriOut(glassMat, pA, pB, tip, paneAvgN);
        }
      }

      // 3. Crisp articulated parked pantograph windshield wiper resting along lower glass sill
      if (pn.wiper) {
        const wU0 = lerp(qGlass[0][0], qGlass[1][0], 0.14);
        const wV0 = lerp(qGlass[0][1], qGlass[1][1], 0.14);
        const wU1 = lerp(qGlass[0][0], qGlass[1][0], 0.56);
        const wV1 = lerp(qGlass[0][1], qGlass[1][1], 0.56);
        const wU2 = lerp(qGlass[0][0], qGlass[1][0], 0.86);
        const wV2 = lerp(qGlass[0][1], qGlass[1][1], 0.86);
        const upU = qGlass[3][0] - qGlass[0][0];
        const upV = qGlass[3][1] - qGlass[0][1];
        const pivot = toV3(wU0 - upU * 0.10, wV0 - upV * 0.10, side, lipH + 0.004);
        const elbow = toV3(wU1 + upU * 0.09, wV1 + upV * 0.09, side, glassPush + 0.014);
        const blade = toV3(wU2 + upU * 0.15, wV2 + upV * 0.15, side, glassPush + 0.013);
        const bossN = ev.evalNormal(wU0, wV0, side);
        b.addCylinder('air_gunmetal', 0.022, 0.026, 0.032, 8, pivot.x, pivot.y, pivot.z);
        b.addTube('air_gunmetal', [pivot, elbow, blade], 0.012, 6, true, true);
        const arm2a = pivot.clone().addScaledVector(bossN, 0.006);
        const arm2b = elbow.clone().addScaledVector(bossN, 0.007);
        b.addTube('air_alu_dark', [arm2a, arm2b], 0.008, 5, true, true);
      }

      // 4. Optional sleek 737/ATR surface-conforming pill eyebrow window above pane 1
      if (eyebrows && pi === 1) {
        const pTL = ev.evalPt(pn.tl[0], pn.tl[1], side);
        const pTR = ev.evalPt(pn.tr[0], pn.tr[1], side);
        const spanM = Math.hypot(pTL.x - pTR.x, pTL.y - pTR.y, pTL.z - pTR.z);
        const halfW = clamp(spanM * 0.34, 0.14, 0.27);
        const halfH = halfW * 0.38;
        const ebU = (pn.tl[0] + pn.tr[0]) * 0.5 - 0.007;
        const ebV = clamp((pn.tl[1] + pn.tr[1]) * 0.5 + 0.048, 0.05, 0.942);
        const hp = makeSurfacePatchHelper(b, ev, ebU, ebV, side);
        const eBase = ev.evalPt(ebU, ebV, side);
        const eU = ev.evalPt(clamp(ebU + 0.004, 0, 1), ebV, side);
        const eV = ev.evalPt(ebU, clamp(ebV + 0.012, 0, 1), side);
        const tU = new THREE.Vector3(eU.x - eBase.x, eU.y - eBase.y, eU.z - eBase.z).normalize();
        const tV = new THREE.Vector3(eV.x - eBase.x, eV.y - eBase.y, eV.z - eBase.z).normalize();
        const edgeD = new THREE.Vector3(pTL.x - pTR.x, pTL.y - pTR.y, pTL.z - pTR.z).normalize();
        const tilt = Math.atan2(edgeD.dot(tV), edgeD.dot(tU));
        const ct = Math.cos(tilt), stT = Math.sin(tilt);
        const rotLoop = (lp: Array<[number, number]>): Array<[number, number]> => lp.map(([lx, ly]) => [lx * ct - ly * stT, lx * stT + ly * ct]);
        const outer2 = rotLoop(roundedRectLoop2D(halfW, halfH, halfH * 0.80, 5, 3));
        const bezel2 = rotLoop(roundedRectLoop2D(halfW * 0.92, halfH * 0.86, halfH * 0.70, 5, 3));
        const seal2 = rotLoop(roundedRectLoop2D(halfW * 0.85, halfH * 0.78, halfH * 0.62, 5, 3));
        const glass2 = rotLoop(roundedRectLoop2D(halfW * 0.78, halfH * 0.68, halfH * 0.54, 5, 3));
        const outerN = hp.mapLoopN(outer2, 1, 1, 0.009);
        const bezelN = hp.mapLoopN(bezel2, 1, 1, 0.022);
        const sealN = hp.mapLoopN(seal2, 1, 1, 0.025);
        const glassN = hp.mapLoopN(glass2, 1, 1, 0.015);
        const midN = hp.ptN(0, 0, 0.016);
        hp.ringBandSmooth('air_rubber_seal', outerN, bezelN);
        hp.ringBandSmooth(retainerMat, bezelN, sealN);
        hp.ringBandSmooth('air_rubber_seal', sealN, glassN);
        hp.fillFanSmooth(glassMat, midN, glassN);
      }
    }
  }
}

/* ============================================================================
 * 3. WINGS, TAILFINS (FIXED WINDING!), KARMAN FAIRINGS & CONTROL SURFACES
 * ============================================================================ */

function nacaHalfThick(t: number, thicknessFrac: number): number {
  const tc = clamp(t, 0, 1);
  return 5 * thicknessFrac * (0.2969 * Math.sqrt(Math.max(0, tc)) - 0.126 * tc - 0.3516 * tc * tc + 0.2843 * tc * tc * tc - 0.1015 * tc * tc * tc * tc);
}

function nacaAirfoilRing(chord: number, thicknessFrac: number, camber: number, segs = 22): Array<[number, number]> {
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < segs; i++) {
    const beta = (i / segs) * Math.PI * 2;
    const t = 0.5 * (1 + Math.cos(beta));
    const yt = nacaHalfThick(t, thicknessFrac);
    const yc = camber * 4 * t * (1 - t);
    const upper = Math.sin(beta) >= 0;
    const y = (yc + (upper ? yt : -yt)) * chord;
    const z = (0.25 - t) * chord;
    ring.push([z, y]);
  }
  return ring;
}

/** Smooth closed NACA profile truncated at chord fraction tMax (rounded hinge-cove aft closure). */
function nacaTruncatedRing(chord: number, thicknessFrac: number, camber: number, tMax: number, segs = 22): Array<[number, number]> {
  const ring: Array<[number, number]> = [];
  const tm = clamp(tMax, 0.35, 1.0);
  for (let i = 0; i < segs; i++) {
    const beta = (i / segs) * Math.PI * 2;
    const t = tm * 0.5 * (1 + Math.cos(beta));
    const edgeRound = Math.sin(beta) === 0 ? 0 : Math.sqrt(clamp(1 - Math.pow(Math.max(0, (t - (tm - 0.018)) / 0.018), 2), 0.15, 1));
    const yt = nacaHalfThick(t, thicknessFrac) * edgeRound;
    const yc = camber * 4 * t * (1 - t);
    const upper = Math.sin(beta) >= 0;
    ring.push([(0.25 - t) * chord, (yc + (upper ? yt : -yt)) * chord]);
  }
  return ring;
}

export type WingControlStyle = 'airliner' | 'cargo' | 'fighter' | 'ww2' | 'ww1' | 'elevator' | 'none';

export interface WingSpec {
  side: 1 | -1;
  root: THREE.Vector3;
  span: number;
  rootChord: number;
  tipChord: number;
  sweepZ: number;
  dihedralY: number;
  thickness?: number;
  camber?: number;
  skinMat: MaterialKey;
  ribMat: MaterialKey;
  /** Optional contrasting leading-edge polished aluminum slat or black rubber de-icer boot. */
  leadingEdgeMat?: MaterialKey | null;
  /** Fraction 0..1 where wing snaps off exposing heavy internal spars, ribs & curled skin. */
  snapFrac?: number;
  droopY?: number;
  wingletH?: number;
  /** Smooth rounded aerodynamic Hoerner/elliptical wingtip when intact (default true). */
  roundedTip?: boolean;
  /** Number of teardrop underwing flap-track canoe fairings (0..5). */
  flapTracks?: number;
  flapDeflect?: boolean;
  /** WW1 scalloped linen fabric-over-ribs ridges across span. */
  scallopRibs?: number;
  exposedRibs?: boolean;
  /** Add subtle dark flap/aileron seam lines & nav strobe pod. */
  detailLines?: boolean;
  /** Optional airfoil segment count (default 20). */
  airfoilSegs?: number;
  /** Articulated control-surface architecture (flaps, spoilers, ailerons, elevators). Auto-inferred if omitted. */
  controlStyle?: WingControlStyle;
  /** Optional span fraction intervals [f0, f1] kept clear of flaps/spoilers (e.g. engine nacelles). */
  flapSplits?: readonly number[];
}

export function addAirfoilWing(b: MeshBatcher, w: WingSpec): void {
  const {
    side,
    root,
    span,
    rootChord,
    tipChord,
    sweepZ,
    dihedralY,
    thickness = 0.13,
    camber = 0.025,
    skinMat,
    ribMat,
    leadingEdgeMat = null,
    snapFrac = 1.0,
    droopY = 0,
    wingletH = 0,
    roundedTip = true,
    flapTracks = 0,
    flapDeflect = false,
    scallopRibs = 0,
    exposedRibs = false,
    detailLines = true,
    airfoilSegs = 22,
    controlStyle,
    flapSplits = [],
  } = w;

  const endF = clamp(snapFrac, 0.14, 1.0);
  const stations = Math.max(8, Math.round((scallopRibs > 0 ? scallopRibs * 2 : 14) * endF));
  const rings: Vec3[][] = [];
  const evalAt = (f: number) => ({
    x: root.x + side * span * f,
    y: root.y + dihedralY * f + droopY * f * f,
    z: root.z + sweepZ * f,
    c: lerp(rootChord, tipChord, f),
    th: thickness * lerp(1.0, 0.68, f),
  });

  for (let i = 0; i <= stations; i++) {
    const f = (i / stations) * endF;
    const st = evalAt(f);
    // Optional WW1 subtle fabric-over-rib scallop ridges!
    const ribBoost = scallopRibs > 0 ? 1 + 0.065 * Math.pow(Math.abs(Math.sin(f * scallopRibs * Math.PI)), 0.45) : 1;
    const prof = nacaAirfoilRing(st.c, st.th * ribBoost, camber, airfoilSegs);
    const pts: Vec3[] = [];
    for (let k = 0; k < prof.length; k++) {
      const idx = side > 0 ? k : prof.length - 1 - k;
      const [pz, py] = prof[idx];
      pts.push({ x: st.x, y: st.y + py, z: st.z + pz });
    }
    rings.push(pts);
  }
  b.addLoftRings(skinMat, rings, true, true, true, endF >= 0.99 && !roundedTip && wingletH <= 0.05, ribMat, skinMat);

  // Smooth-shaded contrasting leading-edge polished aluminum slat or black rubber de-icer boot!
  if (leadingEdgeMat && endF > 0.25) {
    const leGrid: Vec3[][] = [];
    const leU = 12;
    const leV = 10;
    for (let i = 0; i <= leU; i++) {
      const f = lerp(0.04, Math.min(endF - 0.015, 0.97), i / leU);
      const st = evalAt(f);
      const row: Vec3[] = [];
      for (let j = 0; j <= leV; j++) {
        const ang = lerp(-Math.PI * 0.44, Math.PI * 0.44, j / leV);
        const t = 0.08 * (1 - Math.cos(ang)); // 0 at LE -> 0.08 aft
        const yt = nacaHalfThick(t, st.th) * st.c + Math.max(0.008, st.c * 0.0028);
        const yc = camber * 4 * t * (1 - t) * st.c;
        const y = st.y + yc + Math.sin(ang) * yt * 1.12;
        const z = st.z + (0.25 - t) * st.c + Math.max(0.012, st.c * 0.0038);
        row.push({ x: st.x, y, z });
      }
      leGrid.push(row);
    }
    // Smooth central-difference vertex normals so the curved slat/boot has zero flat-facet bands!
    const leNorm: Vec3[][] = [];
    for (let i = 0; i <= leU; i++) {
      const nRow: Vec3[] = [];
      const i0 = Math.max(0, i - 1), i1 = Math.min(leU, i + 1);
      for (let j = 0; j <= leV; j++) {
        const j0 = Math.max(0, j - 1), j1 = Math.min(leV, j + 1);
        const pU0 = leGrid[i0][j], pU1 = leGrid[i1][j];
        const pV0 = leGrid[i][j0], pV1 = leGrid[i][j1];
        const duX = pU1.x - pU0.x, duY = pU1.y - pU0.y, duZ = pU1.z - pU0.z;
        const dvX = pV1.x - pV0.x, dvY = pV1.y - pV0.y, dvZ = pV1.z - pV0.z;
        let nx = duY * dvZ - duZ * dvY;
        let ny = duZ * dvX - duX * dvZ;
        let nz = duX * dvY - duY * dvX;
        if (side < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
        nRow.push({ x: nx * inv, y: ny * inv, z: nz * inv });
      }
      leNorm.push(nRow);
    }
    for (let i = 0; i < leU; i++) {
      for (let j = 0; j < leV; j++) {
        const a = leGrid[i][j], c = leGrid[i + 1][j], d = leGrid[i + 1][j + 1], e = leGrid[i][j + 1];
        const na = leNorm[i][j], nc = leNorm[i + 1][j], nd = leNorm[i + 1][j + 1], ne = leNorm[i][j + 1];
        if (side > 0) b.addSmoothQuad(leadingEdgeMat, a, c, d, e, na, nc, nd, ne);
        else b.addSmoothQuad(leadingEdgeMat, a, e, d, c, na, ne, nd, nc);
      }
    }
  }

  // Smooth rounded Hoerner/elliptical wingtip cap (no chopped-off flat plank!)
  if (endF >= 0.99 && roundedTip && wingletH <= 0.05) {
    const tip = evalAt(1.0);
    const tipLen = Math.min(tip.c * 0.34, span * 0.06);
    const tipRings: Vec3[][] = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const scale = Math.max(0.05, Math.sqrt(Math.max(0, 1 - t * t)));
      const prof = nacaAirfoilRing(tip.c * lerp(1, 0.38, t * t), tip.th * 0.9 * scale, camber * scale, airfoilSegs);
      const pts: Vec3[] = [];
      for (let k = 0; k < prof.length; k++) {
        const idx = side > 0 ? k : prof.length - 1 - k;
        const [pz, py] = prof[idx];
        pts.push({ x: tip.x + side * tipLen * t, y: tip.y + py, z: tip.z + pz - tip.c * 0.14 * t * t });
      }
      tipRings.push(pts);
    }
    b.addLoftRings(skinMat, tipRings, true, true, false, true, skinMat, skinMat);
    // Tiny glossy wingtip navigation light lens
    if (detailLines) {
      b.addSphere(side > 0 ? 'air_beacon_red' : 'air_light_lens', Math.max(0.025, tip.c * tip.th * 0.28), 6, 5, tip.x + side * tipLen * 0.92, tip.y, tip.z + tip.c * 0.06);
    }
  } else if (endF >= 0.99 && wingletH > 0.05) {
    // Sleek blended upturned sharklet/winglet (fixed outward winding for both port & starboard!)
    const tip = evalAt(1.0);
    const wlRings: Vec3[][] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const ang = t * Math.PI * 0.44;
      const c = lerp(tip.c * 0.96, tip.c * 0.30, t);
      const wx = tip.x + side * wingletH * (0.28 * Math.sin(ang) + 0.14 * t);
      const wy = tip.y + wingletH * (1 - Math.cos(ang)) * 1.15;
      const wz = tip.z - tip.c * 0.56 * t;
      const prof = nacaAirfoilRing(c, 0.085 * lerp(1, 0.65, t), 0.0, 14);
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      const pts: Vec3[] = [];
      for (let k = 0; k < prof.length; k++) {
        const idx = side > 0 ? k : prof.length - 1 - k;
        const [pz, py] = prof[idx];
        pts.push({ x: wx - side * py * sn, y: wy + py * cs, z: wz + pz });
      }
      wlRings.push(pts);
    }
    b.addLoftRings(skinMat, wlRings, true, true, false, true, skinMat, skinMat);
  }

  // Heavy realistic snapped wing-box wreckage (I-beam spars, dense ribs, curled skin tongues!)
  if (endF < 0.98) {
    const sparEnd = Math.min(1.0, endF + (exposedRibs ? 0.13 : 0.10));
    for (const sparChordFrac of [0.08, -0.18, -0.42]) {
      const p0 = evalAt(Math.max(0.05, endF - 0.05));
      const p1 = evalAt(sparEnd + (sparChordFrac < -0.3 ? -0.03 : 0));
      b.addTube(
        ribMat,
        [
          v3(p0.x, p0.y, p0.z + p0.c * sparChordFrac),
          v3(p1.x, p1.y - 0.12 * (1 - Math.abs(sparChordFrac)), p1.z + p1.c * sparChordFrac + 0.04),
        ],
        Math.max(0.024, p0.c * p0.th * (sparChordFrac === 0.08 ? 0.24 : 0.17)),
        5,
        true,
        true
      );
    }
    const nRibs = exposedRibs ? 5 : 4;
    for (let r = 0; r < nRibs; r++) {
      const f = lerp(endF - 0.008, sparEnd - 0.015, r / Math.max(1, nRibs - 1));
      const st = evalAt(f);
      const prof = nacaAirfoilRing(st.c * 0.96, st.th * 0.88, camber, 12);
      const drop = (f - endF) * 0.85;
      const loop = prof.map(([pz, py]) => v3(st.x, st.y + py - drop, st.z + pz));
      loop.push(loop[0].clone());
      b.addTube(ribMat, loop, Math.max(0.022, st.c * 0.014), 4, false, false);
    }
    // Curled torn aluminum upper/lower skin tongues scaled proportionally to airfoil chord!
    const cut = evalAt(endF);
    const curlH = Math.min(0.22, cut.c * cut.th * 0.95);
    for (let t = 0; t < 4; t++) {
      const cf = lerp(0.18, -0.58, t / 3);
      const up = t % 2 === 0 ? 1 : -1;
      const p0 = v3(cut.x, cut.y + up * cut.c * cut.th * 0.42, cut.z + cut.c * cf);
      const p1 = v3(cut.x, cut.y + up * cut.c * cut.th * 0.42, cut.z + cut.c * (cf - 0.14));
      const tipP = v3(cut.x + side * cut.c * lerp(0.12, 0.24, (t % 3) / 2), p0.y + up * curlH, p0.z - 0.04);
      b.addFlatTri(t === 1 ? 'air_alu_dull' : skinMat, p0, p1, tipP);
      b.addFlatTri('air_alu_dark', p1, p0, tipP.clone().add(v3(0, -up * 0.02, 0)));
    }
  }

  // Smooth 16-seg aerodynamic teardrop underwing flap-track canoe fairings (signature jetliner/cargo detail!)
  const fTrackPos: number[] = [];
  if (flapTracks > 0 && endF > 0.28) {
    for (let i = 0; i < flapTracks; i++) {
      const f = lerp(0.14, Math.min(endF - 0.07, 0.59), flapTracks === 1 ? 0.5 : i / (flapTracks - 1));
      if (f > endF - 0.04) continue;
      fTrackPos.push(f);
      const st = evalAt(f);
      const len = st.c * 0.44;
      const r = Math.max(0.064, st.c * 0.036);
      b.pushTransform([st.x, st.y - st.c * st.th * 0.56 - r * 0.92, st.z - st.c * 0.50], [Math.PI * 0.5, 0, 0]);
      b.addLathe(
        skinMat,
        [
          [0.008, -len * 0.56],
          [r * 0.34, -len * 0.38],
          [r * 0.72, -len * 0.16],
          [r * 0.98, len * 0.08],
          [r * 1.00, len * 0.24],
          [r * 0.82, len * 0.38],
          [r * 0.44, len * 0.48],
          [0.008, len * 0.52],
        ],
        16,
        false,
        false
      );
      b.popMatrix();
    }
  }

  // Exact evalAt(f)-locked airfoil surface helpers for flaps, spoilers, ailerons & elevators!
  const surfPt = (st: ReturnType<typeof evalAt>, tChord: number, upper: boolean, offset = 0): THREE.Vector3 => {
    const yc = camber * 4 * tChord * (1 - tChord);
    const yt = nacaHalfThick(tChord, st.th);
    return v3(st.x, st.y + (yc + (upper ? yt : -yt)) * st.c + (upper ? offset : -offset), st.z + (0.25 - tChord) * st.c);
  };

  const addSeamTube = (fA: number, fB: number, tChord: number, upper: boolean, mat: MaterialKey = 'air_alu_seam', radMul = 0.0036) => {
    if (fB - fA < 0.025) return;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 4; s++) {
      const st = evalAt(lerp(fA, fB, s / 4));
      pts.push(surfPt(st, tChord, upper, Math.max(0.004, st.c * 0.0014)));
    }
    const cMid = evalAt((fA + fB) * 0.5).c;
    b.addTube(mat, pts, Math.max(0.006, cMid * radMul), 4, false, false);
  };

  const addSpanCutSeam = (f: number, t0: number, t1: number, upper: boolean, mat: MaterialKey = 'air_alu_seam') => {
    const st = evalAt(f);
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 3; s++) {
      pts.push(surfPt(st, lerp(t0, t1, s / 3), upper, Math.max(0.004, st.c * 0.0015)));
    }
    b.addTube(mat, pts, Math.max(0.006, st.c * 0.0035), 4, false, false);
  };

  // True tapered, swept, drooped lofted airfoil control surface (ZERO crooked constant-chord boxes!)
  const addLoftedSurface = (
    f0: number,
    f1: number,
    tStart: number,
    tEnd: number,
    deflectRad: number,
    mat: MaterialKey,
    optsSurf: { shiftAftFrac?: number; dropFrac?: number; splitLower?: boolean; thickMul?: number } = {}
  ) => {
    const fa = clamp(f0, 0.02, endF - 0.02);
    const fb = clamp(f1, 0.02, endF - 0.02);
    if (fb - fa < 0.035) return;
    const { shiftAftFrac = 0, dropFrac = 0, splitLower = false, thickMul = 1.0 } = optsSurf;
    const cd = Math.cos(deflectRad);
    const sd = Math.sin(deflectRad); // positive = trailing edge DOWN (-Y) when local z is negative (-Z)
    const nSpan = 5;
    const nProf = 12;
    const sRings: Vec3[][] = [];
    for (let i = 0; i <= nSpan; i++) {
      const f = lerp(fa, fb, i / nSpan);
      const st = evalAt(f);
      const tSpan = tEnd - tStart;
      const ycH = camber * 4 * tStart * (1 - tStart);
      const ytH = nacaHalfThick(tStart, st.th);
      const hingeY = st.y + (splitLower ? (ycH - ytH * 0.78) * st.c : ycH * st.c) - dropFrac * st.c;
      const hingeZ = st.z + (0.25 - tStart) * st.c - shiftAftFrac * st.c;
      const prof: Array<[number, number]> = [];
      for (let k = 0; k < nProf; k++) {
        const beta = (k / nProf) * Math.PI * 2; // 0 = TE (+1), PI = hinge (-1)
        const u = 0.5 * (1 + Math.cos(beta)); // 1 = TE, 0 = hinge nose
        const tc = tStart + u * tSpan;
        const noseRound = Math.sqrt(clamp(u / 0.14, 0.08, 1.0));
        const upper = Math.sin(beta) >= 0;
        let ly: number;
        if (splitLower) {
          const panelH = Math.max(0.012, st.c * st.th * 0.24) * lerp(1.0, 0.35, u) * noseRound;
          ly = upper ? panelH * 0.35 : -panelH;
        } else {
          const yt = Math.max(0.004, nacaHalfThick(clamp(tc, 0, 0.995), st.th) * thickMul) * st.c * noseRound;
          const yc = (camber * 4 * tc * (1 - tc) - ycH) * st.c;
          ly = yc + (upper ? yt : -yt);
        }
        const lz = -u * tSpan * st.c; // 0 at hinge, negative toward TE
        // Rotate around local X hinge axis: TE (lz < 0) goes DOWN (-Y) for positive deflectRad!
        const ry = ly * cd + lz * sd;
        const rz = -ly * sd + lz * cd;
        prof.push([hingeZ + rz, hingeY + ry]);
      }
      const pts: Vec3[] = [];
      for (let k = 0; k < prof.length; k++) {
        const idx = side > 0 ? k : prof.length - 1 - k;
        pts.push({ x: st.x, y: prof[idx][1], z: prof[idx][0] });
      }
      sRings.push(pts);
    }
    b.addLoftRings(mat, sRings, true, true, true, true, 'air_alu_dark', 'air_alu_dark');

    // Crisp recessed dark hinge-cove trough strip + end-cut seams on upper/lower wing skin!
    if (shiftAftFrac > 0.02 || splitLower) {
      // Exposed dark inner flap cove on underside of wing trailing-edge shroud
      for (let i = 0; i < nSpan; i++) {
        const sA = evalAt(lerp(fa, fb, i / nSpan));
        const sB = evalAt(lerp(fa, fb, (i + 1) / nSpan));
        const a0 = surfPt(sA, tStart, false, 0.004);
        const a1 = surfPt(sA, 0.98, false, 0.004);
        const b1 = surfPt(sB, 0.98, false, 0.004);
        const b0 = surfPt(sB, tStart, false, 0.004);
        const tn = new THREE.Vector3().subVectors(b0, a0).cross(new THREE.Vector3().subVectors(a1, a0));
        if (tn.y <= 0) b.addFlatQuad('air_alu_dark', a0, b0, b1, a1);
        else b.addFlatQuad('air_alu_dark', a0, a1, b1, b0);
      }
    }
    if (!splitLower) {
      addSeamTube(fa, fb, tStart, true, 'air_alu_dark', 0.0052);
      addSpanCutSeam(fa, tStart, 0.99, true, 'air_alu_dark');
      addSpanCutSeam(fb, tStart, 0.99, true, 'air_alu_dark');
    }
    addSeamTube(fa, fb, tStart, false, 'air_alu_dark', 0.0052);
    addSpanCutSeam(fa, tStart, 0.99, false, 'air_alu_dark');
    addSpanCutSeam(fb, tStart, 0.99, false, 'air_alu_dark');
  };

  // Multi-panel upper-wing tapered spoiler / speedbrake with recessed dark bay & hydraulic actuator rod!
  const addSpoilerPanel = (f0: number, f1: number, t0: number, t1: number, popRad: number) => {
    const fa = clamp(f0, 0.03, endF - 0.03);
    const fb = clamp(f1, 0.03, endF - 0.03);
    if (fb - fa < 0.032) return;
    const sA = evalAt(fa);
    const sB = evalAt(fb);
    const bayLift = Math.max(0.011, sA.c * 0.0045);
    const bA0 = surfPt(sA, t0, true, bayLift);
    const bB0 = surfPt(sB, t0, true, bayLift);
    const bB1 = surfPt(sB, t1, true, bayLift);
    const bA1 = surfPt(sA, t1, true, bayLift);
    const quadDir = (mat: MaterialKey, p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, ref: THREE.Vector3) => {
      const tn = new THREE.Vector3().subVectors(p1, p0).cross(new THREE.Vector3().subVectors(p3, p0));
      if (tn.dot(ref) >= 0) b.addFlatQuad(mat, p0, p1, p2, p3);
      else b.addFlatQuad(mat, p0, p3, p2, p1);
    };
    const vUp = v3(0, 1, 0), vDn = v3(0, -1, 0), vAft = v3(0, 0, -1), vFwd = v3(0, 0, 1);
    const vIn = v3(-side, 0, 0), vOut = v3(side, 0, 0);
    // Crisp dark recessed spoiler bay well (clears NACA upper convexity cleanly!)
    quadDir('air_alu_dark', bA0, bB0, bB1, bA1, vUp);

    // Tapered rigid beveled spoiler lid hinged at forward edge t0, popping UP (+Y) on aft edge t1!
    const cp = Math.cos(popRad);
    const sp = Math.sin(popRad);
    const insetF = 0.0022;
    const pSA = evalAt(fa + insetF);
    const pSB = evalAt(fb - insetF);
    const tIn0 = t0 + 0.004;
    const tIn1 = t1 - 0.004;
    const evalLid = (st: ReturnType<typeof evalAt>, t: number, top: boolean) => {
      const h = surfPt(st, tIn0, true, bayLift + 0.004);
      const raw = surfPt(st, t, true, bayLift + 0.004);
      const dz = raw.z - h.z; // negative aft
      const dy = raw.y - h.y;
      const thick = Math.max(0.014, st.c * 0.0055) * (top ? 1 : 0);
      // Negative rotation around X lifts aft edge (dz < 0) upward (+Y)!
      const ry = dy * cp - dz * sp;
      const rz = dy * sp + dz * cp;
      return v3(st.x, h.y + ry + thick * cp, h.z + rz + thick * sp);
    };
    const tA0 = evalLid(pSA, tIn0, true), tB0 = evalLid(pSB, tIn0, true);
    const tB1 = evalLid(pSB, tIn1, true), tA1 = evalLid(pSA, tIn1, true);
    const uA0 = evalLid(pSA, tIn0, false), uB0 = evalLid(pSB, tIn0, false);
    const uB1 = evalLid(pSB, tIn1, false), uA1 = evalLid(pSA, tIn1, false);
    quadDir(skinMat, tA0, tB0, tB1, tA1, vUp);
    quadDir('air_alu_dull', uA0, uA1, uB1, uB0, vDn);
    // Crisp closed outward-wound perimeter rim thickness on all 4 edges
    quadDir('air_alu_seam', uA1, uB1, tB1, tA1, vAft);
    quadDir('air_alu_seam', tA0, tB0, uB0, uA0, vFwd);
    quadDir('air_alu_seam', uA0, uA1, tA1, tA0, vIn);
    quadDir('air_alu_seam', uB1, uB0, tB0, tB1, vOut);

    // Chrome hydraulic spoiler actuator jack when deployed!
    if (popRad > 0.045) {
      const fMid = (fa + fb) * 0.5;
      const sM = evalAt(fMid);
      const base = surfPt(sM, lerp(t0, t1, 0.55), true, bayLift);
      const head = evalLid(sM, lerp(tIn0, tIn1, 0.68), false);
      b.addTube('air_alu_polished', [base, head], Math.max(0.011, sM.c * 0.0042), 5, true, true);
    }
  };

  // Auto-infer realistic control-surface layout from wing parameters when controlStyle is omitted
  const style: WingControlStyle =
    controlStyle ??
    (scallopRibs > 0
      ? camber > 0.01
        ? 'ww1'
        : 'elevator'
      : flapTracks >= 2
      ? 'airliner'
      : flapDeflect
      ? thickness < 0.075
        ? 'fighter'
        : 'ww2'
      : detailLines
      ? camber <= 0.005
        ? 'elevator'
        : 'ww2'
      : 'none');

  if (style !== 'none' && endF > 0.24) {
    if (style === 'airliner' || style === 'cargo') {
      // Split Fowler flaps cleanly across engine/pylon or inboard/outboard intervals!
      const splits = flapSplits.length > 0 ? flapSplits : [0.30];
      const edges = [0.06, ...splits.filter((s) => s > 0.12 && s < 0.58), 0.64];
      const fAngle = flapDeflect ? (style === 'cargo' ? 0.24 : 0.22) : 0.02;
      const fShift = flapDeflect ? 0.11 : 0.0;
      const fDrop = flapDeflect ? 0.036 : 0.0;
      for (let i = 0; i < edges.length - 1; i++) {
        const segA = edges[i] + (i > 0 ? 0.022 : 0);
        const segB = edges[i + 1] - (i < edges.length - 2 ? 0.022 : 0);
        if (segB <= segA + 0.04) continue;
        addLoftedSurface(segA, segB, 0.72, 1.0, fAngle, skinMat, {
          shiftAftFrac: fShift,
          dropFrac: fDrop,
          thickMul: 0.92,
        });
      }
      // 5 crisp tapered upper-wing spoiler panels flush against the 0.72 flap shroud line!
      const spPanels: Array<[number, number, number]> = [
        [0.09, 0.19, 0.006],
        [0.202, 0.305, flapDeflect && side === -1 ? 0.28 : 0.006],
        [0.320, 0.425, flapDeflect ? (side === 1 ? 0.32 : 0.22) : 0.006],
        [0.438, 0.538, flapDeflect && side === 1 ? 0.24 : 0.006],
        [0.550, 0.638, 0.006],
      ];
      for (const [p0, p1, pop] of spPanels) {
        addSpoilerPanel(p0, p1, 0.56, 0.715, pop);
      }
      // Crisp slat-track seam along upper leading edge + tapered outboard aileron!
      addSeamTube(0.05, Math.min(endF - 0.03, 0.95), 0.12, true, 'air_alu_seam', 0.0032);
      addLoftedSurface(0.67, 0.94, 0.74, 1.01, side * 0.055, skinMat, { thickMul: 1.04 });
      // Metallic link brackets tying flap-track canoes strictly into the UNDERSIDE of deployed Fowler flaps!
      if (flapDeflect) {
        for (const tf of fTrackPos) {
          const st = evalAt(tf);
          b.addTube(
            'air_alu_dull',
            [
              v3(st.x, st.y - st.c * (st.th * 0.62 + 0.025), st.z - st.c * 0.56),
              v3(st.x, st.y - st.c * (st.th * 0.56 + 0.115), st.z - st.c * 0.78),
            ],
            Math.max(0.015, st.c * 0.0058),
            5,
            true,
            true
          );
        }
      }
    } else if (style === 'ww2') {
      // Authentic WW2 lower-surface split flap + flush tapered outboard aileron!
      if (flapDeflect) {
        addLoftedSurface(0.10, 0.50, 0.74, 0.98, 0.24, skinMat, { splitLower: true });
      } else {
        addSeamTube(0.10, Math.min(endF - 0.03, 0.50), 0.74, false, 'air_alu_dark', 0.0044);
      }
      addLoftedSurface(0.54, 0.93, 0.74, 1.01, side * 0.05, skinMat, { thickMul: 1.04 });
    } else if (style === 'fighter') {
      // Sleek flush inline tapered stealth flaperon + outboard aileron (NEVER a crooked hanging box!)
      addLoftedSurface(0.10, 0.54, 0.74, 1.01, flapDeflect ? 0.075 : 0.02, skinMat, { thickMul: 1.05 });
      addLoftedSurface(0.57, 0.92, 0.74, 1.01, -side * 0.045, skinMat, { thickMul: 1.05 });
      addSeamTube(0.08, Math.min(endF - 0.03, 0.92), 0.14, true, 'air_alu_seam', 0.0032);
    } else if (style === 'ww1') {
      // Classic WW1 fabric outboard aileron only (crisp hinge seam + tiny roll deflection!)
      addLoftedSurface(0.56, 0.93, 0.74, 1.01, side * 0.055, skinMat, { thickMul: 1.04 });
    } else if (style === 'elevator') {
      // Horizontal-stabilizer hinged elevator with crisp dark cove seam & slight unpowered droop!
      addLoftedSurface(0.08, 0.92, 0.70, 1.015, 0.065, skinMat, { thickMul: 1.05 });
    }
  }
}

/**
 * Smooth symmetric NACA-0010 vertical tailfin or canted stabilizer — FIXED OUTWARD WINDING!
 * Includes optional curved dorsal root fillet, rounded tip cap, T-tail bullet fairing,
 * rudder seam line, top red beacon, & snapped skeletal tip.
 */
export function addTailFin(
  b: MeshBatcher,
  root: THREE.Vector3,
  height: number,
  rootChord: number,
  tipChord: number,
  sweepZ: number,
  skinMat: MaterialKey,
  ribMat: MaterialKey,
  opts: {
    cantRad?: number;
    snapFrac?: number;
    dorsalFillet?: boolean;
    roundedTip?: boolean;
    bulletFairing?: boolean;
    beacon?: boolean;
    leadingEdgeMat?: MaterialKey | null;
    /** Build a separate articulated deflected rudder with dark hinge cove, actuators & trim tab (default true; set false on engine pylons!). */
    hasRudder?: boolean;
    /** Rudder chord fraction of base fin chord (default 0.28). */
    rudderFrac?: number;
    /** Rudder deflection angle in radians around the swept hinge line (default 0.11). */
    rudderAngle?: number;
  } = {}
): void {
  const {
    cantRad = 0,
    snapFrac = 1.0,
    dorsalFillet = true,
    roundedTip = true,
    bulletFairing = false,
    beacon = false,
    leadingEdgeMat = null,
    hasRudder = true,
    rudderFrac = 0.28,
    rudderAngle = 0.11,
  } = opts;
  const endF = clamp(snapFrac, 0.25, 1.0);
  const doRudder = hasRudder && rootChord > 0.65 && height > 0.75;
  const rings: Vec3[][] = [];
  const cs = Math.cos(cantRad);
  const sn = Math.sin(cantRad);
  const segs = 22;
  const steps = 14;

  const evalFin = (f: number) => {
    const filletExt = dorsalFillet && f < 0.34 ? Math.pow(1 - f / 0.34, 2.0) * rootChord * 0.62 : 0;
    const baseC = lerp(rootChord, tipChord, f);
    const baseZ = sweepZ * f;
    const c = baseC + filletExt;
    const ry = height * f;
    const rz = baseZ + filletExt * 0.68;
    const th = 0.095 * lerp(1.0, 0.72, f);
    const zTE = baseZ - 0.75 * baseC;
    const zHinge = zTE + rudderFrac * baseC;
    const zCove = zHinge + 0.016 * baseC;
    const tMax = doRudder ? clamp((rz + 0.25 * c - zCove) / c, 0.35, 0.98) : 1.0;
    return { baseC, baseZ, c, ry, rz, th, zTE, zHinge, zCove, tMax };
  };

  for (let i = 0; i <= steps; i++) {
    const f = (i / steps) * endF;
    const st = evalFin(f);
    const prof = doRudder ? nacaTruncatedRing(st.c, st.th, 0.0, st.tMax, segs) : nacaAirfoilRing(st.c, st.th, 0.0, segs);
    // Reverse profile order so ds x dr (+Z x +Y reversed) points strictly OUTWARD!
    const pts: Vec3[] = [];
    for (let k = prof.length - 1; k >= 0; k--) {
      const [pz, py] = prof[k];
      pts.push({
        x: root.x + py * cs + st.ry * sn,
        y: root.y - py * sn + st.ry * cs,
        z: root.z + st.rz + pz,
      });
    }
    rings.push(pts);
  }
  b.addLoftRings(skinMat, rings, true, true, true, endF >= 0.99 && !roundedTip, ribMat, skinMat);

  // Separate full-height articulated tapered rudder pivoted cleanly around the exact swept hinge axis!
  if (doRudder) {
    const fBot = 0.04;
      const fTop = Math.min(endF - 0.015, bulletFairing ? 0.94 : roundedTip ? 0.99 : 0.975);
    if (fTop > fBot + 0.12) {
      const rRings: Vec3[][] = [];
      const rSteps = 12;
      const rSegs = 14;
      const cr = Math.cos(rudderAngle);
      const sr = Math.sin(rudderAngle);
      const hingePts: THREE.Vector3[] = [];
      for (let i = 0; i <= rSteps; i++) {
        const f = lerp(fBot, fTop, i / rSteps);
        const st = evalFin(f);
        hingePts.push(v3(root.x + st.ry * sn, root.y + st.ry * cs, root.z + st.zHinge + 0.008 * st.baseC));
        // Graceful rounded top-corner chord taper matching roundedTip vertical fins (P-51D, Camel, Gotha, C-47!)
        const tipT = roundedTip && endF >= 0.99 && f > fTop - 0.11 ? (f - (fTop - 0.11)) / 0.11 : 0;
        const tipRound = tipT > 0 ? Math.max(0.28, Math.sqrt(Math.max(0, 1 - tipT * tipT))) : 1.0;
        const rChord = Math.max(0.06, (st.zHinge - st.zTE) * tipRound);
        const tHingeBase = 1 - rudderFrac;
        const prof: Array<[number, number]> = [];
        for (let k = 0; k < rSegs; k++) {
          const beta = (k / rSegs) * Math.PI * 2;
          const u = 0.5 * (1 + Math.cos(beta)); // 1 = TE, 0 = rounded hinge nose
          const tc = tHingeBase + u * rudderFrac;
          const noseRound = Math.sqrt(clamp(u / 0.16, 0.08, 1.0));
          const yt = Math.max(0.004, nacaHalfThick(clamp(tc, 0, 0.995), st.th)) * st.baseC * noseRound;
          const lx = (Math.sin(beta) >= 0 ? yt : -yt);
          const lz = -u * rChord;
          // Deflect rudder around local swept hinge axis
          const rx = lx * cr - lz * sr;
          const rzR = lx * sr + lz * cr;
          prof.push([st.zHinge + rzR, rx]);
        }
        const pts: Vec3[] = [];
        for (let k = prof.length - 1; k >= 0; k--) {
          const [pz, px] = prof[k];
          pts.push({
            x: root.x + px * cs + st.ry * sn,
            y: root.y - px * sn + st.ry * cs,
            z: root.z + pz,
          });
        }
        rRings.push(pts);
      }
      b.addLoftRings(skinMat, rRings, true, true, true, true, 'air_alu_dark', 'air_alu_dark');
      // Dark recessed cylindrical vertical hinge-cove post bridging fixed fin & rudder gap!
      const hRad = Math.max(0.018, lerp(rootChord, tipChord, 0.5) * 0.018);
      b.addTube('air_alu_dark', hingePts, hRad, 8, true, true);
      // 3 crisp metallic hinge-actuator horn fairings along the rudder hinge line!
      for (const hf of [0.20, 0.50, 0.80]) {
        const f = lerp(fBot, fTop, hf);
        const st = evalFin(f);
        b.addSphere('air_alu_dull', Math.max(0.024, st.baseC * 0.022), 10, 6, root.x + st.ry * sn, root.y + st.ry * cs, root.z + st.zHinge, 0.95, 0.72, 2.2);
      }
      // Subtle lower rudder trim-tab vertical seam line
      const tf0 = lerp(fBot, fTop, 0.06), tf1 = lerp(fBot, fTop, 0.32);
      for (const s of [-1, 1] as const) {
        const pT: THREE.Vector3[] = [];
        for (const f of [tf0, tf1]) {
          const st = evalFin(f);
          const uTrim = 0.68;
          const rChord = st.zHinge - st.zTE;
          const yt = nacaHalfThick(1 - rudderFrac * (1 - uTrim), st.th) * st.baseC + Math.max(0.004, st.baseC * 0.0018);
          const lx = s * yt, lz = -uTrim * rChord;
          const rx = lx * cr - lz * sr, rzR = lx * sr + lz * cr;
          pT.push(v3(root.x + rx * cs + st.ry * sn, root.y - rx * sn + st.ry * cs, root.z + st.zHinge + rzR));
        }
        b.addTube('air_alu_seam', pT, Math.max(0.006, rootChord * 0.0028), 4, false, false);
      }
    }
  }

  const capH = Math.min(tipChord * 0.24, height * 0.06);
  if (endF >= 0.99 && roundedTip) {
    const tipRings: Vec3[][] = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const sc = Math.max(0.06, Math.sqrt(Math.max(0, 1 - t * t)));
      const c = tipChord * (doRudder ? 1 - rudderFrac : 1) * lerp(1, 0.35, t * t);
      const ry = height + capH * t;
      const rz = sweepZ + (doRudder ? tipChord * rudderFrac * 0.25 : 0) - tipChord * 0.14 * t * t;
      const prof = nacaAirfoilRing(c, 0.068 * sc, 0.0, segs);
      const pts: Vec3[] = [];
      for (let k = prof.length - 1; k >= 0; k--) {
        const [pz, py] = prof[k];
        pts.push({ x: root.x + py * cs + ry * sn, y: root.y - py * sn + ry * cs, z: root.z + rz + pz });
      }
      tipRings.push(pts);
    }
    b.addLoftRings(skinMat, tipRings, true, true, false, true, skinMat, skinMat);
  }

  // Smooth leading-edge accent strip following exact swept fin edge
  if (leadingEdgeMat) {
    const f0 = dorsalFillet ? 0.22 : 0.04;
    const c0 = lerp(rootChord, tipChord, f0);
    const c1 = lerp(rootChord, tipChord, endF);
    const p0 = v3(root.x + height * f0 * sn, root.y + height * f0 * cs, root.z + sweepZ * f0 + c0 * 0.235);
    const p1 = v3(root.x + height * endF * sn, root.y + height * endF * cs, root.z + sweepZ * endF + c1 * 0.235);
    b.addTube(leadingEdgeMat, [p0, p1], Math.max(0.022, rootChord * 0.013), 8, true, true);
  }

  // Smooth 22-seg T-tail aerodynamic torpedo bullet fairing at stabilizer junction (ATR-72 / A400M / C-17!)
  const br = Math.max(0.24, tipChord * 0.19);
  if (bulletFairing && endF >= 0.98) {
    const bl = tipChord * 1.48;
    b.pushTransform([root.x + height * sn, root.y + height * cs, root.z + sweepZ - tipChord * 0.18], [Math.PI * 0.5, 0, 0]);
    b.addLathe(
      skinMat,
      [
        [0.012, -bl * 0.54],
        [br * 0.42, -bl * 0.36],
        [br * 0.78, -bl * 0.18],
        [br * 0.98, bl * 0.04],
        [br * 1.00, bl * 0.20],
        [br * 0.84, bl * 0.36],
        [br * 0.48, bl * 0.48],
        [0.012, bl * 0.55],
      ],
      22,
      false,
      false
    );
    b.popMatrix();
  }

  // Flush-mounted red tailfin anti-collision beacon (ZERO floating gap on flat/canted tips!)
  if (beacon && endF >= 0.98) {
    const bR = Math.max(0.055, tipChord * 0.048);
    const tipH = height + (roundedTip ? capH * 0.86 : 0);
    const bx = root.x + tipH * sn;
    const by = root.y + tipH * cs + (bulletFairing ? br * 0.94 : 0) + bR * 0.42;
    const bz = root.z + sweepZ - (doRudder ? tipChord * 0.04 : tipChord * 0.10);
    b.addCylinder('air_alu_polished', bR * 1.15, bR * 1.32, bR * 0.55, 12, bx, by - bR * 0.35, bz);
    b.addSphere('air_beacon_red', bR, 12, 8, bx, by, bz);
  }

  if (endF < 0.98) {
    const f0 = endF - 0.06;
    const f1 = Math.min(1.0, endF + 0.14);
    for (const sc of [0.06, -0.32]) {
      const c0 = lerp(rootChord, tipChord, f0);
      const c1 = lerp(rootChord, tipChord, f1);
      b.addTube(
        ribMat,
        [
          v3(root.x + height * f0 * sn, root.y + height * f0 * cs, root.z + sweepZ * f0 + c0 * sc),
          v3(root.x + height * f1 * sn + 0.12, root.y + height * f1 * cs, root.z + sweepZ * f1 + c1 * sc),
        ],
        Math.max(0.025, rootChord * 0.018),
        6,
        true,
        true
      );
    }
  }
}

/** Cosine-spaced NURBS-smooth 20x28 lofted teardrop Karman wing-to-body belly/dorsal saddle fairing! */
export function addKarmanFairing(
  b: MeshBatcher,
  center: THREE.Vector3,
  halfW: number,
  height: number,
  length: number,
  mat: MaterialKey
): void {
  const rings: Vec3[][] = [];
  const segs = 28;
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = 0.5 * (1 - Math.cos((i / steps) * Math.PI));
    const z = center.z + lerp(-length * 0.5, length * 0.5, t);
    const bulge = Math.pow(Math.sin(t * Math.PI), 0.48);
    const rx = Math.max(0.02, halfW * bulge);
    const ry = Math.max(0.015, height * 0.5 * bulge);
    const pts: Vec3[] = [];
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const sx = Math.cos(a);
      const sy = Math.sin(a);
      pts.push({
        x: center.x + Math.sign(sx) * Math.pow(Math.abs(sx), 0.78) * rx,
        y: center.y + Math.sign(sy) * Math.pow(Math.abs(sy), 0.82) * ry,
        z,
      });
    }
    rings.push(pts);
  }
  b.addLoftRings(mat, rings, true, true, true, true, mat, mat);
}

/** Smooth rounded lofted aerodynamic turbine/carburetor/oil-cooler air intake scoop facing +Z! */
export function addScoopFairing(
  b: MeshBatcher,
  mouthCenter: THREE.Vector3,
  width: number,
  height: number,
  length: number,
  mat: MaterialKey,
  lipMat: MaterialKey = 'air_alu_dull'
): void {
  const rings: Vec3[][] = [];
  const segs = 20;
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = tapered aft tail (-length), 1 = rounded front mouth (0)
    const z = mouthCenter.z + lerp(-length, 0, t);
    const bulge = t < 0.75 ? Math.pow(Math.sin((t / 0.75) * Math.PI * 0.5), 0.55) : lerp(1.0, 0.90, (t - 0.75) / 0.25);
    const rx = Math.max(0.012, width * 0.5 * bulge);
    const ry = Math.max(0.010, height * 0.5 * bulge);
    const pts: Vec3[] = [];
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const sx = Math.cos(a), sy = Math.sin(a);
      pts.push({
        x: mouthCenter.x + Math.sign(sx) * Math.pow(Math.abs(sx), 0.62) * rx,
        y: mouthCenter.y + Math.sign(sy) * Math.pow(Math.abs(sy), 0.68) * ry,
        z,
      });
    }
    rings.push(pts);
  }
  b.addLoftRings(mat, rings, true, true, true, false, mat, 'interior_void');
  // Sleek beveled metallic intake lip + recessed dark turbine throat!
  const lipIn: Vec3[] = [];
  const lipOut: Vec3[] = [];
  const throat: Vec3[] = [];
  for (let k = 0; k < segs; k++) {
    const a = (k / segs) * Math.PI * 2;
    const sx = Math.cos(a), sy = Math.sin(a);
    const ux = Math.sign(sx) * Math.pow(Math.abs(sx), 0.62) * width * 0.5;
    const uy = Math.sign(sy) * Math.pow(Math.abs(sy), 0.68) * height * 0.5;
    lipOut.push({ x: mouthCenter.x + ux * 0.90, y: mouthCenter.y + uy * 0.90, z: mouthCenter.z });
    lipIn.push({ x: mouthCenter.x + ux * 0.72, y: mouthCenter.y + uy * 0.72, z: mouthCenter.z - 0.04 });
    throat.push({ x: mouthCenter.x + ux * 0.68, y: mouthCenter.y + uy * 0.68, z: mouthCenter.z - Math.min(0.28, length * 0.25) });
  }
  b.addLoftRings(lipMat, [lipOut, lipIn], true, true, false, false);
  b.addLoftRings('interior_void', [lipIn, throat], true, true, false, true, 'interior_void', 'interior_void');
}

/* ============================================================================
 * 4. PROPELLERS (LOFTED TWISTED NACA PADDLE/SCIMITAR), RADIALS & TURBOFANS
 * ============================================================================ */

export type PropellerBladeStyle = 'paddle' | 'scimitar' | 'hydromatic' | 'cuffed' | 'ww1';

/** Reference-accurate twisted multi-blade propeller facing +Z (hub at `hubPos`, blades radially in XY).
 *  Supports 5 distinct era planforms: Hamilton Standard hydromatic (C-47), rubber-cuffed paddle (P-51D),
 *  broad clipped-square turboprop paddle (ATR-72), swept 8-blade scimitar with nickel LE erosion strip (A400M),
 *  and asymmetric laminated mahogany WW1 blade with copper sheathing (Sopwith Camel / Gotha G.IV).
 */
export function addPropeller(
  b: MeshBatcher,
  hubPos: THREE.Vector3,
  radius: number,
  blades: number,
  bladeMat: MaterialKey,
  spinnerMat: MaterialKey,
  tipMat: MaterialKey,
  opts: {
    spinnerLen?: number;
    spinnerR?: number;
    bentSeed?: number;
    yawOffset?: number;
    scimitar?: boolean;
    /** WW1 exposed 8-bolt steel propeller hub boss instead of spinner cone. */
    exposedHub?: boolean;
    /** Wide paddle-chord ratio (defaults per bladeStyle). */
    chordMul?: number;
    /** Exact historical blade planform & hub silhouette. */
    bladeStyle?: PropellerBladeStyle;
    /** Rubber root cuff / de-icer boot material. */
    cuffMat?: MaterialKey;
    /** Optional inner tip warning stripe material (e.g. 'air_white' on ATR-72). */
    stripeMat?: MaterialKey;
    /** Maximum number of lower blades gently curled aft from belly strike (default 1 when bentSeed > 0). */
    maxBent?: number;
  } = {}
): void {
  const {
    spinnerLen = radius * 0.34,
    spinnerR = radius * 0.17,
    bentSeed = 0,
    yawOffset = 0.32,
    scimitar = false,
    exposedHub = false,
    chordMul: chordOverride,
    bladeStyle = exposedHub ? 'ww1' : scimitar ? 'scimitar' : 'paddle',
    cuffMat = 'air_deice_black',
    stripeMat,
    maxBent = bentSeed > 0 ? 1 : 0,
  } = opts;

  const isWood = bladeStyle === 'ww1';
  const isHydromatic = bladeStyle === 'hydromatic';
  const isScimitar = bladeStyle === 'scimitar';
  const isCuffed = bladeStyle === 'cuffed';
  const defaultChord = isScimitar ? 0.215 : isCuffed ? 0.195 : isHydromatic ? 0.184 : isWood ? 0.188 : 0.196;
  const chordMul = chordOverride ?? defaultChord;
  const sm = (e0: number, e1: number, x: number) => {
    const k = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
    return k * k * (3 - 2 * k);
  };

  const rng = createRng(bentSeed + 911);
  b.pushTransform([hubPos.x, hubPos.y, hubPos.z], [0, 0, yawOffset]);

  // --- 1. Era-accurate hub / spinner assembly ---
  if (isWood) {
    // Classic WW1 carved laminated mahogany hub boss + 8-bolt polished steel front flange plate + center locknut
    b.pushTransform([0, 0, -0.02], [Math.PI * 0.5, 0, 0]);
    b.addCylinder(bladeMat, spinnerR * 0.96, spinnerR * 1.06, Math.max(0.14, spinnerLen * 0.42), 16);
    b.addCylinder('air_alu_polished', spinnerR * 0.86, spinnerR * 0.88, 0.055, 16, 0, Math.max(0.08, spinnerLen * 0.24), 0);
    b.addCylinder('air_gunmetal', spinnerR * 0.34, spinnerR * 0.40, 0.10, 6, 0, Math.max(0.11, spinnerLen * 0.30), 0);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      b.addCylinder('air_gunmetal', spinnerR * 0.075, spinnerR * 0.075, 0.075, 6, Math.cos(a) * spinnerR * 0.64, Math.max(0.09, spinnerLen * 0.25), Math.sin(a) * spinnerR * 0.64);
    }
    b.popMatrix();
  } else if (isHydromatic) {
    // Authentic C-47/DC-3 Hamilton Standard Hydromatic exposed 3-way spider barrel + domed pitch-control nose cap!
    b.pushTransform([0, 0, -spinnerLen * 0.16], [Math.PI * 0.5, 0, 0]);
    b.addCylinder('air_gunmetal', spinnerR * 0.84, spinnerR * 0.92, spinnerLen * 0.72, 18);
    b.addCylinder('air_alu_bare', spinnerR * 0.96, spinnerR * 0.96, spinnerLen * 0.12, 18, 0, -spinnerLen * 0.28, 0);
    const domeR = spinnerR * 0.58;
    const domeLen = spinnerLen * 1.08;
    const dProf: Array<[number, number]> = [[domeR * 1.08, spinnerLen * 0.14]];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const r = domeR * Math.pow(Math.max(0.002, Math.cos(t * Math.PI * 0.495)), 0.70);
      dProf.push([r, spinnerLen * 0.18 + t * domeLen]);
    }
    b.addLathe('air_alu_polished', dProf, 20, true, false);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      b.addCylinder('air_gunmetal', spinnerR * 0.05, spinnerR * 0.05, 0.05, 6, Math.cos(a) * spinnerR * 0.66, spinnerLen * 0.16, Math.sin(a) * spinnerR * 0.66);
    }
    b.popMatrix();
  } else {
    // Plump 24-seg aerodynamic blunted-ogive bullet-egg spinner (matches A400M TP400 / ATR-72 / P-51D — NEVER a pointy cone!)
    const noseExp = isScimitar ? 0.44 : isCuffed ? 0.54 : 0.58;
    const prof: Array<[number, number]> = [[spinnerR * 0.96, -spinnerLen * 0.08]];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const r = spinnerR * Math.pow(Math.max(0.002, Math.cos(t * Math.PI * 0.498)), noseExp);
      prof.push([r, t * spinnerLen]);
    }
    b.pushTransform([0, 0, -spinnerLen * 0.24], [Math.PI * 0.5, 0, 0]);
    b.addLathe(spinnerMat, prof, 24, true, false);
    b.addCylinder('air_alu_dark', spinnerR * 1.03, spinnerR * 1.03, Math.max(0.03, spinnerLen * 0.09), 24, 0, -spinnerLen * 0.04, 0);
    b.pushTransform([0, spinnerLen * 0.06, 0], [0, 0, 0]);
    b.addTorus('air_alu_seam', spinnerR * 0.995, Math.max(0.009, spinnerR * 0.022), 24, 5);
    b.popMatrix();
    b.popMatrix();
  }

  // Pick at most `maxBent` lowest blades for realistic gentle aft belly-strike curl
  const bentIndices = new Set<number>();
  if (bentSeed > 0 && maxBent > 0) {
    const order = Array.from({ length: blades }, (_, i) => {
      const a = (i / blades) * Math.PI * 2 + yawOffset;
      return { i, down: -Math.sin(a) + (rng() - 0.5) * 0.3 };
    }).sort((p, q) => q.down - p.down);
    for (let k = 0; k < Math.min(maxBent, order.length); k++) {
      // Only bend blades actually pointing downward toward the ground (never horizontal blades!)
      if (order[k].down > 0.35) bentIndices.add(order[k].i);
    }
  }

  const evalPlanform = (t: number): { chordF: number; thickF: number; sweepF: number; circ: number; camber: number; pitch: number } => {
    const clipTip = (s: number, power: number) =>
      s > 0.87 ? Math.pow(Math.max(0.025, 1 - Math.pow((s - 0.87) / 0.13, power)), 0.56) : 1.0;
    if (isScimitar) {
      // A400M TP400 8-blade scimitar: flares wide right out of spinner, sweeps gently forward then cleanly aft to rounded-square tip!
      const rootFlare = 0.70 + 0.30 * sm(0.0, 0.22, t);
      const midTaper = 1.0 - 0.26 * Math.pow(clamp((t - 0.36) / 0.64, 0, 1), 1.35);
      const chordF = rootFlare * midTaper * clipTip(t, 2.3);
      const thickF = lerp(0.28, 0.075, Math.pow(t, 0.58));
      const sweepF = 0.048 * Math.sin(clamp(t / 0.42, 0, 1) * Math.PI) - 0.165 * Math.pow(clamp((t - 0.28) / 0.72, 0, 1), 1.62);
      return { chordF, thickF, sweepF, circ: 1 - sm(0.0, 0.10, t), camber: 0.028, pitch: lerp(0.86, 0.40, t) };
    }
    if (isHydromatic) {
      // C-47/DC-3 Hamilton Standard: cylindrical aluminum shank -> broad flat paddle -> full rounded elliptical thumb-tip!
      const body = 0.30 + 0.70 * sm(0.06, 0.30, t);
      const taper = 1.0 - 0.20 * Math.pow(clamp((t - 0.52) / 0.48, 0, 1), 1.55);
      const tip = t > 0.82 ? Math.pow(Math.max(0.025, 1 - Math.pow((t - 0.82) / 0.18, 2.15)), 0.52) : 1.0;
      const thickF = lerp(0.92, 0.085, Math.pow(sm(0.04, 0.48, t), 0.72));
      return { chordF: body * taper * tip, thickF, sweepF: 0, circ: 1 - sm(0.08, 0.24, t), camber: 0.022, pitch: lerp(0.80, 0.32, t) };
    }
    if (isCuffed) {
      // P-51D Hamilton Standard cuffed 4-blade paddle: chunky molded root cuff -> ultra-broad full paddle -> rounded tip!
      const cuffBoost = 1.0 + 0.18 * (1 - sm(0.18, 0.30, t));
      const body = (0.78 + 0.22 * sm(0.0, 0.20, t)) * cuffBoost;
      const taper = 1.0 - 0.15 * Math.pow(clamp((t - 0.56) / 0.44, 0, 1), 1.65);
      const tip = t > 0.84 ? Math.pow(Math.max(0.025, 1 - Math.pow((t - 0.84) / 0.16, 2.25)), 0.52) : 1.0;
      return { chordF: body * taper * tip, thickF: lerp(0.42, 0.085, Math.pow(t, 0.62)), sweepF: 0, circ: 1 - sm(0.0, 0.12, t), camber: 0.022, pitch: lerp(0.82, 0.32, t) };
    }
    if (isWood) {
      // WW1 Sopwith Camel / Gotha G.IV: asymmetric curved teardrop-paddle (straight LE, sweeping convex TE belly, rounded thumb-tip!)
      const body = 0.42 + 0.58 * Math.sin(Math.pow(clamp(t, 0, 1), 0.62) * Math.PI * 0.88 + 0.12);
      const tip = t > 0.82 ? Math.pow(Math.max(0.025, 1 - Math.pow((t - 0.82) / 0.18, 2.1)), 0.52) : 1.0;
      return { chordF: body * tip, thickF: lerp(0.58, 0.095, Math.pow(t, 0.56)), sweepF: -0.055 * Math.sin(t * Math.PI), circ: 1 - sm(0.0, 0.16, t), camber: 0.026, pitch: lerp(0.60, 0.24, t) };
    }
    // ATR-72 / Regional turboprop: wide straight-edged broad paddle with clipped rounded-square tip (Ref 2!)
    const rootFlare = 0.58 + 0.42 * sm(0.04, 0.24, t);
    const body = rootFlare * (1.0 - 0.08 * clamp((t - 0.55) / 0.45, 0, 1));
    return { chordF: body * clipTip(t, 3.1), thickF: lerp(0.44, 0.082, Math.pow(t, 0.58)), sweepF: -0.018 * Math.pow(t, 2.2), circ: 1 - sm(0.0, 0.14, t), camber: 0.024, pitch: lerp(0.82, 0.34, t) };
  };

  // --- 2. Lofted twisted airfoil blades ---
  const segs = isScimitar ? 10 : 12;
  const maxChord = radius * chordMul;
  const rootR = isHydromatic ? spinnerR * 0.56 : isWood ? spinnerR * 0.60 : isScimitar ? spinnerR * 0.70 : spinnerR * 0.78;
  const zHub = isHydromatic ? -spinnerLen * 0.10 : isWood ? -0.02 : 0;

  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2;
    const isBent = bentIndices.has(i);
    const bendAmt = isBent ? -lerp(0.14, 0.24, rng()) * radius : 0; // smooth graceful aft curl (-Z)
    const bendStart = isBent ? lerp(0.56, 0.70, rng()) : 1.2;
    b.pushTransform([0, 0, 0], [0, 0, a]);

    // Blade-root clamp collar / retention socket / spinner cutout gasket
    if (isHydromatic) {
      // Exposed Hamilton Standard 3-way spider socket + chunky machined ribbed steel clamp collar + bolted pitch gear!
      b.addCylinder('air_gunmetal', maxChord * 0.24, maxChord * 0.29, rootR * 0.62, 12, 0, rootR * 0.66, zHub);
      b.addCylinder('air_alu_bare', maxChord * 0.28, maxChord * 0.26, radius * 0.048, 12, 0, rootR * 0.98, zHub);
      b.addCylinder('air_gunmetal', maxChord * 0.30, maxChord * 0.30, radius * 0.022, 12, 0, rootR * 0.94, zHub);
      b.addCylinder('air_alu_polished', maxChord * 0.21, maxChord * 0.23, radius * 0.056, 10, 0, rootR * 1.14, zHub);
    } else if (isScimitar) {
      // Recessed dark rubber/alu blade-root cutout gasket bezel right on the plump A400M spinner!
      b.addCylinder('air_rubber_seal', maxChord * 0.34, maxChord * 0.39, radius * 0.036, 12, 0, rootR * 1.04, 0);
      b.addCylinder('air_alu_dark', maxChord * 0.30, maxChord * 0.33, radius * 0.050, 12, 0, rootR * 1.10, 0);
    } else if (!isWood) {
      b.addCylinder(cuffMat, maxChord * (isCuffed ? 0.42 : 0.34), maxChord * (isCuffed ? 0.48 : 0.38), radius * (isCuffed ? 0.065 : 0.046), 12, 0, rootR * 1.06, 0);
    }

    const buildBladeSpan = (mat: MaterialKey, t0: number, t1: number, steps: number, inflate = 1.0) => {
      const rings: Vec3[][] = [];
      for (let s = 0; s <= steps; s++) {
        const t = lerp(t0, t1, s / steps);
        const r = lerp(rootR, radius, t);
        const { chordF, thickF, sweepF, circ, camber, pitch } = evalPlanform(t);
        const chord = Math.max(0.014, maxChord * chordF * inflate);
        const sweepX = sweepF * radius;
        const curlZ = isBent && t > bendStart ? Math.pow((t - bendStart) / Math.max(0.12, 1 - bendStart), 1.65) * bendAmt : 0;
        // Arc-length-preserving radial shortening so a bent lower blade curls cleanly off the ground instead of clipping the plinth!
        const rEff = r - Math.abs(curlZ) * 0.44;
        const prof = nacaAirfoilRing(chord, thickF, camber, segs);
        const cp = Math.cos(pitch);
        const sp = Math.sin(pitch);
        const circR = chord * 0.44;
        // nacaAirfoilRing spans [-0.75*c, +0.25*c] (center -0.25*c) via z = -0.25*c - 0.5*c*cos(beta) -> exact center & phase lock!
        const pts: Vec3[] = [];
        for (let k = prof.length - 1; k >= 0; k--) {
          const [az, ay] = prof[k];
          const angK = (k / prof.length) * Math.PI * 2;
          const pz = lerp(az, -0.25 * chord - Math.cos(angK) * circR, circ);
          const py = lerp(ay, Math.sin(angK) * circR, circ);
          pts.push({
            x: sweepX + pz * cp - py * sp,
            y: rEff,
            z: zHub + curlZ + pz * sp + py * cp,
          });
        }
        rings.push(pts);
      }
      b.addLoftRings(mat, rings, true, true, t0 <= 0.005, t1 >= 0.995, mat, mat);
    };

    // Gleaming brushed-nickel/copper leading-edge erosion sheath hugging the forward (+pz) airfoil edge!
    const buildLeadingEdgeStrip = (mat: MaterialKey, t0: number, t1: number, steps: number, tubeR: number) => {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= steps; s++) {
        const t = lerp(t0, t1, s / steps);
        const r = lerp(rootR, radius, t);
        const { chordF, sweepF, pitch } = evalPlanform(t);
        const chord = Math.max(0.014, maxChord * chordF);
        const prof = nacaAirfoilRing(chord, 0.10, 0.02, 8);
        // Find max +pz (leading edge vertex of nacaAirfoilRing)
        let leZ = prof[0][0];
        let leY = prof[0][1];
        for (const [az, ay] of prof) {
          if (az > leZ) {
            leZ = az;
            leY = ay;
          }
        }
        const cp = Math.cos(pitch);
        const sp = Math.sin(pitch);
        const curlZ = isBent && t > bendStart ? Math.pow((t - bendStart) / Math.max(0.12, 1 - bendStart), 1.65) * bendAmt : 0;
        const rEff = r - Math.abs(curlZ) * 0.44;
        const ez = leZ + tubeR * 0.65;
        pts.push(v3(sweepF * radius + ez * cp - leY * sp, rEff, zHub + curlZ + ez * sp + leY * cp));
      }
      b.addTube(mat, pts, tubeR, 5, true, true);
    };

    if (isScimitar) {
      buildBladeSpan(cuffMat, 0.0, 0.34, 4, 1.0);
      buildBladeSpan(bladeMat, 0.34, 0.87, 6);
      buildBladeSpan(tipMat, 0.87, 0.916, 2);
      buildBladeSpan(bladeMat, 0.916, 0.948, 1);
      buildBladeSpan(tipMat, 0.948, 1.0, 3);
      buildLeadingEdgeStrip('air_alu_polished', 0.35, 0.945, 8, Math.max(0.011, maxChord * 0.036));
    } else if (isHydromatic) {
      buildBladeSpan('air_alu_bare', 0.0, 0.16, 3);
      buildBladeSpan(bladeMat, 0.16, 0.895, 7);
      buildBladeSpan(tipMat, 0.895, 1.0, 4);
    } else if (isCuffed) {
      buildBladeSpan(cuffMat, 0.0, 0.28, 4, 1.0);
      buildBladeSpan(bladeMat, 0.28, 0.895, 6);
      buildBladeSpan(tipMat, 0.895, 1.0, 4);
    } else if (isWood) {
      buildBladeSpan(bladeMat, 0.0, 0.83, 8);
      buildBladeSpan(tipMat, 0.83, 1.0, 4);
      buildLeadingEdgeStrip(tipMat, 0.44, 0.88, 7, Math.max(0.009, maxChord * 0.034));
    } else {
      buildBladeSpan(cuffMat, 0.0, 0.28, 4, 1.0);
      if (stripeMat) {
        buildBladeSpan(bladeMat, 0.28, 0.862, 6);
        buildBladeSpan(stripeMat, 0.862, 0.895, 1);
        buildBladeSpan(tipMat, 0.895, 1.0, 4);
      } else {
        buildBladeSpan(bladeMat, 0.28, 0.89, 6);
        buildBladeSpan(tipMat, 0.89, 1.0, 4);
      }
    }
    b.popMatrix();
  }
  b.popMatrix();
}

/** High-detail 28-seg NACA radial engine nacelle facing +Z: finned twin-row cylinders, pushrods, cowl flaps & scoops! */
export function addRadialEngine(
  b: MeshBatcher,
  pos: THREE.Vector3,
  radius: number,
  length: number,
  cowlMat: MaterialKey,
  metalMat: MaterialKey,
  cylCount = 9,
  opts: { lipMat?: MaterialKey; scoops?: boolean; cowlFlaps?: boolean; bellyMat?: MaterialKey } = {}
): void {
  const { lipMat = cowlMat, scoops = true, cowlFlaps = true, bellyMat } = opts;
  b.pushTransform([pos.x, pos.y, pos.z], [0, 0, 0]);
  b.pushTransform([0, 0, -length], [Math.PI * 0.5, 0, 0]);

  // Smooth 26-seg plump curved NACA cowling
  b.addLathe(
    cowlMat,
    [
      [radius * 0.64, 0],
      [radius * 0.96, length * 0.22],
      [radius * 1.05, length * 0.58],
      [radius * 1.03, length * 0.82],
      [radius * 0.94, length * 0.93],
    ],
    26,
    true,
    false
  );
  // Rounded anti-ice/spun-aluminum nose lip rolling smoothly inward
  b.addLathe(
    lipMat,
    [
      [radius * 0.94, length * 0.93],
      [radius * 0.84, length * 0.995],
      [radius * 0.72, length * 0.97],
      [radius * 0.66, length * 0.86],
      [radius * 0.69, length * 0.60],
    ],
    26,
    false,
    false
  );
  if (bellyMat) {
    // Subtle lower brushed aluminum cowl chin accent
    b.addCylinder('air_alu_seam', radius * 1.045, radius * 1.045, 0.018, 26, 0, length * 0.72, 0);
  }
  // Dark baffle firewall disc + ignition harness ring + bolted bell crankcase dome (positioned RIGHT at cowl mouth!)
  const engDepth = Math.min(length * 0.22, radius * 0.34);
  const bafY = length - engDepth * 1.65;
  const engY = length - engDepth;
  b.addCylinder('interior_void', radius * 0.70, radius * 0.70, 0.08, 22, 0, bafY, 0);
  // Ignition manifold collector ring sits concentric in local XZ plane (addTorus axis is already +Y!)
  b.pushTransform([0, engY + radius * 0.08, 0], [0, 0, 0]);
  b.addTorus('air_alu_polished', radius * 0.38, radius * 0.026, 22, 6);
  b.popMatrix();
  b.addLathe(
    'air_alu_dull',
    [
      [radius * 0.38, bafY],
      [radius * 0.35, engY + radius * 0.06],
      [radius * 0.22, length - radius * 0.06],
      [radius * 0.14, length + 0.01],
    ],
    14,
    false,
    true
  );
  b.popMatrix();

  // Finned radial cylinders + twin silver pushrod tubes + dark rocker boxes (gleaming right at cowl opening!)
  for (let i = 0; i < cylCount; i++) {
    const a = (i / cylCount) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    b.pushTransform([ca * radius * 0.48, sa * radius * 0.48, -engDepth], [0, 0, a - Math.PI * 0.5]);
    b.addCylinder('air_gunmetal', radius * 0.105, radius * 0.12, radius * 0.38, 8);
    // 3 stacked bright cooling-fin collars
    for (const fy of [-0.08, 0.02, 0.12]) {
      b.addCylinder(metalMat, radius * 0.14, radius * 0.14, radius * 0.026, 8, 0, radius * fy, 0);
    }
    b.addBox('air_alu_dull', radius * 0.22, radius * 0.08, radius * 0.18, 0, radius * 0.20, 0); // rocker head
    // Twin silver pushrod tubes facing forward
    for (const px of [-0.045, 0.045]) {
      b.addCylinder('air_alu_polished', radius * 0.018, radius * 0.018, radius * 0.34, 4, radius * px, -radius * 0.02, radius * 0.12);
    }
    b.popMatrix();
  }

  // Flared ring of trailing-edge cooling cowl flaps
  if (cowlFlaps) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      b.pushTransform([Math.cos(a) * radius * 1.01, Math.sin(a) * radius * 1.01, -length * 0.42], [0.16, 0, a - Math.PI * 0.5]);
      b.addBox(cowlMat, radius * 0.42, 0.028, length * 0.16);
      b.popMatrix();
    }
  }
  // Smooth lofted top carburetor air scoop & bottom oil-cooler scoop + exhaust collector stub
  if (scoops) {
    addScoopFairing(b, v3(0, radius * 0.98, -length * 0.14), radius * 0.34, radius * 0.24, length * 0.52, cowlMat, metalMat);
    addScoopFairing(b, v3(0, -radius * 0.98, -length * 0.18), radius * 0.38, radius * 0.26, length * 0.58, metalMat, 'air_alu_polished');
    b.addTube('air_exhaust_hot', [v3(radius * 0.88, -radius * 0.45, -length * 0.32), v3(radius * 1.08, -radius * 0.56, -length * 0.72)], radius * 0.095, 8, true, true);
  }
  b.popMatrix();
}

/** High-bypass CFM56 / V2500 / A400M turbofan nacelle with 28-seg contour, optional 737 hamster-pouch, 24 fan blades, & torn top cowl! */
export function addTurbofanNacelle(
  b: MeshBatcher,
  pos: THREE.Vector3,
  radius: number,
  length: number,
  cowlMat: MaterialKey,
  lipMat: MaterialKey,
  coreMat: MaterialKey,
  opts: {
    bladeCount?: number;
    hamsterPouch?: boolean;
    tornTop?: boolean;
    pylon?: { topY: number; shiftZ?: number; mat?: MaterialKey } | null;
    strakeSide?: 1 | -1 | 0;
  } = {}
): void {
  const { bladeCount = 24, hamsterPouch = false, tornTop = false, pylon = null, strakeSide = 0 } = opts;
  b.pushTransform([pos.x, pos.y, pos.z], [0, 0, 0]);

  const segs = 28;
  const shapePt = (r: number, a: number): [number, number] => {
    let x = Math.cos(a) * r;
    let y = Math.sin(a) * r;
    if (hamsterPouch && y < -r * 0.55) {
      y = lerp(y, -r * 0.80, 0.55);
      x *= 1.05;
    }
    return [x, y];
  };

  const loftTube = (mat: MaterialKey, profile: Array<[number, number]>) => {
    const rings: Vec3[][] = [];
    for (const [r, zFrac] of profile) {
      const z = (zFrac - 0.5) * length;
      const pts: Vec3[] = [];
      for (let k = 0; k < segs; k++) {
        const a = (k / segs) * Math.PI * 2;
        const [px, py] = shapePt(r, a);
        pts.push({ x: px, y: py, z });
      }
      rings.push(pts);
    }
    b.addLoftRings(mat, rings, true, true, false, false);
  };

  // Outer curved bypass cowl barrel
  loftTube(cowlMat, [
    [radius * 0.72, 0.04],
    [radius * 0.88, 0.18],
    [radius * 1.01, 0.42],
    [radius * 1.04, 0.64],
    [radius * 1.01, 0.84],
    [radius * 0.92, 0.94],
  ]);
  // Polished thick rounded anti-ice intake lip curling cleanly inside
  loftTube(lipMat, [
    [radius * 0.92, 0.94],
    [radius * 0.85, 0.995],
    [radius * 0.77, 0.975],
    [radius * 0.76, 0.88],
    [radius * 0.79, 0.74],
  ]);
  // Subtle circumferential fan-cowl / thrust-reverser panel seam rings
  for (const zf of [0.34, 0.76]) {
    const loop: THREE.Vector3[] = [];
    const r = zf < 0.5 ? radius * 0.99 : radius * 1.03;
    for (let k = 0; k <= segs; k++) {
      const [px, py] = shapePt(r + 0.01, (k / segs) * Math.PI * 2);
      loop.push(v3(px, py, (zf - 0.5) * length));
    }
    b.addTube('air_alu_seam', loop, 0.014, 4, false, false);
  }

  // Dark acoustic interior fan duct + pointed black spinner with bright white tip cap
  b.pushTransform([0, 0, -length * 0.5], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('interior_void', radius * 0.77, radius * 0.77, length * 0.54, 24, 0, length * 0.48, 0);
  b.addLathe(
    'air_prop_black',
    [
      [radius * 0.27, length * 0.66],
      [radius * 0.22, length * 0.78],
      [radius * 0.12, length * 0.88],
    ],
    14,
    false,
    false
  );
  b.addLathe(
    'air_white',
    [
      [radius * 0.12, length * 0.88],
      [0.015, length * 0.95],
    ],
    12,
    false,
    false
  );
  // Hot-section core nozzle + pointed exhaust plug aft
  b.addLathe(
    coreMat,
    [
      [radius * 0.42, -length * 0.18],
      [radius * 0.54, 0.04],
      [radius * 0.58, 0.12],
    ],
    18,
    false,
    false
  );
  b.addLathe(
    'air_exhaust_hot',
    [
      [0.02, -length * 0.36],
      [radius * 0.22, -length * 0.18],
      [radius * 0.26, -length * 0.02],
    ],
    14,
    false,
    false
  );
  b.addCylinder('interior_void', radius * 0.40, radius * 0.40, 0.10, 16, 0, -length * 0.14, 0);
  b.popMatrix();

  // 24 twisted wide-chord titanium fan blades!
  const fanZ = length * 0.24;
  for (let i = 0; i < bladeCount; i++) {
    const a = (i / bladeCount) * Math.PI * 2;
    b.pushTransform([Math.cos(a) * radius * 0.51, Math.sin(a) * radius * 0.51, fanZ], [0.46, 0.34, a]);
    b.addBox('air_titanium', radius * 0.54, radius * 0.145, radius * 0.024);
    b.popMatrix();
  }

  // Optional sleek tapered swept nacelle vortex-generator chine strake (signature 737/A320 inboard cowl blade!)
  if (strakeSide !== 0) {
    b.pushTransform([strakeSide * radius * 0.96, radius * 0.30, length * 0.24], [0, 0, strakeSide * 0.24]);
    addAirfoilWing(b, {
      side: strakeSide,
      root: v3(0, 0, 0),
      span: radius * 0.24,
      rootChord: length * 0.26,
      tipChord: length * 0.09,
      sweepZ: -length * 0.07,
      dihedralY: 0,
      thickness: 0.08,
      camber: 0,
      skinMat: cowlMat,
      ribMat: cowlMat,
      roundedTip: false,
      controlStyle: 'none',
      detailLines: false,
      airfoilSegs: 10,
    });
    b.popMatrix();
  }

  // Exposed torn top engine plumbing & compressor drum (for detached engines in Refs 3 & 4!)
  if (tornTop) {
    b.addBox('air_scorch', radius * 0.88, radius * 0.24, length * 0.58, 0, radius * 0.86, -length * 0.02);
    b.pushTransform([0, radius * 0.90, -length * 0.02], [Math.PI * 0.5, 0, 0]);
    b.addCylinder('air_gunmetal', radius * 0.30, radius * 0.34, length * 0.56, 12);
    b.popMatrix();
    for (let k = -1; k <= 1; k++) {
      b.addTube(
        'air_alu_polished',
        [v3(k * radius * 0.24, radius * 0.98, length * 0.22), v3(k * radius * 0.30, radius * 1.16, 0), v3(k * radius * 0.22, radius * 0.95, -length * 0.28)],
        radius * 0.042,
        5,
        true,
        true
      );
    }
    b.addBox('air_titanium', radius * 0.42, radius * 0.24, length * 0.28, 0, radius * 1.02, -length * 0.16);
    addDanglingCable(b, v3(radius * 0.32, radius * 1.04, 0.1), v3(radius * 0.88, radius * 0.35, -0.45), 0.32, 0.026);
  }

  // Sleek aerodynamic swept blade pylon connecting upward into the wing (hasRudder: false!)
  if (pylon) {
    const h = Math.max(0.28, pylon.topY - radius * 0.72);
    const sz = pylon.shiftZ ?? -length * 0.28;
    addTailFin(b, v3(0, radius * 0.72, -length * 0.14), h, length * 0.88, length * 0.74, sz, pylon.mat ?? cowlMat, 'air_titanium', {
      dorsalFillet: false,
      roundedTip: false,
      leadingEdgeMat: 'air_titanium',
      hasRudder: false,
    });
  }
  b.popMatrix();
}

/* ============================================================================
 * 5. EXPOSED GEODESIC RADOME (REF 3), LANDING GEAR, WINDOWS, DOORS & SEATS
 * ============================================================================ */

export function addExposedRadome(
  b: MeshBatcher,
  basePos: THREE.Vector3,
  rx: number,
  ry: number,
  length: number,
  ribMat: MaterialKey,
  dishMat: MaterialKey,
  shellOuterMat: MaterialKey,
  ryTopOpt?: number
): void {
  b.pushTransform([basePos.x, basePos.y, basePos.z], [0, 0, 0]);
  const ryBot = ry;
  const ryTop = ryTopOpt ?? ry;
  const radAt = (t: number) => Math.pow(Math.max(0, 1 - t * 0.985), 0.56);
  const ptOnCone = (t: number, a: number, scale = 1.0): Vec3 => {
    const sc = radAt(t) * scale;
    const sa = Math.sin(a);
    return { x: Math.cos(a) * rx * sc, y: sa * (sa >= 0 ? ryTop : ryBot) * sc, z: t * length };
  };

  // Flush riveted pressure bulkhead + sleek machined circumferential radome hinge flange collar!
  const collarRings: Vec3[][] = [];
  const cSegs = 32;
  for (const [cz, sc] of [[-0.04, 1.005], [0.02, 1.012], [0.09, 0.992]] as const) {
    const ring: Vec3[] = [];
    for (let k = 0; k < cSegs; k++) {
      const a = (k / cSegs) * Math.PI * 2;
      const sa = Math.sin(a);
      ring.push({ x: Math.cos(a) * rx * sc, y: sa * (sa >= 0 ? ryTop : ryBot) * sc, z: cz });
    }
    collarRings.push(ring);
  }
  b.addLoftRings('air_alu_dull', collarRings, true, true, false, false);
  const bhScaleY = ((ryTop + ryBot) * 0.5) / rx;
  b.pushTransform([0, (ryTop - ryBot) * 0.25, 0.04], [Math.PI * 0.5, 0, 0], [1, 1, bhScaleY]);
  b.addCylinder('air_alu_dark', rx * 0.96, rx * 0.96, 0.10, 28);
  b.popMatrix();
  for (const [bx, by] of [[-0.36, -0.34], [0.36, -0.34], [0, 0.36]] as const) {
    b.addBox('air_gunmetal', rx * 0.26, ryBot * 0.22, 0.24, bx * rx, by * (by >= 0 ? ryTop : ryBot), 0.22);
  }
  // Detailed flat-plate slotted-array weather radar antenna dish on gimbal tripod!
  b.pushTransform([0, 0.02, 0.62], [Math.PI * 0.5 - 0.12, 0.10, 0]);
  b.addCylinder('air_alu_polished', rx * 0.56, rx * 0.56, 0.06, 24);
  b.addCylinder(dishMat, rx * 0.52, rx * 0.38, 0.09, 22, 0, -0.05, 0);
  b.popMatrix();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    b.addTube('air_alu_dull', [v3(Math.cos(a) * rx * 0.28, Math.sin(a) * ryBot * 0.28, 0.08), v3(0, 0.02, 0.52)], 0.024, 5);
  }

  // 16 smooth parabolic meridian ribs + 5 concentric hoop rings matching exact asymmetric fuselage cross-section!
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) {
      const p = ptOnCone(s / 10, a, 0.992);
      pts.push(v3(p.x, p.y, p.z));
    }
    b.addTube(i % 2 === 0 ? ribMat : 'air_alu_dull', pts, i % 2 === 0 ? 0.024 : 0.016, 5, true, true);
  }
  for (const t of [0.16, 0.36, 0.56, 0.76, 0.90]) {
    const loop: THREE.Vector3[] = [];
    for (let k = 0; k <= 28; k++) {
      const p = ptOnCone(t, (k / 28) * Math.PI * 2, 0.992);
      loop.push(v3(p.x, p.y, p.z));
    }
    b.addTube(ribMat, loop, 0.021, 5, false, false);
  }

  // Silky-smooth curved diagonal-torn remaining fiberglass radome shell (parameterized tear edge — ZERO stair-step voxels!)
  const nu = 16;
  const nv = 22;
  const grid: Vec3[][] = [];
  for (let i = 0; i <= nu; i++) {
    const t = lerp(0.0, 0.94, i / nu);
    const sCurve = t * t * (3 - 2 * t);
    const aStart = 0.26 + 0.14 * Math.sin(t * Math.PI * 1.4);
    const aEnd = lerp(Math.PI * 1.02, 0.42, sCurve);
    const row: Vec3[] = [];
    for (let j = 0; j <= nv; j++) {
      const a = lerp(aStart, aEnd, j / nv);
      row.push(ptOnCone(t, a, 1.008));
    }
    grid.push(row);
  }
  b.addThickShellGrid(
    grid,
    0.036,
    () => true,
    () => shellOuterMat,
    'air_radome_tan',
    'air_radome_tan',
    true,
    { u0: true, u1: true, v0: true, v1: true }
  );
  // Smooth rounded nose lightning-diverter tip cap
  b.addSphere('air_alu_dull', rx * 0.14, 14, 10, 0, 0, length * 0.985, 1, 1, 0.65);
  b.popMatrix();
}

export type LandingGearStyle = 'nose' | 'main' | 'fighter' | 'twin-fork' | 'tailwheel';

export interface LandingGearOpts {
  style?: LandingGearStyle;
  /** Optional curved ribbed inner/center landing-gear door + control rod. */
  doorSide?: 1 | -1 | 0;
  /** Door skin material (defaults to strutMat). */
  doorMat?: MaterialKey;
  /** Show dual round taxi/runway-turnoff lamps on the strut (auto-true for nose gear). */
  taxiLights?: boolean;
  /** Show torn dangling brake hoses (e.g. detached crash bogie). */
  detached?: boolean;
  /** Side-brace horizontal anchor direction (+1 port, -1 stbd, 0 none). */
  sideBraceDir?: 1 | -1 | 0;
  /** Lean geometry for partially-tucked multi-wheel tandem bogies (e.g. A400M sponsons). */
  compact?: boolean;
}

/** High-detail aerospace landing gear bogie (737 NG / ATR-72 / C-47 / F-22 reference-accurate!):
 *  Stepped forged oleo cylinder with collars/valves/uplock lug, gleaming chrome piston, forged triangular
 *  scissor torque links with apex knuckle & shimmy damper, folding drag-brace + side-strut + downlock actuator,
 *  looped braided hydraulic hoses, multi-disc inboard brake packs & calipers, 24-seg tires with 4 genuine
 *  recessed circumferential rain grooves, and deep concave bolted split-rim alloy hubs!
 */
export function addLandingGear(
  b: MeshBatcher,
  topPos: THREE.Vector3,
  strutLen: number,
  wheelR: number,
  wheelW: number,
  wheels: 1 | 2,
  strutMat: MaterialKey,
  tireMat: MaterialKey,
  hubMat: MaterialKey,
  tilt: [number, number, number] = [0, 0, 0],
  opts: LandingGearOpts = {}
): void {
  const {
    style = wheels === 2 && wheelR < 0.42 ? 'nose' : wheels === 1 ? 'fighter' : 'main',
    doorSide = 0,
    doorMat = strutMat,
    taxiLights = style === 'nose',
    detached = false,
    sideBraceDir = style === 'main' ? 1 : 0,
    compact = false,
  } = opts;

  const isTail = style === 'tailwheel';
  const isTwinFork = style === 'twin-fork';
  const isSingleFork = wheels === 1 && !isTwinFork && !isTail;
  const rBase = Math.max(0.035, wheelR);

  b.pushTransform([topPos.x, topPos.y, topPos.z], tilt);

  // --- 1. Upper trunnion yoke, stepped forged outer oleo cylinder & chrome piston ---
  if (!isTwinFork) {
    // Upper trunnion pivot block & cross-pin
    b.addBox(strutMat, rBase * 0.62, rBase * 0.28, rBase * 0.44, 0, -strutLen * 0.04, 0);
    b.pushTransform([0, -strutLen * 0.04, 0], [0, 0, Math.PI * 0.5]);
    b.addCylinder('air_gunmetal', rBase * 0.11, rBase * 0.11, rBase * 0.78, 10);
    b.popMatrix();

    // Multi-step lathed forged outer shock cylinder (upper barrel -> reinforced mid collar -> lower gland housing!)
    const cylBot = -strutLen * 0.60;
    const cylTop = -strutLen * 0.05;
    b.addLathe(
      strutMat,
      [
        [rBase * 0.16, cylBot],
        [rBase * 0.24, cylBot + strutLen * 0.02],
        [rBase * 0.22, cylBot + strutLen * 0.12],
        [rBase * 0.25, lerp(cylBot, cylTop, 0.34)],
        [rBase * 0.25, lerp(cylBot, cylTop, 0.42)],
        [rBase * 0.20, lerp(cylBot, cylTop, 0.46)],
        [rBase * 0.21, lerp(cylBot, cylTop, 0.84)],
        [rBase * 0.24, cylTop - strutLen * 0.02],
        [rBase * 0.19, cylTop],
      ],
      14,
      true,
      true
    );
    // Machined dark/chrome wiper-seal gland nut & gas/oil charging valve bosses + uplock roller lug!
    b.addCylinder('air_alu_dark', rBase * 0.23, rBase * 0.23, Math.max(0.02, strutLen * 0.045), 14, 0, cylBot, 0);
    b.addCylinder('air_rubber_seal', rBase * 0.175, rBase * 0.175, Math.max(0.014, strutLen * 0.025), 14, 0, cylBot - strutLen * 0.025, 0);
    if (!isTail) {
      b.addCylinder('air_copper', rBase * 0.04, rBase * 0.04, rBase * 0.08, 6, 0, cylBot + strutLen * 0.10, rBase * 0.22);
      b.addBox('air_alu_dull', rBase * 0.16, rBase * 0.18, rBase * 0.14, rBase * 0.24, cylBot + strutLen * 0.18, 0);
      b.pushTransform([rBase * 0.30, cylBot + strutLen * 0.18, 0], [0, 0, Math.PI * 0.5]);
      b.addCylinder('air_gunmetal', rBase * 0.06, rBase * 0.06, rBase * 0.08, 8);
      b.popMatrix();
    }

    // Gleaming mirror-chrome telescoping oleo piston
    const pistBot = isSingleFork ? -strutLen * 0.78 : -strutLen * 0.98;
    const pistH = cylBot - pistBot;
    b.addCylinder('air_alu_polished', rBase * 0.148, rBase * 0.148, Math.max(0.04, pistH), 14, 0, (cylBot + pistBot) * 0.5, 0);

    // --- 2. Forged triangular scissor torque links + apex pivot knuckle + shimmy damper! ---
    const tlTopY = cylBot + strutLen * 0.05;
    const tlBotY = pistBot + strutLen * 0.06;
    const tlMidY = (tlTopY + tlBotY) * 0.5;
    const tlOutZ = -rBase * 0.56;
    // Upper & lower forged clevis lugs projecting aft
    b.addBox(strutMat, rBase * 0.26, rBase * 0.12, rBase * 0.22, 0, tlTopY, -rBase * 0.18);
    b.addBox(strutMat, rBase * 0.26, rBase * 0.12, rBase * 0.22, 0, tlBotY, -rBase * 0.16);
    // Twin tapered cast arms per link forming a realistic perforated triangular aerospace scissor!
    for (const sx of [-1, 1]) {
      const aTop = v3(sx * rBase * 0.085, tlTopY, -rBase * 0.24);
      const aMid = v3(sx * rBase * 0.055, tlMidY, tlOutZ);
      const aBot = v3(sx * rBase * 0.085, tlBotY, -rBase * 0.22);
      b.addTube(strutMat, [aTop, aMid], rBase * 0.046, 6, true, true);
      b.addTube(strutMat, [aMid, aBot], rBase * 0.046, 6, true, true);
    }
    // Cross-web gussets + bolted apex hinge pin + cylindrical shimmy damper
    b.pushTransform([0, tlMidY, tlOutZ], [0, 0, Math.PI * 0.5]);
    b.addCylinder('air_gunmetal', rBase * 0.078, rBase * 0.078, rBase * 0.26, 10);
    b.addCylinder('air_alu_polished', rBase * 0.048, rBase * 0.048, rBase * 0.30, 8);
    b.popMatrix();
    if (!isTail) {
      b.pushTransform([0, tlTopY + rBase * 0.06, -rBase * 0.36], [0.42, 0, 0]);
      b.addCylinder('air_alu_dull', rBase * 0.055, rBase * 0.055, rBase * 0.22, 8);
      b.popMatrix();
    }

    // --- 3. Twin steering actuators + dual round chrome-bezeled taxi lamps (nose gear!) ---
    if (style === 'nose') {
      const stY = lerp(cylBot, cylTop, 0.56);
      for (const sx of [-1, 1]) {
        b.pushTransform([sx * rBase * 0.28, stY, -rBase * 0.04], [Math.PI * 0.5, 0, 0]);
        b.addCylinder('air_alu_dull', rBase * 0.068, rBase * 0.068, rBase * 0.36, 8);
        b.addCylinder('air_alu_polished', rBase * 0.042, rBase * 0.042, rBase * 0.50, 8);
        b.popMatrix();
      }
    }
    if (taxiLights) {
      const lY = lerp(cylBot, cylTop, 0.26);
      b.addBox('air_alu_dark', rBase * 0.56, rBase * 0.08, rBase * 0.14, 0, lY, rBase * 0.26);
      for (const sx of [-1, 1]) {
        b.pushTransform([sx * rBase * 0.19, lY, rBase * 0.34], [Math.PI * 0.5, 0, 0]);
        b.addCylinder('air_gunmetal', rBase * 0.105, rBase * 0.088, rBase * 0.11, 12);
        b.addCylinder('air_alu_polished', rBase * 0.098, rBase * 0.098, rBase * 0.025, 12, 0, rBase * 0.05, 0);
        b.addCylinder('air_light_lens', rBase * 0.082, rBase * 0.082, rBase * 0.022, 12, 0, rBase * 0.056, 0);
        b.popMatrix();
      }
    }
  } else {
    // Authentic C-47/DC-3 iconic twin-leg forked dual-oleo main undercarriage straddling the huge tire!
    const forkX = wheelW * 0.62 + rBase * 0.12;
    b.pushTransform([0, -strutLen * 0.06, 0], [0, 0, Math.PI * 0.5]);
    b.addCylinder(strutMat, rBase * 0.13, rBase * 0.13, forkX * 2.2, 12);
    b.popMatrix();
    b.pushTransform([0, -strutLen * 0.42, 0], [0, 0, Math.PI * 0.5]);
    b.addCylinder(strutMat, rBase * 0.09, rBase * 0.09, forkX * 2.1, 10);
    b.popMatrix();
    for (const sx of [-1, 1]) {
      const lx = sx * forkX;
      b.addCylinder(strutMat, rBase * 0.14, rBase * 0.13, strutLen * 0.58, 12, lx, -strutLen * 0.30, 0);
      b.addCylinder('air_alu_dark', rBase * 0.16, rBase * 0.16, strutLen * 0.05, 12, lx, -strutLen * 0.58, 0);
      b.addCylinder('air_alu_polished', rBase * 0.105, rBase * 0.105, strutLen * 0.44, 12, lx, -strutLen * 0.80, 0);
      b.addTube(strutMat, [v3(lx, -strutLen * 0.10, -strutLen * 0.52), v3(lx, -strutLen * 0.58, 0)], rBase * 0.062, 6, true, true);
      b.addTube(strutMat, [v3(lx, -strutLen * 0.56, -rBase * 0.12), v3(lx, -strutLen * 0.72, -rBase * 0.36), v3(lx, -strutLen * 0.90, -rBase * 0.10)], rBase * 0.036, 5, true, true);
    }
    b.pushTransform([0, -strutLen, 0], [0, 0, Math.PI * 0.5]);
    b.addCylinder('air_gunmetal', rBase * 0.11, rBase * 0.11, forkX * 2.18, 10);
    b.popMatrix();
  }

  // --- 4. Heavy folding drag-brace, diagonal side-strut, downlock actuator & looped hydraulic hoses ---
  if (!isTail && !isTwinFork) {
    const braceTop = v3(0, -strutLen * 0.04, strutLen * (detached ? 0.32 : 0.58));
    const braceMid = v3(0, -strutLen * 0.30, strutLen * 0.32);
    const braceBot = v3(0, -strutLen * 0.50, rBase * 0.16);
    for (const sx of [-1, 1]) {
      b.addTube(strutMat, [v3(sx * rBase * 0.16, braceTop.y, braceTop.z), v3(sx * rBase * 0.09, braceMid.y, braceMid.z)], rBase * 0.056, 6, true, true);
      b.addTube(strutMat, [v3(sx * rBase * 0.09, braceMid.y, braceMid.z), v3(sx * rBase * 0.10, braceBot.y, braceBot.z)], rBase * 0.058, 6, true, true);
    }
    // Folding drag-brace center hinge knuckle + downlock actuator piston
    b.pushTransform([0, braceMid.y, braceMid.z], [0, 0, Math.PI * 0.5]);
    b.addCylinder('air_gunmetal', rBase * 0.075, rBase * 0.075, rBase * 0.28, 8);
    b.popMatrix();
    b.addTube('air_alu_dull', [v3(rBase * 0.08, -strutLen * 0.10, strutLen * 0.24), braceMid], rBase * 0.044, 6, true, true);
    b.addTube('air_alu_polished', [braceMid, v3(rBase * 0.06, -strutLen * 0.38, rBase * 0.22)], rBase * 0.028, 6, true, true);

    // Heavy diagonal side-strut (matches labeled 737 NG main gear photo!)
    if (sideBraceDir !== 0) {
      const sd = sideBraceDir;
      const sbBot = v3(sd * rBase * 0.22, -strutLen * 0.48, 0);
      const sbMid = v3(sd * strutLen * 0.36, -strutLen * 0.22, 0);
      const sbTop = v3(sd * strutLen * (detached ? 0.52 : 0.72), -strutLen * 0.02, 0);
      b.addTube(strutMat, [sbBot, sbMid, sbTop], rBase * 0.072, 6, true, true);
      b.pushTransform([sbMid.x, sbMid.y, 0], [Math.PI * 0.5, 0, 0]);
      b.addCylinder('air_gunmetal', rBase * 0.09, rBase * 0.09, rBase * 0.18, 8);
      b.popMatrix();
      // Vertical downlock link strut
      b.addTube('air_alu_polished', [sbMid, v3(sbMid.x, -strutLen * 0.02, 0)], rBase * 0.036, 6, true, true);
    }

    // Looped black braided hydraulic brake hoses curving gracefully down past the torque link!
    for (const sx of wheels === 2 ? [-1, 1] : [-1]) {
      const hosePts = [
        v3(sx * rBase * 0.18, -strutLen * 0.24, -rBase * 0.14),
        v3(sx * rBase * 0.20, -strutLen * 0.54, -rBase * 0.28),
        v3(sx * rBase * 0.22, -strutLen * 0.72, -rBase * 0.62),
        v3(sx * rBase * 0.26, -strutLen * 0.90, -rBase * 0.30),
        v3(sx * (wheels === 2 ? wheelW * 0.24 : rBase * 0.20), -strutLen * 0.98, -rBase * 0.06),
      ];
      b.addTube('air_rubber_seal', hosePts, Math.max(0.011, rBase * 0.022), 5, true, true);
    }
    if (detached) {
      b.addTube('air_rubber_seal', [v3(0.06, 0, 0.05), v3(0.18, 0.22, 0.14), v3(0.32, 0.16, 0.26)], Math.max(0.012, rBase * 0.022), 4, true, true);
      b.addTube('air_copper', [v3(-0.08, 0, -0.04), v3(-0.20, 0.26, -0.10), v3(-0.26, 0.18, -0.22)], Math.max(0.010, rBase * 0.018), 4, true, true);
    }
  }

  // --- 5. Optional sleek upper-half hinged ribbed inner landing-gear door + control rod ---
  if (doorSide !== 0) {
    const ds = doorSide;
    const dx = ds * (rBase * 0.44 + (wheels === 2 ? wheelW * 0.18 : 0));
    const dH = strutLen * 0.44;
    const dZ = Math.max(rBase * 0.68, wheelW * 1.35);
    b.pushTransform([dx, -strutLen * 0.24, 0], [0, 0, ds * 0.18]);
    b.addBox(doorMat, 0.028, dH, dZ);
    for (const ry of [-0.30, 0, 0.30]) {
      b.addBox('air_alu_dull', 0.044, 0.032, dZ * 0.86, -ds * 0.016, ry * dH, 0);
    }
    b.popMatrix();
    b.addTube('air_alu_polished', [v3(ds * rBase * 0.20, -strutLen * 0.42, 0), v3(dx - ds * 0.04, -strutLen * 0.42, 0)], rBase * 0.028, 5, true, true);
  }

  // --- 6. Forged axle yoke / single-wheel curved C-fork + multi-disc brake packs ---
  const xs = wheels === 2 ? [-(wheelW * 0.72 + rBase * 0.20), wheelW * 0.72 + rBase * 0.20] : [0];
  if (wheels === 2) {
    // Chunky forged central T-axle beam collar + twin horizontal tapered axles (matches 737 NG photo!)
    b.addBox(strutMat, rBase * 0.56, rBase * 0.34, rBase * 0.36, 0, -strutLen, 0);
    b.pushTransform([0, -strutLen, 0], [0, 0, Math.PI * 0.5]);
    b.addCylinder(strutMat, rBase * 0.16, rBase * 0.16, Math.abs(xs[1]) * 2.10, 12);
    b.popMatrix();
  } else if (isSingleFork) {
    // Sculpted curved cast C-fork wrapping cleanly down one side of the single tire (matches Oleo_torque_link ref!)
    const fX = wheelW * 0.62 + rBase * 0.10;
    const forkPts = [
      v3(0, -strutLen * 0.76, 0),
      v3(fX * 0.78, -strutLen * 0.78, 0),
      v3(fX, -strutLen * 0.86, 0),
      v3(fX, -strutLen, 0),
    ];
    b.addTube(strutMat, forkPts, rBase * 0.115, 8, true, true);
    b.pushTransform([fX * 0.35, -strutLen, 0], [0, 0, Math.PI * 0.5]);
    b.addCylinder('air_gunmetal', rBase * 0.12, rBase * 0.12, fX * 1.45, 10);
    b.popMatrix();
  }

  // --- 7. Hyper-detailed 24-seg grooved aviation radial tires & deep concave bolted split-rim hubs ---
  const grooves = isTail ? [-0.10, 0.10] : [-0.23, -0.078, 0.078, 0.23];
  const gHalf = wheelW * 0.020;
  const gDepth = wheelR * 0.044;
  const tireProf: Array<[number, number]> = [
    [wheelR * 0.48, -wheelW * 0.44],
    [wheelR * 0.66, -wheelW * 0.50],
    [wheelR * 0.84, -wheelW * 0.48],
    [wheelR * 0.96, -wheelW * 0.36],
  ];
  for (const gf of grooves) {
    const gy = gf * wheelW;
    tireProf.push([wheelR, gy - gHalf * 1.15]);
    tireProf.push([wheelR - gDepth, gy]);
    tireProf.push([wheelR, gy + gHalf * 1.15]);
  }
  tireProf.push(
    [wheelR * 0.96, wheelW * 0.36],
    [wheelR * 0.84, wheelW * 0.48],
    [wheelR * 0.66, wheelW * 0.50],
    [wheelR * 0.48, wheelW * 0.44]
  );

  const tireSegs = isTail ? 14 : compact ? 16 : 24;
  for (const wx of xs) {
    b.pushTransform([wx, -strutLen, 0], [0, 0, Math.PI * 0.5]);
    // Plump grooved aviation radial tire
    b.addLathe(tireMat, tireProf, tireSegs, false, false);
    // Crisp dark circumferential rain-groove rings recessed inside each tread channel!
    if (!compact) {
      for (const gf of grooves) {
        b.pushTransform([0, gf * wheelW, 0], [0, 0, 0]);
        b.addTorus('air_tire_groove', wheelR - gDepth * 0.72, Math.max(0.004, gHalf * 0.58), tireSegs, 4);
        b.popMatrix();
      }
    }
    // Deep concave machined split-rim alloy hub (outer lip -> recessed dish -> dark barrel -> center cap!)
    b.addLathe(
      hubMat,
      [
        [wheelR * 0.22, -wheelW * 0.28],
        [wheelR * 0.44, -wheelW * 0.35],
        [wheelR * 0.52, -wheelW * 0.46],
        [wheelR * 0.54, -wheelW * 0.42],
        [wheelR * 0.54, wheelW * 0.42],
        [wheelR * 0.52, wheelW * 0.46],
        [wheelR * 0.44, wheelW * 0.35],
        [wheelR * 0.22, wheelW * 0.28],
      ],
      isTail || compact ? 12 : 18,
      true,
      true
    );
    // R_z(+90 deg) maps local +Y -> world -X, so for twin wheels outward is -sign(wx), and for single wheels brake caliper sits inboard (-X => inSide=+1 => outSide=-1)!
    const outSide = wheels === 2 ? -Math.sign(wx) : -1;
    const boltCount = isTail ? 6 : compact ? 8 : 10;
    for (const fSign of wheels === 2 ? [outSide] : [-1, 1]) {
      b.addCylinder('air_gunmetal', wheelR * 0.27, wheelR * 0.27, wheelW * 0.14, compact ? 10 : 14, 0, fSign * wheelW * 0.31, 0);
      b.addCylinder('air_alu_polished', wheelR * 0.16, wheelR * 0.14, wheelW * 0.22, compact ? 8 : 12, 0, fSign * wheelW * 0.37, 0);
      b.addCylinder('air_gunmetal', wheelR * 0.08, wheelR * 0.08, wheelW * 0.08, 6, 0, fSign * wheelW * 0.47, 0);
      for (let k = 0; k < boltCount; k++) {
        const a = (k / boltCount) * Math.PI * 2;
        b.addCylinder('air_alu_polished', wheelR * 0.026, wheelR * 0.026, wheelW * 0.09, 5, Math.cos(a) * wheelR * 0.39, fSign * wheelW * 0.36, Math.sin(a) * wheelR * 0.39);
      }
    }
    // Inboard multi-disc carbon/steel brake stack & ribbed caliper housing (visible on 737 NG & single-wheel refs!)
    if (!isTail && !compact) {
      const inSide = -outSide;
      const by = inSide * (wheelW * 0.42);
      b.addCylinder('air_titanium', wheelR * 0.44, wheelR * 0.44, wheelW * 0.16, 16, 0, by, 0);
      b.addCylinder('air_gunmetal', wheelR * 0.48, wheelR * 0.48, wheelW * 0.12, 14, 0, by + inSide * wheelW * 0.06, 0);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        b.addCylinder('air_alu_dull', wheelR * 0.055, wheelR * 0.055, wheelW * 0.18, 6, Math.cos(a) * wheelR * 0.40, by + inSide * wheelW * 0.08, Math.sin(a) * wheelR * 0.40);
      }
    }
    b.popMatrix();
  }
  b.popMatrix();
}

/** Generates a smooth 2D closed rounded-rectangle ("squircle") loop centered at (0, 0) with subdivided straight edges
 *  so that projecting onto a curved fuselage cylinder NEVER dips chords inside the skin!
 */
function roundedRectLoop2D(halfW: number, halfH: number, cornerR: number, arcSegs: number, edgeSegs = 1): Array<[number, number]> {
  const r = clamp(cornerR, 1e-4, Math.min(halfW, halfH) * 0.96);
  const cx = halfW - r;
  const cy = halfH - r;
  const corners: Array<Array<[number, number]>> = [];
  const centers: Array<[number, number, number]> = [
    [cx, -cy, -Math.PI * 0.5],
    [cx, cy, 0],
    [-cx, cy, Math.PI * 0.5],
    [-cx, -cy, Math.PI],
  ];
  for (const [qx, qy, a0] of centers) {
    const arc: Array<[number, number]> = [];
    for (let s = 0; s <= arcSegs; s++) {
      const a = a0 + (s / arcSegs) * (Math.PI * 0.5);
      arc.push([qx + Math.cos(a) * r, qy + Math.sin(a) * r]);
    }
    corners.push(arc);
  }
  const pts: Array<[number, number]> = [];
  for (let k = 0; k < 4; k++) {
    const arc = corners[k];
    const nextArc = corners[(k + 1) % 4];
    for (const p of arc) pts.push(p);
    if (edgeSegs > 1) {
      const pA = arc[arc.length - 1];
      const pB = nextArc[0];
      const dist = Math.hypot(pB[0] - pA[0], pB[1] - pA[1]);
      if (dist > 1e-4) {
        for (let e = 1; e < edgeSegs; e++) {
          const t = e / edgeSegs;
          pts.push([lerp(pA[0], pB[0], t), lerp(pA[1], pB[1], t)]);
        }
      }
    }
  }
  return pts;
}

/** Evaluates a local tangent-meter offset (dx along +u forward, dy along +v upward) directly onto the curved fuselage! */
function makeSurfacePatchHelper(b: MeshBatcher, ev: FuselageEvaluator, u: number, v: number, side: 1 | -1) {
  const p0 = ev.evalPt(u, v, side);
  const n0 = ev.evalNormal(u, v, side);
  const duProbe = 0.004;
  const dvProbe = 0.012;
  const pU = ev.evalPt(clamp(u + duProbe, 0, 1), v, side);
  const pV = ev.evalPt(u, clamp(v + dvProbe, 0, 1), side);
  const duPerM = duProbe / Math.max(1e-4, Math.hypot(pU.x - p0.x, pU.y - p0.y, pU.z - p0.z));
  const dvPerM = dvProbe / Math.max(1e-4, Math.hypot(pV.x - p0.x, pV.y - p0.y, pV.z - p0.z));
  const ptN = (dx: number, dy: number, push: number): { p: THREE.Vector3; n: THREE.Vector3 } => {
    const uu = clamp(u + dx * duPerM, 0.004, 0.996);
    const vv = clamp(v + dy * dvPerM, 0.004, 0.996);
    const q = ev.evalPt(uu, vv, side);
    const n = ev.evalNormal(uu, vv, side);
    return { p: v3(q.x + n.x * push, q.y + n.y * push, q.z + n.z * push), n: v3(n.x, n.y, n.z) };
  };
  const pt = (dx: number, dy: number, push: number): THREE.Vector3 => ptN(dx, dy, push).p;
  const triOut = (mat: MaterialKey, a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    const tn = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, a));
    if (tn.dot(n0) >= 0) b.addFlatTri(mat, a, c, d);
    else b.addFlatTri(mat, a, d, c);
  };
  const quadOut = (mat: MaterialKey, a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3) => {
    const tn = new THREE.Vector3().subVectors(c, a).cross(new THREE.Vector3().subVectors(d, a));
    if (tn.dot(n0) >= 0) b.addFlatQuad(mat, a, c, d, e);
    else b.addFlatQuad(mat, a, e, d, c);
  };
  const mapLoop = (loop: ReadonlyArray<[number, number]>, scaleX: number, scaleY: number, push: number, offX = 0, offY = 0) =>
    loop.map(([x, y]) => pt(offX + x * scaleX, offY + y * scaleY, push));
  const mapLoopN = (loop: ReadonlyArray<[number, number]>, scaleX: number, scaleY: number, push: number, offX = 0, offY = 0) =>
    loop.map(([x, y]) => ptN(offX + x * scaleX, offY + y * scaleY, push));
  const ringBand = (mat: MaterialKey, outer: readonly THREE.Vector3[], inner: readonly THREE.Vector3[]) => {
    const n = outer.length;
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      quadOut(mat, outer[i], outer[ni], inner[ni], inner[i]);
    }
  };
  const ringBandSmooth = (
    mat: MaterialKey,
    outer: ReadonlyArray<{ p: THREE.Vector3; n: THREE.Vector3 }>,
    inner: ReadonlyArray<{ p: THREE.Vector3; n: THREE.Vector3 }>
  ) => {
    const n = outer.length;
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      const a = outer[i], c = outer[ni], d = inner[ni], e = inner[i];
      const tn = new THREE.Vector3().subVectors(c.p, a.p).cross(new THREE.Vector3().subVectors(d.p, a.p));
      if (tn.dot(n0) >= 0) b.addSmoothQuad(mat, a.p, c.p, d.p, e.p, a.n, c.n, d.n, e.n);
      else b.addSmoothQuad(mat, a.p, e.p, d.p, c.p, a.n, e.n, d.n, c.n);
    }
  };
  const fillFan = (mat: MaterialKey, center: THREE.Vector3, ring: readonly THREE.Vector3[]) => {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      triOut(mat, center, ring[i], ring[(i + 1) % n]);
    }
  };
  const fillFanSmooth = (
    mat: MaterialKey,
    center: { p: THREE.Vector3; n: THREE.Vector3 },
    ring: ReadonlyArray<{ p: THREE.Vector3; n: THREE.Vector3 }>
  ) => {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const c = ring[i], d = ring[(i + 1) % n];
      const tn = new THREE.Vector3().subVectors(c.p, center.p).cross(new THREE.Vector3().subVectors(d.p, center.p));
      if (tn.dot(n0) >= 0) b.addSmoothTri(mat, center.p, c.p, d.p, center.n, c.n, d.n);
      else b.addSmoothTri(mat, center.p, d.p, c.p, center.n, d.n, c.n);
    }
  };
  return { pt, ptN, n0, triOut, quadOut, mapLoop, mapLoopN, ringBand, ringBandSmooth, fillFan, fillFanSmooth };
}

export type CabinWindowShape = 'squircle' | 'rounded-rect' | 'oval' | 'porthole';

/** Crisp fuselage-conforming beveled rounded-rectangle ("squircle") / rounded-rect / porthole cabin windows!
 *  Every vertex hugs the true curved fuselage surface with a raised machined bezel, dark rubber gasket,
 *  chamfered inner metallic reveal, recessed glossy dark glass, and optional partially-pulled window shades!
 */
export function addWindowRow(
  b: MeshBatcher,
  ev: FuselageEvaluator,
  zones: readonly DamageZone[],
  u0: number,
  u1: number,
  vPos: number,
  count: number,
  wZ: number,
  hY: number,
  glassMat: MaterialKey = 'air_cockpit_glass',
  oval = true,
  brokenSeed = 0,
  opts: {
    shape?: CabinWindowShape;
    shades?: boolean;
    bezelMat?: MaterialKey;
    cornerRatio?: number;
    /** Optional list of `[uMin, uMax]` spans (e.g. overwing emergency exits) where cabin windows are omitted. */
    excludeU?: ReadonlyArray<readonly [number, number]>;
  } = {}
): void {
  const {
    shape = oval ? 'squircle' : 'rounded-rect',
    shades = oval,
    bezelMat = 'air_alu_polished',
    cornerRatio = shape === 'porthole' ? 0.96 : shape === 'oval' ? 0.94 : shape === 'squircle' ? 0.90 : 0.62,
    excludeU,
  } = opts;
  const hw = wZ * 0.5;
  const hh = hY * 0.5;
  const cornerR = Math.min(hw, hh) * cornerRatio;
  const loop = roundedRectLoop2D(hw, hh, cornerR, 10, 2); // 48 smooth vertices -> silky curved pressurized windows!
  const rng = createRng(brokenSeed + 303);

  for (const side of [-1, 1] as const) {
    for (let i = 0; i < count; i++) {
      const u = lerp(u0, u1, (i + 0.5) / count);
      if (excludeU && excludeU.some(([ea, eb]) => u >= ea && u <= eb)) continue;
      if (evalDamageSDF(u, vPos, side, zones) < 0.16) continue;
      const shattered = brokenSeed > 0 && rng() < 0.14;
      const shadeFrac = shades && !shattered && rng() < 0.24 ? lerp(0.18, 0.58, rng()) : 0;
      const sp = makeSurfacePatchHelper(b, ev, u, vPos, side);

      // 1. Flush curved outer surround seam + slightly raised machined bezel lip
      const rOuter = sp.mapLoop(loop, 1.18, 1.16, 0.010);
      const rLip = sp.mapLoop(loop, 1.04, 1.03, 0.028);
      const rGlass = sp.mapLoop(loop, 0.86, 0.86, 0.015);

      sp.ringBand('air_rubber_seal', rOuter, rLip);
      // 2. Angled beveled metallic inner jamb reveal (catches crisp highlight matching 737 MAX ref!)
      sp.ringBand(bezelMat, rLip, rGlass);
      // 3. Curved smooth-shaded recessed dark glass pane (analytical fuselage normals -> zero radial faceting!)
      const paneMat = shattered ? 'interior_void' : glassMat;
      const rGlassN = sp.mapLoopN(loop, 0.86, 0.86, 0.015);
      const rMidN = sp.mapLoopN(loop, 0.44, 0.44, 0.016);
      sp.ringBandSmooth(paneMat, rGlassN, rMidN);
      sp.fillFanSmooth(paneMat, sp.ptN(0, 0, 0.016), rMidN);

      // 4. Optional pulled-down off-white inner cabin window shade tucked cleanly inside the top half!
      if (shadeFrac > 0) {
        const yCut = hh * 0.84 * (1 - 2 * shadeFrac);
        const shadePts = loop
          .map(([x, y]): [number, number] => [x * 0.83, Math.max(yCut, y * 0.83)])
          .filter(([, y], idx, arr) => y > yCut + 1e-4 || arr[(idx + 1) % arr.length][1] > yCut + 1e-4 || arr[(idx + arr.length - 1) % arr.length][1] > yCut + 1e-4);
        if (shadePts.length >= 3) {
          const sRing = shadePts.map(([x, y]) => sp.pt(x, y, 0.019));
          const sCenter = sp.pt(0, (hh * 0.82 + yCut) * 0.5, 0.019);
          sp.fillFan('air_window_shade', sCenter, sRing);
        }
      } else if (shattered) {
        // Tiny jagged glass corner shard
        sp.triOut(glassMat, rGlass[1], rGlass[4], rMidN[2].p);
      }
    }
  }
}

export type CabinDoorStyle = 'plug' | 'overwing' | 'cargo';

/** Realistic fuselage-conforming curved rounded-rectangle passenger plug door / overwing exit / C-47 cargo door!
 *  Every vertex projects onto the true curved fuselage manifold (ZERO flat corners poking out!), with generous
 *  pressurized fillet corners, crisp recessed rubber pressure-seal groove, curved multi-ring skin, recessed
 *  rounded-rect viewing porthole, chrome pull-out handle pocket, assist indicator & twin stainless hinges!
 */
export function addCabinDoor(
  b: MeshBatcher,
  ev: FuselageEvaluator,
  zones: readonly DamageZone[],
  u: number,
  vCenter: number,
  side: 1 | -1,
  wZ: number,
  hY: number,
  pal: AircraftPalette,
  opts: {
    doorStyle?: CabinDoorStyle;
    /** Optional corner fillet ratio (default 0.44 of halfW, clamped for tall doors — matches 737 MAX ref!). */
    cornerRatio?: number;
  } = {}
): void {
  if (evalDamageSDF(u, vCenter, side, zones) < 0.22) return;
  const { doorStyle = hY < 1.25 && wZ < 0.72 ? 'overwing' : 'plug', cornerRatio = doorStyle === 'cargo' ? 0.28 : 0.54 } = opts;
  const hw = wZ * 0.5;
  const hh = hY * 0.5;
  const cornerR = Math.min(hw * cornerRatio, hh * 0.30);
  const loop = roundedRectLoop2D(hw, hh, cornerR, 12, 6); // 72 smooth vertices -> silk-smooth rounded pressurized plug doors!
  const sp = makeSurfacePatchHelper(b, ev, u, vCenter, side);

  // 1. Subtle flush outer doubler bezel + crisp recessed dark rubber pressure-seal groove (matches 737 MAX ref!)
  const rDoubler = sp.mapLoop(loop, 1.06, 1.03, 0.012);
  const rSeam = sp.mapLoop(loop, 1.018, 1.010, 0.022);
  const rEdge = sp.mapLoop(loop, 0.992, 0.994, 0.026);

  sp.ringBand(pal.dull, rDoubler, rSeam);
  sp.ringBand('air_rubber_seal', rSeam, rEdge);
  b.addTube('air_rubber_seal', [...rSeam, rSeam[0].clone()], 0.011, 5, false, false);

  // 2. Smoothly curved 3-ring rounded-rectangle aluminum plug door skin with analytical fuselage normals (100% silk-smooth!)
  const rEdgeN = sp.mapLoopN(loop, 0.992, 0.994, 0.026);
  const rMidAN = sp.mapLoopN(loop, 0.66, 0.66, 0.027);
  const rMidBN = sp.mapLoopN(loop, 0.33, 0.33, 0.028);
  sp.ringBandSmooth(pal.panel, rEdgeN, rMidAN);
  sp.ringBandSmooth(pal.panel, rMidAN, rMidBN);
  sp.fillFanSmooth(pal.panel, sp.ptN(0, 0, 0.028), rMidBN);

  // 3. Recessed rounded-rectangle viewing porthole(s) hugging the curved door skin!
  const addDoorWindow = (ox: number, oy: number, ww: number, wh: number) => {
    const wLoop = roundedRectLoop2D(ww * 0.5, wh * 0.5, Math.min(ww, wh) * 0.44, 10, 2);
    const wOut = sp.mapLoop(wLoop, 1.24, 1.20, 0.030, ox, oy);
    const wLip = sp.mapLoop(wLoop, 1.05, 1.04, 0.042, ox, oy);
    const wIn = sp.mapLoop(wLoop, 0.84, 0.84, 0.032, ox, oy);
    const wC = sp.pt(ox, oy, 0.032);
    sp.ringBand('air_rubber_seal', wOut, wLip);
    sp.ringBand(pal.polished, wLip, wIn);
    sp.fillFan('air_cockpit_glass', wC, wIn);
  };

  if (doorStyle === 'cargo') {
    // C-47 double paratroop door: crisp curved center vertical split seam + twin rounded-rect windows!
    const splitPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 10; s++) splitPts.push(sp.pt(0, lerp(-hh * 0.98, hh * 0.98, s / 10), 0.032));
    b.addTube('air_rubber_seal', splitPts, 0.011, 5, true, true);
    addDoorWindow(-wZ * 0.22, hY * 0.16, wZ * 0.26, hY * 0.24);
    addDoorWindow(wZ * 0.22, hY * 0.16, wZ * 0.26, hY * 0.24);
  } else if (doorStyle === 'overwing') {
    // Sleek compact overwing emergency exit: vertically aligned with cabin window line (oy = 0) + small top pull latch
    addDoorWindow(0, 0.0, wZ * 0.54, hY * 0.37);
    const hLoop = roundedRectLoop2D(wZ * 0.12, hY * 0.038, 0.016, 2);
    sp.fillFan('air_alu_dark', sp.pt(0, hY * 0.38, 0.033), sp.mapLoop(hLoop, 1, 1, 0.033, 0, hY * 0.38));
    sp.fillFan(pal.polished, sp.pt(0, hY * 0.38, 0.038), sp.mapLoop(hLoop, 0.65, 0.50, 0.038, 0, hY * 0.38));
  } else {
    // Main L1/L2/R1/R2 passenger boarding plug door: centered rounded squircle porthole + recessed handle pocket + hinges!
    addDoorWindow(0, hY * 0.24, Math.min(0.32, wZ * 0.38), Math.min(0.40, hY * 0.23));
    const hx = -wZ * 0.27;
    const hy = -hY * 0.04;
    const hLoop = roundedRectLoop2D(wZ * 0.085, hY * 0.082, 0.026, 2);
    const hOut = sp.mapLoop(hLoop, 1.18, 1.14, 0.031, hx, hy);
    const hIn = sp.mapLoop(hLoop, 0.96, 0.96, 0.036, hx, hy);
    sp.ringBand(pal.seam, hOut, hIn);
    sp.fillFan('air_alu_dark', sp.pt(hx, hy, 0.036), hIn);
    // Satin-chrome pull-out T-bar lever + tiny push-button latch
    const leverPts = [sp.pt(hx, hy - hY * 0.055, 0.043), sp.pt(hx, hy + hY * 0.055, 0.043)];
    b.addTube(pal.polished, leverPts, 0.018, 6, true, true);
    const btnPt = sp.pt(hx, hy + hY * 0.095, 0.037);
    b.addSphere('air_beacon_red', 0.018, 6, 5, btnPt.x, btnPt.y, btnPt.z);
    // Twin curved stainless hinge knuckles along forward (+dx) door edge + sleek top/bottom assist-bar marks
    for (const ky of [-0.28, 0.28]) {
      const k0 = sp.pt(hw * 0.92, hY * ky - 0.045, 0.033);
      const k1 = sp.pt(hw * 0.92, hY * ky + 0.045, 0.033);
      b.addTube(pal.polished, [k0, k1], 0.016, 6, true, true);
    }
    // Subtle rounded hinge-flap accent band at very top & bottom of 737 plug door
    for (const fy of [-0.42, 0.42]) {
      const fPts: THREE.Vector3[] = [];
      for (let s = 0; s <= 4; s++) fPts.push(sp.pt(lerp(-hw * 0.56, hw * 0.56, s / 4), hY * fy, 0.031));
      b.addTube('air_alu_seam', fPts, 0.008, 4, true, true);
    }
  }
}

/** Adds sleek external airframe micro-details: pitot probes, AOA vanes, VHF blade antennas, SATCOM dome, beacon & APU! */
export function addAirframeAvionics(
  b: MeshBatcher,
  ev: FuselageEvaluator,
  zones: readonly DamageZone[],
  pal: AircraftPalette,
  opts: { pitotU?: number; vhfUs?: number[]; satcomU?: number | null; beaconU?: number | null; apu?: boolean } = {}
): void {
  const { pitotU = 0.89, vhfUs = [], satcomU = null, beaconU = null, apu = false } = opts;
  // Twin L-shaped pitot tubes + AOA vane + TAT probe on both sides of nose (Boeing 737 ref!)
  for (const side of [-1, 1] as const) {
    if (evalDamageSDF(pitotU, 0.50, side, zones) > 0.2) {
      for (const dv of [0.46, 0.52]) {
        const p = ev.evalPt(pitotU, dv, side);
        b.addBox(pal.dull, 0.02, 0.055, 0.09, p.x + side * 0.01, p.y, p.z);
        b.addTube(pal.polished, [v3(p.x + side * 0.01, p.y, p.z), v3(p.x + side * 0.14, p.y, p.z), v3(p.x + side * 0.14, p.y, p.z + 0.24)], 0.011, 4, true, true);
      }
      // Small black TAT/AOA probe vane
      const pa = ev.evalPt(pitotU + 0.012, 0.41, side);
      b.addCylinder('air_gunmetal', 0.036, 0.042, 0.06, 6, pa.x + side * 0.02, pa.y, pa.z);
    }
  }
  // Sleek swept tapered airfoil VHF shark-fin blade antennas (NOT blocky flat boxes!)
  for (const vu of vhfUs) {
    if (inRaceTunnelCore(vu, zones, 1.05)) continue;
    const p = ev.evalPt(vu, 1.0, 1);
    addKarmanFairing(b, v3(0, p.y - 0.005, p.z - 0.04), 0.055, 0.045, 0.48, pal.dull);
    addTailFin(b, v3(0, p.y - 0.02, p.z), 0.36, 0.40, 0.14, -0.22, pal.skinA, pal.dull, {
      dorsalFillet: false,
      roundedTip: true,
      hasRudder: false,
    });
  }
  // Sleek smooth 20x12 dorsal SATCOM Wi-Fi radome hump
  if (satcomU && !inRaceTunnelCore(satcomU, zones, 1.1)) {
    const p = ev.evalPt(satcomU, 1.0, 1);
    addKarmanFairing(b, v3(0, p.y + 0.02, p.z), 0.56, 0.48, 2.85, pal.skinA);
  }
  // Dorsal red anti-collision beacon dome on flush machined collar
  if (beaconU && !inRaceTunnelCore(beaconU, zones, 1.05)) {
    const p = ev.evalPt(beaconU, 1.0, 1);
    b.addCylinder(pal.polished, 0.08, 0.11, 0.04, 14, 0, p.y + 0.015, p.z);
    b.addSphere('air_beacon_red', 0.068, 14, 10, 0, p.y + 0.055, p.z);
  }
  // Metallic APU exhaust pipe sticking out of tailcone tip
  if (apu) {
    const pt = ev.sampleStation(0.0);
    b.pushTransform([0, pt.cy, pt.z - 0.16], [Math.PI * 0.5, 0, 0]);
    b.addCylinder('air_exhaust_hot', Math.max(0.14, pt.rx * 0.85), Math.max(0.16, pt.rx * 0.95), 0.42, 12);
    b.addCylinder('interior_void', Math.max(0.11, pt.rx * 0.68), Math.max(0.11, pt.rx * 0.68), 0.46, 10);
    b.popMatrix();
  }
}

export function addRoundel(b: MeshBatcher, pos: THREE.Vector3, rot: [number, number, number], r: number): void {
  b.pushTransform([pos.x, pos.y, pos.z], rot);
  b.addCylinder('air_roundel_blue', r, r, 0.02, 20, 0, 0, 0);
  b.addCylinder('air_white', r * 0.64, r * 0.64, 0.028, 18, 0, 0.004, 0);
  b.addCylinder('air_roundel_red', r * 0.30, r * 0.30, 0.036, 14, 0, 0.008, 0);
  b.popMatrix();
}

export function addDanglingCable(
  b: MeshBatcher,
  a: THREE.Vector3,
  c: THREE.Vector3,
  sag: number,
  radius = 0.022,
  mat: MaterialKey = 'steel_cable'
): void {
  b.addTube(mat, catenaryPoints(a, c, sag, 8), radius, 4, true, true);
}

/** Individual contoured airline seats (angled backrest, headrest bolster, armrest dividers & floor rails!). */
export function addCabinSeats(
  b: MeshBatcher,
  ev: FuselageEvaluator,
  zones: readonly DamageZone[],
  u0: number,
  u1: number,
  floorV: number,
  rows: number,
  seatMat: MaterialKey,
  frameMat: MaterialKey,
  perSide = 2
): void {
  const rng = createRng(808);
  for (let i = 0; i < rows; i++) {
    const u = lerp(u0, u1, (i + 0.5) / rows);
    if (inRaceTunnelCore(u, zones, 0.96)) continue;
    // Only emit seats visible near a breach (keeps triangles super lean!)
    let near = false;
    for (const z of zones) {
      if (Math.abs(u - z.u) < z.ru * 2.2) { near = true; break; }
    }
    if (!near && i > 1 && i < rows - 2) continue;
    const edge = ev.evalPt(u, floorV, 1);
    const maxW = Math.abs(edge.x) * 0.84;
    if (maxW < 0.72) continue;
    const aisle = 0.32;
    const seatW = (maxW - aisle) / perSide;
    for (const side of [-1, 1] as const) {
      for (let s = 0; s < perSide; s++) {
        const sx = side * (aisle + seatW * (s + 0.5));
        const tilt = (rng() - 0.5) * 0.08;
        b.pushTransform([sx, edge.y + 0.36, edge.z], [0, tilt, 0]);
        b.addBox(seatMat, seatW * 0.88, 0.13, 0.44);
        b.pushTransform([0, 0.34, -0.18], [-0.18, 0, 0]);
        b.addBox(seatMat, seatW * 0.86, 0.58, 0.11);
        b.addBox('air_alu_panel', seatW * 0.62, 0.15, 0.04, 0, 0.22, 0.06); // headrest antimacassar!
        b.popMatrix();
        b.addBox(frameMat, 0.04, 0.28, 0.06, -seatW * 0.36, -0.20, 0);
        b.addBox(frameMat, 0.04, 0.28, 0.06, seatW * 0.36, -0.20, 0);
        b.addBox('air_alu_dark', 0.04, 0.05, 0.38, seatW * 0.44, 0.16, -0.02); // armrest
        b.popMatrix();
      }
    }
  }
}

/** Legacy helper kept as a thin surface-aligned decal pane if needed. */
export function addSurfaceWindshield(
  b: MeshBatcher,
  evalPt: (u: number, v: number, side: 1 | -1) => Vec3,
  panes: Array<{ u: number; v: number; w: number; h: number }>,
  glassMat: MaterialKey = 'air_cockpit_glass',
  frameMat: MaterialKey = 'air_alu_dark',
  outOffset = 0.03
): void {
  const m = new THREE.Matrix4();
  const euler = new THREE.Euler();
  for (const side of [-1, 1] as const) {
    for (const pn of panes) {
      const p = evalPt(pn.u, pn.v, side);
      const pu = evalPt(clamp(pn.u + 0.012, 0, 1), pn.v, side);
      const pv = evalPt(pn.u, clamp(pn.v + 0.025, 0, 1), side);
      const tu = v3(pu.x - p.x, pu.y - p.y, pu.z - p.z).normalize();
      const tv = v3(pv.x - p.x, pv.y - p.y, pv.z - p.z).normalize();
      const outN = new THREE.Vector3().crossVectors(tu, tv);
      if (side > 0) outN.negate();
      outN.normalize();
      const up = tv.clone().addScaledVector(outN, -tv.dot(outN)).normalize();
      const right = new THREE.Vector3().crossVectors(up, outN).normalize();
      m.makeBasis(right, up, outN);
      euler.setFromRotationMatrix(m);
      b.pushTransform([p.x + outN.x * outOffset, p.y + outN.y * outOffset, p.z + outN.z * outOffset], [euler.x, euler.y, euler.z]);
      b.addBox(frameMat, pn.w + 0.07, pn.h + 0.07, 0.03);
      b.addBox(glassMat, pn.w, pn.h, 0.05);
      b.popMatrix();
    }
  }
}

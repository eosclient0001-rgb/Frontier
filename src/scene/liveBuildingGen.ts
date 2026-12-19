// Frontier v16 — Real-Time Interactive Browser Building Generator & Live Blast Sandbox
// Lets the user customize ANY of the 12 reference facades, floor count (3–14), width/depth bays,
// seed, and state (`completed`, `construction`, `fractured`) live in the browser!
// Mirrors our C++20 fracture pipeline:
//   1. Builds a complete modular building (proper ground floor, RC frame, chosen facade, roof).
//   2. Enforces strict rebar rule: ZERO rebar when completed; protruding rebar starter cages on
//      active construction tops; bent exposed rebar ONLY along fractured blast-cut seams.
//   3. For `fractured`: builds a real noisy UV sphere (3D value-fBM + ridged noise), boolean-splits
//      intersecting structural/facade convex blocks, shatters the explosion piece into angular
//      tumbling chunks, previews the noisy UV sphere, and runs live rigid-body collapse physics!

import * as THREE from 'three';
import { MeshBatcher } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import type {
  AnimatedRig,
  BuildingController,
  BuildingGenConfig,
  CameraPreset,
  FacadeStyleId,
} from './types';

function hash3(ix: number, iy: number, iz: number, seed: number): number {
  let h = (seed ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(iz, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function makeRng(seed: number): () => number {
  let s = (seed | 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fbmRidged(x: number, y: number, z: number, seed: number): number {
  const noise3 = (px: number, py: number, pz: number, sd: number) => {
    const ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz);
    const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
    const fx = f(px - ix), fy = f(py - iy), fz = f(pz - iz);
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const c00 = lerp(hash3(ix, iy, iz, sd), hash3(ix + 1, iy, iz, sd), fx);
    const c10 = lerp(hash3(ix, iy + 1, iz, sd), hash3(ix + 1, iy + 1, iz, sd), fx);
    const c01 = lerp(hash3(ix, iy, iz + 1, sd), hash3(ix + 1, iy, iz + 1, sd), fx);
    const c11 = lerp(hash3(ix, iy + 1, iz + 1, sd), hash3(ix + 1, iy + 1, iz + 1, sd), fx);
    return lerp(lerp(c00, c10, fy), lerp(c01, c11, fy), fz) * 2 - 1;
  };
  let sum = 0, amp = 0.56, freq = 1, norm = 0;
  for (let i = 0; i < 3; i++) {
    const n = noise3(x * freq, y * freq, z * freq, seed + i * 7919);
    sum += amp * (0.55 * n + 0.45 * ((1 - Math.abs(n)) * 2 - 1));
    norm += amp; amp *= 0.5; freq *= 2.07;
  }
  return sum / norm;
}

interface FacadePalette {
  main: MaterialKey;
  alt: MaterialKey;
  accent: MaterialKey;
  podium: MaterialKey;
  frame: MaterialKey;
}

function paletteFor(f: FacadeStyleId): FacadePalette {
  switch (f) {
    case 'terracotta_fluted':  return { main: 'bldg_terra_salmon',    alt: 'bldg_terra_deep',      accent: 'bldg_terra_deep',     podium: 'bldg_terra_deep',     frame: 'bldg_frame_dark' };
    case 'amber_stagger':      return { main: 'bldg_stucco_white',    alt: 'bldg_amber_ochre',     accent: 'bldg_spandrel_brown', podium: 'bldg_stucco_white',   frame: 'bldg_frame_dark' };
    case 'limestone_bronze':   return { main: 'bldg_limestone_cream', alt: 'bldg_bronze_anodized', accent: 'bldg_bronze_dark',    podium: 'bldg_limestone_cream',frame: 'bldg_bronze_dark' };
    case 'curtain_terracotta': return { main: 'bldg_terra_fin',       alt: 'bldg_terra_fin_lit',   accent: 'bldg_frame_dark',     podium: 'bldg_slate_podium',   frame: 'bldg_frame_dark' };
    case 'sawtooth_timber':    return { main: 'bldg_timber_warm',     alt: 'bldg_wall_charcoal',   accent: 'bldg_timber_rib',     podium: 'bldg_wall_charcoal',  frame: 'bldg_frame_dark' };
    case 'cobalt_checker':     return { main: 'bldg_blue_cobalt',     alt: 'bldg_blue_sky',        accent: 'bldg_blind_alu',      podium: 'bldg_concrete_light', frame: 'bldg_frame_dark' };
    case 'charcoal_cyan':      return { main: 'bldg_charcoal_brick',  alt: 'bldg_cyan_reveal',     accent: 'bldg_charcoal_band',  podium: 'bldg_charcoal_band',  frame: 'bldg_frame_dark' };
    case 'emerald_cantilever': return { main: 'bldg_emerald_panel',   alt: 'bldg_emerald_deep',    accent: 'bldg_glass_balustrade',podium: 'bldg_emerald_deep',  frame: 'bldg_frame_dark' };
    case 'copper_origami':     return { main: 'bldg_copper_rose',     alt: 'bldg_copper_rib',      accent: 'bldg_copper_shadow',  podium: 'bldg_copper_shadow',  frame: 'bldg_copper_shadow' };
    case 'limestone_wave':     return { main: 'bldg_sandstone_warm',  alt: 'bldg_sandstone_shade', accent: 'bldg_sandstone_shade',podium: 'bldg_sandstone_shade',frame: 'bldg_frame_dark' };
    case 'white_diamond':      return { main: 'bldg_precast_white',   alt: 'bldg_precast_shade',   accent: 'bldg_perf_dark',      podium: 'bldg_precast_shade',  frame: 'bldg_frame_dark' };
    case 'origami_white':      return { main: 'bldg_origami_white',   alt: 'bldg_walnut_louver',   accent: 'bldg_precast_shade',  podium: 'bldg_travertine',     frame: 'bldg_frame_dark' };
  }
}

interface BoxElem {
  mat: MaterialKey;
  x: number; y: number; z: number;
  w: number; h: number; d: number;
  yaw?: number;
  structural?: boolean;
  rebar?: boolean;
  glass?: boolean;
  fracMat?: MaterialKey;
}

interface LiveShard {
  mesh: THREE.Mesh;
  pos0: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  vel0: THREE.Vector3;
  angVel: THREE.Vector3;
  angVel0: THREE.Vector3;
  boundR: number;
  sleeping: boolean;
}

function addBoxWorld(mb: MeshBatcher, e: BoxElem): void {
  const yaw = e.yaw ?? 0;
  if (Math.abs(yaw) < 1e-5) {
    mb.addBox(e.mat, e.w, e.h, e.d, e.x, e.y, e.z);
  } else {
    mb.pushTransform([e.x, e.y, e.z], [0, yaw, 0], [1, 1, 1]);
    mb.addBox(e.mat, e.w, e.h, e.d, 0, 0, 0);
    mb.popMatrix();
  }
}

export function buildLiveGeneratedBuilding(
  cfg: BuildingGenConfig,
  mats: MaterialLibrary,
  _fxGroup: THREE.Group,
  showBlastSphereInit = false
): { group: THREE.Group; animated: AnimatedRig[]; controller: BuildingController; cameras: CameraPreset[]; shadowFrustum: number; plinthRadius: number } {
  const rng = makeRng(cfg.seed * 97 + 13);
  const bayW = 3.2, bayD = 3.2;
  const W = cfg.baysX * bayW;
  const D = cfg.baysZ * bayD;
  const groundH = 4.4, floorH = 3.25, slabT = 0.28, colW = 0.56;
  const isConst = cfg.state === 'construction';
  const isFrac = cfg.state === 'fractured';
  const builtFloors = isConst ? Math.max(3, Math.round(cfg.floors * Math.max(0.38, Math.min(0.96, cfg.progress)))) : cfg.floors;
  const cladTop = isConst ? Math.max(0, builtFloors - 4) : cfg.floors - 1;
  const infillTop = isConst ? Math.max(cladTop, builtFloors - 3) : cfg.floors - 1;
  const floorY = (f: number) => (f === 0 ? 0 : groundH + (f - 1) * floorH);
  const topY = floorY(cfg.floors);
  const pal = paletteFor(cfg.facade);

  const elems: BoxElem[] = [];
  const push = (e: BoxElem) => elems.push(e);

  // RC Floor Slabs (subdivided per bay for clean noisy-UV-sphere fracture!)
  for (let f = 0; f <= builtFloors; f++) {
    const y = floorY(f);
    const t = f === 0 ? 0.36 : slabT;
    const cy = f === 0 ? t * 0.5 : y - t * 0.5;
    const sm: MaterialKey = f === 0 ? 'bldg_interior_floor' : (isConst && f >= builtFloors - 1 ? 'bldg_concrete_raw' : 'bldg_concrete_slab');
    for (let ix = 0; ix < cfg.baysX; ix++) {
      for (let iz = 0; iz < cfg.baysZ; iz++) {
        push({ mat: sm, x: -W * 0.5 + (ix + 0.5) * bayW, y: cy, z: -D * 0.5 + (iz + 0.5) * bayD, w: bayW + 0.01, h: t, d: bayD + 0.01, structural: true, rebar: isFrac });
      }
    }
  }

  // RC Columns (segmented into 2 halves when fracturing)
  for (let f = 0; f < builtFloors; f++) {
    const y0 = floorY(f);
    const fh = f === 0 ? groundH : floorH;
    const cw = f === 0 ? colW * 1.15 : colW;
    for (let ix = 0; ix <= cfg.baysX; ix++) {
      const cx = Math.max(-W * 0.5 + cw * 0.5, Math.min(W * 0.5 - cw * 0.5, -W * 0.5 + ix * bayW));
      for (let iz = 0; iz <= cfg.baysZ; iz++) {
        if (ix > 0 && ix < cfg.baysX && iz > 0 && iz < cfg.baysZ && (ix % 2 !== 0 || iz % 2 !== 0)) continue;
        const cz = Math.max(-D * 0.5 + cw * 0.5, Math.min(D * 0.5 - cw * 0.5, -D * 0.5 + iz * bayD));
        const cm: MaterialKey = (!isConst && f === 0 && (ix === 0 || ix === cfg.baysX || iz === 0 || iz === cfg.baysZ)) ? pal.podium : 'bldg_concrete_raw';
        const segs = isFrac ? 2 : 1;
        for (let s = 0; s < segs; s++) {
          push({ mat: cm, x: cx, y: y0 + (s + 0.5) * (fh / segs), z: cz, w: cw, h: fh / segs, d: cw, structural: true, rebar: isFrac });
        }
      }
    }
  }

  // Central Shear-Wall Core
  const coreW = Math.max(2.6, Math.min(5.2, W * 0.28));
  const coreD = Math.max(2.4, Math.min(4.6, D * 0.28));
  for (let f = 0; f < builtFloors; f++) {
    const y0 = floorY(f);
    const fh = f === 0 ? groundH : floorH;
    const cy = y0 + fh * 0.5;
    push({ mat: 'bldg_concrete_dark', x: 0, y: cy, z: -coreD * 0.5, w: coreW, h: fh, d: 0.34, structural: true, rebar: isFrac });
    push({ mat: 'bldg_concrete_dark', x: -coreW * 0.5, y: cy, z: 0, w: 0.34, h: fh, d: coreD, structural: true, rebar: isFrac });
    push({ mat: 'bldg_concrete_dark', x: coreW * 0.5, y: cy, z: 0, w: 0.34, h: fh, d: coreD, structural: true, rebar: isFrac });
  }

  // Proper Ground Floor (storefront glazing, recessed double-door lobby, canopy, fascia, warm interior light)
  if (!isConst || cfg.progress >= 0.56) {
    const fasciaH = 0.74;
    const openH = groundH - fasciaH - 0.36;
    const openY = 0.36 + openH * 0.5;
    push({ mat: pal.podium, x: 0, y: groundH - fasciaH * 0.5, z: D * 0.5 + 0.06, w: W + 0.3, h: fasciaH, d: 0.4 });
    push({ mat: pal.podium, x: 0, y: groundH - fasciaH * 0.5, z: -D * 0.5 - 0.06, w: W + 0.3, h: fasciaH, d: 0.4 });
    push({ mat: pal.podium, x: W * 0.5 + 0.06, y: groundH - fasciaH * 0.5, z: 0, w: 0.4, h: fasciaH, d: D + 0.3 });
    push({ mat: pal.podium, x: -W * 0.5 - 0.06, y: groundH - fasciaH * 0.5, z: 0, w: 0.4, h: fasciaH, d: D + 0.3 });
    const entryBay = Math.floor(cfg.baysX / 2);
    const awnMat: MaterialKey = cfg.facade === 'amber_stagger' ? 'bldg_awning_burgundy' : cfg.facade === 'terracotta_fluted' ? 'bldg_awning_forest' : 'bldg_wall_charcoal';
    // Stepped granite plinth water-table + brass reveal trim on front piers
    for (let ix = 0; ix <= cfg.baysX; ix++) {
      const px = Math.max(-W * 0.5 + 0.35, Math.min(W * 0.5 - 0.35, -W * 0.5 + ix * bayW));
      push({ mat: 'bldg_granite_plinth', x: px, y: 0.34, z: D * 0.5 + 0.10, w: colW * 1.4, h: 0.68, d: 0.50 });
      push({ mat: 'bldg_brass_warm', x: px, y: 0.70, z: D * 0.5 + 0.12, w: colW * 1.46, h: 0.05, d: 0.54 });
      push({ mat: 'bldg_light_warm', x: px, y: 2.38, z: D * 0.5 + 0.28, w: 0.12, h: 0.28, d: 0.10 });
    }
    for (let b = 0; b < cfg.baysX; b++) {
      const bx = -W * 0.5 + (b + 0.5) * bayW;
      const ww = bayW - colW * 1.15;
      if (b === entryBay) {
        // Deep recessed glazed vestibule + brass portal surround + marquee canopy w/ tie-rods + 2-tier steps
        push({ mat: 'bldg_glass_lobby', x: bx, y: openY, z: D * 0.5 - 0.88, w: ww, h: openH, d: 0.05, glass: true });
        push({ mat: 'bldg_brass_warm', x: bx, y: groundH - fasciaH - 0.10, z: D * 0.5 + 0.14, w: ww + 0.22, h: 0.20, d: 0.34 });
        push({ mat: 'bldg_frame_dark', x: bx, y: groundH - fasciaH - 0.05, z: D * 0.5 + 0.96, w: bayW * 1.32, h: 0.20, d: 1.85 });
        push({ mat: 'bldg_brass_warm', x: bx, y: groundH - fasciaH - 0.14, z: D * 0.5 + 1.86, w: bayW * 1.36, h: 0.06, d: 0.06 });
        push({ mat: 'bldg_light_warm', x: bx, y: groundH - fasciaH - 0.16, z: D * 0.5 + 0.92, w: bayW * 0.92, h: 0.04, d: 0.22 });
        push({ mat: 'bldg_granite_plinth', x: bx, y: 0.25, z: D * 0.5 + 0.10, w: bayW * 1.18, h: 0.18, d: 0.88 });
        push({ mat: 'bldg_curb_light', x: bx, y: 0.085, z: D * 0.5 + 0.36, w: bayW * 1.32, h: 0.17, d: 1.32 });
      } else {
        // Granite bulkhead dado + projecting sill + recessed storefront glazing + sloped retail awning canopy
        push({ mat: 'bldg_granite_plinth', x: bx, y: 0.65, z: D * 0.5 - 0.18, w: ww, h: 0.62, d: 0.30 });
        push({ mat: 'bldg_curb_light', x: bx, y: 0.98, z: D * 0.5 - 0.14, w: ww + 0.10, h: 0.08, d: 0.40 });
        push({ mat: 'bldg_glass_lobby', x: bx, y: 1.02 + (openH - 0.68) * 0.5, z: D * 0.5 - 0.24, w: ww, h: openH - 0.68, d: 0.05, glass: true });
        push({ mat: awnMat, x: bx, y: groundH - fasciaH - 0.58, z: D * 0.5 + 0.62, w: ww + 0.08, h: 0.24, d: 1.12 });
      }
      push({ mat: b === entryBay ? 'bldg_hvac_grey' : pal.podium, x: bx, y: openY, z: -D * 0.5 + 0.08, w: ww, h: openH, d: 0.22 });
    }
    push({ mat: 'bldg_light_warm', x: 0, y: groundH - slabT - 0.05, z: D * 0.5 - 1.35, w: W * 0.62, h: 0.08, d: 0.36 });
  }

  // Upper-Floor Facades (all 12 distinct architectural styles across 4 sides!)
  const blues: MaterialKey[] = ['bldg_blue_cobalt', 'bldg_blue_cornflower', 'bldg_blue_sky', 'bldg_blue_ice'];
  const emitSide = (ox: number, oz: number, yaw: number, nb: number, bw: number, f: number) => {
    const cy = floorY(f);
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const localToWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      ox + lx * cosY + lz * sinY,
      cy + ly,
      oz - lx * sinY + lz * cosY,
    ];
    for (let b = 0; b < nb; b++) {
      const bx = -(nb * bw) * 0.5 + (b + 0.5) * bw;
      if (f <= cladTop) {
        const odd = f % 2 === 1;
        const winH = floorH - slabT;
        const gMat: MaterialKey = ((b + f * 3 + cfg.seed) % 5 === 0) ? 'bldg_glass_warm' : 'bldg_glass_curtain';
        // Top spandrel band
        {
          const [wx, wy, wz] = localToWorld(bx, floorH - slabT * 0.65, 0.14);
          push({ mat: cfg.facade === 'curtain_terracotta' ? 'bldg_frame_dark' : pal.main, x: wx, y: wy, z: wz, w: bw - 0.03, h: slabT + 0.12, d: 0.36, yaw, fracMat: 'bldg_concrete_broken' });
        }
        // Distinctive signature sculptural pier/accent per facade style
        const shift = (cfg.facade === 'amber_stagger' || cfg.facade === 'emerald_cantilever' || cfg.facade === 'copper_origami' || cfg.facade === 'white_diamond') ? (odd ? 0.24 : -0.24) * bw : -bw * 0.32;
        const pw = bw * (cfg.facade === 'cobalt_checker' ? 0.66 : cfg.facade === 'limestone_bronze' ? 0.36 : 0.38);
        const pierMat: MaterialKey = cfg.facade === 'cobalt_checker' ? blues[(b * 3 + f) % 4] : pal.main;
        const pierDepth = (cfg.facade === 'sawtooth_timber' || cfg.facade === 'copper_origami' || cfg.facade === 'white_diamond' || cfg.facade === 'emerald_cantilever')
          ? (odd ? 0.58 : 0.38)
          : (cfg.facade === 'limestone_wave' ? 0.38 + 0.22 * Math.sin(cy * 0.52 + b * 0.9) : 0.36);
        {
          const [wx, wy, wz] = localToWorld(bx + shift, winH * 0.5, pierDepth * 0.42);
          push({ mat: pierMat, x: wx, y: wy, z: wz, w: pw, h: winH, d: pierDepth, yaw, fracMat: 'bldg_concrete_broken' });
        }
        // Secondary signature accent panel (bronze shutter, amber panel + uplight, cyan reveal, walnut louver, ribbed copper, lit terracotta fin)
        const ax = bx - shift * 0.85;
        const aw = cfg.facade === 'limestone_bronze' ? bw * (0.1 + 0.22 * (f / Math.max(1, cfg.floors - 1))) : bw * 0.24;
        {
          const [wx, wy, wz] = localToWorld(ax, winH * 0.5, 0.08);
          push({ mat: pal.alt, x: wx, y: wy, z: wz, w: aw, h: winH - 0.08, d: 0.20, yaw });
        }
        if (cfg.facade === 'amber_stagger' || cfg.facade === 'emerald_cantilever' || cfg.facade === 'sawtooth_timber') {
          const [wx, wy, wz] = localToWorld(cfg.facade === 'emerald_cantilever' ? bx + shift : ax, 0.08, 0.26);
          push({ mat: 'bldg_light_uplight', x: wx, y: wy, z: wz, w: aw * 0.8, h: 0.06, d: 0.08, yaw });
        }
        // Recessed framed glazing
        {
          const [wx, wy, wz] = localToWorld(bx, winH * 0.5, -0.04);
          push({ mat: gMat, x: wx, y: wy, z: wz, w: bw * 0.82, h: winH - 0.12, d: 0.04, yaw, glass: true });
          push({ mat: pal.frame, x: wx, y: wy, z: wz, w: 0.07, h: winH, d: 0.14, yaw });
        }
      } else if (isConst && f <= infillTop) {
        const fh = floorH - slabT;
        const [wx, wy, wz] = localToWorld(bx, fh * 0.5, -0.02);
        push({ mat: 'bldg_brick_infill', x: wx - bw * 0.32 * cosY, y: wy, z: wz + bw * 0.32 * sinY, w: bw * 0.28, h: fh, d: 0.20, yaw });
        push({ mat: 'bldg_brick_infill', x: wx + bw * 0.32 * cosY, y: wy, z: wz - bw * 0.32 * sinY, w: bw * 0.28, h: fh, d: 0.20, yaw });
      }
    }
  };
  for (let f = 1; f < builtFloors; f++) {
    emitSide(0, D * 0.5, 0, cfg.baysX, bayW, f);
    emitSide(0, -D * 0.5, Math.PI, cfg.baysX, bayW, f);
    emitSide(W * 0.5, 0, Math.PI * 0.5, cfg.baysZ, bayD, f);
    emitSide(-W * 0.5, 0, -Math.PI * 0.5, cfg.baysZ, bayD, f);
  }

  // Rooftop mechanicals (Completed / Fractured)
  if (!isConst) {
    const ry = topY;
    push({ mat: pal.podium, x: 0, y: ry + 0.48, z: D * 0.5 - 0.08, w: W + 0.2, h: 0.96, d: 0.28 });
    push({ mat: pal.podium, x: 0, y: ry + 0.48, z: -D * 0.5 + 0.08, w: W + 0.2, h: 0.96, d: 0.28 });
    push({ mat: pal.podium, x: W * 0.5 - 0.08, y: ry + 0.48, z: 0, w: 0.28, h: 0.96, d: D + 0.2 });
    push({ mat: pal.podium, x: -W * 0.5 + 0.08, y: ry + 0.48, z: 0, w: 0.28, h: 0.96, d: D + 0.2 });
    push({ mat: 'bldg_concrete_light', x: 0, y: ry + 1.15, z: 0, w: coreW + 0.2, h: 2.3, d: coreD + 0.2, structural: true, rebar: isFrac });
    push({ mat: 'bldg_hvac_grey', x: W * 0.26, y: ry + 0.55, z: -D * 0.2, w: 2.1, h: 1.1, d: 1.35 });
  }

  const group = new THREE.Group();
  group.name = 'Exhibit_LiveGeneratedBuilding';
  const statMb = new MeshBatcher();
  // Sidewalk plinth
  const pw = W + (isConst && cfg.hasCrane ? 13 : 6.4);
  const pd = D + (isConst && cfg.hasCrane ? 9.5 : 6.4);
  statMb.addBox('bldg_sidewalk', pw, 0.22, pd, 0, -0.11, 0);
  statMb.addBox('bldg_curb', pw + 0.36, 0.20, pd + 0.36, 0, -0.12, 0);

  // Construction extras (rebar starter cages, shoring props, safety netting, scaffolding, tower crane)
  let craneSlew: THREE.Group | null = null;
  if (isConst) {
    const topS = floorY(builtFloors);
    // Shoring props on top curing floor
    const yBot = floorY(builtFloors - 1);
    for (let ix = 0; ix <= cfg.baysX; ix++) {
      const x = -W * 0.5 + 0.45 + (ix / cfg.baysX) * (W - 0.9);
      for (let iz = 0; iz <= cfg.baysZ; iz++) {
        if (ix > 0 && ix < cfg.baysX && iz > 0 && iz < cfg.baysZ && (ix + iz) % 2 !== 0) continue;
        const z = -D * 0.5 + 0.45 + (iz / cfg.baysZ) * (D - 0.9);
        statMb.addBox('bldg_shore_orange', 0.08, (topS - yBot) * 0.55, 0.08, x, yBot + (topS - yBot) * 0.275, z);
        statMb.addBox('bldg_scaffold_galv', 0.05, (topS - yBot) * 0.45, 0.05, x, yBot + (topS - yBot) * 0.77, z);
      }
    }
    // Orange edge netting on upper floor
    const yn = floorY(Math.max(1, builtFloors - 2));
    statMb.addBox('bldg_net_orange', W, 1.05, 0.04, 0, yn + 0.55, D * 0.5);
    statMb.addBox('bldg_net_orange', W, 1.05, 0.04, 0, yn + 0.55, -D * 0.5);
    // Protruding rebar starter cages on every unfinished top column (ONLY in construction!)
    for (let ix = 0; ix <= cfg.baysX; ix++) {
      const x = Math.max(-W * 0.5 + 0.3, Math.min(W * 0.5 - 0.3, -W * 0.5 + ix * bayW));
      for (let iz = 0; iz <= cfg.baysZ; iz++) {
        if (ix > 0 && ix < cfg.baysX && iz > 0 && iz < cfg.baysZ && (ix % 2 !== 0 || iz % 2 !== 0)) continue;
        const z = Math.max(-D * 0.5 + 0.3, Math.min(D * 0.5 - 0.3, -D * 0.5 + iz * bayD));
        for (const ox of [-0.18, 0.18]) for (const oz of [-0.18, 0.18]) {
          statMb.addBox('bldg_rebar_dark', 0.04, 2.4, 0.04, x + ox, topS + 1.2, z + oz);
        }
        for (let r = 0.25; r < 1.7; r += 0.45) {
          statMb.addBox('bldg_rebar_rust', 0.40, 0.025, 0.025, x, topS + r, z + 0.18);
          statMb.addBox('bldg_rebar_rust', 0.40, 0.025, 0.025, x, topS + r, z - 0.18);
        }
      }
    }
    // Galvanized scaffolding w/ terracotta-red toe-boards
    if (cfg.hasScaffold) {
      const scH = floorY(Math.max(2, Math.min(builtFloors, infillTop + 1)));
      const lifts = Math.max(2, Math.round(scH / 2.2));
      for (let i = 0; i <= cfg.baysX; i++) {
        const x = -W * 0.5 + i * bayW;
        statMb.addBox('bldg_scaffold_galv', 0.06, scH + 1, 0.06, x, (scH + 1) * 0.5, D * 0.5 + 0.35);
        statMb.addBox('bldg_scaffold_galv', 0.06, scH + 1, 0.06, x, (scH + 1) * 0.5, D * 0.5 + 1.35);
      }
      for (let l = 1; l <= lifts; l++) {
        const y = (l / lifts) * scH;
        statMb.addBox('bldg_scaffold_galv', W, 0.06, 0.95, 0, y, D * 0.5 + 0.85);
        statMb.addBox('bldg_toeboard_red', W, 0.17, 0.04, 0, y + 0.10, D * 0.5 + 1.32);
        statMb.addBox('bldg_scaffold_galv', W, 0.04, 0.04, 0, y + 1.0, D * 0.5 + 1.35);
      }
    }
    // Optional animated high-detail tower crane (cruciform ballast, climbing cage, open lattice jib, cab, 4-fall hook)
    if (cfg.hasCrane) {
      const cMat: MaterialKey = cfg.craneColor === 'red' ? 'bldg_crane_red' : cfg.craneColor === 'blue' ? 'bldg_crane_blue' : 'bldg_crane_yellow';
      const cx = W * 0.5 + 3.4, cz = D * 0.5 - 1.2, mh = topS + 11.0;
      statMb.addBox('bldg_concrete_dark', 5.2, 0.30, 1.9, cx, 0.15, cz);
      statMb.addBox('bldg_concrete_dark', 1.9, 0.30, 5.2, cx, 0.15, cz);
      statMb.addBox(cMat, 4.9, 0.45, 1.35, cx, 0.50, cz);
      statMb.addBox(cMat, 1.35, 0.45, 4.9, cx, 0.50, cz);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI * 0.5;
        statMb.addBox('bldg_concrete_slab', 1.22, 0.88, 1.22, cx + Math.cos(a) * 1.9, 1.15, cz + Math.sin(a) * 1.9);
      }
      for (const ox of [-0.75, 0.75]) for (const oz of [-0.75, 0.75]) {
        statMb.addBox(cMat, 0.16, mh - 0.7, 0.16, cx + ox, 0.7 + (mh - 0.7) * 0.5, cz + oz);
      }
      for (let y = 2.0; y < mh; y += 2.1) {
        statMb.addBox(cMat, 1.58, 0.08, 0.08, cx, y, cz + 0.75);
        statMb.addBox(cMat, 1.58, 0.08, 0.08, cx, y, cz - 0.75);
        statMb.addBox(cMat, 0.08, 0.08, 1.58, cx + 0.75, y, cz);
        statMb.addBox(cMat, 0.08, 0.08, 1.58, cx - 0.75, y, cz);
      }
      // Hydraulic climbing cage collar + yellow toe-board catwalk
      const cyC = mh - 4.2;
      statMb.addBox('bldg_scaffold_galv', 2.9, 0.12, 2.9, cx, cyC + 2.6, cz);
      statMb.addBox('bldg_road_yellow', 2.94, 0.14, 0.06, cx, cyC + 2.74, cz + 1.44);
      statMb.addBox('bldg_road_yellow', 2.94, 0.14, 0.06, cx, cyC + 2.74, cz - 1.44);
      statMb.addBox('bldg_shore_orange', 0.18, 1.8, 0.18, cx + 1.05, cyC + 1.1, cz);
      statMb.addBox('bldg_shore_orange', 0.18, 1.8, 0.18, cx - 1.05, cyC + 1.1, cz);

      craneSlew = new THREE.Group();
      craneSlew.position.set(cx, mh, cz);
      const jibMb = new MeshBatcher();
      // Slewing ring + turret + raked panoramic cab w/ AC & glass
      jibMb.addCylinder('bldg_cast_iron', 0.96, 0.96, 0.42, 12, 0, 0.25, 0);
      jibMb.addBox(cMat, 2.0, 0.78, 2.1, 0, 0.92, 0);
      jibMb.addBox('bldg_precast_white', 1.24, 0.20, 1.88, 1.65, 1.02, 0.78);
      jibMb.addBox('bldg_frame_dark', 1.24, 0.22, 1.62, 1.65, -0.72, 0.65);
      jibMb.addBox('bldg_glass_curtain', 1.14, 1.48, 1.42, 1.65, 0.15, 0.72);
      jibMb.addBox('bldg_hvac_grey', 0.75, 0.44, 0.32, 1.65, 0.0, -0.32);
      const strut = (mat: MaterialKey, a: [number, number, number], b: [number, number, number], r: number, segs = 4) =>
        jibMb.addTube(mat, [new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])], r, segs);
      // Open triangular lattice jib + tapered cathead + twin pendant tie-rods
      const jL = 20.5;
      for (const sx of [-0.66, 0.66]) strut(cMat, [sx, 0.88, 0.6], [sx, 0.88, jL], 0.07, 5);
      strut(cMat, [0, 2.45, 0.6], [0, 2.45, jL - 2.6], 0.075, 5);
      strut(cMat, [0, 2.45, jL - 2.6], [0, 1.65, jL], 0.068, 5);
      for (let z = 0.8; z < jL - 0.5; z += 2.2) {
        const th = z < jL - 2.6 ? 2.45 : 1.95;
        strut(cMat, [-0.66, 0.88, z], [0.66, 0.88, z], 0.035, 4);
        strut(cMat, [-0.66, 0.88, z], [0, th, z], 0.034, 4);
        strut(cMat, [0.66, 0.88, z], [0, th, z], 0.034, 4);
      }
      strut(cMat, [-0.72, 1.3, -0.6], [0, 7.6, 0], 0.08, 4);
      strut(cMat, [0.72, 1.3, -0.6], [0, 7.6, 0], 0.08, 4);
      strut(cMat, [-0.72, 1.3, 0.6], [0, 7.6, 0], 0.08, 4);
      strut(cMat, [0.72, 1.3, 0.6], [0, 7.6, 0], 0.08, 4);
      jibMb.addCylinder('bldg_signal_red', 0.14, 0.14, 0.28, 6, 0, 8.2, 0);
      strut('bldg_frame_dark', [0, 7.6, 0.2], [0, 2.45, jL * 0.42], 0.032, 4);
      strut('bldg_frame_dark', [0, 7.6, 0.2], [0, 2.45, jL * 0.78], 0.030, 4);
      // Counter-jib, winch drum & 5 concrete counterweight slabs
      for (const sx of [-0.72, 0.72]) {
        strut(cMat, [sx, 0.88, -0.6], [sx, 0.88, -9.2], 0.09, 5);
        strut('bldg_frame_dark', [sx * 0.3, 7.6, -0.2], [sx, 1.1, -8.2], 0.032, 4);
      }
      jibMb.addBox('bldg_scaffold_galv', 1.4, 0.08, 8.4, 0, 0.92, -4.6);
      jibMb.addBox('bldg_cast_iron', 0.88, 0.82, 1.05, 0, 1.42, -4.0);
      for (let k = 0; k < 5; k++) {
        jibMb.addBox(k % 2 === 0 ? 'bldg_concrete_light' : 'bldg_concrete_slab', 1.88, 2.4, 0.32, 0, 0.95, -8.7 + k * 0.42);
      }
      // 4-wheel trolley + 4-fall striped hook block
      const tz = 11.4;
      jibMb.addBox('bldg_frame_dark', 1.52, 0.28, 1.42, 0, 0.72, tz);
      for (const sx of [-0.14, 0.14]) for (const sz of [-0.08, 0.08]) {
        strut('bldg_frame_dark', [sx, 0.58, tz + sz], [sx * 0.7, -9.2, tz + sz], 0.015, 4);
      }
      jibMb.addBox(cMat, 0.56, 0.68, 0.36, 0, -9.52, tz);
      jibMb.addBox('bldg_road_yellow', 0.58, 0.14, 0.38, 0, -9.52, tz);
      jibMb.addBox('bldg_cast_iron', 0.18, 0.52, 0.16, 0, -10.08, tz);
      const jibGrp = jibMb.build('CraneJib', mats);
      craneSlew.add(jibGrp);
      group.add(craneSlew);
    }
  }

  // Noisy UV-Sphere boolean split & live rigid-body fracture shards
  const shards: LiveShard[] = [];
  let rebarGroup: THREE.Group | null = null;
  let blastViz: THREE.Mesh | null = null;
  let showBlast = showBlastSphereInit;
  let simTime = 0;
  let playing = false;
  let speed = 1.0;
  const duration = 5.5;
  let cranesActive = true;

  if (!isFrac) {
    for (const e of elems) addBoxWorld(statMb, e);
  } else {
    const bc = new THREE.Vector3(cfg.blastOffsetX, Math.max(2.0, topY * cfg.blastHeightFrac), cfg.blastOffsetZ);
    const phi = (x: number, y: number, z: number) => {
      const dx = x - bc.x, dy = y - bc.y, dz = z - bc.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1e-6) return -cfg.blastRadius;
      const n = fbmRidged((dx / dist) * 2.1, (dy / dist) * 2.1, (dz / dist) * 2.1, cfg.seed + 501);
      return dist - cfg.blastRadius * (1 + cfg.blastNoise * n);
    };

    // Build actual noisy UV sphere mesh visualizer
    const sg = new THREE.SphereGeometry(cfg.blastRadius, 22, 14);
    const sp = sg.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const vx = sp.getX(i), vy = sp.getY(i), vz = sp.getZ(i);
      const l = Math.hypot(vx, vy, vz) || 1;
      const n = fbmRidged((vx / l) * 2.1, (vy / l) * 2.1, (vz / l) * 2.1, cfg.seed + 501);
      const r = cfg.blastRadius * (1 + cfg.blastNoise * n);
      sp.setXYZ(i, (vx / l) * r, (vy / l) * r, (vz / l) * r);
    }
    sg.computeVertexNormals();
    blastViz = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#ff4d1a', wireframe: true, transparent: true, opacity: 0.65 }));
    blastViz.position.copy(bc);
    blastViz.name = 'BlastSphereViz';
    blastViz.visible = showBlast;
    group.add(blastViz);

    const rebarMb = new MeshBatcher();
    const shardGeoCache = new Map<string, THREE.BufferGeometry>();
    const getChunkGeo = (w: number, h: number, d: number) => {
      const k = `${w.toFixed(1)}_${h.toFixed(1)}_${d.toFixed(1)}`;
      let g = shardGeoCache.get(k);
      if (!g) {
        g = new THREE.BoxGeometry(w, h, d);
        shardGeoCache.set(k, g);
      }
      return g;
    };

    const spawnShard = (e: BoxElem, px: number, py: number, pz: number, sw: number, sh: number, sd: number) => {
      if (shards.length >= 260) return;
      const m = new THREE.Mesh(getChunkGeo(sw, sh, sd), mats.get(rng() < 0.35 ? 'bldg_concrete_broken' : e.mat));
      m.position.set(px, py, pz);
      m.castShadow = !e.glass;
      m.receiveShadow = true;
      group.add(m);
      const dv = new THREE.Vector3(px - bc.x, py - bc.y, pz - bc.z);
      const dist = Math.max(0.6, dv.length());
      dv.divideScalar(dist).add(new THREE.Vector3((rng() - 0.5) * 0.45, 0.25 + rng() * 0.5, (rng() - 0.5) * 0.45)).normalize();
      const spd = 15.5 * Math.min(1.6, Math.max(0.3, (cfg.blastRadius / (dist + cfg.blastRadius * 0.4)) ** 1.6)) * (0.7 + rng() * 0.6);
      shards.push({
        mesh: m,
        pos0: new THREE.Vector3(px, py, pz),
        pos: new THREE.Vector3(px, py, pz),
        vel0: dv.multiplyScalar(spd),
        vel: new THREE.Vector3(),
        angVel0: new THREE.Vector3((rng() - 0.5) * 9, (rng() - 0.5) * 9, (rng() - 0.5) * 9),
        angVel: new THREE.Vector3(),
        boundR: Math.max(0.14, Math.min(sw, sh, sd) * 0.55 + (sw + sh + sd) * 0.08),
        sleeping: false,
      });
    };

    for (const e of elems) {
      const p = phi(e.x, e.y, e.z);
      if (e.glass) {
        if (p < 2.8) {
          if (rng() < 0.28) spawnShard(e, e.x, e.y, e.z, Math.min(0.65, e.w * 0.4), Math.min(0.65, e.h * 0.35), 0.05);
          continue;
        }
        addBoxWorld(statMb, e);
        continue;
      }
      const diag = Math.hypot(e.w, e.h, e.d) * 0.5;
      if (p - diag > 0.4) {
        addBoxWorld(statMb, e);
      } else if (p + diag < -0.4) {
        const sub = e.w * e.h * e.d > 1.1 ? 2 : 1;
        for (let ix = 0; ix < sub; ix++) for (let iy = 0; iy < sub; iy++) {
          const sw = (e.w / sub) * (0.72 + rng() * 0.24);
          const sh = (e.h / sub) * (0.72 + rng() * 0.24);
          const sd = e.d * (0.72 + rng() * 0.24);
          spawnShard(e, e.x + (ix - (sub - 1) * 0.5) * sw, e.y + (iy - (sub - 1) * 0.5) * sh, e.z, sw, sh, sd);
        }
      } else {
        // Boundary cell: subdivide 2×2×2 against exact noisy UV sphere!
        const sx = e.w > 1.1 ? 2 : 1, sy = e.h > 0.9 ? 2 : 1, sz = e.d > 1.1 ? 2 : 1;
        for (let ix = 0; ix < sx; ix++) for (let iy = 0; iy < sy; iy++) for (let iz = 0; iz < sz; iz++) {
          const sw = e.w / sx, sh = e.h / sy, sd = e.d / sz;
          const cx = e.x + (ix - (sx - 1) * 0.5) * sw;
          const cy = e.y + (iy - (sy - 1) * 0.5) * sh;
          const cz = e.z + (iz - (sz - 1) * 0.5) * sd;
          if (phi(cx, cy, cz) >= 0) {
            addBoxWorld(statMb, { ...e, mat: p < 0.2 ? 'bldg_concrete_broken' : e.mat, x: cx, y: cy, z: cz, w: sw, h: sh, d: sd });
            if (e.rebar && rng() < 0.72) {
              const bd = new THREE.Vector3(cx - bc.x, cy - bc.y, cz - bc.z).normalize();
              const p1 = new THREE.Vector3(cx, cy, cz);
              const p2 = p1.clone().addScaledVector(bd, 0.85 + rng() * 0.55).add(new THREE.Vector3(0, -0.25, 0));
              rebarMb.addTube(rng() < 0.6 ? 'bldg_rebar_rust' : 'bldg_rebar_dark', [p1, p2], () => 0.024, 4, false, true);
            }
          } else {
            spawnShard(e, cx, cy, cz, sw * 0.88, sh * 0.88, sd * 0.88);
          }
        }
      }
    }
    const builtRebar = rebarMb.build('ExposedRebar', mats);
    rebarGroup = builtRebar;
    group.add(builtRebar);
    // Initialize shards intact at pos0; wait for Detonate or start intact
    for (const s of shards) { s.vel.copy(s.vel0); s.angVel.copy(s.angVel0); }
    builtRebar.visible = false;
  }

  group.add(statMb.build('SurvivingBuilding', mats));

  const resetShards = () => {
    for (const s of shards) {
      s.pos.copy(s.pos0);
      s.vel.copy(s.vel0);
      s.angVel.copy(s.angVel0);
      s.mesh.position.copy(s.pos0);
      s.mesh.rotation.set(0, 0, 0);
      s.sleeping = false;
    }
  };
  const stepPhysics = (dt: number) => {
    for (const s of shards) {
      if (s.sleeping) continue;
      s.vel.y -= 9.81 * dt;
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.angVel.x * dt;
      s.mesh.rotation.y += s.angVel.y * dt;
      s.mesh.rotation.z += s.angVel.z * dt;
      if (s.pos.y < s.boundR) {
        s.pos.y = s.boundR;
        s.vel.y = Math.abs(s.vel.y) < 0.5 ? 0 : -s.vel.y * 0.16;
        s.vel.x *= 0.65; s.vel.z *= 0.65;
        s.angVel.multiplyScalar(0.58);
        if (s.vel.lengthSq() < 0.08 && s.angVel.lengthSq() < 0.2) s.sleeping = true;
      }
      s.mesh.position.copy(s.pos);
    }
  };

  const animated: AnimatedRig[] = [{
    update: (elapsed: number, dt: number) => {
      if (craneSlew && cranesActive) craneSlew.rotation.y = -0.6 + Math.sin(elapsed * 0.16) * 0.45;
      if (isFrac && playing) {
        const sub = Math.min(0.05, dt) * speed;
        stepPhysics(sub * 0.5);
        stepPhysics(sub * 0.5);
        simTime += sub;
        if (simTime >= duration) playing = false;
      }
    },
  }];

  const controller: BuildingController = {
    hasFractureSim: () => isFrac && shards.length > 0,
    hasBlastSphere: () => Boolean(blastViz),
    hasCranes: () => Boolean(craneSlew),
    getDuration: () => duration,
    getTime: () => simTime,
    getShardCount: () => shards.length,
    detonate: () => {
      if (!isFrac) return;
      resetShards();
      simTime = 0.01;
      playing = true;
      if (rebarGroup) rebarGroup.visible = true;
    },
    setIntact: () => {
      if (!isFrac) return;
      playing = false;
      simTime = 0;
      resetShards();
      if (rebarGroup) rebarGroup.visible = false;
    },
    setSettled: () => {
      if (!isFrac) return;
      playing = false;
      resetShards();
      for (let i = 0; i < 240; i++) stepPhysics(1 / 45);
      simTime = duration;
      if (rebarGroup) rebarGroup.visible = true;
    },
    setTime: (t: number) => {
      if (!isFrac) return;
      playing = false;
      const tc = Math.max(0, Math.min(duration, t));
      resetShards();
      const steps = Math.round(tc * 45);
      for (let i = 0; i < steps; i++) stepPhysics(1 / 45);
      simTime = tc;
      if (rebarGroup) rebarGroup.visible = tc > 0.01;
    },
    setPlaying: (p: boolean) => { if (p && simTime >= duration - 0.05) controller.detonate(); else playing = p; },
    setSpeed: (s: number) => { speed = Math.max(0.1, Math.min(3.0, s)); },
    setShowBlastSphere: (v: boolean) => { showBlast = v; if (blastViz) blastViz.visible = v; },
    setCranesActive: (a: boolean) => { cranesActive = a; },
  };

  // Start `fractured` generator settled or intact-with-sphere? Start settled after a crisp instant settle so blast shows immediately!
  if (isFrac && shards.length > 0) controller.setSettled();

  const dist = Math.max(26, topY * 1.15, Math.max(W, D) * 1.9);
  const cameras: CameraPreset[] = [
    { id: 'hero', label: 'Hero 3/4', position: [dist * 0.82, topY * 0.56 + 4, dist * 1.05], target: [0, topY * 0.45, 0], fov: 45 },
    { id: 'close', label: 'Facade / Cut', position: [W * 0.45, topY * 0.52, dist * 0.55], target: [0, topY * 0.48, D * 0.3], fov: 42 },
    { id: 'ground', label: 'Ground / Rubble', position: [W * 0.65, 3.8, dist * 0.68], target: [0, 2.8, D * 0.2], fov: 48 },
  ];
  return {
    group,
    animated,
    controller,
    cameras,
    shadowFrustum: Math.max(28, dist * 0.95),
    plinthRadius: Math.max(22, Math.max(W, D) * 1.45),
  };
}

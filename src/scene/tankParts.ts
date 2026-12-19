import * as THREE from 'three';
import { MeshBatcher, v3 } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import type { TankClass, TankDriveMode, TankVariant, TankWeightClass } from './types';
import {
  addSideProfile,
  buildTankAnimationClips,
  buildTankTrackAssembly,
  createTankSimulation,
  type TankSimState,
  type TrackAssemblyRig,
  type TrackSpec,
} from './tankTreads';

export interface TankPalette {
  base: MaterialKey;
  dark: MaterialKey;
  carbon: MaterialKey;
  accent: MaterialKey;
  stripe: MaterialKey;
  optic: MaterialKey;
}

export interface BuiltTank {
  root: THREE.Group;
  spec: TrackSpec;
  sim: TankSimState;
  animations: THREE.AnimationClip[];
  meta: {
    name: string;
    subtitle: string;
    era: string;
    weightClass: TankWeightClass;
    lengthM: number;
    widthM: number;
    linkCountPerSide: number;
  };
}

export interface TankCatalogueEntry {
  label: string;
  short: string;
  weightClass: TankWeightClass;
  era: string;
  desc: string;
}

export const TANK_CATALOGUE: Record<TankClass, TankCatalogueEntry> = {
  // --- LIGHT (3) ---
  'r50-viper': {
    label: 'R-50 Viper',
    short: 'R-50 Viper',
    weightClass: 'light',
    era: 'Light Recon Concept',
    desc: 'Unmanned flat-top cylindrical drum turret · 50 mm autocannon · twin ATGM pod · telescoping LiDAR/EO-IR/acoustic mast · 5 road wheels',
  },
  'c105-strider': {
    label: 'C105 Strider',
    short: 'C105 Strider',
    weightClass: 'light',
    era: 'Light Tank Destroyer',
    desc: 'Cockerill 3105-inspired stepped cylindrical turret · 105 mm cannon w/ double-baffle brake · front-drive hull · SEOSS optics · 6 wheels',
  },
  'lx120-lynx': {
    label: 'LX-120 Lynx',
    short: 'LX-120 Lynx',
    weightClass: 'light',
    era: 'Light Fire-Support Concept',
    desc: 'Lynx 120-inspired cylindrical-core turret · vented 120 mm low-recoil shroud · twin ROSY banks · SEOSS mast & RWS · 6 wheels',
  },
  // --- MEDIUM (4) ---
  'l120-paladin': {
    label: 'L-120 Paladin',
    short: 'L-120 Paladin',
    weightClass: 'medium',
    era: 'Medium Modular Concept MBT',
    desc: 'Leclerc Evolution-inspired cylindrical-core turret · 120 mm ASCALON · 3-cell drone bay · ARX30 RWS · 4-arm acoustic mast · 6 wheels',
  },
  'm1x-vanguard': {
    label: 'M1X Vanguard',
    short: 'M1X Vanguard',
    weightClass: 'medium',
    era: 'Medium Next-Gen Concept MBT',
    desc: 'AbramsX-inspired unmanned turret w/ bolted cylindrical ring · 120 mm shrouded cannon · 30 mm RWS · dual SEOSS drums · 7 wheels',
  },
  't94-volkov': {
    label: 'T-94 Volkov',
    short: 'T-94 Volkov',
    weightClass: 'medium',
    era: 'Medium Next-Gen Concept MBT',
    desc: 'Armata-inspired stepped cylindrical-drum turret · 10 Afganit APS tubes · 125 mm smoothbore · slat-cage rear · SEOSS mast · 6 wheels',
  },
  'arc-valkyrie': {
    label: 'ARC-3 Valkyrie',
    short: 'ARC-3 Valkyrie',
    weightClass: 'medium',
    era: 'Medium Next-Gen Concept MBT',
    desc: 'A-RC 3.0 / EMBT-140 low cylindrical-core turret · oscillating 140 mm pepperpot cannon · Trophy AESA · ATGM pod · 7 wheels',
  },
  // --- HEAVY (3) ---
  'tiger-ironclad': {
    label: 'Ironclad KF-EVO',
    short: 'Ironclad KF-EVO',
    weightClass: 'heavy',
    era: 'Heavy Hybrid Concept MBT',
    desc: '8-axle interleaved Schachtellaufwerk & 720 mm treads · KF51 EVO turret w/ bolted cylindrical crown · 130 mm hex cannon · HERO drone bay',
  },
  'm140-kodiak': {
    label: 'M140 Kodiak',
    short: 'M140 Kodiak',
    weightClass: 'heavy',
    era: 'Heavy Breakthrough Prototype',
    desc: 'CATTB-inspired wide bolted circular-cylindrical drum turret · 140 mm cannon · 8-tube APS ring · dual 4×3 smoke stacks · 8 heavy wheels',
  },
  'obj295-monolith': {
    label: 'Obj-295 Monolith',
    short: 'Obj-295 Monolith',
    weightClass: 'heavy',
    era: 'Super-Heavy 152 mm Prototype',
    desc: 'Object 195-inspired vertical-walled ERA-ringed cylindrical drum turret · 152 mm cannon · coaxial 30 mm pod · stacked radar/EO tower · 7 wheels',
  },
};

export function getTankPalette(cls: TankClass, variant: TankVariant): TankPalette {
  if (variant === 'desert') {
    return {
      base: 'tank_sand_base',
      dark: 'tank_sand_dark',
      carbon: 'tank_obsidian',
      accent: 'tank_dunkel_dark',
      stripe: 'tank_mark_white',
      optic: 'tank_lens_sapphire',
    };
  }
  if (variant === 'olive') {
    return {
      base: 'tank_nato_olive',
      dark: 'tank_nato_dark',
      carbon: 'tank_obsidian',
      accent: 'tank_era_dark',
      stripe: 'tank_mark_white',
      optic: 'tank_lens_sapphire',
    };
  }
  if (variant === 'arctic') {
    return {
      base: 'tank_arctic_white',
      dark: 'tank_arctic_grey',
      carbon: 'tank_obsidian',
      accent: 'tank_ghost_dark',
      stripe: 'tank_signal_orange',
      optic: 'tank_lens_sapphire',
    };
  }
  if (variant === 'urban') {
    return {
      base: 'tank_urban_dark',
      dark: 'tank_obsidian',
      carbon: 'tank_gun_bore',
      accent: 'tank_ghost_dark',
      stripe: 'tank_led_white',
      optic: 'tank_lens_sapphire',
    };
  }
  // 'standard' = signature Expo Concept display livery per prototype
  switch (cls) {
    case 'r50-viper':
      return {
        base: 'tank_slate_blue',
        dark: 'tank_slate_blue_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_signal_orange',
        stripe: 'tank_signal_orange',
        optic: 'tank_lens_sapphire',
      };
    case 'c105-strider':
      return {
        base: 'tank_olive_us',
        dark: 'tank_olive_us_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_graphite_dark',
        stripe: 'tank_signal_orange',
        optic: 'tank_lens_sapphire',
      };
    case 'lx120-lynx':
      return {
        base: 'tank_sand_base',
        dark: 'tank_graphite_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_expo_lime',
        stripe: 'tank_expo_lime',
        optic: 'tank_lens_sapphire',
      };
    case 'l120-paladin':
      return {
        base: 'tank_ochre_gold',
        dark: 'tank_ochre_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_obsidian',
        stripe: 'tank_obsidian',
        optic: 'tank_lens_sapphire',
      };
    case 'm1x-vanguard':
      return {
        base: 'tank_ghost_grey',
        dark: 'tank_ghost_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_obsidian',
        stripe: 'tank_mark_white',
        optic: 'tank_lens_sapphire',
      };
    case 't94-volkov':
      return {
        base: 'tank_russian_green',
        dark: 'tank_russian_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_era_dark',
        stripe: 'tank_led_amber',
        optic: 'tank_lens_ruby',
      };
    case 'arc-valkyrie':
      return {
        base: 'tank_nato_olive',
        dark: 'tank_nato_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_graphite_dark',
        stripe: 'tank_mark_white',
        optic: 'tank_lens_sapphire',
      };
    case 'tiger-ironclad':
      return {
        base: 'tank_graphite_taupe',
        dark: 'tank_graphite_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_expo_lime',
        stripe: 'tank_expo_lime',
        optic: 'tank_lens_sapphire',
      };
    case 'm140-kodiak':
      return {
        base: 'tank_tungsten_olive',
        dark: 'tank_tungsten_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_bronze_trim',
        stripe: 'tank_bronze_trim',
        optic: 'tank_lens_sapphire',
      };
    case 'obj295-monolith':
      return {
        base: 'tank_iron_charcoal',
        dark: 'tank_iron_dark',
        carbon: 'tank_obsidian',
        accent: 'tank_era_dark',
        stripe: 'tank_bronze_trim',
        optic: 'tank_lens_ruby',
      };
  }
}

// ---------------------------------------------------------------------------
// Core Armor Geometry & Circular-Cylindrical Turret Builders (Pure Flat PBR)
// ---------------------------------------------------------------------------

export interface ShellTier {
  y: number;
  xz: ReadonlyArray<readonly [number, number]>;
  mat?: MaterialKey;
  edgeMats?: ReadonlyArray<MaterialKey | undefined>;
}

/** Watertight multi-tier faceted chined shell (auto-normalizes polygon winding to CCW from +Y). */
export function addChinedShell(
  b: MeshBatcher,
  defaultMat: MaterialKey,
  tiers: ReadonlyArray<ShellTier>,
  topMat?: MaterialKey,
  botMat?: MaterialKey
): void {
  if (tiers.length < 2) return;
  const n = tiers[0].xz.length;
  let bestArea2 = 0;
  for (const t of tiers) {
    let a2 = 0;
    for (let i = 0; i < n; i++) {
      const [x0, z0] = t.xz[i];
      const [x1, z1] = t.xz[(i + 1) % n];
      a2 += x0 * z1 - x1 * z0;
    }
    if (Math.abs(a2) > Math.abs(bestArea2)) bestArea2 = a2;
  }
  const flip = bestArea2 > 0;
  const rings = tiers.map((t) => {
    const pts = flip ? [...t.xz].reverse() : t.xz;
    return pts.map(([x, z]) => v3(x, t.y, z));
  });

  for (let k = 0; k < tiers.length - 1; k++) {
    const r0 = rings[k];
    const r1 = rings[k + 1];
    const bandMat = tiers[k].mat ?? defaultMat;
    const eMats = tiers[k].edgeMats;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const origIdx = flip ? (n - 2 - i + n) % n : i;
      const m = (eMats && eMats[origIdx]) ?? bandMat;
      b.addFlatQuad(m, r0[i], r0[j], r1[j], r1[i]);
    }
  }

  const cap = (ring: THREE.Vector3[], y: number, m: MaterialKey, isTop: boolean) => {
    let cx = 0;
    let cz = 0;
    for (const p of ring) {
      cx += p.x;
      cz += p.z;
    }
    const cen = v3(cx / n, y, cz / n);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (isTop) b.addFlatTri(m, cen, ring[i], ring[j]);
      else b.addFlatTri(m, cen, ring[j], ring[i]);
    }
  };
  cap(rings[rings.length - 1], tiers[tiers.length - 1].y, topMat ?? defaultMat, true);
  cap(rings[0], tiers[0].y, botMat ?? defaultMat, false);
}

export function scaleXZ(
  pts: ReadonlyArray<readonly [number, number]>,
  sx: number,
  sz: number,
  dz = 0
): Array<[number, number]> {
  return pts.map(([x, z]) => [x * sx, z * sz + dz]);
}

export function addBeveledBox(
  b: MeshBatcher,
  mat: MaterialKey,
  w: number,
  h: number,
  d: number,
  cx: number,
  cy: number,
  cz: number,
  bevel = 0.04,
  topMat?: MaterialKey,
  sideMat?: MaterialKey
): void {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const bv = Math.min(bevel, hw * 0.35, hd * 0.35, h * 0.28);
  const full: Array<[number, number]> = [
    [-hw + bv, hd], [hw - bv, hd],
    [hw, hd - bv], [hw, -hd + bv],
    [hw - bv, -hd], [-hw + bv, -hd],
    [-hw, -hd + bv], [-hw, hd - bv],
  ];
  const inset: Array<[number, number]> = full.map(([x, z]) => [
    x - Math.sign(x) * bv * 0.72,
    z - Math.sign(z) * bv * 0.72,
  ]);
  const shift = (r: Array<[number, number]>): Array<[number, number]> => r.map(([x, z]) => [x + cx, z + cz]);
  const y0 = cy - h * 0.5;
  const y1 = cy + h * 0.5;
  const sm = sideMat ?? mat;
  addChinedShell(
    b,
    mat,
    [
      { y: y0, xz: shift(inset), mat: sm },
      { y: y0 + bv, xz: shift(full), mat: sm },
      { y: y1 - bv, xz: shift(full), mat },
      { y: y1, xz: shift(inset) },
    ],
    topMat ?? mat,
    sm
  );
}

/** Watertight faceted polygonal loft along +Z (gun shrouds, polygonal muzzles, mantlet collars). */
export function addLoftedShroudZ(
  b: MeshBatcher,
  defaultMat: MaterialKey,
  stations: ReadonlyArray<{ z: number; xy: ReadonlyArray<readonly [number, number]>; mat?: MaterialKey }>,
  capFront = true,
  capBack = true,
  frontMat?: MaterialKey
): void {
  if (stations.length < 2) return;
  const n = stations[0].xy.length;
  let a2 = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = stations[0].xy[i];
    const [x1, y1] = stations[0].xy[(i + 1) % n];
    a2 += x0 * y1 - x1 * y0;
  }
  const flip = a2 < 0;
  const rings = stations.map((st) => {
    const pts = flip ? [...st.xy].reverse() : st.xy;
    return pts.map(([x, y]) => v3(x, y, st.z));
  });
  for (let k = 0; k < stations.length - 1; k++) {
    const r0 = rings[k];
    const r1 = rings[k + 1];
    const m = stations[k].mat ?? defaultMat;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      b.addFlatQuad(m, r0[i], r0[j], r1[j], r1[i]);
    }
  }
  if (capBack) {
    const r = rings[0];
    let cx = 0;
    let cy = 0;
    for (const p of r) { cx += p.x; cy += p.y; }
    const cen = v3(cx / n, cy / n, stations[0].z);
    for (let i = 0; i < n; i++) b.addFlatTri(defaultMat, cen, r[(i + 1) % n], r[i]);
  }
  if (capFront) {
    const r = rings[rings.length - 1];
    let cx = 0;
    let cy = 0;
    for (const p of r) { cx += p.x; cy += p.y; }
    const cen = v3(cx / n, cy / n, stations[stations.length - 1].z);
    for (let i = 0; i < n; i++) b.addFlatTri(frontMat ?? defaultMat, cen, r[i], r[(i + 1) % n]);
  }
}

export function stealthHexXY(
  wMid: number,
  wTop: number,
  wBot: number,
  yTop: number,
  yMid: number,
  yBot: number
): Array<[number, number]> {
  return [
    [wMid, yMid],
    [wTop, yTop],
    [-wTop, yTop],
    [-wMid, yMid],
    [-wBot, yBot],
    [wBot, yBot],
  ];
}

/** Crisp circular bolted mounting flange ring with protruding 6-sided hex bolt heads. */
export function addBoltedFlangeRing(
  b: MeshBatcher,
  flangeMat: MaterialKey,
  boltMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  rInner: number,
  rOuter: number,
  h: number,
  boltCount = 16,
  segs = 28
): void {
  b.addCylinder(flangeMat, rOuter, rOuter * 1.01, h, segs, x, y + h * 0.5, z);
  const rBolt = (rInner + rOuter) * 0.52;
  const boltR = Math.max(0.008, Math.min(0.028, (rOuter - rInner) * 0.34));
  const boltH = Math.max(0.010, h * 0.48);
  for (let i = 0; i < boltCount; i++) {
    const a = (i / boltCount) * Math.PI * 2;
    b.addCylinder(boltMat, boltR, boltR * 1.08, boltH, 6, x + Math.sin(a) * rBolt, y + h + boltH * 0.5, z + Math.cos(a) * rBolt);
  }
}

/**
 * Watertight curved cylindrical-arc armor collar block (angles from +Z: x=sin(a)*r, z=cos(a)*r).
 * Supports crisp chamfered outer top edge (`rOutTop <= rOutBot`) for modular wrap-around ERA/NERA drums.
 */
export function addArcArmorSlab(
  b: MeshBatcher,
  mat: MaterialKey,
  cx: number,
  y0: number,
  y1: number,
  cz: number,
  rIn: number,
  rOutBot: number,
  a0: number,
  a1: number,
  segs = 8,
  rOutTop = rOutBot,
  topMat?: MaterialKey,
  endMat?: MaterialKey
): void {
  if (a1 <= a0 || segs < 1) return;
  const tm = topMat ?? mat;
  const em = endMat ?? mat;
  const ob: THREE.Vector3[] = [];
  const ot: THREE.Vector3[] = [];
  const ib: THREE.Vector3[] = [];
  const it: THREE.Vector3[] = [];
  const dr = rOutBot - rOutTop;
  const dy = y1 - y0;
  const sl = Math.hypot(dr, dy) || 1;
  const nr = dy / sl;
  const ny = dr / sl;
  const on: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = a0 + ((a1 - a0) * i) / segs;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    ob.push(v3(cx + sa * rOutBot, y0, cz + ca * rOutBot));
    ot.push(v3(cx + sa * rOutTop, y1, cz + ca * rOutTop));
    ib.push(v3(cx + sa * rIn, y0, cz + ca * rIn));
    it.push(v3(cx + sa * rIn, y1, cz + ca * rIn));
    on.push(v3(sa * nr, ny, ca * nr));
  }
  for (let i = 0; i < segs; i++) {
    const j = i + 1;
    // Outer curved face (+Z at a=0)
    b.addSmoothQuad(mat, ob[i], ob[j], ot[j], ot[i], on[i], on[j], on[j], on[i]);
    // Inner face
    b.addFlatQuad(em, ib[j], ib[i], it[i], it[j]);
    // Top cap (+Y)
    b.addFlatQuad(tm, ot[i], ot[j], it[j], it[i]);
    // Bottom cap (-Y)
    b.addFlatQuad(em, ib[i], ib[j], ob[j], ob[i]);
  }
  // Start & end radial caps
  b.addFlatQuad(em, ib[0], ob[0], ot[0], it[0]);
  b.addFlatQuad(em, ob[segs], ib[segs], it[segs], ot[segs]);
}

export interface CylindricalDrumOpts {
  cx?: number;
  cz?: number;
  yBase?: number;
  radius: number;
  height: number;
  /** Slight crisp taper ratio for the main faceted wall (`1.0` = pure vertical, `0.86` = sloped stealth cheek). */
  topRatio?: number;
  /** Flat chamfered roof crown height (`0` = dead-flat sharp roof edge). */
  chamferH?: number;
  chamferRatio?: number;
  segs?: number;
  /** Sharp polygonal turret planform profile matching sharp-edged hexagonal/wedge MBT references. */
  profile?: 'wide-hex' | 'arrow-hex' | 'stealth-hex';
  /** Optional lateral width & forward-nose elongation multipliers (defaults from profile). */
  widthScale?: number;
  frontScale?: number;
  rearScale?: number;
  /** Optional flared lower-chine waist bulge ratio (>1 gives classic Leopard 2A8 / concept MBT crease). */
  chineBulge?: number;
  baseMat: MaterialKey;
  darkMat: MaterialKey;
  carbonMat?: MaterialKey;
  boltCount?: number;
  ribCount?: number;
  skipFrontRib?: number;
  skipRearRib?: number;
  beltYRatio?: number;
  /** Optional modular flat-faceted side ERA/composite cheek armor blocks bolted to the hex flanks. */
  eraRing?: {
    count: number;
    thick: number;
    y0: number;
    y1: number;
    gapRad?: number;
    skipFrontRad?: number;
    skipRearRad?: number;
    mat: MaterialKey;
    topMat?: MaterialKey;
    chamferThick?: number;
  };
}

/** Build a sharp-edged symmetric hexagonal/octagonal turret ring in XZ around (cx, cz). */
export function buildHexTurretRing(
  cx: number,
  cz: number,
  r: number,
  profile: 'wide-hex' | 'arrow-hex' | 'stealth-hex',
  sx = 1.0,
  sf = 1.0,
  sr = 1.0,
  wScale = 1.0,
  zScale = 1.0
): Array<[number, number]> {
  const raw: Array<[number, number]> =
    profile === 'arrow-hex'
      ? [
          // Leopard 2A8 / sharp arrowhead hexagonal wedge (flat narrow mantlet nose + swept cheeks)
          [-0.44 * sx, 1.18 * sf],
          [0.44 * sx, 1.18 * sf],
          [1.08 * sx, 0.36 * sf],
          [1.04 * sx, -0.58 * sr],
          [0.72 * sx, -1.04 * sr],
          [-0.72 * sx, -1.04 * sr],
          [-1.04 * sx, -0.58 * sr],
          [-1.08 * sx, 0.36 * sf],
        ]
      : profile === 'stealth-hex'
      ? [
          // Sleek diamond-hex unmanned / recon turret (sharp 6-sided faceted edge)
          [-0.42 * sx, 1.12 * sf],
          [0.42 * sx, 1.12 * sf],
          [1.02 * sx, 0.08 * sf],
          [0.78 * sx, -0.98 * sr],
          [-0.78 * sx, -0.98 * sr],
          [-1.02 * sx, 0.08 * sf],
        ]
      : [
          // Wide-hex low-profile concept MBT turret (crisp beveled flat cheeks & sharp corners)
          [-0.50 * sx, 1.10 * sf],
          [0.50 * sx, 1.10 * sf],
          [1.12 * sx, 0.42 * sf],
          [1.12 * sx, -0.46 * sr],
          [0.82 * sx, -1.02 * sr],
          [-0.82 * sx, -1.02 * sr],
          [-1.12 * sx, -0.46 * sr],
          [-1.12 * sx, 0.42 * sf],
        ];
  return raw.map(([x, z]) => [cx + x * r * wScale, cz + z * r * zScale]);
}

/**
 * Razor-sharp flat-faceted hexagonal / arrowhead wedge turret builder (v15).
 * Produces crisp angled armor cheeks, a pronounced horizontal waist chine crease,
 * hard beveled roof crown, recessed dark turret-ring raceway collar, and optional
 * flat-faceted modular side ERA cheek blocks (replacing circular-cylindrical drums).
 */
export function addHexagonalTurretShell(b: MeshBatcher, o: CylindricalDrumOpts): void {
  const cx = o.cx ?? 0;
  const cz = o.cz ?? 0;
  const y0 = o.yBase ?? 0;
  const r = o.radius;
  const h = o.height;
  const prof = o.profile ?? 'wide-hex';
  const sx = o.widthScale ?? 1.04;
  const sf = o.frontScale ?? 1.02;
  const sr = o.rearScale ?? 1.0;
  const carbon = o.carbonMat ?? 'tank_obsidian';
  const topRatio = Math.min(o.topRatio ?? 0.90, 0.92);
  const chamH = Math.max(o.chamferH ?? 0.085, 0.055);
  const chamR = Math.min(o.chamferRatio ?? 0.78, topRatio - 0.10);
  const bulge = o.chineBulge ?? 1.06;

  // Recessed dark octagonal turret-ring raceway collar + crisp bolted lower armor skirt
  const collarRing = buildHexTurretRing(cx, cz, r, prof, sx, sf, sr, 0.88, 0.88);
  const skirtBot = buildHexTurretRing(cx, cz, r, prof, sx, sf, sr, 0.94, 0.94);
  const skirtTop = buildHexTurretRing(cx, cz, r, prof, sx, sf, sr, 1.01, 1.01);
  addChinedShell(
    b,
    carbon,
    [
      { y: y0, xz: collarRing, mat: carbon },
      { y: y0 + 0.06, xz: collarRing, mat: o.darkMat },
      { y: y0 + 0.065, xz: skirtBot, mat: o.darkMat },
      { y: y0 + 0.115, xz: skirtTop, mat: o.darkMat },
    ],
    o.darkMat,
    carbon
  );

  // Main sharp-edged faceted armor hull: lower sloped under-cheek -> sharp waist chine -> sloped upper cheek -> crisp roof bevel
  const yBody0 = y0 + 0.115;
  const yChine = y0 + h * 0.44;
  const yShoulder = Math.max(yChine + 0.08, y0 + h - chamH);
  const yRoof = y0 + h;
  const rChine = buildHexTurretRing(cx, cz, r, prof, sx, sf, sr, bulge, 1.04);
  const rShoulder = buildHexTurretRing(cx, cz, r, prof, sx, sf, sr, topRatio, 0.96);
  const rRoof = buildHexTurretRing(cx, cz, r, prof, sx, sf, sr, chamR, 0.88);

  addChinedShell(
    b,
    o.baseMat,
    [
      { y: yBody0, xz: skirtTop, mat: o.darkMat },
      { y: yChine, xz: rChine, mat: o.baseMat },
      { y: yShoulder, xz: rShoulder, mat: o.darkMat },
      { y: yRoof, xz: rRoof },
    ],
    o.baseMat,
    carbon
  );

  // Subtle dark horizontal recessed chine accent seam along the waist crease (if beltYRatio requested)
  if (o.beltYRatio !== undefined) {
    const by = yChine;
    const bOut = buildHexTurretRing(cx, cz, r, prof, sx, sf, sr, bulge + 0.018, 1.055);
    const bIn = buildHexTurretRing(cx, cz, r, prof, sx, sf, sr, bulge + 0.008, 1.048);
    addChinedShell(
      b,
      carbon,
      [
        { y: by - 0.022, xz: bIn, mat: carbon },
        { y: by, xz: bOut, mat: o.darkMat },
        { y: by + 0.022, xz: bIn, mat: carbon },
      ],
      carbon,
      carbon
    );
  }

  // Flat-faceted bolt-on armored roof appliqué plates + machined corner bolts (Image 9 & 10!)
  const roofPlate = buildHexTurretRing(cx, cz, r, prof, sx, sf, sr, chamR * 0.86, 0.78);
  for (let i = 0; i < roofPlate.length; i++) {
    const [bx, bz] = roofPlate[i];
    b.addCylinder('tank_steel_worn', 0.016, 0.018, 0.018, 6, bx, yRoof + 0.009, bz);
  }

  // Optional modular flat-faceted angled ERA / composite cheek & flank armor blocks (Image 9!)
  if (o.eraRing) {
    const er = o.eraRing;
    const ey0 = y0 + er.y0;
    const ey1 = Math.min(yShoulder - 0.02, y0 + er.y1);
    const eh = Math.max(0.14, ey1 - ey0);
    const emy = (ey0 + ey1) * 0.5;
    const th = er.thick;
    // Place crisp chamfered rectangular ERA blocks flush along the left & right angled hex flanks
    const perSide = Math.max(2, Math.min(4, Math.round(er.count / 3)));
    for (const side of [-1, 1] as const) {
      // Swept front cheek wedge slab
      const cX = cx + side * r * sx * 0.82;
      const cZ = cz + r * sf * 0.72;
      const cYaw = side * (prof === 'arrow-hex' ? 0.68 : 0.74);
      b.pushTransform([cX, emy, cZ], [0, cYaw, 0]);
      addBeveledBox(b, er.mat, r * 0.66, eh, th * 1.15, 0, 0, 0.02, 0.028, er.topMat ?? o.darkMat);
      b.popMatrix();
      // Segmented flat flank ERA bricks
      const zSpan = r * (prof === 'stealth-hex' ? 0.82 : 0.96);
      const brickD = (zSpan / perSide) - 0.04;
      for (let k = 0; k < perSide; k++) {
        const f = perSide === 1 ? 0 : k / (perSide - 1) - 0.5;
        const bz = cz + r * (-0.06) + f * (zSpan - brickD);
        const bx = cx + side * (r * sx * (bulge * 0.97) + th * 0.35);
        b.pushTransform([bx, emy, bz], [0, 0, side * 0.14]);
        addBeveledBox(b, er.mat, th, eh, brickD, 0, 0, 0, 0.025, er.topMat ?? o.darkMat);
        b.popMatrix();
      }
    }
  }
}

/** Backwards-compatible alias routed directly to `addHexagonalTurretShell` (sharp faceted turrets, v15). */
export function addCylindricalTurretDrum(b: MeshBatcher, o: CylindricalDrumOpts): void {
  addHexagonalTurretShell(b, o);
}

/** Crisp Image-9-style open-bar angled rear bustle stowage basket resting behind the turret. */
export function addBustleStowageBasket(
  b: MeshBatcher,
  mat: MaterialKey,
  cx: number,
  y0: number,
  y1: number,
  zFront: number,
  zBack: number,
  halfWFront: number,
  halfWBack = halfWFront * 0.82
): void {
  const h = y1 - y0;
  const rBar = 0.014;
  // Horizontal top, mid, and bottom perimeter frame rails
  for (const fy of [0.0, 0.5, 1.0]) {
    const y = y0 + h * fy;
    const hwB = halfWBack * (0.94 + 0.06 * fy);
    const zB = zBack - 0.06 * fy;
    // Left, right, and rear horizontal bars
    b.addTube(mat, [v3(cx - halfWFront, y, zFront), v3(cx - hwB, y, zB)], rBar, 6, true, true);
    b.addTube(mat, [v3(cx + halfWFront, y, zFront), v3(cx + hwB, y, zB)], rBar, 6, true, true);
    b.addTube(mat, [v3(cx - hwB, y, zB), v3(cx + hwB, y, zB)], rBar, 6, true, true);
  }
  // Vertical side & rear slat pickets + slatted floor bars
  for (const s of [-1, 1] as const) {
    for (let i = 0; i <= 3; i++) {
      const f = i / 3;
      const xB = cx + s * THREE.MathUtils.lerp(halfWFront, halfWBack * 0.94, f);
      const xT = cx + s * THREE.MathUtils.lerp(halfWFront, halfWBack, f);
      const zB = THREE.MathUtils.lerp(zFront, zBack, f);
      const zT = THREE.MathUtils.lerp(zFront, zBack - 0.06, f);
      b.addTube(mat, [v3(xB, y0, zB), v3(xT, y1, zT)], rBar * 0.85, 5, true, true);
    }
  }
  const rearPickets = 7;
  for (let i = 1; i < rearPickets; i++) {
    const f = (i / rearPickets) * 2 - 1;
    b.addTube(mat, [v3(cx + f * halfWBack * 0.94, y0, zBack), v3(cx + f * halfWBack, y1, zBack - 0.06)], rBar * 0.82, 5, true, true);
  }
  for (let i = 1; i < 6; i++) {
    const f = (i / 6) * 2 - 1;
    b.addTube(mat, [v3(cx + f * halfWFront * 0.9, y0, zFront), v3(cx + f * halfWBack * 0.86, y0, zBack)], rBar * 0.72, 4, true, true);
  }
}

/** Crisp low-profile beveled octagonal armored hatch/cupola with recessed physical periscopes (v15). */
export function addCircularHatchDrum(
  b: MeshBatcher,
  baseMat: MaterialKey,
  darkMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  r = 0.28,
  h = 0.095,
  periscopeCount = 0,
  opticMat: MaterialKey = 'tank_lens_ruby'
): void {
  const oct = (rad: number): Array<[number, number]> =>
    Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      return [x + Math.sin(a) * rad, z + Math.cos(a) * rad];
    });
  addChinedShell(
    b,
    baseMat,
    [
      { y, xz: oct(r * 1.12), mat: darkMat },
      { y: y + h * 0.34, xz: oct(r * 1.06), mat: baseMat },
      { y: y + h * 0.86, xz: oct(r * 0.94), mat: darkMat },
      { y: y + h, xz: oct(r * 0.78) },
    ],
    baseMat,
    darkMat
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    b.addCylinder('tank_steel_worn', 0.009, 0.010, 0.012, 6, x + Math.sin(a) * r * 1.04, y + h * 0.38, z + Math.cos(a) * r * 1.04);
  }
  // Dual armored hinge lugs at rear (-Z) & metallic grab handle at front (+Z)
  for (const sx of [-r * 0.34, r * 0.34]) {
    b.addBox('tank_obsidian', 0.055, 0.045, 0.09, x + sx, y + h + 0.01, z - r * 0.86);
  }
  b.addBox('tank_steel_worn', r * 0.56, 0.020, 0.022, x, y + h + 0.032, z + r * 0.48);
  for (const sx of [-r * 0.24, r * 0.24]) {
    b.addBox('tank_steel_worn', 0.020, 0.024, 0.022, x + sx, y + h + 0.020, z + r * 0.48);
  }
  // Optional perimeter armored vision periscopes with deep matte-black backing + real physical coated glass!
  for (let i = 0; i < periscopeCount; i++) {
    const a = (i / (periscopeCount - 1 || 1) - 0.5) * Math.PI * 1.15;
    const pr = r * 0.90;
    b.pushTransform([x + Math.sin(a) * pr, y + h * 0.56, z + Math.cos(a) * pr], [0, a, 0]);
    b.addBox('tank_obsidian', 0.096, 0.054, 0.072, 0, 0, 0);
    b.addBox('tank_lens_backing', 0.076, 0.034, 0.016, 0, 0, 0.028);
    b.addBox(opticMat, 0.072, 0.028, 0.010, 0, 0, 0.039);
    b.popMatrix();
  }
}

// ---------------------------------------------------------------------------
// High-Detail Cameras, Multi-Lens EO/IR Sights & Sensor Arrays (v14)
// ---------------------------------------------------------------------------

/**
 * Rheinmetall SEOSS-inspired flat-topped circular-cylindrical panoramic commander/gunner sight.
 * Features a 16-bolt circular mounting flange, outer armored blast collar, asymmetric dual-bay
 * machined-bezel optical cutout (wide mirrored Germanium IR window + 3-lens vertical daylight/LRF
 * channel), wiper arm, washer nozzles, side cable conduit, and yellow laser-hazard placard.
 */
export function addDetailedSeossSight(
  b: MeshBatcher,
  baseMat: MaterialKey,
  darkMat: MaterialKey,
  accentGlass: MaterialKey,
  x: number,
  y: number,
  z: number,
  scale = 1.0,
  yaw = 0
): void {
  const s = scale;
  b.pushTransform([x, y, z], [0, yaw, 0]);
  const hex = (rad: number, zStretch = 1.04): Array<[number, number]> => [
    [-0.56 * rad, 1.02 * rad * zStretch],
    [0.56 * rad, 1.02 * rad * zStretch],
    [1.04 * rad, 0.14 * rad * zStretch],
    [0.74 * rad, -0.98 * rad * zStretch],
    [-0.74 * rad, -0.98 * rad * zStretch],
    [-1.04 * rad, 0.14 * rad * zStretch],
  ];
  // Bolted octagonal armored base collar + dark azimuth neck
  addChinedShell(
    b,
    darkMat,
    [
      { y: 0, xz: hex(0.24 * s, 1.06), mat: darkMat },
      { y: 0.048 * s, xz: hex(0.22 * s, 1.04), mat: 'tank_obsidian' },
      { y: 0.098 * s, xz: hex(0.185 * s, 1.02) },
    ],
    'tank_obsidian',
    darkMat
  );
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    b.addCylinder('tank_steel_worn', 0.009 * s, 0.010 * s, 0.012 * s, 6, Math.sin(a) * 0.21 * s, 0.054 * s, Math.cos(a) * 0.21 * s);
  }
  // Sharp-edged chamfered hexagonal armored PERI/SEOSS sight head (Image 10 aesthetic!)
  addChinedShell(
    b,
    baseMat,
    [
      { y: 0.098 * s, xz: hex(0.195 * s), mat: darkMat },
      { y: 0.155 * s, xz: hex(0.212 * s), mat: baseMat },
      { y: 0.425 * s, xz: hex(0.198 * s), mat: darkMat },
      { y: 0.472 * s, xz: hex(0.158 * s) },
    ],
    baseMat,
    darkMat
  );
  // Flat beveled top GPS/diagnostic plate + rear beveled visor cap
  addBeveledBox(b, 'tank_obsidian', 0.16 * s, 0.026 * s, 0.16 * s, 0, 0.486 * s, -0.02 * s, 0.01 * s);
  // Twin sharp angled armored cheek visor walls framing the deep recessed optical cavity
  for (const side of [-1, 1] as const) {
    b.addBox(baseMat, 0.042 * s, 0.31 * s, 0.125 * s, side * 0.148 * s, 0.285 * s, 0.185 * s);
    b.addBox(darkMat, 0.032 * s, 0.036 * s, 0.135 * s, side * 0.148 * s, 0.435 * s, 0.185 * s);
  }
  // Overhanging upper optical brow visor hood + lower drip sill
  b.addBox(darkMat, 0.335 * s, 0.032 * s, 0.115 * s, 0, 0.440 * s, 0.202 * s);
  b.addBox(darkMat, 0.32 * s, 0.024 * s, 0.09 * s, 0, 0.138 * s, 0.190 * s);
  // Deep recessed matte-black baffled optical cavity (so real transmissive glass refracts genuine depth!)
  b.addBox('tank_obsidian', 0.258 * s, 0.288 * s, 0.075 * s, 0, 0.285 * s, 0.165 * s);
  b.addBox('tank_lens_backing', 0.242 * s, 0.268 * s, 0.018 * s, 0, 0.285 * s, 0.198 * s);

  // RIGHT BAY: wide recessed AR-coated ruby/magenta or Germanium thermal mirror window + machined silver bezel!
  b.addBox('tank_bezel_silver', 0.132 * s, 0.222 * s, 0.028 * s, -0.052 * s, 0.296 * s, 0.214 * s);
  b.addBox('tank_lens_backing', 0.110 * s, 0.198 * s, 0.030 * s, -0.052 * s, 0.296 * s, 0.216 * s);
  // Internal metallic iris ring visible through the AR-coated glass pane!
  b.pushTransform([-0.052 * s, 0.296 * s, 0.226 * s], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('tank_lens_aperture', 0.044 * s, 0.048 * s, 0.014 * s, 14, 0, 0, 0);
  b.addCylinder('tank_lens_germanium', 0.032 * s, 0.032 * s, 0.008 * s, 14, 0, 0.008 * s, 0);
  b.popMatrix();
  // Real physical transmissive AR-coated outer ruby-magenta glass window (Image 10 signature!)
  b.addBox('tank_lens_ruby', 0.112 * s, 0.202 * s, 0.010 * s, -0.052 * s, 0.296 * s, 0.236 * s);
  // Slanted upper beveled Germanium thermal window brow segment
  b.pushTransform([-0.052 * s, 0.408 * s, 0.210 * s], [-0.56, 0, 0]);
  b.addBox('tank_bezel_silver', 0.128 * s, 0.046 * s, 0.016 * s, 0, 0, 0);
  b.addBox('tank_lens_germanium', 0.108 * s, 0.034 * s, 0.012 * s, 0, 0, 0.008 * s);
  b.popMatrix();

  // LEFT BAY: tall narrow 3-lens vertical daylight HD + LRF emitter + receiver stack!
  b.addBox('tank_bezel_silver', 0.088 * s, 0.258 * s, 0.026 * s, 0.072 * s, 0.282 * s, 0.214 * s);
  b.addBox('tank_lens_backing', 0.070 * s, 0.238 * s, 0.024 * s, 0.072 * s, 0.282 * s, 0.220 * s);
  // 1) Upper circular daylight HD camera barrel w/ baffled interior, iris ring & physical sapphire glass
  b.pushTransform([0.072 * s, 0.352 * s, 0.228 * s], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('tank_gun_steel', 0.028 * s, 0.032 * s, 0.024 * s, 14, 0, 0, 0);
  b.addCylinder('tank_lens_backing', 0.022 * s, 0.022 * s, 0.025 * s, 14, 0, 0.001 * s, 0);
  b.addCylinder('tank_lens_aperture', 0.019 * s, 0.021 * s, 0.008 * s, 14, 0, 0.008 * s, 0);
  b.addCylinder('tank_bezel_silver', 0.025 * s, 0.025 * s, 0.007 * s, 14, 0, 0.013 * s, 0);
  b.addCylinder('tank_optic_cyan', 0.020 * s, 0.020 * s, 0.006 * s, 14, 0, 0.017 * s, 0);
  b.popMatrix();
  // 2) Mid AR-coated LRF emitter aperture (physical sapphire/ruby glass over dark recess)
  b.addBox('tank_lens_backing', 0.048 * s, 0.058 * s, 0.014 * s, 0.072 * s, 0.282 * s, 0.228 * s);
  b.addBox(accentGlass, 0.044 * s, 0.054 * s, 0.008 * s, 0.072 * s, 0.282 * s, 0.238 * s);
  // 3) Lower circular emerald/ruby laser receiver photodiode
  b.pushTransform([0.072 * s, 0.218 * s, 0.230 * s], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('tank_bezel_silver', 0.018 * s, 0.018 * s, 0.012 * s, 12, 0, 0, 0);
  b.addCylinder('tank_lens_backing', 0.013 * s, 0.013 * s, 0.012 * s, 12, 0, 0.002 * s, 0);
  b.addCylinder('tank_lens_emerald', 0.012 * s, 0.012 * s, 0.006 * s, 12, 0, 0.009 * s, 0);
  b.popMatrix();

  // Tiny windshield wiper arm & twin circular washer nozzles below right bay
  b.pushTransform([-0.052 * s, 0.172 * s, 0.242 * s], [0, 0, 0.18]);
  b.addBox('tank_steel_worn', 0.095 * s, 0.009 * s, 0.010 * s, 0, 0, 0);
  b.popMatrix();
  b.pushTransform([-0.012 * s, 0.162 * s, 0.238 * s], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('tank_gun_steel', 0.013 * s, 0.013 * s, 0.018 * s, 8, 0, 0, 0);
  b.popMatrix();

  // Yellow laser-hazard placard + drooping side braided armored power cable loop (Image 10!)
  b.addBox('tank_hazard_yellow', 0.008 * s, 0.044 * s, 0.036 * s, 0.175 * s, 0.352 * s, 0.182 * s);
  const cablePts = [
    v3(-0.205 * s, 0.31 * s, -0.02 * s),
    v3(-0.248 * s, 0.24 * s, -0.04 * s),
    v3(-0.258 * s, 0.15 * s, -0.03 * s),
    v3(-0.228 * s, 0.09 * s, -0.02 * s),
    v3(-0.185 * s, 0.07 * s, -0.02 * s),
  ];
  b.addTube('tank_obsidian', cablePts, 0.014 * s, 6, true, true);
  b.addCylinder('tank_steel_worn', 0.020 * s, 0.020 * s, 0.016 * s, 8, -0.202 * s, 0.31 * s, -0.02 * s);
  b.popMatrix();
}

/**
 * Compact high-detail EOSS multi-lens camera pod (for RWS stations & gunner primary sights).
 * Includes stepped circular lens barrel, silver retainer ring, ruby laser designator, sapphire
 * daylight aperture, yellow laser-hazard badge, overhanging visor hood & optional open shutter doors.
 */
export function addEossCameraPod(
  b: MeshBatcher,
  baseMat: MaterialKey,
  darkMat: MaterialKey,
  glassMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  scale = 1.0,
  yaw = 0,
  pitch = 0,
  hasShutters = false
): void {
  const s = scale;
  b.pushTransform([x, y, z], [pitch, yaw, 0]);
  addBeveledBox(b, baseMat, 0.40 * s, 0.28 * s, 0.34 * s, 0, 0, 0, 0.035 * s, darkMat);
  // Overhanging armored eyebrow visor flap
  b.pushTransform([0, 0.132 * s, 0.175 * s], [0.18, 0, 0]);
  b.addBox(darkMat, 0.42 * s, 0.022 * s, 0.11 * s, 0, 0, 0);
  b.popMatrix();
  // Deep recessed front optical face w/ matte-black baffle interior & multi-element real physical lenses!
  b.addBox('tank_obsidian', 0.33 * s, 0.20 * s, 0.05 * s, 0, -0.008 * s, 0.152 * s);
  b.addBox('tank_lens_backing', 0.30 * s, 0.175 * s, 0.016 * s, 0, -0.008 * s, 0.174 * s);
  // Primary large stepped circular lens barrel: baffle cavity + iris diaphragm + Germanium mirror + AR ruby glass!
  b.pushTransform([-0.055 * s, -0.008 * s, 0.184 * s], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('tank_gun_steel', 0.068 * s, 0.076 * s, 0.042 * s, 16, 0, 0, 0);
  b.addCylinder('tank_lens_backing', 0.056 * s, 0.056 * s, 0.040 * s, 16, 0, 0.002 * s, 0);
  b.addCylinder('tank_lens_aperture', 0.046 * s, 0.052 * s, 0.012 * s, 16, 0, 0.014 * s, 0);
  b.addCylinder('tank_lens_germanium', 0.032 * s, 0.032 * s, 0.008 * s, 16, 0, 0.020 * s, 0);
  b.addCylinder('tank_bezel_silver', 0.061 * s, 0.061 * s, 0.010 * s, 16, 0, 0.024 * s, 0);
  b.addCylinder('tank_lens_ruby', 0.052 * s, 0.052 * s, 0.007 * s, 16, 0, 0.029 * s, 0);
  b.popMatrix();
  // Secondary circular sapphire daylight camera lens w/ iris recess
  b.pushTransform([0.088 * s, 0.042 * s, 0.184 * s], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('tank_gun_steel', 0.032 * s, 0.036 * s, 0.028 * s, 14, 0, 0, 0);
  b.addCylinder('tank_lens_backing', 0.025 * s, 0.025 * s, 0.026 * s, 14, 0, 0.002 * s, 0);
  b.addCylinder('tank_lens_aperture', 0.019 * s, 0.022 * s, 0.007 * s, 14, 0, 0.011 * s, 0);
  b.addCylinder('tank_bezel_silver', 0.027 * s, 0.027 * s, 0.007 * s, 14, 0, 0.016 * s, 0);
  b.addCylinder(glassMat, 0.022 * s, 0.022 * s, 0.006 * s, 14, 0, 0.020 * s, 0);
  b.popMatrix();
  // Tertiary circular emerald laser-designator aperture
  b.pushTransform([0.088 * s, -0.042 * s, 0.184 * s], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('tank_gun_steel', 0.024 * s, 0.028 * s, 0.024 * s, 12, 0, 0, 0);
  b.addCylinder('tank_lens_backing', 0.018 * s, 0.018 * s, 0.022 * s, 12, 0, 0.002 * s, 0);
  b.addCylinder('tank_bezel_silver', 0.020 * s, 0.020 * s, 0.006 * s, 12, 0, 0.013 * s, 0);
  b.addCylinder('tank_lens_emerald', 0.016 * s, 0.016 * s, 0.006 * s, 12, 0, 0.016 * s, 0);
  b.popMatrix();
  // Tiny yellow laser-hazard warning triangle/square badge + mounting studs
  b.addBox('tank_hazard_yellow', 0.038 * s, 0.034 * s, 0.010 * s, 0.028 * s, -0.056 * s, 0.182 * s);
  b.addBox('tank_steel_worn', 0.11 * s, 0.008 * s, 0.010 * s, -0.055 * s, -0.086 * s, 0.190 * s);
  // Optional hinged side ballistic armor shutter doors swung wide open
  if (hasShutters) {
    for (const side of [-1, 1] as const) {
      b.pushTransform([side * 0.215 * s, -0.008 * s, 0.205 * s], [0, side * 0.62, 0]);
      b.addBox(darkMat, 0.026 * s, 0.22 * s, 0.14 * s, 0, 0, 0);
      b.popMatrix();
    }
  }
  // Side cable gland
  b.pushTransform([0.205 * s, -0.04 * s, -0.04 * s], [0, 0, Math.PI * 0.5]);
  b.addCylinder('tank_obsidian', 0.018 * s, 0.020 * s, 0.08 * s, 8, 0, 0, 0);
  b.popMatrix();
  b.popMatrix();
}

/** 360° sharp-edged hexagonal Laser Warning Receiver (LWR) pod with 4 cardinal quartz detector eyes. */
export function addLwrDrum(
  b: MeshBatcher,
  darkMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  scale = 1.0,
  eyeMat: MaterialKey = 'tank_lens_emerald'
): void {
  const s = scale;
  b.pushTransform([x, y, z], [0, 0, 0]);
  b.addCylinder('tank_steel_track', 0.068 * s, 0.078 * s, 0.022 * s, 6, 0, 0.011 * s, 0);
  b.addCylinder(darkMat, 0.056 * s, 0.060 * s, 0.095 * s, 6, 0, 0.068 * s, 0);
  b.addCylinder('tank_obsidian', 0.062 * s, 0.056 * s, 0.018 * s, 6, 0, 0.122 * s, 0);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
    b.pushTransform([Math.sin(a) * 0.050 * s, 0.072 * s, Math.cos(a) * 0.050 * s], [Math.PI * 0.5, a, 0]);
    b.addCylinder('tank_obsidian', 0.020 * s, 0.022 * s, 0.020 * s, 10, 0, 0, 0);
    b.addCylinder('tank_lens_backing', 0.015 * s, 0.015 * s, 0.018 * s, 10, 0, 0.002 * s, 0);
    b.addCylinder(eyeMat, 0.014 * s, 0.014 * s, 0.006 * s, 10, 0, 0.011 * s, 0);
    b.popMatrix();
  }
  b.popMatrix();
}

/** Stacked sharp-edged octagonal 360° LiDAR / mm-wave radar housing with mirrored germanium band & finned cap. */
export function addLidarRadarDrum(
  b: MeshBatcher,
  baseMat: MaterialKey,
  darkMat: MaterialKey,
  ledMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  r = 0.19,
  h = 0.22,
  hasFins = true
): void {
  const oct = (rad: number): Array<[number, number]> =>
    Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      return [Math.sin(a) * rad, Math.cos(a) * rad];
    });
  b.pushTransform([x, y, z], [0, 0, 0]);
  addChinedShell(
    b,
    darkMat,
    [
      { y: 0, xz: oct(r * 1.12), mat: darkMat },
      { y: h * 0.18, xz: oct(r * 1.04), mat: baseMat },
      { y: h * 0.36, xz: oct(r * 1.02) },
    ],
    baseMat,
    darkMat
  );
  // Mirrored octagonal Germanium optical scanner band (keeps dark backing core inside)
  b.addCylinder('tank_lens_backing', r * 0.88, r * 0.88, h * 0.36, 12, 0, h * 0.54, 0);
  b.addCylinder('tank_lens_germanium', r * 0.96, r * 0.96, h * 0.36, 8, 0, h * 0.54, 0);
  for (const s of [-1, 1]) {
    b.addBox(ledMat, 0.032, h * 0.08, 0.022, 0, h * 0.26, s * r * 1.01);
  }
  addChinedShell(
    b,
    baseMat,
    [
      { y: h * 0.72, xz: oct(r * 1.02), mat: darkMat },
      { y: h * 0.92, xz: oct(r * 1.02), mat: baseMat },
      { y: h * 1.04, xz: oct(r * 0.84) },
    ],
    baseMat,
    darkMat
  );
  if (hasFins) {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI;
      b.pushTransform([0, h * 1.055, 0], [0, a, 0]);
      b.addBox('tank_gun_steel', r * 1.48, 0.016, 0.014, 0, 0, 0);
      b.popMatrix();
    }
  }
  b.popMatrix();
}

/** KNDS Leclerc Evolution-style 4-arm cross acoustic gunshot-detection mast w/ flat GPS puck. */
export function addAcousticCrossMast(
  b: MeshBatcher,
  baseMat: MaterialKey,
  darkMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  h = 0.72
): void {
  b.pushTransform([x, y, z], [0, 0, 0]);
  addBoltedFlangeRing(b, darkMat, 'tank_steel_worn', 0, 0, 0, 0.055, 0.095, 0.028, 8, 14);
  b.addCylinder(baseMat, 0.032, 0.054, h, 12, 0, h * 0.5 + 0.02, 0);
  const crossY = h * 0.76;
  b.addCylinder(darkMat, 0.056, 0.056, 0.075, 12, 0, crossY, 0);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    b.pushTransform([Math.sin(a) * 0.12, crossY, Math.cos(a) * 0.12], [0, a, 0]);
    b.addBox(darkMat, 0.024, 0.024, 0.22, 0, 0, 0);
    b.addCylinder('tank_bezel_silver', 0.024, 0.024, 0.024, 10, 0, 0.020, 0.105);
    b.addCylinder('tank_obsidian', 0.028, 0.026, 0.048, 10, 0, 0.054, 0.105);
    b.popMatrix();
  }
  // Top vertical cylindrical mast probe + flat circular GPS disc puck
  b.addCylinder('tank_obsidian', 0.028, 0.032, 0.14, 10, 0, h + 0.06, 0);
  b.addCylinder(darkMat, 0.058, 0.062, 0.022, 14, 0, h + 0.14, 0);
  b.popMatrix();
}

/** Multi-aperture recessed armored driver vision camera bar (center thermal + twin daylight lenses). */
export function addDriverVisionBar(
  b: MeshBatcher,
  baseMat: MaterialKey,
  darkMat: MaterialKey,
  glassMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  w = 0.56
): void {
  b.pushTransform([x, y, z], [0, 0, 0]);
  addBeveledBox(b, darkMat, w, 0.105, 0.16, 0, 0.052, 0, 0.02, baseMat);
  b.addBox('tank_obsidian', w * 0.88, 0.062, 0.035, 0, 0.052, 0.072);
  // Center wide Germanium thermal window w/ recessed backing + ruby AR glass edge
  b.addBox('tank_bezel_silver', w * 0.34, 0.050, 0.016, 0, 0.052, 0.088);
  b.addBox('tank_lens_backing', w * 0.30, 0.038, 0.014, 0, 0.052, 0.092);
  b.addBox('tank_lens_germanium', w * 0.28, 0.034, 0.008, 0, 0.052, 0.100);
  // Twin flank circular sapphire daylight cameras w/ baffled cavity
  for (const s of [-1, 1]) {
    b.pushTransform([s * w * 0.30, 0.052, 0.089], [Math.PI * 0.5, 0, 0]);
    b.addCylinder('tank_bezel_silver', 0.022, 0.024, 0.014, 12, 0, 0, 0);
    b.addCylinder('tank_lens_backing', 0.017, 0.017, 0.013, 12, 0, 0.002, 0);
    b.addCylinder(glassMat, 0.016, 0.016, 0.006, 12, 0, 0.009, 0);
    b.popMatrix();
  }
  b.popMatrix();
}

/** Flush compact 360° situational-awareness (SAS) corner micro-camera pod. */
export function addSasCameraPod(
  b: MeshBatcher,
  darkMat: MaterialKey,
  glassMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  rot: [number, number, number]
): void {
  b.pushTransform([x, y, z], rot);
  b.addBox(darkMat, 0.115, 0.072, 0.075, 0, 0, 0);
  b.pushTransform([0, 0, 0.038], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('tank_gun_steel', 0.024, 0.028, 0.020, 12, 0, 0, 0);
  b.addCylinder('tank_lens_backing', 0.018, 0.018, 0.019, 12, 0, 0.002, 0);
  b.addCylinder('tank_bezel_silver', 0.020, 0.020, 0.006, 12, 0, 0.011, 0);
  b.addCylinder(glassMat, 0.015, 0.015, 0.005, 12, 0, 0.015, 0);
  b.popMatrix();
  b.popMatrix();
}

/** Flush octagonal beveled AESA phased-array radar panel with 2×2 crosshair seam grid. */
export function addAesaPanel(
  b: MeshBatcher,
  frameMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  wZ: number,
  hY: number,
  thick: number,
  rot: [number, number, number]
): void {
  b.pushTransform([x, y, z], rot);
  const oct = (s: number): Array<[number, number]> => {
    const hw = wZ * 0.5 * s;
    const hh = hY * 0.5 * s;
    const c = Math.min(hw, hh) * 0.42;
    return [
      [-hw + c, hh], [hw - c, hh], [hw, hh - c], [hw, -hh + c],
      [hw - c, -hh], [-hw + c, -hh], [-hw, -hh + c], [-hw, hh - c],
    ];
  };
  addLoftedShroudZ(
    b,
    frameMat,
    [
      { z: -0.06, xy: oct(1.06), mat: frameMat },
      { z: thick * 0.60, xy: oct(0.88), mat: 'tank_obsidian' },
      { z: thick, xy: oct(0.76) },
    ],
    true,
    true,
    'tank_aesa_array'
  );
  b.addBox('tank_obsidian', wZ * 0.72, 0.014, 0.012, 0, 0, thick + 0.002);
  b.addBox('tank_obsidian', 0.014, hY * 0.72, 0.012, 0, 0, thick + 0.002);
  b.popMatrix();
}

/** Sleek flush matte-black headlight mask with multi-dot LED projectors or a DRL strip. */
export function addStealthHeadlights(
  b: MeshBatcher,
  xOff: number,
  y: number,
  z: number,
  w: number,
  h: number,
  yawIn: number,
  pitch: number,
  mode: 'dots5' | 'dual-proj' | 'triple-proj' | 'drl-strip'
): void {
  for (const s of [-1, 1] as const) {
    b.pushTransform([s * xOff, y, z], [pitch, s * yawIn, 0]);
    b.addBox('tank_obsidian', w, h, 0.08, 0, 0, 0);
    if (mode === 'drl-strip') {
      b.addBox('tank_led_white', w * 0.88, h * 0.30, 0.025, 0, h * 0.16, 0.036);
      b.addBox('tank_led_amber', w * 0.22, h * 0.24, 0.025, s * w * 0.30, -h * 0.20, 0.036);
    } else if (mode === 'dots5') {
      b.addBox('tank_led_white', h * 0.62, h * 0.56, 0.025, s * w * 0.28, -h * 0.04, 0.038);
      for (let i = 0; i < 5; i++) {
        const lx = -s * w * 0.02 - s * i * (w * 0.085);
        b.addBox('tank_led_white', 0.022, 0.018, 0.025, lx, h * 0.12, 0.038);
      }
    } else if (mode === 'triple-proj') {
      for (let i = -1; i <= 1; i++) {
        b.pushTransform([i * w * 0.28, 0, 0.038], [Math.PI * 0.5, 0, 0]);
        b.addCylinder('tank_bezel_silver', h * 0.28, h * 0.28, 0.018, 10, 0, 0, 0);
        b.addCylinder(i === s ? 'tank_led_amber' : 'tank_led_white', h * 0.20, h * 0.20, 0.014, 10, 0, 0.008, 0);
        b.popMatrix();
      }
    } else {
      for (const ox of [-w * 0.20, w * 0.14]) {
        b.pushTransform([ox, 0, 0.036], [Math.PI * 0.5, 0, 0]);
        b.addCylinder('tank_bezel_silver', h * 0.30, h * 0.30, 0.016, 10, 0, 0, 0);
        b.addCylinder('tank_led_white', h * 0.23, h * 0.23, 0.014, 10, 0, 0.008, 0);
        b.popMatrix();
      }
    }
    b.popMatrix();
  }
}

/** Heavy forged U-shackle recovery tow hook on hull bow or rear transom. */
export function addTowShackle(b: MeshBatcher, x: number, y: number, z: number, scale = 1.0): void {
  const s = scale;
  b.pushTransform([x, y, z], [0, 0, 0]);
  b.addBox('tank_steel_track', 0.075 * s, 0.14 * s, 0.18 * s, 0, 0, 0);
  b.pushTransform([0, -0.05 * s, 0.06 * s], [0, 0, Math.PI * 0.5]);
  b.addCylinder('tank_steel_worn', 0.022 * s, 0.022 * s, 0.12 * s, 8, 0, 0, 0);
  b.popMatrix();
  b.pushTransform([0, -0.075 * s, 0.06 * s], [Math.PI * 0.5, 0, 0]);
  b.addTorus('tank_steel_worn', 0.068 * s, 0.020 * s, 10, 6, Math.PI, true);
  b.popMatrix();
  b.popMatrix();
}

/** Multi-tube smoke/countermeasure grenade discharger rack with cylindrical tubes & dust caps. */
export function addSmokeBank(
  b: MeshBatcher,
  frameMat: MaterialKey,
  x: number,
  y: number,
  z: number,
  rows: number,
  cols: number,
  yaw: number,
  pitch: number,
  scale = 1.0
): void {
  const s = scale;
  b.pushTransform([x, y, z], [pitch, yaw, 0]);
  const sp = 0.088 * s;
  const w = Math.max(0.14 * s, cols * sp + 0.06 * s);
  const h = Math.max(0.14 * s, rows * sp + 0.06 * s);
  addBeveledBox(b, frameMat, w, h, 0.14 * s, 0, 0, 0, 0.02 * s);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lx = (c - (cols - 1) * 0.5) * sp;
      const ly = (r - (rows - 1) * 0.5) * sp;
      b.pushTransform([lx, ly, 0.095 * s], [Math.PI * 0.5, 0, 0]);
      b.addCylinder('tank_gun_steel', 0.032 * s, 0.035 * s, 0.14 * s, 8, 0, 0, 0);
      b.addCylinder('tank_steel_worn', 0.028 * s, 0.028 * s, 0.014 * s, 8, 0, 0.072 * s, 0);
      b.popMatrix();
    }
  }
  b.popMatrix();
}

/** Flat-PBR louvered engine deck radiator grille. */
export function addEngineGrille(
  b: MeshBatcher,
  frameMat: MaterialKey,
  cx: number,
  y: number,
  cz: number,
  w: number,
  len: number,
  bars = 8
): void {
  addBeveledBox(b, frameMat, w + 0.10, 0.045, len + 0.10, cx, y + 0.018, cz, 0.018);
  b.addBox('tank_gun_bore', w, 0.028, len, cx, y + 0.028, cz);
  for (let i = 0; i < bars; i++) {
    const t = (i + 0.5) / bars - 0.5;
    b.addBox('tank_steel_track', w - 0.03, 0.016, (len / bars) * 0.42, cx, y + 0.039, cz + t * len);
  }
}

export function addPeriscope(
  b: MeshBatcher,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  mat: MaterialKey = 'tank_obsidian',
  glass: MaterialKey = 'tank_lens_sapphire'
): void {
  b.pushTransform([x, y, z], [0, yaw, 0]);
  b.addBox(mat, 0.15, 0.072, 0.12, 0, 0.036, 0);
  b.addBox('tank_bezel_silver', 0.122, 0.042, 0.016, 0, 0.038, 0.056);
  b.addBox(glass, 0.106, 0.030, 0.012, 0, 0.038, 0.062);
  b.popMatrix();
}

/** Cylindrical-pedestal Remote Weapon Stations (all upgraded with high-detail multi-lens EOSS camera pods!). */
export function addStealthRWS(
  b: MeshBatcher,
  style: 'xm914-30mm' | 'natter-kf51' | 'armata-drum' | 'arc-30mm' | 'arx30-cyl',
  pal: TankPalette,
  x: number,
  y: number,
  z: number,
  yaw = 0
): void {
  b.pushTransform([x, y, z], [0, yaw, 0]);
  if (style === 'xm914-30mm') {
    b.addCylinder(pal.dark, 0.28, 0.30, 0.048, 6, 0, 0.024, 0);
    b.addCylinder(pal.dark, 0.20, 0.24, 0.12, 6, 0, 0.10, 0);
    addBeveledBox(b, pal.base, 0.36, 0.28, 0.62, 0, 0.30, 0, 0.045);
    addBeveledBox(b, pal.dark, 0.22, 0.30, 0.42, 0.28, 0.29, -0.02, 0.035);
    addEossCameraPod(b, pal.base, pal.dark, pal.optic, -0.32, 0.30, 0.08, 0.68, 0, 0, false);
    b.pushTransform([0, 0.36, 0.28], [Math.PI * 0.5, 0, 0]);
    b.addCylinder('tank_gun_steel', 0.028, 0.040, 1.40, 10, 0, 0.70, 0);
    b.addCylinder('tank_obsidian', 0.046, 0.038, 0.16, 10, 0, 1.40, 0);
    b.popMatrix();
  } else if (style === 'natter-kf51') {
    b.addCylinder(pal.dark, 0.24, 0.26, 0.042, 6, 0, 0.021, 0);
    b.addCylinder(pal.dark, 0.17, 0.20, 0.10, 6, 0, 0.085, 0);
    addBeveledBox(b, pal.base, 0.40, 0.28, 0.54, 0, 0.26, 0, 0.055, pal.dark);
    b.addBox(pal.accent, 0.42, 0.048, 0.26, 0, 0.31, -0.08);
    addEossCameraPod(b, pal.base, pal.dark, pal.optic, -0.26, 0.27, 0.08, 0.62, 0, 0, false);
    addSmokeBank(b, pal.carbon, 0.28, 0.28, 0.06, 4, 1, 0.18, -0.35, 0.72);
    b.pushTransform([0.08, 0.32, 0.26], [Math.PI * 0.5, 0, 0]);
    b.addCylinder('tank_gun_steel', 0.020, 0.028, 0.96, 8, 0, 0.48, 0);
    b.popMatrix();
  } else if (style === 'armata-drum') {
    // Sharp-edged faceted hexagonal RWS station (v15, matching concept MBT reference!)
    const hex = (r: number) => buildHexTurretRing(0, 0, r, 'stealth-hex', 1.0, 1.08, 1.05);
    addChinedShell(
      b,
      pal.dark,
      [
        { y: 0, xz: hex(0.30), mat: pal.dark },
        { y: 0.055, xz: hex(0.28), mat: pal.carbon },
        { y: 0.15, xz: hex(0.24) },
      ],
      pal.carbon,
      pal.dark
    );
    addChinedShell(
      b,
      pal.base,
      [
        { y: 0.15, xz: hex(0.26), mat: pal.dark },
        { y: 0.28, xz: hex(0.29), mat: pal.base },
        { y: 0.46, xz: hex(0.26), mat: pal.dark },
        { y: 0.52, xz: hex(0.20) },
      ],
      pal.base,
      pal.dark
    );
    addSideProfile(
      b,
      pal.base,
      [[-0.58, 0.16], [-0.66, 0.38], [-0.34, 0.48], [-0.10, 0.42], [-0.16, 0.14]],
      -0.20,
      0.20
    );
    addEossCameraPod(b, pal.base, pal.dark, pal.optic, -0.02, 0.34, 0.22, 0.68, 0, 0, false);
    b.addTube('tank_obsidian', [v3(-0.24, 0.33, 0.14), v3(-0.32, 0.24, 0.06), v3(-0.28, 0.14, 0.0)], 0.012, 5, true, true);
    b.pushTransform([0.18, 0.38, 0.18], [Math.PI * 0.5, 0, 0]);
    b.addCylinder('tank_gun_steel', 0.020, 0.028, 0.98, 8, 0, 0.49, 0);
    b.popMatrix();
  } else if (style === 'arx30-cyl') {
    // Sharp-edged chamfered hexagonal ARX30 30 mm RWS turret (v15, matching Image 9 & 10!)
    const hex = (r: number) => buildHexTurretRing(0, 0, r, 'wide-hex', 1.06, 1.04, 1.06);
    addChinedShell(
      b,
      pal.dark,
      [
        { y: 0, xz: hex(0.32), mat: pal.dark },
        { y: 0.06, xz: hex(0.29), mat: pal.carbon },
        { y: 0.16, xz: hex(0.25) },
      ],
      pal.carbon,
      pal.dark
    );
    addChinedShell(
      b,
      pal.base,
      [
        { y: 0.16, xz: hex(0.30), mat: pal.dark },
        { y: 0.27, xz: hex(0.34), mat: pal.base },
        { y: 0.42, xz: hex(0.31), mat: pal.dark },
        { y: 0.48, xz: hex(0.24) },
      ],
      pal.base,
      pal.dark
    );
    addBeveledBox(b, pal.carbon, 0.30, 0.22, 0.34, 0, 0.32, -0.28, 0.035);
    addEossCameraPod(b, pal.base, pal.dark, pal.optic, 0.30, 0.34, 0.16, 0.68, 0, 0, false);
    b.addTube('tank_obsidian', [v3(0.42, 0.32, 0.08), v3(0.46, 0.22, 0.02), v3(0.32, 0.13, -0.02)], 0.012, 5, true, true);
    b.pushTransform([-0.14, 0.32, 0.24], [Math.PI * 0.5, 0, 0]);
    b.addCylinder('tank_gun_steel', 0.028, 0.038, 1.32, 10, 0, 0.66, 0);
    b.addCylinder('tank_obsidian', 0.045, 0.036, 0.14, 10, 0, 1.32, 0);
    b.popMatrix();
  } else {
    // KNDS ARC-3 compact counter-drone 30 mm RWS
    b.addCylinder(pal.dark, 0.24, 0.26, 0.042, 6, 0, 0.021, 0);
    b.addCylinder(pal.dark, 0.18, 0.21, 0.10, 6, 0, 0.085, 0);
    addBeveledBox(b, pal.base, 0.36, 0.24, 0.52, 0, 0.25, 0, 0.05, pal.dark);
    addEossCameraPod(b, pal.base, pal.dark, pal.optic, 0.28, 0.26, 0.08, 0.64, 0, 0, false);
    b.pushTransform([-0.08, 0.27, 0.24], [Math.PI * 0.5, 0, 0]);
    b.addCylinder('tank_gun_steel', 0.024, 0.032, 1.22, 10, 0, 0.61, 0);
    b.popMatrix();
  }
  b.popMatrix();
}

export function addWhipAntenna(b: MeshBatcher, x: number, y: number, z: number, h = 1.65): void {
  b.addCylinder('tank_obsidian', 0.034, 0.048, 0.11, 10, x, y + 0.055, z);
  b.addCylinder('tank_steel_worn', 0.022, 0.022, 0.055, 8, x, y + 0.135, z); // spring coil base
  b.addCylinder('tank_gun_bore', 0.005, 0.011, h, 6, x, y + 0.15 + h * 0.5, z);
}

/** Slim tubular metallic grab rail mounted along turret roof/bustle edges. */
export function addGrabRail(
  b: MeshBatcher,
  x: number,
  y: number,
  z: number,
  len: number,
  yaw = 0
): void {
  b.pushTransform([x, y, z], [0, yaw, 0]);
  b.addBox('tank_steel_track', 0.018, 0.018, len, 0, 0.055, 0);
  for (const sz of [-len * 0.44, len * 0.44]) {
    b.addBox('tank_steel_track', 0.018, 0.055, 0.018, 0, 0.028, sz);
  }
  b.popMatrix();
}

export function buildMuzzleFlash(mats: MaterialLibrary, zPos: number, scale = 1.0): THREE.Group {
  const b = new MeshBatcher();
  b.pushTransform([0, 0, zPos], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('tank_muzzle_flash', 0.04 * scale, 0.42 * scale, 1.40 * scale, 8, 0, 0.68 * scale, 0);
  b.popMatrix();
  for (const s of [-1, 1]) {
    b.pushTransform([s * 0.36 * scale, 0, zPos + 0.12 * scale], [0, 0, -s * 1.15]);
    b.addCylinder('tank_muzzle_flash', 0.02 * scale, 0.22 * scale, 0.80 * scale, 7, 0, 0.36 * scale, 0);
    b.popMatrix();
  }
  const g = b.build('Tank_MuzzleFlash', mats);
  g.visible = false;
  g.scale.setScalar(0.0001);
  return g;
}

/** Crisp bolted circular turret-ring raceway collar seated atop the hull deck. */
export function addTurretRing(b: MeshBatcher, x: number, y: number, z: number, r: number, boltCount = 24): void {
  addBoltedFlangeRing(b, 'tank_gun_steel', 'tank_steel_worn', x, y, z, r * 0.94, r + 0.09, 0.055, boltCount, 32);
  b.addCylinder('tank_obsidian', r, r + 0.03, 0.095, 32, x, y + 0.048, z);
}

export function addExternalDrum(
  b: MeshBatcher,
  mat: MaterialKey,
  x: number,
  y: number,
  z: number,
  r: number,
  len: number
): void {
  b.pushTransform([x, y, z], [0, 0, Math.PI * 0.5]);
  b.addCylinder(mat, r, r, len, 14, 0, 0, 0);
  for (const s of [-0.36, 0.36]) {
    b.addCylinder('tank_obsidian', r + 0.012, r + 0.012, 0.04, 14, 0, s * len, 0);
  }
  b.popMatrix();
}

/** Flush angled 3-crew capsule armored hatch triplet across the forward hull deck w/ detailed driver vision bar. */
export function addCrewCapsuleHatches(b: MeshBatcher, pal: TankPalette, y: number, z: number): void {
  for (const sx of [-0.56, 0.0, 0.56]) {
    addCircularHatchDrum(b, pal.base, pal.dark, sx, y, z, 0.20, 0.055, 0, pal.optic);
  }
  addDriverVisionBar(b, pal.base, pal.dark, pal.optic, 0, y, z + 0.30, 0.62);
  addPeriscope(b, -0.56, y, z + 0.26, 0.16, 'tank_obsidian', pal.optic);
  addPeriscope(b, 0.56, y, z + 0.26, -0.16, 'tank_obsidian', pal.optic);
}

/** Assemble a complete tank hierarchy around a shared `hullSpringGroup` + articulated tracks + sim. */
export function finalizeTank(
  cls: TankClass,
  prefix: string,
  spec: TrackSpec,
  hullMesh: THREE.Group,
  skirtsGroup: THREE.Group,
  turretPivot: THREE.Group,
  gunPitchPivot: THREE.Group,
  barrelRecoil: THREE.Group,
  muzzleFlash: THREE.Object3D,
  mats: MaterialLibrary,
  dims: { lengthM: number; widthM: number; recoilDist: number; baseGunPitch: number },
  initialMode: TankDriveMode,
  initialSkirts: boolean,
  initialSweep: boolean
): BuiltTank {
  const root = new THREE.Group();
  root.name = `Tank_${prefix}`;

  const hullSpringGroup = new THREE.Group();
  hullSpringGroup.name = `${prefix}_HullSpring`;
  root.add(hullSpringGroup);

  hullSpringGroup.add(hullMesh);
  hullSpringGroup.add(skirtsGroup);
  hullSpringGroup.add(turretPivot);

  const trackL = buildTankTrackAssembly(spec, 1, mats, prefix);
  const trackR = buildTankTrackAssembly(spec, -1, mats, prefix);
  hullSpringGroup.add(trackL.group);
  hullSpringGroup.add(trackR.group);

  const tracks: [TrackAssemblyRig, TrackAssemblyRig] = [trackL, trackR];
  const animations = buildTankAnimationClips(tracks, turretPivot, gunPitchPivot, barrelRecoil, dims.recoilDist);
  const sim = createTankSimulation(
    {
      hullSpringGroup,
      turretPivot,
      gunPitchPivot,
      barrelRecoil,
      muzzleFlash,
      skirtsGroup,
      tracks,
      spec,
      recoilDist: dims.recoilDist,
      baseGunPitch: dims.baseGunPitch,
    },
    initialMode,
    initialSkirts,
    initialSweep
  );

  const cat = TANK_CATALOGUE[cls];
  return {
    root,
    spec,
    sim,
    animations,
    meta: {
      name: cat.label,
      subtitle: cat.desc,
      era: cat.era,
      weightClass: cat.weightClass,
      lengthM: dims.lengthM,
      widthM: dims.widthM,
      linkCountPerSide: trackL.linkCount,
    },
  };
}

import * as THREE from 'three';
import { addFernCluster, addHangingVine } from './envProps';
import { MeshBatcher, v3, type Vec3 } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import { clamp, createRng, lerp } from './rng';
import {
  DEFAULT_DAMAGE,
  type AnimatedRig,
  type DamageConfig,
  type TrainClass,
  type TrainCondition,
  type TrainVariant,
} from './types';

/** Real-world Stephenson standard gauge (1435 mm) — all trains sit flush on railhead y = 0.0, +Z forward. */
export const TRAIN_GAUGE = 1.435;
export const TRAIN_HALF_GAUGE = TRAIN_GAUGE * 0.5;
export const TRAIN_COUPLER_Y = 0.88;
export const TRAIN_RAIL_H = 0.172;

export interface TrainOptions {
  variant?: TrainVariant;
  damage?: DamageConfig;
  condition?: TrainCondition;
  /** Override sliding door openness (0 = closed, 1 = fully open). */
  doorOpen?: number;
  /** Override pantograph raise fraction for electric units (0 = stowed/collapsed, 1 = raised to wire). */
  pantograph?: number;
  /** Override shipping container / cargo livery seed or style on flatcars/boxcars. */
  liveryIndex?: number;
  /** Enable/disable headlights & marker lamps (defaults on only for intact/clean trains). */
  lightsOn?: boolean;
  /** Detach & drop one bogie (for catastrophic derailments). */
  detachFrontBogie?: boolean;
  /** Double-stack containers on flatcar (default true on abandoned/clean, randomized on wrecked). */
  doubleStack?: boolean;
  /** Keep flatcar empty (default false). */
  empty?: boolean;
  /** Add a wide-open breach/doorway drive-through race portal on compatible cars. */
  racePortal?: boolean;
  /** Optional car number index for metadata naming. */
  carIndex?: number;
}

export interface TrainPalette {
  variant: TrainVariant;
  condition: TrainCondition;
  locoBody: MaterialKey;
  locoHood: MaterialKey;
  locoStripe: MaterialKey;
  locoNose: MaterialKey;
  stainless: MaterialKey;
  roof: MaterialKey;
  underframe: MaterialKey;
  bogie: MaterialKey;
  wheelTread: MaterialKey;
  rustA: MaterialKey;
  rustB: MaterialKey;
  grime: MaterialKey;
  safety: MaterialKey;
  safetyRed: MaterialKey;
  metroStripe: MaterialKey;
  coachBody: MaterialKey;
  coachStripe: MaterialKey;
  boxBody: MaterialKey;
  tankBody: MaterialKey;
  cabooseBody: MaterialKey;
  glass: MaterialKey;
  headlight: MaterialKey;
  taillight: MaterialKey;
  amber: MaterialKey;
  wood: MaterialKey;
  seat: MaterialKey;
  ballast: MaterialKey;
  sleeper: MaterialKey;
  railWeb: MaterialKey;
  moss: MaterialKey;
  dust: MaterialKey | null;
  weathering: number; // 0 (clean) .. 1 (heavy apocalypse)
  overgrowth: number; // 0 .. 1
}

export interface TrainMeta {
  trainClass: TrainClass;
  variant: TrainVariant;
  condition: TrainCondition;
  length: number;
  halfLen: number;
  width: number;
  height: number;
  wheelRadius: number;
  gauge: number;
  couplers: {
    front: [number, number, number];
    rear: [number, number, number];
  };
  bogieNodes: string[];
  axleNodes: string[];
  doorNodes: string[];
  pantographNodes: string[];
}

export interface BuiltTrainCar {
  group: THREE.Group;
  meta: TrainMeta;
  bogies: THREE.Group[];
  axles: THREE.Group[];
  doors: Array<{ node: THREE.Object3D; restX: number; restZ: number; slideAxis: 'z'; dir: 1 | -1; travel: number }>;
  pantographs: THREE.Group[];
  bodyRoot: THREE.Group;
}

export function resolveTrainCondition(
  variant: TrainVariant,
  damage: DamageConfig,
  explicit?: TrainCondition
): TrainCondition {
  if (explicit) return explicit;
  if (variant === 'clean' && damage.severity < 0.25) return 'intact';
  if (damage.severity < 0.22) return 'intact';
  if (damage.severity < 0.58) return 'abandoned';
  return 'wrecked';
}

export function getTrainPalette(
  variant: TrainVariant,
  condition: TrainCondition,
  liveryIndex = 0,
  lightsOn?: boolean
): TrainPalette {
  const intact = condition === 'intact';
  const wrecked = condition === 'wrecked';
  const w = intact ? (variant === 'clean' ? 0.0 : 0.16) : wrecked ? 0.92 : 0.58;
  const lit = lightsOn ?? intact;
  const boxChoices: MaterialKey[] =
    variant === 'desert'
      ? ['train_box_oxide_fade', 'train_cont_ochre', 'train_box_oxide', 'train_box_blue']
      : variant === 'forest'
        ? ['train_box_green', 'train_box_oxide', 'train_box_oxide_fade', 'train_box_blue']
        : ['train_box_oxide', 'train_box_blue', 'train_box_green', 'train_box_oxide_fade'];
  const boxBody = boxChoices[Math.abs(liveryIndex) % boxChoices.length];

  const base: TrainPalette = {
    variant,
    condition,
    locoBody: 'train_loco_yellow',
    locoHood: 'train_loco_yellow',
    locoStripe: 'train_safety_red',
    locoNose: 'train_loco_yellow',
    stainless: intact ? 'train_stainless' : 'train_stainless_dull',
    roof: 'train_galv_roof',
    underframe: 'train_underframe',
    bogie: intact ? 'train_bogie_dark' : 'train_bogie_rust',
    wheelTread: intact ? 'train_rail_steel' : 'train_rail_rust',
    rustA: 'train_rust_heavy',
    rustB: 'train_rust_light',
    grime: 'train_grime_dark',
    safety: 'train_safety_yellow',
    safetyRed: 'train_safety_red',
    metroStripe: liveryIndex % 2 === 0 ? 'train_metro_teal' : 'train_metro_amber',
    coachBody: intact ? 'train_stainless' : 'train_stainless_dull',
    coachStripe: 'train_loco_navy',
    boxBody,
    tankBody: liveryIndex % 3 === 1 ? 'train_tank_white' : 'train_tank_black',
    cabooseBody: 'train_caboose_red',
    glass: 'train_glass',
    headlight: lit ? 'train_headlight' : 'train_headlight_off',
    taillight: lit ? 'train_taillight' : 'train_headlight_off',
    amber: lit ? 'train_glass_amber' : 'train_headlight_off',
    wood: 'train_wood_deck',
    seat: liveryIndex % 2 === 0 ? 'train_seat_blue' : 'train_seat_red',
    ballast: 'train_ballast_grey',
    sleeper: 'train_sleeper_wood',
    railWeb: 'train_rail_rust',
    moss: 'train_moss_bright',
    dust: null,
    weathering: w,
    overgrowth: 0,
  };

  if (variant === 'city') {
    return {
      ...base,
      locoBody: 'train_loco_navy',
      locoHood: 'train_loco_navy',
      locoStripe: 'train_metro_amber',
      locoNose: 'train_loco_orange',
      coachStripe: 'train_loco_crimson',
      sleeper: 'train_sleeper_conc',
      ballast: 'train_ballast_grey',
      overgrowth: intact ? 0 : wrecked ? 0.22 : 0.12,
    };
  }
  if (variant === 'desert') {
    return {
      ...base,
      locoBody: intact ? 'train_loco_yellow' : 'train_loco_yellow_fade',
      locoHood: intact ? 'train_loco_yellow' : 'train_loco_yellow_fade',
      locoNose: 'train_loco_orange',
      locoStripe: 'train_safety_red',
      coachStripe: 'train_loco_orange',
      ballast: 'train_ballast_tan',
      dust: intact ? null : 'train_dust_sand',
      overgrowth: 0,
    };
  }
  if (variant === 'forest') {
    return {
      ...base,
      locoBody: 'train_loco_olive',
      locoHood: 'train_loco_olive',
      locoNose: 'train_loco_yellow_fade',
      locoStripe: 'train_safety_yellow',
      coachBody: 'train_stainless_dull',
      coachStripe: 'train_box_green',
      ballast: 'train_ballast_moss',
      overgrowth: intact ? 0 : wrecked ? 0.95 : 0.62,
    };
  }
  if (variant === 'arctic') {
    return {
      ...base,
      locoBody: 'train_loco_slate',
      locoHood: 'train_loco_slate',
      locoNose: 'train_loco_orange',
      locoStripe: 'train_safety_yellow',
      coachStripe: 'train_loco_slate',
      ballast: 'train_ballast_grey',
      dust: intact ? null : 'train_snow_crust',
      overgrowth: 0,
    };
  }
  // 'clean' operational livery
  return {
    ...base,
    locoBody: 'train_loco_yellow',
    locoHood: 'train_loco_yellow',
    locoNose: 'train_loco_yellow',
    locoStripe: 'train_loco_navy',
    coachStripe: 'train_loco_navy',
    bogie: 'train_bogie_dark',
    wheelTread: 'train_rail_steel',
    overgrowth: 0,
  };
}

/**
 * Extrudes a 2D closed `(x, y)` cross-section polygon along Z from `z0` to `z1` (`z0 < z1`).
 * Automatically ensures CCW winding so all outward normals face strictly outward.
 */
export function addExtrudedZ(
  b: MeshBatcher,
  mat: MaterialKey,
  profileXY: ReadonlyArray<[number, number]>,
  z0: number,
  z1: number,
  opts: { capStart?: boolean; capEnd?: boolean; smoothSides?: boolean; capMat?: MaterialKey } = {}
): void {
  const { capStart = true, capEnd = true, smoothSides = false, capMat = mat } = opts;
  const n = profileXY.length;
  if (n < 3) return;
  const pts: Array<[number, number]> = profileXY.map(([x, y]) => [x, y]);
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const c = pts[(i + 1) % n];
    area2 += a[0] * c[1] - c[0] * a[1];
  }
  if (area2 < 0) pts.reverse();

  const za = Math.min(z0, z1);
  const zb = Math.max(z0, z1);

  const edgeN: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const c = pts[(i + 1) % n];
    const dx = c[0] - a[0];
    const dy = c[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    edgeN.push([dy / len, -dx / len]);
  }
  const vertN: Vec3[] = [];
  if (smoothSides) {
    for (let i = 0; i < n; i++) {
      const p = edgeN[(i + n - 1) % n];
      const c = edgeN[i];
      const nx = p[0] + c[0];
      const ny = p[1] + c[1];
      const len = Math.hypot(nx, ny) || 1;
      vertN.push({ x: nx / len, y: ny / len, z: 0 });
    }
  }

  for (let i = 0; i < n; i++) {
    const inx = (i + 1) % n;
    const p0: Vec3 = { x: pts[i][0], y: pts[i][1], z: za };
    const p1: Vec3 = { x: pts[inx][0], y: pts[inx][1], z: za };
    const p2: Vec3 = { x: pts[inx][0], y: pts[inx][1], z: zb };
    const p3: Vec3 = { x: pts[i][0], y: pts[i][1], z: zb };
    if (smoothSides) {
      b.addSmoothQuad(mat, p0, p1, p2, p3, vertN[i], vertN[inx], vertN[inx], vertN[i]);
    } else {
      b.addFlatQuad(mat, p0, p1, p2, p3);
    }
  }

  if (capStart || capEnd) {
    let cx = 0;
    let cy = 0;
    for (const [x, y] of pts) {
      cx += x;
      cy += y;
    }
    cx /= n;
    cy /= n;
    if (capEnd) {
      const ctr: Vec3 = { x: cx, y: cy, z: zb };
      for (let i = 0; i < n; i++) {
        const inx = (i + 1) % n;
        b.addFlatTri(capMat, ctr, { x: pts[i][0], y: pts[i][1], z: zb }, { x: pts[inx][0], y: pts[inx][1], z: zb });
      }
    }
    if (capStart) {
      const ctr: Vec3 = { x: cx, y: cy, z: za };
      for (let i = 0; i < n; i++) {
        const inx = (i + 1) % n;
        b.addFlatTri(capMat, ctr, { x: pts[inx][0], y: pts[inx][1], z: za }, { x: pts[i][0], y: pts[i][1], z: za });
      }
    }
  }
}

/** Smooth closed 2D rounded-rectangle loop centered at (0, 0). */
export function roundedRect2D(hw: number, hh: number, r: number, segs = 4): Array<[number, number]> {
  const cr = clamp(r, 0.002, Math.min(hw, hh) * 0.92);
  const iw = hw - cr;
  const ih = hh - cr;
  const corners: Array<[number, number, number]> = [
    [iw, ih, 0],
    [-iw, ih, Math.PI * 0.5],
    [-iw, -ih, Math.PI],
    [iw, -ih, Math.PI * 1.5],
  ];
  const out: Array<[number, number]> = [];
  for (const [cx, cy, a0] of corners) {
    for (let s = 0; s <= segs; s++) {
      const a = a0 + (s / segs) * Math.PI * 0.5;
      out.push([cx + Math.cos(a) * cr, cy + Math.sin(a) * cr]);
    }
  }
  return out;
}

/** Helper adding a 4-vertex quad oriented to face `refN`. */
export function addQuadFacing(b: MeshBatcher, mat: MaterialKey, p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, refN: Vec3): void {
  const ux = p1.x - p0.x, uy = p1.y - p0.y, uz = p1.z - p0.z;
  const vx = p2.x - p0.x, vy = p2.y - p0.y, vz = p2.z - p0.z;
  const dot = (uy * vz - uz * vy) * refN.x + (uz * vx - ux * vz) * refN.y + (ux * vy - uy * vx) * refN.z;
  if (dot >= 0) b.addFlatQuad(mat, p0, p1, p2, p3);
  else b.addFlatQuad(mat, p0, p3, p2, p1);
}

/** Helper adding a 3-vertex triangle oriented to face `refN`. */
export function addTriFacing(b: MeshBatcher, mat: MaterialKey, p0: Vec3, p1: Vec3, p2: Vec3, refN: Vec3): void {
  const ux = p1.x - p0.x, uy = p1.y - p0.y, uz = p1.z - p0.z;
  const vx = p2.x - p0.x, vy = p2.y - p0.y, vz = p2.z - p0.z;
  const dot = (uy * vz - uz * vy) * refN.x + (uz * vx - ux * vz) * refN.y + (ux * vy - uy * vx) * refN.z;
  if (dot >= 0) b.addFlatTri(mat, p0, p1, p2);
  else b.addFlatTri(mat, p0, p2, p1);
}

/**
 * Adds a sleek flush-beveled rounded-rectangle train window mounted on any planar frame
 * defined by center `origin`, horizontal tangent `axisU`, vertical tangent `axisV`, and outward normal `axisN`.
 * Features dark rubber gasket, machined aluminum bezel, recessed dark jamb, glossy glass, optional roller blind,
 * and optional shattered corner glass teeth.
 */
export function addBeveledTrainWindow(
  b: MeshBatcher,
  origin: Vec3,
  axisU: Vec3,
  axisV: Vec3,
  axisN: Vec3,
  width: number,
  height: number,
  opts: {
    cornerR?: number;
    bezelMat?: MaterialKey;
    gasketMat?: MaterialKey;
    glassMat?: MaterialKey;
    shattered?: boolean;
    shadeFrac?: number;
    splitBar?: boolean;
    depth?: number;
    segs?: number;
    innerBehindMat?: MaterialKey;
  } = {}
): void {
  const {
    cornerR = Math.min(width, height) * 0.16,
    bezelMat = 'train_stainless',
    gasketMat = 'train_rubber',
    glassMat = 'train_glass',
    shattered = false,
    shadeFrac = 0,
    splitBar = false,
    depth = 0.028,
    segs = 3,
    innerBehindMat = 'interior_void',
  } = opts;

  const hw = width * 0.5;
  const hh = height * 0.5;
  const toW = (u: number, v: number, n: number): Vec3 => ({
    x: origin.x + axisU.x * u + axisV.x * v + axisN.x * n,
    y: origin.y + axisU.y * u + axisV.y * v + axisN.y * n,
    z: origin.z + axisU.z * u + axisV.z * v + axisN.z * n,
  });

  const rimG = 0.026;
  const rimB = 0.048;
  const rimI = 0.068;
  const lpOuter = roundedRect2D(hw + rimG * 0.35, hh + rimG * 0.35, cornerR + 0.014, segs);
  const lpBezel = roundedRect2D(hw, hh, cornerR + 0.008, segs);
  const lpSeal = roundedRect2D(Math.max(0.03, hw - (rimB - rimG)), Math.max(0.03, hh - (rimB - rimG)), cornerR, segs);
  const lpInner = roundedRect2D(Math.max(0.02, hw - (rimI - rimG)), Math.max(0.02, hh - (rimI - rimG)), Math.max(0.004, cornerR - 0.010), segs);

  const mapL = (lp: Array<[number, number]>, n: number) => lp.map(([u, v]) => toW(u, v, n));
  const r0 = mapL(lpOuter, 0.006);
  const r1 = mapL(lpBezel, depth);
  const r2 = mapL(lpSeal, depth + 0.004);
  const r3 = mapL(lpInner, 0.010);

  const nPts = lpOuter.length;
  for (let i = 0; i < nPts; i++) {
    const inx = (i + 1) % nPts;
    addQuadFacing(b, gasketMat, r0[i], r0[inx], r1[inx], r1[i], axisN);
    addQuadFacing(b, bezelMat, r1[i], r1[inx], r2[inx], r2[i], axisN);
    addQuadFacing(b, gasketMat, r2[i], r2[inx], r3[inx], r3[i], axisN);
  }

  const paneMat: MaterialKey = shattered ? innerBehindMat : glassMat;
  const ctr = toW(0, 0, 0.010);
  for (let i = 0; i < nPts; i++) {
    const inx = (i + 1) % nPts;
    addTriFacing(b, paneMat, ctr, r3[i], r3[inx], axisN);
  }

  if (shattered) {
    // Crisp dark jagged glass remnants hugging the perimeter gasket
    for (const idx of [1, Math.floor(nPts * 0.45), Math.floor(nPts * 0.78)]) {
      const a = r3[idx % nPts];
      const c = r3[(idx + 4) % nPts];
      const tip = toW(lpInner[(idx + 2) % nPts][0] * 0.56, lpInner[(idx + 2) % nPts][1] * 0.56, 0.012);
      addTriFacing(b, glassMat, a, c, tip, axisN);
    }
  } else if (shadeFrac > 0.08) {
    const ihw = Math.max(0.02, hw - (rimI - rimG)) * 0.96;
    const ihh = Math.max(0.02, hh - (rimI - rimG)) * 0.94;
    const yBot = lerp(ihh, -ihh, clamp(shadeFrac, 0.1, 0.72));
    addQuadFacing(
      b,
      'air_window_shade',
      toW(-ihw, yBot, 0.012),
      toW(ihw, yBot, 0.012),
      toW(ihw, ihh, 0.012),
      toW(-ihw, ihh, 0.012),
      axisN
    );
  }

  if (splitBar) {
    const ihh = Math.max(0.04, hh - (rimI - rimG));
    addQuadFacing(
      b,
      bezelMat,
      toW(-0.018, -ihh, depth * 0.85),
      toW(0.018, -ihh, depth * 0.85),
      toW(0.018, ihh, depth * 0.85),
      toW(-0.018, ihh, depth * 0.85),
      axisN
    );
  }
}

/**
 * Builds a single rotatable standard-gauge wheelset (`Axle_N`) with lathe-revolved flanged
 * steel railway wheels, curved S-web disc, machined hub boss, and axle shaft.
 * Local origin `(0, 0, 0)` is the axle center; rotates cleanly around `X` axis.
 */
export function buildWheelset(
  mats: MaterialLibrary,
  wheelR: number,
  pal: TrainPalette,
  name: string
): THREE.Group {
  const b = new MeshBatcher();
  // Solid forged steel axle shaft
  b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder(pal.bogie, 0.088, 0.088, 2.06, 12, 0, 0, 0);
  b.popMatrix();

  const wheelW = 0.138;
  const flangeR = wheelR + 0.032;
  const rimInR = wheelR - 0.072;
  const hubR = 0.175;
  const hubW = 0.175;

  for (const side of [-1, 1] as const) {
    const treadCenter = side * (TRAIN_HALF_GAUGE + wheelW * 0.34);
    b.pushTransform([treadCenter, 0, 0], [0, 0, side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5]);
    // Outer wheel tread & inner flange rim (lathe around local +Y = outward along side*X)
    const rimProf: Array<[number, number]> = [
      [rimInR, -wheelW * 0.5],
      [flangeR - 0.008, -wheelW * 0.5],
      [flangeR, -wheelW * 0.38],
      [flangeR - 0.006, -wheelW * 0.28],
      [wheelR + 0.004, -wheelW * 0.24],
      [wheelR, wheelW * 0.44],
      [wheelR - 0.010, wheelW * 0.5],
      [rimInR, wheelW * 0.5],
    ];
    b.addLathe(pal.wheelTread, rimProf, 22, false, false);

    // Dished S-web wheel disc & hub boss
    const webProf: Array<[number, number]> = [
      [0.082, -hubW * 0.48],
      [hubR, -hubW * 0.48],
      [hubR, -0.028],
      [rimInR + 0.006, -0.042],
      [rimInR + 0.006, 0.042],
      [hubR, 0.028],
      [hubR, hubW * 0.48],
      [0.082, hubW * 0.48],
    ];
    b.addLathe(pal.bogie, webProf, 20, false, false);

    // Bolted outer axlebox bearing end-cap (spins cleanly with axle!)
    b.addCylinder('train_rail_steel', 0.088, 0.094, 0.048, 10, 0, 0.38, 0);
    b.popMatrix();
  }

  const grp = b.build(name, mats);
  grp.userData.isTrainAxle = true;
  grp.userData.wheelRadius = wheelR;
  return grp;
}

/**
 * Builds a realistic articulated 2-axle (Bo-Bo) or 3-axle (Co-Co) railway bogie/truck
 * with cast-steel H-sideframes, pedestal jaws, helical coil spring clusters, yaw dampers,
 * curved cast-iron brake shoes, bolster transom, traction motors, and sand pipes.
 * Local `y = 0` sits directly on the railhead!
 */
export function buildBogie(
  mats: MaterialLibrary,
  opts: {
    name: string;
    axles: 2 | 3;
    wheelR: number;
    wheelbase: number;
    pal: TrainPalette;
    powered?: boolean;
    style?: 'freight' | 'passenger' | 'loco';
  }
): { group: THREE.Group; axles: THREE.Group[] } {
  const { name, axles: nAx, wheelR, wheelbase, pal, powered = false, style = 'freight' } = opts;
  const group = new THREE.Group();
  group.name = name;
  group.userData.isTrainBogie = true;

  const zOffsets: number[] =
    nAx === 3 ? [-wheelbase * 0.5, 0, wheelbase * 0.5] : [-wheelbase * 0.5, wheelbase * 0.5];
  const axleGroups: THREE.Group[] = [];

  for (let i = 0; i < zOffsets.length; i++) {
    const ax = buildWheelset(mats, wheelR, pal, `${name}_Axle_${i}`);
    ax.position.set(0, wheelR, zOffsets[i]);
    group.add(ax);
    axleGroups.push(ax);
  }

  const b = new MeshBatcher();
  const frameX = 1.03;
  const frameLen = wheelbase + wheelR * 2.02;
  const beamY = wheelR + 0.08;
  const beamH = style === 'loco' ? 0.24 : 0.19;

  for (const side of [-1, 1] as const) {
    const sx = side * frameX;
    // Heavy cast-steel sideframe top chord & lower chord
    b.addBox(pal.bogie, 0.14, beamH, frameLen, sx, beamY + 0.08, 0);
    if (style === 'freight') {
      // Classic triangular Barber S-2 tapered sideframe diagonals around central spring plank
      b.addBox(pal.bogie, 0.13, 0.11, wheelbase * 0.44, sx, wheelR - 0.19, 0);
      for (const ez of [-1, 1]) {
        b.pushTransform([sx, wheelR - 0.07, ez * wheelbase * 0.34], [ez * 0.42, 0, 0]);
        b.addBox(pal.bogie, 0.12, 0.11, wheelbase * 0.38);
        b.popMatrix();
      }
    } else {
      b.addBox(pal.bogie, 0.13, 0.12, frameLen * 0.88, sx, wheelR - 0.11, 0);
    }

    // Axlebox bearing housings & pedestal jaws over every axle
    for (const za of zOffsets) {
      b.addBox(pal.bogie, 0.24, 0.30, 0.30, sx, wheelR, za);
      b.addBox(pal.grime, 0.27, 0.18, 0.20, sx + side * 0.03, wheelR, za);
      // Primary journal coil springs flanking each axlebox
      if (style !== 'freight') {
        for (const dz of [-0.20, 0.20]) {
          for (let c = 0; c < 4; c++) {
            b.pushTransform([sx, wheelR - 0.02 + c * 0.055, za + dz]);
            b.addTorus('train_spring_steel', 0.068, 0.016, 10, 5);
            b.popMatrix();
          }
        }
      }
      // Curved cast-iron brake shoes hugging wheel tread fore & aft
      const treadX = side * (TRAIN_HALF_GAUGE + 0.045);
      for (const dz of [-1, 1]) {
        b.pushTransform([treadX, wheelR, za + dz * (wheelR + 0.028)], [dz * 0.18, 0, 0]);
        b.addBox('train_brake_shoe', 0.11, 0.26, 0.055);
        b.popMatrix();
      }
    }

    // Secondary suspension coil-spring nest(s) between axles + hydraulic yaw damper
    const nestZs = nAx === 3 ? [-wheelbase * 0.25, wheelbase * 0.25] : [0];
    for (const nz of nestZs) {
      if (style === 'passenger') {
        // Pneumatic secondary air-spring bellows
        b.addCylinder('train_rubber', 0.24, 0.25, 0.24, 14, sx - side * 0.14, wheelR + 0.16, nz);
        b.addCylinder(pal.bogie, 0.26, 0.26, 0.04, 14, sx - side * 0.14, wheelR + 0.29, nz);
      } else {
        const cols = style === 'freight' ? [-0.14, 0, 0.14] : [-0.10, 0.10];
        for (const dz of cols) {
          for (const dx of [-0.07, 0.07]) {
            for (let c = 0; c < 5; c++) {
              b.pushTransform([sx + dx * 0.65, wheelR - 0.10 + c * 0.062, nz + dz]);
              b.addTorus('train_spring_steel', 0.058, 0.015, 9, 5);
              b.popMatrix();
            }
          }
        }
      }
      // Vertical shock absorber damper
      b.addCylinder(pal.safety, 0.036, 0.036, 0.30, 8, sx + side * 0.11, wheelR + 0.08, nz);
      b.addCylinder('train_rail_steel', 0.022, 0.022, 0.16, 8, sx + side * 0.11, wheelR - 0.10, nz);
    }

    // Sand pipes dropping toward lead/rear railheads on locomotives
    if (style === 'loco') {
      for (const ez of [-1, 1]) {
        const zEnd = ez * (wheelbase * 0.5 + wheelR + 0.12);
        b.addTube(
          'train_rubber',
          [
            v3(sx - side * 0.08, wheelR + 0.24, zEnd),
            v3(side * TRAIN_HALF_GAUGE, 0.26, zEnd - ez * 0.06),
            v3(side * (TRAIN_HALF_GAUGE + 0.03), 0.07, zEnd - ez * 0.14),
          ],
          0.016,
          5,
          true,
          true
        );
      }
    }
  }

  // Central bolster, cross-transoms, brake beams, & kingpin pivot collar
  b.addBox(pal.bogie, 2.28, 0.22, 0.42, 0, wheelR + 0.14, 0);
  b.addCylinder(pal.grime, 0.26, 0.26, 0.14, 14, 0, wheelR + 0.30, 0);
  for (const ez of [-1, 1]) {
    b.addBox(pal.bogie, 2.02, 0.11, 0.12, 0, wheelR + 0.04, ez * (frameLen * 0.48));
  }
  for (const za of zOffsets) {
    // Transverse brake truss beam
    b.addBox(pal.underframe, 1.66, 0.065, 0.065, 0, wheelR, za + (za >= 0 ? wheelR + 0.09 : -(wheelR + 0.09)));
    if (powered) {
      // Heavy traction motor casing + reduction gearbox
      b.addBox(pal.underframe, 0.96, 0.44, 0.42, 0, wheelR + 0.02, za - Math.sign(za || 1) * 0.28);
      b.addBox(pal.bogie, 0.20, 0.48, 0.48, 0.56, wheelR + 0.01, za);
    }
  }

  // Air-brake cylinder tucked under bolster
  b.pushTransform([0.38, wheelR + 0.18, style === 'loco' ? 0.55 : 0.28], [Math.PI * 0.5, 0, 0]);
  b.addCylinder(pal.grime, 0.11, 0.11, 0.38, 10);
  b.popMatrix();

  group.add(b.build(`${name}_Frame`, mats));
  return { group, axles: axleGroups };
}

/**
 * Adds a realistic AAR Type-E knuckle coupler or Scharfenberg automatic coupler
 * at `zFace` pointing along `dirZ` (`+1` = front, `-1` = rear), plus uncoupling bar & catenary brake hoses.
 */
export function addCoupler(
  b: MeshBatcher,
  zFace: number,
  dirZ: 1 | -1,
  kind: 'aar' | 'scharfenberg',
  pal: TrainPalette,
  y = TRAIN_COUPLER_Y
): void {
  const mat: MaterialKey = pal.condition === 'intact' ? 'train_bogie_dark' : 'train_bogie_rust';
  // Draft-gear striker pocket
  b.addBox(pal.underframe, 0.44, 0.34, 0.22, 0, y, zFace + dirZ * 0.06);
  if (kind === 'aar') {
    // Coupler shank
    b.addBox(mat, 0.15, 0.17, 0.52, 0, y, zFace + dirZ * 0.36);
    // Bulky AAR Type-E horn/head + curved knuckle jaw
    const hz = zFace + dirZ * 0.64;
    b.addBox(mat, 0.34, 0.28, 0.24, 0.02, y, hz);
    b.addBox(mat, 0.12, 0.26, 0.22, -0.11, y, hz + dirZ * 0.16);
    b.addBox(mat, 0.20, 0.25, 0.09, -0.02, y, hz + dirZ * 0.24);
    b.addCylinder('train_rail_steel', 0.028, 0.028, 0.32, 8, -0.09, y, hz + dirZ * 0.06);
    // Cut-lever uncoupling rod extending to side corner
    b.addTube(
      'train_rail_steel',
      [
        v3(0.04, y + 0.12, hz),
        v3(0.45, y + 0.18, zFace + dirZ * 0.18),
        v3(1.18, y + 0.18, zFace + dirZ * 0.14),
        v3(1.24, y - 0.06, zFace + dirZ * 0.14),
      ],
      0.015,
      5,
      true,
      true
    );
  } else {
    // Scharfenberg automatic transit coupler (cone-and-funnel + electrical contact box)
    b.pushTransform([0, y, zFace + dirZ * 0.38], [Math.PI * 0.5, 0, 0]);
    b.addCylinder(mat, 0.075, 0.088, 0.54, 10);
    b.addCylinder(mat, 0.17, 0.15, 0.12, 12, 0, dirZ * 0.28, 0);
    b.popMatrix();
    b.pushTransform([0.07, y, zFace + dirZ * 0.76], [dirZ > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0, 0]);
    b.addCylinder('train_rail_steel', 0.012, 0.055, 0.14, 8);
    b.popMatrix();
    b.addBox(pal.grime, 0.26, 0.13, 0.14, 0, y - 0.19, zFace + dirZ * 0.62);
  }

  // Hanging curved red/black air-brake gladhand hoses + MU jumper cables
  for (const [hx, col, drop] of [
    [-0.36, 'train_rubber', 0.42],
    [0.36, 'train_safety_red', 0.38],
    [-0.54, 'train_rubber', 0.34],
  ] as const) {
    b.addTube(
      col,
      [
        v3(hx, y + 0.02, zFace + dirZ * 0.10),
        v3(hx * 0.86, y - drop * 0.68, zFace + dirZ * 0.30),
        v3(hx * 0.70, y - drop, zFace + dirZ * 0.18),
      ],
      0.020,
      5,
      true,
      true
    );
  }
}

/** Adds a tubular vertical steel freight/access ladder with stiles, rungs, and standoff brackets. */
export function addLadder(
  b: MeshBatcher,
  mat: MaterialKey,
  origin: Vec3,
  axisU: Vec3,
  axisN: Vec3,
  width: number,
  height: number,
  rungSpacing = 0.38
): void {
  const hw = width * 0.5;
  const pt = (u: number, y: number, n: number) =>
    v3(origin.x + axisU.x * u + axisN.x * n, origin.y + y, origin.z + axisU.z * u + axisN.z * n);
  for (const s of [-1, 1]) {
    b.addTube(mat, [pt(s * hw, 0, 0.09), pt(s * hw, height, 0.09)], 0.016, 6, true, true);
    for (const fy of [0.06, 0.5, 0.94]) {
      b.addTube(mat, [pt(s * hw, height * fy, 0.0), pt(s * hw, height * fy, 0.09)], 0.012, 5, true, true);
    }
  }
  const nRungs = Math.max(2, Math.floor(height / rungSpacing));
  for (let i = 0; i <= nRungs; i++) {
    const ry = lerp(0.16, height - 0.14, i / nRungs);
    b.addTube(mat, [pt(-hw, ry, 0.09), pt(hw, ry, 0.09)], 0.013, 5, true, true);
  }
}

/** Adds a spoked railway vertical ratchet handbrake wheel facing `dirZ`. */
export function addBrakeWheel(b: MeshBatcher, x: number, y: number, z: number, dirZ: 1 | -1, mat: MaterialKey): void {
  b.addBox('train_underframe', 0.28, 0.32, 0.16, x, y, z + dirZ * 0.08);
  b.pushTransform([x, y, z + dirZ * 0.20], [Math.PI * 0.5, 0, 0]);
  b.addCylinder('train_rail_steel', 0.036, 0.036, 0.18, 8);
  b.addTorus(mat, 0.26, 0.020, 14, 6);
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2;
    b.addTube(mat, [v3(0, 0, 0), v3(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25)], 0.013, 5, true, true);
  }
  b.popMatrix();
}

/** Adds a continuous handrail run with top rail, optional mid rail, and evenly spaced vertical stanchions. */
export function addHandrailRun(
  b: MeshBatcher,
  mat: MaterialKey,
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  height = 1.06,
  stanchionSpacing = 1.55,
  midRail = true
): void {
  const dist = p0.distanceTo(p1);
  const n = Math.max(1, Math.round(dist / stanchionSpacing));
  const topA = p0.clone().add(v3(0, height, 0));
  const topB = p1.clone().add(v3(0, height, 0));
  b.addTube(mat, [topA, topB], 0.018, 6, true, true);
  if (midRail) {
    b.addTube(mat, [p0.clone().add(v3(0, height * 0.52, 0)), p1.clone().add(v3(0, height * 0.52, 0))], 0.013, 5, true, true);
  }
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const base = p0.clone().lerp(p1, t);
    b.addTube(mat, [base, base.clone().add(v3(0, height, 0))], 0.017, 5, true, true);
  }
}

/** Adds U-shaped steel corner stirrup boarding step hanging beneath sill. */
export function addStirrupStep(b: MeshBatcher, mat: MaterialKey, x: number, yTop: number, z: number, drop = 0.36): void {
  b.addTube(
    mat,
    [v3(x, yTop, z - 0.16), v3(x, yTop - drop, z - 0.16), v3(x, yTop - drop, z + 0.16), v3(x, yTop, z + 0.16)],
    0.014,
    5,
    true,
    true
  );
}

/** Adds subtle flat-PBR vertical rust streaks & ragged lower-skirt grime strips hugging a train body flank. */
export function addWeatheringPatches(
  b: MeshBatcher,
  halfW: number,
  yMin: number,
  yMax: number,
  zMin: number,
  zMax: number,
  pal: TrainPalette,
  seed: number,
  count = 14
): void {
  if (pal.weathering < 0.28 || zMax - zMin < 0.8 || yMax - yMin < 0.25) return;
  const rng = createRng(seed + 881);
  const n = Math.round(count * pal.weathering * 0.72);
  for (let i = 0; i < n; i++) {
    const side = rng() < 0.5 ? -1 : 1;
    const pz = lerp(zMin + 0.35, zMax - 0.35, rng());
    const isStreak = rng() < 0.58;
    const sz = isStreak ? lerp(0.08, 0.26, rng()) : lerp(0.35, 1.15, rng());
    const sy = isStreak ? lerp(0.28, Math.min(0.85, yMax - yMin - 0.06), rng()) : lerp(0.09, 0.24, rng());
    const py = isStreak
      ? lerp(yMin + sy * 0.5 + 0.04, yMax - sy * 0.5 - 0.02, rng())
      : lerp(yMin + sy * 0.5 + 0.02, yMin + (yMax - yMin) * 0.38, rng());
    const mat: MaterialKey =
      pal.dust && rng() < 0.42 && py < yMin + 0.45
        ? pal.dust
        : rng() < 0.52
          ? pal.grime
          : pal.rustA;
    b.addBox(mat, 0.008, sy, sz, side * (halfW + 0.005), py, pz);
    // Secondary staggered slim sub-flake so edges feel organic rather than a crisp rectangle
    if (!isStreak && rng() < 0.65) {
      const zOff = (rng() - 0.5) * sz * 0.8;
      b.addBox(pal.rustA, 0.009, sy * 0.55, sz * 0.48, side * (halfW + 0.006), py + sy * 0.42, pz + zOff);
    }
  }
}

/** Lightweight organic bumpy cushion/lump wrapper around `MeshBatcher.addRock` (zero-mean displacement!). */
export function addOrganicLump(
  b: MeshBatcher,
  mat: MaterialKey,
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  rough = 0.22,
  uSegs = 10,
  vSegs = 6
): void {
  const s1 = seed * 0.713;
  const s2 = seed * 1.371;
  b.addRock(
    mat,
    rx,
    ry,
    rz,
    (nx, ny, nz) => rough * (Math.sin(nx * 4.3 + s1) * Math.cos(nz * 3.9 + s2) + 0.45 * Math.sin(ny * 5.7 - s1)),
    uSegs,
    vSegs
  );
}

/** Tiny crisp diamond leaf quad attached flush along a draping ivy vine. */
function addLeafBlade(b: MeshBatcher, mat: MaterialKey, pos: THREE.Vector3, side: number, size: number, tilt: number): void {
  const p0 = pos;
  const p1 = v3(pos.x + side * size * 0.28, pos.y - size * 0.45, pos.z - size * 0.42);
  const p2 = v3(pos.x + side * size * 0.36, pos.y - size * 1.05, pos.z + tilt * size * 0.35);
  const p3 = v3(pos.x + side * size * 0.28, pos.y - size * 0.45, pos.z + size * 0.42);
  b.addFlatQuad(mat, p0, p1, p2, p3);
}

export function addOvergrowthOnCar(
  b: MeshBatcher,
  halfW: number,
  ySill: number,
  yRoof: number,
  zMin: number,
  zMax: number,
  pal: TrainPalette,
  seed: number,
  allowRoofDust = true
): void {
  const rng = createRng(seed + 4129);
  if (allowRoofDust && pal.dust && pal.weathering > 0.35) {
    // Low thin desert sand drift / arctic snow crust tucked strictly inside the flat roof crown!
    const nDrift = Math.round(lerp(3, 8, pal.weathering));
    for (let i = 0; i < nDrift; i++) {
      const rx = lerp(0.28, Math.min(0.68, halfW * 0.56), rng());
      const rz = lerp(0.65, 1.85, rng());
      const ry = lerp(0.03, 0.075, rng());
      const maxX = Math.max(0.05, halfW * 0.72 - rx);
      const dx = (rng() - 0.5) * 2 * maxX;
      const dz = lerp(zMin + rz + 0.5, zMax - rz - 0.5, rng());
      b.pushTransform([dx, yRoof + ry * 0.15, dz], [0, (rng() - 0.5) * 0.22, 0]);
      addOrganicLump(b, pal.dust, rx, ry, rz, seed + i * 17, 0.16, 10, 5);
      b.popMatrix();
    }
  }
  if (pal.overgrowth < 0.08) return;
  const dens = pal.overgrowth;
  // Flat-PBR low moss cushions hugged strictly INSIDE the roof crown (never overhanging edges into midair!)
  const nMoss = Math.round(12 * dens);
  for (let i = 0; i < nMoss; i++) {
    const rx = lerp(0.24, Math.min(0.58, halfW * 0.48), rng());
    const rz = lerp(0.45, 1.35, rng());
    const ry = lerp(0.035, 0.075, rng());
    const maxX = Math.max(0.05, halfW * 0.68 - rx);
    const mx = (rng() - 0.5) * 2 * maxX;
    const mz = lerp(zMin + rz + 0.4, zMax - rz - 0.4, rng());
    const mat: MaterialKey = rng() < 0.45 ? pal.moss : 'jungle_moss';
    b.pushTransform([mx, yRoof + ry * 0.12, mz], [0, rng() * Math.PI, 0]);
    addOrganicLump(b, mat, rx, ry, rz, seed + 100 + i * 13, 0.18, 8, 5);
    b.popMatrix();
  }
  // Slender cascading catenary ivy vines with crisp flat diamond leaf blades (zero chunky green spheres!)
  const nVines = Math.round(15 * dens);
  for (let i = 0; i < nVines; i++) {
    const side = rng() < 0.5 ? -1 : 1;
    const z0 = lerp(zMin + 0.5, zMax - 0.5, rng());
    const z1 = clamp(z0 + (rng() - 0.5) * 1.4, zMin + 0.4, zMax - 0.4);
    const dropY = lerp(yRoof - 0.75, ySill + 0.25, rng());
    const a = v3(side * (halfW - 0.06), yRoof - 0.04, z0);
    const c = v3(side * (halfW + 0.04), dropY, z1);
    addHangingVine(b, a, c, lerp(0.14, 0.42, rng()), lerp(0.014, 0.024, rng()));
    const nLeaves = 3 + Math.floor(rng() * 3);
    for (let k = 1; k <= nLeaves; k++) {
      const u = k / nLeaves;
      const lx = lerp(a.x, c.x, u);
      const ly = lerp(a.y, c.y, u);
      const lz = lerp(a.z, c.z, u);
      const mat: MaterialKey = rng() < 0.5 ? 'jungle_leaf_mid' : 'jungle_leaf_dark';
      addLeafBlade(b, mat, v3(lx, ly, lz), side, lerp(0.12, 0.22, rng()), (k % 2 === 0 ? 1 : -1));
    }
  }
  // Sprouting rooftop ferns tucked firmly along the roof crown
  const nFerns = Math.round(7 * dens);
  for (let i = 0; i < nFerns; i++) {
    const fz = lerp(zMin + 1.0, zMax - 1.0, rng());
    const fx = (rng() - 0.5) * halfW * 0.95;
    addFernCluster(b, v3(fx, yRoof - 0.01, fz), lerp(0.32, 0.62, rng()), seed + 500 + i * 19);
  }
}

/** Builds a realistic corrugated ISO shipping container (40-ft = 12.19 m or 20-ft = 6.06 m) centered at (0, h/2, 0). */
export function addShippingContainer(
  b: MeshBatcher,
  len: number,
  colorMat: MaterialKey,
  pal: TrainPalette,
  seed: number,
  w = 2.44,
  h = 2.59
): void {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hl = len * 0.5;
  // Core inner box (recessed slightly behind corrugation ribs)
  b.addBox(colorMat, w - 0.08, h - 0.08, len - 0.08, 0, hh, 0);
  // Heavy outer perimeter top/bottom side rails & corner posts
  for (const s of [-1, 1]) {
    b.addBox(colorMat, 0.11, 0.16, len, s * (hw - 0.055), 0.08, 0);
    b.addBox(colorMat, 0.11, 0.14, len, s * (hw - 0.055), h - 0.07, 0);
    for (const ez of [-1, 1]) {
      b.addBox(colorMat, 0.18, h, 0.18, s * (hw - 0.09), hh, ez * (hl - 0.09));
      // Cast-steel ISO corner-casting twist-lock blocks
      for (const fy of [0.09, h - 0.09]) {
        b.addBox(pal.grime, 0.21, 0.20, 0.21, s * (hw - 0.095), fy, ez * (hl - 0.095));
      }
    }
  }
  // Vertical trapezoidal corrugation ribs along both sides
  const nRibs = Math.max(10, Math.round(len / 0.28));
  for (let i = 1; i < nRibs; i++) {
    const rz = lerp(-hl + 0.24, hl - 0.24, i / nRibs);
    for (const s of [-1, 1]) {
      b.addBox(colorMat, 0.055, h - 0.34, 0.12, s * (hw - 0.025), hh, rz);
    }
  }
  // Roof transverse corrugation ribs
  const nRoof = Math.max(8, Math.round(len / 0.42));
  for (let i = 1; i < nRoof; i++) {
    const rz = lerp(-hl + 0.3, hl - 0.3, i / nRoof);
    b.addBox(colorMat, w - 0.24, 0.045, 0.16, 0, h - 0.02, rz);
  }
  // Closed corrugated front end wall
  for (let i = 1; i < 8; i++) {
    const rx = lerp(-hw + 0.22, hw - 0.22, i / 8);
    b.addBox(colorMat, 0.12, h - 0.34, 0.055, rx, hh, hl - 0.025);
  }
  // Rear twin cam-lock cargo doors with 4 vertical galvanized locking bars & hinges
  b.addBox(pal.underframe, 0.03, h - 0.28, 0.04, 0, hh, -hl + 0.01);
  for (const bx of [-0.72, -0.34, 0.34, 0.72]) {
    b.addCylinder('train_rail_steel', 0.018, 0.018, h - 0.26, 6, bx, hh, -hl - 0.025);
    b.addBox('train_rail_steel', 0.05, 0.18, 0.04, bx + 0.08, 0.92, -hl - 0.045);
  }
  for (const s of [-1, 1]) {
    for (const hy of [0.38, 1.02, 1.66, 2.22]) {
      b.addBox(pal.grime, 0.16, 0.06, 0.05, s * (hw - 0.16), hy, -hl - 0.015);
    }
  }
  // Subtle shipping-line white/yellow stencil logo stripe
  b.addBox('city_stripe_white', w + 0.012, 0.22, len * 0.22, 0, hh + 0.38, 0);
  addWeatheringPatches(b, hw, 0.1, h - 0.1, -hl, hl, pal, seed + 55, 8);
}

/** Simple framed wooden supply crate for inside boxcars / derailment debris. */
export function addWoodenCrate(b: MeshBatcher, sx: number, sy: number, sz: number, cx: number, cy: number, cz: number): void {
  b.addBox('train_crate_wood', sx, sy, sz, cx, cy, cz);
  const t = 0.035;
  for (const s of [-1, 1]) {
    b.addBox('train_wood_deck', sx + t, 0.08, sz + t, cx, cy + s * (sy * 0.5 - 0.04), cz);
    for (const ez of [-1, 1]) {
      b.addBox('train_wood_deck', 0.08, sy + t, 0.08, cx + s * (sx * 0.5 - 0.03), cy, cz + ez * (sz * 0.5 - 0.03));
    }
  }
}

/** Stamps standardized game-engine metadata on a train car group. */
export function finalizeTrainCar(
  group: THREE.Group,
  bodyRoot: THREE.Group,
  meta: Omit<TrainMeta, 'bogieNodes' | 'axleNodes' | 'doorNodes' | 'pantographNodes'>,
  bogies: THREE.Group[],
  axles: THREE.Group[],
  doors: BuiltTrainCar['doors'],
  pantographs: THREE.Group[]
): BuiltTrainCar {
  const fullMeta: TrainMeta = {
    ...meta,
    bogieNodes: bogies.map((g) => g.name),
    axleNodes: axles.map((g) => g.name),
    doorNodes: doors.map((d) => d.node.name),
    pantographNodes: pantographs.map((g) => g.name),
  };
  group.userData.trainMeta = fullMeta;
  group.userData.couplers = fullMeta.couplers;
  return { group, meta: fullMeta, bogies, axles, doors, pantographs, bodyRoot };
}

/**
 * Functional animation rig: rotates every axle at exact `speedMps / wheelRadius`,
 * adds subtle rail-joint spring sway to the car body, and optionally cycles sliding doors.
 */
export function createTrainAnimatedRig(
  car: BuiltTrainCar,
  speedMps = 8.5,
  cycleDoors = false
): AnimatedRig {
  const baseBodyY = car.bodyRoot.position.y;
  const baseBodyRotZ = car.bodyRoot.rotation.z;
  return {
    update(elapsed, dt) {
      if (speedMps !== 0 && car.meta.condition === 'intact') {
        const dTheta = (speedMps * dt) / Math.max(0.2, car.meta.wheelRadius);
        for (const ax of car.axles) {
          ax.rotation.x += dTheta;
        }
        car.bodyRoot.position.y = baseBodyY + Math.sin(elapsed * 7.2) * 0.008;
        car.bodyRoot.rotation.z = baseBodyRotZ + Math.sin(elapsed * 2.4) * 0.004;
      }
      if (cycleDoors && car.doors.length > 0 && car.meta.condition === 'intact') {
        const phase = 0.5 - 0.5 * Math.cos(elapsed * 0.65);
        const open = clamp((phase - 0.55) / 0.28, 0, 1);
        for (const d of car.doors) {
          d.node.position.z = d.restZ + d.dir * d.travel * open;
        }
      }
    },
  };
}

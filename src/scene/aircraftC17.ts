import * as THREE from 'three';
import {
  addCabinDoor,
  addWindowRow,
  getAircraftPalette,
  makeFuselageEvaluator,
  type FuselageStation,
} from './aircraftCommon';
import { MeshBatcher, v3, type Vec3 } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import { instantiateSolidArcGroup } from './solidArcLoader';
import type { AircraftVariant, AnimatedRig, RampController, RampMode } from './types';

/**
 * Exact shared fuselage loft stations matching `cad/planes/boeing_c17.py` (48.0 m long,
 * z = -24.0 .. +24.0, Frontier Y-up, +Z forward, +X port).
 * Lower belly upsweep runs linearly from (z=-9.12, y=1.32) to (z=-14.88, y=3.30) (+18.97 deg)
 * and the upper clamshell arch rises to (z=-18.96, y=5.35) so the animated ramp and upper
 * pressure door sit mathematically flush with the upswept fuselage when closed.
 */
export const C17_STATIONS: readonly FuselageStation[] = [
  { u: 0.000, z: -24.00, cy: 6.26, rx: 0.14, ryTop: 0.32, ryBot: 0.20 },
  { u: 0.050, z: -21.60, cy: 6.08, rx: 0.78, ryTop: 0.56, ryBot: 0.34 },
  { u: 0.105, z: -18.96, cy: 5.78, rx: 1.56, ryTop: 0.89, ryBot: 0.43 },
  { u: 0.150, z: -16.80, cy: 5.42, rx: 2.36, ryTop: 1.25, ryBot: 1.15 },
  { u: 0.190, z: -14.88, cy: 4.98, rx: 2.86, ryTop: 1.69, ryBot: 1.68 },
  { u: 0.250, z: -12.00, cy: 4.46, rx: 3.06, ryTop: 2.21, ryBot: 2.15 },
  { u: 0.310, z:  -9.12, cy: 3.92, rx: 3.16, ryTop: 2.75, ryBot: 2.60, shoulder: 0.08 },
  { u: 0.720, z:  10.56, cy: 3.92, rx: 3.18, ryTop: 2.75, ryBot: 2.60, shoulder: 0.08 },
  { u: 0.785, z:  13.68, cy: 3.90, rx: 3.08, ryTop: 2.68, ryBot: 2.56, shoulder: 0.06 },
  { u: 0.855, z:  17.04, cy: 3.82, rx: 2.86, ryTop: 2.48, ryBot: 2.46 },
  { u: 0.898, z:  19.10, cy: 3.55, rx: 2.44, ryTop: 1.88, ryBot: 2.22 },
  { u: 0.936, z:  20.93, cy: 3.18, rx: 1.92, ryTop: 1.32, ryBot: 1.72 },
  { u: 0.970, z:  22.56, cy: 2.94, rx: 1.24, ryTop: 0.92, ryBot: 1.08 },
  { u: 0.992, z:  23.62, cy: 2.84, rx: 0.52, ryTop: 0.42, ryBot: 0.48 },
  { u: 1.000, z:  24.00, cy: 2.82, rx: 0.04, ryTop: 0.04, ryBot: 0.04 },
];

const U_DOOR_AFT = 0.105;   // z = -18.96 (aft upper hinge of clamshell pressure door)
const U_SPLIT = 0.190;      // z = -14.88 (seam between lower ramp and upper clamshell door)
const U_RAMP_HINGE = 0.310; // z = -9.12  (rear cargo deck threshold & lower ramp hinge)
const U_NOSE_JOIN = 0.785;  // z = +13.68 (SolidArc B-rep CutBody cockpit nose join)

const FLOOR_Y = 2.08;       // Flat vehicle cargo deck elevation (m)
const RAMP_HINGE_Z = -9.12;
const DOOR_HINGE_Y = 5.35;
const DOOR_HINGE_Z = -18.96;

// Ramp & door rotation angles around +X (ramp extends along -Z, so +rotX pitches aft tip UP).
const RAMP_CLOSED_X = Math.atan2(3.30 - 1.32, 14.88 - 9.12); // +0.3311 rad (+18.97 deg)
const RAMP_AIRDROP_X = 0.0;                                  // 0 deg — dead-flat FPS sky-drop deck
const RAMP_GROUND_X = -0.328;                                // -18.8 deg — slopes down cleanly to tarmac

const TOES_CLOSED_X = 0.56;                                  // Folded cleanly inside tail bay when closed
const TOES_AIRDROP_X = 0.0;                                  // Flat horizontal extension
const TOES_GROUND_X = -0.16;                                 // Rests flush on tarmac

const DOOR_CLOSED_X = 0.0;                                   // Flush with upswept fuselage belly
const DOOR_OPEN_X = -0.384;                                  // -22 deg swung up + tracked +1.2 m fwd into wide barrel
const DOOR_OPEN_SLIDE_Z = 1.25;                              // Forward track slide (zero flank poke-through!)

const RAMP_LEN = Math.hypot(14.88 - 9.12, 3.30 - 1.32);      // 6.09 m
const TOES_LEN = 1.25;                                       // 1.25 m folding loading toes
const BAY_HALF_W = 2.40;                                     // 4.80 m clear curb-to-curb vehicle width (>2.4x car width)
const FWD_BULK_Z = 10.80;                                    // 19.9 m clear cargo bay length

const ACT_X = 2.28;
const ACT_TOP_Y = 4.92;
const ACT_TOP_Z = -10.85;
const ACT_BOT_LOCAL_Y = 0.34;
const ACT_BOT_LOCAL_Z = -3.35;

export interface C17DropshipResult {
  group: THREE.Group;
  animated: AnimatedRig;
  controller: RampController;
  animations: THREE.AnimationClip[];
}

export interface C17DropshipOpts {
  initialMode?: RampMode;
  /** Optional immediate static pose scalar for snapshot dumps: 0=closed, 0.55=airdrop, 1=ground. */
  initialPose?: 'closed' | 'airdrop' | 'ground';
}

function clamp01(t: number): number {
  return Math.max(0, Math.min(1, t));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Rotate point (x, y, z) around +X by `ang` (matching Three.js Euler XYZ when Y=Z=0).
 */
function rotX(p: Vec3, ang: number): Vec3 {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return v3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
}

/**
 * Opening half-width profile (m) in the upswept aft cargo portal (u in [U_DOOR_AFT, U_RAMP_HINGE]).
 * Constant parallel ~2.52 m half-width along the lower ramp zone, smoothly rounding into an
 * arched C-17 clamshell apex at U_DOOR_AFT.
 */
function openingHalfWidth(u: number): number {
  if (u <= U_DOOR_AFT) return 0;
  if (u >= U_RAMP_HINGE) return 0;
  if (u >= U_SPLIT) return BAY_HALF_W;
  const t = clamp01((u - U_DOOR_AFT) / (U_SPLIT - U_DOOR_AFT));
  return BAY_HALF_W * Math.pow(Math.sin(t * Math.PI * 0.5), 0.90);
}

/**
 * Compute exact pose parameters from normalized state `s in [0, 1]`:
 *   s = 0.00 : fully closed & sealed
 *   s = 0.62 : FPS airdrop (upper door stowed overhead, lower ramp dead-flat 0 deg, toes flat)
 *   s = 1.00 : ground load (ramp angled down to tarmac, folding toes resting on ground)
 */
interface RampPose {
  doorX: number;
  doorSlideZ: number;
  rampX: number;
  toesX: number;
  lightState: 'red' | 'amber' | 'green';
}

function evalRampPose(s: number): RampPose {
  const doorT = smoothstep(0.0, 0.34, s);
  const rampDropT = smoothstep(0.16, 0.62, s);
  const rampGroundT = smoothstep(0.62, 1.0, s);
  const toesDropT = smoothstep(0.24, 0.62, s);
  const toesGroundT = smoothstep(0.68, 0.98, s);

  const doorX = lerp(DOOR_CLOSED_X, DOOR_OPEN_X, doorT);
  const doorSlideZ = lerp(0.0, DOOR_OPEN_SLIDE_Z, doorT);
  const rampX = s <= 0.62
    ? lerp(RAMP_CLOSED_X, RAMP_AIRDROP_X, rampDropT)
    : lerp(RAMP_AIRDROP_X, RAMP_GROUND_X, rampGroundT);
  const toesX = s <= 0.62
    ? lerp(TOES_CLOSED_X, TOES_AIRDROP_X, toesDropT)
    : lerp(TOES_AIRDROP_X, TOES_GROUND_X, toesGroundT);

  const lightState: 'red' | 'amber' | 'green' =
    s < 0.06 ? 'red' : (s >= 0.56 ? 'green' : 'amber');
  return { doorX, doorSlideZ, rampX, toesX, lightState };
}

/**
 * Helper: build a clean thick curved fuselage UV patch `(u in [u0, u1], v in [vLo(u), vHi(u)])`
 * optionally transformed into a local hinge pivot coordinate frame.
 */
function addCurvedPatch(
  b: MeshBatcher,
  evalPt: (u: number, v: number, side: 1 | -1) => Vec3,
  u0: number,
  u1: number,
  nu: number,
  nv: number,
  vLo: (u: number) => number,
  vHi: (u: number) => number,
  side: 1 | -1,
  thickness: number,
  outerMat: MaterialKey | ((u: number, v: number) => MaterialKey),
  innerMat: MaterialKey,
  rimMat: MaterialKey,
  closeBorders: { u0: boolean; u1: boolean; v0: boolean; v1: boolean },
  xform?: (p: Vec3) => Vec3
): void {
  const grid: Vec3[][] = [];
  for (let i = 0; i <= nu; i++) {
    const u = lerp(u0, u1, i / nu);
    const va = vLo(u);
    const vb = vHi(u);
    const row: Vec3[] = [];
    for (let j = 0; j <= nv; j++) {
      const v = lerp(va, vb, j / nv);
      const p = evalPt(u, v, side);
      row.push(xform ? xform(p) : p);
    }
    grid.push(row);
  }
  b.addThickShellGrid(
    grid,
    thickness,
    () => true,
    (i, j) => {
      if (typeof outerMat === 'function') {
        const u = lerp(u0, u1, (i + 0.5) / nu);
        const v = lerp(vLo(u), vHi(u), (j + 0.5) / nv);
        return outerMat(u, v);
      }
      return outerMat;
    },
    innerMat,
    rimMat,
    side > 0,
    closeBorders
  );
}

/**
 * Modern Boeing C-17 Globemaster III strategic sky-drop military transport
 * (48.0 m long, 47.5 m wingspan). Features:
 * - SolidArc C++20 B-rep CutBody 6-pane + eyebrow cockpit nose, swept wings with tall
 *   winglets, 4× F117 turbofans, 12-wheel sponson main gear, and towering T-tail.
 * - Hollow cavernous empty car-sized vehicle cargo bay (19.9 m × 5.04 m × 3.80 m — NO cars)
 *   with roller-conveyor floor rails, non-skid lanes, safety-yellow drop-zone stripes,
 *   tie-down pockets, arched structural ribs, folded paratroop jump seats, overhead HVAC
 *   ducts & glowing LED floodlights, and armored forward cockpit bulkhead.
 * - Separately pivoted animated open/close rear lower ramp, 3-section folding loading toes,
 *   upper curved clamshell pressure door (stows flat inside ceiling), dual telescoping
 *   hydraulic actuators, and red/amber/green jump-master drop lights.
 * - 3 embedded glTF 2.0 `AnimationClip`s (`CargoRamp_Cycle`, `CargoRamp_Airdrop`,
 *   `CargoRamp_GroundLoad`) ready for UE5, Unity, Godot, and Blender.
 */
export function buildDropshipC17(
  mats: MaterialLibrary,
  variant: AircraftVariant,
  opts: C17DropshipOpts = {}
): C17DropshipResult {
  const basePal = getAircraftPalette(variant === 'desert' ? 'arctic' : variant, 'cargo');
  // Keep crisp modern operational AMC gunship-grey palette with subtle biome-matched variants
  const pal = {
    ...basePal,
    skinA: (variant === 'ocean' ? 'air_stealth_ram' : 'air_cargo_grey') as MaterialKey,
    skinB: 'air_alu_dull' as MaterialKey,
    belly: 'air_cargo_grey' as MaterialKey,
    panel: 'air_stealth_ram' as MaterialKey,
    dull: 'air_alu_dull' as MaterialKey,
    polished: 'air_alu_polished' as MaterialKey,
    seam: 'air_alu_seam' as MaterialKey,
    interior: 'air_alu_dark' as MaterialKey,
    rim: 'air_alu_dull' as MaterialKey,
  };

  const root = new THREE.Group();
  root.name = `Aircraft_C17_Dropship_${variant}`;

  const ev = makeFuselageEvaluator(C17_STATIONS);
  const evalPt = (u: number, v: number, side: 1 | -1): Vec3 => ev.evalPt(u, v, side);

  const vOpenAt = (u: number): number => {
    const hw = openingHalfWidth(u);
    if (hw <= 0.005) return 0.0;
    let lo = 0.0;
    let hi = 0.56;
    for (let k = 0; k < 20; k++) {
      const mid = 0.5 * (lo + hi);
      if (evalPt(u, mid, 1).x < hw) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  };

  const b = new MeshBatcher();
  const hullThick = 0.20;
  const outerSkin = (u: number, v: number): MaterialKey => {
    // Subtle dark recessed seam outline right along the rear cargo portal & station panels
    if (u >= U_DOOR_AFT - 0.004 && u <= U_RAMP_HINGE + 0.004) {
      const vo = vOpenAt(u);
      if (Math.abs(v - vo) < 0.009) return 'air_alu_seam';
    }
    if (v < 0.14) return pal.belly;
    return pal.skinA;
  };

  // =========================================================================
  // 1. HOLLOW FUSELAGE SHELL (u = 0.00 .. U_NOSE_JOIN) WITH OPEN REAR PORTAL
  // =========================================================================
  for (const side of [-1, 1] as const) {
    // 1a. Constant hollow mid-cabin barrel (u = U_RAMP_HINGE .. U_NOSE_JOIN)
    addCurvedPatch(
      b, evalPt, U_RAMP_HINGE, U_NOSE_JOIN, 30, 26,
      () => 0.0, () => 1.0, side, hullThick,
      outerSkin, 'air_bay_liner', 'air_alu_seam',
      { u0: false, u1: true, v0: false, v1: false }
    );

    // 1b. Open-bellied upswept aft portal frame: lower ramp bay section (u = U_SPLIT .. U_RAMP_HINGE)
    addCurvedPatch(
      b, evalPt, U_SPLIT, U_RAMP_HINGE, 14, 18,
      (u) => vOpenAt(u), () => 1.0, side, hullThick,
      outerSkin, 'air_bay_liner', 'air_alu_seam',
      { u0: false, u1: true, v0: true, v1: false }
    );

    // 1c. Open-bellied upswept aft portal frame: arched upper door section (u = U_DOOR_AFT .. U_SPLIT)
    addCurvedPatch(
      b, evalPt, U_DOOR_AFT, U_SPLIT, 14, 18,
      (u) => vOpenAt(u), () => 1.0, side, hullThick,
      outerSkin, 'air_bay_liner', 'air_alu_seam',
      { u0: false, u1: false, v0: true, v1: false }
    );

    // 1d. Solid closed upswept tailcone aft of upper door hinge (u = 0.00 .. U_DOOR_AFT)
    addCurvedPatch(
      b, evalPt, 0.004, U_DOOR_AFT, 10, 18,
      () => 0.0, () => 1.0, side, 0.16,
      pal.skinA, 'air_bay_liner', 'air_alu_seam',
      { u0: true, u1: false, v0: false, v1: false }
    );

    // 1e. Exterior flush paratroop jump door (aft of sponson, forward of ramp!) & crew portholes
    addCabinDoor(b, ev, [], 0.345, 0.44, side, 1.02, 2.02, pal, {
      doorStyle: 'plug',
      cornerRatio: 0.38,
    });
  }
  addWindowRow(b, ev, [], 0.39, 0.74, 0.56, 7, 0.40, 0.38, pal.glass, true, 0, {
    shape: 'squircle',
    shades: false,
    cornerRatio: 0.74,
  });

  // Heavy machined dark bulkhead collar framing the rear cargo portal threshold at z = RAMP_HINGE_Z
  for (const s of [-1, 1]) {
    b.addBox('air_alu_dark', 0.22, 2.45, 0.34, s * (BAY_HALF_W + 0.08), FLOOR_Y + 1.22, RAMP_HINGE_Z + 0.08);
    // Machined hydraulic hinge trunnion bosses along lower sill & upper actuator mount clevis
    b.addBox('air_gunmetal', 0.28, 0.34, 0.40, s * ACT_X, ACT_TOP_Y - 0.14, ACT_TOP_Z);
    b.addBox('air_gunmetal', 0.32, 0.28, 0.42, s * 1.95, FLOOR_Y - 0.10, RAMP_HINGE_Z - 0.04);
    b.addBox('air_gunmetal', 0.28, 0.28, 0.42, s * 0.85, FLOOR_Y - 0.10, RAMP_HINGE_Z - 0.04);
  }
  b.addBox('air_gunmetal', 0.28, 0.28, 0.42, 0, FLOOR_Y - 0.10, RAMP_HINGE_Z - 0.04);
  // Subtle rounded horizontal upper hinge header beam at z = DOOR_HINGE_Z
  b.addBox('air_alu_dark', 2.45, 0.22, 0.36, 0, DOOR_HINGE_Y + 0.18, DOOR_HINGE_Z - 0.12);

  // =========================================================================
  // 2. CAVERNOUS EMPTY CAR-SIZED VEHICLE CARGO BAY (19.9 m × 5.04 m × 3.80 m)
  //    NO CARS — clean FPS sky-drop staging floor with roller rails & details!
  // =========================================================================
  const bayLen = FWD_BULK_Z - RAMP_HINGE_Z; // 19.92 m
  const bayMidZ = 0.5 * (FWD_BULK_Z + RAMP_HINGE_Z);
  const deckW = BAY_HALF_W * 2.0 + 0.12;

  // Main reinforced flat steel cargo deck slab (segmented ~2.5 m so interior close-up views never clip long quads)
  const nDeckSeg = 8;
  const segLen = (bayLen + 0.20) / nDeckSeg;
  for (let si = 0; si < nDeckSeg; si++) {
    const sz = RAMP_HINGE_Z - 0.05 + (si + 0.5) * segLen;
    b.addBox('air_bay_floor', deckW, 0.24, segLen + 0.01, 0, FLOOR_Y - 0.12, sz);
  }
  b.addBox('air_alu_dark', deckW - 0.6, 0.72, 0.28, 0, FLOOR_Y - 0.46, RAMP_HINGE_Z + 0.14);

  // 4 longitudinal metallic roller-conveyor rails with alternating brass/steel roller segments
  const railXs = [-1.62, -0.58, 0.58, 1.62];
  for (const rx of railXs) {
    for (let si = 0; si < nDeckSeg; si++) {
      const sz = RAMP_HINGE_Z + 0.22 + (si + 0.5) * ((bayLen - 0.44) / nDeckSeg);
      const sl = (bayLen - 0.44) / nDeckSeg;
      b.addBox('air_alu_bare', 0.28, 0.036, sl, rx, FLOOR_Y + 0.018, sz);
      b.addBox('air_alu_seam', 0.14, 0.044, sl, rx, FLOOR_Y + 0.022, sz);
    }
    for (let z = RAMP_HINGE_Z + 0.85; z <= FWD_BULK_Z - 0.85; z += 1.05) {
      b.addBox('air_roller_brass', 0.11, 0.052, 0.34, rx, FLOOR_Y + 0.026, z);
    }
  }

  // Crisp safety-yellow vehicle guide stripes (centerline + dual 2.2 m car-track guides) & rear threshold hazard bars
  for (let z = RAMP_HINGE_Z + 1.2; z <= FWD_BULK_Z - 1.2; z += 1.85) {
    b.addBox('air_hazard_yellow', 0.085, 0.014, 1.05, 0, FLOOR_Y + 0.007, z);
  }
  for (const gx of [-1.12, 1.12, -2.14, 2.14]) {
    for (let si = 0; si < nDeckSeg; si++) {
      const sl = (bayLen - 0.80) / nDeckSeg;
      const sz = RAMP_HINGE_Z + 0.40 + (si + 0.5) * sl;
      b.addBox('air_hazard_yellow', 0.065, 0.012, sl, gx, FLOOR_Y + 0.006, sz);
    }
  }
  // Alternating yellow/dark threshold warning apron right at the rear drop edge
  for (let i = -5; i <= 5; i++) {
    b.addBox(i % 2 === 0 ? 'air_hazard_yellow' : 'air_alu_dark', 0.42, 0.020, 0.34, i * 0.44, FLOOR_Y + 0.010, RAMP_HINGE_Z + 0.20);
  }

  // Recessed floor tie-down D-ring strips along the outer deck edges
  for (const s of [-1, 1]) {
    b.addBox('air_alu_dull', 0.18, 0.032, bayLen - 0.4, s * 2.46, FLOOR_Y + 0.016, bayMidZ);
    for (let z = RAMP_HINGE_Z + 1.4; z <= FWD_BULK_Z - 1.2; z += 2.2) {
      b.addBox('air_alu_polished', 0.09, 0.048, 0.16, s * 2.12, FLOOR_Y + 0.024, z);
    }
  }

  // 16 arched circumferential aluminum I-beam fuselage ring ribs along the hollow cargo ceiling
  const nRibs = 16;
  for (let ri = 0; ri < nRibs; ri++) {
    const u = lerp(U_RAMP_HINGE + 0.012, 0.72, ri / (nRibs - 1));
    const isMajor = ri % 3 === 0;
    const ribMat: MaterialKey = isMajor ? 'air_alu_dull' : 'air_alu_rib';
    const rRad = isMajor ? 0.095 : 0.062;
    const arcPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 20; k++) {
      const f = k / 20;
      const side: 1 | -1 = f <= 0.5 ? 1 : -1;
      const v = lerp(0.32, 1.0, f <= 0.5 ? f * 2 : (1 - f) * 2);
      const p = evalPt(u, v, side);
      if (p.y < FLOOR_Y - 0.05) continue;
      // Pull inward slightly inside the inner hull liner
      const st = ev.sampleStation(u);
      const dx = p.x;
      const dy = p.y - st.cy;
      const dLen = Math.max(0.01, Math.hypot(dx, dy));
      arcPts.push(v3(p.x - (dx / dLen) * (hullThick + 0.04), p.y - (dy / dLen) * (hullThick + 0.04), p.z));
    }
    if (arcPts.length >= 3) {
      b.addTube(ribMat, arcPts, rRad, 6, false, false);
    }
  }

  // Longitudinal ceiling stringers & dual angled overhead HVAC/utility duct trunks
  for (const s of [-1, 1] as const) {
    for (const vStr of [0.58, 0.74, 0.88]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const u = lerp(U_RAMP_HINGE, 0.72, i / 14);
        const p = evalPt(u, vStr, s);
        const st = ev.sampleStation(u);
        const dx = p.x;
        const dy = p.y - st.cy;
        const dL = Math.max(0.01, Math.hypot(dx, dy));
        pts.push(v3(p.x - (dx / dL) * (hullThick + 0.055), p.y - (dy / dL) * (hullThick + 0.055), p.z));
      }
      b.addTube('air_alu_dull', pts, 0.036, 5, false, false);
    }
    // Overhead angled utility/avionics duct running the full length of the bay
    b.addBox('air_alu_bare', 0.42, 0.28, bayLen - 0.8, s * 2.18, FLOOR_Y + 3.05, bayMidZ);
    b.addBox('air_alu_seam', 0.10, 0.18, bayLen - 0.9, s * 1.98, FLOOR_Y + 2.98, bayMidZ);
    // Low side-wall structural kick-plate dado rails
    b.addBox('air_alu_dark', 0.16, 0.42, bayLen - 0.4, s * (BAY_HALF_W + 0.08), FLOOR_Y + 0.21, bayMidZ);

    // Folded paratroop canvas jump seats tucked tightly against both walls (keeps 5.04 m lane 100% clear!)
    for (let z = RAMP_HINGE_Z + 2.2; z <= FWD_BULK_Z - 1.4; z += 1.08) {
      b.addBox('air_seat_webbing', 0.12, 0.62, 0.86, s * (BAY_HALF_W + 0.16), FLOOR_Y + 0.86, z);
      b.addBox('air_alu_dark', 0.06, 0.92, 0.06, s * (BAY_HALF_W + 0.08), FLOOR_Y + 0.68, z - 0.44);
      b.addBox('air_hazard_yellow', 0.04, 0.04, 0.68, s * (BAY_HALF_W + 0.09), FLOOR_Y + 0.72, z);
    }
    // Continuous overhead tubular paratroop safety stanchion / grab rail
    b.addTube('air_alu_polished', [
      v3(s * (BAY_HALF_W + 0.04), FLOOR_Y + 1.32, RAMP_HINGE_Z + 1.6),
      v3(s * (BAY_HALF_W + 0.04), FLOOR_Y + 1.32, FWD_BULK_Z - 0.8),
    ], 0.026, 6, true, true);

    // Overhead glowing warm-white LED cargo-bay floodlight fixtures (8 per side = 16 total!)
    for (let z = RAMP_HINGE_Z + 1.4; z <= FWD_BULK_Z - 1.2; z += 2.45) {
      b.addBox('air_alu_dark', 0.28, 0.09, 0.78, s * 1.42, FLOOR_Y + 3.72, z);
      b.addBox('air_bay_led', 0.20, 0.04, 0.68, s * 1.42, FLOOR_Y + 3.67, z);
    }
    // Red fire extinguisher cylinders mounted cleanly near the rear loadmaster stations
    for (const fz of [RAMP_HINGE_Z + 0.95, 2.5, FWD_BULK_Z - 1.0]) {
      b.addCylinder('air_beacon_red', 0.095, 0.095, 0.56, 8, s * (BAY_HALF_W + 0.08), FLOOR_Y + 1.72, fz);
      b.addCylinder('air_alu_polished', 0.045, 0.06, 0.09, 6, s * (BAY_HALF_W + 0.08), FLOOR_Y + 2.04, fz);
    }
  }

  // Forward armored cockpit bulkhead wall (z = FWD_BULK_Z) — true elliptical cylinder matching
  // the inner hull contour so ZERO square corners ever poke through the curved fuselage shoulder!
  b.pushTransform([0, 3.92, FWD_BULK_Z + 0.12], [Math.PI * 0.5, 0, 0], [2.92, 1.0, 2.48]);
  b.addCylinder('air_bay_liner', 1.0, 1.0, 0.24, 28, 0, 0, 0);
  b.popMatrix();
  // Heavy crew entry door (center) + twin avionics grille louvers + upper raised flight-deck ledge
  b.addBox('air_alu_dark', 1.45, 2.18, 0.14, 0, FLOOR_Y + 1.09, FWD_BULK_Z - 0.05);
  b.addBox('air_alu_dull', 1.26, 2.00, 0.08, 0, FLOOR_Y + 1.09, FWD_BULK_Z - 0.09);
  b.addBox('air_hazard_yellow', 1.26, 0.09, 0.04, 0, FLOOR_Y + 1.08, FWD_BULK_Z - 0.13);
  b.addBox('air_alu_polished', 0.08, 0.22, 0.09, 0.44, FLOOR_Y + 1.02, FWD_BULK_Z - 0.14);
  for (const s of [-1, 1]) {
    b.addBox('air_alu_dark', 1.05, 0.82, 0.10, s * 1.48, FLOOR_Y + 2.52, FWD_BULK_Z - 0.04);
    b.addBox('air_alu_dark', 1.05, 1.32, 0.12, s * 1.48, FLOOR_Y + 0.82, FWD_BULK_Z - 0.04);
    for (let gy = 0; gy < 5; gy++) {
      b.addBox('air_alu_seam', 0.88, 0.06, 0.05, s * 1.48, FLOOR_Y + 2.26 + gy * 0.14, FWD_BULK_Z - 0.09);
    }
  }
  // Raised upper flight-deck overhead catwalk soffit (tucked strictly inside curved ceiling arch!)
  b.addBox('air_alu_dark', 3.55, 0.30, 1.05, 0, FLOOR_Y + 3.42, FWD_BULK_Z - 0.52);

  // Jump-master drop-light housings flanking rear ramp threshold (lenses toggled dynamically below!)
  const lightY = FLOOR_Y + 2.15;
  const lightZ = RAMP_HINGE_Z + 0.12;
  for (const s of [-1, 1]) {
    b.addBox('air_gunmetal', 0.18, 0.72, 0.22, s * (BAY_HALF_W + 0.02), lightY, lightZ);
  }

  root.add(b.build(`${root.name}_HullAndBay`, mats));

  // =========================================================================
  // 3. JUMP-MASTER DROP LIGHT LENSES (RED / AMBER / GREEN)
  // =========================================================================
  const lightMeshes: Record<'red' | 'amber' | 'green', THREE.Mesh[]> = { red: [], amber: [], green: [] };
  const lensGeo = new THREE.BoxGeometry(0.14, 0.18, 0.12);
  const specLights: Array<{ k: 'red' | 'amber' | 'green'; dy: number; mat: MaterialKey }> = [
    { k: 'red', dy: 0.21, mat: 'air_drop_red' },
    { k: 'amber', dy: 0.0, mat: 'air_drop_amber' },
    { k: 'green', dy: -0.21, mat: 'air_drop_green' },
  ];
  for (const sl of specLights) {
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(lensGeo, mats.get(sl.mat));
      m.name = `C17_DropLight_${sl.k}_${s > 0 ? 'L' : 'R'}`;
      m.position.set(s * (BAY_HALF_W - 0.04), lightY + sl.dy, lightZ - 0.08);
      root.add(m);
      lightMeshes[sl.k].push(m);
    }
  }

  // =========================================================================
  // 4. ANIMATED REAR LOWER RAMP (`C17_CargoRamp_Lower`) + FOLDING TOES (`C17_RampToes`)
  // =========================================================================
  const rampPivot = new THREE.Group();
  rampPivot.name = 'C17_CargoRamp_Lower';
  rampPivot.position.set(0, FLOOR_Y, RAMP_HINGE_Z);

  const toRampLocal = (p: Vec3): Vec3 => rotX(v3(p.x, p.y - FLOOR_Y, p.z - RAMP_HINGE_Z), -RAMP_CLOSED_X);
  const rb = new MeshBatcher();

  // 4a. Exact curved exterior painted belly skin (lands flush on `ev` when rotX == RAMP_CLOSED_X!)
  for (const side of [-1, 1] as const) {
    addCurvedPatch(
      rb, evalPt, U_SPLIT, U_RAMP_HINGE, 14, 16,
      () => 0.0, (u) => vOpenAt(u), side, 0.14,
      (u, v) => {
        const vo = vOpenAt(u);
        if (Math.abs(v - vo) < 0.012 || u < U_SPLIT + 0.004 || u > U_RAMP_HINGE - 0.004) return 'air_alu_seam';
        return pal.skinA;
      },
      'air_alu_dark', 'air_alu_seam',
      { u0: true, u1: true, v0: false, v1: true },
      toRampLocal
    );
  }

  // 4b. Flat heavy-duty steel drive-on vehicle deck (tucked cleanly inside curved outer belly cheeks when closed!)
  const rampDeckW = BAY_HALF_W * 2.0 - 0.38;
  rb.addBox('air_bay_floor', rampDeckW, 0.18, RAMP_LEN - 0.08, 0, -0.09, -0.5 * RAMP_LEN);
  // Structural longitudinal under-deck keel spine staying strictly inside curved belly radius
  rb.addBox('air_alu_dark', 2.85, 0.28, RAMP_LEN - 0.32, 0, -0.30, -0.5 * RAMP_LEN);

  // Matching 4 longitudinal roller-conveyor rails + brass rollers continuing seamlessly from cargo floor!
  for (const rx of railXs) {
    rb.addBox('air_alu_bare', 0.28, 0.036, RAMP_LEN - 0.25, rx, 0.018, -0.5 * RAMP_LEN);
    rb.addBox('air_alu_seam', 0.14, 0.044, RAMP_LEN - 0.30, rx, 0.022, -0.5 * RAMP_LEN);
    for (let z = -0.65; z >= -(RAMP_LEN - 0.65); z -= 0.98) {
      rb.addBox('air_roller_brass', 0.11, 0.052, 0.32, rx, 0.026, z);
    }
  }
  // Transverse non-skid grip cleat ribs & safety-yellow wheel-guide stripes on the ramp deck
  for (let z = -0.55; z >= -(RAMP_LEN - 0.35); z -= 0.62) {
    rb.addBox('air_alu_seam', rampDeckW - 0.28, 0.026, 0.075, 0, 0.013, z);
  }
  for (const gx of [-1.12, 1.12, -2.08, 2.08]) {
    rb.addBox('air_hazard_yellow', 0.065, 0.014, RAMP_LEN - 0.3, gx, 0.008, -0.5 * RAMP_LEN);
  }
  for (let z = -0.8; z >= -(RAMP_LEN - 0.8); z -= 1.55) {
    rb.addBox('air_hazard_yellow', 0.085, 0.014, 0.82, 0, 0.008, z);
  }
  // Armored low side wheel-guide curbs (tucked inside curved outer ramp skin!) + actuator clevis lugs
  for (const s of [-1, 1]) {
    rb.addBox('air_alu_dark', 0.18, 0.34, RAMP_LEN - 0.18, s * (BAY_HALF_W - 0.24), 0.16, -0.5 * RAMP_LEN);
    rb.addBox('air_alu_dull', 0.08, 0.10, RAMP_LEN - 0.24, s * (BAY_HALF_W - 0.32), 0.24, -0.5 * RAMP_LEN);
    rb.addBox('air_gunmetal', 0.22, 0.22, 0.34, s * ACT_X, ACT_BOT_LOCAL_Y, ACT_BOT_LOCAL_Z);
  }
  for (const hx of [-2.1, -0.7, 0.7, 2.1]) {
    rb.addBox('air_gunmetal', 0.28, 0.18, 0.26, hx, -0.02, -RAMP_LEN - 0.02);
  }
  rampPivot.add(rb.build('C17_CargoRamp_Mesh', mats));

  // 4c. 4-section hinged folding loading toes at trailing edge of lower ramp
  const toesPivot = new THREE.Group();
  toesPivot.name = 'C17_RampToes';
  toesPivot.position.set(0, 0, -RAMP_LEN);
  const tb = new MeshBatcher();
  // Narrower toes tucked cleanly inside the closed ramp tail lip
  const toeXs = [-1.62, -0.54, 0.54, 1.62];
  for (const tx of toeXs) {
    // Wedge-tapered loading toe panel matching `boeing-c-17-globemaster-iii-rear-tail-op-3.jpg`!
    tb.addBox('air_alu_dull', 0.98, 0.085, TOES_LEN * 0.68, tx, -0.042, -TOES_LEN * 0.34);
    tb.addBox('air_alu_bare', 0.94, 0.045, TOES_LEN * 0.36, tx, -0.052, -TOES_LEN * 0.82);
    tb.addBox('air_bay_floor', 0.68, 0.022, TOES_LEN - 0.14, tx, 0.008, -TOES_LEN * 0.50);
    tb.addBox('air_hazard_yellow', 0.94, 0.018, 0.09, tx, 0.006, -TOES_LEN + 0.08);
    for (let z = -0.24; z >= -(TOES_LEN - 0.24); z -= 0.28) {
      tb.addBox('air_alu_seam', 0.84, 0.024, 0.055, tx, 0.014, z);
    }
  }
  toesPivot.add(tb.build('C17_RampToes_Mesh', mats));
  rampPivot.add(toesPivot);
  root.add(rampPivot);

  // =========================================================================
  // 5. ANIMATED UPPER CURVED CLAMSHELL PRESSURE DOOR (`C17_CargoDoor_Upper`)
  // =========================================================================
  const doorPivot = new THREE.Group();
  doorPivot.name = 'C17_CargoDoor_Upper';
  doorPivot.position.set(0, DOOR_HINGE_Y, DOOR_HINGE_Z);
  const toDoorLocal = (p: Vec3): Vec3 => v3(p.x, p.y - DOOR_HINGE_Y, p.z - DOOR_HINGE_Z);

  const db = new MeshBatcher();
  for (const side of [-1, 1] as const) {
    addCurvedPatch(
      db, evalPt, U_DOOR_AFT, U_SPLIT, 14, 16,
      () => 0.0, (u) => vOpenAt(u), side, 0.18,
      (u, v) => {
        const vo = vOpenAt(u);
        if (Math.abs(v - vo) < 0.014 || u > U_SPLIT - 0.005 || u < U_DOOR_AFT + 0.005) return 'air_alu_seam';
        return pal.skinA;
      },
      'air_alu_dull', 'air_alu_seam',
      { u0: true, u1: true, v0: false, v1: true },
      toDoorLocal
    );
  }
  // Compact inner latch beam on underside of clamshell door (stays strictly inside fuselage when stowed!)
  db.addBox('air_alu_dark', 2.95, 0.14, 0.22, 0, 3.30 - DOOR_HINGE_Y + 0.26, -14.88 - DOOR_HINGE_Z - 0.18);
  doorPivot.add(db.build('C17_CargoDoor_Mesh', mats));
  root.add(doorPivot);

  // =========================================================================
  // 6. DUAL TELESCOPING HYDRAULIC RAMP ACTUATOR RAMS (L / R)
  // =========================================================================
  const barrelLen = 2.05;
  const rodLen = 2.15;
  const barrelGeo = new THREE.CylinderGeometry(0.115, 0.115, barrelLen, 12);
  barrelGeo.translate(0, barrelLen * 0.5, 0);
  const rodGeo = new THREE.CylinderGeometry(0.068, 0.068, rodLen, 12);
  rodGeo.translate(0, rodLen * 0.5, 0);

  const actBarrels: THREE.Mesh[] = [];
  const actRods: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const tag = s > 0 ? 'L' : 'R';
    const barrel = new THREE.Mesh(barrelGeo, mats.get('air_gunmetal'));
    barrel.name = `C17_ActBarrel_${tag}`;
    barrel.position.set(s * ACT_X, ACT_TOP_Y, ACT_TOP_Z);
    root.add(barrel);
    actBarrels.push(barrel);

    const rod = new THREE.Mesh(rodGeo, mats.get('air_alu_polished'));
    rod.name = `C17_ActRod_${tag}`;
    root.add(rod);
    actRods.push(rod);
  }

  // Helper computing exact actuator orientation & piston rod slide for any rampX
  const upY = new THREE.Vector3(0, 1, 0);
  const tmpTop = new THREE.Vector3();
  const tmpBot = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();

  const updateActuator = (idx: number, sSign: number, rampX: number): {
    bQuat: THREE.Quaternion;
    rPos: THREE.Vector3;
    rQuat: THREE.Quaternion;
  } => {
    const botRot = rotX(v3(0, ACT_BOT_LOCAL_Y, ACT_BOT_LOCAL_Z), rampX);
    tmpTop.set(sSign * ACT_X, ACT_TOP_Y, ACT_TOP_Z);
    tmpBot.set(sSign * ACT_X, FLOOR_Y + botRot.y, RAMP_HINGE_Z + botRot.z);
    tmpDir.subVectors(tmpBot, tmpTop);
    const dist = Math.max(0.5, tmpDir.length());
    tmpDir.divideScalar(dist);
    tmpQuat.setFromUnitVectors(upY, tmpDir);
    const rPos = tmpBot.clone().addScaledVector(tmpDir, -Math.min(rodLen, dist - 0.12));
    actBarrels[idx].quaternion.copy(tmpQuat);
    actRods[idx].position.copy(rPos);
    actRods[idx].quaternion.copy(tmpQuat);
    return { bQuat: tmpQuat.clone(), rPos, rQuat: tmpQuat.clone() };
  };

  // =========================================================================
  // 7. ATTACH SOLIDARC B-REP CAD AIRFRAME (NOSE, WINGS, 4× F117, GEAR, T-TAIL)
  // =========================================================================
  root.add(instantiateSolidArcGroup('boeing_c17', ['Airframe'], mats, pal, `${root.name}_CAD`));

  // =========================================================================
  // 8. LIVE ANIMATION CONTROLLER + EMBEDDED glTF 2.0 AnimationClips
  // =========================================================================
  const applyPose = (s: number): void => {
    const p = evalRampPose(clamp01(s));
    rampPivot.rotation.set(p.rampX, 0, 0);
    toesPivot.rotation.set(p.toesX, 0, 0);
    doorPivot.position.set(0, DOOR_HINGE_Y, DOOR_HINGE_Z + p.doorSlideZ);
    doorPivot.rotation.set(p.doorX, 0, 0);
    updateActuator(0, -1, p.rampX);
    updateActuator(1, 1, p.rampX);
    for (const k of ['red', 'amber', 'green'] as const) {
      const vis = k === p.lightState;
      for (const m of lightMeshes[k]) m.visible = vis;
    }
  };

  const buildClip = (name: string, duration: number, sampleS: (tNorm: number) => number, steps = 40): THREE.AnimationClip => {
    const times: number[] = [];
    const rampQ: number[] = [];
    const toesQ: number[] = [];
    const doorQ: number[] = [];
    const doorP: number[] = [];
    const bLQ: number[] = [];
    const bRQ: number[] = [];
    const rLP: number[] = [];
    const rRP: number[] = [];
    const q = new THREE.Quaternion();
    const axX = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i <= steps; i++) {
      const tn = i / steps;
      times.push(tn * duration);
      const p = evalRampPose(clamp01(sampleS(tn)));
      q.setFromAxisAngle(axX, p.rampX); rampQ.push(q.x, q.y, q.z, q.w);
      q.setFromAxisAngle(axX, p.toesX); toesQ.push(q.x, q.y, q.z, q.w);
      q.setFromAxisAngle(axX, p.doorX); doorQ.push(q.x, q.y, q.z, q.w);
      doorP.push(0, DOOR_HINGE_Y, DOOR_HINGE_Z + p.doorSlideZ);
      const aR = updateActuator(0, -1, p.rampX);
      const aL = updateActuator(1, 1, p.rampX);
      bRQ.push(aR.bQuat.x, aR.bQuat.y, aR.bQuat.z, aR.bQuat.w);
      bLQ.push(aL.bQuat.x, aL.bQuat.y, aL.bQuat.z, aL.bQuat.w);
      rRP.push(aR.rPos.x, aR.rPos.y, aR.rPos.z);
      rLP.push(aL.rPos.x, aL.rPos.y, aL.rPos.z);
    }
    return new THREE.AnimationClip(name, duration, [
      new THREE.QuaternionKeyframeTrack('C17_CargoRamp_Lower.quaternion', times, rampQ),
      new THREE.QuaternionKeyframeTrack('C17_RampToes.quaternion', times, toesQ),
      new THREE.VectorKeyframeTrack('C17_CargoDoor_Upper.position', times, doorP),
      new THREE.QuaternionKeyframeTrack('C17_CargoDoor_Upper.quaternion', times, doorQ),
      new THREE.QuaternionKeyframeTrack('C17_ActBarrel_L.quaternion', times, bLQ),
      new THREE.QuaternionKeyframeTrack('C17_ActBarrel_R.quaternion', times, bRQ),
      new THREE.QuaternionKeyframeTrack('C17_ActRod_L.quaternion', times, bLQ),
      new THREE.QuaternionKeyframeTrack('C17_ActRod_R.quaternion', times, bRQ),
      new THREE.VectorKeyframeTrack('C17_ActRod_L.position', times, rLP),
      new THREE.VectorKeyframeTrack('C17_ActRod_R.position', times, rRP),
    ]);
  };

  const animations: THREE.AnimationClip[] = [
    // Seamless 10 s FPS sky-drop loop: closed -> open flat (hold 2.2 s) -> closed
    buildClip('CargoRamp_Cycle', 10.0, (t) => {
      if (t < 0.08) return 0;
      if (t < 0.42) return smoothstep(0.08, 0.42, t) * 0.62;
      if (t < 0.64) return 0.62;
      if (t < 0.94) return (1 - smoothstep(0.64, 0.94, t)) * 0.62;
      return 0;
    }, 48),
    // Closed -> flat horizontal FPS sky-drop pose (4.0 s)
    buildClip('CargoRamp_Airdrop', 4.0, (t) => smoothstep(0, 1, t) * 0.62, 32),
    // Closed -> ground tarmac vehicle loading pose (4.8 s)
    buildClip('CargoRamp_GroundLoad', 4.8, (t) => smoothstep(0, 1, t) * 1.0, 36),
  ];

  let mode: RampMode = opts.initialMode ?? 'cycle';
  const poseMap = { closed: 0.0, airdrop: 0.62, ground: 1.0 } as const;
  let currentS = opts.initialPose !== undefined ? poseMap[opts.initialPose] : (mode === 'cycle' ? 0.58 : poseMap[mode]);
  let cycleTime = 3.8; // Start near open airdrop pose so users immediately see the motion & open bay
  applyPose(currentS);

  const animated: AnimatedRig = {
    update: (_elapsed: number, dt: number) => {
      const step = Math.min(0.1, Math.max(0, dt));
      if (mode === 'cycle') {
        cycleTime = (cycleTime + step) % 10.0;
        const t = cycleTime / 10.0;
        const target =
          t < 0.08 ? 0 :
          t < 0.42 ? smoothstep(0.08, 0.42, t) * 0.62 :
          t < 0.64 ? 0.62 :
          t < 0.94 ? (1 - smoothstep(0.64, 0.94, t)) * 0.62 : 0;
        currentS += (target - currentS) * Math.min(1, step * 6.0);
      } else {
        const target = poseMap[mode];
        const speed = 0.24; // ~4.1 s full travel
        const diff = target - currentS;
        if (Math.abs(diff) <= speed * step) currentS = target;
        else currentS += Math.sign(diff) * speed * step;
      }
      applyPose(currentS);
    },
  };

  const controller: RampController = {
    setMode: (m: RampMode) => {
      mode = m;
    },
    getMode: () => mode,
    getOpenAmount: () => currentS,
  };

  return { group: root, animated, controller, animations };
}

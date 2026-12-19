import * as THREE from 'three';
import { MeshBatcher, v3, type Vec3 } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import { clamp, createRng, lerp } from './rng';
import {
  addBeveledTrainWindow,
  addBrakeWheel,
  addCoupler,
  addExtrudedZ,
  addHandrailRun,
  addLadder,
  addOrganicLump,
  addOvergrowthOnCar,
  addQuadFacing,
  addStirrupStep,
  addWeatheringPatches,
  buildBogie,
  finalizeTrainCar,
  getTrainPalette,
  resolveTrainCondition,
  TRAIN_COUPLER_Y,
  TRAIN_GAUGE,
  TRAIN_HALF_GAUGE,
  type BuiltTrainCar,
  type TrainOptions,
  type TrainPalette,
} from './trainCommon';
import { DEFAULT_DAMAGE, type TrainVariant } from './types';

// ---------------------------------------------------------------------------
// Shared precision helpers for sculpted aerodynamic & heritage locomotives
// ---------------------------------------------------------------------------
function ensureCcwXY(ring: ReadonlyArray<[number, number]>): Array<[number, number]> {
  let area = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % n];
    area += x0 * y1 - x1 * y0;
  }
  const copy = ring.map(([x, y]): [number, number] => [x, y]);
  if (area < 0) copy.reverse();
  return copy;
}

/** Add a smooth closed loft along ascending +Z with guaranteed outward-facing normals. */
function addOutwardLoftZ(
  b: MeshBatcher,
  mat: MaterialKey,
  sections: ReadonlyArray<{ z: number; pts: ReadonlyArray<[number, number]> }>,
  opts: { smoothAround?: boolean; smoothAlong?: boolean; capStart?: boolean; capEnd?: boolean; capMat?: MaterialKey } = {}
): void {
  const { smoothAround = true, smoothAlong = true, capStart = false, capEnd = false, capMat = mat } = opts;
  if (sections.length < 2) return;
  const mid = sections[Math.floor(sections.length * 0.5)].pts;
  let area = 0;
  for (let i = 0; i < mid.length; i++) {
    const [x0, y0] = mid[i];
    const [x1, y1] = mid[(i + 1) % mid.length];
    area += x0 * y1 - x1 * y0;
  }
  const zInc = sections[sections.length - 1].z >= sections[0].z;
  const needFlip = zInc ? area < 0 : area > 0;
  const rings: Vec3[][] = sections.map((sec) => {
    const arr = needFlip ? [...sec.pts].reverse() : sec.pts;
    return arr.map(([x, y]) => ({ x, y, z: sec.z }));
  });
  b.addLoftRings(mat, rings, smoothAround, smoothAlong, capStart, capEnd, capMat, capMat);
}

/** Superellipse / rounded-top rail carbody profile centered on x = 0, CCW in XY. */
function superCarRing(
  halfW: number,
  yBot: number,
  yTop: number,
  opts: { segs?: number; shoulderFrac?: number; flatBot?: number; crown?: number; cheekBulge?: number } = {}
): Array<[number, number]> {
  const { segs = 28, shoulderFrac = 0.68, flatBot = 0.72, crown = 1.0, cheekBulge = 0 } = opts;
  const pts: Array<[number, number]> = [];
  const cy = lerp(yBot, yTop, 0.5);
  const hh = Math.max(0.01, (yTop - yBot) * 0.5);
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    let x: number;
    let y: number;
    if (sa >= 0) {
      const s = sa;
      const wScale = s < shoulderFrac ? 1.0 : Math.cos(((s - shoulderFrac) / Math.max(0.05, 1 - shoulderFrac)) * Math.PI * 0.48) ** (0.85 / crown);
      x = Math.sign(ca) * Math.pow(Math.abs(ca), 0.52) * halfW * wScale;
      // Optional sculpted lateral vortex cheek flare (Shinkansen N700S Dual Supreme Wing!)
      if (cheekBulge > 0 && s > 0.12 && s < 0.78) {
        const cb = Math.sin(((s - 0.12) / 0.66) * Math.PI);
        x += Math.sign(ca) * Math.abs(ca) * cheekBulge * cb * cb;
      }
      y = cy + hh * Math.pow(s, 0.78);
    } else {
      const s = -sa;
      const wScale = lerp(1.0, flatBot, Math.pow(s, 2.2));
      x = Math.sign(ca) * Math.pow(Math.abs(ca), 0.48) * halfW * wScale;
      y = cy - hh * Math.pow(s, 0.72);
    }
    pts.push([x, y]);
  }
  return ensureCcwXY(pts);
}

/** Add a clean horizontal cylinder along X (centered at cx, cy, cz, length lenX). */
function addCylX(b: MeshBatcher, mat: MaterialKey, r: number, lenX: number, cx: number, cy: number, cz: number, segs = 14): void {
  b.pushTransform([cx, cy, cz], [0, 0, Math.PI * 0.5]);
  b.addCylinder(mat, r, r, lenX, segs, 0, 0, 0);
  b.popMatrix();
}

/** Add a clean horizontal cylinder along Z (centered at cx, cy, cz, length lenZ). */
function addCylZ(b: MeshBatcher, mat: MaterialKey, rRear: number, lenZ: number, cx: number, cy: number, cz: number, segs = 16, rFront = rRear): void {
  b.pushTransform([cx, cy, cz], [Math.PI * 0.5, 0, 0]);
  // Rotating +PI/2 around X maps local +Y (rTop) -> world +Z (front)
  b.addCylinder(mat, rFront, rRear, lenZ, segs, 0, 0, 0);
  b.popMatrix();
}

/** Reusable articulated single-arm Z-pantograph (with red porcelain insulators & twin carbon strips). */
function buildSingleArmPantograph(
  mats: MaterialLibrary,
  name: string,
  pal: TrainPalette,
  lift: number,
  facing: 1 | -1,
  opts: { aeroShroud?: boolean; insulatorMat?: MaterialKey } = {}
): THREE.Group {
  const { aeroShroud = false, insulatorMat = 'train_safety_red' } = opts;
  const pb = new MeshBatcher();
  pb.addBox(pal.underframe, 1.08, 0.08, 1.24, 0, 0.14, 0);
  for (const [ix, iz] of [
    [-0.46, -0.48],
    [0.46, -0.48],
    [0.0, 0.50],
  ] as const) {
    pb.addCylinder(insulatorMat, 0.072, 0.088, 0.15, 8, ix, 0.075, iz);
  }
  const hMid = lerp(0.20, 0.88, lift);
  const hTop = lerp(0.32, 1.54, lift);
  const zKnee = facing * lerp(-1.12, -0.74, lift);
  pb.addTube(aeroShroud ? 'train_shinkansen_white' : pal.safetyRed, [v3(0, 0.20, facing * 0.38), v3(0, hMid, zKnee)], 0.036, 7, true, true);
  for (const s of [-0.17, 0.17]) {
    pb.addTube(pal.stainless, [v3(s, hMid, zKnee), v3(s, hTop, facing * 0.08)], 0.022, 6, true, true);
  }
  for (const dz of [-0.09, 0.09]) {
    pb.addTube(
      'train_coal',
      [
        v3(-0.90, hTop - 0.11, facing * 0.08 + dz),
        v3(-0.68, hTop, facing * 0.08 + dz),
        v3(0.68, hTop, facing * 0.08 + dz),
        v3(0.90, hTop - 0.11, facing * 0.08 + dz),
      ],
      0.017,
      5,
      true,
      true
    );
  }
  if (aeroShroud) {
    // Low-drag Shinkansen wedge side noise barriers framing the pantograph base
    for (const s of [-1, 1]) {
      pb.addBox('train_shinkansen_white', 0.12, 0.52, 2.25, s * 0.92, 0.26, 0);
      pb.addBox('train_shinkansen_blue', 0.13, 0.08, 2.20, s * 0.92, 0.48, 0);
    }
  }
  const node = pb.build(name, mats);
  return node;
}

/** Add a flat recessed rectangular headlight / ditch-light bezel pod. */
function addLampCan(
  b: MeshBatcher,
  cx: number,
  cy: number,
  cz: number,
  dirZ: 1 | -1,
  radius: number,
  depth: number,
  housingMat: MaterialKey,
  lensMat: MaterialKey,
  rimMat: MaterialKey = 'train_stainless'
): void {
  addCylZ(b, housingMat, radius + 0.04, depth, cx, cy, cz, 14);
  addCylZ(b, rimMat, radius + 0.025, 0.045, cx, cy, cz + dirZ * (depth * 0.5), 14);
  addCylZ(b, lensMat, radius, 0.03, cx, cy, cz + dirZ * (depth * 0.5 + 0.02), 14);
}

/** Add European UIC twin rectangular spring buffers + screw-link coupler hook + coiled brake hoses. */
function addEuropeanBuffers(b: MeshBatcher, zFace: number, dirZ: 1 | -1, pal: TrainPalette): void {
  const bufY = 1.05;
  for (const s of [-1, 1]) {
    const bx = s * 0.875; // Exact 1.75 m UIC buffer center-to-center spacing!
    b.addBox(pal.underframe, 0.28, 0.28, 0.08, bx, bufY, zFace + dirZ * 0.04);
    addCylZ(b, pal.bogie, 0.11, 0.34, bx, bufY, zFace + dirZ * 0.22, 12);
    addCylZ(b, pal.stainless, 0.075, 0.22, bx, bufY, zFace + dirZ * 0.46, 10);
    // Curved rectangular buffer plate
    b.addBox(pal.grime, 0.46, 0.34, 0.055, bx, bufY, zFace + dirZ * 0.58);
    // Hanging red & yellow UIC air-brake jumper hoses
    const hMat: MaterialKey = s === -1 ? 'train_safety_red' : 'train_safety_yellow';
    b.addTube(
      hMat,
      [v3(s * 0.34, bufY - 0.06, zFace + dirZ * 0.06), v3(s * 0.40, bufY - 0.38, zFace + dirZ * 0.24), v3(s * 0.28, bufY - 0.46, zFace + dirZ * 0.16)],
      0.024,
      6,
      true,
      true
    );
  }
  // Central screw-link draw-hook pocket
  b.addBox(pal.underframe, 0.30, 0.26, 0.18, 0, bufY, zFace + dirZ * 0.09);
  b.addTube(pal.bogie, [v3(0, bufY, zFace + dirZ * 0.16), v3(0, bufY - 0.14, zFace + dirZ * 0.38), v3(0, bufY + 0.06, zFace + dirZ * 0.42)], 0.026, 6, true, true);
}

/** Add a twin-box/single-box angled numberboard housing flanking a sloped front face. */
function addNumberboard(b: MeshBatcher, cx: number, cy: number, cz: number, yawY: number, pitchX: number, w: number, h: number, lit: boolean): void {
  b.pushTransform([cx, cy, cz], [pitchX, yawY, 0]);
  b.addBox('train_underframe', w + 0.06, h + 0.06, 0.10, 0, 0, 0);
  b.addBox(lit ? 'train_headlight' : 'train_stainless_dull', w, h, 0.03, 0, 0, 0.05);
  b.addBox('train_underframe', w * 0.68, h * 0.42, 0.02, 0, 0, 0.062);
  b.popMatrix();
}

function initLoco(name: string, opts: TrainOptions) {
  const variant: TrainVariant = opts.variant ?? 'clean';
  const damage = opts.damage ?? DEFAULT_DAMAGE;
  const condition = resolveTrainCondition(variant, damage, opts.condition);
  const lightsOn = opts.lightsOn ?? condition === 'intact';
  const pal = getTrainPalette(variant, condition, opts.liveryIndex ?? 0, lightsOn);
  const rng = createRng(damage.seed + (opts.carIndex ?? 0) * 197 + 901);
  const group = new THREE.Group();
  group.name = `${name}_${variant}${opts.carIndex !== undefined ? `_${opts.carIndex}` : ''}`;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = `${group.name}_Body`;
  group.add(bodyRoot);
  return { variant, condition, damage, pal, lightsOn, rng, group, bodyRoot, wrecked: condition === 'wrecked', b: new MeshBatcher() };
}

// ---------------------------------------------------------------------------
// 1. Heavy 4-8-4 Steam Locomotive (Union Pacific 844 FEF-3 Northern)
// ---------------------------------------------------------------------------
export function buildSteamLocomotive(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const { variant, condition, damage, pal, lightsOn, rng, group, bodyRoot, wrecked, b } = initLoco('Train_SteamLoco', opts);
  const totalLen = 17.8;
  const driverR = 1.016; // 80-inch Boxpok drivers!
  const black: MaterialKey = condition === 'wrecked' ? 'train_grime_dark' : 'train_steam_black';
  const graphite: MaterialKey = condition === 'wrecked' ? 'train_bogie_rust' : 'train_steam_graphite';
  const brass: MaterialKey = 'train_brass';
  const trim: MaterialKey = condition === 'intact' ? 'train_white_trim' : 'train_stainless_dull';
  const lampHead: MaterialKey = lightsOn ? 'train_glass_amber' : 'train_headlight_off';
  const lampMars: MaterialKey = lightsOn ? 'train_taillight' : 'train_headlight_off';
  const boilerY = 3.08;

  // Heavy cast-steel locomotive bed frame spanning full wheelset run
  b.addBox(pal.underframe, 1.18, 0.78, 15.2, 0, 1.18, -0.35);
  b.addBox(pal.underframe, 3.16, 0.36, 0.85, 0, 0.98, 7.25); // Front pilot beam

  // Tapered multi-course cylindrical satin-black boiler + firebox wrapper + graphite smokebox
  addCylZ(b, black, 1.18, 5.2, 0, boilerY, -2.1, 24);
  addCylZ(b, black, 1.18, 3.2, 0, boilerY, 2.05, 24, 1.08);
  addCylZ(b, black, 1.08, 1.6, 0, boilerY, 4.4, 24, 1.06);
  // Gleaming graphite-silver riveted smokebox!
  addCylZ(b, graphite, 1.065, 2.25, 0, boilerY, 6.22, 26);
  // Lower wide firebox wrapper beneath rear boiler
  b.addBox(black, 2.48, 1.48, 3.9, 0, 2.26, -3.5);
  // 6 spun-brass boiler jacket bands
  for (const bz of [-4.2, -2.4, -0.6, 1.1, 2.9, 5.08]) {
    const r = bz < 0.5 ? 1.195 : lerp(1.19, 1.075, clamp((bz - 0.5) / 4.6, 0, 1));
    addCylZ(b, brass, r, 0.08, 0, boilerY, bz, 24);
  }

  // Dished convex smokebox front door + perimeter flange + 20 radial dog clamps + latch wheel
  const zDoor = 7.36;
  addCylZ(b, graphite, 0.84, 0.14, 0, boilerY, zDoor, 24, 0.72);
  addCylZ(b, black, 0.68, 0.09, 0, boilerY, zDoor + 0.09, 20, 0.50);
  addCylZ(b, brass, 0.18, 0.06, 0, boilerY, zDoor + 0.16, 12);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    b.addBox(pal.stainless, 0.06, 0.06, 0.10, Math.cos(a) * 0.76, boilerY + Math.sin(a) * 0.76, zDoor + 0.06);
  }
  // Stacked UP 844 dual nose lamps: upper amber headlight + lower red oscillating Mars gyralite!
  b.addBox(black, 0.44, 0.10, 0.48, 0, boilerY + 1.08, zDoor - 0.16);
  addLampCan(b, 0, boilerY + 0.52, zDoor + 0.18, 1, 0.19, 0.34, black, lampHead);
  addLampCan(b, 0, boilerY - 0.32, zDoor + 0.20, 1, 0.16, 0.30, black, lampMars);
  // Twin angled illuminated X-844 numberboards flanking the smokebox front
  for (const s of [-1, 1]) {
    addNumberboard(b, s * 0.72, boilerY + 0.88, zDoor - 0.32, s * 0.42, -0.10, 0.54, 0.22, lightsOn);
  }

  // Iconic curved "elephant-ear" UP 844 smoke deflectors flanking the smokebox!
  for (const s of [-1, 1]) {
    b.addBox(black, 0.055, 1.88, 2.38, s * 1.44, boilerY + 0.12, 6.26);
    b.addBox(trim, 0.068, 0.06, 2.40, s * 1.44, boilerY - 0.80, 6.26);
    // Rolled top deflector lip
    b.pushTransform([s * 1.38, boilerY + 1.08, 6.26], [0, 0, s * 0.48]);
    b.addBox(black, 0.18, 0.05, 2.34);
    b.popMatrix();
    for (const sz of [5.45, 7.05]) {
      b.addBox(pal.underframe, 0.42, 0.07, 0.07, s * 1.20, boilerY + 0.36, sz);
      b.addBox(pal.underframe, 0.42, 0.07, 0.07, s * 1.20, boilerY - 0.42, sz);
    }
  }

  // Double smokestack, feedwater heater drum, swinging brass bell in yoke, steam & sand domes, whistles
  addCylZ(b, graphite, 0.38, 0.62, 0, boilerY + 1.08, 6.86, 16); // Elesco feedwater heater
  b.addCylinder(black, 0.30, 0.36, 0.62, 16, 0, boilerY + 1.24, 6.08);
  b.addCylinder(brass, 0.37, 0.34, 0.07, 16, 0, boilerY + 1.54, 6.08);
  // Brass bell in curved yoke (flared wider at bottom!)
  b.addCylinder(brass, 0.11, 0.22, 0.34, 14, 0, boilerY + 1.26, 5.10);
  b.addTube(black, [v3(-0.26, boilerY + 1.06, 5.10), v3(-0.26, boilerY + 1.48, 5.10), v3(0.26, boilerY + 1.48, 5.10), v3(0.26, boilerY + 1.06, 5.10)], 0.024, 6, true, true);
  // Streamlined sand & steam dome casing along boiler spine
  b.addCylinder(black, 0.56, 0.50, 0.64, 18, 0, boilerY + 1.30, 3.05);
  b.addCylinder(black, 0.62, 0.54, 0.68, 18, 0, boilerY + 1.32, 0.45);
  b.addBox(black, 1.04, 0.56, 2.75, 0, boilerY + 1.30, 1.75);
  // Triple brass steam whistles & turbo-generator
  for (let wi = -1; wi <= 1; wi++) {
    b.addCylinder(brass, 0.055, 0.055, 0.42 + (wi === 0 ? 0.12 : 0), 10, 0.44, boilerY + 1.26, -1.65 + wi * 0.12);
  }
  b.addCylinder(black, 0.24, 0.24, 0.48, 12, -0.35, boilerY + 1.28, -4.15);

  // Scalloped running boards with crisp white safety stripe, boiler handrails & air reservoirs
  for (const s of [-1, 1]) {
    b.addBox(black, 0.52, 0.08, 12.6, s * 1.42, 2.24, 1.1);
    b.addBox(trim, 0.04, 0.14, 12.6, s * 1.67, 2.24, 1.1);
    // Longitudinal boiler handrail & piping
    b.addTube(pal.stainless, [v3(s * 1.24, boilerY + 0.34, -4.8), v3(s * 1.14, boilerY + 0.34, 6.85)], 0.022, 6, true, true);
    b.addTube('train_copper', [v3(s * 1.18, boilerY - 0.38, -4.6), v3(s * 1.12, boilerY - 0.38, 4.8)], 0.036, 6, true, true);
    // Massive outside steam cylinders + graphite heads + air-brake compressor shields
    addCylZ(b, black, 0.54, 1.56, s * 1.24, 1.06, 5.15, 18);
    addCylZ(b, graphite, 0.52, 0.12, s * 1.24, 1.06, 5.95, 18, 0.42);
    addCylZ(b, black, 0.28, 1.42, s * 1.12, 1.72, 5.18, 14); // Valve chest cylinder
    addCylZ(b, black, 0.26, 2.85, s * 1.16, 1.88, 1.15, 12); // Air reservoir under running board
  }

  // Slotted cast-steel cowcatcher pilot (14 slanted tapered bars!) + recessed AAR drop coupler
  b.addBox(black, 2.96, 0.16, 0.30, 0, 0.32, 8.22);
  for (let pi = -6; pi <= 6; pi++) {
    const t = pi / 6;
    const xTop = t * 1.38;
    const xBot = t * 1.46;
    const zBot = 8.42 - Math.abs(t) * 0.78;
    b.addTube(black, [v3(xTop, 0.96, 7.62), v3(xBot, 0.30, zBot)], 0.036, 6, true, true);
  }
  addCoupler(b, 8.32, 1, 'aar', pal, TRAIN_COUPLER_Y);
  addHandrailRun(b, pal.stainless, v3(-1.42, 1.16, 7.56), v3(1.42, 1.16, 7.56), 0.72, 0.95, false);

  // Enclosed all-weather arched-roof engineer cab (z = -8.25 .. -5.20)
  const cabProf = superCarRing(1.56, 1.42, 4.74, { segs: 24, shoulderFrac: 0.76, flatBot: 0.96, crown: 1.15 });
  addExtrudedZ(b, black, cabProf, -8.25, -5.20, { smoothSides: true });
  b.addBox(trim, 3.16, 0.09, 3.12, 0, 2.24, -6.72);
  b.addBox(black, 3.26, 0.10, 0.42, 0, 4.72, -8.38); // Rear rain overhang
  b.addBox(pal.grime, 0.92, 0.14, 0.78, 0, 4.78, -6.75); // Roof hatch ventilator
  for (const s of [-1, 1]) {
    for (let wi = 0; wi < 3; wi++) {
      addBeveledTrainWindow(b, { x: s * 1.56, y: 3.55, z: -5.88 - wi * 0.72 }, { x: 0, y: 0, z: s }, { x: 0, y: 1, z: 0 }, { x: s, y: 0, z: 0 }, 0.56, 0.78, {
        cornerR: 0.04,
        bezelMat: pal.stainless,
        glassMat: pal.glass,
        shattered: wrecked && rng() < 0.35,
      });
    }
    // Front rain-visor cab peek windows flanking the firebox
    addBeveledTrainWindow(b, { x: s * 1.30, y: 3.62, z: -5.20 }, { x: -s, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, 0.34, 0.72, {
      cornerR: 0.03,
      bezelMat: pal.stainless,
      glassMat: pal.glass,
    });
    // Vertical brass cab grab irons & entry ladder
    addLadder(b, pal.stainless, v3(s * 1.54, 0.42, -8.08), v3(0, 0, -1), v3(s, 0, 0), 0.36, 1.85);
  }
  addCoupler(b, -8.32, -1, 'aar', pal, TRAIN_COUPLER_Y);

  // 4-8-4 Running Gear: front 2-axle truck, 4 massive 2.03m white-rimmed drivers, rear 2-axle truck!
  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR: 0.48, wheelbase: 1.92, pal, style: 'freight' });
  bogieFront.group.position.set(0, 0, 5.95);
  group.add(bogieFront.group);

  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR: 0.56, wheelbase: 2.18, pal, style: 'passenger' });
  bogieRear.group.position.set(0, 0, -6.45);
  group.add(bogieRear.group);

  const driverZs = [3.15, 0.92, -1.31, -3.54];
  const driverAxles: THREE.Group[] = [];
  for (let di = 0; di < driverZs.length; di++) {
    const db = new MeshBatcher();
    addCylX(db, pal.bogie, 0.14, 1.98, 0, 0, 0, 12);
    for (const s of [-1, 1]) {
      const wx = s * (TRAIN_HALF_GAUGE + 0.068);
      addCylX(db, pal.wheelTread, driverR, 0.14, wx, 0, 0, 24);
      addCylX(db, pal.wheelTread, driverR + 0.042, 0.036, s * (TRAIN_HALF_GAUGE - 0.014), 0, 0, 24); // Flange
      addCylX(db, black, driverR - 0.11, 0.16, wx + s * 0.01, 0, 0, 20); // Boxpok disc center
      addCylX(db, trim, driverR - 0.02, 0.032, wx + s * 0.075, 0, 0, 24); // Iconic UP white-wall rim!
      addCylX(db, black, driverR - 0.10, 0.038, wx + s * 0.082, 0, 0, 20);
      addCylX(db, pal.stainless, 0.18, 0.12, wx + s * 0.08, 0, 0, 12); // Axle hub boss
      // Counterweight crescent & crankpin boss
      db.addBox(black, 0.10, 0.42, 0.92, wx + s * 0.07, 0.56, 0);
      addCylX(db, pal.stainless, 0.095, 0.22, wx + s * 0.14, -0.36, 0, 10);
      // 8 radial Boxpok spoke ribs
      for (let sp = 0; sp < 8; sp++) {
        const a = (sp / 8) * Math.PI * 2;
        db.pushTransform([wx + s * 0.06, Math.sin(a) * 0.48, Math.cos(a) * 0.48], [a, 0, 0]);
        db.addBox(graphite, 0.06, 0.11, 0.68);
        db.popMatrix();
      }
    }
    const ax = db.build(`Driver_Axle_${di}`, mats);
    ax.position.set(0, driverR, driverZs[di]);
    group.add(ax);
    driverAxles.push(ax);
  }

  // Polished steel coupling side rods, main connecting rod, crosshead & Walschaerts valve gear!
  for (const s of [-1, 1]) {
    const rx = s * (TRAIN_HALF_GAUGE + 0.24);
    const pinY = driverR - 0.36;
    // Continuous fluted coupling side rod spanning all 4 driver crankpins
    b.addBox(pal.stainless, 0.055, 0.14, 7.02, rx, pinY, -0.20);
    // Main connecting rod from cylinder crosshead (z=4.22, y=1.06) to #2 driver crankpin (z=0.92, y=pinY)
    b.addTube(pal.stainless, [v3(s * 1.18, 1.06, 4.22), v3(rx + s * 0.06, pinY, 0.92)], 0.055, 8, true, true);
    // Piston rod + twin crosshead slidebars + crosshead guide block
    b.addTube(pal.stainless, [v3(s * 1.24, 1.06, 5.15), v3(s * 1.24, 1.06, 4.18)], 0.048, 8, true, true);
    b.addBox(pal.bogie, 0.22, 0.28, 0.46, s * 1.22, 1.06, 4.22);
    for (const dy of [-0.18, 0.18]) {
      b.addBox(pal.stainless, 0.08, 0.05, 1.38, s * 1.22, 1.06 + dy, 4.02);
    }
    // Walschaerts eccentric crank, eccentric rod & expansion link
    b.addTube(pal.stainless, [v3(rx + s * 0.10, pinY, 0.92), v3(rx + s * 0.12, driverR - 0.06, 2.75), v3(s * 1.14, 1.72, 4.42)], 0.028, 6, true, true);
  }

  addWeatheringPatches(b, 1.57, 1.6, 3.8, -7.8, -5.4, pal, damage.seed + 911, 5);
  addOvergrowthOnCar(b, 1.48, 2.25, 4.45, -7.8, 6.2, pal, damage.seed + 912);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'steam-loco',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.28,
      height: 4.92,
      wheelRadius: driverR,
      gauge: TRAIN_GAUGE,
      couplers: { front: [0, TRAIN_COUPLER_Y, totalLen * 0.5], rear: [0, TRAIN_COUPLER_Y, -totalLen * 0.5] },
    },
    [bogieFront.group, bogieRear.group],
    [...bogieFront.axles, ...driverAxles, ...bogieRear.axles],
    [],
    []
  );
}

// ---------------------------------------------------------------------------
// 2. 14-Wheel Steam Centipede Tender (Union Pacific 844 Oil/Coal Tender)
// ---------------------------------------------------------------------------
export function buildSteamTender(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const { variant, condition, damage, pal, lightsOn, group, bodyRoot, b } = initLoco('Train_SteamTender', opts);
  const totalLen = 14.8;
  const wheelR = 0.53;
  const black: MaterialKey = condition === 'wrecked' ? 'train_grime_dark' : 'train_steam_black';
  const trim: MaterialKey = condition === 'intact' ? 'train_white_trim' : 'train_stainless_dull';

  // Iconic chamfered UP 844 centipede tank profile (rounded top shoulders + sloped lower hopper skirts!)
  const hw = 1.54;
  const tankProf: Array<[number, number]> = ensureCcwXY([
    [-1.12, 1.18],
    [1.12, 1.18],
    [hw, 1.72],
    [hw, 3.88],
    [1.26, 4.24],
    [-1.26, 4.24],
    [-hw, 3.88],
    [-hw, 1.72],
  ]);
  addExtrudedZ(b, black, tankProf, -6.75, 6.65, { smoothSides: false });
  b.addBox(pal.underframe, 2.86, 0.34, 14.0, 0, 1.04, -0.05);

  // Raised vertical riveted seam battens & crisp white waist striping along both flanks
  for (const s of [-1, 1]) {
    b.addBox(trim, 0.03, 0.14, 13.38, s * (hw + 0.015), 2.18, -0.05);
    for (let z = -6.0; z <= 6.0; z += 1.5) {
      b.addBox(pal.grime, 0.025, 2.08, 0.05, s * (hw + 0.012), 2.80, z);
    }
    // Full-length top side handrail & rear vertical climbing ladders
    addHandrailRun(b, pal.stainless, v3(s * 1.18, 4.24, -6.2), v3(s * 1.18, 4.24, 5.8), 0.32, 2.0, false);
    addLadder(b, pal.stainless, v3(s * 1.48, 0.45, -6.82), v3(0, 0, -1), v3(s, 0, 0), 0.38, 3.55);
  }

  // Front coal/oil bunker hopper collar + heaped coal mound & aft twin hinged water-fill hatches
  b.addBox(black, 2.38, 0.42, 4.6, 0, 4.38, 3.95);
  b.pushTransform([0, 4.46, 3.85], [0, 0, 0]);
  addOrganicLump(b, 'train_coal', 1.02, 0.48, 2.05, damage.seed + 921, 0.22, 12, 6);
  b.popMatrix();
  for (const hz of [-2.2, -4.8]) {
    b.addBox(black, 1.42, 0.16, 1.18, 0, 4.30, hz);
    b.addBox(pal.stainless, 1.28, 0.04, 1.02, 0, 4.39, hz);
  }

  // Rear end: central top backup headlight flanked by dual curved safety-rail hoops (per UP 8444 ref!)
  addLampCan(b, 0, 4.44, -6.68, -1, 0.17, 0.30, black, lightsOn ? 'train_glass_amber' : 'train_headlight_off');
  for (const s of [-1, 1]) {
    b.addTube(pal.stainless, [v3(s * 0.34, 4.24, -6.66), v3(s * 0.36, 4.62, -6.66), v3(s * 1.08, 4.54, -6.66), v3(s * 1.18, 4.24, -6.66)], 0.022, 6, true, true);
    addLampCan(b, s * 1.18, 1.38, -6.80, -1, 0.09, 0.14, black, lightsOn ? 'train_taillight' : 'train_headlight_off');
  }
  addCoupler(b, 6.86, 1, 'aar', pal, TRAIN_COUPLER_Y);
  addCoupler(b, -6.86, -1, 'aar', pal, TRAIN_COUPLER_Y);

  // 14-wheel centipede running gear: 2-axle front truck + 5-axle (3 + 2) rigid centipede pedestal cluster!
  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 1.98, pal, style: 'freight' });
  bogieFront.group.position.set(0, 0, 4.85);
  group.add(bogieFront.group);

  const bogieMid = buildBogie(mats, { name: 'Bogie_Mid', axles: 2, wheelR, wheelbase: 1.62, pal, style: 'freight' });
  bogieMid.group.position.set(0, 0, 0.45);
  group.add(bogieMid.group);

  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 3, wheelR, wheelbase: 3.18, pal, style: 'loco' });
  bogieRear.group.position.set(0, 0, -3.55);
  group.add(bogieRear.group);

  // Continuous cast-steel centipede sideframe pedestal beam uniting the 5 rear axles
  for (const s of [-1, 1]) {
    b.addBox(pal.bogie, 0.18, 0.36, 7.15, s * 1.06, 0.56, -1.95);
  }

  addWeatheringPatches(b, hw + 0.015, 1.65, 3.8, -6.2, 6.0, pal, damage.seed + 922, 7);
  addOvergrowthOnCar(b, hw - 0.12, 4.18, 4.45, -6.0, 5.2, pal, damage.seed + 923);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'steam-tender',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.16,
      height: 4.66,
      wheelRadius: wheelR,
      gauge: TRAIN_GAUGE,
      couplers: { front: [0, TRAIN_COUPLER_Y, totalLen * 0.5], rear: [0, TRAIN_COUPLER_Y, -totalLen * 0.5] },
    },
    [bogieFront.group, bogieMid.group, bogieRear.group],
    [...bogieFront.axles, ...bogieMid.axles, ...bogieRear.axles],
    [],
    []
  );
}

// ---------------------------------------------------------------------------
// 3. High-Speed Bullet Train Lead Car (Shinkansen N700S — 25.0 m)
// ---------------------------------------------------------------------------
export function buildBulletTrain(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const { variant, condition, damage, pal, lightsOn, rng, group, bodyRoot, wrecked, b } = initLoco('Train_BulletTrain', opts);
  const totalLen = 25.0;
  const wheelR = 0.43;
  const white: MaterialKey = condition === 'wrecked' ? 'train_tank_white' : 'train_shinkansen_white';
  const blue: MaterialKey = 'train_shinkansen_blue';
  const skirt: MaterialKey = condition === 'wrecked' ? 'train_bogie_rust' : 'train_stainless_dull';

  // Main smooth aero fuselage (z = -12.1 .. +2.2) + sculpted 10.2 m "Dual Supreme Wing" duckbill nose loft!
  const bodyRing = superCarRing(1.66, 0.72, 3.60, { segs: 32, shoulderFrac: 0.62, flatBot: 0.88, crown: 0.92 });
  const noseSecs: Array<{ z: number; pts: Array<[number, number]> }> = [
    { z: -12.1, pts: bodyRing },
    { z: 2.2, pts: bodyRing },
  ];
  const nSteps = 18;
  for (let i = 1; i <= nSteps; i++) {
    const t = i / nSteps;
    const z = lerp(2.2, 12.35, Math.sin(t * Math.PI * 0.5));
    // Sculpted N700S duckbill droop: sleek central canopy dip then low aerodynamic vortex snout!
    const w = lerp(1.66, 0.14, Math.pow(t, 1.48));
    const yBot = lerp(0.72, 0.34, Math.pow(t, 1.05)) + (t > 0.88 ? (t - 0.88) * 1.15 : 0);
    const yTop = lerp(3.60, 0.78, Math.pow(t, 0.76)) + Math.sin(t * Math.PI) * 0.16 * (1 - t);
    // Signature Dual-Supreme-Wing lateral cheek flares!
    const cheek = Math.sin(Math.pow(t, 0.85) * Math.PI) * 0.18 * (1 - t * 0.45);
    noseSecs.push({
      z,
      pts: superCarRing(w, yBot, Math.max(yBot + 0.08, yTop), {
        segs: 32,
        shoulderFrac: lerp(0.62, 0.38, t),
        flatBot: lerp(0.88, 0.56, t),
        crown: lerp(0.92, 0.58, t),
        cheekBulge: cheek,
      }),
    });
  }
  addOutwardLoftZ(b, white, noseSecs, { capStart: true, capEnd: true, capMat: white });

  // Swept dual cobalt-blue Shinkansen N700S nose-dart stripes evaluated directly on the nose loft surface!
  for (const s of [-1, 1]) {
    b.addBox(blue, 0.03, 0.24, 14.3, s * 1.655, 1.88, -4.95);
    b.addBox(blue, 0.03, 0.075, 14.3, s * 1.655, 1.64, -4.95);
    const pUp: THREE.Vector3[] = [];
    const pLo: THREE.Vector3[] = [];
    for (let k = 0; k <= 14; k++) {
      const t = (k / 14) * 0.88;
      const z = lerp(2.2, 12.35, Math.sin(t * Math.PI * 0.5));
      const w = lerp(1.66, 0.14, Math.pow(t, 1.48));
      const cheek = Math.sin(Math.pow(t, 0.85) * Math.PI) * 0.18 * (1 - t * 0.45);
      const yBot = lerp(0.72, 0.34, Math.pow(t, 1.05));
      const yTop = lerp(3.60, 0.78, Math.pow(t, 0.76)) + Math.sin(t * Math.PI) * 0.16 * (1 - t);
      const xSurf = w + cheek * 0.35 + 0.028;
      const yMid = lerp(1.88, lerp(yBot, yTop, 0.58), Math.pow(t, 0.92));
      pUp.push(v3(s * xSurf, yMid, z));
      pLo.push(v3(s * (xSurf + 0.004), yMid - lerp(0.24, 0.10, t), z));
    }
    b.addTube(blue, pUp, 0.068, 6, true, true);
    b.addTube(blue, pLo, 0.028, 6, true, true);

    // Flush full-length lower grey aerodynamic bogie skirts!
    b.addBox(skirt, 0.08, 0.48, 17.5, s * 1.56, 0.52, -3.35);
    // 11 sleek flush rounded-rect passenger windows + rear plug entry door
    for (let wi = 0; wi < 11; wi++) {
      const wz = -10.2 + wi * 1.06;
      addBeveledTrainWindow(b, { x: s * 1.655, y: 2.38, z: wz }, { x: 0, y: 0, z: s }, { x: 0, y: 1, z: 0 }, { x: s, y: 0, z: 0 }, 0.72, 0.52, {
        cornerR: 0.12,
        bezelMat: 'train_rubber',
        glassMat: pal.glass,
        shattered: wrecked && rng() < 0.25,
      });
    }
    // Plug boarding door & swept almond dual-LED headlight pod flush along lateral cheek!
    b.addBox('train_rubber', 0.03, 1.92, 0.88, s * 1.655, 2.02, -11.35);
    b.addBox(white, 0.038, 1.84, 0.80, s * 1.658, 2.02, -11.35);
    // Exact nose cheek surface above blue stripe at z = 8.35 (swept almond dual-LED headlight pod!)
    b.pushTransform([s * 0.88, 1.98, 8.35], [0.24, s * 0.32, s * -0.52]);
    b.addBox('train_rubber', 0.38, 0.14, 0.96, 0, 0, 0);
    b.addBox(lightsOn ? 'train_headlight' : 'train_headlight_off', 0.24, 0.17, 0.66, 0, 0.02, 0.08);
    b.popMatrix();
  }

  // Sleek raised teardrop N700S cockpit canopy blended into the sculpted nose crest (raked BACKWARD!)
  const canopySecs: Array<{ z: number; pts: Array<[number, number]> }> = [
    { z: 2.25, pts: superCarRing(0.92, 2.95, 3.62, { segs: 16, shoulderFrac: 0.55, flatBot: 0.95 }) },
    { z: 3.65, pts: superCarRing(0.96, 2.75, 3.56, { segs: 16, shoulderFrac: 0.55, flatBot: 0.95 }) },
    { z: 5.15, pts: superCarRing(0.84, 2.52, 3.28, { segs: 16, shoulderFrac: 0.50, flatBot: 0.92 }) },
    { z: 6.35, pts: superCarRing(0.56, 2.28, 2.66, { segs: 16, shoulderFrac: 0.45, flatBot: 0.88 }) },
  ];
  addOutwardLoftZ(b, white, canopySecs, { capStart: true, capEnd: true, capMat: white });
  // Wraparound raked dark-tinted windshield mask (pitch -0.88 tilts backward flush with nose crest!)
  b.pushTransform([0, 3.04, 5.72], [-0.96, 0, 0]);
  b.addBox('train_rubber', 1.48, 0.96, 0.07, 0, 0, 0);
  for (const sx of [-0.34, 0.34]) {
    b.addBox('air_cockpit_glass', 0.58, 0.78, 0.085, sx, 0, 0.01);
  }
  b.addTube('train_rubber', [v3(0, -0.44, 0.07), v3(0.32, 0.14, 0.07)], 0.015, 5, true, true);
  b.popMatrix();
  for (const s of [-1, 1]) {
    b.pushTransform([s * 0.90, 3.08, 4.48], [-0.22, s * 1.42, 0]);
    b.addBox('train_rubber', 1.42, 0.52, 0.06, 0, 0, 0);
    b.addBox('air_cockpit_glass', 1.24, 0.38, 0.075, 0, 0, 0.01);
    b.popMatrix();
  }
  // Low nose-cone coupler cover seam + rear rubber diaphragm & Scharfenberg coupler
  b.addBox('train_rubber', 0.76, 0.03, 0.56, 0, 0.88, 11.78);
  b.addBox('train_rubber', 2.48, 2.52, 0.28, 0, 2.18, -12.24);
  addCoupler(b, -12.32, -1, 'scharfenberg', pal, TRAIN_COUPLER_Y);

  // Aerodynamic roof-shrouded single-arm pantograph
  const panto = buildSingleArmPantograph(mats, 'Pantograph_0', pal, condition === 'intact' ? 0.78 : 0.22, 1, {
    aeroShroud: true,
    insulatorMat: 'train_ceramic',
  });
  panto.position.set(0, 3.58, -7.2);
  bodyRoot.add(panto);

  // Bo-Bo bolsterless high-speed bogies (tucked neatly inside full-length grey aero skirts!)
  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 2.50, pal, powered: true, style: 'passenger' });
  bogieFront.group.position.set(0, 0, 3.2);
  group.add(bogieFront.group);
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 2.50, pal, powered: true, style: 'passenger' });
  bogieRear.group.position.set(0, 0, -9.2);
  group.add(bogieRear.group);

  addWeatheringPatches(b, 1.66, 1.1, 2.9, -11.2, 2.0, pal, damage.seed + 931, 6);
  addOvergrowthOnCar(b, 1.52, 3.38, 3.68, -11.0, 2.4, pal, damage.seed + 932);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'bullet-train',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.36,
      height: 3.68,
      wheelRadius: wheelR,
      gauge: TRAIN_GAUGE,
      couplers: { front: [0, TRAIN_COUPLER_Y, totalLen * 0.5], rear: [0, TRAIN_COUPLER_Y, -totalLen * 0.5] },
    },
    [bogieFront.group, bogieRear.group],
    [...bogieFront.axles, ...bogieRear.axles],
    [],
    [panto]
  );
}

// ---------------------------------------------------------------------------
// 4. Modern European Electric Locomotive (Siemens Vectron — 19.0 m)
// ---------------------------------------------------------------------------
export function buildElectricLocomotive(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const { variant, condition, damage, pal, lightsOn, rng, group, bodyRoot, wrecked, b } = initLoco('Train_ElectricLoco', opts);
  const totalLen = 19.0;
  const wheelR = 0.625;
  const white: MaterialKey = condition === 'wrecked' ? 'train_tank_white' : 'train_vectron_white';
  const blue: MaterialKey = 'train_vectron_blue';
  const dark: MaterialKey = pal.underframe;

  // Main chiseled chamfered European carbody (z = -7.6 .. +7.6) + twin flat-faceted sloped cabs!
  const hw = 1.50;
  const mainProf = ensureCcwXY([
    [-1.44, 1.18],
    [1.44, 1.18],
    [hw, 1.48],
    [hw, 3.68],
    [1.22, 4.18],
    [-1.22, 4.18],
    [-hw, 3.68],
    [-hw, 1.48],
  ]);
  const cabTipProf = ensureCcwXY([
    [-1.26, 1.18],
    [1.26, 1.18],
    [1.36, 1.58],
    [1.34, 2.52],
    [1.12, 2.66],
    [-1.12, 2.66],
    [-1.34, 2.52],
    [-1.36, 1.58],
  ]);
  const browProf = ensureCcwXY([
    [-1.32, 1.18],
    [1.32, 1.18],
    [1.42, 1.52],
    [1.38, 3.62],
    [1.14, 4.12],
    [-1.14, 4.12],
    [-1.38, 3.62],
    [-1.42, 1.52],
  ]);
  addOutwardLoftZ(
    b,
    white,
    [
      { z: -8.92, pts: cabTipProf },
      { z: -8.12, pts: browProf },
      { z: -7.55, pts: mainProf },
      { z: 7.55, pts: mainProf },
      { z: 8.12, pts: browProf },
      { z: 8.92, pts: cabTipProf },
    ],
    { smoothAround: false, smoothAlong: false, capStart: true, capEnd: true, capMat: blue }
  );

  // Dark underframe skirt, Siemens-blue lower valance & bold side stripe + recessed louvers & cab doors
  b.addBox(dark, 2.94, 0.42, 17.6, 0, 1.02, 0);
  b.addBox(dark, 2.62, 0.56, 6.4, 0, 0.72, 0); // Underslung main HV transformer housing
  for (const s of [-1, 1]) {
    b.addBox(blue, 0.032, 0.54, 15.2, s * (hw + 0.014), 1.72, 0);
    b.addBox(blue, 0.032, 0.16, 15.2, s * (hw + 0.014), 3.48, 0);
    // Recessed horizontal machine-room cooling louver bays
    for (const lz of [-3.6, 0.0, 3.6]) {
      b.addBox(pal.grime, 0.025, 0.62, 2.45, s * (hw + 0.01), 3.12, lz);
      for (let sl = 0; sl < 5; sl++) {
        b.addBox(pal.stainless, 0.032, 0.04, 2.38, s * (hw + 0.016), 2.88 + sl * 0.12, lz);
      }
    }
    // Twin cab side windows, entry doors, vertical grab rails & folding aerodynamic side mirrors
    for (const ez of [-1, 1] as const) {
      addBeveledTrainWindow(b, { x: s * hw, y: 3.18, z: ez * 7.25 }, { x: 0, y: 0, z: s }, { x: 0, y: 1, z: 0 }, { x: s, y: 0, z: 0 }, 1.08, 0.88, {
        cornerR: 0.06,
        bezelMat: 'train_rubber',
        glassMat: pal.glass,
        shattered: wrecked && rng() < 0.3,
      });
      b.addBox('train_rubber', 0.03, 1.98, 0.72, s * (hw + 0.012), 2.28, ez * 5.95);
      b.addBox(white, 0.038, 1.90, 0.64, s * (hw + 0.016), 2.28, ez * 5.95);
      b.addBox(dark, 0.18, 0.28, 0.08, s * (hw + 0.10), 3.22, ez * 7.75); // Side mirror
    }
  }

  // Twin chiseled Vectron cab faces (exact slope atan2(0.80, 1.46) ≈ 0.50 rad from z=8.92,y=2.66 -> z=8.12,y=4.12!)
  for (const ez of [-1, 1] as const) {
    const isFront = ez === 1;
    // With YXZ Euler, rotating Y=PI flips local +Z to -Z, so pitch -0.50 rakes backward on BOTH ends!
    b.pushTransform([0, 3.24, ez * 8.63], [-0.50, isFront ? 0 : Math.PI, 0]);
    b.addBox('train_rubber', 2.24, 1.12, 0.09, 0, 0, 0);
    for (const sx of [-0.52, 0.52]) {
      b.addBox('air_cockpit_glass', 0.92, 0.90, 0.11, sx, 0, 0.01);
      // Long articulated pantograph wiper
      b.addTube(pal.stainless, [v3(sx - 0.16, -0.48, 0.085), v3(sx - 0.02, 0.18, 0.085)], 0.016, 5, true, true);
      b.addTube('train_rubber', [v3(sx - 0.02, -0.20, 0.095), v3(sx - 0.02, 0.34, 0.095)], 0.020, 5, true, true);
    }
    b.popMatrix();
    // Recessed 3rd top headlight above center brow (surface z at y=3.92 is 8.23)
    addLampCan(b, 0, 3.94, ez * 8.28, ez, 0.11, 0.18, 'train_rubber', isFront && lightsOn ? 'train_headlight' : 'train_headlight_off');
    // 4-slat horizontal black front HVAC intake grille
    b.addBox(dark, 1.18, 0.52, 0.07, 0, 1.88, ez * 8.94);
    for (let si = 0; si < 4; si++) {
      b.addBox(pal.stainless, 1.10, 0.036, 0.09, 0, 1.70 + si * 0.12, ez * 8.95);
    }
    // Angled dark-bezel dual-projector LED headlight & red marker clusters
    for (const s of [-1, 1]) {
      b.pushTransform([s * 0.92, 1.86, ez * 8.94], [0, ez * s * 0.16, 0]);
      b.addBox('train_rubber', 0.44, 0.28, 0.08, 0, 0, 0);
      b.addBox(isFront && lightsOn ? 'train_headlight' : 'train_taillight', 0.16, 0.14, 0.10, -0.09, 0, 0.01);
      b.addBox(!isFront && lightsOn ? 'train_taillight' : 'train_headlight_off', 0.14, 0.12, 0.10, 0.10, 0, 0.01);
      b.popMatrix();
      // Twin-blade yellow/black lower snowplow
      b.addBox(pal.safety, 0.72, 0.34, 0.26, s * 0.78, 0.38, ez * 8.76);
      b.addBox(dark, 0.74, 0.12, 0.28, s * 0.78, 0.22, ez * 8.78);
    }
    // Stainless front grab rail below windshield
    b.addTube(pal.stainless, [v3(-1.05, 2.52, ez * 8.96), v3(1.05, 2.52, ez * 8.96)], 0.018, 6, true, true);
    addEuropeanBuffers(b, ez * 8.92, ez, pal);
  }

  // Multi-system Vectron rooftop HV gallery: 4 pantographs + red porcelain HV insulators & overhead busbars!
  const pantographs: THREE.Group[] = [];
  const pSpecs: Array<[number, number, 1 | -1]> = [
    [5.8, condition === 'intact' ? 0.86 : 0.22, -1],
    [3.0, 0.08, 1],
    [-3.0, 0.08, -1],
    [-5.8, condition === 'intact' ? 0.86 : 0.18, 1],
  ];
  pSpecs.forEach(([pz, lift, face], i) => {
    const p = buildSingleArmPantograph(mats, `Pantograph_${i}`, pal, lift, face, { insulatorMat: 'train_safety_red' });
    p.position.set(0, 4.18, pz);
    bodyRoot.add(p);
    pantographs.push(p);
  });
  // Central HV circuit breaker, longitudinal copper busbar conduit & red insulators
  b.addBox(pal.grime, 1.48, 0.22, 3.2, 0, 4.26, 0);
  b.addTube('train_copper', [v3(0.55, 4.38, -6.2), v3(0.55, 4.38, 6.2)], 0.022, 6, true, true);
  b.addTube('train_copper', [v3(-0.55, 4.38, -6.2), v3(-0.55, 4.38, 6.2)], 0.022, 6, true, true);
  for (let iz = -5; iz <= 5; iz += 2) {
    b.addCylinder('train_safety_red', 0.06, 0.075, 0.20, 8, 0.55, 4.28, iz);
  }

  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 2.90, pal, powered: true, style: 'loco' });
  bogieFront.group.position.set(0, 0, 5.15);
  group.add(bogieFront.group);
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 2.90, pal, powered: true, style: 'loco' });
  bogieRear.group.position.set(0, 0, -5.15);
  group.add(bogieRear.group);

  addWeatheringPatches(b, hw + 0.015, 1.4, 3.4, -7.2, 7.2, pal, damage.seed + 941, 7);
  addOvergrowthOnCar(b, hw - 0.12, 4.10, 4.38, -7.0, 7.0, pal, damage.seed + 942);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'electric-loco',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.04,
      height: 4.32,
      wheelRadius: wheelR,
      gauge: TRAIN_GAUGE,
      couplers: { front: [0, 1.05, totalLen * 0.5], rear: [0, 1.05, -totalLen * 0.5] },
    },
    [bogieFront.group, bogieRear.group],
    [...bogieFront.axles, ...bogieRear.axles],
    [],
    pantographs
  );
}

// ---------------------------------------------------------------------------
// 5. Classic Streamliner Diesel (EMD F7A "Santa Fe Warbonnet" — 15.6 m)
// ---------------------------------------------------------------------------
export function buildEmdF7(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const { variant, condition, damage, pal, lightsOn, rng, group, bodyRoot, wrecked, b } = initLoco('Train_EmdF7', opts);
  const totalLen = 15.6;
  const wheelR = 0.508;
  const red: MaterialKey = 'train_f7_red';
  const gold: MaterialKey = 'train_f7_gold';
  const steel: MaterialKey = condition === 'wrecked' ? 'train_stainless_dull' : 'train_stainless';

  // Fluted stainless rear carbody (z = -7.35 .. +2.2) + scarlet Warbonnet cab (z = +2.2 .. +4.6)
  const carProf = superCarRing(1.52, 1.18, 4.46, { segs: 28, shoulderFrac: 0.72, flatBot: 0.96, crown: 1.05 });
  addExtrudedZ(b, steel, carProf, -7.35, 2.25, { smoothSides: true, capEnd: false });
  addExtrudedZ(b, red, carProf, 2.25, 4.65, { smoothSides: true, capStart: false, capEnd: false });

  // Sculpted iconic rounded EMD F7A "bulldog" nose loft (z = +4.65 .. +7.48)!
  const noseSecs: Array<{ z: number; pts: Array<[number, number]> }> = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const z = lerp(4.65, 7.48, t);
    let w: number;
    let yTop: number;
    if (t < 0.28) {
      // Raked windshield brow step down onto rounded bulldog hood!
      const k = t / 0.28;
      w = lerp(1.52, 1.44, k);
      yTop = lerp(4.46, 3.36, Math.pow(k, 1.1));
    } else {
      // Rounded sloping convex bulldog nose prow!
      const k = (t - 0.28) / 0.72;
      w = lerp(1.44, 0.24, Math.pow(k, 1.85));
      yTop = lerp(3.36, 1.92, Math.pow(k, 1.35));
    }
    noseSecs.push({
      z,
      pts: superCarRing(w, 1.18, Math.max(1.28, yTop), {
        segs: 28,
        shoulderFrac: lerp(0.72, 0.42, t),
        flatBot: lerp(0.96, 0.65, t),
        crown: lerp(1.05, 0.72, t),
      }),
    });
  }
  addOutwardLoftZ(b, red, noseSecs, { capStart: false, capEnd: true, capMat: red });

  // Iconic Santa Fe Warbonnet #327 livery trim (gold border stripe, gold nose crest & cigar-band oval!)
  for (const s of [-1, 1]) {
    // Swept gold & red lower skirt stripe running along stainless body (per #327 photo!)
    b.addBox(red, 0.028, 0.42, 9.6, s * 1.52, 1.48, -2.55);
    b.addBox(gold, 0.032, 0.14, 9.6, s * 1.524, 1.74, -2.55);
    b.addBox('train_underframe', 0.034, 0.04, 9.6, s * 1.526, 1.83, -2.55);
    // Bold gold vertical warbonnet separator swoosh at z = 2.25
    b.addBox(gold, 0.038, 2.45, 0.18, s * 1.52, 2.95, 2.25);
    // Upper continuous stainless Farr horizontal radiator grille slats + 2 round chrome portholes!
    b.addBox(pal.grime, 0.028, 0.62, 9.2, s * 1.515, 3.68, -2.55);
    for (let sl = 0; sl < 5; sl++) {
      b.addBox(steel, 0.036, 0.04, 9.1, s * 1.524, 3.44 + sl * 0.12, -2.55);
    }
    for (const pz of [-5.25, -1.85, 0.95]) {
      addCylX(b, steel, 0.34, 0.06, s * 1.52, 2.78, pz, 18);
      addCylX(b, pal.glass, 0.25, 0.08, s * 1.525, 2.78, pz, 16);
    }
    // Cab twin sliding windows + vertical recessed entry doors + chrome grab irons + stirrup steps
    for (const wz of [3.55, 4.18]) {
      addBeveledTrainWindow(b, { x: s * 1.52, y: 3.46, z: wz }, { x: 0, y: 0, z: s }, { x: 0, y: 1, z: 0 }, { x: s, y: 0, z: 0 }, 0.48, 0.64, {
        cornerR: 0.04,
        bezelMat: steel,
        glassMat: pal.glass,
      });
    }
    for (const dz of [-3.45, 2.82]) {
      b.addBox(pal.grime, 0.03, 1.96, 0.56, s * 1.518, 2.28, dz);
      b.addBox(dz > 0 ? red : steel, 0.038, 1.88, 0.48, s * 1.522, 2.28, dz);
      addLadder(b, steel, v3(s * 1.54, 0.44, dz - 0.34), v3(0, 0, 1), v3(s, 0, 0), 0.12, 2.2);
      addStirrupStep(b, steel, s * 1.48, 1.18, dz);
    }
  }

  // Sleek conformal gold center dorsal nose stripe + iconic cigar-band herald oval + twin stacked headlights!
  const spinePts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const k = i / 10;
    const z = lerp(5.44, 7.46, k);
    const y = lerp(3.36, 1.92, Math.pow(k, 1.35)) + 0.03;
    spinePts.push(v3(0, y, z));
  }
  b.addTube(gold, spinePts, 0.095, 8, true, true);
  // Conformal curved gold cigar-band wrapping smoothly around the convex bulldog nose at y = 2.08!
  const bandPts: THREE.Vector3[] = [];
  for (let i = -8; i <= 8; i++) {
    const u = i / 8;
    const ang = u * 1.18;
    const z = 5.95 + Math.cos(ang) * 1.50;
    const x = Math.sin(ang) * 1.24;
    bandPts.push(v3(x, 2.08, z));
  }
  b.addTube(gold, bandPts, 0.09, 6, true, true);
  // Center Santa Fe herald medallion on the rounded prow
  addCylZ(b, gold, 0.44, 0.09, 0, 2.08, 7.42, 20);
  addCylZ(b, 'train_underframe', 0.33, 0.11, 0, 2.08, 7.43, 18);
  addCylZ(b, gold, 0.26, 0.12, 0, 2.08, 7.44, 18);
  // Twin stacked round headlight cans tucked snugly onto the bulldog nose (upper Mars + lower main!)
  addLampCan(b, 0, 3.00, 6.42, 1, 0.20, 0.36, gold, lightsOn ? 'train_headlight' : 'train_headlight_off', steel);
  addLampCan(b, 0, 2.12, 7.44, 1, 0.18, 0.28, red, lightsOn ? 'train_headlight' : 'train_headlight_off', steel);
  // Twin angled illuminated 327 numberboards flanking the upper bulldog nose
  for (const s of [-1, 1]) {
    addNumberboard(b, s * 0.88, 2.82, 6.26, s * 0.56, -0.22, 0.58, 0.22, lightsOn);
  }

  // Twin raked split automotive-style flat windshields with chrome gaskets & twin wipers
  for (const s of [-1, 1]) {
    b.pushTransform([s * 0.54, 3.82, 5.18], [-0.48, s * 0.24, 0]);
    addBeveledTrainWindow(b, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, 0.88, 0.58, {
      cornerR: 0.08,
      bezelMat: steel,
      glassMat: pal.glass,
      shattered: wrecked && rng() < 0.35,
    });
    b.addTube(steel, [v3(0, -0.26, 0.06), v3(s * 0.22, 0.12, 0.06)], 0.015, 5, true, true);
    b.popMatrix();
  }

  // Flared silver slanted sheet-metal cowcatcher V-pilot + AAR coupler + rear diaphragm
  b.addBox(steel, 3.04, 0.14, 0.42, 0, 1.14, 7.26);
  const pilotSecs = [
    { z: 6.38, pts: ensureCcwXY([[-1.48, 1.08], [1.48, 1.08], [1.42, 0.28], [-1.42, 0.28]]) },
    { z: 7.46, pts: ensureCcwXY([[-1.12, 1.08], [1.12, 1.08], [0.96, 0.26], [-0.96, 0.26]]) },
    { z: 7.82, pts: ensureCcwXY([[-0.42, 1.08], [0.42, 1.08], [0.36, 0.26], [-0.36, 0.26]]) },
  ];
  addOutwardLoftZ(b, steel, pilotSecs, { smoothAround: false, smoothAlong: false, capStart: true, capEnd: true });
  b.addBox(pal.grime, 0.56, 0.40, 0.24, 0, TRAIN_COUPLER_Y, 7.80);
  addCoupler(b, 7.84, 1, 'aar', pal, TRAIN_COUPLER_Y);
  b.addBox('train_rubber', 2.18, 2.52, 0.26, 0, 2.48, -7.48);
  addCoupler(b, -7.58, -1, 'aar', pal, TRAIN_COUPLER_Y);

  // Roof details: twin red chime airhorns (flared forward!), 2 short exhaust stacks, 4 flush 48-inch cooling fans!
  for (const s of [-0.36, 0.36]) {
    addCylZ(b, red, 0.03, 0.42, s, 4.54, 4.35, 10, 0.09);
  }
  for (const sz of [-0.6, 1.4]) {
    b.addCylinder(pal.grime, 0.22, 0.20, 0.28, 14, 0, 4.56, sz);
  }
  for (const fz of [-6.0, -4.4, -2.6, 0.4]) {
    b.addCylinder(steel, 0.62, 0.62, 0.14, 18, 0, 4.48, fz);
    b.addCylinder(pal.grime, 0.50, 0.50, 0.16, 16, 0, 4.49, fz);
  }
  // Underslung round silver fuel tank + battery boxes + Blomberg-B 2-axle trucks
  addCylZ(b, steel, 0.48, 3.65, 0, 0.68, -0.25, 14);
  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 2.74, pal, powered: true, style: 'passenger' });
  bogieFront.group.position.set(0, 0, 4.35);
  group.add(bogieFront.group);
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 2.74, pal, powered: true, style: 'passenger' });
  bogieRear.group.position.set(0, 0, -4.65);
  group.add(bogieRear.group);

  addWeatheringPatches(b, 1.53, 1.4, 3.8, -6.8, 3.8, pal, damage.seed + 951, 7);
  addOvergrowthOnCar(b, 1.40, 4.36, 4.62, -6.8, 3.8, pal, damage.seed + 952);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'emd-f7',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.06,
      height: 4.58,
      wheelRadius: wheelR,
      gauge: TRAIN_GAUGE,
      couplers: { front: [0, TRAIN_COUPLER_Y, totalLen * 0.5], rear: [0, TRAIN_COUPLER_Y, -totalLen * 0.5] },
    },
    [bogieFront.group, bogieRear.group],
    [...bogieFront.axles, ...bogieRear.axles],
    [],
    []
  );
}

// ---------------------------------------------------------------------------
// 6. Modern Passenger Diesel-Electric (Siemens Charger ALC-42 — 21.8 m)
// ---------------------------------------------------------------------------
export function buildPassengerDiesel(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const { variant, condition, damage, pal, lightsOn, rng, group, bodyRoot, wrecked, b } = initLoco('Train_PassengerDiesel', opts);
  const totalLen = 21.8;
  const wheelR = 0.558;
  const navy: MaterialKey = 'train_charger_blue';
  const scarlet: MaterialKey = 'train_charger_red';
  const white: MaterialKey = condition === 'wrecked' ? 'train_tank_white' : 'train_vectron_white';
  const dark: MaterialKey = pal.underframe;

  // Smooth aerodynamic carbody (Phase VII silver/white rear + midnight navy aero nose & lower slash!)
  const bodyProf = superCarRing(1.52, 1.06, 4.26, { segs: 28, shoulderFrac: 0.72, flatBot: 0.90, crown: 1.02 });
  addExtrudedZ(b, white, bodyProf, -10.55, 2.2, { smoothSides: true, capEnd: false });
  addExtrudedZ(b, navy, bodyProf, 2.2, 7.15, { smoothSides: true, capStart: false, capEnd: false });

  // Aggressive raked V-profile Siemens Charger aero nose (z = +7.15 .. +10.62)!
  const noseSecs: Array<{ z: number; pts: Array<[number, number]> }> = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const z = lerp(7.15, 10.62, t);
    const w = lerp(1.52, 0.72, Math.pow(t, 1.55));
    const yBot = lerp(1.06, 0.58, Math.pow(t, 1.2));
    const yTop = t < 0.52 ? lerp(4.26, 2.68, Math.pow(t / 0.52, 1.15)) : lerp(2.68, 1.22, Math.pow((t - 0.52) / 0.48, 1.25));
    noseSecs.push({
      z,
      pts: superCarRing(w, yBot, Math.max(yBot + 0.14, yTop), {
        segs: 28,
        shoulderFrac: lerp(0.72, 0.48, t),
        flatBot: lerp(0.90, 0.74, t),
        crown: lerp(1.02, 0.76, t),
      }),
    });
  }
  addOutwardLoftZ(b, navy, noseSecs, { capStart: false, capEnd: true, capMat: navy });

  // Amtrak Phase VII crimson/navy/white livery slash & recessed side radiator intake bays!
  for (const s of [-1, 1]) {
    b.addBox(navy, 0.032, 0.88, 12.8, s * 1.515, 1.52, -4.18);
    b.addBox(scarlet, 0.036, 0.24, 17.6, s * 1.52, 4.02, -1.75);
    // Crisp clipped diagonal Phase VII scarlet-red & white slash parallelogram (exact y = 1.08 .. 4.14!)
    const sx = s * 1.528;
    const nVec = v3(s, 0, 0);
    addQuadFacing(b, scarlet, v3(sx, 1.08, 1.48), v3(sx, 1.08, 2.24), v3(sx, 4.14, 3.12), v3(sx, 4.14, 2.36), nVec);
    addQuadFacing(b, white, v3(sx + s * 0.004, 1.08, 2.24), v3(sx + s * 0.004, 1.08, 2.42), v3(sx + s * 0.004, 4.14, 3.30), v3(sx + s * 0.004, 4.14, 3.12), nVec);
    // Recessed dark louvered radiator intake bays along smooth flanks
    for (const lz of [-7.2, -3.2, 0.2]) {
      b.addBox(pal.grime, 0.028, 0.88, 2.85, s * 1.515, 3.12, lz);
      for (let sl = 0; sl < 6; sl++) {
        b.addBox(pal.stainless, 0.036, 0.04, 2.75, s * 1.524, 2.76 + sl * 0.14, lz);
      }
    }
    // Streamlined lower aero skirt framing fuel tank & cab door + aerodynamic mirror
    b.addBox(dark, 0.08, 0.56, 7.6, s * 1.44, 0.72, -1.2);
    addBeveledTrainWindow(b, { x: s * 1.52, y: 3.18, z: 6.45 }, { x: 0, y: 0, z: s }, { x: 0, y: 1, z: 0 }, { x: s, y: 0, z: 0 }, 1.05, 0.82, {
      cornerR: 0.06,
      bezelMat: 'train_rubber',
      glassMat: pal.glass,
      shattered: wrecked && rng() < 0.3,
    });
    b.addBox('train_rubber', 0.03, 1.98, 0.72, s * 1.518, 2.22, 5.15);
    b.addBox(navy, 0.038, 1.90, 0.64, s * 1.522, 2.22, 5.15);
    b.addBox(dark, 0.20, 0.28, 0.09, s * 1.62, 3.22, 7.05);
  }

  // Wide recessed dark-masked V-windshield flush on the raked Charger nose (slope atan2(1.80, 1.58) ≈ 0.84 rad!)
  b.pushTransform([0, 3.44, 8.12], [-0.84, 0, 0]);
  b.addBox('train_rubber', 2.08, 1.12, 0.08, 0, 0, 0);
  for (const sx of [-0.48, 0.48]) {
    b.addBox('air_cockpit_glass', 0.84, 0.88, 0.095, sx, 0, 0.01);
    b.addTube(pal.stainless, [v3(sx - 0.14, -0.44, 0.08), v3(sx, 0.22, 0.08)], 0.015, 5, true, true);
  }
  b.popMatrix();
  // Brow top dual-beam headlight pod & flanking LED numberboards
  b.addBox(dark, 0.66, 0.24, 0.28, 0, 4.02, 7.62);
  for (const sx of [-0.15, 0.15]) {
    addLampCan(b, sx, 4.02, 7.72, 1, 0.08, 0.12, dark, lightsOn ? 'train_headlight' : 'train_headlight_off');
  }
  for (const s of [-1, 1]) {
    addNumberboard(b, s * 0.84, 3.92, 7.52, s * 0.34, -0.26, 0.50, 0.20, lightsOn);
    // Swept dark-bezel lower LED ditch/headlight clusters proud on nose prow
    b.pushTransform([s * 0.64, 1.56, 10.08], [-0.48, s * 0.34, 0]);
    b.addBox('train_rubber', 0.52, 0.22, 0.12, 0, 0, 0);
    b.addBox(lightsOn ? 'train_headlight' : 'train_headlight_off', 0.38, 0.12, 0.15, 0, 0, 0.02);
    b.popMatrix();
    // Angled low-slung twin-blade snowplow + red/yellow HEP & MU cables
    b.addBox(dark, 0.88, 0.42, 0.32, s * 0.68, 0.36, 10.42);
    b.addTube(s === -1 ? scarlet : 'train_safety_yellow', [v3(s * 0.38, 1.02, 10.52), v3(s * 0.44, 0.68, 10.72), v3(s * 0.30, 0.62, 10.62)], 0.026, 6, true, true);
  }
  // Hooded NA AAR coupler hatch & rear diaphragm
  addCoupler(b, 10.58, 1, 'aar', pal, TRAIN_COUPLER_Y);
  b.addBox('train_rubber', 2.28, 2.62, 0.26, 0, 2.38, -10.68);
  addCoupler(b, -10.68, -1, 'aar', pal, TRAIN_COUPLER_Y);

  // Stepped tapered louvered roof fairing spine enclosing exhausts & cooling fans
  b.addBox(dark, 1.62, 0.24, 15.6, 0, 4.30, -1.65);
  b.addBox(pal.grime, 1.24, 0.08, 14.4, 0, 4.44, -1.65);
  for (let rz = -8.0; rz <= 4.5; rz += 2.2) {
    b.addCylinder(pal.grime, 0.52, 0.52, 0.12, 16, 0, 4.44, rz);
  }
  // Underslung fuel tank & Bo-Bo bolsterless high-speed bogies
  b.addBox(dark, 2.24, 0.68, 5.8, 0, 0.68, -1.2);
  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 2.85, pal, powered: true, style: 'loco' });
  bogieFront.group.position.set(0, 0, 6.25);
  group.add(bogieFront.group);
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 2.85, pal, powered: true, style: 'loco' });
  bogieRear.group.position.set(0, 0, -6.95);
  group.add(bogieRear.group);

  addWeatheringPatches(b, 1.53, 1.4, 3.6, -9.8, 6.2, pal, damage.seed + 961, 7);
  addOvergrowthOnCar(b, 1.42, 4.18, 4.48, -9.8, 6.2, pal, damage.seed + 962);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'passenger-diesel',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.08,
      height: 4.48,
      wheelRadius: wheelR,
      gauge: TRAIN_GAUGE,
      couplers: { front: [0, TRAIN_COUPLER_Y, totalLen * 0.5], rear: [0, TRAIN_COUPLER_Y, -totalLen * 0.5] },
    },
    [bogieFront.group, bogieRear.group],
    [...bogieFront.axles, ...bogieRear.axles],
    [],
    []
  );
}

// ---------------------------------------------------------------------------
// 7. Compact End-Cab Yard Switcher (EMD SW1500 — 13.6 m)
// ---------------------------------------------------------------------------
export function buildSwitcherLoco(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const { variant, condition, damage, pal, lightsOn, rng, group, bodyRoot, wrecked, b } = initLoco('Train_SwitcherLoco', opts);
  const totalLen = 13.6;
  const wheelR = 0.508;
  const cream: MaterialKey = 'train_cream';
  const green: MaterialKey = 'train_loco_olive';
  const dark: MaterialKey = pal.underframe;
  const yellow: MaterialKey = pal.safety;

  // Flat heavy steel deck walkway frame (z = -6.38 .. +6.38)
  const deckY = 1.28;
  b.addBox(dark, 3.02, 0.24, 12.76, 0, deckY - 0.12, 0);
  b.addBox(yellow, 3.06, 0.08, 12.78, 0, deckY - 0.02, 0); // Crisp safety-yellow sill stripe

  // Narrow sloped-crown EMD SW1500 long hood (w = 1.88 m, z = -3.1 .. +5.45) leaving wide open walkways!
  const hoodProf = superCarRing(0.94, deckY, 3.68, { segs: 20, shoulderFrac: 0.78, flatBot: 0.99, crown: 1.1 });
  addExtrudedZ(b, cream, hoodProf, -3.10, 5.45, { smoothSides: true });
  b.addBox(green, 1.905, 0.64, 8.48, 0, deckY + 0.34, 1.16);
  for (const s of [-1, 1]) {
    // 7 recessed louvered engine access doors along long hood flanks
    for (let di = 0; di < 7; di++) {
      const dz = -2.35 + di * 1.14;
      b.addBox(pal.grime, 0.024, 1.38, 0.78, s * 0.945, 2.58, dz);
      b.addBox(cream, 0.030, 1.30, 0.70, s * 0.949, 2.58, dz);
      for (let sl = 0; sl < 3; sl++) {
        b.addBox(dark, 0.036, 0.04, 0.52, s * 0.954, 2.98 - sl * 0.10, dz);
      }
    }
    // Wide open side steel walkway handrails & stanchions!
    addHandrailRun(b, yellow, v3(s * 1.44, deckY, -3.05), v3(s * 1.44, deckY, 6.22), 1.06, 1.45, true);
    // Corner switcher vertical step ladders & stirrups
    for (const ez of [-1, 1] as const) {
      addLadder(b, yellow, v3(s * 1.46, 0.38, ez * 6.08), v3(0, 0, -ez), v3(s, 0, 0), 0.36, 0.92);
    }
  }

  // Massive recessed vertical front radiator grille (12 horizontal slats!) + dual headlight/numberboard header pod!
  b.addBox(dark, 1.48, 1.56, 0.10, 0, 2.48, 5.46);
  for (let si = 0; si < 11; si++) {
    b.addBox(pal.stainless, 1.38, 0.038, 0.12, 0, 1.78 + si * 0.135, 5.48);
  }
  // Dual headlight & angled numberboard header pod atop the grille brow
  b.addBox(green, 1.56, 0.42, 0.46, 0, 3.56, 5.48);
  for (const sx of [-0.14, 0.14]) {
    addLampCan(b, sx, 3.56, 5.66, 1, 0.10, 0.16, dark, lightsOn ? 'train_headlight' : 'train_headlight_off');
  }
  for (const s of [-1, 1]) {
    addNumberboard(b, s * 0.56, 3.56, 5.68, s * 0.24, 0, 0.40, 0.22, lightsOn);
  }
  // Twin conical exhaust stacks (narrower at top!), central mounted brass bell & spark-arrestor hood hatches
  for (const sz of [0.35, 2.45]) {
    b.addCylinder(pal.grime, 0.15, 0.24, 0.48, 14, 0, 3.88, sz);
  }
  b.addCylinder('train_brass', 0.09, 0.16, 0.26, 12, 0, 3.80, 4.15);
  b.addTube(dark, [v3(-0.20, 3.66, 4.15), v3(-0.20, 3.96, 4.15), v3(0.20, 3.96, 4.15), v3(0.20, 3.66, 4.15)], 0.02, 6, true, true);
  b.addCylinder(dark, 0.58, 0.58, 0.12, 16, 0, 3.70, 4.82); // Front radiator fan shroud

  // Tall rear cupola end-cab (z = -5.75 .. -3.10) with wraparound visored 4-sided windows!
  const cabProf = superCarRing(1.48, deckY, 4.46, { segs: 22, shoulderFrac: 0.80, flatBot: 0.99, crown: 1.15 });
  addExtrudedZ(b, green, cabProf, -5.75, -3.10, { smoothSides: true });
  b.addBox(cream, 2.98, 1.32, 2.66, 0, 3.22, -4.42);
  // Roof chime airhorn (flared forward!) & rotating amber beacon
  addCylZ(b, green, 0.03, 0.42, 0.36, 4.54, -4.15, 10, 0.08);
  addCylZ(b, green, 0.03, 0.34, -0.36, 4.54, -4.15, 10, 0.07);
  b.addCylinder(lightsOn ? 'train_glass_amber' : 'train_headlight_off', 0.08, 0.10, 0.18, 12, 0, 4.54, -4.65);
  for (const s of [-1, 1]) {
    for (const wz of [-3.78, -4.92]) {
      addBeveledTrainWindow(b, { x: s * 1.498, y: 3.38, z: wz }, { x: 0, y: 0, z: s }, { x: 0, y: 1, z: 0 }, { x: s, y: 0, z: 0 }, 0.78, 0.76, {
        cornerR: 0.04,
        bezelMat: dark,
        glassMat: pal.glass,
        shattered: wrecked && rng() < 0.3,
      });
    }
    b.addBox(green, 0.18, 0.04, 2.18, s * 1.54, 3.84, -4.35); // Side rain visor
    // Tall front cab windows flanking the narrow hood (offset proud of cream overlay!)
    addBeveledTrainWindow(b, { x: s * 1.16, y: 3.32, z: -3.082 }, { x: -s, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, 0.44, 0.88, {
      cornerR: 0.04,
      bezelMat: dark,
      glassMat: pal.glass,
    });
  }
  // Triple rear end-cab windows + rear headlight + brake wheel
  for (const wx of [-0.88, 0.0, 0.88]) {
    addBeveledTrainWindow(b, { x: wx, y: 3.38, z: -5.768 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: -1 }, 0.62, 0.76, {
      cornerR: 0.04,
      bezelMat: dark,
      glassMat: pal.glass,
    });
  }
  addLampCan(b, 0, 4.10, -5.76, -1, 0.12, 0.18, dark, lightsOn ? 'train_headlight' : 'train_headlight_off');
  addBrakeWheel(b, -0.78, 2.02, -5.82, -1, yellow);

  // Diagonal black/yellow hazard-striped end pilots + twin angled switcher footboards + end rails!
  for (const ez of [-1, 1] as const) {
    const zp = ez * 6.38;
    b.addBox(dark, 2.94, 0.78, 0.12, 0, 0.78, zp);
    for (let hi = -3; hi <= 3; hi++) {
      if (Math.abs(hi) === 0) continue;
      b.pushTransform([hi * 0.36, 0.78, zp + ez * 0.055], [0, 0, 0.58]);
      b.addBox(yellow, 0.16, 0.72, 0.025);
      b.popMatrix();
    }
    for (const s of [-1, 1]) {
      b.addBox(dark, 0.84, 0.06, 0.34, s * 0.92, 0.30, zp + ez * 0.18); // Switcher footboard
    }
    addHandrailRun(b, yellow, v3(-1.38, deckY, zp - ez * 0.08), v3(1.38, deckY, zp - ez * 0.08), 1.02, 0.92, true);
    addCoupler(b, zp + ez * 0.06, ez, 'aar', pal, TRAIN_COUPLER_Y);
  }

  // Round underslung cylindrical steel fuel tank + twin air reservoirs + Flexicoil-B 2-axle trucks
  addCylX(b, dark, 0.52, 2.18, 0, 0.68, 0.0, 16);
  for (const s of [-1, 1]) {
    addCylZ(b, dark, 0.22, 1.92, s * 0.86, 0.86, 1.55, 12);
  }
  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 2.44, pal, powered: true, style: 'freight' });
  bogieFront.group.position.set(0, 0, 3.65);
  group.add(bogieFront.group);
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 2.44, pal, powered: true, style: 'freight' });
  bogieRear.group.position.set(0, 0, -3.65);
  group.add(bogieRear.group);

  addWeatheringPatches(b, 0.96, 1.4, 3.2, -2.6, 5.0, pal, damage.seed + 971, 6);
  addOvergrowthOnCar(b, 1.38, 3.62, 4.48, -5.2, 5.0, pal, damage.seed + 972);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'switcher-loco',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.06,
      height: 4.58,
      wheelRadius: wheelR,
      gauge: TRAIN_GAUGE,
      couplers: { front: [0, TRAIN_COUPLER_Y, totalLen * 0.5], rear: [0, TRAIN_COUPLER_Y, -totalLen * 0.5] },
    },
    [bogieFront.group, bogieRear.group],
    [...bogieFront.axles, ...bogieRear.axles],
    [],
    []
  );
}

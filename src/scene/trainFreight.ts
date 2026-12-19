import * as THREE from 'three';
import { createBreakableDeckGap } from './damage';
import { addFernCluster } from './envProps';
import { MeshBatcher, v3 } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import { createRng, lerp } from './rng';
import {
  TRAIN_COUPLER_Y,
  TRAIN_GAUGE,
  addBeveledTrainWindow,
  addBrakeWheel,
  addCoupler,
  addExtrudedZ,
  addHandrailRun,
  addLadder,
  addOrganicLump,
  addOvergrowthOnCar,
  addQuadFacing,
  addShippingContainer,
  addStirrupStep,
  addWeatheringPatches,
  addWoodenCrate,
  buildBogie,
  finalizeTrainCar,
  getTrainPalette,
  resolveTrainCondition,
  type BuiltTrainCar,
  type TrainOptions,
} from './trainCommon';
import { buildDieselLocomotive, buildPassengerCoach, buildSubwayEmu } from './trainLocomotives';
import {
  buildBulletTrain,
  buildElectricLocomotive,
  buildEmdF7,
  buildPassengerDiesel,
  buildSteamLocomotive,
  buildSteamTender,
  buildSwitcherLoco,
} from './trainNewLocos';
import { DEFAULT_DAMAGE, type TrainClass } from './types';

const CONTAINER_COLORS: MaterialKey[] = ['train_cont_blue', 'train_cont_red', 'train_cont_teal', 'train_cont_ochre'];

/**
 * 4. 50-ft High-Cube Corrugated Steel Freight Boxcar.
 *    16.8 m long, 3.20 m wide, 4.68 m tall, Bo-Bo 4-axle, wide Youngstown sliding center cargo doors
 *    opening straight through an authentic hollow oak-plank interior (natural drive-through tunnel!).
 */
export function buildBoxcar(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const variant = opts.variant ?? 'desert';
  const damage = opts.damage ?? DEFAULT_DAMAGE;
  const condition = resolveTrainCondition(variant, damage, opts.condition);
  const pal = getTrainPalette(variant, condition, opts.liveryIndex ?? 0, opts.lightsOn);
  const rng = createRng(damage.seed + 404 + (opts.carIndex ?? 0) * 43);
  const wrecked = condition === 'wrecked';
  const abandoned = condition === 'abandoned';
  const openAmt = opts.doorOpen ?? (opts.racePortal ? 1.0 : wrecked ? 0.92 : abandoned ? 0.45 : 0.0);

  const bodyLen = 15.6; // z in [-7.8, +7.8]
  const totalLen = 16.8;
  const halfW = 1.60;
  const floorY = 1.18;
  const eaveY = 4.42;
  const ridgeY = 4.68;
  const doorW = 3.05;
  const wheelR = 0.46;

  const group = new THREE.Group();
  group.name = `Train_Boxcar_${variant}${opts.carIndex !== undefined ? `_${opts.carIndex}` : ''}`;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = `${group.name}_Body`;
  group.add(bodyRoot);

  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 1.78, pal, style: 'freight' });
  bogieFront.group.position.set(0, 0, 5.75);
  if (opts.detachFrontBogie) {
    bogieFront.group.position.set(2.2, -0.04, 6.4);
    bogieFront.group.rotation.set(0.06, 0.48, 0.14);
  }
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 1.78, pal, style: 'freight' });
  bogieRear.group.position.set(0, 0, -5.75);
  group.add(bogieFront.group, bogieRear.group);

  const b = new MeshBatcher();

  // Riveted fish-belly center sill & heavy side sills + oak-plank floor deck
  b.addBox(pal.underframe, 0.56, 0.38, bodyLen + 0.1, 0, floorY - 0.22, 0);
  for (const s of [-1, 1]) {
    b.addBox(pal.underframe, 0.16, 0.28, bodyLen, s * (halfW - 0.08), floorY - 0.12, 0);
    for (let rz = -7.0; rz <= 7.0; rz += 1.75) {
      b.addBox(pal.safety, 0.02, 0.065, 0.28, s * (halfW + 0.01), floorY - 0.14, rz);
    }
  }
  b.addBox(pal.wood, halfW * 1.92, 0.10, bodyLen - 0.2, 0, floorY + 0.04, 0);
  // Air-brake triple valve reservoir & brake cylinder slung under center sill
  b.pushTransform([0.62, floorY - 0.30, -1.2], [Math.PI * 0.5, 0, 0]);
  b.addCylinder(pal.grime, 0.19, 0.19, 1.35, 10);
  b.popMatrix();

  // Hollow side walls leaving the wide center 3.05 m cargo doorway completely open!
  const wallT = 0.11;
  const hWall = eaveY - (floorY + 0.08);
  const yWallMid = floorY + 0.08 + hWall * 0.5;
  for (const s of [-1, 1]) {
    for (const [za, zb] of [
      [-7.8, -doorW * 0.5],
      [doorW * 0.5, 7.8],
    ] as const) {
      const sl = zb - za;
      const zm = (za + zb) * 0.5;
      b.addBox(pal.boxBody, wallT, hWall, sl, s * (halfW - wallT * 0.5), yWallMid, zm);
      // Heavy external welded vertical side-post ribs (5 per half-wall = 10 per side!)
      for (let i = 0; i <= 5; i++) {
        const rz = lerp(za + 0.12, zb - 0.12, i / 5);
        b.addBox(pal.boxBody, 0.075, hWall + 0.04, 0.13, s * (halfW + 0.028), yWallMid, rz);
      }
    }
    // Upper & lower steel door roller tracks spanning half the carbody
    b.addBox(pal.grime, 0.10, 0.08, 7.2, s * (halfW + 0.06), eaveY - 0.06, 1.6);
    b.addBox(pal.grime, 0.10, 0.09, 7.2, s * (halfW + 0.06), floorY + 0.08, 1.6);
    // White stencil reporting mark plate
    b.addBox('city_stripe_white', 0.015, 0.34, 1.45, s * (halfW + 0.008), 3.32, -4.8);
  }

  // Separate articulated Youngstown corrugated sliding center cargo doors (Door_L, Door_R)
  const doors: BuiltTrainCar['doors'] = [];
  for (const s of [-1, 1] as const) {
    const db = new MeshBatcher();
    const dh = hWall - 0.10;
    db.addBox(pal.boxBody, 0.075, dh, doorW + 0.12, 0, dh * 0.5, 0);
    // Horizontal Youngstown stamped corrugation panels
    for (let i = 0; i < 8; i++) {
      const cy = lerp(0.32, dh - 0.32, i / 7);
      db.addBox(pal.boxBody, 0.11, 0.18, doorW - 0.24, s * 0.02, cy, 0);
    }
    // Perimeter welded door frame + rotary crank latch lever & vertical locking rod
    for (const ez of [-1, 1]) {
      db.addBox(pal.grime, 0.095, dh, 0.09, 0, dh * 0.5, ez * (doorW * 0.5));
    }
    db.addCylinder('train_rail_steel', 0.018, 0.018, dh * 0.72, 6, s * 0.065, dh * 0.48, -doorW * 0.36);
    db.addBox(pal.safety, 0.04, 0.24, 0.06, s * 0.08, 1.05, -doorW * 0.36);
    const dNode = db.build(`Door_${s > 0 ? 'L' : 'R'}`, mats);
    const travel = doorW * 0.94;
    const thisOpen = opts.doorOpen !== undefined ? openAmt : opts.racePortal ? 1.0 : openAmt * (s > 0 ? 1 : 0.82);
    dNode.position.set(s * (halfW + 0.068), floorY + 0.11, travel * thisOpen);
    if (wrecked && thisOpen > 0.6 && s === -1 && rng() < 0.35) {
      dNode.rotation.x = 0.07; // slightly sagging off roller track
    }
    bodyRoot.add(dNode);
    doors.push({ node: dNode, restX: s * (halfW + 0.068), restZ: 0, slideAxis: 'z', dir: 1, travel });
  }

  // Interior crates tucked strictly off the center tunnel aisle so doorway stays drive-through!
  addWoodenCrate(b, 1.15, 0.95, 1.25, 0.58, floorY + 0.56, -3.2);
  addWoodenCrate(b, 0.92, 0.82, 0.96, -0.62, floorY + 0.50, -3.5);
  addWoodenCrate(b, 1.05, 0.88, 1.18, -0.52, floorY + 0.53, 3.4);
  if (wrecked && !opts.racePortal) {
    b.pushTransform([0.35, floorY + 0.45, 0.4], [0, 0.42, 0]);
    addWoodenCrate(b, 0.84, 0.72, 0.88, 0, 0, 0);
    b.popMatrix();
  }

  // Dreadnought horizontal-corrugated steel end walls + ladders + B-end brake wheel & platform + couplers
  for (const ez of [-1, 1] as const) {
    const zEnd = ez * 7.8;
    b.addBox(pal.boxBody, halfW * 2, hWall, 0.14, 0, yWallMid, zEnd - ez * 0.07);
    for (let i = 0; i < 9; i++) {
      const cy = lerp(floorY + 0.38, eaveY - 0.36, i / 8);
      b.addBox(pal.boxBody, halfW * 1.76, 0.19, 0.08, 0, cy, zEnd + ez * 0.03);
    }
    // End ladders & side corner grab ladders + stirrup steps
    addLadder(b, pal.boxBody, v3(ez * 1.02, floorY, zEnd), v3(1, 0, 0), v3(0, 0, ez), 0.40, 2.85);
    addLadder(b, pal.boxBody, v3(ez * halfW, floorY, zEnd - ez * 0.46), v3(0, 0, 1), v3(ez, 0, 0), 0.38, 2.45);
    for (const s of [-1, 1]) {
      addStirrupStep(b, pal.underframe, s * (halfW - 0.08), floorY - 0.18, zEnd - ez * 0.38, 0.36);
    }
    // B-end (-Z) grated brake platform & spoked ratchet handbrake wheel
    if (ez === -1) {
      b.addBox(pal.grime, 1.18, 0.05, 0.34, -0.45, floorY + 0.32, zEnd - 0.22);
      addBrakeWheel(b, -0.22, floorY + 1.18, zEnd, -1, pal.safety);
    }
    addCoupler(b, zEnd + ez * 0.04, ez, 'aar', pal, TRAIN_COUPLER_Y);
  }

  // Overhanging peaked galvanized steel panelized roof with standing-seam ribs
  const roofProf: Array<[number, number]> = [
    [-halfW - 0.05, eaveY],
    [halfW + 0.05, eaveY],
    [halfW + 0.05, eaveY + 0.08],
    [0, ridgeY],
    [-halfW - 0.05, eaveY + 0.08],
  ];
  addExtrudedZ(b, pal.roof, roofProf, -7.88, 7.88);
  for (let i = 0; i <= 14; i++) {
    const rz = lerp(-7.5, 7.5, i / 14);
    b.addBox(pal.grime, halfW * 2.02, 0.04, 0.05, 0, (eaveY + ridgeY) * 0.5, rz);
  }

  addWeatheringPatches(b, halfW + 0.02, floorY + 0.1, eaveY - 0.1, -7.6, -1.7, pal, damage.seed + 81, 10);
  addWeatheringPatches(b, halfW + 0.02, floorY + 0.1, eaveY - 0.1, 1.7, 7.6, pal, damage.seed + 82, 10);
  addOvergrowthOnCar(b, halfW - 0.1, floorY, ridgeY - 0.06, -7.6, 7.6, pal, damage.seed + 83);

  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  if (opts.racePortal) {
    group.add(
      createBreakableDeckGap(
        mats,
        `boxcar_door_${damage.seed}_${opts.carIndex ?? 0}`,
        group.name,
        new THREE.Vector3(0, floorY + 0.12, 0),
        2.6,
        2.4,
        'wood-planks',
        variant === 'arctic' ? 'ocean' : 'desert',
        damage.seed + 419
      )
    );
    group.userData.tunnelPortal = {
      id: `boxcar_portal_${damage.seed}_${opts.carIndex ?? 0}`,
      ship: group.name,
      kind: 'tunnel' as const,
      entry: [4.2, floorY + 0.12, 0] as [number, number, number],
      center: [0, floorY + 0.12, 0] as [number, number, number],
      exit: [-4.2, floorY + 0.12, 0] as [number, number, number],
      width: doorW,
      height: 2.9,
    };
  }

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'boxcar',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.2,
      height: ridgeY,
      wheelRadius: wheelR,
      gauge: TRAIN_GAUGE,
      couplers: { front: [0, TRAIN_COUPLER_Y, totalLen * 0.5], rear: [0, TRAIN_COUPLER_Y, -totalLen * 0.5] },
    },
    [bogieFront.group, bogieRear.group],
    [...bogieFront.axles, ...bogieRear.axles],
    doors,
    []
  );
}

/**
 * 5. Pressurized DOT-111 / DOT-117 Hazmat Tank Car.
 *    17.6 m long, 3.04 m wide, 4.46 m tall, Bo-Bo 4-axle, lathe-revolved ellipsoidal dished heads,
 *    protective top manway dome turret, circular grated safety platform, twin ladders, & DOT placards!
 */
export function buildTankCar(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const variant = opts.variant ?? 'desert';
  const damage = opts.damage ?? DEFAULT_DAMAGE;
  const condition = resolveTrainCondition(variant, damage, opts.condition);
  const pal = getTrainPalette(variant, condition, opts.liveryIndex ?? 0, opts.lightsOn);
  const wrecked = condition === 'wrecked';

  const totalLen = 17.6;
  const tankR = 1.44;
  const tankCY = 2.48;
  const cylLen = 12.6; // straight barrel z in [-6.3, +6.3], plus 2 × 0.85 m dished heads -> [-7.15, +7.15]
  const wheelR = 0.46;

  const group = new THREE.Group();
  group.name = `Train_TankCar_${variant}${opts.carIndex !== undefined ? `_${opts.carIndex}` : ''}`;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = `${group.name}_Body`;
  group.add(bodyRoot);

  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 1.78, pal, style: 'freight' });
  bogieFront.group.position.set(0, 0, 6.25);
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 1.78, pal, style: 'freight' });
  bogieRear.group.position.set(0, 0, -6.25);
  group.add(bogieFront.group, bogieRear.group);

  const b = new MeshBatcher();

  // Silky lathe-revolved cylindrical pressure tank with true 2:1 ellipsoidal dished heads!
  const tankProf: Array<[number, number]> = [];
  const headLen = 0.86;
  const halfCyl = cylLen * 0.5;
  const nHead = 10;
  for (let i = 0; i <= nHead; i++) {
    const a = lerp(-Math.PI * 0.5, 0, i / nHead);
    tankProf.push([Math.max(0.01, Math.cos(a) * tankR), -halfCyl + Math.sin(a) * headLen]);
  }
  for (let i = 0; i <= nHead; i++) {
    const a = lerp(0, Math.PI * 0.5, i / nHead);
    tankProf.push([Math.max(0.01, Math.cos(a) * tankR), halfCyl + Math.sin(a) * headLen]);
  }
  b.pushTransform([0, tankCY, 0], [Math.PI * 0.5, 0, 0]);
  b.addLathe(pal.tankBody, tankProf, 32, true, true);
  // Subtle circumferential welded shell seam rings + heavy reflective safety bands
  for (const rz of [-6.25, -4.1, -2.0, 0, 2.0, 4.1, 6.25]) {
    b.addCylinder(pal.grime, tankR + 0.014, tankR + 0.014, 0.06, 28, 0, rz, 0, false, false);
  }
  for (const rz of [-5.2, 5.2]) {
    b.addCylinder('city_stripe_white', tankR + 0.010, tankR + 0.010, 0.22, 28, 0, rz, 0, false, false);
  }
  b.popMatrix();

  // Protective top manway dome turret + hinged bolted lid + relief valve + grated safety platform & handrails!
  const domeTop = tankCY + tankR;
  b.addCylinder(pal.tankBody, 0.56, 0.62, 0.44, 18, 0, domeTop + 0.14, 0);
  b.addCylinder(pal.grime, 0.60, 0.60, 0.08, 18, 0, domeTop + 0.38, 0);
  b.addCylinder(pal.safety, 0.09, 0.11, 0.24, 10, 0.22, domeTop + 0.48, 0.18);
  // Grated platform deck & raised tubular safety guardrails framing manway dome
  b.addBox(pal.grime, 2.18, 0.06, 2.38, 0, domeTop + 0.06, 0);
  for (const ez of [-1, 1]) {
    addHandrailRun(b, pal.safety, v3(-1.05, domeTop + 0.09, ez * 1.15), v3(1.05, domeTop + 0.09, ez * 1.15), 0.78, 1.0, false);
  }
  for (const s of [-1, 1]) {
    // Center running-board access step & curved tubular ladder climbing around barrel up to platform!
    b.addBox(pal.grime, 0.34, 0.05, 1.45, s * 1.38, 0.92, 0);
    const rungN = 8;
    const ptsA: THREE.Vector3[] = [];
    const ptsB: THREE.Vector3[] = [];
    for (let i = 0; i <= rungN; i++) {
      const a = lerp(-0.56, 0.98, i / rungN);
      const lx = s * (Math.cos(a) * (tankR + 0.12));
      const ly = tankCY + Math.sin(a) * (tankR + 0.12);
      ptsA.push(v3(lx, ly, -0.22));
      ptsB.push(v3(lx, ly, 0.22));
      b.addTube(pal.safety, [v3(lx, ly, -0.22), v3(lx, ly, 0.22)], 0.014, 5, true, true);
    }
    b.addTube(pal.safety, ptsA, 0.018, 5, true, true);
    b.addTube(pal.safety, ptsB, 0.018, 5, true, true);
    // Horizontal full-length side grab rail along equator
    b.addTube(pal.safety, [v3(s * (tankR + 0.09), 1.68, -6.2), v3(s * (tankR + 0.09), 1.68, 6.2)], 0.016, 5, true, true);
    // Rotated diamond DOT hazmat placard (red flammable / orange explosive)
    b.pushTransform([s * (tankR + 0.02), tankCY, 2.45], [Math.PI * 0.25, 0, 0]);
    b.addBox('train_safety_red', 0.03, 0.44, 0.44);
    b.addBox('city_stripe_white', 0.038, 0.12, 0.40);
    b.popMatrix();
  }

  // Bottom unloading outlet skid & valve nozzle + scorched rupture patch on wrecked cars
  b.addBox(pal.underframe, 0.72, 0.32, 1.05, 0, tankCY - tankR - 0.06, 0);
  b.addCylinder(pal.grime, 0.14, 0.16, 0.26, 10, 0, tankCY - tankR - 0.20, 0);
  if (wrecked) {
    b.pushTransform([tankR - 0.02, tankCY + 0.22, -2.6], [0, 0, -0.15]);
    b.addBox('interior_void', 0.08, 0.78, 1.35);
    b.addBox(pal.rustA, 0.05, 1.25, 1.95, -0.02, 0, 0);
    b.popMatrix();
  }

  // Steel saddle bolster cradles, twin stub-sill end platforms, handrails, brake wheel & couplers
  for (const ez of [-1, 1] as const) {
    b.addBox(pal.underframe, 2.44, 0.62, 1.35, 0, 1.18, ez * 6.25);
    const deckZ = ez * 7.65;
    b.addBox(pal.underframe, 2.68, 0.14, 1.35, 0, 1.08, deckZ);
    b.addBox(pal.safety, 2.70, 0.06, 0.06, 0, 1.10, deckZ + ez * 0.68);
    addHandrailRun(b, pal.safety, v3(-1.30, 1.15, deckZ + ez * 0.62), v3(1.30, 1.15, deckZ + ez * 0.62), 0.98, 1.1, true);
    for (const s of [-1, 1]) {
      addStirrupStep(b, pal.underframe, s * 1.28, 1.04, deckZ + ez * 0.35, 0.34);
    }
    if (ez === -1) {
      addBrakeWheel(b, -0.78, 1.88, deckZ - 0.56, -1, pal.safety);
    }
    addCoupler(b, deckZ + ez * 0.62, ez, 'aar', pal, TRAIN_COUPLER_Y);
  }
  // Full-length center spine sill bar joining stub sills
  b.addBox(pal.underframe, 0.42, 0.28, 13.8, 0, 0.96, 0);

  addOvergrowthOnCar(b, tankR * 0.65, 1.1, domeTop, -5.8, 5.8, pal, damage.seed + 91, false);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'tank-car',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.04,
      height: domeTop + 0.85,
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

/**
 * 6. Heavy Intermodal / Container Flatcar (with optional double-stack 40-ft corrugated ISO containers!).
 *    19.2 m long, 3.10 m wide, 1.22 m deck (up to 6.4 m double-stacked), Bo-Bo 4-axle.
 */
export function buildFlatcar(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const variant = opts.variant ?? 'desert';
  const damage = opts.damage ?? DEFAULT_DAMAGE;
  const condition = resolveTrainCondition(variant, damage, opts.condition);
  const pal = getTrainPalette(variant, condition, opts.liveryIndex ?? 0, opts.lightsOn);
  const rng = createRng(damage.seed + 606 + (opts.carIndex ?? 0) * 47);
  const wrecked = condition === 'wrecked';
  const liv = Math.abs(opts.liveryIndex ?? 0);

  const deckLen = 18.0; // z in [-9.0, +9.0]
  const totalLen = 19.2;
  const halfW = 1.55;
  const deckY = 1.20;
  const wheelR = 0.46;

  const group = new THREE.Group();
  group.name = `Train_Flatcar_${variant}${opts.carIndex !== undefined ? `_${opts.carIndex}` : ''}`;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = `${group.name}_Body`;
  group.add(bodyRoot);

  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 1.78, pal, style: 'freight' });
  bogieFront.group.position.set(0, 0, 6.95);
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 1.78, pal, style: 'freight' });
  bogieRear.group.position.set(0, 0, -6.95);
  group.add(bogieFront.group, bogieRear.group);

  const b = new MeshBatcher();

  // Heavy tapered fish-belly center spine girder + side sills + stake pockets + oak-plank deck
  b.addBox(pal.underframe, 0.62, 0.56, 10.6, 0, deckY - 0.34, 0);
  b.addBox(pal.underframe, 0.62, 0.28, deckLen, 0, deckY - 0.16, 0);
  const frameMat: MaterialKey = variant === 'clean' ? 'train_safety_yellow' : 'train_cont_ochre';
  for (const s of [-1, 1]) {
    b.addBox(frameMat, 0.14, 0.34, deckLen, s * (halfW - 0.07), deckY - 0.14, 0);
    // Welded steel side stake pockets & yellow reflectors
    for (let i = 0; i <= 14; i++) {
      const sz = lerp(-8.4, 8.4, i / 14);
      b.addBox(pal.underframe, 0.10, 0.24, 0.12, s * (halfW + 0.04), deckY - 0.14, sz);
      if (i % 2 === 0) b.addBox(pal.safety, 0.02, 0.06, 0.26, s * (halfW + 0.01), deckY - 0.10, sz + 0.5);
    }
    for (const ez of [-1, 1]) {
      addStirrupStep(b, pal.underframe, s * (halfW - 0.06), deckY - 0.26, ez * 8.45, 0.36);
    }
  }
  b.addBox(pal.wood, halfW * 1.88, 0.08, deckLen - 0.12, 0, deckY + 0.04, 0);

  // End bumper beams, twist-lock corner pedestals, brake wheel & couplers
  for (const ez of [-1, 1] as const) {
    const zEnd = ez * 9.0;
    b.addBox(pal.underframe, halfW * 2, 0.36, 0.22, 0, deckY - 0.14, zEnd);
    addHandrailRun(b, pal.safety, v3(-1.42, deckY + 0.08, zEnd - ez * 0.14), v3(-0.62, deckY + 0.08, zEnd - ez * 0.14), 0.72, 0.8, false);
    if (ez === -1) {
      addBrakeWheel(b, 0.92, deckY + 0.42, zEnd - 0.08, -1, pal.safety);
    }
    addCoupler(b, zEnd + ez * 0.06, ez, 'aar', pal, TRAIN_COUPLER_Y);
  }

  let topH = deckY + 0.1;
  if (!opts.empty) {
    const col1 = CONTAINER_COLORS[liv % CONTAINER_COLORS.length];
    const col2 = CONTAINER_COLORS[(liv + 2) % CONTAINER_COLORS.length];
    const isDouble = opts.doubleStack ?? true;
    const isTwin20 = liv % 3 === 2;
    if (isTwin20) {
      for (const [cz, col] of [
        [-3.25, col1],
        [3.25, col2],
      ] as const) {
        const yaw = wrecked ? (rng() - 0.5) * 0.08 : 0;
        b.pushTransform([wrecked ? (rng() - 0.5) * 0.14 : 0, deckY + 0.08, cz], [0, yaw, 0]);
        addShippingContainer(b, 6.06, col, pal, damage.seed + 610 + cz);
        b.popMatrix();
      }
      topH = deckY + 2.67;
    } else {
      const yaw1 = wrecked ? (rng() - 0.5) * 0.06 : 0;
      const dx1 = wrecked ? (rng() - 0.5) * 0.16 : 0;
      b.pushTransform([dx1, deckY + 0.08, 0], [0, yaw1, 0]);
      addShippingContainer(b, 12.19, col1, pal, damage.seed + 620);
      b.popMatrix();
      topH = deckY + 2.67;
      if (isDouble) {
        // Upper 40-ft container — slightly shifted/skewed in wrecked mode for instant apocalyptic storytelling!
        const yaw2 = wrecked ? (rng() - 0.5) * 0.18 : 0;
        const dx2 = wrecked ? (rng() - 0.5) * 0.42 : 0;
        const roll2 = wrecked ? (rng() - 0.5) * 0.05 : 0;
        b.pushTransform([dx1 + dx2, deckY + 2.67, wrecked ? 0.35 : 0], [0, yaw2, roll2]);
        addShippingContainer(b, 12.19, col2, pal, damage.seed + 630);
        b.popMatrix();
        topH = deckY + 5.26;
      }
    }
    addOvergrowthOnCar(b, 1.15, deckY + 0.1, topH, -5.8, 5.8, pal, damage.seed + 640);
  } else {
    // Timber crates & stacked steel rails on empty flatcar
    addWoodenCrate(b, 1.9, 1.2, 2.4, 0, deckY + 0.68, -2.5);
    addOvergrowthOnCar(b, 1.2, deckY, deckY + 0.08, -7.8, 7.8, pal, damage.seed + 645);
  }

  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'flatcar',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.1,
      height: topH,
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

/**
 * 7. 3-Bay Open-Top Ribbed Coal / Bulk Hopper Car.
 *    16.2 m long, 3.14 m wide, 4.18 m tall, Bo-Bo 4-axle, 14 tapered external vertical gusset ribs per side,
 *    3 suspended pyramidal bottom discharge chutes, sloped end bulkheads, & biome-appropriate mounded bulk load!
 */
export function buildHopperCar(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const variant = opts.variant ?? 'desert';
  const damage = opts.damage ?? DEFAULT_DAMAGE;
  const condition = resolveTrainCondition(variant, damage, opts.condition);
  const pal = getTrainPalette(variant, condition, opts.liveryIndex ?? 0, opts.lightsOn);

  const bodyLen = 15.0; // z in [-7.5, +7.5]
  const totalLen = 16.2;
  const halfW = 1.57;
  const sillY = 1.38;
  const topY = 4.12;
  const wheelR = 0.46;
  const bodyMat: MaterialKey = variant === 'clean' ? 'train_tank_black' : variant === 'desert' ? 'train_box_oxide_fade' : 'train_bridge_steel';

  const group = new THREE.Group();
  group.name = `Train_HopperCar_${variant}${opts.carIndex !== undefined ? `_${opts.carIndex}` : ''}`;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = `${group.name}_Body`;
  group.add(bodyRoot);

  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 1.78, pal, style: 'freight' });
  bogieFront.group.position.set(0, 0, 5.55);
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 1.78, pal, style: 'freight' });
  bogieRear.group.position.set(0, 0, -5.55);
  group.add(bogieFront.group, bogieRear.group);

  const b = new MeshBatcher();
  const hSide = topY - sillY;
  const yMid = (topY + sillY) * 0.5;

  // Open-top side walls, flared top-chord angle rim, bottom chord, & 14 heavy tapered external vertical ribs per side!
  for (const s of [-1, 1]) {
    b.addBox(bodyMat, 0.10, hSide, bodyLen, s * (halfW - 0.05), yMid, 0);
    b.addBox(pal.grime, 0.18, 0.14, bodyLen + 0.08, s * (halfW - 0.04), topY, 0);
    b.addBox(pal.underframe, 0.18, 0.16, bodyLen + 0.06, s * (halfW - 0.04), sillY, 0);
    for (let i = 0; i < 14; i++) {
      const rz = lerp(-7.2, 7.2, i / 13);
      b.addBox(bodyMat, 0.13, hSide + 0.08, 0.13, s * (halfW + 0.045), yMid, rz);
      if (i % 2 === 0) b.addBox(pal.safety, 0.02, 0.06, 0.24, s * (halfW + 0.115), sillY + 0.04, rz);
    }
    // End safety rotary-dump color stripe (classic bright yellow end panel!)
    b.addBox(pal.safety, 0.02, hSide - 0.2, 0.65, s * (halfW + 0.008), yMid, 6.85);
  }

  // Interior floor plate & sloped end bulkheads (z = ±7.5 tapering down to z = ±4.8 at sillY)
  b.addBox(pal.underframe, halfW * 1.9, 0.14, 9.8, 0, sillY + 0.06, 0);
  b.addBox(pal.underframe, 0.44, 0.34, bodyLen + 0.1, 0, 1.02, 0);
  for (const ez of [-1, 1] as const) {
    const zEnd = ez * 7.5;
    addQuadFacing(
      b,
      bodyMat,
      v3(-halfW + 0.06, sillY + 0.08, ez * 4.9),
      v3(halfW - 0.06, sillY + 0.08, ez * 4.9),
      v3(halfW - 0.06, topY - 0.04, zEnd - ez * 0.08),
      v3(-halfW + 0.06, topY - 0.04, zEnd - ez * 0.08),
      v3(0, 0.8, -ez * 0.6)
    );
    // Underside outer slope sheet + heavy vertical end corner posts & diagonal braces
    b.addBox(pal.underframe, halfW * 2, 0.30, 0.18, 0, 1.12, zEnd);
    b.addBox(bodyMat, halfW * 2, 0.38, 0.14, 0, topY - 0.18, zEnd);
    for (const s of [-1, 1]) {
      b.addBox(bodyMat, 0.14, topY - 1.12, 0.14, s * (halfW - 0.07), (topY + 1.12) * 0.5, zEnd);
      b.pushTransform([s * 1.02, 2.05, ez * 6.4], [-ez * 0.48, 0, 0]);
      b.addBox(pal.grime, 0.12, 2.4, 0.12);
      b.popMatrix();
      addStirrupStep(b, pal.underframe, s * (halfW - 0.06), 1.02, zEnd - ez * 0.25, 0.36);
    }
    addLadder(b, pal.grime, v3(ez * 0.92, 1.18, zEnd), v3(1, 0, 0), v3(0, 0, ez), 0.40, 2.65);
    if (ez === -1) {
      addBrakeWheel(b, -0.35, 2.15, zEnd - 0.05, -1, pal.safety);
    }
    addCoupler(b, zEnd + ez * 0.06, ez, 'aar', pal, TRAIN_COUPLER_Y);
  }

  // 3 suspended pyramidal bottom discharge hopper chutes with sliding dump-gate doors
  for (const hz of [-2.95, 0, 2.95]) {
    for (const s of [-0.62, 0.62]) {
      b.pushTransform([s, 0.96, hz]);
      b.addCylinder(bodyMat, 1.12, 0.56, 0.86, 4, 0, 0, 0);
      b.addBox(pal.grime, 0.96, 0.09, 0.96, 0, -0.46, 0);
      b.popMatrix();
    }
  }

  // Mounded interior bulk load (coal / desert sand / mossy overgrown soil with sprouting ferns!)
  if (!opts.empty) {
    const loadMat: MaterialKey = variant === 'desert' ? 'train_dust_sand' : variant === 'forest' ? 'train_forest_soil' : 'train_coal';
    b.addBox(loadMat, halfW * 1.82, 0.42, 11.4, 0, topY - 0.52, 0);
    for (const mz of [-4.2, -1.5, 1.5, 4.2]) {
      b.pushTransform([0, topY - 0.18, mz], [0, mz * 0.7, 0]);
      addOrganicLump(b, loadMat, 1.18, 0.42, 1.65, damage.seed + 700 + Math.round(mz * 10), 0.16, 10, 6);
      b.popMatrix();
      if (variant === 'forest' && condition !== 'intact') {
        addFernCluster(b, v3((mz % 2) * 0.3, topY - 0.02, mz), 0.72, damage.seed + 720 + Math.round(mz * 10));
      }
    }
  }

  addWeatheringPatches(b, halfW + 0.01, sillY + 0.2, topY - 0.2, -7.0, 7.0, pal, damage.seed + 730, 12);
  addOvergrowthOnCar(b, halfW - 0.05, sillY, topY + 0.05, -6.8, 6.8, pal, damage.seed + 740);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'hopper-car',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.14,
      height: topY + 0.16,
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

/**
 * 8. Classic Steel Wide-Vision Cupola Caboose (iconic post-apocalyptic landmark / lookout shelter!).
 *    12.2 m long, 3.14 m wide, 4.78 m tall, Bo-Bo 4-axle, raised roof cupola with 4-sided windows,
 *    twin open grated end porches with tubular railings, stovepipe chimney, & twin tail marker lanterns!
 */
export function buildCaboose(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const variant = opts.variant ?? 'forest';
  const damage = opts.damage ?? DEFAULT_DAMAGE;
  const condition = resolveTrainCondition(variant, damage, opts.condition);
  const pal = getTrainPalette(variant, condition, opts.liveryIndex ?? 0, opts.lightsOn);
  const rng = createRng(damage.seed + 808 + (opts.carIndex ?? 0) * 53);
  const wrecked = condition === 'wrecked';

  const deckLen = 11.0; // z in [-5.5, +5.5]
  const bodyLen = 8.4; // z in [-4.2, +4.2], leaving 1.3 m open porch at each end!
  const totalLen = 12.2;
  const halfW = 1.52;
  const floorY = 1.24;
  const eaveY = 3.56;
  const roofY = 3.84;
  const wheelR = 0.44;
  const bodyMat: MaterialKey = variant === 'clean' ? 'train_caboose_red' : variant === 'desert' ? 'train_box_oxide_fade' : pal.cabooseBody;

  const group = new THREE.Group();
  group.name = `Train_Caboose_${variant}${opts.carIndex !== undefined ? `_${opts.carIndex}` : ''}`;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = `${group.name}_Body`;
  group.add(bodyRoot);

  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 1.72, pal, style: 'freight' });
  bogieFront.group.position.set(0, 0, 3.45);
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 1.72, pal, style: 'freight' });
  bogieRear.group.position.set(0, 0, -3.45);
  group.add(bogieFront.group, bogieRear.group);

  const b = new MeshBatcher();

  // Heavy deck sill, twin open grated end porches, corner stairwells & battery box
  b.addBox(pal.underframe, halfW * 2.04, 0.28, deckLen, 0, floorY - 0.12, 0);
  b.addBox(pal.grime, halfW * 1.96, 0.05, deckLen - 0.1, 0, floorY + 0.03, 0);
  b.addBox(pal.underframe, 1.88, 0.50, 2.2, 0, 0.78, 0);

  // Main carbody with gently arched roof overhanging both end porches!
  const cabProf: Array<[number, number]> = [
    [-halfW, floorY + 0.05],
    [halfW, floorY + 0.05],
    [halfW, eaveY],
    [-halfW, eaveY],
  ];
  addExtrudedZ(b, bodyMat, cabProf, -bodyLen * 0.5, bodyLen * 0.5);
  const roofProf: Array<[number, number]> = [[-halfW - 0.08, eaveY - 0.04], [halfW + 0.08, eaveY - 0.04]];
  for (let i = 0; i <= 8; i++) {
    const a = lerp(0, Math.PI, i / 8);
    roofProf.push([Math.cos(a) * (halfW + 0.08), eaveY - 0.04 + Math.sin(a) * (roofY - eaveY + 0.04)]);
  }
  addExtrudedZ(b, pal.roof, roofProf, -5.42, 5.42, { smoothSides: true });
  // Perforated rooftop running board walk
  b.addBox(pal.grime, 0.56, 0.04, 10.6, 0, roofY + 0.04, 0);

  // 3 pairs of flush beveled rounded side windows + safety-yellow stripe + corner grab irons
  const winGlass: MaterialKey = opts.lightsOn ? 'train_glass_amber' : pal.glass;
  for (const s of [-1, 1] as const) {
    b.addBox(pal.safety, 0.024, 0.12, bodyLen - 0.06, s * (halfW + 0.008), 1.92, 0);
    for (const wz of [-2.85, 0.0, 2.85]) {
      addBeveledTrainWindow(b, v3(s * halfW, 2.66, wz), v3(0, 0, -s), v3(0, 1, 0), v3(s, 0, 0), 1.12, 0.78, {
        cornerR: 0.10,
        bezelMat: pal.stainless,
        glassMat: winGlass,
        splitBar: wz === 0,
        shattered: wrecked && rng() < 0.35,
      });
    }
    // Wide-vision cupola overhang side window pair (z in [-1.55, +1.55], y in [3.56, 4.58])
    addBeveledTrainWindow(b, v3(s * 1.58, 4.16, 0), v3(0, 0, -s), v3(0, 1, 0), v3(s, 0, 0), 1.92, 0.62, {
      cornerR: 0.08,
      bezelMat: pal.stainless,
      glassMat: winGlass,
      splitBar: true,
      shattered: wrecked && rng() < 0.3,
    });
  }

  // Iconic raised wide-vision roof cupola lookout box + arched overhang roof + front/rear lookout windows!
  b.addBox(bodyMat, 3.16, 0.98, 3.12, 0, 4.08, 0);
  const cupRoof: Array<[number, number]> = [[-1.66, 4.54], [1.66, 4.54]];
  for (let i = 0; i <= 8; i++) {
    const a = lerp(0, Math.PI, i / 8);
    cupRoof.push([Math.cos(a) * 1.66, 4.54 + Math.sin(a) * 0.24]);
  }
  addExtrudedZ(b, pal.roof, cupRoof, -1.78, 1.78, { smoothSides: true });
  for (const ez of [-1, 1] as const) {
    for (const wx of [-0.92, 0.92]) {
      addBeveledTrainWindow(b, v3(wx, 4.16, ez * 1.56), v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, ez), 0.78, 0.56, {
        cornerR: 0.08,
        bezelMat: pal.stainless,
        glassMat: winGlass,
      });
    }
  }
  // Classic cast-iron wood-stove smokestack chimney w/ rain cap!
  b.addCylinder(pal.grime, 0.085, 0.095, 0.88, 10, 0.68, roofY + 0.40, 2.75);
  b.addCylinder(pal.grime, 0.16, 0.04, 0.10, 10, 0.68, roofY + 0.92, 2.75);

  // Twin open end porches with tubular handrails, corner steps, bulkhead doors, marker lanterns, ladder & brake wheel
  for (const ez of [-1, 1] as const) {
    const zEnd = ez * 5.45;
    const zWall = ez * 4.20;
    // End bulkhead door + inset window + small side window
    b.addBox(pal.grime, 0.82, 1.94, 0.06, 0, floorY + 1.02, zWall + ez * 0.02);
    b.addBox(pal.glass, 0.42, 0.72, 0.07, 0, floorY + 1.44, zWall + ez * 0.03);
    // Porch roof support corner stanchions & yellow ornate end railings
    for (const s of [-1, 1]) {
      b.addTube(pal.safety, [v3(s * 1.46, floorY + 0.04, zEnd), v3(s * 1.46, eaveY - 0.02, zEnd)], 0.020, 6, true, true);
      addHandrailRun(b, pal.safety, v3(s * 1.46, floorY + 0.04, zEnd), v3(s * 0.44, floorY + 0.04, zEnd), 1.04, 0.95, true);
      // Corner 3-step boarding staircase
      for (let st = 0; st < 3; st++) {
        b.addBox(pal.grime, 0.56, 0.04, 0.24, s * 1.22, 0.44 + st * 0.27, zEnd - ez * (0.28 + st * 0.18));
      }
      // Classic red rear marker lanterns mounted on brackets
      if (ez === -1) {
        b.addCylinder(pal.grime, 0.09, 0.09, 0.20, 8, s * 1.60, 2.95, zWall - 0.18);
        b.addCylinder(pal.taillight, 0.07, 0.07, 0.08, 8, s * 1.60, 2.95, zWall - 0.26);
      }
    }
    addLadder(b, pal.safety, v3(ez * 0.96, floorY + 0.04, zWall), v3(1, 0, 0), v3(0, 0, ez), 0.38, 2.55);
    if (ez === -1) {
      addBrakeWheel(b, -0.82, floorY + 1.05, zEnd - 0.06, -1, pal.safety);
    }
    addCoupler(b, zEnd + ez * 0.06, ez, 'aar', pal, TRAIN_COUPLER_Y);
  }

  addWeatheringPatches(b, halfW + 0.01, floorY + 0.08, 2.05, -4.0, 4.0, pal, damage.seed + 850, 8);
  addOvergrowthOnCar(b, halfW - 0.1, floorY, roofY, -4.8, 4.8, pal, damage.seed + 860);
  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'caboose',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.16,
      height: 4.82,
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

/** Factory dispatching any of the 15 procedural train classes by `TrainClass`. */
export function buildTrainByClass(cls: TrainClass, mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  switch (cls) {
    case 'diesel-loco':
      return buildDieselLocomotive(mats, opts);
    case 'steam-loco':
      return buildSteamLocomotive(mats, opts);
    case 'steam-tender':
      return buildSteamTender(mats, opts);
    case 'bullet-train':
      return buildBulletTrain(mats, opts);
    case 'electric-loco':
      return buildElectricLocomotive(mats, opts);
    case 'emd-f7':
      return buildEmdF7(mats, opts);
    case 'passenger-diesel':
      return buildPassengerDiesel(mats, opts);
    case 'switcher-loco':
      return buildSwitcherLoco(mats, opts);
    case 'subway-emu':
      return buildSubwayEmu(mats, opts);
    case 'passenger-coach':
      return buildPassengerCoach(mats, opts);
    case 'boxcar':
      return buildBoxcar(mats, opts);
    case 'tank-car':
      return buildTankCar(mats, opts);
    case 'flatcar':
      return buildFlatcar(mats, opts);
    case 'hopper-car':
      return buildHopperCar(mats, opts);
    case 'caboose':
      return buildCaboose(mats, opts);
  }
}

/**
 * Automatically couples an ordered array of train classes nose-to-tail along `-Z`
 * (lead unit centered at `z = 0`, trailing units snapped flush on exact `halfLen` coupler planes!).
 */
export function buildTrainConsist(
  mats: MaterialLibrary,
  specs: ReadonlyArray<{ cls: TrainClass; opts?: TrainOptions; yaw?: number; offset?: [number, number, number]; roll?: number; pitch?: number }>,
  baseOpts: TrainOptions = {}
): { group: THREE.Group; cars: BuiltTrainCar[] } {
  const group = new THREE.Group();
  group.name = `Train_Consist_${specs.length}`;
  const cars: BuiltTrainCar[] = [];
  let cursorZ = 0;

  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const car = buildTrainByClass(sp.cls, mats, {
      ...baseOpts,
      ...sp.opts,
      carIndex: sp.opts?.carIndex ?? i,
      liveryIndex: sp.opts?.liveryIndex ?? i,
    });
    if (i === 0) {
      cursorZ = 0;
    } else {
      cursorZ -= cars[i - 1].meta.halfLen + car.meta.halfLen + 0.04;
    }
    const [ox, oy, oz] = sp.offset ?? [0, 0, 0];
    car.group.position.set(ox, oy, cursorZ + oz);
    if (sp.pitch || sp.yaw || sp.roll) {
      car.group.rotation.set(sp.pitch ?? 0, sp.yaw ?? 0, sp.roll ?? 0, 'YXZ');
    }
    group.add(car.group);
    cars.push(car);
  }
  return { group, cars };
}

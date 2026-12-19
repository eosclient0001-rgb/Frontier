import * as THREE from 'three';
import { createBreakableDeckGap } from './damage';
import { MeshBatcher, v3 } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import { clamp, createRng, lerp } from './rng';
import {
  TRAIN_COUPLER_Y,
  TRAIN_GAUGE,
  addBeveledTrainWindow,
  addBrakeWheel,
  addCoupler,
  addExtrudedZ,
  addHandrailRun,
  addLadder,
  addOvergrowthOnCar,
  addQuadFacing,
  addStirrupStep,
  addWeatheringPatches,
  buildBogie,
  finalizeTrainCar,
  getTrainPalette,
  resolveTrainCondition,
  type BuiltTrainCar,
  type TrainOptions,
} from './trainCommon';
import { DEFAULT_DAMAGE } from './types';

/** Helper: streamlined rounded tumblehome coach/subway cross-section (CCW in XY). */
function streamlinedBodyProfile(halfW: number, yBot: number, yMid: number, yEave: number, yRoof: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  // Bottom flat floor
  pts.push([-halfW * 0.88, yBot]);
  pts.push([halfW * 0.88, yBot]);
  // Starboard lower tumblehome curve up to belt rail
  pts.push([halfW * 0.96, lerp(yBot, yMid, 0.42)]);
  pts.push([halfW, yMid]);
  pts.push([halfW, yEave - 0.14]);
  // Smooth arched roof crown (9 segments)
  const nArc = 10;
  for (let i = 0; i <= nArc; i++) {
    const t = i / nArc;
    const a = lerp(0, Math.PI, t);
    const x = Math.cos(a) * halfW;
    const y = yEave - 0.14 + Math.sin(a) * (yRoof - (yEave - 0.14));
    pts.push([x, y]);
  }
  // Port side back down
  pts.push([-halfW, yMid]);
  pts.push([-halfW * 0.96, lerp(yBot, yMid, 0.42)]);
  return pts;
}

/**
 * 1. Heavy Diesel-Electric Freight Locomotive (EMD SD70ACe / GE ES44AC-inspired).
 *    22.6 m coupler-to-coupler, 3.12 m wide, 4.72 m tall, Co-Co 6-axle (2 × 3-axle articulated bogies).
 */
export function buildDieselLocomotive(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const variant = opts.variant ?? 'desert';
  const damage = opts.damage ?? DEFAULT_DAMAGE;
  const condition = resolveTrainCondition(variant, damage, opts.condition);
  const pal = getTrainPalette(variant, condition, opts.liveryIndex ?? 0, opts.lightsOn);
  const rng = createRng(damage.seed + 101 + (opts.carIndex ?? 0) * 31);
  const wrecked = condition === 'wrecked';

  const deckLen = 21.0; // z in [-10.5, +10.5]
  const halfDeck = deckLen * 0.5;
  const totalLen = 22.6;
  const wheelR = 0.53;
  const deckY = 1.56;

  const group = new THREE.Group();
  group.name = `Train_DieselLoco_${variant}${opts.carIndex !== undefined ? `_${opts.carIndex}` : ''}`;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = `${group.name}_Body`;
  group.add(bodyRoot);

  // Twin heavy 3-axle Co-Co HTC-II bogies (6 independently spinning axles!)
  const bogieFront = buildBogie(mats, {
    name: 'Bogie_Front',
    axles: 3,
    wheelR,
    wheelbase: 3.96,
    pal,
    powered: true,
    style: 'loco',
  });
  bogieFront.group.position.set(0, 0, 6.2);
  if (opts.detachFrontBogie) {
    bogieFront.group.position.set(2.4, -0.04, 7.6);
    bogieFront.group.rotation.set(0.06, 0.52, 0.14);
  }
  const bogieRear = buildBogie(mats, {
    name: 'Bogie_Rear',
    axles: 3,
    wheelR,
    wheelbase: 3.96,
    pal,
    powered: true,
    style: 'loco',
  });
  bogieRear.group.position.set(0, 0, -6.2);
  group.add(bogieFront.group, bogieRear.group);

  const b = new MeshBatcher();

  // --- A. Heavy underframe deck sill, anti-climbers, angled V-pilot snowplow & belly fuel tank ---
  b.addBox(pal.underframe, 3.12, 0.28, deckLen, 0, deckY, 0);
  // Safety-yellow/red side-sill accent stripe & reflector strip tabs
  for (const s of [-1, 1]) {
    b.addBox(pal.locoStripe, 0.03, 0.13, deckLen - 0.1, s * 1.565, deckY + 0.02, 0);
    for (let rz = -9.6; rz <= 9.6; rz += 1.6) {
      b.addBox(pal.safety, 0.018, 0.055, 0.28, s * 1.582, deckY - 0.07, rz);
    }
    // Non-slip dark walkway deck tread plates
    b.addBox(pal.grime, 0.56, 0.025, deckLen - 0.4, s * 1.25, deckY + 0.15, 0);
  }

  // Front & rear ribbed anti-climber bumper decks + angled V-pilot snowplow (front) & flat pilot (rear)
  for (const ez of [-1, 1] as const) {
    const zEnd = ez * halfDeck;
    b.addBox(pal.underframe, 3.14, 0.34, 0.34, 0, deckY - 0.02, zEnd + ez * 0.14);
    b.addBox(pal.safety, 3.16, 0.07, 0.06, 0, deckY + 0.09, zEnd + ez * 0.30);
    // Pilot apron skirt dropping down toward railhead
    if (ez === 1) {
      for (const s of [-1, 1]) {
        b.pushTransform([s * 0.72, 0.68, zEnd + 0.28], [0.22, -s * 0.30, 0]);
        b.addBox(pal.underframe, 1.54, 0.88, 0.14);
        // Subtle hazard yellow chevrons on plow face
        b.addBox(pal.safety, 1.48, 0.09, 0.03, 0, 0.24, 0.075);
        b.addBox(pal.safety, 1.38, 0.09, 0.03, 0, -0.02, 0.075);
        b.popMatrix();
      }
      // Plow center ridge gusset
      b.pushTransform([0, 0.66, zEnd + 0.50], [0.22, 0, 0]);
      b.addBox(pal.underframe, 0.18, 0.88, 0.18);
      b.popMatrix();
    } else {
      b.addBox(pal.underframe, 2.74, 0.84, 0.14, 0, 0.72, zEnd - 0.18);
      b.addBox(pal.safety, 2.66, 0.08, 0.03, 0, 0.96, zEnd - 0.255);
    }
    // Twin corner recessed stairwells (4 steps each!)
    for (const s of [-1, 1]) {
      const sx = s * 1.24;
      for (let st = 0; st < 4; st++) {
        b.addBox(pal.grime, 0.56, 0.045, 0.26, sx, 0.44 + st * 0.29, zEnd - ez * (0.28 + st * 0.18));
        b.addBox(pal.safety, 0.56, 0.022, 0.03, sx, 0.46 + st * 0.29, zEnd - ez * (0.16 + st * 0.18));
      }
      b.addBox(pal.underframe, 0.06, 1.12, 0.92, s * 1.52, 0.92, zEnd - ez * 0.48);
    }
    // Pedestal ditch lights mounted on front porch deck
    if (ez === 1) {
      for (const s of [-0.76, 0.76]) {
        b.addBox(pal.underframe, 0.20, 0.34, 0.20, s, deckY + 0.30, zEnd - 0.08);
        b.pushTransform([s, deckY + 0.36, zEnd + 0.03], [Math.PI * 0.5, 0, 0]);
        b.addCylinder(pal.headlight, 0.085, 0.085, 0.04, 12);
        b.popMatrix();
      }
    }
    addCoupler(b, zEnd + ez * 0.24, ez, 'aar', pal, TRAIN_COUPLER_Y);
  }

  // Massive chamfered 18,000 L belly diesel fuel tank + twin air reservoirs
  const tankProf: Array<[number, number]> = [
    [-0.98, 0.32],
    [0.98, 0.32],
    [1.30, 0.64],
    [1.30, 1.42],
    [-1.30, 1.42],
    [-1.30, 0.64],
  ];
  addExtrudedZ(b, pal.underframe, tankProf, -3.55, 3.55, { smoothSides: false });
  for (const s of [-1, 1]) {
    // Filler cap + sight gauge
    b.addCylinder(pal.safety, 0.11, 0.11, 0.10, 10, s * 1.32, 1.08, 2.4);
    b.addBox(pal.grime, 0.06, 0.44, 0.14, s * 1.32, 0.88, 1.6);
    // Twin cylindrical main air reservoirs above fuel tank shoulders
    b.pushTransform([s * 1.18, 1.30, -0.4], [Math.PI * 0.5, 0, 0]);
    b.addCylinder(pal.bogie, 0.22, 0.22, 3.2, 12);
    b.popMatrix();
  }
  // Under-cab battery box
  b.addBox(pal.grime, 2.30, 0.46, 1.65, 0, 1.18, 9.0);

  // --- B. Iconic angular beveled North American wide-cab short nose (z = 7.45..9.35) ---
  const noseProf: Array<[number, number]> = [
    [-1.44, deckY + 0.14],
    [1.44, deckY + 0.14],
    [1.44, 3.04],
    [1.18, 3.24],
    [-1.18, 3.24],
    [-1.44, 3.04],
  ];
  addExtrudedZ(b, pal.locoNose, noseProf, 7.42, 9.08, { capEnd: false });
  // Tapered angled nose front cap (z = 9.08..9.48)
  const noseFrontProf: Array<[number, number]> = [
    [-1.18, deckY + 0.14],
    [1.18, deckY + 0.14],
    [1.18, 2.98],
    [0.92, 3.16],
    [-0.92, 3.16],
    [-1.18, 2.98],
  ];
  addExtrudedZ(b, pal.locoNose, noseFrontProf, 9.08, 9.48);
  // Subtle angled nose front nose-door & recessed dual headlight bezel (door sits cleanly in front of nose stripe!)
  b.addBox(pal.grime, 0.56, 1.24, 0.04, 0.46, 2.34, 9.505);
  b.addBox(pal.safety, 0.08, 0.18, 0.05, 0.24, 2.36, 9.525);
  // Horizontal red/navy livery nose stripe + nose hazard wings
  b.addBox(pal.locoStripe, 2.40, 0.26, 0.04, 0, 2.28, 9.488);
  for (const s of [-1, 1]) {
    b.addBox(pal.locoStripe, 0.04, 0.26, 1.72, s * 1.445, 2.28, 8.26);
    // Front anti-glare flat black top slope hood ahead of windshields
    b.pushTransform([0, 3.24, 8.32], [0.06, 0, 0]);
    b.addBox(pal.grime, 2.26, 0.03, 1.56);
    b.popMatrix();
  }
  // Dual nose headlights (vertical pair)
  b.addBox(pal.underframe, 0.26, 0.48, 0.10, -0.34, 2.66, 9.48);
  for (const hy of [2.56, 2.76]) {
    b.pushTransform([-0.34, hy, 9.53], [Math.PI * 0.5, 0, 0]);
    b.addCylinder(pal.headlight, 0.082, 0.082, 0.03, 12);
    b.popMatrix();
  }

  // --- C. Wide-cab crew compartment (z = 4.95..7.55) with sloped twin-pane windshields & numberboards ---
  const cabProf: Array<[number, number]> = [
    [-1.50, deckY + 0.14],
    [1.50, deckY + 0.14],
    [1.50, 4.18],
    [1.14, 4.56],
    [-1.14, 4.56],
    [-1.50, 4.18],
  ];
  addExtrudedZ(b, pal.locoBody, cabProf, 4.95, 7.22, { capEnd: true });
  // Lower cab-front face extending out to meet nose at z = 7.56
  const cabLowProf: Array<[number, number]> = [
    [-1.48, deckY + 0.14],
    [1.48, deckY + 0.14],
    [1.48, 3.22],
    [-1.48, 3.22],
  ];
  addExtrudedZ(b, pal.locoBody, cabLowProf, 7.18, 7.56);
  // Sloped windshield brow wedge (z = 7.56 at y = 3.22 -> z = 7.20 at y = 4.30)
  const wSlopeN = v3(0, 0.36, 1.08).normalize();
  const wSlopeV = v3(0, 1.08, -0.36).normalize();
  const wSlopeU = v3(1, 0, 0);
  addQuadFacing(
    b,
    pal.locoBody,
    v3(-1.46, 3.20, 7.56),
    v3(1.46, 3.20, 7.56),
    v3(1.18, 4.34, 7.18),
    v3(-1.18, 4.34, 7.18),
    wSlopeN
  );
  // Side triangular cheeks closing sloped windshield brow
  for (const s of [-1, 1] as const) {
    addQuadFacing(
      b,
      pal.locoBody,
      v3(s * 1.48, 3.20, 7.56),
      v3(s * 1.48, 3.20, 7.20),
      v3(s * 1.48, 4.18, 7.20),
      v3(s * 1.18, 4.34, 7.18),
      v3(s, 0.08, 0.25)
    );
    // Cab side livery stripe
    b.addBox(pal.locoStripe, 0.03, 0.26, 2.52, s * 1.505, 2.28, 6.22);
    // Twin wide beveled side cab sliding windows + rain drip visor + tubular side mirror!
    addBeveledTrainWindow(
      b,
      v3(s * 1.50, 3.68, 6.18),
      v3(0, 0, -s),
      v3(0, 1, 0),
      v3(s, 0, 0),
      1.64,
      0.74,
      {
        cornerR: 0.09,
        bezelMat: pal.stainless,
        glassMat: pal.glass,
        splitBar: true,
        shattered: wrecked && rng() < 0.35,
      }
    );
    b.addBox(pal.underframe, 0.14, 0.04, 1.82, s * 1.56, 4.10, 6.18);
    // Angled rear-view mirror & stalk
    b.addTube('train_rail_steel', [v3(s * 1.50, 3.84, 7.10), v3(s * 1.72, 3.84, 7.18), v3(s * 1.72, 3.52, 7.18), v3(s * 1.50, 3.52, 7.10)], 0.014, 5, true, true);
    b.addBox(pal.underframe, 0.14, 0.34, 0.05, s * 1.74, 3.68, 7.18);
    // Subtle front-corner cab rear access door on back bulkhead
    b.addBox(pal.grime, 0.56, 1.88, 0.05, s * 1.18, 2.74, 4.94);
    b.addBox(pal.glass, 0.30, 0.52, 0.06, s * 1.18, 3.24, 4.93);
  }
  // Twin iconic flat sloped split front windshields + articulated wipers!
  for (const s of [-1, 1] as const) {
    const wc = v3(s * 0.62, 3.74, 7.39);
    addBeveledTrainWindow(b, wc, wSlopeU, wSlopeV, wSlopeN, 1.06, 0.72, {
      cornerR: 0.09,
      bezelMat: pal.underframe,
      gasketMat: 'train_rubber',
      glassMat: pal.glass,
      shattered: wrecked && s === 1 && rng() < 0.55,
      depth: 0.032,
    });
    // Parked wiper blade resting along lower windshield bezel
    const wp = v3(s * 0.28, 3.38, 7.53);
    const wt = v3(s * 0.94, 3.52, 7.49);
    b.addTube('train_rubber', [wp, wt], 0.014, 5, true, true);
  }
  // Cab brow dual headlight pod + twin illuminated angled numberboards + brow sun-visor
  b.addBox(pal.locoBody, 2.44, 0.28, 0.38, 0, 4.44, 7.22);
  b.addBox(pal.underframe, 0.52, 0.24, 0.08, 0, 4.44, 7.40);
  for (const hx of [-0.12, 0.12]) {
    b.pushTransform([hx, 4.44, 7.44], [Math.PI * 0.5, 0, 0]);
    b.addCylinder(pal.headlight, 0.075, 0.075, 0.03, 10);
    b.popMatrix();
  }
  for (const s of [-1, 1]) {
    b.addBox(pal.underframe, 0.64, 0.22, 0.07, s * 0.72, 4.44, 7.39);
    b.addBox(pal.amber, 0.54, 0.13, 0.04, s * 0.72, 4.44, 7.42);
    // Stylized numberbar blocks
    for (let k = -1.5; k <= 1.5; k += 1) {
      b.addBox(pal.underframe, 0.06, 0.09, 0.02, s * 0.72 + k * 0.12, 4.44, 7.44);
    }
  }
  // Cab roof HVAC pod, amber warning beacon, GPS/PTC antenna mast, & 3-chime Nathan K3LA air horn!
  b.addBox(pal.roof, 1.18, 0.24, 1.24, 0, 4.68, 5.95);
  b.addBox(pal.grime, 0.96, 0.06, 0.42, 0, 4.81, 5.75);
  b.addCylinder(pal.amber, 0.085, 0.10, 0.16, 10, 0, 4.64, 6.85);
  b.addBox(pal.roof, 0.42, 0.10, 0.68, 0, 4.61, 4.15);
  for (const [hx, hz, dir, len] of [
    [-0.14, 4.25, 1, 0.42],
    [0.0, 4.20, 1, 0.34],
    [0.14, 4.08, -1, 0.38],
  ] as const) {
    b.pushTransform([hx, 4.74, hz], [dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, 0, 0]);
    b.addCylinder(pal.grime, 0.072, 0.022, len, 10);
    b.popMatrix();
  }
  b.addCylinder('train_rail_steel', 0.014, 0.020, 0.56, 6, 0.52, 4.84, 6.45);

  // --- D. Narrow long hood engine room (z = -9.65..4.95) with dynamic-brake blister & engine louver doors ---
  const hoodProf: Array<[number, number]> = [
    [-0.98, deckY + 0.14],
    [0.98, deckY + 0.14],
    [0.98, 4.16],
    [0.72, 4.46],
    [-0.72, 4.46],
    [-0.98, 4.16],
  ];
  addExtrudedZ(b, pal.locoHood, hoodProf, -9.65, 4.95);
  // Roof walkway center grime stripe
  b.addBox(pal.grime, 1.32, 0.03, 14.3, 0, 4.47, -2.35);
  // Dynamic-brake blister bulge + louvered cooling grids (z = 1.6..4.7)
  b.addBox(pal.locoHood, 2.38, 0.92, 3.05, 0, 3.84, 3.15);
  // Exhaust silencer stack + dark soot ring
  b.addBox(pal.grime, 0.72, 0.30, 1.38, 0, 4.58, 0.85);
  b.addBox('interior_void', 0.48, 0.08, 1.06, 0, 4.72, 0.85);
  // 11 pairs of recessed vertical engine-room louver doors + dynamic-brake grids + long hood livery stripe
  for (const s of [-1, 1]) {
    b.addBox(pal.locoStripe, 0.03, 0.24, 14.4, s * 0.988, 2.28, -2.35);
    b.addBox(pal.underframe, 0.06, 0.62, 2.48, s * 1.20, 3.84, 3.15);
    for (let i = 0; i < 11; i++) {
      const lz = lerp(2.0, 4.3, i / 10);
      b.addBox(pal.grime, 0.08, 0.56, 0.05, s * 1.21, 3.84, lz);
    }
    for (let d = 0; d < 12; d++) {
      const dz = lerp(-8.8, 4.0, d / 11);
      b.addBox(pal.grime, 0.035, 1.88, 0.88, s * 0.985, 2.98, dz);
      b.addBox(pal.locoHood, 0.042, 1.78, 0.78, s * 0.988, 2.98, dz);
      // Recessed upper intake louver grille bars
      if (d < 9) {
        b.addBox(pal.underframe, 0.05, 0.36, 0.60, s * 0.992, 3.56, dz);
      }
      b.addBox('train_rail_steel', 0.055, 0.16, 0.04, s * 0.996, 2.52, dz + 0.26);
    }
  }

  // --- E. Iconic flared 3-tier rear radiator wings (z = -9.45..-4.25) + 3 sunken 6-blade roof cooling fans! ---
  const radProf: Array<[number, number]> = [
    [-0.98, 3.32],
    [0.98, 3.32],
    [1.48, 3.72],
    [1.48, 4.24],
    [1.16, 4.46],
    [-1.16, 4.46],
    [-1.48, 4.24],
    [-1.48, 3.72],
  ];
  addExtrudedZ(b, pal.locoHood, radProf, -9.42, -4.35);
  for (const s of [-1, 1]) {
    b.addBox(pal.underframe, 0.06, 0.44, 4.65, s * 1.49, 3.98, -6.88);
    for (let i = 0; i < 18; i++) {
      const rz = lerp(-9.05, -4.72, i / 17);
      b.addBox(pal.grime, 0.08, 0.40, 0.05, s * 1.50, 3.98, rz);
    }
  }
  // 3 sunken cylindrical roof cooling fan shrouds with 6-blade rotors inside!
  for (const fz of [-8.35, -6.85, -5.35, 3.15]) {
    const isQ = fz > 0;
    const r = isQ ? 0.56 : 0.64;
    const fy = 4.50;
    b.pushTransform([0, fy, fz]);
    b.addTorus(pal.grime, r, 0.055, 18, 6);
    b.addCylinder('interior_void', r - 0.03, r - 0.03, 0.06, 16, 0, -0.02, 0);
    b.addCylinder(pal.bogie, 0.14, 0.16, 0.10, 10, 0, 0.01, 0);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + fz;
      b.pushTransform([Math.cos(a) * r * 0.48, 0.01, Math.sin(a) * r * 0.48], [0.22, -a, 0]);
      b.addBox(pal.grime, r * 0.72, 0.02, 0.14);
      b.popMatrix();
    }
    b.popMatrix();
  }
  // Rear backup dual headlight + numberboard + vertical ladder
  b.addBox(pal.underframe, 0.28, 0.48, 0.08, 0, 3.98, -9.66);
  for (const hy of [3.88, 4.08]) {
    b.pushTransform([0, hy, -9.71], [Math.PI * 0.5, 0, 0]);
    b.addCylinder(pal.headlight, 0.078, 0.078, 0.03, 10);
    b.popMatrix();
  }
  addLadder(b, pal.safety, v3(-0.62, deckY + 0.14, -9.65), v3(1, 0, 0), v3(0, 0, -1), 0.40, 2.55);

  // --- F. Continuous safety-yellow tubular walkways & stanchion handrails ---
  for (const s of [-1, 1]) {
    const rx = s * 1.49;
    const ry = deckY + 0.14;
    addHandrailRun(b, pal.safety, v3(rx, ry, -10.35), v3(rx, ry, 4.92), 1.06, 1.45, true);
    addHandrailRun(b, pal.safety, v3(rx, ry, 7.55), v3(rx, ry, 10.35), 1.06, 1.35, true);
    // Front & rear porch end handrails (leaving center crossover walkway open!)
    for (const ez of [-1, 1] as const) {
      addHandrailRun(b, pal.safety, v3(rx, ry, ez * 10.42), v3(s * 0.44, ry, ez * 10.42), 1.06, 0.95, true);
    }
  }
  // Crossover safety chains spanning front & rear end gates
  for (const ez of [-1, 1] as const) {
    b.addTube(pal.safety, [v3(-0.44, deckY + 1.12, ez * 10.42), v3(0, deckY + 0.96, ez * 10.46), v3(0.44, deckY + 1.12, ez * 10.42)], 0.015, 5, true, true);
  }

  // Weathering rust/grime & apocalyptic overgrowth
  addWeatheringPatches(b, 0.98, deckY + 0.15, 3.35, -9.4, 4.8, pal, damage.seed + 11, 14);
  addWeatheringPatches(b, 1.50, deckY + 0.15, 2.75, 5.0, 9.0, pal, damage.seed + 22, 6);
  addOvergrowthOnCar(b, 1.02, deckY + 0.14, 4.46, -9.4, 7.1, pal, damage.seed + 33);

  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'diesel-loco',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.12,
      height: 4.84,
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
 * 2. Urban Metro / Commuter Electric Railcar (NYC R160 / Modern Subway EMU-inspired).
 *    20.2 m long, 3.00 m wide, 3.78 m tall, Bo-Bo 4-axle, articulated bi-parting sliding doors,
 *    visible interior benches & stanchion poles, and articulated single-arm roof Z-pantograph!
 */
export function buildSubwayEmu(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const variant = opts.variant ?? 'city';
  const damage = opts.damage ?? DEFAULT_DAMAGE;
  const condition = resolveTrainCondition(variant, damage, opts.condition);
  const pal = getTrainPalette(variant, condition, opts.liveryIndex ?? 0, opts.lightsOn);
  const rng = createRng(damage.seed + 202 + (opts.carIndex ?? 0) * 37);
  const wrecked = condition === 'wrecked';
  const abandoned = condition === 'abandoned';
  const openAmt = opts.doorOpen ?? (wrecked ? 0.85 : abandoned ? 0.35 : 0.0);
  const pantoLift = opts.pantograph ?? (wrecked ? 0.28 : abandoned ? 0.55 : 0.92);

  const bodyLen = 19.0; // z in [-9.5, +9.5]
  const totalLen = 20.2;
  const halfW = 1.50;
  const floorY = 1.12;
  const eaveY = 3.38;
  const roofY = 3.74;
  const wheelR = 0.44;

  const group = new THREE.Group();
  group.name = `Train_SubwayEMU_${variant}${opts.carIndex !== undefined ? `_${opts.carIndex}` : ''}`;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = `${group.name}_Body`;
  group.add(bodyRoot);

  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 2.25, pal, powered: true, style: 'passenger' });
  bogieFront.group.position.set(0, 0, 6.25);
  if (opts.detachFrontBogie) {
    bogieFront.group.position.set(-2.1, -0.04, 7.2);
    bogieFront.group.rotation.set(0.08, -0.45, -0.12);
  }
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 2.25, pal, powered: true, style: 'passenger' });
  bogieRear.group.position.set(0, 0, -6.25);
  group.add(bogieFront.group, bogieRear.group);

  const b = new MeshBatcher();

  // Floor chassis slab & continuous smooth arched roof shell (so doorway openings show true walkable interior!)
  const skirtProf: Array<[number, number]> = [
    [-halfW * 0.88, 0.88],
    [halfW * 0.88, 0.88],
    [halfW * 0.96, 1.04],
    [halfW, floorY + 0.08],
    [-halfW, floorY + 0.08],
    [-halfW * 0.96, 1.04],
  ];
  addExtrudedZ(b, pal.underframe, skirtProf, -9.45, 9.45);
  // Interior non-slip floor
  b.addBox(pal.grime, halfW * 1.88, 0.05, 18.4, 0, floorY + 0.08, 0);

  // Smooth arched roof canopy shell (continuous across entire length!)
  const roofProf: Array<[number, number]> = [[-halfW, eaveY - 0.16], [halfW, eaveY - 0.16]];
  for (let i = 0; i <= 10; i++) {
    const a = lerp(0, Math.PI, i / 10);
    roofProf.push([Math.cos(a) * halfW, eaveY - 0.16 + Math.sin(a) * (roofY - (eaveY - 0.16))]);
  }
  addExtrudedZ(b, pal.roof, roofProf, -9.48, 9.48, { smoothSides: true });
  // Interior ceiling panel
  b.addBox('air_alu_panel', halfW * 1.86, 0.06, 18.4, 0, eaveY - 0.18, 0);

  // 4 pairs of wide bi-parting doorway openings centered at z = -6.75, -2.25, +2.25, +6.75 (each 1.38 m wide)
  const doorCenters = [-6.75, -2.25, 2.25, 6.75];
  const doorW = 1.38;
  const doorTopY = 3.06;
  // Solid wall segments between doorway openings (and header transom lintel above every doorway)
  const wallSpans: Array<[number, number]> = [
    [-9.45, doorCenters[0] - doorW * 0.5],
    [doorCenters[0] + doorW * 0.5, doorCenters[1] - doorW * 0.5],
    [doorCenters[1] + doorW * 0.5, doorCenters[2] - doorW * 0.5],
    [doorCenters[2] + doorW * 0.5, doorCenters[3] - doorW * 0.5],
    [doorCenters[3] + doorW * 0.5, 9.45],
  ];
  const wallT = 0.12;
  for (const s of [-1, 1] as const) {
    // Upper header lintel above all doors/windows
    b.addBox(pal.stainless, wallT, eaveY - doorTopY - 0.14, bodyLen - 0.1, s * (halfW - wallT * 0.5), (eaveY - 0.14 + doorTopY) * 0.5, 0);
    // Upper roofline transit-color accent stripe
    b.addBox(pal.metroStripe, 0.025, 0.14, bodyLen - 0.2, s * (halfW + 0.008), 3.16, 0);
    // Solid wall piers between doorways + windows + corrugated stainless lower fluting!
    for (const [za, zb] of wallSpans) {
      const sl = zb - za;
      const zm = (za + zb) * 0.5;
      b.addBox(pal.stainless, wallT, doorTopY - floorY - 0.06, sl, s * (halfW - wallT * 0.5), (doorTopY + floorY + 0.06) * 0.5, zm);
      // Lower bold transit-line color stripe
      b.addBox(pal.metroStripe, 0.024, 0.28, sl - 0.02, s * (halfW + 0.008), 1.88, zm);
      // Horizontal brushed stainless fluting ribs along lower body skirt
      for (let fy = 1.28; fy <= 1.68; fy += 0.09) {
        b.addBox(pal.stainless, 0.024, 0.032, sl - 0.04, s * (halfW + 0.006), fy, zm);
      }
      // Wide recessed rounded commuter window on each middle bay (and smaller bay on ends)
      if (sl > 2.4) {
        addBeveledTrainWindow(
          b,
          v3(s * halfW, 2.48, zm),
          v3(0, 0, -s),
          v3(0, 1, 0),
          v3(s, 0, 0),
          2.25,
          0.96,
          {
            cornerR: 0.14,
            bezelMat: pal.underframe,
            glassMat: pal.glass,
            splitBar: true,
            shattered: (wrecked && rng() < 0.38) || (abandoned && rng() < 0.14),
          }
        );
        // Interior longitudinal fiberglass commuter bench right behind window bay!
        b.addBox(pal.seat, 0.46, 0.10, sl - 0.25, s * (halfW - 0.34), floorY + 0.48, zm);
        b.addBox(pal.seat, 0.09, 0.48, sl - 0.25, s * (halfW - 0.15), floorY + 0.74, zm);
        // Overhead stainless grab-rail bar + hanging loop straps
        b.addTube('train_rail_steel', [v3(s * 0.62, floorY + 1.86, za), v3(s * 0.62, floorY + 1.86, zb)], 0.016, 6, true, true);
      } else {
        addBeveledTrainWindow(
          b,
          v3(s * halfW, 2.48, zm),
          v3(0, 0, -s),
          v3(0, 1, 0),
          v3(s, 0, 0),
          1.25,
          0.92,
          {
            cornerR: 0.12,
            bezelMat: pal.underframe,
            glassMat: pal.glass,
            shattered: wrecked && rng() < 0.25,
          }
        );
      }
    }
    // Interior vertical stainless stanchion poles framing doorways
    for (const dz of doorCenters) {
      b.addCylinder('train_rail_steel', 0.018, 0.018, eaveY - floorY - 0.24, 6, s * 0.72, (eaveY + floorY) * 0.5 - 0.06, dz + 0.85);
      // Yellow safety threshold strip along open doorway sill
      b.addBox(pal.safety, 0.16, 0.03, doorW - 0.04, s * (halfW - 0.08), floorY + 0.11, dz);
    }
  }

  // Separate articulated bi-parting sliding metro door leaves (16 individual movable leaves!)
  const doors: BuiltTrainCar['doors'] = [];
  for (let si = 0; si < 2; si++) {
    const s = si === 0 ? 1 : -1;
    for (let di = 0; di < doorCenters.length; di++) {
      const dz = doorCenters[di];
      const thisOpen =
        opts.doorOpen !== undefined
          ? openAmt
          : wrecked
            ? di === 1 || di === 2
              ? 0.96
              : rng() < 0.65
                ? lerp(0.2, 0.92, rng())
                : 0.0
            : abandoned
              ? rng() < 0.45
                ? lerp(0.15, 0.7, rng())
                : 0.0
              : 0.0;
      for (const leaf of [-1, 1] as const) {
        const db = new MeshBatcher();
        const lw = doorW * 0.49;
        const lh = doorTopY - floorY - 0.08;
        db.addBox(pal.stainless, 0.065, lh, lw, 0, lh * 0.5, 0);
        db.addBox('train_rubber', 0.072, lh, 0.035, 0, lh * 0.5, -leaf * (lw * 0.48));
        db.addBox(pal.metroStripe, 0.072, 0.26, lw - 0.02, 0, 0.76, 0);
        addBeveledTrainWindow(
          db,
          v3(s * 0.034, lh * 0.68, 0),
          v3(0, 0, -s),
          v3(0, 1, 0),
          v3(s, 0, 0),
          lw * 0.64,
          0.92,
          { cornerR: 0.09, bezelMat: pal.underframe, glassMat: pal.glass, depth: 0.018 }
        );
        const leafNode = db.build(`Door_${si === 0 ? 'L' : 'R'}${di}_${leaf < 0 ? 'A' : 'B'}`, mats);
        const restZ = dz + leaf * (lw * 0.5 + 0.005);
        const travel = lw * 0.88;
        leafNode.position.set(s * (halfW - 0.055), floorY + 0.09, restZ + leaf * travel * thisOpen);
        // Slightly crooked derailed door leaf on a couple wrecked doors
        if (wrecked && thisOpen > 0.4 && rng() < 0.22) {
          leafNode.rotation.z = s * 0.09;
          leafNode.rotation.x = leaf * 0.06;
        }
        bodyRoot.add(leafNode);
        doors.push({ node: leafNode, restX: s * (halfW - 0.055), restZ, slideAxis: 'z', dir: leaf, travel });
      }
    }
  }

  // Sculpted front cab fiberglass mask (+Z) with dark wrap-around visor, 3-pane windshield, LED sign & Scharfenberg coupler
  const frontMaskProf = streamlinedBodyProfile(halfW - 0.01, 0.88, 1.95, eaveY, roofY - 0.02);
  addExtrudedZ(b, pal.stainless, frontMaskProf, 9.42, 9.66, { smoothSides: true });
  b.addBox(pal.underframe, 2.74, 2.02, 0.08, 0, 2.48, 9.66);
  // LED destination header sign bar
  b.addBox(pal.amber, 1.38, 0.20, 0.05, 0, 3.24, 9.70);
  // 3-pane front cab windshield (left + center emergency door + right) + wiper
  for (const [wx, ww] of [
    [-0.86, 0.86],
    [0.0, 0.58],
    [0.86, 0.86],
  ] as const) {
    addBeveledTrainWindow(b, v3(wx, 2.58, 9.70), v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), ww, 0.88, {
      cornerR: 0.10,
      bezelMat: pal.stainless,
      glassMat: pal.glass,
      shattered: wrecked && wx > 0 && rng() < 0.45,
      depth: 0.024,
    });
  }
  b.addTube('train_rubber', [v3(0.62, 2.18, 9.74), v3(1.16, 2.34, 9.74)], 0.013, 5, true, true);
  // Dual rectangular headlights + red marker tail lamps + transit-color bumper fascia
  b.addBox(pal.metroStripe, 2.68, 0.34, 0.08, 0, 1.38, 9.68);
  for (const s of [-1, 1]) {
    b.addBox(pal.headlight, 0.26, 0.14, 0.05, s * 0.96, 1.72, 9.71);
    b.addBox(pal.taillight, 0.14, 0.14, 0.05, s * 1.20, 1.72, 9.71);
    b.addBox(pal.underframe, 0.52, 0.24, 0.18, s * 1.02, 0.96, 9.70);
  }
  addCoupler(b, 9.60, 1, 'scharfenberg', pal, 0.72);

  // Rear end bulkhead (-Z) with pleated rubber accordion gangway diaphragm + end door + Scharfenberg coupler
  addExtrudedZ(b, pal.stainless, frontMaskProf, -9.62, -9.42, { smoothSides: true });
  b.addBox(pal.grime, 0.96, 2.02, 0.06, 0, 2.18, -9.62);
  b.addBox(pal.glass, 0.50, 0.84, 0.07, 0, 2.52, -9.63);
  for (let p = 0; p < 5; p++) {
    const pz = -9.66 - p * 0.075;
    const infl = p % 2 === 0 ? 0.05 : 0.0;
    b.addBox('train_rubber', 1.48 + infl, 2.24 + infl, 0.06, 0, 2.18, pz);
  }
  for (const s of [-1, 1]) {
    b.addBox(pal.taillight, 0.16, 0.12, 0.05, s * 1.12, 3.02, -9.63);
  }
  addCoupler(b, -9.60, -1, 'scharfenberg', pal, 0.72);

  // Twin contoured roof HVAC pods + resistor grid box + underframe traction boxes
  for (const hz of [-4.6, 4.6]) {
    b.addBox(pal.grime, 1.88, 0.28, 3.65, 0, roofY + 0.10, hz);
    b.addBox(pal.roof, 1.76, 0.08, 3.45, 0, roofY + 0.26, hz);
    for (const s of [-0.72, 0.72]) {
      b.addBox(pal.underframe, 0.06, 0.14, 3.1, s * 1.32, roofY + 0.10, hz);
    }
  }
  b.addBox(pal.underframe, 2.38, 0.54, 4.2, 0, 0.66, 0.0);
  b.addBox(pal.grime, 2.22, 0.44, 2.4, 0, 0.68, 3.5);
  b.addBox(pal.grime, 2.22, 0.44, 2.4, 0, 0.68, -3.5);

  // Articulated single-arm Z-pantograph (separate named node for raising/lowering!)
  const pb = new MeshBatcher();
  pb.addBox(pal.underframe, 1.12, 0.08, 1.32, 0, 0.14, 0);
  for (const [ix, iz] of [
    [-0.48, -0.52],
    [0.48, -0.52],
    [0.0, 0.54],
  ] as const) {
    pb.addCylinder('train_ceramic', 0.075, 0.09, 0.14, 8, ix, 0.07, iz);
  }
  const hMid = lerp(0.18, 0.86, pantoLift);
  const hTop = lerp(0.30, 1.56, pantoLift);
  const zKnee = lerp(-1.18, -0.78, pantoLift);
  const lowerArm = [v3(0, 0.20, 0.42), v3(0, hMid, zKnee)];
  pb.addTube(pal.safetyRed, lowerArm, 0.036, 7, true, true);
  for (const s of [-0.18, 0.18]) {
    pb.addTube(pal.stainless, [v3(s, hMid, zKnee), v3(s, hTop, 0.08)], 0.022, 6, true, true);
  }
  // Balanced twin-strip carbon collector head with curved end horns
  for (const dz of [-0.10, 0.10]) {
    pb.addTube(
      'train_coal',
      [v3(-0.92, hTop - 0.12, 0.08 + dz), v3(-0.72, hTop, 0.08 + dz), v3(0.72, hTop, 0.08 + dz), v3(0.92, hTop - 0.12, 0.08 + dz)],
      0.018,
      5,
      true,
      true
    );
  }
  const pantoNode = pb.build('Pantograph_0', mats);
  pantoNode.position.set(0, roofY, 0.0);
  if (wrecked) {
    pantoNode.rotation.z = (rng() - 0.5) * 0.28;
    pantoNode.rotation.y = (rng() - 0.5) * 0.22;
  }
  bodyRoot.add(pantoNode);

  for (const [za, zb] of [
    [-9.2, -7.6],
    [-5.8, -3.1],
    [-1.4, 1.4],
    [3.1, 5.8],
    [7.6, 9.2],
  ] as const) {
    addWeatheringPatches(b, halfW, floorY + 0.08, 1.88, za, zb, pal, damage.seed + 44 + za * 3, 3);
  }
  addOvergrowthOnCar(b, halfW, floorY, roofY, -9.2, 9.2, pal, damage.seed + 55);

  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  if (opts.racePortal) {
    group.userData.tunnelPortal = {
      id: `subway_portal_${damage.seed}_${opts.carIndex ?? 0}`,
      ship: group.name,
      kind: 'tunnel' as const,
      entry: [2.8, floorY + 0.12, 2.25] as [number, number, number],
      center: [0, floorY + 0.12, 2.25] as [number, number, number],
      exit: [-2.8, floorY + 0.12, 2.25] as [number, number, number],
      width: 1.4,
      height: 1.9,
    };
  }

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'subway-emu',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.0,
      height: roofY + 0.32,
      wheelRadius: wheelR,
      gauge: TRAIN_GAUGE,
      couplers: { front: [0, 0.72, totalLen * 0.5], rear: [0, 0.72, -totalLen * 0.5] },
    },
    [bogieFront.group, bogieRear.group],
    [...bogieFront.axles, ...bogieRear.axles],
    doors,
    [pantoNode]
  );
}

/**
 * 3. Intercity Mainline Streamlined Passenger Coach (Amfleet / Eurofima-inspired).
 *    24.4 m long, 3.06 m wide, 4.08 m tall, Bo-Bo 4-axle, fluted stainless body, 9 window pairs,
 *    4 articulated sliding vestibule doors, pleated accordion gangways, & optional mid-car drive-through breach!
 */
export function buildPassengerCoach(mats: MaterialLibrary, opts: TrainOptions = {}): BuiltTrainCar {
  const variant = opts.variant ?? 'forest';
  const damage = opts.damage ?? DEFAULT_DAMAGE;
  const condition = resolveTrainCondition(variant, damage, opts.condition);
  const pal = getTrainPalette(variant, condition, opts.liveryIndex ?? 0, opts.lightsOn);
  const rng = createRng(damage.seed + 303 + (opts.carIndex ?? 0) * 41);
  const wrecked = condition === 'wrecked';
  const abandoned = condition === 'abandoned';
  const hasBreach = opts.racePortal ?? false;

  const bodyLen = 23.0; // z in [-11.5, +11.5]
  const totalLen = 24.4;
  const halfW = 1.53;
  const floorY = 1.24;
  const eaveY = 3.56;
  const roofY = 4.06;
  const wheelR = 0.46;

  const group = new THREE.Group();
  group.name = `Train_PassengerCoach_${variant}${opts.carIndex !== undefined ? `_${opts.carIndex}` : ''}`;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = `${group.name}_Body`;
  group.add(bodyRoot);

  const bogieFront = buildBogie(mats, { name: 'Bogie_Front', axles: 2, wheelR, wheelbase: 2.55, pal, style: 'passenger' });
  bogieFront.group.position.set(0, 0, 8.2);
  if (opts.detachFrontBogie) {
    bogieFront.group.position.set(2.5, -0.04, 8.8);
    bogieFront.group.rotation.set(0.05, 0.42, 0.14);
  }
  const bogieRear = buildBogie(mats, { name: 'Bogie_Rear', axles: 2, wheelR, wheelbase: 2.55, pal, style: 'passenger' });
  bogieRear.group.position.set(0, 0, -8.2);
  group.add(bogieFront.group, bogieRear.group);

  const b = new MeshBatcher();
  const bodyProf = streamlinedBodyProfile(halfW, 0.96, 2.15, eaveY, roofY);

  // Underframe sill + optional mid-car open breach (z in [-2.0, +2.0]) for drive-through gameplay!
  const breachA = -2.05;
  const breachB = 2.05;
  if (hasBreach) {
    addExtrudedZ(b, pal.coachBody, bodyProf, -11.45, breachA, { smoothSides: true, capMat: pal.grime });
    addExtrudedZ(b, pal.coachBody, bodyProf, breachB, 11.45, { smoothSides: true, capMat: pal.grime });
    // Continuous floor deck + arched roof bridge spanning the open breach + exposed steel frame ribs
    b.addBox(pal.underframe, halfW * 1.88, 0.28, breachB - breachA + 0.1, 0, floorY - 0.12, 0);
    const roofProf: Array<[number, number]> = [[-halfW, eaveY - 0.16], [halfW, eaveY - 0.16]];
    for (let i = 0; i <= 10; i++) {
      const a = lerp(0, Math.PI, i / 10);
      roofProf.push([Math.cos(a) * halfW, eaveY - 0.16 + Math.sin(a) * (roofY - (eaveY - 0.16))]);
    }
    addExtrudedZ(b, pal.roof, roofProf, breachA - 0.05, breachB + 0.05, { smoothSides: true });
    for (const rz of [breachA, breachB]) {
      for (const s of [-1, 1]) {
        b.addBox(pal.rustA, 0.14, eaveY - floorY, 0.12, s * (halfW - 0.07), (eaveY + floorY) * 0.5, rz);
      }
      // Interior 2+2 commuter seats visible on each bulkhead lip
      for (const s of [-1, 1]) {
        for (const sx of [0.64, 1.12]) {
          b.addBox(pal.seat, 0.42, 0.10, 0.44, s * sx, floorY + 0.42, rz + (rz < 0 ? 0.28 : -0.28));
          b.addBox(pal.seat, 0.42, 0.68, 0.10, s * sx, floorY + 0.78, rz + (rz < 0 ? 0.10 : -0.10));
        }
      }
    }
    group.add(
      createBreakableDeckGap(
        mats,
        `coach_breach_${damage.seed}_${opts.carIndex ?? 0}`,
        group.name,
        new THREE.Vector3(0, floorY + 0.05, 0),
        2.5,
        2.8,
        'wood-planks',
        variant === 'arctic' ? 'ocean' : 'desert',
        damage.seed + 311
      )
    );
    group.userData.tunnelPortal = {
      id: `coach_portal_${damage.seed}_${opts.carIndex ?? 0}`,
      ship: group.name,
      kind: 'tunnel' as const,
      entry: [4.2, floorY + 0.05, 0] as [number, number, number],
      center: [0, floorY + 0.05, 0] as [number, number, number],
      exit: [-4.2, floorY + 0.05, 0] as [number, number, number],
      width: 4.0,
      height: 2.2,
    };
  } else {
    addExtrudedZ(b, pal.coachBody, bodyProf, -11.45, 11.45, { smoothSides: true, capMat: pal.grime });
  }

  // Two-tone livery window band, stainless lower fluting ribs, & 9 pairs of large flush beveled passenger windows
  const spans: Array<[number, number]> = hasBreach
    ? [
        [-11.35, breachA - 0.04],
        [breachB + 0.04, 11.35],
      ]
    : [[-11.35, 11.35]];
  for (const s of [-1, 1] as const) {
    for (const [za, zb] of spans) {
      const sl = zb - za;
      const zm = (za + zb) * 0.5;
      b.addBox(pal.coachStripe, 0.022, 0.92, sl, s * (halfW + 0.006), 2.58, zm);
      b.addBox(pal.safety, 0.026, 0.08, sl, s * (halfW + 0.010), 2.02, zm);
      for (let fy = 1.42; fy <= 1.88; fy += 0.095) {
        b.addBox(pal.stainless, 0.024, 0.032, sl, s * (halfW + 0.006), fy, zm);
      }
    }
    const nWin = 9;
    for (let i = 0; i < nWin; i++) {
      const wz = lerp(-8.4, 8.4, i / (nWin - 1));
      if (hasBreach && wz > breachA - 0.9 && wz < breachB + 0.9) continue;
      addBeveledTrainWindow(
        b,
        v3(s * (halfW + 0.014), 2.60, wz),
        v3(0, 0, -s),
        v3(0, 1, 0),
        v3(s, 0, 0),
        1.52,
        0.84,
        {
          cornerR: 0.14,
          bezelMat: pal.stainless,
          glassMat: pal.glass,
          shadeFrac: !wrecked && rng() < 0.35 ? lerp(0.18, 0.58, rng()) : 0,
          shattered: (wrecked && rng() < 0.42) || (abandoned && rng() < 0.16),
        }
      );
    }
  }

  // 4 separate articulated vestibule sliding plug doors (z = ±10.35) + drop steps & grab rails
  const doors: BuiltTrainCar['doors'] = [];
  for (const s of [-1, 1] as const) {
    for (const ez of [-1, 1] as const) {
      const dz = ez * 10.35;
      b.addBox('interior_void', 0.05, 1.98, 0.94, s * (halfW + 0.002), floorY + 1.02, dz);
      const db = new MeshBatcher();
      db.addBox(pal.coachBody, 0.06, 1.96, 0.92, 0, 0.98, 0);
      db.addBox(pal.coachStripe, 0.066, 0.88, 0.90, 0, 1.32, 0);
      addBeveledTrainWindow(db, v3(s * 0.032, 1.36, 0), v3(0, 0, -s), v3(0, 1, 0), v3(s, 0, 0), 0.50, 0.72, {
        cornerR: 0.09,
        bezelMat: pal.underframe,
        glassMat: pal.glass,
        depth: 0.016,
      });
      const dNode = db.build(`Door_${ez > 0 ? 'F' : 'R'}${s > 0 ? 'L' : 'R'}`, mats);
      const open = opts.doorOpen ?? (wrecked && rng() < 0.65 ? lerp(0.25, 0.92, rng()) : abandoned && rng() < 0.3 ? 0.4 : 0);
      const travel = 0.76;
      const dir = (-ez) as 1 | -1;
      dNode.position.set(s * (halfW + 0.032), floorY + 0.04, dz + dir * travel * open);
      bodyRoot.add(dNode);
      doors.push({ node: dNode, restX: s * (halfW + 0.032), restZ: dz, slideAxis: 'z', dir, travel });
      // Yellow safety boarding grab rails & drop step
      for (const gz of [-0.56, 0.56]) {
        b.addTube(pal.safety, [v3(s * (halfW + 0.06), floorY + 0.32, dz + gz), v3(s * (halfW + 0.06), floorY + 1.56, dz + gz)], 0.015, 5, true, true);
      }
      addStirrupStep(b, pal.safety, s * (halfW - 0.14), 0.96, dz, 0.34);
    }
  }

  // Twin pleated rubber accordion end-gangway diaphragms, end marker lamps, & AAR couplers
  for (const ez of [-1, 1] as const) {
    const zFace = ez * 11.45;
    for (let p = 0; p < 6; p++) {
      const pz = zFace + ez * (0.06 + p * 0.075);
      const infl = p % 2 === 0 ? 0.055 : 0.0;
      b.addBox('train_rubber', 1.46 + infl, 2.38 + infl, 0.06, 0, 2.34, pz);
    }
    b.addBox(pal.grime, 0.94, 2.04, 0.06, 0, 2.26, zFace + ez * 0.46);
    b.addBox(pal.glass, 0.46, 0.78, 0.07, 0, 2.62, zFace + ez * 0.48);
    for (const s of [-1, 1]) {
      b.addBox(ez < 0 ? pal.taillight : pal.headlight, 0.14, 0.14, 0.05, s * 1.12, 3.16, zFace + ez * 0.02);
    }
    addCoupler(b, zFace, ez, 'aar', pal, TRAIN_COUPLER_Y);
  }

  // Twin contoured roof HVAC pods + underframe equipment skirts
  for (const hz of [-6.2, 6.2]) {
    b.addBox(pal.grime, 1.94, 0.28, 3.4, 0, roofY + 0.06, hz);
    b.addBox(pal.roof, 1.82, 0.08, 3.15, 0, roofY + 0.22, hz);
  }
  if (!hasBreach) {
    b.addBox(pal.underframe, 2.48, 0.56, 8.8, 0, 0.72, 0);
  }
  b.addBox(pal.grime, 2.34, 0.44, 2.6, 0, 0.74, 4.6);
  b.addBox(pal.grime, 2.34, 0.44, 2.6, 0, 0.74, -4.6);

  addWeatheringPatches(b, halfW, floorY + 0.06, 1.98, -10.8, opts.racePortal ? -1.8 : 10.8, pal, damage.seed + 66, 10);
  if (opts.racePortal) {
    addWeatheringPatches(b, halfW, floorY + 0.06, 1.98, 1.8, 10.8, pal, damage.seed + 67, 8);
  }
  addOvergrowthOnCar(b, halfW, floorY, roofY, -11.2, 11.2, pal, damage.seed + 77);

  bodyRoot.add(b.build(`${group.name}_Mesh`, mats));

  return finalizeTrainCar(
    group,
    bodyRoot,
    {
      trainClass: 'passenger-coach',
      variant,
      condition,
      length: totalLen,
      halfLen: totalLen * 0.5,
      width: 3.06,
      height: roofY + 0.28,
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

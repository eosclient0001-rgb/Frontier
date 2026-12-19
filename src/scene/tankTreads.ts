import * as THREE from 'three';
import { MeshBatcher, v3 } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import type { TankDriveMode } from './types';

export type TrackLinkStyle = 'modern-dual' | 'tiger-wide' | 'ww2-chevron';
export type RoadWheelStyle = 'dish' | 'spoke6' | 'tiger' | 'sherman' | 't34-spider';
export type WheelLateralMode = 'dual' | 'interleaved-outer' | 'interleaved-mid';

export interface RoadWheelSpec {
  /** Longitudinal position (+Z forward, meters). */
  z: number;
  /** Resting wheel axle height above y = 0 ground. */
  y: number;
  /** Outer tire radius (track pitch line sits at y - r; pad adds padThick outward to ground). */
  r: number;
  style: RoadWheelStyle;
  lateralMode?: WheelLateralMode;
}

export interface EndWheelSpec {
  z: number;
  y: number;
  r: number;
  teeth?: number;
}

export interface ReturnRollerSpec {
  z: number;
  y: number;
  r: number;
}

export interface TrackSpec {
  /** Distance from tank centerline to center of each track (meters). */
  trackCenterX: number;
  /** Total track shoe width (meters). */
  trackWidth: number;
  /** Nominal center-to-center pitch between articulated track links (meters). */
  linkPitch: number;
  /** Distance from inner wheel-contact face (pitch line) to outer ground-contact pad face. */
  padThick: number;
  linkStyle: TrackLinkStyle;
  /** Hull side wall half-width where torsion-bar swingarms mount. */
  hullSideX: number;
  /** Drive sprocket (rear on M1X/T-94/T-34, front on Tiger/Sherman). */
  sprocket: EndWheelSpec & { teeth: number; isRear: boolean };
  /** Tensioner idler wheel at the opposite end from the sprocket. */
  idler: EndWheelSpec;
  /** Road wheels in arbitrary order (solver sorts front-to-rear). */
  roadWheels: RoadWheelSpec[];
  /** Optional upper return rollers (empty on Tiger / T-34 where top run rides on road wheel rims!). */
  returnRollers: ReturnRollerSpec[];
  /** When true, the top track run rests directly on road wheel upper rims (Tiger I, T-34/85). */
  restTopOnRoadWheels?: boolean;
  suspensionType: 'torsion-bar' | 'vvss-bogie';
  /** Trailing swingarm horizontal offset (+1 = pivot forward of axle, -1 = pivot aft of axle). */
  armDir?: 1 | -1;
  armLen?: number;
  /** Static catenary gravity sag (meters) over a nominal 1.2 m unsupported upper span. */
  maxSag: number;
  maxDeflectUp: number;
  maxDeflectDown: number;
  /** Armor paint color keys for wheel hubs, rims, & bogies. */
  paintMat: MaterialKey;
  darkPaintMat: MaterialKey;
}

export interface TrackAssemblyRig {
  group: THREE.Group;
  side: 1 | -1;
  /** All rotating wheel nodes with their effective rolling radius (for AnimationClip baking). */
  rotatingNodes: Array<{ node: THREE.Object3D; radius: number; name: string }>;
  /** Road wheel deflect state for hull pitch/roll & bump physics. */
  wheelStates: Array<{
    spec: RoadWheelSpec;
    pivot: THREE.Group;
    arm?: THREE.Group;
    deflect: number;
    vel: number;
    armPivotY: number;
    armPivotZ: number;
    armLen: number;
  }>;
  /** Update the track kinematics, wheel bounce, swingarm angles, catenary sag & every articulated link! */
  updateLinks: (
    sOffset: number,
    sagScale: number,
    ripplePhase: number,
    rippleAmp: number,
    groundLocalFn?: (z: number) => number
  ) => void;
  /** Update road wheel rotations & swingarm positions from current `wheelStates` & `sOffset`. */
  syncWheels: (sOffset: number) => void;
  /** Current computed dynamic loop perimeter length (meters). */
  loopLength: number;
  linkCount: number;
}

export interface BumpCourseRig {
  group: THREE.Group;
  /** Update scrolling obstacle beams for cumulative distance `scrollZ` (meters) & visibility. */
  update: (scrollZ: number, visible: boolean) => void;
}

const BUMP_PERIOD = 5.8;
const BUMP_RADIUS = 0.30;
const BUMP_HEIGHT = 0.155;
const BUMP_HALF_SPAN = 7.4;

/** Smooth obstacle-log height function shared identically by the scrolling plinth beams & tank suspension! */
export function sampleBumpHeight(zLocal: number, side: 1 | -1, scrollZ: number): number {
  const phase = side === 1 ? 0.0 : BUMP_PERIOD * 0.48;
  const edgeFade = THREE.MathUtils.clamp((BUMP_HALF_SPAN - Math.abs(zLocal)) / 1.4, 0, 1);
  if (edgeFade <= 0) return 0;
  const shifted = zLocal + scrollZ - phase;
  const wrapped = ((shifted % BUMP_PERIOD) + BUMP_PERIOD) % BUMP_PERIOD;
  const dist = Math.min(wrapped, BUMP_PERIOD - wrapped);
  const halfBase = BUMP_RADIUS * 1.9;
  if (dist >= halfBase) return 0;
  const t = dist / halfBase;
  const bump = Math.cos(t * Math.PI * 0.5);
  return bump * bump * BUMP_HEIGHT * edgeFade;
}

/** True circular wheel-tire contact height over the bump course (wheel climbs smoothly ahead of axle center!). */
function sampleWheelBumpEnvelope(zWheel: number, rWheel: number, side: 1 | -1, scrollZ: number): number {
  let maxH = sampleBumpHeight(zWheel, side, scrollZ);
  const steps = 6;
  const maxSpan = rWheel * 0.92;
  for (let i = -steps; i <= steps; i++) {
    if (i === 0) continue;
    const dz = (i / steps) * maxSpan;
    const drop = rWheel - Math.sqrt(Math.max(0, rWheel * rWheel - dz * dz));
    const h = sampleBumpHeight(zWheel + dz, side, scrollZ) - drop;
    if (h > maxH) maxH = h;
  }
  return maxH;
}

/** Extrude a 2D `[z, y]` side-profile polygon laterally across `x in [x0, x1]` (exact +Z fwd, +Y up!). */
export function addSideProfile(
  b: MeshBatcher,
  mat: MaterialKey,
  polyZY: ReadonlyArray<readonly [number, number]>,
  x0: number,
  x1: number,
  smooth = false
): void {
  const polyXZ: Array<[number, number]> = polyZY.map(([z, y]) => [-y, z]);
  b.pushTransform([0, 0, 0], [0, 0, -Math.PI * 0.5]);
  b.addExtrudedPoly(mat, polyXZ, x0, x1, smooth, true, true);
  b.popMatrix();
}

/** Build the animated proving-ground bump-course pad (placed in `fxGroup`, not exported in standalone GLB). */
export function buildBumpCoursePlinth(
  mats: MaterialLibrary,
  trackCenterX: number,
  trackWidth: number
): BumpCourseRig {
  const group = new THREE.Group();
  group.name = 'FX_TankBumpCourse';

  // Dual steel proving-ground runway rails seated strictly flush BELOW y = 0 so track pads kiss the surface!
  const rb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    rb.addBox('air_alu_dark', trackWidth + 0.54, 0.024, BUMP_HALF_SPAN * 2.0 + 0.8, s * trackCenterX, -0.011, 0);
    rb.addBox('air_alu_seam', 0.06, 0.030, BUMP_HALF_SPAN * 2.0 + 0.8, s * (trackCenterX - trackWidth * 0.5 - 0.24), 0.006, 0);
    rb.addBox('air_alu_seam', 0.06, 0.030, BUMP_HALF_SPAN * 2.0 + 0.8, s * (trackCenterX + trackWidth * 0.5 + 0.24), 0.006, 0);
  }
  // Subtle recessed hazard chevron end-strips
  for (const ez of [-BUMP_HALF_SPAN - 0.2, BUMP_HALF_SPAN + 0.2]) {
    rb.addBox('air_hazard_yellow', trackCenterX * 2 + trackWidth + 0.68, 0.020, 0.14, 0, -0.008, ez);
  }
  group.add(rb.build('FX_TankRunway', mats));

  // Reusable sculpted rounded-ridge obstacle beam meshes per side
  const makeLog = (side: 1 | -1, idx: number): THREE.Group => {
    const lb = new MeshBatcher();
    const w = trackWidth + 0.36;
    // Smooth cosine-squared obstacle ridge matching `sampleBumpHeight` 1:1 (zero clipping!)
    const polyZY: Array<[number, number]> = [];
    const halfBase = BUMP_RADIUS * 1.9;
    for (let i = -8; i <= 8; i++) {
      const u = i / 8;
      const c = Math.cos(u * Math.PI * 0.5);
      polyZY.push([u * halfBase, c * c * BUMP_HEIGHT]);
    }
    addSideProfile(lb, 'city_concrete', polyZY, -w * 0.5, w * 0.5, true);
    lb.addBox('air_hazard_yellow', w - 0.08, 0.016, 0.09, 0, BUMP_HEIGHT + 0.004, 0);
    const g = lb.build(`FX_BumpLog_${side > 0 ? 'L' : 'R'}_${idx}`, mats);
    g.position.x = side * trackCenterX;
    return g;
  };

  const countPerSide = 4;
  const logs: Array<{ mesh: THREE.Group; side: 1 | -1; k: number }> = [];
  for (const side of [-1, 1] as const) {
    for (let k = 0; k < countPerSide; k++) {
      const m = makeLog(side, k);
      group.add(m);
      logs.push({ mesh: m, side, k });
    }
  }

  const update = (scrollZ: number, visible: boolean) => {
    group.visible = visible;
    if (!visible) return;
    for (const item of logs) {
      const phase = item.side === 1 ? 0.0 : BUMP_PERIOD * 0.48;
      const base = (item.k - 1) * BUMP_PERIOD + phase - scrollZ;
      const span = countPerSide * BUMP_PERIOD;
      const z = ((((base + span * 0.5) % span) + span) % span) - span * 0.5;
      if (Math.abs(z) > BUMP_HALF_SPAN) {
        item.mesh.visible = false;
      } else {
        item.mesh.visible = true;
        const fade = THREE.MathUtils.clamp((BUMP_HALF_SPAN - Math.abs(z)) / 1.4, 0, 1);
        item.mesh.position.z = z;
        item.mesh.scale.y = fade;
      }
    }
  };

  return { group, update };
}

// ---------------------------------------------------------------------------
// Individual multi-material 3D articulated track link geometries
// Local frame: +X lateral across track, +Y outward (toward ground at bottom),
// +Z along clockwise track travel (forward along top).
// ---------------------------------------------------------------------------

interface LinkPartGeo {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  matKey: MaterialKey;
}

function buildTrackLinkParts(
  style: TrackLinkStyle,
  width: number,
  pitch: number,
  padThick: number,
  mats: MaterialLibrary
): LinkPartGeo[] {
  const b = new MeshBatcher();
  const hw = width * 0.5;
  const hp = pitch * 0.5;
  const shoeThick = padThick * 0.56;
  const rubberThick = padThick - shoeThick;

  // 1. Twin machined steel hinge pin barrels at fore/aft link edges & worn outer end-connectors
  b.pushTransform([0, shoeThick * 0.52, -hp * 0.90], [0, 0, Math.PI * 0.5]);
  b.addCylinder('tank_steel_worn', padThick * 0.24, padThick * 0.24, width + 0.025, 8, 0, 0, 0);
  b.popMatrix();
  for (const s of [-1, 1]) {
    // End-connector wedge clamp straddling the twin hinge pins (signature T-158 / RMSh / Kgs detail!)
    b.addBox('tank_steel_worn', 0.036, padThick * 0.72, pitch * 0.58, s * (hw + 0.012), shoeThick * 0.55, 0);
    b.addBox('tank_steel_track', 0.044, padThick * 0.34, pitch * 0.28, s * (hw + 0.016), shoeThick * 0.55, -hp * 0.90);
  }

  // 2. Sculpted central guide horn pointing INWARD (-Y) to ride cleanly inside the dual road-wheel groove!
  const hornH = style === 'tiger-wide' ? 0.125 : 0.105;
  const hornZY: Array<[number, number]> = [
    [-hp * 0.42, 0.012],
    [-hp * 0.22, -hornH * 0.82],
    [0.0, -hornH],
    [hp * 0.22, -hornH * 0.82],
    [hp * 0.42, 0.012],
  ];
  addSideProfile(b, 'tank_steel_worn', hornZY, -0.020, 0.020, false);
  // Reinforced inner guide-horn base saddle
  b.addBox('tank_steel_track', 0.072, 0.018, pitch * 0.52, 0, 0.0, 0);

  if (style === 'modern-dual') {
    // Main cast-steel twin-tube track body with central center-connector block
    b.addBox('tank_steel_track', width * 0.98, shoeThick, pitch * 0.68, 0, shoeThick * 0.5, 0);
    b.addBox('tank_steel_worn', 0.056, shoeThick * 1.15, pitch * 0.42, 0, shoeThick * 0.5, -hp * 0.90);
    // Smooth inner bright steel wear path where dual rubber road wheels roll
    for (const s of [-1, 1]) {
      b.addBox('tank_steel_worn', width * 0.24, 0.009, pitch * 0.64, s * hw * 0.52, 0.002, 0);
    }
    // Dual replaceable beveled octagonal rubber grouser pads (T-158LL Bigfoot / RMSh style!)
    const padW = width * 0.37;
    const padL = pitch * 0.56;
    for (const s of [-1, 1]) {
      const px = s * hw * 0.50;
      const c = padW * 0.14;
      const poly: Array<[number, number]> = [
        [px - padW * 0.5 + c, -padL * 0.5],
        [px + padW * 0.5 - c, -padL * 0.5],
        [px + padW * 0.5, -padL * 0.5 + c],
        [px + padW * 0.5, padL * 0.5 - c],
        [px + padW * 0.5 - c, padL * 0.5],
        [px - padW * 0.5 + c, padL * 0.5],
        [px - padW * 0.5, padL * 0.5 - c],
        [px - padW * 0.5, -padL * 0.5 + c],
      ];
      b.addExtrudedPoly('tank_rubber_pad', poly, shoeThick - 0.002, padThick, false, true, true);
    }
    // Subtle center traction ice-cleat rib between the dual rubber pads
    b.addBox('tank_steel_track', width * 0.10, rubberThick * 0.85, pitch * 0.28, 0, shoeThick + rubberThick * 0.42, 0);
  } else if (style === 'tiger-wide') {
    // Iconic massive wide Kgs 63/725/130 open-skeleton heavy steel combat track shoe!
    // Front & rear transverse structural plate bars leaving visible lightening gaps + 4 crisp cross ribs
    b.addBox('tank_steel_track', width * 0.99, shoeThick, pitch * 0.28, 0, shoeThick * 0.5, -hp * 0.52);
    b.addBox('tank_steel_track', width * 0.99, shoeThick, pitch * 0.28, 0, shoeThick * 0.5, hp * 0.52);
    for (const fx of [-0.42, -0.18, 0.0, 0.18, 0.42]) {
      b.addBox('tank_steel_track', width * 0.10, shoeThick, pitch * 0.78, fx * width, shoeThick * 0.5, 0);
    }
    // Aggressive raised double-row diagonal/transverse steel mud grouser cleats (polished tips!)
    for (const sz of [-1, 1]) {
      b.addBox('tank_steel_worn', width * 0.92, rubberThick * 0.95, pitch * 0.15, 0, shoeThick + rubberThick * 0.46, sz * hp * 0.48);
    }
    for (const s of [-1, 1]) {
      b.addBox('tank_steel_worn', width * 0.28, rubberThick * 0.88, pitch * 0.14, s * hw * 0.46, shoeThick + rubberThick * 0.42, 0);
    }
  } else {
    // WW2 steel chevron grouser shoe (Sherman T54E1 / T-34 waffle)
    b.addBox('tank_steel_track', width * 0.98, shoeThick, pitch * 0.70, 0, shoeThick * 0.5, 0);
    // Bold angled steel V-chevron cleat bars for immediate macro readability
    for (const s of [-1, 1]) {
      b.pushTransform([s * hw * 0.42, shoeThick + rubberThick * 0.46, 0], [0, s * 0.34, 0]);
      b.addBox('tank_steel_worn', width * 0.48, rubberThick * 0.96, pitch * 0.19, 0, 0, 0);
      b.popMatrix();
      b.addBox('tank_rubber_pad', width * 0.34, rubberThick * 0.55, pitch * 0.46, s * hw * 0.48, shoeThick + rubberThick * 0.25, 0);
    }
  }

  const tmp = b.build('TrackLinkProto', mats);
  const parts: LinkPartGeo[] = [];
  tmp.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry && m.material) {
      parts.push({
        geo: m.geometry,
        mat: m.material as THREE.Material,
        matKey: (m.userData.materialKey as MaterialKey) ?? 'tank_steel_track',
      });
    }
  });
  return parts;
}

// ---------------------------------------------------------------------------
// Detailed rotating wheel builders (road wheels, toothed drive sprockets, idlers, return rollers)
// Every wheel's rotational axis is local +X.
// ---------------------------------------------------------------------------

function addWheelDisc(
  b: MeshBatcher,
  dx: number,
  r: number,
  thick: number,
  tireThick: number,
  style: RoadWheelStyle,
  paintMat: MaterialKey,
  darkMat: MaterialKey
): void {
  const rimR = r - tireThick;
  // Outer vulcanized rubber tire ring (smooth 28-segment cylinder along X)
  b.pushTransform([dx, 0, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder('tank_rubber_pad', r, r, thick, 28, 0, 0, 0);
  // Crisp painted armored wheel rim protruding cleanly past the flat rubber tire face (visible hub & dish!)
  b.addCylinder(paintMat, rimR, rimR, thick * 1.05, 24, 0, 0, 0);
  // Stepped dark recessed dish shadow ring & raised painted inner hub face
  b.addCylinder(darkMat, rimR * 0.78, rimR * 0.78, thick * 1.09, 20, 0, 0, 0);
  b.addCylinder(paintMat, rimR * 0.62, rimR * 0.62, thick * 1.13, 18, 0, 0, 0);
  b.popMatrix();

  if (style === 'spoke6' || style === 'sherman' || style === 't34-spider') {
    const nSpokes = style === 't34-spider' ? 5 : 6;
    const holeR = style === 't34-spider' ? rimR * 0.165 : style === 'sherman' ? rimR * 0.145 : rimR * 0.135;
    const orbitR = rimR * 0.52;
    for (let k = 0; k < nSpokes; k++) {
      const a = (k / nSpokes) * Math.PI * 2;
      const sy = Math.cos(a) * orbitR;
      const sz = Math.sin(a) * orbitR;
      // Recessed dark lightening-hole stamp sitting crisply proud of the painted dish
      b.pushTransform([dx, sy, sz], [0, 0, Math.PI * 0.5]);
      b.addCylinder('tank_gun_bore', holeR, holeR, thick * 1.16, 10, 0, 0, 0);
      b.popMatrix();
      if (style === 'spoke6' || style === 't34-spider') {
        const ra = a + Math.PI / nSpokes;
        b.pushTransform([dx, Math.cos(ra) * orbitR, Math.sin(ra) * orbitR], [ra, 0, 0]);
        b.addBox(paintMat, thick * 1.20, rimR * 0.44, rimR * 0.11, 0, 0, 0);
        b.popMatrix();
      }
    }
  } else if (style === 'tiger') {
    // Classic 12-bolt reinforcement rim ring around flat dished Tiger road wheel
    const nBolts = 12;
    for (let k = 0; k < nBolts; k++) {
      const a = (k / nBolts) * Math.PI * 2;
      b.pushTransform([dx, Math.cos(a) * rimR * 0.70, Math.sin(a) * rimR * 0.70], [0, 0, Math.PI * 0.5]);
      b.addCylinder('tank_steel_worn', 0.017, 0.017, thick * 1.20, 6, 0, 0, 0);
      b.popMatrix();
    }
  } else {
    // M1X deep-dish smooth bolted wheel (8 outer lug bolts + machined center cap)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      b.pushTransform([dx, Math.cos(a) * rimR * 0.44, Math.sin(a) * rimR * 0.44], [0, 0, Math.PI * 0.5]);
      b.addCylinder('tank_steel_worn', 0.018, 0.018, thick * 1.22, 6, 0, 0, 0);
      b.popMatrix();
    }
  }
}

function buildRoadWheelMesh(
  name: string,
  w: RoadWheelSpec,
  side: 1 | -1,
  trackWidth: number,
  paintMat: MaterialKey,
  darkMat: MaterialKey,
  mats: MaterialLibrary
): THREE.Group {
  const b = new MeshBatcher();
  const mode = w.lateralMode ?? 'dual';
  const tireT = w.style === 'tiger' ? 0.052 : 0.058;

  if (mode === 'interleaved-outer') {
    // Exact Tiger I Schachtellaufwerk outer pair (outermost + innermost discs with 2.5 cm gap to mid pair!)
    addWheelDisc(b, side * 0.215, w.r, 0.072, tireT, 'tiger', paintMat, darkMat);
    addWheelDisc(b, -side * 0.195, w.r, 0.072, tireT, 'tiger', paintMat, darkMat);
  } else if (mode === 'interleaved-mid') {
    // Exact Tiger I Schachtellaufwerk mid-spaced pair tucking cleanly between outer pair & center guide horn!
    addWheelDisc(b, side * 0.115, w.r, 0.070, tireT, 'tiger', darkMat, paintMat);
    addWheelDisc(b, -side * 0.105, w.r, 0.070, tireT, 'tiger', darkMat, paintMat);
  } else {
    // Classic twin-disc road wheel straddling the central track guide-horn groove
    const discW = Math.min(0.14, trackWidth * 0.24);
    const sep = Math.max(discW * 0.5 + 0.058, trackWidth * 0.24);
    addWheelDisc(b, -sep, w.r, discW, tireT, w.style, paintMat, darkMat);
    addWheelDisc(b, sep, w.r, discW, tireT, w.style, paintMat, darkMat);
  }

  // Central machined armored hub axle & bolted dust cap
  const hubW = mode === 'interleaved-outer' ? 0.52 : mode === 'interleaved-mid' ? 0.34 : trackWidth * 0.66;
  b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder(darkMat, w.r * 0.27, w.r * 0.27, hubW, 14, 0, 0, 0);
  b.addCylinder('tank_steel_worn', w.r * 0.16, w.r * 0.16, hubW + 0.05, 10, 0, 0, 0);
  b.popMatrix();

  return b.build(name, mats);
}

function buildDriveSprocketMesh(
  name: string,
  r: number,
  teeth: number,
  trackWidth: number,
  paintMat: MaterialKey,
  darkMat: MaterialKey,
  mats: MaterialLibrary
): THREE.Group {
  const b = new MeshBatcher();
  const ringSep = trackWidth * 0.39;
  const drumR = r * 0.78;
  // Heavy conical armored final-drive central drum & bolted outer cap
  b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder(darkMat, drumR * 0.68, drumR * 0.68, trackWidth * 0.86, 18, 0, 0, 0);
  b.addCylinder(paintMat, drumR * 0.44, drumR * 0.52, trackWidth * 0.98, 14, 0, 0, 0);
  b.addCylinder('tank_steel_worn', drumR * 0.22, drumR * 0.22, trackWidth * 1.06, 10, 0, 0, 0);
  b.popMatrix();

  // Dual toothed outer sprocket rings + crisp involute-style radial steel drive teeth!
  const toothLen = r * 0.22;
  const toothW = Math.max(0.032, (2 * Math.PI * r) / (teeth * 2.55));
  for (const s of [-1, 1]) {
    const rx = s * ringSep;
    b.pushTransform([rx, 0, 0], [0, 0, Math.PI * 0.5]);
    b.addCylinder(paintMat, drumR * 1.14, drumR * 1.14, 0.042, 24, 0, 0, 0);
    b.addCylinder('tank_steel_worn', drumR * 1.02, drumR * 1.02, 0.048, 24, 0, 0, 0);
    b.popMatrix();
    for (let k = 0; k < teeth; k++) {
      const a = (k / teeth) * Math.PI * 2;
      const midR = drumR * 1.10 + toothLen * 0.45;
      b.pushTransform([rx, Math.cos(a) * midR, Math.sin(a) * midR], [a, 0, 0]);
      // Slightly tapered steel drive tooth
      b.addBox('tank_steel_worn', 0.036, toothLen, toothW * 0.72, 0, toothLen * 0.14, 0);
      b.addBox('tank_steel_track', 0.040, toothLen * 0.55, toothW, 0, -toothLen * 0.18, 0);
      b.popMatrix();
    }
    // 6 lightening cutouts on sprocket ring
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.25;
      b.pushTransform([rx, Math.cos(a) * drumR * 0.72, Math.sin(a) * drumR * 0.72], [0, 0, Math.PI * 0.5]);
      b.addCylinder('tank_gun_bore', drumR * 0.14, drumR * 0.14, 0.056, 8, 0, 0, 0);
      b.popMatrix();
    }
  }
  return b.build(name, mats);
}

function buildIdlerMesh(
  name: string,
  r: number,
  trackWidth: number,
  paintMat: MaterialKey,
  darkMat: MaterialKey,
  mats: MaterialLibrary
): THREE.Group {
  const b = new MeshBatcher();
  const sep = trackWidth * 0.22;
  for (const s of [-1, 1]) {
    b.pushTransform([s * sep, 0, 0], [0, 0, Math.PI * 0.5]);
    b.addCylinder('tank_steel_worn', r, r, 0.075, 24, 0, 0, 0);
    b.addCylinder(paintMat, r * 0.86, r * 0.86, 0.082, 20, 0, 0, 0);
    b.addCylinder(darkMat, r * 0.62, r * 0.62, 0.088, 16, 0, 0, 0);
    b.popMatrix();
  }
  b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder(darkMat, r * 0.28, r * 0.28, trackWidth * 0.64, 12, 0, 0, 0);
  b.addCylinder('tank_steel_worn', r * 0.16, r * 0.16, trackWidth * 0.70, 8, 0, 0, 0);
  b.popMatrix();
  return b.build(name, mats);
}

function buildReturnRollerMesh(
  name: string,
  r: number,
  trackWidth: number,
  darkMat: MaterialKey,
  mats: MaterialLibrary
): THREE.Group {
  const b = new MeshBatcher();
  const sep = trackWidth * 0.20;
  for (const s of [-1, 1]) {
    b.pushTransform([s * sep, 0, 0], [0, 0, Math.PI * 0.5]);
    b.addCylinder('tank_rubber_pad', r, r, 0.068, 16, 0, 0, 0);
    b.addCylinder(darkMat, r * 0.66, r * 0.66, 0.076, 12, 0, 0, 0);
    b.popMatrix();
  }
  b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
  b.addCylinder('tank_steel_worn', r * 0.34, r * 0.34, trackWidth * 0.54, 8, 0, 0, 0);
  b.popMatrix();
  return b.build(name, mats);
}

// ---------------------------------------------------------------------------
// Dynamic closed-loop tangent/arc/catenary track-path solver
// Plane: (z, y). CW angle phi: z = cz + R*cos(phi), y = cy + R*sin(phi).
// Travelling forward along top (+Z) corresponds to phi DECREASING.
// ---------------------------------------------------------------------------

interface LoopPt {
  z: number;
  y: number;
  s: number;
}

function outerTangentCW(z1: number, y1: number, r1: number, z2: number, y2: number, r2: number): number {
  const dz = z2 - z1;
  const dy = y2 - y1;
  const dist = Math.max(1e-5, Math.hypot(dz, dy));
  const alpha = Math.atan2(dy, dz);
  const cosB = THREE.MathUtils.clamp((r1 - r2) / dist, -0.999, 0.999);
  return alpha + Math.acos(cosB);
}

function appendArcCW(pts: LoopPt[], cz: number, cy: number, r: number, aStart: number, aEnd: number, segs: number): void {
  let d = aEnd - aStart;
  while (d > 1e-6) d -= Math.PI * 2;
  while (d < -Math.PI * 2 + 1e-6) d += Math.PI * 2;
  if (Math.abs(d) > Math.PI * 1.65) d = 0; // guard tiny degenerate tangent inversions
  const n = Math.max(1, segs);
  for (let i = 0; i <= n; i++) {
    const a = aStart + (d * i) / n;
    pts.push({ z: cz + r * Math.cos(a), y: cy + r * Math.sin(a), s: 0 });
  }
}

function appendCatenarySpan(
  pts: LoopPt[],
  z0: number,
  y0: number,
  z1: number,
  y1: number,
  sag: number,
  ripplePhase: number,
  rippleAmp: number,
  segs: number
): void {
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const z = z0 + (z1 - z0) * t;
    const baseY = y0 + (y1 - y0) * t;
    const env = 4 * t * (1 - t);
    const rip = rippleAmp * Math.sin(t * Math.PI * 2.0 - ripplePhase) * env;
    pts.push({ z, y: baseY - sag * env + rip, s: 0 });
  }
}

export function buildTankTrackAssembly(
  spec: TrackSpec,
  side: 1 | -1,
  mats: MaterialLibrary,
  prefix = 'Tank'
): TrackAssemblyRig {
  const tag = side === 1 ? 'L' : 'R';
  const group = new THREE.Group();
  group.name = `${prefix}_TrackAssembly_${tag}`;
  const rotatingNodes: TrackAssemblyRig['rotatingNodes'] = [];

  // Sort road wheels front-to-rear (+Z descending) for clean CCW/CW envelope traversal
  const sortedWheels = [...spec.roadWheels].sort((a, b) => b.z - a.z);
  const frontEnd = spec.sprocket.isRear ? spec.idler : spec.sprocket;
  const rearEnd = spec.sprocket.isRear ? spec.sprocket : spec.idler;
  const sortedRollers = [...spec.returnRollers].sort((a, b) => a.z - b.z); // rear-to-front

  // 1. Drive sprocket + mounting arm/final-drive housing
  const sprPivot = new THREE.Group();
  sprPivot.name = `${prefix}_Sprocket_${tag}`;
  sprPivot.position.set(side * spec.trackCenterX, spec.sprocket.y, spec.sprocket.z);
  sprPivot.add(
    buildDriveSprocketMesh(
      `${prefix}_SprocketMesh_${tag}`,
      spec.sprocket.r,
      spec.sprocket.teeth,
      spec.trackWidth,
      spec.paintMat,
      spec.darkPaintMat,
      mats
    )
  );
  group.add(sprPivot);
  rotatingNodes.push({ node: sprPivot, radius: spec.sprocket.r, name: sprPivot.name });

  // 2. Idler wheel + tensioner crank housing
  const idlPivot = new THREE.Group();
  idlPivot.name = `${prefix}_Idler_${tag}`;
  idlPivot.position.set(side * spec.trackCenterX, spec.idler.y, spec.idler.z);
  idlPivot.add(
    buildIdlerMesh(
      `${prefix}_IdlerMesh_${tag}`,
      spec.idler.r,
      spec.trackWidth,
      spec.paintMat,
      spec.darkPaintMat,
      mats
    )
  );
  group.add(idlPivot);
  rotatingNodes.push({ node: idlPivot, radius: spec.idler.r, name: idlPivot.name });

  // Static suspension brackets (hull-mounted torsion bar bosses, idler crank, return roller stalks, & VVSS bogies)
  const sb = new MeshBatcher();
  const hullX = side * spec.hullSideX;
  const armX = side * (spec.hullSideX + Math.min(0.11, (spec.trackCenterX - spec.hullSideX) * 0.28));
  const armDir = spec.armDir ?? 1;
  const armLen = spec.armLen ?? 0.34;

  // Final drive & idler stub shafts joining hull side to sprocket/idler hubs
  for (const ew of [spec.sprocket, spec.idler]) {
    sb.pushTransform([0.5 * (hullX + side * spec.trackCenterX), ew.y, ew.z], [0, 0, Math.PI * 0.5]);
    sb.addCylinder(spec.darkPaintMat, 0.14, 0.17, Math.abs(spec.trackCenterX - spec.hullSideX) + 0.08, 12, 0, 0, 0);
    sb.popMatrix();
  }

  // 3. Return rollers
  sortedRollers.forEach((rr, ri) => {
    const rp = new THREE.Group();
    rp.name = `${prefix}_Roller_${tag}_${ri}`;
    rp.position.set(side * spec.trackCenterX, rr.y, rr.z);
    rp.add(buildReturnRollerMesh(`${prefix}_RollerMesh_${tag}_${ri}`, rr.r, spec.trackWidth, spec.darkPaintMat, mats));
    group.add(rp);
    rotatingNodes.push({ node: rp, radius: rr.r, name: rp.name });
    sb.pushTransform([0.5 * (hullX + side * spec.trackCenterX), rr.y, rr.z], [0, 0, Math.PI * 0.5]);
    sb.addCylinder('tank_steel_track', 0.048, 0.056, Math.abs(spec.trackCenterX - spec.hullSideX) + 0.04, 8, 0, 0, 0);
    sb.popMatrix();
  });

  // 4. Optional WW2 Sherman VVSS armored dual-wheel bogie housings (1 housing per pair of road wheels!)
  if (spec.suspensionType === 'vvss-bogie') {
    for (let i = 0; i + 1 < sortedWheels.length; i += 2) {
      const wA = sortedWheels[i];
      const wB = sortedWheels[i + 1];
      const mz = 0.5 * (wA.z + wB.z);
      const my = 0.5 * (wA.y + wB.y) + 0.24;
      const bx = side * (spec.hullSideX + (spec.trackCenterX - spec.hullSideX) * 0.72);
      // Heavy cast VVSS bogie housing box bridging the wheel pair
      sb.addBox(spec.darkPaintMat, 0.34, 0.38, 0.62, bx, my, mz);
      sb.addBox(spec.paintMat, 0.38, 0.14, 0.70, bx, my + 0.16, mz);
      // Twin exposed vertical volute coil springs inside the bogie cheeks!
      for (const sz of [-0.14, 0.14]) {
        sb.addCylinder('tank_steel_worn', 0.075, 0.092, 0.26, 10, bx + side * 0.06, my - 0.02, mz + sz);
      }
      // Top-mounted return roller track skid arm
      sb.addBox(spec.paintMat, 0.18, 0.10, 0.42, bx, my + 0.28, mz - 0.16);
    }
  }

  // 5. Road wheels + articulated torsion-bar trailing swingarms
  const wheelStates: TrackAssemblyRig['wheelStates'] = [];
  sortedWheels.forEach((w, wi) => {
    const pivot = new THREE.Group();
    pivot.name = `${prefix}_RoadWheel_${tag}_${wi}`;
    pivot.position.set(side * spec.trackCenterX, w.y, w.z);
    pivot.add(
      buildRoadWheelMesh(
        `${prefix}_RoadWheelMesh_${tag}_${wi}`,
        w,
        side,
        spec.trackWidth,
        spec.paintMat,
        spec.darkPaintMat,
        mats
      )
    );
    group.add(pivot);
    rotatingNodes.push({ node: pivot, radius: w.r, name: pivot.name });

    const armPivotZ = w.z + armDir * armLen * 0.92;
    const armPivotY = w.y + 0.10;
    // Hull-mounted torsion bar socket boss & rubber bump-stop block
    sb.pushTransform([hullX, armPivotY, armPivotZ], [0, 0, Math.PI * 0.5]);
    sb.addCylinder(spec.darkPaintMat, 0.092, 0.105, 0.16, 10, 0, 0, 0);
    sb.popMatrix();
    sb.addBox('tank_rubber_pad', 0.09, 0.065, 0.10, armX, w.y + w.r * 0.56, w.z);

    // Dynamic pivoting swingarm (origin at hull torsion boss, extends along +Z / -Z to wheel axle!)
    const ab = new MeshBatcher();
    ab.addBox('tank_steel_track', 0.078, 0.105, armLen, 0, 0, -armDir * armLen * 0.5);
    // Horizontal axle spindle running out into the wheel hub
    const spanX = side * spec.trackCenterX - armX;
    ab.pushTransform([spanX * 0.5, 0, -armDir * armLen], [0, 0, Math.PI * 0.5]);
    ab.addCylinder('tank_steel_worn', 0.056, 0.056, Math.abs(spanX) + 0.08, 10, 0, 0, 0);
    ab.popMatrix();
    const arm = ab.build(`${prefix}_SwingArm_${tag}_${wi}`, mats);
    arm.position.set(armX, armPivotY, armPivotZ);
    group.add(arm);

    wheelStates.push({ spec: w, pivot, arm, deflect: 0, vel: 0, armPivotY, armPivotZ, armLen });
  });

  group.add(sb.build(`${prefix}_SuspensionBrackets_${tag}`, mats));

  // Helper that computes the ordered CW closed-loop polyline in (z, y) for current wheel deflections
  const computeLoop = (
    sagScale: number,
    ripplePhase: number,
    rippleAmp: number,
    groundLocalFn?: (z: number) => number
  ): { pts: LoopPt[]; len: number } => {
    const pts: LoopPt[] = [];
    const w0 = wheelStates[0];
    const wLast = wheelStates[wheelStates.length - 1];
    const fr = frontEnd.r;
    const rr = rearEnd.r;

    // 1. Determine upper-run support nodes (rear-to-front)
    interface Sup { z: number; y: number; r: number }
    const tops: Sup[] = [];
    if (sortedRollers.length > 0) {
      for (const rl of sortedRollers) tops.push({ z: rl.z, y: rl.y, r: rl.r });
    } else if (spec.restTopOnRoadWheels) {
      // Tiger I & T-34/85: top track rests directly on the upper rims of the large road wheels!
      for (let i = wheelStates.length - 1; i >= 0; i--) {
        const ws = wheelStates[i];
        tops.push({ z: ws.spec.z, y: ws.spec.y + ws.deflect, r: ws.spec.r });
      }
    }

    // Rear-end top departure tangent angle & front-end top arrival tangent angle
    const firstTop = tops.length > 0 ? tops[0] : { z: frontEnd.z, y: frontEnd.y, r: fr };
    const lastTop = tops.length > 0 ? tops[tops.length - 1] : { z: rearEnd.z, y: rearEnd.y, r: rr };

    const aRearTop = outerTangentCW(rearEnd.z, rearEnd.y, rr, firstTop.z, firstTop.y, firstTop.r);
    const aFrontTop = outerTangentCW(lastTop.z, lastTop.y, lastTop.r, frontEnd.z, frontEnd.y, fr);

    // Front-end lower departure to front-most road wheel
    const aFrontBot = outerTangentCW(frontEnd.z, frontEnd.y, fr, w0.spec.z, w0.spec.y + w0.deflect, w0.spec.r);
    // Rear-most road wheel lower arrival to rear-end wheel
    const aRearBot = outerTangentCW(wLast.spec.z, wLast.spec.y + wLast.deflect, wLast.spec.r, rearEnd.z, rearEnd.y, rr);

    // A. Upper run (rear-to-front) with realistic gravity catenary sag scaled by span length squared
    let prevZ = rearEnd.z + rr * Math.cos(aRearTop);
    let prevY = rearEnd.y + rr * Math.sin(aRearTop);
    pts.push({ z: prevZ, y: prevY, s: 0 });
    for (let i = 0; i < tops.length; i++) {
      const tp = tops[i];
      const next = i + 1 < tops.length ? tops[i + 1] : { z: frontEnd.z, y: frontEnd.y, r: fr };
      const aIn = outerTangentCW(
        i === 0 ? rearEnd.z : tops[i - 1].z,
        i === 0 ? rearEnd.y : tops[i - 1].y,
        i === 0 ? rr : tops[i - 1].r,
        tp.z,
        tp.y,
        tp.r
      );
      const aOut = outerTangentCW(tp.z, tp.y, tp.r, next.z, next.y, next.r);
      const inZ = tp.z + tp.r * Math.cos(aIn);
      const inY = tp.y + tp.r * Math.sin(aIn);
      const spanLen = Math.hypot(inZ - prevZ, inY - prevY);
      const sag = spec.maxSag * sagScale * Math.min(2.2, (spanLen / 1.25) * (spanLen / 1.25));
      appendCatenarySpan(pts, prevZ, prevY, inZ, inY, sag, ripplePhase + i * 1.1, rippleAmp * Math.min(1.5, spanLen / 1.2), 10);
      // Small wrap over roller or road wheel crown only if aOut < aIn (convex contact)
      let diff = aOut - aIn;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (diff < -0.02) {
        appendArcCW(pts, tp.z, tp.y, tp.r, aIn, aOut, 4);
        prevZ = tp.z + tp.r * Math.cos(aOut);
        prevY = tp.y + tp.r * Math.sin(aOut);
      } else {
        pts.push({ z: tp.z, y: tp.y + tp.r, s: 0 });
        prevZ = tp.z;
        prevY = tp.y + tp.r;
      }
    }
    const fTopZ = frontEnd.z + fr * Math.cos(aFrontTop);
    const fTopY = frontEnd.y + fr * Math.sin(aFrontTop);
    const lastSpan = Math.hypot(fTopZ - prevZ, fTopY - prevY);
    const lastSag = spec.maxSag * sagScale * Math.min(2.2, (lastSpan / 1.25) * (lastSpan / 1.25));
    appendCatenarySpan(pts, prevZ, prevY, fTopZ, fTopY, lastSag, ripplePhase + 2.4, rippleAmp, 10);

    // B. Front-end wheel wrap arc (CW from top tangent down to bottom tangent)
    appendArcCW(pts, frontEnd.z, frontEnd.y, fr, aFrontTop, aFrontBot, 16);

    // C. Bottom run (front-to-rear across every road wheel, draping smoothly over any bump ridge between wheels!)
    for (let i = 0; i < wheelStates.length; i++) {
      const ws = wheelStates[i];
      const wy = ws.spec.y + ws.deflect;
      const wr = ws.spec.r;
      const prevC = i === 0
        ? { z: frontEnd.z, y: frontEnd.y, r: fr }
        : { z: wheelStates[i - 1].spec.z, y: wheelStates[i - 1].spec.y + wheelStates[i - 1].deflect, r: wheelStates[i - 1].spec.r };
      const nextC = i + 1 < wheelStates.length
        ? { z: wheelStates[i + 1].spec.z, y: wheelStates[i + 1].spec.y + wheelStates[i + 1].deflect, r: wheelStates[i + 1].spec.r }
        : { z: rearEnd.z, y: rearEnd.y, r: rr };
      const aIn = outerTangentCW(prevC.z, prevC.y, prevC.r, ws.spec.z, wy, wr);
      const aOut = outerTangentCW(ws.spec.z, wy, wr, nextC.z, nextC.y, nextC.r);
      let diff = aOut - aIn;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const startIdx = pts.length;
      if (diff < -0.025) {
        appendArcCW(pts, ws.spec.z, wy, wr, aIn, aOut, i === 0 || i === wheelStates.length - 1 ? 8 : 4);
      } else {
        // Concave bend (wheel lifted above neighbors over a bump!): track hugs right up under this wheel's bottom!
        pts.push({ z: ws.spec.z, y: wy - wr, s: 0 });
      }
      // Subdivide & conform bottom-run chord against obstacle height between consecutive wheels!
      if (groundLocalFn) {
        for (let k = startIdx; k < pts.length; k++) {
          const minY = groundLocalFn(pts[k].z) + spec.padThick;
          if (pts[k].y < minY) pts[k].y = minY;
        }
        if (i + 1 < wheelStates.length) {
          const curLast = pts[pts.length - 1];
          const nw = wheelStates[i + 1];
          const endZ = nw.spec.z;
          const endY = nw.spec.y + nw.deflect - nw.spec.r;
          const sub = 5;
          for (let s = 1; s < sub; s++) {
            const t = s / sub;
            const sz = curLast.z + (endZ - curLast.z) * t;
            const sy = Math.max(curLast.y + (endY - curLast.y) * t, groundLocalFn(sz) + spec.padThick);
            pts.push({ z: sz, y: sy, s: 0 });
          }
        }
      }
    }

    // D. Rear-end wheel wrap arc (CW from bottom tangent back up to top departure)
    appendArcCW(pts, rearEnd.z, rearEnd.y, rr, aRearBot, aRearTop, 16);

    // Compute cumulative arc length & close loop seamlessly
    let acc = 0;
    pts[0].s = 0;
    for (let i = 1; i < pts.length; i++) {
      acc += Math.hypot(pts[i].z - pts[i - 1].z, pts[i].y - pts[i - 1].y);
      pts[i].s = acc;
    }
    const closeD = Math.hypot(pts[0].z - pts[pts.length - 1].z, pts[0].y - pts[pts.length - 1].y);
    if (closeD > 1e-4) {
      acc += closeD;
      pts.push({ z: pts[0].z, y: pts[0].y, s: acc });
    }
    return { pts, len: Math.max(0.5, acc) };
  };

  // Compute exact resting link count & instantiate multi-material InstancedMeshes
  const restLoop = computeLoop(1.0, 0, 0);
  const linkCount = Math.max(24, Math.round(restLoop.len / spec.linkPitch));
  const linkParts = buildTrackLinkParts(spec.linkStyle, spec.trackWidth, restLoop.len / linkCount, spec.padThick, mats);
  const instMeshes: THREE.InstancedMesh[] = linkParts.map((lp, pi) => {
    const im = new THREE.InstancedMesh(lp.geo, lp.mat, linkCount);
    im.name = `${prefix}_TrackLinks_${tag}_${pi}`;
    im.castShadow = true;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.userData.materialKey = lp.matKey;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(im);
    return im;
  });

  // Scratch math objects (zero per-frame heap allocations!)
  const mat4 = new THREE.Matrix4();
  const txX = side * spec.trackCenterX;

  const sampleAtS = (pts: LoopPt[], len: number, sRaw: number): { z: number; y: number } => {
    const s = ((sRaw % len) + len) % len;
    let lo = 0;
    let hi = pts.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].s <= s) lo = mid;
      else hi = mid;
    }
    const p0 = pts[lo];
    const p1 = pts[hi];
    const seg = Math.max(1e-6, p1.s - p0.s);
    const t = (s - p0.s) / seg;
    return { z: p0.z + (p1.z - p0.z) * t, y: p0.y + (p1.y - p0.y) * t };
  };

  const rig: TrackAssemblyRig = {
    group,
    side,
    rotatingNodes,
    wheelStates,
    loopLength: restLoop.len,
    linkCount,
    syncWheels(sOffset: number) {
      for (const rn of rotatingNodes) {
        rn.node.rotation.x = sOffset / rn.radius;
      }
      for (const ws of wheelStates) {
        const curY = ws.spec.y + ws.deflect;
        ws.pivot.position.y = curY;
        if (ws.arm) {
          // Aim swingarm cleanly from hull torsion-bar boss straight to deflected wheel hub!
          const dy = curY - ws.armPivotY;
          const dz = ws.spec.z - ws.armPivotZ;
          // At rotation.x = 0, arm points along -armDir * Z = (0, 0, -armDir).
          // Rotating by rx sends (0, 0, -armDir) to (0, armDir * sin(rx), -armDir * cos(rx)).
          ws.arm.rotation.x = Math.atan2(armDir * dy, -armDir * dz);
        }
      }
    },
    updateLinks(
      sOffset: number,
      sagScale: number,
      ripplePhase: number,
      rippleAmp: number,
      groundLocalFn?: (z: number) => number
    ) {
      const { pts, len } = computeLoop(sagScale, ripplePhase, rippleAmp, groundLocalFn);
      rig.loopLength = len;
      const effPitch = len / linkCount;
      const halfP = effPitch * 0.48;
      for (let k = 0; k < linkCount; k++) {
        const sCenter = sOffset + k * effPitch;
        // Sample fore & aft pin positions so each rigid track shoe bridges curves just like real pinned links!
        const pA = sampleAtS(pts, len, sCenter - halfP);
        const pB = sampleAtS(pts, len, sCenter + halfP);
        const cz = 0.5 * (pA.z + pB.z);
        const cy = 0.5 * (pA.y + pB.y);
        let tz = pB.z - pA.z;
        let ty = pB.y - pA.y;
        const tl = Math.max(1e-6, Math.hypot(tz, ty));
        tz /= tl;
        ty /= tl;
        // Outward normal for CW loop in (z, y): n = (-ty, tz)
        const nz = -ty;
        const ny = tz;
        // Proper right-handed basis: X=(1,0,0), Y=(0,ny,nz), Z=(0,ty,tz) (column-major in set())
        mat4.set(
          1, 0, 0, txX,
          0, ny, ty, cy,
          0, nz, tz, cz,
          0, 0, 0, 1
        );
        for (let pi = 0; pi < instMeshes.length; pi++) {
          instMeshes[pi].setMatrixAt(k, mat4);
        }
      }
      for (let pi = 0; pi < instMeshes.length; pi++) {
        instMeshes[pi].instanceMatrix.needsUpdate = true;
      }
    },
  };

  // Initial seated pose (0 travel, natural static gravity catenary sag!)
  rig.syncWheels(0);
  rig.updateLinks(0, 1.0, 0, 0);
  return rig;
}

/** Bake 3 standard TRS glTF AnimationClips (drive wheels, turret scan, gun recoil) for GLB export. */
export function buildTankAnimationClips(
  tracks: [TrackAssemblyRig, TrackAssemblyRig],
  turretPivot: THREE.Object3D,
  gunPitchPivot: THREE.Object3D,
  barrelRecoilNode: THREE.Object3D,
  recoilDist = 0.42
): THREE.AnimationClip[] {
  const axX = new THREE.Vector3(1, 0, 0);
  const axY = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();

  // 1. Tank_DriveWheels (4.0 s continuous loop rotating every sprocket, road wheel, idler & roller!)
  const driveTracks: THREE.KeyframeTrack[] = [];
  const dTimes = [0, 1, 2, 3, 4];
  const dist4s = 8.0; // 2 m/s
  for (const tr of tracks) {
    for (const rn of tr.rotatingNodes) {
      const vals: number[] = [];
      for (const t of dTimes) {
        // Quantize to whole revolutions of this wheel for clean glTF looping
        const revs = Math.max(1, Math.round((dist4s / (2 * Math.PI * rn.radius))));
        q.setFromAxisAngle(axX, (t / 4) * revs * Math.PI * 2);
        vals.push(q.x, q.y, q.z, q.w);
      }
      driveTracks.push(new THREE.QuaternionKeyframeTrack(`${rn.name}.quaternion`, dTimes, vals));
    }
  }

  // 2. Tank_TurretSweep (8.0 s smooth patrol scan + slight elevation)
  const sTimes: number[] = [];
  const tQuats: number[] = [];
  const gQuats: number[] = [];
  const basePitch = gunPitchPivot.rotation.x;
  for (let i = 0; i <= 24; i++) {
    const tn = i / 24;
    sTimes.push(tn * 8.0);
    const yaw = Math.sin(tn * Math.PI * 2) * 0.48;
    const pitch = basePitch - (0.04 + 0.04 * Math.sin(tn * Math.PI * 4));
    q.setFromAxisAngle(axY, yaw);
    tQuats.push(q.x, q.y, q.z, q.w);
    q.setFromAxisAngle(axX, pitch);
    gQuats.push(q.x, q.y, q.z, q.w);
  }

  // 3. Tank_GunRecoil (1.4 s crisp kickback & hydraulic recuperator return)
  const rTimes = [0.0, 0.07, 0.16, 0.55, 1.05, 1.40];
  const bx = barrelRecoilNode.position.x;
  const by = barrelRecoilNode.position.y;
  const bz = barrelRecoilNode.position.z;
  const rOffsets = [0, -recoilDist, -recoilDist * 0.92, -recoilDist * 0.28, -recoilDist * 0.04, 0];
  const rVals: number[] = [];
  for (const dz of rOffsets) rVals.push(bx, by, bz + dz);

  return [
    new THREE.AnimationClip('Tank_DriveWheels', 4.0, driveTracks),
    new THREE.AnimationClip('Tank_TurretSweep', 8.0, [
      new THREE.QuaternionKeyframeTrack(`${turretPivot.name}.quaternion`, sTimes, tQuats),
      new THREE.QuaternionKeyframeTrack(`${gunPitchPivot.name}.quaternion`, sTimes, gQuats),
    ]),
    new THREE.AnimationClip('Tank_GunRecoil', 1.4, [
      new THREE.VectorKeyframeTrack(`${barrelRecoilNode.name}.position`, rTimes, rVals),
    ]),
  ];
}

/** Shared live spring-damper simulation rig (treads, bump course, hull pitch/roll, gun recoil, turret sweep). */
export interface TankSimTargets {
  hullSpringGroup: THREE.Group;
  turretPivot: THREE.Group;
  gunPitchPivot: THREE.Group;
  barrelRecoil: THREE.Group;
  muzzleFlash: THREE.Object3D;
  skirtsGroup: THREE.Group;
  tracks: [TrackAssemblyRig, TrackAssemblyRig]; // [left (+X), right (-X)]
  spec: TrackSpec;
  recoilDist?: number;
  baseGunPitch?: number;
}

export interface TankSimState {
  driveMode: TankDriveMode;
  skirtsVisible: boolean;
  turretSweep: boolean;
  bumpRig?: BumpCourseRig;
  /** Advance simulation by `dt` seconds. */
  step: (elapsed: number, dt: number) => void;
  fireGun: () => void;
}

export function createTankSimulation(
  targets: TankSimTargets,
  initialMode: TankDriveMode = 'bumps',
  initialSkirts = true,
  initialSweep = true
): TankSimState {
  const { hullSpringGroup, turretPivot, gunPitchPivot, barrelRecoil, muzzleFlash, skirtsGroup, tracks, spec } = targets;
  const recoilDist = targets.recoilDist ?? 0.42;
  const baseGunPitch = targets.baseGunPitch ?? -0.04;
  const baseBarrelZ = barrelRecoil.position.z;

  let sL = 0;
  let sR = 0;
  let vL = 0;
  let vR = 0;
  let hullHeave = 0;
  let hullHeaveVel = 0;
  let hullPitch = 0;
  let hullPitchVel = 0;
  let hullRoll = 0;
  let hullRollVel = 0;
  let turretPhase = 0.35;
  let recoilTimer = -1;
  let scrollZ = 0;

  skirtsGroup.visible = initialSkirts;
  muzzleFlash.visible = false;
  muzzleFlash.scale.setScalar(0.0001);

  const state: TankSimState = {
    driveMode: initialMode,
    skirtsVisible: initialSkirts,
    turretSweep: initialSweep,
    bumpRig: undefined,
    fireGun() {
      recoilTimer = 0.0;
      // Realistic backward torque pitching the nose UP along the turret firing axis!
      const yaw = turretPivot.rotation.y;
      hullPitchVel -= 0.44 * Math.cos(yaw);
      hullRollVel += 0.32 * Math.sin(yaw);
      hullHeaveVel -= 0.22;
    },
    step(_elapsed: number, dtRaw: number) {
      const dt = Math.min(0.05, Math.max(0.001, dtRaw));
      skirtsGroup.visible = state.skirtsVisible;

      // 1. Target left & right track speeds (m/s)
      let tL = 0;
      let tR = 0;
      const bumpsOn = state.driveMode === 'bumps';
      if (state.driveMode === 'forward') { tL = 2.6; tR = 2.6; }
      else if (state.driveMode === 'bumps') { tL = 2.25; tR = 2.25; }
      else if (state.driveMode === 'reverse') { tL = -1.9; tR = -1.9; }
      else if (state.driveMode === 'pivot') { tL = 1.85; tR = -1.85; }

      const prevAvgV = 0.5 * (vL + vR);
      const accelLerp = 1 - Math.exp(-dt * 4.5);
      vL += (tL - vL) * accelLerp;
      vR += (tR - vR) * accelLerp;
      const avgV = 0.5 * (vL + vR);
      const accel = (avgV - prevAvgV) / dt;

      sL += vL * dt;
      sR += vR * dt;
      scrollZ += avgV * dt;
      if (state.bumpRig) state.bumpRig.update(scrollZ, bumpsOn);

      // 2. Per-wheel torsion-bar / VVSS spring-damper integration against bump course
      let sumDefL = 0;
      let sumDefR = 0;
      let sumZDef = 0;
      let sumZ2 = 0;
      const nW = tracks[0].wheelStates.length;

      for (let ti = 0; ti < 2; ti++) {
        const tr = tracks[ti];
        const sgn = tr.side;
        for (const ws of tr.wheelStates) {
          const gY = bumpsOn ? sampleWheelBumpEnvelope(ws.spec.z, ws.spec.r + spec.padThick, sgn, scrollZ) : 0;
          // Target wheel deflection in tank hull-local Y (positive = wheel pushed UP into wheel well)
          const hullOffsetAtW = hullHeave - ws.spec.z * hullPitch + sgn * spec.trackCenterX * hullRoll;
          const targetDef = THREE.MathUtils.clamp(gY - hullOffsetAtW, -spec.maxDeflectDown, spec.maxDeflectUp);
          const k = 280;
          const c = 26;
          const force = (targetDef - ws.deflect) * k - ws.vel * c;
          ws.vel += force * dt;
          ws.deflect = THREE.MathUtils.clamp(ws.deflect + ws.vel * dt, -spec.maxDeflectDown, spec.maxDeflectUp);
          // Hard unilateral ground bump stop: road wheel can never sink THROUGH the concrete hump!
          if (ws.deflect < targetDef - 0.008) {
            ws.deflect = targetDef - 0.008;
            if (ws.vel < 0) ws.vel = 0;
          }

          if (sgn === 1) sumDefL += ws.deflect;
          else sumDefR += ws.deflect;
          sumZDef += ws.spec.z * ws.deflect;
          sumZ2 += ws.spec.z * ws.spec.z;
        }
      }

      // 3. Coupled hull heave, pitch & roll spring-damper response (plus accel squat & gun recoil!)
      const avgDef = (sumDefL + sumDefR) / (2 * nW);
      const targetHeave = avgDef * 0.56;
      const targetPitch = -(sumZDef / Math.max(0.5, sumZ2)) * 0.62 - accel * 0.011;
      const targetRoll = ((sumDefL - sumDefR) / (2 * nW * spec.trackCenterX)) * 0.58;

      hullHeaveVel += ((targetHeave - hullHeave) * 42 - hullHeaveVel * 9.5) * dt;
      hullHeave += hullHeaveVel * dt;
      hullPitchVel += ((targetPitch - hullPitch) * 34 - hullPitchVel * 7.8) * dt;
      hullPitch = THREE.MathUtils.clamp(hullPitch + hullPitchVel * dt, -0.11, 0.11);
      hullRollVel += ((targetRoll - hullRoll) * 38 - hullRollVel * 8.2) * dt;
      hullRoll = THREE.MathUtils.clamp(hullRoll + hullRollVel * dt, -0.09, 0.09);

      hullSpringGroup.position.y = hullHeave;
      hullSpringGroup.rotation.set(hullPitch, 0, hullRoll);

      // 4. Sync wheels, swingarms & dynamic catenary track links (tension responds to drive direction & sprocket end!)
      const sArr = [sL, sR];
      const vArr = [vL, vR];
      for (let ti = 0; ti < 2; ti++) {
        const tr = tracks[ti];
        const v = vArr[ti];
        // Rear sprocket driving forward pushes slack into TOP run; reversing pulls TOP run taut!
        // Front sprocket (Tiger/Sherman) does the opposite!
        const slackSign = spec.sprocket.isRear ? 1 : -1;
        const speedNorm = THREE.MathUtils.clamp(v / 2.6, -1, 1);
        const sagScale = THREE.MathUtils.clamp(1.0 + slackSign * speedNorm * 0.52, 0.24, 1.55);
        const rippleAmp = Math.abs(v) * 0.0028 * sagScale;
        tr.syncWheels(sArr[ti]);
        const sgn = tr.side;
        const groundLocalFn = bumpsOn
          ? (z: number) =>
              sampleBumpHeight(z, sgn, scrollZ) - (hullHeave - z * hullPitch + sgn * spec.trackCenterX * hullRoll)
          : undefined;
        tr.updateLinks(sArr[ti], sagScale, sArr[ti] * 3.8, rippleAmp, groundLocalFn);
      }

      // 5. Turret patrol sweep & subtle gyro-stabilized gun elevation
      if (state.turretSweep) turretPhase += dt * 0.52;
      turretPivot.rotation.y = Math.sin(turretPhase) * 0.42;
      gunPitchPivot.rotation.x = baseGunPitch - 0.03 * Math.sin(turretPhase * 2.1) - hullPitch * 0.65;

      // 6. Main gun recoil & crisp flat-PBR muzzle flash
      if (recoilTimer >= 0) {
        recoilTimer += dt;
        const dur = 1.25;
        if (recoilTimer >= dur) {
          recoilTimer = -1;
          barrelRecoil.position.z = baseBarrelZ;
          muzzleFlash.visible = false;
          muzzleFlash.scale.setScalar(0.0001);
        } else if (recoilTimer < 0.075) {
          const t = recoilTimer / 0.075;
          barrelRecoil.position.z = baseBarrelZ - recoilDist * Math.sin(t * Math.PI * 0.5);
          muzzleFlash.visible = recoilTimer < 0.065;
          const sc = 0.75 + 0.55 * Math.sin(t * Math.PI);
          muzzleFlash.scale.set(sc, sc, sc * 1.25);
        } else {
          const t = (recoilTimer - 0.075) / (dur - 0.075);
          const easeOut = 1 - Math.pow(1 - t, 3);
          barrelRecoil.position.z = baseBarrelZ - recoilDist * (1 - easeOut);
          muzzleFlash.visible = false;
          muzzleFlash.scale.setScalar(0.0001);
        }
      }
    },
  };

  return state;
}

/** Convenience helper returning a Vec3 offset (keeps imports clean for tankModels.ts). */
export function tankVec(x: number, y: number, z: number): THREE.Vector3 {
  return v3(x, y, z);
}

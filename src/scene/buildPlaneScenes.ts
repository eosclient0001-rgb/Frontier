import * as THREE from 'three';
import { buildAirlinerJet, buildTurboprop } from './aircraftCommercial';
import { buildMilitaryCargo } from './aircraftMilitary';
import {
  buildB17Fortress,
  buildBf109,
  buildP38Lightning,
  buildSpitfire,
  buildWW2Fighter,
  buildWW2Transport,
} from './aircraftWW2';
import { buildGlidingBirds, buildGodRays, buildSkyDome, buildSmokePlume, buildSuspendedParticles } from './atmosphere';
import {
  addAsphaltRubble,
  addAtcTower,
  addBurntCar,
  addCrashDebris,
  addEmberPile,
  addFernCluster,
  addHangingVine,
  addPalmTree,
  addQuonsetHangar,
  addReedPatch,
  addRuinedBuilding,
  addStreetLamp,
  addTrafficCone,
  addTropicalTree,
} from './envProps';
import { MeshBatcher, computeSceneStats, v3 } from './geom';
import {
  MaterialLibrary,
  PLANE_ARCTIC_MOODS,
  PLANE_CITY_MOODS,
  PLANE_DESERT_MOODS,
  PLANE_JUNGLE_MOODS,
  type MaterialKey,
} from './materials';
import { buildRaceTrackSystem, extractWorldPortal } from './raceTrack';
import { clamp, createRng, fbm2D, lerp } from './rng';
import { addSedimentDrift, buildDesertRocks, buildTerrainMesh } from './terrain';
import {
  DEFAULT_DAMAGE,
  type AnimatedRig,
  type BuiltScene,
  type CameraPreset,
  type DamageConfig,
  type HeightFn,
  type LightingMood,
  type RacePortal,
  type SceneId,
} from './types';

/** Subdivided flat horizontal quad grid so giant ground/water planes never suffer near-plane culling or shadow acne. */
function addFlatGrid(
  b: MeshBatcher,
  mat: MaterialKey,
  x0: number,
  x1: number,
  z0: number,
  z1: number,
  y: number,
  nx: number,
  nz: number
): void {
  for (let iz = 0; iz < nz; iz++) {
    const za = lerp(z0, z1, iz / nz);
    const zb = lerp(z0, z1, (iz + 1) / nz);
    for (let ix = 0; ix < nx; ix++) {
      const xa = lerp(x0, x1, ix / nx);
      const xb = lerp(x0, x1, (ix + 1) / nx);
      b.addFlatQuad(mat, v3(xa, y, za), v3(xa, y, zb), v3(xb, y, zb), v3(xb, y, za));
    }
  }
}

function makePlaneRaceTrack(
  sceneName: string,
  root: THREE.Group,
  fxGroup: THREE.Group,
  animated: AnimatedRig[],
  orderedObjs: THREE.Object3D[],
  yAt: (x: number, z: number) => number,
  closed: boolean
) {
  const portals: RacePortal[] = [];
  const waypoints: [number, number, number][] = [];
  let prev = v3(0, 0, 55);
  for (const obj of orderedObjs) {
    const pf = extractWorldPortal(obj, false);
    const pr = extractWorldPortal(obj, true);
    if (!pf || !pr) continue;
    const p = prev.distanceToSquared(v3(...pf.entry)) <= prev.distanceToSquared(v3(...pr.entry)) ? pf : pr;
    const eV = v3(...p.entry), cV = v3(...p.center), xV = v3(...p.exit);
    const dIn = new THREE.Vector3().subVectors(eV, cV).setY(0).normalize();
    const dOut = new THREE.Vector3().subVectors(xV, cV).setY(0).normalize();
    const a = eV.clone().addScaledVector(dIn, 6.5);
    const b = xV.clone().addScaledVector(dOut, 6.5);
    portals.push(p);
    waypoints.push(
      [a.x, Math.max(eV.y, yAt(a.x, a.z) + 0.8), a.z],
      [eV.x, Math.max(eV.y, yAt(eV.x, eV.z) + 0.8), eV.z],
      [cV.x, Math.max(cV.y, yAt(cV.x, cV.z) + 0.7), cV.z],
      [xV.x, Math.max(xV.y, yAt(xV.x, xV.z) + 0.8), xV.z],
      [b.x, Math.max(xV.y, yAt(b.x, b.z) + 0.8), b.z]
    );
    prev = b;
  }
  const race = buildRaceTrackSystem(sceneName, root, waypoints, portals, closed && portals.length >= 2, false);
  fxGroup.add(race.overlayGroup);
  animated.push(race.rig);
  return race;
}

function finalizePlaneScene(
  id: SceneId,
  title: string,
  subtitle: string,
  exportName: string,
  root: THREE.Group,
  fxGroup: THREE.Group,
  cameras: CameraPreset[],
  moods: LightingMood[],
  animated: AnimatedRig[],
  race: ReturnType<typeof makePlaneRaceTrack>
): BuiltScene {
  root.updateMatrixWorld(true);
  return {
    id,
    title,
    subtitle,
    variant: 'desert',
    root,
    fxGroup,
    cameras,
    moods,
    defaultMoodId: moods[0].id,
    stats: computeSceneStats(root),
    animated,
    exportName,
    raceTrack: race.trackData,
    raceController: race.controller,
  };
}

/* ============================================================================
 * 1. DESERT BONEYARD CRASH SCENE (Refs 1, 2 & 3!)
 * ============================================================================ */
export function buildPlaneDesertScene(mats: MaterialLibrary, damage: DamageConfig = DEFAULT_DAMAGE): BuiltScene {
  const root = new THREE.Group();
  root.name = 'PlaneDesertBoneyardScene';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_PlaneDesert';
  const animated: AnimatedRig[] = [];

  // Sweeping golden Sahara/Mojave sand dunes with a natural alkali flat pocket for the turboprop (Ref 2!)
  const heightFn: HeightFn = (x, z) => {
    const r = Math.hypot(x, z);
    const dp = Math.hypot(x + 28, z - 22);
    const flatPocket = Math.exp(-(dp * dp) / 460);
    const ridge1 = Math.sin(x * 0.048 + z * 0.022 + 0.6) * 2.8;
    const ridge2 = Math.sin(x * 0.021 - z * 0.052) * 2.1;
    const detail = fbm2D(x * 0.025, z * 0.025, 4, 901) * 2.4;
    const rim = Math.max(0, (r - 68) * 0.16);
    const h = (ridge1 + ridge2 + detail) * (1 - flatPocket * 0.88) + rim;
    return h - 0.8;
  };
  const terrain = buildTerrainMesh('DesertDunes_Terrain', heightFn, mats.get('sand_dune'), 260, 112, 'sand_dune');
  root.add(terrain);

  // Seamless dry playa pocket beneath the turboprop is sculpted into heightFn (no hard disc rim!)
  const db = new MeshBatcher();

  // HERO (Ref 3!): Commercial 737/A320 jetliner buried belly-deep in golden sand dunes with exposed radome & detached turbofan!
  const airliner = buildAirlinerJet(mats, 'desert', damage, {
    split: false,
    exposedRadome: true,
    detachPortEngine: true,
  });
  airliner.group.position.set(2, heightFn(2, -4) - 1.05, -4);
  airliner.group.rotation.set(-0.08, -0.34, 0.18);
  root.add(airliner.group);

  // Sweeping wind-blown sand drifts swallowing the airliner's tail, wings & detached turbofan (Ref 3!)
  for (const [x, z, rx, h, rz, yaw] of [
    [6.5, -14.5, 11.5, 2.85, 7.2, -0.4],   // sand burying mid-aft fuselage!
    [-10.5, -4.5, 9.2, 2.15, 6.4, 0.3],    // burying starboard wing
    [11.5, -2.0, 6.5, 1.35, 5.2, -0.5],    // around detached engine
    [-1.5, 11.5, 5.8, 1.15, 4.4, 0.2],     // around exposed nose radome
  ] as const) {
    db.pushTransform([x, heightFn(x, z) - 0.18, z], [0, yaw, 0]);
    addSedimentDrift(db, 'sand_drift', rx, h, rz, Math.round(Math.abs(x * 13 + z * 7)));
    db.popMatrix();
  }

  // SECONDARY (Ref 2!): Sun-bleached white regional turboprop on the flat arid salt pan!
  const turboprop = buildTurboprop(mats, 'desert', damage);
  turboprop.position.set(-28, heightFn(-28, 22) - 0.18, 22);
  turboprop.rotation.set(0.05, 0.72, -0.14);
  root.add(turboprop);

  // SECONDARY (Ref 1!): Olive/ochre WW2 C-47 / DC-3 taildragger nose-up in tall dry scrub grass!
  const c47 = buildWW2Transport(mats, 'desert', damage);
  c47.position.set(34, heightFn(34, 18) - 0.12, 18);
  c47.rotation.set(-0.22, -1.05, 0.08);
  root.add(c47);
  addReedPatch(db, v3(34, heightFn(34, 18), 18), 10.5, 1.65, 52, 'grass_dry', 1101);
  addReedPatch(db, v3(29, heightFn(29, 23), 23), 5.5, 1.45, 28, 'jungle_moss', 1102);

  // Additional boneyard eras: P-38 Lightning, P-51D Mustang, & Spitfire Mk IX!
  const p38 = buildP38Lightning(mats, 'desert', damage);
  p38.position.set(-34, heightFn(-34, -24) - 0.14, -24);
  p38.rotation.set(0.05, 0.95, 0.18);
  root.add(p38);

  const p51 = buildWW2Fighter(mats, 'desert', damage);
  p51.position.set(28, heightFn(28, -28) - 0.18, -28);
  p51.rotation.set(-0.08, -2.15, -0.22);
  root.add(p51);

  const spitfire = buildSpitfire(mats, 'desert', damage);
  spitfire.position.set(6, heightFn(6, 30) - 0.08, 30);
  spitfire.rotation.set(-0.10, -0.68, -0.24);
  root.add(spitfire);

  // Scattered debris & desert sandstone outcrops
  addCrashDebris(db, 2, -2, heightFn, 18, 22, 1301, 'air_white', 'air_alu_bare');
  addCrashDebris(db, -28, 22, heightFn, 14, 18, 1302, 'air_white_dirty', 'air_alu_dull');
  addCrashDebris(db, 34, 18, heightFn, 12, 12, 1303, 'air_olive', 'air_ochre');
  root.add(db.build('PlaneDesert_DriftsAndDebris', mats));
  root.add(buildDesertRocks(mats, heightFn, [{ cx: 2, cz: -4, yaw: -0.34, halfLen: 22, halfBeam: 18, scourDepth: 0, driftHeight: 0, driftSide: 1 }]));

  // Non-exported sky dome & golden blowing desert dust
  const sky = buildSkyDome(PLANE_DESERT_MOODS[0], false);
  const dust = buildSuspendedParticles('dust', 420);
  fxGroup.add(sky.group, dust.group);
  fxGroup.userData.applyMood = sky.applyMood;
  animated.push(dust.rig);

  const race = makePlaneRaceTrack('plane_desert_scene', root, fxGroup, animated, [airliner.group, c47, turboprop], heightFn, true);
  const cameras: CameraPreset[] = [
    { id: 'hero', label: 'Buried Airliner', position: [12, heightFn(12, 23) + 6.8, 23], target: [2, heightFn(2, -4) + 2.2, 2], fov: 46 },
    { id: 'overview', label: 'Boneyard Wide', position: [0, 34, 78], target: [0, 2, 2], fov: 48 },
    { id: 'turboprop', label: 'Salt-Pan Turboprop', position: [-14, heightFn(-14, 42) + 5.8, 42], target: [-28, heightFn(-28, 22) + 2.2, 22], fov: 44 },
    { id: 'c47', label: 'C-47 Skytrain', position: [21, heightFn(21, 30) + 2.8, 30], target: [34, heightFn(34, 18) + 2.4, 18], fov: 44 },
    { id: 'p38', label: 'P-38 Lightning', position: [-20, heightFn(-20, -14) + 4.5, -14], target: [-34, heightFn(-34, -24) + 1.5, -24], fov: 44 },
  ];
  return finalizePlaneScene('plane-desert', 'Desert Boneyard', '6 Crashed Aircraft · Sahara & Alkali Flats', 'plane_desert_scene', root, fxGroup, cameras, PLANE_DESERT_MOODS, animated, race);
}

/* ============================================================================
 * 2. OVERGROWN JUNGLE CRASH SCENE (Refs 6 & 1!)
 * ============================================================================ */
export function buildPlaneJungleScene(mats: MaterialLibrary, damage: DamageConfig = DEFAULT_DAMAGE): BuiltScene {
  const root = new THREE.Group();
  root.name = 'PlaneJungleCrashScene';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_PlaneJungle';
  const animated: AnimatedRig[] = [];

  // Lush river valley with a shallow muddy winding creek down x ≈ sin(z * 0.05) * 6
  const creekX = (z: number) => Math.sin(z * 0.045) * 5.5;
  const heightFn: HeightFn = (x, z) => {
    const dc = Math.abs(x - creekX(z));
    const bank = clamp((dc - 6.5) / 14.0, 0, 1);
    const bankS = bank * bank * (3 - 2 * bank);
    const hills = fbm2D(x * 0.032, z * 0.032, 4, 606) * 4.5 * bankS;
    const rim = Math.max(0, (Math.hypot(x, z) - 52) * 0.24);
    return -0.55 + bankS * 3.8 + hills + rim;
  };
  root.add(buildTerrainMesh('JungleValley_Terrain', heightFn, mats.get('jungle_moss'), 220, 96, 'jungle_moss'));

  // Shallow reflective muddy jungle creek plane (y = 0.08, subdivided 36x36 grid for seamless near-camera water)
  const wb = new MeshBatcher();
  addFlatGrid(wb, 'jungle_water', -90, 90, -90, 90, 0.08, 36, 36);
  root.add(wb.build('JungleCreek_Water', mats, false, true));

  // HERO (Ref 6!): Split crimson-stripe commercial jetliner across the jungle river + arched wing bridge + gear in water!
  const airliner = buildAirlinerJet(mats, 'jungle', damage, {
    split: true,
    exposedRadome: true,
    detachStarboardWing: true,
    detachGear: true,
  });
  airliner.foreGroup.position.set(-6.8, 2.05, -5.5);
  airliner.foreGroup.rotation.set(0.14, 0.88, -0.28); // crimson stripe & oval windows + nose tilted high on mossy left bank!
  airliner.aftGroup.position.set(9.8, 0.45, -17.5);
  airliner.aftGroup.rotation.set(-0.08, -0.36, 0.22);  // rear section downstream with gaping round cross-section!
  if (airliner.detachedWing) {
    // Dramatic snapped main wing arching overhead like a bridge across the creek (Ref 6!)
    airliner.detachedWing.position.set(-1.2, 4.2, -3.2);
    airliner.detachedWing.rotation.set(0.12, 0.28, -0.44);
  }
  if (airliner.detachedGear) {
    airliner.detachedGear.position.set(3.2, -0.05, 7.6); // twin tires resting in shallow river water!
    airliner.detachedGear.rotation.set(0.25, 0.6, 0.15);
  }
  root.add(airliner.group);

  // SECONDARY crashes tucked into the overgrown jungle banks: C-47 (Ref 1), WW2 Fighter, & WW1 Heavy Bomber!
  const c47 = buildWW2Transport(mats, 'jungle', damage);
  c47.position.set(26, heightFn(26, 12) + 0.15, 12);
  c47.rotation.set(-0.18, -1.35, 0.16);
  root.add(c47);

  const b17 = buildB17Fortress(mats, 'jungle', damage);
  b17.position.set(-28, heightFn(-28, 18) + 0.18, 18);
  b17.rotation.set(-0.08, 1.15, -0.18);
  root.add(b17);

  const p51 = buildWW2Fighter(mats, 'jungle', damage);
  p51.position.set(-18, heightFn(-18, -28) + 0.15, -28);
  p51.rotation.set(0.12, 0.45, 0.34);
  root.add(p51);

  // Lush rainforest trees, palms, ferns, reeds, mossy boulders, & hanging vines!
  const fb = new MeshBatcher();
  const rng = createRng(6606);
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const d = lerp(16, 62, Math.sqrt(rng()));
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (Math.abs(x - creekX(z)) < 7.2) continue; // keep river view corridor & sightlines clear!
    if (Math.hypot(x - 26, z - 12) < 12 || Math.hypot(x + 28, z - 18) < 10) continue;
    if (Math.hypot(x, z - 18) < 13) continue; // clear hero camera corridor!
    if (Math.hypot(x, z - 36) < 12) continue; // clear overview camera corridor!
    const y = heightFn(x, z);
    if (i % 2 === 0) {
      addPalmTree(fb, v3(x, y - 0.1, z), lerp(9.5, 16.5, rng()), rng() * Math.PI * 2, 7000 + i);
    } else {
      addTropicalTree(fb, v3(x, y - 0.1, z), lerp(11.5, 19.5, rng()), 7100 + i);
    }
  }
  // Foreground ferns & riverbank reeds (framing Ref 6 camera!)
  for (let i = 0; i < 28; i++) {
    const x = (rng() - 0.5) * 48;
    const z = (rng() - 0.5) * 48;
    const y = heightFn(x, z);
    if (y > -0.1 && y < 4.5) {
      addFernCluster(fb, v3(x, y, z), lerp(1.1, 2.4, rng()), 7200 + i);
    }
  }
  addReedPatch(fb, v3(-4.5, 0.0, 9.5), 3.8, 1.45, 26, 'jungle_leaf_mid', 7250);
  addReedPatch(fb, v3(5.8, 0.0, 6.2), 3.5, 1.35, 24, 'jungle_leaf_bright', 7251);
  // Hanging mossy vines draping off the arched snapped wing & forward fuselage!
  for (let k = 0; k < 8; k++) {
    const vx = lerp(-10, 4, k / 7);
    const vy = lerp(8.5, 2.2, k / 7);
    const vz = lerp(-6, -1.5, k / 7);
    addHangingVine(fb, v3(vx, vy, vz), v3(vx + (rng() - 0.5) * 1.4, vy - lerp(1.8, 3.8, rng()), vz + (rng() - 0.5) * 1.4), 0.35, 0.032);
  }
  // Mossy river boulders & crash debris (7-arg addRock avoids empty-bucket NaN)
  for (let i = 0; i < 18; i++) {
    const x = (rng() - 0.5) * 44;
    const z = (rng() - 0.5) * 44;
    const y = heightFn(x, z);
    const r = lerp(0.65, 2.1, rng());
    fb.pushTransform([x, y + r * 0.25, z]);
    fb.addRock(i % 2 === 0 ? 'jungle_rock' : 'jungle_moss', r, r * 0.6, r * 0.85, (nx, ny, nz) => 1 + fbm2D(nx * 2 + i, nz * 2 + ny, 3, 7300 + i) * 0.3, 7, 5);
    fb.popMatrix();
  }
  addCrashDebris(fb, 2, -2, heightFn, 16, 18, 7401, 'air_white_dirty', 'air_alu_dull');
  root.add(fb.build('Jungle_FoliageAndDebris', mats));

  // Sky dome, emerald-gold canopy volumetric sun shafts, floating spores, & gliding white jungle birds (Ref 6!)
  const sky = buildSkyDome(PLANE_JUNGLE_MOODS[0], false);
  const rays = buildGodRays(
    [
      { x: 0, z: -2, topR: 3.5, botR: 11, height: 34, phase: 0.2 },
      { x: -10, z: -10, topR: 4.0, botR: 12, height: 36, phase: 1.7 },
      { x: 10, z: -12, topR: 3.2, botR: 10, height: 32, phase: 3.1 },
    ],
    PLANE_JUNGLE_MOODS[0].godRayColor,
    PLANE_JUNGLE_MOODS[0].godRayOpacity
  );
  const spores = buildSuspendedParticles('spores', 360);
  const birds = buildGlidingBirds(v3(2, 11, -6), 14, 18, '#f0f2e8', 7500);
  fxGroup.add(sky.group, rays.group, spores.group, birds.group);
  fxGroup.userData.applyMood = (mood: LightingMood, dir: THREE.Vector3) => {
    sky.applyMood(mood, dir);
    rays.applyMood(mood);
  };
  animated.push(rays.rig, spores.rig, birds.rig);

  const race = makePlaneRaceTrack('plane_jungle_scene', root, fxGroup, animated, [airliner.foreGroup, c47], heightFn, true);
  const cameras: CameraPreset[] = [
    { id: 'hero', label: 'River Crash (Ref)', position: [2.8, 2.6, 17.5], target: [-0.8, 3.8, -6.5], fov: 52 },
    { id: 'overview', label: 'Canopy Wide', position: [0, 19, 36], target: [0, 3, -6], fov: 50 },
    { id: 'c47', label: 'Overgrown C-47', position: [12, 5.5, 24], target: [26, heightFn(26, 12) + 2.2, 12], fov: 46 },
    { id: 'ww1', label: 'WW1 Bomber', position: [-14, 7.2, 28], target: [-28, heightFn(-28, 18) + 2.5, 18], fov: 46 },
  ];
  return finalizePlaneScene('plane-jungle', 'Overgrown Jungle', '4 Crashed Aircraft · Misty River Valley', 'plane_jungle_scene', root, fxGroup, cameras, PLANE_JUNGLE_MOODS, animated, race);
}

/* ============================================================================
 * 3. FROZEN ARCTIC AIRFIELD CRASH SCENE (Ref 5!)
 * ============================================================================ */
export function buildPlaneArcticScene(mats: MaterialLibrary, damage: DamageConfig = DEFAULT_DAMAGE): BuiltScene {
  const root = new THREE.Group();
  root.name = 'PlaneArcticAirfieldScene';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_PlaneArctic';
  const animated: AnimatedRig[] = [];

  // Flat wind-swept snowy runway apron surrounded by jagged blue-grey snow mountains
  const heightFn: HeightFn = (x, z) => {
    const r = Math.hypot(x, z);
    const apron = clamp((r - 38) / 28, 0, 1);
    const apS = apron * apron * (3 - 2 * apron);
    const rwMask = Math.abs(x) < 13.5 && Math.abs(z + 4) < 65 ? 0 : 1;
    const drift = fbm2D(x * 0.04, z * 0.04, 4, 505) * (0.42 * rwMask + apS * 4.2);
    const mtn = Math.max(0, (r - 68) * 0.34) * (0.65 + 0.5 * Math.sin(Math.atan2(z, x) * 5 + 1.1));
    return (rwMask === 0 ? -0.18 : 0.08) + drift + mtn;
  };
  root.add(buildTerrainMesh('ArcticTundra_Terrain', heightFn, mats.get('arctic_snow'), 260, 108, 'arctic_snow'));

  const ab = new MeshBatcher();
  // Cracked partially snow-buried asphalt runway strip (subdivided grid!) + crisp snow-white centerline dashes
  addFlatGrid(ab, 'arctic_runway', -13, 13, -68, 60, 0.06, 6, 26);
  for (let rz = -56; rz <= 50; rz += 12) {
    ab.addBox('arctic_snow', 0.85, 0.06, 6.2, 0, 0.11, rz);
  }
  // Sculpted snowbanks & plowed drifts matching terrain snow (soft seamless blend!)
  for (const [x, z, rx, h, rz, yaw] of [
    [-7, 12, 8.5, 1.15, 5.2, 0.4],
    [15, -4, 9.5, 1.35, 6.2, -0.3],
    [-16, -12, 11, 1.55, 7.2, 0.6],
    [9, 22, 7.2, 0.95, 4.8, -0.5],
  ] as const) {
    ab.pushTransform([x, -0.05, z], [0, yaw, 0]);
    addSedimentDrift(ab, 'arctic_snow', rx, h, rz, Math.round(Math.abs(x * 11 + z * 5)));
    ab.popMatrix();
  }

  // HERO (Ref 5!): Massive modern tactical T-tail cargo transport (C-17 / A400M) crashed across the snowy runway!
  const cargo = buildMilitaryCargo(mats, 'arctic', damage);
  cargo.position.set(0, -0.12, -2);
  cargo.rotation.set(0.02, -0.52, -0.06);
  root.add(cargo);

  // Warm glowing ember fire pile beneath the port wing root (exact focal light from Ref 5!)
  const firePos = v3(6.8, 0.12, -1.5);
  addEmberPile(ab, firePos, 1.25);

  // SECONDARY Arctic crashes: Bf 109G skidded into snowbank, Polar C-47 near hangar, & Regional Turboprop!
  const bf109 = buildBf109(mats, 'arctic', damage);
  bf109.position.set(-28, heightFn(-28, -22) - 0.04, -22);
  bf109.rotation.set(-0.12, 1.05, 0.16);
  root.add(bf109);

  const c47 = buildWW2Transport(mats, 'arctic', damage);
  c47.position.set(-34, heightFn(-34, 16) + 0.10, 16);
  c47.rotation.set(-0.14, 0.65, -0.10);
  root.add(c47);

  const tp = buildTurboprop(mats, 'arctic', damage);
  tp.position.set(34, heightFn(34, -26) + 0.05, -26);
  tp.rotation.set(0.06, -1.85, 0.14);
  root.add(tp);

  // Airfield structures matching Ref 5: arched Quonset hangar left-rear, ATC tower right-rear, cones & debris!
  addQuonsetHangar(ab, v3(-34, heightFn(-34, -4), -4), 0.35, 16, 7.5, 22);
  addAtcTower(ab, v3(28, heightFn(28, -6), -6), -0.45, 22);
  // White arctic radar dome
  ab.pushTransform([38, heightFn(38, 8), 8]);
  ab.addCylinder('city_concrete', 2.4, 2.8, 3.2, 8, 0, 1.6, 0);
  ab.addSphere('radome_white', 3.4, 12, 9, 0, 5.4, 0);
  ab.popMatrix();
  // Orange traffic cones & scattered bent cargo/aluminum wreckage around nose (Ref 5!)
  addTrafficCone(ab, v3(-12.5, 0.1, 20.5));
  addTrafficCone(ab, v3(-11.2, 0.1, 18.8), true);
  addCrashDebris(ab, -2, 6, heightFn, 18, 26, 5101, 'air_cargo_grey', 'air_alu_dull');
  root.add(ab.build('Arctic_AirfieldAndDebris', mats));

  // Polar sunset sky, wind-driven snow, flickering fire/smoke plume, & circling dark arctic ravens (Ref 5!)
  const sky = buildSkyDome(PLANE_ARCTIC_MOODS[0], false);
  const snow = buildSuspendedParticles('snow', 560);
  const fire = buildSmokePlume(firePos, { height: 14, baseR: 0.9, topR: 3.8, count: 24, color: '#3b3f45', ember: true, windX: 0.35, opacity: 0.34, seed: 520 });
  const birds = buildGlidingBirds(v3(2, 16, -10), 18, 22, '#1e2228', 530);
  fxGroup.add(sky.group, snow.group, fire.group, birds.group);
  fxGroup.userData.applyMood = sky.applyMood;
  animated.push(snow.rig, fire.rig, birds.rig);

  const race = makePlaneRaceTrack('plane_arctic_scene', root, fxGroup, animated, [cargo, tp, c47], heightFn, true);
  const cameras: CameraPreset[] = [
    { id: 'hero', label: 'T-Tail Dusk (Ref)', position: [-2.5, 3.6, 36.5], target: [2.5, 5.2, -6.0], fov: 50 },
    { id: 'overview', label: 'Airfield Wide', position: [18, 32, 68], target: [0, 4, -4], fov: 48 },
    { id: 'ramp', label: 'Rear Cargo Ramp', position: [-18, 4.2, -24], target: [-2, 3.2, -6], fov: 46 },
    { id: 'jet', label: 'Stealth Fighter', position: [-16, 4.5, -14], target: [-28, 1.8, -22], fov: 44 },
  ];
  return finalizePlaneScene('plane-arctic', 'Frozen Airfield', '4 Crashed Aircraft · Polar Twilight Runway', 'plane_arctic_scene', root, fxGroup, cameras, PLANE_ARCTIC_MOODS, animated, race);
}

/* ============================================================================
 * 4. RUINED CITY AVENUE CRASH SCENE (Ref 4!)
 * ============================================================================ */
export function buildPlaneCityScene(mats: MaterialLibrary, damage: DamageConfig = DEFAULT_DAMAGE): BuiltScene {
  const root = new THREE.Group();
  root.name = 'PlaneCityCrashScene';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_PlaneCity';
  const animated: AnimatedRig[] = [];

  const flatY: HeightFn = () => 0;
  const cb = new MeshBatcher();
  // Subdivided dark wet charcoal asphalt avenue + raised concrete sidewalks (never near-plane dropped!)
  addFlatGrid(cb, 'city_asphalt', -55, 55, -75, 75, 0.0, 16, 24);
  for (const side of [-1, 1] as const) {
    const sx0 = side === 1 ? 11 : -47;
    const sx1 = side === 1 ? 47 : -11;
    addFlatGrid(cb, 'city_concrete', sx0, sx1, -75, 75, 0.24, 6, 22);
    for (let kz = -75; kz < 75; kz += 10) {
      cb.addBox('city_concrete_dark', 0.24, 0.24, 10, side * 11, 0.12, kz + 5);
    }
  }
  // Faded white crosswalk zebra stripes in foreground (Ref 4!) & double-yellow center lane lines
  for (let cx = -9.5; cx <= 9.5; cx += 2.2) {
    cb.addBox('city_stripe_white', 1.15, 0.04, 4.2, cx, 0.02, 22.5);
  }
  for (const dx of [-0.22, 0.22]) {
    cb.addBox('city_stripe_yellow', 0.16, 0.04, 110, dx, 0.02, -4);
  }

  // Towering flanking weathered stone, brick & concrete city buildings (canyon silhouette, Ref 4!)
  const wallMats = ['city_concrete', 'city_limestone', 'city_brick', 'city_concrete_dark'] as const;
  const leftSpecs: Array<[number, number, number, number]> = [
    [-22, 20, 18, 28], [-22, -2, 20, 38], [-22, -26, 22, 46], [-22, -50, 20, 56],
  ];
  const rightSpecs: Array<[number, number, number, number]> = [
    [22, 22, 18, 30], [22, 0, 20, 36], [22, -24, 22, 44], [22, -48, 20, 54],
  ];
  leftSpecs.forEach(([x, z, d, h], i) => {
    addRuinedBuilding(cb, x, z, 19, d, h, wallMats[i % wallMats.length], 1, 4100 + i, {
      waterTower: i === 1,
      ruinedTop: i === 2,
    });
  });
  rightSpecs.forEach(([x, z, d, h], i) => {
    addRuinedBuilding(cb, x, z, 19, d, h, wallMats[(i + 1) % wallMats.length], -1, 4200 + i, {
      sign: i === 1, // vertical hotel blade sign matching Ref 4!
      waterTower: i === 2,
      ruinedTop: i === 0,
    });
  });
  // Distant hazy skyscraper backdrop down the avenue end
  addRuinedBuilding(cb, -9, -76, 18, 16, 68, 'city_concrete', 1, 4301);
  addRuinedBuilding(cb, 14, -82, 20, 18, 76, 'city_glass_tower', -1, 4302);

  // HERO (Ref 4!): Split commercial navy-stripe jetliner slammed down the middle of the downtown avenue!
  const airliner = buildAirlinerJet(mats, 'city', damage, {
    split: true,
    exposedRadome: true,
    detachPortEngine: true,
  });
  airliner.foreGroup.position.set(-1.5, -0.05, 0.5);
  airliner.foreGroup.rotation.set(0.05, -0.22, -0.14); // nose skewed right across the crosswalk!
  airliner.aftGroup.position.set(1.8, -0.10, -2.5);
  airliner.aftGroup.rotation.set(-0.02, 0.14, 0.12);   // jagged snapped mid-fuselage angle!
  if (airliner.detachedEngine) {
    airliner.detachedEngine.position.set(4.8, 0.35, 3.2);
    airliner.detachedEngine.rotation.set(0.12, -0.45, -0.35);
  }
  root.add(airliner.group);

  // SECONDARY crashes down the ruined avenue block: P-38 Lightning & Regional Turboprop!
  const p38City = buildP38Lightning(mats, 'city', damage);
  p38City.position.set(-1.5, 0.08, -36);
  p38City.rotation.set(0.04, 0.68, -0.18);
  root.add(p38City);

  const tp = buildTurboprop(mats, 'city', damage);
  tp.position.set(3.5, 0.05, -58);
  tp.rotation.set(0.04, -0.82, 0.18);
  root.add(tp);

  // Streetlamps, burnt-out sedan husks, traffic cones, buckled asphalt slabs, & debris (Ref 4!)
  for (const lz of [28, 12, -6, -24, -42]) {
    addStreetLamp(cb, v3(-11.4, 0.24, lz), 1, lz === 12 || lz === -6);
    addStreetLamp(cb, v3(11.4, 0.24, lz), -1, lz === -6);
  }
  addBurntCar(cb, v3(8.6, 0.0, 21.5), -0.32); // foreground right burnt sedan (Ref 4!)
  addBurntCar(cb, v3(-8.4, 0.0, 27.0), 0.18);
  addBurntCar(cb, v3(7.2, 0.0, -26.5), 1.95);
  addTrafficCone(cb, v3(1.4, 0.0, 19.8));
  addTrafficCone(cb, v3(-5.8, 0.0, 17.5), true);
  addTrafficCone(cb, v3(4.2, 0.0, 16.2));
  // Plowed-up shattered asphalt & concrete slabs in front of the crushed jetliner nose (Ref 4!)
  addAsphaltRubble(cb, -3.5, 16.5, 7.5, 6.2, 34, 4401);
  addAsphaltRubble(cb, 2.5, 2.0, 8.5, 9.0, 26, 4402);
  addCrashDebris(cb, 0, 2, flatY, 12, 24, 4403, 'air_white_soot', 'air_alu_dull');
  addEmberPile(cb, v3(3.2, 0.1, -6.5), 1.6);
  root.add(cb.build('City_AvenueAndProps', mats));

  // Overcast ash sky, floating ash motes, & billowing rising dark smoke plumes + fire glow (Ref 4!)
  const sky = buildSkyDome(PLANE_CITY_MOODS[0], false);
  const ash = buildSuspendedParticles('ash', 420);
  const smoke1 = buildSmokePlume(v3(2.8, 2.2, -5.5), { height: 34, baseR: 2.2, topR: 9.5, count: 42, color: '#222428', ember: true, windX: 0.18, windZ: -0.1, opacity: 0.44, seed: 450 });
  const smoke2 = buildSmokePlume(v3(-2.0, 2.8, 2.5), { height: 22, baseR: 1.5, topR: 6.2, count: 26, color: '#3b3e42', ember: false, windX: -0.12, opacity: 0.28, seed: 451 });
  fxGroup.add(sky.group, ash.group, smoke1.group, smoke2.group);
  fxGroup.userData.applyMood = sky.applyMood;
  animated.push(ash.rig, smoke1.rig, smoke2.rig);

  const race = makePlaneRaceTrack('plane_city_scene', root, fxGroup, animated, [airliner.foreGroup, tp], flatY, false);
  const cameras: CameraPreset[] = [
    { id: 'hero', label: 'Avenue Crash (Ref)', position: [2.2, 2.9, 29.5], target: [-0.8, 4.2, -4.0], fov: 54 },
    { id: 'overview', label: 'Canyon Aerial', position: [0, 38, 56], target: [0, 6, -12], fov: 50 },
    { id: 'break', label: 'Fuselage Break', position: [10.5, 4.2, 10.5], target: [0, 2.6, -2.5], fov: 48 },
    { id: 'fighter', label: 'Down-Block Jet', position: [7.5, 3.8, -22], target: [-1.5, 1.8, -36], fov: 46 },
  ];
  return finalizePlaneScene('plane-city', 'Ruined City', '3 Crashed Aircraft · Downtown Crash Canyon', 'plane_city_scene', root, fxGroup, cameras, PLANE_CITY_MOODS, animated, race);
}

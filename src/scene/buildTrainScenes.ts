import * as THREE from 'three';
import { buildGlidingBirds, buildGodRays, buildSkyDome, buildSmokePlume, buildSuspendedParticles } from './atmosphere';
import {
  addAsphaltRubble,
  addBurntCar,
  addFernCluster,
  addRuinedBuilding,
  addStreetLamp,
  addTrafficCone,
} from './envProps';
import { MeshBatcher, computeSceneStats, v3 } from './geom';
import { MaterialLibrary, PLANE_CITY_MOODS, PLANE_DESERT_MOODS, TRAIN_FOREST_MOODS, type MaterialKey } from './materials';
import { buildRaceTrackSystem, extractWorldPortal } from './raceTrack';
import { clamp, createRng, fbm2D, lerp, smoothstep } from './rng';
import { buildDesertRocks, buildTerrainMesh } from './terrain';
import { addOrganicLump, addShippingContainer, getTrainPalette } from './trainCommon';
import { buildBoxcar, buildCaboose, buildFlatcar, buildHopperCar, buildTankCar } from './trainFreight';
import { buildDieselLocomotive, buildPassengerCoach, buildSubwayEmu } from './trainLocomotives';
import { buildBulletTrain, buildElectricLocomotive, buildSteamLocomotive, buildSteamTender } from './trainNewLocos';
import {
  addBufferStop,
  addCatenaryPortal,
  addConcreteViaduct,
  addMossyLog,
  addPineTree,
  addRailCrossingSignal,
  addRailwayTelegraphPole,
  addSignalMast,
  addSteelTrussBridge,
  addStraightTrackSegment,
} from './trainTrack';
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

function makeTrainRaceTrack(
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
  let prev = v3(0, 0, 50);
  for (const obj of orderedObjs) {
    const pf = extractWorldPortal(obj, false);
    const pr = extractWorldPortal(obj, true);
    if (!pf || !pr) continue;
    const p = prev.distanceToSquared(v3(...pf.entry)) <= prev.distanceToSquared(v3(...pr.entry)) ? pf : pr;
    const eV = v3(...p.entry);
    const cV = v3(...p.center);
    const xV = v3(...p.exit);
    const dIn = new THREE.Vector3().subVectors(eV, cV).setY(0).normalize();
    const dOut = new THREE.Vector3().subVectors(xV, cV).setY(0).normalize();
    const a = eV.clone().addScaledVector(dIn, 6.5);
    const bPt = xV.clone().addScaledVector(dOut, 6.5);
    portals.push(p);
    waypoints.push(
      [a.x, Math.max(eV.y, yAt(a.x, a.z) + 0.8), a.z],
      [eV.x, Math.max(eV.y, yAt(eV.x, eV.z) + 0.8), eV.z],
      [cV.x, Math.max(cV.y, yAt(cV.x, cV.z) + 0.7), cV.z],
      [xV.x, Math.max(xV.y, yAt(xV.x, xV.z) + 0.8), xV.z],
      [bPt.x, Math.max(xV.y, yAt(bPt.x, bPt.z) + 0.8), bPt.z]
    );
    prev = bPt;
  }
  if (waypoints.length < 2) {
    waypoints.push([-12, yAt(-12, 20) + 1, 20], [0, yAt(0, 0) + 1, 0], [12, yAt(12, -20) + 1, -20]);
  }
  const race = buildRaceTrackSystem(sceneName, root, waypoints, portals, closed && portals.length >= 2, false);
  fxGroup.add(race.overlayGroup);
  animated.push(race.rig);
  return race;
}

function finalizeTrainScene(
  id: SceneId,
  title: string,
  subtitle: string,
  exportName: string,
  root: THREE.Group,
  fxGroup: THREE.Group,
  cameras: CameraPreset[],
  moods: LightingMood[],
  animated: AnimatedRig[],
  race: ReturnType<typeof makeTrainRaceTrack>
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
 * 1. COLLAPSED METRO — RUINED CITY APOCALYPSE
 * ============================================================================ */
export function buildTrainCityScene(mats: MaterialLibrary, damage: DamageConfig = DEFAULT_DAMAGE): BuiltScene {
  const root = new THREE.Group();
  root.name = 'TrainCityMetroScene';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_TrainCity';
  const animated: AnimatedRig[] = [];
  const flatY: HeightFn = () => 0;
  const pal = getTrainPalette('city', 'wrecked', 0, false);

  const b = new MeshBatcher();
  // Dark wet cracked asphalt avenue & raised concrete sidewalks (subdivided, never near-plane dropped)
  addFlatGrid(b, 'city_asphalt', -58, 58, -78, 78, 0.0, 16, 24);
  for (const side of [-1, 1] as const) {
    const sx0 = side === 1 ? 13.5 : -50;
    const sx1 = side === 1 ? 50 : -13.5;
    addFlatGrid(b, 'city_concrete', sx0, sx1, -78, 78, 0.26, 6, 22);
    for (let kz = -76; kz < 76; kz += 12) {
      b.addBox('city_concrete_dark', 0.26, 0.26, 12, side * 13.5, 0.13, kz + 6);
    }
  }
  // Crosswalk zebra stripes in foreground + faded double-yellow centerline
  for (let cx = -11.5; cx <= 11.5; cx += 2.2) {
    b.addBox('city_stripe_white', 1.15, 0.04, 4.2, cx, 0.02, 34.0);
    b.addBox('city_stripe_white', 1.15, 0.04, 4.2, cx, 0.02, -46.0);
  }
  for (const dx of [-0.22, 0.22]) {
    b.addBox('city_stripe_yellow', 0.16, 0.04, 130, dx, 0.02, -2);
  }

  // Towering flanking ruined downtown brick/limestone/concrete buildings framing the canyon
  const wallMats = ['city_concrete', 'city_limestone', 'city_brick', 'city_concrete_dark'] as const;
  const specs: Array<[number, number, number, number, 1 | -1, number, boolean, boolean]> = [
    [-26, 44, 22, 26, 1, 34, true, false],
    [-27, 14, 24, 28, 1, 42, true, true],
    [-26, -18, 22, 28, 1, 30, false, false],
    [-27, -50, 24, 30, 1, 48, true, true],
    [26, 46, 22, 24, -1, 32, false, false],
    [27, 16, 24, 28, -1, 46, true, true],
    [26, -16, 22, 26, -1, 36, true, false],
    [27, -48, 24, 30, -1, 52, false, true],
  ];
  specs.forEach(([cx, cz, w, d, face, h, sign, wt], i) => {
    addRuinedBuilding(b, cx, cz, w, d, h, wallMats[i % wallMats.length], face, 5100 + i * 31, { sign, waterTower: wt, ruinedTop: i % 2 === 1 });
  });
  // Distant smog-veiled skyline backdrop tower closing the northern canyon
  addRuinedBuilding(b, -4, -92, 46, 22, 68, 'city_concrete_dark', 1, 5199, { ruinedTop: true });

  // Elevated concrete metro viaduct running along x = -3.4 at y = 6.4, collapsing at z = +2!
  const viaX = -3.4;
  const viaY = 6.4;
  b.pushTransform([viaX, viaY, 0]);
  addConcreteViaduct(b, -74, 2.0, 9.2, -viaY, 17);
  // Twin electrified third-rail subway tracks atop intact viaduct (east & west bounds)
  for (const tx of [-2.15, 2.15]) {
    b.pushTransform([tx, 0, 0]);
    addStraightTrackSegment(b, -74, 2.4, {
      variant: 'city',
      concreteTies: true,
      thirdRail: true,
      withBallast: false,
      seed: 5201 + tx * 10,
      warpEnd: true,
    });
    b.popMatrix();
  }
  // Overhead catenary portal gantries along the elevated viaduct
  for (let gz = -60; gz <= -4; gz += 24) {
    b.pushTransform([0, 0, gz]);
    addCatenaryPortal(b, 8.6, 5.8, pal, gz < -4 ? 24 : 0, gz === -4);
    b.popMatrix();
  }
  b.popMatrix();

  // Collapsed broken concrete viaduct span slammed down diagonally onto the avenue (z = 2 -> 21)!
  b.pushTransform([viaX + 0.35, viaY - 0.1, 2.0], [0.32, 0.08, -0.05]);
  const slabProf: Array<[number, number]> = [
    [-4.0, -1.35],
    [4.0, -1.35],
    [4.6, -0.55],
    [4.6, 0.65],
    [-4.6, 0.65],
    [-4.6, -0.55],
  ];
  b.addBox('city_concrete', 8.9, 1.35, 19.2, 0, -0.68, 9.6);
  for (const s of [-1, 1]) {
    b.addBox('city_concrete', 0.38, 1.25, 18.8, s * 4.35, 0.18, 9.4);
  }
  for (const tx of [-2.15, 2.15]) {
    b.pushTransform([tx, 0.12, 0]);
    addStraightTrackSegment(b, 0.2, 18.6, { variant: 'city', concreteTies: true, withBallast: false, warpEnd: true, seed: 5220 });
    b.popMatrix();
  }
  // Exposed twisted rebar rods sticking out of the fractured concrete break edge!
  for (let r = -3.8; r <= 3.8; r += 0.72) {
    b.addTube('train_rust_heavy', [v3(r, -0.4, 0), v3(r + 0.15, -0.65, -1.3)], 0.032, 5, true, true);
  }
  void slabProf;
  b.popMatrix();

  // Ground-level freight/transfer rail spur running along the east side of the avenue (x = +7.8)
  b.pushTransform([7.8, 0.16, 0]);
  addStraightTrackSegment(b, -68, 56, { variant: 'city', concreteTies: false, withBallast: true, seed: 5250, overgrowth: 0.22 });
  b.pushTransform([0, 0, 55.2]);
  addBufferStop(b);
  b.popMatrix();
  b.popMatrix();

  // Iconic railroad crossing signal guarding the foreground crosswalk at the freight spur!
  b.pushTransform([11.2, 0.22, 30.8], [0, -Math.PI, 0]);
  addRailCrossingSignal(b, pal, 0.18, true, 0.07);
  b.popMatrix();

  // Streetlamps, burnt-out sedan husks, traffic cones, cracked-asphalt rubble & sprouting urban weeds!
  for (const lz of [46, 26, 6, -14, -34, -54]) {
    addStreetLamp(b, v3(-13.8, 0.26, lz), 1, lz === 6 || lz === 26);
    addStreetLamp(b, v3(13.8, 0.26, lz), -1, lz === -14);
  }
  addBurntCar(b, v3(-9.2, 0.0, 29.5), 0.34);
  addBurntCar(b, v3(-4.2, 0.0, 39.8), -0.46);
  addBurntCar(b, v3(-10.1, 0.0, -8.5), 1.42);
  addTrafficCone(b, v3(1.8, 0.0, 31.2));
  addTrafficCone(b, v3(-6.2, 0.0, 33.4), true);
  addTrafficCone(b, v3(4.6, 0.0, 28.0));
  addAsphaltRubble(b, -1.8, 22.5, 7.2, 6.8, 36, 5301);
  addAsphaltRubble(b, -3.4, 2.5, 6.5, 5.2, 24, 5302);
  const rng = createRng(5350);
  for (let i = 0; i < 22; i++) {
    const fx = (rng() < 0.5 ? -1 : 1) * lerp(9.5, 13.0, rng());
    const fz = lerp(-42, 48, rng());
    addFernCluster(b, v3(fx, 0.22, fz), 0.48 + rng() * 0.42, 5360 + i);
  }
  // Spilled corrugated shipping container blocking part of the lower avenue
  b.pushTransform([5.6, 0.0, -2.5], [0, -0.32, 0]);
  addShippingContainer(b, 6.06, 'train_cont_teal', pal, 5390);
  b.popMatrix();

  root.add(b.build('City_MetroInfrastructure', mats));

  // Hero 3-car derailed subway EMU consist plunging nose-down off the collapsed elevated viaduct!
  const emuLead = buildSubwayEmu(mats, {
    variant: 'city',
    condition: 'wrecked',
    damage,
    carIndex: 0,
    liveryIndex: 0,
    doorOpen: 0.92,
    racePortal: true,
    lightsOn: false,
  });
  emuLead.group.position.set(viaX + 2.45, 3.22, 15.2);
  emuLead.group.rotation.set(0.29, 0.12, -0.06, 'YXZ');
  root.add(emuLead.group);

  const emuMid = buildSubwayEmu(mats, {
    variant: 'city',
    condition: 'wrecked',
    damage,
    carIndex: 1,
    liveryIndex: 0,
    doorOpen: 0.65,
  });
  emuMid.group.position.set(viaX + 2.15, viaY - 0.12, -3.2);
  emuMid.group.rotation.set(0.14, 0.04, -0.03, 'YXZ');
  root.add(emuMid.group);

  const emuRear = buildSubwayEmu(mats, {
    variant: 'city',
    condition: 'abandoned',
    damage,
    carIndex: 2,
    liveryIndex: 0,
    doorOpen: 0.35,
  });
  emuRear.group.position.set(viaX + 2.15, viaY, -23.6);
  root.add(emuRear.group);

  // Opposite-track abandoned high-speed Shinkansen N700S lead car halted on the intact westbound viaduct
  const emuWest = buildBulletTrain(mats, {
    variant: 'city',
    condition: 'abandoned',
    damage,
    carIndex: 3,
    liveryIndex: 0,
  });
  emuWest.group.position.set(viaX - 2.15, viaY, -28.0);
  root.add(emuWest.group);

  // Street-level east freight spur: wide-open drive-through boxcar & abandoned Siemens Vectron electric locomotive!
  const cityBox = buildBoxcar(mats, {
    variant: 'city',
    condition: 'wrecked',
    damage,
    carIndex: 0,
    doorOpen: 1.0,
    racePortal: true,
  });
  cityBox.group.position.set(7.8, 0.16, 17.5);
  root.add(cityBox.group);

  const cityLoco = buildElectricLocomotive(mats, {
    variant: 'city',
    condition: 'abandoned',
    damage,
    carIndex: 0,
    liveryIndex: 0,
  });
  cityLoco.group.position.set(7.8, 0.16, -24.5);
  root.add(cityLoco.group);

  // Overcast ash sky, floating ash motes, & billowing smoke plume rising from the crashed metro lead car
  const sky = buildSkyDome(PLANE_CITY_MOODS[0], false);
  const ash = buildSuspendedParticles('ash', 380);
  const smoke1 = buildSmokePlume(v3(0.4, 2.8, 17.5), {
    height: 30,
    baseR: 1.8,
    topR: 8.2,
    count: 34,
    color: '#25282c',
    ember: true,
    windX: 0.16,
    windZ: -0.08,
    opacity: 0.40,
    seed: 540,
  });
  fxGroup.add(sky.group, ash.group, smoke1.group);
  fxGroup.userData.applyMood = sky.applyMood;
  animated.push(ash.rig, smoke1.rig);

  const race = makeTrainRaceTrack('train_city_scene', root, fxGroup, animated, [cityBox.group, emuLead.group], flatY, false);
  const cameras: CameraPreset[] = [
    { id: 'hero', label: 'Viaduct Collapse', position: [6.8, 4.6, 47.0], target: [-1.0, 4.6, 4.0], fov: 50 },
    { id: 'overview', label: 'Avenue Aerial', position: [1.5, 25.0, 62.0], target: [-0.8, 4.8, -10.0], fov: 52 },
    { id: 'subway', label: 'Metro Plunge', position: [-10.5, 3.2, 27.5], target: [-0.8, 3.4, 10.0], fov: 48 },
    { id: 'crossing', label: 'Rail Crossing', position: [2.2, 2.4, 42.0], target: [8.8, 2.2, 22.0], fov: 46 },
    { id: 'loco', label: 'Freight Spur', position: [1.5, 3.4, -2.0], target: [7.8, 2.8, -22.0], fov: 46 },
  ];
  return finalizeTrainScene(
    'train-city',
    'Collapsed Metro',
    '6 Derailed Cars · Ruined Downtown Viaduct',
    'train_city_scene',
    root,
    fxGroup,
    cameras,
    PLANE_CITY_MOODS,
    animated,
    race
  );
}

/* ============================================================================
 * 2. DESERT DERAILMENT — JACKKNIFED FREIGHT CONSIST
 * ============================================================================ */
export function buildTrainDesertScene(mats: MaterialLibrary, damage: DamageConfig = DEFAULT_DAMAGE): BuiltScene {
  const root = new THREE.Group();
  root.name = 'TrainDesertDerailmentScene';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_TrainDesert';
  const animated: AnimatedRig[] = [];
  const pal = getTrainPalette('desert', 'wrecked', 0, false);

  // Sweeping golden Sahara/Mojave sand dunes with a graded flat railway right-of-way corridor down x = 0!
  const heightFn: HeightFn = (x, z) => {
    const corridor = smoothstep(5.5, 24.0, Math.abs(x));
    const ridge1 = Math.sin(x * 0.042 + z * 0.018 + 0.5) * 3.1;
    const ridge2 = Math.sin(x * 0.019 - z * 0.046) * 2.2;
    const detail = fbm2D(x * 0.032, z * 0.032, 3, 6101) * 1.45;
    const r = Math.hypot(x, z);
    const rim = smoothstep(64, 138, r) * 14.0;
    return (ridge1 + ridge2 + detail + rim) * corridor;
  };
  root.add(buildTerrainMesh('Desert_RailwayTerrain', heightFn, mats.get('sand_dune'), 280, 148, 'sand_dune'));
  root.add(buildDesertRocks(mats, heightFn, [
    { cx: 0, cz: 0, halfLen: 76, halfBeam: 18, yaw: 0, driftSide: 1, driftHeight: 0, scourDepth: 0 },
  ]));

  const b = new MeshBatcher();
  // Standard-gauge single-track sun-baked railway with broken/warped stretch through the derailment zone!
  b.pushTransform([0, 0.36, 0]);
  addStraightTrackSegment(b, -78, -28, { variant: 'desert', seed: 6201, warpEnd: true });
  addStraightTrackSegment(b, 32, 74, { variant: 'desert', seed: 6202 });
  // Broken isolated middle sleeper fragment inside the chaotic derailment scatter
  b.pushTransform([0.8, -0.08, -2], [0, 0.14, 0]);
  addStraightTrackSegment(b, -10, 10, { variant: 'desert', seed: 6203, withBallast: false });
  b.popMatrix();
  b.popMatrix();

  // Dusty gravel dirt road crossing the tracks at z = 44 + iconic tilted railroad crossing signals!
  addFlatGrid(b, 'train_ballast_tan', -46, 46, 40.5, 47.5, 0.10, 18, 2);
  b.pushTransform([3.8, 0.10, 39.2], [0, -Math.PI * 0.5, 0]);
  addRailCrossingSignal(b, pal, 0.12, true, 0.11);
  b.popMatrix();
  b.pushTransform([-3.8, 0.10, 48.8], [0, Math.PI * 0.5, 0]);
  addRailCrossingSignal(b, pal, 0.92, false, -0.06);
  b.popMatrix();
  // Tri-aspect trackside semaphore/signal mast & leaning weathered timber telegraph poles!
  b.pushTransform([4.6, 0.10, 2.0], [0, -0.1, 0.09]);
  addSignalMast(b, 6.2, 'red', pal);
  b.popMatrix();
  const rng = createRng(6240);
  for (let pz = -68; pz <= 66; pz += 19) {
    const px = -8.8 + (rng() - 0.5) * 0.8;
    b.pushTransform([px, heightFn(px, pz) - 0.1, pz]);
    addRailwayTelegraphPole(b, 8.2, (rng() - 0.5) * 0.14, (rng() - 0.5) * 0.18);
    b.popMatrix();
  }

  // Wind-blown sand drifts banked softly against the derailed cars (no spiky oversized meshes!)
  const drifts: Array<[number, number, number, number, number, number]> = [
    [-7.2, 23.5, 2.4, 0.95, 5.2, -0.44],
    [5.4, 4.8, 2.2, 0.85, 4.8, 0.62],
    [-7.6, -13.5, 2.5, 1.05, 5.4, -0.36],
    [13.2, -23.5, 2.3, 0.78, 4.2, 0.25],
  ];
  drifts.forEach(([dx, dz, rx, ry, rz, yaw], i) => {
    b.pushTransform([dx, heightFn(dx, dz) - 0.12, dz], [0, yaw, 0]);
    addOrganicLump(b, 'sand_dune', rx, ry, rz, 6280 + i * 13, 0.18, 10, 5);
    b.popMatrix();
  });

  // Spilled corrugated 40-ft blue ISO shipping container & scattered 20-ft container tumbled into the sand!
  b.pushTransform([11.8, heightFn(11.8, -22.5) + 0.05, -22.5], [0.06, -0.78, 0.14]);
  addShippingContainer(b, 12.19, 'train_cont_blue', pal, 6310);
  b.popMatrix();
  b.pushTransform([-12.4, heightFn(-12.4, 8.5) + 0.1, 8.5], [-0.08, 0.52, -0.22]);
  addShippingContainer(b, 6.06, 'train_cont_ochre', pal, 6312);
  b.popMatrix();
  // Burnt-out abandoned highway pickup near the crossing & dark scorched oil-spill puddle under ruptured tank car
  addBurntCar(b, v3(12.2, heightFn(12.2, 44.0) - 0.05, 44.0), -1.18);
  b.addCylinder('train_underframe', 2.6, 2.9, 0.05, 18, -4.4, 0.06, -12.4);

  root.add(b.build('Desert_TrackAndProps', mats));

  // Hero 6-car jackknifed freight derailment!
  const loco = buildDieselLocomotive(mats, {
    variant: 'desert',
    condition: 'wrecked',
    damage,
    carIndex: 0,
    liveryIndex: 0,
    detachFrontBogie: true,
    lightsOn: false,
  });
  loco.group.position.set(-4.6, 0.38, 21.5);
  loco.group.rotation.set(0.05, -0.44, -0.18, 'YXZ');
  root.add(loco.group);

  const box = buildBoxcar(mats, {
    variant: 'desert',
    condition: 'wrecked',
    damage,
    carIndex: 1,
    liveryIndex: 0,
    doorOpen: 1.0,
    racePortal: true,
    detachFrontBogie: true,
  });
  box.group.position.set(3.4, 0.20, 4.2);
  box.group.rotation.set(-0.04, 0.62, 0.10, 'YXZ');
  root.add(box.group);

  const tank = buildTankCar(mats, {
    variant: 'desert',
    condition: 'wrecked',
    damage,
    carIndex: 2,
    liveryIndex: 0,
  });
  tank.group.position.set(-4.8, 0.48, -13.2);
  tank.group.rotation.set(0.03, -0.36, -0.52, 'YXZ');
  root.add(tank.group);

  const flat = buildFlatcar(mats, {
    variant: 'desert',
    condition: 'wrecked',
    damage,
    carIndex: 3,
    liveryIndex: 2,
    doubleStack: true,
  });
  flat.group.position.set(2.4, 0.24, -30.5);
  flat.group.rotation.set(0.02, 0.34, 0.08, 'YXZ');
  root.add(flat.group);

  const hopper = buildHopperCar(mats, {
    variant: 'desert',
    condition: 'wrecked',
    damage,
    carIndex: 4,
    liveryIndex: 1,
  });
  hopper.group.position.set(-1.1, 0.32, -47.5);
  hopper.group.rotation.set(0, -0.14, 0.05, 'YXZ');
  root.add(hopper.group);

  const caboose = buildCaboose(mats, {
    variant: 'desert',
    condition: 'abandoned',
    damage,
    carIndex: 5,
    liveryIndex: 0,
    lightsOn: false,
  });
  caboose.group.position.set(0, 0.36, -62.0);
  root.add(caboose.group);

  // Golden desert sky, drifting sand dust motes, faint smoke plume from ruptured tank car, & gliding birds!
  const sky = buildSkyDome(PLANE_DESERT_MOODS[0], false);
  const dust = buildSuspendedParticles('dust', 420);
  const smoke = buildSmokePlume(v3(-3.8, 2.2, -12.0), {
    height: 26,
    baseR: 1.4,
    topR: 7.2,
    count: 28,
    color: '#2c2824',
    ember: false,
    windX: 0.26,
    windZ: 0.08,
    opacity: 0.32,
    seed: 640,
  });
  const birds = buildGlidingBirds(v3(0, 26, 0), 7, 36, '#362d26', 641);
  fxGroup.add(sky.group, dust.group, smoke.group, birds.group);
  fxGroup.userData.applyMood = sky.applyMood;
  animated.push(dust.rig, smoke.rig, birds.rig);

  const race = makeTrainRaceTrack('train_desert_scene', root, fxGroup, animated, [box.group], heightFn, false);
  const cameras: CameraPreset[] = [
    { id: 'hero', label: 'Derailment Hero', position: [22.0, 6.8, 52.5], target: [-3.2, 2.8, 3.0], fov: 46 },
    { id: 'overview', label: 'Dunes Wide', position: [28, 30, 62], target: [0, 2.5, -10], fov: 48 },
    { id: 'loco', label: 'Plowed Diesel', position: [-18.5, 3.6, 36.5], target: [-4.2, 2.8, 20.0], fov: 44 },
    { id: 'tank', label: 'Tank & Containers', position: [14.0, 4.4, -4.0], target: [-2.0, 2.6, -20.0], fov: 46 },
    { id: 'caboose', label: 'Rear Caboose', position: [-12.0, 4.2, -72.0], target: [0, 3.0, -56.0], fov: 44 },
  ];
  return finalizeTrainScene(
    'train-desert',
    'Desert Derailment',
    '6-Car Jackknifed Freight · Mojave Dunes',
    'train_desert_scene',
    root,
    fxGroup,
    cameras,
    PLANE_DESERT_MOODS,
    animated,
    race
  );
}

/* ============================================================================
 * 3. OVERGROWN LINE — MISTY FOREST APOCALYPSE
 * ============================================================================ */
export function buildTrainForestScene(mats: MaterialLibrary, damage: DamageConfig = DEFAULT_DAMAGE): BuiltScene {
  const root = new THREE.Group();
  root.name = 'TrainForestOvergrownScene';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_TrainForest';
  const animated: AnimatedRig[] = [];
  const pal = getTrainPalette('forest', 'abandoned', 0, false);

  const railY = 3.8; // Elevated embankment & rusted Pratt steel truss bridge spanning the rocky stream!
  const creekZ = (x: number) => -5.5 + Math.sin(x * 0.055) * 4.2;

  const heightFn: HeightFn = (x, z) => {
    const dc = Math.abs(z - creekZ(x));
    const creekCut = 1 - smoothstep(4.5, 13.5, dc);
    // Gentle rolling mossy forest valley floor (~1.6 m) dropping down to -0.8 m inside the shallow stream bed
    const roll = fbm2D(x * 0.036, z * 0.036, 3, 7101) * 1.9 + 1.8;
    const hillSides = smoothstep(22, 68, Math.abs(x)) * 10.5;
    const rim = smoothstep(72, 135, Math.hypot(x, z)) * 11.0;
    let h = roll + hillSides + rim - creekCut * 2.9;

    // Raised earthen railway embankment flanking both sides of the truss bridge (z < -17.5 and z > 6.5)
    const southBank = smoothstep(5.5, 10.5, z);
    const northBank = 1 - smoothstep(-21.5, -16.5, z);
    const onBank = clamp(southBank + northBank, 0, 1);
    const embMask = (1 - smoothstep(2.6, 8.8, Math.abs(x))) * onBank;
    h = lerp(h, railY - 0.36, embMask);
    return h;
  };
  root.add(buildTerrainMesh('Forest_ValleyTerrain', heightFn, mats.get('train_forest_soil'), 280, 148, 'train_forest_soil'));

  const b = new MeshBatcher();
  // Shallow dark-olive forest stream surface meandering cleanly underneath the steel truss bridge!
  addFlatGrid(b, 'jungle_water', -95, 95, -20, 10, 0.25, 28, 8);

  // Moss-blanketed rusted steel Pratt through-truss railway bridge (z in [-17.5, +6.5], length 24 m!)
  b.pushTransform([0, railY, -5.5]);
  addSteelTrussBridge(b, 24.0, -0.8, 'forest');
  b.popMatrix();

  // Overgrown wooden-sleeper railway track emerging from the misty pine woods south & north of the bridge!
  b.pushTransform([0, railY, 0]);
  addStraightTrackSegment(b, 6.5, 74, { variant: 'forest', seed: 7201, overgrowth: 0.85 });
  addStraightTrackSegment(b, -74, -17.5, { variant: 'forest', seed: 7202, overgrowth: 0.88 });
  b.popMatrix();

  // Abandoned rusted crossing signal & leaning telegraph poles reclaimed by moss!
  b.pushTransform([3.8, heightFn(3.8, 38.0) - 0.05, 38.0], [0, -Math.PI * 0.45, 0]);
  addRailCrossingSignal(b, pal, 0.42, true, -0.10);
  b.popMatrix();
  for (const [px, pz] of [
    [6.8, -54],
    [6.8, -30],
    [-6.8, 16],
    [-6.8, 40],
    [6.8, 62],
  ] as const) {
    b.pushTransform([px, heightFn(px, pz) - 0.1, pz]);
    addRailwayTelegraphPole(b, 8.6, 0.06, -0.09);
    b.popMatrix();
  }

  // Lush misty Pacific-Northwest conifer forest: 98 layered pine trees framing the track corridor & clearing!
  const rng = createRng(7300);
  for (let i = 0; i < 98; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const tx = side * lerp(10.5, 62.0, Math.pow(rng(), 0.72));
    const tz = lerp(-68, 68, rng());
    // Keep the foreground hero camera sightline cone & derailed boxcar clearing open!
    if (tx > 5 && tx < 29 && tz > 16 && tz < 56) continue;
    if (Math.hypot(tx + 9.4, tz - 17.5) < 10.5) continue;
    if (Math.hypot(tx + 10.5, tz + 34.5) < 9.5) continue;
    if (Math.abs(tz - creekZ(tx)) < 5.6) continue;
    if (Math.hypot(tx + 17.0, tz - 1.5) < 7.0 || Math.hypot(tx - 16.0, tz + 2.0) < 7.0) continue;
    addPineTree(b, v3(tx, heightFn(tx, tz) - 0.2, tz), lerp(11.5, 25.5, rng()), 7310 + i * 7);
  }

  // Mossy river boulders, fallen mossy timber logs, & dense fern undergrowth across the forest floor!
  for (let i = 0; i < 42; i++) {
    const rx = lerp(-56, 56, rng());
    const rz = creekZ(rx) + (rng() - 0.5) * 14;
    if (Math.abs(rx) < 3.6 && Math.abs(rz + 5.5) < 4.5) continue;
    const r = lerp(0.45, 1.85, rng());
    b.pushTransform([rx, heightFn(rx, rz) + r * 0.2, rz], [rng(), rng() * 6.28, rng()]);
    addOrganicLump(b, rng() < 0.55 ? 'jungle_moss' : 'rock_basalt', r * 1.2, r * 0.68, r, 7400 + i, 0.26, 8, 5);
    b.popMatrix();
  }
  const logs: Array<[number, number, number, number, number]> = [
    [-12.5, 30.0, 0.65, 7.2, 0.38],
    [13.8, 12.0, -0.42, 6.4, 0.34],
    [-15.0, -18.0, 1.12, 8.0, 0.42],
    [16.5, -24.0, 0.28, 6.8, 0.36],
  ];
  logs.forEach(([lx, lz, yaw, len, r], i) => {
    addMossyLog(b, v3(lx, heightFn(lx, lz) - 0.05, lz), yaw, len, r, 7480 + i);
  });
  for (let i = 0; i < 120; i++) {
    const fx = lerp(-44, 44, rng());
    const fz = lerp(-54, 56, rng());
    const fy = heightFn(fx, fz);
    if (fy < 0.45) continue;
    if (Math.abs(fx) < 2.2 && fz > -18 && fz < 7) continue;
    addFernCluster(b, v3(fx, fy - 0.05, fz), lerp(0.55, 1.38, rng()), 7520 + i);
  }
  // Low mossy ground patches & forest floor boulders breaking up the open embankment foreground
  for (let i = 0; i < 48; i++) {
    const mx = lerp(-32, 34, rng());
    const mz = lerp(-46, 52, rng());
    const my = heightFn(mx, mz);
    if (my < 0.55 || Math.abs(mx) < 3.4) continue;
    b.pushTransform([mx, my - 0.04, mz], [0, rng() * Math.PI, 0]);
    if (rng() < 0.72) {
      addOrganicLump(b, rng() < 0.65 ? 'jungle_moss' : 'train_ballast_moss', lerp(1.0, 2.8, rng()), lerp(0.08, 0.22, rng()), lerp(1.0, 2.6, rng()), 7660 + i, 0.22, 7, 4);
    } else {
      addOrganicLump(b, 'rock_basalt', lerp(0.45, 1.15, rng()), lerp(0.32, 0.75, rng()), lerp(0.42, 1.05, rng()), 7660 + i, 0.26, 7, 5);
    }
    b.popMatrix();
  }

  root.add(b.build('Forest_BridgeTrackAndWoods', mats));

  // Hero 5-car overgrown abandoned train consist swallowed by moss, ferns & pine mist!
  // 1. Moss-draped 4-8-4 steam locomotive + 14-wheel centipede tender halted on the south bridge approach!
  const loco = buildSteamLocomotive(mats, {
    variant: 'forest',
    condition: 'abandoned',
    damage,
    carIndex: 0,
    liveryIndex: 0,
    lightsOn: false,
  });
  loco.group.position.set(0.10, railY, 31.6);
  loco.group.rotation.set(0.01, -0.04, 0.03, 'YXZ');
  root.add(loco.group);

  const tender = buildSteamTender(mats, {
    variant: 'forest',
    condition: 'abandoned',
    damage,
    carIndex: 1,
    liveryIndex: 0,
  });
  tender.group.position.set(0.04, railY, 15.4);
  tender.group.rotation.set(0, -0.02, 0.01, 'YXZ');
  root.add(tender.group);

  // 2. Fluted silver/green passenger coach resting right inside the moss-draped steel truss bridge!
  const coach = buildPassengerCoach(mats, {
    variant: 'forest',
    condition: 'abandoned',
    damage,
    carIndex: 1,
    liveryIndex: 0,
    doorOpen: 0.72,
    lightsOn: false,
  });
  coach.group.position.set(0, railY, -4.5);
  root.add(coach.group);

  // 3. Warm-lit wide-vision crimson cupola caboose on the north bridge approach (cozy survivor outpost!)
  const caboose = buildCaboose(mats, {
    variant: 'forest',
    condition: 'abandoned',
    damage,
    carIndex: 2,
    liveryIndex: 0,
    lightsOn: true,
  });
  caboose.group.position.set(0, railY, -24.5);
  root.add(caboose.group);

  // 4. Derailed overgrown boxcar (wide-open drive-through doors!) tumbled off the embankment into the fern clearing
  const box = buildBoxcar(mats, {
    variant: 'forest',
    condition: 'wrecked',
    damage,
    carIndex: 3,
    liveryIndex: 1,
    doorOpen: 1.0,
    racePortal: true,
  });
  box.group.position.set(-9.4, heightFn(-9.4, 17.5) + 0.05, 17.5);
  box.group.rotation.set(-0.04, 0.58, -0.22, 'YXZ');
  root.add(box.group);

  // 5. Overgrown 3-bay hopper car filled with mossy soil & sprouting ferns derailed on the north forest bank!
  const hopper = buildHopperCar(mats, {
    variant: 'forest',
    condition: 'abandoned',
    damage,
    carIndex: 4,
    liveryIndex: 0,
  });
  hopper.group.position.set(-10.5, heightFn(-10.5, -34.5) + 0.05, -34.5);
  hopper.group.rotation.set(0.03, -0.44, -0.18, 'YXZ');
  root.add(hopper.group);

  // Misty Pacific-Northwest sky, warm volumetric sunbeams/god rays slicing through the pines, & floating spores!
  const sky = buildSkyDome(TRAIN_FOREST_MOODS[0], false);
  const spores = buildSuspendedParticles('spores', 360);
  const shafts = Array.from({ length: 7 }, (_, i) => ({
    x: lerp(-22, 22, i / 6),
    z: lerp(-18, 22, (i * 0.37) % 1),
    topR: 1.8,
    botR: 5.6,
    height: 36,
    phase: i * 1.1,
  }));
  const rays = buildGodRays(shafts, '#d8e8c8', 0.08);
  const birds = buildGlidingBirds(v3(0, 28, -5), 6, 40, '#2a332d', 761);
  fxGroup.add(sky.group, spores.group, rays.group, birds.group);
  fxGroup.userData.applyMood = (m: LightingMood, dir: THREE.Vector3) => {
    sky.applyMood(m, dir);
    rays.applyMood(m);
  };
  animated.push(spores.rig, rays.rig, birds.rig);

  const race = makeTrainRaceTrack('train_forest_scene', root, fxGroup, animated, [box.group], heightFn, false);
  const cameras: CameraPreset[] = [
    { id: 'hero', label: 'Truss Bridge Mist', position: [26.5, 10.6, 52.5], target: [-0.5, 5.4, 12.0], fov: 48 },
    { id: 'overview', label: 'Forest Valley Wide', position: [30, 28, 56], target: [-2, 4, -4], fov: 50 },
    { id: 'bridge', label: 'Creek & Truss', position: [-18.5, 4.8, 2.0], target: [0, 5.8, -5.5], fov: 48 },
    { id: 'boxcar', label: 'Overgrown Boxcar', position: [-2.0, 4.2, 31.0], target: [-9.2, 2.8, 17.5], fov: 46 },
    { id: 'caboose', label: 'Outpost Caboose', position: [11.5, 7.2, -36.5], target: [0, 5.8, -24.0], fov: 44 },
  ];
  return finalizeTrainScene(
    'train-forest',
    'Overgrown Line',
    '5 Reclaimed Cars · Misty Forest Truss Bridge',
    'train_forest_scene',
    root,
    fxGroup,
    cameras,
    TRAIN_FOREST_MOODS,
    animated,
    race
  );
}

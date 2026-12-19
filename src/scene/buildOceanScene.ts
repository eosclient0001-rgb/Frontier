import * as THREE from 'three';
import {
  buildGodRays,
  buildOceanSurfaceCanopy,
  buildSkyDome,
  buildSuspendedParticles,
} from './atmosphere';
import { catenaryPoints, computeSceneStats, MeshBatcher, v3 } from './geom';
import {
  addBrainCoral,
  addSeaFan,
  addStaghornCoral,
  addTableCoral,
  addTubeSponge,
  buildFishShoals,
  buildKelpForest,
} from './marineLife';
import { MaterialLibrary, OCEAN_MOODS } from './materials';
import { buildNavalCorvette, buildOilTanker, buildSubmarine } from './modernFleet';
import { buildAuxTrawler, buildModernFreighter } from './modernShip';
import { buildIcebreaker, buildOceanLiner } from './moreModernFleet';
import { buildChineseJunk, buildRomanTrireme } from './moreOldFleet';
import { buildBrigantine, buildCaravel, buildVikingLongship } from './oldFleet';
import { buildOldGalleon } from './oldShip';
import { buildRaceTrackSystem, extractWorldPortal } from './raceTrack';
import { localGravityForEuler } from './rigging';
import {
  addAdmiraltyAnchor,
  addAnchorChain,
  addBarrel,
  addCannonBarrel,
  addCorrugatedContainer,
  addCrate,
  addModernLifeboat,
  addNavalCannon,
  addOilDrum,
  addStocklessAnchor,
  addTimberDebris,
  addWoodenLongboat,
  getPropPalette,
} from './props';
import { createRng } from './rng';
import { addSedimentDrift, buildOceanRocks, buildTerrainMesh, createOceanHeightFn } from './terrain';
import { DEFAULT_DAMAGE, type AnimatedRig, type BuiltScene, type CameraPreset, type DamageConfig, type HullFootprint, type LightingMood, type RacePortal } from './types';

export function buildOceanScene(mats: MaterialLibrary, damage: DamageConfig = DEFAULT_DAMAGE): BuiltScene {
  const root = new THREE.Group();
  root.name = 'OceanShipwreck_AbyssalShelf';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_Ocean';
  const animated: AnimatedRig[] = [];

  const footprints: HullFootprint[] = [
    { cx: -17.5, cz: -6.5, yaw: 0.58, halfLen: 28, halfBeam: 6.2, scourDepth: 1.0, driftHeight: 2.0, driftSide: -1 },
    { cx: 21, cz: -5, yaw: -2.12, halfLen: 18, halfBeam: 5.0, scourDepth: 0.9, driftHeight: 1.6, driftSide: 1 },
    { cx: -6, cz: 36, yaw: 1.05, halfLen: 8.5, halfBeam: 2.8, scourDepth: 0.6, driftHeight: 1.2, driftSide: 1 },
    // Tanker, Corvette, Submarine
    { cx: -48, cz: -28, yaw: 0.34, halfLen: 25, halfBeam: 6.0, scourDepth: 1.0, driftHeight: 1.9, driftSide: -1 },
    { cx: 32, cz: -36, yaw: -0.92, halfLen: 24, halfBeam: 4.8, scourDepth: 0.9, driftHeight: 1.8, driftSide: 1 },
    { cx: -38, cz: 22, yaw: 1.08, halfLen: 20, halfBeam: 3.6, scourDepth: 0.8, driftHeight: 1.5, driftSide: -1 },
    // Brigantine, Caravel, Viking Longship
    { cx: 46, cz: 16, yaw: -2.18, halfLen: 16, halfBeam: 4.4, scourDepth: 0.8, driftHeight: 1.6, driftSide: 1 },
    { cx: 22, cz: 34, yaw: -1.58, halfLen: 13.5, halfBeam: 4.2, scourDepth: 0.8, driftHeight: 1.5, driftSide: 1 },
    { cx: 0, cz: -28, yaw: -0.35, halfLen: 12.5, halfBeam: 3.2, scourDepth: 0.6, driftHeight: 1.2, driftSide: -1 },
    // v3 New Fleet (+2 Modern, +2 Old): Icebreaker, Ocean Liner, Chinese Junk, Roman Trireme
    { cx: 66, cz: -18, yaw: -1.35, halfLen: 25, halfBeam: 6.0, scourDepth: 1.0, driftHeight: 1.9, driftSide: 1 },
    { cx: -34, cz: 58, yaw: 0.85, halfLen: 28, halfBeam: 6.2, scourDepth: 1.1, driftHeight: 2.0, driftSide: -1 },
    { cx: 48, cz: 48, yaw: -2.25, halfLen: 16, halfBeam: 5.2, scourDepth: 0.8, driftHeight: 1.6, driftSide: 1 },
    { cx: -68, cz: 4, yaw: 1.32, halfLen: 15, halfBeam: 3.4, scourDepth: 0.7, driftHeight: 1.3, driftSide: -1 },
  ];
  const heightFn = createOceanHeightFn(footprints);

  // 1. Tiered Continental Shelf & Steep Canyon Drop-Off into Rippled Silt Basin
  const terrain = buildTerrainMesh('Ocean_SeabedTerrain', heightFn, mats.get('seabed_silt'), 320, 176, 'seabed_silt');
  root.add(terrain);

  // 2. Basalt & Limestone Reef Cliffs, Crags & Algae-Capped Boulders
  const rocks = buildOceanRocks(mats, heightFn, footprints);
  root.add(rocks.group);

  // 3. Hero Modern Steel Freighter — SS Kestrel (perched dramatically with bow jutting over canyon drop-off!)
  const freighter = buildModernFreighter(mats, 'ocean', false, damage);
  const fX = -17.5, fZ = -6.5;
  const fY = heightFn(-22, -16) - 1.55;
  freighter.group.position.set(fX, fY, fZ);
  // Heeled starboard toward viewer so the giant breach gash, collapsed holds, cranes, bridge & bulbous bow shine!
  freighter.group.rotation.set(0.05, 0.58, -0.36);
  root.add(freighter.group);

  // 4. Hero Old 18th-c. Wooden Frigate — HMS Meridian (broken closely across the raised reef pinnacle!)
  const fSternRot: [number, number, number] = [-0.04, -2.02, 0.22];
  const fBowRot: [number, number, number] = [-0.14, -2.22, 0.36];
  const frigate = buildOldGalleon(mats, 'ocean', true, localGravityForEuler(-0.09, -2.12, 0.29), damage);
  const cragY = heightFn(21, -5) - 1.35;
  if (frigate.sternGroup) {
    frigate.sternGroup.position.set(22.2, cragY - 0.55, -5.8);
    frigate.sternGroup.rotation.set(...fSternRot); // ornate stern firmly grounded on reef!
  }
  if (frigate.bowGroup) {
    frigate.bowGroup.position.set(20.2, cragY - 0.45, -4.4);
    frigate.bowGroup.rotation.set(...fBowRot); // bow & bowsprit angled cleanly upward toward surface!
  }
  root.add(frigate.group);
  if (frigate.animated) animated.push(...frigate.animated);

  // 5. Secondary Modern Wreck — Sunken rusted steel tug/trawler on the deep canyon floor
  const tug = buildAuxTrawler(mats, 'ocean');
  const tugX = -6.0, tugZ = 36.0;
  tug.position.set(tugX, heightFn(tugX, tugZ) - 0.55, tugZ);
  tug.rotation.set(0.11, 1.05, 0.68);
  root.add(tug);

  // 5b. 3 New Sunken Modern Wrecks: Oil Tanker, Naval Patrol Corvette & Diesel-Electric Submarine
  const seatMin = (cx: number, cz: number, yaw: number, span: number) =>
    Math.min(
      heightFn(cx, cz),
      heightFn(cx + Math.sin(yaw) * span, cz + Math.cos(yaw) * span),
      heightFn(cx - Math.sin(yaw) * span, cz - Math.cos(yaw) * span)
    );

  const tanker = buildOilTanker(mats, 'ocean', damage);
  tanker.position.set(-48, seatMin(-48, -28, 0.34, 14) - 1.45, -28);
  tanker.rotation.set(0.03, 0.34, -0.24);
  root.add(tanker);

  const corvette = buildNavalCorvette(mats, 'ocean', damage);
  corvette.position.set(32, seatMin(32, -36, -0.92, 14) - 1.25, -36);
  corvette.rotation.set(-0.04, -0.92, 0.24);
  root.add(corvette);

  const submarine = buildSubmarine(mats, 'ocean', damage);
  submarine.position.set(-38, seatMin(-38, 22, 1.08, 12) - 0.95, 22);
  submarine.rotation.set(-0.06, 1.08, -0.26);
  root.add(submarine);

  // 5c. Sunken Historic Wooden Wrecks (with underwater sagging/swaying ropes & knots!)
  const brigRot: [number, number, number] = [-0.04, -2.18, 0.24];
  const brig = buildBrigantine(mats, 'ocean', localGravityForEuler(...brigRot), damage);
  brig.group.position.set(46, seatMin(46, 16, -2.18, 9) - 0.75, 16);
  brig.group.rotation.set(...brigRot);
  root.add(brig.group);
  animated.push(...brig.animated);

  const carRot: [number, number, number] = [0.05, -1.58, -0.24];
  const caravel = buildCaravel(mats, 'ocean', localGravityForEuler(...carRot), damage);
  caravel.group.position.set(22, seatMin(22, 34, -1.58, 7.5) - 0.75, 34);
  caravel.group.rotation.set(...carRot);
  root.add(caravel.group);
  animated.push(...caravel.animated);

  const longRot: [number, number, number] = [-0.04, -0.35, 0.30];
  const longship = buildVikingLongship(mats, 'ocean', localGravityForEuler(...longRot), damage);
  longship.group.position.set(0, seatMin(0, -28, -0.35, 7) - 0.45, -28);
  longship.group.rotation.set(...longRot);
  root.add(longship.group);
  animated.push(...longship.animated);

  // 5d. v3 New Sunken Fleet (+2 Modern, +2 Old): Icebreaker, Ocean Liner, Chinese Junk & Roman Trireme
  const icebreaker = buildIcebreaker(mats, 'ocean', damage);
  icebreaker.position.set(66, seatMin(66, -18, -1.35, 15) - 1.15, -18);
  icebreaker.rotation.set(-0.03, -1.35, 0.20);
  root.add(icebreaker);

  const liner = buildOceanLiner(mats, 'ocean', damage);
  liner.position.set(-34, seatMin(-34, 58, 0.85, 16) - 1.15, 58);
  liner.rotation.set(0.03, 0.85, -0.22);
  root.add(liner);

  const junkRot: [number, number, number] = [-0.04, -2.25, 0.24];
  const junk = buildChineseJunk(mats, 'ocean', localGravityForEuler(...junkRot), damage);
  junk.group.position.set(48, seatMin(48, 48, -2.25, 9.5) - 0.85, 48);
  junk.group.rotation.set(...junkRot);
  root.add(junk.group);
  animated.push(...junk.animated);

  const triRot: [number, number, number] = [0.04, 1.32, -0.24];
  const trireme = buildRomanTrireme(mats, 'ocean', localGravityForEuler(...triRot), damage);
  trireme.group.position.set(-68, seatMin(-68, 4, 1.32, 8.5) - 0.55, 4);
  trireme.group.rotation.set(...triRot);
  root.add(trireme.group);
  animated.push(...trireme.animated);

  // 6. Sculpted 3D Reef Corals, Sponges, Sea Fans, Anchors, Chains & Debris
  const db = new MeshBatcher();
  const coralB = new MeshBatcher();
  const pp = getPropPalette('ocean');
  const rng = createRng(8089);

  // Plunging sleek anchor chain from the overhanging starboard bow down into the deep abyssal silt floor!
  freighter.group.updateMatrixWorld(true);
  const hawseW = freighter.hawseStarboard.clone().applyMatrix4(freighter.group.matrixWorld);
  const outDir = v3(-0.92, 0, 0.38).applyQuaternion(freighter.group.quaternion);
  outDir.y = 0;
  outDir.normalize();
  const pStart = hawseW.clone().addScaledVector(outDir, 0.38);
  const ancP = hawseW.clone().addScaledVector(outDir, 7.2);
  ancP.y = heightFn(ancP.x, ancP.z) - 0.10;
  const midDrop = hawseW.clone().addScaledVector(outDir, 2.2);
  midDrop.y = (pStart.y + ancP.y) * 0.44;
  const floorRun = hawseW.clone().addScaledVector(outDir, 4.8);
  floorRun.y = heightFn(floorRun.x, floorRun.z) + 0.14;
  addAnchorChain(db, pp.ironRust, [pStart, midDrop, floorRun, v3(ancP.x, ancP.y + 0.38, ancP.z)], 0.38, 0.034);
  db.pushTransform([ancP.x, ancP.y + 0.08, ancP.z], [1.22, Math.atan2(outDir.x, outDir.z), 0.38]);
  addStocklessAnchor(db, pp, 2.6, 0.4);
  db.popMatrix();

  // Historic Admiralty anchor hooked near the frigate's bow & reef boulders
  const gaX = 11.5, gaZ = 15.5;
  db.pushTransform([gaX, heightFn(gaX, gaZ) + 0.1, gaZ], [1.12, 0.75, -0.38]);
  addAdmiraltyAnchor(db, pp, 3.5);
  db.popMatrix();

  // Soft sediment silt drifts hugging sunken hull bilges
  const drifts: Array<[number, number, number, number, number, number]> = [
    [-16.5, -12.5, 8.2, 1.5, 6.6, 0.3],
    [-11.0, -4.0, 7.6, 1.4, 6.0, 0.5],
    [20.5, -5.5, 7.4, 1.8, 5.8, -0.6],
    [29.5, -2.5, 7.8, 2.6, 6.4, 0.2], // reef silt bank supporting the split frigate stern!
    [3.5, 25.5, 6.4, 1.2, 5.0, 0.9],
    [65.5, -17.5, 9.2, 1.8, 7.0, -1.3],
    [-33.5, 57.5, 9.8, 1.9, 7.4, 0.85],
    [47.5, 47.5, 6.8, 1.5, 5.4, -2.2],
    [-67.5, 4.0, 5.8, 1.2, 4.4, 1.3],
  ];
  drifts.forEach(([x, z, rx, h, rz, yaw], i) => {
    db.pushTransform([x, heightFn(x, z) - 0.3, z], [0, yaw, 0]);
    addSedimentDrift(db, 'seabed_drift', rx, h, rz, 700 + i * 29);
    db.popMatrix();
  });

  // Sunken wooden longboat & fallen corroded modern lifeboat in the canyon basin
  const lbX = 19.5, lbZ = 19.5;
  db.pushTransform([lbX, heightFn(lbX, lbZ) - 0.12, lbZ], [0.08, -0.65, -0.52]);
  addWoodenLongboat(db, pp, 6.8, 2.15, 0.92);
  db.popMatrix();

  const mlX = -21.5, mlZ = 18.5;
  db.pushTransform([mlX, heightFn(mlX, mlZ) - 0.15, mlZ], [-0.18, 0.85, 0.94]);
  addModernLifeboat(db, 'steel_rust_mid', 'steel_super_ocean', 'oak_wet_dark', 'steel_rust_ocean', 5.6, 2.05, 0.92);
  db.popMatrix();

  // Fallen corroded shipping containers tumbled into the canyon floor
  const c1X = -9.5, c1Z = 24.0;
  db.pushTransform([c1X, heightFn(c1X, c1Z) - 0.35, c1Z], [0.24, -0.58, 0.46]);
  addCorrugatedContainer(db, 'container_teal', 'steel_rust_ocean', 'interior_void', 5.8, 2.4, 2.45, true);
  db.popMatrix();
  const c2X = -26.5, c2Z = -1.5;
  db.pushTransform([c2X, heightFn(c2X, c2Z) - 0.85, c2Z], [-0.15, 1.12, -0.32]);
  addCorrugatedContainer(db, 'container_maroon', 'steel_rust_ocean', 'interior_void', 5.8, 2.4, 2.45, false);
  db.popMatrix();

  // Spilled naval cannons, barrels, crates, oil drums & fallen broken mast (clear of reef boulders!)
  const fmX = 9.5, fmZ = 16.5;
  db.pushTransform([fmX, heightFn(fmX, fmZ) + 0.22, fmZ], [1.44, -0.52, 0.16]);
  db.addSplinteredMast('mast_pine_wet', 'oak_wet_mid', 0.28, 0.13, 11.8, 12, true, true, 612);
  db.popMatrix();
  db.addTube('rope_hemp_wet', catenaryPoints(
    v3(fmX, heightFn(fmX, fmZ) + 0.4, fmZ),
    v3(fmX + 4.5, heightFn(fmX + 4.5, fmZ + 2.2) + 0.15, fmZ + 2.2),
    0.2, 8
  ), 0.04, 5);

  const ncX = 24.5, ncZ = 10.5;
  db.pushTransform([ncX, heightFn(ncX, ncZ) - 0.08, ncZ], [0.12, 0.95, 0.34]);
  addNavalCannon(db, pp, 0.94, true);
  db.popMatrix();
  db.pushTransform([16.8, heightFn(16.8, 16.5), 16.5], [0.18, -1.2, 0.08]);
  addCannonBarrel(db, pp, 1.02);
  db.popMatrix();

  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const d = 10 + rng() * 24;
    const x = 6 + Math.cos(a) * d;
    const z = 12 + Math.sin(a) * d;
    const y = heightFn(x, z) - 0.06;
    db.pushTransform([x, y + 0.12, z], [rng() * 1.4, rng() * Math.PI * 2, rng() * 0.8]);
    if (i % 3 === 0) addBarrel(db, pp, 0.29, 0.86);
    else if (i % 3 === 1) addCrate(db, pp, 0.92, 0.76, 0.80, i % 2 === 0);
    else addOilDrum(db, 'steel_rust_ocean', 'steel_rust_deep');
    db.popMatrix();
  }
  for (const [x, z] of [[15, 7], [25, 4], [10, 19], [22, 14]] as const) {
    db.pushTransform([x, heightFn(x, z) - 0.04, z]);
    addTimberDebris(db, pp, Math.round(x * 31 + z * 17), 4, 3.0);
    db.popMatrix();
  }
  root.add(db.build('Ocean_WreckDebrisAndDrifts', mats));

  // Populate lush sculpted 3D corals crowning reef crags & boulders
  rocks.reefSpots.forEach((sp, i) => {
    const sc = 0.85 + rng() * 1.15;
    coralB.pushTransform([sp.x, sp.y - 0.12, sp.z], [(rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25]);
    const pick = i % 5;
    if (pick === 0) addStaghornCoral(coralB, 2100 + i * 37, sc, false);
    else if (pick === 1) addTableCoral(coralB, 2300 + i * 41, sc * 1.15);
    else if (pick === 2) addBrainCoral(coralB, 2500 + i * 43, sc * 1.2);
    else if (pick === 3) addTubeSponge(coralB, 2700 + i * 47, sc);
    else addSeaFan(coralB, 2900 + i * 53, sc * 1.15);
    coralB.popMatrix();
  });
  // Helper to keep scattered kelp/corals cleanly outside all 9 sunken ship hulls
  const insideAnyHull = (x: number, z: number, pad = 2.5): boolean => {
    for (const fp of footprints) {
      const dx = x - fp.cx, dz = z - fp.cz;
      const c = Math.cos(-fp.yaw), s = Math.sin(-fp.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < fp.halfBeam + pad && Math.abs(lz) < fp.halfLen + pad) return true;
    }
    return false;
  };

  // Additional foreground reef coral clusters
  for (let i = 0; i < 42; i++) {
    const x = (rng() - 0.5) * 96;
    const z = (rng() - 0.5) * 86;
    if (insideAnyHull(x, z, 2.0)) continue;
    const y = heightFn(x, z);
    const sc = 0.65 + rng() * 1.05;
    coralB.pushTransform([x, y - 0.08, z], [(rng() - 0.5) * 0.22, rng() * Math.PI * 2, (rng() - 0.5) * 0.22]);
    const pick = i % 5;
    if (pick === 0) addStaghornCoral(coralB, 3100 + i * 29, sc, i % 2 === 0);
    else if (pick === 1) addTableCoral(coralB, 3300 + i * 31, sc);
    else if (pick === 2) addBrainCoral(coralB, 3500 + i * 37, sc);
    else if (pick === 3) addTubeSponge(coralB, 3700 + i * 41, sc);
    else addSeaFan(coralB, 3900 + i * 43, sc);
    coralB.popMatrix();
  }
  root.add(coralB.build('Ocean_CoralReefEcosystem', mats));

  // 7. Swaying Giant Kelp Forest framing the wrecks & canyon walls
  const kelpPlacements: Array<{ x: number; y: number; z: number; height: number; seed: number }> = [];
  for (let i = 0; i < 52; i++) {
    const a = rng() * Math.PI * 2;
    const r = 18 + rng() * 48;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (insideAnyHull(x, z, 3.2)) continue;
    kelpPlacements.push({
      x,
      y: heightFn(x, z),
      z,
      height: 5.5 + rng() * 9.5,
      seed: 100 + i * 19,
    });
  }
  const kelp = buildKelpForest(mats, kelpPlacements);
  root.add(kelp.group);
  animated.push(kelp.rig);

  // 8. Animated Schooling Fish Shoals circling the sunken ships
  const fish = buildFishShoals(mats, [
    { cx: 4, cy: 11.5, cz: 10, radius: 13.5, count: 44, matKey: 'fish_silver', seed: 701, speed: 0.14 },
    { cx: -10, cy: 14.5, cz: -2, radius: 11.0, count: 32, matKey: 'fish_amber', seed: 709, speed: -0.17 },
    { cx: 18, cy: 9.5, cz: -3, radius: 9.5, count: 28, matKey: 'fish_silver', seed: 719, speed: 0.19 },
  ]);
  root.add(fish.group);
  animated.push(fish.rig);

  // 9. Underwater Atmosphere FX (non-exported pure GLSL sky dome, Snell's window, volumetric god rays, marine snow)
  const mood = OCEAN_MOODS[0];
  const sky = buildSkyDome(mood, true);
  const canopy = buildOceanSurfaceCanopy(35);
  const rays = buildGodRays([
    { x: -12, z: -2, topR: 3.2, botR: 10.5, height: 52, phase: 0.2 },
    { x: -2, z: 16, topR: 3.8, botR: 12.0, height: 56, phase: 1.1 },
    { x: 16, z: -2, topR: 3.4, botR: 11.0, height: 52, phase: 2.3 },
    { x: 8, z: 8, topR: 2.6, botR: 8.8, height: 54, phase: 3.4 },
    { x: -22, z: -14, topR: 4.0, botR: 12.5, height: 50, phase: 4.2 },
    { x: 26, z: 10, topR: 3.0, botR: 9.8, height: 52, phase: 5.0 },
    { x: -6, z: -20, topR: 3.6, botR: 11.2, height: 50, phase: 0.8 },
  ], mood.godRayColor, mood.godRayOpacity);
  const snow = buildSuspendedParticles('marine-snow', 560);

  fxGroup.add(sky.group);
  fxGroup.add(canopy.group);
  fxGroup.add(rays.group);
  fxGroup.add(snow.group);
  fxGroup.userData.applyMood = (m: LightingMood, sunDir: THREE.Vector3) => {
    sky.applyMood(m, sunDir);
    canopy.setColor(m.godRayColor ?? m.skyZenith);
    rays.applyMood(m);
  };
  if (sky.rig) animated.push(sky.rig);
  animated.push(canopy.rig, rays.rig, snow.rig);

  const cameras: CameraPreset[] = [
    {
      id: 'hero',
      label: 'Establishing',
      position: [14, 26.5, 114],
      target: [0, 3.5, 4],
      fov: 49,
    },
    {
      id: 'new-fleet-ocean',
      label: 'Liner, Junk & Icebreaker',
      position: [18, 22.0, 96],
      target: [20, 2.0, 24],
      fov: 50,
    },
    {
      id: 'bow-abyss',
      label: 'Freighter & Sub',
      position: [-44, 10.5, 48],
      target: [-26, 3.5, 6],
      fov: 48,
    },
    {
      id: 'frigate-split',
      label: 'Split Frigate',
      position: [26, 9.5, 22],
      target: [20, 4.8, -4],
      fov: 44,
    },
    {
      id: 'ropes-knots',
      label: 'Ropes & Knots',
      position: [18, 12.0, 10],
      target: [21, 9.0, -4],
      fov: 38,
    },
    {
      id: 'brigantine-caravel',
      label: 'Brigantine & Caravel',
      position: [56, 12.0, 44],
      target: [32, 4.0, 22],
      fov: 46,
    },
    {
      id: 'corvette-longship',
      label: 'Corvette & Longship',
      position: [-8, 17.5, -16],
      target: [22, 5.2, -34],
      fov: 49,
    },
    {
      id: 'tanker-reef',
      label: 'Sunken Tanker',
      position: [-68, 14.0, -2],
      target: [-46, 5.0, -26],
      fov: 48,
    },
    {
      id: 'overhead',
      label: 'Bathymetry Aerial',
      position: [26, 74, 82],
      target: [0, 2, 0],
      fov: 44,
    },
  ];

  root.updateMatrixWorld(true);

  // 10. Underwater Raceable Circuit linking all 12 hero drive-through ship breach tunnels (open glide paths, no floating ramps!)
  const orderedShips: THREE.Object3D[] = [
    liner,
    submarine,
    trireme.group,
    tanker,
    longship.group,
    corvette,
    icebreaker,
    brig.group,
    junk.group,
    caravel.group,
    ...(frigate.bowGroup ? [frigate.bowGroup] : []),
    freighter.group,
  ];
  const portals: RacePortal[] = [];
  const waypoints: [number, number, number][] = [];
  let prevPt = v3(-12, -8, 66);
  for (const obj of orderedShips) {
    const pFwd = extractWorldPortal(obj, false);
    const pRev = extractWorldPortal(obj, true);
    if (!pFwd || !pRev) continue;
    const p = prevPt.distanceToSquared(v3(...pFwd.entry)) <= prevPt.distanceToSquared(v3(...pRev.entry)) ? pFwd : pRev;
    const eV = v3(...p.entry), cV = v3(...p.center), xV = v3(...p.exit);
    const dirIn = new THREE.Vector3().subVectors(eV, cV); dirIn.y = 0; dirIn.normalize();
    const dirOut = new THREE.Vector3().subVectors(xV, cV); dirOut.y = 0; dirOut.normalize();
    const lowIn = eV.clone().addScaledVector(dirIn, 6.5);
    lowIn.y = Math.max(eV.y, heightFn(lowIn.x, lowIn.z) + 0.65);
    const lowOut = xV.clone().addScaledVector(dirOut, 6.5);
    lowOut.y = Math.max(xV.y, heightFn(lowOut.x, lowOut.z) + 0.65);
    portals.push(p);
    waypoints.push(
      [lowIn.x, lowIn.y, lowIn.z],
      [eV.x, Math.max(eV.y, heightFn(eV.x, eV.z) + 0.45) + 0.45, eV.z],
      [cV.x, Math.max(cV.y, heightFn(cV.x, cV.z) + 0.35) + 0.45, cV.z],
      [xV.x, Math.max(xV.y, heightFn(xV.x, xV.z) + 0.45) + 0.45, xV.z],
      [lowOut.x, lowOut.y, lowOut.z]
    );
    prevPt = lowOut;
  }
  const race = buildRaceTrackSystem('ocean_shipwreck_scene', root, waypoints, portals, true, true);
  fxGroup.add(race.overlayGroup);
  animated.push(race.rig);

  return {
    id: 'ocean',
    title: 'Abyssal Shelf',
    subtitle: '13-Ship Underwater Graveyard · 6 Old + 7 Modern Wrecks',
    variant: 'ocean',
    root,
    fxGroup,
    cameras,
    moods: OCEAN_MOODS,
    defaultMoodId: 'sunlit-shelf',
    stats: computeSceneStats(root),
    animated,
    exportName: 'ocean_shipwreck_scene',
    raceTrack: race.trackData,
    raceController: race.controller,
  };
}

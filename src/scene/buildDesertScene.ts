import * as THREE from 'three';
import { buildSkyDome, buildSuspendedParticles } from './atmosphere';
import { addRaceRamp } from './damage';
import { catenaryPoints, computeSceneStats, MeshBatcher, v3 } from './geom';
import { DESERT_MOODS, MaterialLibrary } from './materials';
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
  addCannonballPile,
  addCorrugatedContainer,
  addCrate,
  addDeadScrub,
  addModernLifeboat,
  addNavalCannon,
  addOilDrum,
  addStocklessAnchor,
  addTimberDebris,
  addWoodenLongboat,
  getPropPalette,
} from './props';
import { createRng } from './rng';
import { addSedimentDrift, buildDesertRocks, buildTerrainMesh, createDesertHeightFn } from './terrain';
import { DEFAULT_DAMAGE, type AnimatedRig, type BuiltScene, type CameraPreset, type DamageConfig, type HullFootprint, type RacePortal } from './types';

export function buildDesertScene(mats: MaterialLibrary, damage: DamageConfig = DEFAULT_DAMAGE): BuiltScene {
  const root = new THREE.Group();
  root.name = 'DesertShipwreck_SkeletonDune';
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_Desert';
  const animated: AnimatedRig[] = [];

  // Footprints drive realistic hull-hugging windward sand drifts & lee scour hollows across all 13 wrecks
  const footprints: HullFootprint[] = [
    { cx: -22, cz: -14, yaw: 0.78, halfLen: 30, halfBeam: 6.4, scourDepth: 1.2, driftHeight: 2.6, driftSide: 1 },
    { cx: 21.5, cz: 18, yaw: -1.98, halfLen: 19, halfBeam: 5.2, scourDepth: 1.1, driftHeight: 2.2, driftSide: -1 },
    { cx: -52, cz: 32, yaw: 1.40, halfLen: 8.5, halfBeam: 2.8, scourDepth: 0.7, driftHeight: 1.4, driftSide: 1 },
    // Tanker, Corvette, Submarine
    { cx: 28, cz: -28, yaw: -0.68, halfLen: 25, halfBeam: 6.0, scourDepth: 1.1, driftHeight: 2.3, driftSide: -1 },
    { cx: -54, cz: 6, yaw: 0.85, halfLen: 24, halfBeam: 4.8, scourDepth: 1.0, driftHeight: 2.0, driftSide: 1 },
    { cx: -8, cz: -42, yaw: -1.40, halfLen: 20, halfBeam: 3.6, scourDepth: 0.9, driftHeight: 1.8, driftSide: 1 },
    // Brigantine, Caravel, Viking Longship
    { cx: 52, cz: -2, yaw: -2.45, halfLen: 16, halfBeam: 4.4, scourDepth: 0.9, driftHeight: 1.8, driftSide: -1 },
    { cx: -22, cz: 34, yaw: 0.55, halfLen: 13.5, halfBeam: 4.2, scourDepth: 0.8, driftHeight: 1.7, driftSide: 1 },
    { cx: 2, cz: 40, yaw: -1.28, halfLen: 12.5, halfBeam: 3.2, scourDepth: 0.6, driftHeight: 1.3, driftSide: -1 },
    // v3 New Fleet (+2 Modern, +2 Old): Icebreaker, Ocean Liner, Chinese Junk, Roman Trireme
    { cx: -58, cz: -42, yaw: 0.48, halfLen: 25, halfBeam: 6.0, scourDepth: 1.1, driftHeight: 2.3, driftSide: 1 },
    { cx: 68, cz: 36, yaw: -1.78, halfLen: 28, halfBeam: 6.2, scourDepth: 1.2, driftHeight: 2.4, driftSide: -1 },
    { cx: 68, cz: -34, yaw: -1.10, halfLen: 16, halfBeam: 5.2, scourDepth: 0.9, driftHeight: 1.8, driftSide: -1 },
    { cx: 30, cz: 50, yaw: -0.82, halfLen: 15, halfBeam: 3.4, scourDepth: 0.7, driftHeight: 1.4, driftSide: 1 },
  ];
  const heightFn = createDesertHeightFn(footprints);

  // 1. Sweeping Wind-Sculpted Barchan Sand Dunes
  const terrain = buildTerrainMesh('Desert_DuneTerrain', heightFn, mats.get('sand_dune'), 320, 176, 'sand_dune');
  root.add(terrain);

  // 2. Stratified Flat-Topped Sandstone Outcrops & Boulders
  root.add(buildDesertRocks(mats, heightFn, footprints));

  // 3. Hero Modern Steel Freighter — MV Pelagic (broken in two along the left-center dune ridge!)
  const freighter = buildModernFreighter(mats, 'desert', true, damage);
  const fSternGround = Math.min(heightFn(-31, -24), heightFn(-24, -17));
  const fBowGround = Math.min(heightFn(-14, -7), heightFn(-3, 2));
  if (freighter.sternGroup) {
    freighter.sternGroup.position.set(-24.5, fSternGround - 1.95, -17.0);
    freighter.sternGroup.rotation.set(-0.03, 0.74, -0.26); // heeled 15° starboard toward valley
  }
  if (freighter.bowGroup) {
    // Separated dramatically at the jagged fracture, firmly seated into the dune slope!
    freighter.bowGroup.position.set(-20.5, fBowGround - 2.35, -13.0);
    freighter.bowGroup.rotation.set(-0.04, 0.90, -0.36); // heeled 21° starboard, bulbous bow embedded!
  }
  root.add(freighter.group);

  // 4. Hero Old 18th-c. Wooden Galleon — San Aurelio (cleanly framed in right-foreground valley!)
  const gRot: [number, number, number] = [0.04, -1.98, -0.34];
  const galleon = buildOldGalleon(mats, 'desert', false, localGravityForEuler(...gRot), damage);
  const gX = 21.5;
  const gZ = 18.0;
  const gY = Math.min(heightFn(gX, gZ), heightFn(gX - 9, gZ - 4), heightFn(gX + 9, gZ + 4)) - 0.55;
  galleon.group.position.set(gX, gY, gZ);
  galleon.group.rotation.set(...gRot); // 3/4 stern-to-bow showing ornate stern, soaring port ribcage & knotted rigging!
  root.add(galleon.group);
  if (galleon.animated) animated.push(...galleon.animated);

  // 5. Secondary Modern Wreck — 15m rusted steel fishing trawler (flanking far-left foreground)
  const trawler = buildAuxTrawler(mats, 'desert');
  const tX = -52.0, tZ = 32.0;
  trawler.position.set(tX, heightFn(tX, tZ) - 1.05, tZ);
  trawler.rotation.set(-0.08, 1.40, -0.56);
  root.add(trawler);

  // 5b. 3 New Modern Wrecks: Coastal Oil Tanker, Naval Patrol Corvette & Diesel-Electric Submarine
  const seatMin = (cx: number, cz: number, yaw: number, span: number) =>
    Math.min(
      heightFn(cx, cz),
      heightFn(cx + Math.sin(yaw) * span, cz + Math.cos(yaw) * span),
      heightFn(cx - Math.sin(yaw) * span, cz - Math.cos(yaw) * span)
    );

  const tanker = buildOilTanker(mats, 'desert', damage);
  tanker.position.set(28, seatMin(28, -28, -0.68, 14) - 0.95, -28);
  tanker.rotation.set(-0.03, -0.68, -0.22);
  root.add(tanker);

  const corvette = buildNavalCorvette(mats, 'desert', damage);
  corvette.position.set(-59, seatMin(-59, 1, 0.85, 14) - 0.95, 1);
  corvette.rotation.set(0.03, 0.85, -0.24);
  root.add(corvette);

  const submarine = buildSubmarine(mats, 'desert', damage);
  submarine.position.set(-8, seatMin(-8, -42, -1.40, 12) - 1.05, -42);
  submarine.rotation.set(0.04, -1.40, 0.24);
  root.add(submarine);

  // 5c. Historic Wooden Wrecks (all rigged with sagged, knotted, heel-gravity-aligned ropes!)
  const brigRot: [number, number, number] = [0.04, -2.45, -0.26];
  const brig = buildBrigantine(mats, 'desert', localGravityForEuler(...brigRot), damage);
  brig.group.position.set(52, seatMin(52, -2, -2.45, 9) - 0.85, -2);
  brig.group.rotation.set(...brigRot);
  root.add(brig.group);
  animated.push(...brig.animated);

  const carRot: [number, number, number] = [-0.03, 0.55, 0.24];
  const caravel = buildCaravel(mats, 'desert', localGravityForEuler(...carRot), damage);
  caravel.group.position.set(-18, seatMin(-18, 36, 0.55, 7.5) - 1.45, 36);
  caravel.group.rotation.set(...carRot);
  root.add(caravel.group);
  animated.push(...caravel.animated);

  const longRot: [number, number, number] = [0.05, -1.28, -0.32];
  const longship = buildVikingLongship(mats, 'desert', localGravityForEuler(...longRot), damage);
  longship.group.position.set(2, seatMin(2, 40, -1.28, 7) - 0.12, 40);
  longship.group.rotation.set(...longRot);
  root.add(longship.group);
  animated.push(...longship.animated);

  // 5d. v3 New Fleet (+2 Modern, +2 Old): Icebreaker, Ocean Liner, Chinese Junk & Roman Trireme
  const icebreaker = buildIcebreaker(mats, 'desert', damage);
  icebreaker.position.set(-58, seatMin(-58, -42, 0.48, 15) - 1.55, -42);
  icebreaker.rotation.set(-0.02, 0.48, -0.18);
  root.add(icebreaker);

  const liner = buildOceanLiner(mats, 'desert', damage);
  liner.position.set(68, seatMin(68, 36, -1.78, 16) - 1.05, 36);
  liner.rotation.set(0.02, -1.78, -0.20);
  root.add(liner);

  const junkRot: [number, number, number] = [0.03, -1.10, -0.22];
  const junk = buildChineseJunk(mats, 'desert', localGravityForEuler(...junkRot), damage);
  junk.group.position.set(68, seatMin(68, -34, -1.10, 9.5) - 0.75, -34);
  junk.group.rotation.set(...junkRot);
  root.add(junk.group);
  animated.push(...junk.animated);

  const triRot: [number, number, number] = [-0.03, -0.82, 0.24];
  const trireme = buildRomanTrireme(mats, 'desert', localGravityForEuler(...triRot), damage);
  trireme.group.position.set(30, seatMin(30, 50, -0.82, 8.5) - 0.28, 50);
  trireme.group.rotation.set(...triRot);
  root.add(trireme.group);
  animated.push(...trireme.animated);

  // 6. Storytelling Anchors, Draping Stud-Link Chains, Interior Sand Drifts & Debris
  const db = new MeshBatcher();
  const pp = getPropPalette('desert');
  const rng = createRng(4041);

  // Update freighter bow matrix so anchor chain starts cleanly outside the starboard hawsepipe
  freighter.group.updateMatrixWorld(true);
  if (freighter.bowGroup) {
    const hawseW = freighter.hawseStarboard.clone().applyMatrix4(freighter.bowGroup.matrixWorld);
    // Outward vector from starboard cheek (-X local rotated by bowGroup quaternion)
    const outDir = v3(-0.92, 0, 0.38).applyQuaternion(freighter.bowGroup.quaternion);
    outDir.y = 0;
    outDir.normalize();
    const pStart = hawseW.clone().addScaledVector(outDir, 0.35);
    const pDrop = hawseW.clone().addScaledVector(outDir, 3.6);
    pDrop.y = Math.max(heightFn(pDrop.x, pDrop.z) + 0.14, pStart.y - 3.8);
    const pMid = hawseW.clone().addScaledVector(outDir, 7.4);
    pMid.y = heightFn(pMid.x, pMid.z) + 0.08;
    const ancP = hawseW.clone().addScaledVector(outDir, 10.6);
    ancP.y = heightFn(ancP.x, ancP.z) - 0.10;
    addAnchorChain(db, pp.ironRust, [pStart, pDrop, pMid, v3(ancP.x, ancP.y + 0.32, ancP.z)], 0.36, 0.032);
    db.pushTransform([ancP.x, ancP.y + 0.06, ancP.z], [1.28, Math.atan2(outDir.x, outDir.z), 0.32]);
    addStocklessAnchor(db, pp, 2.55, 0.42);
    db.popMatrix();
  }

  // Galleon's heavy Admiralty anchor & trailing sleek chain buried in center-foreground sand
  const gaX = 2.5, gaZ = 22.0;
  const gaY = heightFn(gaX, gaZ) - 0.14;
  db.pushTransform([gaX, gaY + 0.16, gaZ], [1.26, -0.75, 0.22]);
  addAdmiraltyAnchor(db, pp, 3.4);
  db.popMatrix();
  addAnchorChain(db, pp.ironRust, [
    v3(gaX + 1.6, heightFn(gaX + 1.6, gaZ - 1.0) + 0.18, gaZ - 1.0),
    v3(gaX + 4.8, heightFn(gaX + 4.8, gaZ - 2.6) + 0.08, gaZ - 2.6),
    v3(gaX + 7.8, heightFn(gaX + 7.8, gaZ - 4.0) + 0.22, gaZ - 4.0),
  ], 0.32, 0.028);

  // Sculpted seamless low-profile sand fillets piled into the freighter's split fracture & galleon breach
  const drifts: Array<[number, number, number, number, number, number]> = [
    [-21.5, -14.2, 8.8, 2.2, 7.2, 0.7],  // filling the broken-back freighter gap
    [-29.5, -22.5, 7.5, 1.8, 6.2, 0.5],  // stern windward drift
    [-3.8, 1.0, 9.8, 1.75, 7.8, 0.8],    // broad gentle bow forefoot sand fillet
    [20.5, 17.5, 7.6, 1.9, 5.8, -0.5],   // pouring into galleon's breached ribcage!
    [27.0, 21.0, 6.4, 1.5, 5.0, 0.2],    // aft galleon sand tongue
    [28.0, -27.5, 9.2, 1.9, 7.2, -0.6],  // tanker hull-side drift
    [-58.0, 1.5, 8.6, 1.7, 6.4, 0.8],    // corvette hull-side drift
    [-8.0, -41.0, 7.8, 1.5, 5.6, -1.3],  // submarine sand pillow
    [51.5, -1.5, 6.8, 1.5, 5.2, -2.3],   // brigantine drift
    [-17.5, 36.0, 6.2, 1.4, 4.8, 0.5],   // caravel drift
    [2.0, 40.0, 5.4, 1.0, 4.0, -1.2],    // longship drift
    [-57.0, -41.5, 9.6, 1.8, 7.4, 0.45], // icebreaker drift
    [67.5, 36.0, 10.4, 2.0, 7.8, -1.75], // ocean liner drift
    [67.5, -33.5, 7.2, 1.5, 5.6, -1.05], // chinese junk drift
    [29.5, 49.5, 5.8, 1.0, 4.2, -0.80],  // roman trireme drift
  ];
  drifts.forEach(([x, z, rx, h, rz, yaw], i) => {
    db.pushTransform([x, heightFn(x, z) - 0.15, z], [0, yaw, 0]);
    addSedimentDrift(db, 'sand_drift', rx, h, rz, 200 + i * 31);
    db.popMatrix();
  });

  // Half-buried curved clinker wooden longboat in foreground right
  const lbX = 36.5, lbZ = 31.5;
  db.pushTransform([lbX, heightFn(lbX, lbZ) - 0.25, lbZ], [0.10, -1.15, 0.42]);
  addWoodenLongboat(db, pp, 7.0, 2.2, 0.94);
  db.popMatrix();

  // Fallen safety-orange modern lifeboat tumbled down from the freighter davits
  const mlX = -14.0, mlZ = -28.0;
  db.pushTransform([mlX, heightFn(mlX, mlZ) - 0.28, mlZ], [-0.14, 0.48, 0.82]);
  addModernLifeboat(db, 'lifeboat_orange', 'steel_super_grey', 'oak_dark', 'steel_rust_mid', 5.8, 2.1, 0.95);
  db.popMatrix();

  // Spilled corrugated shipping containers tilted & firmly half-buried in the dunes
  const containers: Array<[number, number, 'container_teal' | 'container_ochre' | 'container_maroon', number, number, number, boolean]> = [
    [-25.5, 4.5, 'container_teal', 0.14, 0.82, -0.28, true],
    [-19.5, 11.8, 'container_ochre', -0.18, -0.45, 0.36, false],
    [-8.5, -24.5, 'container_maroon', 0.12, 1.15, 0.24, true],
  ];
  for (const [x, z, mat, rx, ry, rz, open] of containers) {
    db.pushTransform([x, heightFn(x, z) - 0.62, z], [rx, ry, rz]);
    addCorrugatedContainer(db, mat, 'steel_rust_mid', 'interior_void', 5.9, 2.4, 2.45, open);
    db.popMatrix();
  }

  // Fallen broken snapped mast spar half-buried between the two wrecks
  const fmX = 6.5, fmZ = 27.5;
  db.pushTransform([fmX, heightFn(fmX, fmZ) + 0.14, fmZ], [1.46, 0.62, 0.12]);
  db.addSplinteredMast('mast_pine', 'oak_splinter', 0.30, 0.14, 12.8, 12, true, true, 88);
  db.popMatrix();
  // Slack snapped rope draping from fallen mast
  db.addTube('rope_hemp', catenaryPoints(
    v3(fmX, heightFn(fmX, fmZ) + 0.36, fmZ),
    v3(fmX + 4.8, heightFn(fmX + 4.8, fmZ + 1.4) + 0.10, fmZ + 1.4),
    0.14, 8
  ), 0.036, 5);

  // Spilled 18th-c. naval cannons (on carriages + loose iron barrel) & cannonballs
  const c1X = 16.5, c1Z = 28.5;
  db.pushTransform([c1X, heightFn(c1X, c1Z) - 0.12, c1Z], [0.08, -0.72, 0.22]);
  addNavalCannon(db, pp, 0.96, true);
  db.popMatrix();
  const c2X = 27.5, c2Z = 30.8;
  db.pushTransform([c2X, heightFn(c2X, c2Z) - 0.04, c2Z], [0.18, 1.45, 0.05]);
  addCannonBarrel(db, pp, 1.05);
  db.popMatrix();
  db.pushTransform([17.8, heightFn(17.8, 29.4) - 0.03, 29.4]);
  addCannonballPile(db, pp, 0.11);
  db.popMatrix();

  // Scattered barrels, wooden crates, rusted oil drums & splintered timber debris
  const debrisSpots: Array<[number, number, string]> = [
    [13.4, 24.8, 'barrel'], [14.3, 25.3, 'barrel'], [21.5, 31.8, 'crate'],
    [30.5, 27.5, 'barrel'], [33.2, 23.2, 'crate'], [25.8, 28.8, 'barrel'],
    [-18.2, 7.2, 'drum'], [-17.5, 7.8, 'drum'], [-21.8, 14.0, 'drum'],
    [-8.8, 10.5, 'drum'], [-28.5, 12.5, 'drum'], [-2.2, -16.8, 'crate'],
    [-1.4, -17.5, 'drum'], [12.2, 9.8, 'barrel'], [-28.0, -2.5, 'drum'],
  ];
  debrisSpots.forEach(([x, z, kind], i) => {
    const y = heightFn(x, z) - 0.10;
    const tilt = i % 2 === 0 ? 1.38 : 0.22;
    db.pushTransform([x, y + (tilt > 1 ? 0.20 : 0), z], [tilt * (i % 3 === 0 ? 0.6 : 1), rng() * Math.PI * 2, (rng() - 0.5) * 0.4]);
    if (kind === 'barrel') addBarrel(db, pp, 0.30, 0.88);
    else if (kind === 'crate') addCrate(db, pp, 0.96, 0.78, 0.84, i % 2 === 0);
    else addOilDrum(db, i % 3 === 0 ? 'container_teal' : 'steel_rust_mid', 'steel_rust_deep');
    db.popMatrix();
  });

  // Splintered timber plank piles scattered around the wooden galleon
  const plankCenters: Array<[number, number]> = [
    [12.2, 26.5], [24.5, 32.2], [32.0, 26.8], [16.8, 12.2], [6.8, 17.6], [-2.5, 14.8],
  ];
  plankCenters.forEach(([x, z], i) => {
    db.pushTransform([x, heightFn(x, z) - 0.04, z]);
    addTimberDebris(db, pp, 900 + i * 47, 5, 3.2);
    db.popMatrix();
  });

  // Gnarled deadwood desert scrub roots near sandstone rocks & troughs (outside all 9 hulls)
  for (let i = 0; i < 24; i++) {
    const a = rng() * Math.PI * 2;
    const r = 24 + rng() * 58;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    let blocked = false;
    for (const fp of footprints) {
      const dx = x - fp.cx, dz = z - fp.cz;
      const c = Math.cos(-fp.yaw), s = Math.sin(-fp.yaw);
      if (Math.abs(dx * c - dz * s) < fp.halfBeam + 2.5 && Math.abs(dx * s + dz * c) < fp.halfLen + 2.5) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    db.pushTransform([x, heightFn(x, z) - 0.08, z], [0, rng() * Math.PI * 2, 0]);
    addDeadScrub(db, 'scrub_dead', 3300 + i * 29, 0.75 + rng() * 0.95);
    db.popMatrix();
  }

  root.add(db.build('Desert_WreckDebrisAndDrifts', mats));

  // 7. Atmosphere FX (non-exported pure GLSL sky dome + drifting sand dust)
  const mood = DESERT_MOODS[0];
  const sky = buildSkyDome(mood, false);
  const dust = buildSuspendedParticles('dust', 460);
  fxGroup.add(sky.group);
  fxGroup.add(dust.group);
  fxGroup.userData.applyMood = sky.applyMood;
  if (sky.rig) animated.push(sky.rig);
  animated.push(dust.rig);

  const cameras: CameraPreset[] = [
    {
      id: 'hero',
      label: 'Establishing',
      position: [26, 30.0, 134],
      target: [8, 7.0, 2],
      fov: 49,
    },
    {
      id: 'new-east',
      label: 'Liner, Junk & Trireme',
      position: [98, 22.0, 76],
      target: [56, 7.5, 16],
      fov: 48,
    },
    {
      id: 'icebreaker-west',
      label: 'Icebreaker & Fleet',
      position: [-96, 24.0, -10],
      target: [-46, 8.0, -32],
      fov: 48,
    },
    {
      id: 'low-dramatic',
      label: 'Dune Corridor',
      position: [-4, 8.2, 62],
      target: [0, 7.6, 4],
      fov: 48,
    },
    {
      id: 'galleon-close',
      label: 'Galleon Ribcage',
      position: [16, 10.5, 44],
      target: [20, 7.4, 18],
      fov: 44,
    },
    {
      id: 'ropes-knots',
      label: 'Ropes & Knots',
      position: [17, 13.5, 29],
      target: [22.5, 10.5, 19],
      fov: 38,
    },
    {
      id: 'caravel-longship',
      label: 'Caravel & Longship',
      position: [-14, 10.5, 62],
      target: [-8, 5.2, 36],
      fov: 46,
    },
    {
      id: 'brigantine-tanker',
      label: 'Brigantine & Tanker',
      position: [72, 16.0, 14],
      target: [38, 7.5, -14],
      fov: 46,
    },
    {
      id: 'corvette-sub',
      label: 'Corvette & Sub',
      position: [-38, 18.0, 34],
      target: [-32, 6.5, -12],
      fov: 48,
    },
    {
      id: 'overhead',
      label: 'Tactical Aerial',
      position: [28, 92, 98],
      target: [0, 4, 0],
      fov: 44,
    },
  ];

  root.updateMatrixWorld(true);

  // 8. Raceable Circuit & Natural Hull-Hugging Sand-Bank Ramps linking all 12 hero drive-through ship breach tunnels!
  const rampB = new MeshBatcher();
  const orderedShips: THREE.Object3D[] = [
    galleon.group,
    trireme.group,
    liner,
    junk.group,
    brig.group,
    tanker,
    submarine,
    icebreaker,
    ...(freighter.bowGroup ? [freighter.bowGroup] : []),
    corvette,
    caravel.group,
    longship.group,
  ];
  const portals: RacePortal[] = [];
  const waypoints: [number, number, number][] = [];
  let prevPt = v3(0, 0, 58);
  for (const obj of orderedShips) {
    const pFwd = extractWorldPortal(obj, false);
    const pRev = extractWorldPortal(obj, true);
    if (!pFwd || !pRev) continue;
    const dFwd = prevPt.distanceToSquared(v3(...pFwd.entry));
    const dRev = prevPt.distanceToSquared(v3(...pRev.entry));
    const p = dFwd <= dRev ? pFwd : pRev;
    const eV = v3(...p.entry), cV = v3(...p.center), xV = v3(...p.exit);
    const dirIn = new THREE.Vector3().subVectors(eV, cV); dirIn.y = 0; dirIn.normalize();
    const dirOut = new THREE.Vector3().subVectors(xV, cV); dirOut.y = 0; dirOut.normalize();
    const rimIn = eV.clone().addScaledVector(dirIn, -2.2);
    const rimOut = xV.clone().addScaledVector(dirOut, -2.2);
    const lowIn = rimIn.clone().addScaledVector(dirIn, 5.2);
    lowIn.y = heightFn(lowIn.x, lowIn.z) - 0.25;
    const lowOut = rimOut.clone().addScaledVector(dirOut, 5.2);
    lowOut.y = heightFn(lowOut.x, lowOut.z) - 0.25;
    // Only add a subtle weathered salvage timber ramp where a breach threshold sits cleanly 0.65–2.6 m above the dune
    const rampW = Math.min(4.0, Math.max(2.8, p.width * 0.56));
    const dIn = eV.y - heightFn(lowIn.x, lowIn.z);
    if (dIn > 0.65 && dIn < 2.6) {
      addRaceRamp(rampB, lowIn, v3(rimIn.x, eV.y - 0.05, rimIn.z), rampW, 'oak_weathered', 'oak_dark', 'sand_drift');
    }
    const dOut = xV.y - heightFn(lowOut.x, lowOut.z);
    if (dOut > 0.65 && dOut < 2.6) {
      addRaceRamp(rampB, lowOut, v3(rimOut.x, xV.y - 0.05, rimOut.z), rampW, 'oak_weathered', 'oak_dark', 'sand_drift');
    }
    portals.push(p);
    waypoints.push(
      [lowIn.x, heightFn(lowIn.x, lowIn.z) + 0.55, lowIn.z],
      [eV.x, Math.max(eV.y, heightFn(eV.x, eV.z) + 0.35) + 0.35, eV.z],
      [cV.x, Math.max(cV.y, heightFn(cV.x, cV.z) + 0.25) + 0.35, cV.z],
      [xV.x, Math.max(xV.y, heightFn(xV.x, xV.z) + 0.35) + 0.35, xV.z],
      [lowOut.x, heightFn(lowOut.x, lowOut.z) + 0.55, lowOut.z]
    );
    prevPt = lowOut;
  }
  root.add(rampB.build('Desert_RaceRamps', mats));
  const race = buildRaceTrackSystem('desert_shipwreck_scene', root, waypoints, portals, true, false);
  fxGroup.add(race.overlayGroup);
  animated.push(race.rig);

  return {
    id: 'desert',
    title: 'Skeleton Dune',
    subtitle: '13-Ship Desert Graveyard · 6 Old + 7 Modern Wrecks',
    variant: 'desert',
    root,
    fxGroup,
    cameras,
    moods: DESERT_MOODS,
    defaultMoodId: 'golden-hour',
    stats: computeSceneStats(root),
    animated,
    exportName: 'desert_shipwreck_scene',
    raceTrack: race.trackData,
    raceController: race.controller,
  };
}

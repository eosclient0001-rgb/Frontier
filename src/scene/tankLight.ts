import * as THREE from 'three';
import { MeshBatcher } from './geom';
import type { MaterialLibrary } from './materials';
import type { TankDriveMode } from './types';
import { addSideProfile, type TrackSpec } from './tankTreads';
import {
  addAcousticCrossMast,
  addAesaPanel,
  addBeveledBox,
  addBoltedFlangeRing,
  addBustleStowageBasket,
  addCircularHatchDrum,
  addDriverVisionBar,
  addEngineGrille,
  addEossCameraPod,
  addGrabRail,
  addHexagonalTurretShell,
  addLidarRadarDrum,
  addLoftedShroudZ,
  addLwrDrum,
  addPeriscope,
  addSasCameraPod,
  addSmokeBank,
  addStealthHeadlights,
  addStealthRWS,
  addTowShackle,
  addTurretRing,
  addWhipAntenna,
  buildMuzzleFlash,
  finalizeTank,
  stealthHexXY,
  type BuiltTank,
  type TankPalette,
  addDetailedSeossSight,
} from './tankParts';

// ===========================================================================
// LIGHT 1. R-50 VIPER — Robotic / Recon Light Assault Concept (50 mm + ATGM)
// ===========================================================================
export function buildR50Viper(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const spec: TrackSpec = {
    trackCenterX: 1.22,
    trackWidth: 0.46,
    linkPitch: 0.172,
    padThick: 0.060,
    linkStyle: 'modern-dual',
    hullSideX: 0.90,
    sprocket: { z: -2.28, y: 0.68, r: 0.29, teeth: 10, isRear: true },
    idler: { z: 2.30, y: 0.72, r: 0.26 },
    roadWheels: [1.62, 0.81, 0.0, -0.81, -1.62].map((z) => ({
      z,
      y: 0.410,
      r: 0.35,
      style: 'dish',
    })),
    returnRollers: [
      { z: 0.95, y: 0.92, r: 0.08 },
      { z: -0.95, y: 0.92, r: 0.08 },
    ],
    suspensionType: 'torsion-bar',
    armDir: 1,
    armLen: 0.32,
    maxSag: 0.022,
    maxDeflectUp: 0.24,
    maxDeflectDown: 0.10,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  // --- Hull: Compact aggressive agile light wedge hull ---
  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-2.74, 0.56], [-2.96, 0.98], [-2.84, 1.30],
      [1.46, 1.30], [2.92, 0.98], [2.76, 0.72],
      [2.08, 0.50], [-2.12, 0.50],
    ],
    -0.90,
    0.90
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 0.88, s * 1.48);
    const x1 = Math.max(s * 0.88, s * 1.48);
    addSideProfile(
      hb,
      pal.dark,
      [
        [-2.88, 1.10], [-2.80, 1.28], [1.44, 1.28],
        [2.64, 1.16], [2.76, 1.04], [2.46, 1.08], [1.38, 1.10],
      ],
      x0,
      x1
    );
    addTowShackle(hb, s * 0.58, 0.80, 2.86, 0.95);
    hb.addBox('tank_taillight_red', 0.22, 0.06, 0.04, s * 1.20, 1.18, -2.90);
    hb.addBox(pal.accent, 0.035, 0.055, 0.52, s * 1.485, 1.20, 1.82);
    // 360° hull corner SAS micro-camera pods
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.49, 1.18, 2.48, [0, s * 0.65, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.49, 1.18, -2.52, [0, s * 2.45, 0]);
  }
  // Sloped upper glacis bolted armor plate + recessed autonomy/driver vision camera bar!
  hb.pushTransform([0, 1.158, 2.22], [0.216, 0, 0]);
  addBeveledBox(hb, pal.dark, 1.48, 0.065, 1.04, 0, 0.04, 0, 0.025, pal.base);
  hb.popMatrix();
  // Front-center LiDAR autonomy bumper bar & multi-lens camera bar
  addDriverVisionBar(hb, pal.base, pal.dark, pal.optic, 0, 1.00, 2.84, 0.64);
  addCircularHatchDrum(hb, pal.base, pal.dark, 0, 1.30, 1.56, 0.22, 0.055, 3, pal.optic);
  addStealthHeadlights(hb, 1.18, 1.12, 2.70, 0.38, 0.11, 0.08, 0.10, 'triple-proj');
  addEngineGrille(hb, pal.dark, 0, 1.30, -1.96, 1.44, 1.18, 8);
  // Twin vertical armored rear exhaust louvers
  for (const s of [-1, 1]) {
    addBeveledBox(hb, pal.carbon, 0.42, 0.28, 0.14, s * 0.44, 1.02, -2.96, 0.03);
    for (let i = 0; i < 4; i++) {
      hb.addBox('tank_steel_track', 0.34, 0.022, 0.15, s * 0.44, 0.92 + i * 0.062, -2.98);
    }
  }
  addTurretRing(hb, 0, 1.30, -0.02, 1.04, 20);

  // --- Toggleable Sleek High-Clearance Light Side Skirts (leaves 5 bold wheels open!) ---
  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 1.49;
    for (let i = 0; i < 4; i++) {
      const z = 1.62 - i * 1.08;
      addBeveledBox(sb, i % 2 === 0 ? pal.base : pal.dark, 0.10, 0.30, 1.00, sx, 0.96, z, 0.02, pal.base);
      sb.addBox(pal.carbon, 0.11, 0.055, 0.94, sx, 0.82, z);
    }
    sb.addBox(pal.accent, 0.12, 0.04, 0.36, sx, 1.00, 1.72);
  }
  const skirtsGroup = sb.build('Viper_SideSkirts', mats);

  // --- Turret: Sharp-Edged Diamond-Hex Unmanned Stealth Recon Turret (v15) ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'Viper_TurretPivot';
  turretPivot.position.set(0, 1.38, -0.02);
  const tb = new MeshBatcher();

  addHexagonalTurretShell(tb, {
    radius: 0.98,
    height: 0.56,
    profile: 'stealth-hex',
    widthScale: 1.06,
    frontScale: 1.06,
    chineBulge: 1.08,
    topRatio: 0.88,
    chamferH: 0.065,
    chamferRatio: 0.76,
    baseMat: pal.base,
    darkMat: pal.dark,
    beltYRatio: 0.50,
    eraRing: {
      count: 6,
      thick: 0.085,
      y0: 0.16,
      y1: 0.44,
      mat: pal.dark,
      topMat: pal.base,
    },
  });
  // Prototype signal-orange crisp straight facet accent strips along lower hex flanks
  for (const s of [-1, 1] as const) {
    tb.pushTransform([s * 1.06, 0.148, 0.02], [0, 0, s * 0.12]);
    tb.addBox(pal.accent, 0.045, 0.038, 0.72, 0, 0, 0);
    tb.popMatrix();
  }

  // Compact cantilevered rear cylindrical-cheek ammo bustle
  addBeveledBox(tb, pal.base, 1.12, 0.40, 0.92, 0, 0.34, -1.18, 0.06, pal.dark);
  addBeveledBox(tb, pal.dark, 0.92, 0.05, 0.68, 0, 0.56, -1.20, 0.015);
  addGrabRail(tb, -0.48, 0.54, -1.18, 0.66, 0);
  addGrabRail(tb, 0.48, 0.54, -1.18, 0.66, 0);

  // Front cylindrical recessed armored mantlet collar block
  addBeveledBox(tb, pal.carbon, 0.72, 0.42, 0.58, 0, 0.34, 0.88, 0.05);
  // Coaxial high-detail EOSS gunner camera pod with open armored shutter doors!
  addEossCameraPod(tb, pal.base, pal.dark, pal.optic, -0.58, 0.36, 0.88, 0.82, 0.22, 0, true);

  // Starboard twin pop-up cylindrical ATGM missile launch tubes on angled cradle!
  tb.pushTransform([1.14, 0.38, -0.04], [-0.24, 0.08, 0]);
  addBeveledBox(tb, pal.dark, 0.34, 0.34, 1.02, 0, 0, 0, 0.04);
  for (const dy of [-0.085, 0.085]) {
    tb.pushTransform([0.04, dy, 0.04], [Math.PI * 0.5, 0, 0]);
    tb.addCylinder('tank_gun_steel', 0.072, 0.072, 1.18, 12, 0, 0, 0);
    tb.addCylinder(pal.accent, 0.076, 0.076, 0.055, 12, 0, 0.44, 0);
    tb.addCylinder('tank_obsidian', 0.064, 0.064, 0.025, 12, 0, 0.59, 0);
    tb.popMatrix();
  }
  tb.popMatrix();

  // Port 3-tube slanted smoke discharger bank + rear roof hatch drum
  addSmokeBank(tb, pal.carbon, -1.04, 0.46, 0.22, 2, 2, -1.15, -0.32, 0.85);
  addCircularHatchDrum(tb, pal.base, pal.dark, 0.42, 0.56, -0.32, 0.24, 0.065, 0, pal.optic);

  // Scout-grade telescoping circular-cylindrical multi-tier sensor mast (LiDAR + SEOSS + Acoustic!)
  addBoltedFlangeRing(tb, pal.dark, 'tank_steel_worn', -0.22, 0.56, -0.28, 0.20, 0.28, 0.045, 14, 20);
  tb.addCylinder(pal.dark, 0.14, 0.18, 0.44, 18, -0.22, 0.80, -0.28);
  addLidarRadarDrum(tb, pal.base, pal.dark, 'tank_led_mint', -0.22, 1.00, -0.28, 0.19, 0.20, false);
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, -0.22, 1.20, -0.28, 0.96, 0);
  // Secondary rear 4-arm acoustic sniper-detection mast + 4 corner 360° LWR drums!
  addAcousticCrossMast(tb, pal.base, pal.dark, 0.36, 0.54, -0.92, 0.68);
  for (const [lx, lz] of [[0.56, 0.50], [-0.56, 0.50], [0.54, -0.56], [-0.54, -0.56]]) {
    addLwrDrum(tb, pal.dark, lx, 0.56, lz, 0.92);
  }
  addWhipAntenna(tb, -0.44, 0.54, -1.48, 1.60);
  addWhipAntenna(tb, 0.44, 0.54, -1.48, 1.35);
  turretPivot.add(tb.build('Viper_TurretHull', mats));

  // --- Main Gun: 50 mm XM913-style long fluted autocannon w/ twin recuperator cylinders ---
  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'Viper_GunPitch';
  gunPitchPivot.position.set(0.08, 0.34, 1.04);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'Viper_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  gb.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder(pal.dark, 0.17, 0.21, 0.42, 16, 0, 0.12, 0);
  gb.addCylinder(pal.base, 0.105, 0.135, 1.18, 16, 0, 0.86, 0);
  gb.addCylinder(pal.accent, 0.112, 0.112, 0.08, 16, 0, 1.36, 0);
  gb.addCylinder('tank_gun_steel', 0.056, 0.072, 2.38, 14, 0, 2.58, 0);
  // Slotted cylindrical muzzle brake
  gb.addCylinder('tank_obsidian', 0.082, 0.072, 0.38, 12, 0, 3.88, 0);
  gb.addCylinder('tank_gun_bore', 0.038, 0.038, 0.05, 10, 0, 4.08, 0);
  gb.popMatrix();
  for (const s of [-1, 1]) {
    gb.pushTransform([s * 0.135, -0.06, 0.52], [Math.PI * 0.5, 0, 0]);
    gb.addCylinder('tank_steel_worn', 0.038, 0.038, 0.68, 10, 0, 0, 0);
    gb.popMatrix();
  }
  for (const bz of [3.78, 3.92]) {
    gb.addBox('tank_gun_bore', 0.18, 0.048, 0.045, 0, 0, bz);
  }
  barrelRecoil.add(gb.build('Viper_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 4.24, 0.78);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    'r50-viper',
    'Viper',
    spec,
    hb.build('Viper_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 7.45, widthM: 3.04, recoilDist: 0.22, baseGunPitch: -0.035 },
    mode,
    skirtsOn,
    sweep
  );
}

// ===========================================================================
// LIGHT 2. C105 STRIDER — Air-Portable Light Tank Destroyer (Cockerill 3105)
// ===========================================================================
export function buildC105Strider(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const spec: TrackSpec = {
    trackCenterX: 1.28,
    trackWidth: 0.50,
    linkPitch: 0.176,
    padThick: 0.062,
    linkStyle: 'modern-dual',
    hullSideX: 0.94,
    sprocket: { z: 2.56, y: 0.72, r: 0.31, teeth: 11, isRear: false },
    idler: { z: -2.54, y: 0.70, r: 0.28 },
    roadWheels: [1.88, 1.13, 0.38, -0.37, -1.12, -1.87].map((z) => ({
      z,
      y: 0.382,
      r: 0.32,
      style: 'dish',
    })),
    returnRollers: [
      { z: 1.28, y: 0.93, r: 0.08 },
      { z: 0.0, y: 0.93, r: 0.08 },
      { z: -1.28, y: 0.93, r: 0.08 },
    ],
    suspensionType: 'torsion-bar',
    armDir: 1,
    armLen: 0.32,
    maxSag: 0.025,
    maxDeflectUp: 0.22,
    maxDeflectDown: 0.09,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  // --- Hull: Fast front-drive light tank hull (CV90 / M10 / Cockerill inspired) ---
  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-3.02, 0.54], [-3.22, 1.04], [-3.12, 1.38],
      [1.38, 1.38], [3.18, 1.04], [3.04, 0.72],
      [2.32, 0.48], [-2.36, 0.48],
    ],
    -0.94,
    0.94
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 0.92, s * 1.56);
    const x1 = Math.max(s * 0.92, s * 1.56);
    addSideProfile(
      hb,
      pal.base,
      [
        [-3.16, 1.15], [-3.08, 1.38], [1.38, 1.38],
        [2.98, 1.20], [3.12, 1.08], [2.82, 1.12], [1.32, 1.15],
      ],
      x0,
      x1
    );
    addTowShackle(hb, s * 0.62, 0.80, 3.12, 1.0);
    hb.addBox('tank_taillight_red', 0.18, 0.06, 0.04, s * 1.28, 1.26, -3.18);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.57, 1.26, 2.52, [0, s * 0.58, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.57, 1.26, -2.76, [0, s * 2.52, 0]);
  }
  // Front-mounted engine grille (starboard) + driver hatch w/ 3-camera vision bar (port)
  hb.pushTransform([0.34, 1.22, 2.18], [0.19, 0, 0]);
  addEngineGrille(hb, pal.dark, 0, 0, 0, 0.88, 1.18, 8);
  hb.popMatrix();
  addBeveledBox(hb, pal.carbon, 0.10, 0.16, 0.68, 1.56, 1.26, 1.62, 0.02);
  for (let i = 0; i < 4; i++) {
    hb.addBox('tank_steel_track', 0.115, 0.020, 0.60, 1.56, 1.21 + i * 0.034, 1.62);
  }
  addCircularHatchDrum(hb, pal.base, pal.dark, -0.52, 1.38, 1.06, 0.24, 0.065, 3, pal.optic);
  addDriverVisionBar(hb, pal.base, pal.dark, pal.optic, -0.52, 1.36, 1.44, 0.54);
  addStealthHeadlights(hb, 1.24, 1.14, 3.06, 0.42, 0.12, 0.06, 0.08, 'triple-proj');
  // Rear twin armored hatch doors (ammo resupply bay!)
  for (const s of [-1, 1]) {
    addBeveledBox(hb, pal.dark, 0.66, 0.44, 0.08, s * 0.38, 1.04, -3.18, 0.02);
  }
  addTurretRing(hb, 0, 1.38, -0.34, 1.14, 22);

  // --- Toggleable Clean Flat Modular Bolted Side Skirts ---
  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 1.57;
    for (let i = 0; i < 5; i++) {
      const z = 2.02 - i * 1.02;
      addBeveledBox(sb, i % 2 === 0 ? pal.base : pal.dark, 0.11, 0.36, 0.94, sx, 0.97, z, 0.02);
    }
    sb.pushTransform([sx, 0.98, 2.74], [0.42, 0, 0]);
    sb.addBox(pal.carbon, 0.10, 0.34, 0.24, 0, 0, 0);
    sb.popMatrix();
  }
  const skirtsGroup = sb.build('Strider_SideSkirts', mats);

  // --- Turret: Sharp-Edged Arrow-Hex Faceted Light Tank Turret (v15) ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'Strider_TurretPivot';
  turretPivot.position.set(0, 1.46, -0.34);
  const tb = new MeshBatcher();

  addHexagonalTurretShell(tb, {
    radius: 1.12,
    height: 0.62,
    profile: 'arrow-hex',
    widthScale: 1.04,
    frontScale: 1.05,
    chineBulge: 1.07,
    topRatio: 0.88,
    chamferH: 0.075,
    chamferRatio: 0.76,
    baseMat: pal.base,
    darkMat: pal.dark,
    eraRing: {
      count: 6,
      thick: 0.10,
      y0: 0.15,
      y1: 0.48,
      mat: pal.base,
      topMat: pal.dark,
    },
  });

  // Cantilevered rear autoloader bustle + Image-9 open-bar rear stowage basket!
  addBeveledBox(tb, pal.base, 1.38, 0.46, 1.24, 0, 0.36, -1.32, 0.06, pal.dark);
  addBeveledBox(tb, pal.dark, 1.14, 0.05, 0.98, 0, 0.61, -1.34, 0.015);
  addBustleStowageBasket(tb, pal.carbon, 0, 0.22, 0.56, -1.92, -2.38, 0.62, 0.50);
  addGrabRail(tb, -0.60, 0.59, -1.32, 0.92, 0);
  addGrabRail(tb, 0.60, 0.59, -1.32, 0.92, 0);
  // Crisp front mantlet rotor housing
  addBeveledBox(tb, pal.carbon, 0.82, 0.46, 0.62, 0, 0.36, 1.02, 0.05);

  for (const s of [-1, 1] as const) {
    // Slanted 2×2 Cockerill smoke-grenade cluster flanking the angled hex cheeks (fixed 4,1 -> 2,2)
    addSmokeBank(tb, pal.carbon, s * 1.28, 0.44, 0.52, 2, 2, s * 0.68, -0.28, 0.84);
    // Flush side AESA panel seated outside the curved ERA armor ring
    addAesaPanel(tb, pal.carbon, s * 1.22, 0.36, -0.24, 0.42, 0.24, 0.065, [0, s * 1.57, 0]);
  }
  // Dual circular flat-top crew hatches (commander + gunner)
  addCircularHatchDrum(tb, pal.base, pal.dark, 0.48, 0.62, -0.18, 0.28, 0.075, 4, pal.optic);
  addCircularHatchDrum(tb, pal.base, pal.dark, -0.48, 0.62, -0.18, 0.26, 0.065, 3, pal.optic);
  // Detailed front-cheek EOSS gunner primary sight w/ open shutter doors + tall circular-cylindrical SEOSS commander sight!
  addEossCameraPod(tb, pal.base, pal.dark, pal.optic, -0.64, 0.40, 0.98, 0.92, 0.26, 0, true);
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, 0.46, 0.62, 0.48, 1.08, 0);
  // Rear meteorological/acoustic mast + 4 corner 360° LWR drums
  addAcousticCrossMast(tb, pal.base, pal.dark, -0.48, 0.59, -1.06, 0.64);
  for (const [lx, lz] of [[0.64, 0.48], [-0.64, 0.48], [0.62, -0.62], [-0.62, -0.62]]) {
    addLwrDrum(tb, pal.dark, lx, 0.62, lz, 0.95);
  }
  addWhipAntenna(tb, -0.58, 0.59, -1.86, 1.65);
  addWhipAntenna(tb, 0.58, 0.59, -1.86, 1.65);
  turretPivot.add(tb.build('Strider_TurretHull', mats));

  // --- Main Gun: 105 mm Cockerill HP w/ crimson-orange recoil ring, twin fume extractor & double-baffle brake! ---
  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'Strider_GunPitch';
  gunPitchPivot.position.set(0.06, 0.36, 1.18);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'Strider_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  gb.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder(pal.dark, 0.16, 0.20, 0.48, 16, 0, 0.16, 0);
  gb.addCylinder(pal.base, 0.112, 0.132, 1.08, 16, 0, 0.88, 0);
  gb.addCylinder(pal.stripe, 0.122, 0.122, 0.08, 16, 0, 1.44, 0); // Cockerill signature prototype recoil collar!
  gb.addCylinder(pal.base, 0.088, 0.105, 1.32, 16, 0, 2.12, 0);
  gb.addCylinder(pal.dark, 0.136, 0.136, 0.52, 16, 0, 2.98, 0); // bore evacuator
  gb.addCylinder(pal.base, 0.072, 0.088, 1.68, 16, 0, 4.02, 0);
  // Heavy double-baffle muzzle brake
  gb.addCylinder('tank_gun_steel', 0.125, 0.115, 0.56, 14, 0, 5.10, 0);
  gb.addCylinder('tank_gun_bore', 0.058, 0.058, 0.06, 12, 0, 5.39, 0);
  gb.popMatrix();
  for (const bz of [4.98, 5.18]) {
    gb.addBox('tank_gun_bore', 0.28, 0.088, 0.085, 0, 0, bz);
  }
  gb.addBox(pal.carbon, 0.042, 0.095, 0.08, 0, 0.145, 5.08);
  barrelRecoil.add(gb.build('Strider_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 5.56, 1.05);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    'c105-strider',
    'Strider',
    spec,
    hb.build('Strider_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 8.95, widthM: 3.18, recoilDist: 0.42, baseGunPitch: -0.035 },
    mode,
    skirtsOn,
    sweep
  );
}

// ===========================================================================
// LIGHT 3. LX-120 LYNX — Mechanized Fire Support Concept (Rheinmetall Lynx 120)
// ===========================================================================
export function buildLx120Lynx(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const spec: TrackSpec = {
    trackCenterX: 1.34,
    trackWidth: 0.54,
    linkPitch: 0.180,
    padThick: 0.064,
    linkStyle: 'modern-dual',
    hullSideX: 0.98,
    sprocket: { z: 2.68, y: 0.73, r: 0.32, teeth: 11, isRear: false },
    idler: { z: -2.66, y: 0.71, r: 0.29 },
    roadWheels: [1.96, 1.18, 0.40, -0.38, -1.16, -1.94].map((z) => ({
      z,
      y: 0.399,
      r: 0.335,
      style: 'dish',
    })),
    returnRollers: [
      { z: 1.36, y: 0.95, r: 0.085 },
      { z: 0.0, y: 0.95, r: 0.085 },
      { z: -1.36, y: 0.95, r: 0.085 },
    ],
    suspensionType: 'torsion-bar',
    armDir: 1,
    armLen: 0.34,
    maxSag: 0.025,
    maxDeflectUp: 0.23,
    maxDeflectDown: 0.09,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  // --- Hull: Tall-sided sleek modular Lynx 120 fire-support hull ---
  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-3.18, 0.56], [-3.42, 1.08], [-3.30, 1.44],
      [1.48, 1.44], [3.34, 1.06], [3.18, 0.74],
      [2.44, 0.48], [-2.52, 0.48],
    ],
    -0.98,
    0.98
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 0.96, s * 1.64);
    const x1 = Math.max(s * 0.96, s * 1.64);
    addSideProfile(
      hb,
      pal.base,
      [
        [-3.36, 1.18], [-3.26, 1.44], [1.46, 1.44],
        [3.16, 1.24], [3.28, 1.12], [2.98, 1.15], [1.42, 1.18],
      ],
      x0,
      x1
    );
    addTowShackle(hb, s * 0.64, 0.82, 3.26, 1.0);
    hb.addBox('tank_taillight_red', 0.20, 0.06, 0.04, s * 1.34, 1.32, -3.38);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.65, 1.32, 2.74, [0, s * 0.55, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.65, 1.32, -2.96, [0, s * 2.55, 0]);
  }
  hb.pushTransform([0, 1.278, 2.32], [0.201, 0, 0]);
  addBeveledBox(hb, pal.dark, 1.72, 0.07, 1.28, 0, 0.03, 0, 0.03, pal.base);
  hb.addBox(pal.accent, 0.34, 0.02, 0.16, -0.44, 0.072, 0.28);
  hb.popMatrix();
  addCircularHatchDrum(hb, pal.base, pal.dark, -0.48, 1.44, 1.16, 0.24, 0.065, 3, pal.optic);
  addDriverVisionBar(hb, pal.base, pal.dark, pal.optic, 0, 1.42, 1.54, 0.60);
  addPeriscope(hb, 0.48, 1.44, 1.42, -0.18, 'tank_obsidian', pal.optic);
  addStealthHeadlights(hb, 1.30, 1.18, 3.22, 0.46, 0.11, 0.06, 0.08, 'dots5');
  addEngineGrille(hb, pal.dark, 0.58, 1.44, -2.42, 0.88, 1.26, 8);
  addEngineGrille(hb, pal.dark, -0.58, 1.44, -2.42, 0.88, 1.26, 8);
  addTurretRing(hb, 0, 1.44, -0.18, 1.24, 24);

  // --- Toggleable Tall Clean Modular Composite Lynx Side Skirts ---
  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 1.65;
    for (let i = 0; i < 5; i++) {
      const z = 2.12 - i * 1.06;
      addBeveledBox(sb, i % 2 === 0 ? pal.base : pal.dark, 0.13, 0.44, 0.98, sx, 0.98, z, 0.022, pal.base);
    }
    sb.addBox(pal.accent, 0.145, 0.06, 0.42, sx, 1.08, 1.62);
    sb.addBox(pal.carbon, 0.145, 0.09, 0.82, sx, 0.82, -1.06);
  }
  const skirtsGroup = sb.build('Lynx_SideSkirts', mats);

  // --- Turret: Sharp-Edged Wide-Hex Faceted Lynx 120 Wedge Turret (v15) ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'Lynx_TurretPivot';
  turretPivot.position.set(0, 1.52, -0.18);
  const tb = new MeshBatcher();

  addHexagonalTurretShell(tb, {
    radius: 1.20,
    height: 0.64,
    profile: 'wide-hex',
    widthScale: 1.06,
    frontScale: 1.04,
    chineBulge: 1.07,
    topRatio: 0.89,
    chamferH: 0.08,
    chamferRatio: 0.77,
    baseMat: pal.base,
    darkMat: pal.dark,
    beltYRatio: 0.42,
    eraRing: {
      count: 9,
      thick: 0.12,
      y0: 0.16,
      y1: 0.50,
      mat: pal.base,
      topMat: pal.dark,
    },
  });
  // Crisp tapered rear bustle box + Image-9 open-bar rear stowage basket + blow-out panel seams
  addBeveledBox(tb, pal.base, 1.52, 0.48, 1.32, 0, 0.36, -1.38, 0.065, pal.dark);
  addBeveledBox(tb, pal.dark, 1.26, 0.05, 1.04, 0, 0.62, -1.40, 0.015);
  addBustleStowageBasket(tb, pal.carbon, 0, 0.22, 0.56, -2.02, -2.48, 0.68, 0.56);
  addBeveledBox(tb, pal.carbon, 0.88, 0.48, 0.66, 0, 0.38, 1.08, 0.055);

  // Twin Lynx 120 roof-edge 6-tube ROSY/smoke discharger rows + side AESA panels!
  for (const s of [-1, 1] as const) {
    addSmokeBank(tb, pal.carbon, s * 0.88, 0.66, -0.82, 1, 6, s * 1.38, -0.32, 0.72);
    addAesaPanel(tb, pal.carbon, s * 1.18, 0.38, 0.66, 0.46, 0.26, 0.07, [0, s * 1.05, 0]);
    tb.addBox(pal.accent, 0.04, 0.08, 0.46, s * 0.78, 0.42, -1.52);
  }
  // Recessed asymmetric front-cheek EOSS gunner primary sight w/ open shutter doors + tall SEOSS-2 commander sight + rear RWS!
  addEossCameraPod(tb, pal.base, pal.dark, pal.optic, -0.68, 0.58, 0.94, 0.96, 0.18, 0, true);
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, 0.58, 0.64, 0.44, 1.12, 0);
  addStealthRWS(tb, 'natter-kf51', pal, 0.0, 0.64, -0.96, 0);
  addCircularHatchDrum(tb, pal.base, pal.dark, -0.46, 0.64, -0.18, 0.27, 0.07, 0, pal.optic);
  addAcousticCrossMast(tb, pal.base, pal.dark, 0.52, 0.60, -1.48, 0.66);
  for (const [lx, lz] of [[0.72, 0.46], [-0.72, 0.46], [0.68, -0.68], [-0.68, -0.68]]) {
    addLwrDrum(tb, pal.dark, lx, 0.64, lz, 0.95);
  }
  addWhipAntenna(tb, -0.62, 0.60, -1.96, 1.65);
  addWhipAntenna(tb, 0.62, 0.60, -1.96, 1.50);
  turretPivot.add(tb.build('Lynx_TurretHull', mats));

  // --- Main Gun: 120 mm L/44 low-recoil w/ signature Lynx 120 tapered breech shroud & 3 cooling louver vents! ---
  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'Lynx_GunPitch';
  gunPitchPivot.position.set(0.04, 0.38, 1.24);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'Lynx_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  // 3 signature bold dark cooling vent slots flush with the upper tapered breech shroud (exact Lynx 120 ref!)
  addLoftedShroudZ(gb, pal.base, [
    { z: -0.14, xy: stealthHexXY(0.36, 0.26, 0.22, 0.22, 0.02, -0.18), mat: pal.dark },
    { z: 0.48, xy: stealthHexXY(0.28, 0.21, 0.17, 0.19, 0.02, -0.15), mat: pal.base },
    { z: 0.68, xy: stealthHexXY(0.266, 0.199, 0.162, 0.183, 0.017, -0.146), mat: pal.carbon },
    { z: 0.80, xy: stealthHexXY(0.258, 0.192, 0.157, 0.179, 0.015, -0.143), mat: pal.base },
    { z: 1.04, xy: stealthHexXY(0.241, 0.179, 0.147, 0.171, 0.012, -0.138), mat: pal.carbon },
    { z: 1.16, xy: stealthHexXY(0.233, 0.172, 0.142, 0.166, 0.010, -0.136), mat: pal.base },
    { z: 1.40, xy: stealthHexXY(0.216, 0.159, 0.132, 0.158, 0.007, -0.131), mat: pal.carbon },
    { z: 1.52, xy: stealthHexXY(0.208, 0.152, 0.127, 0.154, 0.005, -0.128), mat: pal.base },
    { z: 1.92, xy: stealthHexXY(0.18, 0.13, 0.11, 0.14, 0.0, -0.12), mat: pal.dark },
    { z: 2.12, xy: stealthHexXY(0.12, 0.085, 0.08, 0.105, 0.0, -0.095) },
  ], true, true, pal.carbon);
  gb.pushTransform([0, 0, 2.04], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder(pal.base, 0.086, 0.106, 3.05, 16, 0, 1.52, 0);
  gb.addCylinder(pal.carbon, 0.104, 0.104, 0.08, 14, 0, 1.38, 0);
  gb.addCylinder('tank_gun_steel', 0.112, 0.098, 0.32, 12, 0, 3.16, 0);
  gb.addCylinder('tank_gun_bore', 0.064, 0.064, 0.06, 12, 0, 3.33, 0);
  gb.popMatrix();
  gb.addBox(pal.carbon, 0.048, 0.10, 0.09, 0, 0.14, 5.18);
  barrelRecoil.add(gb.build('Lynx_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 5.56, 1.15);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    'lx120-lynx',
    'Lynx',
    spec,
    hb.build('Lynx_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 9.28, widthM: 3.34, recoilDist: 0.44, baseGunPitch: -0.035 },
    mode,
    skirtsOn,
    sweep
  );
}

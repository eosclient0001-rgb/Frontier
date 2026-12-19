import * as THREE from 'three';
import { MeshBatcher } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import type { TankDriveMode } from './types';
import { addSideProfile, type TrackSpec } from './tankTreads';
import {
  addAcousticCrossMast,
  addAesaPanel,
  addBeveledBox,
  addBoltedFlangeRing,
  addBustleStowageBasket,
  addChinedShell,
  addCircularHatchDrum,
  addCrewCapsuleHatches,
  addDetailedSeossSight,
  addEngineGrille,
  addEossCameraPod,
  addExternalDrum,
  addGrabRail,
  addHexagonalTurretShell,
  buildHexTurretRing,
  addLidarRadarDrum,
  addLoftedShroudZ,
  addLwrDrum,
  addSasCameraPod,
  addSmokeBank,
  addStealthHeadlights,
  addStealthRWS,
  addTowShackle,
  addTurretRing,
  addWhipAntenna,
  buildMuzzleFlash,
  finalizeTank,
  scaleXZ,
  stealthHexXY,
  type BuiltTank,
  type TankPalette,
} from './tankParts';

// ===========================================================================
// HEAVY 1. IRONCLAD KF-EVO — Pz.VI 8-Axle Interleaved Heavy Chassis +
//          Upgraded KF51 Panther EVO Turret w/ Cylindrical Crown & Sensors
// ===========================================================================
export function buildTigerIronclad(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const axleZs = [1.82, 1.32, 0.82, 0.32, -0.18, -0.68, -1.18, -1.68];
  const spec: TrackSpec = {
    trackCenterX: 1.44,
    trackWidth: 0.72,
    linkPitch: 0.195,
    padThick: 0.072,
    linkStyle: 'tiger-wide',
    hullSideX: 0.96,
    sprocket: { z: 2.58, y: 0.78, r: 0.40, teeth: 18, isRear: false },
    idler: { z: -2.48, y: 0.72, r: 0.33 },
    roadWheels: axleZs.map((z, i) => ({
      z,
      y: 0.472,
      r: 0.40,
      style: 'tiger',
      lateralMode: i % 2 === 0 ? 'interleaved-outer' : 'interleaved-mid',
    })),
    returnRollers: [],
    restTopOnRoadWheels: true,
    suspensionType: 'torsion-bar',
    armDir: 1,
    armLen: 0.32,
    maxSag: 0.042,
    maxDeflectUp: 0.21,
    maxDeflectDown: 0.08,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-3.02, 0.56], [-3.28, 1.08], [-3.18, 1.56],
      [1.82, 1.56], [3.26, 1.24], [3.38, 1.04],
      [2.82, 0.54], [-2.52, 0.54],
    ],
    -0.98,
    0.98
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 0.96, s * 1.84);
    const x1 = Math.max(s * 0.96, s * 1.84);
    addSideProfile(
      hb,
      pal.base,
      [
        [-3.26, 1.30], [-3.16, 1.56], [1.80, 1.56],
        [3.32, 1.38], [3.46, 1.24], [3.22, 1.18], [2.98, 1.29],
      ],
      x0,
      x1
    );
    hb.addBox(pal.carbon, 0.82, 0.085, 0.34, s * 1.44, 1.19, 3.32);
    addTowShackle(hb, s * 0.72, 0.96, 3.36, 1.15);
    addBeveledBox(hb, pal.dark, 0.68, 0.32, 0.22, s * 0.68, 1.38, -3.28, 0.04);
    hb.addBox('tank_gun_bore', 0.54, 0.18, 0.05, s * 0.68, 1.38, -3.38);
    hb.addBox('tank_taillight_red', 0.22, 0.06, 0.04, s * 1.48, 1.44, -3.26);
    hb.addBox(pal.dark, 0.035, 0.16, 0.58, s * 1.845, 1.44, 0.96);
    hb.addBox(pal.accent, 0.04, 0.09, 0.28, s * 1.848, 1.44, 1.10);
    hb.addBox(pal.dark, 0.035, 0.14, 0.48, s * 1.845, 1.44, -0.78);
    hb.addBox(pal.accent, 0.04, 0.08, 0.22, s * 1.848, 1.44, -0.68);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.85, 1.42, 2.72, [0, s * 0.62, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.85, 1.42, -2.76, [0, s * 2.52, 0]);
  }
  hb.pushTransform([0, 1.44, 2.52], [0.22, 0, 0]);
  addBeveledBox(hb, pal.dark, 1.82, 0.07, 1.12, 0, 0.03, 0, 0.03, pal.base);
  hb.addBox(pal.dark, 0.64, 0.02, 0.34, -0.34, 0.072, 0.16);
  hb.addBox(pal.accent, 0.26, 0.025, 0.14, -0.46, 0.076, 0.22);
  hb.addBox(pal.dark, 0.52, 0.02, 0.30, 0.42, 0.072, -0.18);
  hb.popMatrix();
  addStealthHeadlights(hb, 1.40, 1.29, 3.38, 0.56, 0.12, 0.06, 0.08, 'dots5');
  addCrewCapsuleHatches(hb, pal, 1.56, 1.72);
  for (const sx of [-0.90, 0.90]) {
    addEngineGrille(hb, pal.dark, sx, 1.56, -2.06, 1.10, 1.46, 9);
  }
  addTurretRing(hb, 0, 1.56, 0.16, 1.32, 24);

  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 1.84;
    for (let i = 0; i < 4; i++) {
      const z = 2.04 - i * 1.36;
      sb.pushTransform([sx, 1.22, z], [0, 0, s * 0.24]);
      addBeveledBox(sb, i % 2 === 0 ? pal.dark : pal.base, 0.09, 0.26, 1.28, 0, 0, 0, 0.02);
      if (i === 0) sb.addBox(pal.accent, 0.11, 0.06, 0.30, 0, 0.03, 0.26);
      sb.popMatrix();
    }
  }
  const skirtsGroup = sb.build('Tiger_SideFenders', mats);

  // --- Turret: KF51 EVO upgraded w/ prominent bolted circular-cylindrical turret drum core & full optics! ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'Tiger_TurretPivot';
  turretPivot.position.set(0, 1.64, 0.16);
  const tb = new MeshBatcher();

  const kfChine: Array<[number, number]> = [
    [-0.52, 2.02], [0.52, 2.02],
    [1.36, 1.48], [1.74, 0.56], [1.68, -0.68], [1.46, -1.96],
    [0.98, -2.56], [-0.98, -2.56],
    [-1.46, -1.96], [-1.68, -0.68], [-1.74, 0.56], [-1.36, 1.48],
  ];
  const upperEdgeMats: Array<MaterialKey | undefined> = [
    pal.carbon, pal.base, pal.dark, pal.base, pal.dark, pal.base,
    pal.dark, pal.base, pal.dark, pal.base, pal.dark, pal.base,
  ];
  addChinedShell(
    tb,
    pal.base,
    [
      { y: 0.00, xz: scaleXZ(kfChine, 0.84, 0.90, -0.04), mat: pal.carbon },
      { y: 0.24, xz: kfChine, mat: pal.base, edgeMats: upperEdgeMats },
      { y: 0.68, xz: scaleXZ(kfChine, 0.80, 0.86, -0.06), mat: pal.dark },
      { y: 0.80, xz: scaleXZ(kfChine, 0.68, 0.78, -0.08), mat: pal.base },
    ],
    pal.dark,
    pal.carbon
  );
  // Prominent stepped flat-topped circular cylindrical turret crown drum collar + dual hatch drums!
  addBoltedFlangeRing(tb, pal.dark, 'tank_steel_worn', 0, 0.00, 0, 1.24, 1.38, 0.055, 24, 32);
  addCircularHatchDrum(tb, pal.base, pal.dark, -0.44, 0.80, 0.08, 0.30, 0.08, 0, pal.optic);
  addCircularHatchDrum(tb, pal.base, pal.dark, 0.44, 0.80, -0.04, 0.30, 0.08, 0, pal.optic);

  for (const s of [-1, 1] as const) {
    addChinedShell(
      tb,
      pal.dark,
      [
        { y: 0.26, xz: [[s * 1.42, 0.42], [s * 1.80, 0.06], [s * 1.72, -1.26], [s * 1.38, -1.48]], mat: pal.carbon },
        { y: 0.42, xz: [[s * 1.42, 0.36], [s * 1.88, -0.02], [s * 1.78, -1.18], [s * 1.38, -1.42]], mat: pal.dark },
        { y: 0.60, xz: [[s * 1.34, 0.28], [s * 1.62, -0.06], [s * 1.56, -1.10], [s * 1.30, -1.32]] },
      ],
      pal.base,
      pal.carbon
    );
    for (let k = 0; k < 4; k++) {
      tb.pushTransform([s * 1.78, 0.38, -0.18 - k * 0.17], [0.22, s * 1.15, -s * 0.24]);
      tb.addCylinder(pal.carbon, 0.036, 0.038, 0.14, 8, 0, 0.04, 0);
      tb.popMatrix();
    }
    addAesaPanel(tb, pal.carbon, s * 1.38, 0.46, 0.94, 0.50, 0.28, 0.075, [-0.52, s * 1.12, 0]);
    tb.pushTransform([s * 1.52, 0.56, -0.58], [0, 0, s * 0.26]);
    tb.addBox(pal.accent, 0.04, 0.16, 0.38, 0, 0, 0);
    tb.addBox(pal.accent, 0.04, 0.12, 0.24, 0, -0.14, -0.22);
    tb.popMatrix();
  }
  // Upgraded asymmetric EOSS gunner primary sight w/ open armored shutter doors + dual lenses!
  addEossCameraPod(tb, pal.base, pal.dark, pal.optic, -0.68, 0.80, 1.24, 1.08, 0, 0, true);
  // Pop-up quad-cell HERO-120 loitering-munition launcher bay
  tb.pushTransform([-0.58, 0.88, -1.36], [-0.28, 0, 0]);
  addBeveledBox(tb, pal.dark, 0.68, 0.24, 1.18, 0, 0.08, 0, 0.04, pal.carbon);
  for (const dx of [-0.15, 0.15]) {
    tb.addBox(pal.accent, 0.18, 0.04, 0.04, dx, 0.14, 0.58);
  }
  tb.popMatrix();
  // Full-detail circular-cylindrical SEOSS commander sight + Natter RWS + LWR drums + acoustic mast!
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, 0.68, 0.80, 0.68, 1.12, 0);
  addStealthRWS(tb, 'natter-kf51', pal, 0.46, 0.80, -0.92, 0);
  addAcousticCrossMast(tb, pal.base, pal.dark, 0.72, 0.78, -1.78, 0.68);
  for (const [lx, lz] of [[0.76, 0.28], [-0.76, 0.28], [0.72, -1.26], [-0.72, -1.26]]) {
    addLwrDrum(tb, pal.dark, lx, 0.80, lz, 0.96);
  }
  addBeveledBox(tb, pal.carbon, 0.88, 0.58, 0.64, 0, 0.42, 1.78, 0.06);
  addWhipAntenna(tb, -0.74, 0.72, -1.96, 1.70);
  addWhipAntenna(tb, 0.74, 0.72, -1.96, 1.70);
  turretPivot.add(tb.build('Tiger_TurretHull', mats));

  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'Tiger_GunPitch';
  gunPitchPivot.position.set(0, 0.42, 1.88);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'Tiger_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  gb.pushTransform([-0.24, 0.16, 0.36], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder('tank_gun_steel', 0.020, 0.026, 0.72, 8, 0, 0.36, 0);
  gb.popMatrix();
  addLoftedShroudZ(gb, pal.base, [
    { z: -0.18, xy: stealthHexXY(0.36, 0.22, 0.24, 0.22, 0, -0.20), mat: pal.dark },
    { z: 0.46, xy: stealthHexXY(0.24, 0.14, 0.16, 0.18, 0, -0.16), mat: pal.base },
    { z: 1.55, xy: stealthHexXY(0.15, 0.095, 0.10, 0.13, 0, -0.12), mat: pal.carbon },
    { z: 1.74, xy: stealthHexXY(0.185, 0.115, 0.12, 0.16, 0, -0.15), mat: pal.base },
    { z: 2.38, xy: stealthHexXY(0.185, 0.115, 0.12, 0.16, 0, -0.15), mat: pal.dark },
    { z: 2.58, xy: stealthHexXY(0.125, 0.08, 0.085, 0.11, 0, -0.10), mat: pal.base },
    { z: 3.92, xy: stealthHexXY(0.118, 0.075, 0.08, 0.105, 0, -0.095), mat: pal.accent },
    { z: 4.38, xy: stealthHexXY(0.115, 0.072, 0.078, 0.102, 0, -0.092), mat: pal.base },
    { z: 5.02, xy: stealthHexXY(0.128, 0.082, 0.088, 0.114, 0, -0.105) },
  ], true, true, pal.carbon);
  addLoftedShroudZ(gb, pal.dark, [
    { z: 5.00, xy: stealthHexXY(0.138, 0.088, 0.094, 0.122, 0, -0.112), mat: pal.carbon },
    { z: 5.38, xy: stealthHexXY(0.148, 0.094, 0.100, 0.132, 0, -0.120) },
  ], true, false, 'tank_gun_bore');
  gb.addBox(pal.carbon, 0.055, 0.12, 0.12, 0, 0.16, 5.18);
  barrelRecoil.add(gb.build('Tiger_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 5.56, 1.25);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    'tiger-ironclad',
    'Tiger',
    spec,
    hb.build('Tiger_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 10.22, widthM: 3.78, recoilDist: 0.46, baseGunPitch: -0.035 },
    mode,
    skirtsOn,
    sweep
  );
}

// ===========================================================================
// HEAVY 2. M140 KODIAK — 8-Wheel Heavy Breakthrough Prototype (CATTB 140 mm)
// ===========================================================================
export function buildM140Kodiak(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const spec: TrackSpec = {
    trackCenterX: 1.52,
    trackWidth: 0.74,
    linkPitch: 0.194,
    padThick: 0.070,
    linkStyle: 'modern-dual',
    hullSideX: 1.06,
    sprocket: { z: -3.36, y: 0.76, r: 0.36, teeth: 12, isRear: true },
    idler: { z: 3.38, y: 0.79, r: 0.32 },
    roadWheels: [2.68, 1.92, 1.16, 0.40, -0.36, -1.12, -1.88, -2.64].map((z) => ({
      z,
      y: 0.405,
      r: 0.335,
      style: 'dish',
    })),
    returnRollers: [
      { z: 1.88, y: 0.99, r: 0.095 },
      { z: 0.62, y: 0.99, r: 0.095 },
      { z: -0.64, y: 0.99, r: 0.095 },
      { z: -1.90, y: 0.99, r: 0.095 },
    ],
    suspensionType: 'torsion-bar',
    armDir: 1,
    armLen: 0.36,
    maxSag: 0.026,
    maxDeflectUp: 0.24,
    maxDeflectDown: 0.09,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  // --- Hull: Massive elongated 8-wheel heavy breakthrough hull ---
  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-3.94, 0.58], [-4.18, 1.12], [-4.06, 1.50],
      [2.18, 1.50], [3.98, 1.12], [3.84, 0.78],
      [3.04, 0.50], [-3.22, 0.50],
    ],
    -1.06,
    1.06
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 1.04, s * 1.94);
    const x1 = Math.max(s * 1.04, s * 1.94);
    addSideProfile(
      hb,
      pal.base,
      [
        [-4.12, 1.25], [-4.02, 1.50], [2.16, 1.50],
        [3.78, 1.32], [3.96, 1.18], [3.68, 1.14], [3.34, 1.24],
      ],
      x0,
      x1
    );
    hb.addBox(pal.carbon, 0.86, 0.095, 0.42, s * 1.50, 1.15, 3.78);
    addTowShackle(hb, s * 0.76, 0.88, 3.92, 1.25);
    hb.addBox('tank_taillight_red', 0.24, 0.08, 0.04, s * 1.60, 1.36, -4.14);
    // Oversized twin louvered rear turbine exhaust housings
    addBeveledBox(hb, pal.dark, 0.68, 0.48, 0.22, s * 0.68, 1.16, -4.18, 0.045);
    for (let i = 0; i < 6; i++) {
      hb.addBox('tank_steel_track', 0.58, 0.030, 0.24, s * 0.68, 0.98 + i * 0.068, -4.20);
    }
    // 6 hull SAS micro-camera pods (front, mid, rear)
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.95, 1.38, 3.36, [0, s * 0.62, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.95, 1.38, 0.0, [0, s * 1.57, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.95, 1.38, -3.52, [0, s * 2.52, 0]);
  }
  // Heavy bolted composite NERA glacis beak slab
  hb.pushTransform([0, 1.32, 3.04], [0.21, 0, 0]);
  addBeveledBox(hb, pal.dark, 2.02, 0.11, 1.46, 0, 0.05, 0, 0.035, pal.base);
  hb.addBox(pal.accent, 0.84, 0.025, 0.12, 0, 0.11, 0.48);
  hb.popMatrix();
  addStealthHeadlights(hb, 1.48, 1.24, 3.86, 0.58, 0.13, 0.08, 0.08, 'dots5');
  addCrewCapsuleHatches(hb, pal, 1.50, 2.26);
  addEngineGrille(hb, pal.dark, -0.92, 1.50, -2.86, 1.18, 1.72, 10);
  addEngineGrille(hb, pal.dark, 0.92, 1.50, -2.86, 1.18, 1.72, 10);
  addTurretRing(hb, 0, 1.50, 0.18, 1.52, 28);

  // --- Toggleable Heavy Multi-Block Composite Reactive Side Skirts ---
  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 1.96;
    for (let i = 0; i < 6; i++) {
      const z = 2.86 - i * 1.12;
      addBeveledBox(sb, i % 2 === 0 ? pal.base : pal.dark, 0.20, 0.48, 1.04, sx, 0.98, z, 0.03, pal.base, pal.dark);
      sb.addBox(pal.carbon, 0.215, 0.10, 0.98, sx, 0.76, z);
    }
    sb.addBox(pal.accent, 0.22, 0.055, 0.88, sx, 1.04, 2.86);
    sb.addBox(pal.dark, 0.14, 0.24, 0.72, sx, 1.16, -3.44);
  }
  const skirtsGroup = sb.build('Kodiak_SideSkirts', mats);

  // --- Turret: Monumental Wide Flat-Topped Circular-Cylindrical Armored Drum Turret! ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'Kodiak_TurretPivot';
  turretPivot.position.set(0, 1.58, 0.18);
  const tb = new MeshBatcher();

  // Sharp-edged wide-hex faceted heavy M140 Kodiak wedge turret (v15)
  addHexagonalTurretShell(tb, {
    radius: 1.46,
    height: 0.74,
    profile: 'wide-hex',
    widthScale: 1.08,
    frontScale: 1.05,
    chineBulge: 1.08,
    topRatio: 0.89,
    chamferH: 0.095,
    chamferRatio: 0.77,
    baseMat: pal.base,
    darkMat: pal.dark,
    beltYRatio: 0.50,
    eraRing: {
      count: 12,
      thick: 0.17,
      y0: 0.16,
      y1: 0.58,
      mat: pal.base,
      topMat: pal.dark,
    },
  });
  // Massive cantilevered twin-cell rear 140 mm autoloader bustle w/ open-bar stowage rack & bronze trim
  addBeveledBox(tb, pal.base, 2.12, 0.58, 1.62, 0, 0.42, -1.74, 0.075, pal.dark);
  addBeveledBox(tb, pal.dark, 1.84, 0.06, 1.30, 0, 0.73, -1.76, 0.02);
  addBustleStowageBasket(tb, pal.carbon, 0, 0.24, 0.66, -2.54, -3.02, 0.96, 0.78);
  for (const s of [-1, 1] as const) {
    tb.addBox(pal.accent, 0.04, 0.07, 1.12, s * 1.07, 0.48, -1.74);
    addGrabRail(tb, s * 0.94, 0.71, -1.74, 1.24, 0);
    // CATTB iconic massive angled 4×3 (12-tube!) heavy smoke/countermeasure discharger stacks!
    addSmokeBank(tb, pal.carbon, s * 1.58, 0.48, 0.76, 4, 3, s * 0.88, -0.34, 0.96);
    // Front & rear recessed AESA phased-array panels
    addAesaPanel(tb, pal.carbon, s * 1.16, 0.42, 1.18, 0.52, 0.30, 0.08, [0, s * 0.72, 0]);
    addAesaPanel(tb, pal.carbon, s * 0.68, 0.44, -2.56, 0.50, 0.28, 0.07, [0, Math.PI, 0]);
  }
  // 8-tube outward-canted circular APS interceptor ring around the upper hex turret roof perimeter!
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const ar = 1.18;
    tb.pushTransform([Math.sin(a) * ar, 0.70, Math.cos(a) * ar], [0.28, a, 0]);
    tb.addCylinder(pal.carbon, 0.056, 0.062, 0.22, 10, 0, 0.06, 0);
    tb.addCylinder('tank_steel_worn', 0.050, 0.050, 0.018, 10, 0, 0.175, 0);
    tb.popMatrix();
  }
  // Heavy front recessed mantlet trunnion cradle
  addBeveledBox(tb, pal.carbon, 1.08, 0.58, 0.72, 0, 0.42, 1.32, 0.065);
  // Dual flat-top circular armored hatch drums
  addCircularHatchDrum(tb, pal.base, pal.dark, -0.62, 0.74, -0.18, 0.30, 0.085, 0, pal.optic);
  addCircularHatchDrum(tb, pal.base, pal.dark, 0.62, 0.74, -0.18, 0.30, 0.085, 0, pal.optic);
  // Dual full-detail circular-cylindrical SEOSS panoramic sights + heavy ARX30 cylindrical-turret RWS + LiDAR crown!
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, -0.78, 0.74, 0.62, 1.12, 0);
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, 0.78, 0.74, 0.62, 1.12, 0);
  addEossCameraPod(tb, pal.base, pal.dark, pal.optic, -0.74, 0.44, 1.28, 0.96, 0.34, 0, true);
  addStealthRWS(tb, 'arx30-cyl', pal, 0.0, 0.74, -0.68, 0);
  addLidarRadarDrum(tb, pal.base, pal.dark, 'tank_led_amber', 0.0, 0.74, 0.48, 0.24, 0.20, true);
  addAcousticCrossMast(tb, pal.base, pal.dark, 0.76, 0.71, -1.68, 0.78);
  for (const [lx, lz] of [[0.86, 0.30], [-0.86, 0.30], [0.78, -0.92], [-0.78, -0.92]]) {
    addLwrDrum(tb, pal.dark, lx, 0.74, lz, 1.0);
  }
  addWhipAntenna(tb, -0.92, 0.71, -2.42, 1.85);
  addWhipAntenna(tb, 0.92, 0.71, -2.42, 1.85);
  turretPivot.add(tb.build('Kodiak_TurretHull', mats));

  // --- Main Gun: Gargantuan 140 mm XM291-style smoothbore w/ massive cylindrical recuperator jacket & tri-baffle brake! ---
  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'Kodiak_GunPitch';
  gunPitchPivot.position.set(0, 0.42, 1.48);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'Kodiak_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  gb.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder(pal.dark, 0.28, 0.34, 0.68, 20, 0, 0.24, 0);
  gb.addCylinder(pal.base, 0.21, 0.24, 1.72, 20, 0, 1.38, 0); // CATTB thick cylindrical rear recuperator jacket
  gb.addCylinder(pal.accent, 0.222, 0.222, 0.12, 20, 0, 2.08, 0);
  gb.addCylinder(pal.base, 0.128, 0.152, 1.18, 18, 0, 2.78, 0);
  gb.addCylinder(pal.dark, 0.192, 0.192, 0.72, 18, 0, 3.62, 0); // heavy fume extractor
  gb.addCylinder(pal.base, 0.106, 0.126, 1.54, 18, 0, 4.68, 0);
  // Brutal cylindrical tri-baffle muzzle brake
  gb.addCylinder('tank_gun_steel', 0.162, 0.148, 0.78, 16, 0, 5.76, 0);
  gb.addCylinder('tank_gun_bore', 0.082, 0.082, 0.07, 14, 0, 6.16, 0);
  gb.popMatrix();
  for (const bz of [5.52, 5.74, 5.96]) {
    gb.addBox('tank_gun_bore', 0.36, 0.11, 0.095, 0, 0, bz);
  }
  gb.addBox(pal.carbon, 0.056, 0.13, 0.12, 0, 0.195, 5.68);
  barrelRecoil.add(gb.build('Kodiak_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 6.36, 1.40);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    'm140-kodiak',
    'Kodiak',
    spec,
    hb.build('Kodiak_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 11.45, widthM: 3.96, recoilDist: 0.50, baseGunPitch: -0.035 },
    mode,
    skirtsOn,
    sweep
  );
}

// ===========================================================================
// HEAVY 3. OBJ-295 MONOLITH — Super-Heavy 152 mm Prototype (Object 195)
// ===========================================================================
export function buildObj295Monolith(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const spec: TrackSpec = {
    trackCenterX: 1.54,
    trackWidth: 0.76,
    linkPitch: 0.198,
    padThick: 0.072,
    linkStyle: 'tiger-wide',
    hullSideX: 1.06,
    sprocket: { z: -3.28, y: 0.78, r: 0.37, teeth: 14, isRear: true },
    idler: { z: 3.30, y: 0.80, r: 0.33 },
    roadWheels: [2.52, 1.68, 0.84, 0.0, -0.84, -1.68, -2.52].map((z) => ({
      z,
      y: 0.437,
      r: 0.365,
      style: 'spoke6',
    })),
    returnRollers: [
      { z: 1.68, y: 1.02, r: 0.095 },
      { z: 0.0, y: 1.02, r: 0.095 },
      { z: -1.68, y: 1.02, r: 0.095 },
    ],
    suspensionType: 'torsion-bar',
    armDir: -1,
    armLen: 0.36,
    maxSag: 0.030,
    maxDeflectUp: 0.24,
    maxDeflectDown: 0.09,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  // --- Hull: Brutal low-slung 7-wheel super-heavy hull w/ dual Relikt-II ERA & dozer lip ---
  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-3.86, 0.60], [-4.12, 1.12], [-3.98, 1.52],
      [2.12, 1.52], [3.96, 1.08], [3.74, 0.76],
      [2.94, 0.52], [-3.12, 0.52],
    ],
    -1.06,
    1.06
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 1.04, s * 1.98);
    const x1 = Math.max(s * 1.04, s * 1.98);
    addSideProfile(
      hb,
      pal.base,
      [
        [-4.06, 1.28], [-3.96, 1.52], [2.10, 1.52],
        [3.72, 1.32], [3.88, 1.18], [3.56, 1.18], [3.26, 1.27],
      ],
      x0,
      x1
    );
    addTowShackle(hb, s * 0.78, 0.86, 3.84, 1.25);
    hb.addBox('tank_taillight_red', 0.20, 0.07, 0.04, s * 1.62, 1.38, -4.08);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.99, 1.40, 3.24, [0, s * 0.62, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.99, 1.40, 0.0, [0, s * 1.57, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.99, 1.40, -3.44, [0, s * 2.52, 0]);
  }
  // Dual-row heavy sloped Relikt-II ERA bricks across entire glacis
  hb.pushTransform([0, 1.32, 3.04], [0.24, 0, 0]);
  for (let row = 0; row < 2; row++) {
    for (let col = -3; col <= 3; col++) {
      addBeveledBox(hb, pal.accent, 0.26, 0.115, 0.48, col * 0.29, 0.055, (row - 0.5) * 0.54, 0.02);
    }
  }
  hb.popMatrix();
  // Heavy self-entrenching armored lower nose dozer blade
  addBeveledBox(hb, pal.carbon, 2.48, 0.28, 0.16, 0, 0.72, 3.88, 0.035);
  addCrewCapsuleHatches(hb, pal, 1.52, 2.18);
  addStealthHeadlights(hb, 1.52, 1.26, 3.78, 0.46, 0.12, 0.06, 0.08, 'dual-proj');
  addEngineGrille(hb, pal.dark, 0, 1.52, -2.76, 2.24, 1.66, 11);
  addExternalDrum(hb, pal.dark, -0.68, 1.24, -4.38, 0.26, 1.02);
  addExternalDrum(hb, pal.dark, 0.68, 1.24, -4.38, 0.26, 1.02);
  addExternalDrum(hb, 'tank_wood_log', 0, 0.84, -4.32, 0.16, 2.68);
  addTurretRing(hb, 0, 1.52, 0.14, 1.44, 28);

  // --- Toggleable Heavy Stepped NERA Side Skirts + Rear Anti-RPG Bar Slat Cage ---
  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 2.00;
    for (let i = 0; i < 4; i++) {
      const z = 2.74 - i * 1.12;
      addBeveledBox(sb, pal.base, 0.22, 0.50, 1.02, sx, 1.00, z, 0.03, pal.base, pal.dark);
      sb.addBox(pal.carbon, 0.235, 0.11, 0.96, sx, 0.77, z);
    }
    sb.addBox(pal.stripe, 0.24, 0.05, 0.88, sx, 1.06, 2.74);
    for (let r = 0; r < 5; r++) {
      sb.addBox('tank_steel_track', 0.065, 0.032, 2.48, sx, 0.78 + r * 0.12, -2.42);
    }
    for (let c = 0; c < 5; c++) {
      sb.addBox('tank_steel_track', 0.065, 0.54, 0.04, sx, 1.02, -1.32 - c * 0.55);
    }
  }
  const skirtsGroup = sb.build('Monolith_SideSkirts', mats);

  // --- Turret: Iconic Super-Heavy Vertical-Walled ERA-Ringed Flat-Top Cylindrical Drum Turret! ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'Monolith_TurretPivot';
  turretPivot.position.set(0, 1.62, 0.14);
  const tb = new MeshBatcher();

  // Sharp-edged stealth-hex monolithic super-heavy turret (v15)
  addHexagonalTurretShell(tb, {
    radius: 1.36,
    height: 0.72,
    profile: 'arrow-hex',
    widthScale: 1.08,
    frontScale: 1.06,
    chineBulge: 1.08,
    topRatio: 0.90,
    chamferH: 0.075,
    chamferRatio: 0.78,
    baseMat: pal.base,
    darkMat: pal.dark,
    beltYRatio: 0.26,
    eraRing: {
      count: 12,
      thick: 0.16,
      y0: 0.24,
      y1: 0.60,
      mat: pal.accent,
      topMat: pal.dark,
    },
  });
  // 8 staggered heavy horizontal Afganit-II APS interceptor tubes (4 per side) tucked under lower hex flange!
  for (const s of [-1, 1] as const) {
    for (let k = 0; k < 4; k++) {
      const a = s * (0.68 + k * 0.42);
      tb.pushTransform([Math.sin(a) * 1.28, 0.15, Math.cos(a) * 1.28], [Math.PI * 0.5, a, 0]);
      tb.addCylinder(pal.dark, 0.076, 0.082, 0.56, 10, 0, 0.14, 0);
      tb.addCylinder('tank_steel_worn', 0.070, 0.070, 0.028, 10, 0, 0.425, 0);
      tb.popMatrix();
    }
    addAesaPanel(tb, pal.carbon, s * 0.92, 0.44, 1.18, 0.48, 0.28, 0.08, [0, s * 0.62, 0]);
  }
  // Oversized cantilevered rear 152 mm autoloader bustle + rear slat rack
  addSideProfile(
    tb,
    pal.base,
    [[-3.22, 0.34], [-3.36, 0.54], [-3.28, 0.74], [-1.18, 0.74], [-1.18, 0.28]],
    -1.02,
    1.02
  );
  addBeveledBox(tb, pal.dark, 2.12, 0.06, 1.72, 0, 0.76, -2.26, 0.02);
  addGrabRail(tb, -0.92, 0.75, -2.24, 1.38, 0);
  addGrabRail(tb, 0.92, 0.75, -2.24, 1.38, 0);
  // Signature Object 195 coaxial side-mounted 30 mm 2A42 autocannon sharp hexagonal pod + solid bracket arm!
  tb.addBox(pal.dark, 0.56, 0.18, 0.34, 1.32, 0.44, 0.14);
  tb.pushTransform([1.62, 0.56, 0.14], [0, 0, 0]);
  addChinedShell(
    tb,
    pal.base,
    [
      { y: -0.18, xz: buildHexTurretRing(0, 0, 0.26, 'stealth-hex'), mat: pal.dark },
      { y: 0.0, xz: buildHexTurretRing(0, 0, 0.29, 'stealth-hex'), mat: pal.base },
      { y: 0.18, xz: buildHexTurretRing(0, 0, 0.25, 'stealth-hex'), mat: pal.dark },
      { y: 0.24, xz: buildHexTurretRing(0, 0, 0.19, 'stealth-hex') },
    ],
    pal.base,
    pal.dark
  );
  addBeveledBox(tb, pal.dark, 0.28, 0.26, 0.42, 0, 0.02, -0.26, 0.03);
  tb.pushTransform([0, 0.04, 0.24], [Math.PI * 0.5, 0, 0]);
  tb.addCylinder('tank_gun_steel', 0.028, 0.042, 1.88, 10, 0, 0.94, 0);
  tb.addCylinder('tank_obsidian', 0.054, 0.042, 0.18, 10, 0, 1.92, 0);
  tb.popMatrix();
  tb.popMatrix();
  // Port 4×2 angled smoke grenade cassette rack
  addSmokeBank(tb, pal.carbon, -1.62, 0.52, 0.28, 2, 4, -1.18, -0.36, 0.95);
  // Heavy front mantlet rotor housing
  addBeveledBox(tb, pal.carbon, 1.06, 0.58, 0.72, 0, 0.44, 1.24, 0.06);
  // Dual flat-top octagonal armored maintenance hatch drums
  addCircularHatchDrum(tb, pal.base, pal.dark, -0.62, 0.72, -0.42, 0.28, 0.075, 0, pal.optic);
  addCircularHatchDrum(tb, pal.base, pal.dark, 0.62, 0.72, -0.42, 0.28, 0.075, 0, pal.optic);

  // Towering Object-195-style stacked hexagonal panoramic sight + mm-wave radar tower!
  addChinedShell(
    tb,
    pal.dark,
    [
      { y: 0.72, xz: buildHexTurretRing(0, -0.02, 0.36, 'wide-hex'), mat: pal.dark },
      { y: 0.94, xz: buildHexTurretRing(0, -0.02, 0.30, 'wide-hex') },
    ],
    pal.dark,
    pal.dark
  );
  addLidarRadarDrum(tb, pal.base, pal.dark, 'tank_led_amber', 0, 0.94, -0.02, 0.27, 0.24, false);
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, 0, 1.18, -0.02, 1.24, 0);
  addLwrDrum(tb, pal.dark, 0, 1.78, -0.04, 1.10, 'tank_lens_ruby');
  // Secondary independent circular-cylindrical gunner sight drum (front-port) + front EOSS pod
  addEossCameraPod(tb, pal.base, pal.dark, pal.optic, -0.66, 0.78, 0.84, 1.02, 0.14, 0, true);
  addAcousticCrossMast(tb, pal.base, pal.dark, 0.54, 0.76, -1.62, 0.76);
  for (const [lx, lz] of [[0.84, 0.38], [-0.84, 0.38], [0.78, -0.82], [-0.78, -0.82]]) {
    addLwrDrum(tb, pal.dark, lx, 0.72, lz, 1.0, 'tank_lens_ruby');
  }
  addWhipAntenna(tb, -0.82, 0.76, -2.86, 1.90);
  addWhipAntenna(tb, 0.82, 0.76, -2.86, 1.70);
  turretPivot.add(tb.build('Monolith_TurretHull', mats));

  // --- Main Gun: Colossal 152 mm 2A83-style smoothbore cannon (thickest barrel in roster!) ---
  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'Monolith_GunPitch';
  gunPitchPivot.position.set(0, 0.44, 1.40);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'Monolith_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  gb.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder(pal.dark, 0.30, 0.36, 0.72, 20, 0, 0.24, 0);
  gb.addCylinder(pal.base, 0.22, 0.26, 1.65, 20, 0, 1.38, 0);
  gb.addCylinder(pal.carbon, 0.235, 0.235, 0.12, 20, 0, 1.24, 0);
  gb.addCylinder(pal.stripe, 0.228, 0.228, 0.10, 20, 0, 2.02, 0);
  gb.addCylinder(pal.base, 0.142, 0.175, 2.15, 18, 0, 3.22, 0);
  for (const bz of [2.72, 3.44, 4.16]) {
    gb.addCylinder(pal.carbon, 0.168, 0.168, 0.085, 16, 0, bz, 0);
  }
  gb.addCylinder(pal.base, 0.122, 0.142, 1.15, 18, 0, 4.82, 0);
  // Heavy cylindrical multi-port perforated 152 mm muzzle brake
  gb.addCylinder('tank_gun_steel', 0.176, 0.160, 0.86, 16, 0, 5.78, 0);
  gb.addCylinder('tank_gun_bore', 0.094, 0.094, 0.08, 14, 0, 6.22, 0);
  gb.popMatrix();
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + row * 0.28;
      gb.addBox('tank_gun_bore', 0.042, 0.042, 0.042, Math.cos(a) * 0.168, Math.sin(a) * 0.168, 5.48 + row * 0.155);
    }
  }
  gb.addBox(pal.carbon, 0.060, 0.14, 0.12, 0, 0.21, 5.72);
  barrelRecoil.add(gb.build('Monolith_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 6.42, 1.50);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    'obj295-monolith',
    'Monolith',
    spec,
    hb.build('Monolith_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 11.62, widthM: 4.02, recoilDist: 0.54, baseGunPitch: -0.035 },
    mode,
    skirtsOn,
    sweep
  );
}

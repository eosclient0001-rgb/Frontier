import * as THREE from 'three';
import { MeshBatcher } from './geom';
import type { MaterialLibrary } from './materials';
import type { TankClass, TankDriveMode, TankVariant } from './types';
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
  getTankPalette,
  scaleXZ,
  stealthHexXY,
  TANK_CATALOGUE,
  type BuiltTank,
  type TankPalette,
} from './tankParts';
import { buildC105Strider, buildLx120Lynx, buildR50Viper } from './tankLight';
import { buildM140Kodiak, buildObj295Monolith, buildTigerIronclad } from './tankHeavy';

export { TANK_CATALOGUE, type BuiltTank, type TankPalette };

// ===========================================================================
// MEDIUM 1. L-120 PALADIN — KNDS Leclerc Evolution Concept (Eurosatory 2024)
// ===========================================================================
function buildL120Paladin(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const spec: TrackSpec = {
    trackCenterX: 1.42,
    trackWidth: 0.60,
    linkPitch: 0.186,
    padThick: 0.066,
    linkStyle: 'modern-dual',
    hullSideX: 1.02,
    sprocket: { z: -2.78, y: 0.73, r: 0.34, teeth: 11, isRear: true },
    idler: { z: 2.82, y: 0.76, r: 0.30 },
    roadWheels: [2.06, 1.24, 0.42, -0.40, -1.22, -2.04].map((z) => ({
      z,
      y: 0.406,
      r: 0.34,
      style: 'spoke6',
    })),
    returnRollers: [
      { z: 1.48, y: 0.96, r: 0.09 },
      { z: 0.0, y: 0.96, r: 0.09 },
      { z: -1.48, y: 0.96, r: 0.09 },
    ],
    suspensionType: 'torsion-bar',
    armDir: 1,
    armLen: 0.34,
    maxSag: 0.026,
    maxDeflectUp: 0.23,
    maxDeflectDown: 0.09,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  // --- Hull: Sleek KNDS Leclerc Evolution ochre-gold & obsidian hull w/ diagonal bow cheek vents! ---
  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-3.38, 0.56], [-3.62, 1.08], [-3.50, 1.40],
      [1.76, 1.40], [3.54, 1.12], [3.38, 0.76],
      [2.56, 0.48], [-2.68, 0.48],
    ],
    -1.02,
    1.02
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 1.00, s * 1.80);
    const x1 = Math.max(s * 1.00, s * 1.80);
    addSideProfile(
      hb,
      pal.base,
      [
        [-3.56, 1.19], [-3.46, 1.40], [1.74, 1.40],
        [3.38, 1.24], [3.52, 1.10], [3.24, 1.10], [2.92, 1.18],
      ],
      x0,
      x1
    );
    // Black composite anti-slip deck tread pad on sloped forward bow corners (exact Eurosatory photo!)
    hb.pushTransform([s * 1.38, 1.34, 2.58], [0.10, 0, 0]);
    hb.addBox(pal.carbon, 0.68, 0.04, 1.08, 0, 0, 0);
    hb.popMatrix();
    // 4 bold diagonal dark louver intake vents on flared front fender cheek!
    for (let k = 0; k < 4; k++) {
      hb.pushTransform([s * 1.805, 1.22, 2.98 - k * 0.13], [0.42, 0, 0]);
      hb.addBox(pal.carbon, 0.035, 0.16, 0.036, 0, 0, 0);
      hb.popMatrix();
    }
    hb.addBox(pal.carbon, 0.76, 0.08, 0.36, s * 1.40, 1.08, 3.36);
    addTowShackle(hb, s * 0.68, 0.84, 3.48, 1.05);
    hb.addBox('tank_taillight_red', 0.22, 0.06, 0.04, s * 1.46, 1.26, -3.58);
    // Sleek twin matte-obsidian louvered rear turbine exhaust housings (Leclerc Evolution)
    addBeveledBox(hb, pal.carbon, 0.62, 0.36, 0.16, s * 0.62, 1.08, -3.62, 0.035);
    for (let i = 0; i < 5; i++) {
      hb.addBox('tank_steel_track', 0.52, 0.024, 0.18, s * 0.62, 0.96 + i * 0.058, -3.64);
    }
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.81, 1.30, 2.24, [0, s * 0.62, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.81, 1.30, -2.96, [0, s * 2.52, 0]);
  }
  hb.addBox(pal.carbon, 1.98, 0.10, 0.08, 0, 1.12, 3.52);
  addSasCameraPod(hb, pal.carbon, pal.optic, 0, 1.24, -3.59, [0, Math.PI, 0]);
  addStealthHeadlights(hb, 1.36, 1.16, 3.44, 0.56, 0.14, 0.12, 0.08, 'dual-proj');
  addCrewCapsuleHatches(hb, pal, 1.40, 1.86);
  addEngineGrille(hb, pal.dark, -0.78, 1.40, -2.42, 1.02, 1.44, 9);
  addEngineGrille(hb, pal.dark, 0.78, 1.40, -2.42, 1.02, 1.44, 9);
  addTurretRing(hb, 0, 1.40, 0.12, 1.28, 24);

  // --- Toggleable Leclerc Evolution Deep Vertical-Slotted Modular Side Skirts w/ Obsidian Drop Lip ---
  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 1.81;
    for (let i = 0; i < 6; i++) {
      const z = 2.38 - i * 0.96;
      addBeveledBox(sb, pal.base, 0.16, 0.44, 0.88, sx, 0.98, z, 0.024, pal.base, pal.dark);
      sb.addBox(pal.carbon, 0.175, 0.09, 0.84, sx, 0.76, z);
    }
    sb.addBox(pal.carbon, 0.12, 0.30, 0.62, sx, 1.06, -3.12);
  }
  const skirtsGroup = sb.build('Paladin_SideSkirts', mats);

  // --- Turret: Circular-Cylindrical Drum Core + Layered Curved Cheek Wings & Dark Horizontal Visor Band! ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'Paladin_TurretPivot';
  turretPivot.position.set(0, 1.48, 0.12);
  const tb = new MeshBatcher();

  // Sharp-edged arrowhead hexagonal turret (Leclerc Evolution / Leopard 2A8 wedge silhouette, v15!)
  addHexagonalTurretShell(tb, {
    radius: 1.26,
    height: 0.68,
    profile: 'arrow-hex',
    widthScale: 1.06,
    frontScale: 1.06,
    chineBulge: 1.08,
    topRatio: 0.89,
    chamferH: 0.085,
    chamferRatio: 0.77,
    baseMat: pal.base,
    darkMat: pal.dark,
  });
  // Layered sharp-faceted split armor cheek wedges framing a deep obsidian horizontal visor channel!
  for (const s of [-1, 1] as const) {
    // Swept front cheek wedge slab
    tb.pushTransform([s * 1.02, 0.36, 0.88], [0, s * 0.68, 0]);
    addBeveledBox(tb, pal.base, 0.92, 0.16, 0.24, 0, -0.14, 0, 0.025, pal.carbon);
    addBeveledBox(tb, pal.carbon, 0.88, 0.10, 0.18, 0, 0.0, -0.02, 0.015);
    addBeveledBox(tb, pal.base, 0.92, 0.16, 0.24, 0, 0.14, 0, 0.025, pal.dark);
    tb.popMatrix();
    // Crisp flat flank cheek appliqué slabs split by recessed dark visor slot
    tb.pushTransform([s * 1.44, 0.36, -0.08], [0, 0, s * 0.10]);
    addBeveledBox(tb, pal.base, 0.22, 0.16, 1.04, 0, -0.14, 0, 0.025, pal.carbon);
    addBeveledBox(tb, pal.carbon, 0.16, 0.10, 1.00, -s * 0.02, 0.0, 0, 0.015);
    addBeveledBox(tb, pal.base, 0.22, 0.16, 1.04, 0, 0.14, 0, 0.025, pal.dark);
    tb.popMatrix();
    // Optical SAS cameras tucked inside the sharp recessed horizontal visor slot
    addSasCameraPod(tb, pal.carbon, pal.optic, s * 1.38, 0.36, 0.66, [0, s * 1.12, 0]);
    addSasCameraPod(tb, pal.carbon, pal.optic, s * 1.42, 0.36, -0.48, [0, s * 1.98, 0]);
    addAesaPanel(tb, pal.carbon, s * 1.06, 0.38, 1.04, 0.44, 0.24, 0.07, [0, s * 0.68, 0]);
  }
  // Cantilevered rear autoloader bustle + Image-9 open-bar stowage basket + angled 3-cell loitering-munition bay!
  addBeveledBox(tb, pal.base, 1.72, 0.52, 1.38, 0, 0.38, -1.48, 0.065, pal.dark);
  addBeveledBox(tb, pal.dark, 1.44, 0.05, 1.10, 0, 0.66, -1.50, 0.015);
  addBustleStowageBasket(tb, pal.carbon, 0, 0.22, 0.60, -2.16, -2.62, 0.78, 0.64);
  tb.pushTransform([0.0, 0.74, -1.26], [-0.36, 0, 0]);
  addBeveledBox(tb, pal.base, 0.88, 0.26, 0.98, 0, 0.08, 0, 0.04, pal.dark);
  for (const dx of [-0.26, 0.0, 0.26]) {
    tb.addBox(pal.carbon, 0.20, 0.16, 0.06, dx, 0.08, 0.48);
  }
  tb.popMatrix();
  // Recessed dark front armored mantlet collar
  addBeveledBox(tb, pal.carbon, 0.92, 0.52, 0.66, 0, 0.38, 1.16, 0.06);
  // Dual flat-top circular armored hatch drums
  addCircularHatchDrum(tb, pal.base, pal.dark, -0.54, 0.68, -0.14, 0.27, 0.075, 0, pal.optic);
  addCircularHatchDrum(tb, pal.base, pal.dark, 0.54, 0.68, -0.14, 0.27, 0.075, 0, pal.optic);
  // ARX30 cylindrical-turret 30 mm RWS + dual circular-cylindrical SEOSS sights + EOSS gunner sight + 4-arm acoustic mast!
  addStealthRWS(tb, 'arx30-cyl', pal, 0.0, 0.68, -0.32, 0);
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, 0.66, 0.68, 0.52, 1.06, 0);
  addEossCameraPod(tb, pal.base, pal.dark, pal.optic, -0.66, 0.62, 0.96, 0.98, 0.18, 0, true);
  addAcousticCrossMast(tb, pal.base, pal.dark, 0.68, 0.64, -1.68, 0.78); // exact Leclerc Evolution silhouette!
  for (const [lx, lz] of [[0.78, 0.38], [-0.78, 0.38], [0.72, -0.78], [-0.72, -0.78]]) {
    addLwrDrum(tb, pal.dark, lx, 0.68, lz, 0.95);
  }
  addWhipAntenna(tb, -0.74, 0.64, -2.08, 1.72);
  addWhipAntenna(tb, 0.74, 0.64, -2.08, 1.72);
  turretPivot.add(tb.build('Paladin_TurretHull', mats));

  // --- Main Gun: 120 mm ASCALON smoothbore w/ tapered cylindrical thermal sleeve ---
  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'Paladin_GunPitch';
  gunPitchPivot.position.set(0, 0.38, 1.32);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'Paladin_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  gb.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder(pal.dark, 0.22, 0.27, 0.58, 18, 0, 0.20, 0);
  gb.addCylinder(pal.base, 0.128, 0.162, 2.25, 18, 0, 1.56, 0);
  gb.addCylinder(pal.carbon, 0.136, 0.136, 0.10, 16, 0, 2.68, 0);
  gb.addCylinder(pal.base, 0.092, 0.118, 2.48, 18, 0, 3.92, 0);
  gb.addCylinder('tank_gun_steel', 0.118, 0.102, 0.38, 14, 0, 5.28, 0);
  gb.addCylinder('tank_gun_bore', 0.066, 0.066, 0.06, 12, 0, 5.48, 0);
  gb.popMatrix();
  gb.addBox(pal.carbon, 0.048, 0.11, 0.10, 0, 0.145, 5.24);
  barrelRecoil.add(gb.build('Paladin_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 5.66, 1.18);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    'l120-paladin',
    'Paladin',
    spec,
    hb.build('Paladin_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 10.24, widthM: 3.68, recoilDist: 0.44, baseGunPitch: -0.035 },
    mode,
    skirtsOn,
    sweep
  );
}

// ===========================================================================
// MEDIUM 2. M1X VANGUARD — Upgraded AbramsX-Inspired Next-Gen Concept MBT
// ===========================================================================
function buildM1XVanguard(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const spec: TrackSpec = {
    trackCenterX: 1.44,
    trackWidth: 0.635,
    linkPitch: 0.193,
    padThick: 0.068,
    linkStyle: 'modern-dual',
    hullSideX: 1.04,
    sprocket: { z: -2.96, y: 0.72, r: 0.34, teeth: 11, isRear: true },
    idler: { z: 2.98, y: 0.76, r: 0.30 },
    roadWheels: [2.26, 1.50, 0.74, -0.02, -0.78, -1.54, -2.30].map((z) => ({
      z,
      y: 0.386,
      r: 0.318,
      style: 'dish',
    })),
    returnRollers: [
      { z: 1.25, y: 0.96, r: 0.095 },
      { z: -0.95, y: 0.95, r: 0.095 },
    ],
    suspensionType: 'torsion-bar',
    armDir: 1,
    armLen: 0.34,
    maxSag: 0.026,
    maxDeflectUp: 0.23,
    maxDeflectDown: 0.09,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-3.52, 0.54], [-3.74, 1.06], [-3.64, 1.38],
      [1.82, 1.36], [3.58, 1.02], [3.42, 0.72],
      [2.68, 0.48], [-2.82, 0.48],
    ],
    -1.06,
    1.06
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 1.04, s * 1.82);
    const x1 = Math.max(s * 1.04, s * 1.82);
    addSideProfile(
      hb,
      pal.base,
      [
        [-3.70, 1.18], [-3.62, 1.38], [1.80, 1.36],
        [3.38, 1.22], [3.52, 1.08], [3.26, 1.04],
        [2.98, 1.16], [1.74, 1.17],
      ],
      x0,
      x1
    );
    hb.addBox(pal.carbon, 0.74, 0.08, 0.34, s * 1.44, 1.06, 3.38);
    addTowShackle(hb, s * 0.74, 0.80, 3.48, 1.05);
    hb.addBox('tank_taillight_red', 0.18, 0.09, 0.05, s * 1.52, 1.20, -3.72);
    hb.addBox(pal.dark, 0.56, 0.42, 0.16, s * 0.62, 1.04, -3.76);
    for (let i = 0; i < 6; i++) {
      hb.addBox(pal.base, 0.50, 0.032, 0.18, s * 0.62, 0.88 + i * 0.062, -3.78);
    }
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.83, 1.28, 2.86, [0, s * 0.62, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.83, 1.28, -3.12, [0, s * 2.52, 0]);
  }
  addCrewCapsuleHatches(hb, pal, 1.36, 1.84);
  addStealthHeadlights(hb, 1.42, 1.16, 3.44, 0.42, 0.11, 0.08, 0.12, 'drl-strip');
  addEngineGrille(hb, pal.dark, -0.82, 1.36, -2.56, 1.04, 1.48, 9);
  addEngineGrille(hb, pal.dark, 0.82, 1.36, -2.56, 1.04, 1.48, 9);
  addTurretRing(hb, 0, 1.36, 0.16, 1.26, 24);

  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 1.82;
    const panels: Array<[number, number, number, number]> = [
      [2.68, 0.96, 0.48, 0.22],
      [1.70, 0.92, 0.42, 0.28],
      [0.74, 0.92, 0.46, 0.20],
      [-0.22, 0.92, 0.40, 0.26],
      [-1.18, 0.92, 0.44, 0.22],
      [-2.14, 0.92, 0.34, 0.18],
    ];
    for (const [pz, len, hTop, hBot] of panels) {
      addBeveledBox(sb, pal.base, 0.14, hTop, len, sx, 1.00 - hTop * 0.24, pz, 0.025, pal.base, pal.dark);
      sb.addBox(pal.carbon, 0.11, hBot, len - 0.02, sx + s * 0.01, 1.00 - hTop * 0.72 - hBot * 0.42, pz);
    }
    sb.pushTransform([sx, 0.96, 3.30], [0.46, 0, 0]);
    sb.addBox(pal.carbon, 0.12, 0.44, 0.28, 0, 0, 0);
    sb.popMatrix();
    sb.addBox(pal.dark, 0.11, 0.22, 0.68, sx, 1.12, -2.98);
  }
  const skirtsGroup = sb.build('M1X_SideSkirts', mats);

  // --- Turret: Upgraded AbramsX w/ bolted circular-cylindrical base ring, circular hatch drums & SEOSS optics! ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'M1X_TurretPivot';
  turretPivot.position.set(0, 1.44, 0.16);
  const tb = new MeshBatcher();

  const chineRing: Array<[number, number]> = [
    [-0.56, 2.28], [0.56, 2.28],
    [1.68, 0.96], [1.74, -0.48], [1.62, -1.94],
    [1.08, -2.66], [-1.08, -2.66],
    [-1.62, -1.94], [-1.74, -0.48], [-1.68, 0.96],
  ];
  addChinedShell(
    tb,
    pal.base,
    [
      { y: 0.00, xz: scaleXZ(chineRing, 0.86, 0.92, -0.04), mat: pal.dark },
      { y: 0.22, xz: chineRing, mat: pal.base },
      { y: 0.54, xz: scaleXZ(chineRing, 0.82, 0.88, -0.08), mat: pal.base },
      { y: 0.66, xz: scaleXZ(chineRing, 0.72, 0.82, -0.10), mat: pal.dark },
    ],
    pal.base,
    pal.carbon
  );
  addBoltedFlangeRing(tb, pal.dark, 'tank_steel_worn', 0, 0, 0, 1.18, 1.32, 0.05, 24, 32);
  addCircularHatchDrum(tb, pal.base, pal.dark, -0.62, 0.66, -0.24, 0.25, 0.065, 0, pal.optic);
  addCircularHatchDrum(tb, pal.base, pal.dark, 0.62, 0.66, -0.24, 0.25, 0.065, 0, pal.optic);

  addBeveledBox(tb, pal.base, 1.66, 0.26, 1.68, 0, 0.74, -1.32, 0.06, pal.dark, pal.base);
  addBeveledBox(tb, pal.dark, 1.48, 0.05, 1.38, 0, 0.88, -1.34, 0.015);
  for (const s of [-1, 1] as const) {
    addSideProfile(
      tb,
      pal.base,
      [[-2.58, 0.60], [-2.52, 0.78], [-2.06, 0.86], [-2.06, 0.60]],
      s === 1 ? 0.88 : -1.04,
      s === 1 ? 1.04 : -0.88
    );
    addBeveledBox(tb, pal.base, 0.34, 0.42, 1.18, s * 1.56, 0.46, -0.46, 0.07, pal.dark);
    tb.addBox(pal.carbon, 0.26, 0.24, 0.32, s * 1.58, 0.46, -1.26);
    addAesaPanel(tb, pal.carbon, s * 1.18, 0.39, 1.32, 0.56, 0.32, 0.075, [-0.54, s * 0.72, 0]);
    addAesaPanel(tb, pal.carbon, s * 1.18, 0.38, -2.14, 0.46, 0.28, 0.065, [-0.50, s * 2.50, 0]);
    tb.pushTransform([s * 1.24, 0.14, 1.62], [0.44, s * 0.72, 0]);
    tb.addBox(pal.carbon, 0.34, 0.12, 0.08, 0, 0, 0);
    tb.addBox('tank_lens_backing', 0.24, 0.068, 0.024, 0, 0, 0.028);
    tb.addBox(pal.optic, 0.22, 0.055, 0.012, 0, 0, 0.042);
    tb.popMatrix();
    tb.addBox(pal.carbon, 0.04, 0.14, 0.96, s * 1.72, 0.26, -0.44);
    addGrabRail(tb, s * 0.92, 0.66, -1.32, 1.20, 0);
  }
  // Dual full-detail sharp-hexagonal SEOSS panoramic sights + 30 mm XM914 RWS + 4 LWR pods + acoustic mast!
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, -0.74, 0.66, 0.56, 1.02, 0);
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, 0.74, 0.66, 0.56, 1.02, 0);
  addStealthRWS(tb, 'xm914-30mm', pal, 0.0, 0.66, -0.18, 0);
  addAcousticCrossMast(tb, pal.base, pal.dark, 0.74, 0.88, -1.86, 0.62);
  for (const [lx, lz] of [[0.88, 0.18], [-0.88, 0.18], [0.84, -1.02], [-0.84, -1.02]]) {
    addLwrDrum(tb, pal.dark, lx, 0.66, lz, 0.92);
  }
  addBeveledBox(tb, pal.carbon, 0.92, 0.48, 0.68, 0, 0.34, 1.88, 0.06);
  addWhipAntenna(tb, -1.02, 0.76, -2.18, 1.65);
  addWhipAntenna(tb, 1.02, 0.76, -2.18, 1.45);
  turretPivot.add(tb.build('M1X_TurretHull', mats));

  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'M1X_GunPitch';
  gunPitchPivot.position.set(0, 0.34, 1.98);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'M1X_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  addLoftedShroudZ(gb, pal.base, [
    { z: -0.18, xy: stealthHexXY(0.38, 0.24, 0.28, 0.22, 0.0, -0.20), mat: pal.dark },
    { z: 0.48, xy: stealthHexXY(0.24, 0.14, 0.17, 0.17, 0.0, -0.15), mat: pal.base },
    { z: 2.35, xy: stealthHexXY(0.155, 0.095, 0.11, 0.125, 0.0, -0.11), mat: pal.carbon },
    { z: 2.52, xy: stealthHexXY(0.135, 0.085, 0.095, 0.11, 0.0, -0.10), mat: pal.base },
    { z: 4.88, xy: stealthHexXY(0.105, 0.068, 0.075, 0.09, 0.0, -0.085) },
  ], true, true, pal.carbon);
  gb.pushTransform([0, 0, 4.88], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder('tank_gun_steel', 0.105, 0.095, 0.48, 12, 0, 0.24, 0);
  gb.addCylinder('tank_gun_bore', 0.064, 0.064, 0.06, 12, 0, 0.49, 0);
  gb.popMatrix();
  for (const bz of [5.02, 5.18]) {
    gb.addBox('tank_gun_bore', 0.23, 0.075, 0.07, 0, 0, bz);
  }
  gb.addBox(pal.carbon, 0.045, 0.11, 0.09, 0, 0.13, 4.98);
  barrelRecoil.add(gb.build('M1X_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 5.52, 1.15);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    'm1x-vanguard',
    'M1X',
    spec,
    hb.build('M1X_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 9.82, widthM: 3.74, recoilDist: 0.44, baseGunPitch: -0.035 },
    mode,
    skirtsOn,
    sweep
  );
}

// ===========================================================================
// MEDIUM 3. T-94 VOLKOV — Upgraded T-14 Armata w/ Stepped Cylindrical Drum Core
// ===========================================================================
function buildT94Volkov(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const spec: TrackSpec = {
    trackCenterX: 1.40,
    trackWidth: 0.58,
    linkPitch: 0.175,
    padThick: 0.066,
    linkStyle: 'modern-dual',
    hullSideX: 1.02,
    sprocket: { z: -2.68, y: 0.72, r: 0.34, teeth: 12, isRear: true },
    idler: { z: 2.72, y: 0.74, r: 0.29 },
    roadWheels: [2.02, 1.22, 0.42, -0.38, -1.18, -1.98].map((z) => ({
      z,
      y: 0.401,
      r: 0.335,
      style: 'spoke6',
    })),
    returnRollers: [
      { z: 1.50, y: 0.94, r: 0.085 },
      { z: 0.02, y: 0.94, r: 0.085 },
      { z: -1.44, y: 0.94, r: 0.085 },
    ],
    suspensionType: 'torsion-bar',
    armDir: -1,
    armLen: 0.32,
    maxSag: 0.030,
    maxDeflectUp: 0.23,
    maxDeflectDown: 0.09,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-3.32, 0.56], [-3.52, 1.04], [-3.42, 1.36],
      [1.82, 1.34], [3.44, 0.94], [3.22, 0.66],
      [2.48, 0.46], [-2.56, 0.46],
    ],
    -1.04,
    1.04
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 1.02, s * 1.76);
    const x1 = Math.max(s * 1.02, s * 1.76);
    addSideProfile(
      hb,
      pal.base,
      [
        [-3.46, 1.15], [-3.38, 1.34], [1.80, 1.32],
        [3.16, 1.22], [3.28, 1.10], [2.98, 1.12], [1.74, 1.14],
      ],
      x0,
      x1
    );
    hb.pushTransform([s * 1.40, 1.06, 3.24], [0.46, 0, 0]);
    hb.addBox(pal.carbon, 0.66, 0.06, 0.32, 0, 0, 0);
    hb.popMatrix();
    addTowShackle(hb, s * 0.72, 0.78, 3.36, 1.05);
    hb.addBox('tank_taillight_red', 0.14, 0.07, 0.04, s * 1.44, 1.22, -3.48);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.77, 1.24, 2.58, [0, s * 0.62, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.77, 1.24, -2.86, [0, s * 2.52, 0]);
  }
  hb.pushTransform([0, 1.16, 2.62], [0.24, 0, 0]);
  for (let row = 0; row < 2; row++) {
    for (let col = -3; col <= 3; col++) {
      addBeveledBox(hb, pal.accent, 0.25, 0.095, 0.44, col * 0.28, 0.04, (row - 0.5) * 0.50, 0.018);
    }
  }
  hb.popMatrix();
  addBeveledBox(hb, pal.carbon, 2.08, 0.22, 0.12, 0, 0.68, 3.34, 0.03);
  addCrewCapsuleHatches(hb, pal, 1.34, 1.84);
  addStealthHeadlights(hb, 1.38, 1.18, 3.20, 0.38, 0.10, 0.06, 0.10, 'dual-proj');
  addEngineGrille(hb, pal.dark, 0, 1.34, -2.38, 1.92, 1.42, 10);
  addExternalDrum(hb, pal.dark, -0.58, 1.08, -3.76, 0.24, 0.88);
  addExternalDrum(hb, pal.dark, 0.58, 1.08, -3.76, 0.24, 0.88);
  addExternalDrum(hb, 'tank_wood_log', 0, 0.72, -3.70, 0.14, 2.26);
  addBeveledBox(hb, pal.carbon, 0.12, 0.18, 0.72, 1.76, 1.22, -1.86, 0.02);
  for (let i = 0; i < 4; i++) {
    hb.addBox('tank_steel_track', 0.135, 0.022, 0.64, 1.76, 1.16 + i * 0.038, -1.86);
  }
  addTurretRing(hb, 0, 1.34, 0.12, 1.22, 24);

  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 1.78;
    for (let i = 0; i < 4; i++) {
      const z = 2.38 - i * 0.88;
      addBeveledBox(sb, pal.base, 0.18, 0.44, 0.80, sx, 0.94, z, 0.025, pal.base, pal.dark);
      sb.addBox(pal.carbon, 0.19, 0.09, 0.76, sx, 0.74, z);
    }
    sb.addBox(pal.stripe, 0.20, 0.045, 0.72, sx, 0.96, 2.38);
    for (let r = 0; r < 5; r++) {
      sb.addBox('tank_steel_track', 0.06, 0.028, 2.02, sx, 0.72 + r * 0.11, -2.04);
    }
    for (let c = 0; c < 4; c++) {
      sb.addBox('tank_steel_track', 0.06, 0.48, 0.035, sx, 0.94, -1.24 - c * 0.56);
    }
  }
  const skirtsGroup = sb.build('T94_SideSkirts', mats);

  // --- Turret: Sharp-Edged Wide-Hex Faceted T-94 Volkov Turret hovering over 10 Afganit APS tubes (v15)! ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'T94_TurretPivot';
  turretPivot.position.set(0, 1.42, 0.12);
  const tb = new MeshBatcher();

  addHexagonalTurretShell(tb, {
    yBase: 0.06,
    radius: 1.24,
    height: 0.68,
    profile: 'wide-hex',
    widthScale: 1.05,
    frontScale: 1.06,
    chineBulge: 1.07,
    topRatio: 0.89,
    chamferH: 0.08,
    chamferRatio: 0.76,
    baseMat: pal.base,
    darkMat: pal.dark,
    beltYRatio: 0.34,
    eraRing: {
      count: 9,
      thick: 0.14,
      y0: 0.22,
      y1: 0.54,
      mat: pal.base,
      topMat: pal.dark,
    },
  });
  addSideProfile(
    tb,
    pal.base,
    [
      [-3.06, 0.42], [-3.18, 0.60], [-3.12, 0.78],
      [-1.12, 0.78], [-1.12, 0.36],
    ],
    -0.88,
    0.88
  );
  addBeveledBox(tb, pal.dark, 1.84, 0.06, 1.62, 0, 0.80, -2.14, 0.02);

  for (const s of [-1, 1] as const) {
    // 5 staggered heavy horizontal Afganit APS hard-kill mortar tubes tucked under overhanging drum flange!
    for (let k = 0; k < 5; k++) {
      const f = k / 4;
      const a = s * (0.58 + f * 1.42);
      tb.pushTransform([Math.sin(a) * 1.18, 0.17, Math.cos(a) * 1.18], [Math.PI * 0.5, a, 0]);
      tb.addCylinder(pal.dark, 0.072, 0.076, 0.56, 10, 0, 0.12, 0);
      tb.addCylinder('tank_steel_worn', 0.066, 0.066, 0.028, 10, 0, 0.405, 0);
      tb.popMatrix();
    }
    // Upward-forward angled 4×3 smoke/countermeasure grenade cassette launcher
    addSmokeBank(tb, pal.carbon, s * 1.32, 0.54, 0.42, 3, 4, s * 1.05, -0.40, 0.92);
    // Flush AESA radar panel on front cheek
    addAesaPanel(tb, pal.carbon, s * 0.86, 0.46, 1.06, 0.46, 0.28, 0.07, [0, s * 0.66, 0]);
  }
  // Cylindrical-drum Armata RWS + full-detail circular-cylindrical SEOSS sight + front EOSS pod + rear LiDAR mast!
  addStealthRWS(tb, 'armata-drum', pal, 0.0, 0.74, -0.78, 0);
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, -0.52, 0.74, 0.48, 1.04, 0);
  addEossCameraPod(tb, pal.base, pal.dark, pal.optic, 0.64, 0.48, 1.12, 0.88, -0.32, 0, true);
  addLidarRadarDrum(tb, pal.base, pal.dark, 'tank_led_amber', 0.56, 0.78, -1.62, 0.16, 0.18, true);
  addAcousticCrossMast(tb, pal.base, pal.dark, -0.56, 0.80, -1.68, 0.64);
  for (const [lx, lz] of [[0.78, 0.36], [-0.78, 0.36], [0.72, -0.76], [-0.72, -0.76]]) {
    addLwrDrum(tb, pal.dark, lx, 0.74, lz, 0.95, 'tank_lens_ruby');
  }
  addWhipAntenna(tb, -0.62, 0.80, -2.76, 1.75);
  addWhipAntenna(tb, 0.62, 0.80, -2.76, 1.50);
  addBeveledBox(tb, pal.carbon, 0.86, 0.50, 0.64, 0, 0.44, 1.16, 0.055);
  turretPivot.add(tb.build('T94_TurretHull', mats));

  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'T94_GunPitch';
  gunPitchPivot.position.set(0, 0.44, 1.32);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'T94_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  gb.pushTransform([0, 0, 0], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder(pal.dark, 0.22, 0.26, 0.58, 18, 0, 0.20, 0);
  gb.addCylinder(pal.base, 0.088, 0.118, 4.95, 18, 0, 2.86, 0);
  for (const [bz, br] of [[1.45, 0.124], [2.38, 0.118], [3.32, 0.112], [4.26, 0.106]]) {
    gb.addCylinder(pal.carbon, br, br, 0.075, 16, 0, bz, 0);
  }
  gb.addCylinder('tank_gun_steel', 0.116, 0.098, 0.30, 12, 0, 5.46, 0);
  gb.addCylinder('tank_gun_bore', 0.066, 0.066, 0.06, 12, 0, 5.62, 0);
  gb.popMatrix();
  barrelRecoil.add(gb.build('T94_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 5.82, 1.15);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    't94-volkov',
    'T94',
    spec,
    hb.build('T94_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 10.12, widthM: 3.74, recoilDist: 0.42, baseGunPitch: -0.03 },
    mode,
    skirtsOn,
    sweep
  );
}

// ===========================================================================
// MEDIUM 4. ARC-3 VALKYRIE — Upgraded KNDS Leopard 2 A-RC 3.0 / EMBT-ADT 140
// ===========================================================================
function buildArcValkyrie(
  pal: TankPalette,
  mats: MaterialLibrary,
  mode: TankDriveMode,
  skirtsOn: boolean,
  sweep: boolean
): BuiltTank {
  const spec: TrackSpec = {
    trackCenterX: 1.44,
    trackWidth: 0.62,
    linkPitch: 0.192,
    padThick: 0.066,
    linkStyle: 'modern-dual',
    hullSideX: 1.04,
    sprocket: { z: -2.96, y: 0.73, r: 0.34, teeth: 11, isRear: true },
    idler: { z: 2.98, y: 0.76, r: 0.30 },
    roadWheels: [2.26, 1.50, 0.74, -0.02, -0.78, -1.54, -2.30].map((z) => ({
      z,
      y: 0.396,
      r: 0.330,
      style: 'dish',
    })),
    returnRollers: [
      { z: 1.48, y: 0.96, r: 0.09 },
      { z: 0.00, y: 0.96, r: 0.09 },
      { z: -1.48, y: 0.96, r: 0.09 },
    ],
    suspensionType: 'torsion-bar',
    armDir: 1,
    armLen: 0.34,
    maxSag: 0.026,
    maxDeflectUp: 0.23,
    maxDeflectDown: 0.09,
    paintMat: pal.base,
    darkPaintMat: pal.dark,
  };

  const hb = new MeshBatcher();
  addSideProfile(
    hb,
    pal.base,
    [
      [-3.54, 0.56], [-3.74, 1.08], [-3.64, 1.40],
      [1.82, 1.38], [3.58, 1.18], [3.68, 1.04],
      [3.38, 0.76], [2.66, 0.48], [-2.82, 0.48],
    ],
    -1.06,
    1.06
  );
  for (const s of [-1, 1] as const) {
    const x0 = Math.min(s * 1.04, s * 1.82);
    const x1 = Math.max(s * 1.04, s * 1.82);
    addSideProfile(
      hb,
      pal.base,
      [
        [-3.70, 1.18], [-3.62, 1.40], [1.80, 1.38],
        [3.42, 1.24], [3.58, 1.12], [3.34, 1.08], [3.00, 1.17],
      ],
      x0,
      x1
    );
    hb.addBox(pal.carbon, 0.74, 0.08, 0.34, s * 1.44, 1.10, 3.42);
    addTowShackle(hb, s * 0.68, 0.80, 3.52, 1.05);
    hb.addBox('tank_taillight_red', 0.18, 0.07, 0.04, s * 1.48, 1.26, -3.72);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.83, 1.28, 2.86, [0, s * 0.62, 0]);
    addSasCameraPod(hb, pal.carbon, pal.optic, s * 1.83, 1.28, -3.12, [0, s * 2.52, 0]);
  }
  addStealthHeadlights(hb, 1.28, 1.12, 3.60, 0.68, 0.16, 0.14, 0.08, 'dual-proj');
  hb.addBox(pal.carbon, 1.08, 0.06, 0.04, 0, 1.12, 3.66);
  addCrewCapsuleHatches(hb, pal, 1.38, 1.88);
  addEngineGrille(hb, pal.dark, -0.82, 1.38, -2.56, 1.04, 1.48, 9);
  addEngineGrille(hb, pal.dark, 0.82, 1.38, -2.56, 1.04, 1.48, 9);
  addTurretRing(hb, 0, 1.38, 0.10, 1.18, 24);

  const sb = new MeshBatcher();
  for (const s of [-1, 1] as const) {
    const sx = s * 1.82;
    addSideProfile(
      sb,
      pal.base,
      [
        [3.38, 1.14], [3.16, 0.80], [1.96, 0.80], [1.96, 1.18],
      ],
      s === 1 ? 1.72 : -1.90,
      s === 1 ? 1.90 : -1.72
    );
    for (let i = 0; i < 4; i++) {
      const z = 1.34 - i * 1.08;
      addBeveledBox(sb, i === 0 ? pal.base : pal.dark, 0.14, 0.42, 1.00, sx, 0.99, z, 0.025, pal.base);
    }
    sb.addBox(pal.dark, 0.10, 0.24, 0.88, sx, 1.08, -2.96);
  }
  const skirtsGroup = sb.build('ARC_SideSkirts', mats);

  // --- Turret: Upgraded ARC-3 w/ bolted circular-cylindrical base ring + SEOSS sight + 4-arm acoustic mast! ---
  const turretPivot = new THREE.Group();
  turretPivot.name = 'ARC_TurretPivot';
  turretPivot.position.set(0, 1.46, 0.10);
  const tb = new MeshBatcher();

  const arcChine: Array<[number, number]> = [
    [-0.58, 1.48], [0.58, 1.48],
    [1.46, 0.62], [1.56, -0.34], [1.34, -1.68],
    [0.86, -2.28], [-0.86, -2.28],
    [-1.34, -1.68], [-1.56, -0.34], [-1.46, 0.62],
  ];
  addChinedShell(
    tb,
    pal.base,
    [
      { y: 0.00, xz: scaleXZ(arcChine, 0.82, 0.90, -0.04), mat: pal.carbon },
      { y: 0.20, xz: arcChine, mat: pal.dark },
      { y: 0.48, xz: scaleXZ(arcChine, 0.78, 0.86, -0.06), mat: pal.base },
      { y: 0.58, xz: scaleXZ(arcChine, 0.66, 0.78, -0.08), mat: pal.dark },
    ],
    pal.base,
    pal.carbon
  );
  addBoltedFlangeRing(tb, pal.dark, 'tank_steel_worn', 0, 0, 0, 1.12, 1.26, 0.05, 22, 30);
  addCircularHatchDrum(tb, pal.base, pal.dark, 0.62, 0.58, 0.02, 0.24, 0.06, 0, pal.optic);
  addBeveledBox(tb, pal.carbon, 1.06, 0.34, 0.56, 0, 0.28, 1.38, 0.04);

  for (const s of [-1, 1] as const) {
    addAesaPanel(tb, pal.dark, s * 1.06, 0.35, 0.86, 0.52, 0.28, 0.075, [-0.58, s * 0.78, 0]);
    tb.pushTransform([s * 1.30, 0.34, -0.06], [-0.34, s * 1.42, 0]);
    addBeveledBox(tb, pal.carbon, 0.52, 0.16, 0.14, 0, 0, 0, 0.02);
    for (let k = -1; k <= 1; k++) {
      tb.pushTransform([k * 0.14, 0, 0.065], [Math.PI * 0.5, 0, 0]);
      tb.addCylinder('tank_steel_worn', 0.034, 0.036, 0.07, 8, 0, 0, 0);
      tb.popMatrix();
    }
    tb.popMatrix();
    addAesaPanel(tb, pal.dark, s * 0.98, 0.34, -1.78, 0.42, 0.24, 0.06, [-0.54, s * 2.46, 0]);
  }
  tb.pushTransform([0.64, 0.64, -1.28], [-0.32, 0, 0]);
  addBeveledBox(tb, pal.dark, 0.46, 0.22, 0.96, 0, 0.06, 0, 0.035, pal.carbon);
  for (const dx of [-0.11, 0.11]) {
    tb.addBox(pal.stripe, 0.08, 0.08, 0.03, dx, 0.06, 0.48);
  }
  tb.popMatrix();
  addDetailedSeossSight(tb, pal.base, pal.dark, pal.optic, -0.62, 0.58, -0.96, 1.06, 0);
  addStealthRWS(tb, 'arc-30mm', pal, 0.06, 0.58, -0.68, 0);
  addEossCameraPod(tb, pal.base, pal.dark, pal.optic, -0.62, 0.69, 0.48, 0.78, 0.12, 0, true);
  addAcousticCrossMast(tb, pal.base, pal.dark, -0.52, 0.58, -1.62, 0.64);
  for (const [lx, lz] of [[0.76, 0.44], [-0.78, 0.16], [0.74, -0.92], [-0.82, -1.36]]) {
    addLwrDrum(tb, pal.dark, lx, 0.58, lz, 0.92);
  }
  addWhipAntenna(tb, -0.78, 0.58, -1.86, 1.65);
  addWhipAntenna(tb, 0.78, 0.58, -1.86, 1.65);
  turretPivot.add(tb.build('ARC_TurretHull', mats));

  const gunPitchPivot = new THREE.Group();
  gunPitchPivot.name = 'ARC_GunPitch';
  gunPitchPivot.position.set(0, 0.58, 0.92);
  turretPivot.add(gunPitchPivot);

  const barrelRecoil = new THREE.Group();
  barrelRecoil.name = 'ARC_BarrelRecoil';
  gunPitchPivot.add(barrelRecoil);

  const gb = new MeshBatcher();
  addLoftedShroudZ(gb, pal.base, [
    { z: -0.92, xy: stealthHexXY(0.54, 0.34, 0.42, 0.24, 0.0, -0.22), mat: pal.dark },
    { z: -0.18, xy: stealthHexXY(0.58, 0.36, 0.46, 0.28, 0.0, -0.24), mat: pal.base },
    { z: 0.56, xy: stealthHexXY(0.42, 0.24, 0.32, 0.22, 0.0, -0.18), mat: pal.dark },
    { z: 0.86, xy: stealthHexXY(0.36, 0.21, 0.27, 0.20, 0.0, -0.17), mat: pal.stripe },
    { z: 0.96, xy: stealthHexXY(0.34, 0.20, 0.25, 0.19, 0.0, -0.16), mat: pal.dark },
    { z: 1.08, xy: stealthHexXY(0.32, 0.185, 0.23, 0.18, 0.0, -0.155), mat: pal.stripe },
    { z: 1.18, xy: stealthHexXY(0.30, 0.17, 0.21, 0.17, 0.0, -0.15), mat: pal.dark },
    { z: 1.48, xy: stealthHexXY(0.24, 0.14, 0.16, 0.15, 0.0, -0.14) },
  ], true, true, pal.carbon);
  gb.pushTransform([0, 0, 1.42], [Math.PI * 0.5, 0, 0]);
  gb.addCylinder(pal.base, 0.118, 0.142, 2.35, 16, 0, 1.18, 0);
  gb.addCylinder(pal.dark, 0.162, 0.162, 0.62, 16, 0, 2.55, 0);
  gb.addCylinder(pal.base, 0.098, 0.118, 1.65, 16, 0, 3.65, 0);
  gb.addCylinder('tank_gun_steel', 0.132, 0.122, 0.72, 14, 0, 4.78, 0);
  gb.addCylinder('tank_gun_bore', 0.076, 0.076, 0.06, 12, 0, 5.15, 0);
  gb.popMatrix();
  for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + row * 0.28;
      gb.addBox('tank_gun_bore', 0.032, 0.032, 0.032, Math.cos(a) * 0.126, Math.sin(a) * 0.126, 5.92 + row * 0.13);
    }
  }
  barrelRecoil.add(gb.build('ARC_GunBarrel', mats));

  const muzzleFlash = buildMuzzleFlash(mats, 6.72, 1.32);
  barrelRecoil.add(muzzleFlash);

  return finalizeTank(
    'arc-valkyrie',
    'ARC3',
    spec,
    hb.build('ARC_Hull', mats),
    skirtsGroup,
    turretPivot,
    gunPitchPivot,
    barrelRecoil,
    muzzleFlash,
    mats,
    { lengthM: 10.65, widthM: 3.76, recoilDist: 0.48, baseGunPitch: -0.045 },
    mode,
    skirtsOn,
    sweep
  );
}

/** Public factory returning a fully rigged, articulated, glTF-exportable next-gen concept tank. */
export function buildTank(
  cls: TankClass,
  variant: TankVariant,
  mats: MaterialLibrary,
  opts?: { driveMode?: TankDriveMode; skirtsVisible?: boolean; turretSweep?: boolean }
): BuiltTank {
  const pal = getTankPalette(cls, variant);
  const mode = opts?.driveMode ?? 'bumps';
  const skirtsOn = opts?.skirtsVisible ?? true;
  const sweep = opts?.turretSweep ?? true;
  switch (cls) {
    case 'r50-viper':
      return buildR50Viper(pal, mats, mode, skirtsOn, sweep);
    case 'c105-strider':
      return buildC105Strider(pal, mats, mode, skirtsOn, sweep);
    case 'lx120-lynx':
      return buildLx120Lynx(pal, mats, mode, skirtsOn, sweep);
    case 'l120-paladin':
      return buildL120Paladin(pal, mats, mode, skirtsOn, sweep);
    case 'm1x-vanguard':
      return buildM1XVanguard(pal, mats, mode, skirtsOn, sweep);
    case 't94-volkov':
      return buildT94Volkov(pal, mats, mode, skirtsOn, sweep);
    case 'arc-valkyrie':
      return buildArcValkyrie(pal, mats, mode, skirtsOn, sweep);
    case 'tiger-ironclad':
      return buildTigerIronclad(pal, mats, mode, skirtsOn, sweep);
    case 'm140-kodiak':
      return buildM140Kodiak(pal, mats, mode, skirtsOn, sweep);
    case 'obj295-monolith':
      return buildObj295Monolith(pal, mats, mode, skirtsOn, sweep);
  }
}

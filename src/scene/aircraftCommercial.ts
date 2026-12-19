import * as THREE from 'three';
import {
  addCabinDoor,
  addCabinSeats,
  addDanglingCable,
  addLoftedFuselage,
  addWindowRow,
  getAircraftPalette,
  type FuselageStation,
} from './aircraftCommon';
import { createBreakableDeckGap, generateShipDamage } from './damage';
import { MeshBatcher, v3 } from './geom';
import type { MaterialLibrary } from './materials';
import { instantiateSolidArcGroup } from './solidArcLoader';
import { DEFAULT_DAMAGE, type AircraftVariant, type DamageConfig } from './types';

export interface BuiltAirliner {
  group: THREE.Group;
  foreGroup: THREE.Group;
  aftGroup: THREE.Group;
  detachedEngine?: THREE.Group;
  detachedWing?: THREE.Group;
  detachedGear?: THREE.Group;
}

/**
 * Commercial Narrowbody Twin-Jet Airliner (Boeing 737-800 — 36.4 m long, 35.8 m span).
 * Hybrid precision assembly:
 * - Hollow SDF-damaged double-bubble cabin fuselage (exact Hermite stations, C-channel ring-frames,
 *   Z-stringers, overhead bins, 3+3 seats, rounded boarding/overwing doors, squircle cabin windows,
 *   deeply-recessed 6-pane V-chevron windshield + eyebrow windows, exposed geodesic weather-radar
 *   cone, mid-cabin split & fracture crowns, drive-through tunnel portal, & breakable floor hatch).
 * - All exterior aerodynamic & mechanical assemblies authored parametrically in SolidArc CAD
 *   (`cad/planes/boeing_737.py` -> `public/cad/boeing_737.glb`): cleaved supercritical wings with
 *   recessed 5-panel spoiler bays & chrome actuators, segmented Fowler flaps, outboard ailerons,
 *   polished LE slats, blended winglet, hollow revolved CFM56-7B turbofans with 24 twisted blades,
 *   Karman belly fairing, beveled ribbed nose-gear doors, twin-wheel gear, SATCOM/avionics/APU,
 *   and cleaved empennage with deflected rudder & elevators (plus optional detached crash pieces).
 */
export function buildAirlinerJet(
  mats: MaterialLibrary,
  variant: AircraftVariant,
  damage: DamageConfig = DEFAULT_DAMAGE,
  opts: {
    split?: boolean;
    exposedRadome?: boolean;
    detachPortEngine?: boolean;
    detachStarboardWing?: boolean;
    detachGear?: boolean;
  } = {}
): BuiltAirliner {
  const {
    split = false,
    exposedRadome = true,
    detachPortEngine = false,
    detachStarboardWing = false,
    detachGear = false,
  } = opts;
  const pal = getAircraftPalette(variant, 'commercial');
  const group = new THREE.Group();
  group.name = `Aircraft_Airliner_Jet_${variant}`;
  const foreGroup = new THREE.Group();
  foreGroup.name = `${group.name}_Fore`;
  const aftGroup = new THREE.Group();
  aftGroup.name = `${group.name}_Aft`;
  group.add(foreGroup, aftGroup);

  const LEN = 36.4;
  const stations: FuselageStation[] = [
    { u: 0.00,  z: -18.2, cy: 3.10, rx: 0.20, ryTop: 0.24, ryBot: 0.20 },
    { u: 0.08,  z: -15.3, cy: 2.82, rx: 0.86, ryTop: 0.96, ryBot: 0.82 },
    { u: 0.16,  z: -12.4, cy: 2.48, rx: 1.48, ryTop: 1.62, ryBot: 1.42 },
    { u: 0.25,  z: -9.1,  cy: 2.16, rx: 1.88, ryTop: 2.02, ryBot: 1.88, shoulder: 0.06 },
    { u: 0.52,  z: 0.7,   cy: 2.16, rx: 1.92, ryTop: 2.06, ryBot: 1.92, shoulder: 0.06 },
    { u: 0.80,  z: 10.9,  cy: 2.16, rx: 1.92, ryTop: 2.06, ryBot: 1.92, shoulder: 0.06 },
    { u: 0.855, z: 12.9,  cy: 2.12, rx: 1.78, ryTop: 1.92, ryBot: 1.84 },
    { u: 0.892, z: 14.3,  cy: 2.02, rx: 1.54, ryTop: 1.52, ryBot: 1.70 },
    { u: 0.925, z: 15.5,  cy: 1.78, rx: 1.24, ryTop: 0.94, ryBot: 1.38 },
    { u: 0.958, z: 16.7,  cy: 1.62, rx: 0.92, ryTop: 0.78, ryBot: 1.00 },
    { u: 0.985, z: 17.65, cy: 1.54, rx: 0.48, ryTop: 0.44, ryBot: 0.50 },
    { u: 1.00,  z: 18.2,  cy: 1.52, rx: 0.04, ryTop: 0.04, ryBot: 0.04 },
  ];

  const zones = generateShipDamage(
    'airliner-jet',
    damage,
    { u: 0.65, v: 0.50, ru: 0.056, rv: 0.36, uJitter: 0.01 },
    2,
    [0.24, 0.56],
    [0.40, 0.80],
    0.72
  );
  // Signature narrow vertical ring-frame gash behind the cockpit door (kept cleanly aft of SolidArc Nose join u=0.808)
  zones.push({ u: 0.768, v: 0.62, ru: 0.024, rv: 0.26, side: 0, seed: 737, jag: 0.22, isTunnel: false });
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;
  const splitU = 0.54;
  const noseJoinU = 0.808;

  const fb = new MeshBatcher();
  const evFore = addLoftedFuselage(fb, stations, zones, pal, {
    nu: 96,
    nv: 46,
    uMin: split ? splitU : 0.0,
    uMax: noseJoinU,
    thickness: 0.105,
    stripeV: [0.46, 0.53],
    stripeU: [0.10, noseJoinU],
    bellyV: 0.34,
    cockpitHole: null,
    radomeSeamU: null,
    panelRingCount: 0,
    panelVariation: false,
    ringCount: 38,
    stringerCount: 12,
    stringerUMax: noseJoinU - 0.005,
    floorV: 0.30,
    floorHoleU: [0.71, 0.76],
    overheadBins: true,
    severity: damage.severity,
    capNose: false,
    fractureAtUMin: split,
  });

  for (const side of [-1, 1] as const) {
    if (!split) {
      addCabinDoor(fb, evFore, zones, 0.495, 0.59, side, 0.56, 1.08, pal, { doorStyle: 'overwing', cornerRatio: 0.46 });
      addCabinDoor(fb, evFore, zones, 0.468, 0.59, side, 0.56, 1.08, pal, { doorStyle: 'overwing', cornerRatio: 0.46 });
      addCabinDoor(fb, evFore, zones, 0.228, 0.55, side, 0.82, 1.72, pal, { doorStyle: 'plug', cornerRatio: 0.48 });
    }
  }
  addWindowRow(fb, evFore, zones, split ? splitU + 0.04 : 0.255, 0.79, 0.59, split ? 10 : 24, 0.30, 0.40, pal.glass, true, 73 + damage.seed, {
    shape: 'oval',
    excludeU: split ? undefined : [[0.450, 0.514]],
  });
  addCabinSeats(fb, evFore, zones, split ? splitU + 0.05 : 0.27, 0.78, 0.30, split ? 9 : 18, 'air_seat_blue', pal.dull, 3);

  const ab = new MeshBatcher();
  if (split) {
    const evAft = addLoftedFuselage(ab, stations, zones, pal, {
      nu: 108,
      nv: 42,
      uMin: 0.0,
      uMax: splitU - 0.02,
      thickness: 0.105,
      stripeV: [0.46, 0.53],
      stripeU: [0.10, 0.88],
      bellyV: 0.34,
      panelRingCount: 0,
      panelVariation: false,
      ringCount: 38,
      stringerCount: 12,
      floorV: 0.30,
      overheadBins: true,
      severity: damage.severity,
      fractureAtUMax: true,
    });
    for (const side of [-1, 1] as const) {
      addCabinDoor(ab, evAft, zones, 0.48, 0.59, side, 0.56, 1.08, pal);
      addCabinDoor(ab, evAft, zones, 0.228, 0.55, side, 0.82, 1.72, pal);
    }
    addWindowRow(ab, evAft, zones, 0.255, splitU - 0.06, 0.59, 12, 0.30, 0.40, pal.glass, true, 79 + damage.seed, {
      shape: 'oval',
      excludeU: [[0.460, 0.500]],
    });
    addCabinSeats(ab, evAft, zones, 0.27, splitU - 0.07, 0.30, 9, 'air_seat_blue', pal.dull, 3);
  }

  // Attach SolidArc CAD exterior & precision hollow nose/cockpit/radar sub-assemblies onto fore/aft groups
  const foreNodes: string[] = ['Nose', exposedRadome ? 'RadomeExposed' : 'RadomeIntact', 'ForeDetails'];
  const aftNodes: string[] = ['AftDetails', 'Karman', 'WingPort', 'Tail'];
  if (!detachStarboardWing) aftNodes.push('WingStbd', 'EngStbd');
  if (!detachPortEngine) aftNodes.push('EngPort');
  if (!detachGear) aftNodes.push('MainGear');

  if (split) {
    foreGroup.add(instantiateSolidArcGroup('boeing_737', foreNodes, mats, pal, `${group.name}_ForeCAD`));
    aftGroup.add(instantiateSolidArcGroup('boeing_737', aftNodes, mats, pal, `${group.name}_AftCAD`));
  } else {
    foreGroup.add(instantiateSolidArcGroup('boeing_737', [...foreNodes, ...aftNodes], mats, pal, `${group.name}_CAD`));
  }

  let detachedWing: THREE.Group | undefined;
  let detachedEngine: THREE.Group | undefined;
  let detachedGear: THREE.Group | undefined;
  if (detachStarboardWing) {
    detachedWing = instantiateSolidArcGroup('boeing_737', ['WingDetached'], mats, pal, `${group.name}_DetachedWing`);
    group.add(detachedWing);
  }
  if (detachPortEngine) {
    detachedEngine = instantiateSolidArcGroup('boeing_737', ['EngDetached'], mats, pal, `${group.name}_DetachedEngine`);
    detachedEngine.position.set(6.8, -0.35, 4.6);
    detachedEngine.rotation.set(0.14, 0.28, 0.26);
    group.add(detachedEngine);
  }
  if (detachGear) {
    detachedGear = instantiateSolidArcGroup('boeing_737', ['MainGearDetached'], mats, pal, `${group.name}_DetachedGear`);
    group.add(detachedGear);
  }

  // Flush tunnel floor slab & breakable cabin-floor hatch
  fb.addBox('air_alu_dark', 3.45, 0.14, tun.ru * LEN * 1.9, 0, 1.18, tunZ);
  foreGroup.add(fb.build(`${group.name}_ForeMesh`, mats));
  foreGroup.add(
    createBreakableDeckGap(
      mats,
      `airliner_floor_${damage.seed}`,
      group.name,
      new THREE.Vector3(0, 1.24, (0.735 - 0.5) * LEN),
      2.85,
      2.25,
      'steel-grate',
      variant === 'ocean' ? 'ocean' : 'desert',
      damage.seed + 71
    )
  );
  if (split) {
    aftGroup.add(ab.build(`${group.name}_AftMesh`, mats));
  }

  const portal = {
    id: `airliner_tunnel_${damage.seed}`,
    ship: group.name,
    kind: 'tunnel' as const,
    entry: [4.2, 1.24, tunZ] as [number, number, number],
    center: [0, 1.24, tunZ] as [number, number, number],
    exit: [-4.2, 1.24, tunZ] as [number, number, number],
    width: Math.max(4.4, tun.ru * LEN * 2.0),
    height: 3.15,
  };
  foreGroup.userData.tunnelPortal = portal;
  group.userData.tunnelPortal = portal;
  return { group, foreGroup, aftGroup, detachedEngine, detachedWing, detachedGear };
}

/**
 * Regional Twin-Turboprop Airliner (ATR 72-600 — 25.8 m long, 27.1 m span).
 * Hybrid precision assembly:
 * - Hollow SDF-damaged cabin fuselage (exact Hermite stations, transverse ring-frames, stringers,
 *   overhead bins, 2+2 seats, 16 beveled vertical oval windows, rounded plug doors, deeply-recessed
 *   6-pane cockpit windshield + eyebrow windows, drive-through tunnel portal, & breakable floor hatch).
 * - All exterior aerodynamic & mechanical assemblies authored parametrically in SolidArc CAD
 *   (`cad/planes/atr_72.py` -> `public/cad/atr_72.glb`): high straight-tapered cleaved wings with
 *   pneumatic de-icer boots, flaps, ailerons, PW127M nacelles with 4-blade Hamilton Standard paddle
 *   props, dorsal wing-box fairing, cheek main-gear sponsons, beveled nose-gear doors, twin-wheel
 *   gear, avionics/APU, and swept T-tail with bullet fairing & cleaved rudder.
 */
export function buildTurboprop(
  mats: MaterialLibrary,
  variant: AircraftVariant,
  damage: DamageConfig = DEFAULT_DAMAGE
): THREE.Group {
  const pal = getAircraftPalette(variant, 'commercial');
  const root = new THREE.Group();
  root.name = `Aircraft_Turboprop_${variant}`;
  const b = new MeshBatcher();

  const LEN = 25.8;
  const stations: FuselageStation[] = [
    { u: 0.00,  z: -12.9,  cy: 2.38, rx: 0.16, ryTop: 0.22, ryBot: 0.16 },
    { u: 0.12,  z: -9.8,   cy: 2.02, rx: 0.92, ryTop: 1.06, ryBot: 0.88 },
    { u: 0.22,  z: -7.2,   cy: 1.66, rx: 1.44, ryTop: 1.56, ryBot: 1.42 },
    { u: 0.78,  z: 7.2,    cy: 1.66, rx: 1.48, ryTop: 1.60, ryBot: 1.46 },
    { u: 0.85,  z: 9.0,    cy: 1.62, rx: 1.38, ryTop: 1.46, ryBot: 1.38 },
    { u: 0.895, z: 10.2,   cy: 1.52, rx: 1.22, ryTop: 1.18, ryBot: 1.26 },
    { u: 0.935, z: 11.2,   cy: 1.38, rx: 0.98, ryTop: 0.84, ryBot: 1.02 },
    { u: 0.962, z: 11.92,  cy: 1.32, rx: 0.84, ryTop: 0.74, ryBot: 0.84 },
    { u: 0.984, z: 12.48,  cy: 1.30, rx: 0.56, ryTop: 0.50, ryBot: 0.56 },
    { u: 0.996, z: 12.79,  cy: 1.29, rx: 0.28, ryTop: 0.26, ryBot: 0.28 },
    { u: 1.00,  z: 12.9,   cy: 1.29, rx: 0.02, ryTop: 0.02, ryBot: 0.02 },
  ];

  const zones = generateShipDamage(
    'turboprop',
    damage,
    { u: 0.37, v: 0.50, ru: 0.068, rv: 0.36, uJitter: 0.012 },
    2,
    [0.20, 0.68],
    [0.40, 0.84],
    0.72
  );
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;
  const noseJoinU = 0.782;

  const ev = addLoftedFuselage(b, stations, zones, pal, {
    nu: 92,
    nv: 46,
    uMax: noseJoinU,
    thickness: 0.085,
    stripeV: [0.46, 0.51],
    stripeU: [0.12, noseJoinU],
    bellyV: 0.28,
    cockpitHole: null,
    radomeSeamU: null,
    panelRingCount: 0,
    panelVariation: false,
    ringCount: 30,
    stringerCount: 10,
    stringerUMax: noseJoinU - 0.005,
    floorV: 0.28,
    floorHoleU: [0.62, 0.68],
    overheadBins: true,
    severity: damage.severity,
  });

  // Aft boarding doors (forward nose, 6-pane cockpit, plug doors & nose-gear bay are SolidArc CAD)
  for (const side of [-1, 1] as const) {
    addCabinDoor(b, ev, zones, 0.25, 0.54, side, 0.76, 1.58, pal, { doorStyle: 'plug', cornerRatio: 0.48 });
  }
  addDanglingCable(b, v3(0.1, 0.32, 10.1), v3(-0.22, -0.18, 9.6), 0.22, 0.022);
  addWindowRow(b, ev, zones, 0.275, 0.775, 0.58, 16, 0.28, 0.38, pal.glass, true, 55 + damage.seed, {
    shape: 'oval',
  });
  addCabinSeats(b, ev, zones, 0.29, 0.75, 0.28, 12, 'air_seat_blue', pal.dull, 2);

  b.addBox('air_alu_dark', 2.65, 0.14, tun.ru * LEN * 1.9, 0, 0.76, tunZ);
  root.add(b.build(`${root.name}_HullMesh`, mats));
  root.add(instantiateSolidArcGroup('atr_72', ['Airframe'], mats, pal, `${root.name}_CAD`));
  root.add(
    createBreakableDeckGap(
      mats,
      `turboprop_floor_${damage.seed}`,
      root.name,
      new THREE.Vector3(0, 0.82, (0.65 - 0.5) * LEN),
      2.15,
      2.05,
      'steel-grate',
      variant === 'ocean' ? 'ocean' : 'desert',
      damage.seed + 72
    )
  );
  root.userData.tunnelPortal = {
    id: `turboprop_tunnel_${damage.seed}`,
    ship: root.name,
    kind: 'tunnel' as const,
    entry: [3.4, 0.82, tunZ] as [number, number, number],
    center: [0, 0.82, tunZ] as [number, number, number],
    exit: [-3.4, 0.82, tunZ] as [number, number, number],
    width: Math.max(4.0, tun.ru * LEN * 2.0),
    height: 2.65,
  };
  return root;
}

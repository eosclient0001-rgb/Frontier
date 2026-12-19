import * as THREE from 'three';
import {
  addCabinDoor,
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

/**
 * Heavy Military Tactical Cargo Airlifter (Airbus A400M Atlas — 39.5 m long, 42.4 m span).
 * Hybrid precision assembly:
 * - Hollow SDF-damaged cargo fuselage (exact Hermite stations, transverse ring-frames, stringers,
 *   8-pane greenhouse cockpit windshield, chin windows, portholes, rounded crew/paratroop doors,
 *   lowered hydraulic rear cargo ramp, drive-through tunnel portal, & breakable cargo-deck hatch).
 * - All exterior aerodynamic & mechanical assemblies authored parametrically in SolidArc CAD
 *   (`cad/planes/airbus_a400m.py` -> `public/cad/airbus_a400m.glb`): high anhedral cleaved wings with
 *   recessed 5-panel spoiler bays, 3-segment Fowler flaps, outboard ailerons, 4× TP400-D6 nacelles
 *   with counter-rotating 8-blade FH386 scimitar props, cheek sponsons, 12-wheel tandem bogies,
 *   dorsal wing-box fairing, aerial refueling probe, avionics, and towering T-tail.
 */
export function buildMilitaryCargo(
  mats: MaterialLibrary,
  variant: AircraftVariant,
  damage: DamageConfig = DEFAULT_DAMAGE
): THREE.Group {
  const pal = getAircraftPalette(variant, 'cargo');
  const root = new THREE.Group();
  root.name = `Aircraft_Military_Cargo_${variant}`;
  const b = new MeshBatcher();

  const LEN = 39.5;
  const stations: FuselageStation[] = [
    { u: 0.00,  z: -19.75, cy: 4.95, rx: 0.24, ryTop: 0.44, ryBot: 0.26 },
    { u: 0.14,  z: -14.2,  cy: 4.10, rx: 1.58, ryTop: 1.48, ryBot: 1.02, flatBot: 0.65 },
    { u: 0.28,  z: -8.7,   cy: 3.15, rx: 2.52, ryTop: 2.48, ryBot: 2.15, flatBot: 0.55, boxy: 0.26 },
    { u: 0.38,  z: -4.75,  cy: 2.86, rx: 2.78, ryTop: 2.82, ryBot: 2.58, flatBot: 0.48, boxy: 0.24 },
    { u: 0.78,  z: 11.05,  cy: 2.86, rx: 2.78, ryTop: 2.82, ryBot: 2.58, flatBot: 0.48, boxy: 0.24 },
    { u: 0.855, z: 14.0,   cy: 2.76, rx: 2.52, ryTop: 2.54, ryBot: 2.40, boxy: 0.16 },
    { u: 0.898, z: 15.7,   cy: 2.52, rx: 2.12, ryTop: 1.98, ryBot: 2.14 },
    { u: 0.938, z: 17.3,   cy: 2.12, rx: 1.58, ryTop: 1.28, ryBot: 1.66 },
    { u: 0.964, z: 18.33,  cy: 1.98, rx: 1.28, ryTop: 1.12, ryBot: 1.28 },
    { u: 0.985, z: 19.16,  cy: 1.92, rx: 0.86, ryTop: 0.78, ryBot: 0.86 },
    { u: 0.996, z: 19.59,  cy: 1.90, rx: 0.44, ryTop: 0.40, ryBot: 0.44 },
    { u: 1.00,  z: 19.75,  cy: 1.89, rx: 0.02, ryTop: 0.02, ryBot: 0.02 },
  ];

  const zones = generateShipDamage(
    'military-cargo',
    damage,
    { u: 0.40, v: 0.48, ru: 0.068, rv: 0.36, uJitter: 0.012 },
    2,
    [0.24, 0.68],
    [0.42, 0.84],
    0.72
  );
  // Open upswept rear cargo ramp belly cutout
  zones.push({ u: 0.17, v: 0.14, ru: 0.078, rv: 0.26, side: 0, seed: 400, jag: 0.06, isTunnel: false });
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;
  const noseJoinU = 0.785;

  const ev = addLoftedFuselage(b, stations, zones, pal, {
    nu: 96,
    nv: 46,
    uMax: noseJoinU,
    thickness: 0.115,
    stripeV: null,
    bellyV: 0.20,
    cockpitHole: null,
    radomeSeamU: null,
    panelRingCount: 0,
    panelVariation: false,
    ringCount: 38,
    stringerCount: 12,
    stringerUMax: noseJoinU - 0.005,
    floorV: 0.20,
    floorHoleU: [0.60, 0.66],
    severity: damage.severity,
  });

  // Aft paratroop doors & mid-cabin portholes (forward nose, 8-pane cockpit, chin windows & crew doors are SolidArc CAD)
  for (const side of [-1, 1] as const) {
    addCabinDoor(b, ev, zones, 0.295, 0.44, side, 1.05, 2.15, pal, { doorStyle: 'plug', cornerRatio: 0.40 });
  }
  addWindowRow(b, ev, zones, 0.34, 0.76, 0.54, 7, 0.36, 0.36, pal.glass, true, 0, {
    shape: 'porthole',
    shades: false,
    cornerRatio: 0.96,
  });

  // Lowered hydraulic rear cargo ramp with tread ribs & twin chrome actuator rams
  b.pushTransform([0, 0.78, -12.6], [-0.26, 0, 0]);
  b.addBox('air_alu_dark', 3.45, 0.20, 6.15);
  for (let r = -2.4; r <= 2.4; r += 0.6) {
    b.addBox('air_alu_seam', 3.24, 0.055, 0.13, 0, 0.11, r);
  }
  b.addBox(pal.rib, 3.62, 0.26, 0.26, 0, 0.04, -3.00);
  b.popMatrix();
  for (const s of [-1, 1]) {
    b.addTube('air_alu_polished', [v3(s * 1.44, 2.38, -10.85), v3(s * 1.44, 0.86, -13.65)], 0.072, 8, true, true);
  }

  // Flush wide-body drive-through cargo bay floor slab
  b.addBox('air_alu_dark', 4.85, 0.16, tun.ru * LEN * 1.95, 0, 1.02, tunZ);
  root.add(b.build(`${root.name}_HullMesh`, mats));
  root.add(instantiateSolidArcGroup('airbus_a400m', ['Airframe'], mats, pal, `${root.name}_CAD`));
  root.add(
    createBreakableDeckGap(
      mats,
      `cargo_floor_${damage.seed}`,
      root.name,
      new THREE.Vector3(0, 1.08, (0.63 - 0.5) * LEN),
      3.65,
      2.85,
      'steel-grate',
      variant === 'ocean' ? 'ocean' : 'desert',
      damage.seed + 73
    )
  );
  root.userData.tunnelPortal = {
    id: `cargo_tunnel_${damage.seed}`,
    ship: root.name,
    kind: 'tunnel' as const,
    entry: [5.4, 1.08, tunZ] as [number, number, number],
    center: [0, 1.08, tunZ] as [number, number, number],
    exit: [-5.4, 1.08, tunZ] as [number, number, number],
    width: Math.max(5.2, tun.ru * LEN * 2.0),
    height: 3.85,
  };
  return root;
}

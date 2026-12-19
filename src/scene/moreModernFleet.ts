import * as THREE from 'three';
import {
  addCurledSteelPetals,
  addFractureSplinters,
  createBreakableDeckGap,
  evalDamageSDF,
  generateShipDamage,
  inRaceTunnelCore,
} from './damage';
import { MeshBatcher, v3, type Vec3 } from './geom';
import { addBarnacleCluster, addStaghornCoral, addTableCoral, addTubeSponge } from './marineLife';
import { MaterialLibrary, type MaterialKey } from './materials';
import {
  addAnchorWindlass,
  addBulkheadLadder,
  addFireMonitorTower,
  addFunnelDetail,
  addGravityDavitBoat,
  addHvacUnit,
  addInclinedStaircase,
  addKnuckleBoomCrane,
  addLifebuoy,
  addLifeRaftCluster,
  addNavLightBox,
  addSatcomRadome,
  addStanchionRailing,
} from './modernDetails';
import { addBollard, addCowlVent, addPorthole } from './props';
import { solveVerletRope } from './rigging';
import { clamp, createRng, lerp, noise2D, smoothstep } from './rng';
import { DEFAULT_DAMAGE, type DamageConfig, type EnvironmentVariant } from './types';

function addModernFouling(
  b: MeshBatcher,
  evalHull: (u: number, v: number, side: 1 | -1) => Vec3,
  seed: number,
  count: number
): void {
  const rng = createRng(seed);
  for (let k = 0; k < count; k++) {
    const u = lerp(0.10, 0.90, rng());
    const v = lerp(0.45, 0.95, rng());
    const side: 1 | -1 = k % 2 === 0 ? 1 : -1;
    const p = evalHull(u, v, side);
    b.pushTransform([p.x + side * 0.08, p.y, p.z], [0, rng() * Math.PI * 2, side * -1.1]);
    if (k % 3 === 0) addBarnacleCluster(b, seed + k * 31, 0.55 + rng() * 0.5, 5);
    else if (k % 3 === 1) addTableCoral(b, seed + k * 37, 0.55 + rng() * 0.5);
    else if (k % 2 === 0) addStaghornCoral(b, seed + k * 41, 0.6 + rng() * 0.5, false);
    else addTubeSponge(b, seed + k * 43, 0.55 + rng() * 0.45);
    b.popMatrix();
  }
}

/**
 * 1. Arctic Icebreaker / Research Vessel (~48m) — *RV Aurora* / *RV Borealis*.
 * High-visibility weathered crimson-orange ice-crushing hull with sloped spoon cutaway bow,
 * crisp rounded multi-tier cream-white superstructure, 360° panoramic crow's-nest A-frame mast,
 * twin raked louvered funnels, huge elevated aft helideck (with yellow `H` pad markings, safety
 * perimeter nets, hangar bay & breakable helideck grate plunging into the hangar!), knuckle-boom
 * crane, davit lifeboats, stanchioned railings, stairs, radomes, fire monitors, and a massive
 * wide port-to-starboard drive-through breach tunnel framed by curled torn steel petals!
 */
export function buildIcebreaker(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  damage: DamageConfig = DEFAULT_DAMAGE
): THREE.Group {
  const b = new MeshBatcher();
  const isO = variant === 'ocean';
  const hullA: MaterialKey = isO ? 'hull_icebreaker_ocean' : 'hull_icebreaker_orange';
  const hullDark: MaterialKey = isO ? 'steel_antifoul_ocean' : 'steel_antifoul_red';
  const deckMat: MaterialKey = isO ? 'steel_deck_ocean' : 'steel_deck_dark';
  const superA: MaterialKey = isO ? 'steel_super_ocean' : 'steel_super_cream';
  const superB: MaterialKey = 'steel_super_grey';
  const rustD: MaterialKey = isO ? 'steel_rust_ocean' : 'steel_rust_deep';
  const rustM: MaterialKey = isO ? 'steel_rust_deep' : 'steel_rust_mid';
  const rustO: MaterialKey = isO ? 'steel_rust_mid' : 'steel_rust_orange';
  const heliMat: MaterialKey = isO ? 'steel_deck_ocean' : 'helideck_green';

  const LEN = 48.0;
  const MAX_HB = 5.45;
  const shipName = isO ? 'ModernIcebreaker_RV_Borealis' : 'ModernIcebreaker_RV_Aurora';

  // Guaranteed wide port-to-starboard drive-through breach tunnel right through mid-aft (u=0.36)!
  const zones = generateShipDamage('icebreaker', damage, { u: 0.36, v: 0.44, ru: 0.115, rv: 0.44, uJitter: 0.012 }, 3);
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;

  const sheerY = (u: number): number => {
    const uc = clamp(u, 0, 1);
    return 5.4 + smoothstep(0.56, 0.64, uc) * 1.45 + Math.pow(smoothstep(0.70, 1.0, uc), 1.7) * 1.15;
  };

  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    let z = (uc - 0.5) * LEN;
    const hb =
      uc < 0.24
        ? MAX_HB * lerp(0.72, 1.0, Math.pow(uc / 0.24, 0.58))
        : uc < 0.68
          ? MAX_HB
          : MAX_HB * Math.pow(Math.max(0.01, 1 - Math.pow((uc - 0.68) / 0.32, 1.65)), 0.58);
    // Iconic sloped curved ice-crushing spoon bow cutting up smoothly to ride onto pack ice!
    const spoonRake = smoothstep(0.68, 1.0, uc) * Math.pow(vc, 0.78) * 3.85;
    const spoonKeel = Math.pow(smoothstep(0.72, 1.0, uc), 1.85) * (1 - vc) * 2.65;
    const flare = smoothstep(0.60, 1.0, uc) * vc * vc * 0.22;
    const bilge = Math.pow(Math.sin(vc * Math.PI * 0.5), 0.48);
    z += spoonRake;
    return {
      x: side * hb * bilge * (1 + flare),
      y: lerp(0.14, sheerY(uc), Math.pow(vc, 0.90)) + spoonKeel,
      z,
    };
  };

  const nu = 66, nv = 16;
  for (const side of [-1, 1] as const) {
    const pts: Vec3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const row: Vec3[] = [];
      for (let j = 0; j <= nv; j++) row.push(evalHull(i / nu, j / nv, side));
      pts.push(row);
    }
    b.addThickShellGrid(
      pts, 0.24,
      (i, j) => evalDamageSDF((i + 0.5) / nu, (j + 0.5) / nv, side, zones) >= 0,
      (i, j) => {
        const u = (i + 0.5) / nu, v = (j + 0.5) / nv;
        const sdf = evalDamageSDF(u, v, side, zones);
        if (sdf < 0.16) return rustO;
        if (sdf < 0.30) return rustM;
        if (v < 0.34) return hullDark;
        if (v < 0.40) return 'steel_boottop_dark';
        if (v > 0.86 && v < 0.92 && u > 0.58) return 'radome_white'; // crisp polar stripe!
        const streak = noise2D(u * 4.2 + side * 3.1, v * 17.0, 961) * 0.65 + noise2D(u * 14.0, v * 7.5, 967) * 0.35;
        const wlRust = Math.exp(-Math.pow((v - 0.43) / 0.12, 2)) * 0.24;
        if (streak + wlRust > 0.84) return rustM;
        if (streak + wlRust > 0.66) return rustD;
        return hullA;
      },
      'steel_frame_inner', rustO, side === 1,
      { u0: true, u1: true, v0: false, v1: true },
      (i, j) => evalDamageSDF(i / nu, j / nv, side, zones)
    );
    // Dense curved ice-class transverse steel frames (CARVED CLEAR inside the drive-through tunnel!)
    for (let r = 4; r < 28; r++) {
      const u = r / 30;
      if (inRaceTunnelCore(u, zones, 0.84)) continue;
      const rPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const p = evalHull(u, k / 8, side);
        rPts.push(v3(p.x - side * 0.26, p.y + 0.08, p.z));
      }
      b.addCurvedBeam('steel_frame_inner', rPts, 0.15, 0.36);
    }
  }
  // True 3D curled/peeled jagged torn-steel petals flaring outward around the tunnel & breaches!
  addCurledSteelPetals(b, evalHull, zones, hullA, 'steel_frame_inner', rustO, damage.severity);

  // Smooth continuous reinforced tunnel floor slab seated flush INSIDE the hull breach!
  b.addBox(deckMat, MAX_HB * 1.62, 0.22, tun.ru * LEN * 1.85, 0, 0.34, tunZ);
  // Subtle hazard edge bars & rebar splinters framing the upper tunnel rim
  for (const sgn of [-1, 1] as const) {
    addFractureSplinters(b, v3(sgn * MAX_HB * 0.92, 4.4, tunZ), v3(sgn, 0.15, 0), rustM, 5, 9600 + sgn * 17, [0.5, 1.3], 0.048);
  }

  // Wide squared-rounded stern transom
  const tPts: Vec3[][] = [];
  for (let j = 0; j <= 6; j++) {
    const v = j / 6;
    const pS = evalHull(0.002, v, -1), pP = evalHull(0.002, v, 1);
    tPts.push([0, 0.25, 0.5, 0.75, 1].map((f) => ({ x: lerp(pS.x, pP.x, f), y: pP.y, z: pP.z - (1 - Math.pow(f * 2 - 1, 2)) * 0.3 })));
  }
  b.addThickShellGrid(tPts, 0.24, () => true, (j) => (j < 2 ? hullDark : hullA), 'steel_frame_inner', rustO, false);

  // Forward & mid-aft main decks (trimmed cleanly inside curved stern & spoon bow!)
  const aftDeck = MeshBatcher.roundedSuperstructurePoly(4.85, 2.95, -LEN * 0.455, 4.8, 0.9, 0.6, 4);
  b.addExtrudedPoly(deckMat, aftDeck, 4.95, 5.38, false, true, true);
  const foreDeck = MeshBatcher.roundedSuperstructurePoly(4.85, 0.65, 4.2, LEN * 0.485, 0.8, 1.4, 4);
  b.addExtrudedPoly(deckMat, foreDeck, 6.45, 6.86, false, true, true);

  // --- Huge Elevated Aft Helideck (z = -22..-11.5) with Hangar Door, `H` Pad & Breakable Grate! ---
  const hY = 6.95;
  const hZ = -17.0;
  // Split helideck platform around a clean central breakable grate hole (4.2 × 4.2m)!
  b.addBox(heliMat, 9.8, 0.26, 2.8, 0, hY, hZ - 3.6);
  b.addBox(heliMat, 9.8, 0.26, 2.8, 0, hY, hZ + 3.6);
  b.addBox(heliMat, 2.8, 0.26, 4.4, -3.5, hY, hZ);
  b.addBox(heliMat, 2.8, 0.26, 4.4, 3.5, hY, hZ);
  // Crisp flat-PBR yellow circle pad ring & angled perimeter safety-net frames + truss legs
  b.pushTransform([0, hY + 0.16, hZ]);
  b.addTorus('helideck_yellow', 3.9, 0.16, 20, 4);
  b.popMatrix();
  for (const sx of [-4.2, 4.2]) {
    for (const sz of [hZ - 4.4, hZ, hZ + 4.4]) {
      b.addTube(superB, [v3(sx, 5.38, sz), v3(sx, hY, sz)], 0.12, 5);
    }
    b.addTube(superB, [v3(sx * 1.15, hY + 0.1, hZ - 4.8), v3(sx * 1.32, hY + 0.35, hZ - 4.8), v3(sx * 1.32, hY + 0.35, hZ + 4.8), v3(sx * 1.15, hY + 0.1, hZ + 4.8)], 0.045, 4);
  }

  // --- Forward Rounded Multi-Tier Icebreaker Superstructure (z = -2..+13.5) ---
  const s1 = MeshBatcher.roundedSuperstructurePoly(4.55, 3.85, -1.8, 12.8, 1.3, 1.2, 5);
  b.addExtrudedPoly(superA, s1, 6.82, 9.8, true, true, true, deckMat, rustM);
  const s2 = MeshBatcher.roundedSuperstructurePoly(3.95, 3.35, -0.4, 11.4, 1.1, 1.1, 5);
  b.addExtrudedPoly(superA, s2, 9.8, 12.5, true, true, true, deckMat, rustM);
  const s3 = MeshBatcher.roundedSuperstructurePoly(3.45, 2.95, 1.8, 10.2, 1.0, 1.0, 5);
  b.addExtrudedPoly(superA, s3, 12.5, 14.9, true, true, true, deckMat, superB);
  // Crisp forward-facing cabin windows across tiers 1, 2 & 3!
  for (const [wy, wz, cnt] of [[8.45, 12.82, 5], [11.20, 11.42, 5], [13.75, 10.22, 3]] as const) {
    for (let k = -(cnt >> 1); k <= (cnt >> 1); k++) {
      b.addBox('glass_dark', 0.62, 0.58, 0.08, k * 1.05, wy, wz);
    }
  }
  // Iconic wide enclosed panoramic polar bridge with overhanging angled visor wings!
  b.addBox(superA, 11.6, 1.85, 3.1, 0, 15.85, 7.2);
  b.addBox('glass_dark', 11.68, 0.88, 3.18, 0, 16.05, 7.2);
  b.addBox(hullA, 12.0, 0.24, 3.65, 0, 16.86, 7.25); // bold orange icebreaker bridge roof!
  for (const side of [-1, 1] as const) {
    // Structural diagonal knee brackets supporting bridge wings
    b.addTube(rustD, [v3(side * 3.1, 13.0, 7.2), v3(side * 5.4, 14.9, 7.2)], 0.14, 5);
    addNavLightBox(b, superB, v3(side * 5.75, 16.3, 8.75), side);
    addLifebuoy(b, v3(side * 4.62, 10.45, 5.2), 'x', 0.30);
    addLifebuoy(b, v3(side * 5.82, 15.2, 7.2), 'x', 0.28);
    // Portholes along tier 1 & windows along tier 2
    for (let k = 0; k < 5; k++) {
      b.pushTransform([side * 4.48, 8.4, 0.4 + k * 2.2], [0, side * Math.PI * 0.5, 0]);
      addPorthole(b, 'iron_rusted', 'glass_dark', 0.22);
      b.popMatrix();
      b.addBox('glass_dark', 0.08, 0.58, 0.65, side * 3.92, 11.2, 1.2 + k * 1.9);
    }
    // Stanchioned railings around every superstructure tier deck!
    addStanchionRailing(b, superB, [v3(side * 4.5, 9.82, -1.6), v3(side * 4.5, 9.82, 12.2)], 0.96, 1.7, 970 + side * 5);
    addStanchionRailing(b, superB, [v3(side * 3.9, 12.52, -0.2), v3(side * 3.9, 12.52, 10.8)], 0.96, 1.7, 980 + side * 5);
    addStanchionRailing(b, superB, [v3(side * 4.9, 5.40, -11.5), v3(side * 4.9, 5.40, -1.8)], 0.96, 1.8, 990 + side * 5);
    // Exterior inclined staircases linking tiers!
    addInclinedStaircase(b, rustD, superB, v3(side * 4.2, 6.86, 10.2), v3(side * 4.2, 9.8, 7.4), 0.72);
    addInclinedStaircase(b, rustD, superB, v3(side * 3.6, 9.8, 3.2), v3(side * 3.6, 12.5, 0.6), 0.72);
    // Crescent gravity davit lifeboats (one dangling crookedly on starboard!)
    b.pushTransform([side * 3.9, 9.82, 1.2]);
    addGravityDavitBoat(b, superB, 'iron_cast', 'lifeboat_orange', superB, rustM, side, 4.4, side < 0 ? 'dangling' : 'stowed', 0.92);
    b.popMatrix();
    // Side-by-side twin raked louvered icebreaker exhaust funnels!
    b.pushTransform([side * 1.45, 14.85, 2.8]);
    addFunnelDetail(b, hullA, 'funnel_cap_black', 'interior_void', 0.72, 1.18, 4.9, 0.20);
    b.popMatrix();
    // Fire monitor towers & life-raft canisters flanking helideck
    b.pushTransform([side * 3.55, 14.9, 0.4]);
    addFireMonitorTower(b, superB, 'funnel_crimson', 2.4);
    b.popMatrix();
    b.pushTransform([side * 4.1, 6.9, 14.2]);
    addLifeRaftCluster(b, rustD, 2);
    b.popMatrix();
  }
  // Recessed dark hangar bay doors facing aft toward the helideck
  b.addBox('interior_void', 5.2, 3.4, 0.35, 0, 8.5, -1.78);
  b.addBox('helideck_yellow', 5.5, 0.16, 0.42, 0, 10.25, -1.78);

  // Iconic enclosed cylindrical polar 360° observation crow's-nest A-frame mast + SATCOM radomes!
  const mTop = v3(0.45, 25.2, 6.1);
  b.addTube(hullA, [v3(-1.35, 16.9, 6.6), v3(0.25, 22.8, 6.3)], (t) => lerp(0.24, 0.12, t), 7, true, true);
  b.addTube(hullA, [v3(1.35, 16.9, 6.6), v3(0.25, 22.8, 6.3)], (t) => lerp(0.24, 0.12, t), 7, true, true);
  b.addTube(superB, [v3(0.25, 22.2, 6.3), mTop], (t) => lerp(0.14, 0.05, t), 6, true, true);
  b.addCylinder(hullA, 0.88, 0.72, 1.35, 12, 0.28, 22.8, 6.3);
  b.addCylinder('glass_dark', 0.90, 0.82, 0.48, 12, 0.28, 23.0, 6.3);
  b.addBox(superB, 3.6, 0.18, 0.24, 0.40, 24.4, 6.15);
  addBulkheadLadder(b, superB, v3(0, 16.9, 7.0), 5.6, 'x');
  b.pushTransform([-2.4, 16.95, 6.8]); addSatcomRadome(b, superB, 0.68, 0.55); b.popMatrix();
  b.pushTransform([2.4, 16.95, 6.8]); addSatcomRadome(b, superB, 0.58, 0.48); b.popMatrix();
  b.pushTransform([0, 14.9, 4.8]); addHvacUnit(b, superB, 'interior_void', 2.2, 0.88, 1.4); b.popMatrix();
  // Sagging wire radio-antenna cables from mast down to bow & funnels!
  b.addTube('iron_cast', solveVerletRope(v3(0.28, 23.8, 6.2), v3(0, 7.8, 22.5), 1.022, 16), 0.024, 4);
  b.addTube('iron_cast', solveVerletRope(v3(-0.2, 23.4, 6.2), v3(-1.45, 19.3, 1.9), 1.03, 12), 0.022, 4);
  b.addTube('iron_cast', solveVerletRope(v3(0.7, 23.4, 6.2), v3(1.45, 19.3, 1.9), 1.03, 12), 0.022, 4);

  // Foredeck knuckle-boom research crane, twin anchor windlass, bollards & cowl vents!
  b.pushTransform([2.25, 6.86, 15.6]); addKnuckleBoomCrane(b, rustD, 'helideck_yellow', -0.65, 0.92); b.popMatrix();
  b.pushTransform([0, 6.86, 19.8]); addAnchorWindlass(b, 'iron_cast', rustD, 0.95); b.popMatrix();
  for (const side of [-1, 1] as const) {
    b.pushTransform([side * 2.35, 6.86, 20.6]); addBollard(b, 'iron_rusted', 0.88); b.popMatrix();
    b.pushTransform([side * 2.8, 6.86, 13.8]); addCowlVent(b, superB, 'interior_void', rustD, 0.96); b.popMatrix();
  }
  b.addTube(superB, [v3(0, 6.86, 23.2), v3(0, 10.6, 23.5)], (t) => lerp(0.09, 0.04, t), 5); // jackstaff

  if (isO) addModernFouling(b, evalHull, 9800, 18);

  const root = new THREE.Group();
  root.name = shipName;
  root.add(b.build('Icebreaker_HullAndSuper', mats));

  // Breakable yellow-rimmed steel helideck grate plunging right into the stern deck below!
  const breakGap = createBreakableDeckGap(
    mats, `icebreaker_helideck_${variant}`, shipName,
    v3(0, hY + 0.06, hZ), 4.15, 4.15, 'steel-grate', variant, 9850 + damage.seed
  );
  root.add(breakGap);

  root.userData.tunnelPortal = {
    id: `icebreaker_tunnel_${variant}`,
    ship: shipName,
    kind: 'tunnel',
    entry: [MAX_HB + 3.5, 0.65, tunZ],
    center: [0, 0.65, tunZ],
    exit: [-(MAX_HB + 3.5), 0.65, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 4.6,
  };
  return root;
}

/**
 * 2. Classic Multi-Tier Ocean Liner / Coastal Steamer (~54m) — *SS Solitude* / *SS Thalassa*.
 * Sleek dark-navy flared hull with crisp white & ochre sheer ribbon, cascading curved white
 * promenade superstructure decks with recessed colonnade walkways & stanchioned railings,
 * exterior staircases, 6 suspended orange lifeboats in curved gravity davits (several dangling!),
 * twin classic tall raked red-and-black oval steamer funnels with guy wires & whistle pipes,
 * open promenade atrium skylight (breakable glass deck-drop gap!), and a colossal 7.5m-wide
 * port-to-starboard drive-through hull tunnel framed by curled torn steel petals!
 */
export function buildOceanLiner(
  mats: MaterialLibrary,
  variant: EnvironmentVariant,
  damage: DamageConfig = DEFAULT_DAMAGE
): THREE.Group {
  const b = new MeshBatcher();
  const isO = variant === 'ocean';
  const hullA: MaterialKey = isO ? 'steel_hull_teal_dark' : 'hull_liner_navy';
  const hullDark: MaterialKey = isO ? 'steel_antifoul_ocean' : 'steel_antifoul_red';
  const deckMat: MaterialKey = isO ? 'steel_deck_ocean' : 'oak_deck_mid'; // warm teak promenade decks!
  const superA: MaterialKey = isO ? 'steel_super_ocean' : 'steel_super_cream';
  const superB: MaterialKey = 'steel_super_grey';
  const rustD: MaterialKey = isO ? 'steel_rust_ocean' : 'steel_rust_deep';
  const rustM: MaterialKey = isO ? 'steel_rust_deep' : 'steel_rust_mid';
  const rustO: MaterialKey = isO ? 'steel_rust_mid' : 'steel_rust_orange';

  const LEN = 54.0;
  const MAX_HB = 5.65;
  const shipName = isO ? 'ModernLiner_SS_Thalassa' : 'ModernLiner_SS_Solitude';

  // Colossal wide drive-through hull tunnel right through the midship lower decks (u=0.50)!
  const zones = generateShipDamage('ocean-liner', damage, { u: 0.50, v: 0.42, ru: 0.115, rv: 0.42, uJitter: 0.012 }, 4);
  const tun = zones[0];
  const tunZ = (tun.u - 0.5) * LEN;

  const sheerY = (u: number): number => {
    const uc = clamp(u, 0, 1);
    return 6.2 + Math.pow(smoothstep(0.62, 1.0, uc), 1.85) * 1.45 + Math.pow(smoothstep(0.30, 0.0, uc), 1.9) * 0.95;
  };

  const evalHull = (u: number, v: number, side: 1 | -1): Vec3 => {
    const uc = clamp(u, 0, 1);
    const vc = clamp(v, 0, 1);
    let z = (uc - 0.5) * LEN;
    const hb =
      uc < 0.24
        ? MAX_HB * lerp(0.62, 1.0, Math.pow(uc / 0.24, 0.55))
        : uc < 0.68
          ? MAX_HB
          : MAX_HB * Math.pow(Math.max(0.01, 1 - Math.pow((uc - 0.68) / 0.32, 1.55)), 0.72);
    const flare = smoothstep(0.56, 1.0, uc) * vc * vc * 0.32;
    const bowRake = smoothstep(0.70, 1.0, uc) * Math.pow(vc, 1.15) * 3.45;
    const sternCounter = smoothstep(0.18, 0.0, uc) * vc * -2.15;
    const bilge = Math.pow(Math.sin(vc * Math.PI * 0.5), 0.44);
    z += bowRake + sternCounter;
    return { x: side * hb * bilge * (1 + flare), y: lerp(0.14, sheerY(uc), Math.pow(vc, 0.92)), z };
  };

  const nu = 68, nv = 16;
  for (const side of [-1, 1] as const) {
    const pts: Vec3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const row: Vec3[] = [];
      for (let j = 0; j <= nv; j++) row.push(evalHull(i / nu, j / nv, side));
      pts.push(row);
    }
    b.addThickShellGrid(
      pts, 0.24,
      (i, j) => evalDamageSDF((i + 0.5) / nu, (j + 0.5) / nv, side, zones) >= 0,
      (i, j) => {
        const u = (i + 0.5) / nu, v = (j + 0.5) / nv;
        const sdf = evalDamageSDF(u, v, side, zones);
        if (sdf < 0.15) return rustO;
        if (sdf < 0.28) return rustM;
        if (v < 0.30) return hullDark;
        if (v < 0.36) return 'steel_boottop_dark';
        if (v > 0.88 && v < 0.93) return 'helideck_yellow'; // classic golden-ochre sheer ribbon!
        if (v >= 0.93) return superA;
        const streak = noise2D(u * 4.0 + side * 2.7, v * 18.0, 971) * 0.65 + noise2D(u * 13.5, v * 8.0, 977) * 0.35;
        const wlRust = Math.exp(-Math.pow((v - 0.39) / 0.12, 2)) * 0.22;
        if (streak + wlRust > 0.85) return rustM;
        if (streak + wlRust > 0.68) return rustD;
        return hullA;
      },
      'steel_frame_inner', rustO, side === 1,
      { u0: true, u1: true, v0: false, v1: true },
      (i, j) => evalDamageSDF(i / nu, j / nv, side, zones)
    );
    for (let r = 4; r < 28; r++) {
      const u = r / 30;
      if (inRaceTunnelCore(u, zones, 0.84)) continue;
      const rPts: THREE.Vector3[] = [];
      for (let k = 0; k <= 8; k++) {
        const p = evalHull(u, k / 8, side);
        rPts.push(v3(p.x - side * 0.26, p.y + 0.08, p.z));
      }
      b.addCurvedBeam('steel_frame_inner', rPts, 0.15, 0.36);
    }
    // Two long rows of brass portholes along the intact navy hull!
    for (let k = 0; k < 14; k++) {
      const pu = lerp(0.14, 0.82, k / 13);
      if (evalDamageSDF(pu, 0.72, side, zones) < 0.15) continue;
      const pp = evalHull(pu, 0.72, side);
      b.pushTransform([pp.x + side * 0.04, pp.y, pp.z], [0, side * Math.PI * 0.5, 0]);
      addPorthole(b, 'iron_rusted', 'glass_dark', 0.21);
      b.popMatrix();
    }
  }
  addCurledSteelPetals(b, evalHull, zones, hullA, 'steel_frame_inner', rustO, damage.severity);

  // Smooth continuous reinforced tunnel floor slab seated flush INSIDE midships!
  b.addBox('steel_deck_dark', MAX_HB * 1.62, 0.22, tun.ru * LEN * 1.85, 0, 0.36, tunZ);
  for (const sgn of [-1, 1] as const) {
    addFractureSplinters(b, v3(sgn * MAX_HB * 0.94, 5.1, tunZ), v3(sgn, 0.18, 0), rustM, 5, 9750 + sgn * 19, [0.5, 1.4], 0.05);
  }

  // Graceful curved cruiser stern transom
  const tPts: Vec3[][] = [];
  for (let j = 0; j <= 6; j++) {
    const v = j / 6;
    const pS = evalHull(0.002, v, -1), pP = evalHull(0.002, v, 1);
    tPts.push([0, 0.25, 0.5, 0.75, 1].map((f) => ({ x: lerp(pS.x, pP.x, f), y: pP.y, z: pP.z - (1 - Math.pow(f * 2 - 1, 2)) * 0.65 })));
  }
  b.addThickShellGrid(tPts, 0.24, () => true, (j) => (j < 2 ? hullDark : hullA), 'steel_frame_inner', rustO, false);

  // Main teak deck slab (trimmed cleanly inside sharp bow & curved stern!) + 3 cascading promenade tiers!
  const mainD = MeshBatcher.roundedSuperstructurePoly(5.25, 0.55, -LEN * 0.465, LEN * 0.465, 1.5, 1.2, 5);
  b.addExtrudedPoly(deckMat, mainD, 5.85, 6.22, false, true, true);
  // Tier 1: Long grand promenade deckhouse (z = -21..+16)
  const p1 = MeshBatcher.roundedSuperstructurePoly(4.95, 4.15, -20.5, 15.8, 2.2, 1.6, 5);
  b.addExtrudedPoly(superA, p1, 6.20, 9.15, true, true, true, deckMat, rustM);
  // Recessed dark colonnade promenade window band + vertical white pillar mullions!
  const p1W = MeshBatcher.roundedSuperstructurePoly(5.00, 4.20, -19.2, 15.2, 2.1, 1.5, 5);
  b.addExtrudedPoly('glass_dark', p1W, 7.15, 8.35, true, false, false);
  // Tier 2: Boat deck (z = -11.4..+13.4, with a clean open lido skylight atrium behind z = -11.4!)
  const p2 = MeshBatcher.roundedSuperstructurePoly(4.35, 3.65, -11.4, 13.4, 2.0, 0.8, 5);
  b.addExtrudedPoly(superA, p2, 9.15, 11.95, true, true, true, deckMat, rustM);
  // Aft lido atrium side & rear parapet decks flanking the open 4.2 × 4.4m breakable skylight hole!
  b.addBox(superA, 2.25, 2.80, 5.4, -3.22, 10.55, -14.1);
  b.addBox(superA, 2.25, 2.80, 5.4, 3.22, 10.55, -14.1);
  b.addBox(superA, 4.2, 2.80, 1.0, 0, 10.55, -16.3);
  b.addBox('interior_void', 4.1, 0.14, 4.3, 0, 9.18, -13.6);
  const p2W = MeshBatcher.roundedSuperstructurePoly(4.46, 3.76, -11.2, 12.8, 1.9, 0.7, 5);
  b.addExtrudedPoly('glass_dark', p2W, 10.05, 11.15, true, false, false);
  // Tier 3: Sun deck & rounded navigating bridgehouse (z = -11..+10.5)
  const p3 = MeshBatcher.roundedSuperstructurePoly(3.55, 2.95, -10.8, 10.2, 1.6, 1.3, 5);
  b.addExtrudedPoly(superA, p3, 11.95, 14.35, true, true, true, deckMat, superB);
  // Curved cantilevered white navigating bridge wings + wraparound visor
  b.addBox(superA, 11.2, 1.75, 2.85, 0, 15.2, 8.8);
  b.addBox('glass_dark', 11.28, 0.85, 2.92, 0, 15.38, 8.8);
  b.addBox(superB, 11.6, 0.20, 3.25, 0, 16.15, 8.85);

  for (const side of [-1, 1] as const) {
    // Promenade colonnade pillars breaking up the long glass band
    for (let z = -17; z <= 13; z += 2.6) {
      b.addBox(superA, 0.22, 1.35, 0.28, side * 4.92, 7.75, z);
      if (z >= -14 && z <= 11) b.addBox(superA, 0.20, 1.25, 0.24, side * 4.32, 10.6, z);
    }
    // Bridge wing knee brackets, nav lights & lifebuoys
    b.addTube(rustD, [v3(side * 3.1, 12.6, 8.8), v3(side * 5.2, 14.3, 8.8)], 0.13, 5);
    addNavLightBox(b, superB, v3(side * 5.55, 15.6, 10.2), side);
    for (const lz of [-12, 0, 10]) addLifebuoy(b, v3(side * 5.02, 9.7, lz), 'x', 0.28);
    // Stanchioned perimeter railings on every cascading promenade tier!
    addStanchionRailing(b, superB, [v3(side * 4.9, 9.18, -19.8), v3(side * 4.9, 9.18, 14.8)], 0.96, 1.85, 1010 + side * 7);
    addStanchionRailing(b, superB, [v3(side * 4.3, 11.98, -16.0), v3(side * 4.3, 11.98, 12.4)], 0.96, 1.85, 1020 + side * 7);
    addStanchionRailing(b, superB, [v3(side * 3.5, 14.38, -10.2), v3(side * 3.5, 14.38, 9.4)], 0.96, 1.85, 1030 + side * 7);
    // Exterior inclined staircases descending aft terraces!
    addInclinedStaircase(b, rustD, superB, v3(side * 3.6, 6.22, -23.2), v3(side * 3.6, 9.15, -20.2), 0.78);
    addInclinedStaircase(b, rustD, superB, v3(side * 3.1, 9.15, -19.4), v3(side * 3.1, 11.95, -16.6), 0.78);
    // 3 classic orange lifeboats per side (6 total!) in curved gravity davits — mix of stowed, dangling & empty!
    const modes: Array<'stowed' | 'dangling' | 'empty'> = side < 0 ? ['dangling', 'stowed', 'dangling'] : ['stowed', 'empty', 'stowed'];
    for (let li = 0; li < 3; li++) {
      b.pushTransform([side * 4.22, 11.98, -8.5 + li * 7.2]);
      addGravityDavitBoat(b, superB, 'iron_cast', 'lifeboat_orange', superB, rustM, side, 4.4, modes[li], 0.90);
      b.popMatrix();
    }
  }

  // Twin classic tall raked crimson-and-black oval steamer funnels with exhausts, louvers & guy wires!
  for (const fz of [2.6, -5.8]) {
    b.pushTransform([0, 14.32, fz]);
    addFunnelDetail(b, 'funnel_crimson', 'funnel_cap_black', 'interior_void', 1.15, 1.85, 6.8, 0.18);
    b.popMatrix();
    for (const side of [-1, 1] as const) {
      b.addTube('iron_cast', solveVerletRope(v3(side * 0.95, 19.6, fz - 0.9), v3(side * 3.35, 14.4, fz + 0.6), 1.022, 10), 0.022, 3);
    }
  }
  b.pushTransform([0, 14.35, -1.6]); addHvacUnit(b, superB, 'interior_void', 2.4, 0.85, 1.8); b.popMatrix();
  b.pushTransform([-2.2, 16.2, 8.8]); addSatcomRadome(b, superB, 0.56, 0.45); b.popMatrix();

  // Fore & aft tall raked classic steamer signal masts with sagging Marconi radio antenna wire between them!
  const fmTop = v3(0.35, 22.8, 17.8);
  const amTop = v3(-0.30, 21.4, -18.2);
  b.addTube(superA, [v3(0, 6.22, 19.2), fmTop], (t) => lerp(0.24, 0.06, t), 8, true, true);
  b.addTube(superA, [v3(0, 9.15, -18.8), amTop], (t) => lerp(0.22, 0.06, t), 8, true, true);
  b.addBox(superB, 3.8, 0.14, 0.16, 0.22, 19.8, 18.2); // yardarm spreader
  b.addCylinder(superA, 0.58, 0.46, 0.62, 10, 0.16, 16.2, 18.6); // crow's nest
  b.addTube('iron_cast', solveVerletRope(fmTop, amTop, 1.032, 22), 0.024, 4);
  b.addTube('iron_cast', solveVerletRope(fmTop, v3(0, 7.6, 26.8), 1.022, 16), 0.024, 4);
  b.addTube('iron_cast', solveVerletRope(amTop, v3(0, 7.0, -25.8), 1.022, 14), 0.022, 4);

  // Foredeck windlass & bollards
  b.pushTransform([0, 6.22, 22.6]); addAnchorWindlass(b, 'iron_cast', rustD, 1.0); b.popMatrix();
  for (const side of [-1, 1] as const) {
    b.pushTransform([side * 2.4, 6.22, 23.6]); addBollard(b, 'iron_rusted', 0.9); b.popMatrix();
  }

  if (isO) addModernFouling(b, evalHull, 10400, 20);

  const root = new THREE.Group();
  root.name = shipName;
  root.add(b.build('Liner_HullAndSuper', mats));

  // Breakable cracked glass promenade atrium skylight on the aft terraced lido deck!
  const breakGap = createBreakableDeckGap(
    mats, `liner_atrium_${variant}`, shipName,
    v3(0, 12.06, -13.6), 4.2, 4.4, 'glass-atrium', variant, 10500 + damage.seed
  );
  root.add(breakGap);

  root.userData.tunnelPortal = {
    id: `liner_tunnel_${variant}`,
    ship: shipName,
    kind: 'tunnel',
    entry: [MAX_HB + 3.6, 0.72, tunZ],
    center: [0, 0.72, tunZ],
    exit: [-(MAX_HB + 3.6), 0.72, tunZ],
    width: tun.ru * LEN * 1.75,
    height: 5.2,
  };
  return root;
}

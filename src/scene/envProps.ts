import * as THREE from 'three';
import { MeshBatcher, catenaryPoints, v3 } from './geom';
import type { MaterialKey } from './materials';
import { createRng, lerp, noise2D } from './rng';

/* ============================================================================
 * 1. SHARED AIRCRAFT CRASH DEBRIS
 * ============================================================================ */

/** Adds scattered twisted curved aluminum skin panels, bent beams, & crates around a wreck. */
export function addCrashDebris(
  b: MeshBatcher,
  cx: number,
  cz: number,
  yAt: (x: number, z: number) => number,
  radius: number,
  count: number,
  seed: number,
  skinMat: MaterialKey = 'air_white_dirty',
  metalMat: MaterialKey = 'air_alu_dull'
): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = radius * (0.25 + rng() * 0.75);
    const x = cx + Math.cos(a) * d;
    const z = cz + Math.sin(a) * d;
    const y = yAt(x, z);
    const kind = rng();
    if (kind < 0.55) {
      // Curved bent aluminum fuselage skin panel
      const len = lerp(0.9, 2.8, rng());
      const wid = lerp(0.6, 1.8, rng());
      b.pushTransform([x, y + 0.14, z], [(rng() - 0.5) * 0.55, rng() * Math.PI * 2, (rng() - 0.5) * 0.45]);
      const pts = [v3(-len * 0.5, 0, 0), v3(0, lerp(0.08, 0.36, rng()), 0), v3(len * 0.5, -0.06, 0)];
      b.addCurvedBeam(rng() < 0.55 ? skinMat : metalMat, pts, wid, 0.055, [v3(0, 1, 0), v3(0, 1, 0), v3(0, 1, 0)]);
      b.popMatrix();
    } else if (kind < 0.85) {
      // Bent structural aluminum spar/strut bar
      const len = lerp(1.2, 3.6, rng());
      b.pushTransform([x, y + 0.10, z], [(rng() - 0.5) * 0.28, rng() * Math.PI * 2, (rng() - 0.5) * 0.28]);
      b.addTube(metalMat, [v3(-len * 0.5, 0, 0), v3(0, lerp(-0.15, 0.28, rng()), 0.15), v3(len * 0.5, 0.05, -0.1)], 0.048, 4);
      b.popMatrix();
    } else {
      // Crushed cargo crate / suitcase
      b.pushTransform([x, y + 0.28, z], [(rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25]);
      b.addBox(rng() < 0.5 ? 'air_ochre' : 'air_navy', lerp(0.6, 1.1, rng()), lerp(0.35, 0.65, rng()), lerp(0.5, 0.9, rng()));
      b.popMatrix();
    }
  }
}

/* ============================================================================
 * 2. JUNGLE & GRASSLAND BIOME PROPS (Refs 1 & 6)
 * ============================================================================ */

/** Curved sweeping tropical palm tree with ringed trunk & arching tapered frond blades. */
export function addPalmTree(b: MeshBatcher, base: THREE.Vector3, height: number, leanYaw: number, seed: number): void {
  const rng = createRng(seed);
  const lean = height * lerp(0.16, 0.34, rng());
  const dx = Math.cos(leanYaw);
  const dz = Math.sin(leanYaw);
  const p0 = base.clone();
  const p1 = base.clone().add(v3(dx * lean * 0.35, height * 0.42, dz * lean * 0.35));
  const p2 = base.clone().add(v3(dx * lean * 0.78, height * 0.78, dz * lean * 0.78));
  const top = base.clone().add(v3(dx * lean, height, dz * lean));
  b.addTube('jungle_bark', [p0, p1, p2, top], (t) => lerp(height * 0.036, height * 0.015, t), 6, true, true);

  // Crownshaft & 8 arching feathered frond blades
  const fronds = 8;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + (rng() - 0.5) * 0.32;
    const flen = height * lerp(0.28, 0.42, rng());
    const rise = flen * lerp(0.22, 0.48, rng());
    const droop = flen * lerp(0.34, 0.62, rng());
    const fx = Math.cos(a);
    const fz = Math.sin(a);
    const mat: MaterialKey = i % 3 === 0 ? 'jungle_leaf_bright' : i % 3 === 1 ? 'jungle_leaf_mid' : 'jungle_leaf_dark';
    const segs = 4;
    let prevL = top.clone();
    let prevR = top.clone();
    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const dist = flen * t;
      const y = rise * Math.sin(t * Math.PI * 0.72) - droop * t * t;
      const w = flen * 0.14 * Math.sin(t * Math.PI) * (1 - 0.2 * t);
      const mid = top.clone().add(v3(fx * dist, y, fz * dist));
      const px = -fz * w;
      const pz = fx * w;
      const curL = mid.clone().add(v3(px, -w * 0.18, pz));
      const curR = mid.clone().add(v3(-px, -w * 0.18, -pz));
      b.addFlatQuad(mat, prevL, prevR, curR, curL);
      prevL = curL;
      prevR = curR;
    }
  }
}

/** Buttressed rainforest canopy tree with twisted limbs & organically displaced layered foliage crowns. */
export function addTropicalTree(b: MeshBatcher, base: THREE.Vector3, height: number, seed: number): void {
  const rng = createRng(seed);
  const top = base.clone().add(v3((rng() - 0.5) * height * 0.18, height * 0.68, (rng() - 0.5) * height * 0.18));
  const mid = base.clone().lerp(top, 0.5).add(v3((rng() - 0.5) * height * 0.12, 0, (rng() - 0.5) * height * 0.12));
  const trunkR = height * lerp(0.048, 0.068, rng());
  b.addTube('jungle_bark', [base.clone().add(v3(0, -0.4, 0)), mid, top], (t) => lerp(trunkR * 1.45, trunkR * 0.52, t), 7, false, true);

  // 3 flared buttress roots
  for (let r = 0; r < 3; r++) {
    const a = (r / 3) * Math.PI * 2 + rng() * 0.5;
    b.addTube(
      'jungle_bark',
      [base.clone().add(v3(0, trunkR * 2.4, 0)), base.clone().add(v3(Math.cos(a) * trunkR * 2.6, -0.35, Math.sin(a) * trunkR * 2.6))],
      (t) => lerp(trunkR * 0.55, trunkR * 0.22, t),
      4
    );
  }

  // 6 forked upper branches + dense layered organic faceted foliage tufts (never smooth balloon blobs!)
  const mats: MaterialKey[] = ['jungle_leaf_dark', 'jungle_leaf_mid', 'jungle_leaf_bright'];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.55;
    const reach = height * lerp(0.20, 0.36, rng());
    const tip = top.clone().add(v3(Math.cos(a) * reach, height * lerp(0.10, 0.30, rng()), Math.sin(a) * reach));
    b.addTube('jungle_bark', [top.clone(), tip.clone()], (t) => lerp(trunkR * 0.44, trunkR * 0.14, t), 5);
    // 2 flat-fanned layered sub-crowns per branch + crisp jagged displacement (low segs = faceted AAA flat-PBR!)
    for (let k = 0; k < 2; k++) {
      const cr = height * lerp(0.11, 0.19, rng()) * (k === 0 ? 1.0 : 0.78);
      const ox = tip.x + (k === 0 ? 0 : (rng() - 0.5) * cr * 1.3);
      const oy = tip.y + k * cr * 0.42;
      const oz = tip.z + (k === 0 ? 0 : (rng() - 0.5) * cr * 1.3);
      b.pushTransform([ox, oy, oz]);
      b.addRock(
        mats[(i + k + Math.floor(rng() * 3)) % 3],
        cr,
        cr * 0.38,
        cr * lerp(0.75, 1.25, rng()),
        (nx, ny, nz) => 0.85 + Math.abs(noise2D(nx * 3.4 + i * 3.1 + k * 7, nz * 3.4 + ny * 2.3, seed + i * 17)) * 0.55,
        6,
        4
      );
      b.popMatrix();
    }
  }
  // Crown apex layered tuft
  const ar = height * 0.17;
  b.pushTransform([top.x, top.y + height * 0.28, top.z]);
  b.addRock(
    'jungle_leaf_bright',
    ar,
    ar * 0.40,
    ar * 0.92,
    (nx, ny, nz) => 0.85 + Math.abs(noise2D(nx * 3.2, nz * 3.2 + ny, seed + 99)) * 0.52,
    6,
    4
  );
  b.popMatrix();
}

/** Cluster of arching tropical fern fronds (Ref 6 foreground). */
export function addFernCluster(b: MeshBatcher, base: THREE.Vector3, scale: number, seed: number): void {
  const rng = createRng(seed);
  const blades = 7;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    const len = scale * lerp(0.8, 1.45, rng());
    const fx = Math.cos(a);
    const fz = Math.sin(a);
    const mat: MaterialKey = i % 2 === 0 ? 'jungle_leaf_bright' : 'jungle_leaf_mid';
    const p1 = base.clone().add(v3(fx * len * 0.5, len * 0.48, fz * len * 0.5));
    const p2 = base.clone().add(v3(fx * len, len * 0.14, fz * len));
    const w = len * 0.18;
    b.addFlatTri(mat, base.clone(), p1.clone().add(v3(-fz * w, 0, fx * w)), p2);
    b.addFlatTri(mat, base.clone(), p2, p1.clone().add(v3(fz * w, 0, -fx * w)));
  }
}

/** Tall waving reed / dry grass clump (Ref 1 DC-3 & Ref 6 riverbank). */
export function addReedPatch(
  b: MeshBatcher,
  base: THREE.Vector3,
  radius: number,
  height: number,
  count: number,
  mat: MaterialKey,
  seed: number
): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * radius;
    const x = base.x + Math.cos(a) * d;
    const z = base.z + Math.sin(a) * d;
    const h = height * lerp(0.45, 1.18, rng());
    const lx = (rng() - 0.5) * h * 0.72;
    const lz = (rng() - 0.5) * h * 0.72;
    const w = 0.032 + rng() * 0.026;
    const mid = v3(x + lx * 0.42, base.y + h * 0.58, z + lz * 0.42);
    const tip = v3(x + lx, base.y + h * 0.92, z + lz);
    b.addFlatQuad(
      mat,
      v3(x - w, base.y - 0.08, z),
      v3(x + w, base.y - 0.08, z + w * 0.4),
      mid.clone().add(v3(w * 0.45, 0, w * 0.2)),
      mid.clone().add(v3(-w * 0.45, 0, 0))
    );
    b.addFlatTri(mat, mid.clone().add(v3(-w * 0.45, 0, 0)), mid.clone().add(v3(w * 0.45, 0, w * 0.2)), tip);
  }
}

/** Draping catenary mossy jungle vines between two world points (Ref 6). */
export function addHangingVine(b: MeshBatcher, a: THREE.Vector3, c: THREE.Vector3, sag: number, r = 0.032): void {
  b.addTube('jungle_vine', catenaryPoints(a, c, sag, 7), r, 4, true, true);
}

/* ============================================================================
 * 3. ARCTIC AIRFIELD BIOME PROPS (Ref 5)
 * ============================================================================ */

/** Weathered curved arched steel Quonset aircraft hangar with exposed broken front ribs. */
export function addQuonsetHangar(b: MeshBatcher, pos: THREE.Vector3, yaw: number, w: number, h: number, len: number): void {
  b.pushTransform([pos.x, pos.y, pos.z], [0, yaw, 0]);
  const rings = 5;
  const segs = 12;
  const archPts: THREE.Vector3[][] = [];
  for (let i = 0; i <= rings; i++) {
    const z = lerp(-len * 0.5, len * 0.5, i / rings);
    const row: THREE.Vector3[] = [];
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI;
      row.push(v3(Math.cos(a) * w * 0.5, Math.sin(a) * h, z));
    }
    archPts.push(row);
  }
  b.addThickShellGrid(
    archPts,
    0.18,
    (i, j) => !(i === rings - 1 && j >= 4 && j <= 7), // collapsed roof bay cutout!
    () => 'arctic_hangar',
    'air_alu_dark',
    'steel_rust_mid',
    false,
    { u0: true, u1: true, v0: false, v1: false }
  );
  // Exposed curved steel arch ribs & snow drift cap on roof
  for (let i = 0; i <= rings; i++) {
    b.addTube('air_alu_dark', archPts[i], 0.14, 5);
  }
  // Half-open rear wall
  b.addBox('arctic_hangar', w * 0.96, h * 0.55, 0.25, 0, h * 0.27, -len * 0.49);
  b.popMatrix();
}

/** Arctic airfield air-traffic control tower with canted glass cab & radar mast (Ref 5 right edge!). */
export function addAtcTower(b: MeshBatcher, pos: THREE.Vector3, yaw: number, height: number): void {
  b.pushTransform([pos.x, pos.y, pos.z], [0, yaw, 0]);
  // Tapered concrete shaft + buttress fins
  b.addCylinder('city_concrete', 1.85, 2.85, height * 0.78, 8, 0, height * 0.39, 0);
  // Support collar & catwalk gallery ring
  b.addCylinder('city_concrete_dark', 3.45, 2.15, 1.35, 8, 0, height * 0.78, 0);
  b.addCylinder('arctic_snow', 3.55, 3.55, 0.18, 8, 0, height * 0.815, 0);
  // Iconic outward-canted octagonal glass control cab
  b.addCylinder('glass_dark', 3.75, 3.15, 2.35, 8, 0, height * 0.88, 0);
  // Overhanging snow-dusted roof & radar mast
  b.addCylinder('city_concrete_dark', 4.15, 4.05, 0.45, 8, 0, height * 0.955, 0);
  b.addCylinder('arctic_snow', 4.05, 4.05, 0.18, 8, 0, height * 0.972, 0);
  b.addCylinder('air_alu_dark', 0.18, 0.28, 4.2, 6, 0, height + 1.8, 0);
  b.addBox('air_white_dirty', 3.6, 0.48, 0.32, 0, height + 3.6, 0); // rotating radar bar
  b.popMatrix();
}

/** Glowing warm crash-site campfire / engine-ember mound (Ref 5!). */
export function addEmberPile(b: MeshBatcher, pos: THREE.Vector3, r = 1.4): void {
  b.pushTransform([pos.x, pos.y, pos.z]);
  b.addSphere('fire_ember', r * 0.85, 8, 6, 0, r * 0.26, 0, 1.35, 0.62, 1.25);
  b.addSphere('cone_orange', r * 0.48, 7, 5, 0, r * 0.42, 0, 1.1, 0.55, 1.0);
  b.addSphere('air_scorch', r * 1.18, 8, 5, 0, r * 0.08, 0, 1.45, 0.22, 1.35);
  b.popMatrix();
}

/** Orange safety traffic cone (Refs 4 & 5!). */
export function addTrafficCone(b: MeshBatcher, pos: THREE.Vector3, tipped = false): void {
  b.pushTransform([pos.x, pos.y + (tipped ? 0.18 : 0.36), pos.z], [tipped ? Math.PI * 0.48 : 0, 0.6, 0]);
  b.addBox('rubber_black', 0.42, 0.06, 0.42, 0, -0.34, 0);
  b.addCylinder('cone_orange', 0.04, 0.16, 0.68, 8);
  b.addCylinder('air_white', 0.09, 0.115, 0.14, 8, 0, 0.06, 0);
  b.popMatrix();
}

/* ============================================================================
 * 4. RUINED CITY BIOME PROPS (Ref 4)
 * ============================================================================ */

/** Classic weathered mid-rise / skyscraper facade building with recessed windows, cornices, & blade sign. */
export function addRuinedBuilding(
  b: MeshBatcher,
  cx: number,
  cz: number,
  w: number,
  d: number,
  h: number,
  wallMat: MaterialKey,
  facingX: 1 | -1,
  seed: number,
  opts: { sign?: boolean; waterTower?: boolean; ruinedTop?: boolean } = {}
): void {
  const rng = createRng(seed);
  // Main structural stone/brick mass
  b.addBox(wallMat, w, h, d, cx, h * 0.5 - 0.5, cz);
  // Ground-floor dark stone plinth & recessed storefront bays facing the avenue
  const faceX = cx + facingX * (w * 0.5);
  b.addBox('city_concrete_dark', w + 0.35, 0.72, d + 0.35, cx, 5.2, cz); // storefront cornice
  b.addBox('city_concrete_dark', w + 0.75, 0.95, d + 0.75, cx, h - 0.6, cz); // roof cornice
  // Intermediate string-course belt ledges
  for (let ly = 11.5; ly < h - 3.5; ly += 8.2) {
    b.addBox('city_concrete_dark', w + 0.28, 0.38, d + 0.28, cx, ly, cz);
  }
  // Storefront arched/dark window bays
  const bays = Math.max(2, Math.floor(d / 3.8));
  for (let i = 0; i < bays; i++) {
    const bz = lerp(cz - d * 0.40, cz + d * 0.40, (i + 0.5) / bays);
    b.addBox('interior_void', 0.16, 3.6, 2.35, faceX + facingX * 0.04, 2.2, bz);
    // Dark weathered awning
    b.pushTransform([faceX + facingX * 0.62, 4.15, bz], [0, 0, facingX * -0.35]);
    b.addBox('city_sign_navy', 1.15, 0.12, 2.65);
    b.popMatrix();
  }
  // Upper-floor recessed window grid along the avenue-facing facade (and side ends!)
  const floors = Math.max(2, Math.floor((h - 6.8) / 3.4));
  const cols = Math.max(3, Math.floor(d / 2.9));
  for (let f = 0; f < floors; f++) {
    const wy = 7.4 + f * 3.4;
    for (let c = 0; c < cols; c++) {
      if (rng() < 0.08) continue; // boarded/missing window variation
      const wz = lerp(cz - d * 0.42, cz + d * 0.42, (c + 0.5) / cols);
      b.addBox(rng() < 0.65 ? 'interior_void' : 'city_glass_tower', 0.12, 1.95, 1.35, faceX + facingX * 0.04, wy, wz);
      // Stone window sill
      b.addBox('city_concrete', 0.28, 0.16, 1.58, faceX + facingX * 0.10, wy - 1.02, wz);
    }
  }
  // Side-end windows on visible near Z faces
  for (const sgnZ of [-1, 1] as const) {
    const fz = cz + sgnZ * (d * 0.5);
    const sCols = Math.max(2, Math.floor(w / 3.2));
    for (let f = 0; f < floors; f++) {
      const wy = 7.4 + f * 3.4;
      for (let c = 0; c < sCols; c++) {
        const wx = lerp(cx - w * 0.36, cx + w * 0.36, (c + 0.5) / sCols);
        b.addBox('city_glass_tower', 1.35, 1.95, 0.12, wx, wy, fz + sgnZ * 0.04);
      }
    }
  }
  // Iconic tall vertical hanging navy hotel blade sign (Ref 4!)
  if (opts.sign) {
    const sz = cz + (rng() - 0.5) * d * 0.35;
    b.addBox('city_sign_navy', 1.65, 9.8, 0.26, faceX + facingX * 1.15, 14.5, sz);
    b.addBox('city_stripe_white', 0.95, 7.6, 0.30, faceX + facingX * 1.15, 14.5, sz);
    b.addBox('city_sign_navy', 0.72, 7.2, 0.34, faceX + facingX * 1.15, 14.5, sz);
  }
  // Rooftop HVAC box or classic wooden water tower
  if (opts.waterTower) {
    const tx = cx + (rng() - 0.5) * w * 0.3;
    const tz = cz + (rng() - 0.5) * d * 0.3;
    for (const [lx, lz] of [[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]) {
      b.addCylinder('iron_rusted', 0.12, 0.14, 3.2, 5, tx + lx, h + 1.4, tz + lz);
    }
    b.addCylinder('oak_dark', 1.55, 1.62, 3.2, 10, tx, h + 4.4, tz);
    b.addCylinder('city_concrete_dark', 0.08, 1.75, 1.45, 10, tx, h + 6.7, tz);
  } else {
    b.addBox('city_concrete', w * 0.35, 1.8, d * 0.28, cx, h + 0.6, cz);
  }
  // Jagged blast-ruined concrete parapet chunks on roof
  if (opts.ruinedTop) {
    for (let k = 0; k < 5; k++) {
      b.pushTransform([cx + (rng() - 0.5) * w * 0.75, h + 0.55, cz + (rng() - 0.5) * d * 0.75], [0, rng() * 3, (rng() - 0.5) * 0.4]);
      b.addBox('city_concrete_dark', lerp(1.5, 3.8, rng()), lerp(1.2, 2.9, rng()), 0.55);
      b.popMatrix();
    }
  }
}

/** Slender cast-iron gooseneck streetlamp (optionally bent from crash!). */
export function addStreetLamp(b: MeshBatcher, pos: THREE.Vector3, facingX: 1 | -1, bent = false): void {
  b.pushTransform([pos.x, pos.y, pos.z], [bent ? 0.22 : 0, 0, bent ? facingX * 0.38 : 0]);
  b.addCylinder('air_prop_black', 0.18, 0.26, 0.75, 8, 0, 0.35, 0);
  b.addTube(
    'air_prop_black',
    [v3(0, 0.65, 0), v3(0, 6.2, 0), v3(facingX * 0.65, 7.15, 0), v3(facingX * 1.65, 6.95, 0)],
    (t) => lerp(0.11, 0.045, t),
    6
  );
  b.addBox('city_concrete', 0.52, 0.18, 0.28, facingX * 1.72, 6.88, 0);
  b.popMatrix();
}

/** Smooth sculpted curved burnt-out sedan husk (zero blocky shapes! Ref 4 right foreground). */
export function addBurntCar(b: MeshBatcher, pos: THREE.Vector3, yaw: number): void {
  b.pushTransform([pos.x, pos.y, pos.z], [0, yaw, 0]);
  // Sculpted side-profile extruded chassis (polyXZ = [height, z], rotated +90° Z -> (-w, h, z))
  const poly: Array<[number, number]> = [
    [0.36, -2.15], [0.36, 2.15], [0.72, 2.18], [0.88, 1.92],
    [0.96, 0.95], [1.42, 0.42], [1.42, -0.82], [0.96, -1.38],
    [0.88, -2.08], [0.68, -2.18],
  ];
  b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5]);
  b.addExtrudedPoly('city_car_burnt', poly, -0.88, 0.88, false, true, true);
  b.popMatrix();
  // Dark shattered cabin windows
  b.addBox('interior_void', 1.80, 0.38, 1.25, 0, 1.18, -0.22);
  // 4 tires
  for (const [wx, wz] of [[-0.86, 1.32], [0.86, 1.32], [-0.86, -1.28], [0.86, -1.28]]) {
    b.pushTransform([wx, 0.34, wz], [0, 0, Math.PI * 0.5]);
    b.addCylinder('rubber_black', 0.34, 0.34, 0.22, 10);
    b.addCylinder('iron_rusted', 0.17, 0.17, 0.24, 8);
    b.popMatrix();
  }
  b.popMatrix();
}

/** Buckled broken concrete/asphalt slabs & rubble chunks (Ref 4 foreground!). */
export function addAsphaltRubble(b: MeshBatcher, cx: number, cz: number, rx: number, rz: number, count: number, seed: number): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const x = cx + (rng() - 0.5) * rx * 2;
    const z = cz + (rng() - 0.5) * rz * 2;
    const sx = lerp(0.55, 2.45, rng());
    const sz = lerp(0.45, 2.15, rng());
    const tilt = lerp(0.05, 0.42, rng());
    b.pushTransform([x, tilt * 0.38, z], [(rng() - 0.5) * tilt, rng() * Math.PI * 2, (rng() - 0.5) * tilt]);
    b.addBox(rng() < 0.55 ? 'city_asphalt' : 'city_concrete_dark', sx, lerp(0.14, 0.34, rng()), sz);
    b.popMatrix();
  }
}

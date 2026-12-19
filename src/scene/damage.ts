import * as THREE from 'three';
import { MeshBatcher, v3, type Vec3 } from './geom';
import type { MaterialKey, MaterialLibrary } from './materials';
import { clamp, createRng, lerp, noise2D } from './rng';
import type { DamageConfig, EnvironmentVariant } from './types';

export type HullEvaluator = (u: number, v: number, side: 1 | -1) => Vec3;

export interface DamageZone {
  u: number;
  v: number;
  ru: number;
  rv: number;
  /** +1 port only, -1 starboard only, 0 cuts BOTH flanks for a drive-through race tunnel! */
  side: 1 | -1 | 0;
  seed: number;
  /** Jaggedness amplitude along the rim contour. */
  jag: number;
  /** Guaranteed unobstructed player drive-through breach tunnel. */
  isTunnel?: boolean;
}

export interface TunnelSpec {
  u: number;
  v: number;
  ru: number;
  rv: number;
  /** Max allowed longitudinal jitter when re-rolling damage seed (keeps away from masts/bridges). */
  uJitter?: number;
}

/** Simple deterministic string hash for per-ship sub-seeds. */
export function hashShipSeed(shipId: string, baseSeed: number): number {
  let h = (baseSeed * 2654435761) >>> 0;
  for (let i = 0; i < shipId.length; i++) {
    h = Math.imul(h ^ shipId.charCodeAt(i), 2246822519) >>> 0;
  }
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * Generates true seed-driven procedural breach zones for a ship, optionally guaranteeing
 * a clean unobstructed port-to-starboard drive-through racing tunnel (`side: 0`).
 */
export function generateShipDamage(
  shipId: string,
  cfg: DamageConfig,
  tunnel?: TunnelSpec,
  extraCount = 3,
  extraUBounds: [number, number] = [0.16, 0.84],
  extraVBounds: [number, number] = [0.42, 0.82],
  sizeScale = 1.0
): DamageZone[] {
  const sSeed = hashShipSeed(shipId, cfg.seed);
  const rng = createRng(sSeed);
  const sev = clamp(cfg.severity, 0.35, 1.75);
  const zones: DamageZone[] = [];

  if (tunnel) {
    const uj = (rng() - 0.5) * 2 * (tunnel.uJitter ?? 0.015);
    const tunScale = lerp(0.92, 1.18, clamp((sev - 0.4) / 1.2, 0, 1));
    zones.push({
      u: clamp(tunnel.u + uj, 0.14, 0.86),
      v: tunnel.v,
      ru: tunnel.ru * tunScale,
      rv: tunnel.rv * tunScale,
      side: 0, // cleanly pierces BOTH port & starboard flanks!
      seed: Math.floor(rng() * 10000),
      jag: 0.24,
      isTunnel: true,
    });
  }

  const count = Math.max(1, Math.round(extraCount * lerp(0.55, 1.25, clamp((sev - 0.35) / 1.0, 0, 1))));
  for (let i = 0; i < count; i++) {
    const u = lerp(extraUBounds[0], extraUBounds[1], rng());
    const v = lerp(Math.max(0.46, extraVBounds[0]), extraVBounds[1], rng());
    const side: 1 | -1 = rng() < 0.5 ? -1 : 1;
    const ru = lerp(0.036, 0.068, rng()) * sizeScale * Math.sqrt(sev);
    const rv = lerp(0.11, 0.21, rng()) * sizeScale * Math.sqrt(sev);
    zones.push({
      u,
      v,
      ru,
      rv,
      side,
      seed: Math.floor(rng() * 10000),
      jag: lerp(0.20, 0.32, rng()),
      isTunnel: false,
    });
  }

  return zones;
}

/**
 * Smooth multi-octave warped signed distance field for procedural hull breaches.
 * Returns `< 0` strictly inside the torn breach opening, `0` on the jagged rim, `> 0` intact.
 */
export function evalDamageSDF(
  u: number,
  v: number,
  side: 1 | -1,
  zones: readonly DamageZone[]
): number {
  let minSdf = 999;
  for (const z of zones) {
    if (z.side !== 0 && z.side !== side) continue;
    const du = (u - z.u) / z.ru;
    const dv = (v - z.v) / z.rv;
    const base = Math.hypot(du, dv);
    // Cheap early reject far from zone
    if (base > 2.2) {
      if (base - 1.0 < minSdf) minSdf = base - 1.0;
      continue;
    }
    const ang = Math.atan2(dv, du);
    // 3-octave organic jagged fracture rim (polar + surface noise so petals feel blasted!)
    const n1 = noise2D(Math.cos(ang) * 2.4 + side * 0.7, Math.sin(ang) * 2.4, z.seed);
    const n2 = noise2D(u * 28 + side * 3.1, v * 16, z.seed + 37) * 0.55;
    const n3 = Math.abs(noise2D(u * 54, v * 32, z.seed + 91)) * 0.30;
    // Keep the bottom floor of drive-through tunnels flatter so racers roll cleanly inside
    const floorFlat = z.isTunnel && dv < -0.55 ? 0.35 : 1.0;
    const warp = (n1 * 0.55 + n2 + n3 - 0.15) * z.jag * floorFlat;
    const sdf = base + warp - 1.0;
    if (sdf < minSdf) minSdf = sdf;
  }
  return minSdf;
}

/**
 * Checks if a given longitudinal fraction `u` lies inside the clear core of any
 * drive-through racing tunnel zone (so internal ribs, bulkheads, boilers, and
 * ring-frames are automatically carved cleanly out of the player's racing path!).
 */
export function inRaceTunnelCore(
  u: number,
  zones: readonly DamageZone[],
  padFrac = 0.88
): boolean {
  for (const z of zones) {
    if (!z.isTunnel) continue;
    if (Math.abs(u - z.u) < z.ru * padFrac) return true;
  }
  return false;
}

/**
 * Builds true 3D curved/curled jagged torn-steel hull petals peeling outward & inward
 * around every procedural breach contour (zero blocky triangles!).
 * Around drive-through tunnels, petals peel outward to form a dramatic jagged archway
 * that visually frames the racing corridor without intruding into player clearance.
 */
export function addCurledSteelPetals(
  b: MeshBatcher,
  evalHull: HullEvaluator,
  zones: readonly DamageZone[],
  matOuter: MaterialKey,
  matInner: MaterialKey,
  matRust: MaterialKey,
  severity = 1.0
): void {
  const sev = clamp(severity, 0.4, 1.7);
  for (const z of zones) {
    const sides: Array<1 | -1> = z.side === 0 ? [-1, 1] : [z.side];
    const count = Math.round((z.isTunnel ? 16 : 11) * lerp(0.75, 1.25, clamp((sev - 0.4) / 1.2, 0, 1)));
    for (const side of sides) {
      const rng = createRng(z.seed + (side > 0 ? 503 : 991));
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + (rng() - 0.5) * 0.24;
        // Keep the bottom driving threshold of race tunnels clear of protruding floor spikes!
        if (z.isTunnel && Math.sin(ang) < -0.58) continue;

        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        // March radially outward to snap each petal's root strictly onto the exact SOLID SDF rim (never floating!)
        let rad = 0.62;
        let u0 = z.u;
        let v0 = z.v;
        let found = false;
        for (let step = 0; step <= 26; step++) {
          const r = 0.62 + step * 0.038;
          const ut = z.u + ca * z.ru * r;
          const vt = z.v + sa * z.rv * r;
          if (ut < 0.04 || ut > 0.96 || vt < 0.16 || vt > 0.90) break;
          if (evalDamageSDF(ut, vt, side, zones) >= 0.09) {
            rad = r;
            u0 = ut;
            v0 = vt;
            found = true;
            break;
          }
        }
        if (!found || rad > 1.55) continue;

        const p0 = evalHull(u0, v0, side);
        const pu = evalHull(clamp(u0 + 0.006, 0, 1), v0, side);
        const pv = evalHull(u0, clamp(v0 + 0.012, 0, 1), side);
        const tu = v3(pu.x - p0.x, pu.y - p0.y, pu.z - p0.z).normalize();
        const tv = v3(pv.x - p0.x, pv.y - p0.y, pv.z - p0.z).normalize();
        // Outward hull surface normal
        const outN = new THREE.Vector3().crossVectors(tu, tv);
        if (outN.x * side < 0) outN.negate();
        outN.normalize();

        // Inward-toward-hole tangent along hull surface, curling outward as it peels back!
        const inHole = tu.clone().multiplyScalar(-ca).addScaledVector(tv, -sa).normalize();
        const tanPerp = new THREE.Vector3().crossVectors(outN, inHole).normalize();

        const petalLen = lerp(0.42, 0.92, rng()) * Math.sqrt(sev);
        const baseW = lerp(0.36, 0.68, rng());
        const peelSign = z.isTunnel ? 1 : (rng() < 0.80 ? 1 : -1); // tunnels always flare outward!
        const curlAmt = lerp(0.30, 0.68, rng()) * peelSign;
        const twist = (rng() - 0.5) * 0.25;

        // 4 curved cross-sections tapering to a jagged split torn tip!
        const segs = 3;
        const grid: Vec3[][] = [];
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const distAlong = petalLen * t * (1 - 0.28 * t * Math.abs(curlAmt));
          const distOut = petalLen * Math.pow(t, 1.45) * curlAmt;
          const hw = baseW * 0.5 * Math.pow(1 - t * 0.92, 0.82);
          const center = v3(p0.x, p0.y, p0.z)
            .addScaledVector(inHole, distAlong * (z.isTunnel ? 0.35 : 0.72))
            .addScaledVector(outN, distOut);
          const row: Vec3[] = [];
          for (let j = 0; j <= 2; j++) {
            const f = j - 1; // -1, 0, +1
            const cup = (1 - f * f) * 0.08 * t; // slight curved sheet-metal cupping!
            row.push({
              x: center.x + tanPerp.x * (f * hw) + outN.x * (cup + f * twist * t * hw),
              y: center.y + tanPerp.y * (f * hw) + outN.y * (cup + f * twist * t * hw),
              z: center.z + tanPerp.z * (f * hw) + outN.z * (cup + f * twist * t * hw),
            });
          }
          grid.push(row);
        }
        const mOut = rng() < 0.55 ? matRust : matOuter;
        b.addThickShellGrid(
          grid,
          0.048,
          () => true,
          () => mOut,
          matInner,
          matRust,
          false
        );
      }
    }
  }
}

/**
 * Adds a procedural snapped-rebar / torn deck-beam fracture stub flanking a tunnel edge.
 */
export function addFractureSplinters(
  b: MeshBatcher,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  mat: MaterialKey,
  count: number,
  seed: number,
  lenRange: [number, number] = [0.6, 1.8],
  radius = 0.055
): void {
  const rng = createRng(seed);
  const d = dir.clone().normalize();
  const ref = Math.abs(d.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(d, ref).normalize();
  const v = new THREE.Vector3().crossVectors(d, u).normalize();
  for (let i = 0; i < count; i++) {
    const offU = (rng() - 0.5) * 1.1;
    const offV = (rng() - 0.5) * 1.1;
    const len = lerp(lenRange[0], lenRange[1], rng());
    const bend = (rng() - 0.5) * 0.55;
    const p0 = origin.clone().addScaledVector(u, offU).addScaledVector(v, offV);
    const p1 = p0.clone().addScaledVector(d, len * 0.55).addScaledVector(u, bend * 0.35);
    const p2 = p0.clone().addScaledVector(d, len).addScaledVector(u, bend).add(v3(0, -Math.abs(bend) * 0.4, 0));
    b.addTube(mat, [p0, p1, p2], (t) => lerp(radius, radius * 0.22, t), 4, true, true);
  }
}

/**
 * Builds an independent, named glTF node `Breakable_DeckGap_<id>` filled with
 * 7–10 pre-fractured cracked sagging planks, rusted steel grate bars, or skylight
 * panels spanning an open deck hole.
 * - Players can race over it and smash straight through into the hull/hold below.
 * - In the viewer, `RaceController` animates every individual shard blasting & tumbling apart.
 * - In UE5/Unity/Godot, attach a trigger/destruction component directly to `Breakable_DeckGap_<id>`.
 */
export function createBreakableDeckGap(
  mats: MaterialLibrary,
  id: string,
  shipName: string,
  center: THREE.Vector3,
  width: number,
  length: number,
  style: 'steel-grate' | 'wood-planks' | 'glass-atrium',
  variant: EnvironmentVariant,
  seed: number
): THREE.Group {
  const rng = createRng(seed);
  const group = new THREE.Group();
  group.name = `Breakable_DeckGap_${id}`;
  group.position.copy(center);
  group.userData.breakableGap = {
    id,
    ship: shipName,
    style,
    size: [width, 0.35, length],
    nodeName: group.name,
  };

  const isO = variant === 'ocean';
  const mainKey: MaterialKey =
    style === 'steel-grate'
      ? (isO ? 'steel_rust_ocean' : 'breakable_grate')
      : style === 'glass-atrium'
        ? 'glass_dark'
        : (isO ? 'oak_wet_mid' : 'breakable_wood');
  const frameKey: MaterialKey =
    style === 'wood-planks' ? (isO ? 'oak_wet_dark' : 'oak_dark') : 'iron_rusted';

  const count = style === 'wood-planks' ? 8 : 6;
  const cols = style === 'wood-planks' ? 1 : 2;
  const rows = Math.ceil(count / cols);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const pw = (width / cols) * lerp(0.84, 0.94, rng());
      const pl = (length / rows) * lerp(0.76, 0.90, rng());
      const ph = style === 'glass-atrium' ? 0.06 : 0.095;
      const lx = lerp(-width * 0.5 + width / (cols * 2), width * 0.5 - width / (cols * 2), cols === 1 ? 0.5 : c / (cols - 1));
      const lz = lerp(-length * 0.5 + length / (rows * 2), length * 0.5 - length / (rows * 2), rows === 1 ? 0.5 : r / (rows - 1));
      const sagY = -lerp(0.02, 0.14, Math.sin(((r + 0.5) / rows) * Math.PI)) + (rng() - 0.5) * 0.04;

      const shardB = new MeshBatcher();
      shardB.addBox(idx % 3 === 0 ? frameKey : mainKey, pw, ph, pl, 0, 0, 0);
      if (style === 'steel-grate') {
        // Crossbar grate ribs for unmistakable "fragile rusted grate" readability!
        shardB.addBox(frameKey, pw * 0.96, ph * 0.65, 0.06, 0, 0.04, -pl * 0.3);
        shardB.addBox(frameKey, pw * 0.96, ph * 0.65, 0.06, 0, 0.04, pl * 0.3);
        shardB.addBox('helideck_yellow', 0.09, ph * 0.4, pl * 0.92, -pw * 0.42, 0.05, 0);
      } else if (style === 'wood-planks') {
        // Slight splintered end & diagonal crack accent cleat
        shardB.addBox(frameKey, 0.08, ph * 0.55, pl * 0.9, pw * 0.38, -0.02, 0);
        shardB.addBox('helideck_yellow', 0.12, 0.025, pl * 0.72, -pw * 0.44, ph * 0.5 + 0.01, 0);
      } else {
        // Cracked skylight mullion frame
        shardB.addBox(frameKey, pw, 0.09, 0.07, 0, 0.01, pl * 0.45);
        shardB.addBox(frameKey, 0.07, 0.09, pl, pw * 0.45, 0.01, 0);
      }

      const shard = shardB.build(`Shard_${id}_${idx}`, mats);
      shard.position.set(lx, sagY, lz);
      shard.rotation.set((rng() - 0.5) * 0.14, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.16);
      shard.userData.breakableShard = true;
      shard.userData.shardSeed = seed + idx * 71;
      group.add(shard);
    }
  }

  return group;
}

/**
 * Adds a sleek curved/weathered drive-up launch ramp (fallen hull plate or timber gangway)
 * with low side curb rails connecting `pLow` cleanly up to `pHigh` so racers can mount
 * ship decks or blast smoothly through elevated hull breaches.
 */
export function addRaceRamp(
  b: MeshBatcher,
  pLow: THREE.Vector3,
  pHigh: THREE.Vector3,
  width: number,
  matDeck: MaterialKey,
  matRail: MaterialKey,
  matChevron: MaterialKey = 'helideck_yellow'
): void {
  const dir = new THREE.Vector3().subVectors(pHigh, pLow);
  const len = dir.length();
  if (len < 0.5) return;
  const fwd = dir.clone().divideScalar(len);
  const side = new THREE.Vector3().crossVectors(fwd, v3(0, 1, 0));
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  const up = new THREE.Vector3().crossVectors(side, fwd).normalize();

  // Smooth slightly concave ramp curve for clean vehicle suspension feel
  const segs = 6;
  const pts: Vec3[][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ease = lerp(t, t * t * (3 - 2 * t), 0.35);
    const c = new THREE.Vector3().lerpVectors(pLow, pHigh, t);
    c.y = lerp(pLow.y, pHigh.y, ease);
    pts.push([
      { x: c.x - side.x * width * 0.5, y: c.y - side.y * width * 0.5, z: c.z - side.z * width * 0.5 },
      { x: c.x + side.x * width * 0.5, y: c.y + side.y * width * 0.5, z: c.z + side.z * width * 0.5 },
    ]);
  }
  b.addThickShellGrid(pts, 0.24, () => true, () => matDeck, matRail, matRail, false);

  // Side steel/timber curb rails + 3 painted weathered hazard chevrons
  for (const sgn of [-1, 1] as const) {
    const railPts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ease = lerp(t, t * t * (3 - 2 * t), 0.35);
      const c = new THREE.Vector3().lerpVectors(pLow, pHigh, t);
      c.y = lerp(pLow.y, pHigh.y, ease) + 0.28;
      railPts.push(c.addScaledVector(side, sgn * width * 0.48));
    }
    b.addCurvedBeam(matRail, railPts, 0.16, 0.26);
  }
  for (const t of [0.28, 0.54, 0.78]) {
    const ease = lerp(t, t * t * (3 - 2 * t), 0.35);
    const c = new THREE.Vector3().lerpVectors(pLow, pHigh, t);
    c.y = lerp(pLow.y, pHigh.y, ease) + 0.04;
    const tip = c.clone().addScaledVector(fwd, 0.55).addScaledVector(up, 0.02);
    const lPt = c.clone().addScaledVector(side, -width * 0.32).addScaledVector(up, 0.02);
    const rPt = c.clone().addScaledVector(side, width * 0.32).addScaledVector(up, 0.02);
    b.addTube(matChevron, [lPt, tip, rPt], 0.08, 4, true, true);
  }
}

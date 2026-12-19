import * as THREE from 'three';
import { MeshBatcher, v3 } from './geom';
import { MaterialLibrary, type MaterialKey } from './materials';
import { clamp, createRng, lerp } from './rng';
import type { AnimatedRig, EnvironmentVariant } from './types';

export interface RigPalette {
  standing: MaterialKey;
  running: MaterialKey;
  knot: MaterialKey;
  wood: MaterialKey;
  iron: MaterialKey;
}

export function getRigPalette(variant: EnvironmentVariant): RigPalette {
  if (variant === 'ocean') {
    return {
      standing: 'rope_tarred_wet',
      running: 'rope_hemp_wet',
      knot: 'rope_hemp_wet',
      wood: 'oak_wet_dark',
      iron: 'steel_rust_ocean',
    };
  }
  return {
    standing: 'rope_tarred',
    running: 'rope_hemp',
    knot: 'rope_pale',
    wood: 'oak_dark',
    iron: 'iron_rusted',
  };
}

/**
 * Computes the ship-local unit vector pointing straight toward world-down (0, -1, 0)
 * given the ship's intended XYZ Euler placement rotation, so Verlet-simulated sagging
 * ropes hang authentically plumb to true gravity even when the wreck is sharply heeled.
 */
export function localGravityForEuler(rx: number, ry: number, rz: number): THREE.Vector3 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
  return new THREE.Vector3(0, -1, 0).applyQuaternion(q.invert()).normalize();
}

export interface VerletRopeOptions {
  gravity?: THREE.Vector3;
  wind?: THREE.Vector3;
  floorY?: number;
  iterations?: number;
}

/**
 * Exact inextensible catenary + PBD floor-contact rope solver producing a zero-stretch
 * hanging catenary between pinned endpoints `a` and `b` with exact arc length
 * `dist(a, b) * slackFactor`, true gravity direction (including heeled ships),
 * lateral wind/current drift, uniform arc-length sampling, and optional deck/ground
 * plane resting contact (`floorY`).
 */
export function solveVerletRope(
  a: THREE.Vector3,
  b: THREE.Vector3,
  slackFactor = 1.04,
  segments = 16,
  opts: VerletRopeOptions = {}
): THREE.Vector3[] {
  const n = Math.max(3, segments);
  const grav = (opts.gravity ? opts.gravity.clone() : v3(0, -1, 0)).normalize();
  const wind = opts.wind ? opts.wind.clone() : v3(0, 0, 0);
  const floorY = opts.floorY;
  const dist = a.distanceTo(b);
  if (dist < 1e-4) {
    return Array.from({ length: n + 1 }, () => a.clone());
  }

  const slack = clamp(slackFactor, 1.0005, 1.85);
  const totalLen = dist * slack;
  // Effective load direction blends gravity + steady wind/current drag
  const gEff = grav.clone().addScaledVector(wind, 0.28).normalize();
  const up = gEff.clone().negate();

  const span = new THREE.Vector3().subVectors(b, a);
  const v = span.dot(up);
  const hVec = span.clone().addScaledVector(up, -v);
  const h = hVec.length();

  const pts: THREE.Vector3[] = [];
  if (h < 1e-3 || totalLen <= Math.abs(v) + 1e-5) {
    // Nearly vertical rope aligned with gravity: gentle smooth wind bow
    const bow = Math.sqrt(Math.max(0, (3 * (totalLen - dist) * dist) / 8));
    const lat = wind.lengthSq() > 1e-6 ? wind.clone().addScaledVector(up, -wind.dot(up)).normalize() : v3(1, 0, 0);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(new THREE.Vector3().lerpVectors(a, b, t).addScaledVector(lat, Math.sin(t * Math.PI) * bow));
    }
  } else {
    const hDir = hVec.clone().divideScalar(h);
    const r = Math.sqrt(Math.max(1e-10, totalLen * totalLen - v * v)) / h;
    // Solve sinh(A) / A = r via bisection (converges to ~1e-9 in 28 steps)
    let lo = 1e-6;
    let hi = 1.0;
    while (Math.sinh(hi) / hi < r && hi < 24) hi *= 2;
    for (let k = 0; k < 28; k++) {
      const mid = 0.5 * (lo + hi);
      if (Math.sinh(mid) / mid < r) lo = mid;
      else hi = mid;
    }
    const A = 0.5 * (lo + hi);
    const c = h / (2 * A);
    const uShift = 0.5 * Math.log((totalLen + v) / Math.max(1e-8, totalLen - v));
    const x0 = 0.5 * h - c * uShift;
    const yAt0 = c * Math.cosh(-x0 / c);
    const sh0 = Math.sinh(-x0 / c);

    // Uniform arc-length sampling for even, kink-free tube rings
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x0 + c * Math.asinh(sh0 + (t * totalLen) / c);
      const y = c * Math.cosh((x - x0) / c) - yAt0;
      pts.push(a.clone().addScaledVector(hDir, x).addScaledVector(up, y));
    }
  }
  pts[0].copy(a);
  pts[n].copy(b);

  // If the catenary touches `floorY`, clamp & run pure length-preserving PBD projection
  if (floorY !== undefined) {
    let hit = false;
    for (let i = 1; i < n; i++) {
      if (pts[i].y < floorY) {
        pts[i].y = floorY;
        hit = true;
      }
    }
    if (hit) {
      const rest = totalLen / n;
      const delta = new THREE.Vector3();
      const iters = opts.iterations ?? 20;
      for (let it = 0; it < iters; it++) {
        const forward = (it & 1) === 0;
        for (let s = 0; s < n; s++) {
          const i = forward ? s : n - 1 - s;
          const p0 = pts[i];
          const p1 = pts[i + 1];
          delta.subVectors(p1, p0);
          const d = delta.length();
          if (d < 1e-7) continue;
          const diff = (d - rest) / d;
          if (i === 0) p1.addScaledVector(delta, -diff);
          else if (i === n - 1) p0.addScaledVector(delta, diff);
          else {
            p0.addScaledVector(delta, diff * 0.5);
            p1.addScaledVector(delta, -diff * 0.5);
          }
        }
        pts[0].copy(a);
        pts[n].copy(b);
        for (let i = 1; i < n; i++) {
          if (pts[i].y < floorY) pts[i].y = floorY;
        }
      }
    }
  }
  return pts;
}

/**
 * Single-pinned snapped rope drooping freely under gravity + subtle wind/current curve.
 * When the hanging tip reaches `floorY`, excess length piles gracefully into a loose
 * S-curve / spiral puddle resting on the surface instead of clipping straight through.
 */
export function solveDanglingRope(
  anchor: THREE.Vector3,
  length: number,
  segments = 14,
  opts: VerletRopeOptions & { seed?: number } = {}
): THREE.Vector3[] {
  const n = Math.max(4, segments);
  const rest = length / n;
  const grav = (opts.gravity ? opts.gravity.clone() : v3(0, -1, 0)).normalize();
  const wind = opts.wind ? opts.wind.clone() : v3(0.08, 0, 0.04);
  const seed = opts.seed ?? 17;
  const floorY = opts.floorY;

  // Tangent basis perpendicular to gravity for gentle natural kink & puddle curl
  const ref = Math.abs(grav.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0);
  const uAx = new THREE.Vector3().crossVectors(grav, ref).normalize();
  const vAx = new THREE.Vector3().crossVectors(grav, uAx).normalize();

  const pts: THREE.Vector3[] = [anchor.clone()];
  const cur = anchor.clone();
  let coilAngle = seed * 1.7;
  let coilRadius = 0.14;
  let onFloor = false;
  const coilCenter = new THREE.Vector3();

  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (!onFloor) {
      const kink = Math.sin(t * Math.PI * 3.1 + seed) * 0.055 * (1 - t * 0.3);
      const kink2 = Math.cos(t * Math.PI * 2.3 - seed * 0.8) * 0.045;
      const dir = grav
        .clone()
        .addScaledVector(wind, 0.18 + t * 0.32)
        .addScaledVector(uAx, kink)
        .addScaledVector(vAx, kink2)
        .normalize();
      cur.addScaledVector(dir, rest);
      if (floorY !== undefined && cur.y <= floorY) {
        cur.y = floorY;
        onFloor = true;
        coilCenter.set(cur.x + Math.cos(coilAngle) * 0.22, floorY, cur.z + Math.sin(coilAngle) * 0.22);
      }
      pts.push(cur.clone());
    } else {
      // Spiral/puddle loose excess slack right across the deck
      const dAng = rest / Math.max(0.14, coilRadius);
      coilAngle += dAng;
      coilRadius += 0.028;
      cur.set(
        coilCenter.x - Math.cos(coilAngle) * coilRadius,
        floorY! + Math.min(0.08, (i / n) * 0.03),
        coilCenter.z - Math.sin(coilAngle) * coilRadius
      );
      pts.push(cur.clone());
    }
  }
  return pts;
}

/** Evaluates an orthonormal right-handed frame (u, v, axis) around a unit axis. */
function axisBasis(axis: THREE.Vector3): [THREE.Vector3, THREE.Vector3, THREE.Vector3] {
  const w = axis.clone().normalize();
  const ref = Math.abs(w.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(ref, w).normalize();
  const v = new THREE.Vector3().crossVectors(w, u).normalize();
  return [u, v, w];
}

/**
 * Adds a real helical multi-turn clove-hitch / spar lashing wrapped tightly around
 * a cylindrical mast, yardarm, or bowsprit, including a diagonal locking crossing turn
 * and a short tucked hanging tail.
 */
export function addSparCloveHitch(
  b: MeshBatcher,
  mat: MaterialKey,
  center: THREE.Vector3,
  axis: THREE.Vector3,
  sparRadius: number,
  ropeRadius: number,
  turns = 3.25,
  withTail = true,
  tailDir?: THREE.Vector3,
  radialSegs = 4
): void {
  const [u, v, w] = axisBasis(axis);
  const r = sparRadius + ropeRadius * 0.78;
  const span = turns * ropeRadius * 2.15;
  const steps = Math.max(18, Math.round(turns * 10));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    const axial = (t - 0.5) * span;
    const p = center
      .clone()
      .addScaledVector(u, Math.cos(ang) * r)
      .addScaledVector(v, Math.sin(ang) * r)
      .addScaledVector(w, axial);
    pts.push(p);
  }
  b.addTube(mat, pts, ropeRadius, radialSegs, true, true);

  // Diagonal locking crossing turn biting over the outer coil (signature clove-hitch look!)
  const crossPts: THREE.Vector3[] = [];
  const rc = r + ropeRadius * 0.68;
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const ang = lerp(-0.55, 0.75, t);
    const axial = lerp(-span * 0.52, span * 0.52, t);
    const bulge = Math.sin(t * Math.PI) * ropeRadius * 0.55;
    crossPts.push(
      center
        .clone()
        .addScaledVector(u, Math.cos(ang) * (rc + bulge))
        .addScaledVector(v, Math.sin(ang) * (rc + bulge))
        .addScaledVector(w, axial)
    );
  }
  b.addTube(mat, crossPts, ropeRadius * 0.96, radialSegs, true, true);

  if (withTail) {
    const last = crossPts[crossPts.length - 1];
    const td = (tailDir ? tailDir.clone() : v3(0, -1, 0)).normalize();
    const out = new THREE.Vector3().subVectors(last, center);
    out.addScaledVector(w, -out.dot(w)).normalize();
    const tLen = Math.max(0.16, ropeRadius * 7.5);
    const tPts = [
      last.clone(),
      last.clone().addScaledVector(out, ropeRadius * 2.1).addScaledVector(td, tLen * 0.35),
      last.clone().addScaledVector(out, ropeRadius * 1.4).addScaledVector(td, tLen),
    ];
    b.addTube(mat, tPts, (t) => lerp(ropeRadius * 0.92, ropeRadius * 0.58, t), 4, false, true);
  }
}

/**
 * Compact tight seizing / whipping collar wrapping a rope splice or throat.
 */
export function addSeizingWrap(
  b: MeshBatcher,
  mat: MaterialKey,
  center: THREE.Vector3,
  axis: THREE.Vector3,
  baseRadius: number,
  ropeRadius: number,
  turns = 4
): void {
  const [u, v, w] = axisBasis(axis);
  const r = baseRadius + ropeRadius * 0.7;
  const span = turns * ropeRadius * 1.95;
  const steps = turns * 8;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    pts.push(
      center
        .clone()
        .addScaledVector(u, Math.cos(ang) * r)
        .addScaledVector(v, Math.sin(ang) * r)
        .addScaledVector(w, (t - 0.5) * span)
    );
  }
  b.addTube(mat, pts, ropeRadius, 4, true, true);
}

/**
 * True 3D parametric trefoil / Turk's-head woven knot bulge — reads unmistakably as
 * an authentic tied rope knot at close camera distances.
 */
export function addTrefoilKnot(
  b: MeshBatcher,
  mat: MaterialKey,
  center: THREE.Vector3,
  ropeRadius: number,
  scale = 1.0,
  segs = 20,
  radialSegs = 4
): void {
  const k = ropeRadius * 0.92 * scale;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    const x = Math.sin(t) + 2 * Math.sin(2 * t);
    const y = Math.cos(t) - 2 * Math.cos(2 * t);
    const z = -Math.sin(3 * t) * 1.25;
    pts.push(v3(center.x + x * k, center.y + y * k, center.z + z * k));
  }
  b.addTube(mat, pts, ropeRadius * 0.88 * scale, radialSegs, false, false);
}

/**
 * Lightweight compact double-crossed hitch knot bulge wrapped around a rope junction
 * (ideal for hundreds of ratline-to-shroud clove-hitch intersections without heavy tris).
 */
export function addHitchKnot(
  b: MeshBatcher,
  mat: MaterialKey,
  center: THREE.Vector3,
  axis: THREE.Vector3,
  shroudR: number,
  ratlineR: number
): void {
  const [u, v, w] = axisBasis(axis);
  const r = shroudR + ratlineR * 0.72;
  const pts: THREE.Vector3[] = [];
  const steps = 7;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * Math.PI * 3.2; // 1.6 tight turns crossing diagonally
    const axial = Math.sin(t * Math.PI * 2) * ratlineR * 1.45;
    pts.push(
      center
        .clone()
        .addScaledVector(u, Math.cos(ang) * r)
        .addScaledVector(v, Math.sin(ang) * r)
        .addScaledVector(w, axial)
    );
  }
  b.addTube(mat, pts, ratlineR * 1.12, 3, true, true);
}

/**
 * Authentic splayed 3-strand frayed unraveled yarn tip for a snapped rope end.
 */
export function addFrayedRopeEnd(
  b: MeshBatcher,
  mat: MaterialKey,
  tip: THREE.Vector3,
  dir: THREE.Vector3,
  ropeR: number,
  seed = 1
): void {
  const [u, v, w] = axisBasis(dir);
  const strandLen = clamp(ropeR * 6.5, 0.14, 0.42);
  for (let s = 0; s < 3; s++) {
    const a0 = (s / 3) * Math.PI * 2 + seed * 0.9;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const spread = Math.pow(t, 1.3) * ropeR * 2.4;
      const twist = a0 + t * 1.9;
      pts.push(
        tip
          .clone()
          .addScaledVector(w, t * strandLen)
          .addScaledVector(u, Math.cos(twist) * spread)
          .addScaledVector(v, Math.sin(twist) * spread)
      );
    }
    b.addTube(mat, pts, (t) => lerp(ropeR * 0.48, ropeR * 0.14, t), 3, false, true);
  }
}

/**
 * Iconic 18th-c. heavy standing-stay eye collar + bulbous woven "stay mouse" +
 * seizing wrap around the masthead beneath a fighting top.
 * Returns the exact nose point of the mouse where the sagging stay begins.
 */
export function addStayMouseCollar(
  b: MeshBatcher,
  pal: RigPalette,
  mastCenter: THREE.Vector3,
  mastAxis: THREE.Vector3,
  mastR: number,
  stayDirHint: THREE.Vector3,
  ropeR: number
): THREE.Vector3 {
  const [, , w] = axisBasis(mastAxis);
  const fwd = stayDirHint.clone().addScaledVector(w, -stayDirHint.dot(w));
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1);
  fwd.normalize();
  const side = new THREE.Vector3().crossVectors(w, fwd).normalize();

  // Heavy wrap collar hugging the masthead + twin legs meeting forward in an eye splice
  const colR = mastR + ropeR * 0.95;
  const eyeDist = mastR + 0.58 + ropeR * 5;
  const eyePt = mastCenter.clone().addScaledVector(fwd, eyeDist).addScaledVector(w, -0.18);
  for (const sgn of [-1, 1] as const) {
    const legPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const a = lerp(Math.PI, Math.PI * 0.22, t) * sgn;
      legPts.push(
        mastCenter
          .clone()
          .addScaledVector(fwd, Math.cos(a) * colR)
          .addScaledVector(side, Math.sin(a) * colR)
          .addScaledVector(w, lerp(0.14, -0.05, t))
      );
    }
    legPts.push(eyePt.clone().addScaledVector(side, sgn * ropeR * 0.45));
    b.addTube(pal.standing, legPts, ropeR * 0.92, 5, true, true);
  }

  // Tight seizing wrap & woven pear-shaped "mouse" knot just ahead of the eye
  const aim = stayDirHint.clone().normalize();
  const seizePt = eyePt.clone().addScaledVector(aim, ropeR * 1.4);
  addSeizingWrap(b, pal.knot, seizePt, aim, ropeR * 1.05, ropeR * 0.34, 4);
  const mousePt = seizePt.clone().addScaledVector(aim, ropeR * 3.0);
  const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), aim);
  const e = new THREE.Euler().setFromQuaternion(q);
  b.pushTransform([mousePt.x, mousePt.y, mousePt.z], [e.x, e.y, e.z]);
  b.addLathe(
    pal.standing,
    [
      [ropeR * 0.95, -ropeR * 2.2],
      [ropeR * 2.15, -ropeR * 1.1],
      [ropeR * 2.25, 0.0],
      [ropeR * 1.55, ropeR * 1.6],
      [ropeR * 0.95, ropeR * 2.8],
    ],
    9,
    true,
    true
  );
  b.popMatrix();
  return mousePt.clone().addScaledVector(aim, ropeR * 2.4);
}

/**
 * Authentic crisscross bowsprit gammoning lashing binding the bowsprit down
 * to the curved stemhead cutwater knee, cinched by horizontal frapping turns.
 */
export function addGammoningLashing(
  b: MeshBatcher,
  pal: RigPalette,
  spritPt: THREE.Vector3,
  stemPt: THREE.Vector3,
  spritR: number,
  ropeR = 0.042,
  turns = 6
): void {
  const down = new THREE.Vector3().subVectors(stemPt, spritPt);
  const len = down.length();
  if (len < 0.2) return;
  const w = down.clone().normalize();
  const side = v3(1, 0, 0);
  const fwd = new THREE.Vector3().crossVectors(side, w).normalize();
  const topW = spritR + ropeR * 0.85;
  const botW = 0.26 + ropeR * 0.85;

  for (let i = 0; i < turns; i++) {
    const f = (i / Math.max(1, turns - 1)) - 0.5;
    const zTop = f * turns * ropeR * 2.05;
    // Slight crisscross offset (authentic X-gammoning lay)
    const zBot = -f * turns * ropeR * 1.55;
    for (const sgn of [-1, 1] as const) {
      const pTop = spritPt.clone().addScaledVector(fwd, zTop).addScaledVector(w, -topW * 0.55);
      const pTopS = spritPt.clone().addScaledVector(fwd, zTop).addScaledVector(side, sgn * topW);
      const pMid = spritPt
        .clone()
        .lerp(stemPt, 0.5)
        .addScaledVector(fwd, (zTop + zBot) * 0.5)
        .addScaledVector(side, sgn * lerp(topW, botW, 0.5) * 0.82);
      const pBotS = stemPt.clone().addScaledVector(fwd, zBot).addScaledVector(side, sgn * botW);
      const pBot = stemPt.clone().addScaledVector(fwd, zBot).addScaledVector(w, 0.14);
      b.addTube(pal.standing, [pTop, pTopS, pMid, pBotS, pBot], ropeR, 4, true, true);
    }
  }

  // Tight horizontal frapping turns cinched right around the waist of the gammoning bundle
  const mid = spritPt.clone().lerp(stemPt, 0.52);
  addSparCloveHitch(b, pal.knot, mid, w, lerp(topW, botW, 0.5) * 0.72, ropeR * 0.86, 3.0, false, undefined, 4);
}

/**
 * Paired upper & lower wooden 3-hole deadeyes mounted on a channel with iron rim strop,
 * riveted chainplate, 3 taut zigzagging hemp lanyard turns, throat seizing & hitched tail.
 * Returns the exact upper-deadeye crown point where the sagging shroud attaches.
 */
export function addDeadeyeAssembly(
  b: MeshBatcher,
  pal: RigPalette,
  channelPt: THREE.Vector3,
  hullSide: 1 | -1,
  upDir: THREE.Vector3,
  shroudR = 0.04,
  scale = 1.0,
  snapped = false
): THREE.Vector3 {
  const eyeR = 0.155 * scale;
  const eyeThick = 0.095 * scale;
  const span = 0.78 * scale;
  const up = upDir.clone().normalize();
  const out = v3(hullSide, 0, 0);
  const fwd = new THREE.Vector3().crossVectors(out, up).normalize();
  const lanR = Math.max(0.014, shroudR * 0.38);

  const lowerPos = channelPt.clone().addScaledVector(up, eyeR + 0.04 * scale);
  const upperPos = lowerPos.clone().addScaledVector(up, span);

  const drawDeadeye = (pos: THREE.Vector3, rotTilt: number, isLower: boolean) => {
    const faceQ = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), out);
    const e = new THREE.Euler().setFromQuaternion(faceQ);
    b.pushTransform([pos.x, pos.y, pos.z], [e.x, e.y, e.z + rotTilt]);
    // Smooth rounded flattened bun-shaped wooden deadeye disc
    b.addLathe(
      pal.wood,
      [
        [0.01, -eyeThick * 0.52],
        [eyeR * 0.72, -eyeThick * 0.48],
        [eyeR * 0.98, -eyeThick * 0.18],
        [eyeR * 0.98, eyeThick * 0.18],
        [eyeR * 0.72, eyeThick * 0.48],
        [0.01, eyeThick * 0.52],
      ],
      10,
      true,
      true
    );
    // Outer iron band strop (lower) or rope shroud loop strop (upper)
    b.addTorus(isLower ? pal.iron : pal.standing, eyeR + (isLower ? 0.016 : shroudR * 0.55) * scale, (isLower ? 0.022 : shroudR * 0.65), 10, 4);
    b.popMatrix();

    // 3 triangular recessed lanyard holes facing outward
    const triAngles = isLower ? [Math.PI * 0.5, -Math.PI * 0.18, -Math.PI * 0.82] : [-Math.PI * 0.5, Math.PI * 0.18, Math.PI * 0.82];
    for (const a of triAngles) {
      const hp = pos
        .clone()
        .addScaledVector(fwd, Math.cos(a) * eyeR * 0.46)
        .addScaledVector(up, Math.sin(a) * eyeR * 0.46);
      b.pushTransform([hp.x, hp.y, hp.z], [0, 0, Math.PI * 0.5]);
      b.addCylinder('interior_void', eyeR * 0.16, eyeR * 0.16, eyeThick * 1.08, 5);
      b.popMatrix();
    }
  };

  drawDeadeye(lowerPos, 0, true);
  // Forged iron chainplate & mounting link bolting lower deadeye down to hull flank
  b.addCurvedBeam(
    pal.iron,
    [
      lowerPos.clone().addScaledVector(up, -eyeR * 0.8),
      channelPt.clone().addScaledVector(out, -hullSide * 0.04).add(v3(0, -0.35 * scale, 0)),
      channelPt.clone().addScaledVector(out, -hullSide * 0.34).add(v3(0, -1.65 * scale, -0.18 * scale)),
    ],
    0.042 * scale,
    0.095 * scale
  );

  if (snapped) {
    // Only lower deadeye remains with a short dangling snapped lanyard stub!
    const stub = solveDanglingRope(lowerPos.clone().addScaledVector(up, eyeR * 0.3), 0.72 * scale, 6, {
      floorY: channelPt.y - 1.2,
      seed: Math.round(channelPt.z * 13),
    });
    b.addTube(pal.running, stub, lanR, 3, true, true);
    return lowerPos;
  }

  drawDeadeye(upperPos, 0.08, false);

  // 3 taut zigzagging hemp lanyard falls laced cleanly between lower & upper deadeye holes
  const lowOffsets = [
    [0, 0.46],
    [0.42, -0.22],
    [-0.42, -0.22],
  ];
  const upOffsets = [
    [-0.42, 0.22],
    [0.42, 0.22],
    [0, -0.46],
  ];
  for (let i = 0; i < 3; i++) {
    const pLo = lowerPos
      .clone()
      .addScaledVector(fwd, lowOffsets[i][0] * eyeR)
      .addScaledVector(up, lowOffsets[i][1] * eyeR)
      .addScaledVector(out, (i - 1) * 0.012);
    const pHi = upperPos
      .clone()
      .addScaledVector(fwd, upOffsets[i][0] * eyeR)
      .addScaledVector(up, upOffsets[i][1] * eyeR)
      .addScaledVector(out, (1 - i) * 0.012);
    b.addTube(pal.knot, [pLo, pHi], lanR, 3, true, true);
    if (i < 2) {
      const pNextLo = lowerPos
        .clone()
        .addScaledVector(fwd, lowOffsets[i + 1][0] * eyeR)
        .addScaledVector(up, lowOffsets[i + 1][1] * eyeR)
        .addScaledVector(out, -0.014);
      b.addTube(pal.running, [pHi, pNextLo], lanR * 0.92, 3, false, false);
    }
  }

  // Throat seizing & neat lanyard hitch wraps right above the upper deadeye (classic ship-rig silhouette!)
  const throat = upperPos.clone().addScaledVector(up, eyeR + 0.09 * scale);
  addSeizingWrap(b, pal.knot, throat, up, shroudR * 1.15, lanR * 0.92, 4);
  const tailWrap = throat.clone().addScaledVector(up, 0.16 * scale);
  addSeizingWrap(b, pal.running, tailWrap, up, shroudR * 0.95, lanR * 0.85, 3);
  return tailWrap.clone().addScaledVector(up, 0.08 * scale);
}

/**
 * Sculpted ovoid wooden pulley block with recessed dark sheave disc, outer hemp strop & iron hook.
 */
export function addPulleyBlock(
  b: MeshBatcher,
  pal: RigPalette,
  pos: THREE.Vector3,
  axis: THREE.Vector3,
  size = 0.24,
  doubleSheave = false
): void {
  const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), axis.clone().normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  const wScale = doubleSheave ? 1.05 : 0.62;
  b.pushTransform([pos.x, pos.y, pos.z], [e.x, e.y, e.z]);
  // Ovoid shell
  b.pushTransform([0, 0, 0], [0, 0, 0], [wScale, 1, 0.88]);
  b.addLathe(
    pal.wood,
    [
      [0.01, -size * 0.55],
      [size * 0.36, -size * 0.42],
      [size * 0.46, 0],
      [size * 0.36, size * 0.42],
      [0.01, size * 0.55],
    ],
    9,
    true,
    true
  );
  b.popMatrix();
  // Dark recessed sheave pin & iron pin axle
  b.addCylinder(pal.iron, size * 0.08, size * 0.08, size * wScale * 1.02, 6, 0, 0, 0);
  // Outer rope strop wrapping the vertical score of the block
  b.pushTransform([0, 0, 0], [0, 0, Math.PI * 0.5], [1.18, 1, 0.92]);
  b.addTorus(pal.standing, size * 0.48, size * 0.085, 10, 4);
  b.popMatrix();
  // Iron hook / becket ring at crown
  b.pushTransform([0, size * 0.62, 0], [Math.PI * 0.5, 0, 0]);
  b.addTorus(pal.iron, size * 0.14, size * 0.036, 8, 4);
  b.popMatrix();
  b.popMatrix();
}

/**
 * Paired upper & lower pulley blocks laced with multi-part hemp tackle falls.
 */
export function addBlockAndTackle(
  b: MeshBatcher,
  pal: RigPalette,
  topAnchor: THREE.Vector3,
  botAnchor: THREE.Vector3,
  blockSize = 0.24,
  ropeR = 0.022,
  falls = 3,
  slack = 1.04,
  gravity?: THREE.Vector3
): void {
  const dir = new THREE.Vector3().subVectors(botAnchor, topAnchor);
  const len = dir.length();
  if (len < blockSize * 2.2) {
    b.addTube(pal.running, [topAnchor, botAnchor], ropeR, 4);
    return;
  }
  const w = dir.clone().normalize();
  const [u, v] = axisBasis(w);
  const topBlk = topAnchor.clone().addScaledVector(w, blockSize * 0.85);
  const botBlk = botAnchor.clone().addScaledVector(w, -blockSize * 0.85);
  addPulleyBlock(b, pal, topBlk, w, blockSize, falls >= 4);
  addPulleyBlock(b, pal, botBlk, w.clone().negate(), blockSize, falls >= 4);
  // Short knotted strops tying blocks to their anchors
  b.addTube(pal.standing, [topAnchor, topBlk], ropeR * 1.15, 4);
  b.addTube(pal.standing, [botAnchor, botBlk], ropeR * 1.15, 4);
  addTrefoilKnot(b, pal.knot, topAnchor, ropeR * 1.1, 0.9, 14, 3);
  addTrefoilKnot(b, pal.knot, botAnchor, ropeR * 1.1, 0.9, 14, 3);

  for (let i = 0; i < falls; i++) {
    const f = falls === 1 ? 0 : (i / (falls - 1)) - 0.5;
    const offU = f * blockSize * 0.52;
    const offV = ((i & 1) === 0 ? 1 : -1) * blockSize * 0.14;
    const p0 = topBlk.clone().addScaledVector(u, offU).addScaledVector(v, offV);
    const p1 = botBlk.clone().addScaledVector(u, -offU * 0.85).addScaledVector(v, -offV);
    const pts = solveVerletRope(p0, p1, slack, 6, { gravity, iterations: 18 });
    b.addTube(pal.running, pts, ropeR, 3, true, true);
  }
}

/**
 * Sculpted double-horned wooden belaying cleat with real figure-eight wrapped rope turns,
 * a locking half-hitch, and an optional hanging draped rope coil.
 */
export function addCleatBelayed(
  b: MeshBatcher,
  pal: RigPalette,
  pos: THREE.Vector3,
  euler: [number, number, number],
  scale = 1.0,
  withRope = true,
  withCoil = false
): void {
  const s = scale;
  b.pushTransform([pos.x, pos.y, pos.z], euler);
  // Base foot & upright waist
  b.addBox(pal.wood, 0.11 * s, 0.05 * s, 0.28 * s, 0, 0.025 * s, 0);
  b.addBox(pal.wood, 0.075 * s, 0.08 * s, 0.16 * s, 0, 0.08 * s, 0);
  // Tapered curved twin horns extending along +/- Z
  for (const sgn of [-1, 1] as const) {
    b.addTube(
      pal.wood,
      [
        v3(0, 0.11 * s, sgn * 0.04 * s),
        v3(0, 0.125 * s, sgn * 0.16 * s),
        v3(0, 0.155 * s, sgn * 0.28 * s),
      ],
      (t) => lerp(0.048 * s, 0.02 * s, t),
      6,
      true,
      true
    );
  }
  if (withRope) {
    const rR = 0.022 * s;
    // 2.5 criss-crossing figure-eight wraps under the twin horns
    const pts: THREE.Vector3[] = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = t * Math.PI * 4.5;
      const z = Math.sin(a) * 0.19 * s;
      const x = Math.sin(a * 2) * 0.068 * s;
      const y = (0.085 + t * 0.055 + Math.cos(a * 2) * 0.015) * s;
      pts.push(v3(x, y, z));
    }
    b.addTube(pal.knot, pts, rR, 4, true, true);
    if (withCoil) {
      addHangingRopeCoil(b, pal.running, v3(0.06 * s, 0.02 * s, 0.04 * s), v3(1, 0, 0), 0.22 * s, rR * 0.9, 3);
    }
  }
  b.popMatrix();
}

/** Vertical oval hanging coil of extra rope draped over a belaying pin or cleat. */
export function addHangingRopeCoil(
  b: MeshBatcher,
  mat: MaterialKey,
  topPt: THREE.Vector3,
  planeNormal: THREE.Vector3,
  dropLen = 0.42,
  ropeR = 0.02,
  turns = 3
): void {
  const n = planeNormal.clone().normalize();
  const up = v3(0, 1, 0);
  const across = new THREE.Vector3().crossVectors(up, n);
  if (across.lengthSq() < 1e-4) across.set(0, 0, 1);
  across.normalize();
  const pts: THREE.Vector3[] = [];
  const steps = turns * 10;
  const rx = dropLen * 0.28;
  const ry = dropLen * 0.5;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const jitter = (t - 0.5) * ropeR * turns * 1.45;
    pts.push(
      topPt
        .clone()
        .addScaledVector(across, Math.sin(a) * (rx + (t - 0.5) * 0.02))
        .addScaledVector(up, (Math.cos(a) - 1) * ry)
        .addScaledVector(n, jitter)
    );
  }
  b.addTube(mat, pts, ropeR, 3, true, true);
}

/**
 * Horizontal oak fife-rail / pinrail with turned belaying pins, figure-eight wraps & hanging coils.
 */
export function addBelayingPinRail(
  b: MeshBatcher,
  pal: RigPalette,
  center: THREE.Vector3,
  yaw: number,
  length = 1.65,
  pinCount = 5,
  seed = 1
): void {
  b.pushTransform([center.x, center.y, center.z], [0, yaw, 0]);
  b.addBox(pal.wood, length, 0.09, 0.19, 0, 0, 0);
  // Twin upright stanchions
  for (const sgn of [-1, 1] as const) {
    b.addCylinder(pal.wood, 0.048, 0.062, 0.78, 6, sgn * (length * 0.44), -0.39, 0);
  }
  for (let i = 0; i < pinCount; i++) {
    const x = lerp(-length * 0.36, length * 0.36, pinCount === 1 ? 0.5 : i / (pinCount - 1));
    // Turned wooden belaying pin
    b.pushTransform([x, 0, 0]);
    b.addLathe(
      pal.wood,
      [
        [0.016, -0.22],
        [0.024, 0.04],
        [0.018, 0.12],
        [0.036, 0.24],
        [0.028, 0.34],
        [0.008, 0.37],
      ],
      6,
      true,
      true
    );
    b.popMatrix();
    if ((i + seed) % 2 === 0) {
      // Figure-eight belayed wrap + neat hanging coil on pin
      addSparCloveHitch(b, pal.knot, v3(x, 0.08, 0), v3(0, 1, 0), 0.028, 0.018, 2.5, false, undefined, 3);
      addHangingRopeCoil(b, pal.running, v3(x, 0.05, 0.09), v3(0, 0, 1), 0.46 + ((i * 7) % 3) * 0.09, 0.019, 3);
    }
  }
  b.popMatrix();
}

/** Flat concentric spiral Flemish rope coil lying naturally on a deck surface. */
export function addFlemishCoil(
  b: MeshBatcher,
  mat: MaterialKey,
  pos: THREE.Vector3,
  outerR = 0.52,
  ropeR = 0.032,
  turns = 4.5,
  yaw = 0
): void {
  b.pushTransform([pos.x, pos.y + ropeR * 0.85, pos.z], [0, yaw, 0]);
  const steps = Math.round(turns * 10);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const r = lerp(ropeR * 2.1, outerR, t);
    pts.push(v3(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  b.addTube(mat, pts, ropeR, 4, true, true);
  b.popMatrix();
}

/**
 * Evenly spaced knotted roband rope lashings tying a tattered sail's head bolt-rope
 * directly onto a wooden yardarm (in yard local coords along X or arbitrary start/end).
 */
export function addRobandLashings(
  b: MeshBatcher,
  mat: MaterialKey,
  yardStart: THREE.Vector3,
  yardEnd: THREE.Vector3,
  rStart: number,
  rEnd: number,
  ropeR = 0.02,
  count = 10
): void {
  const axis = new THREE.Vector3().subVectors(yardEnd, yardStart).normalize();
  for (let i = 0; i < count; i++) {
    const t = lerp(0.06, 0.94, count === 1 ? 0.5 : i / (count - 1));
    const p = new THREE.Vector3().lerpVectors(yardStart, yardEnd, t);
    const r = lerp(rStart, rEnd, t);
    addSeizingWrap(b, mat, p, axis, r + 0.008, ropeR, 2);
  }
}

export interface ShroudWebConfig {
  mastHead: THREE.Vector3;
  mastRadius: number;
  mastAxis?: THREE.Vector3;
  channelCenter: THREE.Vector3;
  hullSide: 1 | -1;
  shroudSpan: number;
  shroudCount: number;
  shroudRadius?: number;
  ratlineRungs?: number;
  topRimPts?: THREE.Vector3[];
  snappedIndices?: number[];
  gravity?: THREE.Vector3;
  wind?: THREE.Vector3;
  deckY?: number;
  deadeyeScale?: number;
  seed?: number;
  dynamicCollector?: DynamicRopeBuilder;
  /** Offset from local rig frame to root dynamic frame (if needed). */
  channelLen?: number;
}

/**
 * Builds a complete, physically simulated shroud & ratline web on one side of a mast:
 * - Paired 3-hole deadeyes laced with zigzag hemp lanyards + iron chainplates on the channel
 * - Masthead eye-collar wraps tying each shroud around the mast under the fighting top
 * - Verlet-simulated sagging shrouds (varied individual slack; snapped ones dangle with frayed tips!)
 * - Individually catenary-sagged ratline rungs spanning adjacent surviving shrouds with
 *   real clove-hitch knot wraps at every intersection + occasional snapped drooping rungs
 * - Catharpin cross-lashing & futtock shrouds fanning up to the fighting top rim
 */
export function addShroudAndRatlineWeb(
  b: MeshBatcher,
  pal: RigPalette,
  cfg: ShroudWebConfig
): void {
  const rng = createRng(cfg.seed ?? 101);
  const side = cfg.hullSide;
  const count = Math.max(2, cfg.shroudCount);
  const sR = cfg.shroudRadius ?? 0.04;
  const rR = Math.max(0.013, sR * 0.42);
  const deScale = cfg.deadeyeScale ?? 0.92;
  const snappedSet = new Set(cfg.snappedIndices ?? []);
  const grav = cfg.gravity ?? v3(0, -1, 0);
  const wind = cfg.wind ?? v3(0.06, 0, 0.03);
  const mastAxis = (cfg.mastAxis ?? v3(0, 1, 0)).clone().normalize();
  const cLen = cfg.channelLen ?? cfg.shroudSpan + 0.65;

  // Channel (chainwale) oak plank projecting cleanly from hull flank
  b.addBox(
    pal.wood,
    0.58 * deScale,
    0.14 * deScale,
    cLen,
    cfg.channelCenter.x - side * 0.22 * deScale,
    cfg.channelCenter.y,
    cfg.channelCenter.z
  );

  // Heavy masthead collar seizing where all shroud eye loops pile around the mast
  addSparCloveHitch(
    b,
    pal.standing,
    cfg.mastHead.clone().add(v3(0, -0.05, 0)),
    mastAxis,
    cfg.mastRadius * 0.78,
    sR * 1.05,
    3.5,
    false,
    undefined,
    4
  );

  const shroudCurves: Array<THREE.Vector3[] | null> = [];
  const shroudTops: THREE.Vector3[] = [];
  const shroudSegs = 12;

  for (let s = 0; s < count; s++) {
    const f = count === 1 ? 0 : (s / (count - 1)) - 0.5;
    const sz = cfg.channelCenter.z + f * cfg.shroudSpan;
    const chPt = v3(cfg.channelCenter.x, cfg.channelCenter.y, sz);
    const topPt = cfg.mastHead
      .clone()
      .add(v3(side * cfg.mastRadius * 0.68, -0.14 - s * 0.045, f * 0.24));
    shroudTops.push(topPt);
    const upDir = new THREE.Vector3().subVectors(topPt, chPt).normalize();
    const isSnapped = snappedSet.has(s);
    const eyeTop = addDeadeyeAssembly(b, pal, chPt, side, upDir, sR, deScale, isSnapped);

    if (isSnapped) {
      // Dangling snapped upper shroud half with frayed 3-strand end!
      const dropLen = topPt.distanceTo(eyeTop) * lerp(0.52, 0.76, rng());
      if (cfg.dynamicCollector) {
        cfg.dynamicCollector.addDangling(pal.standing, topPt, dropLen, sR, 12, {
          gravity: grav,
          wind,
          floorY: cfg.deckY,
          seed: (cfg.seed ?? 10) + s * 31,
          swayAmp: 0.28,
        });
      } else {
        const dPts = solveDanglingRope(topPt, dropLen, 10, {
          gravity: grav,
          wind,
          floorY: cfg.deckY,
          seed: (cfg.seed ?? 10) + s * 31,
        });
        b.addTube(pal.standing, dPts, sR, 4, true, false);
        const tailDir = new THREE.Vector3().subVectors(dPts[dPts.length - 1], dPts[dPts.length - 2]);
        addFrayedRopeEnd(b, pal.running, dPts[dPts.length - 1], tailDir, sR, s + (cfg.seed ?? 0));
      }
      shroudCurves.push(null);
      continue;
    }

    // Authentic varied slack per shroud (weathered aged hemp isn't drum-tight!)
    const slack = 1.008 + rng() * 0.022;
    const curve = solveVerletRope(topPt, eyeTop, slack, shroudSegs, {
      gravity: grav,
      wind,
      iterations: 36,
    });
    b.addTube(pal.standing, curve, sR, 5, true, true);
    shroudCurves.push(curve);
  }

  // Sample helper along a discrete Verlet polyline (t in [0, 1])
  const sampleCurve = (pts: THREE.Vector3[], t: number): { p: THREE.Vector3; tan: THREE.Vector3 } => {
    const ft = clamp(t, 0, 1) * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(ft));
    const frac = ft - i;
    const p = new THREE.Vector3().lerpVectors(pts[i], pts[i + 1], frac);
    const tan = new THREE.Vector3().subVectors(pts[i + 1], pts[i]).normalize();
    return { p, tan };
  };

  // Individually sagged ratlines tied with real clove-hitch knots at EVERY shroud crossing!
  const rungs = cfg.ratlineRungs ?? 12;
  for (let r = 1; r <= rungs; r++) {
    const t = lerp(0.14, 0.94, r / (rungs + 1));
    // Collect surviving shroud sample points at this height
    const surviving: Array<{ idx: number; p: THREE.Vector3; tan: THREE.Vector3 }> = [];
    for (let s = 0; s < count; s++) {
      const c = shroudCurves[s];
      if (!c) continue;
      const samp = sampleCurve(c, t);
      surviving.push({ idx: s, p: samp.p, tan: samp.tan });
    }
    if (surviving.length < 2) continue;

    // Occasional rotted missing rung leaves a limp half-snapped strand knotted to the outer shroud!
    if ((r + (cfg.seed ?? 0)) % 7 === 0) {
      const host = surviving[r % surviving.length];
      addHitchKnot(b, pal.knot, host.p, host.tan, sR, rR);
      const limp = solveDanglingRope(host.p, 0.48 + rng() * 0.35, 5, {
        gravity: grav,
        wind,
        seed: r * 19 + (cfg.seed ?? 0),
      });
      b.addTube(pal.running, limp, rR, 3, true, true);
      continue;
    }

    // Span each adjacent surviving pair with its own gentle catenary sag & clove-hitch knots
    for (let k = 0; k < surviving.length; k++) {
      const cur = surviving[k];
      addHitchKnot(b, pal.knot, cur.p, cur.tan, sR, rR);
      if (k < surviving.length - 1) {
        const nxt = surviving[k + 1];
        // Skip only if a wide gap across a snapped shroud was also torn
        if (nxt.idx - cur.idx > 1 && r % 2 === 0) continue;
        const rPts = solveVerletRope(cur.p, nxt.p, 1.032 + rng() * 0.024, 5, {
          gravity: grav,
        });
        b.addTube(pal.running, rPts, rR, 3, false, false);
      }
    }
  }

  // Catharpin horizontal shear-lashing stave just below fighting top + futtock shrouds up to top rim
  const active = shroudCurves.filter((c): c is THREE.Vector3[] => c !== null);
  if (active.length >= 2) {
    const c0 = sampleCurve(active[0], 0.13);
    const c1 = sampleCurve(active[active.length - 1], 0.13);
    b.addTube(pal.knot, [c0.p, c1.p], sR * 0.72, 4, true, true);
    for (const c of active) {
      const cp = sampleCurve(c, 0.13);
      addSeizingWrap(b, pal.knot, cp.p, cp.tan, sR * 1.02, rR * 0.9, 2);
      // Futtock shroud radiating outward & upward to fighting top platform rim
      const rimPt = cp.p
        .clone()
        .add(v3(side * cfg.mastRadius * 2.15, cfg.mastHead.y - cp.p.y + 0.26, 0));
      b.addTube(pal.standing, [cp.p, rimPt], sR * 0.72, 4, true, true);
    }
  }
}

interface DynamicRopeEntry {
  kind: 'catenary' | 'dangling';
  mat: MaterialKey;
  basePts: THREE.Vector3[];
  radius: number;
  radialSegs: number;
  swayAmp: number;
  phase: number;
  freq: number;
  floorY?: number;
}

/**
 * Lightweight collector & real-time animator for dynamic sagging & dangling ropes.
 * Each rope is emitted as an indexed BufferGeometry (so it is also 100% present in
 * exported `.glb` files at its resting physics-simulated sag!) and smoothly sways
 * every frame in the live viewer under wind or underwater current with zero GC churn.
 */
export class DynamicRopeBuilder {
  private entries: DynamicRopeEntry[] = [];
  private isOcean: boolean;

  constructor(variant: EnvironmentVariant) {
    this.isOcean = variant === 'ocean';
  }

  addCatenary(
    mat: MaterialKey,
    a: THREE.Vector3,
    b: THREE.Vector3,
    slackFactor: number,
    radius: number,
    segments = 14,
    opts: VerletRopeOptions & { swayAmp?: number; seed?: number } = {}
  ): THREE.Vector3[] {
    const basePts = solveVerletRope(a, b, slackFactor, segments, opts);
    const seed = opts.seed ?? this.entries.length * 17.3;
    this.entries.push({
      kind: 'catenary',
      mat,
      basePts,
      radius,
      radialSegs: 4,
      swayAmp: opts.swayAmp ?? 0.14,
      phase: seed,
      freq: this.isOcean ? 0.55 + (Math.abs(seed) % 5) * 0.08 : 1.15 + (Math.abs(seed) % 5) * 0.14,
      floorY: opts.floorY,
    });
    return basePts;
  }

  addDangling(
    mat: MaterialKey,
    anchor: THREE.Vector3,
    length: number,
    radius: number,
    segments = 12,
    opts: VerletRopeOptions & { swayAmp?: number; seed?: number } = {}
  ): THREE.Vector3[] {
    const basePts = solveDanglingRope(anchor, length, segments, opts);
    const seed = opts.seed ?? this.entries.length * 23.7;
    this.entries.push({
      kind: 'dangling',
      mat,
      basePts,
      radius,
      radialSegs: 4,
      swayAmp: opts.swayAmp ?? 0.24,
      phase: seed,
      freq: this.isOcean ? 0.48 + (Math.abs(seed) % 5) * 0.07 : 1.05 + (Math.abs(seed) % 5) * 0.13,
      floorY: opts.floorY,
    });
    return basePts;
  }

  build(name: string, mats: MaterialLibrary): { group: THREE.Group; rig: AnimatedRig } {
    const group = new THREE.Group();
    group.name = name;
    if (this.entries.length === 0) {
      return { group, rig: { update: () => undefined } };
    }

    // Group dynamic ropes by material key for minimal draw calls
    const byMat = new Map<MaterialKey, DynamicRopeEntry[]>();
    for (const e of this.entries) {
      const list = byMat.get(e.mat) ?? [];
      list.push(e);
      byMat.set(e.mat, list);
    }

    interface PackedMesh {
      entries: DynamicRopeEntry[];
      pos: Float32Array;
      nrm: Float32Array;
      posAttr: THREE.BufferAttribute;
      nrmAttr: THREE.BufferAttribute;
      workPts: THREE.Vector3[][];
    }

    const packed: PackedMesh[] = [];
    const writeTube = (
      pts: THREE.Vector3[],
      radius: number,
      rSegs: number,
      pos: Float32Array,
      nrm: Float32Array,
      vOffset: number
    ): number => {
      const m = pts.length;
      let tx = 0, ty = 1, tz = 0;
      let nx = 1, ny = 0, nz = 0;
      let bx = 0, by = 0, bz = 1;
      for (let i = 0; i < m; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(m - 1, i + 1)];
        tx = next.x - prev.x;
        ty = next.y - prev.y;
        tz = next.z - prev.z;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;

        if (i === 0) {
          const rx = Math.abs(ty) < 0.9 ? 0 : 1;
          const ry = Math.abs(ty) < 0.9 ? 1 : 0;
          const rz = 0;
          nx = ty * rz - tz * ry;
          ny = tz * rx - tx * rz;
          nz = tx * ry - ty * rx;
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl; ny /= nl; nz /= nl;
        } else {
          const dot = nx * tx + ny * ty + nz * tz;
          nx -= tx * dot; ny -= ty * dot; nz -= tz * dot;
          const nl = Math.hypot(nx, ny, nz) || 1;
          nx /= nl; ny /= nl; nz /= nl;
        }
        bx = ty * nz - tz * ny;
        by = tz * nx - tx * nz;
        bz = tx * ny - ty * nx;

        const p = pts[i];
        for (let j = 0; j < rSegs; j++) {
          const a = (j / rSegs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const onx = ca * nx + sa * bx;
          const ony = ca * ny + sa * by;
          const onz = ca * nz + sa * bz;
          const k = (vOffset + i * rSegs + j) * 3;
          pos[k] = p.x + onx * radius;
          pos[k + 1] = p.y + ony * radius;
          pos[k + 2] = p.z + onz * radius;
          nrm[k] = onx;
          nrm[k + 1] = ony;
          nrm[k + 2] = onz;
        }
      }
      return vOffset + m * rSegs;
    };

    for (const [matKey, list] of byMat.entries()) {
      let totalVerts = 0;
      const indices: number[] = [];
      for (const e of list) {
        const m = e.basePts.length;
        const rSegs = e.radialSegs;
        for (let i = 0; i < m - 1; i++) {
          for (let j = 0; j < rSegs; j++) {
            const jn = (j + 1) % rSegs;
            const a = totalVerts + i * rSegs + j;
            const b = totalVerts + i * rSegs + jn;
            const c = totalVerts + (i + 1) * rSegs + jn;
            const d = totalVerts + (i + 1) * rSegs + j;
            indices.push(a, b, c, a, c, d);
          }
        }
        totalVerts += m * rSegs;
      }

      const pos = new Float32Array(totalVerts * 3);
      const nrm = new Float32Array(totalVerts * 3);
      const workPts = list.map((e) => e.basePts.map((p) => p.clone()));
      let off = 0;
      for (const e of list) {
        off = writeTube(e.basePts, e.radius, e.radialSegs, pos, nrm, off);
      }
      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(pos, 3);
      const nrmAttr = new THREE.BufferAttribute(nrm, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      nrmAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', posAttr);
      geo.setAttribute('normal', nrmAttr);
      geo.setIndex(
        totalVerts < 65535
          ? new THREE.Uint16BufferAttribute(indices, 1)
          : new THREE.Uint32BufferAttribute(indices, 1)
      );
      geo.computeBoundingSphere();

      const mesh = new THREE.Mesh(geo, mats.get(matKey));
      mesh.name = `${name}_${matKey}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.materialKey = matKey;
      mesh.frustumCulled = false; // avoids popping while swaying gently
      group.add(mesh);

      packed.push({ entries: list, pos, nrm, posAttr, nrmAttr, workPts });
    }

    const rig: AnimatedRig = {
      update: (elapsed: number) => {
        for (const pm of packed) {
          let off = 0;
          for (let ei = 0; ei < pm.entries.length; ei++) {
            const e = pm.entries[ei];
            const wPts = pm.workPts[ei];
            const m = e.basePts.length;
            const w1 = Math.sin(elapsed * e.freq + e.phase);
            const w2 = Math.sin(elapsed * e.freq * 1.73 - e.phase * 0.6) * 0.42;
            const gust = 0.72 + 0.28 * Math.sin(elapsed * 0.37 + e.phase * 0.2);
            for (let i = 0; i < m; i++) {
              const bp = e.basePts[i];
              const wp = wPts[i];
              if (i === 0 || (e.kind === 'catenary' && i === m - 1)) {
                wp.copy(bp);
                continue;
              }
              if (e.floorY !== undefined && bp.y <= e.floorY + 0.04) {
                wp.copy(bp);
                continue;
              }
              const t = i / (m - 1);
              const env = e.kind === 'catenary' ? Math.sin(t * Math.PI) : Math.pow(t, 1.35);
              const sway = (w1 + w2 * Math.sin(t * Math.PI * 2)) * e.swayAmp * env * gust;
              const swayZ = (w2 * 0.8 + Math.cos(elapsed * e.freq * 0.85 + e.phase + t * 2.2) * 0.35) * e.swayAmp * env * gust;
              wp.set(
                bp.x + sway,
                bp.y - Math.abs(sway) * 0.14 * env,
                bp.z + swayZ
              );
              if (e.floorY !== undefined && wp.y < e.floorY) wp.y = e.floorY;
            }
            off = writeTube(wPts, e.radius, e.radialSegs, pm.pos, pm.nrm, off);
          }
          pm.posAttr.needsUpdate = true;
          pm.nrmAttr.needsUpdate = true;
        }
      },
    };

    return { group, rig };
  }
}

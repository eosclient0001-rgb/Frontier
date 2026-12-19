import * as THREE from 'three';
import { MeshBatcher, v3 } from './geom';
import { clamp, createRng, lerp } from './rng';
import type {
  AnimatedRig,
  BreakableTriggerMeta,
  RaceController,
  RacePortal,
  RaceTrackData,
} from './types';

interface BreakableShardState {
  obj: THREE.Object3D;
  restPos: THREE.Vector3;
  restRot: THREE.Euler;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  dropY: number;
}

interface BreakableGapState {
  id: string;
  meta: BreakableTriggerMeta;
  group: THREE.Group;
  worldCenter: THREE.Vector3;
  triggerRadius: number;
  broken: boolean;
  shards: BreakableShardState[];
}

/**
 * Discovers all `Breakable_DeckGap_*` nodes placed inside `root`, builds the non-exported
 * translucent procedural racing-path ribbon + chevron gates + portal arch markers, and
 * returns a `RaceController` + `AnimatedRig` powering:
 * - Toggling the glowing `Race Path` ribbon overlay (excluded from `.glb` export!).
 * - Exploding/restoring every individual fractured plank/grate shard on demand (`Break Gaps`)
 *   OR automatically as the `Drive Test` camera smashes straight through a gap!
 * - Smooth `Drive Test` spline ride straight through ship breach tunnels & deck drops!
 */
/**
 * Reads a ship's local-space `userData.tunnelPortal` metadata and transforms it
 * into world-space `RacePortal` coordinates (optionally reversing entry/exit).
 */
export function extractWorldPortal(obj: THREE.Object3D, reverse = false): RacePortal | null {
  obj.updateMatrixWorld(true);
  const raw = obj.userData?.tunnelPortal as RacePortal | undefined;
  if (!raw) return null;
  const e = v3(...raw.entry).applyMatrix4(obj.matrixWorld);
  const c = v3(...raw.center).applyMatrix4(obj.matrixWorld);
  const x = v3(...raw.exit).applyMatrix4(obj.matrixWorld);
  return {
    id: raw.id,
    ship: raw.ship,
    kind: raw.kind,
    entry: reverse ? [x.x, x.y, x.z] : [e.x, e.y, e.z],
    center: [c.x, c.y, c.z],
    exit: reverse ? [e.x, e.y, e.z] : [x.x, x.y, x.z],
    width: raw.width,
    height: raw.height,
  };
}

export function buildRaceTrackSystem(
  sceneName: string,
  root: THREE.Group,
  waypoints: [number, number, number][],
  portals: RacePortal[],
  closed: boolean,
  isOcean: boolean
): {
  overlayGroup: THREE.Group;
  trackData: RaceTrackData;
  controller: RaceController;
  rig: AnimatedRig;
} {
  root.updateMatrixWorld(true);

  // 1. Collect all `Breakable_DeckGap_*` nodes & record world-space trigger metadata
  const gaps: BreakableGapState[] = [];
  const breakableMetas: BreakableTriggerMeta[] = [];
  const tmpBox = new THREE.Box3();
  const tmpCenter = new THREE.Vector3();
  const tmpSize = new THREE.Vector3();

  root.traverse((obj) => {
    const info = obj.userData?.breakableGap as
      | { id: string; ship: string; style: 'steel-grate' | 'wood-planks' | 'glass-atrium'; size: [number, number, number]; nodeName: string }
      | undefined;
    if (!info || !(obj instanceof THREE.Group)) return;

    tmpBox.setFromObject(obj);
    tmpBox.getCenter(tmpCenter);
    tmpBox.getSize(tmpSize);

    const meta: BreakableTriggerMeta = {
      id: info.id,
      ship: info.ship,
      style: info.style,
      center: [+tmpCenter.x.toFixed(2), +tmpCenter.y.toFixed(2), +tmpCenter.z.toFixed(2)],
      size: [+tmpSize.x.toFixed(2), +Math.max(0.4, tmpSize.y).toFixed(2), +tmpSize.z.toFixed(2)],
      nodeName: info.nodeName,
    };
    breakableMetas.push(meta);

    const shards: BreakableShardState[] = [];
    for (const child of obj.children) {
      if (!child.userData?.breakableShard) continue;
      const rng = createRng((child.userData.shardSeed as number) ?? 13);
      shards.push({
        obj: child,
        restPos: child.position.clone(),
        restRot: child.rotation.clone(),
        vel: v3((rng() - 0.5) * 4.8, -lerp(2.2, 5.2, rng()), (rng() - 0.5) * 4.8),
        angVel: v3((rng() - 0.5) * 7.5, (rng() - 0.5) * 6.0, (rng() - 0.5) * 7.5),
        dropY: 0,
      });
    }
    gaps.push({
      id: info.id,
      meta,
      group: obj,
      worldCenter: tmpCenter.clone(),
      triggerRadius: Math.max(tmpSize.x, tmpSize.z) * 0.72 + 2.2,
      broken: false,
      shards,
    });
  });

  // 2. Smooth Catmull-Rom racing spline
  const ctrlPts = waypoints.map(([x, y, z]) => v3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(ctrlPts, closed, 'catmullrom', 0.42);
  const totalLen = Math.max(1, curve.getLength());

  // 3. Non-exported procedural translucent racing-ribbon overlay + chevrons + tunnel arches
  const overlayGroup = new THREE.Group();
  overlayGroup.name = 'FX_RacePathOverlay';
  overlayGroup.visible = false; // clean beauty by default; toggled via Race Path / Drive Test!

  const accentHex = isOcean ? '#38bdf8' : '#fbbf24';
  const gateHex = '#fb7185';
  const ribbonMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const lineMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const gateMat = new THREE.MeshBasicMaterial({
    color: gateHex,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const samples = Math.min(260, Math.max(60, Math.round(totalLen * 1.1)));
  const rPos: number[] = [];
  const rIdx: number[] = [];
  const halfW = closed ? 1.55 : 1.05;
  const up = v3(0, 1, 0);

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const side = new THREE.Vector3().crossVectors(tan, up);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    rPos.push(
      p.x - side.x * halfW, p.y + 0.12, p.z - side.z * halfW,
      p.x + side.x * halfW, p.y + 0.12, p.z + side.z * halfW
    );
    if (i < samples) {
      const a = i * 2;
      rIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  rGeo.setIndex(rIdx);
  const rMesh = new THREE.Mesh(rGeo, ribbonMat);
  rMesh.name = 'RaceRibbon';
  overlayGroup.add(rMesh);

  // Directional floating chevrons spaced every ~9 m
  const chevCount = Math.max(6, Math.round(totalLen / 9.5));
  const chevB = new MeshBatcher();
  for (let i = 0; i < chevCount; i++) {
    const t = (i + 0.5) / chevCount;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const side = new THREE.Vector3().crossVectors(tan, up);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const y = p.y + 0.42;
    chevB.addTube(
      'radome_white',
      [
        v3(p.x - side.x * halfW * 0.72, y, p.z - side.z * halfW * 0.72),
        v3(p.x + tan.x * 1.15, y + 0.08, p.z + tan.z * 1.15),
        v3(p.x + side.x * halfW * 0.72, y, p.z + side.z * halfW * 0.72),
      ],
      0.09,
      4,
      true,
      true
    );
  }
  const chevGrp = new THREE.Group();
  const dummyMats = { get: () => lineMat } as unknown as Parameters<MeshBatcher['build']>[1];
  const chevBuilt = chevB.build('RaceChevrons', dummyMats);
  chevBuilt.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  chevGrp.add(chevBuilt);
  overlayGroup.add(chevGrp);

  // Portal arch frames around every drive-through hull tunnel & breakable deck gap!
  const gateB = new MeshBatcher();
  for (const pt of portals) {
    const c = v3(...pt.center);
    const fwd = v3(pt.exit[0] - pt.entry[0], 0, pt.exit[2] - pt.entry[2]);
    if (fwd.lengthSq() < 1e-4) fwd.set(1, 0, 0);
    fwd.normalize();
    const side = new THREE.Vector3().crossVectors(fwd, up).normalize();
    const hw = pt.width * 0.46;
    const hh = pt.height * 0.48;
    const archPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI;
      archPts.push(c.clone().addScaledVector(side, Math.cos(a) * hw).add(v3(0, -hh * 0.55 + Math.sin(a) * hh * 1.35, 0)));
    }
    gateB.addTube('radome_white', archPts, 0.14, 5, true, true);
  }
  const gateDummy = { get: () => gateMat } as unknown as Parameters<MeshBatcher['build']>[1];
  const gateBuilt = gateB.build('RacePortalGates', gateDummy);
  gateBuilt.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  overlayGroup.add(gateBuilt);

  // 4. Drive-test follow-rail state
  let driveMode = false;
  let driveDist = 0;
  const driveSpeed = closed ? 15.5 : 8.5;
  const curPos = new THREE.Vector3();
  const curLook = new THREE.Vector3();

  // Simple shatter physics tick (drops shards ~4.8m below rest with tumble & scatter)
  const triggerBreak = (id?: string) => {
    for (const g of gaps) {
      if (id && g.id !== id) continue;
      if (g.broken) continue;
      g.broken = true;
      for (const sh of g.shards) {
        const rng = createRng((sh.obj.userData.shardSeed as number) ?? 13);
        sh.vel.set((rng() - 0.5) * 4.6, lerp(-0.8, 2.2, rng()), (rng() - 0.5) * 4.6);
        sh.angVel.set((rng() - 0.5) * 8.0, (rng() - 0.5) * 6.5, (rng() - 0.5) * 8.0);
        sh.dropY = 0;
      }
    }
  };

  const restoreAll = () => {
    for (const g of gaps) {
      g.broken = false;
      for (const sh of g.shards) {
        sh.obj.position.copy(sh.restPos);
        sh.obj.rotation.copy(sh.restRot);
        sh.dropY = 0;
      }
    }
  };

  const rig: AnimatedRig = {
    update(elapsed, dt) {
      const cdt = Math.min(dt, 0.05);
      // Subtle pulsing glow on visible race path
      if (overlayGroup.visible) {
        ribbonMat.opacity = 0.34 + 0.12 * Math.sin(elapsed * 2.8);
      }
      // Step shattered breakable deck-gap shards
      for (const g of gaps) {
        if (!g.broken) continue;
        for (const sh of g.shards) {
          if (sh.dropY < -5.2) continue;
          sh.vel.y -= 14.5 * cdt;
          sh.obj.position.addScaledVector(sh.vel, cdt);
          sh.obj.rotation.x += sh.angVel.x * cdt;
          sh.obj.rotation.y += sh.angVel.y * cdt;
          sh.obj.rotation.z += sh.angVel.z * cdt;
          sh.dropY = sh.obj.position.y - sh.restPos.y;
        }
      }
      // Advance Drive Test camera along circuit & auto-shatter breakable gaps on arrival!
      if (driveMode) {
        driveDist += driveSpeed * cdt;
        if (closed) {
          driveDist %= totalLen;
          if (driveDist < driveSpeed * cdt * 1.5) restoreAll();
        } else if (driveDist >= totalLen) {
          driveDist = 0;
          restoreAll();
        }
        const u = clamp(driveDist / totalLen, 0, 1);
        const uAhead = closed ? ((driveDist + 7.5) % totalLen) / totalLen : clamp((driveDist + 7.5) / totalLen, 0, 1);
        const p = curve.getPointAt(u);
        const la = curve.getPointAt(uAhead);
        curPos.set(p.x, p.y + 1.95, p.z);
        curLook.set(la.x, la.y + 1.55, la.z);

        for (const g of gaps) {
          if (!g.broken && p.distanceTo(g.worldCenter) < g.triggerRadius) {
            triggerBreak(g.id);
          }
        }
      }
    },
  };

  const controller: RaceController = {
    setShowPath(visible) {
      overlayGroup.visible = visible;
    },
    triggerBreak,
    restoreAll,
    isAnyBroken() {
      return gaps.some((g) => g.broken);
    },
    setDriveMode(active) {
      driveMode = active;
      if (active) {
        driveDist = 0;
        restoreAll();
        overlayGroup.visible = true;
        const p0 = curve.getPointAt(0);
        const p1 = curve.getPointAt(Math.min(1, 7.5 / totalLen));
        curPos.set(p0.x, p0.y + 1.95, p0.z);
        curLook.set(p1.x, p1.y + 1.55, p1.z);
      }
    },
    isDriveMode() {
      return driveMode;
    },
    getDrivePose() {
      return driveMode ? { pos: curPos, look: curLook } : null;
    },
  };

  const trackData: RaceTrackData = {
    scene: sceneName,
    closed,
    waypoints: waypoints.map(([x, y, z]) => [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)]),
    portals,
    breakables: breakableMetas,
  };

  void lerp;
  return { overlayGroup, trackData, controller, rig };
}

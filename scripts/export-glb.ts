import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { buildDropshipC17 } from '../src/scene/aircraftC17';
import { buildAirlinerJet, buildTurboprop } from '../src/scene/aircraftCommercial';
import { buildMilitaryCargo } from '../src/scene/aircraftMilitary';
import {
  buildB17Fortress,
  buildBf109,
  buildP38Lightning,
  buildSpitfire,
  buildWW2Fighter,
  buildWW2Transport,
} from '../src/scene/aircraftWW2';
import { buildAssetTurntableScene } from '../src/scene/buildAssetScene';
import { buildTank } from '../src/scene/tankModels';
import { buildDesertScene } from '../src/scene/buildDesertScene';
import { buildOceanScene } from '../src/scene/buildOceanScene';
import {
  buildPlaneArcticScene,
  buildPlaneCityScene,
  buildPlaneDesertScene,
  buildPlaneJungleScene,
} from '../src/scene/buildPlaneScenes';
import { buildTrainCityScene, buildTrainDesertScene, buildTrainForestScene } from '../src/scene/buildTrainScenes';
import { computeSceneStats } from '../src/scene/geom';
import { MaterialLibrary, MATERIAL_SPECS } from '../src/scene/materials';
import { buildNavalCorvette, buildOilTanker, buildSubmarine } from '../src/scene/modernFleet';
import { buildModernFreighter } from '../src/scene/modernShip';
import { buildIcebreaker, buildOceanLiner } from '../src/scene/moreModernFleet';
import { buildChineseJunk, buildRomanTrireme } from '../src/scene/moreOldFleet';
import { buildBrigantine, buildCaravel, buildVikingLongship } from '../src/scene/oldFleet';
import { buildOldGalleon } from '../src/scene/oldShip';
import { registerSolidArcGlb, SOLIDARC_AIRCRAFT_KEYS } from '../src/scene/solidArcLoader';
import { BUILDING_KEYS, getBuildingEntry, registerBuildingExhibitBuffers } from '../src/scene/buildingExhibits';
import { COMMS_KEYS, registerCommsExhibitBuffers } from '../src/scene/commsExhibits';
import { buildTrainByClass } from '../src/scene/trainFreight';
import { DEFAULT_DAMAGE, type BuiltScene, type DamageConfig } from '../src/scene/types';

// Minimal FileReader polyfill for Three.js GLTFExporter binary mode in Node.js
if (typeof (globalThis as Record<string, unknown>).FileReader === 'undefined') {
  class NodeFileReader {
    result: ArrayBuffer | string | null = null;
    onloadend: (() => void) | null = null;
    onerror: ((err: unknown) => void) | null = null;
    readAsArrayBuffer(blob: Blob): void {
      blob
        .arrayBuffer()
        .then((ab) => {
          this.result = ab;
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
    readAsDataURL(blob: Blob): void {
      blob
        .arrayBuffer()
        .then((ab) => {
          const b64 = Buffer.from(ab).toString('base64');
          this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
          this.onloadend?.();
        })
        .catch((err) => this.onerror?.(err));
    }
  }
  (globalThis as Record<string, unknown>).FileReader = NodeFileReader;
}

function readNumFlag(name: string, fallback: number): number {
  const idx = process.argv.indexOf(name);
  if (idx >= 0 && process.argv[idx + 1] !== undefined) {
    const v = Number(process.argv[idx + 1]);
    if (Number.isFinite(v)) return v;
  }
  return fallback;
}

const outDir = path.resolve(process.cwd(), 'exports');
fs.mkdirSync(outDir, { recursive: true });

async function writeGlb(
  obj: THREE.Object3D,
  fileName: string,
  animations?: THREE.AnimationClip[]
): Promise<{ bytes: number; tris: number; mats: number }> {
  obj.updateMatrixWorld(true);
  const exporter = new GLTFExporter();
  const ab = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      obj,
      (res) => {
        if (res instanceof ArrayBuffer) resolve(res);
        else reject(new Error('GLTFExporter did not return ArrayBuffer'));
      },
      (err) => reject(err),
      {
        binary: true,
        onlyVisible: !(animations && animations.length > 0),
        trs: Boolean(animations && animations.length > 0),
        ...(animations && animations.length > 0 ? { animations } : {}),
      }
    );
  });
  const fullPath = path.join(outDir, fileName);
  fs.writeFileSync(fullPath, Buffer.from(ab));
  const stats = computeSceneStats(obj);
  return { bytes: ab.byteLength, tris: stats.triangles, mats: stats.materials };
}

function dumpSceneForPreview(scene: BuiltScene, dumpPath: string): void {
  scene.root.updateMatrixWorld(true);
  scene.fxGroup.updateMatrixWorld(true);
  const floats: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const instM = new THREE.Matrix4();
  const combM = new THREE.Matrix4();

  const collect = (container: THREE.Object3D) => {
    container.traverseVisible((obj) => {
      if (!obj.visible) return;
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat || !('isMeshStandardMaterial' in mat) || !mat.isMeshStandardMaterial) return;
      const geo = mesh.geometry;
      const pos = geo.getAttribute('position');
      const nrm = geo.getAttribute('normal');
      if (!pos || !nrm) return;
      const idx = geo.index;
      const col = mat.color;
      const r = col.r, g = col.g, b = col.b;
      const rough = mat.roughness;
      const metal = mat.metalness;
      const ds = mat.side === THREE.DoubleSide ? 1.0 : 0.0;

      const emitWithMatrix = (mw: THREE.Matrix4) => {
        nm.getNormalMatrix(mw);
        const triCount = idx ? idx.count / 3 : pos.count / 3;
        for (let t = 0; t < triCount; t++) {
          for (let k = 0; k < 3; k++) {
            const vi = idx ? idx.getX(t * 3 + k) : t * 3 + k;
            p.fromBufferAttribute(pos, vi).applyMatrix4(mw);
            n.fromBufferAttribute(nrm, vi).applyMatrix3(nm).normalize();
            floats.push(p.x, p.y, p.z, n.x, n.y, n.z);
          }
          floats.push(r, g, b, rough, metal, ds);
        }
      };

      const im = obj as THREE.InstancedMesh;
      if (im.isInstancedMesh) {
        for (let i = 0; i < im.count; i++) {
          im.getMatrixAt(i, instM);
          combM.multiplyMatrices(mesh.matrixWorld, instM);
          emitWithMatrix(combM);
        }
      } else {
        emitWithMatrix(mesh.matrixWorld);
      }
    });
  };
  collect(scene.root);
  if (scene.isTurntable) collect(scene.fxGroup);

  const triCount = floats.length / 24;
  const buf = Buffer.allocUnsafe(4 + floats.length * 4);
  buf.writeUInt32LE(triCount, 0);
  new Float32Array(buf.buffer, buf.byteOffset + 4, floats.length).set(floats);
  fs.writeFileSync(dumpPath, buf);
}

async function main(): Promise<void> {
  const dumpOnly = process.argv.includes('--dump-preview');
  const dumpPlanes = process.argv.includes('--dump-planes');
  const dumpTrains = process.argv.includes('--dump-trains');
  const dumpTanks = process.argv.includes('--dump-tanks');
  const dumpComms = process.argv.includes('--dump-comms');
  const dumpBuildings = process.argv.includes('--dump-buildings');
  const skipGlb = process.argv.includes('--no-glb');
  const damage: DamageConfig = {
    seed: Math.round(readNumFlag('--damage-seed', DEFAULT_DAMAGE.seed)),
    severity: Math.min(1, Math.max(0.25, readNumFlag('--severity', DEFAULT_DAMAGE.severity))),
  };
  console.log(`Building Frontier v17 (Aircraft + Trains + Tanks + 8 Comms + 24 C++20 Buildings, Cities & Spline Roads) (seed=${damage.seed}, severity=${damage.severity})...`);

  const needPlanes = !skipGlb || dumpPlanes;
  const needShips = !skipGlb || dumpOnly;
  const needTrains = !skipGlb || dumpTrains;
  const needComms = !skipGlb || dumpComms;
  const needBuildings = !skipGlb || dumpBuildings;

  if (needPlanes) {
    // Load all 10 pre-built SolidArc CAD aircraft `.glb` packs from public/cad/
    const cadDir = path.join(process.cwd(), 'public', 'cad');
    for (const key of SOLIDARC_AIRCRAFT_KEYS) {
      const buf = fs.readFileSync(path.join(cadDir, `${key}.glb`));
      registerSolidArcGlb(key, new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
    }
  }
  if (needComms) {
    const exDir = path.join(process.cwd(), 'public', 'exhibits');
    for (const key of COMMS_KEYS) {
      const buf = fs.readFileSync(path.join(exDir, `${key}.glb`));
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const wirePath = path.join(exDir, `${key}.wires.json`);
      const wireTxt = fs.existsSync(wirePath) ? fs.readFileSync(wirePath, 'utf-8') : '';
      registerCommsExhibitBuffers(key, ab, wireTxt);
    }
  }
  if (needBuildings) {
    const bDir = path.join(process.cwd(), 'public', 'buildings');
    for (const key of BUILDING_KEYS) {
      const buf = fs.readFileSync(path.join(bDir, `${key}.glb`));
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const fracPath = path.join(bDir, `${key}.fracture.bin`);
      let fab: ArrayBuffer | null = null;
      if (fs.existsSync(fracPath)) {
        const fb = fs.readFileSync(fracPath);
        fab = fb.buffer.slice(fb.byteOffset, fb.byteOffset + fb.byteLength);
      }
      registerBuildingExhibitBuffers(key, ab, fab);
    }
  }

  const mats = new MaterialLibrary();
  const planeDesert = needPlanes ? buildPlaneDesertScene(mats, damage) : null;
  const planeJungle = needPlanes ? buildPlaneJungleScene(mats, damage) : null;
  const planeArctic = needPlanes ? buildPlaneArcticScene(mats, damage) : null;
  const planeCity = needPlanes ? buildPlaneCityScene(mats, damage) : null;
  const trainCity = needTrains ? buildTrainCityScene(mats, damage) : null;
  const trainDesert = needTrains ? buildTrainDesertScene(mats, damage) : null;
  const trainForest = needTrains ? buildTrainForestScene(mats, damage) : null;
  const desert = needShips ? buildDesertScene(mats, damage) : null;
  const ocean = needShips ? buildOceanScene(mats, damage) : null;

  if (dumpPlanes && planeDesert && planeJungle && planeArctic && planeCity) {
    fs.mkdirSync('/tmp/frontier_preview', { recursive: true });
    const list: Array<[string, BuiltScene]> = [
      ['plane_desert', planeDesert],
      ['plane_jungle', planeJungle],
      ['plane_arctic', planeArctic],
      ['plane_city', planeCity],
      ['air_ww2_fighter', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'ww2-fighter', aircraftVariant: 'desert', damage })],
      ['air_ww2_spitfire', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'ww2-spitfire', aircraftVariant: 'desert', damage })],
      ['air_ww2_p38', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'ww2-p38', aircraftVariant: 'desert', damage })],
      ['air_ww2_bf109', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'ww2-bf109', aircraftVariant: 'arctic', damage })],
      ['air_ww2_c47', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'ww2-transport', aircraftVariant: 'desert', damage })],
      ['air_ww2_b17', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'ww2-b17', aircraftVariant: 'city', damage })],
      ['air_airliner', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'airliner-jet', aircraftVariant: 'desert', damage })],
      ['air_turboprop', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'turboprop', aircraftVariant: 'desert', damage })],
      ['air_cargo', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'military-cargo', aircraftVariant: 'arctic', damage })],
      ['air_c17_closed', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'military-dropship', aircraftVariant: 'city', rampMode: 'closed', rampPose: 'closed', damage })],
      ['air_c17_airdrop', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'military-dropship', aircraftVariant: 'city', rampMode: 'airdrop', rampPose: 'airdrop', damage })],
      ['air_c17_ground', buildAssetTurntableScene(mats, 'aircraft', 'desert', { aircraftClass: 'military-dropship', aircraftVariant: 'city', rampMode: 'ground', rampPose: 'ground', damage })],
    ];
    const camMap: Record<string, { cameras: BuiltScene['cameras']; mood: BuiltScene['moods'][0] }> = {};
    for (const [key, sc] of list) {
      dumpSceneForPreview(sc, `/tmp/frontier_preview/${key}.bin`);
      camMap[key] = { cameras: sc.cameras, mood: sc.moods[0] };
      console.log(`  preview ${key}: ${sc.stats.triangles} tris, ${sc.raceTrack?.portals.length ?? 0} portals, ${sc.raceTrack?.breakables.length ?? 0} breakables`);
    }
    fs.writeFileSync('/tmp/frontier_preview/planes_cameras.json', JSON.stringify(camMap, null, 2));
  }

  if (dumpComms) {
    fs.mkdirSync('/tmp/frontier_preview', { recursive: true });
    const cCam: Record<string, { cameras: BuiltScene['cameras']; mood: BuiltScene['moods'][0] }> = {};
    for (const ck of COMMS_KEYS) {
      const sc = buildAssetTurntableScene(mats, 'comms', 'desert', {
        commsClass: ck,
        commsWindSpeed: 10.5,
        commsWiresLive: true,
        commsTrackActive: false,
      });
      // Advance live Verlet wire sim 45 ticks so previews show natural wind-swayed cables!
      for (let i = 0; i < 45; i++) {
        for (const rig of sc.animated) rig.update(i * 0.025, 0.025);
      }
      dumpSceneForPreview(sc, `/tmp/frontier_preview/${ck}.bin`);
      const mood = sc.moods.find((m) => m.id === sc.defaultMoodId) ?? sc.moods[0];
      cCam[ck] = { cameras: sc.cameras, mood };
      console.log(`  preview ${ck}: ${sc.stats.triangles} tris, wires=${sc.commsController?.getWireCount() ?? 0}`);
    }
    fs.writeFileSync('/tmp/frontier_preview/comms_cameras.json', JSON.stringify(cCam, null, 2));
  }

  if (dumpBuildings) {
    fs.mkdirSync('/tmp/frontier_preview', { recursive: true });
    const bCam: Record<string, { cameras: BuiltScene['cameras']; mood: BuiltScene['moods'][0] }> = {};
    for (const bk of BUILDING_KEYS) {
      const sc = buildAssetTurntableScene(mats, 'building', 'desert', {
        buildingClass: bk,
        buildingShowBlastSphere: false,
        buildingCranesActive: false,
        buildingPotholeLevel: bk.startsWith('road_') ? 2 : 1,
        buildingShowSplines: false,
      });
      dumpSceneForPreview(sc, `/tmp/frontier_preview/${bk}.bin`);
      const mood = sc.moods.find((m) => m.id === sc.defaultMoodId) ?? sc.moods[0];
      bCam[bk] = { cameras: sc.cameras, mood };
      const shards = sc.buildingController?.getShardCount() ?? 0;
      console.log(`  preview ${bk.padEnd(26)} ${String(sc.stats.triangles).padStart(7)} tris${shards ? ` | ${shards} shards` : ''}`);
    }
    // Also dump spline-viz overlay frame of road_stress_junctions!
    const scSpl = buildAssetTurntableScene(mats, 'building', 'desert', {
      buildingClass: 'road_stress_junctions',
      buildingShowSplines: true,
      buildingPotholeLevel: 2,
    });
    dumpSceneForPreview(scSpl, '/tmp/frontier_preview/road_stress_junctions_splines.bin');
    bCam['road_stress_junctions_splines'] = bCam['road_stress_junctions'];
    // Also dump mid-detonation (t=0.85s) & noisy-UV-sphere boolean preview frames of bldg_ruin_corner!
    const scMid = buildAssetTurntableScene(mats, 'building', 'desert', { buildingClass: 'bldg_ruin_corner', buildingShowBlastSphere: false });
    scMid.buildingController?.setTime(0.85);
    dumpSceneForPreview(scMid, '/tmp/frontier_preview/bldg_ruin_corner_mid.bin');
    bCam['bldg_ruin_corner_mid'] = bCam['bldg_ruin_corner'];

    const scSph = buildAssetTurntableScene(mats, 'building', 'desert', { buildingClass: 'bldg_ruin_corner', buildingShowBlastSphere: true });
    scSph.buildingController?.setIntact();
    dumpSceneForPreview(scSph, '/tmp/frontier_preview/bldg_ruin_corner_sphere.bin');
    bCam['bldg_ruin_corner_sphere'] = bCam['bldg_ruin_corner'];

    fs.writeFileSync('/tmp/frontier_preview/buildings_cameras.json', JSON.stringify(bCam, null, 2));
  }

  if (dumpTanks) {
    fs.mkdirSync('/tmp/frontier_preview', { recursive: true });
    const tankKeys = [
      'r50-viper', 'c105-strider', 'lx120-lynx',
      'l120-paladin', 'm1x-vanguard', 't94-volkov', 'arc-valkyrie',
      'tiger-ironclad', 'm140-kodiak', 'obj295-monolith',
    ] as const;
    const tkCam: Record<string, { cameras: BuiltScene['cameras']; mood: BuiltScene['moods'][0] }> = {};
    for (const tk of tankKeys) {
      for (const [suffix, skirts, mode, steps] of [
        ['hero', true, 'bumps', 28],
        ['exposed', false, 'bumps', 28],
      ] as const) {
        const sc = buildAssetTurntableScene(mats, 'tank', 'desert', {
          tankClass: tk,
          tankVariant: 'standard',
          tankDriveMode: mode,
          tankSkirts: skirts,
          tankTurretSweep: false,
          damage,
        });
        for (let i = 0; i < steps; i++) {
          for (const rig of sc.animated) rig.update(i * 0.033, 0.033);
        }
        const key = `tank_${tk.replace(/-/g, '_')}_${suffix}`;
        dumpSceneForPreview(sc, `/tmp/frontier_preview/${key}.bin`);
        tkCam[key] = { cameras: sc.cameras, mood: sc.moods[0] };
        console.log(`  preview ${key}: ${sc.stats.triangles} tris`);
      }
    }
    fs.writeFileSync('/tmp/frontier_preview/tanks_cameras.json', JSON.stringify(tkCam, null, 2));
  }

  if (dumpTrains && trainCity && trainDesert && trainForest) {
    fs.mkdirSync('/tmp/frontier_preview', { recursive: true });
    const tList: Array<[string, BuiltScene]> = [
      ['train_city', trainCity],
      ['train_desert', trainDesert],
      ['train_forest', trainForest],
      ['tr_diesel_clean', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'diesel-loco', trainVariant: 'clean', trainCondition: 'intact', damage })],
      ['tr_steam_clean', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'steam-loco', trainVariant: 'clean', trainCondition: 'intact', damage })],
      ['tr_tender_clean', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'steam-tender', trainVariant: 'clean', trainCondition: 'intact', damage })],
      ['tr_bullet_clean', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'bullet-train', trainVariant: 'clean', trainCondition: 'intact', damage })],
      ['tr_electric_clean', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'electric-loco', trainVariant: 'clean', trainCondition: 'intact', damage })],
      ['tr_f7_clean', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'emd-f7', trainVariant: 'clean', trainCondition: 'intact', damage })],
      ['tr_charger_clean', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'passenger-diesel', trainVariant: 'clean', trainCondition: 'intact', damage })],
      ['tr_switcher_clean', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'switcher-loco', trainVariant: 'clean', trainCondition: 'intact', damage })],
      ['tr_diesel_desert', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'diesel-loco', trainVariant: 'desert', trainCondition: 'abandoned', damage })],
      ['tr_subway_city', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'subway-emu', trainVariant: 'city', trainCondition: 'abandoned', damage })],
      ['tr_coach_forest', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'passenger-coach', trainVariant: 'forest', trainCondition: 'abandoned', damage })],
      ['tr_boxcar_desert', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'boxcar', trainVariant: 'desert', trainCondition: 'wrecked', damage })],
      ['tr_tank_desert', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'tank-car', trainVariant: 'desert', trainCondition: 'abandoned', damage })],
      ['tr_flatcar_city', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'flatcar', trainVariant: 'city', trainCondition: 'abandoned', damage })],
      ['tr_hopper_forest', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'hopper-car', trainVariant: 'forest', trainCondition: 'abandoned', damage })],
      ['tr_caboose_forest', buildAssetTurntableScene(mats, 'train', 'desert', { trainClass: 'caboose', trainVariant: 'forest', trainCondition: 'abandoned', damage })],
    ];
    const tCamMap: Record<string, { cameras: BuiltScene['cameras']; mood: BuiltScene['moods'][0] }> = {};
    for (const [key, sc] of tList) {
      dumpSceneForPreview(sc, `/tmp/frontier_preview/${key}.bin`);
      tCamMap[key] = { cameras: sc.cameras, mood: sc.moods[0] };
      console.log(`  preview ${key}: ${sc.stats.triangles} tris, ${sc.raceTrack?.portals.length ?? 0} portals, ${sc.raceTrack?.breakables.length ?? 0} breakables`);
    }
    fs.writeFileSync('/tmp/frontier_preview/trains_cameras.json', JSON.stringify(tCamMap, null, 2));
  }

  if (dumpOnly && desert && ocean) {
    fs.mkdirSync('/tmp/frontier_preview', { recursive: true });
    dumpSceneForPreview(desert, '/tmp/frontier_preview/desert.bin');
    dumpSceneForPreview(ocean, '/tmp/frontier_preview/ocean.bin');
    const turntables: Array<[string, BuiltScene]> = [
      ['modern_freighter', buildAssetTurntableScene(mats, 'modern', 'desert', { modernClass: 'freighter', damage })],
      ['modern_tanker', buildAssetTurntableScene(mats, 'modern', 'desert', { modernClass: 'tanker', damage })],
      ['modern_corvette', buildAssetTurntableScene(mats, 'modern', 'desert', { modernClass: 'corvette', damage })],
      ['modern_submarine', buildAssetTurntableScene(mats, 'modern', 'desert', { modernClass: 'submarine', damage })],
      ['modern_icebreaker', buildAssetTurntableScene(mats, 'modern', 'desert', { modernClass: 'icebreaker', damage })],
      ['modern_liner', buildAssetTurntableScene(mats, 'modern', 'desert', { modernClass: 'liner', damage })],
      ['old_galleon', buildAssetTurntableScene(mats, 'old', 'desert', { oldClass: 'galleon', damage })],
      ['old_junk', buildAssetTurntableScene(mats, 'old', 'desert', { oldClass: 'junk', damage })],
      ['old_trireme', buildAssetTurntableScene(mats, 'old', 'desert', { oldClass: 'trireme', damage })],
    ];
    const camMap: Record<string, { cameras: BuiltScene['cameras']; mood: BuiltScene['moods'][0] }> = {
      desert: { cameras: desert.cameras, mood: desert.moods[0] },
      ocean: { cameras: ocean.cameras, mood: ocean.moods[0] },
    };
    for (const [key, sc] of turntables) {
      dumpSceneForPreview(sc, `/tmp/frontier_preview/${key}.bin`);
      camMap[key] = { cameras: sc.cameras, mood: sc.moods[0] };
      console.log(`  preview ${key}: ${sc.stats.triangles} tris, ${sc.raceTrack?.portals.length ?? 0} portals, ${sc.raceTrack?.breakables.length ?? 0} breakables`);
    }
    fs.writeFileSync('/tmp/frontier_preview/cameras.json', JSON.stringify(camMap, null, 2));
    console.log('Desert stats:', desert.stats, 'portals:', desert.raceTrack?.portals.length, 'breakables:', desert.raceTrack?.breakables.length);
    console.log('Ocean stats:', ocean.stats, 'portals:', ocean.raceTrack?.portals.length, 'breakables:', ocean.raceTrack?.breakables.length);
  }

  if (!skipGlb && desert && ocean && planeDesert && planeJungle && planeArctic && planeCity && trainCity && trainDesert && trainForest) {
    // Verify strictly zero texture maps on every single material!
    let texCount = 0;
    for (const key of Object.keys(MATERIAL_SPECS) as Array<keyof typeof MATERIAL_SPECS>) {
      const m = mats.get(key);
      if (m.map || m.normalMap || m.roughnessMap || m.metalnessMap || m.aoMap || m.bumpMap || m.emissiveMap) {
        texCount++;
      }
    }
    if (texCount > 0) throw new Error(`Flat-material violation: found ${texCount} textures!`);

    const mdShip = buildModernFreighter(mats, 'desert', true, damage).group;
    const mdStern = mdShip.getObjectByName('Freighter_SternSection');
    const mdBow = mdShip.getObjectByName('Freighter_BowSection');
    if (mdStern) { mdStern.position.set(0, 0, -1.6); mdStern.rotation.set(0.02, 0, -0.06); }
    if (mdBow) { mdBow.position.set(0.8, 0.45, 1.8); mdBow.rotation.set(-0.08, 0.08, -0.14); }

    const ooShip = buildOldGalleon(mats, 'ocean', true, undefined, damage).group;
    const ooStern = ooShip.getObjectByName('Frigate_SternSection');
    const ooBow = ooShip.getObjectByName('Frigate_BowSection');
    if (ooStern) { ooStern.position.set(0, 0, -1.2); ooStern.rotation.set(0.04, 0, -0.08); }
    if (ooBow) { ooBow.position.set(0.4, 0.25, 1.2); ooBow.rotation.set(-0.08, -0.06, -0.16); }

    const c17 = buildDropshipC17(mats, 'city', { initialMode: 'closed', initialPose: 'closed' });

    const jobs: Array<[string, THREE.Object3D, THREE.AnimationClip[]?]> = [
      ['desert_shipwreck_scene.glb', desert.root],
      ['ocean_shipwreck_scene.glb', ocean.root],
      ['modern_freighter_desert.glb', mdShip],
      ['modern_freighter_ocean.glb', buildModernFreighter(mats, 'ocean', false, damage).group],
      ['modern_tanker_desert.glb', buildOilTanker(mats, 'desert', damage)],
      ['modern_corvette_desert.glb', buildNavalCorvette(mats, 'desert', damage)],
      ['modern_submarine_desert.glb', buildSubmarine(mats, 'desert', damage)],
      ['modern_icebreaker_desert.glb', buildIcebreaker(mats, 'desert', damage)],
      ['modern_liner_desert.glb', buildOceanLiner(mats, 'desert', damage)],
      ['old_galleon_desert.glb', buildOldGalleon(mats, 'desert', false, undefined, damage).group],
      ['old_galleon_ocean.glb', ooShip],
      ['old_caravel_desert.glb', buildCaravel(mats, 'desert', undefined, damage).group],
      ['old_brigantine_desert.glb', buildBrigantine(mats, 'desert', undefined, damage).group],
      ['old_longship_desert.glb', buildVikingLongship(mats, 'desert', undefined, damage).group],
      ['old_junk_desert.glb', buildChineseJunk(mats, 'desert', undefined, damage).group],
      ['old_trireme_desert.glb', buildRomanTrireme(mats, 'desert', undefined, damage).group],
      ['plane_desert_scene.glb', planeDesert.root],
      ['plane_jungle_scene.glb', planeJungle.root],
      ['plane_arctic_scene.glb', planeArctic.root],
      ['plane_city_scene.glb', planeCity.root],
      ['aircraft_ww2_fighter_desert.glb', buildWW2Fighter(mats, 'desert', damage)],
      ['aircraft_ww2_spitfire_desert.glb', buildSpitfire(mats, 'desert', damage)],
      ['aircraft_ww2_p38_desert.glb', buildP38Lightning(mats, 'desert', damage)],
      ['aircraft_ww2_bf109_arctic.glb', buildBf109(mats, 'arctic', damage)],
      ['aircraft_ww2_c47_desert.glb', buildWW2Transport(mats, 'desert', damage)],
      ['aircraft_ww2_b17_city.glb', buildB17Fortress(mats, 'city', damage)],
      ['aircraft_airliner_jet_desert.glb', buildAirlinerJet(mats, 'desert', damage, { split: false, exposedRadome: true, detachPortEngine: true }).group],
      ['aircraft_turboprop_desert.glb', buildTurboprop(mats, 'desert', damage)],
      ['aircraft_military_cargo_arctic.glb', buildMilitaryCargo(mats, 'arctic', damage)],
      ['aircraft_c17_dropship_city.glb', c17.group, c17.animations],
      ...([
        'r50-viper', 'c105-strider', 'lx120-lynx',
        'l120-paladin', 'm1x-vanguard', 't94-volkov', 'arc-valkyrie',
        'tiger-ironclad', 'm140-kodiak', 'obj295-monolith',
      ] as const).map((tk) => {
        const b = buildTank(tk, 'standard', mats, { driveMode: 'stop', skirtsVisible: true, turretSweep: false });
        return [`tank_${tk.replace(/-/g, '_')}_standard.glb`, b.root, b.animations] as [string, THREE.Object3D, THREE.AnimationClip[]];
      }),
      ['train_city_scene.glb', trainCity.root],
      ['train_desert_scene.glb', trainDesert.root],
      ['train_forest_scene.glb', trainForest.root],
      ['train_diesel_loco_desert.glb', buildTrainByClass('diesel-loco', mats, { variant: 'desert', condition: 'abandoned', damage }).group],
      ['train_steam_loco_clean.glb', buildTrainByClass('steam-loco', mats, { variant: 'clean', condition: 'intact', damage }).group],
      ['train_steam_tender_clean.glb', buildTrainByClass('steam-tender', mats, { variant: 'clean', condition: 'intact', damage }).group],
      ['train_bullet_train_clean.glb', buildTrainByClass('bullet-train', mats, { variant: 'clean', condition: 'intact', damage }).group],
      ['train_electric_loco_clean.glb', buildTrainByClass('electric-loco', mats, { variant: 'clean', condition: 'intact', damage }).group],
      ['train_emd_f7_clean.glb', buildTrainByClass('emd-f7', mats, { variant: 'clean', condition: 'intact', damage }).group],
      ['train_passenger_diesel_clean.glb', buildTrainByClass('passenger-diesel', mats, { variant: 'clean', condition: 'intact', damage }).group],
      ['train_switcher_loco_clean.glb', buildTrainByClass('switcher-loco', mats, { variant: 'clean', condition: 'intact', damage }).group],
      ['train_subway_emu_city.glb', buildTrainByClass('subway-emu', mats, { variant: 'city', condition: 'abandoned', damage, racePortal: true }).group],
      ['train_passenger_coach_forest.glb', buildTrainByClass('passenger-coach', mats, { variant: 'forest', condition: 'abandoned', damage, racePortal: true }).group],
      ['train_boxcar_desert.glb', buildTrainByClass('boxcar', mats, { variant: 'desert', condition: 'wrecked', damage, racePortal: true, doorOpen: 1.0 }).group],
      ['train_tank_car_desert.glb', buildTrainByClass('tank-car', mats, { variant: 'desert', condition: 'abandoned', damage }).group],
      ['train_flatcar_city.glb', buildTrainByClass('flatcar', mats, { variant: 'city', condition: 'abandoned', damage, doubleStack: true }).group],
      ['train_hopper_car_forest.glb', buildTrainByClass('hopper-car', mats, { variant: 'forest', condition: 'abandoned', damage }).group],
      ['train_caboose_forest.glb', buildTrainByClass('caboose', mats, { variant: 'forest', condition: 'abandoned', damage }).group],
    ];

    let totalBytes = 0;
    const rows: string[] = [];
    for (const [name, obj, clips] of jobs) {
      const res = await writeGlb(obj, name, clips);
      totalBytes += res.bytes;
      const mb = (res.bytes / (1024 * 1024)).toFixed(2);
      console.log(`  ${name.padEnd(32)} ${mb.padStart(6)} MB | ${String(res.tris).padStart(7)} tris | ${String(res.mats).padStart(2)} flat mats`);
      rows.push(`| \`${name}\` | ${mb} MB | ${res.tris.toLocaleString('en-US')} | ${res.mats} |`);
    }
    // Sync standalone C++20-authored comms tower & satellite dish GLBs (plus wire JSON) into exports/
    const exDir = path.join(process.cwd(), 'public', 'exhibits');
    let commsCount = 0;
    for (const ck of COMMS_KEYS) {
      const src = path.join(exDir, `${ck}.glb`);
      const dst = path.join(outDir, `${ck}.glb`);
      fs.copyFileSync(src, dst);
      const st = fs.statSync(dst);
      totalBytes += st.size;
      const mb = (st.size / (1024 * 1024)).toFixed(2);
      const sc = buildAssetTurntableScene(mats, 'comms', 'desert', { commsClass: ck, commsWiresLive: false, commsTrackActive: false });
      console.log(`  ${`${ck}.glb`.padEnd(32)} ${mb.padStart(6)} MB | ${String(sc.stats.triangles).padStart(7)} tris | ${String(sc.stats.materials).padStart(2)} PBR mats (C++20)`);
      rows.push(`| \`${ck}.glb\` | ${mb} MB | ${sc.stats.triangles.toLocaleString('en-US')} | ${sc.stats.materials} |`);
      commsCount++;
    }
    // Sync standalone C++20-authored buildings, construction sites & fractured cities into exports/
    const bDir = path.join(process.cwd(), 'public', 'buildings');
    let bldgCount = 0;
    for (const bk of BUILDING_KEYS) {
      const src = path.join(bDir, `${bk}.glb`);
      const dst = path.join(outDir, `${bk}.glb`);
      fs.copyFileSync(src, dst);
      const st = fs.statSync(dst);
      totalBytes += st.size;
      const mb = (st.size / (1024 * 1024)).toFixed(2);
      const sc = buildAssetTurntableScene(mats, 'building', 'desert', { buildingClass: bk, buildingShowBlastSphere: false, buildingCranesActive: false });
      const entry = getBuildingEntry(bk);
      console.log(`  ${`${bk}.glb`.padEnd(32)} ${mb.padStart(6)} MB | ${String(sc.stats.triangles).padStart(7)} tris | ${String(sc.stats.materials).padStart(2)} PBR mats (${entry.category}, C++20)`);
      rows.push(`| \`${bk}.glb\` | ${mb} MB | ${sc.stats.triangles.toLocaleString('en-US')} | ${sc.stats.materials} |`);
      bldgCount++;
    }
    console.log(`Total exported GLB size: ${(totalBytes / (1024 * 1024)).toFixed(2)} MB (${jobs.length + commsCount + bldgCount} files)`);
    console.log('Verified: 0 image textures, pure flat + physical PBR materials (KHR_materials_*).');

    // Export machine-readable race splines, drive-through tunnel portals & breakable deck-gap AABBs!
    const racePayload = {
      generator: 'Frontier Shipwreck, Aircraft & Train Engine v9 (SolidArc CAD + Procedural Trains)',
      units: 'meters',
      upAxis: 'Y',
      damage,
      tracks: [
        desert.raceTrack,
        ocean.raceTrack,
        planeDesert.raceTrack,
        planeJungle.raceTrack,
        planeArctic.raceTrack,
        planeCity.raceTrack,
        trainCity.raceTrack,
        trainDesert.raceTrack,
        trainForest.raceTrack,
      ].filter(Boolean),
    };
    fs.writeFileSync(path.join(outDir, 'race_paths.json'), JSON.stringify(racePayload, null, 2));
    console.log('Wrote exports/race_paths.json');

    const matLines = Object.values(MATERIAL_SPECS)
      .map((s) => `| \`${s.name}\` | \`${s.color}\` | ${s.roughness.toFixed(2)} | ${s.metalness.toFixed(2)} | ${s.category} |`)
      .join('\n');

    const guide = `# Frontier v17 — Shipwreck, Aircraft, Train, Tank, Comms, Building & Spline Road Exhibits Guide

All scenes, hero vessels, crashed SolidArc B-Rep aircraft (WW2, Commercial, Current Military), procedural modular trains, **10 articulated next-gen hexagonal-turret concept tanks**, **8 C++20 communication towers & satellite dishes**, and **24 C++20 architectural buildings, construction sites, nuclear-fractured urban centres & small-block spline road networks** (plus 3 \`.fracture.bin\` rigid-body physics sidecars) are exported in **binary glTF 2.0 (\`.glb\`)** using **1 unit = 1 meter**, **right-handed Y-up**, clean node hierarchies, **seed-driven procedural damage** (exported with \`--damage-seed ${damage.seed} --severity ${damage.severity}\`), and **100% pure textureless PBR materials** (zero bitmap textures, zero AI-generated images).

## Exported Files (${jobs.length + commsCount + bldgCount} GLBs · ${(totalBytes / (1024 * 1024)).toFixed(2)} MB)

| File | Size | Triangles | PBR Materials |
| :--- | ---: | ---: | ---: |
${rows.join('\n')}

## v17 Highlights — Detailed Cranes, Ground-Floor Podiums & Spline Road System

- **Spline-Based Road & Multi-Curve N-Way Junction Engine (\`exhibits/bldg_roads.hpp\`)**: Catmull-Rom road splines with automatic curve-curve intersection detection, N-way hub clustering (2, 3, 4, 5, 6+ curves meeting at a single point form one unified junction polygon), per-arm curb trimming & quadratic Bézier fillet curb returns, continuous \`heightFn(x, z)\` incline/hill/mountain conformity, segmented alternating granite curbstones, concrete gutter pans, running-bond tiled sidewalks, dropped-curb ADA ramps with yellow tactile dome strips, parallel & 45° angled parking bays (including blue accessible stalls & wheel stops), recessed cast-iron stormwater drain grates with curb-inlet hoods, circular bolted manholes, sidewalk handholes, strictly upright city props (curved LED streetlamps, mast-arm traffic signals, red fire hydrants, timber benches, bins, bike racks, utility cabinets, pay-stations, STOP/street-name signs, glass bus shelter, tree pits w/ grates, cones), toggleable 3D multi-layered potholes (\`Potholes_Light\` / \`Potholes_Extra\`, jagged cracked asphalt rim, gravel sub-base, pebbles, physical wet puddles), and toggleable \`RoadSplineViz\`.
- **3 Compact Small-Block Road Exhibits**: \`road_junction_block\` (58×58 m flat 5-way single-point hub + 3-way Y-branch + 4 v17 showcase buildings), \`road_hillside_block\` (58×58 m sloped mountain-incline block climbing ~7.5 m with retaining walls & stepped deep-granite building foundation skirts), and \`road_stress_junctions\` (60×60 m 6-way asymmetric starburst hub + acute 34°–68° crisscrossing test pad). Plus upgraded curbs, gutters, drains, manholes, ADA ramps, signals, hydrants & toggleable potholes on \`city_downtown\`, \`city_construction\`, and \`city_apocalypse\`.
- **Interactive WebGL Road Lab (\`src/scene/liveRoadGen.ts\`)**: Real-time controls for preset, hill shape & incline grade (0–22%), crossing angle (25°–90°), parking mode, pothole count (0–28) / +1 / clear / wet puddles / click-directly-on-road pothole placement, and spline/prop/building toggles.
- **Redesigned Architectural Ground Floors (\`exhibits/bldg_generator.hpp\`)**: 5 distinct podium archetypes (\`MonumentalLobby\`, \`RetailMarquee\`, \`GalleryColonnade\`, \`CivicPavilion\`, \`UrbanIndustrial\`) with dressed-granite water-tables, brass-inlaid piers, up/down wall sconces, 3-wing circular revolving doors, deeply recessed vestibules, twin tie-rod cantilevered marquee canopies, sloped striped fabric awnings, projecting blade signs, ADA side ramps, flanking planters, brass Siamese FDC standpipes, 3D interior reception/pendant/display setups, wrapped corner storefronts, ribbed louver vents, rear sectional loading shutters w/ yellow bollards, and tiled standalone sidewalk plinths.
- **Upgraded High-Detail Tower Cranes (\`exhibits/bldg_construction.hpp\`)**: Cruciform I-beam undercarriage w/ outrigger jacks & knee braces, 4×2 stacked ballast blocks w/ tie-down straps, bolted mast splice collars, internal caged ladder & rest platforms, hydraulic telescoping climbing cage w/ chrome rams & yellow toe-boards, pinned tie-in anchorage collars, circular toothed slewing ring w/ twin vertical slew-drive motors, raked panoramic cab w/ interior seat/consoles, AC condenser & wiper, cathead spire w/ grooved sheave, beacon & anemometer, twin-bar pendant stays w/ turnbuckles, tapered jib nose w/ running rails, wire ropes, worklights & side sign, 4-wheel flanged trolley, 4-fall hazard-striped hook block w/ curved forged hook & latch, and counter-jib w/ grooved hoist winch drum, motor, control cabinet & stepped precast counterweight slabs.

## v16 Highlights — C++20 Building Generator, 12 Facades, Construction & Noisy-Sphere Fracture

- **Standalone C++20 Source (\`exhibits/bldg_*.hpp\`, \`bldg_main.cpp\`)**: Compiled with \`make -C exhibits buildings\` (or \`make -C exhibits all && make -C exhibits run-all\`), outputting **21** \`.glb\` packs + **3** \`.fracture.bin\` physics sidecars into \`public/buildings/\` (and mirrored into \`exports/\`).
- **3 Urban Centre Cities**: \`city_downtown\` (6-building 4-way boulevard with 1 active construction tower), \`city_construction\` (4-tower canyon with red/yellow/blue tower cranes, concrete placing booms, hoists, scaffolding & shoring), and \`city_apocalypse\` (airburst-fractured urban centre with toppled crane & fallen rubble).
- **12 Reference Architectural Facades**: \`bldg_terracotta_fluted\`, \`bldg_amber_stagger\`, \`bldg_limestone_bronze\`, \`bldg_curtain_terracotta\`, \`bldg_sawtooth_timber\`, \`bldg_cobalt_checker\`, \`bldg_charcoal_cyan\`, \`bldg_emerald_cantilever\`, \`bldg_copper_origami\`, \`bldg_limestone_wave\`, \`bldg_white_diamond\`, and \`bldg_origami_white\` — each with realistic ground floors (recessed glazed storefronts, double-door lobbies, canopies, steps, bollards, warm interiors, rear service doors) and rooftop mechanicals.
- **3 Construction Exhibits**: \`bldg_const_highrise\`, \`bldg_const_scaffold\`, and \`bldg_construction_kit\` featuring tower cranes (animated \`CraneSlewPivot_*\` / \`CraneTrolleyPivot_*\` / \`CraneHookPivot_*\`), concrete placing booms, Alimak hoists, galvanized scaffolding with terracotta-red toe-boards, orange/yellow Acrow shoring props, H20 formwork, orange safety netting, and site gear.
- **Strict Conditional Rebar**: **Zero** rebar is emitted on completed intact buildings. Protruding rebar starter cages appear on active construction tops, and plastically bent/exposed rebar (\`ExposedRebar\`) appears **strictly** along fractured blast-cut faces facing open air (and hides at \`t = 0\` when intact!).
- **Exact Noisy-UV-Sphere Fracture & Physics Pipeline**: First builds the complete building; places one or more 3-octave fBM+ridged noise-displaced UV spheres (\`BlastSphereViz\`); boolean-splits every structural & facade block via 3D convex half-space clipping into (a) the surviving piece (capped with \`M_Bldg_ConcreteBroken\` / \`M_Bldg_ConcreteCharred\`, BFS-checked for ground connectivity so zero disconnected floaters remain) and (b) the explosion piece; Voronoi-shatters the explosion piece into angular shards; and runs a 390-step 60 Hz rigid-body gravity/slab/heightfield/stacking simulation (baked into \`SettledDebris\` + streamed at 60fps via \`*.fracture.bin\` on \`bldg_ruin_corner\`, \`bldg_ruin_core\`, and \`bldg_ruin_cascade\`).

## v15 Highlights — C++20 Comms Exhibits, Wire Simulation & Physical Optics

- **Standalone C++20 Source (\`exhibits/\`)**: All 8 communication & satellite assets (\`comms_cell_monopole\`, \`comms_urban_spine\`, \`comms_radar_tower\`, \`comms_telemetry_dish\`, \`comms_alpine_relay\`, \`comms_vla_radio\`, \`comms_trench_array\`, \`comms_equipment_kit\`) are compiled from C++20 headers (\`exhibits/comms_*.hpp\`, \`comms_main.cpp\`) with \`make -C exhibits run\`, outputting binary \`.glb\` + \`.wires.json\` chains into \`public/exhibits/\` (and mirrored into \`exports/\`). See \`exhibits/README.md\` for the full hardware glossary (Sector Antenna, Massive MIMO AAU, RRU/RRH, TMA/RET, Microwave Backhaul Drum Dish, Coax Drip Loop & Jumper, Hybrid Trunk & Ice Bridge, BTS Cabinet, Cosecant-Squared Radar Reflector, Cassegrain Parabolic Dish & Sub-Reflector, Quadrupod, Geodesic Radome, Aviation Obstruction Beacon, Alidade & Elevation Bull-Gear).
- **Dual-Stage Wire Simulation**: C++20 PBD/Verlet catenary relaxation bakes realistic gravity-sagged coax drip loops, helical slack coils, and umbilical festoon jumpers into the static \`BakedWires\` node of each GLB. In the HTML/WebGL viewer, \`LiveVerletWireSystem\` (\`src/scene/commsExhibits.ts\`) reads each exhibit's \`.wires.json\` sidecar to simulate real-time gusting wind sway (0–22 m/s), coil rest-shape springs, and flexing node-to-node cables across moving \`AzimuthPivot\` / \`ElevationPivot\` joints (with an instant toggle back to C++ Static).
- **Real Physical Optical Materials (Zero Textures)**: Tank optics (\`M_Tank_OpticCyan\`, \`M_Tank_OpticIR\`, \`M_Tank_LensRuby\`, \`M_Tank_LensSapphire\`, \`M_Tank_LensEmerald\`, \`M_Tank_LensGermanium\`) and comms lenses/beacons (\`M_Comms_BeaconGlass\`, \`M_Comms_AmberGlass\`, \`M_Comms_OpticGlass\`) use \`THREE.MeshPhysicalMaterial\` over recessed matte-black baffled iris cavities — zero painted decals or image textures.
- **Hexagonal / Sharp-Edged Tank Turrets**: All 10 tanks feature crisp faceted hexagonal/octagonal arrowhead wedge turrets, matching sharp turret rings, octagonal crew hatches/SEOSS/LWR/LiDAR housings, and 6-sided RWS bases.

## Race Paths, Drive-Through Tunnels & Breakable Deck Gaps

- **\`exports/race_paths.json\`**: Closed spline waypoints, port-to-starboard hull-tunnel portals (\`entry\`, \`center\`, \`exit\`, \`width\`, \`height\`), and breakable deck-gap trigger bounding boxes for both **Skeleton Dune (Desert)** and **Abyssal Shelf (Ocean)**.
- **\`Breakable_DeckGap_*\` glTF Nodes**: Every hero vessel includes a named group spanning a deck gap (cargo hold hatch, helideck grate, promenade glass atrium skylight, waist plank bridge, or catwalk). Each group contains independent pre-fractured shard child meshes (\`Shard_0..N\`) plus an intact rim frame — swap in a Chaos/PhysX/Jolt trigger volume matching \`race_paths.json\` so players can smash straight through on contact.
- **Unobstructed Hull Tunnels**: Internal transverse ribs, stringers, bulkheads, boilers, and submarine ring frames are procedurally carved clear inside each tunnel's corridor (\`side: 0\`), paired with outward-curled 3D torn-steel petals and salvaged drive-up ramps (\`Desert_RaceRamps\` / \`Ocean_RaceRamps\`).
- **Non-Exported Overlays**: Sky domes, volumetric god rays, dust/marine snow, studio display tracks (\`FX_StudioDisplayTrack\`), and the glowing \`FX_RacePathOverlay\` ribbon stay strictly out of \`.glb\` exports.
- **Modular Procedural Trains**: Built to real **1.435 m standard gauge** with running railhead at **\`y = 0\`** and **\`+Z\` forward**. Every car keeps cleanly articulated child nodes: \`Bogie_Front\` / \`Bogie_Rear\` (yaw pivot for curved track following), \`*_Axle_0..N\` (rotate around local \`X\` by \`-distance / wheelRadius\`), sliding \`Door_*\` leaves, and \`Pantograph_0\` on the Subway EMU. Coupler snap points (\`front\` / \`rear\`), dimensions, gauge, and wheel radius are embedded in \`userData.trainMeta\` and \`userData.couplers\` (glTF \`extras\`). Boxcars, passenger coaches, and subway EMUs include openable doors and optional drive-through \`Breakable_DeckGap_*\` portals.
- **Regenerate with a Custom Damage Seed**:
  \`\`\`bash
  npx tsx scripts/export-glb.ts --damage-seed 1337 --severity 0.75
  \`\`\`

## Engine Import Notes

- **Unreal Engine 5**: Drag & drop \`.glb\` into the Content Browser (Interchange glTF importer; meters convert to centimeters automatically). Bind \`Breakable_DeckGap_*\` groups to Geometry Collections or simulate physics on \`Shard_*\` children on trigger overlap.
- **Unity (URP / HDRP)**: Import via \`com.unity.cloud.gltfast\` (native 1 unit = 1 m). Attach a trigger collider to each \`Breakable_DeckGap_*\` node and add \`Rigidbody\` impulses to its child shards.
- **Godot 4**: Drop directly into \`res://\`. Native glTF 2.0 Y-up meter import with named flat \`StandardMaterial3D\` slots.
- **Blender 4+**: \`File -> Import -> glTF 2.0 (.glb/.gltf)\`. Bake Material IDs directly from the distinct \`M_*\` flat PBR slots.

## Flat PBR Material Slots (${Object.keys(MATERIAL_SPECS).length})

| Material Name | Base Color (sRGB) | Roughness | Metalness | Category |
| :--- | :---: | ---: | ---: | :--- |
${matLines}
`;
    fs.writeFileSync(path.join(outDir, 'ASSET_GUIDE.md'), guide);
    console.log('Wrote exports/ASSET_GUIDE.md');
  }

  mats.dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

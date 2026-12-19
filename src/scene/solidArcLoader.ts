import * as THREE from 'three';
import type { AircraftPalette } from './aircraftCommon';
import type { MaterialKey, MaterialLibrary } from './materials';

export const SOLIDARC_AIRCRAFT_KEYS = [
  'boeing_737',
  'atr_72',
  'airbus_a400m',
  'boeing_c17',
  'douglas_c47',
  'p51d_mustang',
  'spitfire_mk9',
  'bf109_g6',
  'p38_lightning',
  'boeing_b17g',
] as const;

export type SolidArcAircraftKey = (typeof SOLIDARC_AIRCRAFT_KEYS)[number];

interface ParsedPrimitive {
  materialName: string;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array | Uint32Array;
}

interface ParsedCadAsset {
  nodes: Map<string, ParsedPrimitive[]>;
}

const cache = new Map<SolidArcAircraftKey, ParsedCadAsset>();
let preloadPromise: Promise<void> | null = null;

interface GltfAccessor {
  bufferView: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
}

interface GltfBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
}

interface GltfPrimitive {
  attributes: { POSITION: number; NORMAL?: number };
  indices: number;
  material?: number;
}

interface GltfJson {
  accessors: GltfAccessor[];
  bufferViews: GltfBufferView[];
  materials?: Array<{ name?: string }>;
  meshes: Array<{ name?: string; primitives: GltfPrimitive[] }>;
}

function parseGlb(input: ArrayBuffer | Uint8Array): ParsedCadAsset {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) {
    throw new Error(`Invalid GLB magic: 0x${magic.toString(16)}`);
  }

  let offset = 12;
  let json: GltfJson | null = null;
  let binOffset = -1;
  let binLength = 0;

  while (offset + 8 <= bytes.byteLength) {
    const chunkLen = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    if (chunkType === 0x4e4f534a) {
      const slice = bytes.subarray(dataStart, dataStart + chunkLen);
      json = JSON.parse(new TextDecoder('utf-8').decode(slice)) as GltfJson;
    } else if (chunkType === 0x004e4942) {
      binOffset = bytes.byteOffset + dataStart;
      binLength = chunkLen;
    }
    offset = dataStart + chunkLen;
  }

  if (!json || binOffset < 0) {
    throw new Error('GLB missing JSON or BIN chunk');
  }

  const readFloatVec3 = (accIdx: number): Float32Array => {
    const acc = json!.accessors[accIdx];
    const bv = json!.bufferViews[acc.bufferView];
    const rel = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const byteLen = acc.count * 12;
    if (rel + byteLen > binLength) throw new Error('GLB VEC3 accessor out of bounds');
    const out = new Float32Array(acc.count * 3);
    const src = new Uint8Array(bytes.buffer, binOffset + rel, byteLen);
    new Uint8Array(out.buffer).set(src);
    return out;
  };

  const readIndices = (accIdx: number): Uint16Array | Uint32Array => {
    const acc = json!.accessors[accIdx];
    const bv = json!.bufferViews[acc.bufferView];
    const rel = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    if (acc.componentType === 5125) {
      const byteLen = acc.count * 4;
      if (rel + byteLen > binLength) throw new Error('GLB UINT32 index accessor out of bounds');
      const out = new Uint32Array(acc.count);
      new Uint8Array(out.buffer).set(new Uint8Array(bytes.buffer, binOffset + rel, byteLen));
      return out;
    }
    const byteLen = acc.count * 2;
    if (rel + byteLen > binLength) throw new Error('GLB UINT16 index accessor out of bounds');
    const out = new Uint16Array(acc.count);
    new Uint8Array(out.buffer).set(new Uint8Array(bytes.buffer, binOffset + rel, byteLen));
    return out;
  };

  const mats = json.materials ?? [];
  const nodes = new Map<string, ParsedPrimitive[]>();

  const posCache = new Map<number, Float32Array>();
  const getFloatVec3 = (accIdx: number): Float32Array => {
    let arr = posCache.get(accIdx);
    if (!arr) {
      arr = readFloatVec3(accIdx);
      posCache.set(accIdx, arr);
    }
    return arr;
  };

  for (let mi = 0; mi < json.meshes.length; mi++) {
    const mesh = json.meshes[mi];
    const nodeName = mesh.name ?? `Mesh_${mi}`;
    const list: ParsedPrimitive[] = [];
    for (const prim of mesh.primitives) {
      const fullPos = getFloatVec3(prim.attributes.POSITION);
      const fullNrm = prim.attributes.NORMAL !== undefined ? getFloatVec3(prim.attributes.NORMAL) : null;
      const rawIdx = readIndices(prim.indices);

      // Compact to only vertices referenced by this material primitive so neither
      // GPU buffers nor GLTFExporter duplicate the full shared vertex pool per material.
      const vCount = fullPos.length / 3;
      const remap = new Int32Array(vCount);
      remap.fill(-1);
      let next = 0;
      for (let i = 0; i < rawIdx.length; i++) {
        const old = rawIdx[i];
        if (remap[old] === -1) remap[old] = next++;
      }
      const positions = new Float32Array(next * 3);
      const normals = new Float32Array(next * 3);
      const indices: Uint16Array | Uint32Array = next <= 65534 ? new Uint16Array(rawIdx.length) : new Uint32Array(rawIdx.length);
      for (let i = 0; i < rawIdx.length; i++) {
        const old = rawIdx[i];
        const nw = remap[old];
        indices[i] = nw;
        const o3 = old * 3;
        const n3 = nw * 3;
        positions[n3] = fullPos[o3];
        positions[n3 + 1] = fullPos[o3 + 1];
        positions[n3 + 2] = fullPos[o3 + 2];
        if (fullNrm) {
          normals[n3] = fullNrm[o3];
          normals[n3 + 1] = fullNrm[o3 + 1];
          normals[n3 + 2] = fullNrm[o3 + 2];
        }
      }

      const materialName = prim.material !== undefined ? (mats[prim.material]?.name ?? 'skinA') : 'skinA';
      list.push({ materialName, positions, normals, indices });
    }
    nodes.set(nodeName, list);
  }

  return { nodes };
}

/** Register a raw SolidArc-exported `.glb` payload into the in-memory cache (browser or Node). */
export function registerSolidArcGlb(key: SolidArcAircraftKey, data: ArrayBuffer | Uint8Array): void {
  cache.set(key, parseGlb(data));
}

export function isSolidArcLoaded(key: SolidArcAircraftKey): boolean {
  return cache.has(key);
}

/** Preload all 8 SolidArc aircraft `.glb` packs from Vite's `public/cad/` directory via relative fetch. */
export function preloadSolidArcAircraft(baseUrl = './cad/'): Promise<void> {
  if (SOLIDARC_AIRCRAFT_KEYS.every((k) => cache.has(k))) {
    return Promise.resolve();
  }
  if (!preloadPromise) {
    preloadPromise = Promise.all(
      SOLIDARC_AIRCRAFT_KEYS.map(async (key) => {
        if (cache.has(key)) return;
        const resp = await fetch(`${baseUrl}${key}.glb`);
        if (!resp.ok) {
          throw new Error(`Failed to load SolidArc CAD asset ${key}.glb (HTTP ${resp.status})`);
        }
        const ab = await resp.arrayBuffer();
        registerSolidArcGlb(key, ab);
      })
    )
      .then(() => undefined)
      .catch((err) => {
        preloadPromise = null;
        throw err;
      });
  }
  return preloadPromise;
}

const FIXED_FINISH_MAP: Record<string, MaterialKey> = {
  glass_gold: 'air_canopy_gold',
  cockpitTint: 'air_cockpit_tint',
  mfdCyan: 'air_mfd_cyan',
  mfdAmber: 'air_mfd_amber',
  seatGrey: 'air_seat_grey',
  radomeCore: 'air_radome_core',
  dash: 'air_cockpit_dash',
  mahogany: 'air_mahogany',
  leather: 'air_leather',
  copper: 'air_copper',
  brass: 'brass_tarnished',
  gunmetal: 'air_gunmetal',
  titanium: 'air_titanium',
  exhaust: 'air_exhaust_hot',
  ram: 'air_stealth_ram',
  stealthDark: 'air_stealth_dark',
  deice: 'air_deice_black',
  rubberSeal: 'air_rubber_seal',
  void: 'interior_void',
  white: 'air_white',
  black: 'air_prop_black',
  olive: 'air_olive',
  oliveDark: 'air_olive_dark',
  ochre: 'air_ochre',
  yellow: 'air_prop_yellow',
  roundelRed: 'air_roundel_red',
  roundelBlue: 'air_roundel_blue',
  beaconRed: 'air_beacon_red',
  lightLens: 'air_light_lens',
  radomeTan: 'air_radome_tan',
  aluBare: 'air_alu_bare',
};

function resolveCadMaterialKey(
  cadName: string,
  pal: AircraftPalette,
  overrides?: Partial<Record<string, MaterialKey>>
): MaterialKey {
  const ov = overrides?.[cadName];
  if (ov) return ov;
  switch (cadName) {
    case 'skinA': return pal.skinA;
    case 'skinB': return pal.skinB;
    case 'panel': return pal.panel;
    case 'belly': return pal.belly;
    case 'dull': return pal.dull;
    case 'polished': return pal.polished;
    case 'seam': return pal.seam;
    case 'stripe': return pal.stripe;
    case 'rib': return pal.rib;
    case 'interior': return pal.interior;
    case 'glass': return pal.glass;
    case 'scorch': return pal.scorch;
    case 'prop': return pal.prop;
    case 'propTip': return pal.propTip;
    case 'tire': return pal.tire;
    case 'wood': return pal.wood;
    case 'linen': return pal.linen;
    case 'linenDark': return pal.linenDark;
    default: return FIXED_FINISH_MAP[cadName] ?? pal.skinA;
  }
}

/**
 * Instantiate one or more named sub-assembly nodes from a cached SolidArc `.glb` into a fresh
 * `THREE.Group` with Frontier's flat-PBR biome `AircraftPalette` materials (0 image textures).
 */
export function instantiateSolidArcGroup(
  key: SolidArcAircraftKey,
  nodeNames: readonly string[],
  mats: MaterialLibrary,
  pal: AircraftPalette,
  groupName: string,
  overrides?: Partial<Record<string, MaterialKey>>
): THREE.Group {
  const asset = cache.get(key);
  if (!asset) {
    throw new Error(`SolidArc CAD asset "${key}" is not loaded. Call preloadSolidArcAircraft() first.`);
  }
  const group = new THREE.Group();
  group.name = groupName;

  for (const nodeName of nodeNames) {
    const prims = asset.nodes.get(nodeName);
    if (!prims) continue;
    for (let i = 0; i < prims.length; i++) {
      const prim = prims[i];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(prim.positions, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(prim.normals, 3));
      geo.setIndex(new THREE.BufferAttribute(prim.indices, 1));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();

      const matKey = resolveCadMaterialKey(prim.materialName, pal, overrides);
      const mat = mats.get(matKey);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `${groupName}_${nodeName}_${prim.materialName}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.materialKey = matKey;
      mesh.userData.solidArcNode = nodeName;
      group.add(mesh);
    }
  }

  return group;
}

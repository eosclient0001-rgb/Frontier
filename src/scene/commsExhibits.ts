import * as THREE from 'three';
import { MATERIAL_SPECS, type MaterialKey, type MaterialLibrary } from './materials';
import type { AnimatedRig, CameraPreset, CommsCategory, CommsClass, CommsController } from './types';

export interface CommsCatalogEntry {
  id: CommsClass;
  label: string;
  shortLabel: string;
  category: CommsCategory;
  subtitle: string;
  plinthRadius: number;
  shadowFrustum: number;
  defaultMoodId: string;
  cameras: CameraPreset[];
  parts: string[];
  mode: 'static' | 'radar-spin' | 'dish-track';
}

export const COMMS_CATALOGUE: readonly CommsCatalogEntry[] = [
  {
    id: 'comms_cell_monopole',
    label: '5G Macro Monopole',
    shortLabel: '5G Monopole',
    category: 'tower',
    subtitle: 'C++20 12-sided tapered monopole · Sector antennas, 5G MIMO AAUs, finned RRUs & 97 Verlet-simulated coax drip loops',
    plinthRadius: 11.5,
    shadowFrustum: 24,
    defaultMoodId: 'comms-twilight',
    mode: 'static',
    cameras: [
      { id: 'hero', label: 'Hero 3/4', position: [21.5, 14.5, 25.5], target: [0.4, 12.0, 0], fov: 44 },
      { id: 'headframe', label: 'Antenna Head', position: [5.4, 18.8, 6.2], target: [0, 17.8, 0], fov: 42 },
      { id: 'wires', label: 'Drip Loops', position: [3.2, 16.4, 4.4], target: [0, 16.1, 0.2], fov: 40 },
      { id: 'base', label: 'BTS & Bridge', position: [6.8, 4.2, 7.6], target: [1.5, 1.8, 0], fov: 44 },
    ],
    parts: ['Monopole Mast', 'Sector Antennas', '5G Massive MIMO AAUs', 'Finned RRUs', 'TMA / RET', 'Microwave Drum Dish', 'Coax Drip Loops & Coils', 'Caged Ladder', 'BTS Cabinets & Ice Bridge', 'Aviation Beacon'],
  },
  {
    id: 'comms_urban_spine',
    label: 'Multi-Carrier Spine Mast',
    shortLabel: 'Spine Mast',
    category: 'tower',
    subtitle: 'C++20 30 m high-density urban spine · 4 staggered carrier tiers, wrapped feeder trunk & microwave backhaul dishes',
    plinthRadius: 10.5,
    shadowFrustum: 30,
    defaultMoodId: 'comms-overcast',
    mode: 'static',
    cameras: [
      { id: 'hero', label: 'Hero 3/4', position: [24, 18, 28], target: [0, 15.2, 0], fov: 44 },
      { id: 'tiers', label: 'Carrier Tiers', position: [7.5, 22.0, 9.2], target: [0, 20.8, 0], fov: 44 },
      { id: 'dishes', label: 'Backhaul Links', position: [-6.8, 12.8, 6.5], target: [0, 12.4, 0], fov: 42 },
      { id: 'crown', label: 'Mast Crown', position: [4.8, 27.6, 5.2], target: [0, 26.8, 0], fov: 40 },
    ],
    parts: ['Wrapped Feeder Spine', 'Clamp Collars', '4-Tier Sector Arrays', 'Massive MIMO AAUs', 'RRU Transceivers', 'Microwave Backhaul Dishes', 'Caged Ladder', 'Dual Aviation Beacons'],
  },
  {
    id: 'comms_radar_tower',
    label: 'Surveillance Radar Tower',
    shortLabel: 'Radar Tower',
    category: 'tower',
    subtitle: 'C++20 X-braced lattice tower · Rotating cosecant-squared curved reflector, open backing truss & V-boom feed horn',
    plinthRadius: 10.5,
    shadowFrustum: 20,
    defaultMoodId: 'comms-daylight',
    mode: 'radar-spin',
    cameras: [
      { id: 'hero', label: 'Hero 3/4', position: [14.5, 11.2, 16.5], target: [0, 9.6, 0], fov: 44 },
      { id: 'scanner', label: 'Scanner Head', position: [7.2, 16.8, 8.8], target: [0, 15.6, 0], fov: 44 },
      { id: 'truss', label: 'Backing Truss', position: [-7.5, 16.2, -7.8], target: [0, 15.4, 0], fov: 44 },
      { id: 'deck', label: 'Service Deck', position: [6.4, 13.8, 6.8], target: [0, 12.8, 0], fov: 44 },
    ],
    parts: ['Square X-Braced Lattice', 'Caged Climbing Ladder', 'Grated Service Decks', 'Gearbox Drive House', 'Cosecant-Squared Reflector', 'Backing Space-Frame Truss', 'V-Boom Offset Feed Horn', 'Obstruction Beacons'],
  },
  {
    id: 'comms_telemetry_dish',
    label: 'Telemetry Ground Dish',
    shortLabel: 'Telemetry Dish',
    category: 'satellite',
    subtitle: 'C++20 weathered parabolic Az-El dish · Splayed A-frame pedestal, twin elevation discs, quadrupod & flexing umbilical cables',
    plinthRadius: 11.5,
    shadowFrustum: 18,
    defaultMoodId: 'comms-daylight',
    mode: 'dish-track',
    cameras: [
      { id: 'hero', label: 'Hero 3/4', position: [14.5, 9.8, 15.5], target: [0, 6.4, 0.4], fov: 44 },
      { id: 'face', label: 'Dish & Feed', position: [5.5, 10.6, 11.8], target: [0, 8.2, 1.8], fov: 44 },
      { id: 'yoke', label: 'Yoke & Cables', position: [-6.4, 7.6, -4.8], target: [0, 6.8, 0], fov: 42 },
      { id: 'pedestal', label: 'A-Frame Base', position: [6.2, 3.6, 7.2], target: [0, 2.8, 0], fov: 44 },
    ],
    parts: ['Segmented Parabolic Dish', 'Quadrupod Feed Struts', 'Cassegrain Sub-Reflector / LNB', 'Backing Space-Frame Truss', 'Twin Elevation Discs', 'Grated Azimuth Catwalk', 'Splayed A-Frame Pedestal', 'Umbilical Cable Loops'],
  },
  {
    id: 'comms_alpine_relay',
    label: 'Alpine Relay Outpost',
    shortLabel: 'Alpine Relay',
    category: 'satellite',
    subtitle: 'C++20 26 m mountain-top station · Armored turntable pad, hazard bridge w/ yellow conduits & 4 geodesic radome beacons',
    plinthRadius: 27.0,
    shadowFrustum: 38,
    defaultMoodId: 'comms-overcast',
    mode: 'dish-track',
    cameras: [
      { id: 'hero', label: 'Hero 3/4', position: [28, 18, 38], target: [0, 10.5, 1.5], fov: 45 },
      { id: 'bridge', label: 'Access Bridge', position: [8.5, 8.5, 29.5], target: [0, 8.2, 2.0], fov: 46 },
      { id: 'radome', label: 'Geodesic Radome', position: [15.5, 14.5, 17.5], target: [10.2, 12.6, 10.2], fov: 42 },
      { id: 'overhead', label: 'Overview', position: [-28, 34, 32], target: [0, 6.0, 2.0], fov: 44 },
    ],
    parts: ['Armored Turntable Pad', 'Hazard Apron Ring', 'Elevated Conduit Bridge', 'Geodesic Radome Beacons', '21 m Parabolic Dish', 'Lattice Quadrupod Cage', 'Apex Antenna Spire', 'Armored Rotary Yoke'],
  },
  {
    id: 'comms_vla_radio',
    label: 'Deep-Space Radio Dish',
    shortLabel: 'VLA Radio Dish',
    category: 'satellite',
    subtitle: 'C++20 28 m VLA-class radio telescope · Stepped rotary bunker, open tubular alidade gantry & curved elevation bull-gear arc',
    plinthRadius: 20.0,
    shadowFrustum: 36,
    defaultMoodId: 'comms-overcast',
    mode: 'dish-track',
    cameras: [
      { id: 'hero', label: 'Hero 3/4', position: [29, 17, 32], target: [0, 13.8, 0.5], fov: 45 },
      { id: 'alidade', label: 'Alidade Gantry', position: [14.5, 10.5, 12.5], target: [0, 9.2, 0.5], fov: 44 },
      { id: 'truss', label: 'Rear Bull Gear', position: [-18, 16, -20], target: [0, 14.5, 0], fov: 44 },
      { id: 'dish', label: 'Cassegrain Cage', position: [11, 24, 21], target: [0, 18.2, 4.5], fov: 45 },
    ],
    parts: ['Stepped Rotary Bunker', 'Tubular Alidade A-Frame', 'Vertex Receiver Cabin', 'Curved Elevation Bull-Gear', '23 m Parabolic Reflector', 'Radial Backing Truss', 'Lattice Cassegrain Struts', 'Cryo Umbilical Festoon'],
  },
  {
    id: 'comms_trench_array',
    label: 'Trench Relay Dish',
    shortLabel: 'Trench Relay',
    category: 'satellite',
    subtitle: 'C++20 brutalist fortress relay · Buttressed concrete plinth, recessed walkway, twin riveted pipelines & heavy bunker dish',
    plinthRadius: 23.0,
    shadowFrustum: 36,
    defaultMoodId: 'comms-overcast',
    mode: 'dish-track',
    cameras: [
      { id: 'hero', label: 'Hero 3/4', position: [24, 15, 29], target: [0, 11.2, -0.5], fov: 46 },
      { id: 'trench', label: 'Trench Approach', position: [0.8, 4.2, 17.5], target: [0, 10.5, -3.5], fov: 50 },
      { id: 'pipes', label: 'Conduit Pipelines', position: [11.5, 6.2, 13.5], target: [0, 3.2, 5.5], fov: 46 },
      { id: 'dish', label: 'Bunker Dish', position: [-20, 18, 12], target: [0, 13.5, -3.0], fov: 45 },
    ],
    parts: ['Buttressed Fortress Plinth', 'Recessed Blast Door', 'Twin Riveted Conduit Pipes', 'Overhead Gantry Bridge', 'Perimeter Fence Cables', 'Armored Trunnion Yoke', 'Weathered Bunker Dish', 'Lattice Feed Cage'],
  },
  {
    id: 'comms_equipment_kit',
    label: 'Modular Equipment Kit',
    shortLabel: 'Equipment Kit',
    category: 'equipment',
    subtitle: 'C++20 standalone hardware showcase · Every telecom antenna, radio transceiver, radome, beacon & spool on one staging plinth',
    plinthRadius: 11.5,
    shadowFrustum: 16,
    defaultMoodId: 'comms-daylight',
    mode: 'static',
    cameras: [
      { id: 'hero', label: 'Hero 3/4', position: [8.8, 5.2, 10.8], target: [0, 1.9, 0], fov: 44 },
      { id: 'gantry', label: 'RF Antennas', position: [-1.2, 2.9, 3.8], target: [-1.5, 2.4, -1.2], fov: 46 },
      { id: 'dish', label: 'Microwave & Beacons', position: [3.8, 2.8, 3.6], target: [3.2, 2.3, -1.2], fov: 45 },
      { id: 'ground', label: 'Radome & BTS', position: [-3.2, 2.4, 5.6], target: [-2.2, 1.3, 1.3], fov: 44 },
    ],
    parts: ['4G/5G Sector Antenna', '5G Massive MIMO AAU', 'Finned RRU / RRH', 'TMA / Combiner', 'Microwave Drum Dish', 'Red & Amber Beacons', 'Geodesic Radome', 'BTS Shelter Cabinet', 'Caged Ladder', 'Coax Spool & Slack Coil'],
  },
] as const;

export const COMMS_KEYS: readonly CommsClass[] = COMMS_CATALOGUE.map((c) => c.id);

export function getCommsEntry(id: CommsClass): CommsCatalogEntry {
  return COMMS_CATALOGUE.find((c) => c.id === id) ?? COMMS_CATALOGUE[0];
}

// ---------------------------------------------------------------------------
// Minimal zero-dependency binary GLB 2.0 + Wire JSON parser (browser + Node)
// ---------------------------------------------------------------------------

interface ParsedPrim {
  materialName: string;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array | Uint32Array;
}

interface ParsedNode {
  name: string;
  translation: [number, number, number];
  meshIndex: number;
  children: number[];
}

interface ParsedGlb {
  rootIndex: number;
  nodes: ParsedNode[];
  meshes: ParsedPrim[][];
}

interface WireDefJson {
  mat: string;
  nodeA: string;
  nodeB: string;
  r: number;
  seg: number;
  wind: number;
  localA: [number, number, number];
  localB: [number, number, number];
  pts: number[];
}

interface CachedExhibit {
  glb: ParsedGlb;
  wires: WireDefJson[];
}

const exhibitCache = new Map<CommsClass, CachedExhibit>();
const inflight = new Map<CommsClass, Promise<boolean>>();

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
interface GltfJson {
  scene?: number;
  scenes?: Array<{ nodes?: number[] }>;
  nodes: Array<{ name?: string; translation?: number[]; mesh?: number; children?: number[] }>;
  meshes: Array<{ name?: string; primitives: Array<{ attributes: { POSITION: number; NORMAL?: number }; indices: number; material?: number }> }>;
  materials?: Array<{ name?: string }>;
  accessors: GltfAccessor[];
  bufferViews: GltfBufferView[];
}

export function parseCommsGlb(buffer: ArrayBuffer): ParsedGlb {
  const dv = new DataView(buffer);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x46546c67) throw new Error('Invalid GLB magic header');
  const jsonLen = dv.getUint32(12, true);
  const jsonBytes = new Uint8Array(buffer, 20, jsonLen);
  const gltf = JSON.parse(new TextDecoder('utf-8').decode(jsonBytes)) as GltfJson;
  const binHeaderOff = 20 + jsonLen;
  const binOff = binHeaderOff + 8;

  const readAccessor = (accIdx: number): Float32Array | Uint16Array | Uint32Array => {
    const acc = gltf.accessors[accIdx];
    const bv = gltf.bufferViews[acc.bufferView];
    const off = binOff + (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const comps = acc.type === 'VEC3' ? 3 : acc.type === 'VEC2' ? 2 : 1;
    const len = acc.count * comps;
    if (acc.componentType === 5126) return new Float32Array(buffer.slice(off, off + len * 4));
    if (acc.componentType === 5123) return new Uint16Array(buffer.slice(off, off + len * 2));
    if (acc.componentType === 5125) return new Uint32Array(buffer.slice(off, off + len * 4));
    throw new Error(`Unsupported accessor componentType ${acc.componentType}`);
  };

  const meshes: ParsedPrim[][] = gltf.meshes.map((m) =>
    m.primitives.map((p) => ({
      materialName: (p.material !== undefined ? gltf.materials?.[p.material]?.name : undefined) ?? 'comms_galv_steel',
      positions: readAccessor(p.attributes.POSITION) as Float32Array,
      normals: (p.attributes.NORMAL !== undefined ? readAccessor(p.attributes.NORMAL) : new Float32Array(0)) as Float32Array,
      indices: readAccessor(p.indices) as Uint16Array | Uint32Array,
    }))
  );

  const nodes: ParsedNode[] = gltf.nodes.map((n, i) => ({
    name: n.name ?? `Node_${i}`,
    translation: n.translation && n.translation.length >= 3 ? [n.translation[0], n.translation[1], n.translation[2]] : [0, 0, 0],
    meshIndex: n.mesh ?? -1,
    children: n.children ?? [],
  }));

  const sceneIdx = gltf.scene ?? 0;
  const rootIndex = gltf.scenes?.[sceneIdx]?.nodes?.[0] ?? 0;
  return { rootIndex, nodes, meshes };
}

export function registerCommsExhibitBuffers(id: CommsClass, glbBuf: ArrayBuffer, wiresJsonText: string): void {
  const glb = parseCommsGlb(glbBuf);
  const parsedWires = wiresJsonText ? (JSON.parse(wiresJsonText) as { wires?: WireDefJson[] }).wires ?? [] : [];
  exhibitCache.set(id, { glb, wires: parsedWires });
}

export function hasCommsExhibit(id: CommsClass): boolean {
  return exhibitCache.has(id);
}

export async function preloadCommsExhibit(id: CommsClass, baseUrl = './exhibits/'): Promise<boolean> {
  if (exhibitCache.has(id)) return true;
  const existing = inflight.get(id);
  if (existing) return existing;
  const task = (async () => {
    try {
      const [glbRes, wireRes] = await Promise.all([
        fetch(`${baseUrl}${id}.glb`),
        fetch(`${baseUrl}${id}.wires.json`).catch(() => null),
      ]);
      if (!glbRes.ok) return false;
      const glbBuf = await glbRes.arrayBuffer();
      const wireText = wireRes && wireRes.ok ? await wireRes.text() : '';
      registerCommsExhibitBuffers(id, glbBuf, wireText);
      return true;
    } catch {
      return false;
    } finally {
      inflight.delete(id);
    }
  })();
  inflight.set(id, task);
  return task;
}

// ---------------------------------------------------------------------------
// Real-Time WebGL Verlet Wire Simulation (initialized from C++ rest curves)
// ---------------------------------------------------------------------------

interface LiveWire {
  count: number;
  segLen: number;
  radius: number;
  windScale: number;
  phase: number;
  nodeA: THREE.Object3D | null;
  nodeB: THREE.Object3D | null;
  localA: THREE.Vector3;
  localB: THREE.Vector3;
  rest: Float32Array;
  pos: Float32Array;
  prev: Float32Array;
  vertOffset: number;
  bucketIdx: number;
}

interface WireTubeBucket {
  mesh: THREE.Mesh;
  posAttr: THREE.BufferAttribute;
  nrmAttr: THREE.BufferAttribute;
}

class LiveVerletWireSystem {
  public readonly group = new THREE.Group();
  private readonly wires: LiveWire[] = [];
  private readonly buckets: WireTubeBucket[] = [];
  private readonly radialSegs = 5;
  private readonly cosTab: Float32Array;
  private readonly sinTab: Float32Array;
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly rootInv = new THREE.Matrix4();

  constructor(defs: WireDefJson[], nodeMap: Map<string, THREE.Object3D>, mats: MaterialLibrary) {
    this.group.name = 'LiveVerletWires';
    this.cosTab = new Float32Array(this.radialSegs);
    this.sinTab = new Float32Array(this.radialSegs);
    for (let j = 0; j < this.radialSegs; j++) {
      const a = (j / this.radialSegs) * Math.PI * 2;
      this.sinTab[j] = Math.sin(a);
      this.cosTab[j] = Math.cos(a);
    }

    const byMat = new Map<string, WireDefJson[]>();
    for (const d of defs) {
      if (d.pts.length < 6) continue;
      const arr = byMat.get(d.mat) ?? [];
      arr.push(d);
      byMat.set(d.mat, arr);
    }

    let wireSeed = 0;
    for (const [matName, list] of byMat.entries()) {
      let totalVerts = 0;
      let totalIdx = 0;
      for (const d of list) {
        const cnt = Math.floor(d.pts.length / 3);
        totalVerts += cnt * this.radialSegs;
        totalIdx += (cnt - 1) * this.radialSegs * 6;
      }
      const positions = new Float32Array(totalVerts * 3);
      const normals = new Float32Array(totalVerts * 3);
      const indices = totalVerts <= 65534 ? new Uint16Array(totalIdx) : new Uint32Array(totalIdx);

      let vOff = 0;
      let iOff = 0;
      const bucketIdx = this.buckets.length;
      for (const d of list) {
        const cnt = Math.floor(d.pts.length / 3);
        const rest = new Float32Array(d.pts);
        const pos = new Float32Array(rest);
        const prev = new Float32Array(rest);
        this.wires.push({
          count: cnt,
          segLen: d.seg,
          radius: d.r,
          windScale: d.wind,
          phase: (wireSeed++ * 1.6180339) % (Math.PI * 2),
          nodeA: d.nodeA !== 'Static' ? nodeMap.get(d.nodeA) ?? null : null,
          nodeB: d.nodeB !== 'Static' ? nodeMap.get(d.nodeB) ?? null : null,
          localA: new THREE.Vector3(d.localA[0], d.localA[1], d.localA[2]),
          localB: new THREE.Vector3(d.localB[0], d.localB[1], d.localB[2]),
          rest,
          pos,
          prev,
          vertOffset: vOff,
          bucketIdx,
        });
        for (let i = 0; i < cnt - 1; i++) {
          const r0 = vOff + i * this.radialSegs;
          const r1 = r0 + this.radialSegs;
          for (let j = 0; j < this.radialSegs; j++) {
            const j1 = (j + 1) % this.radialSegs;
            indices[iOff++] = r0 + j;
            indices[iOff++] = r0 + j1;
            indices[iOff++] = r1 + j1;
            indices[iOff++] = r0 + j;
            indices[iOff++] = r1 + j1;
            indices[iOff++] = r1 + j;
          }
        }
        vOff += cnt * this.radialSegs;
      }

      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(positions, 3);
      const nrmAttr = new THREE.BufferAttribute(normals, 3);
      posAttr.setUsage(THREE.DynamicDrawUsage);
      nrmAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', posAttr);
      geo.setAttribute('normal', nrmAttr);
      geo.setIndex(new THREE.BufferAttribute(indices, 1));
      const mKey: MaterialKey = matName in MATERIAL_SPECS ? (matName as MaterialKey) : 'comms_cable_black';
      const mesh = new THREE.Mesh(geo, mats.get(mKey));
      mesh.name = `LiveWires_${matName}`;
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.buckets.push({ mesh, posAttr, nrmAttr });
    }
    this.rebuildGeometry();
  }

  public get count(): number {
    return this.wires.length;
  }

  public reset(): void {
    for (const w of this.wires) {
      w.pos.set(w.rest);
      w.prev.set(w.rest);
    }
    this.rebuildGeometry();
  }

  public step(root: THREE.Object3D, elapsed: number, dt: number, windSpeed: number): void {
    if (this.wires.length === 0) return;
    const h = Math.min(Math.max(dt, 0.004), 0.028);
    const h2 = h * h;
    const damping = 0.965;
    // Aerodynamic drag force ~ 0.06 * v^2 (calibrated for crisp readable sway at 4..20 m/s)
    const windBase = windSpeed * windSpeed * 0.052;
    const hasMoving = this.wires.some((w) => w.nodeA !== null || w.nodeB !== null);
    if (hasMoving) {
      root.updateMatrixWorld(true);
      this.rootInv.copy(root.matrixWorld).invert();
    }

    for (let wi = 0; wi < this.wires.length; wi++) {
      const w = this.wires[wi];
      const n = w.count;
      const pos = w.pos;
      const prev = w.prev;
      const last = (n - 1) * 3;

      let ax = w.localA.x;
      let ay = w.localA.y;
      let az = w.localA.z;
      let bx = w.localB.x;
      let by = w.localB.y;
      let bz = w.localB.z;
      if (w.nodeA) {
        this.tmpA.copy(w.localA).applyMatrix4(w.nodeA.matrixWorld).applyMatrix4(this.rootInv);
        ax = this.tmpA.x; ay = this.tmpA.y; az = this.tmpA.z;
      }
      if (w.nodeB) {
        this.tmpB.copy(w.localB).applyMatrix4(w.nodeB.matrixWorld).applyMatrix4(this.rootInv);
        bx = this.tmpB.x; by = this.tmpB.y; bz = this.tmpB.z;
      }

      const gust = 0.68 + 0.42 * Math.sin(elapsed * 2.15 + w.phase) + 0.22 * Math.sin(elapsed * 4.8 - w.phase * 1.7);
      const wx = windBase * gust * w.windScale;
      const wz = windBase * 0.34 * Math.cos(elapsed * 1.75 + w.phase * 1.3) * w.windScale;
      const wy = -9.81;

      for (let i = 1; i < n - 1; i++) {
        const k = i * 3;
        const vx = (pos[k] - prev[k]) * damping;
        const vy = (pos[k + 1] - prev[k + 1]) * damping;
        const vz = (pos[k + 2] - prev[k + 2]) * damping;
        prev[k] = pos[k];
        prev[k + 1] = pos[k + 1];
        prev[k + 2] = pos[k + 2];
        // Slight per-node ripple keeps long spans moving naturally; coiled slack loops keep zip-tied spring memory
        const flutter = 1.0 + 0.14 * Math.sin(elapsed * 5.6 + i * 0.7 + w.phase);
        const kRest = w.windScale < 0.4 ? 55.0 : 0.0;
        pos[k] += vx + (wx * flutter + (w.rest[k] - pos[k]) * kRest) * h2;
        pos[k + 1] += vy + ((kRest > 0 ? 0.0 : wy) + (w.rest[k + 1] - pos[k + 1]) * kRest) * h2;
        pos[k + 2] += vz + (wz * flutter + (w.rest[k + 2] - pos[k + 2]) * kRest) * h2;
      }

      const segLen = w.segLen;
      for (let it = 0; it < 6; it++) {
        pos[0] = ax; pos[1] = ay; pos[2] = az;
        pos[last] = bx; pos[last + 1] = by; pos[last + 2] = bz;
        for (let i = 0; i < n - 1; i++) {
          const k0 = i * 3;
          const k1 = k0 + 3;
          const dx = pos[k1] - pos[k0];
          const dy = pos[k1 + 1] - pos[k0 + 1];
          const dz = pos[k1 + 2] - pos[k0 + 2];
          const d = Math.hypot(dx, dy, dz);
          if (d < 1e-6) continue;
          const err = (d - segLen) / d;
          if (i === 0) {
            pos[k1] -= dx * err; pos[k1 + 1] -= dy * err; pos[k1 + 2] -= dz * err;
          } else if (i === n - 2) {
            pos[k0] += dx * err; pos[k0 + 1] += dy * err; pos[k0 + 2] += dz * err;
          } else {
            const he = err * 0.5;
            pos[k0] += dx * he; pos[k0 + 1] += dy * he; pos[k0 + 2] += dz * he;
            pos[k1] -= dx * he; pos[k1 + 1] -= dy * he; pos[k1 + 2] -= dz * he;
          }
        }
      }
      pos[0] = ax; pos[1] = ay; pos[2] = az;
      pos[last] = bx; pos[last + 1] = by; pos[last + 2] = bz;
    }
    this.rebuildGeometry();
  }

  private rebuildGeometry(): void {
    const rs = this.radialSegs;
    for (let wi = 0; wi < this.wires.length; wi++) {
      const w = this.wires[wi];
      const bk = this.buckets[w.bucketIdx];
      const outP = bk.posAttr.array as Float32Array;
      const outN = bk.nrmAttr.array as Float32Array;
      const pts = w.pos;
      const n = w.count;
      const rad = w.radius;

      // Initial parallel-transport normal frame
      let tx = pts[3] - pts[0], ty = pts[4] - pts[1], tz = pts[5] - pts[2];
      let tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      let rx = Math.abs(ty) < 0.9 ? 0 : 1, ry = Math.abs(ty) < 0.9 ? 1 : 0, rz = 0;
      let fx = ry * tz - rz * ty, fy = rz * tx - rx * tz, fz = rx * ty - ry * tx;
      let fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl; fy /= fl; fz /= fl;

      for (let i = 0; i < n; i++) {
        const k = i * 3;
        const kp = i > 0 ? k - 3 : k;
        const kn = i < n - 1 ? k + 3 : k;
        tx = pts[kn] - pts[kp]; ty = pts[kn + 1] - pts[kp + 1]; tz = pts[kn + 2] - pts[kp + 2];
        tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        // Orthogonalize fx against tangent (parallel transport)
        const d = fx * tx + fy * ty + fz * tz;
        fx -= tx * d; fy -= ty * d; fz -= tz * d;
        fl = Math.hypot(fx, fy, fz);
        if (fl < 1e-5) {
          rx = Math.abs(ty) < 0.9 ? 0 : 1; ry = Math.abs(ty) < 0.9 ? 1 : 0; rz = 0;
          fx = ry * tz - rz * ty; fy = rz * tx - rx * tz; fz = rx * ty - ry * tx;
          fl = Math.hypot(fx, fy, fz) || 1;
        }
        fx /= fl; fy /= fl; fz /= fl;
        const bx = fy * tz - fz * ty;
        const by = fz * tx - fx * tz;
        const bz = fx * ty - fy * tx;

        const px = pts[k], py = pts[k + 1], pz = pts[k + 2];
        let vo = (w.vertOffset + i * rs) * 3;
        for (let j = 0; j < rs; j++) {
          const sn = this.sinTab[j];
          const cs = this.cosTab[j];
          const nx = fx * sn + bx * cs;
          const ny = fy * sn + by * cs;
          const nz = fz * sn + bz * cs;
          outN[vo] = nx; outN[vo + 1] = ny; outN[vo + 2] = nz;
          outP[vo] = px + nx * rad; outP[vo + 1] = py + ny * rad; outP[vo + 2] = pz + nz * rad;
          vo += 3;
        }
      }
    }
    for (const bk of this.buckets) {
      bk.posAttr.needsUpdate = true;
      bk.nrmAttr.needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------------------
// Instantiation into Frontier Three.js scene
// ---------------------------------------------------------------------------

export interface BuiltCommsExhibit {
  group: THREE.Group;
  controller: CommsController;
  rig: AnimatedRig;
  loaded: boolean;
}

export function instantiateCommsExhibit(
  id: CommsClass,
  mats: MaterialLibrary,
  initWindSpeed = 6.5,
  initWiresLive = true,
  initTrackActive = true
): BuiltCommsExhibit {
  const entry = getCommsEntry(id);
  const group = new THREE.Group();
  group.name = `Comms_${id}`;
  const cached = exhibitCache.get(id);

  let windSpeed = initWindSpeed;
  let wiresLive = initWiresLive;
  let trackActive = initTrackActive;
  let trackTime = 0;
  let azNode: THREE.Object3D | null = null;
  let elNode: THREE.Object3D | null = null;
  let bakedWiresNode: THREE.Object3D | null = null;
  let wireSys: LiveVerletWireSystem | null = null;
  const beaconMats = new Set<THREE.MeshStandardMaterial>();

  if (cached) {
    const nodeMap = new Map<string, THREE.Object3D>();
    const buildNode = (idx: number): THREE.Object3D => {
      const nd = cached.glb.nodes[idx];
      const obj = new THREE.Group();
      obj.name = nd.name;
      obj.position.set(nd.translation[0], nd.translation[1], nd.translation[2]);
      if (nd.meshIndex >= 0) {
        const prims = cached.glb.meshes[nd.meshIndex];
        for (const pr of prims) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pr.positions, 3));
          if (pr.normals.length > 0) geo.setAttribute('normal', new THREE.BufferAttribute(pr.normals, 3));
          else geo.computeVertexNormals();
          geo.setIndex(new THREE.BufferAttribute(pr.indices, 1));
          const mKey: MaterialKey = pr.materialName in MATERIAL_SPECS ? (pr.materialName as MaterialKey) : 'comms_galv_steel';
          const mat = mats.get(mKey);
          if (mKey === 'comms_beacon_emitter' || mKey === 'comms_amber_emitter') beaconMats.add(mat);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.name = `${nd.name}_${mKey}`;
          mesh.castShadow = !mat.userData.physicalOptic;
          mesh.receiveShadow = true;
          obj.add(mesh);
        }
      }
      nodeMap.set(nd.name, obj);
      for (const ci of nd.children) obj.add(buildNode(ci));
      return obj;
    };

    const builtRoot = buildNode(cached.glb.rootIndex);
    group.add(builtRoot);
    azNode = nodeMap.get('AzimuthPivot') ?? null;
    elNode = nodeMap.get('ElevationPivot') ?? null;
    bakedWiresNode = nodeMap.get('BakedWires') ?? null;

    if (cached.wires.length > 0) {
      wireSys = new LiveVerletWireSystem(cached.wires, nodeMap, mats);
      builtRoot.add(wireSys.group);
      if (bakedWiresNode) bakedWiresNode.visible = !wiresLive;
      wireSys.group.visible = wiresLive;
    }
  } else {
    // Lightweight translucent loading beacon pad shown briefly while fetching the C++ GLB
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.35, 16), mats.get('comms_concrete_pad'));
    pad.position.y = 0.175;
    group.add(pad);
  }

  const controller: CommsController = {
    setWindSpeed: (mps) => { windSpeed = Math.max(0, Math.min(28, mps)); },
    setWiresLive: (live) => {
      wiresLive = live;
      if (wireSys) wireSys.group.visible = live;
      if (bakedWiresNode) bakedWiresNode.visible = !live;
    },
    setTrackActive: (active) => { trackActive = active; },
    getWireCount: () => wireSys?.count ?? cached?.wires.length ?? 0,
    resetWires: () => { wireSys?.reset(); },
  };

  const rig: AnimatedRig = {
    update: (elapsed, dt) => {
      if (trackActive) {
        trackTime += dt;
        if (entry.mode === 'radar-spin' && azNode) {
          azNode.rotation.y = trackTime * 0.95;
        } else if (entry.mode === 'dish-track') {
          if (azNode) azNode.rotation.y = Math.sin(trackTime * 0.28) * 0.42;
          if (elNode) elNode.rotation.x = Math.sin(trackTime * 0.42 + 0.6) * 0.16;
        }
      }
      // Realistic aviation obstruction strobe pulse on internal filament behind Fresnel glass
      if (beaconMats.size > 0) {
        const pulse = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 3.1), 4.0);
        for (const bm of beaconMats) {
          const base = bm.userData.materialKey === 'comms_amber_emitter' ? 2.6 : 3.2;
          bm.emissiveIntensity = base * pulse;
        }
      }
      if (wireSys && wiresLive) {
        const targetRoot = wireSys.group.parent ?? group;
        wireSys.step(targetRoot, elapsed, dt, windSpeed);
      }
    },
  };

  return { group, controller, rig, loaded: Boolean(cached) };
}

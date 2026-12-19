import type * as THREE from 'three';

export type SceneId =
  | 'desert'
  | 'ocean'
  | 'plane-desert'
  | 'plane-jungle'
  | 'plane-arctic'
  | 'plane-city'
  | 'train-city'
  | 'train-desert'
  | 'train-forest'
  | 'modern-asset'
  | 'old-asset'
  | 'aircraft-asset'
  | 'train-asset'
  | 'tank-asset'
  | 'comms-asset'
  | 'building-asset';
export type EnvironmentVariant = 'desert' | 'ocean';
export type AircraftVariant = 'desert' | 'jungle' | 'arctic' | 'city' | 'ocean';
export type TrainVariant = 'city' | 'desert' | 'forest' | 'arctic' | 'clean';
export type TrainCondition = 'intact' | 'abandoned' | 'wrecked';
export type TrainClass =
  | 'diesel-loco'
  | 'steam-loco'
  | 'steam-tender'
  | 'bullet-train'
  | 'electric-loco'
  | 'emd-f7'
  | 'passenger-diesel'
  | 'switcher-loco'
  | 'subway-emu'
  | 'passenger-coach'
  | 'boxcar'
  | 'tank-car'
  | 'flatcar'
  | 'hopper-car'
  | 'caboose';
export type AircraftEra = 'ww1' | 'ww2' | 'commercial' | 'military';
export type AircraftClass =
  | 'ww2-fighter'
  | 'ww2-spitfire'
  | 'ww2-p38'
  | 'ww2-bf109'
  | 'ww2-transport'
  | 'ww2-b17'
  | 'airliner-jet'
  | 'turboprop'
  | 'military-cargo'
  | 'military-dropship';

export type TankWeightClass = 'light' | 'medium' | 'heavy';

export type TankClass =
  | 'r50-viper'
  | 'c105-strider'
  | 'lx120-lynx'
  | 'l120-paladin'
  | 'm1x-vanguard'
  | 't94-volkov'
  | 'arc-valkyrie'
  | 'tiger-ironclad'
  | 'm140-kodiak'
  | 'obj295-monolith';

export type TankVariant = 'standard' | 'desert' | 'olive' | 'arctic' | 'urban';
export type TankDriveMode = 'bumps' | 'forward' | 'reverse' | 'pivot' | 'stop';

export type CommsCategory = 'tower' | 'satellite' | 'equipment';

export type CommsClass =
  | 'comms_cell_monopole'
  | 'comms_urban_spine'
  | 'comms_radar_tower'
  | 'comms_telemetry_dish'
  | 'comms_alpine_relay'
  | 'comms_vla_radio'
  | 'comms_trench_array'
  | 'comms_equipment_kit';

export interface CommsController {
  setWindSpeed: (mps: number) => void;
  setWiresLive: (live: boolean) => void;
  setTrackActive: (active: boolean) => void;
  getWireCount: () => number;
  resetWires: () => void;
}

export type BuildingCategory = 'city' | 'roads' | 'shacks' | 'facade' | 'construction' | 'ruin' | 'generator' | 'road_lab';

export type FacadeStyleId =
  | 'terracotta_fluted'
  | 'amber_stagger'
  | 'limestone_bronze'
  | 'curtain_terracotta'
  | 'sawtooth_timber'
  | 'cobalt_checker'
  | 'charcoal_cyan'
  | 'emerald_cantilever'
  | 'copper_origami'
  | 'limestone_wave'
  | 'white_diamond'
  | 'origami_white';

export type BuildingStateId = 'completed' | 'construction' | 'fractured';
export type BuildingCraneColor = 'yellow' | 'red' | 'blue';

export type BuildingClass =
  | 'city_downtown'
  | 'city_construction'
  | 'city_apocalypse'
  | 'bldg_terracotta_fluted'
  | 'bldg_amber_stagger'
  | 'bldg_limestone_bronze'
  | 'bldg_curtain_terracotta'
  | 'bldg_sawtooth_timber'
  | 'bldg_cobalt_checker'
  | 'bldg_charcoal_cyan'
  | 'bldg_emerald_cantilever'
  | 'bldg_copper_origami'
  | 'bldg_limestone_wave'
  | 'bldg_white_diamond'
  | 'bldg_origami_white'
  | 'bldg_const_highrise'
  | 'bldg_const_scaffold'
  | 'bldg_construction_kit'
  | 'bldg_ruin_corner'
  | 'bldg_ruin_core'
  | 'bldg_ruin_cascade'
  | 'road_junction_block'
  | 'road_hillside_block'
  | 'road_stress_junctions'
  | 'road_props_kit'
  | 'shack_t74_stilt'
  | 'shack_t75_compounds'
  | 'shack_t76_containers'
  | 'shack_t76_cantilever'
  | 'shack_plastic_tent'
  | 'shack_tarp_stilt'
  | 'shack_van_standard'
  | 'shack_capsule_apollo'
  | 'shack_watchtower'
  | 'shack_bar_truck'
  | 'shack_pipe_alley'
  | 'shack_components_kit'
  | 'bldg_live_generator'
  | 'road_live_lab';

export type BuildingExhibitId = Exclude<BuildingClass, 'bldg_live_generator' | 'road_live_lab'>;

export type RoadPresetId = 'junction_hub' | 'hillside' | 'crisscross' | 'starburst_6';
export type RoadHillShape = 'flat' | 'ramp' | 'ridge';
export type RoadParkingMode = 'both' | 'parallel' | 'angled' | 'none';
export type RoadPotholeLevel = 0 | 1 | 2;

export interface RoadLabConfig {
  preset: RoadPresetId;
  inclineGrade: number;     // 0..22 (%)
  hillShape: RoadHillShape;
  crossingAngleDeg: number; // 25..90 degrees
  parking: RoadParkingMode;
  potholeCount: number;     // 0..28
  wetPuddles: boolean;
  showSplines: boolean;
  showProps: boolean;
  showBuildings: boolean;
  customPotholes: Array<[number, number]>;
  seed: number;
}

export const DEFAULT_ROAD_LAB: RoadLabConfig = {
  preset: 'junction_hub',
  inclineGrade: 10,
  hillShape: 'ramp',
  crossingAngleDeg: 52,
  parking: 'both',
  potholeCount: 8,
  wetPuddles: true,
  showSplines: true,
  showProps: true,
  showBuildings: true,
  customPotholes: [],
  seed: 17,
};

export interface BuildingGenConfig {
  facade: FacadeStyleId;
  floors: number;
  baysX: number;
  baysZ: number;
  state: BuildingStateId;
  progress: number;
  craneColor: BuildingCraneColor;
  hasScaffold: boolean;
  hasCrane: boolean;
  blastRadius: number;
  blastHeightFrac: number;
  blastOffsetX: number;
  blastOffsetZ: number;
  blastNoise: number;
  seed: number;
}

export const DEFAULT_BUILDING_GEN: BuildingGenConfig = {
  facade: 'curtain_terracotta',
  floors: 8,
  baysX: 5,
  baysZ: 4,
  state: 'fractured',
  progress: 0.78,
  craneColor: 'yellow',
  hasScaffold: true,
  hasCrane: true,
  blastRadius: 7.4,
  blastHeightFrac: 0.56,
  blastOffsetX: 4.8,
  blastOffsetZ: 4.8,
  blastNoise: 0.28,
  seed: 42,
};

export interface BuildingController {
  hasFractureSim: () => boolean;
  hasBlastSphere: () => boolean;
  hasCranes: () => boolean;
  getDuration: () => number;
  getTime: () => number;
  getShardCount: () => number;
  detonate: () => void;
  setIntact: () => void;
  setSettled: () => void;
  setTime: (t: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setShowBlastSphere: (visible: boolean) => void;
  setCranesActive: (active: boolean) => void;
  hasPotholes?: () => boolean;
  hasSplineViz?: () => boolean;
  setPotholeLevel?: (level: RoadPotholeLevel) => void;
  setShowSplines?: (visible: boolean) => void;
}

export interface TankController {
  setDriveMode: (mode: TankDriveMode) => void;
  setSkirtsVisible: (visible: boolean) => void;
  setTurretSweep: (enabled: boolean) => void;
  fireGun: () => void;
}
export type RampMode = 'closed' | 'airdrop' | 'ground' | 'cycle';
export interface RampController {
  setMode: (mode: RampMode) => void;
  getMode: () => RampMode;
  getOpenAmount: () => number;
}
export type ShadingMode = 'flat-pbr' | 'faceted' | 'clay' | 'material-id';
export type OldShipClass = 'galleon' | 'caravel' | 'brigantine' | 'longship' | 'junk' | 'trireme';
export type ModernShipClass = 'freighter' | 'tanker' | 'corvette' | 'submarine' | 'icebreaker' | 'liner';

export interface DamageConfig {
  seed: number;
  /** 0.4 = light wrecking, 1.0 = standard AAA wreck, 1.6 = catastrophic shredded hull. */
  severity: number;
}

export const DEFAULT_DAMAGE: DamageConfig = { seed: 42, severity: 0.62 };

export interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export interface LightingMood {
  id: string;
  label: string;
  sunColor: string;
  sunIntensity: number;
  sunElevation: number; // degrees
  sunAzimuth: number;   // degrees
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fillColor: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  fogColor: string;
  fogDensity: number;
  skyZenith: string;
  skyHorizon: string;
  skyGround: string;
  sunDiscColor: string;
  exposure: number;
  godRayOpacity?: number;
  godRayColor?: string;
}

export interface SceneStats {
  triangles: number;
  vertices: number;
  meshes: number;
  materials: number;
  exportableMeshes: number;
}

export interface AnimatedRig {
  update: (elapsed: number, dt: number) => void;
}

export interface RacePortal {
  id: string;
  ship: string;
  kind: 'tunnel' | 'split' | 'deck-gap';
  /** World-space portal center & entry/exit guide points. */
  entry: [number, number, number];
  center: [number, number, number];
  exit: [number, number, number];
  width: number;
  height: number;
}

export interface BreakableTriggerMeta {
  id: string;
  ship: string;
  style: 'steel-grate' | 'wood-planks' | 'glass-atrium';
  center: [number, number, number];
  size: [number, number, number];
  /** Node name inside the exported glTF scene for engine trigger/destruction hookup. */
  nodeName: string;
}

export interface RaceTrackData {
  scene: string;
  closed: boolean;
  waypoints: [number, number, number][];
  portals: RacePortal[];
  breakables: BreakableTriggerMeta[];
}

export interface RaceController {
  setShowPath: (visible: boolean) => void;
  triggerBreak: (id?: string) => void;
  restoreAll: () => void;
  isAnyBroken: () => boolean;
  setDriveMode: (active: boolean) => void;
  isDriveMode: () => boolean;
  getDrivePose: () => { pos: THREE.Vector3; look: THREE.Vector3 } | null;
}

export interface BuiltScene {
  id: SceneId;
  title: string;
  subtitle: string;
  variant: EnvironmentVariant;
  root: THREE.Group;        // All exportable geometry (pure flat PBR materials)
  fxGroup: THREE.Group;     // Non-exported atmosphere FX (sky dome, god rays, water surface, particles, race ribbon)
  cameras: CameraPreset[];
  moods: LightingMood[];
  defaultMoodId: string;
  stats: SceneStats;
  animated: AnimatedRig[];
  isTurntable?: boolean;
  exportName: string;
  raceTrack?: RaceTrackData;
  raceController?: RaceController;
  rampController?: RampController;
  tankController?: TankController;
  commsController?: CommsController;
  buildingController?: BuildingController;
  /** Optional keyframe AnimationClips embedded into exported binary glTF 2.0 (.glb). */
  animations?: THREE.AnimationClip[];
}

export interface HullFootprint {
  cx: number;
  cz: number;
  yaw: number;      // radians rotation.y
  halfLen: number;
  halfBeam: number;
  scourDepth: number;
  driftHeight: number;
  driftSide: 1 | -1;
}

export type HeightFn = (x: number, z: number) => number;

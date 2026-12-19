import {
  Anchor,
  Building2,
  Compass,
  Crosshair,
  Dices,
  Download,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Grid3X3,
  Layers,
  Pause,
  Plane,
  Play,
  Radio,
  RotateCw,
  Route,
  Shield,
  Ship,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  TrainFront,
  TrainTrack,
  Trees,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { BUILDING_CATALOGUE, getBuildingEntry } from '../scene/buildingExhibits';
import { COMMS_CATALOGUE, getCommsEntry } from '../scene/commsExhibits';
import type {
  AircraftClass,
  AircraftVariant,
  BuildingCategory,
  BuildingClass,
  BuildingCraneColor,
  BuildingGenConfig,
  BuildingStateId,
  CameraPreset,
  CommsCategory,
  CommsClass,
  DamageConfig,
  EnvironmentVariant,
  FacadeStyleId,
  LightingMood,
  ModernShipClass,
  OldShipClass,
  RampMode,
  RoadHillShape,
  RoadLabConfig,
  RoadParkingMode,
  RoadPotholeLevel,
  RoadPresetId,
  SceneId,
  SceneStats,
  ShadingMode,
  TankClass,
  TankDriveMode,
  TankVariant,
  TankWeightClass,
  TrainClass,
  TrainCondition,
  TrainVariant,
} from '../scene/types';
import type { ViewerSettings } from './Viewport';

interface HudProps {
  sceneId: SceneId;
  variant: EnvironmentVariant;
  oldClass: OldShipClass;
  modernClass: ModernShipClass;
  aircraftClass: AircraftClass;
  aircraftVariant: AircraftVariant;
  rampMode: RampMode;
  trainClass: TrainClass;
  trainVariant: TrainVariant;
  trainCondition: TrainCondition;
  tankClass: TankClass;
  tankVariant: TankVariant;
  tankDriveMode: TankDriveMode;
  tankSkirts: boolean;
  tankTurretSweep: boolean;
  commsClass: CommsClass;
  commsWindSpeed: number;
  commsWiresLive: boolean;
  commsTrackActive: boolean;
  buildingClass: BuildingClass;
  buildingGen: BuildingGenConfig;
  roadLab: RoadLabConfig;
  buildingShowBlastSphere: boolean;
  buildingCranesActive: boolean;
  buildingPotholeLevel: RoadPotholeLevel;
  buildingShowSplines: boolean;
  roadPlacePotholeMode: boolean;
  buildingFracTime: number;
  buildingFracSpeed: number;
  damage: DamageConfig;
  gapsBroken: boolean;
  breakableCount: number;
  portalCount: number;
  title: string;
  subtitle: string;
  cameras: CameraPreset[];
  activeCameraId: string;
  stats: SceneStats | null;
  moods: LightingMood[];
  settings: ViewerSettings;
  inspectorOpen: boolean;
  hudHidden: boolean;
  exporting: 'glb' | 'obj' | null;
  onSelectScene: (id: SceneId) => void;
  onSelectVariant: (v: EnvironmentVariant) => void;
  onSelectOldClass: (c: OldShipClass) => void;
  onSelectModernClass: (c: ModernShipClass) => void;
  onSelectAircraftClass: (c: AircraftClass) => void;
  onSelectAircraftVariant: (v: AircraftVariant) => void;
  onSelectTrainClass: (c: TrainClass) => void;
  onSelectTrainVariant: (v: TrainVariant) => void;
  onSelectTrainCondition: (c: TrainCondition) => void;
  onSelectRampMode: (m: RampMode) => void;
  onSelectTankClass: (c: TankClass) => void;
  onSelectTankVariant: (v: TankVariant) => void;
  onSelectTankDriveMode: (m: TankDriveMode) => void;
  onToggleTankSkirts: () => void;
  onToggleTankTurretSweep: () => void;
  onFireTankGun: () => void;
  onSelectCommsClass: (c: CommsClass) => void;
  onChangeCommsWindSpeed: (mps: number) => void;
  onToggleCommsWiresLive: () => void;
  onToggleCommsTrackActive: () => void;
  onSelectBuildingClass: (c: BuildingClass) => void;
  onChangeBuildingGen: (cfg: BuildingGenConfig) => void;
  onChangeRoadLab: (cfg: RoadLabConfig) => void;
  onToggleBuildingBlastSphere: () => void;
  onToggleBuildingCranes: () => void;
  onCycleBuildingPotholes: () => void;
  onToggleBuildingSplines: () => void;
  onToggleRoadPlacePothole: () => void;
  onDetonateBuilding: () => void;
  onResetBuildingIntact: () => void;
  onSetBuildingSettled: () => void;
  onScrubBuildingFracture: (t: number) => void;
  onChangeBuildingFracSpeed: (s: number) => void;
  onChangeDamage: (d: DamageConfig) => void;
  onRerollDamage: () => void;
  onToggleBreakGaps: () => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onSelectMood: (mood: LightingMood) => void;
  onUpdateSettings: (patch: Partial<ViewerSettings>) => void;
  onToggleInspector: () => void;
  onToggleHudHidden: () => void;
  onExport: (format: 'glb' | 'obj') => void;
}

const SCENES: Array<{ id: SceneId; label: string; kind: 'desert' | 'ocean' | 'modern' | 'old' }> = [
  { id: 'desert', label: 'Desert (13)', kind: 'desert' },
  { id: 'ocean', label: 'Ocean (13)', kind: 'ocean' },
  { id: 'modern-asset', label: 'Modern (6)', kind: 'modern' },
  { id: 'old-asset', label: 'Old (6)', kind: 'old' },
];

const PLANE_SCENES: Array<{ id: SceneId; label: string; kind: 'boneyard' | 'jungle' | 'arctic' | 'city' | 'aircraft' }> = [
  { id: 'plane-desert', label: 'Boneyard', kind: 'boneyard' },
  { id: 'plane-jungle', label: 'Jungle', kind: 'jungle' },
  { id: 'plane-arctic', label: 'Arctic', kind: 'arctic' },
  { id: 'plane-city', label: 'City', kind: 'city' },
  { id: 'aircraft-asset', label: 'Aircraft (10)', kind: 'aircraft' },
];

const TRAIN_SCENES: Array<{ id: SceneId; label: string; kind: 'city' | 'desert' | 'forest' | 'trains' | 'tanks' | 'comms' | 'buildings' }> = [
  { id: 'train-city', label: 'Metro City', kind: 'city' },
  { id: 'train-desert', label: 'Desert Line', kind: 'desert' },
  { id: 'train-forest', label: 'Forest Line', kind: 'forest' },
  { id: 'train-asset', label: 'Trains (15)', kind: 'trains' },
  { id: 'tank-asset', label: 'Tanks (10)', kind: 'tanks' },
  { id: 'comms-asset', label: 'Comms (8)', kind: 'comms' },
  { id: 'building-asset', label: 'Cities & Roads (37)', kind: 'buildings' },
];

const BUILDING_TIERS: Array<{ id: BuildingCategory; label: string }> = [
  { id: 'roads', label: 'Roads (4)' },
  { id: 'shacks', label: 'Shacks (12)' },
  { id: 'road_lab', label: 'Road Lab' },
  { id: 'city', label: 'Cities (3)' },
  { id: 'facade', label: 'Facades (12)' },
  { id: 'construction', label: 'Build (3)' },
  { id: 'ruin', label: 'Ruins (3)' },
  { id: 'generator', label: 'Bldg Gen' },
];

const FACADE_LABELS: Array<{ id: FacadeStyleId; label: string }> = [
  { id: 'terracotta_fluted', label: '1. Terracotta Fluted' },
  { id: 'amber_stagger', label: '2. Amber Stagger' },
  { id: 'limestone_bronze', label: '3. Limestone Bronze' },
  { id: 'curtain_terracotta', label: '4. Curtain Terracotta' },
  { id: 'sawtooth_timber', label: '5. Sawtooth Timber' },
  { id: 'cobalt_checker', label: '6. Cobalt Checker' },
  { id: 'charcoal_cyan', label: '7. Charcoal Cyan' },
  { id: 'emerald_cantilever', label: '8. Emerald Cantilever' },
  { id: 'copper_origami', label: '9. Copper Origami' },
  { id: 'limestone_wave', label: '10. Limestone Wave' },
  { id: 'white_diamond', label: '11. White Diamond' },
  { id: 'origami_white', label: '12. Origami White' },
];

const COMMS_TIERS: Array<{ id: CommsCategory; label: string }> = [
  { id: 'tower', label: 'Towers (3)' },
  { id: 'satellite', label: 'Satellites (4)' },
  { id: 'equipment', label: 'Equipment (1)' },
];

const TRAIN_CLASSES: Array<{ id: TrainClass; label: string }> = [
  { id: 'diesel-loco', label: 'ES44 Diesel' },
  { id: 'steam-loco', label: '4-8-4 Steam' },
  { id: 'steam-tender', label: 'Tender' },
  { id: 'bullet-train', label: 'Bullet N700S' },
  { id: 'electric-loco', label: 'Vectron Elec' },
  { id: 'emd-f7', label: 'EMD F7A' },
  { id: 'passenger-diesel', label: 'Charger ALC' },
  { id: 'switcher-loco', label: 'SW1500' },
  { id: 'subway-emu', label: 'Subway EMU' },
  { id: 'passenger-coach', label: 'Coach' },
  { id: 'boxcar', label: 'Boxcar' },
  { id: 'tank-car', label: 'Tank Car' },
  { id: 'flatcar', label: 'Flatcar' },
  { id: 'hopper-car', label: 'Hopper' },
  { id: 'caboose', label: 'Caboose' },
];

const TRAIN_VARIANTS: Array<{ id: TrainVariant; label: string }> = [
  { id: 'city', label: 'City' },
  { id: 'desert', label: 'Desert' },
  { id: 'forest', label: 'Forest' },
  { id: 'arctic', label: 'Arctic' },
  { id: 'clean', label: 'Clean' },
];

const TRAIN_CONDITIONS: Array<{ id: TrainCondition; label: string }> = [
  { id: 'intact', label: 'Intact (Live)' },
  { id: 'abandoned', label: 'Abandoned' },
  { id: 'wrecked', label: 'Wrecked' },
];

const AIRCRAFT_CLASSES: Array<{ id: AircraftClass; label: string }> = [
  { id: 'ww2-fighter', label: 'P-51D Mustang' },
  { id: 'ww2-spitfire', label: 'Spitfire Mk IX' },
  { id: 'ww2-p38', label: 'P-38 Lightning' },
  { id: 'ww2-bf109', label: 'Bf 109G' },
  { id: 'ww2-transport', label: 'C-47 Skytrain' },
  { id: 'ww2-b17', label: 'B-17G Fortress' },
  { id: 'airliner-jet', label: '737 Airliner' },
  { id: 'turboprop', label: 'ATR 72' },
  { id: 'military-cargo', label: 'A400M Cargo' },
  { id: 'military-dropship', label: 'C-17 Dropship' },
];

const TANK_WEIGHT_TIERS: Array<{ id: TankWeightClass; label: string }> = [
  { id: 'light', label: 'Light (3)' },
  { id: 'medium', label: 'Medium (4)' },
  { id: 'heavy', label: 'Heavy (3)' },
];

const TANK_CLASSES: Array<{ id: TankClass; label: string; weight: TankWeightClass }> = [
  { id: 'r50-viper', label: 'R-50 Viper', weight: 'light' },
  { id: 'c105-strider', label: 'C105 Strider', weight: 'light' },
  { id: 'lx120-lynx', label: 'LX-120 Lynx', weight: 'light' },
  { id: 'l120-paladin', label: 'L-120 Paladin', weight: 'medium' },
  { id: 'm1x-vanguard', label: 'M1X Vanguard', weight: 'medium' },
  { id: 't94-volkov', label: 'T-94 Volkov', weight: 'medium' },
  { id: 'arc-valkyrie', label: 'ARC-3 Valkyrie', weight: 'medium' },
  { id: 'tiger-ironclad', label: 'Ironclad KF-EVO', weight: 'heavy' },
  { id: 'm140-kodiak', label: 'M140 Kodiak', weight: 'heavy' },
  { id: 'obj295-monolith', label: 'Obj-295 Monolith', weight: 'heavy' },
];

const TANK_VARIANTS: Array<{ id: TankVariant; label: string }> = [
  { id: 'standard', label: 'Expo Concept' },
  { id: 'desert', label: 'Desert' },
  { id: 'olive', label: 'Olive' },
  { id: 'arctic', label: 'Arctic' },
  { id: 'urban', label: 'Stealth Dark' },
];

const TANK_DRIVE_MODES: Array<{ id: TankDriveMode; label: string }> = [
  { id: 'bumps', label: 'Bump Course' },
  { id: 'forward', label: 'Forward' },
  { id: 'reverse', label: 'Reverse' },
  { id: 'pivot', label: 'Pivot Turn' },
  { id: 'stop', label: 'Stop' },
];

const RAMP_MODES: Array<{ id: RampMode; label: string }> = [
  { id: 'closed', label: 'Ramp Closed' },
  { id: 'airdrop', label: 'Airdrop (Flat)' },
  { id: 'ground', label: 'Ground Load' },
  { id: 'cycle', label: 'Auto Cycle' },
];

const AIRCRAFT_VARIANTS: Array<{ id: AircraftVariant; label: string }> = [
  { id: 'desert', label: 'Desert' },
  { id: 'jungle', label: 'Jungle' },
  { id: 'arctic', label: 'Arctic' },
  { id: 'city', label: 'City' },
  { id: 'ocean', label: 'Ocean' },
];

const OLD_CLASSES: Array<{ id: OldShipClass; label: string }> = [
  { id: 'galleon', label: 'Galleon' },
  { id: 'caravel', label: 'Caravel' },
  { id: 'brigantine', label: 'Brigantine' },
  { id: 'longship', label: 'Longship' },
  { id: 'junk', label: 'Junk' },
  { id: 'trireme', label: 'Trireme' },
];

const MODERN_CLASSES: Array<{ id: ModernShipClass; label: string }> = [
  { id: 'freighter', label: 'Freighter' },
  { id: 'tanker', label: 'Tanker' },
  { id: 'corvette', label: 'Corvette' },
  { id: 'submarine', label: 'Submarine' },
  { id: 'icebreaker', label: 'Icebreaker' },
  { id: 'liner', label: 'Ocean Liner' },
];

const SHADING_MODES: Array<{ id: ShadingMode; label: string }> = [
  { id: 'flat-pbr', label: 'Flat PBR' },
  { id: 'faceted', label: 'Faceted' },
  { id: 'clay', label: 'Clay' },
  { id: 'material-id', label: 'Mat ID' },
];

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

export function Hud({
  sceneId,
  variant,
  oldClass,
  modernClass,
  aircraftClass,
  aircraftVariant,
  rampMode,
  trainClass,
  trainVariant,
  trainCondition,
  tankClass,
  tankVariant,
  tankDriveMode,
  tankSkirts,
  tankTurretSweep,
  commsClass,
  commsWindSpeed,
  commsWiresLive,
  commsTrackActive,
  buildingClass,
  buildingGen,
  roadLab,
  buildingShowBlastSphere,
  buildingCranesActive,
  buildingPotholeLevel,
  buildingShowSplines,
  roadPlacePotholeMode,
  buildingFracTime,
  buildingFracSpeed,
  damage,
  gapsBroken,
  breakableCount,
  portalCount,
  title,
  subtitle,
  cameras,
  activeCameraId,
  stats,
  moods,
  settings,
  inspectorOpen,
  hudHidden,
  exporting,
  onSelectScene,
  onSelectVariant,
  onSelectOldClass,
  onSelectModernClass,
  onSelectAircraftClass,
  onSelectAircraftVariant,
  onSelectRampMode,
  onSelectTrainClass,
  onSelectTrainVariant,
  onSelectTrainCondition,
  onSelectTankClass,
  onSelectTankVariant,
  onSelectTankDriveMode,
  onToggleTankSkirts,
  onToggleTankTurretSweep,
  onFireTankGun,
  onSelectCommsClass,
  onChangeCommsWindSpeed,
  onToggleCommsWiresLive,
  onToggleCommsTrackActive,
  onSelectBuildingClass,
  onChangeBuildingGen,
  onChangeRoadLab,
  onToggleBuildingBlastSphere,
  onToggleBuildingCranes,
  onCycleBuildingPotholes,
  onToggleBuildingSplines,
  onToggleRoadPlacePothole,
  onDetonateBuilding,
  onResetBuildingIntact,
  onSetBuildingSettled,
  onScrubBuildingFracture,
  onChangeBuildingFracSpeed,
  onChangeDamage,
  onRerollDamage,
  onToggleBreakGaps,
  onSelectCamera,
  onSelectMood,
  onUpdateSettings,
  onToggleInspector,
  onToggleHudHidden,
  onExport,
}: HudProps) {
  const isTurntable = sceneId === 'modern-asset' || sceneId === 'old-asset';

  if (hudHidden) {
    return (
      <div className="hud-layer">
        <div className="hud-top-right">
          <button
            type="button"
            className="glass icon-pill-btn"
            onClick={onToggleHudHidden}
            title="Show interface (H)"
          >
            <Eye size={14} />
            Show HUD
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="hud-layer">
      {/* Top-left Brand & Scene Switcher (respects inspector rail width so buttons never collide!) */}
      <div className={`hud-top-left ${inspectorOpen ? 'with-inspector' : ''}`}>
        <div className="glass brand-card interactive">
          <span className="brand-dot" />
          <div>
            <h1 className="brand-title">Frontier</h1>
            <p className="brand-subtitle">
              {title || 'Loading…'} {subtitle ? `· ${subtitle}` : ''}
            </p>
          </div>
          <span className="brand-badge">FLAT PBR · 0 IMG</span>
        </div>

        <div className="glass scene-switcher interactive" role="tablist" aria-label="Scene selector">
          {SCENES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={sceneId === s.id}
              className={`seg-btn ${sceneId === s.id ? 'active' : ''}`}
              onClick={() => onSelectScene(s.id)}
            >
              {s.kind === 'desert' && <Sun size={13} />}
              {s.kind === 'ocean' && <Waves size={13} />}
              {s.kind === 'modern' && <Ship size={13} />}
              {s.kind === 'old' && <Anchor size={13} />}
              {s.label}
            </button>
          ))}

          {isTurntable && (
            <>
              <span className="seg-divider" />
              <button
                type="button"
                className={`seg-btn ${variant === 'desert' ? 'active' : ''}`}
                onClick={() => onSelectVariant('desert')}
                title="Sun-bleached desert weathering"
              >
                Dry
              </button>
              <button
                type="button"
                className={`seg-btn ${variant === 'ocean' ? 'active' : ''}`}
                onClick={() => onSelectVariant('ocean')}
                title="Barnacle & coral ocean weathering"
              >
                Submerged
              </button>
            </>
          )}
        </div>

        <div className="glass scene-switcher interactive" role="tablist" aria-label="Plane crash scenes">
          {PLANE_SCENES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={sceneId === s.id}
              className={`seg-btn ${sceneId === s.id ? 'active' : ''}`}
              onClick={() => onSelectScene(s.id)}
            >
              {s.kind === 'boneyard' && <Sun size={13} />}
              {s.kind === 'jungle' && <Trees size={13} />}
              {s.kind === 'arctic' && <Snowflake size={13} />}
              {s.kind === 'city' && <Building2 size={13} />}
              {s.kind === 'aircraft' && <Plane size={13} />}
              {s.label}
            </button>
          ))}
        </div>

        <div className="glass scene-switcher interactive" role="tablist" aria-label="Train apocalypse scenes">
          {TRAIN_SCENES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={sceneId === s.id}
              className={`seg-btn ${sceneId === s.id ? 'active' : ''}`}
              onClick={() => onSelectScene(s.id)}
            >
              {s.kind === 'city' && <Building2 size={13} />}
              {s.kind === 'desert' && <TrainTrack size={13} />}
              {s.kind === 'forest' && <Trees size={13} />}
              {s.kind === 'trains' && <TrainFront size={13} />}
              {s.kind === 'tanks' && <Shield size={13} />}
              {s.kind === 'comms' && <Radio size={13} />}
              {s.kind === 'buildings' && <Building2 size={13} />}
              {s.label}
            </button>
          ))}
        </div>

        {sceneId === 'building-asset' && (() => {
          const isGen = buildingClass === 'bldg_live_generator';
          const isRoadLab = buildingClass === 'road_live_lab';
          const entry = (isGen || isRoadLab) ? null : getBuildingEntry(buildingClass);
          const activeTier: BuildingCategory = isGen ? 'generator' : isRoadLab ? 'road_lab' : entry!.category;
          const visible = (isGen || isRoadLab) ? [] : BUILDING_CATALOGUE.filter((b) => b.category === activeTier);
          const hasFrac = isGen ? buildingGen.state === 'fractured' : Boolean(entry?.hasFracture);
          const hasSphere = isGen ? buildingGen.state === 'fractured' : Boolean(entry?.hasBlastSphere);
          const hasCranes = isGen ? (buildingGen.state === 'construction' && buildingGen.hasCrane) : Boolean(entry?.hasCranes);
          const hasPotholes = !isRoadLab && Boolean(entry?.hasPotholes);
          const hasSplineViz = !isRoadLab && Boolean(entry?.hasSplineViz);
          const setGen = (patch: Partial<BuildingGenConfig>) => onChangeBuildingGen({ ...buildingGen, ...patch });
          const setRoad = (patch: Partial<RoadLabConfig>) => onChangeRoadLab({ ...roadLab, ...patch });
          const applyMoodById = (id: string) => { const dm = moods.find((m) => m.id === id); if (dm) onSelectMood(dm); };
          const selStyle = { background: 'rgba(18,22,28,0.9)', color: '#fff', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 6, padding: '3px 6px', fontSize: 11 };
          return (
            <>
              <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap' }} role="tablist" aria-label="Buildings, Cities & Roads">
                {BUILDING_TIERS.map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTier === tier.id}
                    className={`seg-btn ${activeTier === tier.id ? 'active' : ''}`}
                    onClick={() => {
                      if (tier.id === 'generator') {
                        onSelectBuildingClass('bldg_live_generator');
                        applyMoodById(buildingGen.state === 'fractured' ? 'city-apocalypse' : 'city-daylight');
                      } else if (tier.id === 'road_lab') {
                        onSelectBuildingClass('road_live_lab');
                        applyMoodById(roadLab.hillShape === 'ridge' ? 'city-golden' : 'city-daylight');
                      } else if (activeTier !== tier.id) {
                        const first = BUILDING_CATALOGUE.find((b) => b.category === tier.id);
                        if (first) {
                          onSelectBuildingClass(first.id);
                          applyMoodById(first.defaultMoodId);
                        }
                      }
                    }}
                  >
                    {tier.label}
                  </button>
                ))}
                {!isGen && !isRoadLab && <span className="seg-divider" />}
                {visible.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    role="tab"
                    aria-selected={buildingClass === b.id}
                    className={`seg-btn ${buildingClass === b.id ? 'active' : ''}`}
                    onClick={() => {
                      onSelectBuildingClass(b.id);
                      applyMoodById(b.defaultMoodId);
                    }}
                  >
                    {b.shortLabel}
                  </button>
                ))}
              </div>

              {(hasFrac || hasSphere || hasCranes || hasPotholes || hasSplineViz) && (
                <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap', gap: 6, alignItems: 'center' }} aria-label="Fracture, Crane & Road Controls">
                  {hasPotholes && (
                    <button
                      type="button"
                      className={`seg-btn ${buildingPotholeLevel > 0 ? 'active' : ''}`}
                      onClick={onCycleBuildingPotholes}
                      title="Cycle 3D pothole density: Off -> Light -> Heavy"
                    >
                      Potholes: {buildingPotholeLevel === 0 ? 'OFF' : buildingPotholeLevel === 1 ? 'Light' : 'Heavy'}
                    </button>
                  )}
                  {hasSplineViz && (
                    <button
                      type="button"
                      className={`seg-btn ${buildingShowSplines ? 'active' : ''}`}
                      onClick={onToggleBuildingSplines}
                      title="Toggle cyan road spline ribbons & amber N-way junction hub beacons"
                    >
                      <Crosshair size={13} />
                      {buildingShowSplines ? 'Splines: ON' : 'Splines: OFF'}
                    </button>
                  )}
                  {hasFrac && (
                    <>
                      <button type="button" className="seg-btn active" onClick={onDetonateBuilding} title="Detonate noisy UV sphere & run fracture collapse physics">
                        <Flame size={13} /> Detonate
                      </button>
                      <button type="button" className="seg-btn" onClick={onResetBuildingIntact} title="Reassemble intact before detonation (zero rebar visible)">
                        Intact
                      </button>
                      <button type="button" className="seg-btn" onClick={onSetBuildingSettled} title="Jump to settled rubble pile">
                        Settled
                      </button>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, padding: '0 4px' }}>
                        t={buildingFracTime.toFixed(1)}s
                        <input
                          type="range" min={0} max={isGen ? 5.5 : 6.5} step={0.05}
                          value={buildingFracTime}
                          onChange={(e) => onScrubBuildingFracture(parseFloat(e.target.value))}
                          style={{ width: 92 }}
                        />
                      </label>
                      <button
                        type="button"
                        className={`seg-btn ${buildingFracSpeed < 0.8 ? 'active' : ''}`}
                        onClick={() => onChangeBuildingFracSpeed(buildingFracSpeed < 0.8 ? 1.0 : 0.35)}
                      >
                        {buildingFracSpeed < 0.8 ? '0.35× Slow' : '1.0×'}
                      </button>
                    </>
                  )}
                  {hasSphere && (
                    <button
                      type="button"
                      className={`seg-btn ${buildingShowBlastSphere ? 'active' : ''}`}
                      onClick={onToggleBuildingBlastSphere}
                      title="Toggle the noise-displaced UV sphere used to boolean-split the building"
                    >
                      <Crosshair size={13} />
                      {buildingShowBlastSphere ? 'UV Sphere: ON' : 'UV Sphere: OFF'}
                    </button>
                  )}
                  {hasCranes && (
                    <button
                      type="button"
                      className={`seg-btn ${buildingCranesActive ? 'active' : ''}`}
                      onClick={onToggleBuildingCranes}
                    >
                      <RotateCw size={13} />
                      {buildingCranesActive ? 'Cranes: ON' : 'Cranes: OFF'}
                    </button>
                  )}
                </div>
              )}

              {isGen && (
                <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 11 }} aria-label="Interactive Building Generator">
                  <select
                    value={buildingGen.facade}
                    onChange={(e) => setGen({ facade: e.target.value as FacadeStyleId })}
                    style={{ background: 'rgba(18,22,28,0.9)', color: '#fff', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 6, padding: '3px 6px', fontSize: 11 }}
                  >
                    {FACADE_LABELS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                  </select>
                  {(['completed', 'construction', 'fractured'] as BuildingStateId[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`seg-btn ${buildingGen.state === st ? 'active' : ''}`}
                      onClick={() => {
                        setGen({ state: st });
                        applyMoodById(st === 'fractured' ? 'city-apocalypse' : 'city-daylight');
                      }}
                    >
                      {st === 'completed' ? 'Completed' : st === 'construction' ? 'Construction' : 'Blast Fracture'}
                    </button>
                  ))}
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {buildingGen.floors}F
                    <input type="range" min={3} max={14} step={1} value={buildingGen.floors} onChange={(e) => setGen({ floors: parseInt(e.target.value, 10) })} style={{ width: 58 }} />
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {buildingGen.baysX}×{buildingGen.baysZ}
                    <input type="range" min={3} max={7} step={1} value={buildingGen.baysX} onChange={(e) => setGen({ baysX: parseInt(e.target.value, 10) })} style={{ width: 40 }} />
                    <input type="range" min={2} max={6} step={1} value={buildingGen.baysZ} onChange={(e) => setGen({ baysZ: parseInt(e.target.value, 10) })} style={{ width: 40 }} />
                  </label>
                  {buildingGen.state === 'construction' && (
                    <>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {Math.round(buildingGen.progress * 100)}%
                        <input type="range" min={0.42} max={0.95} step={0.05} value={buildingGen.progress} onChange={(e) => setGen({ progress: parseFloat(e.target.value) })} style={{ width: 52 }} />
                      </label>
                      <button type="button" className={`seg-btn ${buildingGen.hasScaffold ? 'active' : ''}`} onClick={() => setGen({ hasScaffold: !buildingGen.hasScaffold })}>Scaffold</button>
                      <button type="button" className={`seg-btn ${buildingGen.hasCrane ? 'active' : ''}`} onClick={() => setGen({ hasCrane: !buildingGen.hasCrane })}>Crane</button>
                      {buildingGen.hasCrane && (
                        <select value={buildingGen.craneColor} onChange={(e) => setGen({ craneColor: e.target.value as BuildingCraneColor })} style={selStyle}>
                          <option value="yellow">Yellow</option>
                          <option value="red">Red</option>
                          <option value="blue">Blue</option>
                        </select>
                      )}
                    </>
                  )}
                  {buildingGen.state === 'fractured' && (
                    <>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        R={buildingGen.blastRadius.toFixed(1)}m
                        <input type="range" min={3.5} max={11.5} step={0.4} value={buildingGen.blastRadius} onChange={(e) => setGen({ blastRadius: parseFloat(e.target.value) })} style={{ width: 58 }} />
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        H={Math.round(buildingGen.blastHeightFrac * 100)}%
                        <input type="range" min={0.18} max={0.88} step={0.04} value={buildingGen.blastHeightFrac} onChange={(e) => setGen({ blastHeightFrac: parseFloat(e.target.value) })} style={{ width: 50 }} />
                      </label>
                    </>
                  )}
                  <button type="button" className="seg-btn" onClick={() => setGen({ seed: (buildingGen.seed + 17) % 999 })} title="Randomize seed">
                    <Dices size={13} /> Seed {buildingGen.seed}
                  </button>
                </div>
              )}

              {isRoadLab && (
                <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 11 }} aria-label="Interactive Spline Road Lab">
                  <select value={roadLab.preset} onChange={(e) => setRoad({ preset: e.target.value as RoadPresetId, customPotholes: [] })} style={selStyle} title="Road network preset">
                    <option value="junction_hub">5-Way Hub + Branch</option>
                    <option value="hillside">Hillside Switchback</option>
                    <option value="starburst_6">6-Way Starburst</option>
                    <option value="crisscross">Angled Crisscross</option>
                  </select>
                  <select value={roadLab.hillShape} onChange={(e) => setRoad({ hillShape: e.target.value as RoadHillShape })} style={selStyle} title="Terrain incline shape">
                    <option value="flat">Flat</option>
                    <option value="ramp">Hill Ramp</option>
                    <option value="ridge">Mountain Ridge</option>
                  </select>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    Grade {roadLab.inclineGrade}%
                    <input type="range" min={0} max={22} step={1} value={roadLab.inclineGrade} onChange={(e) => setRoad({ inclineGrade: parseInt(e.target.value, 10) })} style={{ width: 52 }} />
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    Angle {roadLab.crossingAngleDeg}°
                    <input type="range" min={25} max={90} step={1} value={roadLab.crossingAngleDeg} onChange={(e) => setRoad({ crossingAngleDeg: parseInt(e.target.value, 10) })} style={{ width: 52 }} />
                  </label>
                  <select value={roadLab.parking} onChange={(e) => setRoad({ parking: e.target.value as RoadParkingMode })} style={selStyle} title="Parking bay layout">
                    <option value="both">Parallel + 45°</option>
                    <option value="parallel">Parallel</option>
                    <option value="angled">45° Angled</option>
                    <option value="none">No Parking</option>
                  </select>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    Potholes {roadLab.potholeCount + roadLab.customPotholes.length}
                    <input type="range" min={0} max={28} step={1} value={roadLab.potholeCount} onChange={(e) => setRoad({ potholeCount: parseInt(e.target.value, 10) })} style={{ width: 48 }} />
                  </label>
                  <button type="button" className="seg-btn" onClick={() => setRoad({ potholeCount: Math.min(28, roadLab.potholeCount + 1) })} title="Add 1 pothole">+1</button>
                  <button type="button" className={`seg-btn ${roadPlacePotholeMode ? 'active' : ''}`} onClick={onToggleRoadPlacePothole} title="Click directly on any asphalt road to place a 3D pothole">
                    {roadPlacePotholeMode ? 'Click Road: ON' : 'Place Pothole'}
                  </button>
                  <button type="button" className="seg-btn" onClick={() => setRoad({ potholeCount: 0, customPotholes: [] })} title="Clear all potholes">Clear</button>
                  <button type="button" className={`seg-btn ${roadLab.wetPuddles ? 'active' : ''}`} onClick={() => setRoad({ wetPuddles: !roadLab.wetPuddles })}>Wet</button>
                  <button type="button" className={`seg-btn ${roadLab.showSplines ? 'active' : ''}`} onClick={() => setRoad({ showSplines: !roadLab.showSplines })}>Splines</button>
                  <button type="button" className={`seg-btn ${roadLab.showProps ? 'active' : ''}`} onClick={() => setRoad({ showProps: !roadLab.showProps })}>Props</button>
                  <button type="button" className={`seg-btn ${roadLab.showBuildings ? 'active' : ''}`} onClick={() => setRoad({ showBuildings: !roadLab.showBuildings })}>Bldgs</button>
                  <button type="button" className="seg-btn" onClick={() => setRoad({ seed: (roadLab.seed + 13) % 999 })} title="Randomize pothole & paver seed">
                    <Dices size={13} /> {roadLab.seed}
                  </button>
                </div>
              )}
            </>
          );
        })()}

        {sceneId === 'comms-asset' && (() => {
          const entry = getCommsEntry(commsClass);
          const visible = COMMS_CATALOGUE.filter((c) => c.category === entry.category);
          return (
            <>
              <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap' }} role="tablist" aria-label="Comms exhibit">
                {COMMS_TIERS.map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    role="tab"
                    aria-selected={entry.category === tier.id}
                    className={`seg-btn ${entry.category === tier.id ? 'active' : ''}`}
                    onClick={() => {
                      if (entry.category !== tier.id) {
                        const first = COMMS_CATALOGUE.find((c) => c.category === tier.id);
                        if (first) {
                          onSelectCommsClass(first.id);
                          const dm = moods.find((m) => m.id === first.defaultMoodId);
                          if (dm) onSelectMood(dm);
                        }
                      }
                    }}
                  >
                    {tier.label}
                  </button>
                ))}
                <span className="seg-divider" />
                {visible.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={commsClass === c.id}
                    className={`seg-btn ${commsClass === c.id ? 'active' : ''}`}
                    onClick={() => {
                      onSelectCommsClass(c.id);
                      const dm = moods.find((m) => m.id === c.defaultMoodId);
                      if (dm) onSelectMood(dm);
                    }}
                  >
                    {c.shortLabel}
                  </button>
                ))}
              </div>
              <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap', gap: 6, alignItems: 'center' }} aria-label="Wire simulation & tracking">
                <button
                  type="button"
                  className={`seg-btn ${commsWiresLive ? 'active' : ''}`}
                  onClick={onToggleCommsWiresLive}
                  title="Toggle real-time WebGL Verlet wire sway vs static C++ rest catenary"
                >
                  <Wind size={13} />
                  {commsWiresLive ? 'Wires: Live Sim' : 'Wires: C++ Static'}
                </button>
                {commsWiresLive && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, padding: '0 6px', opacity: 0.92 }}>
                    Wind {commsWindSpeed.toFixed(1)} m/s
                    <input
                      type="range"
                      min={0}
                      max={22}
                      step={0.5}
                      value={commsWindSpeed}
                      onChange={(e) => onChangeCommsWindSpeed(parseFloat(e.target.value))}
                      style={{ width: 82 }}
                    />
                  </label>
                )}
                {entry.mode !== 'static' && (
                  <button
                    type="button"
                    className={`seg-btn ${commsTrackActive ? 'active' : ''}`}
                    onClick={onToggleCommsTrackActive}
                    title="Toggle Azimuth/Elevation radar sweep or satellite sky tracking"
                  >
                    <RotateCw size={13} />
                    {entry.mode === 'radar-spin' ? (commsTrackActive ? 'Sweep: ON' : 'Sweep: OFF') : commsTrackActive ? 'Track: ON' : 'Track: OFF'}
                  </button>
                )}
              </div>
            </>
          );
        })()}

        {sceneId === 'tank-asset' && (() => {
          const activeWeight: TankWeightClass =
            TANK_CLASSES.find((c) => c.id === tankClass)?.weight ?? 'medium';
          const visibleTanks = TANK_CLASSES.filter((c) => c.weight === activeWeight);
          return (
          <>
            <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap' }} role="tablist" aria-label="Tank class">
              {TANK_WEIGHT_TIERS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  role="tab"
                  aria-selected={activeWeight === tier.id}
                  className={`seg-btn ${activeWeight === tier.id ? 'active' : ''}`}
                  onClick={() => {
                    if (activeWeight !== tier.id) {
                      const first = TANK_CLASSES.find((c) => c.weight === tier.id);
                      if (first) onSelectTankClass(first.id);
                    }
                  }}
                >
                  {tier.label}
                </button>
              ))}
              <span className="seg-divider" />
              {visibleTanks.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={tankClass === c.id}
                  className={`seg-btn ${tankClass === c.id ? 'active' : ''}`}
                  onClick={() => onSelectTankClass(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap' }} role="tablist" aria-label="Armor finish">
              {TANK_VARIANTS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={tankVariant === v.id}
                  className={`seg-btn ${tankVariant === v.id ? 'active' : ''}`}
                  onClick={() => onSelectTankVariant(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap' }} role="tablist" aria-label="Tread simulation">
              {TANK_DRIVE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={tankDriveMode === m.id}
                  className={`seg-btn ${tankDriveMode === m.id ? 'active' : ''}`}
                  onClick={() => onSelectTankDriveMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
              <button
                type="button"
                className={`seg-btn ${tankSkirts ? 'active' : ''}`}
                onClick={onToggleTankSkirts}
                title="Hide side armor skirts to inspect articulated tracks, rollers & swingarms"
              >
                Skirts {tankSkirts ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className={`seg-btn ${tankTurretSweep ? 'active' : ''}`}
                onClick={onToggleTankTurretSweep}
              >
                Turret Sweep
              </button>
              <button
                type="button"
                className="seg-btn active"
                onClick={onFireTankGun}
                title="Fire main cannon (triggers recoil & hull suspension kickback)"
              >
                <Crosshair size={13} /> Fire Gun
              </button>
            </div>
          </>
          );
        })()}

        {sceneId === 'train-asset' && (
          <>
            <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap' }} role="tablist" aria-label="Train class">
              {TRAIN_CLASSES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={trainClass === c.id}
                  className={`seg-btn ${trainClass === c.id ? 'active' : ''}`}
                  onClick={() => onSelectTrainClass(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap' }} role="tablist" aria-label="Train biome and state">
              {TRAIN_VARIANTS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={trainVariant === v.id}
                  className={`seg-btn ${trainVariant === v.id ? 'active' : ''}`}
                  onClick={() => onSelectTrainVariant(v.id)}
                >
                  {v.label}
                </button>
              ))}
              <span className="seg-divider" />
              {TRAIN_CONDITIONS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  role="tab"
                  aria-selected={trainCondition === st.id}
                  className={`seg-btn ${trainCondition === st.id ? 'active' : ''}`}
                  onClick={() => onSelectTrainCondition(st.id)}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </>
        )}

        {sceneId === 'aircraft-asset' && (
          <>
            <div className="glass scene-switcher interactive" style={{ flexWrap: 'wrap' }} role="tablist" aria-label="Aircraft class">
              {AIRCRAFT_CLASSES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={aircraftClass === c.id}
                  className={`seg-btn ${aircraftClass === c.id ? 'active' : ''}`}
                  onClick={() => onSelectAircraftClass(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="glass scene-switcher interactive" role="tablist" aria-label="Aircraft biome skin">
              {AIRCRAFT_VARIANTS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={aircraftVariant === v.id}
                  className={`seg-btn ${aircraftVariant === v.id ? 'active' : ''}`}
                  onClick={() => onSelectAircraftVariant(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>
            {aircraftClass === 'military-dropship' && (
              <div className="glass scene-switcher interactive" role="tablist" aria-label="Rear cargo ramp">
                {RAMP_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={rampMode === m.id}
                    className={`seg-btn ${rampMode === m.id ? 'active' : ''}`}
                    onClick={() => onSelectRampMode(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {sceneId === 'old-asset' && (
          <div className="glass scene-switcher interactive" role="tablist" aria-label="Old ship class">
            {OLD_CLASSES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={oldClass === c.id}
                className={`seg-btn ${oldClass === c.id ? 'active' : ''}`}
                onClick={() => onSelectOldClass(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}

        {sceneId === 'modern-asset' && (
          <div className="glass scene-switcher interactive" role="tablist" aria-label="Modern ship class">
            {MODERN_CLASSES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={modernClass === c.id}
                className={`seg-btn ${modernClass === c.id ? 'active' : ''}`}
                onClick={() => onSelectModernClass(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top-right Collapsible Inspector */}
      <div className="hud-top-right">
        <div className="hud-toggle-row">
          <button
            type="button"
            className="glass icon-pill-btn"
            onClick={onToggleHudHidden}
            title="Hide HUD for clean fullscreen (H)"
            aria-label="Hide HUD"
          >
            <EyeOff size={14} />
          </button>
          <button
            type="button"
            className="glass icon-pill-btn"
            onClick={onToggleInspector}
            aria-expanded={inspectorOpen}
          >
            {inspectorOpen ? <X size={14} /> : <SlidersHorizontal size={14} />}
            Inspector
          </button>
        </div>

        {inspectorOpen && (
          <aside className="glass inspector-panel interactive" aria-label="Scene inspector">
            {/* Raceable Path & Breakable Deck Gaps */}
            <div className="inspector-section">
              <div className="section-label">
                <span>Race &amp; Breakables ({portalCount}T · {breakableCount}G)</span>
                <Flag size={12} />
              </div>
              <div className="pill-grid-2">
                <button
                  type="button"
                  className={`chip-btn ${settings.showRacePath || settings.driveTest ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ showRacePath: !settings.showRacePath })}
                  title="Toggle drive-through spline path overlay (P)"
                >
                  <Route size={12} />
                  Race Path [P]
                </button>
                <button
                  type="button"
                  className={`chip-btn ${settings.driveTest ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ driveTest: !settings.driveTest, showRacePath: !settings.driveTest ? true : settings.showRacePath })}
                  title="Ride through ship breach tunnels (F)"
                >
                  {settings.driveTest ? <Pause size={12} /> : <Play size={12} />}
                  Drive Test [F]
                </button>
              </div>
              <button
                type="button"
                className={`chip-btn ${gapsBroken ? 'active' : ''}`}
                onClick={onToggleBreakGaps}
                title="Shatter or restore breakable deck gaps (B)"
              >
                <Flame size={12} />
                {gapsBroken ? 'Restore Gaps [B]' : `Break Gaps (${breakableCount}) [B]`}
              </button>
            </div>

            {/* Procedural Damage */}
            <div className="inspector-section">
              <div className="section-label">
                <span>Procedural Damage · #{damage.seed}</span>
                <Dices size={12} />
              </div>
              <button
                type="button"
                className="chip-btn"
                onClick={onRerollDamage}
              >
                <Dices size={12} />
                Reroll Damage Seed
              </button>
              <div className="slider-row">
                <div className="slider-head">
                  <span>Breach Severity</span>
                  <span className="slider-val">{Math.round(damage.severity * 100)}%</span>
                </div>
                <input
                  className="studio-slider"
                  type="range"
                  min={0.25}
                  max={1.0}
                  step={0.05}
                  value={damage.severity}
                  onChange={(e) => onChangeDamage({ ...damage, severity: Number(e.target.value) })}
                />
              </div>
            </div>

            {/* Shading */}
            <div className="inspector-section">
              <div className="section-label">
                <span>Shading &amp; Topology</span>
                <Layers size={12} />
              </div>
              <div className="pill-grid-2">
                {SHADING_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`chip-btn ${settings.shading === m.id ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ shading: m.id })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`chip-btn ${settings.wireframe ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ wireframe: !settings.wireframe })}
              >
                <Grid3X3 size={12} />
                Wireframe Overlay
              </button>
            </div>

            {/* Lighting Moods */}
            <div className="inspector-section">
              <div className="section-label">
                <span>Lighting Mood</span>
                <Sun size={12} />
              </div>
              <div className={moods.length === 3 ? 'pill-grid-3' : 'pill-grid-2'}>
                {moods.map((mood) => (
                  <button
                    key={mood.id}
                    type="button"
                    className={`chip-btn ${settings.mood.id === mood.id ? 'active' : ''}`}
                    onClick={() => onSelectMood(mood)}
                  >
                    {mood.label}
                  </button>
                ))}
              </div>

              <div className="slider-row">
                <div className="slider-head">
                  <span>Sun Azimuth</span>
                  <span className="slider-val">{Math.round(settings.sunAzimuth)}°</span>
                </div>
                <input
                  className="studio-slider"
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={settings.sunAzimuth}
                  onChange={(e) => onUpdateSettings({ sunAzimuth: Number(e.target.value) })}
                />
              </div>

              <div className="slider-row">
                <div className="slider-head">
                  <span>Sun Elevation</span>
                  <span className="slider-val">{Math.round(settings.sunElevation)}°</span>
                </div>
                <input
                  className="studio-slider"
                  type="range"
                  min={4}
                  max={85}
                  step={1}
                  value={settings.sunElevation}
                  onChange={(e) => onUpdateSettings({ sunElevation: Number(e.target.value) })}
                />
              </div>

              <div className="slider-row">
                <div className="slider-head">
                  <span>Exposure</span>
                  <span className="slider-val">{settings.exposure.toFixed(2)}</span>
                </div>
                <input
                  className="studio-slider"
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.02}
                  value={settings.exposure}
                  onChange={(e) => onUpdateSettings({ exposure: Number(e.target.value) })}
                />
              </div>

              {!isTurntable && (
                <div className="slider-row">
                  <div className="slider-head">
                    <span>Atmosphere Fog</span>
                    <span className="slider-val">{(settings.fogDensity * 1000).toFixed(1)}</span>
                  </div>
                  <input
                    className="studio-slider"
                    type="range"
                    min={0}
                    max={0.022}
                    step={0.0002}
                    value={settings.fogDensity}
                    onChange={(e) => onUpdateSettings({ fogDensity: Number(e.target.value) })}
                  />
                </div>
              )}
            </div>

            {/* Playback & Toggles */}
            <div className="inspector-section">
              <div className="section-label">
                <span>Viewport Controls</span>
                <Sparkles size={12} />
              </div>
              <div className="toggle-list">
                <button
                  type="button"
                  className={`chip-btn ${settings.shadows ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ shadows: !settings.shadows })}
                >
                  Shadows
                </button>
                <button
                  type="button"
                  className={`chip-btn ${settings.autoOrbit ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ autoOrbit: !settings.autoOrbit })}
                >
                  <RotateCw size={11} />
                  Auto-Orbit
                </button>
                {!isTurntable && (
                  <button
                    type="button"
                    className={`chip-btn ${settings.fxEnabled ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ fxEnabled: !settings.fxEnabled })}
                  >
                    FX / Rays
                  </button>
                )}
                {(!isTurntable || sceneId === 'old-asset') && (
                  <button
                    type="button"
                    className={`chip-btn ${settings.animate ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ animate: !settings.animate })}
                  >
                    {settings.animate ? <Pause size={11} /> : <Play size={11} />}
                    {sceneId === 'old-asset' ? 'Sway Ropes' : 'Animate'}
                  </button>
                )}
              </div>
              {sceneId === 'ocean' && (
                <button
                  type="button"
                  className={`chip-btn ${settings.causticsShimmer ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ causticsShimmer: !settings.causticsShimmer })}
                >
                  <Waves size={11} />
                  Caustic Light Shimmer
                </button>
              )}
            </div>

            {/* Game-Engine Export */}
            <div className="inspector-section">
              <div className="section-label">
                <span>Export Asset</span>
                <Download size={12} />
              </div>
              <div className="pill-grid-2">
                <button
                  type="button"
                  className="export-btn"
                  disabled={exporting !== null}
                  onClick={() => onExport('glb')}
                >
                  <Download size={12} />
                  {exporting === 'glb' ? 'Packing…' : 'Export .GLB'}
                </button>
                <button
                  type="button"
                  className="export-btn secondary"
                  disabled={exporting !== null}
                  onClick={() => onExport('obj')}
                >
                  <Download size={12} />
                  {exporting === 'obj' ? 'Writing…' : 'Export .OBJ'}
                </button>
              </div>
              <p className="export-note">
                1 unit = 1 m, Y-up. Always exports clean Flat PBR slots without sky FX. Pre-built packs live in{' '}
                <code>exports/</code>.
              </p>
            </div>

            {/* Building & City Exhibit Highlights (C++20 / Live Generator) */}
            {sceneId === 'building-asset' && (
              <div className="inspector-section">
                <div className="section-label">
                  <span>
                    {buildingClass === 'bldg_live_generator'
                      ? 'Live Generator Pipeline'
                      : buildingClass === 'road_live_lab'
                        ? 'Live Spline Road Engine'
                        : 'Architecture & Physics (C++20)'}
                  </span>
                  <Building2 size={12} />
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {(buildingClass === 'bldg_live_generator'
                    ? ['12 Facades', 'Proper Ground Floor', 'Zero Rebar on Intact', 'Noisy UV Sphere', 'Real-Time Physics', 'Exportable GLB']
                    : buildingClass === 'road_live_lab'
                      ? ['Catmull-Rom Splines', 'Auto N-Way Junctions', '0–22% Hill Incline', 'Parallel & 45° Parking', 'Click-to-Add Potholes', 'Exportable GLB']
                      : getBuildingEntry(buildingClass).tags
                  ).map((tag) => (
                    <span
                      key={tag}
                      style={{
                        fontSize: 10,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: 'rgba(255,255,255,0.08)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: 'rgba(255,255,255,0.88)',
                      }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Comms Hardware Parts Legend (C++20 Exhibits) */}
            {sceneId === 'comms-asset' && (
              <div className="inspector-section">
                <div className="section-label">
                  <span>Hardware Parts (C++20)</span>
                  <Radio size={12} />
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {getCommsEntry(commsClass).parts.map((part) => (
                    <span
                      key={part}
                      style={{
                        fontSize: 10,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: 'rgba(255,255,255,0.08)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        color: 'rgba(255,255,255,0.88)',
                      }}
                    >
                      {part}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Telemetry */}
            {stats && (
              <div className="inspector-section">
                <div className="section-label">
                  <span>Scene Telemetry</span>
                  <Compass size={12} />
                </div>
                <div className="stats-grid">
                  <div className="stat-box">
                    <div className="stat-k">Triangles</div>
                    <div className="stat-v">{fmt(stats.triangles)}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-k">Vertices</div>
                    <div className="stat-v">{fmt(stats.vertices)}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-k">Meshes</div>
                    <div className="stat-v">{fmt(stats.meshes)}</div>
                  </div>
                  <div className="stat-box">
                    <div className="stat-k">Flat Mats</div>
                    <div className="stat-v">{fmt(stats.materials)}</div>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Camera Presets Dock */}
      {cameras.length > 0 && (
        <div className="hud-bottom">
          <div className="glass camera-dock interactive" role="group" aria-label="Camera presets">
            {cameras.map((cam, i) => (
              <button
                key={cam.id}
                type="button"
                className={`cam-btn ${activeCameraId === cam.id ? 'active' : ''}`}
                onClick={() => onSelectCamera(cam)}
              >
                <span className="cam-idx">{i + 1}</span>
                {cam.label}
              </button>
            ))}
          </div>
          <div className="controls-hint">
            Orbit · WASD/QE Fly · 1–{cameras.length} Views · P Path · F Drive · B Break · H HUD
          </div>
        </div>
      )}
    </div>
  );
}

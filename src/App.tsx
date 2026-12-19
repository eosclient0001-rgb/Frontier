import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BLDG_MOODS,
  COMMS_MOODS,
  DESERT_MOODS,
  OCEAN_MOODS,
  PLANE_ARCTIC_MOODS,
  PLANE_CITY_MOODS,
  PLANE_DESERT_MOODS,
  PLANE_JUNGLE_MOODS,
  STUDIO_MOODS,
  TRAIN_FOREST_MOODS,
} from './scene/materials';
import {
  DEFAULT_BUILDING_GEN,
  DEFAULT_DAMAGE,
  DEFAULT_ROAD_LAB,
  type AircraftClass,
  type AircraftVariant,
  type BuildingClass,
  type BuildingGenConfig,
  type CameraPreset,
  type CommsClass,
  type DamageConfig,
  type EnvironmentVariant,
  type LightingMood,
  type ModernShipClass,
  type OldShipClass,
  type RampMode,
  type RoadLabConfig,
  type RoadPotholeLevel,
  type SceneId,
  type SceneStats,
  type TankClass,
  type TankDriveMode,
  type TankVariant,
  type TrainClass,
  type TrainCondition,
  type TrainVariant,
} from './scene/types';
import { getBuildingEntry } from './scene/buildingExhibits';
import { getCommsEntry } from './scene/commsExhibits';
import { Hud } from './components/Hud';
import { Viewport, type ViewerSettings, type ViewportHandle } from './components/Viewport';

function moodsForScene(id: SceneId): LightingMood[] {
  if (id === 'desert') return DESERT_MOODS;
  if (id === 'ocean') return OCEAN_MOODS;
  if (id === 'plane-desert' || id === 'train-desert') return PLANE_DESERT_MOODS;
  if (id === 'plane-jungle') return PLANE_JUNGLE_MOODS;
  if (id === 'plane-arctic') return PLANE_ARCTIC_MOODS;
  if (id === 'plane-city' || id === 'train-city') return PLANE_CITY_MOODS;
  if (id === 'train-forest') return TRAIN_FOREST_MOODS;
  if (id === 'comms-asset') return COMMS_MOODS;
  if (id === 'building-asset') return BLDG_MOODS;
  return STUDIO_MOODS;
}

function makeMoodSettings(mood: LightingMood, prev?: Partial<ViewerSettings>): ViewerSettings {
  return {
    shading: prev?.shading ?? 'flat-pbr',
    wireframe: prev?.wireframe ?? false,
    mood,
    sunAzimuth: mood.sunAzimuth,
    sunElevation: mood.sunElevation,
    exposure: mood.exposure,
    fogDensity: mood.fogDensity,
    shadows: prev?.shadows ?? true,
    fxEnabled: prev?.fxEnabled ?? true,
    animate: prev?.animate ?? true,
    autoOrbit: prev?.autoOrbit ?? false,
    causticsShimmer: prev?.causticsShimmer ?? true,
    showRacePath: prev?.showRacePath ?? false,
    driveTest: prev?.driveTest ?? false,
  };
}

export default function App() {
  const viewportRef = useRef<ViewportHandle | null>(null);

  const [sceneId, setSceneId] = useState<SceneId>('desert');
  const [variant, setVariant] = useState<EnvironmentVariant>('desert');
  const [oldClass, setOldClass] = useState<OldShipClass>('galleon');
  const [modernClass, setModernClass] = useState<ModernShipClass>('freighter');
  const [aircraftClass, setAircraftClass] = useState<AircraftClass>('airliner-jet');
  const [aircraftVariant, setAircraftVariant] = useState<AircraftVariant>('desert');
  const [rampMode, setRampMode] = useState<RampMode>('cycle');
  const [trainClass, setTrainClass] = useState<TrainClass>('diesel-loco');
  const [trainVariant, setTrainVariant] = useState<TrainVariant>('desert');
  const [trainCondition, setTrainCondition] = useState<TrainCondition>('abandoned');
  const [tankClass, setTankClass] = useState<TankClass>('m1x-vanguard');
  const [tankVariant, setTankVariant] = useState<TankVariant>('standard');
  const [tankDriveMode, setTankDriveMode] = useState<TankDriveMode>('bumps');
  const [tankSkirts, setTankSkirts] = useState<boolean>(true);
  const [tankTurretSweep, setTankTurretSweep] = useState<boolean>(true);
  const [commsClass, setCommsClass] = useState<CommsClass>('comms_cell_monopole');
  const [commsWindSpeed, setCommsWindSpeed] = useState<number>(6.5);
  const [commsWiresLive, setCommsWiresLive] = useState<boolean>(true);
  const [commsTrackActive, setCommsTrackActive] = useState<boolean>(true);
  const [buildingClass, setBuildingClass] = useState<BuildingClass>('road_junction_block');
  const [buildingGen, setBuildingGen] = useState<BuildingGenConfig>(DEFAULT_BUILDING_GEN);
  const [roadLab, setRoadLab] = useState<RoadLabConfig>(DEFAULT_ROAD_LAB);
  const [buildingShowBlastSphere, setBuildingShowBlastSphere] = useState<boolean>(false);
  const [buildingCranesActive, setBuildingCranesActive] = useState<boolean>(true);
  const [buildingPotholeLevel, setBuildingPotholeLevel] = useState<RoadPotholeLevel>(1);
  const [buildingShowSplines, setBuildingShowSplines] = useState<boolean>(false);
  const [roadPlacePotholeMode, setRoadPlacePotholeMode] = useState<boolean>(false);
  const [buildingFracTime, setBuildingFracTime] = useState<number>(6.5);
  const [buildingFracSpeed, setBuildingFracSpeed] = useState<number>(1.0);
  const [damage, setDamage] = useState<DamageConfig>(DEFAULT_DAMAGE);
  const [gapsBroken, setGapsBroken] = useState<boolean>(false);
  const [settings, setSettings] = useState<ViewerSettings>(() => makeMoodSettings(DESERT_MOODS[0]));

  const [meta, setMeta] = useState<{
    title: string;
    subtitle: string;
    cameras: CameraPreset[];
    stats: SceneStats | null;
    breakableCount: number;
    portalCount: number;
  }>({
    title: 'Skeleton Dune',
    subtitle: '13-Ship Desert Graveyard',
    cameras: [],
    stats: null,
    breakableCount: 0,
    portalCount: 0,
  });
  const [activeCameraId, setActiveCameraId] = useState<string>('hero');
  const [building, setBuilding] = useState<boolean>(true);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [exporting, setExporting] = useState<'glb' | 'obj' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const moods = useMemo(() => moodsForScene(sceneId), [sceneId]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const handleSelectScene = useCallback((nextId: SceneId) => {
    setSceneId(nextId);
    setGapsBroken(false);
    const sceneMoods = moodsForScene(nextId);
    const defaultMood =
      nextId === 'building-asset'
        ? sceneMoods.find((m) =>
            m.id === (buildingClass === 'bldg_live_generator'
              ? (buildingGen.state === 'fractured' ? 'city-apocalypse' : 'city-daylight')
              : buildingClass === 'road_live_lab'
                ? (roadLab.hillShape === 'ridge' ? 'city-golden' : 'city-daylight')
                : getBuildingEntry(buildingClass).defaultMoodId)
          ) ?? sceneMoods[0]
        : nextId === 'comms-asset'
          ? sceneMoods.find((m) => m.id === getCommsEntry(commsClass).defaultMoodId) ?? sceneMoods[0]
          : sceneMoods[0];
    setSettings((prev) =>
      makeMoodSettings(defaultMood, {
        ...prev,
        driveTest: false,
        autoOrbit:
          nextId === 'modern-asset' ||
          nextId === 'old-asset' ||
          nextId === 'aircraft-asset' ||
          nextId === 'train-asset',
      })
    );
  }, [commsClass, buildingClass, buildingGen.state, roadLab.hillShape]);

  const handleSelectMood = useCallback((mood: LightingMood) => {
    setSettings((prev) => ({
      ...prev,
      mood,
      sunAzimuth: mood.sunAzimuth,
      sunElevation: mood.sunElevation,
      exposure: mood.exposure,
      fogDensity: mood.fogDensity,
    }));
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<ViewerSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRerollDamage = useCallback(() => {
    const nextSeed = Math.floor(1 + Math.random() * 9999);
    setDamage((d) => ({ ...d, seed: nextSeed }));
    setGapsBroken(false);
    showToast(`Regenerated procedural damage · Seed #${nextSeed}`);
  }, [showToast]);

  const handleToggleBreakGaps = useCallback(() => {
    if (!gapsBroken) {
      viewportRef.current?.triggerBreakGaps();
      setGapsBroken(true);
      showToast('Shattered breakable deck gaps!');
    } else {
      viewportRef.current?.restoreBreakGaps();
      setGapsBroken(false);
      showToast('Restored breakable deck gaps');
    }
  }, [gapsBroken, showToast]);

  const handleSelectCamera = useCallback((preset: CameraPreset) => {
    setSettings((prev) => (prev.driveTest ? { ...prev, driveTest: false } : prev));
    setActiveCameraId(preset.id);
    viewportRef.current?.flyToPreset(preset);
  }, []);

  const handleSceneReady = useCallback(
    (info: {
      title: string;
      subtitle: string;
      cameras: CameraPreset[];
      stats: SceneStats;
      exportFilename: string;
      isOcean: boolean;
      breakableCount: number;
      portalCount: number;
    }) => {
      setMeta({
        title: info.title,
        subtitle: info.subtitle,
        cameras: info.cameras,
        stats: info.stats,
        breakableCount: info.breakableCount,
        portalCount: info.portalCount,
      });
      setGapsBroken(false);
      if (info.cameras[0]) setActiveCameraId(info.cameras[0].id);
    },
    []
  );

  const handleExport = useCallback(
    async (format: 'glb' | 'obj') => {
      if (!viewportRef.current || exporting) return;
      setExporting(format);
      try {
        const filename = await viewportRef.current.exportScene(format);
        showToast(`Exported ${filename} (Flat PBR, 0 textures)`);
      } catch (err) {
        showToast(err instanceof Error ? `Export failed: ${err.message}` : 'Export failed');
      } finally {
        setExporting(null);
      }
    },
    [exporting, showToast]
  );

  // Global keyboard shortcuts: 1-9 camera presets, H HUD, R reset, P race path, F drive test, B break gaps
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') { setHudHidden((v) => !v); return; }
      if (e.code === 'KeyP') { setSettings((prev) => ({ ...prev, showRacePath: !prev.showRacePath })); return; }
      if (e.code === 'KeyF') { setSettings((prev) => ({ ...prev, driveTest: !prev.driveTest, showRacePath: !prev.driveTest ? true : prev.showRacePath })); return; }
      if (e.code === 'KeyB') { handleToggleBreakGaps(); return; }
      if (e.code === 'KeyR' && meta.cameras[0]) { handleSelectCamera(meta.cameras[0]); return; }
      const match = /^Digit([1-9])$/.exec(e.code);
      if (match) {
        const preset = meta.cameras[Number(match[1]) - 1];
        if (preset) handleSelectCamera(preset);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [meta.cameras, handleSelectCamera, handleToggleBreakGaps]);

  const isOceanTheme =
    sceneId === 'ocean' ||
    sceneId === 'plane-arctic' ||
    sceneId === 'train-forest' ||
    ((sceneId === 'modern-asset' || sceneId === 'old-asset') && variant === 'ocean') ||
    (sceneId === 'aircraft-asset' && (aircraftVariant === 'ocean' || aircraftVariant === 'arctic')) ||
    (sceneId === 'train-asset' && (trainVariant === 'forest' || trainVariant === 'arctic'));

  return (
    <div className={`app-shell ${isOceanTheme ? 'theme-ocean' : ''}`}>
      <Viewport
        ref={viewportRef}
        sceneId={sceneId}
        variant={variant}
        oldClass={oldClass}
        modernClass={modernClass}
        aircraftClass={aircraftClass}
        aircraftVariant={aircraftVariant}
        rampMode={rampMode}
        trainClass={trainClass}
        trainVariant={trainVariant}
        trainCondition={trainCondition}
        tankClass={tankClass}
        tankVariant={tankVariant}
        tankDriveMode={tankDriveMode}
        tankSkirts={tankSkirts}
        tankTurretSweep={tankTurretSweep}
        commsClass={commsClass}
        commsWindSpeed={commsWindSpeed}
        commsWiresLive={commsWiresLive}
        commsTrackActive={commsTrackActive}
        buildingClass={buildingClass}
        buildingGen={buildingGen}
        roadLab={roadLab}
        buildingShowBlastSphere={buildingShowBlastSphere}
        buildingCranesActive={buildingCranesActive}
        buildingPotholeLevel={buildingPotholeLevel}
        buildingShowSplines={buildingShowSplines}
        roadPlacePotholeMode={roadPlacePotholeMode}
        onPlaceRoadPothole={(x, z) => {
          setRoadLab((prev) => ({ ...prev, customPotholes: [...prev.customPotholes, [x, z]] }));
          showToast(`Added pothole at (${x.toFixed(1)}, ${z.toFixed(1)})`);
        }}
        damage={damage}
        settings={settings}
        onSceneReady={handleSceneReady}
        onBuildingChange={setBuilding}
      />

      {building && (
        <div className="loading-pill" role="status" aria-live="polite">
          <span className="spinner" />
          Constructing procedural scene…
        </div>
      )}

      <Hud
        sceneId={sceneId}
        variant={variant}
        oldClass={oldClass}
        modernClass={modernClass}
        aircraftClass={aircraftClass}
        aircraftVariant={aircraftVariant}
        rampMode={rampMode}
        trainClass={trainClass}
        trainVariant={trainVariant}
        trainCondition={trainCondition}
        tankClass={tankClass}
        tankVariant={tankVariant}
        tankDriveMode={tankDriveMode}
        tankSkirts={tankSkirts}
        tankTurretSweep={tankTurretSweep}
        commsClass={commsClass}
        commsWindSpeed={commsWindSpeed}
        commsWiresLive={commsWiresLive}
        commsTrackActive={commsTrackActive}
        buildingClass={buildingClass}
        buildingGen={buildingGen}
        roadLab={roadLab}
        buildingShowBlastSphere={buildingShowBlastSphere}
        buildingCranesActive={buildingCranesActive}
        buildingPotholeLevel={buildingPotholeLevel}
        buildingShowSplines={buildingShowSplines}
        roadPlacePotholeMode={roadPlacePotholeMode}
        buildingFracTime={buildingFracTime}
        buildingFracSpeed={buildingFracSpeed}
        damage={damage}
        gapsBroken={gapsBroken}
        breakableCount={meta.breakableCount}
        portalCount={meta.portalCount}
        title={meta.title}
        subtitle={meta.subtitle}
        cameras={meta.cameras}
        activeCameraId={activeCameraId}
        stats={meta.stats}
        moods={moods}
        settings={settings}
        inspectorOpen={inspectorOpen}
        hudHidden={hudHidden}
        exporting={exporting}
        onSelectScene={handleSelectScene}
        onSelectVariant={setVariant}
        onSelectOldClass={setOldClass}
        onSelectModernClass={setModernClass}
        onSelectAircraftClass={setAircraftClass}
        onSelectAircraftVariant={setAircraftVariant}
        onSelectRampMode={setRampMode}
        onSelectTrainClass={setTrainClass}
        onSelectTrainVariant={setTrainVariant}
        onSelectTrainCondition={setTrainCondition}
        onSelectTankClass={setTankClass}
        onSelectTankVariant={setTankVariant}
        onSelectTankDriveMode={setTankDriveMode}
        onToggleTankSkirts={() => setTankSkirts((v) => !v)}
        onToggleTankTurretSweep={() => setTankTurretSweep((v) => !v)}
        onFireTankGun={() => viewportRef.current?.fireTankGun()}
        onSelectCommsClass={setCommsClass}
        onChangeCommsWindSpeed={setCommsWindSpeed}
        onToggleCommsWiresLive={() => setCommsWiresLive((v) => !v)}
        onToggleCommsTrackActive={() => setCommsTrackActive((v) => !v)}
        onSelectBuildingClass={(c) => {
          setBuildingClass(c);
          setBuildingFracTime(6.5);
          if (c !== 'road_live_lab') setRoadPlacePotholeMode(false);
        }}
        onChangeBuildingGen={setBuildingGen}
        onChangeRoadLab={setRoadLab}
        onToggleBuildingBlastSphere={() => setBuildingShowBlastSphere((v) => !v)}
        onToggleBuildingCranes={() => setBuildingCranesActive((v) => !v)}
        onCycleBuildingPotholes={() => setBuildingPotholeLevel((v) => ((v + 1) % 3) as RoadPotholeLevel)}
        onToggleBuildingSplines={() => setBuildingShowSplines((v) => !v)}
        onToggleRoadPlacePothole={() => setRoadPlacePotholeMode((v) => !v)}
        onDetonateBuilding={() => {
          setBuildingFracTime(0.05);
          viewportRef.current?.detonateBuilding();
        }}
        onResetBuildingIntact={() => {
          setBuildingFracTime(0);
          viewportRef.current?.resetBuildingIntact();
        }}
        onSetBuildingSettled={() => {
          setBuildingFracTime(6.5);
          viewportRef.current?.setBuildingSettled();
        }}
        onScrubBuildingFracture={(t) => {
          setBuildingFracTime(t);
          viewportRef.current?.setBuildingFractureTime(t);
        }}
        onChangeBuildingFracSpeed={(s) => {
          setBuildingFracSpeed(s);
          viewportRef.current?.setBuildingFractureSpeed(s);
        }}
        onChangeDamage={setDamage}
        onRerollDamage={handleRerollDamage}
        onToggleBreakGaps={handleToggleBreakGaps}
        onSelectCamera={handleSelectCamera}
        onSelectMood={handleSelectMood}
        onUpdateSettings={handleUpdateSettings}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        onToggleHudHidden={() => setHudHidden((v) => !v)}
        onExport={handleExport}
      />

      {toast && <div className="glass toast">{toast}</div>}
    </div>
  );
}

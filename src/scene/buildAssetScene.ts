import * as THREE from 'three';
import { buildDropshipC17 } from './aircraftC17';
import { buildAirlinerJet, buildTurboprop } from './aircraftCommercial';
import { buildMilitaryCargo } from './aircraftMilitary';
import {
  buildB17Fortress,
  buildBf109,
  buildP38Lightning,
  buildSpitfire,
  buildWW2Fighter,
  buildWW2Transport,
} from './aircraftWW2';
import { buildSkyDome } from './atmosphere';
import { MeshBatcher, computeSceneStats } from './geom';
import { BLDG_MOODS, COMMS_MOODS, MaterialLibrary, STUDIO_MOODS } from './materials';
import { getBuildingEntry, instantiateBuildingExhibit } from './buildingExhibits';
import { getCommsEntry, instantiateCommsExhibit } from './commsExhibits';
import { buildLiveGeneratedBuilding } from './liveBuildingGen';
import { buildLiveRoadLab } from './liveRoadGen';
import { buildNavalCorvette, buildOilTanker, buildSubmarine } from './modernFleet';
import { buildModernFreighter } from './modernShip';
import { buildIcebreaker, buildOceanLiner } from './moreModernFleet';
import { buildChineseJunk, buildRomanTrireme } from './moreOldFleet';
import { buildBrigantine, buildCaravel, buildVikingLongship } from './oldFleet';
import { buildOldGalleon } from './oldShip';
import { buildRaceTrackSystem, extractWorldPortal } from './raceTrack';
import { localGravityForEuler } from './rigging';
import { buildTank } from './tankModels';
import { buildBumpCoursePlinth } from './tankTreads';
import { buildStudioPlinth } from './terrain';
import { createTrainAnimatedRig } from './trainCommon';
import { buildTrainByClass } from './trainFreight';
import { addStraightTrackSegment } from './trainTrack';
import {
  DEFAULT_BUILDING_GEN,
  DEFAULT_DAMAGE,
  DEFAULT_ROAD_LAB,
  type AircraftClass,
  type AircraftVariant,
  type BuildingClass,
  type BuildingController,
  type BuildingGenConfig,
  type RoadLabConfig,
  type RoadPotholeLevel,
  type CommsClass,
  type CommsController,
  type RampController,
  type RampMode,
  type AnimatedRig,
  type BuiltScene,
  type CameraPreset,
  type DamageConfig,
  type EnvironmentVariant,
  type ModernShipClass,
  type OldShipClass,
  type TankClass,
  type TankController,
  type TankDriveMode,
  type TankVariant,
  type TrainClass,
  type TrainCondition,
  type TrainVariant,
} from './types';

export interface AssetTurntableOptions {
  oldClass?: OldShipClass;
  modernClass?: ModernShipClass;
  aircraftClass?: AircraftClass;
  aircraftVariant?: AircraftVariant;
  rampMode?: RampMode;
  rampPose?: 'closed' | 'airdrop' | 'ground';
  trainClass?: TrainClass;
  trainVariant?: TrainVariant;
  trainCondition?: TrainCondition;
  tankClass?: TankClass;
  tankVariant?: TankVariant;
  tankDriveMode?: TankDriveMode;
  tankSkirts?: boolean;
  tankTurretSweep?: boolean;
  commsClass?: CommsClass;
  commsWindSpeed?: number;
  commsWiresLive?: boolean;
  commsTrackActive?: boolean;
  buildingClass?: BuildingClass;
  buildingGen?: BuildingGenConfig;
  roadLab?: RoadLabConfig;
  buildingShowBlastSphere?: boolean;
  buildingCranesActive?: boolean;
  buildingPotholeLevel?: RoadPotholeLevel;
  buildingShowSplines?: boolean;
  damage?: DamageConfig;
}

/**
 * Isolated studio turntable showcase for inspecting and exporting any of the
 * hero shipwreck assets, aircraft, trains, hexagonal-turret tanks, C++20
 * communications towers & satellite dishes, or C++20 buildings & fractured cities.
 */
export function buildAssetTurntableScene(
  mats: MaterialLibrary,
  kind: 'modern' | 'old' | 'aircraft' | 'train' | 'tank' | 'comms' | 'building',
  variant: EnvironmentVariant,
  opts: AssetTurntableOptions = {}
): BuiltScene {
  const root = new THREE.Group();
  const fxGroup = new THREE.Group();
  fxGroup.name = 'FX_Studio';
  const animated: AnimatedRig[] = [];
  let rampController: RampController | undefined;
  let tankController: TankController | undefined;
  let commsController: CommsController | undefined;
  let buildingController: BuildingController | undefined;
  let animations: THREE.AnimationClip[] | undefined;

  const isOcean = variant === 'ocean';
  const tag = isOcean ? 'ocean' : 'desert';
  const suffix = isOcean ? 'Submerged' : 'Dry';
  const damage = opts.damage ?? DEFAULT_DAMAGE;

  let title = '';
  let subtitle = '';
  let exportName = '';
  let plinthR = 30;
  let cameras: CameraPreset[] = [];
  let portalOwner: THREE.Object3D | null = null;
  let sceneMoods = STUDIO_MOODS;
  let defaultMoodId = 'studio-cool';

  if (kind === 'building') {
    const cls: BuildingClass = opts.buildingClass ?? 'city_downtown';
    if (cls === 'bldg_live_generator') {
      const cfg = opts.buildingGen ?? DEFAULT_BUILDING_GEN;
      const built = buildLiveGeneratedBuilding(cfg, mats, fxGroup, Boolean(opts.buildingShowBlastSphere));
      root.name = `Asset_BuildingGen_${cfg.facade}_${cfg.state}`;
      root.add(built.group);
      animated.push(...built.animated);
      buildingController = built.controller;
      title = 'Interactive Building Generator';
      subtitle = `${cfg.floors}F (${cfg.baysX}×${cfg.baysZ}) · ${cfg.facade.replace('_', ' ')} · ${cfg.state === 'fractured' ? 'Noisy UV-Sphere Blast + Live Physics' : cfg.state === 'construction' ? `Under Construction (${Math.round(cfg.progress * 100)}%)` : 'Completed (Zero Rebar)'}`;
      exportName = `bldg_custom_${cfg.facade}_${cfg.state}_${cfg.seed}`;
      plinthR = built.plinthRadius;
      cameras = built.cameras;
      sceneMoods = BLDG_MOODS;
      defaultMoodId = cfg.state === 'fractured' ? 'city-apocalypse' : 'city-daylight';
    } else if (cls === 'road_live_lab') {
      const cfg = opts.roadLab ?? DEFAULT_ROAD_LAB;
      const built = buildLiveRoadLab(cfg, mats);
      root.name = `Asset_RoadLab_${cfg.preset}`;
      root.add(built.group);
      buildingController = built.controller;
      const totalPots = cfg.potholeCount + cfg.customPotholes.length;
      title = 'Interactive Spline Road Lab';
      subtitle = `${built.junctionCount} auto junctions (max ${built.maxDegree}-way) · ${cfg.inclineGrade}% ${cfg.hillShape} · ${cfg.crossingAngleDeg}° crossing · ${cfg.parking} parking · ${totalPots} potholes`;
      exportName = `road_lab_${cfg.preset}_${cfg.seed}`;
      plinthR = built.plinthRadius;
      cameras = built.cameras;
      sceneMoods = BLDG_MOODS;
      defaultMoodId = cfg.hillShape === 'ridge' ? 'city-golden' : 'city-daylight';
    } else {
      const entry = getBuildingEntry(cls);
      const built = instantiateBuildingExhibit(cls, mats, fxGroup, {
        showBlastSphere: Boolean(opts.buildingShowBlastSphere),
        cranesActive: opts.buildingCranesActive ?? true,
        potholeLevel: opts.buildingPotholeLevel ?? 1,
        showSplines: Boolean(opts.buildingShowSplines),
      });
      root.name = `Asset_${cls}`;
      if (built) {
        root.add(built.group);
        animated.push(...built.animated);
        buildingController = built.controller;
      }
      title = entry.label;
      subtitle = entry.subtitle;
      exportName = cls;
      plinthR = entry.plinthRadius;
      cameras = entry.cameras.map((c) => ({ ...c }));
      sceneMoods = BLDG_MOODS;
      defaultMoodId = entry.defaultMoodId;
    }
  } else if (kind === 'comms') {
    const cls: CommsClass = opts.commsClass ?? 'comms_cell_monopole';
    const entry = getCommsEntry(cls);
    const built = instantiateCommsExhibit(
      cls,
      mats,
      opts.commsWindSpeed ?? 6.5,
      opts.commsWiresLive ?? true,
      opts.commsTrackActive ?? true
    );
    root.name = `Asset_${cls}`;
    root.add(built.group);
    animated.push(built.rig);
    commsController = built.controller;
    title = entry.label;
    subtitle = entry.subtitle;
    exportName = cls;
    plinthR = entry.plinthRadius;
    cameras = entry.cameras.map((c) => ({ ...c }));
    sceneMoods = COMMS_MOODS;
    defaultMoodId = entry.defaultMoodId;
  } else if (kind === 'tank') {
    const cls: TankClass = opts.tankClass ?? 'm1x-vanguard';
    const tv: TankVariant = opts.tankVariant ?? 'standard';
    const driveMode: TankDriveMode = opts.tankDriveMode ?? 'bumps';
    const skirtsVisible = opts.tankSkirts ?? true;
    const turretSweep = opts.tankTurretSweep ?? true;
    const built = buildTank(cls, tv, mats, { driveMode, skirtsVisible, turretSweep });
    root.name = `Asset_Tank_${cls}_${tv}`;
    root.add(built.root);
    // Animated proving-ground bump-course lives in fxGroup so standalone GLB exports contain ONLY the tank!
    const bumpRig = buildBumpCoursePlinth(mats, built.spec.trackCenterX, built.spec.trackWidth);
    built.sim.bumpRig = bumpRig;
    bumpRig.update(0, driveMode === 'bumps');
    fxGroup.add(bumpRig.group);
    animated.push({ update: (elapsed, dt) => built.sim.step(elapsed, dt) });
    tankController = {
      setDriveMode: (m) => {
        built.sim.driveMode = m;
      },
      setSkirtsVisible: (v) => {
        built.sim.skirtsVisible = v;
      },
      setTurretSweep: (e) => {
        built.sim.turretSweep = e;
      },
      fireGun: () => built.sim.fireGun(),
    };
    animations = built.animations;
    title = built.meta.name;
    subtitle = `${built.meta.era} · ${built.meta.linkCountPerSide * 2} articulated track links · ${built.meta.lengthM.toFixed(1)}×${built.meta.widthM.toFixed(1)} m`;
    exportName = `tank_${cls.replace(/-/g, '_')}_${tv}`;
    plinthR = built.meta.weightClass === 'heavy' ? 16 : 14;
    const wScale = built.meta.weightClass === 'light' ? 0.84 : built.meta.weightClass === 'heavy' ? 1.14 : 1.0;
    const tY = built.meta.weightClass === 'heavy' ? 2.02 : built.meta.weightClass === 'light' ? 1.72 : 1.85;
    const sY = cls === 'r50-viper' ? 2.52 : cls === 'obj295-monolith' ? 2.92 : tY + 0.42;
    const sDist = cls === 'r50-viper' || cls === 'obj295-monolith' ? 2.95 : 2.25 * wScale;
    cameras = [
      { id: 'three-quarter', label: '3/4 Hero', position: [8.6 * wScale, 3.05 * wScale, 9.5 * wScale], target: [0, 1.18, 0.95 * wScale], fov: 41 },
      { id: 'turret-macro', label: 'Turret Close-Up', position: [4.2 * wScale, tY + 0.65, 4.4 * wScale], target: [0, tY, 0.35], fov: 35 },
      { id: 'sensor-macro', label: 'Sensors & Optics', position: [sDist, sY + 0.48, sDist + 0.12], target: [0, sY, 0.08], fov: 34 },
      { id: 'tracks-macro', label: 'Treads & Wheels', position: [5.4 * wScale, 0.92, 1.4], target: [1.05, 0.62, 0.0], fov: 36 },
      { id: 'rear-quarter', label: 'Rear 3/4', position: [-7.4 * wScale, 2.85 * wScale, -7.8 * wScale], target: [0, 1.22, -0.25], fov: 40 },
      { id: 'top', label: 'Overhead', position: [0.0, 13.5 * wScale, 3.6 * wScale], target: [0, 1.0, 0.6], fov: 42 },
    ];
  } else if (kind === 'train') {
    const cls: TrainClass = opts.trainClass ?? 'diesel-loco';
    const tv: TrainVariant = opts.trainVariant ?? 'desert';
    const tc: TrainCondition = opts.trainCondition ?? (tv === 'clean' ? 'intact' : 'abandoned');
    const tvLabel = tv.charAt(0).toUpperCase() + tv.slice(1);
    const tcLabel = tc.charAt(0).toUpperCase() + tc.slice(1);
    const built = buildTrainByClass(cls, mats, {
      variant: tv,
      condition: tc,
      damage,
      liveryIndex: 0,
      lightsOn: tc === 'intact',
      racePortal: cls === 'boxcar' || cls === 'passenger-coach' || cls === 'subway-emu',
      doorOpen: tc === 'intact' ? 0.0 : undefined,
      doubleStack: true,
    });
    const LABELS: Record<TrainClass, [string, string, string]> = {
      'diesel-loco': ['Heavy Diesel Locomotive', '22.6m Co-Co Wide-Cab (ES44)', 'train_diesel_loco'],
      'steam-loco': ['4-8-4 Steam Locomotive', '17.8m Northern (UP 844 FEF-3)', 'train_steam_loco'],
      'steam-tender': ['Centipede Steam Tender', '14.8m 14-Wheel Oil/Coal Tender', 'train_steam_tender'],
      'bullet-train': ['High-Speed Bullet Train', '25.0m Shinkansen N700S Lead', 'train_bullet_train'],
      'electric-loco': ['Electric Locomotive', '19.0m Bo-Bo Multi-System (Vectron)', 'train_electric_loco'],
      'emd-f7': ['Streamliner Diesel (F7A)', '15.6m Bulldog Nose (Warbonnet)', 'train_emd_f7'],
      'passenger-diesel': ['Passenger Diesel (ALC-42)', '21.8m Bo-Bo Aero (Charger)', 'train_passenger_diesel'],
      'switcher-loco': ['Yard Switcher (SW1500)', '13.6m End-Cab Switcher', 'train_switcher_loco'],
      'subway-emu': ['Urban Subway EMU', '20.2m Bo-Bo · 4-Door · Pantograph', 'train_subway_emu'],
      'passenger-coach': ['Intercity Passenger Coach', '24.4m Bo-Bo · Fluted Steel', 'train_passenger_coach'],
      boxcar: ['50-ft High-Cube Boxcar', '16.8m Bo-Bo · Hollow Drive-Through', 'train_boxcar'],
      'tank-car': ['DOT-117 Hazmat Tank Car', '17.6m Bo-Bo · Dished Pressure Dome', 'train_tank_car'],
      flatcar: ['Intermodal Container Flatcar', '19.2m Bo-Bo · Double-Stack ISO', 'train_flatcar'],
      'hopper-car': ['3-Bay Coal / Bulk Hopper', '16.2m Bo-Bo · Ribbed Gondola', 'train_hopper_car'],
      caboose: ['Wide-Vision Cupola Caboose', '12.2m Bo-Bo · End Porches', 'train_caboose'],
    };
    const [nm, desc, slug] = LABELS[cls];
    const yaw = -0.34;
    const railLift = 0.56; // sits cleanly atop studio ballast section resting on plinth y = 0
    built.group.position.set(0, railLift, 0);
    built.group.rotation.set(0, yaw, 0);
    root.add(built.group);
    portalOwner = built.group;
    if (tc === 'intact') {
      animated.push(createTrainAnimatedRig(built, 8.5, true));
    }

    // Studio display track strip placed inside fxGroup so standalone .glb export contains ONLY the pure train car!
    const tb = new MeshBatcher();
    const trackLen = Math.ceil(built.meta.length + 7.5);
    tb.pushTransform([0, railLift, 0], [0, yaw, 0]);
    addStraightTrackSegment(tb, -trackLen * 0.5, trackLen * 0.5, {
      variant: tv,
      concreteTies: cls === 'subway-emu' || cls === 'bullet-train' || cls === 'electric-loco' || cls === 'passenger-diesel' || tv === 'city',
      thirdRail: cls === 'subway-emu',
      withBallast: true,
      overgrowth: tv === 'forest' && tc !== 'intact' ? 0.35 : 0,
      sandDrifts: false,
      seed: damage.seed + 901,
    });
    tb.popMatrix();
    fxGroup.add(tb.build('FX_StudioDisplayTrack', mats));

    title = nm;
    subtitle = `${desc} · ${tvLabel} (${tcLabel}) · Seed #${damage.seed}`;
    exportName = `${slug}_${tv}`;
    const dist = Math.max(15, built.meta.length * 0.82);
    plinthR = Math.max(16, built.meta.length * 0.78);
    cameras = [
      { id: 'three-quarter', label: '3/4 Hero', position: [dist * 0.92, 6.2, dist * 0.96], target: [0, 2.7, 0], fov: 40 },
      { id: 'side', label: 'Side Profile', position: [dist * 1.18, 3.2, 1.5], target: [0, 2.6, 0], fov: 38 },
      { id: 'front', label: 'Front / Cab', position: [-6.5, 3.6, dist * 0.95], target: [0, 2.6, built.meta.halfLen * 0.35], fov: 40 },
      { id: 'bogie', label: 'Bogie & Coupler', position: [6.8, 2.0, built.meta.halfLen * 0.78], target: [-0.8, 1.35, built.meta.halfLen * 0.52], fov: 34 },
      { id: 'top', label: 'Plan View', position: [0, dist * 1.55, 4], target: [0, 2.4, 0], fov: 40 },
    ];
    root.name = `Asset_${exportName}`;
  } else if (kind === 'aircraft') {
    const cls: AircraftClass = opts.aircraftClass ?? 'airliner-jet';
    const av: AircraftVariant = opts.aircraftVariant ?? 'desert';
    const avLabel = av.charAt(0).toUpperCase() + av.slice(1);
    let craft: THREE.Object3D;
    if (cls === 'military-dropship') {
      const c17 = buildDropshipC17(mats, av, {
        initialMode: opts.rampMode ?? 'cycle',
        initialPose: opts.rampPose,
      });
      craft = c17.group;
      craft.position.set(0, 0.36, 0);
      craft.rotation.set(0, 0, 0);
      animated.push(c17.animated);
      rampController = c17.controller;
      animations = c17.animations;
      title = 'Boeing C-17 Dropship';
      subtitle = `48.0m Strategic Sky-Drop Transport · 4.8m×3.8m×19.9m Vehicle Bay · ${avLabel}`;
      exportName = `aircraft_c17_dropship_${av}`;
      plinthR = 36;
      cameras = [
        { id: 'rear-ramp', label: 'Rear Ramp', position: [-21.5, 9.2, -41.5], target: [0, 6.4, -7.5], fov: 44 },
        { id: 'cargo-bay', label: 'Cargo Bay', position: [0.0, 4.1, -24.0], target: [0, 3.8, 2.0], fov: 50 },
        { id: 'bay-interior', label: 'Drop View', position: [0.0, 4.1, 6.0], target: [0, 3.4, -18.0], fov: 56 },
        { id: 'three-quarter', label: '3/4 Hero', position: [38, 17.5, 42], target: [0, 6.0, 0], fov: 44 },
        { id: 'cockpit', label: 'Cockpit Nose', position: [8.5, 6.2, 28.5], target: [0, 4.6, 18.5], fov: 36 },
      ];
    } else if (cls === 'ww2-spitfire') {
      craft = buildSpitfire(mats, av, damage);
      craft.position.set(0, 0.12, 0);
      craft.rotation.set(-0.175, -0.35, 0.0); // authentic taildragger nose-up stance (main + tailwheel kiss tarmac!)
      title = 'Supermarine Spitfire Mk IXc';
      subtitle = `9.5m Elliptical D-Day Fighter · ${avLabel}`;
      exportName = `aircraft_ww2_spitfire_${av}`;
      plinthR = 11;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [9.8, 4.4, 10.6], target: [0, 1.25, 0.2], fov: 42 },
        { id: 'cockpit', label: 'Merlin & Canopy', position: [4.8, 2.9, 6.8], target: [0, 1.45, 1.6], fov: 38 },
        { id: 'top', label: 'Plan View', position: [0, 17, 2.5], target: [0, 1.0, 0], fov: 42 },
      ];
    } else if (cls === 'ww2-p38') {
      craft = buildP38Lightning(mats, av, damage);
      craft.position.set(0, 0.0, 0);
      craft.rotation.set(0.0, -0.35, 0.0); // level tricycle stance
      title = 'Lockheed P-38J Lightning';
      subtitle = `11.5m Twin-Boom D-Day Fighter · ${avLabel}`;
      exportName = `aircraft_ww2_p38_${av}`;
      plinthR = 14;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [12.8, 5.4, 13.8], target: [0, 1.45, 0.2], fov: 42 },
        { id: 'cockpit', label: 'Pod & Twin Booms', position: [5.8, 3.4, 9.2], target: [0, 1.65, 1.6], fov: 40 },
        { id: 'top', label: 'Plan View', position: [0, 22, 3.0], target: [0, 1.0, 0], fov: 42 },
      ];
    } else if (cls === 'ww2-bf109') {
      craft = buildBf109(mats, av, damage);
      craft.position.set(0, 0.08, 0);
      craft.rotation.set(-0.174, -0.35, 0.0); // authentic taildragger nose-up stance
      title = 'Messerschmitt Bf 109G-6';
      subtitle = `9.0m WW2 Inline Interceptor · ${avLabel}`;
      exportName = `aircraft_ww2_bf109_${av}`;
      plinthR = 10;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [9.2, 4.1, 9.8], target: [0, 1.25, 0.2], fov: 42 },
        { id: 'cockpit', label: 'DB 605 & Canopy', position: [4.6, 2.8, 6.4], target: [0, 1.45, 1.5], fov: 38 },
        { id: 'top', label: 'Plan View', position: [0, 16, 2.5], target: [0, 1.0, 0], fov: 42 },
      ];
    } else if (cls === 'ww2-b17') {
      craft = buildB17Fortress(mats, av, damage);
      craft.position.set(0, 0.34, 0);
      craft.rotation.set(-0.113, -0.32, 0.0); // authentic taildragger nose-up stance
      title = 'Boeing B-17G Flying Fortress';
      subtitle = `22.7m 4-Engine Heavy Bomber · B-Rep Cockpit · ${avLabel}`;
      exportName = `aircraft_ww2_b17_${av}`;
      plinthR = 26;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [25, 11.2, 27], target: [0, 2.6, 0.4], fov: 44 },
        { id: 'nose', label: 'Nose & Chin Turret', position: [6.8, 4.2, 17.5], target: [0, 3.0, 8.8], fov: 38 },
        { id: 'top', label: 'Plan View', position: [0, 42, 4.0], target: [0, 1.8, 0], fov: 42 },
      ];
    } else if (cls === 'ww2-fighter') {
      craft = buildWW2Fighter(mats, av, damage);
      craft.position.set(0, 0.02, 0);
      craft.rotation.set(-0.123, -0.35, 0.0); // authentic level-roll taildragger stance (prop clears tarmac!)
      title = 'North American P-51D Mustang';
      subtitle = `9.8m Inline D-Day Fighter · ${avLabel}`;
      exportName = `aircraft_ww2_fighter_${av}`;
      plinthR = 11;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [10.5, 4.8, 11], target: [0, 1.35, 0], fov: 42 },
        { id: 'cockpit', label: 'Canopy & Prop', position: [5.2, 3.2, 7.5], target: [0, 1.45, 1.8], fov: 40 },
        { id: 'top', label: 'Plan View', position: [0, 18, 3], target: [0, 1.0, 0], fov: 42 },
      ];
    } else if (cls === 'ww2-transport') {
      craft = buildWW2Transport(mats, av, damage);
      craft.position.set(0, 0.25, 0);
      craft.rotation.set(-0.14, -0.34, 0.05);
      title = 'WW2 C-47 Skytrain';
      subtitle = `19.6m Twin-Radial Transport · ${avLabel} · Seed #${damage.seed}`;
      exportName = `aircraft_ww2_c47_${av}`;
      plinthR = 22;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [21, 9.5, 22], target: [0, 2.2, 0], fov: 44 },
        { id: 'nose', label: 'Cockpit & Radials', position: [6.8, 3.6, 15.5], target: [0, 2.4, 6.2], fov: 42 },
        { id: 'tunnel', label: 'Cabin Breach', position: [14, 2.6, -2.5], target: [0, 1.6, -1.2], fov: 46 },
      ];
    } else if (cls === 'turboprop') {
      craft = buildTurboprop(mats, av, damage);
      craft.position.set(0, 0.12, 0);
      craft.rotation.set(0.02, -0.32, -0.06);
      title = 'Regional Turboprop';
      subtitle = `25.8m Twin-Turboprop · ${avLabel} · Seed #${damage.seed}`;
      exportName = `aircraft_turboprop_${av}`;
      plinthR = 24;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [24, 10.5, 26], target: [0, 2.8, 0], fov: 44 },
        { id: 'nose', label: 'Nose & Props', position: [8.5, 3.2, 19], target: [0, 2.0, 6.5], fov: 42 },
        { id: 'tunnel', label: 'Cabin Breach', position: [16, 2.6, -4.5], target: [0, 1.6, -3.0], fov: 46 },
      ];
    } else if (cls === 'military-cargo') {
      craft = buildMilitaryCargo(mats, av, damage);
      craft.position.set(0, 0.12, 0);
      craft.rotation.set(0.01, -0.34, -0.04);
      title = 'Tactical Cargo T-Tail';
      subtitle = `38m Heavy Transport · ${avLabel} · Seed #${damage.seed}`;
      exportName = `aircraft_military_cargo_${av}`;
      plinthR = 32;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [34, 15, 36], target: [0, 4.8, 0], fov: 44 },
        { id: 'ramp', label: 'Rear Cargo Ramp', position: [-16, 4.8, -28], target: [0, 3.0, -8], fov: 46 },
        { id: 'tunnel', label: 'Cargo Breach', position: [20, 3.8, -6.5], target: [0, 2.4, -3.8], fov: 46 },
      ];
    } else {
      const built = buildAirlinerJet(mats, av, damage, { split: false, exposedRadome: true, detachPortEngine: true });
      craft = built.group;
      craft.position.set(0, 0.15, 0);
      craft.rotation.set(0.01, -0.32, -0.05);
      title = 'Commercial Airliner Jet';
      subtitle = `36.4m Narrowbody Twin-Jet · ${avLabel} · Seed #${damage.seed}`;
      exportName = `aircraft_airliner_jet_${av}`;
      plinthR = 30;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [32, 13.5, 34], target: [0, 3.5, 0], fov: 44 },
        { id: 'radome', label: 'Exposed Radome', position: [8.5, 3.8, 22.5], target: [0, 2.2, 14.5], fov: 42 },
        { id: 'tunnel', label: 'Cabin Breach', position: [18, 3.4, 8.5], target: [0, 2.2, 6.5], fov: 46 },
      ];
    }
    root.add(craft);
    portalOwner = craft;
    root.name = `Asset_${exportName}`;
  } else if (kind === 'modern') {
    const cls: ModernShipClass = opts.modernClass ?? 'freighter';
    let ship: THREE.Object3D;
    if (cls === 'tanker') {
      ship = buildOilTanker(mats, variant, damage);
      ship.position.set(0, -0.30, 0);
      ship.rotation.set(0.01, -0.28, -0.06);
      title = isOcean ? 'MT Bosphorus (Tanker)' : 'MT Caldera (Tanker)';
      subtitle = `46m Coastal Oil Tanker · ${suffix} · Seed #${damage.seed}`;
      exportName = `modern_tanker_${tag}`;
      plinthR = 32;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [-36, 17, 38], target: [0, 6.2, 0], fov: 44 },
        { id: 'tunnel', label: 'Race Tunnel', position: [-22, 4.2, -3], target: [0, 2.4, 2], fov: 46 },
        { id: 'deck-pipes', label: 'Pipelines & Details', position: [-18, 13, 18], target: [0, 5.8, 2], fov: 44 },
        { id: 'stern-bridge', label: 'Stern & Bridge', position: [24, 11, -34], target: [0, 6.5, -14], fov: 44 },
      ];
    } else if (cls === 'corvette') {
      ship = buildNavalCorvette(mats, variant, damage);
      ship.position.set(0, -0.22, 0);
      ship.rotation.set(0.01, -0.30, -0.06);
      title = isOcean ? 'RNS Bastion (Corvette)' : 'RNS Halberd (Corvette)';
      subtitle = `44m Naval Patrol Corvette · ${suffix} · Seed #${damage.seed}`;
      exportName = `modern_corvette_${tag}`;
      plinthR = 30;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [-34, 15, 36], target: [0, 5.8, 0], fov: 44 },
        { id: 'tunnel', label: 'Torpedo Tunnel', position: [-22, 3.8, -6], target: [0, 2.0, -1], fov: 46 },
        { id: 'bridge-guns', label: 'Bridge & AA Guns', position: [-16, 12, 20], target: [0, 7.2, 6], fov: 42 },
        { id: 'top', label: 'Plan View', position: [0, 56, 8], target: [0, 4, 0], fov: 42 },
      ];
    } else if (cls === 'submarine') {
      ship = buildSubmarine(mats, variant, damage);
      ship.position.set(0, -0.15, 0);
      ship.rotation.set(0.01, -0.28, -0.06);
      title = isOcean ? 'S-19 Leviathan (Sub)' : 'S-47 Narwhal (Sub)';
      subtitle = `36m Diesel-Electric Submarine · ${suffix} · Seed #${damage.seed}`;
      exportName = `modern_submarine_${tag}`;
      plinthR = 26;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [-28, 11, 28], target: [0, 4.0, 0], fov: 44 },
        { id: 'tunnel', label: 'Hull Tunnel', position: [-18, 3.4, -10], target: [0, 2.0, -5], fov: 46 },
        { id: 'sail-close', label: 'Sail & Periscopes', position: [-14, 9.5, 11], target: [0, 6.2, 2], fov: 40 },
        { id: 'top', label: 'Plan View', position: [0, 46, 6], target: [0, 3, 0], fov: 42 },
      ];
    } else if (cls === 'icebreaker') {
      ship = buildIcebreaker(mats, variant, damage);
      ship.position.set(0, -0.25, 0);
      ship.rotation.set(0.01, -0.32, -0.05);
      title = isOcean ? 'RV Borealis (Icebreaker)' : 'RV Aurora (Icebreaker)';
      subtitle = `48m Arctic Icebreaker · ${suffix} · Seed #${damage.seed}`;
      exportName = `modern_icebreaker_${tag}`;
      plinthR = 34;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [-38, 18, 40], target: [0, 7.2, 0], fov: 44 },
        { id: 'tunnel', label: 'Hull Tunnel', position: [-24, 4.4, -12], target: [0, 2.8, -6.5], fov: 46 },
        { id: 'helideck', label: 'Breakable Helideck', position: [18, 15, -34], target: [0, 7.0, -16], fov: 44 },
        { id: 'bridge', label: 'Bridge & Radomes', position: [-20, 17, 22], target: [0, 14.0, 6], fov: 42 },
      ];
    } else if (cls === 'liner') {
      ship = buildOceanLiner(mats, variant, damage);
      ship.position.set(0, -0.25, 0);
      ship.rotation.set(0.01, -0.30, -0.05);
      title = isOcean ? 'SS Thalassa (Ocean Liner)' : 'SS Solitude (Ocean Liner)';
      subtitle = `54m Classic Ocean Liner · ${suffix} · Seed #${damage.seed}`;
      exportName = `modern_liner_${tag}`;
      plinthR = 38;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [-42, 19, 44], target: [0, 8.2, 0], fov: 44 },
        { id: 'tunnel', label: 'Midship Tunnel', position: [-26, 4.8, -6], target: [0, 3.0, 0], fov: 46 },
        { id: 'atrium', label: 'Breakable Atrium', position: [20, 18, -36], target: [0, 11.2, -13], fov: 44 },
        { id: 'promenade', label: 'Promenade & Davits', position: [-22, 15, 18], target: [0, 11.0, 2], fov: 42 },
      ];
    } else {
      const built = buildModernFreighter(mats, variant, false, damage);
      ship = built.group;
      ship.position.set(0, -0.38, 0);
      ship.rotation.set(0.01, -0.28, -0.06);
      title = isOcean ? 'SS Kestrel (Freighter)' : 'MV Pelagic (Freighter)';
      subtitle = `56m Cargo Freighter · ${suffix} · Seed #${damage.seed}`;
      exportName = `modern_freighter_${tag}`;
      plinthR = 37;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [-42, 19, 44], target: [0, 6.5, 0], fov: 44 },
        { id: 'tunnel', label: 'Hold #2 Tunnel', position: [-26, 4.6, 4], target: [0, 2.8, 10], fov: 46 },
        { id: 'deck-gap', label: 'Breakable Hatch', position: [-18, 15, 22], target: [0, 6.0, 10], fov: 44 },
        { id: 'stern-prop', label: 'Stern & Bridge', position: [24, 11, -40], target: [0, 6.0, -18], fov: 44 },
      ];
    }
    portalOwner = ship;
    root.name = `Asset_${exportName}`;
    root.add(ship);
  } else {
    const cls: OldShipClass = opts.oldClass ?? 'galleon';
    const rot: [number, number, number] = [0.02, -0.35, -0.06];
    const grav = localGravityForEuler(...rot);

    if (cls === 'caravel') {
      const res = buildCaravel(mats, variant, grav, damage);
      res.group.position.set(0, -0.10, 0);
      res.group.rotation.set(...rot);
      root.add(res.group);
      portalOwner = res.group;
      animated.push(...res.animated);
      title = isOcean ? 'Nossa Senhora (Caravel)' : 'Santa Clara (Caravel)';
      subtitle = `23m Lateen Caravel · ${suffix} · Seed #${damage.seed}`;
      exportName = `old_caravel_${tag}`;
      plinthR = 22;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [22, 11.5, 22], target: [0, 6.0, 0], fov: 44 },
        { id: 'tunnel', label: 'Hull Tunnel', position: [16, 3.2, 6], target: [0, 1.8, 2.5], fov: 46 },
        { id: 'ropes-knots', label: 'Ropes & Knots', position: [7.5, 8.8, 4.5], target: [0.4, 7.6, 1.2], fov: 36 },
        { id: 'stern', label: 'Sterncastle', position: [-14, 7.5, -18], target: [0, 5.0, -9], fov: 42 },
      ];
    } else if (cls === 'brigantine') {
      const res = buildBrigantine(mats, variant, grav, damage);
      res.group.position.set(0, -0.10, 0);
      res.group.rotation.set(...rot);
      root.add(res.group);
      portalOwner = res.group;
      animated.push(...res.animated);
      title = isOcean ? 'Albatross (Brigantine)' : 'Black Swan (Brigantine)';
      subtitle = `28m Clipper Brigantine · ${suffix} · Seed #${damage.seed}`;
      exportName = `old_brigantine_${tag}`;
      plinthR = 26;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [28, 13.5, 26], target: [0, 6.8, 1], fov: 44 },
        { id: 'tunnel', label: 'Hull Tunnel', position: [18, 3.4, 6], target: [0, 1.8, 2], fov: 46 },
        { id: 'ropes-knots', label: 'Ropes & Knots', position: [9.5, 6.8, 15.5], target: [0.2, 5.8, 14.5], fov: 36 },
        { id: 'gaff-rig', label: 'Gaff & Boom Rig', position: [-20, 10.5, -14], target: [-1, 7.8, -5], fov: 42 },
      ];
    } else if (cls === 'longship') {
      const res = buildVikingLongship(mats, variant, grav, damage);
      res.group.position.set(0, -0.05, 0);
      res.group.rotation.set(0.02, -0.35, -0.08);
      root.add(res.group);
      portalOwner = res.group;
      animated.push(...res.animated);
      title = isOcean ? 'Jormungandr (Longship)' : 'Hrafn (Longship)';
      subtitle = `22m Viking Drakkar · ${suffix} · Seed #${damage.seed}`;
      exportName = `old_longship_${tag}`;
      plinthR = 19;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [18, 7.8, 18], target: [0, 3.8, 0], fov: 44 },
        { id: 'dragon-prow', label: 'Dragon Prow', position: [6.8, 6.2, 15.2], target: [-0.8, 4.8, 10.5], fov: 36 },
        { id: 'ropes-knots', label: 'Ropes & Shields', position: [7.8, 4.4, 2.2], target: [0.2, 2.2, 0.2], fov: 38 },
        { id: 'stern-tail', label: 'Serpent Tail', position: [-10, 5.4, -14], target: [0, 3.5, -9], fov: 40 },
      ];
    } else if (cls === 'junk') {
      const res = buildChineseJunk(mats, variant, grav, damage);
      res.group.position.set(0, -0.08, 0);
      res.group.rotation.set(...rot);
      root.add(res.group);
      portalOwner = res.group;
      animated.push(...res.animated);
      title = isOcean ? 'Jade Dragon (Junk)' : 'Golden Phoenix (Junk)';
      subtitle = `29m Ming Treasure Junk · ${suffix} · Seed #${damage.seed}`;
      exportName = `old_junk_${tag}`;
      plinthR = 26;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [28, 13.5, 26], target: [0, 6.8, 0], fov: 44 },
        { id: 'tunnel', label: 'Hull Tunnel', position: [18, 3.6, 8], target: [0, 2.0, 2.2], fov: 46 },
        { id: 'battened-sails', label: 'Battened Sails', position: [-20, 13.0, 12], target: [0, 9.2, 0], fov: 42 },
        { id: 'stern-gallery', label: 'Stern Gallery', position: [-16, 10.0, -24], target: [0, 6.2, -12], fov: 42 },
      ];
    } else if (cls === 'trireme') {
      const res = buildRomanTrireme(mats, variant, grav, damage);
      res.group.position.set(0, -0.06, 0);
      res.group.rotation.set(...rot);
      root.add(res.group);
      portalOwner = res.group;
      animated.push(...res.animated);
      title = isOcean ? 'Poseidon (Trireme)' : 'Aegis (Trireme)';
      subtitle = `27m Greco-Roman Trireme · ${suffix} · Seed #${damage.seed}`;
      exportName = `old_trireme_${tag}`;
      plinthR = 24;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [24, 10.0, 24], target: [0, 4.6, 0], fov: 44 },
        { id: 'bronze-ram', label: 'Bronze Ram & Eyes', position: [9.5, 4.5, 20.5], target: [-1.0, 2.2, 13.0], fov: 40 },
        { id: 'tunnel', label: 'Hull Tunnel', position: [16, 3.0, 8], target: [0, 1.5, 3.2], fov: 46 },
        { id: 'aphlaston', label: 'Aphlaston Stern', position: [-14, 7.2, -20], target: [0, 4.5, -11], fov: 42 },
      ];
    } else {
      const res = buildOldGalleon(mats, variant, false, grav, damage);
      res.group.position.set(0, -0.15, 0);
      res.group.rotation.set(...rot);
      root.add(res.group);
      portalOwner = res.group;
      if (res.animated) animated.push(...res.animated);
      title = isOcean ? 'HMS Meridian (Galleon)' : 'San Aurelio (Galleon)';
      subtitle = `34m 18th-c. Galleon · ${suffix} · Seed #${damage.seed}`;
      exportName = `old_galleon_${tag}`;
      plinthR = 30;
      cameras = [
        { id: 'three-quarter', label: '3/4 Hero', position: [30, 14.5, 32], target: [0, 8.2, 2], fov: 44 },
        { id: 'tunnel', label: 'Waist Tunnel', position: [19, 3.8, 9], target: [0, 2.2, 3.5], fov: 46 },
        { id: 'ropes-knots', label: 'Ropes & Deadeyes', position: [10.8, 6.2, 12.2], target: [3.2, 4.9, 6.8], fov: 34 },
        { id: 'stern-ornate', label: 'Ornate Transom', position: [-18, 10.5, -28], target: [0, 6.8, -14], fov: 42 },
      ];
    }
    root.name = `Asset_${exportName}`;
  }

  // Mini turntable drive-through race ribbon running straight through the ship's tunnel!
  root.updateMatrixWorld(true);
  const portal = portalOwner ? extractWorldPortal(portalOwner) : null;
  const waypoints: [number, number, number][] = portal
    ? (() => {
        const dx = portal.entry[0] - portal.center[0];
        const dz = portal.entry[2] - portal.center[2];
        const l = Math.hypot(dx, dz) || 1;
        const ux = dx / l, uz = dz / l;
        return [
          [portal.entry[0] + ux * 9, Math.max(0.65, portal.entry[1]), portal.entry[2] + uz * 9],
          portal.entry,
          portal.center,
          portal.exit,
          [portal.exit[0] - ux * 9, Math.max(0.65, portal.exit[1]), portal.exit[2] - uz * 9],
        ] as [number, number, number][];
      })()
    : [[-14, 1.0, 0], [0, 1.0, 0], [14, 1.0, 0]];
  const race = buildRaceTrackSystem(exportName, root, waypoints, portal ? [portal] : [], false, isOcean);
  fxGroup.add(race.overlayGroup);
  animated.push(race.rig);

  const mood = sceneMoods.find((m) => m.id === defaultMoodId) ?? sceneMoods[0];
  const sky = buildSkyDome(mood, false);
  const plinth = buildStudioPlinth(mats, plinthR);
  if (kind === 'building') {
    const isRoadDiorama =
      opts.buildingClass === 'road_live_lab' ||
      opts.buildingClass === 'road_junction_block' ||
      opts.buildingClass === 'road_hillside_block' ||
      opts.buildingClass === 'road_stress_junctions';
    plinth.position.y = opts.buildingClass === 'road_props_kit'
      ? -0.55
      : isRoadDiorama
      ? -2.95
      : -0.24;
  }
  fxGroup.add(sky.group, plinth);
  fxGroup.userData.applyMood = sky.applyMood;

  return {
    id:
      kind === 'building'
        ? 'building-asset'
        : kind === 'comms'
        ? 'comms-asset'
        : kind === 'tank'
          ? 'tank-asset'
          : kind === 'train'
            ? 'train-asset'
            : kind === 'aircraft'
              ? 'aircraft-asset'
              : kind === 'modern'
                ? 'modern-asset'
                : 'old-asset',
    title,
    subtitle,
    variant,
    root,
    fxGroup,
    cameras,
    moods: sceneMoods,
    defaultMoodId,
    stats: computeSceneStats(root),
    animated,
    isTurntable: true,
    exportName,
    raceTrack: race.trackData,
    raceController: race.controller,
    ...(rampController ? { rampController } : {}),
    ...(tankController ? { tankController } : {}),
    ...(commsController ? { commsController } : {}),
    ...(buildingController ? { buildingController } : {}),
    ...(animations ? { animations } : {}),
  };
}

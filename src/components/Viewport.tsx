import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildDesertScene } from '../scene/buildDesertScene';
import { buildOceanScene } from '../scene/buildOceanScene';
import {
  buildPlaneArcticScene,
  buildPlaneCityScene,
  buildPlaneDesertScene,
  buildPlaneJungleScene,
} from '../scene/buildPlaneScenes';
import { buildAssetTurntableScene } from '../scene/buildAssetScene';
import { buildTrainCityScene, buildTrainDesertScene, buildTrainForestScene } from '../scene/buildTrainScenes';
import { preloadSolidArcAircraft } from '../scene/solidArcLoader';
import { getBuildingEntry, preloadBuildingExhibit } from '../scene/buildingExhibits';
import { getCommsEntry, preloadCommsExhibit } from '../scene/commsExhibits';
import { MATERIAL_SPECS, MaterialLibrary, type MaterialKey } from '../scene/materials';
import { exportObjectToGLB, exportObjectToOBJ } from '../scene/exporter';
import type {
  AircraftClass,
  AircraftVariant,
  BuildingClass,
  BuildingGenConfig,
  BuiltScene,
  CameraPreset,
  CommsClass,
  RampMode,
  DamageConfig,
  EnvironmentVariant,
  LightingMood,
  ModernShipClass,
  OldShipClass,
  RoadLabConfig,
  RoadPotholeLevel,
  SceneId,
  SceneStats,
  ShadingMode,
  TankClass,
  TankDriveMode,
  TankVariant,
  TrainClass,
  TrainCondition,
  TrainVariant,
} from '../scene/types';

export interface ViewerSettings {
  shading: ShadingMode;
  wireframe: boolean;
  mood: LightingMood;
  sunAzimuth: number;
  sunElevation: number;
  exposure: number;
  fogDensity: number;
  shadows: boolean;
  fxEnabled: boolean;
  animate: boolean;
  autoOrbit: boolean;
  causticsShimmer: boolean;
  showRacePath: boolean;
  driveTest: boolean;
}

export interface ViewportHandle {
  flyToPreset: (preset: CameraPreset, instant?: boolean) => void;
  exportScene: (format: 'glb' | 'obj') => Promise<string>;
  triggerBreakGaps: () => void;
  restoreBreakGaps: () => void;
  fireTankGun: () => void;
  detonateBuilding: () => void;
  resetBuildingIntact: () => void;
  setBuildingSettled: () => void;
  setBuildingFractureTime: (t: number) => void;
  setBuildingFracturePlaying: (p: boolean) => void;
  setBuildingFractureSpeed: (s: number) => void;
}

interface ViewportProps {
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
  onPlaceRoadPothole: (x: number, z: number) => void;
  damage: DamageConfig;
  settings: ViewerSettings;
  onSceneReady: (info: {
    title: string;
    subtitle: string;
    cameras: CameraPreset[];
    stats: SceneStats;
    exportFilename: string;
    isOcean: boolean;
    breakableCount: number;
    portalCount: number;
  }) => void;
  onBuildingChange: (building: boolean) => void;
}

function sunDirectionFromAngles(azimuthDeg: number, elevationDeg: number): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const el = THREE.MathUtils.degToRad(elevationDeg);
  const cosEl = Math.cos(el);
  return new THREE.Vector3(Math.sin(az) * cosEl, Math.sin(el), Math.cos(az) * cosEl).normalize();
}

function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => materials.add(m));
    } else if (mat) {
      materials.add(mat);
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => {
    if (!m.userData?.managedByLibrary) m.dispose();
  });
}

function applyShadingToGroup(
  root: THREE.Object3D,
  mats: MaterialLibrary,
  mode: ShadingMode,
  wireframeOverlay: boolean
): void {
  mats.setFaceted(mode === 'faceted');

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const key = obj.userData?.materialKey as MaterialKey | undefined;
    if (!key) return;
    const spec = MATERIAL_SPECS[key];
    const isDouble = Boolean(('doubleSided' in spec && spec.doubleSided) || obj.userData?.needsDoubleSideClone);

    if (mode === 'clay') {
      obj.material = isDouble ? mats.clayDoubleMaterial : mats.clayMaterial;
    } else if (mode === 'material-id') {
      const idMat = mats.getIdMaterial(key);
      if (isDouble && idMat.side !== THREE.DoubleSide) {
        if (!obj.userData._cachedIdDoubleSide) {
          const clone = idMat.clone();
          clone.side = THREE.DoubleSide;
          obj.userData._cachedIdDoubleSide = clone;
        }
        obj.material = obj.userData._cachedIdDoubleSide;
      } else {
        obj.material = idMat;
      }
    } else {
      const base = mats.get(key);
      if (obj.userData?.needsDoubleSideClone) {
        if (!obj.userData._cachedDoubleSide) {
          const clone = base.clone();
          clone.side = THREE.DoubleSide;
          clone.userData.managedByLibrary = false;
          obj.userData._cachedDoubleSide = clone;
        }
        const ds = obj.userData._cachedDoubleSide as THREE.MeshStandardMaterial;
        ds.flatShading = mode === 'faceted';
        ds.needsUpdate = true;
        obj.material = ds;
      } else {
        obj.material = base;
      }
    }

    // Manage lightweight wireframe child overlay (never exported)
    const existing = obj.children.find((c) => c.userData?.isWireOverlay);
    if (wireframeOverlay && !(obj instanceof THREE.InstancedMesh)) {
      if (!existing) {
        const wire = new THREE.Mesh(obj.geometry, mats.wireframeMaterial);
        wire.name = `${obj.name}_wire`;
        wire.userData.isWireOverlay = true;
        wire.userData.excludeFromExport = true;
        wire.castShadow = false;
        wire.receiveShadow = false;
        wire.raycast = () => undefined;
        obj.add(wire);
      } else {
        existing.visible = true;
      }
    } else if (existing) {
      existing.visible = false;
    }
  });
}

function stripWireOverlays(root: THREE.Object3D): Array<{ parent: THREE.Object3D; child: THREE.Object3D }> {
  const removed: Array<{ parent: THREE.Object3D; child: THREE.Object3D }> = [];
  root.traverse((obj) => {
    for (const child of [...obj.children]) {
      if (child.userData?.isWireOverlay) {
        removed.push({ parent: obj, child });
        obj.remove(child);
      }
    }
  });
  return removed;
}

export const Viewport = forwardRef<ViewportHandle, ViewportProps>(function Viewport(
  {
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
    onPlaceRoadPothole,
    damage,
    settings,
    onSceneReady,
    onBuildingChange,
  },
  ref
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const builtRef = useRef<BuiltScene | null>(null);

  useEffect(() => {
    builtRef.current?.rampController?.setMode(rampMode);
  }, [rampMode]);
  useEffect(() => {
    builtRef.current?.tankController?.setDriveMode(tankDriveMode);
  }, [tankDriveMode]);
  useEffect(() => {
    builtRef.current?.tankController?.setSkirtsVisible(tankSkirts);
  }, [tankSkirts]);
  useEffect(() => {
    builtRef.current?.tankController?.setTurretSweep(tankTurretSweep);
  }, [tankTurretSweep]);
  useEffect(() => {
    builtRef.current?.commsController?.setWindSpeed(commsWindSpeed);
  }, [commsWindSpeed]);
  useEffect(() => {
    builtRef.current?.commsController?.setWiresLive(commsWiresLive);
  }, [commsWiresLive]);
  useEffect(() => {
    builtRef.current?.commsController?.setTrackActive(commsTrackActive);
  }, [commsTrackActive]);
  useEffect(() => {
    builtRef.current?.buildingController?.setShowBlastSphere(buildingShowBlastSphere);
  }, [buildingShowBlastSphere]);
  useEffect(() => {
    builtRef.current?.buildingController?.setCranesActive(buildingCranesActive);
  }, [buildingCranesActive]);
  useEffect(() => {
    builtRef.current?.buildingController?.setPotholeLevel?.(buildingPotholeLevel);
  }, [buildingPotholeLevel]);
  useEffect(() => {
    builtRef.current?.buildingController?.setShowSplines?.(buildingShowSplines);
  }, [buildingShowSplines]);
  const matsRef = useRef<MaterialLibrary | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const lightsRef = useRef<{
    sun: THREE.DirectionalLight;
    hemi: THREE.HemisphereLight;
    fill: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
  } | null>(null);
  const fogRef = useRef<THREE.FogExp2 | null>(null);

  const transitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
    fov: number;
  }>({
    active: false,
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
    fov: 45,
  });

  const keysRef = useRef<Set<string>>(new Set());

  const applyLighting = (s: ViewerSettings) => {
    const lights = lightsRef.current;
    const renderer = rendererRef.current;
    const fog = fogRef.current;
    const scene = sceneRef.current;
    const built = builtRef.current;
    if (!lights || !renderer || !scene) return;

    const sunDir = sunDirectionFromAngles(s.sunAzimuth, s.sunElevation);
    lights.sun.color.set(s.mood.sunColor);
    lights.sun.intensity = s.mood.sunIntensity;
    lights.sun.position.copy(sunDir).multiplyScalar(108);
    lights.sun.castShadow = s.shadows;

    lights.hemi.color.set(s.mood.hemiSky);
    lights.hemi.groundColor.set(s.mood.hemiGround);
    lights.hemi.intensity = s.mood.hemiIntensity;

    lights.fill.color.set(s.mood.fillColor);
    lights.fill.intensity = s.mood.fillIntensity;
    lights.fill.position.set(-sunDir.x * 60, Math.max(18, sunDir.y * 40), -sunDir.z * 60);

    lights.rim.color.set(s.mood.rimColor);
    lights.rim.intensity = s.mood.rimIntensity;
    lights.rim.position.set(-sunDir.z * 65, 28, sunDir.x * 65);

    renderer.toneMappingExposure = s.exposure;
    renderer.shadowMap.enabled = s.shadows;
    scene.background = new THREE.Color(s.mood.skyHorizon);

    if (fog) {
      fog.color.set(s.mood.fogColor);
      fog.density = s.fogDensity;
    }

    if (built) {
      built.fxGroup.visible = true;
      const applyMood = built.fxGroup.userData.applyMood as
        | ((mood: LightingMood, dir: THREE.Vector3) => void)
        | undefined;
      applyMood?.(s.mood, sunDir);
      // Keep sky dome & studio plinth visible; keep race overlay gated by its own toggle
      for (const child of built.fxGroup.children) {
        const nm = child.name.toLowerCase();
        if (nm.includes('sky') || nm.includes('plinth')) continue;
        if (nm.includes('racepath')) {
          child.visible = s.showRacePath || s.driveTest;
          continue;
        }
        child.visible = s.fxEnabled;
      }
    }
  };

  useImperativeHandle(ref, () => ({
    flyToPreset(preset: CameraPreset, instant = false) {
      const cam = cameraRef.current;
      const controls = controlsRef.current;
      if (!cam || !controls) return;
      if (instant) {
        transitionRef.current.active = false;
        cam.position.set(...preset.position);
        controls.target.set(...preset.target);
        cam.fov = preset.fov ?? 45;
        cam.updateProjectionMatrix();
        controls.update();
      } else {
        transitionRef.current = {
          active: true,
          pos: new THREE.Vector3(...preset.position),
          target: new THREE.Vector3(...preset.target),
          fov: preset.fov ?? 45,
        };
      }
    },
    triggerBreakGaps() {
      builtRef.current?.raceController?.triggerBreak();
    },
    restoreBreakGaps() {
      builtRef.current?.raceController?.restoreAll();
    },
    fireTankGun() {
      builtRef.current?.tankController?.fireGun();
    },
    detonateBuilding() {
      builtRef.current?.buildingController?.detonate();
    },
    resetBuildingIntact() {
      builtRef.current?.buildingController?.setIntact();
    },
    setBuildingSettled() {
      builtRef.current?.buildingController?.setSettled();
    },
    setBuildingFractureTime(t: number) {
      builtRef.current?.buildingController?.setTime(t);
    },
    setBuildingFracturePlaying(p: boolean) {
      builtRef.current?.buildingController?.setPlaying(p);
    },
    setBuildingFractureSpeed(s: number) {
      builtRef.current?.buildingController?.setSpeed(s);
    },
    async exportScene(format: 'glb' | 'obj') {
      const built = builtRef.current;
      const mats = matsRef.current;
      if (!built || !mats) throw new Error('Scene is still loading.');
      const cur = settingsRef.current;
      const wasNonPbr = cur.shading !== 'flat-pbr' || cur.wireframe;
      // Always export clean Flat PBR meshes without wireframe overlays or FX domes
      if (wasNonPbr) {
        applyShadingToGroup(built.root, mats, 'flat-pbr', false);
      }
      const removed = stripWireOverlays(built.root);
      const filename = `${built.exportName}.${format}`;
      try {
        if (format === 'glb') {
          await exportObjectToGLB(built.root, filename, built.animations);
        } else {
          exportObjectToOBJ(built.root, filename);
        }
        return filename;
      } finally {
        for (const { parent, child } of removed) parent.add(child);
        if (wasNonPbr) {
          applyShadingToGroup(built.root, mats, cur.shading, cur.wireframe);
        }
      }
    },
  }));

  // 1. Initialize persistent WebGLRenderer, camera, controls, lights & loop
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize WebGL2 context.');
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = settingsRef.current.exposure;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2('#d9bc98', 0.0044);
    scene.fog = fog;
    sceneRef.current = scene;
    fogRef.current = fog;

    // Pure procedural studio IBL via RoomEnvironment (zero bitmap textures!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.28;

    const camera = new THREE.PerspectiveCamera(45, host.clientWidth / Math.max(1, host.clientHeight), 0.2, 650);
    camera.position.set(18, 17.5, 76);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.minDistance = 1.8;
    controls.maxDistance = 280;
    controls.maxPolarAngle = Math.PI * 0.498;
    controls.autoRotateSpeed = 0.65;
    controlsRef.current = controls;

    const cancelTransition = () => {
      transitionRef.current.active = false;
    };
    controls.addEventListener('start', cancelTransition);

    // 4-point cinematic rig: key sun + hemisphere sky/bounce + cool fill + rim
    const sun = new THREE.DirectionalLight('#ffd4a3', 3.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 340;
    const d = 66;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.035;
    scene.add(sun);

    const hemi = new THREE.HemisphereLight('#82add9', '#a67b4f', 0.9);
    scene.add(hemi);

    const fill = new THREE.DirectionalLight('#96b9de', 0.65);
    scene.add(fill);

    const rim = new THREE.DirectionalLight('#ffc280', 0.5);
    scene.add(rim);

    lightsRef.current = { sun, hemi, fill, rim };

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth;
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysRef.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onBlur = () => keysRef.current.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const fwd = new THREE.Vector3();
    const right = new THREE.Vector3();
    const move = new THREE.Vector3();

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const s = settingsRef.current;
      const built = builtRef.current;

      // Smooth damped camera preset flight
      if (transitionRef.current.active) {
        const alpha = 1 - Math.exp(-dt * 4.8);
        camera.position.lerp(transitionRef.current.pos, alpha);
        controls.target.lerp(transitionRef.current.target, alpha);
        if (Math.abs(camera.fov - transitionRef.current.fov) > 0.05) {
          camera.fov = THREE.MathUtils.lerp(camera.fov, transitionRef.current.fov, alpha);
          camera.updateProjectionMatrix();
        }
        if (
          camera.position.distanceTo(transitionRef.current.pos) < 0.08 &&
          controls.target.distanceTo(transitionRef.current.target) < 0.08
        ) {
          camera.position.copy(transitionRef.current.pos);
          controls.target.copy(transitionRef.current.target);
          transitionRef.current.active = false;
        }
      }

      // WASD / QE free-fly navigation
      const keys = keysRef.current;
      if (keys.size > 0) {
        move.set(0, 0, 0);
        camera.getWorldDirection(fwd);
        right.crossVectors(fwd, camera.up).normalize();
        if (keys.has('KeyW') || keys.has('ArrowUp')) move.add(fwd);
        if (keys.has('KeyS') || keys.has('ArrowDown')) move.sub(fwd);
        if (keys.has('KeyD') || keys.has('ArrowRight')) move.add(right);
        if (keys.has('KeyA') || keys.has('ArrowLeft')) move.sub(right);
        if (keys.has('KeyE')) move.y += 1;
        if (keys.has('KeyQ')) move.y -= 1;
        if (move.lengthSq() > 0) {
          transitionRef.current.active = false;
          const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 38 : 16) * dt;
          move.normalize().multiplyScalar(speed);
          camera.position.add(move);
          controls.target.add(move);
        }
      }

      const driving = Boolean(built?.raceController?.isDriveMode());
      if (driving && built?.raceController) {
        elapsed += dt;
        for (const rig of built.animated) rig.update(elapsed, dt);
        const pose = built.raceController.getDrivePose();
        if (pose) {
          camera.position.lerp(pose.pos, 1 - Math.exp(-dt * 8.5));
          controls.target.lerp(pose.look, 1 - Math.exp(-dt * 8.5));
          controls.update();
        }
      } else {
        controls.autoRotate = s.autoOrbit && !transitionRef.current.active;
        controls.update();

        if ((s.animate || built?.raceController?.isAnyBroken()) && built) {
          elapsed += dt;
          for (const rig of built.animated) {
            rig.update(elapsed, dt);
          }
          // Subtle pure-math underwater caustic shimmer on key & rim lights (zero textures!)
          if (built.id === 'ocean' && s.causticsShimmer && s.animate) {
            const wave =
              Math.sin(elapsed * 1.45) * 0.06 +
              Math.sin(elapsed * 2.3 + 1.2) * 0.04 +
              Math.cos(elapsed * 0.9 - 0.5) * 0.03;
            sun.intensity = s.mood.sunIntensity * (1 + wave);
            rim.intensity = s.mood.rimIntensity * (1 - wave * 0.8);
          }
        }
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      controls.removeEventListener('start', cancelTransition);
      controls.dispose();
      envRT.dispose();
      pmrem.dispose();
      if (builtRef.current) {
        scene.remove(builtRef.current.root);
        scene.remove(builtRef.current.fxGroup);
        disposeObject3D(builtRef.current.root);
        disposeObject3D(builtRef.current.fxGroup);
        builtRef.current = null;
      }
      if (matsRef.current) {
        matsRef.current.dispose();
        matsRef.current = null;
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  // 2. Rebuild procedural scene whenever sceneId or turntable variant changes
  useEffect(() => {
    const scene = sceneRef.current;
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    const lights = lightsRef.current;
    if (!scene || !controls || !camera || !lights) return;

    onBuildingChange(true);
    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        if (cancelled) return;

        // Preload SolidArc CAD aircraft `.glb` packs before synchronous scene assembly
        if (sceneId.startsWith('plane-') || sceneId === 'aircraft-asset') {
          try {
            await preloadSolidArcAircraft('./cad/');
          } catch (err) {
            console.error('SolidArc CAD preload failed:', err);
          }
          if (cancelled) return;
        }
        // Preload C++20 building / city exhibit `.glb` + optional `.fracture.bin` sidecar
        if (sceneId === 'building-asset' && buildingClass !== 'bldg_live_generator' && buildingClass !== 'road_live_lab') {
          try {
            await preloadBuildingExhibit(buildingClass, './buildings/');
          } catch (err) {
            console.error('Building exhibit preload failed:', err);
          }
          if (cancelled) return;
        }
        // Preload C++20 comms tower / satellite dish `.glb` + Verlet wire JSON before assembly
        if (sceneId === 'comms-asset') {
          try {
            await preloadCommsExhibit(commsClass, './exhibits/');
          } catch (err) {
            console.error('Comms exhibit preload failed:', err);
          }
          if (cancelled) return;
        }

        // Clear previous scene cleanly
      if (builtRef.current) {
        scene.remove(builtRef.current.root);
        scene.remove(builtRef.current.fxGroup);
        disposeObject3D(builtRef.current.root);
        disposeObject3D(builtRef.current.fxGroup);
        builtRef.current = null;
      }
      if (matsRef.current) {
        matsRef.current.dispose();
        matsRef.current = null;
      }

      const mats = new MaterialLibrary();
      mats.clayMaterial.userData.managedByLibrary = true;
      mats.clayDoubleMaterial.userData.managedByLibrary = true;
      mats.wireframeMaterial.userData.managedByLibrary = true;

      let built: BuiltScene;
      if (sceneId === 'desert') {
        built = buildDesertScene(mats, damage);
      } else if (sceneId === 'ocean') {
        built = buildOceanScene(mats, damage);
      } else if (sceneId === 'plane-desert') {
        built = buildPlaneDesertScene(mats, damage);
      } else if (sceneId === 'plane-jungle') {
        built = buildPlaneJungleScene(mats, damage);
      } else if (sceneId === 'plane-arctic') {
        built = buildPlaneArcticScene(mats, damage);
      } else if (sceneId === 'plane-city') {
        built = buildPlaneCityScene(mats, damage);
      } else if (sceneId === 'train-city') {
        built = buildTrainCityScene(mats, damage);
      } else if (sceneId === 'train-desert') {
        built = buildTrainDesertScene(mats, damage);
      } else if (sceneId === 'train-forest') {
        built = buildTrainForestScene(mats, damage);
      } else if (sceneId === 'building-asset') {
        built = buildAssetTurntableScene(mats, 'building', 'desert', {
          buildingClass,
          buildingGen,
          roadLab,
          buildingShowBlastSphere,
          buildingCranesActive,
          buildingPotholeLevel,
          buildingShowSplines,
        });
      } else if (sceneId === 'comms-asset') {
        built = buildAssetTurntableScene(mats, 'comms', 'desert', {
          commsClass,
          commsWindSpeed,
          commsWiresLive,
          commsTrackActive,
        });
      } else if (sceneId === 'tank-asset') {
        built = buildAssetTurntableScene(mats, 'tank', 'desert', {
          tankClass,
          tankVariant,
          tankDriveMode,
          tankSkirts,
          tankTurretSweep,
          damage,
        });
      } else if (sceneId === 'train-asset') {
        built = buildAssetTurntableScene(mats, 'train', 'desert', {
          trainClass,
          trainVariant,
          trainCondition,
          damage,
        });
      } else if (sceneId === 'aircraft-asset') {
        built = buildAssetTurntableScene(mats, 'aircraft', aircraftVariant === 'ocean' ? 'ocean' : 'desert', {
          aircraftClass,
          aircraftVariant,
          rampMode,
          damage,
        });
      } else if (sceneId === 'modern-asset') {
        built = buildAssetTurntableScene(mats, 'modern', variant, { modernClass, damage });
      } else {
        built = buildAssetTurntableScene(mats, 'old', variant, { oldClass, damage });
      }

      // Preserve tag on double-sided instanced fish clones & ensure materialKey is present on all meshes
      built.root.traverse((obj: THREE.Object3D) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mat = obj.material as THREE.Material | undefined;
        if (mat?.userData?.materialKey) {
          if (!obj.userData.materialKey) obj.userData.materialKey = mat.userData.materialKey;
          mat.userData.managedByLibrary = true;
        }
        if (obj instanceof THREE.InstancedMesh && mat && mat.side === THREE.DoubleSide) {
          obj.userData.needsDoubleSideClone = true;
          mat.userData.managedByLibrary = false;
        }
      });

      // Tighten shadow frustum on isolated turntable assets & plane/train scenes; widen for 13-ship graveyards
      const isTurntable =
        sceneId === 'modern-asset' ||
        sceneId === 'old-asset' ||
        sceneId === 'aircraft-asset' ||
        sceneId === 'train-asset' ||
        sceneId === 'tank-asset' ||
        sceneId === 'comms-asset' ||
        sceneId === 'building-asset';
      const isMediumScene = sceneId.startsWith('plane-') || sceneId.startsWith('train-');
      const frustum =
        sceneId === 'building-asset'
          ? (buildingClass === 'bldg_live_generator' ? 42 : buildingClass === 'road_live_lab' ? 48 : getBuildingEntry(buildingClass).shadowFrustum)
          : sceneId === 'comms-asset'
          ? getCommsEntry(commsClass).shadowFrustum
          : sceneId === 'tank-asset'
            ? 14
            : sceneId === 'train-asset'
              ? 24
              : sceneId === 'aircraft-asset'
                ? 32
                : isTurntable
                  ? 38
                  : isMediumScene
                    ? 86
                    : 118;
      lights.sun.shadow.camera.left = -frustum;
      lights.sun.shadow.camera.right = frustum;
      lights.sun.shadow.camera.top = frustum;
      lights.sun.shadow.camera.bottom = -frustum;
      lights.sun.shadow.camera.updateProjectionMatrix();

      // Allow diving slightly below horizontal in underwater ocean canyon & asset turntable
      controls.maxPolarAngle = sceneId === 'ocean' ? Math.PI * 0.62 : isTurntable ? Math.PI * 0.56 : Math.PI * 0.495;
      // Richer studio IBL on turntables so real physical AR-coated glass optics & metallic steel catch crisp reflections
      scene.environmentIntensity = sceneId === 'ocean' ? 0.22 : sceneId === 'building-asset' ? 0.72 : isTurntable ? 0.58 : 0.26;

      scene.add(built.root);
      scene.add(built.fxGroup);
      builtRef.current = built;
      matsRef.current = mats;

      const cur = settingsRef.current;
      applyShadingToGroup(built.root, mats, cur.shading, cur.wireframe);
      applyLighting(cur);

      const first = built.cameras[0];
      if (first) {
        transitionRef.current.active = false;
        camera.position.set(...first.position);
        controls.target.set(...first.target);
        camera.fov = first.fov ?? 45;
        camera.updateProjectionMatrix();
        controls.update();
      }

      built.raceController?.setShowPath(cur.showRacePath || cur.driveTest);
      built.raceController?.setDriveMode(cur.driveTest);

      onSceneReady({
        title: built.title,
        subtitle: built.subtitle,
        cameras: built.cameras,
        stats: built.stats,
        exportFilename: built.exportName,
        isOcean: sceneId === 'ocean',
        breakableCount: built.raceTrack?.breakables.length ?? 0,
        portalCount: built.raceTrack?.portals.length ?? 0,
      });
      onBuildingChange(false);
      })();
    }, 20);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    sceneId,
    variant,
    oldClass,
    modernClass,
    aircraftClass,
    aircraftVariant,
    trainClass,
    trainVariant,
    trainCondition,
    tankClass,
    tankVariant,
    commsClass,
    buildingClass,
    buildingGen.facade,
    buildingGen.floors,
    buildingGen.baysX,
    buildingGen.baysZ,
    buildingGen.state,
    buildingGen.progress,
    buildingGen.craneColor,
    buildingGen.hasScaffold,
    buildingGen.hasCrane,
    buildingGen.blastRadius,
    buildingGen.blastHeightFrac,
    buildingGen.blastOffsetX,
    buildingGen.blastOffsetZ,
    buildingGen.blastNoise,
    buildingGen.seed,
    roadLab.preset,
    roadLab.inclineGrade,
    roadLab.hillShape,
    roadLab.crossingAngleDeg,
    roadLab.parking,
    roadLab.potholeCount,
    roadLab.wetPuddles,
    roadLab.showSplines,
    roadLab.showProps,
    roadLab.showBuildings,
    roadLab.customPotholes.length,
    roadLab.seed,
    damage.seed,
    damage.severity,
  ]);

  // 3. Apply shading mode & wireframe overlay without rebuilding geometry
  useEffect(() => {
    const built = builtRef.current;
    const mats = matsRef.current;
    if (!built || !mats) return;
    applyShadingToGroup(built.root, mats, settings.shading, settings.wireframe);
  }, [settings.shading, settings.wireframe]);

  // 4. Apply lighting, fog, exposure & FX toggles live
  useEffect(() => {
    applyLighting(settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settings.mood,
    settings.sunAzimuth,
    settings.sunElevation,
    settings.exposure,
    settings.fogDensity,
    settings.shadows,
    settings.fxEnabled,
  ]);

  // 5. Sync toggleable Race Path overlay & Drive Test follow-camera without rebuilding geometry
  useEffect(() => {
    const ctrl = builtRef.current?.raceController;
    if (!ctrl) return;
    ctrl.setShowPath(settings.showRacePath || settings.driveTest);
    if (ctrl.isDriveMode() !== settings.driveTest) {
      ctrl.setDriveMode(settings.driveTest);
    }
  }, [settings.showRacePath, settings.driveTest]);

  if (webglError) {
    return (
      <div className="viewport-error">
        <div className="viewport-error-card">
          <h2>WebGL Unavailable</h2>
          <p>
            {webglError} Pre-built binary glTF 2.0 (<code>.glb</code>) shipwreck scenes are still available in{' '}
            <code>exports/</code> for Unreal Engine 5, Unity, Godot, and Blender.
          </p>
        </div>
      </div>
    );
  }

  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const handleHostPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 0) pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };
  const handleHostPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const down = pointerDownPosRef.current;
    pointerDownPosRef.current = null;
    if (!roadPlacePotholeMode || sceneId !== 'building-asset' || buildingClass !== 'road_live_lab') return;
    if (e.button !== 0) return;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    const host = hostRef.current, cam = cameraRef.current, built = builtRef.current;
    if (!host || !cam || !built) return;
    const rect = host.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, cam);
    const roadMeshes: THREE.Object3D[] = [];
    built.root.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.isRoadSurface) roadMeshes.push(o); });
    const hits = rc.intersectObjects(roadMeshes, false);
    if (hits.length > 0) {
      onPlaceRoadPothole(Number(hits[0].point.x.toFixed(2)), Number(hits[0].point.z.toFixed(2)));
    }
  };

  return (
    <div
      ref={hostRef}
      className="viewport-canvas-host"
      style={roadPlacePotholeMode && buildingClass === 'road_live_lab' ? { cursor: 'crosshair' } : undefined}
      onPointerDown={handleHostPointerDown}
      onPointerUp={handleHostPointerUp}
    />
  );
});

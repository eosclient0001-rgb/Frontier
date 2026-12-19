import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CARDS, CARD_MAP, getCardFinish, type CardId } from '../data/cards';
import { GARAGE_CARS, GARAGE_SKINS } from '../data/catalog';
import {
  CURRENCIES,
  CURRENCY_MAP,
  breakdownVaultHolding,
  type CurrencyId,
} from '../data/currencies';
import { formatQty } from '../data/regions';
import { useWallet, type AppTab } from '../state/walletStore';
import {
  buildCard3D,
  buildCurrencyPiece,
  buildGarageCar,
  buildStonePedestal,
  buildTwinMonoliths,
  disposeObject3D,
} from './geometries';
import {
  createStudioEnvironment,
  createSwapBeamMaterial,
} from './shaders';

export interface StageHoverInfo {
  label: string;
  sub: string;
}

export interface WalletStageProps {
  tab: AppTab;
  cardFlipped: boolean;
  onToggleCardFlip: () => void;
  inspectCurrency: CurrencyId | null;
  inspectAsBar: boolean;
  onSelectCurrencyFromVault: (id: CurrencyId) => void;
  onSelectCardFromDeck: (id: CardId) => void;
  onHoverInfo?: (info: StageHoverInfo | null) => void;
  swapFrom: CurrencyId;
  swapTo: CurrencyId;
  focusVaultCurrency: CurrencyId | null;
}

/** Compute camera distance so a centered bounding box [halfW, halfH] never clips at any viewport aspect ratio. */
function computeFitDist(
  baseDist: number,
  halfW: number,
  halfH: number,
  fovDeg: number,
  aspect: number,
  pad = 1.18
): number {
  const tanV = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
  const safeAspect = Math.max(0.32, aspect || 1);
  const tanH = tanV * safeAspect;
  const needV = (halfH * pad) / Math.max(0.05, tanV);
  const needH = (halfW * pad) / Math.max(0.05, tanH);
  return Math.max(baseDist, needV, needH);
}

/** Balanced 13-station curved gallery layout on the 3D obsidian vault table. */
const VAULT_STATIONS: { id: CurrencyId; x: number; z: number }[] = [
  // Back prestige arc: Ruby, Opal Prism, Gold Foil Bars, Platinum, Sapphire
  { id: 'RBY', x: -3.25, z: -0.78 },
  { id: 'OPL', x: -1.82, z: -1.74 },
  { id: 'GDM', x: 0.0, z: -2.06 },
  { id: 'PTM', x: 1.82, z: -1.74 },
  { id: 'SPH', x: 3.25, z: -0.78 },
  // Mid hex-token & gemstone arc
  { id: 'CPM', x: -2.9, z: 0.52 },
  { id: 'SVM', x: -1.48, z: 0.44 },
  { id: 'RSM', x: 0.0, z: 0.36 },
  { id: 'JDE', x: 1.48, z: 0.44 },
  { id: 'AMB', x: 2.9, z: 0.52 },
  // Front hero arc: Jade Coin, Pixel Coin, Hex Jade Coin
  { id: 'JDC', x: -1.68, z: 1.82 },
  { id: 'PXC', x: 0.0, z: 2.02 },
  { id: 'JDX', x: 1.68, z: 1.82 },
];

export const WalletStage: React.FC<WalletStageProps> = ({
  tab,
  cardFlipped,
  onToggleCardFlip,
  inspectCurrency,
  inspectAsBar,
  onSelectCurrencyFromVault,
  onSelectCardFromDeck,
  onHoverInfo,
  swapFrom,
  swapTo,
  focusVaultCurrency,
}) => {
  const { state, activeCard, activeCardDef, getAuroraActivity } = useWallet();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs shared with the persistent RAF loop
  const engineRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    stageGroup: THREE.Group;
    keyLight: THREE.DirectionalLight;
    rimLight: THREE.PointLight;
    accentLight: THREE.PointLight;
    auroraMats: THREE.ShaderMaterial[];
    jadeMats: THREE.ShaderMaterial[];
    sheenMats: THREE.ShaderMaterial[];
    swapBeamMat: THREE.ShaderMaterial | null;
    interactiveRoots: { obj: THREE.Object3D; kind: 'vault' | 'card'; id: string; baseY: number }[];
    heroCardGroup: THREE.Object3D | null;
    spinTargets: THREE.Object3D[];
    orbiters: { obj: THREE.Object3D; angle: number; radius: number; y: number }[];
    camYaw: number;
    camPitch: number;
    camDist: number;
    targetYaw: number;
    targetPitch: number;
    targetDist: number;
    fitBase: number;
    fitHalfW: number;
    fitHalfH: number;
    hasInitializedCam: boolean;
    targetLook: THREE.Vector3;
    currentLook: THREE.Vector3;
    flipAngle: number;
    targetFlipAngle: number;
    dragging: boolean;
    dragMoved: boolean;
    lastX: number;
    lastY: number;
    pointerNdc: THREE.Vector2;
    hoveredId: string | null;
    lastHoverKey: string | null;
    mode: 'wallet' | 'cards' | 'vault' | 'inspect' | 'swap' | 'garage';
  } | null>(null);

  const callbacksRef = useRef({
    onToggleCardFlip,
    onSelectCurrencyFromVault,
    onSelectCardFromDeck,
    onHoverInfo,
    getAuroraActivity,
  });
  callbacksRef.current = {
    onToggleCardFlip,
    onSelectCurrencyFromVault,
    onSelectCardFromDeck,
    onHoverInfo,
    getAuroraActivity,
  };

  const stateRef = useRef(state);
  stateRef.current = state;
  const prevModeRef = useRef<string | null>(null);

  const effectiveMode: 'wallet' | 'cards' | 'vault' | 'inspect' | 'swap' | 'garage' = inspectCurrency
    ? 'inspect'
    : tab === 'matches'
      ? 'wallet'
      : tab;

  // Initialize persistent WebGLRenderer + studio PMREM environment once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser context.');
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    const initW = Math.max(1, container.clientWidth || 640);
    const initH = Math.max(1, container.clientHeight || 480);
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const envTex = createStudioEnvironment(renderer);
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.1, 80);
    camera.position.set(0, 0.35, 6.2);

    // High-contrast studio rig on pure #000000 (crisp rim separation for dark carbon/tungsten/stealth cards)
    const keyLight = new THREE.DirectionalLight(0xfff8ee, 2.35);
    keyLight.position.set(4.5, 6.5, 5.5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 1.15);
    fillLight.position.set(-5.8, 3.2, 4.2);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xffffff, 11.5, 24, 1.4);
    rimLight.position.set(0, 3.6, -4.6);
    scene.add(rimLight);

    const lowRim = new THREE.DirectionalLight(0xe2e8f0, 0.68);
    lowRim.position.set(0, -4.5, 3.2);
    scene.add(lowRim);

    const accentLight = new THREE.PointLight(0x10e88a, 6.5, 16, 1.6);
    accentLight.position.set(0, -1.8, 2.4);
    scene.add(accentLight);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const eng = {
      renderer,
      scene,
      camera,
      stageGroup,
      keyLight,
      rimLight,
      accentLight,
      auroraMats: [] as THREE.ShaderMaterial[],
      jadeMats: [] as THREE.ShaderMaterial[],
      sheenMats: [] as THREE.ShaderMaterial[],
      swapBeamMat: null as THREE.ShaderMaterial | null,
      interactiveRoots: [] as { obj: THREE.Object3D; kind: 'vault' | 'card'; id: string; baseY: number }[],
      heroCardGroup: null as THREE.Object3D | null,
      spinTargets: [] as THREE.Object3D[],
      orbiters: [] as { obj: THREE.Object3D; angle: number; radius: number; y: number }[],
      camYaw: 0,
      camPitch: 0.08,
      camDist: 6.1,
      targetYaw: 0,
      targetPitch: 0.08,
      targetDist: 6.1,
      fitBase: 5.4,
      fitHalfW: 1.92,
      fitHalfH: 1.28,
      hasInitializedCam: false,
      targetLook: new THREE.Vector3(0, 0, 0),
      currentLook: new THREE.Vector3(0, 0, 0),
      flipAngle: 0,
      targetFlipAngle: 0,
      dragging: false,
      dragMoved: false,
      lastX: 0,
      lastY: 0,
      pointerNdc: new THREE.Vector2(0, 0),
      hoveredId: null as string | null,
      lastHoverKey: null as string | null,
      mode: 'wallet' as 'wallet' | 'cards' | 'vault' | 'inspect' | 'swap' | 'garage',
    };
    engineRef.current = eng;

    const emitHover = (key: string | null, info: StageHoverInfo | null) => {
      if (eng.lastHoverKey === key) return;
      eng.lastHoverKey = key;
      callbacksRef.current.onHoverInfo?.(info);
    };

    const raycaster = new THREE.Raycaster();
    const dom = renderer.domElement;

    const updatePointer = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      eng.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      eng.pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      return rect;
    };

    const onPointerDown = (e: PointerEvent) => {
      updatePointer(e);
      eng.dragging = true;
      eng.dragMoved = false;
      eng.lastX = e.clientX;
      eng.lastY = e.clientY;
      dom.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e);
      if (eng.dragging) {
        const dx = e.clientX - eng.lastX;
        const dy = e.clientY - eng.lastY;
        if (Math.hypot(dx, dy) > 2.5) eng.dragMoved = true;
        eng.lastX = e.clientX;
        eng.lastY = e.clientY;
        eng.targetYaw -= dx * 0.0075;
        eng.targetPitch += dy * 0.0062;
        if (eng.mode === 'vault' || eng.mode === 'garage') {
          eng.targetPitch = Math.max(0.14, Math.min(1.18, eng.targetPitch));
        } else if (eng.mode === 'inspect') {
          eng.targetPitch = Math.max(-1.25, Math.min(1.25, eng.targetPitch));
        } else {
          eng.targetPitch = Math.max(-0.52, Math.min(0.55, eng.targetPitch));
          eng.targetYaw = Math.max(-1.15, Math.min(1.15, eng.targetYaw));
        }
        emitHover(null, null);
        return;
      }

      // Hover raycast in vault & cards modes (reported to external footer bar — zero overlay on canvas)
      if (eng.interactiveRoots.length > 0) {
        raycaster.setFromCamera(eng.pointerNdc, eng.camera);
        let hitItem: (typeof eng.interactiveRoots)[number] | null = null;
        let bestDist = Infinity;
        for (const item of eng.interactiveRoots) {
          const hits = raycaster.intersectObject(item.obj, true);
          if (hits.length > 0 && hits[0].distance < bestDist) {
            bestDist = hits[0].distance;
            hitItem = item;
          }
        }
        if (hitItem) {
          eng.hoveredId = hitItem.id;
          dom.style.cursor = 'pointer';
          if (hitItem.kind === 'vault') {
            const cid = hitItem.id as CurrencyId;
            const def = CURRENCY_MAP[cid];
            const bal = stateRef.current.balances[cid] || 0;
            const bd = breakdownVaultHolding(cid, bal);
            emitHover(`v:${cid}:${bal}`, {
              label: `${def.name} (${cid})`,
              sub: `${formatQty(bal)} · ${bd.summary} · Click to inspect`,
            });
          } else {
            const cdef = CARD_MAP[hitItem.id as CardId];
            emitHover(`c:${cdef.id}`, {
              label: cdef.name,
              sub: hitItem.id === stateRef.current.activeCardId ? 'Drag to tilt · Double-click to flip' : 'Click to focus card',
            });
          }
        } else {
          eng.hoveredId = null;
          dom.style.cursor = 'grab';
          emitHover(null, null);
        }
      } else {
        eng.hoveredId = null;
        dom.style.cursor = 'grab';
        emitHover(null, null);
      }
    };

    const onPointerLeave = () => {
      eng.hoveredId = null;
      emitHover(null, null);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!eng.dragging) return;
      eng.dragging = false;
      dom.releasePointerCapture?.(e.pointerId);
      if (!eng.dragMoved && eng.interactiveRoots.length > 0) {
        updatePointer(e);
        raycaster.setFromCamera(eng.pointerNdc, eng.camera);
        let hitItem: (typeof eng.interactiveRoots)[number] | null = null;
        let bestDist = Infinity;
        for (const item of eng.interactiveRoots) {
          const hits = raycaster.intersectObject(item.obj, true);
          if (hits.length > 0 && hits[0].distance < bestDist) {
            bestDist = hits[0].distance;
            hitItem = item;
          }
        }
        if (hitItem) {
          if (hitItem.kind === 'vault') {
            callbacksRef.current.onSelectCurrencyFromVault(hitItem.id as CurrencyId);
          } else if (hitItem.kind === 'card') {
            const cid = hitItem.id as CardId;
            if (cid === stateRef.current.activeCardId) {
              callbacksRef.current.onToggleCardFlip();
            } else {
              callbacksRef.current.onSelectCardFromDeck(cid);
            }
          }
        }
      }
    };

    const onDoubleClick = () => {
      if (eng.mode === 'wallet' || eng.mode === 'cards') {
        callbacksRef.current.onToggleCardFlip();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (eng.mode === 'vault' || eng.mode === 'inspect' || eng.mode === 'garage') {
        e.preventDefault();
        eng.targetDist += e.deltaY * 0.004;
        if (eng.mode === 'vault') eng.targetDist = Math.max(3.6, Math.min(22.0, eng.targetDist));
        if (eng.mode === 'inspect') eng.targetDist = Math.max(1.85, Math.min(10.0, eng.targetDist));
        if (eng.mode === 'garage') eng.targetDist = Math.max(4.4, Math.min(16.0, eng.targetDist));
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('pointerleave', onPointerLeave);
    dom.addEventListener('dblclick', onDoubleClick);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth || 1);
      const h = Math.max(1, container.clientHeight || 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      // Re-fit camera automatically so 3D subject never clips when pane width/height changes
      eng.targetDist = computeFitDist(eng.fitBase, eng.fitHalfW, eng.fitHalfH, camera.fov, camera.aspect);
    });
    ro.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const t = clock.elapsedTime;
      const lerpK = 1 - Math.exp(-dt * 6.5);

      // Gentle auto-orbit in inspect/garage when user isn't dragging
      if (!eng.dragging && (eng.mode === 'garage' || eng.mode === 'inspect')) {
        eng.targetYaw += dt * (eng.mode === 'garage' ? 0.22 : 0.36);
      } else if (!eng.dragging && (eng.mode === 'wallet' || eng.mode === 'cards')) {
        // Subtle gentle spring return toward center + soft parallax hover feel
        eng.targetYaw *= Math.exp(-dt * 1.15);
        eng.targetPitch += (0.08 - eng.targetPitch) * (1 - Math.exp(-dt * 1.25));
      }

      eng.camYaw += (eng.targetYaw - eng.camYaw) * lerpK;
      eng.camPitch += (eng.targetPitch - eng.camPitch) * lerpK;
      eng.camDist += (eng.targetDist - eng.camDist) * lerpK;
      eng.currentLook.lerp(eng.targetLook, lerpK);
      eng.flipAngle += (eng.targetFlipAngle - eng.flipAngle) * lerpK;

      const hoverYaw = eng.mode === 'wallet' || eng.mode === 'cards' ? eng.pointerNdc.x * 0.14 : 0;
      const hoverPitch = eng.mode === 'wallet' || eng.mode === 'cards' ? eng.pointerNdc.y * 0.08 : 0;
      const finalYaw = eng.camYaw + hoverYaw;
      const finalPitch = Math.max(-1.35, Math.min(1.35, eng.camPitch + hoverPitch));

      const cx = eng.currentLook.x + Math.sin(finalYaw) * Math.cos(finalPitch) * eng.camDist;
      const cy = eng.currentLook.y + Math.sin(finalPitch) * eng.camDist;
      const cz = eng.currentLook.z + Math.cos(finalYaw) * Math.cos(finalPitch) * eng.camDist;
      camera.position.set(cx, cy, cz);
      camera.lookAt(eng.currentLook);

      // Update hero card flip & subtle levitation float
      if (eng.heroCardGroup) {
        eng.heroCardGroup.rotation.y = eng.flipAngle;
        const baseY = (eng.heroCardGroup.userData.baseY as number) ?? 0;
        eng.heroCardGroup.position.y = baseY + Math.sin(t * 1.55) * 0.055;
      }

      // Spin showcase coins/gems/swap pairs
      for (const s of eng.spinTargets) {
        s.rotation.y = t * ((s.userData.spinSpeed as number) ?? 0.75);
        const by = (s.userData.baseY as number) ?? 0;
        const ph = (s.userData.phase as number) ?? 0;
        s.position.y = by + Math.sin(t * 1.8 + ph) * 0.06;
      }

      // Orbit required currency tokens around Garage showcase car
      for (const orb of eng.orbiters) {
        const a = orb.angle + t * 0.55;
        orb.obj.position.set(Math.cos(a) * orb.radius, orb.y + Math.sin(t * 2.2 + orb.angle) * 0.08, Math.sin(a) * orb.radius);
        orb.obj.rotation.y = t * 1.2 + orb.angle;
      }

      // Subtle lift highlight on hovered vault station
      for (const item of eng.interactiveRoots) {
        if (item.kind === 'vault') {
          const wantY = item.id === eng.hoveredId ? item.baseY + 0.16 : item.baseY;
          item.obj.position.y += (wantY - item.obj.position.y) * lerpK;
        }
      }

      // Subtle slow studio key/rim sweep so metallic, carbon, tungsten & jade reflections glide alive
      eng.keyLight.position.set(4.2 + Math.sin(t * 0.42) * 1.4, 6.2 + Math.cos(t * 0.31) * 0.6, 5.6);
      eng.rimLight.position.set(Math.sin(t * 0.55) * 2.2, 3.6, -4.6);

      // Drive live GLSL shaders (Jade Aurora, Translucent Jade, animated AUREX card sheen)
      const activity = callbacksRef.current.getAuroraActivity();
      const auraBoost = stateRef.current.auraIntensity;
      for (const am of eng.auroraMats) {
        am.uniforms.uTime.value = t;
        am.uniforms.uActivity.value = activity;
        am.uniforms.uAuraBoost.value = auraBoost;
        am.uniforms.uTilt.value.set(eng.pointerNdc.x, eng.pointerNdc.y);
      }
      for (const jm of eng.jadeMats) {
        jm.uniforms.uTime.value = t;
        jm.uniforms.uGlow.value = auraBoost;
        jm.uniforms.uTilt.value.set(eng.pointerNdc.x, eng.pointerNdc.y);
      }
      for (const sm of eng.sheenMats) {
        sm.uniforms.uTime.value = t;
        sm.uniforms.uIntensity.value = auraBoost;
        sm.uniforms.uTilt.value.set(eng.pointerNdc.x, eng.pointerNdc.y);
      }

      if (eng.swapBeamMat) {
        eng.swapBeamMat.uniforms.uTime.value = t;
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('pointerleave', onPointerLeave);
      dom.removeEventListener('dblclick', onDoubleClick);
      dom.removeEventListener('wheel', onWheel);
      disposeObject3D(stageGroup);
      envTex.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
      engineRef.current = null;
    };
  }, []);

  // Sync card flip angle
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.targetFlipAngle = cardFlipped ? Math.PI : 0;
  }, [cardFlipped]);

  // Focus camera gently onto a specific Vault station when clicked (or reset when cleared to null)
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng || effectiveMode !== 'vault') return;
    if (!focusVaultCurrency) {
      eng.targetLook.set(0, 0.25, 0.0);
      eng.targetYaw = 0;
      eng.targetPitch = 0.58;
      eng.fitBase = 9.2;
      eng.fitHalfW = 4.95;
      eng.fitHalfH = 3.25;
      eng.targetDist = computeFitDist(eng.fitBase, eng.fitHalfW, eng.fitHalfH, eng.camera.fov, eng.camera.aspect);
      return;
    }
    const st = VAULT_STATIONS.find((s) => s.id === focusVaultCurrency);
    if (!st) return;
    eng.targetLook.set(st.x, 0.25, st.z);
    eng.targetYaw = Math.atan2(st.x, st.z + 3.8) * 0.65;
    eng.targetPitch = 0.44;
    eng.fitBase = 4.4;
    eng.fitHalfW = 1.45;
    eng.fitHalfH = 1.25;
    eng.targetDist = computeFitDist(eng.fitBase, eng.fitHalfW, eng.fitHalfH, eng.camera.fov, eng.camera.aspect);
  }, [focusVaultCurrency, effectiveMode]);

  // Rebuild dynamic 3D stage contents whenever mode, active card/finish, vault balances, swap pair, or garage selection changes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;

    disposeObject3D(eng.stageGroup);
    eng.stageGroup.clear();
    eng.auroraMats = [];
    eng.jadeMats = [];
    eng.sheenMats = [];
    eng.swapBeamMat = null;
    eng.interactiveRoots = [];
    eng.heroCardGroup = null;
    eng.spinTargets = [];
    eng.orbiters = [];
    eng.mode = effectiveMode;
    eng.lastHoverKey = null;
    callbacksRef.current.onHoverInfo?.(null);

    const setFit = (base: number, halfW: number, halfH: number) => {
      eng.fitBase = base;
      eng.fitHalfW = halfW;
      eng.fitHalfH = halfH;
      eng.targetDist = computeFitDist(base, halfW, halfH, eng.camera.fov, eng.camera.aspect);
      if (!eng.hasInitializedCam) {
        eng.camDist = eng.targetDist;
        eng.hasInitializedCam = true;
      }
    };

    if (effectiveMode === 'wallet' || effectiveMode === 'cards') {
      const def = activeCardDef;
      const rt = activeCard;
      const finishOpt = getCardFinish(def, rt.finish);

      // Accent rim/under-light color (pure #000000 background preserved — no backdrop glow disc)
      const accentHex =
        rt.finish === 'ember-glass'
          ? 0xff7620
          : rt.finish === 'jade-aurora' || rt.finish === 'jade-stone'
            ? 0x10e88a
            : rt.finish === 'aurum-gold' || rt.finish === 'metal-gold'
              ? 0xe5b94c
              : rt.finish === 'metal-rose'
                ? 0xd9967e
                : rt.finish === 'tungsten-brushed' || rt.finish === 'tungsten-dlc'
                  ? 0xcbd5e1
                  : rt.finish === 'metal-silver' || rt.finish === 'apex-monolith'
                    ? 0xe2e8f0
                    : 0x94a3b8;
      eng.accentLight.color.setHex(accentHex);
      eng.accentLight.intensity = (rt.finish === 'ember-glass' ? 9.5 : 6.8) * state.auraIntensity;

      // Build hero card (with twin pair for Aurum Vertical)
      const heroPivot = new THREE.Group();
      const built = buildCard3D(def, rt.finish, { revealed: rt.revealed, frozen: rt.frozen });
      if (built.auroraMaterial) eng.auroraMats.push(built.auroraMaterial);
      if (built.sheenMaterial) eng.sheenMats.push(built.sheenMaterial);

      if (def.id === 'aurum-vertical') {
        built.group.position.set(-0.62, 0.25, 0.14);
        built.group.rotation.y = 0.22;
        heroPivot.add(built.group);

        const altFinish = rt.finish === 'aurum-gold' ? 'aurum-carbon' : 'aurum-gold';
        const twin = buildCard3D(def, altFinish, { revealed: false, frozen: rt.frozen });
        if (twin.sheenMaterial) eng.sheenMats.push(twin.sheenMaterial);
        twin.group.position.set(0.88, 0.08, -0.32);
        twin.group.rotation.y = -0.24;
        twin.group.scale.setScalar(0.92);
        heroPivot.add(twin.group);

        const ped = buildStonePedestal();
        ped.position.set(0.1, -1.78, -0.08);
        eng.stageGroup.add(ped);

        heroPivot.userData.baseY = 0.12;
        setFit(effectiveMode === 'cards' ? 7.6 : 6.9, effectiveMode === 'cards' ? 3.25 : 2.38, 2.25);
        eng.targetLook.set(0, -0.08, 0);
      } else if (def.id === 'obsidian-apex') {
        built.group.rotation.z = -0.14;
        heroPivot.add(built.group);
        const peaks = buildTwinMonoliths();
        peaks.position.set(0, -0.32, -0.1);
        eng.stageGroup.add(peaks);
        heroPivot.userData.baseY = 0.14;
        setFit(effectiveMode === 'cards' ? 7.0 : 6.2, effectiveMode === 'cards' ? 3.25 : 2.45, 1.65);
        eng.targetLook.set(0, 0, 0);
      } else {
        heroPivot.add(built.group);
        heroPivot.userData.baseY = 0.06;
        setFit(effectiveMode === 'cards' ? 6.6 : 5.4, effectiveMode === 'cards' ? 3.15 : 1.92, effectiveMode === 'cards' ? 1.55 : 1.28);
        eng.targetLook.set(0, 0.04, 0);
      }

      heroPivot.position.y = heroPivot.userData.baseY;
      eng.stageGroup.add(heroPivot);
      eng.heroCardGroup = heroPivot;
      eng.interactiveRoots.push({ obj: built.group, kind: 'card', id: def.id, baseY: 0 });

      // In 'cards' tab, display the 4 immediate neighboring cards in a clean recessed arc
      if (effectiveMode === 'cards') {
        const n = CARDS.length;
        const activeIdx = CARDS.findIndex((c) => c.id === def.id);
        CARDS.forEach((cdef, idx) => {
          if (cdef.id === def.id) return;
          let rel = idx - activeIdx;
          if (rel > Math.floor(n / 2)) rel -= n;
          if (rel < -Math.floor((n - 1) / 2)) rel += n;
          if (Math.abs(rel) > 2) return;
          const crt = state.cards[cdef.id];
          const sideBuilt = buildCard3D(cdef, crt.finish, { revealed: false, frozen: crt.frozen });
          if (sideBuilt.auroraMaterial) eng.auroraMats.push(sideBuilt.auroraMaterial);
          const wrap = new THREE.Group();
          wrap.add(sideBuilt.group);
          const scale = Math.abs(rel) === 1 ? 0.54 : 0.4;
          const x = rel * (Math.abs(rel) === 1 ? 3.15 : 2.55) + (rel > 0 ? 0.18 : -0.18);
          const z = -1.65 - Math.abs(rel) * 0.95;
          const y = -0.32 - Math.abs(rel) * 0.14;
          wrap.scale.setScalar(cdef.orientation === 'portrait' ? scale * 0.78 : scale);
          wrap.position.set(x, y, z);
          wrap.rotation.y = -rel * 0.36;
          eng.stageGroup.add(wrap);
          eng.interactiveRoots.push({ obj: wrap, kind: 'card', id: cdef.id, baseY: y });
        });
      }

      void finishOpt;
      eng.targetYaw = 0;
      eng.targetPitch = 0.08;
    } else if (effectiveMode === 'vault') {
      eng.accentLight.color.setHex(0xf5c85c);
      eng.accentLight.intensity = 7.5 * state.auraIntensity;

      // Stepped matte-obsidian oval vault plinth with concentric brass & steel inlay rings
      const table = new THREE.Mesh(
        new THREE.CylinderGeometry(4.55, 4.78, 0.36, 72),
        new THREE.MeshPhysicalMaterial({ color: 0x0d0e12, metalness: 0.38, roughness: 0.42, clearcoat: 0.28 })
      );
      table.position.y = -0.18;
      table.scale.set(1.06, 1, 0.78);
      eng.stageGroup.add(table);

      const outerRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.42, 0.022, 10, 84),
        new THREE.MeshPhysicalMaterial({ color: 0xd9a834, metalness: 0.94, roughness: 0.2 })
      );
      outerRing.rotation.x = Math.PI / 2;
      outerRing.scale.set(1.06, 0.78, 1);
      outerRing.position.y = 0.01;
      eng.stageGroup.add(outerRing);

      const innerRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.85, 0.012, 8, 72),
        new THREE.MeshPhysicalMaterial({ color: 0x3f434e, metalness: 0.85, roughness: 0.3 })
      );
      innerRing.rotation.x = Math.PI / 2;
      innerRing.scale.set(1.06, 0.78, 1);
      innerRing.position.y = 0.008;
      eng.stageGroup.add(innerRing);

      // Populate all 11 currency stations directly from live balances!
      for (const st of VAULT_STATIONS) {
        const def = CURRENCY_MAP[st.id];
        const qty = state.balances[st.id] || 0;
        const bd = breakdownVaultHolding(st.id, qty);

        const station = new THREE.Group();
        station.position.set(st.x, 0, st.z);

        // Recessed velvet-black station disc pad + subtle colored rim indicator
        const padR = st.id === 'PXC' || st.id === 'GDM' ? 0.82 : st.id === 'JDC' || st.id === 'JDX' ? 0.68 : 0.58;
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(padR, padR + 0.04, 0.04, 36),
          new THREE.MeshPhysicalMaterial({ color: 0x15171d, roughness: 0.82, metalness: 0.15 })
        );
        pad.position.y = 0.02;
        station.add(pad);

        const padRim = new THREE.Mesh(
          new THREE.TorusGeometry(padR, 0.011, 8, 40),
          new THREE.MeshBasicMaterial({
            color: qty > 0 ? new THREE.Color(def.color) : 0x2c2f38,
            transparent: true,
            opacity: qty > 0 ? 0.62 : 0.25,
          })
        );
        padRim.rotation.x = Math.PI / 2;
        padRim.position.y = 0.042;
        station.add(padRim);

        // Standing vertical Foil Bars / Notes (Ref #4!) for bundled multiples
        const visBars = Math.min(5, bd.bars);
        for (let b = 0; b < visBars; b++) {
          const bar = buildCurrencyPiece(st.id, true, st.id === 'GDM' ? 0.92 : 0.72);
          const bx = (b - (visBars - 1) / 2) * 0.42;
          const bz = -0.18 + Math.abs(b - (visBars - 1) / 2) * 0.06;
          bar.position.set(bx, st.id === 'GDM' ? 0.68 : 0.54, bz);
          bar.rotation.y = (b - (visBars - 1) / 2) * 0.16;
          bar.rotation.x = -0.12;
          station.add(bar);
        }

        // Loose coins / hex tokens / gems
        if (st.id === 'PXC' || st.id === 'JDC') {
          const isJade = st.id === 'JDC';
          const visCoins = Math.min(isJade ? 10 : 24, bd.coins);
          const cols: [number, number][] = isJade ? [[-0.22, -0.06], [0.22, -0.04]] : [[-0.36, 0.02], [0.06, -0.12], [0.42, 0.08]];
          for (let i = 0; i < visCoins; i++) {
            const ci = i % cols.length;
            const row = Math.floor(i / cols.length);
            const coin = buildCurrencyPiece(st.id, false, isJade ? 0.76 : 0.66);
            coin.position.set(cols[ci][0], 0.075 + row * (isJade ? 0.082 : 0.058), cols[ci][1]);
            coin.rotation.y = i * 0.37;
            station.add(coin);
          }
          if (bd.coins > 0) {
            const hero = buildCurrencyPiece(st.id, false, isJade ? 0.88 : 0.76);
            hero.position.set(0.0, isJade ? 0.42 : 0.35, 0.34);
            hero.rotation.set(Math.PI * 0.4, isJade ? 0.16 : 0.2, 0);
            station.add(hero);
          }
        } else if (def.unitForm === 'token') {
          const isHexJade = st.id === 'JDX';
          const vis = Math.min(isHexJade ? 6 : 12, bd.tokens);
          const ox = visBars > 0 ? 0.28 : isHexJade ? -0.14 : 0;
          const oz = visBars > 0 ? 0.22 : isHexJade ? -0.1 : 0;
          for (let i = 0; i < vis; i++) {
            const tok = buildCurrencyPiece(st.id, false, isHexJade ? 0.78 : 0.74);
            tok.position.set(ox, 0.078 + i * (isHexJade ? 0.092 : 0.072), oz);
            tok.rotation.y = isHexJade ? 0.22 : Math.sin(i * 1.9 + st.x) * 0.14;
            station.add(tok);
          }
          if (isHexJade && bd.tokens > 0) {
            const hero = buildCurrencyPiece('JDX', false, 0.92);
            hero.position.set(0.18, 0.5, 0.28);
            hero.rotation.set(Math.PI * 0.44, -0.22, 0);
            station.add(hero);
          }
        } else if (def.unitForm === 'coin') {
          // Proof gold/platinum or Opal Prism coins
          const vis = Math.min(8, bd.coins);
          const oz = visBars > 0 ? 0.34 : 0;
          for (let i = 0; i < vis; i++) {
            const coin = buildCurrencyPiece(st.id, false, st.id === 'OPL' ? 0.88 : 0.78);
            if (st.id === 'OPL' && i === vis - 1) {
              // Stand the hero Opal Prism coin upright so all 8 inset green gems & rainbow face gleam!
              coin.position.set((i - (vis - 1) / 2) * 0.35, 0.48, 0.12);
              coin.rotation.set(Math.PI * 0.42, 0.22, 0);
            } else {
              coin.position.set(visBars > 0 ? 0.0 : (i % 2 === 0 ? -0.1 : 0.14), 0.08 + i * 0.074, oz);
              coin.rotation.y = i * 0.5;
            }
            station.add(coin);
          }
        } else {
          // Faceted precious gemstone cluster
          const vis = Math.min(7, bd.gems);
          for (let i = 0; i < vis; i++) {
            const gem = buildCurrencyPiece(st.id, false, i === 0 ? 0.78 : 0.58);
            if (i === 0) {
              gem.position.set(0, 0.34, 0);
              gem.rotation.set(0.18, 0.4, 0.08);
            } else {
              const a = ((i - 1) / Math.max(1, vis - 1)) * Math.PI * 2 + 0.4;
              gem.position.set(Math.cos(a) * 0.36, 0.24, Math.sin(a) * 0.36);
              gem.rotation.set(0.28, a, -0.18);
            }
            station.add(gem);
          }
        }

        // Invisible generous raycast hit cylinder so clicking any station feels effortless
        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(padR * 1.05, padR * 1.05, 1.4, 16),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitMesh.position.y = 0.7;
        station.add(hitMesh);

        eng.stageGroup.add(station);
        eng.interactiveRoots.push({ obj: station, kind: 'vault', id: st.id, baseY: 0 });
      }

      if (!focusVaultCurrency && prevModeRef.current !== 'vault') {
        eng.targetLook.set(0, 0.25, 0.0);
        eng.targetYaw = 0;
        eng.targetPitch = 0.58;
        setFit(9.2, 4.95, 3.25);
      }
    } else if (effectiveMode === 'inspect' && inspectCurrency) {
      const def = CURRENCY_MAP[inspectCurrency];
      const showBar = inspectAsBar && Boolean(def.barBundleSize);
      const col = new THREE.Color(def.color);
      eng.accentLight.color.copy(col);
      eng.accentLight.intensity = 8.5 * state.auraIntensity;

      const scale = showBar ? 1.55 : inspectCurrency === 'JDX' ? 2.45 : inspectCurrency === 'JDC' ? 2.45 : 2.3;
      const piece = buildCurrencyPiece(inspectCurrency, showBar, scale);
      if (!showBar && (def.unitForm === 'coin' || def.unitForm === 'token')) {
        piece.rotation.x = inspectCurrency === 'JDX' ? Math.PI * 0.48 : Math.PI * 0.44;
      } else if (showBar) {
        piece.rotation.x = -0.06;
      } else {
        piece.rotation.x = 0.22;
      }
      const pivot = new THREE.Group();
      pivot.add(piece);
      pivot.userData.baseY = 0.04;
      pivot.userData.spinSpeed = 0.38;
      eng.stageGroup.add(pivot);
      eng.spinTargets.push(pivot);

      eng.targetLook.set(0, 0, 0);
      eng.targetYaw = 0.18;
      eng.targetPitch = 0.1;
      setFit(showBar ? 4.35 : 4.0, showBar ? 0.95 : 1.25, showBar ? 1.42 : 1.42);
    } else if (effectiveMode === 'swap') {
      const fromDef = CURRENCY_MAP[swapFrom];
      const toDef = CURRENCY_MAP[swapTo];
      const cA = new THREE.Color(fromDef.color);
      const cB = new THREE.Color(toDef.color);
      eng.accentLight.color.copy(cA);
      eng.accentLight.intensity = 7.5 * state.auraIntensity;

      const leftPiece = buildCurrencyPiece(swapFrom, swapFrom === 'GDM', swapFrom === 'GDM' ? 0.95 : 1.72);
      if (swapFrom !== 'GDM' && fromDef.unitForm !== 'gem') leftPiece.rotation.x = Math.PI * 0.44;
      const leftPivot = new THREE.Group();
      leftPivot.add(leftPiece);
      leftPivot.position.set(-1.68, 0.08, 0);
      leftPivot.userData = { baseY: 0.08, spinSpeed: 0.68, phase: 0 };
      eng.stageGroup.add(leftPivot);
      eng.spinTargets.push(leftPivot);

      const rightPiece = buildCurrencyPiece(swapTo, swapTo === 'GDM', swapTo === 'GDM' ? 0.95 : 1.72);
      if (swapTo !== 'GDM' && toDef.unitForm !== 'gem') rightPiece.rotation.x = Math.PI * 0.44;
      const rightPivot = new THREE.Group();
      rightPivot.add(rightPiece);
      rightPivot.position.set(1.68, 0.08, 0);
      rightPivot.userData = { baseY: 0.08, spinSpeed: -0.68, phase: 1.8 };
      eng.stageGroup.add(rightPivot);
      eng.spinTargets.push(rightPivot);

      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-1.35, 0.15, 0),
        new THREE.Vector3(0, 1.05, 0.25),
        new THREE.Vector3(1.35, 0.15, 0)
      );
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.032, 8, false);
      const beamMat = createSwapBeamMaterial(cA.getHex(), cB.getHex());
      eng.swapBeamMat = beamMat;
      eng.stageGroup.add(new THREE.Mesh(tubeGeo, beamMat));

      eng.targetLook.set(0, 0.08, 0);
      eng.targetYaw = 0;
      eng.targetPitch = 0.12;
      setFit(5.85, 2.75, 1.45);
    } else if (effectiveMode === 'garage') {
      const car = GARAGE_CARS.find((c) => c.id === state.previewCarId) || GARAGE_CARS[0];
      const skin = state.previewSkinId
        ? GARAGE_SKINS.find((s) => s.id === state.previewSkinId) || null
        : null;

      const accent = new THREE.Color(skin ? skin.accentColor : car.accentColor);
      eng.accentLight.color.copy(accent);
      eng.accentLight.intensity = 8.5 * state.auraIntensity;

      const carGroup = buildGarageCar(car, skin);
      eng.stageGroup.add(carGroup);

      const recipeEntries = Object.entries(skin && !state.ownedSkins.includes(skin.id) ? skin.price : car.price).filter(
        ([, v]) => (v ?? 0) > 0
      );
      recipeEntries.forEach(([k], i) => {
        const cid = k as CurrencyId;
        const p = buildCurrencyPiece(cid, false, 0.62);
        if (CURRENCY_MAP[cid].unitForm !== 'gem') p.rotation.x = Math.PI * 0.42;
        eng.stageGroup.add(p);
        eng.orbiters.push({
          obj: p,
          angle: (i / Math.max(1, recipeEntries.length)) * Math.PI * 2,
          radius: 2.95,
          y: 0.95 + (i % 2) * 0.28,
        });
      });

      if (prevModeRef.current !== 'garage') {
        eng.targetLook.set(0, 0.52, 0);
        eng.targetYaw = 0.58;
        eng.targetPitch = 0.32;
        setFit(7.4, 3.05, 1.85);
      }
    }

    // Collect all translucent jade ShaderMaterials in the current stage for live animation
    const seenJade = new Set<THREE.ShaderMaterial>();
    eng.stageGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.ShaderMaterial && m.userData?.isJadeShader && !seenJade.has(m)) {
            seenJade.add(m);
            eng.jadeMats.push(m);
          }
        }
      }
    });

    prevModeRef.current = effectiveMode;
    void CURRENCIES;
  }, [
    effectiveMode,
    activeCardDef,
    activeCard.finish,
    activeCard.revealed,
    activeCard.frozen,
    state.balances,
    state.auraIntensity,
    state.previewCarId,
    state.previewSkinId,
    state.ownedSkins,
    state.cards,
    inspectCurrency,
    inspectAsBar,
    swapFrom,
    swapTo,
    focusVaultCurrency,
  ]);

  if (webglError) {
    return (
      <div className="stage-fallback">
        <div className="stage-fallback-badge">3D Preview</div>
        <p>{webglError}</p>
      </div>
    );
  }

  return <div className="wallet-stage-root" ref={mountRef} />;
};

import * as THREE from 'three';
import type { CardDef, CardFinishId } from '../data/cards';
import type { GarageCar, GarageSkin } from '../data/catalog';
import { CURRENCY_MAP, type CurrencyId } from '../data/currencies';
import {
  createCardSheenMaterial,
  createJadeAuroraMaterial,
  createTranslucentJadeMaterial,
} from './shaders';
import {
  SCI_FI_HEX_NORM,
  getCardBackTexture,
  getCardFrontTextures,
  getConicalAnisotropyMap,
  getConicalBrushBump,
  getEmvChipTexture,
  getFoilBarTextures,
  getHexJadeDetailMap,
  getHexTokenTextures,
  getHorizontalBrushBump,
  getJadeCoinDetailMap,
  getPrismCoinTextures,
  getProofCoinTextures,
  getReedingBump,
  getSquareCoinTextures,
} from './textures';

/** Helper: centered rounded rectangle 2D shape. */
function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  const cr = Math.min(r, w / 2, h / 2);
  s.moveTo(x + cr, y);
  s.lineTo(x + w - cr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + cr);
  s.lineTo(x + w, y + h - cr);
  s.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
  s.lineTo(x + cr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - cr);
  s.lineTo(x, y + cr);
  s.quadraticCurveTo(x, y, x + cr, y);
  return s;
}

/** Normalize raw ShapeGeometry coordinates into [0..1] UVs spanning [-w/2..w/2] x [-h/2..h/2]. */
function normalizePlanarUVs(geo: THREE.BufferGeometry, w: number, h: number) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / w + 0.5;
    uv[i * 2 + 1] = pos.getY(i) / h + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Helper: elongated rounded-corner hexagon shape for Ref #5 hex tokens. */
function makeElongatedHexShape(rx: number, ry: number, bevel = 0.045): THREE.Shape {
  const raw: [number, number][] = [
    [-rx * 0.54, -ry],
    [rx * 0.54, -ry],
    [rx, 0],
    [rx * 0.54, ry],
    [-rx * 0.54, ry],
    [-rx, 0],
  ];
  const s = new THREE.Shape();
  const n = raw.length;
  for (let i = 0; i < n; i++) {
    const prev = raw[(i + n - 1) % n];
    const curr = raw[i];
    const next = raw[(i + 1) % n];
    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l2 = Math.hypot(v2x, v2y) || 1;
    const p1x = curr[0] + (v1x / l1) * bevel;
    const p1y = curr[1] + (v1y / l1) * bevel;
    const p2x = curr[0] + (v2x / l2) * bevel;
    const p2y = curr[1] + (v2y / l2) * bevel;
    if (i === 0) s.moveTo(p1x, p1y);
    else s.lineTo(p1x, p1y);
    s.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  s.closePath();
  return s;
}

export interface BuiltCardHandle {
  group: THREE.Group;
  auroraMaterial?: THREE.ShaderMaterial;
  sheenMaterial?: THREE.ShaderMaterial;
}

/**
 * Builds a physical ISO-7810-proportioned 3D metal/composite/jade payment card with beveled edge core,
 * PBR front/back plates, raised sculpted EMV contact chip, optional translucent jade / live aurora,
 * and animated AUREX specular sheen sweep.
 */
export function buildCard3D(
  card: CardDef,
  finish: CardFinishId,
  opts: { revealed?: boolean; frozen?: boolean } = {}
): BuiltCardHandle {
  const group = new THREE.Group();
  const isPortrait = card.orientation === 'portrait';
  const W = isPortrait ? 2.12 : 3.37;
  const H = isPortrait ? 3.37 : 2.12;
  const R = 0.16;
  const isTungsten = finish === 'tungsten-brushed' || finish === 'tungsten-dlc';
  const isCarbon = finish === 'carbon-weave' || finish === 'carbon-forge';
  const isJadeStone = finish === 'jade-stone';
  const depth = isTungsten ? 0.056 : isJadeStone ? 0.048 : 0.044;
  const bevelSize = isTungsten ? 0.015 : 0.012;
  const bevelThickness = isTungsten ? 0.014 : 0.012;

  const revealed = Boolean(opts.revealed);
  const frozen = Boolean(opts.frozen);

  // Edge metallic core color (crisp metallic rim ensures dark cards read cleanly on pure #000)
  const edgeColor =
    finish === 'apex-monolith'
      ? 0xe8edf5
      : finish === 'tungsten-brushed'
        ? 0xcbd2dc
        : finish === 'tungsten-dlc'
          ? 0x7c8594
          : finish === 'stealth-matte'
            ? 0x8c95a3
            : isCarbon
              ? 0x677282
              : finish === 'aurum-gold'
                ? 0xe5b94c
                : finish === 'metal-gold'
                  ? 0xdcc476
                  : finish === 'metal-silver'
                    ? 0xd4dae2
                    : finish === 'metal-rose'
                      ? 0xd7a38e
                      : finish === 'ember-glass'
                        ? 0xa84c1a
                        : finish === 'jade-aurora'
                          ? 0x16a36e
                          : 0x454a54;

  const coreShape = makeRoundedRectShape(W - bevelSize * 2, H - bevelSize * 2, R);
  const coreGeo = new THREE.ExtrudeGeometry(coreShape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: isJadeStone ? 4 : 3,
    curveSegments: 16,
  });
  coreGeo.translate(0, 0, -depth / 2);

  let coreMat: THREE.Material;
  if (isJadeStone) {
    const jm = createTranslucentJadeMaterial({
      isEdge: true,
      veinScale: 1.7,
      edgeBoost: 1.35,
      roughness: 0.1,
      frozen,
    });
    jm.userData.isJadeShader = true;
    coreMat = jm;
  } else {
    coreMat = new THREE.MeshPhysicalMaterial({
      color: edgeColor,
      metalness:
        finish === 'apex-monolith' ||
        finish.startsWith('metal-') ||
        finish === 'aurum-gold' ||
        isTungsten ||
        finish === 'stealth-matte'
          ? 0.95
          : 0.82,
      roughness: finish === 'apex-monolith' || finish === 'tungsten-brushed' ? 0.15 : 0.25,
      clearcoat: 0.42,
    });
  }
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  group.add(coreMesh);

  const halfZ = depth / 2 + bevelThickness + 0.002;
  const plateShape = makeRoundedRectShape(W - 0.018, H - 0.018, R - 0.008);
  const frontGeo = new THREE.ShapeGeometry(plateShape, 18);
  normalizePlanarUVs(frontGeo, W - 0.018, H - 0.018);

  let auroraMaterial: THREE.ShaderMaterial | undefined;

  if (finish === 'jade-aurora' || isJadeStone) {
    if (isJadeStone) {
      // Solid translucent polished imperial jade card face (mottled nephrite/jadeite + SSS glow)
      const jadeFrontMat = createTranslucentJadeMaterial({
        veinScale: 1.55,
        edgeBoost: 1.18,
        roughness: 0.11,
        frozen,
      });
      jadeFrontMat.userData.isJadeShader = true;
      const jadeMesh = new THREE.Mesh(frontGeo, jadeFrontMat);
      jadeMesh.position.z = halfZ;
      group.add(jadeMesh);
    } else {
      // Live glowing GLSL aurora slab
      auroraMaterial = createJadeAuroraMaterial();
      auroraMaterial.uniforms.uFrozen.value = frozen ? 1 : 0;
      const auroraMesh = new THREE.Mesh(frontGeo, auroraMaterial);
      auroraMesh.position.z = halfZ;
      group.add(auroraMesh);
    }

    // Wet-polished clearcoat glass sheen over the jade/aurora slab
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: isJadeStone ? 0.1 : 0.08,
      metalness: 0.08,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      depthWrite: false,
    });
    const glassMesh = new THREE.Mesh(frontGeo.clone(), glassMat);
    glassMesh.position.z = halfZ + 0.0012;
    glassMesh.renderOrder = 1;
    group.add(glassMesh);

    // Razor-sharp transparent lettering overlay ("AUREX", label, digits, rings)
    const hudTex = getCardFrontTextures(card, finish, revealed);
    const hudMat = new THREE.MeshBasicMaterial({
      map: hudTex.map,
      transparent: true,
      depthWrite: false,
    });
    const hudMesh = new THREE.Mesh(frontGeo.clone(), hudMat);
    hudMesh.position.z = halfZ + 0.0024;
    hudMesh.renderOrder = 2;
    group.add(hudMesh);
  } else {
    const tex = getCardFrontTextures(card, finish, revealed);
    const isSpunMetal = finish.startsWith('metal-');
    const isAurumGold = finish === 'aurum-gold';
    const isApex = finish === 'apex-monolith';
    const isStealth = finish === 'stealth-matte';

    const frontMat = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      roughnessMap: tex.roughnessMap,
      bumpMap: tex.bumpMap,
      bumpScale: isCarbon
        ? finish === 'carbon-weave' ? 0.011 : 0.008
        : isTungsten
          ? 0.007
          : isSpunMetal
            ? 0.004
            : isStealth
              ? 0.0028
              : isApex
                ? 0.01
                : 0.003,
      metalness: isSpunMetal || isTungsten
        ? 0.94
        : isAurumGold
          ? 0.92
          : isApex
            ? 0.65
            : isCarbon
              ? 0.44
              : isStealth
                ? 0.36
                : 0.35,
      roughness: isSpunMetal
        ? 0.28
        : isTungsten
          ? finish === 'tungsten-dlc' ? 0.3 : 0.24
          : isAurumGold
            ? 0.32
            : isCarbon
              ? 0.42
              : isStealth
                ? 0.68
                : isApex
                  ? 0.35
                  : 0.65,
      clearcoat: isCarbon
        ? 1.0
        : isApex
          ? 0.95
          : finish === 'ember-glass'
            ? 0.85
            : isSpunMetal
              ? 0.25
              : isTungsten
                ? 0.2
                : 0.14,
      clearcoatRoughness: isCarbon ? 0.05 : isApex ? 0.06 : isStealth ? 0.32 : 0.14,
      color: frozen ? 0xa5d8ff : 0xffffff,
    });

    if (isSpunMetal) {
      frontMat.anisotropy = 0.95;
      frontMat.anisotropyMap = getConicalAnisotropyMap();
      frontMat.bumpMap = getConicalBrushBump();
    } else if (isAurumGold || finish === 'aurum-carbon' || isTungsten) {
      frontMat.anisotropy = isTungsten ? 0.82 : isAurumGold ? 0.65 : 0.2;
      frontMat.bumpMap = getHorizontalBrushBump();
    } else if (isCarbon && finish === 'carbon-weave') {
      frontMat.anisotropy = 0.35;
    }

    const frontMesh = new THREE.Mesh(frontGeo, frontMat);
    frontMesh.position.z = halfZ;
    group.add(frontMesh);
  }

  // Animated AUREX metallic specular sheen sweep on front plate
  const sheenTint =
    isJadeStone || finish === 'jade-aurora'
      ? 0x7ef5c4
      : finish === 'aurum-gold' || finish === 'metal-gold'
        ? 0xf7df94
        : finish === 'metal-rose'
          ? 0xf2c2b0
          : finish === 'ember-glass'
            ? 0xffa654
            : 0xe6eef8;
  const sheenMaterial = createCardSheenMaterial(sheenTint, isPortrait);
  const sheenMesh = new THREE.Mesh(frontGeo.clone(), sheenMaterial);
  sheenMesh.position.z = halfZ + 0.0034;
  sheenMesh.renderOrder = 3;
  group.add(sheenMesh);

  // Back plate (magstripe + CVV + rights + hologram)
  const backGeo = new THREE.ShapeGeometry(plateShape, 18);
  normalizePlanarUVs(backGeo, W - 0.018, H - 0.018);
  backGeo.rotateY(Math.PI);
  const backTex = getCardBackTexture(card, finish, revealed);
  if (isJadeStone) {
    const jadeBackMat = createTranslucentJadeMaterial({
      veinScale: 1.55,
      edgeBoost: 1.15,
      roughness: 0.12,
      frozen,
    });
    jadeBackMat.userData.isJadeShader = true;
    const jadeBack = new THREE.Mesh(backGeo, jadeBackMat);
    jadeBack.position.z = -halfZ;
    group.add(jadeBack);

    const hudBackMat = new THREE.MeshBasicMaterial({
      map: backTex,
      transparent: true,
      depthWrite: false,
    });
    const hudBack = new THREE.Mesh(backGeo.clone(), hudBackMat);
    hudBack.position.z = -halfZ - 0.0018;
    hudBack.renderOrder = 2;
    group.add(hudBack);
  } else {
    const backMat = new THREE.MeshPhysicalMaterial({
      map: backTex,
      metalness: finish.startsWith('metal-') || finish === 'aurum-gold' || isTungsten ? 0.72 : 0.34,
      roughness: 0.44,
      clearcoat: isCarbon ? 0.75 : 0.25,
      color: frozen ? 0xa5d8ff : 0xffffff,
    });
    const backMesh = new THREE.Mesh(backGeo, backMat);
    backMesh.position.z = -halfZ;
    group.add(backMesh);
  }

  // Raised sculpted 3D metallic EMV chip
  const showChip =
    finish === 'stealth-matte' ||
    finish === 'jade-aurora' ||
    isJadeStone ||
    isCarbon ||
    isTungsten ||
    finish === 'aurum-gold' ||
    finish === 'aurum-carbon';
  if (showChip) {
    const isGoldChip = isJadeStone || finish === 'aurum-gold' || finish === 'aurum-carbon';
    const cw = 0.42;
    const ch = 0.32;
    const chipGeo = new THREE.BoxGeometry(cw, ch, 0.012);
    const chipMat = new THREE.MeshPhysicalMaterial({
      map: getEmvChipTexture(isGoldChip),
      metalness: 0.94,
      roughness: 0.24,
      clearcoat: 0.3,
    });
    const chip = new THREE.Mesh(chipGeo, chipMat);
    if (isPortrait) {
      chip.position.set(0, 0.18, halfZ + 0.008);
    } else {
      chip.position.set(-1.14, 0.11, halfZ + 0.008);
    }
    group.add(chip);
  }

  // Subtle frozen-ice border glow rim when card is frozen
  if (frozen) {
    const frostRingMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.22,
      wireframe: false,
    });
    const frost = new THREE.Mesh(frontGeo.clone(), frostRingMat);
    frost.position.z = halfZ + 0.005;
    group.add(frost);
  }

  return { group, auroraMaterial, sheenMaterial };
}

/**
 * Ref #3: Antique brass/gold square-hole Pixel Coin (real see-through square bore!).
 */
export function buildSquareHoleCoin(radius = 0.42, thickness = 0.085): THREE.Group {
  const g = new THREE.Group();
  const holeHalf = radius * 0.305;

  const coinShape = new THREE.Shape();
  coinShape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.moveTo(-holeHalf, -holeHalf);
  hole.lineTo(holeHalf, -holeHalf);
  hole.lineTo(holeHalf, holeHalf);
  hole.lineTo(-holeHalf, holeHalf);
  hole.closePath();
  coinShape.holes.push(hole);

  const bev = thickness * 0.18;
  const extrudeDepth = Math.max(0.01, thickness - bev * 2);
  const bodyGeo = new THREE.ExtrudeGeometry(coinShape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev * 0.8,
    bevelSegments: 2,
    curveSegments: 40,
  });
  bodyGeo.translate(0, 0, -extrudeDepth / 2);

  const rimMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9b55c,
    metalness: 0.9,
    roughness: 0.32,
  });
  const body = new THREE.Mesh(bodyGeo, rimMat);
  body.rotation.x = -Math.PI / 2;
  g.add(body);

  // Obverse & reverse textured plates with matching square hole
  const fTex = getSquareCoinTextures('front');
  const bTex = getSquareCoinTextures('back');
  const faceGeoF = new THREE.ShapeGeometry(coinShape, 40);
  normalizePlanarUVs(faceGeoF, radius * 2, radius * 2);
  const faceGeoB = faceGeoF.clone();
  faceGeoB.rotateY(Math.PI);

  const makeFaceMat = (t: ReturnType<typeof getSquareCoinTextures>) =>
    new THREE.MeshPhysicalMaterial({
      map: t.map,
      bumpMap: t.bumpMap,
      bumpScale: 0.018,
      roughnessMap: t.roughnessMap,
      metalness: 0.88,
      roughness: 0.42,
    });

  const top = new THREE.Mesh(faceGeoF, makeFaceMat(fTex));
  top.rotation.x = -Math.PI / 2;
  top.position.y = thickness / 2 + 0.002;
  g.add(top);

  const bot = new THREE.Mesh(faceGeoB, makeFaceMat(bTex));
  bot.rotation.x = -Math.PI / 2;
  bot.position.y = -thickness / 2 - 0.002;
  g.add(bot);

  return g;
}

/**
 * Ref #7: Precision-milled 24K Gold Mint & Platinum Mint proof bullion coin.
 */
export function buildProofCoin(variant: 'gold' | 'platinum', radius = 0.48, thickness = 0.092): THREE.Group {
  const g = new THREE.Group();
  const isGold = variant === 'gold';
  const tex = getProofCoinTextures(variant);

  // Reeded cylindrical rim
  const cylGeo = new THREE.CylinderGeometry(radius, radius, thickness, 64, 1, true);
  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: isGold ? 0xf2c95c : 0xe5e9f0,
    metalness: 0.96,
    roughness: 0.22,
    bumpMap: getReedingBump(),
    bumpScale: 0.022,
  });
  g.add(new THREE.Mesh(cylGeo, edgeMat));

  // Stepped bevel torus rims top & bottom
  const torusGeo = new THREE.TorusGeometry(radius - 0.016, 0.018, 10, 64);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: isGold ? 0xffe082 : 0xffffff,
    metalness: 0.98,
    roughness: 0.1,
  });
  const tTop = new THREE.Mesh(torusGeo, rimMat);
  tTop.rotation.x = Math.PI / 2;
  tTop.position.y = thickness / 2;
  g.add(tTop);
  const tBot = tTop.clone();
  tBot.position.y = -thickness / 2;
  g.add(tBot);

  // Radial-brushed anisotropic top & bottom faces
  const discGeo = new THREE.CircleGeometry(radius - 0.006, 64);
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.022,
    roughnessMap: tex.roughnessMap,
    metalness: 0.95,
    roughness: 0.26,
    anisotropy: 0.85,
    anisotropyMap: getConicalAnisotropyMap(),
  });
  const top = new THREE.Mesh(discGeo, faceMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = thickness / 2 + 0.001;
  g.add(top);

  const bot = new THREE.Mesh(discGeo.clone(), faceMat);
  bot.rotation.x = Math.PI / 2;
  bot.position.y = -thickness / 2 - 0.001;
  g.add(bot);

  return g;
}

/**
 * Ref #6: Prismatic holographic iridescent pearl-gold Opal Prism master coin
 * with reeded edge and 8 real 3D inset emerald-green gemstones around the satin-gold rim!
 */
export function buildPrismCoin(radius = 0.52, thickness = 0.1): THREE.Group {
  const g = new THREE.Group();
  const tex = getPrismCoinTextures();

  // Reeded satin champagne-gold edge
  const cylGeo = new THREE.CylinderGeometry(radius, radius, thickness, 64, 1, true);
  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe7c876,
    metalness: 0.95,
    roughness: 0.22,
    bumpMap: getReedingBump(),
    bumpScale: 0.024,
  });
  g.add(new THREE.Mesh(cylGeo, edgeMat));

  // Bezel torus rings
  const torusGeo = new THREE.TorusGeometry(radius - 0.014, 0.018, 10, 64);
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2d992,
    metalness: 0.96,
    roughness: 0.16,
  });
  const tTop = new THREE.Mesh(torusGeo, goldMat);
  tTop.rotation.x = Math.PI / 2;
  tTop.position.y = thickness / 2;
  g.add(tTop);
  const tBot = tTop.clone();
  tBot.position.y = -thickness / 2;
  g.add(tBot);

  // Thin-film iridescent holographic rainbow faces
  const discGeo = new THREE.CircleGeometry(radius - 0.005, 64);
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.02,
    metalness: 0.92,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 1.0,
    iridescenceIOR: 1.42,
    iridescenceThicknessRange: [180, 740],
    iridescenceThicknessMap: tex.iridescenceThicknessMap,
  });
  const top = new THREE.Mesh(discGeo, faceMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = thickness / 2 + 0.001;
  g.add(top);

  const bot = new THREE.Mesh(discGeo.clone(), faceMat);
  bot.rotation.x = Math.PI / 2;
  bot.position.y = -thickness / 2 - 0.001;
  g.add(bot);

  // 8 real 3D inset emerald-green micro-gemstones evenly spaced around top & bottom gold rims!
  const gemGeo = new THREE.OctahedronGeometry(radius * 0.068, 0);
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0x10e87a,
    emissive: 0x055e32,
    emissiveIntensity: 0.8,
    metalness: 0.1,
    roughness: 0.05,
    clearcoat: 1.0,
    flatShading: true,
  });
  const ringR = radius * 0.875;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const gx = Math.cos(a) * ringR;
    const gz = Math.sin(a) * ringR;
    const gemTop = new THREE.Mesh(gemGeo, gemMat);
    gemTop.position.set(gx, thickness / 2 + 0.012, gz);
    gemTop.scale.set(1, 0.55, 1);
    g.add(gemTop);
    const gemBot = gemTop.clone();
    gemBot.position.y = -thickness / 2 - 0.012;
    g.add(gemBot);
  }

  return g;
}

/**
 * Ref #4: Sleek vertical chamfered 24K Gold Foil Note / Bullion Bar (500 PXC, plus other mints).
 */
export function buildFoilBar(currencyId: CurrencyId, w = 0.72, h = 1.44, d = 0.065): THREE.Group {
  const g = new THREE.Group();
  const shape = makeRoundedRectShape(w - 0.02, h - 0.02, 0.035);
  const bev = 0.014;
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - bev * 2),
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
    curveSegments: 8,
  });
  bodyGeo.translate(0, 0, -(d - bev * 2) / 2);

  const def = CURRENCY_MAP[currencyId];
  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(def.color).offsetHSL(0, 0.06, 0.1),
    metalness: 0.96,
    roughness: 0.16,
  });
  g.add(new THREE.Mesh(bodyGeo, edgeMat));

  const fTex = getFoilBarTextures(currencyId, 'front');
  const bTex = getFoilBarTextures(currencyId, 'back');
  const pGeo = new THREE.PlaneGeometry(w - 0.018, h - 0.018);

  const fMat = new THREE.MeshPhysicalMaterial({
    map: fTex.map,
    bumpMap: fTex.bumpMap,
    bumpScale: 0.016,
    roughnessMap: fTex.roughnessMap,
    metalness: 0.94,
    roughness: 0.24,
    clearcoat: 0.45,
    clearcoatRoughness: 0.12,
  });
  const front = new THREE.Mesh(pGeo, fMat);
  front.position.z = d / 2 + 0.002;
  g.add(front);

  const bMat = new THREE.MeshPhysicalMaterial({
    map: bTex.map,
    bumpMap: bTex.bumpMap,
    bumpScale: 0.012,
    roughnessMap: bTex.roughnessMap,
    metalness: 0.9,
    roughness: 0.34,
  });
  const back = new THREE.Mesh(pGeo.clone(), bMat);
  back.rotation.y = Math.PI;
  back.position.z = -d / 2 - 0.002;
  g.add(back);

  return g;
}

/** Helper: elongated rounded-corner hexagonal slab matching the reference hex coin silhouette. */
function makeSciFiHexShape(rx: number, ry: number, bevel = 0.048): THREE.Shape {
  const raw: [number, number][] = SCI_FI_HEX_NORM.map(([x, y]) => [x * rx, y * ry]);
  const s = new THREE.Shape();
  const n = raw.length;
  for (let i = 0; i < n; i++) {
    const prev = raw[(i + n - 1) % n];
    const curr = raw[i];
    const next = raw[(i + 1) % n];
    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l2 = Math.hypot(v2x, v2y) || 1;
    const p1x = curr[0] + (v1x / l1) * bevel;
    const p1y = curr[1] + (v1y / l1) * bevel;
    const p2x = curr[0] + (v2x / l2) * bevel;
    const p2y = curr[1] + (v2y / l2) * bevel;
    if (i === 0) s.moveTo(p1x, p1y);
    else s.lineTo(p1x, p1y);
    s.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  s.closePath();
  return s;
}

/**
 * Carved translucent imperial Jade Coin (JDC — round pierced bi-disc with square aperture,
 * mottled nephrite/jadeite veining, glowing beveled rims & subsurface emerald-celadon light).
 */
export function buildJadeCoin(radius = 0.45, thickness = 0.105): THREE.Group {
  const g = new THREE.Group();
  const holeHalf = radius * 0.295;

  const coinShape = new THREE.Shape();
  coinShape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.moveTo(-holeHalf, -holeHalf);
  hole.lineTo(holeHalf, -holeHalf);
  hole.lineTo(holeHalf, holeHalf);
  hole.lineTo(-holeHalf, holeHalf);
  hole.closePath();
  coinShape.holes.push(hole);

  const bev = thickness * 0.22;
  const extrudeDepth = Math.max(0.012, thickness - bev * 2);
  const bodyGeo = new THREE.ExtrudeGeometry(coinShape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev * 0.88,
    bevelSegments: 4,
    curveSegments: 44,
  });
  bodyGeo.translate(0, 0, -extrudeDepth / 2);

  const rimMat = createTranslucentJadeMaterial({
    isEdge: true,
    veinScale: 4.1,
    edgeBoost: 1.38,
    roughness: 0.1,
  });
  rimMat.userData.isJadeShader = true;
  const body = new THREE.Mesh(bodyGeo, rimMat);
  body.rotation.x = -Math.PI / 2;
  g.add(body);

  // Obverse & reverse carved translucent jade faces with matching square bore
  const faceGeoF = new THREE.ShapeGeometry(coinShape, 44);
  normalizePlanarUVs(faceGeoF, radius * 2, radius * 2);
  const faceGeoB = faceGeoF.clone();
  faceGeoB.rotateY(Math.PI);

  const topMat = createTranslucentJadeMaterial({
    detailMap: getJadeCoinDetailMap('front'),
    veinScale: 4.1,
    edgeBoost: 1.24,
    roughness: 0.11,
  });
  topMat.userData.isJadeShader = true;
  const top = new THREE.Mesh(faceGeoF, topMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = thickness / 2 + 0.002;
  g.add(top);

  const botMat = createTranslucentJadeMaterial({
    detailMap: getJadeCoinDetailMap('back'),
    veinScale: 4.1,
    edgeBoost: 1.24,
    roughness: 0.11,
  });
  botMat.userData.isJadeShader = true;
  const bot = new THREE.Mesh(faceGeoB, botMat);
  bot.rotation.x = -Math.PI / 2;
  bot.position.y = -thickness / 2 - 0.002;
  g.add(bot);

  // Real 3D polished raised outer rim torus + raised inner square collar on both faces
  const reliefMat = createTranslucentJadeMaterial({
    isEdge: true,
    veinScale: 4.5,
    edgeBoost: 1.48,
    roughness: 0.07,
    midColor: 0x16b872,
    glowColor: 0x62f7b4,
  });
  reliefMat.userData.isJadeShader = true;

  const outerTorusGeo = new THREE.TorusGeometry(radius * 0.905, 0.022, 10, 56);
  const collarShape = makeRoundedRectShape(holeHalf * 2.38, holeHalf * 2.38, 0.02);
  const collarHole = new THREE.Path();
  const ch = holeHalf * 1.98;
  collarHole.moveTo(-ch / 2, -ch / 2);
  collarHole.lineTo(ch / 2, -ch / 2);
  collarHole.lineTo(ch / 2, ch / 2);
  collarHole.lineTo(-ch / 2, ch / 2);
  collarHole.closePath();
  collarShape.holes.push(collarHole);
  const collarGeo = new THREE.ExtrudeGeometry(collarShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });

  for (const sign of [1, -1]) {
    const t = new THREE.Mesh(outerTorusGeo, reliefMat);
    t.rotation.x = Math.PI / 2;
    t.position.y = sign * (thickness / 2 + 0.006);
    g.add(t);

    const col = new THREE.Mesh(collarGeo, reliefMat);
    col.rotation.x = -Math.PI / 2;
    col.position.y = sign > 0 ? thickness / 2 : -thickness / 2 - 0.012;
    g.add(col);
  }

  return g;
}

/**
 * Hexagonal Jade Coin (JDX) matching the reference elongated hexagonal beveled slab:
 * translucent imperial jade body, flat chamfered perimeter, double recessed border,
 * frosted inner field, micro-glyphs, and real 3D raised curved-arc + 3 soaring tapered
 * spires + open circular node relief on both faces.
 */
export function buildHexJadeCoin(rx = 0.39, ry = 0.52, thickness = 0.115): THREE.Group {
  const g = new THREE.Group();
  const shape = makeSciFiHexShape(rx, ry, 0.048);
  const bev = 0.026;
  const extrudeDepth = Math.max(0.014, thickness - bev * 2);

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev * 0.92,
    bevelSegments: 3,
    curveSegments: 10,
  });
  bodyGeo.translate(0, 0, -extrudeDepth / 2);

  const edgeMat = createTranslucentJadeMaterial({
    isEdge: true,
    veinScale: 3.6,
    edgeBoost: 1.42,
    roughness: 0.09,
    deepColor: 0x063826,
    midColor: 0x12b26e,
    glowColor: 0x5ff7b2,
  });
  edgeMat.userData.isJadeShader = true;
  const body = new THREE.Mesh(bodyGeo, edgeMat);
  body.rotation.x = -Math.PI / 2;
  g.add(body);

  // Recessed frosted face plates with double border & rune detail map
  const faceGeoF = new THREE.ShapeGeometry(shape, 10);
  normalizePlanarUVs(faceGeoF, rx * 2, ry * 2);
  // Keep exact matching (x, y) silhouette on the back face; reverse winding so normal points -Z
  const faceGeoB = faceGeoF.clone();
  const bIdx = faceGeoB.getIndex();
  if (bIdx) {
    for (let i = 0; i < bIdx.count; i += 3) {
      const tmp = bIdx.getX(i + 1);
      bIdx.setX(i + 1, bIdx.getX(i + 2));
      bIdx.setX(i + 2, tmp);
    }
    bIdx.needsUpdate = true;
  }
  const bNorm = faceGeoB.attributes.normal;
  for (let i = 0; i < bNorm.count; i++) {
    bNorm.setXYZ(i, -bNorm.getX(i), -bNorm.getY(i), -bNorm.getZ(i));
  }
  bNorm.needsUpdate = true;

  const faceMat = createTranslucentJadeMaterial({
    detailMap: getHexJadeDetailMap(),
    veinScale: 3.4,
    edgeBoost: 1.25,
    roughness: 0.13,
    deepColor: 0x063624,
    midColor: 0x10a867,
    glowColor: 0x56f5ad,
  });
  faceMat.userData.isJadeShader = true;

  const top = new THREE.Mesh(faceGeoF, faceMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = thickness / 2 + 0.002;
  g.add(top);

  const bot = new THREE.Mesh(faceGeoB, faceMat);
  bot.rotation.x = -Math.PI / 2;
  bot.position.y = -thickness / 2 - 0.002;
  g.add(bot);

  // Build real 3D raised translucent jade relief (matches reference border + spires + arc + ring)
  const reliefMat = createTranslucentJadeMaterial({
    isEdge: true,
    veinScale: 4.0,
    edgeBoost: 1.52,
    roughness: 0.07,
    deepColor: 0x0a4d34,
    midColor: 0x1ac47a,
    glowColor: 0x76f9be,
    veinColor: 0xd8fff0,
  });
  reliefMat.userData.isJadeShader = true;

  const reliefExtOpts: THREE.ExtrudeGeometryOptions = {
    depth: 0.011,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 16,
  };

  // Raised double-border thin hex rim ring
  const outerRim = makeSciFiHexShape(rx * 0.96, ry * 0.965, 0.042);
  const innerCutPts = SCI_FI_HEX_NORM.map(([x, y]) => [x * rx * 0.875, y * ry * 0.89] as [number, number]);
  const innerCut = new THREE.Path();
  for (let i = 0; i < innerCutPts.length; i++) {
    const prev = innerCutPts[(i + 5) % 6];
    const curr = innerCutPts[i];
    const next = innerCutPts[(i + 1) % 6];
    const l1 = Math.hypot(prev[0] - curr[0], prev[1] - curr[1]) || 1;
    const l2 = Math.hypot(next[0] - curr[0], next[1] - curr[1]) || 1;
    const cr = 0.032;
    const p1x = curr[0] + ((prev[0] - curr[0]) / l1) * cr;
    const p1y = curr[1] + ((prev[1] - curr[1]) / l1) * cr;
    const p2x = curr[0] + ((next[0] - curr[0]) / l2) * cr;
    const p2y = curr[1] + ((next[1] - curr[1]) / l2) * cr;
    if (i === 0) innerCut.moveTo(p1x, p1y);
    else innerCut.lineTo(p1x, p1y);
    innerCut.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  innerCut.closePath();
  outerRim.holes.push(innerCut);
  const rimGeo = new THREE.ExtrudeGeometry(outerRim, reliefExtOpts);

  // Inner emblem in local frame aligned parallel to the long left/right hex edge (lean ~22 deg)
  const longAngle = Math.atan2(1.32 * ry, 0.7 * rx) - Math.PI / 2;

  const makeSpireShape = (xLeft: number, width: number, yBot: number, yTop: number, slant: number) => {
    const s = new THREE.Shape();
    s.moveTo(xLeft, yBot);
    s.lineTo(xLeft + width, yBot);
    s.lineTo(xLeft + width, yTop + slant);
    s.lineTo(xLeft + width * 0.52, yTop + Math.max(slant, 0.032));
    s.lineTo(xLeft, yTop - slant * 0.65);
    s.closePath();
    return s;
  };

  const spire1Geo = new THREE.ExtrudeGeometry(makeSpireShape(-0.185, 0.048, -0.22, 0.145, 0.022), reliefExtOpts);
  const spire2Geo = new THREE.ExtrudeGeometry(makeSpireShape(-0.108, 0.052, -0.22, 0.255, 0.028), reliefExtOpts);
  const spire3Geo = new THREE.ExtrudeGeometry(makeSpireShape(-0.028, 0.044, -0.22, 0.075, -0.026), reliefExtOpts);

  // Straight base bar tying the 3 spires and the ring node stem together
  const baseBar = new THREE.Shape();
  baseBar.moveTo(-0.265, -0.225);
  baseBar.lineTo(0.21, -0.225);
  baseBar.lineTo(0.21, -0.188);
  baseBar.lineTo(-0.245, -0.188);
  baseBar.closePath();
  const baseBarGeo = new THREE.ExtrudeGeometry(baseBar, reliefExtOpts);

  // Sweeping curved horizon arc passing across the 3 spires toward the circular node (kept cleanly inside inner hex rim)
  const arcShape = new THREE.Shape();
  const arcOuterR = 0.258;
  const arcInnerR = 0.228;
  const arcCx = -0.07;
  const arcCy = -0.295;
  const aStart = Math.PI * 0.78;
  const aEnd = Math.PI * 0.22;
  arcShape.absarc(arcCx, arcCy, arcOuterR, aStart, aEnd, true);
  arcShape.absarc(arcCx, arcCy, arcInnerR, aEnd, aStart, false);
  arcShape.closePath();
  const arcGeo = new THREE.ExtrudeGeometry(arcShape, reliefExtOpts);

  // Open circular ring node + short vertical stem anchored to the base bar
  const ringCx = 0.125;
  const ringCy = -0.082;
  const ringShape = new THREE.Shape();
  ringShape.absarc(ringCx, ringCy, 0.078, 0, Math.PI * 2, false);
  const ringHole = new THREE.Path();
  ringHole.absarc(ringCx, ringCy, 0.048, 0, Math.PI * 2, true);
  ringShape.holes.push(ringHole);
  const ringGeo = new THREE.ExtrudeGeometry(ringShape, reliefExtOpts);

  const stemShape = new THREE.Shape();
  stemShape.moveTo(ringCx - 0.018, -0.205);
  stemShape.lineTo(ringCx + 0.018, -0.205);
  stemShape.lineTo(ringCx + 0.018, ringCy - 0.068);
  stemShape.lineTo(ringCx - 0.018, ringCy - 0.068);
  stemShape.closePath();
  const stemGeo = new THREE.ExtrudeGeometry(stemShape, reliefExtOpts);

  const buildReliefSide = () => {
    const side = new THREE.Group();
    side.add(new THREE.Mesh(rimGeo, reliefMat));
    const emblem = new THREE.Group();
    emblem.rotation.z = longAngle;
    emblem.position.set(0.01, -0.025, 0);
    emblem.add(new THREE.Mesh(spire1Geo, reliefMat));
    emblem.add(new THREE.Mesh(spire2Geo, reliefMat));
    emblem.add(new THREE.Mesh(spire3Geo, reliefMat));
    emblem.add(new THREE.Mesh(baseBarGeo, reliefMat));
    emblem.add(new THREE.Mesh(arcGeo, reliefMat));
    emblem.add(new THREE.Mesh(ringGeo, reliefMat));
    emblem.add(new THREE.Mesh(stemGeo, reliefMat));
    side.add(emblem);
    return side;
  };

  const topRelief = buildReliefSide();
  topRelief.rotation.x = -Math.PI / 2;
  topRelief.position.y = thickness / 2 + 0.002;
  g.add(topRelief);

  const botRelief = buildReliefSide();
  botRelief.rotation.x = -Math.PI / 2;
  botRelief.position.y = -thickness / 2 - 0.013;
  g.add(botRelief);

  return g;
}

/**
 * Ref #5: Beveled elongated hexagonal brushed-metal token (Copper / Silver / Rose-Champagne).
 */
export function buildHexToken(currencyId: CurrencyId, rx = 0.48, ry = 0.39, thickness = 0.095): THREE.Group {
  const g = new THREE.Group();
  const shape = makeElongatedHexShape(rx, ry, 0.045);
  const bev = 0.022;
  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, thickness - bev * 2),
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev * 0.9,
    bevelSegments: 2,
    curveSegments: 8,
  });
  bodyGeo.translate(0, 0, -(thickness - bev * 2) / 2);

  const baseCol = currencyId === 'CPM' ? 0xc87a60 : currencyId === 'SVM' ? 0xc8d0da : 0xd6ba95;
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: baseCol,
    metalness: 0.92,
    roughness: 0.28,
  });
  const body = new THREE.Mesh(bodyGeo, rimMat);
  body.rotation.x = -Math.PI / 2;
  g.add(body);

  const tex = getHexTokenTextures(currencyId);
  const faceGeo = new THREE.ShapeGeometry(shape, 8);
  normalizePlanarUVs(faceGeo, rx * 2, ry * 2);
  const faceMat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.022,
    roughnessMap: tex.roughnessMap,
    metalness: 0.92,
    roughness: 0.3,
  });
  const top = new THREE.Mesh(faceGeo, faceMat);
  top.rotation.x = -Math.PI / 2;
  top.position.y = thickness / 2 + 0.002;
  g.add(top);

  const bot = new THREE.Mesh(faceGeo.clone(), faceMat);
  bot.rotation.x = Math.PI / 2;
  bot.position.y = -thickness / 2 - 0.002;
  g.add(bot);

  return g;
}

/**
 * Multi-faceted precious 3D gemstones (Amber, Jade, Sapphire, Ruby).
 * Uses crisp flat-shaded clearcoat MeshPhysicalMaterial + internal emissive glow
 * for sparkling crystal fire at locked 60 FPS with zero extra transmission render passes.
 */
export function buildGemstone(currencyId: CurrencyId, radius = 0.42): THREE.Group {
  const g = new THREE.Group();
  let geo: THREE.BufferGeometry;
  let color = 0xf29224;
  let emissive = 0x8a3800;
  let roughness = 0.06;
  let metalness = 0.1;
  let irid = 0.25;

  if (currencyId === 'AMB') {
    // Warm honey-amber cushion-cut octagon
    geo = new THREE.OctahedronGeometry(radius, 1);
    geo.scale(1.05, 0.72, 0.92);
    color = 0xff9a1f;
    emissive = 0x9c3e00;
    roughness = 0.07;
    irid = 0.18;
  } else if (currencyId === 'JDE') {
    // Translucent imperial jadeite stepped cabochon-octagon
    const crown = new THREE.CylinderGeometry(radius * 0.62, radius * 0.98, radius * 0.52, 8);
    const pav = new THREE.ConeGeometry(radius * 0.98, radius * 0.42, 8);
    pav.rotateX(Math.PI);
    pav.translate(0, -radius * 0.47, 0);
    const jadeMat = createTranslucentJadeMaterial({
      veinScale: 5.2,
      edgeBoost: 1.4,
      roughness: 0.09,
    });
    jadeMat.userData.isJadeShader = true;
    g.add(new THREE.Mesh(crown, jadeMat));
    g.add(new THREE.Mesh(pav, jadeMat));
    return g;
  } else if (currencyId === 'SPH') {
    // Royal emerald-step-cut sapphire
    geo = new THREE.CylinderGeometry(radius * 0.68, radius * 0.96, radius * 0.68, 8);
    geo.scale(0.88, 1.0, 1.18);
    color = 0x2563eb;
    emissive = 0x0b256e;
    roughness = 0.04;
    metalness = 0.14;
    irid = 0.35;
  } else {
    // Brilliant-cut crimson ruby
    const crown = new THREE.CylinderGeometry(radius * 0.58, radius * 0.98, radius * 0.34, 10);
    crown.translate(0, radius * 0.17, 0);
    const pav = new THREE.ConeGeometry(radius * 0.98, radius * 0.66, 10);
    pav.rotateX(Math.PI);
    pav.translate(0, -radius * 0.33, 0);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xf01e44,
      emissive: 0x70061a,
      emissiveIntensity: 0.72,
      metalness: 0.12,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.015,
      reflectivity: 1.0,
      ior: 1.77,
      iridescence: 0.32,
      flatShading: true,
    });
    g.add(new THREE.Mesh(crown, mat));
    g.add(new THREE.Mesh(pav, mat));
    return g;
  }

  const mat = new THREE.MeshPhysicalMaterial({
    color,
    emissive,
    emissiveIntensity: 0.68,
    metalness,
    roughness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    reflectivity: 1.0,
    ior: 1.72,
    iridescence: irid,
    flatShading: true,
  });
  const main = new THREE.Mesh(geo, mat);
  g.add(main);

  // Add subtle faceted pavilion cone underneath Sapphire
  if (currencyId === 'SPH') {
    const pav = new THREE.ConeGeometry(radius * 0.98, radius * 0.42, 8);
    pav.rotateX(Math.PI);
    pav.scale(0.88, 1.0, 1.18);
    pav.translate(0, -radius * 0.54, 0);
    g.add(new THREE.Mesh(pav, mat));
  }

  return g;
}

/** Unified builder returning the 3D piece for any currency (optionally forcing Foil Bar mode). */
export function buildCurrencyPiece(currencyId: CurrencyId, asBar = false, scale = 1): THREE.Group {
  let g: THREE.Group;
  if (asBar && CURRENCY_MAP[currencyId].barBundleSize) {
    g = buildFoilBar(currencyId);
  } else {
    switch (currencyId) {
      case 'PXC':
        g = buildSquareHoleCoin();
        break;
      case 'JDC':
        g = buildJadeCoin();
        break;
      case 'JDX':
        g = buildHexJadeCoin();
        break;
      case 'CPM':
      case 'SVM':
      case 'RSM':
        g = buildHexToken(currencyId);
        break;
      case 'PTM':
        g = buildProofCoin('platinum');
        break;
      case 'GDM':
        g = buildProofCoin('gold');
        break;
      case 'OPL':
        g = buildPrismCoin();
        break;
      default:
        g = buildGemstone(currencyId);
        break;
    }
  }
  g.scale.setScalar(scale);
  return g;
}

/**
 * Ref #10: Sculpted dark matte stone display pedestal for the Aurum Vertical card pair.
 */
export function buildStonePedestal(): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, -0.55),
    new THREE.Vector2(2.35, -0.55),
    new THREE.Vector2(2.45, -0.42),
    new THREE.Vector2(2.15, -0.05),
    new THREE.Vector2(2.22, 0.04),
    new THREE.Vector2(1.98, 0.12),
    new THREE.Vector2(0.0, 0.12),
  ];
  const geo = new THREE.LatheGeometry(pts, 48);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x16171a,
    metalness: 0.18,
    roughness: 0.78,
    clearcoat: 0.08,
  });
  const plinth = new THREE.Mesh(geo, mat);
  plinth.receiveShadow = true;
  g.add(plinth);

  // Subtle brass micro-inlay ring around the pedestal step
  const ringGeo = new THREE.TorusGeometry(2.12, 0.012, 8, 64);
  const ringMat = new THREE.MeshPhysicalMaterial({
    color: 0xc99a2e,
    metalness: 0.94,
    roughness: 0.24,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;
  g.add(ring);

  return g;
}

/**
 * Ref #12: Two dramatic sculpted jagged dark-mineral rock monolith peaks flanking Obsidian Apex.
 */
export function buildTwinMonoliths(): THREE.Group {
  const g = new THREE.Group();
  const makePeak = (seed: number, sx: number, sy: number, sz: number) => {
    const geo = new THREE.IcosahedronGeometry(1.15, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      // Taper cleanly upward into a dramatic fractured mineral ridge
      const taper = y > 0 ? Math.max(0.18, 1.0 - y * 0.58) : 1.15;
      const n =
        Math.sin(x * 3.1 + seed) * Math.cos(y * 2.7 - seed * 0.6) * 0.24 +
        Math.sin(z * 4.3 + seed * 1.4) * 0.12;
      x = x * taper + n;
      z = z * taper - n * 0.7;
      y = y * (y > 0 ? 1.45 : 0.75) + Math.abs(n) * 0.35;
      pos.setXYZ(i, x * sx, y * sy, z * sz);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x121316,
      metalness: 0.22,
      roughness: 0.72,
      flatShading: true,
    });
    return new THREE.Mesh(geo, mat);
  };

  const left = makePeak(1.7, 1.15, 1.35, 0.85);
  left.position.set(-2.35, -0.55, -0.25);
  left.rotation.set(0.12, 0.45, -0.18);
  g.add(left);

  const right = makePeak(5.3, 1.08, 1.48, 0.82);
  right.position.set(2.38, -0.42, -0.18);
  right.rotation.set(-0.08, -0.52, 0.22);
  g.add(right);

  return g;
}

/**
 * Sleek sculpted procedural 3D showcase vehicle for the Garage tab, styled per chassis class
 * and wearing the live selected Skin/Livery finish.
 */
export function buildGarageCar(car: GarageCar, skin: GarageSkin | null): THREE.Group {
  const g = new THREE.Group();
  const isBuggy = car.chassisStyle === 'buggy';
  const isHyper = car.chassisStyle === 'hyper' || car.chassisStyle === 'monolith';
  const isSuper = car.chassisStyle === 'super';
  const isDrift = car.chassisStyle === 'drift';

  const bodyCol = new THREE.Color(skin ? skin.primaryColor : car.baseColor);
  const accentCol = new THREE.Color(skin ? skin.accentColor : car.accentColor);
  const finish = skin ? skin.finish : isHyper ? 'gloss' : 'metallic';

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyCol,
    metalness: finish === 'gold-foil' ? 0.94 : finish === 'metallic' ? 0.88 : finish === 'prism' ? 0.9 : finish === 'matte' ? 0.22 : 0.65,
    roughness: finish === 'matte' ? 0.62 : finish === 'carbon' ? 0.34 : finish === 'gold-foil' ? 0.22 : finish === 'prism' ? 0.12 : 0.16,
    clearcoat: finish === 'matte' ? 0.08 : 1.0,
    clearcoatRoughness: 0.05,
    iridescence: finish === 'prism' ? 1.0 : finish === 'aurora' ? 0.75 : 0.0,
    iridescenceIOR: 1.42,
    iridescenceThicknessRange: finish === 'aurora' ? [260, 440] : [180, 740],
    emissive: finish === 'aurora' ? new THREE.Color(0x054f34) : new THREE.Color(0x000000),
    emissiveIntensity: finish === 'aurora' ? 0.45 : 0,
  });

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d0e11,
    metalness: 0.35,
    roughness: 0.55,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x090d14,
    metalness: 0.9,
    roughness: 0.06,
    clearcoat: 1.0,
    iridescence: 0.25,
  });

  const glowMat = new THREE.MeshBasicMaterial({ color: accentCol });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a4b });

  const rideY = isBuggy ? 0.56 : 0.34;
  const len = isHyper ? 4.35 : isSuper ? 4.15 : isBuggy ? 3.55 : isDrift ? 3.85 : 3.98;
  const wid = isHyper ? 1.98 : isSuper ? 1.92 : isBuggy ? 1.96 : 1.78;
  const hgt = isHyper ? 0.52 : isSuper ? 0.56 : isBuggy ? 0.68 : 0.62;

  // Sculpted side-profile wedge extruded across vehicle width
  const prof = new THREE.Shape();
  const hl = len / 2;
  prof.moveTo(-hl, 0.05);
  prof.lineTo(hl, 0.04);
  prof.lineTo(hl - 0.06, hgt * (isHyper ? 0.46 : 0.62)); // nose
  prof.quadraticCurveTo(hl * 0.45, hgt * 0.92, hl * 0.18, hgt * 0.98); // hood
  if (!isBuggy) {
    prof.quadraticCurveTo(-hl * 0.08, hgt * (isHyper ? 1.56 : 1.72), -hl * 0.44, hgt * (isHyper ? 1.44 : 1.58)); // roofline
    prof.lineTo(-hl + 0.12, hgt * (isHyper ? 1.02 : 1.08)); // rear deck
  } else {
    prof.lineTo(-hl * 0.18, hgt * 1.12);
    prof.lineTo(-hl + 0.22, hgt * 0.92);
  }
  prof.lineTo(-hl, hgt * 0.55);
  prof.closePath();

  const chassisGeo = new THREE.ExtrudeGeometry(prof, {
    depth: wid - 0.18,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.06,
    bevelSegments: 4,
  });
  chassisGeo.translate(0, rideY, -(wid - 0.18) / 2);
  // Orient front of car toward +Z for clean showcase readability (rotate -PI/2 around Y -> nose at +X originally, so rotateY(-Math.PI/2) puts nose at +Z)
  const carRoot = new THREE.Group();
  const bodyMesh = new THREE.Mesh(chassisGeo, bodyMat);
  carRoot.add(bodyMesh);

  // Lower dark carbon splitter & diffuser skirt
  const skirtGeo = new THREE.BoxGeometry(len + 0.14, 0.14, wid + 0.02);
  const skirt = new THREE.Mesh(skirtGeo, trimMat);
  skirt.position.set(0, rideY + 0.04, 0);
  carRoot.add(skirt);

  // Tinted panoramic canopy greenhouse
  if (!isBuggy) {
    const canShape = new THREE.Shape();
    canShape.moveTo(hl * 0.18, hgt * 0.96);
    canShape.quadraticCurveTo(-hl * 0.06, hgt * (isHyper ? 1.58 : 1.74), -hl * 0.44, hgt * (isHyper ? 1.46 : 1.6));
    canShape.lineTo(-hl * 0.58, hgt * 1.04);
    canShape.closePath();
    const canGeo = new THREE.ExtrudeGeometry(canShape, {
      depth: wid * 0.72,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.03,
      bevelSegments: 3,
    });
    canGeo.translate(0, rideY + 0.01, -(wid * 0.72) / 2);
    carRoot.add(new THREE.Mesh(canGeo, glassMat));
  } else {
    // Tubular desert raid roll cage + roof LED lightbar
    const cageMat = new THREE.MeshPhysicalMaterial({ color: 0x26262a, metalness: 0.8, roughness: 0.35 });
    const addBar = (a: [number, number, number], b: [number, number, number], r = 0.045) => {
      const va = new THREE.Vector3(...a);
      const vb = new THREE.Vector3(...b);
      const mid = va.clone().add(vb).multiplyScalar(0.5);
      const dist = va.distanceTo(vb);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dist, 10), cageMat);
      bar.position.copy(mid);
      bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
      carRoot.add(bar);
    };
    const rz = wid * 0.38;
    const topY = rideY + hgt + 0.58;
    const baseY = rideY + hgt * 0.95;
    for (const s of [-1, 1]) {
      addBar([hl * 0.2, baseY, s * rz], [-hl * 0.02, topY, s * rz]);
      addBar([-hl * 0.02, topY, s * rz], [-hl * 0.45, topY - 0.04, s * rz]);
      addBar([-hl * 0.45, topY - 0.04, s * rz], [-hl * 0.82, baseY - 0.06, s * rz]);
    }
    addBar([-hl * 0.02, topY, -rz], [-hl * 0.02, topY, rz]);
    addBar([-hl * 0.45, topY - 0.04, -rz], [-hl * 0.45, topY - 0.04, rz]);
    const lightbar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, rz * 1.65), glowMat);
    lightbar.position.set(hl * 0.04, topY + 0.06, 0);
    carRoot.add(lightbar);
  }

  // Glowing side accent rocker strip
  for (const s of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(len * 0.52, 0.032, 0.03), glowMat);
    strip.position.set(0, rideY + 0.14, s * (wid / 2 + 0.02));
    carRoot.add(strip);
  }

  // Front crisp DRL blades
  for (const s of [-1, 1]) {
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, wid * 0.24), glowMat);
    drl.position.set(hl + 0.02, rideY + hgt * 0.52, s * wid * 0.31);
    carRoot.add(drl);
  }
  // Full-width glowing rear LED tailbar
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, wid * 0.86), tailMat);
  tail.position.set(-hl - 0.02, rideY + hgt * 0.72, 0);
  carRoot.add(tail);

  // Rear aerodynamic spoiler wing on super/hyper/drift cars
  if (isHyper || isSuper || isDrift) {
    const wingY = rideY + hgt + (isHyper ? 0.36 : 0.26);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.048, wid + 0.08), trimMat);
    wing.position.set(-hl + 0.12, wingY, 0);
    wing.rotation.z = -0.1;
    carRoot.add(wing);
    for (const s of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.045), trimMat);
      strut.position.set(-hl + 0.14, wingY - 0.18, s * wid * 0.28);
      carRoot.add(strut);
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.03), glowMat);
      endplate.position.set(-hl + 0.12, wingY - 0.02, s * (wid / 2 + 0.05));
      carRoot.add(endplate);
    }
  }

  // 4 deep-dish metallic 5-spoke wheels
  const wheelR = isBuggy ? 0.48 : 0.36;
  const wheelW = isBuggy ? 0.38 : 0.3;
  const tireMat = new THREE.MeshPhysicalMaterial({ color: 0x101114, roughness: 0.86, metalness: 0.05 });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: finish === 'gold-foil' ? 0xf2cb63 : 0xd4dae2,
    metalness: 0.94,
    roughness: 0.2,
  });
  const wx = hl * 0.62;
  const wz = wid / 2 - 0.02;
  const positions: [number, number][] = [[wx, wz], [wx, -wz], [-wx, wz], [-wx, -wz]];
  for (const [px, pz] of positions) {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 28), tireMat);
    tire.rotation.x = Math.PI / 2;
    wg.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.66, wheelR * 0.66, wheelW + 0.02, 20), rimMat);
    rim.rotation.x = Math.PI / 2;
    wg.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.22, wheelW + 0.04, 12), glowMat);
    hub.rotation.x = Math.PI / 2;
    wg.add(hub);
    wg.position.set(px, wheelR, pz);
    carRoot.add(wg);
  }

  // Subtle circular glowing turntable plinth beneath car
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(2.65, 2.78, 0.12, 64),
    new THREE.MeshPhysicalMaterial({ color: 0x0f1014, metalness: 0.45, roughness: 0.38, clearcoat: 0.35 })
  );
  deck.position.y = -0.06;
  g.add(deck);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.018, 8, 72), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.01;
  g.add(ring);

  carRoot.rotation.y = -Math.PI * 0.22;
  g.add(carRoot);
  return g;
}

/** Dispose all geometries & materials inside a dynamic Three.js group (keeps cached textures intact). */
export function disposeObject3D(root: THREE.Object3D) {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !seenGeo.has(obj.geometry)) {
        seenGeo.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !seenMat.has(m)) {
          seenMat.add(m);
          m.dispose();
        }
      }
    }
  });
}

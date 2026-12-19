import * as THREE from 'three';

/**
 * Generates a moody, high-contrast luxury photography studio PMREM environment.
 * Bright overhead & side softbox strips create razor-sharp metallic reflections,
 * spinning anisotropic bowties, silver card-edge gleams, and crisp gem facets
 * with zero external network textures.
 */
export function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x000000);

  const addPanel = (
    w: number,
    h: number,
    color: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(color).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, toneMapped: false });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(m);
  };

  // Long overhead hero key strip (gives crisp horizontal reflection bands on brushed metal)
  addPanel(16, 3.4, 0xfff8ee, 3.4, [0, 9.5, 2.5]);
  // Secondary overhead cool strip for contrast
  addPanel(12, 2.0, 0xdbeafe, 2.0, [-3, 9.2, -5.5]);
  // Left vertical crisp rim strip (warm champagne)
  addPanel(2.4, 14, 0xffe4b8, 3.2, [-10.5, 1.5, 3.0]);
  // Right vertical crisp rim strip (cool crisp silver-white)
  addPanel(2.6, 14, 0xe8f1ff, 3.4, [10.5, 1.5, 2.0]);
  // Front-left large subtle soft fill
  addPanel(8, 6, 0xf3f4f6, 1.35, [-6.5, 3.0, 10.5]);
  // Front-right soft amber-gold bounce
  addPanel(7, 5, 0xffd59e, 1.15, [6.8, -1.5, 10.0]);
  // Rear bright halo kicker (catches card edges & coin reeding)
  addPanel(14, 4.5, 0xffffff, 2.6, [0, 4.0, -11.0]);
  // Subtle lower floor bounce card so undersides stay rich, never dead black
  addPanel(12, 12, 0x2a2d36, 0.75, [0, -8.5, 2.0]);

  // Small crisp pinpoint sparkle cards for gemstone fire
  addPanel(0.9, 0.9, 0xffffff, 6.5, [4.5, 6.2, 6.0]);
  addPanel(0.8, 0.8, 0xffe8c2, 6.0, [-5.0, 5.8, 5.5]);
  addPanel(0.7, 0.7, 0xbae6fd, 5.8, [2.2, 7.5, -4.5]);
  addPanel(0.8, 0.8, 0xfef3c7, 5.5, [-2.8, 2.0, -8.0]);

  const rt = pmrem.fromScene(envScene, 0.035);
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (obj.material instanceof THREE.Material) obj.material.dispose();
    }
  });
  pmrem.dispose();
  return rt.texture;
}

/**
 * Dynamic aurora-glow shader for the Jade Premier card (Ref #9).
 * Shifts darkness & luminous emerald/jade/cyan aurora orb intensity dynamically
 * based on spend + usage frequency (uActivity in 0..1) and interactive tilt (uTilt).
 */
export function createJadeAuroraMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uActivity: { value: 0.55 },
      uTilt: { value: new THREE.Vector2(0, 0) },
      uFrozen: { value: 0 },
      uAuraBoost: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform float uActivity;
      uniform vec2 uTilt;
      uniform float uFrozen;
      uniform float uAuraBoost;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime * 0.42;
        float act = clamp(uActivity, 0.1, 1.0);

        // Deep obsidian-teal base (darker at lower spend, richer emerald-black at higher)
        vec3 baseDark = mix(vec3(0.015, 0.028, 0.028), vec3(0.018, 0.055, 0.052), act);
        vec3 baseMid = mix(vec3(0.03, 0.08, 0.075), vec3(0.04, 0.16, 0.14), act);
        vec3 col = mix(baseDark, baseMid, smoothstep(0.0, 1.0, uv.y * 0.7 + uv.x * 0.3));

        // 3 drifting luminous aurora orbs with gentle parallax from card tilt
        vec2 p1 = vec2(0.56 + sin(t * 0.9) * 0.10 + uTilt.x * 0.08, 0.48 + cos(t * 0.7) * 0.08 + uTilt.y * 0.08);
        vec2 p2 = vec2(0.78 + cos(t * 0.65 + 1.4) * 0.09 - uTilt.x * 0.06, 0.30 + sin(t * 0.8 + 0.6) * 0.07 + uTilt.y * 0.05);
        vec2 p3 = vec2(0.32 + sin(t * 0.55 + 2.6) * 0.11 + uTilt.x * 0.05, 0.24 + cos(t * 0.6 + 1.1) * 0.07 - uTilt.y * 0.06);

        // Aspect-corrected distance (landscape card ~1.586:1)
        vec2 asp = vec2(1.586, 1.0);
        float d1 = length((uv - p1) * asp);
        float d2 = length((uv - p2) * asp);
        float d3 = length((uv - p3) * asp);

        float r1 = mix(0.34, 0.56, act);
        float r2 = mix(0.28, 0.48, act);
        float r3 = mix(0.24, 0.40, act);

        float g1 = exp(-(d1 * d1) / max(1e-4, r1 * r1 * 0.48));
        float g2 = exp(-(d2 * d2) / max(1e-4, r2 * r2 * 0.50));
        float g3 = exp(-(d3 * d3) / max(1e-4, r3 * r3 * 0.55));

        vec3 jadeNeon = vec3(0.08, 0.96, 0.56);
        vec3 mintHot = vec3(0.42, 1.0, 0.74);
        vec3 cyanDeep = vec3(0.04, 0.58, 0.64);
        vec3 tealSoft = vec3(0.06, 0.42, 0.38);

        float power = mix(0.48, 1.12, act) * clamp(uAuraBoost, 0.35, 1.45);
        col += jadeNeon * g1 * 0.72 * power;
        col += mintHot * (g1 * g1) * 0.46 * power * act;
        col += cyanDeep * g2 * 0.58 * power;
        col += tealSoft * g3 * 0.45 * power;

        // Subtle sweeping silk specular highlight linked to pointer tilt (zero-length guarded)
        vec2 tiltDir = vec2(0.75 + uTilt.x * 0.35, 0.65 - uTilt.y * 0.35);
        tiltDir /= max(1e-4, length(tiltDir));
        float sweep = dot(uv - 0.5, tiltDir);
        float ds = sweep - sin(t * 0.5) * 0.12 - uTilt.x * 0.2;
        float sheen = exp(-(ds * ds) * 18.0);
        col += vec3(0.55, 0.98, 0.84) * sheen * 0.14;

        // Whisper-fine metallic anodized grain
        float grain = (hash21(uv * 380.0) - 0.5) * 0.022;
        col += grain;

        // Soft edge vignette & crisp luminous top-edge rim
        float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
        col *= smoothstep(0.0, 0.08, edge) * 0.22 + 0.78;
        float rim = (1.0 - smoothstep(0.0, 0.025, edge)) * 0.26 * power;
        col += mix(jadeNeon, cyanDeep, uv.x) * rim;

        // Subtle icy desaturation when card is frozen
        if (uFrozen > 0.01) {
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          vec3 ice = mix(vec3(lum), vec3(0.58, 0.82, 0.96), 0.52);
          col = mix(col, ice, uFrozen * 0.75);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Soft radial glowing light-pool disc for the vault/card stage floor.
 */
export function createFloorGlowMaterial(colorHex = 0x10e88a, opacity = 0.28): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        float d = length((vUv - 0.5) * 2.0);
        float a = exp(-d * d * 2.8) * (1.0 - smoothstep(0.25, 1.0, d)) * uOpacity;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
}

/**
 * Subtle animated energy arc shader connecting the two 3D assets on the Swap screen.
 */
export function createSwapBeamMaterial(colorA = 0xe5b94c, colorB = 0x22d38a): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      void main() {
        float pulse = fract(vUv.x * 2.5 - uTime * 0.9);
        float dash = smoothstep(0.0, 0.25, pulse) * (1.0 - smoothstep(0.35, 0.75, pulse));
        float endFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        vec3 col = mix(uColorA, uColorB, vUv.x);
        float a = (0.14 + 0.62 * dash) * endFade;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

export interface JadeMaterialOptions {
  deepColor?: number;
  midColor?: number;
  glowColor?: number;
  veinColor?: number;
  veinScale?: number;
  edgeBoost?: number;
  roughness?: number;
  detailMap?: THREE.Texture | null;
  isEdge?: boolean;
  frozen?: boolean;
}

/**
 * Physical-inspired translucent imperial nephrite/jadeite shader.
 * Combines dual-depth parallax 3D fBM mottling, wispy pale celadon veining,
 * wrapped subsurface diffuse, view-dependent back-scatter translucency,
 * luminous thin-edge/bevel glow, and wet-polished dual-lobe clearcoat specular.
 * Designed to glow like real backlit jade against a pure #000000 studio background.
 */
export function createTranslucentJadeMaterial(opts: JadeMaterialOptions = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 1.0 },
      uFrozen: { value: opts.frozen ? 1.0 : 0.0 },
      uTilt: { value: new THREE.Vector2(0, 0) },
      uDeepColor: { value: new THREE.Color(opts.deepColor ?? 0x052e1e) },
      uMidColor: { value: new THREE.Color(opts.midColor ?? 0x0ea463) },
      uGlowColor: { value: new THREE.Color(opts.glowColor ?? 0x4ef2a6) },
      uVeinColor: { value: new THREE.Color(opts.veinColor ?? 0xc6fce4) },
      uVeinScale: { value: opts.veinScale ?? 2.35 },
      uEdgeBoost: { value: opts.edgeBoost ?? 1.0 },
      uRoughness: { value: opts.roughness ?? 0.14 },
      uIsEdge: { value: opts.isEdge ? 1.0 : 0.0 },
      uHasDetail: { value: opts.detailMap ? 1.0 : 0.0 },
      uDetailMap: { value: opts.detailMap ?? null },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      uniform float uTime;
      uniform float uGlow;
      uniform float uFrozen;
      uniform vec2 uTilt;
      uniform vec3 uDeepColor;
      uniform vec3 uMidColor;
      uniform vec3 uGlowColor;
      uniform vec3 uVeinColor;
      uniform float uVeinScale;
      uniform float uEdgeBoost;
      uniform float uRoughness;
      uniform float uIsEdge;
      uniform float uHasDetail;
      uniform sampler2D uDetailMap;

      vec3 safeNorm(vec3 v) {
        float l = length(v);
        return l > 0.00001 ? v / l : vec3(0.0, 0.0, 1.0);
      }

      float hash31(vec3 p) {
        p = fract(p * vec3(443.8975, 397.2973, 491.1871));
        p += dot(p, p.yxz + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
        float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
        float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
        float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
        float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
        float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
        float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
        float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);
        float nxy0 = mix(nx00, nx10, f.y);
        float nxy1 = mix(nx01, nx11, f.y);
        return mix(nxy0, nxy1, f.z);
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p = p * 2.07 + vec3(13.1, 7.7, 5.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 N = safeNorm(vWorldNormal);
        vec3 V = safeNorm(cameraPosition - vWorldPos);
        if (dot(N, V) < 0.0) N = -N;
        float ndotv = clamp(dot(N, V), 0.0, 1.0);

        // Optional carved relief detail map (R = height/thinness, G = frosted roughness, B = recessed mask)
        float reliefH = 0.5;
        float frostR = uRoughness;
        float recess = 0.0;
        if (uHasDetail > 0.5) {
          vec3 dm = texture2D(uDetailMap, vUv).rgb;
          reliefH = dm.r;
          frostR = mix(uRoughness, 0.44, dm.g);
          recess = dm.b;
          // Tangent-aligned subtle relief normal perturbation from detail height
          float e = 0.0028;
          float hx = texture2D(uDetailMap, vUv + vec2(e, 0.0)).r - reliefH;
          float hy = texture2D(uDetailMap, vUv + vec2(0.0, e)).r - reliefH;
          vec3 refUp = abs(N.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 T = safeNorm(cross(refUp, N));
          vec3 B = safeNorm(cross(N, T));
          N = safeNorm(N - T * (hx * 1.45) - B * (hy * 1.45));
          ndotv = clamp(dot(N, V), 0.0, 1.0);
        }

        // Dual-depth refracted parallax sampling for optical jade cloudiness
        vec3 p0 = vLocalPos * uVeinScale + vec3(0.4, -0.2, 0.8);
        vec3 refractShift = -V * 0.24;
        float cloudOuter = fbm(p0 + vec3(fbm(p0 * 1.35) * 0.65));
        float cloudInner = fbm(p0 * 1.45 + refractShift + vec3(2.4, -1.7, 0.9));
        float cloudMix = mix(cloudOuter, cloudInner, 0.52);

        // Wispy pale celadon mineral veins & rare mossy dark flecks
        float warp = fbm(p0 * 1.9 + vec3(cloudInner * 1.25));
        float ridge = 1.0 - abs(warp * 2.0 - 1.0);
        float vein = pow(max(ridge, 0.0), 4.6);
        float fineVein = pow(max(1.0 - abs(fbm(p0 * 4.4 - refractShift * 1.5) * 2.0 - 1.0), 0.0), 6.5);
        float fleck = smoothstep(0.68, 0.83, fbm(p0 * 5.2 + vec3(9.1)));

        // Gently animated studio lighting directions for living gemstone sheen
        float sw = uTime * 0.35;
        vec3 Lkey = safeNorm(vec3(0.48 + sin(sw) * 0.22 + uTilt.x * 0.3, 0.68 + uTilt.y * 0.2, 0.62));
        vec3 Lfill = safeNorm(vec3(-0.68, 0.32, 0.56));
        vec3 Lrim = safeNorm(vec3(0.08 - sin(sw) * 0.18, 0.52, -0.85));
        vec3 Lback = safeNorm(vec3(-0.28, -0.35, -0.88));

        // Base mottled nephrite/jadeite body tone
        vec3 deepC = uDeepColor * mix(1.0, 0.58, fleck);
        vec3 body = mix(deepC, uMidColor, smoothstep(0.24, 0.78, cloudMix));
        // Milky-celadon cloudy subsurface pockets inside the stone
        float milky = smoothstep(0.56, 0.86, cloudInner);
        body = mix(body, uGlowColor * 0.88, milky * 0.34);
        // Pale translucent celadon veins
        body = mix(body, uVeinColor, clamp(vein * 0.42 + fineVein * 0.26, 0.0, 0.55));

        // Slightly frost recessed engraved fields (pale satin matte jade)
        body = mix(body, mix(uMidColor, uVeinColor, 0.42) * 0.78, recess * 0.36);

        // Wrapped subsurface diffuse lighting (soft waxy-mineral penetration)
        float wrapKey = clamp((dot(N, Lkey) + 0.72) / 1.72, 0.0, 1.0);
        float wrapFill = clamp((dot(N, Lfill) + 0.65) / 1.65, 0.0, 1.0);
        float wrapRim = clamp((dot(N, Lrim) + 0.55) / 1.55, 0.0, 1.0);

        // Subsurface back-scattering & thin-edge luminous emerald transmittance
        vec3 Hback = safeNorm(Lback + N * 0.45);
        float sssBack = pow(clamp(dot(V, -Hback), 0.0, 1.0), 2.2);
        float fresnel = pow(max(1.0 - ndotv, 0.0), 2.35);
        float sharpFresnel = pow(max(1.0 - ndotv, 0.0), 4.5);

        // Edge-thinness factor (brighter around bevels, card perimeter, raised relief ridges)
        float uvEdge = clamp(min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)), 0.0, 1.0);
        float perimGlow = (1.0 - smoothstep(0.0, 0.22, uvEdge)) * (uHasDetail > 0.5 ? 1.0 : 0.45);
        float thickness = mix(0.55, 1.15, clamp(reliefH, 0.0, 1.0));
        float trans = (0.34 + 0.46 * sssBack + 0.58 * fresnel * uEdgeBoost + 0.32 * perimGlow * uEdgeBoost + 0.48 * uIsEdge) * thickness;
        trans *= mix(0.82, 1.24, cloudInner);

        // Assemble lit translucent jade
        vec3 lit = body * (0.28 + 0.68 * wrapKey + 0.36 * wrapFill + 0.28 * wrapRim);
        vec3 scatterCol = mix(uMidColor, uGlowColor, clamp(0.38 + fresnel * 0.45 + milky * 0.3, 0.0, 1.0));
        lit += scatterCol * trans * 0.46 * uGlow;

        // Luminous glowing internal core pools (slow breathing optical glow)
        float coreWave = 0.5 + 0.5 * sin(uTime * 0.65 + cloudInner * 4.5);
        float innerPool = smoothstep(0.45, 0.88, cloudOuter * 0.65 + (1.0 - uvEdge) * 0.25);
        lit += uGlowColor * innerPool * (0.09 + 0.06 * coreWave) * uGlow;

        // Bright crisp celadon catch on raised carved relief rims
        float reliefRim = smoothstep(0.62, 0.92, reliefH);
        lit += uVeinColor * reliefRim * (0.14 + 0.16 * wrapKey) * uGlow;

        // Wet-polished waxy + glass clearcoat specular highlights
        vec3 Hkey = safeNorm(Lkey + V);
        vec3 Hfill = safeNorm(Lfill + V);
        vec3 Hrim = safeNorm(Lrim + V);
        float shinBroad = mix(58.0, 16.0, clamp(frostR * 2.0, 0.0, 1.0));
        float shinSharp = mix(240.0, 48.0, clamp(frostR * 2.0, 0.0, 1.0));
        float specKeyBroad = pow(max(dot(N, Hkey), 0.0), shinBroad);
        float specKeySharp = pow(max(dot(N, Hkey), 0.0), shinSharp);
        float specFill = pow(max(dot(N, Hfill), 0.0), 64.0);
        float specRim = pow(max(dot(N, Hrim), 0.0), 96.0);

        float specScale = mix(1.0, 0.38, recess);
        lit += vec3(0.78, 0.99, 0.9) * specKeyBroad * 0.28 * specScale;
        lit += vec3(0.96, 1.0, 0.98) * specKeySharp * 0.85 * specScale;
        lit += vec3(0.82, 0.94, 1.0) * specFill * 0.24 * specScale;
        lit += vec3(0.86, 1.0, 0.94) * specRim * 0.55;

        // Studio softbox Schlick clearcoat rim reflection (keeps silhouette crisp on #000)
        float F0 = 0.045;
        float schlick = F0 + (1.0 - F0) * sharpFresnel;
        lit += vec3(0.68, 0.98, 0.86) * schlick * (0.72 + 0.35 * uIsEdge);

        // Frozen blue-ice tint if card is frozen
        if (uFrozen > 0.5) {
          float lum = dot(lit, vec3(0.299, 0.587, 0.114));
          lit = mix(lit, vec3(lum * 0.55, lum * 0.88, lum * 1.18) + vec3(0.06, 0.14, 0.22), 0.65);
        }

        gl_FragColor = vec4(max(lit, vec3(0.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Animated metallic AUREX specular sheen & glint sweep overlaid transparently on 3D cards.
 */
export function createCardSheenMaterial(tintHex = 0xffffff, isPortrait = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uTilt: { value: new THREE.Vector2(0, 0) },
      uTint: { value: new THREE.Color(tintHex) },
      uIntensity: { value: 1.0 },
      uPortrait: { value: isPortrait ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform vec2 uTilt;
      uniform vec3 uTint;
      uniform float uIntensity;
      uniform float uPortrait;

      void main() {
        // Periodic luxury diagonal glint sweep across the full card face every ~3.8s
        float cycle = fract(uTime * 0.26);
        float sweepPos = -0.45 + cycle * 2.15;
        float diag = vUv.x * 0.88 + vUv.y * 0.42;
        float dist = abs(diag - sweepPos);
        float broad = exp(-dist * dist * 46.0);
        float crisp = exp(-dist * dist * 520.0);
        float windowFade = smoothstep(0.0, 0.08, cycle) * (1.0 - smoothstep(0.62, 0.78, cycle));
        float sweep = (broad * 0.14 + crisp * 0.28) * windowFade;

        // Interactive tilt specular reflection band
        float tiltPos = 0.58 + uTilt.x * 0.34 - uTilt.y * 0.18;
        float tDist = abs((vUv.x * 0.75 + vUv.y * 0.35) - tiltPos);
        float tiltBand = exp(-tDist * tDist * 28.0) * 0.09;

        // Focused animated AUREX wordmark glint region (top-left on landscape, top-right on portrait)
        vec2 wordCenter = uPortrait > 0.5 ? vec2(0.76, 0.86) : vec2(0.16, 0.83);
        vec2 wd = (vUv - wordCenter) * vec2(uPortrait > 0.5 ? 5.2 : 4.2, 12.0);
        float wordMask = exp(-dot(wd, wd) * 1.4);
        float wCycle = fract(uTime * 0.42 + 0.18);
        float wPos = (wordCenter.x - 0.16) + wCycle * 0.36;
        float wDx = vUv.x - wPos;
        float wBeam = exp(-(wDx * wDx) * 900.0);
        float wFade = smoothstep(0.0, 0.15, wCycle) * (1.0 - smoothstep(0.7, 0.92, wCycle));
        float wordGlint = wordMask * wBeam * wFade * 0.65;

        // Razor-thin traveling edge-border sparkle pulse
        float edgeD = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float borderLine = 1.0 - smoothstep(0.004, 0.014, edgeD);
        float borderWave = 0.5 + 0.5 * sin(uTime * 1.8 + vUv.x * 5.0 - vUv.y * 4.0);
        float borderGlow = borderLine * pow(max(borderWave, 0.0), 4.0) * 0.22;

        float total = (sweep + tiltBand + wordGlint + borderGlow) * uIntensity;
        vec3 col = mix(uTint, vec3(1.0, 0.98, 0.94), clamp(crisp + wordGlint, 0.0, 0.8));
        gl_FragColor = vec4(col * total, clamp(total, 0.0, 0.85));
      }
    `,
  });
}


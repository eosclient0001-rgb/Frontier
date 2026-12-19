/**
 * PORTED Terrain Studio v2 GPU Erosion Engine (see ../../terrain-studio-original/ for the original 5079e133 version
 * with the full legacy renderer/visuals & stack pipeline, and ../../TERRAIN_STUDIO_PORT_AUDIT.md for port audit).
 * Source: egoistinbox-hue/Frontier @ arena/3251b1d1-frontier (Experimental/TerrainWorldEditor/, commit 5d20e14d).
 *
 * WebGL2 GPGPU Multi-Process Terrain Simulation Engine (Ported 1:1 from `5079e13` `GpuErosionEngine`).
 *
 * Runs directly on the shared WebGL2 context of `TerrainOceanViewport` (or a standalone WebGL2 canvas):
 *   - Ping-pong RGBA32F terrainTex (bedrock, coarseSed, fineSed, water), fluxTex, snowTex, chemTex,
 *     frostTex, mineralTex, obstacleTex, velocityFieldTex, and 32,768 Lagrangian GPU particles.
 *   - Supports both `5079e13` procedural landscape presets (`terrainType 0..18`) AND direct upload
 *     from any authored `TerrainRegion` thin-slab SDF heightfield (`uploadRegionRuntime`).
 *   - Supports Simulation Seasons (`rain`, `snow`, `wind`, `rockfall`, `chemical` one-by-one or
 *     simultaneous), `SeasonalClimate`, `FrostWeathering` (8 cryo processes), `WindRegime`,
 *     16-bed `StratigraphicColumn`, and 6-DOF 3D SDF `RockCalvingSystem`.
 *   - Pure-SDF viewport renders directly from GPU textures with ZERO live polygon meshes;
 *     `readbackToRegionRuntime(region)` is called strictly on Bake / Mesh Export!
 */

import {
  DEFAULT_EROSION_PARAMS,
  EMITTER_MODES,
  EROSION_LANDSCAPES,
  getVegetationDefaultsForLandscape,
} from './ErosionPresets5079.js';
import {
  CHEM_WEATHER_FRAG,
  FROST_DAMAGE_FRAG,
  FULLSCREEN_VERT,
  GPU_UPLOAD_TERRAIN_FRAG,
  GRASS_INSTANCE_FRAG,
  GRASS_INSTANCE_SCALED_VERT,
  INIT_PARTICLES_FRAG,
  INIT_SNOW_FRAG,
  INIT_TERRAIN_FRAG,
  MINERAL_ACCUM_FRAG,
  PARTICLE_RENDER_FRAG,
  PARTICLE_RENDER_VERT,
  PARTICLE_SCATTER_FRAG,
  PARTICLE_SCATTER_VERT,
  PARTICLE_STEP_FRAG,
  PROCEDURAL_MODIFIER_FRAG,
  ROCK_IMPRINT_FRAG,
  ROCK_INSTANCE_FRAG,
  ROCK_INSTANCE_VERT,
  ROCK_OBSTACLE_FRAG,
  ROCK_TERRAIN_COUPLE_FRAG,
  SIM_TELEMETRY_FRAG,
  SKY_BG_FRAG,
  SNOW_CRYO_FRAG,
  TERRAIN_INTEGRATE_FRAG,
  TERRAIN_RENDER_FRAG,
  TERRAIN_RENDER_MASKED_FRAG,
  TERRAIN_RENDER_VERT,
  THERMAL_TALUS_FRAG,
  WATER_FLUX_FRAG,
} from './ErosionShaders5079.js';
import { MAX_GRASS_TUFTS, buildGrassTuftMesh } from './GrassSystem5079.js';
import {
  createSnowEffectPreset,
  deriveSnowEffectWeights,
  normalizeFrostParams,
  normalizeSnowEffects,
  snowmeltCycleAtStep,
} from './FrostWeathering.js';
import { RockCalvingSystem } from './RockCalving5079.js';
import {
  climateDefaultsForLandscape,
  seasonalClimateAt,
} from './SeasonalClimate.js';
import {
  createStrataColumnPreset,
  normalizeStrataColumn,
  packStrataColumnUniforms,
} from './StratigraphicColumn.js';
import { effectiveWindAzimuthAtStep, windCyclesAtStep, windShiftOffsetDeg } from './WindRegime.js';

export const PART_TEX_W = 512;
export const PART_TEX_H = 256; // Up to 131,072 GPU particle slots (4x original 32,768 for large boxes)
export const MAX_GPU_PARTICLES = PART_TEX_W * PART_TEX_H;
const REF_DOMAIN_AREA_M2 = 500.0 * 500.0;
const TELEMETRY_RES = 64;

// Shared per-WebGL2RenderingContext cache: compiled shader programs, cached uniform locations,
// shared emptyVao, dummy 1x1 texture, LOD terrain plinth VAOs, 3D grass tuft VAO, and rock atlas VAO.
// Lets dozens/hundreds of terrain regions in a single infinite document compile shaders ONCE!
const SHARED_GL_CACHE = new WeakMap();

function getCachedUniformLoc(gl, prog, name) {
  if (!prog) return null;
  let map = prog.__uLocs;
  if (!map) {
    map = new Map();
    prog.__uLocs = map;
  }
  let loc = map.get(name);
  if (loc === undefined) {
    loc = gl.getUniformLocation(prog, name);
    map.set(name, loc);
  }
  return loc;
}

function getSharedGlResources(gl) {
  let shared = SHARED_GL_CACHE.get(gl);
  if (shared) return shared;
  const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = dbgInfo ? String(gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
  const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(renderer + ' ' + String(gl.getParameter(gl.RENDERER) || ''));
  shared = {
    isSoftwareGl,
    programs: null,
    emptyVao: null,
    dummyZeroTex: null,
    terrainVaos: new Map(),
    grassVao: null,
    grassIndexCount: 0,
    rockVao: null,
    rockInstVbo: null,
    rockSdfTex: null,
  };
  SHARED_GL_CACHE.set(gl, shared);
  return shared;
}

function getSharedTerrainVao(gl, shared, gridN) {
  const n = Math.max(16, Math.min(2048, gridN | 0));
  const hit = shared.terrainVaos.get(n);
  if (hit) return hit;

  // Keep VRAM bounded when switching between multiple high-res (>= 768) meshes
  if (n >= 768) {
    for (const [k, old] of shared.terrainVaos.entries()) {
      if (k >= 768 && k !== n) {
        if (old.vao) gl.deleteVertexArray(old.vao);
        if (old.vbo) gl.deleteBuffer(old.vbo);
        if (old.ibo) gl.deleteBuffer(old.ibo);
        shared.terrainVaos.delete(k);
      }
    }
  }

  // (N + 2) x (N + 2) grid with outer 1-vertex skirt ring dropped to y = 0 (exact 5079 plinth!)
  const M = n + 2;
  const uvs = new Float32Array(M * M * 2);
  let ptr = 0;
  for (let z = 0; z < M; z++) {
    const v = z === 0 ? -0.002 : z === M - 1 ? 1.002 : (z - 1) / (n - 1);
    for (let x = 0; x < M; x++) {
      const u = x === 0 ? -0.002 : x === M - 1 ? 1.002 : (x - 1) / (n - 1);
      uvs[ptr++] = u;
      uvs[ptr++] = v;
    }
  }
  const quadCount = (M - 1) * (M - 1);
  const indices = new Uint32Array(quadCount * 6);
  let ip = 0;
  for (let z = 0; z < M - 1; z++) {
    for (let x = 0; x < M - 1; x++) {
      const i00 = z * M + x;
      const i10 = i00 + 1;
      const i01 = i00 + M;
      const i11 = i01 + 1;
      indices[ip++] = i00; indices[ip++] = i01; indices[ip++] = i10;
      indices[ip++] = i10; indices[ip++] = i01; indices[ip++] = i11;
    }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, uvs, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const entry = { vao, vbo, ibo, indexCount: indices.length, triangles: quadCount * 2, n };
  shared.terrainVaos.set(n, entry);
  return entry;
}

function getSharedGrassVao(gl, shared) {
  if (shared.grassVao) return shared;
  const tuft = buildGrassTuftMesh();
  shared.grassIndexCount = tuft.indexCount;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, tuft.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const nrmBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, nrmBuf);
  gl.bufferData(gl.ARRAY_BUFFER, tuft.normals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  const metaBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, metaBuf);
  gl.bufferData(gl.ARRAY_BUFFER, tuft.bladeMeta, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tuft.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  shared.grassVao = vao;
  return shared;
}

function getSharedRockResources(gl, shared, atlas) {
  if (shared.rockVao && shared.rockSdfTex) return shared;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, atlas.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const nrmBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, nrmBuf);
  gl.bufferData(gl.ARRAY_BUFFER, atlas.normals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  const mskBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mskBuf);
  gl.bufferData(gl.ARRAY_BUFFER, atlas.masks, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
  const instVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
  gl.bufferData(gl.ARRAY_BUFFER, 512 * 16 * 4, gl.DYNAMIC_DRAW);
  const stride = 16 * 4;
  for (let k = 0; k < 4; k++) {
    gl.enableVertexAttribArray(3 + k);
    gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, stride, k * 16);
    gl.vertexAttribDivisor(3 + k, 1);
  }
  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, atlas.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  shared.rockVao = vao;
  shared.rockInstVbo = instVbo;
  shared.rockSdfTex = createDataTexture(
    gl,
    atlas.sdfTexWidth,
    atlas.sdfTexHeight,
    gl.RGBA32F,
    gl.RGBA,
    gl.FLOAT,
    atlas.sdfTexData
  );
  return shared;
}

export const TERRAIN_RESOLUTION_OPTIONS = Object.freeze([256, 512, 768, 1024, 2048, 4096]);

export const SIM_PROCESS_DEFS = Object.freeze([
  { id: 'hydraulic', flag: 'simHydraulicPlaying', label: 'Rain & Runoff', short: 'Rain', layerTypes: ['sim-hydraulic'] },
  { id: 'cryo', flag: 'simCryoPlaying', label: 'Snow & Frost', short: 'Snow', layerTypes: ['sim-cryo-frost'] },
  { id: 'wind', flag: 'simWindPlaying', label: 'Wind & Saltation', short: 'Wind', layerTypes: ['sim-wind'] },
  { id: 'rockfall', flag: 'simRockfallPlaying', label: 'Talus & Rockfall', short: 'Rockfall', layerTypes: ['sim-thermal-fracture', 'rock-placement'] },
  { id: 'chemical', flag: 'simChemicalPlaying', label: 'Chemical Weathering', short: 'Chemical', layerTypes: ['sim-chemical'] },
]);

export function normalizeTerrainResolution(value, fallback = 512) {
  const n = Number(value);
  if (TERRAIN_RESOLUTION_OPTIONS.includes(n)) return n;
  return TERRAIN_RESOLUTION_OPTIONS.includes(Number(fallback)) ? Number(fallback) : 512;
}

function compileShader(gl, type, source, label) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`[GpuErosion5079 ${label}] Shader compile error:\n${log}`);
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, `${label}:VS`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, `${label}:FS`);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`[GpuErosion5079 ${label}] Program link error:\n${log}`);
  }
  return prog;
}

function createDataTexture(gl, w, h, internalFormat, format, type, data = null, linear = false) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, data);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

function createFbo(gl, textures) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const drawBuffers = [];
  for (let i = 0; i < textures.length; i++) {
    const att = gl.COLOR_ATTACHMENT0 + i;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, att, gl.TEXTURE_2D, textures[i], 0);
    drawBuffers.push(att);
  }
  gl.drawBuffers(drawBuffers);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error(`[GpuErosion5079 FBO] Incomplete WebGL2 FBO: 0x${status.toString(16)}`);
  }
  return fbo;
}

export class GpuErosionEngine5079 {
  constructor(glOrCanvas, onTelemetry = null, options = {}) {
    if (onTelemetry && typeof onTelemetry === 'object') {
      options = onTelemetry;
      onTelemetry = typeof options.onTelemetry === 'function' ? options.onTelemetry : null;
    }
    this.onTelemetry = typeof onTelemetry === 'function' ? onTelemetry : null;
    if (glOrCanvas && typeof glOrCanvas.createTexture === 'function') {
      this.gl = glOrCanvas;
      this.canvas = glOrCanvas.canvas || null;
      this._ownsGl = false;
    } else if (glOrCanvas && typeof glOrCanvas.getContext === 'function') {
      this.canvas = glOrCanvas;
      this.gl = glOrCanvas.getContext('webgl2', {
        antialias: true,
        alpha: false,
        depth: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      this._ownsGl = true;
    } else {
      throw new Error('GpuErosionEngine5079 requires a WebGL2RenderingContext or Canvas.');
    }

    const gl = this.gl;
    if (!gl) throw new Error('WebGL2 is required for GpuErosionEngine5079.');
    const extColorFloat = gl.getExtension('EXT_color_buffer_float');
    if (!extColorFloat) throw new Error('EXT_color_buffer_float is required for float32 GPGPU erosion.');
    this.hasFloatBlend = Boolean(gl.getExtension('EXT_float_blend'));
    this.hasFloatLinear = Boolean(gl.getExtension('OES_texture_float_linear'));

    const maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
    const requestedRaw = options.gridSize ?? options.gridRes ?? options.terrainResolution ?? DEFAULT_EROSION_PARAMS.gridSize;
    const requestedGridSize = Math.min(maxTexSize, normalizeTerrainResolution(requestedRaw, 512));
    this.gridRes = requestedGridSize;

    this._shared = getSharedGlResources(gl);
    this._isSoftwareGl = options.isSoftwareGl !== undefined ? !!options.isSoftwareGl : this._shared.isSoftwareGl;
    this.partTexW = PART_TEX_W;
    this.partTexH = this._isSoftwareGl ? 128 : PART_TEX_H;
    if (Number.isFinite(options.maxParticles) && options.maxParticles > 0) {
      this.partTexH = Math.max(64, Math.min(PART_TEX_H, Math.ceil(options.maxParticles / this.partTexW)));
    }
    this.maxParticles = this.partTexW * this.partTexH;

    this.params = { ...DEFAULT_EROSION_PARAMS, gridSize: requestedGridSize, autoScaleParticleDensity: true };
    if (options.worldSpan > 0) this.params.worldSpan = options.worldSpan;
    this.regionSpanX = this.params.worldSpan;
    this.regionSpanZ = this.params.worldSpan;
    this.hasRegionMask = false;
    this.params.snowEffects = createSnowEffectPreset(DEFAULT_EROSION_PARAMS.snowEffectPreset).effects;
    this.params.strataBeds = createStrataColumnPreset(DEFAULT_EROSION_PARAMS.strataColumnPreset);
    Object.assign(this.params, getVegetationDefaultsForLandscape(this.params.landscape));

    this._strataColumnCacheKey = '';
    this._strataColumnCache = null;
    this._strataFastSig = null;
    this._hadLayerOverride = Object.create(null);

    this.playing = false;
    this.seasonMode = 'seasons'; // 'seasons' | 'simultaneous'
    this.activeSeason = 'all';   // 'hydraulic' | 'cryo' | 'wind' | 'rockfall' | 'chemical' | 'all'
    this.stepCount = 0;
    this.cryoStepCount = 0;
    this.climateElapsedYears = 0;
    this.climateRunStartYears = 0;
    this.climateRunActive = false;
    this.climateRunCompleted = false;
    this._seasonalClimateSuppressed = false;
    this.hasGpuSourceFromRegion = false;
    this.sourceBaseFloorY = 0;
    this.simBuffersReady = false;
    this._particlesSeeded = false;
    this._lastStepMs = 0;

    this._tmpMat4 = new Float32Array(16);
    this._tmpEye = [0, 0, 0];
    this._pbo = null;
    this._pboSync = null;
    this._pboPending = false;
    this._pboPhase = 0; // 0=terrain, 1=snow, 2=frost
    this._pboBytes = TELEMETRY_RES * TELEMETRY_RES * 4 * 4;
    this._lastTelemetryStep = -999;

    this.stormTarget = [0, 0];
    this.pointerWorldXZ = [0, 0];
    this.brushDown = false;

    this.rockCalving = new RockCalvingSystem();

    this.telemetry = {
      steps: 0,
      gridRes: this.gridRes,
      particles: this.params.particleCount,
      effectiveParticles: this.params.particleCount,
      erodedVolumeM3: 0,
      coarseSedM3: 0,
      fineSedM3: 0,
      waterVolumeM3: 0,
      boulders: 0,
      climateYear: 1,
      climateSeason: 'Seasonal climate off',
      seasonName: 'Seasonal climate off',
      climateDate: '',
      climateElapsedYears: 0,
      climateTargetYears: 0,
      climateRunProgress: 0,
      climateRegime: '',
      climateTemperatureC: 0,
      climateEnabled: (this.params.seasonalClimateMode ?? 1) > 0,
      densityPerKm2: 0,
    };

    this._initPrograms();
    this._initBuffersAndTextures();
    this._initRockSdfTexture();
    if (!options.deferSimBuffers) {
      this._ensureSimBuffers();
    }
  }

  _u(prog, name) {
    return getCachedUniformLoc(this.gl, prog, name);
  }

  getEffectiveParticleCount() {
    const p = this.params;
    const base = Math.max(1024, Math.floor(p.particleCount || DEFAULT_EROSION_PARAMS.particleCount));
    if (p.autoScaleParticleDensity === false) {
      return Math.min(this.maxParticles, base);
    }
    const area = Math.max(10000, (this.regionSpanX || p.worldSpan) * (this.regionSpanZ || p.worldSpan));
    const scale = Math.max(0.25, area / REF_DOMAIN_AREA_M2);
    return Math.min(this.maxParticles, Math.max(1024, Math.round(base * scale)));
  }

  _initPrograms() {
    const gl = this.gl;
    const shared = this._shared;
    if (!shared.programs) {
      const mk = (vs, fs, label) => createProgram(gl, vs, fs, label);
      shared.programs = {
        progInitTerrain: mk(FULLSCREEN_VERT, INIT_TERRAIN_FRAG, 'InitTerrain'),
        progProceduralMod: mk(FULLSCREEN_VERT, PROCEDURAL_MODIFIER_FRAG, 'ProceduralModifier'),
        progUploadTerrain: mk(FULLSCREEN_VERT, GPU_UPLOAD_TERRAIN_FRAG, 'UploadTerrain'),
        progInitSnow: mk(FULLSCREEN_VERT, INIT_SNOW_FRAG, 'InitSnow'),
        progInitParticles: mk(FULLSCREEN_VERT, INIT_PARTICLES_FRAG, 'InitParticles'),
        progParticleStep: mk(FULLSCREEN_VERT, PARTICLE_STEP_FRAG, 'ParticleStep'),
        progParticleScatter: mk(PARTICLE_SCATTER_VERT, PARTICLE_SCATTER_FRAG, 'ParticleScatter'),
        progWaterFlux: mk(FULLSCREEN_VERT, WATER_FLUX_FRAG, 'WaterFlux'),
        progTerrainIntegrate: mk(FULLSCREEN_VERT, TERRAIN_INTEGRATE_FRAG, 'TerrainIntegrate'),
        progSnowCryo: mk(FULLSCREEN_VERT, SNOW_CRYO_FRAG, 'SnowCryo'),
        progFrostDamage: mk(FULLSCREEN_VERT, FROST_DAMAGE_FRAG, 'FrostDamage'),
        progRockImprint: mk(FULLSCREEN_VERT, ROCK_IMPRINT_FRAG, 'RockImprint'),
        progRockObstacle: mk(FULLSCREEN_VERT, ROCK_OBSTACLE_FRAG, 'RockObstacle'),
        progRockCouple: mk(FULLSCREEN_VERT, ROCK_TERRAIN_COUPLE_FRAG, 'RockTerrainCouple'),
        progChemWeather: mk(FULLSCREEN_VERT, CHEM_WEATHER_FRAG, 'ChemWeather'),
        progMineralAccum: mk(FULLSCREEN_VERT, MINERAL_ACCUM_FRAG, 'MineralAccum'),
        progThermalTalus: mk(FULLSCREEN_VERT, THERMAL_TALUS_FRAG, 'ThermalTalus'),
        progParticleRender: mk(PARTICLE_RENDER_VERT, PARTICLE_RENDER_FRAG, 'ParticleRender'),
        progTelemetry: mk(FULLSCREEN_VERT, SIM_TELEMETRY_FRAG, 'Telemetry'),
        progSkyBg: mk(FULLSCREEN_VERT, SKY_BG_FRAG, 'SkyBg'),
        progTerrainRender: mk(TERRAIN_RENDER_VERT, TERRAIN_RENDER_FRAG, 'TerrainRender'),
        progTerrainRenderMasked: mk(TERRAIN_RENDER_VERT, TERRAIN_RENDER_MASKED_FRAG, 'TerrainRenderMasked'),
        progRockInstance: mk(ROCK_INSTANCE_VERT, ROCK_INSTANCE_FRAG, 'RockInstance'),
        progGrassInstance: mk(GRASS_INSTANCE_SCALED_VERT, GRASS_INSTANCE_FRAG, 'GrassInstance'),
      };
    }
    if (!shared.emptyVao) shared.emptyVao = gl.createVertexArray();
    if (!shared.dummyZeroTex) {
      shared.dummyZeroTex = createDataTexture(gl, 1, 1, gl.RGBA32F, gl.RGBA, gl.FLOAT, new Float32Array(4), false);
    }
    Object.assign(this, shared.programs);
    this.emptyVao = shared.emptyVao;
    this.dummyZeroTex = shared.dummyZeroTex;
    this.erosionGuideTex = null;
    this._programs = []; // Programs are shared per WebGL2 context; never deleted by per-region dispose()!
  }

  _initBuffersAndTextures() {
    const gl = this.gl;
    const R = this.gridRes;
    this._textures = [];
    this._fbos = [];
    this._scratchTextures = [];
    this._scratchFbos = [];

    const mkTex = (w, h, intFmt, fmt, type, data = null, linear = false) => {
      const t = createDataTexture(gl, w, h, intFmt, fmt, type, data, linear);
      this._textures.push(t);
      return t;
    };
    const mkFbo = (texList) => {
      const f = createFbo(gl, texList);
      this._fbos.push(f);
      return f;
    };

    // High-resolution (>1024) uses RGBA16F for snow/flux/vel to stay within browser VRAM budgets;
    // normalized [0..1] surface-attribute maps (chem/frost/mineral) always use RGBA16F (50% VRAM saved!),
    // while primary terrainTex & initialTerrainTex stay at full RGBA32F for exact physical conservation.
    const useHalfAux = R > 1024;
    const auxInt = useHalfAux ? gl.RGBA16F : gl.RGBA32F;
    const auxType = useHalfAux ? gl.HALF_FLOAT : gl.FLOAT;
    const normInt = gl.RGBA16F;
    const normType = gl.HALF_FLOAT;

    this.terrainTex = [
      mkTex(R, R, gl.RGBA32F, gl.RGBA, gl.FLOAT),
      mkTex(R, R, gl.RGBA32F, gl.RGBA, gl.FLOAT),
    ];
    this.terrainIdx = 0;

    this.initialTerrainTex = mkTex(R, R, gl.RGBA32F, gl.RGBA, gl.FLOAT);
    this.fboInitialTerrain = mkFbo([this.initialTerrainTex]);

    this.velocityFieldTex = mkTex(R, R, auxInt, gl.RGBA, auxType);

    this.snowTex = [
      mkTex(R, R, auxInt, gl.RGBA, auxType),
      mkTex(R, R, auxInt, gl.RGBA, auxType),
    ];
    this.snowIdx = 0;
    this.fboSnowClear = [mkFbo([this.snowTex[0]]), mkFbo([this.snowTex[1]])];

    this.chemTex = [
      mkTex(R, R, normInt, gl.RGBA, normType),
      mkTex(R, R, normInt, gl.RGBA, normType),
    ];
    this.chemIdx = 0;
    this.fboChem = [mkFbo([this.chemTex[0]]), mkFbo([this.chemTex[1]])];

    this.frostTex = [
      mkTex(R, R, normInt, gl.RGBA, normType),
      mkTex(R, R, normInt, gl.RGBA, normType),
    ];
    this.frostIdx = 0;
    this.fboFrost = [mkFbo([this.frostTex[0]]), mkFbo([this.frostTex[1]])];

    this.mineralTex = [
      mkTex(R, R, normInt, gl.RGBA, normType),
      mkTex(R, R, normInt, gl.RGBA, normType),
    ];
    this.mineralIdx = 0;
    this.fboMineral = [mkFbo([this.mineralTex[0]]), mkFbo([this.mineralTex[1]])];

    for (let i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboSnowClear[i]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboChem[i]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboFrost[i]);
      gl.clearColor(0, 0.05, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboMineral[i]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.fboTerrainSingle = [mkFbo([this.terrainTex[0]]), mkFbo([this.terrainTex[1]])];
    this.fboTerrainIntegrate = [
      mkFbo([this.terrainTex[0], this.velocityFieldTex]),
      mkFbo([this.terrainTex[1], this.velocityFieldTex]),
    ];

    this.fluxTex = null;
    this.fluxIdx = 0;
    this.fboFlux = null;
    this.obstacleTex = null;
    this.obstacleIdx = 0;
    this.fboRockObstacle = null;
    this.deltaTex = null;
    this.snowDeltaTex = null;
    this.fboDelta = null;
    this.partPosAge = null;
    this.partVelWater = null;
    this.partSediment = null;
    this.partExchange = null;
    this.partExchange2 = null;
    this.partIdx = 0;
    this.fboInitParticles = null;
    this.fboStepParticles = null;
    this.telemetryTex = null;
    this.fboTelemetry = null;
    this.simBuffersReady = false;
    this._particlesSeeded = false;

    this.telemetryBuf = new Float32Array(TELEMETRY_RES * TELEMETRY_RES * 4);
    this.initialSnap64 = new Float32Array(TELEMETRY_RES * TELEMETRY_RES * 4);
    this.snowSnap64 = new Float32Array(TELEMETRY_RES * TELEMETRY_RES * 4);
    this.frostSnap64 = new Float32Array(TELEMETRY_RES * TELEMETRY_RES * 4);
    this._imprintA = new Float32Array(24 * 4);
    this._imprintB = new Float32Array(24 * 4);
    this._coupleA = new Float32Array(24 * 4);
    this._coupleB = new Float32Array(24 * 4);
    this._obstA = new Float32Array(24 * 4);
    this._obstB = new Float32Array(24 * 4);
    this._obstBuiltStep = -999;
  }

  _ensureSimBuffers() {
    if (this.simBuffersReady) return;
    const gl = this.gl;
    const R = this.gridRes;
    const useHalfAux = R > 1024;
    const auxInt = useHalfAux ? gl.RGBA16F : gl.RGBA32F;
    const auxType = useHalfAux ? gl.HALF_FLOAT : gl.FLOAT;
    const mkSTex = (w, h, intFmt, fmt, type) => {
      const t = createDataTexture(gl, w, h, intFmt, fmt, type, null, false);
      this._scratchTextures.push(t);
      return t;
    };
    const mkSFbo = (texList) => {
      const f = createFbo(gl, texList);
      this._scratchFbos.push(f);
      return f;
    };

    this.fluxTex = [
      mkSTex(R, R, auxInt, gl.RGBA, auxType),
      mkSTex(R, R, auxInt, gl.RGBA, auxType),
    ];
    this.fluxIdx = 0;
    this.fboFlux = [mkSFbo([this.fluxTex[0]]), mkSFbo([this.fluxTex[1]])];

    this.obstacleTex = [
      mkSTex(R, R, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT),
      mkSTex(R, R, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT),
    ];
    this.obstacleIdx = 0;
    this.fboRockObstacle = [mkSFbo([this.obstacleTex[0]]), mkSFbo([this.obstacleTex[1]])];

    for (let i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboFlux[i]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboRockObstacle[i]);
      gl.clearColor(-1000, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const scatterInternal = (this.hasFloatBlend && !useHalfAux) ? gl.RGBA32F : gl.RGBA16F;
    const scatterType = (this.hasFloatBlend && !useHalfAux) ? gl.FLOAT : gl.HALF_FLOAT;
    this.deltaTex = mkSTex(R, R, scatterInternal, gl.RGBA, scatterType);
    this.snowDeltaTex = mkSTex(R, R, scatterInternal, gl.RGBA, scatterType);
    this.fboDelta = mkSFbo([this.deltaTex, this.snowDeltaTex]);

    const pw = this.partTexW;
    const ph = this.partTexH;
    this.partPosAge = [
      mkSTex(pw, ph, gl.RGBA32F, gl.RGBA, gl.FLOAT),
      mkSTex(pw, ph, gl.RGBA32F, gl.RGBA, gl.FLOAT),
    ];
    this.partVelWater = [
      mkSTex(pw, ph, gl.RGBA32F, gl.RGBA, gl.FLOAT),
      mkSTex(pw, ph, gl.RGBA32F, gl.RGBA, gl.FLOAT),
    ];
    this.partSediment = [
      mkSTex(pw, ph, gl.RGBA32F, gl.RGBA, gl.FLOAT),
      mkSTex(pw, ph, gl.RGBA32F, gl.RGBA, gl.FLOAT),
    ];
    this.partExchange = mkSTex(pw, ph, gl.RGBA32F, gl.RGBA, gl.FLOAT);
    this.partExchange2 = mkSTex(pw, ph, gl.RGBA32F, gl.RGBA, gl.FLOAT);
    this.partIdx = 0;

    this.fboInitParticles = [
      mkSFbo([this.partPosAge[0], this.partVelWater[0], this.partSediment[0]]),
      mkSFbo([this.partPosAge[1], this.partVelWater[1], this.partSediment[1]]),
    ];
    this.fboStepParticles = [
      mkSFbo([this.partPosAge[0], this.partVelWater[0], this.partSediment[0], this.partExchange, this.partExchange2]),
      mkSFbo([this.partPosAge[1], this.partVelWater[1], this.partSediment[1], this.partExchange, this.partExchange2]),
    ];

    this.telemetryTex = mkSTex(TELEMETRY_RES, TELEMETRY_RES, gl.RGBA32F, gl.RGBA, gl.FLOAT);
    this.fboTelemetry = mkSFbo([this.telemetryTex]);
    this.simBuffersReady = true;
    this._particlesSeeded = false;
    this._obstBuiltStep = -999;
    if (this.rockCalving) this.rockCalving.obstaclesDirty = true;
  }

  _cancelPendingPbo() {
    const gl = this.gl;
    if (!gl) return;
    if (this._pboSync) {
      gl.deleteSync(this._pboSync);
      this._pboSync = null;
    }
    this._pboPending = false;
    this._pboPhase = 0;
  }

  /**
   * Releases transient simulation scratch FBOs/textures (particles, flux, delta, obstacles, telemetry)
   * while keeping persistent rendered terrain/snow/chem/frost/mineral textures intact.
   * Ideal for paused/dormant regions in large multi-region infinite worlds!
   */
  releaseScratchBuffers() {
    if (!this.simBuffersReady) return;
    const gl = this.gl;
    this._cancelPendingPbo();
    if (this._pbo && gl) {
      gl.deleteBuffer(this._pbo);
      this._pbo = null;
    }
    if (gl) {
      for (const f of this._scratchFbos || []) gl.deleteFramebuffer(f);
      for (const t of this._scratchTextures || []) gl.deleteTexture(t);
    }
    this._scratchFbos = [];
    this._scratchTextures = [];
    this.fluxTex = null;
    this.fboFlux = null;
    this.obstacleTex = null;
    this.fboRockObstacle = null;
    this.deltaTex = null;
    this.snowDeltaTex = null;
    this.fboDelta = null;
    this.partPosAge = null;
    this.partVelWater = null;
    this.partSediment = null;
    this.partExchange = null;
    this.partExchange2 = null;
    this.fboInitParticles = null;
    this.fboStepParticles = null;
    this.telemetryTex = null;
    this.fboTelemetry = null;
    this.simBuffersReady = false;
    this._particlesSeeded = false;
  }

  _initRockSdfTexture() {
    const shared = getSharedRockResources(this.gl, this._shared, this.rockCalving.atlas);
    this.rockVao = shared.rockVao;
    this.rockInstVbo = shared.rockInstVbo;
    this.rockSdfTex = shared.rockSdfTex;
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    this.releaseScratchBuffers();
    // Shared programs, emptyVao, dummyZeroTex, terrainVaos, grassVao, and rock atlas belong to _shared!
    for (const t of this._textures || []) gl.deleteTexture(t);
    for (const f of this._fbos || []) gl.deleteFramebuffer(f);
    this._textures = [];
    this._fbos = [];
    this._programs = [];
  }

  _bindTex(prog, name, tex, unit) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex || this.dummyZeroTex);
    const loc = getCachedUniformLoc(gl, prog, name);
    if (loc) gl.uniform1i(loc, unit);
  }

  _themeCode() {
    const t = Number(this.params.materialTheme);
    return Number.isFinite(t) ? Math.max(0, Math.min(9, Math.round(t))) : 0;
  }

  _fabricCode() {
    const fab = Number(this.params.fabricMode);
    return Number.isFinite(fab) ? Math.max(0, Math.min(4, Math.round(fab))) : 0;
  }

  _getLayerVisUniforms() {
    const p = this.params;
    return [
      p.lithologyLayerEnabled === false ? 0.0 : (p.lithologyOpacity ?? 1.0),
      p.fabricLayerEnabled === false ? 0.0 : (p.fabricStrength ?? 1.0),
      (p.snowLayerEnabled === false || p.showSnow === false) ? 0.0 : (p.snowVisOpacity ?? 1.0),
      (p.waterLayerEnabled === false || !p.showWater) ? 0.0 : (p.waterVisOpacity ?? 1.0),
    ];
  }

  _getHardnessUniforms() {
    const p = this.params;
    const strikeRad = ((p.strataStrike || 0) * Math.PI) / 180;
    const dipRad = ((p.strataDip || 0) * Math.PI) / 180;
    const strataStr = p.strataLayerEnabled === false ? 0.0 : (p.strataStrength ?? 0.65);
    return {
      hardnessVec: [p.rockHardness ?? 0.55, strataStr, p.strataFreq ?? 9.0, p.faultWeakness ?? 0.55],
      strataVec: [Math.sin(strikeRad), Math.cos(strikeRad), Math.tan(dipRad), Math.max(40, p.relief || 160)],
    };
  }

  _getStrataColumnUniforms() {
    const p = this.params;
    const enabled = p.strataLayerEnabled !== false && p.strataColumnEnabled === true;
    const fast = this._strataFastSig;
    if (
      fast &&
      this._strataColumnCache &&
      fast.enabled === enabled &&
      fast.preset === p.strataColumnPreset &&
      fast.base === p.strataColumnBaseM &&
      fast.color === p.strataColumnColorStrength &&
      fast.bedsRef === p.strataBeds &&
      fast.bedsLen === (Array.isArray(p.strataBeds) ? p.strataBeds.length : -1)
    ) {
      return this._strataColumnCache;
    }
    const beds = normalizeStrataColumn(p.strataBeds, p.strataColumnPreset || DEFAULT_EROSION_PARAMS.strataColumnPreset);
    const key = JSON.stringify({
      enabled,
      preset: p.strataColumnPreset,
      base: p.strataColumnBaseM,
      color: p.strataColumnColorStrength,
      beds,
    });
    if (key !== this._strataColumnCacheKey || !this._strataColumnCache) {
      this._strataColumnCacheKey = key;
      this._strataColumnCache = packStrataColumnUniforms(beds, {
        enabled,
        presetId: p.strataColumnPreset,
        baseM: p.strataColumnBaseM ?? DEFAULT_EROSION_PARAMS.strataColumnBaseM,
        colorStrength: p.strataColumnColorStrength ?? DEFAULT_EROSION_PARAMS.strataColumnColorStrength,
      });
    }
    this._strataFastSig = {
      enabled,
      preset: p.strataColumnPreset,
      base: p.strataColumnBaseM,
      color: p.strataColumnColorStrength,
      bedsRef: p.strataBeds,
      bedsLen: Array.isArray(p.strataBeds) ? p.strataBeds.length : -1,
    };
    return this._strataColumnCache;
  }

  _bindStrataColumnUniforms(program) {
    if (!program) return;
    const gl = this.gl;
    const packed = this._getStrataColumnUniforms();
    gl.uniform4fv(this._u(program, 'uStrataColumnMeta'), packed.meta);
    gl.uniform4fv(this._u(program, 'uStrataBedsA[0]'), packed.bedsA);
    gl.uniform4fv(this._u(program, 'uStrataBedsB[0]'), packed.bedsB);
    gl.uniform4fv(this._u(program, 'uStrataBedsC[0]'), packed.bedsC);
  }

  _getSeasonalClimate(elapsedYears = this.climateElapsedYears || 0) {
    const state = seasonalClimateAt(this.params, elapsedYears, this.params.seed);
    if (!state.enabled || !this._seasonalClimateSuppressed) return state;
    return {
      ...state,
      enabled: false,
      suppressedForBake: true,
      seasonName: 'Stack bake · annual neutral',
      warmth: 0,
      astronomicalWarmth: 0,
      temperatureAnomalyC: 0,
      temperatureAmplitudeScale: 1,
      precipitationMultiplier: 1,
      rainMultiplier: 1,
      snowMultiplier: 1,
      meltMultiplier: 1,
      frostMultiplier: 1,
      moistureMultiplier: 1,
      evaporationMultiplier: 1,
      windMultiplier: 1,
      lowElevationRetention: 0.34,
      stormPulse: false,
    };
  }

  getSeasonalClimateRunState(state = this._getSeasonalClimate()) {
    const targetYears = Math.max(0, Number(state.params.climateYearsToSimulate) || 0);
    const runStartYears = Math.max(0, Number(this.climateRunStartYears) || 0);
    const runElapsedYears = Math.max(0, state.elapsedYears - runStartYears);
    const complete = state.enabled && targetYears > 0 && (this.climateRunCompleted || runElapsedYears >= targetYears - 1e-9);
    return {
      enabled: state.enabled,
      elapsedYears: state.elapsedYears,
      runStartYears,
      runElapsedYears,
      targetYears,
      targetElapsedYears: targetYears > 0 ? runStartYears + targetYears : Infinity,
      remainingYears: targetYears > 0 ? Math.max(0, targetYears - runElapsedYears) : Infinity,
      progress: targetYears > 0 ? Math.max(0, Math.min(1, runElapsedYears / targetYears)) : 0,
      active: Boolean(state.enabled && this.climateRunActive && !complete),
      complete,
    };
  }

  getSeasonalClimateState() {
    const climate = this._getSeasonalClimate();
    return { climate, run: this.getSeasonalClimateRunState(climate) };
  }

  resetSeasonalClimateClock() {
    this.climateElapsedYears = 0;
    this.climateRunStartYears = 0;
    this.climateRunActive = false;
    this.climateRunCompleted = false;
    this._syncSeasonalClimateTelemetry();
    return this.getSeasonalClimateState();
  }

  beginSeasonalClimateRun() {
    const state = this._getSeasonalClimate();
    if (!state.enabled) {
      this.climateRunActive = false;
      return this.getSeasonalClimateState();
    }
    const run = this.getSeasonalClimateRunState(state);
    if (!this.climateRunActive || run.complete) {
      this.climateRunStartYears = state.elapsedYears;
      this.climateRunCompleted = false;
    }
    this.climateRunActive = true;
    this._syncSeasonalClimateTelemetry(state);
    return this.getSeasonalClimateState();
  }

  _advanceSeasonalClimateClock() {
    const before = this._getSeasonalClimate();
    if (!before.enabled) return { climate: before, completedNow: false };
    if (!this.climateRunActive) {
      const run = this.getSeasonalClimateRunState(before);
      if (run.complete) return { climate: before, completedNow: false };
      this.climateRunActive = true;
    }
    const stepsPerYear = Math.max(1, before.params.climateStepsPerYear || 240);
    this.climateElapsedYears = Math.max(0, (this.climateElapsedYears || 0) + 1 / stepsPerYear);
    const climate = this._getSeasonalClimate();
    const run = this.getSeasonalClimateRunState(climate);
    const completedNow = Boolean(run.complete && !this.climateRunCompleted);
    if (run.complete) {
      this.climateRunCompleted = true;
      this.climateRunActive = false;
    }
    return { climate, run, completedNow };
  }

  _syncSeasonalClimateTelemetry(state = this._getSeasonalClimate()) {
    if (!this.telemetry) return state;
    const run = this.getSeasonalClimateRunState(state);
    this.telemetry.climateYear = state.year;
    this.telemetry.climateSeason = state.seasonName;
    this.telemetry.seasonName = state.seasonName;
    this.telemetry.climateEnabled = Boolean(state.enabled);
    this.telemetry.climateDayOfYear = state.dayOfYear;
    this.telemetry.climateDate = `${state.monthName} ${state.dayOfMonth}`;
    this.telemetry.climateElapsedYears = state.elapsedYears;
    this.telemetry.climateRunElapsedYears = run.runElapsedYears;
    this.telemetry.climateTargetYears = run.targetYears;
    this.telemetry.climateRunProgress = run.progress;
    this.telemetry.climateRunComplete = run.complete;
    this.telemetry.climateRegime = state.regime.label;
    this.telemetry.climateLatitudeDeg = state.params.climateLatitudeDeg;
    this.telemetry.climateTemperatureC = state.temperatureC;
    this.telemetry.climateRainFactor = state.rainFactor ?? 1.0;
    this.telemetry.climateSnowFactor = state.snowFactor ?? 1.0;
    const areaKm2 = Math.max(0.01, ((this.regionSpanX || this.params.worldSpan) * (this.regionSpanZ || this.params.worldSpan)) / 1e6);
    const effP = this.getEffectiveParticleCount();
    this.telemetry.effectiveParticles = effP;
    this.telemetry.densityPerKm2 = Math.round(effP / areaKm2);
    return state;
  }

  syncClockFrom(otherEngine) {
    if (!otherEngine || otherEngine === this) return;
    this.climateElapsedYears = otherEngine.climateElapsedYears || 0;
    this.climateRunStartYears = otherEngine.climateRunStartYears || 0;
    this.climateRunActive = Boolean(otherEngine.climateRunActive);
    this.climateRunCompleted = Boolean(otherEngine.climateRunCompleted);
    this._syncSeasonalClimateTelemetry();
  }

  setSimulationSeason(seasonId = 'all', mode = this.seasonMode) {
    this.seasonMode = mode === 'simultaneous' ? 'simultaneous' : 'seasons';
    this.activeSeason = seasonId;
    const p = this.params;
    if (seasonId === 'all' || this.seasonMode === 'simultaneous') {
      p.simHydraulicPlaying = true;
      p.simCryoPlaying = true;
      p.simWindPlaying = true;
      p.simRockfallPlaying = true;
      p.simChemicalPlaying = true;
    } else {
      p.simHydraulicPlaying = seasonId === 'hydraulic';
      p.simCryoPlaying = seasonId === 'cryo';
      p.simWindPlaying = seasonId === 'wind';
      p.simRockfallPlaying = seasonId === 'rockfall';
      p.simChemicalPlaying = seasonId === 'chemical';
    }
  }

  _getFrostUniforms() {
    const p = this.params;
    const frost = normalizeFrostParams(p);
    const derived = deriveSnowEffectWeights(normalizeSnowEffects(p.snowEffects, p.snowEffectPreset));
    const w = derived.weights;
    const ep = derived.params;
    const cryoPlaying = p.simCryoPlaying !== false;
    const seasonalClimate = this._getSeasonalClimate();
    const meltCycle = snowmeltCycleAtStep(derived, this.cryoStepCount || 0, seasonalClimate);
    const seasonalFrostYears = seasonalClimate.enabled
      ? Math.max(0, Math.min(12, frost.frostYearsPerStep * (0.30 + 0.70 * seasonalClimate.frostMultiplier)))
      : frost.frostYearsPerStep;
    const seasonalFrostMoisture = seasonalClimate.enabled
      ? Math.max(0, Math.min(1, frost.frostMoisture * seasonalClimate.moistureMultiplier))
      : frost.frostMoisture;
    const seasonalFrostMean = seasonalClimate.enabled
      ? frost.frostMeanTempC + seasonalClimate.temperatureAnomalyC
      : frost.frostMeanTempC;
    const seasonalFrostAmplitude = seasonalClimate.enabled
      ? frost.frostSeasonalAmplitudeC * seasonalClimate.temperatureAmplitudeScale
      : frost.frostSeasonalAmplitudeC;
    const active = cryoPlaying && derived.anyDamage;
    const sunAz = ((Number(p.sunAzimuth) || 0) * Math.PI) / 180;
    const sunEl = ((Number(p.sunElevation) || 28) * Math.PI) / 180;
    const sunHoriz = Math.max(0.12, Math.cos(sunEl));
    return {
      frost,
      derived,
      seasonalClimate,
      meltCycle,
      meltCycleVec: meltCycle.vec,
      active,
      anyWeathering: cryoPlaying && derived.anyWeathering,
      anyTransport: cryoPlaying && derived.anyTransport,
      domain: [this.gridRes, p.worldSpan / this.gridRes, p.worldSpan, this.stepCount || 0],
      climateA: [seasonalFrostMean, seasonalFrostAmplitude, seasonalFrostYears, frost.frostCrackDepthM],
      climateB: [frost.frostThermalDiffusivity, seasonalFrostMoisture, frost.frostSaturationPeak, frost.frostSnowInsulationM],
      effectsA: [w.segregation, w.volumetric, w.nivation, w.legacy],
      effectsB: [w.frostCreep, w.avalanche, w.glacierPlucking, active ? 1 : 0],
      release: [frost.frostDamageThreshold, frost.frostVisibleCrackMm, frost.frostPitDepthM, frost.frostPitScaleCells],
      effectParamsA: [ep.windowLowC, ep.windowHighC, ep.gradientSensitivity, ep.cycleSensitivity],
      effectParamsB: [ep.saturationFloor, ep.diurnalAmplitudeC, ep.optimalSnowDepthM, ep.snowDepthWidthM],
      effectParamsC: [frost.frostInitialDamage, 0, frost.frostDebrisRetention, ep.depthScale],
      sun: [Math.cos(sunAz) * sunHoriz, Math.sin(sunAz) * sunHoriz, Math.max(0, Math.sin(sunEl)), 0],
      integrateA: [cryoPlaying ? w.legacy : 0, cryoPlaying ? w.avalanche : 0, cryoPlaying ? w.glacierPlucking : 0, active ? 1 : 0],
      integrateB: [frost.frostDebrisRetention, ep.avalancheSlope, ep.avalancheScour, ep.legacyRetention],
      integrateC: [ep.glacierPlucking, ep.glacierAbrasion, ep.jointSensitivity, ep.legacyMarginRate],
      integrateD: [cryoPlaying ? w.snowmelt : 0, ep.runoffErosion, ep.sedimentCapacity, ep.infiltration],
      talusA: [p.simRockfallPlaying === false ? 0 : 1, cryoPlaying ? w.frostCreep : 0, cryoPlaying ? w.avalanche : 0, cryoPlaying ? w.glacierPlucking : 0],
      talusB: [ep.creepRate, ep.creepMinSlope, ep.coarseMobility, ep.avalancheEntrainment],
      talusC: [seasonalFrostYears, ep.avalancheSlope, ep.meltwashExport, cryoPlaying && derived.anyTransport ? 1 : 0],
      talusD: [cryoPlaying ? w.snowmelt : 0, ep.sedimentCapacity, ep.runoffErosion, meltCycle.meltMultiplier],
    };
  }

  _getSpeciesVisUniform() {
    const p = this.params;
    const seasonalClimate = this._getSeasonalClimate();
    const snowDerived = deriveSnowEffectWeights(normalizeSnowEffects(p.snowEffects, p.snowEffectPreset));
    const meltCycle = snowmeltCycleAtStep(snowDerived, this.cryoStepCount || 0, seasonalClimate);
    const rainWeather = !seasonalClimate.enabled
      || (Number(p.rainIntensity) || 0) * seasonalClimate.rainMultiplier >= 0.12;
    const snowRate = Math.max(0, Math.min(1, Number(p.snowfallRate) || 0));
    const snowWeather = seasonalClimate.enabled
      ? snowRate * meltCycle.snowfallMultiplier >= 0.05
      : snowRate * meltCycle.snowfallMultiplier > 0.001;
    return [
      p.showRain === false || p.simHydraulicPlaying === false || !rainWeather ? 0.0 : 1.0,
      p.showSnow === false || p.simCryoPlaying === false || !snowWeather ? 0.0 : 1.0,
      p.simWindPlaying === false ? 0.0 : 1.0,
      p.simRockfallPlaying === false ? 0.0 : 1.0,
    ];
  }

  _getClimateUniforms() {
    const p = this.params;
    const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    const snowPossible = clamp01(p.snowfallRate) * (1.0 - 0.65 * clamp01((p.snowline - 0.25) / 0.85));

    let rain = 1, snow = 0, wind = 0, rock = 0;
    if (p.emitterMode === 'glacial-blizzard') {
      rain = 0.20 + 0.25 * (1.0 - snowPossible);
      snow = 0.95 + 0.45 * snowPossible;
      wind = 0.22 + 0.30 * clamp01(p.windSpeed);
      rock = 0.05 + 0.14 * clamp01(p.rockfallRate);
    } else if (p.emitterMode === 'aeolian-wind') {
      rain = (p.dryAeolianMode || 0) > 0.35 ? 0.0 : 0.05;
      snow = 0.05 * snowPossible;
      wind = 1.05 + 0.45 * clamp01(p.windSpeed);
      rock = (p.rockfallRate || 0) > 0.28 ? (0.06 + 0.20 * clamp01(p.rockfallRate)) : 0.0;
    } else if (p.emitterMode === 'rockfall-avalanche') {
      rain = (p.dryAeolianMode || 0) > 0.5 ? 0.0 : 0.05;
      snow = 0.03 * snowPossible;
      wind = p.windSpeed > 0.02 ? 0.10 : 0.0;
      rock = 1.00 + 0.65 * clamp01(p.rockfallRate);
    } else if (p.emitterMode === 'storm-cell') {
      rain = 0.90;
      snow = 0.12 * snowPossible;
      wind = 0.14;
      rock = 0.03;
    } else if (p.emitterMode === 'sky-rain') {
      rain = 1.0;
      snow = 0.0;
      wind = 0.0;
      rock = 0.0;
    } else {
      rain = 0.58;
      snow = 0.60 * snowPossible;
      wind = 0.22 + 0.34 * clamp01(p.windSpeed);
      rock = 0.14 + 0.30 * clamp01(p.rockfallRate);
    }

    if (p.simWindPlaying !== false && (p.windSpeed ?? 0) > 0.03) {
      wind = Math.max(wind, 0.18 + 0.55 * clamp01(p.windSpeed) * (0.45 + 0.55 * clamp01(p.windSandSupply ?? DEFAULT_EROSION_PARAMS.windSandSupply)));
    }
    if (p.simCryoPlaying !== false && clamp01(p.snowfallRate) > 0.001) {
      const snowFloor = p.simHydraulicPlaying === false
        ? 0.85
        : 0.48 + 0.44 * clamp01(p.snowfallRate);
      snow = Math.max(snow, snowFloor);
    }

    if (p.simHydraulicPlaying === false) rain = 0.0;
    if (p.simCryoPlaying === false) snow = 0.0;
    if (p.simWindPlaying === false) wind = 0.0;
    if (p.simRockfallPlaying === false) rock = 0.0;
    if (clamp01(p.snowfallRate) <= 0.001) snow = 0.0;

    const seasonalClimate = this._getSeasonalClimate();
    const snowDerived = deriveSnowEffectWeights(normalizeSnowEffects(p.snowEffects, p.snowEffectPreset));
    const meltCycle = snowmeltCycleAtStep(snowDerived, this.cryoStepCount || 0, seasonalClimate);
    if (p.simCryoPlaying !== false) snow *= meltCycle.snowfallMultiplier;
    if (seasonalClimate.enabled) {
      if (p.simHydraulicPlaying !== false) rain *= seasonalClimate.rainMultiplier;
      if (p.simWindPlaying !== false) wind *= 0.35 + 0.65 * seasonalClimate.windMultiplier;
      if ((Number(p.rainIntensity) || 0) * seasonalClimate.rainMultiplier < 0.12) rain = 0.0;
      if (clamp01(p.snowfallRate) * meltCycle.snowfallMultiplier < 0.05) snow = 0.0;
    }

    const rawSum = rain + snow + wind + rock;
    const sum = Math.max(1e-4, rawSum);
    const windCycles = windCyclesAtStep(p, this.stepCount || 0);
    const effectiveWindAzimuth = effectiveWindAzimuthAtStep(p, this.stepCount || 0);
    const azRad = (effectiveWindAzimuth * Math.PI) / 180;
    const activeWind = p.simWindPlaying === false
      ? 0.0
      : clamp01(clamp01(p.windSpeed) * (seasonalClimate.enabled ? 0.45 + 0.55 * seasonalClimate.windMultiplier : 1));
    const windMag = 0.35 + 0.65 * activeWind;
    let activeSnow = p.simCryoPlaying === false ? 0.0 : clamp01(clamp01(p.snowfallRate) * meltCycle.snowfallMultiplier);
    if (seasonalClimate.enabled && activeSnow < 0.004) activeSnow = 0.0;
    const effectiveRainIntensity = p.simHydraulicPlaying === false
      ? 0.0
      : Math.max(0, Math.min(4, (Number(p.rainIntensity) || 0) * (seasonalClimate.enabled ? seasonalClimate.rainMultiplier : 1)));
    const effectiveEvaporation = (p.simHydraulicPlaying === false && p.simCryoPlaying === false)
      ? 0.0
      : Math.max(0, Math.min(1, (Number(p.evaporation) || 0) * (seasonalClimate.enabled ? seasonalClimate.evaporationMultiplier : 1)));

    return {
      anySimActive: rawSum > 1e-4 || p.simHydraulicPlaying !== false || p.simCryoPlaying !== false || p.simWindPlaying !== false || p.simRockfallPlaying !== false || p.simChemicalPlaying !== false,
      anyParticleSpecies: rawSum > 1e-4,
      speciesVec: rawSum > 1e-4 ? [rain / sum, snow / sum, wind / sum, rock / sum] : [0, 0, 0, 0],
      snowVec: [p.snowline, activeSnow, p.simCryoPlaying === false ? 0.0 : clamp01(p.glacierStrength), 0.35 + 0.9 * activeSnow],
      seasonalClimate,
      effectiveRainIntensity,
      effectiveEvaporation,
      effectiveWindSpeed: activeWind,
      meltCycle,
      meltCycleVec: meltCycle.vec,
      windVec: [Math.cos(azRad) * windMag, Math.sin(azRad) * windMag, p.simWindPlaying === false ? 0.0 : (0.25 + 0.95 * activeWind), 0.35 + 0.65 * activeWind],
      windAzimuthDeg: effectiveWindAzimuth,
      windShiftOffsetDeg: windShiftOffsetDeg(p, windCycles),
      windCycles,
      materialTheme: this._themeCode(),
    };
  }

  _getWindErosionUniforms() {
    const p = this.params;
    const clamp = (v, lo, hi, fb) => {
      const n = Number(v ?? fb);
      return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
    };
    const active = p.simWindPlaying === false ? 0.0 : 1.0;
    const gustiness = clamp(p.windGustiness, 0, 1, DEFAULT_EROSION_PARAMS.windGustiness);
    const gustPhase = 1.0 + gustiness * 0.38 * Math.sin((this.stepCount || 0) * 0.17 + (p.seed || 0) * 0.001);
    const seasonalClimate = this._getSeasonalClimate();
    const seasonalWind = seasonalClimate.enabled
      ? Math.max(0.12, Math.min(1.65, 0.45 + 0.55 * seasonalClimate.windMultiplier))
      : 1;
    const abrasion = active
      * clamp(p.windErosionRate, 0, 1.5, DEFAULT_EROSION_PARAMS.windErosionRate)
      * clamp(p.windAbrasion, 0, 1.5, DEFAULT_EROSION_PARAMS.windAbrasion)
      * gustPhase
      * seasonalWind;
    return {
      a: [
        Math.max(0, Math.min(2.4, abrasion)),
        clamp(p.windDeposition, 0, 1.5, DEFAULT_EROSION_PARAMS.windDeposition),
        clamp(p.windTurbulence, 0, 1, DEFAULT_EROSION_PARAMS.windTurbulence),
        clamp(p.windCurtainHeight, 0.03, 1, DEFAULT_EROSION_PARAMS.windCurtainHeight),
      ],
      b: [
        clamp(p.windSandSupply, 0, 1.2, DEFAULT_EROSION_PARAMS.windSandSupply),
        clamp(p.windFluting, 0, 1, DEFAULT_EROSION_PARAMS.windFluting),
        clamp(p.windStreamlining, 0, 1, DEFAULT_EROSION_PARAMS.windStreamlining),
        clamp(p.windDeflation, 0, 1.5, DEFAULT_EROSION_PARAMS.windDeflation),
      ],
    };
  }

  _chemRates() {
    const p = this.params;
    const rate = (value, fallback) => {
      const n = Number(value ?? fallback);
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    };
    const master = this._themeCode() === 7 ? 0 : rate(p.chemRate, DEFAULT_EROSION_PARAMS.chemRate);
    const seasonalClimate = this._getSeasonalClimate();
    const wetScale = seasonalClimate.enabled
      ? Math.max(0.12, Math.min(1.8, 0.35 + 0.65 * seasonalClimate.moistureMultiplier))
      : 1;
    const dryScale = seasonalClimate.enabled
      ? Math.max(0.18, Math.min(2.2, 0.45 + 0.55 * seasonalClimate.evaporationMultiplier))
      : 1;
    return {
      master,
      rust: master * rate(p.chemRust, DEFAULT_EROSION_PARAMS.chemRust) * wetScale,
      hydrolysis: master * rate(p.chemHydrolysis, DEFAULT_EROSION_PARAMS.chemHydrolysis) * wetScale,
      dissolution: master * rate(p.chemDissolution, DEFAULT_EROSION_PARAMS.chemDissolution) * wetScale,
      salt: master * rate(p.chemSalt, DEFAULT_EROSION_PARAMS.chemSalt) * dryScale,
      varnish: master * rate(p.chemVarnish, DEFAULT_EROSION_PARAMS.chemVarnish) * dryScale,
      copper: master * rate(p.chemCopper, DEFAULT_EROSION_PARAMS.chemCopper) * wetScale,
    };
  }

  applyLandscapePreset(landscapeId) {
    const preset = EROSION_LANDSCAPES[landscapeId] || EROSION_LANDSCAPES['icelandic-highlands'];
    const keep = {
      seed: this.params.seed,
      particleCount: this.params.particleCount,
      substepsPerFrame: this.params.substepsPerFrame,
      showParticles: this.params.showParticles,
      showWater: preset.defaults.showWater !== undefined ? preset.defaults.showWater : true,
      showOutcrops: this.params.showOutcrops,
      simHydraulicPlaying: this.params.simHydraulicPlaying,
      simCryoPlaying: this.params.simCryoPlaying,
      simWindPlaying: this.params.simWindPlaying,
      simRockfallPlaying: this.params.simRockfallPlaying,
      simChemicalPlaying: this.params.simChemicalPlaying,
    };
    const vegDefaults = getVegetationDefaultsForLandscape(preset.id);
    Object.assign(this.params, DEFAULT_EROSION_PARAMS, vegDefaults, preset.defaults, keep);
    Object.assign(this.params, climateDefaultsForLandscape(preset.id));
    this.params.snowEffects = createSnowEffectPreset(DEFAULT_EROSION_PARAMS.snowEffectPreset).effects;
    this.params.strataBeds = createStrataColumnPreset(DEFAULT_EROSION_PARAMS.strataColumnPreset);
    this.params.materialTheme = preset.defaults.materialTheme ?? preset.materialTheme ?? 0;
    this.params.fabricMode = preset.defaults.fabricMode ?? preset.fabricMode ?? 0;
    this.params.landscape = preset.id;
    this.hasGpuSourceFromRegion = false;
    this.resetSimulation();
  }

  _applyProceduralModifiers() {
    const gl = this.gl;
    const R = this.gridRes;
    const p = this.params;
    const mods = Array.isArray(p.proceduralModifiers) ? p.proceduralModifiers : [];
    if (mods.length === 0) return;
    gl.viewport(0, 0, R, R);
    gl.useProgram(this.progProceduralMod);
    gl.bindVertexArray(this.emptyVao);
    for (let m = 0; m < mods.length; m++) {
      const mod = mods[m];
      if (!mod || mod.enabled === false || (mod.strength ?? 1.0) <= 0.001) continue;
      const nextT = 1 - this.terrainIdx;
      this._bindTex(this.progProceduralMod, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
      gl.uniform4f(this._u(this.progProceduralMod, 'uModShape'), mod.amplitude ?? 48.0, mod.scale ?? 2.2, mod.detail ?? 0.55, mod.angle ?? 25.0);
      gl.uniform4f(this._u(this.progProceduralMod, 'uModBlend'), mod.strength ?? 0.85, mod.blendMode ?? 0, mod.maskType ?? 0, mod.seed ?? 4029);
      gl.uniform4f(this._u(this.progProceduralMod, 'uModMask'), mod.maskLow ?? 0.0, mod.maskHigh ?? 1.0, mod.maskInvert ? 1.0 : 0.0, mod.kind ?? 0);
      gl.uniform1f(this._u(this.progProceduralMod, 'uWorldSpan'), p.worldSpan);
      gl.uniform1f(this._u(this.progProceduralMod, 'uGridRes'), R);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTerrainSingle[nextT]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.terrainIdx = nextT;
    }
  }

  _seedParticlesGpu() {
    const gl = this.gl;
    const p = this.params;
    if (!this.simBuffersReady) this._ensureSimBuffers();
    const emitter = EMITTER_MODES[p.emitterMode] || EMITTER_MODES['sky-rain'];
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVao);
    gl.viewport(0, 0, this.partTexW, this.partTexH);
    gl.useProgram(this.progInitParticles);
    gl.uniform4f(
      this._u(this.progInitParticles, 'uSpawnBox'),
      p.worldSpan,
      Math.max(215.0, p.cloudHeight || 215.0),
      p.seed,
      emitter.code
    );
    gl.uniform4fv(this._u(this.progInitParticles, 'uSpeciesMix'), this._getClimateUniforms().speciesVec);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboInitParticles[0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.partIdx = 0;
    this._particlesSeeded = true;
  }

  /**
   * Initializes the GPU simulation directly from a `TerrainRegion`'s Thin-Slab SDF heightfield
   * (`Region.runtime`), preserving the user's authored 2D mask, landforms, splines, and sculpt!
   * Supports arbitrary rectangular box bounds (width != depth) and avoids blocking GPU readPixels.
   */
  uploadFromRegionRuntime(region, options = {}) {
    if (!region?.runtime?.heights) return false;
    const gl = this.gl;
    const R = this.gridRes;
    const Rt = region.runtime;
    const Nx = Rt.nx, Nz = Rt.nz;
    const p = this.params;

    const bw = Math.max(16, Number(region.bounds.width ?? region.bounds.sizeX ?? p.worldSpan) || 500);
    const bd = Math.max(16, Number(region.bounds.depth ?? region.bounds.sizeZ ?? bw) || bw);
    this.regionSpanX = bw;
    this.regionSpanZ = bd;
    // Geometric mean preserves true horizontal area for rectangular user-drawn bounds
    p.worldSpan = Math.sqrt(bw * bd);

    // Normalize relative to baseFloorY / slabBottom so bedrock >= 0 inside the GPU solver
    const baseY = Number.isFinite(Rt.baseFloorY)
      ? Rt.baseFloorY
      : (Number.isFinite(Rt.slabBottom) ? Rt.slabBottom : (region.baseFloorY ?? -18));
    this.sourceBaseFloorY = baseY;
    let maxH = 20.0;
    let anyOutside = false;
    const srcRgba = new Float32Array(Nx * Nz * 4);
    const covArr = Rt.coverage || Rt.mask || null;
    const isAeolianDry = (Number(p.dryAeolianMode) || 0) > 0.35 || p.emitterMode === 'aeolian-wind';
    const sandSupplyAmt = Math.max(0.15, Math.min(1.5, Number(p.windSandSupply ?? 0.85)));
    let maxSedSeen = 0;
    if (Rt.sediment) {
      for (let i = 0; i < Nx * Nz; i++) if (Rt.sediment[i] > maxSedSeen) maxSedSeen = Rt.sediment[i];
    }
    const seedLooseSand = isAeolianDry && !Rt.fineSand && maxSedSeen < 0.12;
    const cellX = bw / Math.max(1, Nx - 1);
    const cellZ = bd / Math.max(1, Nz - 1);
    const seedInt = (Number(p.seed) || 4029) | 0;
    for (let i = 0; i < Nx * Nz; i++) {
      const cov = covArr ? covArr[i] : 1.0;
      if (cov <= 0.001) {
        anyOutside = true;
        continue; // Keep strictly outside drawn mask at 0 without double-attenuating feathered coasts
      }
      const hTotal = Math.max(0, Rt.heights[i] - baseY);
      const sed = Rt.sediment ? Math.max(0, Rt.sediment[i]) : 0;
      const bed = Rt.bedrock ? Math.max(0, Rt.bedrock[i] - baseY) : Math.max(0, hTotal - sed);
      const wat = Rt.water ? Math.max(0, Rt.water[i]) : (Rt.waterChannel ? Math.max(0, Rt.waterChannel[i] - 0.22) * 1.4 : 0);
      const coarse = Rt.coarseTalus ? Math.max(0, Rt.coarseTalus[i]) : sed * 0.55;
      let fine = Rt.fineSand ? Math.max(0, Rt.fineSand[i]) : sed * 0.45;
      if (seedLooseSand && wat < 0.02) {
        // Seed a physically uniform loose sand sheet with tiny unbiased deterministic
        // micro-grain jitter (no sine waves) so real GPU saltation can nucleate dunes.
        const ix = i % Nx;
        const iz = (i - ix) / Nx;
        const hL = Rt.heights[iz * Nx + Math.max(0, ix - 1)];
        const hR = Rt.heights[iz * Nx + Math.min(Nx - 1, ix + 1)];
        const hD = Rt.heights[Math.max(0, iz - 1) * Nx + ix];
        const hU = Rt.heights[Math.min(Nz - 1, iz + 1) * Nx + ix];
        const gx = (hR - hL) / (2 * cellX);
        const gz = (hU - hD) / (2 * cellZ);
        const slope = Math.hypot(gx, gz);
        const flatMask = Math.max(0, Math.min(1, 1.0 - (slope - 0.28) / 0.55));
        let h = Math.imul(ix ^ seedInt, 374761393) + Math.imul(iz, 668265263);
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        const jitter = (((h ^ (h >>> 16)) >>> 0) / 4294967295 - 0.5) * 0.08;
        fine += Math.max(0, (1.85 + jitter) * flatMask * sandSupplyAmt);
      }
      srcRgba[i * 4] = bed;
      srcRgba[i * 4 + 1] = coarse;
      srcRgba[i * 4 + 2] = fine;
      srcRgba[i * 4 + 3] = wat;
      const top = bed + coarse + fine;
      if (top > maxH) maxH = top;
    }
    this.hasRegionMask = anyOutside;
    if (this.rockCalving) {
      this.rockCalving.rocks.length = 0;
      this.rockCalving.obstaclesDirty = true;
    }
    p.relief = Math.max(40, maxH);
    p.cloudHeight = Math.max(215.0, p.relief * 1.28);

    // Downsample srcRgba straight into initialSnap64 (avoids blocking gl.readPixels on region upload!)
    for (let sz = 0; sz < TELEMETRY_RES; sz++) {
      const iz = Math.min(Nz - 1, Math.floor((sz / TELEMETRY_RES) * Nz));
      for (let sx = 0; sx < TELEMETRY_RES; sx++) {
        const ix = Math.min(Nx - 1, Math.floor((sx / TELEMETRY_RES) * Nx));
        const si = (iz * Nx + ix) * 4;
        const di = (sz * TELEMETRY_RES + sx) * 4;
        this.initialSnap64[di] = srcRgba[si];
        this.initialSnap64[di + 1] = srcRgba[si + 1];
        this.initialSnap64[di + 2] = srcRgba[si + 2];
        this.initialSnap64[di + 3] = srcRgba[si + 3];
      }
    }

    const srcTex = createDataTexture(gl, Nx, Nz, gl.RGBA32F, gl.RGBA, gl.FLOAT, srcRgba, false);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVao);
    gl.viewport(0, 0, R, R);

    gl.useProgram(this.progUploadTerrain);
    this._bindTex(this.progUploadTerrain, 'uSourceTex', srcTex, 0);
    gl.uniform4f(this._u(this.progUploadTerrain, 'uSourceParams'), Nx, Nz, R, 0.0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTerrainSingle[0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.terrainIdx = 0;

    gl.deleteTexture(srcTex);

    this._applyProceduralModifiers();

    // Copy into initialTerrainTex for telemetry / cut-fill / reset reference
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fboTerrainSingle[this.terrainIdx]);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fboInitialTerrain);
    gl.blitFramebuffer(0, 0, R, R, 0, 0, R, R, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);

    this.hasGpuSourceFromRegion = true;
    this._postResetInit(options.keepPlaying === true, {
      previewOnly: options.previewOnly === true,
      skipInitialReadback: true,
    });
    return true;
  }

  resetSimulation() {
    const gl = this.gl;
    const R = this.gridRes;
    const p = this.params;
    this.resetSeasonalClimateClock();
    const preset = EROSION_LANDSCAPES[p.landscape] || EROSION_LANDSCAPES['layered-plateau'] || EROSION_LANDSCAPES['icelandic-highlands'];
    this.regionSpanX = p.worldSpan;
    this.regionSpanZ = p.worldSpan;
    this.hasRegionMask = false;
    p.cloudHeight = Math.max(215.0, (p.relief || 160) * 1.28);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVao);

    gl.useProgram(this.progInitTerrain);
    gl.uniform4f(
      this._u(this.progInitTerrain, 'uInitParams'),
      p.relief,
      p.roughness,
      preset.terrainType,
      p.seed
    );
    gl.uniform1f(this._u(this.progInitTerrain, 'uWorldSpan'), p.worldSpan);
    gl.viewport(0, 0, R, R);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTerrainSingle[0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.terrainIdx = 0;
    this.sourceBaseFloorY = 0;

    this._applyProceduralModifiers();

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fboTerrainSingle[this.terrainIdx]);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fboInitialTerrain);
    gl.blitFramebuffer(0, 0, R, R, 0, 0, R, R, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);

    this._postResetInit(false, { previewOnly: false, skipInitialReadback: false });
  }

  seedInitialSnow() {
    const gl = this.gl;
    const R = this.gridRes;
    const p = this.params;
    const { strataVec } = this._getHardnessUniforms();
    const cellSize = p.worldSpan / R;

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, R, R);
    gl.useProgram(this.progInitSnow);
    gl.bindVertexArray(this.emptyVao);
    this._bindTex(this.progInitSnow, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
    gl.uniform4f(this._u(this.progInitSnow, 'uCryoParams'), R, cellSize, 0.085, p.worldSpan);
    gl.uniform4fv(
      this._u(this.progInitSnow, 'uClimate'),
      [p.snowline, Math.max(0, Math.min(1, p.snowfallRate || 0)), Math.max(0, Math.min(1, p.glacierStrength || 0)), 0.8]
    );
    gl.uniform4fv(this._u(this.progInitSnow, 'uStrataOrient'), strataVec);
    gl.uniform1f(this._u(this.progInitSnow, 'uSeed'), p.seed);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboSnowClear[this.snowIdx]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  stepThermalTalusOnly(passes = 1) {
    this._ensureSimBuffers();
    const gl = this.gl;
    const R = this.gridRes;
    const p = this.params;
    const cellSize = p.worldSpan / R;
    const { hardnessVec, strataVec } = this._getHardnessUniforms();
    this._ensureRockObstacles();

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, R, R);
    gl.useProgram(this.progThermalTalus);
    gl.bindVertexArray(this.emptyVao);
    gl.uniform4f(this._u(this.progThermalTalus, 'uTalusParams'), R, cellSize, p.talusAngle, p.worldSpan);
    gl.uniform4fv(this._u(this.progThermalTalus, 'uHardnessParams'), hardnessVec);
    gl.uniform4fv(this._u(this.progThermalTalus, 'uStrataOrient'), strataVec);
    this._bindStrataColumnUniforms(this.progThermalTalus);
    const frostU = this._getFrostUniforms();
    const talusA = [...frostU.talusA];
    talusA[0] = 1;
    gl.uniform4fv(this._u(this.progThermalTalus, 'uFrostTalusA'), talusA);
    gl.uniform4fv(this._u(this.progThermalTalus, 'uFrostTalusB'), frostU.talusB);
    gl.uniform4fv(this._u(this.progThermalTalus, 'uFrostTalusC'), frostU.talusC);
    gl.uniform4fv(this._u(this.progThermalTalus, 'uFrostTalusD'), frostU.talusD);
    gl.uniform1f(this._u(this.progThermalTalus, 'uDryAeolian'), p.dryAeolianMode || 0.0);
    gl.uniform1f(this._u(this.progThermalTalus, 'uSeed'), p.seed);

    for (let i = 0; i < passes; i++) {
      const nextTalus = 1 - this.terrainIdx;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTerrainSingle[nextTalus]);
      this._bindTex(this.progThermalTalus, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
      this._bindTex(this.progThermalTalus, 'uRockObstacleTex', this.obstacleTex[this.obstacleIdx], 1);
      this._bindTex(this.progThermalTalus, 'uSnowTex', this.snowTex[this.snowIdx], 2);
      this._bindTex(this.progThermalTalus, 'uFrostTex', this.frostTex[this.frostIdx], 3);
      this._bindTex(this.progThermalTalus, 'uErosionGuideTex', this.erosionGuideTex || this.dummyZeroTex, 4);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.terrainIdx = nextTalus;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
  }

  _postResetInit(keepPlaying = false, opts = {}) {
    const gl = this.gl;
    const R = this.gridRes;
    const p = this.params;
    const previewOnly = opts.previewOnly === true;
    const skipInitialReadback = opts.skipInitialReadback === true;
    this._cancelPendingPbo();

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVao);

    if (this.simBuffersReady && this.fboFlux) {
      for (let i = 0; i < 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboFlux[i]);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      this.fluxIdx = 0;
    }

    this.snowIdx = 0;
    this.seedInitialSnow();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboSnowClear[1]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    this.seedDefaultMineralField();
    this.seedChemicalWeathering();
    this.seedFrostWeathering();

    if (!previewOnly) {
      this._ensureSimBuffers();
      this._seedParticlesGpu();
      if (!skipInitialReadback) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTelemetry);
        gl.viewport(0, 0, TELEMETRY_RES, TELEMETRY_RES);
        gl.useProgram(this.progTelemetry);
        this._bindTex(this.progTelemetry, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
        gl.uniform1f(this._u(this.progTelemetry, 'uGridRes'), R);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, 0, TELEMETRY_RES, TELEMETRY_RES, gl.RGBA, gl.FLOAT, this.initialSnap64);
        this._readSnowSnapshot64();
        this._readFrostSnapshot64();
      } else {
        this.snowSnap64.fill(0);
        this.frostSnap64.fill(0);
      }
    } else {
      this._particlesSeeded = false;
      this.snowSnap64.fill(0);
      this.frostSnap64.fill(0);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);

    if (p.showOutcrops !== false) {
      this.rockCalving.updateTerrainSnapshot(this.initialSnap64, TELEMETRY_RES, p.worldSpan, this.snowSnap64, this.frostSnap64);
      this.rockCalving.seedForLandscape(p);
    } else if (this.rockCalving.rocks.length > 0) {
      this.rockCalving.rocks.length = 0;
    }

    let initWaterSum = 0;
    for (let i = 0; i < this.initialSnap64.length; i += 4) initWaterSum += this.initialSnap64[i + 3];
    const cellAreaSample = ((this.regionSpanX || p.worldSpan) * (this.regionSpanZ || p.worldSpan)) / (TELEMETRY_RES * TELEMETRY_RES);

    this.stepCount = 0;
    this.cryoStepCount = 0;
    this._lastTelemetryStep = 0;
    if (!keepPlaying) this.playing = false;
    this._obstBuiltStep = -999;
    this.telemetry.steps = 0;
    this.telemetry.gridRes = R;
    this.telemetry.erodedVolumeM3 = 0;
    this.telemetry.coarseSedM3 = 0;
    this.telemetry.fineSedM3 = 0;
    this.telemetry.waterVolumeM3 = Math.round(initWaterSum * cellAreaSample);
    this.telemetry.boulders = this.rockCalving.rocks.length;
    this.telemetry.particles = this.getEffectiveParticleCount();
    this._syncSeasonalClimateTelemetry();
    if (this.onTelemetry) this.onTelemetry(this.telemetry);
  }

  _clearMineralField() {
    const gl = this.gl;
    gl.viewport(0, 0, this.gridRes, this.gridRes);
    for (let i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboMineral[i]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.mineralIdx = 0;
    this.params.mineralFieldActive = 0.0;
  }

  _accumulateMineralStrata(comp = {}, band = {}, hardnessVec = null, strataVec = null, seed = null) {
    const gl = this.gl;
    const R = this.gridRes;
    const p = this.params;
    const hu = this._getHardnessUniforms();
    const hv = hardnessVec || hu.hardnessVec;
    const sv = strataVec || hu.strataVec;
    const clamp01 = (v, fb) => {
      const n = Number(v ?? fb);
      return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
    };
    const next = 1 - this.mineralIdx;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboMineral[next]);
    gl.viewport(0, 0, R, R);
    gl.useProgram(this.progMineralAccum);
    gl.bindVertexArray(this.emptyVao);
    this._bindTex(this.progMineralAccum, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
    this._bindTex(this.progMineralAccum, 'uMineralTex', this.mineralTex[this.mineralIdx], 1);
    gl.uniform4f(
      this._u(this.progMineralAccum, 'uMineralComp'),
      clamp01(comp.iron, p.mineralIron ?? DEFAULT_EROSION_PARAMS.mineralIron),
      clamp01(comp.copper, p.mineralCopper ?? DEFAULT_EROSION_PARAMS.mineralCopper),
      clamp01(comp.carbonate, p.mineralCarbonate ?? DEFAULT_EROSION_PARAMS.mineralCarbonate),
      clamp01(comp.salt, p.mineralSalt ?? DEFAULT_EROSION_PARAMS.mineralSalt)
    );
    gl.uniform4f(
      this._u(this.progMineralAccum, 'uMineralBand'),
      clamp01(band.horizon, p.mineralHorizon ?? DEFAULT_EROSION_PARAMS.mineralHorizon),
      Math.max(0.03, Number(band.horizonWidth ?? p.mineralHorizonWidth ?? DEFAULT_EROSION_PARAMS.mineralHorizonWidth) || 0.55),
      clamp01(band.bandStrength, p.mineralBandStrength ?? DEFAULT_EROSION_PARAMS.mineralBandStrength),
      clamp01(band.opacity, 1.0)
    );
    gl.uniform4fv(this._u(this.progMineralAccum, 'uHardnessParams'), hv);
    gl.uniform4fv(this._u(this.progMineralAccum, 'uStrataOrient'), sv);
    this._bindStrataColumnUniforms(this.progMineralAccum);
    gl.uniform4f(this._u(this.progMineralAccum, 'uMineralDomain'), R, p.worldSpan, seed ?? p.seed, 0);
    gl.uniform1f(this._u(this.progMineralAccum, 'uSeed'), seed ?? p.seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.mineralIdx = next;
    this.params.mineralFieldActive = 1.0;
  }

  seedDefaultMineralField() {
    this._clearMineralField();
    if (this._themeCode() === 7) return;
    this._accumulateMineralStrata({}, {}, null, null, this.params.seed);
  }

  _clearChemicalWeathering() {
    const gl = this.gl;
    gl.viewport(0, 0, this.gridRes, this.gridRes);
    for (let i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboChem[i]);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.chemIdx = 0;
  }

  _runChemPass(dtChem, flowScale = 1.0) {
    const rates = this._chemRates();
    if (rates.master <= 0.0001) return;
    const gl = this.gl;
    const R = this.gridRes;
    const p = this.params;
    const cellSize = p.worldSpan / R;
    const { hardnessVec, strataVec } = this._getHardnessUniforms();
    const climate = this._getClimateUniforms();
    const rainWet = p.simHydraulicPlaying === false
      ? 0.0
      : Math.max(0, Math.min(1.5, p.rainIntensity ?? DEFAULT_EROSION_PARAMS.rainIntensity));
    const nextChem = 1 - this.chemIdx;

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboChem[nextChem]);
    gl.viewport(0, 0, R, R);
    gl.useProgram(this.progChemWeather);
    gl.bindVertexArray(this.emptyVao);

    this._bindTex(this.progChemWeather, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
    this._bindTex(this.progChemWeather, 'uChemTex', this.chemTex[this.chemIdx], 1);
    this._bindTex(this.progChemWeather, 'uSnowTex', this.snowTex[this.snowIdx], 2);
    this._bindTex(this.progChemWeather, 'uVelocityFieldTex', this.velocityFieldTex, 3);
    this._bindTex(this.progChemWeather, 'uMineralTex', this.mineralTex[this.mineralIdx], 4);

    gl.uniform4f(this._u(this.progChemWeather, 'uChemDomain'), R, cellSize, dtChem, p.worldSpan);
    gl.uniform4f(this._u(this.progChemWeather, 'uChemRates'), rates.rust, rates.hydrolysis, rates.salt, rates.varnish);
    gl.uniform4f(this._u(this.progChemWeather, 'uChemEnv'), rates.copper, rainWet, p.evaporation ?? DEFAULT_EROSION_PARAMS.evaporation, p.dryAeolianMode ?? 0.0);
    gl.uniform4fv(this._u(this.progChemWeather, 'uHardnessParams'), hardnessVec);
    gl.uniform4fv(this._u(this.progChemWeather, 'uStrataOrient'), strataVec);
    this._bindStrataColumnUniforms(this.progChemWeather);
    gl.uniform4fv(this._u(this.progChemWeather, 'uClimate'), climate.snowVec);
    gl.uniform1f(this._u(this.progChemWeather, 'uSeed'), p.seed);
    gl.uniform1f(this._u(this.progChemWeather, 'uChemFlowScale'), flowScale);
    gl.uniform1f(this._u(this.progChemWeather, 'uMineralFieldActive'), p.mineralFieldActive ?? 0.0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.chemIdx = nextChem;
  }

  seedChemicalWeathering() {
    this._clearChemicalWeathering();
    if (this.params.simChemicalPlaying === false) return;
    for (let i = 0; i < 3; i++) this._runChemPass(100.0, 0.0);
  }

  _clearFrostWeathering() {
    const gl = this.gl;
    gl.viewport(0, 0, this.gridRes, this.gridRes);
    for (let i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboFrost[i]);
      gl.clearColor(0, 0.05, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.frostIdx = 0;
  }

  _runFrostPass(initialise = false) {
    const frostU = this._getFrostUniforms();
    if (!initialise && !frostU.active) return false;
    const gl = this.gl;
    const R = this.gridRes;
    const p = this.params;
    const { hardnessVec, strataVec } = this._getHardnessUniforms();
    const climate = this._getClimateUniforms();
    const next = 1 - this.frostIdx;
    const prev = this.frostIdx;

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboFrost[next]);
    gl.viewport(0, 0, R, R);
    gl.useProgram(this.progFrostDamage);
    gl.bindVertexArray(this.emptyVao);
    this._bindTex(this.progFrostDamage, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
    this._bindTex(this.progFrostDamage, 'uSnowTex', this.snowTex[this.snowIdx], 1);
    this._bindTex(this.progFrostDamage, 'uFrostTex', this.frostTex[prev], 2);
    this._bindTex(this.progFrostDamage, 'uChemTex', this.chemTex[this.chemIdx], 3);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostDomain'), frostU.domain);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostClimateA'), frostU.climateA);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostClimateB'), frostU.climateB);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostEffectsA'), frostU.effectsA);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostEffectsB'), frostU.effectsB);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostRelease'), frostU.release);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostEffectParamsA'), frostU.effectParamsA);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostEffectParamsB'), frostU.effectParamsB);
    const paramsC = [...frostU.effectParamsC];
    paramsC[1] = initialise ? 1 : 0;
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostEffectParamsC'), paramsC);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uFrostSun'), frostU.sun);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uClimate'), climate.snowVec);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uHardnessParams'), hardnessVec);
    gl.uniform4fv(this._u(this.progFrostDamage, 'uStrataOrient'), strataVec);
    this._bindStrataColumnUniforms(this.progFrostDamage);
    gl.uniform1f(this._u(this.progFrostDamage, 'uSeed'), p.seed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.frostIdx = next;
    return true;
  }

  seedFrostWeathering() {
    this._clearFrostWeathering();
    const frostU = this._getFrostUniforms();
    if (!frostU.derived.anyDamage || frostU.frost.frostInitialDamage <= 0.0005) return;
    this._runFrostPass(true);
  }

  _readSnowSnapshot64() {
    if (!this.fboTelemetry) this._ensureSimBuffers();
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTelemetry);
    gl.viewport(0, 0, TELEMETRY_RES, TELEMETRY_RES);
    gl.useProgram(this.progTelemetry);
    gl.bindVertexArray(this.emptyVao);
    this._bindTex(this.progTelemetry, 'uTerrainTex', this.snowTex[this.snowIdx], 0);
    gl.uniform1f(this._u(this.progTelemetry, 'uGridRes'), this.gridRes);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, TELEMETRY_RES, TELEMETRY_RES, gl.RGBA, gl.FLOAT, this.snowSnap64);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  _readFrostSnapshot64() {
    if (!this.fboTelemetry) this._ensureSimBuffers();
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTelemetry);
    gl.viewport(0, 0, TELEMETRY_RES, TELEMETRY_RES);
    gl.useProgram(this.progTelemetry);
    gl.bindVertexArray(this.emptyVao);
    this._bindTex(this.progTelemetry, 'uTerrainTex', this.frostTex[this.frostIdx], 0);
    gl.uniform1f(this._u(this.progTelemetry, 'uGridRes'), this.gridRes);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, TELEMETRY_RES, TELEMETRY_RES, gl.RGBA, gl.FLOAT, this.frostSnap64);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  _ensureRockObstacles() {
    if (!this.simBuffersReady || !this.fboRockObstacle || !this.rockCalving.obstaclesDirty) return;
    if (this.stepCount - this._obstBuiltStep < 6) return;
    const gl = this.gl;
    const R = this.gridRes;
    const cellSize = this.params.worldSpan / R;
    const stamps = this.rockCalving.getObstacleStamps();

    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboRockObstacle[0]);
    gl.viewport(0, 0, R, R);
    gl.clearColor(-1000, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    let idx = 0;

    if (stamps.length > 0) {
      gl.useProgram(this.progRockObstacle);
      gl.bindVertexArray(this.emptyVao);
      const A = this._obstA;
      const B = this._obstB;
      for (let b = 0; b < stamps.length; b += 24) {
        const n = Math.min(24, stamps.length - b);
        A.fill(0);
        B.fill(0);
        for (let i = 0; i < n; i++) {
          const s = stamps[b + i];
          A[i * 4] = s.x; A[i * 4 + 1] = s.z; A[i * 4 + 2] = s.Rh; A[i * 4 + 3] = s.cy;
          B[i * 4] = s.Rv;
        }
        const next = 1 - idx;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboRockObstacle[next]);
        gl.viewport(0, 0, R, R);
        this._bindTex(this.progRockObstacle, 'uObstacleTex', this.obstacleTex[idx], 0);
        gl.uniform4f(this._u(this.progRockObstacle, 'uObstacleDomain'), this.params.worldSpan, cellSize, n, 0);
        gl.uniform4fv(this._u(this.progRockObstacle, 'uObstacleA[0]'), A);
        gl.uniform4fv(this._u(this.progRockObstacle, 'uObstacleB[0]'), B);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        idx = next;
      }
    }
    this.obstacleIdx = idx;
    this.rockCalving.obstaclesDirty = false;
    this._obstBuiltStep = this.stepCount;
  }

  _applyRockTerrainCoupling(R, cellSize) {
    const gl = this.gl;
    for (let pass = 0; pass < 3; pass++) {
      const events = this.rockCalving.consumeTerrainEvents(24);
      if (!events || events.length === 0) return;
      const A = this._coupleA;
      const B = this._coupleB;
      A.fill(0);
      B.fill(0);
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        A[i * 4] = ev.x;
        A[i * 4 + 1] = ev.z;
        A[i * 4 + 2] = ev.radius;
        A[i * 4 + 3] = ev.cutDepth;
        B[i * 4] = ev.coarseGain;
        B[i * 4 + 1] = ev.fineGain;
        B[i * 4 + 2] = ev.rimRatio ?? 1.5;
        B[i * 4 + 3] = ev.kind ?? 0;
      }
      const nextTerr = 1 - this.terrainIdx;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTerrainSingle[nextTerr]);
      gl.viewport(0, 0, R, R);
      gl.useProgram(this.progRockCouple);
      gl.bindVertexArray(this.emptyVao);
      this._bindTex(this.progRockCouple, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
      gl.uniform4f(this._u(this.progRockCouple, 'uRockCoupleDomain'), this.params.worldSpan, cellSize, events.length, 0);
      gl.uniform4fv(this._u(this.progRockCouple, 'uRockCoupleA[0]'), A);
      gl.uniform4fv(this._u(this.progRockCouple, 'uRockCoupleB[0]'), B);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.terrainIdx = nextTerr;
    }
  }

  _applyRockImprints(R, cellSize) {
    const gl = this.gl;
    for (let pass = 0; pass < 3; pass++) {
      const stamps = this.rockCalving.consumeImprints(24);
      if (!stamps || stamps.length === 0) return;
      const A = this._imprintA;
      const B = this._imprintB;
      A.fill(0);
      B.fill(0);
      for (let i = 0; i < stamps.length; i++) {
        const s = stamps[i];
        A[i * 4] = s.x; A[i * 4 + 1] = s.z; A[i * 4 + 2] = s.a; A[i * 4 + 3] = s.rimH;
        B[i * 4] = s.rimW; B[i * 4 + 1] = s.compactSnow;
      }
      const nextSnow = 1 - this.snowIdx;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboSnowClear[nextSnow]);
      gl.viewport(0, 0, R, R);
      gl.useProgram(this.progRockImprint);
      gl.bindVertexArray(this.emptyVao);
      this._bindTex(this.progRockImprint, 'uSnowTex', this.snowTex[this.snowIdx], 0);
      gl.uniform4f(this._u(this.progRockImprint, 'uImprintDomain'), this.params.worldSpan, cellSize, stamps.length, 0);
      gl.uniform4fv(this._u(this.progRockImprint, 'uImprintA[0]'), A);
      gl.uniform4fv(this._u(this.progRockImprint, 'uImprintB[0]'), B);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.snowIdx = nextSnow;
    }
  }

  triggerBoulderCalving(count = 16) {
    const spawned = this.rockCalving.calveCliffBoulders(count);
    this.rockCalving._rebuildInstanceBuckets();
    this.telemetry.boulders = this.rockCalving.rocks.length;
    if (this.onTelemetry) this.onTelemetry(this.telemetry);
    return spawned;
  }

  step(count = 1, opts = {}) {
    return this.stepSimulation(count, opts);
  }

  setResolution(newRes) {
    const gl = this.gl;
    const maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
    const nextRes = Math.min(maxTexSize, normalizeTerrainResolution(newRes, this.gridRes || 512));
    if (nextRes === this.gridRes) return nextRes;
    const hadSimBufs = this.simBuffersReady;
    this.releaseScratchBuffers();
    if (this._fbos) {
      for (const f of this._fbos) gl.deleteFramebuffer(f);
      this._fbos = [];
    }
    if (this._textures) {
      for (const t of this._textures) gl.deleteTexture(t);
      this._textures = [];
    }
    this.gridRes = nextRes;
    this.params.gridSize = nextRes;
    this.telemetry.gridRes = nextRes;
    this.stepCount = 0;
    this.hasGpuSourceFromRegion = false;
    this._initBuffersAndTextures();
    if (hadSimBufs) this._ensureSimBuffers();
    return nextRes;
  }

  stepSimulation(count = 1, opts = {}) {
    if (!this.simBuffersReady) this._ensureSimBuffers();
    if (!this._particlesSeeded) this._seedParticlesGpu();
    this._pollTelemetryAsync();

    const gl = this.gl;
    const R = this.gridRes;
    const p = this.params;
    const dt = 0.085;
    const cellSize = p.worldSpan / R;
    const activeCount = this.getEffectiveParticleCount();
    const emitter = EMITTER_MODES[p.emitterMode] || EMITTER_MODES['sky-rain'];
    const suppressSeasonalClimate = opts.skipTelemetry === true || opts.suppressSeasonalClimate === true;
    const previousSeasonalSuppressed = this._seasonalClimateSuppressed;
    this._seasonalClimateSuppressed = suppressSeasonalClimate;
    let seasonalRunCompleted = false;
    const { hardnessVec, strataVec } = this._getHardnessUniforms();
    const chemRates = this._chemRates();
    const hasRocks = this.rockCalving && this.rockCalving.rocks.length > 0;
    const brushCode = this.brushDown
      ? (p.brushMode === 'cloudburst' ? 1 : p.brushMode === 'raise' ? 2 : p.brushMode === 'carve' ? 3 : 0)
      : 0;
    const cloudH = Math.max(215.0, p.cloudHeight || (p.relief || 160) * 1.28);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    for (let s = 0; s < count; s++) {
      this.stepCount++;
      if (p.simCryoPlaying !== false) this.cryoStepCount = (this.cryoStepCount || 0) + 1;
      const climate = this._getClimateUniforms();
      const windErosion = this._getWindErosionUniforms();
      const frostU = this._getFrostUniforms();
      if (hasRocks) this._ensureRockObstacles();
      const prevP = this.partIdx;
      const nextP = 1 - prevP;

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboDelta);
      gl.viewport(0, 0, R, R);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      if (climate.anyParticleSpecies) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboStepParticles[nextP]);
        gl.viewport(0, 0, this.partTexW, this.partTexH);
        gl.disable(gl.BLEND);
        gl.useProgram(this.progParticleStep);
        gl.bindVertexArray(this.emptyVao);

        this._bindTex(this.progParticleStep, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
        this._bindTex(this.progParticleStep, 'uPosAgeTex', this.partPosAge[prevP], 1);
        this._bindTex(this.progParticleStep, 'uVelWaterTex', this.partVelWater[prevP], 2);
        this._bindTex(this.progParticleStep, 'uSedimentTex', this.partSediment[prevP], 3);
        this._bindTex(this.progParticleStep, 'uVelocityFieldTex', this.velocityFieldTex, 4);
        this._bindTex(this.progParticleStep, 'uSnowTex', this.snowTex[this.snowIdx], 5);
        this._bindTex(this.progParticleStep, 'uRockObstacleTex', this.obstacleTex[this.obstacleIdx], 6);

        const stormX = brushCode === 1 ? this.pointerWorldXZ[0] : this.stormTarget[0];
        const stormZ = brushCode === 1 ? this.pointerWorldXZ[1] : this.stormTarget[1];
        const activeEmitter = brushCode === 1 ? 1 : emitter.code;
        gl.uniform4f(this._u(this.progParticleStep, 'uDomain'), p.worldSpan, R, dt, this.stepCount);
        gl.uniform4f(this._u(this.progParticleStep, 'uRainEmitter'), cloudH, climate.effectiveRainIntensity, activeEmitter, activeCount);
        gl.uniform4f(this._u(this.progParticleStep, 'uStormTarget'), stormX, stormZ, Math.max(24.0, p.brushRadius * 1.8), 0.35);
        gl.uniform4f(this._u(this.progParticleStep, 'uHydraulics'), p.simHydraulicPlaying === false ? 0.0 : p.erosionStrength, p.sedimentCapacity, p.depositionRate, p.particleInertia);
        gl.uniform4f(this._u(this.progParticleStep, 'uLifeEvap'), climate.effectiveEvaporation, p.gravity, 38.0, p.simHydraulicPlaying === false ? 0.0 : p.pipeFlowBlend);
        gl.uniform4fv(this._u(this.progParticleStep, 'uHardnessParams'), hardnessVec);
        gl.uniform4fv(this._u(this.progParticleStep, 'uStrataOrient'), strataVec);
        this._bindStrataColumnUniforms(this.progParticleStep);
        gl.uniform4fv(this._u(this.progParticleStep, 'uSpeciesMix'), climate.speciesVec);
        gl.uniform4fv(this._u(this.progParticleStep, 'uSnowParams'), climate.snowVec);
        gl.uniform4fv(this._u(this.progParticleStep, 'uWindParams'), climate.windVec);
        gl.uniform4fv(this._u(this.progParticleStep, 'uWindErodeA'), windErosion.a);
        gl.uniform4fv(this._u(this.progParticleStep, 'uWindErodeB'), windErosion.b);
        gl.uniform1f(this._u(this.progParticleStep, 'uDryAeolian'), p.dryAeolianMode || 0.0);
        gl.uniform1f(this._u(this.progParticleStep, 'uSeed'), p.seed);

        gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.partIdx = nextP;

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboDelta);
        gl.viewport(0, 0, R, R);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(this.progParticleScatter);
        this._bindTex(this.progParticleScatter, 'uPrevPosAgeTex', this.partPosAge[prevP], 0);
        this._bindTex(this.progParticleScatter, 'uNextPosAgeTex', this.partPosAge[nextP], 1);
        this._bindTex(this.progParticleScatter, 'uExchangeTex', this.partExchange, 2);
        this._bindTex(this.progParticleScatter, 'uExchange2Tex', this.partExchange2, 3);
        gl.uniform2f(this._u(this.progParticleScatter, 'uDomainAndRes'), p.worldSpan, R);
        gl.drawArrays(gl.POINTS, 0, activeCount);
        gl.disable(gl.BLEND);
      }

      if (p.simHydraulicPlaying !== false || p.simCryoPlaying !== false || p.simChemicalPlaying !== false) {
        const nextFlux = 1 - this.fluxIdx;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboFlux[nextFlux]);
        gl.viewport(0, 0, R, R);
        gl.useProgram(this.progWaterFlux);
        gl.bindVertexArray(this.emptyVao);
        this._bindTex(this.progWaterFlux, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
        this._bindTex(this.progWaterFlux, 'uFluxTex', this.fluxTex[this.fluxIdx], 1);
        this._bindTex(this.progWaterFlux, 'uRockObstacleTex', this.obstacleTex[this.obstacleIdx], 2);
        gl.uniform4f(this._u(this.progWaterFlux, 'uPipeParams'), R, cellSize, dt, p.gravity);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.fluxIdx = nextFlux;
      }

      if (frostU.active) this._runFrostPass(false);

      const nextTerr = 1 - this.terrainIdx;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTerrainIntegrate[nextTerr]);
      gl.viewport(0, 0, R, R);
      gl.useProgram(this.progTerrainIntegrate);
      gl.bindVertexArray(this.emptyVao);

      this._bindTex(this.progTerrainIntegrate, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
      this._bindTex(this.progTerrainIntegrate, 'uDeltaTex', this.deltaTex, 1);
      this._bindTex(this.progTerrainIntegrate, 'uFluxTex', this.fluxTex[this.fluxIdx], 2);
      this._bindTex(this.progTerrainIntegrate, 'uSnowTex', this.snowTex[this.snowIdx], 3);
      this._bindTex(this.progTerrainIntegrate, 'uRockObstacleTex', this.obstacleTex[this.obstacleIdx], 4);
      this._bindTex(this.progTerrainIntegrate, 'uChemTex', this.chemTex[this.chemIdx], 5);
      this._bindTex(this.progTerrainIntegrate, 'uFrostTex', this.frostTex[this.frostIdx], 6);
      this._bindTex(this.progTerrainIntegrate, 'uErosionGuideTex', this.erosionGuideTex || this.dummyZeroTex, 7);

      gl.uniform4f(this._u(this.progTerrainIntegrate, 'uIntParams'), R, cellSize, dt, climate.effectiveEvaporation);
      gl.uniform4f(this._u(this.progTerrainIntegrate, 'uPipeErode'), p.simHydraulicPlaying === false ? 0.0 : p.pipeFlowBlend, p.erosionStrength, p.rockHardness, p.worldSpan);
      gl.uniform4fv(this._u(this.progTerrainIntegrate, 'uHardnessParams'), hardnessVec);
      gl.uniform4fv(this._u(this.progTerrainIntegrate, 'uStrataOrient'), strataVec);
      this._bindStrataColumnUniforms(this.progTerrainIntegrate);
      gl.uniform4fv(this._u(this.progTerrainIntegrate, 'uClimate'), climate.snowVec);
      gl.uniform4fv(this._u(this.progTerrainIntegrate, 'uFrostIntA'), frostU.integrateA);
      gl.uniform4fv(this._u(this.progTerrainIntegrate, 'uFrostIntB'), frostU.integrateB);
      gl.uniform4fv(this._u(this.progTerrainIntegrate, 'uFrostIntC'), frostU.integrateC);
      gl.uniform4fv(this._u(this.progTerrainIntegrate, 'uFrostIntD'), frostU.integrateD);
      const riverSpring = p.simHydraulicPlaying === false
        ? 0.0
        : (p.oasisSpring ? -Math.max(0.05, p.headwaterFlow ?? 0.65) : (p.headwaterFlow ?? 0.0));
      gl.uniform4f(this._u(this.progTerrainIntegrate, 'uHydrology'), p.simCryoPlaying === false ? 0.0 : (p.iceMeltRate ?? 0.22), riverSpring, p.lakeRetention ?? 0.40, p.dryAeolianMode ?? 0.0);
      gl.uniform4f(this._u(this.progTerrainIntegrate, 'uWindField'), climate.windVec[0], climate.windVec[1], climate.effectiveWindSpeed, p.erosionStrength ?? 0.70);
      gl.uniform4fv(this._u(this.progTerrainIntegrate, 'uWindErodeA'), windErosion.a);
      gl.uniform4fv(this._u(this.progTerrainIntegrate, 'uWindErodeB'), windErosion.b);
      gl.uniform2f(this._u(this.progTerrainIntegrate, 'uWindPhase'), this.stepCount || 0, climate.windCycles || 0);

      const chemOn = p.simChemicalPlaying === false ? 0.0 : 1.0;
      gl.uniform4f(this._u(this.progTerrainIntegrate, 'uChemInt'), chemOn * chemRates.dissolution, chemOn * chemRates.salt, chemOn * chemRates.hydrolysis, chemOn * chemRates.master);
      gl.uniform4f(this._u(this.progTerrainIntegrate, 'uBrush'), this.pointerWorldXZ[0], this.pointerWorldXZ[1], p.brushRadius, brushCode);
      gl.uniform1f(this._u(this.progTerrainIntegrate, 'uBrushStrength'), p.brushStrength);
      gl.uniform1f(this._u(this.progTerrainIntegrate, 'uSeed'), p.seed);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.terrainIdx = nextTerr;

      // Loose sand & coarse talus must always relax to angle of repose whenever wind,
      // hydraulic, rockfall or frost transport runs (bedrock cliff calving remains gated
      // inside THERMAL_TALUS_FRAG by frostU.talusA[0]). Run 2 passes during dry aeolian
      // wind so dune crests stay sharp at 33.9° with zero vertical 1-texel spike artifacts.
      const needRepose = p.simRockfallPlaying !== false || p.simWindPlaying !== false || p.simHydraulicPlaying !== false || frostU.anyTransport;
      if (needRepose) {
        const talusPasses = (p.simWindPlaying !== false && (p.dryAeolianMode || 0) > 0.25) ? 2 : 1;
        gl.viewport(0, 0, R, R);
        gl.useProgram(this.progThermalTalus);
        this._bindTex(this.progThermalTalus, 'uRockObstacleTex', this.obstacleTex[this.obstacleIdx], 1);
        this._bindTex(this.progThermalTalus, 'uSnowTex', this.snowTex[this.snowIdx], 2);
        this._bindTex(this.progThermalTalus, 'uFrostTex', this.frostTex[this.frostIdx], 3);
        this._bindTex(this.progThermalTalus, 'uErosionGuideTex', this.erosionGuideTex || this.dummyZeroTex, 4);
        gl.uniform4f(this._u(this.progThermalTalus, 'uTalusParams'), R, cellSize, p.talusAngle, p.worldSpan);
        gl.uniform4fv(this._u(this.progThermalTalus, 'uHardnessParams'), hardnessVec);
        gl.uniform4fv(this._u(this.progThermalTalus, 'uStrataOrient'), strataVec);
        this._bindStrataColumnUniforms(this.progThermalTalus);
        gl.uniform4fv(this._u(this.progThermalTalus, 'uFrostTalusA'), frostU.talusA);
        gl.uniform4fv(this._u(this.progThermalTalus, 'uFrostTalusB'), frostU.talusB);
        gl.uniform4fv(this._u(this.progThermalTalus, 'uFrostTalusC'), frostU.talusC);
        gl.uniform4fv(this._u(this.progThermalTalus, 'uFrostTalusD'), frostU.talusD);
        gl.uniform1f(this._u(this.progThermalTalus, 'uDryAeolian'), p.dryAeolianMode || 0.0);
        gl.uniform1f(this._u(this.progThermalTalus, 'uSeed'), p.seed);
        for (let tp = 0; tp < talusPasses; tp++) {
          const nextTalus = 1 - this.terrainIdx;
          gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTerrainSingle[nextTalus]);
          this._bindTex(this.progThermalTalus, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          this.terrainIdx = nextTalus;
        }
      }

      if (hasRocks && p.simRockfallPlaying !== false) this._applyRockTerrainCoupling(R, cellSize);

      if (p.simCryoPlaying !== false) {
        const nextSnow = 1 - this.snowIdx;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboSnowClear[nextSnow]);
        gl.viewport(0, 0, R, R);
        gl.useProgram(this.progSnowCryo);
        const sunAzRad = ((p.sunAzimuth ?? 132) * Math.PI) / 180;
        const sunElRad = ((p.sunElevation ?? 38) * Math.PI) / 180;
        this._bindTex(this.progSnowCryo, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
        this._bindTex(this.progSnowCryo, 'uSnowTex', this.snowTex[this.snowIdx], 1);
        this._bindTex(this.progSnowCryo, 'uSnowDeltaTex', this.snowDeltaTex, 2);
        this._bindTex(this.progSnowCryo, 'uRockObstacleTex', this.obstacleTex[this.obstacleIdx], 3);
        gl.uniform4f(this._u(this.progSnowCryo, 'uCryoParams'), R, cellSize, dt, p.worldSpan);
        gl.uniform4fv(this._u(this.progSnowCryo, 'uClimate'), climate.snowVec);
        gl.uniform4fv(this._u(this.progSnowCryo, 'uMeltCycle'), climate.meltCycleVec);
        gl.uniform4fv(this._u(this.progSnowCryo, 'uStrataOrient'), strataVec);
        gl.uniform4f(this._u(this.progSnowCryo, 'uWindCryo'), climate.windVec[0], climate.windVec[1], climate.effectiveWindSpeed, this.stepCount * dt);
        gl.uniform3fv(this._u(this.progSnowCryo, 'uSunDir'), [Math.cos(sunElRad) * Math.sin(sunAzRad), Math.sin(sunElRad), Math.cos(sunElRad) * Math.cos(sunAzRad)]);
        gl.uniform1f(this._u(this.progSnowCryo, 'uIceMeltRate'), p.iceMeltRate ?? 0.22);
        gl.uniform1f(this._u(this.progSnowCryo, 'uSeed'), p.seed);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.snowIdx = nextSnow;
      }

      if (hasRocks) this._applyRockImprints(R, cellSize);
      if (p.simChemicalPlaying !== false) this._runChemPass(dt, 1.0);

      if (!suppressSeasonalClimate) {
        const advanced = this._advanceSeasonalClimateClock();
        if (advanced.completedNow) {
          seasonalRunCompleted = true;
          break;
        }
      }
    }

    this._seasonalClimateSuppressed = previousSeasonalSuppressed;
    this._lastStepMs = performance.now();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);

    if (opts.skipTelemetry) return { seasonalRunCompleted };
    if (seasonalRunCompleted) this.playing = false;
    if (opts.forceSyncTelemetry || seasonalRunCompleted) {
      this._sampleTelemetry();
    } else if (this.stepCount - this._lastTelemetryStep >= 32 || count >= 16) {
      this._scheduleTelemetryAsync();
      this.telemetry.steps = this.stepCount;
      this.telemetry.particles = activeCount;
      this._syncSeasonalClimateTelemetry();
    } else {
      this.telemetry.steps = this.stepCount;
      this.telemetry.particles = activeCount;
      this._syncSeasonalClimateTelemetry();
    }
    return { seasonalRunCompleted };
  }

  _kickTelemetryPbo(sourceTex, phase) {
    const gl = this.gl;
    if (!this.fboTelemetry || !sourceTex) return false;
    if (!this._pbo) {
      this._pbo = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this._pbo);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, this._pboBytes, gl.STREAM_READ);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTelemetry);
    gl.viewport(0, 0, TELEMETRY_RES, TELEMETRY_RES);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progTelemetry);
    gl.bindVertexArray(this.emptyVao);
    this._bindTex(this.progTelemetry, 'uTerrainTex', sourceTex, 0);
    gl.uniform1f(this._u(this.progTelemetry, 'uGridRes'), this.gridRes);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this._pbo);
    gl.readPixels(0, 0, TELEMETRY_RES, TELEMETRY_RES, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (this._pboSync) gl.deleteSync(this._pboSync);
    this._pboSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this._pboPending = true;
    this._pboPhase = phase;
    return true;
  }

  _scheduleTelemetryAsync() {
    if (this._pboPending || !this.simBuffersReady) return;
    if (this._isSoftwareGl) {
      // On software GL, throttle sync telemetry to every 64 steps to avoid stalling SwiftShader
      if (this.stepCount - this._lastTelemetryStep >= 64) this._sampleTelemetry();
      return;
    }
    this._kickTelemetryPbo(this.terrainTex[this.terrainIdx], 0);
  }

  _pollTelemetryAsync() {
    if (!this._pboPending || !this._pboSync || !this._pbo) return false;
    const gl = this.gl;
    const status = gl.clientWaitSync(this._pboSync, 0, 0);
    if (status !== gl.ALREADY_SIGNALED && status !== gl.CONDITION_SATISFIED) return false;
    gl.deleteSync(this._pboSync);
    this._pboSync = null;
    this._pboPending = false;

    const dst = this._pboPhase === 0 ? this.telemetryBuf : (this._pboPhase === 1 ? this.snowSnap64 : this.frostSnap64);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this._pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, dst);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);

    const needCryoSnap = this.params.showOutcrops !== false && this.params.simRockfallPlaying !== false;
    if (this._pboPhase === 0 && needCryoSnap) {
      this._kickTelemetryPbo(this.snowTex[this.snowIdx], 1);
      return false;
    }
    if (this._pboPhase === 1 && needCryoSnap) {
      this._kickTelemetryPbo(this.frostTex[this.frostIdx], 2);
      return false;
    }
    this._finalizeTelemetry();
    return true;
  }

  _finalizeTelemetry() {
    let sumEroded = 0, sumCoarse = 0, sumFine = 0, sumWater = 0;
    const buf = this.telemetryBuf;
    const ini = this.initialSnap64;
    for (let i = 0; i < buf.length; i += 4) {
      sumEroded += Math.max(0, ini[i] - buf[i]);
      sumCoarse += Math.max(0, buf[i + 1] - ini[i + 1]);
      sumFine += Math.max(0, buf[i + 2] - ini[i + 2]);
      sumWater += buf[i + 3];
    }

    if (this.params.showOutcrops !== false) {
      this.rockCalving.updateTerrainSnapshot(buf, TELEMETRY_RES, this.params.worldSpan, this.snowSnap64, this.frostSnap64);
      if (this.playing && this.params.simRockfallPlaying !== false && (this.params.rockfallRate || 0) > 0.14 && (this.params.boulderDensity ?? 0.65) > 0.04) {
        if (this.stepCount % 72 < 32) {
          this.rockCalving.calveCliffBoulders(Math.max(1, Math.round((this.params.rockfallRate || 0.35) * 4)));
        }
      }
      if (this.playing) {
        this.rockCalving.weatherBoulders(0.18, {
          rain: this.params.simHydraulicPlaying === false ? 0 : (this.params.rainIntensity ?? 0.5),
          frost: this.params.simCryoPlaying === false ? 0 : 0.65,
          wind: this.params.simWindPlaying === false ? 0 : (this.params.windSpeed ?? 0) * (this.params.windErosionRate ?? 0.5),
          chem: this.params.simChemicalPlaying === false ? 0 : (this.params.chemRate ?? 0.35),
        });
      }
    }

    const cellAreaSample = ((this.regionSpanX || this.params.worldSpan) * (this.regionSpanZ || this.params.worldSpan)) / (TELEMETRY_RES * TELEMETRY_RES);
    this._lastTelemetryStep = this.stepCount;
    this.telemetry.steps = this.stepCount;
    this.telemetry.gridRes = this.gridRes;
    this.telemetry.particles = this.getEffectiveParticleCount();
    this.telemetry.erodedVolumeM3 = Math.round(sumEroded * cellAreaSample);
    this.telemetry.coarseSedM3 = Math.round(sumCoarse * cellAreaSample);
    this.telemetry.fineSedM3 = Math.round(sumFine * cellAreaSample);
    this.telemetry.waterVolumeM3 = Math.round(sumWater * cellAreaSample);
    this.telemetry.boulders = this.rockCalving.rocks.length;
    this._syncSeasonalClimateTelemetry();
    if (this.onTelemetry) this.onTelemetry(this.telemetry);
  }

  _sampleTelemetry() {
    if (!this.simBuffersReady) this._ensureSimBuffers();
    this._cancelPendingPbo();
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTelemetry);
    gl.viewport(0, 0, TELEMETRY_RES, TELEMETRY_RES);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progTelemetry);
    gl.bindVertexArray(this.emptyVao);
    this._bindTex(this.progTelemetry, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
    gl.uniform1f(this._u(this.progTelemetry, 'uGridRes'), this.gridRes);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, TELEMETRY_RES, TELEMETRY_RES, gl.RGBA, gl.FLOAT, this.telemetryBuf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (this.params.showOutcrops !== false) {
      this._readSnowSnapshot64();
      this._readFrostSnapshot64();
    }
    this._finalizeTelemetry();
  }

  stepBoulderPhysics(dtSec) {
    if (this.playing && this.params.simRockfallPlaying !== false && this.params.showOutcrops !== false && this.rockCalving.rocks.length > 0) {
      this.rockCalving.stepPhysics(dtSec, false);
    }
  }

  _buildLocalViewProj(viewProj, eye, cx, baseFloorY, cz, spanX, spanZ) {
    const span = Math.max(1.0, this.params.worldSpan || 500.0);
    const sx = Math.max(1.0, spanX || span) / span;
    const sz = Math.max(1.0, spanZ || span) / span;
    const m = this._tmpMat4;
    // m = viewProj * Translate(cx, baseFloorY, cz) * Scale(sx, 1, sz)
    m[0] = viewProj[0] * sx; m[1] = viewProj[1] * sx; m[2] = viewProj[2] * sx; m[3] = viewProj[3] * sx;
    m[4] = viewProj[4];      m[5] = viewProj[5];      m[6] = viewProj[6];      m[7] = viewProj[7];
    m[8] = viewProj[8] * sz; m[9] = viewProj[9] * sz; m[10] = viewProj[10] * sz; m[11] = viewProj[11] * sz;
    m[12] = viewProj[0] * cx + viewProj[4] * baseFloorY + viewProj[8] * cz + viewProj[12];
    m[13] = viewProj[1] * cx + viewProj[5] * baseFloorY + viewProj[9] * cz + viewProj[13];
    m[14] = viewProj[2] * cx + viewProj[6] * baseFloorY + viewProj[10] * cz + viewProj[14];
    m[15] = viewProj[3] * cx + viewProj[7] * baseFloorY + viewProj[11] * cz + viewProj[15];
    this._tmpEye[0] = (eye[0] - cx) / sx;
    this._tmpEye[1] = eye[1] - baseFloorY;
    this._tmpEye[2] = (eye[2] - cz) / sz;
    return m;
  }

  /** Renders original 5079 studio sky gradient (incl. Lunar starfield for materialTheme == 7). */
  renderSky(themeCode = this._themeCode()) {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.progSkyBg);
    gl.uniform1i(this._u(this.progSkyBg, 'uMaterialTheme'), themeCode | 0);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /**
   * Renders this region using the exact original 5079 TERRAIN_RENDER_VERT/FRAG shaders
   * on a shared distance-LOD plinth grid VAO (with optional 2D drawn-mask SDF discard).
   */
  renderTerrain(viewProj, eye, sunDir, timeSec, tx = {}, opts = {}) {
    const gl = this.gl;
    const p = this.params;
    const cx = tx.centerX ?? 0;
    const cz = tx.centerZ ?? 0;
    const baseY = tx.baseFloorY ?? this.sourceBaseFloorY ?? 0;
    const spanX = tx.spanX ?? this.regionSpanX ?? p.worldSpan;
    const spanZ = tx.spanZ ?? this.regionSpanZ ?? p.worldSpan;
    const m = this._buildLocalViewProj(viewProj, eye, cx, baseY, cz, spanX, spanZ);

    // Distance-selected LOD grid resolution (shared across all regions in the document!)
    const camDist = Math.hypot(eye[0] - cx, eye[1] - (baseY + p.relief * 0.35), eye[2] - cz);
    const diag = Math.hypot(spanX, spanZ);
    const ratio = camDist / Math.max(100, diag);
    const maxLod = Math.max(64, Math.min(this.gridRes, opts.maxMeshLod ?? (this._isSoftwareGl ? 192 : 1024)));
    let lodN = ratio < 0.72 ? maxLod
      : ratio < 1.35 ? Math.min(maxLod, 1024)
      : ratio < 2.25 ? Math.min(maxLod, 512)
      : ratio < 4.8 ? Math.min(maxLod, 256)
      : 128;
    lodN = Math.max(64, Math.min(lodN, this.gridRes));
    if (this._isSoftwareGl) lodN = Math.min(lodN, 192);
    const mesh = getSharedTerrainVao(gl, this._shared, lodN);

    const useMask = Boolean(tx.useMask && this.hasRegionMask && tx.maskTex);
    const prog = useMask ? this.progTerrainRenderMasked : this.progTerrainRender;
    const { hardnessVec, strataVec } = this._getHardnessUniforms();
    const layerVisVec = this._getLayerVisUniforms();
    const climate = this._getClimateUniforms();
    const viewCode = opts.viewMode ?? 0;
    const showWater = opts.showWater !== undefined ? opts.showWater : (p.showWater && p.waterLayerEnabled !== false);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(prog);
    gl.bindVertexArray(mesh.vao);

    this._bindTex(prog, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
    this._bindTex(prog, 'uInitialTex', this.initialTerrainTex, 1);
    this._bindTex(prog, 'uVelocityFieldTex', this.velocityFieldTex, 2);
    this._bindTex(prog, 'uSnowTex', this.snowTex[this.snowIdx], 3);
    this._bindTex(prog, 'uVecDispTex', opts.vecDispTex || this.dummyZeroTex, 4);
    this._bindTex(prog, 'uCavePortalTex', this.dummyZeroTex, 5);
    this._bindTex(prog, 'uMaskPreviewTex', opts.maskPreviewTex || this.dummyZeroTex, 6);
    this._bindTex(prog, 'uChemTex', this.chemTex[this.chemIdx], 7);
    this._bindTex(prog, 'uMineralTex', this.mineralTex[this.mineralIdx], 8);
    this._bindTex(prog, 'uFrostTex', this.frostTex[this.frostIdx], 9);

    if (useMask) {
      this._bindTex(prog, 'uRegionMaskTex', tx.maskTex, 10);
      gl.uniform2f(this._u(prog, 'uMaskFieldRes'), tx.maskNx || 1, tx.maskNz || 1);
      gl.uniform1f(this._u(prog, 'uUseRegionMask'), 1.0);
    }

    gl.uniformMatrix4fv(this._u(prog, 'uViewProj'), false, m);
    gl.uniform3fv(this._u(prog, 'uCameraPos'), this._tmpEye);
    gl.uniform3fv(this._u(prog, 'uSunDir'), sunDir);
    gl.uniform4f(this._u(prog, 'uRenderDomain'), p.worldSpan, this.gridRes, showWater ? 1.0 : 0.0, timeSec);
    gl.uniform4fv(this._u(prog, 'uLayerVis'), layerVisVec);
    gl.uniform4fv(this._u(prog, 'uHardnessParams'), hardnessVec);
    gl.uniform4fv(this._u(prog, 'uStrataOrient'), strataVec);
    this._bindStrataColumnUniforms(prog);

    const brush = opts.brushLocal;
    if (brush && brush[3] > 0) {
      gl.uniform4f(this._u(prog, 'uBrush'), brush[0], brush[1], brush[2], brush[3]);
    } else {
      const showCursorMode =
        p.brushMode === 'cloudburst' ? 1 :
        p.brushMode === 'raise' ? 2 :
        p.brushMode === 'carve' ? 3 :
        p.emitterMode === 'storm-cell' ? 1 : 0;
      const cursorXZ = p.emitterMode === 'storm-cell' && p.brushMode === 'orbit' ? this.stormTarget : this.pointerWorldXZ;
      gl.uniform4f(
        this._u(prog, 'uBrush'),
        cursorXZ[0],
        cursorXZ[1],
        p.emitterMode === 'storm-cell' && p.brushMode === 'orbit' ? Math.max(24, p.brushRadius * 1.8) : p.brushRadius,
        showCursorMode
      );
    }
    gl.uniform1i(this._u(prog, 'uViewMode'), viewCode);
    gl.uniform1i(this._u(prog, 'uMaterialTheme'), this._themeCode());
    gl.uniform1i(this._u(prog, 'uFabricMode'), this._fabricCode());
    gl.uniform4fv(this._u(prog, 'uClimate'), climate.snowVec);
    gl.uniform4f(this._u(prog, 'uWindRender'), climate.windVec[0], climate.windVec[1], p.windSpeed || 0.0, p.dryAeolianMode || 0.0);
    gl.uniform1f(this._u(prog, 'uSeed'), p.seed);
    gl.uniform1f(this._u(prog, 'uChemVis'), p.chemicalWeathering ?? DEFAULT_EROSION_PARAMS.chemicalWeathering);
    gl.uniform1f(this._u(prog, 'uHasCaves'), 0.0);
    gl.uniform1f(this._u(prog, 'uUseVecDisp'), opts.vecDispTex ? 1.0 : 0.0);
    gl.uniform1f(this._u(prog, 'uMaskOverlay'), opts.maskOverlay ? 1.0 : 0.0);
    const wh = opts.worldHorizon;
    const whMode = (opts.fogEnabled === false) ? -1.0 : (wh ? 1.0 : 0.0);
    gl.uniform4f(this._u(prog, 'uWorldHorizon'), wh ? wh[0] : 0, wh ? wh[1] : 0, wh ? wh[2] : 0, whMode);
    const ef = opts.edgeFalloff;
    gl.uniform4f(this._u(prog, 'uEdgeFalloff'), ef ? ef[0] : 0.72, ef ? ef[1] : 0.98, ef ? Number(ef[2] || 0) : 0.0, opts.roadTex ? 1.0 : 0.0);
    const ep = opts.edgePlainCol;
    gl.uniform4f(this._u(prog, 'uEdgePlainCol'), ep ? ep[0] : 0, ep ? ep[1] : 0, ep ? ep[2] : 0, ep ? 1.0 : 0.0);
    this._bindTex(prog, 'uRoadTex', opts.roadTex || this.dummyZeroTex, 11);
    const pal = opts.palette;
    const noFol = (opts.noFoliage || this.params.noFoliage) ? -1.0 : 1.0;
    if (pal) {
      gl.uniform4f(this._u(prog, 'uPalRockA'), pal.rockA[0], pal.rockA[1], pal.rockA[2], 1.0);
      gl.uniform4f(this._u(prog, 'uPalRockB'), pal.rockB[0], pal.rockB[1], pal.rockB[2], pal.waterStyle ?? 1.0);
      gl.uniform4f(this._u(prog, 'uPalCoarse'), pal.coarse[0], pal.coarse[1], pal.coarse[2], noFol);
      gl.uniform4f(this._u(prog, 'uPalFine'), pal.fine[0], pal.fine[1], pal.fine[2], pal.oasisMode ?? 1.0);
    } else {
      gl.uniform4f(this._u(prog, 'uPalRockA'), 0, 0, 0, 0);
      gl.uniform4f(this._u(prog, 'uPalRockB'), 0, 0, 0, 0);
      gl.uniform4f(this._u(prog, 'uPalCoarse'), 0, 0, 0, noFol);
      gl.uniform4f(this._u(prog, 'uPalFine'), 0, 0, 0, 0);
    }

    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
    return { triangles: mesh.triangles, lodN };
  }

  /** Renders instanced 3D bedrock outcrops & gravity-settled calved boulders (original 5079 ROCK_INSTANCE). */
  renderRocks(viewProj, eye, sunDir, timeSec, tx = {}, opts = {}) {
    const p = this.params;
    if (p.showOutcrops === false || !this.rockCalving || this.rockCalving.rocks.length === 0) return 0;
    const gl = this.gl;
    const cx = tx.centerX ?? 0;
    const cz = tx.centerZ ?? 0;
    const baseY = tx.baseFloorY ?? this.sourceBaseFloorY ?? 0;
    const spanX = tx.spanX ?? this.regionSpanX ?? p.worldSpan;
    const spanZ = tx.spanZ ?? this.regionSpanZ ?? p.worldSpan;
    const m = this._buildLocalViewProj(viewProj, eye, cx, baseY, cz, spanX, spanZ);

    const { hardnessVec, strataVec } = this._getHardnessUniforms();
    const layerVisVec = this._getLayerVisUniforms();
    const climate = this._getClimateUniforms();
    const viewCode = opts.viewMode ?? 0;
    const prog = this.progRockInstance;

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(prog);
    gl.bindVertexArray(this.rockVao);
    this._bindTex(prog, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
    this._bindTex(prog, 'uSnowTex', this.snowTex[this.snowIdx], 1);
    this._bindTex(prog, 'uChemTex', this.chemTex[this.chemIdx], 2);
    this._bindTex(prog, 'uMineralTex', this.mineralTex[this.mineralIdx], 3);
    this._bindTex(prog, 'uRockSdfTex', this.rockSdfTex, 4);

    gl.uniformMatrix4fv(this._u(prog, 'uViewProj'), false, m);
    gl.uniform3fv(this._u(prog, 'uCameraPos'), this._tmpEye);
    gl.uniform3fv(this._u(prog, 'uSunDir'), sunDir);
    gl.uniform4f(this._u(prog, 'uRenderDomain'), p.worldSpan, this.gridRes, (p.showWater && p.waterLayerEnabled !== false) ? 1.0 : 0.0, timeSec);
    gl.uniform4fv(this._u(prog, 'uLayerVis'), layerVisVec);
    gl.uniform4fv(this._u(prog, 'uHardnessParams'), hardnessVec);
    gl.uniform4fv(this._u(prog, 'uStrataOrient'), strataVec);
    this._bindStrataColumnUniforms(prog);
    gl.uniform4fv(this._u(prog, 'uClimate'), climate.snowVec);
    gl.uniform1i(this._u(prog, 'uViewMode'), viewCode);
    gl.uniform1i(this._u(prog, 'uMaterialTheme'), this._themeCode());
    gl.uniform1i(this._u(prog, 'uFabricMode'), this._fabricCode());
    gl.uniform1f(this._u(prog, 'uSeed'), p.seed);
    gl.uniform1f(this._u(prog, 'uChemWeather'), p.chemicalWeathering ?? 0.7);
    gl.uniform1f(this._u(prog, 'uDisableFog'), opts.fogEnabled === false ? 1.0 : 0.0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.rockInstVbo);
    const subs = this.rockCalving.atlas.submeshes;
    let totalDrawn = 0;
    for (let b = 0; b < subs.length; b++) {
      const count = Math.min(512, this.rockCalving.bucketCounts[b] || 0);
      if (count <= 0) continue;
      gl.uniform1i(this._u(prog, 'uRockArchetype'), b);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.rockCalving.bucketData[b].subarray(0, count * 16));
      gl.drawElementsInstanced(gl.TRIANGLES, subs[b].indexCount, gl.UNSIGNED_SHORT, subs[b].firstIndex * 2, count);
      totalDrawn += count;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return totalDrawn;
  }

  /** Renders GPU-instanced 5-blade 3D grass tufts (original 5079 GrassSystem + GRASS_INSTANCE). */
  renderGrass(viewProj, eye, sunDir, timeSec, tx = {}, opts = {}) {
    const p = this.params;
    const viewCode = opts.viewMode ?? 0;
    if (!p.grassEnabled || (p.grassDensity ?? 0.5) <= 0.01 || (viewCode !== 0 && viewCode !== 4)) return 0;
    const cx = tx.centerX ?? 0;
    const cz = tx.centerZ ?? 0;
    const baseY = tx.baseFloorY ?? this.sourceBaseFloorY ?? 0;
    const spanX = tx.spanX ?? this.regionSpanX ?? p.worldSpan;
    const spanZ = tx.spanZ ?? this.regionSpanZ ?? p.worldSpan;
    const camDist = Math.hypot(eye[0] - cx, eye[1] - (baseY + p.relief * 0.25), eye[2] - cz);
    const maxDist = Math.max(900, Math.hypot(spanX, spanZ) * 1.45);
    if (camDist > maxDist) return 0;

    const lodFactor = Math.max(0.15, Math.min(1.0, 1.0 - (camDist / maxDist) * 0.72));
    const maxCap = this._isSoftwareGl ? 10000 : MAX_GRASS_TUFTS;
    const tuftCount = Math.max(512, Math.min(maxCap, Math.round((p.grassDensity ?? 0.55) * maxCap * lodFactor)));

    const gl = this.gl;
    const shared = getSharedGrassVao(gl, this._shared);
    const m = this._buildLocalViewProj(viewProj, eye, cx, baseY, cz, spanX, spanZ);
    const { strataVec } = this._getHardnessUniforms();
    const climate = this._getClimateUniforms();
    const prog = this.progGrassInstance;

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(prog);
    gl.bindVertexArray(shared.grassVao);

    this._bindTex(prog, 'uTerrainTex', this.terrainTex[this.terrainIdx], 0);
    this._bindTex(prog, 'uSnowTex', this.snowTex[this.snowIdx], 1);
    gl.uniformMatrix4fv(this._u(prog, 'uViewProj'), false, m);
    gl.uniform3fv(this._u(prog, 'uCameraPos'), this._tmpEye);
    gl.uniform3fv(this._u(prog, 'uSunDir'), sunDir);
    gl.uniform4f(this._u(prog, 'uRenderDomain'), p.worldSpan, this.gridRes, p.showWater ? 1.0 : 0.0, timeSec);
    gl.uniform4f(this._u(prog, 'uGrassParams'), tuftCount, p.grassHeight ?? 1.15, p.grassWindSway ?? 0.65, p.grassSlopeMax ?? 0.62);
    gl.uniform4f(this._u(prog, 'uGrassStyle'), p.grassMode ?? 0, p.grassDryBlend ?? 0.15, p.grassElevMax ?? 0.52, p.grassPatchiness ?? 0.58);
    gl.uniform4f(this._u(prog, 'uWindRender'), climate.windVec[0], climate.windVec[1], p.windSpeed || 0.25, p.dryAeolianMode || 0.0);
    gl.uniform4fv(this._u(prog, 'uStrataOrient'), strataVec);
    gl.uniform1i(this._u(prog, 'uViewMode'), viewCode);
    gl.uniform1i(this._u(prog, 'uMaterialTheme'), this._themeCode());
    gl.uniform1f(this._u(prog, 'uSeed'), p.seed);
    gl.uniform1f(this._u(prog, 'uDisableFog'), opts.fogEnabled === false ? 1.0 : 0.0);

    gl.drawElementsInstanced(gl.TRIANGLES, shared.grassIndexCount, gl.UNSIGNED_SHORT, 0, tuftCount);
    gl.enable(gl.CULL_FACE);
    return tuftCount;
  }

  /**
   * Renders live 3D GPU raindrops, snowflakes, saltating wind grains & rockfall particles
   * translated & scaled to any rectangular region box.
   */
  renderParticles(viewProj, eye, regionCenterXZ = [0, 0], baseFloorY = 0, spanX = null, spanZ = null) {
    if (!this.simBuffersReady || !this._particlesSeeded || !this.partPosAge) return;
    const p = this.params;
    const climate = this._getClimateUniforms();
    if (!p.showParticles || (p.particleOpacity ?? 0.85) <= 0.01 || !climate.anyParticleSpecies) return;
    const gl = this.gl;
    const activeCount = this.getEffectiveParticleCount();

    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(this.progParticleRender);
    gl.bindVertexArray(this.emptyVao);

    this._bindTex(this.progParticleRender, 'uPosAgeTex', this.partPosAge[this.partIdx], 0);
    this._bindTex(this.progParticleRender, 'uVelWaterTex', this.partVelWater[this.partIdx], 1);
    this._bindTex(this.progParticleRender, 'uSedimentTex', this.partSediment[this.partIdx], 2);
    this._bindTex(this.progParticleRender, 'uTerrainTex', this.terrainTex[this.terrainIdx], 3);

    const m = this._buildLocalViewProj(
      viewProj,
      eye,
      regionCenterXZ[0],
      baseFloorY,
      regionCenterXZ[1],
      spanX ?? this.regionSpanX ?? p.worldSpan,
      spanZ ?? this.regionSpanZ ?? p.worldSpan
    );

    gl.uniformMatrix4fv(this._u(this.progParticleRender, 'uViewProj'), false, m);
    gl.uniform3fv(this._u(this.progParticleRender, 'uCameraPos'), this._tmpEye);
    gl.uniform4fv(this._u(this.progParticleRender, 'uSpeciesVis'), this._getSpeciesVisUniform());
    gl.uniform4f(this._u(this.progParticleRender, 'uPartVis'), p.worldSpan, this.gridRes, p.particleOpacity ?? 0.85, activeCount);

    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, activeCount);

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.bindVertexArray(null);
  }

  /** Restored 5079 mesh extractor for direct .OBJ/.STL/.GLB export from live GPU heightfield (plus optional 3D overhang displacement). */
  extractMeshForExport(exportStep = 2, vecDisp = null, vecDispRes = 0) {
    const gl = this.gl;
    const R = this.gridRes;
    const raw = new Float32Array(R * R * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTerrainSingle[this.terrainIdx]);
    gl.readPixels(0, 0, R, R, gl.RGBA, gl.FLOAT, raw);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const stride = Math.max(1, exportStep | 0);
    const M = Math.floor((R - 1) / stride) + 1;
    const vCount = M * M;
    const positions = new Float32Array(vCount * 3);
    const normals = new Float32Array(vCount * 3);
    const uvs = new Float32Array(vCount * 2);
    const indices = new Uint32Array((M - 1) * (M - 1) * 6);
    const spanX = this.regionSpanX || this.params.worldSpan;
    const spanZ = this.regionSpanZ || this.params.worldSpan;
    const dxW = spanX / Math.max(1, R - 1);
    const dzW = spanZ / Math.max(1, R - 1);
    const hAt = (ix, iz) => {
      const cx = Math.max(0, Math.min(R - 1, ix));
      const cz = Math.max(0, Math.min(R - 1, iz));
      const o = (cz * R + cx) * 4;
      return raw[o] + raw[o + 1] + raw[o + 2];
    };
    const useVd = Boolean(vecDisp && vecDispRes > 1);
    const posAt = (u, v, ix, iz, out) => {
      let x = (u - 0.5) * spanX;
      let y = hAt(ix, iz) + this.sourceBaseFloorY;
      let z = (v - 0.5) * spanZ;
      if (useVd) {
        const fx = Math.max(0, Math.min(vecDispRes - 1.0001, u * (vecDispRes - 1)));
        const fz = Math.max(0, Math.min(vecDispRes - 1.0001, v * (vecDispRes - 1)));
        const x0 = fx | 0, z0 = fz | 0;
        const x1 = Math.min(vecDispRes - 1, x0 + 1);
        const z1 = Math.min(vecDispRes - 1, z0 + 1);
        const tx = fx - x0, tz = fz - z0;
        const w00 = (1 - tx) * (1 - tz), w10 = tx * (1 - tz), w01 = (1 - tx) * tz, w11 = tx * tz;
        const i00 = (z0 * vecDispRes + x0) * 4, i10 = (z0 * vecDispRes + x1) * 4;
        const i01 = (z1 * vecDispRes + x0) * 4, i11 = (z1 * vecDispRes + x1) * 4;
        x += vecDisp[i00] * w00 + vecDisp[i10] * w10 + vecDisp[i01] * w01 + vecDisp[i11] * w11;
        y += vecDisp[i00 + 1] * w00 + vecDisp[i10 + 1] * w10 + vecDisp[i01 + 1] * w01 + vecDisp[i11 + 1] * w11;
        z += vecDisp[i00 + 2] * w00 + vecDisp[i10 + 2] * w10 + vecDisp[i01 + 2] * w01 + vecDisp[i11 + 2] * w11;
      }
      out[0] = x; out[1] = y; out[2] = z;
    };
    const pC = [0, 0, 0], pL = [0, 0, 0], pR = [0, 0, 0], pD = [0, 0, 0], pU = [0, 0, 0];
    for (let gz = 0; gz < M; gz++) {
      const iz = Math.min(R - 1, gz * stride);
      const v = iz / (R - 1);
      for (let gx = 0; gx < M; gx++) {
        const ix = Math.min(R - 1, gx * stride);
        const u = ix / (R - 1);
        const vi = gz * M + gx;
        posAt(u, v, ix, iz, pC);
        positions[vi * 3] = pC[0];
        positions[vi * 3 + 1] = pC[1];
        positions[vi * 3 + 2] = pC[2];
        if (useVd) {
          const ixL = Math.max(0, ix - 1), ixR = Math.min(R - 1, ix + 1);
          const izD = Math.max(0, iz - 1), izU = Math.min(R - 1, iz + 1);
          posAt(ixL / (R - 1), v, ixL, iz, pL);
          posAt(ixR / (R - 1), v, ixR, iz, pR);
          posAt(u, izD / (R - 1), ix, izD, pD);
          posAt(u, izU / (R - 1), ix, izU, pU);
          const tx0 = pR[0] - pL[0], tx1 = pR[1] - pL[1], tx2 = pR[2] - pL[2];
          const tz0 = pU[0] - pD[0], tz1 = pU[1] - pD[1], tz2 = pU[2] - pD[2];
          const nx = tz1 * tx2 - tz2 * tx1;
          const ny = tz2 * tx0 - tz0 * tx2;
          const nz = tz0 * tx1 - tz1 * tx0;
          const nl = Math.hypot(nx, ny, nz) || 1;
          normals[vi * 3] = nx / nl;
          normals[vi * 3 + 1] = ny / nl;
          normals[vi * 3 + 2] = nz / nl;
        } else {
          const dhdx = (hAt(ix + 1, iz) - hAt(ix - 1, iz)) / (2 * dxW);
          const dhdz = (hAt(ix, iz + 1) - hAt(ix, iz - 1)) / (2 * dzW);
          const nl = Math.hypot(dhdx, 1, dhdz) || 1;
          normals[vi * 3] = -dhdx / nl;
          normals[vi * 3 + 1] = 1 / nl;
          normals[vi * 3 + 2] = -dhdz / nl;
        }
        uvs[vi * 2] = u;
        uvs[vi * 2 + 1] = v;
      }
    }
    let ip = 0;
    for (let gz = 0; gz < M - 1; gz++) {
      for (let gx = 0; gx < M - 1; gx++) {
        const i00 = gz * M + gx;
        indices[ip++] = i00; indices[ip++] = i00 + M; indices[ip++] = i00 + 1;
        indices[ip++] = i00 + 1; indices[ip++] = i00 + M; indices[ip++] = i00 + M + 1;
      }
    }
    return { positions, normals, uvs, indices, vertexCount: vCount, indexCount: indices.length };
  }

  /**
   * Readback GPU float32 terrain + cryosphere + chemistry back into `Region.runtime`
   * ONLY when the user finishes simulating and wants to bake / export to mesh (.OBJ/.STL/.GLB).
   */
  readbackToRegionRuntime(region) {
    if (!region?.runtime?.heights) return null;
    const gl = this.gl;
    const R = this.gridRes;
    const rawTerr = new Float32Array(R * R * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboTerrainSingle[this.terrainIdx]);
    gl.readPixels(0, 0, R, R, gl.RGBA, gl.FLOAT, rawTerr);

    const rawSnow = new Float32Array(R * R * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboSnowClear[this.snowIdx]);
    gl.readPixels(0, 0, R, R, gl.RGBA, gl.FLOAT, rawSnow);

    const rawChem = new Float32Array(R * R * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboChem[this.chemIdx]);
    gl.readPixels(0, 0, R, R, gl.RGBA, gl.FLOAT, rawChem);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    const Rt = region.runtime;
    const Nx = Rt.nx, Nz = Rt.nz;
    const baseY = this.hasGpuSourceFromRegion ? this.sourceBaseFloorY : (Rt.baseFloorY ?? -18);
    Rt.baseFloorY = baseY;
    if (!Rt.bedrock || Rt.bedrock.length !== Nx * Nz) Rt.bedrock = new Float32Array(Nx * Nz);
    if (!Rt.sediment || Rt.sediment.length !== Nx * Nz) Rt.sediment = new Float32Array(Nx * Nz);
    if (!Rt.water || Rt.water.length !== Nx * Nz) Rt.water = new Float32Array(Nx * Nz);
    if (!Rt.snow || Rt.snow.length !== Nx * Nz) Rt.snow = new Float32Array(Nx * Nz);
    if (!Rt.chemRust || Rt.chemRust.length !== Nx * Nz) Rt.chemRust = new Float32Array(Nx * Nz);

    const sampleBilinear = (arr, u, v, ch) => {
      const fx = Math.max(0, Math.min(R - 1.001, u * (R - 1)));
      const fz = Math.max(0, Math.min(R - 1.001, v * (R - 1)));
      const x0 = Math.floor(fx), z0 = Math.floor(fz);
      const x1 = Math.min(R - 1, x0 + 1), z1 = Math.min(R - 1, z0 + 1);
      const tx = fx - x0, tz = fz - z0;
      const v00 = arr[(z0 * R + x0) * 4 + ch];
      const v10 = arr[(z0 * R + x1) * 4 + ch];
      const v01 = arr[(z1 * R + x0) * 4 + ch];
      const v11 = arr[(z1 * R + x1) * 4 + ch];
      return (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz;
    };

    for (let z = 0; z < Nz; z++) {
      const v = z / Math.max(1, Nz - 1);
      for (let x = 0; x < Nx; x++) {
        const u = x / Math.max(1, Nx - 1);
        const i = z * Nx + x;
        const bed = sampleBilinear(rawTerr, u, v, 0);
        const coarse = sampleBilinear(rawTerr, u, v, 1);
        const fine = sampleBilinear(rawTerr, u, v, 2);
        const wat = sampleBilinear(rawTerr, u, v, 3);
        const snw = sampleBilinear(rawSnow, u, v, 0) + sampleBilinear(rawSnow, u, v, 1);
        const rust = sampleBilinear(rawChem, u, v, 0);
        const mask = Rt.coverage ? Rt.coverage[i] : (Rt.mask ? Rt.mask[i] : 1.0);

        Rt.bedrock[i] = baseY + bed;
        Rt.sediment[i] = coarse + fine;
        Rt.heights[i] = baseY + bed + coarse + fine + snw;
        Rt.water[i] = wat * mask;
        Rt.snow[i] = snw * mask;
        Rt.chemRust[i] = rust;
      }
    }

    region.gpuSimBaked = true;
    region.meshDirty = true;
    return Rt;
  }
}

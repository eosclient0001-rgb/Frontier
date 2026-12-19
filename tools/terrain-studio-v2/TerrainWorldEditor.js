/*==========================================================================================================================================
                                                      TERRAINWORLDEDITOR.JS
==========================================================================================================================================*/
// Main Studio Controller for Frontier SDF Terrain Studio (styled 1:1 with 3D Clay Studio):
// - Infinite Sparse-Tile 2D World Mask + Independent Toggleable Terrain Bounds Boxes
// - Calibrated Non-Blinding Dark-Studio 3D Ocean & Landscape Renderer (ACES Tonemapped)
// - First-Class 3D Spline Landforms + Interactive 3D XYZ (Up/Down Y-Axis) Transform Gizmo
// - Space-Efficient Thin-Slab SDF Architecture + Composable Layer Stack + Per-Layer Boundary Falloffs

import { WorldMask2D } from './Engine/WorldMask2D.js';
import {
    BOUNDARY_FALLOFF_MODES,
    COMBINE_MODES,
    LAYER_TYPE_META,
    LANDFORM_FAMILIES,
    LANDFORM_PLACEMENT_MODES,
    LANDFORM_ARCHETYPES,
    LANDFORM_ARCHETYPE_LIST,
    LANDFORM_STARTER_PRESETS,
    LANDFORM_BIOME_OPTIONS,
    CORE_12_LANDFORMS,
    GetLandformArchetype,
    CreateDefaultLandformParams,
    CreateTerrainLayer,
    EvaluateTerrainRegion,
    StitchAdjacentRegionBorders,
    ExportWorldTerrainsObj,
    ExportWorldTerrainsBinaryStl,
    SeedThreeDemoTerrains,
    SyncGpuEngineFromRegionStack,
    Clamp
} from './Engine/TerrainLayerStack.js';
import { WorldMap2DCanvas } from './Engine/WorldMap2DCanvas.js';
import { TerrainOceanViewport } from './Engine/TerrainOceanViewport.js';
import {
    GpuErosionEngine5079,
    MAX_GPU_PARTICLES,
    TERRAIN_RESOLUTION_OPTIONS,
    normalizeTerrainResolution
} from './Engine/Simulation/GpuErosionEngine5079.js';
import { DEFAULT_EROSION_PARAMS, EROSION_LANDSCAPES, MATERIAL_THEMES } from './Engine/Simulation/ErosionPresets5079.js';
import { STRATA_COLUMN_PRESETS } from './Engine/Simulation/StratigraphicColumn.js';
import {
    CLIMATE_REGIMES as CLIMATE_REGIMES_5079,
    climateDefaultsForLandscape,
    climateRegimeFor,
    seasonalClimateAt
} from './Engine/Simulation/SeasonalClimate.js';
// Legacy CPU ErosionPhysicsEngine.js removed from execution path — all erosion runs 100% on GPU via GpuErosionEngine5079!
import {
    EROSION_PRESETS, GetErosionPreset, BuildPresetWorld
} from './Engine/ErosionPresets.js';
import {
    DATA_MAP_CATALOG, ComputeDataMaps, STAMP_CATALOG, SampleStamp,
    SATMAP_RAMPS, ComposeSurfaceColors, ExportMapPngBytes, ExportSurfacePngBytes,
    ExportMapRawBytes
} from './Engine/GaeaTexturingAndStamps.js';
import {
    ConstructGlyph,
    MakeEl,
    MakePropertyGroup,
    MakeSliderPillRow,
    MakeSelectRow,
    MakeBoundaryFalloffGraph,
    MakePageCarousel,
    MakeChevronRow,
    MakeTransformTable,
    MakeF76BakeCard
} from './StudioControls.js';
import {
    exportFractureMeshObj,
    exportFractureMeshBinaryStl,
    exportFractureMeshGlb
} from './Engine/RockCliff/Core/QefDualContour.js';
import {
    ROCK2_COMBINE_MODES,
    ROCK2_BOOLEAN_MODES,
    ROCK2_SCULPT_BRUSH_MODES,
    ROCK2_STONE_TONES,
    ROCK2_NODE_CATALOG,
    ROCK2_MODIFIER_CATALOG,
    ROCK2_STARTER_STACKS,
    ROCK2_ROCK_POOL_OPTIONS,
    ROCK2_ARCH_SPLINE_PRESETS,
    ROCK2_WEATHERING_CLIMATES,
    ROCK2_WEATHERING_CLIMATE_OPTIONS,
    ROCK2_WEATHERING_LAYER_CATALOG,
    ROCK2_WEATHERING_PRESETS,
    getRock2WeatheringSpec,
    getRock2WeatheringPreset,
    createDefaultRock2WeatheringSim,
    stepRock2WeatheringSimulation,
    createRock2WeatheringLayer,
    cloneRock2WeatheringLayer,
    buildRock2WeatheringPresetLayers,
    isRock2ModifierType,
    isRock2BooleanLayer,
    isRock2BooleanCombineMode,
    setRock2LayerBooleanMode,
    resolveRock2EffectiveSculptOp,
    appendRock2SculptDab,
    undoLastRock2SculptStroke,
    clearRock2SculptLayer,
    removeFloatingRock2SdfIslands,
    getRock2NodeSpec,
    buildRock2SplinePresetKnots,
    normalizeSplineKnots,
    createRock2Generator,
    createRock2Layer,
    cloneRock2Layer,
    createDefaultRock2Document,
    evaluateRock2GeneratorInstances,
    getOrCreateRock2InstanceOverride,
    hasActiveRock2InstanceOverride,
    compileRock2Stack,
    bakeRock2StackQefMesh,
    serializeRock2Document,
    deserializeRock2Document,
    DEFAULT_ROCK2_HYDRAULIC_EROSION_PARAMS,
    DEFAULT_ROCK2_WIND_EROSION_PARAMS,
    ROCK2_WIND_SHIFT_MODE_OPTIONS,
    ROCK2_SIM_PROCESS_DEFS,
    ROCK2_SIM_LAYER_SPECS,
    ROCK2_SIM_LAYER_CATALOG,
    ROCK2_HYDRAULIC_EROSION_PRESETS,
    ROCK2_WIND_EROSION_PRESETS,
    getRock2SimLayerSpec,
    createRock2SimulationLayer,
    normalizeRock2SimulationStack,
    getAuthoritativeRock2HydraulicLayer,
    getAuthoritativeRock2WindLayer,
    Rock2RealtimeSimulator
} from './Engine/RockCliff/RockFormationStackEngine.js';
import {
    WIND_SECTOR_LABELS_REL,
    effectiveWindAzimuthAtStep,
    describeWindRegime,
    windCompassFromAzimuth,
    azimuthForWindFromBearing,
    COMPASS_FROM_PRESETS
} from './Engine/RockCliff/WindRegime.js';
import { RockFormation2Viewport } from './Engine/RockCliff/RockFormation2Viewport.js';

const MASK_PALETTE = ['#58b982', '#5ac8fa', '#a3d977', '#e8c27a', '#f0935b', '#d6a2e8'];

const SPLINE_MODES = [
    ['3D Elevation Ramp (Cut & Fill — Gizmo Y ↕)', 'grade'],
    ['3D SDF Rock Bridge / Overhang Arch', 'arch3d'],
    ['3D Mountain Tunnel Bore (Arched Roof + Flat Floor)', 'tunnel'],
    ['Mountain Crest Uplift (+Height)', 'ridge'],
    ['River Valley (3D Graded Channel)', 'river'],
    ['Canyon Gorge (Deep Carve)', 'canyon'],
    ['Hydrostatic Lake Basin', 'lake']
];

const AUTOSAVE_DB_NAME = 'frontier-terrain-world-studio-db';
const AUTOSAVE_STORE = 'workspaces';
const AUTOSAVE_KEY = 'autosave-v2-12landforms';

class TerrainWorldStudioApp
{
    constructor()
    {
        this.world = new WorldMask2D();
        SeedThreeDemoTerrains(this.world);

        const UrlParams = new URLSearchParams(window.location.search);
        const ReqWs = UrlParams.get('ws') || UrlParams.get('mode');
        this.workspaceMode = (ReqWs === '2d' || ReqWs === '3d' || ReqWs === 'split' || ReqWs === 'rock2') ? ReqWs : '3d';
        this.inspectorTab = this.workspaceMode === 'rock2' ? 'rock2' : 'layers';
        this.outlinerFilter = 'all';  // 'all' | 'terrains' | 'forms' | 'sim' | 'masks'
        this.outlinerSearch = '';
        this.selectedEntity = { kind: 'region', id: null };
        this.entityPageByKey = new Map();
        this._collapsedRegions = new Set();
        this._contentBrowser = { open: false, category: 'all', search: '', view: 'grid', selectedId: null };
        this._simLastBakedStep = new Map();

        // ---- RockFormation 2.0 Composable Pure-SDF Rock Outliner + Weathering Stack + Real-Time Simulation Layers ----
        const InitRock2Stack = createDefaultRock2Document('stack-cliff-outcrop');
        // Pre-seed pristine (`bakeSteps: 0`, paused) `5079e133` Hydraulic (Rain) & Wind Erosion layers so
        // both real-time Rain Runoff and Wind Saltation are ready in 1 click without altering the base rock!
        const InitHydLayer = createRock2SimulationLayer('hydraulic-erosion');
        const InitWindLayer = createRock2SimulationLayer('wind-erosion');
        InitRock2Stack.simulationStack = [InitHydLayer, InitWindLayer];
        const ReqWthPreset = UrlParams.get('wpreset');
        const ReqR2Panel = UrlParams.get('r2panel');
        const ReqSim = UrlParams.get('sim');
        if (ReqWthPreset && ROCK2_WEATHERING_PRESETS.some(p => p.id === ReqWthPreset))
        {
            const Wp = getRock2WeatheringPreset(ReqWthPreset);
            InitRock2Stack.weatheringPresetId = Wp.id;
            InitRock2Stack.weatheringStack = buildRock2WeatheringPresetLayers(Wp.id);
            InitRock2Stack.weatheringSim = createDefaultRock2WeatheringSim({
                climate: Wp.climate || 'desert_thermal',
                ...(Wp.simOverrides || {})
            });
            stepRock2WeatheringSimulation(InitRock2Stack.weatheringSim, 0);
        }
        const InitR2Panel = (ReqR2Panel === 'simulation' || ReqSim === 'wind' || ReqSim === 'rain' || ReqSim === 'hydraulic')
            ? 'simulation'
            : (ReqWthPreset || ReqR2Panel === 'weathering' ? 'weathering' : 'outliner');
        const InitSim = new Rock2RealtimeSimulator({ resolution: 112, particleCount: 1800, rainParticleCount: 2400, particlesPerStep: 180, stepsPerFrame: 2 });
        if (ReqSim === 'wind') InitSim.simSoloProcess = 'wind';
        else if (ReqSim === 'all') InitSim.simPlaybackMode = 'all';
        else InitSim.simSoloProcess = 'hydraulic';
        if (UrlParams.get('rain') === '1' || UrlParams.get('particles') === 'rain')
        {
            InitSim.previewRainCurtain = true;
            InitSim.showRainParticles = true;
        }
        this.rock2 = {
            stack: InitRock2Stack,
            selectedLayerId: InitRock2Stack.layers[0]?.id || null,
            selectedInstanceIndex: -1,
            inspectorPanel: InitR2Panel, // 'outliner' | 'weathering' | 'simulation'
            selectedWeatheringLayerId: InitRock2Stack.weatheringStack[0]?.id || null,
            selectedSimLayerId: ReqSim === 'wind' ? InitWindLayer.id : InitHydLayer.id,
            activeRainPresetId: 'custom',
            activeWindPresetId: 'custom',
            simulator: InitSim,
            compiled: null,
            qefMesh: null,
            qefStats: null,
            qefDirty: true,
            meshResolution: InitRock2Stack.meshResolution || 72,
            _qefTimer: null,
            undoStack: [],
            redoStack: []
        };

        // ---- Unified 5079e13 Pure-GPU Multi-Physics Simulation State (0 CPU erosion!) ----
        const DefaultLandscape = DEFAULT_EROSION_PARAMS.landscape || 'icelandic-highlands';
        const OrigClimate = climateDefaultsForLandscape(DefaultLandscape);
        const OrigRegime = climateRegimeFor(OrigClimate.climateRegime);

        // Kept as UI metadata mirror for Gaea texturing / preset gallery (simulation runs strictly via this.gpuSim)
        this.sim = {
            playing: false,
            stepRate: 4,
            accumulator: 0,
            presetId: DefaultLandscape,
            climateRegimeId: OrigRegime.id,
            latitudeDeg: OrigClimate.climateLatitudeDeg,
            startDay: OrigClimate.climateStartDayOfYear,
            bakeYears: 2,
            mapLensId: null,
            rampId: 'satelliteDesert',
            stampId: 'crossBeddedSandstone',
            stampStrength: 1.0,
            shareWeather: false       // mirrors gpuSim.scope === 'simultaneous'
        };

        this.gpuSim = {
            playing: false,
            scope: 'solo',            // 'solo' = 1 region at a time · 'simultaneous' = all/selected regions
            renderMode: 'fidelity5079', // 'fidelity5079' (original 5079 shaders) | 'sdf-raymarch'
            resolution: DEFAULT_EROSION_PARAMS.gridSize || 512,
            climateEnabled: OrigClimate.seasonalClimateMode > 0, // true = Seasons · false = All-Process
            climateRegimeId: OrigRegime.id,
            latitudeDeg: OrigClimate.climateLatitudeDeg,
            startDay: OrigClimate.climateStartDayOfYear,
            climateYearsToSimulate: OrigClimate.climateYearsToSimulate,
            climateStepsPerYear: OrigClimate.climateStepsPerYear,
            materialTheme: DEFAULT_EROSION_PARAMS.materialTheme ?? 1,
            fabricMode: DEFAULT_EROSION_PARAMS.fabricMode ?? 0,
            fabricStrength: DEFAULT_EROSION_PARAMS.fabricStrength ?? 1.0,
            landscapeId: DefaultLandscape,
            showParticles: true,
            showOutcrops: true,
            grassEnabled: true,
            grassDensity: 0.55,
            particleCount: DEFAULT_EROSION_PARAMS.particleCount || 26624,
            autoScaleParticleDensity: true,
            brushMode: 'orbit',
            brushRadius: 48,
            substepsPerFrame: 2,
            maxConcurrentPerFrame: 4,
            _rrCursor: 0,
            _bakeJob: null
        };

        this.activeRegionId = this.world.regions[0]?.id || null;
        this.selectedRegionIds = new Set(this.activeRegionId ? [this.activeRegionId] : []);
        // Select the Spline layer by default on Terrain 01 so the 3D Gizmo is immediately visible & ready!
        const InitReg = this.world.regions[0];
        const InitSpline = InitReg?.stack.find(L => L.type === 'spline');
        this.activeLayerId = InitSpline?.id || InitReg?.stack[0]?.id || null;

        this.undoStack = [];
        this.redoStack = [];
        this._evalTimer = null;
        this._autosaveTimer = null;
        this.partitionTileSizeM = 1100;

        // 1. Initialize Infinite 2D World Mask Canvas
        this.map2D = new WorldMap2DCanvas(document.getElementById('Canvas2D'), this.world, {
            onCursorMove: (Wx, Wz) =>
            {
                const El = document.getElementById('Hud2DCoords');
                if (El) El.textContent = `${(Wx / 1000).toFixed(2)}, ${(Wz / 1000).toFixed(2)} km`;
            },
            onBeforeMaskEdit: () => this.pushUndoSnapshot(),
            onMaskLivePaint: () => this._scheduleDirtyRegionsEvaluation(),
            onMaskStrokeFinished: () =>
            {
                this._evaluateDirtyRegionsNow();
                this.refreshChrome();
            },
            onRegionSelectionChanged: (PrimaryId, SelectedArr) =>
            {
                this._setRegionSelection(PrimaryId, SelectedArr);
            },
                onRegionBoundsEdited: (Region, Finished) =>
                {
                    if (Finished)
                    {
                        EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
                        Region.meshDirty = true;
                        this._invalidateRegionGpuSim(Region, true);
                        this.map2D.invalidateRegionPreview(Region.id);
                        this.refreshChrome();
                        this.rebuildInspector();
                    }
                    else
                {
                    this._scheduleDirtyRegionsEvaluation();
                }
            },
            onCreateRegionFromBox: Bounds =>
            {
                this.pushUndoSnapshot();
                this._createNewRegionWithBounds(Bounds);
            },
            onDoubleClickRegion: Region =>
            {
                this._setRegionSelection(Region.id, [Region.id]);
                if (this.workspaceMode === '2d') this.setWorkspaceMode('split');
                this.view3D.frameRegion(Region);
            },
            onLayerStackChanged: (_Region, LayerId) =>
            {
                this.activeLayerId = LayerId;
                this.view3D.activeSplineLayerId = LayerId;
                this.refreshChrome();
                this.rebuildInspector();
            },
            onSplineEdited: (Region, Layer, Finished, KnotIdx) =>
            {
                this.activeLayerId = Layer.id;
                this.view3D.activeSplineLayerId = Layer.id;
                if (Number.isInteger(KnotIdx)) this.view3D.selectedKnotIndex = KnotIdx;
                EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
                Region.meshDirty = true;
                this.map2D.invalidateRegionPreview(Region.id);
                if (Finished)
                {
                    this.refreshChrome();
                    this.rebuildInspector();
                }
            }
        });

        // 2. Initialize Calibrated Dark-Studio 3D Ocean + Spline Gizmo Viewport
        this.view3D = new TerrainOceanViewport(
            document.getElementById('Canvas3D'),
            document.getElementById('Overlay3D'),
            this.world,
            {
                onPickRegionIn3D: (Region, MultiToggle) =>
                {
                    const NextSet = new Set(this.selectedRegionIds);
                    if (MultiToggle)
                    {
                        if (NextSet.has(Region.id) && NextSet.size > 1) NextSet.delete(Region.id);
                        else NextSet.add(Region.id);
                    }
                    else
                    {
                        NextSet.clear();
                        NextSet.add(Region.id);
                    }
                    const Primary = NextSet.has(Region.id) ? Region.id : Array.from(NextSet)[0];
                    this._setRegionSelection(Primary, Array.from(NextSet));
                },
                onLandformSelected: (Region, Layer) =>
                {
                    this.activeRegionId = Region.id;
                    this.activeLayerId = Layer.id;
                    this.view3D.activeLandformLayerId = Layer.id;
                    this.view3D.activeSplineLayerId = null;
                    this.inspectorTab = 'layers';
                    this._syncInspectorTabButtons();
                    this.refreshChrome();
                    this.rebuildInspector();
                },
                onBeforeLandformGizmoEdit: () => this.pushUndoSnapshot(),
                onLandformGizmoLive: (Region, Layer) =>
                {
                    this.activeLayerId = Layer.id;
                    EvaluateTerrainRegion(this.world, Region, Layer.id);
                    Region.meshDirty = true;
                    this.map2D.invalidateRegionPreview(Region.id);
                    this.map2D.requestRedraw();
                },
                onLandformGizmoFinished: (Region, Layer) =>
                {
                    EvaluateTerrainRegion(this.world, Region, Layer.id);
                    Region.meshDirty = true;
                    this._invalidateRegionGpuSim(Region, true);
                    this.map2D.invalidateRegionPreview(Region.id);
                    this.refreshChrome();
                    this.rebuildInspector();
                },
                onSplineKnotSelected: (_Region, Layer, KnotIndex) =>
                {
                    this.activeLayerId = Layer.id;
                    this.view3D.activeSplineLayerId = Layer.id;
                    this.view3D.selectedKnotIndex = KnotIndex;
                    this.inspectorTab = 'spline';
                    this._syncInspectorTabButtons();
                    this.refreshChrome();
                    this.rebuildInspector();
                },
                onBeforeSplineGizmoEdit: () => this.pushUndoSnapshot(),
                onSplineGizmoLive: (Region, Layer) =>
                {
                    this.activeLayerId = Layer.id;
                    EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
                    Region.meshDirty = true;
                    this.map2D.invalidateRegionPreview(Region.id);
                    this.map2D.requestRedraw();
                    // Live-update Y slider readout if open!
                    if (this._activeKnotYSlider)
                    {
                        const K = Layer.points[this.view3D.selectedKnotIndex];
                        if (K && Number.isFinite(K[2])) this._activeKnotYSlider.SetValue(K[2]);
                    }
                },
                onSplineGizmoFinished: (Region, Layer) =>
                {
                    EvaluateTerrainRegion(this.world, Region, Layer.id);
                    Region.meshDirty = true;
                    this._invalidateRegionGpuSim(Region, true);
                    this.map2D.invalidateRegionPreview(Region.id);
                    this.refreshChrome();
                    this.rebuildInspector();
                },
                onSplineKnotAdded3D: (Region, Layer, KnotIdx) =>
                {
                    this.activeLayerId = Layer.id;
                    this.view3D.activeSplineLayerId = Layer.id;
                    this.view3D.selectedKnotIndex = KnotIdx;
                    EvaluateTerrainRegion(this.world, Region, Layer.id);
                    Region.meshDirty = true;
                    this._invalidateRegionGpuSim(Region, true);
                    this.map2D.invalidateRegionPreview(Region.id);
                    this.inspectorTab = 'spline';
                    this._syncInspectorTabButtons();
                    this.refreshChrome();
                    this.rebuildInspector();
                },
                onBeforeSculpt3D: () => this.pushUndoSnapshot(),
                onSculptLive3D: Region =>
                {
                    if (Region.dirty) EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
                    this._invalidateRegionGpuSim(Region, true);
                    this.map2D.invalidateRegionPreview(Region.id);
                },
                onSculptStrokeFinished3D: Region =>
                {
                    EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
                    Region.meshDirty = true;
                    this._invalidateRegionGpuSim(Region, true);
                    this.map2D.invalidateRegionPreview(Region.id);
                    this.refreshChrome();
                    this.rebuildInspector();
                },
                onEnsureRegionSim: (Region, PreviewOnly = true) =>
                    this._ensureRegionGpuSim(Region, true, { previewOnly: PreviewOnly })
            }
        );

        if (InitSpline) this.view3D.activeSplineLayerId = InitSpline.id;

        // 3. Initialize RockFormation 2.0 Composable Pure-SDF Plain Rock Layer Stack Viewport
        const Rock2Canvas = document.getElementById('CanvasRock2');
        const Rock2Overlay = document.getElementById('OverlayRock2');
        if (Rock2Canvas)
        {
            try
            {
                this.rock2View = new RockFormation2Viewport(Rock2Canvas, Rock2Overlay, {
                    onBeforeGizmoEdit: () => this._pushRock2UndoSnapshot(),
                    onLiveGizmoEdit: () => this._rebuildRock2StackNow(false),
                    onCommitGizmoEdit: () =>
                    {
                        this.refreshChrome();
                        this.rebuildInspector();
                    },
                    onSelectLayer: LayerId =>
                    {
                        if (!LayerId || !this.rock2?.stack?.layers?.some(L => L.id === LayerId)) return;
                        this.rock2.selectedLayerId = LayerId;
                        this.rock2.selectedInstanceIndex = -1;
                        if (this.rock2View)
                        {
                            this.rock2View.selectedInstanceIndex = -1;
                            this.rock2View.selectedKnotIndex = 0;
                            const SelLyr = this._getSelectedRock2Layer();
                            this.rock2View.setActiveLayer(SelLyr);
                            // When clicking a Boolean ghost rock in 3D, auto-enable Move (W) if it's a single rock so user can drag it immediately!
                            if (SelLyr && isRock2BooleanLayer(SelLyr) && (SelLyr.generator?.type || 'none') === 'none' && this.rock2View.gizmoToolMode === 'path')
                            {
                                this.rock2View.setGizmoToolMode('translate');
                            }
                        }
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    },
                    onSelectInstance: (LayerId, InstIdx) =>
                    {
                        if (!LayerId || !this.rock2?.stack?.layers?.some(L => L.id === LayerId)) return;
                        this.rock2.selectedLayerId = LayerId;
                        this.rock2.selectedInstanceIndex = (InstIdx >= 0) ? (InstIdx | 0) : -1;
                        if (this.rock2View)
                        {
                            this.rock2View.setActiveLayer(this._getSelectedRock2Layer());
                            this.rock2View.selectedInstanceIndex = this.rock2.selectedInstanceIndex;
                            if (this.rock2.selectedInstanceIndex >= 0 && this.rock2View.gizmoToolMode === 'path')
                            {
                                this.rock2View.setGizmoToolMode('translate');
                            }
                        }
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    },
                    onSculptStrokeStart: () =>
                    {
                        this._pushRock2UndoSnapshot();
                        const SculptLayer = this._getOrCreateActiveRock2SculptLayer();
                        this._sculptStrokeCounter = (this._sculptStrokeCounter || 0) + 1;
                        this._activeSculptLayerId = SculptLayer?.id || null;
                        if (this.rock2View && SculptLayer?.params)
                        {
                            this.rock2View.setSculptBrushPreview(SculptLayer.params);
                        }
                        return { strokeId: this._sculptStrokeCounter };
                    },
                    onSculptDab: Dab =>
                    {
                        const SculptLayer = this._getActiveRock2SculptLayerForPaint();
                        if (!SculptLayer) return;
                        appendRock2SculptDab(SculptLayer, Dab);
                        this._rebuildRock2StackNow(false);
                    },
                    onSculptStrokeEnd: () =>
                    {
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    }
                });
                this._rebuildRock2StackNow(true);
                this._bindRock2ViewportToolbar();
            }
            catch (Err)
            {
                console.error('[RockFormation 2.0] Viewport init failed, falling back gracefully:', Err);
                this.rock2View = null;
            }
        }

        // 5. Initialize Rock Studio 3.0 — 3D Landscape canyon with drivable paths, Tunnel Mesa bore,
        this._landformStageActionMode = 'preview'; // 'preview' (Generate Full) | 'stack' (+ Add Layer)
        this._mountStaticGlyphs();
        this._buildViewportToolRails();
        this._buildLandformStageBar();
        this._buildQuickAddLibrary();
        this._buildPresetStrip();
        this._bindHeaderAndTransport();
        this._bindProjectZeroChrome();
        this._populateMapLensOptions();
        this.setWorkspaceMode(this.workspaceMode);
        this._syncInspectorTabButtons();
        this.refreshChrome();
        this.rebuildInspector();

        // Direct deep-link `?landform=canyons` (supports all 12 core landforms!)
        // plus `?desertPreset=<id>&seed=<n>` and `?ws=rock2&rock2Desert=<id>&seed=<n>` from desert-canyons.html
        const Params = new URLSearchParams(window.location.search);
        const ReqLandform = Params.get('landform');
        const ReqDesertPreset = Params.get('desertPreset');
        const ReqRock2Desert = Params.get('rock2Desert');
        const ReqSeed = Number(Params.get('seed'));
        if (ReqLandform && LANDFORM_ARCHETYPES[ReqLandform])
        {
            this.generateFullLandform(ReqLandform);
        }
        if (ReqDesertPreset)
        {
            import('./Engine/DesertCanyon/DesertCanyonPresets.js?v=20261218q').then(async (mod) =>
            {
                const preset = mod.DESERT_CANYON_MAP?.[ReqDesertPreset];
                const Reg = this.getActiveRegion();
                if (!preset || !Reg) return;
                const seed = Number.isFinite(ReqSeed) && ReqSeed > 0 ? Math.floor(ReqSeed) : preset.defaultSeed;
                Reg.name = preset.name;
                Reg.resolution = Math.max(Reg.resolution || 160, 192);
                Reg.shorelineBevel = 0.0;
                Reg.baseElevation = 0.0;
                Reg.stack = mod.buildEditableTerrainStudioStack(preset, seed, Reg.bounds);
                this.activeLayerId = Reg.stack[0]?.id || null;
                this.view3D.viewScope = 'solo';
                const Sel = document.getElementById('scope-select');
                if (Sel) Sel.value = 'solo';
                if (this.workspaceMode !== '3d' && this.workspaceMode !== 'split') this.setWorkspaceMode('3d');
                EvaluateTerrainRegion(this.world, Reg, this.activeLayerId);
                const feats = preset.buildFeatures ? preset.buildFeatures({ float: () => 0.5, signed: () => 0, range: (a, b) => (a + b) * 0.5, int: (a) => a }) : null;
                if (Array.isArray(feats?.embeddedRock2) && feats.embeddedRock2.length > 0 && Reg.runtime?.heights)
                {
                    const emb = await import('./Engine/DesertCanyon/Rock2TerrainEmbed.js?v=20261218q');
                    const rt = Reg.runtime;
                    if (!rt.bedrock) rt.bedrock = new Float32Array(rt.heights);
                    if (!rt.coarseTalus) rt.coarseTalus = new Float32Array(rt.heights.length);
                    if (!rt.fineSand) rt.fineSand = new Float32Array(rt.heights.length);
                    if (!rt.water) rt.water = new Float32Array(rt.heights.length);
                    const scaleFactor = Math.min(Reg.bounds.width, Reg.bounds.depth) / mod.WORLD_SPAN_M;
                    const scaled = feats.embeddedRock2.map(p => ({
                        ...p,
                        x: p.x * scaleFactor,
                        z: p.z * scaleFactor,
                        baseY: (p.baseY ?? 12) * scaleFactor,
                        scaleX: (p.scaleX ?? p.scale ?? 12) * scaleFactor,
                        scaleY: (p.scaleY ?? p.scale ?? 12) * scaleFactor,
                        scaleZ: (p.scaleZ ?? p.scale ?? 12) * scaleFactor,
                        filletM: (p.filletM ?? 10) * scaleFactor,
                        skirtM: (p.skirtM ?? 0) * scaleFactor,
                        skirtH: (p.skirtH ?? 0) * scaleFactor,
                        topFineMinY: p.topFineMinY != null ? p.topFineMinY * scaleFactor : undefined
                    }));
                    const gridArgs = {
                        res: rt.nx,
                        worldSpan: Math.min(Reg.bounds.width, Reg.bounds.depth),
                        seed,
                        bed: rt.bedrock,
                        coarse: rt.coarseTalus,
                        fine: rt.fineSand,
                        water: rt.water
                    };
                    emb.embedRock2FormationsIntoHeightfield(scaled, { ...gridArgs, stageFilter: 'main' });
                    emb.embedRock2FormationsIntoHeightfield(scaled, { ...gridArgs, stageFilter: 'river-ledge' });
                    for (let i = 0; i < rt.heights.length; i++) rt.heights[i] = rt.bedrock[i] + rt.coarseTalus[i] + rt.fineSand[i];
                }
                Reg.meshDirty = true;
                this.map2D.invalidateRegionPreview(Reg.id);
                const Sim = this._ensureRegionGpuSim(Reg, false);
                if (Sim)
                {
                    SyncGpuEngineFromRegionStack(Reg, Sim, this.gpuSim);
                    Sim.params.materialTheme = preset.materialTheme;
                    Sim.params.noFoliage = !!preset.noFoliage;
                    if (preset.useStrataColumn)
                    {
                        const sc = await import('./Engine/Simulation/StratigraphicColumn.js');
                        Sim.params.strataLayerEnabled = true;
                        Sim.params.strataColumnEnabled = true;
                        Sim.params.strataColumnPreset = preset.strataColumnPreset || 'grand-canyon';
                        Sim.params.strataColumnBaseM = preset.strataColumnBaseM ?? 0;
                        Sim.params.strataColumnColorStrength = preset.strataColumnColorStrength ?? 0.36;
                        Sim.params.strataBeds = sc.createStrataColumnPreset(Sim.params.strataColumnPreset);
                        Sim._strataFastSig = null;
                    }
                    Object.assign(Sim.params, preset.terrainParams);
                    Sim.params.seed = seed;
                    Sim.uploadFromRegionRuntime(Reg);
                }
                this.view3D.frameRegion(Reg);
                this.refreshChrome();
                this.rebuildInspector();
                this._refreshGpuSimUi();
            }).catch((err) => console.warn('Failed to load desertPreset deep-link:', err));
        }
        if (ReqRock2Desert)
        {
            import('./Engine/DesertCanyon/DesertRock2Presets.js?v=20261218q').then((mod) =>
            {
                if (!mod.DESERT_ROCK2_MAP?.[ReqRock2Desert]) return;
                const seed = Number.isFinite(ReqSeed) && ReqSeed > 0 ? Math.floor(ReqSeed) : 1042;
                const Next = mod.buildDesertRock2Document(ReqRock2Desert, seed, 'full');
                this.rock2.stack = Next;
                this.rock2.selectedLayerId = Next.layers[0]?.id || null;
                this.rock2.selectedInstanceIndex = -1;
                this.rock2.selectedWeatheringLayerId = Next.weatheringStack[0]?.id || null;
                this.rock2.selectedSimLayerId = Next.simulationStack[0]?.id || null;
                if (this.rock2View) this.rock2View.selectedInstanceIndex = -1;
                if (this.workspaceMode !== 'rock2') this.setWorkspaceMode('rock2');
                this._rebuildRock2StackNow(true);
                this._syncRock2ToolbarButtons();
                this.rock2View?.frameStack();
                this.refreshChrome();
                this.rebuildInspector();
            }).catch((err) => console.warn('Failed to load rock2Desert deep-link:', err));
        }

        requestAnimationFrame(() =>
        {
            this.map2D.frameAllRegions();
            this.view3D.frameVisibleWorld();
            this.rock2View?.frameStack();
            this.refreshChrome();
            this._refreshGpuSimUi();
        });

        // Restore persisted workspace from IndexedDB / localStorage unless a deep-link preset was requested
        if (!window.location.search.includes('example') && !ReqLandform && !ReqDesertPreset && !ReqRock2Desert)
        {
            this._restoreAutosaveIfAvailable();
        }

        this._startMainLoop();
    }

    /*======================================================================================================================================
                                                STATIC GLYPHS, TOOL RAILS & QUICK LIBRARY
    ======================================================================================================================================*/
    _mountStaticGlyphs()
    {
        const Mount = (Id, Glyph) =>
        {
            const El = document.getElementById(Id);
            if (El) { El.innerHTML = ''; El.appendChild(ConstructGlyph(Glyph)); }
        };
        Mount('toggle-left-btn', 'PanelLeft');
        Mount('undo-btn', 'Reset');
        Mount('redo-btn', 'Redo');
        Mount('add-button', 'Plus');
        Mount('search-icon-slot', 'Search');
        Mount('object-symbol', 'Mountain');
        Mount('close-content-btn', 'Close');
        Mount('close-notch-btn', 'Close');
        Mount('sim-play-btn', 'Play');
        for (const Slot of document.querySelectorAll('[data-glyph]'))
        {
            const Name = Slot.getAttribute('data-glyph');
            if (Name) { Slot.innerHTML = ''; Slot.appendChild(ConstructGlyph(Name)); }
        }
    }

    _buildViewportToolRails()
    {
        // 2D World Mask & Bounds Floating Left Tool Rail
        const Rail2D = document.getElementById('Tools2DRail');
        Rail2D.innerHTML = '';
        this.btns2D = new Map();
        const Spec2D = [
            ['brush',   'Brush',   'Brush 2D Landmass (B)', 'B'],
            ['erase',   'Eraser',  'Erase Bay / Fjord (E)', 'E'],
            ['polygon', 'Polygon', 'Polygon Continent (P)', 'P'],
            ['sep'],
            ['bounds',  'Scan',    'Draw New Terrain Bounds Box (R)', 'R'],
            ['select',  'Move',    'Select / Move / 8-Handle Resize Bounds (V)', 'V'],
            ['spline',  'Spline',  'Edit Spline Knots in 2D Map (S)', 'S']
        ];
        for (const Item of Spec2D)
        {
            if (Item[0] === 'sep') { Rail2D.appendChild(MakeEl('div', 'tool-rail-sep')); continue; }
            const [Id, Glyph, Tip, Key] = Item;
            const Btn = MakeEl('button', 'tool-rail-btn' + (this.map2D.tool === Id ? ' active' : ''));
            Btn.type = 'button';
            Btn.title = Tip;
            Btn.append(ConstructGlyph(Glyph), MakeEl('small', '', Key));
            Btn.addEventListener('click', () => this.select2DTool(Id));
            this.btns2D.set(Id, Btn);
            Rail2D.appendChild(Btn);
        }

        // 3D Landscape, Spline Gizmo & Sculpt Floating Left Tool Rail
        const Rail3D = document.getElementById('Tools3DRail');
        Rail3D.innerHTML = '';
        this.btns3D = new Map();
        const Spec3D = [
            ['spline',     'Gizmo',     'Spline + 3D XYZ (Up/Down Y ↕) Gizmo', 'G'],
            ['spline-add', 'Plus',      'Click 3D Terrain to Place Spline Knots (K)', 'K'],
            ['navigate',   'Move',      'Orbit & Select Terrains', 'N'],
            ['sep'],
            ['raise',      'ArrowUp',   '3D SDF Raise Terrain Brush', ''],
            ['lower',      'ArrowDown', '3D SDF Carve / Lower Brush', ''],
            ['smooth',     'Sliders',   '3D SDF Smooth Relief Brush', ''],
            ['flatten',    'Layers',    '3D SDF Terrace / Flatten Brush', ''],
            ['overhang',   'Arch',      '3D SDF Volumetric Overhang / Sea Arch', ''],
            ['cave',       'Eraser',    '3D SDF Volumetric Cave / Tunnel Carve', ''],
            ['restore',    'Reset',     'Restore / Erase Sculpt Deltas to Base Landform', '']
        ];
        for (const Item of Spec3D)
        {
            if (Item[0] === 'sep') { Rail3D.appendChild(MakeEl('div', 'tool-rail-sep')); continue; }
            const [Id, Glyph, Tip, Key] = Item;
            const Btn = MakeEl('button', 'tool-rail-btn' + (this.view3D.tool3D === Id ? ' active' : ''));
            Btn.type = 'button';
            Btn.title = Tip;
            Btn.append(ConstructGlyph(Glyph), ...(Key ? [MakeEl('small', '', Key)] : []));
            Btn.addEventListener('click', () => this.select3DTool(Id));
            this.btns3D.set(Id, Btn);
            Rail3D.appendChild(Btn);
        }
    }

    _buildQuickAddLibrary()
    {
        const List = document.getElementById('quick-add-list');
        if (!List) return;
        List.innerHTML = '';

        const TitleEl = document.getElementById('quick-lib-title');
        const CountEl = document.getElementById('quick-lib-count');

        if (this.workspaceMode === 'rock2')
        {
            const Q = (this.outlinerSearch || '').toLowerCase();
            const ShowBoolQuick = !Q || 'boolean cutter subtract carve red'.includes(Q);
            const ModItems = ROCK2_MODIFIER_CATALOG.filter(M => !Q || M.name.toLowerCase().includes(Q) || M.shortBadge.toLowerCase().includes(Q) || M.desc.toLowerCase().includes(Q));
            const Items = ROCK2_NODE_CATALOG.filter(N => !Q || N.name.toLowerCase().includes(Q) || N.shortBadge.toLowerCase().includes(Q) || N.desc.toLowerCase().includes(Q));
            if (TitleEl) TitleEl.textContent = 'Add Rock, Booleans & Sculpt';
            if (CountEl) CountEl.textContent = String((ShowBoolQuick ? 1 : 0) + ModItems.length + Items.length);

            if (ShowBoolQuick)
            {
                const BoolBtn = MakeEl('button', 'quick-add-card rock2-bool-add-card');
                BoolBtn.type = 'button';
                BoolBtn.title = 'Add a Semi-Transparent Red 3D Boolean Cutter Rock (Subtract / Chamfer Cut / Intersect)';
                const BIcon = MakeEl('span', 'quick-add-icon', ConstructGlyph('Boolean'));
                const BCopy = MakeEl('span', 'quick-add-copy', [
                    MakeEl('strong', '', '+ Boolean Cutter Rock'),
                    MakeEl('small', '', 'Semi-transparent red 3D Subtract / Chamfer / Intersect')
                ]);
                const BBadge = MakeEl('span', 'preset-badge bool-badge', 'BOOL');
                BoolBtn.append(BIcon, BCopy, BBadge);
                BoolBtn.addEventListener('click', () => this._addRock2BooleanLayer());
                List.appendChild(BoolBtn);
            }

            for (let M = 0; M < ModItems.length; M++)
            {
                const Mod = ModItems[M];
                const IsSculpt = Mod.type === 'sculpt_layer';
                const Btn = MakeEl('button', 'quick-add-card ' + (IsSculpt ? 'rock2-sculpt-add-card' : 'rock2-mod-add-card'));
                Btn.type = 'button';
                Btn.title = IsSculpt
                    ? 'Add non-destructive 3D Pure-SDF Brush Sculpting Layer and enter 3D Sculpt Brush mode (B)'
                    : `Add ${Mod.name} Pure-SDF Modifier to cleave & displace rock layers below`;
                const Icon = MakeEl('span', 'quick-add-icon', ConstructGlyph(Mod.glyph || 'SplitFault'));
                const Copy = MakeEl('span', 'quick-add-copy', [
                    MakeEl('strong', '', `+ ${Mod.name}`),
                    MakeEl('small', '', Mod.desc)
                ]);
                const Badge = MakeEl('span', 'preset-badge ' + (IsSculpt ? 'sculpt-badge' : 'mod-badge'), Mod.shortBadge || 'MOD');
                Btn.append(Icon, Copy, Badge);
                Btn.addEventListener('click', () => this._addRock2Layer(Mod.type));
                List.appendChild(Btn);
            }

            for (let I = 0; I < Items.length; I++)
            {
                const Node = Items[I];
                const Btn = MakeEl('button', 'quick-add-card' + (I === 0 && ModItems.length === 0 ? ' featured-spline' : ''));
                Btn.type = 'button';
                Btn.title = `Add plain ${Node.name} SDF layer to the Layer Stack`;
                const Icon = MakeEl('span', 'quick-add-icon', ConstructGlyph(Node.glyph));
                const Copy = MakeEl('span', 'quick-add-copy', [
                    MakeEl('strong', '', `+ ${Node.name}`),
                    MakeEl('small', '', Node.desc)
                ]);
                const Badge = MakeEl('span', 'preset-badge', Node.shortBadge);
                Btn.append(Icon, Copy, Badge);
                Btn.addEventListener('click', () => this._addRock2Layer(Node.type));
                List.appendChild(Btn);
            }
            return;
        }

        if (TitleEl) TitleEl.textContent = '12 Full-Scale Landforms & Splines';

        const Core12QuickItems = CORE_12_LANDFORMS.map((Spec, Idx) => ({
            title: `+ ${Spec.name}`,
            desc: Spec.description,
            glyph: Spec.glyph || 'Mountain',
            badge: Spec.badge || 'SDF',
            featured: Idx === 0,
            action: () =>
            {
                if (this._landformStageActionMode === 'preview') this.generateFullLandform(Spec.id);
                else this.addBasicLandformLayer(Spec.id);
            }
        }));

        const QuickItems = [
            ...Core12QuickItems,
            {
                title: '+ 3D Graded Spline (Gizmo)',
                desc: 'Ramp, ridge, road or pass — drag Green Y ↕ arrow up/down',
                glyph: 'Gizmo',
                badge: '3D GIZMO',
                featured: false,
                action: () => this.addNew3DSplineLayer('grade', '3D Graded Spline Ramp')
            },
            {
                title: '+ 3D Rock Arch Bridge Spline',
                desc: 'True 3D overhanging rock arch swept along 3D knots',
                glyph: 'Arch',
                badge: '3D SDF',
                featured: false,
                action: () => this.addNew3DSplineLayer('arch3d', '3D Rock Arch Bridge')
            },
            {
                title: '+ 3D Mountain Tunnel Bore',
                desc: 'Arched roof + flat highway floor carved through mountains',
                glyph: 'Arch',
                badge: 'TUNNEL',
                featured: false,
                action: () => this.addNew3DSplineLayer('tunnel', '3D Mountain Tunnel Bore')
            },
            {
                title: '+ River / Canyon Spline',
                desc: 'Carve 3D graded river valley or gorge channel',
                glyph: 'Spline',
                badge: 'SPLINE',
                featured: false,
                action: () => this.addNew3DSplineLayer('river', '3D River Valley Spline')
            },
            {
                title: '+ Hybrid Multifractal',
                desc: 'Alluvial valleys + craggy continental peaks',
                glyph: 'Mountain',
                badge: 'FRACTAL',
                featured: false,
                action: () => this.addProceduralLayer('multifractal')
            },
            {
                title: '+ Ridged Mountain Spine',
                desc: 'Sharp tectonic arête crests & directional chains',
                glyph: 'Activity',
                badge: 'RIDGE',
                featured: false,
                action: () => this.addProceduralLayer('ridged')
            },
            {
                title: '+ Voronoi Cliff Mesa',
                desc: 'Stepped basalt blocks, craters, or fracture ridges',
                glyph: 'Boxes',
                badge: 'CELLULAR',
                featured: false,
                action: () => this.addProceduralLayer('voronoi')
            },
            {
                title: '+ Stratigraphic Terraces',
                desc: 'Geological dipping benches & canyon strata',
                glyph: 'Layers',
                badge: 'STRATA',
                featured: false,
                action: () => this.addProceduralLayer('terrace')
            },
            {
                title: '+ Stratigraphic Column',
                desc: '16-bed measured rock hardness, colour & mineral beds',
                glyph: 'Layers',
                badge: 'SIM STRATA',
                featured: false,
                action: () => this.addProceduralLayer('stratigraphic-beds')
            },
            {
                title: '+ Hydraulic Erosion',
                desc: 'GPU raindrops, shallow-water downcutting & alluvial fans',
                glyph: 'Water',
                badge: 'GPU SIM',
                featured: false,
                action: () => this.addProceduralLayer('sim-hydraulic')
            },
            {
                title: '+ Cryo & Frost Weathering',
                desc: 'Snowpack, glaciers & freeze-thaw rock crack shattering',
                glyph: 'Activity',
                badge: 'GPU SIM',
                featured: false,
                action: () => this.addProceduralLayer('sim-cryo-frost')
            },
            {
                title: '+ Wind & Aeolian Dunes',
                desc: 'Directional wind regimes, deflation & yardang fluting',
                glyph: 'Wind',
                badge: 'GPU SIM',
                featured: false,
                action: () => this.addProceduralLayer('sim-wind')
            },
            {
                title: '+ Thermal Fracture',
                desc: 'Talus scree slumping, exfoliation & joint spalling',
                glyph: 'SplitFault',
                badge: 'GPU SIM',
                featured: false,
                action: () => this.addProceduralLayer('sim-thermal-fracture')
            },
            {
                title: '+ Chemical Weathering',
                desc: 'Fe rust, Cu patina, karst dissolution & salt crust',
                glyph: 'Spark',
                badge: 'GPU SIM',
                featured: false,
                action: () => this.addProceduralLayer('sim-chemical')
            },
            {
                title: '+ Calved SDF Boulders',
                desc: '6-DOF rigid-body cliff calving & weathered outcrops',
                glyph: 'RockBoulder',
                badge: 'SDF ROCKS',
                featured: false,
                action: () => this.addProceduralLayer('rock-placement')
            }
        ];
        if (CountEl) CountEl.textContent = String(QuickItems.length);

        for (const Item of QuickItems)
        {
            const Btn = MakeEl('button', 'quick-add-card' + (Item.featured ? ' featured-spline' : ''));
            Btn.type = 'button';
            const Icon = MakeEl('span', 'quick-add-icon', ConstructGlyph(Item.glyph));
            const Copy = MakeEl('span', 'quick-add-copy', [
                MakeEl('strong', '', Item.title),
                MakeEl('small', '', Item.desc)
            ]);
            const Badge = MakeEl('span', 'preset-badge', Item.badge);
            Btn.append(Icon, Copy, Badge);
            Btn.addEventListener('click', Item.action);
            List.appendChild(Btn);
        }
    }

    _buildPresetStrip()
    {
        this._buildSpawnPopover?.();
        if (this._contentBrowser?.open) this._renderContentBrowser?.();
        const Strip = document.getElementById('preset-strip');
        if (!Strip) return;
        Strip.innerHTML = '';

        const HeadingEl = document.getElementById('timeline-heading');
        const CounterEl = document.getElementById('stroke-counter');

        if (this.workspaceMode === 'rock2')
        {
            if (HeadingEl) HeadingEl.textContent = 'STARTER STACKS';
            if (CounterEl) CounterEl.textContent = `${ROCK2_STARTER_STACKS.length} PLAIN STACKS`;
            const ActiveId = this.rock2?.stack?.starterId || 'stack-cliff-outcrop';
            for (const S of ROCK2_STARTER_STACKS)
            {
                const Chip = MakeEl('button', 'history-chip' + (S.id === ActiveId ? ' current' : ''), S.name);
                Chip.type = 'button';
                Chip.title = `${S.name} (${S.badge})`;
                Chip.addEventListener('click', () => this._selectRock2StarterStack(S.id));
                Strip.appendChild(Chip);
            }
            return;
        }

        if (HeadingEl) HeadingEl.textContent = 'LANDFORMS';
        if (CounterEl) CounterEl.textContent = `${LANDFORM_ARCHETYPE_LIST.length} SDF ARCHETYPES`;
        const Chips = [
            ['All 3 Demo Terrains', () => { this.view3D.viewScope = 'all'; const Sc = document.getElementById('scope-select'); if (Sc) Sc.value = 'all'; this.view3D.frameVisibleWorld(); this.refreshChrome(); }],
            ...LANDFORM_STARTER_PRESETS.map(P => [P.name, () => this.applyLandformStarterPreset(P.id)]),
            ['Solo: Highland Massif', () => this._focusSingleRegion(0)],
            ['Solo: Basalt Cliffs (No Falloff)', () => this._focusSingleRegion(1)],
            ['Solo: Caldera Atoll', () => this._focusSingleRegion(2)],
            ['Thin SDF Slab (Ocean OFF)', () => { this.world.oceanVisible = false; this._syncOceanUI(); }],
            ['Export .STL Binary', () => this._exportStl()]
        ];

        for (let I = 0; I < Chips.length; ++I)
        {
            const [Label, Fn] = Chips[I];
            const Chip = MakeEl('button', 'history-chip' + (I === 0 ? ' current' : ''), Label);
            Chip.type = 'button';
            Chip.addEventListener('click', () =>
            {
                for (const C of Strip.querySelectorAll('.history-chip')) C.classList.remove('current');
                Chip.classList.add('current');
                Fn();
            });
            Strip.appendChild(Chip);
        }
    }

    _focusSingleRegion(Index)
    {
        const Reg = this.world.regions[Index];
        if (!Reg) return;
        Reg.enabled = true;
        this._setRegionSelection(Reg.id, [Reg.id]);
        this.view3D.viewScope = 'solo';
        const Sel = document.getElementById('scope-select');
        if (Sel) Sel.value = 'solo';
        this.map2D.frameBounds(Reg.bounds, 1.32);
        this.view3D.frameRegion(Reg);
        this.refreshChrome();
    }

    /*======================================================================================================================================
                           PHASE L1: PARAMETRIC SDF BASIC LANDFORM CREATION & STARTER SHOWCASES
    ======================================================================================================================================*/
    _buildLandformStageBar()
    {
        const Strip = document.getElementById('landform-pill-strip');
        const PreviewBtn = document.getElementById('lf-mode-preview');
        const StackBtn = document.getElementById('lf-mode-stack');

        const SyncModeBtns = () =>
        {
            if (PreviewBtn) PreviewBtn.classList.toggle('active', this._landformStageActionMode === 'preview');
            if (StackBtn) StackBtn.classList.toggle('active', this._landformStageActionMode === 'stack');
        };
        if (PreviewBtn)
        {
            PreviewBtn.addEventListener('click', () => { this._landformStageActionMode = 'preview'; SyncModeBtns(); });
        }
        if (StackBtn)
        {
            StackBtn.addEventListener('click', () => { this._landformStageActionMode = 'stack'; SyncModeBtns(); });
        }
        SyncModeBtns();

        if (!Strip) return;
        Strip.innerHTML = '';
        for (const Spec of CORE_12_LANDFORMS)
        {
            const Btn = document.createElement('button');
            Btn.type = 'button';
            Btn.className = 'lf-pill';
            Btn.dataset.archetype = Spec.id;
            Btn.title = `${Spec.name}: ${Spec.description}`;
            Btn.innerHTML = Spec.volumetric3D
                ? `${Spec.name} <small>★3D</small>`
                : Spec.name;
            Btn.addEventListener('click', () =>
            {
                if (this._landformStageActionMode === 'preview') this.generateFullLandform(Spec.id);
                else this.addBasicLandformLayer(Spec.id, { coverageMode: 'gizmo_stamp' });
                if (this._contentBrowser?.open) this._closeContentBrowser?.();
            });
            Strip.appendChild(Btn);
        }
    }

    _syncLandformStageBar(ActiveArchetypeId = null)
    {
        const Strip = document.getElementById('landform-pill-strip');
        if (!Strip) return;
        const Reg = this.getActiveRegion();
        const TopArch = ActiveArchetypeId || (() =>
        {
            if (!Reg) return null;
            for (let I = Reg.stack.length - 1; I >= 0; --I)
            {
                const L = Reg.stack[I];
                if (L && L.enabled !== false && L.type === 'landform_primitive') return L.archetype;
            }
            return null;
        })();
        Strip.querySelectorAll('.lf-pill').forEach(Btn =>
        {
            Btn.classList.toggle('active', Btn.dataset.archetype === TopArch);
        });
    }

    /**
     * One-click Full-Scale Landform Generator: transforms the active terrain cleanly into any of the 12 Core Landforms
     * (Mountains, Valleys, Ridges, Cliffs, Peaks, Dunes, Grasslands, Canyons, Craters, Badlands, Rocky Terrain, Hills),
     * solos & frames the 3D camera, and opens its live zero-dead-control inspector sliders!
     */
    generateFullLandform(ArchetypeId = 'mountains', ExtraOverrides = {})
    {
        const Reg = this.getActiveRegion();
        if (!Reg) return;
        this.pushUndoSnapshot();

        const Spec = GetLandformArchetype(ArchetypeId);
        const B = Reg.bounds;
        const Span = Math.min(B.width, B.depth);
        const IsCoastCliff = (Spec.id === 'cliffs');
        const NeedsSharpRim = (Spec.id === 'canyons' || Spec.id === 'cliffs' || Spec.id === 'craters' || Spec.id === 'badlands');

        Reg.resolution = Math.max(Reg.resolution || 148, 176);
        Reg.shorelineBevel = NeedsSharpRim ? 0.0 : 18.0;
        Reg.baseElevation = IsCoastCliff ? 2.0 : 4.0;
        Reg.sdf3DOps = [];

        const Lyr = CreateTerrainLayer('landform_primitive', {
            archetype: Spec.id,
            name: `${Spec.name} Generator`,
            coverageMode: Spec.isCore12 ? 'full_terrain' : 'gizmo_stamp',
            combine: 'replace',
            centerX: Math.round(B.x + B.width * 0.5),
            centerZ: Math.round(B.z + B.depth * 0.5),
            radiusM: Math.round(Span * 0.48),
            azimuthDeg: Spec.id === 'cliffs' ? 18 : Spec.id === 'dunes' ? 32 : 24,
            seed: ExtraOverrides.seed ?? (2011 + Math.max(0, CORE_12_LANDFORMS.findIndex(A => A.id === Spec.id)) * 317),
            falloff: {
                mode: NeedsSharpRim ? 'none' : 'soft',
                distance: Math.round(Span * 0.14),
                edgeFloor: NeedsSharpRim ? 1.0 : 0.12
            },
            ...ExtraOverrides
        });

        Reg.stack = [Lyr];
        this.activeLayerId = Lyr.id;
        this.view3D.activeLandformLayerId = Lyr.id;
        this.view3D.activeSplineLayerId = null;
        this.view3D.showGizmo = true;
        this.view3D.viewScope = 'solo';
        const Sel = document.getElementById('scope-select');
        if (Sel) Sel.value = 'solo';

        if (this.workspaceMode === '2d' || this.workspaceMode === 'rock2')
        {
            this.setWorkspaceMode('3d');
        }

        EvaluateTerrainRegion(this.world, Reg, Lyr.id);
        Reg.meshDirty = true;
        this.map2D.invalidateRegionPreview(Reg.id);
        this.view3D.frameRegion(Reg);

        this.inspectorTab = 'layers';
        this._syncInspectorTabButtons();
        this._syncLandformStageBar(Spec.id);
        this.refreshChrome();
        this.rebuildInspector();
        this._scheduleAutosave();
    }

    addBasicLandformLayer(ArchetypeId = 'mountains', ExtraOverrides = {})
    {
        const Reg = this.getActiveRegion();
        if (!Reg) return;
        this.pushUndoSnapshot();

        const B = Reg.bounds;
        const Spec = GetLandformArchetype(ArchetypeId);
        const Span = Math.min(B.width, B.depth);
        const DefaultR = Math.round(Clamp((Spec.defaults?.radiusM ?? 340) * (Span / 1100.0), 80.0, Span * 0.46));
        const DefaultL = Spec.elongated
            ? Math.round(Clamp((Spec.defaults?.lengthM ?? DefaultR * 1.6) * (Span / 1100.0), DefaultR * 0.9, Span * 0.48))
            : DefaultR;

        const Lyr = CreateTerrainLayer('landform_primitive', {
            archetype: Spec.id,
            name: ExtraOverrides.name || Spec.name,
            coverageMode: ExtraOverrides.coverageMode || (Reg.stack.length === 0 && Spec.isCore12 ? 'full_terrain' : 'gizmo_stamp'),
            centerX: Math.round(ExtraOverrides.centerX ?? (B.x + B.width * 0.5)),
            centerZ: Math.round(ExtraOverrides.centerZ ?? (B.z + B.depth * 0.5)),
            radiusM: ExtraOverrides.radiusM ?? DefaultR,
            lengthM: ExtraOverrides.lengthM ?? DefaultL,
            seed: ExtraOverrides.seed ?? Math.floor(1000 + Math.random() * 89000),
            falloff: ExtraOverrides.falloff || {
                mode: (Spec.defaultCombine === 'smax_sub' || Spec.volumetric3D) ? 'none' : 'soft',
                distance: Math.round(Span * 0.14),
                edgeFloor: (Spec.defaultCombine === 'smax_sub' || Spec.volumetric3D) ? 1.0 : 0.04
            },
            ...ExtraOverrides
        });

        Reg.stack.push(Lyr);
        this.activeLayerId = Lyr.id;
        this.view3D.activeLandformLayerId = Lyr.id;
        this.view3D.activeSplineLayerId = null;
        this.view3D.showGizmo = true;
        this.select3DTool('spline');

        if (this.workspaceMode === '2d') this.setWorkspaceMode('split');

        EvaluateTerrainRegion(this.world, Reg, Lyr.id);
        Reg.meshDirty = true;
        this.map2D.invalidateRegionPreview(Reg.id);

        this.inspectorTab = 'layers';
        this._syncInspectorTabButtons();
        this._syncLandformStageBar(Spec.id);
        this.refreshChrome();
        this.rebuildInspector();
    }

    applyLandformStarterPreset(PresetId)
    {
        const Preset = LANDFORM_STARTER_PRESETS.find(P => P.id === PresetId);
        const Reg = this.getActiveRegion();
        if (!Preset || !Reg) return;
        this.pushUndoSnapshot();

        const Built = Preset.buildLayers(Reg.bounds);
        Reg.stack = Built.map(Cfg => CreateTerrainLayer(Cfg.type || 'landform_primitive', Cfg));
        Reg.sdf3DOps = [];

        const Hero = Reg.stack[0];
        this.activeLayerId = Hero?.id || null;
        this.view3D.activeLandformLayerId = Hero?.id || null;
        this.view3D.activeSplineLayerId = null;
        this.view3D.showGizmo = true;
        this.view3D.viewScope = 'solo';
        const Sel = document.getElementById('scope-select');
        if (Sel) Sel.value = 'solo';

        EvaluateTerrainRegion(this.world, Reg, this.activeLayerId);
        Reg.meshDirty = true;
        this.map2D.invalidateRegionPreview(Reg.id);
        this.view3D.frameRegion(Reg);

        this.inspectorTab = 'layers';
        this._syncInspectorTabButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    /*======================================================================================================================================
                                       FIRST-CLASS 3D SPLINE LAYER CREATION & GIZMO ACTIVATION
    ======================================================================================================================================*/
    addNew3DSplineLayer(SplineMode = 'grade', CustomName = '3D Graded Spline Landform')
    {
        const Reg = this.getActiveRegion();
        if (!Reg) return;
        this.pushUndoSnapshot();

        const B = Reg.bounds;
        const SampleH = (Wx, Wz) => this.view3D.sampleTerrainSurfaceY(Reg, Wx, Wz);

        const P0x = Math.round(B.x + B.width * 0.28), P0z = Math.round(B.z + B.depth * 0.34);
        const P1x = Math.round(B.x + B.width * 0.50), P1z = Math.round(B.z + B.depth * 0.50);
        const P2x = Math.round(B.x + B.width * 0.72), P2z = Math.round(B.z + B.depth * 0.66);

        // Give the middle knot a clear initial +42m uplift so the 3D spline & Y-Gizmo effect is immediately dramatic!
        const MidBoost = SplineMode === 'arch3d' ? 68.0 : (SplineMode === 'canyon' || SplineMode === 'river' ? -18.0 : 42.0);
        const NewSpline = CreateTerrainLayer('spline', {
            name: CustomName,
            splineMode: SplineMode,
            width: SplineMode === 'arch3d' ? 64.0 : 110.0,
            amount: SplineMode === 'arch3d' ? 28.0 : 34.0,
            bankSmooth: 0.62,
            meander: SplineMode === 'river' ? 0.22 : 0.08,
            falloff: { mode: 'none', distance: 120.0, edgeFloor: 1.0 },
            points: [
                [P0x, P0z, Math.round((SampleH(P0x, P0z) + 6.0) * 10) / 10],
                [P1x, P1z, Math.round((SampleH(P1x, P1z) + MidBoost) * 10) / 10],
                [P2x, P2z, Math.round((SampleH(P2x, P2z) + 6.0) * 10) / 10]
            ]
        });

        Reg.stack.push(NewSpline);
        this.activeLayerId = NewSpline.id;
        this.view3D.activeSplineLayerId = NewSpline.id;
        this.view3D.selectedKnotIndex = 1; // Select middle knot so user can drag Green Y ↕ arrow immediately!
        this.view3D.showGizmo = true;
        this.select3DTool('spline');

        if (this.workspaceMode === '2d') this.setWorkspaceMode('split');

        EvaluateTerrainRegion(this.world, Reg, NewSpline.id);
        Reg.meshDirty = true;
        this.map2D.invalidateRegionPreview(Reg.id);

        this.inspectorTab = 'spline';
        this._syncInspectorTabButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    addProceduralLayer(Type)
    {
        const Reg = this.getActiveRegion();
        if (!Reg) return;
        this.pushUndoSnapshot();
        const IsSimLayer = ['stratigraphic-beds', 'sim-hydraulic', 'sim-cryo-frost', 'sim-wind', 'sim-thermal-fracture', 'sim-chemical', 'rock-placement'].includes(Type);
        const Lyr = CreateTerrainLayer(Type, {
            seed: Math.floor(1000 + Math.random() * 89000),
            falloff: { mode: (Type === 'voronoi' || IsSimLayer) ? 'none' : 'soft', distance: 280.0, edgeFloor: IsSimLayer ? 1.0 : 0.0 }
        });
        Reg.stack.push(Lyr);
        this.activeLayerId = Lyr.id;
        if (IsSimLayer)
        {
            const Sim = this._ensureRegionGpuSim(Reg, false);
            if (Sim) SyncGpuEngineFromRegionStack(Reg, Sim, this.gpuSim);
        }
        else
        {
            EvaluateTerrainRegion(this.world, Reg, Lyr.id);
            Reg.meshDirty = true;
            this.map2D.invalidateRegionPreview(Reg.id);
        }
        this.inspectorTab = 'layers';
        this._syncInspectorTabButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    /*======================================================================================================================================
                                                SNAPSHOT UNDO / REDO & STATE HELPERS
    ======================================================================================================================================*/
    pushUndoSnapshot()
    {
        try
        {
            const Snap = JSON.stringify(this.world.toJSON());
            if (this.undoStack.length > 0 && this.undoStack[this.undoStack.length - 1] === Snap) return;
            this.undoStack.push(Snap);
            if (this.undoStack.length > 24) this.undoStack.shift();
            this.redoStack.length = 0;
            this._scheduleAutosave();
        }
        catch (_) { /* ignore */ }
    }

    _openAutosaveDb()
    {
        return new Promise((Resolve, Reject) =>
        {
            if (typeof indexedDB === 'undefined') return Reject(new Error('No IndexedDB'));
            const Req = indexedDB.open(AUTOSAVE_DB_NAME, 1);
            Req.onupgradeneeded = () =>
            {
                const Db = Req.result;
                if (!Db.objectStoreNames.contains(AUTOSAVE_STORE)) Db.createObjectStore(AUTOSAVE_STORE);
            };
            Req.onsuccess = () => Resolve(Req.result);
            Req.onerror = () => Reject(Req.error);
        });
    }

    _scheduleAutosave()
    {
        if (this._autosaveTimer) clearTimeout(this._autosaveTimer);
        this._autosaveTimer = setTimeout(async () =>
        {
            this._autosaveTimer = null;
            try
            {
                const Doc = this.world.toJSON();
                try
                {
                    const Db = await this._openAutosaveDb();
                    await new Promise((Res, Rej) =>
                    {
                        const Tx = Db.transaction(AUTOSAVE_STORE, 'readwrite');
                        Tx.objectStore(AUTOSAVE_STORE).put(Doc, AUTOSAVE_KEY);
                        Tx.oncomplete = () => Res();
                        Tx.onerror = () => Rej(Tx.error);
                    });
                    Db.close();
                }
                catch (_)
                {
                    localStorage?.setItem(AUTOSAVE_KEY, JSON.stringify(Doc));
                }
            }
            catch (_) { /* ignore storage quota errors */ }
        }, 650);
    }

    async _restoreAutosaveIfAvailable()
    {
        try
        {
            let Doc = null;
            try
            {
                const Db = await this._openAutosaveDb();
                Doc = await new Promise((Res, Rej) =>
                {
                    const Tx = Db.transaction(AUTOSAVE_STORE, 'readonly');
                    const Req = Tx.objectStore(AUTOSAVE_STORE).get(AUTOSAVE_KEY);
                    Req.onsuccess = () => Res(Req.result || null);
                    Req.onerror = () => Rej(Req.error);
                });
                Db.close();
            }
            catch (_)
            {
                const Raw = localStorage?.getItem(AUTOSAVE_KEY);
                if (Raw) Doc = JSON.parse(Raw);
            }
            if (Doc && Doc.format === 'frontier.terrain.world.v1' && Array.isArray(Doc.regions) && Doc.regions.length > 0)
            {
                this._restoreWorldData(Doc);
                this.map2D.frameAllRegions();
                this.view3D.frameVisibleWorld();
            }
        }
        catch (_) { /* ignore */ }
    }

    async _clearAutosave()
    {
        try
        {
            localStorage?.removeItem(AUTOSAVE_KEY);
            const Db = await this._openAutosaveDb();
            const Tx = Db.transaction(AUTOSAVE_STORE, 'readwrite');
            Tx.objectStore(AUTOSAVE_STORE).delete(AUTOSAVE_KEY);
            Db.close();
        }
        catch (_) { /* ignore */ }
    }

    undo()
    {
        if (this.workspaceMode === 'rock2')
        {
            if (!this.rock2.undoStack.length) return;
            this.rock2.redoStack.push(JSON.stringify(serializeRock2Document(this.rock2.stack)));
            this._restoreRock2StackData(JSON.parse(this.rock2.undoStack.pop()));
            return;
        }
        if (!this.undoStack.length) return;
        this.redoStack.push(JSON.stringify(this.world.toJSON()));
        this._restoreWorldData(JSON.parse(this.undoStack.pop()));
    }

    redo()
    {
        if (this.workspaceMode === 'rock2')
        {
            if (!this.rock2.redoStack.length) return;
            this.rock2.undoStack.push(JSON.stringify(serializeRock2Document(this.rock2.stack)));
            this._restoreRock2StackData(JSON.parse(this.rock2.redoStack.pop()));
            return;
        }
        if (!this.redoStack.length) return;
        this.undoStack.push(JSON.stringify(this.world.toJSON()));
        this._restoreWorldData(JSON.parse(this.redoStack.pop()));
    }

    _restoreWorldData(JsonObj)
    {
        this.world.loadFromJSON(JsonObj);
        for (const R of this.world.regions)
        {
            EvaluateTerrainRegion(this.world, R, this.activeLayerId);
            R.meshDirty = true;
        }
        const First = this.world.regions[0];
        this.activeRegionId = First?.id || null;
        this.selectedRegionIds = new Set(this.activeRegionId ? [this.activeRegionId] : []);
        const Sp = First?.stack.find(L => L.type === 'spline');
        this.activeLayerId = Sp?.id || First?.stack[0]?.id || null;
        this.view3D.activeSplineLayerId = Sp?.id || null;
        this.map2D.activeMaskLayerId = this.world.maskLayers[0]?.id || null;
        this.map2D.activeRegionId = this.activeRegionId;
        this.map2D.selectedRegionIds = new Set(this.selectedRegionIds);
        this.view3D.activeRegionId = this.activeRegionId;
        this.view3D.selectedRegionIds = new Set(this.selectedRegionIds);
        this.map2D.invalidateMaskCache();
        this._syncOceanUI();
        this.refreshChrome();
        this.rebuildInspector();
    }

    getActiveRegion()
    {
        return this.world.getRegion(this.activeRegionId) || this.world.regions[0] || null;
    }

    _scheduleDirtyRegionsEvaluation()
    {
        if (this._evalTimer) return;
        this._evalTimer = setTimeout(() =>
        {
            this._evalTimer = null;
            this._evaluateDirtyRegionsNow();
        }, 38);
    }

    _evaluateDirtyRegionsNow()
    {
        let AnyEvaluated = false;
        for (const R of this.world.regions)
        {
            if (R.dirty)
            {
                EvaluateTerrainRegion(this.world, R, R.id === this.activeRegionId ? this.activeLayerId : null);
                R.meshDirty = true;
                this._invalidateRegionGpuSim(R, true);
                this.map2D.invalidateRegionPreview(R.id);
                AnyEvaluated = true;
            }
        }
        if (AnyEvaluated && this.world.regions.length >= 2)
        {
            StitchAdjacentRegionBorders(this.world);
        }
        if (AnyEvaluated) this._scheduleAutosave();
        this.map2D.requestRedraw();
    }

    _setRegionSelection(PrimaryId, SelectedIdsArray)
    {
        this.activeRegionId = PrimaryId;
        this.selectedRegionIds = new Set(SelectedIdsArray);
        this.map2D.activeRegionId = PrimaryId;
        this.map2D.selectedRegionIds = new Set(SelectedIdsArray);
        this.view3D.activeRegionId = PrimaryId;
        this.view3D.selectedRegionIds = new Set(SelectedIdsArray);

        const Reg = this.getActiveRegion();
        if (Reg)
        {
            if (Reg.maskLayerId) this.map2D.activeMaskLayerId = Reg.maskLayerId;
            if (!Reg.stack.some(L => L.id === this.activeLayerId))
            {
                const Sp = Reg.stack.find(L => L.type === 'spline');
                this.activeLayerId = Sp?.id || Reg.stack[Reg.stack.length - 1]?.id || null;
            }
            const ActiveSp = Reg.stack.find(L => L.id === this.activeLayerId && L.type === 'spline')
                          || Reg.stack.find(L => L.type === 'spline');
            this.view3D.activeSplineLayerId = ActiveSp?.id || null;
        }
        this.map2D.requestRedraw();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _createNewRegionWithBounds(Bounds)
    {
        const Idx = this.world.regions.length + 1;
        const ActiveMask = this.world.getMaskLayer(this.map2D.activeMaskLayerId);
        // Automatically adopt whichever visible 2D Mask Layer actually has painted land inside Bounds!
        const AdoptedMaskId = this.world.findDominantMaskInBounds(Bounds, ActiveMask ? ActiveMask.id : null);
        const NewReg = this.world.addTerrainRegion({
            name: `Terrain ${String(Idx).padStart(2, '0')} · Custom`,
            maskLayerId: AdoptedMaskId,
            color: MASK_PALETTE[(Idx - 1) % MASK_PALETTE.length],
            bounds: Bounds,
            resolution: 136,
            baseElevation: 3.0,
            slabThickness: 6.5,
            shorelineBevel: 18.0,
            seamLock: true,
            stack: [
                CreateTerrainLayer('multifractal', {
                    name: 'Base Multifractal Landform',
                    amplitude: 165.0,
                    scale: 2.3,
                    falloff: { mode: 'soft', distance: Math.min(Bounds.width, Bounds.depth) * 0.24, edgeFloor: 0.02 }
                })
            ]
        });
        EvaluateTerrainRegion(this.world, NewReg);
        StitchAdjacentRegionBorders(this.world);
        NewReg.meshDirty = true;
        this._setRegionSelection(NewReg.id, [NewReg.id]);
        this._scheduleAutosave();
    }

    /*======================================================================================================================================
                                          WORKSPACE MODES, TOOLS & HEADER BINDINGS
    ======================================================================================================================================*/
    setWorkspaceMode(Mode)
    {
        if (Mode !== '2d' && Mode !== '3d' && Mode !== 'split' && Mode !== 'rock2') Mode = '3d';
        const Prev = this.workspaceMode;
        this.workspaceMode = Mode;
        document.body.classList.toggle('ws-2d', Mode === '2d');
        document.body.classList.toggle('ws-3d', Mode === '3d');
        document.body.classList.toggle('ws-split', Mode === 'split');
        document.body.classList.toggle('ws-rock2', Mode === 'rock2');
        const Grid = document.getElementById('StageGrid');
        if (Grid)
        {
            Grid.classList.remove('mode-2d', 'mode-3d', 'mode-split', 'mode-rock2');
            Grid.classList.add(`mode-${Mode}`);
        }

        for (const Btn of document.querySelectorAll('.top-nav .nav-button[data-ws]'))
        {
            Btn.classList.toggle('active', Btn.dataset.ws === Mode);
        }

        const ExportBtn = document.getElementById('export-button');
        if (ExportBtn)
        {
            ExportBtn.innerHTML = '';
            ExportBtn.append(ConstructGlyph('Download'), MakeEl('span', '', Mode === 'rock2' ? 'Export .GLB' : 'Export .OBJ'));
            ExportBtn.title = Mode === 'rock2'
                ? 'Bake QEF Dual-Contour Mesh and export binary glTF 2.0 (.GLB)'
                : 'Export Visible SDF Mesh as Wavefront .OBJ Triangles';
        }

        const ResetBtn = document.getElementById('reset-demo-btn');
        if (ResetBtn)
        {
            ResetBtn.innerHTML = '';
            ResetBtn.append(ConstructGlyph('Reset'), MakeEl('span', '', Mode === 'rock2' ? 'Reset Rock Stack' : 'Reset Demo World'));
        }

        const AddBtn = document.getElementById('add-button');
        if (AddBtn)
        {
            AddBtn.title = Mode === 'rock2' ? 'Add Rock Node, Modifier or Weathering' : 'Add Layer, Bounds or Mask';
        }

        if (Mode === 'rock2')
        {
            this.inspectorTab = 'rock2';
        }
        else if (Prev === 'rock2' && this.inspectorTab === 'rock2')
        {
            this.inspectorTab = 'layers';
        }

        this._buildSpawnPopover?.();
        this._buildQuickAddLibrary();
        this._buildPresetStrip();
        this._syncBrushChipVisibility?.();
        this._closeAllPopovers?.();
        if (this.map2D && this.view3D)
        {
            this.refreshChrome();
            this.rebuildInspector();
            this._refreshGpuSimUi();
            requestAnimationFrame(() =>
            {
                this.map2D.requestRedraw();
                if (Mode === 'rock2') this.rock2View?.frameStack();
            });
        }
    }

    select2DTool(ToolId)
    {
        this.map2D.tool = ToolId;
        for (const [K, B] of this.btns2D.entries()) B.classList.toggle('active', K === ToolId);
        this._syncBrushChipVisibility?.();
        this.map2D.requestRedraw();
    }

    select3DTool(ToolId)
    {
        this.view3D.tool3D = ToolId;
        for (const [K, B] of this.btns3D.entries()) B.classList.toggle('active', K === ToolId);
        document.getElementById('pill-place-knot')?.classList.toggle('active', ToolId === 'spline-add');
        this._syncBrushChipVisibility?.();
    }

    _syncOceanUI()
    {
        const On = this.world.oceanVisible !== false;
        const Btn = document.getElementById('toggle-ocean-btn');
        if (Btn)
        {
            Btn.classList.toggle('active', On);
            Btn.textContent = On ? 'Ocean ON' : 'Ocean OFF (Slab)';
        }
    }

    _syncInspectorTabButtons()
    {
        for (const Btn of document.querySelectorAll('#inspector-tabs button'))
        {
            Btn.classList.toggle('active', Btn.dataset.itab === this.inspectorTab);
        }
    }

    _bindHeaderAndTransport()
    {
        // Workspace switcher
        for (const Btn of document.querySelectorAll('.top-nav .nav-button[data-ws]'))
        {
            Btn.addEventListener('click', () => this.setWorkspaceMode(Btn.dataset.ws));
        }

        // Inspector tabs
        for (const Btn of document.querySelectorAll('#inspector-tabs button'))
        {
            Btn.addEventListener('click', () =>
            {
                this.inspectorTab = Btn.dataset.itab;
                this._syncInspectorTabButtons();
                this.rebuildInspector();
            });
        }

        // Outliner search & category filters
        document.getElementById('scene-search')?.addEventListener('input', E =>
        {
            this.outlinerSearch = E.target.value.trim().toLowerCase();
            if (this.workspaceMode === 'rock2') this._buildQuickAddLibrary();
            this.refreshChrome();
        });
        for (const Btn of document.querySelectorAll('#scene-filters button'))
        {
            Btn.addEventListener('click', () =>
            {
                this.outlinerFilter = Btn.dataset.filter;
                for (const B of document.querySelectorAll('#scene-filters button')) B.classList.toggle('active', B === Btn);
                this.refreshChrome();
            });
        }

        document.getElementById('compact-outliner')?.addEventListener('click', E =>
        {
            document.getElementById('left-panel')?.classList.toggle('compact');
            E.currentTarget.classList.toggle('active');
        });

        // `+` button in Outliner opens the contextual Project Zero spawn popover (bound via _bindProjectZeroChrome)
        document.getElementById('pill-add-landform')?.addEventListener('click', () => this.addBasicLandformLayer('stratovolcano'));
        document.getElementById('pill-add-spline')?.addEventListener('click', () => this.addNew3DSplineLayer('grade', '3D Graded Spline Ramp'));
        document.getElementById('dock-new-spline-btn')?.addEventListener('click', () => this.addNew3DSplineLayer('grade', '3D Graded Spline Ramp'));

        document.getElementById('pill-place-knot')?.addEventListener('click', () =>
        {
            if (this.workspaceMode === '2d') this.setWorkspaceMode('split');
            this.select3DTool(this.view3D.tool3D === 'spline-add' ? 'spline' : 'spline-add');
        });

        document.getElementById('new-scene-btn')?.addEventListener('click', () =>
        {
            if (this.workspaceMode === '3d') this.setWorkspaceMode('split');
            this.select2DTool('bounds');
        });

        // Viewport top bar selects & toggles
        document.getElementById('scope-select')?.addEventListener('change', E =>
        {
            this.view3D.viewScope = E.target.value;
            this.refreshChrome();
        });
        document.getElementById('lens-select')?.addEventListener('change', E =>
        {
            const Val = E.target.value;
            if (Val.startsWith('map:'))
            {
                this.sim.mapLensId = Val.slice(4);
                this._applyMapLens();
            }
            else
            {
                this.sim.mapLensId = null;
                this._clearMapLens();
                this.view3D.lensMode = Number(Val);
            }
        });
        document.getElementById('toggle-ocean-btn')?.addEventListener('click', () =>
        {
            this.world.oceanVisible = !this.world.oceanVisible;
            this._syncOceanUI();
            this.rebuildInspector();
        });
        document.getElementById('toggle-wind-btn')?.addEventListener('click', E =>
        {
            this.view3D.showWindFieldDebug = !this.view3D.showWindFieldDebug;
            E.currentTarget.classList.toggle('active', this.view3D.showWindFieldDebug);
        });
        document.getElementById('sim-play-btn')?.addEventListener('click', () =>
        {
            if (this.workspaceMode === 'rock2')
            {
                document.getElementById('rock2-sim-play-btn')?.click();
                this._refreshGpuSimUi();
                return;
            }
            const Targets = this._simTargetRegions();
            if (Targets.length === 0) return;
            if (this.gpuSim._bakeJob) this.gpuSim._bakeJob.cancelled = true;
            this.gpuSim.playing = !this.gpuSim.playing;
            this.sim.playing = this.gpuSim.playing;
            const TargetIds = new Set(Targets.map(R => R.id));
            const Leader = this._ensureRegionGpuSim(Targets[0], true, { previewOnly: false });
            for (const R of Targets)
            {
                const Sim = this._ensureRegionGpuSim(R, true, { previewOnly: false });
                if (!Sim) continue;
                SyncGpuEngineFromRegionStack(R, Sim, this.gpuSim);
                if (this.gpuSim.scope === 'simultaneous' && Leader && Sim !== Leader) Sim.syncClockFrom(Leader);
                Sim.playing = this.gpuSim.playing;
            }
            const TrimScratch = this.world.regions.length > 4;
            for (const R of this.world.regions)
            {
                if (TargetIds.has(R.id)) continue;
                const Sim = this.view3D.getRegionSimEngine(R.id);
                if (!Sim) continue;
                Sim.playing = false;
                if (TrimScratch && this.gpuSim.playing) Sim.releaseScratchBuffers();
            }
            this._refreshGpuSimUi();
            this._simRefreshHud();
            if (this.inspectorTab === 'sim') this.rebuildInspector();
        });
        document.getElementById('sim-step-btn')?.addEventListener('click', () =>
        {
            const Targets = this._simTargetRegions();
            if (Targets.length === 0) return;
            const Leader = this._ensureRegionGpuSim(Targets[0], true, { previewOnly: false });
            for (const R of Targets)
            {
                const Sim = this._ensureRegionGpuSim(R, true, { previewOnly: false });
                if (!Sim) continue;
                SyncGpuEngineFromRegionStack(R, Sim, this.gpuSim);
                if (this.gpuSim.scope === 'simultaneous' && Leader && Sim !== Leader) Sim.syncClockFrom(Leader);
                const WasPlaying = Sim.playing;
                Sim.playing = true;
                Sim.step(16, { forceSyncTelemetry: R === Targets[0] });
                Sim.stepBoulderPhysics(0.08);
                Sim.playing = WasPlaying;
            }
            this._refreshGpuSimUi();
            this._simRefreshHud();
            if (this.inspectorTab === 'sim') this.rebuildInspector();
        });
        document.getElementById('sim-reset-btn')?.addEventListener('click', () =>
        {
            this._simReset();
            this._refreshGpuSimUi();
            if (this.inspectorTab === 'sim') this.rebuildInspector();
        });
        document.getElementById('sim-scope-select')?.addEventListener('change', E =>
        {
            this._setGpuSimScope(E.target.value);
            if (this.inspectorTab === 'sim') this.rebuildInspector();
        });
        document.getElementById('render-mode-select')?.addEventListener('change', E =>
        {
            this._setRenderMode(E.target.value);
            if (this.inspectorTab === 'sim') this.rebuildInspector();
        });
        document.getElementById('sim-res-select')?.addEventListener('change', E =>
        {
            const NewRes = normalizeTerrainResolution(Number(E.target.value), 512);
            this._setGpuSimResolution(NewRes);
        });
        document.getElementById('sim-climate-mode-select')?.addEventListener('change', E =>
        {
            this._setGpuSimClimateMode(E.target.value);
        });
        document.getElementById('sim-bake-mesh-btn')?.addEventListener('click', () =>
        {
            const Reg = this.getActiveRegion();
            if (!Reg) return;
            this._bakeGpuSimToMesh(Reg);
        });
        document.getElementById('toggle-gizmo-btn')?.addEventListener('click', E =>
        {
            this.view3D.showGizmo = !this.view3D.showGizmo;
            E.currentTarget.classList.toggle('active', this.view3D.showGizmo);
            this.rebuildInspector();
        });
        document.getElementById('toggle-bounds-btn')?.addEventListener('click', E =>
        {
            this.view3D.showBounds3D = !this.view3D.showBounds3D;
            E.currentTarget.classList.toggle('active', this.view3D.showBounds3D);
            this.rebuildInspector();
        });
        document.getElementById('toggle-contours-btn')?.addEventListener('click', E =>
        {
            this.view3D.showContours = !this.view3D.showContours;
            E.currentTarget.classList.toggle('active', this.view3D.showContours);
            this.rebuildInspector();
        });
        document.getElementById('focus-btn')?.addEventListener('click', () =>
        {
            if (this.workspaceMode === 'rock2')
            {
                this.rock2View?.frameStack();
                return;
            }
            this.map2D.frameAllRegions();
            this.view3D.frameVisibleWorld();
        });
        document.getElementById('maximize-btn')?.addEventListener('click', E =>
        {
            document.getElementById('studio-workspace')?.classList.toggle('maximized');
            E.currentTarget.classList.toggle('active');
            requestAnimationFrame(() => this.map2D.requestRedraw());
        });

        // Object heading name & enabled switch
        document.getElementById('object-name')?.addEventListener('change', E =>
        {
            if (this.workspaceMode === 'rock2')
            {
                if (this.rock2.inspectorPanel === 'simulation')
                {
                    const SLyr = this._getSelectedRock2SimLayer();
                    if (SLyr && E.target.value.trim())
                    {
                        this._pushRock2UndoSnapshot();
                        SLyr.name = E.target.value.trim();
                        this.refreshChrome();
                        this.rebuildInspector();
                    }
                    return;
                }
                if (this.rock2.inspectorPanel === 'weathering')
                {
                    const WLyr = this._getSelectedRock2WeatheringLayer();
                    if (WLyr && E.target.value.trim())
                    {
                        this._pushRock2UndoSnapshot();
                        WLyr.name = E.target.value.trim();
                        this.refreshChrome();
                        this.rebuildInspector();
                    }
                    return;
                }
                const Layer = this._getSelectedRock2Layer();
                if (Layer && E.target.value.trim())
                {
                    this._pushRock2UndoSnapshot();
                    Layer.name = E.target.value.trim();
                    this.refreshChrome();
                    this.rebuildInspector();
                }
                return;
            }
            const Val = E.target.value.trim();
            if (!Val) return;
            const Ent = this._resolveSelectedEntity();
            if (Ent.kind === 'layer' && Ent.layer)
            {
                this.pushUndoSnapshot();
                Ent.layer.name = Val;
                this.refreshChrome();
                return;
            }
            if (Ent.kind === 'mask' && Ent.mask)
            {
                Ent.mask.name = Val;
                this.refreshChrome();
                return;
            }
            const Reg = this.getActiveRegion();
            if (Reg && Ent.kind === 'region')
            {
                Reg.name = Val;
                this.map2D.requestRedraw();
                this.refreshChrome();
            }
        });
        document.getElementById('object-enabled')?.addEventListener('change', E =>
        {
            if (this.workspaceMode === 'rock2')
            {
                if (this.rock2.inspectorPanel === 'simulation')
                {
                    const SLyr = this._getSelectedRock2SimLayer();
                    if (SLyr)
                    {
                        this._pushRock2UndoSnapshot();
                        SLyr.enabled = E.target.checked;
                        this.rock2.simulator.applyLiveWindLayerParams(this.rock2.stack.simulationStack, !SLyr.enabled);
                        this._syncRock2WindDebugAndLiveHud();
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    }
                    return;
                }
                if (this.rock2.inspectorPanel === 'weathering')
                {
                    const WLyr = this._getSelectedRock2WeatheringLayer();
                    if (WLyr)
                    {
                        this._pushRock2UndoSnapshot();
                        WLyr.enabled = E.target.checked;
                        this._rebuildRock2StackNow(false);
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    }
                    return;
                }
                const Layer = this._getSelectedRock2Layer();
                if (Layer)
                {
                    this._pushRock2UndoSnapshot();
                    Layer.enabled = E.target.checked;
                    this._rebuildRock2StackNow(false);
                    this.refreshChrome();
                    this.rebuildInspector();
                }
                return;
            }
            const Ent = this._resolveSelectedEntity();
            if (Ent.kind === 'layer' && Ent.layer && Ent.region)
            {
                this.pushUndoSnapshot();
                Ent.layer.enabled = E.target.checked;
                EvaluateTerrainRegion(this.world, Ent.region, Ent.layer.id);
                Ent.region.meshDirty = true;
                this.map2D.invalidateRegionPreview(Ent.region.id);
                this.refreshChrome();
                return;
            }
            if (Ent.kind === 'mask' && Ent.mask)
            {
                Ent.mask.visible = E.target.checked;
                this.world.markRegionsDirtyInRect(-1e7, -1e7, 1e7, 1e7, null);
                this._evaluateDirtyRegionsNow();
                this.map2D.requestRedraw();
                this.refreshChrome();
                return;
            }
            const Reg = this.getActiveRegion();
            if (Reg && Ent.kind === 'region')
            {
                Reg.enabled = E.target.checked;
                this.map2D.requestRedraw();
                this.refreshChrome();
            }
        });

        // Reset 3 Demo Terrains (or Reset Starter Stack in RockFormation 2.0)
        document.getElementById('reset-demo-btn')?.addEventListener('click', () =>
        {
            if (this.workspaceMode === 'rock2')
            {
                this._selectRock2StarterStack(this.rock2?.stack?.starterId || 'stack-cliff-outcrop');
                return;
            }
            this.pushUndoSnapshot();
            this._clearAutosave();
            SeedThreeDemoTerrains(this.world);
            for (const R of this.world.regions) R.meshDirty = true;
            this.map2D.activeMaskLayerId = this.world.maskLayers[0]?.id || null;
            this._setRegionSelection(this.world.regions[0].id, [this.world.regions[0].id]);
            this.map2D.invalidateMaskCache();
            this._syncOceanUI();
            this.map2D.frameAllRegions();
            this.view3D.frameVisibleWorld();
        });

        // Lower Transport Sliders (Brush/Spline Width, Exposure, Sky Atmosphere, Fit Bounds, Save JSON)
        const RadRange = document.getElementById('dock-radius-range');
        const RadVal = document.getElementById('dock-radius-val');
        const SyncRadFill = V =>
        {
            RadRange.style.setProperty('--fill', `${(((V - 20) / 580) * 100).toFixed(1)}%`);
            RadVal.textContent = `${Math.round(V)} m`;
        };
        SyncRadFill(120);
        RadRange?.addEventListener('input', () =>
        {
            const V = parseFloat(RadRange.value);
            SyncRadFill(V);
            this.map2D.brushRadiusM = V;
            this.view3D.sculptRadiusM = V;
            this.map2D.requestRedraw();
        });

        const ExpRange = document.getElementById('dock-exposure-range');
        const ExpVal = document.getElementById('dock-exposure-val');
        const SyncExpFill = V =>
        {
            ExpRange.style.setProperty('--fill', `${(((V - 0.35) / 1.30) * 100).toFixed(1)}%`);
            ExpVal.textContent = V.toFixed(2);
        };
        SyncExpFill(this.view3D.exposure);
        ExpRange?.addEventListener('input', () =>
        {
            const V = parseFloat(ExpRange.value);
            SyncExpFill(V);
            this.view3D.exposure = V;
            if (this.rock2View) this.rock2View.exposure = V;
        });

        document.getElementById('dock-atmos-select')?.addEventListener('change', E =>
        {
            this.view3D.atmosphereMode = Number(E.target.value);
        });

        document.getElementById('dock-fit-mask-btn')?.addEventListener('click', () =>
        {
            const Reg = this.getActiveRegion();
            const Mask = Reg?.maskLayerId ? this.world.getMaskLayer(Reg.maskLayerId) : this.world.getMaskLayer(this.map2D.activeMaskLayerId);
            if (!Reg || !Mask) return;
            const Fitted = this.world.computeLayerPaintedBounds(Mask, 90.0);
            if (Fitted)
            {
                this.pushUndoSnapshot();
                Reg.bounds = Fitted;
                EvaluateTerrainRegion(this.world, Reg, this.activeLayerId);
                Reg.meshDirty = true;
                this.map2D.invalidateRegionPreview(Reg.id);
                this.refreshChrome();
                this.rebuildInspector();
            }
        });

        // Undo / Redo / Save / Load / Export
        document.getElementById('undo-btn')?.addEventListener('click', () => this.undo());
        document.getElementById('redo-btn')?.addEventListener('click', () => this.redo());
        document.getElementById('dock-save-json-btn')?.addEventListener('click', () =>
        {
            const Text = JSON.stringify(this.world.toJSON(), null, 2);
            this._triggerDownload(new Blob([Text], { type: 'application/json' }), 'frontier-terrain-world.json');
        });

        const FileInput = document.getElementById('FileLoadJson');
        document.getElementById('import-btn')?.addEventListener('click', () => FileInput?.click());
        FileInput?.addEventListener('change', async () =>
        {
            const F = FileInput.files?.[0];
            if (!F) return;
            try
            {
                const Parsed = JSON.parse(await F.text());
                if (Parsed && (Parsed.format === 'frontier-rockformation-2.0' || (this.workspaceMode === 'rock2' && Array.isArray(Parsed.layers))))
                {
                    this._pushRock2UndoSnapshot();
                    this._restoreRock2StackData(Parsed);
                    if (this.workspaceMode !== 'rock2') this.setWorkspaceMode('rock2');
                    this.rock2View?.frameStack();
                }
                else
                {
                    this.pushUndoSnapshot();
                    this._restoreWorldData(Parsed);
                    this.map2D.frameAllRegions();
                    this.view3D.frameVisibleWorld();
                }
            }
            catch (Err) { console.error(Err); }
            FileInput.value = '';
        });

        document.getElementById('export-button')?.addEventListener('click', () =>
        {
            if (this.workspaceMode === 'rock2')
            {
                this._exportRock2Asset('glb');
                return;
            }
            this._exportObj();
        });

        // Keyboard Shortcuts
        window.addEventListener('keydown', E =>
        {
            if (E.key === 'Escape')
            {
                if (this._contentBrowser?.open) { this._closeContentBrowser(); return; }
                const Notch = document.getElementById('notch-overlay');
                if (Notch?.classList.contains('open')) { Notch.classList.remove('open'); return; }
                if (this._closeAllPopovers?.()) return;
            }
            if ((E.ctrlKey || E.metaKey) && E.code === 'Space')
            {
                E.preventDefault();
                if (this._contentBrowser?.open) this._closeContentBrowser();
                else this._openContentBrowser(this.workspaceMode === 'rock2' ? 'rock-stacks' : 'all');
                return;
            }
            if (E.target && (E.target.tagName === 'INPUT' || E.target.tagName === 'TEXTAREA' || E.target.tagName === 'SELECT')) return;
            if (E.code === 'Space') this.map2D.spaceDown = true;

            if ((E.ctrlKey || E.metaKey) && E.key.toLowerCase() === 'z')
            {
                E.preventDefault();
                if (E.shiftKey) this.redo(); else this.undo();
                return;
            }
            if ((E.ctrlKey || E.metaKey) && E.key.toLowerCase() === 'y')
            {
                E.preventDefault();
                this.redo();
                return;
            }

            const K = E.key.toLowerCase();
            if (E.key === '1') this.setWorkspaceMode('3d');
            else if (E.key === '2') this.setWorkspaceMode('2d');
            else if (E.key === '3') this.setWorkspaceMode('split');
            else if (E.key === '4') this.setWorkspaceMode('rock2');
            else if (E.key === 'Tab')
            {
                E.preventDefault();
                document.getElementById('maximize-btn')?.click();
            }
            else if (this.workspaceMode === 'rock2' && !E.ctrlKey && !E.metaKey && !E.altKey && (K === 'q' || K === 'w' || K === 'e' || K === 'r' || K === 'b' || K === 'x' || K === 'g' || K === 'i' || E.key === '-' || E.key === '_' || E.key === '=' || E.key === '+' || E.key === '[' || E.key === ']' || E.key === 'Escape'))
            {
                if (E.key === '[' || E.key === ']')
                {
                    if (this.rock2View?.gizmoToolMode === 'sculpt' || this._getSelectedRock2Layer()?.type === 'sculpt_layer')
                    {
                        const SL = this._getActiveRock2SculptLayerForPaint();
                        if (SL && SL.params)
                        {
                            const Factor = E.key === ']' ? 1.16 : (1.0 / 1.16);
                            SL.params.brushRadius = Number(Clamp((SL.params.brushRadius ?? 0.78) * Factor, 0.08, 6.0).toFixed(2));
                            this.rock2View?.setSculptBrushPreview(SL.params);
                            this._syncBrushChipVisibility?.();
                            this.rebuildInspector();
                        }
                    }
                    return;
                }
                if (E.key === '-' || E.key === '_' || E.key === '=' || E.key === '+')
                {
                    const SL = this._getActiveRock2SculptLayerForPaint();
                    if (SL && SL.params)
                    {
                        SL.params.brushPolarity = (E.key === '-' || E.key === '_') ? 'sub' : 'add';
                        if (SL.params.brushOp === 'erase' && SL.params.brushPolarity === 'add') SL.params.brushOp = 'add';
                        this.rock2View?.setSculptBrushPreview(SL.params);
                        this._syncRock2ToolbarButtons();
                        this.rebuildInspector();
                    }
                    return;
                }
                if (E.key === 'Escape')
                {
                    if (this.rock2View?.gizmoToolMode === 'sculpt')
                    {
                        this.rock2View.setGizmoToolMode('path');
                        this._syncRock2ToolbarButtons();
                        this.rebuildInspector();
                        return;
                    }
                    if ((this.rock2.selectedInstanceIndex ?? -1) >= 0)
                    {
                        this.rock2.selectedInstanceIndex = -1;
                        if (this.rock2View) this.rock2View.selectedInstanceIndex = -1;
                        this._syncRock2ToolbarButtons();
                        this.rebuildInspector();
                    }
                    return;
                }
                if (K === 'i')
                {
                    this._toggleRock2InstanceScope();
                    return;
                }
                if (K === 'b')
                {
                    this._activateRock2SculptTool();
                    return;
                }
                if (K === 'x')
                {
                    this._activateRock2SculptTool('erase');
                    return;
                }
                if (K === 'g')
                {
                    if (this.rock2View) this.rock2View.showGizmos = !this.rock2View.showGizmos;
                }
                else
                {
                    const Map = { q: 'path', w: 'translate', e: 'rotate', r: 'scale' };
                    if (K === 'q' && (this.rock2.selectedInstanceIndex ?? -1) >= 0)
                    {
                        // Pressing Q (Path) exits sub-rock mode back to Whole-Layer Generator Path handles!
                        this.rock2.selectedInstanceIndex = -1;
                        if (this.rock2View) this.rock2View.selectedInstanceIndex = -1;
                    }
                    if (this.rock2View)
                    {
                        this.rock2View.showGizmos = true;
                        this.rock2View.setGizmoToolMode(Map[K]);
                    }
                }
                this._syncRock2ToolbarButtons();
                this.rebuildInspector();
                return;
            }
            else if (K === 'g' && this.workspaceMode !== 'rock2') this.select3DTool('spline');
            else if (K === 'k' && this.workspaceMode !== 'rock2') this.select3DTool('spline-add');
            else if (K === 'n' && this.workspaceMode !== 'rock2') this.select3DTool('navigate');
            else if (K === 'b' && this.workspaceMode !== 'rock2') this.select2DTool('brush');
            else if (K === 'e' && this.workspaceMode !== 'rock2') this.select2DTool('erase');
            else if (K === 'p' && this.workspaceMode !== 'rock2') this.select2DTool('polygon');
            else if (K === 'r' && this.workspaceMode !== 'rock2') this.select2DTool('bounds');
            else if (K === 'v' && this.workspaceMode !== 'rock2') this.select2DTool('select');
            else if (K === 's' && !E.ctrlKey && this.workspaceMode !== 'rock2') this.select2DTool('spline');
            else if (K === 'w' && this.workspaceMode !== 'rock2') document.getElementById('toggle-ocean-btn')?.click();
            else if (K === 'f') document.getElementById('focus-btn')?.click();
            else if (E.key === 'Delete' || E.key === 'Backspace')
            {
                if (this.workspaceMode === 'rock2')
                {
                    const Lyr = this._getSelectedRock2Layer();
                    const SelInst = this.rock2.selectedInstanceIndex ?? -1;
                    if (Lyr && Lyr.generator && Lyr.generator.type !== 'none' && SelInst >= 0)
                    {
                        this._pushRock2UndoSnapshot();
                        const Ov = getOrCreateRock2InstanceOverride(Lyr.generator, SelInst);
                        Ov.hidden = Ov.hidden ? 0 : 1;
                        this._rebuildRock2StackNow(false);
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                        return;
                    }
                    if (this.rock2?.stack?.layers?.length > 1 && this.rock2.selectedLayerId)
                    {
                        this._deleteRock2Layer(this.rock2.selectedLayerId);
                    }
                    return;
                }
                // Delete selected 3D Spline Knot if > 2 knots remain
                const Ctx = this.view3D.getActiveSplineContext();
                if (Ctx && Ctx.layer.points.length > 2)
                {
                    this.pushUndoSnapshot();
                    Ctx.layer.points.splice(this.view3D.selectedKnotIndex, 1);
                    this.view3D.selectedKnotIndex = Math.max(0, this.view3D.selectedKnotIndex - 1);
                    EvaluateTerrainRegion(this.world, Ctx.region, Ctx.layer.id);
                    Ctx.region.meshDirty = true;
                    this.map2D.invalidateRegionPreview(Ctx.region.id);
                    this.rebuildInspector();
                }
            }
            else if (E.key === 'Enter' && this.map2D.tool === 'polygon')
            {
                this.map2D.commitPolygonDraft(E.shiftKey);
            }
            else if (E.key === 'Escape' && this.map2D.polygonDraft.length > 0)
            {
                this.map2D.polygonDraft = [];
                this.map2D.requestRedraw();
            }
        });
        window.addEventListener('keyup', E => { if (E.code === 'Space') this.map2D.spaceDown = false; });
    }

    _exportObj()
    {
        if (this.workspaceMode === 'rock2')
        {
            this._exportRock2Asset('obj');
            return;
        }
        const Targets = this.view3D.getVisibleRegions();
        const ExportList = Targets.length ? Targets : this.world.regions;
        for (const R of ExportList)
        {
            const Sim = this.view3D.getRegionSimEngine(R.id);
            if (Sim && Sim.stepCount > 0) Sim.readbackToRegionRuntime(R);
        }
        const { text } = ExportWorldTerrainsObj(this.world, ExportList);
        this._triggerDownload(new Blob([text], { type: 'text/plain' }), 'frontier-sdf-terrains.obj');
    }

    _exportStl()
    {
        if (this.workspaceMode === 'rock2')
        {
            this._exportRock2Asset('stl');
            return;
        }
        const Targets = this.view3D.getVisibleRegions();
        const ExportList = Targets.length ? Targets : this.world.regions;
        for (const R of ExportList)
        {
            const Sim = this.view3D.getRegionSimEngine(R.id);
            if (Sim && Sim.stepCount > 0) Sim.readbackToRegionRuntime(R);
        }
        const { bytes } = ExportWorldTerrainsBinaryStl(this.world, ExportList);
        this._triggerDownload(new Blob([bytes], { type: 'application/octet-stream' }), 'frontier-sdf-terrains.stl');
    }

    _triggerDownload(BlobObj, Filename)
    {
        const Url = URL.createObjectURL(BlobObj);
        const A = document.createElement('a');
        A.href = Url;
        A.download = Filename;
        document.body.appendChild(A);
        A.click();
        A.remove();
        setTimeout(() => URL.revokeObjectURL(Url), 2500);
    }

    /*======================================================================================================================================
                                       TRAPEZOIDAL TABS, OUTLINER TREE & TELEMETRY REFRESH
    ======================================================================================================================================*/
    refreshChrome()
    {
        const Reg = this.getActiveRegion();
        this._syncLandformStageBar();

        // 1. Region Switcher Popover & Header Label
        const ActiveRegLbl = document.getElementById('active-region-label');
        if (ActiveRegLbl) ActiveRegLbl.textContent = Reg ? Reg.name : 'World';
        const TabsEl = document.getElementById('region-tabs');
        if (TabsEl)
        {
            TabsEl.innerHTML = '';
            for (const R of this.world.regions)
            {
                const IsAct = R.id === this.activeRegionId;
                const Tab = MakeEl('button', 'pz-pop-item' + (IsAct ? ' active' : ''));
                Tab.type = 'button';
                const Dot = MakeEl('span', 'pz-pop-dot');
                Dot.style.background = R.color || '#3ecf8e';
                Tab.append(
                    Dot,
                    MakeEl('span', '', R.name),
                    MakeEl('span', 'pz-pop-sub tabular', `${R.stack.length}L`)
                );
                Tab.addEventListener('click', E =>
                {
                    const Multi = E.shiftKey || E.ctrlKey || E.metaKey;
                    const Next = new Set(this.selectedRegionIds);
                    if (Multi)
                    {
                        if (Next.has(R.id) && Next.size > 1) Next.delete(R.id);
                        else Next.add(R.id);
                    }
                    else { Next.clear(); Next.add(R.id); }
                    this.selectedEntity = { kind: 'region', id: R.id };
                    if (this.workspaceMode === 'rock2') this.setWorkspaceMode('3d');
                    this._setRegionSelection(R.id, Array.from(Next));
                    this._closeAllPopovers?.();
                });
                TabsEl.appendChild(Tab);
            }
        }

        // RockFormation 2.0 mode delegates to its dedicated 3-stack Outliner
        if (this.workspaceMode === 'rock2')
        {
            this._buildRock2Outliner();
            this._syncEntityHeaderAndBreadcrumb();
            return;
        }

        // Ensure standard Project Zero Outliner labels
        const LeftTitle = document.getElementById('left-panel-title');
        if (LeftTitle) LeftTitle.textContent = 'Outliner';
        const SearchInp = document.getElementById('scene-search');
        if (SearchInp) SearchInp.placeholder = 'Filter layers…';

        const Outliner = document.getElementById('OutlinerContent');
        if (!Outliner) return;
        Outliner.innerHTML = '';

        const Q = (this.outlinerSearch || '').trim().toLowerCase();
        const Flt = this.outlinerFilter || 'all';
        const MatchesQ = Txt => !Q || (Txt || '').toLowerCase().includes(Q);
        const IsSimLayer = L => L && (L.type === 'stratigraphic-beds' || L.type === 'rock-placement' || String(L.type || '').startsWith('sim-'));
        const IsFormLayer = L => L && !IsSimLayer(L);
        const LayerColor = L =>
        {
            if (IsSimLayer(L)) return '#ffb238';
            if (L.type === 'spline') return '#5ac8fa';
            if (L.type === 'landform_primitive') return '#7ab8ff';
            return '#7be0ad';
        };
        const LayerTypeShort = L =>
        {
            if (L.type === 'landform_primitive') return 'Landform';
            if (L.type === 'spline') return 'Spline';
            if (L.type === 'stratigraphic-beds') return 'Strata';
            if (L.type === 'rock-placement') return 'Boulders';
            if (String(L.type || '').startsWith('sim-')) return 'Sim';
            return (LAYER_TYPE_META?.[L.type]?.short || L.type || 'Layer');
        };
        const LayerGlyph = L =>
        {
            if (L.type === 'spline') return 'Spline';
            if (L.type === 'landform_primitive') return 'Mountain';
            if (IsSimLayer(L)) return 'Activity';
            return 'Layers';
        };

        const Ent = this._resolveSelectedEntity();
        let ShownCount = 0;
        let TotalCount = 1 + this.world.regions.length + this.world.maskLayers.length;
        let HiddenCount = 0;
        for (const R of this.world.regions)
        {
            TotalCount += R.stack.length;
            if (!R.enabled) HiddenCount++;
            for (const L of R.stack) if (!L.enabled) HiddenCount++;
        }
        for (const M of this.world.maskLayers) if (!M.visible) HiddenCount++;

        // World Scene root node
        if ((Flt === 'all' || Flt === 'terrains') && MatchesQ('world scene sky ocean'))
        {
            const WGroup = MakeEl('div', 'tree-group');
            const WRow = MakeEl('div', 'tree-row' + (Ent.kind === 'world' ? ' selected' : ''));
            WRow.style.setProperty('--row-accent', '#ffffff');
            const WSel = MakeEl('button', 'row-select', [
                MakeEl('span', 'row-glyph', ConstructGlyph('Planet')),
                MakeEl('span', 'row-copy', [
                    MakeEl('span', 'row-name', 'World Scene'),
                    MakeEl('span', 'row-meta', `${this.world.regions.length} terrains · ${this.view3D?.renderMode === 'fidelity5079' ? '5079 GPU' : 'Pure-SDF'}`)
                ])
            ]);
            WSel.type = 'button';
            WSel.addEventListener('click', () => this._selectEntity({ kind: 'world', id: 'world' }));
            WRow.appendChild(WSel);
            WGroup.appendChild(WRow);
            Outliner.appendChild(WGroup);
            ShownCount++;
        }

        // Terrain Regions & Nested Composable Layer Stack
        if (Flt === 'all' || Flt === 'terrains' || Flt === 'forms' || Flt === 'sim')
        {
            const TGroup = MakeEl('div', 'tree-group');
            TGroup.appendChild(MakeEl('div', 'tree-group-title', [
                MakeEl('span', '', 'Terrain Stack'),
                MakeEl('span', 'group-count tabular', String(this.world.regions.length))
            ]));

            for (const R of this.world.regions)
            {
                const MatchingLayers = [...R.stack].reverse().filter(L =>
                {
                    if (Flt === 'forms' && !IsFormLayer(L)) return false;
                    if (Flt === 'sim' && !IsSimLayer(L)) return false;
                    return MatchesQ(`${L.name} ${LayerTypeShort(L)} ${L.type}`);
                });
                const RegMatches = MatchesQ(`${R.name} terrain region`);
                if (!RegMatches && MatchingLayers.length === 0) continue;

                const Collapsed = this._collapsedRegions.has(R.id) && !Q && Flt === 'all';
                const IsRegSel = Ent.kind === 'region' && Ent.id === R.id;
                const IsMulti = this.selectedRegionIds.has(R.id);
                const Row = MakeEl('div', 'tree-row' + (IsRegSel ? ' selected' : '') + (IsMulti ? ' multi-selected' : '') + (R.enabled ? '' : ' is-off'));
                Row.style.setProperty('--row-accent', R.color || '#3ecf8e');

                const Twisty = MakeEl('button', 'pz-chevron-twisty', ConstructGlyph(Collapsed ? 'ChevronRight' : 'ChevronDown'));
                Twisty.type = 'button';
                Twisty.title = Collapsed ? 'Expand layers' : 'Collapse layers';
                Twisty.addEventListener('click', E =>
                {
                    E.stopPropagation();
                    if (this._collapsedRegions.has(R.id)) this._collapsedRegions.delete(R.id);
                    else this._collapsedRegions.add(R.id);
                    this.refreshChrome();
                });

                const WidthM = Math.round(R.bounds.width ?? (R.bounds.maxX - R.bounds.minX) ?? 1000);
                const DepthM = Math.round(R.bounds.depth ?? (R.bounds.maxZ - R.bounds.minZ) ?? 1000);
                const SelBtn = MakeEl('button', 'row-select', [
                    MakeEl('span', 'row-glyph', ConstructGlyph('Mountain')),
                    MakeEl('span', 'row-copy', [
                        MakeEl('span', 'row-name', R.name),
                        MakeEl('span', 'row-meta tabular', `${(WidthM / 1000).toFixed(1)}×${(DepthM / 1000).toFixed(1)} km · ${R.stack.length} layers`)
                    ])
                ]);
                SelBtn.type = 'button';
                SelBtn.addEventListener('click', E =>
                {
                    const Multi = E.shiftKey || E.ctrlKey || E.metaKey;
                    const Next = new Set(this.selectedRegionIds);
                    if (Multi)
                    {
                        if (Next.has(R.id) && Next.size > 1) Next.delete(R.id);
                        else Next.add(R.id);
                    }
                    else { Next.clear(); Next.add(R.id); }
                    this.selectedEntity = { kind: 'region', id: R.id };
                    this._setRegionSelection(R.id, Array.from(Next));
                });

                const End = MakeEl('div', 'row-end-actions');
                const EyeBtn = MakeEl('button', 'row-mini-btn', ConstructGlyph(R.enabled ? 'Eye' : 'EyeOff'));
                EyeBtn.type = 'button';
                EyeBtn.title = R.enabled ? 'Hide terrain' : 'Show terrain';
                EyeBtn.addEventListener('click', E =>
                {
                    E.stopPropagation();
                    this.pushUndoSnapshot();
                    R.enabled = !R.enabled;
                    this.map2D.requestRedraw();
                    this.refreshChrome();
                });
                const FocBtn = MakeEl('button', 'row-mini-btn', ConstructGlyph('Focus'));
                FocBtn.type = 'button';
                FocBtn.title = 'Focus camera on terrain';
                FocBtn.addEventListener('click', E =>
                {
                    E.stopPropagation();
                    this.selectedEntity = { kind: 'region', id: R.id };
                    this._setRegionSelection(R.id, [R.id]);
                    this.view3D.frameRegion?.(R);
                });
                End.append(EyeBtn, FocBtn);
                Row.append(Twisty, SelBtn, End);
                TGroup.appendChild(Row);
                ShownCount++;

                // Nested layer rows
                if (!Collapsed && Flt !== 'terrains')
                {
                    for (const L of MatchingLayers)
                    {
                        const IsLyrSel = Ent.kind === 'layer' && Ent.id === L.id && this.activeRegionId === R.id;
                        const LRow = MakeEl('div', 'tree-row child-layer' + (IsLyrSel ? ' selected' : '') + (L.enabled ? '' : ' is-off') + (IsSimLayer(L) ? ' is-dotted' : ''));
                        LRow.style.setProperty('--row-accent', LayerColor(L));

                        const LSel = MakeEl('button', 'row-select', [
                            MakeEl('span', 'row-glyph', ConstructGlyph(LayerGlyph(L))),
                            MakeEl('span', 'row-copy', [
                                MakeEl('span', 'row-name', L.name || LayerTypeShort(L)),
                                MakeEl('span', 'row-meta', LayerTypeShort(L))
                            ])
                        ]);
                        LSel.type = 'button';
                        LSel.addEventListener('click', () =>
                        {
                            this.activeRegionId = R.id;
                            this.selectedRegionIds = new Set([R.id]);
                            this.map2D.activeRegionId = R.id;
                            this.view3D.activeRegionId = R.id;
                            this.activeLayerId = L.id;
                            if (L.type === 'spline') this.view3D.activeSplineLayerId = L.id;
                            this.selectedEntity = { kind: 'layer', id: L.id, regionId: R.id };
                            this.map2D.requestRedraw();
                            this.refreshChrome();
                            this.rebuildInspector();
                        });

                        const LEnd = MakeEl('div', 'row-end-actions');
                        const SoloBtn = MakeEl('button', 'row-mini-btn' + (L.solo ? ' solo-on' : ''), 'S');
                        SoloBtn.type = 'button';
                        SoloBtn.title = L.solo ? 'Disable solo' : 'Solo layer';
                        SoloBtn.addEventListener('click', E =>
                        {
                            E.stopPropagation();
                            this.pushUndoSnapshot();
                            const NextSolo = !L.solo;
                            for (const Other of R.stack) Other.solo = false;
                            L.solo = NextSolo;
                            EvaluateTerrainRegion(this.world, R, L.id);
                            R.meshDirty = true;
                            this.map2D.invalidateRegionPreview(R.id);
                            this.refreshChrome();
                        });
                        const LEye = MakeEl('button', 'row-mini-btn', ConstructGlyph(L.enabled ? 'Eye' : 'EyeOff'));
                        LEye.type = 'button';
                        LEye.title = L.enabled ? 'Hide layer' : 'Show layer';
                        LEye.addEventListener('click', E =>
                        {
                            E.stopPropagation();
                            this.pushUndoSnapshot();
                            L.enabled = !L.enabled;
                            EvaluateTerrainRegion(this.world, R, L.id);
                            R.meshDirty = true;
                            this.map2D.invalidateRegionPreview(R.id);
                            this.refreshChrome();
                        });
                        const LDel = MakeEl('button', 'row-mini-btn', ConstructGlyph('Trash'));
                        LDel.type = 'button';
                        LDel.title = 'Delete layer';
                        LDel.addEventListener('click', E =>
                        {
                            E.stopPropagation();
                            this.pushUndoSnapshot();
                            R.stack = R.stack.filter(X => X.id !== L.id);
                            if (this.activeLayerId === L.id) this.activeLayerId = R.stack[R.stack.length - 1]?.id || null;
                            if (this.selectedEntity.kind === 'layer' && this.selectedEntity.id === L.id)
                            {
                                this.selectedEntity = this.activeLayerId
                                    ? { kind: 'layer', id: this.activeLayerId, regionId: R.id }
                                    : { kind: 'region', id: R.id };
                            }
                            EvaluateTerrainRegion(this.world, R, this.activeLayerId);
                            R.meshDirty = true;
                            this.map2D.invalidateRegionPreview(R.id);
                            this.refreshChrome();
                            this.rebuildInspector();
                        });
                        LEnd.append(SoloBtn, LEye, LDel);
                        LRow.append(LSel, LEnd);
                        TGroup.appendChild(LRow);
                        ShownCount++;
                    }
                }
            }
            Outliner.appendChild(TGroup);
        }

        // 2D Mask Layers Group
        if (Flt === 'all' || Flt === 'masks')
        {
            const Masks = this.world.maskLayers.filter(M => MatchesQ(`${M.name} mask`));
            if (Masks.length > 0)
            {
                const MGroup = MakeEl('div', 'tree-group');
                MGroup.appendChild(MakeEl('div', 'tree-group-title', [
                    MakeEl('span', '', '2D Masks'),
                    MakeEl('span', 'group-count tabular', String(Masks.length))
                ]));
                for (const M of Masks)
                {
                    const IsMSel = Ent.kind === 'mask' && Ent.id === M.id;
                    const MRow = MakeEl('div', 'tree-row is-dotted' + (IsMSel ? ' selected' : '') + (M.visible ? '' : ' is-off'));
                    MRow.style.setProperty('--row-accent', M.color || '#c5a3ff');
                    const MSel = MakeEl('button', 'row-select', [
                        MakeEl('span', 'row-glyph', ConstructGlyph('Brush')),
                        MakeEl('span', 'row-copy', [
                            MakeEl('span', 'row-name', M.name),
                            MakeEl('span', 'row-meta tabular', `${M.tiles.size} tiles`)
                        ])
                    ]);
                    MSel.type = 'button';
                    MSel.addEventListener('click', () =>
                    {
                        this.map2D.activeMaskLayerId = M.id;
                        this._selectEntity({ kind: 'mask', id: M.id });
                    });
                    const MEnd = MakeEl('div', 'row-end-actions');
                    const MEye = MakeEl('button', 'row-mini-btn', ConstructGlyph(M.visible ? 'Eye' : 'EyeOff'));
                    MEye.type = 'button';
                    MEye.addEventListener('click', E =>
                    {
                        E.stopPropagation();
                        M.visible = !M.visible;
                        this.world.markRegionsDirtyInRect(-1e7, -1e7, 1e7, 1e7, null);
                        this._evaluateDirtyRegionsNow();
                        this.map2D.requestRedraw();
                        this.refreshChrome();
                    });
                    MEnd.appendChild(MEye);
                    MRow.append(MSel, MEnd);
                    MGroup.appendChild(MRow);
                    ShownCount++;
                }
                Outliner.appendChild(MGroup);
            }
        }

        // Update Outliner badge & footer
        const CountPill = document.getElementById('outliner-count-pill');
        if (CountPill) CountPill.textContent = String(TotalCount);
        const LeftFoot = document.getElementById('left-footer-label');
        if (LeftFoot) LeftFoot.textContent = `${ShownCount} shown`;
        const HidLbl = document.getElementById('outliner-hidden-label');
        if (HidLbl) HidLbl.textContent = HiddenCount > 0 ? `${HiddenCount} hidden` : '';

        // Sync right entity header, breadcrumb & telemetry popover stats
        this._syncEntityHeaderAndBreadcrumb();
        const TilesCount = this.world.totalAllocatedTiles();
        if (Reg)
        {
            const Floor = ((this.world.seaLevel ?? 0) - Reg.slabThickness).toFixed(1);
            const Peak = Math.round(Reg.runtime?.maxHeight ?? 0);
            const HudFloor = document.getElementById('hud-slab-floor');
            if (HudFloor) HudFloor.textContent = `Slab Floor: ${Floor} m`;
            const StMain = document.getElementById('status-main');
            if (StMain) StMain.textContent = this.selectedRegionIds.size > 1 ? `${Reg.name} (+${this.selectedRegionIds.size - 1} selected)` : Reg.name;
            const StSlab = document.getElementById('status-slab');
            if (StSlab) StSlab.textContent = `Thin SDF Base: ${Floor} m → +${Peak} m`;
        }
        const VisCount = this.view3D.getVisibleRegions().length;
        const HudScope = document.getElementById('hud-3d-scope');
        if (HudScope) HudScope.textContent = `${VisCount} terrain${VisCount === 1 ? '' : 's'} visible`;
        const StTiles = document.getElementById('status-tiles');
        if (StTiles) StTiles.textContent = `Sparse 2D Tiles: ${TilesCount} (${(this.world.totalAllocatedBytes() / 1024).toFixed(0)} KB)`;
    }

    /*======================================================================================================================================
                                   PROJECT ZERO SELECTED-ENTITY INSPECTOR & PAGE CAROUSEL
    ======================================================================================================================================*/
    _resolveSelectedEntity()
    {
        if (this.workspaceMode === 'rock2') return { kind: 'rock2', id: this.rock2?.inspectorPanel || 'outliner' };
        const Raw = this.selectedEntity || { kind: 'region', id: this.activeRegionId };
        if (Raw.kind === 'world') return { kind: 'world', id: 'world' };
        if (Raw.kind === 'mask')
        {
            const M = this.world.getMaskLayer(Raw.id);
            if (M) return { kind: 'mask', id: M.id, mask: M };
        }
        if (Raw.kind === 'layer')
        {
            const Reg = this.world.regions.find(R => R.id === (Raw.regionId || this.activeRegionId)) || this.getActiveRegion();
            const Lyr = Reg?.stack.find(L => L.id === Raw.id);
            if (Reg && Lyr) return { kind: 'layer', id: Lyr.id, region: Reg, layer: Lyr };
        }
        const Reg = this.world.regions.find(R => R.id === Raw.id) || this.getActiveRegion();
        if (Reg) return { kind: 'region', id: Reg.id, region: Reg };
        return { kind: 'world', id: 'world' };
    }

    _selectEntity(NextEntity, PageId = null)
    {
        this.selectedEntity = NextEntity;
        if (NextEntity.kind === 'region' && NextEntity.id)
        {
            this.activeRegionId = NextEntity.id;
            this.selectedRegionIds = new Set([NextEntity.id]);
            this.map2D.activeRegionId = NextEntity.id;
            this.view3D.activeRegionId = NextEntity.id;
        }
        else if (NextEntity.kind === 'layer' && NextEntity.id)
        {
            this.activeLayerId = NextEntity.id;
        }
        if (PageId)
        {
            this.entityPageByKey.set(`${NextEntity.kind}:${NextEntity.id || ''}`, PageId);
        }
        this.refreshChrome();
        this.rebuildInspector();
    }

    _syncEntityHeaderAndBreadcrumb()
    {
        const CrumbBar = document.getElementById('inspector-crumb-bar');
        const Sym = document.getElementById('object-symbol');
        const NameInp = document.getElementById('object-name');
        const TypeEl = document.getElementById('object-type');
        const EnChk = document.getElementById('object-enabled');
        const NotesWrap = document.getElementById('pz-notes-wrap');
        const NotesBtn = document.getElementById('pz-notes-btn');
        const NotesArea = document.getElementById('pz-notes-area');

        const SetCrumbs = Items =>
        {
            if (!CrumbBar) return;
            CrumbBar.innerHTML = '';
            Items.forEach((It, Idx) =>
            {
                if (Idx > 0) CrumbBar.appendChild(MakeEl('span', 'sep', '/'));
                if (Idx === Items.length - 1 || !It.onClick)
                {
                    const Sp = MakeEl('span', 'cur', It.label);
                    if (Idx === Items.length - 1) Sp.id = 'inspector-crumb';
                    CrumbBar.appendChild(Sp);
                }
                else
                {
                    const B = MakeEl('button', '', It.label);
                    B.type = 'button';
                    B.addEventListener('click', It.onClick);
                    CrumbBar.appendChild(B);
                }
            });
        };

        const SyncNotes = Target =>
        {
            if (!NotesWrap || !NotesBtn || !NotesArea) return;
            if (!Target) { NotesWrap.style.display = 'none'; return; }
            NotesWrap.style.display = '';
            const HasNotes = !!(Target.notes && Target.notes.trim().length > 0);
            NotesBtn.style.display = HasNotes ? 'none' : '';
            NotesArea.classList.toggle('open', HasNotes);
            if (document.activeElement !== NotesArea) NotesArea.value = Target.notes || '';
        };

        if (this.workspaceMode === 'rock2')
        {
            const Mode = this.rock2?.inspectorPanel || 'outliner';
            const Label = Mode === 'weathering' ? 'Weathering' : (Mode === 'simulation' ? 'Simulation' : 'Geometry');
            SetCrumbs([{ label: 'Rock 2.0' }, { label: Label }]);
            SyncNotes(null);
            return;
        }

        const Ent = this._resolveSelectedEntity();
        if (Ent.kind === 'world')
        {
            SetCrumbs([{ label: 'World Scene' }]);
            if (Sym) { Sym.innerHTML = ''; Sym.appendChild(ConstructGlyph('Planet')); }
            if (NameInp) { NameInp.readOnly = true; NameInp.value = 'World Scene'; }
            if (TypeEl) TypeEl.textContent = `${this.world.regions.length} terrains · Global Settings`;
            if (EnChk) { EnChk.checked = true; EnChk.disabled = true; }
            SyncNotes(this.world);
        }
        else if (Ent.kind === 'region')
        {
            const R = Ent.region;
            SetCrumbs([
                { label: 'World', onClick: () => this._selectEntity({ kind: 'world', id: 'world' }) },
                { label: R.name }
            ]);
            if (Sym) { Sym.innerHTML = ''; Sym.appendChild(ConstructGlyph('Mountain')); }
            if (NameInp) { NameInp.readOnly = false; if (document.activeElement !== NameInp) NameInp.value = R.name; }
            if (TypeEl) TypeEl.textContent = `Terrain Region · ${R.stack.length} layers`;
            if (EnChk) { EnChk.disabled = false; EnChk.checked = !!R.enabled; }
            SyncNotes(R);
        }
        else if (Ent.kind === 'layer')
        {
            const R = Ent.region;
            const L = Ent.layer;
            const IsSim = L.type === 'stratigraphic-beds' || L.type === 'rock-placement' || String(L.type || '').startsWith('sim-');
            SetCrumbs([
                { label: 'World', onClick: () => this._selectEntity({ kind: 'world', id: 'world' }) },
                { label: R.name, onClick: () => this._selectEntity({ kind: 'region', id: R.id }) },
                { label: L.name || L.type }
            ]);
            if (Sym) { Sym.innerHTML = ''; Sym.appendChild(ConstructGlyph(L.type === 'spline' ? 'Spline' : (IsSim ? 'Activity' : 'Layers'))); }
            if (NameInp) { NameInp.readOnly = false; if (document.activeElement !== NameInp) NameInp.value = L.name || L.type; }
            if (TypeEl) TypeEl.textContent = `${L.type === 'landform_primitive' ? 'Landform Layer' : (L.type === 'spline' ? '3D Spline Layer' : (IsSim ? 'Simulation Layer' : 'Procedural Layer'))}`;
            if (EnChk) { EnChk.disabled = false; EnChk.checked = !!L.enabled; }
            SyncNotes(L);
        }
        else if (Ent.kind === 'mask')
        {
            const M = Ent.mask;
            SetCrumbs([
                { label: 'World', onClick: () => this._selectEntity({ kind: 'world', id: 'world' }) },
                { label: M.name }
            ]);
            if (Sym) { Sym.innerHTML = ''; Sym.appendChild(ConstructGlyph('Brush')); }
            if (NameInp) { NameInp.readOnly = false; if (document.activeElement !== NameInp) NameInp.value = M.name; }
            if (TypeEl) TypeEl.textContent = `2D Mask · ${M.tiles.size} sparse tiles`;
            if (EnChk) { EnChk.disabled = false; EnChk.checked = !!M.visible; }
            SyncNotes(M);
        }
    }

    rebuildInspector()
    {
        const Content = document.getElementById('InspectorContent');
        const CarouselMount = document.getElementById('inspector-carousel');
        if (!Content) return;
        Content.innerHTML = '';
        if (CarouselMount) CarouselMount.innerHTML = '';
        this._activeKnotYSlider = null;
        this._syncEntityHeaderAndBreadcrumb();

        if (this.workspaceMode === 'rock2')
        {
            const R2Pages = [
                { id: 'outliner', label: 'Geometry' },
                { id: 'weathering', label: 'Weather' },
                { id: 'simulation', label: 'Sim' }
            ];
            if (CarouselMount)
            {
                CarouselMount.appendChild(MakePageCarousel(R2Pages, this.rock2?.inspectorPanel || 'outliner', Pid =>
                {
                    if (typeof this._setRock2InspectorPanel === 'function') this._setRock2InspectorPanel(Pid);
                    else
                    {
                        this.rock2.inspectorPanel = Pid;
                        this.refreshChrome();
                        this.rebuildInspector();
                    }
                }));
            }
            this._buildRock2InspectorTab(Content);
            return;
        }

        const Ent = this._resolveSelectedEntity();
        const Key = `${Ent.kind}:${Ent.id || ''}`;
        let Pages = [];
        if (Ent.kind === 'world')
        {
            Pages = [
                { id: 'scene', label: 'Scene' },
                { id: 'render', label: 'Render' },
                { id: 'export', label: 'Export' }
            ];
        }
        else if (Ent.kind === 'region')
        {
            Pages = [
                { id: 'bounds', label: 'Bounds' },
                { id: 'sim', label: 'Sim' },
                { id: 'slab', label: 'Slab' },
                { id: 'texturing', label: 'Texture' },
                { id: 'export', label: 'Export' }
            ];
        }
        else if (Ent.kind === 'layer')
        {
            const L = Ent.layer;
            const IsSim = L.type === 'stratigraphic-beds' || L.type === 'rock-placement' || String(L.type || '').startsWith('sim-');
            if (L.type === 'spline') Pages = [{ id: 'spline', label: 'Path' }, { id: 'form', label: 'Falloff' }];
            else if (IsSim) Pages = [{ id: 'form', label: 'Layer' }, { id: 'sim', label: 'Region Sim' }];
            else Pages = [{ id: 'form', label: 'Form' }];
        }
        else if (Ent.kind === 'mask')
        {
            Pages = [{ id: 'mask', label: 'Mask' }];
        }

        let ActivePage = this.entityPageByKey.get(Key);
        if (!Pages.some(P => P.id === ActivePage)) ActivePage = Pages[0]?.id;
        this.entityPageByKey.set(Key, ActivePage);
        this.inspectorTab = ActivePage;

        if (CarouselMount && Pages.length > 0)
        {
            CarouselMount.appendChild(MakePageCarousel(Pages, ActivePage, Pid =>
            {
                this.entityPageByKey.set(Key, Pid);
                this.rebuildInspector();
            }));
        }

        if (Ent.kind === 'world')
        {
            this._buildWorldInspectorPage(Content, ActivePage);
        }
        else if (Ent.kind === 'region')
        {
            const R = Ent.region;
            if (ActivePage === 'bounds') this._buildRegionBoundsPage(Content, R);
            else if (ActivePage === 'sim')
            {
                const GpuSim = this.view3D?.getRegionSimEngine(R.id);
                const Steps = GpuSim?.stepCount || 0;
                const LastBaked = this._simLastBakedStep.get(R.id) || 0;
                Content.appendChild(MakeF76BakeCard({
                    title: 'GPU Erosion Bake',
                    resolutionText: `${this.gpuSim.resolution} × ${this.gpuSim.resolution}`,
                    isBaked: Steps > 0 && LastBaked === Steps,
                    detailText: Steps > 0 ? `${Steps} GPU steps accumulated` : 'Not baked · live GPU simulation',
                    onBake: () =>
                    {
                        document.getElementById('sim-bake-mesh-btn')?.click();
                        const CurSim = this.view3D?.getRegionSimEngine(R.id);
                        if (CurSim) this._simLastBakedStep.set(R.id, CurSim.stepCount || 0);
                        this.rebuildInspector();
                    },
                    onReset: () =>
                    {
                        this._simLastBakedStep.delete(R.id);
                        this.rebuildInspector();
                    }
                }));
                this._buildSimulationTab(Content, R);
            }
            else if (ActivePage === 'slab') this._buildThinSlabInspectorTab(Content, R);
            else if (ActivePage === 'texturing') this._buildTexturingTab(Content, R);
            else if (ActivePage === 'export') this._buildStageAndExportTab(Content, R);
        }
        else if (Ent.kind === 'layer')
        {
            const R = Ent.region;
            this.activeLayerId = Ent.layer.id;
            if (ActivePage === 'spline') this._buildSplineInspectorTab(Content, R);
            else if (ActivePage === 'sim') this._buildSimulationTab(Content, R);
            else this._buildLayersAndFalloffTab(Content, R);
        }
        else if (Ent.kind === 'mask')
        {
            this._buildMaskInspectorPage(Content, Ent.mask);
        }
    }

    _buildWorldInspectorPage(Content, Page)
    {
        if (Page === 'scene')
        {
            const EnvGroup = MakePropertyGroup('Atmosphere & Ocean', 'Planet', 'WORLD', true);
            EnvGroup.Body.appendChild(MakeSelectRow('Sky Preset', [
                ['Obsidian Studio', '0'],
                ['Coastal Dusk', '1'],
                ['Soft Daylight', '2']
            ], String(this.view3D.atmosphereMode ?? 0), Val =>
            {
                this.view3D.atmosphereMode = Number(Val);
                const Sel = document.getElementById('dock-atmos-select');
                if (Sel) Sel.value = Val;
            }));
            EnvGroup.Body.appendChild(MakeSliderPillRow('Exposure', 0.35, 1.65, 0.02, this.view3D.exposure ?? 0.94, 2, '', V =>
            {
                this.view3D.exposure = V;
                if (this.rock2View) this.rock2View.exposure = V;
                const Rng = document.getElementById('dock-exposure-range');
                if (Rng) Rng.value = String(V);
                const Lbl = document.getElementById('dock-exposure-val');
                if (Lbl) Lbl.textContent = V.toFixed(2);
            }));
            EnvGroup.Body.appendChild(MakeSliderPillRow('Sea Level', -120, 120, 1, this.world.seaLevel ?? 0, 0, 'm', V =>
            {
                this.world.seaLevel = V;
                this.map2D.requestRedraw();
            }));
            const NavCard = MakeEl('div', 'pz-card');
            NavCard.append(
                MakeChevronRow('Water', 'Ocean Surface', 'Toggle global water plane', this.world.oceanVisible !== false ? 'On' : 'Off', () => document.getElementById('toggle-ocean-btn')?.click()),
                MakeChevronRow('Folder', 'Content Browser', 'Browse landscapes, landforms & strata', 'Ctrl+Space', () => this._openContentBrowser('all'))
            );
            Content.append(EnvGroup.Group, NavCard);
        }
        else if (Page === 'render')
        {
            const RenGroup = MakePropertyGroup('Render Engine', 'Sliders', this.view3D.renderMode === 'fidelity5079' ? '5079' : 'SDF', true);
            RenGroup.Body.appendChild(MakeSelectRow('Renderer', [
                ['5079 Fidelity GPU', 'fidelity5079'],
                ['Pure-SDF Raymarch', 'sdf-raymarch']
            ], this.view3D.renderMode || 'fidelity5079', Val =>
            {
                const Sel = document.getElementById('render-mode-select');
                if (Sel) { Sel.value = Val; Sel.dispatchEvent(new Event('change')); }
                else { this.view3D.renderMode = Val; }
                this.refreshChrome();
                this.rebuildInspector();
            }));
            RenGroup.Body.appendChild(MakeSelectRow('Visible Scope', [
                ['All Enabled Terrains', 'all'],
                ['Selected Terrains', 'selected'],
                ['Solo Active Terrain', 'solo']
            ], this.view3D.viewScope || 'all', Val =>
            {
                this.view3D.viewScope = Val;
                const Sel = document.getElementById('scope-select');
                if (Sel) Sel.value = Val;
                this.refreshChrome();
            }));
            Content.appendChild(RenGroup.Group);
        }
        else if (Page === 'export')
        {
            const R = this.getActiveRegion();
            if (R) this._buildStageAndExportTab(Content, R);
        }
    }

    _buildRegionBoundsPage(Content, Region)
    {
        const PeakM = Math.round(Region.runtime?.maxHeight ?? 0);
        const AreaKm = (Region.runtime?.landAreaKm2 ?? 0).toFixed(2);
        const Summary = MakeEl('div', 'pz-card pz-card-pad', [
            MakeEl('div', 'pz-metrics-row', [
                MakeEl('div', 'pz-metric-tile', [MakeEl('span', '', 'Peak'), MakeEl('strong', 'tabular', `+${PeakM} m`)]),
                MakeEl('div', 'pz-metric-tile', [MakeEl('span', '', 'Area'), MakeEl('strong', 'tabular', `${AreaKm} km²`)]),
                MakeEl('div', 'pz-metric-tile', [MakeEl('span', '', 'Layers'), MakeEl('strong', 'tabular', String(Region.stack.length))])
            ])
        ]);

        const B = Region.bounds;
        const W = Number.isFinite(B.width) ? B.width : ((B.maxX ?? 500) - (B.minX ?? -500));
        const D = Number.isFinite(B.depth) ? B.depth : ((B.maxZ ?? 500) - (B.minZ ?? -500));
        const Cx = (Number.isFinite(B.x) ? B.x : (B.minX ?? -500)) + W * 0.5;
        const Cz = (Number.isFinite(B.z) ? B.z : (B.minZ ?? -500)) + D * 0.5;
        const CommitBounds = (nCx, nCz, nW, nD) =>
        {
            const cW = Math.max(80, nW);
            const cD = Math.max(80, nD);
            this.pushUndoSnapshot();
            Region.bounds = { x: nCx - cW * 0.5, z: nCz - cD * 0.5, width: cW, depth: cD };
            Region.dirty = true;
            Region.meshDirty = true;
            this._evaluateDirtyRegionsNow();
            this.map2D.invalidateRegionPreview(Region.id);
            this.refreshChrome();
        };

        const XformCard = MakeEl('div', 'pz-card pz-card-pad', [
            MakeTransformTable('Center', [
                { axis: 'X', value: Cx, unit: 'm', step: 50, onChange: V => CommitBounds(V, Cz, W, D) },
                { axis: 'Z', value: Cz, unit: 'm', step: 50, onChange: V => CommitBounds(Cx, V, W, D) }
            ]),
            MakeTransformTable('Size', [
                { axis: 'W', value: W, unit: 'm', step: 100, onChange: V => CommitBounds(Cx, Cz, V, D) },
                { axis: 'D', value: D, unit: 'm', step: 100, onChange: V => CommitBounds(Cx, Cz, W, V) }
            ])
        ]);

        const FitBtn = MakeEl('button', 'pz-btn pz-btn-ghost', 'Fit Bounds to Painted Mask');
        FitBtn.type = 'button';
        FitBtn.addEventListener('click', () => document.getElementById('dock-fit-mask-btn')?.click());
        XformCard.appendChild(FitBtn);

        const NavCard = MakeEl('div', 'pz-card');
        NavCard.append(
            MakeChevronRow('Activity', 'GPU Simulation', 'Erosion, climate & strata', `${this.gpuSim.resolution}px`, () => this._selectEntity({ kind: 'region', id: Region.id }, 'sim')),
            MakeChevronRow('Layers', 'Thin-Slab SDF', 'Wafer depth & coastline', `-${Region.slabThickness.toFixed(1)} m`, () => this._selectEntity({ kind: 'region', id: Region.id }, 'slab')),
            MakeChevronRow('Palette', 'Texturing & Data Maps', 'SatMaps, stamps & export', '', () => this._selectEntity({ kind: 'region', id: Region.id }, 'texturing')),
            MakeChevronRow('Download', 'Export Mesh', 'OBJ & binary STL', '', () => this._selectEntity({ kind: 'region', id: Region.id }, 'export')),
            MakeChevronRow('Folder', 'Add from Content Browser', 'Landforms, strata & presets', '', () => this._openContentBrowser('landforms'))
        );

        Content.append(Summary, XformCard, NavCard);
    }

    _buildMaskInspectorPage(Content, Mask)
    {
        const Group = MakePropertyGroup('2D Mask Brush', 'Brush', `${Mask.tiles.size} TILES`, true);
        const Tools = MakeEl('div', 'pz-pop-toggles');
        for (const [Id, Label] of [['brush', 'Paint Land'], ['erase', 'Erase Bay'], ['polygon', 'Polygon'], ['bounds', 'Draw Bounds']])
        {
            const B = MakeEl('button', 'pz-pop-toggle' + (this.map2D.tool === Id ? ' active' : ''), Label);
            B.type = 'button';
            B.addEventListener('click', () =>
            {
                if (this.workspaceMode === '3d') this.setWorkspaceMode('split');
                this.map2D.activeMaskLayerId = Mask.id;
                this.select2DTool(Id);
                this.rebuildInspector();
            });
            Tools.appendChild(B);
        }
        Group.Body.appendChild(Tools);
        Group.Body.appendChild(MakeSliderPillRow('Brush Radius', 20, 600, 5, this.map2D.brushRadiusM ?? 120, 0, 'm', V =>
        {
            this.map2D.brushRadiusM = V;
            const Rng = document.getElementById('dock-radius-range');
            if (Rng) Rng.value = String(V);
            const Lbl = document.getElementById('dock-radius-val');
            if (Lbl) Lbl.textContent = `${Math.round(V)} m`;
        }));
        Content.appendChild(Group.Group);
    }

    /*======================================================================================================================================
                       PROJECT ZERO CHROME, POPOVERS, SPAWN MENU, TIMELINE SCRUBBER & CONTENT BROWSER
    ======================================================================================================================================*/
    _bindProjectZeroChrome()
    {
        // Generic click-to-toggle popovers (`data-popover="id"`)
        this._closeAllPopovers = () =>
        {
            let Closed = false;
            for (const Pop of document.querySelectorAll('.pz-popover.open'))
            {
                Pop.classList.remove('open');
                Closed = true;
            }
            return Closed;
        };

        document.addEventListener('click', E =>
        {
            const Trigger = E.target.closest?.('[data-popover]');
            if (Trigger)
            {
                E.stopPropagation();
                const TargetId = Trigger.getAttribute('data-popover');
                const Pop = document.getElementById(TargetId);
                if (!Pop) return;
                const WasOpen = Pop.classList.contains('open');
                this._closeAllPopovers();
                if (!WasOpen)
                {
                    if (TargetId === 'spawn-popover') this._buildSpawnPopover();
                    Pop.classList.add('open');
                }
                return;
            }
            if (!E.target.closest?.('.pz-popover')) this._closeAllPopovers();
        });

        // Collapse left Outliner button
        document.getElementById('toggle-left-btn')?.addEventListener('click', () =>
        {
            document.getElementById('studio-workspace')?.classList.toggle('left-collapsed');
            requestAnimationFrame(() => this.map2D.requestRedraw());
        });

        // Export STL from File popover
        document.getElementById('export-stl-menu-btn')?.addEventListener('click', () =>
        {
            this._closeAllPopovers();
            this._exportStl();
        });

        // Entity notes pill + textarea
        const NotesBtn = document.getElementById('pz-notes-btn');
        const NotesArea = document.getElementById('pz-notes-area');
        NotesBtn?.addEventListener('click', () =>
        {
            NotesBtn.style.display = 'none';
            NotesArea?.classList.add('open');
            NotesArea?.focus();
        });
        NotesArea?.addEventListener('input', () =>
        {
            const Ent = this._resolveSelectedEntity();
            const Target = Ent.kind === 'world' ? this.world : (Ent.kind === 'region' ? Ent.region : (Ent.kind === 'layer' ? Ent.layer : Ent.mask));
            if (Target) Target.notes = NotesArea.value;
        });

        // Top notch Quick Controls modal
        const Notch = document.getElementById('notch-overlay');
        document.getElementById('pz-notch-btn')?.addEventListener('click', () => { this._closeAllPopovers(); Notch?.classList.toggle('open'); });
        document.getElementById('close-notch-btn')?.addEventListener('click', () => Notch?.classList.remove('open'));
        Notch?.addEventListener('click', E => { if (E.target === Notch) Notch.classList.remove('open'); });

        const BtnDark = document.getElementById('pz-theme-dark');
        const BtnOled = document.getElementById('pz-theme-oled');
        BtnDark?.addEventListener('click', () => { document.body.classList.remove('pz-oled'); BtnDark.classList.add('active'); BtnOled?.classList.remove('active'); });
        BtnOled?.addEventListener('click', () => { document.body.classList.add('pz-oled'); BtnOled.classList.add('active'); BtnDark?.classList.remove('active'); });
        document.getElementById('pz-toggle-fps')?.addEventListener('click', E =>
        {
            const Hidden = document.body.classList.toggle('pz-hide-fps');
            E.currentTarget.classList.toggle('active', !Hidden);
        });
        document.getElementById('pz-open-cb-shortcut')?.addEventListener('click', () =>
        {
            Notch?.classList.remove('open');
            this._openContentBrowser(this.workspaceMode === 'rock2' ? 'rock-stacks' : 'all');
        });

        // Content Browser overlay bindings
        const Cb = document.getElementById('content-browser-overlay');
        document.getElementById('open-content-btn')?.addEventListener('click', () =>
        {
            this._closeAllPopovers();
            this._openContentBrowser(this.workspaceMode === 'rock2' ? 'rock-stacks' : 'all');
        });
        document.getElementById('close-content-btn')?.addEventListener('click', () => this._closeContentBrowser());
        Cb?.addEventListener('click', E => { if (E.target === Cb) this._closeContentBrowser(); });
        document.getElementById('cb-search-input')?.addEventListener('input', E =>
        {
            this._contentBrowser.search = E.target.value.trim().toLowerCase();
            this._renderContentBrowser();
        });
        document.getElementById('cb-view-grid')?.addEventListener('click', () => { this._contentBrowser.view = 'grid'; this._renderContentBrowser(); });
        document.getElementById('cb-view-list')?.addEventListener('click', () => { this._contentBrowser.view = 'list'; this._renderContentBrowser(); });
        document.getElementById('cb-apply-btn')?.addEventListener('click', () => this._applySelectedContentBrowserItem(false));
        document.getElementById('cb-add-btn')?.addEventListener('click', () => this._applySelectedContentBrowserItem(true));

        // Single bottom simulation timeline scrubber
        const Tl = document.getElementById('sim-timeline-range');
        if (Tl)
        {
            Tl.addEventListener('input', () =>
            {
                const Frac = parseFloat(Tl.value) / 1000;
                Tl.style.setProperty('--tl-fill', `${(Frac * 100).toFixed(1)}%`);
            });
            Tl.addEventListener('change', () =>
            {
                const Frac = parseFloat(Tl.value) / 1000;
                if (this.workspaceMode === 'rock2')
                {
                    if (Frac <= 0.005)
                    {
                        this.rock2?.simulator?.reset?.();
                        this.rock2View?.syncSimulatorGpuVolume?.(this.rock2.simulator);
                    }
                    this._refreshGpuSimUi();
                    return;
                }
                if (Frac <= 0.005)
                {
                    document.getElementById('sim-reset-btn')?.click();
                    this._refreshGpuSimUi();
                    return;
                }
                const Targets = this._simTargetRegions();
                const StepsPerYr = Math.max(1, this.gpuSim.stepsPerYear || 240);
                const TotalSteps = StepsPerYr * Math.max(1, this.gpuSim.yearsToSimulate || 20);
                const Desired = Math.round(Frac * TotalSteps);
                for (const R of Targets)
                {
                    const Sim = this._ensureRegionGpuSim(R, true, { previewOnly: false });
                    if (!Sim) continue;
                    const Delta = Desired - (Sim.stepCount || 0);
                    if (Delta > 0)
                    {
                        const Capped = Math.min(Delta, 128);
                        SyncGpuEngineFromRegionStack(R, Sim, this.gpuSim);
                        const Was = Sim.playing;
                        Sim.playing = true;
                        Sim.step(Capped, { forceSyncTelemetry: R === Targets[0] });
                        Sim.playing = Was;
                    }
                }
                this._refreshGpuSimUi();
            });
        }

        // Draggable left / right panel resize grips
        const BindGrip = (GripId, VarName, MinW, MaxW, IsRight) =>
        {
            const Grip = document.getElementById(GripId);
            if (!Grip) return;
            Grip.addEventListener('pointerdown', E =>
            {
                E.preventDefault();
                Grip.setPointerCapture(E.pointerId);
                const Move = Ev =>
                {
                    const W = IsRight ? (window.innerWidth - Ev.clientX - 8) : (Ev.clientX - 8);
                    document.documentElement.style.setProperty(VarName, `${Math.round(Math.max(MinW, Math.min(MaxW, W)))}px`);
                    this.map2D.requestRedraw();
                };
                const Up = () =>
                {
                    window.removeEventListener('pointermove', Move);
                    window.removeEventListener('pointerup', Up);
                };
                window.addEventListener('pointermove', Move);
                window.addEventListener('pointerup', Up);
            });
        };
        BindGrip('resize-left-grip', '--pz-left-w', 220, 420, false);
        BindGrip('resize-right-grip', '--pz-right-w', 260, 460, true);
    }

    _syncBrushChipVisibility()
    {
        const Chip = document.getElementById('pz-brush-chip');
        if (!Chip) return;
        const ToggleBtn = document.getElementById('pz-ts-toggle');
        if (ToggleBtn && !ToggleBtn._pzBound)
        {
            ToggleBtn._pzBound = true;
            ToggleBtn.addEventListener('click', () =>
            {
                this._toolSettingsCollapsed = !this._toolSettingsCollapsed;
                Chip.classList.toggle('collapsed', !!this._toolSettingsCollapsed);
            });
        }
        Chip.classList.toggle('collapsed', !!this._toolSettingsCollapsed);

        const IsRock2Sculpt = this.workspaceMode === 'rock2' && this.rock2View?.gizmoToolMode === 'sculpt';
        const Brush2D = ['brush', 'erase', 'smooth', 'polygon'].includes(this.map2D?.tool);
        const Brush3D = ['raise', 'lower', 'smooth', 'flatten', 'pinch', 'overhang', 'cave', 'restore'].includes(this.view3D?.tool3D);
        const Sim3D = ['sim-cloudburst', 'sim-raise', 'sim-carve'].includes(this.view3D?.tool3D);

        let Context = null;
        if (IsRock2Sculpt) Context = 'rock2';
        else if (this.workspaceMode === '2d' && Brush2D) Context = '2d';
        else if (this.workspaceMode === '3d' && (Brush3D || Sim3D)) Context = Sim3D ? 'sim3d' : '3d';
        else if (this.workspaceMode === 'split')
        {
            if (Brush3D || Sim3D) Context = Sim3D ? 'sim3d' : '3d';
            else if (Brush2D) Context = '2d';
        }

        Chip.classList.toggle('visible', !!Context);
        if (!Context) return;
        this._renderActiveToolSettings(Context);
    }

    _renderActiveToolSettings(Context)
    {
        const Host = document.getElementById('pz-ts-dynamic');
        const TitleEl = document.getElementById('pz-ts-title');
        const GlyphEl = document.getElementById('pz-ts-glyph');
        const BadgeEl = document.getElementById('dock-radius-val');
        const FootEl = document.getElementById('pz-ts-foot');
        const LegacyRange = document.getElementById('dock-radius-range');
        if (!Host) return;
        Host.innerHTML = '';

        const SetHeader = (Title, GlyphName, BadgeText, HintHtml) =>
        {
            if (TitleEl) TitleEl.textContent = Title;
            if (GlyphEl) { GlyphEl.innerHTML = ''; GlyphEl.appendChild(ConstructGlyph(GlyphName || 'Brush')); }
            if (BadgeEl) BadgeEl.textContent = BadgeText;
            if (FootEl) FootEl.innerHTML = `<span class="pz-ts-hint">${HintHtml}</span>`;
        };

        if (Context === '3d')
        {
            const Tool = this.view3D.tool3D;
            const Labels = {
                raise: ['Raise Brush', 'ArrowUp'],
                lower: ['Carve Brush', 'ArrowDown'],
                smooth: ['Smooth Brush', 'Sliders'],
                flatten: ['Flatten Brush', 'Layers'],
                pinch: ['Pinch Brush', 'Pin'],
                overhang: ['Overhang SDF', 'Arch'],
                cave: ['Cave Tunnel SDF', 'Eraser'],
                restore: ['Restore Base', 'Reset']
            };
            const [Lbl, Gl] = Labels[Tool] || ['3D Sculpt', 'Brush'];
            const CurR = Math.round(this.view3D.sculptRadiusM ?? 110);
            const CurS = Clamp(this.view3D.sculptStrength ?? 0.62, 0.04, 1.0);
            SetHeader(Lbl, Gl, `${CurR} m`, '<kbd>[</kbd><kbd>]</kbd> Size · <kbd>Shift</kbd> Smooth · <kbd>Alt</kbd> Invert');
            if (LegacyRange) LegacyRange.value = String(CurR);

            Host.appendChild(MakeEl('div', 'pz-ts-label', 'Brush'));
            const Grid = MakeEl('div', 'pz-ts-grid');
            const Specs = [
                ['raise', 'Raise'], ['lower', 'Carve'], ['smooth', 'Smooth'], ['flatten', 'Flatten'],
                ['overhang', 'Arch'], ['cave', 'Cave'], ['restore', 'Restore']
            ];
            for (const [Id, Name] of Specs)
            {
                const B = MakeEl('button', 'pz-ts-pill' + (Tool === Id ? ' active' : ''), Name);
                B.type = 'button';
                B.addEventListener('click', () => this.select3DTool(Id));
                Grid.appendChild(B);
            }
            Host.appendChild(Grid);

            Host.appendChild(MakeSliderPillRow('Radius', 10, 600, 5, CurR, 0, 'm', V =>
            {
                this.view3D.sculptRadiusM = V;
                this.map2D.brushRadiusM = V;
                if (BadgeEl) BadgeEl.textContent = `${Math.round(V)} m`;
                if (LegacyRange) LegacyRange.value = String(V);
            }));
            Host.appendChild(MakeSliderPillRow('Strength', 4, 100, 1, Math.round(CurS * 100), 0, '%', V =>
            {
                this.view3D.sculptStrength = V / 100;
            }));

            const Acts = MakeEl('div', 'pz-ts-actions');
            const UndoBtn = MakeEl('button', 'pz-ts-pill', 'Undo');
            UndoBtn.type = 'button';
            UndoBtn.addEventListener('click', () => document.getElementById('undo-btn')?.click());
            const DoneBtn = MakeEl('button', 'pz-ts-pill', 'Done');
            DoneBtn.type = 'button';
            DoneBtn.addEventListener('click', () => this.select3DTool('navigate'));
            Acts.append(UndoBtn, DoneBtn);
            Host.appendChild(Acts);
            return;
        }

        if (Context === 'sim3d')
        {
            const Tool = this.view3D.tool3D;
            const CurR = Math.round(this.view3D.sculptRadiusM ?? 110);
            const CurS = Clamp(this.view3D.sculptStrength ?? 0.62, 0.04, 1.0);
            SetHeader('Live Sim Brush', 'Droplet', `${CurR} m`, 'Drag on terrain to emit live particles');
            const Grid = MakeEl('div', 'pz-ts-grid cols-3');
            for (const [Id, Name] of [['sim-cloudburst', 'Rain'], ['sim-raise', 'Raise'], ['sim-carve', 'Carve']])
            {
                const B = MakeEl('button', 'pz-ts-pill' + (Tool === Id ? ' active' : ''), Name);
                B.type = 'button';
                B.addEventListener('click', () => this.select3DTool(Id));
                Grid.appendChild(B);
            }
            Host.appendChild(Grid);
            Host.appendChild(MakeSliderPillRow('Radius', 15, 450, 5, CurR, 0, 'm', V =>
            {
                this.view3D.sculptRadiusM = V;
                if (BadgeEl) BadgeEl.textContent = `${Math.round(V)} m`;
            }));
            Host.appendChild(MakeSliderPillRow('Intensity', 5, 100, 1, Math.round(CurS * 100), 0, '%', V =>
            {
                this.view3D.sculptStrength = V / 100;
            }));
            return;
        }

        if (Context === '2d')
        {
            const Tool = this.map2D.tool;
            const Names = { brush: ['Landmass Brush', 'Brush'], erase: ['Erase Coast', 'Eraser'], smooth: ['Smooth Coast', 'Sliders'], polygon: ['Polygon Mass', 'Polygon'] };
            const [Lbl, Gl] = Names[Tool] || ['2D Mask Tool', 'Brush'];
            const CurR = Math.round(this.map2D.brushRadiusM ?? 145);
            SetHeader(Lbl, Gl, `${CurR} m`, Tool === 'polygon' ? 'Click points · Double-click to fill' : '<kbd>[</kbd><kbd>]</kbd> Size · Drag to paint');
            if (LegacyRange) LegacyRange.value = String(CurR);

            const Grid = MakeEl('div', 'pz-ts-grid cols-3');
            for (const [Id, Name] of [['brush', 'Paint'], ['erase', 'Erase'], ['polygon', 'Polygon']])
            {
                const B = MakeEl('button', 'pz-ts-pill' + (Tool === Id ? ' active' : ''), Name);
                B.type = 'button';
                B.addEventListener('click', () => this.select2DTool(Id));
                Grid.appendChild(B);
            }
            Host.appendChild(Grid);
            if (Tool !== 'polygon')
            {
                Host.appendChild(MakeSliderPillRow('Radius', 20, 600, 5, CurR, 0, 'm', V =>
                {
                    this.map2D.brushRadiusM = V;
                    this.view3D.sculptRadiusM = V;
                    if (BadgeEl) BadgeEl.textContent = `${Math.round(V)} m`;
                    if (LegacyRange) LegacyRange.value = String(V);
                }));
                Host.appendChild(MakeSliderPillRow('Strength', 10, 100, 1, Math.round((this.map2D.brushStrength ?? 1.0) * 100), 0, '%', V =>
                {
                    this.map2D.brushStrength = V / 100;
                }));
            }
            Host.appendChild(MakeSliderPillRow('Coast Rough', 0, 100, 1, Math.round((this.map2D.coastRoughness ?? 0.28) * 100), 0, '%', V =>
            {
                this.map2D.coastRoughness = V / 100;
            }));
            const Acts = MakeEl('div', 'pz-ts-actions');
            const GridBtn = MakeEl('button', 'pz-ts-pill' + (this.map2D.showGrid ? ' active' : ''), 'Grid');
            GridBtn.type = 'button';
            GridBtn.addEventListener('click', () =>
            {
                this.map2D.showGrid = !this.map2D.showGrid;
                this.map2D.requestRedraw();
                this._syncBrushChipVisibility();
            });
            const DoneBtn = MakeEl('button', 'pz-ts-pill', 'Done');
            DoneBtn.type = 'button';
            DoneBtn.addEventListener('click', () => this.select2DTool('select'));
            Acts.append(GridBtn, DoneBtn);
            Host.appendChild(Acts);
            return;
        }

        if (Context === 'rock2')
        {
            const SL = this._getActiveRock2SculptLayerForPaint();
            const P = SL?.params || { brushOp: 'add', brushPolarity: 'add', brushRadius: 0.78, brushStrength: 0.58, brushHardness: 0.50, strokeSpacing: 0.28, symmetryMode: 'none' };
            const Op = P.brushOp || 'add';
            const Pol = P.brushPolarity || 'add';
            const CurR = Number(P.brushRadius ?? 0.78);
            const IsErase = Op === 'erase';
            SetHeader(IsErase ? 'Rock Erase SDF' : 'Rock 3D Sculpt', IsErase ? 'Eraser' : 'Brush', `${CurR.toFixed(2)} m`, '<kbd>[</kbd><kbd>]</kbd> Size · <kbd>Shift</kbd> Smooth · <kbd>Ctrl</kbd> Invert');

            const ApplyParam = (Key, Val, SyncInspector = false) =>
            {
                const Target = this._getActiveRock2SculptLayerForPaint() || this._getOrCreateActiveRock2SculptLayer?.();
                if (!Target) return;
                Target.params[Key] = Val;
                this.rock2View?.setSculptBrushPreview(Target.params);
                this._inToolSettingsSync = true;
                this._syncRock2ToolbarButtons();
                this._inToolSettingsSync = false;
                if (SyncInspector && this.rock2?.selectedLayerId === Target.id) this.rebuildInspector();
            };

            const PolRow = MakeEl('div', 'pz-ts-grid cols-2');
            const AddP = MakeEl('button', 'pz-ts-pill' + (Pol === 'add' && !IsErase ? ' active add-pol' : ''), '+ Add');
            AddP.type = 'button';
            AddP.addEventListener('click', () => { ApplyParam('brushPolarity', 'add'); if (Op === 'carve' || Op === 'erase') ApplyParam('brushOp', 'add'); this._syncBrushChipVisibility(); });
            const SubP = MakeEl('button', 'pz-ts-pill' + (Pol === 'sub' && !IsErase ? ' active sub-pol' : ''), '− Subtract');
            SubP.type = 'button';
            SubP.addEventListener('click', () => { ApplyParam('brushPolarity', 'sub'); if (Op === 'add' || Op === 'erase') ApplyParam('brushOp', 'carve'); this._syncBrushChipVisibility(); });
            PolRow.append(AddP, SubP);
            Host.appendChild(PolRow);

            Host.appendChild(MakeEl('div', 'pz-ts-label', 'Brush Mode'));
            const Grid = MakeEl('div', 'pz-ts-grid');
            for (const [Id, Name] of [['add', 'Clay'], ['carve', 'Carve'], ['flatten', 'Flatten'], ['smooth', 'Smooth'], ['inflate', 'Inflate'], ['crease', 'Crease'], ['erase', 'Erase']])
            {
                const B = MakeEl('button', 'pz-ts-pill' + (Op === Id ? (Id === 'erase' ? ' active danger' : ' active') : ''), Name);
                B.type = 'button';
                B.addEventListener('click', () =>
                {
                    ApplyParam('brushOp', Id);
                    if (Id === 'add') ApplyParam('brushPolarity', 'add');
                    else if (Id === 'carve') ApplyParam('brushPolarity', 'sub');
                    this._syncBrushChipVisibility();
                });
                Grid.appendChild(B);
            }
            Host.appendChild(Grid);

            Host.appendChild(MakeSliderPillRow('Radius', 0.12, 3.20, 0.04, CurR, 2, 'm', V =>
            {
                ApplyParam('brushRadius', V);
                if (BadgeEl) BadgeEl.textContent = `${V.toFixed(2)} m`;
            }, () => this.rebuildInspector()));
            Host.appendChild(MakeSliderPillRow('Strength', 5, 100, 1, Math.round((P.brushStrength ?? 0.58) * 100), 0, '%', V =>
            {
                ApplyParam('brushStrength', V / 100);
            }, () => this.rebuildInspector()));
            Host.appendChild(MakeSliderPillRow('Hardness', 5, 100, 1, Math.round((P.brushHardness ?? 0.50) * 100), 0, '%', V =>
            {
                ApplyParam('brushHardness', V / 100);
            }, () => this.rebuildInspector()));
            Host.appendChild(MakeSliderPillRow('Spacing', 8, 80, 2, Math.round((P.strokeSpacing ?? 0.28) * 100), 0, '%', V =>
            {
                ApplyParam('strokeSpacing', V / 100);
            }, () => this.rebuildInspector()));

            Host.appendChild(MakeEl('div', 'pz-ts-label', 'Symmetry'));
            const SymGrid = MakeEl('div', 'pz-ts-grid');
            for (const [Id, Name] of [['none', 'Off'], ['x', 'X'], ['z', 'Z'], ['xz', 'XZ']])
            {
                const B = MakeEl('button', 'pz-ts-pill' + ((P.symmetryMode || 'none') === Id ? ' active' : ''), Name);
                B.type = 'button';
                B.addEventListener('click', () => { ApplyParam('symmetryMode', Id); this._syncBrushChipVisibility(); });
                SymGrid.appendChild(B);
            }
            Host.appendChild(SymGrid);

            const Acts = MakeEl('div', 'pz-ts-actions');
            const UndoBtn = MakeEl('button', 'pz-ts-pill', 'Undo');
            UndoBtn.type = 'button';
            UndoBtn.addEventListener('click', () => document.getElementById('undo-btn')?.click());
            const CleanBtn = MakeEl('button', 'pz-ts-pill', 'Clean');
            CleanBtn.type = 'button';
            CleanBtn.title = 'Remove disconnected floating rock fragments';
            CleanBtn.addEventListener('click', () => document.getElementById('rock2-clean-floaters-btn')?.click());
            const DoneBtn = MakeEl('button', 'pz-ts-pill', 'Exit');
            DoneBtn.type = 'button';
            DoneBtn.addEventListener('click', () =>
            {
                this.rock2View?.setGizmoToolMode('path');
                this._syncRock2ToolbarButtons();
            });
            Acts.append(UndoBtn, CleanBtn, DoneBtn);
            Host.appendChild(Acts);
        }
    }

    _buildSpawnPopover()
    {
        const Pop = document.getElementById('spawn-popover');
        if (!Pop) return;
        Pop.innerHTML = '';
        const AddItem = (Label, Glyph, Color, OnClick, Sub = '') =>
        {
            const B = MakeEl('button', 'pz-pop-item');
            B.type = 'button';
            if (Color)
            {
                const D = MakeEl('span', 'pz-pop-dot');
                D.style.background = Color;
                B.appendChild(D);
            }
            else if (Glyph) B.appendChild(ConstructGlyph(Glyph));
            B.appendChild(MakeEl('span', '', Label));
            if (Sub) B.appendChild(MakeEl('span', 'pz-pop-sub', Sub));
            B.addEventListener('click', () => { this._closeAllPopovers(); OnClick(); });
            Pop.appendChild(B);
        };

        if (this.workspaceMode === 'rock2')
        {
            Pop.appendChild(MakeEl('div', 'pz-pop-label', 'Add to Rock 2.0'));
            AddItem('Big Boulder', null, '#7ab8ff', () => this._addRock2Layer('big_boulder'));
            AddItem('Cliff Block', null, '#7ab8ff', () => this._addRock2Layer('cliff_block'));
            AddItem('Rock Slab', null, '#7ab8ff', () => this._addRock2Layer('rock_slab'));
            AddItem('Boolean Cutter', null, '#ff453a', () => this._addRock2BooleanLayer());
            Pop.appendChild(MakeEl('div', 'pz-pop-sep'));
            AddItem('Browse All Rock Nodes…', 'Folder', null, () => this._openContentBrowser('rock-nodes'));
            return;
        }

        Pop.appendChild(MakeEl('div', 'pz-pop-label', 'Add Layer'));
        AddItem('Basic Landform', null, '#7ab8ff', () => this.addBasicLandformLayer('stratovolcano'));
        AddItem('3D Spline Ramp', null, '#5ac8fa', () => this.addNew3DSplineLayer('grade', '3D Graded Spline Ramp'));
        AddItem('Multifractal Noise', null, '#7be0ad', () => this.addProceduralLayer('multifractal'));
        AddItem('Stratigraphic Beds', null, '#ffb238', () => this._addSimOrStrataLayer('stratigraphic-beds', 'Stratigraphic Beds'));
        AddItem('Hydraulic Erosion', null, '#ffb238', () => this._addSimOrStrataLayer('sim-hydraulic', 'Hydraulic Erosion'));
        AddItem('Thermal Talus', null, '#ffb238', () => this._addSimOrStrataLayer('sim-thermal-fracture', 'Thermal Talus'));
        AddItem('Wind & Aeolian', null, '#ffb238', () => this._addSimOrStrataLayer('sim-wind', 'Wind & Aeolian'));
        AddItem('Frost Weathering', null, '#ffb238', () => this._addSimOrStrataLayer('sim-cryo-frost', 'Frost Weathering'));
        Pop.appendChild(MakeEl('div', 'pz-pop-sep'));
        Pop.appendChild(MakeEl('div', 'pz-pop-label', 'Add Region'));
        AddItem('Draw Terrain Bounds', 'Scan', null, () => { if (this.workspaceMode === '3d') this.setWorkspaceMode('split'); this.select2DTool('bounds'); });
        AddItem('Open Content Browser…', 'Folder', null, () => this._openContentBrowser('all'), 'Ctrl+Space');
    }

    _addSimOrStrataLayer(Type, Name)
    {
        const Reg = this.getActiveRegion();
        if (!Reg) return;
        this.pushUndoSnapshot();
        const Lyr = CreateTerrainLayer(Type, { name: Name });
        Reg.stack.push(Lyr);
        this.activeLayerId = Lyr.id;
        this.selectedEntity = { kind: 'layer', id: Lyr.id, regionId: Reg.id };
        EvaluateTerrainRegion(this.world, Reg, Lyr.id);
        Reg.meshDirty = true;
        this.map2D.invalidateRegionPreview(Reg.id);
        this.refreshChrome();
        this.rebuildInspector();
    }

    _loadErosionPresetWorld(PresetId)
    {
        this.sim.presetId = PresetId;
        const P = GetErosionPreset(PresetId);
        if (P)
        {
            const Clim5079 = climateDefaultsForLandscape(PresetId);
            const Reg5079 = climateRegimeFor(P?.climate?.regimeId || Clim5079.climateRegime);
            this.sim.climateRegimeId = Reg5079.id;
            this.sim.latitudeDeg = P?.climate?.latitudeDeg ?? Clim5079.climateLatitudeDeg;
            this.sim.startDay = P?.climate?.startDayOfYear ?? Clim5079.climateStartDayOfYear;
            this.gpuSim.landscapeId = PresetId;
            this.gpuSim.climateRegimeId = Reg5079.id;
            this.gpuSim.latitudeDeg = this.sim.latitudeDeg;
            this.gpuSim.startDay = this.sim.startDay;
            const L5079 = EROSION_LANDSCAPES[PresetId];
            if (L5079 && Number.isFinite(L5079.materialTheme ?? L5079.defaults?.materialTheme))
            {
                this.gpuSim.materialTheme = L5079.materialTheme ?? L5079.defaults.materialTheme;
            }
            if (P.texture) { this.sim.rampId = P.texture.rampId; this.sim.stampId = P.texture.stampIds?.[0]; }
        }
        const Built = BuildPresetWorld(this.world, PresetId, { resolution: 148 });
        this.activeRegionId = Built.region.id;
        this.selectedRegionIds = new Set([Built.region.id]);
        this.selectedEntity = { kind: 'region', id: Built.region.id };
        for (const R of this.world.regions) R.dirty = true;
        this._evaluateDirtyRegionsNow();
        const GpuSim = this._ensureRegionGpuSim(Built.region, true, { previewOnly: true });
        const L5079Apply = EROSION_LANDSCAPES[PresetId];
        if (GpuSim && L5079Apply?.defaults)
        {
            const D = L5079Apply.defaults;
            for (const K of ['emitterMode', 'dryAeolianMode', 'windSpeed', 'windAzimuth', 'windShiftMode', 'windShiftRange', 'talusAngle', 'rainIntensity', 'materialTheme', 'lakeRetention', 'snowline', 'snowfallRate', 'sunAzimuth', 'sunElevation'])
            {
                if (D[K] !== undefined) GpuSim.params[K] = D[K];
            }
            if ((D.dryAeolianMode || 0) > 0.35 || D.emitterMode === 'aeolian-wind')
            {
                GpuSim.params.windShiftMode = D.windShiftMode ?? (PresetId === 'sahara-tassili-erg' ? 2 : 0);
                GpuSim.params.windSandSupply = Math.max(Number(GpuSim.params.windSandSupply) || 0, 0.92);
                GpuSim.uploadFromRegionRuntime(Built.region, { previewOnly: true });
            }
        }
        if (this.workspaceMode === 'rock2') this.setWorkspaceMode('3d');
        this.map2D.frameAllRegions?.();
        this.view3D.frameVisibleWorld?.();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _buildContentBrowserCatalog()
    {
        const Items = [];
        for (const P of (LANDFORM_STARTER_PRESETS || []))
        {
            Items.push({ id: `starter:${P.id}`, category: 'starters', title: P.name, sub: 'Starter', desc: P.description || 'Multi-layer terrain starter preset.', glyph: 'Mountain', presetId: P.id, canAdd: false });
        }
        for (const A of (LANDFORM_ARCHETYPE_LIST || []))
        {
            Items.push({ id: `landform:${A.id}`, category: 'landforms', title: A.name, sub: A.volumetric3D ? '3D SDF' : 'Landform', desc: A.description || 'Parametric SDF landform archetype.', glyph: 'Mountain', archetypeId: A.id, canAdd: true });
        }
        for (const E of (EROSION_PRESETS || []))
        {
            Items.push({ id: `landscape:${E.id}`, category: 'landscapes', title: E.name, sub: '5079 GPU', desc: E.description || 'Geological erosion landscape world with calibrated climate and material theme.', glyph: 'Planet', presetId: E.id, canAdd: false });
        }
        for (const [Id, S] of Object.entries(STRATA_COLUMN_PRESETS || {}))
        {
            const BedCount = typeof S.beds === 'function' ? S.beds().length : (Array.isArray(S.beds) ? S.beds.length : 0);
            Items.push({ id: `strata:${Id}`, category: 'strata', title: S.label || S.name || Id, sub: `${BedCount} beds`, desc: S.description || 'Stratigraphic rock hardness column.', glyph: 'Layers', strataId: Id, canAdd: false });
        }
        const SimDefs = [
            ['sim-hydraulic', 'Hydraulic Erosion', 'GPU droplet & fluvial sediment transport layer.'],
            ['sim-thermal-fracture', 'Thermal Talus', 'Slope-limited scree & talus relaxation layer.'],
            ['sim-wind', 'Wind & Aeolian', 'Directional wind deflation and dune deposition.'],
            ['sim-cryo-frost', 'Frost Weathering', 'Freeze-thaw mechanical rock breakdown layer.'],
            ['sim-chemical', 'Chemical Dissolution', 'Karst & mineral seepage dissolution layer.'],
            ['stratigraphic-beds', 'Stratigraphic Beds', 'Layered rock hardness and bedding planes.'],
            ['rock-placement', 'Rock & Boulder Field', 'Calved boulder scattering layer.']
        ];
        for (const [Type, Title, Desc] of SimDefs)
        {
            Items.push({ id: `sim:${Type}`, category: 'simulation', title: Title, sub: 'Layer', desc: Desc, glyph: 'Activity', layerType: Type, canAdd: false });
        }
        for (const S of (ROCK2_STARTER_STACKS || []))
        {
            Items.push({ id: `r2stack:${S.id}`, category: 'rock-stacks', title: S.name, sub: S.badge || 'Rock 2.0', desc: 'Complete RockFormation 2.0 composable pure-SDF starter stack.', glyph: 'Boxes', stackId: S.id, canAdd: false });
        }
        for (const N of (ROCK2_NODE_CATALOG || []))
        {
            Items.push({ id: `r2node:${N.type}`, category: 'rock-nodes', title: N.name, sub: N.shortBadge || 'Node', desc: N.desc || 'Pure-SDF rock geometry primitive.', glyph: 'Boxes', nodeType: N.type, canAdd: false });
        }
        return Items;
    }

    _openContentBrowser(Category = 'all')
    {
        this._contentBrowser.open = true;
        this._contentBrowser.category = Category;
        this._contentBrowser.search = '';
        const Inp = document.getElementById('cb-search-input');
        if (Inp) Inp.value = '';
        document.getElementById('content-browser-overlay')?.classList.add('open');
        this._renderContentBrowser();
        requestAnimationFrame(() => Inp?.focus());
    }

    _closeContentBrowser()
    {
        this._contentBrowser.open = false;
        document.getElementById('content-browser-overlay')?.classList.remove('open');
    }

    _renderContentBrowser()
    {
        const CatsEl = document.getElementById('cb-categories');
        const GridEl = document.getElementById('cb-items-grid');
        const CountEl = document.getElementById('cb-count-label');
        const StageBar = document.getElementById('landform-stage-bar');
        if (!CatsEl || !GridEl) return;

        const All = this._buildContentBrowserCatalog();
        const Cats = [
            ['all', 'All'],
            ['starters', 'Starters'],
            ['landforms', 'Landforms'],
            ['landscapes', 'Landscapes'],
            ['strata', 'Strata'],
            ['simulation', 'Sim Layers'],
            ['rock-stacks', 'Rock Stacks'],
            ['rock-nodes', 'Rock Nodes']
        ];

        CatsEl.innerHTML = '';
        for (const [Id, Label] of Cats)
        {
            const Cnt = Id === 'all' ? All.length : All.filter(X => X.category === Id).length;
            const B = MakeEl('button', 'pz-cb-cat' + (this._contentBrowser.category === Id ? ' active' : ''), [
                MakeEl('span', '', Label),
                MakeEl('small', 'tabular', String(Cnt))
            ]);
            B.type = 'button';
            B.addEventListener('click', () => { this._contentBrowser.category = Id; this._renderContentBrowser(); });
            CatsEl.appendChild(B);
        }

        const Q = this._contentBrowser.search;
        const Filtered = All.filter(X =>
        {
            if (this._contentBrowser.category !== 'all' && X.category !== this._contentBrowser.category) return false;
            if (!Q) return true;
            return `${X.title} ${X.sub} ${X.desc} ${X.category}`.toLowerCase().includes(Q);
        });

        if (StageBar)
        {
            const ShowCore = !Q && (this._contentBrowser.category === 'all' || this._contentBrowser.category === 'landforms');
            StageBar.classList.toggle('is-hidden', !ShowCore);
        }
        if (CountEl) CountEl.textContent = `${Filtered.length} entries`;

        const IsList = this._contentBrowser.view === 'list';
        GridEl.classList.toggle('is-list', IsList);
        document.getElementById('cb-view-grid')?.classList.toggle('active', !IsList);
        document.getElementById('cb-view-list')?.classList.toggle('active', IsList);

        GridEl.innerHTML = '';
        for (const It of Filtered)
        {
            const Card = MakeEl('button', 'pz-cb-card' + (this._contentBrowser.selectedId === It.id ? ' selected' : ''), [
                MakeEl('div', 'pz-cb-card-ico', ConstructGlyph(It.glyph || 'Folder')),
                MakeEl('div', 'pz-cb-card-title', It.title),
                MakeEl('div', 'pz-cb-card-sub', It.sub)
            ]);
            Card.type = 'button';
            Card.addEventListener('click', () =>
            {
                this._contentBrowser.selectedId = It.id;
                this._renderContentBrowser();
            });
            Card.addEventListener('dblclick', () =>
            {
                this._contentBrowser.selectedId = It.id;
                this._applySelectedContentBrowserItem(false);
            });
            GridEl.appendChild(Card);
        }

        const Sel = All.find(X => X.id === this._contentBrowser.selectedId);
        const TEl = document.getElementById('cb-sel-title');
        const CEl = document.getElementById('cb-sel-cat');
        const DEl = document.getElementById('cb-sel-desc');
        const ApplyBtn = document.getElementById('cb-apply-btn');
        const AddBtn = document.getElementById('cb-add-btn');
        if (Sel)
        {
            if (TEl) TEl.textContent = Sel.title;
            if (CEl) CEl.textContent = Sel.sub;
            if (DEl) DEl.textContent = Sel.desc;
            if (ApplyBtn) { ApplyBtn.disabled = false; ApplyBtn.textContent = Sel.category === 'simulation' || Sel.category === 'rock-nodes' ? 'Add to Stack' : 'Apply'; }
            if (AddBtn) AddBtn.style.display = Sel.canAdd ? '' : 'none';
        }
        else
        {
            if (TEl) TEl.textContent = 'Select an item';
            if (CEl) CEl.textContent = 'Click any preset to preview';
            if (DEl) DEl.textContent = 'Double-click any card or press Apply to load or stack it onto the active workspace.';
            if (ApplyBtn) ApplyBtn.disabled = true;
            if (AddBtn) AddBtn.style.display = 'none';
        }
    }

    _applySelectedContentBrowserItem(ForceAddLayer)
    {
        const Sel = this._buildContentBrowserCatalog().find(X => X.id === this._contentBrowser.selectedId);
        if (!Sel) return;
        if (Sel.category === 'starters')
        {
            if (this.workspaceMode === 'rock2') this.setWorkspaceMode('3d');
            this.applyLandformStarterPreset(Sel.presetId);
        }
        else if (Sel.category === 'landforms')
        {
            if (this.workspaceMode === 'rock2') this.setWorkspaceMode('3d');
            if (ForceAddLayer || this._landformStageActionMode === 'stack') this.addBasicLandformLayer(Sel.archetypeId, { coverageMode: 'gizmo_stamp' });
            else this.generateFullLandform(Sel.archetypeId);
        }
        else if (Sel.category === 'landscapes')
        {
            this._loadErosionPresetWorld(Sel.presetId);
        }
        else if (Sel.category === 'strata')
        {
            const Reg = this.getActiveRegion();
            if (Reg)
            {
                let Lyr = Reg.stack.find(L => L.type === 'stratigraphic-beds');
                if (!Lyr) { Lyr = CreateTerrainLayer('stratigraphic-beds', { name: Sel.title, strataColumnEnabled: true, strataColumnPreset: Sel.strataId }); Reg.stack.push(Lyr); }
                else { Lyr.strataColumnEnabled = true; Lyr.strataColumnPreset = Sel.strataId; Lyr.name = Sel.title; }
                this.activeLayerId = Lyr.id;
                this.selectedEntity = { kind: 'layer', id: Lyr.id, regionId: Reg.id };
                EvaluateTerrainRegion(this.world, Reg, Lyr.id);
                Reg.meshDirty = true;
                this._syncAllRegionGpuSims?.(false);
                this.refreshChrome();
                this.rebuildInspector();
            }
        }
        else if (Sel.category === 'simulation')
        {
            if (this.workspaceMode === 'rock2') this.setWorkspaceMode('3d');
            this._addSimOrStrataLayer(Sel.layerType, Sel.title);
        }
        else if (Sel.category === 'rock-stacks')
        {
            if (this.workspaceMode !== 'rock2') this.setWorkspaceMode('rock2');
            this._selectRock2StarterStack(Sel.stackId);
        }
        else if (Sel.category === 'rock-nodes')
        {
            if (this.workspaceMode !== 'rock2') this.setWorkspaceMode('rock2');
            this._addRock2Layer(Sel.nodeType);
        }
        this._closeContentBrowser();
    }

    /*--------------------------------------------------------------------------------------------------------------------------------------
                                              TAB 1: LAYERS & PER-LAYER BOUNDARY FALLOFF
    --------------------------------------------------------------------------------------------------------------------------------------*/
    _buildLayersAndFalloffTab(Content, Region)
    {
        const ActiveLayer = Region.stack.find(L => L.id === this.activeLayerId) || Region.stack[Region.stack.length - 1];
        if (!ActiveLayer)
        {
            const EmptyCard = MakeEl('div', 'pz-card');
            EmptyCard.appendChild(MakeChevronRow('Plus', 'Add your first layer', 'Use the + menu in the Outliner or Content Browser', '', () => this._openContentBrowser('landforms')));
            Content.appendChild(EmptyCard);
            return;
        }

        // Per-Layer Boundary Falloff Card
        const FallGroup = MakePropertyGroup('Boundary Falloff (Edge → Center)', 'Sliders', ActiveLayer.falloff.mode.toUpperCase(), ActiveLayer.type !== 'landform_primitive',
            'Control whether landforms fade softly near the 2D mask coastline or hold 100% strength right to sheer sea cliffs.');

        FallGroup.Body.appendChild(MakeSelectRow('Falloff Profile Mode', BOUNDARY_FALLOFF_MODES, ActiveLayer.falloff.mode, Val =>
        {
            this.pushUndoSnapshot();
            ActiveLayer.falloff.mode = Val;
            EvaluateTerrainRegion(this.world, Region, ActiveLayer.id);
            Region.meshDirty = true;
            this.map2D.invalidateRegionPreview(Region.id);
            this.refreshChrome();
            this.rebuildInspector();
        }));

        const CurveGraph = MakeBoundaryFalloffGraph(
            ActiveLayer.falloff,
            () => { Region.dirty = true; this._scheduleDirtyRegionsEvaluation(); },
            () => this._evaluateDirtyRegionsNow()
        );
        FallGroup.Body.appendChild(CurveGraph);

        if (ActiveLayer.falloff.mode !== 'none')
        {
            FallGroup.Body.appendChild(MakeSliderPillRow('Inland Ramp Distance', 15, 1100, 5, ActiveLayer.falloff.distance, 0, 'm', V =>
            {
                ActiveLayer.falloff.distance = V;
                CurveGraph.Redraw();
                Region.dirty = true;
                this._scheduleDirtyRegionsEvaluation();
            }, () => this.refreshChrome()));

            FallGroup.Body.appendChild(MakeSliderPillRow('Coastline Edge Floor', 0.0, 1.0, 0.01, ActiveLayer.falloff.edgeFloor, 2, 'w', V =>
            {
                ActiveLayer.falloff.edgeFloor = V;
                CurveGraph.Redraw();
                Region.dirty = true;
                this._scheduleDirtyRegionsEvaluation();
            }));
        }
        Content.appendChild(FallGroup.Group);

        // Selected Generator Parameters Card
        const TriggerLive = () => { Region.dirty = true; this._scheduleDirtyRegionsEvaluation(); };
        const TriggerCommit = () => { this._evaluateDirtyRegionsNow(); this.refreshChrome(); };

        const GenSpec = ActiveLayer.type === 'landform_primitive' ? GetLandformArchetype(ActiveLayer.archetype) : null;
        const GenGroup = MakePropertyGroup(
            ActiveLayer.name,
            GenSpec?.glyph || 'Mountain',
            GenSpec ? (GenSpec.volumetric3D ? `${GenSpec.badge} · 3D SDF` : GenSpec.badge) : ActiveLayer.type.toUpperCase(),
            true,
            GenSpec ? GenSpec.description : ''
        );
        GenGroup.Body.appendChild(MakeSliderPillRow('Layer Blend Opacity', 0.0, 1.0, 0.01, ActiveLayer.opacity ?? 1.0, 2, 'w', V => { ActiveLayer.opacity = V; TriggerLive(); }, TriggerCommit));

        if (!['terrace', 'spline', 'sculpt'].includes(ActiveLayer.type))
        {
            GenGroup.Body.appendChild(MakeSelectRow('Combine Mode', COMBINE_MODES, ActiveLayer.combine || 'add', Val =>
            {
                this.pushUndoSnapshot();
                ActiveLayer.combine = Val;
                TriggerLive();
                TriggerCommit();
                this.rebuildInspector();
            }));
            if (ActiveLayer.combine === 'smin' || ActiveLayer.combine === 'smax_sub')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Smooth Blend Radius (k)', 0, 140, 1, ActiveLayer.blendK ?? 24, 0, 'm', V => { ActiveLayer.blendK = V; TriggerLive(); }, TriggerCommit));
            }
        }

        if (ActiveLayer.type === 'landform_primitive')
        {
            const Spec = GenSpec;
            const ActiveSet = new Set(Spec.activeParams || []);
            const B = Region.bounds;

            // Family Filter + 25 Archetypes Selector
            const FamOptions = LANDFORM_FAMILIES.map(F => [F.label, F.id]);
            GenGroup.Body.appendChild(MakeSelectRow('Landform Family', FamOptions, Spec.family, FamId =>
            {
                const FirstInFam = LANDFORM_ARCHETYPE_LIST.find(A => A.family === FamId);
                if (!FirstInFam) return;
                this.pushUndoSnapshot();
                const Fresh = CreateDefaultLandformParams(FirstInFam.id, {
                    centerX: ActiveLayer.centerX,
                    centerZ: ActiveLayer.centerZ,
                    placementMode: ActiveLayer.placementMode
                });
                Object.assign(ActiveLayer, Fresh, {
                    name: FirstInFam.name,
                    combine: FirstInFam.defaultCombine || 'smin'
                });
                EvaluateTerrainRegion(this.world, Region, ActiveLayer.id);
                Region.meshDirty = true;
                this.map2D.invalidateRegionPreview(Region.id);
                this.refreshChrome();
                this.rebuildInspector();
            }));

            const ArchOptions = LANDFORM_ARCHETYPE_LIST
                .filter(A => A.family === Spec.family)
                .map(A => [A.volumetric3D ? `${A.name} ★ 3D` : A.name, A.id]);
            GenGroup.Body.appendChild(MakeSelectRow('Landform Archetype', ArchOptions, Spec.id, ArchId =>
            {
                const NextSpec = GetLandformArchetype(ArchId);
                this.pushUndoSnapshot();
                const Fresh = CreateDefaultLandformParams(NextSpec.id, {
                    centerX: ActiveLayer.centerX,
                    centerZ: ActiveLayer.centerZ,
                    placementMode: ActiveLayer.placementMode
                });
                Object.assign(ActiveLayer, Fresh, {
                    name: NextSpec.name,
                    combine: NextSpec.defaultCombine || 'smin'
                });
                EvaluateTerrainRegion(this.world, Region, ActiveLayer.id);
                Region.meshDirty = true;
                this.map2D.invalidateRegionPreview(Region.id);
                this._syncLandformStageBar(NextSpec.id);
                this.refreshChrome();
                this.rebuildInspector();
            }));

            // Full-Terrain vs Movable 3D Gizmo Coverage Mode + Geological Biome Lithology Palette
            if (Spec.isCore12)
            {
                const CurCov = ActiveLayer.coverageMode || Spec.defaultCoverage || 'full_terrain';
                GenGroup.Body.appendChild(MakeSelectRow('Coverage Mode', [
                    ['Full Terrain (Edge-to-Edge)', 'full_terrain'],
                    ['3D Gizmo Stamp (Movable)', 'gizmo_stamp']
                ], CurCov, CovVal =>
                {
                    this.pushUndoSnapshot();
                    ActiveLayer.coverageMode = CovVal;
                    TriggerLive();
                    TriggerCommit();
                    this.rebuildInspector();
                }));
            }
            GenGroup.Body.appendChild(MakeSelectRow('Biome Lithology', LANDFORM_BIOME_OPTIONS, ActiveLayer.biomeOverride || 'auto', BioVal =>
            {
                this.pushUndoSnapshot();
                ActiveLayer.biomeOverride = BioVal;
                TriggerLive();
                TriggerCommit();
            }));

            // 3D Transform & Footprint Controls (also draggable via live 3D Landform Gizmo!)
            GenGroup.Body.appendChild(MakeSliderPillRow('Center X (3D Gizmo)', Math.round(B.x - B.width * 0.2), Math.round(B.x + B.width * 1.2), 5, ActiveLayer.centerX ?? 0, 0, 'm', V => { ActiveLayer.centerX = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Center Z (3D Gizmo)', Math.round(B.z - B.depth * 0.2), Math.round(B.z + B.depth * 1.2), 5, ActiveLayer.centerZ ?? 0, 0, 'm', V => { ActiveLayer.centerZ = V; TriggerLive(); }, TriggerCommit));
            if (!(Spec.isCore12 && (ActiveLayer.coverageMode || Spec.defaultCoverage) === 'full_terrain' && (ActiveLayer.placementMode || 'single') === 'single'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow(Spec.elongated ? 'Half-Width Radius (R)' : 'Footprint Radius (R)', 24, 1200, 4, ActiveLayer.radiusM ?? 340, 0, 'm', V => { ActiveLayer.radiusM = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('lengthM'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Strike / Axis Half-Length', 40, 1600, 5, ActiveLayer.lengthM ?? 360, 0, 'm', V => { ActiveLayer.lengthM = V; TriggerLive(); }, TriggerCommit));
            }
            GenGroup.Body.appendChild(MakeSliderPillRow((ActiveLayer.combine === 'smax_sub' || ActiveLayer.combine === 'sub') ? 'Carve Depth (H ↕)' : 'Peak / Relief Height (H ↕)', 8, 520, 2, ActiveLayer.heightM ?? 180, 0, 'm', V => { ActiveLayer.heightM = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Azimuth / Strike Angle', 0, 360, 1, ActiveLayer.azimuthDeg ?? 0, 0, '°', V => { ActiveLayer.azimuthDeg = V; TriggerLive(); }, TriggerCommit));
            if (ActiveSet.has('scaleFreq'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Feature Frequency (Scale)', 0.40, 4.00, 0.05, ActiveLayer.scaleFreq ?? 1.50, 2, '×', V => { ActiveLayer.scaleFreq = V; TriggerLive(); }, TriggerCommit));
            }

            // Contextual Geomorphology Parameters (STRICTLY filtered by Spec.activeParams -> ZERO DEAD CONTROLS!)
            if (ActiveSet.has('profileCurve'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Slope Profile Curve (γ)', 0.30, 2.60, 0.02, ActiveLayer.profileCurve ?? 1.25, 2, 'γ', V => { ActiveLayer.profileCurve = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('radialFlutes'))
            {
                const FlLabel = Spec.id === 'star_dune' ? 'Dune Crest Arms'
                    : Spec.id === 'impact_crater' ? 'Ejecta Ray Count'
                    : Spec.id === 'hogback_range' ? 'Flatiron Rib Count'
                    : 'Radial Ridges / Flutes';
                GenGroup.Body.appendChild(MakeSliderPillRow(FlLabel, 0, 12, 1, ActiveLayer.radialFlutes ?? 5, 0, '#', V => { ActiveLayer.radialFlutes = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('fluteDepth'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Flute / Cirque Depth', 0.0, 1.0, 0.02, ActiveLayer.fluteDepth ?? 0.40, 2, 'w', V => { ActiveLayer.fluteDepth = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('ridgeSharpness'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Crest / Slipface Sharpness', 0.05, 1.0, 0.02, ActiveLayer.ridgeSharpness ?? 0.72, 2, 's', V => { ActiveLayer.ridgeSharpness = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('craterRadius'))
            {
                const CrLabel = Spec.id === 'atoll_lagoon' ? 'Lagoon Basin Radius' : 'Crater / Caldera Radius';
                GenGroup.Body.appendChild(MakeSliderPillRow(CrLabel, 0.06, 0.76, 0.01, ActiveLayer.craterRadius ?? 0.28, 2, 'r', V => { ActiveLayer.craterRadius = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('craterDepth'))
            {
                const CdLabel = Spec.id === 'atoll_lagoon' ? 'Lagoon Depth Ratio' : 'Crater / Caldera Depth';
                GenGroup.Body.appendChild(MakeSliderPillRow(CdLabel, 0.0, 1.25, 0.02, ActiveLayer.craterDepth ?? 0.45, 2, 'd', V => { ActiveLayer.craterDepth = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('rimLipHeight'))
            {
                const RmLabel = Spec.id === 'rift_graben' ? 'Uplifted Horst Shoulders'
                    : Spec.id === 'atoll_lagoon' ? 'Motu Reef Rim Height'
                    : 'Raised Rim Collar';
                GenGroup.Body.appendChild(MakeSliderPillRow(RmLabel, 0.0, 0.85, 0.02, ActiveLayer.rimLipHeight ?? 0.22, 2, 'h', V => { ActiveLayer.rimLipHeight = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('resurgentDome'))
            {
                const RdLabel = Spec.id === 'impact_crater' ? 'Central Rebound Peak' : 'Resurgent Lava Dome';
                GenGroup.Body.appendChild(MakeSliderPillRow(RdLabel, 0.0, 0.70, 0.02, ActiveLayer.resurgentDome ?? 0.18, 2, 'h', V => { ActiveLayer.resurgentDome = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('breachAngleDeg'))
            {
                const BrLabel = Spec.id === 'atoll_lagoon' ? 'Tidal Pass Azimuth' : 'Breached Spillway Angle';
                GenGroup.Body.appendChild(MakeSliderPillRow(BrLabel, 0, 360, 2, ActiveLayer.breachAngleDeg ?? 45, 0, '°', V => { ActiveLayer.breachAngleDeg = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('asymmetry'))
            {
                const AsLabel = Spec.id === 'batholith_dome' ? 'Shear Cliff Cutback'
                    : Spec.id === 'cinder_cone' ? 'Spillway Breach Width'
                    : Spec.id === 'atoll_lagoon' ? 'Tidal Pass Width'
                    : Spec.id === 'thrust_scarp' ? 'Hanging-Wall Rollover'
                    : 'Slope / Fold Asymmetry';
                GenGroup.Body.appendChild(MakeSliderPillRow(AsLabel, 0.0, 1.0, 0.02, ActiveLayer.asymmetry ?? 0.40, 2, 'w', V => { ActiveLayer.asymmetry = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('footprintPower'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Footprint Squaring (p)', 1.5, 8.0, 0.1, ActiveLayer.footprintPower ?? 3.2, 1, 'p', V => { ActiveLayer.footprintPower = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('cliffSteepness'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Cliff / Scarp Steepness', 0.20, 1.0, 0.02, ActiveLayer.cliffSteepness ?? 0.86, 2, 's', V => { ActiveLayer.cliffSteepness = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('talusApron'))
            {
                const TaLabel = Spec.id === 'sea_cliff_headland' ? 'Wave-Cut Shore Bench' : 'Talus Scree Apron';
                GenGroup.Body.appendChild(MakeSliderPillRow(TaLabel, 0.0, 1.0, 0.02, ActiveLayer.talusApron ?? 0.48, 2, 'w', V => { ActiveLayer.talusApron = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('strataSteps'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Stepped Strata Ledges', 0, 10, 1, ActiveLayer.strataSteps ?? 4, 0, 'bed', V => { ActiveLayer.strataSteps = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('dipTiltDeg'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Bedding Dip Angle', 2, 40, 1, ActiveLayer.dipTiltDeg ?? 20, 0, '°', V => { ActiveLayer.dipTiltDeg = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('flatFloor'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Flat Valley Floor Ratio', 0.05, 0.82, 0.02, ActiveLayer.flatFloor ?? 0.40, 2, 'w', V => { ActiveLayer.flatFloor = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('meanderAmp'))
            {
                const MnLabel = Spec.id === 'barrier_spit' ? 'Recurved Hook Curvature' : 'Meander / Strike Sinuosity';
                GenGroup.Body.appendChild(MakeSliderPillRow(MnLabel, 0.0, 1.0, 0.02, ActiveLayer.meanderAmp ?? 0.34, 2, 'w', V => { ActiveLayer.meanderAmp = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('foldCount'))
            {
                const FcLabel = Spec.id === 'transverse_dunes' ? 'Dune Wave Ridges' : 'Anticline Fold Waves';
                GenGroup.Body.appendChild(MakeSliderPillRow(FcLabel, 1, 10, 1, ActiveLayer.foldCount ?? 4, 0, '#', V => { ActiveLayer.foldCount = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('hornLength'))
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Downwind Horn Length', 0.20, 1.80, 0.04, ActiveLayer.hornLength ?? 1.05, 2, '×', V => { ActiveLayer.hornLength = V; TriggerLive(); }, TriggerCommit));
            }
            if (ActiveSet.has('wallOverhang'))
            {
                const OvLabel = Spec.id === 'sea_cliff_headland' ? '3D Wave-Notch Undercut ★'
                    : Spec.id === 'karst_cenote' ? '3D Cavern Rim Overhang ★'
                    : '3D Slot Wall Overhang ★';
                GenGroup.Body.appendChild(MakeSliderPillRow(OvLabel, 0.0, 1.0, 0.02, ActiveLayer.wallOverhang ?? 0.62, 2, '3D', V =>
                {
                    ActiveLayer.wallOverhang = V;
                    Region.meshDirty = true;
                    TriggerLive();
                }, TriggerCommit));
            }

            GenGroup.Body.appendChild(MakeSliderPillRow('Natural Geological Roughness', 0.0, 1.0, 0.02, ActiveLayer.detailRoughness ?? 0.20, 2, 'w', V => { ActiveLayer.detailRoughness = V; TriggerLive(); }, TriggerCommit));

            // Placement / Multi-Instance Generator Card (appended below GenGroup!)
            const PlaceMode = ActiveLayer.placementMode || 'single';
            const PlaceGroup = MakePropertyGroup('Placement & Generator Mode', 'Boxes', PlaceMode.toUpperCase(), PlaceMode !== 'single',
                'Switch from a single hero landform to a linear Range Array, Scatter Field, or 3D Path Chain.');
            PlaceGroup.Body.appendChild(MakeSelectRow('Placement Mode', LANDFORM_PLACEMENT_MODES, PlaceMode, Val =>
            {
                this.pushUndoSnapshot();
                ActiveLayer.placementMode = Val;
                TriggerLive();
                TriggerCommit();
                this.rebuildInspector();
            }));
            if (PlaceMode !== 'single')
            {
                PlaceGroup.Body.appendChild(MakeSliderPillRow('Instance Count', 2, 20, 1, ActiveLayer.instanceCount ?? 5, 0, '#', V => { ActiveLayer.instanceCount = V; TriggerLive(); }, TriggerCommit));
                if (PlaceMode === 'range_array')
                {
                    PlaceGroup.Body.appendChild(MakeSliderPillRow('Array Spacing', 40, 800, 5, ActiveLayer.arraySpacingM ?? 220, 0, 'm', V => { ActiveLayer.arraySpacingM = V; TriggerLive(); }, TriggerCommit));
                    PlaceGroup.Body.appendChild(MakeSliderPillRow('Wing Scale Falloff', 0.0, 0.90, 0.02, ActiveLayer.scaleFalloff ?? 0.35, 2, 'w', V => { ActiveLayer.scaleFalloff = V; TriggerLive(); }, TriggerCommit));
                    PlaceGroup.Body.appendChild(MakeSliderPillRow('Lateral Axis Jitter', 0.0, 1.0, 0.02, ActiveLayer.lateralJitter ?? 0.24, 2, 'w', V => { ActiveLayer.lateralJitter = V; TriggerLive(); }, TriggerCommit));
                }
                else if (PlaceMode === 'scatter_field')
                {
                    PlaceGroup.Body.appendChild(MakeSliderPillRow('Scatter Field Radius', 80, 1200, 10, ActiveLayer.scatterSpreadM ?? 460, 0, 'm', V => { ActiveLayer.scatterSpreadM = V; TriggerLive(); }, TriggerCommit));
                    PlaceGroup.Body.appendChild(MakeSliderPillRow('Organic Position Jitter', 0.0, 1.0, 0.02, ActiveLayer.lateralJitter ?? 0.24, 2, 'w', V => { ActiveLayer.lateralJitter = V; TriggerLive(); }, TriggerCommit));
                }
                else if (PlaceMode === 'spline_chain')
                {
                    PlaceGroup.Body.appendChild(MakeSliderPillRow('End-Taper Falloff', 0.0, 0.90, 0.02, ActiveLayer.scaleFalloff ?? 0.35, 2, 'w', V => { ActiveLayer.scaleFalloff = V; TriggerLive(); }, TriggerCommit));
                }
                PlaceGroup.Body.appendChild(MakeSliderPillRow('Instance Size Variance', 0.0, 0.72, 0.02, ActiveLayer.sizeVariance ?? 0.28, 2, 'w', V => { ActiveLayer.sizeVariance = V; TriggerLive(); }, TriggerCommit));
                PlaceGroup.Body.appendChild(MakeSliderPillRow('Orientation Jitter', 0, 180, 2, ActiveLayer.angleJitter ?? 32, 0, '°', V => { ActiveLayer.angleJitter = V; TriggerLive(); }, TriggerCommit));
            }
            GenGroup._extraPlaceCard = PlaceGroup.Group;
        }
        else if (ActiveLayer.type === 'multifractal')
        {
            GenGroup.Body.appendChild(MakeSliderPillRow('Elevation Amplitude', 10, 460, 2, ActiveLayer.amplitude, 0, 'm', V => { ActiveLayer.amplitude = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Feature Frequency', 0.4, 8.0, 0.05, ActiveLayer.scale, 2, '×', V => { ActiveLayer.scale = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Fractal Octaves', 2, 8, 1, ActiveLayer.octaves, 0, 'oct', V => { ActiveLayer.octaves = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Detail Roughness', 0.25, 0.78, 0.01, ActiveLayer.gain, 2, 'g', V => { ActiveLayer.gain = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Tectonic Warp', 0.0, 1.2, 0.02, ActiveLayer.warp, 2, 'w', V => { ActiveLayer.warp = V; TriggerLive(); }, TriggerCommit));
        }
        else if (ActiveLayer.type === 'ridged')
        {
            GenGroup.Body.appendChild(MakeSliderPillRow('Ridge Relief Height', 10, 420, 2, ActiveLayer.amplitude, 0, 'm', V => { ActiveLayer.amplitude = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Chain Frequency', 0.4, 8.0, 0.05, ActiveLayer.scale, 2, '×', V => { ActiveLayer.scale = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Crest Sharpness', 0.05, 1.0, 0.01, ActiveLayer.sharpness, 2, 's', V => { ActiveLayer.sharpness = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Strike Azimuth', 0, 180, 1, ActiveLayer.azimuth, 0, '°', V => { ActiveLayer.azimuth = V; TriggerLive(); }, TriggerCommit));
        }
        else if (ActiveLayer.type === 'voronoi')
        {
            GenGroup.Body.appendChild(MakeSelectRow('Cellular Morphology', [
                ['Stepped Mesa / Basalt Blocks', 0],
                ['Polygonal Fracture Ridges (F2−F1)', 1],
                ['Caldera & Crater Bowls', 2],
                ['Pillow Domes (1−F1)', 3]
            ], ActiveLayer.variant | 0, Val => { ActiveLayer.variant = Number(Val); TriggerLive(); TriggerCommit(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Mesa / Block Height', 10, 380, 2, ActiveLayer.amplitude, 0, 'm', V => { ActiveLayer.amplitude = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Cell Density', 0.5, 9.0, 0.05, ActiveLayer.scale, 2, '×', V => { ActiveLayer.scale = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Rim Cliff Sharpness', 0.05, 1.0, 0.02, ActiveLayer.sharpness, 2, 's', V => { ActiveLayer.sharpness = V; TriggerLive(); }, TriggerCommit));
        }
        else if (ActiveLayer.type === 'billow')
        {
            GenGroup.Body.appendChild(MakeSliderPillRow('Hill / Dune Amplitude', 5, 260, 2, ActiveLayer.amplitude, 0, 'm', V => { ActiveLayer.amplitude = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Fold Frequency', 0.5, 9.0, 0.05, ActiveLayer.scale, 2, '×', V => { ActiveLayer.scale = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Directional Dune Mix', 0.0, 1.0, 0.02, ActiveLayer.duneMix, 2, 'w', V => { ActiveLayer.duneMix = V; TriggerLive(); }, TriggerCommit));
        }
        else if (ActiveLayer.type === 'terrace')
        {
            GenGroup.Body.appendChild(MakeSliderPillRow('Stratigraphic Beds', 2, 24, 1, ActiveLayer.bedCount, 0, 'bed', V => { ActiveLayer.bedCount = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Bench Flatness', 0.1, 0.98, 0.01, ActiveLayer.strength, 2, 'w', V => { ActiveLayer.strength = V; TriggerLive(); }, TriggerCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Bedding Dip Angle', 0, 25, 0.5, ActiveLayer.dipDeg, 1, '°', V => { ActiveLayer.dipDeg = V; TriggerLive(); }, TriggerCommit));
        }
        else if (ActiveLayer.type === 'spline')
        {
            const JumpBtn = MakeEl('button', 'button export-button', 'Open 3D Spline & Gizmo Controls ↗');
            JumpBtn.type = 'button';
            JumpBtn.style.width = '100%';
            JumpBtn.style.justifyContent = 'center';
            JumpBtn.addEventListener('click', () =>
            {
                this.inspectorTab = 'spline';
                this._syncInspectorTabButtons();
                this.rebuildInspector();
            });
            GenGroup.Body.appendChild(JumpBtn);
        }
        else if (ActiveLayer.type === 'rock_formation')
        {
            const B = Region.bounds;
            GenGroup.Body.appendChild(MakeSliderPillRow('Formation World Scale', 35, 420, 5, ActiveLayer.worldScaleM ?? 165, 0, 'm', V =>
            {
                ActiveLayer.worldScaleM = V;
                Region.meshDirty = true;
            }, () => this.refreshChrome()));
            GenGroup.Body.appendChild(MakeSliderPillRow('Yaw Orientation', 0, 360, 2, ActiveLayer.yawDeg ?? 0, 0, '°', V =>
            {
                ActiveLayer.yawDeg = V;
                Region.meshDirty = true;
            }, () => this.refreshChrome()));
            GenGroup.Body.appendChild(MakeSliderPillRow('World Position X', Math.round(B.x), Math.round(B.x + B.width), 5, ActiveLayer.worldX ?? (B.x + B.width * 0.5), 0, 'm', V =>
            {
                ActiveLayer.worldX = V;
                Region.meshDirty = true;
            }, () => this.refreshChrome()));
            GenGroup.Body.appendChild(MakeSliderPillRow('World Position Z', Math.round(B.z), Math.round(B.z + B.depth), 5, ActiveLayer.worldZ ?? (B.z + B.depth * 0.5), 0, 'm', V =>
            {
                ActiveLayer.worldZ = V;
                Region.meshDirty = true;
            }, () => this.refreshChrome()));
        }
        else if (ActiveLayer.type === 'stratigraphic-beds')
        {
            const SyncSim = () => { const S = this._ensureRegionGpuSim(Region, false); if (S) SyncGpuEngineFromRegionStack(Region, S, this.gpuSim); };
            const PresetEntries = Object.entries(STRATA_COLUMN_PRESETS).map(([K, V]) => [V.name || K, K]);
            GenGroup.Body.appendChild(MakeSelectRow('Stratigraphic Column', PresetEntries, ActiveLayer.strataColumnPreset || 'rainbow-andes', Val =>
            {
                this.pushUndoSnapshot();
                ActiveLayer.strataColumnPreset = Val;
                SyncSim();
                this.rebuildInspector();
            }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Strike Azimuth', 0, 360, 2, ActiveLayer.strataStrike ?? 28, 0, '°', V => { ActiveLayer.strataStrike = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Bedding Dip Angle', 0, 45, 1, ActiveLayer.strataDip ?? 14, 0, '°', V => { ActiveLayer.strataDip = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Bed Colour Strength', 0.0, 1.0, 0.02, ActiveLayer.strataColorStrength ?? 0.85, 2, 'w', V => { ActiveLayer.strataColorStrength = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Rock Hardness', 0.1, 1.0, 0.02, ActiveLayer.rockHardness ?? 0.65, 2, 'h', V => { ActiveLayer.rockHardness = V; SyncSim(); }));
        }
        else if (ActiveLayer.type === 'sim-hydraulic')
        {
            const SyncSim = () => { const S = this._ensureRegionGpuSim(Region, false); if (S) SyncGpuEngineFromRegionStack(Region, S, this.gpuSim); };
            GenGroup.Body.appendChild(MakeSliderPillRow('Rain Intensity', 0.0, 1.5, 0.02, ActiveLayer.rainIntensity ?? 0.55, 2, '×', V => { ActiveLayer.rainIntensity = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Erosion Rate', 0.0, 1.5, 0.02, ActiveLayer.erosionRate ?? 0.55, 2, '×', V => { ActiveLayer.erosionRate = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Hydraulic Downcutting', 0.0, 1.5, 0.02, ActiveLayer.hydraulicDowncut ?? 0.65, 2, '×', V => { ActiveLayer.hydraulicDowncut = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Sediment Capacity', 0.0, 1.5, 0.02, ActiveLayer.sedimentCarry ?? 0.60, 2, '×', V => { ActiveLayer.sedimentCarry = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Evaporation Rate', 0.0, 1.0, 0.02, ActiveLayer.evaporation ?? 0.25, 2, '×', V => { ActiveLayer.evaporation = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Particle Budget', 1024, 32768, 1024, ActiveLayer.particleCount ?? 16384, 0, '#', V => { ActiveLayer.particleCount = V; SyncSim(); }));
        }
        else if (ActiveLayer.type === 'sim-cryo-frost')
        {
            const SyncSim = () => { const S = this._ensureRegionGpuSim(Region, false); if (S) SyncGpuEngineFromRegionStack(Region, S, this.gpuSim); };
            GenGroup.Body.appendChild(MakeSliderPillRow('Snowline Elevation', 0.05, 1.0, 0.02, ActiveLayer.snowline ?? 0.55, 2, 'h', V => { ActiveLayer.snowline = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Snowfall Rate', 0.0, 1.5, 0.02, ActiveLayer.snowfallRate ?? 0.45, 2, '×', V => { ActiveLayer.snowfallRate = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Glacier Creep Strength', 0.0, 1.2, 0.02, ActiveLayer.glacierStrength ?? 0.42, 2, '×', V => { ActiveLayer.glacierStrength = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Summer Melt Rate', 0.0, 1.2, 0.02, ActiveLayer.iceMeltRate ?? 0.25, 2, '×', V => { ActiveLayer.iceMeltRate = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Frost Shatter Intensity', 0.0, 1.5, 0.02, ActiveLayer.frostIntensity ?? 0.55, 2, '×', V => { ActiveLayer.frostIntensity = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Frost Crack Depth', 0.0, 1.2, 0.02, ActiveLayer.frostCrackDepth ?? 0.45, 2, 'm', V => { ActiveLayer.frostCrackDepth = V; SyncSim(); }));
        }
        else if (ActiveLayer.type === 'sim-wind')
        {
            const SyncSim = () => { const S = this._ensureRegionGpuSim(Region, false); if (S) SyncGpuEngineFromRegionStack(Region, S, this.gpuSim); };
            GenGroup.Body.appendChild(MakeSliderPillRow('Wind Speed', 0.0, 1.5, 0.02, ActiveLayer.windSpeed ?? 0.55, 2, '×', V => { ActiveLayer.windSpeed = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Wind Azimuth', 0, 360, 2, ActiveLayer.windAzimuth ?? 35, 0, '°', V => { ActiveLayer.windAzimuth = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSelectRow('Wind Shift Regime', [
                ['Steady Unidirectional (0)', 0],
                ['Bimodal Seasonal Flip (1)', 1],
                ['Oscillating Storm Swings (2)', 2],
                ['Multi-Directional Vortex (3)', 3]
            ], ActiveLayer.windShiftMode ?? 1, Val => { ActiveLayer.windShiftMode = Number(Val); SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Aeolian Abrasion Rate', 0.0, 1.5, 0.02, ActiveLayer.windErosionRate ?? 0.50, 2, '×', V => { ActiveLayer.windErosionRate = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Dune Deposition', 0.0, 1.5, 0.02, ActiveLayer.windDeposition ?? 0.55, 2, '×', V => { ActiveLayer.windDeposition = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Deflation Hollows', 0.0, 1.5, 0.02, ActiveLayer.windDeflation ?? 0.40, 2, '×', V => { ActiveLayer.windDeflation = V; SyncSim(); }));
        }
        else if (ActiveLayer.type === 'sim-thermal-fracture')
        {
            const SyncSim = () => { const S = this._ensureRegionGpuSim(Region, false); if (S) SyncGpuEngineFromRegionStack(Region, S, this.gpuSim); };
            GenGroup.Body.appendChild(MakeSliderPillRow('Talus Angle of Repose', 18, 52, 1, ActiveLayer.talusAngle ?? 34, 0, '°', V => { ActiveLayer.talusAngle = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Thermal Scree Rate', 0.0, 1.5, 0.02, ActiveLayer.thermalRate ?? 0.55, 2, '×', V => { ActiveLayer.thermalRate = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Exfoliation Spalling', 0.0, 1.2, 0.02, ActiveLayer.exfoliationRate ?? 0.45, 2, '×', V => { ActiveLayer.exfoliationRate = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Fault Weakness', 0.0, 1.0, 0.02, ActiveLayer.faultWeakness ?? 0.35, 2, 'w', V => { ActiveLayer.faultWeakness = V; SyncSim(); }));
        }
        else if (ActiveLayer.type === 'sim-chemical')
        {
            const SyncSim = () => { const S = this._ensureRegionGpuSim(Region, false); if (S) SyncGpuEngineFromRegionStack(Region, S, this.gpuSim); };
            GenGroup.Body.appendChild(MakeSliderPillRow('Master Chem Rate', 0.0, 1.5, 0.02, ActiveLayer.chemRate ?? 0.50, 2, '×', V => { ActiveLayer.chemRate = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Iron Rust Oxidation', 0.0, 1.5, 0.02, ActiveLayer.chemRust ?? 0.65, 2, '×', V => { ActiveLayer.chemRust = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Copper Patina', 0.0, 1.5, 0.02, ActiveLayer.chemCopper ?? 0.35, 2, '×', V => { ActiveLayer.chemCopper = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Karst Dissolution', 0.0, 1.5, 0.02, ActiveLayer.chemDissolution ?? 0.45, 2, '×', V => { ActiveLayer.chemDissolution = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Evaporite Salt Crust', 0.0, 1.5, 0.02, ActiveLayer.chemSalt ?? 0.35, 2, '×', V => { ActiveLayer.chemSalt = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Desert Varnish', 0.0, 1.5, 0.02, ActiveLayer.chemVarnish ?? 0.40, 2, '×', V => { ActiveLayer.chemVarnish = V; SyncSim(); }));
        }
        else if (ActiveLayer.type === 'rock-placement')
        {
            const SyncSim = () => { const S = this._ensureRegionGpuSim(Region, false); if (S) SyncGpuEngineFromRegionStack(Region, S, this.gpuSim); };
            GenGroup.Body.appendChild(MakeSliderPillRow('Boulder Density', 0.0, 1.0, 0.02, ActiveLayer.boulderDensity ?? 0.65, 2, '×', V => { ActiveLayer.boulderDensity = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Boulder Scale', 0.4, 2.5, 0.05, ActiveLayer.boulderScale ?? 1.10, 2, '×', V => { ActiveLayer.boulderScale = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Cliff Calving Rate', 0.0, 1.0, 0.02, ActiveLayer.rockfallRate ?? 0.38, 2, '×', V => { ActiveLayer.rockfallRate = V; SyncSim(); }));
            GenGroup.Body.appendChild(MakeSliderPillRow('Bedrock Outcrop Count', 0, 48, 2, ActiveLayer.outcropCount ?? 18, 0, '#', V => { ActiveLayer.outcropCount = V; SyncSim(); }));
        }

        if (['landform_primitive', 'multifractal', 'ridged', 'voronoi', 'billow'].includes(ActiveLayer.type))
        {
            const SeedRow = MakeEl('div', 'studio-btn-row');
            const SeedBtn = MakeEl('button', 'button', `Randomize Seed (#${ActiveLayer.seed})`);
            SeedBtn.type = 'button';
            SeedBtn.addEventListener('click', () =>
            {
                this.pushUndoSnapshot();
                ActiveLayer.seed = Math.floor(1000 + Math.random() * 89000);
                TriggerLive();
                TriggerCommit();
                this.rebuildInspector();
            });
            SeedRow.appendChild(SeedBtn);
            GenGroup.Body.appendChild(SeedRow);
        }

        Content.appendChild(GenGroup.Group);
        if (GenGroup._extraPlaceCard) Content.appendChild(GenGroup._extraPlaceCard);
    }

    /*--------------------------------------------------------------------------------------------------------------------------------------
                                     TAB 2: DEDICATED 3D SPLINE & XYZ UP/DOWN GIZMO AUTHORING TAB
    --------------------------------------------------------------------------------------------------------------------------------------*/
    _buildSplineInspectorTab(Content, Region)
    {
        const CreateCard = MakePropertyGroup('Create 3D Spline Landforms', 'Spline', '3D GIZMO', true,
            'Add a 3D Spline Layer, click any numbered knot in 3D, and drag the Green Y ↕ Gizmo arrow UP or DOWN (or Shift+Click terrain to add knots).');

        const AddBtns = MakeEl('div', 'studio-btn-row');
        const B1 = MakeEl('button', 'button export-button', '+ Graded Ramp / Ridge');
        B1.type = 'button';
        B1.addEventListener('click', () => this.addNew3DSplineLayer('grade', '3D Graded Spline Ramp'));

        const B2 = MakeEl('button', 'button', '+ 3D Rock Arch Bridge');
        B2.type = 'button';
        B2.addEventListener('click', () => this.addNew3DSplineLayer('arch3d', '3D Rock Arch Bridge'));

        const B2b = MakeEl('button', 'button', '+ 3D Mountain Tunnel');
        B2b.type = 'button';
        B2b.addEventListener('click', () => this.addNew3DSplineLayer('tunnel', '3D Mountain Tunnel Bore'));

        const B3 = MakeEl('button', 'button', '+ Place Knots on Terrain (K)');
        B3.type = 'button';
        B3.addEventListener('click', () =>
        {
            if (this.workspaceMode === '2d') this.setWorkspaceMode('split');
            this.select3DTool('spline-add');
        });
        AddBtns.append(B1, B2);
        CreateCard.Body.append(AddBtns);
        const PlaceWrap = MakeEl('div', 'studio-btn-row');
        PlaceWrap.append(B2b, B3);
        CreateCard.Body.appendChild(PlaceWrap);
        Content.appendChild(CreateCard.Group);

        // Find active spline layer on Region
        let SplineLayer = Region.stack.find(L => L.id === this.activeLayerId && L.type === 'spline')
                       || Region.stack.find(L => L.id === this.view3D.activeSplineLayerId && L.type === 'spline')
                       || Region.stack.find(L => L.type === 'spline');

        if (!SplineLayer) return;
        this.view3D.activeSplineLayerId = SplineLayer.id;
        this.activeLayerId = SplineLayer.id;

        const TriggerSpline = () =>
        {
            EvaluateTerrainRegion(this.world, Region, SplineLayer.id);
            Region.meshDirty = true;
            this.map2D.invalidateRegionPreview(Region.id);
            this.map2D.requestRedraw();
        };

        // Selected Knot 3D XYZ (Up/Down Y) Gizmo Inspector Card
        const KnotCount = SplineLayer.points.length;
        const KIdx = Clamp(this.view3D.selectedKnotIndex | 0, 0, Math.max(0, KnotCount - 1));
        this.view3D.selectedKnotIndex = KIdx;
        const Knot = SplineLayer.points[KIdx];

        if (Knot)
        {
            const KnotGroup = MakePropertyGroup(`Selected Knot #${KIdx + 1} · 3D Gizmo`, 'Gizmo', `OF ${KnotCount}`, true,
                'Drag the Green Y ↕ arrow in the 3D viewport or scrub Elevation Y below to move this spline point up/down.');

            // Y Elevation (Up / Down) SliderPill!
            const CurY = Number.isFinite(Knot[2]) ? Knot[2] : this.view3D.sampleTerrainSurfaceY(Region, Knot[0], Knot[1]);
            const YRow = MakeSliderPillRow('Knot Elevation Y (Up / Down ↕)', -60, 520, 0.5, CurY, 1, 'm', V =>
            {
                Knot[2] = V;
                TriggerSpline();
            }, () => this.rebuildInspector());
            this._activeKnotYSlider = YRow;
            KnotGroup.Body.appendChild(YRow);

            const B = Region.bounds;
            KnotGroup.Body.appendChild(MakeSliderPillRow('Knot World X (East / West)', B.x - 400, B.x + B.width + 400, 1, Knot[0], 0, 'm', V =>
            {
                Knot[0] = Math.round(V);
                TriggerSpline();
            }, () => this.rebuildInspector()));

            KnotGroup.Body.appendChild(MakeSliderPillRow('Knot World Z (North / South)', B.z - 400, B.z + B.depth + 400, 1, Knot[1], 0, 'm', V =>
            {
                Knot[1] = Math.round(V);
                TriggerSpline();
            }, () => this.rebuildInspector()));

            const KnotActions = MakeEl('div', 'studio-btn-row');
            const BtnSnapGround = MakeEl('button', 'button', 'Snap Y to Terrain');
            BtnSnapGround.type = 'button';
            BtnSnapGround.addEventListener('click', () =>
            {
                this.pushUndoSnapshot();
                Knot[2] = Math.round(this.view3D.sampleTerrainSurfaceY(Region, Knot[0], Knot[1]) * 10) / 10;
                TriggerSpline();
                this.rebuildInspector();
            });

            const BtnRaise25 = MakeEl('button', 'button', 'Y +25 m ↑');
            BtnRaise25.type = 'button';
            BtnRaise25.addEventListener('click', () =>
            {
                this.pushUndoSnapshot();
                Knot[2] = Math.round(((Knot[2] ?? 20) + 25) * 10) / 10;
                TriggerSpline();
                this.rebuildInspector();
            });

            const BtnLower25 = MakeEl('button', 'button', 'Y −25 m ↓');
            BtnLower25.type = 'button';
            BtnLower25.addEventListener('click', () =>
            {
                this.pushUndoSnapshot();
                Knot[2] = Math.round(((Knot[2] ?? 20) - 25) * 10) / 10;
                TriggerSpline();
                this.rebuildInspector();
            });

            const BtnDelKnot = MakeEl('button', 'button', 'Delete Knot');
            BtnDelKnot.type = 'button';
            BtnDelKnot.disabled = KnotCount <= 2;
            BtnDelKnot.addEventListener('click', () =>
            {
                if (SplineLayer.points.length <= 2) return;
                this.pushUndoSnapshot();
                SplineLayer.points.splice(KIdx, 1);
                this.view3D.selectedKnotIndex = Math.max(0, KIdx - 1);
                TriggerSpline();
                this.rebuildInspector();
            });

            KnotActions.append(BtnRaise25, BtnLower25, BtnSnapGround, BtnDelKnot);
            KnotGroup.Body.appendChild(KnotActions);

            // Clickable list of all knots on this spline
            const KList = MakeEl('div', 'knot-list');
            SplineLayer.points.forEach((Pt, Idx) =>
            {
                const Row = MakeEl('div', 'knot-chip-row' + (Idx === KIdx ? ' active' : ''));
                const Wy = Number.isFinite(Pt[2]) ? Pt[2] : 0;
                Row.append(
                    MakeEl('span', 'knot-badge', String(Idx + 1)),
                    MakeEl('span', 'knot-coords', `X ${Pt[0]} m · Z ${Pt[1]} m`),
                    MakeEl('span', 'knot-elev-pill', `Y ${Wy >= 0 ? '+' : ''}${Wy.toFixed(1)} m`)
                );
                Row.addEventListener('click', () =>
                {
                    this.view3D.selectedKnotIndex = Idx;
                    this.select3DTool('spline');
                    this.rebuildInspector();
                });
                KList.appendChild(Row);
            });
            KnotGroup.Body.appendChild(KList);
            Content.appendChild(KnotGroup.Group);
        }

        // Spline Corridor Profile Card
        const ProfGroup = MakePropertyGroup(`${SplineLayer.name} · Profile`, 'Sliders', SplineLayer.splineMode.toUpperCase(), true);
        ProfGroup.Body.appendChild(MakeSelectRow('Spline Landform Mode', SPLINE_MODES, SplineLayer.splineMode || 'grade', Val =>
        {
            this.pushUndoSnapshot();
            SplineLayer.splineMode = Val;
            TriggerSpline();
            this.refreshChrome();
            this.rebuildInspector();
        }));
        ProfGroup.Body.appendChild(MakeSliderPillRow('Corridor Width', 16, 380, 2, SplineLayer.width, 0, 'm', V => { SplineLayer.width = V; TriggerSpline(); }));
        ProfGroup.Body.appendChild(MakeSliderPillRow(
            SplineLayer.splineMode === 'arch3d' ? 'Arch Tube Thickness'
                : (SplineLayer.splineMode === 'tunnel' ? 'Tunnel Arch Clearance' : 'Height / Carve Depth'),
            4, 220, 2, SplineLayer.amount, 0, 'm', V => { SplineLayer.amount = V; TriggerSpline(); }
        ));
        ProfGroup.Body.appendChild(MakeSliderPillRow('Bank Smoothness', 0.05, 1.0, 0.02, SplineLayer.bankSmooth, 2, 'w', V => { SplineLayer.bankSmooth = V; TriggerSpline(); }));
        ProfGroup.Body.appendChild(MakeSliderPillRow('Natural Meander', 0.0, 0.8, 0.02, SplineLayer.meander, 2, 'w', V => { SplineLayer.meander = V; TriggerSpline(); }));
        Content.appendChild(ProfGroup.Group);
    }

    /*--------------------------------------------------------------------------------------------------------------------------------------
                                          TAB 3: THIN-SLAB SDF ARCHITECTURE SETTINGS
    --------------------------------------------------------------------------------------------------------------------------------------*/
    _buildThinSlabInspectorTab(Content, Region)
    {
        const SlabGroup = MakePropertyGroup('Thin-Slab SDF Geometry', 'Boxes', 'SPACE-EFFICIENT', true,
            '2D masks initialize as a thin flat wafer near sea level and build upward — zero SDF space or triangles wasted deep under the ocean.');

        const MaskOpts = [['All Visible 2D Masks (Union)', '__all__']];
        for (const M of this.world.maskLayers) MaskOpts.push([M.name, M.id]);
        SlabGroup.Body.appendChild(MakeSelectRow('Linked 2D Mask Source', MaskOpts, Region.maskLayerId || '__all__', Val =>
        {
            this.pushUndoSnapshot();
            Region.maskLayerId = Val === '__all__' ? null : Val;
            EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
            Region.meshDirty = true;
            this.map2D.invalidateRegionPreview(Region.id);
            this.refreshChrome();
        }));

        SlabGroup.Body.appendChild(MakeSliderPillRow('SDF Grid Resolution', 64, 224, 8, Region.resolution, 0, 'res', V =>
        {
            Region.resolution = V;
            Region.dirty = true;
            this._scheduleDirtyRegionsEvaluation();
        }, () => { this._evaluateDirtyRegionsNow(); this.refreshChrome(); }));

        SlabGroup.Body.appendChild(MakeSliderPillRow('Base Flat Surface Elev', -2.0, 35.0, 0.5, Region.baseElevation, 1, 'm', V =>
        {
            Region.baseElevation = V;
            Region.dirty = true;
            this._scheduleDirtyRegionsEvaluation();
        }));

        SlabGroup.Body.appendChild(MakeSliderPillRow('Thin Underside Wafer', 2.0, 22.0, 0.5, Region.slabThickness, 1, 'm', V =>
        {
            Region.slabThickness = V;
            Region.dirty = true;
            this._scheduleDirtyRegionsEvaluation();
        }, () => this.refreshChrome()));

        SlabGroup.Body.appendChild(MakeSliderPillRow('Shoreline Bevel (0 = Cliff)', 0.0, 65.0, 1.0, Region.shorelineBevel, 0, 'm', V =>
        {
            Region.shorelineBevel = V;
            Region.dirty = true;
            this._scheduleDirtyRegionsEvaluation();
        }));

        Content.appendChild(SlabGroup.Group);

        // Large-World -> Manageable Sub-World Partitioner & Seamless Border Stitching Card!
        const PartGroup = MakePropertyGroup('Large-World Sub-World Partitioner', 'Scan', 'MULTI-TILE', true,
            'Split a large continent mask into small, manageable Terrain sub-worlds so each tile can be sculpted & simulated 1-by-1 with seamless stitched borders.');

        PartGroup.Body.appendChild(MakeSliderPillRow('Sub-World Tile Span', 600, 2600, 50, this.partitionTileSizeM, 0, 'm', V =>
        {
            this.partitionTileSizeM = V;
        }));

        PartGroup.Body.appendChild(MakeSelectRow('Adjacent Border Seam Lock', [
            ['ON · Auto-Stitch Shared Sub-World Seams', 'on'],
            ['OFF · Independent Raw Tile Edges', 'off']
        ], Region.seamLock !== false ? 'on' : 'off', Val =>
        {
            Region.seamLock = Val === 'on';
            if (Region.seamLock) StitchAdjacentRegionBorders(this.world);
            else EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
            Region.meshDirty = true;
            this._scheduleAutosave();
        }));

        const PartBtns = MakeEl('div', 'studio-btn-row');
        const BtnPartition = MakeEl('button', 'button export-button', 'Partition Mask → Sub-Worlds');
        BtnPartition.type = 'button';
        BtnPartition.addEventListener('click', () =>
        {
            const TargetMask = (Region.maskLayerId && this.world.getMaskLayer(Region.maskLayerId))
                || this.world.getMaskLayer(this.map2D.activeMaskLayerId)
                || this.world.maskLayers[0];
            if (!TargetMask) return;
            this.pushUndoSnapshot();
            const SubTiles = this.world.partitionMaskIntoSubRegions(TargetMask, {
                tileSizeM: this.partitionTileSizeM,
                resolution: Region.resolution,
                templateRegion: Region
            });
            if (SubTiles.length > 0)
            {
                for (const T of SubTiles)
                {
                    EvaluateTerrainRegion(this.world, T);
                    T.meshDirty = true;
                }
                StitchAdjacentRegionBorders(this.world, SubTiles);
                this._setRegionSelection(SubTiles[0].id, SubTiles.map(T => T.id));
                this.map2D.invalidateMaskCache();
                this.map2D.frameAllRegions();
                this.view3D.frameVisibleWorld();
                this._scheduleAutosave();
            }
        });

        const BtnStitchNow = MakeEl('button', 'button', 'Stitch Borders Now');
        BtnStitchNow.type = 'button';
        BtnStitchNow.addEventListener('click', () =>
        {
            StitchAdjacentRegionBorders(this.world);
            for (const R of this.world.regions) this.map2D.invalidateRegionPreview(R.id);
            this.map2D.requestRedraw();
            this._scheduleAutosave();
        });

        PartBtns.append(BtnPartition, BtnStitchNow);
        PartGroup.Body.appendChild(PartBtns);
        Content.appendChild(PartGroup.Group);
    }

    /*--------------------------------------------------------------------------------------------------------------------------------------
                                      TAB 4: STAGE LIGHTING, OCEAN & TRIANGLE MESH EXPORT
    --------------------------------------------------------------------------------------------------------------------------------------*/
    _buildStageAndExportTab(Content, _Region)
    {
        const LightGroup = MakePropertyGroup('Stage Exposure & Ocean', 'Sun', 'ACES FILMIC', true,
            'Calibrated non-blinding dark-studio lighting with ACES filmic tonemapping.');

        LightGroup.Body.appendChild(MakeSelectRow('Sky & Atmosphere Theme', [
            ['Obsidian Studio (Default Dark)', 0],
            ['Warm Coastal Dusk', 1],
            ['Soft Twilight Daylight', 2]
        ], this.view3D.atmosphereMode, Val =>
        {
            this.view3D.atmosphereMode = Number(Val);
            const DockSel = document.getElementById('dock-atmos-select');
            if (DockSel) DockSel.value = String(Val);
        }));

        LightGroup.Body.appendChild(MakeSliderPillRow('Scene Exposure', 0.35, 1.65, 0.02, this.view3D.exposure, 2, 'ev', V =>
        {
            this.view3D.exposure = V;
            const ExpRange = document.getElementById('dock-exposure-range');
            const ExpVal = document.getElementById('dock-exposure-val');
            if (ExpRange) { ExpRange.value = String(V); ExpRange.style.setProperty('--fill', `${(((V - 0.35) / 1.30) * 100).toFixed(1)}%`); }
            if (ExpVal) ExpVal.textContent = V.toFixed(2);
        }));

        LightGroup.Body.appendChild(MakeSliderPillRow('World Sea Level', -35, 55, 0.5, this.world.seaLevel, 1, 'm', V =>
        {
            this.world.seaLevel = V;
            for (const R of this.world.regions) R.dirty = true;
            this._scheduleDirtyRegionsEvaluation();
        }));

        LightGroup.Body.appendChild(MakeSliderPillRow('Ocean Wave Height', 0.0, 4.5, 0.05, this.view3D.waveAmplitude, 2, 'm', V => { this.view3D.waveAmplitude = V; }));
        LightGroup.Body.appendChild(MakeSelectRow('3D Inland Lakes & Trunk Rivers', [
            ['Visible (Priority-Flood Closed Basins + Rivers)', 'on'],
            ['Hidden (Dry Basins & Channels Only)', 'off']
        ], this.view3D.showInlandWater ? 'on' : 'off', Val =>
        {
            this.view3D.showInlandWater = Val === 'on';
        }));
        LightGroup.Body.appendChild(MakeSliderPillRow('Sun Azimuth', 0, 360, 1, this.view3D.sunAzimuthDeg, 0, '°', V => { this.view3D.sunAzimuthDeg = V; }));
        LightGroup.Body.appendChild(MakeSliderPillRow('Sun Elevation', 6, 85, 1, this.view3D.sunElevationDeg, 0, '°', V => { this.view3D.sunElevationDeg = V; }));
        Content.appendChild(LightGroup.Group);

        const ExpGroup = MakePropertyGroup('Triangle Mesh & World Export', 'Download', '.OBJ / .STL', true,
            'Converts visible Thin-Slab SDF terrains (including 3D overhang arches & underside wafer) into watertight triangles.');
        const ExpBtns = MakeEl('div', 'studio-btn-row');
        const BtnObj = MakeEl('button', 'button export-button', 'Export .OBJ Triangles');
        BtnObj.type = 'button';
        BtnObj.addEventListener('click', () => this._exportObj());

        const BtnStl = MakeEl('button', 'button', 'Export Binary .STL');
        BtnStl.type = 'button';
        BtnStl.addEventListener('click', () => this._exportStl());

        ExpBtns.append(BtnObj, BtnStl);
        ExpGroup.Body.appendChild(ExpBtns);
        Content.appendChild(ExpGroup.Group);
    }

    /*======================================================================================================================================
                            SIMULATION — 100% PURE-GPU EROSION CONTROLS (ZERO CPU SIMULATION!)
    ======================================================================================================================================*/
    _simTargetRegions()
    {
        if (this.gpuSim.scope === 'simultaneous' || this.sim.shareWeather)
        {
            // Simultaneous mode: if 2+ regions are selected, simulate those; else simulate ALL enabled bounded regions.
            const Selected = this.world.regions.filter(R => this.selectedRegionIds.has(R.id) && R.enabled !== false);
            if (Selected.length >= 2) return Selected;
            return this.world.regions.filter(R => R.enabled !== false && (!R.runtime || R.runtime.hasLand !== false));
        }
        // Solo 1-at-a-time: only the active bounded region simulates.
        const Solo = this.world.getRegion?.(this.activeRegionId) || this.world.regions.find(R => R.id === this.activeRegionId);
        return Solo ? [Solo] : [this.world.regions[0]].filter(Boolean);
    }

    _setGpuSimScope(Scope)
    {
        const Next = Scope === 'simultaneous' || Scope === 'shared' ? 'simultaneous' : 'solo';
        this.gpuSim.scope = Next;
        this.sim.shareWeather = (Next === 'simultaneous');
        const Sel = document.getElementById('sim-scope-select');
        if (Sel) Sel.value = Next;
        if (this.gpuSim.playing)
        {
            const Targets = this._simTargetRegions();
            const TargetIds = new Set(Targets.map(R => R.id));
            const Leader = Targets[0] ? this._ensureRegionGpuSim(Targets[0], true, { previewOnly: false }) : null;
            for (const R of Targets)
            {
                const Sim = this._ensureRegionGpuSim(R, true, { previewOnly: false });
                if (!Sim) continue;
                SyncGpuEngineFromRegionStack(R, Sim, this.gpuSim);
                if (Next === 'simultaneous' && Leader && Sim !== Leader) Sim.syncClockFrom(Leader);
                Sim.playing = true;
            }
            for (const R of this.world.regions)
            {
                if (TargetIds.has(R.id)) continue;
                const Sim = this.view3D.getRegionSimEngine(R.id);
                if (Sim) Sim.playing = false;
            }
        }
        this._refreshGpuSimUi();
        this._simRefreshHud();
    }

    _setRenderMode(Mode)
    {
        const Next = Mode === 'sdf-raymarch' ? 'sdf-raymarch' : 'fidelity5079';
        this.gpuSim.renderMode = Next;
        if (this.view3D) this.view3D.renderMode = Next;
        const Sel = document.getElementById('render-mode-select');
        if (Sel) Sel.value = Next;
        if (Next === 'fidelity5079')
        {
            for (const R of this.world.regions)
            {
                if (R.enabled !== false && R.runtime?.hasLand !== false)
                {
                    this._ensureRegionGpuSim(R, true, { previewOnly: true });
                }
            }
        }
    }

    _setGpuSimBrushMode(Mode)
    {
        const Allowed = ['orbit', 'cloudburst', 'raise', 'carve'];
        const Next = Allowed.includes(Mode) ? Mode : 'orbit';
        this.gpuSim.brushMode = Next;
        if (this.view3D)
        {
            if (Next === 'orbit')
            {
                if (['sim-cloudburst', 'sim-raise', 'sim-carve'].includes(this.view3D.tool3D))
                {
                    this.view3D.tool3D = 'spline';
                }
            }
            else
            {
                this.view3D.tool3D = `sim-${Next}`;
                this.view3D.sculptRadiusM = this.gpuSim.brushRadius || 48;
            }
        }
        this._syncAllRegionGpuSims(false);
    }

    _invalidateRegionGpuSim(Region, ReuploadIfIdle = true)
    {
        if (!Region || !this.view3D) return;
        const Sim = this.view3D.getRegionSimEngine(Region.id);
        if (!Sim) return;
        if (ReuploadIfIdle && !Sim.playing && Sim.stepCount === 0 && Region.runtime?.hasLand)
        {
            SyncGpuEngineFromRegionStack(Region, Sim, this.gpuSim);
            Sim.uploadFromRegionRuntime(Region, { previewOnly: !Sim.simBuffersReady });
        }
        else
        {
            Sim.hasGpuSourceFromRegion = false;
        }
    }

    _simStepDays(Days)
    {
        const Targets = this._simTargetRegions();
        if (!Targets.length) return;
        const StepsPerYear = Math.max(12, this.gpuSim.climateStepsPerYear || 240);
        const Steps = Math.max(1, Math.round((Math.max(1, Days) / 365.0) * StepsPerYear));
        const Leader = this._ensureRegionGpuSim(Targets[0], true, { previewOnly: false });
        for (const R of Targets)
        {
            const Sim = this._ensureRegionGpuSim(R, true, { previewOnly: false });
            if (!Sim) continue;
            SyncGpuEngineFromRegionStack(R, Sim, this.gpuSim);
            if (this.gpuSim.scope === 'simultaneous' && Leader && Sim !== Leader) Sim.syncClockFrom(Leader);
            const WasPlaying = Sim.playing;
            Sim.playing = true;
            // Batch in slices of 16 so large day steps stay smooth
            let Rem = Steps;
            while (Rem > 0)
            {
                const Chunk = Math.min(16, Rem);
                Sim.step(Chunk, { forceSyncTelemetry: Rem === Chunk && R === Targets[0] });
                Sim.stepBoulderPhysics(0.016 * Chunk);
                Rem -= Chunk;
            }
            Sim.playing = WasPlaying;
        }
        this._refreshGpuSimUi();
        this._simRefreshHud();
    }

    _simBakeYears(Years)
    {
        if (this.gpuSim._bakeJob && !this.gpuSim._bakeJob.done)
        {
            this.gpuSim._bakeJob.cancelled = true;
            return;
        }
        const Targets = this._simTargetRegions();
        if (!Targets.length) return;
        const StepsPerYear = Math.max(12, this.gpuSim.climateStepsPerYear || 240);
        const TotalSteps = Math.max(1, Math.round(Clamp(Years, 0.25, 200) * StepsPerYear));
        this.gpuSim.playing = false;
        this.sim.playing = false;
        const Leader = this._ensureRegionGpuSim(Targets[0], true, { previewOnly: false });
        for (const R of Targets)
        {
            const Sim = this._ensureRegionGpuSim(R, true, { previewOnly: false });
            if (!Sim) continue;
            SyncGpuEngineFromRegionStack(R, Sim, this.gpuSim);
            Sim.uploadFromRegionRuntime(R, { previewOnly: false });
            if (this.gpuSim.scope === 'simultaneous' && Leader && Sim !== Leader) Sim.syncClockFrom(Leader);
            Sim.playing = true;
        }

        const Job = { targets: Targets, doneSteps: 0, totalSteps: TotalSteps, years: Years, cancelled: false, done: false };
        this.gpuSim._bakeJob = Job;
        const PerFrame = this.view3D?._isSoftwareGl ? 4 : Math.max(4, Math.floor(16 / Math.max(1, Targets.length)));

        const Pump = () =>
        {
            if (Job.cancelled)
            {
                Job.done = true;
                this.gpuSim._bakeJob = null;
                for (const R of Job.targets)
                {
                    const S = this.view3D?.getRegionSimEngine(R.id);
                    if (S) S.playing = false;
                }
                this._refreshGpuSimUi();
                this._simRefreshHud();
                if (this.inspectorTab === 'sim') this.rebuildInspector();
                return;
            }
            const Chunk = Math.min(PerFrame, Job.totalSteps - Job.doneSteps);
            const IsFinal = (Job.doneSteps + Chunk) >= Job.totalSteps;
            const Lead = this.view3D?.getRegionSimEngine(Job.targets[0].id);
            for (const R of Job.targets)
            {
                const S = this.view3D?.getRegionSimEngine(R.id);
                if (!S) continue;
                if (this.gpuSim.scope === 'simultaneous' && Lead && S !== Lead) S.syncClockFrom(Lead);
                S.step(Chunk, { skipTelemetry: !IsFinal, forceSyncTelemetry: IsFinal && R === Job.targets[0] });
                S.stepBoulderPhysics(0.016 * Chunk);
                if (IsFinal) S.playing = false;
            }
            Job.doneSteps += Chunk;
            this._refreshGpuSimUi();
            this._simRefreshHud();
            if (!IsFinal)
            {
                requestAnimationFrame(Pump);
            }
            else
            {
                Job.done = true;
                this.gpuSim._bakeJob = null;
                this.refreshChrome();
                if (this.inspectorTab === 'sim') this.rebuildInspector();
            }
        };
        requestAnimationFrame(Pump);
    }

    _simReset()
    {
        if (this.gpuSim._bakeJob) this.gpuSim._bakeJob.cancelled = true;
        this.sim.playing = false;
        this.gpuSim.playing = false;
        const Targets = this._simTargetRegions();
        for (const R of Targets)
        {
            const Sim = this._ensureRegionGpuSim(R, true, { previewOnly: false });
            if (!Sim) continue;
            Sim.playing = false;
            SyncGpuEngineFromRegionStack(R, Sim, this.gpuSim);
            if (!R.runtime || R.dirty) EvaluateTerrainRegion(this.world, R, this.activeLayerId);
            Sim.uploadFromRegionRuntime(R, { previewOnly: false });
            this.map2D.invalidateRegionPreview(R.id);
        }
        this._refreshGpuSimUi();
        this._simRefreshHud();
    }

    _simRefreshHud()
    {
        const Set = (Id, Txt) => { const E = document.getElementById(Id); if (E) E.textContent = Txt; };
        const Reg = this.getActiveRegion();
        const Sim = Reg ? this.view3D?.getRegionSimEngine(Reg.id) : null;
        const T = Sim?.telemetry;
        const Targets = this._simTargetRegions();
        const ClimState = Sim
            ? Sim._getSeasonalClimate()
            : seasonalClimateAt({
                seasonalClimateMode: this.gpuSim.climateEnabled ? 1 : 0,
                climateRegime: climateRegimeFor(this.gpuSim.climateRegimeId).code,
                climateLatitudeDeg: this.gpuSim.latitudeDeg,
                climateStartDayOfYear: this.gpuSim.startDay
            }, 0, 4029);

        if (ClimState)
        {
            Set('sim-hud-date', `Day ${Math.round(ClimState.dayOfYear || 1)} · Year ${ClimState.year || 1}`);
            Set('sim-hud-season', this.gpuSim.climateEnabled ? (ClimState.seasonName || 'Season') : 'All-Process');
            Set('sim-hud-temp', `${(ClimState.temperatureC ?? 0).toFixed(1)} °C`);
            const RainX = (ClimState.rainFactor ?? 1.0).toFixed(2);
            const SnowX = (ClimState.snowFactor ?? 1.0).toFixed(2);
            Set('sim-hud-precip', `Rain ×${RainX} · Snow ×${SnowX}`);
            const Az = Math.round(Sim?.params?.windAzimuth ?? 35);
            const Spd = (Sim?.params?.windSpeed ?? 0.5).toFixed(2);
            Set('sim-hud-wind', `${Spd} @ ${Az}°`);
            Set('sim-hud-regime', ClimState.regime?.label || climateRegimeFor(this.gpuSim.climateRegimeId).label);
        }
        if (T)
        {
            Set('sim-hud-stats', `Eroded ${(T.erodedVolumeM3 || 0).toLocaleString()} m³ · Talus ${(T.coarseSedM3 || 0).toLocaleString()} m³ · Boulders ${T.boulders || 0}`);
            const EffP = T.effectiveParticles || T.particles || this.gpuSim.particleCount;
            const StepsPerYr = Math.max(12, this.gpuSim.climateStepsPerYear || 240);
            const SimDays = Math.round(((T.steps || 0) / StepsPerYr) * 365);
            Set('sim-hud-day', `${T.steps || 0} GPU st (~${SimDays}d) · ${EffP.toLocaleString()} ptcls`);
        }
        Set('sim-hud-mode', this.gpuSim.scope === 'simultaneous'
            ? `Simultaneous GPU · ${Targets.length} terrain${Targets.length === 1 ? '' : 's'}`
            : 'Solo GPU · 1-at-a-time');
    }

    _populateMapLensOptions()
    {
        const GroupEl = document.getElementById('lens-map-group');
        if (!GroupEl) return;
        for (const Meta of DATA_MAP_CATALOG)
        {
            const Opt = document.createElement('option');
            Opt.value = `map:${Meta.id}`;
            Opt.textContent = `Map · ${Meta.label}`;
            GroupEl.appendChild(Opt);
        }
    }

    _applyMapLens()
    {
        const MapId = this.sim.mapLensId;
        if (!MapId) return;
        for (const R of this.world.regions)
        {
            if (!R.runtime) continue;
            const Er = R.runtime.erosion;
            const Maps = ComputeDataMaps(R, Er || null);
            const M = Maps[MapId];
            if (M)
            {
                R.runtime.mapLensData = M.data;
                R.meshDirty = true;
            }
        }
    }

    _clearMapLens()
    {
        for (const R of this.world.regions)
        {
            if (R.runtime && R.runtime.mapLensData)
            {
                R.runtime.mapLensData = null;
                R.meshDirty = true;
            }
        }
    }

    /*--------------------------------------------------------------------------------------------------------------------------------------
                            5079e13 GPU PURE-SDF MULTI-PHYSICS ENGINE LIFECYCLE & HELPERS
    --------------------------------------------------------------------------------------------------------------------------------------*/
    _ensureRegionGpuSim(Region, UploadIfFresh = true, Options = {})
    {
        if (!Region || !this.view3D?.gl) return null;
        const PreviewOnly = Options.previewOnly === true;
        let Sim = this.view3D.getRegionSimEngine(Region.id);
        if (!Sim)
        {
            Sim = new GpuErosionEngine5079(
                this.view3D.gl,
                () => { this._refreshGpuSimUi(); this._simRefreshHud(); },
                {
                    gridSize: this.gpuSim.resolution,
                    deferSimBuffers: PreviewOnly,
                    isSoftwareGl: this.view3D._isSoftwareGl
                }
            );
            this.view3D.setRegionSimEngine(Region.id, Sim);
            SyncGpuEngineFromRegionStack(Region, Sim, this.gpuSim);
            if (UploadIfFresh)
            {
                if (!Region.runtime || Region.dirty) EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
                if (Region.runtime?.hasLand) Sim.uploadFromRegionRuntime(Region, { previewOnly: PreviewOnly });
            }
        }
        else
        {
            if (!PreviewOnly && !Sim.simBuffersReady) Sim._ensureSimBuffers();
            if (UploadIfFresh && !Sim.hasGpuSourceFromRegion && Region.runtime?.hasLand)
            {
                SyncGpuEngineFromRegionStack(Region, Sim, this.gpuSim);
                Sim.uploadFromRegionRuntime(Region, { previewOnly: PreviewOnly });
            }
        }
        return Sim;
    }

    _syncAllRegionGpuSims(Reupload = false)
    {
        for (const R of this.world.regions)
        {
            const Sim = this.view3D?.getRegionSimEngine(R.id);
            if (!Sim) continue;
            SyncGpuEngineFromRegionStack(R, Sim, this.gpuSim);
            if (Reupload)
            {
                if (!R.runtime || R.dirty) EvaluateTerrainRegion(this.world, R, this.activeLayerId);
                if (R.runtime?.hasLand) Sim.uploadFromRegionRuntime(R, { previewOnly: !Sim.simBuffersReady });
            }
        }
        this._refreshGpuSimUi();
        this._simRefreshHud();
    }

    _syncActiveRegionGpuSim(Reupload = false)
    {
        this._syncAllRegionGpuSims(Reupload);
        const Reg = this.getActiveRegion();
        return Reg ? this.view3D?.getRegionSimEngine(Reg.id) : null;
    }

    _setGpuSimResolution(NewRes)
    {
        const Res = normalizeTerrainResolution(NewRes, 512);
        this.gpuSim.resolution = Res;
        const Sel = document.getElementById('sim-res-select');
        if (Sel) Sel.value = String(Res);
        for (const Reg of this._simTargetRegions())
        {
            const Sim = this._ensureRegionGpuSim(Reg, false, { previewOnly: true });
            if (Sim)
            {
                Sim.setResolution(Res);
                SyncGpuEngineFromRegionStack(Reg, Sim, this.gpuSim);
                if (!Reg.runtime || Reg.dirty) EvaluateTerrainRegion(this.world, Reg, this.activeLayerId);
                if (Reg.runtime?.hasLand) Sim.uploadFromRegionRuntime(Reg, { previewOnly: !this.gpuSim.playing });
            }
        }
        this._refreshGpuSimUi();
        this._simRefreshHud();
        if (this.inspectorTab === 'sim') this.rebuildInspector();
    }

    _setGpuSimClimateMode(Mode)
    {
        this.gpuSim.climateEnabled = (Mode !== 'simultaneous');
        const Sel = document.getElementById('sim-climate-mode-select');
        if (Sel) Sel.value = this.gpuSim.climateEnabled ? 'seasons' : 'simultaneous';
        for (const Reg of this._simTargetRegions())
        {
            const Sim = this.view3D?.getRegionSimEngine(Reg.id);
            if (Sim)
            {
                SyncGpuEngineFromRegionStack(Reg, Sim, this.gpuSim);
                Sim.setSimulationSeason?.('all', this.gpuSim.climateEnabled ? 'seasons' : 'simultaneous');
            }
        }
        this._refreshGpuSimUi();
        this._simRefreshHud();
    }

    _addAllSimulationLayers(Region)
    {
        if (!Region) return;
        this.pushUndoSnapshot();
        const Types = ['stratigraphic-beds', 'sim-hydraulic', 'sim-cryo-frost', 'sim-wind', 'sim-thermal-fracture', 'sim-chemical', 'rock-placement'];
        for (const T of Types)
        {
            if (!Region.stack.some(L => L && L.type === T))
            {
                Region.stack.push(CreateTerrainLayer(T, {
                    seed: Math.floor(1000 + Math.random() * 89000),
                    falloff: { mode: 'none', distance: 200, edgeFloor: 1.0 }
                }));
            }
        }
        const Sim = this._ensureRegionGpuSim(Region, true);
        if (Sim) SyncGpuEngineFromRegionStack(Region, Sim, this.gpuSim);
        this.refreshChrome();
        this.rebuildInspector();
    }

    _bakeGpuSimToMesh(Region)
    {
        if (!Region) return false;
        const Sim = this.view3D.getRegionSimEngine(Region.id);
        if (!Sim || Sim.stepCount === 0)
        {
            EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
            Region.meshDirty = true;
            this.refreshChrome();
            return false;
        }
        this.gpuSim.playing = false;
        if (this.gpuSim._bakeJob) this.gpuSim._bakeJob.cancelled = true;
        if (this.sim) this.sim.playing = false;
        Sim.playing = false;
        Sim.readbackToRegionRuntime(Region);
        this.map2D.invalidateRegionPreview(Region.id);
        this._refreshGpuSimUi();
        this.refreshChrome();
        if (this.inspectorTab === 'sim') this.rebuildInspector();
        return true;
    }

    _refreshGpuSimUi()
    {
        const PlayBtn = document.getElementById('sim-play-btn');
        const Pill = document.getElementById('sim-season-pill');
        const Range = document.getElementById('sim-timeline-range');
        const HudSeason = document.getElementById('hud-sim-season');

        const SetPlayGlyph = IsPlaying =>
        {
            if (!PlayBtn) return;
            const Want = IsPlaying ? 'Pause' : 'Play';
            if (PlayBtn.dataset.glyphState !== Want)
            {
                PlayBtn.dataset.glyphState = Want;
                PlayBtn.innerHTML = '';
                PlayBtn.appendChild(ConstructGlyph(Want));
            }
            PlayBtn.classList.toggle('active', IsPlaying);
            PlayBtn.title = IsPlaying ? 'Pause Simulation' : 'Play Simulation';
        };

        const SetRange = Frac =>
        {
            if (!Range || document.activeElement === Range) return;
            const C = Math.max(0, Math.min(1, Number.isFinite(Frac) ? Frac : 0));
            Range.value = String(Math.round(C * 1000));
            Range.style.setProperty('--tl-fill', `${(C * 100).toFixed(1)}%`);
        };

        if (this.workspaceMode === 'rock2')
        {
            const R2Sim = this.rock2?.simulator;
            const Running = !!R2Sim?.liveSimRunning;
            const Steps = R2Sim?.stepCount || 0;
            const MaxSteps = Math.max(240, R2Sim?.maxSteps || 480);
            SetPlayGlyph(Running);
            SetRange(Steps / MaxSteps);
            if (Pill) Pill.textContent = Steps > 0 ? `Rock · ${Steps} st` : 'Ready';
            return;
        }

        const Reg = this.getActiveRegion();
        const Sim = Reg ? this.view3D?.getRegionSimEngine(Reg.id) : null;
        const Job = this.gpuSim._bakeJob;
        const T = Sim?.telemetry;
        SetPlayGlyph(!!this.gpuSim.playing);

        const StepsPerYr = Math.max(1, this.gpuSim.stepsPerYear || 240);
        const TotalYears = Math.max(1, this.gpuSim.yearsToSimulate || 20);
        const TotalSteps = StepsPerYr * TotalYears;

        if (Job && !Job.done)
        {
            const Frac = Job.doneSteps / Math.max(1, Job.totalSteps);
            const Pct = Math.round(Frac * 100);
            SetRange(Frac);
            if (Pill) Pill.textContent = `Bake ${Pct}%`;
            if (HudSeason) HudSeason.textContent = `Bake ${Pct}%`;
        }
        else if (T && Sim.stepCount > 0)
        {
            const Yr = (T.steps / StepsPerYr).toFixed(1);
            SetRange(Math.min(1, T.steps / TotalSteps));
            if (Pill) Pill.textContent = `Yr ${Yr} · ${T.steps} st`;
            if (HudSeason) HudSeason.textContent = `${T.gridRes}px · ${T.steps}st`;
        }
        else
        {
            SetRange(0);
            if (Pill) Pill.textContent = 'Yr 0.0 · 0 st';
            if (HudSeason) HudSeason.textContent = 'GPU Ready';
        }

        const StatsEl = document.getElementById('gpu-sim-telemetry-line');
        if (StatsEl && T)
        {
            const EffP = T.effectiveParticles || T.particles || this.gpuSim.particleCount;
            const Dens = T.densityPerKm2 ? ` · ${T.densityPerKm2.toLocaleString()}/km²` : '';
            StatsEl.textContent = `PURE-GPU (0 CPU) · ${T.steps} st · ${EffP.toLocaleString()} ptcls${Dens} · Eroded: ${(T.erodedVolumeM3 || 0).toLocaleString()} m³ · Talus: ${(T.coarseSedM3 || 0).toLocaleString()} m³ · Boulders: ${T.boulders || 0}`;
        }
    }

    /*--------------------------------------------------------------------------------------------------------------------------------------
                                        TAB 5: SIMULATION & SEASONAL CLIMATE (100% PURE-GPU)
    --------------------------------------------------------------------------------------------------------------------------------------*/
    _buildSimulationTab(Content, Region)
    {
        // ---------- 5079e13 Pure-GPU Multi-Physics Simulator ----------
        const ActiveGpuSim = Region ? this.view3D.getRegionSimEngine(Region.id) : null;
        const Targets = this._simTargetRegions();
        const GpuGroup = MakePropertyGroup('5079e13 Pure-GPU Multi-Physics', 'Spark', `${this.gpuSim.resolution}px · 0 CPU`, true,
            'Real-time WebGL2 GPGPU erosion, cryosphere, wind, chemical weathering, 3D instanced grass & 6-DOF boulder calving. Zero CPU simulation. Supports Solo (1-at-a-time) & Simultaneous multi-region runs.');

        GpuGroup.Body.appendChild(MakeSelectRow('Render Engine', [
            ['5079 Fidelity GPU (Original Shaders + Grass + Rocks)', 'fidelity5079'],
            ['Pure-SDF Box-Proxy Raymarch (Overhangs / Voxels)', 'sdf-raymarch']
        ], this.gpuSim.renderMode, Val =>
        {
            this._setRenderMode(Val);
            this.rebuildInspector();
        }));

        GpuGroup.Body.appendChild(MakeSelectRow('Region Scope (1-by-1 vs All)', [
            ['Solo · 1 Region at a Time (active box)', 'solo'],
            ['Simultaneous · All / Selected Regions on GPU', 'simultaneous']
        ], this.gpuSim.scope, Val =>
        {
            this._setGpuSimScope(Val);
            this.rebuildInspector();
        }));

        GpuGroup.Body.appendChild(MakeSelectRow('GPU Grid Resolution', TERRAIN_RESOLUTION_OPTIONS.map(R => [`${R} × ${R} (${R >= 2048 ? 'Ultra' : R >= 1024 ? 'High' : 'Fast'})`, String(R)]), String(this.gpuSim.resolution), Val =>
        {
            this._setGpuSimResolution(Number(Val));
        }));

        GpuGroup.Body.appendChild(MakeSelectRow('Simulation Climate Mode', [
            ['Simulation Seasons (Spring/Summer/Autumn/Winter)', 'seasons'],
            ['All-Process (Simultaneous Physics, No Season Cycle)', 'simultaneous']
        ], this.gpuSim.climateEnabled ? 'seasons' : 'simultaneous', Val =>
        {
            this._setGpuSimClimateMode(Val);
            this.rebuildInspector();
        }));

        const ThemeOpts = Object.entries(MATERIAL_THEMES || {}).map(([K, V]) => [V.label || K, String(V.code ?? K)]);
        if (ThemeOpts.length > 0)
        {
            GpuGroup.Body.appendChild(MakeSelectRow('Geological Material Theme', ThemeOpts, String(this.gpuSim.materialTheme), Val =>
            {
                this.gpuSim.materialTheme = Number(Val);
                this._syncAllRegionGpuSims(false);
            }));
        }

        GpuGroup.Body.appendChild(MakeSelectRow('Rock Micro-Fabric Mode', [
            ['Baseline (Strata & Lithology)', '0'],
            ['Columnar Basalt Jointing', '1'],
            ['Cross-Bedding / Ripples', '2'],
            ['Tafoni Honeycomb Pockets', '3'],
            ['Gneiss Metamorphic Banding', '4']
        ], String(this.gpuSim.fabricMode | 0), Val =>
        {
            this.gpuSim.fabricMode = Number(Val);
            this._syncAllRegionGpuSims(false);
        }));

        GpuGroup.Body.appendChild(MakeSelectRow('Seasonal Climate Regime', CLIMATE_REGIMES_5079.map(R => [R.label, R.id]), this.gpuSim.climateRegimeId, Val =>
        {
            this.gpuSim.climateRegimeId = Val;
            this.sim.climateRegimeId = Val;
            this._syncAllRegionGpuSims(false);
        }));

        GpuGroup.Body.appendChild(MakeSliderPillRow('Base GPU Particles (500m ref)', 4096, MAX_GPU_PARTICLES, 1024, this.gpuSim.particleCount, 0, '', V =>
        {
            this.gpuSim.particleCount = V;
            this._syncAllRegionGpuSims(false);
        }));

        GpuGroup.Body.appendChild(MakeSelectRow('Particle Density Scaling', [
            ['Auto-Scale to Box Area (matches 5079 density/km²)', 'on'],
            ['Fixed Count (ignore box size)', 'off']
        ], this.gpuSim.autoScaleParticleDensity ? 'on' : 'off', Val =>
        {
            this.gpuSim.autoScaleParticleDensity = Val === 'on';
            this._syncAllRegionGpuSims(false);
        }));

        GpuGroup.Body.appendChild(MakeSelectRow('3D Instanced Grass (5079)', [
            ['Enabled (5-blade GPU tufts)', 'on'],
            ['Hidden', 'off']
        ], this.gpuSim.grassEnabled ? 'on' : 'off', Val =>
        {
            this.gpuSim.grassEnabled = Val === 'on';
            this._syncAllRegionGpuSims(false);
        }));

        if (this.gpuSim.grassEnabled)
        {
            GpuGroup.Body.appendChild(MakeSliderPillRow('Grass Density', 0.05, 1.0, 0.05, this.gpuSim.grassDensity, 2, '×', V =>
            {
                this.gpuSim.grassDensity = V;
                this._syncAllRegionGpuSims(false);
            }));
        }

        GpuGroup.Body.appendChild(MakeSelectRow('Interactive GPU Sim Brush', [
            ['Orbit / Normal Tool', 'orbit'],
            ['Cloudburst Storm Cell', 'cloudburst'],
            ['Raise Bedrock (Live GPU)', 'raise'],
            ['Carve Channel (Live GPU)', 'carve']
        ], this.gpuSim.brushMode || 'orbit', Val =>
        {
            this._setGpuSimBrushMode(Val);
        }));

        GpuGroup.Body.appendChild(MakeSliderPillRow('Substeps / Frame', 1, 8, 1, this.gpuSim.substepsPerFrame, 0, '×', V =>
        {
            this.gpuSim.substepsPerFrame = V;
        }));

        const GpuBtnRow1 = MakeEl('div', 'studio-btn-row');
        const GpuPlayBtn = MakeEl('button', 'button export-button' + (this.gpuSim.playing ? ' accent' : ''), this.gpuSim.playing ? '⏸ Pause GPU Sim' : '▶ Run GPU Sim');
        GpuPlayBtn.type = 'button';
        GpuPlayBtn.addEventListener('click', () => document.getElementById('sim-play-btn')?.click());

        const GpuStepBtn = MakeEl('button', 'button', '+16 Steps');
        GpuStepBtn.type = 'button';
        GpuStepBtn.addEventListener('click', () => document.getElementById('sim-step-btn')?.click());

        const GpuResetBtn = MakeEl('button', 'button', 'Re-Upload');
        GpuResetBtn.type = 'button';
        GpuResetBtn.addEventListener('click', () => document.getElementById('sim-reset-btn')?.click());
        GpuBtnRow1.append(GpuPlayBtn, GpuStepBtn, GpuResetBtn);
        GpuGroup.Body.appendChild(GpuBtnRow1);

        const GpuBtnRow2 = MakeEl('div', 'studio-btn-row');
        const AddAllLayersBtn = MakeEl('button', 'button', '+ Stack All 7 Sim & Strata Layers');
        AddAllLayersBtn.type = 'button';
        AddAllLayersBtn.addEventListener('click', () => this._addAllSimulationLayers(Region));

        const BakeToMeshBtn = MakeEl('button', 'button export-button accent', 'Bake GPU → Mesh');
        BakeToMeshBtn.type = 'button';
        BakeToMeshBtn.addEventListener('click', () => this._bakeGpuSimToMesh(Region));
        GpuBtnRow2.append(AddAllLayersBtn, BakeToMeshBtn);
        GpuGroup.Body.appendChild(GpuBtnRow2);

        const GpuTel = MakeEl('div', 'dock-readout');
        GpuTel.id = 'gpu-sim-telemetry-line';
        const T = ActiveGpuSim?.telemetry;
        GpuTel.textContent = T && ActiveGpuSim.stepCount > 0
            ? `PURE-GPU (0 CPU) · ${T.steps} st · ${(T.effectiveParticles || T.particles || 0).toLocaleString()} ptcls · Eroded: ${(T.erodedVolumeM3 || 0).toLocaleString()} m³ · Boulders: ${T.boulders || 0}`
            : `PURE-GPU Ready (${this.gpuSim.scope === 'simultaneous' ? `${Targets.length} regions simultaneous` : '1 region solo'}) — draw terrain, add box bounds, then press ▶ Run GPU Sim.`;
        GpuGroup.Body.appendChild(GpuTel);
        Content.appendChild(GpuGroup.Group);

        // ---------- Landscape Presets Link (lives in Content Browser) ----------
        const PresetLinkCard = MakeEl('div', 'pz-card');
        PresetLinkCard.appendChild(MakeChevronRow('Planet', 'Landscape Presets', 'Browse erosion & biome worlds', `${EROSION_PRESETS.length}`, () => this._openContentBrowser('landscapes')));
        Content.appendChild(PresetLinkCard);

        // ---------- Shared Weather / Solo Mode ----------
        const ModeGroup = MakePropertyGroup('Simulation Grouping (GPU)', 'Layers', this.gpuSim.scope === 'simultaneous' ? 'SIMULTANEOUS' : 'SOLO', true,
            'Simulate bounded terrains 1-at-a-time (Solo) — or evolve all / selected terrains simultaneously on GPU under one shared seasonal clock.');
        ModeGroup.Body.appendChild(MakeSelectRow('Simulation Mode', [
            ['Solo · 1-at-a-time (active terrain only)', 'solo'],
            ['Simultaneous · All / Selected terrains (GPU)', 'simultaneous']
        ], this.gpuSim.scope, Val =>
        {
            this._setGpuSimScope(Val);
            this.rebuildInspector();
        }));
        const ShareInfo = MakeEl('div', 'studio-btn-row');
        ShareInfo.appendChild(MakeEl('span', 'dock-readout', `Targets (${Targets.length}): ${Targets.map(R => R.name).join(' · ') || '—'}`));
        ModeGroup.Body.appendChild(ShareInfo);
        Content.appendChild(ModeGroup.Group);

        // ---------- Seasonal Climate ----------
        const ClimGroup = MakePropertyGroup('Seasonal Climate Forcing (5079)', 'Sun', 'DAY-OF-YEAR', true,
            'Latitude + 9 5079 climate regimes drive temperature, rain-vs-snow partitioning, freeze-thaw nights, spring melt floods & dry-season wind cycles on GPU.');
        ClimGroup.Body.appendChild(MakeSelectRow('Climate Regime', CLIMATE_REGIMES_5079.map(R => [R.label, R.id]), this.gpuSim.climateRegimeId, Val =>
        {
            this.sim.climateRegimeId = Val;
            this.gpuSim.climateRegimeId = Val;
            this._syncAllRegionGpuSims(false);
        }));
        ClimGroup.Body.appendChild(MakeSliderPillRow('Latitude', -82, 82, 1, this.gpuSim.latitudeDeg, 0, '°', V =>
        {
            this.sim.latitudeDeg = V;
            this.gpuSim.latitudeDeg = V;
            this._syncAllRegionGpuSims(false);
        }));
        ClimGroup.Body.appendChild(MakeSliderPillRow('Start Day of Year', 1, 365, 1, this.gpuSim.startDay, 0, 'doy', V =>
        {
            this.sim.startDay = V;
            this.gpuSim.startDay = V;
            this._syncAllRegionGpuSims(false);
        }));
        ClimGroup.Body.appendChild(MakeSliderPillRow('Max Regions / Frame (Simul.)', 1, 16, 1, this.gpuSim.maxConcurrentPerFrame || 4, 0, '', V =>
        {
            this.gpuSim.maxConcurrentPerFrame = V;
        }));
        Content.appendChild(ClimGroup.Group);

        // ---------- Transport (100% Pure-GPU) ----------
        const IsBaking = Boolean(this.gpuSim._bakeJob && !this.gpuSim._bakeJob.done);
        const RunGroup = MakePropertyGroup('Pure-GPU Erosion Transport', 'Layers', IsBaking ? 'BAKING' : '0 CPU', true,
            'Play live, advance simulated days/months, or bake whole seasonal years asynchronously on GPU. Zero CPU erosion.');
        const Row1 = MakeEl('div', 'studio-btn-row');
        const PlayBtn = MakeEl('button', 'button export-button' + (this.gpuSim.playing ? ' accent' : ''), this.gpuSim.playing ? '⏸ Pause' : '▶ Play');
        PlayBtn.type = 'button';
        PlayBtn.addEventListener('click', () => document.getElementById('sim-play-btn')?.click());
        const StepBtn = MakeEl('button', 'button', '+1 Day');
        StepBtn.type = 'button';
        StepBtn.addEventListener('click', () => { this._simStepDays(1); this.rebuildInspector(); });
        const MonthBtn = MakeEl('button', 'button', '+30 Days');
        MonthBtn.type = 'button';
        MonthBtn.addEventListener('click', () => { this._simStepDays(30); this.rebuildInspector(); });
        Row1.append(PlayBtn, StepBtn, MonthBtn);
        RunGroup.Body.appendChild(Row1);

        const Row2 = MakeEl('div', 'studio-btn-row');
        const BakeInput = MakeEl('input', 'pill-range');
        BakeInput.type = 'number'; BakeInput.min = '1'; BakeInput.max = '200'; BakeInput.value = String(this.sim.bakeYears);
        BakeInput.style.width = '68px';
        BakeInput.addEventListener('change', E => { this.sim.bakeYears = Clamp(Number(E.target.value) || 1, 1, 200); });
        const BakeBtn = MakeEl('button', 'button export-button accent', IsBaking ? '■ Cancel GPU Bake' : 'Bake Years (GPU)');
        BakeBtn.type = 'button';
        BakeBtn.addEventListener('click', () =>
        {
            this._simBakeYears(this.sim.bakeYears);
            this.rebuildInspector();
        });
        const ResetBtn = MakeEl('button', 'button', 'Reset');
        ResetBtn.type = 'button';
        ResetBtn.addEventListener('click', () => { this._simReset(); this.rebuildInspector(); });
        Row2.append(MakeEl('span', 'dock-readout', 'Years:'), BakeInput, BakeBtn, ResetBtn);
        RunGroup.Body.appendChild(Row2);

        if (Region?.runtime?.erosionStale)
        {
            const StaleRow = MakeEl('div', 'studio-btn-row');
            const ReBakeBtn = MakeEl('button', 'button export-button accent', '⚠ Upstream Layers Changed — Re-Bake Clean GPU Erosion');
            ReBakeBtn.type = 'button';
            ReBakeBtn.style.width = '100%';
            ReBakeBtn.style.justifyContent = 'center';
            ReBakeBtn.addEventListener('click', () =>
            {
                this.pushUndoSnapshot();
                Region.stack = Region.stack.filter(L => L.name !== 'Erosion Baked Surface');
                Region.erosionLayer = null;
                Region.erosionBaseSig = null;
                EvaluateTerrainRegion(this.world, Region, this.activeLayerId);
                this._invalidateRegionGpuSim(Region, true);
                this._simBakeYears(this.sim.bakeYears);
                this.rebuildInspector();
            });
            StaleRow.appendChild(ReBakeBtn);
            RunGroup.Body.appendChild(StaleRow);
        }

        Content.appendChild(RunGroup.Group);

        // ---------- Seasonal HUD ----------
        const HudGroup = MakePropertyGroup('Seasonal Calendar HUD', 'Layers', 'LIVE WEATHER', true);
        const HudGrid = MakeEl('div', 'sim-hud-grid');
        const HudItem = (Id, Label, Initial) =>
        {
            const Cell = MakeEl('div', 'sim-hud-cell');
            Cell.append(MakeEl('small', '', Label), MakeEl('b', 'tabular', Initial));
            Cell.querySelector('b').id = Id;
            return Cell;
        };
        HudGrid.append(
            HudItem('sim-hud-date', 'Calendar', 'Day 120 · Year 1'),
            HudItem('sim-hud-season', 'Season', 'Spring'),
            HudItem('sim-hud-temp', 'Temp', '—'),
            HudItem('sim-hud-precip', 'Precip', '—'),
            HudItem('sim-hud-wind', 'Wind', '—'),
            HudItem('sim-hud-regime', 'Regime', '—'),
            HudItem('sim-hud-mode', 'Mode', 'Solo · 1-by-1'),
            HudItem('sim-hud-day', 'Baked', '0 sim-days'),
            HudItem('sim-hud-stats', 'Erosion Totals', '—')
        );
        HudGroup.Body.appendChild(HudGrid);
        Content.appendChild(HudGroup.Group);
        this._simRefreshHud();
    }

    /*--------------------------------------------------------------------------------------------------------------------------------------
                            TAB 6: GAEA TEXTURING · DATA MAPS · STAMPS
    --------------------------------------------------------------------------------------------------------------------------------------*/
    _buildTexturingTab(Content, Region)
    {
        // ---------- Data Map Lens ----------
        const MapGroup = MakePropertyGroup('Gaea Data Maps', 'Layers', `${DATA_MAP_CATALOG.length} MAPS`, true,
            'Simulated & derived maps — click any map to view it as a false-color diagnostic lens in the 3D viewport.');
        const MapList = MakeEl('div', 'data-map-grid');
        for (const Meta of DATA_MAP_CATALOG)
        {
            const Btn = MakeEl('button', 'data-map-btn' + (this.sim.mapLensId === Meta.id ? ' active' : ''));
            Btn.type = 'button';
            Btn.title = `${Meta.label} (${Meta.category})`;
            const Dot = MakeEl('span', 'data-map-dot');
            Dot.style.background = Meta.color;
            Btn.append(Dot, MakeEl('span', '', Meta.label));
            Btn.addEventListener('click', () =>
            {
                this.sim.mapLensId = this.sim.mapLensId === Meta.id ? null : Meta.id;
                if (this.sim.mapLensId)
                {
                    this._applyMapLens();
                    const Sel = document.getElementById('lens-select');
                    if (Sel) Sel.value = `map:${Meta.id}`;
                }
                else
                {
                    this._clearMapLens();
                    const Sel = document.getElementById('lens-select');
                    if (Sel) Sel.value = '0';
                }
                this.rebuildInspector();
            });
            MapList.appendChild(Btn);
        }
        MapGroup.Body.appendChild(MapList);

        const ExpRow = MakeEl('div', 'studio-btn-row');
        const PngBtn = MakeEl('button', 'button', 'Export Lens Map .PNG');
        PngBtn.type = 'button';
        PngBtn.addEventListener('click', () => this._exportDataMap('png'));
        const RawBtn = MakeEl('button', 'button', 'Export .RAW Float32');
        RawBtn.type = 'button';
        RawBtn.addEventListener('click', () => this._exportDataMap('raw'));
        ExpRow.append(PngBtn, RawBtn);
        MapGroup.Body.appendChild(ExpRow);
        Content.appendChild(MapGroup.Group);

        // ---------- SatMap Ramps + Surface Preview ----------
        const RampGroup = MakePropertyGroup('SatMap Color Ramps & Surface Stack', 'Sun', 'MULTI-STOP', true,
            'Multi-stop satellite ramps combined with slope shading, chemical stains, snow/ice, sand sheets & stamps.');
        RampGroup.Body.appendChild(MakeSelectRow('SatMap Ramp', SATMAP_RAMPS.map(R => [R.label, R.id]), this.sim.rampId, Val =>
        {
            this.sim.rampId = Val;
        }));
        const SurfBtn = MakeEl('button', 'button export-button', 'Export Composed Surface .PNG');
        SurfBtn.type = 'button';
        SurfBtn.style.width = '100%';
        SurfBtn.style.justifyContent = 'center';
        SurfBtn.addEventListener('click', () =>
        {
            const R = this.world.getRegion?.(this.activeRegionId) || this.world.regions[0];
            if (!R?.runtime) return;
            const Colors = ComposeSurfaceColors(R, R.runtime.erosion || null, { rampId: this.sim.rampId, stampId: this.sim.stampId });
            const Png = ExportSurfacePngBytes(Colors, R.runtime.nx, R.runtime.nz);
            this._downloadBytes(Png, `surface-${R.id}-${this.sim.rampId}.png`, 'image/png');
        });
        RampGroup.Body.appendChild(SurfBtn);
        Content.appendChild(RampGroup.Group);

        // ---------- Geological Surface Stamps ----------
        const StampGroup = MakePropertyGroup('Procedural Geological Stamps', 'Mountain', `${STAMP_CATALOG.length} STAMPS`, true,
            'Gaea-style surface stamps: cross-bedded sandstone, hexagonal basalt, tafoni pits, braided alluvium, ripples, scree, grikes, playa cracks, striations.');
        StampGroup.Body.appendChild(MakeSelectRow('Surface Stamp', STAMP_CATALOG.map(S => [S.label, S.id]), this.sim.stampId, Val =>
        {
            this.sim.stampId = Val;
        }));
        StampGroup.Body.appendChild(MakeSliderPillRow('Stamp Strength', 0.0, 2.0, 0.05, this.sim.stampStrength, 2, '×', V => { this.sim.stampStrength = V; }));
        const ApplyBtn = MakeEl('button', 'button export-button', 'Apply Stamp as Persistent Sculpt Layer');
        ApplyBtn.type = 'button';
        ApplyBtn.style.width = '100%';
        ApplyBtn.style.justifyContent = 'center';
        ApplyBtn.addEventListener('click', () =>
        {
            this.pushUndoSnapshot();
            this._applyStampAsSculptLayer(Region);
            this.refreshChrome();
        });
        StampGroup.Body.appendChild(ApplyBtn);
        Content.appendChild(StampGroup.Group);
    }

    _applyStampAsSculptLayer(Region)
    {
        if (!Region.runtime) return;
        const Rt = Region.runtime;
        const Nx = Rt.nx, Nz = Rt.nz;
        const Meta = STAMP_CATALOG.find(S => S.id === this.sim.stampId) || STAMP_CATALOG[0];
        // Persistent sculpt layer so the stamp survives stack re-evaluation.
        let Layer = Region.stack.find(L => L.type === 'sculpt' && L.name === `Stamp · ${Meta.label}`);
        if (!Layer)
        {
            Layer = CreateTerrainLayer('sculpt', {
                name: `Stamp · ${Meta.label}`,
                combine: 'add',
                falloff: { mode: 'none', distance: 100, edgeFloor: 1.0 }
            });
            Region.stack.push(Layer);
        }
        if (!Layer.deltas || Layer.deltaRes !== Nx * Nz)
        {
            Layer.deltas = new Float32Array(Nx * Nz);
            Layer.deltaRes = Nx * Nz;
        }
        const B = Region.bounds;
        for (let Z = 0; Z < Nz; ++Z)
        {
            for (let X = 0; X < Nx; ++X)
            {
                const I = Z * Nx + X;
                if (Rt.sdf2D[I] > 0) continue;
                const S = SampleStamp(this.sim.stampId, B.x + X * Rt.stepX, B.z + Z * Rt.stepZ, {});
                Layer.deltas[I] += S.height * this.sim.stampStrength;
            }
        }
        Layer.strokeCount = (Layer.strokeCount || 0) + 1;
        Region.dirty = true;
        Region.meshDirty = true;
        this._scheduleDirtyRegionsEvaluation();
    }

    _exportDataMap(Format)
    {
        const R = this.world.getRegion?.(this.activeRegionId) || this.world.regions[0];
        if (!R?.runtime) return;
        const Maps = ComputeDataMaps(R, R.runtime.erosion || null);
        const MapId = this.sim.mapLensId || 'altitude';
        const M = Maps[MapId];
        if (!M) return;
        if (Format === 'png')
        {
            const Png = ExportMapPngBytes(M.data, R.runtime.nx, R.runtime.nz, R.runtime.sdf2D);
            this._downloadBytes(Png, `map-${MapId}-${R.id}.png`, 'image/png');
        }
        else
        {
            const Raw = ExportMapRawBytes(M.data);
            this._downloadBytes(Raw, `map-${MapId}-${R.id}.raw`, 'application/octet-stream');
        }
    }

    _downloadBytes(Bytes, Filename, Mime)
    {
        const Blob_ = new Blob([Bytes], { type: Mime });
        const Url = URL.createObjectURL(Blob_);
        const A = document.createElement('a');
        A.href = Url;
        A.download = Filename;
        document.body.appendChild(A);
        A.click();
        setTimeout(() => { URL.revokeObjectURL(Url); A.remove(); }, 800);
    }


    /*======================================================================================================================================
                           ROCKFORMATION 2.0 · COMPOSABLE PURE-SDF PLAIN ROCK LAYER STACK CONTROLLER
    ======================================================================================================================================*/
    _bindRock2ViewportToolbar()
    {
        const RayBtn = document.getElementById('rock2-mode-ray-btn');
        const QefBtn = document.getElementById('rock2-mode-qef-btn');
        const GizBtn = document.getElementById('rock2-gizmo-btn');
        const WireBtn = document.getElementById('rock2-wire-btn');
        const LensSel = document.getElementById('rock2-lens-select');

        RayBtn?.addEventListener('click', () =>
        {
            if (this.rock2View) this.rock2View.renderMode = 'raymarch';
            this._syncRock2ToolbarButtons();
            if (this.workspaceMode === 'rock2') this.rebuildInspector();
        });

        QefBtn?.addEventListener('click', () =>
        {
            if (this.rock2.qefDirty || !this.rock2.qefMesh) this._bakeRock2QefMeshNow();
            if (this.rock2View) this.rock2View.renderMode = 'qef-mesh';
            this._syncRock2ToolbarButtons();
            if (this.workspaceMode === 'rock2') this.rebuildInspector();
        });

        GizBtn?.addEventListener('click', () =>
        {
            if (!this.rock2View) return;
            this.rock2View.showGizmos = !this.rock2View.showGizmos;
            this._syncRock2ToolbarButtons();
        });

        document.getElementById('rock2-bool-ghosts-btn')?.addEventListener('click', () =>
        {
            if (!this.rock2View) return;
            this.rock2View.setShowBooleanGhosts(!this.rock2View.showBooleanGhosts);
            this._syncRock2ToolbarButtons();
            if (this.workspaceMode === 'rock2') this.rebuildInspector();
        });

        document.getElementById('rock2-clean-floaters-btn')?.addEventListener('click', () =>
        {
            this._cleanRock2FloatingSdfs();
        });

        document.getElementById('rock2-weathering-btn')?.addEventListener('click', () =>
        {
            const NextPanel = this.rock2.inspectorPanel === 'weathering' ? 'outliner' : 'weathering';
            this._setRock2InspectorPanel(NextPanel);
        });

        document.getElementById('rock2-sim-btn')?.addEventListener('click', () =>
        {
            const NextPanel = this.rock2.inspectorPanel === 'simulation' ? 'outliner' : 'simulation';
            this._setRock2InspectorPanel(NextPanel);
        });

        document.getElementById('rock2-sim-play-btn')?.addEventListener('click', () =>
        {
            this._toggleRock2WindSeason(true);
        });

        document.getElementById('rock2-rain-particles-btn')?.addEventListener('click', () =>
        {
            this._toggleRock2RainParticles();
        });

        document.getElementById('rock2-wind-debug-btn')?.addEventListener('click', () =>
        {
            const Sim = this.rock2.simulator;
            Sim.showWindDebug = !Sim.showWindDebug;
            this._syncRock2WindDebugAndLiveHud();
            this._syncRock2ToolbarButtons();
            if (this.workspaceMode === 'rock2' && this.rock2.inspectorPanel === 'simulation')
            {
                this.rebuildInspector();
            }
        });

        document.querySelectorAll('#rock2-panel-tabs .rock2-panel-tab').forEach(Btn =>
        {
            Btn.addEventListener('click', () =>
            {
                const P = Btn.dataset.r2panel;
                const Target = (P === 'weathering' || P === 'simulation') ? P : 'outliner';
                this._setRock2InspectorPanel(Target);
            });
        });

        WireBtn?.addEventListener('click', () =>
        {
            if (!this.rock2View) return;
            if (this.rock2View.renderMode !== 'qef-mesh')
            {
                if (this.rock2.qefDirty || !this.rock2.qefMesh) this._bakeRock2QefMeshNow();
                this.rock2View.renderMode = 'qef-mesh';
            }
            this.rock2View.showWireframe = !this.rock2View.showWireframe;
            this._syncRock2ToolbarButtons();
        });

        LensSel?.addEventListener('change', E =>
        {
            const NextLens = Number(E.target.value) | 0;
            if (this.rock2View)
            {
                this.rock2View.lens = NextLens;
                if (NextLens >= 4 && !this.rock2.simulator.sdf && this.rock2.compiled)
                {
                    this.rock2.simulator.initializeFromCompiledStack(
                        this.rock2.compiled,
                        this.rock2.stack?.simulationStack || [],
                        this.rock2.stack
                    );
                    this.rock2View.syncSimulatorGpuVolume(this.rock2.simulator);
                }
                this._syncRock2WindDebugAndLiveHud();
            }
        });

        document.getElementById('rock2-tool-scope')?.addEventListener('click', () =>
        {
            this._toggleRock2InstanceScope();
        });

        for (const [BtnId, Mode] of [
            ['rock2-tool-path', 'path'],
            ['rock2-tool-move', 'translate'],
            ['rock2-tool-rotate', 'rotate'],
            ['rock2-tool-scale', 'scale']
        ])
        {
            document.getElementById(BtnId)?.addEventListener('click', () =>
            {
                if (!this.rock2View) return;
                if (Mode === 'path' && (this.rock2.selectedInstanceIndex ?? -1) >= 0)
                {
                    this.rock2.selectedInstanceIndex = -1;
                    this.rock2View.selectedInstanceIndex = -1;
                }
                this.rock2View.showGizmos = true;
                this.rock2View.setGizmoToolMode(Mode);
                this._syncRock2ToolbarButtons();
                this.rebuildInspector();
            });
        }

        document.getElementById('rock2-tool-sculpt')?.addEventListener('click', () =>
        {
            this._activateRock2SculptTool();
        });

        document.getElementById('rock2-tool-erase')?.addEventListener('click', () =>
        {
            this._activateRock2SculptTool('erase');
        });

        document.getElementById('rock2-tool-reset')?.addEventListener('click', () =>
        {
            const Lyr = this._getSelectedRock2Layer();
            if (!Lyr || !Lyr.params) return;
            const SelInst = this.rock2.selectedInstanceIndex ?? -1;
            this._pushRock2UndoSnapshot();
            if (Lyr.type === 'sculpt_layer')
            {
                clearRock2SculptLayer(Lyr);
            }
            else if (isRock2ModifierType(Lyr.type))
            {
                const B = this.rock2.compiled?.bounds;
                Lyr.params.originX = B ? Number(((B.minX + B.maxX) * 0.5).toFixed(2)) : 0.0;
                Lyr.params.originY = B ? Number((B.minY + (B.maxY - B.minY) * 0.45).toFixed(2)) : 1.8;
                Lyr.params.originZ = B ? Number(((B.minZ + B.maxZ) * 0.5).toFixed(2)) : 0.0;
                Lyr.params.strikeYawDeg = 18.0;
                Lyr.params.dipPitchDeg = 68.0;
                Lyr.params.normalHeave = 0.0;
                Lyr.params.strikeSlip = 0.0;
                Lyr.params.dipSlip = 0.0;
                Lyr.params.hingeTiltDeg = 0.0;
                Lyr.params.gravitySettle = 0.0;
            }
            else if (SelInst >= 0 && Lyr.generator?.instanceOverrides && Lyr.generator.instanceOverrides[SelInst])
            {
                delete Lyr.generator.instanceOverrides[SelInst];
            }
            else if (SelInst < 0)
            {
                Lyr.params.posX = 0; Lyr.params.posY = 0; Lyr.params.posZ = 0;
                Lyr.params.yawDeg = 0; Lyr.params.pitchDeg = 0; Lyr.params.rollDeg = 0;
                Lyr.params.scaleX = 1.0; Lyr.params.scaleY = 1.0; Lyr.params.scaleZ = 1.0;
            }
            this._rebuildRock2StackNow(false);
            this._syncRock2ToolbarButtons();
            this.refreshChrome();
            this.rebuildInspector();
        });

        this._syncRock2ToolbarButtons();
    }

    _toggleRock2InstanceScope()
    {
        const Lyr = this._getSelectedRock2Layer();
        const CompLyr = this.rock2.compiled?.compiledLayers?.find(C => C.id === Lyr?.id);
        const RawN = CompLyr?.rawInstanceCount ?? 1;
        const HasMulti = !!(Lyr && Lyr.generator && Lyr.generator.type !== 'none' && RawN > 1);
        if (!HasMulti)
        {
            this.rock2.selectedInstanceIndex = -1;
            if (this.rock2View)
            {
                this.rock2View.selectedInstanceIndex = -1;
                this.rock2View.instancePickLock = false;
            }
            this._syncRock2ToolbarButtons();
            return;
        }

        if ((this.rock2.selectedInstanceIndex ?? -1) >= 0)
        {
            // Exit back to Whole Layer
            this.rock2.selectedInstanceIndex = -1;
            if (this.rock2View)
            {
                this.rock2View.selectedInstanceIndex = -1;
                this.rock2View.instancePickLock = false;
            }
        }
        else
        {
            // Enter Rock #1 (and enable 1-click instance picking while in sub-rock mode)
            let FirstVis = 0;
            for (let k = 0; k < RawN; k++)
            {
                if (!Lyr.generator.instanceOverrides?.[k]?.hidden) { FirstVis = k; break; }
            }
            this.rock2.selectedInstanceIndex = FirstVis;
            if (this.rock2View)
            {
                this.rock2View.showGizmos = true;
                this.rock2View.selectedInstanceIndex = FirstVis;
                this.rock2View.instancePickLock = true;
                if (this.rock2View.gizmoToolMode === 'path') this.rock2View.setGizmoToolMode('translate');
            }
        }
        this._syncRock2ToolbarButtons();
        this.rebuildInspector();
    }

    _syncRock2ToolbarButtons()
    {
        const IsQef = this.rock2View?.renderMode === 'qef-mesh';
        document.getElementById('rock2-mode-ray-btn')?.classList.toggle('active', !IsQef);
        document.getElementById('rock2-mode-qef-btn')?.classList.toggle('active', !!IsQef);
        const ShowGiz = this.rock2View ? !!this.rock2View.showGizmos : true;
        document.getElementById('rock2-gizmo-btn')?.classList.toggle('active', ShowGiz);
        const BoolGhostsBtn = document.getElementById('rock2-bool-ghosts-btn');
        if (BoolGhostsBtn)
        {
            const ShowBool = this.rock2View ? !!this.rock2View.showBooleanGhosts : true;
            const BoolCount = this.rock2?.compiled?.compiledLayers?.filter(C => C.isBoolean).length || 0;
            BoolGhostsBtn.classList.toggle('active', ShowBool);
            BoolGhostsBtn.textContent = BoolCount > 0 ? `Bool Ghosts (${BoolCount})` : 'Bool Ghosts';
        }
        const WthActive = this.rock2?.compiled?.compiledWeathering?.activeCount || 0;
        const WthTotal = this.rock2?.stack?.weatheringStack?.length || 0;
        const WthBtn = document.getElementById('rock2-weathering-btn');
        if (WthBtn)
        {
            WthBtn.classList.toggle('active', this.rock2?.inspectorPanel === 'weathering' || WthActive > 0);
            WthBtn.textContent = WthActive > 0 ? `Weathering (${WthActive})` : 'Weathering';
        }
        const WthCountEl = document.getElementById('rock2-weathering-count');
        if (WthCountEl) WthCountEl.textContent = String(WthActive > 0 ? WthActive : WthTotal);

        const SimStack = this.rock2?.stack?.simulationStack || [];
        const SimActiveCount = SimStack.filter(S => S && S.enabled).length;
        const SimCtrl = this.rock2?.simulator;
        const SimBtn = document.getElementById('rock2-sim-btn');
        if (SimBtn)
        {
            SimBtn.classList.toggle('active', this.rock2?.inspectorPanel === 'simulation' || Boolean(SimCtrl?.hasSimulatedChanges));
            SimBtn.textContent = SimCtrl?.stepCount > 0 ? `Simulation (${SimCtrl.stepCount} st)` : `Simulation`;
        }
        const SimCountEl = document.getElementById('rock2-sim-count');
        if (SimCountEl) SimCountEl.textContent = String(SimActiveCount);

        const SimPlayBtn = document.getElementById('rock2-sim-play-btn');
        if (SimPlayBtn)
        {
            const Running = Boolean(SimCtrl?.liveSimRunning);
            const Mode = SimCtrl?.simPlaybackMode || 'solo';
            const Solo = SimCtrl?.simSoloProcess || 'hydraulic';
            const ShortProc = Mode === 'all' ? 'All' : (Solo === 'hydraulic' ? 'Rain' : 'Wind');
            SimPlayBtn.classList.toggle('active', Running);
            SimPlayBtn.textContent = Running ? `⏸ Pause ${ShortProc}` : `▶ Simulate ${ShortProc}`;
        }

        const RainDropsBtn = document.getElementById('rock2-rain-particles-btn');
        if (RainDropsBtn)
        {
            const Mode = SimCtrl?.simPlaybackMode || 'solo';
            const Solo = SimCtrl?.simSoloProcess || 'hydraulic';
            const RainVis = Boolean(
                SimCtrl && SimCtrl.showRainParticles !== false && (
                    SimCtrl.previewRainCurtain ||
                    ((SimCtrl.liveSimRunning || SimCtrl.rainStepCount > 0) &&
                        (Mode === 'all' || Solo === 'hydraulic'))
                )
            );
            RainDropsBtn.classList.toggle('active', RainVis);
            RainDropsBtn.textContent = RainVis ? '● Rain Drops' : 'Rain Drops';
        }

        const WindDbgBtn = document.getElementById('rock2-wind-debug-btn');
        if (WindDbgBtn)
        {
            WindDbgBtn.classList.toggle('active', Boolean(SimCtrl?.showWindDebug));
        }

        document.querySelectorAll('#rock2-panel-tabs .rock2-panel-tab').forEach(Tab =>
        {
            Tab.classList.toggle('active', Tab.dataset.r2panel === (this.rock2?.inspectorPanel || 'outliner'));
        });
        const WireBtn = document.getElementById('rock2-wire-btn');
        if (WireBtn)
        {
            WireBtn.style.display = IsQef ? '' : 'none';
            WireBtn.classList.toggle('active', !!(IsQef && this.rock2View?.showWireframe));
        }

        const Lyr = this._getSelectedRock2Layer();
        const IsMod = !!(Lyr && isRock2ModifierType(Lyr.type));
        const CompLyr = this.rock2?.compiled?.compiledLayers?.find(C => C.id === Lyr?.id);
        const RawN = CompLyr?.rawInstanceCount ?? 1;
        const HasMulti = !IsMod && !!(Lyr && Lyr.generator && Lyr.generator.type !== 'none' && RawN > 1);
        const SelInst = HasMulti ? (this.rock2?.selectedInstanceIndex ?? -1) : -1;

        const ScopeBtn = document.getElementById('rock2-tool-scope');
        const ScopeLbl = document.getElementById('rock2-tool-scope-label');
        if (ScopeBtn)
        {
            ScopeBtn.style.display = HasMulti ? '' : 'none';
            ScopeBtn.classList.toggle('scope-inst', SelInst >= 0);
        }
        if (ScopeLbl)
        {
            ScopeLbl.textContent = SelInst >= 0 ? `Rock #${SelInst + 1}` : 'Layer';
        }

        const ScaleBtn = document.getElementById('rock2-tool-scale');
        if (ScaleBtn)
        {
            ScaleBtn.style.display = IsMod ? 'none' : '';
        }
        if (IsMod && this.rock2View?.gizmoToolMode === 'scale')
        {
            this.rock2View.setGizmoToolMode('path');
        }

        const CurTool = this.rock2View?.gizmoToolMode || 'path';
        const IsSculptTool = CurTool === 'sculpt';
        const ActiveSL = this._getActiveRock2SculptLayerForPaint();
        const IsEraseOp = IsSculptTool && (ActiveSL?.params?.brushOp === 'erase');
        const EffTool = (!IsSculptTool && SelInst >= 0 && CurTool === 'path') ? 'translate' : CurTool;
        document.getElementById('rock2-tool-path')?.classList.toggle('active', ShowGiz && !IsSculptTool && SelInst < 0 && EffTool === 'path');
        document.getElementById('rock2-tool-move')?.classList.toggle('active', ShowGiz && !IsSculptTool && EffTool === 'translate');
        document.getElementById('rock2-tool-rotate')?.classList.toggle('active', ShowGiz && !IsSculptTool && EffTool === 'rotate');
        ScaleBtn?.classList.toggle('active', ShowGiz && !IsMod && !IsSculptTool && EffTool === 'scale');
        document.getElementById('rock2-tool-sculpt')?.classList.toggle('active', IsSculptTool && !IsEraseOp);
        document.getElementById('rock2-tool-erase')?.classList.toggle('active', IsEraseOp);
        if (!this._inToolSettingsSync)
        {
            this._inToolSettingsSync = true;
            this._syncBrushChipVisibility?.();
            this._inToolSettingsSync = false;
        }
    }

    _getActiveRock2SculptLayerForPaint()
    {
        const Stack = this.rock2?.stack;
        if (!Stack?.layers?.length) return null;
        if (this._activeSculptLayerId)
        {
            const ById = Stack.layers.find(L => L.id === this._activeSculptLayerId && L.type === 'sculpt_layer');
            if (ById) return ById;
        }
        const Sel = this._getSelectedRock2Layer();
        if (Sel?.type === 'sculpt_layer') return Sel;
        for (let i = Stack.layers.length - 1; i >= 0; i--)
        {
            if (Stack.layers[i].type === 'sculpt_layer' && Stack.layers[i].enabled) return Stack.layers[i];
        }
        return null;
    }

    _getOrCreateActiveRock2SculptLayer()
    {
        const Existing = this._getActiveRock2SculptLayerForPaint();
        if (Existing)
        {
            Existing.enabled = true;
            this.rock2.selectedLayerId = Existing.id;
            if (this.rock2View) this.rock2View.setActiveLayer(Existing);
            return Existing;
        }
        const SculptLayer = createRock2Layer('sculpt_layer');
        this.rock2.stack.layers.push(SculptLayer);
        this.rock2.selectedLayerId = SculptLayer.id;
        this.rock2.selectedInstanceIndex = -1;
        if (this.rock2View)
        {
            this.rock2View.selectedInstanceIndex = -1;
            this.rock2View.setActiveLayer(SculptLayer);
        }
        return SculptLayer;
    }

    _activateRock2SculptTool(forceBrushOp = null)
    {
        if (!this.rock2View) return;
        const CurSL = this._getActiveRock2SculptLayerForPaint();
        const AlreadyInRequestedMode = this.rock2View.gizmoToolMode === 'sculpt'
            && (!forceBrushOp || CurSL?.params?.brushOp === forceBrushOp)
            && !(forceBrushOp === null && CurSL?.params?.brushOp === 'erase');

        if (AlreadyInRequestedMode)
        {
            this.rock2View.setGizmoToolMode('path');
            this._syncRock2ToolbarButtons();
            this.rebuildInspector();
            return;
        }

        let SL = CurSL;
        if (!SL)
        {
            this._pushRock2UndoSnapshot();
            SL = this._getOrCreateActiveRock2SculptLayer();
            this._rebuildRock2StackNow(false);
        }
        else
        {
            this.rock2.selectedLayerId = SL.id;
            this.rock2.selectedInstanceIndex = -1;
            this.rock2View.selectedInstanceIndex = -1;
            this.rock2View.setActiveLayer(SL);
        }

        if (forceBrushOp)
        {
            SL.params.brushOp = forceBrushOp;
        }
        else if (SL.params.brushOp === 'erase')
        {
            SL.params.brushOp = SL.params.brushPolarity === 'sub' ? 'carve' : 'add';
        }

        this.rock2View.showGizmos = true;
        this.rock2View.setSculptBrushPreview(SL.params);
        this.rock2View.setGizmoToolMode('sculpt');
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _cleanRock2FloatingSdfs()
    {
        if (!this.rock2?.stack || !this.rock2?.compiled) return;
        this._pushRock2UndoSnapshot();
        const Res = removeFloatingRock2SdfIslands(this.rock2.stack, this.rock2.compiled);
        if (Res.removedIslands > 0)
        {
            this._rebuildRock2StackNow(false);
            if (this.rock2View?.renderMode === 'qef-mesh') this._bakeRock2QefMeshNow();
            const StatusEl = document.getElementById('status-main');
            if (StatusEl)
            {
                StatusEl.textContent = `Cleaned ${Res.removedIslands} floating SDF fragment${Res.removedIslands > 1 ? 's' : ''} (${Res.addedDabs} Pure-SDF erase dabs)`;
            }
            const TopBtn = document.getElementById('rock2-clean-floaters-btn');
            if (TopBtn)
            {
                TopBtn.textContent = `Cleaned ${Res.removedIslands}!`;
                setTimeout(() => { if (TopBtn) TopBtn.textContent = 'Clean Floaters'; }, 1800);
            }
            this._lastFloaterCleanMessage = `Removed ${Res.removedIslands} floating SDF island${Res.removedIslands > 1 ? 's' : ''}`;
        }
        else
        {
            // Pop unused undo snapshot when nothing was floating
            this.rock2.undo?.pop();
            const StatusEl = document.getElementById('status-main');
            if (StatusEl) StatusEl.textContent = 'No disconnected floating SDF fragments detected.';
            const TopBtn = document.getElementById('rock2-clean-floaters-btn');
            if (TopBtn)
            {
                TopBtn.textContent = '0 Floaters';
                setTimeout(() => { if (TopBtn) TopBtn.textContent = 'Clean Floaters'; }, 1400);
            }
            this._lastFloaterCleanMessage = '0 floating SDF islands found';
        }
        this.refreshChrome();
        this.rebuildInspector();
    }

    _addRock2BooleanLayer(BaseRockType = 'smooth_rock', BoolOp = 'subtract')
    {
        this._pushRock2UndoSnapshot();
        const Stack = this.rock2.stack;
        if (Stack.layers.length === 0)
        {
            Stack.layers.push(createRock2Layer('big_boulder', { combineMode: 'union' }));
        }
        const Count = Stack.layers.length;
        const B = this.rock2.compiled?.bounds;
        const CenterX = B ? Number(((B.minX + B.maxX) * 0.5 + 0.55).toFixed(2)) : 0.65;
        const CenterY = B ? Number((B.minY + (B.maxY - B.minY) * 0.42).toFixed(2)) : 1.15;
        const CenterZ = B ? Number(((B.minZ + B.maxZ) * 0.5 + 0.65).toFixed(2)) : 0.70;

        const BoolLayer = createRock2Layer(BaseRockType, {
            name: `Boolean Cutter (${BoolOp === 'intersect' ? 'Intersect' : (BoolOp === 'chamfer_subtract' ? 'Chamfer Cut' : 'Subtract')})`,
            isBoolean: true,
            booleanOp: BoolOp,
            combineMode: BoolOp,
            blendRadius: BoolOp === 'chamfer_subtract' ? 0.22 : 0.16,
            stoneTone: 'bryceCoral',
            posX: CenterX,
            posY: CenterY,
            posZ: CenterZ,
            seed: 503 + Count * 113,
            width: 2.4,
            height: 2.2,
            length: 2.4
        });

        // Insert Boolean cutter right before any top-level stack modifier (or at top of stack) so it carves the rock cleanly
        let InsertAt = Stack.layers.length;
        while (InsertAt > 1 && isRock2ModifierType(Stack.layers[InsertAt - 1].type))
        {
            InsertAt--;
        }
        Stack.layers.splice(InsertAt, 0, BoolLayer);

        this.rock2.selectedLayerId = BoolLayer.id;
        this.rock2.selectedInstanceIndex = -1;
        if (this.rock2View)
        {
            this.rock2View.showBooleanGhosts = true;
            this.rock2View.showGizmos = true;
            this.rock2View.selectedInstanceIndex = -1;
            this.rock2View.setActiveLayer(BoolLayer);
            this.rock2View.setGizmoToolMode('translate');
        }
        this._rebuildRock2StackNow(false);
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _pushRock2UndoSnapshot()
    {
        if (!this.rock2?.stack) return;
        this.rock2.undoStack.push(JSON.stringify(serializeRock2Document(this.rock2.stack)));
        if (this.rock2.undoStack.length > 40) this.rock2.undoStack.shift();
        this.rock2.redoStack.length = 0;
    }

    _restoreRock2StackData(Doc)
    {
        const Restored = deserializeRock2Document(Doc);
        this.rock2.stack = Restored;
        if (!Restored.layers.some(L => L.id === this.rock2.selectedLayerId))
        {
            this.rock2.selectedLayerId = Restored.layers[0]?.id || null;
            this.rock2.selectedInstanceIndex = -1;
        }
        const WStack = Restored.weatheringStack || [];
        if (!WStack.some(W => W.id === this.rock2.selectedWeatheringLayerId))
        {
            this.rock2.selectedWeatheringLayerId = WStack[0]?.id || null;
        }
        if (!Array.isArray(Restored.simulationStack)) Restored.simulationStack = [];
        const SStack = Restored.simulationStack;
        if (!SStack.some(S => S.id === this.rock2.selectedSimLayerId))
        {
            this.rock2.selectedSimLayerId = SStack[0]?.id || null;
        }
        if (this.rock2View) this.rock2View.selectedInstanceIndex = this.rock2.selectedInstanceIndex ?? -1;
        this._rebuildRock2StackNow(false);
        this._syncRock2ToolbarButtons();
        this._buildPresetStrip();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _getSelectedRock2Layer()
    {
        const Layers = this.rock2?.stack?.layers || [];
        return Layers.find(L => L.id === this.rock2.selectedLayerId) || Layers[0] || null;
    }

    _getSelectedRock2WeatheringLayer()
    {
        const WStack = this.rock2?.stack?.weatheringStack || [];
        return WStack.find(W => W.id === this.rock2.selectedWeatheringLayerId) || WStack[0] || null;
    }

    _getSelectedRock2SimLayer()
    {
        const SStack = this.rock2?.stack?.simulationStack || [];
        return SStack.find(S => S.id === this.rock2.selectedSimLayerId) || SStack[0] || null;
    }

    _setRock2InspectorPanel(Panel = 'outliner')
    {
        this.rock2.inspectorPanel = (Panel === 'weathering' || Panel === 'simulation') ? Panel : 'outliner';
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        if (this.workspaceMode === 'rock2') this.rebuildInspector();
    }

    _addRock2SimLayer(LayerType = 'wind-erosion')
    {
        const Stack = this.rock2?.stack;
        if (!Stack) return;
        this._pushRock2UndoSnapshot();
        if (!Array.isArray(Stack.simulationStack)) Stack.simulationStack = [];
        const NewLyr = createRock2SimulationLayer(LayerType);
        Stack.simulationStack.push(NewLyr);
        this.rock2.selectedSimLayerId = NewLyr.id;
        this.rock2.inspectorPanel = 'simulation';
        this.rock2.simulator.applyLiveWindLayerParams(Stack.simulationStack, false);
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _duplicateRock2SimLayer(LayerId)
    {
        const Stack = this.rock2?.stack;
        if (!Stack || !Array.isArray(Stack.simulationStack)) return;
        const Idx = Stack.simulationStack.findIndex(S => S.id === LayerId);
        if (Idx < 0) return;
        this._pushRock2UndoSnapshot();
        const Src = Stack.simulationStack[Idx];
        const Copy = createRock2SimulationLayer(Src.type, {
            name: `${Src.name} Copy`,
            enabled: Src.enabled,
            params: JSON.parse(JSON.stringify(Src.params || {}))
        });
        Stack.simulationStack.splice(Idx + 1, 0, Copy);
        this.rock2.selectedSimLayerId = Copy.id;
        this.rock2.simulator.applyLiveWindLayerParams(Stack.simulationStack, false);
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _moveRock2SimLayer(LayerId, Dir)
    {
        const Stack = this.rock2?.stack;
        if (!Stack || !Array.isArray(Stack.simulationStack)) return;
        const Idx = Stack.simulationStack.findIndex(S => S.id === LayerId);
        const NextIdx = Idx + Dir;
        if (Idx < 0 || NextIdx < 0 || NextIdx >= Stack.simulationStack.length) return;
        this._pushRock2UndoSnapshot();
        const [Item] = Stack.simulationStack.splice(Idx, 1);
        Stack.simulationStack.splice(NextIdx, 0, Item);
        this.rock2.simulator.applyLiveWindLayerParams(Stack.simulationStack, false);
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _deleteRock2SimLayer(LayerId)
    {
        const Stack = this.rock2?.stack;
        if (!Stack || !Array.isArray(Stack.simulationStack)) return;
        const Idx = Stack.simulationStack.findIndex(S => S.id === LayerId);
        if (Idx < 0) return;
        this._pushRock2UndoSnapshot();
        Stack.simulationStack.splice(Idx, 1);
        if (this.rock2.selectedSimLayerId === LayerId)
        {
            this.rock2.selectedSimLayerId = Stack.simulationStack[Math.max(0, Idx - 1)]?.id || null;
        }
        if (Stack.simulationStack.length === 0)
        {
            this.rock2.simulator.pauseSeason('No Wind Erosion layer in stack');
        }
        else
        {
            this.rock2.simulator.applyLiveWindLayerParams(Stack.simulationStack, false);
        }
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _applyRock2HydraulicPreset(PresetId)
    {
        const Stack = this.rock2?.stack;
        if (!Stack) return;
        const Preset = ROCK2_HYDRAULIC_EROSION_PRESETS.find(P => P.id === PresetId);
        if (!Preset) return;
        this._pushRock2UndoSnapshot();
        if (!Array.isArray(Stack.simulationStack)) Stack.simulationStack = [];
        let Target = this._getSelectedRock2SimLayer();
        if (!Target || Target.type !== 'hydraulic-erosion')
        {
            Target = Stack.simulationStack.find(S => S.type === 'hydraulic-erosion');
            if (!Target)
            {
                Target = createRock2SimulationLayer('hydraulic-erosion');
                Stack.simulationStack.push(Target);
            }
            this.rock2.selectedSimLayerId = Target.id;
        }
        Target.enabled = true;
        Target.name = Preset.name;
        Target.params = { ...Preset.params };
        this.rock2.activeRainPresetId = Preset.id;
        this.rock2.inspectorPanel = 'simulation';
        const Sim = this.rock2.simulator;
        if (Sim.simPlaybackMode !== 'all') Sim.simSoloProcess = 'hydraulic';
        if (!Sim.sdf && this.rock2View && this.rock2View.lens >= 4 && this.rock2.compiled)
        {
            Sim.initializeFromCompiledStack(this.rock2.compiled, Stack.simulationStack, Stack);
        }
        else
        {
            Sim.applyLiveSimStackParams(Stack.simulationStack, false, `Applied ${Preset.name}`);
        }
        if (this.rock2View && Sim.sdf)
        {
            this.rock2View.syncSimulatorGpuVolume(Sim);
        }
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _applyRock2WindPreset(PresetId)
    {
        const Stack = this.rock2?.stack;
        if (!Stack) return;
        const Preset = ROCK2_WIND_EROSION_PRESETS.find(P => P.id === PresetId);
        if (!Preset) return;
        this._pushRock2UndoSnapshot();
        if (!Array.isArray(Stack.simulationStack)) Stack.simulationStack = [];
        let Target = this._getSelectedRock2SimLayer();
        if (!Target || Target.type !== 'wind-erosion')
        {
            Target = Stack.simulationStack.find(S => S.type === 'wind-erosion');
            if (!Target)
            {
                Target = createRock2SimulationLayer('wind-erosion');
                Stack.simulationStack.push(Target);
            }
            this.rock2.selectedSimLayerId = Target.id;
        }
        Target.enabled = true;
        Target.name = Preset.name;
        Target.params = { ...Preset.params };
        this.rock2.activeWindPresetId = Preset.id;
        this.rock2.inspectorPanel = 'simulation';
        const Sim = this.rock2.simulator;
        if (Sim.simPlaybackMode !== 'all') Sim.simSoloProcess = 'wind';
        if (!Sim.sdf && this.rock2View && this.rock2View.lens >= 4 && this.rock2.compiled)
        {
            Sim.initializeFromCompiledStack(this.rock2.compiled, Stack.simulationStack, Stack);
        }
        else
        {
            Sim.applyLiveSimStackParams(Stack.simulationStack, false, `Applied ${Preset.name}`);
        }
        if (this.rock2View && Sim.sdf)
        {
            this.rock2View.syncSimulatorGpuVolume(Sim);
        }
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _ensureRock2HydraulicLayerForPlayback()
    {
        const Stack = this.rock2?.stack;
        if (!Stack) return null;
        if (!Array.isArray(Stack.simulationStack)) Stack.simulationStack = [];
        let Auth = getAuthoritativeRock2HydraulicLayer(Stack.simulationStack);
        if (!Auth)
        {
            const Existing = Stack.simulationStack.find(S => S.type === 'hydraulic-erosion');
            if (Existing)
            {
                Existing.enabled = true;
                Auth = Existing;
            }
            else
            {
                Auth = createRock2SimulationLayer('hydraulic-erosion');
                Stack.simulationStack.push(Auth);
                this.rock2.selectedSimLayerId = Auth.id;
            }
        }
        return Auth;
    }

    _ensureRock2WindLayerForPlayback()
    {
        const Stack = this.rock2?.stack;
        if (!Stack) return null;
        if (!Array.isArray(Stack.simulationStack)) Stack.simulationStack = [];
        let Auth = getAuthoritativeRock2WindLayer(Stack.simulationStack);
        if (!Auth)
        {
            const Existing = Stack.simulationStack.find(S => S.type === 'wind-erosion');
            if (Existing)
            {
                Existing.enabled = true;
                Auth = Existing;
            }
            else
            {
                Auth = createRock2SimulationLayer('wind-erosion');
                Stack.simulationStack.push(Auth);
                this.rock2.selectedSimLayerId = Auth.id;
            }
        }
        return Auth;
    }

    _resolveActiveRock2ProcessTarget()
    {
        const Sim = this.rock2?.simulator;
        if (!Sim) return 'hydraulic';
        return Sim.simPlaybackMode === 'all' ? 'all' : (Sim.simSoloProcess || 'hydraulic');
    }

    _ensureRock2LayersForProcess(ProcessTarget)
    {
        if (ProcessTarget === 'hydraulic') this._ensureRock2HydraulicLayerForPlayback();
        else if (ProcessTarget === 'wind') this._ensureRock2WindLayerForPlayback();
        else
        {
            const Stack = this.rock2?.stack;
            const Avail = this.rock2?.simulator?.computeAvailability(Stack?.simulationStack || []);
            if (!Avail?.hydraulic && !Avail?.wind)
            {
                this._ensureRock2HydraulicLayerForPlayback();
            }
        }
    }

    _toggleRock2RainParticles()
    {
        const Sim = this.rock2?.simulator;
        const Stack = this.rock2?.stack;
        if (!Sim || !Stack) return;
        if (!this.rock2.compiled) this._rebuildRock2StackNow(false);

        const Mode = Sim.simPlaybackMode || 'solo';
        const Solo = Sim.simSoloProcess || 'hydraulic';
        const CurrentlyVisible = Boolean(
            Sim.showRainParticles !== false && (
                Sim.previewRainCurtain ||
                ((Sim.liveSimRunning || Sim.rainStepCount > 0) && (Mode === 'all' || Solo === 'hydraulic'))
            )
        );

        if (CurrentlyVisible)
        {
            Sim.showRainParticles = false;
            Sim.previewRainCurtain = false;
        }
        else
        {
            this._ensureRock2HydraulicLayerForPlayback();
            Sim.showRainParticles = true;
            if (!Sim.liveSimRunning || (Mode !== 'all' && Solo !== 'hydraulic'))
            {
                Sim.previewRainCurtain = true;
                if (this.rock2View && this.rock2View.renderMode === 'qef-mesh')
                {
                    this.rock2View.renderMode = 'raymarch';
                }
                // Warm up 6 non-destructive frames immediately so both mid-air raindrops and surface runoff streams are visible on Frame 1
                for (let k = 0; k < 6; k++)
                {
                    Sim.tickRainPreviewFrame(this.rock2.compiled, Stack.simulationStack || [], Stack);
                }
                this.rock2View?.syncSimulatorGpuVolume(Sim);
            }
        }

        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        if (this.workspaceMode === 'rock2' && this.rock2.inspectorPanel === 'simulation')
        {
            this.rebuildInspector();
        }
    }

    _toggleRock2WindSeason(SwitchToRaymarch = true, ExplicitTarget = null)
    {
        const Sim = this.rock2.simulator;
        const Stack = this.rock2.stack;
        if (!Sim || !Stack) return;
        if (!this.rock2.compiled) this._rebuildRock2StackNow(false);

        const Target = ExplicitTarget || this._resolveActiveRock2ProcessTarget();

        if (!Sim.liveSimRunning)
        {
            this._ensureRock2LayersForProcess(Target);
            if (Target === 'hydraulic' || Target === 'all')
            {
                Sim.showRainParticles = true;
                Sim.previewRainCurtain = false;
            }
            if (Target === 'wind' || Target === 'all')
            {
                Sim.showParticles = true;
            }
            if (SwitchToRaymarch && this.rock2View && this.rock2View.renderMode === 'qef-mesh')
            {
                // Run live 60 FPS evolution in GPU Pure-SDF raymarcher for zero-stall frame updates
                this.rock2View.renderMode = 'raymarch';
            }
        }

        Sim.toggleSeason(Target, this.rock2.compiled, Stack.simulationStack, Stack);
        if (this.rock2View)
        {
            this.rock2View.syncSimulatorGpuVolume(Sim);
            if (!Sim.liveSimRunning && this.rock2View.renderMode === 'qef-mesh')
            {
                this._scheduleRock2QefBake(60);
            }
        }
        this.rock2.qefDirty = true;
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        if (this.workspaceMode === 'rock2' && this.rock2.inspectorPanel === 'simulation')
        {
            this.rebuildInspector();
        }
    }

    _stepRock2WindSeason(Steps = 10, ExplicitTarget = null)
    {
        const Sim = this.rock2.simulator;
        const Stack = this.rock2.stack;
        if (!Sim || !Stack) return;
        if (!this.rock2.compiled) this._rebuildRock2StackNow(false);
        const Target = ExplicitTarget || this._resolveActiveRock2ProcessTarget();
        this._ensureRock2LayersForProcess(Target);
        if (!Sim.sdf || !Sim.tool || Sim.baseStale)
        {
            Sim.initializeFromCompiledStack(this.rock2.compiled, Stack.simulationStack, Stack);
        }
        else
        {
            Sim.applyLiveSimStackParams(Stack.simulationStack, false);
        }
        Sim.stepSimulation(Steps, { processId: Target, captureTrails: true, forceMetrics: true });
        if (this.rock2View)
        {
            this.rock2View.syncSimulatorGpuVolume(Sim);
            this.rock2View.flashParticles(1600);
            if (this.rock2View.renderMode === 'qef-mesh') this._scheduleRock2QefBake(60);
        }
        this.rock2.qefDirty = true;
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        if (this.workspaceMode === 'rock2' && this.rock2.inspectorPanel === 'simulation')
        {
            this.rebuildInspector();
        }
    }

    _resetRock2Simulation()
    {
        const Sim = this.rock2.simulator;
        const Stack = this.rock2.stack;
        if (!Sim || !Stack) return;
        Sim.resetToPristineBase(Stack.simulationStack || []);
        if (this.rock2View)
        {
            this.rock2View.syncSimulatorGpuVolume(Sim);
            if (this.rock2View.renderMode === 'qef-mesh') this._scheduleRock2QefBake(80);
        }
        this.rock2.qefDirty = true;
        this._syncRock2WindDebugAndLiveHud();
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        if (this.workspaceMode === 'rock2' && this.rock2.inspectorPanel === 'simulation')
        {
            this.rebuildInspector();
        }
    }

    /**
     * Resolves active/previewed Hydraulic & Wind Debug parameters (`5079e133`) and updates
     * live DOM badges/readouts/wind-rose without touching sliders!
     */
    _syncRock2WindDebugAndLiveHud()
    {
        const Sim = this.rock2?.simulator;
        const Stack = this.rock2?.stack;
        if (!Sim || !Stack) return;

        const SimStack = Stack.simulationStack || [];
        const Sel = this._getSelectedRock2SimLayer();
        const Authority = getAuthoritativeRock2WindLayer(SimStack);
        const AuthHyd = getAuthoritativeRock2HydraulicLayer(SimStack);
        const PreviewLayer = (Sel && Sel.type === 'wind-erosion') ? Sel : Authority;
        const PreviewHydLayer = (Sel && Sel.type === 'hydraulic-erosion') ? Sel : AuthHyd;
        const Src = PreviewLayer?.params || DEFAULT_ROCK2_WIND_EROSION_PARAMS;
        const RainSrc = PreviewHydLayer?.params || DEFAULT_ROCK2_HYDRAULIC_EROSION_PARAMS;

        const Step = Sim.stepCount || 0;
        const RainSteps = Sim.rainStepCount || 0;
        const WindSteps = Sim.windStepCount || 0;
        const IsAllMode = Sim.simPlaybackMode === 'all';
        const IsRainFocus = !IsAllMode && Sim.simSoloProcess === 'hydraulic';

        const AzNow = (Authority && PreviewLayer && Authority.id === PreviewLayer.id && WindSteps > 0)
            ? Sim.currentAzimuthDeg
            : effectiveWindAzimuthAtStep(Src, WindSteps);
        const PrevAz = Number(Src.windAzimuth ?? 35);
        const CNow = windCompassFromAzimuth(AzNow);
        const RegimeLbl = describeWindRegime(Src);

        if (this.rock2View)
        {
            this.rock2View.setWindDebugConfig({
                enabled: Boolean(Sim.showWindDebug),
                showStreamlines: Boolean(Sim.showStreamlines),
                showCompassRing: Boolean(Sim.showCompassRing),
                azimuthDeg: AzNow,
                prevailingAzimuthDeg: PrevAz,
                windSpeed: Number(Src.windSpeed ?? 0.58),
                turbulence: Number(Src.windTurbulence ?? 0.65),
                streamlining: Number(Src.windStreamlining ?? 0.55),
                curtainHeight: Number(Src.windCurtainHeight ?? 0.42),
                gustiness: Number(Src.windGustiness ?? 0.45),
                seed: Number(Src.seed ?? 4029),
                phase: WindSteps
            });
        }

        // Top-right 3D Stage HUD Pill
        const HudWrap = document.getElementById('hud-rock2-sim-wrap');
        const HudTxt = document.getElementById('hud-rock2-sim');
        if (HudWrap && HudTxt)
        {
            const ShowHud = Sim.liveSimRunning || Step > 0 || Sim.showWindDebug;
            HudWrap.style.display = ShowHud ? '' : 'none';
            if (IsRainFocus)
            {
                HudTxt.textContent = Step > 0
                    ? `${RainSteps || Step} st · Rain ${Math.round(Number(RainSrc.rainIntensity ?? 0.76) * 100)}%`
                    : `Rain ${Math.round(Number(RainSrc.rainIntensity ?? 0.76) * 100)}%`;
            }
            else if (IsAllMode)
            {
                HudTxt.textContent = `${Step} st · R:${RainSteps} W:${WindSteps}`;
            }
            else
            {
                HudTxt.textContent = Step > 0
                    ? `${WindSteps || Step} st · ${CNow.fromPoint}→${CNow.towardPoint}`
                    : `${CNow.fromPoint}→${CNow.towardPoint}`;
            }
        }

        // Inspector live KPI & Flow Debug Readout (in-place DOM update so sliders never lose focus!)
        const KpiStepEl = document.getElementById('r2-sim-kpi-steps');
        if (KpiStepEl) KpiStepEl.textContent = `${Step} st`;
        const KpiStepSub = document.getElementById('r2-sim-kpi-steps-sub');
        if (KpiStepSub)
        {
            KpiStepSub.textContent = Sim.liveSimRunning
                ? `LIVE · ${Sim.lastStepMs.toFixed(1)} ms`
                : (Step > 0 ? `R:${RainSteps} · W:${WindSteps}` : 'Paused');
        }

        const KpiCarveEl = document.getElementById('r2-sim-kpi-carve');
        if (KpiCarveEl) KpiCarveEl.textContent = `${(Sim.metrics.maxCarveDepthM * 100).toFixed(1)} cm`;
        const KpiCarveSub = document.getElementById('r2-sim-kpi-carve-sub');
        if (KpiCarveSub) KpiCarveSub.textContent = `${Sim.metrics.erodedVolumeM3.toFixed(2)} m³ carved`;

        const KpiDepEl = document.getElementById('r2-sim-kpi-dep');
        if (KpiDepEl) KpiDepEl.textContent = `${(Sim.metrics.maxDepositDepthM * 100).toFixed(1)} cm`;
        const KpiDepSub = document.getElementById('r2-sim-kpi-dep-sub');
        if (KpiDepSub) KpiDepSub.textContent = `${Sim.metrics.depositedVolumeM3.toFixed(2)} m³ deposited`;

        const SeasonStatusEl = document.getElementById('r2-sim-season-status');
        if (SeasonStatusEl)
        {
            if (Sim.liveSimRunning)
            {
                const Label = IsAllMode
                    ? `Running Rain + Wind · Step ${Step} (R:${RainSteps} W:${WindSteps})`
                    : (IsRainFocus
                        ? `Running Rain & Runoff · Step ${RainSteps} · Rain ${Math.round(Number(RainSrc.rainIntensity ?? 0.76) * 100)}%`
                        : `Running Wind Season · Step ${WindSteps} · From ${CNow.fromPoint} → ${CNow.towardPoint} (${Math.round(AzNow)}°)`);
                SeasonStatusEl.textContent = `${Label} · ${Sim.lastStepMs.toFixed(1)} ms/frame`;
            }
            else
            {
                SeasonStatusEl.textContent = `${Sim.simPauseReason || 'Ready'} · Step ${Step}`;
            }
        }

        const ReadoutEl = document.getElementById('r2-wind-debug-readout');
        if (ReadoutEl)
        {
            const ShowRainReadout = (Sel && Sel.type === 'hydraulic-erosion') || (!Sel && IsRainFocus);
            if (ShowRainReadout)
            {
                const RStats = Sim.rainSwarm?.stats;
                const DropTxt = (RStats && RainSteps > 0)
                    ? `Drops ${RStats.minDropMm.toFixed(2)}–${RStats.maxDropMm.toFixed(2)} mm (μ ${RStats.meanDropMm.toFixed(2)} mm) · ${RStats.activeRunoffCount} surface runoff streams (${RStats.fallingDropCount} sky drops, ${RStats.dripDetachments} overhang drips) · Stream power Ω̄ ${RStats.meanStreamPower.toFixed(2)} (peak ${RStats.maxStreamPower.toFixed(2)}).`
                    : `Mean raindrop ${Number(RainSrc.dropletSizeMean ?? 1.85).toFixed(2)} mm (spread ${Math.round(Number(RainSrc.dropletSizeSpread ?? 0.68) * 100)}%) · Rain intensity ${Math.round(Number(RainSrc.rainIntensity ?? 0.76) * 100)}% · Rill convergence ${Math.round(Number(RainSrc.rillConvergence ?? 0.76) * 100)}%.`;
                ReadoutEl.textContent = `5079e133 3D Hydraulic Runoff: ${DropTxt}`;
            }
            else
            {
                const AuthNote = (PreviewLayer && Authority && Authority.id !== PreviewLayer.id)
                    ? ' Previewing selected layer — topmost enabled Wind layer drives simulation.'
                    : '';
                const IsFixed = Number(Src.windShiftMode ?? 0) === 0;
                const BaseTxt = IsFixed
                    ? `Prevailing wind blows toward ${CNow.towardPoint} (${Math.round(CNow.towardDeg)}°) — FROM ${CNow.fromPoint} (${Math.round(CNow.fromDeg)}°).`
                    : `Wind blowing toward ${CNow.towardPoint} (${Math.round(CNow.towardDeg)}°) — FROM ${CNow.fromPoint} (${Math.round(CNow.fromDeg)}°), ${RegimeLbl}; step ${WindSteps}.`;
                const PStats = Sim.particleSwarm?.stats;
                const GrainTxt = (PStats && WindSteps > 0)
                    ? ` Grains ${PStats.minGrainMm.toFixed(2)}–${PStats.maxGrainMm.toFixed(2)} mm (μ ${PStats.meanGrainMm.toFixed(2)} mm) · Impact F̄ ${PStats.meanImpactForce.toFixed(2)} (peak ${PStats.maxImpactForce.toFixed(2)}, ${PStats.thresholdBounces} hard-rock bounces).`
                    : ` Mean grain ${Number(Src.particleSizeMean ?? 0.35).toFixed(2)} mm (spread ${Math.round(Number(Src.particleSizeSpread ?? 0.72) * 100)}%) · Impact gain ${Number(Src.impactForceScale ?? 1.0).toFixed(2)}×.`;
                ReadoutEl.textContent = `${BaseTxt} Speed ${Math.round(Number(Src.windSpeed ?? 0.58) * 100)}%.${GrainTxt}${AuthNote}`;
            }
        }

        // Update 8-sector realized wind-rose bars in place
        const RoseMetaEl = document.getElementById('r2-wind-rose-meta');
        if (RoseMetaEl) RoseMetaEl.textContent = WindSteps > 0 ? `${WindSteps} wind st` : '0 wind st';
        const Shares = Sim.directionSectorShares || [];
        const PeakShare = Math.max(0.18, ...Shares);
        for (let k = 0; k < 8; k++)
        {
            const BarEl = document.getElementById(`r2-wind-rose-bar-${k}`);
            const PctEl = document.getElementById(`r2-wind-rose-pct-${k}`);
            const sh = Shares[k] || 0;
            if (BarEl) BarEl.style.height = `${Math.max(4, Math.round((sh / PeakShare) * 34))}px`;
            if (PctEl) PctEl.textContent = `${Math.round(sh * 100)}%`;
        }
    }

    /**
     * Applies a Rock Formation 1.0 Weathering Preset (Cracks, Onion-Skin Exfoliation, Thermal 90°,
     * Basic Weathering, Karst Tafoni & Karren, etc.) directly onto `doc.weatheringStack`
     * WITHOUT touching `doc.layers` (the Scene Outliner)!
     */
    _applyRock2WeatheringPreset(PresetId = 'plain')
    {
        const Stack = this.rock2?.stack;
        if (!Stack) return;
        this._pushRock2UndoSnapshot();
        const Preset = getRock2WeatheringPreset(PresetId);
        Stack.weatheringPresetId = Preset.id;
        Stack.weatheringStack = buildRock2WeatheringPresetLayers(Preset.id);
        Stack.weatheringSim = createDefaultRock2WeatheringSim({
            ...(Stack.weatheringSim || {}),
            climate: Preset.climate || Stack.weatheringSim?.climate || 'desert_thermal',
            ...(Preset.simOverrides || {})
        });
        stepRock2WeatheringSimulation(Stack.weatheringSim, 0);
        this.rock2.selectedWeatheringLayerId = Stack.weatheringStack[0]?.id || null;
        this.rock2.inspectorPanel = 'weathering';
        this._rebuildRock2StackNow(false);
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _addRock2WeatheringLayer(LayerType = 'basic_weathering')
    {
        const Stack = this.rock2?.stack;
        if (!Stack) return;
        this._pushRock2UndoSnapshot();
        if (!Array.isArray(Stack.weatheringStack)) Stack.weatheringStack = [];
        const NewLyr = createRock2WeatheringLayer(LayerType);
        Stack.weatheringStack.push(NewLyr);
        Stack.weatheringPresetId = 'custom';
        this.rock2.selectedWeatheringLayerId = NewLyr.id;
        this.rock2.inspectorPanel = 'weathering';
        this._rebuildRock2StackNow(false);
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _duplicateRock2WeatheringLayer(LayerId)
    {
        const Stack = this.rock2?.stack;
        if (!Stack || !Array.isArray(Stack.weatheringStack)) return;
        const Idx = Stack.weatheringStack.findIndex(W => W.id === LayerId);
        if (Idx < 0) return;
        this._pushRock2UndoSnapshot();
        const Copy = cloneRock2WeatheringLayer(Stack.weatheringStack[Idx]);
        Stack.weatheringStack.splice(Idx + 1, 0, Copy);
        Stack.weatheringPresetId = 'custom';
        this.rock2.selectedWeatheringLayerId = Copy.id;
        this._rebuildRock2StackNow(false);
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _moveRock2WeatheringLayer(LayerId, Dir)
    {
        const Stack = this.rock2?.stack;
        if (!Stack || !Array.isArray(Stack.weatheringStack)) return;
        const Idx = Stack.weatheringStack.findIndex(W => W.id === LayerId);
        const NextIdx = Idx + Dir;
        if (Idx < 0 || NextIdx < 0 || NextIdx >= Stack.weatheringStack.length) return;
        this._pushRock2UndoSnapshot();
        const [Item] = Stack.weatheringStack.splice(Idx, 1);
        Stack.weatheringStack.splice(NextIdx, 0, Item);
        Stack.weatheringPresetId = 'custom';
        this._rebuildRock2StackNow(false);
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _deleteRock2WeatheringLayer(LayerId)
    {
        const Stack = this.rock2?.stack;
        if (!Stack || !Array.isArray(Stack.weatheringStack)) return;
        const Idx = Stack.weatheringStack.findIndex(W => W.id === LayerId);
        if (Idx < 0) return;
        this._pushRock2UndoSnapshot();
        Stack.weatheringStack.splice(Idx, 1);
        Stack.weatheringPresetId = Stack.weatheringStack.length ? 'custom' : 'plain';
        if (this.rock2.selectedWeatheringLayerId === LayerId)
        {
            this.rock2.selectedWeatheringLayerId = Stack.weatheringStack[Math.max(0, Idx - 1)]?.id || null;
        }
        this._rebuildRock2StackNow(false);
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _stepRock2WeatheringSim(DeltaYears = 100)
    {
        const Stack = this.rock2?.stack;
        if (!Stack) return;
        this._pushRock2UndoSnapshot();
        if (!Stack.weatheringSim) Stack.weatheringSim = createDefaultRock2WeatheringSim();
        if (DeltaYears === 0)
        {
            Stack.weatheringSim.exposureYears = 0;
            Stack.weatheringSim.simStepCount = 0;
        }
        stepRock2WeatheringSimulation(Stack.weatheringSim, DeltaYears);
        this._rebuildRock2StackNow(false);
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _selectRock2StarterStack(StarterId)
    {
        this._pushRock2UndoSnapshot();
        const PrevSimStack = Array.isArray(this.rock2?.stack?.simulationStack) && this.rock2.stack.simulationStack.length > 0
            ? JSON.parse(JSON.stringify(this.rock2.stack.simulationStack))
            : [createRock2SimulationLayer('wind-erosion')];
        const Next = createDefaultRock2Document(StarterId);
        Next.simulationStack = normalizeRock2SimulationStack(PrevSimStack);
        this.rock2.stack = Next;
        this.rock2.selectedLayerId = Next.layers[0]?.id || null;
        this.rock2.selectedInstanceIndex = -1;
        this.rock2.selectedWeatheringLayerId = Next.weatheringStack[0]?.id || null;
        this.rock2.selectedSimLayerId = Next.simulationStack[0]?.id || null;
        if (this.rock2View) this.rock2View.selectedInstanceIndex = -1;
        this._rebuildRock2StackNow(true);
        this._syncRock2ToolbarButtons();
        this._buildPresetStrip();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _addRock2Layer(NodeType)
    {
        this._pushRock2UndoSnapshot();
        const Stack = this.rock2.stack;
        const Count = Stack.layers.length;

        if (isRock2ModifierType(NodeType))
        {
            if (NodeType === 'sculpt_layer')
            {
                const SculptLayer = createRock2Layer('sculpt_layer');
                Stack.layers.push(SculptLayer);
                this.rock2.selectedLayerId = SculptLayer.id;
                this.rock2.selectedInstanceIndex = -1;
                if (this.rock2View)
                {
                    this.rock2View.showGizmos = true;
                    this.rock2View.selectedInstanceIndex = -1;
                    this.rock2View.setActiveLayer(SculptLayer);
                    this.rock2View.setSculptBrushPreview(SculptLayer.params);
                    this.rock2View.setGizmoToolMode('sculpt');
                }
                this._rebuildRock2StackNow(false);
                this._syncRock2ToolbarButtons();
                this.refreshChrome();
                this.rebuildInspector();
                return;
            }

            const B = this.rock2.compiled?.bounds;
            const OrigX = B ? Number(((B.minX + B.maxX) * 0.5).toFixed(2)) : 0.0;
            const OrigY = B ? Number((B.minY + (B.maxY - B.minY) * 0.45).toFixed(2)) : 1.85;
            const OrigZ = B ? Number(((B.minZ + B.maxZ) * 0.5).toFixed(2)) : 0.0;

            const ModLayer = createRock2Layer(NodeType, {
                params: {
                    originX: OrigX,
                    originY: OrigY,
                    originZ: OrigZ,
                    strikeYawDeg: 22.0,
                    dipPitchDeg: 70.0,
                    crackGapWidth: 0.045,
                    lipChamfer: 0.05,
                    normalHeave: 0.08,
                    dipSlip: 0.16,
                    seed: 401 + Count * 97
                }
            });
            Stack.layers.push(ModLayer);
            this.rock2.selectedLayerId = ModLayer.id;
            this.rock2.selectedInstanceIndex = -1;
            if (this.rock2View)
            {
                this.rock2View.selectedInstanceIndex = -1;
                this.rock2View.setGizmoToolMode('path');
            }
            this._rebuildRock2StackNow(false);
            this._syncRock2ToolbarButtons();
            this.refreshChrome();
            this.rebuildInspector();
            return;
        }

        // Gently offset newly stacked rock layers when > 0 so they are immediately visible in 3D space!
        const Angle = Count * 2.15;
        const OffsetR = Count === 0 ? 0.0 : Math.min(2.2, 0.95 + Count * 0.25);
        const PosX = Count === 0 ? 0.0 : Number((Math.cos(Angle) * OffsetR).toFixed(2));
        const PosZ = Count === 0 ? 0.0 : Number((Math.sin(Angle) * OffsetR).toFixed(2));

        const NewLayer = createRock2Layer(NodeType, {
            combineMode: Count === 0 ? 'union' : 'smooth_union',
            blendRadius: 0.32,
            posX: PosX,
            posY: 0.0,
            posZ: PosZ,
            seed: 101 + Count * 137
        });
        Stack.layers.push(NewLayer);
        this.rock2.selectedLayerId = NewLayer.id;
        this._rebuildRock2StackNow(false);
        this._syncRock2ToolbarButtons();
        this.refreshChrome();
        this.rebuildInspector();
    }

    _moveRock2Layer(LayerId, Dir)
    {
        const Layers = this.rock2.stack.layers;
        const Idx = Layers.findIndex(L => L.id === LayerId);
        const Target = Idx + Dir;
        if (Idx < 0 || Target < 0 || Target >= Layers.length) return;
        this._pushRock2UndoSnapshot();
        const [Moved] = Layers.splice(Idx, 1);
        Layers.splice(Target, 0, Moved);
        this._rebuildRock2StackNow(false);
        this.refreshChrome();
        this.rebuildInspector();
    }

    _toggleSoloRock2Layer(LayerId)
    {
        const Layers = this.rock2.stack.layers;
        const Target = Layers.find(L => L.id === LayerId);
        if (!Target) return;
        this._pushRock2UndoSnapshot();
        const NextSolo = !Target.solo;
        for (const L of Layers) L.solo = false;
        Target.solo = NextSolo;
        if (NextSolo) Target.enabled = true;
        this.rock2.selectedLayerId = Target.id;
        this._rebuildRock2StackNow(false);
        this.refreshChrome();
        this.rebuildInspector();
    }

    _duplicateRock2Layer(LayerId)
    {
        const Layers = this.rock2.stack.layers;
        const Idx = Layers.findIndex(L => L.id === LayerId);
        if (Idx < 0) return;
        this._pushRock2UndoSnapshot();
        const Copy = cloneRock2Layer(Layers[Idx]);
        if (isRock2ModifierType(Copy.type))
        {
            Copy.params.originX = Number(((Copy.params.originX || 0) + 0.65).toFixed(2));
            Copy.params.seed = (((Copy.params.seed || 401) + 137) % 9999) + 1;
        }
        else
        {
            Copy.params.posX = Number(((Copy.params.posX || 0) + 0.85).toFixed(2));
        }
        Layers.splice(Idx + 1, 0, Copy);
        this.rock2.selectedLayerId = Copy.id;
        this._rebuildRock2StackNow(false);
        this.refreshChrome();
        this.rebuildInspector();
    }

    _deleteRock2Layer(LayerId)
    {
        const Layers = this.rock2.stack.layers;
        if (Layers.length <= 1) return;
        const Idx = Layers.findIndex(L => L.id === LayerId);
        if (Idx < 0) return;
        this._pushRock2UndoSnapshot();
        Layers.splice(Idx, 1);
        if (this.rock2.selectedLayerId === LayerId)
        {
            this.rock2.selectedLayerId = Layers[Math.max(0, Idx - 1)]?.id || Layers[0]?.id || null;
        }
        this._rebuildRock2StackNow(false);
        this.refreshChrome();
        this.rebuildInspector();
    }

    _rebuildRock2StackNow(Reframe = false)
    {
        const Compiled = compileRock2Stack(this.rock2.stack);
        this.rock2.compiled = Compiled;
        this.rock2.qefDirty = true;

        if (this.rock2.simulator)
        {
            this.rock2.simulator.notifyUpstreamRockEdited(
                this.rock2.stack,
                Compiled,
                this.rock2.stack?.simulationStack || []
            );
        }

        if (this.rock2View)
        {
            this.rock2View.setActiveLayer(this._getSelectedRock2Layer());
            this.rock2View.setCompiledStack(Compiled, { reframe: Reframe });
            this.rock2View.syncSimulatorGpuVolume(this.rock2.simulator);
            if (this.rock2View.renderMode === 'qef-mesh')
            {
                this._scheduleRock2QefBake(150);
            }
        }
        this._syncRock2WindDebugAndLiveHud();

        const StackLbl = document.getElementById('hud-rock2-stack');
        if (StackLbl) StackLbl.textContent = this.rock2.stack.name || 'Plain Rock Stack';
        const LyrHud = document.getElementById('hud-rock2-layers');
        if (LyrHud) LyrHud.textContent = String(Compiled.compiledLayers.length);
        const BlkHud = document.getElementById('hud-rock2-blocks');
        if (BlkHud) BlkHud.textContent = String(Compiled.primitives.length);
        const TrisHud = document.getElementById('hud-rock2-tris');
        if (TrisHud && this.rock2.qefDirty) TrisHud.textContent = 'Live SDF';
    }

    _scheduleRock2QefBake(DelayMs = 150)
    {
        if (this.rock2._qefTimer) clearTimeout(this.rock2._qefTimer);
        this.rock2._qefTimer = setTimeout(() =>
        {
            this.rock2._qefTimer = null;
            this._bakeRock2QefMeshNow();
        }, DelayMs);
    }

    _bakeRock2QefMeshNow()
    {
        if (!this.rock2.compiled) this._rebuildRock2StackNow(false);
        const Res = this.rock2.meshResolution || this.rock2.stack.meshResolution || 72;
        const { mesh, sdfStats } = bakeRock2StackQefMesh(this.rock2.compiled, {
            resolution: Res,
            simulator: this.rock2.simulator
        });
        this.rock2.qefMesh = mesh;
        this.rock2.qefStats = sdfStats;
        this.rock2.qefDirty = false;
        this.rock2View?.uploadQefMesh(mesh, sdfStats);

        const TrisHud = document.getElementById('hud-rock2-tris');
        if (TrisHud) TrisHud.textContent = `${(sdfStats.triangles / 1000).toFixed(1)}k`;
        if (this.workspaceMode === 'rock2') this.refreshChrome();
    }

    _exportRock2Asset(Format)
    {
        const SafeSlug = (this.rock2.stack.name || 'rockformation-2-stack')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'rockformation-2-stack';

        if (Format === 'json')
        {
            const JsonText = JSON.stringify(serializeRock2Document(this.rock2.stack), null, 2);
            this._triggerDownload(new Blob([JsonText], { type: 'application/json' }), `${SafeSlug}.rock2.json`);
            return;
        }

        if (this.rock2.qefDirty || !this.rock2.qefMesh)
        {
            this._bakeRock2QefMeshNow();
        }
        const Mesh = this.rock2.qefMesh;
        if (!Mesh || !Mesh.indices.length) return;

        if (Format === 'glb')
        {
            const Bytes = exportFractureMeshGlb(Mesh, { name: SafeSlug, format: 'frontier-rockformation-2.0' }, this.rock2.qefStats || {});
            this._triggerDownload(new Blob([Bytes], { type: 'model/gltf-binary' }), `${SafeSlug}.glb`);
        }
        else if (Format === 'stl')
        {
            const Bytes = exportFractureMeshBinaryStl(Mesh, SafeSlug);
            this._triggerDownload(new Blob([Bytes], { type: 'application/octet-stream' }), `${SafeSlug}.stl`);
        }
        else
        {
            const Text = exportFractureMeshObj(Mesh, SafeSlug);
            this._triggerDownload(new Blob([Text], { type: 'text/plain' }), `${SafeSlug}.obj`);
        }
    }

    _buildRock2Outliner()
    {
        const Stack = this.rock2.stack;
        const Compiled = this.rock2.compiled;
        const Stats = this.rock2.qefStats;
        const HasSoloRock = Stack.layers.some(L => L.enabled && L.solo && !isRock2ModifierType(L.type));
        const HasSoloMod = !HasSoloRock && Stack.layers.some(L => L.enabled && L.solo && isRock2ModifierType(L.type));
        const HasSolo = HasSoloRock || HasSoloMod;

        const LeftTitle = document.getElementById('left-panel-title');
        if (LeftTitle) LeftTitle.textContent = 'Outliner';
        const StatLbl1 = document.getElementById('stat-label-1');
        const StatLbl2 = document.getElementById('stat-label-2');
        if (StatLbl1) StatLbl1.textContent = 'Objects ON';
        if (StatLbl2) StatLbl2.textContent = 'Primitives';
        const SearchInp = document.getElementById('scene-search');
        if (SearchInp) SearchInp.placeholder = 'Filter outliner rocks, booleans or faults…';
        const ActiveModCount = Compiled ? (Compiled.compiledModifiers?.length || 0) : 0;
        const ActiveWthCount = Compiled ? (Compiled.compiledWeathering?.activeCount || 0) : 0;
        const LeftFoot = document.getElementById('left-footer-label');
        if (LeftFoot) LeftFoot.textContent = ActiveWthCount > 0
            ? `Rock Outliner (Geometry) · Weathering Stack: ${ActiveWthCount} ON`
            : (ActiveModCount > 0
                ? `Rock Outliner · ${ActiveModCount} Kinematic Modifier${ActiveModCount === 1 ? '' : 's'}`
                : 'Rock Outliner (Geometry) · Separate Weathering Stack');
        const StageTitle = document.getElementById('stage-bar-title');
        if (StageTitle) StageTitle.textContent = ActiveWthCount > 0
            ? `RockFormation 2.0 · Outliner + Weathering Stack (${ActiveWthCount})`
            : 'RockFormation 2.0 · Outliner & Weathering Stack';
        const InspFootL = document.getElementById('inspector-foot-left');
        const InspFootR = document.getElementById('inspector-foot-right');
        if (InspFootL) InspFootL.textContent = ActiveWthCount > 0
            ? `Pure-SDF · ${ActiveWthCount} Weathering Layer${ActiveWthCount === 1 ? '' : 's'} Active`
            : (ActiveModCount > 0 ? 'Pure-SDF · T⁻¹(p) Rigid Faults' : 'Pure-SDF Rock Outliner + Weathering Stack');
        if (InspFootR)
        {
            InspFootR.textContent = this.rock2.inspectorPanel === 'simulation'
                ? 'Real-Time Simulation Layers (5079e133)'
                : (this.rock2.inspectorPanel === 'weathering' ? 'Weathering & Erosion Stack' : 'Outliner Geometry Object');
        }

        const ActiveLayerCount = (Compiled ? Compiled.compiledLayers.length : 0) + ActiveModCount;
        const TotalBlocks = Compiled ? Compiled.primitives.length : 0;
        const CountPill = document.getElementById('outliner-count-pill');
        if (CountPill) CountPill.textContent = String(Stack.layers.length);
        const HidLbl = document.getElementById('outliner-hidden-label');
        if (HidLbl) HidLbl.textContent = `${TotalBlocks} prims`;
        const StatOn = document.getElementById('stat-terrains-on');
        if (StatOn) StatOn.textContent = String(ActiveLayerCount);
        const StatTot = document.getElementById('stat-layers-total');
        if (StatTot) StatTot.textContent = String(TotalBlocks);
        const SubEl = document.getElementById('outliner-subtitle');
        if (SubEl) SubEl.textContent = `${Stack.layers.length} Nodes · ${TotalBlocks} Primitives`;

        const Outliner = document.getElementById('OutlinerContent');
        Outliner.innerHTML = '';

        const Group = MakeEl('div', 'tree-group');
        Group.appendChild(MakeEl('div', 'tree-group-title', [
            ConstructGlyph('Layers'),
            MakeEl('span', '', HasSolo ? 'Rock Outliner (SOLO ACTIVE)' : 'Rock Geometry Outliner (#01 → Top)'),
            MakeEl('span', 'group-count', String(Stack.layers.length))
        ]));

        const Q = (this.outlinerSearch || '').toLowerCase();
        const OpShort = {
            union: 'Union',
            smooth_union: 'Smooth',
            chamfer_union: 'Chamfer',
            subtract: 'Subtract',
            chamfer_subtract: 'Chamfer Cut',
            intersect: 'Intersect'
        };

        for (let I = 0; I < Stack.layers.length; I++)
        {
            const Lyr = Stack.layers[I];
            const IsMod = isRock2ModifierType(Lyr.type);
            const IsSculpt = Lyr.type === 'sculpt_layer';
            const IsBool = !IsMod && I > 0 && isRock2BooleanLayer(Lyr);
            const Def = getRock2NodeSpec(Lyr.type);
            if (Q && !Lyr.name.toLowerCase().includes(Q) && !Def.name.toLowerCase().includes(Q)) continue;

            const IsSel = Lyr.id === this.rock2.selectedLayerId;
            const IsMuted = !Lyr.enabled
                || (IsMod
                    ? (HasSoloMod ? !Lyr.solo : (HasSoloRock && !Lyr.solo && Lyr.params?.targetScope !== 'single_layer'))
                    : (HasSoloRock && !Lyr.solo));
            const ToneKey = Lyr.params?.stoneTone || 'clay';
            const Tone = ROCK2_STONE_TONES[ToneKey] || ROCK2_STONE_TONES.clay;

            const Card = MakeEl('div',
                'rock2-layer-card'
                + (IsSculpt ? ' sculpt-card' : (IsMod ? ' modifier-card' : (IsBool ? ' boolean-card' : '')))
                + (IsSel ? ' selected' : '')
                + (IsMuted ? ' muted' : '')
            );
            Card.addEventListener('click', () =>
            {
                this.rock2.selectedLayerId = Lyr.id;
                this.rock2.selectedInstanceIndex = -1;
                this.rock2.inspectorPanel = 'outliner';
                if (this.rock2View)
                {
                    this.rock2View.selectedInstanceIndex = -1;
                    this.rock2View.setActiveLayer(Lyr);
                    if (IsSculpt)
                    {
                        this.rock2View.setSculptBrushPreview(Lyr.params);
                        this.rock2View.setGizmoToolMode('sculpt');
                    }
                    else if (IsBool && (Lyr.generator?.type || 'none') === 'none' && this.rock2View.gizmoToolMode === 'path')
                    {
                        this.rock2View.setGizmoToolMode('translate');
                    }
                }
                this._syncRock2ToolbarButtons();
                this.refreshChrome();
                this.rebuildInspector();
            });

            const IdxBadge = MakeEl('span', 'rock2-layer-idx', `#${String(I + 1).padStart(2, '0')}`);
            const Dot = MakeEl('span', 'rock2-tone-dot' + (IsSculpt ? ' sculpt-dot' : (IsMod ? ' mod-dot' : (IsBool ? ' bool-dot' : ''))));
            Dot.style.background = IsSculpt ? '#10b981' : (IsMod ? '#f59e0b' : (IsBool ? '#f43f5e' : Tone.hex));
            const NameEl = MakeEl('span', 'rock2-layer-name', Lyr.name);
            const TopRow = MakeEl('div', 'rock2-layer-top', [IdxBadge, Dot, NameEl]);

            let MetaItems = [];
            if (IsSculpt)
            {
                const DabN = Array.isArray(Lyr.params?.dabs) ? Lyr.params.dabs.length : 0;
                const BTag = (Lyr.params?.brushOp || 'add').toUpperCase();
                const ModPill = MakeEl('span', 'rock2-op-pill op-sculpt', 'MOD · SCULPT');
                const NodeTag = MakeEl('span', 'rock2-node-tag', BTag);
                const DabPill = MakeEl('span', 'rock2-gen-pill mod-gen-pill', `DABS ×${DabN}`);
                MetaItems = [ModPill, NodeTag, DabPill];
            }
            else if (IsMod)
            {
                const ModeMap = {
                    single_plane: 'SINGLE',
                    parallel_family: `FAMILY ×${Math.max(2, Math.round(Lyr.params?.planeCount ?? 3))}`,
                    conjugate_pair: 'X-SHEAR',
                    radial_wedge: `RADIAL ×${Math.max(3, Math.round(Lyr.params?.planeCount ?? 3))}`
                };
                const ModeTag = ModeMap[Lyr.params?.splitMode] || 'FAULT';
                const ModPill = MakeEl('span', 'rock2-op-pill op-modifier', 'MOD · FAULT');
                const NodeTag = MakeEl('span', 'rock2-node-tag', ModeTag);
                const TipPill = MakeEl('span', 'rock2-gen-pill mod-gen-pill', (Lyr.params?.vTaperDepth ?? 0) > 0.001 ? 'BLIND V' : 'CLEAVE');
                MetaItems = [ModPill, NodeTag, TipPill];
            }
            else
            {
                const OpLabel = I === 0
                    ? 'Base'
                    : (IsBool ? `BOOL · ${(OpShort[Lyr.combineMode] || 'Subtract').toUpperCase()}` : (OpShort[Lyr.combineMode] || 'Union'));
                const OpClass = I === 0 ? 'op-union' : (IsBool ? 'op-boolean' : `op-${Lyr.combineMode}`);
                const OpPill = MakeEl('span', `rock2-op-pill ${OpClass}`, OpLabel);
                const NodeTag = MakeEl('span', 'rock2-node-tag', Def.name);
                MetaItems = [OpPill, NodeTag];

                const GenType = Lyr.generator?.type || 'none';
                if (GenType !== 'none')
                {
                    const CompLyr = Compiled?.compiledLayers?.find(C => C.id === Lyr.id);
                    const InstN = CompLyr ? CompLyr.instanceCount : evaluateRock2GeneratorInstances(Lyr.generator, Lyr.params).instances.length;
                    const GenShort = GenType === 'array' && Lyr.generator?.arrayMode === 'hex'
                        ? 'HEX'
                        : (GenType === 'spline' && Lyr.generator?.splineMode === 'arch_span' ? 'ARCH' : GenType.toUpperCase());
                    MetaItems.push(MakeEl('span', 'rock2-gen-pill', `${GenShort} ×${InstN}`));
                }
            }
            const Meta = MakeEl('div', 'rock2-layer-meta', MetaItems);

            const Actions = MakeEl('div', 'rock2-layer-actions');

            const BtnUp = MakeEl('button', 'rock2-mini-btn', '↑');
            BtnUp.type = 'button';
            BtnUp.title = 'Move layer earlier in stack (toward #01 Base)';
            BtnUp.disabled = (I === 0);
            BtnUp.addEventListener('click', E => { E.stopPropagation(); this._moveRock2Layer(Lyr.id, -1); });

            const BtnDn = MakeEl('button', 'rock2-mini-btn', '↓');
            BtnDn.type = 'button';
            BtnDn.title = 'Move layer later in stack';
            BtnDn.disabled = (I === Stack.layers.length - 1);
            BtnDn.addEventListener('click', E => { E.stopPropagation(); this._moveRock2Layer(Lyr.id, +1); });

            let BtnBool = null;
            if (!IsMod && I > 0)
            {
                BtnBool = MakeEl('button', 'rock2-mini-btn bool-toggle-btn' + (IsBool ? ' bool-on' : ''), 'B');
                BtnBool.type = 'button';
                BtnBool.title = IsBool
                    ? 'Boolean Cutter Active (Semi-Transparent Red in 3D) — click to switch back to solid rock'
                    : 'Mark this rock layer as a Semi-Transparent Red 3D Boolean Cutter (Subtract / Chamfer / Intersect)';
                BtnBool.addEventListener('click', E =>
                {
                    E.stopPropagation();
                    this._pushRock2UndoSnapshot();
                    setRock2LayerBooleanMode(Lyr, !IsBool);
                    if (!IsBool && this.rock2View) this.rock2View.showBooleanGhosts = true;
                    this._rebuildRock2StackNow(false);
                    this._syncRock2ToolbarButtons();
                    this.refreshChrome();
                    this.rebuildInspector();
                });
            }

            const BtnSolo = MakeEl('button', 'rock2-mini-btn' + (Lyr.solo ? ' solo-on' : ''), 'S');
            BtnSolo.type = 'button';
            BtnSolo.title = 'Solo isolate this rock layer';
            BtnSolo.addEventListener('click', E => { E.stopPropagation(); this._toggleSoloRock2Layer(Lyr.id); });

            const BtnEye = MakeEl('button', 'rock2-mini-btn' + (Lyr.enabled ? ' eye-on' : ''), ConstructGlyph(Lyr.enabled ? 'Eye' : 'EyeOff'));
            BtnEye.type = 'button';
            BtnEye.title = Lyr.enabled ? 'Mute / hide layer' : 'Enable layer';
            BtnEye.addEventListener('click', E =>
            {
                E.stopPropagation();
                this._pushRock2UndoSnapshot();
                Lyr.enabled = !Lyr.enabled;
                this._rebuildRock2StackNow(false);
                this.refreshChrome();
                this.rebuildInspector();
            });

            const BtnDup = MakeEl('button', 'rock2-mini-btn', ConstructGlyph('Copy'));
            BtnDup.type = 'button';
            BtnDup.title = 'Duplicate layer';
            BtnDup.addEventListener('click', E => { E.stopPropagation(); this._duplicateRock2Layer(Lyr.id); });

            const BtnDel = MakeEl('button', 'rock2-mini-btn', ConstructGlyph('Trash'));
            BtnDel.type = 'button';
            BtnDel.title = Stack.layers.length <= 1 ? 'At least 1 base layer is kept in stack' : 'Delete layer';
            BtnDel.disabled = (Stack.layers.length <= 1);
            BtnDel.addEventListener('click', E => { E.stopPropagation(); this._deleteRock2Layer(Lyr.id); });

            if (BtnBool) Actions.append(BtnUp, BtnDn, BtnBool, BtnSolo, BtnEye, BtnDup, BtnDel);
            else Actions.append(BtnUp, BtnDn, BtnSolo, BtnEye, BtnDup, BtnDel);
            const BotRow = MakeEl('div', 'rock2-layer-bottom', [Meta, Actions]);

            Card.append(TopRow, BotRow);
            Group.appendChild(Card);
        }

        Outliner.appendChild(Group);

        // Sync bottom telemetry status bar
        const MainStat = document.getElementById('status-main');
        const TilesStat = document.getElementById('status-tiles');
        const SlabStat = document.getElementById('status-slab');
        const SelLayer = this._getSelectedRock2Layer();
        if (MainStat) MainStat.textContent = `${Stack.name} · ${SelLayer ? SelLayer.name : 'Layer Stack'}`;
        if (TilesStat)
        {
            TilesStat.textContent = Stats && !this.rock2.qefDirty
                ? `4³ Sparse Bricks: ${Stats.activeBricks} (${Stats.brickOccupancyPct.toFixed(1)}% occ)`
                : `Active Layers: ${ActiveLayerCount}/${Stack.layers.length} · Plain Blocks: ${TotalBlocks}`;
        }
        if (SlabStat)
        {
            const FaultPlanes = Compiled?.compiledModifiers?.reduce((s, m) => s + (m.planes?.length || 0), 0) || 0;
            SlabStat.textContent = FaultPlanes > 0
                ? `SDF Planes: ${Compiled ? Compiled.totalPlanes : 0} · Fault Planes: ${FaultPlanes} · 100% Pure-SDF`
                : `SDF Planes: ${Compiled ? Compiled.totalPlanes : 0} · Zero Mesh->SDF`;
        }
    }

    _buildRock2SplitFaultInspector(Content, Stack, Layer, LayerIdx, Def, SavedOpen, OnLive, OnCommit)
    {
        const P = Layer.params;
        const Compiled = this.rock2.compiled;
        const CompMod = Compiled?.compiledModifiers?.find(M => M.id === Layer.id) || null;
        const SplitMode = P.splitMode || 'single_plane';
        const IsBlind = (P.vTaperDepth ?? 0.0) > 0.001;

        const Trio = MakeEl('div', 'kpi-trio', [
            MakeEl('div', 'kpi-card highlight', [
                MakeEl('span', 'kpi-label', 'Modifier Node'),
                MakeEl('strong', 'kpi-val', `#${String(LayerIdx + 1).padStart(2, '0')} FAULT`),
                MakeEl('span', 'kpi-sub', Def.name)
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', 'Fault Surfaces'),
                MakeEl('strong', 'kpi-val', String(CompMod ? CompMod.planes.length : 1)),
                MakeEl('span', 'kpi-sub', `${CompMod ? CompMod.blocks.length : 2} rigid blocks`)
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', 'Kinematics'),
                MakeEl('strong', 'kpi-val', IsBlind ? 'Blind V' : 'T⁻¹(p)'),
                MakeEl('span', 'kpi-sub', IsBlind ? `arrest @ ${(P.vTaperDepth ?? 0).toFixed(2)}m` : '0 Mesh→SDF')
            ])
        ]);
        Content.appendChild(Trio);

        // 1. Split Mode & Stack Scope
        const ScopeTitle = 'Split Mode & Stack Scope';
        const ScopeGrp = MakePropertyGroup(
            ScopeTitle,
            'SplitFault',
            SplitMode.replace('_', ' ').toUpperCase(),
            SavedOpen(ScopeTitle, true),
            'Cleave all rock layers below this modifier in the stack or target a single specific rock layer.'
        );

        ScopeGrp.Body.appendChild(MakeSelectRow(
            'Split Mode',
            [
                ['Single Custom Plane (3D Gizmo)', 'single_plane'],
                ['Parallel Fault Family', 'parallel_family'],
                ['Conjugate X-Shear Pair', 'conjugate_pair'],
                ['Radial / Wedge Cleave', 'radial_wedge']
            ],
            SplitMode,
            Val =>
            {
                this._pushRock2UndoSnapshot();
                P.splitMode = Val;
                if (Val === 'parallel_family' && (P.planeCount ?? 1) < 2) P.planeCount = 3;
                if (Val === 'conjugate_pair' && (P.planeCount ?? 1) < 2) P.planeCount = 2;
                if (Val === 'radial_wedge' && (P.planeCount ?? 1) < 3) P.planeCount = 3;
                this._rebuildRock2StackNow(false);
                this.refreshChrome();
                this.rebuildInspector();
            }
        ));

        const TargetScope = P.targetScope === 'single_layer' ? 'single_layer' : 'stack_below';
        ScopeGrp.Body.appendChild(MakeSelectRow(
            'Target Scope',
            [
                ['All Rock Layers Below (#01 → Here)', 'stack_below'],
                ['Single Specific Rock Layer', 'single_layer']
            ],
            TargetScope,
            Val =>
            {
                this._pushRock2UndoSnapshot();
                P.targetScope = Val;
                if (Val === 'single_layer' && !P.targetLayerId)
                {
                    const FirstRock = Stack.layers.find(L => !isRock2ModifierType(L.type));
                    if (FirstRock) P.targetLayerId = FirstRock.id;
                }
                this._rebuildRock2StackNow(false);
                this.refreshChrome();
                this.rebuildInspector();
            }
        ));

        if (TargetScope === 'single_layer')
        {
            const RockLayers = Stack.layers.filter(L => !isRock2ModifierType(L.type));
            if (RockLayers.length > 0)
            {
                ScopeGrp.Body.appendChild(MakeSelectRow(
                    'Target Rock Layer',
                    RockLayers.map((L, idx) => [`#${String(idx + 1).padStart(2, '0')} ${L.name}`, L.id]),
                    P.targetLayerId || RockLayers[0].id,
                    Val =>
                    {
                        this._pushRock2UndoSnapshot();
                        P.targetLayerId = Val;
                        this._rebuildRock2StackNow(false);
                        this.refreshChrome();
                    }
                ));
            }
        }

        ScopeGrp.Body.appendChild(MakeSelectRow(
            'Fracture Seam Tint',
            [
                ['Natural Fresh Seam Shade', 'inherit'],
                ...Object.entries(ROCK2_STONE_TONES).map(([k, t]) => [t.label, k])
            ],
            P.stoneTone || 'inherit',
            Val =>
            {
                this._pushRock2UndoSnapshot();
                P.stoneTone = Val;
                this._rebuildRock2StackNow(false);
            }
        ));

        ScopeGrp.Body.appendChild(MakeSliderPillRow('Fault Seed', 1, 9999, 1, P.seed ?? 401, 0, '#', V => { P.seed = Math.round(V); OnLive(); }, OnCommit));

        const ScopeBtns = MakeEl('div', 'studio-btn-row');
        const MutBtn = MakeEl('button', 'button', '🎲 Mutate Fault Seed');
        MutBtn.type = 'button';
        MutBtn.addEventListener('click', () =>
        {
            this._pushRock2UndoSnapshot();
            P.seed = (((P.seed || 401) * 1664525 + 1013904223) >>> 0) % 9999 + 1;
            this._rebuildRock2StackNow(false);
            this.rebuildInspector();
        });
        const CenterBtn = MakeEl('button', 'button', 'Center Gizmo on Rock');
        CenterBtn.type = 'button';
        CenterBtn.addEventListener('click', () =>
        {
            this._pushRock2UndoSnapshot();
            const B = this.rock2.compiled?.bounds;
            P.originX = B ? Number(((B.minX + B.maxX) * 0.5).toFixed(2)) : 0.0;
            P.originY = B ? Number((B.minY + (B.maxY - B.minY) * 0.45).toFixed(2)) : 1.8;
            P.originZ = B ? Number(((B.minZ + B.maxZ) * 0.5).toFixed(2)) : 0.0;
            this._rebuildRock2StackNow(false);
            this.rebuildInspector();
        });
        ScopeBtns.append(MutBtn, CenterBtn);
        ScopeGrp.Body.appendChild(ScopeBtns);
        Content.appendChild(ScopeGrp.Group);

        // 2. Orientation & Origin (3D Fault Gizmo)
        const AttTitle = 'Orientation & Origin (3D Gizmo)';
        const AttGrp = MakePropertyGroup(
            AttTitle,
            'Gizmo',
            `${Math.round(P.strikeYawDeg ?? 18)}° / ${Math.round(P.dipPitchDeg ?? 68)}°`,
            SavedOpen(AttTitle, true),
            'Drag O (Origin), N (Normal Arrow), STR (Strike Ring), or DIP (Dip Arc) directly on the 3D Fault Plane Disc in the viewport.'
        );

        AttGrp.Body.appendChild(MakeSliderPillRow('Plane Origin X', -16.0, 16.0, 0.05, P.originX ?? 0.0, 2, 'm', V => { P.originX = V; OnLive(); }, OnCommit));
        AttGrp.Body.appendChild(MakeSliderPillRow('Plane Origin Y', -4.0, 16.0, 0.05, P.originY ?? 1.8, 2, 'm', V => { P.originY = V; OnLive(); }, OnCommit));
        AttGrp.Body.appendChild(MakeSliderPillRow('Plane Origin Z', -16.0, 16.0, 0.05, P.originZ ?? 0.0, 2, 'm', V => { P.originZ = V; OnLive(); }, OnCommit));
        AttGrp.Body.appendChild(MakeSliderPillRow('Strike Yaw', -180.0, 180.0, 0.5, P.strikeYawDeg ?? 18.0, 1, '°', V => { P.strikeYawDeg = V; OnLive(); }, OnCommit));
        AttGrp.Body.appendChild(MakeSliderPillRow('Dip Pitch', 0.0, 90.0, 0.5, P.dipPitchDeg ?? 68.0, 1, '°', V => { P.dipPitchDeg = V; OnLive(); }, OnCommit));

        if (SplitMode === 'conjugate_pair')
        {
            AttGrp.Body.appendChild(MakeSliderPillRow(
                'Conjugate Inter-Angle',
                20.0, 150.0, 0.5, P.conjugateAngleDeg ?? 62.0, 1, '°',
                V => { P.conjugateAngleDeg = V; OnLive(); },
                OnCommit
            ));
        }
        Content.appendChild(AttGrp.Group);

        // 3. Family Distribution (ONLY shown in multi-plane modes — zero dead controls!)
        if (SplitMode !== 'single_plane')
        {
            const FamTitle = 'Family Distribution';
            const FamBadge = SplitMode === 'radial_wedge' ? 'WEDGES' : 'MULTI-PLANE';
            const FamGrp = MakePropertyGroup(
                FamTitle,
                'Layers',
                FamBadge,
                SavedOpen(FamTitle, true),
                SplitMode === 'radial_wedge'
                    ? 'Control radial cleave sector count, angular jitter, and per-sector dip variation.'
                    : 'Control multi-plane count, fault spacing, spacing irregularity, and per-plane dip variation.'
            );

            if (SplitMode === 'parallel_family')
            {
                FamGrp.Body.appendChild(MakeSliderPillRow(
                    'Plane Count', 2, 16, 1, Math.max(2, Math.round(P.planeCount ?? 3)), 0, '×',
                    V => { P.planeCount = Math.round(V); OnLive(); },
                    () => { OnCommit(); this.rebuildInspector(); }
                ));
                FamGrp.Body.appendChild(MakeSliderPillRow('Spacing', 0.25, 6.0, 0.05, P.spacing ?? 1.25, 2, 'm', V => { P.spacing = V; OnLive(); }, OnCommit));
                FamGrp.Body.appendChild(MakeSliderPillRow('Spacing Jitter', 0.0, 1.0, 0.02, P.spacingJitter ?? 0.18, 2, '', V => { P.spacingJitter = V; OnLive(); }, OnCommit));
                FamGrp.Body.appendChild(MakeSliderPillRow('Dip Jitter', 0.0, 25.0, 0.5, P.dipJitterDeg ?? 2.5, 1, '°', V => { P.dipJitterDeg = V; OnLive(); }, OnCommit));
            }
            else if (SplitMode === 'conjugate_pair')
            {
                const ConjCount = Math.min(16, Math.max(2, Math.round(P.planeCount ?? 2)));
                FamGrp.Body.appendChild(MakeSliderPillRow(
                    'Set Plane Count', 2, 16, 1, ConjCount, 0, '×',
                    V => { P.planeCount = Math.round(V); OnLive(); },
                    () => { OnCommit(); this.rebuildInspector(); }
                ));
                if (ConjCount > 2)
                {
                    FamGrp.Body.appendChild(MakeSliderPillRow('Set Spacing', 0.35, 6.0, 0.05, P.spacing ?? 1.45, 2, 'm', V => { P.spacing = V; OnLive(); }, OnCommit));
                    FamGrp.Body.appendChild(MakeSliderPillRow('Spacing Jitter', 0.0, 1.0, 0.02, P.spacingJitter ?? 0.18, 2, '', V => { P.spacingJitter = V; OnLive(); }, OnCommit));
                }
                FamGrp.Body.appendChild(MakeSliderPillRow('Dip Jitter', 0.0, 25.0, 0.5, P.dipJitterDeg ?? 2.5, 1, '°', V => { P.dipJitterDeg = V; OnLive(); }, OnCommit));
            }
            else if (SplitMode === 'radial_wedge')
            {
                FamGrp.Body.appendChild(MakeSliderPillRow(
                    'Wedge Sector Count', 3, 12, 1, Math.max(3, Math.round(P.planeCount ?? 3)), 0, '×',
                    V => { P.planeCount = Math.round(V); OnLive(); },
                    () => { OnCommit(); this.rebuildInspector(); }
                ));
                FamGrp.Body.appendChild(MakeSliderPillRow('Sector Angle Jitter', 0.0, 1.0, 0.02, P.spacingJitter ?? 0.18, 2, '', V => { P.spacingJitter = V; OnLive(); }, OnCommit));
                FamGrp.Body.appendChild(MakeSliderPillRow('Dip Jitter', 0.0, 25.0, 0.5, P.dipJitterDeg ?? 2.5, 1, '°', V => { P.dipJitterDeg = V; OnLive(); }, OnCommit));
            }
            Content.appendChild(FamGrp.Group);
        }

        // 4. Fracture Surface Roughness (Jigsaw Profile)
        const RoughTitle = 'Fracture Surface Roughness';
        const HasMacro = (P.macroWavinessAmp ?? 0.16) > 0.001;
        const HasMicro = (P.microJaggednessAmp ?? 0.045) > 0.001;
        const RoughGrp = MakePropertyGroup(
            RoughTitle,
            'Activity',
            (HasMacro || HasMicro) ? 'JIGSAW TEETH' : 'PLANAR RAZOR',
            SavedOpen(RoughTitle, true),
            'Both severed walls evaluate the identical 2D fracture relief field before T⁻¹(p) slip, so jigsaw teeth interlock across the fault.'
        );

        RoughGrp.Body.appendChild(MakeSliderPillRow(
            'Macro Waviness Amp', 0.0, 1.20, 0.01, P.macroWavinessAmp ?? 0.16, 2, 'm',
            V => { P.macroWavinessAmp = V; OnLive(); },
            () => { OnCommit(); this.rebuildInspector(); }
        ));
        if (HasMacro)
        {
            RoughGrp.Body.appendChild(MakeSliderPillRow('Macro Wavelength', 0.35, 10.0, 0.05, P.macroWavelength ?? 2.8, 2, 'm', V => { P.macroWavelength = V; OnLive(); }, OnCommit));
        }

        RoughGrp.Body.appendChild(MakeSliderPillRow(
            'Micro Jaggedness Amp', 0.0, 0.45, 0.005, P.microJaggednessAmp ?? 0.045, 3, 'm',
            V => { P.microJaggednessAmp = V; OnLive(); },
            () => { OnCommit(); this.rebuildInspector(); }
        ));
        if (HasMicro)
        {
            RoughGrp.Body.appendChild(MakeSliderPillRow('Micro Frequency', 0.40, 8.0, 0.05, P.microFrequency ?? 2.2, 2, '/m', V => { P.microFrequency = V; OnLive(); }, OnCommit));
            RoughGrp.Body.appendChild(MakeSliderPillRow('Roughness Octaves', 1, 4, 1, Math.round(P.octaves ?? 3), 0, 'oct', V => { P.octaves = Math.round(V); OnLive(); }, OnCommit));
        }
        if (HasMacro || HasMicro)
        {
            RoughGrp.Body.appendChild(MakeSliderPillRow('Anisotropy Stretch', 0.25, 4.0, 0.05, P.anisotropyStretch ?? 1.0, 2, '×', V => { P.anisotropyStretch = V; OnLive(); }, OnCommit));
        }
        Content.appendChild(RoughGrp.Group);

        // 5. Aperture & Edge Profile
        const EdgeTitle = 'Aperture & Edge Profile';
        const EdgeGrp = MakePropertyGroup(
            EdgeTitle,
            'Scan',
            IsBlind ? `V-TIP ${(P.vTaperDepth ?? 0).toFixed(2)}m` : 'THROUGH-CUT',
            SavedOpen(EdgeTitle, true),
            'Set V-Taper Depth to 0 for a full through-going cleave, or > 0 for a blind V-crack that arrests cleanly inside the rock.'
        );

        EdgeGrp.Body.appendChild(MakeSliderPillRow('Crack Gap Width', 0.0, 1.20, 0.005, P.crackGapWidth ?? 0.03, 3, 'm', V => { P.crackGapWidth = V; OnLive(); }, OnCommit));
        EdgeGrp.Body.appendChild(MakeSliderPillRow('Lip Chamfer / Bevel', 0.0, 0.65, 0.005, P.lipChamfer ?? 0.04, 3, 'm', V => { P.lipChamfer = V; OnLive(); }, OnCommit));
        EdgeGrp.Body.appendChild(MakeSliderPillRow(
            'V-Taper Depth (0 = Cleave)', 0.0, 8.0, 0.05, P.vTaperDepth ?? 0.0, 2, 'm',
            V => { P.vTaperDepth = V; OnLive(); },
            () => { OnCommit(); this.rebuildInspector(); }
        ));
        if (IsBlind)
        {
            EdgeGrp.Body.appendChild(MakeSliderPillRow('Tip Sharpness', 0.35, 3.50, 0.05, P.tipSharpness ?? 1.35, 2, 'γ', V => { P.tipSharpness = V; OnLive(); }, OnCommit));
        }
        Content.appendChild(EdgeGrp.Group);

        // 6. Kinematic Displacement (T⁻¹p Rigid Slip)
        const KinTitle = 'Kinematic Displacement (T⁻¹p Slip)';
        const KinGrp = MakePropertyGroup(
            KinTitle,
            'Move',
            'RIGID T⁻¹(p)',
            SavedOpen(KinTitle, true),
            'True rigid-body inverse pullback: severed rock blocks dilate, shear along strike/dip, hinge-tilt, and topple without stretching.'
        );

        KinGrp.Body.appendChild(MakeSliderPillRow('Normal Heave', -0.50, 4.00, 0.01, P.normalHeave ?? 0.0, 2, 'm', V => { P.normalHeave = V; OnLive(); }, OnCommit));
        KinGrp.Body.appendChild(MakeSliderPillRow('Strike-Slip Shear', -4.50, 4.50, 0.01, P.strikeSlip ?? 0.0, 2, 'm', V => { P.strikeSlip = V; OnLive(); }, OnCommit));
        KinGrp.Body.appendChild(MakeSliderPillRow('Dip-Slip Throw', -4.50, 4.50, 0.01, P.dipSlip ?? 0.0, 2, 'm', V => { P.dipSlip = V; OnLive(); }, OnCommit));
        KinGrp.Body.appendChild(MakeSliderPillRow('Block Hinge Tilt', -55.0, 55.0, 0.5, P.hingeTiltDeg ?? 0.0, 1, '°', V => { P.hingeTiltDeg = V; OnLive(); }, OnCommit));
        KinGrp.Body.appendChild(MakeSliderPillRow('Gravity Settle / Topple', -1.50, 2.50, 0.02, P.gravitySettle ?? 0.0, 2, 'm', V => { P.gravitySettle = V; OnLive(); }, OnCommit));

        const KinBtns = MakeEl('div', 'studio-btn-row');
        const ZeroSlipBtn = MakeEl('button', 'button', 'Zero Kinematic Slip (Close Seam)');
        ZeroSlipBtn.type = 'button';
        ZeroSlipBtn.addEventListener('click', () =>
        {
            this._pushRock2UndoSnapshot();
            P.normalHeave = 0.0;
            P.strikeSlip = 0.0;
            P.dipSlip = 0.0;
            P.hingeTiltDeg = 0.0;
            P.gravitySettle = 0.0;
            this._rebuildRock2StackNow(false);
            this.rebuildInspector();
        });
        KinBtns.appendChild(ZeroSlipBtn);
        KinGrp.Body.appendChild(KinBtns);
        Content.appendChild(KinGrp.Group);
    }

    _buildRock2SculptLayerInspector(Content, Stack, Layer, LayerIdx, Def, SavedOpen, OnLive, OnCommit)
    {
        const P = Layer.params;
        if (!P.brushPolarity) P.brushPolarity = 'add';
        const Dabs = Array.isArray(P.dabs) ? P.dabs : (P.dabs = []);
        const StrokeSet = new Set(Dabs.map((D, I) => D.strokeId ?? I));
        const IsPainting = this.rock2View?.gizmoToolMode === 'sculpt';
        const EffOpNow = resolveRock2EffectiveSculptOp(P.brushOp || 'add', P.brushPolarity || 'add', false, false);

        const Trio = MakeEl('div', 'kpi-trio', [
            MakeEl('div', 'kpi-card highlight', [
                MakeEl('span', 'kpi-label', '3D Sculpt Brush'),
                MakeEl('strong', 'kpi-val', IsPainting ? (EffOpNow === 'erase' ? 'ERASE (X)' : 'ACTIVE (B)') : 'READY (B / X)'),
                MakeEl('span', 'kpi-sub', `${P.brushPolarity === 'sub' ? '− SUB · ' : '+ ADD · '}${EffOpNow.toUpperCase()}`)
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', 'Recorded Dabs'),
                MakeEl('strong', 'kpi-val', `${Dabs.length}`),
                MakeEl('span', 'kpi-sub', `${StrokeSet.size} strokes · max 1024`)
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', 'SDF Pipeline'),
                MakeEl('strong', 'kpi-val', 'Pure SDF'),
                MakeEl('span', 'kpi-sub', '0 Mesh→SDF')
            ])
        ]);
        Content.appendChild(Trio);

        // 1. 3D Viewport Brush Mode, + / − Polarity & Erase Palette
        const BrushTitle = '3D Pure-SDF Sculpt & Erase Brushes';
        const BrushGrp = MakePropertyGroup(
            BrushTitle,
            'Brush',
            IsPainting ? (EffOpNow === 'erase' ? 'ERASING IN 3D' : 'PAINTING IN 3D') : 'CLICK ROCK TO SCULPT',
            SavedOpen(BrushTitle, true),
            'Drag on any rock or sweep across floating SDF fragments! Press X for Volumetric Erase, - / + for Sub/Add polarity, Shift to Smooth, [ / ] for radius.'
        );

        const ActivateRow = MakeEl('div', 'studio-btn-row');
        const PaintBtn = MakeEl('button', 'button' + (IsPainting && EffOpNow !== 'erase' ? ' export-button' : ''), IsPainting && EffOpNow !== 'erase' ? '✓ Sculpt Active (B / Esc)' : '🖌 Sculpt Brush (B)');
        PaintBtn.type = 'button';
        PaintBtn.addEventListener('click', () => this._activateRock2SculptTool());

        const EraseQuickBtn = MakeEl('button', 'button' + (IsPainting && EffOpNow === 'erase' ? ' export-button' : ''), IsPainting && EffOpNow === 'erase' ? '✕ Erase SDF Active (X)' : '✕ 3D Erase Brush (X)');
        EraseQuickBtn.type = 'button';
        EraseQuickBtn.addEventListener('click', () => this._activateRock2SculptTool('erase'));
        ActivateRow.append(PaintBtn, EraseQuickBtn);
        BrushGrp.Body.appendChild(ActivateRow);

        // + Add / − Subtract-Carve Polarity Toggle Bar
        const PolBar = MakeEl('div', 'rock2-sculpt-polarity-bar');
        const BtnPolAdd = MakeEl('button', 'rock2-polarity-btn pol-add' + (P.brushPolarity !== 'sub' && P.brushOp !== 'erase' && P.brushOp !== 'carve' ? ' active' : ''), '+ Add / Build (+)');
        BtnPolAdd.type = 'button';
        BtnPolAdd.title = 'Outward additive sculpting (+ key)';
        BtnPolAdd.addEventListener('click', () =>
        {
            P.brushPolarity = 'add';
            if (P.brushOp === 'carve' || P.brushOp === 'erase') P.brushOp = 'add';
            if (this.rock2View)
            {
                this.rock2View.showGizmos = true;
                this.rock2View.setSculptBrushPreview(P);
                this.rock2View.setGizmoToolMode('sculpt');
            }
            this._syncRock2ToolbarButtons();
            this.refreshChrome();
            this.rebuildInspector();
        });

        const BtnPolSub = MakeEl('button', 'rock2-polarity-btn pol-sub' + ((P.brushPolarity === 'sub' || P.brushOp === 'carve' || P.brushOp === 'erase') ? ' active' : ''), '− Sub / Carve (−)');
        BtnPolSub.type = 'button';
        BtnPolSub.title = 'Inward subtractive carving & shrink (− key)';
        BtnPolSub.addEventListener('click', () =>
        {
            P.brushPolarity = 'sub';
            if (P.brushOp === 'add') P.brushOp = 'carve';
            if (this.rock2View)
            {
                this.rock2View.showGizmos = true;
                this.rock2View.setSculptBrushPreview(P);
                this.rock2View.setGizmoToolMode('sculpt');
            }
            this._syncRock2ToolbarButtons();
            this.refreshChrome();
            this.rebuildInspector();
        });
        PolBar.append(BtnPolAdd, BtnPolSub);
        BrushGrp.Body.appendChild(PolBar);

        const BrushItems = [
            { id: 'add',     title: P.brushPolarity === 'sub' ? 'Clay (−)' : 'Clay (+)', sub: P.brushPolarity === 'sub' ? 'Deep scoop' : 'Build mass' },
            { id: 'carve',   title: 'Carve (−)',    sub: 'Zero-rind cut' },
            { id: 'erase',   title: 'Erase SDF',    sub: 'Delete (X)', isErase: true },
            { id: 'flatten', title: 'Flatten',      sub: 'Scrape facet' },
            { id: 'smooth',  title: 'Smooth',       sub: 'Relax (Shift)' },
            { id: 'inflate', title: P.brushPolarity === 'sub' ? 'Deflate (−)' : 'Inflate (+)', sub: P.brushPolarity === 'sub' ? 'Inward shrink' : 'Outward bulge' },
            { id: 'crease',  title: 'Crease (−)',   sub: 'Ctrl = Ridge (+)' }
        ];
        const BrushGrid = MakeEl('div', 'rock2-sculpt-brush-grid');
        for (const BItem of BrushItems)
        {
            const Cls = 'rock2-sculpt-brush-btn'
                + (BItem.isErase ? ' erase-brush' : '')
                + ((P.brushOp || 'add') === BItem.id ? ' active' : '');
            const BBtn = MakeEl('button', Cls, [
                MakeEl('span', '', BItem.title),
                MakeEl('small', '', BItem.sub)
            ]);
            BBtn.type = 'button';
            BBtn.addEventListener('click', () =>
            {
                P.brushOp = BItem.id;
                if (BItem.id === 'carve') P.brushPolarity = 'sub';
                if (this.rock2View)
                {
                    this.rock2View.showGizmos = true;
                    this.rock2View.setSculptBrushPreview(P);
                    this.rock2View.setGizmoToolMode('sculpt');
                }
                this._syncRock2ToolbarButtons();
                this.refreshChrome();
                this.rebuildInspector();
            });
            BrushGrid.appendChild(BBtn);
        }
        BrushGrp.Body.appendChild(BrushGrid);

        // 1-Click Floating SDF Fragment Cleaner right below the brush palette!
        const CleanRow = MakeEl('div', 'studio-btn-row');
        const CleanFloatBtn = MakeEl('button', 'button', this._lastFloaterCleanMessage ? `🧹 Delete Floating SDFs (${this._lastFloaterCleanMessage})` : '🧹 Delete Disconnected Floating SDFs');
        CleanFloatBtn.type = 'button';
        CleanFloatBtn.title = '26-connected Pure-SDF island scan: automatically deletes mid-air floating SDF crumbs & slivers while preserving grounded rocks.';
        CleanFloatBtn.addEventListener('click', () => this._cleanRock2FloatingSdfs());
        CleanRow.appendChild(CleanFloatBtn);
        BrushGrp.Body.appendChild(CleanRow);

        const SyncPreview = () =>
        {
            if (this.rock2View) this.rock2View.setSculptBrushPreview(P);
        };

        BrushGrp.Body.appendChild(MakeSliderPillRow('Brush Radius ([ / ])', 0.08, 6.00, 0.02, P.brushRadius ?? 0.78, 2, 'm', V => { P.brushRadius = V; SyncPreview(); }, OnCommit));
        BrushGrp.Body.appendChild(MakeSliderPillRow('Brush Strength', 0.04, 1.00, 0.02, P.brushStrength ?? 0.58, 2, 'w', V => { P.brushStrength = V; SyncPreview(); }, OnCommit));
        BrushGrp.Body.appendChild(MakeSliderPillRow('Edge Hardness', 0.0, 1.00, 0.02, P.brushHardness ?? 0.42, 2, 'w', V => { P.brushHardness = V; SyncPreview(); }, OnCommit));
        BrushGrp.Body.appendChild(MakeSliderPillRow('Stroke Spacing', 0.08, 0.80, 0.02, P.strokeSpacing ?? 0.28, 2, '×R', V => { P.strokeSpacing = V; SyncPreview(); }, OnCommit));

        BrushGrp.Body.appendChild(MakeSelectRow(
            'Mirror Symmetry',
            [
                ['Off (Asymmetric)', 'none'],
                ['Mirror X (±X Bilateral)', 'x'],
                ['Mirror Z (±Z Bilateral)', 'z'],
                ['Quad Mirror (±X & ±Z)', 'xz']
            ],
            P.symmetryMode || 'none',
            Val =>
            {
                P.symmetryMode = Val;
                SyncPreview();
                this.rebuildInspector();
            }
        ));

        BrushGrp.Body.appendChild(MakeSelectRow(
            'Target Stack Scope',
            [
                ['All Rock Layers Below (#01 … Prev)', 'stack_below'],
                ['Immediate Rock Layer Below Only', 'single_layer']
            ],
            P.targetScope || 'stack_below',
            Val =>
            {
                this._pushRock2UndoSnapshot();
                P.targetScope = Val;
                this._rebuildRock2StackNow(false);
                this.refreshChrome();
                this.rebuildInspector();
            }
        ));
        Content.appendChild(BrushGrp.Group);

        // 2. Custom Stone Tone Painting + Non-Destructive Stroke History
        const HistTitle = 'Sculpt Tone & Stroke History';
        const HistGrp = MakePropertyGroup(
            HistTitle,
            'Layers',
            `${Dabs.length} DABS`,
            SavedOpen(HistTitle, true),
            'Every brush stroke is stored non-destructively in this SDF Sculpt Layer — mute, reorder, undo individual strokes, or bake to QEF mesh anytime.'
        );

        HistGrp.Body.appendChild(MakeSliderPillRow(
            'Paint Custom Stone Tone', 0, 1, 1, P.useCustomTone ?? 0, 0, '',
            V => { P.useCustomTone = Math.round(V); },
            () => { OnCommit(); this.rebuildInspector(); }
        ));

        if ((P.useCustomTone ?? 0) > 0.5)
        {
            const SwatchGrid = MakeEl('div', 'rock2-swatch-grid');
            for (const [ToneId, Tone] of Object.entries(ROCK2_STONE_TONES))
            {
                const Sw = MakeEl('button', 'rock2-swatch-btn' + (P.brushTone === ToneId ? ' active' : ''));
                Sw.type = 'button';
                const Dot = MakeEl('i');
                Dot.style.background = Tone.hex;
                Sw.append(Dot, MakeEl('span', '', Tone.label));
                Sw.addEventListener('click', () =>
                {
                    P.brushTone = ToneId;
                    this.rebuildInspector();
                });
                SwatchGrid.appendChild(Sw);
            }
            HistGrp.Body.appendChild(SwatchGrid);
        }

        const HistBtns = MakeEl('div', 'studio-btn-row');
        const BtnUndoStroke = MakeEl('button', 'button', 'Undo Last Stroke');
        BtnUndoStroke.type = 'button';
        BtnUndoStroke.disabled = Dabs.length === 0;
        BtnUndoStroke.addEventListener('click', () =>
        {
            this._pushRock2UndoSnapshot();
            undoLastRock2SculptStroke(Layer);
            this._rebuildRock2StackNow(false);
            this.refreshChrome();
            this.rebuildInspector();
        });

        const BtnClearDabs = MakeEl('button', 'button', 'Clear All Dabs');
        BtnClearDabs.type = 'button';
        BtnClearDabs.disabled = Dabs.length === 0;
        BtnClearDabs.addEventListener('click', () =>
        {
            this._pushRock2UndoSnapshot();
            clearRock2SculptLayer(Layer);
            this._rebuildRock2StackNow(false);
            this.refreshChrome();
            this.rebuildInspector();
        });
        HistBtns.append(BtnUndoStroke, BtnClearDabs);
        HistGrp.Body.appendChild(HistBtns);

        const LayerActRow = MakeEl('div', 'studio-btn-row');
        const BtnDup = MakeEl('button', 'button', 'Duplicate Sculpt Layer');
        BtnDup.type = 'button';
        BtnDup.addEventListener('click', () => this._duplicateRock2Layer(Layer.id));
        LayerActRow.appendChild(BtnDup);
        if (Stack.layers.length > 1)
        {
            const BtnDel = MakeEl('button', 'button', 'Delete Sculpt Layer');
            BtnDel.type = 'button';
            BtnDel.addEventListener('click', () => this._deleteRock2Layer(Layer.id));
            LayerActRow.appendChild(BtnDel);
        }
        HistGrp.Body.appendChild(LayerActRow);
        Content.appendChild(HistGrp.Group);
    }

    _buildRock2WeatheringStackInspector(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit)
    {
        if (!Array.isArray(Stack.weatheringStack)) Stack.weatheringStack = [];
        if (!Stack.weatheringSim) Stack.weatheringSim = createDefaultRock2WeatheringSim();
        const WStack = Stack.weatheringStack;
        const Sim = Stack.weatheringSim;
        const CompiledW = this.rock2.compiled?.compiledWeathering;
        const ActiveCount = CompiledW?.activeCount || 0;
        const HasSolo = WStack.some(W => W.enabled && W.solo);
        const SelW = this._getSelectedRock2WeatheringLayer();
        const SelIdx = SelW ? WStack.findIndex(W => W.id === SelW.id) : -1;
        const SelSpec = SelW ? getRock2WeatheringSpec(SelW.type) : null;

        // Sync Inspector Heading cleanly to the Weathering & Erosion Layer Stack (SEPARATE from Outliner!)
        const Crumb = document.getElementById('inspector-crumb');
        const ObjName = document.getElementById('object-name');
        const ObjType = document.getElementById('object-type');
        const ObjEn = document.getElementById('object-enabled');
        const ObjSym = document.getElementById('object-symbol');
        if (Crumb) Crumb.textContent = SelW
            ? `Weathering Stack / #${String(SelIdx + 1).padStart(2, '0')} ${SelSpec.shortBadge}`
            : 'Weathering & Erosion Layer Stack';
        if (ObjName) ObjName.value = SelW ? SelW.name : 'Weathering & Erosion Stack';
        if (ObjType) ObjType.textContent = SelW
            ? `WEATHERING LAYER · ${SelSpec.shortBadge} · ${Sim.coupled && SelW.params?.simDriven !== false ? 'SIM-COUPLED' : 'PROCEDURAL'}`
            : `SEPARATE FROM OUTLINER · ${ActiveCount} ACTIVE PASSES`;
        if (ObjEn) ObjEn.checked = SelW ? !!SelW.enabled : (ActiveCount > 0);
        if (ObjSym) { ObjSym.innerHTML = ''; ObjSym.appendChild(ConstructGlyph('Layers')); }

        // Top KPI Trio
        const Trio = MakeEl('div', 'kpi-trio', [
            MakeEl('div', 'kpi-card highlight', [
                MakeEl('span', 'kpi-label', 'Weathering Stack'),
                MakeEl('strong', 'kpi-val', `${ActiveCount} / ${WStack.length}`),
                MakeEl('span', 'kpi-sub', 'Separate from Outliner')
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', 'Erosion Sim Age'),
                MakeEl('strong', 'kpi-val', `${Math.round(Sim.exposureYears || 0)} yr`),
                MakeEl('span', 'kpi-sub', Sim.coupled ? 'Sim-Coupled ON' : 'Manual Only')
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', 'Outliner Objects'),
                MakeEl('strong', 'kpi-val', String(Stack.layers.length)),
                MakeEl('span', 'kpi-sub', 'Untouched macro base')
            ])
        ]);
        Content.appendChild(Trio);

        // 1. Rock Formation 1.0 Weathering Presets (Cracks, Onion-Skin Peel, Thermal 90°, Basic Weathering, Karst)
        const PresTitle = 'Rock Formation Weathering Presets';
        const PresGrp = MakePropertyGroup(
            PresTitle,
            'Mountain',
            (Stack.weatheringPresetId || 'plain').toUpperCase(),
            SavedOpen(PresTitle, true),
            '1-click Rock Formation 1.0 weathering recipes (Cracks, Onion-Skin Exfoliation, Thermal 90° Crazing, Basic Weathering, Karst Tafoni & Karren). Populates ONLY the Weathering Stack — your Left Outliner geometry stays 100% untouched!'
        );
        const PresGrid = MakeEl('div', 'rock2-wth-preset-grid');
        for (const P of ROCK2_WEATHERING_PRESETS)
        {
            const Btn = MakeEl('button', 'rock2-wth-preset-btn' + (Stack.weatheringPresetId === P.id ? ' active' : ''));
            Btn.type = 'button';
            Btn.title = P.subtitle;
            Btn.append(
                MakeEl('strong', '', P.name),
                MakeEl('span', '', P.layers.length ? `${P.shortBadge} · ${P.layers.length} LAYER${P.layers.length === 1 ? '' : 'S'}` : 'CLEAR STACK')
            );
            Btn.addEventListener('click', () => this._applyRock2WeatheringPreset(P.id));
            PresGrid.appendChild(Btn);
        }
        PresGrp.Body.appendChild(PresGrid);
        Content.appendChild(PresGrp.Group);

        // 2. Ordered Weathering & Erosion Layer Stack (#01 -> Top) + Add Weathering Layer Buttons
        const StackTitle = 'Weathering & Erosion Layer Stack';
        const StackGrp = MakePropertyGroup(
            StackTitle,
            'Layers',
            HasSolo ? 'SOLO ACTIVE' : `${WStack.length} LAYER${WStack.length === 1 ? '' : 'S'}`,
            SavedOpen(StackTitle, true),
            'Dedicated ordered surface weathering & erosion pass stack (#01 → Top), separate from the Outliner. Stack Onion-Skin Exfoliation, Stress Cracks, Thermal 90° Crazing, Basic Weathering, Chemical Dissolution, Tafoni & Karren in any order.'
        );

        const ListEl = MakeEl('div', 'rock2-wth-stack-list');
        if (WStack.length === 0)
        {
            ListEl.appendChild(MakeEl('div', 'rock2-wth-empty', 'No weathering layers yet — pick a Rock Formation preset above or click any + Weathering Layer below. Your Outliner rock geometry remains cleanly separate.'));
        }
        else
        {
            for (let I = 0; I < WStack.length; I++)
            {
                const WL = WStack[I];
                const WSpec = getRock2WeatheringSpec(WL.type);
                const IsSel = SelW && WL.id === SelW.id;
                const IsMuted = !WL.enabled || (HasSolo && !WL.solo);

                const Card = MakeEl('div', 'rock2-wth-card' + (IsSel ? ' selected' : '') + (IsMuted ? ' muted' : ''));
                Card.addEventListener('click', () =>
                {
                    this.rock2.selectedWeatheringLayerId = WL.id;
                    this._syncRock2ToolbarButtons();
                    this.rebuildInspector();
                });

                const IdxBadge = MakeEl('span', 'rock2-layer-idx', `#${String(I + 1).padStart(2, '0')}`);
                const Dot = MakeEl('span', 'rock2-tone-dot');
                Dot.style.background = WSpec.accent;
                const NameEl = MakeEl('span', 'rock2-layer-name', WL.name);
                const TopRow = MakeEl('div', 'rock2-layer-top', [IdxBadge, Dot, NameEl]);

                const TypePill = MakeEl('span', 'rock2-op-pill op-modifier', WSpec.shortBadge);
                const StrTag = MakeEl('span', 'rock2-node-tag', `${Math.round((WL.params?.strength ?? 0.7) * 100)}%`);
                const MetaItems = [TypePill, StrTag];
                if (Sim.coupled && WL.params?.simDriven !== false)
                {
                    MetaItems.push(MakeEl('span', 'rock2-wth-sim-pill', 'SIM'));
                }

                const MkMini = (Txt, Cls, Title, Disabled, OnClick) =>
                {
                    const B = MakeEl('button', 'rock2-mini-btn ' + Cls, Txt);
                    B.type = 'button';
                    B.title = Title;
                    B.disabled = !!Disabled;
                    B.addEventListener('click', E => { E.stopPropagation(); OnClick(); });
                    return B;
                };

                const ActRow = MakeEl('div', 'rock2-layer-actions', [
                    MkMini(WL.enabled ? '●' : '○', WL.enabled ? 'eye-on' : '', 'Toggle Weathering Layer ON/OFF', false, () =>
                    {
                        this._pushRock2UndoSnapshot();
                        WL.enabled = !WL.enabled;
                        this._rebuildRock2StackNow(false);
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    }),
                    MkMini('S', WL.solo ? 'solo-on' : '', 'Solo Weathering Layer', false, () =>
                    {
                        this._pushRock2UndoSnapshot();
                        WL.solo = !WL.solo;
                        this._rebuildRock2StackNow(false);
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    }),
                    MkMini('↑', '', 'Move Earlier in Weathering Stack', I === 0, () => this._moveRock2WeatheringLayer(WL.id, -1)),
                    MkMini('↓', '', 'Move Later in Weathering Stack', I === WStack.length - 1, () => this._moveRock2WeatheringLayer(WL.id, 1)),
                    MkMini('⧉', '', 'Duplicate Weathering Layer', false, () => this._duplicateRock2WeatheringLayer(WL.id)),
                    MkMini('×', '', 'Remove Weathering Layer', false, () => this._deleteRock2WeatheringLayer(WL.id))
                ]);

                const BotRow = MakeEl('div', 'rock2-layer-bottom', [
                    MakeEl('div', 'rock2-layer-meta', MetaItems),
                    ActRow
                ]);

                Card.append(TopRow, BotRow);
                ListEl.appendChild(Card);
            }
        }
        StackGrp.Body.appendChild(ListEl);

        const AddGrid = MakeEl('div', 'rock2-wth-add-grid');
        for (const Cat of ROCK2_WEATHERING_LAYER_CATALOG)
        {
            const AddBtn = MakeEl('button', 'rock2-wth-add-btn');
            AddBtn.type = 'button';
            AddBtn.title = Cat.desc;
            const AddDot = MakeEl('span', 'rock2-wth-add-dot');
            AddDot.style.background = Cat.accent;
            AddBtn.append(AddDot, MakeEl('span', '', `+ ${Cat.name}`));
            AddBtn.addEventListener('click', () => this._addRock2WeatheringLayer(Cat.type));
            AddGrid.appendChild(AddBtn);
        }
        StackGrp.Body.appendChild(AddGrid);
        Content.appendChild(StackGrp.Group);

        // 3. Selected Weathering Layer Live Parameters (Zero Dead Controls)
        if (SelW && SelSpec)
        {
            const ParamTitle = `Layer Controls · ${SelSpec.name}`;
            const ParamGrp = MakePropertyGroup(
                ParamTitle,
                'Sliders',
                `#${String(SelIdx + 1).padStart(2, '0')} ${SelSpec.shortBadge}`,
                SavedOpen(ParamTitle, true),
                SelSpec.desc
            );

            const WP = SelW.params;
            for (const Ctrl of SelSpec.controls)
            {
                const InitVal = Number(WP[Ctrl.key] ?? SelSpec.defaults[Ctrl.key] ?? 0);
                ParamGrp.Body.appendChild(MakeSliderPillRow(
                    Ctrl.label, Ctrl.min, Ctrl.max, Ctrl.step, InitVal, Ctrl.decimals, Ctrl.unit,
                    V =>
                    {
                        WP[Ctrl.key] = Ctrl.decimals === 0 ? Math.round(V) : V;
                        Stack.weatheringPresetId = 'custom';
                        OnLive();
                    },
                    () => { OnCommit(); this._syncRock2ToolbarButtons(); }
                ));
            }

            // Per-layer Erosion Simulation Coupling + Seed Controls
            ParamGrp.Body.appendChild(MakeSelectRow('Simulation Coupling', [
                ['Coupled to Erosion Sim (Evolves w/ Exposure Age)', 'sim'],
                ['Manual Procedural Only (Ignore Sim Age)', 'manual']
            ], WP.simDriven === false ? 'manual' : 'sim', Val =>
            {
                this._pushRock2UndoSnapshot();
                WP.simDriven = Val !== 'manual';
                OnLive();
                this._syncRock2ToolbarButtons();
                this.rebuildInspector();
            }));

            if (WP.simDriven !== false)
            {
                ParamGrp.Body.appendChild(MakeSliderPillRow(
                    'Sim Coupling Sensitivity', 0.0, 1.5, 0.05, Number(WP.simSensitivity ?? 0.75), 2, '×',
                    V => { WP.simSensitivity = V; OnLive(); },
                    OnCommit
                ));
            }

            const SeedRow = MakeEl('div', 'rock2-gen-tabs cols-2');
            const RandSeedBtn = MakeEl('button', 'rock2-gen-tab', `Randomize Seed (${WP.seed ?? SelSpec.defaults.seed})`);
            RandSeedBtn.type = 'button';
            RandSeedBtn.addEventListener('click', () =>
            {
                this._pushRock2UndoSnapshot();
                WP.seed = Math.floor(1000 + Math.random() * 28000);
                OnLive();
                this.rebuildInspector();
            });
            const ResetLayerBtn = MakeEl('button', 'rock2-gen-tab', 'Reset Layer Defaults');
            ResetLayerBtn.type = 'button';
            ResetLayerBtn.addEventListener('click', () =>
            {
                this._pushRock2UndoSnapshot();
                SelW.params = { ...SelSpec.defaults };
                OnLive();
                this.rebuildInspector();
            });
            SeedRow.append(RandSeedBtn, ResetLayerBtn);
            ParamGrp.Body.appendChild(SeedRow);
            Content.appendChild(ParamGrp.Group);
        }

        // 4. Simulation-Based Erosion Coupling Driver (Bridge for Coupled Rock Erosion Simulation)
        const SimTitle = 'Simulation-Based Erosion Coupling';
        const SimGrp = MakePropertyGroup(
            SimTitle,
            'Sim',
            Sim.coupled ? `${Math.round(Sim.exposureYears || 0)} YR` : 'MANUAL',
            SavedOpen(SimTitle, true),
            'Drives all simulation-coupled layers in the Weathering & Erosion Stack with deterministic climate forcing (solar ΔT, moisture, acidity/salt & exposure time). Designed as the direct bridge for time-stepped physical rock erosion solvers.'
        );

        SimGrp.Body.appendChild(MakeSelectRow('Erosion Sim Driver', [
            ['Coupled (Weathering Stack Evolves with Sim)', 'on'],
            ['Decoupled (Static Manual Weathering Only)', 'off']
        ], Sim.coupled ? 'on' : 'off', Val =>
        {
            this._pushRock2UndoSnapshot();
            Sim.coupled = Val === 'on';
            OnLive();
            this._syncRock2ToolbarButtons();
            this.rebuildInspector();
        }));

        SimGrp.Body.appendChild(MakeSelectRow('Climate Regime', ROCK2_WEATHERING_CLIMATE_OPTIONS, Sim.climate || 'desert_thermal', Val =>
        {
            this._pushRock2UndoSnapshot();
            Sim.climate = Val;
            const C = ROCK2_WEATHERING_CLIMATES[Val];
            if (C)
            {
                Sim.solarDeltaT = C.solarDeltaT;
                Sim.moisture = C.moisture;
                Sim.aciditySalt = C.aciditySalt;
            }
            stepRock2WeatheringSimulation(Sim, 0);
            OnLive();
            this.rebuildInspector();
        }));

        const SimBtns = MakeEl('div', 'rock2-sim-btn-row');
        const MkSimBtn = (Txt, Delta) =>
        {
            const B = MakeEl('button', 'rock2-gen-tab' + (Delta > 0 ? ' active' : ''), Txt);
            B.type = 'button';
            B.addEventListener('click', () => this._stepRock2WeatheringSim(Delta));
            return B;
        };
        SimBtns.append(
            MkSimBtn('+100 yr', 100),
            MkSimBtn('+500 yr', 500),
            MkSimBtn('Reset 0 yr', 0)
        );
        SimGrp.Body.appendChild(SimBtns);

        SimGrp.Body.appendChild(MakeSliderPillRow('Exposure Age', 0, 5000, 25, Number(Sim.exposureYears ?? 0), 0, ' yr',
            V => { Sim.exposureYears = Math.round(V); stepRock2WeatheringSimulation(Sim, 0); OnLive(); },
            () => { OnCommit(); this.rebuildInspector(); }
        ));
        SimGrp.Body.appendChild(MakeSliderPillRow('Solar Thermal ΔT', 10, 90, 1, Number(Sim.solarDeltaT ?? 48), 0, '°C',
            V => { Sim.solarDeltaT = Math.round(V); stepRock2WeatheringSimulation(Sim, 0); OnLive(); }, OnCommit));
        SimGrp.Body.appendChild(MakeSliderPillRow('Rainfall / Moisture', 0.0, 1.0, 0.02, Number(Sim.moisture ?? 0.35), 2, 'w',
            V => { Sim.moisture = V; stepRock2WeatheringSimulation(Sim, 0); OnLive(); }, OnCommit));
        SimGrp.Body.appendChild(MakeSliderPillRow('Salt / Acid Reactivity', 0.0, 1.0, 0.02, Number(Sim.aciditySalt ?? 0.40), 2, 'w',
            V => { Sim.aciditySalt = V; stepRock2WeatheringSimulation(Sim, 0); OnLive(); }, OnCommit));
        SimGrp.Body.appendChild(MakeSliderPillRow('Solar Sun Azimuth', 0, 360, 2, Number(Sim.sunAzimuthDeg ?? 38), 0, '°',
            V => { Sim.sunAzimuthDeg = Math.round(V); OnLive(); }, OnCommit));
        SimGrp.Body.appendChild(MakeSliderPillRow('Sim Coupling Blend', 0.0, 1.0, 0.02, Number(Sim.couplingBlend ?? 0.65), 2, 'w',
            V => { Sim.couplingBlend = V; OnLive(); }, OnCommit));

        Content.appendChild(SimGrp.Group);

        // 5. Stage, QEF Mesh & Export (available directly from Weathering Stack too!)
        this._appendRock2StageExportGroup(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit);
    }

    _buildRock2SimulationStackInspector(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit)
    {
        if (!Array.isArray(Stack.simulationStack)) Stack.simulationStack = [];
        const SimStack = Stack.simulationStack;
        const Sim = this.rock2.simulator;
        const State = Sim.getSimulationControlState(SimStack);
        const HasSolo = SimStack.some(S => S && S.enabled && S.solo);
        const Authority = getAuthoritativeRock2WindLayer(SimStack);
        const AuthHyd = getAuthoritativeRock2HydraulicLayer(SimStack);
        const SelS = this._getSelectedRock2SimLayer();
        const SelIdx = SelS ? SimStack.findIndex(S => S.id === SelS.id) : -1;
        const SelSpec = SelS ? getRock2SimLayerSpec(SelS.type) : null;
        const IsAllMode = Sim.simPlaybackMode === 'all';
        const ActiveSolo = Sim.simSoloProcess || 'hydraulic';

        // Sync Inspector Heading
        const Crumb = document.getElementById('inspector-crumb');
        const ObjName = document.getElementById('object-name');
        const ObjType = document.getElementById('object-type');
        const ObjEn = document.getElementById('object-enabled');
        const ObjSym = document.getElementById('object-symbol');
        if (Crumb) Crumb.textContent = SelS
            ? `Simulation Stack / #${String(SelIdx + 1).padStart(2, '0')} ${SelSpec.shortBadge}`
            : 'Real-Time Simulation Layer Stack';
        if (ObjName) ObjName.value = SelS ? SelS.name : 'Rock Simulation Stack';
        if (ObjType) ObjType.textContent = SelS
            ? `SIMULATION LAYER · ${SelSpec.shortBadge} · ${State.running ? 'RUNNING LIVE' : '5079E133 SOLVER'}`
            : `COMPOSABLE SIMULATION · ${SimStack.filter(S => S.enabled).length} ACTIVE`;
        if (ObjEn) ObjEn.checked = SelS ? !!SelS.enabled : SimStack.some(S => S.enabled);
        if (ObjSym) { ObjSym.innerHTML = ''; ObjSym.appendChild(ConstructGlyph('Sim')); }

        // Top Live Telemetry KPI Trio
        const StepValEl = MakeEl('strong', 'kpi-val', `${State.stepCount} st`);
        StepValEl.id = 'r2-sim-kpi-steps';
        const StepSubEl = MakeEl(
            'span',
            'kpi-sub',
            State.running
                ? `LIVE · ${State.lastStepMs.toFixed(1)} ms`
                : (State.stepCount > 0 ? `R:${State.rainStepCount || 0} · W:${State.windStepCount || 0}` : 'Paused')
        );
        StepSubEl.id = 'r2-sim-kpi-steps-sub';

        const CarveValEl = MakeEl('strong', 'kpi-val', `${(State.metrics.maxCarveDepthM * 100).toFixed(1)} cm`);
        CarveValEl.id = 'r2-sim-kpi-carve';
        const CarveSubEl = MakeEl('span', 'kpi-sub', `${State.metrics.erodedVolumeM3.toFixed(2)} m³ carved`);
        CarveSubEl.id = 'r2-sim-kpi-carve-sub';

        const DepValEl = MakeEl('strong', 'kpi-val', `${(State.metrics.maxDepositDepthM * 100).toFixed(1)} cm`);
        DepValEl.id = 'r2-sim-kpi-dep';
        const DepSubEl = MakeEl('span', 'kpi-sub', `${State.metrics.depositedVolumeM3.toFixed(2)} m³ deposited`);
        DepSubEl.id = 'r2-sim-kpi-dep-sub';

        const StepKpiLabel = IsAllMode ? 'Sim Steps' : (ActiveSolo === 'hydraulic' ? 'Rain Steps' : 'Wind Steps');
        const CarveKpiLabel = ActiveSolo === 'hydraulic' && !IsAllMode ? 'Peak Rill Cut' : 'Peak Carve';
        const DepKpiLabel = ActiveSolo === 'hydraulic' && !IsAllMode ? 'Alluvial Fan' : 'Sediment Deposit';

        const Trio = MakeEl('div', 'kpi-trio', [
            MakeEl('div', 'kpi-card highlight', [
                MakeEl('span', 'kpi-label', StepKpiLabel),
                StepValEl,
                StepSubEl
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', CarveKpiLabel),
                CarveValEl,
                CarveSubEl
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', DepKpiLabel),
                DepValEl,
                DepSubEl
            ])
        ]);
        Content.appendChild(Trio);

        // 1. Simulate This Season (`5079e133` Live Season Playback Card)
        const SeasonTitle = 'Simulate This Season';
        const SeasonGrp = MakePropertyGroup(
            SeasonTitle,
            'Sim',
            State.running ? 'RUNNING LIVE' : (State.stepCount > 0 ? `${State.stepCount} STEPS` : 'READY'),
            SavedOpen(SeasonTitle, true),
            'Real-time 3D Pure-SDF Hydraulic (Rain & Dendritic Runoff) and Aeolian (Wind & Saltation) seasons ported from 5079e133. Run Rain solo, Wind solo, or both seasons together!'
        );

        // 3-Way Season Selector: Solo Rain | Solo Wind | All Active
        const ModeTabs = MakeEl('div', 'rock2-gen-tabs cols-3');
        for (const [Label, TargetKey] of [
            ['Solo: Rain', 'hydraulic'],
            ['Solo: Wind', 'wind'],
            ['Rain + Wind', 'all']
        ])
        {
            const IsActiveTab = TargetKey === 'all' ? IsAllMode : (!IsAllMode && ActiveSolo === TargetKey);
            const TabBtn = MakeEl('button', 'rock2-gen-tab' + (IsActiveTab ? ' active' : ''), Label);
            TabBtn.type = 'button';
            TabBtn.addEventListener('click', () =>
            {
                const WasRunning = Sim.liveSimRunning;
                if (TargetKey === 'all')
                {
                    Sim.simPlaybackMode = 'all';
                }
                else
                {
                    Sim.simPlaybackMode = 'solo';
                    Sim.simSoloProcess = TargetKey;
                    const MatchLyr = SimStack.find(S => S.type === (TargetKey === 'hydraulic' ? 'hydraulic-erosion' : 'wind-erosion'));
                    if (MatchLyr) this.rock2.selectedSimLayerId = MatchLyr.id;
                }
                Sim.applyLiveSimStackParams(SimStack, false);
                if (WasRunning)
                {
                    Sim.startSeason(TargetKey, this.rock2.compiled, SimStack, Stack);
                }
                if (this.rock2View && Sim.sdf) this.rock2View.syncSimulatorGpuVolume(Sim);
                this._syncRock2WindDebugAndLiveHud();
                this._syncRock2ToolbarButtons();
                this.rebuildInspector();
            });
            ModeTabs.appendChild(TabBtn);
        }
        SeasonGrp.Body.appendChild(ModeTabs);

        const ActiveBtnLbl = IsAllMode
            ? (State.running ? '⏸ Pause Rain + Wind' : '▶ Simulate Rain + Wind')
            : (ActiveSolo === 'hydraulic'
                ? (State.running ? '⏸ Pause Rain Season' : '▶ Simulate Rain only')
                : (State.running ? '⏸ Pause Wind Season' : '▶ Simulate Wind only'));

        const HeroBox = MakeEl('div', 'rock2-season-hero');
        const PlayBtn = MakeEl(
            'button',
            'rock2-season-primary-btn' + (State.running ? ' running' : ''),
            ActiveBtnLbl
        );
        PlayBtn.type = 'button';
        PlayBtn.addEventListener('click', () => this._toggleRock2WindSeason(true));

        const SubRow = MakeEl('div', 'rock2-season-subrow');
        const Step1Btn = MakeEl('button', 'rock2-gen-tab', '+1 Step');
        Step1Btn.type = 'button';
        Step1Btn.addEventListener('click', () => this._stepRock2WindSeason(1));

        const Step25Btn = MakeEl('button', 'rock2-gen-tab', '+25 Steps');
        Step25Btn.type = 'button';
        Step25Btn.addEventListener('click', () => this._stepRock2WindSeason(25));

        const ResetSimBtn = MakeEl('button', 'rock2-gen-tab', '↺ Reset Rock');
        ResetSimBtn.type = 'button';
        ResetSimBtn.title = 'Restore pristine base rock SDF (clears accumulated rain & wind erosion)';
        ResetSimBtn.addEventListener('click', () => this._resetRock2Simulation());
        SubRow.append(Step1Btn, Step25Btn, ResetSimBtn);

        const StatusLine = MakeEl('div', 'rock2-season-status', '');
        StatusLine.id = 'r2-sim-season-status';

        HeroBox.append(PlayBtn, SubRow, StatusLine);
        SeasonGrp.Body.appendChild(HeroBox);

        SeasonGrp.Body.appendChild(MakeSliderPillRow(
            'Realtime Speed (Steps/Frame)', 1, 6, 1, Number(Sim.stepsPerFrame ?? 2), 0, '×',
            V => { Sim.stepsPerFrame = Math.round(V); },
            () => {}
        ));

        SeasonGrp.Body.appendChild(MakeSelectRow('3D SDF Sim Grid Quality', [
            ['88³ · Fast Interactive', '88'],
            ['112³ · Sharp Flutes & Ledges (Default)', '112'],
            ['128³ · Ultra-Crisp Ventifact Detail', '128']
        ], String(Sim.targetResolution || 112), Val =>
        {
            Sim.targetResolution = Number(Val) || 112;
            Sim.clearSimulationState();
            if (this.rock2View) this.rock2View.syncSimulatorGpuVolume(Sim);
            this._syncRock2WindDebugAndLiveHud();
            this.rebuildInspector();
        }));

        Content.appendChild(SeasonGrp.Group);

        // 2. `5079e133` Rain & Wind Flow Debug Card (3D Rain/Runoff Drops, Sand Particles, Vectors, Streamlines & Compass)
        const DbgTitle = 'Rain & Wind Flow Debug (5079e133)';
        const DbgGrp = MakePropertyGroup(
            DbgTitle,
            'Layers',
            Sim.showWindDebug ? 'VECTORS ON' : ((Sim.showRainParticles !== false || Sim.showParticles !== false) ? 'PARTICLES' : 'READOUT'),
            SavedOpen(DbgTitle, true),
            'Live 3D polydisperse raindrops & cyan-to-ochre surface runoff streams, saltating sand grains, obstacle-wrapping wind vectors, and diagnostic lenses from 5079e133.'
        );

        const ToggleRow = MakeEl('div', 'rock2-wind-toggle-row');
        const MkDbgToggle = (Label, Active, OnToggle) =>
        {
            const B = MakeEl('button', 'rock2-gen-tab' + (Active ? ' active' : ''), Label);
            B.type = 'button';
            B.addEventListener('click', () =>
            {
                OnToggle();
                this._syncRock2WindDebugAndLiveHud();
                this._syncRock2ToolbarButtons();
                this.rebuildInspector();
            });
            return B;
        };
        ToggleRow.append(
            MkDbgToggle(Sim.showRainParticles !== false ? '● Rain & Runoff ON' : '○ Rain & Runoff', Sim.showRainParticles !== false, () =>
            {
                Sim.showRainParticles = (Sim.showRainParticles === false);
            }),
            MkDbgToggle(Sim.showParticles !== false ? '● Sand Particles ON' : '○ Sand Particles', Sim.showParticles !== false, () =>
            {
                Sim.showParticles = (Sim.showParticles === false);
            }),
            MkDbgToggle(Sim.showWindDebug ? '● 3D Wind Vectors' : '○ Wind Vectors', Sim.showWindDebug, () =>
            {
                Sim.showWindDebug = !Sim.showWindDebug;
            }),
            MkDbgToggle('Streamlines', Sim.showWindDebug && Sim.showStreamlines, () =>
            {
                Sim.showWindDebug = true;
                Sim.showStreamlines = !Sim.showStreamlines;
            }),
            MkDbgToggle('3D Compass', Sim.showWindDebug && Sim.showCompassRing, () =>
            {
                Sim.showWindDebug = true;
                Sim.showCompassRing = !Sim.showCompassRing;
            })
        );
        DbgGrp.Body.appendChild(ToggleRow);

        const ReadoutDiv = MakeEl('div', 'rock2-wind-debug-readout', '');
        ReadoutDiv.id = 'r2-wind-debug-readout';
        DbgGrp.Body.appendChild(ReadoutDiv);

        // 8 One-Click Meteorological Compass Buttons (`From N / NE / E / SE / S / SW / W / NW`)
        const TargetWindLayer = (SelS && SelS.type === 'wind-erosion') ? SelS : Authority;
        const CurPrevailingAz = Number(TargetWindLayer?.params?.windAzimuth ?? 35);
        const CurPrevCompass = windCompassFromAzimuth(CurPrevailingAz);

        const CompassGrid = MakeEl('div', 'rock2-wind-compass-grid');
        for (const B of COMPASS_FROM_PRESETS)
        {
            const AzForB = Math.round(azimuthForWindFromBearing(B.fromDeg));
            const DistDeg = Math.abs((((CurPrevCompass.fromDeg - B.fromDeg) + 540) % 360) - 180);
            const IsNear = DistDeg <= 22.5;
            const CBtn = MakeEl('button', 'rock2-wind-compass-btn' + (IsNear ? ' active' : ''), B.label);
            CBtn.type = 'button';
            CBtn.title = `${B.tip} (windAzimuth = ${AzForB}°)`;
            CBtn.addEventListener('click', () =>
            {
                const Lyr = this._ensureRock2WindLayerForPlayback();
                if (!Lyr) return;
                this._pushRock2UndoSnapshot();
                Lyr.params.windAzimuth = AzForB;
                this.rock2.activeWindPresetId = 'custom';
                Sim.applyLiveWindLayerParams(Stack.simulationStack, false, `Wind set ${B.label}`);
                this._syncRock2WindDebugAndLiveHud();
                this._syncRock2ToolbarButtons();
                this.rebuildInspector();
            });
            CompassGrid.appendChild(CBtn);
        }
        DbgGrp.Body.appendChild(CompassGrid);

        // `5079e133` Wind Speed Color Legend
        const LegendRow = MakeEl('div', 'rock2-wind-legend', [
            MakeEl('span', '', 'Sheltered · slow'),
            MakeEl('span', 'rock2-wind-legend-bar'),
            MakeEl('span', '', 'Fast · erosive')
        ]);
        DbgGrp.Body.appendChild(LegendRow);

        // Quick Surface Diagnostic Lenses (`0, 1, 4, 5, 6`)
        const CurLens = this.rock2View?.lens ?? 0;
        const LensRow = MakeEl('div', 'rock2-gen-tabs cols-3');
        for (const [Lbl, LVal] of [
            ['Stone PBR', 0],
            ['Clay', 1],
            ['Erosion Δ', 4],
            ['Exposure', 5],
            ['3D Hardness', 6],
            ['Normals', 3]
        ])
        {
            const LB = MakeEl('button', 'rock2-gen-tab' + (CurLens === LVal ? ' active' : ''), Lbl);
            LB.type = 'button';
            LB.addEventListener('click', () =>
            {
                if (!this.rock2View) return;
                this.rock2View.lens = LVal;
                const SelEl = document.getElementById('rock2-lens-select');
                if (SelEl) SelEl.value = String(LVal);
                if (LVal >= 4 && !Sim.sdf && this.rock2.compiled)
                {
                    Sim.initializeFromCompiledStack(this.rock2.compiled, Stack.simulationStack, Stack);
                    this.rock2View.syncSimulatorGpuVolume(Sim);
                }
                this.rebuildInspector();
            });
            LensRow.appendChild(LB);
        }
        DbgGrp.Body.appendChild(LensRow);

        // Live 8-Sector Realized Wind Rose Histogram (`directionSectorShares`)
        const RoseMeta = MakeEl('span', '', State.stepCount > 0 ? `${State.stepCount} steps` : '0 steps');
        RoseMeta.id = 'r2-wind-rose-meta';
        const RoseBars = MakeEl('div', 'rock2-wind-rose-bars');
        const ShortSectorLbls = ['180°', '-135°', '-90°', '-45°', '0°★', '+45°', '+90°', '+135°'];
        for (let k = 0; k < 8; k++)
        {
            const Bar = MakeEl('div', 'rock2-wind-rose-bar');
            Bar.id = `r2-wind-rose-bar-${k}`;
            Bar.title = `${WIND_SECTOR_LABELS_REL[k]}`;
            const Pct = MakeEl('span', 'rock2-wind-rose-lbl', '0%');
            Pct.id = `r2-wind-rose-pct-${k}`;
            const Lbl = MakeEl('span', 'rock2-wind-rose-lbl', ShortSectorLbls[k]);
            const Col = MakeEl('div', 'rock2-wind-rose-col' + (k === 4 ? ' prevailing' : ''), [Pct, Bar, Lbl]);
            RoseBars.appendChild(Col);
        }
        const RoseWrap = MakeEl('div', 'rock2-wind-rose-wrap', [
            MakeEl('div', 'rock2-wind-rose-title', [
                MakeEl('span', '', 'Realized 8-Sector Wind Rose'),
                RoseMeta
            ]),
            RoseBars
        ]);
        DbgGrp.Body.appendChild(RoseWrap);
        Content.appendChild(DbgGrp.Group);

        // 3A. 1-Click Rain / Hydraulic Erosion Recipes (`5079e133` 3D Droplet & Dendritic Runoff)
        const RainPresTitle = '1-Click Rain / Hydraulic Recipes';
        const RainPresGrp = MakePropertyGroup(
            RainPresTitle,
            'Mountain',
            (this.rock2.activeRainPresetId || 'custom').toUpperCase(),
            SavedOpen(RainPresTitle, true),
            'Apply tuned 5079e133 3D raindrop & dendritic runoff profiles (Monsoon Gullies, Badlands Hoodoo Rills, Cloudburst Volcanic Tuff, Joint Karren, Cross-Bedded Seeps & Alluvial Aprons) onto any RockFormation 2.0 rock.'
        );
        const RainPresGrid = MakeEl('div', 'rock2-wth-preset-grid');
        for (const P of ROCK2_HYDRAULIC_EROSION_PRESETS)
        {
            const Btn = MakeEl('button', 'rock2-wth-preset-btn' + (this.rock2.activeRainPresetId === P.id ? ' active' : ''));
            Btn.type = 'button';
            Btn.title = P.subtitle;
            Btn.append(
                MakeEl('strong', '', P.name),
                MakeEl('span', '', P.shortBadge)
            );
            Btn.addEventListener('click', () => this._applyRock2HydraulicPreset(P.id));
            RainPresGrid.appendChild(Btn);
        }
        RainPresGrp.Body.appendChild(RainPresGrid);
        Content.appendChild(RainPresGrp.Group);

        // 3B. 1-Click Wind Erosion Formation Recipes (`5079e133` Preview Formations)
        const PresTitle = '1-Click Wind Erosion Recipes';
        const PresGrp = MakePropertyGroup(
            PresTitle,
            'Mountain',
            (this.rock2.activeWindPresetId || 'custom').toUpperCase(),
            SavedOpen(PresTitle, false),
            'Apply tuned 5079e133 aeolian wind-regime & abrasion profiles (Utah Yardangs, Desert Pedestal/Mushroom Undercuts, Shifting Fronts, Full 360° Wind-Rose Spires & Lee Sand Drifts) onto any RockFormation 2.0 rock.'
        );
        const PresGrid = MakeEl('div', 'rock2-wth-preset-grid');
        for (const P of ROCK2_WIND_EROSION_PRESETS)
        {
            const Btn = MakeEl('button', 'rock2-wth-preset-btn' + (this.rock2.activeWindPresetId === P.id ? ' active' : ''));
            Btn.type = 'button';
            Btn.title = P.subtitle;
            Btn.append(
                MakeEl('strong', '', P.name),
                MakeEl('span', '', P.shortBadge)
            );
            Btn.addEventListener('click', () => this._applyRock2WindPreset(P.id));
            PresGrid.appendChild(Btn);
        }
        PresGrp.Body.appendChild(PresGrid);
        Content.appendChild(PresGrp.Group);

        // 4. Composable Simulation Layer Stack (`#01 -> Top`)
        const StackTitle = 'Simulation Layer Stack';
        const StackGrp = MakePropertyGroup(
            StackTitle,
            'Layers',
            HasSolo ? 'SOLO ACTIVE' : `${SimStack.length} LAYER${SimStack.length === 1 ? '' : 'S'}`,
            SavedOpen(StackTitle, true),
            'Ordered composable simulation layers (modeled on 5079e133). Topmost enabled Hydraulic (Rain) & Wind Erosion layers drive live weather seasons; toggle, solo, or stack passes cleanly.'
        );

        const ListEl = MakeEl('div', 'rock2-wth-stack-list');
        if (SimStack.length === 0)
        {
            ListEl.appendChild(MakeEl('div', 'rock2-wth-empty', 'No simulation layers yet — click "+ Hydraulic Erosion (Rain & Runoff)" or "+ Wind Erosion & Sandblasting" below.'));
        }
        else
        {
            for (let I = 0; I < SimStack.length; I++)
            {
                const SL = SimStack[I];
                const Spec = getRock2SimLayerSpec(SL.type);
                const IsSel = SelS && SL.id === SelS.id;
                const IsMuted = !SL.enabled || (HasSolo && !SL.solo);
                const IsAuth = (SL.type === 'hydraulic-erosion' && AuthHyd && AuthHyd.id === SL.id) ||
                               (SL.type === 'wind-erosion' && Authority && Authority.id === SL.id);
                const IsPlayingLayer = State.running && IsAuth && (
                    IsAllMode ||
                    (SL.type === 'hydraulic-erosion' && ActiveSolo === 'hydraulic') ||
                    (SL.type === 'wind-erosion' && ActiveSolo === 'wind')
                );

                const Card = MakeEl('div', 'rock2-sim-card' + (IsSel ? ' selected' : '') + (IsMuted ? ' muted' : ''));
                Card.addEventListener('click', () =>
                {
                    this.rock2.selectedSimLayerId = SL.id;
                    if (Sim.simPlaybackMode !== 'all')
                    {
                        Sim.simSoloProcess = SL.type === 'hydraulic-erosion' ? 'hydraulic' : 'wind';
                        Sim.applyLiveSimStackParams(SimStack, false);
                    }
                    this._syncRock2WindDebugAndLiveHud();
                    this._syncRock2ToolbarButtons();
                    this.rebuildInspector();
                });

                const IdxBadge = MakeEl('span', 'rock2-layer-idx', `#${String(I + 1).padStart(2, '0')}`);
                const Dot = MakeEl('span', 'rock2-tone-dot');
                Dot.style.background = Spec.accent;
                const NameEl = MakeEl('span', 'rock2-layer-name', SL.name);
                const TopRow = MakeEl('div', 'rock2-layer-top', [IdxBadge, Dot, NameEl]);

                const SumRow = MakeEl('div', 'rock2-sim-summary', Spec.summary(SL.params || {}));

                const MetaItems = [
                    MakeEl('span', 'rock2-op-pill op-modifier', Spec.shortBadge)
                ];
                if (IsAuth)
                {
                    MetaItems.push(MakeEl('span', 'rock2-wth-sim-pill', IsPlayingLayer ? 'LIVE' : 'ACTIVE'));
                }

                const MkMini = (Txt, Cls, Title, Disabled, OnClick) =>
                {
                    const B = MakeEl('button', 'rock2-mini-btn ' + Cls, Txt);
                    B.type = 'button';
                    B.title = Title;
                    B.disabled = !!Disabled;
                    B.addEventListener('click', E => { E.stopPropagation(); OnClick(); });
                    return B;
                };

                const ActRow = MakeEl('div', 'rock2-layer-actions', [
                    MkMini(SL.enabled ? '●' : '○', SL.enabled ? 'eye-on' : '', 'Toggle Simulation Layer ON/OFF', false, () =>
                    {
                        this._pushRock2UndoSnapshot();
                        SL.enabled = !SL.enabled;
                        Sim.applyLiveSimStackParams(SimStack, false);
                        this._syncRock2WindDebugAndLiveHud();
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    }),
                    MkMini('S', SL.solo ? 'solo-on' : '', 'Solo Simulation Layer', false, () =>
                    {
                        this._pushRock2UndoSnapshot();
                        SL.solo = !SL.solo;
                        Sim.applyLiveSimStackParams(SimStack, false);
                        this._syncRock2WindDebugAndLiveHud();
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    }),
                    MkMini('↑', '', 'Move Earlier', I === 0, () => this._moveRock2SimLayer(SL.id, -1)),
                    MkMini('↓', '', 'Move Later (Higher Priority)', I === SimStack.length - 1, () => this._moveRock2SimLayer(SL.id, 1)),
                    MkMini('⧉', '', 'Duplicate Simulation Layer', false, () => this._duplicateRock2SimLayer(SL.id)),
                    MkMini('×', '', 'Remove Simulation Layer', false, () => this._deleteRock2SimLayer(SL.id))
                ]);

                const BotRow = MakeEl('div', 'rock2-layer-bottom', [
                    MakeEl('div', 'rock2-layer-meta', MetaItems),
                    ActRow
                ]);

                Card.append(TopRow, SumRow, BotRow);
                ListEl.appendChild(Card);
            }
        }
        StackGrp.Body.appendChild(ListEl);

        const AddGrid = MakeEl('div', 'rock2-wth-add-grid');
        for (const Cat of ROCK2_SIM_LAYER_CATALOG)
        {
            const AddBtn = MakeEl('button', 'rock2-wth-add-btn');
            AddBtn.type = 'button';
            AddBtn.title = Cat.desc;
            const AddDot = MakeEl('span', 'rock2-wth-add-dot');
            AddDot.style.background = Cat.accent;
            AddBtn.append(AddDot, MakeEl('span', '', `+ ${Cat.name}`));
            AddBtn.addEventListener('click', () => this._addRock2SimLayer(Cat.type));
            AddGrid.appendChild(AddBtn);
        }
        StackGrp.Body.appendChild(AddGrid);
        Content.appendChild(StackGrp.Group);

        // 5. Selected Simulation Layer Live Controls (`5079e133` Wind Erosion Parameters)
        if (SelS && SelSpec)
        {
            const ParamTitle = `Layer Controls · ${SelSpec.name}`;
            const ParamGrp = MakePropertyGroup(
                ParamTitle,
                'Sliders',
                `#${String(SelIdx + 1).padStart(2, '0')} ${SelSpec.shortBadge}`,
                SavedOpen(ParamTitle, true),
                SelSpec.desc
            );

            // Reads / Writes IO chips matching `5079e133`
            const IoRow = MakeEl('div', 'rock2-season-io');
            for (const R of (SelSpec.reads || [])) IoRow.appendChild(MakeEl('span', 'rock2-io-chip', `In: ${R}`));
            for (const W of (SelSpec.writes || [])) IoRow.appendChild(MakeEl('span', 'rock2-io-chip write', `Out: ${W}`));
            ParamGrp.Body.appendChild(IoRow);

            const SP = SelS.params;
            for (const Sec of SelSpec.sections)
            {
                ParamGrp.Body.appendChild(MakeEl('div', 'rock2-subsec-title', Sec.title));
                for (const Ctrl of Sec.controls)
                {
                    if (Ctrl.kind === 'select')
                    {
                        ParamGrp.Body.appendChild(MakeSelectRow(
                            Ctrl.label,
                            Ctrl.options,
                            String(SP[Ctrl.key] ?? SelSpec.defaults[Ctrl.key] ?? '0'),
                            Val =>
                            {
                                this._pushRock2UndoSnapshot();
                                SP[Ctrl.key] = Number(Val);
                                if (SelS.type === 'hydraulic-erosion') this.rock2.activeRainPresetId = 'custom';
                                else this.rock2.activeWindPresetId = 'custom';
                                if (!Sim.sdf && this.rock2View && this.rock2View.lens >= 4 && this.rock2.compiled)
                                {
                                    Sim.initializeFromCompiledStack(this.rock2.compiled, SimStack, Stack);
                                }
                                else
                                {
                                    Sim.applyLiveSimStackParams(SimStack, false);
                                }
                                if (this.rock2View && Sim.sdf)
                                {
                                    this.rock2View.syncSimulatorGpuVolume(Sim);
                                }
                                this._syncRock2WindDebugAndLiveHud();
                                this.rebuildInspector();
                            }
                        ));
                    }
                    else
                    {
                        const InitVal = Number(SP[Ctrl.key] ?? SelSpec.defaults[Ctrl.key] ?? 0);
                        ParamGrp.Body.appendChild(MakeSliderPillRow(
                            Ctrl.label, Ctrl.min, Ctrl.max, Ctrl.step, InitVal, Ctrl.decimals, Ctrl.unit,
                            V =>
                            {
                                SP[Ctrl.key] = Ctrl.decimals === 0 ? Math.round(V) : V;
                                if (SelS.type === 'hydraulic-erosion') this.rock2.activeRainPresetId = 'custom';
                                else this.rock2.activeWindPresetId = 'custom';
                                if (!Ctrl.nonLive)
                                {
                                    Sim.applyLiveSimStackParams(SimStack, false);
                                    if (this.rock2View && Ctrl.key !== 'windSpeed')
                                    {
                                        this.rock2View.syncSimulatorGpuVolume(Sim);
                                    }
                                    this._syncRock2WindDebugAndLiveHud();
                                }
                            },
                            () =>
                            {
                                OnCommit();
                                if (Ctrl.nonLive && (SP.bakeSteps || 0) > 0 && this.rock2.compiled)
                                {
                                    Sim.initializeFromCompiledStack(this.rock2.compiled, SimStack, Stack);
                                    this.rock2View?.syncSimulatorGpuVolume(Sim);
                                    this._syncRock2WindDebugAndLiveHud();
                                }
                                this._syncRock2ToolbarButtons();
                            }
                        ));
                    }
                }
            }

            const SeedRow = MakeEl('div', 'rock2-gen-tabs cols-2');
            const RandSeedBtn = MakeEl('button', 'rock2-gen-tab', `Randomize Seed (${SP.seed ?? 4029})`);
            RandSeedBtn.type = 'button';
            RandSeedBtn.addEventListener('click', () =>
            {
                this._pushRock2UndoSnapshot();
                SP.seed = Math.floor(1000 + Math.random() * 28000);
                Sim.applyLiveWindLayerParams(SimStack, false);
                this.rock2View?.syncSimulatorGpuVolume(Sim);
                this._syncRock2WindDebugAndLiveHud();
                this.rebuildInspector();
            });
            const ResetDefaultsBtn = MakeEl('button', 'rock2-gen-tab', 'Reset Layer Defaults');
            ResetDefaultsBtn.type = 'button';
            ResetDefaultsBtn.addEventListener('click', () =>
            {
                this._pushRock2UndoSnapshot();
                SelS.params = { ...SelSpec.defaults };
                this.rock2.activeWindPresetId = 'custom';
                Sim.applyLiveWindLayerParams(SimStack, false);
                this.rock2View?.syncSimulatorGpuVolume(Sim);
                this._syncRock2WindDebugAndLiveHud();
                this.rebuildInspector();
            });
            SeedRow.append(RandSeedBtn, ResetDefaultsBtn);
            ParamGrp.Body.appendChild(SeedRow);

            Content.appendChild(ParamGrp.Group);
        }

        // 6. Stage, QEF Mesh & Export (available directly from Simulation tab!)
        this._appendRock2StageExportGroup(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit);

        // Populate initial readout & wind-rose heights immediately
        this._syncRock2WindDebugAndLiveHud();
    }

    _buildRock2InspectorTab(Content)
    {
        if (!this.rock2.savedOpenState) this.rock2.savedOpenState = new Map();
        for (const Det of Content.querySelectorAll('details.property-group'))
        {
            const Title = Det.querySelector('.section-title')?.textContent;
            if (Title) this.rock2.savedOpenState.set(Title, Det.open);
        }
        Content.innerHTML = '';

        const Stack = this.rock2.stack;
        const IsQef = this.rock2View?.renderMode === 'qef-mesh';
        const SavedOpen = (Title, DefaultOpen) =>
            this.rock2.savedOpenState.has(Title) ? this.rock2.savedOpenState.get(Title) : DefaultOpen;
        const OnLive = () => this._rebuildRock2StackNow(false);
        const OnCommit = () =>
        {
            this._pushRock2UndoSnapshot();
            this.refreshChrome();
        };

        this._syncRock2ToolbarButtons();

        // Dispatch cleanly to the dedicated Weathering Stack or Real-Time Simulation Layer Stack when active!
        if (this.rock2.inspectorPanel === 'weathering')
        {
            this._buildRock2WeatheringStackInspector(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit);
            return;
        }
        if (this.rock2.inspectorPanel === 'simulation')
        {
            this._buildRock2SimulationStackInspector(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit);
            return;
        }

        const Layer = this._getSelectedRock2Layer();
        if (!Layer) return;

        const P = Layer.params;
        const LayerIdx = Stack.layers.findIndex(L => L.id === Layer.id);
        const IsMod = isRock2ModifierType(Layer.type);
        const IsSculpt = Layer.type === 'sculpt_layer';
        const IsBool = !IsMod && LayerIdx > 0 && isRock2BooleanLayer(Layer);
        const Def = getRock2NodeSpec(Layer.type);

        // Sync Right Inspector Heading to the Selected Outliner Object!
        const Crumb = document.getElementById('inspector-crumb');
        const ObjName = document.getElementById('object-name');
        const ObjType = document.getElementById('object-type');
        const ObjEn = document.getElementById('object-enabled');
        const ObjSym = document.getElementById('object-symbol');
        if (Crumb) Crumb.textContent = `Outliner / #${String(LayerIdx + 1).padStart(2, '0')} ${Def.name}`;
        if (ObjName) ObjName.value = Layer.name;
        if (ObjType)
        {
            if (IsSculpt)
            {
                const DabN = Array.isArray(P.dabs) ? P.dabs.length : 0;
                ObjType.textContent = `3D SDF SCULPT · ${(P.brushOp || 'add').toUpperCase()} · ${DabN} DABS`;
            }
            else if (IsMod)
            {
                const ModeTag = (P.splitMode || 'single_plane').replace('_', ' ').toUpperCase();
                ObjType.textContent = `MODIFIER D1 · ${ModeTag} · T⁻¹(p) SDF`;
            }
            else if (IsBool)
            {
                ObjType.textContent = `BOOLEAN OBJECT · ${Layer.combineMode.replace('_', ' ').toUpperCase()} · RED GHOST SDF`;
            }
            else
            {
                const OpTag = LayerIdx === 0 ? 'BASE LAYER' : Layer.combineMode.replace('_', ' ').toUpperCase();
                ObjType.textContent = `${Def.shortBadge} · ${OpTag} · PLAIN SDF`;
            }
        }
        if (ObjEn) ObjEn.checked = !!Layer.enabled;
        if (ObjSym) { ObjSym.innerHTML = ''; ObjSym.appendChild(ConstructGlyph(IsBool ? 'Boolean' : (Def.glyph || 'Mountain'))); }

        if (IsSculpt)
        {
            this._buildRock2SculptLayerInspector(Content, Stack, Layer, LayerIdx, Def, SavedOpen, OnLive, OnCommit);
            this._appendRock2StageExportGroup(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit);
            return;
        }

        if (IsMod)
        {
            this._buildRock2SplitFaultInspector(Content, Stack, Layer, LayerIdx, Def, SavedOpen, OnLive, OnCommit);
            this._appendRock2StageExportGroup(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit);
            return;
        }

        // Top KPI Trio
        const Compiled = this.rock2.compiled;
        const Trio = MakeEl('div', 'kpi-trio', [
            MakeEl('div', 'kpi-card highlight', [
                MakeEl('span', 'kpi-label', IsBool ? 'Boolean Cutter' : 'Selected Node'),
                MakeEl('strong', 'kpi-val', `#${String(LayerIdx + 1).padStart(2, '0')} ${IsBool ? 'BOOL' : Def.shortBadge}`),
                MakeEl('span', 'kpi-sub', Def.name)
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', 'Stack Primitives'),
                MakeEl('strong', 'kpi-val', String(Compiled ? Compiled.primitives.length : 0)),
                MakeEl('span', 'kpi-sub', `${Compiled ? Compiled.totalPlanes : 0} half-spaces`)
            ]),
            MakeEl('div', 'kpi-card', [
                MakeEl('span', 'kpi-label', IsBool ? '3D Viewport Mark' : 'Surface Purity'),
                MakeEl('strong', 'kpi-val', IsBool ? 'Red Ghost' : 'Plain'),
                MakeEl('span', 'kpi-sub', IsBool ? Layer.combineMode.replace('_', ' ') : '0 fractures · 0 noise')
            ])
        ]);
        Content.appendChild(Trio);

        // 1. Layer Combine, First-Class Boolean Mode & Stone Tone
        const CompTitle = 'Stack Combine & Stone Tone';
        const CompGroup = MakePropertyGroup(
            CompTitle,
            IsBool ? 'Boolean' : 'Layers',
            LayerIdx === 0 ? 'BASE #01' : (IsBool ? `BOOL · ${Layer.combineMode.replace('_', ' ').toUpperCase()}` : Layer.combineMode.replace('_', ' ').toUpperCase()),
            SavedOpen(CompTitle, true),
            LayerIdx === 0
                ? 'Base Layer (#01) establishes the primary SDF rock volume. Add Boolean Cutters or Sculpt Layers above it!'
                : (IsBool
                    ? 'Marked as a Boolean Object — rendered in Semi-Transparent Red in the 3D viewport so you can select and position the cutter live!'
                    : 'Choose how this rock layer combines with the SDF stack below, or mark it as a Semi-Transparent Red Boolean Object.')
        );

        // First-Class Boolean Object Banner (for Layer #02+, or quick '+ Boolean Cutter' helper on Base #01)
        if (LayerIdx > 0)
        {
            const BoolBanner = MakeEl('div', 'rock2-bool-banner' + (IsBool ? ' active' : ''));
            const BoolCopy = MakeEl('div', 'rock2-bool-banner-copy', [
                MakeEl('strong', '', IsBool ? 'Boolean Object Active (Semi-Transparent Red)' : 'Boolean Cutter Mode'),
                MakeEl('small', '', IsBool ? 'Click & drag red ghost in 3D with Move (W) / Rotate (E) / Scale (R)' : 'Mark rock in semi-transparent red for Subtract / Chamfer / Intersect')
            ]);
            const BoolBtn = MakeEl('button', 'rock2-bool-toggle-pill' + (IsBool ? ' active' : ''), IsBool ? 'BOOL ON' : 'Mark Boolean');
            BoolBtn.type = 'button';
            BoolBtn.addEventListener('click', () =>
            {
                this._pushRock2UndoSnapshot();
                setRock2LayerBooleanMode(Layer, !IsBool);
                if (!IsBool && this.rock2View) this.rock2View.showBooleanGhosts = true;
                this._rebuildRock2StackNow(false);
                this._syncRock2ToolbarButtons();
                this.refreshChrome();
                this.rebuildInspector();
            });
            BoolBanner.append(BoolCopy, BoolBtn);
            CompGroup.Body.appendChild(BoolBanner);

            if (IsBool)
            {
                const BoolOpTabs = MakeEl('div', 'rock2-gen-tabs cols-3');
                for (const [BLabel, BOp] of [
                    ['Subtract (A−B)', 'subtract'],
                    ['Chamfer Cut', 'chamfer_subtract'],
                    ['Intersect (A∩B)', 'intersect']
                ])
                {
                    const Tab = MakeEl('button', 'rock2-gen-tab' + (Layer.combineMode === BOp ? ' active' : ''), BLabel);
                    Tab.type = 'button';
                    Tab.addEventListener('click', () =>
                    {
                        if (Layer.combineMode === BOp) return;
                        this._pushRock2UndoSnapshot();
                        setRock2LayerBooleanMode(Layer, true, BOp);
                        this._rebuildRock2StackNow(false);
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    });
                    BoolOpTabs.appendChild(Tab);
                }
                CompGroup.Body.appendChild(BoolOpTabs);
            }
        }
        else
        {
            const BaseQuickRow = MakeEl('div', 'studio-btn-row');
            const QuickAddBool = MakeEl('button', 'button', '+ Add Boolean Cutter Above');
            QuickAddBool.type = 'button';
            QuickAddBool.addEventListener('click', () => this._addRock2BooleanLayer());
            const QuickSculpt = MakeEl('button', 'button', '🖌 3D Sculpt Rock (B)');
            QuickSculpt.type = 'button';
            QuickSculpt.addEventListener('click', () => this._activateRock2SculptTool());
            BaseQuickRow.append(QuickAddBool, QuickSculpt);
            CompGroup.Body.appendChild(BaseQuickRow);
        }

        // Quick Swap Base Rock Shape (preserves Boolean state + attached Spline / Array / Splatter / Scatter generator!)
        CompGroup.Body.appendChild(MakeSelectRow(
            'Base Rock Shape',
            ROCK2_NODE_CATALOG.map(N => [N.name, N.type]),
            Layer.type,
            NextType =>
            {
                this._pushRock2UndoSnapshot();
                const Fresh = createRock2Layer(NextType, {
                    id: Layer.id,
                    enabled: Layer.enabled,
                    solo: Layer.solo,
                    isBoolean: Layer.isBoolean,
                    booleanOp: Layer.booleanOp,
                    nonBoolCombineMode: Layer.nonBoolCombineMode,
                    combineMode: Layer.combineMode,
                    blendRadius: Layer.blendRadius,
                    stoneTone: P.stoneTone,
                    posX: P.posX, posY: P.posY, posZ: P.posZ,
                    yawDeg: P.yawDeg, pitchDeg: P.pitchDeg, rollDeg: P.rollDeg,
                    seed: P.seed,
                    generator: Layer.generator
                });
                Object.assign(Layer, Fresh);
                this._rebuildRock2StackNow(false);
                this.refreshChrome();
                this.rebuildInspector();
            }
        ));

        if (LayerIdx > 0)
        {
            CompGroup.Body.appendChild(MakeSelectRow(
                'Combine Mode',
                ROCK2_COMBINE_MODES,
                Layer.combineMode,
                Val =>
                {
                    this._pushRock2UndoSnapshot();
                    Layer.combineMode = Val;
                    Layer.isBoolean = isRock2BooleanCombineMode(Val);
                    if (Layer.isBoolean) Layer.booleanOp = Val;
                    else Layer.nonBoolCombineMode = Val;
                    this._rebuildRock2StackNow(false);
                    this._syncRock2ToolbarButtons();
                    this.refreshChrome();
                    this.rebuildInspector();
                }
            ));

            if (Layer.combineMode !== 'union')
            {
                const RadiusLabel = (Layer.combineMode === 'chamfer_union' || Layer.combineMode === 'chamfer_subtract')
                    ? 'Chamfer Bevel Width'
                    : (IsBool ? 'Cut Seam Blend Radius' : 'Blend Radius');
                CompGroup.Body.appendChild(MakeSliderPillRow(
                    RadiusLabel,
                    0.0, 2.20, 0.02, Layer.blendRadius ?? 0.35, 2, 'm',
                    V => { Layer.blendRadius = V; OnLive(); },
                    OnCommit
                ));
            }
        }

        // Stone Tone Swatches
        const SwatchGrid = MakeEl('div', 'rock2-swatch-grid');
        for (const [ToneId, Tone] of Object.entries(ROCK2_STONE_TONES))
        {
            const Sw = MakeEl('button', 'rock2-swatch-btn' + (P.stoneTone === ToneId ? ' active' : ''));
            Sw.type = 'button';
            const Dot = MakeEl('i');
            Dot.style.background = Tone.hex;
            Sw.append(Dot, MakeEl('span', '', Tone.label));
            Sw.addEventListener('click', () =>
            {
                this._pushRock2UndoSnapshot();
                P.stoneTone = ToneId;
                this._rebuildRock2StackNow(false);
                this.refreshChrome();
                this.rebuildInspector();
            });
            SwatchGrid.appendChild(Sw);
        }
        CompGroup.Body.appendChild(SwatchGrid);

        // Layer Quick Actions
        const ActRow = MakeEl('div', 'studio-btn-row');
        const BtnSolo = MakeEl('button', 'button' + (Layer.solo ? ' export-button' : ''), Layer.solo ? 'Unsolo Layer' : 'Solo Layer');
        BtnSolo.type = 'button';
        BtnSolo.addEventListener('click', () => this._toggleSoloRock2Layer(Layer.id));

        const BtnDup = MakeEl('button', 'button', 'Duplicate');
        BtnDup.type = 'button';
        BtnDup.addEventListener('click', () => this._duplicateRock2Layer(Layer.id));

        ActRow.append(BtnSolo, BtnDup);
        if (Stack.layers.length > 1)
        {
            const BtnDel = MakeEl('button', 'button', 'Delete');
            BtnDel.type = 'button';
            BtnDel.addEventListener('click', () => this._deleteRock2Layer(Layer.id));
            ActRow.appendChild(BtnDel);
        }
        CompGroup.Body.appendChild(ActRow);
        Content.appendChild(CompGroup.Group);

        // 2. Composable Per-Layer Placement Generator (Spline / Array / Splatter / Scatter)
        if (!Layer.generator) Layer.generator = createRock2Generator('none');
        const G = Layer.generator;
        const GenType = G.type || 'none';
        const CompLayerInfo = Compiled?.compiledLayers?.find(C => C.id === Layer.id);
        const GenCount = CompLayerInfo
            ? CompLayerInfo.instanceCount
            : evaluateRock2GeneratorInstances(G, P).instances.length;

        const GenBadge = GenType === 'none'
            ? 'SINGLE ×1'
            : `${(GenType === 'array' && G.arrayMode === 'hex' ? 'HEX' : (GenType === 'spline' && G.splineMode === 'arch_span' ? 'ARCH' : GenType)).toUpperCase()} ×${GenCount}`;
        const GenTitle = 'Placement Generator';
        const GenGroup = MakePropertyGroup(
            GenTitle,
            'Spline',
            GenBadge,
            SavedOpen(GenTitle, true),
            GenType === 'none'
                ? 'Single plain rock. Attach Spline (Wall or 3D Arch), Array, Cloud, Splatter, or Scatter to distribute this layer\'s Base Rock.'
                : `Distributing ${GenCount} instances of ${Def.name} on this layer.`
        );

        const GenTabs = MakeEl('div', 'rock2-gen-tabs cols-3');
        for (const [TabLabel, TabId] of [
            ['Single', 'none'],
            ['Spline / Arch', 'spline'],
            ['Array', 'array'],
            ['3D Cloud', 'cloud'],
            ['Splatter', 'splatter'],
            ['Scatter', 'scatter']
        ])
        {
            const TabBtn = MakeEl('button', 'rock2-gen-tab' + (GenType === TabId ? ' active' : ''), TabLabel);
            TabBtn.type = 'button';
            TabBtn.addEventListener('click', () =>
            {
                if (GenType === TabId) return;
                this._pushRock2UndoSnapshot();
                Layer.generator = createRock2Generator(TabId, { seed: G.seed ?? 701 });
                this.rock2.selectedInstanceIndex = -1;
                if (this.rock2View) this.rock2View.selectedInstanceIndex = -1;
                this._rebuildRock2StackNow(false);
                this._syncRock2ToolbarButtons();
                this.refreshChrome();
                this.rebuildInspector();
            });
            GenTabs.appendChild(TabBtn);
        }
        GenGroup.Body.appendChild(GenTabs);

        if (GenType === 'spline')
        {
            const IsArch = G.splineMode === 'arch_span';
            G.knots = normalizeSplineKnots(G.knots);
            const Knots = G.knots;
            const SelK = Math.max(0, Math.min(Knots.length - 1, this.rock2View?.selectedKnotIndex ?? 0));
            if (this.rock2View) this.rock2View.selectedKnotIndex = SelK;

            // Spline Mode Toggle: Canyon / Cliff Wall vs 3D Rock Arch Span
            const ModeRow = MakeEl('div', 'rock2-gen-tabs cols-2');
            for (const [MLabel, MId] of [
                ['Canyon / Cliff Wall', 'wall'],
                ['3D Rock Arch Span', 'arch_span']
            ])
            {
                const MB = MakeEl('button', 'rock2-gen-tab' + ((G.splineMode || 'wall') === MId ? ' active' : ''), MLabel);
                MB.type = 'button';
                MB.addEventListener('click', () =>
                {
                    if ((G.splineMode || 'wall') === MId) return;
                    this._pushRock2UndoSnapshot();
                    G.splineMode = MId;
                    if (MId === 'arch_span')
                    {
                        G.closedLoop = 0;
                        if (!ROCK2_ARCH_SPLINE_PRESETS.has(G.splinePreset))
                        {
                            G.splinePreset = 'desert_arch';
                            G.knots = buildRock2SplinePresetKnots('desert_arch', 9.6, 2.0);
                        }
                        if ((G.count ?? 7) < 8) G.count = 9;
                    }
                    else
                    {
                        if (ROCK2_ARCH_SPLINE_PRESETS.has(G.splinePreset))
                        {
                            G.splinePreset = 'arc';
                            G.knots = buildRock2SplinePresetKnots('arc', 9.6, 2.1);
                        }
                    }
                    if (this.rock2View) this.rock2View.selectedKnotIndex = 0;
                    this._rebuildRock2StackNow(false);
                    this.refreshChrome();
                    this.rebuildInspector();
                });
                ModeRow.appendChild(MB);
            }
            GenGroup.Body.appendChild(ModeRow);

            // Context-sensitive Curve Presets (Wall presets vs 3D Arch Span presets — zero dead presets!)
            const PresetChoices = IsArch
                ? [
                    ['Desert Arch', 'desert_arch'],
                    ['Sea Arch', 'sea_arch'],
                    ['Cathedral', 'cathedral_arch'],
                    ['Nat. Bridge', 'natural_bridge']
                ]
                : [
                    ['Cliff Arc', 'arc'],
                    ['S-Canyon', 'scurve'],
                    ['Box U', 'box_canyon'],
                    ['Line', 'line'],
                    ['Ring', 'ring']
                ];

            const PresetRow = MakeEl('div', 'rock2-gen-tabs' + (IsArch ? ' cols-4' : ''));
            for (const [PLabel, PId] of PresetChoices)
            {
                const PB = MakeEl('button', 'rock2-gen-tab' + (G.splinePreset === PId ? ' active' : ''), PLabel);
                PB.type = 'button';
                PB.title = `Reset 3D viewport spline knots to ${PLabel} shape`;
                PB.addEventListener('click', () =>
                {
                    this._pushRock2UndoSnapshot();
                    G.splinePreset = PId;
                    G.closedLoop = (!IsArch && PId === 'ring') ? 1 : 0;
                    G.knots = buildRock2SplinePresetKnots(PId, 9.6, 2.1);
                    if (this.rock2View) this.rock2View.selectedKnotIndex = 0;
                    this._rebuildRock2StackNow(false);
                    this.refreshChrome();
                    this.rebuildInspector();
                });
                PresetRow.appendChild(PB);
            }
            GenGroup.Body.appendChild(PresetRow);

            // Knot Management Row (+ Add Knot / - Delete Knot / Closed Loop)
            const KnotActions = MakeEl('div', 'studio-btn-row');
            const AddKBtn = MakeEl('button', 'button', '+ Add Knot');
            AddKBtn.type = 'button';
            AddKBtn.title = 'Insert a new 3D control knot (or double-click directly on the spline in the 3D viewport)';
            AddKBtn.addEventListener('click', () =>
            {
                if (Knots.length >= 20) return;
                this._pushRock2UndoSnapshot();
                const A = Knots[SelK];
                const B = Knots[Math.min(Knots.length - 1, SelK + 1)];
                const NewKnot = (SelK < Knots.length - 1)
                    ? {
                        x: Number(((A.x + B.x) * 0.5).toFixed(2)),
                        y: Number(((A.y + B.y) * 0.5).toFixed(2)),
                        z: Number(((A.z + B.z) * 0.5).toFixed(2)),
                        scale: Number((((A.scale ?? 1) + (B.scale ?? 1)) * 0.5).toFixed(2))
                    }
                    : {
                        x: Number((A.x + (A.x - Knots[Math.max(0, SelK - 1)].x) * 0.6).toFixed(2)),
                        y: A.y,
                        z: Number((A.z + (A.z - Knots[Math.max(0, SelK - 1)].z) * 0.6).toFixed(2)),
                        scale: A.scale ?? 1.0
                    };
                const InsAt = Math.min(Knots.length, SelK + 1);
                Knots.splice(InsAt, 0, NewKnot);
                if (this.rock2View) this.rock2View.selectedKnotIndex = InsAt;
                this._rebuildRock2StackNow(false);
                this.refreshChrome();
                this.rebuildInspector();
            });
            KnotActions.appendChild(AddKBtn);

            if (Knots.length > 2)
            {
                const DelKBtn = MakeEl('button', 'button', `− Del Knot #${SelK + 1}`);
                DelKBtn.type = 'button';
                DelKBtn.addEventListener('click', () =>
                {
                    this._pushRock2UndoSnapshot();
                    Knots.splice(SelK, 1);
                    if (this.rock2View) this.rock2View.selectedKnotIndex = Math.max(0, SelK - 1);
                    this._rebuildRock2StackNow(false);
                    this.refreshChrome();
                    this.rebuildInspector();
                });
                KnotActions.appendChild(DelKBtn);
            }
            GenGroup.Body.appendChild(KnotActions);

            // Knot Selector Pills (#1 .. #N) + Selected Knot X / Y / Z / Scale (synced with 3D viewport drag!)
            const KnotSelRow = MakeEl('div', 'rock2-gen-tabs');
            KnotSelRow.style.gridTemplateColumns = `repeat(${Math.min(6, Knots.length)}, minmax(0, 1fr))`;
            for (let ki = 0; ki < Knots.length; ki++)
            {
                const KB = MakeEl('button', 'rock2-gen-tab' + (ki === SelK ? ' active' : ''), `#${ki + 1}`);
                KB.type = 'button';
                KB.addEventListener('click', () =>
                {
                    if (this.rock2View) this.rock2View.selectedKnotIndex = ki;
                    this.rebuildInspector();
                });
                KnotSelRow.appendChild(KB);
            }
            GenGroup.Body.appendChild(KnotSelRow);

            const CurKnot = Knots[SelK];
            GenGroup.Body.appendChild(MakeSliderPillRow(`Knot #${SelK + 1} X`, -16.0, 16.0, 0.1, CurKnot.x ?? 0, 2, 'm', V => { CurKnot.x = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow(`Knot #${SelK + 1} Y (Height)`, -6.0, 14.0, 0.1, CurKnot.y ?? 0, 2, 'm', V => { CurKnot.y = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow(`Knot #${SelK + 1} Z`, -16.0, 16.0, 0.1, CurKnot.z ?? 0, 2, 'm', V => { CurKnot.z = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow(`Knot #${SelK + 1} Scale`, 0.25, 2.5, 0.05, CurKnot.scale ?? 1.0, 2, '×', V => { CurKnot.scale = V; OnLive(); }, OnCommit));

            if (!IsArch && Knots.length >= 3)
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Closed Ring Loop', 0, 1, 1, G.closedLoop ?? 0, 0, '', V => { G.closedLoop = Math.round(V); OnLive(); }, OnCommit));
            }

            if (IsArch)
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Arch Voussoir Count', 4, 36, 1, G.count ?? 9, 0, '#', V => { G.count = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Pier Base Flare', 0.0, 1.25, 0.02, G.archPierFlare ?? 0.42, 2, 'w', V => { G.archPierFlare = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Keystone Crown Thinness', 0.0, 0.65, 0.02, G.archCrownThin ?? 0.22, 2, 'w', V => { G.archCrownThin = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Radial ↔ Strata Bedding', 0.0, 1.0, 0.02, G.archBeddingBlend ?? 0.45, 2, 'w', V => { G.archBeddingBlend = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Pier Flanking Buttresses', 0.0, 1.0, 0.02, G.archButtress ?? 0.45, 2, 'w', V => { G.archButtress = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Extrados Shoulder Caps', 0.0, 1.0, 0.02, G.archExtrados ?? 0.35, 2, 'w', V => { G.archExtrados = V; OnLive(); }, OnCommit));
            }
            else
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Rock / Buttress Count', 2, 48, 1, G.count ?? 7, 0, '#', V => { G.count = Math.round(V); OnLive(); }, OnCommit));
            }
            GenGroup.Body.appendChild(MakeSelectRow('Rock Variety Pool', ROCK2_ROCK_POOL_OPTIONS, G.rockPoolMode || 'varied_base', Val =>
            {
                this._pushRock2UndoSnapshot();
                G.rockPoolMode = Val;
                this._rebuildRock2StackNow(false);
                this.rebuildInspector();
            }));
            if (G.rockPoolMode !== 'uniform_base')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Per-Rock Shape Variety', 0.0, 1.0, 0.02, G.shapeVariety ?? 0.68, 2, 'w', V => { G.shapeVariety = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Proportion Spread', 0.0, 0.65, 0.02, G.aspectVariation ?? 0.22, 2, 'w', V => { G.aspectVariation = V; OnLive(); }, OnCommit));
            }
            GenGroup.Body.appendChild(MakeSliderPillRow('Intra-Layer Wall Fuse', 0.0, 1.8, 0.02, G.intraBlend ?? 0.24, 2, 'm', V => { G.intraBlend = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Align to Cliff Tangent', 0, 1, 1, G.alignToTangent ?? 1, 0, '', V => { G.alignToTangent = Math.round(V); OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Yaw Offset', -180, 180, 2, G.yawOffsetDeg ?? 0, 0, '°', V => { G.yawOffsetDeg = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Spacing Randomness', 0.0, 0.85, 0.02, G.spacingJitter ?? 0.14, 2, 'w', V => { G.spacingJitter = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Lateral Wall Jitter', 0.0, 2.5, 0.05, G.lateralJitter ?? 0.08, 2, 'm', V => { G.lateralJitter = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Scale Variation', 0.0, 0.75, 0.02, G.scaleVariation ?? 0.14, 2, 'w', V => { G.scaleVariation = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Height Variation', 0.0, 0.75, 0.02, G.heightVariation ?? 0.18, 2, 'w', V => { G.heightVariation = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Yaw Variation', 0, 180, 2, G.yawVariationDeg ?? 9, 0, '°', V => { G.yawVariationDeg = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Tilt Variation', 0, 45, 1, G.tiltVariationDeg ?? 3.5, 1, '°', V => { G.tiltVariationDeg = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Generator Seed', 1, 9999, 1, G.seed ?? 701, 0, '#', V => { G.seed = Math.round(V); OnLive(); }, OnCommit));
        }
        else if (GenType === 'array')
        {
            const AMode = (G.arrayMode === 'linear' || !G.arrayMode) ? 'line' : G.arrayMode;
            G.arrayMode = AMode;

            GenGroup.Body.appendChild(MakeSelectRow(
                'Array Layout',
                [
                    ['Varied Rocks Along 3D Line (A → B)', 'line'],
                    ['Linear Basalt Colonnade Wall (A → B)', 'colonnade_wall'],
                    ['Parallel Linear Fins / Hogback Ribs', 'parallel_fins'],
                    ['3D Radiating Crystal Spray / Rosette', 'crystal_spray'],
                    ['Hexagonal Honeycomb Pack (Basalt)', 'hex'],
                    ['2D Staggered Rock Grid', 'grid2d'],
                    ['3D Stacked Rock Lattice', 'grid3d'],
                    ['Radial Circle / Arc', 'radial']
                ],
                AMode,
                Val =>
                {
                    this._pushRock2UndoSnapshot();
                    G.arrayMode = Val;
                    this._rebuildRock2StackNow(false);
                    this.refreshChrome();
                    this.rebuildInspector();
                }
            ));

            // Random / Varied Rock Generation Controls (ensures every rock in the array is distinct, never a clone!)
            GenGroup.Body.appendChild(MakeSelectRow('Rock Variety Pool', ROCK2_ROCK_POOL_OPTIONS, G.rockPoolMode || 'varied_base', Val =>
            {
                this._pushRock2UndoSnapshot();
                G.rockPoolMode = Val;
                this._rebuildRock2StackNow(false);
                this.rebuildInspector();
            }));
            if (G.rockPoolMode !== 'uniform_base')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Per-Rock Shape Variety', 0.0, 1.0, 0.02, G.shapeVariety ?? 0.82, 2, 'w', V => { G.shapeVariety = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Proportion Spread', 0.0, 0.70, 0.02, G.aspectVariation ?? 0.32, 2, 'w', V => { G.aspectVariation = V; OnLive(); }, OnCommit));
            }

            if (AMode === 'line')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Rock Count', 2, 36, 1, G.countX ?? 6, 0, '#', V => { G.countX = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Spacing Randomness', 0.0, 0.95, 0.02, G.spacingJitter ?? 0.35, 2, 'w', V => { G.spacingJitter = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Lateral Line Offset', 0.0, 3.0, 0.04, G.lateralJitter ?? 0.24, 2, 'm', V => { G.lateralJitter = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Min Rock Scale', 0.25, 2.0, 0.05, G.scaleMin ?? 0.72, 2, '×', V => { G.scaleMin = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Max Rock Scale', 0.30, 2.5, 0.05, G.scaleMax ?? 1.28, 2, '×', V => { G.scaleMax = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Height Variation', 0.0, 0.75, 0.02, G.heightVariation ?? 0.22, 2, 'w', V => { G.heightVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Angle (±Yaw)', 0, 180, 2, G.yawJitterDeg ?? 180, 0, '°', V => { G.yawJitterDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Tilt (±Pitch/Roll)', 0, 45, 1, G.tiltJitterDeg ?? 12, 0, '°', V => { G.tiltJitterDeg = V; OnLive(); }, OnCommit));

                // 3D Viewport Handle A & B Coordinates (synced live with dragging A / B in the 3D viewport!)
                GenGroup.Body.appendChild(MakeSliderPillRow('Start A · X', -16.0, 16.0, 0.1, G.startX ?? -4.8, 1, 'm', V => { G.startX = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Start A · Y', -6.0, 10.0, 0.1, G.startY ?? 0.0, 1, 'm', V => { G.startY = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Start A · Z', -16.0, 16.0, 0.1, G.startZ ?? 0.0, 1, 'm', V => { G.startZ = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('End B · X', -16.0, 16.0, 0.1, G.endX ?? 4.8, 1, 'm', V => { G.endX = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('End B · Y', -6.0, 10.0, 0.1, G.endY ?? 0.0, 1, 'm', V => { G.endY = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('End B · Z', -16.0, 16.0, 0.1, G.endZ ?? 0.0, 1, 'm', V => { G.endZ = V; OnLive(); }, OnCommit));
            }
            else if (AMode === 'grid2d' || AMode === 'grid3d')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Columns X', 1, 8, 1, G.countX ?? 3, 0, '#', V => { G.countX = Math.round(V); OnLive(); }, OnCommit));
                if (AMode === 'grid3d')
                {
                    GenGroup.Body.appendChild(MakeSliderPillRow('Stacks Y', 1, 4, 1, G.countY ?? 2, 0, '#', V => { G.countY = Math.round(V); OnLive(); }, OnCommit));
                }
                GenGroup.Body.appendChild(MakeSliderPillRow('Rows Z', 1, 8, 1, G.countZ ?? 3, 0, '#', V => { G.countZ = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Spacing X', 0.4, 8.0, 0.05, G.stepX ?? 2.4, 2, 'm', V => { G.stepX = V; OnLive(); }, OnCommit));
                if (AMode === 'grid3d')
                {
                    GenGroup.Body.appendChild(MakeSliderPillRow('Spacing Y', 0.4, 5.0, 0.05, G.stepY ?? 1.6, 2, 'm', V => { G.stepY = V; OnLive(); }, OnCommit));
                }
                GenGroup.Body.appendChild(MakeSliderPillRow('Spacing Z', 0.4, 8.0, 0.05, G.stepZ ?? 2.4, 2, 'm', V => { G.stepZ = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Row Stagger', 0.0, 0.5, 0.05, G.rowStagger ?? 0.35, 2, 'w', V => { G.rowStagger = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Spacing Randomness', 0.0, 1.8, 0.02, G.posJitter ?? 0.18, 2, 'm', V => { G.posJitter = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Scale Variation', 0.0, 0.70, 0.02, G.scaleVariation ?? 0.22, 2, 'w', V => { G.scaleVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Height Variation', 0.0, 0.70, 0.02, G.heightVariation ?? 0.22, 2, 'w', V => { G.heightVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Angle (±Yaw)', 0, 180, 2, G.yawJitterDeg ?? 180, 0, '°', V => { G.yawJitterDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Tilt', 0, 45, 1, G.tiltJitterDeg ?? 12, 0, '°', V => { G.tiltJitterDeg = V; OnLive(); }, OnCommit));
            }
            else if (AMode === 'hex')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Hexagon Rings', 1, 4, 1, G.hexRings ?? 2, 0, 'rg', V => { G.hexRings = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Cell Spacing', 0.30, 4.5, 0.02, G.cellSpacing ?? 1.02, 2, 'm', V => { G.cellSpacing = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Terrace Height Steps', 1, 12, 1, G.terraceSteps ?? 5, 0, 'st', V => { G.terraceSteps = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Outer Terrace Drop', 0.0, 0.85, 0.02, G.terraceDrop ?? 0.55, 2, 'w', V => { G.terraceDrop = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Radial Fan Lean', -18, 18, 0.5, G.radialLeanDeg ?? 2.5, 1, '°', V => { G.radialLeanDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Spacing Randomness', 0.0, 1.0, 0.02, G.posJitter ?? 0.0, 2, 'm', V => { G.posJitter = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Scale Variation', 0.0, 0.65, 0.02, G.scaleVariation ?? 0.05, 2, 'w', V => { G.scaleVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Height Variation', 0.0, 0.65, 0.02, G.heightVariation ?? 0.12, 2, 'w', V => { G.heightVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Angle (±Yaw)', 0, 180, 2, G.yawJitterDeg ?? 8, 0, '°', V => { G.yawJitterDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Tilt', 0, 35, 1, G.tiltJitterDeg ?? 2, 0, '°', V => { G.tiltJitterDeg = V; OnLive(); }, OnCommit));
            }
            else if (AMode === 'radial')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Ring Count', 3, 36, 1, G.radialCount ?? 8, 0, '#', V => { G.radialCount = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Ring Radius', 0.5, 14.0, 0.1, G.ringRadius ?? 3.8, 2, 'm', V => { G.ringRadius = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Arc Span', 45, 360, 5, G.arcAngleDeg ?? 360, 0, '°', V => { G.arcAngleDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Face Ring Center', 0, 1, 1, G.faceCenter ?? 0, 0, '', V => { G.faceCenter = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Arc Spacing Randomness', 0.0, 0.90, 0.02, G.spacingJitter ?? 0.25, 2, 'w', V => { G.spacingJitter = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Radial Offset Jitter', 0.0, 1.8, 0.02, G.posJitter ?? 0.18, 2, 'm', V => { G.posJitter = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Scale Variation', 0.0, 0.70, 0.02, G.scaleVariation ?? 0.22, 2, 'w', V => { G.scaleVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Height Variation', 0.0, 0.70, 0.02, G.heightVariation ?? 0.22, 2, 'w', V => { G.heightVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Angle (±Yaw)', 0, 180, 2, G.yawJitterDeg ?? 180, 0, '°', V => { G.yawJitterDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Tilt', 0, 45, 1, G.tiltJitterDeg ?? 12, 0, '°', V => { G.tiltJitterDeg = V; OnLive(); }, OnCommit));
            }
            else if (AMode === 'colonnade_wall')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Wall Columns (A → B)', 2, 22, 1, G.countX ?? 10, 0, '#', V => { G.countX = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Cliff Depth Ranks', 1, 5, 1, G.colonnadeRanks ?? 3, 0, 'rk', V => { G.colonnadeRanks = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Prism Tightness', 0.45, 2.2, 0.02, G.cellSpacing ?? 1.04, 2, '×', V => { G.cellSpacing = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Terrace Height Steps', 1, 14, 1, G.terraceSteps ?? 6, 0, 'st', V => { G.terraceSteps = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Front Terrace Drop', 0.0, 0.88, 0.02, G.terraceDrop ?? 0.58, 2, 'w', V => { G.terraceDrop = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Entablature Fan Lean', -22, 22, 0.5, G.radialLeanDeg ?? 3.0, 1, '°', V => { G.radialLeanDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Height Variation', 0.0, 0.65, 0.02, G.heightVariation ?? 0.16, 2, 'w', V => { G.heightVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Scale Variation', 0.0, 0.55, 0.02, G.scaleVariation ?? 0.06, 2, 'w', V => { G.scaleVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Angle (±Yaw)', 0, 180, 2, G.yawJitterDeg ?? 18, 0, '°', V => { G.yawJitterDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Random Tilt', 0, 25, 0.5, G.tiltJitterDeg ?? 1.5, 1, '°', V => { G.tiltJitterDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Start A · X', -16.0, 16.0, 0.1, G.startX ?? -5.2, 1, 'm', V => { G.startX = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Start A · Z', -16.0, 16.0, 0.1, G.startZ ?? 0.0, 1, 'm', V => { G.startZ = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('End B · X', -16.0, 16.0, 0.1, G.endX ?? 5.2, 1, 'm', V => { G.endX = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('End B · Z', -16.0, 16.0, 0.1, G.endZ ?? 0.0, 1, 'm', V => { G.endZ = V; OnLive(); }, OnCommit));
            }
            else if (AMode === 'parallel_fins')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Parallel Fin Rows', 2, 10, 1, G.countZ ?? 4, 0, 'rw', V => { G.countZ = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Strike Segments / Row', 1, 5, 1, G.countX ?? 1, 0, '#', V => { G.countX = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Joint Corridor Spacing', 0.6, 8.0, 0.05, G.finCorridorWidth ?? 2.65, 2, 'm', V => { G.finCorridorWidth = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Strike Length Variation', 0.0, 0.75, 0.02, G.finLengthVar ?? 0.30, 2, 'w', V => { G.finLengthVar = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Strike Row Stagger', 0.0, 0.85, 0.02, G.rowStagger ?? 0.30, 2, 'w', V => { G.rowStagger = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Height Variation', 0.0, 0.70, 0.02, G.heightVariation ?? 0.24, 2, 'w', V => { G.heightVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Thickness Variation', 0.0, 0.65, 0.02, G.scaleVariation ?? 0.14, 2, 'w', V => { G.scaleVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Position Jitter', 0.0, 1.4, 0.02, G.posJitter ?? 0.14, 2, 'm', V => { G.posJitter = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Strike Yaw Jitter', 0, 25, 1, G.yawJitterDeg ?? 4, 0, '°', V => { G.yawJitterDeg = V; OnLive(); }, OnCommit));
            }
            else if (AMode === 'crystal_spray')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Crystal / Prism Count', 3, 40, 1, G.sprayCount ?? 15, 0, '#', V => { G.sprayCount = Math.round(V); OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('3D Rosette Splay Angle', 0, 88, 1, G.splayAngleDeg ?? 58, 0, '°', V => { G.splayAngleDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Cluster Base Radius', 0.0, 4.0, 0.05, G.sprayCoreRadius ?? 0.85, 2, 'm', V => { G.sprayCoreRadius = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Outer Crystal Min Scale', 0.18, 1.8, 0.04, G.scaleMin ?? 0.42, 2, '×', V => { G.scaleMin = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Central King Max Scale', 0.30, 2.4, 0.04, G.scaleMax ?? 1.18, 2, '×', V => { G.scaleMax = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Height Variation', 0.0, 0.70, 0.02, G.heightVariation ?? 0.28, 2, 'w', V => { G.heightVariation = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Axial Spin Randomness', 0, 180, 2, G.yawJitterDeg ?? 180, 0, '°', V => { G.yawJitterDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Splay Angle Jitter', 0, 25, 1, G.tiltJitterDeg ?? 8, 0, '°', V => { G.tiltJitterDeg = V; OnLive(); }, OnCommit));
            }

            GenGroup.Body.appendChild(MakeSliderPillRow('Intra-Layer Fuse', 0.0, 1.8, 0.02, G.intraBlend ?? 0.0, 2, 'm', V => { G.intraBlend = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Generator Seed', 1, 9999, 1, G.seed ?? 809, 0, '#', V => { G.seed = Math.round(V); OnLive(); }, OnCommit));
        }
        else if (GenType === 'splatter')
        {
            const SMode = G.splatterMode || 'burst';
            GenGroup.Body.appendChild(MakeSelectRow(
                'Splatter Pattern',
                [
                    ['Radial Burst Clump', 'burst'],
                    ['Directional Talus Fan', 'talus_fan'],
                    ['Multi-Pocket Rock Clumps', 'clusters'],
                    ['Concentric Debris Rings', 'rings']
                ],
                SMode,
                Val =>
                {
                    this._pushRock2UndoSnapshot();
                    G.splatterMode = Val;
                    this._rebuildRock2StackNow(false);
                    this.refreshChrome();
                    this.rebuildInspector();
                }
            ));
            GenGroup.Body.appendChild(MakeSelectRow('Rock Variety Pool', ROCK2_ROCK_POOL_OPTIONS, G.rockPoolMode || 'varied_base', Val =>
            {
                this._pushRock2UndoSnapshot();
                G.rockPoolMode = Val;
                this._rebuildRock2StackNow(false);
                this.rebuildInspector();
            }));
            if (G.rockPoolMode !== 'uniform_base')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Per-Rock Shape Variety', 0.0, 1.0, 0.02, G.shapeVariety ?? 0.78, 2, 'w', V => { G.shapeVariety = V; OnLive(); }, OnCommit));
            }
            GenGroup.Body.appendChild(MakeSliderPillRow('Rock Count', 2, 56, 1, G.count ?? 14, 0, '#', V => { G.count = Math.round(V); OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Outer Radius', 0.6, 14.0, 0.1, G.outerRadius ?? 3.8, 2, 'm', V => { G.outerRadius = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Inner Clearing Ratio', 0.0, 0.85, 0.02, G.innerRadiusRatio ?? 0.0, 2, 'w', V => { G.innerRadiusRatio = V; OnLive(); }, OnCommit));
            if (SMode === 'talus_fan')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Fan Spread Angle', 20, 320, 5, G.fanSpreadDeg ?? 110, 0, '°', V => { G.fanSpreadDeg = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Fan Direction', -180, 180, 2, G.fanAzimuthDeg ?? 0, 0, '°', V => { G.fanAzimuthDeg = V; OnLive(); }, OnCommit));
            }
            GenGroup.Body.appendChild(MakeSliderPillRow('Center Pile Mound', 0.0, 3.0, 0.05, G.pileHeight ?? 0.35, 2, 'm', V => { G.pileHeight = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Center→Rim Shrink', -0.75, 0.85, 0.02, G.radialScaleFalloff ?? 0.45, 2, 'w', V => { G.radialScaleFalloff = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Min Rock Scale', 0.20, 2.0, 0.05, G.scaleMin ?? 0.45, 2, '×', V => { G.scaleMin = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Max Rock Scale', 0.25, 2.6, 0.05, G.scaleMax ?? 1.25, 2, '×', V => { G.scaleMax = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Yaw Randomness', 0.0, 1.0, 0.05, G.yawRandom ?? 1.0, 2, 'w', V => { G.yawRandom = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Tilt Randomness', 0, 45, 1, G.tiltRandomDeg ?? 16, 0, '°', V => { G.tiltRandomDeg = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Ground Embed', 0.0, 0.65, 0.02, G.embedDepth ?? 0.12, 2, 'w', V => { G.embedDepth = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Intra-Layer Fuse', 0.0, 1.5, 0.02, G.intraBlend ?? 0.0, 2, 'm', V => { G.intraBlend = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Generator Seed', 1, 9999, 1, G.seed ?? 919, 0, '#', V => { G.seed = Math.round(V); OnLive(); }, OnCommit));
        }
        else if (GenType === 'scatter')
        {
            GenGroup.Body.appendChild(MakeSelectRow('Rock Variety Pool', ROCK2_ROCK_POOL_OPTIONS, G.rockPoolMode || 'varied_base', Val =>
            {
                this._pushRock2UndoSnapshot();
                G.rockPoolMode = Val;
                this._rebuildRock2StackNow(false);
                this.rebuildInspector();
            }));
            if (G.rockPoolMode !== 'uniform_base')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Per-Rock Shape Variety', 0.0, 1.0, 0.02, G.shapeVariety ?? 0.80, 2, 'w', V => { G.shapeVariety = V; OnLive(); }, OnCommit));
            }
            GenGroup.Body.appendChild(MakeSliderPillRow('Rock Count', 2, 56, 1, G.count ?? 16, 0, '#', V => { G.count = Math.round(V); OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Scatter Width (X)', 1.0, 22.0, 0.2, G.scatterWidth ?? 6.8, 1, 'm', V => { G.scatterWidth = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Scatter Length (Z)', 1.0, 22.0, 0.2, G.scatterLength ?? 6.2, 1, 'm', V => { G.scatterLength = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Anti-Overlap Spacing', 0.0, 1.0, 0.05, G.minSpacing ?? 0.72, 2, 'w', V => { G.minSpacing = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Center Mound Lift', 0.0, 2.5, 0.05, G.moundHeight ?? 0.0, 2, 'm', V => { G.moundHeight = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Min Rock Scale', 0.20, 2.0, 0.05, G.scaleMin ?? 0.45, 2, '×', V => { G.scaleMin = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Max Rock Scale', 0.25, 2.6, 0.05, G.scaleMax ?? 1.30, 2, '×', V => { G.scaleMax = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Small↔Large Bias', 0.35, 3.0, 0.05, G.sizeBias ?? 1.55, 2, 'e', V => { G.sizeBias = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Yaw Randomness', 0.0, 1.0, 0.05, G.yawRandom ?? 1.0, 2, 'w', V => { G.yawRandom = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Tilt Randomness', 0, 45, 1, G.tiltRandomDeg ?? 18, 0, '°', V => { G.tiltRandomDeg = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Ground Embed', 0.0, 0.65, 0.02, G.embedDepth ?? 0.14, 2, 'w', V => { G.embedDepth = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Intra-Layer Fuse', 0.0, 1.5, 0.02, G.intraBlend ?? 0.0, 2, 'm', V => { G.intraBlend = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Generator Seed', 1, 9999, 1, G.seed ?? 1031, 0, '#', V => { G.seed = Math.round(V); OnLive(); }, OnCommit));
        }
        else if (GenType === 'cloud')
        {
            GenGroup.Body.appendChild(MakeSelectRow(
                '3D Cloud Formation',
                [
                    ['Tilted Orbital Asteroid Halo', 'orbit_halo'],
                    ['3D Spherical Debris Nebula', 'cluster_nebula'],
                    ['Rising Levitation Helix Vortex', 'rising_vortex'],
                    ['Directional Shatter / Comet Wake', 'shatter_wake']
                ],
                G.cloudMode || 'orbit_halo',
                Val =>
                {
                    this._pushRock2UndoSnapshot();
                    G.cloudMode = Val;
                    this._rebuildRock2StackNow(false);
                    this.refreshChrome();
                    this.rebuildInspector();
                }
            ));

            GenGroup.Body.appendChild(MakeSelectRow('Rock Variety Pool', ROCK2_ROCK_POOL_OPTIONS, G.rockPoolMode || 'varied_base', Val =>
            {
                this._pushRock2UndoSnapshot();
                G.rockPoolMode = Val;
                this._rebuildRock2StackNow(false);
                this.rebuildInspector();
            }));
            if (G.rockPoolMode !== 'uniform_base')
            {
                GenGroup.Body.appendChild(MakeSliderPillRow('Per-Rock Shape Variety', 0.0, 1.0, 0.02, G.shapeVariety ?? 0.86, 2, 'w', V => { G.shapeVariety = V; OnLive(); }, OnCommit));
                GenGroup.Body.appendChild(MakeSliderPillRow('Proportion Spread', 0.0, 0.70, 0.02, G.aspectVariation ?? 0.32, 2, 'w', V => { G.aspectVariation = V; OnLive(); }, OnCommit));
            }

            GenGroup.Body.appendChild(MakeSliderPillRow('Satellite Rock Count', 2, 48, 1, G.count ?? 10, 0, '#', V => { G.count = Math.round(V); OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Cloud Center X', -14.0, 14.0, 0.1, G.centerX ?? 0.0, 2, 'm', V => { G.centerX = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Cloud Altitude Y', -2.0, 14.0, 0.1, G.centerY ?? 3.8, 2, 'm', V => { G.centerY = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Cloud Center Z', -14.0, 14.0, 0.1, G.centerZ ?? 0.0, 2, 'm', V => { G.centerZ = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Orbital Radius (XZ)', 0.5, 15.0, 0.1, G.radiusXZ ?? 4.8, 2, 'm', V => { G.radiusXZ = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Vertical Spread (±Y)', 0.15, 9.0, 0.05, G.spreadY ?? 2.1, 2, 'm', V => { G.spreadY = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Inner Clearance Void', 0.0, 0.90, 0.02, G.innerClearance ?? 0.42, 2, 'w', V => { G.innerClearance = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Orbital Plane Tilt', -65, 65, 1, G.orbitTiltDeg ?? 14, 0, '°', V => { G.orbitTiltDeg = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Min Rock Scale', 0.18, 2.0, 0.04, G.scaleMin ?? 0.36, 2, '×', V => { G.scaleMin = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Max Rock Scale', 0.25, 2.6, 0.04, G.scaleMax ?? 1.08, 2, '×', V => { G.scaleMax = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Radial Size Falloff', -1.0, 1.0, 0.04, G.radialSizeFalloff ?? 0.44, 2, 'w', V => { G.radialSizeFalloff = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Random Angle (±Yaw)', 0, 180, 2, G.yawJitterDeg ?? 180, 0, '°', V => { G.yawJitterDeg = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Random Tilt (±Pitch/Roll)', 0, 60, 1, G.tiltJitterDeg ?? 22, 0, '°', V => { G.tiltJitterDeg = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Intra-Layer Fuse', 0.0, 1.5, 0.02, G.intraBlend ?? 0.0, 2, 'm', V => { G.intraBlend = V; OnLive(); }, OnCommit));
            GenGroup.Body.appendChild(MakeSliderPillRow('Generator Seed', 1, 9999, 1, G.seed ?? 1187, 0, '#', V => { G.seed = Math.round(V); OnLive(); }, OnCommit));
        }

        Content.appendChild(GenGroup.Group);

        // 2B. Per-Rock Instance Tweaker (ONLY shown on Multi-Rock Generators — zero dead controls on Single layers!)
        const RawGenCount = CompLayerInfo?.rawInstanceCount ?? evaluateRock2GeneratorInstances(G, P).rawCount ?? GenCount;
        if (GenType !== 'none' && RawGenCount > 1)
        {
            if ((this.rock2.selectedInstanceIndex ?? -1) >= RawGenCount)
            {
                this.rock2.selectedInstanceIndex = -1;
                if (this.rock2View) this.rock2View.selectedInstanceIndex = -1;
            }
            const SelInst = this.rock2.selectedInstanceIndex ?? -1;
            const OvMap = G.instanceOverrides && typeof G.instanceOverrides === 'object' ? G.instanceOverrides : {};
            const ActiveOvCount = Object.values(OvMap).filter(V => hasActiveRock2InstanceOverride(V)).length;

            const InstTitle = 'Per-Rock Instance Tweaker';
            const InstBadge = SelInst >= 0
                ? `ROCK #${SelInst + 1} / ${RawGenCount}`
                : (ActiveOvCount > 0 ? `${ActiveOvCount} CUSTOMIZED` : `${RawGenCount} ROCKS`);
            const InstGroup = MakePropertyGroup(
                InstTitle,
                'Boxes',
                InstBadge,
                SavedOpen(InstTitle, true),
                'Click any individual rock in the 3D viewport (or pick #1–#N below) to Move (W), Rotate (E), Scale (R), mutate, swap archetype, or hide just that stone non-destructively.'
            );

            // Pill selector bar: [Whole Layer] [#1] [#2] ... [#N]
            const PillGrid = MakeEl('div', 'rock2-gen-tabs');
            const LayerScopePill = MakeEl('button', 'rock2-gen-tab' + (SelInst < 0 ? ' active' : ''), 'Whole Layer');
            LayerScopePill.type = 'button';
            LayerScopePill.addEventListener('click', () =>
            {
                this.rock2.selectedInstanceIndex = -1;
                if (this.rock2View) this.rock2View.selectedInstanceIndex = -1;
                this._syncRock2ToolbarButtons();
                this.rebuildInspector();
            });
            PillGrid.appendChild(LayerScopePill);

            for (let k = 0; k < RawGenCount; k++)
            {
                const kOv = OvMap[k];
                const isCust = hasActiveRock2InstanceOverride(kOv);
                const isHid = !!(kOv && kOv.hidden);
                const cls = 'rock2-gen-tab'
                    + (SelInst === k ? ' active' : '')
                    + (isCust ? ' has-override' : '')
                    + (isHid ? ' is-hidden-inst' : '');
                const RockBtn = MakeEl('button', cls, isCust && !isHid ? `#${k + 1}✦` : `#${k + 1}`);
                RockBtn.type = 'button';
                RockBtn.title = isHid
                    ? `Rock #${k + 1} (Hidden — click to select & restore)`
                    : (isCust ? `Rock #${k + 1} (Customized override active)` : `Select Rock #${k + 1} for 3D gizmo & shape tweaking`);
                RockBtn.addEventListener('click', () =>
                {
                    this.rock2.selectedInstanceIndex = k;
                    if (this.rock2View)
                    {
                        this.rock2View.showGizmos = true;
                        this.rock2View.selectedInstanceIndex = k;
                        if (this.rock2View.gizmoToolMode === 'path') this.rock2View.setGizmoToolMode('translate');
                    }
                    this._syncRock2ToolbarButtons();
                    this.rebuildInspector();
                });
                PillGrid.appendChild(RockBtn);
            }
            InstGroup.Body.appendChild(PillGrid);

            if (SelInst < 0)
            {
                // Whole-Layer Scope: show concise action buttons only (zero dead per-rock sliders!)
                const ScopeRow = MakeEl('div', 'studio-btn-row');
                const PickFirstBtn = MakeEl('button', 'button', 'Select Rock #1 (I)');
                PickFirstBtn.type = 'button';
                PickFirstBtn.addEventListener('click', () => this._toggleRock2InstanceScope());
                ScopeRow.appendChild(PickFirstBtn);

                if (ActiveOvCount > 0)
                {
                    const ClearAllBtn = MakeEl('button', 'button', `Reset All (${ActiveOvCount}) Tweaks`);
                    ClearAllBtn.type = 'button';
                    ClearAllBtn.addEventListener('click', () =>
                    {
                        this._pushRock2UndoSnapshot();
                        G.instanceOverrides = {};
                        this._rebuildRock2StackNow(false);
                        this._syncRock2ToolbarButtons();
                        this.refreshChrome();
                        this.rebuildInspector();
                    });
                    ScopeRow.appendChild(ClearAllBtn);
                }
                InstGroup.Body.appendChild(ScopeRow);
            }
            else
            {
                // Individual Rock #k Scope: live non-destructive controls synced with 3D Move / Rotate / Scale gizmo!
                const EnsureOv = () => getOrCreateRock2InstanceOverride(G, SelInst);
                const CurOv = OvMap[SelInst] || {};
                const IsHidden = !!CurOv.hidden;

                const ActRow = MakeEl('div', 'studio-btn-row');
                const HideBtn = MakeEl('button', 'button', IsHidden ? `Restore Rock #${SelInst + 1}` : `Hide Rock #${SelInst + 1}`);
                HideBtn.type = 'button';
                HideBtn.addEventListener('click', () =>
                {
                    this._pushRock2UndoSnapshot();
                    const Ov = EnsureOv();
                    Ov.hidden = Ov.hidden ? 0 : 1;
                    this._rebuildRock2StackNow(false);
                    this._syncRock2ToolbarButtons();
                    this.refreshChrome();
                    this.rebuildInspector();
                });

                const MutInstBtn = MakeEl('button', 'button', `🎲 Mutate #${SelInst + 1}`);
                MutInstBtn.type = 'button';
                MutInstBtn.addEventListener('click', () =>
                {
                    this._pushRock2UndoSnapshot();
                    const Ov = EnsureOv();
                    Ov.seedDelta = (((Ov.seedDelta || 17) * 1664525 + 1013904223) >>> 0) % 8999 + 1;
                    this._rebuildRock2StackNow(false);
                    this.refreshChrome();
                    this.rebuildInspector();
                });

                const ResetInstBtn = MakeEl('button', 'button', `Reset #${SelInst + 1}`);
                ResetInstBtn.type = 'button';
                ResetInstBtn.disabled = !hasActiveRock2InstanceOverride(CurOv);
                ResetInstBtn.addEventListener('click', () =>
                {
                    if (!G.instanceOverrides?.[SelInst]) return;
                    this._pushRock2UndoSnapshot();
                    delete G.instanceOverrides[SelInst];
                    this._rebuildRock2StackNow(false);
                    this._syncRock2ToolbarButtons();
                    this.refreshChrome();
                    this.rebuildInspector();
                });

                ActRow.append(HideBtn, MutInstBtn, ResetInstBtn);
                InstGroup.Body.appendChild(ActRow);

                if (!IsHidden)
                {
                    const ArchetypeOpts = [
                        ['Auto (Generator Variety Pool)', ''],
                        ...ROCK2_NODE_CATALOG.map(N => [N.name, N.type])
                    ];
                    InstGroup.Body.appendChild(MakeSelectRow(
                        `Rock #${SelInst + 1} Archetype`,
                        ArchetypeOpts,
                        CurOv.rockType || '',
                        Val =>
                        {
                            this._pushRock2UndoSnapshot();
                            const Ov = EnsureOv();
                            Ov.rockType = Val || '';
                            this._rebuildRock2StackNow(false);
                            this.refreshChrome();
                            this.rebuildInspector();
                        }
                    ));

                    InstGroup.Body.appendChild(MakeSliderPillRow('Offset X', -18.0, 18.0, 0.05, CurOv.offsetX ?? 0.0, 2, 'm', V => { EnsureOv().offsetX = V; OnLive(); }, OnCommit));
                    InstGroup.Body.appendChild(MakeSliderPillRow('Offset Y (Lift)', -12.0, 18.0, 0.05, CurOv.offsetY ?? 0.0, 2, 'm', V => { EnsureOv().offsetY = V; OnLive(); }, OnCommit));
                    InstGroup.Body.appendChild(MakeSliderPillRow('Offset Z', -18.0, 18.0, 0.05, CurOv.offsetZ ?? 0.0, 2, 'm', V => { EnsureOv().offsetZ = V; OnLive(); }, OnCommit));

                    InstGroup.Body.appendChild(MakeSliderPillRow('Delta Yaw', -180, 180, 1, CurOv.yawDelta ?? 0, 0, '°', V => { EnsureOv().yawDelta = V; OnLive(); }, OnCommit));
                    InstGroup.Body.appendChild(MakeSliderPillRow('Delta Pitch', -89, 89, 1, CurOv.pitchDelta ?? 0, 0, '°', V => { EnsureOv().pitchDelta = V; OnLive(); }, OnCommit));
                    InstGroup.Body.appendChild(MakeSliderPillRow('Delta Roll', -89, 89, 1, CurOv.rollDelta ?? 0, 0, '°', V => { EnsureOv().rollDelta = V; OnLive(); }, OnCommit));

                    InstGroup.Body.appendChild(MakeSliderPillRow('Instance Scale X', 0.20, 4.0, 0.02, CurOv.scaleX ?? 1.0, 2, '×', V => { EnsureOv().scaleX = V; OnLive(); }, OnCommit));
                    InstGroup.Body.appendChild(MakeSliderPillRow('Instance Scale Y', 0.20, 4.0, 0.02, CurOv.scaleY ?? 1.0, 2, '×', V => { EnsureOv().scaleY = V; OnLive(); }, OnCommit));
                    InstGroup.Body.appendChild(MakeSliderPillRow('Instance Scale Z', 0.20, 4.0, 0.02, CurOv.scaleZ ?? 1.0, 2, '×', V => { EnsureOv().scaleZ = V; OnLive(); }, OnCommit));
                    InstGroup.Body.appendChild(MakeSliderPillRow('Seed Offset', 0, 9999, 1, CurOv.seedDelta ?? 0, 0, '#', V => { EnsureOv().seedDelta = Math.round(V); OnLive(); }, OnCommit));
                }
            }

            Content.appendChild(InstGroup.Group);
        }

        // 3. Base Rock Dimensions & Layer 3D Transform (Move / Rotate / Scale)
        const XfTitle = 'Base Rock Size & Layer Transform';
        const XfGroup = MakePropertyGroup(
            XfTitle,
            'Move',
            `${(P.width ?? 4).toFixed(1)}×${(P.height ?? 3).toFixed(1)}×${(P.length ?? 4).toFixed(1)}m`,
            SavedOpen(XfTitle, true),
            'Base rock dimensions and whole-layer 3D Move (W), Rotate (E) & Scale (R) pose.'
        );
        XfGroup.Body.appendChild(MakeSliderPillRow('Width (X)', 0.15, 14.0, 0.05, P.width ?? 4.0, 2, 'm', V => { P.width = V; OnLive(); }, OnCommit));
        XfGroup.Body.appendChild(MakeSliderPillRow('Height (Y)', 0.15, 14.0, 0.05, P.height ?? 3.5, 2, 'm', V => { P.height = V; OnLive(); }, OnCommit));
        XfGroup.Body.appendChild(MakeSliderPillRow('Length (Z)', 0.15, 14.0, 0.05, P.length ?? 4.0, 2, 'm', V => { P.length = V; OnLive(); }, OnCommit));

        XfGroup.Body.appendChild(MakeSliderPillRow('Position X', -16.0, 16.0, 0.05, P.posX ?? 0, 2, 'm', V => { P.posX = V; OnLive(); }, OnCommit));
        XfGroup.Body.appendChild(MakeSliderPillRow('Position Y', -6.0, 14.0, 0.05, P.posY ?? 0, 2, 'm', V => { P.posY = V; OnLive(); }, OnCommit));
        XfGroup.Body.appendChild(MakeSliderPillRow('Position Z', -16.0, 16.0, 0.05, P.posZ ?? 0, 2, 'm', V => { P.posZ = V; OnLive(); }, OnCommit));

        XfGroup.Body.appendChild(MakeSliderPillRow('Yaw', -180, 180, 1, P.yawDeg ?? 0, 0, '°', V => { P.yawDeg = V; OnLive(); }, OnCommit));
        XfGroup.Body.appendChild(MakeSliderPillRow('Pitch', -89, 89, 1, P.pitchDeg ?? 0, 0, '°', V => { P.pitchDeg = V; OnLive(); }, OnCommit));
        XfGroup.Body.appendChild(MakeSliderPillRow('Roll', -89, 89, 1, P.rollDeg ?? 0, 0, '°', V => { P.rollDeg = V; OnLive(); }, OnCommit));

        XfGroup.Body.appendChild(MakeSliderPillRow('Layer Scale X', 0.15, 4.0, 0.02, P.scaleX ?? 1.0, 2, '×', V => { P.scaleX = V; OnLive(); }, OnCommit));
        XfGroup.Body.appendChild(MakeSliderPillRow('Layer Scale Y', 0.15, 4.0, 0.02, P.scaleY ?? 1.0, 2, '×', V => { P.scaleY = V; OnLive(); }, OnCommit));
        XfGroup.Body.appendChild(MakeSliderPillRow('Layer Scale Z', 0.15, 4.0, 0.02, P.scaleZ ?? 1.0, 2, '×', V => { P.scaleZ = V; OnLive(); }, OnCommit));
        XfGroup.Body.appendChild(MakeSliderPillRow('Shape Seed', 1, 9999, 1, P.seed ?? 101, 0, '#', V => { P.seed = Math.round(V); OnLive(); }, OnCommit));

        const XfBtns = MakeEl('div', 'studio-btn-row');
        const MutBtn = MakeEl('button', 'button', '🎲 Mutate Seed');
        MutBtn.type = 'button';
        MutBtn.addEventListener('click', () =>
        {
            this._pushRock2UndoSnapshot();
            P.seed = (((P.seed || 101) * 1664525 + 1013904223) >>> 0) % 9999 + 1;
            this._rebuildRock2StackNow(false);
            this.rebuildInspector();
        });
        const ZeroBtn = MakeEl('button', 'button', 'Reset Pose & Scale');
        ZeroBtn.type = 'button';
        ZeroBtn.addEventListener('click', () =>
        {
            this._pushRock2UndoSnapshot();
            P.posX = 0; P.posY = 0; P.posZ = 0;
            P.yawDeg = 0; P.pitchDeg = 0; P.rollDeg = 0;
            P.scaleX = 1.0; P.scaleY = 1.0; P.scaleZ = 1.0;
            this._rebuildRock2StackNow(false);
            this.rebuildInspector();
        });
        XfBtns.append(MutBtn, ZeroBtn);
        XfGroup.Body.appendChild(XfBtns);
        Content.appendChild(XfGroup.Group);

        // 3. Node-Specific Plain Shape Groups
        for (const GrpSpec of Def.controlGroups)
        {
            const Grp = MakePropertyGroup(
                GrpSpec.title,
                GrpSpec.glyph || 'Sliders',
                GrpSpec.badge || 'PLAIN SHAPE',
                SavedOpen(GrpSpec.title, true),
                GrpSpec.hint || ''
            );

            for (const Ctrl of GrpSpec.controls)
            {
                if (typeof Ctrl.showWhen === 'function' && !Ctrl.showWhen(P)) continue;
                if (Ctrl.type === 'select')
                {
                    Grp.Body.appendChild(MakeSelectRow(
                        Ctrl.label,
                        Ctrl.options,
                        String(P[Ctrl.key] ?? Ctrl.options?.[0]?.[1] ?? ''),
                        Val =>
                        {
                            this._pushRock2UndoSnapshot();
                            const AsNum = Number(Val);
                            P[Ctrl.key] = (Val !== '' && !Number.isNaN(AsNum)) ? AsNum : Val;
                            this._rebuildRock2StackNow(false);
                            this.rebuildInspector();
                        }
                    ));
                }
                else
                {
                    Grp.Body.appendChild(MakeSliderPillRow(
                        Ctrl.label,
                        Ctrl.min,
                        Ctrl.max,
                        Ctrl.step,
                        P[Ctrl.key],
                        Ctrl.decimals,
                        Ctrl.unit,
                        V => { P[Ctrl.key] = V; OnLive(); },
                        OnCommit
                    ));
                }
            }
            Content.appendChild(Grp.Group);
        }

        // 4. Studio Lighting, QEF Dual-Contour Mesh & Export
        this._appendRock2StageExportGroup(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit);
    }

    _appendRock2StageExportGroup(Content, Stack, IsQef, SavedOpen, OnLive, OnCommit)
    {
        const StageTitle = 'Lighting, QEF Mesh & Export';
        const StageGrp = MakePropertyGroup(
            StageTitle,
            'Boxes',
            IsQef ? `QEF ${this.rock2.meshResolution}` : '60 FPS SDF',
            SavedOpen(StageTitle, true),
            'Adjust studio sun angle or extract a manifold 4³ Sparse-Brick QEF Dual-Contour mesh for .GLB / .OBJ / .STL export.'
        );
        StageGrp.Body.appendChild(MakeSliderPillRow('Sun Azimuth', 0, 360, 2, Stack.sunAzimuthDeg ?? 46, 0, '°', V => { Stack.sunAzimuthDeg = V; OnLive(); }, OnCommit));
        StageGrp.Body.appendChild(MakeSliderPillRow('Sun Elevation', 12, 82, 1, Stack.sunElevationDeg ?? 42, 0, '°', V => { Stack.sunElevationDeg = V; OnLive(); }, OnCommit));
        StageGrp.Body.appendChild(MakeSliderPillRow('Viewport Exposure', 0.45, 1.65, 0.02, this.rock2View?.exposure ?? 1.12, 2, 'ev', V =>
        {
            if (this.rock2View) this.rock2View.exposure = V;
        }));

        if (IsQef)
        {
            StageGrp.Body.appendChild(MakeSliderPillRow('QEF Voxel Grid Res', 36, 112, 4, this.rock2.meshResolution ?? 72, 0, 'vx', V =>
            {
                this.rock2.meshResolution = Math.round(V);
                Stack.meshResolution = this.rock2.meshResolution;
                this.rock2.qefDirty = true;
                this._scheduleRock2QefBake(160);
            }));
        }

        const ModeRow = MakeEl('div', 'studio-btn-row');
        const BakeBtn = MakeEl('button', 'button export-button', IsQef ? 'Rebake QEF Mesh' : 'Switch to QEF Mesh');
        BakeBtn.type = 'button';
        BakeBtn.addEventListener('click', () =>
        {
            this._bakeRock2QefMeshNow();
            if (this.rock2View) this.rock2View.renderMode = 'qef-mesh';
            this._syncRock2ToolbarButtons();
            this.rebuildInspector();
            this.refreshChrome();
        });
        ModeRow.appendChild(BakeBtn);
        if (IsQef)
        {
            const BackBtn = MakeEl('button', 'button', 'Back to 60 FPS SDF');
            BackBtn.type = 'button';
            BackBtn.addEventListener('click', () => document.getElementById('rock2-mode-ray-btn')?.click());
            ModeRow.appendChild(BackBtn);
        }
        StageGrp.Body.appendChild(ModeRow);

        const ExpRow = MakeEl('div', 'studio-btn-row');
        for (const [Label, Fmt] of [['Export .GLB', 'glb'], ['Export .OBJ', 'obj'], ['Export .STL', 'stl']])
        {
            const B = MakeEl('button', 'button', Label);
            B.type = 'button';
            B.addEventListener('click', () => this._exportRock2Asset(Fmt));
            ExpRow.appendChild(B);
        }
        StageGrp.Body.appendChild(ExpRow);

        const JsonRow = MakeEl('div', 'studio-btn-row');
        const SaveJsonBtn = MakeEl('button', 'button', 'Save Layer Stack (.JSON)');
        SaveJsonBtn.type = 'button';
        SaveJsonBtn.addEventListener('click', () => this._exportRock2Asset('json'));
        JsonRow.appendChild(SaveJsonBtn);
        StageGrp.Body.appendChild(JsonRow);

        Content.appendChild(StageGrp.Group);
    }

    /*======================================================================================================================================
                                                      MAIN RENDER LOOP & TELEMETRY
    ======================================================================================================================================*/
    _startMainLoop()
    {
        let Frames = 0;
        let LastFpsT = performance.now();
        let LastSimT = performance.now();
        const EnginePill = document.getElementById('engine-pill-text');
        const HudTris = document.getElementById('hud-tris-count');
        const StatMesh = document.getElementById('status-mesh');

        const Tick = Now =>
        {
            LastSimT = Now;

            if (this.workspaceMode === 'rock2')
            {
                const R2Sim = this.rock2?.simulator;
                if (R2Sim && R2Sim.liveSimRunning)
                {
                    const Stepped = R2Sim.tickFrame(this.rock2.stack?.simulationStack || []);
                    if (Stepped)
                    {
                        this.rock2View?.syncSimulatorGpuVolume(R2Sim);
                        this.rock2.qefDirty = true;
                        this._syncRock2WindDebugAndLiveHud();
                        this._syncRock2ToolbarButtons();
                    }
                    else
                    {
                        this._syncRock2ToolbarButtons();
                        this._syncRock2WindDebugAndLiveHud();
                    }
                }
                else if (R2Sim && R2Sim.previewRainCurtain && R2Sim.showRainParticles !== false)
                {
                    const Previewed = R2Sim.tickRainPreviewFrame(
                        this.rock2.compiled,
                        this.rock2.stack?.simulationStack || [],
                        this.rock2.stack
                    );
                    if (Previewed)
                    {
                        this.rock2View?.syncSimulatorGpuVolume(R2Sim);
                    }
                }
                this.rock2View?.render();
            }
            else
            {
                if (this.gpuSim.playing)
                {
                    const Targets = this._simTargetRegions();
                    const Substeps = this.gpuSim.substepsPerFrame || 2;
                    const Budget = Math.max(1, this.gpuSim.maxConcurrentPerFrame || 4);
                    const Count = Math.min(Targets.length, Budget);
                    const Leader = Targets[0] ? this.view3D.getRegionSimEngine(Targets[0].id) : null;
                    let AllComplete = Targets.length > 0;
                    for (let I = 0; I < Count; ++I)
                    {
                        const Idx = (this.gpuSim._rrCursor + I) % Targets.length;
                        const Reg = Targets[Idx];
                        const GpuSim = this._ensureRegionGpuSim(Reg, true, { previewOnly: false });
                        if (!GpuSim) continue;
                        if (!GpuSim.playing) GpuSim.playing = true;
                        if (this.gpuSim.scope === 'simultaneous' && Leader && GpuSim !== Leader)
                        {
                            GpuSim.syncClockFrom(Leader);
                        }
                        const Res = GpuSim.step(Substeps);
                        GpuSim.stepBoulderPhysics(0.016);
                        if (!Res?.seasonalRunCompleted) AllComplete = false;
                    }
                    if (Targets.length > 0) this.gpuSim._rrCursor = (this.gpuSim._rrCursor + Count) % Targets.length;
                    if (AllComplete && Count === Targets.length)
                    {
                        this.gpuSim.playing = false;
                        this.sim.playing = false;
                        this._refreshGpuSimUi();
                        this._simRefreshHud();
                    }
                }
                else
                {
                    // Allow in-flight async PBO telemetry readbacks to complete cleanly after pausing
                    const ActiveReg = this.getActiveRegion();
                    const GpuSim = ActiveReg ? this.view3D.getRegionSimEngine(ActiveReg.id) : null;
                    if (GpuSim && GpuSim._pboPending) GpuSim._pollTelemetryAsync();
                }
                if (this.workspaceMode !== '3d') this.map2D.render();
                if (this.workspaceMode !== '2d') this.view3D.render(this.activeLayerId);
            }

            Frames++;
            if (Now - LastFpsT >= 500)
            {
                const Fps = Math.round((Frames * 1000) / (Now - LastFpsT));
                Frames = 0;
                LastFpsT = Now;

                if (this.workspaceMode === 'rock2')
                {
                    const IsQef = this.rock2View?.renderMode === 'qef-mesh';
                    const S = this.rock2?.qefStats;
                    const C = this.rock2?.compiled;
                    const R2Sim = this.rock2?.simulator;
                    const SimSteps = R2Sim?.stepCount || 0;
                    const Mode = R2Sim?.simPlaybackMode || 'solo';
                    const Solo = R2Sim?.simSoloProcess || 'hydraulic';
                    const ProcLabel = Mode === 'all' ? 'RAIN+WIND' : (Solo === 'hydraulic' ? 'RAIN SIM' : 'WIND SIM');
                    const ProcText = Mode === 'all' ? 'Rain+Wind' : (Solo === 'hydraulic' ? 'Rain Sim' : 'Wind Sim');
                    if (EnginePill) EnginePill.textContent = `${Fps} FPS`;
                    if (StatMesh)
                    {
                        const SimSuffix = SimSteps > 0 ? ` · ${ProcText}: ${SimSteps} steps` : '';
                        StatMesh.textContent = (IsQef && S)
                            ? `Rock 2.0 QEF · ${S.triangles.toLocaleString()} tris${SimSuffix}`
                            : `Rock 2.0 SDF · ${C?.compiledLayers?.length || 0} layers · ${C?.primitives?.length || 0} prims${SimSuffix}`;
                    }
                    if (R2Sim?.liveSimRunning || SimSteps > 0) this._refreshGpuSimUi();
                }
                else
                {
                    const ActiveReg = this.getActiveRegion();
                    const GpuSim = ActiveReg ? this.view3D.getRegionSimEngine(ActiveReg.id) : null;
                    const SimRes = GpuSim ? GpuSim.gridRes : (this.view3D.activeSdfVoxelResolution || ActiveReg?.resolution || 148);
                    const SimSteps = GpuSim?.stepCount || 0;
                    const Is5079 = this.view3D?.renderMode === 'fidelity5079';
                    const Culled = this.view3D?.culledTerrainCount || 0;
                    const Vis = this.view3D?.visibleTerrainCount || 0;
                    const Tris = this.view3D?.totalVisibleTriangles || 0;
                    const ScopeStr = this.gpuSim.scope === 'simultaneous' ? `SIMUL ${this._simTargetRegions().length}` : 'SOLO';
                    if (EnginePill) EnginePill.textContent = `${Fps} FPS`;
                    if (HudTris)
                    {
                        HudTris.textContent = Is5079 ? `${Tris.toLocaleString()} tris` : `0 Meshes`;
                    }
                    if (StatMesh)
                    {
                        const CullStr = Culled > 0 ? ` · ${Culled} culled` : '';
                        const GrassStr = this.view3D?.totalGrassTufts > 0 ? ` · ${this.view3D.totalGrassTufts.toLocaleString()} grass` : '';
                        const StepStr = SimSteps > 0 ? ` · ${SimSteps} st` : '';
                        StatMesh.textContent = `${Is5079 ? '5079 Fidelity GPU' : 'Pure-SDF Raymarch'} · ${SimRes}px · ${Vis} vis${CullStr}${GrassStr}${StepStr} · 0 CPU Erosion`;
                    }
                    if (SimSteps > 0) { this._refreshGpuSimUi(); if (this.inspectorTab === 'sim') this._simRefreshHud(); }
                }
            }
            if (this.view3D?._isSoftwareGl) setTimeout(() => requestAnimationFrame(Tick), 24);
            else requestAnimationFrame(Tick);
        };
        requestAnimationFrame(Tick);
    }
}

window.TerrainStudio = new TerrainWorldStudioApp();

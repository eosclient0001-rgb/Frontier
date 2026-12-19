/*==========================================================================================================================================
                                        DESERT CANYON — ROCK 2.0 QEF BAKE & EROSION WORKER
   Compiles a real Rock Formation 2.0 document, optionally runs real Rock2RealtimeSimulator sparse-SDF wind/rain erosion, extracts a sharp
   QEF Dual Contouring mesh, and transfers typed arrays back to the main thread with zero UI blocking.
==========================================================================================================================================*/

import { compileRock2Stack, bakeRock2StackQefMesh } from '../RockCliff/RockFormationStackEngine.js?v=20261218q';
import { Rock2RealtimeSimulator } from '../RockCliff/RockSimulationStackEngine.js?v=20261218q';
import { buildDesertRock2Document, DESERT_ROCK2_MAP } from './DesertRock2Presets.js?v=20261218q';

// Stateful per-worker LRU cache of compiled stacks & Rock2RealtimeSimulator sparse-SDF sessions so live/incremental
// erosion synced with GpuErosionEngine5079 only steps the newly elapsed (deltaWind, deltaRain) instead of rebuilding from 0!
const SIM_SESSION_CACHE = new Map();
const MAX_SIM_SESSIONS = 10;

function applyTerrainSimParams(doc, simParams)
{
    if (!simParams || !Array.isArray(doc.simulationStack)) return;
    for (const layer of doc.simulationStack)
    {
        const p = layer?.params || layer;
        if (!p || typeof p !== 'object') continue;
        const kind = layer.type || layer.processId || layer.kind || '';
        if (kind.includes('wind'))
        {
            if (Number.isFinite(simParams.windAzimuth)) p.windAzimuth = simParams.windAzimuth;
            if (Number.isFinite(simParams.windSpeed)) p.windSpeed = Math.max(0.25, simParams.windSpeed * 1.15);
            if (Number.isFinite(simParams.windErosionRate)) p.windErosionRate = simParams.windErosionRate;
            if (Number.isFinite(simParams.windAbrasion)) p.windAbrasion = simParams.windAbrasion;
            if (Number.isFinite(simParams.windDeflation)) p.windDeflation = simParams.windDeflation;
            if (Number.isFinite(simParams.windDeposition)) p.windDeposition = simParams.windDeposition;
            if (Number.isFinite(simParams.windTurbulence)) p.windTurbulence = simParams.windTurbulence;
            if (Number.isFinite(simParams.windShiftMode)) p.windShiftMode = simParams.windShiftMode;
            if (Number.isFinite(simParams.windShiftRange)) p.windShiftRange = simParams.windShiftRange;
            if (Number.isFinite(simParams.rockHardness)) p.rockHardness = simParams.rockHardness;
            if (Number.isFinite(simParams.strataStrength)) p.strataStrength = simParams.strataStrength;
        }
        else if (kind.includes('hydraulic') || kind.includes('rain'))
        {
            if (Number.isFinite(simParams.rainIntensity)) p.rainIntensity = Math.max(0.25, simParams.rainIntensity);
            if (Number.isFinite(simParams.erosionStrength)) p.erosionStrength = simParams.erosionStrength;
            if (Number.isFinite(simParams.sedimentCapacity)) p.sedimentCapacity = simParams.sedimentCapacity;
            if (Number.isFinite(simParams.depositionRate)) p.depositionRate = simParams.depositionRate;
            if (Number.isFinite(simParams.evaporation)) p.evaporation = simParams.evaporation;
            if (Number.isFinite(simParams.headwaterFlow)) p.headwaterFlow = simParams.headwaterFlow;
            if (Number.isFinite(simParams.rockHardness)) p.rockHardness = simParams.rockHardness;
        }
    }
}

export function bakeDesertRock2Sync(req)
{
    const {
        presetId,
        seed = 1042,
        weatheringMode = 'basic',
        resolution = null,
        windSteps = 8,
        rainSteps = 4,
        simParams = null,
        resetSession = false
    } = req;
    const spec = DESERT_ROCK2_MAP[presetId] || DESERT_ROCK2_MAP['r2-red-canyon-wall'];
    const res = resolution || spec.defaultRes || 72;
    const targetW = Math.max(0, Math.round(windSteps));
    const targetR = Math.max(0, Math.round(rainSteps));
    const sessionKey = `${spec.id}:${seed}:${weatheringMode}:${res}`;

    let session = !resetSession ? SIM_SESSION_CACHE.get(sessionKey) : null;
    if (session && (targetW < session.windDone || targetR < session.rainDone))
    {
        // Erosion was reset/lowered -> start cleanly from un-eroded stack
        SIM_SESSION_CACHE.delete(sessionKey);
        session = null;
    }

    if (!session)
    {
        const doc = buildDesertRock2Document(spec.id, seed, weatheringMode);
        applyTerrainSimParams(doc, simParams);
        const compiled = compileRock2Stack(doc);
        session = { doc, compiled, simulator: null, windDone: 0, rainDone: 0, lastErodedM3: 0 };
        if (SIM_SESSION_CACHE.size >= MAX_SIM_SESSIONS)
        {
            const oldest = SIM_SESSION_CACHE.keys().next().value;
            SIM_SESSION_CACHE.delete(oldest);
        }
        SIM_SESSION_CACHE.set(sessionKey, session);
    }
    else
    {
        // Refresh LRU order & sync latest GPU terrain wind/rain sliders
        SIM_SESSION_CACHE.delete(sessionKey);
        SIM_SESSION_CACHE.set(sessionKey, session);
        applyTerrainSimParams(session.doc, simParams);
    }

    const { doc, compiled } = session;
    const deltaW = Math.max(0, targetW - session.windDone);
    const deltaR = Math.max(0, targetR - session.rainDone);
    const prevErodedM3 = session.lastErodedM3;

    if ((targetW > 0 || targetR > 0) && doc.simulationStack?.length)
    {
        if (!session.simulator)
        {
            session.simulator = new Rock2RealtimeSimulator({
                resolution: Math.min(58, Math.max(46, res - 4)),
                particleCount: 1000,
                rainParticleCount: 1100,
                particlesPerStep: 135
            });
            session.simulator.initializeFromCompiledStack(compiled, doc.simulationStack, doc);
        }
        if (deltaW > 0)
        {
            session.simulator.startSeason('wind', compiled, doc.simulationStack, doc);
            session.simulator.stepSimulation(deltaW, { processId: 'wind', forceMetrics: false });
            session.windDone = targetW;
        }
        if (deltaR > 0)
        {
            session.simulator.startSeason('hydraulic', compiled, doc.simulationStack, doc);
            session.simulator.stepSimulation(deltaR, { processId: 'hydraulic', forceMetrics: false });
            session.rainDone = targetR;
        }
        if (deltaW > 0 || deltaR > 0)
        {
            session.simulator.pauseSeason('Synced');
        }
    }

    const simulator = session.simulator;
    const { mesh, sdfStats } = bakeRock2StackQefMesh(compiled, {
        resolution: res,
        simulator,
        taubinPasses: 2,
        creaseAngleDeg: 66
    });

    const positions = mesh.positions instanceof Float32Array ? mesh.positions : new Float32Array(mesh.positions);
    const normals = mesh.normals instanceof Float32Array ? mesh.normals : new Float32Array(mesh.normals);
    const rawCol = mesh.albedos || mesh.colors;
    const colors = rawCol instanceof Float32Array ? rawCol : new Float32Array(rawCol);
    const indices = mesh.indices instanceof Uint32Array ? mesh.indices : new Uint32Array(mesh.indices);

    // Compute exact mesh minY so instances embed cleanly without floating
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < positions.length; i += 3)
    {
        const x = positions[i], y = positions[i + 1], z = positions[i + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    if (!Number.isFinite(minY)) { minX = minY = minZ = 0; maxX = maxY = maxZ = 1; }

    const erodedVolumeM3 = simulator?.metrics?.erodedVolumeM3 || 0;
    const shedDeltaM3 = Math.max(0, erodedVolumeM3 - prevErodedM3);
    session.lastErodedM3 = erodedVolumeM3;

    return {
        presetId: spec.id,
        seed,
        positions,
        normals,
        colors,
        indices,
        bounds: { minX, minY, minZ, maxX, maxY, maxZ },
        stats: {
            ...sdfStats,
            windSteps: targetW,
            rainSteps: targetR,
            erodedVolumeM3,
            shedDeltaM3
        }
    };
}

if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined')
{
    self.onmessage = (ev) =>
    {
        const req = ev.data || {};
        try
        {
            const out = bakeDesertRock2Sync(req);
            self.postMessage(
                { jobId: req.jobId, ok: true, result: out },
                [out.positions.buffer, out.normals.buffer, out.colors.buffer, out.indices.buffer]
            );
        }
        catch (err)
        {
            self.postMessage({
                jobId: req.jobId,
                ok: false,
                error: err?.message || String(err)
            });
        }
    };
}

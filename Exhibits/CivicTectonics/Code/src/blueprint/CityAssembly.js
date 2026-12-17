/*============================================================================================================================================
                                                          CITYASSEMBLY.JS
============================================================================================================================================*/
// 🧩 City orchestration: blueprint, exposure probes, every building system, site works and the summary ledger.

import { ComposeCityBlueprint, EvaluateBlastExposure } from "./CityBlueprint.js";
import { CreatePrimitiveLedger } from "./PrimitiveLedger.js";
import { CreateRandomSource, CreateValueField } from "./RandomSource.js";
import { CreateBuildingChronology } from "./ChronologySchedule.js";
import { RaiseStructuralSkeleton } from "./StructuralSkeleton.js";
import { RaiseReinforcement } from "./ReinforcementAtlas.js";
import { RaiseEnvelope } from "./EnvelopeFacade.js";
import { RaiseMepRouting } from "./MepConduitRouting.js";
import { RaiseLobby } from "./LobbyProgram.js";
import { RaiseInterior } from "./InteriorFitout.js";
import { RaiseRoofPlant } from "./RoofPlant.js";
import { RaiseConstructionSite } from "./ConstructionSite.js";
import { RaiseBlastDebris } from "./BlastDebris.js";
import { RaiseSiteSurroundings } from "./SiteSurroundings.js";
import { CountVisible, DEFAULT_SYSTEMS } from "../presentation/PresentationFilter.js";

function PrimitiveCentre(Primitive)
{
    if (Primitive.type === "segment") return [(Primitive.ax + Primitive.bx) / 2, (Primitive.ay + Primitive.by) / 2, (Primitive.az + Primitive.bz) / 2];
    return [Primitive.x, Primitive.y, Primitive.z];
}

function TotalDrawTriangles(Primitive)
{
    if (Primitive.type === "box") return 12;
    if (Primitive.type === "segment") return (Primitive.radialSegments ?? 6) * 4;
    if (Primitive.type === "sphere") return 48;
    return 36;
}

export function GenerateCity(Configuration = {})
{
    const City = ComposeCityBlueprint(Configuration);
    const Ledger = CreatePrimitiveLedger();
    const Noise = CreateValueField(City.seed * 7 + 11);

    Ledger.SetProbes(
        (Primitive) =>
        {
            const [X, Y, Z] = PrimitiveCentre(Primitive);
            return EvaluateBlastExposure(City, X, Y, Z, Primitive.system, Noise);
        },
        (Primitive) =>
        {
            const [X, Y, Z] = PrimitiveCentre(Primitive);
            return 0.96 + 0.09 * Noise.Sample3(X * 0.33, Y * 0.33, Z * 0.33);
        }
    );

    Ledger.SetBuilding(-1, 0, 0, 0);
    RaiseSiteSurroundings(City, Ledger, CreateRandomSource(City.seed * 13 + 3));

    for (const Building of City.buildings)
    {
        Ledger.SetBuilding(Building.id, Building.x, Building.z, Building.yaw, Building.height);
        const Schedule = CreateBuildingChronology(Building.floors);
        const BuildingExposure = EvaluateBlastExposure(City, Building.x, Building.height * 0.55, Building.z, "envelope", Noise);
        const Context = {
            City,
            Building,
            Ledger,
            Schedule,
            Random: CreateRandomSource(Building.seed),
            BuildingExposure
        };
        Building.schedule = Schedule;
        Building.exposure = BuildingExposure;

        RaiseStructuralSkeleton(Context);
        RaiseReinforcement(Context);
        RaiseEnvelope(Context);
        RaiseMepRouting(Context);
        RaiseLobby(Context);
        RaiseInterior(Context);
        RaiseRoofPlant(Context);
        RaiseConstructionSite(Context);
        RaiseBlastDebris(Context);
    }

    const Primitives = Ledger.Primitives;
    const SystemCounts = {};
    const SurfaceCounts = {};
    const BuildingCounts = new Array(City.buildings.length + 1).fill(0);
    let Triangles = 0;
    let MinY = Infinity, MaxY = -Infinity, MinX = Infinity, MaxX = -Infinity, MinZ = Infinity, MaxZ = -Infinity;
    let InvalidCoordinates = 0;

    for (const Primitive of Primitives)
    {
        SystemCounts[Primitive.system] = (SystemCounts[Primitive.system] ?? 0) + 1;
        SurfaceCounts[Primitive.surface] = (SurfaceCounts[Primitive.surface] ?? 0) + 1;
        BuildingCounts[Primitive.building + 1] += 1;
        Triangles += TotalDrawTriangles(Primitive);
        const [X, Y, Z] = PrimitiveCentre(Primitive);
        if (!Number.isFinite(X) || !Number.isFinite(Y) || !Number.isFinite(Z)) { ++InvalidCoordinates; continue; }
        MinX = Math.min(MinX, X); MaxX = Math.max(MaxX, X);
        MinY = Math.min(MinY, Y); MaxY = Math.max(MaxY, Y);
        MinZ = Math.min(MinZ, Z); MaxZ = Math.max(MaxZ, Z);
    }

    const IntactView = { time: 1, damage: 0, systems: DEFAULT_SYSTEMS, isolateFloor: null, onlyBuilding: null, hiddenBuildings: new Set() };
    const RuinedView = { ...IntactView, damage: 1 };

    const Intact = CountVisible(Primitives, IntactView);
    const Ruined = CountVisible(Primitives, RuinedView);
    const ConstructionMid = CountVisible(Primitives, { ...IntactView, time: 0.5 });

    const BuildingSummaries = City.buildings.map((Building) => ({
        id: Building.id,
        floors: Building.floors,
        height: Number(Building.height.toFixed(2)),
        width: Number(Building.width.toFixed(2)),
        depth: Number(Building.depth.toFixed(2)),
        style: Building.style,
        hero: !!Building.hero,
        exposure: Number(Building.exposure.toFixed(3)),
        primitives: BuildingCounts[Building.id + 1],
        visibleAtMidConstruction: CountVisible(
            Primitives.filter(Primitive => Primitive.building === Building.id),
            { ...IntactView, time: 0.5 }
        ).visible
    }));

    const Stats = {
        totalPrimitives: Primitives.length,
        triangles: Triangles,
        systems: SystemCounts,
        surfaces: SurfaceCounts,
        buildings: BuildingSummaries,
        sitePrimitives: BuildingCounts[0],
        intactVisible: Intact.visible,
        ruinedVisible: Ruined.visible,
        midConstructionVisible: ConstructionMid.visible,
        ruinsRemovedFraction: Number((1 - Ruined.visible / Math.max(1, Intact.visible)).toFixed(4)),
        bounds: { minX: MinX, maxX: MaxX, minY: MinY, maxY: MaxY, minZ: MinZ, maxZ: MaxZ },
        invalidCoordinates: InvalidCoordinates,
        generatedAt: new Date().toISOString()
    };

    return {
        city: City,
        primitives: Primitives,
        stats: Stats,
        noise: Noise,
        systems: DEFAULT_SYSTEMS
    };
}

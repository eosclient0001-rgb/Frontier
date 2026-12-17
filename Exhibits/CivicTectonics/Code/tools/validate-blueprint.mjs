/*============================================================================================================================================
                                                        VALIDATE-BLUEPRINT.MJS
============================================================================================================================================*/
// 🧩 Headless acceptance checks for the city blueprint: inventory, coordinates, construction order and blast visibility.

import { GenerateCity } from "../src/blueprint/CityAssembly.js";
import { EvaluatePresentation, DEFAULT_SYSTEMS } from "../src/presentation/PresentationFilter.js";

const SEED = Number(process.env.CT_SEED || 2437);
const GRID = Number(process.env.CT_GRID || 3);
const BLAST = process.env.CT_BLAST || "edge";

const Failures = [];
const Checks = [];

function Assert(Name, Condition, Detail)
{
    Checks.push({ name: Name, passed: !!Condition, detail: Detail });
    if (!Condition) Failures.push(`${Name}: ${Detail}`);
}

function ViewAt(Time, Damage, RevealRebar = false)
{
    return {
        time: Time,
        damage: Damage,
        systems: { ...DEFAULT_SYSTEMS },
        isolateFloor: null,
        hiddenBuildings: new Set(),
        revealRebar: RevealRebar
    };
}

function VisibleCount(Primitives, View)
{
    let Visible = 0;
    for (const Primitive of Primitives)
    {
        if (EvaluatePresentation(Primitive, View)) ++Visible;
    }
    return Visible;
}

function CountBySystem(Primitives)
{
    const Totals = {};
    for (const Primitive of Primitives) Totals[Primitive.system] = (Totals[Primitive.system] || 0) + 1;
    return Totals;
}

function InvalidPrimitives(Primitives)
{
    const Invalid = [];
    for (const Primitive of Primitives)
    {
        const Values = Primitive.type === "segment"
            ? [Primitive.ax, Primitive.ay, Primitive.az, Primitive.bx, Primitive.by, Primitive.bz, Primitive.radius]
            : [Primitive.x, Primitive.y, Primitive.z, Primitive.sx, Primitive.sy, Primitive.sz];
        let Broken = false;
        for (const Value of Values)
        {
            if (Value === undefined || Value === null || !Number.isFinite(Value)) Broken = true;
        }
        if (Broken) Invalid.push(Primitive);
        else if (Math.abs(Primitive.y) > 400 || Math.abs(Values[0]) > 600 || Math.abs(Values[2]) > 600) Invalid.push(Primitive);
        else if (Primitive.type === "box" && (Primitive.sx <= 0 || Primitive.sy <= 0 || Primitive.sz <= 0)) Invalid.push(Primitive);
        else if (Primitive.type === "segment" && Primitive.radius <= 0) Invalid.push(Primitive);
    }
    return Invalid;
}

function HeightBandCounts(Primitives, BuildingId, View)
{
    const Bands = {};
    for (const Primitive of Primitives)
    {
        if (Primitive.building !== BuildingId) continue;
        if (!EvaluatePresentation(Primitive, View)) continue;
        const Band = Math.floor((Primitive.type === "segment" ? (Primitive.ay + Primitive.by) * 0.5 : Primitive.y) / 10);
        Bands[Band] = (Bands[Band] || 0) + 1;
    }
    return Bands;
}

const Started = performance.now();
const Data = GenerateCity({ seed: SEED, gridSpan: GRID, damage: 1, blastPreset: BLAST });
const Generated = performance.now() - Started;
const Primitives = Data.primitives;
const Systems = CountBySystem(Primitives);
const Buildings = Data.city.buildings;

Assert("building inventory", Buildings.length === GRID * GRID, `expected ${GRID * GRID} towers, found ${Buildings.length}`);
Assert("primitive inventory above floor", Primitives.length > 150000, `${Primitives.length} primitives`);
Assert("reinforcement inventory", (Systems.rebar || 0) > 80000, `${Systems.rebar || 0} bars`);
Assert("conduit inventory", (Systems.mep || 0) > 5000, `${Systems.mep || 0} service runs`);
Assert("interior inventory", (Systems.interior || 0) > 8000, `${Systems.interior || 0} fit-out pieces`);

const Invalid = InvalidPrimitives(Primitives);
Assert("finite coordinates and positive extents", Invalid.length === 0, `${Invalid.length} invalid primitives`);

const Bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
for (const Primitive of Primitives)
{
    const [X, Y, Z] = Primitive.type === "segment"
        ? [(Primitive.ax + Primitive.bx) / 2, (Primitive.ay + Primitive.by) / 2, (Primitive.az + Primitive.bz) / 2]
        : [Primitive.x, Primitive.y, Primitive.z];
    Bounds.minX = Math.min(Bounds.minX, X); Bounds.maxX = Math.max(Bounds.maxX, X);
    Bounds.minY = Math.min(Bounds.minY, Y); Bounds.maxY = Math.max(Bounds.maxY, Y);
    Bounds.minZ = Math.min(Bounds.minZ, Z); Bounds.maxZ = Math.max(Bounds.maxZ, Z);
}

const HeightInvariant = Buildings.every(Building => Building.height > 24 && Building.floors >= 8);
Assert("tower height invariant", HeightInvariant, "every tower has at least 8 floors and 24 m of height");

const FootprintInvariant = Buildings.every(Building =>
    Building.columnLines(2).xs.length >= 2 && Building.footprintAt(Building.floors - 1).width > 8);
Assert("structural grid invariant", FootprintInvariant, "column lines and set-back footprint available on every tower");

// 📝 The construction sequence must add floors strictly with time: count the drawn structure at six dates.
const BuildTimes = [0.0, 0.2, 0.35, 0.5, 0.7, 1.0];
const BuildCounts = BuildTimes.map(Time => VisibleCount(Primitives, { ...ViewAt(Time, 0, true), systems: { ...DEFAULT_SYSTEMS, debris: false } }));
const Rising = BuildCounts.every((Count, Index) => Index === 0 || Count > BuildCounts[Index - 1]);
Assert("construction sequence rises", Rising, JSON.stringify(BuildCounts));

const Handover = VisibleCount(Primitives, ViewAt(1, 0, true));
Assert("handover population", Handover > 140000, `${Handover} visible primitives at handover`);

const DamageSteps = [0, 0.35, 0.7, 1.0];
const DamageCounts = DamageSteps.map(Damage => VisibleCount(Primitives, ViewAt(1, Damage, true)));
const Falling = DamageCounts.every((Count, Index) => Index === 0 || Count <= DamageCounts[Index - 1]);
Assert("blast visibility falls", Falling, JSON.stringify(DamageCounts));

const Intact = ViewAt(1, 0);
const Shattered = ViewAt(1, 1);
const IntactExposed = ViewAt(1, 0, true);
const EnvelopeIntact = Primitives.filter(Primitive => Primitive.system === "envelope" && EvaluatePresentation(Primitive, Intact)).length;
const EnvelopeShattered = Primitives.filter(Primitive => Primitive.system === "envelope" && EvaluatePresentation(Primitive, Shattered)).length;
Assert("cladding is shed", EnvelopeShattered < EnvelopeIntact * 0.55, `${EnvelopeIntact} intact vs ${EnvelopeShattered} at full damage`);

const RebarIntact = Primitives.filter(Primitive => Primitive.system === "rebar" && EvaluatePresentation(Primitive, ViewAt(1, 0, false))).length;
const RebarShattered = Primitives.filter(Primitive => Primitive.system === "rebar" && EvaluatePresentation(Primitive, ViewAt(1, 1, true))).length;
Assert("reinforcement is concealed when intact", RebarIntact === 0, `${RebarIntact} embedded bars visible at handover`);
Assert("reinforcement is exposed by damage", RebarShattered > 40000, `${RebarShattered} bars exposed`);

const DebrisIntact = Primitives.filter(Primitive => Primitive.system === "debris" && EvaluatePresentation(Primitive, Intact)).length;
const DebrisShattered = Primitives.filter(Primitive => Primitive.system === "debris" && EvaluatePresentation(Primitive, Shattered)).length;
Assert("debris is damage only", DebrisIntact === 0 && DebrisShattered > 4000, `${DebrisIntact} intact / ${DebrisShattered} ruined`);

const ConstructionIntact = Primitives.filter(Primitive => Primitive.system === "construction" && EvaluatePresentation(Primitive, Intact)).length;
Assert("site equipment is removed at handover", ConstructionIntact === 0, `${ConstructionIntact} live pieces`);

const Schedule = Data.city.hero.schedule;
const Progress = [0.2, 0.44, 0.7, 0.95].map(Time => Schedule.ProgressAt(Time).builtFloors);
const ProgressRising = Progress.every((Count, Index) => Index === 0 || Count >= Progress[Index - 1]);
Assert("floor progress rises", ProgressRising, JSON.stringify(Progress));

const HeroBands = HeightBandCounts(Primitives, Data.city.hero.id, Shattered);
const TopSurvives = (HeroBands[7] || 0) + (HeroBands[8] || 0);
const BaseSurvives = HeroBands[0] || 0;
Assert("ruin is top-down", BaseSurvives > TopSurvives * 4, `base ${BaseSurvives} vs crown ${TopSurvives}`);

const Report = {
    seed: SEED,
    gridSpan: GRID,
    blastPreset: BLAST,
    generatedMilliseconds: Number(Generated.toFixed(1)),
    primitiveCount: Primitives.length,
    systems: Systems,
    buildings: Buildings.map(Building => ({
        id: Building.id,
        style: Building.style,
        floors: Building.floors,
        height: Number(Building.height.toFixed(2)),
        exposure: Number(Building.exposure.toFixed(3))
    })),
    bounds: Bounds,
    constructionVisibility: Object.fromEntries(BuildTimes.map((Time, Index) => [Time, BuildCounts[Index]])),
    damageVisibility: Object.fromEntries(DamageSteps.map((Damage, Index) => [Damage, DamageCounts[Index]])),
    checks: Checks,
    failures: Failures,
    passed: Failures.length === 0
};

console.log(JSON.stringify(Report, null, 2));
if (Failures.length > 0) process.exitCode = 1;

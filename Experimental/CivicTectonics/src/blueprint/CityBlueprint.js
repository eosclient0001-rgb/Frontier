/*============================================================================================================================================
                                                          CITYBLUEPRINT.JS
============================================================================================================================================*/
// 🧩 Municipal grid, lot subdivision and per-tower engineering programme: footprints, cores, levels and blast epicentre.

import { CreateRandomSource, ClampUnit } from "./RandomSource.js";

const FACADE_STYLES = ["curtainGlass", "ribbonStone", "panelGrid", "finnedTower"];

export const FACADE_STYLE_LABELS = {
    curtainGlass: "Curtain glass",
    ribbonStone: "Ribbon stone",
    panelGrid: "Panel grid",
    finnedTower: "Finned glass"
};

const BLOCK_PITCH = 64;
const PAD_SIZE = 50;

function ResolveTowerProgram(Row, Column, Radius, GridSpan, Random)
{
    const Distance = Math.hypot(Row - (GridSpan - 1) / 2, Column - (GridSpan - 1) / 2);
    const Central = Distance < 0.6;
    const Outer = Distance > GridSpan * 0.62;

    const Floors = Central
        ? Random.Integer(24, 30)
        : Outer
            ? Random.Integer(6, 13)
            : Random.Integer(13, 21);

    const Width = Central ? Random.Range(33, 38) : Random.Range(22, 33);
    const Depth = Central ? Random.Range(25, 29) : Random.Range(18, 27);
    const Style = Central ? "finnedTower" : Random.Pick(FACADE_STYLES);
    const Setback = Floors >= 14 ? Random.Integer(1, 2) : (Floors >= 9 ? 1 : 0);

    const Program = {
        width: Width,
        depth: Depth,
        floors: Floors,
        floorHeight: Random.Range(3.8, 4.15),
        lobbyHeight: Central ? Random.Range(6.6, 7.6) : Random.Range(5.4, 6.6),
        style: Style,
        facadeTone: Random.Range(0.82, 1.06),
        accentTone: Random.Range(0.86, 1.08),
        setbackFloors: Setback,
        setbackInset: Setback > 0 ? (Central ? 3.1 : Random.Range(2.2, 3.0)) : 0,
        terraceSide: Random.Pick([-1, 1]),
        coreOffsetX: Random.Range(-1.2, 1.2),
        coreOffsetZ: Random.Range(-0.8, Depth * 0.06),
        roofPlant: Random.Pick(["chillerDeck", "solarArray", "coolingTower"]),
        lobbyFeature: Random.Pick(["stoneCore", "woodSlat", "terrazzoWall"]),
        hero: Central
    };

    if (Radius < 1.2 && GridSpan > 1) Program.hero = true;
    return Program;
}

function ResolveEngineeringGeometry(Building, Random)
{
    const Heights = [];
    for (let Floor = 0; Floor < Building.floors; ++Floor) Heights.push(Floor === 0 ? Building.lobbyHeight : Building.floorHeight);
    const Levels = [0];
    for (let Floor = 0; Floor < Building.floors; ++Floor) Levels.push(Levels[Floor] + Heights[Floor]);

    Building.heights = Heights;
    Building.levels = Levels;
    Building.height = Levels[Building.floors];

    const SetbackStart = Building.floors - Building.setbackFloors;
    Building.setbackStart = SetbackStart;

    Building.footprintAt = (Floor) =>
    {
        const Inset = Floor >= SetbackStart && Building.setbackFloors > 0 ? Building.setbackInset : 0;
        return {
            width: Math.max(8, Building.width - Inset * 2),
            depth: Math.max(8, Building.depth - Inset * 2),
            inset: Inset
        };
    };

    Building.slabFootprintAt = (Level) =>
    {
        if (Level <= 0 || Level >= Building.floors) return Building.footprintAt(Building.floors - 1);
        if (Building.setbackFloors > 0 && Level === SetbackStart) return { width: Building.width, depth: Building.depth, inset: 0 };
        return Building.footprintAt(Level);
    };

    Building.core = {
        x: Building.coreOffsetX,
        z: Building.coreOffsetZ,
        width: Math.min(9.4, Building.width * 0.3),
        depth: Math.min(8.2, Building.depth * 0.34)
    };
    Building.core.left = Building.core.x - Building.core.width / 2;
    Building.core.right = Building.core.x + Building.core.width / 2;
    Building.core.near = Building.core.z - Building.core.depth / 2;
    Building.core.far = Building.core.z + Building.core.depth / 2;

    Building.stairShaft = {
        x: Building.core.x - Building.core.width * 0.24,
        z: Building.core.z + Building.core.depth * 0.16,
        width: Math.min(4.6, Building.core.width * 0.46),
        depth: Math.min(3.4, Building.core.depth * 0.46)
    };
    Building.liftShafts = [
        { x: Building.core.x + Building.core.width * 0.22, z: Building.core.z - Building.core.depth * 0.18, width: 2.25, depth: 2.4 },
        { x: Building.core.x + Building.core.width * 0.22, z: Building.core.z + Building.core.depth * 0.18, width: 2.25, depth: 2.4 }
    ];

    Building.columnLines = (Floor) =>
    {
        const Footprint = Building.footprintAt(Floor);
        const ColumnsX = Math.max(2, Math.round(Footprint.width / 7.4) + 1);
        const ColumnsZ = Math.max(2, Math.round(Footprint.depth / 7.2) + 1);
        const LinesX = [], LinesZ = [];
        for (let Index = 0; Index < ColumnsX; ++Index)
        {
            const Fraction = ColumnsX === 1 ? 0.5 : Index / (ColumnsX - 1);
            LinesX.push(-Footprint.width / 2 + 0.55 + Fraction * (Footprint.width - 1.1));
        }
        for (let Index = 0; Index < ColumnsZ; ++Index)
        {
            const Fraction = ColumnsZ === 1 ? 0.5 : Index / (ColumnsZ - 1);
            LinesZ.push(-Footprint.depth / 2 + 0.55 + Fraction * (Footprint.depth - 1.1));
        }
        return { xs: LinesX, zs: LinesZ, footprint: Footprint };
    };

    Building.columnSizeAt = (Floor) =>
    {
        const Base = Floor <= 1 ? 0.78 : 0.58;
        return Math.max(0.44, Base - Math.min(0.16, Floor * 0.006));
    };

    Building.entranceSide = 1;
    Building.entranceWidth = Math.min(8.4, Building.width * 0.3);
    Building.coreParking = Building.floors >= 8;
    Building.liftCount = Building.floors >= 14 ? 2 : 1;
    Building.liftShafts = Building.liftShafts.slice(0, Building.liftCount);
    Building.random = Random;
    return Building;
}

export function ComposeCityBlueprint(Configuration = {})
{
    const Seed = (Configuration.seed ?? 2437) | 0;
    const GridSpan = Math.max(1, Math.min(4, Configuration.gridSpan ?? 3));
    const Damage = ClampUnit(Configuration.damage ?? 0);
    const BlastPreset = Configuration.blastPreset || "edge";
    const Random = CreateRandomSource(Seed);

    const Buildings = [];
    const Blocks = [];
    const Half = (GridSpan - 1) / 2;

    for (let Row = 0; Row < GridSpan; ++Row)
    {
        for (let Column = 0; Column < GridSpan; ++Column)
        {
            const CentreX = (Column - Half) * BLOCK_PITCH;
            const CentreZ = (Row - Half) * BLOCK_PITCH;
            const Radius = Math.hypot(Row - Half, Column - Half);
            const Program = ResolveTowerProgram(Row, Column, Radius, GridSpan, Random);
            const Yaw = Program.hero ? 0 : Random.Pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
            const Building = {
                id: Buildings.length,
                row: Row,
                column: Column,
                x: CentreX,
                z: CentreZ,
                yaw: Yaw,
                seed: Seed * 31 + Buildings.length * 7919,
                detailTier: Program.hero ? "survey" : (Program.floors > 14 ? "standard" : "distant"),
                ...Program
            };
            ResolveEngineeringGeometry(Building, Random);
            Buildings.push(Building);
            Blocks.push({
                row: Row,
                column: Column,
                x: CentreX,
                z: CentreZ,
                padWidth: PAD_SIZE,
                padDepth: PAD_SIZE,
                buildingId: Building.id
            });
        }
    }

    const Extent = Half * BLOCK_PITCH + PAD_SIZE / 2 + 24;
    const Hero = Buildings.find(Building => Building.hero) || Buildings[0];

    const Epicentre = BlastPreset === "groundZero"
        ? { x: Hero.x + Hero.width * 0.18, z: Hero.z + Hero.depth * 0.12, height: 0 }
        : BlastPreset === "northEast"
            ? { x: Extent * 0.92, z: -Extent * 0.92, height: 42 }
            : { x: Extent * 0.86, z: Extent * 0.34, height: 0 };

    const BlastRadius = Configuration.blastRadius ?? Math.max(140, Extent * 1.78);

    return {
        seed: Seed,
        gridSpan: GridSpan,
        blockPitch: BLOCK_PITCH,
        padSize: PAD_SIZE,
        extent: Extent,
        damage: Damage,
        epicentre: Epicentre,
        blastRadius: BlastRadius,
        blastPreset: BlastPreset,
        buildings: Buildings,
        blocks: Blocks,
        hero: Hero,
        styles: FACADE_STYLES
    };
}

// 📝 Blast exposure combines radial falloff, height amplification and a deterministic masonry/ash field so no two
//    panels fail on the same threshold. Interiors sit behind the envelope and receive a reduced share.
export function EvaluateBlastExposure(City, WorldX, WorldY, WorldZ, System, NoiseField)
{
    const DeltaX = WorldX - City.epicentre.x;
    const DeltaZ = WorldZ - City.epicentre.z;
    const Distance = Math.hypot(DeltaX, DeltaZ);
    const Radial = ClampUnit(1 - Distance / City.blastRadius);
    if (Radial <= 0) return 0;

    const Vertical = ClampUnit(0.5 + 0.66 * (WorldY / 78));
    const Grain = NoiseField.Sample3(WorldX * 0.085, WorldY * 0.05, WorldZ * 0.085);
    const Facing = 0.78 + 0.36 * NoiseField.Sample2(WorldX * 0.03 + 11, WorldZ * 0.03 - 7);
    const Shelter = System === "interior" || System === "mep" ? 0.52 : System === "lobby" ? 0.78 : 1.0;
    return ClampUnit(Math.pow(Radial, 1.45) * 1.75 * Vertical * (0.6 + 0.72 * Grain) * Facing * Shelter);
}

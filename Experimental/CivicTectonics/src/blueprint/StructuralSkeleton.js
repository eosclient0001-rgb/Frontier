/*============================================================================================================================================
                                                          STRUCTURALSKELETON.JS
============================================================================================================================================*/
// 🧩 Pile groups, raft, columns, shear core, beam grid, coffered slabs, stairs and lift shafts for one tower.

const SLAB_THICKNESS = 0.3;

function IsInsideCore(Building, LocalX, LocalZ, Padding = 0)
{
    return LocalX > Building.core.left - Padding && LocalX < Building.core.right + Padding
        && LocalZ > Building.core.near - Padding && LocalZ < Building.core.far + Padding;
}

function InOpening(Building, LocalX, LocalZ, Padding = 0)
{
    for (const Shaft of [...Building.liftShafts, Building.stairShaft])
    {
        if (Math.abs(LocalX - Shaft.x) < Shaft.width / 2 + Padding && Math.abs(LocalZ - Shaft.z) < Shaft.depth / 2 + Padding) return true;
    }
    return false;
}

function InLobbyVoid(Building, LocalX, LocalZ)
{
    const VoidDepth = Building.depth * 0.24;
    return Math.abs(LocalX) < Building.entranceWidth * 0.5 + 1.2 && LocalZ < -Building.depth / 2 + VoidDepth;
}

function EmitPileFoundation(Context)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Footprint = Building.footprintAt(0);
    const Grid = Building.columnLines(0);
    const FoundationWindow = Schedule.foundation;

    for (const X of Grid.xs)
    {
        for (const Z of Grid.zs)
        {
            if (IsInsideCore(Building, X, Z, 0.4)) continue;
            Ledger.Segment("concreteFoundation", [X, -9.5, Z], [X, -0.7, Z], 0.42, {
                system: "structure", floor: 0, stage: "foundation", t0: FoundationWindow[0], t1: FoundationWindow[0] + 0.06,
                reveal: "growY", shade: Random.Range(0.9, 1.02)
            });
            Ledger.Box("concreteFoundation", [X, -0.45, Z], [1.7, 0.9, 1.7], {
                system: "structure", floor: 0, stage: "foundation", t0: FoundationWindow[0] + 0.03, t1: FoundationWindow[0] + 0.09,
                reveal: "pop", shade: Random.Range(0.9, 1.03)
            });
        }
    }

    Ledger.Box("concreteFoundation", [0, -1.05, 0], [Footprint.width + 0.8, 0.55, Footprint.depth + 0.8], {
        system: "structure", floor: 0, stage: "foundation", t0: FoundationWindow[0] + 0.06, t1: FoundationWindow[1], reveal: "pop"
    });
    Ledger.Box("concreteSlab", [0, 0.04, 0], [Footprint.width, 0.18, Footprint.depth], {
        system: "structure", floor: 0, stage: "foundation", t0: FoundationWindow[0] + 0.08, t1: FoundationWindow[1], reveal: "pop"
    });

    for (let X = -Footprint.width / 2 + 3; X < Footprint.width / 2 - 2; X += 6)
    {
        Ledger.Box("concreteFoundation", [X, -0.55, 0], [0.5, 0.75, Footprint.depth - 1.4], {
            system: "structure", floor: 0, stage: "foundation", t0: FoundationWindow[0] + 0.09, t1: FoundationWindow[1], reveal: "growY",
            shade: Random.Range(0.88, 1.0)
        });
    }
}

function EmitColumn(Context, Floor, LocalX, LocalZ, Height, Width)
{
    const { Ledger, Schedule, Random } = Context;
    const Window = Schedule.For(Floor, "concrete");
    const Base = Context.Building.levels[Floor];
    Ledger.Box("concreteColumn", [LocalX, Base + Height / 2, LocalZ], [Width, Height, Width], {
        system: "structure", floor: Floor, stage: "structure", t0: Window[0], t1: Window[1], reveal: "growY",
        shade: Random.Range(0.93, 1.05), fragility: 0.9
    });
}

function EmitBeamGrid(Context, Floor)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Grid = Building.columnLines(Floor);
    const Level = Building.levels[Floor + 1] - SLAB_THICKNESS;
    const Size = Building.columnSizeAt(Floor);
    const Window = Schedule.For(Floor, "concrete");
    const BeamDepth = Floor === Building.setbackStart && Building.setbackFloors > 0 ? 1.25 : 0.62;

    for (const Z of Grid.zs)
    {
        for (let Index = 0; Index < Grid.xs.length - 1; ++Index)
        {
            const Start = Grid.xs[Index] + Size / 2, End = Grid.xs[Index + 1] - Size / 2;
            if (End - Start < 0.4) continue;
            Ledger.Box("concreteSoffit", [(Start + End) / 2, Level - BeamDepth / 2, Z], [End - Start, BeamDepth, 0.36], {
                system: "structure", floor: Floor, stage: "structure", t0: Window[0] + 0.04, t1: Window[1], reveal: "growY",
                shade: Random.Range(0.94, 1.04)
            });
        }
    }
    for (const X of Grid.xs)
    {
        for (let Index = 0; Index < Grid.zs.length - 1; ++Index)
        {
            const Start = Grid.zs[Index] + Size / 2, End = Grid.zs[Index + 1] - Size / 2;
            if (End - Start < 0.4) continue;
            Ledger.Box("concreteSoffit", [X, Level - BeamDepth / 2, (Start + End) / 2], [0.36, BeamDepth, End - Start], {
                system: "structure", floor: Floor, stage: "structure", t0: Window[0] + 0.05, t1: Window[1], reveal: "growY",
                shade: Random.Range(0.94, 1.04)
            });
        }
    }

    const Footprint = Grid.footprint;
    const EdgeZ = Footprint.depth / 2 - 0.24, EdgeX = Footprint.width / 2 - 0.24;
    for (const Side of [-1, 1])
    {
        Ledger.Box("concreteSoffit", [0, Level - 0.3, Side * EdgeZ], [Footprint.width, 0.62, 0.42], {
            system: "structure", floor: Floor, stage: "structure", t0: Window[0] + 0.03, t1: Window[1], reveal: "growY"
        });
        Ledger.Box("concreteSoffit", [Side * EdgeX, Level - 0.3, 0], [0.42, 0.62, Footprint.depth], {
            system: "structure", floor: Floor, stage: "structure", t0: Window[0] + 0.03, t1: Window[1], reveal: "growY"
        });
    }
}

function EmitSlab(Context, LevelIndex)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Footprint = Building.slabFootprintAt(LevelIndex);
    const Elevation = Building.levels[LevelIndex];
    const Floor = Math.min(Building.floors - 1, LevelIndex);
    const Window = LevelIndex >= Building.floors ? Schedule.roof : Schedule.For(Floor, "concrete");
    const CellSize = 4.4;
    const CellsX = Math.max(1, Math.ceil(Footprint.width / CellSize));
    const CellsZ = Math.max(1, Math.ceil(Footprint.depth / CellSize));
    const CellWidth = Footprint.width / CellsX, CellDepth = Footprint.depth / CellsZ;
    const StartX = -Footprint.width / 2, StartZ = -Footprint.depth / 2;
    const IsRoof = LevelIndex >= Building.floors;

    for (let CellX = 0; CellX < CellsX; ++CellX)
    {
        for (let CellZ = 0; CellZ < CellsZ; ++CellZ)
        {
            const CentreX = StartX + CellWidth * (CellX + 0.5);
            const CentreZ = StartZ + CellDepth * (CellZ + 0.5);
            if (InOpening(Building, CentreX, CentreZ, 0.1)) continue;
            if (LevelIndex === 1 && InLobbyVoid(Building, CentreX, CentreZ)) continue;
            Ledger.Box(IsRoof ? "concreteSoffit" : "concreteSlab", [CentreX, Elevation - SLAB_THICKNESS / 2, CentreZ], [CellWidth - 0.04, SLAB_THICKNESS, CellDepth - 0.04], {
                system: "structure", floor: Floor, stage: IsRoof ? "roof" : "structure",
                t0: Window[0] + Random.Range(0, 0.03), t1: Window[1], reveal: "pop", shade: Random.Range(0.94, 1.05)
            });
        }
    }

    if (IsRoof)
    {
        Ledger.Box("concreteFoundation", [0, Elevation + 0.05, 0], [Footprint.width - 0.3, 0.1, Footprint.depth - 0.3], {
            system: "roof", floor: Floor, stage: "roof", t0: Window[1] - 0.03, t1: Window[1] + 0.02, reveal: "pop"
        });
    }
}

function EmitCoreShearWalls(Context, Floor)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Core = Building.core;
    const Base = Building.levels[Floor], Top = Building.levels[Floor + 1];
    const Height = Top - Base;
    const Window = Schedule.For(Floor, "core");
    const DoorGap = Floor === 0 ? 3.2 : 1.5;
    const Thickness = 0.34;

    const EmitWall = (X, Z, Width, Depth, SegmentIndex) =>
    {
        Ledger.Box("concreteWall", [X, Base + Height / 2, Z], [Width, Height, Depth], {
            system: "structure", floor: Floor, stage: "core", t0: Window[0], t1: Window[1], reveal: "growY",
            shade: Random.Range(0.92, 1.03), fragility: 0.93
        });
    };

    const NearGapCenter = Building.stairShaft.x;
    const NearLeftEnd = NearGapCenter - DoorGap / 2;
    const NearRightStart = NearGapCenter + DoorGap / 2;
    EmitWall((Core.left + NearLeftEnd) / 2, Core.near, NearLeftEnd - Core.left, Thickness);
    EmitWall((NearRightStart + Core.right) / 2, Core.near, Core.right - NearRightStart, Thickness);
    EmitWall((Core.left + Core.right) / 2, Core.far, Core.width, Thickness);

    const SideGap = Floor === 0 ? 2.6 : 1.3;
    const SideGapCenter = Core.z + Core.depth * 0.1;
    EmitWall(Core.left, (Core.near + SideGapCenter - SideGap / 2) / 2, Thickness, SideGapCenter - SideGap / 2 - Core.near);
    EmitWall(Core.left, (SideGapCenter + SideGap / 2 + Core.far) / 2, Thickness, Core.far - SideGapCenter - SideGap / 2);
    EmitWall(Core.right, (Core.near + SideGapCenter - SideGap / 2) / 2, Thickness, SideGapCenter - SideGap / 2 - Core.near);
    EmitWall(Core.right, (SideGapCenter + SideGap / 2 + Core.far) / 2, Thickness, Core.far - SideGapCenter - SideGap / 2);

    for (const Shaft of Building.liftShafts)
    {
        const ShaftWindow = Schedule.For(Floor, "core");
        for (const Side of [-1, 1])
        {
            Ledger.Box("concreteWall", [Shaft.x + Side * Shaft.width / 2, Base + Height / 2, Shaft.z], [0.16, Height, Shaft.depth], {
                system: "structure", floor: Floor, stage: "core", t0: ShaftWindow[0], t1: ShaftWindow[1], reveal: "growY"
            });
            Ledger.Box("concreteWall", [Shaft.x, Base + Height / 2, Shaft.z + Side * Shaft.depth / 2], [Shaft.width, Height, 0.16], {
                system: "structure", floor: Floor, stage: "core", t0: ShaftWindow[0], t1: ShaftWindow[1], reveal: "growY"
            });
        }
    }
}

function EmitStairFlights(Context, Floor)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Shaft = Building.stairShaft;
    const Base = Building.levels[Floor], Top = Building.levels[Floor + 1];
    const Rise = (Top - Base) / 2;
    const Treads = 9;
    const Window = Schedule.For(Floor, "core");
    const StairWidth = Math.min(1.5, Shaft.width / 2 - 0.2);

    for (const Direction of [-1, 1])
    {
        const StartZ = Shaft.z + Direction * (Shaft.depth / 2 - 0.35);
        const FlightCentreX = Shaft.x + Direction * (StairWidth / 2 + 0.05);
        for (let Tread = 0; Tread < Treads; ++Tread)
        {
            const Fraction = (Tread + 0.5) / Treads;
            const StepZ = StartZ - Direction * Fraction * (Shaft.depth - 0.9);
            const StepY = Base + Fraction * Rise;
            Ledger.Box("concreteSoffit", [FlightCentreX, StepY, StepZ], [StairWidth, 0.18, 0.3], {
                system: "structure", floor: Floor, stage: "core", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop",
                shade: Random.Range(0.94, 1.04)
            });
        }
        Ledger.Box("concreteSoffit", [FlightCentreX, Base + Rise + 0.09, Shaft.z + Direction * 0.3], [StairWidth, 0.18, 1.1], {
            system: "structure", floor: Floor, stage: "core", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
        });
    }

    for (const Side of [-1, 1])
    {
        const RailX = Shaft.x + Side * (Shaft.width / 2 - 0.18);
        Ledger.Segment("darkMetal", [RailX, Base + 1.0, Shaft.nearZ ?? (Shaft.z - Shaft.depth / 2 + 0.2)], [RailX, Base + Rise + 1.0, Shaft.z - 0.1], 0.035, {
            system: "interior", floor: Floor, stage: "core", t0: Window[0] + 0.05, t1: Window[1], reveal: "growY"
        });
    }
}

function EmitLiftAssembly(Context, Floor)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Base = Building.levels[Floor], Top = Building.levels[Floor + 1];
    const Window = Schedule.For(Floor, "core");

    for (let Index = 0; Index < Building.liftShafts.length; ++Index)
    {
        const Shaft = Building.liftShafts[Index];
        for (const Side of [-1, 1])
        {
            Ledger.Segment("darkMetal", [Shaft.x + Side * (Shaft.width / 2 - 0.12), Base, Shaft.z + Side * (Shaft.depth / 2 - 0.12)], [Shaft.x + Side * (Shaft.width / 2 - 0.12), Top, Shaft.z + Side * (Shaft.depth / 2 - 0.12)], 0.05, {
                system: "mep", floor: Floor, stage: "core", t0: Window[0] + 0.03, t1: Window[1], reveal: "growY"
            });
        }

        if (Floor === 0 || (Floor + Index) % 5 === 0)
        {
            const CabY = Base + 1.25;
            Ledger.Box("darkMetal", [Shaft.x, CabY, Shaft.z], [Shaft.width - 0.28, 2.25, Shaft.depth - 0.28], {
                system: "mep", floor: Floor, stage: "core", t0: Window[0] + 0.06, t1: Window[1], reveal: "pop", shade: Random.Range(0.9, 1.1)
            });
            Ledger.Box("lightCool", [Shaft.x, CabY + 0.95, Shaft.z], [Shaft.width - 0.7, 0.06, Shaft.depth - 0.7], {
                system: "mep", floor: Floor, stage: "core", t0: Window[0] + 0.06, t1: Window[1], reveal: "pop"
            });
        }

        const DoorY = Base + 1.15;
        const DoorFaceZ = Shaft.z - Shaft.depth / 2 - 0.02;
        for (const Side of [-1, 1])
        {
            Ledger.Box("mullionLight", [Shaft.x + Side * Shaft.width * 0.24, DoorY, DoorFaceZ], [Shaft.width * 0.44, 2.3, 0.08], {
                system: "mep", floor: Floor, stage: "core", t0: Window[0] + 0.05, t1: Window[1], reveal: "pop"
            });
        }
        if (Floor === 0)
        {
            Ledger.Box("lightCool", [Shaft.x, DoorY + 1.32, DoorFaceZ], [1.4, 0.16, 0.05], {
                system: "mep", floor: Floor, stage: "core", t0: Window[0] + 0.06, t1: Window[1], reveal: "pop"
            });
        }
    }
}

export function RaiseStructuralSkeleton(Context)
{
    const { Building, Ledger, Schedule, Random } = Context;

    EmitPileFoundation(Context);

    for (let Floor = 0; Floor < Building.floors; ++Floor)
    {
        const Footprint = Building.footprintAt(Floor);
        const Start = Building.levels[Floor];
        const Top = Building.levels[Floor + 1];
        const Height = Top - Start;
        const Size = Building.columnSizeAt(Floor);
        const Grid = Building.columnLines(Floor);

        for (const X of Grid.xs)
        {
            for (const Z of Grid.zs)
            {
                if (IsInsideCore(Building, X, Z, Size + 0.2)) continue;
                EmitColumn(Context, Floor, X, Z, Height - SLAB_THICKNESS, Size);
            }
        }

        EmitCoreShearWalls(Context, Floor);
        EmitBeamGrid(Context, Floor);
        if (Building.detailTier !== "distant" || Floor % 2 === 0) EmitStairFlights(Context, Floor);
        EmitLiftAssembly(Context, Floor);

        if (Context.Building.detailTier === "survey" && Floor === 0)
        {
            for (const Side of [-1, 1])
            {
                Ledger.Box("concreteWall", [Side * (Footprint.width / 2 - 0.18), Building.lobbyHeight / 2, 0], [0.36, Building.lobbyHeight, Footprint.depth - 1.6], {
                    system: "structure", floor: 0, stage: "core", t0: Schedule.For(0, "core")[0], t1: Schedule.For(0, "core")[1], reveal: "growY"
                });
            }
        }
    }

    for (let Level = 1; Level <= Building.floors; ++Level) EmitSlab(Context, Level);

    const RoofFootprint = Building.footprintAt(Building.floors - 1);
    const RoofElevation = Building.height;
    const ParapetWindow = Schedule.roof;
    for (const Side of [-1, 1])
    {
        Ledger.Box("concreteWall", [0, RoofElevation + 0.58, Side * (RoofFootprint.depth / 2 - 0.18)], [RoofFootprint.width, 1.16, 0.32], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: ParapetWindow[0], t1: ParapetWindow[1], reveal: "growY"
        });
        Ledger.Box("concreteWall", [Side * (RoofFootprint.width / 2 - 0.18), RoofElevation + 0.58, 0], [0.32, 1.16, RoofFootprint.depth], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: ParapetWindow[0], t1: ParapetWindow[1], reveal: "growY"
        });
        Ledger.Box("stoneBand", [0, RoofElevation + 1.18, Side * (RoofFootprint.depth / 2 - 0.18)], [RoofFootprint.width + 0.12, 0.1, 0.44], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: ParapetWindow[1] - 0.01, t1: ParapetWindow[1] + 0.02, reveal: "pop"
        });
        Ledger.Box("stoneBand", [Side * (RoofFootprint.width / 2 - 0.18), RoofElevation + 1.18, 0], [0.44, 0.1, RoofFootprint.depth + 0.12], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: ParapetWindow[1] - 0.01, t1: ParapetWindow[1] + 0.02, reveal: "pop"
        });
    }

    if (Building.setbackFloors > 0)
    {
        const TerraceLevel = Building.levels[Building.setbackStart];
        const TerraceFootprint = Building.footprintAt(Building.setbackStart - 1 < 0 ? 0 : Building.setbackStart - 1);
        const Window = Schedule.terrace;
        for (const Side of [-1, 1])
        {
            Ledger.Box("pedestrianDeck", [0, TerraceLevel + 0.06, Side * (TerraceFootprint.depth / 2 - 0.9)], [TerraceFootprint.width - 1.2, 0.1, 1.7], {
                system: "roof", floor: Building.setbackStart, stage: "terrace", t0: Window[0], t1: Window[1], reveal: "pop"
            });
            Ledger.Box("pedestrianDeck", [Side * (TerraceFootprint.width / 2 - 0.9), TerraceLevel + 0.06, 0], [1.7, 0.1, TerraceFootprint.depth - 1.2], {
                system: "roof", floor: Building.setbackStart, stage: "terrace", t0: Window[0], t1: Window[1], reveal: "pop"
            });
        }
        for (const Side of [-1, 1])
        {
            Ledger.Box("concreteSoffit", [0, TerraceLevel - 0.5, Side * (TerraceFootprint.depth / 2 - 0.22)], [TerraceFootprint.width, 0.9, 0.4], {
                system: "structure", floor: Building.setbackStart, stage: "concrete", t0: Schedule.For(Building.setbackStart, "concrete")[0], t1: Schedule.For(Building.setbackStart, "concrete")[1], reveal: "growY"
            });
        }
        Ledger.Box("concreteSoffit", [0, TerraceLevel - 0.5, 0], [TerraceFootprint.width * 0.42, 0.9, 0.5], {
            system: "structure", floor: Building.setbackStart, stage: "concrete", t0: Schedule.For(Building.setbackStart, "concrete")[0], t1: Schedule.For(Building.setbackStart, "concrete")[1], reveal: "growY"
        });
    }

    return { slabThickness: SLAB_THICKNESS };
}

export { SLAB_THICKNESS };

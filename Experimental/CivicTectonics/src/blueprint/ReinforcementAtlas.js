/*============================================================================================================================================
                                                          REINFORCEMENTATLAS.JS
============================================================================================================================================*/
// 🧩 Column cages, beam stirrups, slab mats, core curtains and pre-bent blast-exposed bars.

import { ClampUnit } from "./RandomSource.js";

const BAR_RADIUS = 0.014;
const TIE_RADIUS = 0.009;
const MESH_RADIUS = 0.011;
const COVER = 0.055;

function InOpening(Building, LocalX, LocalZ, Padding = 0)
{
    for (const Shaft of [...Building.liftShafts, Building.stairShaft])
    {
        if (Math.abs(LocalX - Shaft.x) < Shaft.width / 2 + Padding && Math.abs(LocalZ - Shaft.z) < Shaft.depth / 2 + Padding) return true;
    }
    return false;
}

function EmitColumnCage(Context, Floor, LocalX, LocalZ, Radius, Height)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Base = Building.levels[Floor];
    const Window = Schedule.For(Floor, "rebar");
    const Half = Radius / 2 - COVER;
    const Detail = Building.detailTier;
    const Bars = Detail === "survey"
        ? [[-Half, -Half], [Half, -Half], [-Half, Half], [Half, Half], [0, -Half], [0, Half], [-Half, 0], [Half, 0]]
        : [[-Half, -Half], [Half, -Half], [-Half, Half], [Half, Half]];

    for (const [OffsetX, OffsetZ] of Bars)
    {
        const Splice = Random.Range(0.25, 0.8);
        Ledger.Segment("rebar", [LocalX + OffsetX, Base + 0.05, LocalZ + OffsetZ], [LocalX + OffsetX, Base + Height * Splice, LocalZ + OffsetZ], BAR_RADIUS, {
            system: "rebar", floor: Floor, stage: "rebar", t0: Window[0], t1: Window[1] * 0.6, reveal: "growY",
            shade: Random.Range(0.82, 1.05), fragility: Infinity
        });
        Ledger.Segment("rebarBright", [LocalX + OffsetX, Base + Height * Splice - 0.55, LocalZ + OffsetZ], [LocalX + OffsetX, Base + Height - 0.05, LocalZ + OffsetZ], BAR_RADIUS, {
            system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.01, t1: Window[1], reveal: "growY",
            shade: Random.Range(0.82, 1.05), fragility: Infinity
        });
    }

    if (Detail !== "survey" || Floor % 2 !== 0) return;
    const Spacing = 0.72;
    const HoopY = Half + 0.02;
    for (let Elevation = 0.34; Elevation < Height - 0.2; Elevation += Spacing)
    {
        const Y = Base + Elevation;
        Ledger.Segment("rebar", [LocalX - HoopY, Y, LocalZ - HoopY], [LocalX + HoopY, Y, LocalZ - HoopY], TIE_RADIUS, {
            system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", fragility: Infinity
        });
        Ledger.Segment("rebar", [LocalX + HoopY, Y, LocalZ - HoopY], [LocalX + HoopY, Y, LocalZ + HoopY], TIE_RADIUS, {
            system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", fragility: Infinity
        });
        Ledger.Segment("rebar", [LocalX + HoopY, Y, LocalZ + HoopY], [LocalX - HoopY, Y, LocalZ + HoopY], TIE_RADIUS, {
            system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", fragility: Infinity
        });
        Ledger.Segment("rebar", [LocalX - HoopY, Y, LocalZ + HoopY], [LocalX - HoopY, Y, LocalZ - HoopY], TIE_RADIUS, {
            system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", fragility: Infinity
        });
    }
}

function EmitBeamCage(Context, Floor)
{
    const { Building, Ledger, Schedule, Random } = Context;
    if (Building.detailTier !== "survey" || Floor % 3 !== 0) return;
    const Grid = Building.columnLines(Floor);
    const Elevation = Building.levels[Floor + 1] - 0.3 - 0.62 / 2;
    const Window = Schedule.For(Floor, "rebar");
    const LongRadius = 0.012, StirrupRadius = 0.007;
    const Size = Building.columnSizeAt(Floor);

    const EmitRun = (StartX, StartZ, EndX, EndZ, AlongX) =>
    {
        const Length = Math.hypot(EndX - StartX, EndZ - StartZ);
        if (Length < 0.8) return;
        for (const Lateral of [-0.12, 0.12])
        {
            for (const Vertical of [-0.18, 0.18])
            {
                const OffsetX = AlongX ? 0 : Lateral, OffsetZ = AlongX ? Lateral : 0;
                Ledger.Segment("rebar", [StartX + OffsetX, Elevation + Vertical, StartZ + OffsetZ], [EndX + OffsetX, Elevation + Vertical, EndZ + OffsetZ], LongRadius, {
                    system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.03, t1: Window[1], reveal: "growY", fragility: Infinity
                });
            }
        }
        const Stirrups = Math.max(2, Math.floor(Length / 1.15));
        for (let Index = 0; Index <= Stirrups; ++Index)
        {
            const Fraction = Index / Stirrups;
            const X = StartX + (EndX - StartX) * Fraction;
            const Z = StartZ + (EndZ - StartZ) * Fraction;
            if (AlongX)
            {
                Ledger.Segment("rebar", [X, Elevation - 0.22, Z - 0.14], [X, Elevation + 0.22, Z - 0.14], StirrupRadius, { system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", fragility: Infinity });
                Ledger.Segment("rebar", [X, Elevation + 0.22, Z - 0.14], [X, Elevation + 0.22, Z + 0.14], StirrupRadius, { system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", fragility: Infinity });
                Ledger.Segment("rebar", [X, Elevation + 0.22, Z + 0.14], [X, Elevation - 0.22, Z + 0.14], StirrupRadius, { system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", fragility: Infinity });
                Ledger.Segment("rebar", [X, Elevation - 0.22, Z + 0.14], [X, Elevation - 0.22, Z - 0.14], StirrupRadius, { system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", fragility: Infinity });
            }
            else
            {
                Ledger.Segment("rebar", [X - 0.14, Elevation - 0.22, Z], [X - 0.14, Elevation + 0.22, Z], StirrupRadius, { system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", fragility: Infinity });
                Ledger.Segment("rebar", [X - 0.14, Elevation + 0.22, Z], [X + 0.14, Elevation + 0.22, Z], StirrupRadius, { system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", fragility: Infinity });
                Ledger.Segment("rebar", [X + 0.14, Elevation + 0.22, Z], [X + 0.14, Elevation - 0.22, Z], StirrupRadius, { system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", fragility: Infinity });
                Ledger.Segment("rebar", [X + 0.14, Elevation - 0.22, Z], [X - 0.14, Elevation - 0.22, Z], StirrupRadius, { system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", fragility: Infinity });
            }
        }
    };

    for (const Z of Grid.zs)
    {
        for (let Index = 0; Index < Grid.xs.length - 1; ++Index)
        {
            EmitRun(Grid.xs[Index] + Size / 2, Z, Grid.xs[Index + 1] - Size / 2, Z, true);
        }
    }
    for (const X of Grid.xs)
    {
        for (let Index = 0; Index < Grid.zs.length - 1; ++Index)
        {
            EmitRun(X, Grid.zs[Index] + Size / 2, X, Grid.zs[Index + 1] - Size / 2, false);
        }
    }
}

function EmitSlabMesh(Context, LevelIndex)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Showcase = Building.detailTier === "survey"
        ? (LevelIndex === 1 || LevelIndex % 4 === 0)
        : Building.detailTier === "standard"
            ? (LevelIndex === 1 || LevelIndex === Math.max(2, Math.floor(Building.floors / 2)))
            : false;
    if (!Showcase) return;
    const Footprint = Building.slabFootprintAt(LevelIndex);
    const Floor = Math.min(Building.floors - 1, LevelIndex);
    const Elevation = Building.levels[LevelIndex] - 0.3 + COVER + 0.02;
    const Window = Schedule.For(Floor, "rebar");
    const Spacing = Building.detailTier === "survey" ? 0.92 : 1.55;
    const CellSize = 4.4;
    const CellsX = Math.max(1, Math.ceil(Footprint.width / CellSize));
    const CellsZ = Math.max(1, Math.ceil(Footprint.depth / CellSize));
    const CellWidth = Footprint.width / CellsX, CellDepth = Footprint.depth / CellsZ;
    const StartX = -Footprint.width / 2, StartZ = -Footprint.depth / 2;
    const Reveal = Window[0] + 0.04;

    for (let CellX = 0; CellX < CellsX; ++CellX)
    {
        for (let CellZ = 0; CellZ < CellsZ; ++CellZ)
        {
            const CentreX = StartX + CellWidth * (CellX + 0.5);
            const CentreZ = StartZ + CellDepth * (CellZ + 0.5);
            if (InOpening(Building, CentreX, CentreZ, 0)) continue;
            if (LevelIndex === 1 && Math.abs(CentreX) < Building.entranceWidth * 0.5 + 1.2 && CentreZ < -Footprint.depth / 2 + Building.depth * 0.24) continue;

            const Left = StartX + CellWidth * CellX + 0.05;
            const Right = Left + CellWidth - 0.1;
            const Near = StartZ + CellDepth * CellZ + 0.05;
            const Far = Near + CellDepth - 0.1;

            for (let Offset = Spacing * 0.5; Offset < CellDepth; Offset += Spacing)
            {
                Ledger.Segment("rebar", [Left, Elevation, Near + Offset], [Right, Elevation, Near + Offset], MESH_RADIUS, {
                    system: "rebar", floor: Floor, stage: "rebar", t0: Reveal, t1: Window[1], reveal: "pop",
                    shade: Random.Range(0.78, 1.02), fragility: Infinity
                });
            }
            for (let Offset = Spacing * 0.5; Offset < CellWidth; Offset += Spacing)
            {
                Ledger.Segment("rebar", [Left + Offset, Elevation + 0.026, Near], [Left + Offset, Elevation + 0.026, Far], MESH_RADIUS, {
                    system: "rebar", floor: Floor, stage: "rebar", t0: Reveal, t1: Window[1], reveal: "pop",
                    shade: Random.Range(0.78, 1.02), fragility: Infinity
                });
            }
        }
    }

    if (LevelIndex <= 1) return;
    const EdgeBars = [
        { Start: [-Footprint.width / 2, -Footprint.depth / 2], End: [Footprint.width / 2, -Footprint.depth / 2] },
        { Start: [Footprint.width / 2, -Footprint.depth / 2], End: [Footprint.width / 2, Footprint.depth / 2] },
        { Start: [Footprint.width / 2, Footprint.depth / 2], End: [-Footprint.width / 2, Footprint.depth / 2] },
        { Start: [-Footprint.width / 2, Footprint.depth / 2], End: [-Footprint.width / 2, -Footprint.depth / 2] }
    ];
    for (const Edge of EdgeBars)
    {
        Ledger.Segment("rebar", [Edge.Start[0], Elevation + 0.05, Edge.Start[1]], [Edge.End[0], Elevation + 0.05, Edge.End[1]], 0.013, {
            system: "rebar", floor: Floor, stage: "rebar", t0: Reveal, t1: Window[1], reveal: "growY", fragility: Infinity
        });
    }
}

function EmitCoreCurtains(Context, Floor)
{
    const { Building, Ledger, Schedule, Random } = Context;
    if (Building.detailTier !== "survey") return;
    const Core = Building.core;
    const Base = Building.levels[Floor], Top = Building.levels[Floor + 1];
    const Window = Schedule.For(Floor, "rebar");
    const VerticalSpacing = 0.58;

    const EmitRun = (StartX, StartZ, EndX, EndZ) =>
    {
        const Length = Math.hypot(EndX - StartX, EndZ - StartZ);
        const Count = Math.max(1, Math.floor(Length / VerticalSpacing));
        for (let Index = 0; Index < Count; ++Index)
        {
            const Fraction = (Index + 0.5) / Count;
            const X = StartX + (EndX - StartX) * Fraction;
            const Z = StartZ + (EndZ - StartZ) * Fraction;
            Ledger.Segment("rebar", [X, Base + 0.05, Z], [X, Top - 0.05, Z], 0.012, {
                system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.02, t1: Window[1] * 0.7, reveal: "growY",
                shade: Random.Range(0.8, 1.02), fragility: Infinity
            });
        }
        const Horizontals = Math.max(2, Math.floor((Top - Base) / 0.36));
        for (let Index = 0; Index <= Horizontals; Index += 2)
        {
            const Y = Base + 0.1 + (Top - Base - 0.2) * (Index / Horizontals);
            Ledger.Segment("rebar", [StartX, Y, StartZ], [EndX, Y, EndZ], 0.01, {
                system: "rebar", floor: Floor, stage: "rebar", t0: Window[0] + 0.04, t1: Window[1], reveal: "growY", fragility: Infinity
            });
        }
    };

    EmitRun(Core.left + 0.08, Core.near, Core.right - 0.08, Core.near);
    EmitRun(Core.left + 0.08, Core.far, Core.right - 0.08, Core.far);
    EmitRun(Core.left, Core.near + 0.08, Core.left, Core.far - 0.08);
    EmitRun(Core.right, Core.near + 0.08, Core.right, Core.far - 0.08);
}

// 📝 Blast-exposed bars are pre-bent outward past the spalled edge; they only enter the presentation once damage
//    passes their threshold, so the intact city stays clean.
function EmitBlastExposureBars(Context, BuildingExposure)
{
    if (BuildingExposure < 0.08) return;
    const { Building, Ledger, Schedule, Random } = Context;

    for (let Level = 1; Level < Building.floors; ++Level)
    {
        const Footprint = Building.slabFootprintAt(Level);
        const Elevation = Building.levels[Level] - 0.24;
        const Window = Schedule.For(Math.min(Building.floors - 1, Level), "rebar");
        const DamageAt = 0.2 + Random.Range(0, 0.18) / Math.max(0.25, BuildingExposure);
        const Sides = [
            { Axis: "x", Fixed: -Footprint.depth / 2, Sign: -1, Length: Footprint.width, Start: -Footprint.width / 2 },
            { Axis: "x", Fixed: Footprint.depth / 2, Sign: 1, Length: Footprint.width, Start: -Footprint.width / 2 },
            { Axis: "z", Fixed: -Footprint.width / 2, Sign: -1, Length: Footprint.depth, Start: -Footprint.depth / 2 },
            { Axis: "z", Fixed: Footprint.width / 2, Sign: 1, Length: Footprint.depth, Start: -Footprint.depth / 2 }
        ];
        const BarsPerSide = Building.detailTier === "distant" ? 4 : 7;

        for (const Side of Sides)
        {
            for (let Index = 0; Index < BarsPerSide; ++Index)
            {
                if (Random.Chance(0.32)) continue;
                const Along = Side.Start + Side.Length * ((Index + Random.Range(0.18, 0.82)) / BarsPerSide);
                const Reach = Random.Range(0.35, 1.5);
                const Drop = Random.Range(0.25, 1.65);
                const StartX = Side.Axis === "x" ? Along : Side.Fixed + Side.Sign * 0.12;
                const StartZ = Side.Axis === "z" ? Along : Side.Fixed + Side.Sign * 0.12;
                const MidX = Side.Axis === "x" ? Along + Random.Signed(0.1) : Side.Fixed + Side.Sign * Reach * 0.7;
                const MidZ = Side.Axis === "z" ? Along + Random.Signed(0.1) : Side.Fixed + Side.Sign * Reach * 0.7;
                const EndX = Side.Axis === "x" ? MidX : Side.Fixed + Side.Sign * Reach;
                const EndZ = Side.Axis === "z" ? MidZ : Side.Fixed + Side.Sign * Reach;
                const Threshold = DamageAt + Random.Range(0, 0.1);

                Ledger.Segment("rebar", [StartX, Elevation, StartZ], [MidX, Elevation, MidZ], 0.012, {
                    system: "debris", floor: Level, stage: "rebar", t0: Window[0], t1: Window[1], reveal: "static",
                    damageOnly: true, damageAt: Threshold, fragility: Infinity, shade: Random.Range(0.72, 1.04)
                });
                Ledger.Segment("rebar", [MidX, Elevation, MidZ], [EndX, Elevation - Drop, EndZ], 0.012, {
                    system: "debris", floor: Level, stage: "rebar", t0: Window[0], t1: Window[1], reveal: "static",
                    damageOnly: true, damageAt: Threshold, fragility: Infinity, shade: Random.Range(0.72, 1.04)
                });
                if (Random.Chance(0.4))
                {
                    Ledger.Segment("rebar", [EndX, Elevation - Drop, EndZ], [EndX - Side.Sign * 0.22, Elevation - Drop - 0.22, EndZ], 0.012, {
                        system: "debris", floor: Level, stage: "rebar", t0: Window[0], t1: Window[1], reveal: "static",
                        damageOnly: true, damageAt: Threshold, fragility: Infinity
                    });
                }
            }
        }
    }

    for (let Floor = 0; Floor < Building.floors; ++Floor)
    {
        if (Random.Chance(0.6)) continue;
        const Grid = Building.columnLines(Floor);
        const Base = Building.levels[Floor];
        const Height = Building.heights[Floor];
        for (const X of Grid.xs)
        {
            for (const Z of Grid.zs)
            {
                if (Random.Chance(0.72)) continue;
                const Threshold = 0.42 + Random.Range(0, 0.2);
                const Half = 0.16;
                for (let Bar = 0; Bar < 4; ++Bar)
                {
                    const OffsetX = Bar % 2 === 0 ? -Half : Half;
                    const OffsetZ = Bar < 2 ? -Half : Half;
                    Ledger.Segment("rebar", [X + OffsetX, Base + 0.3, Z + OffsetZ], [X + OffsetX, Base + Height * Random.Range(0.45, 0.95), Z + OffsetZ], 0.013, {
                        system: "debris", floor: Floor, stage: "rebar", t0: Schedule.For(Floor, "rebar")[0], t1: Schedule.For(Floor, "rebar")[1], reveal: "static",
                        damageOnly: true, damageAt: Threshold, fragility: Infinity, shade: Random.Range(0.7, 1.02)
                    });
                }
            }
        }
    }
}

export function RaiseReinforcement(Context)
{
    const { Building, Ledger, Schedule, Random, BuildingExposure } = Context;
    const Detail = Building.detailTier;

    for (let Floor = 0; Floor < Building.floors; ++Floor)
    {
        const Grid = Building.columnLines(Floor);
        const Size = Building.columnSizeAt(Floor);
        const Height = Building.heights[Floor] - 0.3;
        for (const X of Grid.xs)
        {
            for (const Z of Grid.zs)
            {
                if (X > Building.core.left - Size && X < Building.core.right + Size && Z > Building.core.near - Size && Z < Building.core.far + Size) continue;
                EmitColumnCage(Context, Floor, X, Z, Size, Height);
            }
        }
        EmitBeamCage(Context, Floor);
        EmitCoreCurtains(Context, Floor);
    }

    for (let Level = 1; Level <= Building.floors; ++Level) EmitSlabMesh(Context, Level);

    EmitBlastExposureBars(Context, BuildingExposure ?? 0.5);
    return { barRadius: BAR_RADIUS };
}

export { ClampUnit };

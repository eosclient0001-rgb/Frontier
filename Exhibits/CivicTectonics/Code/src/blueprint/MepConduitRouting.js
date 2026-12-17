/*============================================================================================================================================
                                                          MEPCONDUITROUTING.JS
============================================================================================================================================*/
// 🧩 Vertical risers, sprinkler mains, supply/return ducts, cable trays, drainage, plumbing fixtures and plant rooms.

function EmitRiser(Context, LocalX, LocalZ, Surface, Radius, TopY, Offset)
{
    const { Ledger, Schedule } = Context;
    Ledger.Segment(Surface, [LocalX, -0.4, LocalZ], [LocalX, TopY, LocalZ], Radius, {
        system: "mep", floor: -1, stage: "mep", t0: Schedule.foundation[1] - 0.03, t1: 0.62, reveal: "growY",
        shade: 0.95, fragility: 0.55
    });
    Ledger.Segment(Surface, [LocalX + Offset, 0.2, LocalZ], [LocalX + Offset, TopY, LocalZ], Radius, {
        system: "mep", floor: -1, stage: "mep", t0: Schedule.foundation[1], t1: 0.66, reveal: "growY",
        shade: 0.9, fragility: 0.55
    });
}

function EmitRiserBank(Context)
{
    const { Building, Ledger } = Context;
    const TopY = Building.height + 3.2;
    const ShaftX = Building.core.right + 1.85;
    const ShaftZ = Building.core.z + Building.core.depth * 0.12;
    const Spacing = 0.34;

    EmitRiser(Context, ShaftX, ShaftZ - Spacing * 2, "firePipe", 0.075, TopY, 0.1);
    EmitRiser(Context, ShaftX, ShaftZ - Spacing, "waterPipe", 0.065, TopY, 0.1);
    EmitRiser(Context, ShaftX, ShaftZ, "drainPipe", 0.11, TopY, 0.12);
    EmitRiser(Context, ShaftX + 0.45, ShaftZ - Spacing, "gasPipe", 0.045, TopY, 0.08);
    EmitRiser(Context, ShaftX + 0.45, ShaftZ + Spacing * 0.5, "conduit", 0.05, TopY, 0.09);
    EmitRiser(Context, ShaftX + 0.7, ShaftZ + Spacing * 0.5, "conduit", 0.04, TopY, 0.09);

    for (let Bundle = 0; Bundle < 3; ++Bundle)
    {
        Ledger.Segment("conduit", [ShaftX + 0.62 + Bundle * 0.05, -0.2, ShaftZ + Spacing * 1.35], [ShaftX + 0.62 + Bundle * 0.05, TopY, ShaftZ + Spacing * 1.35], 0.022, {
            system: "mep", floor: -1, stage: "mep", t0: Context.Schedule.foundation[1], t1: 0.7, reveal: "growY", fragility: 0.55
        });
    }

    for (let Level = 1; Level <= Building.floors; ++Level)
    {
        const Elevation = Building.levels[Level] - 0.55;
        Ledger.Segment("firePipe", [Building.core.left - 1.4, Elevation, ShaftZ], [ShaftX, Elevation, ShaftZ], 0.075, {
            system: "mep", floor: Math.min(Building.floors - 1, Level), stage: "mep",
            t0: Context.Schedule.For(Math.min(Building.floors - 1, Level), "mep")[0], t1: Context.Schedule.For(Math.min(Building.floors - 1, Level), "mep")[1], reveal: "growY", fragility: 0.55
        });
        Ledger.Segment("waterPipe", [Building.core.left - 1.4, Elevation - 0.24, ShaftZ - 0.34], [ShaftX, Elevation - 0.24, ShaftZ - 0.34], 0.06, {
            system: "mep", floor: Math.min(Building.floors - 1, Level), stage: "mep",
            t0: Context.Schedule.For(Math.min(Building.floors - 1, Level), "mep")[0], t1: Context.Schedule.For(Math.min(Building.floors - 1, Level), "mep")[1], reveal: "growY", fragility: 0.55
        });
        Ledger.Segment("drainPipe", [Building.core.left - 1.4, Elevation - 0.5, ShaftZ + 0.34], [ShaftX, Elevation - 0.5, ShaftZ + 0.34], 0.105, {
            system: "mep", floor: Math.min(Building.floors - 1, Level), stage: "mep",
            t0: Context.Schedule.For(Math.min(Building.floors - 1, Level), "mep")[0], t1: Context.Schedule.For(Math.min(Building.floors - 1, Level), "mep")[1], reveal: "growY", fragility: 0.55
        });
    }
}

function EmitFloorServices(Context, Floor)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Footprint = Building.footprintAt(Floor);
    const Elevation = Building.levels[Floor + 1] - 0.5;
    const Window = Schedule.For(Floor, "mep");
    const CorridorZ = Building.core.near - 2.0;
    const RoomDepth = Footprint.depth / 2;

    const FireMainX = 0;
    Ledger.Segment("firePipe", [-Footprint.width / 2 + 0.8, Elevation, CorridorZ], [Footprint.width / 2 - 0.8, Elevation, CorridorZ], 0.07, {
        system: "mep", floor: Floor, stage: "mep", t0: Window[0], t1: Window[1], reveal: "growY", fragility: 0.55
    });
    Ledger.Segment("waterPipe", [-Footprint.width / 2 + 0.8, Elevation - 0.22, CorridorZ + 0.35], [Footprint.width / 2 - 0.8, Elevation - 0.22, CorridorZ + 0.35], 0.055, {
        system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.005, t1: Window[1], reveal: "growY", fragility: 0.55
    });

    const BranchCount = Math.max(2, Math.round(Footprint.width / 4.8));
    for (let Branch = 0; Branch < BranchCount; ++Branch)
    {
        const X = -Footprint.width / 2 + 1.4 + (Branch / Math.max(1, BranchCount - 1)) * (Footprint.width - 2.8);
        const BranchFront = -Footprint.depth / 2 + 1.4;
        const BranchBack = Building.core.near - 0.4;
        Ledger.Segment("firePipe", [X, Elevation - 0.12, BranchFront], [X, Elevation - 0.12, BranchBack], 0.038, {
            system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.01, t1: Window[1], reveal: "growY", fragility: 0.6
        });
        const Heads = Math.max(2, Math.round((BranchBack - BranchFront) / 3.6));
        for (let Head = 0; Head <= Heads; ++Head)
        {
            const Z = BranchFront + ((BranchBack - BranchFront) * Head) / Heads;
            Ledger.Segment("firePipe", [X, Elevation - 0.12, Z], [X, Elevation - 0.36, Z], 0.017, {
                system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.015, t1: Window[1], reveal: "pop", fragility: 0.6
            });
            Ledger.Sphere("firePipe", [X, Elevation - 0.38, Z], [0.105, 0.06, 0.105], {
                system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.017, t1: Window[1], reveal: "pop", fragility: 0.65
            });
        }
    }

    const TrayZ = CorridorZ + 0.95;
    Ledger.Box("conduit", [-0.2, Elevation - 0.05, TrayZ], [Footprint.width * 0.62, 0.045, 0.42], {
        system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.01, t1: Window[1], reveal: "growY", fragility: 0.55
    });
    for (const Side of [-1, 1])
    {
        Ledger.Box("conduit", [-0.2, Elevation + 0.03, TrayZ + Side * 0.2], [Footprint.width * 0.62, 0.12, 0.025], {
            system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.012, t1: Window[1], reveal: "growY", fragility: 0.55
        });
    }

    const SupplyDuctZ = CorridorZ - 0.75;
    Ledger.Box("galvanisedDuct", [-0.4, Elevation - 0.05, SupplyDuctZ], [Footprint.width * 0.7, 0.46, 0.62], {
        system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.02, t1: Window[1], reveal: "growY", fragility: 0.6
    });
    Ledger.Box("galvanisedDuct", [Footprint.width * 0.22, Elevation - 0.05, SupplyDuctZ + 1.3], [0.55, 0.42, 2.1], {
        system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.025, t1: Window[1], reveal: "growY", fragility: 0.6
    });

    if (Floor % 3 === 1)
    {
        const AhuZ = CorridorZ - 2.9;
        Ledger.Box("galvanisedDuct", [-Footprint.width * 0.2, Building.levels[Floor] + 1.0, AhuZ], [2.6, 1.5, 1.5], {
            system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", shade: 0.96, fragility: 0.65
        });
        Ledger.Box("darkMetal", [-Footprint.width * 0.2, Building.levels[Floor] + 1.0, AhuZ + 0.8], [2.2, 1.15, 0.06], {
            system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", fragility: 0.7
        });
    }

    const RestroomX = Building.core.right + 1.4;
    const RestroomZ = -Footprint.depth / 2 + 5.2;
    if (Footprint.width / 2 - Building.core.right > 2.6)
    {
        for (const Offset of [-0.9, 0.9])
        {
            Ledger.Box("plaster", [RestroomX + Offset * 0.9, Building.levels[Floor] + 0.2, RestroomZ], [0.62, 0.42, 0.72], {
                system: "mep", floor: Floor, stage: "interior", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", fragility: 0.55
            });
            Ledger.Box("plaster", [RestroomX + Offset * 0.9, Building.levels[Floor] + 0.85, RestroomZ - 0.32], [0.5, 0.18, 0.42], {
                system: "mep", floor: Floor, stage: "interior", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop", fragility: 0.55
            });
        }
        Ledger.Box("stoneFloor", [RestroomX, Building.levels[Floor] + 0.92, RestroomZ + 1.5], [1.7, 0.12, 0.5], {
            system: "mep", floor: Floor, stage: "interior", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", fragility: 0.5
        });
    }

    if (Floor === Math.floor(Building.floors * 0.62))
    {
        for (const Side of [-1, 1])
        {
            Ledger.Sphere("conduit", [Footprint.width * 0.22, Building.levels[Floor] + 1.1, CorridorZ + Side * 1.9], [1.5, 1.5, 1.5], {
                system: "mep", floor: Floor, stage: "mep", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", fragility: 0.55
            });
        }
    }
}

export function RaiseMepRouting(Context)
{
    const { Building, Ledger, Schedule } = Context;
    EmitRiserBank(Context);
    for (let Floor = 1; Floor < Building.floors; ++Floor) EmitFloorServices(Context, Floor);

    const RoofY = Building.height;
    const PlantRoomX = Building.core.x;
    for (const Shaft of Building.liftShafts)
    {
        Ledger.Box("galvanisedDuct", [Shaft.x, RoofY + 2.6, Shaft.z], [Shaft.width + 0.5, 1.2, Shaft.depth + 0.5], {
            system: "mep", floor: Building.floors - 1, stage: "roof", t0: Schedule.roof[0], t1: Schedule.roof[1], reveal: "pop", fragility: 0.5
        });
    }
    Ledger.Box("conduit", [PlantRoomX, RoofY + 1.4, Building.core.near - 1.8], [2.4, 2.8, 1.8], {
        system: "mep", floor: Building.floors - 1, stage: "roof", t0: Schedule.roof[0], t1: Schedule.roof[1], reveal: "pop", fragility: 0.5
    });
}

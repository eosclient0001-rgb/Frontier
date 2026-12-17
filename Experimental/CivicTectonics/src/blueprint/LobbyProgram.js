/*============================================================================================================================================
                                                          LOBBYPROGRAM.JS
============================================================================================================================================*/
// 🧩 Double-height arrival hall: stone floor, reception counter, slat feature wall, mezzanine, security line and canopy.

function EmitFloorFinish(Context, Footprint)
{
    const { Ledger, Schedule, Random } = Context;
    const Window = Schedule.lobby;
    const TileSize = 1.55;
    const TilesX = Math.round(Footprint.width / TileSize);
    const TilesZ = Math.round(Footprint.depth / TileSize);
    const TileWidth = Footprint.width / TilesX, TileDepth = Footprint.depth / TilesZ;

    for (let TileX = 0; TileX < TilesX; ++TileX)
    {
        for (let TileZ = 0; TileZ < TilesZ; ++TileZ)
        {
            const X = -Footprint.width / 2 + TileWidth * (TileX + 0.5);
            const Z = -Footprint.depth / 2 + TileDepth * (TileZ + 0.5);
            if (Math.abs(X - Context.Building.core.x) < Context.Building.core.width / 2 && Math.abs(Z - Context.Building.core.z) < Context.Building.core.depth / 2) continue;
            Ledger.Box("stoneFloor", [X, 0.065, Z], [TileWidth - 0.035, 0.05, TileDepth - 0.035], {
                system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.01, t1: Window[1], reveal: "pop",
                shade: Random.Range(0.94, 1.04)
            });
        }
    }

    for (const Offset of [-0.8, 0.8])
    {
        Ledger.Box("terrazzo", [0, 0.095, -Footprint.depth * 0.3 + Offset], [Footprint.width * 0.34, 0.02, 0.5], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
        });
    }
}

function EmitReception(Context, Footprint)
{
    const { Ledger, Building, Schedule, Random } = Context;
    const Window = Schedule.lobby;
    const DeskWidth = Math.min(5.4, Footprint.width * 0.2);
    // 📝 The counter sits clear of the lift core so the slat wall and desk are never buried in the core volume.
    const DeskX = Building.core.left - DeskWidth * 0.5 - 2.2;
    const DeskZ = Footprint.depth * 0.06;

    Ledger.Box("darkWood", [DeskX, 0.55, DeskZ], [DeskWidth, 1.1, 1.25], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", shade: Random.Range(0.94, 1.05)
    });
    Ledger.Box("stoneFloor", [DeskX, 1.13, DeskZ], [DeskWidth + 0.36, 0.07, 1.5], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
    });
    Ledger.Box("wood", [DeskX, 1.55, DeskZ + 0.5], [DeskWidth * 0.86, 0.9, 0.12], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop"
    });

    const SlatCount = 32;
    const SlatStart = DeskX - DeskWidth * 0.7;
    const SlatWidth = (DeskWidth * 1.4) / SlatCount;
    for (let Slat = 0; Slat < SlatCount; ++Slat)
    {
        Ledger.Box("wood", [SlatStart + Slat * SlatWidth, 2.25, DeskZ + 0.14], [SlatWidth * 0.56, 3.9, 0.12], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03 + Slat * 0.0006, t1: Window[1], reveal: "growY",
            shade: Random.Range(0.86, 1.05)
        });
    }
    Ledger.Box("lightWarm", [DeskX, 4.35, DeskZ + 0.3], [DeskWidth * 1.35, 0.08, 0.2], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.05, t1: Window[1], reveal: "pop"
    });

    for (const Offset of [-1.1, 1.1])
    {
        Ledger.Box("lightCool", [DeskX + Offset, 1.24, DeskZ - 0.28], [0.6, 0.02, 0.4], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop"
        });
    }
    Ledger.Box("darkMetal", [DeskX, 0.5, DeskZ - 0.62], [1.1, 0.9, 0.06], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
    });
}

function EmitLounge(Context, Footprint)
{
    const { Ledger, Schedule, Random } = Context;
    const Window = Schedule.lobby;
    const LoungeX = Footprint.width * 0.22;
    const LoungeZ = Footprint.depth * 0.18;

    Ledger.Box("carpet", [LoungeX, 0.09, LoungeZ], [7.4, 0.035, 5.2], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", shade: Random.Range(0.85, 1.05)
    });

    for (const Side of [-1, 1])
    {
        Ledger.Box("carpet", [LoungeX, 0.52, LoungeZ + Side * 1.55], [3.5, 0.62, 1.15], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", shade: 0.92
        });
        Ledger.Box("carpet", [LoungeX, 0.95, LoungeZ + Side * 1.95], [3.5, 0.72, 0.32], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", shade: 0.86
        });
        Ledger.Box("wood", [LoungeX + Side * 1.4, 0.18, LoungeZ + Side * 1.65], [4.1, 0.09, 1.4], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.025, t1: Window[1], reveal: "pop"
        });
    }
    Ledger.Box("darkWood", [LoungeX, 0.4, LoungeZ], [2.2, 0.32, 1.1], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
    });
    Ledger.Box("stoneFloor", [LoungeX, 0.53, LoungeZ], [1.1, 0.05, 0.6], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop"
    });
}

function EmitPlanters(Context, Footprint)
{
    const { Ledger, Schedule, Random } = Context;
    const Window = Schedule.lobby;
    const Positions = [
        [-Footprint.width * 0.36, -Footprint.depth * 0.3],
        [Footprint.width * 0.36, -Footprint.depth * 0.34],
        [-Footprint.width * 0.38, Footprint.depth * 0.33],
        [Footprint.width * 0.33, Footprint.depth * 0.34]
    ];
    for (const [X, Z] of Positions)
    {
        Ledger.Box("concreteWall", [X, 0.45, Z], [1.3, 0.9, 1.3], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
        });
        Ledger.Box("soil", [X, 0.92, Z], [1.12, 0.08, 1.12], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.025, t1: Window[1], reveal: "pop"
        });
        Ledger.Box("trunk", [X, 1.75, Z], [0.18, 1.7, 0.18], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "growY"
        });
        for (let Cluster = 0; Cluster < 3; ++Cluster)
        {
            Ledger.Sphere("foliage", [X + Random.Signed(0.5), 2.75 + Random.Range(-0.2, 0.4), Z + Random.Signed(0.5)], [1.3, 1.0, 1.3], {
                system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop", shade: Random.Range(0.8, 1.08)
            });
        }
    }
}

function EmitSecurityLine(Context, Footprint)
{
    const { Ledger, Schedule } = Context;
    const Window = Schedule.lobby;
    const LineZ = -Footprint.depth / 2 + 5.0;
    for (let Unit = -2; Unit <= 2; ++Unit)
    {
        if (Unit === 0) continue;
        Ledger.Box("darkMetal", [Unit * 1.25, 0.55, LineZ], [0.42, 1.1, 1.35], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
        });
        Ledger.Box("mullionLight", [Unit * 1.25 + Math.sign(Unit) * 0.45, 0.72, LineZ], [0.55, 0.05, 0.1], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
        });
    }
    Ledger.Box("darkMetal", [-3.9, 0.95, LineZ + 0.4], [0.8, 1.9, 0.5], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
    });
    Ledger.Box("signage", [-3.9, 2.05, LineZ + 0.4], [0.62, 0.35, 0.06], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
    });
}

function EmitMezzanine(Context, Footprint)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Window = Schedule.lobby;
    const Elevation = Math.min(3.6, Building.lobbyHeight * 0.55);
    const ZStart = Building.core.far + 0.4, ZEnd = Footprint.depth / 2 - 0.9;
    if (ZEnd - ZStart < 2.4) return;
    const Width = Footprint.width * 0.5;
    const CentreZ = (ZStart + ZEnd) / 2;

    Ledger.Box("concreteSoffit", [Footprint.width * 0.16, Elevation, CentreZ], [Width, 0.26, ZEnd - ZStart], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", shade: Random.Range(0.96, 1.04)
    });
    Ledger.Box("pedestrianDeck", [Footprint.width * 0.16, Elevation + 0.15, CentreZ], [Width - 0.2, 0.06, ZEnd - ZStart - 0.2], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop"
    });
    Ledger.Box("glassBalustrade", [Footprint.width * 0.16, Elevation + 0.78, ZStart + 0.06], [Width, 1.02, 0.04], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", fragility: 0.12
    });
    Ledger.Box("mullion", [Footprint.width * 0.16, 1.3, ZStart + 0.06], [Width, 0.08, 0.1], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop"
    });

    const StairX = Footprint.width * 0.16 - Width / 2 + 0.75;
    for (let Step = 0; Step < 16; ++Step)
    {
        const Fraction = (Step + 0.5) / 16;
        Ledger.Box("concreteSoffit", [StairX, Fraction * Elevation, ZStart - 0.4 - Fraction * 3.1], [1.5, 0.17, 0.28], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
        });
    }

    Ledger.Box("lightWarm", [Footprint.width * 0.16, Elevation + 3.4, CentreZ], [3.0, 0.06, 0.18], {
        system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.05, t1: Window[1], reveal: "pop"
    });
}

function EmitPendants(Context, Footprint)
{
    const { Building, Ledger, Schedule } = Context;
    const Window = Schedule.lobby;
    const Count = Math.max(3, Math.round(Footprint.width / 6));
    for (let Index = 0; Index < Count; ++Index)
    {
        const X = -Footprint.width / 2 + 3.2 + ((Footprint.width - 6.4) * Index) / Math.max(1, Count - 1);
        const Z = -Footprint.depth * 0.1;
        Ledger.Segment("conduit", [X, Building.lobbyHeight - 0.1, Z], [X, Building.lobbyHeight - 1.35, Z], 0.012, {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.03, t1: Window[1], reveal: "growY"
        });
        Ledger.Box("lightWarm", [X, Building.lobbyHeight - 1.5, Z], [1.25, 0.16, 0.4], {
            system: "lobby", floor: 0, stage: "lobby", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop"
        });
    }
}

function EmitCanopy(Context, Footprint)
{
    const { Building, Ledger, Schedule } = Context;
    const Window = Schedule.For(0, "facade");
    const EntranceZ = -Footprint.depth / 2;
    const CanopyWidth = Building.entranceWidth + 3.4;
    const CanopyDepth = 3.2;
    const CanopyY = 4.9;

    Ledger.Box("concreteSoffit", [0, CanopyY, EntranceZ - CanopyDepth / 2], [CanopyWidth, 0.26, CanopyDepth], {
        system: "lobby", floor: 0, stage: "facade", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
    });
    Ledger.Box("stoneBand", [0, CanopyY + 0.05, EntranceZ - CanopyDepth / 2], [CanopyWidth + 0.1, 0.16, CanopyDepth + 0.1], {
        system: "lobby", floor: 0, stage: "facade", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
    });
    for (const X of [-CanopyWidth / 2 + 0.55, CanopyWidth / 2 - 0.55])
    {
        Ledger.Segment("mullion", [X, 0.08, EntranceZ - CanopyDepth + 0.7], [X, CanopyY, EntranceZ - CanopyDepth + 0.7], 0.055, {
            system: "lobby", floor: 0, stage: "facade", t0: Window[0] + 0.02, t1: Window[1], reveal: "growY"
        });
    }
    Ledger.Box("lightCool", [0, CanopyY - 0.17, EntranceZ - CanopyDepth / 2], [CanopyWidth - 0.9, 0.05, 0.18], {
        system: "lobby", floor: 0, stage: "facade", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop"
    });

    const Steps = 3;
    for (let Step = 0; Step < Steps; ++Step)
    {
        const Height = (Step + 1) * 0.13;
        Ledger.Box("stoneBand", [0, Height / 2, EntranceZ - CanopyDepth - 0.25 - Step * 0.38], [CanopyWidth * 0.9, Height, 0.4], {
            system: "lobby", floor: 0, stage: "facade", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
        });
    }

    Ledger.Box("signage", [Building.entranceWidth * 0.5 + 1.9, 5.55, EntranceZ + 0.25], [2.4, 0.5, 0.12], {
        system: "lobby", floor: 0, stage: "facade", t0: Window[0] + 0.05, t1: Window[1], reveal: "pop"
    });
}

export function RaiseLobby(Context)
{
    const { Building } = Context;
    const Footprint = Building.footprintAt(0);
    EmitFloorFinish(Context, Footprint);
    EmitReception(Context, Footprint);
    EmitLounge(Context, Footprint);
    EmitPlanters(Context, Footprint);
    EmitSecurityLine(Context, Footprint);
    EmitMezzanine(Context, Footprint);
    EmitPendants(Context, Footprint);
    EmitCanopy(Context, Footprint);
}

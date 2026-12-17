/*============================================================================================================================================
                                                          INTERIORFITOUT.JS
============================================================================================================================================*/
// 🧩 Office floors: corridor walls, glazed partitions, acoustic ceilings, workstations and the top-floor sky lounge.

function EmitOfficeFloor(Context, Floor)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Footprint = Building.footprintAt(Floor);
    const Base = Building.levels[Floor];
    const Window = Schedule.For(Floor, "interior");
    const CorridorZ = Building.core.near - 2.1;
    const CeilingY = Building.levels[Floor + 1] - 0.35;
    const Survey = Building.detailTier === "survey";

    const PartitionHeight = Math.min(2.9, Building.heights[Floor] - 0.5);
    const GlassSurface = "glassLobby";

    const PaneCount = Math.max(3, Math.round(Footprint.width / 2.4));
    for (let Pane = 0; Pane < PaneCount; ++Pane)
    {
        const X = -Footprint.width / 2 + 1.0 + ((Footprint.width - 2.0) * (Pane + 0.5)) / PaneCount;
        if (Math.abs(X - Building.stairShaft.x) < 1.6) continue;
        Ledger.Box(GlassSurface, [X, Base + 1.5, CorridorZ], [Footprint.width / PaneCount - 0.1, 2.75, 0.05], {
            system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.005, t1: Window[1], reveal: "pop",
            shade: Random.Range(0.9, 1.08), fragility: 0.24
        });
        Ledger.Box("mullion", [X - Footprint.width / PaneCount / 2, Base + 1.5, CorridorZ], [0.07, 2.85, 0.1], {
            system: "interior", floor: Floor, stage: "interior", t0: Window[0], t1: Window[1], reveal: "growY"
        });
    }
    Ledger.Box("mullion", [0, Base + 2.92, CorridorZ], [Footprint.width, 0.1, 0.12], {
        system: "interior", floor: Floor, stage: "interior", t0: Window[0], t1: Window[1], reveal: "growY"
    });

    const RoomDivisions = Math.max(2, Math.round(Footprint.width / 6.5));
    for (const Zone of [
        { Near: -Footprint.depth / 2 + 0.8, Far: CorridorZ - 1.4 },
        { Near: Building.core.far + 0.8, Far: Footprint.depth / 2 - 0.8 }
    ])
    {
        if (Zone.Far - Zone.Near < 2) continue;
        for (let Division = 1; Division < RoomDivisions; ++Division)
        {
            const X = -Footprint.width / 2 + (Footprint.width * Division) / RoomDivisions;
            if (Math.abs(X - Building.core.x) < Building.core.width / 2 + 0.4) continue;
            const Length = Zone.Far - Zone.Near;
            Ledger.Box("plaster", [X, Base + PartitionHeight / 2 + 0.1, (Zone.Near + Zone.Far) / 2], [0.12, PartitionHeight, Length - 0.2], {
                system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.01, t1: Window[1], reveal: "growY",
                shade: Random.Range(0.95, 1.04), fragility: 0.42
            });
        }
        Ledger.Box("plaster", [0, Base + PartitionHeight / 2 + 0.1, Zone.Near + 0.1], [Footprint.width - 1.0, PartitionHeight, 0.12], {
            system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.01, t1: Window[1], reveal: "growY", fragility: 0.42
        });

        if (!Survey) continue;
        const Length = Zone.Far - Zone.Near;
        const DeskCount = Math.max(2, Math.round((Footprint.width * Length) / 160));
        for (let Desk = 0; Desk < DeskCount; ++Desk)
        {
            const DeskX = -Footprint.width / 2 + 2.2 + Random.Range(0, Math.max(0.5, Footprint.width - 4.4));
            const DeskZ = Zone.Near + 1.8 + Random.Range(0, Math.max(0.5, Length - 3.6));
            Ledger.Box("wood", [DeskX, Base + 0.75, DeskZ], [1.55, 0.06, 0.78], {
                system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop", shade: Random.Range(0.9, 1.05)
            });
            for (const Side of [-1, 1])
            {
                Ledger.Box("darkMetal", [DeskX + Side * 0.55, Base + 0.38, DeskZ], [0.06, 0.75, 0.7], {
                    system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop"
                });
            }
            Ledger.Box("darkMetal", [DeskX + Random.Signed(0.25), Base + 0.98, DeskZ - 0.1], [0.52, 0.32, 0.05], {
                system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop"
            });
            Ledger.Box("carpet", [DeskX + Random.Signed(0.2), Base + 0.46, DeskZ + 0.62], [0.56, 0.08, 0.56], {
                system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", shade: 0.7
            });
            Ledger.Box("carpet", [DeskX + Random.Signed(0.2), Base + 0.7, DeskZ + 0.85], [0.56, 0.5, 0.08], {
                system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", shade: 0.66
            });
        }
    }

    if (!Survey) return;
    const CeilingPitch = 3.0;
    const PanelsX = Math.max(1, Math.round(Footprint.width / CeilingPitch));
    const PanelsZ = Math.max(1, Math.round(Footprint.depth / CeilingPitch));
    for (let PanelX = 0; PanelX < PanelsX; ++PanelX)
    {
        for (let PanelZ = 0; PanelZ < PanelsZ; ++PanelZ)
        {
            const X = -Footprint.width / 2 + (Footprint.width / PanelsX) * (PanelX + 0.5);
            const Z = -Footprint.depth / 2 + (Footprint.depth / PanelsZ) * (PanelZ + 0.5);
            if (Math.abs(X - Building.core.x) < Building.core.width / 2 + 0.4 && Math.abs(Z - Building.core.z) < Building.core.depth / 2 + 0.4) continue;
            const PanelWidth = Footprint.width / PanelsX - 0.06;
            const PanelDepth = Footprint.depth / PanelsZ - 0.06;
            Ledger.Box("ceilingTile", [X, CeilingY, Z], [PanelWidth, 0.05, PanelDepth], {
                system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop",
                shade: Random.Range(0.95, 1.03), fragility: 0.38
            });
            if ((PanelX + PanelZ) % 3 === 0)
            {
                Ledger.Box("lightCool", [X, CeilingY - 0.035, Z], [Math.min(PanelWidth * 0.6, 1.25), 0.03, 0.16], {
                    system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", fragility: 0.3
                });
            }
        }
    }

    Ledger.Box("carpet", [0, Base + 0.055, -Footprint.depth / 2 + 2.0], [Footprint.width - 1.6, 0.02, 2.4], {
        system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.015, t1: Window[1], reveal: "pop", shade: 0.9
    });
}

function EmitSkyLounge(Context, Floor)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Footprint = Building.footprintAt(Floor);
    const Base = Building.levels[Floor];
    const Window = Schedule.For(Floor, "interior");

    Ledger.Box("darkWood", [Footprint.width * 0.16, Base + 0.57, Footprint.depth * 0.22], [6.4, 1.14, 1.1], {
        system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", shade: Random.Range(0.95, 1.05)
    });
    Ledger.Box("stoneFloor", [Footprint.width * 0.16, Base + 1.17, Footprint.depth * 0.22], [6.7, 0.07, 1.35], {
        system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
    });
    Ledger.Box("wood", [Footprint.width * 0.16, Base + 2.2, Footprint.depth * 0.22 + 0.5], [5.0, 0.6, 0.12], {
        system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.025, t1: Window[1], reveal: "pop"
    });
    for (let Bottle = 0; Bottle < 14; ++Bottle)
    {
        Ledger.Segment("glassBroken", [Footprint.width * 0.16 - 2.1 + Bottle * 0.3, Base + 1.25, Footprint.depth * 0.22 + 0.28], [Footprint.width * 0.16 - 2.1 + Bottle * 0.3, Base + 1.52, Footprint.depth * 0.22 + 0.28], 0.035, {
            system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.035, t1: Window[1], reveal: "growY", fragility: 0.2
        });
    }

    for (const [X, Z, Rotation] of [[-Footprint.width * 0.22, -Footprint.depth * 0.05, 0.3], [-Footprint.width * 0.3, Footprint.depth * 0.25, -0.5]])
    {
        Ledger.Box("carpet", [X, Base + 0.45, Z], [2.6, 0.55, 1.2], {
            system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop",
            rotation: [0, Rotation, 0], shade: Random.Range(0.8, 1.05)
        });
        Ledger.Box("darkWood", [X, Base + 0.4, Z + 1.1], [1.4, 0.3, 0.7], {
            system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", rotation: [0, Rotation, 0]
        });
    }

    for (const X of [-Footprint.width * 0.05, Footprint.width * 0.05, Footprint.width * 0.15])
    {
        Ledger.Segment("mullion", [X, Base, Footprint.depth * 0.3], [X, Base + 0.78, Footprint.depth * 0.3], 0.035, {
            system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.03, t1: Window[1], reveal: "growY"
        });
        Ledger.Box("darkWood", [X, Base + 0.8, Footprint.depth * 0.3], [0.42, 0.08, 0.42], {
            system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop"
        });
    }

    Ledger.Box("lightWarm", [Footprint.width * 0.16, Base + 3.2, Footprint.depth * 0.22], [4.8, 0.06, 0.16], {
        system: "interior", floor: Floor, stage: "interior", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop"
    });
}

export function RaiseInterior(Context)
{
    const { Building } = Context;
    for (let Floor = 1; Floor < Building.floors - 1; ++Floor) EmitOfficeFloor(Context, Floor);
    if (Building.floors > 3) EmitSkyLounge(Context, Building.floors - 1);
}

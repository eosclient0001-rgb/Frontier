/*============================================================================================================================================
                                                          ROOFPLANT.JS
============================================================================================================================================*/
// 🧩 Roof machinery, solar array, mast, terrace pergola, planters and balustrades for the setback crown.

function EmitTerrace(Context, Footprint, TerraceLevel)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Window = Schedule.terrace;
    const Inset = Building.setbackInset;
    if (Inset <= 0.2) return;

    const Corners = [
        { x: 0, z: -Footprint.depth / 2 + Inset / 2, width: Footprint.width, depth: 0.12 },
        { x: 0, z: Footprint.depth / 2 - Inset / 2, width: Footprint.width, depth: 0.12 },
        { x: -Footprint.width / 2 + Inset / 2, z: 0, width: 0.12, depth: Footprint.depth },
        { x: Footprint.width / 2 - Inset / 2, z: 0, width: 0.12, depth: Footprint.depth }
    ];
    for (const Edge of Corners)
    {
        const AlongX = Edge.depth < Edge.width;
        const Count = Math.max(2, Math.round((AlongX ? Edge.width : Edge.depth) / 2.0));
        for (let Index = 0; Index <= Count; ++Index)
        {
            const Fraction = Index / Count;
            const X = AlongX ? -Edge.width / 2 + Edge.width * Fraction : Edge.x;
            const Z = AlongX ? Edge.z : -Edge.depth / 2 + Edge.depth * Fraction;
            Ledger.Box("mullion", [X, TerraceLevel + 0.55, Z], [0.07, 1.05, 0.07], {
                system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0], t1: Window[1], reveal: "growY"
            });
        }
        Ledger.Box("glassBalustrade", [Edge.x, TerraceLevel + 1.02, Edge.z], [Edge.width - 0.05, 0.95, Edge.depth], {
            system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.005, t1: Window[1], reveal: "pop",
            fragility: 0.1
        });
        Ledger.Box("mullionLight", [Edge.x, TerraceLevel + 1.5, Edge.z], [Edge.width, 0.05, Edge.depth], {
            system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.008, t1: Window[1], reveal: "pop"
        });
    }

    const LoungeZ = Footprint.depth / 2 - Inset - 1.9;
    for (const Side of [-1, 1])
    {
        Ledger.Box("wood", [Side * Footprint.width * 0.16, TerraceLevel + 0.35, LoungeZ], [1.9, 0.28, 0.85], {
            system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop",
            rotation: [0, 0.2 * Side, 0], shade: Random.Range(0.9, 1.06)
        });
        Ledger.Box("wood", [Side * Footprint.width * 0.16, TerraceLevel + 0.6, LoungeZ + 0.3], [1.9, 0.55, 0.16], {
            system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.022, t1: Window[1], reveal: "pop",
            rotation: [0.3, 0.2 * Side, 0]
        });
    }
    Ledger.Box("stoneFloor", [0, TerraceLevel + 0.32, LoungeZ - 1.2], [1.2, 0.4, 0.8], {
        system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.025, t1: Window[1], reveal: "pop"
    });

    const PergolaX = Footprint.width * 0.16, PergolaZ = Footprint.depth / 2 - Inset - 2.2;
    for (const Side of [-1, 1])
    {
        Ledger.Box("wood", [PergolaX + Side * 2.2, TerraceLevel + 1.4, PergolaZ], [0.14, 2.8, 0.14], {
            system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.02, t1: Window[1], reveal: "growY"
        });
    }
    for (let Slat = 0; Slat < 9; ++Slat)
    {
        Ledger.Box("wood", [PergolaX, TerraceLevel + 2.82, PergolaZ - 1.05 + Slat * 0.26], [4.7, 0.07, 0.13], {
            system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.024 + Slat * 0.001, t1: Window[1], reveal: "pop"
        });
    }

    for (const Side of [-1, 1])
    {
        const PlanterX = Side * (Footprint.width / 2 - Inset - 1.0);
        Ledger.Box("concreteWall", [PlanterX, TerraceLevel + 0.3, -Footprint.depth * 0.24], [0.85, 0.6, 2.4], {
            system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
        });
        for (let Cluster = 0; Cluster < 2; ++Cluster)
        {
            Ledger.Sphere("foliage", [PlanterX + Random.Signed(0.2), TerraceLevel + 0.95, -Footprint.depth * 0.24 + (Cluster - 0.5) * 1.2], [1.0, 0.9, 1.0], {
                system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", shade: Random.Range(0.85, 1.08)
            });
        }
    }

    Ledger.Box("lightWarm", [0, TerraceLevel + 0.1, Footprint.depth / 2 - Inset - 0.45], [Footprint.width * 0.7, 0.05, 0.08], {
        system: "roof", floor: Building.setbackStart - 1, stage: "terrace", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
    });
}

function EmitMechanicalRoof(Context, Footprint)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Window = Schedule.roof;
    const Elevation = Building.height;
    const PenthouseWidth = Math.min(7.4, Footprint.width * 0.3);
    const PenthouseDepth = Math.min(5.2, Footprint.depth * 0.28);
    const PenthouseX = -Footprint.width * 0.18, PenthouseZ = Footprint.depth * 0.16;

    Ledger.Box("concreteWall", [PenthouseX, Elevation + 1.7, PenthouseZ], [PenthouseWidth, 3.4, PenthouseDepth], {
        system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0], t1: Window[1], reveal: "growY", shade: Random.Range(0.96, 1.03)
    });
    Ledger.Box("metalPanel", [PenthouseX, Elevation + 2.4, PenthouseZ - PenthouseDepth / 2 - 0.03], [PenthouseWidth * 0.72, 1.1, 0.08], {
        system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
    });
    for (let Louvre = 0; Louvre < 6; ++Louvre)
    {
        Ledger.Box("darkMetal", [PenthouseX, Elevation + 2.05 + Louvre * 0.15, PenthouseZ - PenthouseDepth / 2 - 0.06], [PenthouseWidth * 0.7, 0.05, 0.06], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.032, t1: Window[1], reveal: "pop"
        });
    }
    Ledger.Box("concreteSoffit", [PenthouseX, Elevation + 3.45, PenthouseZ], [PenthouseWidth + 0.4, 0.12, PenthouseDepth + 0.4], {
        system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.035, t1: Window[1], reveal: "pop"
    });

    const TowerX = Footprint.width * 0.24, TowerZ = Footprint.depth * 0.14;
    Ledger.Box("conduit", [TowerX, Elevation + 0.85, TowerZ], [4.2, 1.7, 2.8], {
        system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
    });
    for (const Side of [-1, 1])
    {
        Ledger.Sphere("darkMetal", [TowerX + Side * 1.1, Elevation + 1.78, TowerZ], [1.5, 0.35, 1.5], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
        });
        Ledger.Box("darkMetal", [TowerX + Side * 1.1, Elevation + 1.82, TowerZ], [0.14, 0.06, 1.4], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.032, t1: Window[1], reveal: "pop"
        });
    }

    for (let Chiller = 0; Chiller < 2; ++Chiller)
    {
        const X = Footprint.width * 0.06 + Chiller * 4.0, Z = -Footprint.depth * 0.22;
        Ledger.Box("galvanisedDuct", [X, Elevation + 0.8, Z], [3.5, 1.6, 1.9], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", shade: Random.Range(0.92, 1.04)
        });
        Ledger.Box("darkMetal", [X, Elevation + 0.95, Z + 0.98], [2.4, 0.9, 0.06], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.026, t1: Window[1], reveal: "pop"
        });
        Ledger.Sphere("darkMetal", [X + 1.2, Elevation + 1.62, Z], [0.9, 0.2, 0.9], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
        });
    }

    const SolarX = -Footprint.width * 0.28, SolarZ = -Footprint.depth * 0.28;
    for (let Row = 0; Row < 3; ++Row)
    {
        for (let Column = 0; Column < 4; ++Column)
        {
            Ledger.Box("darkMetal", [SolarX + Column * 1.7, Elevation + 0.72, SolarZ + Row * 1.35], [1.55, 0.06, 1.15], {
                system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.022, t1: Window[1], reveal: "pop",
                rotation: [0.34, 0, 0], shade: Random.Range(0.75, 1.0)
            });
            Ledger.Box("structuralSteel", [SolarX + Column * 1.7, Elevation + 0.35, SolarZ + Row * 1.35], [0.08, 0.7, 0.08], {
                system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
            });
        }
    }

    for (const Tank of [[-Footprint.width * 0.34, Footprint.depth * 0.3], [Footprint.width * 0.34, Footprint.depth * 0.3]])
    {
        Ledger.Segment("copper", [Tank[0], Elevation + 0.2, Tank[1]], [Tank[0], Elevation + 2.0, Tank[1]], 0.75, {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.02, t1: Window[1], reveal: "growY", shade: Random.Range(0.9, 1.05)
        });
        Ledger.Sphere("copper", [Tank[0], Elevation + 2.0, Tank[1]], [1.5, 0.5, 1.5], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
        });
    }

    const MastX = Footprint.width * 0.38, MastZ = -Footprint.depth * 0.36;
    Ledger.Segment("structuralSteel", [MastX, Elevation, MastZ], [MastX, Elevation + 9.5, MastZ], 0.09, {
        system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0], t1: Window[0] + 0.05, reveal: "growY"
    });
    for (let Arm = 0; Arm < 3; ++Arm)
    {
        Ledger.Box("structuralSteel", [MastX, Elevation + 6.4 + Arm * 0.8, MastZ], [1.6 - Arm * 0.35, 0.06, 0.06], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop"
        });
    }
    Ledger.Sphere("beacons", [MastX, Elevation + 9.6, MastZ], [0.28, 0.28, 0.28], {
        system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
    });

    for (let Vent = 0; Vent < 5; ++Vent)
    {
        const X = -Footprint.width * 0.34 + Vent * 1.15;
        Ledger.Segment("galvanisedDuct", [X, Elevation, -Footprint.depth * 0.05], [X, Elevation + 0.55, -Footprint.depth * 0.05], 0.16, {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.025, t1: Window[1], reveal: "growY"
        });
        Ledger.Sphere("structuralSteel", [X, Elevation + 0.62, -Footprint.depth * 0.05], [0.45, 0.15, 0.45], {
            system: "roof", floor: Building.floors - 1, stage: "roof", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop"
        });
    }
}

export function RaiseRoofPlant(Context)
{
    const { Building } = Context;
    const Footprint = Building.footprintAt(Building.floors - 1);
    EmitMechanicalRoof(Context, Footprint);
    if (Building.setbackFloors > 0) EmitTerrace(Context, Building.footprintAt(Building.setbackStart - 1), Building.levels[Building.setbackStart]);
}

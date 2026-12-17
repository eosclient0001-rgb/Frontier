/*============================================================================================================================================
                                                          SITESURROUNDINGS.JS
============================================================================================================================================*/
// 🧩 Municipal ground plane, paved blocks, road markings, street trees, lamps, parked cars, benches and bollards.

const LANDSCAPE = [0.78, 0.95];
const CARS = [0.83, 0.97];
const SITE_EARLY = [0.0, 0.08];

function EmitGroundPlane(City, Ledger)
{
    const Span = City.extent * 2 + 120;
    Ledger.Box("asphalt", [0, -0.12, 0], [Span, 0.24, Span], { system: "site", floor: -1, stage: "ground", reveal: "static" });
}

function EmitBlockPads(City, Ledger, Random)
{
    for (const Block of City.blocks)
    {
        Ledger.Box("pavement", [Block.x, 0.06, Block.z], [Block.padWidth, 0.12, Block.padDepth], {
            system: "site", floor: -1, stage: "ground", reveal: "static", shade: Random.Range(0.94, 1.04)
        });
        for (const Side of [-1, 1])
        {
            Ledger.Box("stoneBand", [Block.x, 0.1, Block.z + Side * (Block.padDepth / 2 - 0.1)], [Block.padWidth, 0.16, 0.28], {
                system: "site", floor: -1, stage: "ground", reveal: "static", shade: 0.9
            });
            Ledger.Box("stoneBand", [Block.x + Side * (Block.padWidth / 2 - 0.1), 0.1, Block.z], [0.28, 0.16, Block.padDepth], {
                system: "site", floor: -1, stage: "ground", reveal: "static", shade: 0.9
            });
        }
    }
}

function RoadLines(City)
{
    const Lines = [];
    for (const Block of City.blocks) Lines.push(Block.x + City.blockPitch / 2);
    Lines.push(City.blocks[0].x - City.blockPitch / 2);
    return [...new Set(Lines.map(Value => Math.round(Value * 1000) / 1000))].sort((First, Second) => First - Second);
}

function EmitRoadMarkings(City, Ledger)
{
    const Lines = RoadLines(City);
    const Limit = City.extent - 4;
    for (const Line of Lines)
    {
        for (let Offset = -Limit; Offset < Limit; Offset += 7.5)
        {
            const NearIntersection = Lines.some(Cross => Math.abs(Cross - Offset) < 9);
            if (NearIntersection) continue;
            Ledger.Box("paintWhite", [Offset, 0.012, Line], [2.6, 0.02, 0.16], {
                system: "site", floor: -1, stage: "markings", t0: SITE_EARLY[0], t1: SITE_EARLY[1], reveal: "pop"
            });
            Ledger.Box("paintWhite", [Line, 0.012, Offset], [0.16, 0.02, 2.6], {
                system: "site", floor: -1, stage: "markings", t0: SITE_EARLY[0], t1: SITE_EARLY[1], reveal: "pop"
            });
        }
    }

    for (const X of Lines)
    {
        for (const Z of Lines)
        {
            if (Math.abs(X) > City.blockPitch && Math.abs(Z) > City.blockPitch) continue;
            for (let Stripe = 0; Stripe < 6; ++Stripe)
            {
                Ledger.Box("paintWhite", [X - 5.4 + Stripe * 1.9, 0.014, Z], [0.85, 0.02, 3.9], {
                    system: "site", floor: -1, stage: "markings", t0: SITE_EARLY[0], t1: SITE_EARLY[1], reveal: "pop"
                });
                Ledger.Box("paintWhite", [X, 0.014, Z - 5.4 + Stripe * 1.9], [3.9, 0.02, 0.85], {
                    system: "site", floor: -1, stage: "markings", t0: SITE_EARLY[0], t1: SITE_EARLY[1], reveal: "pop"
                });
            }
        }
    }
}

function EmitStreetTree(Ledger, X, Z, Random)
{
    Ledger.Box("pedestrianDeck", [X, 0.12, Z], [1.7, 0.03, 1.7], { system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "pop", shade: 0.85 });
    Ledger.Box("soil", [X, 0.15, Z], [1.35, 0.08, 1.35], { system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "pop" });
    Ledger.Segment("trunk", [X, 0.16, Z], [X, 2.9, Z], 0.13, {
        system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0] + 0.01, t1: LANDSCAPE[0] + 0.05, reveal: "growY",
        shade: Random.Range(0.85, 1.05), fragility: 0.4
    });
    for (let Cluster = 0; Cluster < 3; ++Cluster)
    {
        Ledger.Sphere("foliage", [X + Random.Signed(0.7), 3.6 + Cluster * 0.42 + Random.Signed(0.2), Z + Random.Signed(0.7)], [1.9, 1.5, 1.9], {
            system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0] + 0.01, t1: LANDSCAPE[0] + 0.06, reveal: "pop",
            shade: Random.Range(0.78, 1.06), fragility: 0.09
        });
    }
}

function EmitStreetLamp(Ledger, X, Z, Yaw, Random)
{
    const Top = 6.4;
    Ledger.Box("pedestrianDeck", [X, 0.14, Z], [0.55, 0.1, 0.55], { system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "pop" });
    Ledger.Segment("mullion", [X, 0.15, Z], [X, Top, Z], 0.075, {
        system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0] + 0.005, t1: LANDSCAPE[0] + 0.04, reveal: "growY", fragility: 0.26
    });
    const ArmX = Math.cos(Yaw) * 1.2, ArmZ = Math.sin(Yaw) * 1.2;
    Ledger.Segment("mullion", [X, Top - 0.1, Z], [X + ArmX, Top + 0.16, Z + ArmZ], 0.055, {
        system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0] + 0.02, t1: LANDSCAPE[0] + 0.05, reveal: "pop", fragility: 0.26
    });
    Ledger.Box("darkMetal", [X + ArmX, Top + 0.2, Z + ArmZ], [0.62, 0.14, 0.36], {
        system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0] + 0.025, t1: LANDSCAPE[1], reveal: "pop", fragility: 0.2
    });
    Ledger.Box("lightWarm", [X + ArmX, Top + 0.12, Z + ArmZ], [0.5, 0.03, 0.28], {
        system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0] + 0.03, t1: LANDSCAPE[1], reveal: "pop", fragility: 0.2
    });

    const TiltedX = X + Math.cos(Yaw) * 2.4, TiltedZ = Z + Math.sin(Yaw) * 2.4;
    Ledger.Segment("mullion", [X, 0.2, Z], [TiltedX, 1.1, TiltedZ], 0.075, {
        system: "debris", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "static",
        damageOnly: true, damageAt: 0.3, fragility: Infinity, shade: 0.8
    });
    Ledger.Box("darkMetal", [TiltedX, 0.9, TiltedZ], [0.6, 0.14, 0.34], {
        system: "debris", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "static",
        damageOnly: true, damageAt: 0.3, fragility: Infinity, rotation: [0, Yaw, 0.4]
    });
}

function EmitBench(Ledger, X, Z, Yaw, Random)
{
    Ledger.Box("wood", [X, 1.05, Z], [2.2, 0.13, 0.62], {
        system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "pop", rotation: [0, Yaw, 0], shade: Random.Range(0.85, 1.08)
    });
    Ledger.Box("wood", [X, 1.5, Z - 0.18], [2.2, 0.16, 0.1], {
        system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "pop", rotation: [0, Yaw, 0], shade: 0.9
    });
    for (const Side of [-1, 1])
    {
        Ledger.Box("structuralSteel", [X + Math.cos(Yaw) * Side * 0.85, 0.56, Z - Math.sin(Yaw) * Side * 0.85], [0.1, 1.0, 0.5], {
            system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "pop", rotation: [0, Yaw, 0]
        });
    }
}

function EmitCar(Ledger, X, Z, Yaw, Random, Burnt = false)
{
    const Paint = Random.Chance(0.5) ? "carPaintPale" : "carPaintDark";
    const Surface = Burnt ? "soot" : Paint;
    const Length = Random.Range(4.0, 4.9);
    const Width = 1.85;
    Ledger.Box(Surface, [X, 0.64, Z], [Length, 0.7, Width], {
        system: Burnt ? "debris" : "site", floor: -1, stage: "traffic", t0: CARS[0], t1: CARS[1], reveal: "pop",
        rotation: [0, Yaw, 0], shade: Random.Range(0.86, 1.1), damageOnly: Burnt, damageAt: 0.24,
        fragility: Burnt ? Infinity : 0.26
    });
    Ledger.Box(Burnt ? "soot" : "carGlass", [X - Math.cos(Yaw) * 0.15, 1.18, Z - Math.sin(Yaw) * 0.15], [Length * 0.52, 0.62, Width * 0.86], {
        system: Burnt ? "debris" : "site", floor: -1, stage: "traffic", t0: CARS[0], t1: CARS[1], reveal: "pop",
        rotation: [0, Yaw, 0], shade: Burnt ? 0.6 : 1, damageOnly: Burnt, damageAt: 0.24,
        fragility: Burnt ? Infinity : 0.1
    });
    if (Burnt) return;
    for (const [OffsetX, OffsetZ] of [[-1.35, -0.86], [1.35, -0.86], [-1.35, 0.86], [1.35, 0.86]])
    {
        const WheelX = X + Math.cos(Yaw) * OffsetX - Math.sin(Yaw) * OffsetZ;
        const WheelZ = Z - Math.sin(Yaw) * OffsetX - Math.cos(Yaw) * OffsetZ;
        Ledger.Box("rubber", [WheelX, 0.34, WheelZ], [0.64, 0.64, 0.26], {
            system: "site", floor: -1, stage: "traffic", t0: CARS[0], t1: CARS[1], reveal: "pop", rotation: [0, Yaw, 0], fragility: 0.2
        });
    }
    for (const Side of [-1, 1])
    {
        Ledger.Box("lightWarm", [X + Math.cos(Yaw) * Length / 2 * Side, 0.72, Z + Math.sin(Yaw) * Length / 2 * Side], [0.05, 0.16, 1.2], {
            system: "site", floor: -1, stage: "traffic", t0: CARS[0], t1: CARS[1], reveal: "pop", rotation: [0, Yaw, 0], fragility: 0.2
        });
    }
}

function EmitBlockFurniture(City, Ledger, Random)
{
    const PadHalf = City.padSize / 2;
    for (const Block of City.blocks)
    {
        const Building = City.buildings[Block.buildingId];
        const Margins = 1.6;
        for (const Side of [-1, 1])
        {
            for (let Index = 0; Index < 3; ++Index)
            {
                const Fraction = (Index + 0.5) / 3;
                const Along = -PadHalf + Margins + (PadHalf * 2 - Margins * 2) * Fraction;
                if (Side < 0 && Math.abs(Along - Building.width * 0.0) < 7 && Building.entranceSide === 1) continue;
                EmitStreetTree(Ledger, Block.x + Along, Block.z + Side * (PadHalf - 2.2), Random);
                if (Index === 0 || Index === 2) EmitStreetLamp(Ledger, Block.x + Along + 3.2 * Side, Block.z + Side * (PadHalf - 1.0), -Side * Math.PI / 2, Random);
            }
            for (let Index = 0; Index < 2; ++Index)
            {
                const Fraction = (Index + 0.5) / 2;
                const Along = -PadHalf + Margins + (PadHalf * 2 - Margins * 2) * Fraction;
                EmitStreetTree(Ledger, Block.x + Side * (PadHalf - 2.2), Block.z + Along, Random);
            }
        }

        for (let Bollard = 0; Bollard < 8; ++Bollard)
        {
            const X = Block.x - 7.0 + Bollard * 2.0;
            const Z = Block.z - Building.depth / 2 - 3.0;
            Ledger.Box("darkMetal", [X, 0.55, Z], [0.14, 0.9, 0.14], {
                system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "pop", fragility: 0.2
            });
            Ledger.Sphere("lightCool", [X, 0.98, Z], [0.12, 0.05, 0.12], {
                system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0] + 0.004, t1: LANDSCAPE[1], reveal: "pop", fragility: 0.2
            });
        }

        EmitBench(Ledger, Block.x + PadHalf - 5.0, Block.z - 4.5, Math.PI / 2, Random);
        EmitBench(Ledger, Block.x - PadHalf + 5.0, Block.z + 4.5, -Math.PI / 2, Random);

        const HydrantX = Block.x - PadHalf + 2.6, HydrantZ = Block.z + PadHalf - 2.8;
        Ledger.Segment("firePipe", [HydrantX, 0.12, HydrantZ], [HydrantX, 0.82, HydrantZ], 0.11, {
            system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "growY", fragility: 0.2
        });
        Ledger.Box("firePipe", [HydrantX, 0.86, HydrantZ], [0.34, 0.16, 0.34], {
            system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0] + 0.006, t1: LANDSCAPE[1], reveal: "pop", fragility: 0.2
        });

        Ledger.Box("darkMetal", [Block.x + PadHalf - 3.4, 0.5, Block.z - PadHalf + 3.4], [0.7, 0.9, 0.7], {
            system: "site", floor: -1, stage: "landscape", t0: LANDSCAPE[0], t1: LANDSCAPE[1], reveal: "pop", fragility: 0.2
        });
    }
}

function EmitTraffic(City, Ledger, Random)
{
    const Lines = RoadLines(City);
    const Limit = City.extent - 10;
    for (const Line of Lines)
    {
        for (let Along = -Limit; Along < Limit; Along += 8.5)
        {
            if (Lines.some(Cross => Math.abs(Cross - Along) < 8)) continue;
            if (Random.Chance(0.55))
            {
                EmitCar(Ledger, Along + Random.Signed(1.2), Line - 3.3, Random.Chance(0.5) ? 0 : Math.PI, Random);
            }
            if (Random.Chance(0.55))
            {
                EmitCar(Ledger, Along + Random.Signed(1.2), Line + 3.3, Random.Chance(0.5) ? 0 : Math.PI, Random);
            }
            if (Random.Chance(0.35))
            {
                EmitCar(Ledger, Line - 3.3, Along + Random.Signed(1.2), Math.PI / 2, Random);
            }
            if (Random.Chance(0.35))
            {
                EmitCar(Ledger, Line + 3.3, Along + Random.Signed(1.2), -Math.PI / 2, Random);
            }
            if (Random.Chance(0.18))
            {
                EmitCar(Ledger, Along, Line - 3.2, Random.Chance(0.5) ? 0 : Math.PI, Random, true);
            }
        }
    }
}

export function RaiseSiteSurroundings(City, Ledger, Random)
{
    EmitGroundPlane(City, Ledger);
    EmitBlockPads(City, Ledger, Random);
    EmitRoadMarkings(City, Ledger);
    EmitBlockFurniture(City, Ledger, Random);
    EmitTraffic(City, Ledger, Random);
    return { streetLines: RoadLines(City) };
}

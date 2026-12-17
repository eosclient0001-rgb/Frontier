/*============================================================================================================================================
                                                          BLASTDEBRIS.JS
============================================================================================================================================*/
// 🧩 Blast rubble fields, edge spall, glass litter and ash deposits staged behind damage thresholds.

import { ClampUnit } from "./RandomSource.js";

function EmitRubbleRing(Context, Exposure)
{
    const { Building, Ledger, Random } = Context;
    const Footprint = Building.footprintAt(0);
    const Count = Math.round(24 + Exposure * 150);
    const Reach = Math.max(Footprint.width, Footprint.depth) * 0.72 + 9;

    for (let Chunk = 0; Chunk < Count; ++Chunk)
    {
        const Angle = Random.Range(0, Math.PI * 2);
        const Radius = Random.Range(Math.min(Footprint.width, Footprint.depth) * 0.4, Reach);
        const X = Math.cos(Angle) * Radius;
        const Z = Math.sin(Angle) * Radius;
        const Size = Random.Range(0.22, 1.65) * (0.55 + Exposure * 0.8);
        const Surface = Random.Chance(0.22) ? "soot" : "rubble";
        const Threshold = ClampUnit(0.06 + Random.Range(0, 0.55) * (1.1 - Exposure * 0.5));

        Ledger.Chunk(Surface, [X, Size * 0.32, Z], [Size, Size * Random.Range(0.4, 0.85), Size * Random.Range(0.6, 1.2)], {
            system: "debris", floor: -1, stage: "debris", t0: 0.1, t1: 0.5, reveal: "static",
            damageOnly: true, damageAt: Threshold, fragility: Infinity,
            rotation: [Random.Range(0, 6.28), Random.Range(0, 6.28), Random.Range(0, 6.28)],
            variant: Random.Integer(0, 3), shade: Random.Range(0.72, 1.05)
        });
    }

    for (let Shard = 0; Shard < Math.round(30 + Exposure * 70); ++Shard)
    {
        const Angle = Random.Range(0, Math.PI * 2);
        const Radius = Random.Range(Footprint.width * 0.35, Reach * 0.9);
        const Size = Random.Range(0.08, 0.42);
        Ledger.Box("glassBroken", [Math.cos(Angle) * Radius, 0.06, Math.sin(Angle) * Radius], [Size, 0.025, Size * Random.Range(0.5, 1.6)], {
            system: "debris", floor: -1, stage: "debris", t0: 0.1, t1: 0.5, reveal: "static",
            damageOnly: true, damageAt: Random.Range(0.08, 0.4), fragility: Infinity,
            rotation: [0, Random.Range(0, 6.28), 0], shade: Random.Range(0.6, 1.0)
        });
    }

    for (let Patch = 0; Patch < Math.round(8 + Exposure * 30); ++Patch)
    {
        const Angle = Random.Range(0, Math.PI * 2);
        const Radius = Random.Range(Footprint.width * 0.3, Reach * 0.75);
        const Size = Random.Range(1.2, 4.5);
        Ledger.Box("soot", [Math.cos(Angle) * Radius, 0.012, Math.sin(Angle) * Radius], [Size, 0.012, Size * Random.Range(0.5, 1.3)], {
            system: "debris", floor: -1, stage: "debris", t0: 0.1, t1: 0.5, reveal: "static",
            damageOnly: true, damageAt: Random.Range(0.2, 0.55), fragility: Infinity,
            rotation: [0, Random.Range(0, 6.28), 0], shade: Random.Range(0.55, 0.9)
        });
    }
}

function EmitFloorDebris(Context, Floor, Exposure)
{
    const { Building, Ledger, Random } = Context;
    const Footprint = Building.footprintAt(Floor);
    const Elevation = Building.levels[Floor + 1];
    const Count = Math.round(4 + Exposure * 22);

    for (let Chunk = 0; Chunk < Count; ++Chunk)
    {
        const X = Random.Range(-Footprint.width / 2, Footprint.width / 2);
        const Z = Random.Range(-Footprint.depth / 2, Footprint.depth / 2);
        const Size = Random.Range(0.18, 0.85);
        Ledger.Chunk(Random.Chance(0.25) ? "soot" : "rubble", [X, Elevation + 0.18, Z], [Size, Size * 0.55, Size], {
            system: "debris", floor: Floor, stage: "debris", t0: Context.Schedule.For(Floor, "concrete")[1], t1: 0.7, reveal: "static",
            damageOnly: true, damageAt: Random.Range(0.3, 0.72), fragility: Infinity,
            rotation: [Random.Range(0, 6.28), Random.Range(0, 6.28), Random.Range(0, 6.28)],
            variant: Random.Integer(0, 3), shade: Random.Range(0.7, 1.04)
        });
    }

    if (Random.Chance(0.5))
    {
        const EdgeX = Random.Range(-Footprint.width / 2, Footprint.width / 2);
        const EdgeZ = -Footprint.depth / 2 - 0.6;
        const Size = Random.Range(0.25, 0.9);
        Ledger.Chunk("rubble", [EdgeX, Elevation - 0.1, EdgeZ], [Size * 1.4, Size * 0.5, Size], {
            system: "debris", floor: Floor, stage: "debris", t0: Context.Schedule.For(Floor, "concrete")[1], t1: 0.75, reveal: "static",
            damageOnly: true, damageAt: Random.Range(0.38, 0.8), fragility: Infinity,
            rotation: [Random.Range(0.4, 1.2), Random.Range(0, 6.28), Random.Range(-0.4, 0.4)],
            variant: Random.Integer(0, 3), shade: 0.86
        });
    }
}

export function RaiseBlastDebris(Context)
{
    const Exposure = Context.BuildingExposure ?? 0.4;
    if (Exposure < 0.02) return { debrisChunks: 0 };
    EmitRubbleRing(Context, Exposure);
    for (let Floor = 1; Floor < Context.Building.floors; ++Floor)
    {
        if (Floor % Math.max(1, Math.round(Context.Building.floors / 12)) !== 0 && Context.Building.detailTier !== "survey") continue;
        EmitFloorDebris(Context, Floor, Exposure);
    }
    return { debrisChunks: true };
}

/*============================================================================================================================================
                                                          CHRONOLOGYSCHEDULE.JS
============================================================================================================================================*/
// 🧩 Construction chronology: weighted floor cycles feeding rebar, concrete, systems, envelope and fit-out windows.

import { ClampUnit } from "./RandomSource.js";

const STRUCTURE_START = 0.14;
const STRUCTURE_SPAN = 0.5;
const FACADE_LAG = 1.7;
const INTERIOR_LAG = 2.9;
const MEP_LAG = 0.55;

export function CreateBuildingChronology(FloorCount)
{
    const Weights = [];
    for (let Floor = 0; Floor < FloorCount; ++Floor) Weights.push(Floor === 0 ? 1.7 : 1.0);
    const TotalWeight = Weights.reduce((Sum, Weight) => Sum + Weight, 0);
    const FloorCycles = [];

    let Cursor = STRUCTURE_START;
    for (let Floor = 0; Floor < FloorCount; ++Floor)
    {
        const Duration = (Weights[Floor] / TotalWeight) * STRUCTURE_SPAN;
        const Start = Cursor;
        const End = Cursor + Duration;
        Cursor = End;
        FloorCycles.push({
            start: Start,
            duration: Duration,
            rebar: [Start, Start + Duration * 0.5],
            concrete: [Start + Duration * 0.28, Start + Duration * 0.82],
            core: [Start + Duration * 0.32, Start + Duration * 0.86],
            mep: [Start + Duration * (0.6 + MEP_LAG), Math.min(0.93, Start + Duration * 1.35)],
            facade: [Start + Duration * FACADE_LAG, Math.min(0.96, Start + Duration * (FACADE_LAG + 0.45))],
            interior: [Start + Duration * INTERIOR_LAG, Math.min(0.98, Start + Duration * (INTERIOR_LAG + 0.55))]
        });
    }

    const UltimateFloor = FloorCycles[FloorCount - 1];

    return {
        floorCount: FloorCount,
        floors: FloorCycles,
        site: [0.0, 0.1],
        foundation: [0.06, 0.21],
        craneErection: [0.03, 0.11],
        craneWindow: [0.09, 0.965],
        roof: [Math.min(UltimateFloor.concrete[1] + 0.02, 0.82), 0.9],
        terrace: [0.66, 0.8],
        lobby: [0.72, 0.9],
        landscape: [0.78, 0.96],
        handover: [0.9, 1.0],
        For: (Floor, Stage) =>
        {
            const Cycle = FloorCycles[Math.max(0, Math.min(FloorCount - 1, Floor))];
            switch (Stage)
            {
                case "rebar": return Cycle.rebar;
                case "concrete": return Cycle.concrete;
                case "core": return Cycle.core;
                case "mep": return Cycle.mep;
                case "facade": return Cycle.facade;
                case "interior": return Cycle.interior;
                default: return [Cycle.start, Cycle.start + Cycle.duration];
            }
        },
        ProgressAt: (Time) =>
        {
            const Built = FloorCycles.filter(Cycle => Time >= Cycle.concrete[1]).length;
            return { builtFloors: Built, totalFloors: FloorCount, fraction: ClampUnit(Built / FloorCount) };
        }
    };
}

export function DescribeConstructionStage(Time)
{
    if (Time < 0.06) return "Site mobilisation";
    if (Time < 0.14) return "Excavation and piling";
    if (Time < 0.21) return "Foundation and raft";
    if (Time < 0.64) return "Superstructure rising";
    if (Time < 0.74) return "Envelope follow-on";
    if (Time < 0.86) return "Systems and fit-out";
    if (Time < 0.96) return "Roof plant and landscape";
    if (Time < 1) return "Commissioning";
    return "Complete";
}

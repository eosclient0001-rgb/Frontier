/*============================================================================================================================================
                                                          PRESENTATIONFILTER.JS
============================================================================================================================================*/
// 🧩 Shared visibility and shading decision for the WebGL viewport and the CPU evidence rasterizer.

import { EvaluateReveal, EvaluateDamagedOut, EvaluateSoot } from "../blueprint/PrimitiveLedger.js";

export const DEFAULT_SYSTEMS = {
    structure: true,
    rebar: true,
    envelope: true,
    lobby: true,
    roof: true,
    interior: true,
    mep: true,
    site: true,
    construction: true,
    debris: true
};

export function EvaluatePresentation(Primitive, View)
{
    if (View.systems && View.systems[Primitive.system] === false) return null;
    if (View.hiddenBuildings && View.hiddenBuildings.has(Primitive.building)) return null;
    if (View.isolateFloor !== null && View.isolateFloor !== undefined)
    {
        if (Primitive.building >= 0 && Primitive.system !== "site" && Primitive.system !== "construction" && Primitive.floor !== View.isolateFloor) return null;
    }
    if (View.onlyBuilding !== null && View.onlyBuilding !== undefined && Primitive.building !== -1 && Primitive.building !== View.onlyBuilding) return null;

    // 📝 Reinforcement is cast inside concrete: it is hidden in a finished, undamaged building and revealed by
    //    construction sequencing, a cutaway section or blast damage.
    const Finished = (View.time ?? 1) >= 0.93 && (View.damage ?? 0) < 0.12;
    if (Primitive.system === "rebar" && Finished && !View.revealRebar) return null;

    const Damage = View.damage ?? 0;
    // 📝 Blast debris belongs to the ruined city only: it is not part of the intact or under-construction states.
    if (Primitive.system === "debris" && Damage < 0.12) return null;
    if (EvaluateDamagedOut(Primitive, Damage)) return null;
    const Reveal = EvaluateReveal(Primitive, View.time ?? 1);
    if (Reveal <= 0.001) return null;
    return { reveal: Reveal, soot: EvaluateSoot(Primitive, Damage) };
}

export function CountVisible(Primitives, View)
{
    let Visible = 0, Hidden = 0;
    for (const Primitive of Primitives)
    {
        if (EvaluatePresentation(Primitive, View)) ++Visible;
        else ++Hidden;
    }
    return { visible: Visible, hidden: Hidden };
}

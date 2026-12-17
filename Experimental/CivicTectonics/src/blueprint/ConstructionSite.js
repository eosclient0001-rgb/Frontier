/*============================================================================================================================================
                                                          CONSTRUCTIONSITE.JS
============================================================================================================================================*/
// 🧩 Tower crane, climbing scaffold, hoarding, site cabins, spoil, rebar bundles and the excavator window.

function EmitTowerCrane(Context) {
    const { Building, Ledger, Schedule, Random } = Context;
    const BaseX = Building.width / 2 + 3.0;
    const BaseZ = -Building.depth / 2 - 2.0;
    const TopY = Building.height + 10.5;
    const Segments = Math.max(8, Math.ceil(TopY / 2.4));
    const SegmentHeight = TopY / Segments;
    const Size = 0.55;
    const EndTime = 0.955;

    Ledger.Box("concreteFoundation", [BaseX, 0.25, BaseZ], [3.2, 0.9, 3.2], {
        system: "construction", floor: -1, stage: "crane", t0: 0.02, t1: 0.08, reveal: "pop", presence: "during", tEnd: EndTime, fragility: Infinity
    });

    for (let Segment = 0; Segment < Segments; ++Segment) {
        const Start = 0.05 + Segment * 0.038;
        const Height = SegmentHeight;
        const Y = 0.7 + Segment * SegmentHeight + Height / 2;
        for (const [OffsetX, OffsetZ] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            Ledger.Box("safetyYellow", [BaseX + OffsetX * Size / 2, Y, BaseZ + OffsetZ * Size / 2], [0.09, Height, 0.09], {
                system: "construction", floor: -1, stage: "crane", t0: Start, t1: Start + 0.03, reveal: "growY",
                presence: "during", tEnd: EndTime, fragility: Infinity
            });
        }
        if (Segment % 2 === 0) {
            Ledger.Box("safetyYellow", [BaseX, Y, BaseZ], [Size, 0.07, 0.07], {
                system: "construction", floor: -1, stage: "crane", t0: Start, t1: Start + 0.03, reveal: "pop", presence: "during", tEnd: EndTime, fragility: Infinity
            });
            Ledger.Box("safetyYellow", [BaseX, Y, BaseZ], [0.07, 0.07, Size], {
                system: "construction", floor: -1, stage: "crane", t0: Start, t1: Start + 0.03, reveal: "pop", presence: "during", tEnd: EndTime, fragility: Infinity
            });
        }
    }

    // 📝 A `during` window on the crane mast cannot be scheduled per segment with the shared ledger helper, so the
    //    final removal is carried by this dedicated marker band which hides the crane at handover.
    const JibY = TopY + 0.5;
    Ledger.Box("safetyYellow", [BaseX, JibY, BaseZ - 7.5], [0.42, 0.42, 21.5], {
        system: "construction", floor: -1, stage: "crane", t0: 0.5, t1: 0.56, reveal: "pop", presence: "during", tEnd: EndTime, fragility: Infinity
    });
    Ledger.Box("safetyYellow", [BaseX, JibY, BaseZ + 4.5], [0.42, 0.36, 8.2], {
        system: "construction", floor: -1, stage: "crane", t0: 0.5, t1: 0.56, reveal: "pop", presence: "during", tEnd: EndTime, fragility: Infinity
    });
    Ledger.Box("concreteFoundation", [BaseX, JibY - 0.25, BaseZ + 8.3], [0.9, 1.1, 1.7], {
        system: "construction", floor: -1, stage: "crane", t0: 0.51, t1: 0.57, reveal: "pop", presence: "during", tEnd: EndTime, fragility: Infinity
    });
    Ledger.Box("mullion", [BaseX, JibY + 0.9, BaseZ - 0.6], [0.9, 0.9, 1.4], {
        system: "construction", floor: -1, stage: "crane", t0: 0.52, t1: 0.58, reveal: "pop", presence: "during", tEnd: EndTime, fragility: Infinity
    });
    Ledger.Segment("mullion", [BaseX, JibY - 0.5, BaseZ - 7.6], [BaseX, JibY - 9.5, BaseZ - 7.6], 0.035, {
        system: "construction", floor: -1, stage: "crane", t0: 0.56, t1: 0.6, reveal: "growY", presence: "during", tEnd: EndTime, fragility: Infinity
    });
    Ledger.Box("darkMetal", [BaseX, JibY - 9.9, BaseZ - 7.6], [0.4, 0.5, 0.4], {
        system: "construction", floor: -1, stage: "crane", t0: 0.57, t1: 0.61, reveal: "pop", presence: "during", tEnd: EndTime, fragility: Infinity
    });
    Ledger.Sphere("beacons", [BaseX, JibY + 1.1, BaseZ], [0.3, 0.3, 0.3], {
        system: "construction", floor: -1, stage: "crane", t0: 0.54, t1: 0.6, reveal: "pop", presence: "during", tEnd: EndTime, fragility: Infinity
    });
}

function EmitScaffold(Context) {
    const { Building, Ledger, Schedule, Random } = Context;
    if (Building.detailTier === "distant") return;
    const Sides = [
        { x: 0, z: -Building.depth / 2 - 0.7, width: Building.width, along: "x" },
        { x: -Building.width / 2 - 0.7, z: 0, depth: Building.depth, along: "z" }
    ];
    for (const Side of Sides) {
        const Length = Side.along === "x" ? Side.width : Side.depth;
        const Poles = Math.max(3, Math.round(Length / 2.6));
        for (let Floor = 0; Floor < Building.floors; ++Floor) {
            const Start = Schedule.For(Floor, "concrete")[0];
            const End = Schedule.For(Floor, "facade")[1];
            for (let Pole = 0; Pole <= Poles; ++Pole) {
                const Fraction = Pole / Poles;
                const Offset = -Length / 2 + Length * Fraction;
                const X = Side.along === "x" ? Offset : Side.x;
                const Z = Side.along === "x" ? Side.z : Offset;
                Ledger.Box("scaffolding", [X, Building.levels[Floor] + 1.6, Z], [0.06, 3.2, 0.06], {
                    system: "construction", floor: Floor, stage: "scaffold", t0: Start, t1: Start + 0.03,
                    reveal: "growY", presence: "during", tEnd: End, fragility: Infinity
                });
            }
            for (const Height of [0.55, 1.9, 3.05]) {
                Ledger.Box("scaffolding", Side.along === "x" ? [Side.x, Building.levels[Floor] + Height, Side.z] : [Side.x, Building.levels[Floor] + Height, Side.z], Side.along === "x" ? [Length, 0.055, 0.055] : [0.055, 0.055, Length], {
                    system: "construction", floor: Floor, stage: "scaffold", t0: Start + 0.01, t1: Start + 0.04,
                    reveal: "growY", presence: "during", tEnd: End, fragility: Infinity
                });
            }
            Ledger.Box("wood", [Side.x, Building.levels[Floor] + 0.06, Side.z], Side.along === "x" ? [Length, 0.06, 1.0] : [1.0, 0.06, Length], {
                system: "construction", floor: Floor, stage: "scaffold", t0: Start + 0.015, t1: Start + 0.045,
                reveal: "pop", presence: "during", tEnd: End, fragility: Infinity, shade: 0.9
            });
        }
    }
}

function EmitHoarding(Context) {
    const { Building, Ledger, Random } = Context;
    const PadHalf = Context.City.padSize / 2 - 0.4;
    const GateWidth = 7.0;
    const Sides = [
        { x: 0, z: -PadHalf, along: "x" },
        { x: 0, z: PadHalf, along: "x" },
        { x: -PadHalf, z: 0, along: "z" },
        { x: PadHalf, z: 0, along: "z" }
    ];
    for (const Side of Sides) {
        const Length = Context.City.padSize - 0.8;
        const Panels = Math.max(4, Math.round(Length / 2.4));
        for (let Panel = 0; Panel < Panels; ++Panel) {
            const Fraction = (Panel + 0.5) / Panels;
            const Offset = -Length / 2 + Length * Fraction;
            if (Side.along === "x" && Side.z < 0 && Math.abs(Offset) < GateWidth / 2) continue;
            const X = Side.along === "x" ? Offset : Side.x;
            const Z = Side.along === "x" ? Side.z : Offset;
            Ledger.Box("hoarding", [X, 1.15, Z], [Side.along === "x" ? Length / Panels - 0.04 : 0.06, 2.3, Side.along === "x" ? 0.06 : Length / Panels - 0.04], {
                system: "construction", floor: -1, stage: "hoarding", t0: 0.0, t1: 0.05, reveal: "growY",
                presence: "during", tEnd: 0.93, fragility: Infinity, shade: Random.Range(0.9, 1.06)
            });
        }
    }
    for (const Side of [-1, 1]) {
        Ledger.Box("safetyYellow", [Side * (GateWidth / 2 + 0.2), 1.6, -PadHalf], [0.18, 3.2, 0.18], {
            system: "construction", floor: -1, stage: "hoarding", t0: 0.0, t1: 0.04, reveal: "growY", presence: "during", tEnd: 0.93, fragility: Infinity
        });
    }
}

function EmitSiteFacilities(Context) {
    const { Building, Ledger, City } = Context;
    const PadHalf = City.padSize / 2 - 3.0;
    const CabinX = Building.width / 2 + 5.4, CabinZ = City.padSize / 2 - 4.5;
    for (let Cabin = 0; Cabin < 2; ++Cabin) {
        const X = Cabin % 2 === 0 ? CabinX : CabinX + 2.6;
        const Z = CabinZ - (Cabin % 2) * 2.4;
        Ledger.Box("metalPanelPale", [X, 1.35, Z], [5.2, 2.5, 2.2], {
            system: "construction", floor: -1, stage: "site", t0: 0.01, t1: 0.06, reveal: "pop", presence: "during", tEnd: 0.92, fragility: Infinity
        });
        Ledger.Box("mullion", [X, 1.7, Z - 1.14], [1.4, 0.9, 0.05], {
            system: "construction", floor: -1, stage: "site", t0: 0.02, t1: 0.07, reveal: "pop", presence: "during", tEnd: 0.92, fragility: Infinity
        });
        Ledger.Box("darkMetal", [X, 2.75, Z], [5.4, 0.14, 2.4], {
            system: "construction", floor: -1, stage: "site", t0: 0.02, t1: 0.07, reveal: "pop", presence: "during", tEnd: 0.92, fragility: Infinity
        });
    }

    for (let Pile = 0; Pile < 3; ++Pile) {
        const X = -CabinX - 2.0 + Pile * 1.4;
        const Z = -City.padSize / 2 + 4.0;
        for (let Bar = 0; Bar < 6; ++Bar) {
            Ledger.Segment("rebar", [X - 3.0, 0.24 + Bar * 0.045, Z + Bar * 0.13], [X + 3.0, 0.24 + Bar * 0.045, Z + Bar * 0.13], 0.025, {
                system: "construction", floor: -1, stage: "site", t0: 0.04, t1: 0.08, reveal: "pop", presence: "during", tEnd: 0.92, fragility: Infinity
            });
        }
    }

    for (let Pallet = 0; Pallet < 4; ++Pallet) {
        const X = -City.padSize / 2 + 5.0 + (Pallet % 2) * 2.2;
        const Z = -City.padSize / 2 + 8.0 + Math.floor(Pallet / 2) * 2.0;
        Ledger.Box("wood", [X, 0.15, Z], [1.6, 0.14, 1.2], {
            system: "construction", floor: -1, stage: "site", t0: 0.03, t1: 0.07, reveal: "pop", presence: "during", tEnd: 0.92, fragility: Infinity, shade: 0.9
        });
        Ledger.Box("concreteWall", [X, 0.85, Z], [1.4, 1.35, 1.0], {
            system: "construction", floor: -1, stage: "site", t0: 0.032, t1: 0.075, reveal: "pop", presence: "during", tEnd: 0.92, fragility: Infinity, shade: 0.94
        });
    }

    Ledger.Box("safetyYellow", [-CabinX + 1.2, 0.65, City.padSize / 2 - 6.4], [2.0, 1.2, 1.1], {
        system: "construction", floor: -1, stage: "site", t0: 0.02, t1: 0.06, reveal: "pop", presence: "during", tEnd: 0.92, fragility: Infinity
    });
    Ledger.Box("darkMetal", [-CabinX + 1.2, 1.32, City.padSize / 2 - 6.4], [2.1, 0.12, 1.2], {
        system: "construction", floor: -1, stage: "site", t0: 0.025, t1: 0.065, reveal: "pop", presence: "during", tEnd: 0.92, fragility: Infinity
    });

    const ExcavatorX = -City.padSize / 2 + 6.5, ExcavatorZ = City.padSize / 2 - 8.0;
    Ledger.Box("rubber", [ExcavatorX, 0.4, ExcavatorZ], [3.6, 0.5, 1.8], {
        system: "construction", floor: -1, stage: "excavation", t0: 0.015, t1: 0.05, reveal: "pop", presence: "during", tEnd: 0.18, fragility: Infinity
    });
    Ledger.Box("safetyYellow", [ExcavatorX - 0.6, 1.15, ExcavatorZ], [1.7, 1.1, 1.5], {
        system: "construction", floor: -1, stage: "excavation", t0: 0.018, t1: 0.055, reveal: "pop", presence: "during", tEnd: 0.18, fragility: Infinity
    });
    Ledger.Segment("safetyYellow", [ExcavatorX + 0.2, 1.4, ExcavatorZ], [ExcavatorX + 2.7, 3.1, ExcavatorZ], 0.13, {
        system: "construction", floor: -1, stage: "excavation", t0: 0.02, t1: 0.06, reveal: "pop", presence: "during", tEnd: 0.18, fragility: Infinity
    });
    Ledger.Segment("safetyYellow", [ExcavatorX + 2.7, 3.1, ExcavatorZ], [ExcavatorX + 4.2, 1.3, ExcavatorZ], 0.11, {
        system: "construction", floor: -1, stage: "excavation", t0: 0.022, t1: 0.062, reveal: "pop", presence: "during", tEnd: 0.18, fragility: Infinity
    });
    Ledger.Box("darkMetal", [ExcavatorX + 4.2, 1.0, ExcavatorZ], [0.8, 0.7, 0.9], {
        system: "construction", floor: -1, stage: "excavation", t0: 0.024, t1: 0.064, reveal: "pop", presence: "during", tEnd: 0.18, fragility: Infinity
    });
}

export function RaiseConstructionSite(Context) {
    EmitTowerCrane(Context);
    EmitScaffold(Context);
    EmitHoarding(Context);
    EmitSiteFacilities(Context);
    return { siteCrane: true };
}

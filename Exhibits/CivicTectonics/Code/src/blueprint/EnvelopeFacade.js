/*============================================================================================================================================
                                                          ENVELOPEFACADE.JS
============================================================================================================================================*/
// 🧩 Four modern envelope systems with mullions, spandrels, stone ribbons, panel grids, fins, balconies and a lit crown.

const FACADE_PLANE_OFFSET = 0.16;

function BuildFrames(Width, Depth)
{
    const HalfWidth = Width / 2, HalfDepth = Depth / 2;
    const Definitions = [
        { normal: [0, -1], origin: [HalfWidth, -HalfDepth], length: Width, name: "front" },
        { normal: [1, 0], origin: [HalfWidth, HalfDepth], length: Depth, name: "right" },
        { normal: [0, 1], origin: [-HalfWidth, HalfDepth], length: Width, name: "back" },
        { normal: [-1, 0], origin: [-HalfWidth, -HalfDepth], length: Depth, name: "left" }
    ];
    return Definitions.map((Definition) =>
    {
        const Yaw = Math.atan2(Definition.normal[0], Definition.normal[1]);
        const TangentX = Math.cos(Yaw), TangentZ = -Math.sin(Yaw);
        return {
            ...Definition,
            yaw: Yaw,
            tangent: [TangentX, TangentZ],
            Point: (Along, Offset) => [
                Definition.origin[0] + TangentX * Along + Definition.normal[0] * Offset,
                Definition.origin[1] + TangentZ * Along + Definition.normal[1] * Offset
            ],
            Mid: (Along, Offset) => [
                Definition.origin[0] + TangentX * Along + Definition.normal[0] * Offset,
                Definition.origin[1] + TangentZ * Along + Definition.normal[1] * Offset
            ]
        };
    });
}

function EmitBand(Context, Frame, Floor, BandHeight, BandDepth, Surface, Offset, Window, Cover = 1.0)
{
    const { Ledger, Building, Random } = Context;
    const Footprint = Building.footprintAt(Floor);
    const Length = Frame.name === "front" || Frame.name === "back" ? Footprint.width : Footprint.depth;
    const Position = Frame.Point(Length / 2, Offset);
    Ledger.Box(Surface, [Position[0], Building.levels[Floor + 1] - BandHeight / 2, Position[1]], [Length * Cover, BandHeight, BandDepth], {
        system: "envelope", floor: Floor, stage: "facade", t0: Window[0], t1: Window[1], reveal: "pop",
        rotation: [0, Frame.yaw, 0], shade: Random.Range(0.94, 1.05)
    });
}

function EmitCurtainBay(Context, Frame, Footprint, Floor, BayStart, BayWidth, Options)
{
    const { Ledger, Building, Schedule, Random } = Context;
    const Window = Schedule.For(Floor, "facade");
    const Base = Building.levels[Floor], Top = Building.levels[Floor + 1];
    const Height = Top - Base;
    const SurfaceTone = Random.Range(0.93, 1.05);
    const GlassOffset = Options.glassOffset ?? FACADE_PLANE_OFFSET + 0.05;
    const MullionSurface = Options.mullionSurface || "mullion";

    const MullionPosition = Frame.Point(BayStart, FACADE_PLANE_OFFSET);
    Ledger.Box(MullionSurface, [MullionPosition[0], Base + Height / 2, MullionPosition[1]], [0.09, Height, Options.mullionDepth ?? 0.24], {
        system: "envelope", floor: Floor, stage: "facade", t0: Window[0], t1: Window[1], reveal: "growY",
        rotation: [0, Frame.yaw, 0], shade: SurfaceTone
    });

    const GlassPosition = Frame.Point(BayStart + BayWidth / 2, GlassOffset);
    const GlassHeight = Height - (Options.spandrelHeight ?? 0.62) - 0.24;
    Ledger.Box(Options.glassSurface || "glass", [GlassPosition[0], Base + 0.26 + GlassHeight / 2, GlassPosition[1]], [BayWidth - 0.09, GlassHeight, 0.035], {
        system: "envelope", floor: Floor, stage: "facade", t0: Window[0] + 0.015, t1: Window[1], reveal: "pop",
        rotation: [0, Frame.yaw, 0], shade: Random.Range(0.9, 1.12), fragility: Options.glassFragility ?? 0.055
    });

    const SpandrelPosition = Frame.Point(BayStart + BayWidth / 2, FACADE_PLANE_OFFSET + 0.04);
    Ledger.Box(Options.spandrelSurface || "metalPanel", [SpandrelPosition[0], Base + 0.33, SpandrelPosition[1]], [BayWidth - 0.02, 0.6, 0.16], {
        system: "envelope", floor: Floor, stage: "facade", t0: Window[0], t1: Window[1], reveal: "pop",
        rotation: [0, Frame.yaw, 0], shade: SurfaceTone
    });

    if (Options.transom)
    {
        const TransomPosition = Frame.Point(BayStart + BayWidth / 2, FACADE_PLANE_OFFSET + 0.02);
        Ledger.Box(MullionSurface, [TransomPosition[0], Base + Options.transom, TransomPosition[1]], [BayWidth, 0.075, 0.2], {
            system: "envelope", floor: Floor, stage: "facade", t0: Window[0] + 0.01, t1: Window[1], reveal: "pop",
            rotation: [0, Frame.yaw, 0], shade: SurfaceTone
        });
    }

    if (Options.finDepth)
    {
        const FinPosition = Frame.Point(BayStart + BayWidth * 0.5, FACADE_PLANE_OFFSET + Options.finDepth / 2 + 0.02);
        Ledger.Box("mullion", [FinPosition[0], Base + (Height + 0.9) / 2, FinPosition[1]], [0.1, Height + 0.9, Options.finDepth], {
            system: "envelope", floor: Floor, stage: "facade", t0: Window[0] + 0.01, t1: Window[1], reveal: "growY",
            rotation: [Options.finTilt ?? 0.06, Frame.yaw, 0], shade: SurfaceTone
        });
    }
}

function EmitPanelGrid(Context, Frame, Footprint, Floor, BayWidth)
{
    const { Ledger, Building, Schedule, Random } = Context;
    const Window = Schedule.For(Floor, "facade");
    const Base = Building.levels[Floor], Top = Building.levels[Floor + 1];
    const Height = Top - Base;
    const Length = Frame.name === "front" || Frame.name === "back" ? Footprint.width : Footprint.depth;
    const Bays = Math.max(1, Math.round(Length / BayWidth));
    const ActualBay = Length / Bays;
    const Rows = 2;
    const RowHeight = (Height - 0.55) / Rows;
    const WindowEvery = 2;

    for (let Bay = 0; Bay < Bays; ++Bay)
    {
        const IsWindowBay = Bay % WindowEvery === 0;
        for (let Row = 0; Row < Rows; ++Row)
        {
            const CentreAlong = ActualBay * (Bay + 0.5);
            const CentreY = Base + 0.5 + RowHeight * (Row + 0.5);
            const Position = Frame.Point(CentreAlong, FACADE_PLANE_OFFSET + 0.05);
            if (IsWindowBay && Row === 0)
            {
                const RevealPosition = Frame.Point(CentreAlong, FACADE_PLANE_OFFSET + 0.02);
                Ledger.Box("darkMetal", [RevealPosition[0], CentreY, RevealPosition[1]], [ActualBay * 0.62, RowHeight * 0.78, 0.3], {
                    system: "envelope", floor: Floor, stage: "facade", t0: Window[0], t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
                });
                const GlassPosition = Frame.Point(CentreAlong, FACADE_PLANE_OFFSET - 0.04);
                Ledger.Box("glass", [GlassPosition[0], CentreY, GlassPosition[1]], [ActualBay * 0.52, RowHeight * 0.68, 0.04], {
                    system: "envelope", floor: Floor, stage: "facade", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop",
                    rotation: [0, Frame.yaw, 0], shade: Random.Range(0.86, 1.14), fragility: 0.06
                });
            }
            else
            {
                Ledger.Box(Random.Chance(0.5) ? "metalPanel" : "metalPanelPale", [Position[0], CentreY, Position[1]], [ActualBay - 0.05, RowHeight - 0.05, 0.12], {
                    system: "envelope", floor: Floor, stage: "facade", t0: Window[0], t1: Window[1], reveal: "pop",
                    rotation: [0, Frame.yaw, 0], shade: Random.Range(0.9, 1.07)
                });
            }
        }
        const MullionPosition = Frame.Point(ActualBay * Bay, FACADE_PLANE_OFFSET + 0.08);
        Ledger.Box("darkMetal", [MullionPosition[0], Base + Height / 2, MullionPosition[1]], [0.1, Height, 0.28], {
            system: "envelope", floor: Floor, stage: "facade", t0: Window[0], t1: Window[1], reveal: "growY", rotation: [0, Frame.yaw, 0]
        });
    }
}

function EmitLobbyGlazing(Context, Frame, Footprint)
{
    const { Ledger, Building, Schedule, Random } = Context;
    const Window = Schedule.For(0, "facade");
    const Height = Building.lobbyHeight;
    const Length = Frame.name === "front" || Frame.name === "back" ? Footprint.width : Footprint.depth;
    const BayWidth = 2.15;
    const Bays = Math.max(1, Math.round(Length / BayWidth));
    const ActualBay = Length / Bays;
    const IsEntrance = Frame.name === "front";
    const EntranceHalf = Building.entranceWidth / 2;

    for (let Bay = 0; Bay < Bays; ++Bay)
    {
        const Along = ActualBay * (Bay + 0.5);
        const IsDoorBay = IsEntrance && Math.abs(Along - Length / 2) < EntranceHalf;
        if (IsDoorBay) continue;
        const Position = Frame.Point(Along, FACADE_PLANE_OFFSET);
        Ledger.Box("glassLobby", [Position[0], 0.55 + (Height - 0.9) / 2, Position[1]], [ActualBay - 0.1, Height - 0.9, 0.04], {
            system: "envelope", floor: 0, stage: "facade", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop",
            rotation: [0, Frame.yaw, 0], shade: Random.Range(0.9, 1.08), fragility: 0.09
        });
        const MullionPosition = Frame.Point(ActualBay * Bay, FACADE_PLANE_OFFSET);
        Ledger.Box("mullion", [MullionPosition[0], Height / 2, MullionPosition[1]], [0.12, Height, 0.3], {
            system: "envelope", floor: 0, stage: "facade", t0: Window[0], t1: Window[1], reveal: "growY", rotation: [0, Frame.yaw, 0]
        });
    }

    const SillPosition = Frame.Point(Length / 2, FACADE_PLANE_OFFSET);
    Ledger.Box("stoneBand", [SillPosition[0], 0.28, SillPosition[1]], [Length, 0.55, 0.42], {
        system: "envelope", floor: 0, stage: "facade", t0: Window[0], t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
    });
    Ledger.Box("mullion", [SillPosition[0], Height - 0.32, SillPosition[1]], [Length, 0.32, 0.34], {
        system: "envelope", floor: 0, stage: "facade", t0: Window[0], t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
    });

    if (IsEntrance)
    {
        const DoorPosition = Frame.Point(Length / 2, FACADE_PLANE_OFFSET);
        Ledger.Box("darkMetal", [DoorPosition[0], 2.55, DoorPosition[1]], [EntranceHalf * 2 + 0.3, 4.1, 0.16], {
            system: "envelope", floor: 0, stage: "facade", t0: Window[0] + 0.01, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
        });
        for (let Leaf = 0; Leaf < 4; ++Leaf)
        {
            const Offset = (Leaf - 1.5) * (EntranceHalf / 2);
            const LeafPosition = Frame.Point(Length / 2 + Offset, FACADE_PLANE_OFFSET + 0.06);
            Ledger.Box("glassLobby", [LeafPosition[0], 2.45, LeafPosition[1]], [EntranceHalf / 2 - 0.12, 3.7, 0.05], {
                system: "envelope", floor: 0, stage: "facade", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0], fragility: 0.08
            });
        }
        const HeaderPosition = Frame.Point(Length / 2, FACADE_PLANE_OFFSET + 0.1);
        Ledger.Box("mullion", [HeaderPosition[0], 4.72, HeaderPosition[1]], [EntranceHalf * 2 + 0.4, 0.24, 0.4], {
            system: "envelope", floor: 0, stage: "facade", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
        });
    }
}

function EmitBalcony(Context, Frame, Footprint, Floor, AlongCentre)
{
    const { Ledger, Building, Schedule, Random } = Context;
    const Window = Schedule.For(Floor, "facade");
    const Elevation = Building.levels[Floor + 1];
    const Width = 3.7, Depth = 1.55;
    const Position = Frame.Point(AlongCentre, FACADE_PLANE_OFFSET + Depth / 2);
    Ledger.Box("concreteSoffit", [Position[0], Elevation - 0.16, Position[1]], [Width, 0.2, Depth], {
        system: "envelope", floor: Floor, stage: "facade", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
    });
    const RailPosition = Frame.Point(AlongCentre, FACADE_PLANE_OFFSET + Depth - 0.06);
    Ledger.Box("glassBalustrade", [RailPosition[0], Elevation + 0.53, RailPosition[1]], [Width - 0.16, 1.02, 0.03], {
        system: "envelope", floor: Floor, stage: "facade", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0], fragility: 0.08
    });
    const CapPosition = Frame.Point(AlongCentre, FACADE_PLANE_OFFSET + Depth - 0.06);
    Ledger.Box("mullionLight", [CapPosition[0], Elevation + 1.06, CapPosition[1]], [Width - 0.1, 0.06, 0.09], {
        system: "envelope", floor: Floor, stage: "facade", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
    });
    const PlanterPosition = Frame.Point(AlongCentre + Width * 0.32, FACADE_PLANE_OFFSET + Depth - 0.3);
    Ledger.Box("concreteWall", [PlanterPosition[0], Elevation + 0.2, PlanterPosition[1]], [0.75, 0.45, 0.5], {
        system: "envelope", floor: Floor, stage: "facade", t0: Window[0] + 0.05, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
    });
    Ledger.Sphere("foliage", [PlanterPosition[0], Elevation + 0.62, PlanterPosition[1]], [0.8, 0.65, 0.8], {
        system: "envelope", floor: Floor, stage: "facade", t0: Window[0] + 0.06, t1: Window[1], reveal: "pop", shade: Random.Range(0.85, 1.1)
    });
}

function EmitCrown(Context, Frame, Footprint, Floor)
{
    const { Ledger, Building, Schedule, Random } = Context;
    const Window = Schedule.roof;
    const Length = Frame.name === "front" || Frame.name === "back" ? Footprint.width : Footprint.depth;
    const Elevation = Building.levels[Floor + 1];
    const LightPosition = Frame.Point(Length / 2, FACADE_PLANE_OFFSET + 0.1);
    Ledger.Box("lightCool", [LightPosition[0], Elevation + 0.05, LightPosition[1]], [Length - 0.8, 0.09, 0.14], {
        system: "roof", floor: Floor, stage: "roof", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
    });

    if (Frame.name === "front")
    {
        const SignPosition = Frame.Point(Length / 2, FACADE_PLANE_OFFSET + 0.35);
        Ledger.Box("darkMetal", [SignPosition[0], Elevation + 1.8, SignPosition[1]], [Math.min(9, Length * 0.4), 0.9, 0.16], {
            system: "roof", floor: Floor, stage: "roof", t0: Window[0] + 0.03, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
        });
        Ledger.Box("signage", [SignPosition[0], Elevation + 1.8, SignPosition[1] + 0.1], [Math.min(8.2, Length * 0.36), 0.46, 0.04], {
            system: "roof", floor: Floor, stage: "roof", t0: Window[0] + 0.04, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0]
        });
    }

    const CapPosition = Frame.Point(Length / 2, FACADE_PLANE_OFFSET);
    Ledger.Box("stoneBand", [CapPosition[0], Elevation + 0.32, CapPosition[1]], [Length, 0.2, 0.5], {
        system: "roof", floor: Floor, stage: "roof", t0: Window[0] + 0.02, t1: Window[1], reveal: "pop", rotation: [0, Frame.yaw, 0], shade: Random.Range(0.95, 1.05)
    });
}

export function RaiseEnvelope(Context)
{
    const { Building, Ledger, Schedule, Random } = Context;
    const Style = Building.style;
    const Detail = Building.detailTier;
    const BayWidth = Style === "panelGrid" ? 1.38 : (Detail === "distant" ? 2.15 : 1.72);

    for (let Floor = 0; Floor < Building.floors; ++Floor)
    {
        const Footprint = Building.footprintAt(Floor);
        const Frames = BuildFrames(Footprint.width, Footprint.depth);
        const Window = Schedule.For(Floor, "facade");
        const Base = Building.levels[Floor], Top = Building.levels[Floor + 1];
        const Height = Top - Base;

        for (const Frame of Frames)
        {
            const Length = Frame.name === "front" || Frame.name === "back" ? Footprint.width : Footprint.depth;
            if (Floor === 0)
            {
                EmitLobbyGlazing(Context, Frame, Footprint);
                continue;
            }

            const Bays = Math.max(1, Math.round(Length / BayWidth));
            const ActualBay = Length / Bays;

            if (Style === "panelGrid")
            {
                EmitPanelGrid(Context, Frame, Footprint, Floor, ActualBay);
                EmitBand(Context, Frame, Floor, 0.55, 0.48, "stoneBand", FACADE_PLANE_OFFSET + 0.02, Window);
                continue;
            }

            for (let Bay = 0; Bay < Bays; ++Bay)
            {
                if (Style === "curtainGlass")
                {
                    EmitCurtainBay(Context, Frame, Footprint, Floor, ActualBay * Bay, ActualBay, { transom: Height * 0.62 });
                }
                else if (Style === "finnedTower")
                {
                    EmitCurtainBay(Context, Frame, Footprint, Floor, ActualBay * Bay, ActualBay, {
                        transom: Height * 0.55, finDepth: Bay % 2 === 0 ? (Detail === "distant" ? 0.3 : 0.58) : 0, finTilt: 0.07,
                        spandrelSurface: "darkMetal", mullionSurface: "mullion"
                    });
                }
                else
                {
                    EmitCurtainBay(Context, Frame, Footprint, Floor, ActualBay * Bay, ActualBay, {
                        transom: 1.25, spandrelHeight: 0.98, spandrelSurface: "stoneBand", mullionSurface: "mullionLight",
                        glassOffset: FACADE_PLANE_OFFSET - 0.05, mullionDepth: 0.42
                    });
                }
            }

            if (Style === "ribbonStone")
            {
                EmitBand(Context, Frame, Floor, 0.95, 0.55, "stoneBand", FACADE_PLANE_OFFSET + 0.12, Window);
                const Piers = Math.max(2, Math.round(Length / 5.4));
                for (let Pier = 0; Pier <= Piers; ++Pier)
                {
                    const Along = (Length / Piers) * Pier;
                    const PierPosition = Frame.Point(Math.min(Length - 0.2, Math.max(0.2, Along)), FACADE_PLANE_OFFSET + 0.08);
                    Ledger.Box("stoneBand", [PierPosition[0], Base + Height / 2, PierPosition[1]], [0.42, Height, 0.32], {
                        system: "envelope", floor: Floor, stage: "facade", t0: Window[0], t1: Window[1], reveal: "growY",
                        rotation: [0, Frame.yaw, 0], shade: Random.Range(0.94, 1.05)
                    });
                }
            }
            else if (Style === "curtainGlass" || Style === "finnedTower")
            {
                EmitBand(Context, Frame, Floor, 0.42, 0.3, Style === "finnedTower" ? "darkMetal" : "stoneBand", FACADE_PLANE_OFFSET, Window);
            }

            if (Floor === Building.floors - 1) EmitCrown(Context, Frame, Footprint, Floor);
        }

        const TerraceSide = Building.terraceSide > 0 ? 1 : 3;
        if (Building.floors > 7 && Floor > 2 && Floor < Building.floors - 2 && (Floor % 3 === 0))
        {
            const FootprintAtFloor = Building.footprintAt(Floor);
            const BalconyFrame = BuildFrames(FootprintAtFloor.width, FootprintAtFloor.depth)[TerraceSide];
            const BalconyLength = BalconyFrame.length;
            EmitBalcony(Context, BalconyFrame, FootprintAtFloor, Floor, BalconyLength * 0.5);
        }
    }

    const CrownFootprint = Building.footprintAt(Building.floors - 1);
    const CrownFrames = BuildFrames(CrownFootprint.width, CrownFootprint.depth);
    for (const Frame of CrownFrames)
    {
        const Length = Frame.name === "front" || Frame.name === "back" ? CrownFootprint.width : CrownFootprint.depth;
        if (Building.style === "finnedTower" || Building.style === "curtainGlass")
        {
            const Count = Math.max(2, Math.round(Length / (Detail === "distant" ? 2.4 : 1.7)));
            for (let Index = 0; Index <= Count; ++Index)
            {
                const Along = (Length / Count) * Index;
                const Position = Frame.Point(Math.min(Length - 0.1, Math.max(0.1, Along)), FACADE_PLANE_OFFSET + 0.3);
                Ledger.Box("mullionLight", [Position[0], Building.height + 1.3, Position[1]], [0.1, 3.1, 0.16], {
                    system: "roof", floor: Building.floors - 1, stage: "roof", t0: Schedule.roof[0] + 0.02, t1: Schedule.roof[1], reveal: "growY",
                    rotation: [0, Frame.yaw, 0], shade: Building.accentTone ?? 1
                });
            }
        }
    }
}

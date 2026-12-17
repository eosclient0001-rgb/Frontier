/*============================================================================================================================================
                                                          PRIMITIVELEDGER.JS
============================================================================================================================================*/
// 🧩 Append-only primitive ledger: every box, bar, pipe and rubble chunk carries its system, floor, schedule and blast metadata.

import { ClampUnit } from "./RandomSource.js";

const DEFAULT_FRAGILITY = {
    glass: 0.065,
    glassLobby: 0.085,
    glassBalustrade: 0.1,
    glassBroken: 0.04,
    mullion: 0.2,
    mullionLight: 0.22,
    metalPanel: 0.22,
    metalPanelPale: 0.24,
    concreteSlab: 0.72,
    concreteColumn: 0.8,
    concreteWall: 0.74,
    concreteSoffit: 0.65,
    concreteFoundation: 0.95,
    stoneBand: 0.5,
    plaster: 0.3,
    plasterWarm: 0.3,
    ceilingTile: 0.24,
    carpet: 0.3,
    wood: 0.26,
    darkWood: 0.26,
    furniture: 0.24,
    foliage: 0.11,
    trunk: 0.3,
    asphalt: 1.0,
    pavement: 1.0,
    carPaintPale: 0.22,
    carPaintDark: 0.22,
    carGlass: 0.08,
    lightWarm: 0.14,
    lightCool: 0.14,
    signage: 0.12,
    hoarding: 0.12,
    scaffolding: 0.1,
    safetyYellow: 0.16,
    galvanisedDuct: 0.2,
    darkMetal: 0.2,
    structuralSteel: 0.24,
    waterPipe: 0.2,
    drainPipe: 0.2,
    gasPipe: 0.2,
    firePipe: 0.2,
    conduit: 0.24,
    copper: 0.28,
    stoneFloor: 0.4,
    terrazzo: 0.4
};

const SYSTEM_FRAGILITY = {
    structure: 0.86,
    rebar: 4.0,
    envelope: 0.22,
    lobby: 0.3,
    roof: 0.3,
    interior: 0.3,
    mep: 0.22,
    site: 0.16,
    construction: 0.12,
    debris: 4.0
};

function ResolveFragility(SurfaceKey, System, Explicit)
{
    if (Explicit !== undefined && Explicit !== null) return Explicit;
    const BySurface = DEFAULT_FRAGILITY[SurfaceKey];
    if (BySurface !== undefined) return Math.min(BySurface, SYSTEM_FRAGILITY[System] ?? 1.0);
    return SYSTEM_FRAGILITY[System] ?? 0.5;
}

export function CreatePrimitiveLedger()
{
    const Primitives = [];
    let OriginX = 0, OriginZ = 0, OriginYaw = 0;
    let ActiveBuilding = -1;
    let ActiveHeight = 1;
    let ExposureProbe = () => 0;
    let TintProbe = () => 1;

    const TransformPoint = (LocalX, LocalZ) =>
    {
        const Cosine = Math.cos(OriginYaw), Sine = Math.sin(OriginYaw);
        return [OriginX + LocalX * Cosine + LocalZ * Sine, OriginZ - LocalX * Sine + LocalZ * Cosine];
    };

    const AttachSchedule = (Options) =>
    {
        const System = Options.system || "structure";
        return {
            system: System,
            floor: Options.floor ?? -1,
            stage: Options.stage || System,
            t0: Options.t0 ?? 0,
            t1: Options.t1 ?? 1,
            tEnd: Options.tEnd ?? (Options.presence === "during" ? (Options.t1 ?? 1) : Infinity),
            presence: Options.presence || "after",
            reveal: Options.reveal || "pop",
            fragility: ResolveFragility(Options.surface, System, Options.fragility),
            damageOnly: !!Options.damageOnly,
            damageAt: Options.damageAt ?? 0.1,
            exposureScale: Options.exposureScale ?? 1,
            shade: Options.shade ?? 1,
            meshTint: Options.meshTint ?? null
        };
    };

    const JitterFragility = (Primitive) =>
    {
        const Resistance = Primitive.fragility;
        if (!Number.isFinite(Resistance)) return Resistance;
        const X = Primitive.type === "segment" ? (Primitive.ax + Primitive.bx) * 0.5 : Primitive.x;
        const Z = Primitive.type === "segment" ? (Primitive.az + Primitive.bz) * 0.5 : Primitive.z;
        const Mix = Math.sin(X * 12.9898 + Z * 78.233 + Primitive.y * 37.719) * 43758.5453;
        const Fraction = Mix - Math.floor(Mix);
        return Resistance * (0.72 + 1.05 * Fraction);
    };

    const Register = (Primitive) =>
    {
        Primitive.fragility = JitterFragility(Primitive);
        const RegisterY = Primitive.type === "segment" ? (Primitive.ay + Primitive.by) * 0.5 : (Primitive.y ?? 0);
        Primitive.heightFraction = ActiveHeight > 0 ? ClampUnit(RegisterY / ActiveHeight) : 0;
        const Probe = ExposureProbe(Primitive);
        Primitive.exposure = ClampUnit(Probe * (Primitive.exposureScale ?? 1));
        const CollapseSeed = Math.sin((Primitive.building + 1) * 12.9898 + (Primitive.floor + 1) * 7.233) * 43758.5453;
        const Ragged = CollapseSeed - Math.floor(CollapseSeed);
        Primitive.collapseAt = ClampUnit(1 - (0.16 + 0.62 * Primitive.exposure) + (Ragged - 0.5) * 0.09);
        Primitive.shade = (Primitive.shade ?? 1) * TintProbe(Primitive);
        Primitives.push(Primitive);
        return Primitive;
    };

    return {
        Primitives,
        SetBuilding: (Index, WorldX, WorldZ, Yaw, Height = 1) =>
        {
            ActiveBuilding = Index;
            OriginX = WorldX;
            OriginZ = WorldZ;
            OriginYaw = Yaw;
            ActiveHeight = Height > 0.001 ? Height : 1;
        },
        SetProbes: (Exposure, Tint) =>
        {
            if (Exposure) ExposureProbe = Exposure;
            if (Tint) TintProbe = Tint;
        },
        Box: (Surface, Position, Size, Options = {}) =>
        {
            const [WorldX, WorldZ] = TransformPoint(Position[0], Position[2]);
            const Rotation = Options.rotation || Options.rot || [0, 0, 0];
            const Primitive = {
                type: "box",
                surface: Surface,
                building: ActiveBuilding,
                x: WorldX,
                y: Position[1],
                z: WorldZ,
                sx: Size[0],
                sy: Size[1],
                sz: Size[2],
                rx: Rotation[0],
                ry: Rotation[1] + OriginYaw,
                rz: Rotation[2],
                ...AttachSchedule({ ...Options, surface: Surface })
            };
            return Register(Primitive);
        },
        Segment: (Surface, Start, End, Radius, Options = {}) =>
        {
            const [StartX, StartZ] = TransformPoint(Start[0], Start[2]);
            const [EndX, EndZ] = TransformPoint(End[0], End[2]);
            const Primitive = {
                type: "segment",
                surface: Surface,
                building: ActiveBuilding,
                ax: StartX, ay: Start[1], az: StartZ,
                bx: EndX,   by: End[1],   bz: EndZ,
                radius: Radius,
                radialSegments: Options.radialSegments ?? 6,
                x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0, rx: 0, ry: 0, rz: 0,
                ...AttachSchedule({ ...Options, surface: Surface })
            };
            return Register(Primitive);
        },
        Sphere: (Surface, Position, Diameter, Options = {}) =>
        {
            const [WorldX, WorldZ] = TransformPoint(Position[0], Position[2]);
            const Primitive = {
                type: "sphere",
                surface: Surface,
                building: ActiveBuilding,
                x: WorldX,
                y: Position[1],
                z: WorldZ,
                sx: Diameter[0], sy: Diameter[1], sz: Diameter[2],
                rx: 0, ry: 0, rz: 0,
                ...AttachSchedule({ ...Options, surface: Surface })
            };
            return Register(Primitive);
        },
        Chunk: (Surface, Position, Size, Options = {}) =>
        {
            const [WorldX, WorldZ] = TransformPoint(Position[0], Position[2]);
            const Rotation = Options.rotation || [0, 0, 0];
            const Primitive = {
                type: "chunk",
                surface: Surface,
                building: ActiveBuilding,
                x: WorldX, y: Position[1], z: WorldZ,
                sx: Size[0], sy: Size[1], sz: Size[2],
                rx: Rotation[0],
                ry: Rotation[1] + OriginYaw,
                rz: Rotation[2],
                variant: Options.variant ?? 0,
                ...AttachSchedule({ ...Options, surface: Surface })
            };
            return Register(Primitive);
        }
    };
}

// 📝 Reveal evaluation is shared with the CPU evidence renderer so both presentations agree on staged state.
export function EvaluateReveal(Primitive, Time)
{
    if (Primitive.reveal === "static") return 1;
    if (Primitive.presence === "during")
    {
        const End = Primitive.tEnd ?? Primitive.t1;
        if (Time < Primitive.t0 || Time > End) return 0;
        const Rise = Math.max(1e-4, Primitive.t1 - Primitive.t0);
        return ClampUnit(Math.min((Time - Primitive.t0) / Rise, (End - Time) / 0.02, 1));
    }
    if (Time <= Primitive.t0) return 0;
    if (Time >= Primitive.t1) return 1;
    return ClampUnit((Time - Primitive.t0) / Math.max(1e-5, Primitive.t1 - Primitive.t0));
}

export function EvaluateDamagedOut(Primitive, Damage)
{
    if (Damage <= 0.0001) return false;
    if (Primitive.damageOnly) return Damage < Primitive.damageAt;
    const Height = Primitive.heightFraction ?? 0;
    const CollapseCut = Primitive.collapseAt ?? 1;
    // 📝 A reinforcement fringe survives one floor past the collapse line, which is what a torn slab edge exposes.
    if (Primitive.system === "rebar" && Height > CollapseCut && Height < CollapseCut + 0.055) return false;
    if (Damage > 0.5 && Primitive.system !== "debris" && Height > CollapseCut) return true;
    const Resistance = Primitive.fragility ?? 4;
    if (!Number.isFinite(Resistance)) return false;
    // 📝 Blast loading grows with height: upper floors lose cladding and slab edges first, which erodes the silhouette.
    const HeightBias = 1 + 2.4 * (Primitive.heightFraction ?? 0);
    return Damage * Primitive.exposure * HeightBias >= Resistance;
}

// 📝 Soot overlay darkens exposed material toward char without changing the batch material.
export function EvaluateSoot(Primitive, Damage)
{
    if (Damage <= 0) return 1;
    const Burn = ClampUnit(Damage * Primitive.exposure * (1 + 0.9 * (Primitive.heightFraction ?? 0)) * 1.15);
    return 1 - Burn * 0.72;
}

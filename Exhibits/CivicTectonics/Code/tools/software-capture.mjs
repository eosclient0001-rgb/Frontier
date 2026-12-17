/*============================================================================================================================================
                                                        SOFTWARE-CAPTURE.MJS
============================================================================================================================================*/
// 🧩 CPU primitive rasterizer used for retained geometry evidence when no GPU browser is available in the sandbox.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { GenerateCity } from "../src/blueprint/CityAssembly.js";
import { EvaluatePresentation } from "../src/presentation/PresentationFilter.js";
import { SURFACE_CATALOGUE } from "../src/blueprint/SurfaceCatalogue.js";
import { DEFAULT_SYSTEMS } from "../src/presentation/PresentationFilter.js";

const VIEW_OPTIONS = {
    exterior: { time: 1, damage: 0, label: "Hero tower, complete envelope" },
    cutaway: { time: 1, damage: 0, label: "Cutaway at the hero core" },
    construction: { time: 0.44, damage: 0, label: "Superstructure at 44% of schedule" },
    lobby: { time: 1, damage: 0, label: "Double-height lobby interior" },
    top: { time: 1, damage: 0, label: "Top floor lounge and terrace" },
    roof: { time: 1, damage: 0, label: "Roof plant and crown" },
    ruin: { time: 1, damage: 1.0, label: "Post-blast ruin study" },
    aerial: { time: 1, damage: 0, label: "District overview" },
    ruinDetail: { time: 1, damage: 1.0, label: "Torn slab edge and exposed reinforcement" }
};

function ParseArguments()
{
    const Options = { view: "exterior", width: 1440, height: 900, seed: 2437, grid: 3, blast: "edge", output: null };
    const Arguments = process.argv.slice(2);
    for (let Index = 0; Index < Arguments.length; ++Index)
    {
        const Key = Arguments[Index];
        const Value = Arguments[Index + 1];
        if (Key === "--view") { Options.view = Value; ++Index; }
        else if (Key === "--width") { Options.width = Number(Value); ++Index; }
        else if (Key === "--height") { Options.height = Number(Value); ++Index; }
        else if (Key === "--seed") { Options.seed = Number(Value); ++Index; }
        else if (Key === "--grid") { Options.grid = Number(Value); ++Index; }
        else if (Key === "--blast") { Options.blast = Value; ++Index; }
        else if (Key === "--output") { Options.output = Value; ++Index; }
        else if (Key === "--damage") { Options.damage = Number(Value); ++Index; }
        else if (Key === "--time") { Options.time = Number(Value); ++Index; }
        else if (Key === "--hide") { Options.hide = Value.split(","); ++Index; }
    }
    return Options;
}

function RotatePoint(Building, LocalX, LocalZ)
{
    const Cosine = Math.cos(Building.yaw), Sine = Math.sin(Building.yaw);
    return [Building.x + LocalX * Cosine + LocalZ * Sine, Building.z - LocalX * Sine + LocalZ * Cosine];
}

function ComposeCamera(Name, Data)
{
    const City = Data.city;
    const Hero = City.hero;
    const Local = (LocalX, LocalZ) => RotatePoint(Hero, LocalX, LocalZ);
    const W = Hero.width, D = Hero.depth, H = Hero.height;
    const TopFootprint = Hero.footprintAt(Hero.floors - 1);
    const Photo = (LocalX, LocalZ) => Local(LocalX, LocalZ);

    switch (Name)
    {
        case "cutaway":
        {
            const Point = Photo(W * 2.1, -D * 2.4);
            return { position: [Point[0], H * 0.78, Point[1]], target: [Hero.x, H * 0.4, Hero.z], fov: 46, clipX: Hero.x + 3.2, clipBuilding: Hero.id, warm: false };
        }
        case "construction":
        {
            const Point = Local(W * 2.2, -D * 2.3);
            return { position: [Point[0], 5.5, Point[1]], target: [Hero.x, H * 0.4, Hero.z], fov: 56, clipX: null, warm: false };
        }
        case "lobby":
        {
            const DeskX = Hero.core.left - Math.min(5.4, W * 0.2) * 0.5 - 2.2;
            const Point = Local(DeskX, -D * 0.34);
            const Look = Local(DeskX, D * 0.06);
            return { position: [Point[0], 1.68, Point[1]], target: [Look[0], 1.62, Look[1]], fov: 62, clipX: null, warm: false };
        }
        case "top":
        {
            const Point = Local(-TopFootprint.width * 0.42, TopFootprint.depth * 0.36);
            const Look = Local(TopFootprint.width * 0.4, TopFootprint.depth * 0.3);
            const Elevation = Hero.levels[Hero.floors - 1] + 1.68;
            return { position: [Point[0], Elevation, Point[1]], target: [Look[0], Elevation - 0.35, Look[1]], fov: 64, clipX: null, warm: false };
        }
        case "roof":
        {
            const Point = Local(W * 0.72, D * 1.15);
            return { position: [Point[0], H + 20, Point[1]], target: [Hero.x, H + 2, Hero.z], fov: 44, clipX: null, warm: false };
        }
        case "ruin":
        {
            const Point = Local(W * 2.4, -D * 2.9);
            return { position: [Point[0], 5.2, Point[1]], target: [Hero.x, H * 0.42, Hero.z], fov: 54, clipX: null, warm: true };
        }
        case "ruinDetail":
        {
            const Point = Local(W * 1.55, -D * 0.95);
            return { position: [Point[0], H * 0.56, Point[1]], target: [Hero.x, H * 0.55, Hero.z], fov: 38, clipX: null, warm: true };
        }
        case "aerial":
            return { position: [City.extent * 1.32, City.extent * 0.92, -City.extent * 1.45], target: [0, 26, 0], fov: 40, clipX: null, warm: false };
        case "exterior":
        default:
        {
            const Point = Local(W * 2.8, -D * 4.6);
            return { position: [Point[0], H * 0.18, Point[1]], target: [Hero.x, H * 0.44, Hero.z], fov: 44, clipX: null, warm: false };
        }
    }
}

function BuildCamera(Camera, Width, Height)
{
    const [PositionX, PositionY, PositionZ] = Camera.position;
    const [TargetX, TargetY, TargetZ] = Camera.target;
    let ForwardX = TargetX - PositionX, ForwardY = TargetY - PositionY, ForwardZ = TargetZ - PositionZ;
    const ForwardLength = Math.hypot(ForwardX, ForwardY, ForwardZ) || 1;
    ForwardX /= ForwardLength; ForwardY /= ForwardLength; ForwardZ /= ForwardLength;
    let RightX = -ForwardZ, RightY = 0, RightZ = ForwardX;
    const RightLength = Math.hypot(RightX, RightZ) || 1;
    RightX /= RightLength; RightZ /= RightLength;
    const UpX = RightY * ForwardZ - RightZ * ForwardY;
    const UpY = RightZ * ForwardX - RightX * ForwardZ;
    const UpZ = RightX * ForwardY - RightY * ForwardX;
    return {
        position: Camera.position,
        forward: [ForwardX, ForwardY, ForwardZ],
        right: [RightX, RightY, RightZ],
        up: [UpX, UpY, UpZ],
        focal: (Height / 2) / Math.tan((Camera.fov * Math.PI / 180) / 2),
        width: Width,
        height: Height
    };
}

function Project(World, View)
{
    const OffsetX = World[0] - View.position[0];
    const OffsetY = World[1] - View.position[1];
    const OffsetZ = World[2] - View.position[2];
    const Depth = OffsetX * View.forward[0] + OffsetY * View.forward[1] + OffsetZ * View.forward[2];
    const Side = OffsetX * View.right[0] + OffsetY * View.right[1] + OffsetZ * View.right[2];
    const Rise = OffsetX * View.up[0] + OffsetY * View.up[1] + OffsetZ * View.up[2];
    if (Depth < 0.16) return null;
    return [
        View.width / 2 + (Side * View.focal) / Depth,
        View.height / 2 - (Rise * View.focal) / Depth,
        Depth,
        1 / Depth
    ];
}

const BOX_CORNERS = [
    [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5],
    [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]
];
const BOX_FACES = [
    [4, 5, 6, 7], [1, 0, 3, 2], [0, 4, 7, 3], [5, 1, 2, 6], [3, 7, 6, 2], [0, 1, 5, 4]
];

function TransformUnion(Primitive, LocalX, LocalY, LocalZ)
{
    const ScaleX = Primitive.sx, ScaleY = Primitive.sy, ScaleZ = Primitive.sz;
    let X = LocalX * ScaleX, Y = LocalY * ScaleY, Z = LocalZ * ScaleZ;
    const CosineY = Math.cos(Primitive.ry || 0), SineY = Math.sin(Primitive.ry || 0);
    const CosineX = Math.cos(Primitive.rx || 0), SineX = Math.sin(Primitive.rx || 0);
    const CosineZ = Math.cos(Primitive.rz || 0), SineZ = Math.sin(Primitive.rz || 0);
    // 📝 Rotate X, then Y, then Z in local space to approximate Three.js Euler XYZ ordering.
    let RotatedY = Y * CosineX - Z * SineX;
    let RotatedZ = Y * SineX + Z * CosineX;
    Y = RotatedY; Z = RotatedZ;
    let RotatedX = X * CosineY + Z * SineY;
    Z = -X * SineY + Z * CosineY;
    X = RotatedX;
    RotatedY = Y * CosineZ - X * SineZ;
    RotatedX = X * CosineZ + Y * SineZ;
    X = RotatedX; Y = RotatedY;
    return [Primitive.x + X, Primitive.y + Y, Primitive.z + Z];
}

function SurfaceColour(Primitive, Sooth)
{
    const Definition = SURFACE_CATALOGUE[Primitive.surface] || SURFACE_CATALOGUE.concreteWall;
    const Colour = Definition.colour;
    const Red = Math.pow(((Colour >> 16) & 255) / 255, 2.2);
    const Green = Math.pow(((Colour >> 8) & 255) / 255, 2.2);
    const Blue = Math.pow((Colour & 255) / 255, 2.2);
    const Variation = 0.9 + 0.2 * (Math.abs(Math.sin(Primitive.x * 1.37 + Primitive.y * 2.11 + Primitive.z * 0.73)) % 1);
    const Shade = Primitive.shade * Sooth * Variation;
    return [Red * Shade, Green * Shade, Blue * Shade];
}

class FrameBuffer
{
    constructor(Width, Height)
    {
        this.width = Width;
        this.height = Height;
        this.colour = new Float32Array(Width * Height * 3);
        this.depth = new Float32Array(Width * Height).fill(Infinity);
    }

    Clear(SkyTop, SkyHorizon)
    {
        for (let Y = 0; Y < this.height; ++Y)
        {
            const Blend = Y / this.height;
            const Red = Math.pow(SkyTop[0] + (SkyHorizon[0] - SkyTop[0]) * Blend, 2.2);
            const Green = Math.pow(SkyTop[1] + (SkyHorizon[1] - SkyTop[1]) * Blend, 2.2);
            const Blue = Math.pow(SkyTop[2] + (SkyHorizon[2] - SkyTop[2]) * Blend, 2.2);
            for (let X = 0; X < this.width; ++X)
            {
                const Offset = (Y * this.width + X) * 3;
                this.colour[Offset] = Red;
                this.colour[Offset + 1] = Green;
                this.colour[Offset + 2] = Blue;
            }
        }
    }

    ShadeTriangle(First, Second, Third, Colour, FogColour, FogDensity, Opacity = 1.0, WriteDepth = true)
    {
        const MinX = Math.max(0, Math.floor(Math.min(First[0], Second[0], Third[0])));
        const MaxX = Math.min(this.width - 1, Math.ceil(Math.max(First[0], Second[0], Third[0])));
        const MinY = Math.max(0, Math.floor(Math.min(First[1], Second[1], Third[1])));
        const MaxY = Math.min(this.height - 1, Math.ceil(Math.max(First[1], Second[1], Third[1])));
        if (MaxX < MinX || MaxY < MinY) return;

        const Area = (Second[0] - First[0]) * (Third[1] - First[1]) - (Second[1] - First[1]) * (Third[0] - First[0]);
        if (Math.abs(Area) < 1e-6) return;

        for (let Y = MinY; Y <= MaxY; ++Y)
        {
            for (let X = MinX; X <= MaxX; ++X)
            {
                const SampleX = X + 0.5, SampleY = Y + 0.5;
                const WeightFirst = ((Second[0] - SampleX) * (Third[1] - SampleY) - (Second[1] - SampleY) * (Third[0] - SampleX)) / Area;
                const WeightSecond = ((Third[0] - SampleX) * (First[1] - SampleY) - (Third[1] - SampleY) * (First[0] - SampleX)) / Area;
                const WeightThird = 1 - WeightFirst - WeightSecond;
                if (WeightFirst < 0 || WeightSecond < 0 || WeightThird < 0) continue;
                const Depth = 1 / (WeightFirst * First[3] + WeightSecond * Second[3] + WeightThird * Third[3]);
                const Offset = Y * this.width + X;
                if (Depth >= this.depth[Offset]) continue;
                if (WriteDepth) this.depth[Offset] = Depth;
                const Fog = 1 - Math.exp(-(FogDensity * Depth) * (FogDensity * Depth));
                const ColourOffset = Offset * 3;
                const SourceRed = Colour[0] * (1 - Fog) + FogColour[0] * Fog;
                const SourceGreen = Colour[1] * (1 - Fog) + FogColour[1] * Fog;
                const SourceBlue = Colour[2] * (1 - Fog) + FogColour[2] * Fog;
                this.colour[ColourOffset] = this.colour[ColourOffset] * (1 - Opacity) + SourceRed * Opacity;
                this.colour[ColourOffset + 1] = this.colour[ColourOffset + 1] * (1 - Opacity) + SourceGreen * Opacity;
                this.colour[ColourOffset + 2] = this.colour[ColourOffset + 2] * (1 - Opacity) + SourceBlue * Opacity;
            }
        }
    }

    WritePng(FilePath)
    {
        const Width = this.width, Height = this.height;
        const Raw = Buffer.alloc((Width * 3 + 1) * Height);
        let Cursor = 0;
        for (let Y = 0; Y < Height; ++Y)
        {
            Raw[Cursor++] = 0;
            for (let X = 0; X < Width; ++X)
            {
                const Offset = (Y * Width + X) * 3;
                Raw[Cursor++] = Math.max(0, Math.min(255, Math.round(Math.pow(this.colour[Offset], 1 / 2.2) * 255)));
                Raw[Cursor++] = Math.max(0, Math.min(255, Math.round(Math.pow(this.colour[Offset + 1], 1 / 2.2) * 255)));
                Raw[Cursor++] = Math.max(0, Math.min(255, Math.round(Math.pow(this.colour[Offset + 2], 1 / 2.2) * 255)));
            }
        }
        fs.writeFileSync(FilePath, EncodePng(Width, Height, Raw));
    }
}

function Crc32(Buffer)
{
    let Crc = 0xffffffff;
    for (let Index = 0; Index < Buffer.length; ++Index)
    {
        Crc ^= Buffer[Index];
        for (let Bit = 0; Bit < 8; ++Bit) Crc = (Crc >>> 1) ^ (0xedb88320 & -(Crc & 1));
    }
    return (Crc ^ 0xffffffff) >>> 0;
}

function Chunk(Type, Data)
{
    const Length = Buffer.alloc(4);
    Length.writeUInt32BE(Data.length, 0);
    const TypeBuffer = Buffer.from(Type, "ascii");
    const CrcBuffer = Buffer.alloc(4);
    CrcBuffer.writeUInt32BE(Crc32(Buffer.concat([TypeBuffer, Data])), 0);
    return Buffer.concat([Length, TypeBuffer, Data, CrcBuffer]);
}

function EncodePng(Width, Height, Raw)
{
    const Signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const Header = Buffer.alloc(13);
    Header.writeUInt32BE(Width, 0);
    Header.writeUInt32BE(Height, 4);
    Header[8] = 8;
    Header[9] = 2;
    Header[10] = 0;
    Header[11] = 0;
    Header[12] = 0;
    return Buffer.concat([
        Signature,
        Chunk("IHDR", Header),
        Chunk("IDAT", zlib.deflateSync(Raw, { level: 6 })),
        Chunk("IEND", Buffer.alloc(0))
    ]);
}

const LIGHT = {
    day: { sun: [0.42, 0.78, 0.46], sky: [0.36, 0.42, 0.5], ground: [0.15, 0.13, 0.11], strength: 0.95 },
    warm: { sun: [0.72, 0.42, 0.18], sky: [0.24, 0.18, 0.14], ground: [0.1, 0.08, 0.07], strength: 0.8 }
};

function Normalise(Vector)
{
    const Length = Math.hypot(Vector[0], Vector[1], Vector[2]) || 1;
    return [Vector[0] / Length, Vector[1] / Length, Vector[2] / Length];
}

function FaceColour(Normal, Base, Palette)
{
    const Diffuse = Math.max(0, Normal[0] * Palette.sun[0] + Normal[1] * Palette.sun[1] + Normal[2] * Palette.sun[2]);
    const Hemisphere = 0.5 + 0.5 * Normal[1];
    const Ambient = 0.34;
    const Lit = Palette.strength * Diffuse + Ambient * (0.35 + 0.65 * Hemisphere);
    const Rim = Math.max(0, Normal[2] * 0.18);
    return [
        Base[0] * (Lit + Rim) + Palette.sky[0] * 0.12,
        Base[1] * (Lit + Rim) + Palette.sky[1] * 0.12,
        Base[2] * (Lit + Rim) + Palette.sky[2] * 0.12
    ];
}

function RenderScene(Data, ViewState, Camera, Framebuffer, ClipX, Palette)
{
    const View = BuildCamera(Camera, Framebuffer.width, Framebuffer.height);
    const FogColourRaw = Palette.warm ? [0.36, 0.28, 0.22] : [0.54, 0.6, 0.65];
    const FogColour = FogColourRaw.map(Channel => Math.pow(Channel, 2.2));
    const GlassOpacity = 0.945;
    const FogDensity = Palette.warm ? 0.0015 : 0.00055;
    const GlassSurfaces = new Set(["glass", "glassLobby", "glassBroken", "glassBalustrade", "carGlass", "water"]);
    const CameraPosition = View.position;
    const Projected = new Array(8);
    const World = new Array(8);
    let Drawn = 0;

    let ActiveClipX = null;
    const ClipPolygon = (Points) =>
    {
        if (ActiveClipX === null || ActiveClipX === undefined) return Points;
        const Output = [];
        for (let Index = 0; Index < Points.length; ++Index)
        {
            const Current = Points[Index];
            const Next = Points[(Index + 1) % Points.length];
            const CurrentInside = Current[0] <= ActiveClipX;
            const NextInside = Next[0] <= ActiveClipX;
            if (CurrentInside) Output.push(Current);
            if (CurrentInside !== NextInside)
            {
                const Fraction = (ActiveClipX - Current[0]) / (Next[0] - Current[0]);
                Output.push([
                    ActiveClipX,
                    Current[1] + (Next[1] - Current[1]) * Fraction,
                    Current[2] + (Next[2] - Current[2]) * Fraction
                ]);
            }
        }
        return Output;
    };

    const ToCamera = (WorldPoint) =>
    {
        const OffsetX = WorldPoint[0] - View.position[0];
        const OffsetY = WorldPoint[1] - View.position[1];
        const OffsetZ = WorldPoint[2] - View.position[2];
        return [
            OffsetX * View.right[0] + OffsetY * View.right[1] + OffsetZ * View.right[2],
            OffsetX * View.up[0] + OffsetY * View.up[1] + OffsetZ * View.up[2],
            OffsetX * View.forward[0] + OffsetY * View.forward[1] + OffsetZ * View.forward[2]
        ];
    };

    const ClipNear = (Points) =>
    {
        const Output = [];
        const Near = 0.16;
        for (let Index = 0; Index < Points.length; ++Index)
        {
            const Current = Points[Index];
            const Next = Points[(Index + 1) % Points.length];
            const CurrentInside = Current[2] >= Near;
            const NextInside = Next[2] >= Near;
            if (CurrentInside) Output.push(Current);
            if (CurrentInside !== NextInside)
            {
                const Fraction = (Near - Current[2]) / (Next[2] - Current[2]);
                Output.push([
                    Current[0] + (Next[0] - Current[0]) * Fraction,
                    Current[1] + (Next[1] - Current[1]) * Fraction,
                    Near
                ]);
            }
        }
        return Output;
    };

    const DrawTriangle = (First, Second, Third, Normal, Base) =>
    {
        let Points = [First, Second, Third];
        if (ActiveClipX !== null && ActiveClipX !== undefined)
        {
            Points = ClipPolygon(Points);
            if (Points.length < 3) return;
        }
        const CameraPoints = ClipNear(Points.map(ToCamera));
        if (CameraPoints.length < 3) return;
        const ProjectedPoints = CameraPoints.map(Point =>
        {
            const Inverse = 1 / Point[2];
            return [
                View.width / 2 + Point[0] * View.focal * Inverse,
                View.height / 2 - Point[1] * View.focal * Inverse,
                Point[2],
                Inverse
            ];
        });
        const IsGlass = GlassSurfaces.has(CurrentSurface);
        const Face = FaceColour(Normal, Base, Palette);
        for (let Index = 1; Index < ProjectedPoints.length - 1; ++Index)
        {
            const FirstPoint = ProjectedPoints[0], SecondPoint = ProjectedPoints[Index], ThirdPoint = ProjectedPoints[Index + 1];
            const Area = (SecondPoint[0] - FirstPoint[0]) * (ThirdPoint[1] - FirstPoint[1])
                - (SecondPoint[1] - FirstPoint[1]) * (ThirdPoint[0] - FirstPoint[0]);
            if (Math.abs(Area) < 1e-6) continue;
            Framebuffer.ShadeTriangle(FirstPoint, SecondPoint, ThirdPoint, Face, FogColour, FogDensity, IsGlass ? GlassOpacity : 1.0, true);
        }
    };

    const EmitQuad = (Corners, Normal, Base) =>
    {
        DrawTriangle(Corners[0], Corners[1], Corners[2], Normal, Base);
        DrawTriangle(Corners[0], Corners[2], Corners[3], Normal, Base);
    };

    let CurrentSurface = null;
    const OnlySurface = process.env.CT_ONLY_SURFACE || null;
    const ClipBuilding = Camera.clipBuilding ?? null;
    for (let Pass = 0; Pass < 2; ++Pass)
    for (const Primitive of Data.primitives)
    {
        if (OnlySurface && Primitive.surface !== OnlySurface) continue;
        ActiveClipX = ClipBuilding === null || Primitive.building === ClipBuilding ? ClipX : null;
        const Presentation = EvaluatePresentation(Primitive, ViewState);
        if (!Presentation) continue;
        const IsGlass = GlassSurfaces.has(Primitive.surface);
        if ((Pass === 1) !== IsGlass) continue;
        const Base = SurfaceColour(Primitive, Presentation.soot);
        const DoubleSided = IsGlass;
        CurrentSurface = Primitive.surface;

        if (Primitive.type === "box")
        {
            const Reveal = Presentation.reveal;
            const Height = Primitive.reveal === "growY" ? Primitive.sy * Reveal : Primitive.sy;
            const CentreY = Primitive.reveal === "growY" ? Primitive.y - Primitive.sy / 2 + Height / 2 : Primitive.y;
            const ScaleY = Height / (Primitive.sy || 1);
            const Proxy = { ...Primitive, y: CentreY, sy: Height };
            for (let Corner = 0; Corner < 8; ++Corner)
            {
                World[Corner] = TransformUnion(Proxy, BOX_CORNERS[Corner][0], BOX_CORNERS[Corner][1] * ScaleY / (1), BOX_CORNERS[Corner][2]);
            }
            for (const Face of BOX_FACES)
            {
                const First = World[Face[0]], Second = World[Face[1]], Third = World[Face[2]], Fourth = World[Face[3]];
                const Normal = Normalise([
                    (Second[0] - First[0]) * (Third[2] - First[2]) - (Second[2] - First[2]) * (Third[0] - First[0]),
                    (Second[2] - First[2]) * (Third[1] - First[1]) - (Second[1] - First[1]) * (Third[2] - First[2]),
                    (Second[0] - First[0]) * (Third[1] - First[1]) - (Second[1] - First[1]) * (Third[0] - First[0])
                ]);
                const Facing = (CameraPosition[0] - First[0]) * Normal[0] + (CameraPosition[1] - First[1]) * Normal[1] + (CameraPosition[2] - First[2]) * Normal[2];
                if (!DoubleSided && Facing <= 0) continue;
                const RenderNormal = Facing < 0 ? [-Normal[0], -Normal[1], -Normal[2]] : Normal;
                EmitQuad([First, Second, Third, Fourth], RenderNormal, Base);
                ++Drawn;
            }
        }
        else if (Primitive.type === "segment")
        {
            const Reveal = Presentation.reveal;
            const Start = [Primitive.ax, Primitive.ay, Primitive.az];
            const End = [
                Primitive.ax + (Primitive.bx - Primitive.ax) * Reveal,
                Primitive.ay + (Primitive.by - Primitive.ay) * Reveal,
                Primitive.az + (Primitive.bz - Primitive.az) * Reveal
            ];
            const Direction = Normalise([End[0] - Start[0], End[1] - Start[1], End[2] - Start[2]]);
            const Helper = Math.abs(Direction[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
            const Side = Normalise([
                Direction[1] * Helper[2] - Direction[2] * Helper[1],
                Direction[2] * Helper[0] - Direction[0] * Helper[2],
                Direction[0] * Helper[1] - Direction[1] * Helper[0]
            ]);
            const Up = [
                Direction[1] * Side[2] - Direction[2] * Side[1],
                Direction[2] * Side[0] - Direction[0] * Side[2],
                Direction[0] * Side[1] - Direction[1] * Side[0]
            ];
            const Sides = 6;
            const Radius = Primitive.radius;
            let PreviousBottom = null, PreviousTop = null, PreviousNormal = null;
            for (let Index = 0; Index <= Sides; ++Index)
            {
                const Angle = (Index / Sides) * Math.PI * 2;
                const Cos = Math.cos(Angle), Sin = Math.sin(Angle);
                const Normal = [Side[0] * Cos + Up[0] * Sin, Side[1] * Cos + Up[1] * Sin, Side[2] * Cos + Up[2] * Sin];
                const Bottom = [Start[0] + Normal[0] * Radius, Start[1] + Normal[1] * Radius, Start[2] + Normal[2] * Radius];
                const Top = [End[0] + Normal[0] * Radius, End[1] + Normal[1] * Radius, End[2] + Normal[2] * Radius];
                if (PreviousBottom)
                {
                    const FaceNormal = Normalise([(PreviousNormal[0] + Normal[0]) / 2, (PreviousNormal[1] + Normal[1]) / 2, (PreviousNormal[2] + Normal[2]) / 2]);
                    const Facing = (CameraPosition[0] - PreviousBottom[0]) * FaceNormal[0] + (CameraPosition[1] - PreviousBottom[1]) * FaceNormal[1] + (CameraPosition[2] - PreviousBottom[2]) * FaceNormal[2];
                    if (DoubleSided || Facing > 0)
                    {
                        EmitQuad([PreviousBottom, PreviousTop, Top, Bottom], Facing < 0 ? [-FaceNormal[0], -FaceNormal[1], -FaceNormal[2]] : FaceNormal, Base);
                        ++Drawn;
                    }
                }
                PreviousBottom = Bottom; PreviousTop = Top; PreviousNormal = Normal;
            }
        }
        else if (Primitive.type === "sphere")
        {
            const Sides = 8, Rings = 5;
            const RadiusX = Primitive.sx / 2, RadiusY = Primitive.sy / 2, RadiusZ = Primitive.sz / 2;
            const Vertex = (Ring, Side) =>
            {
                const Theta = (Ring / Rings) * Math.PI;
                const Phi = (Side / Sides) * Math.PI * 2;
                return [
                    Primitive.x + Math.sin(Theta) * Math.cos(Phi) * RadiusX,
                    Primitive.y + Math.cos(Theta) * RadiusY,
                    Primitive.z + Math.sin(Theta) * Math.sin(Phi) * RadiusZ
                ];
            };
            for (let Ring = 0; Ring < Rings; ++Ring)
            {
                for (let Side = 0; Side < Sides; ++Side)
                {
                    const A = Vertex(Ring, Side), B = Vertex(Ring + 1, Side), C = Vertex(Ring + 1, Side + 1), D = Vertex(Ring, Side + 1);
                    const Normal = Normalise([
                        (D[0] - A[0]) * (B[2] - A[2]) - (D[2] - A[2]) * (B[0] - A[0]),
                        (D[2] - A[2]) * (B[1] - A[1]) - (D[1] - A[1]) * (B[2] - A[2]),
                        (D[0] - A[0]) * (B[1] - A[1]) - (D[1] - A[1]) * (B[0] - A[0])
                    ]);
                    const Facing = (CameraPosition[0] - A[0]) * Normal[0] + (CameraPosition[1] - A[1]) * Normal[1] + (CameraPosition[2] - A[2]) * Normal[2];
                    if (Facing > 0) DrawTriangle(A, B, C, Normal, Base);
                    if (Facing > 0) DrawTriangle(A, C, D, Normal, Base);
                    if (DoubleSided && Facing <= 0) { DrawTriangle(A, B, C, [-Normal[0], -Normal[1], -Normal[2]], Base); }
                }
            }
        }
        else
        {
            const Sides = 7;
            const Radius = 0.5;
            const Irregular = [1.0, 0.82, 1.08, 0.9, 1.04, 0.86, 1.02];
            for (let Side = 0; Side < Sides; ++Side)
            {
                const AngleA = (Side / Sides) * Math.PI * 2;
                const AngleB = ((Side + 1) / Sides) * Math.PI * 2;
                const RadiusA = Radius * Irregular[Side];
                const RadiusB = Radius * Irregular[(Side + 1) % Sides];
                const Bottom = [
                    Primitive.x + Math.cos(AngleA) * RadiusA * Primitive.sx,
                    Primitive.y - Primitive.sy / 2,
                    Primitive.z + Math.sin(AngleA) * RadiusA * Primitive.sz
                ];
                const BottomNext = [
                    Primitive.x + Math.cos(AngleB) * RadiusB * Primitive.sx,
                    Primitive.y - Primitive.sy / 2,
                    Primitive.z + Math.sin(AngleB) * RadiusB * Primitive.sz
                ];
                const Top = [Bottom[0], Primitive.y + Primitive.sy / 2, Bottom[2]];
                const TopNext = [BottomNext[0], Primitive.y + Primitive.sy / 2, BottomNext[2]];
                const Normal = Normalise([
                    (BottomNext[0] - Bottom[0]) * (Top[1] - Bottom[1]) - 0,
                    (BottomNext[1] - Bottom[1]) * (Top[2] - Bottom[2]) - (BottomNext[2] - Bottom[2]) * (Top[1] - Bottom[1]),
                    (Top[0] - Bottom[0]) * (BottomNext[1] - Bottom[1]) - 0
                ]);
                const Facing = (CameraPosition[0] - Bottom[0]) * Normal[0] + (CameraPosition[1] - Bottom[1]) * Normal[1] + (CameraPosition[2] - Bottom[2]) * Normal[2];
                if (Facing > 0) EmitQuad([Bottom, Top, TopNext, BottomNext], Normal, Base);
            }
        }
    }
    return Drawn;
}

// 📝 The CPU rasterizer clips in camera space; a single kilometre-scale quad straddling the camera breaks barycentric
//    precision. Large flat site primitives are tiled for evidence only, which is geometry-identical for the GPU path.
function ExpandLargeBoxes(Primitives)
{
    const Output = [];
    for (const Primitive of Primitives)
    {
        const Flat = Primitive.type === "box" && Primitive.sy < 3 && (Primitive.sx > 60 || Primitive.sz > 60);
        const AxisAligned = Math.abs(Primitive.ry || 0) < 1e-6;
        if (!Flat || !AxisAligned)
        {
            Output.push(Primitive);
            continue;
        }
        const TilesX = Math.max(1, Math.ceil(Primitive.sx / 28));
        const TilesZ = Math.max(1, Math.ceil(Primitive.sz / 28));
        const TileWidth = Primitive.sx / TilesX;
        const TileDepth = Primitive.sz / TilesZ;
        for (let TileX = 0; TileX < TilesX; ++TileX)
        {
            for (let TileZ = 0; TileZ < TilesZ; ++TileZ)
            {
                Output.push({
                    ...Primitive,
                    x: Primitive.x - Primitive.sx / 2 + TileWidth * (TileX + 0.5),
                    z: Primitive.z - Primitive.sz / 2 + TileDepth * (TileZ + 0.5),
                    sx: TileWidth,
                    sz: TileDepth
                });
            }
        }
    }
    return Output;
}

function Main()
{
    const Options = ParseArguments();
    const ViewOption = VIEW_OPTIONS[Options.view] || VIEW_OPTIONS.exterior;
    const Time = Options.time ?? ViewOption.time;
    const Damage = Options.damage ?? ViewOption.damage;

    const Start = performance.now();
    const Data = GenerateCity({ seed: Options.seed, gridSpan: Options.grid, damage: Damage, blastPreset: Options.blast });
    Data.primitives = ExpandLargeBoxes(Data.primitives);
    const GenerateTime = performance.now() - Start;

    const Camera = ComposeCamera(Options.view, Data);
    const Palette = Camera.warm ? LIGHT.warm : LIGHT.day;
    const Width = Options.width, Height = Options.height;
    const Framebuffer = new FrameBuffer(Width, Height);
    const SkyTop = Camera.warm ? [0.29, 0.2, 0.14] : [0.36, 0.5, 0.62];
    const SkyHorizon = Camera.warm ? [0.55, 0.38, 0.24] : [0.62, 0.69, 0.74];
    Framebuffer.Clear(SkyTop, SkyHorizon);

    const ViewState = { time: Time, damage: Damage, systems: { ...DEFAULT_SYSTEMS }, isolateFloor: null, hiddenBuildings: new Set() };
    for (const System of Options.hide || []) ViewState.systems[System] = false;
    ViewState.revealRebar = Options.view === "cutaway" || Options.view === "construction" || (Options.hide || []).includes("envelope");
    const StartRender = performance.now();
    const Drawn = RenderScene(Data, ViewState, Camera, Framebuffer, Camera.clipX, Palette);
    const RenderTime = performance.now() - StartRender;

    const OutputDirectory = path.resolve("..", "..", "Exhibits", "CivicTectonics", "Images");
    fs.mkdirSync(OutputDirectory, { recursive: true });
    const OutputPath = Options.output || path.join(OutputDirectory, `${Options.view}.png`);
    fs.mkdirSync(path.dirname(OutputPath), { recursive: true });
    Framebuffer.WritePng(OutputPath);

    const Report = {
        view: Options.view,
        label: ViewOption.label,
        seed: Options.seed,
        gridSpan: Options.grid,
        time: Time,
        damage: Damage,
        blastPreset: Options.blast,
        resolution: `${Width}x${Height}`,
        primitives: Data.stats.totalPrimitives,
        drawFaces: Drawn,
        generateMilliseconds: Math.round(GenerateTime),
        rasterMilliseconds: Math.round(RenderTime),
        output: OutputPath,
        renderer: "CPU primitive rasterizer",
        note: "Not a WebGL capture; geometry and presentation filter shared with the browser viewport."
    };
    console.log(JSON.stringify(Report, null, 2));
}

Main();

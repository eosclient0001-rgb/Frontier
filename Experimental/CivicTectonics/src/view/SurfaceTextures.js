/*============================================================================================================================================
                                                          SURFACETEXTURES.JS
============================================================================================================================================*/
// 🧩 Procedural albedo and normal textures: concrete formwork, brushed metal, stone, paving, asphalt, timber and ash.

import * as THREE from "three";
import { CreateRandomSource } from "../blueprint/RandomSource.js";

const TEXTURE_SIZE = 512;

function CreateCanvas(Size = TEXTURE_SIZE)
{
    const Canvas = document.createElement("canvas");
    Canvas.width = Size;
    Canvas.height = Size;
    return { Canvas, Context: Canvas.getContext("2d", { willReadFrequently: true }) };
}

function NoiseWash(Context, Size, Red, Green, Blue, Spread, Density)
{
    const Image = Context.createImageData(Size, Size);
    const Data = Image.data;
    for (let Index = 0; Index < Data.length; Index += 4)
    {
        const Grain = (Math.random() - 0.5) * Spread;
        Data[Index] = Math.max(0, Math.min(255, Red + Grain));
        Data[Index + 1] = Math.max(0, Math.min(255, Green + Grain));
        Data[Index + 2] = Math.max(0, Math.min(255, Blue + Grain));
        Data[Index + 3] = 255;
    }
    Context.putImageData(Image, 0, 0);
    if (Density > 0)
    {
        for (let Spot = 0; Spot < Density; ++Spot)
        {
            const Radius = Math.random() * Size * 0.06 + 1;
            Context.fillStyle = `rgba(${Math.max(0, Red - 30)},${Math.max(0, Green - 30)},${Math.max(0, Blue - 30)},${Math.random() * 0.12})`;
            Context.beginPath();
            Context.arc(Math.random() * Size, Math.random() * Size, Radius, 0, Math.PI * 2);
            Context.fill();
        }
    }
}

function DrawFormwork(Context, Size)
{
    Context.strokeStyle = "rgba(90,86,80,0.28)";
    Context.lineWidth = 1.4;
    const Panel = Size / 4;
    for (let Line = 0; Line <= 4; ++Line)
    {
        Context.beginPath();
        Context.moveTo(0, Line * Panel + 0.5);
        Context.lineTo(Size, Line * Panel + 0.5);
        Context.stroke();
        Context.beginPath();
        Context.moveTo(Line * Panel + 0.5, 0);
        Context.lineTo(Line * Panel + 0.5, Size);
        Context.stroke();
    }
    for (let X = 0; X < 4; ++X)
    {
        for (let Y = 0; Y < 4; ++Y)
        {
            for (const [OffsetX, OffsetY] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]])
            {
                Context.fillStyle = "rgba(70,66,60,0.22)";
                Context.beginPath();
                Context.arc(X * Panel + OffsetX * Panel, Y * Panel + OffsetY * Panel, 2.2, 0, Math.PI * 2);
                Context.fill();
            }
        }
    }
}

function DrawStoneStrata(Context, Size)
{
    for (let Band = 0; Band < 26; ++Band)
    {
        const Y = Math.random() * Size;
        Context.strokeStyle = `rgba(${120 + Math.random() * 40},${112 + Math.random() * 34},${96 + Math.random() * 28},${0.06 + Math.random() * 0.16})`;
        Context.lineWidth = 1 + Math.random() * 5;
        Context.beginPath();
        Context.moveTo(0, Y);
        for (let X = 0; X <= Size; X += 24) Context.lineTo(X, Y + Math.sin(X * 0.02 + Band) * 5);
        Context.stroke();
    }
}

function DrawTiles(Context, Size, Count, JointColour, Slight)
{
    const Step = Size / Count;
    Context.strokeStyle = JointColour;
    Context.lineWidth = 2.4;
    for (let Line = 0; Line <= Count; ++Line)
    {
        Context.beginPath(); Context.moveTo(Line * Step, 0); Context.lineTo(Line * Step, Size); Context.stroke();
        Context.beginPath(); Context.moveTo(0, Line * Step); Context.lineTo(Size, Line * Step); Context.stroke();
    }
    for (let TileX = 0; TileX < Count; ++TileX)
    {
        for (let TileZ = 0; TileZ < Count; ++TileZ)
        {
            Context.fillStyle = `rgba(0,0,0,${Math.random() * Slight})`;
            Context.fillRect(TileX * Step + 2, TileZ * Step + 2, Step - 4, Step - 4);
        }
    }
}

function DrawBrushed(Context, Size, Red, Green, Blue)
{
    for (let Line = 0; Line < Size * 2; ++Line)
    {
        const Y = Math.random() * Size;
        Context.strokeStyle = `rgba(${Red},${Green},${Blue},${Math.random() * 0.14})`;
        Context.lineWidth = Math.random() * 1.5;
        Context.beginPath();
        Context.moveTo(0, Y);
        Context.lineTo(Size, Y + Math.random() * 0.8);
        Context.stroke();
    }
}

function PaintCanvas(Name)
{
    const { Canvas, Context } = CreateCanvas();
    const Size = TEXTURE_SIZE;
    const Random = CreateRandomSource(Name.length * 977 + Name.charCodeAt(0) * 31);

    switch (Name)
    {
        case "concrete":
            NoiseWash(Context, Size, 186, 180, 168, 26, 90);
            DrawFormwork(Context, Size);
            break;
        case "concreteFine":
            NoiseWash(Context, Size, 202, 197, 187, 16, 40);
            break;
        case "rust":
            NoiseWash(Context, Size, 132, 84, 52, 48, 220);
            for (let Spot = 0; Spot < 70; ++Spot)
            {
                Context.fillStyle = `rgba(${70 + Math.random() * 60},${40 + Math.random() * 30},${20 + Math.random() * 20},${Math.random() * 0.25})`;
                Context.beginPath();
                Context.arc(Random.Range(0, Size), Random.Range(0, Size), Random.Range(2, 26), 0, Math.PI * 2);
                Context.fill();
            }
            break;
        case "steel":
            NoiseWash(Context, Size, 148, 151, 153, 16, 30);
            DrawBrushed(Context, Size, 110, 112, 115);
            break;
        case "panel":
            NoiseWash(Context, Size, 132, 136, 138, 14, 30);
            DrawBrushed(Context, Size, 100, 104, 108);
            Context.strokeStyle = "rgba(40,44,46,0.55)";
            Context.lineWidth = 4;
            Context.strokeRect(4, 4, Size - 8, Size - 8);
            Context.strokeStyle = "rgba(220,220,215,0.12)";
            Context.lineWidth = 2;
            Context.strokeRect(10, 10, Size - 20, Size - 20);
            break;
        case "stone":
            NoiseWash(Context, Size, 178, 170, 156, 20, 60);
            DrawStoneStrata(Context, Size);
            break;
        case "stoneFloor":
            NoiseWash(Context, Size, 204, 197, 184, 14, 40);
            DrawTiles(Context, Size, 2, "rgba(120,112,98,0.55)", 0.06);
            break;
        case "terrazzo":
            NoiseWash(Context, Size, 190, 186, 177, 10, 20);
            for (let Speck = 0; Speck < 1800; ++Speck)
            {
                const Palette = ["rgba(70,72,70,0.5)", "rgba(150,120,96,0.45)", "rgba(220,214,200,0.6)", "rgba(92,110,120,0.4)"];
                Context.fillStyle = Palette[Math.floor(Random.Next() * Palette.length)];
                Context.fillRect(Random.Range(0, Size), Random.Range(0, Size), Random.Range(1, 4), Random.Range(1, 4));
            }
            break;
        case "plaster":
            NoiseWash(Context, Size, 218, 213, 203, 9, 30);
            break;
        case "ceiling":
            NoiseWash(Context, Size, 208, 203, 192, 8, 20);
            DrawTiles(Context, Size, 2, "rgba(150,146,136,0.5)", 0.03);
            for (let Pin = 0; Pin < 1200; ++Pin)
            {
                Context.fillStyle = "rgba(160,156,146,0.25)";
                Context.fillRect(Random.Range(0, Size), Random.Range(0, Size), 1, 1);
            }
            break;
        case "carpet":
            NoiseWash(Context, Size, 82, 88, 89, 22, 0);
            for (let Tuft = 0; Tuft < 5000; ++Tuft)
            {
                Context.fillStyle = `rgba(${60 + Math.random() * 40},${65 + Math.random() * 40},${68 + Math.random() * 40},0.35)`;
                Context.fillRect(Random.Range(0, Size), Random.Range(0, Size), 1.5, 1.5);
            }
            break;
        case "wood":
            NoiseWash(Context, Size, 128, 94, 62, 18, 0);
            for (let Grain = 0; Grain < 160; ++Grain)
            {
                const X = Random.Range(0, Size);
                Context.strokeStyle = `rgba(${70 + Math.random() * 40},${48 + Math.random() * 30},${28 + Math.random() * 20},${0.1 + Math.random() * 0.2})`;
                Context.lineWidth = Random.Range(0.6, 3);
                Context.beginPath();
                Context.moveTo(X, 0);
                for (let Y = 0; Y <= Size; Y += 16) Context.lineTo(X + Math.sin(Y * 0.02 + Grain) * 5, Y);
                Context.stroke();
            }
            break;
        case "asphalt":
            NoiseWash(Context, Size, 54, 56, 58, 30, 260);
            for (let Stone = 0; Stone < 3000; ++Stone)
            {
                Context.fillStyle = `rgba(${90 + Math.random() * 60},${90 + Math.random() * 60},${92 + Math.random() * 60},0.22)`;
                Context.fillRect(Random.Range(0, Size), Random.Range(0, Size), Random.Range(1, 3), Random.Range(1, 3));
            }
            for (let Crack = 0; Crack < 7; ++Crack)
            {
                Context.strokeStyle = "rgba(24,24,24,0.55)";
                Context.lineWidth = Random.Range(0.6, 1.8);
                Context.beginPath();
                let X = Random.Range(0, Size), Y = Random.Range(0, Size);
                Context.moveTo(X, Y);
                for (let Step = 0; Step < 12; ++Step)
                {
                    X += Random.Range(-22, 22);
                    Y += Random.Range(-22, 22);
                    Context.lineTo(X, Y);
                }
                Context.stroke();
            }
            break;
        case "pavement":
            NoiseWash(Context, Size, 160, 156, 148, 18, 80);
            DrawTiles(Context, Size, 4, "rgba(100,96,88,0.65)", 0.09);
            break;
        case "paint":
            NoiseWash(Context, Size, 228, 224, 214, 7, 12);
            break;
        case "rubber":
            NoiseWash(Context, Size, 28, 29, 30, 9, 0);
            break;
        case "foliage":
            NoiseWash(Context, Size, 62, 82, 52, 26, 120);
            for (let Leaf = 0; Leaf < 900; ++Leaf)
            {
                Context.fillStyle = `rgba(${40 + Math.random() * 50},${60 + Math.random() * 50},${30 + Math.random() * 40},0.35)`;
                Context.beginPath();
                Context.ellipse(Random.Range(0, Size), Random.Range(0, Size), Random.Range(1, 4), Random.Range(1, 3), Random.Range(0, 3), 0, Math.PI * 2);
                Context.fill();
            }
            break;
        case "soil":
            NoiseWash(Context, Size, 76, 62, 46, 22, 100);
            break;
        case "soot":
            NoiseWash(Context, Size, 38, 35, 33, 16, 90);
            break;
        default:
            NoiseWash(Context, Size, 180, 176, 168, 20, 50);
            break;
    }
    return Canvas;
}

function DeriveNormalMap(Source, Strength)
{
    const Size = Source.width;
    const SourceContext = Source.getContext("2d", { willReadFrequently: true });
    const SourceData = SourceContext.getImageData(0, 0, Size, Size).data;
    const Height = new Float32Array(Size * Size);
    for (let Index = 0; Index < Size * Size; ++Index)
    {
        const Offset = Index * 4;
        Height[Index] = (SourceData[Offset] * 0.299 + SourceData[Offset + 1] * 0.587 + SourceData[Offset + 2] * 0.114) / 255;
    }

    const { Canvas, Context } = CreateCanvas(Size);
    const Image = Context.createImageData(Size, Size);
    const Data = Image.data;
    const Scale = Strength * 6.0;
    for (let Y = 0; Y < Size; ++Y)
    {
        for (let X = 0; X < Size; ++X)
        {
            const Left = Height[Y * Size + ((X - 1 + Size) % Size)];
            const Right = Height[Y * Size + ((X + 1) % Size)];
            const Up = Height[((Y - 1 + Size) % Size) * Size + X];
            const Down = Height[((Y + 1) % Size) * Size + X];
            let NormalX = (Left - Right) * Scale;
            let NormalY = (Up - Down) * Scale;
            let NormalZ = 1.0;
            const Length = Math.hypot(NormalX, NormalY, NormalZ) || 1;
            NormalX /= Length; NormalY /= Length; NormalZ /= Length;
            const Offset = (Y * Size + X) * 4;
            Data[Offset] = (NormalX * 0.5 + 0.5) * 255;
            Data[Offset + 1] = (NormalY * 0.5 + 0.5) * 255;
            Data[Offset + 2] = (NormalZ * 0.5 + 0.5) * 255;
            Data[Offset + 3] = 255;
        }
    }
    Context.putImageData(Image, 0, 0);
    return Canvas;
}

export function CreateSurfaceTextureAtlas()
{
    const Names = ["concrete", "concreteFine", "rust", "steel", "panel", "stone", "stoneFloor", "terrazzo", "plaster", "ceiling", "carpet", "wood", "asphalt", "pavement", "paint", "rubber", "foliage", "soil", "soot"];
    const Textures = {};

    for (const Name of Names)
    {
        const Canvas = PaintCanvas(Name);
        const Map = new THREE.CanvasTexture(Canvas);
        Map.wrapS = THREE.RepeatWrapping;
        Map.wrapT = THREE.RepeatWrapping;
        Map.colorSpace = THREE.SRGBColorSpace;
        Map.anisotropy = 8;
        Map.needsUpdate = true;

        const NormalCanvas = DeriveNormalMap(Canvas, Name === "concrete" ? 1.0 : 0.7);
        const NormalMap = new THREE.CanvasTexture(NormalCanvas);
        NormalMap.wrapS = THREE.RepeatWrapping;
        NormalMap.wrapT = THREE.RepeatWrapping;
        NormalMap.anisotropy = 4;

        Textures[Name] = { Map, NormalMap };
    }
    return Textures;
}

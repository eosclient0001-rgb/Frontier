//============================================================================================================================================
//                                                                 THUMBS.JS
//============================================================================================================================================
// 🧩 Outliner and inspector thumbnails. Three sources:
//   • Pictures — generated white-clay renders (Thumbnails/*.webp) and the editor's own vehicle, camera and constraint pictures.
//   • Swatches — paint layer previews painted on a canvas from a short description (noise, flakes, patches, scratches, stripes), so
//     a layer's thumbnail follows its colour and opacity.
//   • Spheres — material previews as layered CSS gradients (albedo, roughness, metallic, clear coat, glow).

import Pine from "./Thumbnails/Pine.webp";
import Oak from "./Thumbnails/Oak.webp";
import Shrub from "./Thumbnails/Shrub.webp";
import Grass from "./Thumbnails/Grass.webp";
import Fern from "./Thumbnails/Fern.webp";
import Wildflowers from "./Thumbnails/Wildflowers.webp";
import Rocks from "./Thumbnails/Rocks.webp";
import Sky from "./Thumbnails/Sky.webp";
import Ground from "./Thumbnails/Ground.webp";
import Gantry from "./Thumbnails/Gantry.webp";
import Pickup from "../../Images/EditorAssets/asset-vehicle-pickup.png";
import Offroad from "../../Images/EditorAssets/asset-vehicle-offroad.png";
import Hatchback from "../../Images/EditorAssets/asset-vehicle-controlled.png";
import FilmCamera from "../../Images/EditorAssets/asset-camera-film.png";
import DigitalCamera from "../../Images/EditorAssets/asset-camera-digital.png";
import Body from "../../Images/EditorAssets/vehicle-component-body.png";
import Rim from "../../Images/EditorAssets/vehicle-component-rim.png";
import Tyre from "../../Images/EditorAssets/vehicle-component-tyre.png";
import Hinge from "../../Images/VehicleComponentIcons/vehicle-component-hinge.svg";
import Ball from "../../Images/VehicleComponentIcons/vehicle-component-ball.svg";
import Slider from "../../Images/VehicleComponentIcons/vehicle-component-slider.svg";
import Spring from "../../Images/VehicleComponentIcons/vehicle-component-spring.svg";
import Fixed from "../../Images/VehicleComponentIcons/vehicle-component-fixed.svg";
import Tether from "../../Images/VehicleComponentIcons/vehicle-component-tether.svg";
import Spin from "../../Images/VehicleComponentIcons/vehicle-component-spin.svg";

export const Pictures = {
  Pine, Oak, Shrub, Grass, Fern, Wildflowers, Rocks, Sky, Ground, Gantry, Pickup, Offroad, Hatchback, FilmCamera, DigitalCamera, Body, Rim, Tyre,
  Hinge, Ball, Slider, Spring, Fixed, Tether, Spin,
};

// ---------------------------------------------------------------------------------------------------- swatches

// Small seeded random so a swatch looks the same every time it is painted.
const Seeded = (Seed) => () => ((Seed = (Seed * 16807) % 2147483647) - 1) / 2147483646;
const Painted = new Map();

// Swatch({ Colour, Pattern, Accent, Seed }) → inline image URL. Patterns: Flakes, Coat, Patches, Splatter, Scratches, Stripes,
// Weave, Tiles, Plain.
export function Swatch({ Colour = "#2a4f8f", Pattern = "Plain", Accent = "#ffffff", Seed = 7 })
{
  const Key = [Colour, Pattern, Accent, Seed].join("|");
  if (Painted.has(Key)) return Painted.get(Key);
  if (typeof document === "undefined") return "";
  const Size = 96;
  const Canvas = document.createElement("canvas");
  Canvas.width = Canvas.height = Size;
  const Pen = Canvas.getContext("2d");
  const Random = Seeded(Seed * 7919 + 13);
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  const Dots = (Count, Radius, Style, Alpha) =>
  {
    for (let At = 0; At < Count; At++)
    {
      Pen.globalAlpha = Alpha * (0.4 + Random() * 0.6);
      Pen.fillStyle = Style;
      Pen.beginPath();
      Pen.arc(Random() * Size, Random() * Size, Radius * (0.3 + Random()), 0, Math.PI * 2);
      Pen.fill();
    }
    Pen.globalAlpha = 1;
  };
  if (Pattern === "Flakes") { Dots(420, 0.8, "#ffffff", 0.35); Dots(160, 0.7, "#000000", 0.3); }
  if (Pattern === "Coat")
  {
    const Sheen = Pen.createLinearGradient(0, 0, Size, Size);
    Sheen.addColorStop(0, "#ffffff00");
    Sheen.addColorStop(0.45, "#ffffff55");
    Sheen.addColorStop(0.55, "#ffffff10");
    Sheen.addColorStop(1, "#ffffff00");
    Pen.fillStyle = Sheen;
    Pen.fillRect(0, 0, Size, Size);
    Dots(240, 1.6, "#ffffff", 0.05);
  }
  if (Pattern === "Patches")
  {
    // Clusters of small overlapping specks read as corrosion eating outwards, rather than round blobs.
    Dots(500, 0.7, "#000000", 0.25);
    for (let Cluster = 0; Cluster < 9; Cluster++)
    {
      const CX = Random() * Size, CY = Random() * Size, Reach = 6 + Random() * 14;
      for (let At = 0; At < 70; At++)
      {
        const Turn = Random() * Math.PI * 2, Far = Reach * Math.sqrt(-2 * Math.log(Random() + 1e-6)) * 0.5;
        Pen.globalAlpha = 0.35 + Random() * 0.5;
        Pen.fillStyle = Random() < 0.2 ? "#3a1c0c" : Accent;
        Pen.beginPath();
        Pen.arc(CX + Math.cos(Turn) * Far, CY + Math.sin(Turn) * Far, 0.6 + Random() * 2.2, 0, Math.PI * 2);
        Pen.fill();
      }
    }
    Pen.globalAlpha = 1;
  }
  if (Pattern === "Splatter") { Dots(18, 6, Accent, 0.7); Dots(260, 1.6, Accent, 0.7); Dots(500, 0.6, Accent, 0.5); }
  if (Pattern === "Scratches")
  {
    Pen.strokeStyle = Accent;
    for (let At = 0; At < 46; At++)
    {
      Pen.globalAlpha = 0.25 + Random() * 0.5;
      Pen.lineWidth = 0.4 + Random() * 0.9;
      const X = Random() * Size, Y = Random() * Size, Turn = -0.5 + Random() * 0.5, Reach = 8 + Random() * 30;
      Pen.beginPath();
      Pen.moveTo(X, Y);
      Pen.lineTo(X + Math.cos(Turn) * Reach, Y + Math.sin(Turn) * Reach);
      Pen.stroke();
    }
    Pen.globalAlpha = 1;
  }
  if (Pattern === "Stripes")
  {
    Pen.fillStyle = Accent;
    Pen.save();
    Pen.translate(Size / 2, Size / 2);
    Pen.rotate(-0.35);
    Pen.fillRect(-15, -Size, 11, Size * 2);
    Pen.fillRect(4, -Size, 11, Size * 2);
    Pen.restore();
  }
  if (Pattern === "Weave")
  {
    // Over-under ribbons: alternating horizontal and vertical bands with a shaded crossing.
    const Band = 12;
    for (let Row = 0; Row * Band < Size; Row++)
      for (let Col = 0; Col * Band < Size; Col++)
      {
        Pen.fillStyle = (Row + Col) % 2 ? Accent : Colour;
        Pen.globalAlpha = 0.92;
        Pen.fillRect(Col * Band, Row * Band, Band - 1.5, Band - 1.5);
        Pen.globalAlpha = 0.25;
        Pen.fillStyle = "#000000";
        if ((Row + Col) % 2) Pen.fillRect(Col * Band, Row * Band + Band - 4, Band - 1.5, 2.5);
        else Pen.fillRect(Col * Band + Band - 4, Row * Band, 2.5, Band - 1.5);
      }
    Pen.globalAlpha = 1;
  }
  if (Pattern === "Tiles")
  {
    // Diamond tiles with a thin grout line and one accent tile in four.
    const Tile = 24;
    Pen.strokeStyle = "rgba(0,0,0,0.35)";
    for (let Row = -1; Row * Tile < Size + Tile; Row++)
      for (let Col = -1; Col * Tile < Size + Tile; Col++)
      {
        const CX = Col * Tile + (Row % 2 ? Tile / 2 : 0), CY = Row * Tile;
        Pen.fillStyle = (Row * 7 + Col * 13 + Math.floor(Random() * 2)) % 4 === 0 ? Accent : Colour;
        Pen.beginPath();
        Pen.moveTo(CX, CY - Tile / 2);
        Pen.lineTo(CX + Tile / 2, CY);
        Pen.lineTo(CX, CY + Tile / 2);
        Pen.lineTo(CX - Tile / 2, CY);
        Pen.closePath();
        Pen.fill();
        Pen.stroke();
      }
  }
  const Url = Canvas.toDataURL("image/png");
  Painted.set(Key, Url);
  return Url;
}

// ---------------------------------------------------------------------------------------------------- spheres

// SphereStyle({ Albedo, Roughness, Metallic, Coat, Glow }) → CSS background for a round material preview.
export function SphereStyle({ Albedo = "#808080", Roughness = 0.5, Metallic = 0, Coat = 0, Glow = 0 })
{
  const Spread = 18 + Roughness * 46;
  const Shine = Math.round((1 - Roughness) * 90 + Coat * 40);
  const Edge = Metallic > 0.5 ? "#050505" : "#0d0d0d";
  const Highlight = `radial-gradient(circle at 34% 28%, rgba(255,255,255,${Math.min(0.95, Shine / 100)}) 0%, rgba(255,255,255,0) ${Spread}%)`;
  const Reflection = Metallic > 0.5 ? `linear-gradient(170deg, transparent 52%, rgba(255,255,255,0.18) 60%, transparent 70%)` : "linear-gradient(transparent, transparent)";
  const Lit = Glow > 0 ? `radial-gradient(circle at 50% 50%, ${Albedo} 0%, ${Albedo} 40%, transparent 72%)` : "linear-gradient(transparent, transparent)";
  return `${Highlight}, ${Reflection}, ${Lit}, radial-gradient(circle at 40% 36%, ${Albedo} 0%, color-mix(in srgb, ${Albedo} 55%, ${Edge}) 62%, ${Edge} 100%)`;
}

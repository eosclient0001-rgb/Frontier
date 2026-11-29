//============================================================================================================================================
//                                                                SURFACES.JS
//============================================================================================================================================
// 🧩 Procedural surfaces for the Building Generator: canvas-painted brick, ashlar, rustication, render, board-marked concrete, panels,
// cladding, slate, clay tiles, zinc, paving, asphalt, terrazzo, floorboards, louvres, gratings and signs. Each surface is named
// "Look:argument:argument" and resolved once; geometry carries UVs in metres, so a texture's repeat is 1 / its size in metres.

import { THREE } from "../Shared/Studio/Render.js";
import { Stream, ShiftColour, MixColour } from "./Random.js";

const Painted = new Map();

function Canvas(Size)
{
  const Sheet = document.createElement("canvas");
  Sheet.width = Size;
  Sheet.height = Size;
  return Sheet;
}

// Smooth noise: a tiny random canvas scaled up with smoothing, layered at several sizes.
function Mottle(Pen, Size, Random, Cells, Strength, Light = "255,255,255", Dark = "0,0,0")
{
  const Small = Canvas(Cells);
  const Ink = Small.getContext("2d");
  for (let Y = 0; Y < Cells; Y++)
  {
    for (let X = 0; X < Cells; X++)
    {
      const Shade = Random.Next();
      Ink.fillStyle = Shade > 0.5 ? `rgba(${Light},${(Shade - 0.5) * 2 * Strength})` : `rgba(${Dark},${(0.5 - Shade) * 2 * Strength})`;
      Ink.fillRect(X, Y, 1, 1);
    }
  }
  Pen.imageSmoothingEnabled = true;
  Pen.drawImage(Small, 0, 0, Size, Size);
}

function Speckle(Pen, Size, Random, Count, Colours, Largest = 2)
{
  for (let At = 0; At < Count; At++)
  {
    Pen.fillStyle = Colours[At % Colours.length];
    const Side = 0.5 + Random.Next() * Largest;
    Pen.fillRect(Random.Next() * Size, Random.Next() * Size, Side, Side);
  }
}

function Grain(Pen, Size, Random, Amount)
{
  const Pixels = Pen.getImageData(0, 0, Size, Size);
  const Bytes = Pixels.data;
  for (let At = 0; At < Bytes.length; At += 4)
  {
    const Shift = (Random.Next() - 0.5) * Amount;
    Bytes[At] += Shift;
    Bytes[At + 1] += Shift;
    Bytes[At + 2] += Shift;
  }
  Pen.putImageData(Pixels, 0, 0);
}

// ---------------------------------------------------------------------------------------------------- painters
// Each painter returns { Colour: canvas, Relief: canvas | null, Metres: [width, height] }.

function PaintBrick(Colour, Mortar, Seed)
{
  const Size = 1024, Metres = 1.8, Random = new Stream(Seed, "brick" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  const Relief = Canvas(Size), Lift = Relief.getContext("2d");
  const Course = Size / 24, BrickLength = Size / 8, Joint = Math.max(3, Size * 0.01 / Metres);
  Pen.fillStyle = Mortar;
  Pen.fillRect(0, 0, Size, Size);
  Lift.fillStyle = "#202020";
  Lift.fillRect(0, 0, Size, Size);
  for (let Row = 0; Row < 24; Row++)
  {
    const Offset = Row % 2 ? BrickLength / 2 : 0;
    for (let Column = -1; Column < 9; Column++)
    {
      const X = Column * BrickLength + Offset, Y = Row * Course;
      const Burn = Random.Chance(0.08) ? 0.7 : 1;
      Pen.fillStyle = ShiftColour(MixColour(Colour, "#000000", 1 - Burn), Random, 0.12);
      Pen.fillRect(X + Joint / 2, Y + Joint / 2, BrickLength - Joint, Course - Joint);
      Lift.fillStyle = `rgb(${200 + Random.Whole(0, 40)},${200 + Random.Whole(0, 40)},${200 + Random.Whole(0, 40)})`;
      Lift.fillRect(X + Joint / 2, Y + Joint / 2, BrickLength - Joint, Course - Joint);
    }
  }
  Mottle(Pen, Size, Random, 48, 0.16);
  Speckle(Pen, Size, Random, 9000, ["#00000030", "#ffffff22", "#3a1a1018"], 2.5);
  Grain(Pen, Size, Random, 18);
  return { Colour: Sheet, Relief, Metres: [Metres, Metres] };
}

function PaintSoldier(Colour, Seed)
{
  const Size = 512, Random = new Stream(Seed, "soldier" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = "#c9c2b4";
  Pen.fillRect(0, 0, Size, Size);
  const Width = Size / 8;
  for (let Column = 0; Column < 8; Column++)
  {
    Pen.fillStyle = ShiftColour(Colour, Random, 0.1);
    Pen.fillRect(Column * Width + 2, 2, Width - 4, Size - 4);
  }
  Grain(Pen, Size, Random, 16);
  return { Colour: Sheet, Relief: null, Metres: [0.6, 0.6] };
}

function PaintAshlar(Colour, Seed, Rustic = false)
{
  const Size = 1024, Random = new Stream(Seed, "ashlar" + Colour + Rustic);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  const Relief = Canvas(Size), Lift = Relief.getContext("2d");
  const Metres = 2.4, Course = Size / (Rustic ? 6 : 8), Block = Size / (Rustic ? 2 : 4);
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  Lift.fillStyle = "#d0d0d0";
  Lift.fillRect(0, 0, Size, Size);
  const Rows = Math.round(Size / Course);
  for (let Row = 0; Row < Rows; Row++)
  {
    const Offset = Row % 2 ? Block / 2 : 0;
    for (let Column = -1; Column < Size / Block + 1; Column++)
    {
      Pen.fillStyle = ShiftColour(Colour, Random, 0.035);
      Pen.fillRect(Column * Block + Offset + 1, Row * Course + 1, Block - 2, Course - 2);
      if (!Rustic)
      {
        Pen.fillStyle = MixColour(Colour, "#000000", 0.18);
        Pen.fillRect(Column * Block + Offset, Row * Course, 2, Course);
      }
    }
    // Joints: fine lines for ashlar, deep V grooves for rustication (horizontal only, the French way).
    const Groove = Rustic ? 14 : 2;
    const Shadow = Pen.createLinearGradient(0, Row * Course, 0, Row * Course + Groove);
    Shadow.addColorStop(0, MixColour(Colour, "#000000", Rustic ? 0.55 : 0.25));
    Shadow.addColorStop(1, MixColour(Colour, "#000000", Rustic ? 0.15 : 0.1));
    Pen.fillStyle = Shadow;
    Pen.fillRect(0, Row * Course, Size, Groove);
    Lift.fillStyle = "#101010";
    Lift.fillRect(0, Row * Course, Size, Groove);
  }
  Mottle(Pen, Size, Random, 32, 0.1);
  Mottle(Pen, Size, Random, 96, 0.06);
  Speckle(Pen, Size, Random, 5000, ["#00000014", "#ffffff18"], 2);
  Grain(Pen, Size, Random, 10);
  return { Colour: Sheet, Relief, Metres: [Metres, Rustic ? Metres * 1.25 : Metres] };
}

function PaintStucco(Colour, Seed)
{
  const Size = 512, Random = new Stream(Seed, "stucco" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  Mottle(Pen, Size, Random, 12, 0.08);
  Mottle(Pen, Size, Random, 40, 0.07);
  // Faint rain streaks.
  for (let At = 0; At < 30; At++)
  {
    Pen.fillStyle = "rgba(60,50,40,0.025)";
    Pen.fillRect(Random.Next() * Size, Random.Next() * Size * 0.5, 2 + Random.Next() * 6, Size * (0.2 + Random.Next() * 0.6));
  }
  Grain(Pen, Size, Random, 14);
  return { Colour: Sheet, Relief: Sheet, Metres: [3, 3] };
}

function PaintStone(Colour, Seed)
{
  const Size = 256, Random = new Stream(Seed, "stone" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  Mottle(Pen, Size, Random, 16, 0.07);
  Grain(Pen, Size, Random, 10);
  return { Colour: Sheet, Relief: null, Metres: [1.2, 1.2] };
}

function PaintConcrete(Colour, Seed)
{
  const Size = 1024, Random = new Stream(Seed, "concrete" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  Mottle(Pen, Size, Random, 24, 0.12);
  // Board marks: 150 mm planks over 2.4 m, with offset butt joints and tie holes on a 600 mm lattice.
  const Plank = Size / 16;
  for (let Row = 0; Row < 16; Row++)
  {
    Pen.fillStyle = `rgba(${Random.Chance(0.5) ? "255,255,255" : "0,0,0"},${0.02 + Random.Next() * 0.04})`;
    Pen.fillRect(0, Row * Plank, Size, Plank);
    Pen.fillStyle = "rgba(0,0,0,0.12)";
    Pen.fillRect(0, Row * Plank, Size, 2);
    Pen.fillRect(Random.Next() * Size, Row * Plank, 2, Plank);
  }
  for (let Y = 0; Y < 4; Y++)
  {
    for (let X = 0; X < 4; X++)
    {
      Pen.fillStyle = "rgba(30,30,30,0.5)";
      Pen.beginPath();
      Pen.arc((X + 0.5) * Size / 4, (Y + 0.5) * Size / 4, 5, 0, Math.PI * 2);
      Pen.fill();
    }
  }
  Speckle(Pen, Size, Random, 7000, ["#00000020", "#ffffff14"], 2);
  Grain(Pen, Size, Random, 16);
  return { Colour: Sheet, Relief: Sheet, Metres: [2.4, 2.4] };
}

function PaintPanel(Colour, Seed)
{
  const Size = 512, Random = new Stream(Seed, "panel" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  for (let Row = 0; Row < 2; Row++)
  {
    for (let Column = 0; Column < 2; Column++)
    {
      Pen.fillStyle = ShiftColour(Colour, Random, 0.025);
      Pen.fillRect(Column * Size / 2 + 3, Row * Size / 2 + 3, Size / 2 - 6, Size / 2 - 6);
    }
  }
  Pen.fillStyle = "rgba(0,0,0,0.45)";
  Pen.fillRect(0, 0, Size, 3);
  Pen.fillRect(0, Size / 2 - 1, Size, 3);
  Pen.fillRect(0, 0, 3, Size);
  Pen.fillRect(Size / 2 - 1, 0, 3, Size);
  Grain(Pen, Size, Random, 6);
  return { Colour: Sheet, Relief: null, Metres: [3, 1.6] };
}

function PaintTimber(Colour, Seed)
{
  const Size = 512, Random = new Stream(Seed, "timber" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  const Boards = 6, Width = Size / Boards;
  for (let Board = 0; Board < Boards; Board++)
  {
    const Tone = ShiftColour(Colour, Random, 0.12);
    Pen.fillStyle = Tone;
    Pen.fillRect(Board * Width, 0, Width, Size);
    for (let Line = 0; Line < 26; Line++)
    {
      Pen.strokeStyle = `rgba(40,25,10,${0.05 + Random.Next() * 0.1})`;
      Pen.lineWidth = 1 + Random.Next() * 1.5;
      const X = Board * Width + Random.Next() * Width;
      Pen.beginPath();
      Pen.moveTo(X, 0);
      Pen.bezierCurveTo(X + Random.Range(-6, 6), Size * 0.3, X + Random.Range(-6, 6), Size * 0.7, X + Random.Range(-4, 4), Size);
      Pen.stroke();
    }
    Pen.fillStyle = "rgba(0,0,0,0.5)";
    Pen.fillRect(Board * Width, 0, 3, Size);
  }
  return { Colour: Sheet, Relief: null, Metres: [0.9, 2.4] };
}

function PaintGranite(Colour, Seed)
{
  const Size = 512, Random = new Stream(Seed, "granite" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  Speckle(Pen, Size, Random, 26000, ["#00000055", "#ffffff40", "#7a6a6040", "#20202060"], 3);
  Pen.fillStyle = "rgba(0,0,0,0.45)";
  for (let Row = 0; Row < 2; Row++) Pen.fillRect(0, Row * Size / 2, Size, 3);
  Pen.fillRect(0, 0, 3, Size);
  Pen.fillRect(Size / 2, Size / 2, 3, Size / 2);
  return { Colour: Sheet, Relief: null, Metres: [1.6, 1.6] };
}

function PaintTiles(Colour, Seed, Count = 8, Joint = "#e8e4dc")
{
  const Size = 512, Random = new Stream(Seed, "tiles" + Colour + Count);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = Joint;
  Pen.fillRect(0, 0, Size, Size);
  const Tile = Size / Count;
  for (let Row = 0; Row < Count; Row++)
  {
    for (let Column = 0; Column < Count; Column++)
    {
      Pen.fillStyle = ShiftColour(Colour, Random, 0.06);
      Pen.fillRect(Column * Tile + 2, Row * Tile + 2, Tile - 4, Tile - 4);
      Pen.fillStyle = "rgba(255,255,255,0.12)";
      Pen.fillRect(Column * Tile + 3, Row * Tile + 3, Tile - 8, 3);
    }
  }
  return { Colour: Sheet, Relief: null, Metres: [Count * 0.15, Count * 0.15] };
}

function PaintRoofing(Colour, Seed, Look)
{
  const Size = 512, Random = new Stream(Seed, "roof" + Colour + Look);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = MixColour(Colour, "#000000", 0.4);
  Pen.fillRect(0, 0, Size, Size);
  const Rows = Look === "Slate" ? 12 : 10, Height = Size / Rows, Width = Size / (Look === "Slate" ? 6 : 8);
  for (let Row = 0; Row < Rows; Row++)
  {
    const Offset = Row % 2 ? Width / 2 : 0;
    for (let Column = -1; Column < Size / Width + 1; Column++)
    {
      const X = Column * Width + Offset, Y = Row * Height;
      const Tone = ShiftColour(Colour, Random, Look === "Slate" ? 0.08 : 0.12);
      const Fade = Pen.createLinearGradient(0, Y, 0, Y + Height);
      Fade.addColorStop(0, MixColour(Tone, "#000000", 0.25));
      Fade.addColorStop(1, Tone);
      Pen.fillStyle = Fade;
      if (Look === "ClayTile")
      {
        Pen.beginPath();
        Pen.ellipse(X + Width / 2, Y + Height * 0.55, Width / 2 - 1, Height * 0.55, 0, 0, Math.PI * 2);
        Pen.fill();
      }
      else Pen.fillRect(X + 1, Y + 1, Width - 2, Height - 1);
    }
  }
  Grain(Pen, Size, Random, 12);
  return { Colour: Sheet, Relief: Sheet, Metres: [Look === "Slate" ? 1.8 : 2.0, Look === "Slate" ? 2.4 : 2.2] };
}

function PaintSeams(Colour, Seed)
{
  const Size = 256, Random = new Stream(Seed, "zinc" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  Mottle(Pen, Size, Random, 10, 0.08);
  for (let Column = 0; Column < 4; Column++)
  {
    Pen.fillStyle = "rgba(255,255,255,0.25)";
    Pen.fillRect(Column * Size / 4, 0, 2, Size);
    Pen.fillStyle = "rgba(0,0,0,0.35)";
    Pen.fillRect(Column * Size / 4 + 2, 0, 3, Size);
  }
  return { Colour: Sheet, Relief: null, Metres: [2.0, 2.0] };
}

function PaintGround(Colour, Seed, Look)
{
  const Size = 1024, Random = new Stream(Seed, "ground" + Colour + Look);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  Mottle(Pen, Size, Random, 20, 0.12);
  if (Look === "Asphalt")
  {
    Speckle(Pen, Size, Random, 60000, ["#00000040", "#ffffff22", "#55555540"], 2);
    for (let At = 0; At < 5; At++)
    {
      Pen.strokeStyle = "rgba(0,0,0,0.25)";
      Pen.lineWidth = 2;
      Pen.beginPath();
      let X = Random.Next() * Size, Y = Random.Next() * Size;
      Pen.moveTo(X, Y);
      for (let Step = 0; Step < 8; Step++)
      {
        X += Random.Range(-40, 40);
        Y += Random.Range(-40, 40);
        Pen.lineTo(X, Y);
      }
      Pen.stroke();
    }
  }
  if (Look === "Paving")
  {
    const Slab = Size / 6;
    for (let Row = 0; Row < 6; Row++)
    {
      for (let Column = 0; Column < 6; Column++)
      {
        Pen.fillStyle = ShiftColour(Colour, Random, 0.05);
        Pen.globalAlpha = 0.5;
        Pen.fillRect(Column * Slab + 3, Row * Slab + 3, Slab - 6, Slab - 6);
        Pen.globalAlpha = 1;
      }
      Pen.fillStyle = "rgba(0,0,0,0.3)";
      Pen.fillRect(0, Row * Slab, Size, 3);
      Pen.fillRect(Row * Slab, 0, 3, Size);
    }
    Speckle(Pen, Size, Random, 20000, ["#00000020", "#ffffff18"], 2);
  }
  if (Look === "Gravel") Speckle(Pen, Size, Random, 90000, ["#00000050", "#ffffff40", "#8a7a6a50"], 4);
  if (Look === "Terrazzo") Speckle(Pen, Size, Random, 30000, ["#00000030", "#ffffff60", "#a0806050", "#60708050"], 5);
  Grain(Pen, Size, Random, 14);
  const Metres = { Asphalt: 6, Paving: 3.6, Gravel: 3, Terrazzo: 2, Membrane: 4 }[Look] || 4;
  return { Colour: Sheet, Relief: Look === "Asphalt" || Look === "Gravel" ? Sheet : null, Metres: [Metres, Metres] };
}

function PaintFloorboards(Colour, Seed)
{
  const Size = 512, Random = new Stream(Seed, "boards" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  const Rows = 8, Height = Size / Rows;
  for (let Row = 0; Row < Rows; Row++)
  {
    let X = -Random.Next() * Size * 0.5;
    while (X < Size)
    {
      const Length = Size * (0.4 + Random.Next() * 0.5);
      Pen.fillStyle = ShiftColour(Colour, Random, 0.1);
      Pen.fillRect(X + 1, Row * Height + 1, Length - 2, Height - 2);
      X += Length;
    }
  }
  Grain(Pen, Size, Random, 10);
  return { Colour: Sheet, Relief: null, Metres: [1.6, 1.6] };
}

function PaintLouvre(Colour, Seed)
{
  const Size = 128, Random = new Stream(Seed, "louvre" + Colour);
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  for (let Row = 0; Row < 8; Row++)
  {
    const Slat = Pen.createLinearGradient(0, Row * 16, 0, Row * 16 + 16);
    Slat.addColorStop(0, MixColour(Colour, "#ffffff", 0.15));
    Slat.addColorStop(0.7, Colour);
    Slat.addColorStop(1, MixColour(Colour, "#000000", 0.55));
    Pen.fillStyle = Slat;
    Pen.fillRect(0, Row * 16, Size, 16);
  }
  Grain(Pen, Size, Random, 8);
  return { Colour: Sheet, Relief: null, Metres: [0.5, 0.5] };
}

function PaintStripes(First, Second)
{
  const Size = 256;
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  for (let Column = 0; Column < 8; Column++)
  {
    Pen.fillStyle = Column % 2 ? Second : First;
    Pen.fillRect(Column * Size / 8, 0, Size / 8, Size);
  }
  return { Colour: Sheet, Relief: null, Metres: [1.2, 1.2] };
}

function PaintGrille(Colour, Holes)
{
  const Size = 128;
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = Colour;
  Pen.fillRect(0, 0, Size, Size);
  Pen.globalCompositeOperation = "destination-out";
  if (Holes === "Grating")
  {
    for (let X = 0; X < 8; X++) for (let Y = 0; Y < 2; Y++) Pen.fillRect(X * 16 + 3, Y * 64 + 3, 11, 58);
  }
  else
  {
    for (let X = 0; X < 8; X++)
    {
      for (let Y = 0; Y < 8; Y++)
      {
        Pen.beginPath();
        Pen.arc(X * 16 + 8 + (Y % 2) * 4, Y * 16 + 8, 4.6, 0, Math.PI * 2);
        Pen.fill();
      }
    }
  }
  Pen.globalCompositeOperation = "source-over";
  return { Colour: Sheet, Relief: null, Metres: Holes === "Grating" ? [0.4, 0.4] : [0.3, 0.3] };
}

function PaintSolarCells()
{
  const Size = 256;
  const Sheet = Canvas(Size), Pen = Sheet.getContext("2d");
  Pen.fillStyle = "#c9ccd2";
  Pen.fillRect(0, 0, Size, Size);
  for (let Row = 0; Row < 6; Row++)
  {
    for (let Column = 0; Column < 4; Column++)
    {
      Pen.fillStyle = "#1b2a4a";
      Pen.fillRect(Column * 64 + 2, Row * 42.6 + 2, 60, 38);
      Pen.fillStyle = "rgba(255,255,255,0.12)";
      Pen.fillRect(Column * 64 + 2, Row * 42.6 + 20, 60, 1);
    }
  }
  return { Colour: Sheet, Relief: null, Metres: [1.0, 1.65] };
}

// Shop and building signs: unique textures, uv 0–1.
export function PaintSign(Text, Look)
{
  const Width = 1024, Height = 160;
  const Sheet = document.createElement("canvas");
  Sheet.width = Width;
  Sheet.height = Height;
  const Pen = Sheet.getContext("2d");
  if (Look.Ground !== "transparent")
  {
    Pen.fillStyle = Look.Ground;
    Pen.fillRect(0, 0, Width, Height);
    if (Look.Rule)
    {
      Pen.strokeStyle = Look.Ink;
      Pen.globalAlpha = 0.6;
      Pen.lineWidth = 4;
      Pen.strokeRect(14, 14, Width - 28, Height - 28);
      Pen.globalAlpha = 1;
    }
  }
  Pen.fillStyle = Look.Ink;
  Pen.textAlign = "center";
  Pen.textBaseline = "middle";
  let Size = Look.Size || 92;
  Pen.font = `${Look.Weight || 600} ${Size}px ${Look.Face || "sans-serif"}`;
  if (Look.Spacing) Pen.letterSpacing = Look.Spacing + "px";
  while (Pen.measureText(Text).width > Width * 0.86 && Size > 20)
  {
    Size -= 4;
    Pen.font = `${Look.Weight || 600} ${Size}px ${Look.Face || "sans-serif"}`;
  }
  Pen.fillText(Text, Width / 2, Height / 2 + 4);
  const Texture = new THREE.CanvasTexture(Sheet);
  Texture.colorSpace = THREE.SRGBColorSpace;
  Texture.anisotropy = 4;
  return { Texture, Aspect: Width / Height };
}

function Textured(Name, Painting, Wrap = true)
{
  const Colour = new THREE.CanvasTexture(Painting.Colour);
  Colour.colorSpace = THREE.SRGBColorSpace;
  Colour.anisotropy = 8;
  if (Wrap)
  {
    Colour.wrapS = Colour.wrapT = THREE.RepeatWrapping;
    Colour.repeat.set(1 / Painting.Metres[0], 1 / Painting.Metres[1]);
  }
  let Relief = null;
  if (Painting.Relief)
  {
    Relief = Painting.Relief === Painting.Colour ? new THREE.CanvasTexture(Painting.Colour) : new THREE.CanvasTexture(Painting.Relief);
    Relief.wrapS = Relief.wrapT = THREE.RepeatWrapping;
    Relief.repeat.copy(Colour.repeat);
  }
  return { Colour, Relief };
}

// ---------------------------------------------------------------------------------------------------- surface library

export class SurfaceLibrary
{
  constructor()
  {
    this.Resolved = new Map();
    this.Glowing = [];
    this.Clipping = [];
  }

  // Surfaces whose geometry keeps its own uv (signs); all others take uv in metres.
  KeepsUv(Name)
  {
    return Name.startsWith("Sign");
  }

  CastsShadow(Name)
  {
    return !/^(Glass|Lamp|Room|Fabric|Sign|Marking)/.test(Name);
  }

  Resolve(Name)
  {
    if (this.Resolved.has(Name)) return this.Resolved.get(Name);
    const Surface = this.Construct(Name);
    Surface.name = Name;
    Surface.clippingPlanes = this.Clipping;
    this.Resolved.set(Name, Surface);
    return Surface;
  }

  Construct(Name)
  {
    const [Look, First = "#888888", Second = "#cccccc"] = Name.split(":");
    const Seed = 7;
    const Lit = (Painting, Options) =>
    {
      const Key = Look + First + Second;
      if (!Painted.has(Key)) Painted.set(Key, Textured(Key, Painting()));
      const Textures = Painted.get(Key);
      return new THREE.MeshStandardMaterial({ map: Textures.Colour, bumpMap: Textures.Relief, bumpScale: Textures.Relief ? 1.2 : 0, ...Options });
    };
    switch (Look)
    {
      case "Brick": return Lit(() => PaintBrick(First, Second, Seed), { roughness: 0.9 });
      case "Soldier": return Lit(() => PaintSoldier(First, Seed), { roughness: 0.9 });
      case "Ashlar": return Lit(() => PaintAshlar(First, Seed), { roughness: 0.85 });
      case "Rustic": return Lit(() => PaintAshlar(First, Seed, true), { roughness: 0.85 });
      case "Stucco": return Lit(() => PaintStucco(First, Seed), { roughness: 0.92, bumpScale: 0.6 });
      case "Stone": return Lit(() => PaintStone(First, Seed), { roughness: 0.8 });
      case "Concrete": return Lit(() => PaintConcrete(First, Seed), { roughness: 0.9, bumpScale: 0.8 });
      case "Panel": return Lit(() => PaintPanel(First, Seed), { roughness: 0.45, metalness: 0.35 });
      case "Timber": return Lit(() => PaintTimber(First, Seed), { roughness: 0.75 });
      case "Granite": return Lit(() => PaintGranite(First, Seed), { roughness: 0.4 });
      case "Tiles": return Lit(() => PaintTiles(First, Seed, 8), { roughness: 0.3 });
      case "Mosaic": return Lit(() => PaintTiles(First, Seed, 24, "#d8d4cc"), { roughness: 0.35 });
      case "Slate": return Lit(() => PaintRoofing(First, Seed, "Slate"), { roughness: 0.7, bumpScale: 0.8 });
      case "ClayTile": return Lit(() => PaintRoofing(First, Seed, "ClayTile"), { roughness: 0.8, bumpScale: 1 });
      case "Zinc": return Lit(() => PaintSeams(First, Seed), { roughness: 0.4, metalness: 0.5 });
      case "Asphalt": return Lit(() => PaintGround(First, Seed, "Asphalt"), { roughness: 0.95, bumpScale: 0.6 });
      case "Paving": return Lit(() => PaintGround(First, Seed, "Paving"), { roughness: 0.9 });
      case "Gravel": return Lit(() => PaintGround(First, Seed, "Gravel"), { roughness: 1, bumpScale: 1.5 });
      case "Membrane": return Lit(() => PaintGround(First, Seed, "Membrane"), { roughness: 0.85 });
      case "Terrazzo": return Lit(() => PaintGround(First, Seed, "Terrazzo"), { roughness: 0.35 });
      case "Floorboards": return Lit(() => PaintFloorboards(First, Seed), { roughness: 0.6 });
      case "Louvre": return Lit(() => PaintLouvre(First, Seed), { roughness: 0.6 });
      case "Stripes": return Lit(() => PaintStripes(First, Second), { roughness: 0.9, side: THREE.DoubleSide });
      case "Grating": return Lit(() => PaintGrille(First, "Grating"), { roughness: 0.6, metalness: 0.4, alphaTest: 0.5, side: THREE.DoubleSide });
      case "Perforated": return Lit(() => PaintGrille(First, "Holes"), { roughness: 0.5, metalness: 0.4, alphaTest: 0.5, side: THREE.DoubleSide });
      case "Solar": return Lit(() => PaintSolarCells(), { roughness: 0.2, metalness: 0.5 });
      case "Paint": return new THREE.MeshStandardMaterial({ color: First, roughness: 0.55 });
      case "Matte": return new THREE.MeshStandardMaterial({ color: First, roughness: 0.95 });
      case "Metal": return new THREE.MeshStandardMaterial({ color: First, roughness: 0.4, metalness: 0.75 });
      case "Chrome": return new THREE.MeshStandardMaterial({ color: "#c9ccd0", roughness: 0.18, metalness: 1 });
      case "Brass": return new THREE.MeshStandardMaterial({ color: "#b08d4a", roughness: 0.3, metalness: 1 });
      case "Glass":
        return new THREE.MeshStandardMaterial({ color: "#8fa3ad", roughness: 0.03, metalness: 0.15, transparent: true, opacity: 0.34, envMapIntensity: 2.2, depthWrite: false });
      case "GlassTint":
        return new THREE.MeshStandardMaterial({ color: First, roughness: 0.06, metalness: 0.45, transparent: true, opacity: 0.58, envMapIntensity: 2.4, depthWrite: false });
      case "Spandrel":
        return new THREE.MeshStandardMaterial({ color: MixColour(First, "#000000", 0.45), roughness: 0.12, metalness: 0.7, envMapIntensity: 1.6 });
      case "GlassRail":
        return new THREE.MeshStandardMaterial({ color: "#9fc0bc", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
      case "Room":
      case "Fabric":
      case "Goods":
      {
        const Surface = new THREE.MeshStandardMaterial({ color: First, roughness: 0.9, side: Look === "Fabric" ? THREE.DoubleSide : THREE.FrontSide });
        return Surface;
      }
      case "RoomLit":
      case "FabricLit":
      {
        const Surface = new THREE.MeshStandardMaterial({ color: First, roughness: 0.9, emissive: MixColour(First, "#ffb35c", 0.55), side: Look === "FabricLit" ? THREE.DoubleSide : THREE.FrontSide });
        Surface.userData.Glow = Look === "FabricLit" ? 1.1 : 0.85;
        this.Glowing.push(Surface);
        return Surface;
      }
      case "Lamp":
      {
        const Surface = new THREE.MeshStandardMaterial({ color: "#fff4dc", emissive: First === "#888888" ? "#ffd59a" : First, roughness: 0.3 });
        Surface.userData.Glow = 2.4;
        this.Glowing.push(Surface);
        return Surface;
      }
      case "Foliage": return Lit(() => ({ ...PaintStucco(First, Seed), Metres: [1.2, 1.2] }), { roughness: 0.95, flatShading: true });
      case "Marking": return new THREE.MeshStandardMaterial({ color: First === "#888888" ? "#e9e6dc" : First, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
      default: return new THREE.MeshStandardMaterial({ color: First, roughness: 0.7 });
    }
  }

  // Lit rooms, curtains and lamps glow by time of day.
  AssignGlow(Strength)
  {
    for (const Surface of this.Glowing) Surface.emissiveIntensity = Surface.userData.Glow * Strength;
  }
}

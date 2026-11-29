//============================================================================================================================================
//                                                                OPENINGS.JS
//============================================================================================================================================
// 🧩 Walls with openings, windows, doors, surrounds, shutters and the rooms behind the glass. Everything is built in facade space:
// x runs along the face, y up from the level floor, z out of the wall (outer plane z = 0, inner plane z = −thickness).

import { THREE } from "../Shared/Studio/Render.js";
import { Within, Tilt } from "./Accumulator.js";
import { MixColour } from "./Random.js";

const Traditional = new Set(["Sash", "Casement", "French", "Arched"]);
const Modern = new Set(["Picture", "Tilt-turn", "Ribbon", "Curtain wall"]);

// ---------------------------------------------------------------------------------------------------- walls

// Arch header: a wall piece from the spring line to the top with the arch cut out.
function ArchHeader(Acc, Part, Surface, Placement, Opening, Top, Thickness)
{
  const Spring = Opening.Y1 - Opening.Arch.Rise;
  const Middle = (Opening.U0 + Opening.U1) / 2, Half = (Opening.U1 - Opening.U0) / 2;
  const Outline = new THREE.Shape();
  Outline.moveTo(Opening.U0, Spring);
  Outline.lineTo(Opening.U0, Top);
  Outline.lineTo(Opening.U1, Top);
  Outline.lineTo(Opening.U1, Spring);
  if (Opening.Arch.Rise >= Half - 0.001) Outline.absarc(Middle, Spring, Half, 0, Math.PI, false);
  else
  {
    const Rise = Opening.Arch.Rise, Radius = (Half * Half + Rise * Rise) / (2 * Rise), Centre = Spring + Rise - Radius;
    const Start = Math.atan2(Spring - Centre, Half);
    Outline.absarc(Middle, Centre, Radius, Start, Math.PI - Start, false);
  }
  const Geometry = new THREE.ExtrudeGeometry(Outline, { depth: Thickness, bevelEnabled: false, curveSegments: 20 });
  Geometry.translate(0, 0, -Thickness);
  Acc.Shape(Part, Surface, Geometry, Placement);
}

// Wall run from U0 to U1, Height tall, with openings ({ U0, U1, Y0, Y1, Arch }) cut as piers, sill walls and headers.
export function ConstructWall(Acc, Part, Surface, Placement, U0, U1, Height, Openings, Thickness)
{
  const Sorted = Openings.filter((Opening) => Opening.U1 > U0 && Opening.U0 < U1).sort((A, B) => A.U0 - B.U0);
  let Cursor = U0;
  for (const Opening of Sorted)
  {
    const Left = Math.max(Opening.U0, U0), Right = Math.min(Opening.U1, U1);
    if (Left > Cursor + 0.001) Acc.Span(Part, Surface, Placement, Cursor, 0, -Thickness, Left, Height, 0);
    if (Opening.Y0 > 0.001) Acc.Span(Part, Surface, Placement, Left, 0, -Thickness, Right, Opening.Y0, 0);
    if (Opening.Arch && Opening.Y1 <= Height + 0.001) ArchHeader(Acc, Part, Surface, Placement, Opening, Height, Thickness);
    else if (Opening.Y1 < Height - 0.001) Acc.Span(Part, Surface, Placement, Left, Opening.Y1, -Thickness, Right, Height, 0);
    Cursor = Math.max(Cursor, Right);
  }
  if (Cursor < U1 - 0.001) Acc.Span(Part, Surface, Placement, Cursor, 0, -Thickness, U1, Height, 0);
}

// Boxes laid tangent to an arc in the facade plane (arch casings, voussoirs, brick rings).
export function ArcBoxes(Acc, Part, Surface, Placement, Centre, Spring, Radius, Start, End, Segments, Radial, Z0, Z1)
{
  const Step = (End - Start) / Segments;
  for (let At = 0; At < Segments; At++)
  {
    const Angle = Start + Step * (At + 0.5);
    const Middle = Radius + Radial / 2;
    const Length = Middle * Math.abs(Step) * 1.04;
    const X = Centre + Math.cos(Angle) * Middle, Y = Spring + Math.sin(Angle) * Middle;
    const Turned = Placement.clone().multiply(new THREE.Matrix4().makeRotationZ(Angle - Math.PI / 2).setPosition(X, Y, (Z0 + Z1) / 2));
    Acc.Box(Part, Surface, Turned, 0, 0, 0, Length, Radial, Z1 - Z0);
  }
}

function ArchGeometry(Opening)
{
  const Half = (Opening.U1 - Opening.U0) / 2, Rise = Opening.Arch.Rise;
  if (Rise >= Half - 0.001) return { Radius: Half, Centre: Opening.Y1 - Rise, Start: 0, End: Math.PI };
  const Radius = (Half * Half + Rise * Rise) / (2 * Rise), Spring = Opening.Y1 - Rise, Centre = Spring + Rise - Radius;
  const Start = Math.atan2(Spring - Centre, Half);
  return { Radius, Centre, Start, End: Math.PI - Start };
}

// Glass filling the arched head of an opening (fan shape from the arch centre, clipped at the spring line).
function ArchGlass(Acc, Part, Surface, Placement, Opening, Inset, Z)
{
  const Shape = ArchGeometry(Opening), Middle = (Opening.U0 + Opening.U1) / 2, Spring = Opening.Y1 - Opening.Arch.Rise;
  const Outline = new THREE.Shape();
  Outline.moveTo(Opening.U0 + Inset, Spring);
  Outline.absarc(Middle, Shape.Centre, Shape.Radius - Inset, Math.PI - Shape.Start, Shape.Start, true);
  Outline.lineTo(Opening.U1 - Inset, Spring);
  Outline.lineTo(Opening.U0 + Inset, Spring);
  const Geometry = new THREE.ShapeGeometry(Outline, 20);
  Geometry.translate(0, 0, Z);
  Acc.Shape(Part, Surface, Geometry, Placement);
}

// ---------------------------------------------------------------------------------------------------- windows

function Bars(Acc, Part, Surface, Placement, X0, Y0, X1, Y1, Columns, Rows, Z, Width = 0.022)
{
  for (let Column = 1; Column < Columns; Column++)
  {
    const X = X0 + ((X1 - X0) * Column) / Columns;
    Acc.Span(Part, Surface, Placement, X - Width / 2, Y0, Z - 0.015, X + Width / 2, Y1, Z + 0.015);
  }
  for (let Row = 1; Row < Rows; Row++)
  {
    const Y = Y0 + ((Y1 - Y0) * Row) / Rows;
    Acc.Span(Part, Surface, Placement, X0, Y - Width / 2, Z - 0.015, X1, Y + Width / 2, Z + 0.015);
  }
}

function GlazingDivisions(Glazing, Portrait)
{
  switch (Glazing)
  {
    case "Two over two": return Portrait ? [2, 1] : [1, 2];
    case "Six over six": return [3, 2];
    case "Small panes": return [3, 4];
    default: return [1, 1];
  }
}

// A rectangular leaf: casing rails plus glass, optionally with bars.
function Leaf(Acc, Part, Job, Placement, X0, Y0, X1, Y1, Z, Rail, Columns = 1, Rows = 1, Casing = Job.Surf.Casing)
{
  const Depth = 0.055;
  Acc.Span(Part, Casing, Placement, X0, Y0, Z - Depth / 2, X0 + Rail, Y1, Z + Depth / 2);
  Acc.Span(Part, Casing, Placement, X1 - Rail, Y0, Z - Depth / 2, X1, Y1, Z + Depth / 2);
  Acc.Span(Part, Casing, Placement, X0 + Rail, Y0, Z - Depth / 2, X1 - Rail, Y0 + Rail * 1.3, Z + Depth / 2);
  Acc.Span(Part, Casing, Placement, X0 + Rail, Y1 - Rail, Z - Depth / 2, X1 - Rail, Y1, Z + Depth / 2);
  Acc.Span(Part, Job.Surf.Glass, Placement, X0 + Rail, Y0 + Rail * 1.3, Z - 0.005, X1 - Rail, Y1 - Rail, Z + 0.005);
  if (Columns > 1 || Rows > 1) Bars(Acc, Part, Casing, Placement, X0 + Rail, Y0 + Rail * 1.3, X1 - Rail, Y1 - Rail, Columns, Rows, Z, Rail * 0.4);
}

// Leaf turned on a vertical hinge (casements) or tilted on its sill (tilt-turn, hoppers).
function Hinged(Placement, HingeX, HingeY, Z, Turn, Tilted)
{
  const Moved = Within(Placement, HingeX, HingeY, Z, 0);
  const Rotated = Tilted ? Tilt(Moved, Turn, 0) : Within(Moved, 0, 0, 0, Turn);
  return Within(Rotated, -HingeX, -HingeY, -Z, 0);
}

export function ConstructWindow(Job, Part, Placement, Opening)
{
  const { Acc, Surf, Spec } = Job;
  const Random = Opening.Random;
  const Style = Opening.Style;
  const Width = Opening.U1 - Opening.U0;
  const Reveal = Style === "Curtain wall" ? 0.02 : Modern.has(Style) ? 0.17 : 0.11;
  const Rail = Style === "Industrial" ? 0.04 : Modern.has(Style) ? 0.055 : 0.065;
  const Z = -Reveal - 0.035;
  const Casing = Modern.has(Style) || Style === "Industrial" ? Surf.Metal : Surf.Casing;
  const Spring = Opening.Arch ? Opening.Y1 - Opening.Arch.Rise : Opening.Y1;
  const Top = Spring;
  Acc.Counts.Windows++;

  // Outer casing.
  if (Style !== "Curtain wall")
  {
    Acc.Span(Part, Casing, Placement, Opening.U0, Opening.Y0, Z - 0.04, Opening.U0 + Rail, Top, Z + 0.04);
    Acc.Span(Part, Casing, Placement, Opening.U1 - Rail, Opening.Y0, Z - 0.04, Opening.U1, Top, Z + 0.04);
    Acc.Span(Part, Casing, Placement, Opening.U0, Opening.Y0, Z - 0.04, Opening.U1, Opening.Y0 + Rail * 1.4, Z + 0.04);
    if (!Opening.Arch) Acc.Span(Part, Casing, Placement, Opening.U0, Top - Rail, Z - 0.04, Opening.U1, Top, Z + 0.04);
    else
    {
      const Shape = ArchGeometry(Opening), Middle = (Opening.U0 + Opening.U1) / 2;
      ArcBoxes(Acc, Part, Casing, Placement, Middle, Shape.Centre, Shape.Radius - Rail, Shape.Start, Shape.End, 14, Rail, Z - 0.04, Z + 0.04);
      Acc.Span(Part, Casing, Placement, Opening.U0, Spring - Rail / 2, Z - 0.035, Opening.U1, Spring + Rail / 2, Z + 0.035);
      ArchGlass(Acc, Part, Surf.Glass, Placement, Opening, Rail, Z);
      // Fanlight bars radiating from the centre of the spring line.
      const Spokes = Style === "Industrial" ? 4 : 3;
      const Drop = Spring - Shape.Centre, Inner = Shape.Radius - Rail;
      for (let At = 1; At <= Spokes; At++)
      {
        const Angle = (Math.PI * At) / (Spokes + 1);
        const Sine = Math.sin(Angle);
        const Length = -Drop * Sine + Math.sqrt(Math.max(0, Drop * Drop * Sine * Sine - Drop * Drop + Inner * Inner));
        const Turned = Placement.clone().multiply(new THREE.Matrix4().makeRotationZ(Angle).setPosition(Middle, Spring, Z));
        Acc.Box(Part, Casing, Turned, Length / 2, 0, 0, Length, 0.022, 0.03);
      }
    }
  }

  const X0 = Opening.U0 + Rail, X1 = Opening.U1 - Rail, Y0 = Opening.Y0 + Rail * 1.4, Y1 = Opening.Arch ? Spring - Rail / 2 : Top - Rail;
  const [BarColumns, BarRows] = GlazingDivisions(Opening.Glazing, true);
  switch (Style)
  {
    case "Sash":
    case "Arched":
    {
      const Middle = Y0 + (Y1 - Y0) * 0.5;
      const Raised = Random.Chance(0.08) ? (Middle - Y0) * Random.Range(0.25, 0.6) : 0;
      Leaf(Acc, Part, Job, Placement, X0, Middle - 0.02, X1, Y1, Z + 0.015, Rail * 0.75, BarColumns, BarRows);
      Leaf(Acc, Part, Job, Placement, X0, Y0 + Raised, X1, Middle + 0.02 + Raised, Z - 0.025, Rail * 0.75, BarColumns, BarRows);
      break;
    }
    case "Casement":
    case "Tilt-turn":
    {
      const Count = Width > 2 ? 3 : Width > 1.12 ? 2 : 1;
      const Transom = Style === "Casement" && Y1 - Y0 > 1.35 ? Y1 - Math.min(0.48, (Y1 - Y0) * 0.26) : Y1;
      const LeafRail = Style === "Tilt-turn" ? 0.075 : Rail * 0.8;
      const [Columns, Rows] = Style === "Casement" ? GlazingDivisions(Opening.Glazing, false) : [1, 1];
      if (Transom < Y1)
      {
        Acc.Span(Part, Casing, Placement, X0, Transom - 0.03, Z - 0.035, X1, Transom + 0.03, Z + 0.035);
        for (let At = 0; At < Count; At++)
        {
          const A = X0 + ((X1 - X0) * At) / Count, B = X0 + ((X1 - X0) * (At + 1)) / Count;
          Acc.Span(Part, Surf.Glass, Placement, A, Transom + 0.03, Z - 0.005, B, Y1, Z + 0.005);
          if (Columns > 1) Bars(Acc, Part, Casing, Placement, A, Transom, B, Y1, Columns, 1, Z, 0.022);
        }
      }
      for (let At = 0; At < Count; At++)
      {
        const A = X0 + ((X1 - X0) * At) / Count, B = X0 + ((X1 - X0) * (At + 1)) / Count;
        if (At > 0) Acc.Span(Part, Casing, Placement, A - 0.03, Y0, Z - 0.035, A + 0.03, Transom, Z + 0.035);
        const Roll = Random.Next();
        let Leaves = Placement;
        if (Style === "Casement" && Roll < 0.07) Leaves = Hinged(Placement, At % 2 ? B : A, 0, Z, (At % 2 ? 1 : -1) * Random.Range(0.4, 1.1), false);
        if (Style === "Tilt-turn" && Roll < 0.12) Leaves = Hinged(Placement, 0, Y0, Z, -0.14, true);
        Leaf(Acc, Part, Job, Leaves, A + 0.012, Y0, B - 0.012, Transom - 0.03, Z, LeafRail, Columns, Rows, Casing);
      }
      break;
    }
    case "French":
    {
      const Fanlight = Y1 - Y0 > 2.5 ? Y1 - 0.42 : Y1;
      if (Fanlight < Y1)
      {
        Acc.Span(Part, Casing, Placement, X0, Fanlight - 0.035, Z - 0.035, X1, Fanlight + 0.035, Z + 0.035);
        Acc.Span(Part, Surf.Glass, Placement, X0, Fanlight, Z - 0.005, X1, Y1, Z + 0.005);
        Bars(Acc, Part, Casing, Placement, X0, Fanlight, X1, Y1, 2, 1, Z);
      }
      const Middle = (X0 + X1) / 2;
      const Rows = Opening.Glazing === "Six over six" ? 4 : Opening.Glazing === "Small panes" ? 5 : Opening.Glazing === "Two over two" ? 2 : 1;
      const Open = Random.Chance(0.08) ? Random.Range(0.4, 1.2) : 0;
      [[X0, Middle, -1], [Middle, X1, 1]].forEach(([A, B, Side], At) =>
      {
        const Leaves = Open && At === 1 ? Hinged(Placement, B, 0, Z, Open, false) : Placement;
        Leaf(Acc, Part, Job, Leaves, A, Y0 + 0.42, B, Fanlight - 0.035, Z, Rail * 0.8, Opening.Glazing === "Small panes" ? 2 : 1, Rows);
        Acc.Span(Part, Casing, Leaves, A, Y0, Z - 0.03, B, Y0 + 0.42, Z + 0.03);
        Acc.Span(Part, Casing, Leaves, A + 0.07, Y0 + 0.08, Z + 0.02, B - 0.07, Y0 + 0.34, Z + 0.035);
      });
      break;
    }
    case "Industrial":
    {
      const Columns = Math.max(2, Math.round((X1 - X0) / 0.42)), Rows = Math.max(3, Math.round((Y1 - Y0) / 0.38));
      Acc.Span(Part, Surf.Glass, Placement, X0, Y0, Z - 0.005, X1, Y1, Z + 0.005);
      Bars(Acc, Part, Casing, Placement, X0, Y0, X1, Y1, Columns, Rows, Z, 0.028);
      if (Random.Chance(0.3))
      {
        const Column = Math.floor(Columns / 2) - 1, Row = 1;
        const A = X0 + ((X1 - X0) * Column) / Columns, B = X0 + ((X1 - X0) * (Column + 2)) / Columns;
        const C = Y0 + ((Y1 - Y0) * Row) / Rows, D = Y0 + ((Y1 - Y0) * (Row + 1)) / Rows;
        Leaf(Acc, Part, Job, Hinged(Placement, 0, D, Z, 0.32, true), A, C, B, D, Z + 0.02, 0.03, 2, 1, Casing);
      }
      break;
    }
    case "Picture":
    {
      const Vent = Opening.VentSide ? X0 + (X1 - X0) * 0.68 : X0 + (X1 - X0) * 0.32;
      Acc.Span(Part, Surf.Glass, Placement, X0, Y0, Z - 0.005, X1, Y1, Z + 0.005);
      if (X1 - X0 > 1.3)
      {
        Acc.Span(Part, Casing, Placement, Vent - 0.035, Y0, Z - 0.04, Vent + 0.035, Y1, Z + 0.04);
        const [A, B] = Opening.VentSide ? [Vent, X1] : [X0, Vent];
        if (Random.Chance(0.12)) Leaf(Acc, Part, Job, Hinged(Placement, 0, Y0, Z, -0.12, true), A + 0.02, Y0, B - 0.02, Y1, Z, 0.06, 1, 1, Casing);
        else
        {
          Acc.Span(Part, Casing, Placement, A, Y0, Z - 0.03, A + 0.05, Y1, Z + 0.03);
          Acc.Span(Part, Casing, Placement, B - 0.05, Y0, Z - 0.03, B, Y1, Z + 0.03);
        }
      }
      break;
    }
    case "Ribbon":
    {
      const Count = Math.max(1, Math.round((X1 - X0) / 1.35));
      Acc.Span(Part, Surf.Glass, Placement, X0, Y0, Z - 0.005, X1, Y1, Z + 0.005);
      for (let At = 1; At < Count; At++)
      {
        const X = X0 + ((X1 - X0) * At) / Count;
        Acc.Span(Part, Casing, Placement, X - 0.03, Y0, Z - 0.05, X + 0.03, Y1, Z + 0.05);
        if (Random.Chance(0.05)) Leaf(Acc, Part, Job, Hinged(Placement, 0, Y1, Z, 0.16, true), X + 0.03, Y1 - 0.6, X + 1.0, Y1, Z + 0.02, 0.04, 1, 1, Casing);
      }
      break;
    }
    case "Curtain wall":
    {
      const Height = Opening.Y1 - Opening.Y0, Count = Math.max(1, Math.round(Width / 1.5));
      const Vision = Opening.Y0 + Height - Math.min(1.0, Height * 0.26);
      Acc.Span(Part, Surf.Curtain, Placement, Opening.U0, Opening.Y0, -0.035, Opening.U1, Vision, -0.025);
      Acc.Span(Part, Surf.Spandrel, Placement, Opening.U0, Vision, -0.04, Opening.U1, Opening.Y1, -0.02);
      for (let At = 0; At <= Count; At++)
      {
        const X = Opening.U0 + (Width * At) / Count;
        Acc.Span(Part, Casing, Placement, X - 0.03, Opening.Y0, -0.04, X + 0.03, Opening.Y1, Opening.Fins ? 0.32 : 0.12);
      }
      Acc.Span(Part, Casing, Placement, Opening.U0, Vision - 0.03, -0.04, Opening.U1, Vision + 0.03, 0.08);
      Acc.Span(Part, Casing, Placement, Opening.U0, Opening.Y0, -0.04, Opening.U1, Opening.Y0 + 0.05, 0.08);
      break;
    }
  }

  // Sill.
  if (Style !== "Curtain wall" && (Style !== "Ribbon" || Opening.Ground))
  {
    if (Modern.has(Style)) Acc.Span(Part, Surf.Metal, Placement, Opening.U0 - 0.03, Opening.Y0 - 0.03, -Reveal, Opening.U1 + 0.03, Opening.Y0, 0.05);
    else if (Opening.Surround !== "None") Acc.Span(Part, Opening.Surround === "Brick header" ? Surf.Soldier : Surf.Trim, Placement, Opening.U0 - 0.08, Opening.Y0 - 0.07, -Reveal, Opening.U1 + 0.08, Opening.Y0, 0.06);
  }
  ConstructSurround(Job, Part, Placement, Opening);
  if (Opening.Shutters && Opening.Shutters !== "None" && (Traditional.has(Style) || Style === "Tilt-turn")) ConstructShutters(Job, Part, Placement, Opening, Reveal);
  if (Job.Interior && Opening.Room) ConstructRoom(Job, Part, Placement, Opening);
  if (Opening.Props) ConstructWindowProps(Job, Part, Placement, Opening);
}

// ---------------------------------------------------------------------------------------------------- surrounds

function Pediment(Acc, Part, Surface, Placement, X0, X1, Y, Segmental)
{
  const Outline = new THREE.Shape();
  const Rise = (X1 - X0) * (Segmental ? 0.14 : 0.2);
  Outline.moveTo(X0, Y);
  Outline.lineTo(X1, Y);
  if (Segmental)
  {
    const Half = (X1 - X0) / 2, Radius = (Half * Half + Rise * Rise) / (2 * Rise), Centre = Y + Rise - Radius;
    const Start = Math.atan2(Y - Centre, Half);
    Outline.absarc((X0 + X1) / 2, Centre, Radius, Start, Math.PI - Start, false);
  }
  else Outline.lineTo((X0 + X1) / 2, Y + Rise);
  Outline.lineTo(X0, Y);
  const Geometry = new THREE.ExtrudeGeometry(Outline, { depth: 0.14, bevelEnabled: false, curveSegments: 12 });
  Geometry.translate(0, 0, -0.01);
  Acc.Shape(Part, Surface, Geometry, Placement);
}

function ConstructSurround(Job, Part, Placement, Opening)
{
  const { Acc, Surf } = Job;
  const Kind = Opening.Surround;
  const U0 = Opening.U0, U1 = Opening.U1, Y0 = Opening.Y0, Y1 = Opening.Y1;
  const Spring = Opening.Arch ? Y1 - Opening.Arch.Rise : Y1;
  const Middle = (U0 + U1) / 2;
  const Arc = Opening.Arch ? ArchGeometry(Opening) : null;
  switch (Kind)
  {
    case "Lintel + sill":
      if (Arc) ArcBoxes(Acc, Part, Surf.Trim, Placement, Middle, Arc.Centre, Arc.Radius, Arc.Start, Arc.End, 9, 0.2, -0.01, 0.03);
      else Acc.Span(Part, Surf.Trim, Placement, U0 - 0.12, Y1, -0.01, U1 + 0.12, Y1 + 0.24, 0.03);
      break;
    case "Architrave":
    case "Pediment":
    {
      const Band = 0.13;
      Acc.Span(Part, Surf.Trim, Placement, U0 - Band, Y0, -0.01, U0, Spring, 0.04);
      Acc.Span(Part, Surf.Trim, Placement, U1, Y0, -0.01, U1 + Band, Spring, 0.04);
      if (Arc)
      {
        ArcBoxes(Acc, Part, Surf.Trim, Placement, Middle, Arc.Centre, Arc.Radius, Arc.Start, Arc.End, 12, Band, -0.01, 0.04);
        Acc.Span(Part, Surf.Trim, Placement, Middle - 0.1, Y1 - 0.04, -0.01, Middle + 0.1, Y1 + 0.2, 0.07);
      }
      else
      {
        Acc.Span(Part, Surf.Trim, Placement, U0 - Band, Y1, -0.01, U1 + Band, Y1 + Band, 0.04);
        Acc.Span(Part, Surf.Trim, Placement, U0 - 0.06, Y1 + Band, -0.01, U1 + 0.06, Y1 + Band + 0.12, 0.03);
        Acc.Span(Part, Surf.Trim, Placement, U0 - 0.24, Y1 + Band + 0.12, -0.01, U1 + 0.24, Y1 + Band + 0.2, 0.14);
        // Consoles under the hood.
        if (Opening.Feature || Kind === "Pediment")
        {
          Acc.Span(Part, Surf.Trim, Placement, U0 - Band - 0.1, Y1 - 0.25, -0.01, U0 - Band + 0.02, Y1 + Band + 0.12, 0.11);
          Acc.Span(Part, Surf.Trim, Placement, U1 + Band - 0.02, Y1 - 0.25, -0.01, U1 + Band + 0.1, Y1 + Band + 0.12, 0.11);
        }
        if (Kind === "Pediment" || Opening.Feature) Pediment(Acc, Part, Surf.Trim, Placement, U0 - 0.24, U1 + 0.24, Y1 + Band + 0.2, Opening.Bay % 2 === 1);
      }
      break;
    }
    case "Keystone":
      if (Arc) ArcBoxes(Acc, Part, Surf.Trim, Placement, Middle, Arc.Centre, Arc.Radius, Arc.Start, Arc.End, 9, 0.18, -0.01, 0.02);
      else Acc.Span(Part, Surf.Trim, Placement, U0 - 0.14, Y1, -0.01, U1 + 0.14, Y1 + 0.22, 0.02);
      Acc.Span(Part, Surf.Trim, Placement, Middle - 0.11, Y1 - 0.06, -0.01, Middle + 0.11, Y1 + 0.3, 0.06);
      break;
    case "Brick header":
      if (Arc) ArcBoxes(Acc, Part, Surf.Soldier, Placement, Middle, Arc.Centre, Arc.Radius, Arc.Start, Arc.End, 12, 0.23, -0.01, 0.006);
      else Acc.Span(Part, Surf.Soldier, Placement, U0 - 0.06, Y1, -0.01, U1 + 0.06, Y1 + 0.23, 0.006);
      break;
    case "Box surround":
    {
      const Bar = 0.07, Out = 0.2, Surface = Surf.Accent;
      Acc.Span(Part, Surface, Placement, U0 - Bar, Y1, -0.17, U1 + Bar, Y1 + Bar, Out);
      Acc.Span(Part, Surface, Placement, U0 - Bar, Y0 - Bar, -0.17, U1 + Bar, Y0, Out);
      Acc.Span(Part, Surface, Placement, U0 - Bar, Y0, -0.17, U0, Y1, Out);
      Acc.Span(Part, Surface, Placement, U1, Y0, -0.17, U1 + Bar, Y1, Out);
      break;
    }
  }
}

// ---------------------------------------------------------------------------------------------------- shutters

function ConstructShutters(Job, Part, Placement, Opening, Reveal)
{
  const { Acc, Surf } = Job;
  const Random = Opening.Random;
  const Spring = Opening.Arch ? Opening.Y1 - Opening.Arch.Rise : Opening.Y1;
  const Width = Opening.U1 - Opening.U0;
  const Leaf = Math.min(Width / 2 + 0.02, Opening.Room ? Opening.Gap / 2 - 0.03 : Width / 2);
  const Roll = Random.Next();
  const Mode = Leaf < 0.28 ? "Closed" : Roll < 0.62 ? "Open" : Roll < 0.8 ? "Half" : "Closed";
  const Face = Opening.Shutters === "Louvred" ? Surf.Louvre : Surf.Shutter;
  const Panel = (X0, X1, Z) =>
  {
    Acc.Span(Part, Face, Placement, X0, Opening.Y0, Z - 0.015, X1, Spring, Z + 0.015);
    Acc.Span(Part, Surf.Shutter, Placement, X0, Opening.Y0, Z - 0.02, X0 + 0.05, Spring, Z + 0.02);
    Acc.Span(Part, Surf.Shutter, Placement, X1 - 0.05, Opening.Y0, Z - 0.02, X1, Spring, Z + 0.02);
    Acc.Span(Part, Surf.Shutter, Placement, X0, (Opening.Y0 + Spring) / 2 - 0.03, Z - 0.02, X1, (Opening.Y0 + Spring) / 2 + 0.03, Z + 0.02);
  };
  const Shut = -Math.min(0.06, Reveal - 0.04);
  if (Mode === "Open" || Mode === "Half") Panel(Opening.U0 - Leaf, Opening.U0, 0.03);
  else Panel(Opening.U0, Opening.U0 + Width / 2, Shut);
  if (Mode === "Open") Panel(Opening.U1, Opening.U1 + Leaf, 0.03);
  else Panel(Opening.U0 + Width / 2, Opening.U1, Shut);
}

// ---------------------------------------------------------------------------------------------------- rooms

const Fabrics = ["#f1ece2", "#e3d8c4", "#b9b3a8", "#8d9a86", "#b5654a", "#3e4a63", "#d8c39a", "#f5f3ee", "#7d6a8a"];

export function ConstructRoom(Job, Part, Placement, Opening)
{
  const { Acc } = Job;
  const Random = Opening.Random;
  const T = Job.T, Depth = 2.8;
  const Floor = Opening.Floor ?? 0.02, Ceiling = Opening.Ceiling;
  const X0 = Opening.U0 - 0.7, X1 = Opening.U1 + 0.7, Back = -T - Depth;
  const Lit = Opening.Lit;
  const Wall = (Lit ? "RoomLit:" : "Room:") + Opening.RoomColour;
  Acc.Span(Part, Wall, Placement, X0, Floor, Back - 0.03, X1, Ceiling, Back);
  Acc.Span(Part, Wall, Placement, X0 - 0.03, Floor, Back, X0, Ceiling, -T);
  Acc.Span(Part, Wall, Placement, X1, Floor, Back, X1 + 0.03, Ceiling, -T);
  Acc.Span(Part, Opening.FloorSurface || "Floorboards:#9a7350", Placement, X0, Floor - 0.03, Back, X1, Floor, -T);
  Acc.Span(Part, Lit ? "RoomLit:#f2eee6" : "Room:#e9e6df", Placement, X0, Ceiling, Back, X1, Ceiling + 0.03, -T);
  // Furniture silhouettes against the back wall: a cabinet, a picture, a lamp.
  if (Random.Chance(0.6)) Acc.Span(Part, "Matte:" + Random.Pick(["#6b4a2b", "#3b3b3b", "#d9d4ca", "#4a5a6a"]), Placement, X0 + Random.Range(0.2, 1), Floor, Back, X0 + Random.Range(1.4, 2.2), Floor + Random.Range(0.5, 1.9), Back + 0.45);
  if (Random.Chance(0.5)) Acc.Span(Part, "Matte:" + Random.Pick(["#c9a96e", "#5d7a8c", "#a14b3c", "#2d2d2d"]), Placement, X1 - 1.4, Floor + 1.3, Back, X1 - 0.6, Floor + 1.9, Back + 0.03);
  if (Lit) Acc.Span(Part, "Lamp", Placement, (X0 + X1) / 2 - 0.15, Ceiling - 0.12, -T - 1.5, (X0 + X1) / 2 + 0.15, Ceiling - 0.04, -T - 1.2);
  // Curtains pulled to the sides, a blind part-way down, or nothing.
  const Spring = Opening.Arch ? Opening.Y1 - Opening.Arch.Rise : Opening.Y1;
  const Fabric = (Lit ? "FabricLit:" : "Fabric:") + (Random.Chance(0.55) ? Opening.HouseFabric : Random.Pick(Fabrics));
  const Roll = Random.Next(), Z = -T + 0.06, Width = Opening.U1 - Opening.U0;
  if (Roll < 0.42)
  {
    const Left = Width * Random.Range(0.12, 0.42), Right = Width * Random.Range(0.12, 0.42);
    for (let Fold = 0; Fold < 3; Fold++)
    {
      const Offset = Fold % 2 ? 0.025 : 0;
      Acc.Span(Part, Fabric, Placement, Opening.U0 - 0.15 + (Left * Fold) / 3, Opening.Y0 - 0.1, Z - Offset - 0.01, Opening.U0 - 0.15 + (Left * (Fold + 1)) / 3, Spring + 0.12, Z - Offset);
      Acc.Span(Part, Fabric, Placement, Opening.U1 + 0.15 - (Right * (Fold + 1)) / 3, Opening.Y0 - 0.1, Z - Offset - 0.01, Opening.U1 + 0.15 - (Right * Fold) / 3, Spring + 0.12, Z - Offset);
    }
  }
  else if (Roll < 0.7)
  {
    const Drop = (Spring - Opening.Y0) * Random.Range(0.12, 0.88);
    Acc.Span(Part, Fabric, Placement, Opening.U0 + 0.05, Spring - Drop, -0.26, Opening.U1 - 0.05, Spring - 0.05, -0.25);
    Acc.Span(Part, "Paint:#d8d4cc", Placement, Opening.U0 + 0.05, Spring - Drop - 0.03, -0.27, Opening.U1 - 0.05, Spring - Drop, -0.24);
  }
}

// ---------------------------------------------------------------------------------------------------- lived-in details

function ConstructWindowProps(Job, Part, Placement, Opening)
{
  const { Acc } = Job;
  const Random = Opening.Random.Fork("props");
  const Roll = Random.Next();
  const Middle = (Opening.U0 + Opening.U1) / 2;
  if (Roll < 0.12 && Opening.Y0 > 0.5)
  {
    // Air-conditioning unit on brackets under the sill.
    const Y = Opening.Y0 - 0.62;
    Acc.Span(Part, "Paint:#d9d9d4", Placement, Middle - 0.38, Y, 0.02, Middle + 0.38, Y + 0.52, 0.32);
    Acc.Span(Part, "Matte:#2a2a2a", Placement, Middle - 0.2, Y + 0.08, 0.32, Middle + 0.2, Y + 0.44, 0.33);
    Acc.Span(Part, "Metal:#55585c", Placement, Middle - 0.33, Y - 0.04, 0, Middle - 0.29, Y, 0.34);
    Acc.Span(Part, "Metal:#55585c", Placement, Middle + 0.29, Y - 0.04, 0, Middle + 0.33, Y, 0.34);
    Acc.Counts.Props++;
  }
  else if (Roll < 0.27 && Opening.Y0 > 0.4)
  {
    // Window box with flowers.
    const Colour = Random.Pick(["#c0392b", "#e8a0b4", "#f2f0ea", "#8e5ba8", "#e67e22", "#f4d03f"]);
    Acc.Span(Part, "Matte:" + Random.Pick(["#7a4a2e", "#3b4a3a", "#b5654a"]), Placement, Opening.U0 - 0.02, Opening.Y0 - 0.02, 0.04, Opening.U1 + 0.02, Opening.Y0 + 0.18, 0.26);
    const Blossom = new THREE.IcosahedronGeometry(1, 0);
    const Count = Math.round((Opening.U1 - Opening.U0) / 0.12);
    for (let At = 0; At < Count; At++)
    {
      const X = Opening.U0 + 0.05 + ((Opening.U1 - Opening.U0 - 0.1) * At) / Math.max(1, Count - 1);
      const Size = Random.Range(0.06, 0.11);
      const Green = Within(Placement, X, Opening.Y0 + 0.2 + Size * 0.4, 0.15 + Random.Range(-0.04, 0.04));
      Acc.Shape(Part, "Foliage:#4d7a3a", Blossom.clone().scale(Size * 1.2, Size, Size), Green);
      if (Random.Chance(0.7)) Acc.Shape(Part, "Matte:" + Colour, Blossom.clone().scale(Size * 0.55, Size * 0.55, Size * 0.55), Within(Green, 0, Size * 0.6, 0.03));
    }
    Acc.Counts.Props++;
  }
  else if (Roll < 0.3)
  {
    // Satellite dish on a wall bracket.
    const Dish = new THREE.CylinderGeometry(0.32, 0.04, 0.1, 20, 1, false);
    const At = Within(Placement, Opening.U1 + 0.45, Opening.Y1 - 0.2, 0.28);
    Acc.Shape(Part, "Paint:#e3e3e0", Dish, Tilt(At, 1.2, 0.3));
    Acc.Span(Part, "Metal:#6a6d70", Placement, Opening.U1 + 0.42, Opening.Y1 - 0.25, 0, Opening.U1 + 0.48, Opening.Y1 - 0.19, 0.25);
    Acc.Counts.Props++;
  }
}

// ---------------------------------------------------------------------------------------------------- doors

function Panels(Acc, Part, Surface, Placement, X0, Y0, X1, Y1, Z, Columns, Rows)
{
  const Margin = 0.09;
  const Width = (X1 - X0 - Margin * (Columns + 1)) / Columns;
  const Heights = Rows === 3 ? [0.22, 0.36, 0.42] : Rows === 2 ? [0.35, 0.65] : [1];
  const Usable = Y1 - Y0 - Margin * (Rows + 1);
  let Y = Y0 + Margin;
  for (let Row = 0; Row < Rows; Row++)
  {
    const Height = Usable * Heights[Row];
    for (let Column = 0; Column < Columns; Column++)
    {
      const X = X0 + Margin + Column * (Width + Margin);
      Acc.Span(Part, Surface, Placement, X, Y, Z, X + Width, Y + Height, Z + 0.018);
      Acc.Span(Part, Surface, Placement, X + 0.04, Y + 0.04, Z + 0.018, X + Width - 0.04, Y + Height - 0.04, Z + 0.03);
    }
    Y += Height + Margin;
  }
}

export function ConstructDoor(Job, Part, Placement, Opening)
{
  const { Acc, Surf } = Job;
  const Random = Opening.Random;
  const Style = Opening.Style;
  const Paint = "Paint:" + Opening.Colour;
  const Recess = Style === "Revolving" ? 0.02 : 0.16;
  const Z = -Recess;
  const Width = Opening.U1 - Opening.U0;
  const Spring = Opening.Arch ? Opening.Y1 - Opening.Arch.Rise : Opening.Y1;
  const Clear = Math.min(2.4, Spring - Opening.Y0 - 0.04);
  const Head = Opening.Y0 + Clear;
  const DoorCasing = Style === "Double glass" || Style === "Revolving" ? Surf.Metal : Style === "Steel" ? "Paint:#4a4d50" : Surf.Casing;
  Acc.Counts.Doors++;
  // Door casing and threshold.
  Acc.Span(Part, DoorCasing, Placement, Opening.U0, Opening.Y0, Z - 0.06, Opening.U0 + 0.07, Spring, Z + 0.03);
  Acc.Span(Part, DoorCasing, Placement, Opening.U1 - 0.07, Opening.Y0, Z - 0.06, Opening.U1, Spring, Z + 0.03);
  Acc.Span(Part, Surf.Trim, Placement, Opening.U0, Opening.Y0 - 0.02, Z - 0.1, Opening.U1, Opening.Y0 + 0.02, 0.04);
  const X0 = Opening.U0 + 0.07, X1 = Opening.U1 - 0.07;
  // Fanlight or transom over the leaves.
  if (Opening.Arch)
  {
    Acc.Span(Part, DoorCasing, Placement, Opening.U0, Head, Z - 0.05, Opening.U1, Head + 0.08, Z + 0.03);
    if (Spring > Head + 0.1) Acc.Span(Part, Surf.Glass, Placement, X0, Head + 0.08, Z - 0.01, X1, Spring, Z);
    ArchGlass(Acc, Part, Surf.Glass, Placement, Opening, 0.06, Z - 0.01);
    const Shape = ArchGeometry(Opening), Middle = (Opening.U0 + Opening.U1) / 2;
    ArcBoxes(Acc, Part, DoorCasing, Placement, Middle, Shape.Centre, Shape.Radius - 0.07, Shape.Start, Shape.End, 14, 0.07, Z - 0.05, Z + 0.03);
    for (let At = 1; At <= 5; At++)
    {
      const Angle = (Math.PI * At) / 6;
      const Turned = Placement.clone().multiply(new THREE.Matrix4().makeRotationZ(Angle).setPosition(Middle, Shape.Centre, Z));
      Acc.Box(Part, DoorCasing, Turned, Shape.Radius * 0.5, 0, 0, Shape.Radius * 0.85, 0.025, 0.03);
    }
  }
  else if (Spring > Head + 0.25)
  {
    Acc.Span(Part, DoorCasing, Placement, Opening.U0, Head, Z - 0.05, Opening.U1, Head + 0.08, Z + 0.03);
    Acc.Span(Part, DoorCasing, Placement, Opening.U0, Spring - 0.07, Z - 0.05, Opening.U1, Spring, Z + 0.03);
    Acc.Span(Part, Surf.Glass, Placement, X0, Head + 0.08, Z - 0.01, X1, Spring - 0.07, Z);
    if (Style === "Panelled" || Style === "Half-glazed") Bars(Acc, Part, DoorCasing, Placement, X0, Head + 0.08, X1, Spring - 0.07, Math.max(2, Math.round(Width / 0.35)), 1, Z - 0.005);
    if (Opening.Number) ConstructHouseNumber(Job, Part, Placement, (X0 + X1) / 2, (Head + Spring) / 2 + 0.04, Z + 0.01, Opening.Number);
  }
  // Leaves.
  const Double = Width > 1.45 || Style === "Arched double" || Style === "Double glass";
  switch (Style)
  {
    case "Panelled":
    case "Arched double":
    case "Half-glazed":
    {
      let A = X0, B = X1;
      if (Style === "Half-glazed" && Width > 1.5)
      {
        // Sidelights either side of a single leaf.
        const Side = (X1 - X0 - 0.98) / 2;
        for (const [S0, S1] of [[X0, X0 + Side], [X1 - Side, X1]])
        {
          Acc.Span(Part, Paint, Placement, S0, Opening.Y0, Z - 0.05, S1, Opening.Y0 + 0.9, Z);
          Acc.Span(Part, Surf.Glass, Placement, S0, Opening.Y0 + 0.9, Z - 0.03, S1, Head, Z - 0.02);
          Acc.Span(Part, DoorCasing, Placement, S0 === X0 ? S1 : S0 - 0.06, Opening.Y0, Z - 0.05, S0 === X0 ? S1 + 0.06 : S0, Head, Z + 0.01);
        }
        A = X0 + Side + 0.06;
        B = X1 - Side - 0.06;
      }
      const Leaves = Double && Style !== "Half-glazed" ? [[A, (A + B) / 2], [(A + B) / 2, B]] : [[A, B]];
      Leaves.forEach(([L0, L1]) =>
      {
        Acc.Span(Part, Paint, Placement, L0 + 0.005, Opening.Y0, Z - 0.05, L1 - 0.005, Head, Z);
        if (Style === "Half-glazed")
        {
          Panels(Acc, Part, Paint, Placement, L0, Opening.Y0, L1, Opening.Y0 + 0.95, Z, 1, 1);
          Acc.Span(Part, Surf.Glass, Placement, L0 + 0.1, Opening.Y0 + 1.02, Z - 0.005, L1 - 0.1, Head - 0.1, Z + 0.004);
          Bars(Acc, Part, Paint, Placement, L0 + 0.1, Opening.Y0 + 1.02, L1 - 0.1, Head - 0.1, 2, 3, Z + 0.005, 0.03);
        }
        else Panels(Acc, Part, Paint, Placement, L0, Opening.Y0, L1, Head, Z, Leaves.length > 1 ? 1 : 2, 3);
      });
      // Brass furniture: knob, letter plate, knocker.
      const Grip = Leaves.length > 1 ? (A + B) / 2 + 0.08 : B - 0.12;
      Acc.Span(Part, "Brass", Placement, Grip - 0.03, Opening.Y0 + 1.0, Z, Grip + 0.03, Opening.Y0 + 1.06, Z + 0.07);
      Acc.Span(Part, "Brass", Placement, (A + B) / 2 - 0.15, Opening.Y0 + 0.82, Z, (A + B) / 2 + 0.15, Opening.Y0 + 0.87, Z + 0.035);
      if (Random.Chance(0.4)) Acc.Span(Part, "Brass", Placement, (A + B) / 2 - 0.05, Opening.Y0 + 1.45, Z, (A + B) / 2 + 0.05, Opening.Y0 + 1.6, Z + 0.05);
      break;
    }
    case "Double glass":
    {
      const Middle = (X0 + X1) / 2;
      const Inner = Width > 2.4 ? [[X0 + 0.5, Middle], [Middle, X1 - 0.5]] : [[X0, Middle], [Middle, X1]];
      if (Width > 2.4)
      {
        Acc.Span(Part, Surf.Glass, Placement, X0, Opening.Y0, Z - 0.03, X0 + 0.5, Head, Z - 0.02);
        Acc.Span(Part, Surf.Glass, Placement, X1 - 0.5, Opening.Y0, Z - 0.03, X1, Head, Z - 0.02);
      }
      for (const [L0, L1] of Inner)
      {
        Leaf(Acc, Part, Job, Placement, L0 + 0.01, Opening.Y0 + 0.01, L1 - 0.01, Head, Z - 0.02, 0.06, 1, 1, DoorCasing);
        Acc.Span(Part, "Chrome", Placement, L0 + 0.12, Opening.Y0 + 0.98, Z + 0.02, L1 - 0.12, Opening.Y0 + 1.02, Z + 0.06);
      }
      break;
    }
    case "Revolving":
    {
      const Radius = Math.min(1.25, Width / 2 - 0.08), Middle = (X0 + X1) / 2;
      const Drum = new THREE.CylinderGeometry(Radius, Radius, Clear, 32, 1, true, Math.PI * 0.62, Math.PI * 0.76);
      const Back = new THREE.CylinderGeometry(Radius, Radius, Clear, 32, 1, true, Math.PI * 1.62, Math.PI * 0.76);
      const Centre = Within(Placement, Middle, Opening.Y0 + Clear / 2, 0);
      Acc.Shape(Part, Surf.Glass, Drum, Centre);
      Acc.Shape(Part, Surf.Glass, Back, Centre);
      Acc.Shape(Part, DoorCasing, new THREE.CylinderGeometry(Radius + 0.06, Radius + 0.06, 0.3, 32), Within(Placement, Middle, Opening.Y0 + Clear + 0.15, 0));
      Acc.Shape(Part, "Chrome", new THREE.CylinderGeometry(Radius, Radius, 0.02, 32), Within(Placement, Middle, Opening.Y0 + 0.01, 0));
      Acc.Shape(Part, "Chrome", new THREE.CylinderGeometry(0.05, 0.05, Clear, 10), Centre);
      const Turn = Random.Range(0, Math.PI / 2);
      for (let Wing = 0; Wing < 4; Wing++)
      {
        const Wings = Within(Centre, 0, 0, 0, Turn + (Wing * Math.PI) / 2);
        Acc.Box(Part, Surf.Glass, Wings, Radius / 2, 0, 0, Radius - 0.06, Clear - 0.06, 0.02);
        Acc.Box(Part, DoorCasing, Wings, Radius - 0.04, 0, 0, 0.04, Clear - 0.06, 0.05);
        Acc.Box(Part, "Chrome", Wings, Radius / 2, -0.1, 0, Radius - 0.1, 0.04, 0.05);
      }
      break;
    }
    case "Steel":
    {
      Acc.Span(Part, Paint, Placement, X0, Opening.Y0, Z - 0.05, X1, Head, Z);
      Acc.Span(Part, Surf.Glass, Placement, (X0 + X1) / 2 - 0.12, Opening.Y0 + 1.35, Z, (X0 + X1) / 2 + 0.12, Opening.Y0 + 1.95, Z + 0.006);
      Acc.Span(Part, "Chrome", Placement, X0 + 0.05, Opening.Y0 + 0.05, Z, X1 - 0.05, Opening.Y0 + 0.3, Z + 0.006);
      Acc.Span(Part, "Chrome", Placement, X1 - 0.18, Opening.Y0 + 0.95, Z, X1 - 0.1, Opening.Y0 + 1.25, Z + 0.04);
      break;
    }
  }
  if (Job.Interior && Opening.Room) ConstructRoom(Job, Part, Placement, { ...Opening, Room: true });
}

export function ConstructHouseNumber(Job, Part, Placement, X, Y, Z, Number)
{
  Job.Sign(Part, Placement, String(Number), { Ground: "transparent", Ink: "#f4efe3", Face: "Georgia, serif", Weight: 600, Size: 120 }, X, Y, Z, 0.5, 0.18);
}

// Roller shutter (garages, loft arches, closed shops): slats from the top down to an opening height.
export function ConstructRoller(Job, Part, Placement, X0, X1, Y0, Y1, Open, Colour = "#8d9094")
{
  const { Acc } = Job;
  const Bottom = Y0 + (Y1 - Y0) * Open;
  Acc.Span(Part, "Louvre:" + Colour, Placement, X0, Bottom, -0.2, X1, Y1, -0.17);
  Acc.Span(Part, "Metal:" + MixColour(Colour, "#000000", 0.3), Placement, X0, Bottom - 0.05, -0.21, X1, Bottom, -0.16);
  Acc.Span(Part, "Metal:#3a3c3f", Placement, X0 - 0.04, Y0, -0.22, X0 + 0.04, Y1, -0.15);
  Acc.Span(Part, "Metal:#3a3c3f", Placement, X1 - 0.04, Y0, -0.22, X1 + 0.04, Y1, -0.15);
}

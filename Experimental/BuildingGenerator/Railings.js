//============================================================================================================================================
//                                                                RAILINGS.JS
//============================================================================================================================================
// 🧩 Railings (glass, vertical bars, horizontal bars, solid upstand, wrought iron, perforated, stone balustrade, cable), the balconies
// that carry them (cantilever, Juliet, loggia, continuous, corbelled) and tenement fire escapes. Facade space: x along the face,
// y up from the level floor, z out of the wall.

import { THREE } from "../Shared/Studio/Render.js";
import { Within } from "./Accumulator.js";

const Baluster = (() =>
{
  const Profile = [[0, 0], [0.06, 0], [0.06, 0.05], [0.035, 0.08], [0.03, 0.2], [0.055, 0.36], [0.05, 0.44], [0.028, 0.56], [0.028, 0.6], [0.05, 0.63], [0.05, 0.68], [0, 0.68]];
  return new THREE.LatheGeometry(Profile.map(([R, Y]) => new THREE.Vector2(R, Y)), 10);
})();

const Ring = new THREE.TorusGeometry(0.06, 0.008, 3, 10);

// Railing along a path of [x, z] points at height Y (facade or any local space).
export function ConstructRailing(Job, Part, Placement, Path, Y, Style, Height = 1.05)
{
  const { Acc, Surf } = Job;
  const Metal = Surf.Railing;
  for (let At = 0; At < Path.length - 1; At++)
  {
    const [AX, AZ] = Path[At], [BX, BZ] = Path[At + 1];
    const Length = Math.hypot(BX - AX, BZ - AZ);
    if (Length < 0.05) continue;
    const Turn = Math.atan2(-(BZ - AZ), BX - AX);
    const Run = Within(Placement, AX, Y, AZ, Turn);
    const Posts = Math.max(1, Math.round(Length / 1.25));
    const Post = (Surface, Size) =>
    {
      for (let Index = 0; Index <= Posts; Index++) Acc.Box(Part, Surface, Run, (Length * Index) / Posts, Height / 2, 0, Size, Height, Size);
    };
    switch (Style)
    {
      case "Glass":
        for (let Index = 0; Index < Posts; Index++)
        {
          const X0 = (Length * Index) / Posts + 0.03, X1 = (Length * (Index + 1)) / Posts - 0.03;
          Acc.Span(Part, Surf.GlassRail, Run, X0, 0.06, -0.008, X1, Height - 0.06, 0.008);
          Acc.Span(Part, "Chrome", Run, X0 + 0.05, 0.1, -0.02, X0 + 0.09, 0.16, 0.02);
          Acc.Span(Part, "Chrome", Run, X1 - 0.09, 0.1, -0.02, X1 - 0.05, 0.16, 0.02);
        }
        Acc.Span(Part, Metal, Run, 0, Height - 0.05, -0.025, Length, Height, 0.025);
        break;
      case "Vertical bars":
      {
        Post(Metal, 0.045);
        Acc.Span(Part, Metal, Run, 0, Height - 0.045, -0.025, Length, Height, 0.025);
        Acc.Span(Part, Metal, Run, 0, 0.07, -0.015, Length, 0.1, 0.015);
        const Count = Math.floor(Length / 0.11);
        for (let Index = 1; Index < Count; Index++) Acc.Box(Part, Metal, Run, (Length * Index) / Count, (Height + 0.1) / 2, 0, 0.016, Height - 0.1, 0.016);
        break;
      }
      case "Horizontal bars":
        Post(Metal, 0.05);
        Acc.Span(Part, Metal, Run, 0, Height - 0.05, -0.03, Length, Height, 0.03);
        for (let Bar = 1; Bar <= 5; Bar++) Acc.Span(Part, Metal, Run, 0, (Height * Bar) / 6.2 - 0.01, -0.012, Length, (Height * Bar) / 6.2 + 0.01, 0.012);
        break;
      case "Cable":
        Post("Metal:#b9bcc0", 0.05);
        Acc.Span(Part, "Timber:#8a6544", Run, 0, Height - 0.04, -0.04, Length, Height, 0.04);
        for (let Wire = 1; Wire <= 9; Wire++) Acc.Span(Part, "Chrome", Run, 0, (Height * Wire) / 10.5, -0.003, Length, (Height * Wire) / 10.5 + 0.006, 0.003);
        break;
      case "Perforated":
        Post(Metal, 0.045);
        Acc.Span(Part, Surf.Perforated, Run, 0.02, 0.08, -0.006, Length - 0.02, Height - 0.06, 0.006);
        Acc.Span(Part, Metal, Run, 0, Height - 0.05, -0.025, Length, Height, 0.025);
        break;
      case "Solid upstand":
        Acc.Span(Part, Surf.Upstand, Run, 0, 0, -0.08, Length, Height - 0.06, 0.08);
        Acc.Span(Part, Surf.Trim, Run, -0.02, Height - 0.06, -0.11, Length + 0.02, Height, 0.11);
        break;
      case "Stone balustrade":
      {
        Acc.Span(Part, Surf.Trim, Run, 0, 0, -0.12, Length, 0.14, 0.12);
        Acc.Span(Part, Surf.Trim, Run, -0.04, Height - 0.12, -0.14, Length + 0.04, Height, 0.14);
        const Count = Math.max(2, Math.floor(Length / 0.24));
        const Scale = (Height - 0.26) / 0.68;
        for (let Index = 0; Index < Count; Index++)
        {
          const Shape = Baluster.clone().scale(1, Scale, 1);
          Acc.Shape(Part, Surf.Trim, Shape, Within(Run, (Length * (Index + 0.5)) / Count, 0.14, 0));
        }
        Acc.Span(Part, Surf.Trim, Run, -0.12, 0, -0.14, 0.12, Height + 0.04, 0.14);
        Acc.Span(Part, Surf.Trim, Run, Length - 0.12, 0, -0.14, Length + 0.12, Height + 0.04, 0.14);
        break;
      }
      case "Wrought iron":
      default:
      {
        Acc.Span(Part, Metal, Run, 0, Height - 0.04, -0.03, Length, Height, 0.03);
        Acc.Span(Part, Metal, Run, 0, Height - 0.2, -0.008, Length, Height - 0.185, 0.008);
        Acc.Span(Part, Metal, Run, 0, 0.18, -0.008, Length, 0.195, 0.008);
        Acc.Span(Part, Metal, Run, 0, 0.04, -0.015, Length, 0.07, 0.015);
        const Count = Math.max(2, Math.floor(Length / 0.13));
        for (let Index = 0; Index <= Count; Index++)
        {
          const X = (Length * Index) / Count;
          Acc.Box(Part, Metal, Run, X, Height / 2, 0, 0.014, Height - 0.06, 0.014);
          if (Index < Count)
          {
            const Middle = X + Length / Count / 2;
            Acc.Shape(Part, Metal, Ring, Within(Run, Middle, Height - 0.115, 0));
            if (Index % 3 === 1) Acc.Shape(Part, Metal, Ring.clone().scale(1.6, 2.6, 1), Within(Run, Middle, Height / 2, 0));
          }
        }
        // Finials at the ends.
        Acc.Box(Part, Metal, Run, 0, Height + 0.04, 0, 0.04, 0.08, 0.04);
        Acc.Box(Part, Metal, Run, Length, Height + 0.04, 0, 0.04, 0.08, 0.04);
        break;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------- balconies

function Corbel(Acc, Part, Surface, Placement, X, Depth, Y)
{
  Acc.Span(Part, Surface, Placement, X - 0.09, Y - 0.55, 0, X + 0.09, Y - 0.4, Depth * 0.35);
  Acc.Span(Part, Surface, Placement, X - 0.1, Y - 0.4, 0, X + 0.1, Y - 0.24, Depth * 0.6);
  Acc.Span(Part, Surface, Placement, X - 0.11, Y - 0.24, 0, X + 0.11, Y - 0.14, Depth * 0.88);
}

function BalconyProps(Job, Part, Placement, U0, U1, Depth, Random)
{
  const { Acc } = Job;
  const Roll = Random.Next();
  if (Depth < 0.9) return;
  if (Roll < 0.35)
  {
    // Bistro top and two chairs.
    const X = U0 + (U1 - U0) * Random.Range(0.3, 0.7), Z = Depth * 0.55;
    const Colour = "Paint:" + Random.Pick(["#2b2b2b", "#2f5d50", "#e8e6e0", "#8a3b2c"]);
    Acc.Shape(Part, Colour, new THREE.CylinderGeometry(0.3, 0.3, 0.03, 18), Within(Placement, X, 0.72, Z));
    Acc.Shape(Part, Colour, new THREE.CylinderGeometry(0.025, 0.025, 0.7, 6), Within(Placement, X, 0.36, Z));
    for (const Side of [-1, 1])
    {
      Acc.Span(Part, Colour, Placement, X + Side * 0.55 - 0.2, 0.44, Z - 0.2, X + Side * 0.55 + 0.2, 0.47, Z + 0.2);
      Acc.Span(Part, Colour, Placement, X + Side * 0.55 + Side * 0.18, 0.47, Z - 0.2, X + Side * 0.55 + Side * 0.2, 0.9, Z + 0.2);
      for (const Leg of [-0.17, 0.17]) Acc.Span(Part, Colour, Placement, X + Side * 0.55 - 0.18, 0, Z + Leg - 0.012, X + Side * 0.55 + 0.18, 0.44, Z + Leg + 0.012);
    }
  }
  if (Roll > 0.2 && Roll < 0.75)
  {
    // Potted plants.
    const Count = Random.Whole(1, 3);
    for (let At = 0; At < Count; At++)
    {
      const X = Random.Chance(0.5) ? U0 + 0.3 + At * 0.45 : U1 - 0.3 - At * 0.45, Z = Random.Range(0.25, Depth - 0.3);
      const Size = Random.Range(0.18, 0.32);
      Acc.Shape(Part, "Matte:" + Random.Pick(["#b5654a", "#3b3b3b", "#d9d4ca"]), new THREE.CylinderGeometry(Size * 0.8, Size * 0.6, Size * 1.4, 12), Within(Placement, X, Size * 0.7, Z));
      const Leafy = new THREE.IcosahedronGeometry(Size * 1.3, 1);
      Acc.Shape(Part, "Foliage:" + Random.Pick(["#4d7a3a", "#5e8c46", "#3f6b35"]), Leafy, Within(Placement, X, Size * 1.4 + Size * 1.1, Z));
    }
  }
  Acc.Counts.Props++;
}

// Balcony { U0, U1, Style, Depth, Railing, Corbels, Props } in facade space at the level floor (y = 0).
export function ConstructBalcony(Job, Part, Placement, Balcony)
{
  const { Acc, Surf } = Job;
  const { U0, U1, Style, Railing, Random } = Balcony;
  const Depth = Style === "Juliet" ? 0.16 : Style === "Corbelled" ? Math.min(0.8, Balcony.Depth) : Style === "Continuous" ? Math.min(1.0, Balcony.Depth) : Balcony.Depth;
  const Slab = Style === "Corbelled" || Style === "Continuous" ? Surf.Trim : Surf.Balcony;
  Acc.Counts.Balconies++;
  if (Style === "Juliet")
  {
    Acc.Span(Part, Surf.Trim, Placement, U0 - 0.06, -0.06, 0, U1 + 0.06, 0.04, Depth + 0.04);
    ConstructRailing(Job, Part, Placement, [[U0 - 0.04, 0.02], [U0 - 0.04, Depth], [U1 + 0.04, Depth], [U1 + 0.04, 0.02]], 0.04, Railing, 0.95);
    return;
  }
  const Thickness = Style === "Cantilever" || Style === "Loggia" ? 0.2 : 0.16;
  Acc.Span(Part, Slab, Placement, U0, -Thickness, 0, U1, 0, Depth);
  // Drip edge and soffit.
  Acc.Span(Part, Slab, Placement, U0 - 0.01, -Thickness - 0.02, Depth - 0.04, U1 + 0.01, -Thickness, Depth + 0.01);
  if (Style === "Corbelled" || Style === "Continuous")
  {
    Acc.Span(Part, Surf.Trim, Placement, U0 - 0.04, -0.02, 0, U1 + 0.04, 0.03, Depth + 0.04);
    const Count = Math.max(2, Math.round((U1 - U0) / 1.3) + 1);
    for (let At = 0; At < Count; At++) Corbel(Acc, Part, Surf.Trim, Placement, U0 + 0.14 + ((U1 - U0 - 0.28) * At) / (Count - 1), Depth, 0);
  }
  if (Style === "Loggia")
  {
    // Side fins let the balcony read as cut into the block.
    Acc.Span(Part, Surf.Wall, Placement, U0 - 0.22, -Thickness, 0, U0, Balcony.LevelHeight - 0.02, Depth + 0.02);
    Acc.Span(Part, Surf.Wall, Placement, U1, -Thickness, 0, U1 + 0.22, Balcony.LevelHeight - 0.02, Depth + 0.02);
    Acc.Span(Part, Surf.Wall, Placement, U0 - 0.22, Balcony.LevelHeight - 0.32, 0, U1 + 0.22, Balcony.LevelHeight - 0.02, Depth + 0.02);
  }
  // Deck finish.
  Acc.Span(Part, Balcony.Deck || "Tiles:#b9a48a", Placement, U0 + 0.02, 0, 0.02, U1 - 0.02, 0.012, Depth - 0.02);
  const Inset = Railing === "Solid upstand" ? 0.08 : 0.04;
  const Path = Style === "Loggia"
    ? [[U0, Depth - Inset], [U1, Depth - Inset]]
    : [[U0 + Inset, 0.02], [U0 + Inset, Depth - Inset], [U1 - Inset, Depth - Inset], [U1 - Inset, 0.02]];
  ConstructRailing(Job, Part, Placement, Path, 0.01, Railing, Railing === "Stone balustrade" ? 0.95 : 1.07);
  if (Balcony.Props) BalconyProps(Job, Part, Placement, U0, U1, Depth, Random);
}

// ---------------------------------------------------------------------------------------------------- fire escape

// Steel platforms at every upper level in front of two bays, zig-zag stairs between them, a drop ladder at the bottom.
export function ConstructFireEscape(Job, Part, Placement, U0, U1, Levels)
{
  const { Acc } = Job;
  const Steel = "Paint:" + Job.Spec.RailingColour;
  const Depth = 1.25, Width = U1 - U0;
  Levels.forEach((Level, At) =>
  {
    const Y = Level.Y;
    Acc.Span(Part, "Grating:#2a2b2c", Placement, U0, Y - 0.04, 0.05, U1, Y, Depth);
    Acc.Span(Part, Steel, Placement, U0, Y - 0.12, Depth - 0.05, U1, Y, Depth);
    Acc.Span(Part, Steel, Placement, U0, Y - 0.12, 0.05, U1, Y, 0.1);
    // Diagonal brackets back to the wall.
    for (const X of [U0 + 0.1, U1 - 0.1]) Acc.Strut(Part, Steel, Placement, [X, Y - 0.9, 0.02], [X, Y - 0.08, Depth - 0.1], 0.05, 0.05);
    ConstructRailing({ ...Job, Surf: { ...Job.Surf, Railing: Steel } }, Part, Placement, [[U0, 0.08], [U0, Depth], [U1, Depth], [U1, 0.08]], Y, "Vertical bars", 0.95);
    // Stair up to the next platform, alternating direction, inside the platform depth.
    const Next = Levels[At + 1];
    if (Next)
    {
      const Rise = Next.Y - Y, Risers = Math.max(8, Math.round(Rise / 0.21));
      const Run = Math.min(Width - 1.0, Rise / Math.tan((52 * Math.PI) / 180));
      const Left = At % 2 === 0;
      const XStart = Left ? U0 + 0.35 : U1 - 0.35, XEnd = Left ? XStart + Run : XStart - Run;
      const Z0 = Depth - 0.72, Z1 = Depth - 0.08;
      for (const Z of [Z0, Z1]) Acc.Strut(Part, Steel, Placement, [XStart, Y, Z], [XEnd, Next.Y, Z], 0.16, 0.03);
      for (let Step = 1; Step < Risers; Step++)
      {
        const X = XStart + ((XEnd - XStart) * Step) / Risers, StepY = Y + (Rise * Step) / Risers;
        Acc.Span(Part, "Grating:#2a2b2c", Placement, X - 0.1, StepY - 0.02, Z0, X + 0.1, StepY, Z1);
      }
      Acc.Strut(Part, Steel, Placement, [XStart, Y + 0.95, Z0 - 0.02], [XEnd, Next.Y + 0.95, Z0 - 0.02], 0.04, 0.03);
    }
  });
  // Counterweighted drop ladder hanging below the first platform.
  const First = Levels[0];
  const X = U1 - 0.6;
  for (const Side of [-0.2, 0.2]) Acc.Span(Part, Steel, Placement, X + Side - 0.02, First.Y - 2.2, Depth - 0.35, X + Side + 0.02, First.Y, Depth - 0.31);
  for (let Rung = 0; Rung < 7; Rung++) Acc.Span(Part, Steel, Placement, X - 0.2, First.Y - 2.1 + Rung * 0.3, Depth - 0.345, X + 0.2, First.Y - 2.08 + Rung * 0.3, Depth - 0.315);
}

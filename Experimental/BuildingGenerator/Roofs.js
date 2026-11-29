//============================================================================================================================================
//                                                                 ROOFS.JS
//============================================================================================================================================
// 🧩 Cornices (band, classical with dentils, bracketed, metal coping), flat roofs with parapets and plant, roof terraces, mansards with
// dormers, gables with chimneys, penthouse roofs and Art Deco crowns. Footprints are in building space { X0, X1, Z0, Z1 } (front at Z1).

import { THREE } from "../Shared/Studio/Render.js";
import { Within, Tilt, Place } from "./Accumulator.js";
import { ConstructWindow, ConstructWall } from "./Openings.js";
import { ConstructRailing } from "./Railings.js";

const Origin = new THREE.Matrix4();

// Faces of a footprint, each with a placement at height Y (x along the face, z out of the wall).
export function FootprintFaces(Footprint, Y, Party)
{
  const { X0, X1, Z0, Z1 } = Footprint;
  return [
    { Name: "Front", Placement: Place(X0, Y, Z1, 0), Length: X1 - X0, Party: false },
    { Name: "Right", Placement: Place(X1, Y, Z1, Math.PI / 2), Length: Z1 - Z0, Party: !!Party.Right },
    { Name: "Back", Placement: Place(X1, Y, Z0, Math.PI), Length: X1 - X0, Party: false },
    { Name: "Left", Placement: Place(X0, Y, Z0, -Math.PI / 2), Length: Z1 - Z0, Party: !!Party.Left },
  ];
}

// ---------------------------------------------------------------------------------------------------- cornices

export function ConstructCornice(Job, Part, Placement, Length, Style, Y)
{
  const { Acc, Surf } = Job;
  const Trim = Surf.Trim;
  switch (Style)
  {
    case "Band":
      Acc.Span(Part, Trim, Placement, -0.05, Y - 0.32, -0.01, Length + 0.05, Y, 0.07);
      break;
    case "Classical":
    {
      Acc.Span(Part, Trim, Placement, -0.03, Y - 0.5, -0.01, Length + 0.03, Y - 0.32, 0.05);
      Acc.Span(Part, Trim, Placement, -0.09, Y - 0.32, -0.01, Length + 0.09, Y - 0.2, 0.14);
      const Count = Math.floor(Length / 0.17);
      for (let At = 0; At <= Count; At++) Acc.Span(Part, Trim, Placement, (Length * At) / Count - 0.045, Y - 0.2, 0.1, (Length * At) / Count + 0.045, Y - 0.09, 0.22);
      Acc.Span(Part, Trim, Placement, -0.28, Y - 0.09, -0.01, Length + 0.28, Y + 0.07, 0.42);
      Acc.Span(Part, Trim, Placement, -0.31, Y + 0.07, -0.01, Length + 0.31, Y + 0.14, 0.46);
      break;
    }
    case "Bracketed":
    {
      const Wood = Surf.CorniceWood;
      Acc.Span(Part, Wood, Placement, -0.02, Y - 0.85, -0.01, Length + 0.02, Y - 0.25, 0.04);
      const Count = Math.max(2, Math.round(Length / 0.95));
      for (let At = 0; At <= Count; At++)
      {
        const X = 0.15 + ((Length - 0.3) * At) / Count;
        Acc.Span(Part, Wood, Placement, X - 0.07, Y - 0.85, 0, X + 0.07, Y - 0.6, 0.16);
        Acc.Span(Part, Wood, Placement, X - 0.07, Y - 0.6, 0, X + 0.07, Y - 0.38, 0.34);
        Acc.Span(Part, Wood, Placement, X - 0.08, Y - 0.38, 0, X + 0.08, Y - 0.2, 0.56);
      }
      Acc.Span(Part, Wood, Placement, -0.55, Y - 0.2, -0.01, Length + 0.55, Y + 0.06, 0.68);
      Acc.Span(Part, Wood, Placement, -0.58, Y + 0.06, -0.01, Length + 0.58, Y + 0.12, 0.72);
      break;
    }
    case "Metal coping":
      Acc.Span(Part, "Metal:#2c2e31", Placement, -0.02, Y - 0.06, -0.01, Length + 0.02, Y + 0.02, 0.04);
      break;
  }
}

// ---------------------------------------------------------------------------------------------------- roof plant

function Plant(Job, Part, Footprint, Y, Random, Avoid, Screen)
{
  const { Acc } = Job;
  const { X0, X1, Z0, Z1 } = Footprint;
  const Width = X1 - X0, Depth = Z1 - Z0;
  const Free = (X, Z, R) => !Avoid.some((Box) => X + R > Box.X0 - 0.4 && X - R < Box.X1 + 0.4 && Z + R > Box.Z0 - 0.4 && Z - R < Box.Z1 + 0.4);
  const Count = Math.max(1, Math.round((Width * Depth) / 90));
  const Placed = [];
  for (let At = 0; At < Count * 4 && Placed.length < Count; At++)
  {
    const Long = Random.Range(1.6, 3.2), Short = Random.Range(1.0, 1.6), Tall = Random.Range(1.1, 1.8);
    const X = Random.Range(X0 + 1.5 + Long / 2, X1 - 1.5 - Long / 2), Z = Random.Range(Z0 + 1.5 + Short / 2, Z1 - 1.5 - Short / 2);
    if (!Free(X, Z, Long / 2 + 0.3)) continue;
    Avoid.push({ X0: X - Long / 2, X1: X + Long / 2, Z0: Z - Short / 2, Z1: Z + Short / 2 });
    Placed.push(1);
    Acc.Span(Part, "Paint:#c9cbcd", Origin, X - Long / 2, Y, Z - Short / 2, X + Long / 2, Y + Tall, Z + Short / 2);
    Acc.Span(Part, "Louvre:#b9bbbd", Origin, X - Long / 2 - 0.01, Y + 0.15, Z - Short / 2 + 0.1, X + Long / 2 + 0.01, Y + Tall - 0.15, Z + Short / 2 - 0.1);
    const Fans = Math.max(1, Math.floor(Long / 1.0));
    for (let Fan = 0; Fan < Fans; Fan++)
    {
      const FX = X - Long / 2 + (Long * (Fan + 0.5)) / Fans;
      Acc.Shape(Part, "Matte:#2a2b2d", new THREE.CylinderGeometry(Short * 0.36, Short * 0.36, 0.04, 20), Within(Origin, FX, Y + Tall + 0.01, Z));
      Acc.Shape(Part, "Metal:#8d9094", new THREE.CylinderGeometry(Short * 0.4, Short * 0.4, 0.12, 20, 1, true), Within(Origin, FX, Y + Tall + 0.05, Z));
    }
    // Duct dropping into the roof.
    Acc.Span(Part, "Metal:#a9acb0", Origin, X - 0.25, Y, Z + Short / 2, X + 0.25, Y + 0.5, Z + Short / 2 + 1.0);
  }
  if (Screen && Placed.length)
  {
    const Box = Avoid.slice(-Placed.length).reduce((All, Entry) => ({ X0: Math.min(All.X0, Entry.X0), X1: Math.max(All.X1, Entry.X1), Z0: Math.min(All.Z0, Entry.Z0), Z1: Math.max(All.Z1, Entry.Z1) }), { X0: Infinity, X1: -Infinity, Z0: Infinity, Z1: -Infinity });
    const Path = [[Box.X0 - 0.6, Box.Z0 - 0.6], [Box.X1 + 0.6, Box.Z0 - 0.6], [Box.X1 + 0.6, Box.Z1 + 0.6], [Box.X0 - 0.6, Box.Z1 + 0.6], [Box.X0 - 0.6, Box.Z0 - 0.6]];
    for (let At = 0; At < 4; At++) Acc.Beam(Part, "Louvre:#8d9094", Origin, Path[At][0], Path[At][1], Path[At + 1][0], Path[At + 1][1], Y + 1.2, 2.4, 0.08);
  }
  // A mast.
  if (Random.Chance(0.5))
  {
    const X = Random.Range(X0 + 1, X1 - 1), Z = Random.Range(Z0 + 1, Z0 + 3);
    if (Free(X, Z, 0.3))
    {
      Acc.Shape(Part, "Metal:#8d9094", new THREE.CylinderGeometry(0.04, 0.05, 4, 8), Within(Origin, X, Y + 2, Z));
      for (let Arm = 0; Arm < 3; Arm++) Acc.Span(Part, "Metal:#8d9094", Origin, X - 0.5 + Arm * 0.1, Y + 2.6 + Arm * 0.45, Z - 0.015, X + 0.5 - Arm * 0.1, Y + 2.63 + Arm * 0.45, Z + 0.015);
    }
  }
}

function WaterTank(Job, Part, Footprint, Y, Random, Avoid)
{
  const { Acc } = Job;
  const Radius = Random.Range(1.3, 1.8), Tall = Random.Range(2.6, 3.4), Legs = Random.Range(2.4, 3.4);
  const X = Random.Chance(0.5) ? Footprint.X0 + Radius + 1.5 : Footprint.X1 - Radius - 1.5, Z = Footprint.Z0 + Radius + 1.8;
  Avoid.push({ X0: X - Radius, X1: X + Radius, Z0: Z - Radius, Z1: Z + Radius });
  const Steel = "Paint:#2a2b2c";
  for (const [DX, DZ] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) Acc.Span(Part, Steel, Origin, X + DX * Radius * 0.7 - 0.08, Y, Z + DZ * Radius * 0.7 - 0.08, X + DX * Radius * 0.7 + 0.08, Y + Legs, Z + DZ * Radius * 0.7 + 0.08);
  for (const DZ of [-1, 1]) Acc.Strut(Part, Steel, Origin, [X - Radius * 0.7, Y + 0.3, Z + DZ * Radius * 0.7], [X + Radius * 0.7, Y + Legs - 0.2, Z + DZ * Radius * 0.7], 0.06, 0.06);
  Acc.Span(Part, "Timber:#6e5038", Origin, X - Radius - 0.2, Y + Legs, Z - Radius - 0.2, X + Radius + 0.2, Y + Legs + 0.15, Z + Radius + 0.2);
  Acc.Shape(Part, "Timber:#7a5a3c", new THREE.CylinderGeometry(Radius, Radius * 1.04, Tall, 24), Within(Origin, X, Y + Legs + 0.15 + Tall / 2, Z));
  for (let Hoop = 0; Hoop < 5; Hoop++) Acc.Shape(Part, "Metal:#3a3a3a", new THREE.TorusGeometry(Radius + 0.01, 0.025, 4, 28), Tilt(Within(Origin, X, Y + Legs + 0.4 + Hoop * (Tall - 0.5) / 4, Z), Math.PI / 2, 0));
  Acc.Shape(Part, "Matte:#3d3a36", new THREE.ConeGeometry(Radius * 1.08, Radius * 0.7, 24), Within(Origin, X, Y + Legs + 0.15 + Tall + Radius * 0.35, Z));
  Acc.Shape(Part, "Metal:#3a3a3a", new THREE.SphereGeometry(0.1, 8, 6), Within(Origin, X, Y + Legs + 0.15 + Tall + Radius * 0.72, Z));
  // Ladder.
  for (const Side of [-0.2, 0.2]) Acc.Span(Part, Steel, Origin, X + Side - 0.02, Y, Z + Radius + 0.05, X + Side + 0.02, Y + Legs + Tall, Z + Radius + 0.09);
  for (let Rung = 0; Rung < (Legs + Tall) / 0.3; Rung++) Acc.Span(Part, Steel, Origin, X - 0.2, Y + 0.3 + Rung * 0.3, Z + Radius + 0.06, X + 0.2, Y + 0.33 + Rung * 0.3, Z + Radius + 0.08);
}

function SolarArray(Job, Part, Footprint, Y, Random, Avoid)
{
  const { Acc } = Job;
  const Rows = Math.max(1, Math.floor((Footprint.Z1 - Footprint.Z0 - 4) / 2.6));
  const Slope = (25 * Math.PI) / 180;
  for (let Row = 0; Row < Math.min(Rows, 4); Row++)
  {
    const Z = Footprint.Z1 - 2.5 - Row * 2.6;
    const Panels = Math.floor((Footprint.X1 - Footprint.X0 - 3) / 1.05);
    for (let Panel = 0; Panel < Panels; Panel++)
    {
      const X = Footprint.X0 + 1.5 + Panel * 1.05 + 0.5;
      if (Avoid.some((Box) => X + 0.5 > Box.X0 - 0.3 && X - 0.5 < Box.X1 + 0.3 && Z + 1 > Box.Z0 - 0.3 && Z - 1 < Box.Z1 + 0.3)) continue;
      const Lifted = Tilt(Within(Origin, X, Y + 0.55, Z), Slope, 0);
      Acc.Box(Part, "Solar", Lifted, 0, 0, 0, 1.0, 0.04, 1.65);
      Acc.Span(Part, "Metal:#a9acb0", Origin, X - 0.03, Y, Z + 0.6, X + 0.03, Y + 0.25, Z + 0.66);
      Acc.Span(Part, "Metal:#a9acb0", Origin, X - 0.03, Y, Z - 0.66, X + 0.03, Y + 0.85, Z - 0.6);
    }
  }
}

// ---------------------------------------------------------------------------------------------------- flat roofs

export function ConstructFlatRoof(Job, Part, PlantPart, Footprint, Y, Specification, Party, Random, Avoid, Terrace)
{
  const { Acc, Surf } = Job;
  const { X0, X1, Z0, Z1 } = Footprint;
  const Parapet = Terrace === "Penthouse" ? 0.35 : Specification.ParapetHeight;
  const Wall = 0.25;
  Acc.Span(Part, "Stucco:#ecebe6", Origin, X0 + 0.01, Y - 0.3, Z0 + 0.01, X1 - 0.01, Y, Z1 - 0.01);
  const Finish = Terrace ? "Paving:#b7b1a6" : Random.Chance(0.5) ? "Gravel:#8a8680" : "Membrane:#5b5d60";
  Acc.Span(Part, Finish, Origin, X0 + Wall, Y, Z0 + Wall, X1 - Wall, Y + 0.04, Z1 - Wall);
  const Coping = Specification.Cornice === "Metal coping" || Specification.Facade === "Glass curtain" ? "Metal:#2c2e31" : Surf.Trim;
  const Ring = [[X0, Z1 - Wall, X1, Z1], [X0, Z0, X1, Z0 + Wall], [X0, Z0, X0 + Wall, Z1], [X1 - Wall, Z0, X1, Z1]];
  for (const [A, B, C, D] of Ring)
  {
    Acc.Span(Part, Surf.Parapet, Origin, A, Y, B, C, Y + Parapet, D);
    Acc.Span(Part, Coping, Origin, A - 0.04, Y + Parapet, B - 0.04, C + 0.04, Y + Parapet + 0.06, D + 0.04);
  }
  if (Terrace)
  {
    // Terrace: decking, railing above the parapet, planters, a pergola and loungers.
    const Railing = Specification.Railing === "Solid upstand" ? "Glass" : Specification.Railing;
    const Edge = [[X0 + 0.12, Z0 + 0.12], [X0 + 0.12, Z1 - 0.12], [X1 - 0.12, Z1 - 0.12], [X1 - 0.12, Z0 + 0.12]];
    ConstructRailing(Job, Part, Origin, Party.Left ? Edge.slice(1) : Edge, Y + Parapet + 0.06, Railing, 0.65);
    if (Terrace === "Roof terrace")
    {
      Acc.Span(Part, "Timber:#9c7a55", Origin, X0 + 1, Y + 0.04, Z1 - 5, X1 - 1, Y + 0.1, Z1 - 0.6);
      const Pergola = { X0: X0 + 1.5, X1: Math.min(X1 - 1.5, X0 + 6), Z0: Z1 - 4.6, Z1: Z1 - 1.2 };
      for (const [X, Z] of [[Pergola.X0, Pergola.Z0], [Pergola.X1, Pergola.Z0], [Pergola.X0, Pergola.Z1], [Pergola.X1, Pergola.Z1]]) Acc.Span(Part, "Timber:#6e5038", Origin, X - 0.07, Y, Z - 0.07, X + 0.07, Y + 2.5, Z + 0.07);
      for (let Slat = 0; Slat <= 10; Slat++) Acc.Span(Part, "Timber:#6e5038", Origin, Pergola.X0 - 0.2, Y + 2.5, Pergola.Z0 + ((Pergola.Z1 - Pergola.Z0) * Slat) / 10 - 0.03, Pergola.X1 + 0.2, Y + 2.62, Pergola.Z0 + ((Pergola.Z1 - Pergola.Z0) * Slat) / 10 + 0.03);
      Acc.Span(Part, "Matte:#e8e2d4", Origin, Pergola.X0 + 0.6, Y + 0.1, Pergola.Z0 + 0.6, Pergola.X0 + 2.4, Y + 0.45, Pergola.Z0 + 1.3);
      Acc.Span(Part, "Matte:#e8e2d4", Origin, Pergola.X0 + 0.6, Y + 0.1, Pergola.Z0 + 1.6, Pergola.X0 + 2.4, Y + 0.45, Pergola.Z0 + 2.3);
      Avoid.push({ X0: Pergola.X0, X1: Pergola.X1, Z0: Pergola.Z0, Z1: Pergola.Z1 });
    }
    for (let At = 0; At < 4; At++)
    {
      const X = X0 + 0.8 + ((X1 - X0 - 1.6) * At) / 3, Z = Z1 - 0.7;
      Acc.Span(Part, "Concrete:#8f8d88", Origin, X - 0.4, Y, Z - 0.3, X + 0.4, Y + 0.55, Z + 0.3);
      Acc.Shape(Part, "Foliage:" + Random.Pick(["#4d7a3a", "#5e8c46"]), new THREE.IcosahedronGeometry(0.42, 1), Within(Origin, X, Y + 0.9, Z));
    }
  }
  if (Specification.RoofPlant) Plant(Job, PlantPart, Footprint, Y + 0.04, Random.Fork("plant"), Avoid, Specification.Category === "Offices");
  if (Specification.WaterTank) WaterTank(Job, PlantPart, Footprint, Y + 0.04, Random.Fork("tank"), Avoid);
  if (Specification.Solar) SolarArray(Job, PlantPart, Footprint, Y + 0.04, Random.Fork("solar"), Avoid);
  if (Specification.Chimneys) Chimneys(Job, PlantPart, Footprint, Y, Party, Random, 1.6);
}

function Chimneys(Job, Part, Footprint, Y, Party, Random, Tall)
{
  const { Acc } = Job;
  const Stack = Job.Surf.Chimney;
  const Sides = [];
  if (!Party.Left || Random.Chance(0.6)) Sides.push(Footprint.X0 + 0.35);
  if (!Party.Right || Random.Chance(0.6)) Sides.push(Footprint.X1 - 0.35);
  for (const X of Sides)
  {
    const Z = Footprint.Z0 + (Footprint.Z1 - Footprint.Z0) * Random.Range(0.35, 0.6);
    const Long = Random.Range(1.2, 2.2);
    Acc.Span(Part, Stack, Origin, X - 0.3, Y, Z - Long / 2, X + 0.3, Y + Tall, Z + Long / 2);
    Acc.Span(Part, Job.Surf.Trim, Origin, X - 0.36, Y + Tall, Z - Long / 2 - 0.06, X + 0.36, Y + Tall + 0.1, Z + Long / 2 + 0.06);
    const Pots = Math.max(2, Math.floor(Long / 0.4));
    for (let Pot = 0; Pot < Pots; Pot++) Acc.Shape(Part, "Matte:#a65a3a", new THREE.CylinderGeometry(0.1, 0.13, 0.45, 10), Within(Origin, X, Y + Tall + 0.32, Z - Long / 2 + 0.2 + ((Long - 0.4) * Pot) / Math.max(1, Pots - 1)));
  }
}

// ---------------------------------------------------------------------------------------------------- mansard

// Attic level: steep slate or zinc slope with dormers lined up on the bays below, a zinc top, party firewalls and chimneys.
export function ConstructMansard(Job, Part, Footprint, Y, Height, Specification, Party, FaceBays, Random)
{
  const { Acc, Surf } = Job;
  const { X0, X1, Z0, Z1 } = Footprint;
  const Slope = Height - 0.45, Inset = 1.0;
  const Look = Random.Chance(0.55) ? "Zinc:#8e979c" : "Slate:#4a5058";
  const IL = Party.Left ? 0 : Inset, IR = Party.Right ? 0 : Inset;
  const Bottom = [[X0, Y, Z1], [X1, Y, Z1], [X1, Y, Z0], [X0, Y, Z0]];
  const Top = [[X0 + IL, Y + Slope, Z1 - Inset], [X1 - IR, Y + Slope, Z1 - Inset], [X1 - IR, Y + Slope, Z0 + Inset], [X0 + IL, Y + Slope, Z0 + Inset]];
  for (let Side = 0; Side < 4; Side++)
  {
    const Next = (Side + 1) % 4;
    const Firewall = (Side === 1 && Party.Right) || (Side === 3 && Party.Left);
    Acc.Quad(Part, Firewall ? Surf.Wall : Look, Origin, Bottom[Side], Bottom[Next], Top[Next], Top[Side]);
  }
  Acc.Span(Part, "Zinc:#8e979c", Origin, X0 + IL - 0.05, Y + Slope, Z0 + Inset - 0.05, X1 - IR + 0.05, Y + Slope + 0.18, Z1 - Inset + 0.05);
  Acc.Span(Part, "Stucco:#ecebe6", Origin, X0 + 0.3, Y - 0.3, Z0 + 0.3, X1 - 0.3, Y, Z1 - 0.3);
  // Dormers on the front and back.
  for (const [Name, Placement, Bays] of FaceBays)
  {
    for (const Bay of Bays)
    {
      const Middle = (Bay.U0 + Bay.U1) / 2, Width = Math.min(1.3, (Bay.U1 - Bay.U0) * 0.5);
      const D0 = Middle - Width / 2 - 0.16, D1 = Middle + Width / 2 + 0.16;
      const Front = -0.45, Back = -Inset - 0.6, Sill = 0.35, Head = 2.15;
      const Dormer = Surf.Dormer;
      // Face with the window, cheeks, and a pediment or round top.
      ConstructWall(Acc, Part, Dormer, Within(Placement, 0, 0, Front), D0, D1, Head + 0.1, [{ U0: Middle - Width / 2, U1: Middle + Width / 2, Y0: Sill, Y1: Head - 0.1 }], 0.12);
      ConstructWindow(Job, Part, Within(Placement, 0, 0, Front), {
        U0: Middle - Width / 2, U1: Middle + Width / 2, Y0: Sill, Y1: Head - 0.1, Style: Random.Chance(0.5) ? "French" : "Casement",
        Glazing: Specification.Glazing, Surround: "Sill only", Random: Random.Fork(Name + Middle), Room: Job.Interior, Lit: Random.Chance(Specification.LitRooms),
        RoomColour: "#e3ddd2", HouseFabric: "#f1ece2", Ceiling: Height - 0.5, Floor: 0.02,
      });
      for (const X of [D0, D1 - 0.08]) Acc.Span(Part, Look, Placement, X, Sill - 0.1, Back, X + 0.08, Head + 0.1, Front - 0.12);
      const Cap = new THREE.Shape();
      const Rise = 0.42;
      Cap.moveTo(D0 - 0.08, 0);
      Cap.lineTo(D1 + 0.08, 0);
      if (Bay.Index % 2) Cap.absarc(Middle, -0.1, (D1 - D0) / 2 + 0.08, 0, Math.PI, false);
      else Cap.lineTo(Middle, Rise);
      Cap.lineTo(D0 - 0.08, 0);
      const Geometry = new THREE.ExtrudeGeometry(Cap, { depth: Front - Back + 0.05, bevelEnabled: false, curveSegments: 10 });
      Geometry.translate(0, 0, Back);
      Acc.Shape(Part, Dormer, Geometry, Within(Placement, 0, Head + 0.1, 0));
    }
  }
  if (Specification.Chimneys) Chimneys(Job, Part, { X0: X0 + IL, X1: X1 - IR, Z0: Z0 + Inset, Z1: Z1 - Inset }, Y + Slope, Party, Random, 1.5);
}

// ---------------------------------------------------------------------------------------------------- gable

export function ConstructGable(Job, Part, Footprint, Y, Specification, Party, Random)
{
  const { Acc, Surf } = Job;
  const { X0, X1, Z0, Z1 } = Footprint;
  const Depth = Z1 - Z0, Pitch = ((Random.Range(34, 44)) * Math.PI) / 180;
  const Rise = Math.min(5.2, (Depth / 2) * Math.tan(Pitch)), Middle = (Z0 + Z1) / 2;
  const Eave = 0.4, Verge = 0.2;
  const Tiles = Random.Chance(0.55) ? "ClayTile:" + Random.Pick(["#a0522d", "#8e4a32", "#b5643c", "#6f3f2e"]) : "Slate:" + Random.Pick(["#4a5058", "#3f444b"]);
  const Run = Depth / 2 + Eave, Slope = Math.atan2(Rise, Depth / 2), Length = Run / Math.cos(Slope);
  const XA = X0 - (Party.Left ? 0 : Verge), XB = X1 + (Party.Right ? 0 : Verge);
  for (const Side of [1, -1])
  {
    const EaveZ = Side > 0 ? Z1 + Eave : Z0 - Eave, EaveY = Y - Eave * Math.tan(Slope);
    const CentreZ = (EaveZ + Middle) / 2, CentreY = (EaveY + Y + Rise) / 2;
    const Lifted = Tilt(Within(Origin, (XA + XB) / 2, CentreY + 0.06, CentreZ), Side * Slope, 0);
    Acc.Box(Part, Tiles, Lifted, 0, 0, 0, XB - XA, 0.12, Length);
    // Gutter and fascia board.
    Acc.Span(Part, "Paint:#e9e4d8", Origin, XA, EaveY - 0.2, EaveZ - (Side > 0 ? 0.03 : -0.03) - 0.02, XB, EaveY + 0.05, EaveZ + (Side > 0 ? 0.01 : -0.01));
    Acc.Shape(Part, "Metal:#2a2c2e", new THREE.CylinderGeometry(0.07, 0.07, XB - XA, 10, 1, true), Tilt(Within(Origin, (XA + XB) / 2, EaveY - 0.08, EaveZ + Side * 0.08), 0, Math.PI / 2));
  }
  Acc.Span(Part, Tiles, Origin, XA, Y + Rise + 0.02, Middle - 0.14, XB, Y + Rise + 0.2, Middle + 0.14);
  // Gable walls.
  for (const [X, Turn] of [[X0, -Math.PI / 2], [X1, Math.PI / 2]])
  {
    const Outline = new THREE.Shape();
    Outline.moveTo(0, 0);
    Outline.lineTo(Depth, 0);
    Outline.lineTo(Depth / 2, Rise);
    Outline.lineTo(0, 0);
    const Geometry = new THREE.ExtrudeGeometry(Outline, { depth: 0.3, bevelEnabled: false });
    Geometry.translate(0, 0, -0.3);
    const Placement = Turn < 0 ? Place(X, Y, Z0, Turn) : Place(X, Y, Z1, Turn);
    Acc.Shape(Part, Surf.Wall, Geometry, Placement);
  }
  Acc.Span(Part, "Stucco:#ecebe6", Origin, X0 + 0.3, Y - 0.3, Z0 + 0.3, X1 - 0.3, Y, Z1 - 0.3);
  if (Specification.Chimneys)
  {
    for (const X of [X0 + 0.45, X1 - 0.45])
    {
      if (Random.Chance(0.3)) continue;
      Acc.Span(Part, Surf.Chimney, Origin, X - 0.35, Y + Rise - 0.6, Middle - 0.5, X + 0.35, Y + Rise + 1.3, Middle + 0.5);
      Acc.Span(Part, Surf.Trim, Origin, X - 0.42, Y + Rise + 1.3, Middle - 0.57, X + 0.42, Y + Rise + 1.4, Middle + 0.57);
      for (const Z of [-0.25, 0, 0.25]) Acc.Shape(Part, "Matte:#a65a3a", new THREE.CylinderGeometry(0.1, 0.13, 0.45, 10), Within(Origin, X, Y + Rise + 1.62, Middle + Z));
    }
  }
  return Rise;
}

// ---------------------------------------------------------------------------------------------------- Art Deco crown

export function ConstructCrown(Job, Part, Footprint, Y, Specification, Random)
{
  const { Acc, Surf } = Job;
  let { X0, X1, Z0, Z1 } = Footprint;
  let Base = Y;
  const Verdigris = "Metal:#5f8f7a";
  for (let Tier = 0; Tier < 3; Tier++)
  {
    const Inset = Tier === 0 ? 0 : Math.min((X1 - X0) * 0.16, 2.2);
    X0 += Inset; X1 -= Inset; Z0 += Inset; Z1 -= Inset;
    if (X1 - X0 < 2.5 || Z1 - Z0 < 2.5) break;
    const Tall = Tier === 0 ? 1.4 : 3.6 - Tier * 0.6;
    Acc.Span(Part, Surf.Wall, Origin, X0, Base, Z0, X1, Base + Tall, Z1);
    // Vertical ribs and slit windows on every side.
    const Faces = FootprintFaces({ X0, X1, Z0, Z1 }, Base, {});
    for (const Face of Faces)
    {
      const Ribs = Math.max(3, Math.round(Face.Length / 1.4));
      for (let Rib = 0; Rib <= Ribs; Rib++)
      {
        const U = (Face.Length * Rib) / Ribs;
        Acc.Span(Part, Surf.Trim, Face.Placement, U - 0.14, 0, 0, U + 0.14, Tall + 0.5, 0.18);
        Acc.Span(Part, Surf.Trim, Face.Placement, U - 0.09, Tall + 0.5, 0, U + 0.09, Tall + 0.9, 0.12);
        if (Rib < Ribs && Tier > 0) Acc.Span(Part, "Spandrel:#3a3f45", Face.Placement, U + 0.35, 0.4, 0, U + Face.Length / Ribs - 0.35, Tall - 0.4, 0.02);
      }
      if (Tier > 0) Acc.Span(Part, "Lamp:#ffe2b0", Face.Placement, 0.2, 0.02, 0.2, Face.Length - 0.2, 0.08, 0.3);
    }
    Acc.Span(Part, Surf.Trim, Origin, X0 - 0.12, Base + Tall, Z0 - 0.12, X1 + 0.12, Base + Tall + 0.2, Z1 + 0.12);
    Base += Tall + 0.2;
  }
  // Lantern and spire.
  const Middle = [(X0 + X1) / 2, (Z0 + Z1) / 2];
  Acc.Shape(Part, Verdigris, new THREE.CylinderGeometry(0.9, 1.2, 2.2, 8), Within(Origin, Middle[0], Base + 1.1, Middle[1]));
  Acc.Shape(Part, Verdigris, new THREE.ConeGeometry(0.9, 4.5, 8), Within(Origin, Middle[0], Base + 2.2 + 2.25, Middle[1]));
  Acc.Shape(Part, "Metal:#8d9094", new THREE.CylinderGeometry(0.04, 0.06, 6, 8), Within(Origin, Middle[0], Base + 6.7 + 3, Middle[1]));
  return Base;
}

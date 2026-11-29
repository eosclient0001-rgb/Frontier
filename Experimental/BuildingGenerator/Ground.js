//============================================================================================================================================
//                                                                 GROUND.JS
//============================================================================================================================================
// 🧩 The ground level: shopfronts (classic timber, modern slim steel, café, grocer, boutique — each unit its own colour, name, sign, awning
// and interior), residential entrances (stoop, canopy, lanterns, number, lobby), office lobbies (glazing or colonnade, revolving door,
// canopy with lettering, reception) and loft arches (roller doors, steel windows). Facade space at ground level.

import { THREE } from "../Shared/Studio/Render.js";
import { Within } from "./Accumulator.js";
import { ConstructWindow, ConstructDoor, ConstructRoller, ConstructRoom } from "./Openings.js";
import { MixColour } from "./Random.js";

const ShopNames = {
  Classic: ["Books", "Tailor", "Hardware", "Optician", "Jeweller", "Pharmacy", "Vinyl", "Cycles", "Tabac", "Fromagerie", "Barber", "Antiques", "Stationer", "Wine Cellar"],
  Modern: ["Nine Lives", "NOMAD", "Hearth", "Lumen", "ARC Mobile", "Common Goods", "Field Supply", "Oak + Ash", "Pilot", "Mono", "Atelier", "Habitat"],
  Cafe: ["Café Lumen", "Espresso Bar", "Kaffi", "The Daily Grind", "Bistro Marcel", "Trattoria", "Noodle Bar", "Patisserie", "Bakehouse", "Ramen Ya", "Pizzeria"],
  Grocer: ["Fresh Market", "Greengrocer", "Deli", "Bodega", "Corner Grocer", "Fruit + Veg", "Épicerie"],
  Boutique: ["Maison Rose", "Florist", "Parfumerie", "Galerie", "Boutique", "Chapeaux", "Couture"],
};

const ShopColours = ["#1f3a5f", "#24402f", "#7a1f1f", "#151515", "#3f6d73", "#5a2d4f", "#b5893c", "#e9e4d8", "#2b4a3f", "#4a2c2a", "#2f3a4a"];
const Stripes = [["#2b4a3f", "#e9e4d8"], ["#7a1f1f", "#f0ece2"], ["#1f3a5f", "#f0ece2"], ["#b5893c", "#f0ece2"], ["#24402f", "#24402f"], ["#151515", "#151515"], ["#a33a2c", "#a33a2c"], ["#3f6d73", "#e9e4d8"]];
const Goods = ["#c0392b", "#e67e22", "#f1c40f", "#27ae60", "#2980b9", "#8e44ad", "#ecf0f1", "#34495e", "#d35400", "#16a085"];
export const BuildingNames = ["ONE HARBOUR PLACE", "THE MERIDIAN", "NORTHBANK HOUSE", "CITY POINT", "ATLAS BUILDING", "KESTREL HOUSE", "THE EXCHANGE", "PARAGON", "MERCER HOUSE"];

// ---------------------------------------------------------------------------------------------------- planning

export function PlanShopUnits(Specification, Bays, Random, UpperDoor)
{
  const Category = Specification.Preset;
  const Styles = Category === "ShoppingParade" ? { Modern: 0.6, Cafe: 0.2, Grocer: 0.2 }
    : Category === "ParisianApartment" ? { Classic: 0.3, Cafe: 0.35, Boutique: 0.35 }
    : Category === "WarehouseLoft" ? { Modern: 0.5, Cafe: 0.5 }
    : Category === "CornerShop" ? { Grocer: 0.6, Classic: 0.4 }
    : { Classic: 0.35, Cafe: 0.25, Modern: 0.2, Grocer: 0.1, Boutique: 0.1 };
  const Free = Bays.map((Bay, At) => At);
  let DoorBay = -1;
  if (UpperDoor && Bays.length >= 3)
  {
    DoorBay = Random.Chance(0.5) ? 0 : Bays.length - 1;
    Free.splice(Free.indexOf(DoorBay), 1);
  }
  const Count = Math.max(1, Math.min(Specification.ShopUnits, Free.length));
  const Units = [];
  let Cursor = 0;
  for (let At = 0; At < Count; At++)
  {
    const Take = Math.round((Free.length - Cursor) / (Count - At));
    const First = Free[Cursor], Last = Free[Cursor + Take - 1];
    Cursor += Take;
    const Style = Random.Weighted(Styles);
    const Colour = Style === "Modern" ? Random.Pick(["#1d1e20", "#2f3134", "#c7c9cb"]) : Random.Pick(ShopColours);
    Units.push({
      U0: Bays[First].U0 + (First === 0 ? 0 : 0.18), U1: Bays[Last].U1 - (Last === Bays.length - 1 ? 0 : 0.18),
      Style, Colour, Name: Random.Pick(ShopNames[Style]), Stripe: Random.Pick(Stripes),
      Awning: Style === "Cafe" || Style === "Grocer" ? Random.Chance(0.85) : Style === "Modern" ? false : Random.Chance(Specification.Canopy === "Fabric" ? 0.7 : 0.3),
      Blade: Random.Chance(0.4), DoorSide: Random.Pick(["Left", "Centre", "Right"]), Open: Random.Chance(0.85), Random: Random.Fork("unit" + At),
    });
  }
  return { Units, DoorBay };
}

// ---------------------------------------------------------------------------------------------------- shopfronts

function SignLook(Unit)
{
  const Dark = ["#e9e4d8", "#c7c9cb"].includes(Unit.Colour);
  switch (Unit.Style)
  {
    case "Modern": return { Ground: "transparent", Ink: "#f4f2ec", Face: "'DM Sans', sans-serif", Weight: 700, Spacing: 6 };
    case "Boutique": return { Ground: Unit.Colour, Ink: "#d9b86a", Face: "Georgia, serif", Weight: 400, Spacing: 10 };
    case "Cafe": return { Ground: Unit.Colour, Ink: Dark ? "#1d1e20" : "#f4efe3", Face: "Georgia, serif", Weight: 700, Rule: true };
    case "Grocer": return { Ground: Unit.Colour, Ink: Dark ? "#24402f" : "#f4efe3", Face: "'DM Sans', sans-serif", Weight: 800 };
    default: return { Ground: Unit.Colour, Ink: Dark ? "#151515" : "#e8d9a8", Face: "Georgia, serif", Weight: 600, Rule: true };
  }
}

function ShopInterior(Job, Part, Placement, Unit, Head, Depth)
{
  const { Acc } = Job;
  const Random = Unit.Random.Fork("inside");
  const Back = -Depth, X0 = Unit.U0 + 0.1, X1 = Unit.U1 - 0.1;
  const Lit = Unit.Lit;
  const Wall = (Lit ? "RoomLit:" : "Room:") + Random.Pick(["#efe9dd", "#e3ddd2", "#d8d2c6", "#f3f1ec"]);
  Acc.Span(Part, Wall, Placement, X0, 0, Back - 0.05, X1, Head + 0.4, Back);
  Acc.Span(Part, Wall, Placement, X0 - 0.05, 0, Back, X0, Head + 0.4, -0.3);
  Acc.Span(Part, Wall, Placement, X1, 0, Back, X1 + 0.05, Head + 0.4, -0.3);
  Acc.Span(Part, Lit ? "RoomLit:#f5f2ea" : "Room:#ece9e2", Placement, X0, Head + 0.4, Back, X1, Head + 0.45, -0.3);
  Acc.Span(Part, Unit.Style === "Grocer" ? "Tiles:#d8d2c4" : Unit.Style === "Modern" ? "Terrazzo:#cfcac0" : "Floorboards:#8a6544", Placement, X0, -0.02, Back, X1, 0.01, -0.3);
  // Shelving on the back wall with goods.
  const Shelf = "Paint:" + (Unit.Style === "Modern" ? "#e6e4de" : MixColour(Unit.Colour, "#6b4a2b", 0.5));
  const Bays = Math.max(1, Math.floor((X1 - X0) / 1.1));
  for (let Bay = 0; Bay < Bays; Bay++)
  {
    const A = X0 + 0.1 + ((X1 - X0 - 0.2) * Bay) / Bays, B = A + (X1 - X0 - 0.2) / Bays - 0.08;
    Acc.Span(Part, Shelf, Placement, A, 0, Back, B, 2.1, Back + 0.42);
    for (let Row = 0; Row < 4; Row++)
    {
      const Y = 0.35 + Row * 0.45;
      let X = A + 0.05;
      while (X < B - 0.12)
      {
        const Wide = Random.Range(0.06, 0.2), Tall = Random.Range(0.12, 0.34);
        Acc.Span(Part, "Goods:" + Random.Pick(Goods), Placement, X, Y, Back + 0.45, X + Wide, Y + Tall, Back + 0.47 + Random.Range(0.1, 0.3));
        X += Wide + 0.02;
      }
    }
  }
  // Counter or café seating.
  if (Unit.Style === "Cafe")
  {
    Acc.Span(Part, Shelf, Placement, X0 + 0.2, 0, Back + 1.0, X1 - 0.6, 1.05, Back + 1.6);
    Acc.Span(Part, "Chrome", Placement, X0 + 0.5, 1.05, Back + 1.15, X0 + 1.0, 1.45, Back + 1.5);
    for (let At = 0; At < Math.max(1, Math.floor((X1 - X0) / 1.6)); At++)
    {
      const X = X0 + 0.8 + At * 1.6;
      Acc.Shape(Part, "Paint:#2b2b2b", new THREE.CylinderGeometry(0.35, 0.35, 0.03, 16), Within(Placement, X, 0.74, -2.2));
      Acc.Shape(Part, "Paint:#2b2b2b", new THREE.CylinderGeometry(0.03, 0.03, 0.74, 6), Within(Placement, X, 0.37, -2.2));
    }
  }
  else Acc.Span(Part, Shelf, Placement, X1 - 1.8, 0, -2.4, X1 - 0.3, 1.0, -1.8);
  if (Lit) for (let At = 0; At < 3; At++) Acc.Shape(Part, "Lamp", new THREE.SphereGeometry(0.14, 10, 8), Within(Placement, X0 + ((X1 - X0) * (At + 0.5)) / 3, Head - 0.1, -1.8));
}

function Awning(Job, Part, Placement, X0, X1, Top, Reach, Stripe, Valance = true)
{
  const { Acc } = Job;
  const Fabric = Stripe[0] === Stripe[1] ? "Matte:" + Stripe[0] : "Stripes:" + Stripe[0] + ":" + Stripe[1];
  const Drop = Reach * 0.42;
  Acc.Quad(Part, Fabric, Placement, [X0, Top, 0.05], [X0, Top - Drop, Reach], [X1, Top - Drop, Reach], [X1, Top, 0.05], true);
  if (Valance) Acc.Span(Part, Fabric, Placement, X0, Top - Drop - 0.26, Reach - 0.01, X1, Top - Drop, Reach + 0.01);
  Acc.Span(Part, "Metal:#3a3c3f", Placement, X0, Top - 0.05, 0, X1, Top + 0.08, 0.16);
  for (const X of [X0 + 0.08, X1 - 0.08]) Acc.Strut(Part, "Metal:#3a3c3f", Placement, [X, Top - 0.6, 0.02], [X, Top - Drop, Reach - 0.05], 0.03, 0.03);
}

export function ConstructShopfront(Job, Part, Placement, Unit, Height, Street)
{
  const { Acc, Surf } = Job;
  const Random = Unit.Random;
  const Head = Height - 0.95;
  const Classic = Unit.Style !== "Modern";
  const Paint = "Paint:" + Unit.Colour;
  const Sash = Classic ? Paint : "Metal:" + Unit.Colour;
  const Riser = Unit.Style === "Modern" ? 0.06 : Unit.Style === "Cafe" ? 0.4 : 0.5;
  const Transom = Classic ? Head - 0.55 : Head - 0.04;
  const Glass = -0.14;
  const Width = Unit.U1 - Unit.U0;
  const DoorWidth = 1.0, Recess = Classic ? 0.9 : 0.04;
  const DoorX0 = Unit.DoorSide === "Left" ? Unit.U0 + 0.35 : Unit.DoorSide === "Right" ? Unit.U1 - 0.35 - DoorWidth : (Unit.U0 + Unit.U1) / 2 - DoorWidth / 2;
  const DoorX1 = DoorX0 + DoorWidth;
  Acc.Counts.Shops++;

  // Stall riser and display glazing either side of the door.
  for (const [A, B] of [[Unit.U0, DoorX0], [DoorX1, Unit.U1]])
  {
    if (B - A < 0.15) continue;
    Acc.Span(Part, Unit.Style === "Grocer" ? "Tiles:" + Random.Pick(["#2f5d50", "#1f3f5f", "#7a2a2a", "#d8d2c4"]) : Classic ? Paint : "Metal:#1d1e20", Placement, A, 0, Glass - 0.12, B, Riser, Glass + 0.06);
    if (Classic) Acc.Span(Part, Paint, Placement, A + 0.1, 0.1, Glass + 0.06, B - 0.1, Riser - 0.1, Glass + 0.08);
    Acc.Span(Part, Surf.Glass, Placement, A, Riser, Glass - 0.006, B, Transom, Glass + 0.006);
    const Lights = Classic ? Math.max(1, Math.round((B - A) / 1.3)) : Math.max(1, Math.round((B - A) / 2.6));
    for (let At = 0; At <= Lights; At++)
    {
      const X = A + ((B - A) * At) / Lights;
      Acc.Span(Part, Sash, Placement, X - 0.035, Riser, Glass - 0.04, X + 0.035, Head, Glass + 0.05);
    }
    Acc.Span(Part, Sash, Placement, A, Riser - 0.02, Glass - 0.05, B, Riser + 0.05, Glass + 0.06);
  }
  // Transom bar, top lights and the recessed entrance.
  if (Classic)
  {
    Acc.Span(Part, Sash, Placement, Unit.U0, Transom - 0.04, Glass - 0.05, Unit.U1, Transom + 0.04, Glass + 0.06);
    Acc.Span(Part, Surf.Glass, Placement, Unit.U0, Transom, Glass - 0.006, Unit.U1, Head, Glass + 0.006);
    const Tops = Math.max(2, Math.round(Width / 0.45));
    for (let At = 1; At < Tops; At++) Acc.Span(Part, Sash, Placement, Unit.U0 + (Width * At) / Tops - 0.015, Transom, Glass - 0.02, Unit.U0 + (Width * At) / Tops + 0.015, Head, Glass + 0.02);
  }
  Acc.Span(Part, Sash, Placement, Unit.U0, Head - 0.06, Glass - 0.06, Unit.U1, Head, Glass + 0.06);
  if (Recess > 0.1)
  {
    Acc.Span(Part, "Mosaic:" + Random.Pick(["#e8e2d4", "#2b4a3f", "#7a2a2a"]), Placement, DoorX0, -0.01, Glass - Recess, DoorX1, 0.015, Glass + 0.06);
    for (const X of [DoorX0, DoorX1])
    {
      Acc.Span(Part, Surf.Glass, Placement, X - 0.004, Riser, Glass - Recess, X + 0.004, Transom, Glass);
      Acc.Span(Part, Paint, Placement, X - 0.04, 0, Glass - Recess, X + 0.04, Riser, Glass);
      Acc.Span(Part, Sash, Placement, X - 0.03, Transom - 0.04, Glass - Recess, X + 0.03, Transom + 0.04, Glass);
    }
    Acc.Span(Part, Sash, Placement, DoorX0, Transom - 0.04, Glass - Recess, DoorX1, Transom + 0.04, Glass - Recess + 0.06);
  }
  ConstructDoor(Job, Part, Within(Placement, 0, 0, Glass - Recess + 0.16), {
    U0: DoorX0, U1: DoorX1, Y0: 0, Y1: Transom - 0.04, Style: Classic ? "Half-glazed" : "Double glass",
    Colour: Unit.Colour, Random, Room: false,
  });
  // Pilasters with consoles framing the unit, fascia and its sign.
  const Fascia = Classic ? 0.72 : 0.62;
  if (Classic)
  {
    for (const X of [Unit.U0, Unit.U1])
    {
      Acc.Span(Part, Paint, Placement, X - 0.17, 0, 0, X + 0.17, Head, 0.09);
      Acc.Span(Part, Paint, Placement, X - 0.2, 0, 0, X + 0.2, 0.3, 0.11);
      Acc.Span(Part, Paint, Placement, X - 0.13, Head, 0, X + 0.13, Head + Fascia + 0.1, 0.24);
      Acc.Span(Part, Paint, Placement, X - 0.16, Head + Fascia + 0.1, 0, X + 0.16, Head + Fascia + 0.18, 0.27);
    }
    Acc.Span(Part, Paint, Placement, Unit.U0 + 0.13, Head, 0, Unit.U1 - 0.13, Head + Fascia, 0.14);
    Acc.Span(Part, Paint, Placement, Unit.U0 - 0.2, Head + Fascia, 0, Unit.U1 + 0.2, Head + Fascia + 0.1, 0.22);
    Job.Sign(Part, Placement, Unit.Name, SignLook(Unit), (Unit.U0 + Unit.U1) / 2, Head + Fascia / 2, 0.145, Width - 0.5, Fascia - 0.14);
  }
  else
  {
    Acc.Span(Part, "Metal:#1d1e20", Placement, Unit.U0, Head, -0.02, Unit.U1, Head + Fascia, 0.04);
    Job.Sign(Part, Placement, Unit.Name, SignLook(Unit), (Unit.U0 + Unit.U1) / 2, Head + Fascia / 2, 0.045, Math.min(Width - 0.6, 3.6), Fascia * 0.62, Unit.Lit);
  }
  if (Unit.Awning) Awning(Job, Part, Placement, Unit.U0 + 0.12, Unit.U1 - 0.12, Head - 0.02, Random.Range(1.5, 2.2), Unit.Stripe);
  if (Unit.Blade)
  {
    const X = Unit.DoorSide === "Right" ? Unit.U0 + 0.4 : Unit.U1 - 0.4, Y = Head + Fascia + 0.9;
    Acc.Span(Part, "Metal:#1d1e20", Placement, X - 0.02, Y + 0.55, 0, X + 0.02, Y + 0.6, 0.95);
    const Board = Within(Placement, X, Y + 0.25, 0.55, -Math.PI / 2);
    Acc.Box(Part, Paint, Board, 0, 0, 0, 0.62, 0.5, 0.04);
    Job.Sign(Part, Board, Unit.Name.split(" ")[0], { ...SignLook(Unit), Ground: Unit.Colour }, 0, 0, 0.022, 0.56, 0.2);
    Job.Sign(Part, Within(Board, 0, 0, 0, Math.PI), Unit.Name.split(" ")[0], { ...SignLook(Unit), Ground: Unit.Colour }, 0, 0, 0.022, 0.56, 0.2);
  }
  if (Job.Interior) ShopInterior(Job, Part, Placement, Unit, Head, Math.min(6, Job.Depth * 0.45));
  // Spill-out onto the pavement: café seating, produce stands, a sandwich board.
  if (Street && Unit.Style === "Cafe")
  {
    for (let At = 0; At < Math.max(1, Math.floor(Width / 1.8)); At++)
    {
      const X = Unit.U0 + 0.9 + At * 1.8, Z = 1.4;
      Acc.Shape(Part, "Metal:#3a3c3f", new THREE.CylinderGeometry(0.33, 0.33, 0.03, 16), Within(Placement, X, 0.74, Z));
      Acc.Shape(Part, "Metal:#3a3c3f", new THREE.CylinderGeometry(0.025, 0.025, 0.74, 6), Within(Placement, X, 0.37, Z));
      for (const Side of [-1, 1])
      {
        const Chair = "Paint:" + Random.Pick(["#7a1f1f", "#2b2b2b", "#24402f", "#b5893c"]);
        Acc.Span(Part, Chair, Placement, X + Side * 0.55 - 0.2, 0.44, Z - 0.2, X + Side * 0.55 + 0.2, 0.47, Z + 0.2);
        Acc.Span(Part, Chair, Placement, X + Side * 0.74, 0.47, Z - 0.2, X + Side * 0.76, 0.88, Z + 0.2);
        for (const Leg of [-0.17, 0.17]) for (const Front of [-0.17, 0.17]) Acc.Span(Part, Chair, Placement, X + Side * 0.55 + Front - 0.012, 0, Z + Leg - 0.012, X + Side * 0.55 + Front + 0.012, 0.44, Z + Leg + 0.012);
      }
    }
    Acc.Counts.Props++;
  }
  if (Street && Unit.Style === "Grocer")
  {
    const X0 = DoorX0 > (Unit.U0 + Unit.U1) / 2 ? Unit.U0 + 0.2 : DoorX1 + 0.3, X1 = DoorX0 > (Unit.U0 + Unit.U1) / 2 ? DoorX0 - 0.3 : Unit.U1 - 0.2;
    for (let Tier = 0; Tier < 3; Tier++)
    {
      const Y = 0.5 + Tier * 0.22, Z = 0.95 - Tier * 0.3;
      Acc.Span(Part, "Timber:#8a6544", Placement, X0, 0, Z - 0.15, X1, Y, Z + 0.15);
      const Crates = Math.max(1, Math.floor((X1 - X0) / 0.55));
      for (let Crate = 0; Crate < Crates; Crate++)
      {
        const A = X0 + ((X1 - X0) * Crate) / Crates + 0.03, B = A + (X1 - X0) / Crates - 0.06;
        const Colour = Random.Pick(["#c0392b", "#e67e22", "#f1c40f", "#27ae60", "#6a8f2a", "#8e44ad"]);
        Acc.Span(Part, "Timber:#b08a62", Placement, A, Y, Z - 0.14, B, Y + 0.1, Z + 0.14);
        Acc.Span(Part, "Matte:" + Colour, Placement, A + 0.02, Y + 0.1, Z - 0.12, B - 0.02, Y + 0.15, Z + 0.12);
      }
    }
    Acc.Counts.Props++;
  }
}

// ---------------------------------------------------------------------------------------------------- residential entrance

export function ConstructEntrance(Job, Part, Placement, Opening, Raise, Specification, Random, Number)
{
  const { Acc, Surf } = Job;
  const Width = Opening.U1 - Opening.U0, Middle = (Opening.U0 + Opening.U1) / 2;
  ConstructDoor(Job, Part, Placement, { ...Opening, Number: Opening.Arch ? 0 : Number });
  // Stoop.
  if (Raise > 0.05)
  {
    const Steps = Math.max(1, Math.round(Raise / 0.16)), Rise = Raise / Steps, Wide = Width + 0.9;
    const Landing = 0.55;
    Acc.Span(Part, Surf.Trim, Placement, Middle - Wide / 2, 0, 0, Middle + Wide / 2, Raise, Landing);
    for (let Step = 1; Step < Steps; Step++) Acc.Span(Part, Surf.Trim, Placement, Middle - Wide / 2, 0, Landing + (Step - 1) * 0.32, Middle + Wide / 2, Raise - Step * Rise, Landing + Step * 0.32);
    if (Steps >= 3)
    {
      const Reach = Landing + (Steps - 1) * 0.32;
      for (const X of [Middle - Wide / 2 + 0.05, Middle + Wide / 2 - 0.05])
      {
        Acc.Strut(Part, Surf.Railing, Placement, [X, Raise + 0.95, Landing], [X, 0.95, Reach], 0.04, 0.04);
        Acc.Strut(Part, Surf.Railing, Placement, [X, Raise + 0.95, 0], [X, Raise + 0.95, Landing], 0.04, 0.04);
        for (let Bar = 0; Bar <= Steps * 2; Bar++)
        {
          const Z = (Reach * Bar) / (Steps * 2);
          const Top = Z < Landing ? Raise + 0.95 : Raise + 0.95 - ((Z - Landing) / (Reach - Landing)) * Raise;
          const Bottom = Z < Landing ? Raise : Math.max(0, Raise - Math.ceil((Z - Landing) / 0.32) * Rise);
          Acc.Span(Part, Surf.Railing, Placement, X - 0.008, Bottom, Z - 0.008, X + 0.008, Top, Z + 0.008);
        }
        Acc.Span(Part, Surf.Railing, Placement, X - 0.04, 0, Reach - 0.04, X + 0.04, 1.1, Reach + 0.04);
      }
    }
  }
  // Canopy.
  const Over = Opening.Y1 + 0.18;
  if (Specification.Canopy === "Glass")
  {
    Acc.Span(Part, Surf.GlassRail, Placement, Middle - Width / 2 - 0.5, Over, 0, Middle + Width / 2 + 0.5, Over + 0.03, 1.3);
    for (const X of [Middle - Width / 2 - 0.4, Middle + Width / 2 + 0.4]) Acc.Strut(Part, "Chrome", Placement, [X, Over + 0.9, 0], [X, Over + 0.03, 1.2], 0.02, 0.02);
  }
  else if (Specification.Canopy === "Metal")
  {
    Acc.Span(Part, "Metal:#2c2e31", Placement, Middle - Width / 2 - 0.45, Over, 0, Middle + Width / 2 + 0.45, Over + 0.14, 1.35);
    Acc.Span(Part, "Lamp", Placement, Middle - 0.12, Over - 0.01, 0.6, Middle + 0.12, Over, 0.8);
  }
  else if (Specification.Canopy === "Fabric") Awning(Job, Part, Placement, Middle - Width / 2 - 0.3, Middle + Width / 2 + 0.3, Over + 0.5, 1.2, [Specification.DoorColour, Specification.DoorColour]);
  // Lanterns, intercom, mailboxes inside.
  const LampY = Opening.Y0 + 1.95;
  for (const X of [Opening.U0 - 0.35, Opening.U1 + 0.35])
  {
    if (Specification.Facade === "Glass curtain") break;
    Acc.Span(Part, "Metal:#1d1e20", Placement, X - 0.03, LampY + 0.15, 0, X + 0.03, LampY + 0.2, 0.18);
    Acc.Span(Part, "Lamp", Placement, X - 0.08, LampY - 0.15, 0.1, X + 0.08, LampY + 0.12, 0.26);
    Acc.Span(Part, "Metal:#1d1e20", Placement, X - 0.1, LampY + 0.12, 0.08, X + 0.1, LampY + 0.17, 0.28);
  }
  Acc.Span(Part, "Chrome", Placement, Opening.U1 + 0.08, Opening.Y0 + 1.2, -0.02, Opening.U1 + 0.22, Opening.Y0 + 1.5, 0.02);
  if (Job.Interior)
  {
    for (let Row = 0; Row < 3; Row++) for (let Column = 0; Column < 4; Column++) Acc.Span(Part, "Brass", Placement, Middle - 1.6 + Column * 0.3, Opening.Y0 + 1.0 + Row * 0.25, -2.55, Middle - 1.34 + Column * 0.3, Opening.Y0 + 1.21 + Row * 0.25, -2.5);
    Acc.Shape(Part, "Matte:#b5654a", new THREE.CylinderGeometry(0.25, 0.2, 0.5, 12), Within(Placement, Middle + 1.0, Opening.Y0 + 0.25, -1.2));
    Acc.Shape(Part, "Foliage:#4d7a3a", new THREE.IcosahedronGeometry(0.45, 1), Within(Placement, Middle + 1.0, Opening.Y0 + 0.95, -1.2));
  }
}

// ---------------------------------------------------------------------------------------------------- office lobby

export function ConstructOfficeLobby(Job, Part, Placement, Bays, Height, Length, Specification, Random, Name, Colonnade)
{
  const { Acc, Surf } = Job;
  const Recess = Colonnade ? 2.2 : 0;
  const Pier = Colonnade ? 0.7 : 0.45;
  const Glass = -Recess - 0.1;
  const Head = Height - 0.05;
  // Piers on the bay lines.
  const Lines = [Bays[0].U0, ...Bays.map((Bay) => Bay.U1)];
  for (const X of Lines) Acc.Span(Part, Surf.Plinth, Placement, Math.max(0, X - Pier / 2), 0, Colonnade ? -0.2 : -Job.T, Math.min(Length, X + Pier / 2), Height, Colonnade ? 0.1 : 0.02);
  if (Colonnade)
  {
    Acc.Span(Part, Surf.Plinth, Placement, 0, Height - 0.6, -Recess, Length, Height, 0.1);
    for (let At = 0; At < Bays.length; At++) Acc.Shape(Part, "Lamp", new THREE.CylinderGeometry(0.12, 0.12, 0.02, 12), Within(Placement, (Bays[At].U0 + Bays[At].U1) / 2, Height - 0.61, -Recess / 2));
    Acc.Span(Part, "Granite:#cfcac2", Placement, 0, -0.02, -Recess - 0.1, Length, 0.02, 0);
  }
  // Glazing with mullions; the middle bay holds the entrance.
  const Middle = Math.floor(Bays.length / 2);
  Bays.forEach((Bay, At) =>
  {
    const X0 = Bay.U0 + (Colonnade ? 0 : Pier / 2), X1 = Bay.U1 - (Colonnade ? 0 : Pier / 2);
    const Count = Math.max(1, Math.round((X1 - X0) / 1.5));
    const Door = At === Middle || (Bays.length > 4 && At === Middle - 1 && Specification.Door !== "Revolving");
    if (!Door)
    {
      Acc.Span(Part, Surf.Glass, Placement, X0, 0.05, Glass - 0.006, X1, Head - 0.5, Glass + 0.006);
      Acc.Span(Part, Surf.Spandrel, Placement, X0, Head - 0.5, Glass - 0.02, X1, Head, Glass);
    }
    for (let Column = 0; Column <= Count; Column++) Acc.Span(Part, Surf.Metal, Placement, X0 + ((X1 - X0) * Column) / Count - 0.035, 0, Glass - 0.06, X0 + ((X1 - X0) * Column) / Count + 0.035, Head, Glass + 0.12);
    Acc.Span(Part, Surf.Metal, Placement, X0, Head - 0.53, Glass - 0.06, X1, Head - 0.47, Glass + 0.1);
    if (Door)
    {
      const Style = Specification.Door === "Revolving" && At === Middle ? "Revolving" : "Double glass";
      const Span = Style === "Revolving" ? Math.min(2.6, X1 - X0 - 0.2) : Math.min(2.6, X1 - X0 - 0.1);
      const D0 = (X0 + X1) / 2 - Span / 2, D1 = D0 + Span;
      ConstructDoor(Job, Part, Within(Placement, 0, 0, Glass + 0.02), { U0: D0, U1: D1, Y0: 0, Y1: 2.6, Style, Colour: "#2c2e31", Random });
      Acc.Span(Part, Surf.Glass, Placement, D0, 2.66, Glass - 0.006, D1, Head - 0.5, Glass + 0.006);
      Acc.Span(Part, Surf.Spandrel, Placement, X0, Head - 0.5, Glass - 0.02, X1, Head, Glass);
      if (D0 - X0 > 0.1) Acc.Span(Part, Surf.Glass, Placement, X0, 0.05, Glass - 0.006, D0, Head - 0.5, Glass + 0.006);
      if (X1 - D1 > 0.1) Acc.Span(Part, Surf.Glass, Placement, D1, 0.05, Glass - 0.006, X1, Head - 0.5, Glass + 0.006);
      Acc.Span(Part, Surf.Metal, Placement, D0, 2.6, Glass - 0.06, D1, 2.66, Glass + 0.1);
    }
  });
  // Canopy over the entrance with the building's name.
  const C0 = Bays[Math.max(0, Middle - 1)].U0 + 0.3, C1 = Bays[Math.min(Bays.length - 1, Middle + 1)].U1 - 0.3;
  const CanopyY = Math.min(Height - 0.8, 4.2);
  if (Specification.Canopy !== "None")
  {
    const Reach = 2.6;
    if (Specification.Canopy === "Glass") Acc.Span(Part, Surf.GlassRail, Placement, C0, CanopyY, 0, C1, CanopyY + 0.04, Reach);
    else Acc.Span(Part, "Metal:#2c2e31", Placement, C0, CanopyY, 0, C1, CanopyY + 0.3, Reach);
    Acc.Span(Part, "Metal:#2c2e31", Placement, C0, CanopyY + 0.04, Reach - 0.1, C1, CanopyY + 0.32, Reach);
    for (let At = 0; At < 4; At++) Acc.Shape(Part, "Lamp", new THREE.CylinderGeometry(0.1, 0.1, 0.02, 12), Within(Placement, C0 + ((C1 - C0) * (At + 0.5)) / 4, CanopyY - 0.01, Reach * 0.6));
    Job.Sign(Part, Within(Placement, 0, 0, Reach + 0.005), Name, { Ground: "transparent", Ink: "#f2efe8", Face: "'DM Sans', sans-serif", Weight: 500, Spacing: 12 }, (C0 + C1) / 2, CanopyY + 0.17, 0, Math.min(C1 - C0 - 0.4, 5), 0.24, true);
  }
  else Job.Sign(Part, Placement, Name, { Ground: "transparent", Ink: "#f2efe8", Face: "'DM Sans', sans-serif", Weight: 500, Spacing: 12 }, Length / 2, Height - 0.3, 0.05, Math.min(Length * 0.5, 6), 0.3, true);
  // Lobby: stone floor, reception desk with a lit back panel, planters, seats, pendant lights.
  if (Job.Interior)
  {
    const Depth = Math.min(9, Job.Depth * 0.4);
    const Mid = Length / 2;
    Acc.Span(Part, "Granite:#d0ccc4", Placement, 0.3, -0.01, -Depth - 3, Length - 0.3, 0.02, Glass);
    Acc.Span(Part, "Timber:#6e5038", Placement, Mid - 2, 0, -Depth + 0.6, Mid + 2, 1.1, -Depth + 1.4);
    Acc.Span(Part, "Stone:#e6dfcf", Placement, Mid - 2.05, 1.1, -Depth + 0.55, Mid + 2.05, 1.16, -Depth + 1.45);
    Acc.Span(Part, "RoomLit:#e9dcc0", Placement, Mid - 3, 0, -Depth - 0.05, Mid + 3, Height - 0.4, -Depth);
    Job.Sign(Part, Within(Placement, 0, 0, -Depth + 0.01), Name, { Ground: "transparent", Ink: "#3b3020", Face: "'DM Sans', sans-serif", Weight: 500, Spacing: 10 }, Mid, Height * 0.55, 0, 4, 0.3);
    for (const X of [1.6, Length - 1.6])
    {
      Acc.Span(Part, "Stone:#cfc8bb", Placement, X - 0.5, 0, -3.5, X + 0.5, 0.8, -2.5);
      Acc.Shape(Part, "Foliage:#3f6b35", new THREE.IcosahedronGeometry(0.75, 1), Within(Placement, X, 1.6, -3));
    }
    for (const X of [Mid - 3.5, Mid + 3.5]) Acc.Span(Part, "Matte:#3a2f28", Placement, X - 0.9, 0, -5.2, X + 0.9, 0.42, -4.4);
    for (let At = 0; At < 5; At++) Acc.Shape(Part, "Lamp", new THREE.SphereGeometry(0.22, 12, 8), Within(Placement, Mid - 4 + At * 2, Height - 1.2, -Depth / 2));
  }
}

// ---------------------------------------------------------------------------------------------------- loft arches

export function ConstructLoftBay(Job, Part, Placement, Opening, Use, Specification, Random)
{
  if (Use === "Roller")
  {
    ConstructRoller(Job, Part, Placement, Opening.U0 + 0.05, Opening.U1 - 0.05, 0, Opening.Y1 - Opening.Arch.Rise, Random.Chance(0.5) ? Random.Range(0.15, 0.7) : 0, Random.Pick(["#8d9094", "#5a6a5a", "#7a3a2a", "#3a4a5a"]));
    if (Job.Interior) ConstructRoom(Job, Part, Placement, { ...Opening, Random, Lit: Opening.Lit, RoomColour: "#6f6a62", Ceiling: Opening.Ceiling, Floor: 0.02, FloorSurface: "Concrete:#8f8d88" });
  }
  else if (Use === "Door")
  {
    ConstructDoor(Job, Part, Placement, { ...Opening, Y1: 2.5, Arch: null, Style: Specification.Door === "Steel" ? "Steel" : "Half-glazed", Colour: Specification.DoorColour, Random, Room: true });
    ConstructWindow(Job, Part, Placement, { ...Opening, Y0: 2.6, Style: "Industrial", Glazing: "Small panes", Surround: "None", Room: false, Random });
  }
  else ConstructWindow(Job, Part, Placement, { ...Opening, Style: "Industrial", Glazing: "Small panes", Random });
}

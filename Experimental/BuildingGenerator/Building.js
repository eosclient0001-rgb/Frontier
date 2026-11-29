//============================================================================================================================================
//                                                                BUILDING.JS
//============================================================================================================================================
// 🧩 Turns one resolved specification into a building: levels and footprints (setbacks, attic, penthouse), facades bay by bay with an
// opening plan per level (rhythm, feature bays, piano nobile, attic storey, balconies, bay windows, fire escape), slabs with the stair
// and lift cut out, rooms and open-plan floors, the stair shaft, the roof and the facade dressings (plinth, string course, quoins,
// pilasters, cornice, downpipes). Building space: x across the lot (centred), y up, front facade at z = 0, back at z = −depth.

import { THREE } from "../Shared/Studio/Render.js";
import { Accumulator, Place, Within } from "./Accumulator.js";
import { Stream, ShiftColour, MixColour } from "./Random.js";
import { Presets } from "./Presets.js";
import { PaintSign } from "./Surfaces.js";
import { ConstructWall, ConstructWindow, ConstructDoor, ConstructRoom } from "./Openings.js";
import { ConstructBalcony, ConstructFireEscape } from "./Railings.js";
import { StairDimensions, ConstructStairShaft, ConstructLift } from "./Stairs.js";
import { PlanShopUnits, ConstructShopfront, ConstructEntrance, ConstructOfficeLobby, ConstructLoftBay, BuildingNames } from "./Ground.js";
import { FootprintFaces, ConstructCornice, ConstructFlatRoof, ConstructMansard, ConstructGable, ConstructCrown } from "./Roofs.js";

const Origin = new THREE.Matrix4();
const Thickness = 0.3;
const RoomColours = ["#efe9dd", "#e3ddd2", "#d8d2c6", "#f3f1ec", "#d9e0e3", "#e8dccb", "#dcd6e0", "#e6efe6"];
const HouseFabrics = ["#f1ece2", "#e3d8c4", "#b9b3a8", "#8d9a86", "#3e4a63", "#d8c39a", "#f5f3ee"];

// ---------------------------------------------------------------------------------------------------- surfaces

function ResolveSurfaces(Specification, Random)
{
  const Mortar = Random.Pick(["#cfc8bb", "#bdb5a7", "#d8d2c6", "#8c8379"]);
  const Facade = Specification.Facade, Colour = Specification.FacadeColour;
  const Wall = {
    Brick: `Brick:${Colour}:${Mortar}`, Stucco: `Stucco:${Colour}`, Limestone: `Ashlar:${Colour}`, Concrete: `Concrete:${Colour}`,
    "Metal panel": `Panel:${Colour}`, "Timber cladding": `Timber:${Colour}`, "Glass curtain": `Concrete:#8f8d88`,
  }[Facade] || `Stucco:${Colour}`;
  const Plinth = {
    "Same as facade": Facade === "Timber cladding" ? `Stucco:#e6e4de` : Wall, "Rusticated stone": `Rustic:${Specification.PlinthColour}`, Granite: `Granite:${MixColour(Specification.PlinthColour, "#2c2c2f", 0.6)}`,
    "Glazed tiles": `Tiles:${Random.Pick(["#2f5d50", "#1f3f5f", "#7a2a2a", "#2a2a2a"])}`, "Painted render": `Stucco:${Specification.PlinthColour}`,
  }[Specification.Plinth] || Wall;
  const Trim = Facade === "Concrete" ? `Concrete:${ShiftColour(Colour, Random, 0.04)}` : Facade === "Metal panel" || Facade === "Glass curtain" ? `Metal:#3a3d42` : `Stone:${Specification.TrimColour}`;
  const Modern = ["Picture", "Tilt-turn", "Ribbon", "Curtain wall"].includes(Specification.Window);
  return {
    Wall, Plinth, Trim,
    Parapet: Facade === "Glass curtain" ? `Panel:#3b3f45` : Wall,
    Party: Facade === "Brick" ? Wall : `Stucco:${MixColour(Colour, "#b9b3a8", 0.6)}`,
    Chimney: Facade === "Brick" ? Wall : `Brick:#8e3b2a:#cfc8bb`,
    Soldier: `Soldier:${MixColour(Colour, Random.Chance(0.5) ? "#000000" : "#d8c8a8", 0.25)}`,
    Casing: `Paint:${Specification.CasingColour}`,
    Metal: `Metal:${Specification.CasingColour}`,
    Accent: Random.Chance(0.4) ? `Panel:${Random.Pick(["#8a5a3c", "#3b3f45", "#c7c9cb", "#55524d"])}` : `Metal:${Specification.CasingColour}`,
    Glass: "Glass",
    Curtain: Facade === "Glass curtain" ? `GlassTint:${Colour}` : "Glass",
    Spandrel: `Spandrel:${Facade === "Glass curtain" ? Colour : "#4a5560"}`,
    GlassRail: "GlassRail",
    Railing: `Paint:${Specification.RailingColour}`,
    Perforated: `Perforated:${Specification.RailingColour}`,
    Upstand: Facade === "Concrete" ? Wall : Modern ? `Stucco:#e9e7e2` : Wall,
    Balcony: Facade === "Concrete" ? Wall : `Concrete:#b8b3a8`,
    Louvre: `Louvre:${Specification.ShutterColour}`,
    Shutter: `Paint:${Specification.ShutterColour}`,
    Dormer: Facade === "Limestone" ? `Ashlar:${Colour}` : `Paint:#e9e4d8`,
    CorniceWood: Facade === "Brick" ? `Paint:${Random.Pick(["#e9e4d8", "#2b2b30", "#5d3a2a", "#3f4a3a"])}` : Trim,
    BaseCourse: Specification.Category === "Offices" || Modern ? `Granite:#3a3a3d` : Trim,
  };
}

// ---------------------------------------------------------------------------------------------------- bays and windows

function LayoutBays(Length, Pier, Count)
{
  const Span = (Length - 2 * Pier) / Count;
  return Array.from({ length: Count }, (_, Index) => ({ Index, U0: Pier + Index * Span, U1: Pier + (Index + 1) * Span, Width: Span }));
}

function WindowShape(Style, BayWidth, Height, Specification)
{
  const Clamp = (Amount, Low, High) => Math.max(Low, Math.min(High, Amount));
  const Clear = Height - 0.3;
  switch (Style)
  {
    case "Casement": return { Width: Clamp(BayWidth * 0.5, 0.9, 1.8), Sill: 0.85, Head: Clear - 0.32 };
    case "French": return { Width: Clamp(BayWidth * 0.43, 1.0, 1.45), Sill: 0.06, Head: Clear - 0.22 };
    case "Arched": return { Width: Clamp(BayWidth * 0.42, 0.85, 1.3), Sill: 0.8, Head: Clear - 0.2 };
    case "Industrial": return { Width: Clamp(BayWidth * 0.66, 1.5, 3.0), Sill: 0.75, Head: Clear - 0.18 };
    case "Picture": return { Width: Clamp(BayWidth * 0.62, 1.3, 3.0), Sill: Specification.PictureSill, Head: Clear - 0.12 };
    case "Tilt-turn": return { Width: Clamp(BayWidth * 0.46, 0.9, 1.6), Sill: 0.9, Head: Clear - 0.25 };
    case "Ribbon": return { Width: BayWidth, Sill: 0.95, Head: Clear - 0.2 };
    case "Curtain wall": return { Width: BayWidth - 0.3, Sill: 0, Head: Height };
    default: return { Width: Clamp(BayWidth * 0.42, 0.8, 1.3), Sill: 0.8, Head: Clear - 0.3 };
  }
}

function Upgrade(Surround)
{
  return { "Lintel + sill": "Architrave", Architrave: "Pediment", "Sill only": "Lintel + sill" }[Surround] || Surround;
}

function BalconyBays(Pattern, Count, Level)
{
  const Middle = (Count - 1) / 2;
  return Array.from({ length: Count }, (_, Bay) =>
  {
    switch (Pattern)
    {
      case "Every bay": return true;
      case "Alternate": return Count === 1 || Bay % 2 === (Count % 2 ? 0 : 1);
      case "Pairs": return Math.floor(Bay / 2) % 2 === 0;
      case "Centre bays": return Math.abs(Bay - Middle) <= (Count > 5 ? 1 : 0.5);
      case "Staggered": return (Bay + Level) % 2 === 0;
      case "Noble levels": return true;
      default: return false;
    }
  });
}

// ---------------------------------------------------------------------------------------------------- geometry helpers

function SubtractRect(Rect, Hole)
{
  if (!Hole || Hole.X1 <= Rect.X0 || Hole.X0 >= Rect.X1 || Hole.Z1 <= Rect.Z0 || Hole.Z0 >= Rect.Z1) return [Rect];
  const H = { X0: Math.max(Rect.X0, Hole.X0), X1: Math.min(Rect.X1, Hole.X1), Z0: Math.max(Rect.Z0, Hole.Z0), Z1: Math.min(Rect.Z1, Hole.Z1) };
  return [
    { X0: Rect.X0, X1: Rect.X1, Z0: H.Z1, Z1: Rect.Z1 },
    { X0: Rect.X0, X1: Rect.X1, Z0: Rect.Z0, Z1: H.Z0 },
    { X0: Rect.X0, X1: H.X0, Z0: H.Z0, Z1: H.Z1 },
    { X0: H.X1, X1: Rect.X1, Z0: H.Z0, Z1: H.Z1 },
  ].filter((Piece) => Piece.X1 - Piece.X0 > 0.02 && Piece.Z1 - Piece.Z0 > 0.02);
}

function Inner(Footprint, By = Thickness)
{
  return { X0: Footprint.X0 + By, X1: Footprint.X1 - By, Z0: Footprint.Z0 + By, Z1: Footprint.Z1 - By };
}

function Slab(Acc, Part, Rect, Hole, Y, Finish, Under = "Stucco:#ecebe6")
{
  for (const Piece of SubtractRect(Rect, Hole))
  {
    Acc.Span(Part, Under, Origin, Piece.X0, Y - 0.3, Piece.Z0, Piece.X1, Y - 0.025, Piece.Z1);
    Acc.Span(Part, Finish, Origin, Piece.X0, Y - 0.025, Piece.Z0, Piece.X1, Y, Piece.Z1);
  }
}

// ---------------------------------------------------------------------------------------------------- building

const AccessRoofs = ["Flat parapet", "Roof terrace", "Art Deco crown", "Penthouse"];

export function ConstructBuilding(Library, Building)
{
  const Specification = { ...Building.Specification };
  const Preset = Presets[Building.Preset] || {};
  const Random = new Stream(Specification.Seed, "building");
  Specification.PictureSill = Random.Pick([0.1, 0.45, 0.7, 0.9]);
  const Acc = new Accumulator(Library, Building.Key);
  const Surf = ResolveSurfaces(Specification, Random.Fork("surfaces"));
  const Job = {
    Acc, Surf, Spec: Specification, T: Thickness, Interior: Specification.Interior, Depth: Specification.Depth,
    Sign: (Part, Placement, Text, Look, X, Y, Z, Width, Height, Glowing = false) =>
    {
      const { Texture, Aspect } = PaintSign(Text, Look);
      const Wide = Math.min(Width, Height * Aspect), Tall = Wide / Aspect;
      const Clear = Look.Ground === "transparent";
      const Surface = new THREE.MeshStandardMaterial({ map: Texture, transparent: Clear, alphaTest: Clear ? 0.3 : 0, roughness: 0.6 });
      Surface.userData.Transient = true;
      if (Glowing)
      {
        Surface.emissive = new THREE.Color("#ffffff");
        Surface.emissiveMap = Texture;
        Surface.userData.Glow = 1.2;
        Library.Glowing.push(Surface);
      }
      Surface.clippingPlanes = Library.Clipping;
      const Board = new THREE.Mesh(new THREE.PlaneGeometry(Wide, Tall), Surface);
      Board.applyMatrix4(Within(Placement, X, Y, Z));
      Acc.Extra(Part, Board);
    },
  };

  const Party = { Left: !!Building.PartyLeft, Right: !!Building.PartyRight };
  const Width = Building.Width, Depth = Specification.Depth, Pier = Specification.CornerPier;
  const BaseFootprint = { X0: -Width / 2, X1: Width / 2, Z0: -Depth, Z1: 0 };
  const Residential = Specification.Ground === "Residential lobby";
  const RaiseRandom = Random.Fork("raise");
  const RaiseByPreset = { Townhouse: RaiseRandom.Range(0.6, 0.95), BrickTenement: RaiseRandom.Range(0.45, 0.75), ParisianApartment: 0.15, MediterraneanApartment: RaiseRandom.Range(0.15, 0.45) };
  const Raise = !Residential ? 0 : RaiseByPreset[Building.Preset] ?? RaiseRandom.Pick([0, 0.15, 0.3]);
  const Offices = Specification.Category === "Offices";
  const HouseFabric = Random.Pick(HouseFabrics);
  const BuildingRow = Acc.Describe("", Preset.Label || Building.Preset, `No. ${Building.Number} · ${Building.Street}`, Offices ? "Office" : Specification.Category === "Shops" ? "Shop" : "House");

  // ---------------------------------------------------------------- levels and footprints
  const Levels = [{ Index: 0, Y: 0, Height: Specification.GroundHeight, Footprint: BaseFootprint, Role: "Ground", Bays: Specification.Bays }];
  const Steps = Specification.Setbacks === "Two steps" ? [Math.round(Specification.Levels * 0.55), Math.round(Specification.Levels * 0.8)]
    : Specification.Setbacks === "One step" ? [Math.max(2, Math.round(Specification.Levels * 0.68))] : [];
  let Footprint = { ...BaseFootprint }, BaysWide = Specification.Bays, Y = Specification.GroundHeight;
  for (let Index = 1; Index <= Specification.Levels; Index++)
  {
    if (Steps.includes(Index) && BaysWide >= 4 && Footprint.Z1 - Footprint.Z0 > 14)
    {
      BaysWide -= 2;
      Footprint = { X0: Footprint.X0 + Specification.BayWidth, X1: Footprint.X1 - Specification.BayWidth, Z0: Footprint.Z0 + 1.6, Z1: Footprint.Z1 - 2.4 };
    }
    Levels.push({ Index, Y, Height: Specification.LevelHeight, Footprint, Role: "Typical", Bays: BaysWide });
    Y += Specification.LevelHeight;
  }
  const TopTypical = Levels[Levels.length - 1];
  if (Specification.Roof === "Mansard") Levels.push({ Index: Levels.length, Y, Height: 3.3, Footprint, Role: "Attic", Bays: BaysWide });
  if (Specification.Roof === "Penthouse" && Footprint.Z1 - Footprint.Z0 > 9 && Footprint.X1 - Footprint.X0 > 7)
  {
    const Penthouse = { X0: Footprint.X0 + 1.2, X1: Footprint.X1 - 1.2, Z0: Footprint.Z0, Z1: Footprint.Z1 - 3.2 };
    Levels.push({ Index: Levels.length, Y, Height: 3.2, Footprint: Penthouse, Role: "Penthouse", Bays: Math.max(1, BaysWide - 1) });
  }
  const Last = Levels[Levels.length - 1];
  const RoofY = Last.Y + Last.Height;

  // ---------------------------------------------------------------- stair shaft and lift (inside every footprint)
  const Dimensions = StairDimensions(Specification.Stair, Levels.map((Level) => Level.Height));
  const LiftWidth = Specification.Lift ? 2.1 : 0;
  const Common = Levels.reduce((All, Level) => ({ X0: Math.max(All.X0, Level.Footprint.X0), X1: Math.min(All.X1, Level.Footprint.X1), Z0: Math.max(All.Z0, Level.Footprint.Z0), Z1: Math.min(All.Z1, Level.Footprint.Z1) }), { ...BaseFootprint });
  const Central = Offices || Steps.length > 0 || Last.Role === "Penthouse";
  const BlockWidth = Dimensions.Width + 0.4 + LiftWidth;
  const ShaftX0 = (Common.X0 + Common.X1) / 2 - BlockWidth / 2 + LiftWidth + 0.2;
  const EntryZ = Central ? (Common.Z0 + Common.Z1) / 2 + Dimensions.Length / 2 : Common.Z0 + Thickness + 0.25 + Dimensions.Length;
  const ShaftPlacement = Place(ShaftX0 + Dimensions.Width, 0, EntryZ, Math.PI);
  const Hole = { X0: ShaftX0 - 0.2 - LiftWidth, X1: ShaftX0 + Dimensions.Width + 0.2, Z0: EntryZ - Dimensions.Length - 0.2, Z1: EntryZ + 0.2 };
  const ShaftFits = Hole.Z1 < Common.Z1 - 2 && Hole.Z0 > Common.Z0 && Hole.X0 > Common.X0 + 0.4 && Hole.X1 < Common.X1 - 0.4;
  const Cut = ShaftFits ? Hole : null;

  // ---------------------------------------------------------------- shared choices
  const Readings = { Levels: Levels.length, Stair: [], Raise };
  const CarLevel = Random.Whole(0, Math.max(0, Levels.length - 1));
  const BalconyRandom = Random.Fork("balconies");
  const ColumnPicks = Specification.Bays >= 4 ? [Math.floor(Specification.Bays * 0.25), Math.ceil(Specification.Bays * 0.75) - 1] : [BalconyRandom.Whole(0, Specification.Bays - 1)];
  const FeatureCentre = Specification.Rhythm === "Feature centre";
  const EscapeBays = Specification.FireEscape && Specification.Bays >= 3 && Specification.Levels >= 2 ? (Specification.Bays >= 5 ? [1, 2] : [0, 1]) : null;
  const BayColumns = Specification.BayWindows && Specification.Facade !== "Glass curtain" && Specification.Ground !== "Office lobby"
    ? (Specification.Bays <= 3 ? [Specification.Bays - 1] : [0, Specification.Bays - 1]) : [];
  const BayLevels = Math.min(Specification.Levels, Building.Preset === "Townhouse" ? 1 : 2);
  let EntranceBay = Building.Preset === "Townhouse" ? (Random.Chance(0.5) ? 0 : Specification.Bays - 1) : Math.floor(Specification.Bays / 2);
  if (BayColumns.includes(EntranceBay)) EntranceBay = BayColumns.includes(0) && Specification.Bays > 2 ? Math.floor(Specification.Bays / 2) : 0;
  const FrontBays = LayoutBays(Width, Pier, Specification.Bays);
  const ShopPlan = Specification.Ground === "Shopfronts" ? PlanShopUnits(Specification, FrontBays, Random.Fork("shops"), Specification.Levels > 0 && Building.Preset !== "ShoppingParade") : null;
  const Name = Offices && Random.Chance(Building.Preset === "GlassTower" ? 0.8 : 0.45) ? Random.Pick(BuildingNames) : `${Building.Number} ${Building.Street.toUpperCase()}`;
  const Colonnade = Random.Chance(Building.Preset === "ArtDecoOffice" ? 0.3 : 0.45) && Specification.Facade !== "Glass curtain";
  // Corner shop: wraps onto the exposed side nearest the street.
  const CornerSide = Specification.Corner && ShopPlan ? (!Party.Right ? "Right" : !Party.Left ? "Left" : null) : null;

  for (const Level of Levels)
  {
    const Id = "L" + Level.Index;
    const Label = Level.Role === "Ground" ? "Ground level" : Level.Role === "Attic" ? "Attic · mansard" : Level.Role === "Penthouse" ? "Penthouse" : "Level " + Level.Index;
    const LevelEdit = Specification.LevelEdits[Level.Index] || {};
    const Style = LevelEdit.Window || Specification.Window;
    const BalconyStyle = LevelEdit.Balcony || Specification.Balcony;
    const Railing = LevelEdit.Railing || Specification.Railing;
    Acc.Describe(Id, Label, `+${Level.Y.toFixed(2)} m · ${Level.Height.toFixed(2)} m`, "Level");
    const FacadePart = Acc.Describe(Id + "/Facade", "Facade", Level.Role === "Ground" ? Specification.Plinth : Style, "Facade");
    const InteriorPart = Acc.Describe(Id + "/Interior", Offices && Level.Role === "Typical" ? "Slab · open-plan floor" : "Slab · rooms", "", "Interior");
    const BalconyPart = Building.Key + "/" + Id + "/Balconies";
    const LevelRandom = new Stream(Specification.Seed, "level" + Level.Index);
    const LevelParty = { Left: Party.Left && Level.Footprint.X0 <= BaseFootprint.X0 + 0.01, Right: Party.Right && Level.Footprint.X1 >= BaseFootprint.X1 - 0.01 };
    const Faces = FootprintFaces(Level.Footprint, Level.Y, LevelParty);
    let BalconyCount = 0, LevelBalconyStyle = BalconyStyle;
    const Ground = Level.Role === "Ground", Typical = Level.Role === "Typical", Penthouse = Level.Role === "Penthouse";

    if (Level.Role === "Attic")
    {
      const Bays = Faces.filter((Face) => Face.Name === "Front" || Face.Name === "Back").map((Face) => [Face.Name, Face.Placement, LayoutBays(Face.Length, Pier, Level.Bays)]);
      ConstructMansard(Job, FacadePart, Level.Footprint, Level.Y, Level.Height, Specification, LevelParty, Bays, LevelRandom);
    }
    else
    {
      for (const Face of Faces)
      {
        const Side = Face.Name === "Left" || Face.Name === "Right";
        const Front = Face.Name === "Front";
        const Curtain = Specification.Facade === "Glass curtain" && !Ground || Penthouse;
        const U0 = Side && !Curtain ? Thickness : 0, U1 = Side && !Curtain ? Face.Length - Thickness : Face.Length;
        const WallSurface = Face.Party ? Surf.Party : Ground ? Surf.Plinth : Surf.Wall;
        if (Face.Party)
        {
          ConstructWall(Acc, FacadePart, WallSurface, Face.Placement, U0, U1, Level.Height, [], Thickness);
          continue;
        }
        const SidePier = Side ? Math.max(Pier, 0.8) : Pier;
        const Count = Front || Face.Name === "Back" ? Level.Bays : Math.max(1, Math.round((Face.Length - 2 * SidePier) / Specification.BayWidth));
        const Bays = LayoutBays(Face.Length, SidePier, Count);
        const Openings = [], Infill = [];
        const FaceRandom = LevelRandom.Fork(Face.Name);
        const Room = (Opening) => ({
          Room: true, Lit: FaceRandom.Chance(Specification.LitRooms), RoomColour: FaceRandom.Pick(RoomColours), HouseFabric,
          Ceiling: Level.Height - 0.32, Floor: Ground ? Raise + 0.02 : 0.02,
          FloorSurface: Offices ? "Matte:#5d6168" : Ground ? "Terrazzo:#d9d3c7" : "Floorboards:" + FaceRandom.Pick(["#9a7350", "#b08a62", "#7a5a3c"]),
          ...Opening,
        });
        const Finish = () =>
        {
          ConstructWall(Acc, FacadePart, WallSurface, Face.Placement, U0, U1, Level.Height, Openings, Thickness);
          for (const Build of Infill) Build();
          if (Ground) BaseCourse(Job, FacadePart, Face, Level, Raise, Openings, U0, U1);
          if (Typical || Ground) Dressings(Job, FacadePart, Face, Level, Openings, Bays, Specification);
        };

        // ---------------------------------------------------- special ground fronts
        if (Ground && Front && Specification.Ground === "Office lobby")
        {
          ConstructOfficeLobby(Job, Acc.Describe(Id + "/Entrance", "Lobby", (Colonnade ? "Colonnade · " : "") + Specification.Door + " door", "Door"), Face.Placement, Bays, Level.Height, Face.Length, Specification, FaceRandom, Name, Colonnade);
          for (const [A, B] of [[0, Bays[0].U0], [Face.Length - Bays[0].U0, Face.Length]]) Acc.Span(FacadePart, Surf.Plinth, Face.Placement, A, 0, -Thickness, B, Level.Height, 0.02);
          continue;
        }
        if (Ground && Front && ShopPlan)
        {
          const ShopPart = Acc.Describe(Id + "/Shops", "Shopfronts", ShopPlan.Units.map((Unit) => Unit.Name).join(" · "), "Shop");
          for (const Unit of ShopPlan.Units)
          {
            Unit.Lit = FaceRandom.Chance(0.85);
            Openings.push({ U0: Unit.U0, U1: Unit.U1, Y0: 0, Y1: Level.Height - 0.95 });
            Infill.push(() => ConstructShopfront(Job, ShopPart, Face.Placement, Unit, Level.Height, true));
          }
          if (ShopPlan.DoorBay >= 0)
          {
            const Bay = Bays[ShopPlan.DoorBay], Middle = (Bay.U0 + Bay.U1) / 2;
            const DoorStyle = { Revolving: "Panelled", "Double glass": "Half-glazed", "Arched double": "Panelled" }[Specification.Door] || Specification.Door;
            const Opening = { U0: Middle - 0.55, U1: Middle + 0.55, Y0: 0, Y1: Math.min(Level.Height - 0.5, 2.9), Style: DoorStyle, Colour: Specification.DoorColour, Random: FaceRandom.Fork("door"), Number: Building.Number, Room: false };
            Openings.push(Opening);
            Infill.push(() => ConstructDoor(Job, Acc.Describe(Id + "/Entrance", "Entrance", "Door to the flats above", "Door"), Face.Placement, Opening));
          }
          Finish();
          continue;
        }
        if (Ground && Front && Specification.Ground === "Loft arches")
        {
          const Part = Acc.Describe(Id + "/Entrance", "Arches", "Roller doors · steel windows", "Door");
          Bays.forEach((Bay, At) =>
          {
            const Half = Math.min(Bay.Width / 2 - 0.35, 1.6), Middle = (Bay.U0 + Bay.U1) / 2;
            const Use = At === EntranceBay ? "Door" : FaceRandom.Chance(0.35) ? "Roller" : "Window";
            const Opening = Room({
              U0: Middle - Half, U1: Middle + Half, Y0: Use === "Window" ? 0.6 : 0, Y1: Level.Height - 0.45, Arch: { Rise: Specification.Window === "Arched" ? Half : Half * 0.35 },
              Bay: At, Surround: Specification.Surround, Glazing: "Small panes", Random: FaceRandom.Fork("arch" + At),
            });
            Openings.push(Opening);
            Infill.push(() => ConstructLoftBay(Job, Part, Face.Placement, Opening, Use, Specification, Opening.Random));
          });
          Finish();
          continue;
        }
        if (Ground && CornerSide === Face.Name)
        {
          const Near = Face.Name === "Right" ? Bays.slice(0, Math.min(2, Bays.length)) : Bays.slice(-Math.min(2, Bays.length));
          const Template = Face.Name === "Right" ? ShopPlan.Units[ShopPlan.Units.length - 1] : ShopPlan.Units[0];
          const Unit = { ...Template, U0: Near[0].U0, U1: Near[Near.length - 1].U1, Blade: false, DoorSide: "Centre", Lit: true, Random: FaceRandom.Fork("corner") };
          Openings.push({ U0: Unit.U0, U1: Unit.U1, Y0: 0, Y1: Level.Height - 0.95 });
          Infill.push(() => ConstructShopfront(Job, Acc.Describe(Id + "/Shops", "Shopfronts", "", "Shop"), Face.Placement, Unit, Level.Height, false));
          Bays.splice(0, Bays.length, ...Bays.filter((Bay) => !Near.includes(Bay)));
        }

        // ---------------------------------------------------- whole-face glazing
        if (Curtain || Ground && Specification.Facade === "Glass curtain")
        {
          const Opening = { U0: 0, U1: Face.Length, Y0: 0, Y1: Level.Height, Style: "Curtain wall", Random: FaceRandom, Fins: Specification.Pilasters && !Penthouse, Room: false };
          Openings.push(Opening);
          Infill.push(() => ConstructWindow(Job, FacadePart, Face.Placement, Opening));
          // Offices behind the glass: a ceiling band and a back wall per bay, lit in clusters after dark.
          if (!Ground)
          {
            const Working = LevelRandom.Chance(Math.min(0.95, Specification.LitRooms + 0.25));
            const Cells = Math.max(1, Math.round(Face.Length / 3));
            for (let Cell = 0; Cell < Cells; Cell++)
            {
              const A = (Face.Length * Cell) / Cells + 0.05, B = (Face.Length * (Cell + 1)) / Cells - 0.05;
              const Lit = Working && FaceRandom.Chance(0.78);
              const Tone = Lit ? "RoomLit:" + FaceRandom.Pick(["#f3ead6", "#e9eef2", "#f1e4c8"]) : "Room:" + FaceRandom.Pick(["#2c2f33", "#3a3d42", "#24272b"]);
              Acc.Span(InteriorPart, Tone, Face.Placement, A, Level.Height - 0.62, -1.6, B, Level.Height - 0.32, -0.6);
              Acc.Span(InteriorPart, Tone, Face.Placement, A, 0.02, -3.2, B, Level.Height - 0.32, -3.15);
              if (Lit) Acc.Span(InteriorPart, "Lamp", Face.Placement, A + 0.4, Level.Height - 0.64, -1.3, B - 0.4, Level.Height - 0.62, -0.9);
            }
          }
          Finish();
          continue;
        }
        if (Style === "Ribbon" && !Ground && Bays.length)
        {
          const Shape = WindowShape("Ribbon", 1, Level.Height, Specification);
          const Opening = Room({ U0: Bays[0].U0 + 0.2, U1: Bays[Bays.length - 1].U1 - 0.2, Y0: Shape.Sill, Y1: Shape.Head, Style: "Ribbon", Random: FaceRandom, Surround: "None", Glazing: "Single pane" });
          Openings.push(Opening);
          Infill.push(() => ConstructWindow(Job, FacadePart, Face.Placement, Opening));
          Finish();
          continue;
        }

        // ---------------------------------------------------- bay by bay
        const Kind = Ground && ["Ribbon", "Curtain wall"].includes(Style) ? "Picture" : Style;
        const Noble = Typical && Level.Index === 1 && Specification.Levels >= 3;
        const AtticStorey = Typical && Level === TopTypical && Specification.Levels >= 4 && ["Flat parapet", "Roof terrace"].includes(Specification.Roof) && ["Sash", "Casement", "Arched"].includes(Kind);
        if (Specification.BalconyPattern === "Noble levels" && Typical && BalconyStyle !== "None") LevelBalconyStyle = Level.Index === 2 || (Level === TopTypical && Specification.Levels >= 4) ? "Continuous" : BalconyStyle;
        const Balconied = (Front || Face.Name === "Back") && Typical && BalconyStyle !== "None"
          ? (Specification.BalconyPattern === "Stacked columns" ? Bays.map((Bay) => ColumnPicks.includes(Bay.Index)) : BalconyBays(Specification.BalconyPattern, Count, Level.Index))
          : [];
        Bays.forEach((Bay) =>
        {
          const At = Bay.Index;
          const Middle = (Bay.U0 + Bay.U1) / 2;
          const BayRandom = FaceRandom.Fork("bay" + At);
          if (Ground && Front && Residential && At === EntranceBay)
          {
            const DoorStyle = Specification.Door === "Revolving" ? "Double glass" : Specification.Door;
            const Wide = DoorStyle === "Arched double" || DoorStyle === "Double glass" ? Math.min(Bay.Width - 0.5, 1.8) : DoorStyle === "Half-glazed" ? Math.min(Bay.Width - 0.5, 1.6) : 1.1;
            const Top = Math.min(Level.Height - 0.45, Raise + (DoorStyle === "Arched double" ? 2.35 + Wide / 2 : 3.0));
            const Opening = { U0: Middle - Wide / 2, U1: Middle + Wide / 2, Y0: Raise, Y1: Top, Arch: DoorStyle === "Arched double" ? { Rise: Wide / 2 } : null, Style: DoorStyle, Colour: Specification.DoorColour, Random: BayRandom, Room: false };
            Openings.push(Opening);
            Infill.push(() => ConstructEntrance(Job, Acc.Describe(Id + "/Entrance", "Entrance", DoorStyle + " door · No. " + Building.Number, "Door"), Face.Placement, Opening, Raise, Specification, BayRandom, Building.Number));
            return;
          }
          if (Ground && Face.Name === "Back" && At === Bays[Bays.length - 1].Index)
          {
            const Opening = { U0: Middle - 0.5, U1: Middle + 0.5, Y0: 0, Y1: 2.3, Style: "Steel", Colour: "#5d6064", Random: BayRandom, Room: false };
            Openings.push(Opening);
            Infill.push(() => ConstructDoor(Job, FacadePart, Face.Placement, Opening));
            return;
          }
          const Projecting = Front && BayColumns.includes(At) && Level.Index <= BayLevels && (Ground || Typical);
          let Window = Kind;
          const Shape = WindowShape(Window, Bay.Width, Level.Height, Specification);
          let Wide = Shape.Width, Sill = Shape.Sill, Head = Shape.Head, Shift = 0;
          if (Ground) { Sill = Math.max(Sill, Raise + 0.75); Head = Math.max(Head, Math.min(Level.Height - 0.5, Sill + 1.7)); }
          if (Specification.Rhythm === "Paired" && Count > 1 && !(Count % 2 && At === Count - 1)) Shift = (At % 2 ? -1 : 1) * (Bay.Width - Wide) * 0.28;
          const Feature = FeatureCentre && Front && Math.abs(At - (Count - 1) / 2) < 0.6;
          if (Feature) Wide = Math.min(Bay.Width - 0.5, Wide * 1.35);
          if (Specification.Rhythm === "Staggered" && !Ground)
          {
            Wide = Math.min(Bay.Width - 0.45, Wide * BayRandom.Pick([0.7, 1, 1, 1.35]));
            Shift = BayRandom.Range(-1, 1) * (Bay.Width - Wide) * 0.4;
          }
          if (AtticStorey) Head -= 0.45;
          const Balcony = Balconied[Bays.indexOf(Bay)] && !(EscapeBays && Front && EscapeBays.includes(At)) && !Projecting;
          if (Balcony)
          {
            Sill = 0.06;
            Shift = 0;
            Window = Traditional(Window) ? "French" : "Picture";
            if (LevelBalconyStyle === "Juliet") Wide = Math.max(Wide, Math.min(1.3, Bay.Width * 0.45));
            else Wide = Math.max(Wide, Math.min(Bay.Width - 0.6, 1.6));
          }
          let Arch = null;
          if (Window === "Arched") Arch = { Rise: Noble || Ground || Level.Index <= 1 ? Wide / 2 : Wide * 0.18 };
          if (Window === "Industrial") Arch = { Rise: Wide * 0.12 };
          if (Projecting) { Wide = Bay.Width - 0.3; Window = Window === "French" ? "Sash" : Window; Arch = null; Shift = 0; }
          let Surround = Specification.Surround;
          if ((Noble || Feature) && !Balcony) Surround = Upgrade(Surround);
          if (AtticStorey && Surround !== "None") Surround = "Sill only";
          if (Ground && Specification.Plinth === "Rusticated stone" && Surround !== "None") Surround = "Keystone";
          const Opening = Room({
            U0: Middle + Shift - Wide / 2, U1: Middle + Shift + Wide / 2, Y0: Sill, Y1: Head, Style: Window, Arch, Bay: At, Feature,
            Glazing: Specification.Glazing, Surround, Shutters: Balcony && LevelBalconyStyle !== "Juliet" ? "None" : Specification.Shutters, Gap: Bay.Width - Wide, VentSide: At % 2 === 0,
            Random: BayRandom, Props: Specification.FacadeProps && !Ground && !Balcony && !Offices, Ground,
          });
          if (Projecting)
          {
            Openings.push({ ...Opening, U0: Bay.U0 + 0.15, U1: Bay.U1 - 0.15, Y0: Ground ? Raise + 0.62 : 0.62, Y1: Head, Arch: null });
            Infill.push(() => ConstructBayWindow(Job, Acc.Describe(Id + "/Bays", "Bay windows", "Canted bays", "Facade"), Face.Placement, Opening, Bay, Level, Level.Index === BayLevels));
            return;
          }
          Openings.push(Opening);
          Infill.push(() => ConstructWindow(Job, FacadePart, Face.Placement, Opening));
          if (!Balcony) return;
          const Continuous = LevelBalconyStyle === "Continuous";
          const Index = Bays.indexOf(Bay);
          if (Continuous && Index > 0) return;
          const Paired = Specification.BalconyPattern === "Pairs" && Balconied[Index + 1] && Math.floor(Index / 2) === Math.floor((Index + 1) / 2);
          if (Specification.BalconyPattern === "Pairs" && Index % 2 === 1 && Balconied[Index - 1]) return;
          const Recessed = LevelBalconyStyle === "Loggia" || LevelBalconyStyle === "Cantilever";
          const B0 = Continuous ? Bays[0].U0 - Pier * 0.5 : LevelBalconyStyle === "Juliet" ? Opening.U0 : Recessed ? Bay.U0 + 0.25 : Opening.U0 - 0.35;
          const B1 = Continuous ? Bays[Bays.length - 1].U1 + Pier * 0.5 : Paired ? Bays[Index + 1].U1 - 0.25 : LevelBalconyStyle === "Juliet" ? Opening.U1 : Recessed ? Bay.U1 - 0.25 : Opening.U1 + 0.35;
          BalconyCount++;
          Infill.push(() => ConstructBalcony(Job, BalconyPart, Face.Placement, {
            U0: Math.max(0.05, B0), U1: Math.min(Face.Length - 0.05, B1), Style: LevelBalconyStyle, Railing, Depth: Specification.BalconyDepth, LevelHeight: Level.Height,
            Props: Specification.FacadeProps, Random: BayRandom.Fork("balcony"), Deck: Specification.Facade === "Timber cladding" || Railing === "Glass" ? "Timber:#9c7a55" : undefined,
          }));
        });
        Finish();
      }
    }
    if (BalconyCount) Acc.Describe(Id + "/Balconies", "Balconies", `${BalconyCount} · ${LevelBalconyStyle} · ${Railing}`, "Balcony");

    // ---------------------------------------------------- slab, terraces, open-plan floors
    if (Ground)
    {
      for (const Piece of SubtractRect(Inner(Level.Footprint), Cut)) Acc.Span(InteriorPart, Offices ? "Granite:#d0ccc4" : "Terrazzo:#cfc8bb", Origin, Piece.X0, -0.3, Piece.Z0, Piece.X1, Raise, Piece.Z1);
    }
    else
    {
      const Below = Levels[Level.Index - 1].Footprint;
      const Terraced = Below.X0 !== Level.Footprint.X0 || Below.Z1 !== Level.Footprint.Z1 || Below.Z0 !== Level.Footprint.Z0;
      const FloorFinish = Offices ? "Matte:#5d6168" : "Floorboards:#9a7350";
      if (Terraced)
      {
        Slab(Acc, InteriorPart, Below, Cut, Level.Y, "Paving:#b7b1a6");
        for (const Piece of SubtractRect(Inner(Level.Footprint), Cut)) Acc.Span(InteriorPart, FloorFinish, Origin, Piece.X0, Level.Y, Piece.Z0, Piece.X1, Level.Y + 0.02, Piece.Z1);
        Terrace(Job, Acc.Describe(Id + "/Terrace", "Setback terrace", "Parapet on the roof below", "Terrace"), Below, Level.Footprint, Level.Y, LevelParty);
      }
      else Slab(Acc, InteriorPart, Inner(Level.Footprint), Cut, Level.Y, FloorFinish);
    }
    if (Offices && Typical && Specification.Interior) OpenPlan(Job, InteriorPart, Inner(Level.Footprint), Cut, Level, LevelRandom.Fork("desks"), LevelRandom.Chance(Math.min(1, Specification.LitRooms + 0.2)));
  }

  // ---------------------------------------------------------------- stairs and lift
  const RoofAccess = AccessRoofs.includes(Specification.Roof);
  if (ShaftFits)
  {
    const StairLevels = Levels.map((Level, At) => ({
      Y: At === 0 ? Raise : Level.Y, Part: Acc.Describe("L" + Level.Index + "/Stair", "Stair", "", "Stair"),
      Height: Level === Last && !RoofAccess ? Math.max(2.3, Level.Height - (Level.Role === "Attic" ? 0.9 : 0.35)) : undefined,
    }));
    if (RoofAccess) StairLevels.push({ Y: RoofY, Part: Acc.Describe("Roof/Bulkhead", "Stair bulkhead", "Door onto the roof", "Stair") });
    Readings.Stair = ConstructStairShaft(Job, ShaftPlacement, Dimensions, StairLevels);
    if (Specification.Lift) ConstructLift(Job, Within(ShaftPlacement, Dimensions.Width + 0.2, 0, 0), StairLevels, Math.min(CarLevel, StairLevels.length - 1));
    for (const Reading of Readings.Stair)
    {
      const Row = Acc.Rows.find((Entry) => Entry.Id === `${Building.Key}/L${Levels[Reading.Level] ? Levels[Reading.Level].Index : Reading.Level}/Stair`);
      if (Row) Row.Note = `${Reading.Risers} risers × ${Math.round(Reading.Riser * 1000)} mm · ${Math.round(Reading.Pitch)}° · ${Specification.Stair}`;
    }
  }
  Readings.Shaft = ShaftFits ? { Width: Dimensions.Width, Length: Dimensions.Length, Style: Dimensions.Style, Lift: !!Specification.Lift } : null;

  // ---------------------------------------------------------------- roof
  Acc.Describe("Roof", "Roof", Specification.Roof, "Roof");
  const RoofPart = Acc.Describe("Roof/Structure", "Roof structure", Specification.Roof + (Specification.Cornice !== "None" ? " · " + Specification.Cornice + " cornice" : ""), "Roof");
  const PlantNote = [Specification.RoofPlant && "Plant", Specification.WaterTank && "Water tank", Specification.Solar && "Solar", Specification.Chimneys && "Chimneys"].filter(Boolean).join(" · ") || "None";
  const PlantPart = Acc.Describe("Roof/Plant", "Roof plant", PlantNote, "Plant");
  const Avoid = ShaftFits ? [{ ...Hole }] : [];
  const TopParty = { Left: Party.Left && TopTypical.Footprint.X0 <= BaseFootprint.X0 + 0.01, Right: Party.Right && TopTypical.Footprint.X1 >= BaseFootprint.X1 - 0.01 };
  const LastParty = { Left: Party.Left && Last.Footprint.X0 <= BaseFootprint.X0 + 0.01, Right: Party.Right && Last.Footprint.X1 >= BaseFootprint.X1 - 0.01 };
  const RoofRandom = Random.Fork("roof");
  const TopFaces = FootprintFaces(TopTypical.Footprint, 0, TopParty).filter((Face) => !Face.Party);
  const CorniceY = TopTypical.Y + TopTypical.Height;
  const Cornices = (Style) => { if (Style !== "None") for (const Face of TopFaces) ConstructCornice(Job, RoofPart, Face.Placement, Face.Length, Style, CorniceY); };
  let Summit = RoofY;
  switch (Specification.Roof)
  {
    case "Mansard":
      Cornices(Specification.Cornice === "None" ? "Band" : Specification.Cornice);
      Summit = RoofY + (Specification.Chimneys ? 1.8 : 0.2);
      break;
    case "Gable":
    {
      Cornices(["Classical", "Bracketed"].includes(Specification.Cornice) ? "Band" : Specification.Cornice);
      Summit = RoofY + ConstructGable(Job, RoofPart, Last.Footprint, RoofY, Specification, LastParty, RoofRandom) + 1.6;
      break;
    }
    case "Art Deco crown":
      Cornices("Band");
      ConstructFlatRoof(Job, RoofPart, PlantPart, Last.Footprint, RoofY, { ...Specification, RoofPlant: false, Solar: false }, LastParty, RoofRandom, Avoid, false);
      Summit = ConstructCrown(Job, RoofPart, { ...Last.Footprint }, RoofY + Specification.ParapetHeight, Specification, RoofRandom) + 11;
      break;
    case "Penthouse":
      if (Last.Role === "Penthouse")
      {
        Cornices("Metal coping");
        ConstructFlatRoof(Job, RoofPart, PlantPart, TopTypical.Footprint, CorniceY, { ...Specification, RoofPlant: false, Solar: false, WaterTank: false, Chimneys: false }, TopParty, RoofRandom, [{ ...Last.Footprint }], "Penthouse");
        const F = Last.Footprint;
        Acc.Span(RoofPart, "Stucco:#ecebe6", Origin, F.X0 - 0.6, RoofY - 0.3, F.Z0 + 0.01, F.X1 + 0.6, RoofY, F.Z1 + 1.2);
        Acc.Span(RoofPart, "Metal:#2c2e31", Origin, F.X0 - 0.62, RoofY, F.Z0, F.X1 + 0.62, RoofY + 0.12, F.Z1 + 1.22);
        ConstructFlatRoof(Job, PlantPart, PlantPart, F, RoofY + 0.12, { ...Specification, ParapetHeight: 0.2, Chimneys: false }, LastParty, RoofRandom, Avoid, false);
        Summit = RoofY + 3;
        break;
      }
      Cornices(Specification.Cornice);
      ConstructFlatRoof(Job, RoofPart, PlantPart, Last.Footprint, RoofY, Specification, LastParty, RoofRandom, Avoid, "Roof terrace");
      Summit = RoofY + 3;
      break;
    default:
      Cornices(Specification.Cornice);
      ConstructFlatRoof(Job, RoofPart, PlantPart, Last.Footprint, RoofY, Specification, LastParty, RoofRandom, Avoid, Specification.Roof === "Roof terrace" ? "Roof terrace" : false);
      Summit = RoofY + Specification.ParapetHeight + (Specification.WaterTank ? 7 : 2.5);
  }
  // Downpipes at the outer corners of the front.
  if (Specification.Downpipes && Pier >= 0.35 && Specification.Facade !== "Glass curtain")
  {
    for (const X of [BaseFootprint.X0 + 0.22, BaseFootprint.X1 - 0.22])
    {
      Acc.Shape(RoofPart, "Metal:#2a2c2e", new THREE.CylinderGeometry(0.05, 0.05, CorniceY - 0.2, 8), Within(Origin, X, (CorniceY - 0.2) / 2, 0.1));
      Acc.Span(RoofPart, "Metal:#2a2c2e", Origin, X - 0.13, CorniceY - 0.75, 0.0, X + 0.13, CorniceY - 0.45, 0.24);
      Acc.Span(RoofPart, "Metal:#2a2c2e", Origin, X - 0.07, 0, 0.05, X + 0.07, 0.12, 0.3);
    }
  }
  if (EscapeBays)
  {
    const Part = Acc.Describe("Escape", "Fire escape", `${Specification.Levels} platforms · drop ladder`, "Escape");
    ConstructFireEscape(Job, Part, Place(BaseFootprint.X0, 0, 0, 0), FrontBays[EscapeBays[0]].U0 + 0.1, FrontBays[EscapeBays[1]].U1 - 0.1, Levels.filter((Level) => Level.Role === "Typical"));
  }

  const Built = Acc.Construct();
  return {
    Key: Building.Key, Row: BuildingRow, Groups: Built.Groups, Triangles: Built.Triangles, Rows: Acc.Rows, Counts: Acc.Counts, Readings,
    Height: RoofY, Summit, Width, Depth, Specification, Levels: Levels.map((Level) => ({ Index: Level.Index, Y: Level.Y, Height: Level.Height, Role: Level.Role })),
  };
}

function Traditional(Window)
{
  return ["Sash", "Casement", "Arched", "Industrial"].includes(Window);
}

// ---------------------------------------------------------------------------------------------------- dressings

function BaseCourse(Job, Part, Face, Level, Raise, Openings, U0, U1)
{
  const { Acc, Surf, Spec } = Job;
  if (Spec.Facade === "Glass curtain") return;
  const Top = Raise + 0.35;
  const Cuts = Openings.filter((Opening) => Opening.Y0 < Top).sort((A, B) => A.U0 - B.U0);
  let Cursor = U0;
  for (const Opening of Cuts)
  {
    if (Opening.U0 > Cursor) Acc.Span(Part, Surf.BaseCourse, Face.Placement, Cursor, 0, -0.01, Opening.U0, Top, 0.035);
    Cursor = Math.max(Cursor, Opening.U1);
  }
  if (Cursor < U1) Acc.Span(Part, Surf.BaseCourse, Face.Placement, Cursor, 0, -0.01, U1, Top, 0.035);
}

function Dressings(Job, Part, Face, Level, Openings, Bays, Specification)
{
  const { Acc, Surf } = Job;
  const Height = Level.Height;
  // String course over the ground level.
  if (Level.Role === "Ground" && Specification.StringCourse && Specification.Facade !== "Glass curtain") Acc.Span(Part, Surf.Trim, Face.Placement, -0.04, Height - 0.26, -0.01, Face.Length + 0.04, Height - 0.02, 0.07);
  // Pilasters or fins on the bay lines, where they clear the openings.
  if (Specification.Pilasters && Level.Role === "Typical")
  {
    const Fins = ["Glass curtain", "Metal panel"].includes(Specification.Facade) || ["Ribbon", "Curtain wall"].includes(Specification.Window);
    const Half = Fins ? 0.05 : 0.18, Out = Fins ? 0.45 : 0.1;
    for (let At = 1; At < Bays.length; At++)
    {
      const X = Bays[At].U0;
      const Clear = Fins || !Openings.some((Opening) => Opening.U0 < X + Half + 0.04 && Opening.U1 > X - Half - 0.04);
      if (Clear) Acc.Span(Part, Fins ? Surf.Metal : Surf.Trim, Face.Placement, X - Half, 0, -0.01, X + Half, Height, Out);
    }
  }
  // Quoins at the street corners.
  if (Specification.Quoins && ["Brick", "Stucco"].includes(Specification.Facade) && Level.Role === "Typical")
  {
    const Corners = Face.Name === "Front" ? [0, Face.Length] : Face.Name === "Right" ? [0] : Face.Name === "Left" ? [Face.Length] : [];
    for (const Corner of Corners)
    {
      for (let Course = 0; Course * 0.32 < Height - 0.05; Course++)
      {
        const Long = (Course + Math.round(Level.Y / 0.32)) % 2 ? 0.58 : 0.34;
        const Y0 = Course * 0.32 + 0.02, Y1 = Math.min(Height, Course * 0.32 + 0.3);
        const X0 = Corner === 0 ? 0 : Corner - Long, X1 = Corner === 0 ? Long : Corner;
        Acc.Span(Part, Surf.Trim, Face.Placement, X0, Y0, -0.01, X1, Y1, 0.03);
      }
    }
  }
}

function ConstructBayWindow(Job, Part, Placement, Opening, Bay, Level, Top)
{
  const { Acc, Surf } = Job;
  const Out = 0.62, U0 = Bay.U0 + 0.15, U1 = Bay.U1 - 0.15;
  const Base = Opening.Ground ? Opening.Y0 - 0.1 : 0.02;
  const Sill = Math.max(Base + 0.6, Opening.Y0), Head = Opening.Y1, Height = Level.Height;
  const Wall = Surf.Wall;
  Acc.Span(Part, Wall, Placement, U0, 0, 0, U1, Sill, Out);
  Acc.Span(Part, Wall, Placement, U0, Head, 0, U1, Height, Out);
  Acc.Span(Part, Wall, Placement, U0, Sill, Out - 0.16, U0 + 0.16, Head, Out);
  Acc.Span(Part, Wall, Placement, U1 - 0.16, Sill, Out - 0.16, U1, Head, Out);
  Acc.Span(Part, Wall, Placement, U0, Sill, 0, U0 + 0.16, Head, Out - 0.16);
  Acc.Span(Part, Wall, Placement, U1 - 0.16, Sill, 0, U1, Head, Out - 0.16);
  const Front = Within(Placement, 0, 0, Out);
  ConstructWindow(Job, Part, Front, { ...Opening, U0: U0 + 0.16, U1: U1 - 0.16, Y0: Sill, Y1: Head, Surround: "Sill only", Room: false, Shutters: "None", Props: false });
  const Left = Within(Placement, U0, 0, 0, -Math.PI / 2), Right = Within(Placement, U1, 0, Out, Math.PI / 2);
  ConstructWindow(Job, Part, Left, { ...Opening, U0: 0.02, U1: Out - 0.16, Y0: Sill, Y1: Head, Arch: null, Surround: "None", Room: false, Shutters: "None", Props: false, Glazing: "Single pane" });
  ConstructWindow(Job, Part, Right, { ...Opening, U0: 0.02, U1: Out - 0.16, Y0: Sill, Y1: Head, Arch: null, Surround: "None", Room: false, Shutters: "None", Props: false, Glazing: "Single pane" });
  Acc.Span(Part, Surf.Trim, Placement, U0 - 0.06, Head, 0, U1 + 0.06, Head + 0.12, Out + 0.08);
  if (Top) Acc.Span(Part, "Metal:#5a5f66", Placement, U0 - 0.08, Height - 0.05, 0, U1 + 0.08, Height + 0.18, Out + 0.12);
  if (Job.Interior) ConstructRoom(Job, Part, Placement, { ...Opening, U0: U0 + 0.16, U1: U1 - 0.16, Floor: Base + 0.02 });
}

function Terrace(Job, Part, Below, Above, Y, LevelParty)
{
  const { Acc, Surf } = Job;
  const Edges = [];
  if (Below.Z1 > Above.Z1 + 0.1) Edges.push([[Below.X0, Below.Z1], [Below.X1, Below.Z1]]);
  if (Below.X0 < Above.X0 - 0.1) Edges.push([[Below.X0, Below.Z0], [Below.X0, Below.Z1]]);
  if (Below.X1 > Above.X1 + 0.1) Edges.push([[Below.X1, Below.Z0], [Below.X1, Below.Z1]]);
  if (Below.Z0 < Above.Z0 - 0.1) Edges.push([[Below.X0, Below.Z0], [Below.X1, Below.Z0]]);
  for (const [[AX, AZ], [BX, BZ]] of Edges)
  {
    const Inward = AX === BX ? (AX === Below.X0 ? 0.12 : -0.12) : AZ === Below.Z1 ? -0.12 : 0.12;
    const X0 = Math.min(AX, BX) + (AX === BX ? Inward - 0.12 : 0), X1 = Math.max(AX, BX) + (AX === BX ? Inward + 0.12 : 0);
    const Z0 = Math.min(AZ, BZ) + (AZ === BZ ? Inward - 0.12 : 0), Z1 = Math.max(AZ, BZ) + (AZ === BZ ? Inward + 0.12 : 0);
    Acc.Span(Part, Surf.Parapet, Origin, X0, Y, Z0, X1, Y + 1.0, Z1);
    Acc.Span(Part, Surf.Trim, Origin, X0 - 0.04, Y + 1.0, Z0 - 0.04, X1 + 0.04, Y + 1.08, Z1 + 0.04);
  }
}

// Open-plan office floor: desk clusters along the glazed perimeter, task chairs, monitors and ceiling light panels.
function OpenPlan(Job, Part, Rect, Hole, Level, Random, Lit)
{
  const { Acc } = Job;
  const Ceiling = Level.Y + Level.Height - 0.32;
  const Panel = Lit ? "Lamp" : "Matte:#d9d9d6";
  for (let X = Rect.X0 + 1.2; X < Rect.X1 - 1.2; X += 2.4)
  {
    for (let Z = Rect.Z0 + 1.2; Z < Rect.Z1 - 1.2; Z += 2.4)
    {
      if (Hole && X > Hole.X0 - 0.5 && X < Hole.X1 + 0.5 && Z > Hole.Z0 - 0.5 && Z < Hole.Z1 + 0.5) continue;
      Acc.Span(Part, Panel, Origin, X - 0.6, Ceiling - 0.02, Z - 0.15, X + 0.6, Ceiling, Z + 0.15);
    }
  }
  const Rows = [Rect.Z1 - 2.2, Rect.Z0 + 2.2];
  for (const Z of Rows)
  {
    for (let X = Rect.X0 + 1.4; X < Rect.X1 - 1.4; X += 1.75)
    {
      if (Hole && X > Hole.X0 - 1 && X < Hole.X1 + 1 && Z > Hole.Z0 - 1.5 && Z < Hole.Z1 + 1.5) continue;
      if (Random.Chance(0.12)) continue;
      Acc.Span(Part, "Paint:#e6e4de", Origin, X - 0.78, Level.Y + 0.71, Z - 0.75, X + 0.78, Level.Y + 0.74, Z + 0.75);
      Acc.Span(Part, "Paint:#9a9da1", Origin, X - 0.74, Level.Y, Z - 0.05, X + 0.74, Level.Y + 0.71, Z + 0.05);
      for (const Side of [-1, 1])
      {
        Acc.Span(Part, "Matte:#1d1e20", Origin, X - 0.28, Level.Y + 0.76, Z + Side * 0.22 - 0.015, X + 0.28, Level.Y + 1.1, Z + Side * 0.22 + 0.015);
        if (Random.Chance(0.8)) Acc.Span(Part, "Matte:" + Random.Pick(["#2b2b30", "#3e4a63", "#5a2d2d"]), Origin, X - 0.25, Level.Y + 0.42, Z + Side * 1.05 - 0.25, X + 0.25, Level.Y + 1.0, Z + Side * 1.05 + 0.25);
      }
    }
  }
}

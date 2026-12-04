//============================================================================================================================================
//                                                                 LEVELS.JS
//============================================================================================================================================
// 🧩 The levels the preview can switch between, and what each holds. A piece is { Name, Category, Picture | Symbol, Meta, Start };
// Picture names a thumbnail in Thumbs.js, Start seeds its inspector numbers. Categories decide the Scene outliner folder and which
// inspector the piece gets.

import { Sun, Lamp, Forklift, Ship, Waves, Triangle, Wind, Spline, Landmark, Warehouse, Fuel, Container } from "lucide-react";

const P = (Name, Category, Look, Meta, Start = {}) => ({ Name, Category, Meta, Start, ...(typeof Look === "string" ? { Picture: Look } : { Symbol: Look }) });

export const Folders = [
  { Key: "Vehicles", Holds: ["Vehicle"] },
  { Key: "World", Holds: ["Sky", "Light", "Landscape", "Foliage", "Fluid", "Force field", "Spline"] },
  { Key: "Props", Holds: ["Prop"] },
  { Key: "Cameras", Holds: ["Camera"] },
];

// ---------------------------------------------------------------------------------------------------- collections (outliner layers)

// A collection is a named layer of scene pieces that another workspace's outliner can load: assign pieces in the Scene workspace
// (each piece's Collections section), then load the layer in e.g. UV to work on only those pieces. Holds seeds the membership by
// category; a piece's "col:<Key>" number overrides it. Tint follows Alloy's layer-type colours.
const C = (Key, Name, Workspace, Holds, Tint) => ({ Key, Name, Workspace, Holds, Tint });
export const Collections = [
  C("uv-vehicles", "UV · Vehicles", "UV", ["Vehicle"], "#c4aa7a"),
  C("uv-props", "UV · Props", "UV", ["Prop"], "#779cd1"),
  C("uv-world", "UV · World", "UV", ["Landscape", "Foliage", "Fluid"], "#78ab96"),
  C("paint-bodywork", "Paint · Bodywork", "Paint", ["Vehicle"], "#d79564"),
  C("paint-props", "Paint · Props", "Paint", ["Prop"], "#aa98d0"),
  C("material-vehicles", "Material · Vehicles", "Material", ["Vehicle"], "#bfac88"),
  C("bake-vehicles", "Bake · Vehicles", "Bake", ["Vehicle"], "#d79564"),
];
// Membership: the saved per-piece override wins; otherwise the collection's category seed decides.
export const InCollection = (Piece, Collection, Saved) => Saved !== undefined ? !!Saved : Collection.Holds.includes(Piece.Category);

const Cameras = [P("Chase camera", "Camera", "FilmCamera", "35 mm · f/2.8"), P("Trackside camera", "Camera", "DigitalCamera", "85 mm · f/4", { focal: 85, aperture: 4 })];

export const Levels = [
  {
    Key: "original", Name: "Original scene", Pieces: [
      P("Rally hatchback", "Vehicle", "Hatchback", "AWD · 1 180 kg", { mass: 1180 }),
      P("Pickup truck", "Vehicle", "Pickup", "RWD · 2 050 kg", { mass: 2050, drive: "RWD" }),
      P("Delivery van", "Vehicle", "Offroad", "FWD · 2 400 kg", { mass: 2400, drive: "FWD" }),
      P("Atmosphere", "Sky", "Sky", "Mie 1× · ozone 1.2"),
      P("Sun", "Light", Sun, "32° · 5 400 K"),
      P("Ground", "Landscape", "Ground", "2 × 2 km · 4 tiles"),
      P("Start gantry", "Prop", "Gantry", "Static · 14 m"),
      ...Cameras,
    ],
  },
  {
    Key: "desert", Name: "Desert circuit", Pieces: [
      P("Dune buggy", "Vehicle", "Offroad", "RWD · 780 kg", { mass: 780, drive: "RWD" }),
      P("Support truck", "Vehicle", "Pickup", "AWD · 3 100 kg", { mass: 3100 }),
      P("Atmosphere", "Sky", "Sky", "Mie 1.6× · dusty", { turbidity: 6 }),
      P("Sun", "Light", Sun, "58° · 5 900 K", { elevation: 58 }),
      P("Dunes", "Landscape", "Ground", "4 × 4 km · 16 tiles"),
      P("Racing line", "Spline", Spline, "6.2 km · closed"),
      P("Scrub", "Foliage", "Shrub", "18 400 placed"),
      P("Grandstand", "Prop", Landmark, "Static · 1 200 seats"),
      P("Pit garage", "Prop", Warehouse, "Static · 8 bays"),
      P("Fuel drums", "Prop", Fuel, "Dynamic · 24"),
      P("Checkpoint arch", "Prop", "Gantry", "Static · 11 m"),
      ...Cameras,
    ],
  },
  {
    Key: "harbour", Name: "Harbour at night", Pieces: [
      P("Police cruiser", "Vehicle", "Hatchback", "RWD · 1 750 kg", { mass: 1750, drive: "RWD" }),
      P("Taxi", "Vehicle", "Hatchback", "FWD · 1 390 kg", { mass: 1390, drive: "FWD" }),
      P("Forklift", "Vehicle", Forklift, "RWD · 4 200 kg", { mass: 4200, drive: "RWD" }),
      P("Ferry", "Vehicle", Ship, "Boat · 900 t", { mass: 5000 }),
      P("Night sky", "Sky", "Sky", "Moon 62% · stars", { time: 23 }),
      P("Quay lamps", "Light", Lamp, "36 lamps · 3 200 K", { kelvin: 3200, intensity: 1800 }),
      P("Quay", "Landscape", "Ground", "1 × 1 km · 1 tile"),
      P("Harbour water", "Fluid", Waves, "Ocean · 0.6 m swell"),
      P("Containers", "Prop", Container, "Static · 140"),
      P("Gantry crane", "Prop", Landmark, "Static · 52 m"),
      ...Cameras,
    ],
  },
  {
    Key: "proving", Name: "Proving ground", Pieces: [
      P("Test sedan", "Vehicle", "Hatchback", "AWD · 1 610 kg", { mass: 1610 }),
      P("Atmosphere", "Sky", "Sky", "Overcast", { turbidity: 9 }),
      P("Sun", "Light", Sun, "21° · 6 500 K", { elevation: 21 }),
      P("Skid pad", "Landscape", "Ground", "600 m · 1 tile"),
      P("Cones", "Prop", Triangle, "Dynamic · 80"),
      P("Crosswind fan", "Force field", Wind, "38 N · gusting"),
      ...Cameras,
    ],
  },
];

export const Summary = (Level) =>
{
  const Vehicles = Level.Pieces.filter((Each) => Each.Category === "Vehicle").length;
  return `${Vehicles} vehicle${Vehicles === 1 ? "" : "s"} · ${Level.Pieces.length} pieces`;
};

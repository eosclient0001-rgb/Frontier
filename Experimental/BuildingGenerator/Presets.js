//============================================================================================================================================
//                                                                PRESETS.JS
//============================================================================================================================================
// 🧩 Building presets and the specification schema. A preset gives each field a weighted choice, a range, a chance or a colour list;
// ResolveSpecification samples every field from its own seeded stream (so editing one never reshuffles another) and lets overrides win.
// City presets lay several buildings along one street, each with its own preset and seed.

import { Stream, HashText } from "./Random.js";

// ---------------------------------------------------------------------------------------------------- colours

export const Colours = {
  Brick: ["#8e3b2a", "#9a4a32", "#7b3626", "#6f4532", "#7d5a43", "#b8a074", "#c2a77a", "#4c3a33", "#b5643c", "#a35a3f"],
  PaleBrick: ["#c9c3b6", "#b9b4ab", "#d8d1c2", "#8f8a84", "#5d5a57", "#c2a77a"],
  Stucco: ["#efe7d6", "#f3efe6", "#e8cfa4", "#d9a77e", "#c9d6c7", "#e7c4b8", "#bcd0db", "#f1d98d", "#e3d3bd"],
  WhiteRender: ["#f0efea", "#e6e4de", "#d9d7d1", "#c8c6c0", "#ece6da"],
  Limestone: ["#d8cdb6", "#cfc3a8", "#e1d7c3", "#c8bba0", "#ddd2bc"],
  Concrete: ["#a9a69f", "#9b9891", "#b8b3a8", "#8f8d88"],
  Panel: ["#3b3f45", "#6c7076", "#c7c9cb", "#8a5a3c", "#2d3a3a", "#55524d"],
  Timber: ["#8a6544", "#a67c52", "#6e5038", "#b08a62"],
  Glass: ["#5f7d8c", "#62806f", "#7a6a55", "#45505a", "#4d6a80"],
  Casing: ["#f2f0ea", "#1d1e20", "#3a3d42", "#5a4632", "#2f4a3a", "#5b1f1f", "#e9e1cc", "#7a5434"],
  Door: ["#7a1f1f", "#1f3a5f", "#24402f", "#151515", "#e9e4d8", "#6b4a2b", "#b5893c", "#3f6d73", "#5a2d4f", "#2b2b30"],
  Railing: ["#151617", "#2c3a30", "#e8e6e0", "#5d5f62", "#4a3b2c"],
  Shutter: ["#3f6b4a", "#3d6c8a", "#7a5434", "#b5893c", "#e9e4d8", "#8a3b2c", "#3f8a86", "#5d6b46"],
  Trim: ["#e6dfcf", "#d8cdb6", "#f0ece2", "#c9bda5", "#ebe5d8"],
  Plinth: ["#cfc3a8", "#bdb19a", "#d8cdb6", "#9f9a90"],
  Tiles: ["#2f5d50", "#1f3f5f", "#7a2a2a", "#d8d2c4", "#2a2a2a"],
};

// ---------------------------------------------------------------------------------------------------- schema

export const Options = {
  Facade: ["Brick", "Stucco", "Limestone", "Concrete", "Metal panel", "Timber cladding", "Glass curtain"],
  Plinth: ["Same as facade", "Rusticated stone", "Granite", "Glazed tiles", "Painted render"],
  Cornice: ["None", "Band", "Classical", "Bracketed", "Metal coping"],
  Setbacks: ["None", "One step", "Two steps"],
  Window: ["Sash", "Casement", "French", "Arched", "Industrial", "Picture", "Tilt-turn", "Ribbon", "Curtain wall"],
  Glazing: ["Single pane", "Two over two", "Six over six", "Small panes"],
  Surround: ["None", "Sill only", "Lintel + sill", "Architrave", "Pediment", "Keystone", "Brick header", "Box surround"],
  Shutters: ["None", "Louvred", "Panelled"],
  Rhythm: ["Regular", "Paired", "Feature centre", "Staggered"],
  Door: ["Panelled", "Half-glazed", "Arched double", "Double glass", "Revolving", "Steel"],
  Ground: ["Residential lobby", "Shopfronts", "Office lobby", "Loft arches"],
  Canopy: ["None", "Glass", "Metal", "Fabric"],
  Balcony: ["None", "Cantilever", "Juliet", "Loggia", "Continuous", "Corbelled"],
  BalconyPattern: ["Every bay", "Alternate", "Pairs", "Centre bays", "Stacked columns", "Staggered", "Noble levels"],
  Railing: ["Glass", "Vertical bars", "Horizontal bars", "Solid upstand", "Wrought iron", "Perforated", "Stone balustrade", "Cable"],
  Stair: ["Dog-leg", "Three-flight"],
  Roof: ["Flat parapet", "Roof terrace", "Mansard", "Gable", "Penthouse", "Art Deco crown"],
};

// Control: Whole, Number, Select, Colour, Switch. Page groups fields in the inspector.
export const Fields = [
  { Key: "Levels", Label: "Upper levels", Page: "Massing", Control: "Whole", Minimum: 0, Maximum: 40, Unit: "lvl" },
  { Key: "LevelHeight", Label: "Level height", Page: "Massing", Control: "Number", Minimum: 2.6, Maximum: 4.6, Decimals: 2, Unit: "m" },
  { Key: "GroundHeight", Label: "Ground level height", Page: "Massing", Control: "Number", Minimum: 2.8, Maximum: 7.5, Decimals: 2, Unit: "m" },
  { Key: "Bays", Label: "Front bays", Page: "Massing", Control: "Whole", Minimum: 1, Maximum: 16, Unit: "bay" },
  { Key: "BayWidth", Label: "Bay width", Page: "Massing", Control: "Number", Minimum: 2, Maximum: 5.5, Decimals: 2, Unit: "m" },
  { Key: "Depth", Label: "Depth", Page: "Massing", Control: "Number", Minimum: 8, Maximum: 34, Decimals: 1, Unit: "m" },
  { Key: "CornerPier", Label: "Corner pier", Page: "Massing", Control: "Number", Minimum: 0.3, Maximum: 2, Decimals: 2, Unit: "m" },
  { Key: "Setbacks", Label: "Setbacks", Page: "Massing", Control: "Select" },

  { Key: "Facade", Label: "Facade", Page: "Facade", Control: "Select" },
  { Key: "FacadeColour", Label: "Facade colour", Page: "Facade", Control: "Colour" },
  { Key: "Plinth", Label: "Ground level finish", Page: "Facade", Control: "Select" },
  { Key: "PlinthColour", Label: "Ground finish colour", Page: "Facade", Control: "Colour" },
  { Key: "TrimColour", Label: "Dressings colour", Page: "Facade", Control: "Colour" },
  { Key: "Cornice", Label: "Cornice", Page: "Facade", Control: "Select" },
  { Key: "StringCourse", Label: "String course", Page: "Facade", Control: "Switch" },
  { Key: "Quoins", Label: "Quoins", Page: "Facade", Control: "Switch" },
  { Key: "Pilasters", Label: "Pilasters · fins", Page: "Facade", Control: "Switch" },
  { Key: "Downpipes", Label: "Downpipes", Page: "Facade", Control: "Switch" },

  { Key: "Window", Label: "Window", Page: "Openings", Control: "Select" },
  { Key: "Glazing", Label: "Glazing bars", Page: "Openings", Control: "Select" },
  { Key: "Surround", Label: "Surround", Page: "Openings", Control: "Select" },
  { Key: "Shutters", Label: "Shutters", Page: "Openings", Control: "Select" },
  { Key: "CasingColour", Label: "Window casing", Page: "Openings", Control: "Colour" },
  { Key: "ShutterColour", Label: "Shutter colour", Page: "Openings", Control: "Colour" },
  { Key: "Rhythm", Label: "Rhythm", Page: "Openings", Control: "Select" },
  { Key: "BayWindows", Label: "Bay windows", Page: "Openings", Control: "Switch" },
  { Key: "Ground", Label: "Ground level", Page: "Openings", Control: "Select" },
  { Key: "ShopUnits", Label: "Shop units", Page: "Openings", Control: "Whole", Minimum: 1, Maximum: 6, Unit: "unit" },
  { Key: "Door", Label: "Entrance door", Page: "Openings", Control: "Select" },
  { Key: "DoorColour", Label: "Door colour", Page: "Openings", Control: "Colour" },
  { Key: "Canopy", Label: "Entrance canopy", Page: "Openings", Control: "Select" },

  { Key: "Balcony", Label: "Balconies", Page: "Balconies", Control: "Select" },
  { Key: "BalconyPattern", Label: "Pattern", Page: "Balconies", Control: "Select" },
  { Key: "BalconyDepth", Label: "Balcony depth", Page: "Balconies", Control: "Number", Minimum: 0.5, Maximum: 2.4, Decimals: 2, Unit: "m" },
  { Key: "Railing", Label: "Railing", Page: "Balconies", Control: "Select" },
  { Key: "RailingColour", Label: "Railing colour", Page: "Balconies", Control: "Colour" },
  { Key: "FireEscape", Label: "Fire escape", Page: "Balconies", Control: "Switch" },
  { Key: "FacadeProps", Label: "Lived-in details", Page: "Balconies", Control: "Switch" },

  { Key: "Stair", Label: "Stair", Page: "Interior", Control: "Select" },
  { Key: "Lift", Label: "Lift", Page: "Interior", Control: "Switch" },
  { Key: "Interior", Label: "Rooms behind glass", Page: "Interior", Control: "Switch" },
  { Key: "LitRooms", Label: "Lit rooms after dark", Page: "Interior", Control: "Number", Minimum: 0, Maximum: 1, Decimals: 2, DisplayScale: 100, Unit: "%" },

  { Key: "Roof", Label: "Roof", Page: "Roof", Control: "Select" },
  { Key: "ParapetHeight", Label: "Parapet height", Page: "Roof", Control: "Number", Minimum: 0.2, Maximum: 1.5, Decimals: 2, Unit: "m" },
  { Key: "RoofPlant", Label: "Roof plant", Page: "Roof", Control: "Switch" },
  { Key: "WaterTank", Label: "Water tank", Page: "Roof", Control: "Switch" },
  { Key: "Solar", Label: "Solar panels", Page: "Roof", Control: "Switch" },
  { Key: "Chimneys", Label: "Chimneys", Page: "Roof", Control: "Switch" },
];

export const Pages = ["Massing", "Facade", "Openings", "Balconies", "Interior", "Roof"];

// ---------------------------------------------------------------------------------------------------- defaults

const FacadeColours = (Specification, Random, Preset) =>
{
  const Lists = { ...{ Brick: Colours.Brick, Stucco: Colours.Stucco, Limestone: Colours.Limestone, Concrete: Colours.Concrete, "Metal panel": Colours.Panel, "Timber cladding": Colours.Timber, "Glass curtain": Colours.Glass }, ...(Preset.FacadeColours || {}) };
  return Random.Pick(Lists[Specification.Facade] || Colours.Stucco);
};

const Defaults = {
  Levels: [3, 5], LevelHeight: [2.9, 3.2], GroundHeight: [3.6, 4.2], Bays: [4, 7], BayWidth: [2.7, 3.2], Depth: [12, 16], CornerPier: [0.5, 0.9],
  Setbacks: { None: 1 },
  Facade: { Brick: 1 }, FacadeColour: FacadeColours,
  Plinth: { "Same as facade": 0.6, "Painted render": 0.4 }, PlinthColour: Colours.Plinth, TrimColour: Colours.Trim,
  Cornice: { Band: 0.5, Classical: 0.5 }, StringCourse: 0.6, Quoins: 0.15, Pilasters: 0, Downpipes: 0.8,
  Window: { Sash: 1 }, Glazing: { "Single pane": 0.4, "Two over two": 0.6 }, Surround: { "Sill only": 0.5, "Lintel + sill": 0.5 },
  Shutters: { None: 1 }, CasingColour: Colours.Casing, ShutterColour: Colours.Shutter, Rhythm: { Regular: 1 }, BayWindows: 0,
  Ground: { "Residential lobby": 1 }, ShopUnits: [1, 3], Door: { Panelled: 1 }, DoorColour: Colours.Door, Canopy: { None: 1 },
  Balcony: { None: 1 }, BalconyPattern: { Alternate: 1 }, BalconyDepth: [0.9, 1.3], Railing: { "Vertical bars": 1 }, RailingColour: Colours.Railing,
  FireEscape: 0, FacadeProps: 0.7,
  Stair: { "Dog-leg": 1 }, Lift: 0.3, Interior: 1, LitRooms: [0.35, 0.6],
  Roof: { "Flat parapet": 1 }, ParapetHeight: [0.6, 1.1], RoofPlant: 0.3, WaterTank: 0, Solar: 0.1, Chimneys: 0,
};

// ---------------------------------------------------------------------------------------------------- presets

export const Presets = {
  BrickTenement: {
    Label: "Brick tenement", Category: "Residential", Note: "Walk-up flats · sash windows · fire escape",
    Levels: [4, 6], LevelHeight: [2.9, 3.15], GroundHeight: [3.6, 4.3], Bays: [4, 7], BayWidth: [2.6, 3.1], Depth: [12, 16],
    Facade: { Brick: 1 }, Plinth: { "Same as facade": 0.4, "Rusticated stone": 0.3, "Painted render": 0.3 },
    Cornice: { Bracketed: 0.6, Classical: 0.3, Band: 0.1 }, StringCourse: 0.7, Quoins: 0.2,
    Window: { Sash: 0.55, Arched: 0.3, Casement: 0.15 }, Glazing: { "Single pane": 0.3, "Two over two": 0.45, "Six over six": 0.25 },
    Surround: { "Lintel + sill": 0.4, Keystone: 0.25, "Brick header": 0.25, Architrave: 0.1 },
    CasingColour: ["#f2f0ea", "#1d1e20", "#2f4a3a", "#5b1f1f", "#e9e1cc"], Rhythm: { Regular: 0.75, Paired: 0.25 }, BayWindows: 0.15,
    Door: { Panelled: 0.6, "Half-glazed": 0.4 }, Ground: { "Residential lobby": 0.55, Shopfronts: 0.45 }, Canopy: { None: 0.6, Metal: 0.2, Fabric: 0.2 },
    Balcony: { None: 0.6, Juliet: 0.25, Corbelled: 0.15 }, BalconyPattern: { "Centre bays": 0.5, Alternate: 0.5 }, BalconyDepth: [0.7, 1.0],
    Railing: { "Wrought iron": 0.6, "Vertical bars": 0.4 }, RailingColour: ["#151617", "#2c3a30"], FireEscape: 0.6, FacadeProps: 0.85,
    Stair: { "Dog-leg": 0.7, "Three-flight": 0.3 }, Lift: 0.2, WaterTank: 0.6, RoofPlant: 0.2, Chimneys: 0.7, ParapetHeight: [0.8, 1.2],
  },
  ParisianApartment: {
    Label: "Parisian apartment", Category: "Residential", Note: "Limestone · French windows · mansard",
    Levels: [5, 6], LevelHeight: [3.0, 3.3], GroundHeight: [4.2, 5.0], Bays: [5, 9], BayWidth: [2.6, 3.0], Depth: [14, 18], CornerPier: [0.6, 1.0],
    Facade: { Limestone: 1 }, Plinth: { "Rusticated stone": 0.85, "Same as facade": 0.15 }, PlinthColour: ["#d8cdb6", "#cfc3a8", "#e1d7c3"],
    Cornice: { Classical: 1 }, StringCourse: 1, Quoins: 0,
    Window: { French: 1 }, Glazing: { "Two over two": 0.3, "Six over six": 0.7 }, Surround: { Architrave: 0.6, Pediment: 0.2, "Sill only": 0.2 },
    Shutters: { None: 0.6, Louvred: 0.4 }, CasingColour: ["#f2f0ea", "#e9e1cc"], ShutterColour: ["#e9e4d8", "#5d6b46", "#3d6c8a"],
    Door: { "Arched double": 0.7, Panelled: 0.3 }, DoorColour: ["#24402f", "#1f3a5f", "#151515", "#6b4a2b"],
    Ground: { Shopfronts: 0.75, "Residential lobby": 0.25 }, ShopUnits: [2, 4], Canopy: { Fabric: 0.6, None: 0.4 },
    Balcony: { Juliet: 1 }, BalconyPattern: { "Noble levels": 1 }, BalconyDepth: [0.8, 1.0],
    Railing: { "Wrought iron": 1 }, RailingColour: ["#151617"], FacadeProps: 0.5,
    Stair: { "Three-flight": 0.6, "Dog-leg": 0.4 }, Lift: 0.5, Roof: { Mansard: 1 }, Chimneys: 0.9,
  },
  MediterraneanApartment: {
    Label: "Mediterranean apartment", Category: "Residential", Note: "Painted render · shutters · roof terrace",
    Levels: [3, 5], LevelHeight: [2.9, 3.1], GroundHeight: [3.3, 3.8], Bays: [3, 6], BayWidth: [2.6, 3.4], Depth: [10, 14],
    Facade: { Stucco: 1 }, Plinth: { "Painted render": 0.6, "Rusticated stone": 0.2, "Same as facade": 0.2 },
    Cornice: { Band: 0.6, None: 0.2, Classical: 0.2 }, StringCourse: 0.5,
    Window: { Casement: 0.5, French: 0.5 }, Glazing: { "Single pane": 0.4, "Two over two": 0.6 }, Surround: { Architrave: 0.5, "Sill only": 0.5 },
    Shutters: { Louvred: 0.85, Panelled: 0.15 }, CasingColour: ["#f2f0ea", "#7a5434", "#e9e1cc"],
    Door: { Panelled: 0.6, "Half-glazed": 0.4 }, Ground: { "Residential lobby": 0.5, Shopfronts: 0.5 }, Canopy: { None: 0.6, Fabric: 0.4 },
    Balcony: { Cantilever: 0.5, Juliet: 0.3, Corbelled: 0.2 }, BalconyPattern: { "Every bay": 0.3, Alternate: 0.3, "Stacked columns": 0.4 },
    BalconyDepth: [0.8, 1.2], Railing: { "Wrought iron": 0.6, "Vertical bars": 0.4 }, FacadeProps: 0.95,
    Roof: { "Roof terrace": 0.5, Gable: 0.2, "Flat parapet": 0.3 }, Chimneys: 0.3, Solar: 0.3,
  },
  ModernApartment: {
    Label: "Modern apartment", Category: "Residential", Note: "Large openings · glass balconies · penthouse",
    Levels: [5, 10], LevelHeight: [2.95, 3.15], GroundHeight: [3.6, 4.5], Bays: [4, 8], BayWidth: [3.0, 4.2], Depth: [14, 18], CornerPier: [0.4, 1.2],
    Facade: { Stucco: 0.35, Brick: 0.3, "Metal panel": 0.15, "Timber cladding": 0.2 },
    FacadeColours: { Stucco: Colours.WhiteRender, Brick: Colours.PaleBrick },
    Plinth: { "Same as facade": 0.4, Granite: 0.3, "Painted render": 0.3 }, PlinthColour: ["#3a3b3e", "#5c5a57", "#d9d7d1"],
    Cornice: { "Metal coping": 0.8, None: 0.2 }, StringCourse: 0.1, Downpipes: 0.2,
    Window: { Picture: 0.6, "Tilt-turn": 0.4 }, Glazing: { "Single pane": 1 }, Surround: { "Box surround": 0.4, None: 0.4, "Sill only": 0.2 },
    CasingColour: ["#1d1e20", "#3a3d42", "#5a4632"], Rhythm: { Regular: 0.35, Staggered: 0.45, Paired: 0.2 },
    Door: { "Double glass": 0.6, "Half-glazed": 0.4 }, Ground: { "Residential lobby": 0.6, Shopfronts: 0.4 }, Canopy: { Glass: 0.5, Metal: 0.5 },
    Balcony: { Cantilever: 0.6, Loggia: 0.4 }, BalconyPattern: { "Every bay": 0.2, Alternate: 0.25, Staggered: 0.35, "Stacked columns": 0.2 },
    BalconyDepth: [1.4, 2.0], Railing: { Glass: 0.5, "Vertical bars": 0.25, Perforated: 0.15, Cable: 0.1 }, RailingColour: ["#151617", "#3a3d42", "#5d5f62"],
    Roof: { "Flat parapet": 0.35, Penthouse: 0.45, "Roof terrace": 0.2 }, Solar: 0.5, RoofPlant: 0.6, Lift: 1, ParapetHeight: [0.4, 0.9],
  },
  ConcreteHousing: {
    Label: "Concrete housing", Category: "Residential", Note: "Board-marked concrete · loggias · solid upstands",
    Levels: [7, 13], LevelHeight: [2.8, 3.0], GroundHeight: [3.6, 4.5], Bays: [6, 11], BayWidth: [3.0, 3.6], Depth: [12, 16],
    Facade: { Concrete: 1 }, Plinth: { "Same as facade": 0.6, Granite: 0.4 }, PlinthColour: ["#4a4a4c", "#6a6864"],
    Cornice: { None: 0.5, Band: 0.5 }, StringCourse: 0.2, Downpipes: 0.3,
    Window: { Picture: 0.5, "Tilt-turn": 0.3, Casement: 0.2 }, Glazing: { "Single pane": 1 }, Surround: { None: 1 },
    CasingColour: ["#f2f0ea", "#3a3d42", "#7a5434"], Rhythm: { Regular: 0.6, Paired: 0.4 },
    Door: { "Double glass": 0.5, Steel: 0.5 }, Canopy: { Metal: 0.6, None: 0.4 },
    Balcony: { Loggia: 0.5, Cantilever: 0.5 }, BalconyPattern: { "Every bay": 0.5, Alternate: 0.3, "Stacked columns": 0.2 }, BalconyDepth: [1.2, 1.6],
    Railing: { "Solid upstand": 0.6, "Vertical bars": 0.25, Perforated: 0.15 }, FacadeProps: 0.95,
    RoofPlant: 0.8, Lift: 1, ParapetHeight: [0.9, 1.2],
  },
  Townhouse: {
    Label: "Townhouse", Category: "Residential", Note: "Narrow terrace house · bay window · stoop",
    Levels: [2, 3], LevelHeight: [2.9, 3.2], GroundHeight: [3.0, 3.4], Bays: [2, 3], BayWidth: [2.2, 2.8], Depth: [9, 12], CornerPier: [0.4, 0.7],
    Facade: { Brick: 0.7, Stucco: 0.3 }, Plinth: { "Same as facade": 0.5, "Painted render": 0.3, "Rusticated stone": 0.2 },
    Cornice: { Bracketed: 0.4, Band: 0.3, Classical: 0.3 },
    Window: { Sash: 0.7, Casement: 0.3 }, Glazing: { "Two over two": 0.5, "Six over six": 0.3, "Single pane": 0.2 },
    Surround: { "Lintel + sill": 0.5, Architrave: 0.3, "Brick header": 0.2 }, BayWindows: 0.65,
    Door: { Panelled: 0.8, "Half-glazed": 0.2 }, Canopy: { None: 0.8, Metal: 0.2 },
    Balcony: { None: 0.7, Juliet: 0.3 }, BalconyPattern: { "Centre bays": 1 }, Railing: { "Wrought iron": 0.7, "Vertical bars": 0.3 },
    Stair: { "Dog-leg": 1 }, Lift: 0, Roof: { Gable: 0.6, Mansard: 0.2, "Flat parapet": 0.2 }, Chimneys: 0.9,
  },
  HighStreet: {
    Label: "High-street shops", Category: "Shops", Note: "Shopfronts below · flats above",
    Levels: [2, 4], LevelHeight: [2.9, 3.2], GroundHeight: [3.8, 4.5], Bays: [4, 8], BayWidth: [2.6, 3.3], Depth: [12, 16],
    Facade: { Brick: 0.5, Stucco: 0.3, Limestone: 0.2 }, Plinth: { "Same as facade": 0.7, "Painted render": 0.3 },
    Cornice: { Bracketed: 0.3, Classical: 0.3, Band: 0.4 },
    Window: { Sash: 0.4, Casement: 0.3, Arched: 0.15, Picture: 0.15 }, Glazing: { "Single pane": 0.4, "Two over two": 0.4, "Six over six": 0.2 },
    Surround: { "Lintel + sill": 0.3, Architrave: 0.3, "Sill only": 0.2, Keystone: 0.2 }, Rhythm: { Regular: 0.7, Paired: 0.3 },
    Ground: { Shopfronts: 1 }, ShopUnits: [2, 4], Canopy: { Fabric: 0.6, None: 0.4 },
    Balcony: { None: 0.8, Juliet: 0.2 }, BalconyPattern: { "Centre bays": 1 }, Railing: { "Wrought iron": 0.6, "Vertical bars": 0.4 },
    Roof: { "Flat parapet": 0.6, Gable: 0.2, Mansard: 0.2 }, Chimneys: 0.6,
  },
  CornerShop: {
    Label: "Corner shop", Category: "Shops", Note: "Shop wrapping the corner · flats above",
    Levels: [1, 3], LevelHeight: [2.9, 3.1], GroundHeight: [3.6, 4.2], Bays: [3, 5], BayWidth: [2.6, 3.1], Depth: [9, 13],
    Facade: { Brick: 0.6, Stucco: 0.4 }, Cornice: { Band: 0.5, Bracketed: 0.5 },
    Window: { Sash: 0.6, Casement: 0.4 }, Surround: { "Lintel + sill": 0.5, "Sill only": 0.5 },
    Ground: { Shopfronts: 1 }, ShopUnits: [1, 1], Canopy: { Fabric: 0.8, None: 0.2 }, Corner: true,
    Roof: { "Flat parapet": 0.5, Gable: 0.5 }, Chimneys: 0.7,
  },
  ShoppingParade: {
    Label: "Shopping parade", Category: "Shops", Note: "Long row of units · ribbon windows",
    Levels: [1, 2], LevelHeight: [3.0, 3.3], GroundHeight: [4.2, 5.0], Bays: [8, 14], BayWidth: [3.6, 4.5], Depth: [16, 22],
    Facade: { "Metal panel": 0.4, Brick: 0.3, Concrete: 0.3 }, FacadeColours: { Brick: Colours.PaleBrick },
    Cornice: { "Metal coping": 0.7, Band: 0.3 }, StringCourse: 0, Downpipes: 0.2,
    Window: { Ribbon: 0.5, Picture: 0.5 }, Glazing: { "Single pane": 1 }, Surround: { None: 0.6, "Box surround": 0.4 },
    CasingColour: ["#1d1e20", "#3a3d42", "#c7c9cb"], Ground: { Shopfronts: 1 }, ShopUnits: [4, 6], Canopy: { Metal: 0.6, Fabric: 0.4 },
    RoofPlant: 0.9, ParapetHeight: [0.6, 1.0],
  },
  GlassTower: {
    Label: "Glass office tower", Category: "Offices", Note: "Curtain wall · revolving door · open-plan floors",
    Levels: [14, 26], LevelHeight: [3.7, 4.0], GroundHeight: [5.5, 7.0], Bays: [6, 9], BayWidth: [3.0, 4.2], Depth: [24, 30], CornerPier: [0.3, 0.6],
    Setbacks: { None: 0.6, "One step": 0.4 }, Facade: { "Glass curtain": 1 }, Plinth: { Granite: 0.6, "Same as facade": 0.4 },
    PlinthColour: ["#2c2c2f", "#4a4a4c", "#d0ccc4"], Cornice: { "Metal coping": 1 }, StringCourse: 0, Pilasters: 0.35, Downpipes: 0,
    Window: { "Curtain wall": 1 }, Glazing: { "Single pane": 1 }, Surround: { None: 1 }, CasingColour: ["#3a3d42", "#c7c9cb", "#1d1e20"],
    Ground: { "Office lobby": 1 }, Door: { Revolving: 0.7, "Double glass": 0.3 }, Canopy: { Glass: 0.6, Metal: 0.4 },
    FacadeProps: 0, Stair: { "Dog-leg": 1 }, Lift: 1, RoofPlant: 1, ParapetHeight: [1.0, 1.4],
  },
  OfficeBlock: {
    Label: "Office block", Category: "Offices", Note: "Ribbon or punched windows · fins · plant screen",
    Levels: [5, 10], LevelHeight: [3.5, 3.8], GroundHeight: [4.5, 5.5], Bays: [6, 10], BayWidth: [3.0, 4.0], Depth: [16, 24],
    Facade: { Concrete: 0.3, Limestone: 0.3, "Metal panel": 0.2, Brick: 0.2 }, Plinth: { Granite: 0.5, "Same as facade": 0.5 },
    PlinthColour: ["#2c2c2f", "#4a4a4c"], Cornice: { "Metal coping": 0.6, Band: 0.4 }, StringCourse: 0.3, Pilasters: 0.5, Downpipes: 0,
    Window: { Ribbon: 0.5, Picture: 0.3, "Tilt-turn": 0.2 }, Glazing: { "Single pane": 1 }, Surround: { None: 0.6, "Box surround": 0.4 },
    CasingColour: ["#3a3d42", "#c7c9cb", "#1d1e20", "#5a4632"], Ground: { "Office lobby": 1 }, Door: { Revolving: 0.4, "Double glass": 0.6 },
    Canopy: { Glass: 0.5, Metal: 0.5 }, FacadeProps: 0.1, Lift: 1, RoofPlant: 1,
  },
  ArtDecoOffice: {
    Label: "Art Deco office", Category: "Offices", Note: "Stepped setbacks · piers · crown",
    Levels: [10, 16], LevelHeight: [3.4, 3.7], GroundHeight: [5.0, 6.0], Bays: [6, 9], BayWidth: [2.8, 3.4], Depth: [18, 24],
    Setbacks: { "One step": 0.5, "Two steps": 0.5 }, Facade: { Limestone: 0.7, Brick: 0.3 }, FacadeColours: { Brick: ["#b8a074", "#c2a77a", "#a35a3f"] },
    Plinth: { Granite: 0.6, "Rusticated stone": 0.4 }, PlinthColour: ["#2c2c2f", "#3d3a36", "#cfc3a8"],
    Cornice: { Band: 1 }, StringCourse: 1, Pilasters: 1, Downpipes: 0,
    Window: { Casement: 0.6, Picture: 0.4 }, Glazing: { "Two over two": 0.6, "Single pane": 0.4 }, Surround: { None: 0.6, "Sill only": 0.4 },
    CasingColour: ["#5a4632", "#1d1e20", "#2f4a3a"], Ground: { "Office lobby": 1 }, Door: { Revolving: 0.6, "Arched double": 0.4 }, Canopy: { Metal: 1 },
    FacadeProps: 0.1, Lift: 1, Roof: { "Art Deco crown": 1 },
  },
  WarehouseLoft: {
    Label: "Warehouse loft", Category: "Residential", Note: "Steel windows · arches · water tank",
    Levels: [3, 6], LevelHeight: [3.6, 4.2], GroundHeight: [4.2, 5.0], Bays: [4, 8], BayWidth: [3.4, 4.2], Depth: [16, 24],
    Facade: { Brick: 1 }, FacadeColours: { Brick: ["#8e3b2a", "#7b3626", "#6f4532", "#4c3a33", "#a35a3f"] },
    Cornice: { Band: 0.5, Bracketed: 0.5 }, Pilasters: 0.5, Quoins: 0,
    Window: { Industrial: 0.7, Arched: 0.3 }, Glazing: { "Small panes": 1 }, Surround: { "Brick header": 0.6, "Lintel + sill": 0.4 },
    CasingColour: ["#1d1e20", "#3a3d42", "#2f4a3a"], Ground: { "Loft arches": 0.6, Shopfronts: 0.4 }, ShopUnits: [2, 3],
    Door: { Steel: 0.5, "Half-glazed": 0.5 }, Canopy: { Metal: 0.5, None: 0.5 },
    Balcony: { None: 0.7, Juliet: 0.3 }, BalconyPattern: { Alternate: 1 }, Railing: { "Vertical bars": 1 }, FireEscape: 0.4,
    WaterTank: 0.75, Lift: 0.5,
  },
  CityBlock: {
    Label: "City block", Category: "City", Note: "A street of mixed neighbours",
    City: { Lots: [4, 6], Mix: { BrickTenement: 3, ParisianApartment: 2, Townhouse: 2, HighStreet: 3, ModernApartment: 2, MediterraneanApartment: 2, WarehouseLoft: 1, OfficeBlock: 1 }, Ends: { CornerShop: 1, HighStreet: 1, BrickTenement: 1 } },
  },
  Downtown: {
    Label: "Downtown block", Category: "City", Note: "Towers, offices and flats on one street",
    City: { Lots: [3, 4], Mix: { GlassTower: 2, OfficeBlock: 2, ArtDecoOffice: 2, ModernApartment: 1, ConcreteHousing: 1, HighStreet: 1 }, Ends: { OfficeBlock: 1, GlassTower: 1 } },
  },
};

export const PresetKeys = Object.keys(Presets);
export const Categories = ["Residential", "Shops", "Offices", "City"];

// ---------------------------------------------------------------------------------------------------- resolution

function Sample(Rule, Field, Random, Specification, Preset)
{
  if (typeof Rule === "function") return Rule(Specification, Random, Preset);
  if (Field.Control === "Switch") return Random.Chance(typeof Rule === "number" ? Rule : 0);
  if (Field.Control === "Colour") return Random.Pick(Rule);
  if (Field.Control === "Select") return Random.Weighted(Rule);
  if (Array.isArray(Rule))
  {
    if (Field.Control === "Whole") return Random.Whole(Rule[0], Rule[1]);
    const Step = 10 ** (Field.Decimals ?? 2);
    return Math.round(Random.Range(Rule[0], Rule[1]) * Step) / Step;
  }
  return Rule;
}

export function ResolveSpecification(PresetKey, Seed, Overrides = {})
{
  const Preset = Presets[PresetKey] || Presets.BrickTenement;
  const Specification = { Preset: PresetKey, Seed, Category: Preset.Category, Corner: !!Preset.Corner, LevelEdits: Overrides.LevelEdits || {} };
  for (const Field of Fields)
  {
    if (Overrides[Field.Key] !== undefined)
    {
      Specification[Field.Key] = Overrides[Field.Key];
      continue;
    }
    const Rule = Preset[Field.Key] !== undefined ? Preset[Field.Key] : Defaults[Field.Key];
    Specification[Field.Key] = Sample(Rule, Field, new Stream(Seed, Field.Key), Specification, Preset);
  }
  // A sloped roof on a tall block reads wrong; a crown needs height.
  if (Overrides.Roof === undefined && Specification.Roof === "Gable" && Specification.Levels > 5) Specification.Roof = "Flat parapet";
  if (Specification.Facade === "Glass curtain" && Overrides.Window === undefined && !["Curtain wall", "Ribbon"].includes(Specification.Window)) Specification.Window = "Curtain wall";
  if (Specification.Ground === "Shopfronts" && Overrides.Canopy === undefined && Specification.Canopy === "Glass") Specification.Canopy = "Fabric";
  return Specification;
}

const StreetNames = ["Harbour Street", "Rue des Lilas", "King's Road", "Calle Mayor", "Elm Row", "Via Roma", "Mercer Street", "Quai Voltaire", "Bank Lane", "Bree Street", "Long Street", "Juta Street"];

// Document: { Preset, Seed, Overrides: { [index]: {...} } } → buildings placed along one street (front at z = 0).
export function ResolveDocument(Document)
{
  const Preset = Presets[Document.Preset] || Presets.BrickTenement;
  const Random = new Stream(Document.Seed, "lots");
  const Street = StreetNames[HashText(String(Document.Seed)) % StreetNames.length];
  const Lots = [];
  if (Preset.City)
  {
    const Count = Random.Whole(Preset.City.Lots[0], Preset.City.Lots[1]);
    for (let At = 0; At < Count; At++)
    {
      const End = At === 0 || At === Count - 1;
      Lots.push({ Preset: Random.Weighted(End && Random.Chance(0.6) ? Preset.City.Ends : Preset.City.Mix), Seed: (HashText(Document.Seed + ":" + At) % 99991) + 1 });
    }
  }
  else Lots.push({ Preset: Document.Preset, Seed: Document.Seed });
  const Buildings = Lots.map((Lot, At) =>
  {
    const Overrides = (Document.Overrides && Document.Overrides[At]) || {};
    const PresetKey = Overrides.Preset || Lot.Preset;
    const Seed = Overrides.Seed || Lot.Seed;
    const Specification = ResolveSpecification(PresetKey, Seed, Overrides);
    const Width = Specification.Bays * Specification.BayWidth + 2 * Specification.CornerPier;
    return {
      Index: At, Key: "B" + At, Preset: PresetKey, Seed, Specification, Width,
      PartyLeft: Lots.length > 1 && At > 0, PartyRight: Lots.length > 1 && At < Lots.length - 1,
      Number: 2 + At * 2 + (HashText(String(Document.Seed)) % 40) * 2, Street,
    };
  });
  // Corner buildings at the ends of a block show their side; inner lots share party walls.
  if (Buildings.length > 1)
  {
    Buildings[0].Specification.Corner = Buildings[0].Specification.Corner || Buildings[0].Specification.Ground === "Shopfronts";
    Buildings[Buildings.length - 1].Specification.Corner = false;
  }
  const Total = Buildings.reduce((Sum, Building) => Sum + Building.Width, 0);
  let Cursor = -Total / 2;
  for (const Building of Buildings)
  {
    Building.Offset = Cursor + Building.Width / 2;
    Cursor += Building.Width;
  }
  return { Buildings, Street, Total };
}

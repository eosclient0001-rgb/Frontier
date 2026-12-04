//============================================================================================================================================
//                                                             WORKSPACEDOCKS.JS
//============================================================================================================================================
// 🧩 What the Outliner and Inspector show in each workspace. Every workspace brings its own list and its own inspectors:
//   Scene → the level's pieces · Texture paint → the layer stack, inspector = the selected layer · Foliage → plant species,
//   inspector = the procedural plant parameters · Physics → bodies and constraints · and so on for every workspace.
// A dock is { Title, Tab, Find, Subtitle(Ctx), Rows(Ctx), Reorder?, Fallback?, Footer, Types }. A row is
//   { Id, Name, Meta, Type, Depth, Folder?, Picture? | Swatch? | Sphere? | Symbol?, Start? }
// and Types[row.Type] is its inspector: { Label, Hero?(Row, Read), Tallies?(Row, Read), Sections: [{ Label, Note?, Fields }] }.
// Ctx carries the open level and the piece selected in the Scene outliner, so Texture paint can say which piece it paints.

import {
  Square, RectangleHorizontal, Circle, Hexagon, Disc, Grid2x2, Lightbulb, Speaker, AudioLines, Ear, Users, CloudFog, Wind, Tornado,
  MoveUpRight, Target, Box, ArrowDown, ArrowUp, Flame, Scissors, Sparkles, Spline as Curve, Route, BrickWall, Cable, Layers, Image, Activity,
  Gauge, ScanLine, Mountain, Droplets, Sun, Moon, Cloud, Eye, Lock, Magnet, Waves, Shield, Repeat, Zap, Footprints, Gem,
} from "lucide-react";
import { Slide, Flip, Pick, Tint, Line } from "./Fields.jsx";
import { Levels, Folders, Collections, InCollection } from "./Levels.js";
import { Cards } from "./Channels.jsx";

const Row = (Id, Name, Meta, Type, Look = {}, Depth = 1, Start = {}) => ({ Id, Name, Meta, Type, Depth, Start, ...Look });
const FolderRow = (Id, Name, Meta) => ({ Id, Name, Meta, Type: "Folder", Depth: 0, Folder: true });
const Section = (Label, Fields, Note = "") => ({ Label, Note, Fields });
const Folder = { Label: "Folder", Sections: [Section("Folder", [Flip("visible", "Visible", true, Eye), Flip("locked", "Locked", false, Lock)])] };
const Transform = Section("Transform", [Slide("x", "Position X", -500, 500, 0, "m", 0.1), Slide("y", "Position Y", -50, 200, 0, "m", 0.1), Slide("z", "Position Z", -500, 500, 0, "m", 0.1), Slide("heading", "Heading", -180, 180, 0, "°")], "World space");

// ---------------------------------------------------------------------------------------------------- Scene

// The scene's own Collections folder group: one row per assignable layer, so the folder inspector can open on them.
const CollectionRows = (Ctx, Counts) => [
  FolderRow("folder:collections", "Collections", `${Collections.length} layers · assign via a piece`),
  ...Collections.map((Col) => Row("collection:" + Col.Key, Col.Name, `${Col.Workspace} layer · ${Counts[Col.Key] || 0} piece${Counts[Col.Key] === 1 ? "" : "s"}`, "Collection", { Tint: Col.Tint, Symbol: Layers }, 1)),
];
const Scene = {
  Title: "Outliner",
  Subtitle: (Ctx) => Ctx.Collection ? `${Ctx.Collection.Name} · ${Ctx.Collection.Members.length} pieces` : `${Ctx.Level.Name} · ${Ctx.Level.Pieces.length} pieces`,
  Members: (Chosen, Rows, Ctx) => Chosen.Type === "Collection"
    ? Rows.filter((Each) => !Each.Folder && Each.Id.startsWith("piece:") && Ctx.CollectionMembers?.[Chosen.Id.slice(11)]?.includes(Each.Id)).map((Each) => ({ Row: Each, Depth: 1 }))
    : null,
  Rows: (Ctx) =>
  {
    const Pieces = Ctx.Collection ? Ctx.Collection.Members : Ctx.Level.Pieces;
    const Counts = Ctx.CollectionCounts || {};
    return [
      ...Folders.flatMap((Each) =>
      {
        const Inside = Pieces.filter((Piece) => Each.Holds.includes(Piece.Category));
        if (!Inside.length) return [];
        return [
          FolderRow("folder:" + Each.Key, Each.Key, `${Inside.length} piece${Inside.length === 1 ? "" : "s"}`),
          ...Inside.map((Piece) => Row("piece:" + Piece.Name, Piece.Name, Piece.Meta, Piece.Category, Piece.Picture ? { Picture: Piece.Picture } : { Symbol: Piece.Symbol }, 1, Piece.Start)),
        ];
      }),
      ...CollectionRows(Ctx, Counts),
    ];
  },
  Footer: [["REALTIME", "60 fps"], ["QUALITY", "Standard"], ["SUN", "32°"]],
  Types: {
    Folder,
    Collection: { Label: "Collection", Sections: [] },
    Vehicle: {
      Label: "Vehicle",
      Hero: (Chosen) => ({ Picture: Chosen.Picture, Caption: Chosen.Name }),
      Tallies: (Chosen, Read) => [{ Text: Math.round(Read("mass", 1200)).toLocaleString(), Unit: "kg", Label: "MASS" }, { Text: Read("drive", "AWD"), Label: "DRIVE" }, { Text: Math.round(Read("power", 220)), Unit: "kW", Label: "POWER" }, { Text: 4, Label: "WHEELS" }],
      Sections: [
        Transform,
        Section("Vehicle", [Pick("drive", "Drive", ["AWD", "RWD", "FWD"]), Slide("mass", "Mass", 300, 6000, 1200, "kg", 10), Slide("power", "Power", 40, 900, 220, "kW", 5), Flip("player", "Player drives", true, Gauge), Flip("simulate", "Simulate", true, Activity), Flip("shadows", "Cast shadows", true, Sun)]),
      ],
    },
    Sky: {
      Label: "Sky",
      Hero: (Chosen, Read) => ({ Picture: "Sky", Caption: `${String(Math.floor(Read("time", 7.9))).padStart(2, "0")}:${String(Math.round((Read("time", 7.9) % 1) * 60)).padStart(2, "0")} · haze ${Read("turbidity", 3)}` }),
      Tallies: (Chosen, Read) => [{ Text: Read("time", 7.9).toFixed(1), Unit: "h", Label: "LOCAL" }, { Text: Read("turbidity", 3), Label: "TURBIDITY" }],
      Sections: [Section("Atmosphere", [Slide("time", "Time of day", 0, 24, 7.9, "h", 0.1), Slide("turbidity", "Turbidity", 1, 10, 3, "", 0.1), Slide("ozone", "Ozone", 0, 3, 1.2, "", 0.1), Slide("haze", "Ground haze", 0, 100, 25, "%"), Flip("clouds", "Clouds", true, Cloud), Flip("stars", "Stars", true, Moon), Flip("rainbow", "Rainbow", false, Sparkles)], "Light, direction · atmosphere")],
    },
    Light: {
      Label: "Light",
      Tallies: (Chosen, Read) => [{ Text: Math.round(Read("kelvin", 5400)), Unit: "K", Label: "COLOUR" }, { Text: Math.round(Read("elevation", 32)), Unit: "°", Label: "ELEVATION" }],
      Sections: [Section("Light", [Slide("intensity", "Intensity", 0, 120000, 98000, "lx", 100), Slide("kelvin", "Colour temperature", 1800, 12000, 5400, "K", 50), Slide("elevation", "Elevation", -10, 90, 32, "°"), Slide("bearing", "Bearing", 0, 360, 118, "°"), Flip("shadows", "Shadows", true, Sun), Flip("volumetric", "Light shafts", false, CloudFog)])],
    },
    Landscape: { Label: "Landscape", Hero: () => ({ Picture: "Ground" }), Sections: [Section("Terrain", [Slide("height", "Height scale", 1, 2000, 400, "m"), Pick("resolution", "Tile resolution", ["505", "1009", "2017", "4033"], "1009"), Flip("collide", "Collides", true, Shield), Flip("shadows", "Cast shadows", true, Sun)])] },
    Prop: { Label: "Prop", Hero: (Chosen) => (Chosen.Picture ? { Picture: Chosen.Picture } : null), Sections: [Transform, Section("Prop", [Slide("scale", "Scale", 0.1, 10, 1, "×", 0.1), Flip("static", "Static", true, Lock), Flip("collide", "Collides", true, Shield), Flip("shadows", "Cast shadows", true, Sun)])] },
    Camera: {
      Label: "Camera",
      Hero: (Chosen) => ({ Picture: Chosen.Picture }),
      Tallies: (Chosen, Read) => [{ Text: Read("focal", 35), Unit: "mm", Label: "FOCAL" }, { Text: "f/" + Read("aperture", 2.8), Label: "APERTURE" }],
      Sections: [Transform, Section("Lens", [Slide("focal", "Focal length", 12, 300, 35, "mm"), Slide("aperture", "Aperture f/", 1.2, 22, 2.8, "", 0.1), Slide("focus", "Focus distance", 0.3, 200, 12, "m", 0.1), Flip("active", "Active camera", false, Eye), Flip("motion", "Motion blur", true, Wind)])],
    },
    Spline: { Label: "Spline", Sections: [Section("Spline", [Slide("width", "Width", 1, 40, 12, "m"), Flip("closed", "Closed", true, Repeat)])] },
    Foliage: { Label: "Foliage", Hero: () => ({ Picture: "Shrub" }), Sections: [Section("Foliage", [Slide("density", "Density", 0, 100, 40, "%"), Flip("wind", "Wind", true, Wind)], "Edit plants in the Foliage workspace")] },
    Fluid: { Label: "Fluid", Sections: [Section("Ocean", [Slide("swell", "Swell", 0, 5, 0.6, "m", 0.1), Slide("choppiness", "Choppiness", 0, 100, 30, "%"), Flip("foam", "Foam", true, Waves)])] },
    "Force field": { Label: "Force field", Sections: [Transform, Section("Field", [Slide("strength", "Strength", 0, 200, 38, "N"), Slide("gust", "Gusting", 0, 100, 40, "%")])] },
  },
};

// Every Scene piece carries a Collections section: one switch per layer, so membership is assigned here in the Scene workspace and
// the other workspaces' outliners can then load that layer (UV loads only UV layers, and so on).
const CollectionSection = (Chosen, Ctx) => Section("Collections", Collections.map((Col) =>
{
  const Piece = Ctx.Level.Pieces.find((Each) => "piece:" + Each.Name === Chosen.Id.split("~")[0]);
  return Flip("col:" + Col.Key, Col.Name + " layer", Piece ? InCollection(Piece, Col, undefined) : false);
}), "Load a layer in its workspace's outliner · UV loads only UV layers");
for (const [Key, Type] of Object.entries(Scene.Types))
{
  if (Key === "Folder" || Key === "Collection") continue;
  const Own = Type.Sections; // capture before moving it behind SectionsOf
  const Base = Type.SectionsOf || (() => Own);
  Type.SectionsOf = (Chosen, Ctx) => [...Base(Chosen), CollectionSection(Chosen, Ctx)];
  delete Type.Sections;
}

// ---------------------------------------------------------------------------------------------------- UV editor

const Island = { Label: "UV island", Tallies: (Chosen, Read) => [{ Text: Math.round(Read("density", 1024)), Unit: "px/m", Label: "TEXEL DENSITY" }, { Text: Read("stretch", 3), Unit: "%", Label: "STRETCH" }], Sections: [Section("Island", [Slide("rotation", "Rotation", -180, 180, 0, "°"), Slide("scale", "Scale", 10, 400, 100, "%"), Slide("density", "Texel density", 64, 4096, 1024, "px/m", 16), Slide("stretch", "Stretch", 0, 40, 3, "%"), Flip("pinned", "Pinned", false, Target), Flip("locked", "Locked", false, Lock)])] };
// Island names cycled per piece when a UV layer is loaded, so each member shows its own islands.
const IslandNames = ["Body panels", "Doors", "Bumpers", "Glass", "Wheels", "Interior", "Trim", "Lights"];
const Hash = (Text) => [...Text].reduce((Sum, Letter) => Sum + Letter.charCodeAt(0), 0);
const UvRowsFor = (Prefix) => [
  Row(Prefix + "uv0", "UV0 · Texture", "2048 · 6 islands", "Channel", { Symbol: Grid2x2 }),
  Row(Prefix + "uv1", "UV1 · Lightmap", "512 · no overlaps", "Channel", { Symbol: Grid2x2 }, 1, { size: "512", margin: 8 }),
];
const IslandRowsFor = (Prefix, Piece) => IslandNames.slice(0, 3 + (Hash(Piece.Name) % 4)).map((Name, At) =>
  Row(Prefix + "island" + At, Name, `${[38, 16, 11, 9, 14, 12, 7, 5][At]}% of space`, "Island", { Symbol: [RectangleHorizontal, Square, Hexagon, Circle][At % 4] }, 1, At === 4 ? { stretch: 7 } : {}));
const UV = {
  Title: "UV sets",
  Subtitle: (Ctx) => Ctx.Collection ? `${Ctx.Collection.Name} · ${Ctx.Collection.Members.length} pieces` : `${Ctx.Selection?.Name || "Nothing selected"} · 2 channels`,
  Rows: (Ctx) =>
  {
    // A loaded UV layer (collection) lists only its pieces, each with its own channels and islands.
    if (Ctx.Collection)
      return Ctx.Collection.Members.flatMap((Piece) => [
        FolderRow("col:" + Piece.Name, Piece.Name, `${Piece.Category} · 2 channels`),
        ...UvRowsFor("piece:" + Piece.Name + "/"),
        ...IslandRowsFor("piece:" + Piece.Name + "/", Piece),
      ]);
    return [
      FolderRow("folder:channels", "Channels", "2 UV channels"),
      ...UvRowsFor(""),
      FolderRow("folder:islands", "Islands", "6 in UV0"),
      ...IslandRowsFor("", { Name: "selection" }),
    ];
  },
  Footer: [["USED", "82%"], ["OVERLAPS", "0"], ["STRETCH", "3% avg"]],
  Types: {
    Folder,
    Island,
    Channel: { Label: "UV channel", Sections: [Section("Channel", [Pick("size", "Texture size", ["512", "1024", "2048", "4096"], "2048"), Slide("margin", "Island margin", 0, 32, 4, "px"), Pick("pack", "Packing", ["Fast", "Tight", "Exact"], "Tight"), Flip("rotate", "Allow rotation", true, Repeat), Flip("lightmap", "Lightmap channel", false, Sun)])] },
  },
};

// ---------------------------------------------------------------------------------------------------- Material

const MaterialSlot = {
  Label: "Material slot",
  Hero: (Chosen, Read) => ({ Sphere: { Albedo: Read("albedo", Chosen.Start.albedo), Roughness: Read("roughness", Chosen.Start.roughness) / 100, Metallic: Read("metallic", Chosen.Start.metallic) / 100, Coat: Read("coat", Chosen.Start.coat ?? 0) / 100, Glow: Read("glow", Chosen.Start.glow ?? 0) }, Caption: Read("shading", "Standard") }),
  Tallies: (Chosen, Read) => [{ Text: Read("roughness", Chosen.Start.roughness), Unit: "%", Label: "ROUGHNESS" }, { Text: Read("metallic", Chosen.Start.metallic), Unit: "%", Label: "METALLIC" }],
  Sections: [
    Section("Surface", [Pick("shading", "Shading", ["Standard", "Car paint", "Glass", "Cloth"]), Tint("albedo", "Albedo", "#808080"), Slide("roughness", "Roughness", 0, 100, 50, "%"), Slide("metallic", "Metallic", 0, 100, 0, "%"), Slide("coat", "Clear coat", 0, 100, 0, "%"), Slide("normal", "Normal strength", 0, 200, 100, "%"), Slide("glow", "Glow", 0, 50, 0, "nits")]),
    Section("Options", [Flip("twoSided", "Two-sided", false, Layers), Flip("shadows", "Cast shadows", true, Sun), Flip("decals", "Takes decals", true, Image)]),
  ],
};
const Ball = (Albedo, Roughness, Metallic, Extra = {}) => ({ Start: { albedo: Albedo, roughness: Roughness, metallic: Metallic, ...Extra } });
const MaterialSlots = (Prefix) => [
  { ...Row(Prefix + "paint", "Body paint", "Car paint · slot 0", "Slot", { Sphere: true }, 0), ...Ball("#1d3c78", 22, 60, { coat: 100, shading: "Car paint" }) },
  { ...Row(Prefix + "glass", "Glass", "Glass · slot 1", "Slot", { Sphere: true }, 0), ...Ball("#8aa3b5", 2, 0, { shading: "Glass" }) },
  { ...Row(Prefix + "chrome", "Chrome trim", "Standard · slot 2", "Slot", { Sphere: true }, 0), ...Ball("#d8d8d8", 6, 100) },
  { ...Row(Prefix + "rubber", "Tyre rubber", "Standard · slot 3", "Slot", { Sphere: true }, 0), ...Ball("#1a1a1a", 88, 0) },
  { ...Row(Prefix + "lens", "Headlight lens", "Glass · slot 4", "Slot", { Sphere: true }, 0), ...Ball("#f4f1e6", 4, 0, { glow: 30, shading: "Glass" }) },
  { ...Row(Prefix + "fabric", "Interior fabric", "Cloth · slot 5", "Slot", { Sphere: true }, 0), ...Ball("#3b3833", 96, 0, { shading: "Cloth" }) },
].map((Each) => ({ ...Each, Start: { ...Each.Start } }));
const Material = {
  Title: "Material slots",
  Subtitle: (Ctx) => Ctx.Collection ? `${Ctx.Collection.Name} · ${Ctx.Collection.Members.length} pieces` : `${Ctx.Selection?.Name || "Nothing selected"} · 6 slots`,
  Rows: (Ctx) =>
  {
    if (Ctx.Collection)
      return Ctx.Collection.Members.flatMap((Piece) => [FolderRow("col:" + Piece.Name, Piece.Name, Piece.Meta), ...MaterialSlots("piece:" + Piece.Name + "/")]);
    return MaterialSlots("");
  },
  Footer: [["SLOTS", "6"], ["TEXTURES", "14"], ["SHADERS", "3"]],
  Types: { Slot: MaterialSlot },
};

// ---------------------------------------------------------------------------------------------------- Texture paint

const LayerBasics = Section("Layer", [Pick("blend", "Blend", ["Normal", "Multiply", "Overlay", "Screen"]), Slide("opacity", "Opacity", 0, 100, 100, "%")]);
// Channel targets: each channel its own card with its own properties (source, value, strength), as in the texture studio.
const LayerChannels = Section("Channel targets", [Cards()], "Each channel its own card");
const LayerHero = (Chosen, Read) => ({ Swatch: { ...Chosen.Swatch, Colour: Read("colour", Chosen.Start.colour ?? Chosen.Swatch.Colour) }, Caption: `${Read("blend", "Normal")} · ${Read("opacity", Chosen.Start.opacity ?? 100)}%` });
const LayerTallies = (Chosen, Read) => [{ Text: Read("opacity", Chosen.Start.opacity ?? 100), Unit: "%", Label: "OPACITY" }, { Text: ["chColour", "chRoughness", "chMetallic", "chHeight"].filter((Key, At) => Read(Key, At < 2 || !!Chosen.Start[Key])).length, Label: "CHANNELS" }];
const Layer = (Id, Name, Meta, Type, Swatch, Start, Depth = 0) => Row(Id, Name, Meta, Type, { Swatch }, Depth, Start);
const PaintLayers = (Prefix) => [
  Layer(Prefix + "mud", "Mud splatter", "Smart · Dirt mask", "Smart", { Pattern: "Splatter", Accent: "#8a6a45", Seed: 3 }, { colour: "#2b2723", opacity: 70, mask: "Dirt" }, 1),
  Layer(Prefix + "scratches", "Scratches", "Smart · Edge wear", "Smart", { Pattern: "Scratches", Accent: "#d8d8d8", Seed: 5 }, { colour: "#1d3c78", opacity: 85, mask: "Edge wear" }, 1),
  Layer(Prefix + "rust", "Rust", "Smart · Cavity", "Smart", { Pattern: "Patches", Accent: "#8a4a22", Seed: 9 }, { colour: "#5d5d5d", opacity: 40, mask: "Cavity", chHeight: true }, 1),
  Layer(Prefix + "stripes", "Racing stripes", "Decal · UV", "Decal", { Pattern: "Stripes", Accent: "#f2f2f2" }, { colour: "#1d3c78" }),
  Layer(Prefix + "coat", "Clear coat", "Fill · gloss", "Fill", { Pattern: "Coat" }, { colour: "#1d3c78", roughness: 4, chColour: false }),
  Layer(Prefix + "colour", "Body colour", "Fill · metallic flake", "Fill", { Pattern: "Flakes" }, { colour: "#1d3c78", roughness: 28, metallic: 60, chMetallic: true }),
];
const Paint = {
  Title: "Layers",
  Subtitle: (Ctx) => Ctx.Collection ? `${Ctx.Collection.Name} · ${Ctx.Collection.Members.length} pieces · top over bottom` : `Painting ${Ctx.Selection?.Name || "nothing"} · top paints over bottom`,
  Reorder: true,
  Rows: (Ctx) =>
  {
    // A loaded Paint layer lists only its pieces, each with its own copy of the layer stack.
    if (Ctx.Collection)
      return Ctx.Collection.Members.flatMap((Piece) => [FolderRow("col:" + Piece.Name, Piece.Name, Piece.Meta), ...PaintLayers("piece:" + Piece.Name + "/")]);
    return [
      FolderRow("folder:damage", "Damage", "3 smart layers"),
      ...PaintLayers(""),
    ];
  },
  Footer: [["TEXTURE", "2048"], ["CHANNELS", "4"], ["MEMORY", "96 MB"]],
  Types: {
    Folder: { Label: "Layer folder", Sections: [Section("Folder", [Pick("blend", "Blend", ["Through", "Normal", "Multiply"]), Slide("opacity", "Opacity", 0, 100, 100, "%"), Flip("visible", "Visible", true, Eye), Flip("locked", "Locked", false, Lock)])] },
    Fill: { Label: "Fill layer", Hero: LayerHero, Tallies: LayerTallies, Sections: [LayerBasics, Section("Fill", [Tint("colour", "Colour", "#1d3c78"), Slide("roughness", "Roughness", 0, 100, 40, "%"), Slide("metallic", "Metallic", 0, 100, 0, "%"), Slide("tiling", "Tiling", 0.1, 16, 1, "×", 0.1)]), LayerChannels] },
    Smart: { Label: "Smart layer", Hero: LayerHero, Tallies: LayerTallies, Sections: [LayerBasics, Section("Mask", [Pick("mask", "Generator", ["Edge wear", "Cavity", "Dirt", "Height"]), Slide("spread", "Spread", 0, 100, 45, "%"), Slide("contrast", "Contrast", 0, 100, 60, "%"), Slide("seed", "Seed", 0, 999, 42), Flip("invert", "Invert", false, Repeat)], "Painted from the piece's shape"), Section("Fill", [Tint("colour", "Colour", "#5d5d5d"), Slide("roughness", "Roughness", 0, 100, 80, "%")]), LayerChannels] },
    Decal: { Label: "Decal layer", Hero: LayerHero, Tallies: LayerTallies, Sections: [LayerBasics, Section("Decal", [Pick("projection", "Projection", ["UV", "Planar", "Triplanar"]), Slide("scale", "Scale", 10, 400, 100, "%"), Slide("rotation", "Rotation", -180, 180, 0, "°"), Slide("offset", "Offset", -100, 100, 0, "%"), Tint("colour", "Under colour", "#1d3c78")]), LayerChannels] },
  },
};

// ---------------------------------------------------------------------------------------------------- Texture baking

const BakeOutputs = (Prefix) => [
  Row(Prefix + "normal", "Normal", "2048 · done", "Output", { Symbol: Layers }, 0),
  Row(Prefix + "occlusion", "Occlusion", "2048 · done", "Output", { Symbol: Circle }, 0, { samples: 128 }),
  Row(Prefix + "curvature", "Curvature", "2048 · done", "Output", { Symbol: Activity }, 0),
  Row(Prefix + "thickness", "Thickness", "1024 · queued", "Output", { Symbol: ScanLine }, 0, { size: "1024" }),
  Row(Prefix + "edge", "Edge wear", "2048 · queued", "Output", { Symbol: Scissors }, 0),
  Row(Prefix + "position", "Position", "1024 · off", "Output", { Symbol: Target }, 0, { include: false, size: "1024" }),
];
const Bake = {
  Title: "Bake outputs",
  Subtitle: (Ctx) => Ctx.Collection ? `${Ctx.Collection.Name} · ${Ctx.Collection.Members.length} pieces` : `${Ctx.Selection?.Name || "Nothing selected"} · high to low`,
  Rows: (Ctx) =>
  {
    if (Ctx.Collection)
      return Ctx.Collection.Members.flatMap((Piece) => [FolderRow("col:" + Piece.Name, Piece.Name, Piece.Meta), ...BakeOutputs("piece:" + Piece.Name + "/")]);
    return BakeOutputs("");
  },
  Footer: [["DONE", "3 of 6"], ["TIME", "41 s"], ["RAYS", "1.2 G"]],
  Types: { Output: { Label: "Bake output", Tallies: (Chosen, Read) => [{ Text: Read("size", "2048"), Unit: "px", Label: "SIZE" }, { Text: Read("samples", 64), Label: "SAMPLES" }], Sections: [Section("Output", [Pick("size", "Resolution", ["512", "1024", "2048", "4096"], "2048"), Slide("samples", "Samples", 1, 512, 64), Slide("distance", "Ray distance", 0.01, 2, 0.15, "m", 0.01), Slide("spread", "Spread", 0, 180, 160, "°"), Pick("format", "Format", ["PNG 8", "PNG 16", "EXR 32"]), Flip("include", "Include in export", true, Image), Flip("denoise", "Denoise", true, Sparkles)])] } },
};

// ---------------------------------------------------------------------------------------------------- Physics

const Physics = {
  Title: "Bodies · constraints",
  Subtitle: (Ctx) => `${Ctx.Level.Name} · 6 bodies · 5 constraints`,
  Tallies: [{ Label: "Bodies", Count: (Rows) => Rows.filter((Each) => Each.Type === "Body").length, Lit: true }, { Label: "Constraints", Count: (Rows) => Rows.filter((Each) => Each.Type === "Constraint").length }],
  Rows: () => [
    FolderRow("folder:bodies", "Bodies", "6 bodies"),
    Row("chassis", "Chassis", "Dynamic · 1 180 kg", "Body", { Picture: "Body" }, 1, { mass: 1180 }),
    Row("wheelFL", "Wheel front left", "Dynamic · 22 kg", "Body", { Picture: "Tyre" }, 1, { mass: 22, shape: "Cylinder" }),
    Row("wheelFR", "Wheel front right", "Dynamic · 22 kg", "Body", { Picture: "Tyre" }, 1, { mass: 22, shape: "Cylinder" }),
    Row("wheelRL", "Wheel rear left", "Dynamic · 22 kg", "Body", { Picture: "Tyre" }, 1, { mass: 22, shape: "Cylinder" }),
    Row("wheelRR", "Wheel rear right", "Dynamic · 22 kg", "Body", { Picture: "Tyre" }, 1, { mass: 22, shape: "Cylinder" }),
    Row("ground", "Ground", "Static · terrain", "Body", { Picture: "Ground" }, 1, { body: "Static", shape: "Terrain", mass: 0 }),
    FolderRow("folder:constraints", "Constraints", "5 constraints"),
    Row("springFL", "Suspension front", "Spring · 35 kN/m", "Constraint", { Picture: "Spring" }, 1, { joint: "Spring" }),
    Row("springRR", "Suspension rear", "Spring · 32 kN/m", "Constraint", { Picture: "Spring" }, 1, { joint: "Spring", stiffness: 32000 }),
    Row("steer", "Steering", "Hinge · ±38°", "Constraint", { Picture: "Hinge" }, 1, { joint: "Hinge", upper: 38, lower: -38 }),
    Row("drive", "Driveshaft", "Motor · 420 N·m", "Constraint", { Picture: "Spin" }, 1, { joint: "Motor" }),
    Row("tow", "Tow rope", "Rope · 6 m", "Constraint", { Picture: "Tether" }, 1, { joint: "Rope" }),
  ],
  Footer: [["STEP", "120 Hz"], ["SLEEPING", "2"], ["CONTACTS", "18"]],
  Types: {
    Folder,
    Body: {
      Label: "Rigid body",
      Hero: (Chosen) => ({ Picture: Chosen.Picture }),
      Tallies: (Chosen, Read) => [{ Text: Read("body", "Dynamic"), Label: "BODY" }, { Text: Math.round(Read("mass", 100)).toLocaleString(), Unit: "kg", Label: "MASS" }],
      Sections: [Section("Body", [Pick("body", "Body", ["Static", "Dynamic", "Kinematic"], "Dynamic"), Slide("mass", "Mass", 0, 5000, 100, "kg", 1), Slide("friction", "Friction", 0, 2, 0.8, "", 0.01), Slide("bounce", "Bounce", 0, 1, 0.1, "", 0.01), Slide("damping", "Linear damping", 0, 5, 0.05, "", 0.01)]), Section("Collider", [Pick("shape", "Shape", ["Convex", "Box", "Cylinder", "Terrain"], "Convex"), Flip("sleep", "Can sleep", true, Moon), Flip("ccd", "Continuous", false, Zap), Flip("trigger", "Trigger only", false, Target)])],
    },
    Constraint: {
      Label: "Constraint",
      Hero: (Chosen) => ({ Picture: Chosen.Picture, Small: true }),
      Tallies: (Chosen, Read) => [{ Text: Read("joint", "Spring"), Label: "JOINT" }, { Text: Math.round(Read("stiffness", 35000) / 1000), Unit: "kN/m", Label: "STIFFNESS" }],
      Sections: [Section("Joint", [Pick("joint", "Joint", ["Hinge", "Spring", "Motor", "Rope"], "Spring"), Slide("stiffness", "Stiffness", 0, 200000, 35000, "N/m", 500), Slide("damping", "Damping", 0, 10000, 2400, "N·s/m", 50), Slide("lower", "Lower limit", -180, 0, -45, "°"), Slide("upper", "Upper limit", 0, 180, 45, "°"), Slide("breaks", "Break force", 0, 100000, 0, "N", 100)]), Section("Options", [Flip("collide", "Linked collide", false, Shield), Flip("limits", "Show limits", true, Eye)])],
    },
  },
};

// ---------------------------------------------------------------------------------------------------- Audio

const Audio = {
  Title: "Sound sources",
  Subtitle: (Ctx) => `${Ctx.Level.Name} · 3 sources · 3 zones`,
  Rows: () => [
    FolderRow("folder:sources", "Sources", "3 sources"),
    Row("engine", "Engine loop", "Point · follows hatchback", "Source", { Symbol: Speaker }),
    Row("squeal", "Tyre squeal", "Point · on slip", "Source", { Symbol: AudioLines }, 1, { volume: -6, loop: false }),
    Row("gravel", "Gravel crunch", "Point · on surface", "Source", { Symbol: Footprints }, 1, { volume: -9 }),
    FolderRow("folder:zones", "Zones", "3 zones"),
    Row("crowd", "Crowd", "Ambient · grandstand", "Zone", { Symbol: Users }),
    Row("windzone", "Wind ambience", "Ambient · whole level", "Zone", { Symbol: Wind }, 1, { reverb: 0 }),
    Row("tunnel", "Tunnel reverb", "Reverb · 1.8 s", "Zone", { Symbol: Waves }, 1, { reverb: 80 }),
    Row("receiver", "Receiver", "Follows camera", "Receiver", { Symbol: Ear }, 0),
  ],
  Footer: [["VOICES", "12 / 64"], ["PEAK", "−4 dB"], ["BUS", "Master"]],
  Types: {
    Folder,
    Source: { Label: "Sound source", Tallies: (Chosen, Read) => [{ Text: Read("volume", 0), Unit: "dB", Label: "VOLUME" }, { Text: Read("outer", 40), Unit: "m", Label: "REACH" }], Sections: [Section("Playback", [Slide("volume", "Volume", -60, 12, 0, "dB"), Slide("pitch", "Pitch", 0.25, 4, 1, "×", 0.05), Pick("bus", "Bus", ["Vehicles", "World", "Music", "Voice"]), Flip("loop", "Loop", true, Repeat), Flip("doppler", "Doppler", true, Activity)]), Section("Reach", [Slide("inner", "Inner radius", 0, 50, 2, "m"), Slide("outer", "Outer radius", 1, 500, 40, "m"), Pick("curve", "Falloff", ["Inverse", "Linear", "Logarithmic"])])] },
    Zone: { Label: "Sound zone", Sections: [Section("Zone", [Slide("volume", "Volume", -60, 12, -12, "dB"), Slide("blend", "Edge blend", 0, 50, 8, "m"), Slide("reverb", "Reverb", 0, 100, 20, "%"), Flip("occlude", "Occlusion", true, Shield)])] },
    Receiver: { Label: "Receiver", Sections: [Section("Receiver", [Flip("follow", "Follow camera", true, Eye), Slide("height", "Ear height", 0, 3, 1.2, "m", 0.1), Slide("width", "Stereo width", 0, 200, 100, "%")])] },
  },
};

// ---------------------------------------------------------------------------------------------------- Forces · Fluid

const Field = { Label: "Force field", Tallies: (Chosen, Read) => [{ Text: Read("strength", 25), Unit: "N", Label: "STRENGTH" }, { Text: Read("turbulence", 20), Unit: "%", Label: "TURBULENCE" }], Sections: [Transform, Section("Field", [Slide("strength", "Strength", 0, 200, 25, "N"), Slide("direction", "Direction", 0, 360, 250, "°"), Slide("turbulence", "Turbulence", 0, 100, 20, "%"), Slide("seed", "Seed", 0, 999, 7), Pick("falloff", "Falloff", ["None", "Linear", "Squared"], "Linear"), Pick("bounds", "Bounds", ["Box", "Sphere", "Cylinder", "Endless"])])] };
const Forces = {
  Title: "Force fields",
  Subtitle: (Ctx) => `${Ctx.Level.Name} · 4 fields`,
  Rows: () => [
    Row("crosswind", "Crosswind", "Wind · 38 N · gusting", "Field", { Symbol: Wind }, 0, { strength: 38 }),
    Row("devil", "Dust devil", "Swirl · 12 m", "Field", { Symbol: Tornado }, 0, { strength: 60, bounds: "Cylinder" }),
    Row("exhaust", "Exhaust push", "Push · 3 m", "Field", { Symbol: MoveUpRight }, 0, { strength: 8, bounds: "Sphere" }),
    Row("well", "Gravity well", "Attractor · off", "Field", { Symbol: Target }, 0, { strength: 120, bounds: "Sphere" }),
  ],
  Footer: [["FIELDS", "4"], ["SAMPLES", "32³"], ["SEED", "7"]],
  Types: { Field },
};
const Fluid = {
  Title: "Fluid setup",
  Subtitle: (Ctx) => `${Ctx.Level.Name} · 1 container`,
  Rows: () => [
    Row("basin", "Harbour basin", "0.1 m voxels · open top", "Container", { Symbol: Box }, 0),
    Row("drain", "Storm drain", "Inlet · 20 L/s", "Source", { Symbol: ArrowDown }),
    Row("overflow", "Overflow", "Outlet", "Source", { Symbol: ArrowUp }, 1, { rate: 12 }),
    Row("pillar", "Quay pillar", "Obstacle", "Obstacle", { Symbol: Square }),
    Row("funnel", "Ferry funnel", "Smoke · 900 K", "Gas", { Symbol: CloudFog }),
    Row("flare", "Signal flare", "Fire · 1 800 K", "Gas", { Symbol: Flame }, 1, { temperature: 1800 }),
  ],
  Footer: [["VOXELS", "4.1 M"], ["STEP", "18 ms"], ["CACHED", "240 f"]],
  Types: {
    Container: { Label: "Container", Sections: [Section("Container", [Slide("voxel", "Voxel size", 0.01, 1, 0.1, "m", 0.01), Pick("walls", "Walls", ["Closed", "Open top", "Open"], "Open top"), Slide("viscosity", "Viscosity", 0, 100, 5, "%"), Slide("tension", "Surface tension", 0, 100, 20, "%"), Flip("foam", "Foam", true, Waves)])] },
    Source: { Label: "Fluid source", Sections: [Transform, Section("Inflow", [Slide("rate", "Rate", 0, 100, 20, "L/s"), Slide("speed", "Speed", 0, 20, 3, "m/s", 0.1), Flip("surface", "From surface", false, Layers)])] },
    Obstacle: { Label: "Obstacle", Sections: [Transform, Section("Obstacle", [Slide("friction", "Friction", 0, 1, 0.3, "", 0.01), Flip("moving", "Moves", false, Activity)])] },
    Gas: { Label: "Gas source", Sections: [Transform, Section("Gas", [Slide("temperature", "Temperature", 0, 3000, 900, "K", 10), Slide("density", "Density", 0, 100, 40, "%"), Slide("buoyancy", "Buoyancy", 0, 10, 2, "", 0.1), Slide("dissipate", "Dissipation", 0, 100, 25, "%")])] },
  },
};

// ---------------------------------------------------------------------------------------------------- Foliage (procedural plants)

const Seasons = Pick("season", "Season", ["Spring", "Summer", "Autumn", "Winter"], "Summer");
const PlantTallies = (Chosen, Read) => [{ Text: Read("height", Chosen.Start.height).toFixed(1), Unit: "m", Label: "HEIGHT" }, { Text: Chosen.Start.placed, Label: "PLACED" }, { Text: Math.round(Read("density", 35)), Unit: "%", Label: "DENSITY" }, { Text: Read("seed", 1), Label: "SEED" }];
const Scatter = Section("Scatter", [Slide("density", "Density", 0, 100, 35, "%"), Slide("spacing", "Min spacing", 0.1, 20, 2, "m", 0.1), Slide("slope", "Slope limit", 0, 90, 35, "°"), Slide("jitter", "Size jitter", 0, 100, 25, "%"), Flip("align", "Align to slope", false, Mountain), Flip("collide", "Collides", true, Shield)]);
const Sway = Section("Wind", [Slide("sway", "Sway", 0, 100, 40, "%"), Slide("stiffness", "Stiffness", 0, 100, 55, "%")]);
const Species = (Id, Name, Meta, Form, Picture, Start) => Row(Id, Name, Meta, Form === "Rock" ? "Rock" : "Plant", { Picture, Form }, 1, Start);
const Foliage = {
  Title: "Plants",
  Subtitle: (Ctx) => `${Ctx.Level.Name} · 7 species · procedural`,
  Tallies: [{ Label: "Species", Count: (Rows) => Rows.filter((Each) => !Each.Folder && Each.Type !== "Zone").length, Lit: true }, { Label: "Zones", Count: (Rows) => Rows.filter((Each) => Each.Type === "Zone").length }],
  Rows: () => [
    FolderRow("folder:species", "Species", "7 procedural species"),
    Species("pine", "Pine", "Conifer · 1 240 placed", "Conical", "Pine", { height: 14, levels: 3, angle: 72, forks: 2, droop: 35, leaves: 70, leafSize: 4, placed: "1 240", trunk: 0.4 }),
    Species("oak", "Oak", "Broadleaf · 310 placed", "Round", "Oak", { height: 11, levels: 5, angle: 34, forks: 2, droop: 10, leaves: 75, leafSize: 6, placed: "310", trunk: 0.7 }),
    Species("shrub", "Shrub", "Bush · 8 900 placed", "Bush", "Shrub", { height: 1.4, levels: 4, angle: 40, forks: 3, droop: 5, leaves: 85, leafSize: 4, placed: "8 900", trunk: 0.08 }),
    Species("grass", "Grass", "Clump · 210 k placed", "Grass", "Grass", { height: 0.6, blades: 26, bend: 40, leaves: 60, placed: "210 k" }),
    Species("fern", "Fern", "Clump · 4 100 placed", "Fern", "Fern", { height: 0.9, fronds: 9, bend: 55, leaves: 80, leafSize: 4, placed: "4 100" }),
    Species("flowers", "Wildflowers", "Clump · 12 k placed", "Flowers", "Wildflowers", { height: 0.5, blades: 7, bend: 20, leaves: 50, leafSize: 5, placed: "12 k", petal: "#f2f2f2" }),
    Species("rocks", "Rocks", "Scatter · 2 600 placed", "Rock", "Rocks", { height: 1.2, count: 4, roundness: 70, cracks: 20, moss: 30, placed: "2 600" }),
    FolderRow("folder:zones", "Scatter zones", "3 zones"),
    Row("hillside", "Hillside mix", "Pine 60% · Oak 25% · Shrub 15%", "Zone", { Symbol: Mountain }),
    Row("verge", "Track verge", "Grass 80% · Wildflowers 20%", "Zone", { Symbol: Route }, 1, { width: 6 }),
    Row("planters", "Pit lane planters", "Shrub · Fern", "Zone", { Symbol: Grid2x2 }, 1, { width: 2 }),
  ],
  Footer: [["INSTANCES", "238 k"], ["GPU", "1.9 ms"], ["SEASON", "Summer"]],
  Types: {
    Folder,
    Plant: {
      Label: "Procedural plant",
      Hero: (Chosen) => ({ Plant: Chosen.Form }),
      Tallies: PlantTallies,
      SectionsOf: (Chosen) =>
      {
        const Form = Chosen.Form;
        const Growth = Form === "Grass" || Form === "Flowers"
          ? Section("Growth", [Slide("height", "Height", 0.1, 2, 0.6, "m", 0.05), Slide("blades", Form === "Flowers" ? "Stems" : "Blades", 3, 60, 26), Slide("bend", "Bend", 0, 100, 40, "%")], "Drives the preview above")
          : Form === "Fern"
            ? Section("Growth", [Slide("height", "Height", 0.2, 2.5, 0.9, "m", 0.05), Slide("fronds", "Fronds", 3, 20, 9), Slide("bend", "Arch", 0, 100, 55, "%")], "Drives the preview above")
            : Section("Growth", [Slide("height", "Height", 0.3, 40, 11, "m", 0.1), Slide("trunk", "Trunk width", 0.02, 2, 0.5, "m", 0.01), Slide("levels", "Branch levels", 1, 6, 4), Slide("forks", "Branches per fork", 1, 4, 2), Slide("angle", "Branch angle", 5, 90, 35, "°"), Slide("droop", "Droop", 0, 100, 15, "%")], "Drives the preview above");
        const Leaves = Form === "Grass"
          ? Section("Colour", [Seasons, Slide("leaves", "Dry tips", 0, 100, 30, "%")])
          : Section(Form === "Flowers" ? "Petals" : "Leaves", [Seasons, Slide("leaves", Form === "Flowers" ? "Petal density" : "Leaf density", 0, 100, 70, "%"), Slide("leafSize", Form === "Flowers" ? "Petal size" : "Leaf size", 1, 12, 5, "", 0.5), ...(Form === "Flowers" ? [Tint("petal", "Petal colour", "#f2f2f2")] : [])]);
        return [Growth, Leaves, Section("Variation", [Slide("seed", "Seed", 1, 999, 1), Slide("variety", "Variety", 0, 100, 35, "%")]), Scatter, Sway];
      },
    },
    Rock: {
      Label: "Procedural rock",
      Hero: () => ({ Plant: "Rock" }),
      Tallies: (Chosen, Read) => [{ Text: Read("height", 1.2).toFixed(1), Unit: "m", Label: "SIZE" }, { Text: Chosen.Start.placed, Label: "PLACED" }],
      Sections: [Section("Shape", [Slide("height", "Size", 0.1, 6, 1.2, "m", 0.1), Slide("count", "Stones per cluster", 1, 8, 4), Slide("roundness", "Roundness", 0, 100, 70, "%"), Slide("cracks", "Cracks", 0, 100, 20, "%"), Slide("moss", "Moss", 0, 100, 30, "%"), Slide("seed", "Seed", 1, 999, 1)], "Drives the preview above"), Scatter],
    },
    Zone: { Label: "Scatter zone", Sections: [Section("Zone", [Slide("width", "Brush width", 1, 50, 12, "m"), Slide("density", "Density", 0, 100, 50, "%"), Slide("blend", "Edge blend", 0, 100, 30, "%"), Flip("roads", "Avoid roads", true, Route), Flip("water", "Avoid water", true, Droplets)])] },
  },
};

// ---------------------------------------------------------------------------------------------------- Hair · Landscape · Spline · LOD

const Hair = {
  Title: "Grooms",
  Subtitle: () => "Driver · cabin · 4 grooms",
  Rows: () => [
    Row("hair", "Driver hair", "62 k strands", "Groom", { Symbol: Waves }, 0),
    Row("beard", "Driver beard", "18 k strands", "Groom", { Symbol: Waves }, 0, { length: 1.2, curl: 40 }),
    Row("seat", "Sheepskin seat cover", "240 k strands", "Groom", { Symbol: Layers }, 0, { length: 3, frizz: 50, colour: "#d9d2c3" }),
    Row("dice", "Fluffy dice", "30 k strands", "Groom", { Symbol: Box }, 0, { length: 2, colour: "#f2f2f2", frizz: 70 }),
  ],
  Footer: [["STRANDS", "350 k"], ["GUIDES", "2.4 k"], ["LOD", "Auto"]],
  Types: { Groom: { Label: "Groom", Tallies: (Chosen, Read) => [{ Text: Read("length", 6).toFixed(1), Unit: "cm", Label: "LENGTH" }, { Text: Read("curl", 10), Unit: "%", Label: "CURL" }], Sections: [Section("Strands", [Slide("length", "Length", 0.2, 40, 6, "cm", 0.1), Slide("thickness", "Thickness", 10, 200, 70, "µm"), Slide("clump", "Clump", 0, 100, 30, "%"), Slide("curl", "Curl", 0, 100, 10, "%"), Slide("frizz", "Frizz", 0, 100, 15, "%"), Tint("colour", "Colour", "#3a2a20")]), Section("Dynamics", [Slide("stiffness", "Stiffness", 0, 100, 50, "%"), Slide("gravity", "Gravity", 0, 200, 100, "%"), Flip("collide", "Collides", true, Shield)])] } },
};

const Landscape = {
  Title: "Terrain",
  Subtitle: (Ctx) => `${Ctx.Level.Name} · 4 tiles · 4 layers`,
  Rows: () => [
    FolderRow("folder:tiles", "Tiles", "4 tiles · 1009²"),
    Row("t00", "Tile 0 · 0", "1009² · edited", "Tile", { Picture: "Ground" }),
    Row("t10", "Tile 1 · 0", "1009²", "Tile", { Picture: "Ground" }),
    Row("t01", "Tile 0 · 1", "1009²", "Tile", { Picture: "Ground" }),
    Row("t11", "Tile 1 · 1", "1009² · edited", "Tile", { Picture: "Ground" }),
    FolderRow("folder:layers", "Paint layers", "4 layers"),
    Row("sand", "Sand", "Tiling 4 m", "TerrainLayer", { Swatch: { Pattern: "Splatter", Accent: "#e6d3a8", Seed: 2 } }, 1, { colour: "#c9b07c" }),
    Row("gravel", "Gravel", "Tiling 2 m · slope < 20°", "TerrainLayer", { Swatch: { Pattern: "Splatter", Accent: "#9a9a9a", Seed: 8 } }, 1, { colour: "#6b6660" }),
    Row("rock", "Rock", "Tiling 8 m · slope > 35°", "TerrainLayer", { Swatch: { Pattern: "Scratches", Accent: "#b5b0a8", Seed: 4 } }, 1, { colour: "#5a5650" }),
    Row("drygrass", "Dry grass", "Tiling 3 m", "TerrainLayer", { Swatch: { Pattern: "Scratches", Accent: "#c4b26a", Seed: 6 } }, 1, { colour: "#7d7140" }),
    FolderRow("folder:paths", "Paths", "2 paths"),
    Row("road", "Racing line road", "9 m · flattened", "Path", { Symbol: Route }),
    Row("river", "Dry riverbed", "14 m · carved", "Path", { Symbol: Droplets }, 1, { width: 14, flatten: 30 }),
  ],
  Footer: [["SIZE", "2 × 2 km"], ["HEIGHT", "0–412 m"], ["LAYERS", "4"]],
  Types: {
    Folder,
    Tile: { Label: "Terrain tile", Hero: () => ({ Picture: "Ground" }), Sections: [Section("Tile", [Pick("resolution", "Resolution", ["505", "1009", "2017"], "1009"), Slide("height", "Height scale", 1, 2000, 400, "m"), Flip("collide", "Collides", true, Shield), Flip("locked", "Locked", false, Lock)])] },
    TerrainLayer: { Label: "Paint layer", Hero: (Chosen, Read) => ({ Swatch: { ...Chosen.Swatch, Colour: Read("colour", Chosen.Start.colour) } }), Sections: [Section("Layer", [Tint("colour", "Tint", "#7d7140"), Slide("tiling", "Tiling", 0.5, 32, 4, "m", 0.5), Slide("sharpness", "Blend sharpness", 0, 100, 60, "%"), Slide("slopeMin", "Slope from", 0, 90, 0, "°"), Slide("slopeMax", "Slope to", 0, 90, 90, "°"), Flip("height", "Height blend", true, Mountain)])] },
    Path: { Label: "Path", Sections: [Section("Path", [Slide("width", "Width", 2, 40, 9, "m"), Slide("flatten", "Flatten", 0, 100, 80, "%"), Slide("shoulder", "Shoulder", 0, 20, 3, "m"), Flip("carve", "Carve", true, Scissors)])] },
  },
};

const Spline = {
  Title: "Splines",
  Subtitle: (Ctx) => `${Ctx.Level.Name} · 5 splines`,
  Rows: () => [
    Row("line", "Racing line", "6.2 km · closed · 84 points", "Spline", { Symbol: Curve }, 0, { closed: true, profile: "Road" }),
    Row("pit", "Pit lane", "640 m · 12 points", "Spline", { Symbol: Route }, 0, { profile: "Road", width: 7 }),
    Row("barrier", "Barrier run", "1.1 km · posts every 3 m", "Spline", { Symbol: BrickWall }, 0, { profile: "Barrier", width: 1 }),
    Row("cable", "Power cable", "380 m · sag 2 m", "Spline", { Symbol: Cable }, 0, { profile: "Cable", width: 0.1 }),
    Row("kerb", "Kerb strip", "420 m", "Spline", { Symbol: Activity }, 0, { profile: "Kerb", width: 1.2 }),
  ],
  Footer: [["POINTS", "131"], ["LENGTH", "8.7 km"], ["CLOSED", "1"]],
  Types: { Spline: { Label: "Spline", Tallies: (Chosen, Read) => [{ Text: Read("width", 12), Unit: "m", Label: "WIDTH" }, { Text: Read("profile", "Road"), Label: "PROFILE" }], Sections: [Section("Spline", [Pick("profile", "Profile", ["Road", "Barrier", "Cable", "Kerb"]), Slide("width", "Width", 0.1, 40, 12, "m", 0.1), Slide("resolution", "Resolution", 1, 64, 16), Slide("twist", "Twist", -180, 180, 0, "°"), Flip("closed", "Closed", false, Repeat), Flip("ground", "Follow ground", true, Magnet)])] } },
};

const Lod = {
  Title: "Levels of detail",
  Subtitle: (Ctx) => `${Ctx.Selection?.Name || "Nothing selected"} · 5 levels`,
  Rows: () => [
    Row("lod0", "LOD 0", "182 k tris · source", "Level", { Symbol: Gem }, 0, { reduction: 0, screen: 100 }),
    Row("lod1", "LOD 1", "64 k tris · 35%", "Level", { Symbol: Layers }, 0, { reduction: 65, screen: 50 }),
    Row("lod2", "LOD 2", "22 k tris · 12%", "Level", { Symbol: Layers }, 0, { reduction: 88, screen: 25 }),
    Row("lod3", "LOD 3", "6 k tris · 3%", "Level", { Symbol: Layers }, 0, { reduction: 97, screen: 10 }),
    Row("impostor", "Impostor", "16 views · 512", "Level", { Symbol: Image }, 0, { reduction: 100, screen: 3 }),
  ],
  Footer: [["CLUSTERS", "1 422"], ["ERROR", "1 px"], ["MEMORY", "14 MB"]],
  Types: { Level: { Label: "Level of detail", Tallies: (Chosen, Read) => [{ Text: Read("screen", 50), Unit: "%", Label: "SCREEN SIZE" }, { Text: Read("reduction", 50), Unit: "%", Label: "REDUCED" }], Sections: [Section("Level", [Slide("screen", "Screen size", 1, 100, 50, "%"), Slide("reduction", "Reduction", 0, 100, 50, "%"), Slide("error", "Max error", 0.1, 8, 1, "px", 0.1), Flip("normals", "Keep normals", true, Activity), Flip("uv", "Keep UV seams", true, Grid2x2)])] } },
};

// ---------------------------------------------------------------------------------------------------- Pattern · Stamp

const PatternLayer = (Id, Name, Meta, Swatch, Start) => Row(Id, Name, Meta, "Pattern", { Swatch }, 0, Start);
const PatternTallies = (Chosen, Read) => [{ Text: Read("tilesX", Chosen.Start.tilesX ?? 2) + " × " + Read("tilesY", Chosen.Start.tilesY ?? 2), Label: "TILING" }, { Text: Read("opacity", Chosen.Start.opacity ?? 100), Unit: "%", Label: "OPACITY" }];
const Pattern = {
  Title: "Pattern layers",
  Subtitle: (Ctx) => `${Ctx.Selection?.Name || "Nothing selected"} · motif stack`,
  Reorder: true,
  Rows: () => [
    PatternLayer("weave", "Weave base", "Weave · 2 × 2", { Pattern: "Weave", Colour: "#3a4048", Accent: "#8d97a3", Seed: 4 }, { tilesX: 2, tilesY: 2, colourA: "#8d97a3", colourB: "#3a4048" }),
    PatternLayer("tiles", "Geometric tiles", "Tiles · 4 × 4", { Pattern: "Tiles", Colour: "#31404f", Accent: "#c4aa7a", Seed: 6 }, { tilesX: 4, tilesY: 4, motif: "Tiles", rotation: 45, colourA: "#c4aa7a", colourB: "#31404f", opacity: 80 }),
    PatternLayer("stripes", "Accent stripes", "Stripes · diagonal", { Pattern: "Stripes", Colour: "#1d3c78", Accent: "#f2f2f2", Seed: 2 }, { tilesX: 2, tilesY: 1, rotation: -20, colourA: "#f2f2f2", colourB: "#1d3c78", opacity: 90 }),
    PatternLayer("grain", "Grain overlay", "Noise · subtle", { Pattern: "Splatter", Colour: "#2c2c2c", Accent: "#9a9a9a", Seed: 11 }, { tilesX: 1, tilesY: 1, opacity: 25, blend: "Overlay" }),
  ],
  Footer: [["TILE", "2 × 2"], ["MOTIFS", "18"], ["SIZE", "2048"]],
  Types: {
    Pattern: {
      Label: "Pattern layer",
      Hero: LayerHero,
      Tallies: PatternTallies,
      Sections: [
        Section("Layer", [Pick("blend", "Blend", ["Normal", "Multiply", "Overlay", "Screen"]), Slide("opacity", "Opacity", 0, 100, 100, "%")]),
        Section("Motif", [Pick("motif", "Motif", ["Weave", "Tiles", "Braid", "Lattice", "Stripes"], "Weave"), Pick("symmetry", "Symmetry", ["None", "Mirror", "Pinwheel", "Brick"]), Slide("rotation", "Rotation", -180, 180, 0, "°")], "Procedural, resolution-free"),
        Section("Colours", [Tint("colourA", "Motif colour", "#8d97a3"), Tint("colourB", "Ground colour", "#3a4048")]),
        Section("Tiling", [Slide("tilesX", "Tiles across", 1, 16, 2), Slide("tilesY", "Tiles down", 1, 16, 2), Slide("offset", "Offset", -100, 100, 0, "%"), Flip("mirror", "Mirror alternate tiles", false, Repeat)]),
      ],
    },
  },
};

const StampBasics = Section("Stroke", [Slide("radius", "Stamp size", 1, 300, 60, "px"), Slide("strength", "Strength", 0, 100, 80, "%"), Slide("angle", "Stamp angle", 0, 360, 0, "°"), Slide("spacing", "Spacing", 1, 200, 25, "%")], "The mark each dab leaves");
const StampChannels = Section("Channels", [Flip("chColour", "Colour", true, Droplets), Flip("chRoughness", "Roughness", false, Activity), Flip("chHeight", "Height", false, Mountain)], "What the stamp paints into");
const Stamp = {
  Title: "Stamp library",
  Subtitle: (Ctx) => `${Ctx.Selection?.Name || "Nothing selected"} · 6 stamps`,
  Rows: () => [
    Row("round", "Round soft", "Soft edge · 60 px", "Stamp", { Swatch: { Pattern: "Splatter", Colour: "#3a3a3a", Accent: "#d9d9d9", Seed: 3 } }, 0),
    Row("square", "Square hard", "Hard edge · 48 px", "Stamp", { Swatch: { Pattern: "Tiles", Colour: "#3a3a3a", Accent: "#d9d9d9", Seed: 5 } }, 0, { radius: 48, hardness: 100, roundness: 0 }),
    Row("star", "Star", "5 points · sharp", "Stamp", { Swatch: { Pattern: "Patches", Colour: "#3a3a3a", Accent: "#d79564", Seed: 7 } }, 0, { sides: 5, hardness: 90 }),
    Row("splatter", "Splatter", "Random droplets", "Stamp", { Swatch: { Pattern: "Splatter", Colour: "#3a3a3a", Accent: "#c4aa7a", Seed: 9 } }, 0, { jitter: 60, hardness: 30 }),
    Row("tread", "Tread block", "Tyre groove", "Stamp", { Swatch: { Pattern: "Scratches", Colour: "#1a1a1a", Accent: "#5d5d5d", Seed: 12 } }, 0, { angle: 90, hardness: 85 }),
    Row("custom", "Custom image", "Imported PNG", "Stamp", { Symbol: Image }, 0, { source: "Texture" }),
  ],
  Footer: [["STAMPS", "6"], ["SPACING", "25%"], ["CHANNELS", "3"]],
  Types: {
    Stamp: {
      Label: "Stamp",
      Hero: (Chosen, Read) => Chosen.Swatch ? { Swatch: { ...Chosen.Swatch, Accent: Read("colour", Chosen.Start.colour || "#d9d9d9") } } : null,
      Tallies: (Chosen, Read) => [{ Text: Read("radius", Chosen.Start.radius ?? 60), Unit: "px", Label: "SIZE" }, { Text: Read("strength", Chosen.Start.strength ?? 80), Unit: "%", Label: "STRENGTH" }],
      Sections: [
        StampBasics,
        Section("Shape", [Slide("hardness", "Edge hardness", 0, 100, 70, "%"), Slide("roundness", "Roundness", 0, 100, 100, "%"), Slide("sides", "Sides", 3, 12, 5), Slide("jitter", "Scatter jitter", 0, 100, 10, "%")]),
        Section("Colour", [Tint("colour", "Stamp colour", "#d9d9d9"), Flip("pressure", "Pen pressure", true, Gauge)]),
        StampChannels,
      ],
    },
  },
};

// ---------------------------------------------------------------------------------------------------- Tyre (plugin)

const Tyre = {
  Title: "Tyre specs",
  Subtitle: () => "Plugin · 4 specs · 1 rim",
  Rows: () => [
    Row("slick", "Slick 235/40 R18", "Dry · soft", "Spec", { Picture: "Tyre" }, 0),
    Row("gravel", "Gravel 205/65 R15", "Loose · medium", "Spec", { Picture: "Tyre" }, 0, { width: 205, aspect: 65, rim: 15, compound: "Medium", depth: 9 }),
    Row("winter", "Winter 225/50 R17", "Snow · sipes", "Spec", { Picture: "Tyre" }, 0, { width: 225, aspect: 50, rim: 17, compound: "Winter", depth: 8 }),
    Row("wet", "Wet 245/40 R18", "Rain · directional", "Spec", { Picture: "Tyre" }, 0, { width: 245, aspect: 40, compound: "Wet", depth: 7 }),
    Row("rim", "Rim 18 in", "5 spokes · forged", "Rim", { Picture: "Rim" }, 0),
  ],
  Footer: [["SPECS", "4"], ["COMPOUNDS", "4"], ["PLUGIN", "Tyre"]],
  Types: {
    Spec: { Label: "Tyre spec", Hero: () => ({ Picture: "Tyre" }), Tallies: (Chosen, Read) => [{ Text: `${Read("width", 235)}/${Read("aspect", 40)}`, Label: "SIZE" }, { Text: "R" + Read("rim", 18), Label: "RIM" }], Sections: [Section("Profile", [Slide("width", "Section width", 145, 355, 235, "mm", 5), Slide("aspect", "Aspect", 25, 85, 40, "%", 5), Slide("rim", "Rim", 13, 22, 18, "in")]), Section("Tread", [Pick("compound", "Compound", ["Soft", "Medium", "Wet", "Winter"], "Soft"), Slide("depth", "Groove depth", 0, 12, 0, "mm", 0.5), Slide("pressure", "Pressure", 1, 4, 2.3, "bar", 0.1), Flip("directional", "Directional", false, Waves)])] },
    Rim: { Label: "Rim", Hero: () => ({ Picture: "Rim" }), Sections: [Section("Rim", [Slide("size", "Diameter", 13, 22, 18, "in"), Slide("spokes", "Spokes", 3, 12, 5), Tint("colour", "Finish", "#bfbfbf"), Flip("forged", "Forged", true, Shield)])] },
  },
};

export const Docks = { Scene, UV, Material, Paint, Pattern, Stamp, Bake, Physics, Audio, Forces, Fluid, Foliage, Hair, Landscape, Spline, LOD: Lod, Tyre };

// Alloy's document tab and search placeholder for each dock, and the locked "Layer 0" row Alloy keeps under a layer stack.
const Tabs = {
  Scene: ["Scene outliner", "Find a piece…"], UV: ["UV sets", "Find a channel or island…"], Material: ["Material slots", "Find a slot…"], Paint: ["Layer stack", "Find a layer…"], Pattern: ["Pattern layers", "Find a pattern…"], Stamp: ["Stamp library", "Find a stamp…"],
  Bake: ["Bake project", "Find an output…"], Physics: ["Simulation set", "Find a body…"], Audio: ["Sound sources", "Find a source…"], Forces: ["Force fields", "Find a field…"],
  Fluid: ["Fluid setup", "Find a domain…"], Foliage: ["Plant library", "Find a plant…"], Hair: ["Grooms", "Find a groom…"], Landscape: ["Terrain", "Find a layer…"],
  Spline: ["Splines", "Find a spline…"], LOD: ["Levels of detail", "Find a level…"], Tyre: ["Tyre specs", "Find a spec…"],
};
for (const [Key, [Tab, Find]] of Object.entries(Tabs)) Object.assign(Docks[Key], { Tab, Find });
Paint.Fallback = { Label: "Layer 0 · Surface fallback", Note: "Locked white fallback under every layer: it fills whatever the stack leaves uncovered and carries the baked occlusion and normal support." };

// Plugin workspaces without their own dock receive a plain one from their tool groups.
export function DockOf(Workspace)
{
  if (Docks[Workspace.Key]) return Docks[Workspace.Key];
  return {
    Title: Workspace.Label,
    Subtitle: () => Workspace.Note,
    Rows: () => Workspace.Groups.map((Group) => Row(Group.Key, Group.Label, `${Group.Tools.length} tools`, "Group", { Symbol: Workspace.Symbol }, 0)),
    Footer: [["GROUPS", String(Workspace.Groups.length)]],
    Types: { Group: { Label: "Tool group", Sections: [Section("Group", [Flip("visible", "Visible", true, Eye)])] } },
  };
}
export { Levels, Collections, InCollection };

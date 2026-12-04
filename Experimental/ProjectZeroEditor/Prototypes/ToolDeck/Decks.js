//============================================================================================================================================
//                                                                  DECKS.JS
//============================================================================================================================================
// 🧩 The tool deck of every workspace: groups of tools, each tool with its icon, shortcut and one-line hint. A workspace is
// { Key, Label, Symbol, Shelf, Note, Groups[], Debug[] }; a group is { Key, Label, Rank, Tools[] } where Rank 1 folds last when the deck runs
// short of room. Tools come in three modes:
//   • Tool    — exclusive: one is active per workspace (the cursor mode).
//   • Toggle  — independent switch (snap, mirror, isolate) that stays lit while on.
//   • Command — one-shot (bake, export, delete) that flashes when run.
// Plugin workspaces join through Register (TyrePlugin.js is the example); they are listed under the Plugins shelf.

import {
  MousePointer2, SquareDashedMousePointer, Lasso, Paintbrush, Move, Rotate3d, Scale3d, Move3d, Crosshair, Magnet, ArrowDownToLine,
  AlignHorizontalDistributeCenter, Globe, Box, Lightbulb, Video, Sticker, Container, Copy, CopyPlus, Group, Focus, EyeOff, Trash2, Ruler,
  TriangleRight, SquareDashed, ScanSearch, Orbit, Hand, Navigation, Square, Slash, CircleDot, IterationCw, RotateCw, RotateCwSquare,
  FlipHorizontal2, WandSparkles, RectangleHorizontal, Cylinder, Earth, Scissors, Eraser, Waypoints, Merge, Split, LayoutGrid,
  AlignVerticalJustifyCenter, AlignHorizontalSpaceBetween, MoveHorizontal, Layers, Gauge, Equal, Grid2x2, Activity, Pin, PinOff, Waves,
  MousePointerClick, Pipette, ArrowLeftRight, Droplet, CircleDashed, Gem, Sun, Blend, Folder, Network, SquarePlus, Spline, MessageSquare,
  Circle, Shapes, Sunrise, Library, Save, Link, Brush, Droplets, PaintBucket, Fingerprint, Stamp, Diamond, Image, FlipHorizontal, PenLine,
  SprayCan, Cloud, Mountain, Sparkles, ArrowDownUp, Boxes, Expand, Scan, FileImage, Download, Flame, Zap, OctagonX, Columns2, Eye,
  ChartColumn, Anchor, ScanLine, CircleMinus, Hexagon, Lock, Cog, Unlink, Axis3d, Weight, Grip, StepForward, Play, RotateCcw, Disc, Speaker,
  Radio, VolumeX, Ear, Cone, BrickWall, Headphones, TrendingDown, Repeat, AudioLines, Bookmark, AudioWaveform, Radar, Wind, Tornado,
  Maximize2, Compass, Dices, MoveUpRight, CloudFog, Thermometer, HardDrive, Sprout, Shrub, Flower2, Leaf, Umbrella, RefreshCw, Shield,
  ArrowUp, ArrowDown, Minus, TrendingUp, Route, SquareMinus, PenTool, Infinity as Endless, Plus, CirclePlus, MoveDiagonal, Target,
  ListOrdered, Camera, Scaling, Cable, SlidersHorizontal,
} from "lucide-react";

// Tool(Label, Symbol, Hint, { Shortcut, Mode }) — Mode defaults to "Tool".
const T = (Label, Symbol, Hint, Extra = {}) => ({ Key: Label.toLowerCase().replace(/[^a-z0-9]+/g, "-"), Label, Symbol, Hint, Mode: "Tool", ...Extra });
const Toggle = (Label, Symbol, Hint, Extra = {}) => T(Label, Symbol, Hint, { Mode: "Toggle", ...Extra });
const Command = (Label, Symbol, Hint, Extra = {}) => T(Label, Symbol, Hint, { Mode: "Command", ...Extra });
const G = (Key, Label, Rank, Tools) => ({ Key, Label, Rank, Tools });

export const Shelves = [
  { Key: "Essentials", Label: "Essentials" },
  { Key: "Surface", Label: "Surface" },
  { Key: "Simulation", Label: "Simulation" },
  { Key: "World", Label: "World" },
  { Key: "Optimise", Label: "Optimise" },
  { Key: "Plugins", Label: "Plugins" },
];

export const Workspaces = [
  {
    Key: "Scene", Label: "Scene", Symbol: Box, Shelf: "Essentials", Note: "Place, move and arrange the level",
    Debug: ["Lit", "Unlit", "Wireframe", "Normals", "Lighting only", "Light complexity", "Overdraw"],
    Groups: [
      G("select", "Select", 1, [
        T("Select", MousePointer2, "Click to select", { Shortcut: "Q" }),
        T("Box select", SquareDashedMousePointer, "Drag a box around objects"),
        T("Lasso", Lasso, "Drag a free loop around objects"),
        T("Paint select", Paintbrush, "Brush over objects to add them"),
      ]),
      G("transform", "Transform", 1, [
        T("Move", Move, "Drag the arrows to move", { Shortcut: "W" }),
        T("Rotate", Rotate3d, "Drag the rings to rotate", { Shortcut: "E" }),
        T("Scale", Scale3d, "Drag the handles to scale", { Shortcut: "R" }),
        T("Universal", Move3d, "Move, rotate and scale in one gizmo", { Shortcut: "T" }),
        T("Pivot", Crosshair, "Drag the pivot without moving the selection"),
      ]),
      G("snap", "Snap", 2, [
        Toggle("Grid snap", Magnet, "Snap to the grid while moving", { On: true }),
        Toggle("Surface snap", ArrowDownToLine, "Drop objects onto the surface below"),
        Command("Align", AlignHorizontalDistributeCenter, "Line the selection up"),
        Toggle("World space", Globe, "Gizmo follows world axes instead of local"),
      ]),
      G("create", "Create", 3, [
        T("Primitive", Box, "Click to place a cube, sphere or cylinder"),
        T("Light", Lightbulb, "Click to place a light"),
        T("Camera", Video, "Place a camera at the current view"),
        T("Decal", Sticker, "Project a decal onto a surface"),
        T("Volume", Container, "Drag out a trigger or fog volume"),
        T("Instance", Copy, "Place copies that share one source"),
      ]),
      G("measure", "Measure", 4, [
        T("Ruler", Ruler, "Click two points to measure a distance"),
        T("Angle", TriangleRight, "Click three points to measure an angle"),
        T("Area", SquareDashed, "Click around a region to measure its area"),
      ]),
      G("edit", "Edit", 3, [
        Command("Duplicate", CopyPlus, "Duplicate the selection", { Shortcut: "Ctrl+D" }),
        Command("Group", Group, "Group the selection", { Shortcut: "Ctrl+G" }),
        Toggle("Isolate", Focus, "Show only the selection"),
        Command("Hide", EyeOff, "Hide the selection", { Shortcut: "H" }),
        Command("Delete", Trash2, "Delete the selection", { Shortcut: "Del" }),
      ]),
      G("navigate", "Navigate", 5, [
        Command("Focus selection", ScanSearch, "Fit the view to the selection", { Shortcut: "F" }),
        T("Orbit", Orbit, "Drag to orbit the view"),
        T("Pan", Hand, "Drag to pan the view"),
        T("Fly", Navigation, "Fly with WASD while holding the right button"),
      ]),
    ],
  },
  {
    Key: "UV", Label: "UV editor", Symbol: LayoutGrid, Shelf: "Essentials", Note: "Unwrap, cut seams, pack islands",
    Debug: ["Checker", "Islands", "Stretch · angle", "Stretch · area", "Texel density", "Overlaps"],
    Groups: [
      G("select", "Select", 1, [
        T("Island", MousePointer2, "Select whole islands", { Shortcut: "Q" }),
        T("Face", Square, "Select faces", { Shortcut: "3" }),
        T("Edge", Slash, "Select edges", { Shortcut: "2" }),
        T("Vertex", CircleDot, "Select vertices", { Shortcut: "1" }),
        T("Loop", IterationCw, "Select an edge loop"),
      ]),
      G("transform", "Transform", 1, [
        T("Move", Move, "Move islands", { Shortcut: "W" }),
        T("Rotate", RotateCw, "Rotate islands", { Shortcut: "E" }),
        T("Scale", Scale3d, "Scale islands", { Shortcut: "R" }),
        Command("Flip", FlipHorizontal2, "Mirror the selected islands"),
        Command("Turn 90°", RotateCwSquare, "Quarter turn"),
      ]),
      G("unwrap", "Unwrap", 1, [
        Command("Auto unwrap", WandSparkles, "Cut and unfold by angle", { Shortcut: "U" }),
        Command("Planar", RectangleHorizontal, "Project from one direction"),
        Command("Box", Box, "Project from six sides"),
        Command("Cylinder", Cylinder, "Wrap around an axis"),
        Command("Sphere", Earth, "Wrap around a centre"),
      ]),
      G("seams", "Seams", 2, [
        T("Mark seam", Scissors, "Click edges to cut there"),
        T("Clear seam", Eraser, "Click seams to remove them"),
        Command("Seams from islands", Waypoints, "Turn island borders into seams"),
        Command("Weld", Merge, "Join two islands along an edge"),
        Command("Split", Split, "Split islands at the selection"),
      ]),
      G("layout", "Layout", 2, [
        Command("Pack", LayoutGrid, "Pack all islands into the square", { Shortcut: "P" }),
        Command("Align", AlignVerticalJustifyCenter, "Line islands up"),
        Command("Distribute", AlignHorizontalSpaceBetween, "Space islands evenly"),
        Command("Straighten", MoveHorizontal, "Straighten an edge strip"),
        Command("Stack similar", Layers, "Lay identical islands on top of each other"),
      ]),
      G("texel", "Texel density", 3, [
        T("Texel density", Gauge, "Read pixels per metre on hover"),
        Command("Match density", Equal, "Give the selection the same density"),
        Toggle("Checker", Grid2x2, "Show the checker on the surface", { On: true }),
        Toggle("Stretch", Activity, "Tint stretched faces"),
      ]),
      G("pin", "Pin & relax", 3, [
        T("Pin", Pin, "Pin vertices so relax keeps them"),
        T("Unpin", PinOff, "Release pinned vertices"),
        Command("Relax", Waves, "Even out stretch around the pins"),
      ]),
    ],
  },
  {
    Key: "Material", Label: "Material", Symbol: Droplet, Shelf: "Essentials", Note: "Assign materials and edit them",
    Debug: ["Final", "Albedo", "Roughness", "Metallic", "Normals", "Glow", "UV checker"],
    Groups: [
      G("assign", "Assign", 1, [
        T("Assign", MousePointerClick, "Click objects to give them the material", { Shortcut: "A" }),
        T("Pick", Pipette, "Pick a material from the scene", { Shortcut: "I" }),
        T("Assign to faces", Square, "Give selected faces their own material"),
        Command("Swap", ArrowLeftRight, "Replace one material everywhere"),
      ]),
      G("channels", "Channels", 1, [
        T("Albedo", Droplet, "Edit the albedo"),
        T("Roughness", CircleDashed, "Edit roughness"),
        T("Metallic", Gem, "Edit metallic"),
        T("Normals", Waves, "Edit the normal detail"),
        T("Glow", Sun, "Edit the glow"),
        T("Opacity", Blend, "Edit opacity"),
      ]),
      G("layers", "Layers", 2, [
        Command("Add layer", Layers, "Stack a new material layer"),
        Command("Mask layer", SquareDashed, "Mask the active layer"),
        T("Blend", Blend, "Pick how the layer blends"),
        Command("Group layers", Folder, "Group the selected layers"),
      ]),
      G("wiring", "Wiring", 3, [
        Toggle("Wiring view", Network, "Show the material as wired blocks"),
        Command("Add block", SquarePlus, "Add a block", { Shortcut: "Tab" }),
        T("Reroute", Spline, "Click a wire to add a bend"),
        T("Comment", MessageSquare, "Drag a comment box around nodes"),
      ]),
      G("preview", "Preview", 3, [
        T("Sphere", Circle, "Preview on a sphere"),
        T("Cube", Box, "Preview on a cube"),
        T("Plane", Square, "Preview on a plane"),
        T("Assigned", Shapes, "Preview on the assigned surface"),
        Toggle("Sky light", Sunrise, "Light the preview with the sky", { On: true }),
      ]),
      G("library", "Library", 4, [
        Command("Browse", Library, "Open the material library"),
        Command("Save preset", Save, "Save the material as a preset"),
        Command("Duplicate", Copy, "Duplicate the material"),
        Command("Instance", Link, "Variant that follows the source material"),
      ]),
    ],
  },
  {
    Key: "Paint", Label: "Texture paint", Symbol: Brush, Shelf: "Surface", Note: "Paint channels straight onto the surface",
    Debug: ["Final", "Albedo", "Roughness", "Metallic", "Height", "Mask", "Wireframe"],
    Groups: [
      G("paint", "Paint", 1, [
        T("Brush", Brush, "Paint the active channels", { Shortcut: "B" }),
        T("Eraser", Eraser, "Erase back to the layer below", { Shortcut: "E" }),
        T("Soften", Droplet, "Soften edges", { Shortcut: "S" }),
        T("Fill", PaintBucket, "Fill an island or the whole layer", { Shortcut: "F" }),
        T("Picker", Pipette, "Pick colour and amounts", { Shortcut: "I" }),
      ]),
      G("retouch", "Retouch", 2, [
        T("Smudge", Fingerprint, "Push paint along the stroke"),
        T("Clone", Stamp, "Copy paint from one place to another"),
        T("Blur", Droplets, "Blur under the brush"),
        T("Sharpen", Diamond, "Sharpen under the brush"),
      ]),
      G("tip", "Tip", 2, [
        T("Round", Circle, "Soft round tip"),
        T("Chisel", RectangleHorizontal, "Flat chisel tip"),
        T("Chalk", Brush, "Grainy chalk tip"),
        T("Splatter", SprayCan, "Splatter tip"),
        T("Sponge", Cloud, "Sponge tip"),
      ]),
      G("channels", "Channels", 1, [
        Toggle("Colour", Droplet, "Paint into albedo", { On: true }),
        Toggle("Roughness", CircleDashed, "Paint into roughness", { On: true }),
        Toggle("Metallic", Gem, "Paint into metallic"),
        Toggle("Height", Mountain, "Paint into height"),
      ]),
      G("project", "Projection", 3, [
        T("Stencil", Image, "Paint through an image stencil"),
        T("Decal", Sticker, "Stamp an image onto the surface"),
        Toggle("Mirror", FlipHorizontal, "Mirror strokes across X"),
        T("Line", PenLine, "Click two points for a straight stroke"),
      ]),
      G("masks", "Smart masks", 3, [
        Command("Curvature mask", Activity, "Mask from curvature"),
        Command("Occlusion mask", Cloud, "Mask from occlusion"),
        Command("Edge wear", Sparkles, "Mask worn edges"),
        Command("Dirt", Droplets, "Mask dirt in crevices"),
      ]),
      G("layers", "Layers", 4, [
        Command("New layer", Layers, "Add a paint layer"),
        Command("Fill layer", PaintBucket, "Add a fill layer"),
        Command("Group", Folder, "Group layers"),
        Command("Merge down", Merge, "Merge into the layer below"),
      ]),
    ],
  },
  {
    Key: "Pattern", Label: "Pattern", Symbol: LayoutGrid, Shelf: "Surface", Note: "Tile procedural motifs into pattern layers",
    Debug: ["Final", "Motif", "Tiling", "Mask", "Colours"],
    Groups: [
      G("motif", "Motif", 1, [
        T("Pick motif", MousePointer2, "Click a motif in the library", { Shortcut: "Q" }),
        T("Weave", LayoutGrid, "Over-under weave motif"),
        T("Tiles", Grid2x2, "Diamond tile motif"),
        T("Braid", Spline, "Interlocked braid motif"),
        T("Lattice", Hexagon, "Honeycomb lattice motif"),
      ]),
      G("arrange", "Arrange", 1, [
        T("Scale", Scaling, "Size the motif"),
        T("Rotate", RotateCw, "Turn the motif"),
        T("Offset", Move, "Slide the tiling"),
        Toggle("Mirror", FlipHorizontal2, "Mirror alternate tiles"),
      ]),
      G("colour", "Colour", 2, [
        T("Recolour", Pipette, "Pick a colour from the surface", { Shortcut: "I" }),
        Command("Swap colours", ArrowLeftRight, "Swap motif and ground"),
        Command("Randomise", Dices, "Reroll the palette"),
      ]),
      G("layers", "Layers", 2, [
        Command("New pattern", LayoutGrid, "Add a pattern layer"),
        Command("Fill", PaintBucket, "Add a fill layer"),
        Command("Mask", SquareDashed, "Mask the active layer"),
        Command("Merge down", Merge, "Merge into the layer below"),
      ]),
      G("output", "Output", 3, [
        T("Resolution", Scan, "Pattern texture size"),
        Toggle("Tile preview", Grid2x2, "Preview a 3 × 3 tile", { On: true }),
        Command("Export", Download, "Write the pattern"),
      ]),
    ],
  },
  {
    Key: "Stamp", Label: "Stamp", Symbol: Stamp, Shelf: "Surface", Note: "Stamp shapes and images onto the surface",
    Debug: ["Final", "Stamp", "Spacing", "Mask"],
    Groups: [
      G("stamp", "Stamp", 1, [
        T("Stamp", Stamp, "Stamp the shape at each dab", { Shortcut: "B" }),
        T("Eraser", Eraser, "Erase stamped paint", { Shortcut: "E" }),
        T("Smudge", Fingerprint, "Push stamps along the stroke"),
        T("Clone", Copy, "Stamp from a source point"),
      ]),
      G("shape", "Shape", 1, [
        T("Round", Circle, "Soft round stamp"),
        T("Square", Square, "Hard square stamp"),
        T("Star", Diamond, "Faceted star stamp"),
        T("Splatter", SprayCan, "Splatter stamp"),
        T("Custom", Image, "Stamp an imported image"),
      ]),
      G("placement", "Placement", 2, [
        T("Size", Scaling, "Stamp size"),
        T("Angle", Rotate3d, "Stamp angle"),
        T("Spacing", Ruler, "Gap between dabs"),
        Toggle("Scatter", Dices, "Jitter each dab"),
      ]),
      G("channels", "Channels", 2, [
        Toggle("Colour", Droplet, "Stamp into albedo", { On: true }),
        Toggle("Roughness", CircleDashed, "Stamp into roughness"),
        Toggle("Height", Mountain, "Stamp into height"),
      ]),
      G("library", "Library", 3, [
        Command("Save stamp", Save, "Keep the current shape as a stamp"),
        Command("Browse", Library, "Open the stamp library"),
        Command("Import image", FileImage, "Use an image as a stamp"),
      ]),
    ],
  },
  {
    Key: "Bake", Label: "Texture baking", Symbol: Flame, Shelf: "Surface", Note: "Bake masks and detail into textures",
    Debug: ["Result", "Low", "High", "Cage", "Ray hits", "Errors"],
    Groups: [
      G("source", "Source", 1, [
        T("High to low", ArrowDownUp, "Pick the high and low versions"),
        T("Cage", Boxes, "Push the cage out to cover the high version"),
        T("Ray distance", Ruler, "Drag to choose how far rays search"),
        Toggle("Explode", Expand, "Pull parts apart while baking"),
      ]),
      G("masks", "Masks", 1, [
        Toggle("Occlusion", Cloud, "Ambient occlusion", { On: true }),
        Toggle("Curvature", Activity, "Convex and concave edges", { On: true }),
        Toggle("Cavity", CircleDashed, "Small crevices"),
        Toggle("Convexity", Circle, "Raised areas"),
        Toggle("Edge wear", Sparkles, "Worn edges"),
        Toggle("Dirt", Droplets, "Dirt in low areas"),
        Toggle("Dust", Cloud, "Dust on upward faces"),
        Toggle("Thickness", Layers, "Wall thickness"),
        Toggle("Bevel mask", Diamond, "Bevelled edges"),
      ]),
      G("geometry", "Geometry", 2, [
        Toggle("World normal", Waves, "Normals in world space", { On: true }),
        Toggle("Position", Crosshair, "Position in the level"),
        Toggle("UV island", LayoutGrid, "One colour per island"),
        Toggle("Wireframe", Hexagon, "Edges on the texture"),
      ]),
      G("output", "Output", 3, [
        T("Resolution", Scan, "Pick the texture size"),
        T("Padding", SquareDashed, "Bleed pixels past island edges"),
        T("Format", FileImage, "PNG, EXR or TGA"),
        Command("Export", Download, "Write the textures to disk"),
      ]),
      G("run", "Bake", 1, [
        Command("Bake all", Flame, "Bake every enabled channel", { Shortcut: "Ctrl+B" }),
        Command("Bake selected", Zap, "Bake only the selected channel"),
        Command("Stop", OctagonX, "Stop the running bake"),
      ]),
      G("inspect", "Inspect", 4, [
        Toggle("Compare", Columns2, "Split view: before and after"),
        Toggle("Solo channel", Eye, "Show one channel alone"),
        Toggle("Histogram", ChartColumn, "Show the channel histogram"),
      ]),
    ],
  },
  {
    Key: "Physics", Label: "Physics", Symbol: Anchor, Shelf: "Simulation", Note: "Bodies, colliders and constraints",
    Debug: ["Lit", "Colliders", "Constraints", "Contacts", "Sleeping", "Mass"],
    Groups: [
      G("bodies", "Bodies", 1, [
        T("Static", Anchor, "Selection never moves"),
        T("Dynamic", Box, "Selection simulates"),
        T("Kinematic", Move, "Animated, pushes others"),
        T("Trigger", ScanLine, "Detects overlap, no collision"),
        Command("Remove body", CircleMinus, "Remove physics from the selection"),
      ]),
      G("colliders", "Colliders", 1, [
        T("Box collider", Square, "Fit a box"),
        T("Sphere collider", Circle, "Fit a sphere"),
        T("Capsule collider", Cylinder, "Fit a capsule"),
        T("Convex hull", Hexagon, "Wrap a convex hull"),
        Command("Auto fit", Scan, "Pick the tightest proxy"),
      ]),
      G("constraints", "Add constraint", 1, [
        T("Hinge", RotateCcw, "Rotate about one axis", { Shortcut: "J" }),
        T("Ball", CircleDot, "Rotate freely about a point"),
        T("Slider", MoveHorizontal, "Slide along one axis"),
        T("Fixed", Lock, "Weld two bodies"),
        T("Spring", Waves, "Spring between two bodies"),
        T("Rope", Cable, "Distance limit, slack allowed"),
        T("Motor", Cog, "Drive a hinge or slider"),
      ]),
      G("edit", "Edit constraint", 2, [
        T("Link bodies", Link, "Click two bodies to connect them"),
        Command("Remove constraint", Unlink, "Remove the selected constraint", { Shortcut: "Del" }),
        T("Limits", Gauge, "Drag the angle or distance limits"),
        T("Axis", Axis3d, "Drag the constraint axis"),
      ]),
      G("mass", "Mass", 3, [
        T("Mass", Weight, "Mass or density"),
        T("Centre of mass", Crosshair, "Drag the centre of mass"),
        T("Friction", Grip, "Friction and bounce"),
      ]),
      G("simulate", "Simulate", 1, [
        Command("Step", StepForward, "Advance one step"),
        Toggle("Simulate", Play, "Run the simulation in the viewport", { Shortcut: "Space" }),
        Command("Reset", RotateCcw, "Back to the start pose"),
        Toggle("Capture run", Disc, "Keep the result for playback"),
      ]),
    ],
  },
  {
    Key: "Audio", Label: "Audio", Symbol: AudioLines, Shelf: "Simulation", Note: "Sound sources, zones and mixing",
    Debug: ["Lit", "Attenuation", "Occlusion", "Reverb", "Sound rays", "Loudness"],
    Groups: [
      G("sources", "Sources", 1, [
        T("Point source", Speaker, "Click to place a sound source"),
        T("Ambient zone", Radio, "Drag out an ambient zone"),
        T("Spline source", Spline, "Sound along a path (river, road)"),
        Command("Remove source", VolumeX, "Remove the selected source"),
      ]),
      G("receiver", "Receiver", 2, [
        T("Receiver", Ear, "Place where the scene is heard from"),
        Toggle("Follow camera", Video, "Receiver follows the camera", { On: true }),
      ]),
      G("shape", "Shape", 1, [
        T("Attenuation", CircleDashed, "Drag the fall-off radius"),
        T("Cone", Cone, "Drag the cone angle"),
        T("Occluder", BrickWall, "Mark walls that block sound"),
        T("Reverb zone", Waves, "Drag out a reverb zone"),
      ]),
      G("mix", "Mix", 2, [
        T("Bus", SlidersHorizontal, "Route the source to a bus"),
        Toggle("Mute", VolumeX, "Mute the selection"),
        Toggle("Solo", Headphones, "Hear only the selection"),
        Toggle("Duck", TrendingDown, "Lower others while this plays"),
      ]),
      G("listen", "Listen", 1, [
        Toggle("Play", Play, "Play the scene audio", { Shortcut: "Space" }),
        Toggle("Loop", Repeat, "Loop playback"),
        T("Scrub", AudioLines, "Drag to scrub"),
        Command("Marker", Bookmark, "Drop a marker"),
      ]),
      G("analyse", "Analyse", 3, [
        Toggle("Meter", Gauge, "Loudness meter"),
        Toggle("Spectrum", AudioWaveform, "Frequency spectrum"),
        Toggle("Sound rays", Radar, "Show traced sound paths"),
      ]),
    ],
  },
  {
    Key: "Forces", Label: "Forces", Symbol: Wind, Shelf: "Simulation", Note: "Wind and bounded force fields",
    Debug: ["Lit", "Vectors", "Streamlines", "Magnitude", "Divergence"],
    Groups: [
      G("fields", "Fields", 1, [
        T("Wind", Wind, "Directional wind", { Shortcut: "1" }),
        T("Swirl", Tornado, "Spin around an axis", { Shortcut: "2" }),
        T("Attractor", Magnet, "Pull toward a point", { Shortcut: "3" }),
        T("Repulsor", Maximize2, "Push away from a point", { Shortcut: "4" }),
        T("Turbulence", Waves, "Noise-driven gusts", { Shortcut: "5" }),
        T("Drag", TrendingDown, "Slow everything inside"),
        T("Gravity well", Orbit, "Orbit-style pull"),
      ]),
      G("bounds", "Bounds", 2, [
        T("Box bounds", Box, "Drag a box the field lives in"),
        T("Sphere bounds", Circle, "Drag a sphere"),
        T("Cylinder bounds", Cylinder, "Drag a cylinder"),
        T("Falloff", CircleDashed, "Drag the soft edge"),
      ]),
      G("tune", "Tune", 2, [
        T("Strength", Gauge, "Drag for strength"),
        T("Direction", Compass, "Drag the arrow"),
        Command("New seed", Dices, "Reroll the noise"),
      ]),
      G("inspect", "Inspect", 1, [
        Toggle("Streamlines", Spline, "Trace streamlines", { On: true }),
        Toggle("Vectors", MoveUpRight, "Arrow grid"),
        T("Sample", Crosshair, "Read the force at a point"),
        Command("Bake field", Flame, "Bake to a vector volume"),
      ]),
    ],
  },
  {
    Key: "Fluid", Label: "Fluid", Symbol: Droplets, Shelf: "Simulation", Note: "Liquid, smoke and fire",
    Debug: ["Lit", "Velocity", "Pressure", "Density", "Temperature", "Particles"],
    Groups: [
      G("container", "Container", 1, [
        T("Container", Box, "Drag the simulation box"),
        T("Resolution", Grid2x2, "Voxel size"),
        T("Boundaries", SquareDashed, "Open or closed sides"),
      ]),
      G("sources", "Sources", 1, [
        T("Inlet", Droplet, "Fluid enters here"),
        T("Outlet", ArrowDownToLine, "Fluid leaves here"),
        T("Obstacle", BrickWall, "Solid the fluid flows around"),
        T("Effector", Hand, "Push the fluid by hand"),
      ]),
      G("liquid", "Liquid", 2, [
        T("Pour", Droplets, "Pour liquid from the cursor"),
        Toggle("Splash", Sparkles, "Spray particles on impact", { On: true }),
        Toggle("Foam", Cloud, "Foam on churned surface"),
        T("Viscosity", Gauge, "Thin to thick"),
      ]),
      G("gas", "Gas", 2, [
        T("Smoke", CloudFog, "Release smoke"),
        T("Fire", Flame, "Release fire"),
        T("Temperature", Thermometer, "Heat drives buoyancy"),
      ]),
      G("simulate", "Simulate", 1, [
        Command("Step", StepForward, "Advance one step"),
        Toggle("Simulate", Play, "Run in the viewport", { Shortcut: "Space" }),
        Command("Reset", RotateCcw, "Back to the first step"),
        Command("Bake to disk", HardDrive, "Keep the run for playback"),
      ]),
    ],
  },
  {
    Key: "Foliage", Label: "Foliage", Symbol: Sprout, Shelf: "World", Note: "Scatter plants over the ground",
    Debug: ["Lit", "Density", "Species", "Wind", "Overdraw"],
    Groups: [
      G("paint", "Paint", 1, [
        T("Paint", Brush, "Brush plants onto surfaces", { Shortcut: "B" }),
        T("Erase", Eraser, "Brush plants away", { Shortcut: "E" }),
        T("Fill area", PaintBucket, "Fill a region at the chosen density"),
        T("Single", MousePointerClick, "Place one plant per click"),
        Command("Reapply", RefreshCw, "Re-scatter with the current settings"),
      ]),
      G("select", "Select", 2, [
        T("Select", MousePointer2, "Select plants", { Shortcut: "Q" }),
        T("Lasso", Lasso, "Lasso plants"),
        Command("Select species", Boxes, "Select every plant of this species"),
      ]),
      G("species", "Species", 1, [
        T("Grass", Sprout, "Grass and tufts"),
        T("Shrub", Shrub, "Bushes"),
        T("Flowers", Flower2, "Flowers"),
        T("Canopy", Umbrella, "Large canopy plants"),
        T("Leaf litter", Leaf, "Fallen leaves"),
        T("Rocks", Mountain, "Pebbles and rocks"),
      ]),
      G("scatter", "Scatter", 2, [
        T("Density", Grid2x2, "Plants per square metre"),
        T("Scale jitter", Scaling, "Random size"),
        T("Turn jitter", Rotate3d, "Random rotation"),
        Toggle("Follow slope", Mountain, "Lean with the ground", { On: true }),
        T("Spacing", Ruler, "Minimum gap"),
      ]),
      G("wind", "Wind", 3, [
        Toggle("Sway", Wind, "Plants sway in the wind", { On: true }),
        T("Gust", Tornado, "Gust strength"),
      ]),
    ],
  },
  {
    Key: "Hair", Label: "Hair & fur", Symbol: Waves, Shelf: "World", Note: "Groom strands and guides",
    Debug: ["Lit", "Guides", "Density", "Length", "Roots"],
    Groups: [
      G("groom", "Groom", 1, [
        T("Comb", Brush, "Comb strands along the stroke", { Shortcut: "C" }),
        T("Cut", Scissors, "Trim strands", { Shortcut: "X" }),
        T("Length", Ruler, "Grow or shrink", { Shortcut: "L" }),
        T("Puff", Cloud, "Lift strands off the skin"),
        T("Smooth", Waves, "Relax kinks"),
        T("Clump", Merge, "Gather strands together"),
        T("Curl", RefreshCw, "Twist strands"),
        T("Frizz", Zap, "Add noise"),
      ]),
      G("guides", "Guides", 2, [
        T("Add guide", Plus, "Click the skin to add a guide"),
        T("Delete guide", Minus, "Click a guide to delete it"),
        T("Select guides", MousePointer2, "Select guides", { Shortcut: "Q" }),
        Toggle("Lock roots", Lock, "Keep roots fixed", { On: true }),
        T("Density", Grid2x2, "Strands per square centimetre"),
      ]),
      G("dynamics", "Dynamics", 3, [
        T("Stiffness", Gauge, "Root to tip stiffness"),
        Toggle("Gravity", ArrowDown, "Strands hang with gravity", { On: true }),
        Toggle("Collide", Shield, "Strands collide with the body"),
      ]),
    ],
  },
  {
    Key: "Landscape", Label: "Landscape", Symbol: Mountain, Shelf: "World", Note: "Sculpt and paint terrain",
    Debug: ["Lit", "Height", "Slope", "Layers", "Tiles", "Wireframe"],
    Groups: [
      G("sculpt", "Sculpt", 1, [
        T("Raise", ArrowUp, "Raise the ground", { Shortcut: "R" }),
        T("Lower", ArrowDown, "Lower the ground"),
        T("Smooth", Waves, "Smooth bumps", { Shortcut: "S" }),
        T("Flatten", Minus, "Flatten to the clicked height", { Shortcut: "F" }),
        T("Ramp", TrendingUp, "Click two points for a ramp"),
        T("Erode", Droplets, "Water erosion"),
        T("Noise", Dices, "Add noise"),
        T("Steps", Layers, "Cut terraces"),
      ]),
      G("layers", "Paint layers", 1, [
        T("Paint layer", Brush, "Paint grass, rock, sand", { Shortcut: "B" }),
        T("Erase layer", Eraser, "Remove a layer"),
        T("Smooth weights", Blend, "Soften layer borders"),
      ]),
      G("tiles", "Tiles", 3, [
        T("Add tile", SquarePlus, "Click beside the edge to add a tile"),
        T("Remove tile", SquareMinus, "Click a tile to remove it"),
        T("Resize", Expand, "Change the tile resolution"),
      ]),
      G("paths", "Paths", 2, [
        T("Road", Route, "Lay a road that flattens the ground"),
        T("River", Spline, "Carve a river bed"),
      ]),
      G("io", "Heightfield", 4, [
        Command("Import heights", Mountain, "Load a heightfield"),
        Command("Export heights", Download, "Save the heightfield"),
      ]),
    ],
  },
  {
    Key: "Spline", Label: "Spline", Symbol: Spline, Shelf: "World", Note: "Curves, paths and profiles",
    Debug: ["Lit", "Points", "Tangents", "Normals", "Length"],
    Groups: [
      G("create", "Create", 1, [
        T("Pen", PenTool, "Click to add points, drag for curves", { Shortcut: "P" }),
        T("Curve", Spline, "Smooth curve through clicks"),
        T("Line", Slash, "Straight segment"),
        T("Circle", Circle, "Drag a circle"),
        T("Helix", Endless, "Drag a helix"),
      ]),
      G("points", "Points", 1, [
        T("Select points", MousePointer2, "Select points", { Shortcut: "Q" }),
        T("Add point", CirclePlus, "Click a segment to insert"),
        T("Delete point", CircleMinus, "Click a point to remove it"),
        T("Corner · smooth", Diamond, "Toggle the point type"),
        T("Tangent", MoveDiagonal, "Drag tangent handles"),
      ]),
      G("ops", "Operations", 2, [
        Command("Split", Scissors, "Cut at the selected point"),
        Command("Join", Merge, "Join two ends"),
        Command("Reverse", ArrowLeftRight, "Reverse direction"),
        Toggle("Closed", CircleDot, "Close the loop"),
        Command("Resample", Ruler, "Even spacing"),
      ]),
      G("along", "Along the spline", 3, [
        T("Extrude profile", Cylinder, "Sweep a profile along"),
        T("Distribute", Copy, "Place copies along"),
        T("Road profile", Route, "Road with kerbs"),
      ]),
    ],
  },
  {
    Key: "LOD", Label: "LOD", Symbol: Layers, Shelf: "Optimise", Note: "Clusters, levels and screen error",
    Debug: ["Lit", "Clusters", "Levels", "Error", "Triangles"],
    Groups: [
      G("clusters", "Clusters", 1, [
        Command("Build clusters", Boxes, "Split the surface into clusters"),
        T("Cluster size", Grid2x2, "Triangles per cluster"),
        Toggle("Show clusters", Shapes, "Tint each cluster", { On: true }),
      ]),
      G("levels", "Levels", 1, [
        Command("Build levels", Layers, "Simplify into nested levels"),
        T("Level", ListOrdered, "Pick a level to view"),
        T("Screen error", Gauge, "Drag the pixel error budget"),
        T("Budget", Target, "Triangle budget"),
      ]),
      G("compare", "Compare", 2, [
        Toggle("Split view", Columns2, "Source beside the level"),
        Toggle("Error heat", Thermometer, "Tint by deviation"),
        Toggle("Wireframe", Hexagon, "Show edges"),
      ]),
      G("impostor", "Impostor", 3, [
        Command("Capture views", Camera, "Capture views for an impostor"),
        Toggle("Impostor", Image, "Use the impostor far away"),
      ]),
      G("output", "Output", 2, [
        Command("Bake", Flame, "Bake the levels"),
        Command("Export", Download, "Write the LOD levels"),
      ]),
    ],
  },
];

// Plugin workspaces register here at load; Register keeps the order they arrive in.
export function Register(Workspace)
{
  if (Workspaces.some((Each) => Each.Key === Workspace.Key)) return;
  Workspaces.push({ Shelf: "Plugins", Plugin: true, Debug: ["Lit"], ...Workspace });
}

export const Tool = T;
export { Toggle, Command, G as ToolGroup };

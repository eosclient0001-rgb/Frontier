//============================================================================================================================================
//                                                              TOOLSETTINGS.JS
//============================================================================================================================================
// 🧩 What the right-click panel shows for the current tool, as named GROUPS of settings — the panel is a split view: the group list on
// the left (Stroke, Tip, Spacing…), the picked group's full fields in the inspector on the right. Lookup order for a tool:
// "Workspace/group/tool", then "Workspace/group", then a plain fallback (stroke, symmetry, what it affects). Each tool keeps its own
// numbers, so Brush and Eraser in Texture paint remember different radii. A group is Grp(Key, Label, Fields, Note?).

import { Slide, Flip, Pick, Tint } from "./Fields.jsx";
import { Magnet, FlipHorizontal2, Globe, Eye, Layers, Waves, Mountain, Lock, Target, Spline as Curve, Stamp, Droplet } from "lucide-react";

// Grp(Key, Label, Fields, Note) — one entry in the tool panel's left rail; the right side shows its Fields.
const Grp = (Key, Label, Fields, Note = "") => ({ Key, Label, Fields, Note });

const Brush = (Radius = 40, Strength = 60) => [
  Grp("stroke", "Stroke", [Slide("radius", "Radius", 1, 300, Radius, "px"), Slide("strength", "Strength", 0, 100, Strength, "%"), Tint("colour", "Stroke colour", "#d9d9d9"), Slide("angle", "Stroke angle", 0, 360, 0, "°")], "The mark each dab leaves"),
  Grp("spacing", "Spacing & falloff", [Slide("spacing", "Spacing", 1, 100, 12, "%"), Pick("falloff", "Falloff", ["Smooth", "Linear", "Sharp", "Constant"])]),
  Grp("input", "Pen & mirror", [Flip("pressure", "Pen pressure", true), Flip("mirror", "Mirror X", false, FlipHorizontal2)]),
];

const Settings = {
  // Scene
  "Scene/select": [Grp("mode", "Selection mode", [Pick("mode", "Selection", ["Replace", "Add", "Subtract", "Toggle"]), Pick("pick", "Picks", ["Pieces", "Groups", "Components"])]), Grp("reach", "Reach", [Flip("through", "Select through", false, Eye)])],
  "Scene/transform": [Grp("space", "Space & pivot", [Pick("space", "Space", ["World", "Local", "View"]), Pick("pivot", "Pivot", ["Centre", "Origin", "Cursor"])]), Grp("snap", "Snapping", [Flip("snap", "Grid snap", true, Magnet), Slide("grid", "Grid size", 0.1, 10, 1, "m", 0.1)])],
  "Scene/transform/rotate": [Grp("space", "Space", [Pick("space", "Space", ["World", "Local", "View"])]), Grp("snap", "Angle snapping", [Slide("angle", "Angle step", 1, 90, 15, "°"), Flip("snap", "Angle snap", true, Magnet), Flip("ring", "Show ring", true)])],
  "Scene/transform/scale": [Grp("pivot", "Pivot", [Pick("pivot", "Pivot", ["Centre", "Origin", "Cursor"])]), Grp("snap", "Snapping", [Slide("step", "Scale step", 0.01, 1, 0.1, "×", 0.01), Flip("uniform", "Uniform", true, Lock)])],
  "Scene/create": [Grp("shape", "Shape", [Pick("shape", "Shape", ["Cube", "Sphere", "Cylinder", "Plane"]), Slide("size", "Size", 0.1, 20, 1, "m", 0.1)]), Grp("place", "Placement", [Flip("ground", "Drop to ground", true, Mountain), Flip("select", "Select after", true)])],
  "Scene/create/light": [Grp("light", "Light", [Pick("light", "Light", ["Point", "Spot", "Area", "Directional"]), Slide("intensity", "Intensity", 0, 5000, 800, "lm", 10), Slide("range", "Range", 1, 100, 12, "m")]), Grp("shadows", "Shadows", [Flip("shadow", "Shadows", true)])],
  "Scene/create/camera": [Grp("lens", "Lens", [Slide("focal", "Focal length", 12, 200, 35, "mm"), Slide("aperture", "Aperture f/", 1.2, 22, 2.8, "", 0.1)]), Grp("view", "View", [Flip("pilot", "Pilot view", false)])],
  "Scene/measure": [Grp("units", "Units", [Pick("units", "Units", ["Metres", "Centimetres", "Feet"])]), Grp("snap", "Snapping", [Flip("surface", "Snap to surface", true, Magnet), Flip("keep", "Keep on screen", false)])],
  "Scene/navigate": [Grp("move", "Movement", [Slide("speed", "Speed", 1, 100, 20, "m/s"), Slide("ease", "Easing", 0, 100, 40, "%")]), Grp("collision", "Collision", [Flip("collide", "Collide", false)])],
  // UV
  "UV/select": [Grp("mode", "Selection mode", [Pick("mode", "Selection", ["Replace", "Add", "Subtract"]), Flip("whole", "Whole islands", false)]), Grp("sync", "Sync", [Flip("sync", "Sync with viewport", true)])],
  "UV/transform": [Grp("pivot", "Pivot", [Pick("pivot", "Pivot", ["Island centre", "Selection", "Cursor"])]), Grp("snap", "Snapping", [Slide("snap", "Pixel snap", 0, 16, 1, "px"), Flip("lock", "Lock overlaps", false, Lock)])],
  "UV/unwrap": [Grp("method", "Method", [Pick("method", "Method", ["Angle based", "Conformal", "Minimum stretch"])]), Grp("layout", "Layout", [Slide("margin", "Margin", 0, 32, 4, "px"), Flip("aspect", "Correct aspect", true)])],
  "UV/seams": [Grp("cut", "Cutting", [Slide("angle", "Sharp angle", 0, 180, 60, "°"), Flip("seamsFromSharp", "From sharp edges", false)])],
  "UV/texel": [Grp("density", "Density", [Slide("density", "Target density", 64, 4096, 1024, "px/m", 64), Pick("size", "Texture size", ["1K", "2K", "4K", "8K"], "2K")])],
  "UV/pin": [Grp("relax", "Relax", [Slide("iterations", "Relax steps", 1, 50, 10), Flip("borders", "Keep borders", true)])],
  // Material
  "Material/assign": [Grp("target", "Target", [Pick("target", "Assign to", ["Whole piece", "Faces", "Slot"])]), Grp("variant", "Variant", [Flip("instance", "As variant", false, Layers)])],
  "Material/channels": [Grp("amount", "Amount", [Slide("strength", "Strength", 0, 100, 100, "%")]), Grp("source", "Source", [Pick("source", "Source", ["Constant", "Texture", "Vertex colour"])])],
  "Material/preview": [Grp("light", "Lighting", [Pick("light", "Lighting", ["Softbox", "Overcast", "Sunset", "Night"])]), Grp("stage", "Stage", [Flip("rotate", "Turntable", true), Flip("floor", "Floor", true)])],
  // Texture paint
  "Paint/paint": Brush(),
  "Paint/paint/eraser": Brush(60, 100),
  "Paint/paint/fill": [Grp("fill", "Fill", [Pick("fill", "Fill", ["Island", "Faces", "Whole layer"]), Slide("tolerance", "Tolerance", 0, 100, 20, "%")]), Grp("mask", "Mask", [Flip("mask", "Respect mask", true)])],
  "Paint/paint/picker": [Grp("sample", "Sample", [Pick("sample", "Sample", ["Layer", "All layers"]), Slide("area", "Sample size", 1, 9, 1, "px", 2)])],
  "Paint/retouch": [Grp("stroke", "Stroke", [Slide("radius", "Radius", 1, 300, 30, "px"), Slide("strength", "Strength", 0, 100, 40, "%")]), Grp("source", "Source", [Flip("all", "Sample all layers", false, Layers)])],
  "Paint/tip": [Grp("shape", "Tip shape", [Slide("hardness", "Hardness", 0, 100, 70, "%"), Slide("angle", "Angle", 0, 360, 0, "°")]), Grp("jitter", "Jitter", [Slide("jitter", "Jitter", 0, 100, 10, "%"), Flip("follow", "Follow stroke", true)])],
  "Paint/project": [Grp("image", "Image", [Slide("opacity", "Opacity", 0, 100, 100, "%"), Slide("scale", "Scale", 10, 400, 100, "%")]), Grp("faces", "Faces", [Flip("backface", "Paint back faces", false)])],
  // Pattern
  "Pattern/motif": [Grp("motif", "Motif", [Pick("symmetry", "Symmetry", ["None", "Mirror", "Pinwheel", "Brick"]), Slide("density", "Motif density", 1, 100, 45, "%")]), Grp("tile", "Tiling", [Slide("tilesX", "Tiles across", 1, 16, 2), Slide("tilesY", "Tiles down", 1, 16, 2)])],
  "Pattern/arrange": [Grp("size", "Size", [Slide("scale", "Motif scale", 10, 400, 100, "%")]), Grp("turn", "Turn & slide", [Slide("rotation", "Rotation", -180, 180, 0, "°"), Slide("offset", "Offset", -100, 100, 0, "%")])],
  "Pattern/colour": [Grp("palette", "Palette", [Tint("colourA", "Motif colour", "#d79564"), Tint("colourB", "Ground colour", "#1d3c78")]), Grp("blend", "Blend", [Slide("mix", "Colour mix", 0, 100, 50, "%")])],
  "Pattern/layers": [Grp("stack", "Stack", [Pick("blend", "Blend", ["Normal", "Multiply", "Overlay", "Screen"]), Slide("opacity", "Opacity", 0, 100, 100, "%")])],
  "Pattern/output": [Grp("size", "Size", [Pick("size", "Texture size", ["512", "1024", "2048", "4096"], "2048")]), Grp("preview", "Preview", [Flip("tile", "Tile preview", true, Target)])],
  // Stamp
  "Stamp/stamp": [Grp("stroke", "Stroke", [Slide("radius", "Stamp size", 1, 300, 60, "px"), Slide("strength", "Strength", 0, 100, 80, "%"), Tint("colour", "Stamp colour", "#d9d9d9"), Slide("angle", "Stamp angle", 0, 360, 0, "°")], "The mark each dab leaves"), Grp("spacing", "Spacing", [Slide("spacing", "Spacing", 1, 200, 25, "%"), Slide("jitter", "Scatter jitter", 0, 100, 10, "%")]), Grp("input", "Pen", [Flip("pressure", "Pen pressure", true)])],
  "Stamp/shape": [Grp("shape", "Shape", [Slide("hardness", "Edge hardness", 0, 100, 70, "%"), Slide("roundness", "Roundness", 0, 100, 100, "%"), Slide("sides", "Sides", 3, 12, 5)], "Star and polygon stamps"), Grp("edge", "Edge", [Pick("falloff", "Falloff", ["Smooth", "Sharp", "Double"])])],
  "Stamp/placement": [Grp("place", "Placement", [Slide("scale", "Size", 10, 400, 100, "%"), Slide("rotation", "Angle", -180, 180, 0, "°")]), Grp("scatter", "Scatter", [Slide("spacing", "Spacing", 1, 200, 25, "%"), Flip("scatter", "Scatter dabs", false, Stamp)])],
  "Stamp/library": [Grp("save", "Save", [Pick("folder", "Library folder", ["Stamps", "Decals", "Shared"])]), Grp("source", "Source", [Flip("alpha", "Use image alpha", true, Droplet)])],
  // Texture baking
  "Bake/source": [Grp("rays", "Rays", [Slide("distance", "Ray distance", 0.01, 2, 0.15, "m", 0.01), Pick("match", "Match", ["By name", "Always", "Closest"])]), Grp("cage", "Cage", [Flip("smooth", "Smooth cage", true)])],
  // Physics
  "Physics/bodies": [Grp("body", "Body", [Slide("mass", "Mass", 0.1, 5000, 1200, "kg", 0.1), Flip("sleep", "Can sleep", true)]), Grp("collider", "Collider", [Pick("shape", "Default collider", ["Convex", "Box", "Capsule", "Sphere"])])],
  "Physics/colliders": [Grp("fit", "Fit", [Slide("margin", "Margin", 0, 0.1, 0.01, "m", 0.005), Flip("fit", "Fit to bounds", true, Target)]), Grp("hull", "Hull", [Slide("hull", "Hull points", 8, 255, 64)])],
  "Physics/constraints": [Grp("spring", "Spring", [Slide("stiffness", "Stiffness", 0, 100, 60, "%"), Slide("damping", "Damping", 0, 100, 25, "%")]), Grp("limits", "Limits", [Slide("breaks", "Break force", 0, 100000, 0, "N", 100), Flip("collide", "Linked collide", false)])],
  "Physics/constraints/hinge": [Grp("axis", "Axis", [Pick("axis", "Axis", ["X", "Y", "Z"], "Y")]), Grp("limits", "Limits", [Slide("lower", "Lower limit", -180, 0, -45, "°"), Slide("upper", "Upper limit", 0, 180, 45, "°")]), Grp("motor", "Motor", [Flip("motor", "Motor", false)])],
  "Physics/constraints/spring": [Grp("spring", "Spring", [Slide("rest", "Rest length", 0, 2, 0.4, "m", 0.01), Slide("stiffness", "Stiffness", 0, 200000, 35000, "N/m", 500), Slide("damping", "Damping", 0, 10000, 2400, "N·s/m", 50)])],
  "Physics/edit": [Grp("axis", "Axis", [Pick("axis", "Axis", ["X", "Y", "Z"], "Y"), Flip("show", "Show limits", true)])],
  "Physics/mass": [Grp("material", "Material", [Slide("density", "Density", 1, 10000, 7800, "kg/m³", 10)]), Grp("contact", "Contact", [Slide("friction", "Friction", 0, 2, 0.8, "", 0.01), Slide("bounce", "Bounce", 0, 1, 0.1, "", 0.01)])],
  // Audio
  "Audio/sources": [Grp("playback", "Playback", [Slide("volume", "Volume", -60, 12, 0, "dB"), Flip("loop", "Loop", true)]), Grp("reach", "Reach", [Slide("inner", "Inner radius", 0, 50, 2, "m"), Slide("outer", "Outer radius", 1, 500, 40, "m")])],
  "Audio/receiver": [Grp("ears", "Ears", [Flip("follow", "Follow camera", true, Eye), Slide("height", "Ear height", 0, 3, 1.2, "m", 0.1)])],
  "Audio/shape": [Grp("falloff", "Falloff", [Pick("curve", "Curve", ["Inverse", "Linear", "Logarithmic", "Custom"]), Slide("angle", "Cone angle", 0, 360, 90, "°")])],
  "Audio/listen": [Grp("play", "Playback", [Slide("rate", "Playback rate", 0.25, 2, 1, "×", 0.05), Flip("solo", "Solo selection", false)])],
  // Forces
  "Forces/fields": [Grp("force", "Force", [Slide("strength", "Strength", 0, 100, 25, "N"), Slide("turbulence", "Turbulence", 0, 100, 20, "%")]), Grp("falloff", "Falloff", [Pick("falloff", "Falloff", ["None", "Linear", "Squared"], "Linear"), Flip("preview", "Show arrows", true)])],
  "Forces/bounds": [Grp("edge", "Edge", [Slide("blend", "Edge blend", 0, 10, 2, "m", 0.1), Flip("invert", "Invert", false)])],
  // Fluid
  "Fluid/container": [Grp("grid", "Grid", [Slide("voxel", "Voxel size", 0.01, 1, 0.1, "m", 0.01), Pick("walls", "Walls", ["Closed", "Open top", "Open"])])],
  "Fluid/sources": [Grp("flow", "Flow", [Slide("rate", "Rate", 0, 100, 20, "L/s"), Slide("speed", "Speed", 0, 20, 3, "m/s", 0.1)]), Grp("source", "Source", [Flip("surface", "From surface", false)])],
  "Fluid/liquid": [Grp("liquid", "Liquid", [Slide("viscosity", "Viscosity", 0, 100, 5, "%"), Slide("foam", "Foam", 0, 100, 30, "%")])],
  "Fluid/gas": [Grp("gas", "Gas", [Slide("temperature", "Temperature", 0, 3000, 900, "K", 10), Slide("density", "Density", 0, 100, 40, "%"), Slide("buoyancy", "Buoyancy", 0, 10, 2, "", 0.1)])],
  // Foliage
  "Foliage/paint": [Grp("stroke", "Stroke", [Slide("radius", "Radius", 1, 100, 12, "m"), Slide("density", "Density", 0, 100, 35, "%")]), Grp("scatter", "Scatter", [Slide("spacing", "Spacing", 0.1, 20, 1.5, "m", 0.1), Flip("slope", "Follow slope", true, Mountain), Flip("species", "Selected species only", true, Layers)])],
  "Foliage/select": [Grp("mode", "Selection mode", [Pick("mode", "Selection", ["Replace", "Add", "Subtract"]), Flip("species", "Same species", false)])],
  "Foliage/species": [Grp("mix", "Mix", [Slide("weight", "Mix weight", 0, 100, 50, "%"), Slide("scale", "Scale", 10, 300, 100, "%")]), Grp("variation", "Variation", [Flip("rotate", "Random turn", true)])],
  // Hair
  "Hair/groom": [Grp("stroke", "Stroke", [Slide("radius", "Radius", 1, 200, 30, "px"), Slide("strength", "Strength", 0, 100, 40, "%")]), Grp("roots", "Roots & mirror", [Flip("roots", "Lock roots", true, Lock), Flip("mirror", "Mirror X", true, FlipHorizontal2)])],
  "Hair/guides": [Grp("guides", "Guides", [Slide("count", "Guides per cm²", 1, 50, 6), Slide("segments", "Segments", 2, 64, 16)])],
  // Landscape
  "Landscape/sculpt": [Grp("stroke", "Stroke", [Slide("radius", "Radius", 1, 500, 40, "m"), Slide("strength", "Strength", 0, 100, 30, "%")]), Grp("falloff", "Falloff & mirror", [Pick("falloff", "Falloff", ["Smooth", "Linear", "Sphere", "Tip"]), Flip("mirror", "Mirror X", false, FlipHorizontal2)])],
  "Landscape/sculpt/erode": [Grp("stroke", "Stroke", [Slide("radius", "Radius", 1, 500, 60, "m")]), Grp("erosion", "Erosion", [Slide("rain", "Rain", 0, 100, 40, "%"), Slide("iterations", "Iterations", 1, 200, 40), Flip("thermal", "Thermal erosion", true)])],
  "Landscape/layers": [Grp("stroke", "Stroke", [Slide("radius", "Radius", 1, 500, 30, "m"), Slide("strength", "Strength", 0, 100, 50, "%")]), Grp("limit", "Limits", [Flip("slope", "Limit by slope", false, Mountain)])],
  "Landscape/paths": [Grp("path", "Path", [Slide("width", "Width", 2, 40, 9, "m"), Slide("flatten", "Flatten", 0, 100, 80, "%"), Slide("shoulder", "Shoulder", 0, 20, 3, "m")])],
  // Spline
  "Spline/create": [Grp("points", "Points", [Pick("shape", "Point type", ["Smooth", "Corner", "Bezier"])]), Grp("close", "Closing", [Flip("closed", "Close when done", false), Flip("surface", "Snap to surface", true, Magnet)])],
  "Spline/points": [Grp("tangents", "Tangents", [Pick("tangent", "Tangents", ["Auto", "Aligned", "Free"]), Slide("tension", "Tension", 0, 100, 50, "%"), Flip("show", "Show tangents", true, Curve)])],
  "Spline/along": [Grp("spacing", "Spacing", [Slide("spacing", "Spacing", 0.1, 50, 4, "m", 0.1), Slide("offset", "Side offset", -20, 20, 0, "m", 0.1)]), Grp("bank", "Banking", [Flip("bank", "Bank with curve", true)])],
  // LOD
  "LOD/clusters": [Grp("clusters", "Clusters", [Slide("size", "Cluster size", 32, 512, 128, "tris", 32), Flip("borders", "Lock borders", true, Lock)])],
  "LOD/levels": [Grp("error", "Error", [Slide("error", "Screen error", 0.1, 8, 1, "px", 0.1), Slide("budget", "Budget", 1, 100, 25, "k tris")])],
  "LOD/impostor": [Grp("views", "Views", [Pick("views", "Views", ["8", "16", "32", "64"], "16"), Pick("size", "Size", ["256", "512", "1024"], "512")])],
  // Tyre (plugin)
  "Tyre/profile": [Grp("profile", "Profile", [Slide("width", "Section width", 145, 355, 235, "mm", 5), Slide("aspect", "Aspect", 25, 85, 40, "%", 5), Slide("rim", "Rim", 13, 22, 18, "in")])],
  "Tyre/tread": [Grp("tread", "Tread", [Slide("depth", "Groove depth", 0, 12, 8, "mm", 0.5), Slide("pitch", "Pitch", 10, 80, 32, "mm"), Flip("directional", "Directional", true, Waves)])],
  "Tyre/sidewall": [Grp("letters", "Lettering", [Slide("height", "Lettering height", 4, 30, 12, "mm"), Flip("raised", "Raised", true)])],
  "Tyre/wear": [Grp("wear", "Wear", [Slide("amount", "Wear", 0, 100, 20, "%"), Flip("even", "Even wear", false)])],
  "Tyre/fit": [Grp("fit", "Fit", [Slide("pressure", "Pressure", 1, 4, 2.3, "bar", 0.1), Flip("tube", "Tube", false)])],
};

const Fallback = [Grp("stroke", "Stroke", [Pick("falloff", "Falloff", ["Smooth", "Linear", "None"]), Slide("strength", "Strength", 0, 100, 60, "%")]), Grp("aim", "Aim", [Pick("affects", "Affects", ["Selection", "Everything"]), Flip("mirror", "Mirror X", false, FlipHorizontal2), Flip("world", "World space", false, Globe)])];

// SettingsOf(Workspace, Group, Tool) → the tool's setting groups for the split-view panel.
export function SettingsOf(Workspace, Group, Tool)
{
  return Settings[`${Workspace}/${Group}/${Tool}`] || Settings[`${Workspace}/${Group}`] || Fallback;
}

//============================================================================================================================================
//                                                              TOOLSETTINGS.JS
//============================================================================================================================================
// 🧩 What the right-click panel shows for the current tool: its settings as fields (see Fields.jsx). Lookup order for a tool:
// "Workspace/group/tool", then "Workspace/group", then a plain fallback (falloff, symmetry, what it affects). Each tool keeps its
// own numbers, so Brush and Eraser in Texture paint remember different radii.

import { Slide, Flip, Pick } from "./Fields.jsx";
import { Magnet, FlipHorizontal2, Globe, Eye, Layers, Waves, Mountain, Lock, Target, Spline as Curve } from "lucide-react";

const Brush = (Radius = 40, Strength = 60) => [
  Slide("radius", "Radius", 1, 300, Radius, "px"),
  Slide("strength", "Strength", 0, 100, Strength, "%"),
  Slide("spacing", "Spacing", 1, 100, 12, "%"),
  Pick("falloff", "Falloff", ["Smooth", "Linear", "Sharp", "Constant"]),
  Flip("pressure", "Pen pressure", true),
  Flip("mirror", "Mirror X", false, FlipHorizontal2),
];

const Settings = {
  // Scene
  "Scene/select": [Pick("mode", "Selection", ["Replace", "Add", "Subtract", "Toggle"]), Pick("pick", "Picks", ["Pieces", "Groups", "Components"]), Flip("through", "Select through", false, Eye)],
  "Scene/transform": [Pick("space", "Space", ["World", "Local", "View"]), Pick("pivot", "Pivot", ["Centre", "Origin", "Cursor"]), Flip("snap", "Grid snap", true, Magnet), Slide("grid", "Grid size", 0.1, 10, 1, "m", 0.1)],
  "Scene/transform/rotate": [Pick("space", "Space", ["World", "Local", "View"]), Slide("angle", "Angle step", 1, 90, 15, "°"), Flip("snap", "Angle snap", true, Magnet), Flip("ring", "Show ring", true)],
  "Scene/transform/scale": [Pick("pivot", "Pivot", ["Centre", "Origin", "Cursor"]), Slide("step", "Scale step", 0.01, 1, 0.1, "×", 0.01), Flip("uniform", "Uniform", true, Lock)],
  "Scene/create": [Pick("shape", "Shape", ["Cube", "Sphere", "Cylinder", "Plane"]), Slide("size", "Size", 0.1, 20, 1, "m", 0.1), Flip("ground", "Drop to ground", true, Mountain), Flip("select", "Select after", true)],
  "Scene/create/light": [Pick("light", "Light", ["Point", "Spot", "Area", "Directional"]), Slide("intensity", "Intensity", 0, 5000, 800, "lm", 10), Slide("range", "Range", 1, 100, 12, "m"), Flip("shadow", "Shadows", true)],
  "Scene/create/camera": [Slide("focal", "Focal length", 12, 200, 35, "mm"), Slide("aperture", "Aperture f/", 1.2, 22, 2.8, "", 0.1), Flip("pilot", "Pilot view", false)],
  "Scene/measure": [Pick("units", "Units", ["Metres", "Centimetres", "Feet"]), Flip("surface", "Snap to surface", true, Magnet), Flip("keep", "Keep on screen", false)],
  "Scene/navigate": [Slide("speed", "Speed", 1, 100, 20, "m/s"), Slide("ease", "Easing", 0, 100, 40, "%"), Flip("collide", "Collide", false)],
  // UV
  "UV/select": [Pick("mode", "Selection", ["Replace", "Add", "Subtract"]), Flip("sync", "Sync with viewport", true), Flip("whole", "Whole islands", false)],
  "UV/transform": [Pick("pivot", "Pivot", ["Island centre", "Selection", "Cursor"]), Slide("snap", "Pixel snap", 0, 16, 1, "px"), Flip("lock", "Lock overlaps", false, Lock)],
  "UV/unwrap": [Pick("method", "Method", ["Angle based", "Conformal", "Minimum stretch"]), Slide("margin", "Margin", 0, 32, 4, "px"), Flip("aspect", "Correct aspect", true)],
  "UV/seams": [Slide("angle", "Sharp angle", 0, 180, 60, "°"), Flip("seamsFromSharp", "From sharp edges", false)],
  "UV/texel": [Slide("density", "Target density", 64, 4096, 1024, "px/m", 64), Pick("size", "Texture size", ["1K", "2K", "4K", "8K"], "2K")],
  "UV/pin": [Slide("iterations", "Relax steps", 1, 50, 10), Flip("borders", "Keep borders", true)],
  // Material
  "Material/assign": [Pick("target", "Assign to", ["Whole piece", "Faces", "Slot"]), Flip("instance", "As variant", false, Layers)],
  "Material/channels": [Slide("strength", "Strength", 0, 100, 100, "%"), Pick("source", "Source", ["Constant", "Texture", "Vertex colour"])],
  "Material/preview": [Pick("light", "Lighting", ["Softbox", "Overcast", "Sunset", "Night"]), Flip("rotate", "Turntable", true), Flip("floor", "Floor", true)],
  // Texture paint
  "Paint/paint": Brush(),
  "Paint/paint/eraser": Brush(60, 100),
  "Paint/paint/fill": [Pick("fill", "Fill", ["Island", "Faces", "Whole layer"]), Slide("tolerance", "Tolerance", 0, 100, 20, "%"), Flip("mask", "Respect mask", true)],
  "Paint/paint/picker": [Pick("sample", "Sample", ["Layer", "All layers"]), Slide("area", "Sample size", 1, 9, 1, "px", 2)],
  "Paint/retouch": [Slide("radius", "Radius", 1, 300, 30, "px"), Slide("strength", "Strength", 0, 100, 40, "%"), Flip("all", "Sample all layers", false, Layers)],
  "Paint/tip": [Slide("hardness", "Hardness", 0, 100, 70, "%"), Slide("angle", "Angle", 0, 360, 0, "°"), Slide("jitter", "Jitter", 0, 100, 10, "%"), Flip("follow", "Follow stroke", true)],
  "Paint/project": [Slide("opacity", "Opacity", 0, 100, 100, "%"), Slide("scale", "Scale", 10, 400, 100, "%"), Flip("backface", "Paint back faces", false)],
  // Texture baking
  "Bake/source": [Slide("distance", "Ray distance", 0.01, 2, 0.15, "m", 0.01), Pick("match", "Match", ["By name", "Always", "Closest"]), Flip("smooth", "Smooth cage", true)],
  // Physics
  "Physics/bodies": [Slide("mass", "Mass", 0.1, 5000, 1200, "kg", 0.1), Pick("shape", "Default collider", ["Convex", "Box", "Capsule", "Sphere"]), Flip("sleep", "Can sleep", true)],
  "Physics/colliders": [Slide("margin", "Margin", 0, 0.1, 0.01, "m", 0.005), Slide("hull", "Hull points", 8, 255, 64), Flip("fit", "Fit to bounds", true, Target)],
  "Physics/constraints": [Slide("stiffness", "Stiffness", 0, 100, 60, "%"), Slide("damping", "Damping", 0, 100, 25, "%"), Slide("breaks", "Break force", 0, 100000, 0, "N", 100), Flip("collide", "Linked collide", false)],
  "Physics/constraints/hinge": [Pick("axis", "Axis", ["X", "Y", "Z"], "Y"), Slide("lower", "Lower limit", -180, 0, -45, "°"), Slide("upper", "Upper limit", 0, 180, 45, "°"), Flip("motor", "Motor", false)],
  "Physics/constraints/spring": [Slide("rest", "Rest length", 0, 2, 0.4, "m", 0.01), Slide("stiffness", "Stiffness", 0, 200000, 35000, "N/m", 500), Slide("damping", "Damping", 0, 10000, 2400, "N·s/m", 50)],
  "Physics/edit": [Pick("axis", "Axis", ["X", "Y", "Z"], "Y"), Flip("show", "Show limits", true)],
  "Physics/mass": [Slide("density", "Density", 1, 10000, 7800, "kg/m³", 10), Slide("friction", "Friction", 0, 2, 0.8, "", 0.01), Slide("bounce", "Bounce", 0, 1, 0.1, "", 0.01)],
  // Audio
  "Audio/sources": [Slide("volume", "Volume", -60, 12, 0, "dB"), Slide("inner", "Inner radius", 0, 50, 2, "m"), Slide("outer", "Outer radius", 1, 500, 40, "m"), Flip("loop", "Loop", true)],
  "Audio/receiver": [Flip("follow", "Follow camera", true), Slide("height", "Ear height", 0, 3, 1.2, "m", 0.1)],
  "Audio/shape": [Pick("curve", "Curve", ["Inverse", "Linear", "Logarithmic", "Custom"]), Slide("angle", "Cone angle", 0, 360, 90, "°")],
  "Audio/listen": [Slide("rate", "Playback rate", 0.25, 2, 1, "×", 0.05), Flip("solo", "Solo selection", false)],
  // Forces
  "Forces/fields": [Slide("strength", "Strength", 0, 100, 25, "N"), Slide("turbulence", "Turbulence", 0, 100, 20, "%"), Pick("falloff", "Falloff", ["None", "Linear", "Squared"], "Linear"), Flip("preview", "Show arrows", true)],
  "Forces/bounds": [Slide("blend", "Edge blend", 0, 10, 2, "m", 0.1), Flip("invert", "Invert", false)],
  // Fluid
  "Fluid/container": [Slide("voxel", "Voxel size", 0.01, 1, 0.1, "m", 0.01), Pick("walls", "Walls", ["Closed", "Open top", "Open"])],
  "Fluid/sources": [Slide("rate", "Rate", 0, 100, 20, "L/s"), Slide("speed", "Speed", 0, 20, 3, "m/s", 0.1), Flip("surface", "From surface", false)],
  "Fluid/liquid": [Slide("viscosity", "Viscosity", 0, 100, 5, "%"), Slide("foam", "Foam", 0, 100, 30, "%")],
  "Fluid/gas": [Slide("temperature", "Temperature", 0, 3000, 900, "K", 10), Slide("density", "Density", 0, 100, 40, "%"), Slide("buoyancy", "Buoyancy", 0, 10, 2, "", 0.1)],
  // Foliage
  "Foliage/paint": [Slide("radius", "Radius", 1, 100, 12, "m"), Slide("density", "Density", 0, 100, 35, "%"), Slide("spacing", "Spacing", 0.1, 20, 1.5, "m", 0.1), Flip("slope", "Follow slope", true, Mountain), Flip("species", "Selected species only", true, Layers)],
  "Foliage/select": [Pick("mode", "Selection", ["Replace", "Add", "Subtract"]), Flip("species", "Same species", false)],
  "Foliage/species": [Slide("weight", "Mix weight", 0, 100, 50, "%"), Slide("scale", "Scale", 10, 300, 100, "%"), Flip("rotate", "Random turn", true)],
  // Hair
  "Hair/groom": [Slide("radius", "Radius", 1, 200, 30, "px"), Slide("strength", "Strength", 0, 100, 40, "%"), Flip("roots", "Lock roots", true, Lock), Flip("mirror", "Mirror X", true, FlipHorizontal2)],
  "Hair/guides": [Slide("count", "Guides per cm²", 1, 50, 6), Slide("segments", "Segments", 2, 64, 16)],
  // Landscape
  "Landscape/sculpt": [Slide("radius", "Radius", 1, 500, 40, "m"), Slide("strength", "Strength", 0, 100, 30, "%"), Pick("falloff", "Falloff", ["Smooth", "Linear", "Sphere", "Tip"]), Flip("mirror", "Mirror X", false, FlipHorizontal2)],
  "Landscape/sculpt/erode": [Slide("radius", "Radius", 1, 500, 60, "m"), Slide("rain", "Rain", 0, 100, 40, "%"), Slide("iterations", "Iterations", 1, 200, 40), Flip("thermal", "Thermal erosion", true)],
  "Landscape/layers": [Slide("radius", "Radius", 1, 500, 30, "m"), Slide("strength", "Strength", 0, 100, 50, "%"), Flip("slope", "Limit by slope", false, Mountain)],
  "Landscape/paths": [Slide("width", "Width", 2, 40, 9, "m"), Slide("flatten", "Flatten", 0, 100, 80, "%"), Slide("shoulder", "Shoulder", 0, 20, 3, "m")],
  // Spline
  "Spline/create": [Pick("shape", "Point type", ["Smooth", "Corner", "Bezier"]), Flip("closed", "Close when done", false), Flip("surface", "Snap to surface", true, Magnet)],
  "Spline/points": [Pick("tangent", "Tangents", ["Auto", "Aligned", "Free"]), Slide("tension", "Tension", 0, 100, 50, "%"), Flip("show", "Show tangents", true, Curve)],
  "Spline/along": [Slide("spacing", "Spacing", 0.1, 50, 4, "m", 0.1), Slide("offset", "Side offset", -20, 20, 0, "m", 0.1), Flip("bank", "Bank with curve", true)],
  // LOD
  "LOD/clusters": [Slide("size", "Cluster size", 32, 512, 128, "tris", 32), Flip("borders", "Lock borders", true, Lock)],
  "LOD/levels": [Slide("error", "Screen error", 0.1, 8, 1, "px", 0.1), Slide("budget", "Budget", 1, 100, 25, "k tris")],
  "LOD/impostor": [Pick("views", "Views", ["8", "16", "32", "64"], "16"), Pick("size", "Size", ["256", "512", "1024"], "512")],
  // Tyre (plugin)
  "Tyre/profile": [Slide("width", "Section width", 145, 355, 235, "mm", 5), Slide("aspect", "Aspect", 25, 85, 40, "%", 5), Slide("rim", "Rim", 13, 22, 18, "in")],
  "Tyre/tread": [Slide("depth", "Groove depth", 0, 12, 8, "mm", 0.5), Slide("pitch", "Pitch", 10, 80, 32, "mm"), Flip("directional", "Directional", true, Waves)],
  "Tyre/sidewall": [Slide("height", "Lettering height", 4, 30, 12, "mm"), Flip("raised", "Raised", true)],
  "Tyre/wear": [Slide("amount", "Wear", 0, 100, 20, "%"), Flip("even", "Even wear", false)],
  "Tyre/fit": [Slide("pressure", "Pressure", 1, 4, 2.3, "bar", 0.1), Flip("tube", "Tube", false)],
};

const Fallback = [Pick("affects", "Affects", ["Selection", "Everything"]), Pick("falloff", "Falloff", ["Smooth", "Linear", "None"]), Flip("mirror", "Mirror X", false, FlipHorizontal2), Flip("world", "World space", false, Globe)];

export function SettingsOf(Workspace, Group, Tool)
{
  return Settings[`${Workspace}/${Group}/${Tool}`] || Settings[`${Workspace}/${Group}`] || Fallback;
}

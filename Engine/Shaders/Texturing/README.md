# 🎨 `Engine/Shaders/Texturing/` — Pure-GPU Texture Paint & Decal Stamp `.slang` Shaders

Vulkan 1.3 + SPIR-V 1.3 `.slang` shader suite powering the **Texture Paint Studio (`FrontierTexturePaint`)** with zero CPU texel rasterization and zero `ImDrawList` 3D overlays.

| Shader File | Entry Points | Responsibility |
| :--- | :--- | :--- |
| `TexturePaintShaderLayouts.slang` | *(Shared Header)* | 16-byte-aligned UBO/SSBO layouts, deterministic 2D/3D FBM noise, and the 16-preset `Stamp Studio` analytical/procedural SDF & impasto relief kernel (`EvaluateStampPresetGpu`). |
| `TexturePaintUvSurfaceRasterization.slang` | `VertexEntry`, `FragmentEntry` | Hardware UV-space G-buffer rasterizer exporting `WorldPos`, `SmoothNormal`, `Tangent`, `PartOrdinal`, `IslandOrdinal`, UV-derivative mean curvature, cavity AO, and anti-aliased UV wireframe. |
| `TexturePaintStrokeStampCompute.slang` | `ComputeEntry` | GPU brush dab batch splatting, per-channel eraser, flood fill (`AssetPart`, `UvIsland`, `WholeMesh`), 16-shape `Stamp Studio` decals, bridged 22-channel custom stamps (`FrontierStamp`), and typography glyph decals with 3D tangent-plane projection. |
| `TexturePaintLayerStackCompute.slang` | `CompositeEntry`, `DilateEntry` | 22-channel OpenPBR 1.1 `RGBA16F × 6` layer compositor across all 8 layer categories, 10 blend modes, smart wear generators, 3D Euclidean gradients, and UV gutter seam dilation. |
| `TexturePaintSpatialRasterization.slang` | `VertexEntry`, `FragmentEntry` | Hardware Reverse-Z 3D visibility & `R32G32B32A32_UINT` pick G-buffer rasterizer. |
| `TexturePaintViewportResolveCompute.slang` | `SpatialEntry`, `UvEntry` | 10-lobe OpenPBR 1.1 3D viewport & 2D UV canvas resolver, 22 diagnostic channel inspectors, and GPU 3D wireframe / live decal cursor / 3D gradient gizmo / 3D curve overlays. |
| `TexturePaintThumbnailCompute.slang` | `StampSheetEntry`, `LayerStripEntry` | GPU batch thumbnail renderer for the 16 `Stamp Studio` cards and Layer Stack Outliner tiles. |

# Vulkan 1.3 + `.slang` GPU Texture Paint, Stamp & Pattern Studios Report

> **Executive Summary**: Completed `TexturePaintWorkspaceHost` (`FrontierTexturePaint`), `StampWorkspaceHost` (`FrontierStamp`), and `PatternWorkspaceHost` (`FrontierPattern`) with **100% GPU execution** on Vulkan 1.3 + `.slang` SPIR-V 1.3 pipelines, zero-copy `VkImageView` ImGui/Swapchain presentation, GPU `.slang` viewport overlays (`VectorGuideOverlay.slang` + brush/stamp cursor rings), and direct GPU `VkImage` transfers (`"bridge.paint_stamp"` / `"bridge.paint_pattern"`).

---

## 1. Vulkan 1.3 + `.slang` Shader Suite (`Engine/Shaders/Texturing/` & `Engine/Shaders/Vector/`)

All 11 Texturing SPIR-V 1.3 shader entry points plus `VectorGuideOverlay.slang` compile cleanly via `slangc` (`-profile spirv_1_3 -matrix-layout-row-major`) inside `CMakeLists.txt` (`FrontierShaders`):

| `.slang` Source | Entry Point | Stage | Output `.spv` | GPU Responsibility |
| :--- | :--- | :--- | :--- | :--- |
| `TexturePaintUvSurfaceRasterization.slang` | `VertexEntry` / `FragmentEntry` | `vertex` / `fragment` | `TexturePaintUvSurfaceRasterization.{vert,frag}.spv` | Rasterizes 3D mesh into UV-atlas `RGBA32F` world-position, tangent-frame, curvature, AO, and `Part/Island` G-buffer |
| `TexturePaintSpatialRasterization.slang` | `VertexEntry` / `FragmentEntry` | `vertex` / `fragment` | `TexturePaintSpatialRasterization.{vert,frag}.spv` | Rasterizes 3D orbit viewport geometry (`RightHandedZUp`, `[0..1]` clip depth) for surface picking and OpenPBR shading |
| `TexturePaintStrokeStampCompute.slang` | `ComputeEntry` | `compute` | `TexturePaintStrokeStampCompute.comp.spv` | Evaluates 3D tangent-projected brush dabs, 6 procedural tips, 16 GPU stamps, custom GPU `Stamp` decals, typography stamps, `Eraser`, `Clone`, `Smudge`, and `FloodFill` directly on persistent `RGBA16F` layer arrays |
| `TexturePaintLayerStackCompute.slang` | `CompositeEntry` | `compute` | `TexturePaintLayerStackCompute.comp.spv` | Composites up to 16 layers (`Paint`, `Fill`, `Material`, `Procedural`, `Wear`, `Text`, `Stamp`, `Gradient3D`), 10 blend modes, curvature/AO/height masks, and 22 OpenPBR 1.1 channels |
| `TexturePaintLayerStackCompute.slang` | `DilateEntry` | `compute` | `TexturePaintUvDilationCompute.comp.spv` | Jump-flood / multi-pass UV island seam dilation preventing mipmap bleed across UV seams |
| `TexturePaintViewportResolveCompute.slang` | `SpatialEntry` | `compute` | `TexturePaintSpatialResolveCompute.comp.spv` | Evaluates full 22-channel OpenPBR 1.1 surface shading (GGX, coat, sheen, iridescence, anisotropy, transmission, emission), channel solo inspection, wireframe, and GPU cursor rings |
| `TexturePaintViewportResolveCompute.slang` | `UvEntry` | `compute` | `TexturePaintUvResolveCompute.comp.spv` | Resolves 2D UV atlas checkerboard, pan/zoom, OpenPBR/channel solo view, UV seam cage, and GPU brush/stamp preview ring |
| `TexturePaintThumbnailCompute.slang` | `StampSheetEntry` | `compute` | `TexturePaintStampSheetThumb.comp.spv` | Generates the 4×4 GPU `StampSheetView` decal preview atlas (`256×256 RGBA8`) |
| `TexturePaintThumbnailCompute.slang` | `LayerStripEntry` | `compute` | `TexturePaintLayerStripThumb.comp.spv` | Generates live per-layer composited thumbnails (`LayerStripView`) for `TexturePaintLayerStackPane` |
| `VectorGuideOverlay.slang` | `VertexEntry` / `FragmentEntry` | `vertex` / `fragment` | `VectorGuideOverlay.{vert,frag}.spv` | Renders anti-aliased SDF LinearGradient connector segments and colour-stop rings directly onto `VectorCanvasRasterizer`'s GPU colour attachment |

---

## 2. Zero-Copy GPU `VkImageView` Presentation & Cross-Workspace GPU Bridges

| GPU Texture Key | Source `VkImageView` | Consumer Surface |
| :--- | :--- | :--- |
| `0xF700'0000'0000'0001ull` | `VectorCanvasRasterizer::InspectStackedColorView()` | `PatternWorkspaceHost` & `StampWorkspaceHost` (`ViewportProjectionPane::AssignExternalGpuImage`) |
| `0xF700'7001'0000'0001ull` | `VulkanTexturePaintRasterizer::InspectSpatialViewportView()` | `TexturePaintViewportPane` 3D Surface Viewport |
| `0xF700'7001'0000'0002ull` | `VulkanTexturePaintRasterizer::InspectUvViewportView()` | `TexturePaintViewportPane` 2D UV Atlas Viewport |
| `0xF700'7001'0000'0003ull` | `VulkanTexturePaintRasterizer::InspectStampSheetView()` | `TexturePaintViewportPane` Stamp Studio 4×4 Decal Grid |
| `0xF700'7001'0000'0004ull` | `VulkanTexturePaintRasterizer::InspectLayerStripView()` | `TexturePaintLayerStackPane` Live Layer Stack Swatches |

- **GPU Stamp -> Texture Paint Bridge (`"bridge.paint_stamp"`)**: Clicking **`Use Stamp`** in `StampWorkspaceHost` rasterizes the active vector/PBR decal on GPU (`VectorCanvasRasterizer::RasterizeVectorCanvas`) and copies `InspectStackedColorImage()` + `InspectStackedPbrAImage()` via `vkCmdBlitImage` directly into `VulkanTexturePaintRasterizer`'s `CustomStampColorImage` / `CustomStampPbrImage` (`ReceiveStampFromVectorRasterizer`).
- **GPU Pattern -> Texture Paint Bridge (`"bridge.paint_pattern"`)**: Clicking **`Use in Paint`** in `PatternWorkspaceHost` blits the GPU seamless vector tile directly into `VulkanTexturePaintRasterizer`'s `CustomPatternColorImage` / `CustomPatternPbrImage` (`ReceivePatternFromVectorRasterizer`) and activates a GPU `Fill` layer.
- **Desktop Executables & CLI Entry**:
  - `FrontierTexturePaint` (standalone app) and `Frontier --paint` / `Frontier --standalone-paint`
  - `FrontierStamp` (standalone app) and `Frontier --stamp` / `Frontier --standalone-stamp`
  - `FrontierPattern` (standalone app) and `Frontier --pattern` / `Frontier --standalone-pattern`
  - `HostWorkspaceTarget::TexturePaintWorkspace = 9u` in `WorkspaceCapabilityRegister` and `Paint` quick-domain pill in `ContentBrowserPanel`.

---

## 3. Dual-UV (`UV0` / `UV1`) Isotropic Chart Synthesis, Camera-Projected 3D Strokes & Stationary Studio Menus (`2026-12-06`)

| Capability | Concrete GPU / Workspace Implementation |
| :--- | :--- |
| **Dual-UV Channel Pipeline (`UV0` + `UV1`)** | `StudyGeometryBuilder::SynthesizeDisconnectedSecondaryUvSet` classifies faces by `(PartGroupOrdinal, NormalAxisOctant)` (`6` octants/part), normalizes each populated chart isotropically to its tight bounding span (`UniformSpan`), and packs non-overlapping padded islands into `UV1` (`TEXCOORD_1`). Header bar exposes instant `UV0` \| `UV1` switching + live island badge. |
| **3D Camera-Screen Footprint Projection & 5-Tap Depth Occlusion** | `EvaluateCameraProjectedFootprint` (`TexturePaintStrokeStampCompute.slang`) projects surface world positions through the active stroke camera basis (`41.5 deg` vertical FOV, `RightHandedZUp`), enforces double-sided `WindingSign` facing, and cross-checks 5-tap hardware visibility depth (`SpatialWorldPosTex` / `SpatialTangentHitTex`) so front strokes never bleed through to 180-deg occluded back walls. |
| **Full-Atlas Persistent Layer UV Scale & Voronoi Gutter Dilation** | `SynchronizeLayerStackGpu` restricts `PatternRepeats` UV division strictly to tiled `Fill` (`FillPatternMode >= 3` / `UseCustomPattern`) and `Material` layers so `Paint`, `Stamp`, and `Text` layers map `1:1` across `[0, 1]^2`; `DilateEntry` performs nearest-texel Voronoi seam padding without blending across narrow inter-island gutters, and `ApplyViewportPointerStroke` rejects empty UV-gutter clicks (`QueryUvSurfaceAttributesGpu`). |
| **2D UV Pan/Zoom Picking Parity & Stationary Right-Click Studio Menus** | `PickUvSurface` matches `TexturePaintViewportResolveCompute.slang` (`UvEntry`) aspect/zoom/pan transform (`RawV = 1 - Sample.y`); right-click drag orbits/pans while stationary right-click (`< 5 px`) opens contextual `PixelSpace` Studio cards (`Brush` / `Eraser` / `Fill` / `Stamp` / `Text` / `Gradient` / `Curve` / `Viewport` / `2D UV`). |

---

## 4. CTest & Standalone Verification Results

| Target | Result | Coverage |
| :--- | :---: | :--- |
| `TexturePaintWorkspaceUIValidation` | 🟢 **PASSED** | 100% GPU `VulkanTexturePaintRasterizer` + `ImGuiOverlayRasterization`: 3D picking, camera-projected strokes, 180-deg back-wall depth occlusion (`PeakFrontDelta >= 25`, `BackDelta <= 3`), custom multi-part overlapping-`UV0` Wavefront OBJ `UV1` isolation (`PeakLeftDelta >= 40`, `PeakRightDelta == 0`), GPU `Stamp` bridge, Text stamp, 3D Gradient, Mask, Undo/Redo, `.PaintSpace` / `.TextureSpace` / PNG export, and 11 PNG exhibits (`12..20`, `26`, `30`) |
| `PatternStampWorkspaceUIValidation` | 🟢 **PASSED** | 78 `ControlIcon` contours + 100% GPU zero-copy `PatternWorkspaceHost` & `StampWorkspaceHost` presentation + `.slang` `VectorGuideOverlay` LinearGradient gizmo (`05..08`, `21..25`) |
| `FrontierTexturePaintExecutableSmoke` | 🟢 **PASSED** | Standalone `FrontierTexturePaint --frames=3` Vulkan 1.3 + `ContentBrowser` boot & teardown |
| `FrontierStampExecutableSmoke` | 🟢 **PASSED** | Standalone `FrontierStamp --frames=3` Vulkan 1.3 + `ContentBrowser` boot & teardown |
| `FrontierPatternExecutableSmoke` | 🟢 **PASSED** | Standalone `FrontierPattern --frames=3` Vulkan 1.3 + `ContentBrowser` boot & teardown |

---

## 5. Visual Proofs (`Exhibits/Images/Texturing/`)

### 5.1 Non-Overlapping `UV1` Disconnected Island Atlas + Camera-Projected Stroke & 22-deg Star Decal (`30-TexturePaintProjectedUv1Split.png`)
![Projected UV1 Split View](../../Exhibits/Images/Texturing/30-TexturePaintProjectedUv1Split.png)

### 5.2 `FrontierTexturePaint` Standalone Desktop Application (`27-FrontierTexturePaintStandaloneApp.png`)
![FrontierTexturePaint Standalone Desktop Application](../../Exhibits/Images/Texturing/27-FrontierTexturePaintStandaloneApp.png)

### 4.2 GPU 3D Surface + 2D UV Split with Projected GPU Text, Stamp & Point Gradient (`26-TexturePaintGpuStampTextSplit.png`)
![GPU Stamp, Text & Gradient Split](../../Exhibits/Images/Texturing/26-TexturePaintGpuStampTextSplit.png)

### 4.3 Stamp Studio Modal — Zero-Copy 4×4 GPU `StampSheetView` Thumbnails (`16-TexturePaintStampStudio.png`)
![Texture Paint Stamp Studio](../../Exhibits/Images/Texturing/16-TexturePaintStampStudio.png)

### 4.4 `StampWorkspaceHost` (`FrontierStamp`) — Zero-Copy GPU Decal Canvas & `Use Stamp` Bridge (`07-StampWorkspaceMain.png`)
![Stamp Workspace Main](../../Exhibits/Images/Texturing/07-StampWorkspaceMain.png)

### 4.5 `PatternWorkspaceHost` (`FrontierPattern`) — `.slang` `VectorGuideOverlay` LinearGradient Gizmo (`23-PatternLinearSceneFill.png`)
![Pattern Linear Scene Fill](../../Exhibits/Images/Texturing/23-PatternLinearSceneFill.png)

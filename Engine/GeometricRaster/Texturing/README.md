# Engine/GeometricRaster/Texturing

Vulkan 1.3 + `.slang` GPU rasterization backends for 3D/2D texture baking, live PBR texture painting, and procedural/vector stamp projection.

## Components
- `TextureBakerRasterizer.{h,cpp}`: GPU UV and 3D study geometry preview rasterizer for `FrontierTextureBaker`.
- `VulkanTexturePaintRasterizer.{h,cpp}`: 100% GPU rasterizer for `FrontierTexturePaint`:
  - Rasterizes UV-space 4-MRT surface attribute atlases (`PosMask`, `NormPart`, `TangentHanded`, `CurvatureAo`) and 3D 5-color+depth visibility/pick G-buffers via dynamic rendering (`vkCmdBeginRendering`).
  - Maintains persistent GPU `VK_IMAGE_VIEW_TYPE_2D_ARRAY` per-layer color and PBR stacks (`RGBA16F`) with incremental cursor cursors (`ProcessedDabCount`, `ProcessedStampCount`, `ProcessedFillCount`) so unlimited stroke lengths never degrade frame time.
  - Rasterizes Text Stamp typography and `.svg`/`.VectorSpace` custom stamps/patterns on the GPU via `VectorCanvasRasterizer` + `vkCmdBlitImage`.
  - Executes 22-channel PBR stack compositing, UV island seam dilation, 3D PBR + wireframe/cursor/curve gizmos, 2D UV canvas + grid/island/cursor gizmos, GPU surface picking/eyedropper, and GPU `StampSheet`/`LayerStrip` thumbnail atlases.

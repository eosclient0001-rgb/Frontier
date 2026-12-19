/*========================================================================================================================================
                                                       VULKANTEXTUREPAINTRASTERIZER.H
========================================================================================================================================*/
// 🧩 VulkanTexturePaintRasterizer — GPU PBR brush, stamp, fill, and bake rasterization interface

#pragma once

// 🧩 Pure-GPU Vulkan 1.3 + .slang Texture Paint & Stamp rasterizer: UV G-buffer, incremental GPU stroke/eraser/flood-fill/stamp/text compute,
//    22-channel OpenPBR 1.1 layer compositor, Reverse-Z 3D spatial visibility + GPU pick, and zero-copy VkImageView presentation.

#include "Engine/GeometricRaster/Baking/StudyGeometryBuilder.h"
#include "Engine/GeometricRaster/Compute/ComputeDispatchEncoder.h"
#include "Engine/GeometricRaster/Compute/TimelineTransferRegister.h"
#include "Engine/GeometricRaster/Vector/VectorCanvasRasterizer.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"
#include "Engine/Workspaces/Texturing/TexturePaintSession.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <string>
#include <unordered_map>
#include <vector>

namespace Frontier::GeometricRaster
{

//------------------------------------------------------------------------------------------------------------------------
//                                                    RASTERIZER CLASS
//------------------------------------------------------------------------------------------------------------------------

class VulkanTexturePaintRasterizer
{
public:
    static constexpr uint32_t MaxPersistentLayerSlices = 32u;
    static constexpr uint32_t StampSheetTilePx         = 64u;
    static constexpr uint32_t LayerStripTilePx         = 32u;

    VulkanTexturePaintRasterizer() = default;
    ~VulkanTexturePaintRasterizer();

    VulkanTexturePaintRasterizer(const VulkanTexturePaintRasterizer&)            = delete;
    VulkanTexturePaintRasterizer& operator=(const VulkanTexturePaintRasterizer&) = delete;

    [[nodiscard]] bool InitializeRasterizer(
        VulkanInterchange*           TargetDevice,
        const std::filesystem::path& CompiledShaderDirectory,
        const std::filesystem::path& RepositoryRootPath = {},
        std::string*                 OptionalDiagnostic = nullptr);

    void TeardownRasterizer() noexcept;

    [[nodiscard]] bool Ready() const noexcept
    {
        return DeviceInterchange != nullptr && DeviceInterchange->Ready() && PipelinesInitialized;
    }

    //--------------------------------------------------------------------------------------------------------------------
    //                                 GPU LAYER STACK + 3D / 2D VIEWPORT EXECUTION
    //--------------------------------------------------------------------------------------------------------------------

    [[nodiscard]] bool SynchronizeLayerStackGpu(const Workspaces::TexturePaintSession& Session);

    [[nodiscard]] bool RenderSpatialViewport(
        uint32_t                               WidthPx,
        uint32_t                               HeightPx,
        const Workspaces::TexturePaintSession& Session,
        std::vector<uint8_t>*                  OptionalOutRgba8 = nullptr);

    [[nodiscard]] bool RenderUvCanvasViewport(
        uint32_t                               WidthPx,
        uint32_t                               HeightPx,
        const Workspaces::TexturePaintSession& Session,
        std::vector<uint8_t>*                  OptionalOutRgba8 = nullptr);

    [[nodiscard]] bool RenderWorkspaceThumbnailsGpu(
        const Workspaces::TexturePaintSession& Session,
        bool                                   ReadbackLayerStripCpu = false);

    [[nodiscard]] bool ExtractLayerThumbnailRgba8(
        const Workspaces::TexturePaintSession& Session,
        uint32_t                               LayerId,
        uint32_t                               ThumbSizePx,
        std::vector<uint8_t>&                  OutRgba8);

    //--------------------------------------------------------------------------------------------------------------------
    //                                    GPU 3D SURFACE PICKING & EYEDROPPER
    //--------------------------------------------------------------------------------------------------------------------

    [[nodiscard]] Workspaces::PaintSurfaceHitReading PickSpatialSurfaceGpu(int32_t PixelX, int32_t PixelY);

    [[nodiscard]] Workspaces::PaintSurfaceHitReading QueryUvSurfaceAttributesGpu(float U, float V);

    [[nodiscard]] bool SampleCompositedSurfaceAtUvGpu(
        float      U,
        float      V,
        ColorRgba& OutAlbedo,
        float&     OutRoughness,
        float&     OutMetalness,
        float&     OutHeight);

    //--------------------------------------------------------------------------------------------------------------------
    //                        LIVE GPU STAMP / PATTERN / BAKING BRIDGES & EXTERNAL ASSET IMPORTS
    //--------------------------------------------------------------------------------------------------------------------

    [[nodiscard]] bool ReceiveStampFromVectorRasterizer(
        VectorCanvasRasterizer& VectorRasterizer,
        std::string_view        StampTitle);

    [[nodiscard]] bool ReceivePatternFromVectorRasterizer(
        VectorCanvasRasterizer& VectorRasterizer,
        std::string_view        PatternTitle);

    [[nodiscard]] bool LoadCustomStampFromVectorOrSvgFile(
        const std::filesystem::path& VectorOrSvgPath,
        std::string*                 OptionalDiagnostic = nullptr);

    [[nodiscard]] bool LoadCustomPatternFromVectorOrSvgFile(
        const std::filesystem::path& VectorOrSvgPath,
        std::string*                 OptionalDiagnostic = nullptr);

    [[nodiscard]] bool UploadCustomStampRgba8(
        const uint8_t*   RgbaBytes,
        uint32_t         WidthPx,
        uint32_t         HeightPx,
        std::string_view StampTitle);

    [[nodiscard]] bool UploadCustomPatternRgba8(
        const uint8_t*   RgbaBytes,
        uint32_t         WidthPx,
        uint32_t         HeightPx,
        std::string_view PatternTitle);

    [[nodiscard]] bool UploadExternalBakedCurvAoRgba8(
        const uint8_t* RgbaBytes,
        uint32_t       WidthPx,
        uint32_t       HeightPx);

    [[nodiscard]] bool ImportStudyMeshFromDisk(
        const std::filesystem::path& FilePath,
        std::string*                 OptionalDiagnostic = nullptr);

    //--------------------------------------------------------------------------------------------------------------------
    //                                 GPU TEXTURE EXPORT & .TEXTURESPACE READBACK
    //--------------------------------------------------------------------------------------------------------------------

    [[nodiscard]] bool ReadbackCompositedChannelMapRgba8(
        uint32_t              MapSelector, // 0=AlbedoOpacity, 1=Normal, 2=RoughMetalHeightAo, 3=EmissiveClearcoat
        std::vector<uint8_t>& OutRgba8,
        uint32_t&             OutExtentPx);

    [[nodiscard]] bool UploadImportedBaseAlbedoRgba8(
        const uint8_t* RgbaBytes,
        uint32_t       WidthPx,
        uint32_t       HeightPx,
        uint32_t       TargetLayerSlice);

    //--------------------------------------------------------------------------------------------------------------------
    //                              ZERO-COPY IMGUI VKIMAGEVIEW PRESENTATION ACCESSORS
    //--------------------------------------------------------------------------------------------------------------------

    [[nodiscard]] VkImageView QuerySpatialViewportView() const noexcept   { return SpatialViewportImage.ViewHandle; }
    [[nodiscard]] uint64_t    QuerySpatialGeneration() const noexcept     { return SpatialTargetGeneration; }
    [[nodiscard]] uint32_t    QuerySpatialWidthPx() const noexcept        { return SpatialTarget.WidthPx; }
    [[nodiscard]] uint32_t    QuerySpatialHeightPx() const noexcept       { return SpatialTarget.HeightPx; }

    [[nodiscard]] VkImageView QueryUvViewportView() const noexcept        { return UvViewportImage.ViewHandle; }
    [[nodiscard]] uint64_t    QueryUvGeneration() const noexcept          { return UvTargetGeneration; }
    [[nodiscard]] uint32_t    QueryUvWidthPx() const noexcept             { return UvViewportImage.WidthPx; }
    [[nodiscard]] uint32_t    QueryUvHeightPx() const noexcept            { return UvViewportImage.HeightPx; }
    [[nodiscard]] uint32_t    QueryActiveMeshUvIslandCount() const noexcept
    {
        return (CachedUvSetIndex == 1u) ? CachedStudyGeometry.Uv1IslandCount : CachedStudyGeometry.UvIslandCount;
    }
    [[nodiscard]] uint32_t    QueryActiveMeshPartCount() const noexcept   { return CachedStudyGeometry.PartGroupCount; }

    [[nodiscard]] VkImageView QueryStampSheetView() const noexcept        { return StampSheetThumbImage.ViewHandle; }
    [[nodiscard]] uint64_t    QueryStampSheetGeneration() const noexcept  { return ThumbnailGeneration; }

    [[nodiscard]] VkImageView QueryLayerStripView() const noexcept        { return LayerStripThumbImage.ViewHandle; }
    [[nodiscard]] uint64_t    QueryLayerStripGeneration() const noexcept  { return ThumbnailGeneration; }
    [[nodiscard]] bool        QueryLayerStripUvRect(uint32_t LayerId, float& OutU0, float& OutU1) const noexcept;

    [[nodiscard]] bool        HasCustomGpuStamp() const noexcept          { return CustomStampColor.WidthPx > 2u; }
    [[nodiscard]] bool        HasCustomGpuPattern() const noexcept        { return CustomPatternColor.WidthPx > 2u; }

    [[nodiscard]] static uint32_t ResolveStampPresetOrdinal(std::string_view StampName) noexcept;

private:
    struct GraphicsPipelineBundle
    {
        VkShaderModule        VertShader    = VK_NULL_HANDLE;
        VkShaderModule        FragShader    = VK_NULL_HANDLE;
        VkDescriptorSetLayout SlotLayout    = VK_NULL_HANDLE;
        VkPipelineLayout      ProgramLayout = VK_NULL_HANDLE;
        VkPipeline            Pipeline      = VK_NULL_HANDLE;
    };

    struct ArrayImage2DResource
    {
        VkImage                  ImageHandle  = VK_NULL_HANDLE;
        VkDeviceMemory           MemoryHandle = VK_NULL_HANDLE;
        VkImageView              ArrayView    = VK_NULL_HANDLE;
        std::vector<VkImageView> SliceViews   {};
        uint32_t                 ExtentPx     = 0u;
        uint32_t                 LayerCount   = 0u;
        VkFormat                 Format       = VK_FORMAT_UNDEFINED;
    };

    struct UvSurfaceGBuffer
    {
        DeviceImageResource PosMaskImage    {};
        DeviceImageResource NormPartImage   {};
        DeviceImageResource TangIslandImage {};
        DeviceImageResource CurvAoWireImage {};
        VkFramebuffer       Framebuffer     = VK_NULL_HANDLE;
        uint32_t            ExtentPx        = 0u;
    };

    struct SpatialVisibilityGBuffer
    {
        DeviceImageResource UvPartIslandImage {};
        DeviceImageResource WorldPosWireImage {};
        DeviceImageResource NormalHandImage   {};
        DeviceImageResource TangentHitImage   {};
        DeviceImageResource PickImage         {};
        DeviceImageResource DepthImage        {};
        VkFramebuffer       Framebuffer       = VK_NULL_HANDLE;
        uint32_t            WidthPx           = 0u;
        uint32_t            HeightPx          = 0u;
    };

    struct LayerGpuProgressState
    {
        uint32_t SliceIndex          = 0u;
        std::size_t ProcessedDabs    = 0u;
        std::size_t ProcessedStamps  = 0u;
        std::size_t ProcessedFills   = 0u;
        uint64_t LastStampStateHash  = 0ull;
    };

    [[nodiscard]] bool CreateGraphicsPipelines(const std::filesystem::path& ShaderDir, std::string* OutDiag);
    void               DestroyGraphicsPipeline(GraphicsPipelineBundle& Bundle) noexcept;

    [[nodiscard]] bool AllocateArrayImage2D(
        uint32_t              ExtentPx,
        uint32_t              Layers,
        VkFormat              Format,
        VkImageUsageFlags     Usage,
        ArrayImage2DResource& OutResource);
    void ReleaseArrayImage2D(ArrayImage2DResource& Resource) noexcept;

    [[nodiscard]] bool EnsureStudyMeshUploaded(const Workspaces::TexturePaintSession& Session);
    [[nodiscard]] bool EnsureAtlasTargets(uint32_t ResolutionPx);
    void               ReleaseAtlasTargets() noexcept;

    [[nodiscard]] bool EnsureSpatialTargets(uint32_t WidthPx, uint32_t HeightPx);
    void               ReleaseSpatialTargets() noexcept;
    [[nodiscard]] bool RenderSpatialVisibilityForCamera(
        uint32_t WidthPx,
        uint32_t HeightPx,
        const void* SpatialConfigPtr);

    [[nodiscard]] bool EnsureUvViewportImage(uint32_t WidthPx, uint32_t HeightPx);
    [[nodiscard]] bool EnsureThumbnailTargets();
    [[nodiscard]] bool EnsureDefaultAuxiliaryTextures();
    [[nodiscard]] bool EnsureGlyphStampTexture(
        std::string_view Utf8Text,
        uint32_t         FontIndex,
        uint32_t         WeightIndex,
        bool             ItalicFlag,
        uint32_t         AlignIndex);

    [[nodiscard]] bool UploadRgba8ToFloat16Image(
        const uint8_t*       RgbaBytes,
        uint32_t             WidthPx,
        uint32_t             HeightPx,
        DeviceImageResource& TargetImage);

    [[nodiscard]] bool BlitGpuImageToFloat16Target(
        const DeviceImageResource& SourceImage,
        VkImageLayout              SourceCurrentLayout,
        uint32_t                   DestExtentPx,
        DeviceImageResource&       TargetImage);

    void RasterizeUvSurfaceGBufferOnGpu();
    void ConstructSpatialViewportConfig(
        uint32_t                               WidthPx,
        uint32_t                               HeightPx,
        const Workspaces::TexturePaintSession& Session,
        void*                                  OutSpatialConfigPtr) const noexcept;

    VulkanInterchange*        DeviceInterchange       = nullptr;
    std::filesystem::path     ShaderDirectory         {};
    std::filesystem::path     RepoRootDirectory       {};
    ComputeDispatchEncoder    ComputeEncoder          {};
    TimelineTransferRegister  TransferRegister        {};
    VectorCanvasRasterizer    InternalVectorStampRasterizer {};

    VkRenderPass              UvMrtRenderPass         = VK_NULL_HANDLE;
    VkRenderPass              SpatialMrtRenderPass    = VK_NULL_HANDLE;
    GraphicsPipelineBundle    UvSurfacePipeline       {};
    GraphicsPipelineBundle    SpatialVisPipeline      {};
    VkDescriptorPool          GraphicsDescPool        = VK_NULL_HANDLE;
    VkSampler                 LinearClampSampler      = VK_NULL_HANDLE;
    VkSampler                 LinearWrapSampler       = VK_NULL_HANDLE;

    uint32_t                  StrokeStampProgram      = UINT32_MAX;
    uint32_t                  LayerCompositeProgram   = UINT32_MAX;
    uint32_t                  UvDilationProgram       = UINT32_MAX;
    uint32_t                  SpatialResolveProgram   = UINT32_MAX;
    uint32_t                  UvResolveProgram        = UINT32_MAX;
    uint32_t                  StampSheetProgram       = UINT32_MAX;
    uint32_t                  LayerStripProgram       = UINT32_MAX;
    bool                      PipelinesInitialized    = false;

    // Active 3D Mesh Geometry on GPU
    Baking::PreparedStudyPair CachedStudyGeometry     {};
    Workspaces::PaintStudyAsset CachedStudyAsset      = Workspaces::PaintStudyAsset::Count;
    std::filesystem::path     CachedCustomMeshPath    {};
    uint32_t                  CachedUvSetIndex        = UINT32_MAX;
    DeviceBufferResource      MeshVertexBuffer        {};
    uint32_t                  MeshVertexCount         = 0u;
    bool                      UvGBufferDirty          = true;
    bool                      SpatialVisibilityValid  = false;
    float                     LastVisCamEye[3]        { 0.0f, 0.0f, 0.0f };
    float                     LastVisCamFwd[3]        { 0.0f, 1.0f, 0.0f };
    uint32_t                  LastVisWidthPx          = 0u;
    uint32_t                  LastVisHeightPx         = 0u;

    // UV-Space G-Buffer + Persistent Layer Arrays + 22-Channel Composited Stack
    UvSurfaceGBuffer          UvGBuffer               {};
    ArrayImage2DResource      PersistentColors        {};
    ArrayImage2DResource      PersistentPbrA          {};
    ArrayImage2DResource      PersistentPbrB          {};
    DeviceImageResource       StackedColor            {};
    DeviceImageResource       StackedPbrPackA         {};
    DeviceImageResource       StackedPbrPackB         {};
    DeviceImageResource       StackedPbrPackC         {};
    DeviceImageResource       StackedPbrPackD         {};
    DeviceImageResource       StackedPbrExtra         {};

    // Auxiliary Stamp / Pattern / Glyph / Baked Textures on GPU
    DeviceImageResource       CustomStampColor        {};
    DeviceImageResource       CustomStampPbrA         {};
    DeviceImageResource       CustomPatternColor      {};
    DeviceImageResource       CustomPatternPbrA       {};
    DeviceImageResource       GlyphStampImage         {};
    DeviceImageResource       ExternalBakedCurvAo     {};
    bool                      HasExternalBakedMaps    = false;
    uint64_t                  CachedGlyphSignature    = 0ull;

    // 3D Spatial + 2D UV + Thumbnail Output Targets
    SpatialVisibilityGBuffer  SpatialTarget           {};
    DeviceImageResource       SpatialViewportImage    {};
    DeviceImageResource       UvViewportImage         {};
    DeviceImageResource       StampSheetThumbImage    {};
    DeviceImageResource       LayerStripThumbImage    {};

    // Host-writable uniform & batch SSBO staging buffers
    DeviceBufferResource      UvConfigBuffer          {};
    DeviceBufferResource      StrokeConfigBuffer      {};
    DeviceBufferResource      DabBatchBuffer          {};
    DeviceBufferResource      StampBatchBuffer        {};
    DeviceBufferResource      LayerStackConfigBuffer  {};
    DeviceBufferResource      LayerDescriptorsBuffer  {};
    DeviceBufferResource      SpatialConfigBuffer     {};
    DeviceBufferResource      ThumbConfigBuffer       {};
    DeviceBufferResource      SinglePixelPickBuffer   {};

    // Incremental GPU state tracking
    std::unordered_map<uint32_t, LayerGpuProgressState> LayerProgress {};
    uint64_t                  LastSyncedUndoEpoch     = 0ull;
    uint32_t                  LastSyncedResolutionPx  = 0u;
    uint64_t                  LastCompositedSignature = 0ull;
    uint64_t                  SpatialTargetGeneration = 1ull;
    uint64_t                  UvTargetGeneration      = 1ull;
    uint64_t                  ThumbnailGeneration     = 1ull;
    std::vector<uint8_t>      CachedLayerStripBytes   {};
    std::vector<uint32_t>     CachedLayerStripOrder   {};
};

} // namespace Frontier::GeometricRaster

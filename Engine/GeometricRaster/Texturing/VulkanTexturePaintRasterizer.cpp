/*============================================================================================================================================
                                                   VULKANTEXTUREPAINTRASTERIZER.CPP
============================================================================================================================================*/
// 🧩 Pure-GPU Vulkan 1.3 + .slang Texture Paint & Stamp rasterizer implementation.

#include "Engine/GeometricRaster/Texturing/VulkanTexturePaintRasterizer.h"

#include "Engine/Codecs/VectorCodec.h"
#include "Engine/Constants/EngineConstants.h"
#include "Engine/Constants/MathConstants.h"
#include "Engine/Mathematics/AxisCoordinates.h"
#include "Engine/Mathematics/CoordinateSpace.h"

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstring>

namespace Frontier::GeometricRaster
{

namespace
{

//------------------------------------------------------------------------------------------------------------------------
//                          16-BYTE ALIGNED GPU STRUCTS MATCHING TEXTUREPAINTSHADERLAYOUTS.SLANG
//------------------------------------------------------------------------------------------------------------------------

struct alignas(16) GPUPaintUvRasterConfig
{
    uint32_t ResolutionAndCounts[4] {};
    float    BoundsMinDiag[4]       {};
    float    BoundsMaxPad[4]        {};
};
static_assert(sizeof(GPUPaintUvRasterConfig) == 48u);

struct alignas(16) GPUPaintStrokeDab
{
    float UvCenterRadiusHardness[4]  {};
    float WorldPosProjRadius[4]      {};
    float WorldNormalTipShape[4]     {};
    float InkRgba[4]                 {};
    float PbrPackA[4]                {};
    float PbrPackB[4]                {};
    float TipAngleRoundGrainErase[4] {};
    float ExtraScalars[4]            {};
    float CameraEyeProjFlags[4]      {};
    float CameraRightSpanX[4]        {};
    float CameraUpSpanY[4]           {};
    float CameraForwardTanFov[4]     {};
    float ScreenCenterAspectOcc[4]   {};
};
static_assert(sizeof(GPUPaintStrokeDab) == 208u);

struct alignas(16) GPUPaintStampInstance
{
    float UvCenterScaleRot[4]      {};
    float WorldPosProjRadius[4]    {};
    float WorldNormalAspect[4]     {};
    float WorldTangentHeight[4]    {};
    float TintRgba[4]              {};
    float PbrPackA[4]              {};
    float PbrPackB[4]              {};
    float PbrPackC[4]              {};
    float ShapeFlagsCustom[4]      {};
    float CameraEyeProjFlags[4]    {};
    float CameraRightSpanX[4]      {};
    float CameraUpSpanY[4]         {};
    float CameraForwardTanFov[4]   {};
    float ScreenCenterAspectOcc[4] {};
};
static_assert(sizeof(GPUPaintStampInstance) == 224u);

struct alignas(16) GPUPaintStrokeDispatchConfig
{
    uint32_t HeaderCounts[4]   {};
    uint32_t ScopeAndFlags[4]  {};
    float    FillInkRgba[4]    {};
    float    FillPbrA[4]       {};
    float    FillPbrB[4]       {};
    float    ShiftTransform[4] {};
};
static_assert(sizeof(GPUPaintStrokeDispatchConfig) == 96u);

struct alignas(16) GPUPaintLayerDescriptor
{
    uint32_t Header[4]                 {};
    uint32_t ChannelMasks[4]           {};
    float    OpacityAndUvXform[4]      {};
    float    UvOffsetAndWear[4]        {};
    float    MaskParams[4]             {};
    float    ColorPrimary[4]           {};
    float    ColorSecondary[4]         {};
    float    PbrScalars0[4]            {};
    float    PbrScalars1[4]            {};
    float    PbrScalars2[4]            {};
    float    PbrScalars3[4]            {};
    float    PbrScalars4[4]            {};
    float    SpecularTintRgba[4]       {};
    float    SheenSubsurfPacked[4]     {};
    float    SubsurfTailGradMeta[4]    {};
    float    GradPointPosRadius[8][4]  {};
    float    GradPointColors[8][4]     {};
};
static_assert(sizeof(GPUPaintLayerDescriptor) == 496u);

struct alignas(16) GPUPaintLayerStackConfig
{
    uint32_t CountsAndFlags[4]     {};
    float    BaseSubstrateColor[4] {};
    float    MeshBoundsMin[4]      {};
    float    MeshBoundsMax[4]      {};
};
static_assert(sizeof(GPUPaintLayerStackConfig) == 64u);

struct alignas(16) GPUPaintSpatialResolveConfig
{
    float    ViewProjMatrix[16]        {};
    float    CameraEyeLayout[4]        {};
    float    ViewportMetrics[4]        {};
    float    UvPanAndLight[4]          {};
    float    CursorWorldPosRadius[4]   {};
    float    CursorWorldNormalRot[4]   {};
    float    CursorUvAndTool[4]        {};
    float    CursorTintShape[4]        {};
    uint32_t GradGizmoCounts[4]        {};
    float    GradScreenPoints[8][4]    {};
    float    GradPointColors[8][4]     {};
    float    CurveScreenPoints[16][4]  {};
    float    CursorScreenMetrics[4]    {};
    float    CameraForwardBasis[4]     {};
};
static_assert(sizeof(GPUPaintSpatialResolveConfig) == 736u);

struct alignas(16) GPUPaintThumbnailConfig
{
    uint32_t TileAndCounts[4] {};
    float    InkTintRgba[4]   {};
};
static_assert(sizeof(GPUPaintThumbnailConfig) == 32u);

constexpr std::array<const char*, 16u> CanonicalStampNames {{
    "Round",
    "Hard round",
    "Square",
    "Flat nib",
    "Chalk",
    "Graphite",
    "Bristle",
    "Splatter",
    "Spray",
    "Leaf",
    "Ink blot",
    "Cloud",
    "Star",
    "Sparkle",
    "Hexagon",
    "Knife",
}};

[[nodiscard]] uint16_t FloatToHalfBits(float Value) noexcept
{
    if (!std::isfinite(Value))
    {
        return 0u;
    }
    uint32_t Bits = 0u;
    std::memcpy(&Bits, &Value, sizeof(uint32_t));
    const uint32_t Sign = (Bits >> 16u) & 0x8000u;
    int32_t        Exp  = static_cast<int32_t>((Bits >> 23u) & 0xFFu) - 127 + 15;
    uint32_t       Mant = Bits & 0x007FFFFFu;
    if (Exp <= 0)
    {
        return static_cast<uint16_t>(Sign);
    }
    if (Exp >= 31)
    {
        return static_cast<uint16_t>(Sign | 0x7BFFu);
    }
    return static_cast<uint16_t>(Sign | (static_cast<uint32_t>(Exp) << 10u) | (Mant >> 13u));
}

[[nodiscard]] float HalfBitsToFloat(uint16_t Half) noexcept
{
    const uint32_t Sign = static_cast<uint32_t>(Half & 0x8000u) << 16u;
    const uint32_t Exp  = (Half >> 10u) & 0x1Fu;
    const uint32_t Mant = Half & 0x03FFu;
    uint32_t OutBits = 0u;
    if (Exp == 0u)
    {
        if (Mant == 0u)
        {
            OutBits = Sign;
        }
        else
        {
            float Sub = static_cast<float>(Mant) * (1.0f / 1024.0f) * (1.0f / 16384.0f);
            return (Sign != 0u) ? -Sub : Sub;
        }
    }
    else if (Exp == 31u)
    {
        OutBits = Sign | 0x7F800000u | (Mant << 13u);
    }
    else
    {
        OutBits = Sign | ((Exp + 112u) << 23u) | (Mant << 13u);
    }
    float Result = 0.0f;
    std::memcpy(&Result, &OutBits, sizeof(float));
    return Result;
}

void UnpackColorToFloat4(ColorRgba C, float Out[4]) noexcept
{
    Out[0] = static_cast<float>(C.Red)   / 255.0f;
    Out[1] = static_cast<float>(C.Green) / 255.0f;
    Out[2] = static_cast<float>(C.Blue)  / 255.0f;
    Out[3] = static_cast<float>(C.Alpha) / 255.0f;
}

void EncodeImageBarrierSimple(
    VkCommandBuffer      Cmd,
    VkImage              Image,
    VkImageAspectFlags   Aspect,
    VkImageLayout        OldLayout,
    VkImageLayout        NewLayout,
    VkPipelineStageFlags SrcStage,
    VkPipelineStageFlags DstStage,
    VkAccessFlags        SrcAccess,
    VkAccessFlags        DstAccess,
    uint32_t             LayerCount = 1u) noexcept
{
    VkImageMemoryBarrier Barrier {};
    Barrier.sType                           = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
    Barrier.oldLayout                       = OldLayout;
    Barrier.newLayout                       = NewLayout;
    Barrier.srcQueueFamilyIndex             = VK_QUEUE_FAMILY_IGNORED;
    Barrier.dstQueueFamilyIndex             = VK_QUEUE_FAMILY_IGNORED;
    Barrier.image                           = Image;
    Barrier.subresourceRange.aspectMask     = Aspect;
    Barrier.subresourceRange.baseMipLevel   = 0u;
    Barrier.subresourceRange.levelCount     = 1u;
    Barrier.subresourceRange.baseArrayLayer = 0u;
    Barrier.subresourceRange.layerCount     = LayerCount;
    Barrier.srcAccessMask                   = SrcAccess;
    Barrier.dstAccessMask                   = DstAccess;
    vkCmdPipelineBarrier(Cmd, SrcStage, DstStage, 0u, 0u, nullptr, 0u, nullptr, 1u, &Barrier);
}

[[nodiscard]] Baking::StudyGeometryCategory MapStudyAsset(Workspaces::PaintStudyAsset Study) noexcept
{
    switch (Study)
    {
        case Workspaces::PaintStudyAsset::ShaderBall: return Baking::StudyGeometryCategory::ShaderBall;
        case Workspaces::PaintStudyAsset::ChamferBox: return Baking::StudyGeometryCategory::ChamferBox;
        case Workspaces::PaintStudyAsset::UvSphere:   return Baking::StudyGeometryCategory::UvSphere;
        case Workspaces::PaintStudyAsset::TorusKnot:  return Baking::StudyGeometryCategory::TorusKnot;
        case Workspaces::PaintStudyAsset::UtahTeapot:
        default:                                      return Baking::StudyGeometryCategory::UtahTeapot;
    }
}

[[nodiscard]] uint64_t MixSignatureBytes(uint64_t Seed, const void* Data, std::size_t Size) noexcept
{
    const auto* Bytes = static_cast<const uint8_t*>(Data);
    uint64_t H = Seed;
    for (std::size_t I = 0u; I < Size; ++I)
    {
        H ^= static_cast<uint64_t>(Bytes[I]);
        H *= Frontier::Constants::Fnv1a64Prime;
    }
    return H;
}

[[nodiscard]] uint32_t PackLayerChannelBitmask(const std::array<bool, Workspaces::TexturePaintSession::ChannelCount>& Flags) noexcept
{
    uint32_t Mask = 0u;
    for (std::size_t I = 0u; I < Flags.size() && I < 32u; ++I)
    {
        if (Flags[I])
        {
            Mask |= (1u << static_cast<uint32_t>(I));
        }
    }
    return Mask;
}

[[nodiscard]] uint32_t MapBlendMethodToShaderOrdinal(Workspaces::PaintBlendMethod Method) noexcept
{
    switch (Method)
    {
        case Workspaces::PaintBlendMethod::Multiply:    return 1u;
        case Workspaces::PaintBlendMethod::Screen:      return 2u;
        case Workspaces::PaintBlendMethod::Overlay:     return 3u;
        case Workspaces::PaintBlendMethod::SoftLight:   return 4u;
        case Workspaces::PaintBlendMethod::Add:         return 6u;
        case Workspaces::PaintBlendMethod::ColorDodge:  return 6u;
        case Workspaces::PaintBlendMethod::Lighten:     return 8u;
        case Workspaces::PaintBlendMethod::Darken:      return 9u;
        case Workspaces::PaintBlendMethod::HeightBlend: return 3u;
        case Workspaces::PaintBlendMethod::Normal:
        default:                                        return 0u;
    }
}

[[nodiscard]] std::string ResolveFontRelativePath(uint32_t FontIndex, uint32_t WeightIndex)
{
    const char* WeightSuffix = "SemiBold.ttf";
    if (WeightIndex == 0u)      WeightSuffix = "Light.ttf";
    else if (WeightIndex == 1u) WeightSuffix = "Regular.ttf";
    else if (WeightIndex == 3u) WeightSuffix = "Bold.ttf";

    switch (FontIndex)
    {
        case 1u: return std::string("EngineContent/FontsArchives/Inter/Inter-") + WeightSuffix;
        case 2u: return std::string("EngineContent/FontsArchives/JetBrainsMono/JetBrainsMono-") + WeightSuffix;
        case 3u: return std::string("EngineContent/FontsArchives/Archivo/Archivo-") + WeightSuffix;
        case 4u:
            if (WeightIndex == 2u) WeightSuffix = "Medium.ttf";
            return std::string("EngineContent/FontsArchives/SpaceGrotesk/SpaceGrotesk-") + WeightSuffix;
        case 5u: return "EngineContent/FontsArchives/DMSans/DMSans-Light.ttf";
        case 0u:
        default: return std::string("EngineContent/FontsArchives/DMSans/DMSans-") + WeightSuffix;
    }
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                    LIFECYCLE
//------------------------------------------------------------------------------------------------------------------------

VulkanTexturePaintRasterizer::~VulkanTexturePaintRasterizer()
{
    TeardownRasterizer();
}

uint32_t VulkanTexturePaintRasterizer::ResolveStampPresetOrdinal(std::string_view StampName) noexcept
{
    auto EqualsIgnoreCase = [](std::string_view A, std::string_view B) noexcept -> bool
    {
        if (A.size() != B.size()) return false;
        for (std::size_t I = 0u; I < A.size(); ++I)
        {
            if (std::tolower(static_cast<unsigned char>(A[I])) != std::tolower(static_cast<unsigned char>(B[I])))
            {
                return false;
            }
        }
        return true;
    };

    for (uint32_t I = 0u; I < CanonicalStampNames.size(); ++I)
    {
        if (EqualsIgnoreCase(StampName, CanonicalStampNames[I]))
        {
            return I;
        }
    }
    if (EqualsIgnoreCase(StampName, "Warning Seal"))
    {
        return 14u; // Hexagon emblem seal
    }
    return 0u;
}

bool VulkanTexturePaintRasterizer::InitializeRasterizer(
    VulkanInterchange*           TargetDevice,
    const std::filesystem::path& CompiledShaderDirectory,
    const std::filesystem::path& RepositoryRootPath,
    std::string*                 OptionalDiagnostic)
{
    TeardownRasterizer();
    if (TargetDevice == nullptr || !TargetDevice->Ready())
    {
        if (OptionalDiagnostic != nullptr)
        {
            *OptionalDiagnostic = "VulkanTexturePaintRasterizer requires an initialized VulkanInterchange.";
        }
        return false;
    }

    DeviceInterchange = TargetDevice;
    ShaderDirectory   = CompiledShaderDirectory;
    RepoRootDirectory = RepositoryRootPath.empty() ? std::filesystem::current_path() : RepositoryRootPath;

    if (!ComputeEncoder.InitializeEncoder(DeviceInterchange, 256u) ||
        !TransferRegister.InitializeRegister(DeviceInterchange, 16u * 1024u * 1024u))
    {
        if (OptionalDiagnostic != nullptr)
        {
            *OptionalDiagnostic = "Failed to initialize TexturePaint ComputeDispatchEncoder or TimelineTransferRegister.";
        }
        TeardownRasterizer();
        return false;
    }

    // Optional embedded vector stamp/typography GPU rasterizer sharing the exact Vulkan device
    (void)InternalVectorStampRasterizer.InitializeRasterizer(DeviceInterchange, ShaderDirectory);

    VkDevice Device = DeviceInterchange->AccessDevice();

    VkSamplerCreateInfo SampSpec {};
    SampSpec.sType        = VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO;
    SampSpec.magFilter    = VK_FILTER_LINEAR;
    SampSpec.minFilter    = VK_FILTER_LINEAR;
    SampSpec.mipmapMode   = VK_SAMPLER_MIPMAP_MODE_LINEAR;
    SampSpec.addressModeU = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
    SampSpec.addressModeV = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
    SampSpec.addressModeW = VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
    SampSpec.maxLod       = 1.0f;
    if (vkCreateSampler(Device, &SampSpec, nullptr, &LinearClampSampler) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    SampSpec.addressModeU = VK_SAMPLER_ADDRESS_MODE_REPEAT;
    SampSpec.addressModeV = VK_SAMPLER_ADDRESS_MODE_REPEAT;
    SampSpec.addressModeW = VK_SAMPLER_ADDRESS_MODE_REPEAT;
    if (vkCreateSampler(Device, &SampSpec, nullptr, &LinearWrapSampler) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    const std::array<VkDescriptorPoolSize, 2u> PoolSizes {{
        { VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, 32u },
        { VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 32u },
    }};
    VkDescriptorPoolCreateInfo PoolSpec {};
    PoolSpec.sType         = VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO;
    PoolSpec.maxSets       = 32u;
    PoolSpec.poolSizeCount = static_cast<uint32_t>(PoolSizes.size());
    PoolSpec.pPoolSizes    = PoolSizes.data();
    if (vkCreateDescriptorPool(Device, &PoolSpec, nullptr, &GraphicsDescPool) != VK_SUCCESS)
    {
        TeardownRasterizer();
        return false;
    }

    if (!CreateGraphicsPipelines(ShaderDirectory, OptionalDiagnostic))
    {
        TeardownRasterizer();
        return false;
    }

    // Register all 7 compute kernels
    const std::array<VkDescriptorType, 15u> StrokeSlots {{
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,
        VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLER,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
    }};
    StrokeStampProgram = ComputeEncoder.RegisterProgram(
        ShaderDirectory / "TexturePaintStrokeStampCompute.comp.spv", StrokeSlots, "ComputeEntry");

    const std::array<VkDescriptorType, 18u> StackSlots {{
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,
        VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLER,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
    }};
    LayerCompositeProgram = ComputeEncoder.RegisterProgram(
        ShaderDirectory / "TexturePaintLayerStackCompute.comp.spv", StackSlots, "CompositeEntry");
    UvDilationProgram = ComputeEncoder.RegisterProgram(
        ShaderDirectory / "TexturePaintUvDilationCompute.comp.spv", StackSlots, "DilateEntry");

    const std::array<VkDescriptorType, 16u> ResolveSlots {{
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLER,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
    }};
    SpatialResolveProgram = ComputeEncoder.RegisterProgram(
        ShaderDirectory / "TexturePaintSpatialResolveCompute.comp.spv", ResolveSlots, "SpatialEntry");
    UvResolveProgram = ComputeEncoder.RegisterProgram(
        ShaderDirectory / "TexturePaintUvResolveCompute.comp.spv", ResolveSlots, "UvEntry");

    const std::array<VkDescriptorType, 6u> ThumbSlots {{
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,
        VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLER,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
    }};
    StampSheetProgram = ComputeEncoder.RegisterProgram(
        ShaderDirectory / "TexturePaintStampSheetThumb.comp.spv", ThumbSlots, "StampSheetEntry");
    LayerStripProgram = ComputeEncoder.RegisterProgram(
        ShaderDirectory / "TexturePaintLayerStripThumb.comp.spv", ThumbSlots, "LayerStripEntry");

    if (StrokeStampProgram    == UINT32_MAX ||
        LayerCompositeProgram == UINT32_MAX ||
        UvDilationProgram     == UINT32_MAX ||
        SpatialResolveProgram == UINT32_MAX ||
        UvResolveProgram      == UINT32_MAX ||
        StampSheetProgram     == UINT32_MAX ||
        LayerStripProgram     == UINT32_MAX)
    {
        if (OptionalDiagnostic != nullptr)
        {
            *OptionalDiagnostic = "Failed to load one or more TexturePaint .slang SPIR-V compute modules.";
        }
        TeardownRasterizer();
        return false;
    }

    UvConfigBuffer         = ComputeEncoder.AllocateHostWritableBuffer(sizeof(GPUPaintUvRasterConfig),        VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
    StrokeConfigBuffer     = ComputeEncoder.AllocateHostWritableBuffer(sizeof(GPUPaintStrokeDispatchConfig),  VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
    DabBatchBuffer         = ComputeEncoder.AllocateHostWritableBuffer(sizeof(GPUPaintStrokeDab) * 2048u,     VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    StampBatchBuffer       = ComputeEncoder.AllocateHostWritableBuffer(sizeof(GPUPaintStampInstance) * 256u,  VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    LayerStackConfigBuffer = ComputeEncoder.AllocateHostWritableBuffer(sizeof(GPUPaintLayerStackConfig),      VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
    LayerDescriptorsBuffer = ComputeEncoder.AllocateHostWritableBuffer(sizeof(GPUPaintLayerDescriptor) * 32u, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    SpatialConfigBuffer    = ComputeEncoder.AllocateHostWritableBuffer(sizeof(GPUPaintSpatialResolveConfig),  VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
    ThumbConfigBuffer      = ComputeEncoder.AllocateHostWritableBuffer(sizeof(GPUPaintThumbnailConfig),       VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
    SinglePixelPickBuffer  = ComputeEncoder.AllocateHostWritableBuffer(256u,                                  VK_BUFFER_USAGE_TRANSFER_DST_BIT);

    if (!EnsureDefaultAuxiliaryTextures() || !EnsureThumbnailTargets())
    {
        TeardownRasterizer();
        return false;
    }

    PipelinesInitialized = true;
    return true;
}

void VulkanTexturePaintRasterizer::TeardownRasterizer() noexcept
{
    InternalVectorStampRasterizer.TeardownRasterizer();

    if (DeviceInterchange != nullptr && DeviceInterchange->Ready())
    {
        DeviceInterchange->WaitQueueIdleSafe();
        VkDevice Device = DeviceInterchange->AccessDevice();

        ReleaseSpatialTargets();
        ReleaseAtlasTargets();

        DeviceInterchange->ReleaseImage2D(UvViewportImage);
        DeviceInterchange->ReleaseImage2D(StampSheetThumbImage);
        DeviceInterchange->ReleaseImage2D(LayerStripThumbImage);
        DeviceInterchange->ReleaseImage2D(CustomStampColor);
        DeviceInterchange->ReleaseImage2D(CustomStampPbrA);
        DeviceInterchange->ReleaseImage2D(CustomPatternColor);
        DeviceInterchange->ReleaseImage2D(CustomPatternPbrA);
        DeviceInterchange->ReleaseImage2D(GlyphStampImage);
        DeviceInterchange->ReleaseImage2D(ExternalBakedCurvAo);

        DeviceInterchange->ReleaseBuffer(MeshVertexBuffer);
        DeviceInterchange->ReleaseBuffer(UvConfigBuffer);
        DeviceInterchange->ReleaseBuffer(StrokeConfigBuffer);
        DeviceInterchange->ReleaseBuffer(DabBatchBuffer);
        DeviceInterchange->ReleaseBuffer(StampBatchBuffer);
        DeviceInterchange->ReleaseBuffer(LayerStackConfigBuffer);
        DeviceInterchange->ReleaseBuffer(LayerDescriptorsBuffer);
        DeviceInterchange->ReleaseBuffer(SpatialConfigBuffer);
        DeviceInterchange->ReleaseBuffer(ThumbConfigBuffer);
        DeviceInterchange->ReleaseBuffer(SinglePixelPickBuffer);

        DestroyGraphicsPipeline(UvSurfacePipeline);
        DestroyGraphicsPipeline(SpatialVisPipeline);

        if (UvMrtRenderPass != VK_NULL_HANDLE)
        {
            vkDestroyRenderPass(Device, UvMrtRenderPass, nullptr);
            UvMrtRenderPass = VK_NULL_HANDLE;
        }
        if (SpatialMrtRenderPass != VK_NULL_HANDLE)
        {
            vkDestroyRenderPass(Device, SpatialMrtRenderPass, nullptr);
            SpatialMrtRenderPass = VK_NULL_HANDLE;
        }
        if (GraphicsDescPool != VK_NULL_HANDLE)
        {
            vkDestroyDescriptorPool(Device, GraphicsDescPool, nullptr);
            GraphicsDescPool = VK_NULL_HANDLE;
        }
        if (LinearClampSampler != VK_NULL_HANDLE)
        {
            vkDestroySampler(Device, LinearClampSampler, nullptr);
            LinearClampSampler = VK_NULL_HANDLE;
        }
        if (LinearWrapSampler != VK_NULL_HANDLE)
        {
            vkDestroySampler(Device, LinearWrapSampler, nullptr);
            LinearWrapSampler = VK_NULL_HANDLE;
        }
    }

    TransferRegister.TeardownRegister();
    ComputeEncoder.TeardownEncoder();
    LayerProgress.clear();
    PipelinesInitialized = false;
    DeviceInterchange    = nullptr;
}

//------------------------------------------------------------------------------------------------------------------------
//                                      GRAPHICS PIPELINES (UV G-BUFFER & 3D VISIBILITY)
//------------------------------------------------------------------------------------------------------------------------

void VulkanTexturePaintRasterizer::DestroyGraphicsPipeline(GraphicsPipelineBundle& Bundle) noexcept
{
    if (DeviceInterchange == nullptr || !DeviceInterchange->Ready())
    {
        return;
    }
    VkDevice Device = DeviceInterchange->AccessDevice();
    if (Bundle.Pipeline      != VK_NULL_HANDLE) { vkDestroyPipeline(Device, Bundle.Pipeline, nullptr);                   Bundle.Pipeline      = VK_NULL_HANDLE; }
    if (Bundle.ProgramLayout != VK_NULL_HANDLE) { vkDestroyPipelineLayout(Device, Bundle.ProgramLayout, nullptr);        Bundle.ProgramLayout = VK_NULL_HANDLE; }
    if (Bundle.SlotLayout    != VK_NULL_HANDLE) { vkDestroyDescriptorSetLayout(Device, Bundle.SlotLayout, nullptr);      Bundle.SlotLayout    = VK_NULL_HANDLE; }
    if (Bundle.VertShader    != VK_NULL_HANDLE) { vkDestroyShaderModule(Device, Bundle.VertShader, nullptr);             Bundle.VertShader    = VK_NULL_HANDLE; }
    if (Bundle.FragShader    != VK_NULL_HANDLE) { vkDestroyShaderModule(Device, Bundle.FragShader, nullptr);             Bundle.FragShader    = VK_NULL_HANDLE; }
}

bool VulkanTexturePaintRasterizer::CreateGraphicsPipelines(const std::filesystem::path& ShaderDir, std::string* OutDiag)
{
    VkDevice Device = DeviceInterchange->AccessDevice();

    // 1. UV Surface G-Buffer RenderPass (4x RGBA32F MRT -> SHADER_READ_ONLY_OPTIMAL)
    {
        std::array<VkAttachmentDescription, 4u> Atts {};
        std::array<VkAttachmentReference, 4u>   Refs {};
        for (uint32_t I = 0u; I < 4u; ++I)
        {
            Atts[I].format         = VK_FORMAT_R32G32B32A32_SFLOAT;
            Atts[I].samples        = VK_SAMPLE_COUNT_1_BIT;
            Atts[I].loadOp         = VK_ATTACHMENT_LOAD_OP_CLEAR;
            Atts[I].storeOp        = VK_ATTACHMENT_STORE_OP_STORE;
            Atts[I].stencilLoadOp  = VK_ATTACHMENT_LOAD_OP_DONT_CARE;
            Atts[I].stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE;
            Atts[I].initialLayout  = VK_IMAGE_LAYOUT_UNDEFINED;
            Atts[I].finalLayout    = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
            Refs[I]                = { I, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL };
        }

        VkSubpassDescription Sub {};
        Sub.pipelineBindPoint    = VK_PIPELINE_BIND_POINT_GRAPHICS;
        Sub.colorAttachmentCount = 4u;
        Sub.pColorAttachments    = Refs.data();

        VkRenderPassCreateInfo RpSpec {};
        RpSpec.sType           = VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO;
        RpSpec.attachmentCount = 4u;
        RpSpec.pAttachments    = Atts.data();
        RpSpec.subpassCount    = 1u;
        RpSpec.pSubpasses      = &Sub;
        if (vkCreateRenderPass(Device, &RpSpec, nullptr, &UvMrtRenderPass) != VK_SUCCESS)
        {
            return false;
        }
    }

    // 2. Spatial 3D Visibility + Pick G-Buffer RenderPass (4x Float MRT + 1x RGBA32UI Pick + D32 Depth)
    {
        std::array<VkAttachmentDescription, 6u> Atts {};
        const std::array<VkFormat, 5u> ColorFormats {{
            VK_FORMAT_R32G32B32A32_SFLOAT,
            VK_FORMAT_R32G32B32A32_SFLOAT,
            VK_FORMAT_R16G16B16A16_SFLOAT,
            VK_FORMAT_R16G16B16A16_SFLOAT,
            VK_FORMAT_R32G32B32A32_UINT,
        }};
        std::array<VkAttachmentReference, 5u> ColorRefs {};
        for (uint32_t I = 0u; I < 5u; ++I)
        {
            Atts[I].format         = ColorFormats[I];
            Atts[I].samples        = VK_SAMPLE_COUNT_1_BIT;
            Atts[I].loadOp         = VK_ATTACHMENT_LOAD_OP_CLEAR;
            Atts[I].storeOp        = VK_ATTACHMENT_STORE_OP_STORE;
            Atts[I].stencilLoadOp  = VK_ATTACHMENT_LOAD_OP_DONT_CARE;
            Atts[I].stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE;
            Atts[I].initialLayout  = VK_IMAGE_LAYOUT_UNDEFINED;
            Atts[I].finalLayout    = VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
            ColorRefs[I]           = { I, VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL };
        }
        Atts[5].format         = VK_FORMAT_D32_SFLOAT;
        Atts[5].samples        = VK_SAMPLE_COUNT_1_BIT;
        Atts[5].loadOp         = VK_ATTACHMENT_LOAD_OP_CLEAR;
        Atts[5].storeOp        = VK_ATTACHMENT_STORE_OP_DONT_CARE;
        Atts[5].stencilLoadOp  = VK_ATTACHMENT_LOAD_OP_DONT_CARE;
        Atts[5].stencilStoreOp = VK_ATTACHMENT_STORE_OP_DONT_CARE;
        Atts[5].initialLayout  = VK_IMAGE_LAYOUT_UNDEFINED;
        Atts[5].finalLayout    = VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL;
        VkAttachmentReference DepthRef { 5u, VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL };

        VkSubpassDescription Sub {};
        Sub.pipelineBindPoint       = VK_PIPELINE_BIND_POINT_GRAPHICS;
        Sub.colorAttachmentCount    = 5u;
        Sub.pColorAttachments       = ColorRefs.data();
        Sub.pDepthStencilAttachment = &DepthRef;

        VkRenderPassCreateInfo RpSpec {};
        RpSpec.sType           = VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO;
        RpSpec.attachmentCount = 6u;
        RpSpec.pAttachments    = Atts.data();
        RpSpec.subpassCount    = 1u;
        RpSpec.pSubpasses      = &Sub;
        if (vkCreateRenderPass(Device, &RpSpec, nullptr, &SpatialMrtRenderPass) != VK_SUCCESS)
        {
            return false;
        }
    }

    auto BuildMrtGraphicsBundle = [&](
        const std::filesystem::path& VertPath,
        const std::filesystem::path& FragPath,
        VkRenderPass                 RenderPass,
        uint32_t                     ColorAttCount,
        bool                         EnableDepth,
        GraphicsPipelineBundle&      OutBundle) -> bool
    {
        OutBundle.VertShader = DeviceInterchange->LoadShaderBinary(VertPath);
        OutBundle.FragShader = DeviceInterchange->LoadShaderBinary(FragPath);
        if (OutBundle.VertShader == VK_NULL_HANDLE || OutBundle.FragShader == VK_NULL_HANDLE)
        {
            if (OutDiag != nullptr) *OutDiag = "Missing SPIR-V graphics shader: " + VertPath.string();
            return false;
        }

        const std::array<VkDescriptorSetLayoutBinding, 2u> Bindings {{
            { 0u, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, 1u, VK_SHADER_STAGE_VERTEX_BIT | VK_SHADER_STAGE_FRAGMENT_BIT, nullptr },
            { 1u, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, 1u, VK_SHADER_STAGE_VERTEX_BIT, nullptr },
        }};
        VkDescriptorSetLayoutCreateInfo SetSpec {};
        SetSpec.sType        = VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO;
        SetSpec.bindingCount = 2u;
        SetSpec.pBindings    = Bindings.data();
        if (vkCreateDescriptorSetLayout(Device, &SetSpec, nullptr, &OutBundle.SlotLayout) != VK_SUCCESS)
        {
            return false;
        }

        VkPipelineLayoutCreateInfo LayoutSpec {};
        LayoutSpec.sType          = VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO;
        LayoutSpec.setLayoutCount = 1u;
        LayoutSpec.pSetLayouts    = &OutBundle.SlotLayout;
        if (vkCreatePipelineLayout(Device, &LayoutSpec, nullptr, &OutBundle.ProgramLayout) != VK_SUCCESS)
        {
            return false;
        }

        const std::array<VkPipelineShaderStageCreateInfo, 2u> Stages {{
            { VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO, nullptr, 0u, VK_SHADER_STAGE_VERTEX_BIT,   OutBundle.VertShader, "VertexEntry",   nullptr },
            { VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO, nullptr, 0u, VK_SHADER_STAGE_FRAGMENT_BIT, OutBundle.FragShader, "FragmentEntry", nullptr },
        }};

        VkPipelineVertexInputStateCreateInfo   VertIn   { VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO };
        VkPipelineInputAssemblyStateCreateInfo InputAsm { VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO };
        InputAsm.topology = VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;

        VkPipelineViewportStateCreateInfo VpState { VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO };
        VpState.viewportCount = 1u;
        VpState.scissorCount  = 1u;

        VkPipelineRasterizationStateCreateInfo Rast { VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO };
        Rast.polygonMode = VK_POLYGON_MODE_FILL;
        Rast.cullMode    = VK_CULL_MODE_NONE;
        Rast.frontFace   = VK_FRONT_FACE_COUNTER_CLOCKWISE;
        Rast.lineWidth   = 1.0f;

        VkPipelineMultisampleStateCreateInfo Msaa { VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO };
        Msaa.rasterizationSamples = VK_SAMPLE_COUNT_1_BIT;

        VkPipelineDepthStencilStateCreateInfo Depth { VK_STRUCTURE_TYPE_PIPELINE_DEPTH_STENCIL_STATE_CREATE_INFO };
        Depth.depthTestEnable  = EnableDepth ? VK_TRUE : VK_FALSE;
        Depth.depthWriteEnable = EnableDepth ? VK_TRUE : VK_FALSE;
        Depth.depthCompareOp   = VK_COMPARE_OP_LESS_OR_EQUAL;

        std::vector<VkPipelineColorBlendAttachmentState> BlendAtts(ColorAttCount);
        for (auto& Ba : BlendAtts)
        {
            Ba.colorWriteMask = VK_COLOR_COMPONENT_R_BIT | VK_COLOR_COMPONENT_G_BIT | VK_COLOR_COMPONENT_B_BIT | VK_COLOR_COMPONENT_A_BIT;
            Ba.blendEnable    = VK_FALSE;
        }
        VkPipelineColorBlendStateCreateInfo Blend { VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO };
        Blend.attachmentCount = ColorAttCount;
        Blend.pAttachments    = BlendAtts.data();

        const std::array<VkDynamicState, 2u> DynStates { VK_DYNAMIC_STATE_VIEWPORT, VK_DYNAMIC_STATE_SCISSOR };
        VkPipelineDynamicStateCreateInfo Dyn { VK_STRUCTURE_TYPE_PIPELINE_DYNAMIC_STATE_CREATE_INFO };
        Dyn.dynamicStateCount = 2u;
        Dyn.pDynamicStates    = DynStates.data();

        VkGraphicsPipelineCreateInfo PipeSpec { VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO };
        PipeSpec.stageCount          = 2u;
        PipeSpec.pStages             = Stages.data();
        PipeSpec.pVertexInputState   = &VertIn;
        PipeSpec.pInputAssemblyState = &InputAsm;
        PipeSpec.pViewportState      = &VpState;
        PipeSpec.pRasterizationState = &Rast;
        PipeSpec.pMultisampleState   = &Msaa;
        PipeSpec.pDepthStencilState  = &Depth;
        PipeSpec.pColorBlendState    = &Blend;
        PipeSpec.pDynamicState       = &Dyn;
        PipeSpec.layout              = OutBundle.ProgramLayout;
        PipeSpec.renderPass          = RenderPass;

        return vkCreateGraphicsPipelines(
                   Device,
                   DeviceInterchange->AccessSharedPipelineCache(),
                   1u,
                   &PipeSpec,
                   nullptr,
                   &OutBundle.Pipeline) == VK_SUCCESS;
    };

    if (!BuildMrtGraphicsBundle(
            ShaderDir / "TexturePaintUvSurfaceRasterization.vert.spv",
            ShaderDir / "TexturePaintUvSurfaceRasterization.frag.spv",
            UvMrtRenderPass,
            4u,
            false,
            UvSurfacePipeline))
    {
        return false;
    }

    if (!BuildMrtGraphicsBundle(
            ShaderDir / "TexturePaintSpatialRasterization.vert.spv",
            ShaderDir / "TexturePaintSpatialRasterization.frag.spv",
            SpatialMrtRenderPass,
            5u,
            true,
            SpatialVisPipeline))
    {
        return false;
    }

    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                  2D ARRAY IMAGE & ATLAS / VIEWPORT ALLOCATION
//------------------------------------------------------------------------------------------------------------------------

bool VulkanTexturePaintRasterizer::AllocateArrayImage2D(
    uint32_t              ExtentPx,
    uint32_t              Layers,
    VkFormat              Format,
    VkImageUsageFlags     Usage,
    ArrayImage2DResource& OutResource)
{
    ReleaseArrayImage2D(OutResource);
    VkDevice Device = DeviceInterchange->AccessDevice();

    VkImageCreateInfo ImgSpec {};
    ImgSpec.sType         = VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO;
    ImgSpec.imageType     = VK_IMAGE_TYPE_2D;
    ImgSpec.format        = Format;
    ImgSpec.extent        = { ExtentPx, ExtentPx, 1u };
    ImgSpec.mipLevels     = 1u;
    ImgSpec.arrayLayers   = Layers;
    ImgSpec.samples       = VK_SAMPLE_COUNT_1_BIT;
    ImgSpec.tiling        = VK_IMAGE_TILING_OPTIMAL;
    ImgSpec.usage         = Usage;
    ImgSpec.sharingMode   = VK_SHARING_MODE_EXCLUSIVE;
    ImgSpec.initialLayout = VK_IMAGE_LAYOUT_UNDEFINED;
    if (vkCreateImage(Device, &ImgSpec, nullptr, &OutResource.ImageHandle) != VK_SUCCESS)
    {
        return false;
    }

    VkMemoryRequirements MemReq {};
    vkGetImageMemoryRequirements(Device, OutResource.ImageHandle, &MemReq);

    VkPhysicalDeviceMemoryProperties MemProps {};
    vkGetPhysicalDeviceMemoryProperties(DeviceInterchange->AccessPhysicalDevice(), &MemProps);
    uint32_t MemIdx = UINT32_MAX;
    for (uint32_t I = 0u; I < MemProps.memoryTypeCount; ++I)
    {
        if (((MemReq.memoryTypeBits >> I) & 1u) != 0u &&
            (MemProps.memoryTypes[I].propertyFlags & VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT) != 0u)
        {
            MemIdx = I;
            break;
        }
    }
    if (MemIdx == UINT32_MAX)
    {
        for (uint32_t I = 0u; I < MemProps.memoryTypeCount; ++I)
        {
            if (((MemReq.memoryTypeBits >> I) & 1u) != 0u)
            {
                MemIdx = I;
                break;
            }
        }
    }
    if (MemIdx == UINT32_MAX)
    {
        ReleaseArrayImage2D(OutResource);
        return false;
    }

    VkMemoryAllocateInfo AllocSpec { VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO };
    AllocSpec.allocationSize  = MemReq.size;
    AllocSpec.memoryTypeIndex = MemIdx;
    if (vkAllocateMemory(Device, &AllocSpec, nullptr, &OutResource.MemoryHandle) != VK_SUCCESS)
    {
        ReleaseArrayImage2D(OutResource);
        return false;
    }
    vkBindImageMemory(Device, OutResource.ImageHandle, OutResource.MemoryHandle, 0ull);

    VkImageViewCreateInfo ArrayViewSpec { VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO };
    ArrayViewSpec.image                           = OutResource.ImageHandle;
    ArrayViewSpec.viewType                        = VK_IMAGE_VIEW_TYPE_2D_ARRAY;
    ArrayViewSpec.format                          = Format;
    ArrayViewSpec.subresourceRange.aspectMask     = VK_IMAGE_ASPECT_COLOR_BIT;
    ArrayViewSpec.subresourceRange.baseMipLevel   = 0u;
    ArrayViewSpec.subresourceRange.levelCount     = 1u;
    ArrayViewSpec.subresourceRange.baseArrayLayer = 0u;
    ArrayViewSpec.subresourceRange.layerCount     = Layers;
    if (vkCreateImageView(Device, &ArrayViewSpec, nullptr, &OutResource.ArrayView) != VK_SUCCESS)
    {
        ReleaseArrayImage2D(OutResource);
        return false;
    }

    OutResource.SliceViews.resize(Layers, VK_NULL_HANDLE);
    for (uint32_t S = 0u; S < Layers; ++S)
    {
        VkImageViewCreateInfo SliceSpec = ArrayViewSpec;
        SliceSpec.viewType                        = VK_IMAGE_VIEW_TYPE_2D;
        SliceSpec.subresourceRange.baseArrayLayer = S;
        SliceSpec.subresourceRange.layerCount     = 1u;
        if (vkCreateImageView(Device, &SliceSpec, nullptr, &OutResource.SliceViews[S]) != VK_SUCCESS)
        {
            ReleaseArrayImage2D(OutResource);
            return false;
        }
    }

    OutResource.ExtentPx   = ExtentPx;
    OutResource.LayerCount = Layers;
    OutResource.Format     = Format;

    // Initialize layout to GENERAL once
    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    EncodeImageBarrierSimple(
        Cmd, OutResource.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_GENERAL,
        VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
        0u, VK_ACCESS_SHADER_WRITE_BIT | VK_ACCESS_SHADER_READ_BIT, Layers);
    VkClearColorValue ZeroClear {};
    VkImageSubresourceRange ClearRange { VK_IMAGE_ASPECT_COLOR_BIT, 0u, 1u, 0u, Layers };
    vkCmdClearColorImage(Cmd, OutResource.ImageHandle, VK_IMAGE_LAYOUT_GENERAL, &ZeroClear, 1u, &ClearRange);
    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);
    return true;
}

void VulkanTexturePaintRasterizer::ReleaseArrayImage2D(ArrayImage2DResource& Resource) noexcept
{
    if (DeviceInterchange == nullptr || !DeviceInterchange->Ready())
    {
        return;
    }
    VkDevice Device = DeviceInterchange->AccessDevice();
    for (VkImageView View : Resource.SliceViews)
    {
        if (View != VK_NULL_HANDLE)
        {
            vkDestroyImageView(Device, View, nullptr);
        }
    }
    Resource.SliceViews.clear();
    if (Resource.ArrayView    != VK_NULL_HANDLE) { vkDestroyImageView(Device, Resource.ArrayView, nullptr); Resource.ArrayView    = VK_NULL_HANDLE; }
    if (Resource.ImageHandle  != VK_NULL_HANDLE) { vkDestroyImage(Device, Resource.ImageHandle, nullptr);   Resource.ImageHandle  = VK_NULL_HANDLE; }
    if (Resource.MemoryHandle != VK_NULL_HANDLE) { vkFreeMemory(Device, Resource.MemoryHandle, nullptr);    Resource.MemoryHandle = VK_NULL_HANDLE; }
    Resource.ExtentPx   = 0u;
    Resource.LayerCount = 0u;
}

bool VulkanTexturePaintRasterizer::EnsureAtlasTargets(uint32_t ResolutionPx)
{
    const bool HardwareGpu = DeviceInterchange->QueryHardwareAccelerated();
    const uint32_t SafeRes = HardwareGpu
        ? std::clamp(ResolutionPx, 256u, 4096u)
        : std::clamp(ResolutionPx, 256u, 1024u);
    const uint32_t SliceCount = HardwareGpu ? MaxPersistentLayerSlices : 16u;

    if (UvGBuffer.Framebuffer != VK_NULL_HANDLE && UvGBuffer.ExtentPx == SafeRes)
    {
        return true;
    }
    ReleaseAtlasTargets();

    const VkImageUsageFlags GBufferUsage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT;
    UvGBuffer.PosMaskImage    = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R32G32B32A32_SFLOAT, GBufferUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    UvGBuffer.NormPartImage   = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R32G32B32A32_SFLOAT, GBufferUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    UvGBuffer.TangIslandImage = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R32G32B32A32_SFLOAT, GBufferUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    UvGBuffer.CurvAoWireImage = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R32G32B32A32_SFLOAT, GBufferUsage, VK_IMAGE_ASPECT_COLOR_BIT);

    if (UvGBuffer.PosMaskImage.ViewHandle    == VK_NULL_HANDLE ||
        UvGBuffer.NormPartImage.ViewHandle   == VK_NULL_HANDLE ||
        UvGBuffer.TangIslandImage.ViewHandle == VK_NULL_HANDLE ||
        UvGBuffer.CurvAoWireImage.ViewHandle == VK_NULL_HANDLE)
    {
        ReleaseAtlasTargets();
        return false;
    }

    const std::array<VkImageView, 4u> Views {{
        UvGBuffer.PosMaskImage.ViewHandle,
        UvGBuffer.NormPartImage.ViewHandle,
        UvGBuffer.TangIslandImage.ViewHandle,
        UvGBuffer.CurvAoWireImage.ViewHandle,
    }};
    VkFramebufferCreateInfo FbSpec { VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO };
    FbSpec.renderPass      = UvMrtRenderPass;
    FbSpec.attachmentCount = 4u;
    FbSpec.pAttachments    = Views.data();
    FbSpec.width           = SafeRes;
    FbSpec.height          = SafeRes;
    FbSpec.layers          = 1u;
    if (vkCreateFramebuffer(DeviceInterchange->AccessDevice(), &FbSpec, nullptr, &UvGBuffer.Framebuffer) != VK_SUCCESS)
    {
        ReleaseAtlasTargets();
        return false;
    }
    UvGBuffer.ExtentPx = SafeRes;

    const VkImageUsageFlags PersistUsage = VK_IMAGE_USAGE_STORAGE_BIT | VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT;
    if (!AllocateArrayImage2D(SafeRes, SliceCount, VK_FORMAT_R16G16B16A16_SFLOAT, PersistUsage, PersistentColors) ||
        !AllocateArrayImage2D(SafeRes, SliceCount, VK_FORMAT_R16G16B16A16_SFLOAT, PersistUsage, PersistentPbrA)   ||
        !AllocateArrayImage2D(SafeRes, SliceCount, VK_FORMAT_R16G16B16A16_SFLOAT, PersistUsage, PersistentPbrB))
    {
        ReleaseAtlasTargets();
        return false;
    }

    const VkImageUsageFlags StackUsage = VK_IMAGE_USAGE_STORAGE_BIT | VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT;
    StackedColor    = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R16G16B16A16_SFLOAT, StackUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    StackedPbrPackA = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R16G16B16A16_SFLOAT, StackUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    StackedPbrPackB = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R16G16B16A16_SFLOAT, StackUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    StackedPbrPackC = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R16G16B16A16_SFLOAT, StackUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    StackedPbrPackD = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R16G16B16A16_SFLOAT, StackUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    StackedPbrExtra = DeviceInterchange->AllocateImage2D(SafeRes, SafeRes, VK_FORMAT_R16G16B16A16_SFLOAT, StackUsage, VK_IMAGE_ASPECT_COLOR_BIT);

    if (StackedColor.ViewHandle == VK_NULL_HANDLE || StackedPbrExtra.ViewHandle == VK_NULL_HANDLE)
    {
        ReleaseAtlasTargets();
        return false;
    }

    UvGBufferDirty          = true;
    LastCompositedSignature = 0ull;
    LayerProgress.clear();
    return true;
}

void VulkanTexturePaintRasterizer::ReleaseAtlasTargets() noexcept
{
    if (DeviceInterchange == nullptr || !DeviceInterchange->Ready())
    {
        return;
    }
    if (UvGBuffer.Framebuffer != VK_NULL_HANDLE)
    {
        vkDestroyFramebuffer(DeviceInterchange->AccessDevice(), UvGBuffer.Framebuffer, nullptr);
        UvGBuffer.Framebuffer = VK_NULL_HANDLE;
    }
    DeviceInterchange->ReleaseImage2D(UvGBuffer.PosMaskImage);
    DeviceInterchange->ReleaseImage2D(UvGBuffer.NormPartImage);
    DeviceInterchange->ReleaseImage2D(UvGBuffer.TangIslandImage);
    DeviceInterchange->ReleaseImage2D(UvGBuffer.CurvAoWireImage);
    UvGBuffer.ExtentPx = 0u;

    ReleaseArrayImage2D(PersistentColors);
    ReleaseArrayImage2D(PersistentPbrA);
    ReleaseArrayImage2D(PersistentPbrB);

    DeviceInterchange->ReleaseImage2D(StackedColor);
    DeviceInterchange->ReleaseImage2D(StackedPbrPackA);
    DeviceInterchange->ReleaseImage2D(StackedPbrPackB);
    DeviceInterchange->ReleaseImage2D(StackedPbrPackC);
    DeviceInterchange->ReleaseImage2D(StackedPbrPackD);
    DeviceInterchange->ReleaseImage2D(StackedPbrExtra);
}

bool VulkanTexturePaintRasterizer::EnsureSpatialTargets(uint32_t WidthPx, uint32_t HeightPx)
{
    const uint32_t SafeW = std::clamp(WidthPx,  64u, 2048u);
    const uint32_t SafeH = std::clamp(HeightPx, 64u, 2048u);
    if (SpatialTarget.Framebuffer != VK_NULL_HANDLE && SpatialTarget.WidthPx == SafeW && SpatialTarget.HeightPx == SafeH)
    {
        return true;
    }
    ReleaseSpatialTargets();

    const VkImageUsageFlags VisUsage = VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT | VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT;
    SpatialTarget.UvPartIslandImage = DeviceInterchange->AllocateImage2D(SafeW, SafeH, VK_FORMAT_R32G32B32A32_SFLOAT, VisUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    SpatialTarget.WorldPosWireImage = DeviceInterchange->AllocateImage2D(SafeW, SafeH, VK_FORMAT_R32G32B32A32_SFLOAT, VisUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    SpatialTarget.NormalHandImage   = DeviceInterchange->AllocateImage2D(SafeW, SafeH, VK_FORMAT_R16G16B16A16_SFLOAT, VisUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    SpatialTarget.TangentHitImage   = DeviceInterchange->AllocateImage2D(SafeW, SafeH, VK_FORMAT_R16G16B16A16_SFLOAT, VisUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    SpatialTarget.PickImage         = DeviceInterchange->AllocateImage2D(SafeW, SafeH, VK_FORMAT_R32G32B32A32_UINT,   VisUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    SpatialTarget.DepthImage        = DeviceInterchange->AllocateImage2D(SafeW, SafeH, VK_FORMAT_D32_SFLOAT,          VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT, VK_IMAGE_ASPECT_DEPTH_BIT);

    SpatialViewportImage = DeviceInterchange->AllocateImage2D(
        SafeW, SafeH, VK_FORMAT_R8G8B8A8_UNORM,
        VK_IMAGE_USAGE_STORAGE_BIT | VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT,
        VK_IMAGE_ASPECT_COLOR_BIT);

    if (SpatialTarget.UvPartIslandImage.ViewHandle == VK_NULL_HANDLE ||
        SpatialTarget.PickImage.ViewHandle         == VK_NULL_HANDLE ||
        SpatialTarget.DepthImage.ViewHandle        == VK_NULL_HANDLE ||
        SpatialViewportImage.ViewHandle            == VK_NULL_HANDLE)
    {
        ReleaseSpatialTargets();
        return false;
    }

    const std::array<VkImageView, 6u> Views {{
        SpatialTarget.UvPartIslandImage.ViewHandle,
        SpatialTarget.WorldPosWireImage.ViewHandle,
        SpatialTarget.NormalHandImage.ViewHandle,
        SpatialTarget.TangentHitImage.ViewHandle,
        SpatialTarget.PickImage.ViewHandle,
        SpatialTarget.DepthImage.ViewHandle,
    }};
    VkFramebufferCreateInfo FbSpec { VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO };
    FbSpec.renderPass      = SpatialMrtRenderPass;
    FbSpec.attachmentCount = 6u;
    FbSpec.pAttachments    = Views.data();
    FbSpec.width           = SafeW;
    FbSpec.height          = SafeH;
    FbSpec.layers          = 1u;
    if (vkCreateFramebuffer(DeviceInterchange->AccessDevice(), &FbSpec, nullptr, &SpatialTarget.Framebuffer) != VK_SUCCESS)
    {
        ReleaseSpatialTargets();
        return false;
    }
    SpatialTarget.WidthPx  = SafeW;
    SpatialTarget.HeightPx = SafeH;
    ++SpatialTargetGeneration;
    return true;
}

void VulkanTexturePaintRasterizer::ReleaseSpatialTargets() noexcept
{
    if (DeviceInterchange == nullptr || !DeviceInterchange->Ready())
    {
        return;
    }
    if (SpatialTarget.Framebuffer != VK_NULL_HANDLE)
    {
        vkDestroyFramebuffer(DeviceInterchange->AccessDevice(), SpatialTarget.Framebuffer, nullptr);
        SpatialTarget.Framebuffer = VK_NULL_HANDLE;
    }
    DeviceInterchange->ReleaseImage2D(SpatialTarget.UvPartIslandImage);
    DeviceInterchange->ReleaseImage2D(SpatialTarget.WorldPosWireImage);
    DeviceInterchange->ReleaseImage2D(SpatialTarget.NormalHandImage);
    DeviceInterchange->ReleaseImage2D(SpatialTarget.TangentHitImage);
    DeviceInterchange->ReleaseImage2D(SpatialTarget.PickImage);
    SpatialVisibilityValid = false;
    DeviceInterchange->ReleaseImage2D(SpatialTarget.DepthImage);
    DeviceInterchange->ReleaseImage2D(SpatialViewportImage);
    SpatialTarget.WidthPx  = 0u;
    SpatialTarget.HeightPx = 0u;
}

bool VulkanTexturePaintRasterizer::EnsureUvViewportImage(uint32_t WidthPx, uint32_t HeightPx)
{
    const uint32_t SafeW = std::clamp(WidthPx,  64u, 2048u);
    const uint32_t SafeH = std::clamp(HeightPx, 64u, 2048u);
    if (UvViewportImage.ViewHandle != VK_NULL_HANDLE && UvViewportImage.WidthPx == SafeW && UvViewportImage.HeightPx == SafeH)
    {
        return true;
    }
    DeviceInterchange->ReleaseImage2D(UvViewportImage);
    UvViewportImage = DeviceInterchange->AllocateImage2D(
        SafeW, SafeH, VK_FORMAT_R8G8B8A8_UNORM,
        VK_IMAGE_USAGE_STORAGE_BIT | VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT,
        VK_IMAGE_ASPECT_COLOR_BIT);
    ++UvTargetGeneration;
    return UvViewportImage.ViewHandle != VK_NULL_HANDLE;
}

bool VulkanTexturePaintRasterizer::EnsureThumbnailTargets()
{
    if (StampSheetThumbImage.ViewHandle != VK_NULL_HANDLE && LayerStripThumbImage.ViewHandle != VK_NULL_HANDLE)
    {
        return true;
    }
    const VkImageUsageFlags Usage = VK_IMAGE_USAGE_STORAGE_BIT | VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT;
    StampSheetThumbImage = DeviceInterchange->AllocateImage2D(
        StampSheetTilePx * 4u, StampSheetTilePx * 4u, VK_FORMAT_R8G8B8A8_UNORM, Usage, VK_IMAGE_ASPECT_COLOR_BIT);
    LayerStripThumbImage = DeviceInterchange->AllocateImage2D(
        LayerStripTilePx * MaxPersistentLayerSlices, LayerStripTilePx, VK_FORMAT_R8G8B8A8_UNORM, Usage, VK_IMAGE_ASPECT_COLOR_BIT);
    ++ThumbnailGeneration;
    return StampSheetThumbImage.ViewHandle != VK_NULL_HANDLE && LayerStripThumbImage.ViewHandle != VK_NULL_HANDLE;
}

bool VulkanTexturePaintRasterizer::EnsureDefaultAuxiliaryTextures()
{
    const std::array<uint8_t, 16u> WhiteRgba {{
        255u, 255u, 255u, 255u,  255u, 255u, 255u, 255u,
        255u, 255u, 255u, 255u,  255u, 255u, 255u, 255u,
    }};
    const std::array<uint8_t, 16u> DefaultPbrA {{
        90u, 0u, 128u, 255u,  90u, 0u, 128u, 255u,
        90u, 0u, 128u, 255u,  90u, 0u, 128u, 255u,
    }};
    return UploadRgba8ToFloat16Image(WhiteRgba.data(),   2u, 2u, CustomStampColor) &&
           UploadRgba8ToFloat16Image(DefaultPbrA.data(), 2u, 2u, CustomStampPbrA)  &&
           UploadRgba8ToFloat16Image(WhiteRgba.data(),   2u, 2u, CustomPatternColor) &&
           UploadRgba8ToFloat16Image(DefaultPbrA.data(), 2u, 2u, CustomPatternPbrA) &&
           UploadRgba8ToFloat16Image(WhiteRgba.data(),   2u, 2u, GlyphStampImage) &&
           UploadRgba8ToFloat16Image(WhiteRgba.data(),   2u, 2u, ExternalBakedCurvAo);
}

bool VulkanTexturePaintRasterizer::UploadRgba8ToFloat16Image(
    const uint8_t*       RgbaBytes,
    uint32_t             WidthPx,
    uint32_t             HeightPx,
    DeviceImageResource& TargetImage)
{
    if (RgbaBytes == nullptr || WidthPx == 0u || HeightPx == 0u)
    {
        return false;
    }
    if (TargetImage.ViewHandle == VK_NULL_HANDLE || TargetImage.WidthPx != WidthPx || TargetImage.HeightPx != HeightPx)
    {
        DeviceInterchange->ReleaseImage2D(TargetImage);
        TargetImage = DeviceInterchange->AllocateImage2D(
            WidthPx, HeightPx, VK_FORMAT_R16G16B16A16_SFLOAT,
            VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_STORAGE_BIT,
            VK_IMAGE_ASPECT_COLOR_BIT);
        if (TargetImage.ViewHandle == VK_NULL_HANDLE)
        {
            return false;
        }
    }

    const std::size_t PixelCount = static_cast<std::size_t>(WidthPx) * HeightPx;
    std::vector<uint16_t> HalfData(PixelCount * 4u);
    for (std::size_t I = 0u; I < PixelCount * 4u; ++I)
    {
        HalfData[I] = FloatToHalfBits(static_cast<float>(RgbaBytes[I]) / 255.0f);
    }

    DeviceBufferResource Stage = ComputeEncoder.AllocateHostWritableBuffer(
        HalfData.size() * sizeof(uint16_t), VK_BUFFER_USAGE_TRANSFER_SRC_BIT);
    ComputeEncoder.UploadSpanToBuffer<uint16_t>(Stage, HalfData);

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    EncodeImageBarrierSimple(
        Cmd, TargetImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL,
        VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
        0u, VK_ACCESS_TRANSFER_WRITE_BIT);

    VkBufferImageCopy CopyRegion {};
    CopyRegion.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    CopyRegion.imageSubresource.layerCount = 1u;
    CopyRegion.imageExtent                 = { WidthPx, HeightPx, 1u };
    vkCmdCopyBufferToImage(Cmd, Stage.BufferHandle, TargetImage.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, 1u, &CopyRegion);

    EncodeImageBarrierSimple(
        Cmd, TargetImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
        VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
        VK_ACCESS_TRANSFER_WRITE_BIT, VK_ACCESS_SHADER_READ_BIT);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);
    DeviceInterchange->ReleaseBuffer(Stage);
    return true;
}

bool VulkanTexturePaintRasterizer::BlitGpuImageToFloat16Target(
    const DeviceImageResource& SourceImage,
    VkImageLayout              SourceCurrentLayout,
    uint32_t                   DestExtentPx,
    DeviceImageResource&       TargetImage)
{
    if (SourceImage.ImageHandle == VK_NULL_HANDLE || DestExtentPx == 0u)
    {
        return false;
    }
    if (TargetImage.ViewHandle == VK_NULL_HANDLE || TargetImage.WidthPx != DestExtentPx || TargetImage.HeightPx != DestExtentPx)
    {
        DeviceInterchange->ReleaseImage2D(TargetImage);
        TargetImage = DeviceInterchange->AllocateImage2D(
            DestExtentPx, DestExtentPx, VK_FORMAT_R16G16B16A16_SFLOAT,
            VK_IMAGE_USAGE_SAMPLED_BIT | VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_STORAGE_BIT,
            VK_IMAGE_ASPECT_COLOR_BIT);
        if (TargetImage.ViewHandle == VK_NULL_HANDLE)
        {
            return false;
        }
    }

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    EncodeImageBarrierSimple(
        Cmd, SourceImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        SourceCurrentLayout, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
        VK_PIPELINE_STAGE_ALL_COMMANDS_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
        VK_ACCESS_MEMORY_WRITE_BIT, VK_ACCESS_TRANSFER_READ_BIT);
    EncodeImageBarrierSimple(
        Cmd, TargetImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL,
        VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
        0u, VK_ACCESS_TRANSFER_WRITE_BIT);

    VkImageBlit BlitRegion {};
    BlitRegion.srcSubresource = { VK_IMAGE_ASPECT_COLOR_BIT, 0u, 0u, 1u };
    BlitRegion.srcOffsets[1]  = { static_cast<int32_t>(SourceImage.WidthPx), static_cast<int32_t>(SourceImage.HeightPx), 1 };
    BlitRegion.dstSubresource = { VK_IMAGE_ASPECT_COLOR_BIT, 0u, 0u, 1u };
    BlitRegion.dstOffsets[1]  = { static_cast<int32_t>(DestExtentPx), static_cast<int32_t>(DestExtentPx), 1 };
    vkCmdBlitImage(
        Cmd,
        SourceImage.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
        TargetImage.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL,
        1u, &BlitRegion, VK_FILTER_LINEAR);

    EncodeImageBarrierSimple(
        Cmd, SourceImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, SourceCurrentLayout,
        VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_ALL_COMMANDS_BIT,
        VK_ACCESS_TRANSFER_READ_BIT, VK_ACCESS_MEMORY_READ_BIT | VK_ACCESS_MEMORY_WRITE_BIT);
    EncodeImageBarrierSimple(
        Cmd, TargetImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
        VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
        VK_ACCESS_TRANSFER_WRITE_BIT, VK_ACCESS_SHADER_READ_BIT);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                  MESH UPLOAD & GPU UV G-BUFFER RASTERIZATION
//------------------------------------------------------------------------------------------------------------------------

bool VulkanTexturePaintRasterizer::ImportStudyMeshFromDisk(
    const std::filesystem::path& FilePath,
    std::string*                 OptionalDiagnostic)
{
    GeometrySpace::PolygonNetwork Net {};
    if (!Baking::StudyGeometryBuilder::ImportPolygonNetworkFromFile(FilePath, Net, true, OptionalDiagnostic))
    {
        return false;
    }
    GeometrySpace::PolygonNetwork HighCopy = Net;
    CachedStudyGeometry = Baking::StudyGeometryBuilder::PrepareFromPolygonNetworks(
        std::move(Net), std::move(HighCopy), FilePath.stem().string());
    if (CachedStudyGeometry.LowSurfaceVertices.empty())
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = "Imported mesh contains zero surface triangles.";
        return false;
    }

    CachedCustomMeshPath = FilePath;
    CachedStudyAsset     = Workspaces::PaintStudyAsset::Count;
    CachedUvSetIndex     = UINT32_MAX; // Force EnsureStudyMeshUploaded to upload active UV0 / UV1 vertex stream
    MeshVertexCount      = static_cast<uint32_t>(CachedStudyGeometry.LowSurfaceVertices.size());
    const uint64_t Bytes = CachedStudyGeometry.LowSurfaceVertices.size() * sizeof(Baking::GpuLowSurfaceVertex);
    DeviceInterchange->ReleaseBuffer(MeshVertexBuffer);
    MeshVertexBuffer = ComputeEncoder.AllocateHostWritableBuffer(Bytes, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    ComputeEncoder.UploadSpanToBuffer<Baking::GpuLowSurfaceVertex>(MeshVertexBuffer, CachedStudyGeometry.LowSurfaceVertices);
    UvGBufferDirty          = true;
    SpatialVisibilityValid  = false;
    LastCompositedSignature = 0ull;
    LayerProgress.clear();
    return true;
}

bool VulkanTexturePaintRasterizer::EnsureStudyMeshUploaded(const Workspaces::TexturePaintSession& Session)
{
    const uint32_t DesiredUvSet = (Session.ActiveUvSetIndex != 0u) ? 1u : 0u;
    bool GeometryRebuilt = false;

    if (!Session.CustomStudyMeshPath.empty())
    {
        if (Session.CustomStudyMeshPath != CachedCustomMeshPath || CachedStudyGeometry.LowSurfaceVertices.empty())
        {
            if (!ImportStudyMeshFromDisk(Session.CustomStudyMeshPath, nullptr))
            {
                return false;
            }
            GeometryRebuilt = true;
        }
    }
    else if (!CachedCustomMeshPath.empty() || CachedStudyAsset != Session.Study || CachedStudyGeometry.LowSurfaceVertices.empty())
    {
        CachedCustomMeshPath.clear();
        CachedStudyGeometry = Baking::StudyGeometryBuilder::ConstructStudioStudy(MapStudyAsset(Session.Study));
        CachedStudyAsset    = Session.Study;
        CachedUvSetIndex    = UINT32_MAX;
        GeometryRebuilt     = true;
    }

    if (!GeometryRebuilt && CachedUvSetIndex == DesiredUvSet && MeshVertexCount > 0u)
    {
        return true;
    }

    const auto& ChosenVertices = (DesiredUvSet == 1u && !CachedStudyGeometry.LowSurfaceVerticesUv1.empty())
        ? CachedStudyGeometry.LowSurfaceVerticesUv1
        : CachedStudyGeometry.LowSurfaceVertices;
    MeshVertexCount = static_cast<uint32_t>(ChosenVertices.size());
    if (MeshVertexCount == 0u)
    {
        return false;
    }

    const uint64_t Bytes = ChosenVertices.size() * sizeof(Baking::GpuLowSurfaceVertex);
    if (MeshVertexBuffer.ByteCapacity < Bytes)
    {
        DeviceInterchange->ReleaseBuffer(MeshVertexBuffer);
        MeshVertexBuffer = ComputeEncoder.AllocateHostWritableBuffer(Bytes, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    }
    ComputeEncoder.UploadSpanToBuffer<Baking::GpuLowSurfaceVertex>(MeshVertexBuffer, ChosenVertices);
    CachedUvSetIndex        = DesiredUvSet;
    UvGBufferDirty          = true;
    SpatialVisibilityValid  = false;
    LastCompositedSignature = 0ull;
    LayerProgress.clear();
    return true;
}

void VulkanTexturePaintRasterizer::RasterizeUvSurfaceGBufferOnGpu()
{
    if (!UvGBufferDirty || UvGBuffer.Framebuffer == VK_NULL_HANDLE || MeshVertexCount == 0u)
    {
        return;
    }

    GPUPaintUvRasterConfig Cfg {};
    Cfg.ResolutionAndCounts[0] = UvGBuffer.ExtentPx;
    Cfg.ResolutionAndCounts[1] = MeshVertexCount;
    Cfg.ResolutionAndCounts[2] = HasExternalBakedMaps ? 1u : 0u;
    Cfg.BoundsMinDiag[0]       = CachedStudyGeometry.BoundsMin.X;
    Cfg.BoundsMinDiag[1]       = CachedStudyGeometry.BoundsMin.Y;
    Cfg.BoundsMinDiag[2]       = CachedStudyGeometry.BoundsMin.Z;
    Cfg.BoundsMinDiag[3]       = std::max(0.10f, CachedStudyGeometry.BoundsDiagMeters);
    Cfg.BoundsMaxPad[0]        = CachedStudyGeometry.BoundsMax.X;
    Cfg.BoundsMaxPad[1]        = CachedStudyGeometry.BoundsMax.Y;
    Cfg.BoundsMaxPad[2]        = CachedStudyGeometry.BoundsMax.Z;
    Cfg.BoundsMaxPad[3]        = 1.0f;
    ComputeEncoder.UploadSpanToBuffer<GPUPaintUvRasterConfig>(
        UvConfigBuffer, std::array<GPUPaintUvRasterConfig, 1u>{ Cfg });

    VkDevice Device = DeviceInterchange->AccessDevice();
    vkResetDescriptorPool(Device, GraphicsDescPool, 0u);

    VkDescriptorSet UvSet = VK_NULL_HANDLE;
    VkDescriptorSetAllocateInfo AllocSpec { VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO, nullptr, GraphicsDescPool, 1u, &UvSurfacePipeline.SlotLayout };
    if (vkAllocateDescriptorSets(Device, &AllocSpec, &UvSet) != VK_SUCCESS)
    {
        return;
    }

    const VkDescriptorBufferInfo UniInfo  { UvConfigBuffer.BufferHandle,   0ull, sizeof(GPUPaintUvRasterConfig) };
    const VkDescriptorBufferInfo VertInfo { MeshVertexBuffer.BufferHandle, 0ull, VK_WHOLE_SIZE };
    const std::array<VkWriteDescriptorSet, 2u> Writes {{
        { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, UvSet, 0u, 0u, 1u, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, nullptr, &UniInfo,  nullptr },
        { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, UvSet, 1u, 0u, 1u, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, nullptr, &VertInfo, nullptr },
    }};
    vkUpdateDescriptorSets(Device, 2u, Writes.data(), 0u, nullptr);

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    std::array<VkClearValue, 4u> Clears {};
    Clears[3].color = { { 0.5f, 1.0f, 1.0f, 0.0f } };

    VkRenderPassBeginInfo RpBegin { VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO };
    RpBegin.renderPass        = UvMrtRenderPass;
    RpBegin.framebuffer       = UvGBuffer.Framebuffer;
    RpBegin.renderArea.extent = { UvGBuffer.ExtentPx, UvGBuffer.ExtentPx };
    RpBegin.clearValueCount   = 4u;
    RpBegin.pClearValues      = Clears.data();

    vkCmdBeginRenderPass(Cmd, &RpBegin, VK_SUBPASS_CONTENTS_INLINE);
    VkViewport Vp { 0.0f, 0.0f, static_cast<float>(UvGBuffer.ExtentPx), static_cast<float>(UvGBuffer.ExtentPx), 0.0f, 1.0f };
    VkRect2D   Sc { { 0, 0 }, { UvGBuffer.ExtentPx, UvGBuffer.ExtentPx } };
    vkCmdSetViewport(Cmd, 0u, 1u, &Vp);
    vkCmdSetScissor(Cmd, 0u, 1u, &Sc);
    vkCmdBindPipeline(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, UvSurfacePipeline.Pipeline);
    vkCmdBindDescriptorSets(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, UvSurfacePipeline.ProgramLayout, 0u, 1u, &UvSet, 0u, nullptr);
    vkCmdDraw(Cmd, MeshVertexCount, 1u, 0u, 0u);
    vkCmdEndRenderPass(Cmd);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);
    UvGBufferDirty = false;
}

//------------------------------------------------------------------------------------------------------------------------
//                          GPU TYPOGRAPHY GLYPH STAMP & VECTOR/IMAGE STAMP BRIDGES
//------------------------------------------------------------------------------------------------------------------------

bool VulkanTexturePaintRasterizer::EnsureGlyphStampTexture(
    std::string_view Utf8Text,
    uint32_t         FontIndex,
    uint32_t         WeightIndex,
    bool             ItalicFlag,
    uint32_t         AlignIndex)
{
    const std::string SafeText = Utf8Text.empty() ? std::string("Frontier") : std::string(Utf8Text);
    uint64_t Sig = Frontier::Constants::Fnv1a64OffsetBasis;
    Sig = MixSignatureBytes(Sig, SafeText.data(), SafeText.size());
    Sig = MixSignatureBytes(Sig, &FontIndex,   sizeof(FontIndex));
    Sig = MixSignatureBytes(Sig, &WeightIndex, sizeof(WeightIndex));
    Sig = MixSignatureBytes(Sig, &ItalicFlag,  sizeof(ItalicFlag));
    Sig = MixSignatureBytes(Sig, &AlignIndex,  sizeof(AlignIndex));
    if (Sig == CachedGlyphSignature && GlyphStampImage.WidthPx >= 128u)
    {
        return true;
    }

    Workspaces::PatternStampWorkspaceSession TextStampSession(Workspaces::PatternStampWorkspaceMode::Stamp);
    TextStampSession.Document.GroundEnabled = false;
    TextStampSession.Document.Layers.clear();

    Workspaces::PatternStampLayerSpec TextLayer {};
    TextLayer.Identity        = 1u;
    TextLayer.Name            = "GlyphStamp";
    TextLayer.Category        = Workspaces::PatternStampLayerCategory::Typographic;
    TextLayer.Visible         = true;
    TextLayer.TextContent     = SafeText;
    TextLayer.FontSizePx      = 96.0f;
    TextLayer.FillEnabled     = true;
    TextLayer.FillTint        = ColorRgba{ 255u, 255u, 255u, 255u };
    TextLayer.CenterX         = (AlignIndex == 0u) ? 168.0f : ((AlignIndex == 2u) ? 344.0f : 256.0f);
    TextLayer.CenterY         = 256.0f;
    TextLayer.WidthPx         = 440.0f;
    TextLayer.HeightPx        = 220.0f;
    TextLayer.RotationDeg     = ItalicFlag ? -8.5f : 0.0f;

    const std::filesystem::path CandidateFont = RepoRootDirectory / ResolveFontRelativePath(FontIndex, WeightIndex);
    if (std::filesystem::exists(CandidateFont))
    {
        TextLayer.FontFilePath = CandidateFont.string();
    }
    TextStampSession.Document.Layers.push_back(std::move(TextLayer));
    TextStampSession.BumpRevision();

    if (InternalVectorStampRasterizer.RasterizeVectorCanvas(256u, 256u, TextStampSession, nullptr, nullptr))
    {
        DeviceInterchange->WaitQueueIdleSafe();
        if (BlitGpuImageToFloat16Target(
                InternalVectorStampRasterizer.InspectStackedColorImage(),
                VK_IMAGE_LAYOUT_GENERAL,
                256u,
                GlyphStampImage))
        {
            CachedGlyphSignature = Sig;
            return true;
        }
    }
    return false;
}

bool VulkanTexturePaintRasterizer::ReceiveStampFromVectorRasterizer(
    VectorCanvasRasterizer& VectorRasterizer,
    std::string_view        /*StampTitle*/)
{
    if (!Ready() || VectorRasterizer.InspectStackedColorImage().ImageHandle == VK_NULL_HANDLE)
    {
        return false;
    }
    DeviceInterchange->WaitQueueIdleSafe();
    const bool OkCol = BlitGpuImageToFloat16Target(
        VectorRasterizer.InspectStackedColorImage(), VK_IMAGE_LAYOUT_GENERAL, 512u, CustomStampColor);
    const bool OkPbr = BlitGpuImageToFloat16Target(
        VectorRasterizer.InspectStackedPbrAImage(), VK_IMAGE_LAYOUT_GENERAL, 512u, CustomStampPbrA);
    LastCompositedSignature = 0ull;
    return OkCol && OkPbr;
}

bool VulkanTexturePaintRasterizer::ReceivePatternFromVectorRasterizer(
    VectorCanvasRasterizer& VectorRasterizer,
    std::string_view        /*PatternTitle*/)
{
    if (!Ready() || VectorRasterizer.InspectStackedColorImage().ImageHandle == VK_NULL_HANDLE)
    {
        return false;
    }
    DeviceInterchange->WaitQueueIdleSafe();
    const bool OkCol = BlitGpuImageToFloat16Target(
        VectorRasterizer.InspectStackedColorImage(), VK_IMAGE_LAYOUT_GENERAL, 512u, CustomPatternColor);
    const bool OkPbr = BlitGpuImageToFloat16Target(
        VectorRasterizer.InspectStackedPbrAImage(), VK_IMAGE_LAYOUT_GENERAL, 512u, CustomPatternPbrA);
    LastCompositedSignature = 0ull;
    return OkCol && OkPbr;
}

bool VulkanTexturePaintRasterizer::LoadCustomStampFromVectorOrSvgFile(
    const std::filesystem::path& VectorOrSvgPath,
    std::string*                 OptionalDiagnostic)
{
    Workspaces::PatternStampWorkspaceSession TempSession(Workspaces::PatternStampWorkspaceMode::Stamp);
    TempSession.Document.GroundEnabled = false;
    std::string Ext = VectorOrSvgPath.extension().string();
    std::transform(Ext.begin(), Ext.end(), Ext.begin(), [](unsigned char C) { return static_cast<char>(std::tolower(C)); });

    if (Ext == ".vectorspace")
    {
        Codecs::VectorSpaceDocumentModel Model {};
        std::string Diag {};
        if (!Codecs::VectorDecoder::DecodeFromFile(VectorOrSvgPath, Model, Diag) || !TempSession.LoadFromVectorSpaceModel(Model))
        {
            if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = Diag;
            return false;
        }
    }
    else if (Ext == ".svg")
    {
        TempSession.Document.Layers.clear();
        std::string Diag {};
        if (!TempSession.ImportSvgIntoSession(VectorOrSvgPath.string(), true, 256.0f, 256.0f, VectorOrSvgPath.stem().string(), 0u, &Diag))
        {
            if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = Diag;
            return false;
        }
    }
    else
    {
        return false;
    }

    if (!InternalVectorStampRasterizer.RasterizeVectorCanvas(512u, 512u, TempSession, nullptr, nullptr))
    {
        return false;
    }
    return ReceiveStampFromVectorRasterizer(InternalVectorStampRasterizer, VectorOrSvgPath.stem().string());
}

bool VulkanTexturePaintRasterizer::LoadCustomPatternFromVectorOrSvgFile(
    const std::filesystem::path& VectorOrSvgPath,
    std::string*                 OptionalDiagnostic)
{
    Workspaces::PatternStampWorkspaceSession TempSession(Workspaces::PatternStampWorkspaceMode::Pattern);
    std::string Ext = VectorOrSvgPath.extension().string();
    std::transform(Ext.begin(), Ext.end(), Ext.begin(), [](unsigned char C) { return static_cast<char>(std::tolower(C)); });

    if (Ext == ".vectorspace")
    {
        Codecs::VectorSpaceDocumentModel Model {};
        std::string Diag {};
        if (!Codecs::VectorDecoder::DecodeFromFile(VectorOrSvgPath, Model, Diag) || !TempSession.LoadFromVectorSpaceModel(Model))
        {
            if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = Diag;
            return false;
        }
    }
    else if (Ext == ".svg")
    {
        std::string Diag {};
        if (!TempSession.ImportSvgIntoSession(VectorOrSvgPath.string(), true, 256.0f, 256.0f, VectorOrSvgPath.stem().string(), 0u, &Diag))
        {
            if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = Diag;
            return false;
        }
    }
    else
    {
        return false;
    }

    if (!InternalVectorStampRasterizer.RasterizeVectorCanvas(512u, 512u, TempSession, nullptr, nullptr))
    {
        return false;
    }
    return ReceivePatternFromVectorRasterizer(InternalVectorStampRasterizer, VectorOrSvgPath.stem().string());
}

bool VulkanTexturePaintRasterizer::UploadCustomStampRgba8(
    const uint8_t*   RgbaBytes,
    uint32_t         WidthPx,
    uint32_t         HeightPx,
    std::string_view /*StampTitle*/)
{
    LastCompositedSignature = 0ull;
    return UploadRgba8ToFloat16Image(RgbaBytes, WidthPx, HeightPx, CustomStampColor);
}

bool VulkanTexturePaintRasterizer::UploadCustomPatternRgba8(
    const uint8_t*   RgbaBytes,
    uint32_t         WidthPx,
    uint32_t         HeightPx,
    std::string_view /*PatternTitle*/)
{
    LastCompositedSignature = 0ull;
    return UploadRgba8ToFloat16Image(RgbaBytes, WidthPx, HeightPx, CustomPatternColor);
}

bool VulkanTexturePaintRasterizer::UploadExternalBakedCurvAoRgba8(
    const uint8_t* RgbaBytes,
    uint32_t       WidthPx,
    uint32_t       HeightPx)
{
    if (!UploadRgba8ToFloat16Image(RgbaBytes, WidthPx, HeightPx, ExternalBakedCurvAo))
    {
        return false;
    }
    HasExternalBakedMaps    = true;
    LastCompositedSignature = 0ull;
    return true;
}

bool VulkanTexturePaintRasterizer::UploadImportedBaseAlbedoRgba8(
    const uint8_t* RgbaBytes,
    uint32_t       WidthPx,
    uint32_t       HeightPx,
    uint32_t       TargetLayerSlice)
{
    if (!Ready() || RgbaBytes == nullptr || WidthPx == 0u || HeightPx == 0u || TargetLayerSlice >= PersistentColors.LayerCount)
    {
        return false;
    }
    DeviceImageResource TempImg {};
    if (!UploadRgba8ToFloat16Image(RgbaBytes, WidthPx, HeightPx, TempImg))
    {
        return false;
    }

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    EncodeImageBarrierSimple(
        Cmd, TempImg.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
        VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
        VK_ACCESS_SHADER_READ_BIT, VK_ACCESS_TRANSFER_READ_BIT);

    VkImageMemoryBarrier DstToTransfer {};
    DstToTransfer.sType                           = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
    DstToTransfer.oldLayout                       = VK_IMAGE_LAYOUT_GENERAL;
    DstToTransfer.newLayout                       = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
    DstToTransfer.srcQueueFamilyIndex             = VK_QUEUE_FAMILY_IGNORED;
    DstToTransfer.dstQueueFamilyIndex             = VK_QUEUE_FAMILY_IGNORED;
    DstToTransfer.image                           = PersistentColors.ImageHandle;
    DstToTransfer.subresourceRange                = { VK_IMAGE_ASPECT_COLOR_BIT, 0u, 1u, TargetLayerSlice, 1u };
    DstToTransfer.srcAccessMask                   = VK_ACCESS_SHADER_READ_BIT | VK_ACCESS_SHADER_WRITE_BIT;
    DstToTransfer.dstAccessMask                   = VK_ACCESS_TRANSFER_WRITE_BIT;
    vkCmdPipelineBarrier(Cmd, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT, 0u, 0u, nullptr, 0u, nullptr, 1u, &DstToTransfer);

    VkImageBlit BlitRegion {};
    BlitRegion.srcSubresource = { VK_IMAGE_ASPECT_COLOR_BIT, 0u, 0u, 1u };
    BlitRegion.srcOffsets[1]  = { static_cast<int32_t>(WidthPx), static_cast<int32_t>(HeightPx), 1 };
    BlitRegion.dstSubresource = { VK_IMAGE_ASPECT_COLOR_BIT, 0u, TargetLayerSlice, 1u };
    BlitRegion.dstOffsets[1]  = { static_cast<int32_t>(PersistentColors.ExtentPx), static_cast<int32_t>(PersistentColors.ExtentPx), 1 };
    vkCmdBlitImage(
        Cmd,
        TempImg.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
        PersistentColors.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL,
        1u, &BlitRegion, VK_FILTER_LINEAR);

    DstToTransfer.oldLayout     = VK_IMAGE_LAYOUT_TRANSFER_DST_OPTIMAL;
    DstToTransfer.newLayout     = VK_IMAGE_LAYOUT_GENERAL;
    DstToTransfer.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
    DstToTransfer.dstAccessMask = VK_ACCESS_SHADER_READ_BIT | VK_ACCESS_SHADER_WRITE_BIT;
    vkCmdPipelineBarrier(Cmd, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT, 0u, 0u, nullptr, 0u, nullptr, 1u, &DstToTransfer);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);
    DeviceInterchange->ReleaseImage2D(TempImg);
    LastCompositedSignature = 0ull;
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                          INCREMENTAL GPU STROKE / STAMP / FILL + 22-CH COMPOSITOR
//------------------------------------------------------------------------------------------------------------------------

bool VulkanTexturePaintRasterizer::SynchronizeLayerStackGpu(const Workspaces::TexturePaintSession& Session)
{
    if (!Ready())
    {
        return false;
    }
    if (!EnsureStudyMeshUploaded(Session) || !EnsureAtlasTargets(Session.ResolutionPx))
    {
        return false;
    }
    RasterizeUvSurfaceGBufferOnGpu();

    // Ensure Glyph texture matches active Text tool or any Text stamp layer
    (void)EnsureGlyphStampTexture(
        Session.Brush.TextContent,
        Session.Brush.TextFontIndex,
        Session.Brush.TextWeightIndex,
        Session.Brush.TextItalic,
        Session.Brush.TextAlignIndex);

    const uint32_t ResPx   = UvGBuffer.ExtentPx;
    const uint32_t GroupsX = (ResPx + 7u) / 8u;
    const uint32_t GroupsY = (ResPx + 7u) / 8u;

    const bool ForceFullReplay =
        (Session.UndoEpoch != LastSyncedUndoEpoch) ||
        (ResPx != LastSyncedResolutionPx);
    if (ForceFullReplay)
    {
        LayerProgress.clear();
        LastSyncedUndoEpoch    = Session.UndoEpoch;
        LastSyncedResolutionPx = ResPx;
        LastCompositedSignature = 0ull;
    }

    // Helper lambda dispatching incremental GPU Stroke / Eraser / FloodFill / Stamp batches into a persistent layer slice
    auto ExecuteLayerSliceOp = [&](
        uint32_t                               SliceIdx,
        const GPUPaintStrokeDispatchConfig&    Cfg,
        std::span<const GPUPaintStrokeDab>     Dabs,
        std::span<const GPUPaintStampInstance> Stamps)
    {
        GPUPaintStrokeDispatchConfig LocalCfg = Cfg;
        if (LocalCfg.HeaderCounts[1] != 4u)
        {
            const bool HasVis = (SpatialTarget.WorldPosWireImage.ViewHandle != VK_NULL_HANDLE &&
                                 SpatialTarget.TangentHitImage.ViewHandle   != VK_NULL_HANDLE);
            LocalCfg.ShiftTransform[0] = HasVis ? static_cast<float>(SpatialTarget.WidthPx)  : 0.0f;
            LocalCfg.ShiftTransform[1] = HasVis ? static_cast<float>(SpatialTarget.HeightPx) : 0.0f;
        }
        ComputeEncoder.ResetTransientDescriptors();
        ComputeEncoder.UploadSpanToBuffer<GPUPaintStrokeDispatchConfig>(
            StrokeConfigBuffer, std::array<GPUPaintStrokeDispatchConfig, 1u>{ LocalCfg });
        if (!Dabs.empty())
        {
            const uint64_t NeedBytes = Dabs.size() * sizeof(GPUPaintStrokeDab);
            if (DabBatchBuffer.ByteCapacity < NeedBytes)
            {
                DeviceInterchange->ReleaseBuffer(DabBatchBuffer);
                DabBatchBuffer = ComputeEncoder.AllocateHostWritableBuffer(NeedBytes * 2u, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
            }
            ComputeEncoder.UploadSpanToBuffer<GPUPaintStrokeDab>(DabBatchBuffer, Dabs);
        }
        if (!Stamps.empty())
        {
            const uint64_t NeedBytes = Stamps.size() * sizeof(GPUPaintStampInstance);
            if (StampBatchBuffer.ByteCapacity < NeedBytes)
            {
                DeviceInterchange->ReleaseBuffer(StampBatchBuffer);
                StampBatchBuffer = ComputeEncoder.AllocateHostWritableBuffer(NeedBytes * 2u, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
            }
            ComputeEncoder.UploadSpanToBuffer<GPUPaintStampInstance>(StampBatchBuffer, Stamps);
        }

        const VkImageView VisWorldView = (SpatialTarget.WorldPosWireImage.ViewHandle != VK_NULL_HANDLE)
            ? SpatialTarget.WorldPosWireImage.ViewHandle
            : CustomStampColor.ViewHandle;
        const VkImageView VisHitView = (SpatialTarget.TangentHitImage.ViewHandle != VK_NULL_HANDLE)
            ? SpatialTarget.TangentHitImage.ViewHandle
            : CustomStampColor.ViewHandle;

        const std::array<ComputeSlotDescriptor, 15u> Slots {{
            { 0u,  VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, StrokeConfigBuffer.BufferHandle, sizeof(GPUPaintStrokeDispatchConfig), 0ull },
            { 1u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, UvGBuffer.PosMaskImage.ViewHandle,    VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
            { 2u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, UvGBuffer.NormPartImage.ViewHandle,   VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
            { 3u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, UvGBuffer.TangIslandImage.ViewHandle, VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
            { 4u,  VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, DabBatchBuffer.BufferHandle,   VK_WHOLE_SIZE, 0ull },
            { 5u,  VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, StampBatchBuffer.BufferHandle, VK_WHOLE_SIZE, 0ull },
            { 6u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomStampColor.ViewHandle,          VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
            { 7u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomStampPbrA.ViewHandle,           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
            { 8u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, GlyphStampImage.ViewHandle,           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
            { 9u,  VK_DESCRIPTOR_TYPE_SAMPLER,        VK_NULL_HANDLE, 0ull, 0ull, VK_NULL_HANDLE,                       LinearClampSampler, VK_IMAGE_LAYOUT_UNDEFINED },
            { 10u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, PersistentColors.SliceViews[SliceIdx], VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
            { 11u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, PersistentPbrA.SliceViews[SliceIdx],   VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
            { 12u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, PersistentPbrB.SliceViews[SliceIdx],   VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
            { 13u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, VisWorldView,                         VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
            { 14u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, VisHitView,                           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        }};

        VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
        (void)ComputeEncoder.EncodeComputeDispatch(Cmd, StrokeStampProgram, Slots, GroupsX, GroupsY, 1u);
        const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
        (void)DeviceInterchange->AwaitTimelineTick(Sig);
        DeviceInterchange->FreeCommandBuffer(Cmd);
    };

    // Helper ensuring SpatialTarget holds the exact camera depth/visibility G-Buffer for any 3D camera-projected batch
    auto EnsureCameraVisibilityReady = [&](
        float    EyeX, float EyeY, float EyeZ,
        float    RightX, float RightY, float RightZ,
        float    UpX, float UpY, float UpZ,
        float    FwdX, float FwdY, float FwdZ,
        float    TanHalfFov,
        float    Aspect,
        uint32_t PrefW,
        uint32_t PrefH)
    {
        const uint32_t TargetW = std::max(128u, (SpatialTarget.WidthPx  >= 128u) ? SpatialTarget.WidthPx  : PrefW);
        const uint32_t TargetH = std::max(128u, (SpatialTarget.HeightPx >= 128u) ? SpatialTarget.HeightPx : PrefH);
        const float DEye = std::fabs(EyeX - LastVisCamEye[0]) + std::fabs(EyeY - LastVisCamEye[1]) + std::fabs(EyeZ - LastVisCamEye[2]);
        const float DFwd = std::fabs(FwdX - LastVisCamFwd[0]) + std::fabs(FwdY - LastVisCamFwd[1]) + std::fabs(FwdZ - LastVisCamFwd[2]);
        if (SpatialVisibilityValid && LastVisWidthPx == TargetW && LastVisHeightPx == TargetH && DEye < 1.0e-4f && DFwd < 1.0e-4f)
        {
            return;
        }

        GPUPaintSpatialResolveConfig CamCfg {};
        const float VerticalFovDeg = 2.0f * std::atan(std::max(1.0e-4f, TanHalfFov)) * (180.0f / Frontier::Constants::PiFloat);
        const float SafeAspect = (Aspect > 0.1f) ? Aspect : (static_cast<float>(TargetW) / static_cast<float>(TargetH));
        const Mathematics::ClipTransform4x4 Clip = Mathematics::ConstructVulkanPerspectiveViewClip(
            { EyeX, EyeY, EyeZ },
            { RightX, RightY, RightZ },
            { UpX, UpY, UpZ },
            { FwdX, FwdY, FwdZ },
            VerticalFovDeg,
            SafeAspect,
            0.04f,
            64.0f);
        for (int R = 0; R < 4; ++R)
        {
            for (int C = 0; C < 4; ++C)
            {
                CamCfg.ViewProjMatrix[R * 4 + C] = Clip.Rows[R][C];
            }
        }
        CamCfg.CameraEyeLayout[0]   = EyeX;
        CamCfg.CameraEyeLayout[1]   = EyeY;
        CamCfg.CameraEyeLayout[2]   = EyeZ;
        CamCfg.CameraForwardBasis[0] = FwdX;
        CamCfg.CameraForwardBasis[1] = FwdY;
        CamCfg.CameraForwardBasis[2] = FwdZ;
        (void)RenderSpatialVisibilityForCamera(TargetW, TargetH, &CamCfg);
    };

    // 1. Update persistent GPU slices incrementally for every layer that owns dabs, stamps, or flood fills
    bool AnySliceUpdated = false;
    for (std::size_t LIdx = 0u; LIdx < Session.Layers.size() && LIdx < PersistentColors.LayerCount; ++LIdx)
    {
        const auto& Layer = Session.Layers[LIdx];
        if (Layer.Category == Workspaces::PaintLayerCategory::Folder)
        {
            continue;
        }
        const uint32_t SliceIdx = static_cast<uint32_t>(LIdx);

        uint64_t StampHash = Frontier::Constants::Fnv1a64OffsetBasis;
        for (const auto& St : Layer.Stamps)
        {
            StampHash = MixSignatureBytes(StampHash, &St.Visible,      sizeof(St.Visible));
            StampHash = MixSignatureBytes(StampHash, &St.ThreeDProj,   sizeof(St.ThreeDProj));
            StampHash = MixSignatureBytes(StampHash, &St.U,            sizeof(St.U));
            StampHash = MixSignatureBytes(StampHash, &St.V,            sizeof(St.V));
            StampHash = MixSignatureBytes(StampHash, &St.WorldX,       sizeof(St.WorldX) * 9u);
            StampHash = MixSignatureBytes(StampHash, &St.Scale,        sizeof(St.Scale) * 5u);
            StampHash = MixSignatureBytes(StampHash, &St.TintColor,    sizeof(St.TintColor));
            StampHash = MixSignatureBytes(StampHash, &St.ShapeOrdinal, sizeof(St.ShapeOrdinal) * 2u);
            StampHash = MixSignatureBytes(StampHash, &St.HasCameraProjection, sizeof(St.HasCameraProjection));
            StampHash = MixSignatureBytes(StampHash, &St.DepthOcclusionEnabled, sizeof(St.DepthOcclusionEnabled));
            StampHash = MixSignatureBytes(StampHash, &St.ScreenCenterNormX, sizeof(float) * 4u);
            StampHash = MixSignatureBytes(StampHash, St.Name.data(),   St.Name.size());
            StampHash = MixSignatureBytes(StampHash, St.GlyphText.data(), St.GlyphText.size());
        }
        if (Layer.Category == Workspaces::PaintLayerCategory::Text)
        {
            StampHash = MixSignatureBytes(StampHash, Layer.TextContent.data(), Layer.TextContent.size());
            StampHash = MixSignatureBytes(StampHash, &Layer.TextFontIndex, sizeof(Layer.TextFontIndex));
        }

        auto It = LayerProgress.find(Layer.Id);
        const bool NeedsReset =
            (It == LayerProgress.end()) ||
            (It->second.SliceIndex != SliceIdx) ||
            (Layer.StrokeDabs.size() < It->second.ProcessedDabs) ||
            (Layer.FloodFills.size() < It->second.ProcessedFills) ||
            (StampHash != It->second.LastStampStateHash && (!Layer.Stamps.empty() || It->second.ProcessedStamps > 0u));

        if (NeedsReset)
        {
            GPUPaintStrokeDispatchConfig ClearCfg {};
            ClearCfg.HeaderCounts[0] = ResPx;
            ClearCfg.HeaderCounts[1] = 0u; // Clear
            ExecuteLayerSliceOp(SliceIdx, ClearCfg, {}, {});

            LayerGpuProgressState Fresh {};
            Fresh.SliceIndex         = SliceIdx;
            Fresh.LastStampStateHash = StampHash;
            It = LayerProgress.insert_or_assign(Layer.Id, Fresh).first;
            AnySliceUpdated = true;
        }

        const uint32_t ChMask = PackLayerChannelBitmask(Layer.ActiveChannels);

        // Replay / append Flood Fills on GPU
        while (It->second.ProcessedFills < Layer.FloodFills.size())
        {
            const auto& FillCmd = Layer.FloodFills[It->second.ProcessedFills++];
            GPUPaintStrokeDispatchConfig FillCfg {};
            FillCfg.HeaderCounts[0]  = ResPx;
            FillCfg.HeaderCounts[1]  = 3u; // FloodFill
            FillCfg.HeaderCounts[3]  = ChMask;
            FillCfg.ScopeAndFlags[0] = static_cast<uint32_t>(FillCmd.Scope);
            FillCfg.ScopeAndFlags[1] = FillCmd.TargetOrdinal;
            FillCfg.ScopeAndFlags[2] = FillCmd.UseGrain ? 1u : 0u;
            UnpackColorToFloat4(FillCmd.Tint, FillCfg.FillInkRgba);
            FillCfg.FillInkRgba[3]   = FillCmd.Opacity;
            FillCfg.FillPbrA[0]      = FillCmd.Roughness;
            FillCfg.FillPbrA[1]      = FillCmd.Metalness;
            FillCfg.FillPbrA[2]      = FillCmd.Height;
            FillCfg.FillPbrA[3]      = 1.0f;
            FillCfg.FillPbrB[3]      = FillCmd.GrainScale;
            ExecuteLayerSliceOp(SliceIdx, FillCfg, {}, {});
            AnySliceUpdated = true;
        }

        // Dispatch newly added Brush / Eraser Dabs on GPU (chunked per camera pose up to 1024 dabs per dispatch)
        while (It->second.ProcessedDabs < Layer.StrokeDabs.size())
        {
            const std::size_t Start = It->second.ProcessedDabs;
            const auto& FirstDab = Layer.StrokeDabs[Start];
            std::size_t BatchN = 1u;
            while (BatchN < 1024u && (Start + BatchN) < Layer.StrokeDabs.size())
            {
                const auto& Cand = Layer.StrokeDabs[Start + BatchN];
                if (Cand.HasCameraProjection != FirstDab.HasCameraProjection)
                {
                    break;
                }
                if (Cand.HasCameraProjection)
                {
                    const float DEye = std::fabs(Cand.CameraEyeX - FirstDab.CameraEyeX) +
                                       std::fabs(Cand.CameraEyeY - FirstDab.CameraEyeY) +
                                       std::fabs(Cand.CameraEyeZ - FirstDab.CameraEyeZ);
                    const float DFwd = std::fabs(Cand.CameraForwardX - FirstDab.CameraForwardX) +
                                       std::fabs(Cand.CameraForwardY - FirstDab.CameraForwardY) +
                                       std::fabs(Cand.CameraForwardZ - FirstDab.CameraForwardZ);
                    if (DEye > 1.0e-3f || DFwd > 1.0e-3f)
                    {
                        break;
                    }
                }
                ++BatchN;
            }

            if (FirstDab.ThreeDProj && FirstDab.HasCameraProjection && FirstDab.DepthOcclusionEnabled)
            {
                EnsureCameraVisibilityReady(
                    FirstDab.CameraEyeX, FirstDab.CameraEyeY, FirstDab.CameraEyeZ,
                    FirstDab.CameraRightX, FirstDab.CameraRightY, FirstDab.CameraRightZ,
                    FirstDab.CameraUpX, FirstDab.CameraUpY, FirstDab.CameraUpZ,
                    FirstDab.CameraForwardX, FirstDab.CameraForwardY, FirstDab.CameraForwardZ,
                    FirstDab.CameraTanHalfFov,
                    FirstDab.CameraAspect,
                    FirstDab.ViewportWidthPx,
                    FirstDab.ViewportHeightPx);
            }

            std::vector<GPUPaintStrokeDab> GpuDabs(BatchN);
            for (std::size_t K = 0u; K < BatchN; ++K)
            {
                const auto& Src = Layer.StrokeDabs[Start + K];
                auto& Dst = GpuDabs[K];
                Dst.UvCenterRadiusHardness[0] = Src.U;
                Dst.UvCenterRadiusHardness[1] = Src.V;
                Dst.UvCenterRadiusHardness[2] = std::max(0.002f, Src.RadiusUv);
                Dst.UvCenterRadiusHardness[3] = Src.Hardness;

                Dst.WorldPosProjRadius[0] = Src.WorldX;
                Dst.WorldPosProjRadius[1] = Src.WorldY;
                Dst.WorldPosProjRadius[2] = Src.WorldZ;
                Dst.WorldPosProjRadius[3] = Src.ThreeDProj ? Src.WorldRadius : 0.0f;

                Dst.WorldNormalTipShape[0] = Src.NormalX;
                Dst.WorldNormalTipShape[1] = Src.NormalY;
                Dst.WorldNormalTipShape[2] = Src.NormalZ;
                Dst.WorldNormalTipShape[3] = static_cast<float>(Src.TipShape);

                UnpackColorToFloat4(Src.Tint, Dst.InkRgba);
                Dst.InkRgba[3] = Src.Opacity;

                Dst.PbrPackA[0] = Src.Roughness;
                Dst.PbrPackA[1] = Src.Metalness;
                Dst.PbrPackA[2] = std::clamp(0.50f + Src.HeightGain * 0.45f, 0.0f, 1.0f);
                Dst.PbrPackA[3] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::NormalStrength)];

                Dst.PbrPackB[0] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::Clearcoat)];
                Dst.PbrPackB[1] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::Sheen)];
                Dst.PbrPackB[2] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::Emissive)];
                Dst.PbrPackB[3] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::Specular)];

                Dst.TipAngleRoundGrainErase[0] = Src.TipAngleDeg * Frontier::Constants::DegToRadFloat;
                Dst.TipAngleRoundGrainErase[1] = std::max(0.15f, Src.TipRoundness);
                Dst.TipAngleRoundGrainErase[2] = Src.GrainDepth;
                Dst.TipAngleRoundGrainErase[3] = Src.EraserMode ? std::max(0.05f, Src.EraseStrength) : 0.0f;

                Dst.ExtraScalars[0] = std::max(2.0f, Src.GrainScale);
                Dst.ExtraScalars[1] = 0.0f;
                Dst.ExtraScalars[2] = (Src.PartFilter >= 0) ? static_cast<float>(Src.PartFilter + 1) : 0.0f;
                Dst.ExtraScalars[3] = Src.UseCustomTip ? 1.0f : 0.0f;

                Dst.CameraEyeProjFlags[0]    = Src.CameraEyeX;
                Dst.CameraEyeProjFlags[1]    = Src.CameraEyeY;
                Dst.CameraEyeProjFlags[2]    = Src.CameraEyeZ;
                Dst.CameraEyeProjFlags[3]    = (Src.ThreeDProj && Src.HasCameraProjection) ? 1.0f : 0.0f;
                Dst.CameraRightSpanX[0]      = Src.CameraRightX;
                Dst.CameraRightSpanX[1]      = Src.CameraRightY;
                Dst.CameraRightSpanX[2]      = Src.CameraRightZ;
                Dst.CameraRightSpanX[3]      = std::max(0.002f, Src.ScreenHalfSpanNormX);
                Dst.CameraUpSpanY[0]         = Src.CameraUpX;
                Dst.CameraUpSpanY[1]         = Src.CameraUpY;
                Dst.CameraUpSpanY[2]         = Src.CameraUpZ;
                Dst.CameraUpSpanY[3]         = std::max(0.002f, Src.ScreenHalfSpanNormY);
                Dst.CameraForwardTanFov[0]   = Src.CameraForwardX;
                Dst.CameraForwardTanFov[1]   = Src.CameraForwardY;
                Dst.CameraForwardTanFov[2]   = Src.CameraForwardZ;
                Dst.CameraForwardTanFov[3]   = std::max(0.05f, Src.CameraTanHalfFov);
                Dst.ScreenCenterAspectOcc[0] = Src.ScreenCenterNormX;
                Dst.ScreenCenterAspectOcc[1] = Src.ScreenCenterNormY;
                Dst.ScreenCenterAspectOcc[2] = std::max(0.10f, Src.CameraAspect);
                Dst.ScreenCenterAspectOcc[3] = Src.DepthOcclusionEnabled ? 1.0f : 0.0f;
            }

            GPUPaintStrokeDispatchConfig DabCfg {};
            DabCfg.HeaderCounts[0] = ResPx;
            DabCfg.HeaderCounts[1] = 1u; // DabBatch
            DabCfg.HeaderCounts[2] = static_cast<uint32_t>(BatchN);
            DabCfg.HeaderCounts[3] = ChMask;
            ExecuteLayerSliceOp(SliceIdx, DabCfg, GpuDabs, {});

            It->second.ProcessedDabs += BatchN;
            AnySliceUpdated = true;
        }

        // Dispatch Placed Stamps & Typography Glyph Stamps on GPU (individually when camera pose differs so occlusion is exact!)
        if (It->second.ProcessedStamps < Layer.Stamps.size())
        {
            for (std::size_t SIdx = It->second.ProcessedStamps; SIdx < Layer.Stamps.size(); ++SIdx)
            {
                const auto& St = Layer.Stamps[SIdx];
                if (!St.Visible)
                {
                    continue;
                }
                const bool IsTextStamp = (Layer.Category == Workspaces::PaintLayerCategory::Text) || (St.SourceKind == 2u);
                if (IsTextStamp)
                {
                    const std::string& Txt = !St.GlyphText.empty() ? St.GlyphText : (!St.Name.empty() ? St.Name : Layer.TextContent);
                    (void)EnsureGlyphStampTexture(Txt, St.TextFontIndex, St.TextWeightIndex, St.TextItalic, St.TextAlignIndex);
                }

                if (St.ThreeDProj && St.HasCameraProjection && St.DepthOcclusionEnabled)
                {
                    EnsureCameraVisibilityReady(
                        St.CameraEyeX, St.CameraEyeY, St.CameraEyeZ,
                        St.CameraRightX, St.CameraRightY, St.CameraRightZ,
                        St.CameraUpX, St.CameraUpY, St.CameraUpZ,
                        St.CameraForwardX, St.CameraForwardY, St.CameraForwardZ,
                        St.CameraTanHalfFov,
                        St.CameraAspect,
                        St.ViewportWidthPx,
                        St.ViewportHeightPx);
                }

                GPUPaintStampInstance GSt {};
                GSt.UvCenterScaleRot[0] = St.U;
                GSt.UvCenterScaleRot[1] = St.V;
                GSt.UvCenterScaleRot[2] = std::max(0.02f, St.Scale * 0.5f);
                GSt.UvCenterScaleRot[3] = St.RotationDeg * Frontier::Constants::DegToRadFloat;

                GSt.WorldPosProjRadius[0] = St.WorldX;
                GSt.WorldPosProjRadius[1] = St.WorldY;
                GSt.WorldPosProjRadius[2] = St.WorldZ;
                GSt.WorldPosProjRadius[3] = St.ThreeDProj ? std::max(0.03f, St.WorldRadius) : 0.0f;

                GSt.WorldNormalAspect[0] = St.NormalX;
                GSt.WorldNormalAspect[1] = St.NormalY;
                GSt.WorldNormalAspect[2] = St.NormalZ;
                GSt.WorldNormalAspect[3] = IsTextStamp ? 2.0f : std::max(0.2f, St.AspectRatio);

                GSt.WorldTangentHeight[0] = St.TangentX;
                GSt.WorldTangentHeight[1] = St.TangentY;
                GSt.WorldTangentHeight[2] = St.TangentZ;
                GSt.WorldTangentHeight[3] = St.HeightGain;

                UnpackColorToFloat4(St.TintColor, GSt.TintRgba);
                GSt.TintRgba[3] = St.Opacity;

                GSt.PbrPackA[0] = St.Roughness;
                GSt.PbrPackA[1] = St.Metalness;
                GSt.PbrPackA[2] = std::clamp(0.50f + St.HeightGain * 0.45f, 0.0f, 1.0f);
                GSt.PbrPackA[3] = std::max(0.5f, Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::NormalStrength)]);

                GSt.PbrPackB[0] = 1.0f;
                GSt.PbrPackB[1] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::Emissive)];
                GSt.PbrPackB[2] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::GlowPower)];
                GSt.PbrPackB[3] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::Clearcoat)];

                GSt.PbrPackC[0] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::CoatRough)];
                GSt.PbrPackC[1] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::Sheen)];
                GSt.PbrPackC[2] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::SheenRough)];
                GSt.PbrPackC[3] = Layer.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::Specular)];

                const uint32_t PresetOrd = (St.ShapeOrdinal > 0u) ? St.ShapeOrdinal : ResolveStampPresetOrdinal(St.Name);
                GSt.ShapeFlagsCustom[0]  = static_cast<float>(PresetOrd);
                GSt.ShapeFlagsCustom[1]  = IsTextStamp ? 2.0f : static_cast<float>(St.SourceKind);
                GSt.ShapeFlagsCustom[2]  = (Layer.PartFilter >= 0) ? static_cast<float>(Layer.PartFilter + 1) : 0.0f;
                GSt.ShapeFlagsCustom[3]  = static_cast<float>(St.Id * 97u + 13u);

                GSt.CameraEyeProjFlags[0]    = St.CameraEyeX;
                GSt.CameraEyeProjFlags[1]    = St.CameraEyeY;
                GSt.CameraEyeProjFlags[2]    = St.CameraEyeZ;
                GSt.CameraEyeProjFlags[3]    = (St.ThreeDProj && St.HasCameraProjection) ? 1.0f : 0.0f;
                GSt.CameraRightSpanX[0]      = St.CameraRightX;
                GSt.CameraRightSpanX[1]      = St.CameraRightY;
                GSt.CameraRightSpanX[2]      = St.CameraRightZ;
                GSt.CameraRightSpanX[3]      = std::max(0.002f, St.ScreenHalfSpanNormX);
                GSt.CameraUpSpanY[0]         = St.CameraUpX;
                GSt.CameraUpSpanY[1]         = St.CameraUpY;
                GSt.CameraUpSpanY[2]         = St.CameraUpZ;
                GSt.CameraUpSpanY[3]         = std::max(0.002f, St.ScreenHalfSpanNormY);
                GSt.CameraForwardTanFov[0]   = St.CameraForwardX;
                GSt.CameraForwardTanFov[1]   = St.CameraForwardY;
                GSt.CameraForwardTanFov[2]   = St.CameraForwardZ;
                GSt.CameraForwardTanFov[3]   = std::max(0.05f, St.CameraTanHalfFov);
                GSt.ScreenCenterAspectOcc[0] = St.ScreenCenterNormX;
                GSt.ScreenCenterAspectOcc[1] = St.ScreenCenterNormY;
                GSt.ScreenCenterAspectOcc[2] = std::max(0.10f, St.CameraAspect);
                GSt.ScreenCenterAspectOcc[3] = St.DepthOcclusionEnabled ? 1.0f : 0.0f;

                GPUPaintStrokeDispatchConfig StampCfg {};
                StampCfg.HeaderCounts[0] = ResPx;
                StampCfg.HeaderCounts[1] = 2u; // StampBatch
                StampCfg.HeaderCounts[2] = 1u;
                StampCfg.HeaderCounts[3] = ChMask;
                const std::array<GPUPaintStampInstance, 1u> SingleStamp {{ GSt }};
                ExecuteLayerSliceOp(SliceIdx, StampCfg, {}, SingleStamp);
                AnySliceUpdated = true;
            }
            It->second.ProcessedStamps = Layer.Stamps.size();
            It->second.LastStampStateHash = StampHash;
        }
    }

    // 2. Pack ordered GPU layer descriptors & check compositor signature
    std::vector<GPUPaintLayerDescriptor> GpuLayers {};
    GpuLayers.reserve(Session.Layers.size());
    CachedLayerStripOrder.clear();

    for (std::size_t LIdx = 0u; LIdx < Session.Layers.size() && LIdx < PersistentColors.LayerCount; ++LIdx)
    {
        const auto& L = Session.Layers[LIdx];
        if (!L.Visible)
        {
            continue;
        }

        // Respect enclosing Folder visibility & opacity
        float FolderOpacity = 1.0f;
        if (L.FolderOwnerId != 0u)
        {
            const int32_t FolderVecIdx = Session.FindLayerVectorIndex(L.FolderOwnerId);
            if (FolderVecIdx >= 0)
            {
                const auto& Folder = Session.Layers[static_cast<std::size_t>(FolderVecIdx)];
                if (!Folder.Visible)
                {
                    continue;
                }
                FolderOpacity = Folder.Opacity;
            }
        }
        if (L.Category == Workspaces::PaintLayerCategory::Folder)
        {
            continue;
        }

        GPUPaintLayerDescriptor Desc {};
        Desc.Header[0] = static_cast<uint32_t>(L.Category);
        Desc.Header[1] = MapBlendMethodToShaderOrdinal(L.BlendMethod);
        Desc.Header[2] = static_cast<uint32_t>(LIdx);

        uint32_t OptBits = 0u;
        if (L.Mask.Attached && L.Mask.Enabled) OptBits |= 1u;
        if (L.Mask.Invert || L.GeneratorInvert) OptBits |= 2u;
        if (L.WearPreset == Workspaces::PaintMaskGenerator::TriplanarGrunge) OptBits |= 4u;
        if (L.UseCustomPattern) OptBits |= 8u;
        if (!L.Stamps.empty() || !L.StrokeDabs.empty() || !L.FloodFills.empty()) OptBits |= 16u;
        Desc.Header[3] = OptBits;

        Desc.ChannelMasks[0] = PackLayerChannelBitmask(L.ActiveChannels);
        Desc.ChannelMasks[1] = (L.PartFilter >= 0) ? static_cast<uint32_t>(L.PartFilter + 1) : 0u;
        Desc.ChannelMasks[2] = L.FillPatternMode;
        Desc.ChannelMasks[3] = (L.WearPreset == Workspaces::PaintMaskGenerator::None)
            ? 0u
            : (static_cast<uint32_t>(L.WearPreset) - 1u);

        const bool UsesTiledPatternRepeats =
            (L.Category == Workspaces::PaintLayerCategory::Material) ||
            (L.Category == Workspaces::PaintLayerCategory::Fill && (L.UseCustomPattern || L.FillPatternMode >= 3u));
        const float RepeatDivisor = UsesTiledPatternRepeats
            ? std::max(1.0f, static_cast<float>(std::max(1, L.PatternRepeats)) * (L.Category == Workspaces::PaintLayerCategory::Fill && L.FillPatternMode >= 3u ? 0.25f : 1.0f))
            : 1.0f;

        Desc.OpacityAndUvXform[0] = std::clamp(L.Opacity * FolderOpacity, 0.0f, 1.0f);
        Desc.OpacityAndUvXform[1] = std::max(0.05f, L.LayerScaleUv / RepeatDivisor);
        Desc.OpacityAndUvXform[2] = (L.LayerRotationDeg + L.PatternRotationDeg) * Frontier::Constants::DegToRadFloat;
        Desc.OpacityAndUvXform[3] = L.LayerOffsetU;

        Desc.UvOffsetAndWear[0] = L.LayerOffsetV;
        Desc.UvOffsetAndWear[1] = std::clamp(1.0f - L.GeneratorThreshold + 0.35f, 0.05f, 1.5f);
        Desc.UvOffsetAndWear[2] = std::clamp(1.0f / std::max(0.08f, L.GeneratorSoftness), 0.2f, 4.0f);
        Desc.UvOffsetAndWear[3] = std::max(1.0f, L.NoiseScale);

        Desc.MaskParams[0] = std::max(1.0f, L.NoiseScale);
        Desc.MaskParams[1] = std::clamp(1.0f / std::max(0.08f, L.Mask.Softness), 0.2f, 4.0f);
        Desc.MaskParams[2] = std::clamp((1.0f - L.Mask.Threshold) * L.Mask.Opacity, 0.0f, 1.0f);
        Desc.MaskParams[3] = static_cast<float>(L.Id * 131u + 17u);

        const ColorRgba BaseCol = L.ActiveChannels[0] ? L.ChannelTints[0] : L.PrimerTint;
        UnpackColorToFloat4(BaseCol, Desc.ColorPrimary);
        Desc.ColorPrimary[3] = L.ChannelScalars[static_cast<std::size_t>(Workspaces::PaintSurfaceChannel::Opacity)];
        UnpackColorToFloat4(L.SecondaryFillTint, Desc.ColorSecondary);
        Desc.ColorSecondary[3] = L.PatternRotationDeg * Frontier::Constants::DegToRadFloat;

        using Ch = Workspaces::PaintSurfaceChannel;
        Desc.PbrScalars0[0] = L.ChannelScalars[static_cast<std::size_t>(Ch::Roughness)];
        Desc.PbrScalars0[1] = L.ChannelScalars[static_cast<std::size_t>(Ch::Metalness)];
        Desc.PbrScalars0[2] = std::clamp(0.50f + L.ChannelScalars[static_cast<std::size_t>(Ch::Height)] * 0.45f, 0.0f, 1.0f);
        Desc.PbrScalars0[3] = L.ChannelScalars[static_cast<std::size_t>(Ch::NormalStrength)];

        Desc.PbrScalars1[0] = L.ChannelScalars[static_cast<std::size_t>(Ch::Occlusion)];
        Desc.PbrScalars1[1] = L.ChannelScalars[static_cast<std::size_t>(Ch::Emissive)];
        Desc.PbrScalars1[2] = L.ChannelScalars[static_cast<std::size_t>(Ch::GlowPower)];
        Desc.PbrScalars1[3] = L.ChannelScalars[static_cast<std::size_t>(Ch::Clearcoat)];

        Desc.PbrScalars2[0] = L.ChannelScalars[static_cast<std::size_t>(Ch::CoatRough)];
        Desc.PbrScalars2[1] = L.ChannelScalars[static_cast<std::size_t>(Ch::Sheen)];
        Desc.PbrScalars2[2] = L.ChannelScalars[static_cast<std::size_t>(Ch::SheenRough)];
        Desc.PbrScalars2[3] = L.ChannelScalars[static_cast<std::size_t>(Ch::Specular)];

        Desc.PbrScalars3[0] = L.ChannelScalars[static_cast<std::size_t>(Ch::Anisotropy)];
        Desc.PbrScalars3[1] = L.ChannelScalars[static_cast<std::size_t>(Ch::Iridescence)];
        Desc.PbrScalars3[2] = L.ChannelScalars[static_cast<std::size_t>(Ch::IridFilm)];
        Desc.PbrScalars3[3] = L.ChannelScalars[static_cast<std::size_t>(Ch::Transmission)];

        Desc.PbrScalars4[0] = L.ChannelScalars[static_cast<std::size_t>(Ch::Subsurface)];
        Desc.PbrScalars4[1] = std::max(2.0f, L.GrainScale);
        Desc.PbrScalars4[2] = std::clamp(L.GrainContrast, 0.0f, 1.0f);
        Desc.PbrScalars4[3] = static_cast<float>(L.Stamps.size());

        UnpackColorToFloat4(L.ChannelTints[static_cast<std::size_t>(Ch::SpecColour)], Desc.SpecularTintRgba);

        const uint32_t PtCount = static_cast<uint32_t>(std::min<std::size_t>(8u, L.GradientPoints.size()));
        Desc.SubsurfTailGradMeta[2] = static_cast<float>(PtCount);
        Desc.SubsurfTailGradMeta[3] = std::max(0.2f, L.GradientFalloff);
        for (uint32_t P = 0u; P < PtCount; ++P)
        {
            const auto& Gp = L.GradientPoints[P];
            Desc.GradPointPosRadius[P][0] = Gp.PositionX;
            Desc.GradPointPosRadius[P][1] = Gp.PositionY;
            Desc.GradPointPosRadius[P][2] = Gp.PositionZ;
            Desc.GradPointPosRadius[P][3] = std::max(0.10f, Gp.Radius);
            UnpackColorToFloat4(Gp.TintColor, Desc.GradPointColors[P]);
            Desc.GradPointColors[P][3] = Gp.Roughness;
        }

        GpuLayers.push_back(Desc);
        CachedLayerStripOrder.push_back(L.Id);
    }

    uint64_t StackSig = Frontier::Constants::Fnv1a64OffsetBasis;
    StackSig = MixSignatureBytes(StackSig, &ResPx, sizeof(ResPx));
    StackSig = MixSignatureBytes(StackSig, &Session.ContentRevision, sizeof(Session.ContentRevision));
    if (!GpuLayers.empty())
    {
        StackSig = MixSignatureBytes(StackSig, GpuLayers.data(), GpuLayers.size() * sizeof(GPUPaintLayerDescriptor));
    }

    if (!AnySliceUpdated && StackSig == LastCompositedSignature)
    {
        return true;
    }

    GPUPaintLayerStackConfig StackCfg {};
    StackCfg.CountsAndFlags[0]     = ResPx;
    StackCfg.CountsAndFlags[1]     = static_cast<uint32_t>(GpuLayers.size());
    StackCfg.CountsAndFlags[2]     = HasExternalBakedMaps ? 1u : 0u;
    StackCfg.BaseSubstrateColor[0] = 0.62f;
    StackCfg.BaseSubstrateColor[1] = 0.64f;
    StackCfg.BaseSubstrateColor[2] = 0.68f;
    StackCfg.BaseSubstrateColor[3] = 0.48f;
    StackCfg.MeshBoundsMin[0]      = CachedStudyGeometry.BoundsMin.X;
    StackCfg.MeshBoundsMin[1]      = CachedStudyGeometry.BoundsMin.Y;
    StackCfg.MeshBoundsMin[2]      = CachedStudyGeometry.BoundsMin.Z;
    StackCfg.MeshBoundsMin[3]      = std::max(0.10f, CachedStudyGeometry.BoundsDiagMeters);
    StackCfg.MeshBoundsMax[0]      = CachedStudyGeometry.BoundsMax.X;
    StackCfg.MeshBoundsMax[1]      = CachedStudyGeometry.BoundsMax.Y;
    StackCfg.MeshBoundsMax[2]      = CachedStudyGeometry.BoundsMax.Z;

    ComputeEncoder.ResetTransientDescriptors();
    ComputeEncoder.UploadSpanToBuffer<GPUPaintLayerStackConfig>(
        LayerStackConfigBuffer, std::array<GPUPaintLayerStackConfig, 1u>{ StackCfg });
    if (!GpuLayers.empty())
    {
        ComputeEncoder.UploadSpanToBuffer<GPUPaintLayerDescriptor>(LayerDescriptorsBuffer, GpuLayers);
    }

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    for (const auto* Img : { &StackedColor, &StackedPbrPackA, &StackedPbrPackB, &StackedPbrPackC, &StackedPbrPackD, &StackedPbrExtra })
    {
        EncodeImageBarrierSimple(
            Cmd, Img->ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
            VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_GENERAL,
            VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
            0u, VK_ACCESS_SHADER_WRITE_BIT | VK_ACCESS_SHADER_READ_BIT);
    }

    const std::array<ComputeSlotDescriptor, 18u> StackSlots {{
        { 0u,  VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, LayerStackConfigBuffer.BufferHandle, sizeof(GPUPaintLayerStackConfig), 0ull },
        { 1u,  VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, LayerDescriptorsBuffer.BufferHandle, VK_WHOLE_SIZE, 0ull },
        { 2u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, UvGBuffer.PosMaskImage.ViewHandle,    VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 3u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, UvGBuffer.NormPartImage.ViewHandle,   VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 4u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, UvGBuffer.CurvAoWireImage.ViewHandle, VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 5u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, PersistentColors.ArrayView,           VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
        { 6u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, PersistentPbrA.ArrayView,             VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
        { 7u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, PersistentPbrB.ArrayView,             VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
        { 8u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomPatternColor.ViewHandle,        VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 9u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomPatternPbrA.ViewHandle,         VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 10u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, ExternalBakedCurvAo.ViewHandle,       VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 11u, VK_DESCRIPTOR_TYPE_SAMPLER,        VK_NULL_HANDLE, 0ull, 0ull, VK_NULL_HANDLE,                       LinearWrapSampler, VK_IMAGE_LAYOUT_UNDEFINED },
        { 12u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedColor.ViewHandle,              VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
        { 13u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackA.ViewHandle,           VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
        { 14u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackB.ViewHandle,           VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
        { 15u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackC.ViewHandle,           VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
        { 16u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackD.ViewHandle,           VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
        { 17u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrExtra.ViewHandle,           VK_NULL_HANDLE,    VK_IMAGE_LAYOUT_GENERAL },
    }};

    (void)ComputeEncoder.EncodeComputeDispatch(Cmd, LayerCompositeProgram, StackSlots, GroupsX, GroupsY, 1u);
    (void)ComputeEncoder.EncodeComputeDispatch(Cmd, UvDilationProgram,     StackSlots, GroupsX, GroupsY, 1u);

    for (const auto* Img : { &StackedColor, &StackedPbrPackA, &StackedPbrPackB, &StackedPbrPackC, &StackedPbrPackD, &StackedPbrExtra })
    {
        EncodeImageBarrierSimple(
            Cmd, Img->ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
            VK_IMAGE_LAYOUT_GENERAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
            VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
            VK_ACCESS_SHADER_WRITE_BIT, VK_ACCESS_SHADER_READ_BIT);
    }

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);

    LastCompositedSignature = StackSig;
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                           3D SPATIAL & 2D UV GPU VIEWPORT RESOLVE + GPU THUMBNAILS
//------------------------------------------------------------------------------------------------------------------------

void VulkanTexturePaintRasterizer::ConstructSpatialViewportConfig(
    uint32_t                               WidthPx,
    uint32_t                               HeightPx,
    const Workspaces::TexturePaintSession& Session,
    void*                                  OutSpatialConfigPtr) const noexcept
{
    auto& OutCfg = *static_cast<GPUPaintSpatialResolveConfig*>(OutSpatialConfigPtr);
    OutCfg = GPUPaintSpatialResolveConfig{};

    const float SafeAspect = std::max(0.20f, static_cast<float>(WidthPx) / std::max(1.0f, static_cast<float>(HeightPx)));
    const float EffectiveFovDeg = 41.5f;

    const Mathematics::Axis3D Pivot { Session.CameraPivotX, Session.CameraPivotY, Session.CameraPivotZ };
    const Mathematics::WorldCoordinateBasis Basis = Mathematics::WorldCoordinateBasis::RightHandedZUp;
    const Mathematics::Axis3D Eye = Pivot + Mathematics::EvaluateOrbitOffsetFromAngles(
        Session.CameraDistanceMeters, Session.CameraYawRadians, Session.CameraPitchRadians, Basis);
    Mathematics::Axis3D Right {}, Up {}, Fwd {};
    Mathematics::EvaluateOrthonormalCameraBasis(Eye, Pivot, Basis, Right, Up, Fwd);
    const float FarZ = std::max(32.0f, Session.CameraDistanceMeters * 10.0f);
    const Mathematics::ClipTransform4x4 Clip = Mathematics::ConstructVulkanPerspectiveViewClip(
        Eye, Right, Up, Fwd, EffectiveFovDeg, SafeAspect, 0.04f, FarZ);

    for (int R = 0; R < 4; ++R)
    {
        for (int C = 0; C < 4; ++C)
        {
            OutCfg.ViewProjMatrix[R * 4 + C] = Clip.Rows[R][C];
        }
    }

    OutCfg.CameraEyeLayout[0] = Eye.X;
    OutCfg.CameraEyeLayout[1] = Eye.Y;
    OutCfg.CameraEyeLayout[2] = Eye.Z;
    OutCfg.CameraEyeLayout[3] = static_cast<float>(Session.ViewChannelIndex);

    OutCfg.CameraForwardBasis[0] = Fwd.X;
    OutCfg.CameraForwardBasis[1] = Fwd.Y;
    OutCfg.CameraForwardBasis[2] = Fwd.Z;
    OutCfg.CameraForwardBasis[3] = 1.0f;

    OutCfg.ViewportMetrics[0] = static_cast<float>(WidthPx);
    OutCfg.ViewportMetrics[1] = static_cast<float>(HeightPx);
    OutCfg.ViewportMetrics[2] = std::clamp(Session.UvZoomFraction, 0.25f, 6.0f);
    OutCfg.ViewportMetrics[3] = Session.WireframeOverlay ? 1.0f : 0.0f;

    OutCfg.UvPanAndLight[0] = Session.UvPanOffsetU;
    OutCfg.UvPanAndLight[1] = Session.UvPanOffsetV;
    OutCfg.UvPanAndLight[2] = Session.LightAzimuthRadians;
    OutCfg.UvPanAndLight[3] = 1.0f;

    auto ProjectPointToPixels = [&](float Wx, float Wy, float Wz, float& OutPxX, float& OutPxY, float& OutClipW) noexcept -> bool
    {
        const float Cx = Clip.Rows[0][0] * Wx + Clip.Rows[0][1] * Wy + Clip.Rows[0][2] * Wz + Clip.Rows[0][3];
        const float Cy = Clip.Rows[1][0] * Wx + Clip.Rows[1][1] * Wy + Clip.Rows[1][2] * Wz + Clip.Rows[1][3];
        const float Cw = Clip.Rows[3][0] * Wx + Clip.Rows[3][1] * Wy + Clip.Rows[3][2] * Wz + Clip.Rows[3][3];
        if (Cw <= 0.08f)
        {
            return false;
        }
        OutPxX   = ((Cx / Cw) * 0.5f + 0.5f) * static_cast<float>(WidthPx);
        OutPxY   = ((Cy / Cw) * 0.5f + 0.5f) * static_cast<float>(HeightPx);
        OutClipW = Cw;
        return true;
    };

    // Live GPU surface cursor decal / brush ring preview
    if (Session.HoverSurfaceHit.Hit)
    {
        uint32_t PreviewMode = 0u;
        float WorldRad  = 0.0f;
        float UvRad     = 0.0f;
        float HalfRadPx = 18.0f;
        float StampAsp  = 1.0f;
        const float MinDim = std::max(128.0f, static_cast<float>(std::min(WidthPx, HeightPx)));
        if (Session.ActiveTool == Workspaces::PaintToolCategory::Brush)
        {
            PreviewMode = 1u;
            HalfRadPx   = std::clamp(static_cast<float>(Session.Brush.PixelRadius), 3.0f, 256.0f);
            UvRad       = std::clamp(static_cast<float>(Session.Brush.PixelRadius) / 380.0f, 0.01f, 0.25f);
            WorldRad    = UvRad * std::max(0.6f, CachedStudyGeometry.BoundsDiagMeters * 0.65f);
        }
        else if (Session.ActiveTool == Workspaces::PaintToolCategory::Stamp ||
                 Session.ActiveTool == Workspaces::PaintToolCategory::Text)
        {
            const bool IsTextTool = (Session.ActiveTool == Workspaces::PaintToolCategory::Text);
            PreviewMode = 2u;
            StampAsp    = IsTextTool ? 2.0f : 1.0f;
            const float RawScale = IsTextTool
                ? std::clamp(static_cast<float>(Session.Brush.TextSizePx) / 180.0f, 0.06f, 1.50f)
                : std::clamp(static_cast<float>(Session.Brush.StampSizePx) / 256.0f, 0.04f, 1.50f);
            HalfRadPx   = std::max(6.0f, RawScale * 0.28f * MinDim);
            UvRad       = std::clamp(RawScale * 0.5f, 0.02f, 0.45f);
            WorldRad    = std::max(0.04f, RawScale * 0.55f);
        }
        else if (Session.ActiveTool == Workspaces::PaintToolCategory::Eraser)
        {
            PreviewMode = 3u;
            HalfRadPx   = std::clamp(static_cast<float>(Session.Brush.EraserRadius), 3.0f, 256.0f);
            UvRad       = std::clamp(static_cast<float>(Session.Brush.EraserRadius) / 380.0f, 0.01f, 0.25f);
            WorldRad    = UvRad * std::max(0.6f, CachedStudyGeometry.BoundsDiagMeters * 0.65f);
        }

        float CurSx = Session.HoverSurfaceHit.ScreenNormX * static_cast<float>(WidthPx);
        float CurSy = Session.HoverSurfaceHit.ScreenNormY * static_cast<float>(HeightPx);
        float CurCw = 1.0f;
        if (!Session.HoverSurfaceHit.FromThreeDView)
        {
            (void)ProjectPointToPixels(
                Session.HoverSurfaceHit.WorldX,
                Session.HoverSurfaceHit.WorldY,
                Session.HoverSurfaceHit.WorldZ,
                CurSx,
                CurSy,
                CurCw);
        }
        OutCfg.CursorScreenMetrics[0] = CurSx;
        OutCfg.CursorScreenMetrics[1] = CurSy;
        OutCfg.CursorScreenMetrics[2] = HalfRadPx;
        OutCfg.CursorScreenMetrics[3] = StampAsp;

        OutCfg.CursorWorldPosRadius[0] = Session.HoverSurfaceHit.WorldX;
        OutCfg.CursorWorldPosRadius[1] = Session.HoverSurfaceHit.WorldY;
        OutCfg.CursorWorldPosRadius[2] = Session.HoverSurfaceHit.WorldZ;
        OutCfg.CursorWorldPosRadius[3] = WorldRad;

        const float PreviewRotDeg = (Session.ActiveTool == Workspaces::PaintToolCategory::Text)
            ? Session.Brush.TextArcDeg
            : ((Session.ActiveTool == Workspaces::PaintToolCategory::Stamp) ? Session.Brush.StampRotationDeg : Session.Brush.TipAngleDeg);
        OutCfg.CursorWorldNormalRot[0] = Session.HoverSurfaceHit.NormalX;
        OutCfg.CursorWorldNormalRot[1] = Session.HoverSurfaceHit.NormalY;
        OutCfg.CursorWorldNormalRot[2] = Session.HoverSurfaceHit.NormalZ;
        OutCfg.CursorWorldNormalRot[3] = PreviewRotDeg * Frontier::Constants::DegToRadFloat;

        OutCfg.CursorUvAndTool[0] = Session.HoverSurfaceHit.U;
        OutCfg.CursorUvAndTool[1] = Session.HoverSurfaceHit.V;
        OutCfg.CursorUvAndTool[2] = UvRad;
        OutCfg.CursorUvAndTool[3] = static_cast<float>(PreviewMode);

        const ColorRgba PreviewTint = (Session.ActiveTool == Workspaces::PaintToolCategory::Stamp)
            ? Session.Brush.StampTint
            : Session.Brush.InkColor;
        UnpackColorToFloat4(PreviewTint, OutCfg.CursorTintShape);
        if (Session.ActiveTool == Workspaces::PaintToolCategory::Text)
        {
            OutCfg.CursorTintShape[3] = 17.0f;
        }
        else if (Session.Brush.UseCustomGpuStamp)
        {
            OutCfg.CursorTintShape[3] = 16.0f;
        }
        else
        {
            OutCfg.CursorTintShape[3] = static_cast<float>(ResolveStampPresetOrdinal(Session.Brush.ActiveStampName));
        }
    }

    // Pack 3D Gradient Point Gizmos for 100% GPU rendering (zero ImDrawList!)
    if (const auto* Sel = Session.InspectSelectedLayer())
    {
        if (Sel->Category == Workspaces::PaintLayerCategory::Gradient ||
            Session.ActiveTool == Workspaces::PaintToolCategory::Gradient3D)
        {
            const uint32_t PtCount = static_cast<uint32_t>(std::min<std::size_t>(8u, Sel->GradientPoints.size()));
            OutCfg.GradGizmoCounts[0] = PtCount;
            OutCfg.GradGizmoCounts[1] = (Sel->SelectedGradientPointIndex >= 0) ? static_cast<uint32_t>(Sel->SelectedGradientPointIndex + 1) : 0u;
            OutCfg.GradGizmoCounts[3] |= 1u;
            for (uint32_t G = 0u; G < PtCount; ++G)
            {
                const auto& Gp = Sel->GradientPoints[G];
                float Sx = 0.0f, Sy = 0.0f, Cw = 1.0f;
                if (ProjectPointToPixels(Gp.PositionX, Gp.PositionY, Gp.PositionZ, Sx, Sy, Cw))
                {
                    OutCfg.GradScreenPoints[G][0] = Sx;
                    OutCfg.GradScreenPoints[G][1] = Sy;
                    OutCfg.GradScreenPoints[G][2] = Cw;
                    OutCfg.GradScreenPoints[G][3] = std::clamp((Gp.Radius / std::max(0.25f, Cw)) * static_cast<float>(HeightPx) * 0.18f, 16.0f, 64.0f);
                    UnpackColorToFloat4(Gp.TintColor, OutCfg.GradPointColors[G]);
                    OutCfg.GradPointColors[G][3] = 1.0f;
                }
            }
        }
    }

    // Pack 3D Curve control points for 100% GPU rendering
    if (Session.ActiveTool == Workspaces::PaintToolCategory::Curve3D && !Session.ActiveCurvePoints3D.empty())
    {
        const uint32_t CCount = static_cast<uint32_t>(std::min<std::size_t>(16u, Session.ActiveCurvePoints3D.size()));
        OutCfg.GradGizmoCounts[2] = CCount;
        OutCfg.GradGizmoCounts[3] |= 2u;
        for (uint32_t C = 0u; C < CCount; ++C)
        {
            const auto& Cp = Session.ActiveCurvePoints3D[C];
            float Sx = 0.0f, Sy = 0.0f, Cw = 1.0f;
            if (ProjectPointToPixels(Cp.WorldX, Cp.WorldY, Cp.WorldZ, Sx, Sy, Cw))
            {
                OutCfg.CurveScreenPoints[C][0] = Sx;
                OutCfg.CurveScreenPoints[C][1] = Sy;
                OutCfg.CurveScreenPoints[C][2] = 6.0f;
                OutCfg.CurveScreenPoints[C][3] = 1.0f;
            }
        }
    }
}

bool VulkanTexturePaintRasterizer::RenderSpatialVisibilityForCamera(
    uint32_t    WidthPx,
    uint32_t    HeightPx,
    const void* SpatialConfigPtr)
{
    if (!EnsureSpatialTargets(WidthPx, HeightPx) || MeshVertexCount == 0u || SpatialConfigPtr == nullptr)
    {
        return false;
    }

    const auto& SpatialCfg = *static_cast<const GPUPaintSpatialResolveConfig*>(SpatialConfigPtr);
    const uint32_t W = SpatialTarget.WidthPx;
    const uint32_t H = SpatialTarget.HeightPx;

    ComputeEncoder.UploadSpanToBuffer<GPUPaintSpatialResolveConfig>(
        SpatialConfigBuffer, std::array<GPUPaintSpatialResolveConfig, 1u>{ SpatialCfg });

    VkDevice Device = DeviceInterchange->AccessDevice();
    vkResetDescriptorPool(Device, GraphicsDescPool, 0u);

    VkDescriptorSet VisSet = VK_NULL_HANDLE;
    VkDescriptorSetAllocateInfo AllocSpec { VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO, nullptr, GraphicsDescPool, 1u, &SpatialVisPipeline.SlotLayout };
    if (vkAllocateDescriptorSets(Device, &AllocSpec, &VisSet) != VK_SUCCESS)
    {
        return false;
    }

    const VkDescriptorBufferInfo UniInfo  { SpatialConfigBuffer.BufferHandle, 0ull, sizeof(GPUPaintSpatialResolveConfig) };
    const VkDescriptorBufferInfo VertInfo { MeshVertexBuffer.BufferHandle,    0ull, VK_WHOLE_SIZE };
    const std::array<VkWriteDescriptorSet, 2u> Writes {{
        { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, VisSet, 0u, 0u, 1u, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, nullptr, &UniInfo,  nullptr },
        { VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET, nullptr, VisSet, 1u, 0u, 1u, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, nullptr, &VertInfo, nullptr },
    }};
    vkUpdateDescriptorSets(Device, 2u, Writes.data(), 0u, nullptr);

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    std::array<VkClearValue, 6u> Clears {};
    Clears[5].depthStencil = { 1.0f, 0u };

    VkRenderPassBeginInfo RpBegin { VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO };
    RpBegin.renderPass        = SpatialMrtRenderPass;
    RpBegin.framebuffer       = SpatialTarget.Framebuffer;
    RpBegin.renderArea.extent = { W, H };
    RpBegin.clearValueCount   = 6u;
    RpBegin.pClearValues      = Clears.data();

    vkCmdBeginRenderPass(Cmd, &RpBegin, VK_SUBPASS_CONTENTS_INLINE);
    VkViewport Vp { 0.0f, 0.0f, static_cast<float>(W), static_cast<float>(H), 0.0f, 1.0f };
    VkRect2D   Sc { { 0, 0 }, { W, H } };
    vkCmdSetViewport(Cmd, 0u, 1u, &Vp);
    vkCmdSetScissor(Cmd, 0u, 1u, &Sc);
    vkCmdBindPipeline(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, SpatialVisPipeline.Pipeline);
    vkCmdBindDescriptorSets(Cmd, VK_PIPELINE_BIND_POINT_GRAPHICS, SpatialVisPipeline.ProgramLayout, 0u, 1u, &VisSet, 0u, nullptr);
    vkCmdDraw(Cmd, MeshVertexCount, 1u, 0u, 0u);
    vkCmdEndRenderPass(Cmd);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);

    SpatialVisibilityValid = true;
    LastVisCamEye[0]       = SpatialCfg.CameraEyeLayout[0];
    LastVisCamEye[1]       = SpatialCfg.CameraEyeLayout[1];
    LastVisCamEye[2]       = SpatialCfg.CameraEyeLayout[2];
    LastVisCamFwd[0]       = SpatialCfg.CameraForwardBasis[0];
    LastVisCamFwd[1]       = SpatialCfg.CameraForwardBasis[1];
    LastVisCamFwd[2]       = SpatialCfg.CameraForwardBasis[2];
    LastVisWidthPx         = W;
    LastVisHeightPx        = H;
    return true;
}

bool VulkanTexturePaintRasterizer::RenderSpatialViewport(
    uint32_t                               WidthPx,
    uint32_t                               HeightPx,
    const Workspaces::TexturePaintSession& Session,
    std::vector<uint8_t>*                  OptionalOutRgba8)
{
    if (!EnsureStudyMeshUploaded(Session) || !EnsureSpatialTargets(WidthPx, HeightPx))
    {
        return false;
    }

    const uint32_t W = SpatialTarget.WidthPx;
    const uint32_t H = SpatialTarget.HeightPx;

    GPUPaintSpatialResolveConfig SpatialCfg {};
    ConstructSpatialViewportConfig(W, H, Session, &SpatialCfg);

    // Pass 1: Render Hardware 3D Visibility & Pick G-Buffer FIRST so camera depth occlusion is ready for strokes/stamps!
    if (!RenderSpatialVisibilityForCamera(W, H, &SpatialCfg))
    {
        return false;
    }

    // Pass 1.5: Synchronize incremental GPU strokes, stamps & 22-channel layer stack (using SpatialTarget occlusion!)
    if (!SynchronizeLayerStackGpu(Session))
    {
        return false;
    }

    // If a full historical replay switched SpatialTarget to an earlier stroke's camera, restore current viewport visibility
    const float DEye = std::fabs(SpatialCfg.CameraEyeLayout[0] - LastVisCamEye[0]) +
                       std::fabs(SpatialCfg.CameraEyeLayout[1] - LastVisCamEye[1]) +
                       std::fabs(SpatialCfg.CameraEyeLayout[2] - LastVisCamEye[2]);
    const float DFwd = std::fabs(SpatialCfg.CameraForwardBasis[0] - LastVisCamFwd[0]) +
                       std::fabs(SpatialCfg.CameraForwardBasis[1] - LastVisCamFwd[1]) +
                       std::fabs(SpatialCfg.CameraForwardBasis[2] - LastVisCamFwd[2]);
    if (!SpatialVisibilityValid || LastVisWidthPx != W || LastVisHeightPx != H || DEye > 1.0e-4f || DFwd > 1.0e-4f)
    {
        if (!RenderSpatialVisibilityForCamera(W, H, &SpatialCfg))
        {
            return false;
        }
    }

    ComputeEncoder.ResetTransientDescriptors();
    ComputeEncoder.UploadSpanToBuffer<GPUPaintSpatialResolveConfig>(
        SpatialConfigBuffer, std::array<GPUPaintSpatialResolveConfig, 1u>{ SpatialCfg });

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();

    // Pass 2: 22-Channel OpenPBR 1.1 Surface Shading + GPU 3D Overlays
    EncodeImageBarrierSimple(
        Cmd, SpatialViewportImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_GENERAL,
        VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
        0u, VK_ACCESS_SHADER_WRITE_BIT);

    const std::array<ComputeSlotDescriptor, 16u> ResolveSlots {{
        { 0u,  VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, SpatialConfigBuffer.BufferHandle, sizeof(GPUPaintSpatialResolveConfig), 0ull },
        { 1u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, SpatialTarget.UvPartIslandImage.ViewHandle, VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 2u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, SpatialTarget.WorldPosWireImage.ViewHandle, VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 3u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, SpatialTarget.NormalHandImage.ViewHandle,   VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 4u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, SpatialTarget.TangentHitImage.ViewHandle,   VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 5u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, UvGBuffer.CurvAoWireImage.ViewHandle,       VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 6u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedColor.ViewHandle,                    VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 7u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackA.ViewHandle,                 VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 8u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackB.ViewHandle,                 VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 9u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackC.ViewHandle,                 VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 10u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackD.ViewHandle,                 VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 11u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrExtra.ViewHandle,                 VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 12u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomStampColor.ViewHandle,                VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 13u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, GlyphStampImage.ViewHandle,                 VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 14u, VK_DESCRIPTOR_TYPE_SAMPLER,        VK_NULL_HANDLE, 0ull, 0ull, VK_NULL_HANDLE,                             LinearClampSampler, VK_IMAGE_LAYOUT_UNDEFINED },
        { 15u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, SpatialViewportImage.ViewHandle,            VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_GENERAL },
    }};
    (void)ComputeEncoder.EncodeComputeDispatch(Cmd, SpatialResolveProgram, ResolveSlots, (W + 7u) / 8u, (H + 7u) / 8u, 1u);

    ReadbackTicket ColorTicket {};
    if (OptionalOutRgba8 != nullptr)
    {
        TransferRegister.AdvanceRingSlot();
        ColorTicket = TransferRegister.EncodeImageRegionReadback(
            Cmd, SpatialViewportImage.ImageHandle, VK_IMAGE_LAYOUT_GENERAL, 0, 0, W, H, 4u);
    }

    EncodeImageBarrierSimple(
        Cmd, SpatialViewportImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_GENERAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
        VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
        VK_ACCESS_SHADER_WRITE_BIT, VK_ACCESS_SHADER_READ_BIT);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    if (OptionalOutRgba8 != nullptr)
    {
        TransferRegister.BindTicketTimelineSignal(ColorTicket, Sig);
        OptionalOutRgba8->resize(static_cast<std::size_t>(W) * H * 4u);
        (void)TransferRegister.AwaitReadbackBytes(ColorTicket, *OptionalOutRgba8);
    }
    else
    {
        (void)DeviceInterchange->AwaitTimelineTick(Sig);
    }
    DeviceInterchange->FreeCommandBuffer(Cmd);
    return true;
}

bool VulkanTexturePaintRasterizer::RenderUvCanvasViewport(
    uint32_t                               WidthPx,
    uint32_t                               HeightPx,
    const Workspaces::TexturePaintSession& Session,
    std::vector<uint8_t>*                  OptionalOutRgba8)
{
    if (!SynchronizeLayerStackGpu(Session) || !EnsureUvViewportImage(WidthPx, HeightPx))
    {
        return false;
    }
    // Ensure dummy 1x1 spatial target views exist if 2D-Only mode runs before 3D mode
    if (SpatialTarget.UvPartIslandImage.ViewHandle == VK_NULL_HANDLE)
    {
        (void)EnsureSpatialTargets(64u, 64u);
    }

    const uint32_t W = UvViewportImage.WidthPx;
    const uint32_t H = UvViewportImage.HeightPx;

    GPUPaintSpatialResolveConfig UvCfg {};
    ConstructSpatialViewportConfig(W, H, Session, &UvCfg);

    ComputeEncoder.ResetTransientDescriptors();
    ComputeEncoder.UploadSpanToBuffer<GPUPaintSpatialResolveConfig>(
        SpatialConfigBuffer, std::array<GPUPaintSpatialResolveConfig, 1u>{ UvCfg });

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    EncodeImageBarrierSimple(
        Cmd, UvViewportImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_GENERAL,
        VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
        0u, VK_ACCESS_SHADER_WRITE_BIT);

    const std::array<ComputeSlotDescriptor, 16u> ResolveSlots {{
        { 0u,  VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, SpatialConfigBuffer.BufferHandle, sizeof(GPUPaintSpatialResolveConfig), 0ull },
        { 1u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomStampColor.ViewHandle,          VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 2u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomStampColor.ViewHandle,          VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 3u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomStampColor.ViewHandle,          VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 4u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomStampColor.ViewHandle,          VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 5u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, UvGBuffer.CurvAoWireImage.ViewHandle, VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 6u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedColor.ViewHandle,              VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 7u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackA.ViewHandle,           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 8u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackB.ViewHandle,           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 9u,  VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackC.ViewHandle,           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 10u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrPackD.ViewHandle,           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 11u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StackedPbrExtra.ViewHandle,           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 12u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, CustomStampColor.ViewHandle,          VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 13u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, GlyphStampImage.ViewHandle,           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL },
        { 14u, VK_DESCRIPTOR_TYPE_SAMPLER,        VK_NULL_HANDLE, 0ull, 0ull, VK_NULL_HANDLE,                       LinearClampSampler, VK_IMAGE_LAYOUT_UNDEFINED },
        { 15u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, UvViewportImage.ViewHandle,           VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_GENERAL },
    }};
    (void)ComputeEncoder.EncodeComputeDispatch(Cmd, UvResolveProgram, ResolveSlots, (W + 7u) / 8u, (H + 7u) / 8u, 1u);

    ReadbackTicket ColorTicket {};
    if (OptionalOutRgba8 != nullptr)
    {
        TransferRegister.AdvanceRingSlot();
        ColorTicket = TransferRegister.EncodeImageRegionReadback(
            Cmd, UvViewportImage.ImageHandle, VK_IMAGE_LAYOUT_GENERAL, 0, 0, W, H, 4u);
    }

    EncodeImageBarrierSimple(
        Cmd, UvViewportImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_GENERAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
        VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
        VK_ACCESS_SHADER_WRITE_BIT, VK_ACCESS_SHADER_READ_BIT);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    if (OptionalOutRgba8 != nullptr)
    {
        TransferRegister.BindTicketTimelineSignal(ColorTicket, Sig);
        OptionalOutRgba8->resize(static_cast<std::size_t>(W) * H * 4u);
        (void)TransferRegister.AwaitReadbackBytes(ColorTicket, *OptionalOutRgba8);
    }
    else
    {
        (void)DeviceInterchange->AwaitTimelineTick(Sig);
    }
    DeviceInterchange->FreeCommandBuffer(Cmd);
    return true;
}

bool VulkanTexturePaintRasterizer::RenderWorkspaceThumbnailsGpu(
    const Workspaces::TexturePaintSession& Session,
    bool                                   ReadbackLayerStripCpu)
{
    if (!SynchronizeLayerStackGpu(Session) || !EnsureThumbnailTargets())
    {
        return false;
    }

    GPUPaintThumbnailConfig ThumbCfg {};
    ThumbCfg.TileAndCounts[0] = StampSheetTilePx;
    ThumbCfg.TileAndCounts[1] = static_cast<uint32_t>(CachedLayerStripOrder.size());
    ThumbCfg.TileAndCounts[2] = 16u;
    ThumbCfg.TileAndCounts[3] = UvGBuffer.ExtentPx;
    UnpackColorToFloat4(Session.Brush.StampTint, ThumbCfg.InkTintRgba);

    ComputeEncoder.ResetTransientDescriptors();
    ComputeEncoder.UploadSpanToBuffer<GPUPaintThumbnailConfig>(
        ThumbConfigBuffer, std::array<GPUPaintThumbnailConfig, 1u>{ ThumbCfg });

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    EncodeImageBarrierSimple(
        Cmd, StampSheetThumbImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_GENERAL,
        VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
        0u, VK_ACCESS_SHADER_WRITE_BIT);
    EncodeImageBarrierSimple(
        Cmd, LayerStripThumbImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_UNDEFINED, VK_IMAGE_LAYOUT_GENERAL,
        VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
        0u, VK_ACCESS_SHADER_WRITE_BIT);

    const std::array<ComputeSlotDescriptor, 6u> Slots {{
        { 0u, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, ThumbConfigBuffer.BufferHandle,      sizeof(GPUPaintThumbnailConfig), 0ull },
        { 1u, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, LayerDescriptorsBuffer.BufferHandle, VK_WHOLE_SIZE,                   0ull },
        { 2u, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, PersistentColors.ArrayView,        VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_GENERAL },
        { 3u, VK_DESCRIPTOR_TYPE_SAMPLER,        VK_NULL_HANDLE, 0ull, 0ull, VK_NULL_HANDLE,                    LinearClampSampler, VK_IMAGE_LAYOUT_UNDEFINED },
        { 4u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, StampSheetThumbImage.ViewHandle,   VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_GENERAL },
        { 5u, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,  VK_NULL_HANDLE, 0ull, 0ull, LayerStripThumbImage.ViewHandle,   VK_NULL_HANDLE,     VK_IMAGE_LAYOUT_GENERAL },
    }};

    const uint32_t SheetExtent = StampSheetTilePx * 4u;
    (void)ComputeEncoder.EncodeComputeDispatch(Cmd, StampSheetProgram, Slots, (SheetExtent + 7u) / 8u, (SheetExtent + 7u) / 8u, 1u);

    GPUPaintThumbnailConfig StripCfg = ThumbCfg;
    StripCfg.TileAndCounts[0] = LayerStripTilePx;
    DeviceBufferResource StripCfgBuf = ComputeEncoder.AllocateHostWritableBuffer(sizeof(GPUPaintThumbnailConfig), VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
    ComputeEncoder.UploadSpanToBuffer<GPUPaintThumbnailConfig>(StripCfgBuf, std::array<GPUPaintThumbnailConfig, 1u>{ StripCfg });

    auto StripSlots = Slots;
    StripSlots[0].BufferHandle = StripCfgBuf.BufferHandle;
    const uint32_t StripW = LayerStripTilePx * std::max<uint32_t>(1u, static_cast<uint32_t>(CachedLayerStripOrder.size()));
    (void)ComputeEncoder.EncodeComputeDispatch(Cmd, LayerStripProgram, StripSlots, (StripW + 7u) / 8u, (LayerStripTilePx + 7u) / 8u, 1u);

    ReadbackTicket StripTicket {};
    if (ReadbackLayerStripCpu)
    {
        TransferRegister.AdvanceRingSlot();
        StripTicket = TransferRegister.EncodeImageRegionReadback(
            Cmd, LayerStripThumbImage.ImageHandle, VK_IMAGE_LAYOUT_GENERAL,
            0, 0, LayerStripThumbImage.WidthPx, LayerStripThumbImage.HeightPx, 4u);
    }

    EncodeImageBarrierSimple(
        Cmd, StampSheetThumbImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_GENERAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
        VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
        VK_ACCESS_SHADER_WRITE_BIT, VK_ACCESS_SHADER_READ_BIT);
    EncodeImageBarrierSimple(
        Cmd, LayerStripThumbImage.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_GENERAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
        VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
        VK_ACCESS_SHADER_WRITE_BIT, VK_ACCESS_SHADER_READ_BIT);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    if (ReadbackLayerStripCpu)
    {
        TransferRegister.BindTicketTimelineSignal(StripTicket, Sig);
        CachedLayerStripBytes.resize(static_cast<std::size_t>(LayerStripThumbImage.WidthPx) * LayerStripThumbImage.HeightPx * 4u);
        (void)TransferRegister.AwaitReadbackBytes(StripTicket, CachedLayerStripBytes);
    }
    else
    {
        (void)DeviceInterchange->AwaitTimelineTick(Sig);
    }
    DeviceInterchange->FreeCommandBuffer(Cmd);
    DeviceInterchange->ReleaseBuffer(StripCfgBuf);
    return true;
}

bool VulkanTexturePaintRasterizer::ExtractLayerThumbnailRgba8(
    const Workspaces::TexturePaintSession& Session,
    uint32_t                               LayerId,
    uint32_t                               ThumbSizePx,
    std::vector<uint8_t>&                  OutRgba8)
{
    if (!RenderWorkspaceThumbnailsGpu(Session, true) || CachedLayerStripBytes.empty())
    {
        return false;
    }

    int32_t StripSlot = -1;
    for (std::size_t I = 0u; I < CachedLayerStripOrder.size(); ++I)
    {
        if (CachedLayerStripOrder[I] == LayerId)
        {
            StripSlot = static_cast<int32_t>(I);
            break;
        }
    }

    const uint32_t Dim = std::max(4u, ThumbSizePx);
    OutRgba8.assign(static_cast<std::size_t>(Dim) * Dim * 4u, 28u);
    if (StripSlot < 0)
    {
        for (std::size_t P = 0u; P < static_cast<std::size_t>(Dim) * Dim; ++P)
        {
            OutRgba8[P * 4u + 3u] = 255u;
        }
        return true;
    }

    const uint32_t StripStridePx = LayerStripThumbImage.WidthPx;
    const uint32_t BaseX         = static_cast<uint32_t>(StripSlot) * LayerStripTilePx;
    for (uint32_t Y = 0u; Y < Dim; ++Y)
    {
        const uint32_t SrcY = std::min(LayerStripTilePx - 1u, (Y * LayerStripTilePx) / Dim);
        for (uint32_t X = 0u; X < Dim; ++X)
        {
            const uint32_t SrcX = BaseX + std::min(LayerStripTilePx - 1u, (X * LayerStripTilePx) / Dim);
            const std::size_t SrcIdx = (static_cast<std::size_t>(SrcY) * StripStridePx + SrcX) * 4u;
            const std::size_t DstIdx = (static_cast<std::size_t>(Y) * Dim + X) * 4u;
            std::memcpy(&OutRgba8[DstIdx], &CachedLayerStripBytes[SrcIdx], 4u);
        }
    }
    return true;
}

bool VulkanTexturePaintRasterizer::QueryLayerStripUvRect(uint32_t LayerId, float& OutU0, float& OutU1) const noexcept
{
    if (LayerStripThumbImage.WidthPx == 0u)
    {
        return false;
    }
    for (std::size_t I = 0u; I < CachedLayerStripOrder.size(); ++I)
    {
        if (CachedLayerStripOrder[I] == LayerId)
        {
            const float InvW = 1.0f / static_cast<float>(LayerStripThumbImage.WidthPx);
            OutU0 = (static_cast<float>(I * LayerStripTilePx) + 0.5f) * InvW;
            OutU1 = (static_cast<float>((I + 1u) * LayerStripTilePx) - 0.5f) * InvW;
            return true;
        }
    }
    return false;
}

//------------------------------------------------------------------------------------------------------------------------
//                                  GPU 3D SURFACE PICKING & EYEDROPPER READBACK
//------------------------------------------------------------------------------------------------------------------------

Workspaces::PaintSurfaceHitReading VulkanTexturePaintRasterizer::PickSpatialSurfaceGpu(int32_t PixelX, int32_t PixelY)
{
    Workspaces::PaintSurfaceHitReading Out {};
    if (!Ready() || SpatialTarget.WidthPx == 0u || SpatialTarget.HeightPx == 0u ||
        PixelX < 0 || PixelY < 0 ||
        static_cast<uint32_t>(PixelX) >= SpatialTarget.WidthPx ||
        static_cast<uint32_t>(PixelY) >= SpatialTarget.HeightPx)
    {
        return Out;
    }

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    auto CopySinglePixel = [&](const DeviceImageResource& Img, uint64_t DstOffsetBytes)
    {
        EncodeImageBarrierSimple(
            Cmd, Img.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
            VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
            VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
            VK_ACCESS_SHADER_READ_BIT, VK_ACCESS_TRANSFER_READ_BIT);

        VkBufferImageCopy Region {};
        Region.bufferOffset                    = DstOffsetBytes;
        Region.imageSubresource.aspectMask     = VK_IMAGE_ASPECT_COLOR_BIT;
        Region.imageSubresource.layerCount     = 1u;
        Region.imageOffset                     = { PixelX, PixelY, 0 };
        Region.imageExtent                     = { 1u, 1u, 1u };
        vkCmdCopyImageToBuffer(Cmd, Img.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, SinglePixelPickBuffer.BufferHandle, 1u, &Region);

        EncodeImageBarrierSimple(
            Cmd, Img.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
            VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
            VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT | VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT,
            VK_ACCESS_TRANSFER_READ_BIT, VK_ACCESS_SHADER_READ_BIT);
    };

    CopySinglePixel(SpatialTarget.UvPartIslandImage, 0ull);
    CopySinglePixel(SpatialTarget.WorldPosWireImage, 16ull);
    CopySinglePixel(SpatialTarget.NormalHandImage,   32ull);
    CopySinglePixel(SpatialTarget.TangentHitImage,   48ull);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);

    const auto* RawBytes = static_cast<const uint8_t*>(SinglePixelPickBuffer.HostAddress);
    if (RawBytes == nullptr)
    {
        return Out;
    }

    float    UvPartIsland[4] {};
    float    WorldPosWire[4] {};
    uint16_t NormHandHalf[4] {};
    uint16_t TangHitHalf[4]  {};
    std::memcpy(UvPartIsland, RawBytes + 0u,  16u);
    std::memcpy(WorldPosWire, RawBytes + 16u, 16u);
    std::memcpy(NormHandHalf, RawBytes + 32u, 8u);
    std::memcpy(TangHitHalf,  RawBytes + 48u, 8u);

    if (HalfBitsToFloat(TangHitHalf[3]) <= 0.25f)
    {
        return Out;
    }

    Out.Hit           = true;
    Out.U             = std::clamp(UvPartIsland[0], 0.0f, 1.0f);
    Out.V             = std::clamp(UvPartIsland[1], 0.0f, 1.0f);
    Out.PartOrdinal   = static_cast<uint32_t>(std::max(0.0f, UvPartIsland[2]) + 0.5f);
    Out.IslandOrdinal = static_cast<uint32_t>(std::max(0.0f, UvPartIsland[3]) + 0.5f);
    Out.WorldX        = WorldPosWire[0];
    Out.WorldY        = WorldPosWire[1];
    Out.WorldZ        = WorldPosWire[2];
    Out.NormalX       = HalfBitsToFloat(NormHandHalf[0]);
    Out.NormalY       = HalfBitsToFloat(NormHandHalf[1]);
    Out.NormalZ       = HalfBitsToFloat(NormHandHalf[2]);
    Out.TangentX      = HalfBitsToFloat(TangHitHalf[0]);
    Out.TangentY      = HalfBitsToFloat(TangHitHalf[1]);
    Out.TangentZ      = HalfBitsToFloat(TangHitHalf[2]);
    return Out;
}

Workspaces::PaintSurfaceHitReading VulkanTexturePaintRasterizer::QueryUvSurfaceAttributesGpu(float U, float V)
{
    Workspaces::PaintSurfaceHitReading Out {};
    Out.U = std::clamp(U, 0.0f, 1.0f);
    Out.V = std::clamp(V, 0.0f, 1.0f);
    if (!Ready() || UvGBuffer.ExtentPx == 0u)
    {
        return Out;
    }

    const int32_t Px = std::clamp(static_cast<int32_t>(Out.U * static_cast<float>(UvGBuffer.ExtentPx)), 0, static_cast<int32_t>(UvGBuffer.ExtentPx) - 1);
    const int32_t Py = std::clamp(static_cast<int32_t>((1.0f - Out.V) * static_cast<float>(UvGBuffer.ExtentPx)), 0, static_cast<int32_t>(UvGBuffer.ExtentPx) - 1);

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    auto CopyUvPixel = [&](const DeviceImageResource& Img, uint64_t DstOffsetBytes)
    {
        EncodeImageBarrierSimple(
            Cmd, Img.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
            VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
            VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
            VK_ACCESS_SHADER_READ_BIT, VK_ACCESS_TRANSFER_READ_BIT);

        VkBufferImageCopy Region {};
        Region.bufferOffset                = DstOffsetBytes;
        Region.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
        Region.imageSubresource.layerCount = 1u;
        Region.imageOffset                 = { Px, Py, 0 };
        Region.imageExtent                 = { 1u, 1u, 1u };
        vkCmdCopyImageToBuffer(Cmd, Img.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, SinglePixelPickBuffer.BufferHandle, 1u, &Region);

        EncodeImageBarrierSimple(
            Cmd, Img.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
            VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
            VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
            VK_ACCESS_TRANSFER_READ_BIT, VK_ACCESS_SHADER_READ_BIT);
    };

    CopyUvPixel(UvGBuffer.PosMaskImage,    0ull);
    CopyUvPixel(UvGBuffer.NormPartImage,   16ull);
    CopyUvPixel(UvGBuffer.TangIslandImage, 32ull);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);

    const auto* RawBytes = static_cast<const uint8_t*>(SinglePixelPickBuffer.HostAddress);
    if (RawBytes == nullptr)
    {
        return Out;
    }

    float PosMask[4] {}, NormPart[4] {}, TangIsl[4] {};
    std::memcpy(PosMask,  RawBytes + 0u,  16u);
    std::memcpy(NormPart, RawBytes + 16u, 16u);
    std::memcpy(TangIsl,  RawBytes + 32u, 16u);

    Out.Hit           = (PosMask[3] > 0.25f);
    Out.WorldX        = PosMask[0];
    Out.WorldY        = PosMask[1];
    Out.WorldZ        = PosMask[2];
    Out.NormalX       = NormPart[0];
    Out.NormalY       = NormPart[1];
    Out.NormalZ       = NormPart[2];
    Out.PartOrdinal   = static_cast<uint32_t>(std::max(0.0f, NormPart[3]) + 0.5f);
    Out.TangentX      = TangIsl[0];
    Out.TangentY      = TangIsl[1];
    Out.TangentZ      = TangIsl[2];
    Out.IslandOrdinal = static_cast<uint32_t>(std::max(0.0f, TangIsl[3]) + 0.5f);
    return Out;
}

bool VulkanTexturePaintRasterizer::SampleCompositedSurfaceAtUvGpu(
    float      U,
    float      V,
    ColorRgba& OutAlbedo,
    float&     OutRoughness,
    float&     OutMetalness,
    float&     OutHeight)
{
    if (!Ready() || StackedColor.ImageHandle == VK_NULL_HANDLE || StackedColor.WidthPx == 0u)
    {
        return false;
    }
    const int32_t Px = std::clamp(static_cast<int32_t>(std::clamp(U, 0.0f, 1.0f) * static_cast<float>(StackedColor.WidthPx)), 0, static_cast<int32_t>(StackedColor.WidthPx) - 1);
    const int32_t Py = std::clamp(static_cast<int32_t>((1.0f - std::clamp(V, 0.0f, 1.0f)) * static_cast<float>(StackedColor.HeightPx)), 0, static_cast<int32_t>(StackedColor.HeightPx) - 1);

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    auto CopyHalfTexel = [&](const DeviceImageResource& Img, uint64_t DstOffsetBytes)
    {
        EncodeImageBarrierSimple(
            Cmd, Img.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
            VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
            VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
            VK_ACCESS_SHADER_READ_BIT, VK_ACCESS_TRANSFER_READ_BIT);

        VkBufferImageCopy Region {};
        Region.bufferOffset                = DstOffsetBytes;
        Region.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
        Region.imageSubresource.layerCount = 1u;
        Region.imageOffset                 = { Px, Py, 0 };
        Region.imageExtent                 = { 1u, 1u, 1u };
        vkCmdCopyImageToBuffer(Cmd, Img.ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, SinglePixelPickBuffer.BufferHandle, 1u, &Region);

        EncodeImageBarrierSimple(
            Cmd, Img.ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
            VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
            VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
            VK_ACCESS_TRANSFER_READ_BIT, VK_ACCESS_SHADER_READ_BIT);
    };

    CopyHalfTexel(StackedColor,    0ull);
    CopyHalfTexel(StackedPbrPackA, 16ull);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);

    const auto* RawBytes = static_cast<const uint8_t*>(SinglePixelPickBuffer.HostAddress);
    if (RawBytes == nullptr)
    {
        return false;
    }

    uint16_t ColH[4] {}, PbrH[4] {};
    std::memcpy(ColH, RawBytes + 0u,  8u);
    std::memcpy(PbrH, RawBytes + 16u, 8u);

    OutAlbedo = ColorRgba{
        static_cast<uint8_t>(std::lround(std::clamp(HalfBitsToFloat(ColH[0]), 0.0f, 1.0f) * 255.0f)),
        static_cast<uint8_t>(std::lround(std::clamp(HalfBitsToFloat(ColH[1]), 0.0f, 1.0f) * 255.0f)),
        static_cast<uint8_t>(std::lround(std::clamp(HalfBitsToFloat(ColH[2]), 0.0f, 1.0f) * 255.0f)),
        255u
    };
    OutRoughness = std::clamp(HalfBitsToFloat(PbrH[0]), 0.0f, 1.0f);
    OutMetalness = std::clamp(HalfBitsToFloat(PbrH[1]), 0.0f, 1.0f);
    OutHeight    = std::clamp(HalfBitsToFloat(PbrH[2]), 0.0f, 1.0f);
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                              GPU TEXTURE EXPORT & .TEXTURESPACE READBACK
//------------------------------------------------------------------------------------------------------------------------

bool VulkanTexturePaintRasterizer::ReadbackCompositedChannelMapRgba8(
    uint32_t              MapSelector,
    std::vector<uint8_t>& OutRgba8,
    uint32_t&             OutExtentPx)
{
    if (!Ready() || StackedColor.ImageHandle == VK_NULL_HANDLE || StackedColor.WidthPx == 0u)
    {
        return false;
    }

    const uint32_t Res = StackedColor.WidthPx;
    OutExtentPx = Res;
    const std::size_t TexelCount = static_cast<std::size_t>(Res) * Res;

    const DeviceImageResource* Target = &StackedColor;
    if (MapSelector == 2u || MapSelector == 1u) Target = &StackedPbrPackA;
    else if (MapSelector == 3u)                 Target = &StackedPbrPackB;

    const uint64_t HalfByteSize = TexelCount * 4u * sizeof(uint16_t);
    DeviceBufferResource ReadBuf = ComputeEncoder.AllocateHostWritableBuffer(HalfByteSize, VK_BUFFER_USAGE_TRANSFER_DST_BIT);
    if (ReadBuf.BufferHandle == VK_NULL_HANDLE)
    {
        return false;
    }

    VkCommandBuffer Cmd = DeviceInterchange->BeginSingleTimeCommands();
    EncodeImageBarrierSimple(
        Cmd, Target->ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,
        VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
        VK_ACCESS_SHADER_READ_BIT, VK_ACCESS_TRANSFER_READ_BIT);

    VkBufferImageCopy CopyRegion {};
    CopyRegion.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    CopyRegion.imageSubresource.layerCount = 1u;
    CopyRegion.imageExtent                 = { Res, Res, 1u };
    vkCmdCopyImageToBuffer(Cmd, Target->ImageHandle, VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, ReadBuf.BufferHandle, 1u, &CopyRegion);

    EncodeImageBarrierSimple(
        Cmd, Target->ImageHandle, VK_IMAGE_ASPECT_COLOR_BIT,
        VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL, VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL,
        VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
        VK_ACCESS_TRANSFER_READ_BIT, VK_ACCESS_SHADER_READ_BIT);

    const uint64_t Sig = DeviceInterchange->DispatchCommandBufferAsync(Cmd);
    (void)DeviceInterchange->AwaitTimelineTick(Sig);
    DeviceInterchange->FreeCommandBuffer(Cmd);

    const auto* HalfPtr = static_cast<const uint16_t*>(ReadBuf.HostAddress);
    OutRgba8.resize(TexelCount * 4u);

    if (MapSelector == 1u) // Tangent-space Normal Map derived from GPU Height + NormalStrength
    {
        for (uint32_t Y = 0u; Y < Res; ++Y)
        {
            for (uint32_t X = 0u; X < Res; ++X)
            {
                const uint32_t Xl = (X > 0u) ? (X - 1u) : X;
                const uint32_t Xr = (X + 1u < Res) ? (X + 1u) : X;
                const uint32_t Yu = (Y > 0u) ? (Y - 1u) : Y;
                const uint32_t Yd = (Y + 1u < Res) ? (Y + 1u) : Y;

                const float Hl = HalfBitsToFloat(HalfPtr[(static_cast<std::size_t>(Y) * Res + Xl) * 4u + 2u]);
                const float Hr = HalfBitsToFloat(HalfPtr[(static_cast<std::size_t>(Y) * Res + Xr) * 4u + 2u]);
                const float Hu = HalfBitsToFloat(HalfPtr[(static_cast<std::size_t>(Yu) * Res + X) * 4u + 2u]);
                const float Hd = HalfBitsToFloat(HalfPtr[(static_cast<std::size_t>(Yd) * Res + X) * 4u + 2u]);
                const float Str = std::max(0.05f, HalfBitsToFloat(HalfPtr[(static_cast<std::size_t>(Y) * Res + X) * 4u + 3u])) * 4.2f;

                float Nx = (Hl - Hr) * Str;
                float Ny = (Hu - Hd) * Str;
                float Nz = 1.0f;
                const float Len = std::max(1.0e-5f, std::sqrt(Nx * Nx + Ny * Ny + Nz * Nz));
                Nx /= Len; Ny /= Len; Nz /= Len;

                const std::size_t OutIdx = (static_cast<std::size_t>(Y) * Res + X) * 4u;
                OutRgba8[OutIdx + 0u] = static_cast<uint8_t>(std::lround((Nx * 0.5f + 0.5f) * 255.0f));
                OutRgba8[OutIdx + 1u] = static_cast<uint8_t>(std::lround((Ny * 0.5f + 0.5f) * 255.0f));
                OutRgba8[OutIdx + 2u] = static_cast<uint8_t>(std::lround((Nz * 0.5f + 0.5f) * 255.0f));
                OutRgba8[OutIdx + 3u] = 255u;
            }
        }
    }
    else
    {
        for (std::size_t I = 0u; I < TexelCount * 4u; ++I)
        {
            OutRgba8[I] = static_cast<uint8_t>(std::lround(std::clamp(HalfBitsToFloat(HalfPtr[I]), 0.0f, 1.0f) * 255.0f));
        }
    }

    DeviceInterchange->ReleaseBuffer(ReadBuf);
    return true;
}

} // namespace Frontier::GeometricRaster

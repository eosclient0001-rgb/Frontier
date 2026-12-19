/*============================================================================================================================================
                                                        PLUMEVULKANSEQUENCE.CPP
============================================================================================================================================*/
// 🧩 Vulkan 1.2 dual-rate toroidal plume sequence: slang advection, vorticity, projection, light lattice, raymarch, bilateral stack

#include "PlumeVulkanSequence.h"

#include <algorithm>
#include <cmath>
#include <cstring>

namespace Frontier::TyrePlumePrototype
{

using Frontier::GeometricRaster::ComputeDispatchEncoder;
using Frontier::GeometricRaster::ComputeSlotDescriptor;
using Frontier::GeometricRaster::DeviceBufferResource;
using Frontier::GeometricRaster::DeviceImageResource;

namespace
{

constexpr uint32_t MaximumSourceCount = 8u;

uint16_t EncodeFloat16(float Value) noexcept
{
    uint32_t Bits = 0u;
    std::memcpy(&Bits, &Value, sizeof(Bits));
    const uint32_t Sign     = (Bits >> 16u) & 0x8000u;
    const int32_t  Exponent = static_cast<int32_t>((Bits >> 23u) & 0xffu) - 112;
    const uint32_t Mantissa = Bits & 0x7fffffu;
    if (Exponent <= 0) return static_cast<uint16_t>(Sign);
    if (Exponent >= 31) return static_cast<uint16_t>(Sign | 0x7bffu);
    return static_cast<uint16_t>(Sign | (static_cast<uint32_t>(Exponent) << 10u) | (Mantissa >> 13u));
}

float DecodeFloat16(uint16_t Bits) noexcept
{
    const uint32_t Sign     = (static_cast<uint32_t>(Bits >> 15u) & 1u) << 31u;
    const uint32_t Exponent = (static_cast<uint32_t>(Bits >> 10u) & 0x1fu);
    const uint32_t Mantissa = static_cast<uint32_t>(Bits & 0x3ffu);
    uint32_t OutBits = Sign;
    if (Exponent == 0u)
    {
        OutBits |= (Mantissa == 0u) ? 0u : 0u; // subnormal flush to zero is fine for statistics
    }
    else if (Exponent == 31u)
    {
        OutBits |= (254u << 23u) | (Mantissa << 13u);
    }
    else
    {
        OutBits |= ((Exponent + 112u) << 23u) | (Mantissa << 13u);
    }
    float Result = 0.0f;
    std::memcpy(&Result, &OutBits, sizeof(Result));
    return Result;
}

ComputeSlotDescriptor UniformSlot(const DeviceBufferResource& Buffer, uint64_t ByteRange) noexcept
{
    return { 0u, VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, Buffer.BufferHandle, ByteRange };
}

ComputeSlotDescriptor SampledSlot(uint32_t SlotIndex, const DeviceImageResource& Image) noexcept
{
    return { SlotIndex, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_NULL_HANDLE, 0ull, 0ull, Image.ViewHandle, VK_NULL_HANDLE, VK_IMAGE_LAYOUT_GENERAL };
}

ComputeSlotDescriptor StorageImageSlot(uint32_t SlotIndex, const DeviceImageResource& Image) noexcept
{
    return { SlotIndex, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE, VK_NULL_HANDLE, 0ull, 0ull, Image.ViewHandle, VK_NULL_HANDLE, VK_IMAGE_LAYOUT_GENERAL };
}

ComputeSlotDescriptor StorageBufferSlot(uint32_t SlotIndex, const DeviceBufferResource& Buffer) noexcept
{
    return { SlotIndex, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, Buffer.BufferHandle, VK_WHOLE_SIZE };
}

uint32_t GroupCount(uint32_t CellCount, uint32_t ThreadCount) noexcept
{
    return (CellCount + ThreadCount - 1u) / ThreadCount;
}

} // namespace

PlumeVulkanSequence::~PlumeVulkanSequence()
{
    Finalize();
}

bool PlumeVulkanSequence::Initialize(Frontier::GeometricRaster::VulkanInterchange& Interchange,
                                     const std::filesystem::path&              ShaderDirectory,
                                     const PlumeWindowSpecification&           Specification,
                                     float                                     GroundHeightZMeters)
{
    InterchangeHandle   = &Interchange;
    SpecificationLedger = Specification;
    WindowTracker.Configure(Specification, GroundHeightZMeters);
    WindowTracker.Reset({ 0.0f, 0.0f, GroundHeightZMeters + 0.5f });

    if (!Encoder.InitializeEncoder(&Interchange, 256u))
    {
        return false;
    }

    const std::array<VkDescriptorType, 7> AdvectSlots {
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE };
    const std::array<VkDescriptorType, 4> ProjectionSlots {
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE };
    const std::array<VkDescriptorType, 4> LightSlots {
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER };
    const std::array<VkDescriptorType, 10> MarchSlots {
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE };
    const std::array<VkDescriptorType, 14> StackSlots {
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_BUFFER, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE };

    ProgramAdvectVelocity = Encoder.RegisterProgram(ShaderDirectory / "PlumeAdvectVelocity.comp.spv", AdvectSlots, "AdvectVelocityEntry");
    ProgramAdvectThermo   = Encoder.RegisterProgram(ShaderDirectory / "PlumeAdvectThermo.comp.spv", AdvectSlots, "AdvectThermoEntry");
    ProgramCurl           = Encoder.RegisterProgram(ShaderDirectory / "PlumeCurl.comp.spv", ProjectionSlots, "ComputeCurlEntry");
    ProgramVorticity      = Encoder.RegisterProgram(ShaderDirectory / "PlumeVorticity.comp.spv", ProjectionSlots, "ApplyVorticityEntry");
    ProgramDivergence     = Encoder.RegisterProgram(ShaderDirectory / "PlumeDivergence.comp.spv", ProjectionSlots, "ComputeDivergenceEntry");
    ProgramJacobi         = Encoder.RegisterProgram(ShaderDirectory / "PlumePressure.comp.spv", ProjectionSlots, "JacobiPressureEntry");
    ProgramProject        = Encoder.RegisterProgram(ShaderDirectory / "PlumeProject.comp.spv", ProjectionSlots, "ProjectVelocityEntry");
    const std::array<VkDescriptorType, 9> MacCormackSlots {
        VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER, VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE,
        VK_DESCRIPTOR_TYPE_STORAGE_IMAGE,
        VK_DESCRIPTOR_TYPE_SAMPLED_IMAGE, VK_DESCRIPTOR_TYPE_STORAGE_IMAGE };
    ProgramMacCormackForward = Encoder.RegisterProgram(ShaderDirectory / "PlumeMacCormackForward.comp.spv", MacCormackSlots, "MacCormackForwardEntry");
    ProgramMacCormackReverse = Encoder.RegisterProgram(ShaderDirectory / "PlumeMacCormackReverse.comp.spv", MacCormackSlots, "MacCormackReverseEntry");
    ProgramMacCormackCompose = Encoder.RegisterProgram(ShaderDirectory / "PlumeMacCormackCompose.comp.spv", MacCormackSlots, "MacCormackComposeEntry");
    ProgramLight          = Encoder.RegisterProgram(ShaderDirectory / "PlumeLightVolume.comp.spv", LightSlots, "ResolveLightVolumeEntry");
    ProgramMarch          = Encoder.RegisterProgram(ShaderDirectory / "PlumeMarchHalf.comp.spv", MarchSlots, "MarchPlumeHalfResolutionEntry");
    ProgramStack          = Encoder.RegisterProgram(ShaderDirectory / "PlumeStack.comp.spv", StackSlots, "StackPlumeFullResolutionEntry");

    if (ProgramAdvectVelocity == UINT32_MAX || ProgramAdvectThermo == UINT32_MAX ||
        ProgramMacCormackForward == UINT32_MAX || ProgramMacCormackReverse == UINT32_MAX || ProgramMacCormackCompose == UINT32_MAX || ProgramCurl == UINT32_MAX ||
        ProgramVorticity == UINT32_MAX || ProgramDivergence == UINT32_MAX || ProgramJacobi == UINT32_MAX ||
        ProgramProject == UINT32_MAX || ProgramLight == UINT32_MAX || ProgramMarch == UINT32_MAX || ProgramStack == UINT32_MAX)
    {
        return false;
    }

    const VkImageUsageFlags VolumeUsage = VK_IMAGE_USAGE_STORAGE_BIT | VK_IMAGE_USAGE_SAMPLED_BIT |
                                          VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT;
    const uint32_t FineX   = static_cast<uint32_t>(Specification.FineExtentCells.X);
    const uint32_t FineY   = static_cast<uint32_t>(Specification.FineExtentCells.Y);
    const uint32_t FineZ   = static_cast<uint32_t>(Specification.FineExtentCells.Z);
    const uint32_t CoarseX = static_cast<uint32_t>(Specification.CoarseExtentCells.X);
    const uint32_t CoarseY = static_cast<uint32_t>(Specification.CoarseExtentCells.Y);
    const uint32_t CoarseZ = static_cast<uint32_t>(Specification.CoarseExtentCells.Z);

    for (uint32_t Index = 0u; Index < 2u; ++Index)
    {
        ThermoImages[Index]   = Interchange.AllocateImage3D(FineX, FineY, FineZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);
        VelocityImages[Index] = Interchange.AllocateImage3D(CoarseX, CoarseY, CoarseZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);
        PressureImages[Index] = Interchange.AllocateImage3D(CoarseX, CoarseY, CoarseZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    }
    ScratchImages[0] = Interchange.AllocateImage3D(FineX, FineY, FineZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    ScratchImages[1] = Interchange.AllocateImage3D(FineX, FineY, FineZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    AgeImages[0] = Interchange.AllocateImage3D(FineX, FineY, FineZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    AgeImages[1] = Interchange.AllocateImage3D(FineX, FineY, FineZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    CurlImage       = Interchange.AllocateImage3D(CoarseX, CoarseY, CoarseZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    DivergenceImage = Interchange.AllocateImage3D(CoarseX, CoarseY, CoarseZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);
    LightImage      = Interchange.AllocateImage3D(CoarseX, CoarseY, CoarseZ, VK_FORMAT_R16G16B16A16_SFLOAT, VolumeUsage, VK_IMAGE_ASPECT_COLOR_BIT);

    std::array<DeviceImageResource*, 13> VolumeImages {
        &ThermoImages[0], &ThermoImages[1], &ScratchImages[0], &ScratchImages[1], &AgeImages[0], &AgeImages[1],
        &VelocityImages[0], &VelocityImages[1],
        &PressureImages[0], &PressureImages[1], &CurlImage, &DivergenceImage, &LightImage };
    for (const DeviceImageResource* Image : VolumeImages)
    {
        if (Image->ImageHandle == VK_NULL_HANDLE) return false;
    }

    UniformAdvectBuffer     = Encoder.AllocateHostWritableBuffer(512ull, VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
    UniformProjectionBuffer = Encoder.AllocateHostWritableBuffer(256ull, VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
    UniformOpticsBuffer     = Encoder.AllocateHostWritableBuffer(512ull, VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
    SourceBuffer            = Encoder.AllocateHostWritableBuffer(static_cast<uint64_t>(MaximumSourceCount) * sizeof(PlumeSourceEntryBlock), VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    OccupiedExtentBuffer    = Encoder.AllocateHostWritableBuffer(32ull, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    ScenePositionBuffer     = Encoder.AllocateHostWritableBuffer(16ull, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    SceneNormalBuffer       = Encoder.AllocateHostWritableBuffer(16ull, VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
    if (UniformAdvectBuffer.BufferHandle == VK_NULL_HANDLE || SourceBuffer.BufferHandle == VK_NULL_HANDLE ||
        OccupiedExtentBuffer.BufferHandle == VK_NULL_HANDLE)
    {
        return false;
    }

    // 📝 Occupied extent sentinel: minima start huge, maxima start tiny, count starts at zero.
    if (OccupiedExtentBuffer.HostAddress != nullptr)
    {
        auto* Occupied = static_cast<int32_t*>(OccupiedExtentBuffer.HostAddress);
        Occupied[0] = 1 << 29; Occupied[1] = 1 << 29; Occupied[2] = 1 << 29; Occupied[3] = 0;
        Occupied[4] = -(1 << 29); Occupied[5] = -(1 << 29); Occupied[6] = -(1 << 29); Occupied[7] = 0;
    }

    // One-shot transition plus zero clear for every volume image.
    if (VkCommandBuffer InitCommand = Interchange.BeginSingleTimeCommands(); InitCommand != VK_NULL_HANDLE)
    {
        VkImageSubresourceRange Range {};
        Range.aspectMask     = VK_IMAGE_ASPECT_COLOR_BIT;
        Range.baseMipLevel   = 0u;
        Range.levelCount     = 1u;
        Range.baseArrayLayer = 0u;
        Range.layerCount     = 1u;

        std::array<VkImageMemoryBarrier, 13> Barriers {};
        for (std::size_t Index = 0u; Index < VolumeImages.size(); ++Index)
        {
            Barriers[Index].sType               = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
            Barriers[Index].srcAccessMask       = 0u;
            Barriers[Index].dstAccessMask       = VK_ACCESS_TRANSFER_WRITE_BIT;
            Barriers[Index].oldLayout           = VK_IMAGE_LAYOUT_UNDEFINED;
            Barriers[Index].newLayout           = VK_IMAGE_LAYOUT_GENERAL;
            Barriers[Index].srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
            Barriers[Index].dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
            Barriers[Index].image               = VolumeImages[Index]->ImageHandle;
            Barriers[Index].subresourceRange    = Range;
        }
        vkCmdPipelineBarrier(InitCommand, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
                             0u, 0u, nullptr, 0u, nullptr, static_cast<uint32_t>(Barriers.size()), Barriers.data());
        const VkClearColorValue ZeroClear {};
        for (const DeviceImageResource* Image : VolumeImages)
        {
            vkCmdClearColorImage(InitCommand, Image->ImageHandle, VK_IMAGE_LAYOUT_GENERAL, &ZeroClear, 1u, &Range);
        }
        const uint64_t Signal = Interchange.DispatchCommandBufferAsync(InitCommand);
        if (!Interchange.AwaitTimelineTick(Signal, 10000000000ull)) return false;
    }

    ResidentVramBytes = EvaluateFixedVramLedger(Specification).TotalBytes;
    return true;
}

void PlumeVulkanSequence::Finalize() noexcept
{
    if (InterchangeHandle == nullptr) return;
    InterchangeHandle->WaitQueueIdleSafe();
    for (uint32_t Index = 0u; Index < 2u; ++Index)
    {
        InterchangeHandle->ReleaseImage2D(ThermoImages[Index]);
        InterchangeHandle->ReleaseImage2D(VelocityImages[Index]);
        InterchangeHandle->ReleaseImage2D(PressureImages[Index]);
    }
    InterchangeHandle->ReleaseImage2D(ScratchImages[0]);
    InterchangeHandle->ReleaseImage2D(ScratchImages[1]);
    InterchangeHandle->ReleaseImage2D(AgeImages[0]);
    InterchangeHandle->ReleaseImage2D(AgeImages[1]);
    InterchangeHandle->ReleaseImage2D(CurlImage);
    InterchangeHandle->ReleaseImage2D(DivergenceImage);
    InterchangeHandle->ReleaseImage2D(LightImage);
    InterchangeHandle->ReleaseImage2D(HalfPlumeImage);
    InterchangeHandle->ReleaseImage2D(HalfDepthImage);
    InterchangeHandle->ReleaseImage2D(SceneColourImage);
    InterchangeHandle->ReleaseImage2D(ScenePositionImage);
    InterchangeHandle->ReleaseImage2D(StackedColourImage);
    InterchangeHandle->ReleaseBuffer(UniformAdvectBuffer);
    InterchangeHandle->ReleaseBuffer(UniformProjectionBuffer);
    InterchangeHandle->ReleaseBuffer(UniformOpticsBuffer);
    InterchangeHandle->ReleaseBuffer(SourceBuffer);
    InterchangeHandle->ReleaseBuffer(OccupiedExtentBuffer);
    InterchangeHandle->ReleaseBuffer(ScenePositionBuffer);
    InterchangeHandle->ReleaseBuffer(SceneNormalBuffer);
    Encoder.TeardownEncoder();
    InterchangeHandle = nullptr;
}

void PlumeVulkanSequence::UploadUniformBlock(const PlumeWindowUniformBlock& WindowBlock, float DeltaTimeSeconds, uint32_t SourceCount, float FloorEnabled)
{
    (void)FloorEnabled;
    struct AdvectUniformBlock
    {
        PlumeWindowUniformBlock Window;
        PlumeInt4 RetireMinFine;
        PlumeInt4 RetireMinCoarse;
        PlumeInt4 WindowInitialized;
    };
    static_assert(sizeof(PlumeWindowUniformBlock) == 256u, "PlumeWindowUniformBlock must stay 16 rows of 16 B");
    static_assert(sizeof(AdvectUniformBlock) == 304u, "AdvectUniformBlock layout drift");

    AdvectUniformBlock AdvectBlock {};
    AdvectBlock.Window            = WindowBlock;
    AdvectBlock.Window.VelocityAnchor.W = static_cast<int32_t>(SourceCount);
    // 🔴 Retirement anchors are the PREVIOUS window origins: any cell inside the new window but outside the
    //    previous window reads exact zero in the advection shaders, so wrapped toroidal slots never resurrect old smoke.
    AdvectBlock.RetireMinFine     = WindowTracker.QueryPreviousFineAnchor();
    AdvectBlock.RetireMinCoarse   = WindowTracker.QueryPreviousCoarseAnchor();
    AdvectBlock.RetireMinFine.W   = 0;
    AdvectBlock.RetireMinCoarse.W = 0;
    AdvectBlock.WindowInitialized = { HistoryValid ? 1 : 0, 0, 0, 0 };
    if (UniformAdvectBuffer.HostAddress != nullptr)
    {
        std::memcpy(UniformAdvectBuffer.HostAddress, &AdvectBlock, sizeof(AdvectBlock));
    }
    if (UniformProjectionBuffer.HostAddress != nullptr)
    {
        std::memcpy(UniformProjectionBuffer.HostAddress, &WindowBlock, sizeof(WindowBlock));
    }
    (void)DeltaTimeSeconds;
}

bool PlumeVulkanSequence::Advance(float DeltaTimeSeconds, std::span<const PlumeSourceEntryBlock> Sources,
                                  const PlumeChassisReading& Chassis, PlumeFloat3 FocusWorldPosition, float FloorEnabled)
{
    if (InterchangeHandle == nullptr) return false;
    const float DeltaTime = std::clamp(DeltaTimeSeconds, 1.0e-4f, 1.0f / 30.0f);
    SimulationTimeSeconds += DeltaTime;

    WindowTracker.Advance(FocusWorldPosition);
    PlumeWindowUniformBlock WindowBlock = WindowTracker.ConstructUniformBlock(FloorEnabled);
    WindowBlock.StepPhysics         = { DeltaTime, 2.1f, 0.02f, 7.0f };
    WindowBlock.DissipationCooling  = { std::exp(-0.09f * DeltaTime), std::exp(-0.055f * DeltaTime), std::exp(-0.05f * DeltaTime), 0.35f };
    WindowBlock.CombustionSubgrid   = { 1.4f, 260.0f, 1.35f, WindowTracker.QueryGroundHeightZ() };
    WindowBlock.SpongeConfiguration = { SpecificationLedger.SpongeWidthMeters, 1.6f, SpecificationLedger.EdgeFadeMeters, 5.0f };
    WindowBlock.ChassisCentreWake   = { Chassis.Centre.X, Chassis.Centre.Y, Chassis.Centre.Z, Chassis.WakeCoupling };
    WindowBlock.ChassisAxisX        = { Chassis.AxisX.X, Chassis.AxisX.Y, Chassis.AxisX.Z, Chassis.HalfExtents.X };
    WindowBlock.ChassisAxisY        = { Chassis.AxisY.X, Chassis.AxisY.Y, Chassis.AxisY.Z, Chassis.HalfExtents.Y };
    WindowBlock.ChassisAxisZ        = { Chassis.AxisZ.X, Chassis.AxisZ.Y, Chassis.AxisZ.Z, Chassis.HalfExtents.Z };
    WindowBlock.ChassisLinearVel    = { Chassis.LinearVelocity.X, Chassis.LinearVelocity.Y, Chassis.LinearVelocity.Z, Chassis.ColliderEnabled ? 1.0f : 0.0f };
    WindowBlock.ChassisAngularVel   = { Chassis.AngularVelocity.X, Chassis.AngularVelocity.Y, Chassis.AngularVelocity.Z, static_cast<float>(SimulationTimeSeconds) };

    const uint32_t SourceCount = static_cast<uint32_t>(std::min<std::size_t>(Sources.size(), MaximumSourceCount));
    if (SourceBuffer.HostAddress != nullptr && SourceCount > 0u)
    {
        std::memcpy(SourceBuffer.HostAddress, Sources.data(), static_cast<std::size_t>(SourceCount) * sizeof(PlumeSourceEntryBlock));
    }
    UploadUniformBlock(WindowBlock, DeltaTime, SourceCount, FloorEnabled);

    VkCommandBuffer CommandBuffer = InterchangeHandle->BeginSingleTimeCommands();
    if (CommandBuffer == VK_NULL_HANDLE) return false;
    if (!EncodeFluidTick(CommandBuffer, DeltaTime, FloorEnabled))
    {
        InterchangeHandle->FreeCommandBuffer(CommandBuffer);
        return false;
    }
    const uint64_t Signal = InterchangeHandle->DispatchCommandBufferAsync(CommandBuffer);
    const bool Completed = InterchangeHandle->AwaitTimelineTick(Signal, 10000000000ull);
    HistoryValid = true;
    return Completed;
}

bool PlumeVulkanSequence::EncodeFluidTick(VkCommandBuffer CommandBuffer, float DeltaTimeSeconds, float FloorEnabled)
{
    (void)DeltaTimeSeconds;
    (void)FloorEnabled;
    const uint32_t FineX   = static_cast<uint32_t>(SpecificationLedger.FineExtentCells.X);
    const uint32_t FineY   = static_cast<uint32_t>(SpecificationLedger.FineExtentCells.Y);
    const uint32_t FineZ   = static_cast<uint32_t>(SpecificationLedger.FineExtentCells.Z);
    const uint32_t CoarseX = static_cast<uint32_t>(SpecificationLedger.CoarseExtentCells.X);
    const uint32_t CoarseY = static_cast<uint32_t>(SpecificationLedger.CoarseExtentCells.Y);
    const uint32_t CoarseZ = static_cast<uint32_t>(SpecificationLedger.CoarseExtentCells.Z);

    const uint32_t ThermoSource   = ThermoIndex;
    const uint32_t ThermoTarget   = 1u - ThermoIndex;
    const uint32_t VelocitySource = VelocityIndex;
    const uint32_t VelocityTarget = 1u - VelocityIndex;
    const uint32_t PressureSource = PressureIndex;
    const uint32_t PressureTarget = 1u - PressureIndex;

    // ① MacCormack thermo advection: forward semi-Lagrangian, reverse error estimate, limited correction
    {
        const std::array<ComputeSlotDescriptor, 9> ForwardSlots {
            UniformSlot(UniformAdvectBuffer, 304ull),
            StorageBufferSlot(1u, SourceBuffer),
            SampledSlot(2u, ThermoImages[ThermoSource]),
            SampledSlot(3u, VelocityImages[VelocitySource]),
            SampledSlot(4u, ScratchImages[1]),
            SampledSlot(5u, ScratchImages[0]),
            StorageImageSlot(6u, ScratchImages[0]),
            SampledSlot(7u, AgeImages[ThermoSource]),
            StorageImageSlot(8u, AgeImages[ThermoTarget]) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramMacCormackForward, ForwardSlots,
                                           GroupCount(FineX, 8u), GroupCount(FineY, 8u), GroupCount(FineZ, 4u))) return false;

        const std::array<ComputeSlotDescriptor, 9> ReverseSlots {
            UniformSlot(UniformAdvectBuffer, 304ull),
            StorageBufferSlot(1u, SourceBuffer),
            SampledSlot(2u, ThermoImages[ThermoSource]),
            SampledSlot(3u, VelocityImages[VelocitySource]),
            SampledSlot(4u, ScratchImages[0]),
            SampledSlot(5u, ScratchImages[1]),
            StorageImageSlot(6u, ScratchImages[1]),
            SampledSlot(7u, AgeImages[ThermoSource]),
            StorageImageSlot(8u, AgeImages[ThermoTarget]) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramMacCormackReverse, ReverseSlots,
                                           GroupCount(FineX, 8u), GroupCount(FineY, 8u), GroupCount(FineZ, 4u))) return false;

        const std::array<ComputeSlotDescriptor, 9> ComposeSlots {
            UniformSlot(UniformAdvectBuffer, 304ull),
            StorageBufferSlot(1u, SourceBuffer),
            SampledSlot(2u, ThermoImages[ThermoSource]),
            SampledSlot(3u, VelocityImages[VelocitySource]),
            SampledSlot(4u, ScratchImages[0]),
            SampledSlot(5u, ScratchImages[1]),
            StorageImageSlot(6u, ThermoImages[ThermoTarget]),
            SampledSlot(7u, AgeImages[ThermoSource]),
            StorageImageSlot(8u, AgeImages[ThermoTarget]) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramMacCormackCompose, ComposeSlots,
                                           GroupCount(FineX, 8u), GroupCount(FineY, 8u), GroupCount(FineZ, 4u))) return false;
    }
    // ② Coarse velocity advection plus pressure retirement into the next pressure lattice
    {
        const std::array<ComputeSlotDescriptor, 7> Slots {
            UniformSlot(UniformAdvectBuffer, 304ull),
            StorageBufferSlot(1u, SourceBuffer),
            SampledSlot(2u, ThermoImages[ThermoTarget]),
            SampledSlot(3u, VelocityImages[VelocitySource]),
            SampledSlot(4u, PressureImages[PressureSource]),
            StorageImageSlot(5u, VelocityImages[VelocityTarget]),
            StorageImageSlot(6u, PressureImages[PressureTarget]) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramAdvectVelocity, Slots,
                                           GroupCount(CoarseX, 4u), GroupCount(CoarseY, 4u), GroupCount(CoarseZ, 4u))) return false;
    }
    VelocityIndex = VelocityTarget;
    PressureIndex = PressureTarget;
    ThermoIndex   = ThermoTarget;

    // ③ Vorticity: curl, confinement, divergence, Jacobi pressure sweeps, projection
    {
        const std::array<ComputeSlotDescriptor, 4> CurlSlots {
            UniformSlot(UniformProjectionBuffer, 256ull),
            SampledSlot(1u, VelocityImages[VelocityIndex]),
            SampledSlot(2u, ThermoImages[ThermoIndex]),
            StorageImageSlot(3u, CurlImage) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramCurl, CurlSlots,
                                           GroupCount(CoarseX, 4u), GroupCount(CoarseY, 4u), GroupCount(CoarseZ, 4u))) return false;

        const uint32_t VorticityTarget = 1u - VelocityIndex;
        const std::array<ComputeSlotDescriptor, 4> VorticitySlots {
            UniformSlot(UniformProjectionBuffer, 256ull),
            SampledSlot(1u, VelocityImages[VelocityIndex]),
            SampledSlot(2u, CurlImage),
            StorageImageSlot(3u, VelocityImages[VorticityTarget]) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramVorticity, VorticitySlots,
                                           GroupCount(CoarseX, 4u), GroupCount(CoarseY, 4u), GroupCount(CoarseZ, 4u))) return false;
        VelocityIndex = VorticityTarget;

        const std::array<ComputeSlotDescriptor, 4> DivergenceSlots {
            UniformSlot(UniformProjectionBuffer, 256ull),
            SampledSlot(1u, VelocityImages[VelocityIndex]),
            SampledSlot(2u, CurlImage),
            StorageImageSlot(3u, DivergenceImage) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramDivergence, DivergenceSlots,
                                           GroupCount(CoarseX, 4u), GroupCount(CoarseY, 4u), GroupCount(CoarseZ, 4u))) return false;

        for (uint32_t Sweep = 0u; Sweep < 10u; ++Sweep)
        {
            const uint32_t JacobiTarget = 1u - PressureIndex;
            const std::array<ComputeSlotDescriptor, 4> JacobiSlots {
                UniformSlot(UniformProjectionBuffer, 256ull),
                SampledSlot(1u, PressureImages[PressureIndex]),
                SampledSlot(2u, DivergenceImage),
                StorageImageSlot(3u, PressureImages[JacobiTarget]) };
            if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramJacobi, JacobiSlots,
                                               GroupCount(CoarseX, 4u), GroupCount(CoarseY, 4u), GroupCount(CoarseZ, 4u))) return false;
            PressureIndex = JacobiTarget;
        }

        const uint32_t ProjectedTarget = 1u - VelocityIndex;
        const std::array<ComputeSlotDescriptor, 4> ProjectSlots {
            UniformSlot(UniformProjectionBuffer, 256ull),
            SampledSlot(1u, PressureImages[PressureIndex]),
            SampledSlot(2u, VelocityImages[VelocityIndex]),
            StorageImageSlot(3u, VelocityImages[ProjectedTarget]) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramProject, ProjectSlots,
                                           GroupCount(CoarseX, 4u), GroupCount(CoarseY, 4u), GroupCount(CoarseZ, 4u))) return false;
        VelocityIndex = ProjectedTarget;
    }
    return true;
}

int32_t PlumeVulkanSequence::QueryOccupiedCellCount() const noexcept
{
    if (OccupiedExtentBuffer.HostAddress == nullptr) return 0;
    return static_cast<const int32_t*>(OccupiedExtentBuffer.HostAddress)[3];
}

bool PlumeVulkanSequence::RenderExhibit(const PlumeCameraReading& Camera, uint32_t ViewportWidthPx, uint32_t ViewportHeightPx,
                                        std::span<const float> SceneColourRgba, std::span<const float> ScenePositionRgba,
                                        std::vector<uint8_t>& OutRgba8)
{
    if (InterchangeHandle == nullptr) return false;
    const uint32_t PixelCount = ViewportWidthPx * ViewportHeightPx;
    if (SceneColourRgba.size() < static_cast<std::size_t>(PixelCount) * 4u ||
        ScenePositionRgba.size() < static_cast<std::size_t>(PixelCount) * 4u) return false;

    const VkImageUsageFlags SceneUsage = VK_IMAGE_USAGE_STORAGE_BIT | VK_IMAGE_USAGE_SAMPLED_BIT |
                                         VK_IMAGE_USAGE_TRANSFER_DST_BIT | VK_IMAGE_USAGE_TRANSFER_SRC_BIT;
    if (ExhibitWidthPx != ViewportWidthPx || ExhibitHeightPx != ViewportHeightPx)
    {
        InterchangeHandle->ReleaseImage2D(HalfPlumeImage);
        InterchangeHandle->ReleaseImage2D(HalfDepthImage);
        InterchangeHandle->ReleaseImage2D(SceneColourImage);
        InterchangeHandle->ReleaseImage2D(ScenePositionImage);
        InterchangeHandle->ReleaseImage2D(StackedColourImage);
        const uint32_t HalfWidth  = (ViewportWidthPx + 1u) / 2u;
        const uint32_t HalfHeight = (ViewportHeightPx + 1u) / 2u;
        HalfPlumeImage     = InterchangeHandle->AllocateImage2D(HalfWidth, HalfHeight, VK_FORMAT_R16G16B16A16_SFLOAT, SceneUsage, VK_IMAGE_ASPECT_COLOR_BIT);
        HalfDepthImage     = InterchangeHandle->AllocateImage2D(HalfWidth, HalfHeight, VK_FORMAT_R32_SFLOAT, SceneUsage, VK_IMAGE_ASPECT_COLOR_BIT);
        SceneColourImage   = InterchangeHandle->AllocateImage2D(ViewportWidthPx, ViewportHeightPx, VK_FORMAT_R16G16B16A16_SFLOAT, SceneUsage, VK_IMAGE_ASPECT_COLOR_BIT);
        ScenePositionImage = InterchangeHandle->AllocateImage2D(ViewportWidthPx, ViewportHeightPx, VK_FORMAT_R32G32B32A32_SFLOAT, SceneUsage, VK_IMAGE_ASPECT_COLOR_BIT);
        StackedColourImage = InterchangeHandle->AllocateImage2D(ViewportWidthPx, ViewportHeightPx, VK_FORMAT_R16G16B16A16_SFLOAT, SceneUsage, VK_IMAGE_ASPECT_COLOR_BIT);
        ExhibitWidthPx  = ViewportWidthPx;
        ExhibitHeightPx = ViewportHeightPx;
        if (HalfPlumeImage.ImageHandle == VK_NULL_HANDLE || SceneColourImage.ImageHandle == VK_NULL_HANDLE ||
            StackedColourImage.ImageHandle == VK_NULL_HANDLE) return false;

        VkCommandBuffer InitCommand = InterchangeHandle->BeginSingleTimeCommands();
        if (InitCommand == VK_NULL_HANDLE) return false;
        VkImageSubresourceRange Range {};
        Range.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT; Range.baseMipLevel = 0u; Range.levelCount = 1u;
        Range.baseArrayLayer = 0u; Range.layerCount = 1u;
        const std::array<VkImage, 5> Images { HalfPlumeImage.ImageHandle, HalfDepthImage.ImageHandle, SceneColourImage.ImageHandle,
                                             ScenePositionImage.ImageHandle, StackedColourImage.ImageHandle };
        std::array<VkImageMemoryBarrier, 5> Barriers {};
        for (std::size_t Index = 0u; Index < Images.size(); ++Index)
        {
            Barriers[Index].sType = VK_STRUCTURE_TYPE_IMAGE_MEMORY_BARRIER;
            Barriers[Index].dstAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
            Barriers[Index].oldLayout = VK_IMAGE_LAYOUT_UNDEFINED;
            Barriers[Index].newLayout = VK_IMAGE_LAYOUT_GENERAL;
            Barriers[Index].srcQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
            Barriers[Index].dstQueueFamilyIndex = VK_QUEUE_FAMILY_IGNORED;
            Barriers[Index].image = Images[Index];
            Barriers[Index].subresourceRange = Range;
        }
        vkCmdPipelineBarrier(InitCommand, VK_PIPELINE_STAGE_TOP_OF_PIPE_BIT, VK_PIPELINE_STAGE_TRANSFER_BIT,
                             0u, 0u, nullptr, 0u, nullptr, static_cast<uint32_t>(Barriers.size()), Barriers.data());
        const uint64_t Signal = InterchangeHandle->DispatchCommandBufferAsync(InitCommand);
        if (!InterchangeHandle->AwaitTimelineTick(Signal, 10000000000ull)) return false;
    }

    // 📝 Upload the analytic exhibit scene through host staging buffers (colour converts to RGBA16F texels).
    DeviceBufferResource ColourStaging   = Encoder.AllocateUploadStagingBuffer(static_cast<uint64_t>(PixelCount) * 8ull);
    DeviceBufferResource PositionStaging = Encoder.AllocateUploadStagingBuffer(static_cast<uint64_t>(PixelCount) * 16ull);
    if (ColourStaging.BufferHandle == VK_NULL_HANDLE || PositionStaging.BufferHandle == VK_NULL_HANDLE) return false;
    {
        auto* ColourTexels = static_cast<uint16_t*>(ColourStaging.HostAddress);
        for (uint32_t Index = 0u; Index < PixelCount * 4u; ++Index)
        {
            ColourTexels[Index] = EncodeFloat16(SceneColourRgba[Index]);
        }
    }
    std::memcpy(PositionStaging.HostAddress, ScenePositionRgba.data(), static_cast<std::size_t>(PixelCount) * 16ull);

    // 📝 Optics uniform: window block plus camera, sun, particulate optics, controlled fire exposure.
    struct OpticsUniformBlock
    {
        PlumeWindowUniformBlock Window;
        PlumeFloat4 CamOriginFovTan;
        PlumeFloat4 CamRightAspect;
        PlumeFloat4 CamUpNear;
        PlumeFloat4 CamForwardFar;
    };
    struct OpticsTailBlock
    {
        uint32_t ViewportX, ViewportY, TickIndex, DepthMode;
        PlumeFloat4 SunDirIntensity;
        PlumeFloat4 SunColorAnisotropy;
        PlumeFloat4 RubberSootOptics;
        PlumeFloat4 AmbientGroundTime;
        PlumeFloat4 FireExposure;
    };
    static_assert(sizeof(OpticsUniformBlock) == 320u, "Optics head layout drift");
    static_assert(sizeof(OpticsTailBlock) == 96u, "Optics tail layout drift");

    PlumeWindowUniformBlock WindowBlock = WindowTracker.ConstructUniformBlock(1.0f);
    WindowBlock.StepPhysics         = { 1.0f / 60.0f, 1.2f, 0.02f, 5.5f };
    WindowBlock.DissipationCooling  = { 1.0f, 1.0f, 1.0f, 0.35f };
    WindowBlock.CombustionSubgrid   = { 1.4f, 260.0f, 1.35f, WindowTracker.QueryGroundHeightZ() };
    WindowBlock.SpongeConfiguration = { SpecificationLedger.SpongeWidthMeters, 1.6f, SpecificationLedger.EdgeFadeMeters, 5.0f };

    OpticsUniformBlock OpticsHead {};
    OpticsHead.Window          = WindowBlock;
    OpticsHead.CamOriginFovTan = { Camera.Origin.X, Camera.Origin.Y, Camera.Origin.Z, Camera.TanHalfFovY };
    OpticsHead.CamRightAspect  = { Camera.Right.X, Camera.Right.Y, Camera.Right.Z, Camera.Aspect };
    OpticsHead.CamUpNear       = { Camera.Up.X, Camera.Up.Y, Camera.Up.Z, Camera.NearMeters };
    OpticsHead.CamForwardFar   = { Camera.Forward.X, Camera.Forward.Y, Camera.Forward.Z, Camera.FarMeters };
    OpticsTailBlock OpticsTail {};
    OpticsTail.ViewportX = ViewportWidthPx; OpticsTail.ViewportY = ViewportHeightPx;
    OpticsTail.TickIndex = 0u; OpticsTail.DepthMode = 1u; // G-buffer image mode (QueryPrimaryGBufPosMatView equivalent)
    OpticsTail.SunDirIntensity    = { -0.35f, -0.45f, 0.82f, 3.4f };
    OpticsTail.SunColorAnisotropy = { 1.0f, 0.96f, 0.90f, 0.55f };
    OpticsTail.RubberSootOptics   = { 3.1f, 5.5f, 0.88f, 0.05f };
    OpticsTail.AmbientGroundTime  = { 0.20f, 0.24f, 0.32f, 1.0f };
    OpticsTail.FireExposure       = { 7.5f, 1.4f, 1.0f, 1.6f };
    if (UniformOpticsBuffer.HostAddress != nullptr)
    {
        std::memcpy(UniformOpticsBuffer.HostAddress, &OpticsHead, sizeof(OpticsHead));
        std::memcpy(static_cast<uint8_t*>(UniformOpticsBuffer.HostAddress) + sizeof(OpticsHead), &OpticsTail, sizeof(OpticsTail));
    }

    // 📝 Reset occupied extent sentinel before the light lattice dispatch.
    if (OccupiedExtentBuffer.HostAddress != nullptr)
    {
        auto* Occupied = static_cast<int32_t*>(OccupiedExtentBuffer.HostAddress);
        Occupied[0] = 1 << 29; Occupied[1] = 1 << 29; Occupied[2] = 1 << 29; Occupied[3] = 0;
        Occupied[4] = -(1 << 29); Occupied[5] = -(1 << 29); Occupied[6] = -(1 << 29); Occupied[7] = 0;
    }

    VkCommandBuffer CommandBuffer = InterchangeHandle->BeginSingleTimeCommands();
    if (CommandBuffer == VK_NULL_HANDLE) return false;

    const auto UploadImage = [&](const DeviceBufferResource& Staging, const DeviceImageResource& Target)
    {
        VkBufferImageCopy CopyRegion {};
        CopyRegion.bufferOffset = 0ull;
        CopyRegion.bufferRowLength = 0u;
        CopyRegion.bufferImageHeight = 0u;
        CopyRegion.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
        CopyRegion.imageSubresource.mipLevel = 0u;
        CopyRegion.imageSubresource.baseArrayLayer = 0u;
        CopyRegion.imageSubresource.layerCount = 1u;
        CopyRegion.imageExtent = { ViewportWidthPx, ViewportHeightPx, 1u };
        vkCmdCopyBufferToImage(CommandBuffer, Staging.BufferHandle, Target.ImageHandle, VK_IMAGE_LAYOUT_GENERAL, 1u, &CopyRegion);
    };
    UploadImage(ColourStaging, SceneColourImage);
    UploadImage(PositionStaging, ScenePositionImage);

    VkMemoryBarrier UploadBarrier {};
    UploadBarrier.sType = VK_STRUCTURE_TYPE_MEMORY_BARRIER;
    UploadBarrier.srcAccessMask = VK_ACCESS_TRANSFER_WRITE_BIT;
    UploadBarrier.dstAccessMask = VK_ACCESS_SHADER_READ_BIT | VK_ACCESS_SHADER_WRITE_BIT;
    vkCmdPipelineBarrier(CommandBuffer, VK_PIPELINE_STAGE_TRANSFER_BIT, VK_PIPELINE_STAGE_COMPUTE_SHADER_BIT,
                         0u, 1u, &UploadBarrier, 0u, nullptr, 0u, nullptr);

    const uint32_t CoarseX = static_cast<uint32_t>(SpecificationLedger.CoarseExtentCells.X);
    const uint32_t CoarseY = static_cast<uint32_t>(SpecificationLedger.CoarseExtentCells.Y);
    const uint32_t CoarseZ = static_cast<uint32_t>(SpecificationLedger.CoarseExtentCells.Z);
    const uint32_t HalfWidth  = (ViewportWidthPx + 1u) / 2u;
    const uint32_t HalfHeight = (ViewportHeightPx + 1u) / 2u;

    {
        const std::array<ComputeSlotDescriptor, 4> Slots {
            UniformSlot(UniformOpticsBuffer, 416ull),
            SampledSlot(1u, ThermoImages[ThermoIndex]),
            StorageImageSlot(2u, LightImage),
            StorageBufferSlot(3u, OccupiedExtentBuffer) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramLight, Slots,
                                           GroupCount(CoarseX, 4u), GroupCount(CoarseY, 4u), GroupCount(CoarseZ, 4u))) return false;
    }
    {
        const std::array<ComputeSlotDescriptor, 10> Slots {
            UniformSlot(UniformOpticsBuffer, 416ull),
            SampledSlot(1u, ThermoImages[ThermoIndex]),
            StorageImageSlot(2u, LightImage),
            StorageBufferSlot(3u, OccupiedExtentBuffer),
            SampledSlot(4u, LightImage),
            SampledSlot(5u, ScenePositionImage),
            StorageBufferSlot(6u, ScenePositionBuffer),
            StorageBufferSlot(7u, SceneNormalBuffer),
            StorageImageSlot(8u, HalfPlumeImage),
            StorageImageSlot(9u, HalfDepthImage) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramMarch, Slots,
                                           GroupCount(HalfWidth, 8u), GroupCount(HalfHeight, 8u), 1u)) return false;
    }
    {
        const std::array<ComputeSlotDescriptor, 14> Slots {
            UniformSlot(UniformOpticsBuffer, 416ull),
            SampledSlot(1u, ThermoImages[ThermoIndex]),
            StorageImageSlot(2u, LightImage),
            StorageBufferSlot(3u, OccupiedExtentBuffer),
            SampledSlot(4u, LightImage),
            SampledSlot(5u, ScenePositionImage),
            StorageBufferSlot(6u, ScenePositionBuffer),
            StorageBufferSlot(7u, SceneNormalBuffer),
            StorageImageSlot(8u, HalfPlumeImage),
            StorageImageSlot(9u, HalfDepthImage),
            SampledSlot(10u, SceneColourImage),
            SampledSlot(11u, HalfPlumeImage),
            SampledSlot(12u, HalfDepthImage),
            StorageImageSlot(13u, StackedColourImage) };
        if (!Encoder.EncodeComputeDispatch(CommandBuffer, ProgramStack, Slots,
                                           GroupCount(ViewportWidthPx, 8u), GroupCount(ViewportHeightPx, 8u), 1u)) return false;
    }

    DeviceBufferResource ReadbackBuffer = Encoder.AllocateReadbackStagingBuffer(static_cast<uint64_t>(PixelCount) * 8ull, VK_BUFFER_USAGE_TRANSFER_DST_BIT);
    if (ReadbackBuffer.BufferHandle == VK_NULL_HANDLE) return false;
    VkBufferImageCopy CopyRegion {};
    CopyRegion.bufferOffset = 0ull;
    CopyRegion.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    CopyRegion.imageSubresource.mipLevel = 0u;
    CopyRegion.imageSubresource.baseArrayLayer = 0u;
    CopyRegion.imageSubresource.layerCount = 1u;
    CopyRegion.imageExtent = { ViewportWidthPx, ViewportHeightPx, 1u };
    vkCmdCopyImageToBuffer(CommandBuffer, StackedColourImage.ImageHandle, VK_IMAGE_LAYOUT_GENERAL, ReadbackBuffer.BufferHandle, 1u, &CopyRegion);

    const uint64_t Signal = InterchangeHandle->DispatchCommandBufferAsync(CommandBuffer);
    const bool Completed = InterchangeHandle->AwaitTimelineTick(Signal, 10000000000ull);
    InterchangeHandle->ReleaseBuffer(ColourStaging);
    InterchangeHandle->ReleaseBuffer(PositionStaging);
    if (!Completed || ReadbackBuffer.HostAddress == nullptr)
    {
        InterchangeHandle->ReleaseBuffer(ReadbackBuffer);
        return false;
    }

    OutRgba8.assign(static_cast<std::size_t>(PixelCount) * 4u, 0u);
    const auto* Pixels = static_cast<const uint16_t*>(ReadbackBuffer.HostAddress);
    for (uint32_t Index = 0u; Index < PixelCount; ++Index)
    {
        for (uint32_t Channel = 0u; Channel < 3u; ++Channel)
        {
            const float Linear = std::clamp(DecodeFloat16(Pixels[Index * 4u + Channel]), 0.0f, 1.0f);
            OutRgba8[Index * 4u + Channel] = static_cast<uint8_t>(std::lround(Linear * 255.0f));
        }
        OutRgba8[Index * 4u + 3u] = 255u;
    }
    InterchangeHandle->ReleaseBuffer(ReadbackBuffer);
    return true;
}

bool PlumeVulkanSequence::ReadbackThermoStatistics(PlumeThermoStatistics& OutStatistics)
{
    if (InterchangeHandle == nullptr) return false;
    const uint32_t FineX = static_cast<uint32_t>(SpecificationLedger.FineExtentCells.X);
    const uint32_t FineY = static_cast<uint32_t>(SpecificationLedger.FineExtentCells.Y);
    const uint32_t FineZ = static_cast<uint32_t>(SpecificationLedger.FineExtentCells.Z);
    const uint64_t CellCount = static_cast<uint64_t>(FineX) * FineY * FineZ;

    DeviceBufferResource ReadbackBuffer = Encoder.AllocateReadbackStagingBuffer(CellCount * 8ull, VK_BUFFER_USAGE_TRANSFER_DST_BIT);
    if (ReadbackBuffer.BufferHandle == VK_NULL_HANDLE) return false;

    VkCommandBuffer CommandBuffer = InterchangeHandle->BeginSingleTimeCommands();
    if (CommandBuffer == VK_NULL_HANDLE) return false;
    VkBufferImageCopy CopyRegion {};
    CopyRegion.bufferOffset = 0ull;
    CopyRegion.imageSubresource.aspectMask = VK_IMAGE_ASPECT_COLOR_BIT;
    CopyRegion.imageSubresource.mipLevel = 0u;
    CopyRegion.imageSubresource.baseArrayLayer = 0u;
    CopyRegion.imageSubresource.layerCount = 1u;
    CopyRegion.imageExtent = { FineX, FineY, FineZ };
    vkCmdCopyImageToBuffer(CommandBuffer, ThermoImages[ThermoIndex].ImageHandle, VK_IMAGE_LAYOUT_GENERAL, ReadbackBuffer.BufferHandle, 1u, &CopyRegion);
    const uint64_t Signal = InterchangeHandle->DispatchCommandBufferAsync(CommandBuffer);
    const bool Completed = InterchangeHandle->AwaitTimelineTick(Signal, 10000000000ull);
    if (!Completed || ReadbackBuffer.HostAddress == nullptr)
    {
        InterchangeHandle->ReleaseBuffer(ReadbackBuffer);
        return false;
    }

    const auto* Texels = static_cast<const uint16_t*>(ReadbackBuffer.HostAddress);
    const float Pitch = SpecificationLedger.FinePitchMeters;
    const PlumeInt4 Anchor = WindowTracker.QueryFineAnchor();
    double WeightedZSum = 0.0;
    double OccupiedWeightSum = 0.0;
    OutStatistics = {};
    for (uint32_t CellZ = 0u; CellZ < FineZ; ++CellZ)
    {
        for (uint32_t CellY = 0u; CellY < FineY; ++CellY)
        {
            for (uint32_t CellX = 0u; CellX < FineX; ++CellX)
            {
                const uint64_t LinearIndex = (static_cast<uint64_t>(CellZ) * FineY + CellY) * FineX + CellX;
                const float Rubber = DecodeFloat16(Texels[LinearIndex * 4u + 0u]);
                const float Heat   = DecodeFloat16(Texels[LinearIndex * 4u + 1u]);
                const float Flame  = DecodeFloat16(Texels[LinearIndex * 4u + 2u]);
                const float Soot   = DecodeFloat16(Texels[LinearIndex * 4u + 3u]);
                OutStatistics.TotalRubber += std::max(Rubber, 0.0f);
                OutStatistics.TotalSoot   += std::max(Soot, 0.0f);
                OutStatistics.MaximumFlame      = std::max(OutStatistics.MaximumFlame, Flame);
                OutStatistics.MaximumHeatKelvin = std::max(OutStatistics.MaximumHeatKelvin, Heat);
                const float Occupancy = Rubber + Soot + Flame;
                if (Occupancy > 0.002f)
                {
                    ++OutStatistics.OccupiedCellCount;
                    // 📝 Toroidal slot to world height: slot order follows the wrapped lattice, so unwrap via anchor modulo extent.
                    const int32_t AnchorSlotZ = ((Anchor.Z % static_cast<int32_t>(FineZ)) + static_cast<int32_t>(FineZ)) % static_cast<int32_t>(FineZ);
                    int32_t OffsetZ = static_cast<int32_t>(CellZ) - AnchorSlotZ;
                    if (OffsetZ < 0) OffsetZ += static_cast<int32_t>(FineZ);
                    const float WorldZ = (static_cast<float>(Anchor.Z + OffsetZ) + 0.5f) * Pitch;
                    WeightedZSum += WorldZ * Occupancy;
                    OccupiedWeightSum += Occupancy;
                }
            }
        }
    }
    OutStatistics.OccupiedCentroidZ = (OccupiedWeightSum > 0.0) ? static_cast<float>(WeightedZSum / OccupiedWeightSum) : 0.0f;
    InterchangeHandle->ReleaseBuffer(ReadbackBuffer);
    return true;
}

} // namespace Frontier::TyrePlumePrototype

/*============================================================================================================================================
                                                        PLUMEVULKANSEQUENCE.H
============================================================================================================================================*/
// 🧩 Vulkan 1.2 dual-rate toroidal plume sequence: slang advection, vorticity, projection, light lattice, raymarch, bilateral stack

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/GeometricRaster/Compute/ComputeDispatchEncoder.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"
#include "PlumeWindowLedger.h"

#include <array>
#include <cstdint>
#include <filesystem>
#include <span>
#include <vector>

namespace Frontier::TyrePlumePrototype
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct PlumeChassisReading
{
    PlumeFloat3 Centre          { 0.0f, 0.0f, 0.78f }; // [m] - Chassis OBB centre (Z-up world)
    PlumeFloat3 AxisX           { 1.0f, 0.0f, 0.0f }; // [-] - OBB X axis
    PlumeFloat3 AxisY           { 0.0f, 1.0f, 0.0f }; // [-] - OBB Y axis
    PlumeFloat3 AxisZ           { 0.0f, 0.0f, 1.0f }; // [-] - OBB Z axis
    PlumeFloat3 HalfExtents     { 0.80f, 2.05f, 0.40f }; // [m] - OBB half extents (undertray sits above the contact patch)
    PlumeFloat3 LinearVelocity  {};    // [m/s] - Chassis linear velocity
    PlumeFloat3 AngularVelocity {};    // [rad/s] - Chassis angular velocity
    float       WakeCoupling    = 6.0f; // [1/s] - Wake entrainment strength
    bool        ColliderEnabled = true;
};

struct PlumeCameraReading
{
    PlumeFloat3 Origin       {};    // [m] - Camera world position (Z-up)
    PlumeFloat3 Right        { 1.0f, 0.0f, 0.0f }; // [-] - Camera right
    PlumeFloat3 Up           { 0.0f, 0.0f, 1.0f }; // [-] - Camera up
    PlumeFloat3 Forward      { 0.0f, 1.0f, 0.0f }; // [-] - Camera forward
    float       TanHalfFovY  = 0.45f; // [-] - tan(vertical field of view / 2)
    float       Aspect       = 1.777f; // [-] - Width / height
    float       NearMeters   = 0.1f;  // [m]
    float       FarMeters    = 120.0f; // [m]
};

struct PlumeThermoStatistics
{
    float    TotalRubber        = 0.0f; // [-] - Summed rubber density over the fine lattice
    float    TotalSoot          = 0.0f; // [-] - Summed soot density
    float    MaximumFlame       = 0.0f; // [0-1] - Peak flame channel
    float    MaximumHeatKelvin  = 0.0f; // [K] - Peak heat above ambient
    uint32_t OccupiedCellCount  = 0u;   // [count] - Cells above the perception threshold
    float    OccupiedCentroidZ  = 0.0f; // [m] - Density-weighted mean height of occupied cells
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    CLASS DECLARATION
//------------------------------------------------------------------------------------------------------------------------

class PlumeVulkanSequence
{
public:
    PlumeVulkanSequence()  = default;
    ~PlumeVulkanSequence();

    PlumeVulkanSequence(const PlumeVulkanSequence&)            = delete;
    PlumeVulkanSequence& operator=(const PlumeVulkanSequence&) = delete;

    [[nodiscard]] bool Initialize(Frontier::GeometricRaster::VulkanInterchange& Interchange,
                                  const std::filesystem::path&              ShaderDirectory,
                                  const PlumeWindowSpecification&           Specification,
                                  float                                     GroundHeightZMeters);
    void Finalize() noexcept;

    // 📝 One fixed-step fluid tick (dt already clamped by the caller). Returns false only on GPU failure.
    [[nodiscard]] bool Advance(float                            DeltaTimeSeconds,
                               std::span<const PlumeSourceEntryBlock> Sources,
                               const PlumeChassisReading&       Chassis,
                               PlumeFloat3                      FocusWorldPosition,
                               float                            FloorEnabled);

    // 📝 Uploads an analytic exhibit scene (colour plus world-position G-buffer), raymarches, stacks, reads back RGBA8.
    [[nodiscard]] bool RenderExhibit(const PlumeCameraReading& Camera,
                                     uint32_t                  ViewportWidthPx,
                                     uint32_t                  ViewportHeightPx,
                                     std::span<const float>    SceneColourRgba,
                                     std::span<const float>    ScenePositionRgba,
                                     std::vector<uint8_t>&     OutRgba8);

    [[nodiscard]] bool ReadbackThermoStatistics(PlumeThermoStatistics& OutStatistics);
    [[nodiscard]] int32_t QueryOccupiedCellCount() const noexcept;
    [[nodiscard]] const ToroidalWindowTracker& QueryWindowTracker() const noexcept { return WindowTracker; }
    [[nodiscard]] uint64_t QueryResidentVramBytes() const noexcept { return ResidentVramBytes; }

private:
    [[nodiscard]] bool EncodeFluidTick(VkCommandBuffer CommandBuffer, float DeltaTimeSeconds, float FloorEnabled);
    void UploadUniformBlock(const PlumeWindowUniformBlock& WindowBlock, float DeltaTimeSeconds, uint32_t SourceCount, float FloorEnabled);

    Frontier::GeometricRaster::VulkanInterchange*    InterchangeHandle = nullptr;
    Frontier::GeometricRaster::ComputeDispatchEncoder Encoder {};
    ToroidalWindowTracker                            WindowTracker {};
    PlumeWindowSpecification                         SpecificationLedger {};

    std::array<Frontier::GeometricRaster::DeviceImageResource, 2> ThermoImages {};
    std::array<Frontier::GeometricRaster::DeviceImageResource, 2> ScratchImages {};
    std::array<Frontier::GeometricRaster::DeviceImageResource, 2> AgeImages {};
    std::array<Frontier::GeometricRaster::DeviceImageResource, 2> VelocityImages {};
    std::array<Frontier::GeometricRaster::DeviceImageResource, 2> PressureImages {};
    Frontier::GeometricRaster::DeviceImageResource CurlImage {};
    Frontier::GeometricRaster::DeviceImageResource DivergenceImage {};
    Frontier::GeometricRaster::DeviceImageResource LightImage {};
    Frontier::GeometricRaster::DeviceImageResource HalfPlumeImage {};
    Frontier::GeometricRaster::DeviceImageResource HalfDepthImage {};
    Frontier::GeometricRaster::DeviceImageResource SceneColourImage {};
    Frontier::GeometricRaster::DeviceImageResource ScenePositionImage {};
    Frontier::GeometricRaster::DeviceImageResource StackedColourImage {};

    Frontier::GeometricRaster::DeviceBufferResource UniformAdvectBuffer {};
    Frontier::GeometricRaster::DeviceBufferResource UniformProjectionBuffer {};
    Frontier::GeometricRaster::DeviceBufferResource UniformOpticsBuffer {};
    Frontier::GeometricRaster::DeviceBufferResource SourceBuffer {};
    Frontier::GeometricRaster::DeviceBufferResource OccupiedExtentBuffer {};
    Frontier::GeometricRaster::DeviceBufferResource ScenePositionBuffer {};
    Frontier::GeometricRaster::DeviceBufferResource SceneNormalBuffer {};

    uint32_t ProgramAdvectVelocity = UINT32_MAX;
    uint32_t ProgramAdvectThermo   = UINT32_MAX;
    uint32_t ProgramMacCormackForward = UINT32_MAX;
    uint32_t ProgramMacCormackReverse = UINT32_MAX;
    uint32_t ProgramMacCormackCompose = UINT32_MAX;
    uint32_t ProgramCurl           = UINT32_MAX;
    uint32_t ProgramVorticity      = UINT32_MAX;
    uint32_t ProgramDivergence     = UINT32_MAX;
    uint32_t ProgramJacobi         = UINT32_MAX;
    uint32_t ProgramProject        = UINT32_MAX;
    uint32_t ProgramLight          = UINT32_MAX;
    uint32_t ProgramMarch          = UINT32_MAX;
    uint32_t ProgramStack          = UINT32_MAX;

    uint32_t ThermoIndex   = 0u;
    uint32_t VelocityIndex = 0u;
    uint32_t PressureIndex = 0u;
    bool     HistoryValid  = false;
    double   SimulationTimeSeconds = 0.0;
    uint64_t ResidentVramBytes     = 0ull;
    uint32_t ExhibitWidthPx        = 0u;
    uint32_t ExhibitHeightPx       = 0u;
};

} // namespace Frontier::TyrePlumePrototype

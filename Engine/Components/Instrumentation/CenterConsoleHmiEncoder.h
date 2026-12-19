/*============================================================================================================================================
                                                    CENTERCONSOLEHMIENCODER.H
============================================================================================================================================*/
// 🧩 Modular GPU primitive encoder for Surface 3: Frontier OS v3.7.2 ("Graphite") HMI & Interactive Application Suite

#pragma once

#include "Engine/Components/Instrumentation/FrontierOs3dScene.h"
#include "Engine/Components/Instrumentation/FrontierOsAtlas.h"
#include "Engine/Components/Instrumentation/FrontierOsTypes.h"
#include "Engine/Components/Instrumentation/FrontierOsUi.h"
#include "Engine/Components/Instrumentation/GraphicalInterfaceWidgets.h"
#include "Engine/Components/Instrumentation/InstrumentClusterEncoder.h"
#include "Engine/Components/Instrumentation/InstrumentPrimitiveBuffer.h"
#include "Engine/Components/Instrumentation/InstrumentSpringMotion.h"
#include "Engine/Components/Instrumentation/ModularGaugeComponents.h"
#include "Engine/Components/Instrumentation/VehicleInstrumentReading.h"

#include <array>
#include <cstdint>
#include <span>
#include <vector>

namespace Frontier::Components::Instrumentation
{

class CenterConsoleHmiEncoder
{
public:
    static constexpr uint32_t DefaultWidthPx       = 1920u;
    static constexpr uint32_t DefaultHeightPx      = 1080u;
    static constexpr uint32_t WaveformSampleCount  = 64u;
    static constexpr uint32_t WaveformChannelCount = 4u;

    struct FrontierOsHitResult
    {
        uint32_t CommandId  = 0u;
        int32_t  Arg0       = 0;
        int32_t  Arg1       = 0;
        float    LocalNormX = 0.5f;
        float    LocalNormY = 0.5f;
        bool     Inside3dViewport = false;
    };

    void Initialize() noexcept;

    void AdvanceWaveformSamples(const VehicleInstrumentReading& Reading) noexcept;

    static void AdvanceApplicationTimeline(
        float                        DeltaSeconds,
        HmiInteractiveConfiguration& InOutConfiguration) noexcept;

    void AdvanceInteractiveRuntime(float DeltaSeconds) noexcept;

    void EncodeSurface(
        InstrumentPrimitiveBuffer&         OutBuffer,
        const ProceduralTypefaceSheet&     Typeface,
        const VehicleInstrumentReading&    Reading,
        const HmiInteractiveConfiguration& Configuration);

    [[nodiscard]] HmiTouchCommand ResolveTouchCommand(float NormalizedU, float NormalizedV) const noexcept;
    [[nodiscard]] FrontierOsHitResult ResolveFrontierOsHit(float NormalizedU, float NormalizedV) const noexcept;
    [[nodiscard]] bool QueryStudioViewportActive() const noexcept;

    [[nodiscard]] bool ApplyScrollDelta(
        float                        NormalizedU,
        float                        NormalizedV,
        float                        DeltaYPx,
        HmiInteractiveConfiguration& InOutConfiguration) const noexcept;

    void ApplyTouchCommandAt(
        HmiTouchCommand              Command,
        float                        NormalizedV,
        HmiInteractiveConfiguration& InOutConfiguration) const noexcept;

    static void ApplyTouchCommand(
        HmiTouchCommand              Command,
        HmiInteractiveConfiguration& InOutConfiguration) noexcept;

    bool DispatchFrontierOsTap(float NormalizedU, float NormalizedV) noexcept;
    bool ApplyFrontierOsPointer(float NormalizedU, float NormalizedV, bool IsPress, bool IsDrag) noexcept;
    void ApplyFrontierOsScroll(float NormalizedU, float NormalizedV, float DeltaYPx) noexcept;
    void ApplyFrontierOsOrbitDrag(float DeltaU, float DeltaV) noexcept;

    [[nodiscard]] std::span<const uint8_t> InspectWaveformTexelsRgba8() const noexcept;
    [[nodiscard]] std::span<const uint8_t> InspectCompositeAuxAtlasRgba8(uint32_t& OutW, uint32_t& OutH) const noexcept;

    [[nodiscard]] const FrontierOs::FrontierOsState& InspectFrontierOsState() const noexcept { return OsState_; }
    [[nodiscard]] FrontierOs::FrontierOsState&       MutableFrontierOsState() noexcept { return OsState_; }

private:
    void EnsureAssetsLoaded() noexcept;
    void RefreshDynamicViewportIfNeeded(const HmiInteractiveConfiguration& Configuration, const ProceduralTypefaceSheet& Typeface) noexcept;
    void RouteOsCommand(uint32_t CommandId, int32_t Arg0, float LocalNormX = 0.5f, float LocalNormY = 0.5f, bool IsDrag = false) noexcept;

    uint32_t                          ActiveDragCmd_       = 0u;
    int32_t                           ActiveDragArg0_      = 0;

    DampedScalarMotion                PageSlideMotion_     {};
    DampedScalarMotion                ArcadeLaneMotion_    {};
    std::vector<TouchHitRegion>       HitRegions_          {};
    std::vector<FrontierOs::UiHitRegion> OsHits_           {};
    uint32_t                          LastWidthPx_         = DefaultWidthPx;
    uint32_t                          LastHeightPx_        = DefaultHeightPx;
    double                            SampleAccumSeconds_  = 0.0;
    std::array<float, 256u>           RingSamples_         {};
    std::vector<uint8_t>              WaveformTexelsRgba8_ {};

    FrontierOs::FrontierOsState       OsState_             {};
    FrontierOs::FrontierOsAtlas       OsAtlas_             {};
    FrontierOs::FrontierOs3dScene     Os3dScene_           {};
    InstrumentClusterEncoder          ClusterEncoderA_     {};
    InstrumentClusterEncoder          ClusterEncoderB_     {};
    InstrumentPrimitiveBuffer         ClusterBufA_         {};
    InstrumentPrimitiveBuffer         ClusterBufB_         {};
    std::vector<uint8_t>              ClusterRgbaA_        {};
    std::vector<uint8_t>              ClusterRgbaB_        {};
    std::vector<uint8_t>              ViewportScratchRgba8_{};
    uint64_t                          LastViewportSig_     = 0ull;
    bool                              AssetsAttempted_     = false;
};

} // namespace Frontier::Components::Instrumentation

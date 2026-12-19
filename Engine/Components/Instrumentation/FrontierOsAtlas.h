/*============================================================================================================================================
                                                        FRONTIEROSATLAS.H
============================================================================================================================================*/
// 🧩 Master 2048x3072 RGBA8 Texture Atlas + Dual-Weight Outfit SDF Font Loader for Frontier OS

#pragma once

#include "Engine/Components/Instrumentation/FrontierOsTypes.h"
#include "Engine/Components/Instrumentation/InstrumentPrimitiveBuffer.h"

#include <cstdint>
#include <filesystem>
#include <span>
#include <string_view>
#include <vector>

namespace Frontier::Components::Instrumentation::FrontierOs
{

struct AtlasUvRect
{
    float UvMinX = 0.0f;
    float UvMinY = 0.0f;
    float UvMaxX = 1.0f;
    float UvMaxY = 1.0f;
};

class FrontierOsAtlas
{
public:
    static constexpr uint32_t AtlasWidthPx       = 2048u;
    static constexpr uint32_t AtlasHeightPx      = 4096u;
    static constexpr uint32_t ViewportSlotX      = 1024u;
    static constexpr uint32_t ViewportSlotY      = 1024u;
    static constexpr uint32_t ViewportSlotWidth  = 960u;
    static constexpr uint32_t ViewportSlotHeight = 540u;

    bool Initialize(const std::filesystem::path& RepositoryRoot = {});

    [[nodiscard]] bool QueryLoaded() const noexcept { return Loaded_; }

    [[nodiscard]] std::span<const uint8_t> InspectAtlasRgba8() const noexcept { return AtlasRgba8_; }
    [[nodiscard]] uint32_t                 QueryAtlasWidthPx() const noexcept { return AtlasWidthPx; }
    [[nodiscard]] uint32_t                 QueryAtlasHeightPx() const noexcept { return AtlasHeightPx; }

    void UpdateLiveViewportSlot(std::span<const uint8_t> Rgba8, uint32_t SrcW, uint32_t SrcH) noexcept;

    [[nodiscard]] AtlasUvRect QueryAppIconUv(AppId Id) const noexcept;
    [[nodiscard]] AtlasUvRect QueryGlyphUv(std::string_view Name) const noexcept;
    [[nodiscard]] AtlasUvRect QueryCoinUv(uint32_t CoinIdx) const noexcept;       // 0=CR,1=EPC,2=PGM,3=PXC,4=GRD,5=VLT
    [[nodiscard]] AtlasUvRect QueryWallpaperUv() const noexcept;                  // 1920x1080 vehicle.jpg
    [[nodiscard]] AtlasUvRect QueryLiveViewportUv() const noexcept;               // 960x540 dynamic 3D / screensaver
    [[nodiscard]] AtlasUvRect QueryClusterThumbUv(uint32_t Idx) const noexcept;   // 0..4
    [[nodiscard]] AtlasUvRect QueryGalleryThumbUv(uint32_t Idx) const noexcept;   // 0..7
    [[nodiscard]] AtlasUvRect QueryStoreGameUv(uint32_t Idx) const noexcept;      // 0=neondrift,1=lanerush,2=breaker,3=tiles2048
    [[nodiscard]] AtlasUvRect QueryStoreHeroUv() const noexcept;                  // 1024x338 crisp Neon Drift right hero
    [[nodiscard]] AtlasUvRect QueryStoreHeroLeftBlurUv() const noexcept;          // 256x164 blurred left hero backdrop
    [[nodiscard]] AtlasUvRect QueryStoreMagCoverUv(uint32_t Idx) const noexcept;  // 0..5 crisp 288x324 magazine covers
    [[nodiscard]] AtlasUvRect QueryCockpitHexBezelUv() const noexcept;            // 320x475 3D hexagonal bezel
    [[nodiscard]] AtlasUvRect QuerySceneThumbUv(uint32_t Idx) const noexcept;     // 0..7
    [[nodiscard]] AtlasUvRect QueryFeatureIconUv(uint32_t Idx) const noexcept;    // 0=energy,1=exchange,2=store

    static bool LoadFrontierOsTypeface(
        ProceduralTypefaceSheet&     OutSheet,
        const std::filesystem::path& RepositoryRoot = {});

private:
    static std::filesystem::path LocateFrontierContentRoot(const std::filesystem::path& RepositoryRoot);
    void BlitPngScaled(const std::filesystem::path& Path, uint32_t DstX, uint32_t DstY, uint32_t DstW, uint32_t DstH) noexcept;
    void BlitPngCropScaled(const std::filesystem::path& Path, float SrcU0, float SrcV0, float SrcU1, float SrcV1, uint32_t DstX, uint32_t DstY, uint32_t DstW, uint32_t DstH) noexcept;
    void BlitPngDirect(const std::filesystem::path& Path, uint32_t DstX, uint32_t DstY, uint32_t MaxW, uint32_t MaxH) noexcept;

    std::vector<uint8_t> AtlasRgba8_ {};
    bool                 Loaded_ = false;
};

} // namespace Frontier::Components::Instrumentation::FrontierOs

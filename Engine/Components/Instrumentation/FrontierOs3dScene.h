/*============================================================================================================================================
                                                        FRONTIEROS3DSCENE.H
============================================================================================================================================*/
// 🧩 3D ControlVehicle Studio / X-Ray / Night-Lighting Renderer + 8-Scene FrontierOS Screensaver Renderer

#pragma once

#include "Engine/Components/Instrumentation/FrontierOsTypes.h"

#include <cstdint>
#include <filesystem>
#include <vector>

namespace Frontier::Components::Instrumentation::FrontierOs
{

struct SceneVertex
{
    float Px, Py, Pz;
    float Nx, Ny, Nz;
    float R, G, B;
    float Metallic;
    float Roughness;
    float Emissive;
    float Pearl;
    uint32_t PartId;
};

struct SceneTriangle
{
    SceneVertex V[3];
};

class FrontierOs3dScene
{
public:
    bool Initialize(const std::filesystem::path& RepositoryRoot = {});
    [[nodiscard]] bool QueryLoaded() const noexcept { return Loaded_; }

    // Renders the 3D ControlVehicle (solid studio, night lighting, or X-ray ghost + internals)
    void RenderVehicleViewportRgba8(
        const FrontierOsState& State,
        bool                   XrayMode,
        bool                   NightMode,
        uint32_t               HighlightMask, // bitmask of PART ids highlighted (0 = all)
        uint32_t               WidthPx,
        uint32_t               HeightPx,
        std::vector<uint8_t>&  OutRgba8) const;

    // Renders any of the 8 FrontierOS screensavers (matching FrontierOsScreensaver.slang)
    static void RenderScreensaverRgba8(
        uint32_t              SceneIndex, // 0..7
        float                 TimeSec,
        uint32_t              WidthPx,
        uint32_t              HeightPx,
        std::vector<uint8_t>& OutRgba8);

private:
    bool LoadFacetStream(
        const std::filesystem::path& Path,
        std::vector<SceneTriangle>&  OutTris,
        uint32_t                     DefaultPartId) const;

    void BuildInternalsGeometry();

    std::vector<SceneTriangle> BodyTris_      {};
    std::vector<SceneTriangle> RimTris_       {};
    std::vector<SceneTriangle> TyreTris_      {};
    std::vector<SceneTriangle> InternalsTris_ {};
    bool                       Loaded_ = false;
};

} // namespace Frontier::Components::Instrumentation::FrontierOs

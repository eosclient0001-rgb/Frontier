/*========================================================================================================================================
                                                        TEXTUREPAINTWORKSPACEHOST.H
========================================================================================================================================*/
// 🧩 TexturePaintWorkspaceHost — 3-column GPU studio dock (Outliner | 3D & UV Paint Viewport | Layer Inspector) + Brush/Stamp Studio,

#pragma once

//    live Vulkan 1.3 + .slang VulkanTexturePaintRasterizer, ContentBrowser integration, .PaintSpace / .TextureSpace / PBR PNG I/O,
//    and zero-copy GPU Stamp / Pattern / Baking bridges.

#include "Engine/Components/ContentBrowser/ContentBrowserPanel.h"
#include "Engine/Components/Docking/WorkspaceDockContainer.h"
#include "Engine/Configuration/BuildConfiguration.h"
#include "Engine/Configuration/EngineConfiguration.h"
#include "Engine/GeometricRaster/Rasterization/ImGuiOverlayRasterization.h"
#include "Engine/GeometricRaster/Texturing/VulkanTexturePaintRasterizer.h"
#include "Engine/GeometricRaster/Vector/VectorCanvasRasterizer.h"
#include "Engine/Workspaces/Texturing/TexturePaintInspectorPane.h"
#include "Engine/Workspaces/Texturing/TexturePaintLayerStackPane.h"
#include "Engine/Workspaces/Texturing/TexturePaintSession.h"
#include "Engine/Workspaces/Texturing/TexturePaintViewportPane.h"

#if FRONTIER_EDITOR_ENABLED
#include "Engine/Editor/Explorer/ContentBrowser.h"
#endif

#include <cstdint>
#include <filesystem>
#include <string>
#include <string_view>

namespace Frontier::Workspaces
{

class TexturePaintWorkspaceHost
{
public:
    TexturePaintWorkspaceHost();
    ~TexturePaintWorkspaceHost() noexcept;

    TexturePaintWorkspaceHost(const TexturePaintWorkspaceHost&)            = delete;
    TexturePaintWorkspaceHost& operator=(const TexturePaintWorkspaceHost&) = delete;

    void Initialize(const Configuration::EngineConfiguration* Config = nullptr) noexcept;
    void Shutdown() noexcept;
    void PresentDockedLayout(double DeltaSeconds);

    void ConfigureLaunchPolicy(const Configuration::EngineConfiguration& Config) noexcept;
    void ConfigureRepositoryRoot(const std::filesystem::path& RepoRoot) noexcept;

    [[nodiscard]] bool AttachVulkanDevice(
        GeometricRaster::VulkanInterchange* TargetDevice,
        const std::filesystem::path&        CompiledShaderDirectory,
        const std::filesystem::path&        RepoRoot = {},
        std::string*                        OptionalDiagnostic = nullptr);

    void AttachExternalGpuRasterizer(GeometricRaster::VulkanTexturePaintRasterizer* ExternalRasterizer) noexcept;
    void AttachImGuiPresenter(GeometricRaster::ImGuiOverlayRasterization* TargetPresenter) noexcept;

    void AttachContentBrowserPanel(ContentBrowserPanel* TargetPanel);
#if FRONTIER_EDITOR_ENABLED
    void AttachContentBrowser(Editor::Explorer::ContentBrowser* TargetBrowser);
#endif

    void RegisterDockPanes(Components::HeadlessWorkspaceDockContainer& DockContainer);

    void OpenBrushStudioModal(float AnchorX = -1.0f, float AnchorY = -1.0f) noexcept;
    void CloseBrushStudioModal() noexcept { ViewportPane.ConfigureBrushInspectorOpen(false); }
    [[nodiscard]] bool IsBrushStudioModalOpen() const noexcept { return ViewportPane.QueryBrushInspectorOpen(); }

    //--------------------------------------------------------------------------------------------------------------------
    //                           SAVE, EXPORT, EXTERNAL FILE DROP & GPU WORKSPACE BRIDGES
    //--------------------------------------------------------------------------------------------------------------------

    [[nodiscard]] bool SavePaintSessionSnapshot(
        const std::filesystem::path& TargetPath = {},
        std::string*                 OptionalDiagnostic = nullptr);

    [[nodiscard]] bool LoadPaintSessionSnapshot(
        const std::filesystem::path& SourcePath,
        std::string*                 OptionalDiagnostic = nullptr);

    [[nodiscard]] bool SaveTextureSpaceToBrowser(
        const std::filesystem::path& TargetPath = {},
        std::string*                 OptionalDiagnostic = nullptr);

    [[nodiscard]] bool ExportPbrChannelMapsPng(
        bool                         ExportAllMaps,
        const std::filesystem::path& TargetDirectory = {},
        std::string*                 OptionalDiagnostic = nullptr);

    [[nodiscard]] bool IntakeExternalFileDrop(
        const std::filesystem::path& DroppedPath,
        std::string&                 OutDiagnostic);

    [[nodiscard]] bool ReceiveStampFromVectorRasterizer(
        GeometricRaster::VectorCanvasRasterizer& VectorRasterizer,
        std::string_view                         StampTitle);

    [[nodiscard]] bool ReceivePatternFromVectorRasterizer(
        GeometricRaster::VectorCanvasRasterizer& VectorRasterizer,
        std::string_view                         PatternTitle);

    [[nodiscard]] bool ReceiveBakedCurvatureAmbientOcclusionRgba8(
        const uint8_t* RgbaBytes,
        uint32_t       WidthPx,
        uint32_t       HeightPx);

    [[nodiscard]] TexturePaintSession&                           AccessSession() noexcept { return Session; }
    [[nodiscard]] const TexturePaintSession&                     AccessSession() const noexcept { return Session; }
    [[nodiscard]] const TexturePaintSession&                     InspectSession() const noexcept { return Session; }

    [[nodiscard]] TexturePaintLayerStackPane&                    AccessLayerStackPane() noexcept { return LayerStackPane; }
    [[nodiscard]] TexturePaintViewportPane&                      AccessViewportPane() noexcept { return ViewportPane; }
    [[nodiscard]] TexturePaintInspectorPane&                     AccessInspectorPane() noexcept { return InspectorPane; }
    [[nodiscard]] GeometricRaster::VulkanTexturePaintRasterizer* QueryGpuRasterizer() const noexcept { return ActiveGpuRasterizer; }

    [[nodiscard]] uint32_t QueryRegisteredTabCount() const noexcept { return RegisteredTabCount; }

private:
    void BindGpuRasterizerPointers() noexcept;
    void ActivateBrowserEntry(const ContentRepositoryEntry& Entry);
    void ApplyBrowserContentDrop(const ContentRepositoryEntry& Entry, Point2D DropLogicalPos);
    [[nodiscard]] std::filesystem::path ResolveWorkspaceTextureDirectory() const;
    [[nodiscard]] std::string           BuildSanitizedDocumentStem() const;

    TexturePaintSession                            Session             {};
    TexturePaintLayerStackPane                     LayerStackPane      {};
    TexturePaintViewportPane                       ViewportPane        {};
    TexturePaintInspectorPane                      InspectorPane       {};

    GeometricRaster::VulkanTexturePaintRasterizer  OwnedGpuRasterizer  {};
    GeometricRaster::VulkanTexturePaintRasterizer* ActiveGpuRasterizer = nullptr;
    GeometricRaster::ImGuiOverlayRasterization*    BoundImGuiPresenter = nullptr;

    ContentBrowserPanel*                           BoundBrowserPanel   = nullptr;
#if FRONTIER_EDITOR_ENABLED
    Editor::Explorer::ContentBrowser*              BoundBrowser        = nullptr;
#endif

    Configuration::EngineConfiguration             ActiveEngineConfig  {};
    std::filesystem::path                          RepositoryRootPath  {};
    uint32_t                                       RegisteredTabCount  = 0u;
    bool                                           DockSpaceConfigured = false;
};

} // namespace Frontier::Workspaces

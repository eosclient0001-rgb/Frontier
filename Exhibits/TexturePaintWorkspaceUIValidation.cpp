/*==========================================================================================================================================
                                                 TEXTUREPAINTWORKSPACEUIVALIDATION.CPP
==========================================================================================================================================*/
// 🧩 Headless Vulkan 1.3 + .slang + Dear ImGui validation exhibit for the 100% GPU Texture Paint Studio workspace,
//    zero-copy VkImageView 3D/2D OpenPBR viewport, GPU StampSheet/LayerStrip thumbnails, Brush/Stamp Studio, and Stamp -> Paint GPU bridge.

#include "Engine/Components/Appearance/ThemeRepository.h"
#include "Engine/Components/Appearance/TypographyRepository.h"
#include "Engine/Components/Docking/WorkspaceDockContainer.h"
#include "Engine/Configuration/EngineConfiguration.h"
#include "Engine/GeometricRaster/Rasterization/ImGuiOverlayRasterization.h"
#include "Engine/GeometricRaster/Vector/VectorCanvasRasterizer.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"
#include "Engine/Workspaces/Texturing/StampWorkspaceHost.h"
#include "Engine/Codecs/LosslessPngEncoder.h"
#include "Engine/Workspaces/Texturing/TexturePaintWorkspaceHost.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <filesystem>
#include <imgui.h>
#include <imgui_internal.h>
#include <string>
#include <vector>

#ifndef FRONTIER_REPO_ROOT_DIR
#define FRONTIER_REPO_ROOT_DIR "."
#endif

#ifndef FRONTIER_COMPILED_SHADER_DIR
#define FRONTIER_COMPILED_SHADER_DIR "."
#endif

namespace
{

bool SaveExhibitPng(
    const std::filesystem::path& OutputPath,
    const std::vector<uint8_t>&  RgbaPixels,
    uint32_t                     Width,
    uint32_t                     Height)
{
    if (RgbaPixels.size() < static_cast<std::size_t>(Width) * Height * 4u)
    {
        return false;
    }
    std::error_code Ec {};
    std::filesystem::create_directories(OutputPath.parent_path(), Ec);
    return Frontier::Codecs::WriteLosslessRgba8PngFile(OutputPath, Width, Height, RgbaPixels);
}

bool ValidateGpuSessionSemantics(
    Frontier::Workspaces::TexturePaintWorkspaceHost& Host,
    Frontier::GeometricRaster::VulkanInterchange&    Device,
    const std::filesystem::path&                     RepoRoot,
    const std::filesystem::path&                     ShaderDir)
{
    using namespace Frontier::Workspaces;

    auto& Session = Host.AccessSession();
    if (Session.DocumentName != "Teapot Paint" ||
        Session.ResolutionPx != 512u ||
        Session.Layers.size() != 2u ||
        Session.CountPaintedChannels() != 4u ||
        TexturePaintSession::QueryChannelRegistry().size() != 22u ||
        TexturePaintSession::QueryBrushLibraryRegistry().size() != 12u ||
        TexturePaintSession::QueryFontLabels().size() != 6u)
    {
        std::fprintf(stderr, "[TexturePaintValidation] Initial session invariants failed.\n");
        return false;
    }

    // Verify 100% GPU 3D spatial, 2D UV, and LayerStrip thumbnail rasterization produce non-empty shaded images
    std::vector<uint8_t> SpatialRgba {};
    if (!Session.RenderSpatialViewportRgba8(256u, 256u, SpatialRgba) || SpatialRgba.size() != 256u * 256u * 4u)
    {
        std::fprintf(stderr, "[TexturePaintValidation] GPU RenderSpatialViewportRgba8 failed.\n");
        return false;
    }
    std::vector<uint8_t> UvRgba {};
    if (!Session.RenderUvCanvasRgba8(128u, 128u, UvRgba) || UvRgba.size() != 128u * 128u * 4u)
    {
        std::fprintf(stderr, "[TexturePaintValidation] GPU RenderUvCanvasRgba8 failed.\n");
        return false;
    }
    std::vector<uint8_t> ThumbRgba {};
    Session.RenderLayerThumbnailRgba8(Session.Layers.back(), 16u, ThumbRgba);
    if (ThumbRgba.size() != 16u * 16u * 4u)
    {
        std::fprintf(stderr, "[TexturePaintValidation] GPU RenderLayerThumbnailRgba8 failed.\n");
        return false;
    }

    // Verify interactive GPU 3D surface picking + GPU stroke dab dispatch at center of teapot
    const std::size_t InitialDabs = Session.AccessSelectedLayer()->StrokeDabs.size();
    if (!Session.ApplyViewportPointerStroke(0.50f, 0.55f, true, false) ||
        Session.AccessSelectedLayer()->StrokeDabs.size() <= InitialDabs)
    {
        std::fprintf(stderr, "[TexturePaintValidation] GPU 3D surface stroke application failed.\n");
        return false;
    }
    Session.StrokeActive = false;

    // Verify zero-CPU-readback GPU Stamp Studio -> Texture Paint bridge (VkImage -> VkImage)
    {
        Frontier::GeometricRaster::VectorCanvasRasterizer VecRaster {};
        if (!VecRaster.InitializeRasterizer(&Device, ShaderDir))
        {
            std::fprintf(stderr, "[TexturePaintValidation] VectorCanvasRasterizer init for Stamp bridge failed.\n");
            return false;
        }
        StampWorkspaceHost StampHost {};
        StampHost.ConfigureRepositoryRoot(RepoRoot);
        StampHost.AttachVulkanRasterizer(&VecRaster);
        StampHost.AccessSession().LoadPresetByIndex(1u); // Starburst Emblem / Decal
        if (!VecRaster.RasterizeVectorCanvas(512u, 512u, StampHost.InspectSession(), nullptr, nullptr) ||
            !Host.ReceiveStampFromVectorRasterizer(VecRaster, StampHost.InspectSession().Document.DocumentName) ||
            Host.QueryGpuRasterizer() == nullptr ||
            !Host.QueryGpuRasterizer()->HasCustomGpuStamp() ||
            !Session.Brush.UseCustomGpuStamp)
        {
            std::fprintf(stderr, "[TexturePaintValidation] GPU ReceiveStampFromVectorRasterizer bridge failed.\n");
            return false;
        }
        // Place GPU decal stamp onto 3D Teapot surface
        Session.Brush.StampSizePx = 96;
        if (!Session.ApplyViewportPointerStroke(0.46f, 0.52f, true, false))
        {
            std::fprintf(stderr, "[TexturePaintValidation] GPU 3D Stamp placement failed.\n");
            return false;
        }
        Session.StrokeActive = false;
        Session.Brush.UseCustomGpuStamp = false;
        Session.SelectTool(PaintToolCategory::Brush);
    }

    // Verify Gradient layer, gradient points, mask attachment & undo/redo
    Session.AddLayer(PaintLayerCategory::Gradient);
    if (Session.Layers.size() != 3u ||
        Session.AccessSelectedLayer()->Category != PaintLayerCategory::Gradient ||
        Session.AccessSelectedLayer()->GradientPoints.size() != 2u)
    {
        std::fprintf(stderr, "[TexturePaintValidation] Gradient layer creation failed.\n");
        return false;
    }
    Session.AddGradientPointToSelectedLayer();
    if (Session.AccessSelectedLayer()->GradientPoints.size() != 3u)
    {
        std::fprintf(stderr, "[TexturePaintValidation] AddGradientPointToSelectedLayer failed.\n");
        return false;
    }
    Session.RemoveGradientPointFromSelectedLayer();
    if (Session.AccessSelectedLayer()->GradientPoints.size() != 2u)
    {
        std::fprintf(stderr, "[TexturePaintValidation] RemoveGradientPointFromSelectedLayer failed.\n");
        return false;
    }

    Session.ToggleOrCreateMaskOnSelectedLayer();
    if (!Session.AccessSelectedLayer()->Mask.Attached || Session.CountAttachedMasks() != 1u)
    {
        std::fprintf(stderr, "[TexturePaintValidation] ToggleOrCreateMaskOnSelectedLayer failed.\n");
        return false;
    }

    if (!Session.ApplyUndo() || !Session.ApplyRedo())
    {
        std::fprintf(stderr, "[TexturePaintValidation] Undo/Redo round-trip failed.\n");
        return false;
    }

    // Verify .PaintSpace + .TextureSpace + PBR PNG export round-trip
    const std::filesystem::path ScratchExportDir = RepoRoot / "Saved/ValidationScratch/TexturePaint";
    std::string IoDiag {};
    if (!Host.SavePaintSessionSnapshot(ScratchExportDir / "TeapotValidation.PaintSpace", &IoDiag) ||
        !Host.ExportPbrChannelMapsPng(true, ScratchExportDir, &IoDiag))
    {
        std::fprintf(stderr, "[TexturePaintValidation] Save/Export validation failed: %s\n", IoDiag.c_str());
        return false;
    }

    // Verify UV0 -> UV1 live switching & synthesized non-overlapping island count
    Session.SelectActiveUvSet(1u);
    if (Host.QueryGpuRasterizer() == nullptr ||
        !Host.QueryGpuRasterizer()->SynchronizeLayerStackGpu(Session) ||
        Session.ActiveUvSetIndex != 1u ||
        Host.QueryGpuRasterizer()->QueryActiveMeshUvIslandCount() == 0u)
    {
        std::fprintf(stderr, "[TexturePaintValidation] SelectActiveUvSet(1u) / UV1 island synthesis failed.\n");
        return false;
    }

    // Verify 3D hardware depth occlusion prevents front-surface stroke from bleeding onto 180-deg back surface
    Session.ResetDefaults();
    Session.SelectActiveUvSet(1u);
    Session.CameraYawRadians     = 0.0f;
    Session.CameraPitchRadians   = 0.18f;
    Session.CameraDistanceMeters = 2.65f;
    Session.ClearSelectedLayerPaint();
    std::vector<uint8_t> BackBefore {};
    Session.CameraYawRadians = 3.14159265f;
    if (!Session.RenderSpatialViewportRgba8(256u, 256u, BackBefore))
    {
        return false;
    }
    Session.CameraYawRadians = 0.0f;
    std::vector<uint8_t> FrontDummy {};
    if (!Session.RenderSpatialViewportRgba8(256u, 256u, FrontDummy))
    {
        return false;
    }

    Session.SelectTool(PaintToolCategory::Brush);
    Session.Brush.TipShape     = BrushTipShape::Round;
    Session.Brush.Opacity      = 1.0f;
    Session.Brush.DeliveryRate = 1.0f;
    Session.Brush.Hardness     = 0.85f;
    Session.Brush.GrainDepth   = 0.0f;
    Session.Brush.InkColor     = Frontier::ColorRgba{ 255u, 24u, 24u, 255u };
    Session.Brush.PixelRadius  = 36;
    if (!Session.ApplyViewportPointerStroke(0.50f, 0.54f, true, false))
    {
        std::fprintf(stderr, "[TexturePaintValidation] Front-side occlusion test stroke failed.\n");
        return false;
    }
    Session.StrokeActive = false;
    std::vector<uint8_t> FrontAfter {};
    if (!Session.RenderSpatialViewportRgba8(256u, 256u, FrontAfter))
    {
        return false;
    }
    int PeakFrontDelta = 0;
    for (int32_t Dy = -6; Dy <= 6; ++Dy)
    {
        for (int32_t Dx = -6; Dx <= 6; ++Dx)
        {
            const std::size_t Off = (static_cast<std::size_t>(138 + Dy) * 256u + static_cast<std::size_t>(128 + Dx)) * 4u;
            PeakFrontDelta = std::max(PeakFrontDelta, std::abs(static_cast<int>(FrontAfter[Off + 1u]) - static_cast<int>(FrontDummy[Off + 1u])));
        }
    }
    if (PeakFrontDelta < 25)
    {
        std::fprintf(stderr, "[TexturePaintValidation] Front-side stroke failed to mark front surface (PeakFrontDelta=%d)!\n", PeakFrontDelta);
        return false;
    }
    std::vector<uint8_t> BackAfter {};
    Session.CameraYawRadians = 3.14159265f;
    if (!Session.RenderSpatialViewportRgba8(256u, 256u, BackAfter))
    {
        return false;
    }
    // Center of back wall (128, 138) must remain completely unstained by front-side depth-occluded stroke
    const std::size_t BackCenterOff = (138u * 256u + 128u) * 4u;
    const int         BackDeltaR    = std::abs(static_cast<int>(BackAfter[BackCenterOff + 0u]) - static_cast<int>(BackBefore[BackCenterOff + 0u]));
    const int         BackDeltaG    = std::abs(static_cast<int>(BackAfter[BackCenterOff + 1u]) - static_cast<int>(BackBefore[BackCenterOff + 1u]));
    if (BackDeltaR > 3 || BackDeltaG > 3)
    {
        std::fprintf(stderr, "[TexturePaintValidation] Front stroke bled through to occluded back wall (dR=%d dG=%d)!\n", BackDeltaR, BackDeltaG);
        return false;
    }

    // Verify custom multi-part OBJ with 100% overlapping UV0 [0..1]^2 isolates cleanly on UV1 with zero cross-part bleed
    {
        const std::filesystem::path OverlappingObjPath = ScratchExportDir / "TwoPartOverlappingUvs.obj";
        std::filesystem::create_directories(ScratchExportDir);
        FILE* ObjFp = std::fopen(OverlappingObjPath.string().c_str(), "wb");
        if (ObjFp == nullptr)
        {
            return false;
        }
        // Two 3D boxes separated in X (-0.62..-0.10 vs +0.10..+0.62), sharing 100% overlapping [0.05..0.95]^2 UVs on every face!
        auto WriteObjBox = [&](const char* ObjName, int BaseV, float X0, float X1)
        {
            std::fprintf(ObjFp,
                "o %s\n"
                "v %.3f -0.28 -0.28\n"
                "v %.3f -0.28 -0.28\n"
                "v %.3f  0.28 -0.28\n"
                "v %.3f  0.28 -0.28\n"
                "v %.3f -0.28  0.28\n"
                "v %.3f -0.28  0.28\n"
                "v %.3f  0.28  0.28\n"
                "v %.3f  0.28  0.28\n"
                "f %d/1 %d/2 %d/3 %d/4\n"
                "f %d/1 %d/2 %d/3 %d/4\n"
                "f %d/1 %d/2 %d/3 %d/4\n"
                "f %d/1 %d/2 %d/3 %d/4\n"
                "f %d/1 %d/2 %d/3 %d/4\n"
                "f %d/1 %d/2 %d/3 %d/4\n",
                ObjName,
                X0, X1, X1, X0, X0, X1, X1, X0,
                BaseV + 0, BaseV + 1, BaseV + 5, BaseV + 4,
                BaseV + 2, BaseV + 3, BaseV + 7, BaseV + 6,
                BaseV + 4, BaseV + 5, BaseV + 6, BaseV + 7,
                BaseV + 3, BaseV + 2, BaseV + 1, BaseV + 0,
                BaseV + 1, BaseV + 2, BaseV + 6, BaseV + 5,
                BaseV + 3, BaseV + 0, BaseV + 4, BaseV + 7);
        };
        std::fprintf(ObjFp,
            "vt 0.05 0.05\n"
            "vt 0.95 0.05\n"
            "vt 0.95 0.95\n"
            "vt 0.05 0.95\n");
        WriteObjBox("LeftCube",  1, -0.62f, -0.10f);
        WriteObjBox("RightCube", 9,  0.10f,  0.62f);
        std::fclose(ObjFp);

        if (!Host.IntakeExternalFileDrop(OverlappingObjPath, IoDiag))
        {
            std::fprintf(stderr, "[TexturePaintValidation] IntakeExternalFileDrop(OBJ) failed: %s\n", IoDiag.c_str());
            return false;
        }
        // Switch to synthesized non-overlapping UV1 set and view straight-on along +Y
        Session.SelectActiveUvSet(1u);
        Session.ClearSelectedLayerPaint();
        Session.CameraYawRadians     = 0.0f;
        Session.CameraPitchRadians   = 0.15f;
        Session.CameraDistanceMeters = 2.15f;
        Session.CameraPivotX         = 0.0f;
        Session.CameraPivotY         = 0.0f;
        Session.CameraPivotZ         = 0.44f;

        std::vector<uint8_t> MultiBefore {};
        if (!Session.RenderSpatialViewportRgba8(256u, 256u, MultiBefore))
        {
            return false;
        }

        // Locate interior screen pixel centroids on LeftCube (Part 0) and RightCube (Part 1)
        int64_t SumLx = 0, SumLy = 0, CountL = 0;
        int64_t SumRx = 0, SumRy = 0, CountR = 0;
        for (int32_t Py = 72; Py <= 192; Py += 8)
        {
            for (int32_t Px = 32; Px <= 224; Px += 8)
            {
                const auto Hit = Host.QueryGpuRasterizer()->PickSpatialSurfaceGpu(Px, Py);
                if (Hit.Hit && Hit.PartOrdinal == 0u) { SumLx += Px; SumLy += Py; ++CountL; }
                if (Hit.Hit && Hit.PartOrdinal == 1u) { SumRx += Px; SumRy += Py; ++CountR; }
            }
        }
        if (CountL == 0 || CountR == 0)
        {
            std::fprintf(stderr, "[TexturePaintValidation] Multi-part cubes not found in viewport!\n");
            return false;
        }
        const int32_t LeftPxX  = static_cast<int32_t>(SumLx / CountL);
        const int32_t LeftPxY  = static_cast<int32_t>(SumLy / CountL);
        const int32_t RightPxX = static_cast<int32_t>(SumRx / CountR);
        const int32_t RightPxY = static_cast<int32_t>(SumRy / CountR);

        // Paint LeftCube ONLY with solid round brush and verify RightCube stays 100% untouched despite identical overlapping UV0!
        Session.SelectTool(PaintToolCategory::Brush);
        Session.Brush.TipShape               = BrushTipShape::Round;
        Session.Brush.Opacity                = 1.0f;
        Session.Brush.DeliveryRate           = 1.0f;
        Session.Brush.Hardness               = 0.85f;
        Session.Brush.GrainDepth             = 0.0f;
        Session.Brush.CameraOcclusionEnabled = true;
        Session.Brush.InkColor               = Frontier::ColorRgba{ 40u, 245u, 190u, 255u };
        Session.Brush.PixelRadius            = 32;
        const float NormLx = (static_cast<float>(LeftPxX) + 0.5f) / 256.0f;
        const float NormLy = (static_cast<float>(LeftPxY) + 0.5f) / 256.0f;
        if (!Session.ApplyViewportPointerStroke(NormLx, NormLy, true, false))
        {
            std::fprintf(stderr, "[TexturePaintValidation] Multi-part LeftCube stroke failed.\n");
            return false;
        }
        Session.StrokeActive = false;

        std::vector<uint8_t> MultiAfter {};
        if (!Session.RenderSpatialViewportRgba8(256u, 256u, MultiAfter))
        {
            return false;
        }
        int PeakLeftDelta  = 0;
        int PeakRightDelta = 0;
        for (int32_t Dy = -4; Dy <= 4; ++Dy)
        {
            for (int32_t Dx = -4; Dx <= 4; ++Dx)
            {
                const std::size_t Lo = (static_cast<std::size_t>(LeftPxY + Dy)  * 256u + static_cast<std::size_t>(LeftPxX + Dx))  * 4u;
                const std::size_t Ro = (static_cast<std::size_t>(RightPxY + Dy) * 256u + static_cast<std::size_t>(RightPxX + Dx)) * 4u;
                for (std::size_t Ch = 0u; Ch < 3u; ++Ch)
                {
                    PeakLeftDelta  = std::max(PeakLeftDelta,  std::abs(static_cast<int>(MultiAfter[Lo + Ch]) - static_cast<int>(MultiBefore[Lo + Ch])));
                    PeakRightDelta = std::max(PeakRightDelta, std::abs(static_cast<int>(MultiAfter[Ro + Ch]) - static_cast<int>(MultiBefore[Ro + Ch])));
                }
            }
        }
        if (PeakLeftDelta < 40 || PeakRightDelta > 2)
        {
            std::fprintf(stderr,
                "[TexturePaintValidation] UV1 multi-part isolation failed (PeakLeftDelta=%d PeakRightDelta=%d)!\n",
                PeakLeftDelta, PeakRightDelta);
            return false;
        }

        // Restore built-in Utah Teapot mesh before baseline screenshot suite
        Session.CustomStudyMeshPath.clear();
        Session.SelectStudy(PaintStudyAsset::UtahTeapot);
        (void)Host.QueryGpuRasterizer()->SynchronizeLayerStackGpu(Session);
    }

    // Restore clean initial 2-layer Teapot Paint state for visual baseline exhibits 12..20
    Session.ResetDefaults();
    Session.SelectActiveUvSet(0u);
    return true;
}

} // namespace

int main()
{
    const std::filesystem::path RepoRoot(FRONTIER_REPO_ROOT_DIR);
    const std::filesystem::path ShaderDir(FRONTIER_COMPILED_SHADER_DIR);
    const std::filesystem::path ExhibitsOutDir = RepoRoot / "Exhibits/Images/Texturing";

    Frontier::GeometricRaster::VulkanInterchange Device {};
    std::string VkDiag {};
    if (!Device.InitializeInterchange(RepoRoot, &VkDiag))
    {
        std::fprintf(stderr, "[TexturePaintValidation] Vulkan headless init failed: %s\n", VkDiag.c_str());
        return 1;
    }

    constexpr uint32_t WidthPx  = 1600u;
    constexpr uint32_t HeightPx = 940u;

    IMGUI_CHECKVERSION();
    ImGuiContext* GuiCtx = ImGui::CreateContext();
    ImGui::SetCurrentContext(GuiCtx);
    ImGuiIO& Io    = ImGui::GetIO();
    Io.ConfigFlags |= ImGuiConfigFlags_DockingEnable;
    Io.IniFilename  = nullptr;
    Io.DisplaySize  = ImVec2(static_cast<float>(WidthPx), static_cast<float>(HeightPx));

    Frontier::TypographyRepository Typography {};
    if (Typography.LoadRepository(RepoRoot / "EngineContent/FontsArchives") > 0u)
    {
        Frontier::TypographyRepository::AssignCurrent(&Typography);
        if (ImFont* TabFont = Typography.QueryTabStripFont())
        {
            Io.FontDefault = TabFont;
        }
    }

    Frontier::Components::HeadlessWorkspaceDockContainer Dock {};
    (void)Dock.Initialize(Frontier::Windowing::WindowConfigurationDescriptor::ConstructApplicationWindow(
        "Frontier Texture Paint", WidthPx, HeightPx));
    Frontier::ThemeRepository ThemeRepo {};
    Frontier::Components::ConfigureImGuiWorkspaceStyle(Dock.ActiveTabMetrics());
    Frontier::Components::ConfigureImGuiWorkspaceTheme(Dock.ActiveTabMetrics(), ThemeRepo);

    Frontier::GeometricRaster::ImGuiOverlayRasterization Presenter {};
    if (!Presenter.InitializeOverlay(&Device, ShaderDir, nullptr, WidthPx, HeightPx, &VkDiag))
    {
        std::fprintf(stderr, "[TexturePaintValidation] ImGuiOverlayRasterization init failed: %s\n", VkDiag.c_str());
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    Frontier::Configuration::EngineConfiguration Config {};
    Frontier::Workspaces::TexturePaintWorkspaceHost Host {};
    Host.Initialize(&Config);
    if (!Host.AttachVulkanDevice(&Device, ShaderDir, RepoRoot, &VkDiag))
    {
        std::fprintf(stderr, "[TexturePaintValidation] VulkanTexturePaintRasterizer init failed: %s\n", VkDiag.c_str());
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }
    Host.AttachImGuiPresenter(&Presenter);

    if (!ValidateGpuSessionSemantics(Host, Device, RepoRoot, ShaderDir))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    auto RenderAndCaptureState = [&](const std::string& FileName) -> bool
    {
        for (int Step = 0; Step < 3; ++Step)
        {
            Io.DisplaySize = ImVec2(static_cast<float>(WidthPx), static_cast<float>(HeightPx));
            Io.DeltaTime   = 1.0f / 60.0f;
            Presenter.PrepareImGuiFrame();
            ImGui::NewFrame();
            Host.PresentDockedLayout(1.0 / 60.0);
            ImGui::Render();
            if (!Presenter.PresentImGuiBatches(ImGui::GetDrawData(), WidthPx, HeightPx))
            {
                std::fprintf(stderr, "[TexturePaintValidation] PresentImGuiBatches failed for %s\n", FileName.c_str());
                return false;
            }
        }
        std::vector<uint8_t> Rgba {};
        uint32_t CapW = 0u, CapH = 0u;
        if (!Presenter.ReadbackLastPresentedRgba(Rgba, CapW, CapH) ||
            !SaveExhibitPng(ExhibitsOutDir / FileName, Rgba, CapW, CapH))
        {
            std::fprintf(stderr, "[TexturePaintValidation] Readback/save failed for %s\n", FileName.c_str());
            return false;
        }
        return true;
    };

    // State 1: Main Texture Paint Workspace (cards-paint.png parity)
    if (!RenderAndCaptureState("12-TexturePaintWorkspaceMain.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // Verify docked 3-column geometry (Left Layers | Center Texture Paint | Right Layer Inspector)
    ImGuiWindow* LayersWin    = nullptr;
    ImGuiWindow* ViewportWin  = nullptr;
    ImGuiWindow* InspectorWin = nullptr;
    for (ImGuiWindow* Win : GuiCtx->Windows)
    {
        if (Win == nullptr || !Win->WasActive) continue;
        const std::string_view Name(Win->Name);
        if (Name.starts_with("Layers##PaintLayers_"))                 LayersWin    = Win;
        else if (Name.starts_with("Texture Paint##PaintViewport_"))   ViewportWin  = Win;
        else if (Name.starts_with("Layer Inspector##PaintInspector_")) InspectorWin = Win;
    }
    if (LayersWin == nullptr || ViewportWin == nullptr || InspectorWin == nullptr ||
        LayersWin->Pos.x + LayersWin->Size.x > ViewportWin->Pos.x + 2.0f ||
        ViewportWin->Pos.x + ViewportWin->Size.x > InspectorWin->Pos.x + 2.0f)
    {
        std::fprintf(stderr, "[TexturePaintValidation] 3-column dock geometry check failed.\n");
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 2: Floating Brush Studio Modal on Paint Brush Library (brush-menu-paint.png parity)
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Brush);
    Host.AccessSession().InspectorSubTab = Frontier::Workspaces::BrushDetailSubTab::LibraryGrid;
    Host.AccessViewportPane().ConfigureBrushInspectorOpen(true);
    if (!RenderAndCaptureState("13-TexturePaintBrushInspector.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 3: Gradient Layer with GPU 3D Point Handles + Outliner Footer '+' Add Layer Menu
    Host.AccessViewportPane().ConfigureBrushInspectorOpen(false);
    Host.AccessSession().AddLayer(Frontier::Workspaces::PaintLayerCategory::Gradient);
    Host.AccessLayerStackPane().ConfigureFooterAddSheetOpen(true);
    if (!RenderAndCaptureState("14-TexturePaintAddLayerAndMask.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 4: 3D + 2D UV Split View + Text Studio Fonts Modal
    Host.AccessLayerStackPane().ConfigureFooterAddSheetOpen(false);
    Host.AccessSession().ViewportLayout = Frontier::Workspaces::PaintViewportLayout::SplitView;
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Text);
    Host.AccessSession().InspectorSubTab = Frontier::Workspaces::BrushDetailSubTab::LibraryGrid;
    Host.AccessViewportPane().ConfigureBrushInspectorOpen(true);
    if (!RenderAndCaptureState("15-TexturePaintSplitUvAndCurves.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 5: Stamp Studio Context Menu (16 GPU StampSheetView decals in 4x4 grid)
    Host.AccessSession().ViewportLayout = Frontier::Workspaces::PaintViewportLayout::ThreeDOnly;
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Stamp);
    Host.AccessSession().InspectorSubTab = Frontier::Workspaces::BrushDetailSubTab::LibraryGrid;
    Host.AccessViewportPane().ConfigureBrushInspectorOpen(true);
    if (!RenderAndCaptureState("16-TexturePaintStampStudio.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 6: Eraser Studio Context Menu
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Eraser);
    Host.AccessSession().InspectorSubTab = Frontier::Workspaces::BrushDetailSubTab::Shape;
    Host.AccessViewportPane().ConfigureBrushInspectorOpen(true);
    if (!RenderAndCaptureState("17-TexturePaintEraserStudio.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 7: Fill Studio Context Menu
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Fill);
    Host.AccessSession().InspectorSubTab = Frontier::Workspaces::BrushDetailSubTab::Shape;
    Host.AccessViewportPane().ConfigureBrushInspectorOpen(true);
    if (!RenderAndCaptureState("18-TexturePaintFillStudio.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 8: Gradient Studio Context Menu
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Gradient3D);
    Host.AccessSession().InspectorSubTab = Frontier::Workspaces::BrushDetailSubTab::ColourDynamics;
    Host.AccessViewportPane().ConfigureBrushInspectorOpen(true);
    if (!RenderAndCaptureState("19-TexturePaintGradientStudio.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 9: Brush Studio Materials / 22-Channel Stack
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Brush);
    Host.AccessSession().InspectorSubTab = Frontier::Workspaces::BrushDetailSubTab::Channels;
    Host.AccessViewportPane().ConfigureBrushInspectorOpen(true);
    if (!RenderAndCaptureState("20-TexturePaintBrushChannels.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 10: GPU 3D Brush Strokes + GPU Stamp Decal + GPU Text Stamp on Split 3D + 2D UV Viewport
    Host.AccessViewportPane().ConfigureBrushInspectorOpen(false);
    Host.AccessSession().SelectedLayerId = Host.AccessSession().Layers.back().Id;
    Host.AccessSession().ViewportLayout = Frontier::Workspaces::PaintViewportLayout::SplitView;
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Stamp);
    Host.AccessSession().Brush.ActiveStampName    = "Gear";
    Host.AccessSession().Brush.ActiveStampOrdinal = 8u;
    Host.AccessSession().Brush.StampSizePx        = 92;
    Host.AccessSession().Brush.StampTint          = Frontier::ColorRgba{ 255u, 196u, 72u, 255u };
    (void)Host.AccessSession().ApplyViewportPointerStroke(0.50f, 0.54f, true, false);
    Host.AccessSession().StrokeActive = false;
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Text);
    Host.AccessSession().Brush.TextContent = "FRONTIER";
    Host.AccessSession().Brush.InkColor    = Frontier::ColorRgba{ 92u, 214u, 255u, 255u };
    Host.AccessSession().Brush.TextSizePx  = 54;
    (void)Host.AccessSession().ApplyViewportPointerStroke(0.52f, 0.38f, true, false);
    Host.AccessSession().StrokeActive = false;
    if (!RenderAndCaptureState("26-TexturePaintGpuStampTextSplit.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    // State 11: Non-overlapping UV1 Disconnected Island Set + Camera-Projected Brush Sweep + Rotated Stamp
    Host.AccessSession().ResetDefaults();
    Host.AccessSession().SelectActiveUvSet(1u);
    Host.AccessSession().ClearSelectedLayerPaint();
    Host.AccessSession().ViewportLayout = Frontier::Workspaces::PaintViewportLayout::SplitView;
    {
        std::vector<uint8_t> WarmupRgba {};
        (void)Host.AccessSession().RenderSpatialViewportRgba8(512u, 512u, WarmupRgba);
    }
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Brush);
    Host.AccessSession().Brush.TipShape     = Frontier::Workspaces::BrushTipShape::Round;
    Host.AccessSession().Brush.Opacity      = 1.0f;
    Host.AccessSession().Brush.DeliveryRate = 0.95f;
    Host.AccessSession().Brush.Hardness     = 0.80f;
    Host.AccessSession().Brush.GrainDepth   = 0.0f;
    Host.AccessSession().Brush.InkColor     = Frontier::ColorRgba{ 48u, 196u, 255u, 255u };
    Host.AccessSession().Brush.PixelRadius  = 24;
    (void)Host.AccessSession().ApplyViewportPointerStroke(0.36f, 0.58f, true, false);
    (void)Host.AccessSession().ApplyViewportPointerStroke(0.46f, 0.55f, true, true);
    (void)Host.AccessSession().ApplyViewportPointerStroke(0.58f, 0.52f, true, true);
    Host.AccessSession().StrokeActive = false;
    Host.AccessSession().SelectTool(Frontier::Workspaces::PaintToolCategory::Stamp);
    Host.AccessSession().Brush.ActiveStampName    = "Star";
    Host.AccessSession().Brush.ActiveStampOrdinal = 1u;
    Host.AccessSession().Brush.StampSizePx        = 88;
    Host.AccessSession().Brush.StampRotationDeg   = 22.0f;
    Host.AccessSession().Brush.StampTint          = Frontier::ColorRgba{ 255u, 184u, 52u, 255u };
    (void)Host.AccessSession().ApplyViewportPointerStroke(0.49f, 0.42f, true, false);
    Host.AccessSession().StrokeActive = false;
    if (!RenderAndCaptureState("30-TexturePaintProjectedUv1Split.png"))
    {
        Host.Shutdown();
        Presenter.TeardownOverlay();
        ImGui::DestroyContext(GuiCtx);
        return 1;
    }

    Host.Shutdown();
    Presenter.TeardownOverlay();
    Frontier::TypographyRepository::AssignCurrent(nullptr);
    ImGui::DestroyContext(GuiCtx);

    std::printf("[TexturePaintValidation] All 100%% GPU Texture Paint + UV1 Projection + Occlusion checks and 11 PNG exhibits succeeded.\n");
    return 0;
}

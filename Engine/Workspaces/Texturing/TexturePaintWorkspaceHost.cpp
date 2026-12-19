/*==========================================================================================================================================
                                                   TEXTUREPAINTWORKSPACEHOST.CPP
==========================================================================================================================================*/
// 🧩 Implementation of TexturePaintWorkspaceHost: 3-column GPU studio dock, Vulkan 1.3 + .slang VulkanTexturePaintRasterizer binding,
//    .PaintSpace / .TextureSpace / PBR PNG export & load, ContentBrowser integration, and GPU Stamp / Pattern / Baking bridges.

#include "Engine/Workspaces/Texturing/TexturePaintWorkspaceHost.h"

#include "Engine/Codecs/LosslessPngEncoder.h"
#include "Engine/Codecs/TextureCodec.h"

#define STB_IMAGE_STATIC
#define STB_IMAGE_IMPLEMENTATION
#include <stb_image.h>

#include <imgui.h>
#include <imgui_internal.h>

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <sstream>
#include <vector>

namespace Frontier::Workspaces
{

namespace
{

[[nodiscard]] std::string NormalizeLowerSuffix(const std::filesystem::path& FilePath)
{
    std::string Suffix = FilePath.extension().string();
    std::transform(Suffix.begin(), Suffix.end(), Suffix.begin(), [](unsigned char Ch)
    {
        return static_cast<char>(std::tolower(Ch));
    });
    return Suffix;
}

[[nodiscard]] uint16_t PackFloatToHalfBits(float Value) noexcept
{
    const float Clamped = std::clamp(Value, -65504.0f, 65504.0f);
    uint32_t Bits = 0u;
    static_assert(sizeof(Bits) == sizeof(Clamped));
    std::memcpy(&Bits, &Clamped, sizeof(Bits));

    const uint32_t Sign = (Bits >> 16u) & 0x8000u;
    int32_t        Exp  = static_cast<int32_t>((Bits >> 23u) & 0xFFu) - 127 + 15;
    uint32_t       Mant = Bits & 0x007FFFFFu;

    if (Exp <= 0)
    {
        if (Exp < -10)
        {
            return static_cast<uint16_t>(Sign);
        }
        Mant = (Mant | 0x00800000u) >> static_cast<uint32_t>(1 - Exp);
        return static_cast<uint16_t>(Sign | (Mant >> 13u));
    }
    if (Exp >= 31)
    {
        return static_cast<uint16_t>(Sign | 0x7C00u);
    }
    return static_cast<uint16_t>(Sign | (static_cast<uint32_t>(Exp) << 10u) | (Mant >> 13u));
}

[[nodiscard]] float UnpackHalfBitsToFloat(uint16_t Half) noexcept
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
            uint32_t SubMant = Mant;
            int32_t  SubExp  = -14;
            while ((SubMant & 0x0400u) == 0u)
            {
                SubMant <<= 1u;
                --SubExp;
            }
            SubMant &= 0x03FFu;
            OutBits = Sign | (static_cast<uint32_t>(SubExp + 127) << 23u) | (SubMant << 13u);
        }
    }
    else if (Exp == 31u)
    {
        OutBits = Sign | 0x7F800000u | (Mant << 13u);
    }
    else
    {
        OutBits = Sign | (static_cast<uint32_t>(static_cast<int32_t>(Exp) - 15 + 127) << 23u) | (Mant << 13u);
    }

    float Result = 0.0f;
    std::memcpy(&Result, &OutBits, sizeof(Result));
    return Result;
}

} // namespace

TexturePaintWorkspaceHost::TexturePaintWorkspaceHost()
{
    LayerStackPane.AttachSession(&Session);
    ViewportPane.AttachSession(&Session);
    InspectorPane.AttachSession(&Session);

    InspectorPane.SetOpenBrushStudioCallback([this]()
    {
        ViewportPane.ConfigureBrushInspectorOpen(true);
    });

    auto SaveHandler = [this](uint32_t Action)
    {
        std::string Diag {};
        if (Action == 0u)
        {
            (void)SavePaintSessionSnapshot({}, &Diag);
        }
        else
        {
            (void)SaveTextureSpaceToBrowser({}, &Diag);
        }
        if (!Diag.empty())
        {
            Session.StatusBanner = Diag;
        }
    };

    auto ExportHandler = [this](uint32_t Action)
    {
        std::string Diag {};
        (void)ExportPbrChannelMapsPng(Action != 0u, {}, &Diag);
        if (!Diag.empty())
        {
            Session.StatusBanner = Diag;
        }
    };

    auto ImportHandler = [this]()
    {
        if (BoundBrowserPanel != nullptr)
        {
            (void)BoundBrowserPanel->ActivateCategory(ContentCategory::All);
            BoundBrowserPanel->ConfigureShelfExtent(ContentShelfExtent::SplitHalf, false);
            Session.StatusBanner = "Select or drag Mesh / SVG / Stamp / Texture from ContentBrowser";
        }
        else
        {
            Session.StatusBanner = "Drop .obj, .gltf, .svg, .VectorSpace, .png, or .PaintSpace onto window";
        }
    };

    ViewportPane.AssignSaveActionCallback(SaveHandler);
    ViewportPane.AssignExportActionCallback(ExportHandler);
    ViewportPane.AssignImportActionCallback(ImportHandler);
    InspectorPane.AssignExportActionCallback([ExportHandler]() { ExportHandler(1u); });
    InspectorPane.AssignImportActionCallback(ImportHandler);
}

TexturePaintWorkspaceHost::~TexturePaintWorkspaceHost() noexcept
{
    Shutdown();
}

void TexturePaintWorkspaceHost::Initialize(const Configuration::EngineConfiguration* Config) noexcept
{
    if (Config != nullptr)
    {
        ActiveEngineConfig = *Config;
    }
    DockSpaceConfigured = false;
}

void TexturePaintWorkspaceHost::Shutdown() noexcept
{
    if (ActiveGpuRasterizer == &OwnedGpuRasterizer)
    {
        ActiveGpuRasterizer = nullptr;
        BindGpuRasterizerPointers();
    }
    OwnedGpuRasterizer.TeardownRasterizer();
    DockSpaceConfigured = false;
}

void TexturePaintWorkspaceHost::ConfigureLaunchPolicy(const Configuration::EngineConfiguration& Config) noexcept
{
    ActiveEngineConfig = Config;
}

void TexturePaintWorkspaceHost::ConfigureRepositoryRoot(const std::filesystem::path& RepoRoot) noexcept
{
    RepositoryRootPath = RepoRoot;
}

void TexturePaintWorkspaceHost::BindGpuRasterizerPointers() noexcept
{
    Session.AttachGpuRasterizer(ActiveGpuRasterizer);
    ViewportPane.AttachGpuRasterizer(ActiveGpuRasterizer);
    LayerStackPane.AttachGpuRasterizer(ActiveGpuRasterizer);
}

bool TexturePaintWorkspaceHost::AttachVulkanDevice(
    GeometricRaster::VulkanInterchange* TargetDevice,
    const std::filesystem::path&        CompiledShaderDirectory,
    const std::filesystem::path&        RepoRoot,
    std::string*                        OptionalDiagnostic)
{
    if (!RepoRoot.empty())
    {
        RepositoryRootPath = RepoRoot;
    }
    if (TargetDevice == nullptr || !TargetDevice->Ready())
    {
        if (OptionalDiagnostic != nullptr)
        {
            *OptionalDiagnostic = "TexturePaintWorkspaceHost::AttachVulkanDevice called with null or unready VulkanInterchange";
        }
        return false;
    }

    if (!OwnedGpuRasterizer.InitializeRasterizer(TargetDevice, CompiledShaderDirectory, RepositoryRootPath, OptionalDiagnostic))
    {
        return false;
    }

    ActiveGpuRasterizer = &OwnedGpuRasterizer;
    BindGpuRasterizerPointers();
    (void)OwnedGpuRasterizer.SynchronizeLayerStackGpu(Session);
    return true;
}

void TexturePaintWorkspaceHost::AttachExternalGpuRasterizer(GeometricRaster::VulkanTexturePaintRasterizer* ExternalRasterizer) noexcept
{
    ActiveGpuRasterizer = ExternalRasterizer;
    BindGpuRasterizerPointers();
}

void TexturePaintWorkspaceHost::AttachImGuiPresenter(GeometricRaster::ImGuiOverlayRasterization* TargetPresenter) noexcept
{
    BoundImGuiPresenter = TargetPresenter;
    ViewportPane.AttachImGuiPresenter(TargetPresenter);
    LayerStackPane.AttachImGuiPresenter(TargetPresenter);
}

void TexturePaintWorkspaceHost::AttachContentBrowserPanel(ContentBrowserPanel* TargetPanel)
{
    BoundBrowserPanel = TargetPanel;
    if (TargetPanel == nullptr)
    {
        return;
    }

    TargetPanel->ConfigureWorkspaceDomain(WorkspaceCategory::TexturePaint);

    const Rectangle2D InitialCanvasBounds = ViewportPane.QuerySpatialCanvasBounds();

    TargetPanel->ClearColourSlots();
    TargetPanel->RegisterColourSlot(ColourSlotRegistration{
        "paint.brush_ink",
        "Brush / Layer Tint",
        InitialCanvasBounds,
        nullptr,
        [this](ColorRgba AssignedRgba, const ColourSwatchEntry& Entry)
        {
            Session.Brush.InkColor = AssignedRgba;
            if (PaintLayerEntry* Sel = Session.AccessSelectedLayer())
            {
                Sel->PrimerTint = AssignedRgba;
                Sel->ChannelTints[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)] = AssignedRgba;
                Session.MarkContentModified();
            }
            Session.StatusBanner = "Applied swatch " + Entry.AliasName;
        },
        [this](ColorRgba AssignedRgba, const ColourSwatchEntry& Entry, Point2D /*DropLogicalPos*/)
        {
            Session.Brush.InkColor = AssignedRgba;
            if (PaintLayerEntry* Sel = Session.AccessSelectedLayer())
            {
                Sel->PrimerTint = AssignedRgba;
                Sel->ChannelTints[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)] = AssignedRgba;
                Session.MarkContentModified();
            }
            Session.StatusBanner = "Dropped swatch " + Entry.AliasName;
        },
    });
    TargetPanel->FocusColourSlot("paint.brush_ink");

    TargetPanel->ClearContentDropZones();
    TargetPanel->RegisterContentDropZone(ContentDropZoneRegistration{
        "paint.surface_viewport",
        "3D / UV Texture Paint Surface",
        InitialCanvasBounds,
        ContentCategory::All,
        [this](const ContentRepositoryEntry& Entry, Point2D DropLogicalPos)
        {
            ApplyBrowserContentDrop(Entry, DropLogicalPos);
        },
    });

    TargetPanel->AssignContentActivationCallback(
        [this](const ContentRepositoryEntry& Entry)
        {
            ActivateBrowserEntry(Entry);
        });
}

#if FRONTIER_EDITOR_ENABLED
void TexturePaintWorkspaceHost::AttachContentBrowser(Editor::Explorer::ContentBrowser* TargetBrowser)
{
    BoundBrowser = TargetBrowser;
    AttachContentBrowserPanel(TargetBrowser != nullptr ? &TargetBrowser->AccessPanel() : nullptr);
}
#endif

void TexturePaintWorkspaceHost::ActivateBrowserEntry(const ContentRepositoryEntry& Entry)
{
    ApplyBrowserContentDrop(Entry, ViewportPane.QuerySpatialCanvasBounds().Center());
}

void TexturePaintWorkspaceHost::ApplyBrowserContentDrop(const ContentRepositoryEntry& Entry, Point2D /*DropLogicalPos*/)
{
    if (!Entry.DiskPath.empty())
    {
        std::error_code Ec {};
        if (std::filesystem::exists(Entry.DiskPath, Ec) && !std::filesystem::is_directory(Entry.DiskPath, Ec))
        {
            std::string Diag {};
            if (IntakeExternalFileDrop(Entry.DiskPath, Diag))
            {
                return;
            }
        }
    }

    const ContentCategory Cat = static_cast<ContentCategory>(Entry.IndexHeader.CategoryCode);
    const ColorRgba EntryTint{
        Entry.IndexHeader.TintRed,
        Entry.IndexHeader.TintGreen,
        Entry.IndexHeader.TintBlue,
        255u
    };

    if (Cat == ContentCategory::Materials || Cat == ContentCategory::Textures)
    {
        Session.AddLayer(PaintLayerCategory::Material);
        if (PaintLayerEntry* Added = Session.AccessSelectedLayer())
        {
            if (!Entry.DisplayTitle.empty())
            {
                Added->Name = Entry.DisplayTitle;
            }
            Added->PrimerTint = EntryTint;
            Added->ChannelTints[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)] = EntryTint;
            const auto& PresetLabels = TexturePaintSession::QueryMaterialPresetLabels();
            for (std::size_t P = 0u; P < PresetLabels.size(); ++P)
            {
                if (Entry.DisplayTitle.find(PresetLabels[P]) != std::string::npos)
                {
                    Added->PresetIndex = static_cast<uint32_t>(P);
                    break;
                }
            }
            Session.MarkContentModified();
        }
        Session.StatusBanner = "Added material layer: " + Entry.DisplayTitle;
    }
    else if (Cat == ContentCategory::Vectors)
    {
        Session.SelectTool(PaintToolCategory::Stamp);
        Session.Brush.StampTint = EntryTint;
        Session.StatusBanner    = "Selected vector stamp: " + Entry.DisplayTitle;
    }
}

void TexturePaintWorkspaceHost::OpenBrushStudioModal(float /*AnchorX*/, float /*AnchorY*/) noexcept
{
    ViewportPane.ConfigureBrushInspectorOpen(true);
}

std::filesystem::path TexturePaintWorkspaceHost::ResolveWorkspaceTextureDirectory() const
{
    if (BoundBrowserPanel != nullptr)
    {
        const auto& Policy = BoundBrowserPanel->AccessThumbnailRepository().QueryImportPolicy();
        if (!Policy.ActiveProjectRoot.empty())
        {
            return Policy.ActiveProjectRoot / "Textures";
        }
        if (!Policy.ScratchSessionRoot.empty())
        {
            return Policy.ScratchSessionRoot / "Textures";
        }
    }
    if (!RepositoryRootPath.empty())
    {
        return RepositoryRootPath / "Saved/Textures";
    }
    return std::filesystem::current_path() / "Saved/Textures";
}

std::string TexturePaintWorkspaceHost::BuildSanitizedDocumentStem() const
{
    std::string Stem {};
    for (const char Ch : Session.DocumentName)
    {
        if (std::isalnum(static_cast<unsigned char>(Ch)) || Ch == '_' || Ch == '-')
        {
            Stem.push_back(Ch);
        }
        else if (Ch == ' ' && (Stem.empty() || Stem.back() != '_'))
        {
            Stem.push_back('_');
        }
    }
    if (Stem.empty())
    {
        Stem = "TexturePaintAsset";
    }
    return Stem;
}

bool TexturePaintWorkspaceHost::SavePaintSessionSnapshot(
    const std::filesystem::path& TargetPath,
    std::string*                 OptionalDiagnostic)
{
    std::filesystem::path OutPath = TargetPath;
    if (OutPath.empty())
    {
        OutPath = ResolveWorkspaceTextureDirectory() / (BuildSanitizedDocumentStem() + ".PaintSpace");
    }
    if (OutPath.has_parent_path())
    {
        std::error_code Ec {};
        std::filesystem::create_directories(OutPath.parent_path(), Ec);
    }

    std::ofstream Out(OutPath, std::ios::binary | std::ios::trunc);
    if (!Out)
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = "Cannot write .PaintSpace: " + OutPath.string();
        return false;
    }

    Out << "FRONTIER_PAINTSPACE_V1\n";
    Out << "DocumentName=" << Session.DocumentName << "\n";
    Out << "ResolutionPx=" << Session.ResolutionPx << "\n";
    Out << "ActiveUvSetIndex=" << Session.ActiveUvSetIndex << "\n";
    Out << "Study=" << static_cast<uint32_t>(Session.Study) << "\n";
    Out << "CustomStudyMeshPath=" << Session.CustomStudyMeshPath.string() << "\n";
    Out << "Camera=" << Session.CameraYawRadians << " " << Session.CameraPitchRadians << " " << Session.CameraDistanceMeters << "\n";
    Out << "LayerCount=" << Session.Layers.size() << "\n";
    for (const auto& Layer : Session.Layers)
    {
        Out << "Layer="
            << Layer.Id << "|"
            << static_cast<uint32_t>(Layer.Category) << "|"
            << static_cast<uint32_t>(Layer.BlendMethod) << "|"
            << Layer.Opacity << "|"
            << (Layer.Visible ? 1 : 0) << "|"
            << static_cast<uint32_t>(Layer.PrimerTint.Red) << " "
            << static_cast<uint32_t>(Layer.PrimerTint.Green) << " "
            << static_cast<uint32_t>(Layer.PrimerTint.Blue) << " "
            << static_cast<uint32_t>(Layer.PrimerTint.Alpha) << "|"
            << Layer.FillPatternMode << "|"
            << Layer.PatternRepeats << "|"
            << Layer.PresetIndex << "|"
            << static_cast<uint32_t>(Layer.WearPreset) << "|"
            << Layer.GeneratorThreshold << "|"
            << Layer.GeneratorSoftness << "|"
            << (Layer.Mask.Attached ? 1 : 0) << "|"
            << static_cast<uint32_t>(Layer.Mask.Generator) << "|"
            << Layer.Mask.Threshold << "|"
            << Layer.Mask.Softness << "|"
            << Layer.Name << "\n";
    }
    Out.flush();
    if (!Out.good())
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = "Failed flushing .PaintSpace: " + OutPath.string();
        return false;
    }

    // Also persist companion .TextureSpace in ContentBrowser when GPU rasterizer is live
    if (ActiveGpuRasterizer != nullptr && ActiveGpuRasterizer->Ready())
    {
        std::filesystem::path CompanionTexPath = OutPath;
        CompanionTexPath.replace_extension(".TextureSpace");
        (void)SaveTextureSpaceToBrowser(CompanionTexPath, nullptr);
    }

    Session.StatusBanner = "Saved " + OutPath.filename().string();
    if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = Session.StatusBanner;
    return true;
}

bool TexturePaintWorkspaceHost::LoadPaintSessionSnapshot(
    const std::filesystem::path& SourcePath,
    std::string*                 OptionalDiagnostic)
{
    std::ifstream In(SourcePath, std::ios::binary);
    if (!In)
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = "Cannot open .PaintSpace: " + SourcePath.string();
        return false;
    }

    std::string HeaderLine {};
    if (!std::getline(In, HeaderLine) || HeaderLine.find("FRONTIER_PAINTSPACE_V1") == std::string::npos)
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = "Invalid .PaintSpace header: " + SourcePath.string();
        return false;
    }

    Session.PushUndoSnapshot();
    std::vector<PaintLayerEntry> LoadedLayers {};
    std::string Line {};
    while (std::getline(In, Line))
    {
        if (!Line.empty() && Line.back() == '\r') Line.pop_back();
        if (Line.starts_with("DocumentName="))
        {
            Session.DocumentName = Line.substr(13u);
        }
        else if (Line.starts_with("ResolutionPx="))
        {
            const uint32_t Res = static_cast<uint32_t>(std::strtoul(Line.c_str() + 13u, nullptr, 10));
            if (Res >= 256u && Res <= 4096u) Session.AssignResolution(Res);
        }
        else if (Line.starts_with("ActiveUvSetIndex="))
        {
            Session.ActiveUvSetIndex = (std::strtoul(Line.c_str() + 17u, nullptr, 10) != 0ul) ? 1u : 0u;
        }
        else if (Line.starts_with("Study="))
        {
            const uint32_t Ord = static_cast<uint32_t>(std::strtoul(Line.c_str() + 6u, nullptr, 10));
            if (Ord < static_cast<uint32_t>(PaintStudyAsset::Count))
            {
                Session.Study = static_cast<PaintStudyAsset>(Ord);
            }
        }
        else if (Line.starts_with("CustomStudyMeshPath="))
        {
            Session.CustomStudyMeshPath = Line.substr(20u);
            if (!Session.CustomStudyMeshPath.empty() && ActiveGpuRasterizer != nullptr && ActiveGpuRasterizer->Ready())
            {
                (void)ActiveGpuRasterizer->ImportStudyMeshFromDisk(Session.CustomStudyMeshPath, nullptr);
            }
        }
        else if (Line.starts_with("Camera="))
        {
            std::istringstream CamStream(Line.substr(7u));
            CamStream >> Session.CameraYawRadians >> Session.CameraPitchRadians >> Session.CameraDistanceMeters;
        }
        else if (Line.starts_with("Layer="))
        {
            std::vector<std::string> Fields {};
            std::size_t Start = 6u;
            while (Start <= Line.size())
            {
                const std::size_t Bar = Line.find('|', Start);
                if (Bar == std::string::npos || Fields.size() == 16u)
                {
                    Fields.push_back(Line.substr(Start));
                    break;
                }
                Fields.push_back(Line.substr(Start, Bar - Start));
                Start = Bar + 1u;
            }
            if (Fields.size() >= 17u)
            {
                PaintLayerEntry Entry {};
                Entry.Id          = static_cast<uint32_t>(std::strtoul(Fields[0].c_str(), nullptr, 10));
                Entry.Category    = static_cast<PaintLayerCategory>(std::min<unsigned long>(std::strtoul(Fields[1].c_str(), nullptr, 10), 7ul));
                Entry.BlendMethod = static_cast<PaintBlendMethod>(std::min<unsigned long>(std::strtoul(Fields[2].c_str(), nullptr, 10), 9ul));
                Entry.Opacity     = std::clamp(std::strtof(Fields[3].c_str(), nullptr), 0.0f, 1.0f);
                Entry.Visible     = (Fields[4] != "0");

                uint32_t R = 200u, G = 200u, B = 200u, A = 255u;
                std::istringstream RgbaStream(Fields[5]);
                RgbaStream >> R >> G >> B >> A;
                Entry.PrimerTint = ColorRgba{ static_cast<uint8_t>(R), static_cast<uint8_t>(G), static_cast<uint8_t>(B), static_cast<uint8_t>(A) };
                Entry.ActiveChannels.fill(false);
                Entry.ActiveChannels[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)]    = true;
                Entry.ActiveChannels[static_cast<std::size_t>(PaintSurfaceChannel::Roughness)] = true;
                Entry.ActiveChannels[static_cast<std::size_t>(PaintSurfaceChannel::Metalness)] = true;
                Entry.ActiveChannels[static_cast<std::size_t>(PaintSurfaceChannel::Height)]    = true;
                Entry.ChannelTints.fill(Entry.PrimerTint);
                Entry.ChannelScalars.fill(0.35f);
                Entry.ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Metalness)] = 0.0f;

                Entry.FillPatternMode        = static_cast<uint32_t>(std::strtoul(Fields[6].c_str(), nullptr, 10));
                Entry.PatternRepeats         = std::max(1, static_cast<int32_t>(std::strtol(Fields[7].c_str(), nullptr, 10)));
                Entry.PresetIndex            = static_cast<uint32_t>(std::strtoul(Fields[8].c_str(), nullptr, 10));
                Entry.WearPreset             = static_cast<PaintMaskGenerator>(std::min<unsigned long>(std::strtoul(Fields[9].c_str(), nullptr, 10), 4ul));
                Entry.GeneratorThreshold     = std::strtof(Fields[10].c_str(), nullptr);
                Entry.GeneratorSoftness      = std::strtof(Fields[11].c_str(), nullptr);
                Entry.Mask.Attached          = (Fields[12] != "0");
                Entry.Mask.Enabled           = true;
                Entry.Mask.Generator         = static_cast<PaintMaskGenerator>(std::min<unsigned long>(std::strtoul(Fields[13].c_str(), nullptr, 10), 4ul));
                Entry.Mask.Threshold         = std::strtof(Fields[14].c_str(), nullptr);
                Entry.Mask.Softness          = std::strtof(Fields[15].c_str(), nullptr);
                Entry.Name                   = Fields[16];
                LoadedLayers.push_back(std::move(Entry));
            }
        }
    }

    if (!LoadedLayers.empty())
    {
        Session.Layers          = std::move(LoadedLayers);
        Session.SelectedLayerId = Session.Layers.back().Id;
    }
    ++Session.UndoEpoch;
    Session.MarkContentModified();
    Session.StatusBanner = "Loaded " + SourcePath.filename().string();
    if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = Session.StatusBanner;
    return true;
}

bool TexturePaintWorkspaceHost::SaveTextureSpaceToBrowser(
    const std::filesystem::path& TargetPath,
    std::string*                 OptionalDiagnostic)
{
    if (ActiveGpuRasterizer == nullptr || !ActiveGpuRasterizer->Ready())
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = "GPU TexturePaintRasterizer is required to export .TextureSpace";
        return false;
    }

    (void)ActiveGpuRasterizer->SynchronizeLayerStackGpu(Session);

    std::vector<uint8_t> AlbedoRgba8 {};
    uint32_t ExtentPx = 0u;
    if (!ActiveGpuRasterizer->ReadbackCompositedChannelMapRgba8(0u, AlbedoRgba8, ExtentPx) || ExtentPx == 0u)
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = "Failed reading GPU composited surface for .TextureSpace";
        return false;
    }

    std::filesystem::path OutPath = TargetPath;
    if (OutPath.empty())
    {
        OutPath = ResolveWorkspaceTextureDirectory() / (BuildSanitizedDocumentStem() + ".TextureSpace");
    }
    if (OutPath.has_parent_path())
    {
        std::error_code Ec {};
        std::filesystem::create_directories(OutPath.parent_path(), Ec);
    }

    Codecs::TextureSpaceDocumentModel Model {};
    Model.DocumentTitle     = Session.DocumentName.empty() ? "TexturePaintAsset" : Session.DocumentName;
    Model.ChannelPackLayout = "RGBA16F_Linear";
    Model.LinkedUVSpacePath = Session.CustomStudyMeshPath.empty() ? std::string("Study.UVSpace") : Session.CustomStudyMeshPath.string();
    Model.TileLayers.push_back(Codecs::TextureTileLayerEntry{ 1001u, 1u, ExtentPx });

    const std::size_t TexelCount = static_cast<std::size_t>(ExtentPx) * ExtentPx;
    const std::size_t RawBytes   = TexelCount * 4u * sizeof(uint16_t);
    const std::size_t Aligned64  = (RawBytes + 63u) & ~std::size_t(63u);
    Model.PackedTexelBytes.assign(Aligned64, 0u);
    auto* HalfDst = reinterpret_cast<uint16_t*>(Model.PackedTexelBytes.data());
    for (std::size_t I = 0u; I < TexelCount * 4u; ++I)
    {
        HalfDst[I] = PackFloatToHalfBits(static_cast<float>(AlbedoRgba8[I]) / 255.0f);
    }

    std::string CodecDiag {};
    if (!Codecs::TextureEncoder::EncodeToFile(OutPath, Model, CodecDiag))
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = CodecDiag;
        return false;
    }

    if (BoundBrowserPanel != nullptr)
    {
        std::vector<uint8_t> ThumbRgba8 {};
        (void)ActiveGpuRasterizer->RenderSpatialViewport(128u, 128u, Session, &ThumbRgba8);
        (void)BoundBrowserPanel->AccessThumbnailRepository().RegisterOrUpdateProjectEntry(
            Model.DocumentTitle,
            ContentCategory::Textures,
            Session.Brush.InkColor,
            OutPath,
            ThumbRgba8);
    }

    Session.StatusBanner = "Saved " + OutPath.filename().string();
    if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = Session.StatusBanner;
    return true;
}

bool TexturePaintWorkspaceHost::ExportPbrChannelMapsPng(
    bool                         ExportAllMaps,
    const std::filesystem::path& TargetDirectory,
    std::string*                 OptionalDiagnostic)
{
    if (ActiveGpuRasterizer == nullptr || !ActiveGpuRasterizer->Ready())
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = "GPU TexturePaintRasterizer is required for PNG export";
        return false;
    }

    (void)ActiveGpuRasterizer->SynchronizeLayerStackGpu(Session);

    std::filesystem::path OutDir = TargetDirectory.empty() ? ResolveWorkspaceTextureDirectory() : TargetDirectory;
    std::error_code Ec {};
    std::filesystem::create_directories(OutDir, Ec);

    const std::string Stem = BuildSanitizedDocumentStem();
    struct ExportPassSpec { uint32_t MapSelector; const char* Suffix; };
    constexpr std::array<ExportPassSpec, 4u> Passes {{
        { 0u, "_BaseColor.png"            },
        { 1u, "_Normal.png"               },
        { 2u, "_RoughMetalHeight.png"     },
        { 3u, "_EmissiveCoat.png"         },
    }};

    const std::size_t PassCount = ExportAllMaps ? Passes.size() : 1u;
    uint32_t ExportedCount = 0u;
    std::filesystem::path PrimaryPngPath {};

    for (std::size_t P = 0u; P < PassCount; ++P)
    {
        std::vector<uint8_t> Rgba8 {};
        uint32_t ExtentPx = 0u;
        if (!ActiveGpuRasterizer->ReadbackCompositedChannelMapRgba8(Passes[P].MapSelector, Rgba8, ExtentPx) || ExtentPx == 0u)
        {
            continue;
        }
        const std::filesystem::path FilePath = OutDir / (Stem + Passes[P].Suffix);
        if (Codecs::WriteLosslessRgba8PngFile(FilePath, ExtentPx, ExtentPx, Rgba8))
        {
            if (PrimaryPngPath.empty()) PrimaryPngPath = FilePath;
            ++ExportedCount;
        }
    }

    if (ExportedCount == 0u)
    {
        if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = "Failed exporting PBR PNG map(s)";
        return false;
    }

    if (BoundBrowserPanel != nullptr && !PrimaryPngPath.empty())
    {
        std::vector<uint8_t> ThumbRgba8 {};
        (void)ActiveGpuRasterizer->RenderSpatialViewport(128u, 128u, Session, &ThumbRgba8);
        (void)BoundBrowserPanel->AccessThumbnailRepository().RegisterOrUpdateProjectEntry(
            Session.DocumentName + " (PBR)",
            ContentCategory::Textures,
            Session.Brush.InkColor,
            PrimaryPngPath,
            ThumbRgba8);
    }

    Session.StatusBanner = ExportAllMaps
        ? ("Exported " + std::to_string(ExportedCount) + " PBR PNG maps")
        : ("Exported " + PrimaryPngPath.filename().string());
    if (OptionalDiagnostic != nullptr) *OptionalDiagnostic = Session.StatusBanner;
    return true;
}

bool TexturePaintWorkspaceHost::IntakeExternalFileDrop(
    const std::filesystem::path& DroppedPath,
    std::string&                 OutDiagnostic)
{
    std::error_code Ec {};
    if (!std::filesystem::exists(DroppedPath, Ec) || std::filesystem::is_directory(DroppedPath, Ec))
    {
        OutDiagnostic = "Dropped path does not exist: " + DroppedPath.string();
        return false;
    }

    const std::string Ext = NormalizeLowerSuffix(DroppedPath);
    if (Ext == ".paintspace")
    {
        return LoadPaintSessionSnapshot(DroppedPath, &OutDiagnostic);
    }

    if (Ext == ".texturespace")
    {
        Codecs::TextureSpaceDocumentModel Model {};
        if (!Codecs::TextureDecoder::DecodeFromFile(DroppedPath, Model, OutDiagnostic))
        {
            return false;
        }
        if (!Model.TileLayers.empty() && ActiveGpuRasterizer != nullptr && ActiveGpuRasterizer->Ready())
        {
            const uint32_t W = Model.TileLayers.front().ResolutionWidth;
            const std::size_t TexelCount = static_cast<std::size_t>(W) * W;
            if (W > 0u && Model.PackedTexelBytes.size() >= TexelCount * 4u * sizeof(uint16_t))
            {
                std::vector<uint8_t> Rgba8(TexelCount * 4u, 255u);
                const auto* HalfSrc = reinterpret_cast<const uint16_t*>(Model.PackedTexelBytes.data());
                for (std::size_t I = 0u; I < TexelCount * 4u; ++I)
                {
                    Rgba8[I] = static_cast<uint8_t>(std::lround(std::clamp(UnpackHalfBitsToFloat(HalfSrc[I]), 0.0f, 1.0f) * 255.0f));
                }
                Session.AddLayer(PaintLayerCategory::Paint);
                if (PaintLayerEntry* Added = Session.AccessSelectedLayer())
                {
                    Added->Name = DroppedPath.stem().string();
                }
                (void)ActiveGpuRasterizer->SynchronizeLayerStackGpu(Session);
                (void)ActiveGpuRasterizer->UploadImportedBaseAlbedoRgba8(Rgba8.data(), W, W, 0u);
                Session.MarkContentModified();
            }
        }
        Session.StatusBanner = "Imported " + DroppedPath.filename().string();
        OutDiagnostic        = Session.StatusBanner;
        return true;
    }

    if (Ext == ".obj" || Ext == ".gltf" || Ext == ".glb" || Ext == ".ply" || Ext == ".facet")
    {
        if (ActiveGpuRasterizer == nullptr || !ActiveGpuRasterizer->Ready())
        {
            OutDiagnostic = "GPU rasterizer required for custom 3D mesh import";
            return false;
        }
        if (!ActiveGpuRasterizer->ImportStudyMeshFromDisk(DroppedPath, &OutDiagnostic))
        {
            return false;
        }
        Session.CustomStudyMeshPath = DroppedPath.string();
        Session.DocumentName        = DroppedPath.stem().string() + " Paint";
        Session.MarkContentModified();
        Session.StatusBanner        = "Imported 3D mesh: " + DroppedPath.filename().string();
        OutDiagnostic               = Session.StatusBanner;
        return true;
    }

    if (Ext == ".svg" || Ext == ".vectorspace")
    {
        if (ActiveGpuRasterizer == nullptr || !ActiveGpuRasterizer->Ready())
        {
            OutDiagnostic = "GPU rasterizer required for vector stamp/pattern import";
            return false;
        }
        const PaintLayerEntry* Sel = Session.InspectSelectedLayer();
        const bool AsPattern = (Session.ActiveTool == PaintToolCategory::Fill) ||
                               (Sel != nullptr && Sel->Category == PaintLayerCategory::Fill);
        if (AsPattern)
        {
            if (!ActiveGpuRasterizer->LoadCustomPatternFromVectorOrSvgFile(DroppedPath, &OutDiagnostic))
            {
                return false;
            }
            Session.Brush.UseCustomGpuPattern = true;
            Session.Brush.CustomPatternTitle  = DroppedPath.stem().string();
            if (PaintLayerEntry* MutSel = Session.AccessSelectedLayer())
            {
                if (MutSel->Category == PaintLayerCategory::Fill)
                {
                    MutSel->UseCustomPattern = true;
                }
            }
            Session.MarkContentModified();
            Session.StatusBanner = "Loaded GPU vector pattern: " + DroppedPath.filename().string();
        }
        else
        {
            if (!ActiveGpuRasterizer->LoadCustomStampFromVectorOrSvgFile(DroppedPath, &OutDiagnostic))
            {
                return false;
            }
            Session.SelectTool(PaintToolCategory::Stamp);
            Session.Brush.UseCustomGpuStamp = true;
            Session.Brush.CustomStampTitle  = DroppedPath.stem().string();
            Session.StatusBanner            = "Loaded GPU vector stamp: " + DroppedPath.filename().string();
        }
        OutDiagnostic = Session.StatusBanner;
        return true;
    }

    if (Ext == ".png" || Ext == ".jpg" || Ext == ".jpeg" || Ext == ".bmp")
    {
        if (ActiveGpuRasterizer == nullptr || !ActiveGpuRasterizer->Ready())
        {
            OutDiagnostic = "GPU rasterizer required for image stamp/pattern import";
            return false;
        }
        int ImgW = 0, ImgH = 0, Channels = 0;
        stbi_uc* Decoded = stbi_load(DroppedPath.string().c_str(), &ImgW, &ImgH, &Channels, 4);
        if (Decoded == nullptr || ImgW <= 0 || ImgH <= 0)
        {
            OutDiagnostic = "Failed decoding image: " + DroppedPath.string();
            return false;
        }
        const bool AsPattern = (Session.ActiveTool == PaintToolCategory::Fill);
        bool Uploaded = false;
        if (AsPattern)
        {
            Uploaded = ActiveGpuRasterizer->UploadCustomPatternRgba8(
                Decoded, static_cast<uint32_t>(ImgW), static_cast<uint32_t>(ImgH), DroppedPath.stem().string());
            if (Uploaded)
            {
                Session.Brush.UseCustomGpuPattern = true;
                Session.Brush.CustomPatternTitle  = DroppedPath.stem().string();
                if (PaintLayerEntry* MutSel = Session.AccessSelectedLayer())
                {
                    if (MutSel->Category == PaintLayerCategory::Fill) MutSel->UseCustomPattern = true;
                }
                Session.MarkContentModified();
                Session.StatusBanner = "Loaded GPU image pattern: " + DroppedPath.filename().string();
            }
        }
        else
        {
            Uploaded = ActiveGpuRasterizer->UploadCustomStampRgba8(
                Decoded, static_cast<uint32_t>(ImgW), static_cast<uint32_t>(ImgH), DroppedPath.stem().string());
            if (Uploaded)
            {
                Session.SelectTool(PaintToolCategory::Stamp);
                Session.Brush.UseCustomGpuStamp = true;
                Session.Brush.CustomStampTitle  = DroppedPath.stem().string();
                Session.StatusBanner            = "Loaded GPU image stamp: " + DroppedPath.filename().string();
            }
        }
        stbi_image_free(Decoded);
        OutDiagnostic = Uploaded ? Session.StatusBanner : "Failed uploading image to GPU";
        return Uploaded;
    }

    if (BoundBrowserPanel != nullptr)
    {
        const auto Intake = BoundBrowserPanel->IntakeExternalAssetDrop(DroppedPath);
        OutDiagnostic     = Intake.DiagnosticMessage;
        return Intake.Accepted;
    }

    OutDiagnostic = "Unsupported dropped asset extension: " + Ext;
    return false;
}

bool TexturePaintWorkspaceHost::ReceiveStampFromVectorRasterizer(
    GeometricRaster::VectorCanvasRasterizer& VectorRasterizer,
    std::string_view                         StampTitle)
{
    if (ActiveGpuRasterizer == nullptr || !ActiveGpuRasterizer->Ready())
    {
        return false;
    }
    if (!ActiveGpuRasterizer->ReceiveStampFromVectorRasterizer(VectorRasterizer, StampTitle))
    {
        return false;
    }
    Session.SelectTool(PaintToolCategory::Stamp);
    Session.Brush.UseCustomGpuStamp = true;
    Session.Brush.CustomStampTitle  = StampTitle.empty() ? "Stamp Studio Decal" : std::string(StampTitle);
    Session.StatusBanner            = "GPU Stamp active: " + Session.Brush.CustomStampTitle;
    return true;
}

bool TexturePaintWorkspaceHost::ReceivePatternFromVectorRasterizer(
    GeometricRaster::VectorCanvasRasterizer& VectorRasterizer,
    std::string_view                         PatternTitle)
{
    if (ActiveGpuRasterizer == nullptr || !ActiveGpuRasterizer->Ready())
    {
        return false;
    }
    if (!ActiveGpuRasterizer->ReceivePatternFromVectorRasterizer(VectorRasterizer, PatternTitle))
    {
        return false;
    }
    Session.Brush.UseCustomGpuPattern = true;
    Session.Brush.CustomPatternTitle  = PatternTitle.empty() ? "Pattern Studio Tile" : std::string(PatternTitle);

    PaintLayerEntry* TargetFill = Session.AccessSelectedLayer();
    if (TargetFill == nullptr || TargetFill->Category != PaintLayerCategory::Fill)
    {
        Session.AddLayer(PaintLayerCategory::Fill);
        TargetFill = Session.AccessSelectedLayer();
        if (TargetFill != nullptr)
        {
            TargetFill->Name = Session.Brush.CustomPatternTitle;
        }
    }
    if (TargetFill != nullptr)
    {
        TargetFill->UseCustomPattern = true;
    }
    Session.MarkContentModified();
    Session.StatusBanner = "GPU Pattern applied: " + Session.Brush.CustomPatternTitle;
    return true;
}

bool TexturePaintWorkspaceHost::ReceiveBakedCurvatureAmbientOcclusionRgba8(
    const uint8_t* RgbaBytes,
    uint32_t       WidthPx,
    uint32_t       HeightPx)
{
    if (ActiveGpuRasterizer == nullptr || !ActiveGpuRasterizer->Ready())
    {
        return false;
    }
    if (!ActiveGpuRasterizer->UploadExternalBakedCurvAoRgba8(RgbaBytes, WidthPx, HeightPx))
    {
        return false;
    }
    Session.MarkContentModified();
    Session.StatusBanner = "Applied GPU Baked Curvature + AO maps";
    return true;
}

void TexturePaintWorkspaceHost::RegisterDockPanes(Components::HeadlessWorkspaceDockContainer& DockContainer)
{
    using Components::DockPlacementDirection;
    using Components::PaneDirectiveMask;
    using Components::WorkspaceDockPaneDescriptor;

    RegisteredTabCount = 0u;

    (void)DockContainer.RegisterPane(WorkspaceDockPaneDescriptor{
        "Layers",
        DockPlacementDirection::SplitLeft,
        0.22f,
        PaneDirectiveMask::StandardPaneDirectives,
        [this]() { LayerStackPane.PresentInImGuiPane(1.0 / 60.0, 1.0f); },
    });
    ++RegisteredTabCount;

    (void)DockContainer.RegisterPane(WorkspaceDockPaneDescriptor{
        "Texture Paint",
        DockPlacementDirection::CenterTabGroup,
        0.54f,
        PaneDirectiveMask::CentralViewportDirectives,
        [this]() { ViewportPane.PresentInImGuiPane(1.0 / 60.0, 1.0f); },
    });
    ++RegisteredTabCount;

    (void)DockContainer.RegisterPane(WorkspaceDockPaneDescriptor{
        "Layer Inspector",
        DockPlacementDirection::SplitRight,
        0.24f,
        PaneDirectiveMask::StandardPaneDirectives,
        [this]() { InspectorPane.PresentInImGuiPane(1.0 / 60.0, 1.0f); },
    });
    ++RegisteredTabCount;
}

void TexturePaintWorkspaceHost::PresentDockedLayout(double DeltaSeconds)
{
    ImGuiViewport* MainViewport = ImGui::GetMainViewport();
    if (MainViewport == nullptr)
    {
        return;
    }

    const ImGuiID DockspaceId = ImGui::GetID("FrontierTexturePaintDockSpace");
    if (!DockSpaceConfigured)
    {
        DockSpaceConfigured = true;
        ImGui::DockBuilderRemoveNode(DockspaceId);
        ImGui::DockBuilderAddNode(DockspaceId, ImGuiDockNodeFlags_DockSpace);
        ImGui::DockBuilderSetNodeSize(DockspaceId, MainViewport->WorkSize);

        ImGuiID CenterNode = DockspaceId;
        ImGuiID LeftNode   = ImGui::DockBuilderSplitNode(CenterNode, ImGuiDir_Left, 0.22f, nullptr, &CenterNode);
        ImGuiID RightNode  = ImGui::DockBuilderSplitNode(CenterNode, ImGuiDir_Right, 0.31f, nullptr, &CenterNode);

        ImGui::DockBuilderDockWindow("Layers##PaintLayers_0", LeftNode);
        ImGui::DockBuilderDockWindow("Texture Paint##PaintViewport_0", CenterNode);
        ImGui::DockBuilderDockWindow("Layer Inspector##PaintInspector_0", RightNode);
        ImGui::DockBuilderFinish(DockspaceId);
    }

    ImGui::SetNextWindowPos(MainViewport->WorkPos);
    ImGui::SetNextWindowSize(MainViewport->WorkSize);
    ImGui::SetNextWindowViewport(MainViewport->ID);
    ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, ImVec2(0.0f, 0.0f));
    const ImGuiWindowFlags HostFlags =
        ImGuiWindowFlags_NoTitleBar | ImGuiWindowFlags_NoCollapse | ImGuiWindowFlags_NoResize |
        ImGuiWindowFlags_NoMove | ImGuiWindowFlags_NoBringToFrontOnFocus | ImGuiWindowFlags_NoNavFocus |
        ImGuiWindowFlags_NoBackground;
    ImGui::Begin("##FrontierTexturePaintHostWindow", nullptr, HostFlags);
    ImGui::PopStyleVar();
    ImGui::DockSpace(DockspaceId, ImVec2(0.0f, 0.0f), ImGuiDockNodeFlags_PassthruCentralNode);
    ImGui::End();

    ImGui::PushStyleVar(ImGuiStyleVar_WindowPadding, ImVec2(0.0f, 0.0f));
    if (ImGui::Begin("Layers##PaintLayers_0"))
    {
        LayerStackPane.PresentInImGuiPane(DeltaSeconds, 1.0f);
    }
    ImGui::End();

    if (ImGui::Begin("Texture Paint##PaintViewport_0"))
    {
        ViewportPane.PresentInImGuiPane(DeltaSeconds, 1.0f);
    }
    ImGui::End();

    if (ImGui::Begin("Layer Inspector##PaintInspector_0"))
    {
        InspectorPane.PresentInImGuiPane(DeltaSeconds, 1.0f);
    }
    ImGui::End();
    ImGui::PopStyleVar();
}

} // namespace Frontier::Workspaces

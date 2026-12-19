/*==========================================================================================================================================
                                                    TEXTUREPAINTVIEWPORTPANE.CPP
==========================================================================================================================================*/
// 🧩 Implementation of TexturePaintViewportPane: 2-band CardDock header, real 3D/2D PBR viewport & floating Brush Studio modal.

#include "Engine/Workspaces/Texturing/TexturePaintViewportPane.h"

#include "Engine/Components/Appearance/TypographyRepository.h"
#include "Engine/Components/Controls/CapsuleButton.h"
#include "Engine/Components/Controls/ControlAppearance.h"
#include "Engine/Components/VectorIcons/VectorIconRepository.h"
#include "Engine/Workspaces/Texturing/TexturingPaneAppearance.h"
#include "Engine/Constants/MathConstants.h"

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <imgui.h>

namespace Frontier::Workspaces
{

namespace
{

using namespace TexturingAppearance;

struct ToolButtonSpec
{
    PaintToolCategory Tool;
    ControlIcon       Icon;
    const char*       Title;
};

constexpr std::array<ToolButtonSpec, 9u> ViewportToolCatalog {{
    { PaintToolCategory::Brush,      ControlIcon::BrushTool,      "Paint Brush"    },
    { PaintToolCategory::Eraser,     ControlIcon::EraserTool,     "Eraser"         },
    { PaintToolCategory::Fill,       ControlIcon::FillBucket,     "Fill"           },
    { PaintToolCategory::Gradient3D, ControlIcon::PointGradient,  "3D Gradient"    },
    { PaintToolCategory::Curve3D,    ControlIcon::VectorCurve,    "3D Curve"       },
    { PaintToolCategory::Stamp,      ControlIcon::StampTool,      "Stamp"          },
    { PaintToolCategory::Text,       ControlIcon::TextType,       "Text"           },
    { PaintToolCategory::Sample,     ControlIcon::PipetteDropper, "Eyedropper"     },
    { PaintToolCategory::Move,       ControlIcon::MoveArrows,     "Transform"      },
}};

struct BrushStudioSectionSpec
{
    BrushDetailSubTab SubTab;
    ControlIcon       Icon;
    const char*       Label;
    const char*       CountBadge;
};

constexpr std::array<BrushStudioSectionSpec, 14u> BrushSectionsCatalog {{
    { BrushDetailSubTab::LibraryGrid,    ControlIcon::LayersSlabs,          "Library",         "12" },
    { BrushDetailSubTab::StrokePath,     ControlIcon::NoiseWave,            "Stroke path",     ""   },
    { BrushDetailSubTab::Stabilization,  ControlIcon::MotionActivity,       "Stabilization",   ""   },
    { BrushDetailSubTab::Taper,          ControlIcon::VectorPen,            "Taper",           ""   },
    { BrushDetailSubTab::Shape,          ControlIcon::ShapeCircle,          "Shape",           ""   },
    { BrushDetailSubTab::Grain,          ControlIcon::PatternTile,          "Grain",           ""   },
    { BrushDetailSubTab::Rendering,      ControlIcon::SparklesAntiAliasing, "Rendering",       ""   },
    { BrushDetailSubTab::WetMix,         ControlIcon::FillBucket,           "Wet mix",         ""   },
    { BrushDetailSubTab::ColourDynamics, ControlIcon::AppearanceSwatches,   "Colour dynamics", ""   },
    { BrushDetailSubTab::Curves,         ControlIcon::GaugeRate,            "Dynamics",        ""   },
    { BrushDetailSubTab::Stylus,         ControlIcon::VectorPointer,        "Stylus",          ""   },
    { BrushDetailSubTab::Properties,     ControlIcon::SlidersQuality,       "Properties",      ""   },
    { BrushDetailSubTab::Channels,       ControlIcon::MaterialSphere,       "Materials",       ""   },
    { BrushDetailSubTab::About,          ControlIcon::CircleNotice,         "About",           ""   },
}};

constexpr std::array<BrushStudioSectionSpec, 6u> TextSectionsCatalog {{
    { BrushDetailSubTab::LibraryGrid,    ControlIcon::LayersSlabs,          "Library",         "6"  },
    { BrushDetailSubTab::StrokePath,     ControlIcon::TextType,             "Text",            ""   },
    { BrushDetailSubTab::Properties,     ControlIcon::SlidersQuality,       "Type",            ""   },
    { BrushDetailSubTab::Shape,          ControlIcon::PatternTile,          "Layout",          ""   },
    { BrushDetailSubTab::Rendering,      ControlIcon::FillBucket,           "Look",            ""   },
    { BrushDetailSubTab::Channels,       ControlIcon::MaterialSphere,       "Material",        ""   },
}};

constexpr std::array<BrushStudioSectionSpec, 6u> StampSectionsCatalog {{
    { BrushDetailSubTab::LibraryGrid,    ControlIcon::LayersSlabs,          "Library",         "16" },
    { BrushDetailSubTab::Shape,          ControlIcon::StampTool,            "Decal",           ""   },
    { BrushDetailSubTab::Properties,     ControlIcon::MoveArrows,           "Transform",       ""   },
    { BrushDetailSubTab::Rendering,      ControlIcon::EyeVisible,           "Look",            ""   },
    { BrushDetailSubTab::Channels,       ControlIcon::MaterialSphere,       "Material",        ""   },
    { BrushDetailSubTab::About,          ControlIcon::CircleNotice,         "About",           ""   },
}};

constexpr std::array<BrushStudioSectionSpec, 5u> EraseSectionsCatalog {{
    { BrushDetailSubTab::LibraryGrid,    ControlIcon::EraserTool,           "Eraser",          ""   },
    { BrushDetailSubTab::Properties,     ControlIcon::ShapeCircle,          "Tip",             ""   },
    { BrushDetailSubTab::Curves,         ControlIcon::GaugeRate,            "Feel",            ""   },
    { BrushDetailSubTab::Channels,       ControlIcon::LayersSlabs,          "Channels",        ""   },
    { BrushDetailSubTab::About,          ControlIcon::CircleNotice,         "About erase",     ""   },
}};

constexpr std::array<BrushStudioSectionSpec, 4u> FillSectionsCatalog {{
    { BrushDetailSubTab::Shape,          ControlIcon::PatternTile,          "Scope",           ""   },
    { BrushDetailSubTab::Properties,     ControlIcon::FillBucket,           "Source",          ""   },
    { BrushDetailSubTab::Channels,       ControlIcon::MaterialSphere,       "Material",        ""   },
    { BrushDetailSubTab::About,          ControlIcon::CircleNotice,         "About fill",      ""   },
}};

constexpr std::array<BrushStudioSectionSpec, 6u> GradientSectionsCatalog {{
    { BrushDetailSubTab::Shape,          ControlIcon::ShapeCircle,          "Shape",           ""   },
    { BrushDetailSubTab::LibraryGrid,    ControlIcon::AppearanceSwatches,   "Colours",         "10" },
    { BrushDetailSubTab::Rendering,      ControlIcon::SlidersQuality,       "Blend",           ""   },
    { BrushDetailSubTab::StrokePath,     ControlIcon::VectorPen,            "Line",            ""   },
    { BrushDetailSubTab::Channels,       ControlIcon::LayersSlabs,          "Channels",        ""   },
    { BrushDetailSubTab::About,          ControlIcon::CircleNotice,         "About",           ""   },
}};

constexpr std::array<const char*, 16u> StampShapeCatalog {{
    "Round", "Hard round", "Square", "Flat nib",
    "Chalk", "Graphite", "Bristle", "Splatter",
    "Spray", "Leaf", "Ink blot", "Cloud",
    "Star", "Sparkle", "Hexagon", "Knife"
}};

struct GradientRampPresetSpec
{
    const char* Name;
    ColorRgba   StopA;
    ColorRgba   StopB;
    ColorRgba   StopC;
};

constexpr std::array<GradientRampPresetSpec, 10u> GradientRampPresets {{
    { "Ember Glow",       { 244u,  68u,  54u, 255u }, { 251u, 146u,  60u, 255u }, { 253u, 224u, 118u, 255u } },
    { "Oceanic Mint",     {  20u, 184u, 166u, 255u }, {  56u, 189u, 248u, 255u }, { 167u, 243u, 208u, 255u } },
    { "Iridescent Oil",   { 168u,  85u, 247u, 255u }, {  45u, 212u, 191u, 255u }, { 250u, 204u,  21u, 255u } },
    { "Sunset Neon",      { 236u,  72u, 153u, 255u }, { 249u, 115u,  22u, 255u }, { 250u, 204u,  21u, 255u } },
    { "Oxidized Bronze",  { 120u,  82u,  48u, 255u }, {  68u, 156u, 138u, 255u }, { 174u, 224u, 204u, 255u } },
    { "Earth & Indigo",   { 180u, 116u,  68u, 255u }, {  88u,  96u, 148u, 255u }, {  42u,  52u,  98u, 255u } },
    { "Arctic Aurora",    {  34u, 211u, 238u, 255u }, {  52u, 211u, 153u, 255u }, { 163u, 230u,  53u, 255u } },
    { "Volcanic Magma",   {  48u,  22u,  24u, 255u }, { 220u,  38u,  38u, 255u }, { 251u, 191u,  36u, 255u } },
    { "Gold Foil Patina", { 161u, 118u,  44u, 255u }, { 232u, 194u, 122u, 255u }, { 254u, 243u, 199u, 255u } },
    { "Cyber Berry",      {  59u, 130u, 246u, 255u }, { 168u,  85u, 247u, 255u }, { 244u,  63u,  94u, 255u } },
}};

void ConstructProceduralStampPreview(
    PixelSpace& Surface,
    Rectangle2D WellBounds,
    std::size_t ShapeIdx) noexcept
{
    const Point2D Center{ WellBounds.X + WellBounds.Width * 0.5f, WellBounds.Y + WellBounds.Height * 0.5f };
    const ColorRgba WhiteFull{ 246u, 247u, 249u, 245u };
    const ColorRgba WhiteMid { 246u, 247u, 249u, 135u };
    const ColorRgba WhiteSoft{ 246u, 247u, 249u,  55u };

    switch (ShapeIdx % 16u)
    {
        case 0u: // Round (soft)
            Surface.FillCircle(Center, 17.0f, WhiteSoft);
            Surface.FillCircle(Center, 12.5f, WhiteMid);
            Surface.FillCircle(Center, 7.5f,  WhiteFull);
            break;
        case 1u: // Hard round
            Surface.FillCircle(Center, 15.5f, WhiteFull);
            break;
        case 2u: // Square
            Surface.FillRectangle({ Center.X - 14.0f, Center.Y - 14.0f, 28.0f, 28.0f }, WhiteFull, 2.0f);
            break;
        case 3u: // Flat nib
            Surface.FillRectangle({ Center.X - 20.0f, Center.Y - 5.5f, 40.0f, 11.0f }, WhiteFull, 2.0f);
            break;
        case 4u: // Chalk
            for (int I = 0; I < 28; ++I)
            {
                const float Dx = std::sin(static_cast<float>(I) * 2.3f) * 14.0f;
                const float Dy = std::cos(static_cast<float>(I) * 3.7f) * 10.0f;
                Surface.FillCircle({ Center.X + Dx, Center.Y + Dy }, 3.2f, (I % 2 == 0) ? WhiteFull : WhiteMid);
            }
            break;
        case 5u: // Graphite
            Surface.FillCircle(Center, 15.5f, WhiteSoft);
            for (int I = 0; I < 36; ++I)
            {
                const float A  = static_cast<float>(I) * 0.85f;
                const float R  = static_cast<float>((I * 7) % 14);
                Surface.FillCircle({ Center.X + std::cos(A) * R, Center.Y + std::sin(A) * R }, 1.8f, WhiteFull);
            }
            break;
        case 6u: // Bristle
            for (int I = -2; I <= 2; ++I)
            {
                Surface.FillCircle({ Center.X + std::sin(static_cast<float>(I)) * 4.0f, Center.Y + static_cast<float>(I) * 5.0f }, 3.6f, WhiteMid);
                Surface.FillCircle({ Center.X + std::sin(static_cast<float>(I)) * 3.0f, Center.Y + static_cast<float>(I) * 5.0f }, 2.2f, WhiteFull);
            }
            break;
        case 7u: // Splatter
            Surface.FillCircle({ Center.X - 4.0f, Center.Y + 2.0f }, 5.5f, WhiteFull);
            Surface.FillCircle({ Center.X + 8.0f, Center.Y - 6.0f }, 3.5f, WhiteFull);
            Surface.FillCircle({ Center.X - 11.0f, Center.Y - 7.0f }, 2.4f, WhiteMid);
            Surface.FillCircle({ Center.X + 10.0f, Center.Y + 7.0f }, 2.8f, WhiteFull);
            Surface.FillCircle({ Center.X + 2.0f, Center.Y + 10.0f }, 1.9f, WhiteMid);
            break;
        case 8u: // Spray
            for (int I = 0; I < 40; ++I)
            {
                const float A = static_cast<float>(I) * 1.41f;
                const float R = static_cast<float>((I * 5) % 17);
                Surface.FillCircle({ Center.X + std::cos(A) * R, Center.Y + std::sin(A) * R * 0.8f }, 1.1f, WhiteMid);
            }
            break;
        case 9u: // Leaf
            Surface.FillRectangle({ Center.X - 16.0f, Center.Y - 6.0f, 32.0f, 12.0f }, WhiteFull, 6.0f);
            Surface.StrokeLine({ Center.X - 16.0f, Center.Y }, { Center.X + 16.0f, Center.Y }, ColorRgba{ 24u, 25u, 28u, 220u }, 1.2f);
            break;
        case 10u: // Ink blot
            Surface.FillCircle(Center, 10.5f, WhiteFull);
            Surface.FillCircle({ Center.X - 7.5f, Center.Y + 3.0f }, 7.0f, WhiteFull);
            Surface.FillCircle({ Center.X + 8.0f, Center.Y - 2.0f }, 6.5f, WhiteFull);
            Surface.FillCircle({ Center.X + 3.0f, Center.Y + 7.5f }, 5.5f, WhiteFull);
            break;
        case 11u: // Cloud
            Surface.FillCircle(Center, 11.0f, WhiteSoft);
            Surface.FillCircle({ Center.X - 7.0f, Center.Y + 2.0f }, 8.0f, WhiteMid);
            Surface.FillCircle({ Center.X + 6.0f, Center.Y + 1.0f }, 7.5f, WhiteMid);
            Surface.FillCircle(Center, 6.5f, WhiteFull);
            break;
        case 12u: // Star
            for (int I = 0; I < 5; ++I)
            {
                const float A = static_cast<float>(I) * 1.256637f - Frontier::Constants::HalfPiFloat;
                Surface.StrokeLine(Center, { Center.X + std::cos(A) * 15.0f, Center.Y + std::sin(A) * 15.0f }, WhiteFull, 3.2f);
            }
            Surface.FillCircle(Center, 5.5f, WhiteFull);
            break;
        case 13u: // Sparkle
            Surface.StrokeLine({ Center.X - 14.0f, Center.Y }, { Center.X + 14.0f, Center.Y }, WhiteFull, 2.0f);
            Surface.StrokeLine({ Center.X, Center.Y - 14.0f }, { Center.X, Center.Y + 14.0f }, WhiteFull, 2.0f);
            Surface.FillCircle(Center, 3.8f, WhiteFull);
            break;
        case 14u: // Hexagon
            Surface.FillRectangle({ Center.X - 12.0f, Center.Y - 12.0f, 24.0f, 24.0f }, WhiteFull, 5.0f);
            break;
        case 15u: // Knife
        default:
            Surface.StrokeLine({ Center.X - 15.0f, Center.Y - 9.0f }, { Center.X + 15.0f, Center.Y + 9.0f }, WhiteFull, 3.6f);
            break;
    }
}

void UploadViewportTexturePixels(
    ImTextureData&              TargetTex,
    uint32_t&                   InOutW,
    uint32_t&                   InOutH,
    uint32_t                    TargetW,
    uint32_t                    TargetH,
    const std::vector<uint8_t>& RgbaPixels) noexcept
{
    if (RgbaPixels.size() < static_cast<std::size_t>(TargetW) * TargetH * 4u || TargetW == 0u || TargetH == 0u)
    {
        return;
    }
    const bool NeedsCreate =
        TargetTex.Width != static_cast<int>(TargetW) ||
        TargetTex.Height != static_cast<int>(TargetH) ||
        TargetTex.Pixels == nullptr;
    if (NeedsCreate)
    {
        TargetTex.DestroyPixels();
        TargetTex.SetStatus(ImTextureStatus_Destroyed);
        TargetTex.Create(ImTextureFormat_RGBA32, static_cast<int>(TargetW), static_cast<int>(TargetH));
        InOutW = TargetW;
        InOutH = TargetH;
    }
    std::memcpy(TargetTex.Pixels, RgbaPixels.data(), static_cast<std::size_t>(TargetW) * TargetH * 4u);
    if (!NeedsCreate && TargetTex.Status == ImTextureStatus_OK)
    {
        TargetTex.UpdateRect = { 0u, 0u, static_cast<unsigned short>(TargetW), static_cast<unsigned short>(TargetH) };
        TargetTex.SetStatus(ImTextureStatus_WantUpdates);
    }
}

void ConstructBrushStrokePreviewWave(
    PixelSpace&                          Surface,
    Rectangle2D                          TileBounds,
    const BrushLibraryPresetDescriptor&  Preset,
    bool                                 ActiveCard,
    const TexturingThemeColors&          Theme) noexcept
{
    const float StartX = TileBounds.X + 16.0f;
    const float EndX   = TileBounds.Right() - 16.0f;
    const float MidY   = TileBounds.Y + 18.0f;
    const float SpanX  = std::max(24.0f, EndX - StartX);
    const ColorRgba Ink = ActiveCard
        ? ColorRgba{ 245u, 245u, 242u, 245u }
        : ColorRgba{ 218u, 220u, 224u, 215u };

    const float BaseRadius = std::clamp(static_cast<float>(Preset.PixelRadius) * 0.24f, 1.8f, 6.8f);
    constexpr int Samples  = 34;
    for (int I = 0; I <= Samples; ++I)
    {
        const float T     = static_cast<float>(I) / static_cast<float>(Samples);
        const float Taper = std::sin(T * Frontier::Constants::PiFloat);
        const float X     = StartX + T * SpanX;
        const float Y     = MidY - std::sin(T * Frontier::Constants::TauFloat) * 7.2f;
        const float R     = std::max(1.2f, BaseRadius * (0.28f + 0.72f * Taper));

        if (Preset.TipShape == BrushTipShape::Splatter)
        {
            Surface.FillCircle({ X, Y }, R * 0.65f, Ink);
            if ((I % 3) == 0)
            {
                Surface.FillCircle({ X + 3.0f, Y - 4.5f }, 1.5f, Ink);
                Surface.FillCircle({ X - 2.5f, Y + 4.0f }, 1.2f, Ink);
            }
        }
        else if (Preset.TipShape == BrushTipShape::Chisel)
        {
            Surface.StrokeLine({ X - 2.0f, Y - R * 0.85f }, { X + 2.0f, Y + R * 0.85f }, Ink, std::max(2.0f, R * 0.9f));
        }
        else
        {
            Surface.FillCircle({ X, Y }, R, Ink);
        }
    }
    (void)Theme;
}

[[nodiscard]] bool ContainsCaseInsensitive(std::string_view Haystack, std::string_view Needle) noexcept
{
    if (Needle.empty())
    {
        return true;
    }
    if (Needle.size() > Haystack.size())
    {
        return false;
    }
    for (std::size_t Offset = 0u; Offset + Needle.size() <= Haystack.size(); ++Offset)
    {
        bool Match = true;
        for (std::size_t K = 0u; K < Needle.size(); ++K)
        {
            const unsigned char ChA = static_cast<unsigned char>(Haystack[Offset + K]);
            const unsigned char ChB = static_cast<unsigned char>(Needle[K]);
            if (std::tolower(ChA) != std::tolower(ChB))
            {
                Match = false;
                break;
            }
        }
        if (Match)
        {
            return true;
        }
    }
    return false;
}

} // namespace

TexturePaintViewportPane::~TexturePaintViewportPane() noexcept
{
    WorkspaceAppearance::ReleasePanePointerOwnership(this);
    SpatialTexture.DestroyPixels();
    UvCanvasTexture.DestroyPixels();
}

void TexturePaintViewportPane::AttachSession(TexturePaintSession* TargetSession) noexcept
{
    Session = TargetSession;
}

void TexturePaintViewportPane::PresentInImGuiPane(double DeltaSeconds, float ScaleFactor)
{
    const float  SafeScale = std::max(0.25f, ScaleFactor);
    const ImVec2 WinPos    = ImGui::GetWindowPos();
    const ImVec2 WinSize   = ImGui::GetWindowSize();
    const ImVec2 CursorPos = ImGui::GetCursorScreenPos();
    const float  TopY      = CursorPos.y - ImGui::GetStyle().WindowPadding.y;
    const float  PaneH     = std::max(1.0f, (WinPos.y + WinSize.y) - TopY);

    ImGui::InvisibleButton(
        "##TexturePaintViewportCanvas",
        ImVec2(std::max(1.0f, ImGui::GetContentRegionAvail().x), std::max(1.0f, ImGui::GetContentRegionAvail().y)),
        ImGuiButtonFlags_MouseButtonLeft | ImGuiButtonFlags_MouseButtonRight | ImGuiButtonFlags_MouseButtonMiddle);

    const Rectangle2D ScreenBounds { WinPos.x, TopY, WinSize.x, PaneH };
    const Rectangle2D LogicalBounds{ 0.0f, 0.0f, WinSize.x / SafeScale, PaneH / SafeScale };

    PixelSpace       Surface(ImGui::GetWindowDrawList(), { ScreenBounds.X, ScreenBounds.Y }, SafeScale);
    PaneInputReading Input = WorkspaceAppearance::CaptureImGuiPaneInput(ScreenBounds, SafeScale);
    WorkspaceAppearance::EnforcePanePointerOwnership(this, Input);

    Render(Surface, LogicalBounds, Input, DeltaSeconds);
    WorkspaceAppearance::UpdatePanePointerOwnership(this, ScreenBounds, SafeScale, Input, false);
}

void TexturePaintViewportPane::Render(
    PixelSpace&             Surface,
    Rectangle2D             Bounds,
    const PaneInputReading& Input,
    double                  /*DeltaSeconds*/)
{
    if (Session == nullptr || Bounds.Width < 80.0f || Bounds.Height < 80.0f)
    {
        return;
    }

    const TexturingThemeColors Theme = QueryTexturingTheme(Surface);
    Surface.PushClip(Bounds);
    Surface.FillRectangle(Bounds, Theme.PaneBackground);

    const Point2D Cursor       { Input.PrimaryPointer.X, Input.PrimaryPointer.Y };
    const bool    Pressed      = Input.PrimaryPointer.Pressed;
    const bool    RightPressed = Input.SecondaryPressed;
    const bool    PopupOpen    = BrushStudioModalOpen || ResolutionSheetOpen || ViewModeSheetOpen || MoreToolsSheetOpen || SaveSheetOpen || ViewportContextMenuOpen;
    if (Input.EscapePressed && ViewportContextMenuOpen)
    {
        ViewportContextMenuOpen = false;
    }

    //======================================================================================================================
    // 1. TOP HEADER BAND 1 (Document Name "Teapot Paint" | RESOLUTION [512 PX v]) — matches cards-paint.png 1:1
    //======================================================================================================================
    const Rectangle2D Band1R{ Bounds.X, Bounds.Y, Bounds.Width, 36.0f };
    Surface.FillRectangle(Band1R, Theme.LightSurface ? Theme.SectionSurface : ColorRgba{ 24u, 25u, 28u, 255u });

    float LeftX = Band1R.X + 12.0f;
    const float Band1MidY = Band1R.Y + 5.0f;

    const Rectangle2D DocNameR{ LeftX, Band1MidY, 124.0f, 26.0f };
    if (!DocNameBuffer.Active && std::string_view(DocNameBuffer.Text, DocNameBuffer.Length) != Session->DocumentName)
    {
        DocNameBuffer.Begin(Session->DocumentName.c_str());
        DocNameBuffer.Active = false;
    }
    Surface.FillRectangle(DocNameR, ColorRgba{ 19u, 20u, 23u, 255u }, 13.0f);
    const ControlContact DocContact = TextInputField::Construct(
        Surface,
        { DocNameR.X + 8.0f, DocNameR.Y + 1.0f, DocNameR.Width - 16.0f, DocNameR.Height - 2.0f },
        DocNameBuffer,
        Input.PrimaryPointer,
        9.6f);
    if ((DocContact.Clicked || DocNameBuffer.Finalized) && DocNameBuffer.Length > 0u)
    {
        Session->DocumentName.assign(DocNameBuffer.Text, DocNameBuffer.Length);
    }
    LeftX = DocNameR.Right() + 12.0f;

    WorkspaceAppearance::ConstructWeightedText(
        Surface, FontWeightClass::Bold, { LeftX, Band1MidY + 7.5f }, 7.6f, Theme.TextFaint, "RESOLUTION");
    LeftX += 60.0f;

    char ResBtnText[24];
    std::snprintf(ResBtnText, sizeof(ResBtnText), "%u PX", Session->ResolutionPx);
    const Rectangle2D ResBtnR{ LeftX, Band1MidY, 74.0f, 26.0f };
    if (ConstructHeaderActionCapsule(Surface, ResBtnR, ControlIcon::Count, ResBtnText, true, ResolutionSheetOpen, Theme, Cursor, Pressed))
    {
        ResolutionSheetOpen     = !ResolutionSheetOpen;
        ViewModeSheetOpen       = false;
        MoreToolsSheetOpen      = false;
        SaveSheetOpen           = false;
        ViewportContextMenuOpen = false;
    }
    LeftX = ResBtnR.Right() + 12.0f;

    // Dual-UV Channel Selector (UV0 Primary vs UV1 Disconnected Non-Overlapping Islands)
    WorkspaceAppearance::ConstructWeightedText(
        Surface, FontWeightClass::Bold, { LeftX, Band1MidY + 7.5f }, 7.6f, Theme.TextFaint, "UV SET");
    LeftX += 38.0f;
    constexpr std::array<const char*, 2u> UvSetLabels {{ "UV0", "UV1" }};
    uint32_t ActiveUvOrd = Session->ActiveUvSetIndex;
    const Rectangle2D UvSetSegR{ LeftX, Band1MidY + 1.0f, 88.0f, 24.0f };
    if (ConstructSegmentedCapsuleRow(Surface, UvSetSegR, UvSetLabels.data(), 2u, ActiveUvOrd, Theme, Cursor, Pressed))
    {
        Session->SelectActiveUvSet(ActiveUvOrd);
    }
    LeftX = UvSetSegR.Right() + 8.0f;

    const char* OccLabel = Session->Brush.CameraOcclusionEnabled ? "Depth Occ ON" : "Depth Occ OFF";
    const Rectangle2D OccBtnR{ LeftX, Band1MidY, 92.0f, 26.0f };
    if (ConstructHeaderActionCapsule(Surface, OccBtnR, ControlIcon::Count, OccLabel, false, Session->Brush.CameraOcclusionEnabled, Theme, Cursor, Pressed))
    {
        Session->Brush.CameraOcclusionEnabled = !Session->Brush.CameraOcclusionEnabled;
        Session->InspectorStatus = Session->Brush.CameraOcclusionEnabled
            ? "Camera depth occlusion enabled"
            : "Camera through-projection enabled";
    }
    LeftX = OccBtnR.Right() + 8.0f;

    if (GpuRasterizer != nullptr && LeftX + 86.0f < Band1R.Right() - 160.0f)
    {
        char IslandBadge[40];
        std::snprintf(IslandBadge, sizeof(IslandBadge), "%u UV islands", GpuRasterizer->QueryActiveMeshUvIslandCount());
        WorkspaceAppearance::ConstructWeightedText(
            Surface, FontWeightClass::Medium, { LeftX, Band1MidY + 6.5f }, 8.0f, Theme.TextFaint, IslandBadge);
    }

    //======================================================================================================================
    // 2. TOP HEADER BAND 2 (9 Circular Tool Buttons + More tools v | VIEW [3D Mesh v] | Undo/Redo | Save v | Export PNG | Status)
    //======================================================================================================================
    const Rectangle2D Band2R{ Bounds.X, Band1R.Bottom(), Bounds.Width, 38.0f };
    Surface.FillRectangle(Band2R, Theme.LightSurface ? Theme.SectionSurface : ColorRgba{ 24u, 25u, 28u, 255u });
    Surface.StrokeLine({ Band2R.X, Band2R.Bottom() - 0.5f }, { Band2R.Right(), Band2R.Bottom() - 0.5f }, Theme.BorderSubtle, 1.0f);

    float B2X = Band2R.X + 12.0f;
    const float B2Y = Band2R.Y + 5.0f;

    constexpr float ToolBtnSz   = 26.0f;
    constexpr float ToolBtnStep = 29.0f;
    for (std::size_t I = 0u; I < ViewportToolCatalog.size(); ++I)
    {
        const auto& Spec = ViewportToolCatalog[I];
        const Rectangle2D BtnR{ B2X + static_cast<float>(I) * ToolBtnStep, B2Y, ToolBtnSz, ToolBtnSz };
        const bool IsActiveTool = (Session->ActiveTool == Spec.Tool);
        const bool Hover        = BtnR.Contains(Cursor);

        const ColorRgba BtnFill = IsActiveTool
            ? (Theme.LightSurface ? Theme.AccentFill : ColorRgba{ 255u, 255u, 255u, 255u })
            : (Hover ? ColorRgba{ 38u, 40u, 46u, 255u } : ColorRgba{ 19u, 20u, 23u, 255u });
        const ColorRgba BtnInk  = IsActiveTool
            ? (Theme.LightSurface ? Theme.HighlightInk : ColorRgba{ 17u, 17u, 17u, 255u })
            : (Hover ? Theme.TextPrimary : Theme.TextMuted);

        Surface.FillRectangle(BtnR, BtnFill, 13.0f);
        VectorIconRepository::ConstructControl(
            Surface,
            Spec.Icon,
            VectorIconPlacement{ BtnR.X + 6.0f, BtnR.Y + 6.0f, 14.0f, BtnInk, 1.7f });

        if (Hover && Pressed)
        {
            Session->SelectTool(Spec.Tool);
        }
        else if (Hover && RightPressed)
        {
            Session->SelectTool(Spec.Tool);
            BrushStudioModalOpen = true;
            ResolutionSheetOpen  = false;
            ViewModeSheetOpen    = false;
            MoreToolsSheetOpen   = false;
        }
    }
    B2X += static_cast<float>(ViewportToolCatalog.size()) * ToolBtnStep + 4.0f;

    const Rectangle2D MoreToolsBtnR{ B2X, B2Y, 82.0f, 26.0f };
    if (ConstructHeaderActionCapsule(Surface, MoreToolsBtnR, ControlIcon::Count, "More tools", true, MoreToolsSheetOpen, Theme, Cursor, Pressed))
    {
        MoreToolsSheetOpen  = !MoreToolsSheetOpen;
        ResolutionSheetOpen = false;
        ViewModeSheetOpen   = false;
        SaveSheetOpen       = false;
    }
    B2X = MoreToolsBtnR.Right() + 10.0f;

    WorkspaceAppearance::ConstructWeightedText(
        Surface, FontWeightClass::Bold, { B2X, B2Y + 7.5f }, 7.6f, Theme.TextFaint, "VIEW");
    B2X += 28.0f;

    const char* ViewBtnLabel = "3D Mesh";
    if (Session->ViewportLayout == PaintViewportLayout::SplitView)     ViewBtnLabel = "3D + 2D Split";
    else if (Session->ViewportLayout == PaintViewportLayout::TwoDOnly) ViewBtnLabel = "2D UV Only";
    else if (Session->ViewChannelIndex > 0u && Session->ViewChannelIndex < TexturePaintSession::QueryViewChannelLabels().size())
    {
        ViewBtnLabel = TexturePaintSession::QueryViewChannelLabels()[Session->ViewChannelIndex];
    }

    const Rectangle2D ViewBtnR{ B2X, B2Y, 88.0f, 26.0f };
    if (ConstructHeaderActionCapsule(Surface, ViewBtnR, ControlIcon::Count, ViewBtnLabel, true, ViewModeSheetOpen, Theme, Cursor, Pressed))
    {
        ViewModeSheetOpen   = !ViewModeSheetOpen;
        ResolutionSheetOpen = false;
        MoreToolsSheetOpen  = false;
        SaveSheetOpen       = false;
    }
    B2X = ViewBtnR.Right() + 6.0f;

    const Rectangle2D UndoBtnR{ B2X, B2Y, 26.0f, 26.0f };
    if (ConstructHeaderIconButton(Surface, UndoBtnR, ControlIcon::UndoArrow, false, Session->QueryUndoAvailable(), Theme, Cursor, Pressed))
    {
        Session->ApplyUndo();
    }
    const Rectangle2D RedoBtnR{ UndoBtnR.Right() + 3.0f, B2Y, 26.0f, 26.0f };
    if (ConstructHeaderIconButton(Surface, RedoBtnR, ControlIcon::RedoArrow, false, Session->QueryRedoAvailable(), Theme, Cursor, Pressed))
    {
        Session->ApplyRedo();
    }

    if (!Input.PrimaryPointer.Down)
    {
        Session->StrokeActive = false;
    }

    const float StatusW = WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Medium, 8.6f, Session->StatusBanner) + 26.0f;
    const Rectangle2D StatusPillR{ Band2R.Right() - 12.0f - StatusW, B2Y + 1.0f, StatusW, 24.0f };
    Surface.FillRectangle(StatusPillR, ColorRgba{ 19u, 20u, 23u, 255u }, 12.0f);
    Surface.FillCircle({ StatusPillR.X + 10.0f, StatusPillR.Y + 12.0f }, 3.2f, ColorRgba{ 52u, 199u, 89u, 255u });
    WorkspaceAppearance::ConstructWeightedText(
        Surface, FontWeightClass::Medium, { StatusPillR.X + 18.0f, StatusPillR.Y + 5.5f }, 8.6f, Theme.TextMuted, Session->StatusBanner);

    const Rectangle2D ExportBtnR{ StatusPillR.X - 6.0f - 84.0f, B2Y, 84.0f, 26.0f };
    if (ConstructHeaderActionCapsule(Surface, ExportBtnR, ControlIcon::DownloadExport, "Export PNG", false, false, Theme, Cursor, Pressed))
    {
        if (ExportActionCallback)
        {
            ExportActionCallback(0u);
        }
    }

    const Rectangle2D SaveBtnR{ ExportBtnR.X - 6.0f - 58.0f, B2Y, 58.0f, 26.0f };
    if (ConstructHeaderActionCapsule(Surface, SaveBtnR, ControlIcon::Count, "Save", true, SaveSheetOpen, Theme, Cursor, Pressed))
    {
        SaveSheetOpen       = !SaveSheetOpen;
        ResolutionSheetOpen = false;
        ViewModeSheetOpen   = false;
        MoreToolsSheetOpen  = false;
    }

    //======================================================================================================================
    // 3. VIEWPORT STAGE (3D Mesh Only | 3D + 2D UV Split | 2D UV Only) — 100% Zero-Copy GPU Presentation
    //======================================================================================================================
    const Rectangle2D StageOuterR{
        Bounds.X + 10.0f,
        Band2R.Bottom() + 10.0f,
        std::max(64.0f, Bounds.Width - 20.0f),
        std::max(64.0f, Bounds.Bottom() - Band2R.Bottom() - 20.0f)
    };

    LastSpatialCanvasRect = {};
    LastUvCanvasRect      = {};

    if (Session->ViewportLayout == PaintViewportLayout::ThreeDOnly)
    {
        LastSpatialCanvasRect = StageOuterR;
    }
    else if (Session->ViewportLayout == PaintViewportLayout::TwoDOnly)
    {
        LastUvCanvasRect = StageOuterR;
    }
    else
    {
        const float HalfW     = (StageOuterR.Width - 10.0f) * 0.5f;
        LastSpatialCanvasRect = { StageOuterR.X, StageOuterR.Y, HalfW, StageOuterR.Height };
        LastUvCanvasRect      = { StageOuterR.X + HalfW + 10.0f, StageOuterR.Y, HalfW, StageOuterR.Height };
    }

    if (LastSpatialCanvasRect.Width > 24.0f && LastSpatialCanvasRect.Height > 24.0f)
    {
        const float PixelScale = std::max(1.0f, Surface.QueryScale());
        const uint32_t TargetW = std::clamp(static_cast<uint32_t>(LastSpatialCanvasRect.Width  * PixelScale), 192u, 2048u);
        const uint32_t TargetH = std::clamp(static_cast<uint32_t>(LastSpatialCanvasRect.Height * PixelScale), 192u, 2048u);

        if (GpuRasterizer != nullptr && GpuRasterizer->Ready() && ImGuiPresenter != nullptr)
        {
            if (GpuRasterizer->RenderSpatialViewport(TargetW, TargetH, *Session, nullptr) &&
                GpuRasterizer->QuerySpatialViewportView() != VK_NULL_HANDLE)
            {
                const uint64_t SpatialHandle = ImGuiPresenter->RegisterOrUpdateExternalImage(
                    0xF700'7001'0000'0001ull,
                    GpuRasterizer->QuerySpatialGeneration(),
                    GpuRasterizer->QuerySpatialViewportView());
                if (SpatialHandle != 0ull)
                {
                    Surface.FillTexturedRectangle(
                        LastSpatialCanvasRect,
                        nullptr,
                        SpatialHandle,
                        ColorRgba{ 255u, 255u, 255u, 255u },
                        { 0.0f, 0.0f },
                        { 1.0f, 1.0f },
                        10.0f);
                }
            }
        }
        else if (Session->RenderSpatialViewportRgba8(TargetW, TargetH, SpatialRgbaBuffer))
        {
            UploadViewportTexturePixels(SpatialTexture, SpatialTexWidth, SpatialTexHeight, TargetW, TargetH, SpatialRgbaBuffer);
            if (SpatialTexture.Pixels != nullptr)
            {
                Surface.FillTexturedRectangle(LastSpatialCanvasRect, &SpatialTexture, { 0.0f, 0.0f }, { 1.0f, 1.0f }, 10.0f);
            }
        }
        Surface.StrokeRectangle(LastSpatialCanvasRect, Theme.BorderSubtle, 10.0f, 1.0f);

        // Top-left "3D SURFACE VIEWPORT" pill (cards-paint.png parity)
        const Rectangle2D ViewportTagPillR{ LastSpatialCanvasRect.X + 12.0f, LastSpatialCanvasRect.Y + 12.0f, 128.0f, 22.0f };
        Surface.FillRectangle(ViewportTagPillR, ColorRgba{ 16u, 17u, 20u, 210u }, 11.0f);
        Surface.StrokeRectangle(ViewportTagPillR, Theme.BorderSubtle, 11.0f, 1.0f);
        WorkspaceAppearance::ConstructWeightedText(
            Surface, FontWeightClass::SemiBold, { ViewportTagPillR.X + 10.0f, ViewportTagPillR.Y + 4.5f }, 7.8f, Theme.TextMuted, "3D SURFACE VIEWPORT");

        // Floating HUD Curve Commit / Clear bar when Curve3D knots are placed
        bool ConsumedCurveHudClick = false;
        if (Session->ActiveTool == PaintToolCategory::Curve3D && !Session->ActiveCurvePoints3D.empty())
        {
            const Rectangle2D CommitBtnR{ LastSpatialCanvasRect.Right() - 188.0f, LastSpatialCanvasRect.Y + 12.0f, 108.0f, 24.0f };
            const Rectangle2D ClearBtnR { LastSpatialCanvasRect.Right() - 74.0f,  LastSpatialCanvasRect.Y + 12.0f, 62.0f,  24.0f };
            if (ConstructHeaderActionCapsule(Surface, CommitBtnR, ControlIcon::CircleCheck, "Commit Curve", false, true, Theme, Cursor, !PopupOpen && Pressed))
            {
                (void)Session->FinalizeActiveCurve3DStroke();
                ConsumedCurveHudClick = true;
            }
            if (ConstructHeaderActionCapsule(Surface, ClearBtnR, ControlIcon::CloseCross, "Clear", false, false, Theme, Cursor, !PopupOpen && Pressed))
            {
                Session->ClearActiveCurve3DStroke();
                ConsumedCurveHudClick = true;
            }
        }

        // Bottom HUD hint + active tool size readout (cards-paint.png parity)
        WorkspaceAppearance::ConstructTruncatedText(
            Surface,
            FontWeightClass::Regular,
            { LastSpatialCanvasRect.X + 14.0f, LastSpatialCanvasRect.Bottom() - 20.0f },
            LastSpatialCanvasRect.Width - 150.0f,
            8.2f,
            Theme.TextFaint,
            "Drag paint · Right-drag orbit · Wheel zoom · U 3D Curve · D 3D Gradient · T Text · Right-click tool Studio");

        const char* ActiveToolTag = "Brush";
        int32_t ActiveSizePx = Session->Brush.PixelRadius;
        if (Session->ActiveTool == PaintToolCategory::Eraser)          { ActiveToolTag = "Eraser";      ActiveSizePx = Session->Brush.EraserRadius; }
        else if (Session->ActiveTool == PaintToolCategory::Fill)       { ActiveToolTag = "Fill";        ActiveSizePx = Session->Brush.FillTolerance; }
        else if (Session->ActiveTool == PaintToolCategory::Gradient3D) { ActiveToolTag = "3D Gradient"; }
        else if (Session->ActiveTool == PaintToolCategory::Curve3D)    { ActiveToolTag = "3D Curve";    }
        else if (Session->ActiveTool == PaintToolCategory::Stamp)      { ActiveToolTag = "Stamp";       ActiveSizePx = Session->Brush.StampSizePx; }
        else if (Session->ActiveTool == PaintToolCategory::Text)       { ActiveToolTag = "Text";        ActiveSizePx = Session->Brush.TextSizePx;  }
        else if (Session->ActiveTool == PaintToolCategory::Sample)     { ActiveToolTag = "Eyedropper";  ActiveSizePx = 1; }
        else if (Session->ActiveTool == PaintToolCategory::Move)       { ActiveToolTag = "Transform";   ActiveSizePx = Session->Brush.MoveScalePct; }
        char ToolReadoutBuf[48];
        std::snprintf(ToolReadoutBuf, sizeof(ToolReadoutBuf), "%s · %dpx", ActiveToolTag, static_cast<int>(ActiveSizePx));
        WorkspaceAppearance::ConstructWeightedText(
            Surface,
            FontWeightClass::Medium,
            { LastSpatialCanvasRect.Right() - 104.0f, LastSpatialCanvasRect.Bottom() - 20.0f },
            8.4f,
            Theme.TextMuted,
            ToolReadoutBuf);

        // NOTE: 3D Gradient Point spheres/rings, 3D Curve knots, and 3D Surface Brush/Stamp cursors are rendered 100% on the GPU in PaintSpatialViewport.slang!
        if (!PopupOpen && !ConsumedCurveHudClick && LastSpatialCanvasRect.Contains(Cursor))
        {
            const float NormX = std::clamp((Cursor.X - LastSpatialCanvasRect.X) / std::max(1.0f, LastSpatialCanvasRect.Width),  0.0f, 1.0f);
            const float NormY = std::clamp((Cursor.Y - LastSpatialCanvasRect.Y) / std::max(1.0f, LastSpatialCanvasRect.Height), 0.0f, 1.0f);

            if (std::abs(Input.WheelDeltaY) > 1.0e-4f)
            {
                Session->ZoomCameraByFactor(Input.WheelDeltaY > 0.0f ? 0.91f : 1.10f);
            }
            if (Input.SecondaryPressed)
            {
                SecondaryPressInCanvas = true;
                SecondaryDragDistPx    = 0.0f;
            }
            if (Input.SecondaryDown && SecondaryPressInCanvas)
            {
                SecondaryDragDistPx += std::hypot(Input.PointerDeltaX, Input.PointerDeltaY);
                if (SecondaryDragDistPx > 4.0f)
                {
                    Session->OrbitCameraByDelta(-Input.PointerDeltaX * 0.011f, Input.PointerDeltaY * 0.011f);
                }
            }
            else if (Input.SecondaryReleased && SecondaryPressInCanvas)
            {
                if (SecondaryDragDistPx <= 4.0f)
                {
                    ViewportContextMenuOpen = true;
                    ViewportContextMenuPos  = Cursor;
                }
                SecondaryPressInCanvas = false;
                SecondaryDragDistPx    = 0.0f;
            }
            else if (Input.MiddleDown)
            {
                Session->PanCameraByDelta(-Input.PointerDeltaX * 0.0035f, Input.PointerDeltaY * 0.0035f);
            }
            else if (Input.PrimaryPointer.Pressed || Input.PrimaryPointer.Down)
            {
                if (!Session->ApplyViewportPointerStroke(NormX, NormY, Input.PrimaryPointer.Pressed, false) &&
                    Input.PrimaryPointer.Down &&
                    !Session->StrokeActive &&
                    (std::abs(Input.PointerDeltaX) > 0.1f || std::abs(Input.PointerDeltaY) > 0.1f))
                {
                    Session->OrbitCameraByDelta(-Input.PointerDeltaX * 0.010f, Input.PointerDeltaY * 0.010f);
                }
            }
            else if (GpuRasterizer != nullptr && GpuRasterizer->Ready() &&
                     (std::abs(NormX - LastHoverNormX) > 0.001f || std::abs(NormY - LastHoverNormY) > 0.001f))
            {
                LastHoverNormX = NormX;
                LastHoverNormY = NormY;
                const uint32_t ViewW = std::max(1u, GpuRasterizer->QuerySpatialWidthPx());
                const uint32_t ViewH = std::max(1u, GpuRasterizer->QuerySpatialHeightPx());
                const int32_t  Px    = std::clamp(static_cast<int32_t>(NormX * static_cast<float>(ViewW)), 0, static_cast<int32_t>(ViewW) - 1);
                const int32_t  Py    = std::clamp(static_cast<int32_t>(NormY * static_cast<float>(ViewH)), 0, static_cast<int32_t>(ViewH) - 1);
                Session->HoverSurfaceHit                = GpuRasterizer->PickSpatialSurfaceGpu(Px, Py);
                Session->HoverSurfaceHit.ScreenNormX    = NormX;
                Session->HoverSurfaceHit.ScreenNormY    = NormY;
                Session->HoverSurfaceHit.FromThreeDView = true;
            }
        }
    }

    if (LastUvCanvasRect.Width > 24.0f && LastUvCanvasRect.Height > 24.0f)
    {
        const float PixelScale = std::max(1.0f, Surface.QueryScale());
        const uint32_t UvW = std::clamp(static_cast<uint32_t>(LastUvCanvasRect.Width  * PixelScale), 192u, 2048u);
        const uint32_t UvH = std::clamp(static_cast<uint32_t>(LastUvCanvasRect.Height * PixelScale), 192u, 2048u);

        if (GpuRasterizer != nullptr && GpuRasterizer->Ready() && ImGuiPresenter != nullptr)
        {
            if (GpuRasterizer->RenderUvCanvasViewport(UvW, UvH, *Session, nullptr) &&
                GpuRasterizer->QueryUvViewportView() != VK_NULL_HANDLE)
            {
                const uint64_t UvHandle = ImGuiPresenter->RegisterOrUpdateExternalImage(
                    0xF700'7001'0000'0002ull,
                    GpuRasterizer->QueryUvGeneration(),
                    GpuRasterizer->QueryUvViewportView());
                if (UvHandle != 0ull)
                {
                    Surface.FillTexturedRectangle(
                        LastUvCanvasRect,
                        nullptr,
                        UvHandle,
                        ColorRgba{ 255u, 255u, 255u, 255u },
                        { 0.0f, 0.0f },
                        { 1.0f, 1.0f },
                        10.0f);
                }
            }
        }
        else if (Session->RenderUvCanvasRgba8(UvW, UvH, UvRgbaBuffer))
        {
            UploadViewportTexturePixels(UvCanvasTexture, UvTexWidth, UvTexHeight, UvW, UvH, UvRgbaBuffer);
            if (UvCanvasTexture.Pixels != nullptr)
            {
                Surface.FillTexturedRectangle(LastUvCanvasRect, &UvCanvasTexture, { 0.0f, 0.0f }, { 1.0f, 1.0f }, 10.0f);
            }
        }
        Surface.StrokeRectangle(LastUvCanvasRect, Theme.BorderSubtle, 10.0f, 1.0f);

        const Rectangle2D UvTagPillR{ LastUvCanvasRect.X + 12.0f, LastUvCanvasRect.Y + 12.0f, 128.0f, 22.0f };
        Surface.FillRectangle(UvTagPillR, ColorRgba{ 16u, 17u, 20u, 210u }, 11.0f);
        Surface.StrokeRectangle(UvTagPillR, Theme.BorderSubtle, 11.0f, 1.0f);
        WorkspaceAppearance::ConstructWeightedText(
            Surface,
            FontWeightClass::SemiBold,
            { UvTagPillR.X + 10.0f, UvTagPillR.Y + 4.5f },
            7.8f,
            Theme.TextMuted,
            Session->ActiveUvSetIndex == 1u ? "2D UV1 ATLAS (AUTO)" : "2D UV0 ATLAS");

        if (!PopupOpen && LastUvCanvasRect.Contains(Cursor))
        {
            const float NormX = std::clamp((Cursor.X - LastUvCanvasRect.X) / std::max(1.0f, LastUvCanvasRect.Width),  0.0f, 1.0f);
            const float NormY = std::clamp((Cursor.Y - LastUvCanvasRect.Y) / std::max(1.0f, LastUvCanvasRect.Height), 0.0f, 1.0f);
            if (std::abs(Input.WheelDeltaY) > 1.0e-4f)
            {
                Session->UvZoomFraction = std::clamp(Session->UvZoomFraction * (Input.WheelDeltaY > 0.0f ? 1.12f : 0.89f), 0.35f, 6.0f);
            }
            if (Input.SecondaryPressed)
            {
                SecondaryPressInCanvas = true;
                SecondaryDragDistPx    = 0.0f;
            }
            if (Input.SecondaryDown && SecondaryPressInCanvas)
            {
                SecondaryDragDistPx += std::hypot(Input.PointerDeltaX, Input.PointerDeltaY);
                if (SecondaryDragDistPx > 4.0f)
                {
                    const float Zoom = std::max(0.2f, Session->UvZoomFraction);
                    Session->UvPanOffsetU = std::clamp(Session->UvPanOffsetU + Input.PointerDeltaX / (std::max(64.0f, LastUvCanvasRect.Width)  * Zoom), -0.85f, 0.85f);
                    Session->UvPanOffsetV = std::clamp(Session->UvPanOffsetV + Input.PointerDeltaY / (std::max(64.0f, LastUvCanvasRect.Height) * Zoom), -0.85f, 0.85f);
                }
            }
            else if (Input.SecondaryReleased && SecondaryPressInCanvas)
            {
                if (SecondaryDragDistPx <= 4.0f)
                {
                    ViewportContextMenuOpen = true;
                    ViewportContextMenuPos  = Cursor;
                }
                SecondaryPressInCanvas = false;
                SecondaryDragDistPx    = 0.0f;
            }
            else if (Input.MiddleDown)
            {
                const float Zoom = std::max(0.2f, Session->UvZoomFraction);
                Session->UvPanOffsetU = std::clamp(Session->UvPanOffsetU + Input.PointerDeltaX / (std::max(64.0f, LastUvCanvasRect.Width)  * Zoom), -0.85f, 0.85f);
                Session->UvPanOffsetV = std::clamp(Session->UvPanOffsetV + Input.PointerDeltaY / (std::max(64.0f, LastUvCanvasRect.Height) * Zoom), -0.85f, 0.85f);
            }
            else if (Input.PrimaryPointer.Pressed || Input.PrimaryPointer.Down)
            {
                (void)Session->ApplyViewportPointerStroke(NormX, NormY, Input.PrimaryPointer.Pressed, true);
            }
            else
            {
                const float Aspect  = std::max(1.0f, LastUvCanvasRect.Width) / std::max(1.0f, LastUvCanvasRect.Height);
                const float Zoom    = std::max(0.15f, Session->UvZoomFraction);
                const float ScaleX  = std::max(1.0f, Aspect);
                const float ScaleY  = std::max(1.0f, 1.0f / std::max(1.0e-4f, Aspect));
                const float SampleX = ((NormX - 0.5f) * ScaleX) / Zoom + 0.5f - Session->UvPanOffsetU;
                const float SampleY = ((NormY - 0.5f) * ScaleY) / Zoom + 0.5f - Session->UvPanOffsetV;
                const float RawU    = SampleX;
                const float RawV    = 1.0f - SampleY;
                if (SampleX >= 0.0f && SampleX <= 1.0f && SampleY >= 0.0f && SampleY <= 1.0f &&
                    GpuRasterizer != nullptr && GpuRasterizer->Ready())
                {
                    Session->HoverSurfaceHit = GpuRasterizer->QueryUvSurfaceAttributesGpu(RawU, RawV);
                }
                else
                {
                    Session->HoverSurfaceHit = PaintSurfaceHitReading{};
                }
                Session->HoverSurfaceHit.U              = std::clamp(RawU, 0.0f, 1.0f);
                Session->HoverSurfaceHit.V              = std::clamp(RawV, 0.0f, 1.0f);
                Session->HoverSurfaceHit.ScreenNormX    = NormX;
                Session->HoverSurfaceHit.ScreenNormY    = NormY;
                Session->HoverSurfaceHit.FromThreeDView = false;
            }
        }
    }

    //======================================================================================================================
    // 4. HEADER DROPDOWN SHEETS (Resolution, View Mode [All 22 OpenPBR Channels], More Tools, Save & Export)
    //======================================================================================================================
    if (ResolutionSheetOpen)
    {
        constexpr std::array<uint32_t, 4u> ResOptions {{ 512u, 1024u, 2048u, 4096u }};
        const Rectangle2D SheetR{ ResBtnR.X, ResBtnR.Bottom() + 4.0f, 104.0f, 112.0f };
        Surface.FillRectangle(SheetR, Theme.NestedSurface, 10.0f);
        Surface.StrokeRectangle(SheetR, Theme.BorderStrong, 10.0f, 1.0f);
        for (std::size_t I = 0u; I < ResOptions.size(); ++I)
        {
            const Rectangle2D RowR{ SheetR.X + 5.0f, SheetR.Y + 5.0f + static_cast<float>(I) * 25.0f, SheetR.Width - 10.0f, 23.0f };
            const bool Active = (Session->ResolutionPx == ResOptions[I]);
            const bool Hover  = RowR.Contains(Cursor);
            if (Active || Hover)
            {
                Surface.FillRectangle(RowR, Active ? Theme.AccentSoft : Theme.HoverSurface, 6.0f);
            }
            char Label[24];
            std::snprintf(Label, sizeof(Label), "%u px", ResOptions[I]);
            WorkspaceAppearance::ConstructWeightedText(
                Surface, Active ? FontWeightClass::SemiBold : FontWeightClass::Regular, { RowR.X + 8.0f, RowR.Y + 4.0f }, 9.5f, Theme.TextPrimary, Label);
            if (Pressed && Hover)
            {
                Session->AssignResolution(ResOptions[I]);
                ResolutionSheetOpen = false;
                break;
            }
        }
        if (Pressed && !SheetR.Contains(Cursor) && !ResBtnR.Contains(Cursor))
        {
            ResolutionSheetOpen = false;
        }
    }

    if (ViewModeSheetOpen)
    {
        const auto& ChLabels = TexturePaintSession::QueryViewChannelLabels();
        const float SheetW = 296.0f;
        const float SheetH = 336.0f;
        const Rectangle2D SheetR{
            std::min(ViewBtnR.X, Bounds.Right() - SheetW - 8.0f),
            ViewBtnR.Bottom() + 4.0f,
            SheetW,
            SheetH
        };
        Surface.FillRectangle(SheetR, Theme.NestedSurface, 10.0f);
        Surface.StrokeRectangle(SheetR, Theme.BorderStrong, 10.0f, 1.0f);

        float Vy = SheetR.Y + 6.0f;
        WorkspaceAppearance::ConstructWeightedText(Surface, FontWeightClass::Bold, { SheetR.X + 10.0f, Vy }, 7.6f, Theme.TextFaint, "VIEWPORT LAYOUT");
        Vy += 14.0f;

        constexpr std::array<const char*, 3u> LayoutNames {{ "3D Only", "3D + 2D", "2D UV" }};
        uint32_t LayoutOrd = static_cast<uint32_t>(Session->ViewportLayout);
        if (ConstructSegmentedCapsuleRow(Surface, { SheetR.X + 8.0f, Vy, SheetR.Width - 16.0f, 24.0f }, LayoutNames.data(), 3u, LayoutOrd, Theme, Cursor, Pressed))
        {
            Session->ViewportLayout = static_cast<PaintViewportLayout>(LayoutOrd);
            ViewModeSheetOpen       = false;
        }
        Vy += 32.0f;

        WorkspaceAppearance::ConstructWeightedText(Surface, FontWeightClass::Bold, { SheetR.X + 10.0f, Vy }, 7.6f, Theme.TextFaint, "SURFACE INSPECTION (LIT PBR + 22 CHANNELS)");
        Vy += 14.0f;

        const float ColW = (SheetR.Width - 20.0f) * 0.5f;
        for (std::size_t CIdx = 0u; CIdx < ChLabels.size(); ++CIdx)
        {
            const std::size_t Col = CIdx % 2u;
            const std::size_t Row = CIdx / 2u;
            const Rectangle2D RowR{
                SheetR.X + 8.0f + static_cast<float>(Col) * (ColW + 4.0f),
                Vy + static_cast<float>(Row) * 22.0f,
                ColW,
                20.0f
            };
            const bool Active = (Session->ViewChannelIndex == static_cast<uint32_t>(CIdx));
            const bool Hover  = RowR.Contains(Cursor);
            if (Active || Hover)
            {
                Surface.FillRectangle(RowR, Active ? Theme.AccentSoft : Theme.HoverSurface, 5.0f);
            }
            WorkspaceAppearance::ConstructTruncatedText(
                Surface, Active ? FontWeightClass::SemiBold : FontWeightClass::Regular,
                { RowR.X + 6.0f, RowR.Y + 3.0f }, RowR.Width - 10.0f, 8.6f, Theme.TextPrimary,
                CIdx == 0u ? "Lit OpenPBR" : ChLabels[CIdx]);
            if (Pressed && Hover)
            {
                Session->ViewChannelIndex = static_cast<uint32_t>(CIdx);
                ViewModeSheetOpen         = false;
                break;
            }
        }
        if (Pressed && !SheetR.Contains(Cursor) && !ViewBtnR.Contains(Cursor))
        {
            ViewModeSheetOpen = false;
        }
    }

    if (SaveSheetOpen)
    {
        const Rectangle2D SheetR{ SaveBtnR.Right() - 204.0f, SaveBtnR.Bottom() + 4.0f, 204.0f, 108.0f };
        Surface.FillRectangle(SheetR, Theme.NestedSurface, 10.0f);
        Surface.StrokeRectangle(SheetR, Theme.BorderStrong, 10.0f, 1.0f);

        struct SaveOptionSpec { const char* Label; uint32_t Action; bool IsExport; };
        constexpr std::array<SaveOptionSpec, 4u> SaveItems {{
            { "Save Project (.PaintSpace)",    0u, false },
            { "Save .TextureSpace Asset",      1u, false },
            { "Export Active Map (PNG)",       0u, true  },
            { "Export All PBR Maps (PNG)",     1u, true  },
        }};
        for (std::size_t I = 0u; I < SaveItems.size(); ++I)
        {
            const Rectangle2D RowR{ SheetR.X + 5.0f, SheetR.Y + 5.0f + static_cast<float>(I) * 25.0f, SheetR.Width - 10.0f, 23.0f };
            if (RowR.Contains(Cursor))
            {
                Surface.FillRectangle(RowR, Theme.HoverSurface, 6.0f);
            }
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Medium, { RowR.X + 8.0f, RowR.Y + 4.0f }, 9.0f, Theme.TextPrimary, SaveItems[I].Label);
            if (Pressed && RowR.Contains(Cursor))
            {
                if (SaveItems[I].IsExport)
                {
                    if (ExportActionCallback) ExportActionCallback(SaveItems[I].Action);
                }
                else
                {
                    if (SaveActionCallback) SaveActionCallback(SaveItems[I].Action);
                }
                SaveSheetOpen = false;
                break;
            }
        }
        if (Pressed && !SheetR.Contains(Cursor) && !SaveBtnR.Contains(Cursor))
        {
            SaveSheetOpen = false;
        }
    }

    if (MoreToolsSheetOpen)
    {
        const auto& Studies = TexturePaintSession::QueryStudyRegistry();
        const Rectangle2D SheetR{ MoreToolsBtnR.Right() - 184.0f, MoreToolsBtnR.Bottom() + 4.0f, 184.0f, 236.0f };
        Surface.FillRectangle(SheetR, Theme.NestedSurface, 10.0f);
        Surface.StrokeRectangle(SheetR, Theme.BorderStrong, 10.0f, 1.0f);

        float Sy = SheetR.Y + 6.0f;
        WorkspaceAppearance::ConstructWeightedText(Surface, FontWeightClass::SemiBold, { SheetR.X + 10.0f, Sy }, 8.0f, Theme.TextFaint, "STUDY MESH");
        Sy += 16.0f;
        for (std::size_t I = 0u; I < Studies.size(); ++I)
        {
            const Rectangle2D RowR{ SheetR.X + 5.0f, Sy, SheetR.Width - 10.0f, 23.0f };
            const bool Active = (Session->Study == Studies[I].Asset && Session->CustomStudyMeshPath.empty());
            const bool Hover  = RowR.Contains(Cursor);
            if (Active || Hover)
            {
                Surface.FillRectangle(RowR, Active ? Theme.AccentSoft : Theme.HoverSurface, 6.0f);
            }
            WorkspaceAppearance::ConstructWeightedText(
                Surface, Active ? FontWeightClass::SemiBold : FontWeightClass::Regular, { RowR.X + 8.0f, RowR.Y + 4.0f }, 9.4f, Theme.TextPrimary, Studies[I].Label);
            if (Pressed && Hover)
            {
                Session->SelectStudy(Studies[I].Asset);
                MoreToolsSheetOpen = false;
                break;
            }
            Sy += 24.0f;
        }
        Sy += 4.0f;
        const Rectangle2D WireRowR{ SheetR.X + 5.0f, Sy, SheetR.Width - 10.0f, 24.0f };
        if (WireRowR.Contains(Cursor))
        {
            Surface.FillRectangle(WireRowR, Theme.HoverSurface, 6.0f);
        }
        WorkspaceAppearance::ConstructWeightedText(
            Surface, FontWeightClass::Medium, { WireRowR.X + 8.0f, WireRowR.Y + 4.5f }, 9.4f, Theme.TextPrimary,
            Session->WireframeOverlay ? "Hide Wireframe" : "Show Wireframe");
        if (Pressed && WireRowR.Contains(Cursor))
        {
            Session->WireframeOverlay = !Session->WireframeOverlay;
            MoreToolsSheetOpen        = false;
        }
        Sy += 25.0f;

        const Rectangle2D ImpRowR{ SheetR.X + 5.0f, Sy, SheetR.Width - 10.0f, 24.0f };
        if (ImpRowR.Contains(Cursor))
        {
            Surface.FillRectangle(ImpRowR, Theme.HoverSurface, 6.0f);
        }
        WorkspaceAppearance::ConstructWeightedText(
            Surface, FontWeightClass::Medium, { ImpRowR.X + 8.0f, ImpRowR.Y + 4.5f }, 9.2f, Theme.TextPrimary, "Import Mesh / Stamp...");
        if (Pressed && ImpRowR.Contains(Cursor))
        {
            if (ImportActionCallback) ImportActionCallback();
            MoreToolsSheetOpen = false;
        }
        Sy += 25.0f;

        const Rectangle2D StudioRowR{ SheetR.X + 5.0f, Sy, SheetR.Width - 10.0f, 24.0f };
        if (StudioRowR.Contains(Cursor))
        {
            Surface.FillRectangle(StudioRowR, Theme.HoverSurface, 6.0f);
        }
        WorkspaceAppearance::ConstructWeightedText(
            Surface, FontWeightClass::SemiBold, { StudioRowR.X + 8.0f, StudioRowR.Y + 4.5f }, 9.4f, Theme.TextPrimary, "Open Brush Studio...");
        if (Pressed && StudioRowR.Contains(Cursor))
        {
            BrushStudioModalOpen = true;
            MoreToolsSheetOpen   = false;
        }

        if (Pressed && !SheetR.Contains(Cursor) && !MoreToolsBtnR.Contains(Cursor))
        {
            MoreToolsSheetOpen = false;
        }
    }

    //======================================================================================================================
    // 5. FLOATING BRUSH STUDIO MENU (.cd-brush-menu: Paint, Stamp, Erase, Fill, Gradient, Text, Curve, Move)
    //======================================================================================================================
    if (BrushStudioModalOpen)
    {
        const float ModalW = std::min(720.0f, Bounds.Width - 24.0f);
        const float ModalH = std::min(580.0f, Bounds.Height - 24.0f);
        const Rectangle2D ModalR{
            Bounds.X + (Bounds.Width - ModalW) * 0.5f,
            Bounds.Y + 84.0f,
            ModalW,
            ModalH
        };

        // Soft drop shadow (no full-screen canvas dim backdrop, matching cards-brush-library.png & cards-brush-stamp.png)
        Surface.FillRectangle({ ModalR.X - 4.0f, ModalR.Y + 6.0f, ModalR.Width + 8.0f, ModalR.Height + 8.0f }, ColorRgba{ 0u, 0u, 0u, 110u }, 18.0f);
        Surface.FillRectangle(ModalR, ColorRgba{ 24u, 25u, 28u, 255u }, 16.0f);
        Surface.StrokeRectangle(ModalR, ColorRgba{ 255u, 255u, 255u, 24u }, 16.0f, 1.0f);

        const bool IsTextStudio     = (Session->InspectorTab == BrushInspectorTab::Text     || Session->ActiveTool == PaintToolCategory::Text);
        const bool IsStampStudio    = (Session->InspectorTab == BrushInspectorTab::Stamp    || Session->ActiveTool == PaintToolCategory::Stamp);
        const bool IsEraseStudio    = (Session->InspectorTab == BrushInspectorTab::Erase    || Session->ActiveTool == PaintToolCategory::Eraser);
        const bool IsFillStudio     = (Session->InspectorTab == BrushInspectorTab::Fill     || Session->ActiveTool == PaintToolCategory::Fill);
        const bool IsGradientStudio = (Session->InspectorTab == BrushInspectorTab::Gradient || Session->ActiveTool == PaintToolCategory::Gradient3D);
        const bool IsCurveStudio    = (Session->InspectorTab == BrushInspectorTab::Curve    || Session->ActiveTool == PaintToolCategory::Curve3D);
        const bool IsMoveStudio     = (Session->InspectorTab == BrushInspectorTab::Move     || Session->ActiveTool == PaintToolCategory::Move);

        const char* ContextBadgeTag = "PAINT";
        ControlIcon StudioIcon      = ControlIcon::BrushTool;
        ColorRgba   StudioIconTint  = ColorRgba{ 240u, 102u, 144u, 255u };
        std::string StudioTitle     = "Brush Studio";
        std::string StudioSub       = "Hog Bristle Flat #12 (Oil) · 3 edited";

        const auto& Presets      = TexturePaintSession::QueryBrushLibraryRegistry();
        const auto& ActivePreset = Presets[std::min<std::size_t>(Session->Brush.ActivePresetIndex, Presets.size() - 1u)];

        if (IsStampStudio)
        {
            ContextBadgeTag = "STAMP";
            StudioIcon      = ControlIcon::StampTool;
            StudioIconTint  = ColorRgba{ 88u, 214u, 141u, 255u };
            StudioTitle     = "Stamp Studio";
            StudioSub       = "Decals · click, drag or grid";
        }
        else if (IsEraseStudio)
        {
            ContextBadgeTag = "ERASE";
            StudioIcon      = ControlIcon::EraserTool;
            StudioIconTint  = ColorRgba{ 240u, 120u, 100u, 255u };
            StudioTitle     = "Eraser Studio";
            StudioSub       = "Remove paint per channel";
        }
        else if (IsFillStudio)
        {
            ContextBadgeTag = "FILL";
            StudioIcon      = ControlIcon::FillBucket;
            StudioIconTint  = ColorRgba{ 96u, 165u, 250u, 255u };
            StudioTitle     = "Fill Studio";
            StudioSub       = "Flood regions and similar colour";
        }
        else if (IsGradientStudio)
        {
            ContextBadgeTag = "GRADIENT";
            StudioIcon      = ControlIcon::PointGradient;
            StudioIconTint  = ColorRgba{ 74u, 222u, 180u, 255u };
            StudioTitle     = "Gradient Studio";
            StudioSub       = "Linear, radial and 3D point ramps";
        }
        else if (IsTextStudio)
        {
            ContextBadgeTag = "TEXT";
            StudioIcon      = ControlIcon::TextType;
            StudioIconTint  = ColorRgba{ 192u, 132u, 252u, 255u };
            StudioTitle     = "Text Studio";
            StudioSub       = "Lettering painted into the texture";
        }
        else if (IsCurveStudio)
        {
            ContextBadgeTag = "CURVE";
            StudioIcon      = ControlIcon::VectorCurve;
            StudioIconTint  = ColorRgba{ 251u, 191u, 36u, 255u };
            StudioTitle     = "Curve Studio";
            StudioSub       = "3D spline stroke along surface";
        }
        else if (IsMoveStudio)
        {
            ContextBadgeTag = "MOVE";
            StudioIcon      = ControlIcon::MoveArrows;
            StudioIconTint  = ColorRgba{ 163u, 230u, 53u, 255u };
            StudioTitle     = "Transform Studio";
            StudioSub       = "Translate, scale and rotate layer UV";
        }
        else
        {
            ContextBadgeTag = "PAINT";
            StudioIcon      = ControlIcon::BrushTool;
            StudioIconTint  = ColorRgba{ 240u, 102u, 144u, 255u };
            StudioTitle     = "Brush Studio";
            StudioSub       = std::string(ActivePreset.Label) + " (Oil) · 3 edited";
        }

        // Outer Context Menu Bar ("Brush Studio  <TOOL>" + Close X, matching cards-brush-library.png & cards-brush-stamp.png)
        const Rectangle2D OuterTopBarR{ ModalR.X, ModalR.Y, ModalR.Width, 38.0f };
        WorkspaceAppearance::ConstructWeightedText(
            Surface, FontWeightClass::SemiBold, { OuterTopBarR.X + 18.0f, OuterTopBarR.Y + 11.0f }, 11.0f, Theme.TextPrimary, "Brush Studio");
        WorkspaceAppearance::ConstructWeightedText(
            Surface, FontWeightClass::Bold, { OuterTopBarR.X + 96.0f, OuterTopBarR.Y + 12.5f }, 8.6f, ColorRgba{ 232u, 194u, 122u, 255u }, ContextBadgeTag);

        const Rectangle2D OuterCloseBtnR{ OuterTopBarR.Right() - 38.0f, OuterTopBarR.Y + 6.0f, 26.0f, 26.0f };
        if (ConstructHeaderIconButton(Surface, OuterCloseBtnR, ControlIcon::CloseCross, false, true, Theme, Cursor, Pressed))
        {
            BrushStudioModalOpen = false;
        }

        // Inner Card Container inside ModalR
        const Rectangle2D InnerCardR{ ModalR.X + 10.0f, OuterTopBarR.Bottom() + 2.0f, ModalR.Width - 20.0f, ModalR.Height - 50.0f };
        Surface.FillRectangle(InnerCardR, Theme.PaneBackground, 12.0f);
        Surface.StrokeRectangle(InnerCardR, Theme.BorderSubtle, 12.0f, 1.0f);

        const Rectangle2D HeadR{ InnerCardR.X, InnerCardR.Y, InnerCardR.Width, 48.0f };
        Surface.StrokeLine({ HeadR.X, HeadR.Bottom() }, { HeadR.Right(), HeadR.Bottom() }, Theme.BorderSubtle, 1.0f);

        VectorIconRepository::ConstructControl(
            Surface, StudioIcon, VectorIconPlacement{ HeadR.X + 16.0f, HeadR.Y + 15.0f, 16.0f, StudioIconTint, 1.75f });
        WorkspaceAppearance::ConstructTruncatedText(
            Surface, FontWeightClass::Bold, { HeadR.X + 42.0f, HeadR.Y + 9.0f }, HeadR.Width - 250.0f, 12.2f, Theme.TextPrimary, StudioTitle);
        WorkspaceAppearance::ConstructTruncatedText(
            Surface, FontWeightClass::Regular, { HeadR.X + 42.0f, HeadR.Y + 26.0f }, HeadR.Width - 250.0f, 8.6f, Theme.TextFaint, StudioSub);

        float HBtnX = HeadR.Right() - 12.0f - 26.0f;
        const float HBtnY = HeadR.Y + 11.0f;
        (void)ConstructHeaderIconButton(Surface, { HBtnX, HBtnY, 26.0f, 26.0f }, ControlIcon::DownloadExport, false, true, Theme, Cursor, Pressed);
        HBtnX -= 29.0f;
        if (ConstructHeaderIconButton(Surface, { HBtnX, HBtnY, 26.0f, 26.0f }, ControlIcon::RefreshCycle, false, true, Theme, Cursor, Pressed))
        {
            Session->SelectBrushPreset(6u);
        }
        HBtnX -= 29.0f;
        if (ConstructHeaderIconButton(Surface, { HBtnX, HBtnY, 26.0f, 26.0f }, ControlIcon::RedoArrow, false, Session->QueryRedoAvailable(), Theme, Cursor, Pressed))
        {
            Session->ApplyRedo();
        }
        HBtnX -= 29.0f;
        if (ConstructHeaderIconButton(Surface, { HBtnX, HBtnY, 26.0f, 26.0f }, ControlIcon::UndoArrow, false, Session->QueryUndoAvailable(), Theme, Cursor, Pressed))
        {
            Session->ApplyUndo();
        }

        const float NavW = 176.0f;
        const Rectangle2D NavColR{ InnerCardR.X, HeadR.Bottom() + 1.0f, NavW, InnerCardR.Height - HeadR.Height - 1.0f };
        const Rectangle2D RightPaneR{ NavColR.Right() + 1.0f, NavColR.Y, InnerCardR.Width - NavW - 1.0f, NavColR.Height };
        Surface.StrokeLine({ NavColR.Right(), NavColR.Y }, { NavColR.Right(), NavColR.Bottom() }, Theme.BorderSubtle, 1.0f);

        std::span<const BrushStudioSectionSpec> NavItems(BrushSectionsCatalog);
        if (IsTextStudio)          NavItems = std::span<const BrushStudioSectionSpec>(TextSectionsCatalog);
        else if (IsStampStudio)    NavItems = std::span<const BrushStudioSectionSpec>(StampSectionsCatalog);
        else if (IsEraseStudio)    NavItems = std::span<const BrushStudioSectionSpec>(EraseSectionsCatalog);
        else if (IsFillStudio)     NavItems = std::span<const BrushStudioSectionSpec>(FillSectionsCatalog);
        else if (IsGradientStudio) NavItems = std::span<const BrushStudioSectionSpec>(GradientSectionsCatalog);

        float NavY = NavColR.Y + 8.0f;
        for (std::size_t SIdx = 0u; SIdx < NavItems.size(); ++SIdx)
        {
            const auto& Sec = NavItems[SIdx];
            if (SIdx == 1u)
            {
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Bold, { NavColR.X + 14.0f, NavY + 2.0f }, 7.6f, Theme.TextFaint, ContextBadgeTag);
                NavY += 16.0f;
            }
            const Rectangle2D SecRowR{ NavColR.X + 8.0f, NavY, NavColR.Width - 16.0f, 29.0f };
            const bool ActiveSec = (Session->InspectorSubTab == Sec.SubTab);
            const bool HoverSec  = SecRowR.Contains(Cursor);

            if (ActiveSec || HoverSec)
            {
                Surface.FillRectangle(SecRowR, ActiveSec ? StudioRowSelected : StudioRowHover, 7.0f);
            }
            if (ActiveSec)
            {
                Surface.FillRectangle({ SecRowR.X, SecRowR.Y + 6.0f, 3.0f, SecRowR.Height - 12.0f }, ColorRgba{ 240u, 164u, 58u, 255u }, 1.5f);
            }
            VectorIconRepository::ConstructControl(
                Surface,
                Sec.Icon,
                VectorIconPlacement{ SecRowR.X + 9.0f, SecRowR.Y + 7.5f, 14.0f, ActiveSec ? StudioIconTint : StudioIconTint, 1.7f });
            WorkspaceAppearance::ConstructTruncatedText(
                Surface,
                ActiveSec ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                { SecRowR.X + 29.0f, SecRowR.Y + 6.5f },
                SecRowR.Width - 52.0f,
                9.5f,
                ActiveSec ? Theme.TextPrimary : Theme.TextMuted,
                Sec.Label);

            if (Sec.CountBadge != nullptr && Sec.CountBadge[0] != '\0')
            {
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Medium, { SecRowR.Right() - 22.0f, SecRowR.Y + 7.5f }, 8.4f, Theme.TextFaint, Sec.CountBadge);
            }
            if (Pressed && HoverSec)
            {
                Session->InspectorSubTab = Sec.SubTab;
                ModalScrollY             = 0.0f;
            }
            NavY += 31.0f;
        }

        Surface.PushClip(RightPaneR);
        float ContentY = RightPaneR.Y + 12.0f;
        const float CPadX = RightPaneR.X + 16.0f;
        const float CInnerW = RightPaneR.Width - 32.0f;

        if (Session->InspectorSubTab == BrushDetailSubTab::Channels)
        {
            // Brush Studio Channels view (channels-brush.png 1:1 parity: "PAINT CHANNELS  4 ON · CLICK TO EDIT" + Roughness open in-place)
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::LayersSlabs, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, StudioIconTint, 1.7f });
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::SemiBold, { CPadX + 24.0f, ContentY - 2.0f }, 12.5f, Theme.TextPrimary, "Channels");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.4f, Theme.TextFaint, "Which channels the brush writes into");
            ContentY += 36.0f;

            const Rectangle2D GroupBoxR{ CPadX, ContentY, CInnerW, RightPaneR.Bottom() - ContentY - 10.0f };
            Surface.FillRectangle(GroupBoxR, ColorRgba{ 28u, 29u, 33u, 255u }, 12.0f);

            float Gy = GroupBoxR.Y + 10.0f;
            const float Gx = GroupBoxR.X + 12.0f;
            const float Gw = GroupBoxR.Width - 24.0f;

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { Gx, Gy }, 7.8f, Theme.TextFaint, "PAINT CHANNELS");
            const char* RightHint = "4 ON · CLICK TO EDIT";
            const float HintW = WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Bold, 7.6f, RightHint);
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { Gx + Gw - HintW, Gy }, 7.6f, Theme.TextFaint, RightHint);
            Gy += 20.0f;

            struct BrushChannelRowSpec
            {
                const char*          Name;
                ColorRgba            Swatch;
                const char*          PillText;
                bool                 DefaultOn;
                bool                 OpenEditor;
                PaintSurfaceChannel  EngineChannel;
            };
            const std::array<BrushChannelRowSpec, 12u> BrushChRows {{
                { "Base Color", Session->Brush.InkColor,              "#D96B2B", Session->Brush.PaintChannels[0], false, PaintSurfaceChannel::Albedo         },
                { "Roughness",  ColorRgba{  92u,  94u,  98u, 255u },  "35%",     Session->Brush.PaintChannels[1], true,  PaintSurfaceChannel::Roughness      },
                { "Metallic",   ColorRgba{  18u,  19u,  22u, 255u },  "0%",      Session->Brush.PaintChannels[2], false, PaintSurfaceChannel::Metalness      },
                { "Height",     ColorRgba{ 128u, 130u, 136u, 255u },  "50%",     Session->Brush.PaintChannels[3], false, PaintSurfaceChannel::Height         },
                { "Normal",     ColorRgba{ 128u, 128u, 255u, 255u },  "Off",     Session->Brush.PaintChannels[4], false, PaintSurfaceChannel::NormalStrength },
                { "Specular",   ColorRgba{ 128u, 130u, 136u, 255u },  "Off",     false,                           false, PaintSurfaceChannel::Specular       },
                { "Opacity",    ColorRgba{ 245u, 245u, 245u, 255u },  "Off",     false,                           false, PaintSurfaceChannel::Opacity        },
                { "Anisotropy", ColorRgba{  18u,  19u,  22u, 255u },  "Off",     false,                           false, PaintSurfaceChannel::Anisotropy     },
                { "Subsurface", ColorRgba{ 230u, 126u,  98u, 255u },  "Off",     false,                           false, PaintSurfaceChannel::Subsurface     },
                { "Coat",       ColorRgba{ 218u, 236u, 255u, 255u },  "Off",     false,                           false, PaintSurfaceChannel::Clearcoat      },
                { "Sheen",      ColorRgba{ 242u, 212u, 230u, 255u },  "Off",     false,                           false, PaintSurfaceChannel::Sheen          },
                { "Emissive",   ColorRgba{ 255u, 122u,  58u, 255u },  "Off",     false,                           false, PaintSurfaceChannel::Emissive       },
            }};

            PaintLayerEntry* SelLayer = Session->AccessSelectedLayer();
            for (std::size_t RIdx = 0u; RIdx < BrushChRows.size(); ++RIdx)
            {
                const auto& Row = BrushChRows[RIdx];
                const std::size_t ChIdx = static_cast<std::size_t>(Row.EngineChannel);
                const bool IsOn = Session->Brush.PaintChannels[ChIdx];
                const bool IsOpen = Row.OpenEditor && IsOn;
                const float RowCardH = IsOpen ? 90.0f : 35.0f;
                if (Gy + RowCardH > GroupBoxR.Bottom() - 8.0f) break;

                const Rectangle2D CardR{ Gx, Gy, Gw, RowCardH };
                Surface.FillRectangle(CardR, IsOpen ? ColorRgba{ 37u, 38u, 43u, 255u } : ColorRgba{ 22u, 23u, 26u, 255u }, 9.0f);

                // Left 22x22 procedural channel icon
                const Rectangle2D SwatchR{ CardR.X + 10.0f, CardR.Y + 6.5f, 22.0f, 22.0f };
                ConstructProceduralChannelIcon(
                    Surface,
                    SwatchR,
                    Row.Name,
                    Row.Swatch,
                    RIdx == 0u,
                    RIdx == 1u ? Session->Brush.Roughness : 0.45f,
                    IsOn);

                WorkspaceAppearance::ConstructWeightedText(
                    Surface, IsOpen ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                    { CardR.X + 40.0f, CardR.Y + 9.5f }, 9.2f, IsOn ? Theme.TextPrimary : Theme.TextMuted, Row.Name);

                // Toggle switch on right
                const Rectangle2D SwR{ CardR.Right() - 38.0f, CardR.Y + 9.5f, 28.0f, 16.0f };
                Surface.FillRectangle(SwR, IsOn ? ColorRgba{ 255u, 255u, 255u, 255u } : ColorRgba{ 12u, 13u, 15u, 255u }, 8.0f);
                Surface.FillCircle(
                    { IsOn ? (SwR.Right() - 8.0f) : (SwR.X + 8.0f), SwR.Y + 8.0f },
                    6.0f,
                    IsOn ? ColorRgba{ 17u, 17u, 17u, 255u } : ColorRgba{ 118u, 120u, 126u, 255u });

                // Readout pill left of switch
                char PillBuf[24];
                if (!IsOn) std::snprintf(PillBuf, sizeof(PillBuf), "Off");
                else if (RIdx == 1u) std::snprintf(PillBuf, sizeof(PillBuf), "%d%%", static_cast<int>(std::lround(Session->Brush.Roughness * 100.0f)));
                else std::snprintf(PillBuf, sizeof(PillBuf), "%s", Row.PillText);
                const float Pw = WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Medium, 8.0f, PillBuf) + 14.0f;
                const Rectangle2D PillR{ SwR.X - 8.0f - Pw, CardR.Y + 9.0f, Pw, 17.0f };
                Surface.FillRectangle(PillR, ColorRgba{ 9u, 10u, 12u, 255u }, 8.5f);
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Medium, { PillR.X + 7.0f, PillR.Y + 2.5f }, 8.0f, IsOn ? Theme.TextPrimary : Theme.TextFaint, PillBuf);

                if (Pressed && SwR.Contains(Cursor))
                {
                    Session->Brush.PaintChannels[ChIdx] = !Session->Brush.PaintChannels[ChIdx];
                    if (SelLayer != nullptr) SelLayer->ActiveChannels[ChIdx] = Session->Brush.PaintChannels[ChIdx];
                }

                if (IsOpen)
                {
                    Surface.StrokeLine({ CardR.X + 12.0f, CardR.Y + 35.0f }, { CardR.Right() - 12.0f, CardR.Y + 35.0f }, ColorRgba{ 255u, 255u, 255u, 14u }, 1.0f);
                    (void)ConstructSliderReadoutRow(
                        Surface, { CardR.X + 12.0f, CardR.Y + 41.0f, CardR.Width - 24.0f, 38.0f },
                        "Roughness", Session->Brush.Roughness, 0.0f, 1.0f, "%.0f %%", 100.0f, Input, Theme);
                }
                Gy += RowCardH + 6.0f;
            }
        }
        else if (IsStampStudio && Session->InspectorSubTab == BrushDetailSubTab::LibraryGrid)
        {
            // Stamp Studio 16-shape 4x4 GPU StampSheetView grid (cards-brush-stamp.png & studio-stamp-decals.png parity)
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::LayersSlabs, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, Theme.TextMuted, 1.7f });
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX + 24.0f, ContentY - 2.0f }, 13.0f, Theme.TextPrimary, "Stamps");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.6f, Theme.TextFaint, "16 GPU decals + SVG/Stamp bridge");

            const Rectangle2D ImpStampBtnR{ RightPaneR.Right() - 122.0f, ContentY + 1.0f, 106.0f, 24.0f };
            if (ConstructHeaderActionCapsule(Surface, ImpStampBtnR, ControlIcon::DownloadExport, "Import Stamp", false, false, Theme, Cursor, Pressed))
            {
                if (ImportActionCallback) ImportActionCallback();
            }
            ContentY += 32.0f;

            const Rectangle2D SearchR{ CPadX, ContentY, CInnerW, 26.0f };
            Surface.FillRectangle(SearchR, Theme.WellSurface, 8.0f);
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::SearchGlass, VectorIconPlacement{ SearchR.X + 9.0f, SearchR.Y + 6.5f, 13.0f, Theme.TextFaint, 1.65f });
            if (StampSearchBuffer.Length == 0u && !StampSearchBuffer.Active)
            {
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Regular, { SearchR.X + 28.0f, SearchR.Y + 5.5f }, 9.2f, Theme.TextFaint, "Search stamps");
            }
            (void)TextInputField::Construct(
                Surface,
                { SearchR.X + 24.0f, SearchR.Y + 1.0f, SearchR.Width - 32.0f, SearchR.Height - 2.0f },
                StampSearchBuffer,
                Input.PrimaryPointer,
                9.2f);
            ContentY += 32.0f;

            if (GpuRasterizer != nullptr && GpuRasterizer->Ready() && GpuRasterizer->HasCustomGpuStamp())
            {
                const Rectangle2D CustomRowR{ CPadX, ContentY, CInnerW, 28.0f };
                const bool CustomActive = Session->Brush.UseCustomGpuStamp;
                Surface.FillRectangle(CustomRowR, CustomActive ? Theme.AccentSoft : Theme.SectionSurface, 8.0f);
                Surface.StrokeRectangle(CustomRowR, CustomActive ? ColorRgba{ 88u, 214u, 141u, 230u } : Theme.BorderSubtle, 8.0f, 1.0f);
                const std::string CustomLabel = Session->Brush.CustomStampTitle.empty()
                    ? "Custom GPU Bridge Stamp (Active)"
                    : ("Custom GPU Stamp: " + Session->Brush.CustomStampTitle);
                WorkspaceAppearance::ConstructTruncatedText(
                    Surface, FontWeightClass::SemiBold, { CustomRowR.X + 10.0f, CustomRowR.Y + 6.0f }, CustomRowR.Width - 20.0f, 8.8f, Theme.TextPrimary, CustomLabel);
                if (Pressed && CustomRowR.Contains(Cursor))
                {
                    Session->Brush.UseCustomGpuStamp = !Session->Brush.UseCustomGpuStamp;
                }
                ContentY += 34.0f;
            }

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::SemiBold, { CPadX, ContentY }, 9.4f, Theme.TextPrimary, "Shapes");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Medium, { RightPaneR.Right() - 28.0f, ContentY }, 8.8f, Theme.TextFaint, "16");
            ContentY += 18.0f;

            uint64_t StampSheetHandle = 0ull;
            if (GpuRasterizer != nullptr && GpuRasterizer->Ready() && ImGuiPresenter != nullptr &&
                GpuRasterizer->QueryStampSheetView() != VK_NULL_HANDLE)
            {
                StampSheetHandle = ImGuiPresenter->RegisterOrUpdateExternalImage(
                    0xF700'7001'0000'0003ull,
                    GpuRasterizer->QueryStampSheetGeneration(),
                    GpuRasterizer->QueryStampSheetView());
            }

            const std::string_view QueryNeedle(StampSearchBuffer.Text, StampSearchBuffer.Length);
            const float CardGap = 8.0f;
            const float CardW   = (CInnerW - CardGap * 3.0f) / 4.0f;
            const float CardH   = 68.0f;

            std::size_t VisibleSlot = 0u;
            for (std::size_t S = 0u; S < StampShapeCatalog.size(); ++S)
            {
                if (!ContainsCaseInsensitive(StampShapeCatalog[S], QueryNeedle))
                {
                    continue;
                }
                const std::size_t Col = VisibleSlot % 4u;
                const std::size_t Row = VisibleSlot / 4u;
                ++VisibleSlot;
                const Rectangle2D CardR{
                    CPadX + static_cast<float>(Col) * (CardW + CardGap),
                    ContentY + static_cast<float>(Row) * (CardH + CardGap),
                    CardW,
                    CardH
                };
                if (CardR.Bottom() > RightPaneR.Bottom() + 30.0f) continue;

                const bool ActiveStamp = (!Session->Brush.UseCustomGpuStamp && Session->Brush.ActiveStampName == StampShapeCatalog[S]);
                const bool HoverStamp  = CardR.Contains(Cursor);
                Surface.FillRectangle(CardR, ActiveStamp ? StudioRowSelected : Theme.SectionSurface, 9.0f);
                Surface.StrokeRectangle(
                    CardR,
                    ActiveStamp ? ColorRgba{ 240u, 240u, 238u, 240u } : (HoverStamp ? Theme.BorderStrong : Theme.BorderSubtle),
                    9.0f,
                    ActiveStamp ? 1.5f : 1.0f);

                const Rectangle2D WellR{ CardR.X + 5.0f, CardR.Y + 5.0f, CardR.Width - 10.0f, 44.0f };
                Surface.FillRectangle(WellR, ColorRgba{ 12u, 13u, 15u, 255u }, 6.0f);
                if (StampSheetHandle != 0ull)
                {
                    const float TileCol = static_cast<float>(S % 4u);
                    const float TileRow = static_cast<float>(S / 4u);
                    const float WellAspect = std::max(1.0f, WellR.Width / std::max(1.0f, WellR.Height));
                    const float IconSide   = std::min(WellR.Width, WellR.Height) - 4.0f;
                    (void)WellAspect;
                    const Rectangle2D SquareIconR{
                        WellR.X + (WellR.Width  - IconSide) * 0.5f,
                        WellR.Y + (WellR.Height - IconSide) * 0.5f,
                        IconSide,
                        IconSide
                    };
                    Surface.FillTexturedRectangle(
                        SquareIconR,
                        nullptr,
                        StampSheetHandle,
                        ColorRgba{ 255u, 255u, 255u, 255u },
                        { TileCol * 0.25f, TileRow * 0.25f },
                        { (TileCol + 1.0f) * 0.25f, (TileRow + 1.0f) * 0.25f },
                        4.0f);
                }
                else
                {
                    ConstructProceduralStampPreview(Surface, WellR, S);
                }

                WorkspaceAppearance::ConstructTruncatedText(
                    Surface,
                    ActiveStamp ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                    { CardR.X + 7.0f, CardR.Bottom() - 18.0f },
                    CardR.Width - 14.0f,
                    8.8f,
                    ActiveStamp ? Theme.TextPrimary : Theme.TextMuted,
                    StampShapeCatalog[S]);

                if (Pressed && HoverStamp)
                {
                    Session->Brush.ActiveStampName    = StampShapeCatalog[S];
                    Session->Brush.ActiveStampOrdinal = static_cast<uint32_t>(S);
                    Session->Brush.UseCustomGpuStamp  = false;
                }
            }
        }
        else if (IsStampStudio)
        {
            // Stamp Studio Decal / Transform / Look / About parameter panels
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::StampTool, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, StudioIconTint, 1.7f });
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX + 24.0f, ContentY - 2.0f }, 13.0f, Theme.TextPrimary, "Stamp Parameters");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.6f, Theme.TextFaint, "GPU tangent-plane decal & PBR relief");
            ContentY += 38.0f;

            constexpr std::array<const char*, 2u> ProjSegs {{ "3D Tangent Decal", "2D UV Space" }};
            uint32_t ProjIdx = Session->Brush.StampThreeDProj ? 0u : 1u;
            if (ConstructSegmentedCapsuleRow(Surface, { CPadX, ContentY, CInnerW, 28.0f }, ProjSegs.data(), 2u, ProjIdx, Theme, Cursor, Pressed))
            {
                Session->Brush.StampThreeDProj = (ProjIdx == 0u);
            }
            ContentY += 38.0f;

            float StampSz = static_cast<float>(Session->Brush.StampSizePx);
            if (ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Stamp Size", StampSz, 8.0f, 256.0f, "%.0f px", 1.0f, Input, Theme))
            {
                Session->Brush.StampSizePx = static_cast<int32_t>(std::lround(StampSz));
            }
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Rotation", Session->Brush.StampRotationDeg, -180.0f, 180.0f, "%.0f deg", 1.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Opacity", Session->Brush.Opacity, 0.0f, 1.0f, "%.0f %%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Height Relief", Session->Brush.HeightRelief, -1.0f, 1.0f, "%.2f", 1.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Roughness", Session->Brush.Roughness, 0.02f, 1.0f, "%.0f %%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Metalness", Session->Brush.Metalness, 0.0f, 1.0f, "%.0f %%", 100.0f, Input, Theme);
        }
        else if (IsEraseStudio)
        {
            // Eraser Studio Tip & Controls (studio-eraser.png parity)
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::ShapeCircle, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, StudioIconTint, 1.7f });
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX + 24.0f, ContentY - 2.0f }, 13.0f, Theme.TextPrimary, "Tip");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.6f, Theme.TextFaint, "Size, strength, flow, edge");
            ContentY += 38.0f;

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX, ContentY }, 8.2f, Theme.TextFaint, "TIP");
            ContentY += 16.0f;

            float EraseRad = static_cast<float>(Session->Brush.EraserRadius);
            if (ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Size", EraseRad, 1.0f, 100.0f, "%.0f %%", 1.0f, Input, Theme))
            {
                Session->Brush.EraserRadius = static_cast<int32_t>(std::lround(EraseRad));
            }
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Strength", Session->Brush.EraserStrength, 0.0f, 1.0f, "%.0f %%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Flow", Session->Brush.DeliveryRate, 0.02f, 1.0f, "%.0f %%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Hardness", Session->Brush.EraserHardness, 0.0f, 1.0f, "%.0f %%", 100.0f, Input, Theme);
            ContentY += 52.0f;

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Medium, { CPadX, ContentY }, 9.2f, Theme.TextPrimary, "Edge");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 34.0f, ContentY + 1.0f }, 8.2f, Theme.TextFaint, "Grain erases through the paper texture");
            ContentY += 18.0f;

            constexpr std::array<const char*, 3u> EdgeSegs {{ "Soft", "Hard", "Grain" }};
            uint32_t EdgeIdx = Session->Brush.EraseWithBrush ? 2u : (Session->Brush.EraserHardness > 0.8f ? 1u : 0u);
            if (ConstructSegmentedCapsuleRow(Surface, { CPadX, ContentY, CInnerW, 28.0f }, EdgeSegs.data(), 3u, EdgeIdx, Theme, Cursor, Pressed))
            {
                Session->Brush.EraseWithBrush = (EdgeIdx == 2u);
                Session->Brush.EraserHardness = (EdgeIdx == 1u) ? 0.95f : 0.70f;
            }
        }
        else if (IsFillStudio)
        {
            // Fill Studio Source & Scope (studio-fill.png parity)
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::FillBucket, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, StudioIconTint, 1.7f });
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX + 24.0f, ContentY - 2.0f }, 13.0f, Theme.TextPrimary, "Source");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.6f, Theme.TextFaint, "Colour or grain, opacity, blend");
            ContentY += 38.0f;

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX, ContentY }, 8.2f, Theme.TextFaint, "SOURCE");
            ContentY += 16.0f;
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX, ContentY }, 8.8f, Theme.TextMuted, "Paint with");
            ContentY += 16.0f;

            constexpr std::array<const char*, 2u> FillWithSegs {{ "Colour", "Grain" }};
            uint32_t FillWithIdx = Session->Brush.FillUseGrain ? 1u : 0u;
            if (ConstructSegmentedCapsuleRow(Surface, { CPadX, ContentY, CInnerW, 28.0f }, FillWithSegs.data(), 2u, FillWithIdx, Theme, Cursor, Pressed))
            {
                Session->Brush.FillUseGrain = (FillWithIdx == 1u);
            }
            ContentY += 36.0f;

            if (Session->Brush.FillUseGrain)
            {
                (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 40.0f }, "Grain Scale", Session->Brush.GrainScale, 0.05f, 2.0f, "%.2f", 1.0f, Input, Theme);
                ContentY += 44.0f;
            }

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX, ContentY }, 8.8f, Theme.TextMuted, "Colour");
            ContentY += 16.0f;

            const Rectangle2D ColBarR{ CPadX, ContentY, CInnerW, 34.0f };
            Surface.FillRectangle(ColBarR, Theme.WellSurface, 8.0f);
            Surface.StrokeRectangle(ColBarR, Theme.BorderSubtle, 8.0f, 1.0f);
            Surface.FillRectangle({ ColBarR.X + 5.0f, ColBarR.Y + 5.0f, 32.0f, 24.0f }, Session->Brush.InkColor, 6.0f);
            char HexBuf[24];
            std::snprintf(HexBuf, sizeof(HexBuf), "#%02X%02X%02X", Session->Brush.InkColor.Red, Session->Brush.InkColor.Green, Session->Brush.InkColor.Blue);
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Medium, { ColBarR.X + 46.0f, ColBarR.Y + 9.0f }, 10.0f, Theme.TextPrimary, HexBuf);
            ContentY += 42.0f;

            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Opacity", Session->Brush.Opacity, 0.0f, 1.0f, "%.0f %%", 100.0f, Input, Theme);
            ContentY += 48.0f;

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX, ContentY }, 8.8f, Theme.TextMuted, "Scope");
            ContentY += 16.0f;
            constexpr std::array<const char*, 3u> ScopeSegs {{ "Asset part", "UV island", "Whole mesh" }};
            uint32_t ScopeIdx = static_cast<uint32_t>(Session->Brush.FillScope);
            if (ConstructSegmentedCapsuleRow(Surface, { CPadX, ContentY, CInnerW, 28.0f }, ScopeSegs.data(), 3u, ScopeIdx, Theme, Cursor, Pressed))
            {
                Session->Brush.FillScope = static_cast<PaintFillScope>(ScopeIdx);
            }
        }
        else if (IsGradientStudio)
        {
            // Gradient Studio 10-preset ramp library + Stops editor (studio-gradient.png parity)
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::PointGradient, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, StudioIconTint, 1.7f });
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX + 24.0f, ContentY - 2.0f }, 13.0f, Theme.TextPrimary, "Colours");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.6f, Theme.TextFaint, "Preset and stops");
            ContentY += 36.0f;

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX, ContentY }, 8.2f, Theme.TextFaint, "COLOURS");
            ContentY += 15.0f;
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX, ContentY }, 8.6f, Theme.TextMuted, "Preset");
            ContentY += 16.0f;

            const float CardGap = 8.0f;
            const float CardW   = (CInnerW - CardGap) * 0.5f;
            const float CardH   = 30.0f;
            for (std::size_t RIdx = 0u; RIdx < GradientRampPresets.size(); ++RIdx)
            {
                const std::size_t Col = RIdx % 2u;
                const std::size_t Row = RIdx / 2u;
                const Rectangle2D PillR{
                    CPadX + static_cast<float>(Col) * (CardW + CardGap),
                    ContentY + static_cast<float>(Row) * (CardH + 6.0f),
                    CardW,
                    CardH
                };
                const bool ActiveRamp = (Session->Brush.RampPresetIndex == static_cast<uint32_t>(RIdx));
                const bool HoverRamp  = PillR.Contains(Cursor);
                Surface.FillRectangle(PillR, ActiveRamp ? ColorRgba{ 238u, 238u, 236u, 255u } : (HoverRamp ? StudioRowHover : Theme.WellSurface), 8.0f);

                // 3-segment mini gradient chip
                const Rectangle2D SwR{ PillR.X + 6.0f, PillR.Y + 6.0f, 28.0f, 18.0f };
                Surface.FillRectangle({ SwR.X, SwR.Y, 10.0f, 18.0f }, GradientRampPresets[RIdx].StopA, 4.0f);
                Surface.FillRectangle({ SwR.X + 9.0f, SwR.Y, 10.0f, 18.0f }, GradientRampPresets[RIdx].StopB, 0.0f);
                Surface.FillRectangle({ SwR.X + 18.0f, SwR.Y, 10.0f, 18.0f }, GradientRampPresets[RIdx].StopC, 4.0f);

                WorkspaceAppearance::ConstructTruncatedText(
                    Surface,
                    ActiveRamp ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                    { SwR.Right() + 8.0f, PillR.Y + 7.5f },
                    PillR.Width - 46.0f,
                    9.0f,
                    ActiveRamp ? ColorRgba{ 16u, 17u, 20u, 255u } : Theme.TextPrimary,
                    GradientRampPresets[RIdx].Name);

                if (Pressed && HoverRamp)
                {
                    Session->Brush.RampPresetIndex = static_cast<uint32_t>(RIdx);
                    Session->Brush.InkColor        = GradientRampPresets[RIdx].StopA;
                    Session->Brush.SecondaryColor  = GradientRampPresets[RIdx].StopC;
                }
            }
            ContentY += 5.0f * (CardH + 6.0f) + 10.0f;

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX, ContentY }, 8.6f, Theme.TextMuted, "Stops");
            ContentY += 16.0f;

            const auto& ActiveRampSpec = GradientRampPresets[std::min<std::size_t>(Session->Brush.RampPresetIndex, GradientRampPresets.size() - 1u)];
            const Rectangle2D RampBarR{ CPadX, ContentY, CInnerW, 14.0f };
            constexpr int Segs = 24;
            const float SegW = RampBarR.Width / static_cast<float>(Segs);
            for (int S = 0; S < Segs; ++S)
            {
                const float T = static_cast<float>(S) / static_cast<float>(Segs - 1);
                const ColorRgba C0 = (T < 0.5f) ? ActiveRampSpec.StopA : ActiveRampSpec.StopB;
                const ColorRgba C1 = (T < 0.5f) ? ActiveRampSpec.StopB : ActiveRampSpec.StopC;
                const float LocalT = (T < 0.5f) ? (T * 2.0f) : ((T - 0.5f) * 2.0f);
                const ColorRgba Mix{
                    static_cast<uint8_t>(C0.Red   + (C1.Red   - C0.Red)   * LocalT),
                    static_cast<uint8_t>(C0.Green + (C1.Green - C0.Green) * LocalT),
                    static_cast<uint8_t>(C0.Blue  + (C1.Blue  - C0.Blue)  * LocalT),
                    255u
                };
                Surface.FillRectangle({ RampBarR.X + static_cast<float>(S) * SegW, RampBarR.Y, SegW + 1.0f, RampBarR.Height }, Mix, (S == 0 || S + 1 == Segs) ? 6.0f : 0.0f);
            }
            ContentY += 22.0f;

            Surface.FillRectangle({ CPadX, ContentY, 24.0f, 24.0f }, ActiveRampSpec.StopA, 6.0f);
            Surface.FillRectangle({ CPadX + 30.0f, ContentY, 24.0f, 24.0f }, ActiveRampSpec.StopB, 6.0f);
            Surface.FillRectangle({ CPadX + 60.0f, ContentY, 24.0f, 24.0f }, ActiveRampSpec.StopC, 6.0f);
        }
        else if (Session->InspectorSubTab == BrushDetailSubTab::LibraryGrid)
        {
            if (IsTextStudio)
            {
                VectorIconRepository::ConstructControl(
                    Surface, ControlIcon::TextType, VectorIconPlacement{ CPadX, ContentY + 2.0f, 14.0f, ColorRgba{ 70u, 210u, 103u, 255u }, 1.7f });
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Bold, { CPadX + 22.0f, ContentY - 2.0f }, 12.5f, Theme.TextPrimary, "Type & Fonts");
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Regular, { CPadX + 22.0f, ContentY + 14.0f }, 8.4f, Theme.TextFaint, "Font, weight, italic, align · 6 faces");
                ContentY += 32.0f;

                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Bold, { CPadX, ContentY }, 8.4f, Theme.TextFaint, "FONTS");
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Medium, { RightPaneR.Right() - 26.0f, ContentY }, 8.4f, Theme.TextFaint, "6");
                ContentY += 17.0f;

                struct FontCardMapping
                {
                    const char*     GroupKey;
                    const char*     FamilyTag;
                    FontWeightClass SpecimenWeight;
                };
                static constexpr std::array<FontCardMapping, 6u> FontMappings {{
                    { "DM Sans",        "DM Sans · Geometric",  FontWeightClass::SemiBold },
                    { "Inter",          "Inter · Editorial",    FontWeightClass::Regular  },
                    { "JetBrains Mono", "JetBrains Mono · Code", FontWeightClass::Medium  },
                    { "Archivo",        "Archivo · Condensed",  FontWeightClass::SemiBold },
                    { "Space Grotesk",  "Space Grotesk · Display", FontWeightClass::Bold  },
                    { "DM Sans",        "DM Sans · Light",      FontWeightClass::Light    },
                }};

                TypographyRepository* TypoRepo = TypographyRepository::QueryCurrent();
                const auto& Fonts = TexturePaintSession::QueryFontLabels();
                const float CardGap = 8.0f;
                const float CardW   = (CInnerW - CardGap) * 0.5f;
                const float CardH   = 66.0f;

                for (std::size_t F = 0u; F < Fonts.size(); ++F)
                {
                    const std::size_t Col = F % 2u;
                    const std::size_t Row = F / 2u;
                    const Rectangle2D CardR{
                        CPadX + static_cast<float>(Col) * (CardW + CardGap),
                        ContentY + static_cast<float>(Row) * (CardH + 6.0f),
                        CardW,
                        CardH
                    };
                    const bool ActiveFont = (Session->Brush.TextFontIndex == static_cast<uint32_t>(F));
                    const bool HoverFont  = CardR.Contains(Cursor);

                    Surface.FillRectangle(CardR, ActiveFont ? StudioRowSelected : Theme.SectionSurface, 9.0f);
                    Surface.StrokeRectangle(
                        CardR,
                        ActiveFont ? ColorRgba{ 238u, 238u, 236u, 230u } : (HoverFont ? Theme.BorderStrong : Theme.BorderSubtle),
                        9.0f,
                        ActiveFont ? 1.5f : 1.0f);

                    const Rectangle2D WellR{ CardR.X + 5.0f, CardR.Y + 5.0f, CardR.Width - 10.0f, 36.0f };
                    Surface.FillRectangle(WellR, ColorRgba{ 12u, 13u, 15u, 255u }, 6.0f);

                    ImFont* SpecimenFace = nullptr;
                    if (TypoRepo != nullptr && F < FontMappings.size())
                    {
                        const int32_t GroupIdx = TypoRepo->ResolveGroupIndex(FontMappings[F].GroupKey);
                        if (GroupIdx >= 0)
                        {
                            SpecimenFace = TypoRepo->QueryFont(static_cast<uint32_t>(GroupIdx), FontMappings[F].SpecimenWeight);
                        }
                    }
                    if (SpecimenFace != nullptr)
                    {
                        Surface.PushTypeface(SpecimenFace);
                        Surface.Text({ WellR.X + 10.0f, WellR.Y + 7.0f }, 17.0f, Theme.TextPrimary, "Aa");
                        Surface.Text({ WellR.X + 42.0f, WellR.Y + 11.0f }, 12.0f, Theme.TextMuted, "Frontier");
                        Surface.PopTypeface();
                    }
                    else
                    {
                        WorkspaceAppearance::ConstructWeightedText(
                            Surface, FontWeightClass::Bold, { WellR.X + 10.0f, WellR.Y + 7.0f }, 17.0f, Theme.TextPrimary, "Aa");
                        WorkspaceAppearance::ConstructWeightedText(
                            Surface, FontWeightClass::Medium, { WellR.X + 42.0f, WellR.Y + 11.0f }, 12.0f, Theme.TextMuted, "Frontier");
                    }

                    WorkspaceAppearance::ConstructWeightedText(
                        Surface,
                        ActiveFont ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                        { CardR.X + 8.0f, CardR.Bottom() - 19.0f },
                        8.8f,
                        Theme.TextPrimary,
                        Fonts[F]);
                    if (F < FontMappings.size())
                    {
                        const float TagW = WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Regular, 7.4f, FontMappings[F].FamilyTag);
                        WorkspaceAppearance::ConstructWeightedText(
                            Surface,
                            FontWeightClass::Regular,
                            { CardR.Right() - 8.0f - TagW, CardR.Bottom() - 18.0f },
                            7.4f,
                            Theme.TextFaint,
                            FontMappings[F].FamilyTag);
                    }

                    if (Pressed && HoverFont)
                    {
                        Session->SelectTextFont(static_cast<uint32_t>(F));
                    }
                }
                ContentY += 3.0f * (CardH + 6.0f) + 8.0f;

                // TYPE section card below the font specimen cards (matching studio-text.png)
                const Rectangle2D TypeCardR{ CPadX, ContentY, CInnerW, RightPaneR.Bottom() - ContentY - 8.0f };
                if (TypeCardR.Height > 70.0f)
                {
                    Surface.FillRectangle(TypeCardR, ColorRgba{ 25u, 26u, 30u, 255u }, 10.0f);
                    const float Tx = TypeCardR.X + 12.0f;
                    const float Tw = TypeCardR.Width - 24.0f;
                    float Ty = TypeCardR.Y + 10.0f;

                    WorkspaceAppearance::ConstructWeightedText(
                        Surface, FontWeightClass::Bold, { Tx, Ty }, 7.8f, Theme.TextFaint, "TYPE");
                    Ty += 15.0f;

                    // Font dropdown bar + Weight segmented bar side-by-side / compact
                    const float HalfW = (Tw - 10.0f) * 0.5f;
                    WorkspaceAppearance::ConstructWeightedText(
                        Surface, FontWeightClass::Regular, { Tx, Ty }, 8.0f, Theme.TextMuted, "Font");
                    WorkspaceAppearance::ConstructWeightedText(
                        Surface, FontWeightClass::Regular, { Tx + HalfW + 10.0f, Ty }, 8.0f, Theme.TextMuted, "Weight");
                    Ty += 14.0f;

                    const Rectangle2D FontDropR{ Tx, Ty, HalfW, 24.0f };
                    Surface.FillRectangle(FontDropR, ColorRgba{ 16u, 17u, 20u, 255u }, 6.0f);
                    const char* ActiveFontLabel = (Session->Brush.TextFontIndex < Fonts.size()) ? Fonts[Session->Brush.TextFontIndex] : "DM Sans";
                    WorkspaceAppearance::ConstructWeightedText(
                        Surface, FontWeightClass::Medium, { FontDropR.X + 10.0f, FontDropR.Y + 5.0f }, 8.4f, Theme.TextPrimary, ActiveFontLabel);
                    VectorIconRepository::ConstructControl(
                        Surface, ControlIcon::ChevronDown, VectorIconPlacement{ FontDropR.Right() - 16.0f, FontDropR.Y + 7.5f, 9.0f, Theme.TextMuted, 1.5f });
                    if (Pressed && FontDropR.Contains(Cursor))
                    {
                        Session->SelectTextFont((Session->Brush.TextFontIndex + 1u) % static_cast<uint32_t>(Fonts.size()));
                    }

                    constexpr std::array<const char*, 4u> WeightSegs {{ "300", "400", "600", "800" }};
                    uint32_t WeightIdx = std::min(3u, Session->Brush.TextWeightIndex);
                    if (ConstructSegmentedCapsuleRow(Surface, { Tx + HalfW + 10.0f, Ty, HalfW, 24.0f }, WeightSegs.data(), 4u, WeightIdx, Theme, Cursor, Pressed))
                    {
                        Session->Brush.TextWeightIndex = WeightIdx;
                    }
                    Ty += 30.0f;

                    // Italic toggle + Align segmented bar
                    if (Ty + 24.0f <= TypeCardR.Bottom() - 6.0f)
                    {
                        WorkspaceAppearance::ConstructWeightedText(
                            Surface, FontWeightClass::Medium, { Tx, Ty + 4.0f }, 8.4f, Theme.TextPrimary, "Italic");
                        const Rectangle2D SwR{ Tx + HalfW - 32.0f, Ty + 3.0f, 32.0f, 18.0f };
                        const bool ItalicOn = Session->Brush.TextItalic;
                        Surface.FillRectangle(SwR, ItalicOn ? ColorRgba{ 255u, 255u, 255u, 255u } : ColorRgba{ 12u, 13u, 15u, 255u }, 9.0f);
                        Surface.FillCircle(
                            { ItalicOn ? (SwR.Right() - 9.0f) : (SwR.X + 9.0f), SwR.Y + 9.0f },
                            6.5f,
                            ItalicOn ? ColorRgba{ 17u, 17u, 17u, 255u } : ColorRgba{ 165u, 167u, 173u, 255u });
                        if (Pressed && SwR.Contains(Cursor))
                        {
                            Session->Brush.TextItalic = !Session->Brush.TextItalic;
                        }

                        constexpr std::array<const char*, 3u> AlignSegs {{ "Left", "Centre", "Right" }};
                        uint32_t AlignIdx = std::min(2u, Session->Brush.TextAlignIndex);
                        if (ConstructSegmentedCapsuleRow(Surface, { Tx + HalfW + 10.0f, Ty, HalfW, 24.0f }, AlignSegs.data(), 3u, AlignIdx, Theme, Cursor, Pressed))
                        {
                            Session->Brush.TextAlignIndex = AlignIdx;
                        }
                    }
                }
            }
            else
            {
                VectorIconRepository::ConstructControl(
                    Surface, ControlIcon::LayersSlabs, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, StudioIconTint, 1.7f });
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Bold, { CPadX + 24.0f, ContentY - 2.0f }, 13.0f, Theme.TextPrimary, "Brushes");
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.6f, Theme.TextFaint, "27 presets · Brush Studio");
                ContentY += 32.0f;

                const Rectangle2D SearchR{ CPadX, ContentY, CInnerW, 26.0f };
                Surface.FillRectangle(SearchR, ColorRgba{ 19u, 20u, 23u, 255u }, 13.0f);
                VectorIconRepository::ConstructControl(
                    Surface, ControlIcon::SearchGlass, VectorIconPlacement{ SearchR.X + 9.0f, SearchR.Y + 7.0f, 12.0f, Theme.TextFaint, 1.6f });
                if (BrushSearchBuffer.Length == 0u && !BrushSearchBuffer.Active)
                {
                    WorkspaceAppearance::ConstructWeightedText(
                        Surface, FontWeightClass::Regular, { SearchR.X + 27.0f, SearchR.Y + 5.5f }, 9.0f, Theme.TextFaint, "Search brushes");
                }
                (void)TextInputField::Construct(
                    Surface,
                    { SearchR.X + 24.0f, SearchR.Y + 1.0f, SearchR.Width - 32.0f, SearchR.Height - 2.0f },
                    BrushSearchBuffer,
                    Input.PrimaryPointer,
                    9.0f);
                ContentY += 32.0f;

                // Category filter pills ("All 27 | Oil 4 | Pencil 3 | Ink 3 | Paint 4 | Water 2 | FX 6 | Tech 5", matching cards-brush-library.png)
                static constexpr std::array<const char*, 8u> CatPills {{
                    "All 27", "Oil 4", "Pencil 3", "Ink 3", "Paint 4", "Water 2", "FX 6", "Tech 5"
                }};
                static constexpr std::array<const char*, 8u> CatKeys {{
                    "", "Oil", "Pencil", "Ink", "Paint", "Water", "FX", "Tech"
                }};
                float PillX = CPadX;
                for (std::size_t C = 0u; C < CatPills.size(); ++C)
                {
                    const float Pw = WorkspaceAppearance::MeasureWeightedTextWidth(Surface, FontWeightClass::Medium, 7.8f, CatPills[C]) + 14.0f;
                    if (PillX + Pw > CPadX + CInnerW) break;
                    const Rectangle2D PillR{ PillX, ContentY, Pw, 19.0f };
                    const bool ActC = (Session->Brush.LibraryCategoryFilter == static_cast<uint32_t>(C));
                    Surface.FillRectangle(PillR, ActC ? ColorRgba{ 46u, 36u, 42u, 255u } : ColorRgba{ 30u, 31u, 36u, 255u }, 9.5f);
                    WorkspaceAppearance::ConstructWeightedText(
                        Surface, ActC ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                        { PillR.X + 7.0f, PillR.Y + 3.0f }, 7.8f, ActC ? Theme.TextPrimary : Theme.TextMuted, CatPills[C]);
                    if (Pressed && PillR.Contains(Cursor))
                    {
                        Session->Brush.LibraryCategoryFilter = static_cast<uint32_t>(C);
                    }
                    PillX += Pw + 4.0f;
                }
                ContentY += 25.0f;

                Surface.FillCircle({ CPadX + 4.0f, ContentY + 7.0f }, 3.5f, ColorRgba{ 96u, 165u, 250u, 255u });
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::SemiBold, { CPadX + 14.0f, ContentY }, 9.2f, Theme.TextPrimary, "Brushes & Inks");
                WorkspaceAppearance::ConstructWeightedText(
                    Surface, FontWeightClass::Medium, { RightPaneR.Right() - 28.0f, ContentY }, 8.6f, Theme.TextFaint, "27");
                ContentY += 18.0f;

                // 4-column S-curve brush library grid (cards-brush-library.png 1:1 parity)
                const std::string_view BrushNeedle(BrushSearchBuffer.Text, BrushSearchBuffer.Length);
                const std::size_t CatIdx = std::min<std::size_t>(Session->Brush.LibraryCategoryFilter, CatKeys.size() - 1u);
                const std::string_view CatNeedle(CatKeys[CatIdx]);
                const float CardGap = 6.0f;
                const float CardW   = (CInnerW - CardGap * 3.0f) / 4.0f;
                const float CardH   = 84.0f;

                std::size_t VisibleSlot = 0u;
                for (std::size_t P = 0u; P < Presets.size(); ++P)
                {
                    if (!CatNeedle.empty() && !ContainsCaseInsensitive(Presets[P].CategoryTag, CatNeedle) &&
                        !ContainsCaseInsensitive(Presets[P].Label, CatNeedle))
                    {
                        continue;
                    }
                    if (!ContainsCaseInsensitive(Presets[P].Label, BrushNeedle) &&
                        !ContainsCaseInsensitive(Presets[P].CategoryTag, BrushNeedle))
                    {
                        continue;
                    }
                    const std::size_t Col = VisibleSlot % 4u;
                    const std::size_t Row = VisibleSlot / 4u;
                    ++VisibleSlot;
                    const Rectangle2D CardR{
                        CPadX + static_cast<float>(Col) * (CardW + CardGap),
                        ContentY + static_cast<float>(Row) * (CardH + CardGap),
                        CardW,
                        CardH
                    };
                    if (CardR.Bottom() > RightPaneR.Bottom() + 20.0f)
                    {
                        continue;
                    }
                    const bool ActiveCard = (Session->Brush.ActivePresetIndex == static_cast<uint32_t>(P));
                    const bool HoverCard  = CardR.Contains(Cursor);

                    Surface.FillRectangle(CardR, ActiveCard ? ColorRgba{ 37u, 38u, 43u, 255u } : ColorRgba{ 28u, 29u, 33u, 255u }, 9.0f);
                    if (ActiveCard || HoverCard)
                    {
                        Surface.StrokeRectangle(
                            CardR,
                            ActiveCard ? ColorRgba{ 255u, 255u, 255u, 255u } : ColorRgba{ 255u, 255u, 255u, 42u },
                            9.0f,
                            ActiveCard ? 1.8f : 1.0f);
                    }

                    const Rectangle2D PreviewWellR{ CardR.X + 5.0f, CardR.Y + 5.0f, CardR.Width - 10.0f, 52.0f };
                    Surface.FillRectangle(PreviewWellR, ColorRgba{ 12u, 13u, 15u, 255u }, 6.0f);
                    ConstructBrushStrokePreviewWave(Surface, PreviewWellR, Presets[P], ActiveCard, Theme);

                    WorkspaceAppearance::ConstructTruncatedText(
                        Surface,
                        ActiveCard ? FontWeightClass::SemiBold : FontWeightClass::Medium,
                        { CardR.X + 7.0f, CardR.Bottom() - 20.0f },
                        CardR.Width - 14.0f,
                        8.2f,
                        ActiveCard ? Theme.TextPrimary : Theme.TextMuted,
                        Presets[P].Label);

                    if (Pressed && HoverCard)
                    {
                        Session->SelectBrushPreset(static_cast<uint32_t>(P));
                    }
                }
            }
        }
        else if (Session->InspectorSubTab == BrushDetailSubTab::Curves)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX, ContentY }, 10.5f, Theme.TextPrimary, "Stroke Dynamics & Response Curves");
            ContentY += 24.0f;

            constexpr std::array<const char*, 4u> CurveTabs {{ "Tip Falloff", "Size", "Opacity", "Hue Shift" }};
            uint32_t CurIdx = static_cast<uint32_t>(Session->Brush.ActiveCurve);
            if (ConstructSegmentedCapsuleRow(Surface, { CPadX, ContentY, CInnerW, 28.0f }, CurveTabs.data(), 4u, CurIdx, Theme, Cursor, Pressed))
            {
                Session->Brush.ActiveCurve = static_cast<BrushResponseCurve>(CurIdx);
            }
            ContentY += 38.0f;

            const Rectangle2D GraphR{ CPadX, ContentY, CInnerW, 148.0f };
            Surface.FillRectangle(GraphR, Theme.WellSurface, 10.0f);
            Surface.StrokeRectangle(GraphR, Theme.BorderSubtle, 10.0f, 1.0f);

            const auto& Pts = Session->Brush.Curves[static_cast<std::size_t>(Session->Brush.ActiveCurve)];
            for (std::size_t K = 0u; K + 1u < Pts.size(); ++K)
            {
                const Point2D P0{ GraphR.X + 14.0f + Pts[K].X * (GraphR.Width - 28.0f), GraphR.Bottom() - 14.0f - Pts[K].Y * (GraphR.Height - 28.0f) };
                const Point2D P1{ GraphR.X + 14.0f + Pts[K + 1u].X * (GraphR.Width - 28.0f), GraphR.Bottom() - 14.0f - Pts[K + 1u].Y * (GraphR.Height - 28.0f) };
                Surface.StrokeLine(P0, P1, ColorRgba{ 238u, 238u, 236u, 255u }, 2.0f);
                Surface.FillCircle(P0, 4.5f, ColorRgba{ 255u, 255u, 255u, 255u });
                if (K + 2u == Pts.size())
                {
                    Surface.FillCircle(P1, 4.5f, ColorRgba{ 255u, 255u, 255u, 255u });
                }
            }
            ContentY += 162.0f;

            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Size Jitter", Session->Brush.SizeJitter, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 50.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Opacity Jitter", Session->Brush.OpacityJitter, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
        }
        else if (IsTextStudio)
        {
            // Text Studio Content, Type & Layout (studio-text.png parity — rasterized via GPU VectorCanvasRasterizer)
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::TextType, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, StudioIconTint, 1.7f });
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX + 24.0f, ContentY - 2.0f }, 13.0f, Theme.TextPrimary, "Text & Type");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.6f, Theme.TextFaint, "GPU glyph stamp · font, weight, italic, align");
            ContentY += 34.0f;

            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX, ContentY }, 8.0f, Theme.TextFaint, "TEXT CONTENT");
            ContentY += 15.0f;
            if (!StampTextBuffer.Active && std::string_view(StampTextBuffer.Text, StampTextBuffer.Length) != Session->Brush.TextContent)
            {
                StampTextBuffer.Begin(Session->Brush.TextContent.c_str());
                StampTextBuffer.Active = false;
            }
            const Rectangle2D TxtInputR{ CPadX, ContentY, CInnerW, 28.0f };
            Surface.FillRectangle(TxtInputR, Theme.WellSurface, 8.0f);
            Surface.StrokeRectangle(TxtInputR, Theme.BorderSubtle, 8.0f, 1.0f);
            const ControlContact TxtContact = TextInputField::Construct(
                Surface,
                { TxtInputR.X + 8.0f, TxtInputR.Y + 2.0f, TxtInputR.Width - 16.0f, TxtInputR.Height - 4.0f },
                StampTextBuffer,
                Input.PrimaryPointer,
                9.6f);
            if ((TxtContact.Clicked || StampTextBuffer.Finalized || StampTextBuffer.Active) && StampTextBuffer.Length > 0u)
            {
                Session->Brush.TextContent.assign(StampTextBuffer.Text, StampTextBuffer.Length);
            }
            ContentY += 36.0f;

            const auto& Fonts = TexturePaintSession::QueryFontLabels();
            const char* ActiveFontName = Fonts[std::min<std::size_t>(Session->Brush.TextFontIndex, Fonts.size() - 1u)];
            if (ConstructHeaderActionCapsule(Surface, { CPadX, ContentY, CInnerW, 28.0f }, ControlIcon::Count, ActiveFontName, true, false, Theme, Cursor, Pressed))
            {
                Session->SelectTextFont((Session->Brush.TextFontIndex + 1u) % static_cast<uint32_t>(Fonts.size()));
            }
            ContentY += 34.0f;

            constexpr std::array<const char*, 4u> WeightSegs {{ "300", "400", "600", "800" }};
            uint32_t WeightIdx = std::min(3u, Session->Brush.TextWeightIndex);
            if (ConstructSegmentedCapsuleRow(Surface, { CPadX, ContentY, CInnerW, 26.0f }, WeightSegs.data(), 4u, WeightIdx, Theme, Cursor, Pressed))
            {
                Session->Brush.TextWeightIndex = WeightIdx;
            }
            ContentY += 32.0f;

            (void)ConstructSwitchControlRow(Surface, { CPadX, ContentY, CInnerW, 28.0f }, "Italic", Session->Brush.TextItalic, Theme, Cursor, Pressed);
            ContentY += 32.0f;

            constexpr std::array<const char*, 3u> AlignSegs {{ "Left", "Centre", "Right" }};
            uint32_t AlignIdx = std::min(2u, Session->Brush.TextAlignIndex);
            if (ConstructSegmentedCapsuleRow(Surface, { CPadX, ContentY, CInnerW, 26.0f }, AlignSegs.data(), 3u, AlignIdx, Theme, Cursor, Pressed))
            {
                Session->Brush.TextAlignIndex = AlignIdx;
            }
            ContentY += 34.0f;

            float TxtSz = static_cast<float>(Session->Brush.TextSizePx);
            if (ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 42.0f }, "Font size", TxtSz, 12.0f, 160.0f, "%.0f px", 1.0f, Input, Theme))
            {
                Session->Brush.TextSizePx = static_cast<int32_t>(std::lround(TxtSz));
            }
            ContentY += 44.0f;

            float TrackingPx = static_cast<float>(Session->Brush.TextLetterSpacingPx);
            if (ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 42.0f }, "Letter spacing", TrackingPx, -8.0f, 32.0f, "%.0f px", 1.0f, Input, Theme))
            {
                Session->Brush.TextLetterSpacingPx = static_cast<int32_t>(std::lround(TrackingPx));
            }
            ContentY += 44.0f;

            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 42.0f }, "Rotation", Session->Brush.StampRotationDeg, -180.0f, 180.0f, "%.0f deg", 1.0f, Input, Theme);
            ContentY += 44.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 42.0f }, "Emboss Height", Session->Brush.HeightRelief, -1.0f, 1.0f, "%.2f", 1.0f, Input, Theme);
        }
        else if (IsCurveStudio)
        {
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::VectorCurve, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, StudioIconTint, 1.7f });
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX + 24.0f, ContentY - 2.0f }, 13.0f, Theme.TextPrimary, "3D Surface Curve");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.6f, Theme.TextFaint, "Catmull-Rom spline dabs projected onto 3D mesh");
            ContentY += 38.0f;

            float RadiusFloat = static_cast<float>(Session->Brush.PixelRadius);
            if (ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Stroke Radius", RadiusFloat, 2.0f, 128.0f, "%.0f px", 1.0f, Input, Theme))
            {
                Session->Brush.PixelRadius = static_cast<int32_t>(std::lround(RadiusFloat));
            }
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Dab Spacing", Session->Brush.Spacing, 0.02f, 0.6f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Opacity", Session->Brush.Opacity, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Height Relief", Session->Brush.HeightRelief, -1.0f, 1.0f, "%.2f", 1.0f, Input, Theme);
            ContentY += 54.0f;

            const float HalfBtnW = (CInnerW - 8.0f) * 0.5f;
            if (ConstructHeaderActionCapsule(Surface, { CPadX, ContentY, HalfBtnW, 28.0f }, ControlIcon::CircleCheck, "Commit Curve", false, !Session->ActiveCurvePoints3D.empty(), Theme, Cursor, Pressed))
            {
                (void)Session->FinalizeActiveCurve3DStroke();
            }
            if (ConstructHeaderActionCapsule(Surface, { CPadX + HalfBtnW + 8.0f, ContentY, HalfBtnW, 28.0f }, ControlIcon::CloseCross, "Clear Knots", false, false, Theme, Cursor, Pressed))
            {
                Session->ClearActiveCurve3DStroke();
            }
        }
        else if (IsMoveStudio)
        {
            VectorIconRepository::ConstructControl(
                Surface, ControlIcon::MoveArrows, VectorIconPlacement{ CPadX, ContentY + 3.0f, 15.0f, StudioIconTint, 1.7f });
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX + 24.0f, ContentY - 2.0f }, 13.0f, Theme.TextPrimary, "Layer UV Transform");
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Regular, { CPadX + 24.0f, ContentY + 15.0f }, 8.6f, Theme.TextFaint, "Non-destructive GPU compositor UV offset, scale & rotation");
            ContentY += 38.0f;

            if (PaintLayerEntry* ActiveLayer = Session->AccessSelectedLayer())
            {
                bool Changed = false;
                Changed |= ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Offset U", ActiveLayer->LayerOffsetU, -1.0f, 1.0f, "%.2f", 1.0f, Input, Theme);
                ContentY += 48.0f;
                Changed |= ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Offset V", ActiveLayer->LayerOffsetV, -1.0f, 1.0f, "%.2f", 1.0f, Input, Theme);
                ContentY += 48.0f;
                Changed |= ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "UV Scale", ActiveLayer->LayerScaleUv, 0.2f, 4.0f, "%.2fx", 1.0f, Input, Theme);
                ContentY += 48.0f;
                Changed |= ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Rotation", ActiveLayer->LayerRotationDeg, -180.0f, 180.0f, "%.0f deg", 1.0f, Input, Theme);
                ContentY += 54.0f;
                if (ConstructHeaderActionCapsule(Surface, { CPadX, ContentY, CInnerW, 28.0f }, ControlIcon::RefreshCycle, "Reset Layer UV Transform", false, false, Theme, Cursor, Pressed))
                {
                    ActiveLayer->LayerOffsetU     = 0.0f;
                    ActiveLayer->LayerOffsetV     = 0.0f;
                    ActiveLayer->LayerScaleUv     = 1.0f;
                    ActiveLayer->LayerRotationDeg = 0.0f;
                    Changed                       = true;
                }
                if (Changed)
                {
                    Session->MarkContentModified();
                }
            }
        }
        else if (Session->InspectorSubTab == BrushDetailSubTab::Shape)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX, ContentY }, 10.5f, Theme.TextPrimary, "Brush Tip Shape");
            ContentY += 22.0f;

            constexpr std::array<const char*, 5u> TipNames {{ "Round", "Chisel", "Chalk", "Splatter", "Sponge" }};
            uint32_t TipOrd = std::min(4u, static_cast<uint32_t>(Session->Brush.TipShape));
            if (ConstructSegmentedCapsuleRow(Surface, { CPadX, ContentY, CInnerW, 28.0f }, TipNames.data(), 5u, TipOrd, Theme, Cursor, Pressed))
            {
                Session->Brush.TipShape = static_cast<BrushTipShape>(TipOrd);
            }
            ContentY += 38.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Tip Angle", Session->Brush.TipAngleDeg, -180.0f, 180.0f, "%.0f deg", 1.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Roundness", Session->Brush.TipRoundness, 0.1f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Hardness", Session->Brush.Hardness, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSwitchControlRow(Surface, { CPadX, ContentY, CInnerW, 28.0f }, "Follow Stroke Direction", Session->Brush.FollowStrokeDirection, Theme, Cursor, Pressed);
        }
        else if (Session->InspectorSubTab == BrushDetailSubTab::Grain)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX, ContentY }, 10.5f, Theme.TextPrimary, "Surface Grain & Height Relief");
            ContentY += 24.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Grain Depth", Session->Brush.GrainDepth, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Grain Scale", Session->Brush.GrainScale, 0.05f, 2.0f, "%.2f", 1.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Height Relief", Session->Brush.HeightRelief, -1.0f, 1.0f, "%.2f", 1.0f, Input, Theme);
        }
        else if (Session->InspectorSubTab == BrushDetailSubTab::Taper)
        {
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX, ContentY }, 10.5f, Theme.TextPrimary, "Stroke Taper");
            ContentY += 24.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Taper Size", Session->Brush.TaperSize, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Taper Opacity", Session->Brush.TaperOpacity, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
        }
        else
        {
            WorkspaceAppearance::ConstructWeightedText(
                Surface, FontWeightClass::Bold, { CPadX, ContentY }, 10.5f, Theme.TextPrimary, "Brush Parameters");
            ContentY += 24.0f;

            float RadiusFloat = static_cast<float>(Session->Brush.PixelRadius);
            if (ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Radius", RadiusFloat, 2.0f, 128.0f, "%.0f px", 1.0f, Input, Theme))
            {
                Session->Brush.PixelRadius = static_cast<int32_t>(std::lround(RadiusFloat));
            }
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Opacity", Session->Brush.Opacity, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Flow", Session->Brush.DeliveryRate, 0.02f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Hardness", Session->Brush.Hardness, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Spacing", Session->Brush.Spacing, 0.02f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Stabilization", Session->Brush.Stabilizer, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Roughness", Session->Brush.Roughness, 0.02f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSliderReadoutRow(Surface, { CPadX, ContentY, CInnerW, 44.0f }, "Metalness", Session->Brush.Metalness, 0.0f, 1.0f, "%.0f%%", 100.0f, Input, Theme);
            ContentY += 48.0f;
            (void)ConstructSwitchControlRow(Surface, { CPadX, ContentY, CInnerW, 28.0f }, "Camera Depth Occlusion", Session->Brush.CameraOcclusionEnabled, Theme, Cursor, Pressed);
        }

        Surface.PopClip();

        if (Pressed && !ModalR.Contains(Cursor))
        {
            BrushStudioModalOpen = false;
        }
    }

    //======================================================================================================================
    // 6. STATIONARY RIGHT-CLICK VIEWPORT CONTEXT MENU (Clamped in-bounds + Pointer Shielded)
    //======================================================================================================================
    if (ViewportContextMenuOpen)
    {
        constexpr float MenuW = 246.0f;
        constexpr float MenuH = 342.0f;
        const Rectangle2D MenuR{
            std::clamp(ViewportContextMenuPos.X, Bounds.X + 8.0f, std::max(Bounds.X + 8.0f, Bounds.Right()  - MenuW - 8.0f)),
            std::clamp(ViewportContextMenuPos.Y, Bounds.Y + 8.0f, std::max(Bounds.Y + 8.0f, Bounds.Bottom() - MenuH - 8.0f)),
            MenuW,
            MenuH
        };
        WorkspaceAppearance::AppendOverlayPointerShield(Surface.ToPhysical(MenuR));

        Surface.FillRectangle(MenuR, Theme.NestedSurface, 10.0f);
        Surface.StrokeRectangle(MenuR, Theme.BorderStrong, 10.0f, 1.0f);

        float My = MenuR.Y + 8.0f;
        WorkspaceAppearance::ConstructWeightedText(Surface, FontWeightClass::Bold, { MenuR.X + 10.0f, My }, 7.6f, Theme.TextFaint, "QUICK TOOL");
        My += 14.0f;
        constexpr std::array<const char*, 5u> QuickTools {{ "Brush", "Eraser", "Stamp", "Fill", "Sample" }};
        constexpr std::array<PaintToolCategory, 5u> QuickToolCats {{
            PaintToolCategory::Brush, PaintToolCategory::Eraser, PaintToolCategory::Stamp, PaintToolCategory::Fill, PaintToolCategory::Sample
        }};
        uint32_t ActiveQuickOrd = 99u;
        for (uint32_t Qi = 0u; Qi < 5u; ++Qi)
        {
            if (Session->ActiveTool == QuickToolCats[Qi]) ActiveQuickOrd = Qi;
        }
        if (ConstructSegmentedCapsuleRow(Surface, { MenuR.X + 8.0f, My, MenuW - 16.0f, 24.0f }, QuickTools.data(), 5u, ActiveQuickOrd, Theme, Cursor, Pressed))
        {
            if (ActiveQuickOrd < 5u)
            {
                Session->SelectTool(QuickToolCats[ActiveQuickOrd]);
            }
            ViewportContextMenuOpen = false;
        }
        My += 30.0f;

        WorkspaceAppearance::ConstructWeightedText(Surface, FontWeightClass::Bold, { MenuR.X + 10.0f, My }, 7.6f, Theme.TextFaint, "RADIUS PRESETS");
        My += 14.0f;
        constexpr std::array<const char*, 5u> SizeLabels {{ "8px", "18px", "36px", "64px", "112px" }};
        constexpr std::array<int32_t, 5u>     SizePxVals {{ 8, 18, 36, 64, 112 }};
        uint32_t ActiveSizeOrd = 99u;
        const int32_t CurRad = (Session->ActiveTool == PaintToolCategory::Eraser) ? Session->Brush.EraserRadius : Session->Brush.PixelRadius;
        for (uint32_t Si = 0u; Si < 5u; ++Si)
        {
            if (CurRad == SizePxVals[Si]) ActiveSizeOrd = Si;
        }
        if (ConstructSegmentedCapsuleRow(Surface, { MenuR.X + 8.0f, My, MenuW - 16.0f, 22.0f }, SizeLabels.data(), 5u, ActiveSizeOrd, Theme, Cursor, Pressed))
        {
            if (ActiveSizeOrd < 5u)
            {
                if (Session->ActiveTool == PaintToolCategory::Eraser) Session->Brush.EraserRadius = SizePxVals[ActiveSizeOrd];
                else                                                  Session->Brush.PixelRadius  = SizePxVals[ActiveSizeOrd];
                Session->Brush.StampSizePx = SizePxVals[ActiveSizeOrd] * 3;
            }
            ViewportContextMenuOpen = false;
        }
        My += 28.0f;

        WorkspaceAppearance::ConstructWeightedText(Surface, FontWeightClass::Bold, { MenuR.X + 10.0f, My }, 7.6f, Theme.TextFaint, "OPACITY PRESETS");
        My += 14.0f;
        constexpr std::array<const char*, 4u> OpLabels {{ "25%", "50%", "75%", "100%" }};
        constexpr std::array<float, 4u>       OpVals   {{ 0.25f, 0.50f, 0.75f, 1.00f }};
        uint32_t ActiveOpOrd = 99u;
        for (uint32_t Oi = 0u; Oi < 4u; ++Oi)
        {
            if (std::fabs(Session->Brush.Opacity - OpVals[Oi]) < 0.03f) ActiveOpOrd = Oi;
        }
        if (ConstructSegmentedCapsuleRow(Surface, { MenuR.X + 8.0f, My, MenuW - 16.0f, 22.0f }, OpLabels.data(), 4u, ActiveOpOrd, Theme, Cursor, Pressed))
        {
            if (ActiveOpOrd < 4u) Session->Brush.Opacity = OpVals[ActiveOpOrd];
            ViewportContextMenuOpen = false;
        }
        My += 28.0f;

        Surface.StrokeLine({ MenuR.X + 8.0f, My }, { MenuR.Right() - 8.0f, My }, Theme.BorderSubtle, 1.0f);
        My += 5.0f;

        struct CtxActionRow
        {
            const char* Label;
            uint32_t    Code;
        };
        const std::array<CtxActionRow, 7u> CtxRows {{
            { Session->ActiveUvSetIndex == 1u ? "Switch to UV0 (Primary Mesh UV)" : "Switch to UV1 (Disconnected Auto-Tile)", 1u },
            { Session->Brush.CameraOcclusionEnabled ? "Camera Depth Occlusion: ON (Click OFF)" : "Camera Depth Occlusion: OFF (Click ON)", 2u },
            { Session->WireframeOverlay ? "Hide Mesh Wireframe Overlay" : "Show Mesh Wireframe Overlay", 3u },
            { "Reset Stamp Rotation (0 deg)", 4u },
            { "Reset 3D Orbit Camera & UV Pan", 5u },
            { "Clear Selected Layer Paint", 6u },
            { "Open Brush Studio...", 7u },
        }};
        for (const auto& Row : CtxRows)
        {
            const Rectangle2D RowR{ MenuR.X + 6.0f, My, MenuW - 12.0f, 23.0f };
            const bool Hover = RowR.Contains(Cursor);
            if (Hover)
            {
                Surface.FillRectangle(RowR, Theme.HoverSurface, 6.0f);
            }
            WorkspaceAppearance::ConstructTruncatedText(
                Surface, FontWeightClass::Medium, { RowR.X + 8.0f, RowR.Y + 4.0f }, RowR.Width - 14.0f, 9.0f, Theme.TextPrimary, Row.Label);
            if (Pressed && Hover)
            {
                if (Row.Code == 1u)      Session->SelectActiveUvSet(Session->ActiveUvSetIndex == 1u ? 0u : 1u);
                else if (Row.Code == 2u) Session->Brush.CameraOcclusionEnabled = !Session->Brush.CameraOcclusionEnabled;
                else if (Row.Code == 3u) Session->WireframeOverlay = !Session->WireframeOverlay;
                else if (Row.Code == 4u) { Session->Brush.StampRotationDeg = 0.0f; Session->Brush.TipAngleDeg = 0.0f; }
                else if (Row.Code == 5u) Session->ResetOrbitCamera();
                else if (Row.Code == 6u) Session->ClearSelectedLayerPaint();
                else if (Row.Code == 7u) BrushStudioModalOpen = true;
                ViewportContextMenuOpen = false;
                break;
            }
            My += 24.0f;
        }

        if ((Pressed || RightPressed) && !MenuR.Contains(Cursor))
        {
            ViewportContextMenuOpen = false;
        }
    }

    Surface.PopClip();
}

} // namespace Frontier::Workspaces

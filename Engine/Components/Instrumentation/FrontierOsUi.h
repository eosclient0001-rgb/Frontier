/*============================================================================================================================================
                                                          FRONTIEROSUI.H
============================================================================================================================================*/
// 🧩 1:1 C++20 UI widget toolkit, infographics, and Frontier OS shell chrome (Lock / Home / Drawer / Shade / Status / Nav / Overlays)

#pragma once

#include "Engine/Components/Instrumentation/FrontierOsAtlas.h"
#include "Engine/Components/Instrumentation/FrontierOsTypes.h"
#include "Engine/Components/Instrumentation/InstrumentPrimitiveBuffer.h"
#include "Engine/Components/Instrumentation/VehicleInstrumentReading.h"

#include <cstdint>
#include <functional>
#include <string_view>
#include <vector>

namespace Frontier::Components::Instrumentation::FrontierOs
{

enum class FontWeight : uint8_t
{
    ExtraLight = 0u, // 150-200
    Light      = 1u, // 300
    Regular    = 2u, // 400
    Medium     = 3u, // 500
    SemiBold   = 4u, // 600
    Bold       = 5u, // 700
};

enum class TextAlign : uint8_t
{
    Left   = 0u,
    Center = 1u,
    Right  = 2u,
};

enum class ButtonVariant : uint8_t
{
    Filled  = 0u,
    Tonal   = 1u,
    Outline = 2u,
    Text    = 3u,
    Danger  = 4u,
    Ghost   = 5u,
};

struct UiHitRegion
{
    float       X0 = 0.0f;
    float       Y0 = 0.0f;
    float       X1 = 0.0f;
    float       Y1 = 0.0f;
    uint32_t    CommandId = 0u;
    int32_t     Arg0      = 0;
    int32_t     Arg1      = 0;
};

struct UiContext
{
    InstrumentPrimitiveBuffer&     Buffer;
    const ProceduralTypefaceSheet& Typeface;
    const FrontierOsAtlas&         Atlas;
    const ThemePalette&            Palette;
    std::vector<UiHitRegion>&      Hits;
    float                          Scale = 1.0f; // StageWidth / 1920.0f
    float                          SurfaceW = 1920.0f;
    float                          SurfaceH = 1080.0f;

    [[nodiscard]] float Px(float LogicalPx) const noexcept { return LogicalPx * Scale; }

    void PushClip(float X, float Y, float W, float H) const
    {
        Buffer.PushClipRegion({ Px(X), Px(Y), Px(X + W), Px(Y + H) });
    }
    void PopClip() const noexcept
    {
        Buffer.PopClipRegion();
    }

    void AddHit(float X, float Y, float W, float H, uint32_t CommandId, int32_t Arg0 = 0, int32_t Arg1 = 0) const
    {
        if (CommandId != 0u)
        {
            Hits.push_back({ Px(X), Px(Y), Px(X + W), Px(Y + H), CommandId, Arg0, Arg1 });
        }
    }
};

// Low-level primitives (logical 1920x1080 stage coordinates)
void DrawBox(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    float RadiusPx,
    RgbaColor FillRgba,
    RgbaColor OutlineRgba = { 0.0f, 0.0f, 0.0f, 0.0f },
    float OutlinePx = 0.0f);

void DrawCircle(
    const UiContext& Ctx,
    float Cx, float Cy, float RadiusPx,
    RgbaColor FillRgba,
    RgbaColor OutlineRgba = { 0.0f, 0.0f, 0.0f, 0.0f },
    float OutlinePx = 0.0f);

void DrawLine(
    const UiContext& Ctx,
    float X0, float Y0, float X1, float Y1,
    float ThicknessPx,
    RgbaColor Color);

void DrawArc(
    const UiContext& Ctx,
    float Cx, float Cy, float RadiusPx,
    float StartDeg, float EndDeg,
    float ThicknessPx,
    RgbaColor Color);

void DrawAtlasQuad(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    AtlasUvRect Uv,
    float CornerRadiusPx = 0.0f,
    RgbaColor Tint = { 1.0f, 1.0f, 1.0f, 1.0f });

[[nodiscard]] float MeasureTextPx(
    const UiContext& Ctx,
    std::string_view Utf8Text,
    float FontSizePx,
    FontWeight Weight = FontWeight::Regular,
    float TrackingEm = 0.0f) noexcept;

void DrawText(
    const UiContext& Ctx,
    float X, float Y,
    std::string_view Utf8Text,
    float FontSizePx,
    RgbaColor Color,
    FontWeight Weight = FontWeight::Regular,
    TextAlign Align = TextAlign::Left,
    float TrackingEm = 0.0f);

// High-level FrontierOS widgets
void DrawGlyph(const UiContext& Ctx, std::string_view Name, float Cx, float Cy, float SizePx, RgbaColor Tint);
void DrawAppIcon(const UiContext& Ctx, AppId Id, float X, float Y, float SizePx, IconShapeId Shape, float Alpha = 1.0f);
void DrawCoin(const UiContext& Ctx, uint32_t CoinIdx, float X, float Y, float SizePx);

void DrawCard(const UiContext& Ctx, float X, float Y, float W, float H, float RadiusPx = 30.0f);
void DrawCardTitle(const UiContext& Ctx, float X, float Y, std::string_view Title, RgbaColor BarColor);

void DrawButton(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    std::string_view Label,
    ButtonVariant Variant,
    std::string_view GlyphName = {},
    bool Small = false,
    uint32_t HitCmd = 0u,
    int32_t Arg0 = 0);

void DrawIconButton(
    const UiContext& Ctx,
    float Cx, float Cy, float SizePx,
    std::string_view GlyphName,
    bool Active = false,
    bool Danger = false,
    uint32_t HitCmd = 0u,
    int32_t Arg0 = 0);

void DrawToggle(
    const UiContext& Ctx,
    float X, float Y,
    bool Checked,
    uint32_t HitCmd = 0u,
    int32_t Arg0 = 0);

void DrawSegmented(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    std::span<const std::string_view> Labels,
    uint32_t ActiveIndex,
    uint32_t HitCmd = 0u,
    int32_t BaseArg = 0);

void DrawChip(
    const UiContext& Ctx,
    float X, float Y, float H,
    std::string_view Label,
    bool Active,
    std::string_view GlyphName = {},
    uint32_t HitCmd = 0u,
    int32_t Arg0 = 0,
    float* OutWidthPx = nullptr);

void DrawSlider(
    const UiContext& Ctx,
    float X, float Y, float W,
    std::string_view Label,
    std::string_view ValueText,
    std::string_view UnitText,
    float Norm01,
    bool CompactBare = false,
    uint32_t HitCmd = 0u,
    int32_t Arg0 = 0);

void DrawRow(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    std::string_view GlyphName,
    std::string_view Title,
    std::string_view Subtitle,
    std::string_view TrailText = {},
    bool ShowChevron = false,
    uint32_t HitCmd = 0u,
    int32_t Arg0 = 0);

void DrawBigNum(
    const UiContext& Ctx,
    float X, float Y,
    std::string_view IntPart,
    std::string_view DecPart,
    std::string_view UnitPart,
    float FontSizePx,
    TextAlign Align = TextAlign::Left);

// Infographics (matching src/os/infographics.js)
void DrawLinearTape(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    float MinVal, float MaxVal, float Value,
    uint32_t BlockCount = 20u,
    float RedFrom01 = 1.1f);

void DrawArcGauge(
    const UiContext& Ctx,
    float Cx, float Cy, float DiameterPx,
    float MinVal, float MaxVal, float Value,
    int32_t MajorCount = 8,
    float RedFrom = 1e9f,
    bool DrawNeedle = true);

void DrawGForcePlot(
    const UiContext& Ctx,
    float Cx, float Cy, float SizePx,
    float LateralG, float LongG,
    float MaxG = 1.6f);

void DrawInclinometer(
    const UiContext& Ctx,
    float Cx, float Cy, float SizePx,
    float AngleDeg,
    bool SideView = true);

// Shell Chrome & System Overlays (1920x1080 logical stage)
void EncodeBootScreen(const UiContext& Ctx, float Progress01);
void EncodeLockScreen(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading& Reading);
void EncodeStatusBar(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading& Reading, bool OnApp);
void EncodeNavBar(const UiContext& Ctx, const FrontierOsState& State, bool OnApp);
void EncodeHomeScreen(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading& Reading);
void EncodeAppDrawer(const UiContext& Ctx, const FrontierOsState& State);
void EncodeShadeControlCenter(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading& Reading);
void EncodeRecentsOverview(const UiContext& Ctx, const FrontierOsState& State);
void EncodeScreensaverHud(const UiContext& Ctx, const FrontierOsState& State);
void EncodeOverlays(const UiContext& Ctx, const FrontierOsState& State);

// App Frame helper (appbar + back + split rail)
void EncodeAppBar(
    const UiContext& Ctx,
    std::string_view Title,
    std::string_view Subtitle = {},
    bool ShowBack = true,
    uint32_t BackHitCmd = 0u,
    float TitleTracking = 0.0f);

void EncodeLeftRail(
    const UiContext& Ctx,
    std::span<const std::string_view> Labels,
    std::span<const std::string_view> Glyphs,
    uint32_t ActiveIndex,
    uint32_t HitCmd,
    float TopY = 164.0f,
    float WidthPx = 340.0f,
    float StrideY = 72.0f,
    float ItemH = 68.0f);

} // namespace Frontier::Components::Instrumentation::FrontierOs

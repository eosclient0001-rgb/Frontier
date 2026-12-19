/*============================================================================================================================================
                                                         FRONTIEROSUI.CPP
============================================================================================================================================*/
// 🧩 1:1 C++20 UI widget toolkit, infographics, and Frontier OS shell chrome (Lock / Home / Drawer / Shade / Status / Nav / Overlays)

#include "Engine/Components/Instrumentation/FrontierOsUi.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Frontier::Components::Instrumentation::FrontierOs
{
void EncodeAppGallery(const UiContext& Ctx, const FrontierOsState& State);
void EncodeAppSettings(const UiContext& Ctx, const FrontierOsState& State);
namespace
{

constexpr float kPi = 3.14159265358979323846f;
constexpr float kDegToRad = kPi / 180.0f;

// Decode one UTF-8 character and map FrontierOS typographic codepoints into ProceduralTypefaceSheet slots:
//   U+00B0 (°) -> 94 ('^' token), U+00B7 (·) -> 1, U+2013 (–) -> 2, U+2014 (—) -> 3,
//   U+00D7 (×) -> 4, U+2022 (•) -> 5, U+2026 (…) -> 6, U+2039 (‹) -> 7, U+203A (›) -> 8
uint8_t DecodeNextGlyphSlot(std::string_view Text, std::size_t& Cursor) noexcept
{
    if (Cursor >= Text.size())
    {
        return 32u;
    }
    const uint8_t B0 = static_cast<uint8_t>(Text[Cursor]);
    if (B0 < 0x80u)
    {
        ++Cursor;
        if (B0 == '^')
        {
            return 32u;
        }
        return B0;
    }
    uint32_t Cp = 0x20u;
    if ((B0 & 0xE0u) == 0xC0u && Cursor + 1u < Text.size())
    {
        const uint8_t B1 = static_cast<uint8_t>(Text[Cursor + 1u]);
        Cp = ((B0 & 0x1Fu) << 6u) | (B1 & 0x3Fu);
        Cursor += 2u;
    }
    else if ((B0 & 0xF0u) == 0xE0u && Cursor + 2u < Text.size())
    {
        const uint8_t B1 = static_cast<uint8_t>(Text[Cursor + 1u]);
        const uint8_t B2 = static_cast<uint8_t>(Text[Cursor + 2u]);
        Cp = ((B0 & 0x0Fu) << 12u) | ((B1 & 0x3Fu) << 6u) | (B2 & 0x3Fu);
        Cursor += 3u;
    }
    else if ((B0 & 0xF8u) == 0xF0u && Cursor + 3u < Text.size())
    {
        Cursor += 4u;
    }
    else
    {
        ++Cursor;
    }

    switch (Cp)
    {
        case 0x00B0u: return 94u; // °
        case 0x00B7u: return 1u;  // ·
        case 0x2013u: return 2u;  // –
        case 0x2014u: return 3u;  // —
        case 0x00D7u: return 4u;  // ×
        case 0x2022u: return 5u;  // •
        case 0x2026u: return 6u;  // …
        case 0x2039u: return 7u;  // ‹
        case 0x203Au: return 8u;  // ›
        case 0x2018u:
        case 0x2019u: return '\'';
        case 0x201Cu:
        case 0x201Du: return '"';
        case 0x2212u: return '-'; // −
        default:      return 32u;
    }
}

[[nodiscard]] const CharacterCellMetric& LookupMetric(
    const ProceduralTypefaceSheet& Typeface,
    uint8_t Slot,
    FontWeight Weight) noexcept
{
    if (Weight == FontWeight::ExtraLight)
    {
        return Typeface.QueryExtraLightMetric(static_cast<char>(Slot));
    }
    return Typeface.QueryCharacterMetric(static_cast<char>(Slot));
}

[[nodiscard]] float WeightBiasFor(FontWeight Weight, bool HasExtraLight) noexcept
{
    switch (Weight)
    {
        case FontWeight::ExtraLight: return HasExtraLight ?  0.000f : -0.10f;
        case FontWeight::Light:      return -0.020f;
        case FontWeight::Regular:    return  0.005f;
        case FontWeight::Medium:     return  0.030f;
        case FontWeight::SemiBold:   return  0.055f;
        case FontWeight::Bold:       return  0.085f;
    }
    return 0.0f;
}

[[nodiscard]] float CapHeightPx(float FontSizePx, FontWeight) noexcept
{
    return FontSizePx * 0.679f;
}

} // namespace

void DrawBox(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    float RadiusPx,
    RgbaColor FillRgba,
    RgbaColor OutlineRgba,
    float OutlinePx)
{
    if (W <= 0.0f || H <= 0.0f) return;
    InstrumentPrimitiveEntry E {};
    E.BoundsCenterHalf[0] = Ctx.Px(X + 0.5f * W);
    E.BoundsCenterHalf[1] = Ctx.Px(Y + 0.5f * H);
    E.BoundsCenterHalf[2] = std::max(0.5f, Ctx.Px(0.5f * W));
    E.BoundsCenterHalf[3] = std::max(0.5f, Ctx.Px(0.5f * H));
    E.ShapeParameters0[0] = static_cast<float>(InstrumentPrimitiveCategory::RoundedBox);
    E.ShapeParameters0[1] = 0.0f;
    E.ShapeParameters0[2] = Ctx.Px(RadiusPx);
    E.ShapeParameters0[3] = (OutlinePx > 0.0f) ? std::max(1.0f, Ctx.Px(OutlinePx)) : 0.0f;
    E.PrimaryRgba[0]      = FillRgba.Red;
    E.PrimaryRgba[1]      = FillRgba.Green;
    E.PrimaryRgba[2]      = FillRgba.Blue;
    E.PrimaryRgba[3]      = FillRgba.Alpha;
    E.SecondaryRgba[0]    = OutlineRgba.Red;
    E.SecondaryRgba[1]    = OutlineRgba.Green;
    E.SecondaryRgba[2]    = OutlineRgba.Blue;
    E.SecondaryRgba[3]    = OutlineRgba.Alpha;
    Ctx.Buffer.AppendEntry(E);
}

void DrawCircle(
    const UiContext& Ctx,
    float Cx, float Cy, float RadiusPx,
    RgbaColor FillRgba,
    RgbaColor OutlineRgba,
    float OutlinePx)
{
    DrawBox(Ctx, Cx - RadiusPx, Cy - RadiusPx, RadiusPx * 2.0f, RadiusPx * 2.0f, RadiusPx, FillRgba, OutlineRgba, OutlinePx);
}

void DrawLine(
    const UiContext& Ctx,
    float X0, float Y0, float X1, float Y1,
    float ThicknessPx,
    RgbaColor Color)
{
    const float HalfT = std::max(0.6f, 0.5f * ThicknessPx);
    const float Pad   = std::max(2.0f, HalfT + 2.0f);
    const float MinX  = std::min(X0, X1) - Pad;
    const float MinY  = std::min(Y0, Y1) - Pad;
    const float MaxX  = std::max(X0, X1) + Pad;
    const float MaxY  = std::max(Y0, Y1) + Pad;
    const float MidX  = 0.5f * (MinX + MaxX);
    const float MidY  = 0.5f * (MinY + MaxY);
    const float Bx    = 0.5f * (X0 + X1);
    const float By    = 0.5f * (Y0 + Y1);

    InstrumentPrimitiveEntry E {};
    E.BoundsCenterHalf[0] = Ctx.Px(MidX);
    E.BoundsCenterHalf[1] = Ctx.Px(MidY);
    E.BoundsCenterHalf[2] = std::max(2.0f, Ctx.Px(0.5f * (MaxX - MinX)));
    E.BoundsCenterHalf[3] = std::max(2.0f, Ctx.Px(0.5f * (MaxY - MinY)));
    E.ShapeParameters0[0] = static_cast<float>(InstrumentPrimitiveCategory::QuadraticBezierCurve);
    E.ShapeParameters0[1] = Ctx.Px(X0 - MidX);
    E.ShapeParameters0[2] = Ctx.Px(Y0 - MidY);
    E.ShapeParameters0[3] = Ctx.Px(HalfT);
    E.ShapeParameters1[0] = Ctx.Px(Bx - MidX);
    E.ShapeParameters1[1] = Ctx.Px(By - MidY);
    E.ShapeParameters1[2] = Ctx.Px(X1 - MidX);
    E.ShapeParameters1[3] = Ctx.Px(Y1 - MidY);
    E.PrimaryRgba[0]      = Color.Red;
    E.PrimaryRgba[1]      = Color.Green;
    E.PrimaryRgba[2]      = Color.Blue;
    E.PrimaryRgba[3]      = Color.Alpha;
    E.SecondaryRgba[0]    = Color.Red;
    E.SecondaryRgba[1]    = Color.Green;
    E.SecondaryRgba[2]    = Color.Blue;
    E.SecondaryRgba[3]    = Color.Alpha;
    Ctx.Buffer.AppendEntry(E);
}

void DrawArc(
    const UiContext& Ctx,
    float Cx, float Cy, float RadiusPx,
    float StartDeg, float EndDeg,
    float ThicknessPx,
    RgbaColor Color)
{
    const float SpanDeg = EndDeg - StartDeg;
    if (std::fabs(SpanDeg) < 0.05f || RadiusPx <= 0.5f) return;
    const float HalfT   = std::max(0.8f, 0.5f * ThicknessPx);
    const float InnerR  = std::max(0.5f, RadiusPx - HalfT);
    const float OuterR  = RadiusPx + HalfT;
    const float Bound   = OuterR + 4.0f;

    InstrumentPrimitiveEntry E {};
    E.BoundsCenterHalf[0] = Ctx.Px(Cx);
    E.BoundsCenterHalf[1] = Ctx.Px(Cy);
    E.BoundsCenterHalf[2] = Ctx.Px(Bound);
    E.BoundsCenterHalf[3] = Ctx.Px(Bound);
    E.ShapeParameters0[0] = static_cast<float>(InstrumentPrimitiveCategory::SweptCircularArc);
    E.ShapeParameters0[1] = 0.0f;
    E.ShapeParameters0[2] = Ctx.Px(InnerR);
    E.ShapeParameters0[3] = Ctx.Px(OuterR);
    E.ShapeParameters1[0] = StartDeg * kDegToRad;
    E.ShapeParameters1[1] = SpanDeg * kDegToRad;
    E.ShapeParameters1[2] = 0.0f;
    E.ShapeParameters1[3] = 1.0f;
    E.PrimaryRgba[0]      = Color.Red;
    E.PrimaryRgba[1]      = Color.Green;
    E.PrimaryRgba[2]      = Color.Blue;
    E.PrimaryRgba[3]      = Color.Alpha;
    E.SecondaryRgba[0]    = Color.Red;
    E.SecondaryRgba[1]    = Color.Green;
    E.SecondaryRgba[2]    = Color.Blue;
    E.SecondaryRgba[3]    = Color.Alpha;
    Ctx.Buffer.AppendEntry(E);
}

void DrawAtlasQuad(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    AtlasUvRect Uv,
    float CornerRadiusPx,
    RgbaColor Tint)
{
    if (W <= 0.0f || H <= 0.0f) return;
    InstrumentPrimitiveEntry E {};
    E.BoundsCenterHalf[0] = Ctx.Px(X + 0.5f * W);
    E.BoundsCenterHalf[1] = Ctx.Px(Y + 0.5f * H);
    E.BoundsCenterHalf[2] = std::max(0.5f, Ctx.Px(0.5f * W));
    E.BoundsCenterHalf[3] = std::max(0.5f, Ctx.Px(0.5f * H));
    E.ShapeParameters0[0] = static_cast<float>(InstrumentPrimitiveCategory::AuxiliaryCameraRegion);
    E.ShapeParameters0[1] = 0.0f;
    E.ShapeParameters0[2] = Ctx.Px(CornerRadiusPx);
    E.ShapeParameters0[3] = -1.0f; // VignetteGain < -0.5 -> Atlas Sub-UV mode
    E.ShapeParameters1[0] = Uv.UvMinX;
    E.ShapeParameters1[1] = Uv.UvMinY;
    E.ShapeParameters1[2] = Uv.UvMaxX;
    E.ShapeParameters1[3] = Uv.UvMaxY;
    E.PrimaryRgba[0]      = Tint.Red;
    E.PrimaryRgba[1]      = Tint.Green;
    E.PrimaryRgba[2]      = Tint.Blue;
    E.PrimaryRgba[3]      = Tint.Alpha;
    Ctx.Buffer.AppendEntry(E);
}

float MeasureTextPx(
    const UiContext& Ctx,
    std::string_view Utf8Text,
    float FontSizePx,
    FontWeight Weight,
    float TrackingEm) noexcept
{
    const float CapH = CapHeightPx(FontSizePx, Weight);
    float Width = 0.0f;
    std::size_t Cursor = 0u;
    uint32_t Count = 0u;
    while (Cursor < Utf8Text.size())
    {
        const uint8_t Slot = DecodeNextGlyphSlot(Utf8Text, Cursor);
        const CharacterCellMetric& M = LookupMetric(Ctx.Typeface, Slot, Weight);
        Width += M.AdvanceRatio * CapH + TrackingEm * FontSizePx;
        ++Count;
    }
    if (Count > 0u)
    {
        Width -= TrackingEm * FontSizePx;
    }
    return std::max(0.0f, Width);
}

void DrawText(
    const UiContext& Ctx,
    float X, float Y,
    std::string_view Utf8Text,
    float FontSizePx,
    RgbaColor Color,
    FontWeight Weight,
    TextAlign Align,
    float TrackingEm)
{
    if (Utf8Text.empty()) return;
    const float CapH = CapHeightPx(FontSizePx, Weight);
    const float TotalW = MeasureTextPx(Ctx, Utf8Text, FontSizePx, Weight, TrackingEm);
    float CursorX = X;
    if (Align == TextAlign::Center)      CursorX -= 0.5f * TotalW;
    else if (Align == TextAlign::Right)  CursorX -= TotalW;

    const float Bias = WeightBiasFor(Weight, Ctx.Typeface.QueryHasExtraLight());
    std::size_t Cursor = 0u;
    while (Cursor < Utf8Text.size())
    {
        const uint8_t Slot = DecodeNextGlyphSlot(Utf8Text, Cursor);
        const CharacterCellMetric& M = LookupMetric(Ctx.Typeface, Slot, Weight);
        const float Advance = M.AdvanceRatio * CapH;
        if (M.Populated)
        {
            InstrumentPrimitiveEntry E {};
            E.BoundsCenterHalf[0] = Ctx.Px(CursorX + 0.5f * Advance);
            E.BoundsCenterHalf[1] = Ctx.Px(Y);
            E.BoundsCenterHalf[2] = std::max(0.5f, Ctx.Px(0.5f * M.QuadWidthRatio * CapH));
            E.BoundsCenterHalf[3] = std::max(0.5f, Ctx.Px(0.5f * M.QuadHeightRatio * CapH));
            E.ShapeParameters0[0] = static_cast<float>(InstrumentPrimitiveCategory::MsdfCharacter);
            E.ShapeParameters0[1] = 0.0f;
            E.ShapeParameters0[2] = M.UvMinX;
            E.ShapeParameters0[3] = M.UvMinY;
            E.ShapeParameters1[0] = M.UvMaxX;
            E.ShapeParameters1[1] = M.UvMaxY;
            E.ShapeParameters1[2] = Bias;
            E.ShapeParameters1[3] = 0.0f;
            E.PrimaryRgba[0]      = Color.Red;
            E.PrimaryRgba[1]      = Color.Green;
            E.PrimaryRgba[2]      = Color.Blue;
            E.PrimaryRgba[3]      = Color.Alpha;
            Ctx.Buffer.AppendEntry(E);
        }
        CursorX += Advance + TrackingEm * FontSizePx;
    }
}

void DrawGlyph(const UiContext& Ctx, std::string_view Name, float Cx, float Cy, float SizePx, RgbaColor Tint)
{
    const AtlasUvRect Uv = Ctx.Atlas.QueryGlyphUv(Name);
    DrawAtlasQuad(Ctx, Cx - 0.5f * SizePx, Cy - 0.5f * SizePx, SizePx, SizePx, Uv, 0.0f, Tint);
}

void DrawAppIcon(const UiContext& Ctx, AppId Id, float X, float Y, float SizePx, IconShapeId Shape, float Alpha)
{
    float Radius = SizePx * 0.50f;
    switch (Shape)
    {
        case IconShapeId::Squircle: Radius = SizePx * 0.30f; break;
        case IconShapeId::Rounded:  Radius = SizePx * 0.16f; break;
        case IconShapeId::Teardrop: Radius = SizePx * 0.36f; break;
        case IconShapeId::Square:   Radius = SizePx * 0.06f; break;
        case IconShapeId::Circle:
        default:                    Radius = SizePx * 0.50f; break;
    }
    const AtlasUvRect Uv = Ctx.Atlas.QueryAppIconUv(Id);
    DrawAtlasQuad(Ctx, X, Y, SizePx, SizePx, Uv, Radius, { 1.0f, 1.0f, 1.0f, Alpha });
}

void DrawCoin(const UiContext& Ctx, uint32_t CoinIdx, float X, float Y, float SizePx)
{
    const AtlasUvRect Uv = Ctx.Atlas.QueryCoinUv(CoinIdx);
    DrawAtlasQuad(Ctx, X, Y, SizePx, SizePx, Uv, SizePx * 0.5f, { 1.0f, 1.0f, 1.0f, 1.0f });
}

void DrawCard(const UiContext& Ctx, float X, float Y, float W, float H, float RadiusPx)
{
    DrawBox(Ctx, X, Y, W, H, RadiusPx, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
}

void DrawCardTitle(const UiContext& Ctx, float X, float Y, std::string_view Title, RgbaColor BarColor)
{
    DrawBox(Ctx, X, Y - 9.0f, 3.0f, 18.0f, 1.5f, BarColor);
    DrawText(Ctx, X + 15.0f, Y, Title, 20.0f, Ctx.Palette.Text, FontWeight::Regular);
}

void DrawButton(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    std::string_view Label,
    ButtonVariant Variant,
    std::string_view GlyphName,
    bool Small,
    uint32_t HitCmd,
    int32_t Arg0)
{
    RgbaColor Fill = Ctx.Palette.Cta;
    RgbaColor TextCol = Ctx.Palette.OnCta;
    RgbaColor Border { 0.0f, 0.0f, 0.0f, 0.0f };
    float BorderPx = 0.0f;
    switch (Variant)
    {
        case ButtonVariant::Tonal:
        case ButtonVariant::Ghost:
            Fill = Ctx.Palette.Surface2; TextCol = Ctx.Palette.Text; Border = Ctx.Palette.Edge; BorderPx = 1.0f; break;
        case ButtonVariant::Outline:
            Fill = { 0.0f, 0.0f, 0.0f, 0.0f }; TextCol = Ctx.Palette.Text; Border = Ctx.Palette.Line2; BorderPx = 1.0f; break;
        case ButtonVariant::Text:
            Fill = { 0.0f, 0.0f, 0.0f, 0.0f }; TextCol = Ctx.Palette.Text; break;
        case ButtonVariant::Danger:
            Fill = Ctx.Palette.Bad; TextCol = { 1.0f, 1.0f, 1.0f, 1.0f }; break;
        case ButtonVariant::Filled:
        default:
            break;
    }

    DrawBox(Ctx, X, Y, W, H, H * 0.5f, Fill, Border, BorderPx);

    const float FontSz = Small ? 17.0f : 20.0f;
    const float IconSz = Small ? 18.0f : 22.0f;
    const float TextW = MeasureTextPx(Ctx, Label, FontSz, FontWeight::Medium);
    const float ContentW = (!GlyphName.empty() ? IconSz + (Label.empty() ? 0.0f : 10.0f) : 0.0f) + TextW;
    float CurX = X + 0.5f * (W - ContentW);
    const float Cy = Y + 0.5f * H;

    if (!GlyphName.empty())
    {
        RgbaColor IconCol = (Variant == ButtonVariant::Tonal) ? Ctx.Palette.Text2 : TextCol;
        DrawGlyph(Ctx, GlyphName, CurX + 0.5f * IconSz, Cy, IconSz, IconCol);
        CurX += IconSz + 10.0f;
    }
    if (!Label.empty())
    {
        DrawText(Ctx, CurX, Cy, Label, FontSz, TextCol, FontWeight::Medium);
    }
    Ctx.AddHit(X, Y, W, H, HitCmd, Arg0);
}

void DrawIconButton(
    const UiContext& Ctx,
    float Cx, float Cy, float SizePx,
    std::string_view GlyphName,
    bool Active,
    bool Danger,
    uint32_t HitCmd,
    int32_t Arg0)
{
    RgbaColor Fill = Ctx.Palette.Surface2;
    RgbaColor IconCol = Ctx.Palette.Text2;
    RgbaColor Edge = Ctx.Palette.Edge;
    if (Danger)
    {
        Fill = Ctx.Palette.Bad; IconCol = { 1.0f, 1.0f, 1.0f, 1.0f }; Edge = { 0, 0, 0, 0 };
    }
    else if (Active)
    {
        Fill = Ctx.Palette.Cta; IconCol = Ctx.Palette.OnCta; Edge = { 0, 0, 0, 0 };
    }
    DrawCircle(Ctx, Cx, Cy, 0.5f * SizePx, Fill, Edge, 1.0f);
    DrawGlyph(Ctx, GlyphName, Cx, Cy, SizePx * 0.42f, IconCol);
    Ctx.AddHit(Cx - 0.5f * SizePx, Cy - 0.5f * SizePx, SizePx, SizePx, HitCmd, Arg0);
}

void DrawToggle(
    const UiContext& Ctx,
    float X, float Y,
    bool Checked,
    uint32_t HitCmd,
    int32_t Arg0)
{
    constexpr float W = 80.0f, H = 44.0f, KnobD = 34.0f;
    const RgbaColor Track = Checked ? Ctx.Palette.Cta : Ctx.Palette.Inset;
    const RgbaColor Knob  = Checked ? Ctx.Palette.OnCta : Ctx.Palette.Text3;
    DrawBox(Ctx, X, Y, W, H, 22.0f, Track, Ctx.Palette.Edge, Checked ? 0.0f : 1.0f);
    const float KnobCx = Checked ? (X + W - 5.0f - 0.5f * KnobD) : (X + 5.0f + 0.5f * KnobD);
    DrawCircle(Ctx, KnobCx, Y + 0.5f * H, 0.5f * KnobD, Knob);
    Ctx.AddHit(X, Y, W, H, HitCmd, Arg0);
}

void DrawSegmented(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    std::span<const std::string_view> Labels,
    uint32_t ActiveIndex,
    uint32_t HitCmd,
    int32_t BaseArg)
{
    if (Labels.empty()) return;
    DrawBox(Ctx, X, Y, W, H, std::min(26.0f, H * 0.48f), Ctx.Palette.Inset);
    const float Pad = 5.0f;
    const float Gap = 4.0f;
    const float AvailW = W - 2.0f * Pad - Gap * static_cast<float>(Labels.size() - 1u);
    const float BtnH = H - 2.0f * Pad;
    float RawW[12] {};
    float SumRaw = 0.0f;
    const uint32_t N = std::min<uint32_t>(static_cast<uint32_t>(Labels.size()), 12u);
    for (uint32_t I = 0u; I < N; ++I)
    {
        RawW[I] = MeasureTextPx(Ctx, Labels[I], 18.0f, FontWeight::Regular) + 24.0f;
        SumRaw += RawW[I];
    }
    float CurX = X + Pad;
    for (uint32_t I = 0u; I < N; ++I)
    {
        const float BtnW = (SumRaw > 1.0f) ? (AvailW * (RawW[I] / SumRaw)) : (AvailW / static_cast<float>(N));
        const float By = Y + Pad;
        const bool On = (I == ActiveIndex);
        if (On)
        {
            DrawBox(Ctx, CurX, By, BtnW, BtnH, std::min(21.0f, BtnH * 0.46f), Ctx.Palette.Raised);
        }
        DrawText(Ctx, CurX + 0.5f * BtnW, By + 0.5f * BtnH, Labels[I], 18.0f,
                 On ? Ctx.Palette.Text : Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Center);
        Ctx.AddHit(CurX, By, BtnW, BtnH, HitCmd, BaseArg + static_cast<int32_t>(I));
        CurX += BtnW + Gap;
    }
}

void DrawChip(
    const UiContext& Ctx,
    float X, float Y, float H,
    std::string_view Label,
    bool Active,
    std::string_view GlyphName,
    uint32_t HitCmd,
    int32_t Arg0,
    float* OutWidthPx)
{
    const float Tw = MeasureTextPx(Ctx, Label, 18.0f, FontWeight::Regular);
    const float IconPad = !GlyphName.empty() ? 24.0f : 0.0f;
    const float W = 44.0f + IconPad + Tw;
    const RgbaColor Fill = Active ? Ctx.Palette.Cta : Ctx.Palette.Surface;
    const RgbaColor Tc   = Active ? Ctx.Palette.OnCta : Ctx.Palette.Text2;
    DrawBox(Ctx, X, Y, W, H, H * 0.5f, Fill, Ctx.Palette.Edge, Active ? 0.0f : 1.0f);
    float CurX = X + 22.0f;
    if (!GlyphName.empty())
    {
        DrawGlyph(Ctx, GlyphName, CurX + 8.0f, Y + 0.5f * H, 16.0f, Tc);
        CurX += 24.0f;
    }
    DrawText(Ctx, CurX, Y + 0.5f * H, Label, 18.0f, Tc, FontWeight::Regular);
    Ctx.AddHit(X, Y, W, H, HitCmd, Arg0);
    if (OutWidthPx) *OutWidthPx = W;
}

void DrawSlider(
    const UiContext& Ctx,
    float X, float Y, float W,
    std::string_view Label,
    std::string_view ValueText,
    std::string_view UnitText,
    float Norm01,
    bool CompactBare,
    uint32_t HitCmd,
    int32_t Arg0)
{
    const float Clamped = std::clamp(Norm01, 0.0f, 1.0f);
    constexpr float TrackH = 50.0f;
    constexpr float ThumbD = 40.0f;
    float RowY = Y;
    if (!CompactBare && !Label.empty())
    {
        DrawText(Ctx, X, Y + 12.0f, Label, 16.5f, Ctx.Palette.Text2, FontWeight::Light);
        RowY = Y + 28.0f;
    }

    float TrackX = X;
    float TrackW = W;
    if (!CompactBare && !ValueText.empty())
    {
        const float BoxW = 66.0f;
        const float UnitW = UnitText.empty() ? 0.0f : 42.0f;
        const float FieldW = BoxW + UnitW;
        if (UnitW > 0.0f)
        {
            DrawBox(Ctx, X, RowY, FieldW, TrackH, 14.0f, Ctx.Palette.SlUnit, Ctx.Palette.SlEdge, 1.0f);
            DrawBox(Ctx, X, RowY, BoxW + 4.0f, TrackH, 14.0f, Ctx.Palette.SlBox, Ctx.Palette.SlEdge, 1.0f);
            DrawText(Ctx, X + 0.5f * BoxW, RowY + 0.5f * TrackH + 1.0f, ValueText, 17.5f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
            DrawText(Ctx, X + BoxW + 0.5f * UnitW, RowY + 0.5f * TrackH + 1.0f, UnitText, 16.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
        }
        else
        {
            DrawBox(Ctx, X, RowY, BoxW, TrackH, 14.0f, Ctx.Palette.SlBox, Ctx.Palette.SlEdge, 1.0f);
            DrawText(Ctx, X + 0.5f * BoxW, RowY + 0.5f * TrackH + 1.0f, ValueText, 17.5f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
        }
        TrackX = X + FieldW + 22.0f;
        TrackW = std::max(80.0f, W - FieldW - 22.0f);
    }

    DrawBox(Ctx, TrackX, RowY, TrackW, TrackH, TrackH * 0.5f, Ctx.Palette.SlTrack);
    const float FillW = TrackH + (TrackW - TrackH) * Clamped;
    DrawBox(Ctx, TrackX, RowY, FillW, TrackH, TrackH * 0.5f, Ctx.Palette.SlFill);
    const float ThumbCx = TrackX + FillW - 0.5f * TrackH;
    DrawCircle(Ctx, ThumbCx, RowY + 0.5f * TrackH, 0.5f * ThumbD, Ctx.Palette.SlThumb);
    Ctx.AddHit(TrackX, RowY, TrackW, TrackH, HitCmd, Arg0);
}

void DrawRow(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    std::string_view GlyphName,
    std::string_view Title,
    std::string_view Subtitle,
    std::string_view TrailText,
    bool ShowChevron,
    uint32_t HitCmd,
    int32_t Arg0)
{
    float CurX = X + 24.0f;
    const float Cy = Y + 0.5f * H;
    if (!GlyphName.empty())
    {
        DrawBox(Ctx, CurX, Cy - 26.0f, 52.0f, 52.0f, 18.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
        DrawGlyph(Ctx, GlyphName, CurX + 26.0f, Cy, 24.0f, Ctx.Palette.Text2);
        CurX += 73.0f;
    }
    if (!Subtitle.empty())
    {
        DrawText(Ctx, CurX, Cy - 11.0f, Title, 21.0f, Ctx.Palette.Text, FontWeight::Regular);
        DrawText(Ctx, CurX, Cy + 15.0f, Subtitle, 16.0f, Ctx.Palette.Text3, FontWeight::Light);
    }
    else
    {
        DrawText(Ctx, CurX, Cy, Title, 21.0f, Ctx.Palette.Text, FontWeight::Regular);
    }

    float RightX = X + W - 24.0f;
    if (ShowChevron)
    {
        DrawGlyph(Ctx, "chevRight", RightX - 10.0f, Cy, 22.0f, Ctx.Palette.Text3);
        RightX -= 32.0f;
    }
    if (!TrailText.empty())
    {
        DrawText(Ctx, RightX, Cy, TrailText, 18.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Right);
    }
    Ctx.AddHit(X, Y, W, H, HitCmd, Arg0);
}

void DrawBigNum(
    const UiContext& Ctx,
    float X, float Y,
    std::string_view IntPart,
    std::string_view DecPart,
    std::string_view UnitPart,
    float FontSizePx,
    TextAlign Align)
{
    const float UnitSz = FontSizePx * 0.36f;
    const float W1 = MeasureTextPx(Ctx, IntPart, FontSizePx, FontWeight::ExtraLight, -0.02f);
    const float W2 = DecPart.empty() ? 0.0f : MeasureTextPx(Ctx, DecPart, FontSizePx, FontWeight::ExtraLight, -0.02f);
    const float W3 = UnitPart.empty() ? 0.0f : (UnitSz * 0.3f + MeasureTextPx(Ctx, UnitPart, UnitSz, FontWeight::Light));
    const float Total = W1 + W2 + W3;

    float CurX = X;
    if (Align == TextAlign::Center)      CurX -= 0.5f * Total;
    else if (Align == TextAlign::Right)  CurX -= Total;

    DrawText(Ctx, CurX, Y, IntPart, FontSizePx, Ctx.Palette.Text, FontWeight::ExtraLight, TextAlign::Left, -0.02f);
    CurX += W1;
    if (!DecPart.empty())
    {
        DrawText(Ctx, CurX, Y, DecPart, FontSizePx, Ctx.Palette.Text3, FontWeight::ExtraLight, TextAlign::Left, -0.02f);
        CurX += W2;
    }
    if (!UnitPart.empty())
    {
        DrawText(Ctx, CurX + UnitSz * 0.3f, Y + FontSizePx * 0.16f, UnitPart, UnitSz, Ctx.Palette.Text3, FontWeight::Light);
    }
}

void DrawLinearTape(
    const UiContext& Ctx,
    float X, float Y, float W, float H,
    float MinVal, float MaxVal, float Value,
    uint32_t BlockCount,
    float RedFrom01)
{
    const float Pad = 10.0f;
    const float BaseY = Y + H - 18.0f;
    const float SpanW = W - 2.0f * Pad;
    const uint32_t N = std::max(4u, BlockCount);
    const float StepW = SpanW / static_cast<float>(N);
    const float Norm = std::clamp((Value - MinVal) / std::max(0.001f, MaxVal - MinVal), 0.0f, 1.0f);
    const uint32_t Filled = static_cast<uint32_t>(std::lround(Norm * static_cast<float>(N)));

    for (uint32_t I = 0u; I <= N; ++I)
    {
        const float Tx = X + Pad + static_cast<float>(I) * StepW;
        const bool Major = (I % 5u == 0u);
        DrawLine(Ctx, Tx, BaseY, Tx, BaseY - (Major ? 12.0f : 6.0f), Major ? 1.5f : 1.0f,
                 Major ? RgbaColor { 1.0f, 1.0f, 1.0f, 0.28f } : RgbaColor { 1.0f, 1.0f, 1.0f, 0.08f });
    }
    const float Bw = StepW * 0.56f;
    for (uint32_t I = 0u; I < N; ++I)
    {
        const float Bx = X + Pad + (static_cast<float>(I) + 0.5f) * StepW - 0.5f * Bw;
        const float Frac = (static_cast<float>(I) + 0.5f) / static_cast<float>(N);
        const bool IsRed = (Frac >= RedFrom01);
        RgbaColor Col { 1.0f, 1.0f, 1.0f, 0.06f };
        if (I < Filled)
        {
            Col = IsRed ? Ctx.Palette.Bad : Ctx.Palette.Accent;
        }
        else if (IsRed)
        {
            Col = { 1.0f, 0.231f, 0.306f, 0.18f };
        }
        DrawBox(Ctx, Bx, BaseY + 3.0f, Bw, 5.0f, 1.0f, Col);
    }
}

void DrawArcGauge(
    const UiContext& Ctx,
    float Cx, float Cy, float DiameterPx,
    float MinVal, float MaxVal, float Value,
    int32_t MajorCount,
    float RedFrom,
    bool DrawNeedle)
{
    const float R = DiameterPx * 0.42f;
    constexpr float A0 = 135.0f;
    constexpr float A1 = 405.0f;
    const float Sweep = A1 - A0;
    auto ValToDeg = [&](float V) -> float
    {
        const float T = std::clamp((V - MinVal) / std::max(0.001f, MaxVal - MinVal), 0.0f, 1.0f);
        return A0 + T * Sweep;
    };

    DrawArc(Ctx, Cx, Cy, R + 10.0f, A0, A1, 6.0f, Ctx.Palette.Tick2);
    if (RedFrom < MaxVal)
    {
        DrawArc(Ctx, Cx, Cy, R + 10.0f, ValToDeg(RedFrom), A1, 6.0f, { 1.0f, 0.231f, 0.306f, 0.55f });
    }
    const float ValDeg = ValToDeg(Value);
    if (ValDeg > A0 + 0.5f)
    {
        const RgbaColor ProgCol = (Value >= RedFrom) ? Ctx.Palette.Bad : Ctx.Palette.Accent;
        DrawArc(Ctx, Cx, Cy, R + 10.0f, A0, ValDeg, 6.0f, ProgCol);
    }

    const int32_t MinorTotal = MajorCount * 5;
    for (int32_t I = 0; I <= MinorTotal; ++I)
    {
        const float Deg = A0 + (Sweep * static_cast<float>(I)) / static_cast<float>(MinorTotal);
        const float Rad = Deg * kDegToRad;
        const bool Maj = (I % 5 == 0);
        const float Len = Maj ? 22.0f : 10.0f;
        const float X0 = Cx + (R - 4.0f) * std::cos(Rad);
        const float Y0 = Cy + (R - 4.0f) * std::sin(Rad);
        const float X1 = Cx + (R - 4.0f - Len) * std::cos(Rad);
        const float Y1 = Cy + (R - 4.0f - Len) * std::sin(Rad);
        DrawLine(Ctx, X0, Y0, X1, Y1, Maj ? 2.5f : 1.5f, Maj ? Ctx.Palette.Tick : Ctx.Palette.Tick2);
        if (Maj)
        {
            const float V = MinVal + ((MaxVal - MinVal) * static_cast<float>(I)) / static_cast<float>(MinorTotal);
            char Buf[16];
            std::snprintf(Buf, sizeof(Buf), "%d", static_cast<int>(std::lround(V)));
            const float Lx = Cx + (R - 46.0f) * std::cos(Rad);
            const float Ly = Cy + (R - 46.0f) * std::sin(Rad);
            DrawText(Ctx, Lx, Ly, Buf, DiameterPx * 0.042f,
                     (V >= RedFrom) ? Ctx.Palette.Bad : Ctx.Palette.Text3,
                     FontWeight::Light, TextAlign::Center);
        }
    }

    if (DrawNeedle)
    {
        const float NRad = ValDeg * kDegToRad;
        DrawLine(Ctx, Cx, Cy, Cx + (R - 18.0f) * std::cos(NRad), Cy + (R - 18.0f) * std::sin(NRad), 3.0f, Ctx.Palette.Text);
        DrawCircle(Ctx, Cx, Cy, 14.0f, Ctx.Palette.BgBottom, Ctx.Palette.Accent, 3.0f);
    }
}

void DrawGForcePlot(
    const UiContext& Ctx,
    float Cx, float Cy, float SizePx,
    float LateralG, float LongG,
    float MaxG)
{
    const float R = SizePx * 0.42f;
    // Outer ring of 72 radial ticks matching ref_app_telemetry.png
    for (int I = 0; I < 72; ++I)
    {
        const float Rad = static_cast<float>(I) * (2.0f * 3.14159265f / 72.0f);
        const bool Maj = (I % 6 == 0);
        const float R0 = R - (Maj ? 5.0f : 3.0f);
        DrawLine(Ctx, Cx + std::cos(Rad) * R0, Cy + std::sin(Rad) * R0,
                 Cx + std::cos(Rad) * R, Cy + std::sin(Rad) * R, 1.2f,
                 Maj ? RgbaColor { 1.0f, 1.0f, 1.0f, 0.26f } : RgbaColor { 1.0f, 1.0f, 1.0f, 0.14f });
    }
    // 1.0g solid circle & 0.5g dotted ring
    DrawCircle(Ctx, Cx, Cy, R * 0.65f, { 0.0f, 0.0f, 0.0f, 0.0f }, { 1.0f, 1.0f, 1.0f, 0.30f }, 1.5f);
    for (int I = 0; I < 36; ++I)
    {
        const float A0 = static_cast<float>(I) * 10.0f;
        DrawArc(Ctx, Cx, Cy, R * 0.325f, A0, A0 + 3.5f, 1.2f, { 1.0f, 1.0f, 1.0f, 0.16f });
    }
    DrawLine(Ctx, Cx - R, Cy, Cx + R, Cy, 1.0f, { 1.0f, 1.0f, 1.0f, 0.14f });
    DrawLine(Ctx, Cx, Cy - R, Cx, Cy + R, 1.0f, { 1.0f, 1.0f, 1.0f, 0.14f });
    DrawText(Ctx, Cx + R * 0.43f, Cy - 10.0f, "0.5", 11.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, Cx + R * 0.74f, Cy - 10.0f, "1.0", 11.0f, Ctx.Palette.Text3, FontWeight::Light);

    const float Px = Cx + std::clamp(LateralG / MaxG, -1.0f, 1.0f) * R * 0.65f;
    const float Py = Cy - std::clamp(LongG / MaxG, -1.0f, 1.0f) * R * 0.65f;
    DrawCircle(Ctx, Px, Py, 17.0f, { Ctx.Palette.Accent.Red, Ctx.Palette.Accent.Green, Ctx.Palette.Accent.Blue, 0.22f });
    DrawCircle(Ctx, Px, Py, 7.5f, Ctx.Palette.Accent);
}

void DrawInclinometer(
    const UiContext& Ctx,
    float Cx, float Cy, float SizePx,
    float AngleDeg,
    bool SideView)
{
    const float R = SizePx * 0.44f;
    // Dual subtle concentric arcs on left & right matching ref_app_telemetry.png
    DrawArc(Ctx, Cx, Cy, R, -34.0f, 34.0f, 1.2f, { 0.42f, 0.44f, 0.48f, 0.40f });
    DrawArc(Ctx, Cx, Cy, R - 13.0f, -34.0f, 34.0f, 1.2f, { 0.42f, 0.44f, 0.48f, 0.40f });
    DrawArc(Ctx, Cx, Cy, R, 146.0f, 214.0f, 1.2f, { 0.42f, 0.44f, 0.48f, 0.40f });
    DrawArc(Ctx, Cx, Cy, R - 13.0f, 146.0f, 214.0f, 1.2f, { 0.42f, 0.44f, 0.48f, 0.40f });
    for (int S = -6; S <= 6; ++S)
    {
        const float Deg = static_cast<float>(S) * 5.4f;
        const bool Zero = (S == 0);
        const bool Danger = (std::abs(S) == 4 || std::abs(S) == 6);
        const RgbaColor Tc = Zero ? RgbaColor { 0.92f, 0.94f, 0.98f, 0.92f }
                           : (Danger ? Ctx.Palette.Bad : RgbaColor { 0.56f, 0.58f, 0.62f, 0.50f });
        const float R0 = Zero ? (R - 17.0f) : (Danger ? (R - 16.0f) : (R - 12.0f));
        const float R1 = Zero ? (R + 6.0f)  : (Danger ? (R + 1.0f)  : (R - 1.0f));
        const float W  = Zero ? 2.6f : (Danger ? 2.0f : 1.1f);
        for (int Side = 0; Side < 2; ++Side)
        {
            const float Rad = ((Side == 0 ? 0.0f : 180.0f) + Deg) * 3.14159265f / 180.0f;
            DrawLine(Ctx, Cx + std::cos(Rad) * R0, Cy + std::sin(Rad) * R0,
                     Cx + std::cos(Rad) * R1, Cy + std::sin(Rad) * R1, W, Tc);
        }
    }
    DrawLine(Ctx, Cx, Cy - R + 22.0f, Cx, Cy - R + 37.0f, 1.2f, { 1.0f, 1.0f, 1.0f, 0.30f });
    const float HorizonY = Cy + 38.0f;
    DrawLine(Ctx, Cx - R + 12.0f, HorizonY, Cx + R - 12.0f, HorizonY, 1.6f, Ctx.Palette.Bad);
    if (SideView)
    {
        // Sleek side-view sports car resting on red horizon line (y=807)
        DrawBox(Ctx, Cx - 46.0f, HorizonY - 19.0f, 94.0f, 11.0f, 3.5f, { 0.86f, 0.88f, 0.92f, 0.96f });
        DrawBox(Ctx, Cx - 22.0f, HorizonY - 27.0f, 44.0f, 10.0f, 3.0f, { 0.16f, 0.18f, 0.22f, 0.96f });
        DrawBox(Ctx, Cx - 48.0f, HorizonY - 24.0f, 10.0f, 6.0f, 2.0f, { 0.16f, 0.18f, 0.22f, 0.96f });
        DrawCircle(Ctx, Cx - 28.0f, HorizonY - 7.0f, 7.0f, { 0.06f, 0.07f, 0.09f, 1.0f }, { 0.78f, 0.80f, 0.84f, 0.90f }, 1.6f);
        DrawCircle(Ctx, Cx + 28.0f, HorizonY - 7.0f, 7.0f, { 0.06f, 0.07f, 0.09f, 1.0f }, { 0.78f, 0.80f, 0.84f, 0.90f }, 1.6f);
    }
    else
    {
        // Sculpted tall rear-view sports car resting on red horizon line (y=807)
        DrawBox(Ctx, Cx - 34.0f, HorizonY - 56.0f, 68.0f, 4.0f, 1.5f, { 0.14f, 0.16f, 0.19f, 0.96f });
        DrawBox(Ctx, Cx - 28.0f, HorizonY - 52.0f, 56.0f, 17.0f, 4.0f, { 0.22f, 0.24f, 0.28f, 0.96f });
        DrawBox(Ctx, Cx - 38.0f, HorizonY - 35.0f, 76.0f, 25.0f, 5.0f, { 0.56f, 0.58f, 0.62f, 0.95f });
        DrawBox(Ctx, Cx - 37.0f, HorizonY - 34.0f, 74.0f, 5.5f, 1.5f, { 1.0f, 0.22f, 0.26f, 0.98f });
        DrawBox(Ctx, Cx - 14.0f, HorizonY - 21.0f, 28.0f, 6.0f, 2.0f, { 0.10f, 0.11f, 0.13f, 0.95f });
        DrawBox(Ctx, Cx - 36.0f, HorizonY - 12.0f, 12.0f, 12.0f, 2.0f, { 0.07f, 0.08f, 0.10f, 1.0f });
        DrawBox(Ctx, Cx + 24.0f, HorizonY - 12.0f, 12.0f, 12.0f, 2.0f, { 0.07f, 0.08f, 0.10f, 1.0f });
    }
    (void)AngleDeg;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  SHELL CHROME
//------------------------------------------------------------------------------------------------------------------------

void EncodeBootScreen(const UiContext& Ctx, float Progress01)
{
    DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, { 0.051f, 0.051f, 0.055f, 1.0f });
    DrawText(Ctx, 960.0f, 499.0f, "FRONTIER", 64.0f, { 1.0f, 1.0f, 1.0f, 1.0f }, FontWeight::ExtraLight, TextAlign::Center, 0.50f);
    DrawBox(Ctx, 780.0f, 568.0f, 360.0f, 3.0f, 1.5f, { 1.0f, 1.0f, 1.0f, 0.10f });
    DrawBox(Ctx, 780.0f, 568.0f, 360.0f * std::clamp(Progress01, 0.0f, 1.0f), 3.0f, 1.5f, { 0.953f, 0.953f, 0.961f, 1.0f });
    DrawText(Ctx, 960.0f, 614.0f, (Progress01 >= 0.99f) ? "Ready" : "Starting Frontier OS · Graphite",
             18.0f, { 1.0f, 1.0f, 1.0f, 0.45f }, FontWeight::Light, TextAlign::Center, 0.06f);
}

void EncodeStatusBar(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading&, bool OnApp)
{
    if (OnApp)
    {
        const RgbaColor BarBg = Ctx.Palette.IsLight ? Ctx.Palette.BgTop : RgbaColor { 0.051f, 0.051f, 0.059f, 1.0f };
        DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 56.0f, 0.0f, BarBg);
    }
    const RgbaColor TextCol = OnApp ? Ctx.Palette.Text : RgbaColor { 1.0f, 1.0f, 1.0f, 1.0f };

    char TimeBuf[16];
    if (State.Settings.Clock24h)
    {
        std::snprintf(TimeBuf, sizeof(TimeBuf), "%02u:%02u", State.ClockHour, State.ClockMinute);
    }
    else
    {
        const uint32_t H12 = (State.ClockHour % 12u == 0u) ? 12u : (State.ClockHour % 12u);
        std::snprintf(TimeBuf, sizeof(TimeBuf), "%u:%02u %s", H12, State.ClockMinute, (State.ClockHour >= 12u) ? "PM" : "AM");
    }
    DrawText(Ctx, 36.0f, 28.0f, TimeBuf, 22.0f, TextCol, FontWeight::Medium);

    // Right status icons (ordered right-to-left from x = 1884)
    float Rx = 1884.0f;
    char BattBuf[16];
    std::snprintf(BattBuf, sizeof(BattBuf), "%d%%", static_cast<int>(std::lround(State.FuelChargePct)));
    const char* BattIcon = (State.PowertrainKind <= 2u) ? "fuel" : "battery";
    DrawGlyph(Ctx, BattIcon, Rx - 11.0f, 28.0f, (State.PowertrainKind <= 2u) ? 21.0f : 24.0f, TextCol);
    Rx -= 30.0f;
    DrawText(Ctx, Rx, 28.0f, BattBuf, 19.0f, TextCol, FontWeight::Medium, TextAlign::Right);
    Rx -= MeasureTextPx(Ctx, BattBuf, 19.0f, FontWeight::Medium) + 18.0f;

    DrawGlyph(Ctx, "signal", Rx - 11.0f, 28.0f, 20.0f, { TextCol.Red, TextCol.Green, TextCol.Blue, 0.85f });
    Rx -= 32.0f;

    DrawGlyph(Ctx, State.Settings.DndEnabled ? "bellOff" : "connectionOff", Rx - 11.0f, 28.0f, 20.0f,
              { TextCol.Red, TextCol.Green, TextCol.Blue, 0.72f });
    Rx -= 30.0f;

    const bool ShowVoicePill = OnApp && (State.Settings.SignedIn ||
                                       State.ForegroundApp == AppId::Online ||
                                       State.ForegroundApp == AppId::Messaging ||
                                       State.ForegroundApp == AppId::Energy ||
                                       State.ForegroundApp == AppId::Store ||
                                       (State.ForegroundApp == AppId::Settings &&
                                        (State.ActiveSettingsSection == SettingsSection::AccountProfile ||
                                         State.ActiveSettingsSection == SettingsSection::Display)));
    if (ShowVoicePill)
    {
        const std::string_view PillName = State.Settings.SignedIn
                                        ? std::string_view(State.Settings.AccountHandle)
                                        : (State.ForegroundApp == AppId::Energy)
                                              ? std::string_view("NightOwl")
                                              : (State.ForegroundApp == AppId::Store || State.ForegroundApp == AppId::Settings)
                                                    ? std::string_view("Vex_Kowalski")
                                                    : std::string_view("Jonas Weber");
        if (!PillName.empty())
        {
            const float Pw = std::clamp(MeasureTextPx(Ctx, PillName, 14.5f, FontWeight::Regular) + 84.0f, 156.0f, 200.0f);
            const float Px = 960.0f - 0.5f * Pw;
            DrawBox(Ctx, Px, 7.0f, Pw, 42.0f, 21.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
            DrawGlyph(Ctx, "mic", Px + 22.0f, 28.0f, 16.0f, Ctx.Palette.Ok);
            DrawBox(Ctx, Px + 38.0f, 18.0f, 1.0f, 20.0f, 0.0f, Ctx.Palette.Line2);
            DrawText(Ctx, Px + 48.0f, 28.0f, PillName, 14.5f, Ctx.Palette.Text, FontWeight::Regular);
        }
    }

    Ctx.AddHit(0.0f, 0.0f, 1920.0f, 56.0f, 1001u); // Toggle Shade
}

void EncodeNavBar(const UiContext& Ctx, const FrontierOsState& State, bool OnApp)
{
    constexpr float Ny = 992.0f;
    constexpr float Cy = 1036.0f;
    if (OnApp)
    {
        DrawBox(Ctx, 0.0f, Ny, 1920.0f, 88.0f, 0.0f, Ctx.Palette.BgBottom);
    }

    const bool LightBar = OnApp && Ctx.Palette.IsLight;
    const RgbaColor CapFill = LightBar ? RgbaColor { 0.0f, 0.0f, 0.0f, 0.06f } : RgbaColor { 1.0f, 1.0f, 1.0f, 0.08f };
    const RgbaColor CapEdge = LightBar ? RgbaColor { 0.0f, 0.0f, 0.0f, 0.06f } : RgbaColor { 1.0f, 1.0f, 1.0f, 0.08f };
    const RgbaColor HomeFill = LightBar ? RgbaColor { 0.071f, 0.071f, 0.078f, 1.0f } : RgbaColor { 0.953f, 0.953f, 0.961f, 1.0f };
    const RgbaColor HomeIcon = LightBar ? RgbaColor { 1.0f, 1.0f, 1.0f, 1.0f } : RgbaColor { 0.067f, 0.071f, 0.078f, 1.0f };
    const RgbaColor IconCol = OnApp ? Ctx.Palette.Text : RgbaColor { 1.0f, 1.0f, 1.0f, 1.0f };

    // Center floating capsule: apps (104) + recents (104) + home (150) + back (104) + gaps + 6px pad = 504x76
    constexpr float CapW = 504.0f, CapH = 76.0f;
    constexpr float CapX = 960.0f - 0.5f * CapW;
    constexpr float CapY = Cy - 0.5f * CapH;
    DrawBox(Ctx, CapX, CapY, CapW, CapH, 38.0f, CapFill, CapEdge, 1.0f);

    float Bx = CapX + 6.0f;
    if (State.ShellMode == ShellLayerMode::Drawer)
    {
        DrawBox(Ctx, Bx, Cy - 32.0f, 104.0f, 64.0f, 32.0f, { 0.5f, 0.5f, 0.5f, 0.24f });
    }
    DrawGlyph(Ctx, "apps", Bx + 52.0f, Cy, 34.0f, IconCol);
    Ctx.AddHit(Bx, Cy - 32.0f, 104.0f, 64.0f, 1002u); // Toggle Drawer
    Bx += 114.0f;

    if (State.ShellMode == ShellLayerMode::Overview)
    {
        DrawBox(Ctx, Bx, Cy - 32.0f, 104.0f, 64.0f, 32.0f, { 0.5f, 0.5f, 0.5f, 0.24f });
    }
    DrawGlyph(Ctx, "navRecents", Bx + 52.0f, Cy, 34.0f, IconCol);
    Ctx.AddHit(Bx, Cy - 32.0f, 104.0f, 64.0f, 1003u); // Toggle Overview
    Bx += 114.0f;

    DrawBox(Ctx, Bx, Cy - 32.0f, 150.0f, 64.0f, 32.0f, HomeFill);
    DrawGlyph(Ctx, "navHome", Bx + 75.0f, Cy, 34.0f, HomeIcon);
    Ctx.AddHit(Bx, Cy - 32.0f, 150.0f, 64.0f, 1004u); // Go Home
    Bx += 160.0f;

    DrawGlyph(Ctx, "navBack", Bx + 52.0f, Cy, 34.0f, IconCol);
    Ctx.AddHit(Bx, Cy - 32.0f, 104.0f, 64.0f, 1005u); // Back

    // Right controls: PTT + Volume capsule (-, speaker, value, +)
    constexpr float VolW = 218.0f, VolH = 68.0f;
    constexpr float VolX = 1892.0f - VolW;
    constexpr float PttX = VolX - 12.0f - 64.0f;

    DrawBox(Ctx, PttX, Cy - 32.0f, 64.0f, 64.0f, 32.0f, CapFill, CapEdge, 1.0f);
    DrawGlyph(Ctx, "mic", PttX + 32.0f, Cy, 28.0f, IconCol);
    Ctx.AddHit(PttX, Cy - 32.0f, 64.0f, 64.0f, 1006u); // PTT

    DrawBox(Ctx, VolX, Cy - 34.0f, VolW, VolH, 34.0f, CapFill, CapEdge, 1.0f);
    DrawGlyph(Ctx, "minus", VolX + 31.0f, Cy, 26.0f, IconCol);
    Ctx.AddHit(VolX, Cy - 34.0f, 58.0f, VolH, 1007u, -5); // Vol down

    const int VolPct = State.Settings.VolumeMuted ? 0 : static_cast<int>(std::lround(State.Settings.MasterVolume * 100.0f));
    DrawGlyph(Ctx, (VolPct == 0) ? "volumeOff" : "volume", VolX + 89.0f, Cy, 26.0f, IconCol);
    Ctx.AddHit(VolX + 58.0f, Cy - 34.0f, 58.0f, VolH, 1008u); // Mute toggle

    char VolBuf[8];
    std::snprintf(VolBuf, sizeof(VolBuf), "%d", VolPct);
    DrawText(Ctx, VolX + 138.0f, Cy, VolBuf, 20.0f, IconCol, FontWeight::Light, TextAlign::Center);

    DrawGlyph(Ctx, "plus", VolX + 187.0f, Cy, 26.0f, IconCol);
    Ctx.AddHit(VolX + 160.0f, Cy - 34.0f, 58.0f, VolH, 1007u, +5); // Vol up
}

void EncodeHomeScreen(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading&)
{
    if (State.Settings.HomeWall == HomeWallSource::Solid)
    {
        // FrontierOS default wallpaper 'graphite' (#141517) sits behind #home regardless of UI theme
        DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, { 0.078f, 0.082f, 0.090f, 1.0f });
    }
    else
    {
        const AtlasUvRect WallUv = (State.Settings.HomeWall == HomeWallSource::Vehicle)
            ? Ctx.Atlas.QueryLiveViewportUv()
            : (State.Settings.HomeWall == HomeWallSource::Scene
                ? Ctx.Atlas.QuerySceneThumbUv(State.Settings.HomeSceneIdx)
                : Ctx.Atlas.QueryWallpaperUv());
        DrawAtlasQuad(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, WallUv, 0.0f, { 1.0f, 1.0f, 1.0f, 1.0f });
        if (State.Settings.HomeWall == HomeWallSource::Image)
        {
            DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, { 0.0f, 0.0f, 0.0f, 0.22f });
        }
    }

    const RgbaColor ClockCol { 1.0f, 1.0f, 1.0f, 1.0f };
    const RgbaColor SubCol   { 1.0f, 1.0f, 1.0f, 0.92f };
    const RgbaColor MetaCol  { 1.0f, 1.0f, 1.0f, 0.60f };

    // Center clock block matching os.css .hc-time (220px, -0.04em, font-weight: 150)
    char TimeBuf[16];
    std::snprintf(TimeBuf, sizeof(TimeBuf), "%02u:%02u", State.ClockHour, State.ClockMinute);
    DrawText(Ctx, 964.0f, 403.0f, TimeBuf, 220.0f, ClockCol, FontWeight::ExtraLight, TextAlign::Center, -0.04f);
    DrawText(Ctx, 960.0f, 540.0f, State.DateShortText, 32.0f, SubCol, FontWeight::Light, TextAlign::Center);

    char TempBuf[24], ChargeBuf[48];
    if (State.Settings.FahrenheitUnits)
    {
        std::snprintf(TempBuf, sizeof(TempBuf), "%d°F", static_cast<int>(std::lround(State.OutsideTempC * 1.8f + 32.0f)));
    }
    else
    {
        std::snprintf(TempBuf, sizeof(TempBuf), "%d°C", static_cast<int>(std::lround(State.OutsideTempC)));
    }
    if (State.Settings.MilesUnits)
    {
        std::snprintf(ChargeBuf, sizeof(ChargeBuf), "%d%% · %d mi", static_cast<int>(std::lround(State.FuelChargePct)), static_cast<int>(std::lround(State.RangeKm * 0.621371f)));
    }
    else
    {
        std::snprintf(ChargeBuf, sizeof(ChargeBuf), "%d%% · %d km", static_cast<int>(std::lround(State.FuelChargePct)), static_cast<int>(std::lround(State.RangeKm)));
    }

    const float MetaY = 584.0f;
    const float W1 = 28.0f + MeasureTextPx(Ctx, TempBuf, 22.0f, FontWeight::Light);
    const float W2 = 30.0f + MeasureTextPx(Ctx, ChargeBuf, 22.0f, FontWeight::Light);
    const float TotalMeta = W1 + 32.0f + W2;
    const float Mx0 = 960.0f - 0.5f * TotalMeta;
    DrawGlyph(Ctx, "sun", Mx0 + 10.0f, MetaY, 20.0f, MetaCol);
    DrawText(Ctx, Mx0 + 28.0f, MetaY, TempBuf, 22.0f, MetaCol, FontWeight::Light);
    const float Mx1 = Mx0 + W1 + 32.0f;
    DrawGlyph(Ctx, (State.PowertrainKind <= 2u) ? "fuel" : "battery", Mx1 + 11.0f, MetaY, 20.0f, MetaCol);
    DrawText(Ctx, Mx1 + 30.0f, MetaY, ChargeBuf, 22.0f, MetaCol, FontWeight::Light);
}

void EncodeLockScreen(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading&)
{
    if (State.Settings.LockWall == HomeWallSource::Solid)
    {
        DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, { 0.051f, 0.055f, 0.059f, 1.0f });
    }
    else
    {
        DrawAtlasQuad(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, Ctx.Atlas.QueryWallpaperUv(), 0.0f, { 1.0f, 1.0f, 1.0f, 1.0f });
        DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, { 0.0f, 0.0f, 0.0f, 0.35f });
    }

    char TimeBuf[16];
    std::snprintf(TimeBuf, sizeof(TimeBuf), "%02u:%02u", State.ClockHour, State.ClockMinute);
    DrawText(Ctx, 964.0f, 453.5f, TimeBuf, 240.0f, { 1.0f, 1.0f, 1.0f, 1.0f }, FontWeight::ExtraLight, TextAlign::Center, -0.04f);
    DrawText(Ctx, 960.0f, 599.5f, State.DateLongText, 32.0f, { 1.0f, 1.0f, 1.0f, 0.85f }, FontWeight::Light, TextAlign::Center);

    // 4 clean inline vehicle pills matching ref_lock.png: bolt 82%, route 376 km, sun 24°C, drivetrain AWD
    char P0[16], P1[24], P2[16];
    std::snprintf(P0, sizeof(P0), "%d%%", static_cast<int>(std::lround(State.FuelChargePct)));
    std::snprintf(P1, sizeof(P1), "%d km", static_cast<int>(std::lround(State.RangeKm)));
    std::snprintf(P2, sizeof(P2), "%d°C", static_cast<int>(std::lround(State.OutsideTempC)));
    const char* P3 = (State.Tune.DrivetrainLayout == 0u) ? "AWD" : ((State.Tune.DrivetrainLayout == 1u) ? "RWD" : "FWD");

    const RgbaColor LockMeta { 1.0f, 1.0f, 1.0f, 0.85f };
    const char* Icons[4] = { "bolt", "route", "sun", "drivetrain" };
    const char* Texts[4] = { P0, P1, P2, P3 };
    float Widths[4] {};
    float TotalW = 0.0f;
    for (uint32_t I = 0u; I < 4u; ++I)
    {
        Widths[I] = 30.0f + MeasureTextPx(Ctx, Texts[I], 22.0f, FontWeight::Light);
        TotalW += Widths[I] + ((I < 3u) ? 40.0f : 0.0f);
    }
    float Px = 960.0f - 0.5f * TotalW;
    for (uint32_t I = 0u; I < 4u; ++I)
    {
        DrawGlyph(Ctx, Icons[I], Px + 10.0f, 689.5f, 20.0f, { 1.0f, 1.0f, 1.0f, 0.70f });
        DrawText(Ctx, Px + 30.0f, 689.5f, Texts[I], 22.0f, LockMeta, FontWeight::Light);
        Px += Widths[I] + 40.0f;
    }

    DrawGlyph(Ctx, "collapse", 960.0f, 928.0f, 22.0f, { 1.0f, 1.0f, 1.0f, 0.8f });
    DrawText(Ctx, 960.0f, 984.0f, "Swipe up or tap to unlock", 22.0f, { 1.0f, 1.0f, 1.0f, 0.8f }, FontWeight::Light, TextAlign::Center);
    Ctx.AddHit(0.0f, 0.0f, 1920.0f, 1080.0f, 1009u); // Unlock
}

void EncodeAppDrawer(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    DrawBox(Ctx, 920.0f, 70.0f, 80.0f, 5.0f, 2.5f, Ctx.Palette.Line2);

    // Header: Apps title + Search apps pill + close button
    DrawText(Ctx, 140.0f, 134.0f, "Apps", 44.0f, Ctx.Palette.Text, FontWeight::Light);
    DrawBox(Ctx, 1232.0f, 102.0f, 460.0f, 64.0f, 32.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
    DrawGlyph(Ctx, "search", 1268.0f, 134.0f, 24.0f, Ctx.Palette.Text3);
    DrawText(Ctx, 1296.0f, 134.0f, State.DrawerSearch.empty() ? "Search apps" : State.DrawerSearch, 20.0f,
             State.DrawerSearch.empty() ? Ctx.Palette.Text3 : Ctx.Palette.Text, FontWeight::Light);
    DrawIconButton(Ctx, 1748.0f, 134.0f, 64.0f, "close", false, false, 1004u);

    // 7-column x 2-row default app launcher matching ref_drawer.png (14 built-in apps)
    static constexpr AppId kDrawerOrder[] = {
        AppId::Configurator, AppId::Paint, AppId::Lighting, AppId::Telemetry, AppId::Radio, AppId::Gallery, AppId::Store,
        AppId::Settings, AppId::Cockpit, AppId::Messaging, AppId::Exchange, AppId::Energy, AppId::Online, AppId::Finance,
    };
    constexpr float GridLeft = 140.0f;
    constexpr float GridWidth = 1920.0f - 280.0f;
    constexpr float ColGap = 24.0f;
    constexpr float ColW = (GridWidth - 6.0f * ColGap) / 7.0f;
    constexpr float GridTop = 229.0f;
    constexpr float RowH = 246.0f;

    uint32_t Shown = 0u;
    for (AppId Id : kDrawerOrder)
    {
        const AppCatalogMeta& Meta = QueryAppMeta(Id);
        const uint32_t Col = Shown % 7u;
        const uint32_t Row = Shown / 7u;
        const float CellX = GridLeft + static_cast<float>(Col) * (ColW + ColGap);
        const float CellY = GridTop + static_cast<float>(Row) * RowH;
        const float IcoX = CellX + 0.5f * (ColW - 132.0f);
        const float IcoY = CellY + 12.0f;

        DrawAppIcon(Ctx, Id, IcoX, IcoY, 132.0f, State.Settings.IconShape);
        if (Meta.HasUpdate)
        {
            DrawCircle(Ctx, IcoX + 126.0f, IcoY + 8.0f, 11.0f, Ctx.Palette.Bad, Ctx.Palette.AppBg, 3.0f);
        }
        DrawText(Ctx, CellX + 0.5f * ColW, IcoY + 158.0f, Meta.Name, 21.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
        Ctx.AddHit(CellX, CellY, ColW, 200.0f, 1100u + static_cast<uint32_t>(Id));
        ++Shown;
    }
}

void EncodeShadeControlCenter(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading&)
{
    DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, Ctx.Palette.AppBg);

    // Header: 112px ExtraLight clock + date + 24°C outside + Settings pill
    char TimeBuf[16];
    std::snprintf(TimeBuf, sizeof(TimeBuf), "%02u:%02u", State.ClockHour, State.ClockMinute);
    DrawText(Ctx, 64.0f, 88.0f, TimeBuf, 112.0f, Ctx.Palette.Text, FontWeight::ExtraLight, TextAlign::Left, -0.02f);

    const float TimeW = MeasureTextPx(Ctx, TimeBuf, 112.0f, FontWeight::ExtraLight, -0.02f);
    DrawText(Ctx, 64.0f + TimeW + 30.0f, 88.0f, State.DateLongText, 24.0f, Ctx.Palette.Text, FontWeight::Light);
    char OutBuf[32];
    std::snprintf(OutBuf, sizeof(OutBuf), "%d°C outside", static_cast<int>(std::lround(State.OutsideTempC)));
    DrawText(Ctx, 64.0f + TimeW + 30.0f, 118.0f, OutBuf, 18.0f, Ctx.Palette.Text3, FontWeight::Light);

    DrawButton(Ctx, 1756.0f, 70.0f, 144.0f, 56.0f, "Settings", ButtonVariant::Tonal, "settings", false, 1100u + static_cast<uint32_t>(AppId::Settings));

    // Left column (x = 64..1104): 3 rows x 4 columns = 12 Quick Settings tiles matching ref_shade.png
    constexpr float Lx = 64.0f, Lw = 1040.0f;
    struct TileSpec { const char* Label; const char* Sub; const char* Glyph; bool On; uint32_t Cmd; };
    const TileSpec Tiles[12] = {
        { "Connection",   State.Settings.SignedIn ? State.Settings.AccountHandle.c_str() : "Sign in", "connection", State.Settings.OnlineServices && State.Settings.SignedIn, 3120u },
        { "Cloud save",   State.Settings.CloudSave ? "On" : "Off",              "cloud",       State.Settings.CloudSave,      3122u },
        { "Do not disturb", State.Settings.DndEnabled ? "On" : "Off",           "bellOff",     State.Settings.DndEnabled,     1203u },
        { "Comms mute",   State.Settings.SelfMicMuted ? "Muted" : "Off",        "micOff",      State.Settings.SelfMicMuted,   1207u },
        { "Night light",  State.Settings.NightLight ? "On" : "Off",             "moon",        State.Settings.NightLight,     1204u },
        { "Location",     State.Settings.LocationEnabled ? "On" : "Off",        "navArrow",    State.Settings.LocationEnabled,1205u },
        { "Eco mode",     State.Settings.EcoMode ? "On" : "Off",                "leaf",        State.Settings.EcoMode,        1206u },
        { "Day theme",    (State.Settings.Theme == ThemeId::Day) ? "On" : "Off","sun",         State.Settings.Theme == ThemeId::Day, 1209u },
        { "Car wallpaper",(State.Settings.HomeWall == HomeWallSource::Vehicle) ? "On" : "Off", "car", State.Settings.HomeWall == HomeWallSource::Vehicle, 1212u },
        { "System sounds",State.Settings.UiSounds ? "On" : "Off",               "volume",      State.Settings.UiSounds,       1213u },
        { "Banners",      State.Settings.HeadsUpEnabled ? "On" : "Off",         "bell",        State.Settings.HeadsUpEnabled, 1214u },
        { "Lock screen",  "On",                                                 "lock",        true,                          1010u },
    };

    constexpr float TileGap = 14.0f;
    constexpr float TileW = (Lw - 3.0f * TileGap) / 4.0f;
    constexpr float TileH = 112.0f;
    for (uint32_t I = 0u; I < 12u; ++I)
    {
        const float Tx = Lx + static_cast<float>(I % 4u) * (TileW + TileGap);
        const float Ty = 176.0f + static_cast<float>(I / 4u) * (TileH + TileGap);
        const bool On = Tiles[I].On;
        DrawBox(Ctx, Tx, Ty, TileW, TileH, 26.0f, On ? Ctx.Palette.Cta : Ctx.Palette.Glass, Ctx.Palette.Edge, On ? 0.0f : 1.0f);
        DrawCircle(Ctx, Tx + 38.0f, Ty + 36.0f, 20.0f, On ? RgbaColor { 0, 0, 0, 0.08f } : Ctx.Palette.Surface2);
        DrawGlyph(Ctx, Tiles[I].Glyph, Tx + 38.0f, Ty + 36.0f, 20.0f, On ? Ctx.Palette.OnCta : Ctx.Palette.Text);
        DrawText(Ctx, Tx + 20.0f, Ty + 76.0f, Tiles[I].Label, 18.0f, On ? Ctx.Palette.OnCta : Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Tx + 20.0f, Ty + 96.0f, Tiles[I].Sub, 14.0f, On ? RgbaColor { Ctx.Palette.OnCta.Red, Ctx.Palette.OnCta.Green, Ctx.Palette.OnCta.Blue, 0.65f } : Ctx.Palette.Text3, FontWeight::Light);
        Ctx.AddHit(Tx, Ty, TileW, TileH, Tiles[I].Cmd);
    }

    // Brightness + Volume cards
    constexpr float SlY = 554.0f, SlW = (Lw - 14.0f) * 0.5f, SlH = 108.0f;
    DrawBox(Ctx, Lx, SlY, SlW, SlH, 26.0f, Ctx.Palette.Glass, Ctx.Palette.Edge, 1.0f);
    DrawGlyph(Ctx, "sun", Lx + 30.0f, SlY + 28.0f, 18.0f, Ctx.Palette.Text2);
    DrawText(Ctx, Lx + 48.0f, SlY + 28.0f, "Brightness", 17.0f, Ctx.Palette.Text2, FontWeight::Light);
    DrawSlider(Ctx, Lx + 20.0f, SlY + 48.0f, SlW - 40.0f, {}, {}, {}, State.Settings.Brightness, true, 1210u);

    const float SlX2 = Lx + SlW + 14.0f;
    DrawBox(Ctx, SlX2, SlY, SlW, SlH, 26.0f, Ctx.Palette.Glass, Ctx.Palette.Edge, 1.0f);
    DrawGlyph(Ctx, "volume", SlX2 + 30.0f, SlY + 28.0f, 18.0f, Ctx.Palette.Text2);
    DrawText(Ctx, SlX2 + 48.0f, SlY + 28.0f, "Volume", 17.0f, Ctx.Palette.Text2, FontWeight::Light);
    DrawSlider(Ctx, SlX2 + 20.0f, SlY + 48.0f, SlW - 40.0f, {}, {}, {}, State.Settings.MasterVolume, true, 1211u);

    // Settings quick shortcuts box (8 circular shortcuts)
    constexpr float SetY = 678.0f, SetH = 152.0f;
    DrawBox(Ctx, Lx, SetY, Lw, SetH, 26.0f, Ctx.Palette.Glass, Ctx.Palette.Edge, 1.0f);
    DrawGlyph(Ctx, "settings", Lx + 28.0f, SetY + 30.0f, 20.0f, Ctx.Palette.Text2);
    DrawText(Ctx, Lx + 46.0f, SetY + 30.0f, "Settings", 18.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, Lx + Lw - 26.0f, SetY + 30.0f, "All settings ›", 16.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Right);

    static constexpr const char* kQuickSetLabels[8] = { "Connection", "Account", "Display", "Wallpaper", "Sound", "Alerts", "Units", "System" };
    static constexpr const char* kQuickSetGlyphs[8] = { "connection", "user", "sun", "palette", "volume", "bell", "globe", "info" };
    const float QColW = (Lw - 36.0f) / 8.0f;
    for (uint32_t I = 0u; I < 8u; ++I)
    {
        const float Qcx = Lx + 18.0f + (static_cast<float>(I) + 0.5f) * QColW;
        DrawCircle(Ctx, Qcx, SetY + 84.0f, 28.0f, Ctx.Palette.Surface2);
        DrawGlyph(Ctx, kQuickSetGlyphs[I], Qcx, SetY + 84.0f, 22.0f, Ctx.Palette.Text);
        DrawText(Ctx, Qcx, SetY + 128.0f, kQuickSetLabels[I], 15.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
        Ctx.AddHit(Qcx - 44.0f, SetY + 50.0f, 88.0f, 90.0f, 1220u + I);
    }

    // Vehicle summary strip (4 cards)
    constexpr float VehY = 846.0f, VehH = 120.0f;
    constexpr float VehW = (Lw - 3.0f * 14.0f) / 4.0f;
    char Val0[16], Val1[16], Val2[16];
    std::snprintf(Val0, sizeof(Val0), "%d", static_cast<int>(std::lround(State.FuelChargePct)));
    std::snprintf(Val1, sizeof(Val1), "%d", static_cast<int>(std::lround(State.RangeKm)));
    std::snprintf(Val2, sizeof(Val2), "%.1f", (State.Tune.PressFrontKpa * 0.145038f));
    const char* VTitles[4] = { "Battery", "Range", "Cabin", "Tyres" };
    const char* VVals[4]   = { Val0, Val1, "22", Val2 };
    const char* VUnits[4]  = { "%", "km", "°C", "psi" };
    for (uint32_t I = 0u; I < 4u; ++I)
    {
        const float Vx = Lx + static_cast<float>(I) * (VehW + 14.0f);
        DrawBox(Ctx, Vx, VehY, VehW, VehH, 26.0f, Ctx.Palette.Glass, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, Vx + 20.0f, VehY + 26.0f, VTitles[I], 16.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawBigNum(Ctx, Vx + 20.0f, VehY + 72.0f, VVals[I], {}, VUnits[I], 44.0f);
    }

    // Right column: Notifications (x = 1144..1856)
    constexpr float Rx = 1144.0f, Rw = 712.0f;
    DrawText(Ctx, Rx + 4.0f, 186.0f, "Notifications", 17.0f, Ctx.Palette.Text2, FontWeight::Regular);
    DrawButton(Ctx, Rx + Rw - 118.0f, 164.0f, 118.0f, 44.0f, "Clear all", ButtonVariant::Text, {}, true, 1230u);

    if (State.Notifications.empty())
    {
        DrawBox(Ctx, Rx, 224.0f, Rw, 160.0f, 24.0f, { 0, 0, 0, 0 }, Ctx.Palette.Line2, 1.0f);
        DrawText(Ctx, Rx + 0.5f * Rw, 304.0f, "No notifications", 19.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    }
    else
    {
        for (uint32_t I = 0u; I < State.Notifications.size() && I < 5u; ++I)
        {
            const NotificationItem& N = State.Notifications[I];
            const float Ny = 224.0f + static_cast<float>(I) * 124.0f;
            DrawBox(Ctx, Rx, Ny, Rw, 112.0f, 24.0f, Ctx.Palette.Glass, Ctx.Palette.Edge, 1.0f);
            DrawAppIcon(Ctx, N.App, Rx + 22.0f, Ny + 28.0f, 56.0f, State.Settings.IconShape);
            char Meta[64];
            std::snprintf(Meta, sizeof(Meta), "%s · %s", N.AppName.c_str(), N.TimeLabel.c_str());
            DrawText(Ctx, Rx + 96.0f, Ny + 26.0f, Meta, 15.0f, Ctx.Palette.Text3, FontWeight::Light);
            DrawText(Ctx, Rx + 96.0f, Ny + 52.0f, N.Title, 20.0f, Ctx.Palette.Text, FontWeight::Medium);
            DrawText(Ctx, Rx + 96.0f, Ny + 80.0f, N.Text, 16.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawIconButton(Ctx, Rx + Rw - 40.0f, Ny + 56.0f, 44.0f, "close", false, false, 1240u + I);
        }
    }

    // Bottom grip handle
    DrawBox(Ctx, 900.0f, 1036.0f, 120.0f, 6.0f, 3.0f, { Ctx.Palette.Text3.Red, Ctx.Palette.Text3.Green, Ctx.Palette.Text3.Blue, 0.5f });
    Ctx.AddHit(800.0f, 1010.0f, 320.0f, 70.0f, 1005u);
}

void EncodeRecentsOverview(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, { 0.078f, 0.082f, 0.090f, 1.0f });

    if (State.RecentApps.empty())
    {
        DrawText(Ctx, 964.0f, 403.0f, "14:32", 220.0f, { 1.0f, 1.0f, 1.0f, 0.06f }, FontWeight::ExtraLight, TextAlign::Center, -0.04f);
        DrawText(Ctx, 960.0f, 540.0f, State.DateShortText, 32.0f, { 1.0f, 1.0f, 1.0f, 0.04f }, FontWeight::Light, TextAlign::Center);
        DrawBox(Ctx, 938.0f, 480.0f, 44.0f, 44.0f, 11.0f, { 0.0f, 0.0f, 0.0f, 0.0f }, Ctx.Palette.Text2, 2.5f);
        DrawText(Ctx, 960.0f, 558.0f, "No recent apps", 25.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
    }
    else
    {
        DrawButton(Ctx, 892.0f, 28.0f, 136.0f, 46.0f, "Clear all", ButtonVariant::Tonal, {}, false, 1270u);
        const uint32_t Count = std::min<uint32_t>(3u, static_cast<uint32_t>(State.RecentApps.size()));
        constexpr float CardW = 883.2f, CardH = 440.0f, Gap = 60.0f;
        const float CardY = 294.0f;
        constexpr float ScaleX = CardW / 1920.0f;
        constexpr float ScaleY = CardH / 936.0f;
        const float OriginY = CardY - 56.0f * ScaleY;

        for (uint32_t I = 0u; I < Count; ++I)
        {
            const AppId Id = State.RecentApps[I];
            const AppCatalogMeta& Meta = QueryAppMeta(Id);
            const uint32_t RevIdx = (Count - 1u) - I;
            const float CenterX = 960.0f - static_cast<float>(RevIdx) * (CardW + Gap);
            const float Cx = CenterX - 0.5f * CardW;

            DrawAppIcon(Ctx, Id, Cx + 8.0f, CardY - 54.0f, 38.0f, State.Settings.IconShape);
            DrawText(Ctx, Cx + 58.0f, CardY - 35.0f, Meta.Name, 22.0f, { 1, 1, 1, 1 }, FontWeight::Light);
            DrawIconButton(Ctx, Cx + CardW - 22.0f, CardY - 35.0f, 44.0f, "close", false, false, 1260u + I);

            DrawBox(Ctx, Cx, CardY, CardW, CardH, 24.0f, Ctx.Palette.AppBg, Ctx.Palette.Line2, 1.5f);
            if (Id == AppId::Gallery || Id == AppId::Settings)
            {
                const uint32_t StartIdx = Ctx.Buffer.QueryInstanceCount();
                if (Id == AppId::Gallery)
                {
                    EncodeAppGallery(Ctx, State);
                }
                else
                {
                    EncodeAppSettings(Ctx, State);
                }
                auto& Entries = Ctx.Buffer.MutableEntries();
                const float ClipMinX = Ctx.Px(Cx + 2.0f);
                const float ClipMinY = Ctx.Px(CardY + 2.0f);
                const float ClipMaxX = Ctx.Px(Cx + CardW - 2.0f);
                const float ClipMaxY = Ctx.Px(CardY + CardH - 2.0f);
                for (std::size_t K = StartIdx; K < Entries.size(); ++K)
                {
                    auto& E = Entries[K];
                    E.BoundsCenterHalf[0] = Ctx.Px(Cx) + E.BoundsCenterHalf[0] * ScaleX;
                    E.BoundsCenterHalf[1] = Ctx.Px(OriginY) + E.BoundsCenterHalf[1] * ScaleY;
                    E.BoundsCenterHalf[2] = std::max(0.5f, E.BoundsCenterHalf[2] * ScaleX);
                    E.BoundsCenterHalf[3] = std::max(0.5f, E.BoundsCenterHalf[3] * ScaleY);
                    const uint32_t Cat = static_cast<uint32_t>(std::lround(E.ShapeParameters0[0]));
                    if (Cat == 0u || Cat == 10u)
                    {
                        E.ShapeParameters0[2] *= ScaleX;
                        if (Cat == 0u && E.ShapeParameters0[3] > 0.0f) E.ShapeParameters0[3] *= ScaleX;
                    }
                    else if (Cat == 1u)
                    {
                        E.ShapeParameters0[2] *= ScaleX;
                        E.ShapeParameters0[3] *= ScaleX;
                    }
                    else if (Cat == 5u)
                    {
                        E.ShapeParameters0[1] *= ScaleX;
                        E.ShapeParameters0[2] *= ScaleY;
                        E.ShapeParameters0[3] *= ScaleX;
                        E.ShapeParameters1[0] *= ScaleX;
                        E.ShapeParameters1[1] *= ScaleY;
                        E.ShapeParameters1[2] *= ScaleX;
                        E.ShapeParameters1[3] *= ScaleY;
                    }
                    E.ClipScissorRect[0] = std::max(ClipMinX, Ctx.Px(Cx) + E.ClipScissorRect[0] * ScaleX);
                    E.ClipScissorRect[1] = std::max(ClipMinY, Ctx.Px(OriginY) + E.ClipScissorRect[1] * ScaleY);
                    E.ClipScissorRect[2] = std::min(ClipMaxX, Ctx.Px(Cx) + E.ClipScissorRect[2] * ScaleX);
                    E.ClipScissorRect[3] = std::min(ClipMaxY, Ctx.Px(OriginY) + E.ClipScissorRect[3] * ScaleY);
                }
                DrawBox(Ctx, Cx, CardY, CardW, CardH, 24.0f, { 0.0f, 0.0f, 0.0f, 0.0f }, Ctx.Palette.Edge, 1.0f);
            }
            else
            {
                DrawAppIcon(Ctx, Id, Cx + 0.5f * CardW - 64.0f, CardY + 0.5f * CardH - 64.0f, 128.0f, State.Settings.IconShape);
            }
            Ctx.AddHit(Cx, CardY, CardW, CardH, 1100u + static_cast<uint32_t>(Id));
        }
    }
}

void EncodeScreensaverHud(const UiContext& Ctx, const FrontierOsState& State)
{
    static constexpr const char* kSceneNames[8] = {
        "Filament", "Abyss", "Bloom", "Silk", "Rose", "Tulips", "Lilies", "Cherry blossom"
    };
    static constexpr const char* kSceneDescs[8] = {
        "Nested strands flowing through a warped field",
        "A deep-blue liquid front creeping outward",
        "A particle flower that opens, sways and pulses from its core",
        "An iridescent ribbon of particles",
        "Roses grown from flowing particles",
        "A row of tulips that breathe open",
        "Stargazer lilies opening petal by petal",
        "A blossoming branch shedding petals on the wind"
    };
    const uint32_t Idx = std::min<uint32_t>(State.Settings.ScreensaverScene, 7u);

    // Top-left brand (.brand: left 45.4px, top 38.9px, C-arc 28px + FRONTIER 17.3px SemiBold 0.32em)
    DrawArc(Ctx, 58.5f, 52.5f, 8.6f, 42.0f, 318.0f, 3.0f, { 1, 1, 1, 0.80f });
    DrawCircle(Ctx, 65.8f, 52.5f, 2.2f, { 1, 1, 1, 0.80f });
    DrawText(Ctx, 88.0f, 52.5f, "FRONTIER", 17.3f, { 1, 1, 1, 0.80f }, FontWeight::SemiBold, TextAlign::Left, 0.34f);

    if (State.ScreensaverPaused)
    {
        DrawBox(Ctx, 904.0f, 42.5f, 112.0f, 34.0f, 17.0f, { 1, 1, 1, 0.12f });
        DrawText(Ctx, 960.0f, 59.5f, "PAUSED", 13.5f, { 1, 1, 1, 1.0f }, FontWeight::Medium, TextAlign::Center, 0.28f);
    }

    // Top-right hints (.keys: right 45.4px, top 38.9px) with keycap pills
    static constexpr struct { float X; float W; const char* Key; const char* Tail; } kHints[6] = {
        { 1341.0f, 24.0f, "1",     nullptr },
        { 1381.0f, 24.0f, "8",     "scene ·" },
        { 1473.0f, 54.0f, "Space", "pause ·" },
        { 1599.0f, 24.0f, "C",     "clock ·" },
        { 1685.0f, 24.0f, "H",     "hide ·" },
        { 1767.0f, 24.0f, "F",     "fullscreen" },
    };
    DrawText(Ctx, 1373.0f, 51.0f, "–", 14.0f, { 1, 1, 1, 0.55f }, FontWeight::Regular, TextAlign::Center);
    for (const auto& Kh : kHints)
    {
        DrawBox(Ctx, Kh.X, 39.0f, Kh.W, 24.0f, 6.5f, { 1, 1, 1, 0.08f });
        DrawText(Ctx, Kh.X + Kh.W * 0.5f, 51.0f, Kh.Key, 12.4f, { 1, 1, 1, 0.58f }, FontWeight::SemiBold, TextAlign::Center);
        if (Kh.Tail != nullptr)
        {
            DrawText(Ctx, Kh.X + Kh.W + 7.0f, 51.0f, Kh.Tail, 14.4f, { 1, 1, 1, 0.55f }, FontWeight::Regular, TextAlign::Left, 0.04f);
        }
    }

    // Bottom-left scene label + description (.title: left 45.4px, bottom 43.2px -> y_bot = 1036.8)
    char ScBuf[32];
    std::snprintf(ScBuf, sizeof(ScBuf), "SCREENSAVER %u / 8", Idx + 1u);
    DrawText(Ctx, 45.4f, 915.0f, ScBuf, 15.1f, { 1, 1, 1, 0.60f }, FontWeight::SemiBold, TextAlign::Left, 0.30f);
    DrawText(Ctx, (Idx == 7u) ? 44.4f : 45.4f, 970.0f, kSceneNames[Idx], 69.1f, { 1, 1, 1, 1.0f }, (Idx == 5u) ? FontWeight::Light : FontWeight::ExtraLight, TextAlign::Left, (Idx == 5u) ? -0.045f : ((Idx == 7u) ? -0.023f : -0.02f));
    DrawText(Ctx, 47.4f, 1026.0f, kSceneDescs[Idx], 18.4f, { 1, 1, 1, 0.65f }, FontWeight::Regular);

    // Bottom-center 8-segment indicator (.dots: bottom 49.7px -> y=1025)
    for (uint32_t I = 0u; I < 8u; ++I)
    {
        DrawBox(Ctx, 731.5f + static_cast<float>(I) * 58.3f, 1025.0f, 47.5f, 5.4f, 2.7f,
                (I == Idx) ? RgbaColor { 1, 1, 1, 0.95f } : RgbaColor { 1, 1, 1, 0.22f });
    }

    // Bottom-right clock (.clock: right 45.4px, bottom 36.7px -> y_bot = 1043.3)
    if (State.Settings.ScreensaverClock)
    {
        char TimeBuf[16];
        std::snprintf(TimeBuf, sizeof(TimeBuf), "%02u:%02u", State.ClockHour, State.ClockMinute);
        DrawText(Ctx, 1877.6f, 962.0f, TimeBuf, 118.8f, { 1, 1, 1, 1.0f }, FontWeight::ExtraLight, TextAlign::Right, -0.03f);
        DrawText(Ctx, 1874.6f, 1029.0f, "Wednesday, November 25", 21.6f, { 1, 1, 1, 0.70f }, FontWeight::Regular, TextAlign::Right, 0.02f);
    }
    Ctx.AddHit(0.0f, 0.0f, 1920.0f, 1080.0f, 1005u);
}

void EncodeOverlays(const UiContext& Ctx, const FrontierOsState& State)
{
    if (State.ActiveOverlay == OverlayKind::Dialog)
    {
        DrawBox(Ctx, 0.0f, 0.0f, 1920.0f, 1080.0f, 0.0f, Ctx.Palette.Scrim);
        DrawBox(Ctx, 650.0f, 370.0f, 620.0f, 320.0f, 36.0f, Ctx.Palette.Solid, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, 960.0f, 444.0f, State.DialogTitle.empty() ? "Confirm action" : State.DialogTitle,
                 28.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
        DrawText(Ctx, 960.0f, 496.0f, State.DialogBody.empty() ? "Apply changes to Frontier OS configuration?" : State.DialogBody,
                 19.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
        DrawButton(Ctx, 950.0f, 600.0f, 130.0f, 56.0f, "Cancel", ButtonVariant::Text, {}, false, 1280u);
        DrawButton(Ctx, 1094.0f, 600.0f, 140.0f, 56.0f, "Confirm", ButtonVariant::Filled, {}, false, 1281u);
    }
    else if (State.ActiveOverlay == OverlayKind::HeadsUp)
    {
        const bool IsWelcome = (State.ToastText == "Welcome to Frontier OS");
        const bool IsMarket  = (State.ToastText == "2 app updates available");
        const AppId IconApp  = IsMarket ? AppId::Store : AppId::Settings;
        const char* MetaStr  = IsMarket ? "Marketplace · now" : "Settings · now";
        const std::string_view TitleStr = State.ToastText.empty() ? std::string_view("Track telemetry synced") : std::string_view(State.ToastText);
        const char* SubStr   = IsWelcome ? "Swipe up for all apps · pull down for quick settings · long-press icons to rearrange"
                             : IsMarket  ? "Team Radio and Telemetry"
                                         : "Cloud save updated · 3.7.2 Graphite";
        DrawBox(Ctx, 580.0f, 14.0f, 760.0f, 98.0f, 32.0f, Ctx.Palette.Glass2, Ctx.Palette.Edge, 1.0f);
        DrawAppIcon(Ctx, IconApp, 604.0f, 35.0f, 56.0f, State.Settings.IconShape);
        DrawText(Ctx, 678.0f, 38.0f, MetaStr, 15.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawText(Ctx, 678.0f, 62.0f, TitleStr, 21.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, 678.0f, 88.0f, SubStr, IsWelcome ? 15.5f : 17.0f, Ctx.Palette.Text2, FontWeight::Light);
    }
    else if (State.ActiveOverlay == OverlayKind::VolumeHud)
    {
        DrawBox(Ctx, 1794.0f, 350.0f, 92.0f, 380.0f, 30.0f, Ctx.Palette.Glass2, Ctx.Palette.Edge, 1.0f);
        DrawBox(Ctx, 1811.0f, 378.0f, 58.0f, 260.0f, 20.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
        const float FillFrac = State.Settings.VolumeMuted ? 0.0f : std::clamp(State.Settings.MasterVolume, 0.0f, 1.0f);
        const float FillH = 16.0f + 234.0f * FillFrac;
        DrawBox(Ctx, 1816.0f, 378.0f + 255.0f - FillH, 48.0f, FillH, 16.0f, Ctx.Palette.Raised);
        DrawGlyph(Ctx, (FillFrac <= 0.01f) ? "volumeOff" : "volume", 1840.0f, 668.0f, 26.0f, Ctx.Palette.Text);
        char Buf[8];
        std::snprintf(Buf, sizeof(Buf), "%d", static_cast<int>(std::lround(FillFrac * 100.0f)));
        DrawText(Ctx, 1840.0f, 704.0f, Buf, 19.0f, Ctx.Palette.Text, FontWeight::Light, TextAlign::Center);
    }
}

void EncodeAppBar(
    const UiContext& Ctx,
    std::string_view Title,
    std::string_view Subtitle,
    bool ShowBack,
    uint32_t BackHitCmd,
    float TitleTracking)
{
    float Tx = 36.0f;
    if (ShowBack)
    {
        DrawBox(Ctx, 22.0f, 78.0f, 64.0f, 64.0f, 22.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
        DrawGlyph(Ctx, "back", 54.0f, 110.0f, 24.0f, Ctx.Palette.Text);
        Ctx.AddHit(22.0f, 78.0f, 64.0f, 64.0f, BackHitCmd ? BackHitCmd : 1005u);
        Tx = 111.0f;
    }
    if (!Subtitle.empty())
    {
        DrawText(Ctx, Tx, 100.0f, Title, 36.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Left, TitleTracking);
        DrawText(Ctx, Tx, 128.0f, Subtitle, 17.0f, Ctx.Palette.Text3, FontWeight::Light);
    }
    else
    {
        const float Track = (TitleTracking == 0.0f) ? -0.008f : TitleTracking;
        DrawText(Ctx, Tx, 112.0f, Title, 36.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Left, Track);
    }
}

void EncodeLeftRail(
    const UiContext& Ctx,
    std::span<const std::string_view> Labels,
    std::span<const std::string_view> Glyphs,
    uint32_t ActiveIndex,
    uint32_t HitCmd,
    float TopY,
    float WidthPx,
    float StrideY,
    float ItemH)
{
    for (uint32_t I = 0u; I < Labels.size(); ++I)
    {
        const float Ix = 14.0f;
        const float Iy = TopY + static_cast<float>(I) * StrideY;
        const float Iw = WidthPx - 28.0f;
        const float Ih = ItemH;
        const bool On = (I == ActiveIndex);
        if (On)
        {
            DrawBox(Ctx, Ix, Iy, Iw, Ih, 24.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
        }
        if (I < Glyphs.size() && !Glyphs[I].empty())
        {
            DrawGlyph(Ctx, Glyphs[I], Ix + 35.5f, Iy + 0.5f * Ih, 29.0f,
                      On ? (Ctx.Palette.IsLight ? Ctx.Palette.Text : RgbaColor { 1.0f, 1.0f, 1.0f, 1.0f })
                         : (Ctx.Palette.IsLight ? Ctx.Palette.Text2 : RgbaColor { 0.56f, 0.58f, 0.62f, 1.0f }));
        }
        DrawText(Ctx, Ix + 66.0f, Iy + 0.5f * Ih, Labels[I], 21.5f,
                 On ? (Ctx.Palette.IsLight ? Ctx.Palette.Text : RgbaColor { 1.0f, 1.0f, 1.0f, 1.0f })
                    : (Ctx.Palette.IsLight ? Ctx.Palette.Text2 : RgbaColor { 0.56f, 0.58f, 0.62f, 1.0f }),
                 On ? FontWeight::Medium : FontWeight::Light);
        Ctx.AddHit(Ix, Iy, Iw, Ih, HitCmd, static_cast<int32_t>(I));
    }
}

} // namespace Frontier::Components::Instrumentation::FrontierOs

/*============================================================================================================================================
                                                    FRONTIEROSAPPS_VEHICLE.CPP
============================================================================================================================================*/
// 🧩 1:1 C++20 Vehicle Application Suite: Tune (Configurator), Paint, Lighting, Telemetry, Cockpit, Energy

#include "Engine/Components/Instrumentation/FrontierOsApps.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>

namespace Frontier::Components::Instrumentation::FrontierOs
{
namespace
{

void DrawCameraPresetRow(const UiContext& Ctx, float X, float Y, uint32_t Cmd, uint32_t ActiveIdx = 0u)
{
    static constexpr const char* kLabels[5] = { "3/4", "Side", "Front", "Rear", "Top" };
    DrawBox(Ctx, X, Y, 352.0f, 49.0f, 24.5f, { 0.0f, 0.0f, 0.0f, 0.44f }, Ctx.Palette.Line, 1.0f);
    for (uint32_t I = 0u; I < 5u; ++I)
    {
        const float Bx = X + 4.0f + static_cast<float>(I) * 68.0f;
        const bool On = (I == ActiveIdx);
        if (On) DrawBox(Ctx, Bx, Y + 4.0f, 64.0f, 41.0f, 20.5f, { 0.205f, 0.212f, 0.232f, 1.0f });
        DrawText(Ctx, Bx + 32.0f, Y + 24.5f, kLabels[I], 15.0f, On ? Ctx.Palette.Text : Ctx.Palette.Text2, FontWeight::Regular, TextAlign::Center);
        Ctx.AddHit(Bx, Y + 4.0f, 64.0f, 41.0f, Cmd, static_cast<int32_t>(I));
    }
}

void DrawCalloutBadge(
    const UiContext& Ctx,
    float Px, float Py, float Bx, float By,
    std::string_view Title, std::string_view Val)
{
    DrawLine(Ctx, Px, Py, Bx + 60.0f, By + 24.0f, 1.5f, { 1, 1, 1, 0.42f });
    DrawCircle(Ctx, Px, Py, 4.5f, { 1, 1, 1, 0.92f });
    DrawBox(Ctx, Bx, By, 148.0f, 52.0f, 12.0f, { 0.075f, 0.082f, 0.095f, 0.92f }, Ctx.Palette.Line2, 1.0f);
    DrawText(Ctx, Bx + 12.0f, By + 18.0f, Title, 15.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, Bx + 12.0f, By + 37.0f, Val, 13.0f, Ctx.Palette.Text3, FontWeight::Light);
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                    1. TUNE (CONFIGURATOR)
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppTune(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading&)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Tune", "Controlled Integrator", true, 1005u);

    // Top-right action buttons matching ref_app_configurator_overview.png (Save & More are borderless glyphs)
    DrawButton(Ctx, 1594.0f, 80.0f, 154.0f, 59.0f, "Setups", ButtonVariant::Tonal, "layers", false, 2005u);
    DrawGlyph(Ctx, "save", 1790.0f, 109.5f, 22.0f, Ctx.Palette.Text2);
    Ctx.AddHit(1764.0f, 83.0f, 52.0f, 52.0f, 2006u);
    DrawGlyph(Ctx, "more", 1858.0f, 109.5f, 22.0f, Ctx.Palette.Text2);
    Ctx.AddHit(1832.0f, 83.0f, 52.0f, 52.0f, 2007u);

    // Left 3D vehicle stage (x=24..1116, y=152..970) matching ref_app_configurator_overview.png
    constexpr float Sx = 24.0f, Sy = 152.0f, Sw = 1092.0f, Sh = 818.0f;
    DrawBox(Ctx, Sx, Sy, Sw, Sh, 28.0f, { 0.055f, 0.059f, 0.068f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    DrawAtlasQuad(Ctx, Sx + 2.0f, Sy + 2.0f, Sw - 4.0f, Sh - 4.0f, Ctx.Atlas.QueryLiveViewportUv(), 26.0f);

    const bool IsXray = (State.ActiveTuneSection != TuneSection::Overview || State.TuneXrayEnabled);
    // Solid / See-through segmented pill top-left matching REF (48, 188, 330, 237)
    DrawBox(Ctx, Sx + 24.0f, Sy + 36.0f, 306.0f, 49.0f, 24.5f, { 0.0f, 0.0f, 0.0f, 0.48f }, Ctx.Palette.Line, 1.0f);
    if (!IsXray) DrawBox(Ctx, Sx + 28.0f, Sy + 40.0f, 104.0f, 41.0f, 20.5f, { 0.205f, 0.212f, 0.232f, 1.0f });
    else DrawBox(Ctx, Sx + 142.0f, Sy + 40.0f, 160.0f, 41.0f, 20.5f, { 0.205f, 0.212f, 0.232f, 1.0f });
    DrawGlyph(Ctx, "car", Sx + 53.0f, Sy + 60.5f, 18.0f, !IsXray ? Ctx.Palette.Text : Ctx.Palette.Text2);
    DrawText(Ctx, Sx + 69.0f, Sy + 60.5f, "Solid", 15.0f, !IsXray ? Ctx.Palette.Text : Ctx.Palette.Text2, FontWeight::Regular);
    DrawGlyph(Ctx, "eye", Sx + 162.0f, Sy + 60.5f, 18.0f, IsXray ? Ctx.Palette.Text : Ctx.Palette.Text2);
    DrawText(Ctx, Sx + 180.0f, Sy + 60.5f, "See-through", 15.0f, IsXray ? Ctx.Palette.Text : Ctx.Palette.Text2, FontWeight::Regular);
    Ctx.AddHit(Sx + 24.0f, Sy + 36.0f, 306.0f, 49.0f, 2001u);

    const uint32_t CamIdx = (State.ActiveTuneSection == TuneSection::Suspension || State.ActiveTuneSection == TuneSection::Tires) ? 1u
                          : (State.ActiveTuneSection == TuneSection::Drivetrain) ? 4u
                          : (State.ActiveTuneSection == TuneSection::Aero) ? 3u : 0u;
    DrawCameraPresetRow(Ctx, Sx + Sw - 374.0f, Sy + 35.0f, 2020u, CamIdx);

    // Callout pins over 3D vehicle (Overview & subsections)
    if (State.ActiveTuneSection == TuneSection::Overview)
    {
        DrawCalloutBadge(Ctx, Sx + 748.0f, Sy + 314.0f, Sx + 700.0f, Sy + 114.0f,  "Rear wing",  "45%");
        DrawCalloutBadge(Ctx, Sx + 422.0f, Sy + 506.0f, Sx + 346.0f, Sy + 664.0f, "Tyres",      "Sport · 265/305");
        DrawCalloutBadge(Ctx, Sx + 538.0f, Sy + 424.0f, Sx + 492.0f, Sy + 644.0f, "Drivetrain", "AWD · 35:65");
        DrawCalloutBadge(Ctx, Sx + 606.0f, Sy + 382.0f, Sx + 632.0f, Sy + 616.0f, "Engine",     "831 hp · 8200 rpm");
    }
    else if (State.ActiveTuneSection == TuneSection::Suspension)
    {
        DrawLine(Ctx, Sx + 343.0f, Sy + 433.0f, Sx + 351.0f, Sy + 568.0f, 1.5f, { 1, 1, 1, 0.42f });
        DrawCircle(Ctx, Sx + 343.0f, Sy + 433.0f, 4.5f, { 1, 1, 1, 0.92f });
        DrawBox(Ctx, Sx + 261.0f, Sy + 568.0f, 180.0f, 48.0f, 12.0f, { 0.075f, 0.082f, 0.095f, 0.92f }, Ctx.Palette.Line2, 1.0f);
        DrawText(Ctx, Sx + 278.0f, Sy + 585.0f, "Front left", 14.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Sx + 278.0f, Sy + 604.0f, "0 mm · 120 N/mm · -2.2°", 11.5f, Ctx.Palette.Text3, FontWeight::Light);

        DrawLine(Ctx, Sx + 774.0f, Sy + 432.0f, Sx + 780.0f, Sy + 568.0f, 1.5f, { 1, 1, 1, 0.42f });
        DrawCircle(Ctx, Sx + 774.0f, Sy + 432.0f, 4.5f, { 1, 1, 1, 0.92f });
        DrawBox(Ctx, Sx + 690.0f, Sy + 568.0f, 180.0f, 48.0f, 12.0f, { 0.075f, 0.082f, 0.095f, 0.92f }, Ctx.Palette.Line2, 1.0f);
        DrawText(Ctx, Sx + 707.0f, Sy + 585.0f, "Rear left", 14.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Sx + 707.0f, Sy + 604.0f, "5 mm · 110 N/mm · -1.6°", 11.5f, Ctx.Palette.Text3, FontWeight::Light);
    }
    else if (State.ActiveTuneSection == TuneSection::Drivetrain)
    {
        DrawCalloutBadge(Ctx, Sx + 520.0f, Sy + 240.0f, Sx + 660.0f, Sy + 140.0f, "Front diff", "35% torque");
        DrawCalloutBadge(Ctx, Sx + 540.0f, Sy + 390.0f, Sx + 700.0f, Sy + 310.0f, "Prop shaft", "AWD");
        DrawCalloutBadge(Ctx, Sx + 500.0f, Sy + 600.0f, Sx + 280.0f, Sy + 620.0f, "Rear diff", "LSD · 65%");
    }
    else if (State.ActiveTuneSection == TuneSection::Tires)
    {
        DrawLine(Ctx, Sx + 343.0f, Sy + 433.0f, Sx + 351.0f, Sy + 568.0f, 1.5f, { 1, 1, 1, 0.42f });
        DrawCircle(Ctx, Sx + 343.0f, Sy + 433.0f, 4.5f, { 1, 1, 1, 0.92f });
        DrawBox(Ctx, Sx + 261.0f, Sy + 568.0f, 180.0f, 48.0f, 12.0f, { 0.075f, 0.082f, 0.095f, 0.92f }, Ctx.Palette.Line2, 1.0f);
        DrawText(Ctx, Sx + 278.0f, Sy + 585.0f, "Front left", 14.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Sx + 278.0f, Sy + 604.0f, "Sport · 265 mm · 31.9 psi", 11.5f, Ctx.Palette.Text3, FontWeight::Light);

        DrawLine(Ctx, Sx + 774.0f, Sy + 432.0f, Sx + 780.0f, Sy + 568.0f, 1.5f, { 1, 1, 1, 0.42f });
        DrawCircle(Ctx, Sx + 774.0f, Sy + 432.0f, 4.5f, { 1, 1, 1, 0.92f });
        DrawBox(Ctx, Sx + 690.0f, Sy + 568.0f, 180.0f, 48.0f, 12.0f, { 0.075f, 0.082f, 0.095f, 0.92f }, Ctx.Palette.Line2, 1.0f);
        DrawText(Ctx, Sx + 707.0f, Sy + 585.0f, "Rear left", 14.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Sx + 707.0f, Sy + 604.0f, "Sport · 305 mm · 33.1 psi", 11.5f, Ctx.Palette.Text3, FontWeight::Light);
    }
    else if (State.ActiveTuneSection == TuneSection::Gearbox)
    {
        DrawCalloutBadge(Ctx, Sx + 738.0f, Sy + 476.0f, Sx + 648.0f, Sy + 694.0f, "7-speed auto", "Final 3.42 · Sport");
    }
    else if (State.ActiveTuneSection == TuneSection::Brakes)
    {
        DrawCalloutBadge(Ctx, Sx + 360.0f, Sy + 478.0f, Sx + 280.0f, Sy + 572.0f, "Front left", "Carbon · 58% bias");
        DrawCalloutBadge(Ctx, Sx + 738.0f, Sy + 450.0f, Sx + 640.0f, Sy + 548.0f, "Rear left", "Carbon · 42% bias");
    }
    else if (State.ActiveTuneSection == TuneSection::Aero)
    {
        DrawCalloutBadge(Ctx, Sx + 746.0f, Sy + 314.0f, Sx + 700.0f, Sy + 114.0f, "Rear wing", "45% angle");
        DrawCalloutBadge(Ctx, Sx + 444.0f, Sy + 536.0f, Sx + 350.0f, Sy + 634.0f, "Splitter", "30%");
    }
    else if (State.ActiveTuneSection == TuneSection::Engine)
    {
        DrawCalloutBadge(Ctx, Sx + 746.0f, Sy + 324.0f, Sx + 672.0f, Sy + 116.0f, "Limiter", "8200 rpm · sport");
        DrawCalloutBadge(Ctx, Sx + 626.0f, Sy + 426.0f, Sx + 572.0f, Sy + 610.0f, "Engine", "831 hp · 1.20 bar");
    }

    static constexpr const char* kTabLabels[8] = { "Overview", "Suspension", "Drivetrain", "Gearbox", "Tyres", "Brakes", "Aero", "Engine" };
    static constexpr const char* kTabGlyphs[8] = { "gauge", "spring", "drivetrain", "gear", "tire", "target", "wing", "engine" };
    const uint32_t ActiveTabIdx = std::min<uint32_t>(static_cast<uint32_t>(State.ActiveTuneSection), 7u);

    // Bottom-left active section badge & bottom-right hint matching REF (47, 906, 196, 950) & (799, 930, 1092, 945)
    {
        const float PillW = 48.0f + MeasureTextPx(Ctx, kTabLabels[ActiveTabIdx], 15.5f, FontWeight::Medium);
        DrawBox(Ctx, Sx + 23.0f, 906.0f, PillW, 44.0f, 22.0f, { 0.068f, 0.112f, 0.192f, 1.0f }, { 0.243f, 0.569f, 1.0f, 0.45f }, 1.2f);
        DrawGlyph(Ctx, kTabGlyphs[ActiveTabIdx], Sx + 45.0f, 928.0f, 17.0f, { 0.35f, 0.68f, 1.0f, 1.0f });
        DrawText(Ctx, Sx + 63.0f, 928.0f, kTabLabels[ActiveTabIdx], 15.5f, { 0.35f, 0.68f, 1.0f, 1.0f }, FontWeight::Medium);
    }
    DrawText(Ctx, Sx + Sw - 24.0f, 937.5f, "Drag to orbit · tap a component to tune it", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);

    // Right column (x=1163..1893, w=730) with SubTabs spanning [1152..1907] matching REF
    constexpr float Rx = 1164.0f, Rw = 730.0f;
    // 8 icon-above-label tabs across top (y=187..254)
    constexpr float TabX0 = 1152.0f, TabTotalW = 755.0f;
    const float TabW = TabTotalW / 8.0f;
    DrawBox(Ctx, TabX0, 254.0f, TabTotalW, 1.0f, 0.0f, Ctx.Palette.Edge);
    for (uint32_t I = 0u; I < 8u; ++I)
    {
        const float Tx = TabX0 + static_cast<float>(I) * TabW;
        const bool On = (ActiveTabIdx == I);
        DrawGlyph(Ctx, kTabGlyphs[I], Tx + 0.5f * TabW, 198.0f, 22.0f, On ? Ctx.Palette.Accent : Ctx.Palette.Text2);
        DrawText(Ctx, Tx + 0.5f * TabW, 228.0f, kTabLabels[I], 13.5f, On ? Ctx.Palette.Accent : Ctx.Palette.Text2,
                 On ? FontWeight::Medium : FontWeight::Light, TextAlign::Center);
        if (On) DrawBox(Ctx, Tx + 4.0f, 251.0f, TabW - 8.0f, 3.0f, 1.5f, Ctx.Palette.Accent);
        Ctx.AddHit(Tx, 180.0f, TabW, 74.0f, 2010u, static_cast<int32_t>(I));
    }

    if (State.ActiveTuneSection == TuneSection::Overview)
    {
        // Power output + Torque curve card matching exact REF [1163..1893, y=275..556]
        DrawCard(Ctx, Rx, 275.0f, Rw, 281.0f);
        DrawText(Ctx, Rx + 24.0f, 307.0f, "Power output", 15.5f, Ctx.Palette.Text2, FontWeight::Regular);
        DrawBigNum(Ctx, Rx + 24.0f, 352.0f, "831", ".4", "hp", 51.0f);
        DrawText(Ctx, Rx + 24.0f, 383.0f, "Peak: 6,900 rpm · 969 Nm", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawBox(Ctx, Rx + 396.0f, 412.0f, 75.0f, 108.0f, 6.0f, { 1, 1, 1, 0.04f });
        DrawText(Ctx, Rx + 458.0f, 402.0f, ">95%", 11.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
        DrawText(Ctx, Rx + Rw - 24.0f, 302.0f, "↗", 16.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);
        for (int G = 0; G < 4; ++G)
        {
            const float Gy = 420.0f + static_cast<float>(G) * 25.0f;
            DrawLine(Ctx, Rx + 144.0f, Gy, Rx + 556.0f, Gy, 1.0f, { 1, 1, 1, 0.06f });
        }
        DrawText(Ctx, Rx + 564.0f, 420.0f, "100%", 10.5f, Ctx.Palette.Text3, FontWeight::Light);
        DrawText(Ctx, Rx + 564.0f, 445.0f, "75%",  10.5f, Ctx.Palette.Text3, FontWeight::Light);
        DrawText(Ctx, Rx + 564.0f, 470.0f, "50%",  10.5f, Ctx.Palette.Text3, FontWeight::Light);
        DrawText(Ctx, Rx + 564.0f, 495.0f, "25%",  10.5f, Ctx.Palette.Text3, FontWeight::Light);
        for (int R = 1; R <= 9; ++R)
        {
            char Rlbl[8];
            std::snprintf(Rlbl, sizeof(Rlbl), "%dk", R);
            DrawText(Ctx, Rx + 144.0f + static_cast<float>(R - 1) * 49.75f, 537.0f, Rlbl, 10.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
        }

        // Exact S-curve power & dashed torque curve matching ref_app_configurator_overview.png (x=1308..1664)
        static constexpr float kPwrY[15] = { 519.0f, 518.0f, 514.0f, 502.0f, 484.0f, 469.0f, 458.0f, 448.0f, 440.0f, 432.0f, 426.0f, 423.0f, 423.0f, 426.0f, 432.0f };
        static constexpr float kTrqY[15] = { 519.0f, 516.0f, 504.0f, 488.0f, 468.0f, 452.0f, 442.0f, 437.0f, 438.0f, 442.0f, 448.0f, 456.0f, 466.0f, 478.0f, 490.0f };
        float TPrevX = Rx + 144.0f, TPrevY = kTrqY[0];
        float PrevX = Rx + 144.0f, PrevY = kPwrY[0];
        for (uint32_t K = 1u; K < 15u; ++K)
        {
            const float Cx = Rx + 144.0f + static_cast<float>(K) * 25.4f;
            const float TqY = kTrqY[K];
            const float Cy = kPwrY[K];
            if ((K & 1u) == 1u) DrawLine(Ctx, TPrevX, TPrevY, Cx, TqY, 1.5f, { 1, 1, 1, 0.35f });
            DrawLine(Ctx, PrevX, PrevY, Cx, Cy, 2.2f, (K <= 3u) ? Ctx.Palette.Warn : Ctx.Palette.Text);
            TPrevX = Cx; TPrevY = TqY;
            PrevX = Cx; PrevY = Cy;
        }
        DrawCircle(Ctx, Rx + 203.0f, 508.0f, 3.8f, Ctx.Palette.Warn);
        DrawCircle(Ctx, Rx + 398.0f, 426.0f, 4.0f, { 1, 1, 1, 1 });
        DrawCircle(Ctx, Rx + 474.0f, 426.0f, 4.0f, { 1, 1, 1, 1 });

        // 4 spec pills matching exact REF y=[571..615] with bright value + dim label
        struct SpecPill { const char* Val; const char* Lbl; };
        static constexpr SpecPill kSpecs[4] = {
            { "AWD",   "Layout" },
            { "7",     "Auto" },
            { "Sport", "Tyres" },
            { "45%",   "Wing" },
        };
        const float SpW = (Rw - 36.0f) / 4.0f;
        for (uint32_t I = 0u; I < 4u; ++I)
        {
            const float Px = Rx + static_cast<float>(I) * (SpW + 12.0f);
            DrawBox(Ctx, Px, 571.0f, SpW, 44.0f, 16.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
            const float Vw = MeasureTextPx(Ctx, kSpecs[I].Val, 14.5f, FontWeight::Medium);
            const float Lw = MeasureTextPx(Ctx, kSpecs[I].Lbl, 14.0f, FontWeight::Light);
            const float TotalW = Vw + 8.0f + Lw;
            const float StartX = Px + 0.5f * (SpW - TotalW);
            DrawText(Ctx, StartX, 593.0f, kSpecs[I].Val, 14.5f, Ctx.Palette.Text, FontWeight::Medium);
            DrawText(Ctx, StartX + Vw + 8.0f, 593.0f, kSpecs[I].Lbl, 14.0f, Ctx.Palette.Text3, FontWeight::Light);
        }

        // 2x4 KPI grid matching exact REF y=[627..740, 751..864]
        struct KpiItem { const char* Whole; const char* Dec; const char* Title; const char* Unit; const char* Glyph; RgbaColor Tint; };
        const KpiItem Kpis[8] = {
            { "2",    ".10", "0–100",     "s",    "timer",      Ctx.Palette.Warn },
            { "393",  "",    "Top speed", "km/h", "gauge",      Ctx.Palette.Accent },
            { "34",   ".6",  "100–0",     "m",    "target",     Ctx.Palette.Accent },
            { "1734", "",    "Weight",    "kg",   "car",        { 0.96f, 0.40f, 0.72f, 1.0f } },
            { "93",   "",    "Handling",  "/100", "route",      Ctx.Palette.Ok },
            { "75",   "",    "Stability", "/100", "shield",     { 0.56f, 0.48f, 1.00f, 1.0f } },
            { "76",   "",    "Comfort",   "/100", "spring",     { 0.16f, 0.78f, 0.72f, 1.0f } },
            { "358",  "",    "Power/wt",  "kW/t", "bolt",       Ctx.Palette.Bad },
        };
        for (uint32_t I = 0u; I < 8u; ++I)
        {
            const float Kx = Rx + static_cast<float>(I % 4u) * (SpW + 12.0f);
            const float Ky = 627.0f + static_cast<float>(I / 4u) * 124.0f;
            DrawCard(Ctx, Kx, Ky, SpW, 113.0f, 18.0f);
            DrawCircle(Ctx, Kx + 29.5f, Ky + 27.5f, 12.5f, { Kpis[I].Tint.Red, Kpis[I].Tint.Green, Kpis[I].Tint.Blue, 0.85f });
            DrawGlyph(Ctx, Kpis[I].Glyph, Kx + 29.5f, Ky + 27.5f, 13.5f, { 0.06f, 0.07f, 0.09f, 1.0f });
            DrawText(Ctx, Kx + 18.0f, Ky + 56.0f, Kpis[I].Title, 13.5f, Ctx.Palette.Text2, FontWeight::Regular);
            DrawBigNum(Ctx, Kx + SpW - 14.0f, Ky + 83.0f, Kpis[I].Whole, Kpis[I].Dec, Kpis[I].Unit, 33.5f, TextAlign::Right);
        }
    }
    else
    {
        // Top live telemetry strip matching exact REF y=[275..366]
        DrawCard(Ctx, Rx, 275.0f, Rw, 91.0f, 20.0f);
        struct StripSpec { const char* L; const char* V; };
        StripSpec Strip[6] = { { "Bias F", "58%" }, { "Pressure", "90%" }, { "Discs", "Carbon" }, { "ABS", "3" }, { "100–0", "34.6 m" }, { "Stability", "75/100" } };
        const char* C1Title = "Balance", *C1Lbl = "Front 58%", *C1Val = "58", *C1Unit = "%";
        float C1Norm = 0.58f;
        const char* C2Title = "Force", *C2Lbl = "Max pressure", *C2Val = "90", *C2Unit = "%";
        float C2Norm = 0.90f;
        const char* C3Title = "Discs";
        std::string_view Opt0 = "Steel", Opt1 = "Carbon-ceramic";
        uint32_t OptSel = 1u;

        switch (State.ActiveTuneSection)
        {
            case TuneSection::Suspension:
                Strip[0]={"Ride F","0 mm"}; Strip[1]={"Ride R","5 mm"}; Strip[2]={"Spring F","120 N/mm"}; Strip[3]={"Spring R","110 N/mm"}; Strip[4]={"Comfort","76/100"}; Strip[5]={"Handling","93/100"};
                break;
            case TuneSection::Drivetrain:
                Strip[0]={"Layout","AWD"}; Strip[1]={"Split","35:65"}; Strip[2]={"Diff","LSD"}; Strip[3]={"Preload","60"}; Strip[4]={"0–100","2.10 s"}; Strip[5]={"Stability","75/100"};
                break;
            case TuneSection::Gearbox:
                Strip[0]={"Gears","7"}; Strip[1]={"Type","Auto"}; Strip[2]={"Final","3.42"}; Strip[3]={"Program","Sport"}; Strip[4]={"0–100","2.10 s"}; Strip[5]={"Top speed","393 km/h"};
                break;
            case TuneSection::Tires:
                Strip[0]={"Compound","Sport"}; Strip[1]={"Width F","265 mm"}; Strip[2]={"Width R","305 mm"}; Strip[3]={"Pressure F","31.9 psi"}; Strip[4]={"Handling","93/100"}; Strip[5]={"100–0","34.6 m"};
                break;
            case TuneSection::Aero:
                Strip[0]={"Splitter","30 %"}; Strip[1]={"Wing","45 %"}; Strip[2]={"Downforce","246 kg"}; Strip[3]={"CdA","0.73"}; Strip[4]={"Top speed","393 km/h"}; Strip[5]={"Handling","93/100"};
                break;
            case TuneSection::Engine:
                Strip[0]={"Power","831.4 hp"}; Strip[1]={"Map","Sport"}; Strip[2]={"Boost","1.20 bar"}; Strip[3]={"Limiter","8200 rpm"}; Strip[4]={"0–100","2.10 s"}; Strip[5]={"Top speed","393 km/h"};
                break;
            default: break;
        }

        for (uint32_t I = 0u; I < 6u; ++I)
        {
            const float Mx = (I == 5u) ? (Rx + 607.0f) : (Rx + 23.0f + static_cast<float>(I) * 113.3f);
            const bool IsDot4 = (I == 4u);
            const bool IsDot5 = (I == 5u);
            if (IsDot4 || IsDot5)
            {
                RgbaColor DotCol = Ctx.Palette.Accent;
                const char* DotG = "target";
                if (State.ActiveTuneSection == TuneSection::Suspension)
                {
                    DotCol = IsDot4 ? RgbaColor { 0.16f, 0.78f, 0.72f, 1.0f } : Ctx.Palette.Ok;
                    DotG = IsDot4 ? "spring" : "route";
                }
                else if (State.ActiveTuneSection == TuneSection::Drivetrain || State.ActiveTuneSection == TuneSection::Brakes)
                {
                    DotCol = IsDot4 ? (State.ActiveTuneSection == TuneSection::Brakes ? Ctx.Palette.Accent : Ctx.Palette.Warn)
                                    : RgbaColor { 0.56f, 0.48f, 1.00f, 1.0f };
                    DotG = IsDot4 ? (State.ActiveTuneSection == TuneSection::Brakes ? "target" : "timer") : "shield";
                }
                else if (State.ActiveTuneSection == TuneSection::Gearbox || State.ActiveTuneSection == TuneSection::Engine)
                {
                    DotCol = IsDot4 ? Ctx.Palette.Warn : Ctx.Palette.Accent;
                    DotG = IsDot4 ? "timer" : "gauge";
                }
                else if (State.ActiveTuneSection == TuneSection::Tires || State.ActiveTuneSection == TuneSection::Aero)
                {
                    const bool IsTopSpd = (State.ActiveTuneSection == TuneSection::Aero && IsDot4);
                    const bool IsHandl  = (State.ActiveTuneSection == TuneSection::Tires && IsDot4) || (State.ActiveTuneSection == TuneSection::Aero && IsDot5);
                    DotCol = IsHandl ? Ctx.Palette.Ok : Ctx.Palette.Accent;
                    DotG = IsHandl ? "route" : (IsTopSpd ? "gauge" : "target");
                }
                DrawCircle(Ctx, Mx + 8.0f, 302.0f, 8.5f, DotCol);
                DrawGlyph(Ctx, DotG, Mx + 8.0f, 302.0f, 9.5f, { 0.06f, 0.07f, 0.09f, 1.0f });
                DrawText(Ctx, Mx + 22.0f, 302.0f, Strip[I].L, 12.5f, Ctx.Palette.Text3, FontWeight::Light);
            }
            else
            {
                DrawText(Ctx, Mx, 302.0f, Strip[I].L, 12.5f, Ctx.Palette.Text3, FontWeight::Light);
            }

            if (State.ActiveTuneSection == TuneSection::Tires)
            {
                if (I == 0u)      DrawText(Ctx, Mx, 336.0f, "Sport", 23.0f, Ctx.Palette.Text, FontWeight::Medium);
                else if (I == 1u) DrawBigNum(Ctx, Mx, 336.0f, "265", {},    "mm",   27.0f);
                else if (I == 2u) DrawBigNum(Ctx, Mx, 336.0f, "305", {},    "mm",   27.0f);
                else if (I == 3u) DrawBigNum(Ctx, Mx, 336.0f, "31",  ".9",  "psi",  27.0f);
                else if (I == 4u) DrawBigNum(Ctx, Mx, 336.0f, "93",  {},    "/100", 27.0f);
                else              DrawBigNum(Ctx, Mx, 336.0f, "34",  ".6",  "m",    27.0f);
            }
            else if (State.ActiveTuneSection == TuneSection::Suspension)
            {
                if (I == 0u)      DrawBigNum(Ctx, Mx, 336.0f, "0",   {}, "mm",   27.0f);
                else if (I == 1u) DrawBigNum(Ctx, Mx, 336.0f, "5",   {}, "mm",   27.0f);
                else if (I == 2u) DrawBigNum(Ctx, Mx, 336.0f, "120", {}, "N/mm", 27.0f);
                else if (I == 3u) DrawBigNum(Ctx, Mx, 336.0f, "110", {}, "N/mm", 27.0f);
                else if (I == 4u) DrawBigNum(Ctx, Mx, 336.0f, "76",  {}, "/100", 27.0f);
                else              DrawBigNum(Ctx, Mx, 336.0f, "93",  {}, "/100", 27.0f);
            }
            else if (State.ActiveTuneSection == TuneSection::Drivetrain)
            {
                if (I == 0u)      DrawText(Ctx, Mx, 336.0f, "AWD", 23.0f, Ctx.Palette.Text, FontWeight::Medium);
                else if (I == 1u) DrawText(Ctx, Mx, 336.0f, "35:65", 23.0f, Ctx.Palette.Text, FontWeight::Medium);
                else if (I == 2u) DrawText(Ctx, Mx, 336.0f, "LSD", 23.0f, Ctx.Palette.Text, FontWeight::Medium);
                else if (I == 3u) DrawBigNum(Ctx, Mx, 336.0f, "60", {}, "Nm", 27.0f);
                else if (I == 4u) DrawBigNum(Ctx, Mx, 336.0f, "2", ".10", "s", 27.0f);
                else              DrawBigNum(Ctx, Mx, 336.0f, "75", {}, "/100", 27.0f);
            }
            else if (State.ActiveTuneSection == TuneSection::Gearbox)
            {
                if (I == 0u)      DrawBigNum(Ctx, Mx, 336.0f, "7", {}, {}, 27.0f);
                else if (I == 1u) DrawText(Ctx, Mx, 336.0f, "Auto", 23.0f, Ctx.Palette.Text, FontWeight::Medium);
                else if (I == 2u) DrawBigNum(Ctx, Mx, 336.0f, "3", ".42", {}, 27.0f);
                else if (I == 3u) DrawText(Ctx, Mx, 336.0f, "Sport", 23.0f, Ctx.Palette.Text, FontWeight::Medium);
                else if (I == 4u) DrawBigNum(Ctx, Mx, 336.0f, "2", ".10", "s", 27.0f);
                else              DrawBigNum(Ctx, Mx, 336.0f, "393", {}, "km/h", 27.0f);
            }
            else if (State.ActiveTuneSection == TuneSection::Brakes)
            {
                if (I == 0u)      DrawBigNum(Ctx, Mx, 336.0f, "58", {}, "%", 27.0f);
                else if (I == 1u) DrawBigNum(Ctx, Mx, 336.0f, "90", {}, "%", 27.0f);
                else if (I == 2u) DrawText(Ctx, Mx, 336.0f, "Carbon", 23.0f, Ctx.Palette.Text, FontWeight::Medium);
                else if (I == 3u) DrawBigNum(Ctx, Mx, 336.0f, "3", {}, {}, 27.0f);
                else if (I == 4u) DrawBigNum(Ctx, Mx, 336.0f, "34", ".6", "m", 27.0f);
                else              DrawBigNum(Ctx, Mx, 336.0f, "75", {}, "/100", 27.0f);
            }
            else if (State.ActiveTuneSection == TuneSection::Aero)
            {
                if (I == 0u)      DrawBigNum(Ctx, Mx, 336.0f, "30", {}, "%", 27.0f);
                else if (I == 1u) DrawBigNum(Ctx, Mx, 336.0f, "45", {}, "%", 27.0f);
                else if (I == 2u) DrawBigNum(Ctx, Mx, 336.0f, "246", {}, "kg", 27.0f);
                else if (I == 3u) DrawBigNum(Ctx, Mx, 336.0f, "0", ".73", {}, 27.0f);
                else if (I == 4u) DrawBigNum(Ctx, Mx, 336.0f, "393", {}, "km/h", 27.0f);
                else              DrawBigNum(Ctx, Mx, 336.0f, "93", {}, "/100", 27.0f);
            }
            else if (State.ActiveTuneSection == TuneSection::Engine)
            {
                if (I == 0u)      DrawBigNum(Ctx, Mx, 336.0f, "831", ".4", "hp", 27.0f);
                else if (I == 1u) DrawText(Ctx, Mx, 336.0f, "Sport", 23.0f, Ctx.Palette.Text, FontWeight::Medium);
                else if (I == 2u) DrawBigNum(Ctx, Mx, 336.0f, "1", ".20", "bar", 27.0f);
                else if (I == 3u) DrawBigNum(Ctx, Mx, 336.0f, "8200", {}, "rpm", 27.0f);
                else if (I == 4u) DrawBigNum(Ctx, Mx, 336.0f, "2", ".10", "s", 27.0f);
                else              DrawBigNum(Ctx, Mx, 336.0f, "393", {}, "km/h", 27.0f);
            }
        }

        if (State.ActiveTuneSection == TuneSection::Suspension)
        {
            // Ride height card with side-profile car illustration matching ref_app_configurator_suspension.png (y=383..760)
            DrawCard(Ctx, Rx, 383.0f, Rw, 377.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 419.0f, "Ride height", Ctx.Palette.Accent);

            // Smooth side-profile sports car silhouette matching ref_app_configurator_suspension.png (x=1312..1742, Rear cx=1414, Front cx=1646)
            DrawText(Ctx, 1404.0f, 452.0f, "R +5", 13.0f, Ctx.Palette.Text3, FontWeight::Regular);
            DrawText(Ctx, 1636.0f, 452.0f, "F 0", 13.0f, Ctx.Palette.Text3, FontWeight::Regular);
            for (int D = 0; D < 36; ++D) DrawBox(Ctx, 1314.0f + static_cast<float>(D) * 12.0f, 567.0f, 6.0f, 1.5f, 0.0f, { 1.0f, 1.0f, 1.0f, 0.14f });
            // Subtle dark spoiler silhouette + tapered dark cabin greenhouse
            DrawBox(Ctx, 1326.0f, 469.0f, 22.0f, 28.0f, 2.0f, { 0.088f, 0.092f, 0.106f, 0.90f });
            for (int S = 0; S < 18; ++S)
            {
                const float T = static_cast<float>(S) / 17.0f;
                const float Xl = 1480.0f - T * 74.0f;
                const float Xr = 1538.0f + T * 74.0f;
                DrawBox(Ctx, Xl, 464.0f + T * 34.0f, Xr - Xl, 2.5f, 0.0f, { 0.18f, 0.20f, 0.23f, 0.94f });
            }
            // Smooth wedge silver-white body scanlines (x=1314..1742, y=492..550)
            for (int S = 0; S < 26; ++S)
            {
                const float Y = 493.0f + static_cast<float>(S) * 2.2f;
                const float Xl = (Y < 512.0f) ? 1314.0f : (1314.0f + (Y - 512.0f) * 0.65f);
                const float Xr = (Y < 512.0f) ? (1410.0f + (Y - 493.0f) * 17.5f)
                                              : ((Y < 532.0f) ? 1742.0f : (1742.0f - (Y - 532.0f) * 0.9f));
                const float Sh = 0.85f - static_cast<float>(S) * 0.008f;
                DrawBox(Ctx, Xl, Y, std::max(4.0f, Xr - Xl), 2.5f, 0.0f, { Sh, Sh + 0.015f, Sh + 0.03f, 1.0f });
            }
            // Taillight & Headlight accents
            DrawBox(Ctx, 1316.0f, 506.0f, 7.0f, 12.0f, 1.0f, { 0.95f, 0.34f, 0.34f, 1.0f });
            DrawBox(Ctx, 1732.0f, 513.0f, 9.0f, 14.0f, 1.0f, { 0.96f, 0.97f, 1.0f, 1.0f });
            // Wheel arches & full-size wheels + orange calipers
            for (float Wcx : { 1414.0f, 1646.0f })
            {
                DrawCircle(Ctx, Wcx, 529.0f, 36.0f, { 0.082f, 0.086f, 0.102f, 1.0f });
                DrawCircle(Ctx, Wcx, 529.0f, 32.0f, { 0.055f, 0.060f, 0.070f, 1.0f }, { 0.18f, 0.20f, 0.23f, 1.0f }, 2.2f);
                DrawCircle(Ctx, Wcx, 529.0f, 21.0f, { 0.12f, 0.13f, 0.16f, 1.0f }, { 0.32f, 0.35f, 0.39f, 1.0f }, 1.2f);
                DrawCircle(Ctx, Wcx + 8.0f, 537.0f, 3.8f, { 0.95f, 0.42f, 0.16f, 1.0f });
            }

            DrawText(Ctx, Rx + 24.0f, 627.0f, "Rake +5 mm · Track-friendly", 13.0f, Ctx.Palette.Text3, FontWeight::Light);

            auto DrawRideSlider = [&](float Sx0, const char* Lbl, int32_t ValMm, float Norm, uint32_t HitCmd)
            {
                char ValBuf[16];
                std::snprintf(ValBuf, sizeof(ValBuf), ValMm > 0 ? "+%d" : "%d", ValMm);
                DrawText(Ctx, Sx0, 667.0f, Lbl, 14.0f, Ctx.Palette.Text2, FontWeight::Light);
                DrawBox(Ctx, Sx0, 690.0f, 127.0f, 46.0f, 14.0f, Ctx.Palette.SlUnit, Ctx.Palette.SlEdge, 1.0f);
                DrawBox(Ctx, Sx0, 690.0f, 84.0f, 46.0f, 14.0f, Ctx.Palette.SlBox, Ctx.Palette.SlEdge, 1.0f);
                DrawText(Ctx, Sx0 + 42.0f, 713.0f, ValBuf, 15.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
                DrawText(Ctx, Sx0 + 106.0f, 713.0f, "mm", 13.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
                const float TrX = Sx0 + 149.0f, TrW = 177.0f;
                DrawBox(Ctx, TrX, 690.0f, TrW, 46.0f, 23.0f, Ctx.Palette.SlTrack);
                const float FlW = 46.0f + (TrW - 46.0f) * std::clamp(Norm, 0.0f, 1.0f);
                DrawBox(Ctx, TrX, 690.0f, FlW, 46.0f, 23.0f, Ctx.Palette.SlFill);
                DrawCircle(Ctx, TrX + FlW - 23.0f, 713.0f, 20.0f, Ctx.Palette.SlThumb);
                Ctx.AddHit(TrX, 690.0f, TrW, 46.0f, HitCmd);
            };
            DrawRideSlider(Rx + 24.0f, "Front", State.Tune.RideFrontMm, (static_cast<float>(State.Tune.RideFrontMm) + 25.0f) / 51.5f, 2050u);
            DrawRideSlider(Rx + 380.0f, "Rear", State.Tune.RideRearMm, (static_cast<float>(State.Tune.RideRearMm) + 25.0f) / 57.0f, 2051u);

            DrawCard(Ctx, Rx, 777.0f, Rw, 122.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 813.0f, "Springs & dampers", Ctx.Palette.Accent);
            DrawText(Ctx, Rx + 24.0f, 855.0f, "Spring rate", 15.0f, Ctx.Palette.Text, FontWeight::Medium);
            DrawText(Ctx, Rx + 24.0f, 879.0f, "Front", 13.5f, Ctx.Palette.Text3, FontWeight::Light);
            DrawText(Ctx, Rx + 380.0f, 879.0f, "Rear", 13.5f, Ctx.Palette.Text3, FontWeight::Light);
        }
        else if (State.ActiveTuneSection == TuneSection::Drivetrain)
        {
            DrawCard(Ctx, Rx, 383.0f, Rw, 308.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 419.0f, "Layout", Ctx.Palette.Accent);
            static constexpr const char* kLay[3] = { "FWD", "RWD", "AWD" };
            static constexpr const char* kLaySub[3] = { "Front-wheel drive", "Rear-wheel drive", "All-wheel drive" };
            const float Lw = (Rw - 72.0f) / 3.0f;
            for (uint32_t I = 0u; I < 3u; ++I)
            {
                const float Lx = Rx + 24.0f + static_cast<float>(I) * (Lw + 12.0f);
                const uint32_t ActiveUiIdx = (State.Tune.DrivetrainLayout == 0u) ? 2u : (State.Tune.DrivetrainLayout == 1u ? 1u : 0u);
                const bool Sel = (I == ActiveUiIdx);
                DrawBox(Ctx, Lx, 449.0f, Lw, 220.0f, 16.0f, Sel ? RgbaColor { 0.243f, 0.569f, 1.0f, 0.08f } : Ctx.Palette.Surface2,
                        Sel ? Ctx.Palette.Accent : Ctx.Palette.Edge, Sel ? 2.0f : 1.0f);
                Ctx.AddHit(Lx, 449.0f, Lw, 220.0f, 2038u, static_cast<int32_t>(I));
                // Top-down axle SVG (viewBox 120x170 -> 90x128 rendered)
                constexpr float SvgS = 128.0f / 170.0f;
                const float AxCx = Lx + 0.5f * Lw;
                const float SvgX = AxCx - 60.0f * SvgS;
                const float SvgY = 468.0f;
                DrawBox(Ctx, SvgX + 30.0f * SvgS, SvgY + 10.0f * SvgS, 60.0f * SvgS, 150.0f * SvgS, 24.0f * SvgS, { 0.0f, 0.0f, 0.0f, 0.0f }, Ctx.Palette.Line2, 1.5f);
                DrawBox(Ctx, SvgX + 44.0f * SvgS, SvgY + 30.0f * SvgS, 32.0f * SvgS, 22.0f * SvgS, 4.0f * SvgS, { 0.0f, 0.0f, 0.0f, 0.0f }, Ctx.Palette.Text3, 1.5f);
                const bool FrOn = (I != 1u);
                const bool RrOn = (I != 0u);
                const RgbaColor OffCol = { 0.17f, 0.18f, 0.21f, 1.0f };
                const RgbaColor FCol = FrOn ? Ctx.Palette.Accent : OffCol;
                const RgbaColor RCol = RrOn ? Ctx.Palette.Accent : OffCol;
                if (FrOn) DrawLine(Ctx, SvgX + 30.0f * SvgS, SvgY + 42.0f * SvgS, SvgX + 90.0f * SvgS, SvgY + 42.0f * SvgS, 2.5f, Ctx.Palette.Accent);
                if (RrOn)
                {
                    DrawLine(Ctx, SvgX + 30.0f * SvgS, SvgY + 128.0f * SvgS, SvgX + 90.0f * SvgS, SvgY + 128.0f * SvgS, 2.5f, Ctx.Palette.Accent);
                    DrawCircle(Ctx, SvgX + 60.0f * SvgS, SvgY + 128.0f * SvgS, 7.0f * SvgS, Ctx.Palette.Accent);
                }
                if (I != 0u) DrawLine(Ctx, SvgX + 60.0f * SvgS, SvgY + 52.0f * SvgS, SvgX + 60.0f * SvgS, SvgY + 121.0f * SvgS, 2.5f, Ctx.Palette.Accent);
                if (I == 2u) DrawCircle(Ctx, SvgX + 60.0f * SvgS, SvgY + 78.0f * SvgS, 8.0f * SvgS, { 0.0f, 0.0f, 0.0f, 0.0f }, Ctx.Palette.Accent, 2.2f);
                DrawBox(Ctx, SvgX + 8.0f * SvgS,  SvgY + 22.0f * SvgS,  22.0f * SvgS, 40.0f * SvgS, 6.0f * SvgS, FCol);
                DrawBox(Ctx, SvgX + 90.0f * SvgS, SvgY + 22.0f * SvgS,  22.0f * SvgS, 40.0f * SvgS, 6.0f * SvgS, FCol);
                DrawBox(Ctx, SvgX + 8.0f * SvgS,  SvgY + 108.0f * SvgS, 22.0f * SvgS, 40.0f * SvgS, 6.0f * SvgS, RCol);
                DrawBox(Ctx, SvgX + 90.0f * SvgS, SvgY + 108.0f * SvgS, 22.0f * SvgS, 40.0f * SvgS, 6.0f * SvgS, RCol);
                DrawText(Ctx, AxCx, 616.0f, kLay[I], 20.0f, Ctx.Palette.Text, FontWeight::Bold, TextAlign::Center);
                DrawText(Ctx, AxCx, 642.0f, kLaySub[I], 13.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
            }
            DrawCard(Ctx, Rx, 708.0f, Rw, 191.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 745.0f, "Torque split", Ctx.Palette.Accent);
            char FsplitStr[24], RsplitStr[24];
            std::snprintf(FsplitStr, sizeof(FsplitStr), "Front %d%%", State.Tune.FrontSplitPct);
            std::snprintf(RsplitStr, sizeof(RsplitStr), "Rear %d%%", 100 - State.Tune.FrontSplitPct);
            DrawText(Ctx, Rx + 24.0f, 784.0f, FsplitStr, 15.0f, Ctx.Palette.Text, FontWeight::Medium);
            DrawBox(Ctx, Rx + 138.0f, 777.0f, Rw - 276.0f, 14.0f, 7.0f, { 0.45f, 0.72f, 1.0f, 0.35f });
            DrawBox(Ctx, Rx + 138.0f, 777.0f, (Rw - 276.0f) * (static_cast<float>(State.Tune.FrontSplitPct) * 0.01f), 14.0f, 7.0f, Ctx.Palette.Accent);
            DrawText(Ctx, Rx + Rw - 24.0f, 784.0f, RsplitStr, 15.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Right);
            DrawSlider(Ctx, Rx + 24.0f, 812.0f, Rw - 48.0f, {}, {}, {}, (static_cast<float>(State.Tune.FrontSplitPct) - 10.0f) / 50.0f, false, 2052u);
            DrawText(Ctx, Rx + 24.0f, 872.0f, "Lower values feel rear-biased and playful; higher values add stability out of corners.", 12.0f, Ctx.Palette.Text3, FontWeight::Light);
        }
        else if (State.ActiveTuneSection == TuneSection::Tires)
        {
            DrawCard(Ctx, Rx, 383.0f, Rw, 488.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 418.0f, "Compound", Ctx.Palette.Accent);
            struct CompSpec { const char* Name; const char* Sub; RgbaColor Ring; int Grip; int Life; };
            const CompSpec Comps[5] = {
                { "Street",      "Long life, forgiving, works cold",   { 0.91f, 0.91f, 0.91f, 1.0f }, 2, 5 },
                { "Sport",       "Balanced road/track tyre",           { 1.00f, 0.82f, 0.25f, 1.0f }, 3, 4 },
                { "Semi-slick",  "Needs heat, big lateral grip",       { 0.25f, 0.66f, 1.00f, 1.0f }, 4, 3 },
                { "Slick",       "Maximum grip, dry only",             { 1.00f, 0.18f, 0.27f, 1.0f }, 5, 1 },
                { "All-terrain", "Gravel, sand and dirt",              { 0.24f, 0.96f, 0.65f, 1.0f }, 2, 4 },
            };
            const float Cw3 = (Rw - 72.0f) / 3.0f;
            for (uint32_t I = 0u; I < 5u; ++I)
            {
                const float Cx = Rx + 24.0f + static_cast<float>(I % 3u) * (Cw3 + 12.0f);
                const float Cy = 449.0f + static_cast<float>(I / 3u) * 206.0f;
                const bool Sel = (I == State.Tune.TireCompound);
                DrawBox(Ctx, Cx, Cy, Cw3, 194.0f, 16.0f, Sel ? RgbaColor { 0.243f, 0.569f, 1.0f, 0.08f } : Ctx.Palette.Surface2,
                        Sel ? Ctx.Palette.Accent : Ctx.Palette.Edge, Sel ? 1.5f : 1.0f);
                Ctx.AddHit(Cx, Cy, Cw3, 194.0f, 2039u, static_cast<int32_t>(I));
                DrawCircle(Ctx, Cx + 37.5f, Cy + 37.5f, 13.0f, { 0.10f, 0.11f, 0.13f, 1.0f }, Comps[I].Ring, 2.5f);
                DrawText(Ctx, Cx + 18.0f, Cy + 76.0f, Comps[I].Name, 16.5f, Ctx.Palette.Text, FontWeight::SemiBold);
                if (I == 0u)
                {
                    DrawText(Ctx, Cx + 18.0f, Cy + 101.0f, "Long life, forgiving, works", 11.8f, Ctx.Palette.Text3, FontWeight::Regular);
                    DrawText(Ctx, Cx + 18.0f, Cy + 116.0f, "cold", 11.8f, Ctx.Palette.Text3, FontWeight::Regular);
                }
                else
                {
                    DrawText(Ctx, Cx + 18.0f, Cy + 101.0f, Comps[I].Sub, 11.8f, Ctx.Palette.Text3, FontWeight::Regular);
                }
                DrawText(Ctx, Cx + 18.0f, Cy + 146.0f, "Grip", 12.0f, Ctx.Palette.Text3, FontWeight::Light);
                DrawText(Ctx, Cx + 18.0f, Cy + 167.0f, "Life", 12.0f, Ctx.Palette.Text3, FontWeight::Light);
                for (int D = 0; D < 5; ++D)
                {
                    DrawBox(Ctx, Cx + 58.0f + static_cast<float>(D) * 18.0f, Cy + 143.0f, 14.0f, 6.0f, 3.0f, D < Comps[I].Grip ? Ctx.Palette.Accent : RgbaColor { 0.306f, 0.310f, 0.314f, 1.0f });
                    DrawBox(Ctx, Cx + 58.0f + static_cast<float>(D) * 18.0f, Cy + 165.0f, 14.0f, 6.0f, 3.0f, D < Comps[I].Life ? Ctx.Palette.Accent : RgbaColor { 0.306f, 0.310f, 0.314f, 1.0f });
                }
            }
            DrawCard(Ctx, Rx, 888.0f, Rw, 12.0f, 10.0f);
        }
        else if (State.ActiveTuneSection == TuneSection::Aero)
        {
            char WingStr[16], SplitStr[16];
            std::snprintf(WingStr, sizeof(WingStr), "%d", State.Tune.AeroRearPct);
            std::snprintf(SplitStr, sizeof(SplitStr), "%d", State.Tune.AeroFrontPct);
            DrawCard(Ctx, Rx, 383.0f, Rw, 231.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 419.0f, "Rear wing", Ctx.Palette.Accent);
            DrawRow(Ctx, Rx + 12.0f, 440.0f, Rw - 24.0f, 60.0f, {}, "Wing fitted", "Removing it saves 9 kg and drag");
            DrawToggle(Ctx, Rx + Rw - 101.0f, 449.0f, State.Tune.RearWingEnabled, 2033u);
            DrawText(Ctx, Rx + 24.0f, 523.0f, "Wing angle", 14.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, Rx + 24.0f, 542.0f, 127.0f, 50.0f, 14.0f, Ctx.Palette.SlUnit, Ctx.Palette.SlEdge, 1.0f);
            DrawBox(Ctx, Rx + 24.0f, 542.0f, 78.0f, 50.0f, 14.0f, Ctx.Palette.SlBox, Ctx.Palette.SlEdge, 1.0f);
            DrawText(Ctx, Rx + 63.0f, 567.0f, WingStr, 16.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
            DrawText(Ctx, Rx + 126.5f, 567.0f, "%", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
            {
                const float TrX = Rx + 173.0f, TrW = Rw - 197.0f;
                DrawBox(Ctx, TrX, 542.0f, TrW, 50.0f, 25.0f, Ctx.Palette.SlTrack);
                const float FlW = 50.0f + (TrW - 50.0f) * (static_cast<float>(State.Tune.AeroRearPct) * 0.01f);
                DrawBox(Ctx, TrX, 542.0f, FlW, 50.0f, 25.0f, Ctx.Palette.SlFill);
                DrawCircle(Ctx, TrX + FlW - 25.0f, 567.0f, 20.0f, Ctx.Palette.SlThumb);
                Ctx.AddHit(TrX, 542.0f, TrW, 50.0f, 2053u);
            }

            DrawCard(Ctx, Rx, 631.0f, Rw, 169.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 667.0f, "Front", Ctx.Palette.Accent);
            DrawText(Ctx, Rx + 24.0f, 709.0f, "Splitter", 14.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, Rx + 24.0f, 728.0f, 127.0f, 50.0f, 14.0f, Ctx.Palette.SlUnit, Ctx.Palette.SlEdge, 1.0f);
            DrawBox(Ctx, Rx + 24.0f, 728.0f, 78.0f, 50.0f, 14.0f, Ctx.Palette.SlBox, Ctx.Palette.SlEdge, 1.0f);
            DrawText(Ctx, Rx + 63.0f, 753.0f, SplitStr, 16.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
            DrawText(Ctx, Rx + 126.5f, 753.0f, "%", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
            {
                const float TrX = Rx + 173.0f, TrW = Rw - 197.0f;
                DrawBox(Ctx, TrX, 728.0f, TrW, 50.0f, 25.0f, Ctx.Palette.SlTrack);
                const float FlW = 50.0f + (TrW - 50.0f) * (static_cast<float>(State.Tune.AeroFrontPct) * 0.01f);
                DrawBox(Ctx, TrX, 728.0f, FlW, 50.0f, 25.0f, Ctx.Palette.SlFill);
                DrawCircle(Ctx, TrX + FlW - 25.0f, 753.0f, 20.0f, Ctx.Palette.SlThumb);
                Ctx.AddHit(TrX, 728.0f, TrW, 50.0f, 2054u);
            }

            DrawCard(Ctx, Rx, 817.0f, Rw, 82.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 852.0f, "Aero balance", Ctx.Palette.Accent);
            DrawText(Ctx, Rx + 24.0f, 892.0f, "Front 31%", 14.0f, Ctx.Palette.Text2, FontWeight::Medium);
            DrawBox(Ctx, Rx + 138.0f, 886.0f, Rw - 276.0f, 13.0f, 6.5f, { 0.45f, 0.72f, 1.0f, 0.35f });
            DrawBox(Ctx, Rx + 138.0f, 886.0f, (Rw - 276.0f) * 0.31f, 13.0f, 6.5f, Ctx.Palette.Accent);
            DrawText(Ctx, Rx + Rw - 24.0f, 892.0f, "Rear 69%", 14.0f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Right);
        }
        else if (State.ActiveTuneSection == TuneSection::Gearbox)
        {
            DrawCard(Ctx, Rx, 383.0f, Rw, 400.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 419.0f, "Transmission", Ctx.Palette.Accent);
            const float Tw2 = (Rw - 60.0f) * 0.5f;
            const bool AutoOn = !State.Tune.ManualGearbox;
            DrawBox(Ctx, Rx + 24.0f, 449.0f, Tw2, 94.0f, 16.0f, AutoOn ? RgbaColor { 0.243f, 0.569f, 1.0f, 0.08f } : Ctx.Palette.Surface2, AutoOn ? Ctx.Palette.Accent : Ctx.Palette.Edge, AutoOn ? 2.0f : 1.0f);
            DrawBox(Ctx, Rx + 40.0f, 475.0f, 42.0f, 42.0f, 10.0f, AutoOn ? RgbaColor { 0.243f, 0.569f, 1.0f, 0.14f } : RgbaColor { 0.14f, 0.15f, 0.17f, 1.0f }, AutoOn ? Ctx.Palette.Accent : Ctx.Palette.Edge, 1.5f);
            DrawText(Ctx, Rx + 61.0f, 496.0f, "A", 20.0f, AutoOn ? Ctx.Palette.Accent : Ctx.Palette.Text2, FontWeight::Bold, TextAlign::Center);
            DrawText(Ctx, Rx + 96.0f, 483.0f, "Automatic", 17.0f, Ctx.Palette.Text, FontWeight::Medium);
            DrawText(Ctx, Rx + 96.0f, 507.0f, "Dual-clutch, shifts for you", 12.5f, Ctx.Palette.Text3, FontWeight::Light);
            Ctx.AddHit(Rx + 24.0f, 449.0f, Tw2, 94.0f, 2041u, 0);

            DrawBox(Ctx, Rx + 36.0f + Tw2, 449.0f, Tw2, 94.0f, 16.0f, !AutoOn ? RgbaColor { 0.243f, 0.569f, 1.0f, 0.08f } : Ctx.Palette.Surface2, !AutoOn ? Ctx.Palette.Accent : Ctx.Palette.Edge, !AutoOn ? 2.0f : 1.0f);
            DrawBox(Ctx, Rx + 52.0f + Tw2, 475.0f, 42.0f, 42.0f, 10.0f, !AutoOn ? RgbaColor { 0.243f, 0.569f, 1.0f, 0.14f } : RgbaColor { 0.14f, 0.15f, 0.17f, 1.0f }, !AutoOn ? Ctx.Palette.Accent : Ctx.Palette.Edge, 1.5f);
            DrawText(Ctx, Rx + 73.0f + Tw2, 496.0f, "M", 20.0f, !AutoOn ? Ctx.Palette.Accent : Ctx.Palette.Text2, FontWeight::Bold, TextAlign::Center);
            DrawText(Ctx, Rx + 108.0f + Tw2, 483.0f, "Manual", 17.0f, Ctx.Palette.Text, FontWeight::Medium);
            DrawText(Ctx, Rx + 108.0f + Tw2, 507.0f, "You pick every gear · -12 kg", 12.5f, Ctx.Palette.Text3, FontWeight::Light);
            Ctx.AddHit(Rx + 36.0f + Tw2, 449.0f, Tw2, 94.0f, 2041u, 1);

            DrawText(Ctx, Rx + 24.0f, 590.0f, "Forward gears", 16.0f, Ctx.Palette.Text, FontWeight::Regular);
            static constexpr std::string_view kGears[4] = { "5", "6", "7", "8" };
            DrawSegmented(Ctx, Rx + Rw - 270.0f, 563.0f, 246.0f, 54.0f, kGears, std::clamp<uint32_t>(State.Tune.GearCount - 5u, 0u, 3u), 2034u);

            DrawRow(Ctx, Rx + 12.0f, 634.0f, Rw - 24.0f, 66.0f, {}, "Shift program", "Race holds gears to the limiter");
            static constexpr std::string_view kProg[3] = { "Comfort", "Sport", "Race" };
            DrawSegmented(Ctx, Rx + Rw - 324.0f, 642.0f, 300.0f, 54.0f, kProg, std::min<uint32_t>(State.Tune.ShiftMode, 2u), 2035u);

            DrawRow(Ctx, Rx + 12.0f, 706.0f, Rw - 24.0f, 66.0f, {}, "Launch control", "Holds optimal revs off the line");
            DrawToggle(Ctx, Rx + Rw - 101.0f, 717.0f, State.Tune.LaunchControl, 2036u);

            DrawCard(Ctx, Rx, 800.0f, Rw, 99.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 835.0f, "Gear ratios", Ctx.Palette.Accent);
            DrawText(Ctx, Rx + 24.0f, 890.0f, "1", 15.0f, Ctx.Palette.Text3, FontWeight::Light);
            DrawBox(Ctx, Rx + 56.0f, 877.0f, 142.0f, 21.0f, 6.0f, { 0.243f, 0.569f, 1.0f, 0.35f });
            DrawText(Ctx, Rx + 204.0f, 890.0f, "93", 14.0f, Ctx.Palette.Text2, FontWeight::Regular);
        }
        else if (State.ActiveTuneSection == TuneSection::Brakes)
        {
            char FbStr[24], RbStr[24], BpStr[16];
            std::snprintf(FbStr, sizeof(FbStr), "Front %d%%", State.Tune.BrakeBiasPct);
            std::snprintf(RbStr, sizeof(RbStr), "Rear %d%%", 100 - State.Tune.BrakeBiasPct);
            std::snprintf(BpStr, sizeof(BpStr), "%d", State.Tune.BrakePressurePct);
            DrawCard(Ctx, Rx, 383.0f, Rw, 193.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 419.0f, "Balance", Ctx.Palette.Accent);
            DrawText(Ctx, Rx + 24.0f, 458.0f, FbStr, 15.0f, Ctx.Palette.Text, FontWeight::Medium);
            DrawBox(Ctx, Rx + 138.0f, 452.0f, Rw - 276.0f, 13.0f, 6.5f, { 0.45f, 0.72f, 1.0f, 0.35f });
            DrawBox(Ctx, Rx + 138.0f, 452.0f, (Rw - 276.0f) * (static_cast<float>(State.Tune.BrakeBiasPct) * 0.01f), 13.0f, 6.5f, Ctx.Palette.Accent);
            DrawText(Ctx, Rx + Rw - 24.0f, 458.0f, RbStr, 15.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Right);
            {
                const float TrX = Rx + 24.0f, TrW = Rw - 48.0f;
                DrawBox(Ctx, TrX, 487.0f, TrW, 48.0f, 24.0f, Ctx.Palette.SlTrack);
                const float FlW = 48.0f + (TrW - 48.0f) * std::clamp((static_cast<float>(State.Tune.BrakeBiasPct) - 45.0f) / 33.5f, 0.0f, 1.0f);
                DrawBox(Ctx, TrX, 487.0f, FlW, 48.0f, 24.0f, Ctx.Palette.SlFill);
                DrawCircle(Ctx, TrX + FlW - 24.0f, 511.0f, 20.0f, Ctx.Palette.SlThumb);
                Ctx.AddHit(TrX, 487.0f, TrW, 48.0f, 2055u);
            }
            DrawText(Ctx, Rx + 24.0f, 546.0f, "Forward bias = stable but locks fronts; rearward = rotation under braking.", 12.0f, Ctx.Palette.Text3, FontWeight::Light);

            DrawCard(Ctx, Rx, 593.0f, Rw, 169.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 629.0f, "Force", Ctx.Palette.Accent);
            DrawText(Ctx, Rx + 24.0f, 663.0f, "Max pressure", 14.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, Rx + 24.0f, 688.0f, 127.0f, 50.0f, 14.0f, Ctx.Palette.SlUnit, Ctx.Palette.SlEdge, 1.0f);
            DrawBox(Ctx, Rx + 24.0f, 688.0f, 78.0f, 50.0f, 14.0f, Ctx.Palette.SlBox, Ctx.Palette.SlEdge, 1.0f);
            DrawText(Ctx, Rx + 63.0f, 713.0f, BpStr, 16.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
            DrawText(Ctx, Rx + 126.5f, 713.0f, "%", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
            {
                const float TrX = Rx + 173.0f, TrW = Rw - 197.0f;
                DrawBox(Ctx, TrX, 688.0f, TrW, 50.0f, 25.0f, Ctx.Palette.SlTrack);
                const float FlW = 50.0f + (TrW - 50.0f) * std::clamp((static_cast<float>(State.Tune.BrakePressurePct) - 50.0f) / 53.33f, 0.0f, 1.0f);
                DrawBox(Ctx, TrX, 688.0f, FlW, 50.0f, 25.0f, Ctx.Palette.SlFill);
                DrawCircle(Ctx, TrX + FlW - 25.0f, 713.0f, 20.0f, Ctx.Palette.SlThumb);
                Ctx.AddHit(TrX, 688.0f, TrW, 50.0f, 2056u);
            }

            DrawCard(Ctx, Rx, 779.0f, Rw, 121.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 815.0f, "Discs", Ctx.Palette.Accent);
            DrawBox(Ctx, Rx + 24.0f, 845.0f, 272.0f, 58.0f, 29.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
            if (!State.Tune.CarbonDiscs) DrawBox(Ctx, Rx + 29.0f, 850.0f, 80.0f, 48.0f, 24.0f, Ctx.Palette.Raised);
            DrawText(Ctx, Rx + 68.0f, 874.0f, "Steel", 16.0f, !State.Tune.CarbonDiscs ? Ctx.Palette.Text : Ctx.Palette.Text3, FontWeight::Regular, TextAlign::Center);
            if (State.Tune.CarbonDiscs) DrawBox(Ctx, Rx + 110.0f, 850.0f, 181.0f, 48.0f, 24.0f, Ctx.Palette.Raised);
            DrawText(Ctx, Rx + 200.5f, 874.0f, "Carbon-ceramic", 16.0f, State.Tune.CarbonDiscs ? Ctx.Palette.Text : Ctx.Palette.Text3, FontWeight::Medium, TextAlign::Center);
            Ctx.AddHit(Rx + 24.0f, 845.0f, 86.0f, 58.0f, 2037u, 0);
            Ctx.AddHit(Rx + 110.0f, 845.0f, 186.0f, 58.0f, 2037u, 1);
        }
        else if (State.ActiveTuneSection == TuneSection::Engine)
        {
            DrawCard(Ctx, Rx, 383.0f, Rw, 336.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 419.0f, "Engine map", Ctx.Palette.Accent);
            static constexpr const char* kMaps[4] = { "Eco", "Normal", "Sport", "Race" };
            static constexpr float kMapW[4] = { 74.0f, 106.0f, 92.0f, 86.0f };
            float MapX = Rx + 24.0f;
            for (uint32_t M = 0u; M < 4u; ++M)
            {
                const bool Sel = (M == State.Tune.EngineMap);
                DrawBox(Ctx, MapX, 449.0f, kMapW[M], 50.0f, 25.0f, Sel ? Ctx.Palette.Text : Ctx.Palette.Surface2, Ctx.Palette.Edge, Sel ? 0.0f : 1.0f);
                DrawText(Ctx, MapX + 0.5f * kMapW[M], 474.0f, kMaps[M], 15.0f, Sel ? RgbaColor { 0.08f, 0.08f, 0.09f, 1.0f } : Ctx.Palette.Text2, Sel ? FontWeight::Medium : FontWeight::Regular, TextAlign::Center);
                Ctx.AddHit(MapX, 449.0f, kMapW[M], 50.0f, 2040u, static_cast<int32_t>(M));
                MapX += kMapW[M] + 10.0f;
            }
            char BoostStr[16], RevStr[16], TcStr[24];
            std::snprintf(BoostStr, sizeof(BoostStr), "%.2f", State.Tune.BoostBar);
            std::snprintf(RevStr, sizeof(RevStr), "%d", State.Tune.RevLimitRpm);
            std::snprintf(TcStr, sizeof(TcStr), "Level %d", State.Tune.TractionControl);
            DrawText(Ctx, Rx + 24.0f, 528.0f, "Boost pressure", 14.5f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, Rx + 24.0f, 548.0f, 127.0f, 50.0f, 14.0f, Ctx.Palette.SlUnit, Ctx.Palette.SlEdge, 1.0f);
            DrawBox(Ctx, Rx + 24.0f, 548.0f, 78.0f, 50.0f, 14.0f, Ctx.Palette.SlBox, Ctx.Palette.SlEdge, 1.0f);
            DrawText(Ctx, Rx + 63.0f, 573.0f, BoostStr, 16.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
            DrawText(Ctx, Rx + 126.5f, 573.0f, "bar", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
            {
                const float TrX = Rx + 173.0f, TrW = Rw - 197.0f;
                DrawBox(Ctx, TrX, 548.0f, TrW, 50.0f, 25.0f, Ctx.Palette.SlTrack);
                const float FlW = 50.0f + (TrW - 50.0f) * std::clamp((State.Tune.BoostBar - 0.6f) / 1.2f, 0.0f, 1.0f);
                DrawBox(Ctx, TrX, 548.0f, FlW, 50.0f, 25.0f, Ctx.Palette.SlFill);
                DrawCircle(Ctx, TrX + FlW - 25.0f, 573.0f, 20.0f, Ctx.Palette.SlThumb);
                Ctx.AddHit(TrX, 548.0f, TrW, 50.0f, 2057u);
            }

            DrawText(Ctx, Rx + 24.0f, 627.0f, "Rev limiter", 14.5f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, Rx + 24.0f, 647.0f, 127.0f, 50.0f, 14.0f, Ctx.Palette.SlUnit, Ctx.Palette.SlEdge, 1.0f);
            DrawBox(Ctx, Rx + 24.0f, 647.0f, 78.0f, 50.0f, 14.0f, Ctx.Palette.SlBox, Ctx.Palette.SlEdge, 1.0f);
            DrawText(Ctx, Rx + 63.0f, 672.0f, RevStr, 16.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
            DrawText(Ctx, Rx + 126.5f, 672.0f, "rpm", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
            {
                const float TrX = Rx + 173.0f, TrW = Rw - 197.0f;
                DrawBox(Ctx, TrX, 647.0f, TrW, 50.0f, 25.0f, Ctx.Palette.SlTrack);
                const float FlW = 50.0f + (TrW - 50.0f) * std::clamp((static_cast<float>(State.Tune.RevLimitRpm) - 6500.0f) / 2500.0f, 0.0f, 1.0f);
                DrawBox(Ctx, TrX, 647.0f, FlW, 50.0f, 25.0f, Ctx.Palette.SlFill);
                DrawCircle(Ctx, TrX + FlW - 25.0f, 672.0f, 20.0f, Ctx.Palette.SlThumb);
                Ctx.AddHit(TrX, 647.0f, TrW, 50.0f, 2058u);
            }

            DrawCard(Ctx, Rx, 736.0f, Rw, 163.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 773.0f, "Driver assists", Ctx.Palette.Accent);
            DrawText(Ctx, Rx + 24.0f, 812.0f, "Traction control", 14.5f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, Rx + 24.0f, 833.0f, 88.0f, 50.0f, 14.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
            DrawText(Ctx, Rx + 68.0f, 858.0f, TcStr, 15.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
            {
                const float TrX = Rx + 128.0f, TrW = Rw - 152.0f;
                DrawBox(Ctx, TrX, 833.0f, TrW, 50.0f, 25.0f, Ctx.Palette.SlTrack);
                const float FlW = 50.0f + (TrW - 50.0f) * (static_cast<float>(State.Tune.TractionControl) / 10.0f);
                DrawBox(Ctx, TrX, 833.0f, FlW, 50.0f, 25.0f, Ctx.Palette.SlFill);
                DrawCircle(Ctx, TrX + FlW - 25.0f, 858.0f, 20.0f, Ctx.Palette.SlThumb);
                Ctx.AddHit(TrX, 833.0f, TrW, 50.0f, 2059u);
            }
        }
        else
        {
            DrawCard(Ctx, Rx, 383.0f, Rw, 160.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 411.0f, C1Title, Ctx.Palette.Accent);
            DrawSlider(Ctx, Rx + 24.0f, 447.0f, Rw - 48.0f, C1Lbl, C1Val, C1Unit, C1Norm, false, 2030u);

            DrawCard(Ctx, Rx, 557.0f, Rw, 150.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 585.0f, C2Title, Ctx.Palette.Accent);
            DrawSlider(Ctx, Rx + 24.0f, 621.0f, Rw - 48.0f, C2Lbl, C2Val, C2Unit, C2Norm, false, 2031u);

            DrawCard(Ctx, Rx, 721.0f, Rw, 134.0f, 22.0f);
            DrawCardTitle(Ctx, Rx + 24.0f, 751.0f, C3Title, Ctx.Palette.Accent);
            const std::string_view kOpts[2] = { Opt0, Opt1 };
            DrawSegmented(Ctx, Rx + 24.0f, 785.0f, 320.0f, 48.0f, kOpts, OptSel, 2032u);
        }
    }

    // Bottom footer bar matching ref_app_configurator_overview.png (y=916..974, Revert dimmed, Apply x=1699..1895)
    DrawText(Ctx, Rx, 948.0f, "Setup matches your car", 16.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawGlyph(Ctx, "undo", Rx + Rw - 304.0f, 946.0f, 18.0f, Ctx.Palette.Text3);
    DrawText(Ctx, Rx + Rw - 276.0f, 946.0f, "Revert", 17.0f, Ctx.Palette.Text3, FontWeight::Regular);
    Ctx.AddHit(Rx + Rw - 322.0f, 916.0f, 126.0f, 58.0f, 2008u);
    DrawBox(Ctx, Rx + Rw - 196.0f, 916.0f, 196.0f, 58.0f, 29.0f, { 0.38f, 0.385f, 0.39f, 1.0f });
    DrawGlyph(Ctx, "check", Rx + Rw - 156.0f, 945.0f, 18.0f, { 0.08f, 0.08f, 0.09f, 1.0f });
    DrawText(Ctx, Rx + Rw - 84.0f, 945.0f, "Apply setup", 17.0f, { 0.08f, 0.08f, 0.09f, 1.0f }, FontWeight::Medium, TextAlign::Center);
    Ctx.AddHit(Rx + Rw - 196.0f, 916.0f, 196.0f, 58.0f, 2009u);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                      2. PAINT
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppPaint(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Paint", "Controlled Integrator", true, 1005u);
    DrawGlyph(Ctx, "undo", 1554.0f, 105.0f, 20.0f, Ctx.Palette.Text3);
    DrawGlyph(Ctx, "redo", 1600.0f, 105.0f, 20.0f, Ctx.Palette.Text3);
    DrawGlyph(Ctx, "refresh", 1646.0f, 105.0f, 20.0f, Ctx.Palette.Text3);
    DrawButton(Ctx, 1692.0f, 78.0f, 140.0f, 54.0f, "Garage", ButtonVariant::Tonal, "folder", false, 2101u);
    DrawGlyph(Ctx, "more", 1868.0f, 105.0f, 20.0f, Ctx.Palette.Text2);

    // Left Column: Skin library (x=24..364, y=164..968) matching REF x@500=[24..363]
    DrawCard(Ctx, 24.0f, 164.0f, 340.0f, 804.0f);
    DrawGlyph(Ctx, "palette", 46.0f, 196.0f, 18.0f, Ctx.Palette.Text2);
    DrawText(Ctx, 68.0f, 196.0f, "Skin library", 17.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawBox(Ctx, 172.0f, 184.0f, 28.0f, 22.0f, 11.0f, Ctx.Palette.Inset);
    DrawText(Ctx, 186.0f, 195.0f, "14", 12.0f, Ctx.Palette.Text3, FontWeight::Medium, TextAlign::Center);
    DrawCircle(Ctx, 336.0f, 195.0f, 14.0f, Ctx.Palette.Inset);
    DrawText(Ctx, 336.0f, 195.0f, "×", 15.0f, Ctx.Palette.Text2, FontWeight::Regular, TextAlign::Center);
    static constexpr std::string_view kLibTabs[4] = { "All", "Factory", "Owned", "Garage" };
    DrawSegmented(Ctx, 38.0f, 232.0f, 312.0f, 40.0f, kLibTabs, 0u, 2110u);
    DrawBox(Ctx, 38.0f, 286.0f, 312.0f, 42.0f, 21.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 56.0f, 307.0f, "Search skins", 14.0f, Ctx.Palette.Text3, FontWeight::Light);

    struct SkinRow { const char* Name; const char* Sub; RgbaColor Sw; RgbaColor Accent; };
    const SkinRow Skins[7] = {
        { "Mirage",   "Pearl · Twin stripe", { 0.85f, 0.87f, 0.90f, 1.0f }, { 0.96f, 0.54f, 0.18f, 1.0f } },
        { "Midnight", "Metallic · No livery",{ 0.14f, 0.24f, 0.56f, 1.0f }, { 0.34f, 0.72f, 0.98f, 1.0f } },
        { "Toxic",    "Gloss · Side stripe", { 0.65f, 0.88f, 0.18f, 1.0f }, { 0.88f, 0.96f, 0.22f, 1.0f } },
        { "Stealth",  "Matte · No livery",   { 0.18f, 0.19f, 0.22f, 1.0f }, { 0.92f, 0.24f, 0.34f, 1.0f } },
        { "Heritage", "Gloss · Dual racing", { 0.18f, 0.58f, 0.94f, 1.0f }, { 0.98f, 0.84f, 0.26f, 1.0f } },
        { "Sunburst", "Pearl · Fade",        { 0.96f, 0.44f, 0.14f, 1.0f }, { 0.98f, 0.76f, 0.20f, 1.0f } },
        { "Glacier",  "Metallic · Frost",    { 0.58f, 0.78f, 0.92f, 1.0f }, { 0.88f, 0.94f, 0.98f, 1.0f } },
    };
    for (uint32_t I = 0u; I < 7u; ++I)
    {
        const float Sy = 342.0f + static_cast<float>(I) * 84.0f;
        const float Sh = (Sy + 78.0f > 896.0f) ? (896.0f - Sy) : 78.0f;
        if (Sh < 24.0f) break;
        DrawBox(Ctx, 38.0f, Sy, 312.0f, Sh, 14.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
        // Mini side-profile car thumbnail matching ref_app_paint_body.png
        DrawBox(Ctx, 52.0f, Sy + 32.0f, 70.0f, 15.0f, 5.0f, Skins[I].Sw);
        DrawBox(Ctx, 70.0f, Sy + 22.0f, 34.0f, 12.0f, 4.0f, { 0.12f, 0.13f, 0.16f, 1.0f });
        DrawCircle(Ctx, 65.0f, Sy + 47.0f, 7.0f, { 0.08f, 0.09f, 0.11f, 1.0f }, { 0.48f, 0.50f, 0.54f, 1.0f }, 1.5f);
        DrawCircle(Ctx, 108.0f, Sy + 47.0f, 7.0f, { 0.08f, 0.09f, 0.11f, 1.0f }, { 0.48f, 0.50f, 0.54f, 1.0f }, 1.5f);
        DrawText(Ctx, 136.0f, Sy + 20.0f, Skins[I].Name, 15.5f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, 136.0f, Sy + 39.0f, Skins[I].Sub, 11.5f, Ctx.Palette.Text3, FontWeight::Light);
        DrawBox(Ctx, 286.0f, Sy + 10.0f, 52.0f, 20.0f, 10.0f, Ctx.Palette.Inset);
        DrawText(Ctx, 312.0f, Sy + 20.0f, "Factory", 10.5f, Ctx.Palette.Text3, FontWeight::Regular, TextAlign::Center);
        if (Sh > 66.0f)
        {
            DrawCircle(Ctx, 141.0f, Sy + 60.0f, 4.5f, Skins[I].Sw);
            DrawCircle(Ctx, 154.0f, Sy + 60.0f, 4.5f, { 0.20f, 0.22f, 0.26f, 1.0f });
            DrawCircle(Ctx, 167.0f, Sy + 60.0f, 4.5f, Skins[I].Accent);
            DrawCircle(Ctx, 180.0f, Sy + 60.0f, 4.5f, { 0.92f, 0.94f, 0.96f, 1.0f });
        }
        Ctx.AddHit(38.0f, Sy, 312.0f, Sh, 2130u, static_cast<int32_t>(I));
    }
    DrawText(Ctx, 46.0f, 926.0f, "Drag a skin onto the car", 12.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawButton(Ctx, 246.0f, 906.0f, 102.0f, 38.0f, "More", ButtonVariant::Tonal, "store", true, 2135u);

    // Center 3D viewport (x=388..1224, y=164..968) matching REF x@500=[388..], y_vp=[164..]
    DrawBox(Ctx, 388.0f, 164.0f, 836.0f, 804.0f, 28.0f, { 0.086f, 0.090f, 0.102f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    DrawAtlasQuad(Ctx, 390.0f, 166.0f, 832.0f, 800.0f, Ctx.Atlas.QueryLiveViewportUv(), 26.0f);
    DrawBox(Ctx, 396.0f, 194.0f, 164.0f, 38.0f, 19.0f, { 0.0f, 0.0f, 0.0f, 0.48f }, Ctx.Palette.Line, 1.0f);
    DrawBox(Ctx, 400.0f, 198.0f, 76.0f, 30.0f, 15.0f, Ctx.Palette.Surface2);
    DrawText(Ctx, 438.0f, 213.0f, "Studio", 14.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
    DrawText(Ctx, 518.0f, 213.0f, "Night", 14.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
    DrawCameraPresetRow(Ctx, 814.0f, 194.0f, 2020u);
    DrawBox(Ctx, 396.0f, 246.0f, 92.0f, 36.0f, 18.0f, { 0.068f, 0.112f, 0.192f, 1.0f }, { 0.243f, 0.569f, 1.0f, 0.45f }, 1.2f);
    DrawGlyph(Ctx, "car", 418.0f, 264.0f, 16.0f, { 0.35f, 0.68f, 1.0f, 1.0f });
    DrawText(Ctx, 434.0f, 264.0f, "Body", 14.0f, { 0.35f, 0.68f, 1.0f, 1.0f }, FontWeight::Medium);
    DrawBox(Ctx, 778.0f, 246.0f, 88.0f, 36.0f, 18.0f, { 0.068f, 0.112f, 0.192f, 1.0f }, { 0.243f, 0.569f, 1.0f, 0.45f }, 1.2f);
    DrawGlyph(Ctx, "palette", 800.0f, 264.0f, 15.0f, { 0.35f, 0.68f, 1.0f, 1.0f });
    DrawText(Ctx, 816.0f, 264.0f, "Skins", 14.0f, { 0.35f, 0.68f, 1.0f, 1.0f }, FontWeight::Medium);
    DrawBox(Ctx, 876.0f, 246.0f, 114.0f, 36.0f, 18.0f, { 0.0f, 0.0f, 0.0f, 0.45f }, Ctx.Palette.Line, 1.0f);
    DrawText(Ctx, 933.0f, 264.0f, "Turntable", 13.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
    DrawBox(Ctx, 1000.0f, 246.0f, 112.0f, 36.0f, 18.0f, { 0.0f, 0.0f, 0.0f, 0.45f }, Ctx.Palette.Line, 1.0f);
    DrawText(Ctx, 1056.0f, 264.0f, "Full screen", 13.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);

    // Right Column: 2-row zone selector + Colour card + footer matching ref_app_paint_body.png (no outer card)
    static constexpr const char* kZoneLabels[7] = { "Body", "Roof", "Aero & trim", "Rims", "Calipers", "Window tint", "Livery" };
    static constexpr const char* kZoneGlyphs[7] = { "car", "layers", "wing", "tire", "target", "eye", "sparkle" };
    const float ZTabW = 648.0f / 7.0f;
    for (uint32_t I = 0u; I < 7u; ++I)
    {
        const float Zx = 1244.0f + static_cast<float>(I) * ZTabW;
        const bool On = (static_cast<uint32_t>(State.Paint.ActiveZone) == I);
        if (On) DrawBox(Ctx, Zx + 4.0f, 156.0f, ZTabW - 8.0f, 64.0f, 14.0f, { 0.24f, 0.57f, 1.0f, 0.14f });
        DrawGlyph(Ctx, kZoneGlyphs[I], Zx + 0.5f * ZTabW, 178.0f, 19.0f, On ? Ctx.Palette.Accent : Ctx.Palette.Text3);
        DrawText(Ctx, Zx + 0.5f * ZTabW, 206.0f, kZoneLabels[I], 12.0f, On ? Ctx.Palette.Accent : Ctx.Palette.Text3,
                 On ? FontWeight::Medium : FontWeight::Light, TextAlign::Center);
        Ctx.AddHit(Zx, 156.0f, ZTabW, 64.0f, 2120u, static_cast<int32_t>(I));
    }
    DrawText(Ctx, 1290.0f, 246.0f, "#", 18.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawText(Ctx, 1290.0f, 272.0f, "Number", 12.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);

    DrawCard(Ctx, 1242.0f, 330.0f, 648.0f, 526.0f);
    DrawCardTitle(Ctx, 1264.0f, 362.0f, "Colour", Ctx.Palette.Accent);
    // Smooth 2D HSV Saturation/Value gradient matching ref_app_paint_body.png (y=412..638)
    for (uint32_t R = 0u; R < 24u; ++R)
    {
        const float V = 1.0f - static_cast<float>(R) / 23.0f;
        for (uint32_t C = 0u; C < 48u; ++C)
        {
            const float S = static_cast<float>(C) / 47.0f;
            const float Hr = 0.00f, Hg = 0.45f, Hb = 1.00f;
            const float Cr = V * ((1.0f - S) + S * Hr);
            const float Cg = V * ((1.0f - S) + S * Hg);
            const float Cb = V * ((1.0f - S) + S * Hb);
            DrawBox(Ctx, 1264.0f + static_cast<float>(C) * (606.0f / 48.0f), 412.0f + static_cast<float>(R) * (226.0f / 24.0f),
                    (606.0f / 48.0f) + 0.8f, (226.0f / 24.0f) + 0.8f, 0.0f, { Cr, Cg, Cb, 1.0f });
        }
    }
    DrawBox(Ctx, 1264.0f, 412.0f, 606.0f, 226.0f, 16.0f, { 0, 0, 0, 0 }, Ctx.Palette.Edge, 2.0f);
    Ctx.AddHit(1264.0f, 412.0f, 606.0f, 226.0f, 2150u);
    DrawCircle(Ctx, 1264.0f + State.PaintSat01 * 606.0f, 412.0f + (1.0f - State.PaintVal01) * 226.0f, 14.0f, State.Paint.Body.Color, { 1, 1, 1, 1 }, 3.0f);

    // Smooth Rainbow Hue bar (y=676..698, x=1326..1700 matching ref_app_paint_body.png)
    DrawBox(Ctx, 1264.0f, 666.0f, 48.0f, 44.0f, 12.0f, State.Paint.Body.Color, Ctx.Palette.Edge, 1.0f);
    for (uint32_t H = 0u; H < 40u; ++H)
    {
        const float T = static_cast<float>(H) / 39.0f;
        const float Hue6 = T * 6.0f;
        const int Seg = static_cast<int>(Hue6) % 6;
        const float F = Hue6 - std::floor(Hue6);
        const RgbaColor Col = (Seg == 0) ? RgbaColor { 1.0f, F, 0.0f, 1.0f } :
                              (Seg == 1) ? RgbaColor { 1.0f - F, 1.0f, 0.0f, 1.0f } :
                              (Seg == 2) ? RgbaColor { 0.0f, 1.0f, F, 1.0f } :
                              (Seg == 3) ? RgbaColor { 0.0f, 1.0f - F, 1.0f, 1.0f } :
                              (Seg == 4) ? RgbaColor { F, 0.0f, 1.0f, 1.0f } :
                                           RgbaColor { 1.0f, 0.0f, 1.0f - F, 1.0f };
        DrawBox(Ctx, 1326.0f + static_cast<float>(H) * 9.35f, 676.0f, 10.0f, 22.0f, (H == 0u || H == 39u) ? 8.0f : 0.0f, Col);
    }
    Ctx.AddHit(1326.0f, 668.0f, 374.0f, 40.0f, 2151u);
    DrawCircle(Ctx, 1326.0f + State.PaintHue01 * 374.0f, 687.0f, 14.0f, { 1, 1, 1, 1 }, { 0.12f, 0.14f, 0.18f, 1.0f }, 3.0f);
    DrawBox(Ctx, 1716.0f, 666.0f, 154.0f, 44.0f, 14.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 1793.0f, 688.0f, "#D8DDE3", 15.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);

    // 2x10 Swatches (y=764, 824 matching ref_app_paint_body.png)
    static constexpr RgbaColor kSwatches[20] = {
        { 0.95f, 0.96f, 0.98f, 1.0f }, { 0.72f, 0.75f, 0.79f, 1.0f }, { 0.42f, 0.45f, 0.49f, 1.0f }, { 0.22f, 0.24f, 0.27f, 1.0f }, { 0.08f, 0.09f, 0.11f, 1.0f },
        { 0.92f, 0.18f, 0.28f, 1.0f }, { 0.68f, 0.14f, 0.20f, 1.0f }, { 0.98f, 0.44f, 0.14f, 1.0f }, { 0.98f, 0.68f, 0.14f, 1.0f }, { 0.98f, 0.88f, 0.28f, 1.0f },
        { 0.64f, 0.88f, 0.16f, 1.0f }, { 0.28f, 0.86f, 0.56f, 1.0f }, { 0.14f, 0.66f, 0.42f, 1.0f }, { 0.22f, 0.72f, 0.96f, 1.0f }, { 0.14f, 0.44f, 0.94f, 1.0f },
        { 0.14f, 0.22f, 0.56f, 1.0f }, { 0.56f, 0.42f, 0.96f, 1.0f }, { 0.86f, 0.34f, 0.72f, 1.0f }, { 0.52f, 0.34f, 0.22f, 1.0f }, { 0.76f, 0.62f, 0.42f, 1.0f },
    };
    for (uint32_t I = 0u; I < 20u; ++I)
    {
        const float Sx = 1290.0f + static_cast<float>(I % 10u) * 62.0f;
        const float Sy = 761.0f + static_cast<float>(I / 10u) * 62.0f;
        DrawCircle(Ctx, Sx, Sy, 24.0f, kSwatches[I]);
        Ctx.AddHit(Sx - 26.0f, Sy - 26.0f, 52.0f, 52.0f, 2130u, static_cast<int32_t>(I));
    }

    DrawText(Ctx, 1244.0f, 944.0f, "Paint matches your car · 1,250 PGM", 15.0f, Ctx.Palette.Text2, FontWeight::Light);
    DrawButton(Ctx, 1564.0f, 916.0f, 120.0f, 56.0f, "Revert", ButtonVariant::Text, "undo", false, 2008u);
    DrawBox(Ctx, 1698.0f, 916.0f, 194.0f, 56.0f, 28.0f, { 0.376f, 0.380f, 0.388f, 1.0f });
    DrawText(Ctx, 1795.0f, 944.0f, "Apply paint", 15.0f, { 0.08f, 0.08f, 0.09f, 1.0f }, FontWeight::Medium, TextAlign::Center);
    Ctx.AddHit(1698.0f, 916.0f, 194.0f, 56.0f, 2109u);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    3. LIGHTING
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppLighting(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Lighting", "Exterior and interior lights", true, 1005u);
    DrawBox(Ctx, 1484.0f, 84.0f, 272.0f, 46.0f, 23.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
    DrawBox(Ctx, 1488.0f, 88.0f, 132.0f, 38.0f, 19.0f, Ctx.Palette.Surface2);
    DrawGlyph(Ctx, "bulb", 1515.0f, 107.0f, 16.0f, Ctx.Palette.Text);
    DrawText(Ctx, 1564.0f, 107.0f, "Exterior", 14.5f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
    DrawGlyph(Ctx, "sun", 1653.0f, 107.0f, 16.0f, Ctx.Palette.Text3);
    DrawText(Ctx, 1700.0f, 107.0f, "Interior", 14.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawButton(Ctx, 1772.0f, 84.0f, 120.0f, 46.0f, "Reset", ButtonVariant::Text, "refresh", true, 2201u);

    // Left 3D Night Preview viewport (x=24..1026, y=168..968) matching REF x=[29..1026]
    DrawBox(Ctx, 24.0f, 168.0f, 1002.0f, 800.0f, 28.0f, { 0.03f, 0.035f, 0.05f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    DrawAtlasQuad(Ctx, 26.0f, 170.0f, 998.0f, 796.0f, Ctx.Atlas.QueryLiveViewportUv(), 26.0f);
    DrawBox(Ctx, 48.0f, 190.0f, 240.0f, 44.0f, 22.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
    DrawCircle(Ctx, 68.0f, 212.0f, 5.0f, Ctx.Palette.Ok);
    DrawText(Ctx, 84.0f, 212.0f, "Night preview · 4 of 7 on", 14.0f, Ctx.Palette.Text2, FontWeight::Regular);
    DrawBox(Ctx, 704.0f, 190.0f, 298.0f, 44.0f, 22.0f, { 0.0f, 0.0f, 0.0f, 0.45f }, Ctx.Palette.Line, 1.0f);
    DrawBox(Ctx, 708.0f, 194.0f, 74.0f, 36.0f, 18.0f, { 0.205f, 0.212f, 0.232f, 1.0f });
    DrawText(Ctx, 745.0f, 212.0f, "Front", 14.5f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
    DrawText(Ctx, 816.0f, 212.0f, "Side", 14.5f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
    DrawText(Ctx, 886.0f, 212.0f, "Rear", 14.5f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
    DrawText(Ctx, 956.0f, 212.0f, "Top", 14.5f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);

    static constexpr const char* kSceneBtns[6] = { "Night drive", "Track", "Lounge", "Show", "Stealth", "Welcome" };
    static constexpr const char* kSceneG[6] = { "moon", "flag", "leaf", "sparkle", "eye", "play" };
    for (uint32_t I = 0u; I < 6u; ++I)
    {
        const float Bx = 278.0f + static_cast<float>(I) * 98.0f;
        DrawCircle(Ctx, Bx, 875.0f, 34.0f, { 0.085f, 0.090f, 0.105f, 0.94f }, { 0.45f, 0.47f, 0.52f, 0.55f }, 1.4f);
        DrawGlyph(Ctx, kSceneG[I], Bx, 875.0f, 24.0f, Ctx.Palette.Text);
        DrawText(Ctx, Bx, 934.0f, kSceneBtns[I], 12.5f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
        Ctx.AddHit(Bx - 36.0f, 839.0f, 72.0f, 72.0f, 2230u, static_cast<int32_t>(I));
    }

    // Middle zone selector stack (x=1042..1313, w=271) matching REF stride 92, h=81, Zone0 [43,44,46]
    struct ZoneRow { const char* Title; const char* Sub; const char* Glyph; RgbaColor Glow; bool Active; bool ColoredGlow; };
    const ZoneRow Zones[7] = {
        { "Headlights",       "Auto · 5600 K",      "sun",       { 0.96f, 0.91f, 0.85f, 1.0f }, true,  true  },
        { "Daytime lights",   "Solid",              "sparkle",   { 0.82f, 0.85f, 0.90f, 1.0f }, true,  false },
        { "Tail & brake",     "70% · brake 100%",   "target",    { 0.96f, 0.24f, 0.30f, 1.0f }, true,  true  },
        { "Indicators",       "Sequential",         "chevRight", { 0.82f, 0.85f, 0.90f, 1.0f }, true,  false },
        { "Fog lights",       "Off",                "layers",    Ctx.Palette.Text3,             false, false },
        { "Underglow",        "Off",                "pulse",     Ctx.Palette.Text3,             false, false },
        { "Puddle & welcome", "Logo · welcome",     "send",      { 0.82f, 0.85f, 0.90f, 1.0f }, true,  false },
    };
    for (uint32_t I = 0u; I < 7u; ++I)
    {
        const float Zy = 168.0f + static_cast<float>(I) * 92.0f;
        const bool Sel = (I == State.LightingZoneIdx);
        DrawBox(Ctx, 1042.0f, Zy, 271.0f, 81.0f, 22.0f,
                Sel ? RgbaColor { 0.145f, 0.149f, 0.160f, 1.0f } : Ctx.Palette.Surface,
                Sel ? Ctx.Palette.Text2 : Ctx.Palette.Edge, 1.0f);
        Ctx.AddHit(1042.0f, Zy, 271.0f, 81.0f, 2215u, static_cast<int32_t>(I));
        if (Zones[I].Active && Zones[I].ColoredGlow)
        {
            DrawCircle(Ctx, 1072.0f, Zy + 40.5f, 22.0f, { Zones[I].Glow.Red, Zones[I].Glow.Green, Zones[I].Glow.Blue, 0.16f });
            DrawCircle(Ctx, 1072.0f, Zy + 40.5f, 16.0f, { Zones[I].Glow.Red, Zones[I].Glow.Green, Zones[I].Glow.Blue, 0.26f });
        }
        else
        {
            DrawCircle(Ctx, 1072.0f, Zy + 40.5f, 17.5f, { 0.14f, 0.145f, 0.165f, 0.85f });
        }
        DrawGlyph(Ctx, Zones[I].Glyph, 1072.0f, Zy + 40.5f, 16.5f, Zones[I].Glow);
        DrawText(Ctx, 1098.0f, Zy + 32.0f, Zones[I].Title, 16.5f, Ctx.Palette.Text, FontWeight::SemiBold);
        DrawText(Ctx, 1098.0f, Zy + 56.0f, Zones[I].Sub, 13.0f, Ctx.Palette.Text3, FontWeight::Regular);
    }

    // Right Headlights Inspector split into 2 cards matching exact REF y=[168..466, 484..968]
    DrawCard(Ctx, 1332.0f, 168.0f, 556.0f, 298.0f);
    const RgbaColor Cream { 0.96f, 0.91f, 0.85f, 1.0f };
    for (int T = 0; T <= 36; ++T)
    {
        const float Ang = (135.0f + static_cast<float>(T) * (270.0f / 36.0f)) * 3.14159265f / 180.0f;
        const float R0 = 98.0f, R1 = (T % 3 == 0) ? 115.0f : 109.0f;
        DrawLine(Ctx, 1471.5f + std::cos(Ang) * R0, 313.5f + std::sin(Ang) * R0,
                 1471.5f + std::cos(Ang) * R1, 313.5f + std::sin(Ang) * R1, (T % 3 == 0) ? 2.2f : 1.4f, { 0.88f, 0.89f, 0.92f, 0.72f });
    }
    const float LightFrac = std::clamp(State.LightingBrightness, 0.0f, 1.0f);
    const float LightEndDeg = 135.0f + LightFrac * 270.0f;
    const float LightEndRad = LightEndDeg * 3.14159265f / 180.0f;
    DrawCircle(Ctx, 1471.5f, 313.5f, 70.0f, { 0.095f, 0.102f, 0.120f, 1.0f }, { 1.0f, 1.0f, 1.0f, 0.12f }, 1.5f);
    if (LightFrac > 0.01f)
    {
        DrawArc(Ctx, 1471.5f, 313.5f, 87.0f, 135.0f, LightEndDeg, 22.0f, { Cream.Red, Cream.Green, Cream.Blue, 0.18f });
        DrawArc(Ctx, 1471.5f, 313.5f, 87.0f, 135.0f, LightEndDeg, 12.0f, Cream);
    }
    DrawCircle(Ctx, 1471.5f + std::cos(LightEndRad) * 87.0f, 313.5f + std::sin(LightEndRad) * 87.0f, 7.5f, { 1.0f, 1.0f, 1.0f, 1.0f });
    DrawCircle(Ctx, 1471.5f + std::cos(LightEndRad) * 55.6f, 313.5f + std::sin(LightEndRad) * 55.6f, 3.5f, Cream);
    char BrtPct[16];
    std::snprintf(BrtPct, sizeof(BrtPct), "%d", static_cast<int>(std::lround(LightFrac * 100.0f)));
    DrawBigNum(Ctx, 1471.5f, 303.5f, BrtPct, {}, "%", 50.0f, TextAlign::Center);
    Ctx.AddHit(1355.0f, 198.0f, 233.0f, 233.0f, 2250u);
    DrawText(Ctx, 1471.5f, 349.5f, "Brightness", 13.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawText(Ctx, 1406.5f, 412.0f, "Low", 12.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawText(Ctx, 1536.5f, 412.0f, "High", 12.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);

    DrawText(Ctx, 1617.0f, 222.0f, "Headlights", 22.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, 1617.0f, 252.0f, "Matrix LED main beams with auto", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1617.0f, 270.0f, "high beam, cornering light and", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1617.0f, 288.0f, "beam levelling.", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
    const bool HeadOn = (State.Lighting.HeadlampMode > 0u);
    DrawText(Ctx, 1617.0f, 384.0f, HeadOn ? "On" : "Off", 15.5f, Ctx.Palette.Text, FontWeight::Medium);
    DrawCircle(Ctx, 1819.0f, 384.0f, 52.0f, { 1.0f, 0.937f, 0.882f, HeadOn ? 0.08f : 0.02f });
    DrawCircle(Ctx, 1819.0f, 384.0f, 43.0f, HeadOn ? RgbaColor { 1.0f, 0.937f, 0.882f, 1.0f } : Ctx.Palette.Surface2);
    DrawGlyph(Ctx, "power", 1819.0f, 384.0f, 26.0f, HeadOn ? RgbaColor { 0.08f, 0.08f, 0.09f, 1.0f } : Ctx.Palette.Text2);
    Ctx.AddHit(1774.0f, 339.0f, 90.0f, 90.0f, 2225u);

    DrawCard(Ctx, 1332.0f, 484.0f, 556.0f, 484.0f);
    static constexpr std::string_view kBeamModes[3] = { "Auto", "Low", "High" };
    DrawText(Ctx, 1358.0f, 506.5f, "Beam", 14.5f, Ctx.Palette.Text2, FontWeight::Regular);
    const uint32_t BeamIdx = (State.Lighting.HeadlampMode == 2u) ? 0u : ((State.Lighting.HeadlampMode == 1u) ? 1u : (State.Lighting.HeadlampMode == 3u ? 2u : 0u));
    DrawSegmented(Ctx, 1358.0f, 529.0f, 510.0f, 50.0f, kBeamModes, BeamIdx, 2220u);

    char KelvStr[16], LevStr[16];
    std::snprintf(KelvStr, sizeof(KelvStr), "%d", State.LightingKelvin);
    std::snprintf(LevStr, sizeof(LevStr), "%d", State.LightingLevel);
    const float Kelv01 = std::clamp((static_cast<float>(State.LightingKelvin) - 3000.0f) / 4084.0f, 0.0f, 1.0f);
    const float Lev01  = std::clamp((static_cast<float>(State.LightingLevel) + 3.0f) / 6.0f, 0.0f, 1.0f);
    DrawText(Ctx, 1358.0f, 622.0f, "Colour temperature", 14.5f, Ctx.Palette.Text2, FontWeight::Regular);
    DrawBox(Ctx, 1358.0f, 642.0f, 128.0f, 49.0f, 14.0f, { 0.035f, 0.038f, 0.045f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    DrawBox(Ctx, 1444.0f, 643.0f, 41.0f, 47.0f, 12.0f, Ctx.Palette.Surface2);
    DrawText(Ctx, 1401.0f, 666.5f, KelvStr, 16.5f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
    DrawText(Ctx, 1464.5f, 666.5f, "K", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawBox(Ctx, 1500.0f, 642.0f, 368.0f, 49.0f, 24.5f, Ctx.Palette.Surface2);
    DrawCircle(Ctx, 1520.0f + Kelv01 * 336.0f, 666.5f, 20.0f, Ctx.Palette.Text);
    Ctx.AddHit(1500.0f, 642.0f, 368.0f, 49.0f, 2251u);

    DrawText(Ctx, 1358.0f, 730.0f, "Beam levelling", 14.0f, Ctx.Palette.Text2, FontWeight::Light);
    DrawBox(Ctx, 1358.0f, 750.0f, 102.0f, 49.0f, 14.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 1409.0f, 774.5f, LevStr, 16.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
    DrawBox(Ctx, 1474.0f, 750.0f, 394.0f, 49.0f, 24.5f, Ctx.Palette.Surface2);
    DrawCircle(Ctx, 1494.0f + Lev01 * 354.0f, 774.5f, 20.0f, Ctx.Palette.Text);
    Ctx.AddHit(1474.0f, 750.0f, 394.0f, 49.0f, 2252u);

    DrawRow(Ctx, 1332.0f, 812.0f, 556.0f, 68.0f, {}, "Auto high beam", "Dips for oncoming traffic");
    DrawToggle(Ctx, 1786.0f, 826.0f, State.Lighting.DrlSignature, 2223u);
    DrawRow(Ctx, 1332.0f, 882.0f, 556.0f, 68.0f, {}, "Cornering light", "Lights the inside of turns");
    DrawToggle(Ctx, 1786.0f, 896.0f, State.Lighting.TailLights, 2224u);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    4. TELEMETRY
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppTelemetry(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading& Reading)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Telemetry", "Controlled Integrator", true, 1005u, -0.022f);
    DrawButton(Ctx, 1708.0f, 80.0f, 182.0f, 58.0f, "Test drive", ButtonVariant::Filled, "play", false, 2301u);

    // Left Card: Tyres & Temps (x=28..468, y=168..968) matching ref_app_telemetry.png
    DrawCard(Ctx, 28.0f, 168.0f, 440.0f, 800.0f);
    DrawCardTitle(Ctx, 54.0f, 198.0f, "Tyres", Ctx.Palette.Accent);

    const float FlPsi = State.Tune.PressFrontKpa * 0.145038f;
    const float RlPsi = State.Tune.PressRearKpa  * 0.145038f;
    char FStr[16], RStr[16];
    std::snprintf(FStr, sizeof(FStr), "%d", static_cast<int>(std::lround(FlPsi)));
    std::snprintf(RStr, sizeof(RStr), "%d", static_cast<int>(std::lround(RlPsi)));

    auto DrawCorner = [&](float Cx, float Cy, const char* Label, const char* PsiStr, bool RightSide)
    {
        const TextAlign Al = RightSide ? TextAlign::Right : TextAlign::Left;
        const float Ex = RightSide ? (Cx + 42.0f) : (Cx - 42.0f);
        DrawText(Ctx, Ex, Cy - 30.0f, Label, 15.0f, Ctx.Palette.Text3, FontWeight::Light, Al);
        DrawText(Ctx, Cx - 34.0f, Cy + 10.0f, "[", 34.0f, Ctx.Palette.Text3, FontWeight::ExtraLight, TextAlign::Center);
        DrawText(Ctx, Cx, Cy + 10.0f, PsiStr, 46.0f, Ctx.Palette.Accent2, FontWeight::Light, TextAlign::Center);
        DrawText(Ctx, Cx + 34.0f, Cy + 10.0f, "]", 34.0f, Ctx.Palette.Text3, FontWeight::ExtraLight, TextAlign::Center);
        DrawText(Ctx, Ex, Cy + 50.0f, "psi · 24°C", 15.0f, Ctx.Palette.Text2, FontWeight::Light, Al);
    };
    DrawCorner(98.0f, 306.0f, "Front left", FStr, false);
    DrawCorner(398.0f, 306.0f, "Front right", FStr, true);
    DrawCorner(98.0f, 828.0f, "Rear left", RStr, false);
    DrawCorner(398.0f, 828.0f, "Rear right", RStr, true);

    // Sculpted top-down car silhouette matching ref_app_telemetry.png (x=178..317, y=406..742)
    DrawBox(Ctx, 184.0f, 406.0f, 128.0f, 326.0f, 6.0f, { 0.85f, 0.87f, 0.90f, 1.0f }, Ctx.Palette.Line2, 1.0f);
    DrawBox(Ctx, 206.0f, 412.0f, 84.0f, 82.0f, 3.0f, { 0.79f, 0.81f, 0.85f, 1.0f });
    DrawBox(Ctx, 198.0f, 496.0f, 100.0f, 184.0f, 4.0f, { 0.05f, 0.06f, 0.08f, 1.0f });
    DrawBox(Ctx, 214.0f, 540.0f, 68.0f, 62.0f, 3.0f, { 0.16f, 0.18f, 0.22f, 1.0f });
    DrawBox(Ctx, 200.0f, 682.0f, 96.0f, 28.0f, 3.0f, { 0.84f, 0.86f, 0.89f, 1.0f });
    DrawBox(Ctx, 184.0f, 712.0f, 128.0f, 22.0f, 3.0f, { 0.09f, 0.09f, 0.10f, 1.0f });
    DrawBox(Ctx, 190.0f, 722.0f, 116.0f, 12.0f, 2.0f, { 0.10f, 0.11f, 0.13f, 1.0f });
    DrawBox(Ctx, 196.0f, 734.0f, 104.0f, 5.0f, 2.0f, { 1.0f, 0.20f, 0.28f, 0.95f });
    DrawBox(Ctx, 178.0f, 448.0f, 15.0f, 60.0f, 5.0f, { 0.30f, 0.64f, 1.0f, 1.0f });
    DrawBox(Ctx, 303.0f, 448.0f, 15.0f, 60.0f, 5.0f, { 0.30f, 0.64f, 1.0f, 1.0f });
    DrawBox(Ctx, 178.0f, 628.0f, 15.0f, 64.0f, 5.0f, { 0.30f, 0.64f, 1.0f, 1.0f });
    DrawBox(Ctx, 303.0f, 628.0f, 15.0f, 64.0f, 5.0f, { 0.30f, 0.64f, 1.0f, 1.0f });
    DrawCircle(Ctx, 60.0f, 940.0f, 3.5f, Ctx.Palette.Accent);
    DrawText(Ctx, 72.0f, 940.0f, "Tyres below working temperature", 14.0f, Ctx.Palette.Text3, FontWeight::Light);

    // Center Card: Speedometer + Compass + Throttle/Brake + RPM (x=486..1474, y=168..968)
    DrawCard(Ctx, 486.0f, 168.0f, 988.0f, 800.0f);
    DrawText(Ctx, 560.0f, 355.0f, "Throttle 0%", 15.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1416.0f, 355.0f, "Brake 0%", 15.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);

    // _pedalArc matching ref_app_telemetry.png (Cy=634, R=276, a0=-155..a1=-25)
    constexpr float ArcCx = 980.0f, ArcCy = 634.0f, ArcR = 276.0f;
    DrawArc(Ctx, ArcCx, ArcCy, 232.0f, -180.0f, 0.0f, 1.4f, Ctx.Palette.Tick2);
    DrawArc(Ctx, ArcCx, ArcCy, 176.0f, -180.0f, 0.0f, 1.2f, Ctx.Palette.Tick2);
    DrawArc(Ctx, ArcCx, ArcCy, 120.0f, -180.0f, 0.0f, 1.2f, Ctx.Palette.Tick2);
    for (int I = 0; I <= 52; ++I)
    {
        const float Frac = static_cast<float>(I) / 52.0f;
        const float Ang = (-155.0f + Frac * 130.0f) * 3.14159265f / 180.0f;
        const float Ix = ArcCx + std::cos(Ang) * (ArcR - 18.0f);
        const float Iy = ArcCy + std::sin(Ang) * (ArcR - 18.0f);
        const float Ox = ArcCx + std::cos(Ang) * ArcR;
        const float Oy = ArcCy + std::sin(Ang) * ArcR;
        DrawLine(Ctx, Ix, Iy, Ox, Oy, 3.0f, Ctx.Palette.Tick2);
    }
    char SpdStr[16];
    std::snprintf(SpdStr, sizeof(SpdStr), "%d", static_cast<int>(std::lround(Reading.SpeedKph)));
    DrawText(Ctx, 980.0f, 460.0f, SpdStr, 166.0f, Ctx.Palette.Text, FontWeight::ExtraLight, TextAlign::Center);
    DrawText(Ctx, 980.0f, 554.0f, "km/h", 18.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawBox(Ctx, 948.0f, 574.0f, 64.0f, 52.0f, 16.0f, Ctx.Palette.Inset, Ctx.Palette.Line, 1.0f);
    DrawText(Ctx, 980.0f, 600.0f, "P", 28.0f, Ctx.Palette.Accent2, FontWeight::Medium, TextAlign::Center);

    // Bottom tapes row matching telemetry.js
    DrawLinearTape(Ctx, 512.0f, 842.0f, 192.0f, 44.0f, 0.0f, 300.0f, 0.0f, 15u, 1.1f);
    DrawText(Ctx, 720.0f, 850.0f, "000", 38.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, 720.0f, 878.0f, "km/h", 14.0f, Ctx.Palette.Text3, FontWeight::Light);

    DrawText(Ctx, 980.0f, 816.0f, "90° E", 24.0f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Center);
    DrawLinearTape(Ctx, 830.0f, 842.0f, 300.0f, 44.0f, 60.0f, 120.0f, 60.0f, 12u, 1.1f);
    DrawBox(Ctx, 973.0f, 870.0f, 14.0f, 12.0f, 2.0f, Ctx.Palette.Accent);

    DrawText(Ctx, 1156.0f, 850.0f, "820", 38.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, 1156.0f, 878.0f, "rpm", 14.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawLinearTape(Ctx, 1245.0f, 842.0f, 199.0f, 44.0f, 0.0f, 9.0f, 0.82f, 14u, 1.1f);

    DrawLine(Ctx, 508.0f, 910.0f, 1450.0f, 910.0f, 1.0f, Ctx.Palette.Line);
    DrawText(Ctx, 520.0f, 935.0f, "Parked · 82% · 376 km · 24°C", 15.5f, Ctx.Palette.Text2, FontWeight::Light);
    DrawText(Ctx, 1446.0f, 935.0f, "AWD · Auto 7", 15.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);

    // Right Column: G-force & Pitch/Roll (x=1492..1892, w=400)
    DrawCard(Ctx, 1492.0f, 168.0f, 400.0f, 391.0f);
    DrawCardTitle(Ctx, 1518.0f, 206.0f, "G-force", Ctx.Palette.Accent);
    DrawGForcePlot(Ctx, 1644.0f, 380.0f, 278.0f, Reading.LateralG, Reading.LongitudinalG);
    DrawText(Ctx, 1782.0f, 294.0f, "Combined", 14.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawBigNum(Ctx, 1782.0f, 336.0f, "0", ".00", "g", 44.0f);
    DrawText(Ctx, 1782.0f, 370.0f, "Peak lateral", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1782.0f, 388.0f, "0.00", 14.0f, Ctx.Palette.Text3, FontWeight::Regular);
    DrawText(Ctx, 1782.0f, 406.0f, "Peak accel", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1782.0f, 424.0f, "0.00", 14.0f, Ctx.Palette.Text3, FontWeight::Regular);
    DrawText(Ctx, 1782.0f, 442.0f, "Peak brake", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1782.0f, 460.0f, "0.00", 14.0f, Ctx.Palette.Text3, FontWeight::Regular);

    DrawCard(Ctx, 1492.0f, 577.0f, 400.0f, 391.0f);
    DrawCardTitle(Ctx, 1518.0f, 615.0f, "Pitch & roll", Ctx.Palette.Accent);
    DrawInclinometer(Ctx, 1603.0f, 769.0f, 176.0f, 0.0f, true);
    DrawInclinometer(Ctx, 1780.0f, 769.0f, 176.0f, 0.0f, false);
    DrawText(Ctx, 1554.0f, 926.0f, "Pitch", 14.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawBigNum(Ctx, 1598.0f, 926.0f, "0", ".0", "°", 34.0f);
    DrawText(Ctx, 1736.0f, 926.0f, "Roll", 14.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawBigNum(Ctx, 1774.0f, 926.0f, "0", ".0", "°", 34.0f);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                      5. COCKPIT
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppCockpit(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading&)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Cockpit", "Instrument cluster · Controlled Integrator", true, 1005u);
    DrawText(Ctx, 1884.0f, 94.0f, "Balance", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);
    DrawText(Ctx, 1884.0f, 118.0f, "40,000 EPC", 20.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Right);

    static constexpr const char* kNames[5] = {
        "Sport Chrono & G-Meter", "Apex Hockey-Stick Ribbon", "Luxury Filigree Medallion", "Cobalt Dual-Dial Showcase", "Grand Tourer 10K Quad-Wing"
    };
    static constexpr const char* kThumbNames[5] = {
        "Sport Chrono G-Meter", "Apex Hockey Ribbon", "Luxury Filigree", "Cobalt Dual-Dial", "GT 10K Quad-Wing"
    };
    static constexpr const char* kSubtitles[5] = {
        "Left Concentric Sport Dial · Flanking Arcs · G-Meter",
        "Curved-to-Linear Dot-Matrix Ramp · Octagonal Gear",
        "18k Champagne-Gold & Midnight Mandala Guilloché",
        "Electric-Blue Radar Fans · Dual Digital Dials & ISO Telltales",
        "Brushed-Titanium 0–10K Tach · 4 Concentric Fluid & Fuel Wings",
    };
    static constexpr const char* kDescLines[5][4] = {
        { "Matte obsidian single sport dial with floating coral", "perimeter needle, curved coolant/fuel flank bars, R-N-1", "gear row, and dedicated 3-ring G-Meter.", nullptr },
        { "Track-focused curved hockey-stick RPM ramp with", "blazing frontier cursor bar, crimson digital RPM box,", "elliptical drive-mode drum, and giant octagonal gear.", nullptr },
        { "Horological watch-case medallion featuring procedural", "sapphire-to-champagne-gold guilloché filigree,", "diamond-white needle, and hairline ivory numerals.", nullptr },
        { "Chamfered midnight-cobalt binnacle with dual 0–180", "km/h and 0–9000 RPM radar-fan dials, outer", "fuel/coolant arcs, and 8 ISO telltales.", nullptr },
        { "Machined gunmetal-titanium 0–10,000 RPM central", "tachometer with glowing bezel pips, ice-blue sword", "needle, MPH + R-N-1 + Trip A center stack, and 4", "concentric coolant/fuel/oil-temp/oil-pressure wings." },
    };
    static constexpr const char* kTags[5][3] = {
        { "Sport dial", "G-meter", "Flank bars" },
        { "Hockey-stick ramp", "Octagon gear", "Shift box" },
        { "Guilloché", "Watch case", "Ivory numerals" },
        { "Dual dial", "Radar fans", "ISO telltales" },
        { "10K tach", "Quad wings", "Trip stack" },
    };
    static constexpr const char* kPrices[5] = { "In use", "540 EPC", "1,600 EPC", "420 EPC", "2,200 EPC" };
    static constexpr const char* kMoods[5]  = { "Track day", "Time attack", "Grand luxe", "Daily", "Grand tourer" };
    static constexpr const char* kTach[5]   = { "0–8.5K rpm", "0–8.5K rpm", "0–8.5K rpm", "0–9K rpm", "0–10K rpm" };
    const uint32_t Idx = std::min<uint32_t>(State.SelectedClusterIdx, 4u);
    const bool Owned = ((State.OwnedClusterMask & (1u << Idx)) != 0u);
    const bool Equipped = (State.EquippedClusterIdx == Idx);

    // Crisp accent matching REF per cluster
    const RgbaColor AccentCol = (Idx == 1u) ? RgbaColor { 0.92f, 0.30f, 0.36f, 1.0f }
                              : (Idx == 2u) ? RgbaColor { 0.90f, 0.72f, 0.36f, 1.0f }
                              : (Idx == 3u) ? RgbaColor { 0.26f, 0.56f, 1.0f, 1.0f }
                              : (Idx == 4u) ? RgbaColor { 0.72f, 0.78f, 0.86f, 1.0f }
                                            : RgbaColor { 1.0f, 0.42f, 0.24f, 1.0f };

    // Left hero card (x=28..1400, y=168..760) matching exact REF Stage y=168..760, Binnacle y=263..739, Strip y=779..967
    DrawCard(Ctx, 28.0f, 168.0f, 1372.0f, 592.0f);
    char NumIdx[16];
    std::snprintf(NumIdx, sizeof(NumIdx), "0%u", Idx + 1u);
    DrawText(Ctx, 50.0f, 216.0f, NumIdx, 36.0f, AccentCol, FontWeight::ExtraLight);
    DrawText(Ctx, 92.0f, 220.0f, "/ 05", 15.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 129.0f, 216.0f, kNames[Idx], 22.5f, Ctx.Palette.Text, FontWeight::Regular);
    const float ChipX = (Idx == 0u) ? 404.0f : (Idx == 1u ? 442.0f : (Idx == 2u ? 444.0f : (Idx == 3u ? 440.0f : 464.0f)));
    if (Owned)
    {
        DrawBox(Ctx, ChipX, 198.0f, 94.0f, 36.0f, 18.0f, { 0.08f, 0.20f, 0.14f, 1.0f }, { 0.24f, 0.72f, 0.44f, 0.45f }, 1.0f);
        DrawGlyph(Ctx, "check", ChipX + 22.0f, 216.0f, 14.0f, { 0.34f, 0.88f, 0.56f, 1.0f });
        DrawText(Ctx, ChipX + 36.0f, 216.0f, "In use", 14.0f, { 0.34f, 0.88f, 0.56f, 1.0f }, FontWeight::Medium);
    }
    else
    {
        DrawChip(Ctx, ChipX, 198.0f, 36.0f, "Preview", false, "eye");
    }

    static constexpr std::string_view kModes[3] = { "Live", "Sweep", "Idle" };
    DrawSegmented(Ctx, 902.0f, 194.0f, 304.0f, 44.0f, kModes, State.ClusterStartupSweep ? 1u : 0u, 2401u);
    DrawButton(Ctx, 1218.0f, 194.0f, 156.0f, 44.0f, "Start-up", ButtonVariant::Tonal, "refresh", false, 2402u);

    DrawBox(Ctx, 49.0f, 263.0f, 1330.0f, 476.0f, 26.0f, { 0.020f, 0.024f, 0.027f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    {
        const AtlasUvRect VUv = Ctx.Atlas.QueryLiveViewportUv();
        const AtlasUvRect ClusterUv {
            VUv.UvMinX,
            VUv.UvMinY,
            VUv.UvMaxX,
            VUv.UvMinY + (VUv.UvMaxY - VUv.UvMinY) * (360.0f / 540.0f),
        };
        DrawAtlasQuad(Ctx, 79.33f, 263.0f, 1269.33f, 476.0f, ClusterUv, 0.0f);
    }
    DrawBox(Ctx, 68.0f, 736.0f, 1292.0f, 3.0f, 1.5f, { AccentCol.Red, AccentCol.Green, AccentCol.Blue, 0.55f });

    // Dual circular energy pods flanking bottom corners matching REF (cx=130.5, cy=658, r=60 & cx=1292, cy=648, r=52)
    DrawCircle(Ctx, 130.5f, 658.0f, 60.0f, { 0.055f, 0.060f, 0.075f, 0.96f }, { 1.0f, 1.0f, 1.0f, 0.22f }, 1.5f);
    DrawArc(Ctx, 130.5f, 658.0f, 49.0f, 130.0f, 410.0f, 2.0f, { 1.0f, 1.0f, 1.0f, 0.14f });
    DrawArc(Ctx, 130.5f, 658.0f, 43.0f, 130.0f, 398.0f, 8.0f, { 1.0f, 0.38f, 0.20f, 1.0f });
    DrawCircle(Ctx, 130.5f - 30.4f, 658.0f + 30.4f, 4.0f, { 1.0f, 1.0f, 1.0f, 0.95f });
    DrawCircle(Ctx, 130.5f + 33.8f, 658.0f + 26.5f, 4.0f, { 1.0f, 1.0f, 1.0f, 0.95f });
    DrawText(Ctx, 130.5f, 648.0f, "82", 24.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
    DrawText(Ctx, 130.5f, 674.0f, "80.4 kWh", 9.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);

    DrawCircle(Ctx, 1292.0f, 648.0f, 52.0f, { 0.055f, 0.060f, 0.075f, 0.96f }, { 1.0f, 1.0f, 1.0f, 0.22f }, 1.5f);
    DrawArc(Ctx, 1292.0f, 648.0f, 42.0f, 135.0f, 345.0f, 4.0f, { 1.0f, 0.42f, 0.24f, 1.0f });
    DrawText(Ctx, 1292.0f, 638.0f, "376", 20.0f, { 1.0f, 0.48f, 0.26f, 1.0f }, FontWeight::Medium, TextAlign::Center);
    DrawText(Ctx, 1292.0f, 662.0f, "46 km trip", 9.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);

    // Bottom 5 cluster thumbnails under left hero (x=28..1398, y=779..967) matching exact REF
    constexpr float Tw = 262.0f, Gap = 15.0f;
    for (uint32_t I = 0u; I < 5u; ++I)
    {
        const float X = 28.0f + static_cast<float>(I) * (Tw + Gap);
        const bool Sel = (I == Idx);
        const RgbaColor SelCol = (I == 3u) ? RgbaColor { 0.26f, 0.56f, 1.0f, 1.0f }
                               : (I == 2u) ? RgbaColor { 0.90f, 0.72f, 0.36f, 1.0f }
                               : (I == 4u) ? RgbaColor { 0.32f, 0.80f, 0.95f, 1.0f }
                                           : RgbaColor { 1.0f, 0.42f, 0.24f, 1.0f };
        DrawBox(Ctx, X, 779.0f, Tw, 188.0f, 22.0f, Ctx.Palette.Surface, Sel ? SelCol : Ctx.Palette.Edge, Sel ? 2.0f : 1.5f);
        DrawAtlasQuad(Ctx, X + 12.0f, 791.0f, Tw - 24.0f, 89.25f, Ctx.Atlas.QueryClusterThumbUv(I), 14.0f);
        char ShortIdx[8];
        std::snprintf(ShortIdx, sizeof(ShortIdx), "0%u", I + 1u);
        DrawText(Ctx, X + 14.0f, 900.0f, ShortIdx, 13.0f, Sel ? SelCol : Ctx.Palette.Text3, FontWeight::Regular);
        DrawText(Ctx, X + Tw - 14.0f, 900.0f, kPrices[I], 13.0f, (I == 0u) ? Ctx.Palette.Ok : Ctx.Palette.Text2, FontWeight::Regular, TextAlign::Right);
        DrawText(Ctx, X + 14.0f, 922.5f, kThumbNames[I], 15.5f, Ctx.Palette.Text, FontWeight::SemiBold);
        DrawText(Ctx, X + 14.0f, 943.5f, kMoods[I], 12.5f, Ctx.Palette.Text3, FontWeight::Regular);
        Ctx.AddHit(X, 779.0f, Tw, 188.0f, 2410u, static_cast<int32_t>(I));
    }

    // Right column (x=1422..1892, y=168..960) matching REF y_right=[168, 191..250]
    DrawCard(Ctx, 1422.0f, 168.0f, 470.0f, 792.0f);
    DrawBox(Ctx, 1449.0f, 191.0f, 416.0f, 59.0f, 29.5f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
    DrawBox(Ctx, State.CockpitDisplayTab ? 1659.0f : 1454.0f, 196.0f, 201.0f, 49.0f, 24.5f, Ctx.Palette.Surface3);
    DrawText(Ctx, 1477.0f, 220.5f, "Design", 16.5f, !State.CockpitDisplayTab ? Ctx.Palette.Text : Ctx.Palette.Text2, !State.CockpitDisplayTab ? FontWeight::Medium : FontWeight::Light);
    DrawText(Ctx, 1682.0f, 220.5f, "Display", 16.5f, State.CockpitDisplayTab ? Ctx.Palette.Text : Ctx.Palette.Text2, State.CockpitDisplayTab ? FontWeight::Medium : FontWeight::Light);
    Ctx.AddHit(1449.0f, 191.0f, 208.0f, 59.0f, 2403u, 0);
    Ctx.AddHit(1657.0f, 191.0f, 208.0f, 59.0f, 2403u, 1);

    if (!State.CockpitDisplayTab)
    {
        if (Idx == 3u)
        {
            DrawText(Ctx, 1446.0f, 286.0f, "Electric-Blue Radar Fans · Dual Digital Dials & ISO", 16.5f, Ctx.Palette.Text2, FontWeight::Light);
            DrawText(Ctx, 1446.0f, 309.0f, "Telltales", 16.5f, Ctx.Palette.Text2, FontWeight::Light);
        }
        else if (Idx == 4u)
        {
            DrawText(Ctx, 1446.0f, 286.0f, "Brushed-Titanium 0–10K Tach · 4 Concentric Fluid &", 16.5f, Ctx.Palette.Text2, FontWeight::Light);
            DrawText(Ctx, 1446.0f, 309.0f, "Fuel Wings", 16.5f, Ctx.Palette.Text2, FontWeight::Light);
        }
        else
        {
            DrawText(Ctx, 1446.0f, 286.0f, kSubtitles[Idx], 16.0f, Ctx.Palette.Text2, FontWeight::Light);
        }
        const float DescY0 = (Idx >= 3u) ? 351.0f : 327.0f;
        for (int L = 0; L < 4; ++L)
        {
            if (kDescLines[Idx][L] != nullptr)
                DrawText(Ctx, 1446.0f, DescY0 + static_cast<float>(L) * 26.0f, kDescLines[Idx][L], 16.5f, Ctx.Palette.Text, FontWeight::Light);
        }

        const float ChipsY = (Idx == 4u) ? 458.0f : ((Idx == 3u) ? 432.0f : 408.0f);
        const float BoxY   = (Idx == 4u) ? 504.0f : ((Idx == 3u) ? 478.0f : 454.0f);
        float TagX = 1446.0f;
        for (int T = 0; T < 3; ++T)
        {
            float TwTag = 0.0f;
            DrawChip(Ctx, TagX, ChipsY, 30.0f, kTags[Idx][T], false, {}, 0u, 0, &TwTag);
            TagX += TwTag + 6.0f;
        }

        DrawBox(Ctx, 1446.0f, BoxY, 134.0f, 72.0f, 16.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, 1462.0f, BoxY + 27.0f, "Tach", 13.5f, Ctx.Palette.Text3, FontWeight::Light);
        DrawText(Ctx, 1462.0f, BoxY + 53.0f, kTach[Idx], 16.5f, Ctx.Palette.Text, FontWeight::SemiBold);
        DrawBox(Ctx, 1590.0f, BoxY, 134.0f, 72.0f, 16.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, 1606.0f, BoxY + 27.0f, "Mood", 13.5f, Ctx.Palette.Text3, FontWeight::Light);
        DrawText(Ctx, 1606.0f, BoxY + 53.0f, kMoods[Idx], 16.5f, Ctx.Palette.Text, FontWeight::SemiBold);
        DrawBox(Ctx, 1734.0f, BoxY, 134.0f, 72.0f, 16.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, 1750.0f, BoxY + 27.0f, "Price", 13.5f, Ctx.Palette.Text3, FontWeight::Light);
        DrawText(Ctx, 1750.0f, BoxY + 53.0f, Owned ? "Included" : kPrices[Idx], 16.5f, Owned ? Ctx.Palette.Ok : Ctx.Palette.Text, FontWeight::SemiBold);

        if (Owned && Equipped)
        {
            DrawBox(Ctx, 1446.0f, 834.0f, 422.0f, 59.0f, 29.5f, { 0.145f, 0.149f, 0.165f, 1.0f }, Ctx.Palette.Edge, 1.0f);
            DrawGlyph(Ctx, "check", 1592.0f, 863.5f, 18.0f, Ctx.Palette.Text3);
            DrawText(Ctx, 1666.0f, 863.5f, "Your cluster", 18.0f, Ctx.Palette.Text3, FontWeight::Medium, TextAlign::Center);
            Ctx.AddHit(1446.0f, 834.0f, 422.0f, 59.0f, 2404u);
        }
        else if (Owned)
        {
            DrawButton(Ctx, 1446.0f, 834.0f, 422.0f, 59.0f, "Use cluster", ButtonVariant::Filled, "check", false, 2404u);
        }
        else
        {
            char BuyStr[32];
            std::snprintf(BuyStr, sizeof(BuyStr), "Buy · %s", kPrices[Idx]);
            DrawButton(Ctx, 1446.0f, 834.0f, 422.0f, 59.0f, BuyStr, ButtonVariant::Filled, "lock", false, 2404u);
        }
        uint32_t OwnedCount = 0u;
        for (uint32_t B = 0u; B < 5u; ++B) { if ((State.OwnedClusterMask & (1u << B)) != 0u) ++OwnedCount; }
        char CollStr[16];
        std::snprintf(CollStr, sizeof(CollStr), "%u / 5", OwnedCount);
        DrawText(Ctx, 1446.0f, 919.5f, "Collection", 14.5f, Ctx.Palette.Text3, FontWeight::Regular);
        DrawText(Ctx, 1868.0f, 919.5f, CollStr, 14.5f, Ctx.Palette.Text, FontWeight::SemiBold, TextAlign::Right);
        DrawBox(Ctx, 1446.0f, 937.0f, 422.0f, 3.0f, 1.5f, Ctx.Palette.Surface3);
        DrawBox(Ctx, 1446.0f, 937.0f, 422.0f * (static_cast<float>(OwnedCount) / 5.0f), 3.0f, 1.5f, AccentCol);
    }
    else
    {
        DrawText(Ctx, 1446.0f, 288.0f, "DRIVE MODE", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawRow(Ctx, 1446.0f, 302.0f, 422.0f, 68.0f, {}, "Follow Tune", "Use the gearbox shift mode set in Tune");
        DrawToggle(Ctx, 1782.0f, 314.0f, true, 2420u);
        static constexpr std::string_view kDriveModes[4] = { "Comfort", "Sport", "Track", "Drift" };
        DrawSegmented(Ctx, 1446.0f, 382.0f, 422.0f, 46.0f, kDriveModes, 1u, 2421u);

        DrawText(Ctx, 1446.0f, 465.0f, "START-UP", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawRow(Ctx, 1446.0f, 478.0f, 422.0f, 68.0f, {}, "Start-up animation", "Play the design's calibration sweep at ignition");
        DrawToggle(Ctx, 1782.0f, 490.0f, State.ClusterStartupSweep, 2401u);
        DrawButton(Ctx, 1446.0f, 553.0f, 200.0f, 44.0f, "Replay start-up", ButtonVariant::Tonal, "refresh", true, 2402u);

        DrawText(Ctx, 1446.0f, 628.0f, "BRIGHTNESS", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawText(Ctx, 1446.0f, 666.0f, "Cluster brightness", 15.0f, Ctx.Palette.Text, FontWeight::Light);
        DrawBox(Ctx, 1446.0f, 686.0f, 82.0f, 44.0f, 14.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, 1487.0f, 708.0f, "100", 16.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
        DrawText(Ctx, 1540.0f, 708.0f, "%", 14.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawBox(Ctx, 1564.0f, 686.0f, 304.0f, 44.0f, 22.0f, Ctx.Palette.Surface2);
        DrawCircle(Ctx, 1846.0f, 708.0f, 20.0f, Ctx.Palette.Text);

        DrawText(Ctx, 1446.0f, 766.0f, "ENERGY GAUGES", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawRow(Ctx, 1446.0f, 784.0f, 422.0f, 68.0f, {}, "Show energy pods", "Battery electric · digital pods in the cluster");
        DrawToggle(Ctx, 1782.0f, 796.0f, true, 2423u);
        DrawText(Ctx, 1446.0f, 892.0f, "Left pod", 15.0f, Ctx.Palette.Text, FontWeight::Light);
        DrawBox(Ctx, 1554.0f, 868.0f, 314.0f, 46.0f, 16.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, 1574.0f, 891.0f, "Level", 15.0f, Ctx.Palette.Text, FontWeight::Regular);
        DrawGlyph(Ctx, "chevDown", 1848.0f, 891.0f, 16.0f, Ctx.Palette.Text3);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                      6. ENERGY
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppEnergy(const UiContext& Ctx, const FrontierOsState& State, const VehicleInstrumentReading&)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, { 0.043f, 0.043f, 0.051f, 1.0f });
    EncodeAppBar(Ctx, "Energy", "Battery electric · Controlled Integrator", true, 1005u);

    DrawBox(Ctx, 1726.0f, 88.5f, 162.0f, 43.0f, 21.5f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
    DrawCircle(Ctx, 1750.5f, 109.5f, 13.0f, { 0.14f, 0.78f, 0.44f, 1.0f });
    DrawGlyph(Ctx, "bolt", 1750.5f, 109.5f, 14.0f, { 0.04f, 0.08f, 0.05f, 1.0f });
    DrawText(Ctx, 1772.0f, 109.5f, "860.00 VLT", 16.0f, Ctx.Palette.Text, FontWeight::SemiBold);

    // Top-left Powertrain Hero Card (x=32..1304, y=168..648) matching exact REF stage + PowertrainRight x=929..1244
    DrawBox(Ctx, 32.0f, 168.0f, 1272.0f, 480.0f, 26.0f, { 0.082f, 0.082f, 0.094f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    DrawBox(Ctx, 61.0f, 194.0f, 834.0f, 428.0f, 22.0f, { 0.110f, 0.114f, 0.129f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    Ctx.PushClip(63.0f, 196.0f, 830.0f, 424.0f);
    for (int S = 0; S < 64; ++S)
    {
        const float T = static_cast<float>(S) / 63.0f;
        const float Sh = 424.0f / 64.0f;
        DrawBox(Ctx, 63.0f, 196.0f + static_cast<float>(S) * Sh, 830.0f, Sh + 0.5f, 0.0f,
                { 0.110f - 0.024f * T, 0.114f - 0.028f * T, 0.129f - 0.027f * T, 1.0f });
    }
    Ctx.PopClip();
    DrawBox(Ctx, 612.0f, 508.0f, 192.0f, 22.0f, 11.0f, { 1.0f, 0.18f, 0.68f, 0.12f });
    static constexpr const char* kModes[4] = { "GAS", "DIESEL", "HYBRID", "ELECTRIC" };
    static constexpr float kModeX[3] = { 216.0f, 365.0f, 519.0f };
    for (uint32_t I = 0u; I < 3u; ++I)
    {
        const float Mx = kModeX[I];
        DrawGlyph(Ctx, (I == 2u) ? "plug" : "fuel", Mx, 392.0f, 68.0f, { 1.0f, 1.0f, 1.0f, 0.42f });
        if (I == 0u)
        {
            DrawBox(Ctx, Mx - 14.0f, 378.0f, 24.0f, 24.0f, 5.0f, { 0.14f, 0.56f, 0.78f, 0.65f });
            DrawText(Ctx, Mx - 2.0f, 390.0f, "G", 17.0f, { 1, 1, 1, 0.85f }, FontWeight::Bold, TextAlign::Center);
        }
        if (I == 1u)
        {
            DrawBox(Ctx, Mx - 14.0f, 378.0f, 24.0f, 24.0f, 5.0f, { 0.78f, 0.60f, 0.18f, 0.65f });
            DrawText(Ctx, Mx - 2.0f, 390.0f, "D", 17.0f, { 0.08f, 0.08f, 0.09f, 0.85f }, FontWeight::Bold, TextAlign::Center);
        }
        if (I == 2u) DrawArc(Ctx, Mx, 386.0f, 26.0f, 180.0f, 360.0f, 4.5f, { 0.24f, 0.72f, 0.44f, 0.70f });
        DrawText(Ctx, Mx, 470.0f, kModes[I], 16.0f, Ctx.Palette.Text3, FontWeight::Regular, TextAlign::Center, 0.04f);
    }
    // Vertical ELECTRIC battery hero matching ref_app_energy.png (BatBox 676..744, y=272..397, cap 693..726)
    DrawBox(Ctx, 693.0f, 272.0f, 34.0f, 14.0f, 4.0f, { 1.0f, 1.0f, 1.0f, 0.96f });
    DrawBox(Ctx, 676.0f, 283.0f, 68.0f, 114.0f, 14.0f, { 0.08f, 0.085f, 0.105f, 0.9f }, { 1.0f, 1.0f, 1.0f, 0.96f }, 5.0f);
    DrawGlyph(Ctx, "bolt", 710.0f, 335.0f, 46.0f, { 1.0f, 0.18f, 0.62f, 1.0f });
    DrawBox(Ctx, 692.0f, 371.0f, 36.0f, 4.5f, 2.0f, { 1.0f, 1.0f, 1.0f, 0.90f });
    DrawBox(Ctx, 692.0f, 382.0f, 36.0f, 4.5f, 2.0f, { 1.0f, 1.0f, 1.0f, 0.90f });
    DrawText(Ctx, 709.5f, 452.5f, "ELECTRIC", 34.5f, Ctx.Palette.Text, FontWeight::Bold, TextAlign::Center, 0.14f);
    DrawBox(Ctx, 617.0f, 491.0f, 185.0f, 21.0f, 10.5f, { 1.0f, 0.18f, 0.68f, 0.18f });
    DrawBox(Ctx, 621.0f, 498.0f, 177.0f, 7.0f, 3.5f, { 1.0f, 0.18f, 0.68f, 1.0f });

    DrawText(Ctx, 929.0f, 235.5f, "POWERTRAIN", 13.0f, Ctx.Palette.Text3, FontWeight::Regular, TextAlign::Left, 0.10f);
    DrawText(Ctx, 929.0f, 277.0f, "Battery electric", 33.5f, Ctx.Palette.Text, FontWeight::Bold);
    DrawText(Ctx, 929.0f, 320.0f, "Tri-motor · 98 kWh battery · 800 V", 14.5f, Ctx.Palette.Text3, FontWeight::Regular);
    char PctStr[16], KmStr[16];
    std::snprintf(PctStr, sizeof(PctStr), "%d", static_cast<int>(std::lround(State.FuelChargePct)));
    std::snprintf(KmStr, sizeof(KmStr), "%d", static_cast<int>(std::lround(State.RangeKm)));
    DrawText(Ctx, 929.0f, 383.0f, KmStr, 64.0f, Ctx.Palette.Text, FontWeight::Regular);
    DrawText(Ctx, 1052.0f, 399.0f, "km range", 15.5f, Ctx.Palette.Text3, FontWeight::Regular);
    DrawText(Ctx, 929.0f, 449.0f, "Battery", 13.0f, Ctx.Palette.Text3, FontWeight::Regular);
    DrawText(Ctx, 983.0f, 449.0f, "82%", 16.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, 1244.0f, 449.0f, "80.4 / 98 kWh", 13.5f, Ctx.Palette.Text3, FontWeight::Regular, TextAlign::Right);
    DrawBox(Ctx, 929.0f, 470.0f, 315.0f, 10.0f, 5.0f, Ctx.Palette.Inset);
    DrawBox(Ctx, 929.0f, 470.0f, 258.0f, 10.0f, 5.0f, { 1.0f, 0.18f, 0.68f, 1.0f });
    DrawBox(Ctx, 975.0f, 464.0f, 2.5f, 18.0f, 1.25f, { 1, 1, 1, 0.85f });

    // Bottom-left Digital gauges card (x=32..1304, y=672..966) matching REF cx=137+I*177, dial r=76, sel ring r=84
    DrawBox(Ctx, 32.0f, 672.0f, 1272.0f, 294.0f, 26.0f, { 0.082f, 0.082f, 0.094f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 58.0f, 706.0f, "Digital gauges", 18.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, 58.0f, 729.0f, "Tap a gauge to show it in the instrument cluster · two slots", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1274.0f, 712.0f, "Open Cockpit  ›", 14.0f, Ctx.Palette.Accent, FontWeight::Regular, TextAlign::Right);

    const char* GNames[7] = { "Level", "Range", "Consumption", "Fuel flap", "Low level", "Stations", "Route" };
    for (uint32_t I = 0u; I < 7u; ++I)
    {
        const float Gcx = 137.0f + static_cast<float>(I) * 177.0f;
        const float Gcy = 834.0f;
        const bool SelSlot = (I < 2u);
        if (SelSlot)
        {
            DrawCircle(Ctx, Gcx, Gcy, 84.0f, { 0.043f, 0.043f, 0.051f, 1.0f }, { 0.96f, 0.36f, 0.16f, 0.92f }, 2.0f);
        }
        DrawCircle(Ctx, Gcx, Gcy, 76.0f, { 0.118f, 0.118f, 0.133f, 1.0f }, SelSlot ? RgbaColor { 0, 0, 0, 0 } : Ctx.Palette.Edge, SelSlot ? 0.0f : 1.0f);
        if (I == 0u)
        {
            DrawCircle(Ctx, Gcx, Gcy, 67.0f, { 0, 0, 0, 0 }, { 0.23f, 0.23f, 0.25f, 1.0f }, 2.0f);
            for (int T = 0; T < 24; ++T)
            {
                const float Ang = (135.0f + static_cast<float>(T) * 11.25f) * 3.14159265f / 180.0f;
                const bool Lit = (T < 20);
                DrawLine(Ctx, Gcx + std::cos(Ang) * 44.0f, Gcy + std::sin(Ang) * 44.0f,
                         Gcx + std::cos(Ang) * 57.0f, Gcy + std::sin(Ang) * 57.0f, 6.0f,
                         Lit ? RgbaColor { 1.0f, 0.35f, 0.12f, 1.0f } : RgbaColor { 1, 1, 1, 0.16f });
            }
            DrawText(Ctx, Gcx, Gcy - 9.0f, PctStr, 34.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, Gcx, Gcy + 20.0f, "80.4 kWh", 10.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
            DrawBox(Ctx, Gcx + 32.0f, 744.0f, 44.0f, 20.0f, 10.0f, { 0.86f, 0.34f, 0.18f, 1.0f });
            DrawText(Ctx, Gcx + 54.0f, 754.0f, "LEFT", 10.0f, { 1, 1, 1, 1 }, FontWeight::Bold, TextAlign::Center);
        }
        else if (I == 1u)
        {
            DrawCircle(Ctx, Gcx, Gcy, 67.0f, { 0, 0, 0, 0 }, { 0.23f, 0.23f, 0.25f, 1.0f }, 2.0f);
            for (int T = 0; T < 24; ++T)
            {
                const float Ang = (135.0f + static_cast<float>(T) * 11.25f) * 3.14159265f / 180.0f;
                const bool Lit = (T < 18);
                DrawLine(Ctx, Gcx + std::cos(Ang) * 47.0f, Gcy + std::sin(Ang) * 47.0f,
                         Gcx + std::cos(Ang) * 55.0f, Gcy + std::sin(Ang) * 55.0f, 2.5f,
                         Lit ? RgbaColor { 1.0f, 0.35f, 0.12f, 0.70f } : RgbaColor { 1, 1, 1, 0.14f });
            }
            DrawArc(Ctx, Gcx, Gcy, 61.0f, 135.0f, 325.0f, 5.0f, { 1.0f, 0.35f, 0.12f, 1.0f });
            DrawText(Ctx, Gcx, Gcy - 13.0f, KmStr, 34.0f, { 1.0f, 0.48f, 0.26f, 1.0f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, Gcx, Gcy + 16.0f, "46 km trip", 11.0f, Ctx.Palette.Text3, FontWeight::Regular, TextAlign::Center);
            DrawBox(Ctx, Gcx + 30.0f, 744.0f, 48.0f, 20.0f, 10.0f, { 0.86f, 0.34f, 0.18f, 1.0f });
            DrawText(Ctx, Gcx + 54.0f, 754.0f, "RIGHT", 10.0f, { 1, 1, 1, 1 }, FontWeight::Bold, TextAlign::Center);
        }
        else if (I == 2u)
        {
            DrawCircle(Ctx, Gcx, Gcy, 67.0f, { 0, 0, 0, 0 }, { 0.23f, 0.23f, 0.25f, 1.0f }, 2.0f);
            for (int T = 0; T < 24; ++T)
            {
                const float Ang = (135.0f + static_cast<float>(T) * 11.25f) * 3.14159265f / 180.0f;
                DrawLine(Ctx, Gcx + std::cos(Ang) * 46.0f, Gcy + std::sin(Ang) * 46.0f,
                         Gcx + std::cos(Ang) * 56.0f, Gcy + std::sin(Ang) * 56.0f, 3.0f, { 0.173f, 0.176f, 0.192f, 1.0f });
            }
            DrawText(Ctx, Gcx, Gcy - 14.5f, "0.0", 30.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, Gcx, Gcy + 10.5f, "kWh/100 km", 10.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
            DrawText(Ctx, Gcx, Gcy + 36.5f, "avg 21.4", 11.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
        }
        else if (I == 5u)
        {
            DrawCircle(Ctx, Gcx, Gcy, 58.0f, { 0, 0, 0, 0 }, Ctx.Palette.Edge, 1.0f);
            DrawCircle(Ctx, Gcx, Gcy, 36.0f, { 0, 0, 0, 0 }, Ctx.Palette.Edge, 1.0f);
            DrawCircle(Ctx, Gcx, Gcy, 18.0f, { 1.0f, 0.42f, 0.24f, 1.0f });
            DrawGlyph(Ctx, "location", Gcx, Gcy, 18.0f, { 1, 1, 1, 1 });
        }
        else if (I == 6u)
        {
            DrawText(Ctx, Gcx, 770.0f, "N", 11.5f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, Gcx, 898.0f, "S", 11.5f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, Gcx - 60.0f, Gcy, "W", 11.5f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, Gcx + 60.0f, Gcy, "E", 11.5f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Center);
            DrawLine(Ctx, Gcx - 10.0f, 868.0f, Gcx + 12.0f, 798.0f, 3.0f, { 1.0f, 0.42f, 0.24f, 1.0f });
            DrawCircle(Ctx, Gcx + 4.0f, 832.0f, 7.0f, { 1, 1, 1, 1 });
        }
        else if (I == 3u)
        {
            DrawGlyph(Ctx, "lock", Gcx - 24.0f, Gcy, 32.0f, Ctx.Palette.Text3);
            DrawBox(Ctx, Gcx + 12.0f, Gcy - 44.0f, 38.0f, 88.0f, 10.0f, { 0, 0, 0, 0 }, Ctx.Palette.Text3, 1.5f);
        }
        else
        {
            DrawGlyph(Ctx, "warning", Gcx, Gcy - 22.0f, 32.0f, Ctx.Palette.Text3);
            DrawBox(Ctx, Gcx - 26.0f, Gcy + 16.0f, 52.0f, 22.0f, 8.0f, { 0, 0, 0, 0 }, Ctx.Palette.Text3, 1.5f);
        }
        DrawText(Ctx, Gcx, 935.0f, GNames[I], 13.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    }

    // Right Fill up / Charging Panel (x=1328..1888, y=168..966)
    DrawCard(Ctx, 1328.0f, 168.0f, 560.0f, 798.0f);
    DrawBox(Ctx, 1352.0f, 189.0f, 512.0f, 59.0f, 29.5f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
    DrawBox(Ctx, 1357.0f, 194.0f, 165.0f, 49.0f, 24.5f, { 0.204f, 0.212f, 0.231f, 1.0f });
    DrawText(Ctx, 1381.0f, 219.5f, "Fill up", 16.0f, Ctx.Palette.Text, FontWeight::SemiBold);
    DrawText(Ctx, 1549.0f, 219.5f, "Settings", 16.0f, Ctx.Palette.Text2, FontWeight::Regular);
    DrawText(Ctx, 1717.0f, 219.5f, "History", 16.0f, Ctx.Palette.Text2, FontWeight::Regular);
    DrawText(Ctx, 1354.0f, 283.5f, "CHARGER", 12.0f, Ctx.Palette.Text3, FontWeight::Medium);

    const char* Chargers[4] = { "Home wall box", "Public AC", "DC fast", "Ultra-fast 800 V" };
    const char* ChargerSub[4] = { "11 kW · 0.32 CR/kWh", "22 kW · 0.45 CR/kWh", "150 kW · 0.62 CR/kWh", "350 kW · 0.74 CR/kWh" };
    static constexpr const char* kChargerGlyph[4] = { "home", "plug", "bolt", "bolt" };
    for (uint32_t I = 0u; I < 4u; ++I)
    {
        const float Cx = 1352.0f + static_cast<float>(I % 2u) * 262.0f;
        const float Cy = 301.0f + static_cast<float>(I / 2u) * 114.0f;
        const bool Sel = (I == 2u);
        DrawBox(Ctx, Cx, Cy, 250.0f, 102.0f, 18.0f, Ctx.Palette.Surface, Sel ? RgbaColor { 1.0f, 0.18f, 0.68f, 1.0f } : Ctx.Palette.Edge, Sel ? 2.0f : 1.0f);
        DrawGlyph(Ctx, kChargerGlyph[I], Cx + 24.0f, Cy + 24.0f, 16.0f, Sel ? RgbaColor { 1.0f, 0.18f, 0.68f, 1.0f } : Ctx.Palette.Text3);
        DrawText(Ctx, Cx + 18.0f, Cy + 56.0f, Chargers[I], 16.5f, Ctx.Palette.Text, FontWeight::SemiBold);
        DrawText(Ctx, Cx + 18.0f, Cy + 80.0f, ChargerSub[I], 12.5f, Ctx.Palette.Text3, FontWeight::Regular);
    }

    DrawText(Ctx, 1354.0f, 545.0f, "AMOUNT", 12.0f, Ctx.Palette.Text3, FontWeight::Medium);
    DrawText(Ctx, 1354.0f, 577.5f, "Charge to", 14.5f, Ctx.Palette.Text2, FontWeight::Light);
    DrawBox(Ctx, 1352.0f, 596.0f, 88.0f, 49.0f, 14.0f, { 0.0f, 0.0f, 0.0f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 1396.0f, 620.5f, "90", 17.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
    DrawBox(Ctx, 1444.0f, 596.0f, 42.0f, 49.0f, 14.0f, { 0.110f, 0.114f, 0.125f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 1465.0f, 620.5f, "%", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawBox(Ctx, 1498.0f, 596.0f, 362.0f, 49.0f, 24.5f, Ctx.Palette.Surface2);
    DrawCircle(Ctx, 1664.0f, 620.5f, 21.0f, Ctx.Palette.Text);
    static constexpr const char* kRowLbls[4] = { "Adds", "Charger", "Time", "Range after" };
    static constexpr const char* kRowVals[4] = { "7.8 kWh", "DC fast · 150 kW", "4 min", "412 km" };
    for (uint32_t R = 0u; R < 4u; ++R)
    {
        const float Ry = 670.0f + static_cast<float>(R) * 35.0f;
        if (R < 3u) DrawLine(Ctx, 1352.0f, Ry + 34.5f, 1864.0f, Ry + 34.5f, 1.0f, Ctx.Palette.Line);
        DrawText(Ctx, 1370.0f, Ry + 16.5f, kRowLbls[R], 13.5f, Ctx.Palette.Text3, FontWeight::Regular);
        DrawText(Ctx, 1846.0f, Ry + 16.5f, kRowVals[R], 13.5f, Ctx.Palette.Text, FontWeight::Regular, TextAlign::Right);
    }
    DrawText(Ctx, 1368.0f, 840.0f, "Total", 16.0f, Ctx.Palette.Text2, FontWeight::Regular);
    DrawText(Ctx, 1775.0f, 840.0f, "7.84 VLT", 24.0f, Ctx.Palette.Text, FontWeight::Bold, TextAlign::Right);
    DrawText(Ctx, 1846.0f, 840.0f, "≈ 4.86 CR", 13.0f, Ctx.Palette.Text2, FontWeight::Regular, TextAlign::Right);
    DrawBox(Ctx, 1352.0f, 891.0f, 512.0f, 52.0f, 26.0f, { 0.953f, 0.953f, 0.961f, 1.0f });
    DrawGlyph(Ctx, "bolt", 1506.0f, 922.0f, 17.0f, { 0.05f, 0.05f, 0.06f, 1.0f });
    DrawText(Ctx, 1623.0f, 922.5f, "Start charging · 7.84 VLT", 17.5f, { 0.05f, 0.05f, 0.06f, 1.0f }, FontWeight::SemiBold, TextAlign::Center);
}

} // namespace Frontier::Components::Instrumentation::FrontierOs

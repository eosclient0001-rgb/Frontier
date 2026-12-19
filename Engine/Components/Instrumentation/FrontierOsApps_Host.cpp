/*============================================================================================================================================
                                                          FRONTIEROSAPPS_HOST.CPP
============================================================================================================================================*/
// 🧩 1:1 C++20 System, Commerce & Social Applications: Marketplace, Settings, Gallery, Team Radio, Messages, Exchange, Connect, Wallet, Magazines, Games

#include "Engine/Components/Instrumentation/FrontierOsApps.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>

namespace Frontier::Components::Instrumentation::FrontierOs
{
namespace
{

void FormatCommaUint(uint32_t Val, char* Out, std::size_t Cap) noexcept
{
    if (Val >= 1000u)
    {
        std::snprintf(Out, Cap, "%u,%03u", Val / 1000u, Val % 1000u);
    }
    else
    {
        std::snprintf(Out, Cap, "%u", Val);
    }
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                    7. MARKETPLACE (STORE)
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppStore(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    DrawBox(Ctx, 22.0f, 80.0f, 58.0f, 58.0f, 29.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
    DrawGlyph(Ctx, "chevLeft", 51.0f, 109.0f, 17.0f, Ctx.Palette.Text);
    Ctx.AddHit(22.0f, 80.0f, 58.0f, 58.0f, 1005u, 0);
    DrawText(Ctx, 121.0f, 110.0f, "Marketplace", 36.0f, Ctx.Palette.Text, FontWeight::Regular);

    // Search bar + Top pill bar + Balance 40,000 EPC
    DrawBox(Ctx, 346.0f, 80.0f, 414.0f, 60.0f, 30.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
    DrawGlyph(Ctx, "search", 378.0f, 110.0f, 19.0f, Ctx.Palette.Text3);
    DrawText(Ctx, 404.0f, 110.0f, "Search games, magazines, themes…", 16.5f, Ctx.Palette.Text3, FontWeight::Light);

    static constexpr std::string_view kLabels[8] = {
        "Discover", "Games", "Magazines", "Themes", "Live scenes", "Liveries", "Clusters", "Library"
    };
    DrawSegmented(Ctx, 774.0f, 80.0f, 948.0f, 60.0f, kLabels, static_cast<uint32_t>(State.ActiveStoreSection) % 8u, 3010u);

    char BalStr[48], NumStr[24];
    FormatCommaUint(State.EpiccoinBalance, NumStr, sizeof(NumStr));
    std::snprintf(BalStr, sizeof(BalStr), "%s EPC", NumStr);
    DrawLine(Ctx, 1744.0f, 84.0f, 1744.0f, 134.0f, 1.0f, Ctx.Palette.Line);
    DrawText(Ctx, 1882.0f, 92.0f, "Balance", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);
    DrawText(Ctx, 1882.0f, 117.0f, BalStr, 22.0f, Ctx.Palette.Text, FontWeight::Light, TextAlign::Right);

    constexpr float Cx = 48.0f, Cw = 1824.0f;
    if (State.ActiveStoreSection == StoreSection::Featured || State.ActiveStoreSection == StoreSection::Games)
    {
        // Featured Hero Banner: Neon Drift (y=188..588; blurred left backdrop + crisp pixel-matched car right x=669..1870)
        DrawBox(Ctx, Cx, 188.0f, Cw, 400.0f, 32.0f, { 0.165f, 0.075f, 0.212f, 1.0f }, Ctx.Palette.Edge, 1.0f);
        {
            const AtlasUvRect Luv = Ctx.Atlas.QueryStoreHeroLeftBlurUv();
            const AtlasUvRect Ruv = Ctx.Atlas.QueryStoreHeroUv();
            DrawAtlasQuad(Ctx, Cx + 2.0f, 190.0f, 621.0f, 396.0f, Luv, 30.0f);
            DrawAtlasQuad(Ctx, 669.0f, 190.0f, 1201.0f, 396.0f, Ruv, 30.0f);
            // Fill the inner 32x32 corners at x=669 so the seam is straight without rounding notches
            const float LUs = Luv.UvMaxX - Luv.UvMinX, LVs = Luv.UvMaxY - Luv.UvMinY;
            const float RUs = Ruv.UvMaxX - Ruv.UvMinX, RVs = Ruv.UvMaxY - Ruv.UvMinY;
            const float Lx = 32.0f / 621.0f, Ly = 32.0f / 396.0f;
            const float Rx = 32.0f / 1201.0f, Ry = 32.0f / 396.0f;
            DrawAtlasQuad(Ctx, 639.0f, 190.0f, 32.0f, 32.0f, { Luv.UvMaxX - Lx * LUs, Luv.UvMinY, Luv.UvMaxX, Luv.UvMinY + Ly * LVs }, 0.0f);
            DrawAtlasQuad(Ctx, 639.0f, 554.0f, 32.0f, 32.0f, { Luv.UvMaxX - Lx * LUs, Luv.UvMaxY - Ly * LVs, Luv.UvMaxX, Luv.UvMaxY }, 0.0f);
            DrawAtlasQuad(Ctx, 669.0f, 190.0f, 32.0f, 32.0f, { Ruv.UvMinX, Ruv.UvMinY, Ruv.UvMinX + Rx * RUs, Ruv.UvMinY + Ry * RVs }, 0.0f);
            DrawAtlasQuad(Ctx, 669.0f, 554.0f, 32.0f, 32.0f, { Ruv.UvMinX, Ruv.UvMaxY - Ry * RVs, Ruv.UvMinX + Rx * RUs, Ruv.UvMaxY }, 0.0f);
        }
        DrawText(Ctx, Cx + 48.0f, 303.0f, "FEATURED GAME", 15.0f, { 0.84f, 0.86f, 0.92f, 0.86f }, FontWeight::SemiBold, TextAlign::Left, 0.10f);
        DrawText(Ctx, Cx + 48.0f, 353.0f, "Neon Drift", 64.0f, { 1, 1, 1, 1 }, FontWeight::Regular);
        DrawText(Ctx, Cx + 48.0f, 413.0f, "Three laps. One ghost. Drift through a rain-soaked neon", 20.5f, { 1, 1, 1, 0.90f }, FontWeight::Light);
        DrawText(Ctx, Cx + 48.0f, 441.0f, "circuit.", 20.5f, { 1, 1, 1, 0.90f }, FontWeight::Light);
        const bool HeroOwned = ((State.InstalledAppsMask & 1u) != 0u);
        DrawButton(Ctx, Cx + 48.0f, 482.0f, 220.0f, 62.0f, HeroOwned ? "Open" : "Buy · 2,400 EPC", ButtonVariant::Filled, {}, false, 3020u, 0);
        DrawText(Ctx, Cx + 288.0f, 513.0f, "Afterglow Games · Racing", 16.0f, { 1, 1, 1, 0.78f }, FontWeight::Light);

        // New issues row (6 crisp magazine covers y=669..992 matching ref_app_store_featured.png)
        DrawText(Ctx, Cx, 622.0f, "New issues", 18.0f, Ctx.Palette.Text, FontWeight::Regular);
        DrawText(Ctx, Cx + Cw, 622.0f, "See all  ›", 15.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Right);
        struct MagSpec { const char* Title; const char* Title2; const char* Issue; const char* Sub1; const char* Sub2; const char* Sub3; RgbaColor Mast; };
        const MagSpec Mags[6] = {
            { "APEX",   nullptr,  "ISSUE 41 · DECEMBER 2026", "Under the",     "lights",        nullptr,       { 1.00f, 0.23f, 0.31f, 1.0f } },
            { "APEX",   nullptr,  "ISSUE 40 · NOVEMBER 2026", "The garage at", "midnight",      nullptr,       { 1.00f, 0.23f, 0.31f, 1.0f } },
            { "Torque", nullptr,  "WINTER 2026",              "Mountain",      "roads, made",   "for driving", { 0.96f, 0.80f, 0.24f, 1.0f } },
            { "Torque", nullptr,  "AUTUMN 2026",              "The coast road", nullptr,        nullptr,       { 0.96f, 0.80f, 0.24f, 1.0f } },
            { "GRID",   nullptr,  "ISSUE 12 · WINTER 2026",   "Neon nights",   nullptr,         nullptr,       { 0.56f, 0.48f, 1.00f, 1.0f } },
            { "Atlas",  "Drives", "THE NORTHERN ISSUE",       "Driving under", "the aurora",    nullptr,       { 0.24f, 0.86f, 0.52f, 1.0f } },
        };
        for (uint32_t I = 0u; I < 6u; ++I)
        {
            const float Mx = Cx + static_cast<float>(I) * 307.0f;
            DrawBox(Ctx, Mx, 669.0f, 287.0f, 323.0f, 14.0f, { 0.067f, 0.067f, 0.067f, 1.0f });
            DrawAtlasQuad(Ctx, Mx, 669.0f, 287.0f, 323.0f, Ctx.Atlas.QueryStoreMagCoverUv(I), 14.0f, { 0.82f, 0.82f, 0.82f, 1.0f });
            Ctx.PushClip(Mx, 669.0f, 287.0f, 323.0f);
            DrawText(Ctx, Mx + 20.0f, 712.0f, Mags[I].Title, (Mags[I].Title2 != nullptr) ? 54.0f : 70.0f, Mags[I].Mast, FontWeight::Bold, TextAlign::Left, 0.04f);
            float IssueY = 758.0f;
            if (Mags[I].Title2 != nullptr)
            {
                DrawText(Ctx, Mx + 20.0f, 754.0f, Mags[I].Title2, 52.0f, Mags[I].Mast, FontWeight::Bold);
                IssueY = 796.0f;
            }
            DrawText(Ctx, Mx + 20.0f, IssueY, Mags[I].Issue, 13.5f, { 1, 1, 1, 0.86f }, FontWeight::Regular);
            const float SubY0 = Mags[I].Sub3 ? 937.0f : (Mags[I].Sub2 ? 947.0f : 991.0f);
            DrawText(Ctx, Mx + 20.0f, SubY0, Mags[I].Sub1, 31.0f, { 1, 1, 1, 0.96f }, FontWeight::Bold);
            if (Mags[I].Sub2) DrawText(Ctx, Mx + 20.0f, SubY0 + 30.0f, Mags[I].Sub2, 31.0f, { 1, 1, 1, 0.96f }, FontWeight::Bold);
            if (Mags[I].Sub3) DrawText(Ctx, Mx + 20.0f, SubY0 + 58.0f, Mags[I].Sub3, 31.0f, { 1, 1, 1, 0.96f }, FontWeight::Bold);
            Ctx.PopClip();
            Ctx.AddHit(Mx, 669.0f, 287.0f, 323.0f, 3030u, static_cast<int32_t>(I));
        }
    }
    else if (State.ActiveStoreSection == StoreSection::Updates)
    {
        DrawCardTitle(Ctx, Cx, 188.0f, "Available app updates (2)", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 220.0f, Cw, 240.0f);
        DrawAppIcon(Ctx, AppId::Radio, Cx + 24.0f, 248.0f, 72.0f, State.Settings.IconShape);
        DrawText(Ctx, Cx + 116.0f, 272.0f, "Team Radio · v4.1.0", 22.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Cx + 116.0f, 302.0f, "Lower voice-chat latency & squad callout presets", 17.0f, Ctx.Palette.Text2, FontWeight::Light);
        DrawButton(Ctx, Cx + Cw - 180.0f, 258.0f, 150.0f, 52.0f, "Update", ButtonVariant::Filled, "download", true, 3040u, 0);

        DrawAppIcon(Ctx, AppId::Telemetry, Cx + 24.0f, 356.0f, 72.0f, State.Settings.IconShape);
        DrawText(Ctx, Cx + 116.0f, 380.0f, "Telemetry · v2.1.0", 22.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Cx + 116.0f, 410.0f, "4-corner thermal tyre decay visualization", 17.0f, Ctx.Palette.Text2, FontWeight::Light);
        DrawButton(Ctx, Cx + Cw - 180.0f, 366.0f, 150.0f, 52.0f, "Update", ButtonVariant::Filled, "download", true, 3040u, 1);
    }
    else
    {
        DrawCardTitle(Ctx, Cx, 188.0f, kLabels[static_cast<uint32_t>(State.ActiveStoreSection)], Ctx.Palette.Accent);
        for (uint32_t I = 0u; I < 4u; ++I)
        {
            const float Gx = Cx + static_cast<float>(I) * 384.0f;
            DrawCard(Ctx, Gx, 224.0f, 362.0f, 380.0f);
            const AtlasUvRect Uv = (State.ActiveStoreSection == StoreSection::Scenes)
                ? Ctx.Atlas.QuerySceneThumbUv(I)
                : (State.ActiveStoreSection == StoreSection::Clusters ? Ctx.Atlas.QueryClusterThumbUv(I) : Ctx.Atlas.QueryStoreGameUv(I));
            DrawAtlasQuad(Ctx, Gx + 14.0f, 238.0f, 334.0f, 190.0f, Uv, 18.0f);
            static constexpr const char* kItemNames[4] = { "Neon Drift", "Lane Rush", "Brick Breaker", "2048 Tiles" };
            DrawText(Ctx, Gx + 20.0f, 464.0f, kItemNames[I], 22.0f, Ctx.Palette.Text, FontWeight::Medium);
            DrawText(Ctx, Gx + 20.0f, 494.0f, "Instant Frontier OS delivery", 16.0f, Ctx.Palette.Text3, FontWeight::Light);
            const bool ItemOwned = ((State.InstalledAppsMask & (1u << (I + 1u))) != 0u);
            DrawButton(Ctx, Gx + 20.0f, 532.0f, 322.0f, 50.0f, ItemOwned ? "Open" : "Get · 1,200 EPC", ButtonVariant::Tonal, {}, true, 3020u, static_cast<int32_t>(I + 1u));
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                      8. SETTINGS
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppSettings(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    static constexpr std::string_view kLabels[12] = {
        "Connection", "Display", "Wallpaper & style", "Fonts & text", "Sound", "Notifications",
        "Apps", "Units & region", "Accessibility", "Account & profile", "Stats & rank", "System"
    };
    static constexpr std::string_view kGlyphs[12] = {
        "connection", "sun", "palette", "text", "volume", "bell",
        "apps", "globe", "eye", "user", "trophy", "info"
    };
    const SettingsSection Sec = State.ActiveSettingsSection;
    const bool IsMissingDev = (Sec == SettingsSection::Screensaver);
    const uint32_t ActiveIdx = IsMissingDev ? 99u : std::min<uint32_t>(static_cast<uint32_t>(Sec), 11u);
    EncodeAppBar(Ctx, IsMissingDev ? "Developer options" : kLabels[ActiveIdx], {}, true, 1005u);

    // Search settings inside left rail matching ref_app_settings_*.png (y=184..238, rail starts y=259, stride 60)
    DrawBox(Ctx, 18.0f, 184.0f, 366.0f, 54.0f, 27.0f, Ctx.Palette.Inset);
    DrawGlyph(Ctx, "search", 48.0f, 211.0f, 17.0f, Ctx.Palette.Text3);
    DrawText(Ctx, 69.0f, 211.0f, "Search settings", 14.5f, Ctx.Palette.Text3, FontWeight::Light);
    EncodeLeftRail(Ctx, kLabels, kGlyphs, ActiveIdx, 3110u, 259.0f, 398.0f, 60.0f, 54.0f);

    constexpr float Cx = 448.0f, Cw = 1004.0f;

    if (IsMissingDev)
    {
        DrawText(Ctx, Cx + 502.0f, 288.0f, "Not found", 17.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
        return;
    }

    if (Sec == SettingsSection::Connection)
    {
        DrawBox(Ctx, Cx, 194.0f, Cw, 297.0f, 26.0f, { 0.094f, 0.098f, 0.110f, 1.0f }, Ctx.Palette.Edge, 1.0f);
        DrawCircle(Ctx, Cx + 66.0f, 248.0f, 30.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
        DrawGlyph(Ctx, "connection", Cx + 66.0f, 248.0f, 24.0f, Ctx.Palette.Text2);
        DrawText(Ctx, Cx + 128.0f, 246.0f, State.Settings.SignedIn ? State.Settings.AccountHandle : "Not signed in", 28.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Cx + 128.0f, 278.0f, "Sign in with an Epic Games or platform account to race online, sync your garage and earn rank.", 14.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawButton(Ctx, Cx + Cw - 178.0f, 232.0f, 149.0f, 56.0f,
                   State.Settings.SignedIn ? "Sign out" : "Sign in", ButtonVariant::Filled, "user", false, 3120u);

        struct MiniTile { const char* Glyph; const char* Title; const char* Sub; };
        const MiniTile Tiles[6] = {
            { "user",   "Sign-in",               "Auth · Connect" },
            { "eye",    "Presence",              "Friends see you online" },
            { "trophy", "Lobbies & matchmaking", "Ranked and casual races" },
            { "bolt",   "Cloud save",            "Player Data Storage" },
            { "star",   "Stats & leaderboards",  "Rank, records" },
            { "mic",    "Voice",                 "Team radio (RTC)" },
        };
        constexpr float Tw = 309.0f;
        for (uint32_t I = 0u; I < 6u; ++I)
        {
            const float Tx = Cx + 29.0f + static_cast<float>(I % 3u) * 318.5f;
            const float Ty = 319.0f + static_cast<float>(I / 3u) * 78.0f;
            DrawBox(Ctx, Tx, Ty, Tw, 68.0f, 14.0f, { 0.161f, 0.165f, 0.176f, 1.0f }, Ctx.Palette.Edge, 1.0f);
            DrawGlyph(Ctx, Tiles[I].Glyph, Tx + 21.0f, Ty + 24.0f, 14.0f, Ctx.Palette.Text3);
            DrawText(Ctx, Tx + 38.0f, Ty + 24.0f, Tiles[I].Title, 13.5f, Ctx.Palette.Text, FontWeight::Medium);
            DrawText(Ctx, Tx + 38.0f, Ty + 45.0f, Tiles[I].Sub, 12.0f, Ctx.Palette.Text3, FontWeight::Light);
        }

        DrawCardTitle(Ctx, Cx + 22.0f, 531.0f, "Online", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 555.0f, Cw, 353.0f);
        DrawRow(Ctx, Cx + 8.0f, 564.0f, Cw - 16.0f, 84.0f, "connection", "Online services", "Turn off to drive offline. You stay signed in.");
        DrawToggle(Ctx, Cx + Cw - 112.0f, 586.0f, State.Settings.OnlineServices, 3121u);
        DrawRow(Ctx, Cx + 8.0f, 648.0f, Cw - 16.0f, 84.0f, "eye", "Appear offline", "Friends won't see you online (presence hidden).");
        DrawToggle(Ctx, Cx + Cw - 112.0f, 670.0f, State.Settings.AppearOffline, 3124u);
        DrawRow(Ctx, Cx + 8.0f, 732.0f, Cw - 16.0f, 84.0f, "users", "Crossplay", "Race drivers on every platform.");
        DrawToggle(Ctx, Cx + Cw - 112.0f, 754.0f, State.Settings.Crossplay, 3123u);
        DrawRow(Ctx, Cx + 8.0f, 816.0f, Cw - 16.0f, 84.0f, "globe", "Race server region", "Automatic picks the lowest ping.");
        DrawBox(Ctx, Cx + Cw - 293.0f, 834.0f, 259.0f, 47.0f, 23.5f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, Cx + Cw - 273.0f, 857.5f, "Automatic", 15.0f, Ctx.Palette.Text, FontWeight::Regular);

        DrawCardTitle(Ctx, Cx + 22.0f, 938.0f, "Cloud save", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 970.0f, Cw, 24.0f);
        Ctx.AddHit(Cx, 970.0f, Cw, 24.0f, 3122u);
    }
    else if (Sec == SettingsSection::Display)
    {
        DrawCardTitle(Ctx, Cx + 8.0f, 208.0f, "Theme", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 232.0f, Cw, 214.0f);
        static constexpr const char* kThNames[3] = { "Graphite", "Black", "Light" };
        static constexpr RgbaColor kThBg[3] = { { 0.10f, 0.105f, 0.115f, 1.0f }, { 0.0f, 0.0f, 0.0f, 1.0f }, { 0.93f, 0.93f, 0.95f, 1.0f } };
        static constexpr RgbaColor kThBar[3] = { { 0.20f, 0.21f, 0.23f, 1.0f }, { 0.14f, 0.14f, 0.16f, 1.0f }, { 0.80f, 0.81f, 0.84f, 1.0f } };
        constexpr float CardW = 242.0f;
        for (uint32_t I = 0u; I < 3u; ++I)
        {
            const float Tx = Cx + 26.0f + static_cast<float>(I) * (CardW + 20.0f);
            const bool Sel = (static_cast<uint32_t>(State.Settings.Theme) == I);
            DrawBox(Ctx, Tx, 252.0f, CardW, 151.0f, 18.0f, kThBg[I], Sel ? Ctx.Palette.Accent : Ctx.Palette.Edge, Sel ? 2.0f : 1.0f);
            DrawBox(Ctx, Tx + 16.0f, 272.0f, 84.0f, 12.0f, 6.0f, Ctx.Palette.Accent);
            DrawBox(Ctx, Tx + 16.0f, 294.0f, CardW - 32.0f, 12.0f, 6.0f, kThBar[I]);
            DrawBox(Ctx, Tx + 16.0f, 314.0f, CardW - 60.0f, 12.0f, 6.0f, kThBar[I]);
            DrawText(Ctx, Tx + 0.5f * CardW, 424.0f, kThNames[I], 16.0f, Sel ? Ctx.Palette.Accent : Ctx.Palette.Text2, FontWeight::Regular, TextAlign::Center);
            Ctx.AddHit(Tx, 252.0f, CardW, 184.0f, 3130u, static_cast<int32_t>(I));
        }

        DrawCardTitle(Ctx, Cx + 8.0f, 488.0f, "Brightness", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 512.0f, Cw, 332.0f);
        char Br[16];
        std::snprintf(Br, sizeof(Br), "%d", static_cast<int>(std::lround(State.Settings.Brightness * 100.0f)));
        DrawSlider(Ctx, Cx + 24.0f, 540.0f, Cw - 48.0f, "Screen brightness", Br, "%", State.Settings.Brightness, false, 1210u);
        DrawRow(Ctx, Cx + 8.0f, 656.0f, Cw - 16.0f, 84.0f, "moon", "Night light", "Tint the screen amber to reduce glare at night");
        DrawToggle(Ctx, Cx + Cw - 104.0f, 674.0f, State.Settings.NightLight, 1204u);
        DrawRow(Ctx, Cx + 8.0f, 746.0f, Cw - 16.0f, 84.0f, "leaf", "Eco mode", "Reduce animation and power usage");
        DrawToggle(Ctx, Cx + Cw - 104.0f, 764.0f, State.Settings.EcoMode, 1206u);

        DrawCardTitle(Ctx, Cx + 8.0f, 874.0f, "Home screen", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 898.0f, Cw, 106.0f);
        DrawSlider(Ctx, Cx + 24.0f, 910.0f, Cw - 48.0f, "Wallpaper brightness", "100", "%", 1.0f, false, 3132u);
    }
    else if (Sec == SettingsSection::Style)
    {
        DrawCardTitle(Ctx, Cx + 22.0f, 205.0f, "Accent colour", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 228.0f, Cw, 248.0f);
        static constexpr RgbaColor kAccs[7] = {
            { 0.243f, 0.569f, 1.000f, 1.0f }, { 0.122f, 0.749f, 0.722f, 1.0f }, { 0.204f, 0.780f, 0.482f, 1.0f },
            { 0.561f, 0.486f, 1.000f, 1.0f }, { 1.000f, 0.361f, 0.541f, 1.0f }, { 1.000f, 0.294f, 0.333f, 1.0f },
            { 0.780f, 0.800f, 0.839f, 1.0f },
        };
        static constexpr const char* kAccNames[7] = { "One Blue", "Teal", "Mint", "Lavender", "Rose", "Crimson", "Silver" };
        for (uint32_t I = 0u; I < 7u; ++I)
        {
            const float Ax = Cx + 95.5f + static_cast<float>(I) * 135.5f;
            const bool On = (static_cast<uint32_t>(State.Settings.Accent) == I);
            if (On) DrawCircle(Ctx, Ax, 293.5f, 38.0f, { 0, 0, 0, 0 }, Ctx.Palette.Accent, 2.5f);
            DrawCircle(Ctx, Ax, 293.5f, 32.0f, kAccs[I], On ? RgbaColor { 0, 0, 0, 0 } : Ctx.Palette.Edge, On ? 0.0f : 1.0f);
            DrawText(Ctx, Ax, 345.0f, kAccNames[I], 14.0f, On ? Ctx.Palette.Accent : Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
            Ctx.AddHit(Ax - 42.0f, 252.0f, 84.0f, 108.0f, 3135u, static_cast<int32_t>(I));
        }
        DrawRow(Ctx, Cx + 8.0f, 378.0f, Cw - 16.0f, 84.0f, "palette", "Custom accent", "Pick any colour");
        DrawBox(Ctx, Cx + Cw - 100.0f, 400.0f, 64.0f, 37.0f, 4.0f, Ctx.Palette.Accent, Ctx.Palette.Edge, 1.0f);

        DrawCardTitle(Ctx, Cx + 22.0f, 510.0f, "Home screen wallpaper", Ctx.Palette.Accent);
        DrawBox(Ctx, Cx, 535.0f, Cw, 500.0f, 26.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
        const char* WNames[3] = { "Vehicle", "Image", "Live scene" };
        const char* WSubs[3]  = { "Your car in 3D, with your paint", "Solid colour", "Get one in Marketplace" };
        for (uint32_t I = 0u; I < 3u; ++I)
        {
            const float Ww = 300.0f;
            const float Wx = Cx + 33.0f + static_cast<float>(I) * 318.0f;
            const bool Sel = (I == 1u);
            DrawBox(Ctx, Wx, 554.0f, Ww, 246.0f, 20.0f, { 0.145f, 0.149f, 0.157f, 1.0f }, Sel ? Ctx.Palette.Accent : Ctx.Palette.Edge, Sel ? 2.0f : 1.0f);
            const RgbaColor PrevBg = (I == 0u) ? RgbaColor { 0.043f, 0.047f, 0.055f, 1.0f } :
                                     (I == 1u) ? RgbaColor { 0.078f, 0.082f, 0.090f, 1.0f } :
                                                 RgbaColor { 0.027f, 0.020f, 0.043f, 1.0f };
            DrawBox(Ctx, Wx + 14.0f, 568.0f, Ww - 28.0f, 152.0f, 14.0f, PrevBg);
            if (I == 0u)
            {
                DrawAtlasQuad(Ctx, Wx + 80.0f, 588.0f, 176.0f, 82.0f, Ctx.Atlas.QueryLiveViewportUv(), 10.0f, { 1.38f, 1.38f, 1.38f, 1.0f });
                DrawBox(Ctx, Wx + Ww - 54.0f, 576.0f, 32.0f, 20.0f, 6.0f, { 0.18f, 0.19f, 0.21f, 0.9f });
                DrawText(Ctx, Wx + Ww - 38.0f, 586.0f, "3D", 11.0f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Center);
            }
            else if (I == 2u)
            {
                DrawGlyph(Ctx, "lock", Wx + 0.5f * Ww, 644.0f, 22.0f, Ctx.Palette.Text3);
            }
            DrawText(Ctx, Wx + 16.0f, 748.0f, WNames[I], 16.5f, Ctx.Palette.Text, FontWeight::Medium);
            DrawText(Ctx, Wx + 16.0f, 772.0f, WSubs[I], 13.0f, Ctx.Palette.Text3, FontWeight::Light);
            DrawCircle(Ctx, Wx + Ww - 24.0f, 758.0f, 9.5f, Sel ? Ctx.Palette.Accent : RgbaColor { 0, 0, 0, 0 }, Sel ? Ctx.Palette.Accent : Ctx.Palette.Edge, 1.5f);
            if (Sel) DrawCircle(Ctx, Wx + Ww - 24.0f, 758.0f, 4.0f, { 1, 1, 1, 1 });
        }
        DrawText(Ctx, Cx + 33.0f, 846.0f, "Photos", 15.0f, Ctx.Palette.Text3, FontWeight::Light);
        constexpr float Pw = 224.0f;
        for (uint32_t I = 0u; I < 4u; ++I)
        {
            AtlasUvRect Puv = Ctx.Atlas.QueryGalleryThumbUv(7u - I);
            const float VSpan = Puv.UvMaxY - Puv.UvMinY;
            Puv.UvMinY += 0.02f * VSpan;
            Puv.UvMaxY -= 0.07f * VSpan;
            DrawAtlasQuad(Ctx, Cx + 33.0f + static_cast<float>(I) * (Pw + 14.0f), 874.0f, Pw, 115.0f, Puv, 16.0f, { 1.06f, 1.06f, 1.06f, 1.0f });
        }
    }
    else if (Sec == SettingsSection::Sound)
    {
        DrawCardTitle(Ctx, Cx + 22.0f, 205.0f, "Volume", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 228.0f, Cw, 566.0f);
        struct SlSpec { const char* Glyph; const char* Label; const char* Val; float Norm; };
        const SlSpec Sls[5] = {
            { "volume", "Master volume",          "70", 0.70f },
            { "car",    "Engine & exhaust",       "80", 0.80f },
            { "mic",    "Team comms",             "90", 0.90f },
            { "bell",   "Alerts & notifications", "80", 0.80f },
            { "apps",   "System sounds",          "55", 0.55f },
        };
        for (uint32_t I = 0u; I < 5u; ++I)
        {
            const float Sy = 255.0f + static_cast<float>(I) * 109.0f;
            DrawBox(Ctx, Cx + 24.0f, Sy + 28.0f, 52.0f, 52.0f, 18.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
            DrawGlyph(Ctx, Sls[I].Glyph, Cx + 50.0f, Sy + 54.0f, 22.0f, Ctx.Palette.Text2);
            DrawSlider(Ctx, Cx + 88.0f, Sy, Cw - 112.0f, Sls[I].Label, Sls[I].Val, "%", Sls[I].Norm, false, 3150u + I);
        }
        DrawCardTitle(Ctx, Cx + 22.0f, 830.0f, "System sounds", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 860.0f, Cw, 134.0f);
        DrawRow(Ctx, Cx + 8.0f, 870.0f, Cw - 16.0f, 84.0f, "volume", "Touch sounds", "Play a click on taps");
        DrawToggle(Ctx, Cx + Cw - 112.0f, 882.0f, State.Settings.UiSounds, 1213u);
        DrawRow(Ctx, Cx + 8.0f, 954.0f, Cw - 16.0f, 84.0f, "bell", "Test notification sound", "Play a preview alert");
    }
    else if (Sec == SettingsSection::Notifications)
    {
        DrawCardTitle(Ctx, Cx + 8.0f, 202.0f, "General", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 228.0f, Cw, 186.0f);
        DrawRow(Ctx, Cx + 8.0f, 238.0f, Cw - 16.0f, 82.0f, "bell", "Heads-up notifications", "Show banners on top of apps");
        DrawToggle(Ctx, Cx + Cw - 112.0f, 258.0f, State.Settings.HeadsUpEnabled, 1214u);
        DrawRow(Ctx, Cx + 8.0f, 322.0f, Cw - 16.0f, 82.0f, "bellOff", "Do not disturb", "Silence notifications and banners");
        DrawToggle(Ctx, Cx + Cw - 112.0f, 342.0f, State.Settings.DndEnabled, 1203u);

        DrawCardTitle(Ctx, Cx + 8.0f, 450.0f, "Per app", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 476.0f, Cw, 504.0f);
        const AppId Apps[6] = { AppId::Store, AppId::Configurator, AppId::Paint, AppId::Radio, AppId::Settings, AppId::Gallery };
        for (uint32_t I = 0u; I < 6u; ++I)
        {
            const AppCatalogMeta& M = QueryAppMeta(Apps[I]);
            const float Ry = 485.0f + static_cast<float>(I) * 84.0f;
            DrawAppIcon(Ctx, Apps[I], Cx + 24.0f, Ry + 15.0f, 52.0f, State.Settings.IconShape);
            DrawText(Ctx, Cx + 96.0f, Ry + 30.0f, M.Name, 19.0f, Ctx.Palette.Text, FontWeight::Regular);
            DrawText(Ctx, Cx + 96.0f, Ry + 54.0f, "Allowed", 14.0f, Ctx.Palette.Text3, FontWeight::Light);
            DrawToggle(Ctx, Cx + Cw - 112.0f, Ry + 20.0f, true, 3160u + I);
        }
    }
    else if (Sec == SettingsSection::Apps)
    {
        DrawText(Ctx, Cx + 10.0f, 224.0f, "19 apps installed", 20.0f, Ctx.Palette.Text2, FontWeight::Medium);
        DrawButton(Ctx, Cx + Cw - 237.0f, 194.0f, 225.0f, 59.0f, "Get more apps", ButtonVariant::Tonal, "store", false, 1100u + static_cast<uint32_t>(AppId::Store));
        DrawCard(Ctx, Cx, 272.0f, Cw, 718.0f);
        const AppId Apps[9] = { AppId::Store, AppId::Configurator, AppId::Paint, AppId::Radio, AppId::Settings, AppId::Gallery, AppId::Cockpit, AppId::Messaging, AppId::Exchange };
        const char* Subs[9] = { "v41.2.0 · 22 MB", "v1.8.0 · 140 MB", "v2.3.0 · 96 MB", "v4.0.1 · 31 MB", "v1.0 · 18 MB · Running", "v1.0.0 · 12 MB", "v1.0.0 · 31 MB", "v3.0.0 · 24 MB", "v2.1.0 · 19 MB" };
        for (uint32_t I = 0u; I < 9u; ++I)
        {
            const AppCatalogMeta& M = QueryAppMeta(Apps[I]);
            const float Ry = 280.0f + static_cast<float>(I) * 84.0f;
            if (Ry + 32.0f < 990.0f)
            {
                DrawAppIcon(Ctx, Apps[I], Cx + 33.0f, Ry + 20.0f, 44.0f, State.Settings.IconShape);
                DrawText(Ctx, Cx + 97.0f, Ry + 33.0f, M.Name, 20.5f, Ctx.Palette.Text, FontWeight::Regular);
                if (Ry + 56.0f < 990.0f) DrawText(Ctx, Cx + 97.0f, Ry + 57.0f, Subs[I], 14.5f, Ctx.Palette.Text3, FontWeight::Light);
                DrawGlyph(Ctx, "chevRight", Cx + Cw - 34.0f, Ry + 43.0f, 20.0f, Ctx.Palette.Text3);
            }
        }
    }
    else if (Sec == SettingsSection::UnitsRegion)
    {
        DrawCardTitle(Ctx, Cx + 22.0f, 205.0f, "Units", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 229.0f, Cw, 354.0f);
        DrawRow(Ctx, Cx + 8.0f, 239.0f, Cw - 16.0f, 84.0f, "gauge", "Speed", {});
        static constexpr std::string_view kSpd[2] = { "km/h", "mph" };
        DrawSegmented(Ctx, 1240.0f, 250.0f, 181.0f, 60.0f, kSpd, State.Settings.MphUnits ? 1u : 0u, 3141u);

        DrawRow(Ctx, Cx + 8.0f, 323.0f, Cw - 16.0f, 84.0f, "route", "Distance", {});
        static constexpr std::string_view kDist[2] = { "km", "miles" };
        DrawSegmented(Ctx, 1252.0f, 334.0f, 169.0f, 60.0f, kDist, State.Settings.MilesUnits ? 1u : 0u, 3143u);

        DrawRow(Ctx, Cx + 8.0f, 407.0f, Cw - 16.0f, 84.0f, "sun", "Temperature", {});
        static constexpr std::string_view kTmp[2] = { "°C", "°F" };
        DrawSegmented(Ctx, 1280.0f, 418.0f, 141.0f, 60.0f, kTmp, State.Settings.FahrenheitUnits ? 1u : 0u, 3142u);

        DrawRow(Ctx, Cx + 8.0f, 491.0f, Cw - 16.0f, 84.0f, "tire", "Tyre pressure", {});
        static constexpr std::string_view kPrs[3] = { "psi", "bar", "kPa" };
        DrawSegmented(Ctx, 1188.0f, 502.0f, 233.0f, 60.0f, kPrs, 0u, 3144u);

        DrawCardTitle(Ctx, Cx + 22.0f, 620.0f, "Time & region", Ctx.Palette.Accent);
        DrawCard(Ctx, Cx, 644.0f, Cw, 270.0f);
        DrawRow(Ctx, Cx + 8.0f, 654.0f, Cw - 16.0f, 84.0f, "clock", "Clock", {});
        static constexpr std::string_view kClk[2] = { "24-hour", "12-hour" };
        DrawSegmented(Ctx, 1191.0f, 665.0f, 230.0f, 60.0f, kClk, State.Settings.Clock24h ? 0u : 1u, 3140u);

        DrawRow(Ctx, Cx + 8.0f, 738.0f, Cw - 16.0f, 84.0f, "globe", "Region", {});
        static constexpr std::string_view kReg[3] = { "UK", "US", "DE" };
        DrawSegmented(Ctx, 1199.0f, 749.0f, 222.0f, 60.0f, kReg, 0u, 3145u);

        DrawRow(Ctx, Cx + 8.0f, 822.0f, Cw - 16.0f, 84.0f, "clock", "Current time", {});
        DrawText(Ctx, Cx + Cw - 34.0f, 864.0f, "14:32:00 · Wednesday 25 November", 16.5f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Right);
    }
    else if (Sec == SettingsSection::AccountProfile)
    {
        DrawBox(Ctx, Cx, 194.0f, Cw, 221.0f, 26.0f, { 0.094f, 0.098f, 0.110f, 1.0f }, Ctx.Palette.Edge, 1.0f);
        DrawCircle(Ctx, Cx + 85.5f, 304.5f, 54.0f, { 0.243f, 0.435f, 0.294f, 1.0f });
        DrawText(Ctx, Cx + 85.5f, 304.5f, "N", 44.0f, { 1, 1, 1, 1 }, FontWeight::Medium, TextAlign::Center);
        DrawGlyph(Ctx, "car", Cx + 181.0f, 232.0f, 13.0f, Ctx.Palette.Text3);
        DrawText(Ctx, Cx + 195.0f, 232.0f, "OFFLINE PROFILE · THIS VEHICLE", 12.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Left, 0.08f);
        DrawText(Ctx, Cx + 173.0f, 270.0f, State.Settings.DriverName, 36.0f, Ctx.Palette.Text, FontWeight::Bold);
        DrawText(Ctx, Cx + 173.0f, 315.0f, "0 offline races · 0 XP · nothing leaves this vehicle", 15.0f, Ctx.Palette.Text2, FontWeight::Light);
        DrawText(Ctx, Cx + 173.0f, 363.0f, "Beginner", 17.5f, Ctx.Palette.Accent, FontWeight::Medium);
        DrawText(Ctx, Cx + 266.0f, 363.0f, "1,000 XP to Rookie", 14.5f, Ctx.Palette.Text3, FontWeight::Light);
        DrawChip(Ctx, Cx + 414.0f, 347.0f, 32.0f, "Offline stats", false, "trophy");
        // Amber/bronze rank 0 crest matching ref_app_settings_profile.png
        DrawCircle(Ctx, Cx + Cw - 90.0f, 304.5f, 44.0f, { 0.78f, 0.56f, 0.34f, 0.08f });
        DrawCircle(Ctx, Cx + Cw - 90.0f, 304.5f, 28.0f, { 0.16f, 0.14f, 0.13f, 0.94f }, { 0.72f, 0.58f, 0.44f, 0.42f }, 1.5f);
        DrawText(Ctx, Cx + Cw - 90.0f, 303.5f, "0", 19.0f, { 0.88f, 0.86f, 0.84f, 0.92f }, FontWeight::SemiBold, TextAlign::Center);

        DrawBox(Ctx, Cx, 433.0f, Cw, 223.0f, 26.0f, { 0.094f, 0.098f, 0.110f, 1.0f }, { 0.243f, 0.569f, 1.0f, 0.22f }, 1.0f);
        Ctx.PushClip(Cx + 2.0f, 435.0f, Cw - 4.0f, 219.0f);
        {
            constexpr uint32_t kCols = 24u, kRows = 12u;
            const float TileW = (Cw - 4.0f) / static_cast<float>(kCols);
            const float TileH = 219.0f / static_cast<float>(kRows);
            for (uint32_t R = 0u; R < kRows; ++R)
            {
                const float Py = 435.0f + (static_cast<float>(R) + 0.5f) * TileH;
                for (uint32_t Col = 0u; Col < kCols; ++Col)
                {
                    const float Px = Cx + 2.0f + (static_cast<float>(Col) + 0.5f) * TileW;
                    const float Dx = (Px - (Cx + 75.0f)) / 420.0f;
                    const float Dy = (Py - 510.0f) / 150.0f;
                    const float G = std::exp(-(Dx * Dx + Dy * Dy) * 1.45f);
                    const RgbaColor Grad {
                        0.088f + 0.024f * G,
                        0.092f + 0.052f * G,
                        0.105f + 0.095f * G,
                        1.0f
                    };
                    DrawBox(Ctx, Cx + 2.0f + static_cast<float>(Col) * TileW, 435.0f + static_cast<float>(R) * TileH, TileW + 0.8f, TileH + 0.8f, 0.0f, Grad);
                }
            }
        }
        Ctx.PopClip();
        DrawBox(Ctx, Cx + 35.0f, 468.0f, 95.0f, 95.0f, 26.0f, { 0.118f, 0.173f, 0.259f, 0.85f });
        DrawGlyph(Ctx, "connection", Cx + 82.5f, 515.5f, 42.0f, { 0.42f, 0.72f, 1.0f, 1.0f });
        DrawText(Ctx, Cx + 160.0f, 493.0f, "Sign in to Frontier Online", 34.0f, Ctx.Palette.Text, FontWeight::SemiBold);
        DrawText(Ctx, Cx + 160.0f, 533.0f, "Race online, keep your garage and paint in the cloud, and climb the ranks. Sign-in uses Epic", 17.5f, Ctx.Palette.Text2, FontWeight::Regular);
        DrawText(Ctx, Cx + 160.0f, 559.0f, "Online Services; you can also use just your platform account.", 17.5f, Ctx.Palette.Text2, FontWeight::Regular);
        DrawBox(Ctx, Cx + 158.0f, 587.0f, 436.0f, 34.0f, 17.0f, { 1.0f, 1.0f, 1.0f, 0.06f });
        DrawGlyph(Ctx, "info", Cx + 174.0f, 604.0f, 14.0f, Ctx.Palette.Text3);
        DrawText(Ctx, Cx + 190.0f, 604.0f, "Playing as guest \"Nomad\" · progress stays on this vehicle", 14.5f, Ctx.Palette.Text3, FontWeight::Light);

        DrawBox(Ctx, Cx + 22.0f, 688.0f, 3.0f, 15.0f, 1.5f, Ctx.Palette.Accent);
        DrawText(Ctx, Cx + 36.0f, 695.0f, "Sign-in method", 16.0f, Ctx.Palette.Text2, FontWeight::Medium);
        DrawBox(Ctx, Cx, 719.0f, Cw, 271.0f, 26.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
        DrawLine(Ctx, Cx + 24.0f, 818.0f, Cx + Cw - 24.0f, 818.0f, 1.0f, Ctx.Palette.Line);
        DrawLine(Ctx, Cx + 24.0f, 900.0f, Cx + Cw - 24.0f, 900.0f, 1.0f, Ctx.Palette.Line);
        auto DrawMethodIcon = [&](float Ry, const char* G)
        {
            DrawBox(Ctx, Cx + 36.0f, Ry + 20.0f, 44.0f, 44.0f, 14.0f, { 1.0f, 1.0f, 1.0f, 0.06f });
            DrawGlyph(Ctx, G, Cx + 58.0f, Ry + 42.0f, 18.0f, Ctx.Palette.Text2);
            DrawGlyph(Ctx, "chevRight", Cx + Cw - 34.0f, Ry + 42.0f, 16.0f, Ctx.Palette.Text3);
        };
        DrawMethodIcon(722.0f, "globe");
        DrawText(Ctx, Cx + 104.0f, 754.0f, "Epic Games account (web)", 19.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawBox(Ctx, Cx + 324.0f, 743.0f, 108.0f, 22.0f, 11.0f, { 0.243f, 0.569f, 1.0f, 0.18f });
        DrawText(Ctx, Cx + 378.0f, 754.0f, "Recommended", 11.5f, Ctx.Palette.Accent, FontWeight::SemiBold, TextAlign::Center);
        DrawText(Ctx, Cx + 104.0f, 780.0f, "Sign in on the Epic Games web page. Supports email, Google, Apple, Steam, PlayStation, Xbox and Nintendo", 14.5f, Ctx.Palette.Text3, FontWeight::Regular);
        DrawText(Ctx, Cx + 104.0f, 799.0f, "identities.", 14.5f, Ctx.Palette.Text3, FontWeight::Regular);
        DrawBox(Ctx, Cx + 183.0f, 788.0f, 166.0f, 22.0f, 6.0f, { 1.0f, 1.0f, 1.0f, 0.07f });
        DrawText(Ctx, Cx + 266.0f, 799.0f, "EOS_LCT_AccountPortal", 12.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);

        DrawMethodIcon(824.0f, "phone");
        DrawText(Ctx, Cx + 104.0f, 854.0f, "Sign in with your phone", 19.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Cx + 104.0f, 879.0f, "Shows a short code. Approve it at epicgames.com/activate on any phone or computer.", 14.5f, Ctx.Palette.Text3, FontWeight::Regular);
        DrawBox(Ctx, Cx + 694.0f, 868.0f, 146.0f, 22.0f, 6.0f, { 1.0f, 1.0f, 1.0f, 0.07f });
        DrawText(Ctx, Cx + 767.0f, 879.0f, "EOS_LCT_DeviceCode", 12.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);

        DrawMethodIcon(904.0f, "bag");
        DrawText(Ctx, Cx + 104.0f, 931.0f, "Epic Games Launcher", 19.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, Cx + 104.0f, 956.0f, "Uses the one-time exchange code the launcher passes when it starts the game (-AUTH_PASSWORD).", 14.5f, Ctx.Palette.Text3, FontWeight::Regular);
        DrawBox(Ctx, Cx + 106.0f, 962.0f, 171.0f, 22.0f, 6.0f, { 1.0f, 1.0f, 1.0f, 0.07f });
        DrawText(Ctx, Cx + 191.5f, 973.0f, "EOS_LCT_ExchangeCode", 12.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    }
    else if (Sec == SettingsSection::System)
    {
        DrawBox(Ctx, Cx, 194.0f, Cw, 197.0f, 26.0f, { 0.094f, 0.098f, 0.110f, 1.0f }, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, Cx + 0.5f * Cw, 280.0f, "FRONTIER", 55.0f, Ctx.Palette.Text, FontWeight::ExtraLight, TextAlign::Center, -0.015f);
        DrawText(Ctx, Cx + 0.5f * Cw, 332.0f, "Frontier OS 3.7.2 · Graphite", 16.0f, Ctx.Palette.Text2, FontWeight::Regular, TextAlign::Center);

        DrawBox(Ctx, Cx + 22.0f, 424.0f, 3.0f, 15.0f, 1.5f, Ctx.Palette.Accent);
        DrawText(Ctx, Cx + 36.0f, 431.0f, "About", 16.0f, Ctx.Palette.Text2, FontWeight::Medium);
        DrawCard(Ctx, Cx, 455.0f, Cw, 437.0f);
        DrawRow(Ctx, Cx + 8.0f, 464.0f, Cw - 16.0f, 84.0f, "info", "OS version", {}, "3.7.2 · Graphite");
        DrawRow(Ctx, Cx + 8.0f, 548.0f, Cw - 16.0f, 84.0f, "code", "Build number", "FRT31.261206.graphite");
        DrawRow(Ctx, Cx + 8.0f, 632.0f, Cw - 16.0f, 84.0f, "chip", "Graphics", {}, "canvas2d");
        DrawRow(Ctx, Cx + 8.0f, 716.0f, Cw - 16.0f, 84.0f, "storage", "Storage used", {}, "9 KB");
        DrawRow(Ctx, Cx + 8.0f, 800.0f, Cw - 16.0f, 84.0f, "car", "Vehicle", {}, "Controlled Integrator");

        DrawBox(Ctx, Cx + 22.0f, 924.0f, 3.0f, 15.0f, 1.5f, Ctx.Palette.Accent);
        DrawText(Ctx, Cx + 36.0f, 931.0f, "Updates", 16.0f, Ctx.Palette.Text2, FontWeight::Medium);
        DrawCard(Ctx, Cx, 954.0f, Cw, 42.0f);
        DrawBox(Ctx, Cx + 32.0f, 976.0f, 52.0f, 24.0f, 14.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
        DrawText(Ctx, Cx + 106.0f, 996.0f, "System update", 20.0f, Ctx.Palette.Text, FontWeight::Regular);
    }
    else
    {
        DrawCard(Ctx, Cx, 194.0f, Cw, 520.0f);
        DrawCardTitle(Ctx, Cx + 24.0f, 224.0f, kLabels[ActiveIdx], Ctx.Palette.Accent);
        DrawRow(Ctx, Cx + 8.0f, 260.0f, Cw - 16.0f, 84.0f, "clock", "24-hour clock", "Use 24-hour time format across shell");
        DrawToggle(Ctx, Cx + Cw - 112.0f, 280.0f, State.Settings.Clock24h, 3140u);
        DrawRow(Ctx, Cx + 8.0f, 348.0f, Cw - 16.0f, 84.0f, "gauge", "Speed units (mph)", "Switch between km/h and mph");
        DrawToggle(Ctx, Cx + Cw - 112.0f, 368.0f, State.Settings.MphUnits, 3141u);
        DrawRow(Ctx, Cx + 8.0f, 436.0f, Cw - 16.0f, 84.0f, "sun", "Temperature (°F)", "Switch between Celsius and Fahrenheit");
        DrawToggle(Ctx, Cx + Cw - 112.0f, 456.0f, State.Settings.FahrenheitUnits, 3142u);
        DrawRow(Ctx, Cx + 8.0f, 524.0f, Cw - 16.0f, 84.0f, "info", "Frontier OS build", "FRT31.261206.graphite · Vulkan .slang Native", "v3.7.2");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                      9. GALLERY
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppGallery(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Gallery", {}, true, 1005u);
    DrawButton(Ctx, 1663.0f, 80.0f, 136.0f, 58.0f, "Import", ButtonVariant::Tonal, "upload", true, 3201u);

    static constexpr std::string_view kLabels[5] = { "All photos", "Favourites", "Wallpapers", "Garage", "Imported" };
    static constexpr std::string_view kGlyphs[5] = { "gallery", "heart", "wallpaper", "car", "download" };
    EncodeLeftRail(Ctx, kLabels, kGlyphs, 0u, 3202u, 184.0f, 340.0f, 64.0f, 56.0f);

    DrawText(Ctx, 408.0f, 212.0f, "All photos", 28.0f, Ctx.Palette.Text, FontWeight::Regular);
    DrawText(Ctx, 554.0f, 216.0f, "8 photos", 15.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 408.0f, 268.0f, "November 2026", 14.0f, Ctx.Palette.Text3, FontWeight::Light);

    static constexpr uint32_t kOrder[8] = { 7u, 6u, 5u, 4u, 3u, 2u, 1u, 0u };
    constexpr float Left = 408.0f, Top = 292.0f, CellW = 358.0f, CellH = 200.0f, Gap = 12.0f;
    for (uint32_t I = 0u; I < 8u; ++I)
    {
        const float X = Left + static_cast<float>(I % 4u) * (CellW + Gap);
        const float Y = Top + static_cast<float>(I / 4u) * (CellH + Gap);
        DrawAtlasQuad(Ctx, X, Y, CellW, CellH, Ctx.Atlas.QueryGalleryThumbUv(kOrder[I]), 16.0f);
        Ctx.AddHit(X, Y, CellW, CellH, 3210u, static_cast<int32_t>(kOrder[I]));
    }
    (void)State;
}

//------------------------------------------------------------------------------------------------------------------------
//                                            10. TEAM RADIO / MESSAGES / EXCHANGE / CONNECT / WALLET / MAGAZINES / GAMES
//------------------------------------------------------------------------------------------------------------------------

void EncodeAppRadio(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Team Radio", "Voice comms", true, 1005u, -0.01f);

    // Left channels list (x=32..404, rd-body 420px) matching radio.css
    struct ChanSpec { const char* Tag; const char* Name; const char* Sub; RgbaColor Col; };
    const ChanSpec Chans[5] = {
        { "SQD",  "Squad Alpha",   "4 online",  { 0.14f, 0.78f, 0.42f, 1.0f } },
        { "TEAM", "Team Frontier", "11 online", { 0.24f, 0.57f, 1.00f, 1.0f } },
        { "PRX",  "Proximity",     "18 nearby", { 0.56f, 0.48f, 1.00f, 1.0f } },
        { "LBY",  "Lobby",         "12 online", { 0.96f, 0.62f, 0.16f, 1.0f } },
        { "RC",   "Race Control",  "3 online",  { 0.96f, 0.28f, 0.34f, 1.0f } },
    };
    DrawText(Ctx, 36.0f, 188.0f, "Channels", 13.0f, Ctx.Palette.Text3, FontWeight::Light);
    for (uint32_t I = 0u; I < 5u; ++I)
    {
        const float Cy = 212.0f + static_cast<float>(I) * 85.0f;
        const bool Sel = (I == State.SelectedRadioChan);
        DrawBox(Ctx, 32.0f, Cy, 372.0f, 76.0f, 38.0f, Sel ? Ctx.Palette.Surface2 : RgbaColor { 0, 0, 0, 0 });
        DrawCircle(Ctx, 76.0f, Cy + 38.0f, 27.0f, Sel ? Chans[I].Col : Ctx.Palette.Surface2);
        DrawText(Ctx, 76.0f, Cy + 38.0f, Chans[I].Tag, 13.0f, Sel ? RgbaColor { 0.05f, 0.06f, 0.07f, 1.0f } : Chans[I].Col, FontWeight::Bold, TextAlign::Center);
        DrawText(Ctx, 118.0f, Cy + 28.0f, Chans[I].Name, 18.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, 118.0f, Cy + 50.0f, Chans[I].Sub, 13.5f, Ctx.Palette.Text3, FontWeight::Light);
        Ctx.AddHit(32.0f, Cy, 372.0f, 76.0f, 3310u, static_cast<int32_t>(I));
    }

    // Center channel stage (x=444..1896) matching radio.css
    DrawText(Ctx, 452.0f, 206.0f, "Squad Alpha", 42.0f, Ctx.Palette.Text, FontWeight::Bold);
    DrawText(Ctx, 452.0f, 246.0f, "148.250 MHz · 5 on channel", 18.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawBox(Ctx, 1750.0f, 194.0f, 146.0f, 48.0f, 24.0f, Ctx.Palette.Surface);
    DrawCircle(Ctx, 1775.0f, 218.0f, 5.0f, Ctx.Palette.Text3);
    DrawText(Ctx, 1791.0f, 218.0f, "Standby", 17.0f, Ctx.Palette.Text2, FontWeight::Regular);

    struct PeerSpec { const char* Init; const char* Name; const char* Sub; RgbaColor Col; };
    const PeerSpec Peers[5] = {
        { "N",  "You",          "Push-to-talk", { 0.243f, 0.569f, 1.000f, 1.0f } },
        { "VK", "Vex_Kowalski", "28 ms",        { 0.243f, 0.427f, 0.435f, 1.0f } },
        { "MV", "Mara_V",       "42 ms",        { 0.314f, 0.243f, 0.435f, 1.0f } },
        { "N",  "NightOwl",     "19 ms",        { 0.243f, 0.435f, 0.259f, 1.0f } },
        { "JW", "Jonas Weber",  "61 ms",        { 0.435f, 0.373f, 0.243f, 1.0f } },
    };
    for (uint32_t I = 0u; I < 5u; ++I)
    {
        const float Px = 448.0f + static_cast<float>(I) * 182.0f;
        DrawBox(Ctx, Px, 351.0f, 170.0f, 172.0f, 24.0f, Ctx.Palette.Surface);
        DrawCircle(Ctx, Px + 85.0f, 412.5f, 41.5f, Peers[I].Col);
        DrawText(Ctx, Px + 85.0f, 412.5f, Peers[I].Init, 28.0f, { 1, 1, 1, 1 }, FontWeight::Bold, TextAlign::Center);
        DrawText(Ctx, Px + 85.0f, 472.0f, Peers[I].Name, 16.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
        DrawText(Ctx, Px + 85.0f, 496.0f, Peers[I].Sub, 13.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    }

    // Bottom PTT dock matching radio.css (Hold to talk at Cx=1169.5, Cy=772.5, r=104.5)
    DrawCard(Ctx, 444.0f, 650.0f, 1452.0f, 246.0f, 36.0f);
    DrawBox(Ctx, 468.0f, 718.0f, 276.0f, 110.0f, 55.0f, Ctx.Palette.Surface2);
    DrawGlyph(Ctx, "mic", 606.0f, 758.0f, 22.0f, Ctx.Palette.Text2);
    DrawText(Ctx, 606.0f, 792.0f, "Mute", 15.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
    Ctx.AddHit(468.0f, 718.0f, 276.0f, 110.0f, 1207u);

    DrawBox(Ctx, 756.0f, 718.0f, 276.0f, 110.0f, 55.0f, Ctx.Palette.Surface2);
    DrawGlyph(Ctx, "headset", 894.0f, 758.0f, 22.0f, Ctx.Palette.Text2);
    DrawText(Ctx, 894.0f, 792.0f, "Deafen", 15.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);

    DrawCircle(Ctx, 1169.5f, 772.5f, 104.5f, Ctx.Palette.Accent);
    DrawGlyph(Ctx, "mic", 1169.5f, 746.0f, 52.0f, { 1, 1, 1, 1 });
    DrawText(Ctx, 1169.5f, 804.0f, "Hold to talk", 18.0f, { 1, 1, 1, 0.96f }, FontWeight::SemiBold, TextAlign::Center);

    static constexpr std::string_view kTxMode[3] = { "Push-to-talk", "Voice", "Open mic" };
    DrawBox(Ctx, 1296.0f, 734.0f, 574.0f, 50.0f, 25.0f, Ctx.Palette.Inset);
    DrawSegmented(Ctx, 1296.0f, 734.0f, 376.0f, 50.0f, kTxMode, 0u, 3320u);
    DrawText(Ctx, 1298.0f, 804.0f, "MIC", 13.0f, Ctx.Palette.Text3, FontWeight::Bold);
    DrawBox(Ctx, 1340.0f, 798.0f, 528.0f, 12.0f, 6.0f, Ctx.Palette.Surface3);

    static constexpr const char* kCallouts[6] = { "Car left", "Car right", "Clear", "Box box", "Regroup", "Thanks" };
    DrawText(Ctx, 444.0f, 944.0f, "Quick callouts", 14.0f, Ctx.Palette.Text3, FontWeight::SemiBold);
    for (uint32_t I = 0u; I < 6u; ++I)
    {
        DrawBox(Ctx, 560.0f + static_cast<float>(I) * 224.0f, 916.0f, 214.0f, 58.0f, 29.0f, Ctx.Palette.Surface);
        DrawText(Ctx, 667.0f + static_cast<float>(I) * 224.0f, 945.0f, kCallouts[I], 17.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
    }
}

void EncodeAppMessaging(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Messages", {}, true, 1005u);

    DrawBox(Ctx, 1294.0f, 82.0f, 520.0f, 56.0f, 28.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
    DrawGlyph(Ctx, "search", 1326.0f, 110.0f, 18.0f, Ctx.Palette.Text3);
    DrawText(Ctx, 1350.0f, 110.0f, "Search contacts, groups and messages", 15.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawIconButton(Ctx, 1858.0f, 110.0f, 56.0f, "plus", true, false, 3420u);

    // Left threads column (x=28..468, y=168..968) matching ref_app_messaging.png
    DrawCard(Ctx, 28.0f, 168.0f, 440.0f, 800.0f);
    static constexpr std::string_view kChatTabs[2] = { "Chats · 4", "Contacts" };
    DrawSegmented(Ctx, 44.0f, 184.0f, 408.0f, 56.0f, kChatTabs, 0u, 3401u);
    struct ThreadRow { const char* Init; const char* Name; const char* Preview; RgbaColor Col; };
    const ThreadRow Rows[10] = {
        { "!",  "Message requests", "From Jane and Jenna",                       { 0.30f, 0.32f, 0.38f, 1.0f } },
        { "MC", "Miguel Cohen",     "You: Thanks! The pads are holding up great · 18m", { 0.24f, 0.27f, 0.44f, 1.0f } },
        { "JS", "Pit Crew",         "Jordan: sent a photo · 19m",                { 0.24f, 0.39f, 0.44f, 1.0f } },
        { "TA", "Garage 7",         "Tina: Up for dinner tonight after quali? · 20m", { 0.24f, 0.44f, 0.38f, 1.0f } },
        { "JB", "Sunday Brunch",    "Jenna: So excited to see everyone! · 20m",  { 0.38f, 0.44f, 0.24f, 1.0f } },
        { "MJ", "Madison Jones",    "What time was our meeting with Race Con... · 20m", { 0.24f, 0.44f, 0.33f, 1.0f } },
        { "LN", "Lea Nor",          "Did Sarah ever reach out about the drift ev... · 20m", { 0.35f, 0.24f, 0.44f, 1.0f } },
        { "JS", "Jordan Smith",     "Sent you my ghost lap, try to beat it · 20m", { 0.24f, 0.39f, 0.44f, 1.0f } },
        { "JE", "Jared Ellis",      "First to do it · 20m",                    { 0.27f, 0.44f, 0.24f, 1.0f } },
        { "LA", "Lina Asbra",       "See you at grid · 22m",                     { 0.38f, 0.44f, 0.58f, 1.0f } },
    };
    Ctx.PushClip(28.0f, 248.0f, 440.0f, 718.0f);
    for (uint32_t I = 0u; I < 10u; ++I)
    {
        const float Cy = (I == 0u) ? 294.5f : (371.0f + static_cast<float>(I - 1u) * 76.0f);
        const float Ry = Cy - 38.0f;
        const bool Sel = (I == State.SelectedChatThread);
        if (Sel) DrawBox(Ctx, 40.0f, Ry, 416.0f, 76.0f, 18.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
        if (I == 0u)
        {
            DrawCircle(Ctx, 76.0f, Cy, 21.0f, { 0.14f, 0.15f, 0.18f, 1.0f });
            DrawGlyph(Ctx, "user", 76.0f, Cy, 20.0f, Ctx.Palette.Text2);
            DrawCircle(Ctx, 94.0f, Cy - 14.0f, 10.0f, Ctx.Palette.Bad);
            DrawText(Ctx, 94.0f, Cy - 14.0f, "2", 11.5f, { 1, 1, 1, 1 }, FontWeight::SemiBold, TextAlign::Center);
        }
        else if (I >= 2u && I <= 4u)
        {
            const char* SecondInit = (I == 2u) ? "OH" : ((I == 3u) ? "MJ" : "JP");
            const RgbaColor SecondCol = (I == 2u) ? RgbaColor { 0.42f, 0.27f, 0.16f, 1.0f }
                                      : (I == 3u) ? RgbaColor { 0.22f, 0.36f, 0.34f, 1.0f }
                                                  : RgbaColor { 0.24f, 0.34f, 0.44f, 1.0f };
            DrawCircle(Ctx, 67.0f, Cy - 10.0f, 16.0f, Rows[I].Col);
            DrawText(Ctx, 67.0f, Cy - 10.0f, Rows[I].Init, 11.5f, { 1, 1, 1, 1 }, FontWeight::SemiBold, TextAlign::Center);
            DrawCircle(Ctx, 84.0f, Cy + 8.0f, 16.0f, SecondCol);
            DrawText(Ctx, 84.0f, Cy + 8.0f, SecondInit, 11.5f, { 1, 1, 1, 1 }, FontWeight::SemiBold, TextAlign::Center);
            DrawCircle(Ctx, 95.0f, Cy + 18.0f, 6.0f, Ctx.Palette.Ok);
        }
        else
        {
            DrawCircle(Ctx, 76.0f, Cy, 25.0f, Rows[I].Col);
            DrawText(Ctx, 76.0f, Cy, Rows[I].Init, 14.5f, { 1, 1, 1, 1 }, FontWeight::SemiBold, TextAlign::Center);
            if (I == 1u || I >= 5u) DrawCircle(Ctx, 95.0f, Cy + 18.0f, 6.0f, Ctx.Palette.Ok);
        }
        DrawText(Ctx, 118.0f, Cy - 10.0f, Rows[I].Name, 16.5f, Ctx.Palette.Text, FontWeight::SemiBold);
        DrawText(Ctx, 118.0f, Cy + 11.0f, Rows[I].Preview, 13.5f, Ctx.Palette.Text3, FontWeight::Regular);
        if (I == 2u || I == 8u)
        {
            DrawCircle(Ctx, 434.0f, Cy, 12.0f, Ctx.Palette.Accent);
            DrawText(Ctx, 434.0f, Cy, (I == 2u) ? "2" : "1", 12.0f, { 1, 1, 1, 1 }, FontWeight::SemiBold, TextAlign::Center);
        }
        Ctx.AddHit(40.0f, Ry, 416.0f, 76.0f, 3410u, static_cast<int32_t>(I));
    }
    Ctx.PopClip();

    // Center active chat thread (x=486..1474, w=988, y=168..968) matching messaging.css 440px 1fr 400px gap 18px
    DrawCard(Ctx, 486.0f, 168.0f, 988.0f, 800.0f);
    DrawCircle(Ctx, 532.0f, 214.0f, 22.0f, { 0.34f, 0.38f, 0.56f, 1.0f });
    DrawCircle(Ctx, 548.0f, 230.0f, 6.0f, Ctx.Palette.Ok);
    DrawText(Ctx, 532.0f, 214.0f, "MC", 14.0f, { 1, 1, 1, 1 }, FontWeight::SemiBold, TextAlign::Center);
    DrawText(Ctx, 568.0f, 204.0f, "Miguel Cohen", 17.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, 568.0f, 228.0f, "Active now", 12.0f, Ctx.Palette.Ok, FontWeight::Light);
    DrawGlyph(Ctx, "phone", 1202.0f, 214.0f, 20.0f, Ctx.Palette.Text2);
    DrawGlyph(Ctx, "camera", 1272.0f, 214.0f, 20.0f, Ctx.Palette.Text2);
    DrawGlyph(Ctx, "plus", 1344.0f, 214.0f, 20.0f, Ctx.Palette.Text2);
    DrawCircle(Ctx, 1425.0f, 214.0f, 27.0f, Ctx.Palette.Text);
    DrawGlyph(Ctx, "info", 1425.0f, 214.0f, 20.0f, Ctx.Palette.Accent);
    DrawBox(Ctx, 486.0f, 257.0f, 988.0f, 1.0f, 0.0f, Ctx.Palette.Line);

    DrawText(Ctx, 980.0f, 294.0f, "Today 14:12", 12.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawCircle(Ctx, 534.0f, 350.0f, 16.0f, { 0.34f, 0.38f, 0.56f, 1.0f });
    DrawText(Ctx, 534.0f, 350.0f, "MC", 11.0f, { 1, 1, 1, 1 }, FontWeight::SemiBold, TextAlign::Center);
    DrawBox(Ctx, 556.0f, 326.0f, 370.0f, 47.0f, 22.0f, Ctx.Palette.Surface2);
    DrawText(Ctx, 580.0f, 349.5f, "Hey! Was great seeing the new brake setup", 15.0f, Ctx.Palette.Text);
    DrawText(Ctx, 574.0f, 385.0f, "14:12", 11.0f, Ctx.Palette.Text3, FontWeight::Light);

    DrawBox(Ctx, 1116.0f, 406.0f, 336.0f, 46.0f, 22.0f, Ctx.Palette.Accent);
    DrawText(Ctx, 1140.0f, 429.0f, "Thanks! The pads are holding up great", 14.5f, { 1, 1, 1, 1 });
    DrawText(Ctx, 1444.0f, 466.0f, "Seen 14:22", 11.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);
    for (size_t M = 0u; M < State.ExtraChatMessages.size() && M < 5u; ++M)
    {
        const float My = 496.0f + static_cast<float>(M) * 62.0f;
        const float Bw = std::clamp(static_cast<float>(State.ExtraChatMessages[M].size()) * 9.5f + 48.0f, 120.0f, 420.0f);
        DrawBox(Ctx, 1452.0f - Bw, My, Bw, 46.0f, 22.0f, Ctx.Palette.Accent);
        DrawText(Ctx, 1452.0f - Bw + 22.0f, My + 23.0f, State.ExtraChatMessages[M], 14.5f, { 1, 1, 1, 1 });
    }

    DrawBox(Ctx, 486.0f, 882.0f, 988.0f, 1.0f, 0.0f, Ctx.Palette.Line);
    DrawGlyph(Ctx, "image", 522.0f, 924.0f, 20.0f, Ctx.Palette.Accent);
    DrawGlyph(Ctx, "plus", 576.0f, 924.0f, 20.0f, Ctx.Palette.Accent);
    DrawBox(Ctx, 616.0f, 898.0f, 774.0f, 50.0f, 25.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 642.0f, 923.0f, "Message", 15.0f, Ctx.Palette.Text3, FontWeight::Light);
    Ctx.AddHit(616.0f, 898.0f, 720.0f, 50.0f, 3431u);
    DrawGlyph(Ctx, "heart", 1362.0f, 923.0f, 18.0f, Ctx.Palette.Text3);
    Ctx.AddHit(1342.0f, 902.0f, 40.0f, 44.0f, 3432u);
    DrawGlyph(Ctx, "send", 1428.0f, 923.0f, 20.0f, Ctx.Palette.Accent);
    Ctx.AddHit(1396.0f, 898.0f, 64.0f, 50.0f, 3431u);

    // Right inspector column (x=1492..1892, w=400, y=168..968)
    DrawCard(Ctx, 1492.0f, 168.0f, 400.0f, 800.0f);
    DrawCircle(Ctx, 1692.0f, 244.5f, 50.0f, { 0.24f, 0.27f, 0.44f, 1.0f });
    DrawCircle(Ctx, 1728.0f, 279.0f, 10.5f, Ctx.Palette.Ok);
    DrawText(Ctx, 1692.0f, 244.5f, "MC", 28.0f, { 1, 1, 1, 1 }, FontWeight::SemiBold, TextAlign::Center);
    DrawText(Ctx, 1692.0f, 322.0f, "Miguel Cohen", 20.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
    DrawText(Ctx, 1692.0f, 347.0f, "Active now", 13.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
    DrawText(Ctx, 1692.0f, 371.0f, "@mcohen · Pit engineer · Strada V12", 12.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawButton(Ctx, 1589.0f, 399.0f, 99.0f, 45.0f, "Call", ButtonVariant::Tonal, "phone", true);
    DrawButton(Ctx, 1698.0f, 399.0f, 115.0f, 45.0f, "Video", ButtonVariant::Tonal, "camera", true);

    DrawBox(Ctx, 1506.0f, 462.0f, 372.0f, 248.0f, 16.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 1518.0f, 484.0f, "Chat colour", 14.0f, Ctx.Palette.Text2, FontWeight::Light);
    static constexpr RgbaColor kChatCols[8] = {
        { 0.24f, 0.57f, 1.00f, 1.0f }, { 0.20f, 0.82f, 0.50f, 1.0f }, { 0.96f, 0.26f, 0.34f, 1.0f }, { 0.98f, 0.82f, 0.24f, 1.0f },
        { 0.64f, 0.54f, 0.96f, 1.0f }, { 0.12f, 0.78f, 0.72f, 1.0f }, { 0.92f, 0.42f, 0.70f, 1.0f }, { 0.78f, 0.80f, 0.84f, 1.0f },
    };
    for (uint32_t C = 0u; C < 8u; ++C)
    {
        DrawCircle(Ctx, 1642.0f + static_cast<float>(C) * 28.0f, 488.0f, 10.5f, kChatCols[C], (C == 0u) ? Ctx.Palette.Text : RgbaColor { 0, 0, 0, 0 }, (C == 0u) ? 2.0f : 0.0f);
    }

    DrawLine(Ctx, 1508.0f, 514.0f, 1876.0f, 514.0f, 1.0f, Ctx.Palette.Line);
    DrawText(Ctx, 1518.0f, 547.0f, "Quick", 14.0f, Ctx.Palette.Text2, FontWeight::Light);
    DrawText(Ctx, 1518.0f, 567.0f, "reaction", 14.0f, Ctx.Palette.Text2, FontWeight::Light);
    static constexpr const char* kQuickGlyphs[6] = { "check", "heartFill", "starFill", "fire", "car", "flag" };
    DrawBox(Ctx, 1650.0f, 533.0f, 32.0f, 32.0f, 8.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
    for (uint32_t Q = 0u; Q < 6u; ++Q)
    {
        const float Qx = 1666.0f + static_cast<float>(Q) * 33.0f;
        DrawGlyph(Ctx, kQuickGlyphs[Q], Qx, 549.0f, 20.0f, Ctx.Palette.Text);
        Ctx.AddHit(Qx - 16.0f, 533.0f, 32.0f, 32.0f, 3430u, static_cast<int32_t>(Q));
    }
    DrawGlyph(Ctx, "bolt", 1798.0f, 586.0f, 20.0f, Ctx.Palette.Text);
    DrawGlyph(Ctx, "trophy", 1831.0f, 586.0f, 20.0f, Ctx.Palette.Text);
    DrawLine(Ctx, 1508.0f, 605.0f, 1876.0f, 605.0f, 1.0f, Ctx.Palette.Line);
    DrawText(Ctx, 1518.0f, 630.0f, "Mute notifications", 14.0f, Ctx.Palette.Text, FontWeight::Regular);
    DrawGlyph(Ctx, "bellOff", 1852.0f, 630.0f, 17.0f, Ctx.Palette.Text3);
    DrawLine(Ctx, 1508.0f, 656.0f, 1876.0f, 656.0f, 1.0f, Ctx.Palette.Line);
    DrawText(Ctx, 1518.0f, 681.0f, "Add to favourites", 14.0f, Ctx.Palette.Text, FontWeight::Regular);
    DrawGlyph(Ctx, "star", 1852.0f, 681.0f, 17.0f, Ctx.Palette.Text3);

    DrawText(Ctx, 1514.0f, 736.0f, "Shared photos · 0", 13.5f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1514.0f, 770.0f, "No photos yet — share one with the photo button.", 12.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1514.0f, 928.0f, "Block Miguel", 14.0f, Ctx.Palette.Bad, FontWeight::Regular);
    DrawText(Ctx, 1870.0f, 928.0f, "Delete chat", 14.0f, Ctx.Palette.Bad, FontWeight::Regular, TextAlign::Right);
    (void)State;
}

void EncodeAppExchange(const UiContext& Ctx, const FrontierOsState& State)
{
    static constexpr const char* kCurCodes[4] = { "CR", "EPC", "PGM", "VLT" };
    static constexpr double kCurRatesCr[4] = { 1.0, 1.25, 3.40, 1.20 };
    const uint32_t SellIdx = std::min<uint32_t>(State.ExchangeSellIdx, 3u);
    const uint32_t BuyIdx  = std::min<uint32_t>(State.ExchangeBuyIdx, 3u);
    const double SellAmt = std::atof(State.ExchangeAmountStr.empty() ? "0" : State.ExchangeAmountStr.c_str());
    const double SellCr  = SellAmt * kCurRatesCr[SellIdx];
    const double BuyAmt  = (kCurRatesCr[BuyIdx] > 0.0) ? (SellCr / kCurRatesCr[BuyIdx]) : 0.0;
    const double BuyCr   = BuyAmt * kCurRatesCr[BuyIdx];

    char WalletTitle[96];
    const double WalletTotalCr = static_cast<double>(State.CreditsBalance)
        + static_cast<double>(State.EpiccoinBalance) * 1.25
        + static_cast<double>(State.PigmentBalance) * 3.40
        + static_cast<double>(State.VoltcoinBalance) * 1.20;
    std::snprintf(WalletTitle, sizeof(WalletTitle), "Wallet value %.2f CR · Fixed rates", WalletTotalCr);

    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Exchange", WalletTitle, true, 1005u);
    DrawChip(Ctx, 1732.0f, 84.0f, 42.0f, "Network · Normal", false);

    // Centered single Exchange panel matching exchange.css (.ex-one: max-width 1480, 1fr 470px)
    DrawCard(Ctx, 220.0f, 168.0f, 1480.0f, 800.0f, 40.0f);
    static constexpr std::string_view kTabs[4] = { "Swap", "Send", "Buy", "Convert" };
    DrawSegmented(Ctx, 531.0f, 195.0f, 363.0f, 45.0f, kTabs, 0u, 3510u);

    char SellEq[48], BuyVal[48], BuyEq[48], SellBal[48], BuyBal[48], SellNumStr[24], BuyNumStr[24];
    const std::string& AmtDisp = State.ExchangeAmountStr.empty() ? std::string("0") : State.ExchangeAmountStr;
    std::snprintf(SellEq, sizeof(SellEq), "≈ %.2f CR", SellCr);
    if (BuyAmt <= 0.0) std::snprintf(BuyVal, sizeof(BuyVal), "0");
    else std::snprintf(BuyVal, sizeof(BuyVal), "%.2f", BuyAmt);
    std::snprintf(BuyEq, sizeof(BuyEq), "≈ %.2f CR", BuyCr);
    const double BalArr[4] = {
        State.CreditsBalance,
        static_cast<double>(State.EpiccoinBalance),
        State.PigmentBalance,
        State.VoltcoinBalance
    };
    FormatCommaUint(static_cast<uint32_t>(std::lround(BalArr[SellIdx])), SellNumStr, sizeof(SellNumStr));
    FormatCommaUint(static_cast<uint32_t>(std::lround(BalArr[BuyIdx])), BuyNumStr, sizeof(BuyNumStr));
    std::snprintf(SellBal, sizeof(SellBal), "%s %s · Max", SellNumStr, kCurCodes[SellIdx]);
    std::snprintf(BuyBal, sizeof(BuyBal), "%s %s", BuyNumStr, kCurCodes[BuyIdx]);

    // Left swap column (x=335..1115, w=780) matching ref_app_exchange.png
    DrawBox(Ctx, 335.0f, 266.0f, 780.0f, 192.0f, 32.0f, Ctx.Palette.Inset, Ctx.Palette.Line2, 2.0f);
    DrawText(Ctx, 363.0f, 298.0f, "Sell", 18.0f, Ctx.Palette.Text2, FontWeight::Regular);
    DrawText(Ctx, 368.0f, 367.0f, AmtDisp, 60.0f, Ctx.Palette.Text, FontWeight::ExtraLight);
    if (AmtDisp == "0") DrawBox(Ctx, 410.0f, 339.0f, 3.0f, 53.0f, 1.5f, Ctx.Palette.Accent);
    DrawText(Ctx, 363.0f, 430.0f, SellEq, 16.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawBox(Ctx, 940.0f, 338.0f, 147.0f, 52.0f, 26.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
    DrawCoin(Ctx, SellIdx, 952.0f, 348.0f, 32.0f);
    DrawText(Ctx, 994.0f, 364.0f, kCurCodes[SellIdx], 18.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, 1087.0f, 430.0f, SellBal, 16.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);
    Ctx.AddHit(940.0f, 416.0f, 155.0f, 32.0f, 3520u, 3);

    DrawCircle(Ctx, 725.0f, 466.0f, 24.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
    DrawGlyph(Ctx, "swapV", 725.0f, 466.0f, 18.0f, Ctx.Palette.Text);
    Ctx.AddHit(698.0f, 439.0f, 54.0f, 54.0f, 3522u);

    DrawBox(Ctx, 335.0f, 474.0f, 780.0f, 192.0f, 32.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 363.0f, 506.0f, "Buy", 18.0f, Ctx.Palette.Text2, FontWeight::Regular);
    DrawText(Ctx, 368.0f, 575.0f, BuyVal, 60.0f, (BuyAmt > 0.0) ? Ctx.Palette.Text : Ctx.Palette.Text3, FontWeight::ExtraLight);
    DrawText(Ctx, 363.0f, 638.0f, BuyEq, 16.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawBox(Ctx, 940.0f, 554.0f, 147.0f, 52.0f, 26.0f, Ctx.Palette.Surface2, Ctx.Palette.Edge, 1.0f);
    DrawCoin(Ctx, BuyIdx, 952.0f, 564.0f, 32.0f);
    DrawText(Ctx, 994.0f, 580.0f, kCurCodes[BuyIdx], 18.0f, Ctx.Palette.Text, FontWeight::Medium);
    DrawText(Ctx, 1087.0f, 638.0f, BuyBal, 16.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);

    const bool CanSwap = (SellAmt > 0.0 && SellAmt <= static_cast<double>(BalArr[SellIdx]));
    char SwapLabel[64];
    if (SellAmt <= 0.0) std::snprintf(SwapLabel, sizeof(SwapLabel), "Enter an amount");
    else if (!CanSwap) std::snprintf(SwapLabel, sizeof(SwapLabel), "Insufficient %s", kCurCodes[SellIdx]);
    else std::snprintf(SwapLabel, sizeof(SwapLabel), "Swap %.0f %s for %.2f %s", SellAmt, kCurCodes[SellIdx], BuyAmt, kCurCodes[BuyIdx]);
    DrawBox(Ctx, 339.0f, 693.0f, 771.0f, 72.0f, 36.0f, CanSwap ? Ctx.Palette.Accent : RgbaColor { 0.415f, 0.420f, 0.430f, 1.0f });
    DrawText(Ctx, 725.0f, 729.0f, SwapLabel, 18.0f, CanSwap ? RgbaColor { 1.0f, 1.0f, 1.0f, 1.0f } : RgbaColor { 0.07f, 0.08f, 0.09f, 1.0f }, FontWeight::Medium, TextAlign::Center);
    Ctx.AddHit(339.0f, 693.0f, 771.0f, 72.0f, 3523u);
    DrawText(Ctx, 725.0f, 786.0f, "1 PGM = 2.7200 EPC (3.40 CR)  |  1.20 CR · Normal", 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawBox(Ctx, 335.0f, 822.0f, 780.0f, 56.0f, 18.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
    DrawText(Ctx, 372.0f, 850.0f, "Pigment is spent in Paint.", 15.0f, Ctx.Palette.Text2, FontWeight::Light);
    DrawText(Ctx, 1087.0f, 850.0f, "Open Paint ›", 15.0f, Ctx.Palette.Accent, FontWeight::Regular, TextAlign::Right);
    Ctx.AddHit(920.0f, 822.0f, 195.0f, 56.0f, 1100u + static_cast<uint32_t>(AppId::Paint));

    // Right numpad column (x=1230..1700, 470px wide) matching .ex-pad
    DrawBox(Ctx, 1230.0f, 170.0f, 1.0f, 796.0f, 0.0f, Ctx.Palette.Line);
    static constexpr const char* kPct[5] = { "25%", "50%", "75%", "Max", "Clear" };
    for (uint32_t I = 0u; I < 5u; ++I)
    {
        DrawChip(Ctx, 1256.0f + static_cast<float>(I) * 84.0f, 194.0f, 44.0f, kPct[I], false, {}, 3520u, static_cast<int32_t>(I));
    }
    static constexpr const char* kKeys[12] = { "1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "‹" };
    for (uint32_t K = 0u; K < 12u; ++K)
    {
        const float Kx = 1326.0f + static_cast<float>(K % 3u) * 140.0f;
        const float Ky = 381.5f + static_cast<float>(K / 3u) * 146.0f;
        DrawText(Ctx, Kx, Ky, kKeys[K], 42.0f, Ctx.Palette.Text, FontWeight::Light, TextAlign::Center);
        Ctx.AddHit(Kx - 65.0f, Ky - 65.0f, 130.0f, 130.0f, 3521u, static_cast<int32_t>(K));
    }
}

void EncodeAppOnline(const UiContext& Ctx, const FrontierOsState& State)
{
    const auto& Onl = State.Online;
    const bool SignedIn = (Onl.IdentityPhase == 5u);

    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, { 0.047f, 0.051f, 0.063f, 1.0f });
    // Browser-chrome Connect page matching online.css (.ob-tabs h=54 -> y=56..110, .ob-bar h=72 -> y=110..182)
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 54.0f, 0.0f, { 0.059f, 0.063f, 0.075f, 1.0f });
    DrawBox(Ctx, 18.0f, 64.0f, 300.0f, 46.0f, 12.0f, { 0.090f, 0.094f, 0.110f, 1.0f });
    DrawCircle(Ctx, 42.0f, 87.0f, 10.0f, { 0.36f, 0.45f, 1.0f, 1.0f });
    DrawArc(Ctx, 42.5f, 87.0f, 5.0f, 45.0f, 315.0f, 2.5f, { 1, 1, 1, 1 });
    const char* TabTitle = (Onl.Page == OnlinePageKind::Start) ? "New tab" : (SignedIn ? "Connect · Online" : "Connect · Sign in");
    DrawText(Ctx, 62.0f, 87.0f, TabTitle, 14.0f, Ctx.Palette.Text, FontWeight::Regular);
    DrawText(Ctx, 294.0f, 87.0f, "×", 17.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    Ctx.AddHit(274.0f, 64.0f, 40.0f, 46.0f, 1005u);
    DrawText(Ctx, 342.0f, 87.0f, "+", 19.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    Ctx.AddHit(322.0f, 64.0f, 40.0f, 46.0f, 3611u);

    DrawBox(Ctx, 0.0f, 110.0f, 1920.0f, 72.0f, 0.0f, { 0.090f, 0.094f, 0.110f, 1.0f });
    DrawGlyph(Ctx, "back", 44.0f, 146.0f, 22.0f, Ctx.Palette.Text3);
    Ctx.AddHit(18.0f, 118.0f, 52.0f, 56.0f, 3612u);
    DrawGlyph(Ctx, "forward", 104.0f, 146.0f, 22.0f, Ctx.Palette.Text3);
    DrawGlyph(Ctx, "refresh", 164.0f, 146.0f, 20.0f, Ctx.Palette.Text2);
    Ctx.AddHit(138.0f, 118.0f, 52.0f, 56.0f, 3613u);
    DrawBox(Ctx, 206.0f, 120.0f, 1518.0f, 52.0f, 26.0f, { 0.051f, 0.055f, 0.067f, 1.0f }, Ctx.Palette.Edge, 1.0f);
    DrawGlyph(Ctx, "globe", 232.0f, 146.0f, 16.0f, Ctx.Palette.Ok);
    const char* UrlText = "frontier://connect";
    if (Onl.Page == OnlinePageKind::EosSignIn)        UrlText = "frontier://connect/eos/login";
    else if (Onl.Page == OnlinePageKind::Consent)     UrlText = "frontier://connect/eos/consent";
    else if (Onl.Page == OnlinePageKind::PortalHome)  UrlText = "frontier://connect/home";
    else if (Onl.Page == OnlinePageKind::Lobbies)     UrlText = "frontier://connect/lobbies";
    else if (Onl.Page == OnlinePageKind::CreateLobby) UrlText = "frontier://connect/create";
    else if (Onl.Page == OnlinePageKind::LobbyRoom)   UrlText = "frontier://connect/room";
    DrawText(Ctx, 256.0f, 146.0f, UrlText, 16.0f, Ctx.Palette.Text, FontWeight::Regular);
    DrawGlyph(Ctx, SignedIn ? "signal" : "connectionOff", 1762.0f, 146.0f, 16.0f, SignedIn ? Ctx.Palette.Ok : Ctx.Palette.Text3);
    const std::string ConnLbl = SignedIn
        ? (Onl.PhotonBound ? (Onl.PlayerName + " · Photon") : (Onl.PlayerName + " · EOS"))
        : Onl.StatusText;
    DrawText(Ctx, 1892.0f, 146.0f, ConnLbl, 14.5f, SignedIn ? Ctx.Palette.Ok : Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);

    if (Onl.Page == OnlinePageKind::Start)
    {
        DrawBox(Ctx, 288.0f, 240.0f, 84.0f, 84.0f, 26.0f, { 0.36f, 0.45f, 1.0f, 1.0f });
        for (uint32_t R = 0u; R < 21u; ++R)
        {
            for (uint32_t C = 0u; C < 21u; ++C)
            {
                const float Fx = (static_cast<float>(C) + 0.5f) * 4.0f - 42.0f;
                const float Fy = (static_cast<float>(R) + 0.5f) * 4.0f - 42.0f;
                const float Qx = std::max(0.0f, std::fabs(Fx) - 16.0f);
                const float Qy = std::max(0.0f, std::fabs(Fy) - 16.0f);
                if (Qx * Qx + Qy * Qy > 24.5f * 24.5f) continue;
                const float T = (static_cast<float>(R) + static_cast<float>(C)) / 40.0f;
                DrawBox(Ctx, 288.0f + static_cast<float>(C) * 4.0f, 240.0f + static_cast<float>(R) * 4.0f, 4.4f, 4.4f, 0.0f,
                        { 0.243f + (0.545f - 0.243f) * T, 0.569f + (0.361f - 0.569f) * T, 1.0f, 1.0f });
            }
        }
        DrawArc(Ctx, 330.0f, 282.0f, 14.5f, 45.0f, 315.0f, 5.5f, { 1, 1, 1, 1 });
        DrawCircle(Ctx, 343.0f, 282.0f, 4.5f, { 1, 1, 1, 1 });
        DrawText(Ctx, 398.0f, 266.0f, "Connect", 47.0f, Ctx.Palette.Text, FontWeight::Bold);
        DrawText(Ctx, 398.0f, 312.5f, "Choose a server to sign in to. Once you are in, find a lobby or start your own.", 20.5f, Ctx.Palette.Text2, FontWeight::Regular);

        struct ProviderCard { const char* Tag; const char* Title1; const char* Title2; const char* Host1; const char* Host2; const char* B1; const char* B2; const char* B3; const char* B4; const char* Ping; RgbaColor Col; };
        const ProviderCard Cards[4] = {
            { "E",   "Epic Online",  "Services",  "api.epicgames.dev",        nullptr,           "Epic Account + Connect", "Lobbies & sessions",      "Friends & presence",    "Voice (RTC)",        "Africa South · 21 ms", { 0.949f, 0.949f, 0.949f, 1.0f } },
            { "P",   "Photon Cloud", nullptr,     "ns.photonengine.io",       nullptr,           "Realtime / Fusion rooms","Best-region ping",        "Custom authentication", "Room properties",    "South Africa · 19 ms", { 0.102f, 0.639f, 1.000f, 1.0f } },
            { "aws", "Amazon GameLift", nullptr,  "gamelift.af-south-",       "1.amazonaws.com", "Cognito sign-in",        "Dedicated fleets",        "FlexMatch matchmaking", "Player sessions",    "Cape Town · 22 ms",    { 1.000f, 0.600f, 0.000f, 1.0f } },
            { "S",   "Dedicated server", nullptr, "play.frontier.local:7777", nullptr,           "Your own server",        "Token auth",              "LAN or internet",       "Full control",       "Africa South · 21 ms", { 0.561f, 0.502f, 1.000f, 1.0f } },
        };
        for (uint32_t I = 0u; I < 4u; ++I)
        {
            const float Cx = 288.0f + static_cast<float>(I) * 341.5f;
            const bool TwoLineTitle = (Cards[I].Title2 != nullptr);
            const bool TwoLineHost  = (Cards[I].Host2 != nullptr);
            const float IconY = (TwoLineTitle || TwoLineHost) ? 388.0f : ((I == 0u) ? 392.0f : 382.0f);
            const float BulletY0 = (I == 0u || I == 2u) ? 489.0f : 467.0f;
            DrawBox(Ctx, Cx, 355.0f, 319.5f, 301.0f, 26.0f, { 0.082f, 0.086f, 0.102f, 1.0f }, Ctx.Palette.Edge, 1.0f);
            DrawBox(Ctx, Cx + 26.0f, IconY, 56.0f, 56.0f, 16.0f, Cards[I].Col);
            DrawText(Ctx, Cx + 54.0f, IconY + 28.0f, Cards[I].Tag, (I == 2u) ? 18.0f : 28.0f, (I == 0u || I == 2u) ? RgbaColor { 0.07f, 0.08f, 0.09f, 1.0f } : RgbaColor { 1, 1, 1, 1 }, FontWeight::Bold, TextAlign::Center);
            DrawText(Ctx, Cx + 98.0f, IconY + (TwoLineTitle ? 12.0f : (TwoLineHost ? 11.0f : 18.0f)), Cards[I].Title1, (I == 0u) ? 23.5f : 22.0f, Ctx.Palette.Text, FontWeight::Bold);
            float HostY = IconY + (TwoLineHost ? 32.0f : 42.0f);
            if (TwoLineTitle)
            {
                DrawText(Ctx, Cx + 98.0f, IconY + 37.0f, Cards[I].Title2, 23.5f, Ctx.Palette.Text, FontWeight::Bold);
                HostY = IconY + 59.0f;
            }
            DrawText(Ctx, Cx + 98.0f, HostY, Cards[I].Host1, 13.5f, Ctx.Palette.Text3, FontWeight::Regular);
            if (TwoLineHost) DrawText(Ctx, Cx + 98.0f, HostY + 16.0f, Cards[I].Host2, 13.5f, Ctx.Palette.Text3, FontWeight::Regular);
            const char* Bs[4] = { Cards[I].B1, Cards[I].B2, Cards[I].B3, Cards[I].B4 };
            for (uint32_t B = 0u; B < 4u; ++B)
            {
                const float By = BulletY0 + static_cast<float>(B) * 31.0f;
                DrawGlyph(Ctx, "check", Cx + 33.0f, By, 17.5f, Cards[I].Col);
                DrawText(Ctx, Cx + 53.0f, By, Bs[B], 17.5f, Ctx.Palette.Text2, FontWeight::Regular);
            }
            DrawGlyph(Ctx, "signal", Cx + 31.0f, 620.0f, 14.5f, Ctx.Palette.Text3);
            DrawText(Ctx, Cx + 46.0f, 620.0f, Cards[I].Ping, 15.5f, Ctx.Palette.Text3, FontWeight::Regular);
            DrawText(Ctx, Cx + 293.5f, 620.0f, "Sign in ›", 17.5f, Ctx.Palette.Text, FontWeight::SemiBold, TextAlign::Right);
            Ctx.AddHit(Cx, 355.0f, 319.5f, 301.0f, 3620u, static_cast<int32_t>(I));
        }
        DrawGlyph(Ctx, "user", 296.0f, 698.0f, 16.5f, Ctx.Palette.Text3);
        DrawText(Ctx, 314.0f, 698.0f, "Playing offline as Nomad · signing in to a server creates your online profile", 17.5f, Ctx.Palette.Text2, FontWeight::Regular);
        return;
    }

    if (Onl.Page == OnlinePageKind::EosSignIn)
    {
        DrawCard(Ctx, 420.0f, 212.0f, 1080.0f, 672.0f, 26.0f);
        DrawBox(Ctx, 464.0f, 244.0f, 64.0f, 64.0f, 18.0f, { 0.95f, 0.95f, 0.95f, 1.0f });
        DrawText(Ctx, 496.0f, 276.0f, "E", 34.0f, { 0.07f, 0.08f, 0.09f, 1.0f }, FontWeight::Bold, TextAlign::Center);
        DrawText(Ctx, 550.0f, 264.0f, "Connect · Unified Sign In", 32.0f, Ctx.Palette.Text, FontWeight::Bold);
        DrawText(Ctx, 550.0f, 300.0f, "Sign in with Google (Xsolla) or Epic -> single canonical .UserProfile -> Photon Cloud", 16.5f, Ctx.Palette.Text2, FontWeight::Light);
        DrawText(Ctx, 464.0f, 340.0f, "Status: " + Onl.StatusText, 15.5f, (Onl.IdentityPhase == 6u) ? Ctx.Palette.Bad : Ctx.Palette.Accent, FontWeight::Regular);

        struct AuthOpt { const char* Title; const char* Sub; const char* Tag; int32_t Method; };
        const AuthOpt Opts[5] = {
            { "Sign in with Google (Xsolla Login)", "OAuth Google login via Xsolla -> Cloudflare canonical account + EOS OIDC", "XSOLLA_GOOGLE", 4 },
            { "Epic Account Portal (Recommended)",  "Opens Epic browser login (EOS_LCT_AccountPortal) & creates Connect PUID",    "EOS_LCT_AccountPortal", 0 },
            { "Persistent Auto-Login",              "Uses saved local EOS token if available, otherwise falls back to Portal",     "EOS_LCT_PersistentAuth", 1 },
            { "Epic Developer Auth Tool",           "Local DevAuthTool host:port credential for multi-client Studio testing",      "EOS_LCT_Developer", 2 },
            { "Launcher Exchange Code",             "Consume one-time -AUTH_PASSWORD token passed by the AutoSpace Launcher",      "EOS_LCT_ExchangeCode", 3 },
        };
        for (uint32_t K = 0u; K < 5u; ++K)
        {
            const float Oy = 374.0f + static_cast<float>(K) * 82.0f;
            DrawBox(Ctx, 464.0f, Oy, 992.0f, 70.0f, 16.0f, { 0.11f, 0.12f, 0.14f, 1.0f }, Ctx.Palette.Edge, 1.0f);
            DrawText(Ctx, 488.0f, Oy + 26.0f, Opts[K].Title, 17.5f, Ctx.Palette.Text, FontWeight::SemiBold);
            DrawText(Ctx, 488.0f, Oy + 50.0f, Opts[K].Sub, 13.5f, Ctx.Palette.Text2, FontWeight::Light);
            DrawButton(Ctx, 1296.0f, Oy + 13.0f, 140.0f, 44.0f, "Sign in", ButtonVariant::Filled, "login", true, 3622u, Opts[K].Method);
            Ctx.AddHit(464.0f, Oy, 992.0f, 70.0f, 3622u, Opts[K].Method);
        }
        DrawButton(Ctx, 464.0f, 804.0f, 160.0f, 48.0f, "Back", ButtonVariant::Tonal, "back", true, 3612u);
        return;
    }

    if (Onl.Page == OnlinePageKind::Consent)
    {
        DrawCard(Ctx, 480.0f, 290.0f, 960.0f, 440.0f, 26.0f);
        DrawText(Ctx, 524.0f, 344.0f, "Create AutoSpace Online Profile?", 32.0f, Ctx.Palette.Text, FontWeight::Bold);
        DrawText(Ctx, 524.0f, 396.0f, "Your Epic Account authenticated, and a new Product User ID (PUID)", 18.0f, Ctx.Palette.Text2, FontWeight::Light);
        DrawText(Ctx, 524.0f, 426.0f, "will be linked to this deployment to search lobbies and join Photon rooms.", 18.0f, Ctx.Palette.Text2, FontWeight::Light);
        DrawText(Ctx, 524.0f, 476.0f, "Status: " + Onl.StatusText, 16.0f, Ctx.Palette.Accent, FontWeight::Regular);
        DrawButton(Ctx, 524.0f, 642.0f, 220.0f, 54.0f, "Decline", ButtonVariant::Tonal, "close", true, 3626u);
        DrawButton(Ctx, 1140.0f, 642.0f, 256.0f, 54.0f, "Approve & Continue", ButtonVariant::Filled, "check", true, 3625u);
        return;
    }

    // Signed-in Connect portal header & navigation bar (PortalHome / Lobbies / CreateLobby / LobbyRoom)
    DrawBox(Ctx, 0.0f, 182.0f, 1920.0f, 82.0f, 0.0f, { 0.068f, 0.072f, 0.086f, 1.0f });
    DrawText(Ctx, 72.0f, 223.0f, "Connect", 26.0f, Ctx.Palette.Text, FontWeight::Bold);
    static constexpr std::string_view kNav[4] = { "Overview", "Lobbies", "Create Lobby", "Active Room" };
    const uint32_t ActiveTab = (Onl.Page == OnlinePageKind::Lobbies) ? 1u
                             : (Onl.Page == OnlinePageKind::CreateLobby) ? 2u
                             : (Onl.Page == OnlinePageKind::LobbyRoom) ? 3u : 0u;
    DrawSegmented(Ctx, 300.0f, 200.0f, 640.0f, 46.0f, kNav, ActiveTab, 3628u);
    DrawButton(Ctx, 1500.0f, 200.0f, 200.0f, 46.0f, Onl.PhotonOpen ? "Photon Connected" : "Bind Photon", Onl.PhotonOpen ? ButtonVariant::Tonal : ButtonVariant::Filled, "bolt", true, 3650u);
    DrawButton(Ctx, 1718.0f, 200.0f, 146.0f, 46.0f, "Sign out", ButtonVariant::Tonal, "close", true, 3629u);

    if (Onl.Page == OnlinePageKind::PortalHome)
    {
        DrawCard(Ctx, 72.0f, 296.0f, 860.0f, 390.0f, 22.0f);
        DrawCardTitle(Ctx, 102.0f, 338.0f, "Unified Account · EOS + Xsolla + Photon", Ctx.Palette.Accent);
        DrawText(Ctx, 102.0f, 386.0f, "Driver: " + Onl.PlayerName, 26.0f, Ctx.Palette.Text, FontWeight::Bold);
        DrawText(Ctx, 102.0f, 422.0f, "Canonical ID: " + (Onl.CanonicalAccountId.empty() ? std::string("pending") : Onl.CanonicalAccountId) + " · PUID: " + (Onl.ProductUserId.empty() ? std::string("pending") : Onl.ProductUserId), 14.5f, Ctx.Palette.Text2, FontWeight::Light);
        const std::string LinkTxt = std::string("Linked: ") + (Onl.GoogleLinked ? "Google(Xsolla) " : "") + (Onl.EpicLinked ? "Epic " : "") + ((!Onl.GoogleLinked && !Onl.EpicLinked) ? "Pending" : "");
        DrawText(Ctx, 102.0f, 452.0f, LinkTxt + " · Photon: " + (Onl.PhotonOpen ? "Open" : (Onl.PhotonBound ? "Bound" : "Ready")), 15.5f, Onl.PhotonOpen ? Ctx.Palette.Ok : Ctx.Palette.Text2, FontWeight::Regular);
        DrawText(Ctx, 102.0f, 484.0f, "Save: AutoSpace.UserProfile (rev " + std::to_string(Onl.ProfileRevision) + ") · " + Onl.StatusText, 14.0f, Ctx.Palette.Text3, FontWeight::Light);
        DrawButton(Ctx, 102.0f, 542.0f, 220.0f, 48.0f, "Search Lobbies", ButtonVariant::Filled, "search", true, 3628u, 1);
        DrawButton(Ctx, 338.0f, 542.0f, 210.0f, 48.0f, "Create Lobby", ButtonVariant::Tonal, "plus", true, 3628u, 2);
        DrawButton(Ctx, 102.0f, 606.0f, 240.0f, 48.0f, "Link Google / Epic", ButtonVariant::Tonal, "link", true, 3653u);
        DrawButton(Ctx, 358.0f, 606.0f, 240.0f, 48.0f, "Sync .UserProfile", ButtonVariant::Tonal, "refresh", true, 3654u);

        DrawCard(Ctx, 968.0f, 296.0f, 880.0f, 390.0f, 22.0f);
        DrawCardTitle(Ctx, 998.0f, 338.0f, "Quick Matchmaking", Ctx.Palette.Accent);
        DrawText(Ctx, 998.0f, 392.0f, "Bucket: " + Onl.BucketId, 18.0f, Ctx.Palette.Text, FontWeight::Medium);
        DrawText(Ctx, 998.0f, 426.0f, "Discovered EOS sessions: " + std::to_string(Onl.Lobbies.size()), 18.0f, Ctx.Palette.Text2, FontWeight::Light);
        DrawButton(Ctx, 998.0f, 606.0f, 230.0f, 48.0f, "Refresh Sessions", ButtonVariant::Filled, "refresh", true, 3630u);
    }
    else if (Onl.Page == OnlinePageKind::Lobbies)
    {
        DrawText(Ctx, 72.0f, 314.0f, "EOS Lobbies · " + Onl.BucketId, 28.0f, Ctx.Palette.Text, FontWeight::Bold);
        DrawButton(Ctx, 1440.0f, 292.0f, 190.0f, 48.0f, "Refresh", ButtonVariant::Filled, "refresh", true, 3630u);
        DrawButton(Ctx, 1650.0f, 292.0f, 200.0f, 48.0f, "Create Lobby", ButtonVariant::Tonal, "plus", true, 3628u, 2);

        if (Onl.Lobbies.empty())
        {
            DrawCard(Ctx, 72.0f, 368.0f, 1778.0f, 220.0f, 20.0f);
            DrawText(Ctx, 961.0f, 464.0f, "No EOS sessions found yet · click Refresh or Create Lobby", 20.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
        }
        else
        {
            const uint32_t ShowN = std::min<uint32_t>(static_cast<uint32_t>(Onl.Lobbies.size()), 6u);
            for (uint32_t I = 0u; I < ShowN; ++I)
            {
                const auto& L = Onl.Lobbies[I];
                const float Ry = 368.0f + static_cast<float>(I) * 94.0f;
                DrawCard(Ctx, 72.0f, Ry, 1778.0f, 82.0f, 16.0f);
                DrawText(Ctx, 100.0f, Ry + 28.0f, L.SessionName.empty() ? "AutoSpace Session" : L.SessionName, 20.0f, Ctx.Palette.Text, FontWeight::SemiBold);
                DrawText(Ctx, 100.0f, Ry + 54.0f, L.MapName + " · " + L.ModeName + " · Host: " + L.HostName, 14.5f, Ctx.Palette.Text2, FontWeight::Light);
                const uint32_t Used = (L.MaxPlayers > L.OpenSlots) ? (L.MaxPlayers - L.OpenSlots) : 1u;
                DrawText(Ctx, 1520.0f, Ry + 41.0f, std::to_string(Used) + "/" + std::to_string(L.MaxPlayers) + " players", 16.0f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Right);
                DrawButton(Ctx, 1660.0f, Ry + 17.0f, 160.0f, 48.0f, "Join", ButtonVariant::Filled, "check", true, 3631u, static_cast<int32_t>(I));
            }
        }
    }
    else if (Onl.Page == OnlinePageKind::CreateLobby)
    {
        static constexpr std::string_view kMaps[7] = { "Cyclorama", "Forest Stage", "Racing Garage", "Training Ground", "Editorial BTS", "Bounce Studio", "Warehouse" };
        static constexpr std::string_view kModes[4] = { "Free Roam", "Time Attack", "Drift", "Ranked" };
        DrawCard(Ctx, 72.0f, 296.0f, 1778.0f, 520.0f, 22.0f);
        DrawCardTitle(Ctx, 108.0f, 344.0f, "Create & Advertise EOS Session + Photon Room", Ctx.Palette.Accent);

        DrawText(Ctx, 108.0f, 404.0f, "Stage / Level", 17.0f, Ctx.Palette.Text2, FontWeight::Medium);
        DrawSegmented(Ctx, 108.0f, 424.0f, 1280.0f, 48.0f, kMaps, Onl.DraftLevelIdx % 7u, 3640u);

        DrawText(Ctx, 108.0f, 504.0f, "Session Mode", 17.0f, Ctx.Palette.Text2, FontWeight::Medium);
        DrawSegmented(Ctx, 108.0f, 524.0f, 760.0f, 48.0f, kModes, Onl.DraftModeIdx % 4u, 3641u);

        DrawText(Ctx, 108.0f, 608.0f, "Max Drivers: " + std::to_string(Onl.DraftMaxPlayers), 20.0f, Ctx.Palette.Text, FontWeight::SemiBold);
        DrawButton(Ctx, 310.0f, 594.0f, 56.0f, 44.0f, "-", ButtonVariant::Tonal, {}, false, 3642u, -2);
        DrawButton(Ctx, 380.0f, 594.0f, 56.0f, 44.0f, "+", ButtonVariant::Tonal, {}, false, 3642u, +2);

        DrawButton(Ctx, 108.0f, 710.0f, 320.0f, 56.0f, "Create & Advertise Lobby", ButtonVariant::Filled, "bolt", true, 3643u);
    }
    else
    {
        DrawCard(Ctx, 72.0f, 296.0f, 1778.0f, 520.0f, 22.0f);
        DrawCardTitle(Ctx, 108.0f, 344.0f, "Active Online Session", Ctx.Palette.Accent);
        DrawText(Ctx, 108.0f, 404.0f, Onl.ActiveSessionName.empty() ? std::string("No active EOS session") : Onl.ActiveSessionName, 30.0f, Ctx.Palette.Text, FontWeight::Bold);
        DrawText(Ctx, 108.0f, 452.0f, "Stage: " + (Onl.ActiveMapName.empty() ? std::string("Cyclorama") : Onl.ActiveMapName) + " · Mode: " + (Onl.ActiveModeName.empty() ? std::string("Free Roam") : Onl.ActiveModeName), 18.0f, Ctx.Palette.Text2, FontWeight::Light);
        DrawText(Ctx, 108.0f, 492.0f, std::string("Photon Room: ") + (Onl.PhotonOpen ? "Connected & transmitting" : (Onl.PhotonBound ? "Identity bound (opening...)" : "Pending Photon bind")), 18.0f, Onl.PhotonOpen ? Ctx.Palette.Ok : Ctx.Palette.Accent, FontWeight::Medium);
        DrawText(Ctx, 108.0f, 530.0f, "Status: " + Onl.StatusText, 15.0f, Ctx.Palette.Text3, FontWeight::Light);

        DrawButton(Ctx, 108.0f, 700.0f, 250.0f, 54.0f, Onl.PhotonOpen ? "Photon Active" : "Connect Photon", ButtonVariant::Filled, "bolt", true, 3650u);
        DrawButton(Ctx, 378.0f, 700.0f, 230.0f, 54.0f, "Start Match", ButtonVariant::Tonal, "play", true, 3651u);
        DrawButton(Ctx, 628.0f, 700.0f, 200.0f, 54.0f, "Leave Lobby", ButtonVariant::Tonal, "close", true, 3652u);
    }
}

void EncodeAppFinance(const UiContext& Ctx, const FrontierOsState& State)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.IsLight ? Ctx.Palette.AppBg : RgbaColor { 0.0f, 0.0f, 0.0f, 1.0f });
    EncodeAppBar(Ctx, "Wallet", "Frontier Pay · funds and card", true, 1005u);
    const bool XsollaLinked = State.Online.GoogleLinked || (State.Online.IdentityPhase == 5u);
    DrawBox(Ctx, 1680.0f, 84.0f, 212.0f, 40.0f, 20.0f, Ctx.Palette.Surface, Ctx.Palette.Edge, 1.0f);
    DrawCircle(Ctx, 1700.0f, 104.0f, 4.5f, XsollaLinked ? Ctx.Palette.Ok : Ctx.Palette.Warn);
    DrawText(Ctx, 1714.0f, 104.0f, XsollaLinked ? "Xsolla · linked" : "Xsolla · not configured", 13.5f, Ctx.Palette.Text2, FontWeight::Light);

    // Centered tabs & Carbon Card matching ref_app_finance.png (x=500..1420, y=316..894)
    static constexpr std::string_view kTabs[3] = { "Wallet", "Cards", "History" };
    DrawSegmented(Ctx, 700.0f, 170.0f, 474.0f, 46.0f, kTabs, static_cast<uint32_t>(State.ActiveFinanceSection) % 3u, 3710u);

    // Carbon Card (x=500..1420, y=316..894) with woven carbon pattern
    DrawBox(Ctx, 500.0f, 316.0f, 920.0f, 578.0f, 36.0f, { 0.085f, 0.090f, 0.102f, 1.0f }, Ctx.Palette.Line2, 1.5f);
    for (uint32_t R = 0u; R < 26u; ++R)
    {
        for (uint32_t C = 0u; C < 42u; ++C)
        {
            if (((R + C) & 1u) == 0u)
            {
                DrawBox(Ctx, 514.0f + static_cast<float>(C) * 21.2f, 330.0f + static_cast<float>(R) * 21.0f,
                        14.0f, 14.0f, 2.0f, { 0.145f, 0.152f, 0.168f, 0.65f });
            }
        }
    }
    DrawText(Ctx, 1371.0f, 371.5f, "CARBON", 33.0f, { 0.82f, 0.84f, 0.86f, 1.0f }, FontWeight::Bold, TextAlign::Right, 0.28f);
    DrawText(Ctx, 1371.0f, 398.0f, "FRONTIER CARD", 12.5f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right, 0.18f);
    DrawBox(Ctx, 546.0f, 476.0f, 74.0f, 56.0f, 10.0f, { 0.72f, 0.74f, 0.78f, 0.90f });
    DrawText(Ctx, 546.0f, 613.0f, "$0", 84.0f, { 0.83f, 0.84f, 0.86f, 1.0f }, FontWeight::Light);
    DrawText(Ctx, 632.0f, 613.0f, ".00", 84.0f, { 0.83f, 0.84f, 0.86f, 0.46f }, FontWeight::Light, TextAlign::Left, -0.02f);
    DrawText(Ctx, 546.0f, 678.0f, "Total balance", 15.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawButton(Ctx, 1034.0f, 582.0f, 164.0f, 50.0f, "+ Add funds", ButtonVariant::Tonal, {}, false, 3720u);
    DrawButton(Ctx, 1212.0f, 582.0f, 162.0f, 50.0f, "Convert", ButtonVariant::Tonal, "swapH", false, 3721u);
    DrawText(Ctx, 546.0f, 822.0f, "NOMAD", 18.0f, { 1, 1, 1, 0.85f }, FontWeight::Regular, TextAlign::Left, 0.18f);
    DrawText(Ctx, 546.0f, 848.0f, "MEMBER SINCE 11/26", 12.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawText(Ctx, 1200.0f, 834.0f, "••••  8035", 20.0f, { 1, 1, 1, 0.88f }, FontWeight::Regular, TextAlign::Right);
    DrawText(Ctx, 1368.0f, 834.0f, "FRONTIER PAY", 13.0f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Right);
}

void EncodeAppNewsstand(const UiContext& Ctx, const FrontierOsState&)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f, Ctx.Palette.AppBg);
    EncodeAppBar(Ctx, "Magazines", {}, true, 1005u);
    DrawButton(Ctx, 1682.0f, 80.0f, 205.0f, 59.0f, "Marketplace", ButtonVariant::Tonal, "store", true, 1100u + static_cast<uint32_t>(AppId::Store));

    DrawText(Ctx, 36.0f, 184.0f, "Your library · 0", 14.0f, Ctx.Palette.Text3, FontWeight::Light);
    DrawGlyph(Ctx, "book", 960.0f, 412.0f, 54.0f, Ctx.Palette.Text3);
    DrawText(Ctx, 960.0f, 468.0f, "No magazines yet", 22.0f, Ctx.Palette.Text, FontWeight::Medium, TextAlign::Center);
    DrawText(Ctx, 960.0f, 502.0f, "Issues you buy in Marketplace appear here.", 15.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Center);
    DrawButton(Ctx, 836.0f, 536.0f, 248.0f, 56.0f, "Browse magazines", ButtonVariant::Filled, {}, false, 1100u + static_cast<uint32_t>(AppId::Store));
}

void EncodeAppArcadeGame(const UiContext& Ctx, const FrontierOsState& State, const HmiInteractiveConfiguration&)
{
    DrawBox(Ctx, 0.0f, 56.0f, 1920.0f, 936.0f, 0.0f,
            (State.ForegroundApp == AppId::NeonDrift) ? Ctx.Palette.AppBg : RgbaColor { 0.025f, 0.027f, 0.032f, 1.0f });
    const AppCatalogMeta& Meta = QueryAppMeta(State.ForegroundApp);
    const char* Sub = (State.ForegroundApp == AppId::Tiles2048) ? "Slide Studio"
                    : (State.ForegroundApp == AppId::Breaker || State.ForegroundApp == AppId::LaneRush) ? "Pocket Garage"
                                                                : "Afterglow Games";
    EncodeAppBar(Ctx, Meta.Name, Sub, true, 1005u);
    char BestStr[32];
    if (State.Arcade.BestScore > 0) std::snprintf(BestStr, sizeof(BestStr), "Best %d", State.Arcade.BestScore);
    else std::snprintf(BestStr, sizeof(BestStr), "No best yet");
    DrawText(Ctx, 1796.0f, 110.0f, BestStr, 14.0f, Ctx.Palette.Text3, FontWeight::Light, TextAlign::Right);
    DrawGlyph(Ctx, "refresh", 1838.0f, 110.0f, 20.0f, Ctx.Palette.Text2);
    Ctx.AddHit(1820.0f, 88.0f, 36.0f, 44.0f, 3802u);
    DrawGlyph(Ctx, "pause", 1876.0f, 110.0f, 20.0f, Ctx.Palette.Text2);
    Ctx.AddHit(1858.0f, 88.0f, 36.0f, 44.0f, 3803u);

    const bool Live = State.Arcade.Playing;

    // Dimmed (modal) or Live game canvas matching ref_app_*.png
    if (State.ForegroundApp == AppId::Tiles2048)
    {
        char ScoreBuf[16], BestBuf[16];
        std::snprintf(ScoreBuf, sizeof(ScoreBuf), "%d", Live ? State.Arcade.Score : 0);
        std::snprintf(BestBuf, sizeof(BestBuf), "%d", Live ? State.Arcade.BestScore : 0);
        DrawText(Ctx, 640.0f, 224.0f, "2048", 56.0f, { 0.96f, 0.78f, 0.24f, Live ? 1.0f : 0.65f }, FontWeight::Bold);
        DrawBox(Ctx, 828.0f, 194.0f, 118.0f, 56.0f, 12.0f, { 0.16f, 0.14f, 0.12f, Live ? 0.95f : 0.72f });
        DrawText(Ctx, 887.0f, 222.0f, "Undo", 16.0f, { 0.90f, 0.86f, 0.80f, Live ? 0.95f : 0.55f }, FontWeight::Medium, TextAlign::Center);
        if (Live) Ctx.AddHit(828.0f, 194.0f, 118.0f, 56.0f, 3804u);
        DrawBox(Ctx, 968.0f, 194.0f, 146.0f, 56.0f, 12.0f, { 0.34f, 0.31f, 0.28f, Live ? 0.95f : 0.72f });
        DrawText(Ctx, 1041.0f, 211.0f, "SCORE", 11.0f, { 0.80f, 0.76f, 0.71f, Live ? 0.85f : 0.45f }, FontWeight::SemiBold, TextAlign::Center);
        DrawText(Ctx, 1041.0f, 234.0f, ScoreBuf, 20.0f, { 0.90f, 0.88f, 0.85f, Live ? 1.0f : 0.55f }, FontWeight::Bold, TextAlign::Center);
        DrawBox(Ctx, 1134.0f, 194.0f, 146.0f, 56.0f, 12.0f, { 0.34f, 0.31f, 0.28f, Live ? 0.95f : 0.72f });
        DrawText(Ctx, 1207.0f, 211.0f, "BEST", 11.0f, { 0.80f, 0.76f, 0.71f, Live ? 0.85f : 0.45f }, FontWeight::SemiBold, TextAlign::Center);
        DrawText(Ctx, 1207.0f, 234.0f, BestBuf, 20.0f, { 0.90f, 0.88f, 0.85f, Live ? 1.0f : 0.55f }, FontWeight::Bold, TextAlign::Center);
        DrawBox(Ctx, 640.0f, 278.0f, 640.0f, 640.0f, 24.0f, { 0.34f, 0.31f, 0.29f, Live ? 1.0f : 0.90f });
        for (uint32_t R = 0u; R < 4u; ++R)
        {
            for (uint32_t C = 0u; C < 4u; ++C)
            {
                const float Tx = 660.0f + static_cast<float>(C) * 154.0f;
                const float Ty = 298.0f + static_cast<float>(R) * 154.0f;
                const uint16_t Val = Live ? State.Arcade.Grid2048[R * 4u + C] : (((R == 1u && C == 3u) || (R == 2u && C == 0u)) ? 2u : 0u);
                RgbaColor TileCol = { 0.38f, 0.35f, 0.32f, Live ? 0.95f : 0.88f };
                if (Val == 2u) TileCol = { 0.93f, 0.89f, 0.85f, Live ? 1.0f : 0.47f };
                else if (Val == 4u) TileCol = { 0.93f, 0.87f, 0.78f, 1.0f };
                else if (Val == 8u) TileCol = { 0.95f, 0.69f, 0.47f, 1.0f };
                else if (Val == 16u) TileCol = { 0.96f, 0.58f, 0.39f, 1.0f };
                else if (Val == 32u) TileCol = { 0.96f, 0.48f, 0.37f, 1.0f };
                else if (Val >= 64u) TileCol = { 0.96f, 0.37f, 0.23f, 1.0f };
                if (!Live && ((R == 1u && C == 3u) || (R == 2u && C == 0u))) TileCol = { 0.44f, 0.41f, 0.38f, 0.92f };
                DrawBox(Ctx, Tx, Ty, 138.0f, 138.0f, 14.0f, TileCol);
                if (Live && Val > 0u)
                {
                    char Tbuf[12];
                    std::snprintf(Tbuf, sizeof(Tbuf), "%u", Val);
                    DrawText(Ctx, Tx + 69.0f, Ty + 69.0f, Tbuf, Val >= 100u ? 36.0f : 46.0f, (Val <= 4u) ? RgbaColor { 0.25f, 0.22f, 0.20f, 1.0f } : RgbaColor { 1.0f, 1.0f, 1.0f, 1.0f }, FontWeight::Bold, TextAlign::Center);
                }
                else if (!Live && R == 1u && C == 3u)
                {
                    DrawText(Ctx, Tx + 69.0f, Ty + 69.0f, "2", 46.0f, { 0.18f, 0.16f, 0.15f, 0.80f }, FontWeight::Bold, TextAlign::Center);
                }
            }
        }
        if (Live)
        {
            DrawButton(Ctx, 420.0f, 550.0f, 160.0f, 56.0f, "Left", ButtonVariant::Tonal, "chevLeft", false, 3805u, 0);
            DrawButton(Ctx, 1340.0f, 550.0f, 160.0f, 56.0f, "Right", ButtonVariant::Tonal, "chevRight", true, 3805u, 1);
            DrawButton(Ctx, 880.0f, 926.0f, 160.0f, 48.0f, "Down", ButtonVariant::Tonal, "chevDown", false, 3805u, 3);
            DrawButton(Ctx, 1340.0f, 470.0f, 160.0f, 56.0f, "Up", ButtonVariant::Tonal, {}, false, 3805u, 2);
        }
    }
    else
    {
        if (State.ForegroundApp == AppId::NeonDrift)
        {
            Ctx.PushClip(0.0f, 162.0f, 1920.0f, 830.0f);
            DrawBox(Ctx, 0.0f, 162.0f, 1920.0f, 830.0f, 0.0f, { 0.008f, 0.012f, 0.020f, 1.0f });
            static constexpr int kCtrl = 16;
            static constexpr float kCtrlPts[kCtrl][2] = {
                {   90.0f, 1020.0f }, {  175.0f,  850.0f }, {  290.0f,  720.0f }, {  255.0f,  580.0f },
                {  225.0f,  460.0f }, {  330.0f,  355.0f }, {  560.0f,  350.0f }, {  760.0f,  465.0f },
                {  980.0f,  560.0f }, { 1180.0f,  560.0f }, { 1380.0f,  525.0f }, { 1560.0f,  505.0f },
                { 1740.0f,  510.0f }, { 1865.0f,  560.0f }, { 1940.0f,  620.0f }, { 2020.0f,  680.0f }
            };
            constexpr int kSub = 22;
            float Px[kSub + 1], Py[kSub + 1], Pnx[kSub + 1], Pny[kSub + 1];
            for (int S = 0; S <= kSub; ++S)
            {
                const float U = (static_cast<float>(S) / static_cast<float>(kSub)) * static_cast<float>(kCtrl - 3) + 1.0f;
                const int I1 = std::min(kCtrl - 2, static_cast<int>(U));
                const float T = U - static_cast<float>(I1);
                const float T2 = T * T, T3 = T2 * T;
                const int I0 = std::max(0, I1 - 1), I2 = std::min(kCtrl - 1, I1 + 1), I3 = std::min(kCtrl - 1, I1 + 2);
                auto Cr = [&](int C) {
                    return 0.5f * ((2.0f * kCtrlPts[I1][C])
                        + (-kCtrlPts[I0][C] + kCtrlPts[I2][C]) * T
                        + (2.0f * kCtrlPts[I0][C] - 5.0f * kCtrlPts[I1][C] + 4.0f * kCtrlPts[I2][C] - kCtrlPts[I3][C]) * T2
                        + (-kCtrlPts[I0][C] + 3.0f * kCtrlPts[I1][C] - 3.0f * kCtrlPts[I2][C] + kCtrlPts[I3][C]) * T3);
                };
                Px[S] = Cr(0); Py[S] = Cr(1);
            }
            for (int S = 0; S <= kSub; ++S)
            {
                const int Sa = std::max(0, S - 1), Sb = std::min(kSub, S + 1);
                const float Dx = Px[Sb] - Px[Sa], Dy = Py[Sb] - Py[Sa];
                const float Len = std::max(1.0f, std::sqrt(Dx * Dx + Dy * Dy));
                Pnx[S] = -Dy / Len; Pny[S] = Dx / Len;
            }
            const float WallA = Live ? 0.90f : 0.22f;
            for (int S = 0; S < kSub; ++S)
            {
                DrawLine(Ctx, Px[S], Py[S], Px[S + 1], Py[S + 1], 192.0f, { 0.036f, 0.042f, 0.062f, Live ? 0.94f : 0.72f });
            }
            for (int S = 0; S < kSub; ++S)
            {
                DrawLine(Ctx, Px[S] + Pnx[S] * 96.0f, Py[S] + Pny[S] * 96.0f, Px[S + 1] + Pnx[S + 1] * 96.0f, Py[S + 1] + Pny[S + 1] * 96.0f, 24.0f, { 0.96f, 0.24f, 0.66f, Live ? 0.26f : 0.09f });
                DrawLine(Ctx, Px[S] + Pnx[S] * 96.0f, Py[S] + Pny[S] * 96.0f, Px[S + 1] + Pnx[S + 1] * 96.0f, Py[S + 1] + Pny[S + 1] * 96.0f, 7.0f,  { 0.96f, 0.30f, 0.72f, WallA });
                DrawLine(Ctx, Px[S] - Pnx[S] * 96.0f, Py[S] - Pny[S] * 96.0f, Px[S + 1] - Pnx[S + 1] * 96.0f, Py[S + 1] - Pny[S + 1] * 96.0f, 24.0f, { 0.20f, 0.64f, 0.98f, Live ? 0.26f : 0.09f });
                DrawLine(Ctx, Px[S] - Pnx[S] * 96.0f, Py[S] - Pny[S] * 96.0f, Px[S + 1] - Pnx[S + 1] * 96.0f, Py[S + 1] - Pny[S + 1] * 96.0f, 7.0f,  { 0.24f, 0.72f, 1.00f, WallA });
            }
            const float CarPx = Live ? State.Arcade.CarX : 952.0f;
            const float CarPy = Live ? State.Arcade.CarY : 595.0f;
            DrawCircle(Ctx, CarPx + 9.0f, CarPy - 42.0f, 92.0f, { 0.16f, 0.48f, 0.98f, Live ? 0.28f : 0.20f });
            DrawCircle(Ctx, CarPx + 9.0f, CarPy - 42.0f, 48.0f, { 0.22f, 0.62f, 1.00f, Live ? 0.45f : 0.30f });
            DrawCircle(Ctx, CarPx, CarPy, 26.0f, { 0.32f, 0.74f, 1.00f, Live ? 0.85f : 0.36f });
            char LapStr[16], TimeStr[24], SpdStr[16];
            std::snprintf(LapStr, sizeof(LapStr), "%d/3", Live ? State.Arcade.Lap : 1);
            const float Tm = Live ? State.Arcade.ElapsedSec : 0.0f;
            std::snprintf(TimeStr, sizeof(TimeStr), "%d:%05.2f", static_cast<int>(Tm) / 60, std::fmod(Tm, 60.0f));
            std::snprintf(SpdStr, sizeof(SpdStr), "%d", Live ? static_cast<int>(std::lround(State.Arcade.CarSpeed)) : 0);
            const float HudA = Live ? 0.90f : 0.20f;
            DrawText(Ctx, 38.0f, 174.0f, "LAP",  11.0f, { 1, 1, 1, Live ? 0.60f : 0.16f }, FontWeight::Light);
            DrawText(Ctx, 134.0f, 174.0f, "TIME", 11.0f, { 1, 1, 1, Live ? 0.60f : 0.16f }, FontWeight::Light);
            DrawText(Ctx, 316.0f, 174.0f, "BEST", 11.0f, { 1, 1, 1, Live ? 0.60f : 0.16f }, FontWeight::Light);
            DrawText(Ctx, 38.0f, 198.0f, LapStr, 28.0f, { 1, 1, 1, HudA }, FontWeight::Bold);
            DrawText(Ctx, 134.0f, 198.0f, TimeStr, 28.0f, { 1, 1, 1, HudA }, FontWeight::Medium);
            DrawText(Ctx, 316.0f, 198.0f, "0:00.00", 22.0f, { 1, 1, 1, Live ? 0.65f : 0.16f }, FontWeight::Regular);
            DrawText(Ctx, 464.0f, 198.0f, "--:--.--", 22.0f, { 1, 1, 1, Live ? 0.45f : 0.12f }, FontWeight::Light);
            static constexpr float kMap[9][2] = {
                { 1765.0f, 200.0f }, { 1825.0f, 205.0f }, { 1848.0f, 240.0f }, { 1835.0f, 290.0f },
                { 1795.0f, 305.0f }, { 1760.0f, 285.0f }, { 1775.0f, 255.0f }, { 1752.0f, 225.0f }, { 1765.0f, 200.0f }
            };
            for (int M = 0; M < 8; ++M)
            {
                DrawLine(Ctx, kMap[M][0], kMap[M][1], kMap[M + 1][0], kMap[M + 1][1], 5.0f, { 0.16f, 0.54f, 0.88f, Live ? 0.85f : 0.36f });
            }
            DrawText(Ctx, 1842.0f, 756.0f, SpdStr, 42.0f, { 1, 1, 1, Live ? 0.92f : 0.32f }, FontWeight::Bold, TextAlign::Right);
            DrawText(Ctx, 1842.0f, 792.0f, "km/h", 13.0f, { 1, 1, 1, Live ? 0.60f : 0.22f }, FontWeight::Light, TextAlign::Right);
            DrawCircle(Ctx, 72.0f, 888.0f, 44.0f, { 1, 1, 1, Live ? 0.18f : 0.045f });
            DrawCircle(Ctx, 184.0f, 888.0f, 44.0f, { 1, 1, 1, Live ? 0.18f : 0.045f });
            DrawCircle(Ctx, 1736.0f, 888.0f, 44.0f, { 1, 1, 1, Live ? 0.18f : 0.045f });
            DrawCircle(Ctx, 1848.0f, 888.0f, 44.0f, { 1, 1, 1, Live ? 0.18f : 0.045f });
            if (Live)
            {
                DrawGlyph(Ctx, "chevLeft", 72.0f, 888.0f, 22.0f, { 1, 1, 1, 0.85f });
                DrawGlyph(Ctx, "chevRight", 184.0f, 888.0f, 22.0f, { 1, 1, 1, 0.85f });
                Ctx.AddHit(28.0f, 844.0f, 88.0f, 88.0f, 3808u, 0);
                Ctx.AddHit(140.0f, 844.0f, 88.0f, 88.0f, 3808u, 1);
                Ctx.AddHit(1692.0f, 844.0f, 88.0f, 88.0f, 3808u, 2);
                Ctx.AddHit(1804.0f, 844.0f, 88.0f, 88.0f, 3808u, 3);
            }
            Ctx.PopClip();
        }
        else if (State.ForegroundApp == AppId::Breaker)
        {
            static constexpr RgbaColor kBrickCols[5] = {
                { 0.95f, 0.24f, 0.28f, 1.0f }, { 0.96f, 0.52f, 0.16f, 1.0f }, { 0.96f, 0.82f, 0.20f, 1.0f },
                { 0.22f, 0.82f, 0.44f, 1.0f }, { 0.24f, 0.56f, 0.98f, 1.0f }
            };
            char BrScore[16];
            std::snprintf(BrScore, sizeof(BrScore), "%d", Live ? State.Arcade.Score : 0);
            DrawText(Ctx, 420.0f, 206.0f, BrScore, 18.0f, { 1, 1, 1, Live ? 0.92f : 0.35f }, FontWeight::Medium);
            DrawText(Ctx, 1400.0f, 206.0f, "Level 1", 18.0f, { 1, 1, 1, Live ? 0.92f : 0.35f }, FontWeight::Medium, TextAlign::Right);
            for (uint32_t R = 0u; R < 5u; ++R)
            {
                for (uint32_t C = 0u; C < 10u; ++C)
                {
                    const uint32_t Bit = R * 10u + C;
                    if (Live && ((State.Arcade.BricksAlive & (1ull << Bit)) == 0ull)) continue;
                    const float Bx = 410.0f + static_cast<float>(C) * 110.0f;
                    const float By = 250.0f + static_cast<float>(R) * 35.0f;
                    const RgbaColor Bc = kBrickCols[R];
                    DrawBox(Ctx, Bx - 5.0f, By - 5.0f, 112.0f, 38.0f, 11.0f, { Bc.Red, Bc.Green, Bc.Blue, Live ? 0.32f : 0.16f });
                    DrawBox(Ctx, Bx, By, 102.0f, 28.0f, 7.0f, { Bc.Red, Bc.Green, Bc.Blue, Live ? 0.95f : 0.38f });
                }
            }
            if (!Live || !State.Arcade.BallLaunched)
                DrawText(Ctx, 960.0f, 624.0f, "Tap or press Space to launch", 17.0f, { 1, 1, 1, Live ? 0.55f : 0.14f }, FontWeight::Light, TextAlign::Center);
            const float BallX = Live ? State.Arcade.BallX : 960.0f;
            const float BallY = Live ? State.Arcade.BallY : 846.0f;
            const float PadX  = Live ? State.Arcade.PaddleX : 960.0f;
            DrawCircle(Ctx, BallX, BallY, 10.0f, { 1, 1, 1, Live ? 0.96f : 0.32f });
            DrawBox(Ctx, PadX - 84.0f, 902.0f, 168.0f, 32.0f, 16.0f, { 0.26f, 0.68f, 1.0f, Live ? 0.30f : 0.16f });
            DrawBox(Ctx, PadX - 76.0f, 908.0f, 152.0f, 20.0f, 10.0f, { 0.26f, 0.68f, 1.0f, Live ? 0.95f : 0.36f });
            if (Live) Ctx.AddHit(360.0f, 170.0f, 1200.0f, 790.0f, 3806u);
        }
        else if (State.ForegroundApp == AppId::LaneRush)
        {
            DrawBox(Ctx, 570.0f, 150.0f, 780.0f, 840.0f, 0.0f, { 0.07f, 0.08f, 0.11f, Live ? 0.92f : 0.36f });
            DrawLine(Ctx, 570.0f, 150.0f, 570.0f, 990.0f, 8.0f, { 0.96f, 0.18f, 0.54f, Live ? 0.90f : 0.36f });
            DrawLine(Ctx, 1350.0f, 150.0f, 1350.0f, 990.0f, 8.0f, { 0.16f, 0.84f, 0.98f, Live ? 0.90f : 0.36f });
            DrawLine(Ctx, 830.0f, 160.0f, 830.0f, 980.0f, 4.0f, { 1, 1, 1, Live ? 0.26f : 0.10f });
            DrawLine(Ctx, 1090.0f, 160.0f, 1090.0f, 980.0f, 4.0f, { 1, 1, 1, Live ? 0.26f : 0.10f });
            if (Live)
            {
                for (uint32_t T = 0u; T < 3u; ++T)
                {
                    const float Tx = 648.0f + static_cast<float>(State.Arcade.TrafficLane[T] % 3u) * 260.0f;
                    const float Ty = State.Arcade.TrafficY[T];
                    if (Ty > 100.0f && Ty < 990.0f)
                        DrawBox(Ctx, Tx, Ty, 104.0f, 156.0f, 26.0f, { 0.96f, 0.34f, 0.26f, 0.92f });
                }
            }
            const float PlayerX = 648.0f + static_cast<float>(std::clamp(Live ? State.Arcade.PlayerLane : 1, 0, 2)) * 260.0f;
            DrawBox(Ctx, PlayerX, 700.0f, 104.0f, 156.0f, 26.0f, { 0.20f, 0.62f, 0.98f, Live ? 0.98f : 0.36f });
            char DistStr[24];
            std::snprintf(DistStr, sizeof(DistStr), "%d m", Live ? static_cast<int>(State.Arcade.DistanceM) : 0);
            DrawText(Ctx, 42.0f, 208.0f, DistStr, 34.0f, { 1, 1, 1, Live ? 0.94f : 0.38f }, FontWeight::Bold);
            DrawCircle(Ctx, 48.0f, 880.0f, 34.0f, { 1, 1, 1, Live ? 0.20f : 0.05f });
            DrawCircle(Ctx, 1872.0f, 880.0f, 34.0f, { 1, 1, 1, Live ? 0.20f : 0.05f });
            if (Live)
            {
                DrawGlyph(Ctx, "chevLeft", 48.0f, 880.0f, 20.0f, { 1, 1, 1, 0.90f });
                DrawGlyph(Ctx, "chevRight", 1872.0f, 880.0f, 20.0f, { 1, 1, 1, 0.90f });
                Ctx.AddHit(12.0f, 840.0f, 80.0f, 80.0f, 3807u, -1);
                Ctx.AddHit(1828.0f, 840.0f, 80.0f, 80.0f, 3807u, 1);
            }
        }
    }

    if (!Live || State.Arcade.Paused || State.Arcade.GameOver)
    {
        // Centered start / pause modal card matching exact gamecenter.css + host.js
        const float ModalY = (State.ForegroundApp == AppId::NeonDrift) ? 372.0f : 385.0f;
        const float ModalH = (State.ForegroundApp == AppId::NeonDrift) ? 390.0f : 364.0f;
        const float PlayY  = (State.ForegroundApp == AppId::NeonDrift) ? 668.0f : 654.0f;
        const RgbaColor ModalFill = (State.ForegroundApp == AppId::Tiles2048)
            ? RgbaColor { 0.16f, 0.15f, 0.14f, 0.48f }
            : (State.ForegroundApp == AppId::Breaker)
                ? RgbaColor { 0.10f, 0.105f, 0.118f, 0.72f }
                : (State.ForegroundApp == AppId::NeonDrift)
                    ? RgbaColor { 0.10f, 0.105f, 0.120f, 0.70f }
                    : RgbaColor { 0.12f, 0.125f, 0.14f, 0.88f };
        const RgbaColor ModalEdge = (State.ForegroundApp == AppId::Tiles2048 || State.ForegroundApp == AppId::Breaker || State.ForegroundApp == AppId::NeonDrift)
            ? RgbaColor { 1.0f, 1.0f, 1.0f, 0.10f }
            : Ctx.Palette.Line2;
        DrawBox(Ctx, 640.0f, ModalY, 640.0f, ModalH, 32.0f, ModalFill, ModalEdge, (State.ForegroundApp == AppId::Tiles2048) ? 1.0f : 1.5f);
        const char* ModalTitle = State.Arcade.GameOver ? "Game Over" : (State.Arcade.Paused ? "Paused" : Meta.Name);
        DrawText(Ctx, 960.0f, ModalY + 62.0f, ModalTitle, (State.ForegroundApp == AppId::NeonDrift) ? 42.0f : 40.0f, { 1, 1, 1, 1 }, FontWeight::Bold, TextAlign::Center, (State.ForegroundApp == AppId::NeonDrift) ? 0.0f : -0.02f);
        const char* Desc1 = (State.ForegroundApp == AppId::Tiles2048) ? "Slide the tiles. Equal numbers merge. Reach the 2048 tile — then"
                          : (State.ForegroundApp == AppId::Breaker)   ? "Clear every brick. Silver bricks take two hits. Catch falling power-"
                          : (State.ForegroundApp == AppId::LaneRush)  ? "Endless highway at rush hour. Switch lanes to dodge traffic, grab the"
                                                                      : "Three laps against the clock. The car accelerates on its own — steer,";
        const char* Desc2 = (State.ForegroundApp == AppId::Tiles2048) ? "keep going for a high score."
                          : (State.ForegroundApp == AppId::Breaker)   ? "ups: W = wide paddle, M = multiball, S = slow ball."
                          : (State.ForegroundApp == AppId::LaneRush)  ? "boost cells and survive as long as you can — it gets faster."
                                                                      : "brake and hold the handbrake to drift through corners. Beat your";
        const float DescBase = (State.ForegroundApp == AppId::NeonDrift) ? 114.0f : 116.0f;
        DrawText(Ctx, 960.0f, ModalY + DescBase, Desc1, 18.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
        DrawText(Ctx, 960.0f, ModalY + DescBase + 27.0f, Desc2, 18.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
        if (State.ForegroundApp == AppId::NeonDrift)
        {
            DrawText(Ctx, 960.0f, ModalY + DescBase + 54.0f, "ghost.", 18.0f, Ctx.Palette.Text2, FontWeight::Light, TextAlign::Center);
        }
        if (State.ForegroundApp == AppId::Tiles2048)
        {
            DrawBox(Ctx, 774.0f, ModalY + 172.0f, 118.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 833.0f, ModalY + 185.0f, "Arrows / WASD", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 902.0f, ModalY + 185.0f, "Slide", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, 968.0f, ModalY + 172.0f, 64.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 1000.0f, ModalY + 185.0f, "Swipe", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 1042.0f, ModalY + 185.0f, "Slide", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, 774.0f, ModalY + 206.0f, 28.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 788.0f, ModalY + 219.0f, "U", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 812.0f, ModalY + 219.0f, "Undo (once)", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
        }
        else if (State.ForegroundApp == AppId::Breaker)
        {
            DrawBox(Ctx, 742.0f, ModalY + 168.0f, 104.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 794.0f, ModalY + 181.0f, "← → / drag", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 856.0f, ModalY + 181.0f, "Move paddle", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, 972.0f, ModalY + 168.0f, 108.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 1026.0f, ModalY + 181.0f, "Space / tap", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 1090.0f, ModalY + 181.0f, "Launch", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, 742.0f, ModalY + 200.0f, 28.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 756.0f, ModalY + 213.0f, "P", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 780.0f, ModalY + 213.0f, "Pause", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
        }
        else if (State.ForegroundApp == AppId::NeonDrift)
        {
            DrawBox(Ctx, 750.0f, ModalY + 204.0f, 52.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 776.0f, ModalY + 217.0f, "← →", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 812.0f, ModalY + 217.0f, "Steer", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, 962.0f, ModalY + 204.0f, 56.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 990.0f, ModalY + 217.0f, "↓ / S", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 1028.0f, ModalY + 217.0f, "Brake", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, 750.0f, ModalY + 238.0f, 64.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 782.0f, ModalY + 251.0f, "Space", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 824.0f, ModalY + 251.0f, "Handbrake / drift", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
            DrawBox(Ctx, 962.0f, ModalY + 238.0f, 28.0f, 26.0f, 8.0f, { 1, 1, 1, 0.14f });
            DrawText(Ctx, 976.0f, ModalY + 251.0f, "P", 12.0f, { 1, 1, 1, 0.88f }, FontWeight::Medium, TextAlign::Center);
            DrawText(Ctx, 1000.0f, ModalY + 251.0f, "Pause", 13.0f, Ctx.Palette.Text2, FontWeight::Light);
        }
        else
        {
            DrawBox(Ctx, 780.0f, ModalY + 178.0f, 118.0f, 28.0f, 8.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
            DrawText(Ctx, 839.0f, ModalY + 192.0f, "Arrows / WASD", 12.0f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Center);
            DrawBox(Ctx, 922.0f, ModalY + 178.0f, 108.0f, 28.0f, 8.0f, Ctx.Palette.Inset, Ctx.Palette.Edge, 1.0f);
            DrawText(Ctx, 976.0f, ModalY + 192.0f, "Space / tap", 12.0f, Ctx.Palette.Text2, FontWeight::Medium, TextAlign::Center);
        }
        DrawButton(Ctx, 836.0f, PlayY, 128.0f, 58.0f, State.Arcade.Paused ? "Resume" : "Play", ButtonVariant::Filled, "play", false, 3801u);
        DrawButton(Ctx, 976.0f, PlayY, 108.0f, 58.0f, "Back", ButtonVariant::Tonal, {}, false, 1005u);
    }
}

} // namespace Frontier::Components::Instrumentation::FrontierOs

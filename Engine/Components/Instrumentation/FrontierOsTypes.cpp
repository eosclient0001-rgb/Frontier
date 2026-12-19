/*============================================================================================================================================
                                                        FRONTIEROSTYPES.CPP
============================================================================================================================================*/
// 🧩 1:1 C++20 theme tokens & app catalog for Frontier OS v3.7.2 ("Graphite")

#include "Engine/Components/Instrumentation/FrontierOsTypes.h"

namespace Frontier::Components::Instrumentation::FrontierOs
{
namespace
{

constexpr RgbaColor HexRgb(uint32_t Rgb, float Alpha = 1.0f) noexcept
{
    return {
        static_cast<float>((Rgb >> 16u) & 0xFFu) / 255.0f,
        static_cast<float>((Rgb >> 8u) & 0xFFu) / 255.0f,
        static_cast<float>(Rgb & 0xFFu) / 255.0f,
        Alpha,
    };
}

constexpr RgbaColor RgbA(uint8_t R, uint8_t G, uint8_t B, float A) noexcept
{
    return { static_cast<float>(R) / 255.0f, static_cast<float>(G) / 255.0f, static_cast<float>(B) / 255.0f, A };
}

constexpr AppCatalogMeta kAppCatalog[] = {
    { AppId::Store,        "store",        "Marketplace",  "Tools",         true,  0u,  false },
    { AppId::Configurator, "configurator", "Tune",         "Vehicle",       true,  1u,  false },
    { AppId::Paint,        "paint",        "Paint",        "Vehicle",       true,  2u,  false },
    { AppId::Radio,        "radio",        "Team Radio",   "Communication", true,  3u,  true  },
    { AppId::Settings,     "settings",     "Settings",     "Tools",         true,  4u,  false },
    { AppId::Gallery,      "gallery",      "Gallery",      "Tools",         true,  5u,  false },
    { AppId::Cockpit,      "cockpit",      "Cockpit",      "Vehicle",       true,  6u,  false },
    { AppId::Messaging,    "messaging",    "Messages",     "Communication", true,  7u,  false },
    { AppId::Exchange,     "exchange",     "Exchange",     "Tools",         true,  8u,  false },
    { AppId::Energy,       "energy",       "Energy",       "Vehicle",       true,  9u,  false },
    { AppId::Online,       "online",       "Connect",      "Communication", true,  10u, false },
    { AppId::Finance,      "finance",      "Wallet",       "Tools",         true,  11u, false },
    { AppId::Lighting,     "lighting",     "Lighting",     "Vehicle",       true,  12u, false },
    { AppId::Telemetry,    "telemetry",    "Telemetry",    "Vehicle",       false, 13u, true  },
    { AppId::Newsstand,    "newsstand",    "Magazines",    "Entertainment", false, 14u, false },
    { AppId::NeonDrift,    "neondrift",    "Neon Drift",   "Games",         false, 15u, false },
    { AppId::LaneRush,     "lanerush",     "Lane Rush",    "Games",         false, 16u, false },
    { AppId::Breaker,      "breaker",      "Brick Breaker","Games",         false, 17u, false },
    { AppId::Tiles2048,    "tiles2048",    "2048 Tiles",   "Games",         false, 18u, false },
};

} // namespace

ThemePalette ResolveThemePalette(ThemeId Theme, AccentId Accent, bool HighContrast) noexcept
{
    ThemePalette P {};

    switch (Accent)
    {
        case AccentId::Teal:     P.Accent = HexRgb(0x1fbfb8u); P.Accent2 = HexRgb(0x8de8e2u); break;
        case AccentId::Mint:     P.Accent = HexRgb(0x34c77bu); P.Accent2 = HexRgb(0x9fe8c0u); break;
        case AccentId::Lavender: P.Accent = HexRgb(0x8f7cffu); P.Accent2 = HexRgb(0xc6bcffu); break;
        case AccentId::Rose:     P.Accent = HexRgb(0xff5c8au); P.Accent2 = HexRgb(0xffb3c8u); break;
        case AccentId::Crimson:  P.Accent = HexRgb(0xff4b55u); P.Accent2 = HexRgb(0xffaab0u); break;
        case AccentId::Silver:   P.Accent = HexRgb(0xc7ccd6u); P.Accent2 = HexRgb(0xffffffu); break;
        case AccentId::OneBlue:
        default:                 P.Accent = HexRgb(0x3e91ffu); P.Accent2 = HexRgb(0x8cbcffu); break;
    }

    if (Theme == ThemeId::Day)
    {
        P.IsLight  = true;
        P.Bg       = HexRgb(0xeeeef1u);
        P.BgTop    = HexRgb(0xeeeef1u);
        P.BgBottom = HexRgb(0xe2e2e6u);
        P.AppBg    = HexRgb(0xececefu);
        P.Surface  = RgbA(255u, 255u, 255u, 0.62f);
        P.Surface2 = RgbA(0u, 0u, 0u, 0.05f);
        P.Surface3 = RgbA(0u, 0u, 0u, 0.08f);
        P.Edge     = RgbA(0u, 0u, 0u, HighContrast ? 0.20f : 0.05f);
        P.Inset    = RgbA(0u, 0u, 0u, 0.07f);
        P.Raised   = HexRgb(0xffffffu);
        P.Solid    = HexRgb(0xfafafbu);
        P.Solid2   = HexRgb(0xf0f0f3u);
        P.Line     = RgbA(0u, 0u, 0u, HighContrast ? 0.25f : 0.07f);
        P.Line2    = RgbA(0u, 0u, 0u, 0.13f);
        P.Text     = HexRgb(0x121214u);
        P.Text2    = HighContrast ? HexRgb(0x222222u) : RgbA(18u, 18u, 22u, 0.62f);
        P.Text3    = HighContrast ? HexRgb(0x444444u) : RgbA(18u, 18u, 22u, 0.40f);
        P.Cta      = HexRgb(0x121214u);
        P.OnCta    = HexRgb(0xffffffu);
        P.Glass    = HexRgb(0xffffffu);
        P.Glass2   = HexRgb(0xf6f6f8u);
        P.Scrim    = RgbA(10u, 12u, 16u, 0.30f);
        P.Tick     = RgbA(0u, 0u, 0u, 0.35f);
        P.Tick2    = RgbA(0u, 0u, 0u, 0.14f);
        P.SlTrack  = HexRgb(0xe1e1e5u);
        P.SlFill   = HexRgb(0xc3c3c9u);
        P.SlThumb  = HexRgb(0xffffffu);
        P.SlBox    = HexRgb(0xffffffu);
        P.SlUnit   = HexRgb(0xe6e6eau);
        P.SlEdge   = RgbA(0u, 0u, 0u, 0.08f);
    }
    else if (Theme == ThemeId::Black)
    {
        P.IsLight  = false;
        P.Bg       = HexRgb(0x000000u);
        P.BgTop    = HexRgb(0x000000u);
        P.BgBottom = HexRgb(0x000000u);
        P.AppBg    = HexRgb(0x000000u);
        P.Surface  = RgbA(255u, 255u, 255u, 0.06f);
        P.Surface2 = RgbA(255u, 255u, 255u, 0.09f);
        P.Surface3 = RgbA(255u, 255u, 255u, 0.13f);
        P.Edge     = RgbA(255u, 255u, 255u, HighContrast ? 0.18f : 0.065f);
        P.Inset    = RgbA(0u, 0u, 0u, 0.34f);
        P.Raised   = HexRgb(0x34363bu);
        P.Solid    = HexRgb(0x161618u);
        P.Solid2   = HexRgb(0x202023u);
        P.Line     = RgbA(255u, 255u, 255u, HighContrast ? 0.22f : 0.07f);
        P.Line2    = RgbA(255u, 255u, 255u, 0.12f);
        P.Text     = HexRgb(0xf3f3f5u);
        P.Text2    = HighContrast ? HexRgb(0xd8dce4u) : RgbA(238u, 238u, 244u, 0.62f);
        P.Text3    = HighContrast ? HexRgb(0xaab0bau) : RgbA(238u, 238u, 244u, 0.38f);
        P.Cta      = HexRgb(0xf3f3f5u);
        P.OnCta    = HexRgb(0x111214u);
        P.Glass    = HexRgb(0x0e0e0fu);
        P.Glass2   = HexRgb(0x161618u);
        P.Scrim    = RgbA(0u, 0u, 0u, 0.55f);
        P.Tick     = RgbA(255u, 255u, 255u, 0.28f);
        P.Tick2    = RgbA(255u, 255u, 255u, 0.12f);
        P.SlTrack  = HexRgb(0x19191au);
        P.SlFill   = HexRgb(0x3c3c3fu);
        P.SlThumb  = HexRgb(0xececeeu);
        P.SlBox    = HexRgb(0x000000u);
        P.SlUnit   = HexRgb(0x141415u);
        P.SlEdge   = RgbA(255u, 255u, 255u, 0.06f);
    }
    else
    {
        // Graphite (default)
        P.IsLight  = false;
        P.Bg       = HexRgb(0x141517u);
        P.BgTop    = HexRgb(0x141517u);
        P.BgBottom = HexRgb(0x1b1c1fu);
        P.AppBg    = HexRgb(0x111214u);
        P.Surface  = RgbA(255u, 255u, 255u, 0.045f);
        P.Surface2 = RgbA(255u, 255u, 255u, 0.075f);
        P.Surface3 = RgbA(255u, 255u, 255u, 0.11f);
        P.Edge     = RgbA(255u, 255u, 255u, HighContrast ? 0.18f : 0.065f);
        P.Inset    = RgbA(0u, 0u, 0u, 0.34f);
        P.Raised   = HexRgb(0x34363bu);
        P.Solid    = HexRgb(0x1c1d21u);
        P.Solid2   = HexRgb(0x26272cu);
        P.Line     = RgbA(255u, 255u, 255u, HighContrast ? 0.22f : 0.07f);
        P.Line2    = RgbA(255u, 255u, 255u, 0.12f);
        P.Text     = HexRgb(0xf3f3f5u);
        P.Text2    = HighContrast ? HexRgb(0xd8dce4u) : RgbA(238u, 238u, 244u, 0.62f);
        P.Text3    = HighContrast ? HexRgb(0xaab0bau) : RgbA(238u, 238u, 244u, 0.38f);
        P.Cta      = HexRgb(0xf3f3f5u);
        P.OnCta    = HexRgb(0x111214u);
        P.Glass    = HexRgb(0x18191cu);
        P.Glass2   = HexRgb(0x1f2023u);
        P.Scrim    = RgbA(0u, 0u, 0u, 0.55f);
        P.Tick     = RgbA(255u, 255u, 255u, 0.28f);
        P.Tick2    = RgbA(255u, 255u, 255u, 0.12f);
        P.SlTrack  = HexRgb(0x222326u);
        P.SlFill   = HexRgb(0x46474cu);
        P.SlThumb  = HexRgb(0xececeeu);
        P.SlBox    = HexRgb(0x000000u);
        P.SlUnit   = HexRgb(0x1c1d20u);
        P.SlEdge   = RgbA(255u, 255u, 255u, 0.06f);
    }
    return P;
}

std::span<const AppCatalogMeta> QueryAppCatalog() noexcept
{
    return kAppCatalog;
}

const AppCatalogMeta& QueryAppMeta(AppId Id) noexcept
{
    const uint32_t Index = static_cast<uint32_t>(Id);
    if (Index < static_cast<uint32_t>(AppId::Count))
    {
        return kAppCatalog[Index];
    }
    return kAppCatalog[0u];
}

} // namespace Frontier::Components::Instrumentation::FrontierOs

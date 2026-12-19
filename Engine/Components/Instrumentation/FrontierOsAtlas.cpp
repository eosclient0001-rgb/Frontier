/*============================================================================================================================================
                                                       FRONTIEROSATLAS.CPP
============================================================================================================================================*/
// 🧩 Master 2048x3072 RGBA8 Texture Atlas + Dual-Weight Outfit SDF Font Loader for Frontier OS

#include "Engine/Components/Instrumentation/FrontierOsAtlas.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>

#define STB_IMAGE_STATIC
#define STB_IMAGE_IMPLEMENTATION
#include "ExternalPackages/stb/stb_image.h"

namespace Frontier::Components::Instrumentation::FrontierOs
{
namespace
{

constexpr std::array<const char*, 156u> kGlyphNames = {
    "cog", "bulb", "swapV", "swapH", "chevDown", "chevRight", "wallet", "arrowUpRight",
    "arrowDownLeft", "coins", "fingerprint", "book", "sparkle", "bag", "power", "navRecents",
    "navHome", "navBack", "back", "forward", "home", "recents", "apps", "close",
    "plus", "minus", "check", "search", "wifi", "bluetooth", "signal", "battery",
    "bell", "bellOff", "settings", "sliders", "heart", "heartFill", "comment", "share",
    "bookmark", "play", "pause", "mic", "micOff", "volume", "volumeOff", "pin",
    "navArrow", "star", "starFill", "download", "trash", "info", "lock", "car",
    "gauge", "route", "compass", "layers", "target", "user", "users", "trophy",
    "flag", "clock", "refresh", "undo", "redo", "shuffle", "save", "folder",
    "grid", "list", "moon", "sun", "leaf", "location", "camera", "palette",
    "brush", "wave", "radio", "engine", "gear", "tire", "spring", "drivetrain",
    "wing", "bolt", "chip", "text", "eye", "accessibility", "globe", "code",
    "storage", "phone", "fuel", "food", "parking", "wrench", "arena", "home2",
    "turnLeft", "turnRight", "straight", "slightLeft", "slightRight", "uturn", "arrive", "zoomIn",
    "zoomOut", "more", "edit", "send", "fire", "controller", "timer", "calc",
    "note", "chart", "feed", "store", "image", "hash", "wallpaper", "menu",
    "filter", "sort", "expand", "collapse", "warning", "plug", "unlock", "batteryBolt",
    "connection", "connectionOff", "cloud", "cloudCheck", "cloudOff", "logout", "fullscreen", "fullscreenExit",
    "turntable", "ear", "headsetOff", "speaker", "dice", "copy", "backspace", "update",
    "shield", "person", "headset", "antenna",
};

[[nodiscard]] constexpr AtlasUvRect MakeUvRect(uint32_t X, uint32_t Y, uint32_t W, uint32_t H) noexcept
{
    constexpr float InvW = 1.0f / static_cast<float>(FrontierOsAtlas::AtlasWidthPx);
    constexpr float InvH = 1.0f / static_cast<float>(FrontierOsAtlas::AtlasHeightPx);
    return {
        static_cast<float>(X) * InvW,
        static_cast<float>(Y) * InvH,
        static_cast<float>(X + W) * InvW,
        static_cast<float>(Y + H) * InvH,
    };
}

} // namespace

std::filesystem::path FrontierOsAtlas::LocateFrontierContentRoot(const std::filesystem::path& RepositoryRoot)
{
    std::vector<std::filesystem::path> Candidates {};
    if (!RepositoryRoot.empty())
    {
        Candidates.push_back(RepositoryRoot / "EngineContent/FrontierOS");
    }
    Candidates.push_back(std::filesystem::path("EngineContent/FrontierOS"));
    Candidates.push_back(std::filesystem::path("../EngineContent/FrontierOS"));
    Candidates.push_back(std::filesystem::path("../../EngineContent/FrontierOS"));
    Candidates.push_back(std::filesystem::path("/home/user/Frontier/EngineContent/FrontierOS"));

    for (const auto& Cand : Candidates)
    {
        std::error_code Ec {};
        if (std::filesystem::exists(Cand / "baked/app_icons_atlas.png", Ec))
        {
            return Cand;
        }
    }
    return {};
}

void FrontierOsAtlas::BlitPngDirect(const std::filesystem::path& Path, uint32_t DstX, uint32_t DstY, uint32_t MaxW, uint32_t MaxH) noexcept
{
    int W = 0, H = 0, Comp = 0;
    stbi_uc* Pixels = stbi_load(Path.string().c_str(), &W, &H, &Comp, 4);
    if (Pixels == nullptr || W <= 0 || H <= 0)
    {
        if (Pixels != nullptr) stbi_image_free(Pixels);
        return;
    }
    const uint32_t CopyW = std::min<uint32_t>(static_cast<uint32_t>(W), std::min(MaxW, AtlasWidthPx - DstX));
    const uint32_t CopyH = std::min<uint32_t>(static_cast<uint32_t>(H), std::min(MaxH, AtlasHeightPx - DstY));
    for (uint32_t Y = 0u; Y < CopyH; ++Y)
    {
        const std::size_t SrcOff = static_cast<std::size_t>(Y) * static_cast<uint32_t>(W) * 4u;
        const std::size_t DstOff = (static_cast<std::size_t>(DstY + Y) * AtlasWidthPx + DstX) * 4u;
        std::memcpy(AtlasRgba8_.data() + DstOff, Pixels + SrcOff, static_cast<std::size_t>(CopyW) * 4u);
    }
    stbi_image_free(Pixels);
}

void FrontierOsAtlas::BlitPngScaled(const std::filesystem::path& Path, uint32_t DstX, uint32_t DstY, uint32_t DstW, uint32_t DstH) noexcept
{
    int W = 0, H = 0, Comp = 0;
    stbi_uc* Pixels = stbi_load(Path.string().c_str(), &W, &H, &Comp, 4);
    if (Pixels == nullptr || W <= 0 || H <= 0)
    {
        if (Pixels != nullptr) stbi_image_free(Pixels);
        return;
    }
    const uint32_t SafeW = std::min(DstW, AtlasWidthPx - DstX);
    const uint32_t SafeH = std::min(DstH, AtlasHeightPx - DstY);
    for (uint32_t Y = 0u; Y < SafeH; ++Y)
    {
        const float Fy = (static_cast<float>(Y) + 0.5f) / static_cast<float>(SafeH) * static_cast<float>(H) - 0.5f;
        const float Cy = std::clamp(Fy, 0.0f, static_cast<float>(H - 1));
        const uint32_t Y0 = static_cast<uint32_t>(Cy);
        const uint32_t Y1 = std::min<uint32_t>(static_cast<uint32_t>(H - 1), Y0 + 1u);
        const float Ty = Cy - static_cast<float>(Y0);

        for (uint32_t X = 0u; X < SafeW; ++X)
        {
            const float Fx = (static_cast<float>(X) + 0.5f) / static_cast<float>(SafeW) * static_cast<float>(W) - 0.5f;
            const float Cx = std::clamp(Fx, 0.0f, static_cast<float>(W - 1));
            const uint32_t X0 = static_cast<uint32_t>(Cx);
            const uint32_t X1 = std::min<uint32_t>(static_cast<uint32_t>(W - 1), X0 + 1u);
            const float Tx = Cx - static_cast<float>(X0);

            const std::size_t I00 = (static_cast<std::size_t>(Y0) * static_cast<uint32_t>(W) + X0) * 4u;
            const std::size_t I10 = (static_cast<std::size_t>(Y0) * static_cast<uint32_t>(W) + X1) * 4u;
            const std::size_t I01 = (static_cast<std::size_t>(Y1) * static_cast<uint32_t>(W) + X0) * 4u;
            const std::size_t I11 = (static_cast<std::size_t>(Y1) * static_cast<uint32_t>(W) + X1) * 4u;
            const std::size_t Out = (static_cast<std::size_t>(DstY + Y) * AtlasWidthPx + (DstX + X)) * 4u;

            for (uint32_t C = 0u; C < 4u; ++C)
            {
                const float Top = static_cast<float>(Pixels[I00 + C]) * (1.0f - Tx) + static_cast<float>(Pixels[I10 + C]) * Tx;
                const float Bot = static_cast<float>(Pixels[I01 + C]) * (1.0f - Tx) + static_cast<float>(Pixels[I11 + C]) * Tx;
                const float Val = Top * (1.0f - Ty) + Bot * Ty;
                AtlasRgba8_[Out + C] = static_cast<uint8_t>(std::clamp(std::lround(Val), 0l, 255l));
            }
        }
    }
    stbi_image_free(Pixels);
}

void FrontierOsAtlas::BlitPngCropScaled(
    const std::filesystem::path& Path,
    float                        SrcU0,
    float                        SrcV0,
    float                        SrcU1,
    float                        SrcV1,
    uint32_t                     DstX,
    uint32_t                     DstY,
    uint32_t                     DstW,
    uint32_t                     DstH) noexcept
{
    int W = 0, H = 0, Comp = 0;
    stbi_uc* Pixels = stbi_load(Path.string().c_str(), &W, &H, &Comp, 4);
    if (Pixels == nullptr || W <= 0 || H <= 0)
    {
        if (Pixels != nullptr) stbi_image_free(Pixels);
        return;
    }
    const uint32_t SafeW = std::min(DstW, AtlasWidthPx - DstX);
    const uint32_t SafeH = std::min(DstH, AtlasHeightPx - DstY);
    const float Sx0 = SrcU0 * static_cast<float>(W);
    const float Sx1 = SrcU1 * static_cast<float>(W);
    const float Sy0 = SrcV0 * static_cast<float>(H);
    const float Sy1 = SrcV1 * static_cast<float>(H);
    for (uint32_t Y = 0u; Y < SafeH; ++Y)
    {
        const float Fy = Sy0 + (static_cast<float>(Y) + 0.5f) / static_cast<float>(SafeH) * (Sy1 - Sy0) - 0.5f;
        const float Cy = std::clamp(Fy, 0.0f, static_cast<float>(H - 1));
        const uint32_t Y0 = static_cast<uint32_t>(Cy);
        const uint32_t Y1 = std::min<uint32_t>(static_cast<uint32_t>(H - 1), Y0 + 1u);
        const float Ty = Cy - static_cast<float>(Y0);
        for (uint32_t X = 0u; X < SafeW; ++X)
        {
            const float Fx = Sx0 + (static_cast<float>(X) + 0.5f) / static_cast<float>(SafeW) * (Sx1 - Sx0) - 0.5f;
            const float Cx = std::clamp(Fx, 0.0f, static_cast<float>(W - 1));
            const uint32_t X0 = static_cast<uint32_t>(Cx);
            const uint32_t X1 = std::min<uint32_t>(static_cast<uint32_t>(W - 1), X0 + 1u);
            const float Tx = Cx - static_cast<float>(X0);
            const std::size_t I00 = (static_cast<std::size_t>(Y0) * static_cast<uint32_t>(W) + X0) * 4u;
            const std::size_t I10 = (static_cast<std::size_t>(Y0) * static_cast<uint32_t>(W) + X1) * 4u;
            const std::size_t I01 = (static_cast<std::size_t>(Y1) * static_cast<uint32_t>(W) + X0) * 4u;
            const std::size_t I11 = (static_cast<std::size_t>(Y1) * static_cast<uint32_t>(W) + X1) * 4u;
            const std::size_t Out = (static_cast<std::size_t>(DstY + Y) * AtlasWidthPx + (DstX + X)) * 4u;
            for (uint32_t C = 0u; C < 4u; ++C)
            {
                const float Top = static_cast<float>(Pixels[I00 + C]) * (1.0f - Tx) + static_cast<float>(Pixels[I10 + C]) * Tx;
                const float Bot = static_cast<float>(Pixels[I01 + C]) * (1.0f - Tx) + static_cast<float>(Pixels[I11 + C]) * Tx;
                const float Val = Top * (1.0f - Ty) + Bot * Ty;
                AtlasRgba8_[Out + C] = static_cast<uint8_t>(std::clamp(std::lround(Val), 0l, 255l));
            }
        }
    }
    stbi_image_free(Pixels);
}

bool FrontierOsAtlas::Initialize(const std::filesystem::path& RepositoryRoot)
{
    if (Loaded_)
    {
        return true;
    }
    const std::filesystem::path Root = LocateFrontierContentRoot(RepositoryRoot);
    if (Root.empty())
    {
        return false;
    }

    AtlasRgba8_.assign(static_cast<std::size_t>(AtlasWidthPx) * AtlasHeightPx * 4u, 0u);

    // 1. Baked SVG atlases: app icons (0,0 1024x1024), glyphs (1024,0 1024x1024), coins (0,1024 512x128)
    BlitPngDirect(Root / "baked/app_icons_atlas.png", 0u,    0u,    1024u, 1024u);
    BlitPngDirect(Root / "baked/glyphs_atlas.png",    1024u, 0u,    1024u, 1024u);
    BlitPngDirect(Root / "baked/coins_atlas.png",     0u,    1024u, 512u,  128u);

    // 2. Feature PNG icons (energy, exchange, store) -> (512, 1024) 128x128 each
    BlitPngScaled(Root / "icons/energy.png",   512u, 1024u, 128u, 128u);
    BlitPngScaled(Root / "icons/exchange.png", 640u, 1024u, 128u, 128u);
    BlitPngScaled(Root / "icons/store.png",    768u, 1024u, 128u, 128u);

    // 3. Store game banners (4 x 256x128) + crisp 1024x420 hero in dedicated (0, 3072) slot
    static constexpr const char* kGameFiles[4] = { "neondrift.jpg", "lanerush.jpg", "breaker.jpg", "tiles2048.jpg" };
    for (uint32_t I = 0u; I < 4u; ++I)
    {
        BlitPngScaled(Root / "store" / kGameFiles[I], I * 256u, 1152u, 256u, 128u);
    }
    BlitPngCropScaled(Root / "store/neondrift.jpg", 0.340f, 0.307f, 1.000f, 0.693f, 0u, 3072u, 1024u, 338u);

    // 3b. Blurred + darkened left hero backdrop (0..34% X, 30.7%..69.3% Y) -> (1024, 3072) 256x164
    {
        constexpr uint32_t Bw = 256u, Bh = 164u;
        BlitPngCropScaled(Root / "store/neondrift.jpg", 0.000f, 0.307f, 0.340f, 0.693f, 1024u, 3072u, Bw, Bh);
        std::vector<float> BufA(static_cast<std::size_t>(Bw) * Bh * 3u, 0.0f);
        std::vector<float> BufB(static_cast<std::size_t>(Bw) * Bh * 3u, 0.0f);
        for (uint32_t Y = 0u; Y < Bh; ++Y)
        {
            for (uint32_t X = 0u; X < Bw; ++X)
            {
                const std::size_t SOff = (static_cast<std::size_t>(3072u + Y) * AtlasWidthPx + (1024u + X)) * 4u;
                const std::size_t DOff = (static_cast<std::size_t>(Y) * Bw + X) * 3u;
                BufA[DOff + 0u] = static_cast<float>(AtlasRgba8_[SOff + 0u]);
                BufA[DOff + 1u] = static_cast<float>(AtlasRgba8_[SOff + 1u]);
                BufA[DOff + 2u] = static_cast<float>(AtlasRgba8_[SOff + 2u]);
            }
        }
        auto BoxBlurPass = [&](const std::vector<float>& In, std::vector<float>& Out, int R)
        {
            std::vector<float> Tmp(In.size(), 0.0f);
            for (uint32_t Y = 0u; Y < Bh; ++Y)
            {
                for (uint32_t X = 0u; X < Bw; ++X)
                {
                    float S0 = 0.0f, S1 = 0.0f, S2 = 0.0f, Cnt = 0.0f;
                    for (int Dx = -R; Dx <= R; ++Dx)
                    {
                        const int Xx = std::clamp(static_cast<int>(X) + Dx, 0, static_cast<int>(Bw) - 1);
                        const std::size_t Off = (static_cast<std::size_t>(Y) * Bw + static_cast<uint32_t>(Xx)) * 3u;
                        S0 += In[Off]; S1 += In[Off + 1u]; S2 += In[Off + 2u]; Cnt += 1.0f;
                    }
                    const std::size_t DOff = (static_cast<std::size_t>(Y) * Bw + X) * 3u;
                    Tmp[DOff] = S0 / Cnt; Tmp[DOff + 1u] = S1 / Cnt; Tmp[DOff + 2u] = S2 / Cnt;
                }
            }
            for (uint32_t Y = 0u; Y < Bh; ++Y)
            {
                for (uint32_t X = 0u; X < Bw; ++X)
                {
                    float S0 = 0.0f, S1 = 0.0f, S2 = 0.0f, Cnt = 0.0f;
                    for (int Dy = -R; Dy <= R; ++Dy)
                    {
                        const int Yy = std::clamp(static_cast<int>(Y) + Dy, 0, static_cast<int>(Bh) - 1);
                        const std::size_t Off = (static_cast<std::size_t>(Yy) * Bw + X) * 3u;
                        S0 += Tmp[Off]; S1 += Tmp[Off + 1u]; S2 += Tmp[Off + 2u]; Cnt += 1.0f;
                    }
                    const std::size_t DOff = (static_cast<std::size_t>(Y) * Bw + X) * 3u;
                    Out[DOff] = S0 / Cnt; Out[DOff + 1u] = S1 / Cnt; Out[DOff + 2u] = S2 / Cnt;
                }
            }
        };
        BoxBlurPass(BufA, BufB, 9);
        BoxBlurPass(BufB, BufA, 9);
        for (uint32_t Y = 0u; Y < Bh; ++Y)
        {
            for (uint32_t X = 0u; X < Bw; ++X)
            {
                const std::size_t SOff = (static_cast<std::size_t>(Y) * Bw + X) * 3u;
                const std::size_t DOff = (static_cast<std::size_t>(3072u + Y) * AtlasWidthPx + (1024u + X)) * 4u;
                AtlasRgba8_[DOff + 0u] = static_cast<uint8_t>(std::clamp(BufA[SOff + 0u] * 0.45f, 0.0f, 255.0f));
                AtlasRgba8_[DOff + 1u] = static_cast<uint8_t>(std::clamp(BufA[SOff + 1u] * 0.45f, 0.0f, 255.0f));
                AtlasRgba8_[DOff + 2u] = static_cast<uint8_t>(std::clamp(BufA[SOff + 2u] * 0.45f, 0.0f, 255.0f));
                AtlasRgba8_[DOff + 3u] = 255u;
            }
        }
    }

    // 3c. Crisp 288x324 Magazine covers from gallery/t01..t08.jpg (prefiltered 480x270) -> (I*288, 3584)
    static constexpr uint32_t kMagFiles[6] = { 2u, 8u, 1u, 4u, 5u, 6u };
    for (uint32_t I = 0u; I < 6u; ++I)
    {
        char Name[32];
        std::snprintf(Name, sizeof(Name), "t%02u.jpg", kMagFiles[I]);
        BlitPngCropScaled(Root / "gallery" / Name, 0.287f, 0.000f, 0.713f, 0.850f, I * 288u, 3584u, 288u, 324u);
    }

    // 3d. Procedural 3D beveled hexagonal carbon bezel (320x475) -> (1728, 3584)
    {
        constexpr uint32_t Hw = 320u, Hh = 475u;
        constexpr float HexR = 14.8f;
        constexpr float Sqrt3 = 1.7320508f;
        constexpr float StepX = HexR * Sqrt3;
        constexpr float StepY = HexR * 1.5f;
        for (uint32_t Y = 0u; Y < Hh; ++Y)
        {
            const float Fy = static_cast<float>(Y);
            const float BandCx = 164.0f - (Fy - 237.5f) * 0.34f;
            for (uint32_t X = 0u; X < Hw; ++X)
            {
                const float Fx = static_cast<float>(X);
                const float BandDist = std::fabs(Fx - BandCx);
                const float Spot = std::exp(-(BandDist * BandDist) / (2.0f * 36.0f * 36.0f));
                const int Row0 = static_cast<int>(std::floor(Fy / StepY));
                float BestD = 1e9f, BestDx = 0.0f, BestDy = 0.0f;
                for (int R = Row0 - 1; R <= Row0 + 1; ++R)
                {
                    const float Cy = static_cast<float>(R) * StepY;
                    const float XOff = ((R & 1) != 0) ? (0.5f * StepX) : 0.0f;
                    const int Col0 = static_cast<int>(std::floor((Fx - XOff) / StepX));
                    for (int C = Col0 - 1; C <= Col0 + 1; ++C)
                    {
                        const float Cx = static_cast<float>(C) * StepX + XOff;
                        const float Dx = Fx - Cx;
                        const float Dy = Fy - Cy;
                        // Pointy-top hex distance (max of 3 axis projections, inscribed radius = HexR * Sqrt3/2)
                        const float Ax = std::fabs(Dx);
                        const float Ay = std::fabs(Dy);
                        const float HexD = std::max(Ax, 0.5f * Ax + 0.8660254f * Ay);
                        if (HexD < BestD)
                        {
                            BestD = HexD;
                            BestDx = Dx;
                            BestDy = Dy;
                        }
                    }
                }
                const float InRad = HexR * 0.8660254f - 1.3f;
                const float Mask = std::clamp((InRad - BestD) * 0.9f + 0.5f, 0.0f, 1.0f);
                const float Bevel = 0.68f + 0.32f * std::clamp((-BestDx - BestDy) / (HexR * 1.1f), -1.0f, 1.0f);
                const float Spec = std::clamp(Spot * Mask * Bevel, 0.0f, 1.0f);
                const float Alpha = (Spot < 0.02f) ? 0.0f : std::clamp(Spot * Mask, 0.0f, 1.0f);
                const uint8_t V = static_cast<uint8_t>(std::clamp(Spec * 255.0f, 0.0f, 255.0f));
                const std::size_t Out = (static_cast<std::size_t>(3584u + Y) * AtlasWidthPx + (1728u + X)) * 4u;
                AtlasRgba8_[Out + 0u] = V;
                AtlasRgba8_[Out + 1u] = V;
                AtlasRgba8_[Out + 2u] = V;
                AtlasRgba8_[Out + 3u] = static_cast<uint8_t>(std::clamp(Alpha * 255.0f, 0.0f, 255.0f));
            }
        }
    }

    // 4. Live scenes thumbnails (8 x 256x128) -> (0..1024, 1280..1536)
    for (uint32_t I = 0u; I < 8u; ++I)
    {
        char Name[32];
        std::snprintf(Name, sizeof(Name), "s%u.jpg", I + 1u);
        BlitPngScaled(Root / "scenes" / Name, (I % 4u) * 256u, 1280u + (I / 4u) * 128u, 256u, 128u);
    }

    // 5. Full 1920x1080 vehicle wallpaper -> (0, 1568)
    BlitPngScaled(Root / "wallpaper/vehicle.jpg", 0u, 1568u, 1920u, 1080u);

    // 6. Cluster thumbnails (5 x 384x160) -> (0..1920, 2648..2808)
    for (uint32_t I = 0u; I < 5u; ++I)
    {
        char Name[32];
        std::snprintf(Name, sizeof(Name), "c%u.jpg", I);
        BlitPngScaled(Root / "clusters" / Name, I * 384u, 2648u, 384u, 160u);
    }

    // 7. Gallery thumbnails (8 x 240x135) -> (0..1920, 2808..2943)
    for (uint32_t I = 0u; I < 8u; ++I)
    {
        char Name[32];
        std::snprintf(Name, sizeof(Name), "t%02u.jpg", I + 1u);
        BlitPngScaled(Root / "gallery" / Name, I * 240u, 2808u, 240u, 135u);
    }

    Loaded_ = true;
    return true;
}

void FrontierOsAtlas::UpdateLiveViewportSlot(std::span<const uint8_t> Rgba8, uint32_t SrcW, uint32_t SrcH) noexcept
{
    if (!Loaded_ || Rgba8.empty() || SrcW == 0u || SrcH == 0u)
    {
        return;
    }
    if (SrcW == ViewportSlotWidth && SrcH == ViewportSlotHeight)
    {
        for (uint32_t Y = 0u; Y < ViewportSlotHeight; ++Y)
        {
            const std::size_t SrcOff = static_cast<std::size_t>(Y) * SrcW * 4u;
            const std::size_t DstOff = (static_cast<std::size_t>(ViewportSlotY + Y) * AtlasWidthPx + ViewportSlotX) * 4u;
            std::memcpy(AtlasRgba8_.data() + DstOff, Rgba8.data() + SrcOff, static_cast<std::size_t>(ViewportSlotWidth) * 4u);
        }
        return;
    }

    for (uint32_t Y = 0u; Y < ViewportSlotHeight; ++Y)
    {
        const uint32_t Sy = std::min(SrcH - 1u, (Y * SrcH) / ViewportSlotHeight);
        for (uint32_t X = 0u; X < ViewportSlotWidth; ++X)
        {
            const uint32_t Sx = std::min(SrcW - 1u, (X * SrcW) / ViewportSlotWidth);
            const std::size_t SrcOff = (static_cast<std::size_t>(Sy) * SrcW + Sx) * 4u;
            const std::size_t DstOff = (static_cast<std::size_t>(ViewportSlotY + Y) * AtlasWidthPx + (ViewportSlotX + X)) * 4u;
            std::memcpy(AtlasRgba8_.data() + DstOff, Rgba8.data() + SrcOff, 4u);
        }
    }
}

AtlasUvRect FrontierOsAtlas::QueryAppIconUv(AppId Id) const noexcept
{
    const uint32_t Idx = QueryAppMeta(Id).AtlasIndex;
    const uint32_t Col = Idx % 8u;
    const uint32_t Row = Idx / 8u;
    return MakeUvRect(Col * 128u, Row * 128u, 128u, 128u);
}

AtlasUvRect FrontierOsAtlas::QueryGlyphUv(std::string_view Name) const noexcept
{
    uint32_t FoundIdx = 53u; // "info"
    for (uint32_t I = 0u; I < kGlyphNames.size(); ++I)
    {
        if (Name == kGlyphNames[I])
        {
            FoundIdx = I;
            break;
        }
    }
    const uint32_t Col = FoundIdx % 16u;
    const uint32_t Row = FoundIdx / 16u;
    return MakeUvRect(1024u + Col * 64u, Row * 64u, 64u, 64u);
}

AtlasUvRect FrontierOsAtlas::QueryCoinUv(uint32_t CoinIdx) const noexcept
{
    const uint32_t Clamped = std::min(CoinIdx, 5u);
    return MakeUvRect(Clamped * 64u, 1024u, 64u, 64u);
}

AtlasUvRect FrontierOsAtlas::QueryWallpaperUv() const noexcept
{
    return MakeUvRect(0u, 1568u, 1920u, 1080u);
}

AtlasUvRect FrontierOsAtlas::QueryLiveViewportUv() const noexcept
{
    return MakeUvRect(ViewportSlotX, ViewportSlotY, ViewportSlotWidth, ViewportSlotHeight);
}

AtlasUvRect FrontierOsAtlas::QueryClusterThumbUv(uint32_t Idx) const noexcept
{
    const uint32_t Clamped = std::min(Idx, 4u);
    return MakeUvRect(Clamped * 384u, 2648u, 384u, 160u);
}

AtlasUvRect FrontierOsAtlas::QueryGalleryThumbUv(uint32_t Idx) const noexcept
{
    const uint32_t Clamped = std::min(Idx, 7u);
    return MakeUvRect(Clamped * 240u, 2808u, 240u, 135u);
}

AtlasUvRect FrontierOsAtlas::QueryStoreGameUv(uint32_t Idx) const noexcept
{
    const uint32_t Clamped = std::min(Idx, 3u);
    return MakeUvRect(Clamped * 256u, 1152u, 256u, 128u);
}

AtlasUvRect FrontierOsAtlas::QueryStoreHeroUv() const noexcept
{
    return MakeUvRect(0u, 3072u, 1024u, 338u);
}

AtlasUvRect FrontierOsAtlas::QueryStoreHeroLeftBlurUv() const noexcept
{
    return MakeUvRect(1024u, 3072u, 256u, 164u);
}

AtlasUvRect FrontierOsAtlas::QueryStoreMagCoverUv(uint32_t Idx) const noexcept
{
    const uint32_t Clamped = std::min(Idx, 5u);
    return MakeUvRect(Clamped * 288u, 3584u, 288u, 324u);
}

AtlasUvRect FrontierOsAtlas::QueryCockpitHexBezelUv() const noexcept
{
    return MakeUvRect(1728u, 3584u, 320u, 475u);
}

AtlasUvRect FrontierOsAtlas::QuerySceneThumbUv(uint32_t Idx) const noexcept
{
    const uint32_t Clamped = std::min(Idx, 7u);
    return MakeUvRect((Clamped % 4u) * 256u, 1280u + (Clamped / 4u) * 128u, 256u, 128u);
}

AtlasUvRect FrontierOsAtlas::QueryFeatureIconUv(uint32_t Idx) const noexcept
{
    const uint32_t Clamped = std::min(Idx, 2u);
    return MakeUvRect(512u + Clamped * 128u, 1024u, 128u, 128u);
}

bool FrontierOsAtlas::LoadFrontierOsTypeface(
    ProceduralTypefaceSheet&     OutSheet,
    const std::filesystem::path& RepositoryRoot)
{
    const std::filesystem::path Root = LocateFrontierContentRoot(RepositoryRoot);
    if (Root.empty())
    {
        return false;
    }
    const std::filesystem::path RegularPath    = Root / "fonts/Outfit-Regular.ttf";
    const std::filesystem::path ExtraLightPath = Root / "fonts/Outfit-ExtraLight.ttf";
    if (!OutSheet.LoadTrueTypeFile(RegularPath, false))
    {
        return false;
    }
    OutSheet.LoadExtraLightTrueTypeFile(ExtraLightPath);
    return true;
}

} // namespace Frontier::Components::Instrumentation::FrontierOs

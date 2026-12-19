/*============================================================================================================================================
                                                             USERPROFILECODEC.H
============================================================================================================================================*/
// 🧩 .UserProfile portable container codec (Canonical Account + Linked Identities + Wallet/Entitlements + Preferences + Vehicle Setup)

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Codecs/RevisionCodec.h"
#include "Engine/Codecs/SpaceContainerCodec.h"

#include <array>
#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <span>
#include <string>
#include <vector>

namespace Frontier::Codecs
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct UserProfileDocument
{
    uint32_t                 SchemaVersion        = 1u;      // [-] - Profile schema version
    uint64_t                 Revision             = 1ull;    // [-] - Monotonic profile revision for cloud/EOS conflict resolution
    uint64_t                 UpdatedUnixMs        = 0ull;    // [ms] - Last modification timestamp in UTC epoch milliseconds

    // Canonical identity & linked external logins (one canonical account across Google/Xsolla & Epic)
    std::string              CanonicalAccountId   {};        // [-] - Server-assigned canonical ID (e.g. acct_...)
    std::string              DisplayName          = "Nomad"; // [-] - Active driver display name
    std::string              XsollaUserId         {};        // [-] - Linked Xsolla / Google OAuth user ID
    std::string              EpicAccountId        {};        // [-] - Linked Epic Account Services (EAS) ID
    std::string              EpicProductUserId    {};        // [-] - Linked EOS Connect ProductUserId (PUID)
    std::vector<std::string> LinkedProviders      {};        // [-] - e.g. ["xsolla_google", "epic_eas", "epic_puid"]

    // Authoritative wallet & entitlements (synced from Cloudflare/Xsolla/EOS)
    double                   CreditsBalance       = 12500.0; // [CR] - Soft currency balance
    uint64_t                 EpiccoinBalance      = 40000u;  // [EC] - Premium currency balance
    double                   PigmentBalance       = 1250.0;  // [PG] - Paint/livery currency
    double                   VoltcoinBalance      = 28.4;    // [VC] - EV/boost currency
    uint32_t                 OwnedClustersMask    = 1u;      // [-] - Bitmask of owned instrument cluster themes
    uint8_t                  EquippedClusterIndex = 0u;      // [-] - Active instrument cluster theme index
    uint32_t                 InstalledAppsMask    = 0u;      // [-] - Bitmask of installed Store apps
    std::vector<std::string> PurchasedSkus        {};        // [-] - Authoritative owned SKUs across Google & Epic

    // User preferences
    std::string              ThemeName            = "Graphite";
    std::string              AccentName           = "Azure";
    bool                     Clock24Hour          = true;
    bool                     MphUnits             = false;
    float                    Brightness           = 0.85f;
    float                    MasterVolume         = 0.70f;
    bool                     HeadsUpEnabled       = true;

    // Vehicle tuning, paint & lighting presets
    uint8_t                  Drivetrain           = 0u;
    uint8_t                  TireCompound         = 1u;
    bool                     ManualGearbox        = false;
    bool                     ActiveAeroEnabled    = true;
    int32_t                  RideFrontMm          = 0;
    int32_t                  RideRearMm           = 5;
    int32_t                  AeroRearPct          = 45;
    int32_t                  BrakeBiasPct         = 58;
    float                    BoostBar             = 1.20f;
    std::array<float, 4>     BodyRgba             { 0.95f, 0.96f, 0.98f, 1.0f };
    std::string              BodyFinish           = "Metallic";
    std::array<float, 4>     CalipersRgba         { 0.95f, 0.42f, 0.16f, 1.0f };
    uint8_t                  HeadlampMode         = 2u;
    float                    LightBrightness      = 1.0f;
    uint32_t                 LightKelvin          = 5600u;
};

//------------------------------------------------------------------------------------------------------------------------
//                                                        CLASSES
//------------------------------------------------------------------------------------------------------------------------

class UserProfileEncoder final
{
public:
    [[nodiscard]] static SpaceContainerPayload BuildPayload(
        const UserProfileDocument&         Document,
        const Workspaces::RevisionTracker* OptionalRevision = nullptr);

    [[nodiscard]] static bool EncodeToBytes(
        const UserProfileDocument&         Document,
        std::vector<std::byte>&            OutContainerBytes,
        std::string&                       OutDiagnostic,
        const Workspaces::RevisionTracker* OptionalRevision = nullptr);

    [[nodiscard]] static bool EncodeToFile(
        const std::filesystem::path&       TargetPath,
        const UserProfileDocument&         Document,
        std::string&                       OutDiagnostic,
        const Workspaces::RevisionTracker* OptionalRevision = nullptr);
};

class UserProfileDecoder final
{
public:
    [[nodiscard]] static bool ExtractDocument(
        const SpaceContainerPayload& Payload,
        UserProfileDocument&         OutDocument,
        std::string&                 OutDiagnostic,
        Workspaces::RevisionTracker* OptionalOutRevision = nullptr);

    [[nodiscard]] static bool DecodeFromBytes(
        std::span<const std::byte>   ContainerBytes,
        UserProfileDocument&         OutDocument,
        std::string&                 OutDiagnostic,
        Workspaces::RevisionTracker* OptionalOutRevision = nullptr);

    [[nodiscard]] static bool DecodeFromFile(
        const std::filesystem::path& SourcePath,
        UserProfileDocument&         OutDocument,
        std::string&                 OutDiagnostic,
        Workspaces::RevisionTracker* OptionalOutRevision = nullptr);
};

struct UserProfileCodec final
{
    using Encoder = UserProfileEncoder;
    using Decoder = UserProfileDecoder;

    static void MergeAuthoritativeCloudSnapshot(
        UserProfileDocument&       TargetDocument,
        const UserProfileDocument& CloudAuthoritativeSnapshot) noexcept;
};

} // namespace Frontier::Codecs

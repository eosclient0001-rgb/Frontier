/*============================================================================================================================================
                                                            USERPROFILECODEC.CPP
============================================================================================================================================*/
// 🧩 .UserProfile portable container codec implementation (SpaceContainerPayload with TOML manifest + binary checksummed sections)

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/Codecs/UserProfileCodec.h"
#include "Engine/NetworkingSpace/PacketSerializer.h"

#include <algorithm>
#include <cstring>

namespace Frontier::Codecs
{

namespace
{

[[nodiscard]] toml::array PackStringArray(const std::vector<std::string>& Values)
{
    toml::array Array;
    for (const std::string& Entry : Values)
    {
        Array.push_back(Entry);
    }
    return Array;
}

[[nodiscard]] std::vector<std::string> UnpackStringArray(const toml::array* Array)
{
    std::vector<std::string> Result;
    if (Array == nullptr)
    {
        return Result;
    }
    Result.reserve(Array->size());
    for (const toml::node& Node : *Array)
    {
        if (const auto Value = Node.value<std::string>())
        {
            Result.push_back(*Value);
        }
    }
    return Result;
}

[[nodiscard]] toml::array PackRgba4(const std::array<float, 4>& Rgba)
{
    toml::array Array;
    for (float Component : Rgba)
    {
        Array.push_back(static_cast<double>(Component));
    }
    return Array;
}

[[nodiscard]] std::array<float, 4> UnpackRgba4(const toml::array* Array, const std::array<float, 4>& Fallback) noexcept
{
    if (Array == nullptr || Array->size() < 4u)
    {
        return Fallback;
    }
    std::array<float, 4> Out = Fallback;
    for (std::size_t Index = 0u; Index < 4u; ++Index)
    {
        Out[Index] = static_cast<float>((*Array)[Index].value_or(static_cast<double>(Fallback[Index])));
    }
    return Out;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                               USER PROFILE CODEC OPERATIONS
//------------------------------------------------------------------------------------------------------------------------

SpaceContainerPayload UserProfileEncoder::BuildPayload(
    const UserProfileDocument&         Document,
    const Workspaces::RevisionTracker* OptionalRevision)
{
    SpaceContainerPayload Payload{};
    Payload.SuffixCategory     = SpaceSuffixCategory::UserProfile;
    Payload.DocumentTitle      = Document.DisplayName.empty() ? std::string{ "Nomad" } : Document.DisplayName;
    Payload.AuthoringWorkspace = "Frontier.UserProfile";

    toml::table IdentitySection;
    IdentitySection.insert_or_assign("SchemaVersion",      static_cast<int64_t>(Document.SchemaVersion));
    IdentitySection.insert_or_assign("Revision",           static_cast<int64_t>(Document.Revision));
    IdentitySection.insert_or_assign("UpdatedUnixMs",      static_cast<int64_t>(Document.UpdatedUnixMs));
    IdentitySection.insert_or_assign("CanonicalAccountId", Document.CanonicalAccountId);
    IdentitySection.insert_or_assign("DisplayName",        Document.DisplayName);
    IdentitySection.insert_or_assign("XsollaUserId",       Document.XsollaUserId);
    IdentitySection.insert_or_assign("EpicAccountId",      Document.EpicAccountId);
    IdentitySection.insert_or_assign("EpicProductUserId",  Document.EpicProductUserId);
    IdentitySection.insert_or_assign("LinkedProviders",    PackStringArray(Document.LinkedProviders));
    Payload.DomainManifest.insert_or_assign(".PlayerIdentity", std::move(IdentitySection));

    toml::table WalletSection;
    WalletSection.insert_or_assign("CreditsBalance",       Document.CreditsBalance);
    WalletSection.insert_or_assign("EpiccoinBalance",      static_cast<int64_t>(Document.EpiccoinBalance));
    WalletSection.insert_or_assign("PigmentBalance",       Document.PigmentBalance);
    WalletSection.insert_or_assign("VoltcoinBalance",      Document.VoltcoinBalance);
    WalletSection.insert_or_assign("OwnedClustersMask",    static_cast<int64_t>(Document.OwnedClustersMask));
    WalletSection.insert_or_assign("EquippedClusterIndex", static_cast<int64_t>(Document.EquippedClusterIndex));
    WalletSection.insert_or_assign("InstalledAppsMask",    static_cast<int64_t>(Document.InstalledAppsMask));
    WalletSection.insert_or_assign("PurchasedSkus",        PackStringArray(Document.PurchasedSkus));
    Payload.DomainManifest.insert_or_assign(".WalletLedger", std::move(WalletSection));

    toml::table SettingsSection;
    SettingsSection.insert_or_assign("ThemeName",      Document.ThemeName);
    SettingsSection.insert_or_assign("AccentName",     Document.AccentName);
    SettingsSection.insert_or_assign("Clock24Hour",    Document.Clock24Hour);
    SettingsSection.insert_or_assign("MphUnits",       Document.MphUnits);
    SettingsSection.insert_or_assign("Brightness",     static_cast<double>(Document.Brightness));
    SettingsSection.insert_or_assign("MasterVolume",   static_cast<double>(Document.MasterVolume));
    SettingsSection.insert_or_assign("HeadsUpEnabled", Document.HeadsUpEnabled);
    Payload.DomainManifest.insert_or_assign(".ProfileSettings", std::move(SettingsSection));

    toml::table VehicleSection;
    VehicleSection.insert_or_assign("Drivetrain",        static_cast<int64_t>(Document.Drivetrain));
    VehicleSection.insert_or_assign("TireCompound",      static_cast<int64_t>(Document.TireCompound));
    VehicleSection.insert_or_assign("ManualGearbox",     Document.ManualGearbox);
    VehicleSection.insert_or_assign("ActiveAeroEnabled", Document.ActiveAeroEnabled);
    VehicleSection.insert_or_assign("RideFrontMm",       static_cast<int64_t>(Document.RideFrontMm));
    VehicleSection.insert_or_assign("RideRearMm",        static_cast<int64_t>(Document.RideRearMm));
    VehicleSection.insert_or_assign("AeroRearPct",       static_cast<int64_t>(Document.AeroRearPct));
    VehicleSection.insert_or_assign("BrakeBiasPct",      static_cast<int64_t>(Document.BrakeBiasPct));
    VehicleSection.insert_or_assign("BoostBar",          static_cast<double>(Document.BoostBar));
    VehicleSection.insert_or_assign("BodyRgba",          PackRgba4(Document.BodyRgba));
    VehicleSection.insert_or_assign("BodyFinish",        Document.BodyFinish);
    VehicleSection.insert_or_assign("CalipersRgba",      PackRgba4(Document.CalipersRgba));
    VehicleSection.insert_or_assign("HeadlampMode",      static_cast<int64_t>(Document.HeadlampMode));
    VehicleSection.insert_or_assign("LightBrightness",   static_cast<double>(Document.LightBrightness));
    VehicleSection.insert_or_assign("LightKelvin",       static_cast<int64_t>(Document.LightKelvin));
    Payload.DomainManifest.insert_or_assign(".VehicleSetup", std::move(VehicleSection));

    // Compact binary summary block for fast checksummed cloud/EOS verification
    std::vector<uint8_t> SummaryBytes;
    SummaryBytes.reserve(24u);
    NetworkingSpace::AppendLittleEndian32(SummaryBytes, Document.SchemaVersion);
    NetworkingSpace::AppendLittleEndian64(SummaryBytes, Document.Revision);
    NetworkingSpace::AppendLittleEndian32(SummaryBytes, Document.OwnedClustersMask);
    NetworkingSpace::AppendLittleEndian32(SummaryBytes, Document.InstalledAppsMask);
    NetworkingSpace::AppendLittleEndian32(SummaryBytes, static_cast<uint32_t>(Document.PurchasedSkus.size()));

    BinarySectionBlock SummarySection{};
    SummarySection.SectionIdentifier = "UserProfileSummary";
    SummarySection.SubFormatTag      = ".WalletLedger";
    SummarySection.PayloadBytes.resize(SummaryBytes.size());
    std::memcpy(SummarySection.PayloadBytes.data(), SummaryBytes.data(), SummaryBytes.size());
    Payload.BinarySections.push_back(std::move(SummarySection));

    if (OptionalRevision != nullptr)
    {
        RevisionEncoder::AttachRevisionSections(*OptionalRevision, Payload);
    }
    return Payload;
}

bool UserProfileEncoder::EncodeToBytes(
    const UserProfileDocument&         Document,
    std::vector<std::byte>&            OutContainerBytes,
    std::string&                       OutDiagnostic,
    const Workspaces::RevisionTracker* OptionalRevision)
{
    return SpaceContainerEncoder::EncodeToBytes(BuildPayload(Document, OptionalRevision), OutContainerBytes, OutDiagnostic);
}

bool UserProfileEncoder::EncodeToFile(
    const std::filesystem::path&       TargetPath,
    const UserProfileDocument&         Document,
    std::string&                       OutDiagnostic,
    const Workspaces::RevisionTracker* OptionalRevision)
{
    return SpaceContainerEncoder::EncodeToFile(TargetPath, BuildPayload(Document, OptionalRevision), OutDiagnostic);
}

bool UserProfileDecoder::ExtractDocument(
    const SpaceContainerPayload& Payload,
    UserProfileDocument&         OutDocument,
    std::string&                 OutDiagnostic,
    Workspaces::RevisionTracker* OptionalOutRevision)
{
    if (Payload.SuffixCategory != SpaceSuffixCategory::UserProfile)
    {
        OutDiagnostic = "Expected .UserProfile container category.";
        return false;
    }

    OutDocument = UserProfileDocument{};
    if (const toml::table* Identity = Payload.DomainManifest[".PlayerIdentity"].as_table())
    {
        OutDocument.SchemaVersion      = static_cast<uint32_t>((*Identity)["SchemaVersion"].value_or(int64_t{ 1 }));
        OutDocument.Revision           = static_cast<uint64_t>((*Identity)["Revision"].value_or(int64_t{ 1 }));
        OutDocument.UpdatedUnixMs      = static_cast<uint64_t>((*Identity)["UpdatedUnixMs"].value_or(int64_t{ 0 }));
        OutDocument.CanonicalAccountId = (*Identity)["CanonicalAccountId"].value_or(std::string{});
        OutDocument.DisplayName        = (*Identity)["DisplayName"].value_or(Payload.DocumentTitle);
        OutDocument.XsollaUserId       = (*Identity)["XsollaUserId"].value_or(std::string{});
        OutDocument.EpicAccountId      = (*Identity)["EpicAccountId"].value_or(std::string{});
        OutDocument.EpicProductUserId  = (*Identity)["EpicProductUserId"].value_or(std::string{});
        OutDocument.LinkedProviders    = UnpackStringArray((*Identity)["LinkedProviders"].as_array());
    }

    if (const toml::table* Wallet = Payload.DomainManifest[".WalletLedger"].as_table())
    {
        OutDocument.CreditsBalance       = (*Wallet)["CreditsBalance"].value_or(12500.0);
        OutDocument.EpiccoinBalance      = static_cast<uint64_t>((*Wallet)["EpiccoinBalance"].value_or(int64_t{ 40000 }));
        OutDocument.PigmentBalance       = (*Wallet)["PigmentBalance"].value_or(1250.0);
        OutDocument.VoltcoinBalance      = (*Wallet)["VoltcoinBalance"].value_or(28.4);
        OutDocument.OwnedClustersMask    = static_cast<uint32_t>((*Wallet)["OwnedClustersMask"].value_or(int64_t{ 1 }));
        OutDocument.EquippedClusterIndex = static_cast<uint8_t>((*Wallet)["EquippedClusterIndex"].value_or(int64_t{ 0 }));
        OutDocument.InstalledAppsMask    = static_cast<uint32_t>((*Wallet)["InstalledAppsMask"].value_or(int64_t{ 0 }));
        OutDocument.PurchasedSkus        = UnpackStringArray((*Wallet)["PurchasedSkus"].as_array());
    }

    if (const toml::table* Settings = Payload.DomainManifest[".ProfileSettings"].as_table())
    {
        OutDocument.ThemeName      = (*Settings)["ThemeName"].value_or(std::string{ "Graphite" });
        OutDocument.AccentName     = (*Settings)["AccentName"].value_or(std::string{ "Azure" });
        OutDocument.Clock24Hour    = (*Settings)["Clock24Hour"].value_or(true);
        OutDocument.MphUnits       = (*Settings)["MphUnits"].value_or(false);
        OutDocument.Brightness     = static_cast<float>((*Settings)["Brightness"].value_or(0.85));
        OutDocument.MasterVolume   = static_cast<float>((*Settings)["MasterVolume"].value_or(0.70));
        OutDocument.HeadsUpEnabled = (*Settings)["HeadsUpEnabled"].value_or(true);
    }

    if (const toml::table* Vehicle = Payload.DomainManifest[".VehicleSetup"].as_table())
    {
        OutDocument.Drivetrain        = static_cast<uint8_t>((*Vehicle)["Drivetrain"].value_or(int64_t{ 0 }));
        OutDocument.TireCompound      = static_cast<uint8_t>((*Vehicle)["TireCompound"].value_or(int64_t{ 1 }));
        OutDocument.ManualGearbox     = (*Vehicle)["ManualGearbox"].value_or(false);
        OutDocument.ActiveAeroEnabled = (*Vehicle)["ActiveAeroEnabled"].value_or(true);
        OutDocument.RideFrontMm       = static_cast<int32_t>((*Vehicle)["RideFrontMm"].value_or(int64_t{ 0 }));
        OutDocument.RideRearMm        = static_cast<int32_t>((*Vehicle)["RideRearMm"].value_or(int64_t{ 5 }));
        OutDocument.AeroRearPct       = static_cast<int32_t>((*Vehicle)["AeroRearPct"].value_or(int64_t{ 45 }));
        OutDocument.BrakeBiasPct      = static_cast<int32_t>((*Vehicle)["BrakeBiasPct"].value_or(int64_t{ 58 }));
        OutDocument.BoostBar          = static_cast<float>((*Vehicle)["BoostBar"].value_or(1.20));
        OutDocument.BodyRgba          = UnpackRgba4((*Vehicle)["BodyRgba"].as_array(), OutDocument.BodyRgba);
        OutDocument.BodyFinish        = (*Vehicle)["BodyFinish"].value_or(std::string{ "Metallic" });
        OutDocument.CalipersRgba      = UnpackRgba4((*Vehicle)["CalipersRgba"].as_array(), OutDocument.CalipersRgba);
        OutDocument.HeadlampMode      = static_cast<uint8_t>((*Vehicle)["HeadlampMode"].value_or(int64_t{ 2 }));
        OutDocument.LightBrightness   = static_cast<float>((*Vehicle)["LightBrightness"].value_or(1.0));
        OutDocument.LightKelvin       = static_cast<uint32_t>((*Vehicle)["LightKelvin"].value_or(int64_t{ 5600 }));
    }

    if (OptionalOutRevision != nullptr)
    {
        if (!RevisionDecoder::ExtractRevisionSections(Payload, *OptionalOutRevision, OutDiagnostic))
        {
            return false;
        }
    }
    return true;
}

bool UserProfileDecoder::DecodeFromBytes(
    std::span<const std::byte>   ContainerBytes,
    UserProfileDocument&         OutDocument,
    std::string&                 OutDiagnostic,
    Workspaces::RevisionTracker* OptionalOutRevision)
{
    SpaceContainerPayload Payload{};
    if (!SpaceContainerDecoder::DecodeFromBytes(ContainerBytes, Payload, OutDiagnostic))
    {
        return false;
    }
    return ExtractDocument(Payload, OutDocument, OutDiagnostic, OptionalOutRevision);
}

bool UserProfileDecoder::DecodeFromFile(
    const std::filesystem::path& SourcePath,
    UserProfileDocument&         OutDocument,
    std::string&                 OutDiagnostic,
    Workspaces::RevisionTracker* OptionalOutRevision)
{
    SpaceContainerPayload Payload{};
    if (!SpaceContainerDecoder::DecodeFromFile(SourcePath, Payload, OutDiagnostic))
    {
        return false;
    }
    return ExtractDocument(Payload, OutDocument, OutDiagnostic, OptionalOutRevision);
}

void UserProfileCodec::MergeAuthoritativeCloudSnapshot(
    UserProfileDocument&       TargetDocument,
    const UserProfileDocument& CloudAuthoritativeSnapshot) noexcept
{
    if (!CloudAuthoritativeSnapshot.CanonicalAccountId.empty())
    {
        TargetDocument.CanonicalAccountId = CloudAuthoritativeSnapshot.CanonicalAccountId;
    }
    if (!CloudAuthoritativeSnapshot.XsollaUserId.empty())
    {
        TargetDocument.XsollaUserId = CloudAuthoritativeSnapshot.XsollaUserId;
    }
    if (!CloudAuthoritativeSnapshot.EpicAccountId.empty())
    {
        TargetDocument.EpicAccountId = CloudAuthoritativeSnapshot.EpicAccountId;
    }
    if (!CloudAuthoritativeSnapshot.EpicProductUserId.empty())
    {
        TargetDocument.EpicProductUserId = CloudAuthoritativeSnapshot.EpicProductUserId;
    }
    for (const std::string& Provider : CloudAuthoritativeSnapshot.LinkedProviders)
    {
        if (std::find(TargetDocument.LinkedProviders.begin(), TargetDocument.LinkedProviders.end(), Provider) ==
            TargetDocument.LinkedProviders.end())
        {
            TargetDocument.LinkedProviders.push_back(Provider);
        }
    }

    // Server-authoritative wallet & entitlements always flow from Cloud/Xsolla/EOS down to client
    TargetDocument.CreditsBalance    = CloudAuthoritativeSnapshot.CreditsBalance;
    TargetDocument.EpiccoinBalance   = CloudAuthoritativeSnapshot.EpiccoinBalance;
    TargetDocument.PigmentBalance    = CloudAuthoritativeSnapshot.PigmentBalance;
    TargetDocument.VoltcoinBalance   = CloudAuthoritativeSnapshot.VoltcoinBalance;
    TargetDocument.OwnedClustersMask |= CloudAuthoritativeSnapshot.OwnedClustersMask;
    TargetDocument.InstalledAppsMask |= CloudAuthoritativeSnapshot.InstalledAppsMask;
    for (const std::string& Sku : CloudAuthoritativeSnapshot.PurchasedSkus)
    {
        if (std::find(TargetDocument.PurchasedSkus.begin(), TargetDocument.PurchasedSkus.end(), Sku) ==
            TargetDocument.PurchasedSkus.end())
        {
            TargetDocument.PurchasedSkus.push_back(Sku);
        }
    }
    if (CloudAuthoritativeSnapshot.Revision > TargetDocument.Revision)
    {
        TargetDocument.Revision = CloudAuthoritativeSnapshot.Revision;
    }
}

} // namespace Frontier::Codecs

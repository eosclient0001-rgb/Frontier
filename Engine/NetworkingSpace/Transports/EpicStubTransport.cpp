/*============================================================================================================================================
                                                            EPICSTUBTRANSPORT.CPP
============================================================================================================================================*/
// 🧩 Open-source zero-SDK EOS stub validating credential bounds/scopes/redaction without claiming live cloud authentication

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/NetworkingSpace/Transports/EpicOnlineTransport.h"

namespace Frontier::NetworkingSpace
{

struct EpicOnlineTransport::SdkRuntimeInstance {};

EpicOnlineTransport::EpicOnlineTransport() = default;

EpicOnlineTransport::~EpicOnlineTransport() noexcept
{
    CloseChannel();
    ScrubSensitiveCredentials();
}

bool EpicOnlineTransport::QuerySdkCompiled() noexcept
{
    return false;
}

void EpicOnlineTransport::ClearSignedInProfileReading() noexcept
{
    for (std::string* PersonalField : {
        &SignedInProfile.SanitizedDisplayName,
        &SignedInProfile.IsoCountryCode,
        &SignedInProfile.PreferredLanguageTag
    })
    {
        if (!PersonalField->empty())
        {
            ZeroSensitiveBytes(std::span<char>(PersonalField->data(), PersonalField->size()));
            PersonalField->clear();
        }
    }
    SignedInProfile = EpicSignedInProfileReading{};
}

bool EpicOnlineTransport::ConfigureCredentials(const EpicSessionCredentials& Candidate)
{
    ScrubSensitiveCredentials();

    const bool ClientPairAbsent = Candidate.ClientIdentifier.empty() && Candidate.ClientSecret.empty();
    const bool ClientPairValid  = VerifyAsciiCredentialToken(Candidate.ClientIdentifier) &&
                                  VerifyAsciiCredentialToken(Candidate.ClientSecret);
    const bool DeveloperValid   = (Candidate.LoginMethod != EpicLoginCredentialMethod::DeveloperToolEndpoint) ||
                                  (VerifyDeveloperEndpointAddress(Candidate.DeveloperToolHost) &&
                                   VerifyAsciiCredentialToken(Candidate.DeveloperCredentialName));

    if (!VerifyAsciiCredentialToken(Candidate.ProductIdentifier) ||
        !VerifyAsciiCredentialToken(Candidate.SandboxIdentifier) ||
        !VerifyAsciiCredentialToken(Candidate.DeploymentIdentifier) ||
        (!ClientPairAbsent && !ClientPairValid) ||
        !DeveloperValid ||
        !VerifyMandatoryIdentityScopes(Candidate.RequestedScopeMask) ||
        (!Candidate.EncryptionHexKey.empty() && !VerifyHexStorageKeyFormat(Candidate.EncryptionHexKey)))
    {
        IdentityPhase      = EpicIdentityPhase::Failed;
        RedactedDiagnostic = "eos=stub_rejected_invalid_configuration";
        return false;
    }

    Credentials        = Candidate;
    CredentialsValid   = true;
    IdentityPhase      = EpicIdentityPhase::PlatformReady;
    RedactedDiagnostic = "eos=sdk_not_compiled; cloud_login_unavailable";
    return true;
}

bool EpicOnlineTransport::ConfigureFromPortableSpecification(const PortableCredentialSpecification& Specification)
{
    EpicSessionCredentials Mapped{};
    Mapped.ProductIdentifier       = Specification.ProductIdentifier;
    Mapped.SandboxIdentifier       = Specification.SandboxIdentifier;
    Mapped.DeploymentIdentifier    = Specification.DeploymentIdentifier;
    Mapped.ClientIdentifier        = Specification.ClientIdentifier;
    Mapped.ClientSecret            = Specification.ClientSecret;
    Mapped.EncryptionHexKey        = Specification.EncryptionHexKey;
    Mapped.DeveloperToolHost       = Specification.DeveloperToolHost;
    Mapped.DeveloperCredentialName = Specification.DeveloperCredentialName;
    Mapped.LoginMethod             = Specification.LoginMethod;
    Mapped.ExplicitCreationOptIn   = Specification.ExplicitCreationOptIn;
    const bool ConfiguredOk        = ConfigureCredentials(Mapped);
    if (!Mapped.ClientSecret.empty())
    {
        ZeroSensitiveBytes(std::span<char>(Mapped.ClientSecret.data(), Mapped.ClientSecret.size()));
    }
    if (!Mapped.EncryptionHexKey.empty())
    {
        ZeroSensitiveBytes(std::span<char>(Mapped.EncryptionHexKey.data(), Mapped.EncryptionHexKey.size()));
    }
    return ConfiguredOk;
}

bool EpicOnlineTransport::InitializeSdk() noexcept { return false; }
bool EpicOnlineTransport::BeginEpicAuthentication() noexcept { return false; }
bool EpicOnlineTransport::BeginEpicAccountPortalLogin() noexcept { return false; }
bool EpicOnlineTransport::BeginEpicExchangeCodeLogin([[maybe_unused]] std::string_view OneTimeExchangeCode) { return false; }
bool EpicOnlineTransport::ResolveProductUserConsent([[maybe_unused]] bool CreateNewProductUser) noexcept { return false; }
bool EpicOnlineTransport::RevokePersistentAuthentication() noexcept { return false; }
bool EpicOnlineTransport::RefreshSignedInProfileReading() noexcept { return false; }

void EpicOnlineTransport::SignOut() noexcept
{
    ChannelOpen = false;
    ClearSignedInProfileReading();
    if (!SimulatedIdentityJwt.empty())
    {
        ZeroSensitiveBytes(std::span<char>(SimulatedIdentityJwt.data(), SimulatedIdentityJwt.size()));
        SimulatedIdentityJwt.clear();
    }
    ProductUserIdentifier.clear();
    ActiveSessionName.clear();
    SessionSearchResults.clear();
    SessionSearchResultCount = 0u;
    SessionPhase = EpicSessionPhase::None;
    LinkedIdentity = EpicLinkedIdentitySummary{};
    IdentityPhase = CredentialsValid ? EpicIdentityPhase::PlatformReady : EpicIdentityPhase::Unconfigured;
}

std::string EpicOnlineTransport::CopyEpicIdentityJwt() const
{
    return (SimulatedBridge != nullptr) ? SimulatedIdentityJwt : std::string{};
}
bool EpicOnlineTransport::RegisterPeer([[maybe_unused]] uint32_t EndpointIdentifier, [[maybe_unused]] std::string_view RemoteProductUserText) { return false; }
void EpicOnlineTransport::UnregisterPeer([[maybe_unused]] uint32_t EndpointIdentifier) noexcept {}
bool EpicOnlineTransport::CreateMatchSession(std::string_view SessionName, std::string_view BucketIdentifier, uint32_t MaxPlayers) noexcept
{
    return CreateMatchSessionWithMetadata(SessionName, BucketIdentifier, MaxPlayers, "Cyclorama", "Free Roam");
}

bool EpicOnlineTransport::CreateMatchSessionWithMetadata(
    std::string_view SessionName,
    std::string_view BucketIdentifier,
    uint32_t         MaxPlayers,
    std::string_view MapName,
    std::string_view ModeName) noexcept
{
    if (SimulatedBridge == nullptr || IdentityPhase != EpicIdentityPhase::Authenticated ||
        SessionName.empty() || BucketIdentifier.empty() || MaxPlayers < 2u)
    {
        return false;
    }
    ActiveSessionName = std::string(SessionName);
    SessionPhase      = EpicSessionPhase::Ready;
    EpicLobbySearchEntry SelfEntry{};
    SelfEntry.ResultIndex           = 0u;
    SelfEntry.SessionId             = "sim-" + ActiveSessionName;
    SelfEntry.SessionName           = ActiveSessionName;
    SelfEntry.HostDisplayName       = SignedInProfile.SanitizedDisplayName.empty() ? "Nomad" : SignedInProfile.SanitizedDisplayName;
    SelfEntry.BucketId              = std::string(BucketIdentifier);
    SelfEntry.MapName               = std::string(MapName.empty() ? "Cyclorama" : MapName);
    SelfEntry.ModeName              = std::string(ModeName.empty() ? "Free Roam" : ModeName);
    SelfEntry.OpenPublicConnections = MaxPlayers - 1u;
    SelfEntry.MaxPublicConnections  = MaxPlayers;
    SessionSearchResults.insert(SessionSearchResults.begin(), std::move(SelfEntry));
    SessionSearchResultCount = static_cast<uint32_t>(SessionSearchResults.size());
    RedactedDiagnostic = "eos=sim_session_ready";
    return true;
}

bool EpicOnlineTransport::StartMatchSession() noexcept
{
    if (SimulatedBridge == nullptr || IdentityPhase != EpicIdentityPhase::Authenticated || SessionPhase != EpicSessionPhase::Ready)
    {
        return false;
    }
    SessionPhase       = EpicSessionPhase::Active;
    RedactedDiagnostic = "eos=sim_session_started";
    return true;
}

bool EpicOnlineTransport::SearchMatchSessions(std::string_view BucketIdentifier, uint32_t MaxResults) noexcept
{
    if (SimulatedBridge == nullptr || IdentityPhase != EpicIdentityPhase::Authenticated || BucketIdentifier.empty() || MaxResults == 0u)
    {
        return false;
    }
    SessionPhase       = EpicSessionPhase::Searching;
    SessionSearchResultCount = static_cast<uint32_t>(SessionSearchResults.size());
    RedactedDiagnostic = "eos=sim_session_search_complete";
    return true;
}

bool EpicOnlineTransport::JoinMatchSession(uint32_t SearchResultIndex, std::string_view LocalSessionName) noexcept
{
    if (SimulatedBridge == nullptr || IdentityPhase != EpicIdentityPhase::Authenticated ||
        SearchResultIndex >= SessionSearchResults.size() || LocalSessionName.empty())
    {
        return false;
    }
    ActiveSessionName  = SessionSearchResults[SearchResultIndex].SessionName.empty()
        ? std::string(LocalSessionName)
        : SessionSearchResults[SearchResultIndex].SessionName;
    SessionPhase       = EpicSessionPhase::Active;
    RedactedDiagnostic = "eos=sim_session_joined";
    return true;
}

bool EpicOnlineTransport::LeaveMatchSession() noexcept
{
    if (SimulatedBridge == nullptr || (SessionPhase != EpicSessionPhase::Active && SessionPhase != EpicSessionPhase::Ready))
    {
        return false;
    }
    ActiveSessionName.clear();
    SessionPhase       = EpicSessionPhase::None;
    RedactedDiagnostic = "eos=sim_session_left";
    return true;
}

void EpicOnlineTransport::InjectSimulatedSessionSearchResults(std::vector<EpicLobbySearchEntry> Entries)
{
    SessionSearchResults = std::move(Entries);
    SessionSearchResultCount = static_cast<uint32_t>(SessionSearchResults.size());
}

void EpicOnlineTransport::AttachSimulatedBridgeSwitch(LoopbackPacketSwitch* BridgeSwitch, uint32_t LocalEndpointIdentifier) noexcept
{
    SimulatedBridge = BridgeSwitch;
    LocalEndpoint   = (LocalEndpointIdentifier != 0u) ? LocalEndpointIdentifier : 1u;
}

bool EpicOnlineTransport::InjectSimulatedAuthenticatedIdentity(
    std::string_view SimulatedProductUserId,
    std::string_view SimulatedJwtToken,
    std::string_view SimulatedDisplayName)
{
    if (SimulatedBridge == nullptr || !CredentialsValid || SimulatedProductUserId.empty() || !VerifyJwtTokenCharacters(SimulatedJwtToken))
    {
        return false;
    }
    if (!SimulatedIdentityJwt.empty())
    {
        ZeroSensitiveBytes(std::span<char>(SimulatedIdentityJwt.data(), SimulatedIdentityJwt.size()));
    }
    ProductUserIdentifier                = std::string(SimulatedProductUserId);
    SimulatedIdentityJwt                 = std::string(SimulatedJwtToken);
    SignedInProfile.SanitizedDisplayName = std::string(SimulatedDisplayName);
    SignedInProfile.ReadingAvailable     = true;
    LinkedIdentity.EpicAccountId         = "eas_" + std::string(SimulatedProductUserId);
    LinkedIdentity.EpicLinked            = true;
    if (LinkedIdentity.CanonicalAccountId.empty())
    {
        LinkedIdentity.CanonicalAccountId = "acct_" + std::string(SimulatedProductUserId);
    }
    IdentityPhase                        = EpicIdentityPhase::Authenticated;
    RedactedDiagnostic                   = "eos=simulated_authenticated";
    return true;
}

void EpicOnlineTransport::ScrubSensitiveCredentials() noexcept
{
    ClearSignedInProfileReading();
    for (std::string* SecretField : {
        &Credentials.ClientSecret,
        &Credentials.EncryptionHexKey,
        &Credentials.DeveloperCredentialName,
        &Credentials.LauncherExchangeCode,
        &SimulatedIdentityJwt
    })
    {
        if (!SecretField->empty())
        {
            ZeroSensitiveBytes(std::span<char>(SecretField->data(), SecretField->size()));
            SecretField->clear();
        }
    }
    CredentialsValid = false;
    if (IdentityPhase != EpicIdentityPhase::Failed)
    {
        IdentityPhase = EpicIdentityPhase::Unconfigured;
    }
}

bool EpicOnlineTransport::OpenChannel() noexcept
{
    if (SimulatedBridge == nullptr || !CredentialsValid)
    {
        return false;
    }
    ChannelOpen = true;
    return true;
}

void EpicOnlineTransport::CloseChannel() noexcept { ChannelOpen = false; }
void EpicOnlineTransport::AdvanceChannel([[maybe_unused]] double Δt) noexcept {}

bool EpicOnlineTransport::TransmitDatagram(uint32_t Target, DeliveryChannel Channel, std::span<const uint8_t> Bytes)
{
    return ChannelOpen && SimulatedBridge != nullptr && SimulatedBridge->EnqueueFlightDatagram(LocalEndpoint, Target, Channel, Bytes);
}

bool EpicOnlineTransport::ReceiveDatagram(PacketDatagram& OutDatagram)
{
    return ChannelOpen && SimulatedBridge != nullptr && SimulatedBridge->PopArrivedDatagram(LocalEndpoint, OutDatagram);
}

bool EpicOnlineTransport::QueryChannelReady() const noexcept
{
    return CredentialsValid && (SimulatedBridge != nullptr);
}

bool EpicOnlineTransport::BeginOpenIdConnectLogin(
    std::string_view ExternalOidcJwtToken,
    std::string_view ExternalUserId,
    std::string_view DisplayName)
{
    if (!CredentialsValid || !VerifyJwtTokenCharacters(ExternalOidcJwtToken) || ExternalUserId.empty())
    {
        return false;
    }
    if (!SimulatedIdentityJwt.empty())
    {
        ZeroSensitiveBytes(std::span<char>(SimulatedIdentityJwt.data(), SimulatedIdentityJwt.size()));
    }
    SimulatedIdentityJwt                 = std::string(ExternalOidcJwtToken);
    LinkedIdentity.XsollaUserId          = std::string(ExternalUserId);
    LinkedIdentity.GoogleLinked          = true;
    if (ProductUserIdentifier.empty())
    {
        ProductUserIdentifier = "puid_oidc_" + std::string(ExternalUserId);
    }
    if (LinkedIdentity.CanonicalAccountId.empty())
    {
        LinkedIdentity.CanonicalAccountId = "acct_" + ProductUserIdentifier;
    }
    SignedInProfile.SanitizedDisplayName = std::string(DisplayName.empty() ? std::string_view{ "GoogleDriver" } : DisplayName);
    SignedInProfile.ReadingAvailable     = true;
    IdentityPhase                        = EpicIdentityPhase::Authenticated;
    RedactedDiagnostic                   = "eos=stub_oidc_authenticated";
    return true;
}

bool EpicOnlineTransport::LinkExternalOidcIdentity(
    std::string_view ExternalOidcJwtToken,
    std::string_view ExternalUserId)
{
    if (IdentityPhase != EpicIdentityPhase::Authenticated ||
        !VerifyJwtTokenCharacters(ExternalOidcJwtToken) ||
        ExternalUserId.empty())
    {
        return false;
    }
    LinkedIdentity.XsollaUserId = std::string(ExternalUserId);
    LinkedIdentity.GoogleLinked = true;
    if (!LinkedIdentity.EpicAccountId.empty())
    {
        LinkedIdentity.EpicLinked = true;
    }
    RedactedDiagnostic = "eos=stub_linked_google_and_epic";
    return true;
}

bool EpicOnlineTransport::WritePlayerProfileBytes(
    std::string_view           FileSlotName,
    std::span<const std::byte> ProfileBytes)
{
    if (FileSlotName.empty() || ProfileBytes.empty() || IdentityPhase != EpicIdentityPhase::Authenticated)
    {
        return false;
    }
    SimulatedProfileSlotName = std::string(FileSlotName);
    SimulatedProfileSlotBytes.assign(ProfileBytes.begin(), ProfileBytes.end());
    RedactedDiagnostic = "eos=stub_playerdatastorage_written";
    return true;
}

bool EpicOnlineTransport::ReadPlayerProfileBytes(
    std::string_view        FileSlotName,
    std::vector<std::byte>& OutProfileBytes) const
{
    if (FileSlotName.empty() || SimulatedProfileSlotName != FileSlotName || SimulatedProfileSlotBytes.empty())
    {
        return false;
    }
    OutProfileBytes = SimulatedProfileSlotBytes;
    return true;
}

} // namespace Frontier::NetworkingSpace

/*============================================================================================================================================
                                                            EPICONLINETRANSPORT.H
============================================================================================================================================*/
// 🧩 Epic Online Services Auth/Connect identity, PersistentAuth fallback, profile reading, P2P datagrams, and Sessions adapter

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/NetworkingSpace/Policies/AuthenticationScopePolicy.h"
#include "Engine/NetworkingSpace/Transports/LoopbackTransport.h"
#include "Engine/NetworkingSpace/Transports/TransportInterface.h"

#include <cstdint>
#include <memory>
#include <span>
#include <string>
#include <string_view>
#include <vector>

namespace Frontier::NetworkingSpace
{

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class EpicIdentityPhase : uint8_t
{
    Unconfigured               = 0, // [-] - Credentials not yet validated
    PlatformReady              = 1, // [-] - EOS_Platform_Create succeeded (or stub validated credentials)
    AuthPending                = 2, // [-] - EOS_Auth_Login in flight (PersistentAuth, AccountPortal, or DeveloperTool)
    ConnectPending             = 3, // [-] - EOS_Connect_Login or EOS_Connect_CreateUser in flight
    ProductUserConsentRequired = 4, // [-] - Continuance token held; awaiting explicit user approval within 180 s
    Authenticated              = 5, // [-] - Auth + Connect verified; ProductUserId active
    Failed                     = 6, // [-] - Terminal refusal, cancellation, or expired consent window
};

enum class EpicSessionPhase : uint8_t
{
    None      = 0, // [-] - No backend match session active
    Creating  = 1, // [-] - UpdateSession in flight
    Ready     = 2, // [-] - Session created and advertised; awaiting StartMatchSession
    Starting  = 3, // [-] - StartSession in flight
    Searching = 4, // [-] - SessionSearch_Find in flight or results ready
    Joining   = 5, // [-] - JoinSession in flight
    Active    = 6, // [-] - Match session active
    Leaving   = 7, // [-] - EndSession / DestroySession teardown in flight
    Failed    = 8, // [-] - Backend session operation failed
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct EpicSessionCredentials
{
    std::string               ProductIdentifier          {};                                                        // [-]    - Non-secret EOS ProductId
    std::string               SandboxIdentifier          {};                                                        // [-]    - Non-secret EOS SandboxId
    std::string               DeploymentIdentifier       {};                                                        // [-]    - Non-secret EOS DeploymentId
    std::string               ClientIdentifier           {};                                                        // [-]    - Non-secret EOS ClientId (<= 64 ASCII)
    std::string               ClientSecret               {};                                                        // [-]    - Runtime secret; wiped after Platform_Create
    std::string               ProductName                {"Frontier"};                                              // [-]    - Product title passed to EOS_Initialize
    std::string               ProductVersion             {"1.0.0"};                                                 // [-]    - Product version passed to EOS_Initialize
    std::string               EncryptionHexKey           {};                                                        // [-]    - Optional 64-hex storage key; wiped
    std::string               PersistentStorageDirectory {};                                                        // [-]    - Optional local directory for encrypted SDK data
    std::string               DeveloperToolHost          {"localhost:6547"};                                        // [-]    - Developer Auth Tool host:port
    std::string               DeveloperCredentialName    {};                                                        // [-]    - Developer Auth Tool credential token
    std::string               LauncherExchangeCode       {};                                                        // [-]    - One-time EGS Launcher exchange code; wiped
    EpicLoginCredentialMethod LoginMethod                = EpicLoginCredentialMethod::PersistentWithPortalFallback; // [-]    - Auth credential method
    uint32_t                  RequestedScopeMask         = static_cast<uint32_t>(IdentityScopeMask::EnableMandatoryPortalMask); // [mask] - Mandatory 4-scope mask
    bool                      ExplicitCreationOptIn      = false;                                                   // [-]    - Auto-approve new ProductUser only if true
};

struct EpicSignedInProfileReading
{
    std::string SanitizedDisplayName {};    // [-] - In-memory display name (never written to logs)
    std::string IsoCountryCode       {};    // [-] - Optional ISO country code from EOS_UserInfo
    std::string PreferredLanguageTag {};    // [-] - Optional BCP-47 language tag from EOS_UserInfo
    bool        QueryPending         = false; // [-] - True while EOS_UserInfo_QueryUserInfo is in flight
    bool        ReadingAvailable     = false; // [-] - True once EOS_UserInfo_CopyUserInfo populated fields
};

struct EpicLobbySearchEntry
{
    uint32_t    ResultIndex           = 0u;
    std::string SessionId             {};
    std::string SessionName           {};
    std::string HostDisplayName       {};
    std::string BucketId              {};
    std::string MapName               {};
    std::string ModeName              {};
    uint32_t    OpenPublicConnections = 0u;
    uint32_t    MaxPublicConnections  = 0u;
    bool        AllowJoinInProgress   = true;
};

struct EpicLinkedIdentitySummary
{
    std::string CanonicalAccountId {}; // [-] - Cloudflare canonical account ID (acct_...)
    std::string XsollaUserId       {}; // [-] - Xsolla / Google OAuth user ID
    std::string EpicAccountId      {}; // [-] - Epic Account Services ID
    bool        GoogleLinked       = false;
    bool        EpicLinked         = false;
};

//------------------------------------------------------------------------------------------------------------------------
//                                                        CLASSES
//------------------------------------------------------------------------------------------------------------------------

class EpicOnlineTransport final
{
public:
    EpicOnlineTransport();
    ~EpicOnlineTransport() noexcept;

    EpicOnlineTransport(const EpicOnlineTransport&)            = delete;
    EpicOnlineTransport& operator=(const EpicOnlineTransport&) = delete;
    EpicOnlineTransport(EpicOnlineTransport&&)                 = delete;
    EpicOnlineTransport& operator=(EpicOnlineTransport&&)      = delete;

    // Identity & credential configuration
    [[nodiscard]] bool                              ConfigureCredentials(const EpicSessionCredentials& Candidate);
    [[nodiscard]] bool                              ConfigureFromPortableSpecification(const PortableCredentialSpecification& Specification);
    [[nodiscard]] bool                              InitializeSdk() noexcept;
    [[nodiscard]] bool                              BeginEpicAuthentication() noexcept;
    [[nodiscard]] bool                              BeginEpicAccountPortalLogin() noexcept;
    [[nodiscard]] bool                              BeginEpicExchangeCodeLogin(std::string_view OneTimeExchangeCode);
    [[nodiscard]] bool                              BeginOpenIdConnectLogin(std::string_view ExternalOidcJwtToken, std::string_view ExternalUserId, std::string_view DisplayName);
    [[nodiscard]] bool                              LinkExternalOidcIdentity(std::string_view ExternalOidcJwtToken, std::string_view ExternalUserId);
    [[nodiscard]] bool                              ResolveProductUserConsent(bool CreateNewProductUser) noexcept;
    [[nodiscard]] bool                              RevokePersistentAuthentication() noexcept;
    [[nodiscard]] bool                              RefreshSignedInProfileReading() noexcept;
    void                                            SignOut() noexcept;

    // Dual cloud backup via EOS Player Data Storage (`AutoSpace.UserProfile`)
    [[nodiscard]] bool                              WritePlayerProfileBytes(std::string_view FileSlotName, std::span<const std::byte> ProfileBytes);
    [[nodiscard]] bool                              ReadPlayerProfileBytes(std::string_view FileSlotName, std::vector<std::byte>& OutProfileBytes) const;
    void                                            SetCanonicalAccountId(std::string_view CanonicalId) { LinkedIdentity.CanonicalAccountId = std::string(CanonicalId); }
    [[nodiscard]] const EpicLinkedIdentitySummary& InspectLinkedIdentity() const noexcept { return LinkedIdentity; }

    [[nodiscard]] EpicIdentityPhase                 QueryIdentityPhase() const noexcept { return IdentityPhase; }
    [[nodiscard]] EpicLoginCredentialMethod         QueryConfiguredLoginMethod() const noexcept { return Credentials.LoginMethod; }
    [[nodiscard]] std::string_view                  QueryProductUserIdentifier() const noexcept { return ProductUserIdentifier; }
    [[nodiscard]] std::string                       CopyEpicIdentityJwt() const;
    [[nodiscard]] const EpicSignedInProfileReading& InspectSignedInProfile() const noexcept { return SignedInProfile; }

    // Peer PUID registration & deterministic test switch
    [[nodiscard]] bool                              RegisterPeer(uint32_t EndpointIdentifier, std::string_view RemoteProductUserText);
    void                                            UnregisterPeer(uint32_t EndpointIdentifier) noexcept;
    void                                            AttachSimulatedBridgeSwitch(LoopbackPacketSwitch* BridgeSwitch, uint32_t LocalEndpointIdentifier) noexcept;
    [[nodiscard]] bool                              InjectSimulatedAuthenticatedIdentity(
        std::string_view SimulatedProductUserId,
        std::string_view SimulatedJwtToken,
        std::string_view SimulatedDisplayName);

    // Backend Match Session operations
    [[nodiscard]] bool                              CreateMatchSession(std::string_view SessionName, std::string_view BucketIdentifier, uint32_t MaxPlayers) noexcept;
    [[nodiscard]] bool                              CreateMatchSessionWithMetadata(
        std::string_view SessionName,
        std::string_view BucketIdentifier,
        uint32_t         MaxPlayers,
        std::string_view MapName,
        std::string_view ModeName) noexcept;
    [[nodiscard]] bool                              StartMatchSession() noexcept;
    [[nodiscard]] bool                              SearchMatchSessions(std::string_view BucketIdentifier, uint32_t MaxResults = 16u) noexcept;
    [[nodiscard]] bool                              JoinMatchSession(uint32_t SearchResultIndex, std::string_view LocalSessionName) noexcept;
    [[nodiscard]] bool                              LeaveMatchSession() noexcept;
    [[nodiscard]] EpicSessionPhase                  QuerySessionPhase() const noexcept { return SessionPhase; }
    [[nodiscard]] uint32_t                          QuerySessionSearchResultCount() const noexcept { return SessionSearchResultCount; }
    [[nodiscard]] std::span<const EpicLobbySearchEntry> InspectSessionSearchResults() const noexcept { return SessionSearchResults; }
    [[nodiscard]] std::string_view                  QueryActiveSessionName() const noexcept { return ActiveSessionName; }
    void                                            InjectSimulatedSessionSearchResults(std::vector<EpicLobbySearchEntry> Entries);

    // PacketTransportChannel contract
    void                                            ScrubSensitiveCredentials() noexcept;
    [[nodiscard]] bool                              OpenChannel() noexcept;
    void                                            CloseChannel() noexcept;
    void                                            AdvanceChannel(double Δt) noexcept;

    [[nodiscard]] bool                              TransmitDatagram(
        uint32_t                 TargetEndpointIdentifier,
        DeliveryChannel          Channel,
        std::span<const uint8_t> WireBytes);
    [[nodiscard]] bool                              ReceiveDatagram(PacketDatagram& OutDatagram);

    [[nodiscard]] TransportChannelCategory          QueryChannelCategory() const noexcept { return TransportChannelCategory::EpicOnline; }
    [[nodiscard]] bool                              QueryChannelOperational() const noexcept { return ChannelOpen; }
    [[nodiscard]] bool                              QueryChannelReady() const noexcept;
    [[nodiscard]] static bool                       QuerySdkCompiled() noexcept;
    [[nodiscard]] std::string_view                  InspectRedactedDiagnostic() const noexcept { return RedactedDiagnostic; }

private:
    void ClearSignedInProfileReading() noexcept;

    struct SdkRuntimeInstance;
    std::unique_ptr<SdkRuntimeInstance> Sdk                      {};
    EpicSessionCredentials              Credentials              {};
    EpicSignedInProfileReading          SignedInProfile          {};
    EpicLinkedIdentitySummary           LinkedIdentity           {};
    LoopbackPacketSwitch*               SimulatedBridge          = nullptr;
    uint32_t                            LocalEndpoint            = 1u;
    EpicIdentityPhase                   IdentityPhase            = EpicIdentityPhase::Unconfigured;
    EpicSessionPhase                    SessionPhase             = EpicSessionPhase::None;
    std::string                         ProductUserIdentifier    {};
    std::string                         SimulatedIdentityJwt     {};
    std::string                         ActiveSessionName        {};
    std::string                         RedactedDiagnostic       {"eos=unconfigured"};
    std::vector<EpicLobbySearchEntry>   SessionSearchResults     {};
    std::vector<std::byte>              SimulatedProfileSlotBytes{};
    std::string                         SimulatedProfileSlotName {};
    uint32_t                            SessionSearchResultCount = 0u;
    bool                                CredentialsValid         = false;
    bool                                ChannelOpen              = false;
};

static_assert(PacketTransportChannel<EpicOnlineTransport>, "EpicOnlineTransport must satisfy PacketTransportChannel");

} // namespace Frontier::NetworkingSpace

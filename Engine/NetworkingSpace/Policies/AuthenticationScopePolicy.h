/*============================================================================================================================================
                                                         AUTHENTICATIONSCOPEPOLICY.H
============================================================================================================================================*/
// 🧩 Identity consent scope enforcement, portable credential specification, explicit continuance gate, and diagnostic redaction

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <span>
#include <string>
#include <string_view>
#include <vector>

namespace Frontier::NetworkingSpace
{

//------------------------------------------------------------------------------------------------------------------------
//                                                       CONSTANTS
//------------------------------------------------------------------------------------------------------------------------

inline constexpr double   ContinuanceApprovalTimeoutSeconds = 180.0; // [s]     - Maximum explicit profile-creation consent window
inline constexpr uint32_t RequiredHexStorageKeyCharacters   = 64u;   // [count] - Exact hexadecimal characters for cloud cipher key
inline constexpr uint32_t MaximumAsciiCredentialCharacters  = 64u;   // [count] - Maximum EOS ClientId / ClientSecret length
inline constexpr uint32_t MaximumPortableCredentialBytes    = 2048u; // [B]     - Hard ceiling for local .local.ini credential file

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class IdentityScopeMask : uint32_t
{
    None                      = 0u,      // [mask] - Zero scopes requested
    EnableBasicProfile        = 1u << 0, // [mask] - Display name and account identifier consent
    EnableFriendsRoster       = 1u << 1, // [mask] - Social roster visibility consent
    EnablePresenceBroadcast   = 1u << 2, // [mask] - Online session presence consent
    EnableCountryCode         = 1u << 3, // [mask] - ISO country code consent (required by portal policy)
    EnableMandatoryPortalMask = 0x0Fu,   // [mask] - All four required Epic Account Services scopes
};

enum class EpicLoginCredentialMethod : uint8_t
{
    PersistentWithPortalFallback = 0, // [-] - Try saved desktop PersistentAuth token first; fall back once to AccountPortal
    AccountPortalInteractive     = 1, // [-] - Open Epic Account Portal directly without trying saved desktop token
    DeveloperToolEndpoint        = 2, // [-] - Authenticate against local Epic Developer Auth Tool host + credential name
    LauncherExchangeCode         = 3, // [-] - Consume one-time Epic Games Store Launcher -AUTH_TYPE=exchangecode token
};

enum class PortableCredentialFieldMask : uint32_t
{
    None                       = 0u,       // [mask] - Zero fields parsed
    EnableSchemaVersion        = 1u << 0,  // [mask] - version=1 header validated
    EnableProductIdentifier    = 1u << 1,  // [mask] - product_id parsed
    EnableSandboxIdentifier    = 1u << 2,  // [mask] - sandbox_id parsed
    EnableDeploymentIdentifier = 1u << 3,  // [mask] - deployment_id parsed
    EnableClientIdentifier     = 1u << 4,  // [mask] - client_id parsed
    EnableClientSecret         = 1u << 5,  // [mask] - client_secret parsed
    EnableEncryptionHexKey     = 1u << 6,  // [mask] - storage_key parsed
    EnablePhotonApplicationId  = 1u << 7,  // [mask] - photon_app_id parsed
    EnableDeveloperToolHost    = 1u << 8,  // [mask] - dev_auth_host parsed
    EnableDeveloperCredential  = 1u << 9,  // [mask] - dev_auth_credential parsed
    EnableLoginMethod          = 1u << 10, // [mask] - login_method parsed
    EnableExplicitConsentOptIn = 1u << 11, // [mask] - explicit_profile_consent parsed
    EnableLauncherExchangeCode = 1u << 12, // [mask] - store launcher -AUTH_PASSWORD exchange code parsed
};

enum class PlatformRefusalDiagnosticMask : uint32_t
{
    None                           = 0u,      // [mask] - No classified SDK refusal message observed
    EnableClientCredentialCategory = 1u << 0, // [mask] - ClientId / ClientSecret rejected during platform creation
    EnableProductDeploymentIds     = 1u << 1, // [mask] - ProductId / SandboxId / DeploymentId rejected
    EnableStorageDirectoryCipher   = 1u << 2, // [mask] - EncryptionKey or local storage directory rejected
    EnableOverlayBootstrapper      = 1u << 3, // [mask] - Desktop overlay / EOS service / bootstrapper warning
    EnableNetworkTransportTls      = 1u << 4, // [mask] - TLS certificate or outbound network initialization warning
};

enum class ContinuanceConsentPhase : uint8_t
{
    Dormant         = 0, // [-] - No continuance token awaiting user approval
    AwaitingConsent = 1, // [-] - Continuance token retained; waiting for explicit user approval
    Approved        = 2, // [-] - User explicitly approved creating a new product profile
    Declined        = 3, // [-] - User declined or cancelled; never auto-retry authentication
    Expired         = 4, // [-] - 180-second approval window elapsed; token invalidated
};

enum class SessionRegistrationResolution : uint8_t
{
    FullBackendRegistration       = 0, // [-] - Backend RegisterPlayers succeeded normally
    LifecycleOnlyClientPolicySkip = 1, // [-] - Client-policy restriction code degraded to unregistered lifecycle start
    TerminalBackendFailure        = 2, // [-] - Non-policy error aborted session preparation
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct ContinuanceConsentGate
{
    ContinuanceConsentPhase Phase            = ContinuanceConsentPhase::Dormant; // [-] - Current consent gate phase
    uint64_t                TokenFingerprint = 0u;                               // [-] - Non-secret hash of active continuance token
    double                  ElapsedSeconds   = 0.0;                              // [s] - Time elapsed since consent prompt opened
    bool                    ExplicitOptIn    = false;                            // [-] - Advance without prompt only when pre-authorized
};

struct SessionRegistrationOutcome
{
    SessionRegistrationResolution Resolution       = SessionRegistrationResolution::TerminalBackendFailure; // [-] - Evaluated resolution
    bool                          UnregisteredMode = false;                                                 // [-] - Match active without registration
    std::string                   DiagnosticNote   {};                                                      // [-] - Redacted operator diagnostic
};

struct PortableCredentialSpecification
{
    std::string               ProductIdentifier           {};                                                            // [-]    - Non-secret EOS ProductId
    std::string               SandboxIdentifier           {};                                                            // [-]    - Non-secret EOS SandboxId
    std::string               DeploymentIdentifier        {};                                                            // [-]    - Non-secret EOS DeploymentId
    std::string               ClientIdentifier            {};                                                            // [-]    - Non-secret EOS ClientId (<= 64 ASCII)
    std::string               ClientSecret                {};                                                            // [-]    - Local secret only; wiped after use
    std::string               EncryptionHexKey            {};                                                            // [-]    - Optional 64-hex local cipher key; wiped
    std::string               PhotonApplicationIdentifier {};                                                            // [-]    - Non-secret Photon Realtime AppId
    std::string               DeveloperToolHost           {"localhost:6547"};                                            // [-]    - Developer Auth Tool host:port
    std::string               DeveloperCredentialName     {};                                                            // [-]    - Developer Auth Tool credential name
    std::string               LauncherExchangeCode        {};                                                            // [-]    - One-time store launcher exchange code; wiped
    EpicLoginCredentialMethod LoginMethod                 = EpicLoginCredentialMethod::PersistentWithPortalFallback;     // [-] - Selected EOS Auth login method
    uint32_t                  PopulatedFieldMask          = 0u;                                                          // [mask] - PortableCredentialFieldMask bits
    bool                      ExplicitCreationOptIn       = false;                                                       // [-] - Pre-authorized new ProductUser opt-in
};

struct UnifiedLauncherSessionArgs
{
    std::string EpicExchangeCode   {}; // [-] - Store launcher -AUTH_TYPE=exchangecode -AUTH_PASSWORD=...
    std::string XsollaJwtToken     {}; // [-] - Shared Xsolla/Google JWT from Frontier Launcher
    std::string XsollaUserId       {}; // [-] - Xsolla user identifier
    std::string CanonicalAccountId {}; // [-] - Shared canonical account_id across all Frontier titles
    std::string DisplayName        {}; // [-] - Active driver/pilot callsign
    std::string CloudGatewayUrl    {}; // [-] - Cloudflare Worker gateway URL
    std::string GameIdentifier     {"autospace"}; // [-] - Target game ID (autospace, battlezone, ...)
    std::string UserProfilePath    {}; // [-] - Shared .UserProfile path
    std::string HandoffFilePath    {}; // [-] - Optional launcher handoff file path
};

//------------------------------------------------------------------------------------------------------------------------
//                                                  FUNCTION PROTOTYPES
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] constexpr uint32_t BuildMandatoryIdentityScopes(bool LoadFriendsAfterLogin) noexcept;
[[nodiscard]] constexpr bool     VerifyMandatoryIdentityScopes(uint32_t RequestedScopeMask) noexcept;

void                             RegisterContinuancePrompt(ContinuanceConsentGate& Gate, uint64_t TokenFingerprint) noexcept;
void                             AdvanceContinuanceWindow(ContinuanceConsentGate& Gate, double Δt) noexcept;
[[nodiscard]] bool               ApproveContinuanceProfileCreation(ContinuanceConsentGate& Gate, uint64_t TokenFingerprint) noexcept;
void                             DeclineContinuanceProfileCreation(ContinuanceConsentGate& Gate) noexcept;
void                             ResetContinuanceGate(ContinuanceConsentGate& Gate) noexcept;

[[nodiscard]] bool               VerifyAsciiCredentialToken(std::string_view CandidateCredential) noexcept;
[[nodiscard]] bool               VerifyDeveloperEndpointAddress(std::string_view CandidateAddress) noexcept;
[[nodiscard]] bool               VerifyHexStorageKeyFormat(std::string_view CandidateHexKey) noexcept;
[[nodiscard]] bool               VerifyJwtTokenCharacters(std::string_view CandidateJwt) noexcept;
[[nodiscard]] std::string        RedactCredentialText(std::string_view RawDiagnosticText);
void                             ZeroSensitiveBytes(std::span<char> SensitiveBuffer) noexcept;

[[nodiscard]] bool               InterpretPortableCredentialText(
    std::string_view                 RawFileText,
    PortableCredentialSpecification& OutSpecification,
    std::string&                     OutRedactedDiagnostic);

[[nodiscard]] bool               ResolvePortableCredentialFile(
    const std::filesystem::path&     SearchRootDirectory,
    PortableCredentialSpecification& OutSpecification,
    std::string&                     OutRedactedDiagnostic);

[[nodiscard]] bool               ResolveEnvironmentCredentials(
    PortableCredentialSpecification& InOutSpecification,
    std::string&                     OutRedactedDiagnostic);

[[nodiscard]] bool               ResolveEmbeddedShippingCredentials(
    PortableCredentialSpecification& InOutSpecification,
    std::string&                     OutRedactedDiagnostic);

[[nodiscard]] std::vector<uint8_t> EncodeObfuscatedCredentialBytes(
    std::string_view PlaintextSecret,
    uint64_t         ObfuscationSeed);

[[nodiscard]] std::string        DecodeObfuscatedCredentialBytes(
    std::span<const uint8_t> MaskedBytes,
    uint64_t                 ObfuscationSeed);

[[nodiscard]] bool               ExtractStoreLauncherExchangeCode(
    std::span<const std::string_view> CommandLineArguments,
    std::string&                      OutExchangeCode);

[[nodiscard]] bool               ExtractUnifiedLauncherSessionArgs(
    std::span<const std::string_view> CommandLineArguments,
    UnifiedLauncherSessionArgs&       OutSessionArgs);

void                             WipeUnifiedLauncherSessionArgs(UnifiedLauncherSessionArgs& SessionArgs) noexcept;

[[nodiscard]] bool               QueryPremiumMultiplayerEnvironmentEnabled() noexcept;
[[nodiscard]] bool               QueryAutoStartEpicLoginEnvironmentEnabled() noexcept;

void                             ResetPortableCredentialSpecification(PortableCredentialSpecification& Specification) noexcept;

[[nodiscard]] uint32_t           ClassifyPlatformDiagnosticMessage(std::string_view RawSdkMessage) noexcept;
[[nodiscard]] std::string        FormatPlatformRefusalDiagnostic(uint32_t DiagnosticMask);

[[nodiscard]] SessionRegistrationOutcome EvaluateSessionRegistrationPolicy(
    int32_t BackendResultCode,
    int32_t SuccessResultCode,
    int32_t ClientPolicyMissingResultCode);

//------------------------------------------------------------------------------------------------------------------------
//                                                TEMPLATE IMPLEMENTATIONS
//------------------------------------------------------------------------------------------------------------------------

constexpr uint32_t BuildMandatoryIdentityScopes([[maybe_unused]] bool LoadFriendsAfterLogin) noexcept
{
    // 💡 Loading friends after login is a post-authentication query preference, never an omission of a required portal scope
    return static_cast<uint32_t>(IdentityScopeMask::EnableMandatoryPortalMask);
}

constexpr bool VerifyMandatoryIdentityScopes(uint32_t RequestedScopeMask) noexcept
{
    const uint32_t Mandatory = static_cast<uint32_t>(IdentityScopeMask::EnableMandatoryPortalMask);
    return (RequestedScopeMask & Mandatory) == Mandatory;
}

} // namespace Frontier::NetworkingSpace

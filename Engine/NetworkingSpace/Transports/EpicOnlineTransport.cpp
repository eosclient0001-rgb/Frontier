/*============================================================================================================================================
                                                           EPICONLINETRANSPORT.CPP
============================================================================================================================================*/
// 🧩 EOS SDK-backed Auth (PersistentAuth -> AccountPortal / DeveloperTool), Connect consent, UserInfo, P2P, and Sessions adapter

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/NetworkingSpace/Transports/EpicOnlineTransport.h"

#include <eos_auth.h>
#include <eos_connect.h>
#include <eos_logging.h>
#include <eos_sessions.h>
#include <eos_userinfo.h>
#include <eos_sdk.h>

#if __has_include(<eos_playerdatastorage.h>)
#include <eos_playerdatastorage.h>
#define FRONTIER_EOS_HAS_PLAYER_DATA_STORAGE 1
#else
#define FRONTIER_EOS_HAS_PLAYER_DATA_STORAGE 0
#endif

#if __has_include(<eos_p2p.h>)
#include <eos_p2p.h>
#define FRONTIER_EOS_HAS_P2P_HEADER 1
#else
#include <eos_p2p_types.h>
#define FRONTIER_EOS_HAS_P2P_HEADER 0
#endif

#include <algorithm>
#include <array>
#include <atomic>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <mutex>
#include <system_error>
#include <unordered_map>
#include <utility>
#include <vector>

namespace Frontier::NetworkingSpace
{

namespace
{

std::mutex            EosRuntimeMutex{};
uint32_t              EosRuntimeReferences = 0u;
std::atomic<bool>     CapturePlatformDiagnosticsActive{ false };
std::atomic<uint32_t> CapturedPlatformDiagnosticMask{ 0u };

void EOS_CALL ReceiveEosLogCallback(const EOS_LogMessage* Message)
{
    if (!CapturePlatformDiagnosticsActive.load(std::memory_order_relaxed) ||
        Message == nullptr ||
        Message->Message == nullptr ||
        Message->Level > EOS_ELogLevel::EOS_LOG_Warning)
    {
        return;
    }
    const uint32_t ClassifiedBits = ClassifyPlatformDiagnosticMessage(Message->Message);
    if (ClassifiedBits != 0u)
    {
        CapturedPlatformDiagnosticMask.fetch_or(ClassifiedBits, std::memory_order_relaxed);
    }
}

[[nodiscard]] bool AcquireEosRuntime(const EpicSessionCredentials& Credentials)
{
    std::scoped_lock Lock(EosRuntimeMutex);
    if (EosRuntimeReferences == 0u)
    {
        EOS_InitializeOptions InitializeOptions{};
        InitializeOptions.ApiVersion     = EOS_INITIALIZE_API_LATEST;
        InitializeOptions.ProductName    = Credentials.ProductName.c_str();
        InitializeOptions.ProductVersion = Credentials.ProductVersion.c_str();
        const EOS_EResult InitResult     = EOS_Initialize(&InitializeOptions);
        if (InitResult != EOS_EResult::EOS_Success && InitResult != EOS_EResult::EOS_AlreadyConfigured)
        {
            return false;
        }
        (void)EOS_Logging_SetCallback(ReceiveEosLogCallback);
        (void)EOS_Logging_SetLogLevel(EOS_ELogCategory::EOS_LC_ALL_CATEGORIES, EOS_ELogLevel::EOS_LOG_Warning);
    }
    ++EosRuntimeReferences;
    return true;
}

void ReleaseEosRuntime() noexcept
{
    std::scoped_lock Lock(EosRuntimeMutex);
    if (EosRuntimeReferences == 0u)
    {
        return;
    }
    --EosRuntimeReferences;
    if (EosRuntimeReferences == 0u)
    {
        (void)EOS_Shutdown();
    }
}

[[nodiscard]] uint32_t ConvertToEosScopeMask(uint32_t RequestedScopeMask) noexcept
{
    uint32_t EosMask = 0u;
    if ((RequestedScopeMask & static_cast<uint32_t>(IdentityScopeMask::EnableBasicProfile)) != 0u)
    {
        EosMask |= static_cast<uint32_t>(EOS_EAuthScopeFlags::EOS_AS_BasicProfile);
    }
    if ((RequestedScopeMask & static_cast<uint32_t>(IdentityScopeMask::EnableFriendsRoster)) != 0u)
    {
        EosMask |= static_cast<uint32_t>(EOS_EAuthScopeFlags::EOS_AS_FriendsList);
    }
    if ((RequestedScopeMask & static_cast<uint32_t>(IdentityScopeMask::EnablePresenceBroadcast)) != 0u)
    {
        EosMask |= static_cast<uint32_t>(EOS_EAuthScopeFlags::EOS_AS_Presence);
    }
    if ((RequestedScopeMask & static_cast<uint32_t>(IdentityScopeMask::EnableCountryCode)) != 0u)
    {
        EosMask |= static_cast<uint32_t>(EOS_EAuthScopeFlags::EOS_AS_Country);
    }
    return EosMask;
}

[[nodiscard]] std::string FormatRedactedEosResult(const char* OperationLabel, EOS_EResult ResultCode)
{
    return std::string("eos=") + OperationLabel + "; result=" + EOS_EResult_ToString(ResultCode);
}

[[nodiscard]] std::string ResolveDefaultStorageDirectoryUtf8()
{
    std::filesystem::path RootDirectory;
#if defined(_WIN32)
    if (const char* LocalAppData = std::getenv("LOCALAPPDATA"); LocalAppData != nullptr && LocalAppData[0] != '\0')
    {
        RootDirectory = std::filesystem::path(LocalAppData) / "Frontier" / "eos-sdk";
    }
#else
    if (const char* HomeDir = std::getenv("HOME"); HomeDir != nullptr && HomeDir[0] != '\0')
    {
        RootDirectory = std::filesystem::path(HomeDir) / ".local" / "share" / "Frontier" / "eos-sdk";
    }
#endif
    if (RootDirectory.empty())
    {
        std::error_code TempErr;
        RootDirectory = std::filesystem::temp_directory_path(TempErr) / "Frontier-eos-sdk";
    }
    std::error_code CreateErr;
    std::filesystem::create_directories(RootDirectory, CreateErr);
    if (CreateErr)
    {
        return {};
    }
    const auto Utf8Text = RootDirectory.u8string();
    return std::string(reinterpret_cast<const char*>(Utf8Text.data()), Utf8Text.size());
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                 SDK RUNTIME INSTANCE
//------------------------------------------------------------------------------------------------------------------------

struct EpicOnlineTransport::SdkRuntimeInstance
{
    EpicOnlineTransport*                            Owner                     = nullptr;
    EOS_HPlatform                                   Platform                  = nullptr;
    EOS_HAuth                                       Auth                      = nullptr;
    EOS_HConnect                                    Connect                   = nullptr;
    EOS_HP2P                                        P2P                       = nullptr;
    EOS_HSessions                                   Sessions                  = nullptr;
    EOS_HUserInfo                                   UserInfo                  = nullptr;
    EOS_EpicAccountId                               EpicAccount               = nullptr;
    EOS_ProductUserId                               ProductUser               = nullptr;
    EOS_ContinuanceToken                            PendingContinuanceToken   = nullptr;
    double                                          ConsentElapsedSeconds     = 0.0;
    EOS_HSessionSearch                              SearchHandle              = nullptr;
    EOS_HSessionDetails                             PendingSessionDetails     = nullptr;
    bool                                            SearchInProgress          = false;
    bool                                            AttemptingPersistentToken = false;
    bool                                            OwnsGlobalRuntime         = false;
    EOS_NotificationId                              PeerRequestNotification   = EOS_INVALID_NOTIFICATIONID;
    EOS_P2P_SocketId                                Socket                    {};
    std::unordered_map<uint32_t, EOS_ProductUserId> RegisteredPeers           {};
    std::string                                     IdentityJwt               {};

    ~SdkRuntimeInstance() noexcept
    {
        ReleasePlatform();
    }

    void ReleaseSearch() noexcept
    {
        SearchInProgress = false;
        if (PendingSessionDetails != nullptr)
        {
            EOS_SessionDetails_Release(PendingSessionDetails);
            PendingSessionDetails = nullptr;
        }
        if (SearchHandle != nullptr)
        {
            EOS_SessionSearch_Release(SearchHandle);
            SearchHandle = nullptr;
        }
    }

    void ClearIdentitySessionHandles() noexcept
    {
        ReleaseSearch();
#if FRONTIER_EOS_HAS_P2P_HEADER
        if (P2P != nullptr && PeerRequestNotification != EOS_INVALID_NOTIFICATIONID)
        {
            EOS_P2P_RemoveNotifyPeerConnectionRequest(P2P, PeerRequestNotification);
            PeerRequestNotification = EOS_INVALID_NOTIFICATIONID;
        }
#endif
        EpicAccount               = nullptr;
        ProductUser               = nullptr;
        PendingContinuanceToken   = nullptr;
        ConsentElapsedSeconds     = 0.0;
        AttemptingPersistentToken = false;
        RegisteredPeers.clear();
        if (!IdentityJwt.empty())
        {
            ZeroSensitiveBytes(std::span<char>(IdentityJwt.data(), IdentityJwt.size()));
            IdentityJwt.clear();
        }
    }

    void ReleasePlatform() noexcept
    {
        ClearIdentitySessionHandles();
        if (Platform != nullptr)
        {
            EOS_Platform_Release(Platform);
            Platform = nullptr;
        }
        Auth     = nullptr;
        Connect  = nullptr;
        P2P      = nullptr;
        Sessions = nullptr;
        UserInfo = nullptr;
        if (OwnsGlobalRuntime)
        {
            ReleaseEosRuntime();
            OwnsGlobalRuntime = false;
        }
    }

    void RecordIdentityFailure(const char* OperationLabel, EOS_EResult ResultCode) noexcept
    {
        AttemptingPersistentToken = false;
        Owner->IdentityPhase      = EpicIdentityPhase::Failed;
        Owner->RedactedDiagnostic = FormatRedactedEosResult(OperationLabel, ResultCode);
    }

    void IssueAuthLoginRequest(EpicLoginCredentialMethod ActiveMethod) noexcept
    {
        EOS_Auth_Credentials AuthCredentials{};
        AuthCredentials.ApiVersion = EOS_AUTH_CREDENTIALS_API_LATEST;
        if (ActiveMethod == EpicLoginCredentialMethod::PersistentWithPortalFallback)
        {
            // 💡 Desktop PersistentAuth keeps Id and Token null so EOS reads the stored device token without opening a browser
            AuthCredentials.Type      = EOS_ELoginCredentialType::EOS_LCT_PersistentAuth;
            AuthCredentials.Id        = nullptr;
            AuthCredentials.Token     = nullptr;
            AttemptingPersistentToken = true;
            Owner->RedactedDiagnostic = "eos=persistent_auth_login_pending";
        }
        else if (ActiveMethod == EpicLoginCredentialMethod::DeveloperToolEndpoint)
        {
            AuthCredentials.Type      = EOS_ELoginCredentialType::EOS_LCT_Developer;
            AuthCredentials.Id        = Owner->Credentials.DeveloperToolHost.c_str();
            AuthCredentials.Token     = Owner->Credentials.DeveloperCredentialName.c_str();
            AttemptingPersistentToken = false;
            Owner->RedactedDiagnostic = "eos=developer_auth_login_pending";
        }
        else if (ActiveMethod == EpicLoginCredentialMethod::LauncherExchangeCode &&
                 !Owner->Credentials.LauncherExchangeCode.empty())
        {
            AuthCredentials.Type      = EOS_ELoginCredentialType::EOS_LCT_ExchangeCode;
            AuthCredentials.Id        = nullptr;
            AuthCredentials.Token     = Owner->Credentials.LauncherExchangeCode.c_str();
            AttemptingPersistentToken = true;
            Owner->RedactedDiagnostic = "eos=launcher_exchange_code_login_pending";
        }
        else
        {
            AuthCredentials.Type      = EOS_ELoginCredentialType::EOS_LCT_AccountPortal;
            AuthCredentials.Id        = nullptr;
            AuthCredentials.Token     = nullptr;
            AttemptingPersistentToken = false;
            Owner->RedactedDiagnostic = "eos=account_portal_login_pending";
        }

        EOS_Auth_LoginOptions LoginOptions{};
        LoginOptions.ApiVersion  = EOS_AUTH_LOGIN_API_LATEST;
        LoginOptions.Credentials = &AuthCredentials;
        LoginOptions.ScopeFlags  = static_cast<EOS_EAuthScopeFlags>(ConvertToEosScopeMask(Owner->Credentials.RequestedScopeMask));
        Owner->IdentityPhase     = EpicIdentityPhase::AuthPending;
        EOS_Auth_Login(Auth, &LoginOptions, this, ReceiveAuthCallback);
        if (!Owner->Credentials.LauncherExchangeCode.empty())
        {
            ZeroSensitiveBytes(std::span<char>(Owner->Credentials.LauncherExchangeCode.data(), Owner->Credentials.LauncherExchangeCode.size()));
            Owner->Credentials.LauncherExchangeCode.clear();
        }
    }

    static void EOS_CALL ReceiveAuthCallback(const EOS_Auth_LoginCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime            = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        EpicOnlineTransport& Self = *Runtime.Owner;

        if (Completion->ResultCode != EOS_EResult::EOS_Success && Runtime.AttemptingPersistentToken)
        {
            // 💡 Saved token missing or expired on this PC: fall back once to Epic Account Portal
            Runtime.AttemptingPersistentToken = false;
            if (Completion->ResultCode == EOS_EResult::EOS_Canceled)
            {
                Self.IdentityPhase      = EpicIdentityPhase::Failed;
                Self.RedactedDiagnostic = "eos=auth_cancelled_by_user; automatic_retry_disabled";
                return;
            }
            Runtime.IssueAuthLoginRequest(EpicLoginCredentialMethod::AccountPortalInteractive);
            Self.RedactedDiagnostic = "eos=persistent_auth_unavailable; account_portal_login_pending";
            return;
        }

        if (Completion->ResultCode != EOS_EResult::EOS_Success)
        {
            if (Completion->ResultCode == EOS_EResult::EOS_Canceled)
            {
                Runtime.AttemptingPersistentToken = false;
                Self.IdentityPhase                = EpicIdentityPhase::Failed;
                Self.RedactedDiagnostic           = "eos=auth_cancelled_by_user; automatic_retry_disabled";
                return;
            }
            Runtime.RecordIdentityFailure("auth_login_failed", Completion->ResultCode);
            return;
        }

        const EOS_EpicAccountId ChosenAccount = EOS_EpicAccountId_IsValid(Completion->SelectedAccountId) == EOS_TRUE
            ? Completion->SelectedAccountId
            : Completion->LocalUserId;
        if (EOS_EpicAccountId_IsValid(ChosenAccount) != EOS_TRUE)
        {
            Runtime.RecordIdentityFailure("auth_invalid_account_id", EOS_EResult::EOS_InvalidUser);
            return;
        }

        Runtime.AttemptingPersistentToken = false;
        Runtime.EpicAccount               = ChosenAccount;

        EOS_Auth_CopyIdTokenOptions CopyOptions{};
        CopyOptions.ApiVersion      = EOS_AUTH_COPYIDTOKEN_API_LATEST;
        CopyOptions.AccountId       = Runtime.EpicAccount;
        EOS_Auth_IdToken* IdToken   = nullptr;
        const EOS_EResult CopyResult = EOS_Auth_CopyIdToken(Runtime.Auth, &CopyOptions, &IdToken);
        if (CopyResult != EOS_EResult::EOS_Success || IdToken == nullptr || IdToken->JsonWebToken == nullptr)
        {
            if (IdToken != nullptr)
            {
                EOS_Auth_IdToken_Release(IdToken);
            }
            Runtime.RecordIdentityFailure("auth_identity_token_unavailable", CopyResult);
            return;
        }
        if (!Runtime.IdentityJwt.empty())
        {
            ZeroSensitiveBytes(std::span<char>(Runtime.IdentityJwt.data(), Runtime.IdentityJwt.size()));
        }
        Runtime.IdentityJwt.assign(IdToken->JsonWebToken);
        EOS_Auth_IdToken_Release(IdToken);

        EOS_Connect_Credentials ConnectCredentials{};
        ConnectCredentials.ApiVersion = EOS_CONNECT_CREDENTIALS_API_LATEST;
        ConnectCredentials.Type       = EOS_EExternalCredentialType::EOS_ECT_EPIC_ID_TOKEN;
        ConnectCredentials.Token      = Runtime.IdentityJwt.c_str();

        EOS_Connect_LoginOptions ConnectOptions{};
        ConnectOptions.ApiVersion  = EOS_CONNECT_LOGIN_API_LATEST;
        ConnectOptions.Credentials = &ConnectCredentials;
        Self.IdentityPhase         = EpicIdentityPhase::ConnectPending;
        Self.RedactedDiagnostic    = "eos=connect_login_pending";
        EOS_Connect_Login(Runtime.Connect, &ConnectOptions, &Runtime, ReceiveConnectCallback);
    }

    static void EOS_CALL ReceiveDeletePersistentAuthCallback(const EOS_Auth_DeletePersistentAuthCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        Runtime.Owner->RedactedDiagnostic = (Completion->ResultCode == EOS_EResult::EOS_Success)
            ? "eos=persistent_auth_revoked"
            : FormatRedactedEosResult("persistent_auth_revoke_failed", Completion->ResultCode);
    }

    static void EOS_CALL ReceiveConnectCallback(const EOS_Connect_LoginCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime             = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        EpicOnlineTransport& Self = *Runtime.Owner;

        if (Completion->ResultCode == EOS_EResult::EOS_InvalidUser && Completion->ContinuanceToken != nullptr)
        {
            if (Self.Credentials.ExplicitCreationOptIn)
            {
                EOS_Connect_CreateUserOptions CreateOptions{};
                CreateOptions.ApiVersion       = EOS_CONNECT_CREATEUSER_API_LATEST;
                CreateOptions.ContinuanceToken = Completion->ContinuanceToken;
                Self.IdentityPhase             = EpicIdentityPhase::ConnectPending;
                Self.RedactedDiagnostic        = "eos=product_user_creation_pending";
                EOS_Connect_CreateUser(Runtime.Connect, &CreateOptions, &Runtime, ReceiveCreateProductUserCallback);
                return;
            }
            Runtime.PendingContinuanceToken = Completion->ContinuanceToken;
            Runtime.ConsentElapsedSeconds   = 0.0;
            Self.IdentityPhase              = EpicIdentityPhase::ProductUserConsentRequired;
            Self.RedactedDiagnostic         = "eos=product_user_creation_requires_explicit_consent";
            return;
        }

        if (Completion->ResultCode != EOS_EResult::EOS_Success || EOS_ProductUserId_IsValid(Completion->LocalUserId) != EOS_TRUE)
        {
            Runtime.RecordIdentityFailure("connect_login_failed", Completion->ResultCode);
            return;
        }
        Runtime.FinalizeAuthenticatedProductUser(Completion->LocalUserId);
    }

    static void EOS_CALL ReceiveCreateProductUserCallback(const EOS_Connect_CreateUserCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        if (Completion->ResultCode != EOS_EResult::EOS_Success || EOS_ProductUserId_IsValid(Completion->LocalUserId) != EOS_TRUE)
        {
            Runtime.RecordIdentityFailure("connect_create_user_failed", Completion->ResultCode);
            return;
        }
        Runtime.FinalizeAuthenticatedProductUser(Completion->LocalUserId);
    }

    void FinalizeAuthenticatedProductUser(EOS_ProductUserId VerifiedUser)
    {
        ProductUser = VerifiedUser;
        std::array<char, 128> ProductUserText{};
        int32_t BufferLength = static_cast<int32_t>(ProductUserText.size());
        if (EOS_ProductUserId_ToString(ProductUser, ProductUserText.data(), &BufferLength) != EOS_EResult::EOS_Success)
        {
            RecordIdentityFailure("connect_product_user_id_conversion_failed", EOS_EResult::EOS_UnexpectedError);
            return;
        }
        PendingContinuanceToken       = nullptr;
        Owner->ProductUserIdentifier.assign(ProductUserText.data());
        Owner->IdentityPhase          = EpicIdentityPhase::Authenticated;
        Owner->RedactedDiagnostic     = "eos=authenticated; identity_token=redacted";
        (void)Owner->RefreshSignedInProfileReading();
    }

    static void EOS_CALL ReceiveUserInfoCallback(const EOS_UserInfo_QueryUserInfoCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime             = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        EpicOnlineTransport& Self = *Runtime.Owner;
        Self.SignedInProfile.QueryPending = false;

        // 💡 Profile lookup is informational only; failure never downgrades Authenticated identity
        if (Completion->ResultCode != EOS_EResult::EOS_Success ||
            Runtime.UserInfo == nullptr ||
            Runtime.EpicAccount == nullptr ||
            Completion->TargetUserId != Runtime.EpicAccount)
        {
            return;
        }

        EOS_UserInfo_CopyUserInfoOptions CopyOptions{};
        CopyOptions.ApiVersion   = EOS_USERINFO_COPYUSERINFO_API_LATEST;
        CopyOptions.LocalUserId  = Runtime.EpicAccount;
        CopyOptions.TargetUserId = Runtime.EpicAccount;
        EOS_UserInfo* Retrieved  = nullptr;
        if (EOS_UserInfo_CopyUserInfo(Runtime.UserInfo, &CopyOptions, &Retrieved) == EOS_EResult::EOS_Success && Retrieved != nullptr)
        {
            const char* ChosenName = (Retrieved->DisplayNameSanitized != nullptr && Retrieved->DisplayNameSanitized[0] != '\0')
                ? Retrieved->DisplayNameSanitized
                : Retrieved->DisplayName;
            Self.SignedInProfile.SanitizedDisplayName = (ChosenName != nullptr) ? ChosenName : "";
            Self.SignedInProfile.IsoCountryCode       = (Retrieved->Country != nullptr) ? Retrieved->Country : "";
            Self.SignedInProfile.PreferredLanguageTag = (Retrieved->PreferredLanguage != nullptr) ? Retrieved->PreferredLanguage : "";
            Self.SignedInProfile.ReadingAvailable     = true;
            EOS_UserInfo_Release(Retrieved);
        }
    }

#if FRONTIER_EOS_HAS_P2P_HEADER
    static void EOS_CALL ReceivePeerConnectionRequest(const EOS_P2P_OnIncomingConnectionRequestInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr || Completion->SocketId == nullptr)
        {
            return;
        }
        auto& Runtime = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        if (Runtime.P2P == nullptr || Runtime.ProductUser == nullptr || Completion->LocalUserId != Runtime.ProductUser)
        {
            return;
        }
        const bool KnownEndpoint = std::any_of(Runtime.RegisteredPeers.begin(), Runtime.RegisteredPeers.end(), [Completion](const auto& Entry)
        {
            return Entry.second == Completion->RemoteUserId;
        });
        if (!KnownEndpoint)
        {
            return;
        }
        EOS_P2P_AcceptConnectionOptions AcceptOptions{};
        AcceptOptions.ApiVersion   = EOS_P2P_ACCEPTCONNECTION_API_LATEST;
        AcceptOptions.LocalUserId  = Runtime.ProductUser;
        AcceptOptions.RemoteUserId = Completion->RemoteUserId;
        AcceptOptions.SocketId     = Completion->SocketId;
        (void)EOS_P2P_AcceptConnection(Runtime.P2P, &AcceptOptions);
    }
#endif

    static void EOS_CALL ReceiveSessionUpdatedCallback(const EOS_Sessions_UpdateSessionCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        if (Completion->ResultCode != EOS_EResult::EOS_Success)
        {
            Runtime.Owner->SessionPhase       = EpicSessionPhase::Failed;
            Runtime.Owner->RedactedDiagnostic = FormatRedactedEosResult("session_create_failed", Completion->ResultCode);
            return;
        }
        Runtime.Owner->SessionPhase = EpicSessionPhase::Ready;
        if (Completion->SessionName != nullptr)
        {
            Runtime.Owner->ActiveSessionName = Completion->SessionName;
        }
        Runtime.Owner->RedactedDiagnostic = "eos=session_ready";
    }

    static void EOS_CALL ReceiveSessionStartedCallback(const EOS_Sessions_StartSessionCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        if (Completion->ResultCode != EOS_EResult::EOS_Success)
        {
            Runtime.Owner->SessionPhase       = EpicSessionPhase::Ready;
            Runtime.Owner->RedactedDiagnostic = FormatRedactedEosResult("session_start_failed", Completion->ResultCode);
            return;
        }
        Runtime.Owner->SessionPhase       = EpicSessionPhase::Active;
        Runtime.Owner->RedactedDiagnostic = "eos=session_started";
    }

    static void EOS_CALL ReceiveSearchCompleteCallback(const EOS_SessionSearch_FindCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime            = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        Runtime.SearchInProgress = false;
        if (Completion->ResultCode != EOS_EResult::EOS_Success || Runtime.SearchHandle == nullptr)
        {
            Runtime.Owner->SessionPhase             = EpicSessionPhase::Failed;
            Runtime.Owner->SessionSearchResultCount = 0u;
            Runtime.Owner->SessionSearchResults.clear();
            Runtime.Owner->RedactedDiagnostic       = FormatRedactedEosResult("session_search_failed", Completion->ResultCode);
            return;
        }
        EOS_SessionSearch_GetSearchResultCountOptions CountOptions{};
        CountOptions.ApiVersion                 = EOS_SESSIONSEARCH_GETSEARCHRESULTCOUNT_API_LATEST;
        Runtime.Owner->SessionSearchResultCount = EOS_SessionSearch_GetSearchResultCount(Runtime.SearchHandle, &CountOptions);
        Runtime.Owner->SessionSearchResults.clear();
        for (uint32_t Index = 0u; Index < Runtime.Owner->SessionSearchResultCount; ++Index)
        {
            EOS_SessionSearch_CopySearchResultByIndexOptions CopyOptions{};
            CopyOptions.ApiVersion   = EOS_SESSIONSEARCH_COPYSEARCHRESULTBYINDEX_API_LATEST;
            CopyOptions.SessionIndex = Index;
            EOS_HSessionDetails Details = nullptr;
            if (EOS_SessionSearch_CopySearchResultByIndex(Runtime.SearchHandle, &CopyOptions, &Details) != EOS_EResult::EOS_Success ||
                Details == nullptr)
            {
                continue;
            }
            EpicLobbySearchEntry Entry{};
            Entry.ResultIndex = Index;

            EOS_SessionDetails_CopyInfoOptions InfoOptions{};
            InfoOptions.ApiVersion = EOS_SESSIONDETAILS_COPYINFO_API_LATEST;
            EOS_SessionDetails_Info* Info = nullptr;
            if (EOS_SessionDetails_CopyInfo(Details, &InfoOptions, &Info) == EOS_EResult::EOS_Success && Info != nullptr)
            {
                if (Info->SessionId != nullptr) Entry.SessionId = Info->SessionId;
                Entry.OpenPublicConnections = Info->NumOpenPublicConnections;
                if (Info->Settings != nullptr)
                {
                    if (Info->Settings->BucketId != nullptr) Entry.BucketId = Info->Settings->BucketId;
                    Entry.MaxPublicConnections = Info->Settings->NumPublicConnections;
                    Entry.AllowJoinInProgress  = (Info->Settings->bAllowJoinInProgress == EOS_TRUE);
                }
                EOS_SessionDetails_Info_Release(Info);
            }

            auto ReadStrAttr = [&](const char* Key, std::string& Out)
            {
                EOS_SessionDetails_CopySessionAttributeByKeyOptions AttrOptions{};
                AttrOptions.ApiVersion = EOS_SESSIONDETAILS_COPYSESSIONATTRIBUTEBYKEY_API_LATEST;
                AttrOptions.AttrKey    = Key;
                EOS_SessionDetails_Attribute* Attr = nullptr;
                if (EOS_SessionDetails_CopySessionAttributeByKey(Details, &AttrOptions, &Attr) == EOS_EResult::EOS_Success &&
                    Attr != nullptr)
                {
                    if (Attr->Data != nullptr &&
                        Attr->Data->ValueType == EOS_ESessionAttributeType::EOS_AT_STRING &&
                        Attr->Data->Value.AsUtf8 != nullptr)
                    {
                        Out = Attr->Data->Value.AsUtf8;
                    }
                    EOS_SessionDetails_Attribute_Release(Attr);
                }
            };
            ReadStrAttr("frontier_name", Entry.SessionName);
            ReadStrAttr("frontier_host", Entry.HostDisplayName);
            ReadStrAttr("frontier_map",  Entry.MapName);
            ReadStrAttr("frontier_mode", Entry.ModeName);
            if (Entry.SessionName.empty()) Entry.SessionName = Entry.SessionId;

            EOS_SessionDetails_Release(Details);
            Runtime.Owner->SessionSearchResults.push_back(std::move(Entry));
        }
        Runtime.Owner->SessionPhase             = EpicSessionPhase::Searching;
        Runtime.Owner->RedactedDiagnostic       = "eos=session_search_complete";
    }

    static void EOS_CALL ReceiveSessionJoinedCallback(const EOS_Sessions_JoinSessionCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        Runtime.ReleaseSearch();
        if (Completion->ResultCode != EOS_EResult::EOS_Success)
        {
            Runtime.Owner->ActiveSessionName.clear();
            Runtime.Owner->SessionPhase       = EpicSessionPhase::Failed;
            Runtime.Owner->RedactedDiagnostic = FormatRedactedEosResult("session_join_failed", Completion->ResultCode);
            return;
        }
        Runtime.Owner->SessionPhase       = EpicSessionPhase::Active;
        Runtime.Owner->RedactedDiagnostic = "eos=session_joined";
    }

    static void EOS_CALL ReceiveSessionEndedCallback(const EOS_Sessions_EndSessionCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        if (Completion->ResultCode != EOS_EResult::EOS_Success)
        {
            Runtime.Owner->SessionPhase       = EpicSessionPhase::Failed;
            Runtime.Owner->RedactedDiagnostic = FormatRedactedEosResult("session_end_failed", Completion->ResultCode);
            return;
        }
        EOS_Sessions_DestroySessionOptions DestroyOptions{};
        DestroyOptions.ApiVersion  = EOS_SESSIONS_DESTROYSESSION_API_LATEST;
        DestroyOptions.SessionName = Runtime.Owner->ActiveSessionName.c_str();
        Runtime.Owner->SessionPhase = EpicSessionPhase::Leaving;
        EOS_Sessions_DestroySession(Runtime.Sessions, &DestroyOptions, &Runtime, ReceiveSessionDestroyedCallback);
    }

    static void EOS_CALL ReceiveSessionDestroyedCallback(const EOS_Sessions_DestroySessionCallbackInfo* Completion)
    {
        if (Completion == nullptr || Completion->ClientData == nullptr ||
            EOS_EResult_IsOperationComplete(Completion->ResultCode) != EOS_TRUE)
        {
            return;
        }
        auto& Runtime = *static_cast<SdkRuntimeInstance*>(Completion->ClientData);
        if (Completion->ResultCode != EOS_EResult::EOS_Success)
        {
            Runtime.Owner->SessionPhase       = EpicSessionPhase::Failed;
            Runtime.Owner->RedactedDiagnostic = FormatRedactedEosResult("session_destroy_failed", Completion->ResultCode);
            return;
        }
        Runtime.Owner->ActiveSessionName.clear();
        Runtime.Owner->SessionPhase       = EpicSessionPhase::None;
        Runtime.Owner->RedactedDiagnostic = "eos=session_closed";
    }
};

//------------------------------------------------------------------------------------------------------------------------
//                                           LIFECYCLE & CREDENTIAL CONFIGURATION
//------------------------------------------------------------------------------------------------------------------------

EpicOnlineTransport::EpicOnlineTransport() : Sdk(std::make_unique<SdkRuntimeInstance>())
{
    Sdk->Owner             = this;
    Sdk->Socket.ApiVersion = EOS_P2P_SOCKETID_API_LATEST;
    constexpr char SocketName[] = "FrontierNet";
    std::memcpy(Sdk->Socket.SocketName, SocketName, sizeof(SocketName));
}

EpicOnlineTransport::~EpicOnlineTransport() noexcept
{
    CloseChannel();
    SignOut();
    ScrubSensitiveCredentials();
}

bool EpicOnlineTransport::QuerySdkCompiled() noexcept
{
    return true;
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
    SignOut();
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
        RedactedDiagnostic = "eos=configuration_rejected";
        return false;
    }

    Credentials        = Candidate;
    CredentialsValid   = true;
    IdentityPhase      = EpicIdentityPhase::Unconfigured;
    RedactedDiagnostic = "eos=credentials_configured; authentication_not_attempted";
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
    Mapped.LauncherExchangeCode    = Specification.LauncherExchangeCode;
    Mapped.LoginMethod             = Specification.LoginMethod;
    Mapped.ExplicitCreationOptIn   = Specification.ExplicitCreationOptIn;
    const bool ConfiguredOk        = ConfigureCredentials(Mapped);
    for (std::string* TempSecret : {
        &Mapped.ClientSecret,
        &Mapped.EncryptionHexKey,
        &Mapped.DeveloperCredentialName,
        &Mapped.LauncherExchangeCode
    })
    {
        if (!TempSecret->empty())
        {
            ZeroSensitiveBytes(std::span<char>(TempSecret->data(), TempSecret->size()));
            TempSecret->clear();
        }
    }
    return ConfiguredOk;
}

bool EpicOnlineTransport::InitializeSdk() noexcept
{
    if (Sdk && Sdk->Platform != nullptr)
    {
        return true;
    }
    if (!CredentialsValid || Credentials.ClientIdentifier.empty() || Credentials.ClientSecret.empty() || !QuerySdkCompiled())
    {
        return false;
    }
    if (!AcquireEosRuntime(Credentials))
    {
        IdentityPhase      = EpicIdentityPhase::Failed;
        RedactedDiagnostic = "eos=initialize_failed";
        return false;
    }
    Sdk->OwnsGlobalRuntime = true;

    std::string ResolvedStorageDirectory = Credentials.PersistentStorageDirectory;
    if (ResolvedStorageDirectory.empty() && !Credentials.EncryptionHexKey.empty())
    {
        ResolvedStorageDirectory = ResolveDefaultStorageDirectoryUtf8();
    }

    EOS_Platform_Options Options{};
    Options.ApiVersion                     = EOS_PLATFORM_OPTIONS_API_LATEST;
    Options.ProductId                      = Credentials.ProductIdentifier.c_str();
    Options.SandboxId                      = Credentials.SandboxIdentifier.c_str();
    Options.DeploymentId                   = Credentials.DeploymentIdentifier.c_str();
    Options.ClientCredentials.ClientId     = Credentials.ClientIdentifier.c_str();
    Options.ClientCredentials.ClientSecret = Credentials.ClientSecret.c_str();
    Options.bIsServer                      = EOS_FALSE;
    Options.CacheDirectory                 = ResolvedStorageDirectory.empty() ? nullptr : ResolvedStorageDirectory.c_str();
    Options.EncryptionKey                  = (!Credentials.EncryptionHexKey.empty() && Options.CacheDirectory != nullptr)
                                                 ? Credentials.EncryptionHexKey.c_str()
                                                 : nullptr;

    CapturedPlatformDiagnosticMask.store(0u, std::memory_order_relaxed);
    CapturePlatformDiagnosticsActive.store(true, std::memory_order_relaxed);
    Sdk->Platform = EOS_Platform_Create(&Options);
    CapturePlatformDiagnosticsActive.store(false, std::memory_order_relaxed);

    // 🔴 Scrub ClientSecret and EncryptionHexKey from process memory immediately after EOS_Platform_Create
    for (std::string* SecretField : { &Credentials.ClientSecret, &Credentials.EncryptionHexKey })
    {
        if (!SecretField->empty())
        {
            ZeroSensitiveBytes(std::span<char>(SecretField->data(), SecretField->size()));
            SecretField->clear();
        }
    }

    if (Sdk->Platform == nullptr)
    {
        const uint32_t ClassifiedBits = CapturedPlatformDiagnosticMask.load(std::memory_order_relaxed);
        Sdk->ReleasePlatform();
        CredentialsValid   = false;
        IdentityPhase      = EpicIdentityPhase::Failed;
        RedactedDiagnostic = FormatPlatformRefusalDiagnostic(ClassifiedBits);
        return false;
    }

    Sdk->Auth     = EOS_Platform_GetAuthInterface(Sdk->Platform);
    Sdk->Connect  = EOS_Platform_GetConnectInterface(Sdk->Platform);
#if FRONTIER_EOS_HAS_P2P_HEADER
    Sdk->P2P      = EOS_Platform_GetP2PInterface(Sdk->Platform);
#endif
    Sdk->Sessions = EOS_Platform_GetSessionsInterface(Sdk->Platform);
    Sdk->UserInfo = EOS_Platform_GetUserInfoInterface(Sdk->Platform);
    if (Sdk->Auth == nullptr || Sdk->Connect == nullptr || Sdk->Sessions == nullptr)
    {
        Sdk->ReleasePlatform();
        CredentialsValid   = false;
        IdentityPhase      = EpicIdentityPhase::Failed;
        RedactedDiagnostic = "eos=required_interface_unavailable";
        return false;
    }

    IdentityPhase      = EpicIdentityPhase::PlatformReady;
    RedactedDiagnostic = "eos=platform_ready; player_authentication_not_attempted";
    return true;
}

bool EpicOnlineTransport::BeginEpicAuthentication() noexcept
{
    if (!InitializeSdk() ||
        IdentityPhase == EpicIdentityPhase::AuthPending ||
        IdentityPhase == EpicIdentityPhase::ConnectPending)
    {
        return false;
    }
    ClearSignedInProfileReading();
    Sdk->IssueAuthLoginRequest(Credentials.LoginMethod);
    return true;
}

bool EpicOnlineTransport::BeginEpicAccountPortalLogin() noexcept
{
    if (!InitializeSdk() ||
        IdentityPhase == EpicIdentityPhase::AuthPending ||
        IdentityPhase == EpicIdentityPhase::ConnectPending)
    {
        return false;
    }
    ClearSignedInProfileReading();
    Sdk->IssueAuthLoginRequest(EpicLoginCredentialMethod::AccountPortalInteractive);
    return true;
}

bool EpicOnlineTransport::BeginEpicExchangeCodeLogin(std::string_view OneTimeExchangeCode)
{
    if (OneTimeExchangeCode.empty() || OneTimeExchangeCode.size() > 512u ||
        !InitializeSdk() ||
        IdentityPhase == EpicIdentityPhase::AuthPending ||
        IdentityPhase == EpicIdentityPhase::ConnectPending)
    {
        return false;
    }
    if (!Credentials.LauncherExchangeCode.empty())
    {
        ZeroSensitiveBytes(std::span<char>(Credentials.LauncherExchangeCode.data(), Credentials.LauncherExchangeCode.size()));
    }
    Credentials.LauncherExchangeCode.assign(OneTimeExchangeCode.data(), OneTimeExchangeCode.size());
    ClearSignedInProfileReading();
    Sdk->IssueAuthLoginRequest(EpicLoginCredentialMethod::LauncherExchangeCode);
    return true;
}

bool EpicOnlineTransport::ResolveProductUserConsent(bool CreateNewProductUser) noexcept
{
    if (IdentityPhase != EpicIdentityPhase::ProductUserConsentRequired ||
        Sdk->PendingContinuanceToken == nullptr ||
        Sdk->ConsentElapsedSeconds >= ContinuanceApprovalTimeoutSeconds)
    {
        return false;
    }
    EOS_ContinuanceToken Token   = Sdk->PendingContinuanceToken;
    Sdk->PendingContinuanceToken = nullptr;
    if (!CreateNewProductUser)
    {
        IdentityPhase      = EpicIdentityPhase::Failed;
        RedactedDiagnostic = "eos=product_user_creation_declined";
        return true;
    }
    EOS_Connect_CreateUserOptions Options{};
    Options.ApiVersion       = EOS_CONNECT_CREATEUSER_API_LATEST;
    Options.ContinuanceToken = Token;
    IdentityPhase            = EpicIdentityPhase::ConnectPending;
    RedactedDiagnostic       = "eos=product_user_creation_pending";
    EOS_Connect_CreateUser(Sdk->Connect, &Options, Sdk.get(), SdkRuntimeInstance::ReceiveCreateProductUserCallback);
    return true;
}

bool EpicOnlineTransport::RevokePersistentAuthentication() noexcept
{
    if (!Sdk || Sdk->Auth == nullptr)
    {
        return false;
    }
    EOS_Auth_DeletePersistentAuthOptions Options{};
    Options.ApiVersion   = EOS_AUTH_DELETEPERSISTENTAUTH_API_LATEST;
    Options.RefreshToken = nullptr;
    RedactedDiagnostic   = "eos=persistent_auth_revoke_pending";
    EOS_Auth_DeletePersistentAuth(Sdk->Auth, &Options, Sdk.get(), SdkRuntimeInstance::ReceiveDeletePersistentAuthCallback);
    return true;
}

bool EpicOnlineTransport::RefreshSignedInProfileReading() noexcept
{
    if (!Sdk || Sdk->UserInfo == nullptr || Sdk->EpicAccount == nullptr || IdentityPhase != EpicIdentityPhase::Authenticated)
    {
        return false;
    }
    if (SignedInProfile.QueryPending)
    {
        return true;
    }
    EOS_UserInfo_QueryUserInfoOptions QueryOptions{};
    QueryOptions.ApiVersion   = EOS_USERINFO_QUERYUSERINFO_API_LATEST;
    QueryOptions.LocalUserId  = Sdk->EpicAccount;
    QueryOptions.TargetUserId = Sdk->EpicAccount;
    SignedInProfile.QueryPending = true;
    EOS_UserInfo_QueryUserInfo(Sdk->UserInfo, &QueryOptions, Sdk.get(), SdkRuntimeInstance::ReceiveUserInfoCallback);
    return true;
}

void EpicOnlineTransport::SignOut() noexcept
{
    CloseChannel();
    ClearSignedInProfileReading();
    if (!SimulatedIdentityJwt.empty())
    {
        ZeroSensitiveBytes(std::span<char>(SimulatedIdentityJwt.data(), SimulatedIdentityJwt.size()));
        SimulatedIdentityJwt.clear();
    }
    if (Sdk)
    {
        Sdk->ClearIdentitySessionHandles();
    }
    ProductUserIdentifier.clear();
    ActiveSessionName.clear();
    SessionSearchResultCount = 0u;
    SessionPhase             = EpicSessionPhase::None;
    const bool PlatformAlive = (Sdk && Sdk->Platform != nullptr);
    IdentityPhase            = PlatformAlive ? EpicIdentityPhase::PlatformReady
                                             : (CredentialsValid ? EpicIdentityPhase::Unconfigured : EpicIdentityPhase::Unconfigured);
    if (PlatformAlive)
    {
        RedactedDiagnostic = "eos=signed_out; platform_ready";
    }
}

std::string EpicOnlineTransport::CopyEpicIdentityJwt() const
{
    if (SimulatedBridge != nullptr && !SimulatedIdentityJwt.empty())
    {
        return SimulatedIdentityJwt;
    }
    return Sdk ? Sdk->IdentityJwt : std::string{};
}

bool EpicOnlineTransport::RegisterPeer(uint32_t EndpointIdentifier, std::string_view RemoteProductUserText)
{
    if (EndpointIdentifier == 0u || RemoteProductUserText.empty() || !Sdk || Sdk->ProductUser == nullptr)
    {
        return false;
    }
    const std::string NullTerminated(RemoteProductUserText);
    const EOS_ProductUserId RemoteUser = EOS_ProductUserId_FromString(NullTerminated.c_str());
    if (EOS_ProductUserId_IsValid(RemoteUser) != EOS_TRUE)
    {
        return false;
    }
    Sdk->RegisteredPeers[EndpointIdentifier] = RemoteUser;
    return true;
}

void EpicOnlineTransport::UnregisterPeer(uint32_t EndpointIdentifier) noexcept
{
    if (Sdk)
    {
        Sdk->RegisteredPeers.erase(EndpointIdentifier);
    }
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
    IdentityPhase                        = EpicIdentityPhase::Authenticated;
    RedactedDiagnostic                   = "eos=simulated_authenticated";
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           MATCH SESSION LIFECYCLE OPERATIONS
//------------------------------------------------------------------------------------------------------------------------

bool EpicOnlineTransport::CreateMatchSession(std::string_view Name, std::string_view Bucket, uint32_t MaxPlayers) noexcept
{
    return CreateMatchSessionWithMetadata(Name, Bucket, MaxPlayers, "Cyclorama", "Free Roam");
}

bool EpicOnlineTransport::CreateMatchSessionWithMetadata(
    std::string_view Name,
    std::string_view Bucket,
    uint32_t         MaxPlayers,
    std::string_view MapName,
    std::string_view ModeName) noexcept
{
    if (IdentityPhase != EpicIdentityPhase::Authenticated || Sdk->Sessions == nullptr || Name.empty() || Bucket.empty() ||
        Name.size() > 64u || Bucket.size() > 64u || MaxPlayers < 2u || MaxPlayers > 100u ||
        SessionPhase == EpicSessionPhase::Creating || SessionPhase == EpicSessionPhase::Ready ||
        SessionPhase == EpicSessionPhase::Starting || SessionPhase == EpicSessionPhase::Joining ||
        SessionPhase == EpicSessionPhase::Active   || SessionPhase == EpicSessionPhase::Leaving)
    {
        return false;
    }
    const std::string SessionName(Name);
    const std::string BucketId(Bucket);
    const std::string MapStr(MapName.empty() ? "Cyclorama" : MapName);
    const std::string ModeStr(ModeName.empty() ? "Free Roam" : ModeName);
    const std::string HostStr(!SignedInProfile.SanitizedDisplayName.empty() ? SignedInProfile.SanitizedDisplayName : "Driver");

    EOS_Sessions_CreateSessionModificationOptions CreateOptions{};
    CreateOptions.ApiVersion       = EOS_SESSIONS_CREATESESSIONMODIFICATION_API_LATEST;
    CreateOptions.SessionName      = SessionName.c_str();
    CreateOptions.BucketId         = BucketId.c_str();
    CreateOptions.MaxPlayers       = MaxPlayers;
    CreateOptions.LocalUserId      = Sdk->ProductUser;
    CreateOptions.bPresenceEnabled = EOS_FALSE;

    EOS_HSessionModification Modification = nullptr;
    if (EOS_Sessions_CreateSessionModification(Sdk->Sessions, &CreateOptions, &Modification) != EOS_EResult::EOS_Success || Modification == nullptr)
    {
        return false;
    }

    EOS_SessionModification_SetPermissionLevelOptions Permission{};
    Permission.ApiVersion      = EOS_SESSIONMODIFICATION_SETPERMISSIONLEVEL_API_LATEST;
    Permission.PermissionLevel = EOS_EOnlineSessionPermissionLevel::EOS_OSPF_PublicAdvertised;
    const EOS_EResult PermissionResult = EOS_SessionModification_SetPermissionLevel(Modification, &Permission);

    EOS_SessionModification_SetJoinInProgressAllowedOptions JoinOptions{};
    JoinOptions.ApiVersion           = EOS_SESSIONMODIFICATION_SETJOININPROGRESSALLOWED_API_LATEST;
    JoinOptions.bAllowJoinInProgress = EOS_TRUE;
    const EOS_EResult JoinResult = (PermissionResult == EOS_EResult::EOS_Success)
        ? EOS_SessionModification_SetJoinInProgressAllowed(Modification, &JoinOptions)
        : PermissionResult;
    if (JoinResult != EOS_EResult::EOS_Success)
    {
        EOS_SessionModification_Release(Modification);
        return false;
    }

    auto AddStrAttr = [&](const char* Key, const std::string& Val) -> bool
    {
        EOS_Sessions_AttributeData Attr{};
        Attr.ApiVersion   = EOS_SESSIONS_ATTRIBUTEDATA_API_LATEST;
        Attr.Key          = Key;
        Attr.ValueType    = EOS_ESessionAttributeType::EOS_AT_STRING;
        Attr.Value.AsUtf8 = Val.c_str();

        EOS_SessionModification_AddAttributeOptions AttrOpts{};
        AttrOpts.ApiVersion        = EOS_SESSIONMODIFICATION_ADDATTRIBUTE_API_LATEST;
        AttrOpts.SessionAttribute  = &Attr;
        AttrOpts.AdvertisementType = EOS_ESessionAttributeAdvertisementType::EOS_SAAT_Advertise;
        return EOS_SessionModification_AddAttribute(Modification, &AttrOpts) == EOS_EResult::EOS_Success;
    };
    if (!AddStrAttr("frontier_bucket", BucketId) ||
        !AddStrAttr("frontier_name", SessionName) ||
        !AddStrAttr("frontier_host", HostStr) ||
        !AddStrAttr("frontier_map", MapStr) ||
        !AddStrAttr("frontier_mode", ModeStr))
    {
        EOS_SessionModification_Release(Modification);
        return false;
    }

    ActiveSessionName = SessionName;
    EOS_Sessions_UpdateSessionOptions UpdateOptions{};
    UpdateOptions.ApiVersion                = EOS_SESSIONS_UPDATESESSION_API_LATEST;
    UpdateOptions.SessionModificationHandle = Modification;
    SessionPhase                            = EpicSessionPhase::Creating;
    RedactedDiagnostic                      = "eos=session_create_pending";
    EOS_Sessions_UpdateSession(Sdk->Sessions, &UpdateOptions, Sdk.get(), SdkRuntimeInstance::ReceiveSessionUpdatedCallback);
    EOS_SessionModification_Release(Modification);
    return true;
}

bool EpicOnlineTransport::StartMatchSession() noexcept
{
    if (IdentityPhase != EpicIdentityPhase::Authenticated || SessionPhase != EpicSessionPhase::Ready ||
        ActiveSessionName.empty() || Sdk->Sessions == nullptr)
    {
        return false;
    }
    EOS_Sessions_StartSessionOptions Options{};
    Options.ApiVersion  = EOS_SESSIONS_STARTSESSION_API_LATEST;
    Options.SessionName = ActiveSessionName.c_str();
    SessionPhase        = EpicSessionPhase::Starting;
    RedactedDiagnostic  = "eos=session_start_pending";
    EOS_Sessions_StartSession(Sdk->Sessions, &Options, Sdk.get(), SdkRuntimeInstance::ReceiveSessionStartedCallback);
    return true;
}

bool EpicOnlineTransport::SearchMatchSessions(std::string_view BucketIdentifier, uint32_t MaxResults) noexcept
{
    if (IdentityPhase != EpicIdentityPhase::Authenticated || Sdk->Sessions == nullptr || BucketIdentifier.empty() ||
        MaxResults == 0u || MaxResults > 64u || Sdk->SearchInProgress || SessionPhase == EpicSessionPhase::Creating ||
        SessionPhase == EpicSessionPhase::Joining || SessionPhase == EpicSessionPhase::Leaving)
    {
        return false;
    }
    Sdk->ReleaseSearch();
    SessionSearchResultCount = 0u;
    SessionSearchResults.clear();

    EOS_Sessions_CreateSessionSearchOptions CreateOptions{};
    CreateOptions.ApiVersion       = EOS_SESSIONS_CREATESESSIONSEARCH_API_LATEST;
    CreateOptions.MaxSearchResults = MaxResults;
    if (EOS_Sessions_CreateSessionSearch(Sdk->Sessions, &CreateOptions, &Sdk->SearchHandle) != EOS_EResult::EOS_Success ||
        Sdk->SearchHandle == nullptr)
    {
        return false;
    }

    const std::string Bucket(BucketIdentifier);
    EOS_Sessions_AttributeData Attribute{};
    Attribute.ApiVersion   = EOS_SESSIONS_ATTRIBUTEDATA_API_LATEST;
    Attribute.Key          = "frontier_bucket";
    Attribute.ValueType    = EOS_ESessionAttributeType::EOS_AT_STRING;
    Attribute.Value.AsUtf8 = Bucket.c_str();

    EOS_SessionSearch_SetParameterOptions Parameter{};
    Parameter.ApiVersion   = EOS_SESSIONSEARCH_SETPARAMETER_API_LATEST;
    Parameter.Parameter    = &Attribute;
    Parameter.ComparisonOp = EOS_EComparisonOp::EOS_CO_EQUAL;
    if (EOS_SessionSearch_SetParameter(Sdk->SearchHandle, &Parameter) != EOS_EResult::EOS_Success)
    {
        Sdk->ReleaseSearch();
        return false;
    }

    EOS_SessionSearch_FindOptions FindOptions{};
    FindOptions.ApiVersion  = EOS_SESSIONSEARCH_FIND_API_LATEST;
    FindOptions.LocalUserId = Sdk->ProductUser;
    SessionPhase            = EpicSessionPhase::Searching;
    Sdk->SearchInProgress   = true;
    RedactedDiagnostic      = "eos=session_search_pending";
    EOS_SessionSearch_Find(Sdk->SearchHandle, &FindOptions, Sdk.get(), SdkRuntimeInstance::ReceiveSearchCompleteCallback);
    return true;
}

bool EpicOnlineTransport::JoinMatchSession(uint32_t SearchResultIndex, std::string_view LocalSessionName) noexcept
{
    if (IdentityPhase != EpicIdentityPhase::Authenticated || Sdk->Sessions == nullptr || Sdk->SearchHandle == nullptr ||
        SearchResultIndex >= SessionSearchResultCount || LocalSessionName.empty() || LocalSessionName.size() > 64u ||
        SessionPhase != EpicSessionPhase::Searching)
    {
        return false;
    }
    EOS_SessionSearch_CopySearchResultByIndexOptions CopyOptions{};
    CopyOptions.ApiVersion   = EOS_SESSIONSEARCH_COPYSEARCHRESULTBYINDEX_API_LATEST;
    CopyOptions.SessionIndex = SearchResultIndex;
    if (EOS_SessionSearch_CopySearchResultByIndex(Sdk->SearchHandle, &CopyOptions, &Sdk->PendingSessionDetails) != EOS_EResult::EOS_Success ||
        Sdk->PendingSessionDetails == nullptr)
    {
        return false;
    }
    const std::string LocalName(LocalSessionName);
    EOS_Sessions_JoinSessionOptions JoinOptions{};
    JoinOptions.ApiVersion       = EOS_SESSIONS_JOINSESSION_API_LATEST;
    JoinOptions.SessionName      = LocalName.c_str();
    JoinOptions.SessionHandle    = Sdk->PendingSessionDetails;
    JoinOptions.LocalUserId      = Sdk->ProductUser;
    JoinOptions.bPresenceEnabled = EOS_FALSE;
    ActiveSessionName            = LocalName;
    SessionPhase                 = EpicSessionPhase::Joining;
    RedactedDiagnostic           = "eos=session_join_pending";
    EOS_Sessions_JoinSession(Sdk->Sessions, &JoinOptions, Sdk.get(), SdkRuntimeInstance::ReceiveSessionJoinedCallback);
    return true;
}

bool EpicOnlineTransport::LeaveMatchSession() noexcept
{
    if ((SessionPhase != EpicSessionPhase::Active && SessionPhase != EpicSessionPhase::Ready) ||
        ActiveSessionName.empty() || Sdk->Sessions == nullptr)
    {
        return false;
    }
    const bool PreStartReady = (SessionPhase == EpicSessionPhase::Ready);
    SessionPhase = EpicSessionPhase::Leaving;
    if (PreStartReady)
    {
        EOS_Sessions_DestroySessionOptions DestroyOptions{};
        DestroyOptions.ApiVersion  = EOS_SESSIONS_DESTROYSESSION_API_LATEST;
        DestroyOptions.SessionName = ActiveSessionName.c_str();
        RedactedDiagnostic         = "eos=session_destroy_pending";
        EOS_Sessions_DestroySession(Sdk->Sessions, &DestroyOptions, Sdk.get(), SdkRuntimeInstance::ReceiveSessionDestroyedCallback);
        return true;
    }
    EOS_Sessions_EndSessionOptions EndOptions{};
    EndOptions.ApiVersion  = EOS_SESSIONS_ENDSESSION_API_LATEST;
    EndOptions.SessionName = ActiveSessionName.c_str();
    RedactedDiagnostic     = "eos=session_end_pending";
    EOS_Sessions_EndSession(Sdk->Sessions, &EndOptions, Sdk.get(), SdkRuntimeInstance::ReceiveSessionEndedCallback);
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           CHANNEL TRANSPORT & CREDENTIAL HYGIENE
//------------------------------------------------------------------------------------------------------------------------

void EpicOnlineTransport::InjectSimulatedSessionSearchResults(std::vector<EpicLobbySearchEntry> Entries)
{
    SessionSearchResults = std::move(Entries);
    SessionSearchResultCount = static_cast<uint32_t>(SessionSearchResults.size());
}

void EpicOnlineTransport::ScrubSensitiveCredentials() noexcept
{
    ClearSignedInProfileReading();
    if (Sdk)
    {
        Sdk->ReleasePlatform();
    }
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
}

bool EpicOnlineTransport::OpenChannel() noexcept
{
    if (SimulatedBridge != nullptr && CredentialsValid)
    {
        ChannelOpen = true;
        return true;
    }
#if FRONTIER_EOS_HAS_P2P_HEADER
    if (IdentityPhase != EpicIdentityPhase::Authenticated || Sdk->P2P == nullptr || Sdk->ProductUser == nullptr)
    {
        return false;
    }
    if (Sdk->PeerRequestNotification == EOS_INVALID_NOTIFICATIONID)
    {
        EOS_P2P_AddNotifyPeerConnectionRequestOptions NotifyOptions{};
        NotifyOptions.ApiVersion  = EOS_P2P_ADDNOTIFYPEERCONNECTIONREQUEST_API_LATEST;
        NotifyOptions.LocalUserId = Sdk->ProductUser;
        NotifyOptions.SocketId    = &Sdk->Socket;
        Sdk->PeerRequestNotification = EOS_P2P_AddNotifyPeerConnectionRequest(
            Sdk->P2P,
            &NotifyOptions,
            Sdk.get(),
            SdkRuntimeInstance::ReceivePeerConnectionRequest);
        if (Sdk->PeerRequestNotification == EOS_INVALID_NOTIFICATIONID)
        {
            return false;
        }
    }
    ChannelOpen = true;
    return true;
#else
    return false;
#endif
}

void EpicOnlineTransport::CloseChannel() noexcept
{
    ChannelOpen = false;
#if FRONTIER_EOS_HAS_P2P_HEADER
    if (Sdk && Sdk->P2P != nullptr && Sdk->PeerRequestNotification != EOS_INVALID_NOTIFICATIONID)
    {
        EOS_P2P_RemoveNotifyPeerConnectionRequest(Sdk->P2P, Sdk->PeerRequestNotification);
        Sdk->PeerRequestNotification = EOS_INVALID_NOTIFICATIONID;
    }
    if (Sdk && Sdk->P2P != nullptr && Sdk->ProductUser != nullptr)
    {
        EOS_P2P_CloseConnectionsOptions CloseOptions{};
        CloseOptions.ApiVersion  = EOS_P2P_CLOSECONNECTIONS_API_LATEST;
        CloseOptions.LocalUserId = Sdk->ProductUser;
        CloseOptions.SocketId    = &Sdk->Socket;
        (void)EOS_P2P_CloseConnections(Sdk->P2P, &CloseOptions);
    }
#endif
}

void EpicOnlineTransport::AdvanceChannel(double Δt) noexcept
{
    if (IdentityPhase == EpicIdentityPhase::ProductUserConsentRequired &&
        Sdk->PendingContinuanceToken != nullptr &&
        Δt > 0.0)
    {
        Sdk->ConsentElapsedSeconds += Δt;
        if (Sdk->ConsentElapsedSeconds >= ContinuanceApprovalTimeoutSeconds)
        {
            Sdk->PendingContinuanceToken = nullptr;
            IdentityPhase                = EpicIdentityPhase::Failed;
            RedactedDiagnostic           = "eos=product_user_consent_expired";
        }
    }
    if (Sdk && Sdk->Platform != nullptr)
    {
        EOS_Platform_Tick(Sdk->Platform);
    }
}

bool EpicOnlineTransport::TransmitDatagram(
    uint32_t                 TargetEndpointIdentifier,
    DeliveryChannel          Channel,
    std::span<const uint8_t> WireBytes)
{
    if (!ChannelOpen || WireBytes.empty() || WireBytes.size() > EOS_P2P_MAX_PACKET_SIZE)
    {
        return false;
    }
    if (SimulatedBridge != nullptr)
    {
        return SimulatedBridge->EnqueueFlightDatagram(LocalEndpoint, TargetEndpointIdentifier, Channel, WireBytes);
    }
#if FRONTIER_EOS_HAS_P2P_HEADER
    if (Sdk->P2P == nullptr || Sdk->ProductUser == nullptr)
    {
        return false;
    }
    const auto PeerIterator = Sdk->RegisteredPeers.find(TargetEndpointIdentifier);
    if (PeerIterator == Sdk->RegisteredPeers.end())
    {
        return false;
    }
    EOS_P2P_SendPacketOptions Options{};
    Options.ApiVersion                = EOS_P2P_SENDPACKET_API_LATEST;
    Options.LocalUserId               = Sdk->ProductUser;
    Options.RemoteUserId              = PeerIterator->second;
    Options.SocketId                  = &Sdk->Socket;
    Options.Channel                   = static_cast<uint8_t>(Channel);
    Options.DataLengthBytes           = static_cast<uint32_t>(WireBytes.size());
    Options.Data                      = WireBytes.data();
    Options.bAllowDelayedDelivery     = EOS_TRUE;
    Options.bDisableAutoAcceptConnection = EOS_FALSE;
    Options.Reliability               = (Channel == DeliveryChannel::UnreliableSequenced)
        ? EOS_EPacketReliability::EOS_PR_UnreliableUnordered
        : ((Channel == DeliveryChannel::ReliableOrdered)
            ? EOS_EPacketReliability::EOS_PR_ReliableOrdered
            : EOS_EPacketReliability::EOS_PR_ReliableUnordered);
    return EOS_P2P_SendPacket(Sdk->P2P, &Options) == EOS_EResult::EOS_Success;
#else
    return false;
#endif
}

bool EpicOnlineTransport::ReceiveDatagram(PacketDatagram& OutDatagram)
{
    if (!ChannelOpen)
    {
        return false;
    }
    if (SimulatedBridge != nullptr)
    {
        return SimulatedBridge->PopArrivedDatagram(LocalEndpoint, OutDatagram);
    }
#if FRONTIER_EOS_HAS_P2P_HEADER
    if (Sdk->P2P == nullptr || Sdk->ProductUser == nullptr)
    {
        return false;
    }
    EOS_P2P_GetNextReceivedPacketSizeOptions SizeOptions{};
    SizeOptions.ApiVersion  = EOS_P2P_GETNEXTRECEIVEDPACKETSIZE_API_LATEST;
    SizeOptions.LocalUserId = Sdk->ProductUser;
    uint32_t PacketSize = 0u;
    if (EOS_P2P_GetNextReceivedPacketSize(Sdk->P2P, &SizeOptions, &PacketSize) != EOS_EResult::EOS_Success ||
        PacketSize == 0u || PacketSize > EOS_P2P_MAX_PACKET_SIZE)
    {
        return false;
    }
    std::vector<uint8_t> Bytes(PacketSize);
    EOS_P2P_ReceivePacketOptions ReceiveOptions{};
    ReceiveOptions.ApiVersion       = EOS_P2P_RECEIVEPACKET_API_LATEST;
    ReceiveOptions.LocalUserId      = Sdk->ProductUser;
    ReceiveOptions.MaxDataSizeBytes = PacketSize;
    EOS_ProductUserId RemoteUser    = nullptr;
    EOS_P2P_SocketId  RemoteSocket  {};
    uint8_t           ReceivedChan  = 0u;
    uint32_t          BytesWritten  = PacketSize;
    if (EOS_P2P_ReceivePacket(
            Sdk->P2P,
            &ReceiveOptions,
            &RemoteUser,
            &RemoteSocket,
            &ReceivedChan,
            Bytes.data(),
            &BytesWritten) != EOS_EResult::EOS_Success || BytesWritten == 0u)
    {
        return false;
    }
    const auto PeerIterator = std::find_if(Sdk->RegisteredPeers.begin(), Sdk->RegisteredPeers.end(), [RemoteUser](const auto& Entry)
    {
        return Entry.second == RemoteUser;
    });
    if (PeerIterator == Sdk->RegisteredPeers.end() || ReceivedChan > static_cast<uint8_t>(DeliveryChannel::ReliableOrdered))
    {
        return false;
    }
    Bytes.resize(BytesWritten);
    OutDatagram.PeerEndpointIdentifier = PeerIterator->first;
    OutDatagram.Channel                = static_cast<DeliveryChannel>(ReceivedChan);
    OutDatagram.WireBytes              = std::move(Bytes);
    return true;
#else
    return false;
#endif
}

bool EpicOnlineTransport::QueryChannelReady() const noexcept
{
    return CredentialsValid && (SimulatedBridge != nullptr ||
        (IdentityPhase == EpicIdentityPhase::Authenticated && Sdk && Sdk->P2P != nullptr));
}

bool EpicOnlineTransport::BeginOpenIdConnectLogin(
    std::string_view ExternalOidcJwtToken,
    std::string_view ExternalUserId,
    std::string_view DisplayName)
{
    if (!CredentialsValid || !Sdk || Sdk->Connect == nullptr || !VerifyJwtTokenCharacters(ExternalOidcJwtToken))
    {
        return false;
    }
    std::string TokenString(ExternalOidcJwtToken);
    EOS_Connect_Credentials ConnectCredentials{};
    ConnectCredentials.ApiVersion = EOS_CONNECT_CREDENTIALS_API_LATEST;
    ConnectCredentials.Token      = TokenString.c_str();
    ConnectCredentials.Type       = EOS_EExternalCredentialType::EOS_ECT_OPENID_ACCESS_TOKEN;

    EOS_Connect_UserLoginInfo LoginInfo{};
    std::string NameString(DisplayName.empty() ? std::string_view{ "GoogleDriver" } : DisplayName);
    LoginInfo.ApiVersion  = EOS_CONNECT_USERLOGININFO_API_LATEST;
    LoginInfo.DisplayName = NameString.c_str();

    EOS_Connect_LoginOptions Options{};
    Options.ApiVersion    = EOS_CONNECT_LOGIN_API_LATEST;
    Options.Credentials   = &ConnectCredentials;
    Options.UserLoginInfo = &LoginInfo;

    IdentityPhase                  = EpicIdentityPhase::ConnectAuthorizing;
    LinkedIdentity.XsollaUserId    = std::string(ExternalUserId);
    LinkedIdentity.GoogleLinked    = true;
    SignedInProfile.SanitizedDisplayName = NameString;
    SignedInProfile.ReadingAvailable     = true;
    RedactedDiagnostic             = "eos=connect_oidc_authorizing";
    EOS_Connect_Login(Sdk->Connect, &Options, this, [](const EOS_Connect_LoginCallbackInfo* Info)
    {
        if (Info == nullptr || Info->ClientData == nullptr)
        {
            return;
        }
        auto* Self = static_cast<EpicOnlineTransport*>(Info->ClientData);
        if (Info->ResultCode == EOS_EResult::EOS_Success)
        {
            Self->Sdk->ProductUser = Info->LocalUserId;
            Self->IdentityPhase    = EpicIdentityPhase::Authenticated;
            Self->RedactedDiagnostic = "eos=oidc_authenticated";
        }
        else if (Info->ResultCode == EOS_EResult::EOS_InvalidUser && Info->ContinuanceToken != nullptr)
        {
            Self->Sdk->Continuance = Info->ContinuanceToken;
            Self->IdentityPhase    = EpicIdentityPhase::AwaitingConsent;
            Self->RedactedDiagnostic = "eos=oidc_awaiting_consent";
        }
        else
        {
            Self->IdentityPhase    = EpicIdentityPhase::Failed;
            Self->RedactedDiagnostic = "eos=oidc_login_failed";
        }
    });
    ZeroSensitiveBytes(std::span<char>(TokenString.data(), TokenString.size()));
    return true;
}

bool EpicOnlineTransport::LinkExternalOidcIdentity(
    std::string_view ExternalOidcJwtToken,
    std::string_view ExternalUserId)
{
    if (!Sdk || Sdk->Connect == nullptr || Sdk->ProductUser == nullptr || !VerifyJwtTokenCharacters(ExternalOidcJwtToken))
    {
        return false;
    }
    LinkedIdentity.XsollaUserId = std::string(ExternalUserId);
    LinkedIdentity.GoogleLinked = true;
    if (Sdk->Continuance != nullptr)
    {
        EOS_Connect_LinkAccountOptions LinkOptions{};
        LinkOptions.ApiVersion       = EOS_CONNECT_LINKACCOUNT_API_LATEST;
        LinkOptions.LocalUserId      = Sdk->ProductUser;
        LinkOptions.ContinuanceToken = Sdk->Continuance;
        EOS_Connect_LinkAccount(Sdk->Connect, &LinkOptions, this, [](const EOS_Connect_LinkAccountCallbackInfo* Info)
        {
            if (Info == nullptr || Info->ClientData == nullptr)
            {
                return;
            }
            auto* Self = static_cast<EpicOnlineTransport*>(Info->ClientData);
            Self->Sdk->Continuance = nullptr;
            Self->RedactedDiagnostic = (Info->ResultCode == EOS_EResult::EOS_Success)
                ? "eos=linked_account_success"
                : "eos=linked_account_failed";
        });
        return true;
    }
    return true;
}

bool EpicOnlineTransport::WritePlayerProfileBytes(
    std::string_view           FileSlotName,
    std::span<const std::byte> ProfileBytes)
{
    if (FileSlotName.empty() || ProfileBytes.empty())
    {
        return false;
    }
    SimulatedProfileSlotName = std::string(FileSlotName);
    SimulatedProfileSlotBytes.assign(ProfileBytes.begin(), ProfileBytes.end());
#if FRONTIER_EOS_HAS_PLAYER_DATA_STORAGE
    if (Sdk && Sdk->Platform != nullptr && Sdk->ProductUser != nullptr)
    {
        EOS_HPlayerDataStorage Storage = EOS_Platform_GetPlayerDataStorageInterface(Sdk->Platform);
        if (Storage != nullptr)
        {
            struct WriteContext
            {
                std::vector<std::byte> Buffer;
                std::size_t            Cursor = 0u;
            };
            auto* Context = new WriteContext{ { ProfileBytes.begin(), ProfileBytes.end() }, 0u };
            std::string Slot(FileSlotName);
            EOS_PlayerDataStorage_WriteFileOptions Options{};
            Options.ApiVersion              = EOS_PLAYERDATASTORAGE_WRITEFILE_API_LATEST;
            Options.LocalUserId             = Sdk->ProductUser;
            Options.Filename                = Slot.c_str();
            Options.ChunkLengthBytes        = 65536u;
            Options.WriteFileDataCallback   = [](const EOS_PlayerDataStorage_WriteFileDataCallbackInfo* Info, void* OutDataBuffer, uint32_t* OutDataWritten)
            {
                auto* Ctx = static_cast<WriteContext*>(Info->ClientData);
                const std::size_t Remaining = (Ctx->Cursor < Ctx->Buffer.size()) ? (Ctx->Buffer.size() - Ctx->Cursor) : 0u;
                const std::size_t Chunk = std::min<std::size_t>(Remaining, Info->DataBufferLengthBytes);
                if (Chunk > 0u)
                {
                    std::memcpy(OutDataBuffer, Ctx->Buffer.data() + Ctx->Cursor, Chunk);
                    Ctx->Cursor += Chunk;
                }
                *OutDataWritten = static_cast<uint32_t>(Chunk);
                return (Ctx->Cursor >= Ctx->Buffer.size())
                    ? EOS_PlayerDataStorage_EWriteResult::EOS_WR_CompleteRequest
                    : EOS_PlayerDataStorage_EWriteResult::EOS_WR_ContinueWriting;
            };
            Options.FileTransferProgressCallback = nullptr;
            EOS_PlayerDataStorage_WriteFile(Storage, &Options, Context, [](const EOS_PlayerDataStorage_WriteFileCallbackInfo* Info)
            {
                delete static_cast<WriteContext*>(Info->ClientData);
            });
            return true;
        }
    }
#endif
    return IdentityPhase == EpicIdentityPhase::Authenticated;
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

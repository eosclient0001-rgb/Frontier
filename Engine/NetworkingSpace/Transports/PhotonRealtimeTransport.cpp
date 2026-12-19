/*============================================================================================================================================
                                                         PHOTONREALTIMETRANSPORT.CPP
============================================================================================================================================*/
// 🧩 Photon Realtime C++20 SDK transport adapter (compiled when FRONTIER_ENABLE_PHOTON_SDK=ON against RealtimeCore::Matchmaking)

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/NetworkingSpace/Transports/PhotonRealtimeTransport.h"

#include "RealtimeCore/Common/SubscriptionBag.h"
#include "RealtimeCore/Matchmaking/RealtimeClient.h"

#include <deque>
#include <mutex>
#include <unordered_map>
#include <utility>
#include <vector>

namespace Frontier::NetworkingSpace
{

namespace
{

constexpr uint8_t UnreliableSequencedEventCode = 101u;
constexpr uint8_t ReliableUnorderedEventCode   = 102u;
constexpr uint8_t ReliableOrderedEventCode     = 103u;

[[nodiscard]] RealtimeCore::Common::StringType EncodePhotonUtf8(std::string_view Text)
{
    return RealtimeCore::Common::StringType(
        reinterpret_cast<const RealtimeCore::Common::CharType*>(Text.data()),
        Text.size());
}

[[nodiscard]] std::string DecodePhotonUtf8(RealtimeCore::Common::StringViewType Text)
{
    return std::string(reinterpret_cast<const char*>(Text.data()), Text.size());
}

void ScrubPhotonUtf8(RealtimeCore::Common::StringType& SensitiveText) noexcept
{
    if (!SensitiveText.empty())
    {
        ZeroSensitiveBytes(std::span<char>(reinterpret_cast<char*>(SensitiveText.data()), SensitiveText.size()));
        SensitiveText.clear();
    }
}

[[nodiscard]] uint8_t EncodeDeliveryEventCode(DeliveryChannel Channel) noexcept
{
    switch (Channel)
    {
    case DeliveryChannel::UnreliableSequenced: return UnreliableSequencedEventCode;
    case DeliveryChannel::ReliableUnordered:   return ReliableUnorderedEventCode;
    case DeliveryChannel::ReliableOrdered:     return ReliableOrderedEventCode;
    }
    return ReliableOrderedEventCode;
}

[[nodiscard]] DeliveryChannel DecodeDeliveryEventCode(uint8_t EventCode) noexcept
{
    switch (EventCode)
    {
    case UnreliableSequencedEventCode: return DeliveryChannel::UnreliableSequenced;
    case ReliableUnorderedEventCode:   return DeliveryChannel::ReliableUnordered;
    case ReliableOrderedEventCode:     return DeliveryChannel::ReliableOrdered;
    default:                           return DeliveryChannel::ReliableOrdered;
    }
}

[[nodiscard]] std::string_view DescribeDisconnectCause(RealtimeCore::Matchmaking::DisconnectCause Cause) noexcept
{
    using RealtimeCore::Matchmaking::DisconnectCause;
    switch (Cause)
    {
    case DisconnectCause::None:                              return "none";
    case DisconnectCause::DisconnectByServerUserLimit:       return "server_user_limit";
    case DisconnectCause::ExceptionOnConnect:                return "connect_exception";
    case DisconnectCause::DisconnectByServer:                return "disconnected_by_server";
    case DisconnectCause::DisconnectByServerLogic:           return "disconnected_by_server_logic";
    case DisconnectCause::TimeoutDisconnect:                 return "timeout";
    case DisconnectCause::Exception:                         return "transport_exception";
    case DisconnectCause::InvalidAuthentication:             return "invalid_authentication";
    case DisconnectCause::MaxCCUReached:                     return "max_ccu_reached";
    case DisconnectCause::InvalidRegion:                     return "invalid_region";
    case DisconnectCause::OperationNotAllowedInCurrentState: return "operation_not_allowed";
    case DisconnectCause::CustomAuthenticationFailed:        return "custom_authentication_failed";
    case DisconnectCause::ClientVersionTooOld:               return "client_version_too_old";
    case DisconnectCause::ClientVersionInvalid:              return "client_version_invalid";
    case DisconnectCause::DashboardVersionInvalid:           return "dashboard_version_invalid";
    case DisconnectCause::AuthenticationTicketExpired:       return "authentication_ticket_expired";
    case DisconnectCause::DisconnectByOperationLimit:        return "operation_limit";
    }
    return "unclassified";
}

[[nodiscard]] std::string_view DescribePhotonErrorCode(RealtimeCore::Matchmaking::ErrorCode Code) noexcept
{
    using RealtimeCore::Matchmaking::ErrorCode;
    switch (Code)
    {
    case ErrorCode::Ok:                         return "ok";
    case ErrorCode::ConnectionFailed:           return "connection_failed";
    case ErrorCode::Disconnected:               return "disconnected";
    case ErrorCode::Timeout:                    return "timeout";
    case ErrorCode::ServerFull:                 return "server_full";
    case ErrorCode::InvalidAuthentication:      return "invalid_authentication";
    case ErrorCode::CustomAuthenticationFailed: return "custom_authentication_failed";
    case ErrorCode::AuthenticationTicketExpired:return "authentication_ticket_expired";
    case ErrorCode::MaxCCUReached:              return "max_ccu_reached";
    case ErrorCode::InvalidRegion:              return "invalid_region";
    case ErrorCode::ClientVersionTooOld:        return "client_version_too_old";
    case ErrorCode::RoomFull:                   return "room_full";
    case ErrorCode::RoomClosed:                 return "room_closed";
    case ErrorCode::RoomNotFound:               return "room_not_found";
    case ErrorCode::RoomAlreadyExists:          return "room_already_exists";
    case ErrorCode::NoMatchFound:               return "no_match_found";
    case ErrorCode::AlreadyJoined:              return "already_joined";
    case ErrorCode::RateLimited:                return "rate_limited";
    default:                                    return "sdk_error";
    }
}

struct CloudRoomSession
{
    PhotonRealtimeTransport*                                     Owner          = nullptr;
    std::unique_ptr<RealtimeCore::Matchmaking::RealtimeClient>   Client         {};
    RealtimeCore::Common::SubscriptionBag                        Subscriptions  {};
    std::mutex                                                   InboundMutex   {};
    std::deque<PacketDatagram>                                   InboundQueue   {};
    double                                                       ElapsedSeconds = 0.0;
    bool                                                         Closing        = false;
};

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                 SDK RUNTIME INSTANCE
//------------------------------------------------------------------------------------------------------------------------

struct PhotonRealtimeTransport::SdkRuntimeInstance
{
    std::shared_ptr<CloudRoomSession>     Session               {};
    RealtimeCore::Common::Task<void>      LifecycleTask         = EmptyTask();
    std::unordered_map<uint32_t, int32_t> EndpointToParticipant {};
    std::unordered_map<int32_t, uint32_t> ParticipantToEndpoint {};

    static RealtimeCore::Common::Task<void> EmptyTask()
    {
        co_return;
    }

    static RealtimeCore::Common::Task<void> DriveCloudRoomJoinCoroutine(
        std::weak_ptr<CloudRoomSession>          WeakSession,
        RealtimeCore::Matchmaking::ConnectOptions ConnectOptions,
        std::string                              PhotonRegionCode,
        std::string                              TargetRoomName,
        uint8_t                                  MaximumParticipants)
    {
        auto Locked = WeakSession.lock();
        if (!Locked || Locked->Closing || !Locked->Client)
        {
            ScrubPhotonUtf8(ConnectOptions.Auth.Parameters);
            co_return;
        }

        auto ConnectTask = Locked->Client->Connect(ConnectOptions);
        ScrubPhotonUtf8(ConnectOptions.Auth.Parameters);
        Locked.reset();

        const auto ConnectResult = co_await std::move(ConnectTask);
        Locked = WeakSession.lock();
        if (!Locked || Locked->Closing || Locked->Owner == nullptr)
        {
            co_return;
        }
        if (ConnectResult.IsErr())
        {
            Locked->Owner->ChannelOpen        = false;
            Locked->Owner->RoomPhase          = PhotonRoomPhase::Failed;
            Locked->Owner->RedactedDiagnostic = RedactCredentialText(
                "photon=connect_failed; code=" + std::string(DescribePhotonErrorCode(ConnectResult.GetErrorCode())));
            co_return;
        }

        Locked->Owner->RoomPhase          = PhotonRoomPhase::SelectingRegion;
        Locked->Owner->RedactedDiagnostic = "photon=selecting_region; region=" + PhotonRegionCode;
        const RealtimeCore::Common::StringType EncodedRegion = EncodePhotonUtf8(PhotonRegionCode);
        auto RegionTask                                      = Locked->Client->SelectRegion(EncodedRegion);
        Locked.reset();

        const auto RegionResult = co_await std::move(RegionTask);
        Locked = WeakSession.lock();
        if (!Locked || Locked->Closing || Locked->Owner == nullptr)
        {
            co_return;
        }
        if (RegionResult.IsErr())
        {
            Locked->Owner->ChannelOpen        = false;
            Locked->Owner->RoomPhase          = PhotonRoomPhase::Failed;
            Locked->Owner->RedactedDiagnostic = RedactCredentialText(
                "photon=region_select_failed; region=" + PhotonRegionCode +
                "; code=" + std::string(DescribePhotonErrorCode(RegionResult.GetErrorCode())));
            co_return;
        }

        RealtimeCore::Matchmaking::CreateRoomOptions CreateOpts{};
        CreateOpts.IsVisible     = true;
        CreateOpts.IsOpen        = true;
        CreateOpts.MaxPlayers    = MaximumParticipants;
        CreateOpts.PublishUserId = true;

        RealtimeCore::Matchmaking::JoinRoomOptions JoinOpts{};

        Locked->Owner->RoomPhase          = PhotonRoomPhase::JoiningRoom;
        Locked->Owner->RedactedDiagnostic = "photon=joining_room; room=" + TargetRoomName;
        const RealtimeCore::Common::StringType EncodedRoom = EncodePhotonUtf8(TargetRoomName);
        auto JoinTask = Locked->Client->JoinOrCreateRoom(EncodedRoom, std::move(CreateOpts), std::move(JoinOpts));
        Locked.reset();

        const auto JoinResult = co_await std::move(JoinTask);
        Locked = WeakSession.lock();
        if (!Locked || Locked->Closing || Locked->Owner == nullptr)
        {
            co_return;
        }
        if (JoinResult.IsErr())
        {
            Locked->Owner->ChannelOpen        = false;
            Locked->Owner->RoomPhase          = PhotonRoomPhase::Failed;
            Locked->Owner->RedactedDiagnostic = RedactCredentialText(
                "photon=join_room_failed; code=" + std::string(DescribePhotonErrorCode(JoinResult.GetErrorCode())));
            co_return;
        }

        // Scrub the short-lived Epic JWT once Photon room authentication has completed
        if (!Locked->Owner->Configuration.EpicIdentityJwtToken.empty())
        {
            ZeroSensitiveBytes(std::span<char>(
                Locked->Owner->Configuration.EpicIdentityJwtToken.data(),
                Locked->Owner->Configuration.EpicIdentityJwtToken.size()));
            Locked->Owner->Configuration.EpicIdentityJwtToken.clear();
        }

        Locked->Owner->LocalParticipantNumber = Locked->Client->GetLocalPlayer().Number;
        Locked->Owner->RoomParticipantCount   = static_cast<uint32_t>(JoinResult.GetValue().GetPlayerCount());
        Locked->Owner->ActiveRoomName         = TargetRoomName;
        Locked->Owner->RoomPhase              = PhotonRoomPhase::ActiveInRoom;
        Locked->Owner->RedactedDiagnostic     =
            "photon=active_in_room; region=" + PhotonRegionCode + "; room=" + TargetRoomName;
    }
};

//------------------------------------------------------------------------------------------------------------------------
//                                           LIFECYCLE & AUTHENTICATION HYGIENE
//------------------------------------------------------------------------------------------------------------------------

PhotonRealtimeTransport::PhotonRealtimeTransport()
    : Sdk(std::make_unique<SdkRuntimeInstance>())
{
}

PhotonRealtimeTransport::~PhotonRealtimeTransport() noexcept
{
    CloseChannel();
    ScrubIdentityToken();
}

PhotonRealtimeTransport::PhotonRealtimeTransport(PhotonRealtimeTransport&& Other) noexcept
    : Sdk(std::move(Other.Sdk))
    , Configuration(std::move(Other.Configuration))
    , SimulatedBridge(std::exchange(Other.SimulatedBridge, nullptr))
    , LocalEndpoint(Other.LocalEndpoint)
    , RoomPhase(std::exchange(Other.RoomPhase, PhotonRoomPhase::Unconfigured))
    , LocalParticipantNumber(std::exchange(Other.LocalParticipantNumber, 0))
    , RoomParticipantCount(std::exchange(Other.RoomParticipantCount, 0u))
    , MeasuredRoundTripMs(std::exchange(Other.MeasuredRoundTripMs, 0))
    , ActiveRoomName(std::move(Other.ActiveRoomName))
    , AuthConfigured(std::exchange(Other.AuthConfigured, false))
    , ChannelOpen(std::exchange(Other.ChannelOpen, false))
    , RedactedDiagnostic(std::move(Other.RedactedDiagnostic))
{
    if (Sdk && Sdk->Session)
    {
        Sdk->Session->Owner = this;
    }
}

PhotonRealtimeTransport& PhotonRealtimeTransport::operator=(PhotonRealtimeTransport&& Other) noexcept
{
    if (this != &Other)
    {
        CloseChannel();
        ScrubIdentityToken();

        Sdk                    = std::move(Other.Sdk);
        Configuration          = std::move(Other.Configuration);
        SimulatedBridge        = std::exchange(Other.SimulatedBridge, nullptr);
        LocalEndpoint          = Other.LocalEndpoint;
        RoomPhase              = std::exchange(Other.RoomPhase, PhotonRoomPhase::Unconfigured);
        LocalParticipantNumber = std::exchange(Other.LocalParticipantNumber, 0);
        RoomParticipantCount   = std::exchange(Other.RoomParticipantCount, 0u);
        MeasuredRoundTripMs    = std::exchange(Other.MeasuredRoundTripMs, 0);
        ActiveRoomName         = std::move(Other.ActiveRoomName);
        AuthConfigured         = std::exchange(Other.AuthConfigured, false);
        ChannelOpen            = std::exchange(Other.ChannelOpen, false);
        RedactedDiagnostic     = std::move(Other.RedactedDiagnostic);

        if (Sdk && Sdk->Session)
        {
            Sdk->Session->Owner = this;
        }
    }
    return *this;
}

bool PhotonRealtimeTransport::QuerySdkCompiled() noexcept
{
    return true;
}

bool PhotonRealtimeTransport::VerifySdkClientConstruction(
    std::string_view ApplicationIdentifier,
    std::string&     OutRedactedDiagnostic) noexcept
{
    if (ApplicationIdentifier.empty())
    {
        OutRedactedDiagnostic = "photon=sdk_verify_rejected_empty_appid";
        return false;
    }
    try
    {
        RealtimeCore::Matchmaking::ClientConstructOptions ConstructOpts{};
        ConstructOpts.AppId           = EncodePhotonUtf8(ApplicationIdentifier);
        ConstructOpts.AppVersion      = EncodePhotonUtf8("1.0.0");
        ConstructOpts.RegionSelection = RealtimeCore::Matchmaking::RegionSelectionMode::Select;

        RealtimeCore::Matchmaking::RealtimeClient VerificationClient(ConstructOpts);
        const bool CleanInitialPhase =
            (VerificationClient.GetState() == RealtimeCore::Matchmaking::ConnectionState::Disconnected) &&
            !VerificationClient.IsConnected();
        OutRedactedDiagnostic = CleanInitialPhase
            ? "photon=sdk_realtime_client_verified"
            : "photon=sdk_unexpected_initial_phase";
        return CleanInitialPhase;
    }
    catch (...)
    {
        OutRedactedDiagnostic = "photon=sdk_client_construction_exception";
        return false;
    }
}

bool PhotonRealtimeTransport::ConfigureRoomAuthentication(const PhotonRoomConfiguration& Candidate)
{
    CloseChannel();
    ScrubIdentityToken();
    if (Candidate.ApplicationIdentifier.empty() || !VerifyJwtTokenCharacters(Candidate.EpicIdentityJwtToken))
    {
        AuthConfigured     = false;
        RoomPhase          = PhotonRoomPhase::Unconfigured;
        RedactedDiagnostic = "photon=rejected_missing_appid_or_malformed_jwt";
        return false;
    }

    Configuration      = Candidate;
    AuthConfigured     = true;
    RoomPhase          = PhotonRoomPhase::ConfiguredReady;
    RedactedDiagnostic = RedactCredentialText(
        "photon=sdk_configured; region=" + std::string(ResolvePhotonRegionCode(Configuration.BoundRegionCluster)) +
        "; id_token=" + Configuration.EpicIdentityJwtToken);
    return true;
}

void PhotonRealtimeTransport::AttachSimulatedBridgeSwitch(LoopbackPacketSwitch* BridgeSwitch, uint32_t LocalEndpointIdentifier) noexcept
{
    SimulatedBridge = BridgeSwitch;
    LocalEndpoint   = (LocalEndpointIdentifier != 0u) ? LocalEndpointIdentifier : 1u;
}

bool PhotonRealtimeTransport::InjectSimulatedRoomFailure() noexcept
{
    if (SimulatedBridge == nullptr)
    {
        return false;
    }
    ChannelOpen            = false;
    LocalParticipantNumber = 0;
    RoomParticipantCount   = 0u;
    ActiveRoomName.clear();
    RoomPhase              = PhotonRoomPhase::Failed;
    RedactedDiagnostic     = "photon=simulated_room_failure";
    return true;
}

void PhotonRealtimeTransport::RegisterParticipantNumber(uint32_t EndpointIdentifier, int32_t RoomParticipantNumber) noexcept
{
    if (EndpointIdentifier == 0u || RoomParticipantNumber <= 0 || !Sdk)
    {
        return;
    }
    Sdk->EndpointToParticipant[EndpointIdentifier]    = RoomParticipantNumber;
    Sdk->ParticipantToEndpoint[RoomParticipantNumber] = EndpointIdentifier;
}

void PhotonRealtimeTransport::ClearParticipantNumbers() noexcept
{
    if (Sdk)
    {
        Sdk->EndpointToParticipant.clear();
        Sdk->ParticipantToEndpoint.clear();
    }
}

void PhotonRealtimeTransport::ScrubIdentityToken() noexcept
{
    if (!Configuration.EpicIdentityJwtToken.empty())
    {
        ZeroSensitiveBytes(std::span<char>(Configuration.EpicIdentityJwtToken.data(), Configuration.EpicIdentityJwtToken.size()));
        Configuration.EpicIdentityJwtToken.clear();
    }
    AuthConfigured = false;
    if (!ChannelOpen)
    {
        RoomPhase = PhotonRoomPhase::Unconfigured;
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                           CHANNEL TRANSPORT & EVENT ROUTING
//------------------------------------------------------------------------------------------------------------------------

bool PhotonRealtimeTransport::OpenChannel() noexcept
{
    if (!AuthConfigured)
    {
        return false;
    }
    if (ChannelOpen)
    {
        return true;
    }
    if (!Sdk)
    {
        Sdk = std::make_unique<SdkRuntimeInstance>();
    }

    if (SimulatedBridge != nullptr)
    {
        ChannelOpen            = true;
        RoomPhase              = PhotonRoomPhase::ActiveInRoom;
        LocalParticipantNumber = static_cast<int32_t>(LocalEndpoint);
        RoomParticipantCount   = 1u;
        ActiveRoomName         = Configuration.RoomName.empty() ? "FrontierSessionRoom" : Configuration.RoomName;
        RedactedDiagnostic     = "photon=loopback_switch_active; region=" +
                                 std::string(ResolvePhotonRegionCode(Configuration.BoundRegionCluster));
        return true;
    }

    if (Configuration.EpicIdentityJwtToken.empty())
    {
        RoomPhase          = PhotonRoomPhase::Failed;
        RedactedDiagnostic = "photon=open_rejected_jwt_already_scrubbed";
        return false;
    }

    try
    {
        auto LiveSession   = std::make_shared<CloudRoomSession>();
        LiveSession->Owner = this;

        RealtimeCore::Matchmaking::ClientConstructOptions ConstructOpts{};
        ConstructOpts.AppId           = EncodePhotonUtf8(Configuration.ApplicationIdentifier);
        ConstructOpts.AppVersion      = EncodePhotonUtf8(Configuration.ApplicationVersion.empty() ? "1.0.0" : Configuration.ApplicationVersion);
        ConstructOpts.RegionSelection = RealtimeCore::Matchmaking::RegionSelectionMode::Select;

        LiveSession->Client = std::make_unique<RealtimeCore::Matchmaking::RealtimeClient>(ConstructOpts);
        if (!Configuration.DisplayName.empty())
        {
            const RealtimeCore::Common::StringType EncodedDisplayName = EncodePhotonUtf8(Configuration.DisplayName);
            LiveSession->Client->SetPlayerName(EncodedDisplayName);
        }

        const std::weak_ptr<CloudRoomSession> WeakSession = LiveSession;

        LiveSession->Subscriptions += LiveSession->Client->SubscribeEvent<std::span<const uint8_t>>(
            UnreliableSequencedEventCode,
            ReliableOrderedEventCode,
            [WeakSession](uint8_t EventCode, int SenderParticipantNumber, std::span<const uint8_t> PayloadBytes)
            {
                auto Locked = WeakSession.lock();
                if (!Locked || Locked->Closing || Locked->Owner == nullptr || PayloadBytes.empty())
                {
                    return;
                }

                uint32_t ResolvedSenderEndpoint = (SenderParticipantNumber > 0)
                    ? static_cast<uint32_t>(SenderParticipantNumber)
                    : 0u;
                if (Locked->Owner->Sdk)
                {
                    const auto Found = Locked->Owner->Sdk->ParticipantToEndpoint.find(SenderParticipantNumber);
                    if (Found != Locked->Owner->Sdk->ParticipantToEndpoint.end())
                    {
                        ResolvedSenderEndpoint = Found->second;
                    }
                }

                PacketDatagram Arrived{};
                Arrived.PeerEndpointIdentifier  = ResolvedSenderEndpoint;
                Arrived.Channel                 = DecodeDeliveryEventCode(EventCode);
                Arrived.ArrivalTimestampSeconds = Locked->ElapsedSeconds;
                Arrived.WireBytes.assign(PayloadBytes.begin(), PayloadBytes.end());

                std::lock_guard<std::mutex> Guard(Locked->InboundMutex);
                Locked->InboundQueue.push_back(std::move(Arrived));
            });

        LiveSession->Subscriptions += LiveSession->Client->OnDisconnected.Subscribe(
            [WeakSession](RealtimeCore::Matchmaking::DisconnectCause Cause)
            {
                auto Locked = WeakSession.lock();
                if (!Locked || Locked->Closing || Locked->Owner == nullptr)
                {
                    return;
                }
                Locked->Owner->ChannelOpen = false;
                Locked->Owner->RoomPhase   = (Cause == RealtimeCore::Matchmaking::DisconnectCause::None)
                    ? PhotonRoomPhase::ConfiguredReady
                    : PhotonRoomPhase::Failed;
                Locked->Owner->RedactedDiagnostic =
                    "photon=disconnected; cause=" + std::string(DescribeDisconnectCause(Cause));
            });

        LiveSession->Subscriptions += LiveSession->Client->OnError.Subscribe(
            [WeakSession](RealtimeCore::Matchmaking::ErrorCode Code, RealtimeCore::Common::StringViewType DetailText)
            {
                auto Locked = WeakSession.lock();
                if (!Locked || Locked->Closing || Locked->Owner == nullptr)
                {
                    return;
                }
                Locked->Owner->RedactedDiagnostic = RedactCredentialText(
                    "photon=error; code=" + std::string(DescribePhotonErrorCode(Code)) +
                    "; detail=" + DecodePhotonUtf8(DetailText));
            });

        LiveSession->Subscriptions += LiveSession->Client->OnPlayerJoined.Subscribe(
            [WeakSession](const RealtimeCore::Matchmaking::PlayerView&)
            {
                auto Locked = WeakSession.lock();
                if (!Locked || Locked->Closing || Locked->Owner == nullptr || !Locked->Client)
                {
                    return;
                }
                if (const auto CurrentRoom = Locked->Client->GetCurrentRoom(); CurrentRoom.has_value())
                {
                    Locked->Owner->RoomParticipantCount = static_cast<uint32_t>(CurrentRoom->GetPlayerCount());
                }
            });

        LiveSession->Subscriptions += LiveSession->Client->OnPlayerLeft.Subscribe(
            [WeakSession](int, bool)
            {
                auto Locked = WeakSession.lock();
                if (!Locked || Locked->Closing || Locked->Owner == nullptr || !Locked->Client)
                {
                    return;
                }
                if (const auto CurrentRoom = Locked->Client->GetCurrentRoom(); CurrentRoom.has_value())
                {
                    Locked->Owner->RoomParticipantCount = static_cast<uint32_t>(CurrentRoom->GetPlayerCount());
                }
            });

        std::string TokenParameter = "token=" + Configuration.EpicIdentityJwtToken;

        RealtimeCore::Matchmaking::ConnectOptions ConnectOpts{};
        ConnectOpts.Auth.Type                      = RealtimeCore::Matchmaking::CustomAuthenticationType::Epic;
        ConnectOpts.Auth.UserId                    = EncodePhotonUtf8(Configuration.EpicUserIdentifier);
        ConnectOpts.Auth.Parameters                = EncodePhotonUtf8(TokenParameter);
        ConnectOpts.Username                       = EncodePhotonUtf8(!Configuration.DisplayName.empty()
                                                         ? Configuration.DisplayName
                                                         : Configuration.EpicUserIdentifier);
        ConnectOpts.UseBackgroundSendReceiveThread = false;

        ZeroSensitiveBytes(std::span<char>(TokenParameter.data(), TokenParameter.size()));
        TokenParameter.clear();

        const std::string RegionCode = std::string(ResolvePhotonRegionCode(Configuration.BoundRegionCluster));
        const std::string TargetRoom = Configuration.RoomName.empty() ? "FrontierSessionRoom" : Configuration.RoomName;

        Sdk->Session       = std::move(LiveSession);
        ChannelOpen        = true;
        RoomPhase          = PhotonRoomPhase::ConnectingCloud;
        RedactedDiagnostic = "photon=connecting_cloud; region=" + RegionCode;

        Sdk->LifecycleTask = SdkRuntimeInstance::DriveCloudRoomJoinCoroutine(
            Sdk->Session,
            std::move(ConnectOpts),
            RegionCode,
            TargetRoom,
            Configuration.MaximumRoomParticipants);
        ScrubPhotonUtf8(ConnectOpts.Auth.Parameters);
        return true;
    }
    catch (...)
    {
        ChannelOpen        = false;
        RoomPhase          = PhotonRoomPhase::Failed;
        RedactedDiagnostic = "photon=open_channel_exception";
        return false;
    }
}

void PhotonRealtimeTransport::CloseChannel() noexcept
{
    ChannelOpen            = false;
    LocalParticipantNumber = 0;
    RoomParticipantCount   = 0u;
    MeasuredRoundTripMs    = 0;
    ActiveRoomName.clear();

    if (Sdk && Sdk->Session)
    {
        try
        {
            Sdk->Session->Closing = true;
            Sdk->Session->Owner   = nullptr;
            Sdk->Session->Subscriptions.UnsubscribeAll();
            if (Sdk->Session->Client)
            {
                if (Sdk->Session->Client->IsConnected())
                {
                    (void)Sdk->Session->Client->Disconnect();
                    Sdk->Session->Client->Service(false);
                }
                Sdk->Session->Client.reset();
            }
            Sdk->LifecycleTask = SdkRuntimeInstance::EmptyTask();
            Sdk->Session.reset();
        }
        catch (...)
        {
            Sdk->Session.reset();
        }
    }

    RoomPhase = AuthConfigured ? PhotonRoomPhase::ConfiguredReady : PhotonRoomPhase::Unconfigured;
}

void PhotonRealtimeTransport::AdvanceChannel(double Δt) noexcept
{
    if (!ChannelOpen || SimulatedBridge != nullptr || !Sdk || !Sdk->Session || !Sdk->Session->Client)
    {
        return;
    }
    try
    {
        if (Δt > 0.0)
        {
            Sdk->Session->ElapsedSeconds += Δt;
        }
        Sdk->Session->Client->Service(true);
        MeasuredRoundTripMs = Sdk->Session->Client->GetStats().RoundTripTimeMs;
        if (const auto CurrentRoom = Sdk->Session->Client->GetCurrentRoom(); CurrentRoom.has_value())
        {
            RoomParticipantCount = static_cast<uint32_t>(CurrentRoom->GetPlayerCount());
        }
    }
    catch (...)
    {
        ChannelOpen        = false;
        RoomPhase          = PhotonRoomPhase::Failed;
        RedactedDiagnostic = "photon=service_tick_exception";
    }
}

bool PhotonRealtimeTransport::TransmitDatagram(
    uint32_t                 TargetEndpointIdentifier,
    DeliveryChannel          Channel,
    std::span<const uint8_t> WireBytes)
{
    if (!ChannelOpen || WireBytes.empty())
    {
        return false;
    }
    if (SimulatedBridge != nullptr)
    {
        return SimulatedBridge->EnqueueFlightDatagram(LocalEndpoint, TargetEndpointIdentifier, Channel, WireBytes);
    }
    if (!Sdk || !Sdk->Session || !Sdk->Session->Client || !Sdk->Session->Client->IsInRoom())
    {
        return false;
    }

    try
    {
        RealtimeCore::Matchmaking::EventOptions Options{};
        Options.Reliable    = (Channel != DeliveryChannel::UnreliableSequenced);
        Options.Channel     = static_cast<uint8_t>(Channel);
        Options.TargetGroup = RealtimeCore::Matchmaking::ReceiverGroup::Others;

        if (TargetEndpointIdentifier != 0u)
        {
            const auto Found = Sdk->EndpointToParticipant.find(TargetEndpointIdentifier);
            if (Found != Sdk->EndpointToParticipant.end())
            {
                Options.TargetPlayers.push_back(Found->second);
            }
        }
        return Sdk->Session->Client->SendEvent(EncodeDeliveryEventCode(Channel), WireBytes, Options);
    }
    catch (...)
    {
        return false;
    }
}

bool PhotonRealtimeTransport::ReceiveDatagram(PacketDatagram& OutDatagram)
{
    if (!ChannelOpen)
    {
        return false;
    }
    if (SimulatedBridge != nullptr)
    {
        return SimulatedBridge->PopArrivedDatagram(LocalEndpoint, OutDatagram);
    }
    if (!Sdk || !Sdk->Session)
    {
        return false;
    }

    std::lock_guard<std::mutex> Guard(Sdk->Session->InboundMutex);
    if (Sdk->Session->InboundQueue.empty())
    {
        return false;
    }
    OutDatagram = std::move(Sdk->Session->InboundQueue.front());
    Sdk->Session->InboundQueue.pop_front();
    return true;
}

} // namespace Frontier::NetworkingSpace

/*============================================================================================================================================
                                                           PHOTONSTUBTRANSPORT.CPP
============================================================================================================================================*/
// 🧩 Open-source zero-proprietary-SDK Photon Realtime stub enforcing Epic JWT verification, token scrubbing, and failover routing

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/NetworkingSpace/Transports/PhotonRealtimeTransport.h"

#include <unordered_map>
#include <utility>

namespace Frontier::NetworkingSpace
{

//------------------------------------------------------------------------------------------------------------------------
//                                                 STUB RUNTIME INSTANCE
//------------------------------------------------------------------------------------------------------------------------

struct PhotonRealtimeTransport::SdkRuntimeInstance
{
    std::unordered_map<uint32_t, int32_t> EndpointToParticipant {};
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

PhotonRealtimeTransport::PhotonRealtimeTransport(PhotonRealtimeTransport&& Other) noexcept            = default;
PhotonRealtimeTransport& PhotonRealtimeTransport::operator=(PhotonRealtimeTransport&& Other) noexcept = default;

bool PhotonRealtimeTransport::QuerySdkCompiled() noexcept
{
    return false;
}

bool PhotonRealtimeTransport::VerifySdkClientConstruction(
    [[maybe_unused]] std::string_view ApplicationIdentifier,
    std::string&                      OutRedactedDiagnostic) noexcept
{
    OutRedactedDiagnostic = "photon=stub_no_sdk";
    return false;
}

bool PhotonRealtimeTransport::ConfigureRoomAuthentication(const PhotonRoomConfiguration& Candidate)
{
    CloseChannel();
    ScrubIdentityToken();
    if (Candidate.ApplicationIdentifier.empty() || !VerifyJwtTokenCharacters(Candidate.EpicIdentityJwtToken))
    {
        AuthConfigured     = false;
        RoomPhase          = PhotonRoomPhase::Unconfigured;
        RedactedDiagnostic = "photon=stub_rejected_missing_appid_or_malformed_jwt";
        return false;
    }

    Configuration      = Candidate;
    AuthConfigured     = true;
    RoomPhase          = PhotonRoomPhase::ConfiguredReady;
    RedactedDiagnostic = RedactCredentialText(
        "photon=stub_validated; region=" + std::string(ResolvePhotonRegionCode(Configuration.BoundRegionCluster)) +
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
    Sdk->EndpointToParticipant[EndpointIdentifier] = RoomParticipantNumber;
}

void PhotonRealtimeTransport::ClearParticipantNumbers() noexcept
{
    if (Sdk)
    {
        Sdk->EndpointToParticipant.clear();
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
//                                           CHANNEL TRANSPORT & FAILOVER ROUTING
//------------------------------------------------------------------------------------------------------------------------

bool PhotonRealtimeTransport::OpenChannel() noexcept
{
    if (!AuthConfigured || SimulatedBridge == nullptr)
    {
        return false;
    }
    ChannelOpen            = true;
    RoomPhase              = PhotonRoomPhase::ActiveInRoom;
    LocalParticipantNumber = static_cast<int32_t>(LocalEndpoint);
    RoomParticipantCount   = 1u;
    ActiveRoomName         = Configuration.RoomName.empty() ? "FrontierSessionRoom" : Configuration.RoomName;
    return true;
}

void PhotonRealtimeTransport::CloseChannel() noexcept
{
    ChannelOpen            = false;
    LocalParticipantNumber = 0;
    RoomParticipantCount   = 0u;
    MeasuredRoundTripMs    = 0;
    ActiveRoomName.clear();
    RoomPhase = AuthConfigured ? PhotonRoomPhase::ConfiguredReady : PhotonRoomPhase::Unconfigured;
}

void PhotonRealtimeTransport::AdvanceChannel([[maybe_unused]] double Δt) noexcept
{
}

bool PhotonRealtimeTransport::TransmitDatagram(
    uint32_t                 TargetEndpointIdentifier,
    DeliveryChannel          Channel,
    std::span<const uint8_t> WireBytes)
{
    if (!ChannelOpen || SimulatedBridge == nullptr)
    {
        return false;
    }
    return SimulatedBridge->EnqueueFlightDatagram(LocalEndpoint, TargetEndpointIdentifier, Channel, WireBytes);
}

bool PhotonRealtimeTransport::ReceiveDatagram(PacketDatagram& OutDatagram)
{
    if (!ChannelOpen || SimulatedBridge == nullptr)
    {
        return false;
    }
    return SimulatedBridge->PopArrivedDatagram(LocalEndpoint, OutDatagram);
}

} // namespace Frontier::NetworkingSpace

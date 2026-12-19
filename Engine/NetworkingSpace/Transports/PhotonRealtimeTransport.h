/*============================================================================================================================================
                                                          PHOTONREALTIMETRANSPORT.H
============================================================================================================================================*/
// 🧩 Photon Realtime cloud room transport with Epic JWT custom authentication, relay region selection, participant routing, and stub parity

#pragma once

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/NetworkingSpace/Policies/AuthenticationScopePolicy.h"
#include "Engine/NetworkingSpace/Policies/TransportSelectionPolicy.h"
#include "Engine/NetworkingSpace/Transports/LoopbackTransport.h"
#include "Engine/NetworkingSpace/Transports/TransportInterface.h"

#include <cstdint>
#include <memory>
#include <span>
#include <string>
#include <string_view>

namespace Frontier::NetworkingSpace
{

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENUMERATIONS
//------------------------------------------------------------------------------------------------------------------------

enum class PhotonRoomPhase : uint8_t
{
    Unconfigured       = 0, // [-] - Missing ApplicationIdentifier or malformed Epic JWT
    ConfiguredReady    = 1, // [-] - Authentication inputs verified; ready to open room channel
    ConnectingCloud    = 2, // [-] - Authenticating against Photon Master Server with Epic JWT
    SelectingRegion    = 3, // [-] - Pinning minimax RelayRegionCluster on Photon NameServer
    JoiningRoom        = 4, // [-] - JoinOrCreateRoom operation in progress
    ActiveInRoom       = 5, // [-] - Joined target Photon room (or deterministic loopback switch active)
    DisconnectingCloud = 6, // [-] - Graceful room departure in progress
    Failed             = 7, // [-] - Authentication, region selection, or room join failed
};

//------------------------------------------------------------------------------------------------------------------------
//                                                       STRUCTURES
//------------------------------------------------------------------------------------------------------------------------

struct PhotonRoomConfiguration
{
    std::string        ApplicationIdentifier   {};                                       // [-] - Non-secret Photon AppId GUID
    std::string        EpicIdentityJwtToken    {};                                       // [-] - Short-lived Epic JWT (scrubbed after use)
    RelayRegionCluster BoundRegionCluster      = RelayRegionCluster::EuCentralFrankfurt; // [-] - Minimax selected global relay cluster
    std::string        EpicUserIdentifier      {};                                       // [-] - Epic Account ID or Product User ID
    std::string        DisplayName             {};                                       // [-] - Optional signed-in player display name
    std::string        RoomName                {"FrontierSessionRoom"};                  // [-] - Target Photon room identifier
    std::string        ApplicationVersion      {"1.0.0"};                                // [-] - Photon matchmaking version partition
    uint8_t            MaximumRoomParticipants = 16u;                                    // [-] - Room participant cap (0 = server default)
};

//------------------------------------------------------------------------------------------------------------------------
//                                                  FUNCTION PROTOTYPES
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] constexpr std::string_view ResolvePhotonRegionCode(RelayRegionCluster Cluster) noexcept
{
    switch (Cluster)
    {
    case RelayRegionCluster::UsEastVirginia:     return "us";
    case RelayRegionCluster::EuCentralFrankfurt: return "eu";
    case RelayRegionCluster::AsiaSingapore:      return "asia";
    case RelayRegionCluster::AsiaTokyo:          return "jp";
    }
    return "eu";
}

//------------------------------------------------------------------------------------------------------------------------
//                                                        CLASSES
//------------------------------------------------------------------------------------------------------------------------

class PhotonRealtimeTransport final
{
public:
    PhotonRealtimeTransport();
    ~PhotonRealtimeTransport() noexcept;

    PhotonRealtimeTransport(const PhotonRealtimeTransport&)            = delete;
    PhotonRealtimeTransport& operator=(const PhotonRealtimeTransport&) = delete;
    PhotonRealtimeTransport(PhotonRealtimeTransport&&) noexcept;
    PhotonRealtimeTransport& operator=(PhotonRealtimeTransport&&) noexcept;

    [[nodiscard]] bool ConfigureRoomAuthentication(const PhotonRoomConfiguration& Candidate);
    void               AttachSimulatedBridgeSwitch(LoopbackPacketSwitch* BridgeSwitch, uint32_t LocalEndpointIdentifier) noexcept;
    [[nodiscard]] bool InjectSimulatedRoomFailure() noexcept;
    void               RegisterParticipantNumber(uint32_t EndpointIdentifier, int32_t RoomParticipantNumber) noexcept;
    void               ClearParticipantNumbers() noexcept;
    void               ScrubIdentityToken() noexcept;

    [[nodiscard]] bool OpenChannel() noexcept;
    void               CloseChannel() noexcept;
    void               AdvanceChannel(double Δt) noexcept;

    [[nodiscard]] bool TransmitDatagram(
        uint32_t                 TargetEndpointIdentifier,
        DeliveryChannel          Channel,
        std::span<const uint8_t> WireBytes);

    [[nodiscard]] bool ReceiveDatagram(PacketDatagram& OutDatagram);

    [[nodiscard]] TransportChannelCategory QueryChannelCategory() const noexcept { return TransportChannelCategory::PhotonRealtime; }
    [[nodiscard]] bool                     QueryChannelOperational() const noexcept { return ChannelOpen; }
    [[nodiscard]] bool                     QueryChannelReady() const noexcept { return AuthConfigured && (QuerySdkCompiled() || SimulatedBridge != nullptr); }
    [[nodiscard]] RelayRegionCluster       QueryBoundRegionCluster() const noexcept { return Configuration.BoundRegionCluster; }
    [[nodiscard]] PhotonRoomPhase          QueryRoomPhase() const noexcept { return RoomPhase; }
    [[nodiscard]] int32_t                  QueryLocalParticipantNumber() const noexcept { return LocalParticipantNumber; }
    [[nodiscard]] uint32_t                 QueryRoomParticipantCount() const noexcept { return RoomParticipantCount; }
    [[nodiscard]] int32_t                  QueryMeasuredRoundTripMs() const noexcept { return MeasuredRoundTripMs; }
    [[nodiscard]] std::string_view         InspectActiveRoomName() const noexcept { return ActiveRoomName; }
    [[nodiscard]] static bool              QuerySdkCompiled() noexcept;
    [[nodiscard]] static bool              VerifySdkClientConstruction(std::string_view ApplicationIdentifier, std::string& OutRedactedDiagnostic) noexcept;
    [[nodiscard]] std::string_view         InspectRedactedDiagnostic() const noexcept { return RedactedDiagnostic; }

private:
    struct SdkRuntimeInstance;

    std::unique_ptr<SdkRuntimeInstance> Sdk                    {};
    PhotonRoomConfiguration             Configuration          {};
    LoopbackPacketSwitch*               SimulatedBridge        = nullptr;
    uint32_t                            LocalEndpoint          = 1u;
    PhotonRoomPhase                     RoomPhase              = PhotonRoomPhase::Unconfigured;
    int32_t                             LocalParticipantNumber = 0;
    uint32_t                            RoomParticipantCount   = 0u;
    int32_t                             MeasuredRoundTripMs    = 0;
    std::string                         ActiveRoomName         {};
    bool                                AuthConfigured         = false;
    bool                                ChannelOpen            = false;
    std::string                         RedactedDiagnostic     = "photon=unconfigured";
};

static_assert(PacketTransportChannel<PhotonRealtimeTransport>, "PhotonRealtimeTransport must satisfy PacketTransportChannel");

} // namespace Frontier::NetworkingSpace

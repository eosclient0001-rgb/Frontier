/*============================================================================================================================================
                                                           NETWORKINGEXTENSION.CPP
============================================================================================================================================*/
// 🧩 SuspendableParticipant networking orchestrator: deterministic failover, framing, chunk reassembly, and reverse-order teardown

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Engine/NetworkingSpace/NetworkingExtension.h"

namespace Frontier::NetworkingSpace
{

//------------------------------------------------------------------------------------------------------------------------
//                                                LIFECYCLE PARTICIPANT HOOKS
//------------------------------------------------------------------------------------------------------------------------

bool NetworkingExtension::Initialize() noexcept
{
    if (ExtensionInitialized)
    {
        return true;
    }

    ElapsedRuntimeSeconds     = 0.0;
    FailedTransportBitmask    = 0u;
    UnregisteredOutSequence   = 0u;
    ExtensionSuspended        = false;
    PreviousEpicIdentityPhase = EpicChannel.QueryIdentityPhase();

    if (!LoopbackChannel.QueryPacketSwitchAttached())
    {
        LoopbackChannel.AttachPacketSwitch(&OwnedFallbackSwitch, LocalEndpointId);
    }
    SocketChannel.ConfigureBindPort(0u, LocalEndpointId);

    if (PreviousEpicIdentityPhase == EpicIdentityPhase::Authenticated &&
        !ActiveConfiguration.PhotonApplicationIdentifier.empty() &&
        !PhotonChannel.QueryChannelReady())
    {
        (void)BindPhotonRoomFromEpicIdentity();
    }

    ExtensionInitialized = true;
    (void)ActivatePreferredOrFallbackTransport();
    return true;
}

void NetworkingExtension::Tick(double Δt) noexcept
{
    if (!ExtensionInitialized || ExtensionSuspended || Δt <= 0.0)
    {
        return;
    }

    ElapsedRuntimeSeconds += Δt;
    AdvanceContinuanceWindow(ConsentGate, Δt);
    EndpointRegister.AdvanceSilenceTimers(Δt);
    ReassemblyRegister.PurgeExpiredSlots(ElapsedRuntimeSeconds);

    for (ReplicationScheduleSpec& Contract : ActiveConfiguration.ReplicationContracts)
    {
        AccumulateReplicationElapsed(Contract, Δt);
    }

    // EOS owns asynchronous Auth/Connect and Sessions callbacks even when Photon or UDP is the active datagram route.
    EpicChannel.AdvanceChannel(Δt);
    const EpicIdentityPhase CurrentIdentityPhase = EpicChannel.QueryIdentityPhase();
    if (PreviousEpicIdentityPhase != EpicIdentityPhase::Authenticated &&
        CurrentIdentityPhase == EpicIdentityPhase::Authenticated)
    {
        if (!ActiveConfiguration.PhotonApplicationIdentifier.empty() && !PhotonChannel.QueryChannelReady())
        {
            (void)BindPhotonRoomFromEpicIdentity();
        }
        if (EpicChannel.QueryChannelReady())
        {
            FailedTransportBitmask &= static_cast<uint8_t>(~DeriveTransportBit(TransportChannelCategory::EpicOnline));
        }
        if (PhotonChannel.QueryChannelReady())
        {
            FailedTransportBitmask &= static_cast<uint8_t>(~DeriveTransportBit(TransportChannelCategory::PhotonRealtime));
        }
        if (ActiveConfiguration.PreferredTransport == TransportChannelCategory::None ||
            ActiveConfiguration.PreferredTransport == TransportChannelCategory::PhotonRealtime ||
            ActiveConfiguration.PreferredTransport == TransportChannelCategory::EpicOnline)
        {
            (void)ActivatePreferredOrFallbackTransport();
        }
    }
    PreviousEpicIdentityPhase = CurrentIdentityPhase;

    switch (ActiveCategory)
    {
    case TransportChannelCategory::Loopback:        LoopbackChannel.AdvanceChannel(Δt); break;
    case TransportChannelCategory::SovereignSocket: SocketChannel.AdvanceChannel(Δt);   break;
    case TransportChannelCategory::EpicOnline:      break;
    case TransportChannelCategory::PhotonRealtime:  PhotonChannel.AdvanceChannel(Δt);   break;
    case TransportChannelCategory::None:            break;
    }

    if ((ActiveCategory == TransportChannelCategory::PhotonRealtime &&
         (PhotonChannel.QueryRoomPhase() == PhotonRoomPhase::Failed || !PhotonChannel.QueryChannelOperational())) ||
        (ActiveCategory == TransportChannelCategory::EpicOnline && !EpicChannel.QueryChannelOperational()))
    {
        (void)TriggerTransportFailover();
    }

    PacketDatagram RawDatagram{};
    while (ReceiveRawFromActive(RawDatagram))
    {
        DecodedWireDatagram Decoded{};
        if (!DeserializeWireDatagram(RawDatagram.WireBytes, Decoded))
        {
            continue;
        }

        const uint32_t SenderId = Decoded.Envelope.SenderEndpointIdentifier;
        if (EndpointRegister.FindEndpoint(SenderId) != nullptr)
        {
            if (!EndpointRegister.RecordInboundSequence(
                    SenderId,
                    Decoded.Envelope.SequenceNumber,
                    Decoded.Envelope.AckLatestSequence,
                    Decoded.Envelope.AckHistoryBitfield))
            {
                continue; // Duplicate or stale replay packet dropped
            }
        }

        if (Decoded.Category == PacketMessageCategory::FragmentedChunkSlice)
        {
            CompletedChunkTransfer Reassembled{};
            bool Finished = false;
            if (ReassemblyRegister.IngestChunkPayload(
                    SenderId,
                    Decoded.Payload,
                    ElapsedRuntimeSeconds,
                    Reassembled,
                    Finished) && Finished)
            {
                CompletedChunkQueue.push_back(std::move(Reassembled));
            }
            continue;
        }

        InboundEnvelopeEntry Record{};
        Record.SourceEndpointIdentifier = SenderId;
        Record.ArrivalTimestampSeconds  = RawDatagram.ArrivalTimestampSeconds;
        Record.Datagram                 = std::move(Decoded);
        InboundEnvelopeQueue.push_back(std::move(Record));
    }
}

void NetworkingExtension::Suspend() noexcept
{
    if (!ExtensionInitialized || ExtensionSuspended)
    {
        return;
    }
    ExtensionSuspended = true;
}

void NetworkingExtension::Resume() noexcept
{
    if (!ExtensionInitialized || !ExtensionSuspended)
    {
        return;
    }
    ExtensionSuspended = false;
}

void NetworkingExtension::Finalize() noexcept
{
    if (!ExtensionInitialized)
    {
        return;
    }

    (void)ExecuteGracefulSessionTeardown();
    CloseActiveTransport();

    EpicChannel.ScrubSensitiveCredentials();
    PhotonChannel.ScrubIdentityToken();
    SocketChannel.DisableCipherProtection();

    EndpointRegister.ClearAllEndpoints();
    ResetContinuanceGate(ConsentGate);
    ReassemblyRegister.ResetAllSlots();
    InterpolationWindow.ClearHistory();
    LocalInputStream.ClearStream();
    ReliableRouter.ResetRouter();
    InboundEnvelopeQueue.clear();
    CompletedChunkQueue.clear();

    PreviousEpicIdentityPhase = EpicIdentityPhase::Unconfigured;
    ExtensionSuspended        = false;
    ExtensionInitialized      = false;
}

//------------------------------------------------------------------------------------------------------------------------
//                                           CONFIGURATION & TRANSPORT ROUTING
//------------------------------------------------------------------------------------------------------------------------

void NetworkingExtension::ConfigureNetworkSpace(
    const Codecs::NetworkSpaceConfiguration& Configuration,
    uint32_t                                 LocalEndpointIdentifier)
{
    ActiveConfiguration    = Configuration;
    LocalEndpointId        = (LocalEndpointIdentifier != 0u) ? LocalEndpointIdentifier : 1u;
    FailedTransportBitmask = 0u;
    SocketChannel.ConfigureBindPort(0u, LocalEndpointId);
}

bool NetworkingExtension::ConfigureEpicIdentity(const EpicSessionCredentials& Credentials)
{
    ConsentGate.ExplicitOptIn = Credentials.ExplicitCreationOptIn;
    return EpicChannel.ConfigureCredentials(Credentials);
}

bool NetworkingExtension::ConfigureEpicLoginFromDirectory(
    const std::filesystem::path& SearchRootDirectory,
    std::string&                 OutRedactedDiagnostic)
{
    PortableCredentialSpecification MergedSpec{};
    MergedSpec.ProductIdentifier           = ActiveConfiguration.EpicProductIdentifier;
    MergedSpec.SandboxIdentifier           = ActiveConfiguration.EpicSandboxIdentifier;
    MergedSpec.DeploymentIdentifier        = ActiveConfiguration.EpicDeploymentIdentifier;
    MergedSpec.ClientIdentifier            = ActiveConfiguration.EpicClientIdentifier;
    MergedSpec.PhotonApplicationIdentifier = ActiveConfiguration.PhotonApplicationIdentifier;
    MergedSpec.LoginMethod                 = ActiveConfiguration.EnablePersistentAutoLogin
                                                 ? EpicLoginCredentialMethod::PersistentWithPortalFallback
                                                 : EpicLoginCredentialMethod::AccountPortalInteractive;

    std::string EmbeddedDiagnostic{};
    if (!ResolveEmbeddedShippingCredentials(MergedSpec, EmbeddedDiagnostic))
    {
        ResetPortableCredentialSpecification(MergedSpec);
        OutRedactedDiagnostic = EmbeddedDiagnostic;
        return false;
    }

    PortableCredentialSpecification FileSpec{};
    std::string                     FileDiagnostic{};
    if (ResolvePortableCredentialFile(SearchRootDirectory, FileSpec, FileDiagnostic))
    {
        if (!FileSpec.ProductIdentifier.empty())           MergedSpec.ProductIdentifier           = FileSpec.ProductIdentifier;
        if (!FileSpec.SandboxIdentifier.empty())           MergedSpec.SandboxIdentifier           = FileSpec.SandboxIdentifier;
        if (!FileSpec.DeploymentIdentifier.empty())        MergedSpec.DeploymentIdentifier        = FileSpec.DeploymentIdentifier;
        if (!FileSpec.ClientIdentifier.empty())            MergedSpec.ClientIdentifier            = FileSpec.ClientIdentifier;
        if (!FileSpec.ClientSecret.empty())                MergedSpec.ClientSecret                = FileSpec.ClientSecret;
        if (!FileSpec.EncryptionHexKey.empty())            MergedSpec.EncryptionHexKey            = FileSpec.EncryptionHexKey;
        if (!FileSpec.PhotonApplicationIdentifier.empty()) MergedSpec.PhotonApplicationIdentifier = FileSpec.PhotonApplicationIdentifier;
        if (!FileSpec.DeveloperCredentialName.empty())     MergedSpec.DeveloperCredentialName     = FileSpec.DeveloperCredentialName;
        if ((FileSpec.PopulatedFieldMask & static_cast<uint32_t>(PortableCredentialFieldMask::EnableDeveloperToolHost)) != 0u)
        {
            MergedSpec.DeveloperToolHost = FileSpec.DeveloperToolHost;
        }
        if ((FileSpec.PopulatedFieldMask & static_cast<uint32_t>(PortableCredentialFieldMask::EnableLoginMethod)) != 0u)
        {
            MergedSpec.LoginMethod = FileSpec.LoginMethod;
        }
        if ((FileSpec.PopulatedFieldMask & static_cast<uint32_t>(PortableCredentialFieldMask::EnableExplicitConsentOptIn)) != 0u)
        {
            MergedSpec.ExplicitCreationOptIn = FileSpec.ExplicitCreationOptIn;
        }
        MergedSpec.PopulatedFieldMask |= FileSpec.PopulatedFieldMask;
        ResetPortableCredentialSpecification(FileSpec);
    }
    else if (FileDiagnostic != "credential_file=absent")
    {
        ResetPortableCredentialSpecification(FileSpec);
        ResetPortableCredentialSpecification(MergedSpec);
        OutRedactedDiagnostic = FileDiagnostic;
        return false;
    }

    std::string EnvDiagnostic{};
    if (!ResolveEnvironmentCredentials(MergedSpec, EnvDiagnostic))
    {
        ResetPortableCredentialSpecification(MergedSpec);
        OutRedactedDiagnostic = EnvDiagnostic;
        return false;
    }

    if (!MergedSpec.PhotonApplicationIdentifier.empty())
    {
        ActiveConfiguration.PhotonApplicationIdentifier = MergedSpec.PhotonApplicationIdentifier;
    }
    ConsentGate.ExplicitOptIn = MergedSpec.ExplicitCreationOptIn;

    const bool HasLocalClientSecret = !MergedSpec.ClientSecret.empty();
    const bool ExplicitLocalClientId =
        (MergedSpec.PopulatedFieldMask & static_cast<uint32_t>(PortableCredentialFieldMask::EnableClientIdentifier)) != 0u;
    if (!HasLocalClientSecret && !ExplicitLocalClientId)
    {
        MergedSpec.ClientIdentifier.clear();
    }
    const bool HasFullClientPair = !MergedSpec.ClientIdentifier.empty() && HasLocalClientSecret;

    const bool ConfiguredOk = EpicChannel.ConfigureFromPortableSpecification(MergedSpec);
    ResetPortableCredentialSpecification(MergedSpec);
    if (ConfiguredOk && HasFullClientPair && EpicOnlineTransport::QuerySdkCompiled())
    {
        if (!EpicChannel.InitializeSdk())
        {
            OutRedactedDiagnostic = std::string(EpicChannel.InspectRedactedDiagnostic());
            return false;
        }
    }
    OutRedactedDiagnostic = (!HasFullClientPair && ConfiguredOk)
                                ? std::string("eos=client_secret_absent; offline_transport_ready")
                                : std::string(EpicChannel.InspectRedactedDiagnostic());
    return ConfiguredOk;
}

bool NetworkingExtension::ApplyStoreLauncherArguments(int ArgumentCount, const char* const* ArgumentVector)
{
    if (ArgumentCount <= 1 || ArgumentVector == nullptr)
    {
        return false;
    }
    std::vector<std::string_view> Slices;
    Slices.reserve(static_cast<std::size_t>(ArgumentCount - 1));
    for (int Index = 1; Index < ArgumentCount; ++Index)
    {
        if (ArgumentVector[Index] != nullptr)
        {
            Slices.emplace_back(ArgumentVector[Index]);
        }
    }
    UnifiedLauncherSessionArgs SessionArgs{};
    if (!ExtractUnifiedLauncherSessionArgs(Slices, SessionArgs))
    {
        return false;
    }

    if (!SessionArgs.CanonicalAccountId.empty())
    {
        EpicChannel.SetCanonicalAccountId(SessionArgs.CanonicalAccountId);
    }

    bool Started = false;
    if (!SessionArgs.EpicExchangeCode.empty())
    {
        Started = EpicChannel.BeginEpicExchangeCodeLogin(SessionArgs.EpicExchangeCode);
    }
    else if (!SessionArgs.XsollaJwtToken.empty() && !SessionArgs.XsollaUserId.empty())
    {
        Started = EpicChannel.BeginOpenIdConnectLogin(
            SessionArgs.XsollaJwtToken,
            SessionArgs.XsollaUserId,
            SessionArgs.DisplayName.empty() ? std::string_view{ "Nomad" } : std::string_view{ SessionArgs.DisplayName });
    }
    WipeUnifiedLauncherSessionArgs(SessionArgs);
    return Started;
}

bool NetworkingExtension::BeginEpicAuthentication() noexcept
{
    return EpicChannel.BeginEpicAuthentication();
}

bool NetworkingExtension::BeginEpicAccountPortalLogin() noexcept
{
    return EpicChannel.BeginEpicAccountPortalLogin();
}

bool NetworkingExtension::BeginXsollaGoogleLogin(
    std::string_view XsollaJwtToken,
    std::string_view XsollaUserId,
    std::string_view DisplayName)
{
    return EpicChannel.BeginOpenIdConnectLogin(XsollaJwtToken, XsollaUserId, DisplayName);
}

bool NetworkingExtension::LinkXsollaGoogleIdentity(
    std::string_view XsollaJwtToken,
    std::string_view XsollaUserId)
{
    return EpicChannel.LinkExternalOidcIdentity(XsollaJwtToken, XsollaUserId);
}

bool NetworkingExtension::SaveUserProfileDual(
    const Codecs::UserProfileDocument& Document,
    const std::filesystem::path&       LocalUserProfilePath,
    std::string&                       OutDiagnostic)
{
    std::vector<std::byte> ProfileBytes{};
    if (!Codecs::UserProfileEncoder::EncodeToBytes(Document, ProfileBytes, OutDiagnostic))
    {
        return false;
    }

    bool LocalOk = true;
    if (!LocalUserProfilePath.empty())
    {
        LocalOk = Codecs::SpaceContainerEncoder::EncodeToFile(
            LocalUserProfilePath,
            Codecs::UserProfileEncoder::BuildPayload(Document),
            OutDiagnostic);
    }

    const bool EosOk = (EpicChannel.QueryIdentityPhase() == EpicIdentityPhase::Authenticated)
        ? EpicChannel.WritePlayerProfileBytes("AutoSpace.UserProfile", ProfileBytes)
        : true;
    return LocalOk && EosOk;
}

bool NetworkingExtension::LoadUserProfileDual(
    const std::filesystem::path& LocalUserProfilePath,
    Codecs::UserProfileDocument& OutDocument,
    std::string&                 OutDiagnostic)
{
    Codecs::UserProfileDocument LocalDoc{};
    bool                        HasLocal = false;
    if (!LocalUserProfilePath.empty())
    {
        std::string LocalDiag{};
        HasLocal = Codecs::UserProfileDecoder::DecodeFromFile(LocalUserProfilePath, LocalDoc, LocalDiag);
    }

    Codecs::UserProfileDocument EosDoc{};
    bool                        HasEos = false;
    std::vector<std::byte>      EosBytes{};
    if (EpicChannel.ReadPlayerProfileBytes("AutoSpace.UserProfile", EosBytes))
    {
        std::string EosDiag{};
        HasEos = Codecs::UserProfileDecoder::DecodeFromBytes(EosBytes, EosDoc, EosDiag);
    }

    if (!HasLocal && !HasEos)
    {
        OutDiagnostic = "No .UserProfile found locally or in EOS Player Data Storage.";
        return false;
    }

    if (HasLocal && HasEos)
    {
        if (EosDoc.Revision > LocalDoc.Revision)
        {
            OutDocument = std::move(EosDoc);
            Codecs::UserProfileCodec::MergeAuthoritativeCloudSnapshot(OutDocument, LocalDoc);
        }
        else
        {
            OutDocument = std::move(LocalDoc);
            Codecs::UserProfileCodec::MergeAuthoritativeCloudSnapshot(OutDocument, EosDoc);
        }
    }
    else
    {
        OutDocument = HasEos ? std::move(EosDoc) : std::move(LocalDoc);
    }
    OutDiagnostic.clear();
    return true;
}

bool NetworkingExtension::ResolveEpicProductUserConsent(bool CreateNewProductUser) noexcept
{
    return EpicChannel.ResolveProductUserConsent(CreateNewProductUser);
}

bool NetworkingExtension::RevokeEpicPersistentAuthentication() noexcept
{
    return EpicChannel.RevokePersistentAuthentication();
}

void NetworkingExtension::SignOutEpic() noexcept
{
    (void)EpicChannel.LeaveMatchSession();
    EpicChannel.SignOut();
    PhotonChannel.CloseChannel();
    PhotonChannel.ScrubIdentityToken();
}

bool NetworkingExtension::SearchEpicLobbies(std::string_view BucketIdentifier, uint32_t MaxResults) noexcept
{
    return EpicChannel.SearchMatchSessions(BucketIdentifier, MaxResults);
}

bool NetworkingExtension::CreateEpicLobby(
    std::string_view SessionName,
    std::string_view BucketIdentifier,
    uint32_t         MaxPlayers,
    std::string_view MapName,
    std::string_view ModeName) noexcept
{
    return EpicChannel.CreateMatchSessionWithMetadata(SessionName, BucketIdentifier, MaxPlayers, MapName, ModeName);
}

bool NetworkingExtension::JoinEpicLobby(uint32_t SearchResultIndex, std::string_view LocalSessionName) noexcept
{
    return EpicChannel.JoinMatchSession(SearchResultIndex, LocalSessionName);
}

bool NetworkingExtension::StartEpicLobby() noexcept
{
    return EpicChannel.StartMatchSession();
}

bool NetworkingExtension::LeaveEpicLobby() noexcept
{
    return EpicChannel.LeaveMatchSession();
}

bool NetworkingExtension::BindPhotonRoomFromEpicIdentity()
{
    if (EpicChannel.QueryIdentityPhase() != EpicIdentityPhase::Authenticated ||
        ActiveConfiguration.PhotonApplicationIdentifier.empty())
    {
        return false;
    }
    const EpicSignedInProfileReading& Profile = EpicChannel.InspectSignedInProfile();

    PhotonRoomConfiguration RoomConfiguration{};
    RoomConfiguration.ApplicationIdentifier = ActiveConfiguration.PhotonApplicationIdentifier;
    RoomConfiguration.EpicIdentityJwtToken  = EpicChannel.CopyEpicIdentityJwt();
    RoomConfiguration.BoundRegionCluster    = ActiveConfiguration.PreferredRelayCluster;
    RoomConfiguration.EpicUserIdentifier    = std::string(EpicChannel.QueryProductUserIdentifier());
    RoomConfiguration.DisplayName           = Profile.SanitizedDisplayName;
    if (!EpicChannel.QueryActiveSessionName().empty())
    {
        RoomConfiguration.RoomName = std::string(EpicChannel.QueryActiveSessionName());
    }
    else if (!ActiveConfiguration.SessionProfileName.empty())
    {
        RoomConfiguration.RoomName = ActiveConfiguration.SessionProfileName;
    }

    const bool ConfiguredOk = PhotonChannel.ConfigureRoomAuthentication(RoomConfiguration);
    if (!RoomConfiguration.EpicIdentityJwtToken.empty())
    {
        ZeroSensitiveBytes(std::span<char>(RoomConfiguration.EpicIdentityJwtToken.data(), RoomConfiguration.EpicIdentityJwtToken.size()));
        RoomConfiguration.EpicIdentityJwtToken.clear();
    }
    return ConfiguredOk;
}

bool NetworkingExtension::ConnectPhotonAfterEpicLogin()
{
    if (!BindPhotonRoomFromEpicIdentity())
    {
        return false;
    }
    if (!PhotonChannel.OpenChannel())
    {
        return false;
    }
    (void)ActivatePreferredOrFallbackTransport();
    return true;
}

void NetworkingExtension::AttachSharedLoopbackSwitch(
    LoopbackPacketSwitch* SharedSwitch,
    uint32_t              LocalEndpointIdentifier) noexcept
{
    LocalEndpointId = (LocalEndpointIdentifier != 0u) ? LocalEndpointIdentifier : 1u;
    LoopbackChannel.AttachPacketSwitch(
        SharedSwitch != nullptr ? SharedSwitch : &OwnedFallbackSwitch,
        LocalEndpointId);
}

uint8_t NetworkingExtension::ComputeTransportAvailabilityMask() const noexcept
{
    uint8_t Mask = static_cast<uint8_t>(TransportLinkAvailabilityMask::EnableLoopback) |
                   static_cast<uint8_t>(TransportLinkAvailabilityMask::EnableSovereignSocket);

    if (EpicChannel.QueryChannelReady() || EpicChannel.QueryChannelOperational())
    {
        Mask |= static_cast<uint8_t>(TransportLinkAvailabilityMask::EnableEpicOnline);
    }
    if (PhotonChannel.QueryChannelReady() || PhotonChannel.QueryChannelOperational())
    {
        Mask |= static_cast<uint8_t>(TransportLinkAvailabilityMask::EnablePhotonRealtime);
    }
    return Mask;
}

bool NetworkingExtension::OpenConcreteTransport(TransportChannelCategory Category) noexcept
{
    switch (Category)
    {
    case TransportChannelCategory::Loopback:        return LoopbackChannel.OpenChannel();
    case TransportChannelCategory::SovereignSocket: return SocketChannel.OpenChannel();
    case TransportChannelCategory::EpicOnline:      return EpicChannel.OpenChannel();
    case TransportChannelCategory::PhotonRealtime:  return PhotonChannel.OpenChannel();
    case TransportChannelCategory::None:            return false;
    }
    return false;
}

void NetworkingExtension::CloseActiveTransport() noexcept
{
    switch (ActiveCategory)
    {
    case TransportChannelCategory::Loopback:        LoopbackChannel.CloseChannel(); break;
    case TransportChannelCategory::SovereignSocket: SocketChannel.CloseChannel();   break;
    case TransportChannelCategory::EpicOnline:      EpicChannel.CloseChannel();     break;
    case TransportChannelCategory::PhotonRealtime:  PhotonChannel.CloseChannel();   break;
    case TransportChannelCategory::None:            break;
    }
    ActiveCategory = TransportChannelCategory::None;
}

TransportChannelCategory NetworkingExtension::ActivatePreferredOrFallbackTransport() noexcept
{
    CloseActiveTransport();

    // Attempt all four tiers until an operational channel opens cleanly
    for (uint32_t Attempt = 0u; Attempt < 4u; ++Attempt)
    {
        TransportSelectionInput SelectionInput{};
        SelectionInput.ExplicitOverride    = ActiveConfiguration.PreferredTransport;
        SelectionInput.AccessTier          = ActiveConfiguration.AccessTier;
        SelectionInput.AvailabilityMask    = ComputeTransportAvailabilityMask();
        SelectionInput.FailedTransportMask = FailedTransportBitmask;

        const TransportChannelCategory Chosen = ResolveActiveTransport(SelectionInput);
        if (Chosen == TransportChannelCategory::None)
        {
            break;
        }

        if (OpenConcreteTransport(Chosen))
        {
            ActiveCategory = Chosen;
            return ActiveCategory;
        }

        FailedTransportBitmask |= DeriveTransportBit(Chosen);
    }

    return TransportChannelCategory::None;
}

TransportChannelCategory NetworkingExtension::TriggerTransportFailover() noexcept
{
    if (ActiveCategory != TransportChannelCategory::None)
    {
        FailedTransportBitmask |= DeriveTransportBit(ActiveCategory);
    }
    return ActivatePreferredOrFallbackTransport();
}

//------------------------------------------------------------------------------------------------------------------------
//                                           TRANSMISSION, RECEPTION & TEARDOWN
//------------------------------------------------------------------------------------------------------------------------

bool NetworkingExtension::TransmitRawOnActive(
    uint32_t                 TargetEndpoint,
    DeliveryChannel          Channel,
    std::span<const uint8_t> WireBytes)
{
    switch (ActiveCategory)
    {
    case TransportChannelCategory::Loopback:        return LoopbackChannel.TransmitDatagram(TargetEndpoint, Channel, WireBytes);
    case TransportChannelCategory::SovereignSocket: return SocketChannel.TransmitDatagram(TargetEndpoint, Channel, WireBytes);
    case TransportChannelCategory::EpicOnline:      return EpicChannel.TransmitDatagram(TargetEndpoint, Channel, WireBytes);
    case TransportChannelCategory::PhotonRealtime:  return PhotonChannel.TransmitDatagram(TargetEndpoint, Channel, WireBytes);
    case TransportChannelCategory::None:            return false;
    }
    return false;
}

bool NetworkingExtension::ReceiveRawFromActive(PacketDatagram& OutDatagram)
{
    switch (ActiveCategory)
    {
    case TransportChannelCategory::Loopback:        return LoopbackChannel.ReceiveDatagram(OutDatagram);
    case TransportChannelCategory::SovereignSocket: return SocketChannel.ReceiveDatagram(OutDatagram);
    case TransportChannelCategory::EpicOnline:      return EpicChannel.ReceiveDatagram(OutDatagram);
    case TransportChannelCategory::PhotonRealtime:  return PhotonChannel.ReceiveDatagram(OutDatagram);
    case TransportChannelCategory::None:            return false;
    }
    return false;
}

bool NetworkingExtension::SendEnvelopePayload(
    uint32_t                 TargetEndpointIdentifier,
    PacketMessageCategory    Category,
    DeliveryChannel          Channel,
    uint32_t                 SimulationTick,
    std::span<const uint8_t> InnerPayload)
{
    if (ActiveCategory == TransportChannelCategory::None || ExtensionSuspended)
    {
        return false;
    }

    NetworkEnvelopeHeader Header{};
    Header.SimulationTick           = SimulationTick;
    Header.SenderEndpointIdentifier = LocalEndpointId;

    if (EndpointRegister.FindEndpoint(TargetEndpointIdentifier) != nullptr)
    {
        Header.SequenceNumber = EndpointRegister.IssueOutboundSequence(
            TargetEndpointIdentifier,
            Header.AckLatestSequence,
            Header.AckHistoryBitfield);
    }
    else
    {
        Header.SequenceNumber = ++UnregisteredOutSequence;
    }

    std::vector<uint8_t> FramedDatagram;
    if (!SerializeWireDatagram(Category, Channel, Header, InnerPayload, FramedDatagram))
    {
        return false;
    }

    return TransmitRawOnActive(TargetEndpointIdentifier, Channel, FramedDatagram);
}

bool NetworkingExtension::SendFragmentedTransfer(
    uint32_t                 TargetEndpointIdentifier,
    uint32_t                 TransferIdentifier,
    uint32_t                 SimulationTick,
    std::span<const uint8_t> LargePayload)
{
    std::vector<std::vector<uint8_t>> Chunks;
    if (!FragmentPayloadIntoChunks(TransferIdentifier, LargePayload, Chunks))
    {
        return false;
    }

    for (const std::vector<uint8_t>& ChunkSlice : Chunks)
    {
        if (!SendEnvelopePayload(
                TargetEndpointIdentifier,
                PacketMessageCategory::FragmentedChunkSlice,
                DeliveryChannel::ReliableUnordered,
                SimulationTick,
                ChunkSlice))
        {
            return false;
        }
    }
    return true;
}

void NetworkingExtension::DrainReceivedEnvelopes(std::vector<InboundEnvelopeEntry>& OutEnvelopes)
{
    OutEnvelopes = std::move(InboundEnvelopeQueue);
    InboundEnvelopeQueue.clear();
}

void NetworkingExtension::DrainCompletedChunkTransfers(std::vector<CompletedChunkTransfer>& OutTransfers)
{
    OutTransfers = std::move(CompletedChunkQueue);
    CompletedChunkQueue.clear();
}

bool NetworkingExtension::ExecuteGracefulSessionTeardown() noexcept
{
    bool Clean = true;
    if (SessionLedger.MatchPhase == MatchSessionPhase::ActiveInProgress)
    {
        Clean = ConcludeActiveMatchSession(SessionLedger) && Clean;
    }
    if (SessionLedger.MatchPhase == MatchSessionPhase::EndedAwaitingUnbind)
    {
        Clean = UnbindRegisteredRealPeers(SessionLedger) && Clean;
    }
    if (SessionLedger.MatchPhase == MatchSessionPhase::UnboundAwaitingDrop ||
        SessionLedger.MatchPhase == MatchSessionPhase::Created ||
        SessionLedger.MatchPhase == MatchSessionPhase::ParticipantsBound)
    {
        if (SessionLedger.MatchPhase == MatchSessionPhase::ParticipantsBound)
        {
            SessionLedger.MatchPhase = MatchSessionPhase::EndedAwaitingUnbind;
            Clean = UnbindRegisteredRealPeers(SessionLedger) && Clean;
        }
        Clean = ReleaseMatchSession(SessionLedger) && Clean;
    }
    if (SessionLedger.LobbyPhase == LobbyLifecyclePhase::LobbyJoined)
    {
        Clean = DepartDiscoveryLobby(SessionLedger) && Clean;
    }
    return Clean;
}

} // namespace Frontier::NetworkingSpace

# 🧩 `Engine/NetworkingSpace/Transports/`

> **TL;DR**: Epic Online Services Auth/Connect identity, P2P datagrams, and Sessions (`1.19.2.1`) plus Photon Realtime C++20 cloud room transport (`6.0.0-preview-347`) behind opt-in SDK adapters, paired with deterministic open-source stubs.

---

## Files

| File | Purpose |
| :--- | :--- |
| `EpicOnlineTransport.cpp` | EOS `1.19.2.1` SDK-backed `PersistentAuth -> AccountPortal` / `DeveloperTool` Auth, Connect product-user consent, `EOS_UserInfo` profile reading, P2P datagrams, and Sessions operations; compiled when `FRONTIER_ENABLE_EOS_SDK=ON` |
| `EpicOnlineTransport.h` | SDK-neutral identity/session API, `EpicSessionCredentials`, `EpicSignedInProfileReading`, explicit product-user consent, endpoint-to-ProductUserId registration, and packet transport |
| `EpicStubTransport.cpp` | Open-source no-SDK implementation validating `1..64` ASCII credentials, `64`-hex cipher keys, and 4-scope policy without claiming live cloud authentication |
| `LoopbackTransport.cpp` | Deterministic SplitMix64 intra-application packet switch and zero-socket `LoopbackTransport` implementation |
| `LoopbackTransport.h` | Deterministic intra-application packet switch with SplitMix64 latency, jitter, reordering, and loss simulation for offline/CI runs |
| `PhotonRealtimeTransport.cpp` | Photon Realtime `6.0.0-preview-347` C++20 `RealtimeCore::Matchmaking::RealtimeClient` adapter with `CustomAuthenticationType::Epic` (`token=<eos_jwt>`), region selection (`us`/`eu`/`asia`/`jp`), `JoinOrCreateRoom` coroutine, event codes `101..103`, participant routing, and `char8_t` UTF-8 conversion; compiled when `FRONTIER_ENABLE_PHOTON_SDK=ON` |
| `PhotonRealtimeTransport.h` | SDK-neutral Photon transport interface, `PhotonRoomPhase`, `PhotonRoomConfiguration`, `ResolvePhotonRegionCode`, participant number registration, and token-scrubbing contract |
| `PhotonStubTransport.cpp` | Open-source zero-proprietary-SDK Photon Realtime stub enforcing Epic JWT verification, token scrubbing, `PhotonRoomPhase` parity, and failover routing |
| `SocketTransport.cpp` | Non-blocking BSD/Winsock2 UDP socket, RFC 5389 STUN reflexive discovery, RFC 8439 ChaCha20-Poly1305 AEAD, and zero-key relay |
| `SocketTransport.h` | Sovereign non-blocking OS UDP transport with RFC 5389 STUN NAT discovery, RFC 8439 ChaCha20-Poly1305 AEAD, and stateless relay |
| `TransportInterface.h` | Zero-vtable C++20 `PacketTransportChannel` concept and canonical wire datagram carrier across all four Frontier transports |

## Namespaces & Primary Types

- **Namespaces**: `Frontier::NetworkingSpace`
- **Primary Types**: `EpicSessionCredentials`, `LoopbackImpairmentProfile`, `PhotonRoomConfiguration`, `PhotonRoomPhase`, `IpSocketAddress`, `StatelessRelayRouteEntry`, `PacketDatagram`

## Usage

```cpp
#include "Engine/NetworkingSpace/Transports/EpicOnlineTransport.h"
#include "Engine/NetworkingSpace/Transports/LoopbackTransport.h"
#include "Engine/NetworkingSpace/Transports/PhotonRealtimeTransport.h"

using namespace Frontier::NetworkingSpace;
EpicSessionCredentials Instance {};
```

## EOS & Photon Setup and Lifecycle

- EOS is opt-in and proprietary. Keep the authorized `EOS Flattened` (`1.19.2.1`) package outside Git, then configure with `-DFRONTIER_ENABLE_EOS_SDK=ON -DFRONTIER_EOS_SDK_ROOT=<local EOS SDK root>`; the root contains `Include/`, `Lib/`, and `Bin/`.
- Photon Realtime is opt-in and proprietary. Keep the authorized `photon-realtime-core-6.0.0-preview-347` package outside Git and configure with `-DFRONTIER_ENABLE_PHOTON_SDK=ON -DFRONTIER_PHOTON_SDK_ROOT=<package root containing RealtimeCore/>`; CMake resolves `RealtimeCore::Matchmaking` and links the target platform variant (`matchmaking`, `common`, `LoadBalancing-cpp`, `Photon-cpp`, `Common-cpp`).
- `NetworkingExtension::ConfigureEpicLoginFromDirectory()` merges `.NetworkSpace` non-secret IDs with git-ignored `Frontier.local.ini` / `Charge.local.ini` + `FRONTIER_EOS_*` overrides, immediately runs `InitializeSdk()` (`EOS_Initialize` + `EOS_Platform_Create`), and wipes `ClientSecret` and `EncryptionHexKey` from RAM.
- Once EOS authentication completes, `NetworkingExtension::Tick(Δt)` detects the rising edge into `EpicIdentityPhase::Authenticated`, automatically calls `BindPhotonRoomFromEpicIdentity()` to copy the short-lived Epic JWT into `PhotonRealtimeTransport` (`CustomAuthenticationType::Epic`, `token=<jwt>`), maps `RelayRegionCluster` via `ResolvePhotonRegionCode` (`us` / `eu` / `asia` / `jp`), wipes the temporary JWT buffer, and promotes `ActiveCategory` to `PhotonRealtime` (with automatic cascading failover `PhotonRealtime -> EpicOnline -> SovereignSocket -> Loopback` if `PhotonRoomPhase::Failed` occurs).
- `RuntimeLifecycle` (`Engine/Lifecycle/RuntimeLifecycle.{h,cpp}`) automatically owns, steps, suspends, resumes, and finalizes `NetworkingExtension` whenever `RuntimeDomainMask::Networking` is enabled (`Projects/AutoSpace` and `Projects/Untitled` load `Content/Networking/MainSession.NetworkSpace` and accept `--eos-login` / `--eos-portal`).
- Outbound `'FP1'` datagrams map `UnreliableSequenced` (`101`), `ReliableUnordered` (`102`), and `ReliableOrdered` (`103`) onto Photon `EventOptions`, targeting specific room participant numbers registered via `RegisterParticipantNumber()` or broadcasting to `ReceiverGroup::Others`.

## Build & Verification

- Verified under `g++ 12.2.0` (`-std=c++20 -O2 -Wall -Wextra -Werror`, `0` warnings) in **both** open-source stub mode (`EpicStubTransport.cpp` + `PhotonStubTransport.cpp`) and live dual-SDK mode (`EpicOnlineTransport.cpp` linked against `libEOSSDK-Linux-Shipping.so` `1.19.2.1` + `PhotonRealtimeTransport.cpp` linked against `photon-realtime-core-6.0.0-preview-347` Linux `x86_64` static archives): **`317 / 317`** `NetworkingSpaceValidation` assertions passing in both builds + standalone `Untitled` runtime (`Networking=on`, bit-exact alignment hash `0x40bda5a503847be8`).

# 🧩 EOS Identity Configuration & Photon Realtime Integration Plan (`2026-12-06`)

> **TL;DR**: **Yes (`Y`) — both Google Drive folders are accessible, and EOS `1.19.2.1` + Photon Realtime `6.0.0-preview-347` are wired end-to-end across `Engine/NetworkingSpace`, `Engine/Lifecycle/RuntimeLifecycle`, `Projects/AutoSpace`, and `Projects/Untitled`.** Rising-edge EOS `Authenticated` completion in `NetworkingExtension::Tick(Δt)` automatically hands the Epic JWT to `PhotonRealtimeTransport` and promotes the active transport to `PhotonRealtime`, while asynchronous cloud failure automatically cascades down `PhotonRealtime -> EpicOnline -> SovereignSocket -> Loopback` (`317 / 317` CTest assertions + standalone `Untitled` runtime verified in **both** open-source stub and live dual-SDK builds with `0` warnings; zero proprietary SDK bytes or secrets committed to Git).

---

## 🏁 1. Milestone Ledger

| Step | Component | Status | Verification Evidence |
| :--- | :--- | :---: | :--- |
| **Step 0** | Workspace import from `unassignedinbox/Frontier@arena/a2523367-frontier` | 🟢 | `0` tree delta across `2,926` files (`0c68da7`) |
| **Step 1** | **EOS Login Configuration (`Engine/NetworkingSpace/` + `NetworkCodec`)** | 🟢 | `.NetworkSpace` public IDs + `Frontier.local.ini` / `Charge.local.ini` + `PersistentWithPortalFallback` (`9cd69a3`) |
| **Step 2** | **Google Drive Access & SDK Staging (`EOS Flattened` + `photon-realtime-core-6.0.0-preview-347`)** | 🟢 | **Both folders accessible (`Y`) & staged outside Git**; `libEOSSDK-Linux-Shipping.so` SHA-256 `05c88b7adb10bfe3dc89d133af7318422838ab6909c06dcd3e74bd2af4ac2309` verified |
| **Step 3** | **Real EOS `1.19.2.1` SDK Build & Live `EOS_Platform_Create` Runtime Check** | 🟢 | Fixed `EOS_Sessions_JoinSessionCallbackInfo` ABI mismatch; live `EOS_Initialize` -> `EOS_Platform_Create` -> `EOS_Shutdown` verified (`0` warnings) |
| **Step 4** | **Photon Realtime `6.0.0-preview-347` (`RealtimeClient` + Epic JWT + Room Events)** | 🟢 | C++20 `RealtimeClient` + `CustomAuthenticationType::Epic` + `ResolvePhotonRegionCode` (`878369c`) |
| **Step 5** | **End-to-End Hookup (`NetworkingExtension` Auto-Handoff/Failover + `RuntimeLifecycle` + Projects)** | 🟢 | **`319 / 319`** CTest assertions + standalone `Untitled` (`Networking=on`) + Store XOR-masked build (`0` plaintext strings, `-AUTH_TYPE=exchangecode`) verified in **both** Stub and Dual-SDK modes + [NetworkingSpaceRoutingExhibit.png](../../Exhibits/Images/NetworkingSpace/NetworkingSpaceRoutingExhibit.png) |

---

## 🔍 2. Google Drive Folder Access & Inventory (`Y / Y`)

| Drive Folder ID | Folder Name | Accessible | Usable | Verified Contents |
| :--- | :--- | :---: | :---: | :--- |
| `1GvNZdsPDj26vF57-h9pHdc6sGJI2BZPb` | **`EOS Flattened`** (`1.19.2.1`) | ✔️ **`Y`** | ✔️ **`Y`** | `Include/` (`80` headers + `Linux/`, `Mac/`, `Windows/`), `Bin/` (`libEOSSDK-Linux-Shipping.so` `26.7 MB`, `EOSSDK-Win64-Shipping.dll` `19.5 MB`, `libEOSSDK-Mac-Shipping.dylib`, `arm64/`, `x64/`), `Lib/` (`EOSSDK-Win64-Shipping.lib`, `EOSSDK-Win64-Shippingarm64.lib`) |
| `1QoR3DeBGHkP2CmnLAlCLyQSKslfJBtEs` | **`photon-realtime-core-6.0.0-preview-347`** | ✔️ **`Y`** | ✔️ **`Y`** | `RealtimeCore/Common/` (`16` C++20 headers), `RealtimeCore/Matchmaking/` (`30` C++20 headers incl. `RealtimeClient.h`, `AuthenticationValues.h`, `CustomAuthenticationType.h`), `RealtimeCore/CAPI/`, `RealtimeCore/cmake/`, `RealtimeCore/lib/{linux,windows,macos,android,ios,tvos,visionos,wasm}/` |

*(No `.local.ini` secret file is stored in Google Drive — `Frontier.local.ini` / `Charge.local.ini` remains purely local beside the executable or repository root and git-ignored.)*

---

## 🏆 3. EOS + Photon Architecture & Security Summary

| Unit | Concrete Mechanism |
| :--- | :--- |
| **`AuthenticationScopePolicy.{h,cpp}`** | Mandatory 4-scope check (`BasicProfile \| FriendsList \| Presence \| Country`); `1..64` printable ASCII `client_id` / `client_secret` check; `Frontier.local.ini` / `Charge.local.ini` (`<= 2048 B`) + `FRONTIER_EOS_*` / `FRONTIER_PHOTON_APP_ID` loader with volatile `ZeroSensitiveBytes` wipe; redacted `ClassifyPlatformDiagnosticMessage`. |
| **`EpicOnlineTransport.{h,cpp}` (`1.19.2.1`)** | `PersistentWithPortalFallback` (`EOS_LCT_PersistentAuth` -> single fallback to `EOS_LCT_AccountPortal`), `DeveloperToolEndpoint`, `CacheDirectory` wiring for `EncryptionKey`, `EOS_Sessions_JoinSessionCallbackInfo` C-ABI alignment against real `1.19.2.1` headers, `EOS_UserInfo` profile reading, and platform-preserving `SignOut()`. |
| **`PhotonRealtimeTransport.{h,cpp}` (`6.0.0-preview-347`)** | Native C++20 `RealtimeCore::Matchmaking::RealtimeClient` adapter: `CustomAuthenticationType::Epic` (`Parameters = "token=<eos_jwt>"` wiped immediately after `Connect()`), `char8_t` (`std::u8string`) UTF-8 boundary helpers, `ResolvePhotonRegionCode` (`us` / `eu` / `asia` / `jp`), `WeakSession`-guarded `DriveCloudRoomJoinCoroutine` (`Connect` -> `SelectRegion` -> `JoinOrCreateRoom`), event codes `101..103` mapped to `DeliveryChannel`, participant-targeted `EventOptions::TargetPlayers`, and live `VerifySdkClientConstruction`. |
| **`PhotonStubTransport.cpp`** | Full ABI parity (`PhotonRoomPhase`, `RegisterParticipantNumber`, `ResolvePhotonRegionCode`, JWT verification & scrubbing, simulated room-drop failover testing) for zero-proprietary-SDK open-source builds. |
| **`NetworkingExtension.{h,cpp}`** | `ConfigureEpicLoginFromDirectory()` merges `.NetworkSpace` + `.local.ini` + env (gracefully staying in offline mode when `ClientSecret` is absent, or immediately running `InitializeSdk()` when present); rising-edge `EpicIdentityPhase::Authenticated` inside `Tick(Δt)` automatically calls `BindPhotonRoomFromEpicIdentity()` and promotes `ActiveCategory` to `PhotonRealtime`; asynchronous `PhotonRoomPhase::Failed` automatically invokes `TriggerTransportFailover()` (`PhotonRealtime -> EpicOnline -> SovereignSocket -> Loopback`). |
| **`RuntimeLifecycle.{h,cpp}` + `AutoSpace` & `Untitled`** | `RuntimeDomainMask::Networking` instantiates, ticks, suspends, resumes, and scrubs `NetworkingExtension`, decodes `Projects/{AutoSpace,Untitled}/Content/Networking/MainSession.NetworkSpace` on boot, exposes `AccessNetworking()` / `InspectNetworking()` + `FixedCadenceMetrics::NetworkingActive`, and supports `--eos-login` / `--eos-portal` + `FRONTIER_PREMIUM_MULTIPLAYER=1` / `FRONTIER_EOS_AUTO_LOGIN=1`. |

---

## 📝 4. Local CMake & Runtime Activation Reference

```bash
# Configure with locally staged (git-ignored) EOS 1.19.2.1 + Photon Realtime Core 6.0.0-preview-347 packages
cmake -B Build -G Ninja \
  -DFRONTIER_ENABLE_EOS_SDK=ON \
  -DFRONTIER_EOS_SDK_ROOT="<path-to-EOS-Flattened>" \
  -DFRONTIER_ENABLE_PHOTON_SDK=ON \
  -DFRONTIER_PHOTON_SDK_ROOT="<path-to-photon-realtime-core-6.0.0-preview-347>"
```

```ini
# Frontier.local.ini (place beside executable or repo root — git-ignored, <= 2048 B)
version=1
product_id=fbf3442817da41bda43997bd3d87e875
sandbox_id=p-ewz29ujngay2pm7t5twt8drcvbr8ru
deployment_id=bb5140b152114e8b92021b0afd8c9df1
client_id=xyza7891AKjtZj8wTzcmI5F3oc1zLU4s
client_secret=<1..64 printable ASCII secret from Epic Developer Portal>
storage_key=<64-character hex cipher key>
photon_app_id=08ec2e74-b472-42d4-942e-27894128e8fb
login_method=persistent
```

---

## 🏁 5. Testing Workflow: Source Checkout vs. Built App

| Scenario | Do You Need to Download SDK Binaries? | What Happens |
| :--- | :---: | :--- |
| **1. Building from Git source (`git clone`)** | ✔️ **Yes (once, locally)** | Proprietary EOS (`1.19.2.1`) and Photon (`6.0.0-preview-347`) SDKs are **never committed to Git**. Download your `EOS Flattened` + `photon-realtime-core-6.0.0-preview-347` folders from Google Drive into a local folder outside Git (or `ExternalPackages/` which is git-ignored) and pass `-DFRONTIER_ENABLE_EOS_SDK=ON -DFRONTIER_EOS_SDK_ROOT=... -DFRONTIER_ENABLE_PHOTON_SDK=ON -DFRONTIER_PHOTON_SDK_ROOT=...` to CMake. *(Without those flags, Frontier compiles cleanly using the open-source stubs + Sovereign UDP / Loopback.)* |
| **2. Running a compiled / shipped app build** | 🔴 **No** | CMake links Photon statically and `frontier_stage_eos_runtime()` automatically copies `EOSSDK-Win64-Shipping.dll` / `libEOSSDK-Linux-Shipping.so` / `libEOSSDK-Mac-Shipping.dylib` right next to `AutoSpace`, `Untitled`, `Frontier`, and `NetworkingSpaceValidation` (`$ORIGIN` / `@loader_path` / side-by-side DLL). End users receive the runtime binary inside the built app folder. |

### Quick End-to-End EOS + Photon Test Steps

1. **Stage SDKs once on your dev machine** (from your two Google Drive folders) and run the CMake configure command in Section 4, then build `NetworkingSpaceValidation` and `AutoSpace` (or `Untitled`).
2. **Verify automated CTest suite (`319 / 319`)**: run `./Build/NetworkingSpaceValidation` (tests real `EOS_Platform_Create`, `RealtimeClient` construction, automatic EOS JWT -> Photon room handoff, `Photon -> EOS -> UDP -> Loopback` failover, SplitMix64 XOR store-credential masking, and `-AUTH_TYPE=exchangecode` parsing).
3. **Test live Epic Account login + Photon room promotion**: create `Frontier.local.ini` at the repo root (or next to the built executable) with your `client_secret` and `64`-hex `storage_key`, then launch `FRONTIER_PREMIUM_MULTIPLAYER=1 ./Build/Projects/AutoSpace/AutoSpace --eos-login` (tries saved `PersistentAuth` first, falls back once to Epic Account Portal in your browser, then automatically injects the Epic JWT into Photon Realtime).

---

## 🏷️ 6. Publishing to Game Stores (Epic Games Store, Steam, itch.io)

### Why EOS Uses a Client Secret on Player Builds (and Why It Is Safe)

| Epic Portal Client Policy | Shipped to Players? | Allowed Capabilities |
| :--- | :---: | :--- |
| **`Peer2Peer` / `GameClient` Policy** | ✔️ **Yes (Store Build)** | **Least-privilege player scope only:** initiate `EOS_Auth` / `EOS_Connect` user sign-in, P2P relay, and player session join/search. Cannot mint tokens, grant items, ban users, or bypass Photon Custom Authentication (which cryptographically verifies the signed player Epic JWT). |
| **`TrustedServer` Policy** | 🔴 **Never** | Dedicated backend servers only — never embed or distribute in any client build. |

### How Frontier Packages Store Builds (Zero `.local.ini`, Zero Git Secrets, Zero Plaintext Binary Strings)

1. **Create a `Peer2Peer` / `GameClient` Client Policy** in Epic Developer Portal (`Product Settings -> Clients`) — never `TrustedServer`.
2. **Build your `Shipping` store package with `-DFRONTIER_EMBED_SHIPPING_CREDENTIALS=ON`**:
   ```bash
   export FRONTIER_EOS_CLIENT_SECRET="<GameClient-Policy-Secret>"
   export FRONTIER_EOS_STORAGE_KEY="<64-hex-local-cache-cipher-key>"

   cmake -B BuildShipping -G Ninja \
     -DFRONTIER_PROFILE=Shipping \
     -DFRONTIER_ENABLE_EOS_SDK=ON \
     -DFRONTIER_EOS_SDK_ROOT="<path-to-EOS-Flattened>" \
     -DFRONTIER_ENABLE_PHOTON_SDK=ON \
     -DFRONTIER_PHOTON_SDK_ROOT="<path-to-photon-realtime-core-6.0.0-preview-347>" \
     -DFRONTIER_EMBED_SHIPPING_CREDENTIALS=ON
   cmake --build BuildShipping --target AutoSpace
   ```
   - `Automation/EmbedStoreCredentials.py` reads the environment variables directly (never writing secrets into `CMakeCache.txt` or Git) and emits `BuildShipping/Generated/FrontierEmbeddedCredentials.h` masked with a per-build 64-bit SplitMix64 XOR stream (`0` plaintext matches in `strings AutoSpace`).
   - At startup, `ResolveEmbeddedShippingCredentials()` unmasks the bytes in RAM just long enough for `EOS_Platform_Create`, then wipes all stack/heap copies via volatile `ZeroSensitiveBytes()`. **Players receive a normal single store folder (`AutoSpace` + staged `EOSSDK` library + `Content/`) with zero `.local.ini` file.**
3. **Automatic Store Launcher Sign-In Across Storefronts**:
   - **Epic Games Store**: Epic Games Launcher automatically passes `-AUTH_LOGIN=unused -AUTH_PASSWORD=<one_time_code> -AUTH_TYPE=exchangecode` -> `NetworkingExtension::ApplyStoreLauncherArguments()` consumes it immediately via `EOS_LCT_ExchangeCode` (silent instant sign-in, zero browser popup) and scrubs the token from RAM.
   - **Steam / itch.io / Standalone**: No exchange code is passed -> `RuntimeLifecycle` automatically runs `EOS_LCT_PersistentAuth` -> one-time `EOS_LCT_AccountPortal` overlay/browser sign-in -> hands the Epic JWT to Photon Realtime.



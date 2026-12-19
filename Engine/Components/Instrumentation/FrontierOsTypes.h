/*============================================================================================================================================
                                                        FRONTIEROSTYPES.H
============================================================================================================================================*/
// 🧩 1:1 C++20 data model for Frontier OS v3.7.2 ("Graphite") matching arena/5d73d190-frontier

#pragma once

#include "Engine/Components/Instrumentation/ModularGaugeComponents.h"

#include <array>
#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace Frontier::Components::Instrumentation::FrontierOs
{

enum class ThemeId : uint8_t
{
    Graphite = 0u, // "midnight" default (#0d0d0f / #111214)
    Black    = 1u, // "graphite" OLED (#000000)
    Day      = 2u, // "day" light (#eeeef1 / #ececef)
};

enum class AccentId : uint8_t
{
    OneBlue  = 0u, // #3e91ff / #8cbcff
    Teal     = 1u, // #1fbfb8 / #8de8e2
    Mint     = 2u, // #34c77b / #9fe8c0
    Lavender = 3u, // #8f7cff / #c6bcff
    Rose     = 4u, // #ff5c8a / #ffb3c8
    Crimson  = 5u, // #ff4b55 / #ffaab0
    Silver   = 6u, // #c7ccd6 / #ffffff
};

enum class IconShapeId : uint8_t
{
    Circle   = 0u, // 50%
    Squircle = 1u, // 30%
    Rounded  = 2u, // 16%
    Teardrop = 3u, // 50% 50% 50% 14%
    Square   = 4u, // 6%
};

enum class HomeWallSource : uint8_t
{
    Image   = 0u,
    Vehicle = 1u,
    Scene   = 2u,
    Solid   = 3u,
};

enum class AppId : uint8_t
{
    Store        = 0u,  // Marketplace
    Configurator = 1u,  // Tune
    Paint        = 2u,  // Paint
    Radio        = 3u,  // Team Radio
    Settings     = 4u,  // Settings
    Gallery      = 5u,  // Gallery
    Cockpit      = 6u,  // Cockpit
    Messaging    = 7u,  // Messages
    Exchange     = 8u,  // Exchange
    Energy       = 9u,  // Energy
    Online       = 10u, // Connect
    Finance      = 11u, // Wallet
    Lighting     = 12u, // Lighting
    Telemetry    = 13u, // Telemetry
    Newsstand    = 14u, // Magazines
    NeonDrift    = 15u, // Neon Drift
    LaneRush     = 16u, // Lane Rush
    Breaker      = 17u, // Brick Breaker
    Tiles2048    = 18u, // 2048 Tiles
    Count        = 19u,
    None         = 255u,
};

enum class ShellLayerMode : uint8_t
{
    Boot        = 0u,
    Lock        = 1u,
    Home        = 2u,
    Drawer      = 3u,
    Shade       = 4u,
    AppWindow   = 5u,
    Overview    = 6u,
    Screensaver = 7u,
};

enum class OverlayKind : uint8_t
{
    None      = 0u,
    Dialog    = 1u,
    Menu      = 2u,
    HeadsUp   = 3u,
    VolumeHud = 4u,
};

enum class TuneSection : uint8_t
{
    Overview   = 0u,
    Suspension = 1u,
    Drivetrain = 2u,
    Gearbox    = 3u,
    Tires      = 4u,
    Brakes     = 5u,
    Aero       = 6u,
    Engine     = 7u,

    TiresBrakes = Tires,
};

enum class PaintSection : uint8_t
{
    Colours  = 0u,
    Finishes = 1u,
    Liveries = 2u,
    Garage   = 3u,
};

enum class LightingSection : uint8_t
{
    Exterior = 0u,
    Interior = 1u,
    Scenes   = 2u,
};

enum class StoreSection : uint8_t
{
    Featured = 0u,
    Games    = 1u,
    Magazines= 2u,
    Themes   = 3u,
    Liveries = 4u,
    Clusters = 5u,
    Scenes   = 6u,
    Updates  = 7u,
};

enum class SettingsSection : uint8_t
{
    Connection     = 0u,
    Display        = 1u,
    Style          = 2u,
    Fonts          = 3u,
    Sound          = 4u,
    Notifications  = 5u,
    Apps           = 6u,
    UnitsRegion    = 7u,
    Accessibility  = 8u,
    AccountProfile = 9u,
    StatsRank      = 10u,
    System         = 11u,
    Screensaver    = 12u,
    // Compatibility aliases
    HomeLock       = Style,
    UnitsClock     = UnitsRegion,
    Storage        = AccountProfile,
    About          = System,
    Developer      = Screensaver,
};

enum class TelemetrySection : uint8_t
{
    Overview = 0u,
    Dynamics = 1u,
    Tires    = 2u,
    Lap      = 3u,
};

enum class OnlineSection : uint8_t
{
    Friends     = 0u,
    Lobbies     = 1u,
    LobbyRoom   = 2u,
    Leaderboard = 3u,
    Account     = 4u,
};

enum class ExchangeSection : uint8_t
{
    Markets  = 0u,
    Swap     = 1u,
    Buy      = 2u,
    Send     = 3u,
    Activity = 4u,
};

enum class EnergySection : uint8_t
{
    Overview   = 0u,
    Powertrain = 1u,
    Charge     = 2u,
    Settings   = 3u,
};

enum class FinanceSection : uint8_t
{
    Wallet  = 0u,
    Card    = 1u,
    Convert = 2u,
    History = 3u,
};

enum class PaintFinish : uint8_t
{
    Gloss    = 0u,
    Metallic = 1u,
    Pearl    = 2u,
    Satin    = 3u,
    Matte    = 4u,
    Chrome   = 5u,
    Carbon   = 6u,
};

enum class PaintZone : uint8_t
{
    Body     = 0u,
    Roof     = 1u,
    Accent   = 2u,
    Rims     = 3u,
    Calipers = 4u,
};

enum class LiveryType : uint8_t
{
    None       = 0u,
    TwinStripe = 1u,
    SideStripe = 2u,
    RaceNumber = 3u,
    TwoTone    = 4u,
};

struct ThemePalette
{
    RgbaColor Bg {};
    RgbaColor BgTop {};
    RgbaColor BgBottom {};
    RgbaColor AppBg {};
    RgbaColor Surface {};
    RgbaColor Surface2 {};
    RgbaColor Surface3 {};
    RgbaColor Edge {};
    RgbaColor Inset {};
    RgbaColor Raised {};
    RgbaColor Solid {};
    RgbaColor Solid2 {};
    RgbaColor Line {};
    RgbaColor Line2 {};
    RgbaColor Text {};
    RgbaColor Text2 {};
    RgbaColor Text3 {};
    RgbaColor Cta {};
    RgbaColor OnCta {};
    RgbaColor Glass {};
    RgbaColor Glass2 {};
    RgbaColor Scrim {};
    RgbaColor Tick {};
    RgbaColor Tick2 {};
    RgbaColor SlTrack {};
    RgbaColor SlFill {};
    RgbaColor SlThumb {};
    RgbaColor SlBox {};
    RgbaColor SlUnit {};
    RgbaColor SlEdge {};
    RgbaColor Accent {};
    RgbaColor Accent2 {};
    RgbaColor Ok      { 0.239f, 0.863f, 0.518f, 1.0f }; // #3ddc84
    RgbaColor Warn    { 1.000f, 0.824f, 0.247f, 1.0f }; // #ffd23f
    RgbaColor Bad     { 1.000f, 0.231f, 0.306f, 1.0f }; // #ff3b4e
    bool      IsLight = false;
};

struct NotificationItem
{
    uint32_t    Id = 0u;
    AppId       App = AppId::Settings;
    std::string AppName {};
    std::string Title {};
    std::string Text {};
    std::string TimeLabel {};
};

struct ZoneCoat
{
    RgbaColor   Color  { 0.847f, 0.867f, 0.890f, 1.0f };
    PaintFinish Finish = PaintFinish::Metallic;
};

struct VehicleTuneConfig
{
    int32_t     RideFrontMm      = 0;
    int32_t     RideRearMm       = 5;
    float       SpringFrontNmm   = 120.0f;
    float       SpringRearNmm    = 110.0f;
    int32_t     Bump             = 6;
    int32_t     Rebound          = 7;
    int32_t     ArbFront         = 6;
    int32_t     ArbRear          = 4;
    float       CamberFrontDeg   = -2.2f;
    float       CamberRearDeg    = -1.6f;
    float       ToeFrontDeg      = 0.0f;
    float       ToeRearDeg       = 0.15f;

    uint8_t     DrivetrainLayout = 0u; // 0=AWD, 1=RWD, 2=FWD
    int32_t     FrontSplitPct    = 35;
    uint8_t     DiffType         = 1u; // 0=open, 1=lsd, 2=locked
    int32_t     DiffPreloadPct   = 60;
    int32_t     AccelLockPct     = 45;
    int32_t     DecelLockPct     = 25;

    bool        ManualGearbox    = false;
    uint8_t     GearCount        = 7u;
    std::array<float, 8u> GearRatios { 3.36f, 2.57f, 1.97f, 1.51f, 1.15f, 0.88f, 0.68f, 0.56f };
    float       FinalDrive       = 3.42f;
    uint8_t     ShiftMode        = 1u; // 0=comfort, 1=sport, 2=race
    bool        LaunchControl    = true;
    bool        PaddleShifters   = true;

    uint8_t     TireCompound     = 1u; // 0=street, 1=sport, 2=semi, 3=slick, 4=offroad
    int32_t     PressFrontKpa    = 220;
    int32_t     PressRearKpa     = 228;
    int32_t     WidthFrontMm     = 265;
    int32_t     WidthRearMm      = 305;

    int32_t     BrakeBiasPct     = 58;
    int32_t     BrakePressurePct = 90;
    bool        CarbonDiscs      = true;

    int32_t     AeroFrontPct     = 30;
    int32_t     AeroRearPct      = 45;
    bool        RearWingEnabled  = true;

    uint8_t     EngineMap        = 2u; // 0=eco, 1=normal, 2=sport, 3=race
    float       BoostBar         = 1.2f;
    int32_t     RevLimitRpm      = 8200;
    int32_t     TractionControl  = 4;
    int32_t     AbsLevel         = 3;
    uint8_t     EscMode          = 1u; // 0=on, 1=sport, 2=off
};

struct VehiclePaintConfig
{
    PaintZone   ActiveZone   = PaintZone::Body;
    ZoneCoat    Body         { { 0.847f, 0.867f, 0.890f, 1.0f }, PaintFinish::Pearl };
    ZoneCoat    Roof         { { 0.051f, 0.059f, 0.071f, 1.0f }, PaintFinish::Gloss };
    ZoneCoat    Accent       { { 0.086f, 0.094f, 0.106f, 1.0f }, PaintFinish::Carbon };
    ZoneCoat    Rims         { { 0.125f, 0.137f, 0.149f, 1.0f }, PaintFinish::Satin };
    ZoneCoat    Calipers     { { 1.000f, 0.416f, 0.075f, 1.0f }, PaintFinish::Gloss };
    LiveryType  Livery       = LiveryType::None;
    RgbaColor   LiveryColor  { 0.95f, 0.96f, 0.98f, 1.0f };
    float       LiveryWidth  = 0.08f;
};

struct VehicleLightingConfig
{
    uint8_t     HeadlampMode    = 2u; // 0=Off, 1=Low, 2=Matrix, 3=Laser
    bool        DrlSignature    = true;
    bool        TailLights      = true;
    bool        SequentialInd   = true;
    bool        FogLights       = false;
    bool        UnderglowOn     = false;
    RgbaColor   UnderglowColor  { 0.243f, 0.569f, 1.000f, 1.0f };
    bool        PuddleLamp      = true;
    bool        AmbientOn       = true;
    RgbaColor   AmbientColor    { 0.243f, 0.569f, 1.000f, 1.0f };
    float       AmbientBright   = 0.75f;
    bool        DomeLight       = false;
    bool        ReadingLights   = false;
    float       Backlight       = 0.85f;
    uint8_t     ActiveScene     = 0u; // 0=Drive, 1=Welcome, 2=Showroom, 3=Track, 4=Stealth
    bool        AutoSchedule    = true;
};

struct SystemSettings
{
    ThemeId        Theme              = ThemeId::Graphite;
    AccentId       Accent             = AccentId::OneBlue;
    IconShapeId    IconShape          = IconShapeId::Circle;
    HomeWallSource HomeWall           = HomeWallSource::Solid;
    HomeWallSource LockWall           = HomeWallSource::Solid;
    uint8_t        HomeSceneIdx       = 0u;
    uint8_t        GalleryWallIdx     = 0u;
    float          Brightness         = 1.0f;
    bool           NightLight         = false;
    bool           Clock24h           = true;
    bool           MphUnits           = false;
    bool           FahrenheitUnits    = false;
    bool           PsiUnits           = true;
    bool           MilesUnits         = false;
    bool           DndEnabled         = false;
    bool           HeadsUpEnabled     = true;
    bool           UiSounds           = true;
    float          MasterVolume       = 0.70f;
    bool           VolumeMuted        = false;
    bool           SelfMicMuted       = false;
    bool           OnlineServices     = true;
    bool           CloudSave          = true;
    bool           Crossplay          = true;
    bool           AppearOffline      = false;
    bool           LocationEnabled    = true;
    bool           EcoMode            = false;
    bool           WifiOn             = true;
    bool           BluetoothOn        = true;
    bool           HighContrast       = false;
    bool           ReduceTransparency = false;
    bool           ShowFps            = false;
    uint8_t        ScreensaverMin     = 5u;
    uint8_t        ScreensaverScene   = 0u; // 0..7
    bool           ScreensaverClock   = true;
    std::string    DriverName         = "Nomad";
    std::string    AccountHandle      = "Vex_Kowalski";
    bool           SignedIn           = false;
    std::string    Region             = "Auto (EU-West)";
};

struct ArcadeGameState
{
    bool     Playing       = false;
    bool     Paused        = false;
    bool     GameOver      = false;
    int32_t  Score         = 0;
    int32_t  BestScore     = 0;
    float    ElapsedSec    = 0.0f;
    // Neon Drift
    float    CarX          = 952.0f;
    float    CarY          = 595.0f;
    float    CarAngleRad   = -0.35f;
    float    CarSpeed      = 0.0f;
    int32_t  Lap           = 1;
    // Lane Rush
    int32_t  PlayerLane    = 1;
    float    LaneScroll    = 0.0f;
    float    DistanceM     = 0.0f;
    std::array<float, 3u> TrafficY { -120.0f, -460.0f, -820.0f };
    std::array<uint8_t, 3u> TrafficLane { 0u, 2u, 1u };
    // Brick Breaker
    float    PaddleX       = 960.0f;
    float    BallX         = 960.0f;
    float    BallY         = 846.0f;
    float    BallVx        = 280.0f;
    float    BallVy        = -360.0f;
    bool     BallLaunched  = false;
    uint64_t BricksAlive   = 0x3FFFFFFFFFFFFull; // 50 bricks (5x10)
    // 2048
    std::array<uint16_t, 16u> Grid2048 {
        0u, 0u, 0u, 0u,
        0u, 0u, 0u, 2u,
        2u, 0u, 0u, 0u,
        0u, 0u, 0u, 0u
    };
    std::array<uint16_t, 16u> PrevGrid2048 {};
    int32_t  PrevScore2048 = 0;
    bool     CanUndo2048   = false;
};

enum class OnlinePageKind : uint8_t
{
    Start       = 0u, // Connect server selection landing page (EOS / Photon / GameLift / Dedicated)
    EosSignIn   = 1u, // Epic Online Services credential method picker
    Consent     = 2u, // Explicit EOS Connect continuance consent screen
    PortalHome  = 3u, // Signed-in Connect portal home
    Lobbies     = 4u, // EOS lobby search & join list
    CreateLobby = 5u, // Create & advertise EOS + Photon lobby
    LobbyRoom   = 6u, // Active lobby room + Photon bind + start session
};

struct OnlineLobbyEntry
{
    uint32_t    ResultIndex  = 0u;
    std::string SessionName  {};
    std::string HostName     {};
    std::string MapName      {};
    std::string ModeName     {};
    uint32_t    OpenSlots    = 0u;
    uint32_t    MaxPlayers   = 8u;
};

struct OnlineConnectState
{
    OnlinePageKind                Page                 = OnlinePageKind::Start;
    uint8_t                       SelectedBackend      = 0u; // 0=EOS, 1=Photon, 2=GameLift, 3=Dedicated
    uint8_t                       IdentityPhase        = 0u; // EpicIdentityPhase (0..6)
    uint8_t                       SessionPhase         = 0u; // EpicSessionPhase (0..8)
    bool                          PhotonBound          = false;
    bool                          PhotonOpen           = false;
    bool                          EosSdkCompiled       = false;
    bool                          GoogleLinked         = false;
    bool                          EpicLinked           = false;
    std::string                   CanonicalAccountId   {};
    uint64_t                      ProfileRevision      = 1ull;
    std::string                   PlayerName           = "Nomad";
    std::string                   ProductUserId        {};
    std::string                   StatusText           = "Not connected";
    std::string                   BucketId             = "AutoSpaceDefault";
    std::string                   ActiveSessionName    {};
    std::string                   ActiveMapName        {};
    std::string                   ActiveModeName       {};
    uint32_t                      ActiveMaxPlayers     = 8u;
    bool                          LocalReady           = false;
    uint8_t                       DraftLevelIdx        = 0u; // 0..6 (StudioLobby1..7)
    uint8_t                       DraftModeIdx         = 0u; // 0=Free Roam, 1=Time Attack, 2=Drift, 3=Ranked
    uint32_t                      DraftMaxPlayers      = 8u;
    std::vector<OnlineLobbyEntry> Lobbies              {};

    // Outbound UI -> NetworkingExtension action requests (drained by AutoSpace / host runtime)
    int8_t                        PendingSignInMethod  = -1; // -1=none, 0=AccountPortal, 1=Persistent, 2=DevAuth, 3=ExchangeCode, 4=XsollaGoogle
    int8_t                        PendingConsentChoice = 0;  // 0=none, 1=approve, 2=decline
    bool                          PendingSignOut       = false;
    bool                          PendingSearchLobbies = false;
    bool                          PendingCreateLobby   = false;
    int32_t                       PendingJoinLobbyIdx  = -1;
    bool                          PendingLeaveLobby    = false;
    bool                          PendingStartSession  = false;
    bool                          PendingBindPhoton    = false;
    bool                          PendingLinkSecondary = false;
    bool                          PendingSyncProfile   = false;
};

struct FrontierOsState
{
    SystemSettings        Settings {};
    VehicleTuneConfig     Tune {};
    VehiclePaintConfig    Paint {};
    VehicleLightingConfig Lighting {};

    ShellLayerMode        ShellMode     = ShellLayerMode::Home;
    AppId                 ForegroundApp = AppId::None;
    std::vector<AppId>    RecentApps    { AppId::Configurator, AppId::Paint, AppId::Store, AppId::Settings };
    OverlayKind           ActiveOverlay = OverlayKind::None;
    std::string           DialogTitle {};
    std::string           DialogBody {};
    std::string           ToastText {};
    float                 ToastTimerSec = 0.0f;

    // App sub-navigation states
    TuneSection           ActiveTuneSection      = TuneSection::Overview;
    bool                  TuneXrayEnabled        = false;
    PaintSection          ActivePaintSection     = PaintSection::Colours;
    LightingSection       ActiveLightingSection  = LightingSection::Exterior;
    StoreSection          ActiveStoreSection     = StoreSection::Featured;
    SettingsSection       ActiveSettingsSection  = SettingsSection::Connection;
    TelemetrySection      ActiveTelemetrySection = TelemetrySection::Overview;
    OnlineSection         ActiveOnlineSection    = OnlineSection::Friends;
    ExchangeSection       ActiveExchangeSection  = ExchangeSection::Markets;
    EnergySection         ActiveEnergySection    = EnergySection::Overview;
    FinanceSection        ActiveFinanceSection   = FinanceSection::Wallet;

    // App domain states
    uint8_t               SelectedClusterIdx     = 0u; // 0..4
    bool                  CockpitDisplayTab      = false;
    bool                  ClusterStartupSweep    = true;
    bool                  ClusterDriveAccents    = true;
    float                 ClusterBrightness      = 0.90f;

    uint8_t               PowertrainKind         = 3u; // 0=Gas, 1=Diesel, 2=Hybrid, 3=Electric
    float                 FuelChargePct          = 82.0f;
    float                 RangeKm                = 376.0f;
    float                 OutsideTempC           = 24.0f;
    int32_t               ChargeLimitPct         = 80;
    int32_t               LowWarningPct          = 15;
    uint8_t               RegenLevel             = 2u; // 0..3
    uint8_t               HybridMode             = 1u; // 0=EV, 1=Auto, 2=Sport, 3=Charge

    uint32_t              EpiccoinBalance        = 40000u;
    double                CreditsBalance         = 12500.0;
    double                PigmentBalance         = 1250.0;
    double                PixelcoinBalance       = 18400.0;
    double                GridcoinBalance        = 42.0;
    double                VoltcoinBalance        = 860.0;
    uint8_t               SelectedCoinIdx        = 1u; // EPC
    uint8_t               MembershipTier         = 0u; // 0=Carbon, 1=Titanium, 2=Aurum, 3=Iridium

    uint8_t               SelectedChatIdx        = 0u;
    uint8_t               SelectedRadioChan      = 0u;
    uint8_t               SelectedGalleryIdx     = 0u;
    bool                  GalleryLightboxOpen    = false;
    uint8_t               SelectedMagazineIdx    = 0u;
    uint8_t               SelectedGameIdx        = 0u;
    uint32_t              OwnedMask              = 0x0001u; // bitmask of owned items

    float                 CameraYawRad           = 2.3708f;
    float                 CameraPitchRad         = 0.28f;
    float                 CameraZoom             = 1.0f;
    float                 ScreensaverTimeSec     = 4.20f;
    bool                  ScreensaverPaused      = false;
    float                 ScrollY                = 0.0f;
    std::string           DrawerSearch {};
    std::string           SettingsSearch {};

    // Interactive app state (Exchange, Paint HSV, Lighting, Cockpit, Arcade)
    std::string           ExchangeAmountStr      = "0";
    uint8_t               ExchangeSellIdx        = 1u;
    uint8_t               ExchangeBuyIdx         = 2u;
    uint32_t              OwnedClusterMask       = 0x01u;
    uint8_t               EquippedClusterIdx     = 0u;
    uint32_t              InstalledAppsMask      = 0u;
    uint8_t               SelectedChatThread     = 1u;
    float                 PaintHue01             = 0.60f;
    float                 PaintSat01             = 0.05f;
    float                 PaintVal01             = 0.90f;
    float                 LightingBrightness     = 1.00f;
    int32_t               LightingKelvin         = 5600;
    int32_t               LightingLevel          = 0;
    uint8_t               LightingZoneIdx        = 0u;
    bool                  PendingVehicleSync     = false;
    bool                  TestDriveActive        = false;
    ArcadeGameState       Arcade                 {};
    OnlineConnectState    Online                 {};
    std::vector<std::string> ExtraChatMessages   {};

    // Notifications (matching reference defaults)
    std::vector<NotificationItem> Notifications {
        { 1u, AppId::Settings,  "Settings",    "Welcome to Frontier OS", "Swipe up for all apps · pull down for quick settings · long-press icons to rearrange", "now" },
    };

    // Clock fixed or driven by host
    uint32_t              ClockHour              = 14u;
    uint32_t              ClockMinute            = 32u;
    std::string           DateLongText           = "Wednesday 25 November";
    std::string           DateShortText          = "Wed 25 November";
};

[[nodiscard]] ThemePalette ResolveThemePalette(ThemeId Theme, AccentId Accent, bool HighContrast = false) noexcept;

struct AppCatalogMeta
{
    AppId       Id;
    const char* Key;
    const char* Name;
    const char* Category;
    bool        IsSystem;
    uint32_t    AtlasIndex;
    bool        HasUpdate;
};

[[nodiscard]] std::span<const AppCatalogMeta> QueryAppCatalog() noexcept;
[[nodiscard]] const AppCatalogMeta&           QueryAppMeta(AppId Id) noexcept;

} // namespace Frontier::Components::Instrumentation::FrontierOs

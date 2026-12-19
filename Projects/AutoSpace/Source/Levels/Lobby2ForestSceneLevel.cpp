/*============================================================================================================================================
                                                         LOBBY2FORESTSCENELEVEL.CPP
============================================================================================================================================*/
// 🧩 Lobby 2 · Forest Soundstage population inside single MainWorld.WorldSpace level (rocks, plants & leaves left blank)

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Source/Levels/WorkspaceLobbyWorldBuilder.h"

#include "Engine/Constants/MathConstants.h"

namespace AutoSpace
{

void BuildLobby2ForestStageLevel(IStudioLobbySceneBuilderContext& Ctx, const LobbyPolicy& Policy)
{
    using namespace Frontier;
    using namespace Frontier::GeometricRaster;
    using namespace Frontier::Mathematics;
    using namespace Frontier::World;

    const auto& VehicleTemplate = Ctx.InspectControlVehicle();
    const auto& Palette         = Ctx.InspectMaterialPalette();
    auto&       Scene           = Ctx.AccessWorldScene();

    const Axis3D HeroAimHtml { 0.0f, 1.10f, -0.35f };
    const Axis3D HeroAimZUp  = ConvertHtmlPositionToWorldZUp(HeroAimHtml.X, HeroAimHtml.Y, HeroAimHtml.Z);

    // 1. Vehicles Folder (4 cars; hero centered directly on stage since rocks/moss/wood/plants remain intentionally blank)
    const InstanceToken VehiclesFolder = Ctx.CreateFolderEntry("Vehicles", "Forest Soundstage lineup · 4 cars (rocks & botanical props left blank)", {});
    {
        const uint16_t SagePaint     = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "ForestSage", SrgbHexToLinearRgb(0x7ea689), 0.42f, 0.16f, 0.98f);
        const uint16_t SageBrake     = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "SageCaliper", SrgbHexToLinearRgb(0x8c9c7a), 0.35f, 0.22f, 0.85f);
        const uint16_t ObsidianPaint = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "ObsidianGloss", SrgbHexToLinearRgb(0x111319), 0.84f, 0.14f, 1.00f);
        const uint16_t WhitePaint    = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "AlpineWhite", SrgbHexToLinearRgb(0xeceff3), 0.18f, 0.16f, 0.98f);
        const uint16_t SilverPaint   = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "LiquidTitanium", SrgbHexToLinearRgb(0x9ca5b4), 0.92f, 0.18f, 0.95f);
        const uint16_t RedBrake      = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "CrimsonCaliper", SrgbHexToLinearRgb(0xb81d24), 0.35f, 0.20f, 0.85f);

        AppendSplitControlVehicleToLobby(
            Ctx, "vehicle-hero", "Hero Vehicle · Forest Stage", "ControlledIntegrator · Forest Sage center stage",
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, -0.35f), { 0.78f, -22.0f, 0.0f, 0.0f },
            SagePaint, SageBrake, VehiclesFolder, true);
        Ctx.IncrementVehicleCount();

        AppendSplitControlVehicleToLobby(
            Ctx, "vehicle-gt3", "Obsidian Coupe · Left Stage", "ControlledIntegrator · Companion coupe",
            ConvertHtmlPositionToWorldZUp(-11.8f, 0.0f, 4.2f), { 0.74f, -24.0f, 0.0f, 0.0f },
            ObsidianPaint, RedBrake, VehiclesFolder, true);
        Ctx.IncrementVehicleCount();

        AppendSplitControlVehicleToLobby(
            Ctx, "vehicle-tourer", "Alpine GT · Right Stage", "ControlledIntegrator · Companion coupe",
            ConvertHtmlPositionToWorldZUp(11.8f, 0.0f, 4.2f), { 0.74f, -156.0f, 0.0f, 0.0f },
            WhitePaint, RedBrake, VehiclesFolder, true);
        Ctx.IncrementVehicleCount();

        AppendSplitControlVehicleToLobby(
            Ctx, "vehicle-reserve", "Liquid Tourer · Reserve Bay", "ControlledIntegrator · Reserve vehicle",
            ConvertHtmlPositionToWorldZUp(10.8f, 0.0f, 9.4f), { 0.74f, -138.0f, 0.0f, 0.0f },
            SilverPaint, RedBrake, VehiclesFolder, true);
        Ctx.IncrementVehicleCount();
        (void)VehicleTemplate;
    }

    // 2. Forest Soundstage Set Folder (LED Backdrop, Concrete Floor, Ceiling Truss; rocks/fallen wood/ferns/grass omitted)
    const InstanceToken SetFolder = Ctx.CreateFolderEntry("Forest Soundstage Set", "Backlit forest LED backdrop, studio floor & truss (rocks/plants left blank)", {});
    {
        (void)Ctx.AppendSurfaceEntity(
            "l2-forest-backdrop", "Forest LED Backdrop & Flags",
            "Procedural studio.forest_backdrop · backlit LED volume & V-flats",
            BuildForestBackdropSurface({ 12.4f, 6.2f, 20.5f, 7.25f, true }, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, -5.65f),
            Palette.Resolve(StudioMaterialCode::ForestBackdrop), SetFolder, false);

        (void)Ctx.AppendSurfaceEntity(
            "studio-floor", "Studio Concrete Floor",
            "Procedural studio.tiled_floor · uniform matte studio concrete floor",
            BuildTiledFloorSurface({ 46.0f, 40.0f, 1.8f, false }, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 1.5f),
            Palette.Resolve(StudioMaterialCode::TiledFloor), SetFolder, false);

        (void)Ctx.AppendSurfaceEntity(
            "studio-ceiling", "Ribbed Ceiling & Truss",
            "Procedural studio.ceiling_truss · overhead studio truss",
            BuildCeilingTrussSurface({ 26.0f, 22.0f, 7.25f, 14u, true }, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, -0.8f),
            Palette.Resolve(StudioMaterialCode::CeilingRib), SetFolder, false);
    }

    // 3. Wind Fans, Stage Fog Machine, Volumetric Fog & Engine ParticleSpace Mist/Dust FX
    const InstanceToken AtmosFolder = Ctx.CreateFolderEntry("Wind, Fog & Particles FX", "StudioKit wind fans & fog machine + Engine AtmosphericWind, VolumetricFog & ParticleSpace", {});
    {
        const Axis3D DrumFanHtml { 4.25f, 0.0f, 0.65f };
        const HtmlAimAngles AimDrumFan = ComputeHtmlAimAngles({ DrumFanHtml.X, 0.72f, DrumFanHtml.Z }, HeroAimHtml);
        (void)Ctx.AppendSurfaceEntity(
            "l2-studio-fan", "StudioKit Large Drum Wind Fan",
            "StudioKit LargeDrumSetFan.glb · stage-right wheeled drum wind machine aimed across set",
            ConstructStudioKitSurface("LargeDrumSetFan.glb", Palette),
            ConvertHtmlPositionToWorldZUp(DrumFanHtml.X, DrumFanHtml.Y, DrumFanHtml.Z),
            Palette.Resolve(StudioMaterialCode::FanHousing), AtmosFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, AimDrumFan.YawDeg, 0.0f, 0.0f }));

        const Axis3D PedFanHtml { -4.25f, 0.0f, 2.85f };
        const HtmlAimAngles AimPedFan = ComputeHtmlAimAngles({ PedFanHtml.X, 1.27f, PedFanHtml.Z }, HeroAimHtml);
        (void)Ctx.AppendSurfaceEntity(
            "l2-pedestal-fan", "StudioKit Pedestal Set Wind Fan",
            "StudioKit PedestalSetFan.glb · stage-left pedestal wind machine aimed across set",
            ConstructStudioKitSurface("PedestalSetFan.glb", Palette),
            ConvertHtmlPositionToWorldZUp(PedFanHtml.X, PedFanHtml.Y, PedFanHtml.Z),
            Palette.Resolve(StudioMaterialCode::FanHousing), AtmosFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, AimPedFan.YawDeg, 0.0f, 0.0f }));

        const Axis3D FogMachHtml { 0.75f, 0.0f, 3.65f };
        const float FogMachYaw = ComputeHtmlAimForwardXYawDegrees(FogMachHtml, { 0.0f, 0.35f, -0.35f });
        (void)Ctx.AppendSurfaceEntity(
            "l2-fog-machine", "StudioKit 1500W Stage Fog Machine",
            "StudioKit StageFogMachine.glb · high-output stage haze generator feeding volumetric ground fog",
            ConstructStudioKitSurface("StageFogMachine.glb", Palette, { 1.28f, 0.0f, 0.0f, 0.0f }),
            ConvertHtmlPositionToWorldZUp(FogMachHtml.X, FogMachHtml.Y, FogMachHtml.Z),
            Palette.Resolve(StudioMaterialCode::DarkMetal), AtmosFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, FogMachYaw, 0.0f, 0.0f }));

        Ctx.AppendParticleEmitter(
            "l2-fog-mist", "Stage Fog Machine Mist Plume",
            "Frontier::ParticleSpace (mist-spray) · wind-advected haze droplets from StageFogMachine nozzle",
            "mist-spray", ConvertHtmlPositionToWorldZUp(0.55f, 0.28f, 3.15f), 320u, 85.0f, AtmosFolder);

        Ctx.AppendParticleEmitter(
            "l2-dust-particles", "Sunbeam Dust Particles",
            "Frontier::ParticleSpace (ground-dust) · 280 atmospheric stage dust motes",
            "ground-dust", ConvertHtmlPositionToWorldZUp(0.0f, 1.65f, -0.2f), 280u, 96.0f, AtmosFolder);

        AtmosphereInstanceParameters AtmoParams {};
        AtmoParams.RayleighScaleMeters    = 8000.0f;
        AtmoParams.MieScaleMeters         = 420.0f;
        AtmoParams.OzoneDensityMultiplier = 1.0f;
        AtmoParams.ObserverAltitudeMeters = 15.0f;
        AtmoParams.VisibilityEnabled      = true;
        Ctx.AppendAtmosphereEntity(
            "Soundstage Wind & Volumetric Fog",
            "AtmosphericWind + VolumetricFogSequence (LocalFogVolume + GodRays)",
            AtmoParams, AtmosFolder);
    }

    // 4. Lighting Rigs
    const InstanceToken LightFolder = Ctx.CreateFolderEntry("Lights", "Softbox, warm sun Fresnel & studio bounce rigs", {});
    if (Policy.EnableStudioLightingRigs)
    {
        const StudioBuiltMesh SbWithTruss = MergeStudioBuiltMeshParts({
            { ConstructStudioKitSurface("LightingTruss.glb", Palette), ConvertHtmlPositionToWorldZUp(-1.35f, 0.34f, -1.57f) },
            { ConstructStudioKitSurface("LightingTruss.glb", Palette), ConvertHtmlPositionToWorldZUp( 1.35f, 0.34f, -1.57f) },
            { ConstructStudioKitSurface("LightingTruss.glb", Palette), ConvertHtmlPositionToWorldZUp(-1.35f, 0.34f,  1.57f) },
            { ConstructStudioKitSurface("LightingTruss.glb", Palette), ConvertHtmlPositionToWorldZUp( 1.35f, 0.34f,  1.57f) },
            { ConstructSolidArcEquipmentSurface("OverheadSoftboxBank.solidarc", Palette, 0.0f, 0.0f, { 0.89f, 0.0f, 0.0f, 0.0f }), { 0.0f, 0.0f, 0.0f } },
        }, "ForestOverheadSoftboxWithTruss");
        const InstanceToken SbParent = Ctx.AppendSurfaceEntity(
            "rig-softbox-fixture", "Overhead Softbox & StudioKit Truss",
            "StudioKit LightingTruss.glb + OverheadSoftboxBank.solidarc · overhead silk softbox",
            SbWithTruss,
            ConvertHtmlPositionToWorldZUp(0.0f, 4.18f, -0.45f),
            Palette.Resolve(StudioMaterialCode::DarkMetal), LightFolder, false);
        const Axis3D SbLightPos = ConvertHtmlPositionToWorldZUp(0.0f, 4.18f, -0.45f);
        const auto SbQuad = ConstructAimedAreaQuadLight(SbLightPos, HeroAimZUp, 6.4f, 3.8f, { 1.10f, 1.15f, 1.22f });
        Scene.AreaLights.push_back(SbQuad);
        (void)Ctx.AppendLuminaireEntity("Overhead Softbox Area Light", "Rect Area Light · 6.4 x 3.8 m diffuser", "light:area", SbLightPos, { 2u, 1.10f, 1.15f, 1.22f, 22.0f, 125.0f, true }, SbParent, ComputeAreaQuadEulerDegrees(SbQuad));

        const Axis3D KeyPos = ConvertHtmlPositionToWorldZUp(-4.75f, 2.70f, 1.45f);
        const auto KeyLamp = ConstructAimedPhotometricSpotLight(KeyPos, HeroAimZUp, { 19.0f, 14.0f, 8.5f }, 24.0f, 2u);
        Scene.PhotometricRadiators.push_back(KeyLamp);
        (void)Ctx.AppendLuminaireEntity("Key Sun Fresnel IES Light", "IES Photometric · 3450 K warm woodland sunbeam", "light:ies", KeyPos, { 3u, 19.0f, 14.0f, 8.5f, 24.0f, 54.0f, true }, LightFolder, ComputePhotometricEulerDegrees(KeyLamp));

        const Axis3D UmbPos = ConvertHtmlPositionToWorldZUp(4.85f, 2.35f, 2.15f);
        const auto UmbQuad = ConstructAimedAreaQuadLight(UmbPos, HeroAimZUp, 1.55f, 1.55f, { 1.40f, 1.55f, 1.65f });
        Scene.AreaLights.push_back(UmbQuad);
        (void)Ctx.AppendLuminaireEntity("Umbrella Bounce Area Light", "Rect Area Light · ambient stage fill", "light:area", UmbPos, { 2u, 1.40f, 1.55f, 1.65f, 18.0f, 135.0f, true }, LightFolder, ComputeAreaQuadEulerDegrees(UmbQuad));

        const Axis3D RimPos = ConvertHtmlPositionToWorldZUp(-4.95f, 2.75f, -2.55f);
        const auto RimQuad = ConstructAimedAreaQuadLight(RimPos, HeroAimZUp, 1.05f, 0.62f, { 2.20f, 2.50f, 3.00f });
        Scene.AreaLights.push_back(RimQuad);
        (void)Ctx.AppendLuminaireEntity("Rim LED Area Light", "Rect Area Light · canopy edge rim", "light:area", RimPos, { 2u, 2.20f, 2.50f, 3.00f, 18.0f, 110.0f, true }, LightFolder, ComputeAreaQuadEulerDegrees(RimQuad));

        const Axis3D AccPos = ConvertHtmlPositionToWorldZUp(5.05f, 2.65f, -2.25f);
        const auto AccLamp = ConstructAimedPhotometricSpotLight(AccPos, HeroAimZUp, { 16.0f, 11.2f, 6.8f }, 22.0f, 2u);
        Scene.PhotometricRadiators.push_back(AccLamp);
        (void)Ctx.AppendLuminaireEntity("Accent Strobe IES Light", "IES Photometric · 3250 K warm sun-rim backlight", "light:ies", AccPos, { 3u, 16.0f, 11.2f, 6.8f, 22.0f, 52.0f, true }, LightFolder, ComputePhotometricEulerDegrees(AccLamp));
    }

    // 5. Camera Rigs & Crew Props
    const InstanceToken CamFolder = Ctx.CreateFolderEntry("Camera Rigs", "Editor camera & foreground StudioKit cinema tripod rig", {});
    (void)Ctx.AppendCameraEntity("Editor Camera", "Unrestricted 3D editor navigation camera", ConvertHtmlPositionToWorldZUp(5.45f, 2.05f, 7.15f), { 35.0f, 36.0f, 0.1f, 2500.0f, true }, CamFolder, true);
    if (Policy.EnableCameraRigs)
    {
        const Axis3D ForestCamHtml { -3.35f, 0.0f, 5.45f };
        constexpr float MountH     = 1.415f;
        const HtmlAimAngles CamAim = ComputeHtmlAimAngles({ ForestCamHtml.X, MountH, ForestCamHtml.Z }, HeroAimHtml);
        const Axis3D CamEuler      = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, CamAim.YawDeg, 0.0f, 0.0f });
        const InstanceToken ForestTripodTok = Ctx.AppendSurfaceEntity(
            "rig-forest-cam-tripod", "StudioKit Soundstage Cinema Tripod",
            "StudioKit CameraTripod.glb · twin-tube carbon tripod & fluid head",
            ConstructStudioKitSurface("CameraTripod.glb", Palette),
            ConvertHtmlPositionToWorldZUp(ForestCamHtml.X, ForestCamHtml.Y, ForestCamHtml.Z),
            Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, CamEuler);
        (void)Ctx.AppendSurfaceEntity(
            "rig-forest-cam-body", "StudioKit Soundstage Cinema Camera",
            "StudioKit ProductionCinemaCamera.glb · CNC cinema production camera",
            ConstructStudioKitSurface("ProductionCinemaCamera.glb", Palette, { 1.0f, 0.0f, CamAim.PitchDeg, 0.0f }),
            ConvertHtmlPositionToWorldZUp(ForestCamHtml.X, MountH, ForestCamHtml.Z),
            Palette.Resolve(StudioMaterialCode::DarkMetal), ForestTripodTok, true, CamEuler);
    }

    if (Policy.EnableCrewProps)
    {
        const InstanceToken PropsFolder = Ctx.CreateFolderEntry("Studio Props & Crew", "StudioKit Video Village cart & apple-box grip pack outside soundstage", {});
        (void)Ctx.AppendSurfaceEntity(
            "prop-workstation", "StudioKit Video Village Monitor Cart",
            "StudioKit VideoVillageCart.glb · calibrated 24-inch grading monitor & dual-shelf cart",
            ConstructStudioKitSurface("VideoVillageCart.glb", Palette),
            ConvertHtmlPositionToWorldZUp(6.4f, 0.0f, 6.85f), Palette.Resolve(StudioMaterialCode::DarkMetal), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, -28.0f, 0.0f, 0.0f }));
        const StudioBuiltMesh GripPackMesh = MergeStudioBuiltMeshParts({
            { ConstructStudioKitSurface("AppleBox.glb", Palette), { 0.0f, 0.0f, 0.0f } },
            { ConstructStudioKitSurface("AppleBox.glb", Palette, { 1.0f, 14.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.01f, 0.202f, 0.02f) },
            { ConstructStudioKitSurface("SandBag.glb", Palette, { 1.0f, -22.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(0.18f, 0.0f, 0.42f) },
            { ConstructStudioKitSurface("CableCoil.glb", Palette, { 1.0f, 18.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.24f, 0.0f, -0.46f) },
        }, "ForestGripAppleBoxPack");
        (void)Ctx.AppendSurfaceEntity(
            "prop-grip-cases", "StudioKit Apple-Boxes, Sandbag & Cable Coil",
            "StudioKit AppleBox.glb + SandBag.glb + CableCoil.glb · grip staging pack",
            GripPackMesh,
            ConvertHtmlPositionToWorldZUp(-6.8f, 0.0f, 6.55f), Palette.Resolve(StudioMaterialCode::TimberBench), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, 22.0f, 0.0f, 0.0f }));
    }

    Scene.Atmosphere.Medium.AtmosphereEnabled = false;
    Scene.Atmosphere.Solar.SolarEnabled       = false;
    Scene.Atmosphere.Clouds.CloudsEnabled     = false;
    Scene.Atmosphere.Stars.StarfieldEnabled   = false;
    for (auto& Moon : Scene.Atmosphere.Moons)
    {
        Moon.Visible = false;
    }

    // Engine Wind & Volumetric Fog Sequence (driven by StudioKit wind fans + StageFogMachine)
    Scene.Atmosphere.Wind.Enabled              = true;
    Scene.Atmosphere.Wind.SpeedMetersPerSecond = 3.8f;
    Scene.Atmosphere.Wind.BearingDegrees       = 135.0f;
    Scene.Atmosphere.Wind.GustStrength         = 0.35f;
    Scene.Atmosphere.Wind.GustFrequencyHz      = 0.45f;
    Scene.Atmosphere.Wind.Turbulence           = 0.42f;
    Scene.Atmosphere.Wind.Steadiness           = 0.72f;

    Scene.Atmosphere.Fog.HeightFog.Enabled             = true;
    Scene.Atmosphere.Fog.HeightFog.Density             = 0.012f;
    Scene.Atmosphere.Fog.HeightFog.FalloffHeightMeters = 6.5f;
    Scene.Atmosphere.Fog.HeightFog.BaseAltitudeMeters  = 0.0f;
    Scene.Atmosphere.Fog.HeightFog.SunScatterIntensity = 0.85f;
    Scene.Atmosphere.Fog.HeightFog.HeightColour        = { 0.78f, 0.86f, 0.82f };
    Scene.Atmosphere.Fog.HeightFog.FollowWind          = true;

    {
        LocalFogVolume StageBlanket {};
        StageBlanket.Enabled            = true;
        StageBlanket.FollowWind         = true;
        StageBlanket.WindSource         = WindCouplingSource::LocalFogWind;
        StageBlanket.Shape              = AtmosphericVolumeShape::Ellipsoid;
        StageBlanket.VolumeCenterMeters = ConvertHtmlPositionToWorldZUp(0.0f, 0.85f, -0.35f);
        StageBlanket.HalfExtentMeters   = { 7.2f, 5.8f, 1.35f };
        StageBlanket.EdgeSoftness       = 0.58f;
        StageBlanket.Density            = 0.16f;
        StageBlanket.Coverage           = 0.76f;
        StageBlanket.FeatureScaleMeters = 3.4f;
        StageBlanket.AnisotropyG        = 0.68f;
        StageBlanket.SelfShadowEnabled  = true;
        StageBlanket.FogTint            = { 0.86f, 0.91f, 0.88f };
        Scene.Atmosphere.Fog.LocalFogs.push_back(StageBlanket);

        LocalFogVolume NozzlePlume {};
        NozzlePlume.Enabled            = true;
        NozzlePlume.FollowWind         = true;
        NozzlePlume.WindSource         = WindCouplingSource::LocalFogWind;
        NozzlePlume.Shape              = AtmosphericVolumeShape::Ellipsoid;
        NozzlePlume.VolumeCenterMeters = ConvertHtmlPositionToWorldZUp(0.45f, 0.48f, 2.15f);
        NozzlePlume.HalfExtentMeters   = { 2.4f, 2.8f, 0.85f };
        NozzlePlume.EdgeSoftness       = 0.65f;
        NozzlePlume.Density            = 0.34f;
        NozzlePlume.Coverage           = 0.82f;
        NozzlePlume.FeatureScaleMeters = 1.8f;
        NozzlePlume.AnisotropyG        = 0.74f;
        NozzlePlume.SelfShadowEnabled  = true;
        NozzlePlume.FogTint            = { 0.90f, 0.94f, 0.92f };
        Scene.Atmosphere.Fog.LocalFogs.push_back(NozzlePlume);
    }

    Scene.Atmosphere.Fog.GodRays.Enabled            = true;
    Scene.Atmosphere.Fog.GodRays.Intensity          = 0.95f;
    Scene.Atmosphere.Fog.GodRays.AnisotropyG        = 0.76f;
    Scene.Atmosphere.Fog.GodRays.Density            = 0.55f;
    Scene.Atmosphere.Fog.GodRays.MaxDistanceMeters  = 45.0f;
    Scene.Atmosphere.Fog.GodRays.InteractWithClouds = false;
    Scene.Atmosphere.Fog.GodRays.InteractWithFog    = true;
    Scene.Atmosphere.Fog.GodRays.ShaftTint          = { 1.00f, 0.92f, 0.76f };

    Scene.Sun.SolarIrradiance                  = { 0.0f, 0.0f, 0.0f };
    Scene.SkyRadiance                          = { 0.018f, 0.024f, 0.022f };

    PerspectiveCameraBasis Cam {};
    Cam.CameraOrigin       = ConvertHtmlPositionToWorldZUp(5.45f, 2.05f, 7.15f);
    Cam.TargetPoint        = HeroAimZUp;
    Cam.WorldUpAxis        = { 0.0f, 0.0f, 1.0f };
    Cam.VerticalFovRadians = 36.0f * Constants::DegToRadFloat;
    Cam.ViewportWidthPx    = 1280u;
    Cam.ViewportHeightPx   = 720u;
    Cam.NearClipMeters     = 0.10f;
    Ctx.AppendCameraPreset({ "hero-34", "Hero 3/4 · Forest Stage", Cam });
}

} // namespace AutoSpace

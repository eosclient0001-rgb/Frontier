/*============================================================================================================================================
                                                       LOBBY1CYCLORAMALEVEL.CPP
============================================================================================================================================*/
// 🧩 Lobby 1 · Studio Lobby · Cyclorama population inside single MainWorld.WorldSpace level

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Source/Levels/WorkspaceLobbyWorldBuilder.h"

#include "Engine/Constants/MathConstants.h"

namespace AutoSpace
{

void BuildLobby1CycloramaLevel(IStudioLobbySceneBuilderContext& Ctx, const LobbyPolicy& Policy)
{
    using namespace Frontier;
    using namespace Frontier::GeometricRaster;
    using namespace Frontier::Mathematics;
    using namespace Frontier::World;

    const auto& Palette         = Ctx.InspectMaterialPalette();
    auto&       Scene           = Ctx.AccessWorldScene();

    const Axis3D HeroAimHtml { 0.0f, 0.88f, -0.15f };
    const Axis3D HeroAimZUp  = ConvertHtmlPositionToWorldZUp(HeroAimHtml.X, HeroAimHtml.Y, HeroAimHtml.Z);

    // 1. Vehicles Folder (3 vehicles matching StudioLobbyRows — each split into Chassis + 4 articulated Wheels)
    const InstanceToken VehiclesFolder = Ctx.CreateFolderEntry("Vehicles", "Studio vehicle lineup · 3 vehicles", {});
    {
        const uint16_t HeroPaint = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "ObsidianGloss", SrgbHexToLinearRgb(0x111319), 0.84f, 0.13f, 1.00f);
        const uint16_t HeroBrake = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "HeroCrimsonCaliper", SrgbHexToLinearRgb(0xb81d24), 0.35f, 0.20f, 0.85f);
        AppendSplitControlVehicleToLobby(
            Ctx,
            "vehicle-hero",
            "Hero Coupe · Cyclorama",
            "ControlledIntegrator · Center hero vehicle under overhead softbox",
            ConvertHtmlPositionToWorldZUp(0.0f, 0.026f, -0.15f),
            { 0.76f, -16.0f, 0.0f, 0.0f },
            HeroPaint,
            HeroBrake,
            VehiclesFolder,
            true);
        Ctx.IncrementVehicleCount();

        const uint16_t Gt3Paint = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "AlpineGT3White", SrgbHexToLinearRgb(0xeceff3), 0.18f, 0.16f, 0.98f);
        AppendSplitControlVehicleToLobby(
            Ctx,
            "vehicle-gt3",
            "Alpine GT · Outer Left Bay",
            "ControlledIntegrator · Parked outside cyclorama on outer slate floor",
            ConvertHtmlPositionToWorldZUp(-12.2f, 0.0f, 4.8f),
            { 0.74f, -24.0f, 0.0f, 0.0f },
            Gt3Paint,
            HeroBrake,
            VehiclesFolder,
            true);
        Ctx.IncrementVehicleCount();

        const uint16_t TourerPaint = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "LiquidTitanium", SrgbHexToLinearRgb(0x9ca5b4), 0.92f, 0.18f, 0.96f);
        const uint16_t GoldBrake   = RegisterVehicleBodyPaintMaterial(Scene.MaterialRegister, "GoldCaliper", SrgbHexToLinearRgb(0xd49b24), 0.55f, 0.22f, 0.88f);
        AppendSplitControlVehicleToLobby(
            Ctx,
            "vehicle-tourer",
            "Liquid Tourer · Outer Right Bay",
            "ControlledIntegrator · Parked outside cyclorama on outer slate floor",
            ConvertHtmlPositionToWorldZUp(12.2f, 0.0f, 4.8f),
            { 0.74f, -156.0f, 0.0f, 0.0f },
            TourerPaint,
            GoldBrake,
            VehiclesFolder,
            true);
        Ctx.IncrementVehicleCount();
    }

    // 2. Studio Architecture Folder
    const InstanceToken ArchFolder = Ctx.CreateFolderEntry("Studio Architecture", "Cyclorama cove, glossy slate floor, ceiling truss", {});
    {
        (void)Ctx.AppendSurfaceEntity(
            "studio-cyclorama", "Cyclorama Infinity Cove",
            "Procedural studio.cyclorama · seamless matte cove",
            BuildCycloramaSurface({ 18.0f, 13.5f, 7.0f, 2.2f, true }, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, -0.8f),
            Palette.Resolve(StudioMaterialCode::Cyclorama), ArchFolder, true);

        (void)Ctx.AppendSurfaceEntity(
            "studio-floor", "Glossy Slate Studio Floor",
            "Procedural studio.tiled_floor · uniform dark reflective slate floor",
            BuildTiledFloorSurface({ 48.0f, 40.0f, 1.5f, false }, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 0.0f),
            Palette.Resolve(StudioMaterialCode::TiledFloor), ArchFolder, false);

        (void)Ctx.AppendSurfaceEntity(
            "studio-ceiling", "Ribbed Ceiling & Truss",
            "Procedural studio.ceiling_truss · overhead grid & steel ribs",
            BuildCeilingTrussSurface({ 34.0f, 28.0f, 7.25f, 16u, true }, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, -0.5f),
            Palette.Resolve(StudioMaterialCode::CeilingRib), ArchFolder, false);
    }

    // 3. Lighting Rigs Folder (5 physical SolidArc B-rep rigs + 3 Area + 2 IES luminaires)
    const InstanceToken LightingFolder = Ctx.CreateFolderEntry("Lights", "Hierarchical SolidArc CAD stands, modifiers & native lights", {});
    if (Policy.EnableStudioLightingRigs)
    {
        // Overhead Softbox Bank + Twin StudioKit Truss Rigging Bar -> Rect Area Light
        {
            const StudioBuiltMesh TrussOverlay = MergeStudioBuiltMeshParts({
                { ConstructStudioKitSurface("LightingTruss.glb", Palette), ConvertHtmlPositionToWorldZUp(-1.35f, 0.34f, -1.57f) },
                { ConstructStudioKitSurface("LightingTruss.glb", Palette), ConvertHtmlPositionToWorldZUp( 1.35f, 0.34f, -1.57f) },
                { ConstructStudioKitSurface("LightingTruss.glb", Palette), ConvertHtmlPositionToWorldZUp(-1.35f, 0.34f,  1.57f) },
                { ConstructStudioKitSurface("LightingTruss.glb", Palette), ConvertHtmlPositionToWorldZUp( 1.35f, 0.34f,  1.57f) },
                { ConstructSolidArcEquipmentSurface("OverheadSoftboxBank.solidarc", Palette), { 0.0f, 0.0f, 0.0f } },
            }, "OverheadSoftboxWithTruss");
            const InstanceToken SbParentTok = Ctx.AppendSurfaceEntity(
                "rig-softbox-fixture", "Overhead Softbox & StudioKit Truss",
                "StudioKit LightingTruss.glb + OverheadSoftboxBank.solidarc · suspended silk overhead softbox",
                TrussOverlay,
                ConvertHtmlPositionToWorldZUp(0.0f, 3.98f, -0.25f),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightingFolder, false);

            const Axis3D LightPos = ConvertHtmlPositionToWorldZUp(0.0f, 3.98f, -0.25f);
            const auto OverheadQuad = ConstructAimedAreaQuadLight(
                LightPos, ConvertHtmlPositionToWorldZUp(0.0f, 0.4f, -0.25f), 7.2f, 4.0f, { 0.95f, 1.00f, 1.08f }, false);
            Scene.AreaLights.push_back(OverheadQuad);
            (void)Ctx.AppendLuminaireEntity(
                "Overhead Softbox Area Light", "Rect Area Light · 7.2 x 4.0 m suspended silk diffuser", "light:area",
                LightPos, { 2u, 0.95f, 1.00f, 1.08f, 22.0f, 125.0f, true }, SbParentTok,
                ComputeAreaQuadEulerDegrees(OverheadQuad));
        }

        // Key Fresnel Stand (StudioKit FresnelSpotLight.glb) -> Sandbag Ballast -> Key Fresnel IES Light
        {
            const Axis3D KeyTripodHtml { -3.65f, 0.0f, 1.55f };
            constexpr float MountH = 1.88f;
            const HtmlAimAngles Aim = ComputeHtmlAimAngles({ KeyTripodHtml.X, MountH, KeyTripodHtml.Z }, HeroAimHtml);
            const Axis3D RigEuler = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Aim.YawDeg, 0.0f, 0.0f });

            const InstanceToken KeyRigTok = Ctx.AppendSurfaceEntity(
                "rig-key-fixture", "StudioKit 2kW Fresnel Spot Light",
                "StudioKit FresnelSpotLight.glb · tungsten fresnel with stepped lens, 4-leaf barn doors & junior stand",
                ConstructStudioKitSurface("FresnelSpotLight.glb", Palette),
                ConvertHtmlPositionToWorldZUp(KeyTripodHtml.X, KeyTripodHtml.Y, KeyTripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightingFolder, true, RigEuler);

            (void)Ctx.AppendSurfaceEntity(
                "rig-key-tripod", "Key Fresnel Stand Sandbag",
                "StudioKit SandBag.glb · 10 kg cordura stand ballast",
                ConstructStudioKitSurface("SandBag.glb", Palette),
                ConvertHtmlPositionToWorldZUp(KeyTripodHtml.X, 0.01f, KeyTripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::BlackFlag), KeyRigTok, true, RigEuler);

            const Axis3D FixPos  = ConvertHtmlPositionToWorldZUp(KeyTripodHtml.X, MountH, KeyTripodHtml.Z);
            const Axis3D AimDir  = NormalizeAxis(HeroAimZUp - FixPos, { 0.0f, 0.0f, -1.0f });
            const Axis3D LampPos = FixPos + AimDir * 0.42f;
            const auto KeyLamp   = ConstructAimedPhotometricSpotLight(LampPos, HeroAimZUp, { 16.5f, 15.2f, 13.4f }, 22.0f, 2u);
            Scene.PhotometricRadiators.push_back(KeyLamp);
            (void)Ctx.AppendLuminaireEntity(
                "Key Fresnel IES Light", "IES Photometric · 5400 K Fresnel lobe aimed at Hero Coupe", "light:ies",
                LampPos, { 3u, 16.5f, 15.2f, 13.4f, 22.0f, 46.0f, true }, KeyRigTok,
                ComputePhotometricEulerDegrees(KeyLamp));
        }

        // Parabolic Fill Stand (StudioKit ParabolicSoftbox.glb) -> Sandbag Ballast -> Parabolic Bounce Area Light
        {
            const Axis3D UmbTripodHtml { 3.45f, 0.0f, 1.85f };
            constexpr float MountH = 1.65f;
            const HtmlAimAngles Aim = ComputeHtmlAimAngles({ UmbTripodHtml.X, MountH, UmbTripodHtml.Z }, HeroAimHtml);
            const Axis3D RigEuler = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Aim.YawDeg, 0.0f, 0.0f });

            const InstanceToken UmbRigTok = Ctx.AppendSurfaceEntity(
                "rig-umbrella-fixture", "StudioKit Deep Parabolic Softbox",
                "StudioKit ParabolicSoftbox.glb · 16-rib parabolic softbox on heavy studio stand",
                ConstructStudioKitSurface("ParabolicSoftbox.glb", Palette),
                ConvertHtmlPositionToWorldZUp(UmbTripodHtml.X, UmbTripodHtml.Y, UmbTripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::UmbrellaSilver), LightingFolder, true, RigEuler);

            (void)Ctx.AppendSurfaceEntity(
                "rig-umbrella-tripod", "Parabolic Stand Sandbag",
                "StudioKit SandBag.glb · 10 kg cordura stand ballast",
                ConstructStudioKitSurface("SandBag.glb", Palette),
                ConvertHtmlPositionToWorldZUp(UmbTripodHtml.X, 0.01f, UmbTripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::BlackFlag), UmbRigTok, true, RigEuler);

            const Axis3D FixPos  = ConvertHtmlPositionToWorldZUp(UmbTripodHtml.X, MountH, UmbTripodHtml.Z);
            const Axis3D AimDir  = NormalizeAxis(HeroAimZUp - FixPos, { 0.0f, 0.0f, -1.0f });
            const Axis3D LampPos = FixPos + AimDir * 0.72f;
            const auto UmbQuad   = ConstructAimedAreaQuadLight(LampPos, HeroAimZUp, 1.45f, 1.45f, { 1.45f, 1.55f, 1.72f }, false);
            Scene.AreaLights.push_back(UmbQuad);
            (void)Ctx.AppendLuminaireEntity(
                "Umbrella Bounce Area Light", "Rect Area Light · soft 5800 K silver parabolic bounce fill", "light:area",
                LampPos, { 2u, 1.45f, 1.55f, 1.72f, 18.0f, 135.0f, true }, UmbRigTok,
                ComputeAreaQuadEulerDegrees(UmbQuad));
        }

        // Back-Left Rim Stand (StudioKit LedPanelLight.glb) -> Cable Coil -> Rim LED Area Light
        {
            const Axis3D RimTripodHtml { -4.35f, 0.0f, -2.65f };
            constexpr float MountH = 1.62f;
            const HtmlAimAngles Aim = ComputeHtmlAimAngles({ RimTripodHtml.X, MountH, RimTripodHtml.Z }, HeroAimHtml);
            const Axis3D RigEuler = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Aim.YawDeg, 0.0f, 0.0f });

            const InstanceToken RimRigTok = Ctx.AppendSurfaceEntity(
                "rig-rim-fixture", "StudioKit Barn-Door Bi-Color LED Panel",
                "StudioKit LedPanelLight.glb · RGBWW LED panel with barn doors, yoke & studio stand",
                ConstructStudioKitSurface("LedPanelLight.glb", Palette),
                ConvertHtmlPositionToWorldZUp(RimTripodHtml.X, RimTripodHtml.Y, RimTripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightingFolder, true, RigEuler);

            (void)Ctx.AppendSurfaceEntity(
                "rig-rim-tripod", "Rim LED Stand Cable Coil",
                "StudioKit CableCoil.glb · DMX + mains power coil at stand base",
                ConstructStudioKitSurface("CableCoil.glb", Palette),
                ConvertHtmlPositionToWorldZUp(RimTripodHtml.X, 0.0f, RimTripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::RubberMat), RimRigTok, true, RigEuler);

            const Axis3D FixPos  = ConvertHtmlPositionToWorldZUp(RimTripodHtml.X, MountH, RimTripodHtml.Z);
            const Axis3D AimDir  = NormalizeAxis(HeroAimZUp - FixPos, { 0.0f, 0.0f, -1.0f });
            const Axis3D LampPos = FixPos + AimDir * 0.44f;
            const auto RimQuad   = ConstructAimedAreaQuadLight(LampPos, HeroAimZUp, 1.10f, 0.68f, { 2.50f, 2.85f, 3.45f }, false);
            Scene.AreaLights.push_back(RimQuad);
            (void)Ctx.AppendLuminaireEntity(
                "Rim LED Area Light", "Rect Area Light · cool 6300 K contour rim separation", "light:area",
                LampPos, { 2u, 2.50f, 2.85f, 3.45f, 18.0f, 110.0f, true }, RimRigTok,
                ComputeAreaQuadEulerDegrees(RimQuad));
        }

        // Back-Right Accent Stand (StudioKit StripSoftbox.glb) -> Sandbag Ballast -> Accent Strobe IES Light
        {
            const Axis3D AccTripodHtml { 4.55f, 0.0f, -2.40f };
            constexpr float MountH = 1.68f;
            const HtmlAimAngles Aim = ComputeHtmlAimAngles({ AccTripodHtml.X, MountH, AccTripodHtml.Z }, HeroAimHtml);
            const Axis3D RigEuler = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Aim.YawDeg, 0.0f, 0.0f });

            const InstanceToken AccRigTok = Ctx.AppendSurfaceEntity(
                "rig-accent-fixture", "StudioKit Strip Softbox Rim Strobe",
                "StudioKit StripSoftbox.glb · 30x120 cm honeycomb strip softbox & studio stand",
                ConstructStudioKitSurface("StripSoftbox.glb", Palette),
                ConvertHtmlPositionToWorldZUp(AccTripodHtml.X, AccTripodHtml.Y, AccTripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightingFolder, true, RigEuler);

            (void)Ctx.AppendSurfaceEntity(
                "rig-accent-tripod", "Strip Softbox Stand Sandbag",
                "StudioKit SandBag.glb · 10 kg cordura stand ballast",
                ConstructStudioKitSurface("SandBag.glb", Palette),
                ConvertHtmlPositionToWorldZUp(AccTripodHtml.X, 0.01f, AccTripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::BlackFlag), AccRigTok, true, RigEuler);

            const Axis3D FixPos  = ConvertHtmlPositionToWorldZUp(AccTripodHtml.X, MountH, AccTripodHtml.Z);
            const Axis3D AimDir  = NormalizeAxis(HeroAimZUp - FixPos, { 0.0f, 0.0f, -1.0f });
            const Axis3D LampPos = FixPos + AimDir * 0.58f;
            const auto AccLamp   = ConstructAimedPhotometricSpotLight(LampPos, HeroAimZUp, { 12.5f, 13.0f, 14.5f }, 22.0f, 2u);
            Scene.PhotometricRadiators.push_back(AccLamp);
            (void)Ctx.AppendLuminaireEntity(
                "Accent Strobe IES Light", "IES Photometric · focused 5600 K cyclorama rim strobe", "light:ies",
                LampPos, { 3u, 12.5f, 13.0f, 14.5f, 22.0f, 42.0f, true }, AccRigTok,
                ComputePhotometricEulerDegrees(AccLamp));
        }
    }

    // 4. Camera Rigs Folder
    const InstanceToken CameraFolder = Ctx.CreateFolderEntry("Camera Rigs", "Editor camera, StudioKit tripods, cinema/medium-format & motorized slider rigs", {});
    {
        (void)Ctx.AppendCameraEntity(
            "Editor Camera", "Permanent editor navigation camera · Orbit/Pan/Zoom",
            ConvertHtmlPositionToWorldZUp(5.75f, 1.62f, 6.45f), { 35.0f, 36.0f, 0.10f, 2500.0f, true }, CameraFolder, true);

        if (Policy.EnableCameraRigs)
        {
            // StudioKit Camera Tripod A + Production Cinema Camera A (stage-left foreground)
            const Axis3D CamATripodHtml { -3.25f, 0.0f, 5.75f };
            constexpr float MountHA = 1.415f;
            const HtmlAimAngles AimA = ComputeHtmlAimAngles({ CamATripodHtml.X, MountHA, CamATripodHtml.Z }, HeroAimHtml);
            const Axis3D CamAEuler = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, AimA.YawDeg, 0.0f, 0.0f });

            const InstanceToken TripodATok = Ctx.AppendSurfaceEntity(
                "rig-cam-a-tripod", "StudioKit Camera Tripod A",
                "StudioKit CameraTripod.glb · twin-tube carbon tripod & fluid head",
                ConstructStudioKitSurface("CameraTripod.glb", Palette),
                ConvertHtmlPositionToWorldZUp(CamATripodHtml.X, CamATripodHtml.Y, CamATripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CameraFolder, true, CamAEuler);

            const Axis3D CamABodyPos = ConvertHtmlPositionToWorldZUp(CamATripodHtml.X, MountHA, CamATripodHtml.Z);
            const InstanceToken BodyATok = Ctx.AppendSurfaceEntity(
                "rig-cam-a-body", "StudioKit Production Cinema Camera A",
                "StudioKit ProductionCinemaCamera.glb · CNC cinema body, PL prime, matte box & SDI monitor",
                ConstructStudioKitSurface("ProductionCinemaCamera.glb", Palette, { 1.0f, 0.0f, AimA.PitchDeg, 0.0f }),
                CamABodyPos, Palette.Resolve(StudioMaterialCode::DarkMetal), TripodATok, true, CamAEuler);

            (void)Ctx.AppendCameraEntity(
                "Car Configurator Camera", "Configurator camera · 6 automotive studio presets",
                CamABodyPos, { 36.0f, 36.0f, 0.10f, 2000.0f, false }, BodyATok);

            // StudioKit Motorized Slider Track + Compact Cinema Camera
            {
                const Axis3D SliderOriginHtml { -0.25f, 0.0f, 6.45f };
                constexpr float SliderCamH = 0.566f;
                const HtmlAimAngles SliderAim = ComputeHtmlAimAngles({ SliderOriginHtml.X, SliderCamH, SliderOriginHtml.Z }, HeroAimHtml);
                const Axis3D SliderEuler = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, SliderAim.YawDeg, 0.0f, 0.0f });

                const InstanceToken SliderTrackTok = Ctx.AppendSurfaceEntity(
                    "rig-dolly-track-straight", "StudioKit Motorized Camera Slider",
                    "StudioKit CameraSliderTrack.glb · belt-driven dual-rail carbon camera slider",
                    ConstructStudioKitSurface("CameraSliderTrack.glb", Palette, { 1.0f, 90.0f, 0.0f, 0.0f }),
                    ConvertHtmlPositionToWorldZUp(SliderOriginHtml.X, SliderOriginHtml.Y, SliderOriginHtml.Z),
                    Palette.Resolve(StudioMaterialCode::ChromeMetal), CameraFolder, true, SliderEuler);

                const Axis3D SliderCamPos = ConvertHtmlPositionToWorldZUp(SliderOriginHtml.X, SliderCamH, SliderOriginHtml.Z);
                (void)Ctx.AppendSurfaceEntity(
                    "rig-dolly-camera", "StudioKit Compact Cinema Camera",
                    "StudioKit CompactCinemaCamera.glb · motorized slider production camera",
                    ConstructStudioKitSurface("CompactCinemaCamera.glb", Palette, { 1.0f, 0.0f, SliderAim.PitchDeg, 0.0f }),
                    SliderCamPos, Palette.Resolve(StudioMaterialCode::DarkMetal), SliderTrackTok, true, SliderEuler);
            }

            // StudioKit Travel Tripod B + Medium Format Studio Camera B (stage-right foreground)
            const Axis3D CamBTripodHtml { 2.55f, 0.0f, 5.65f };
            constexpr float MountHB = 1.475f;
            const HtmlAimAngles AimB = ComputeHtmlAimAngles({ CamBTripodHtml.X, MountHB, CamBTripodHtml.Z }, HeroAimHtml);
            const Axis3D CamBEuler = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, AimB.YawDeg, 0.0f, 0.0f });

            const InstanceToken TripodBTok = Ctx.AppendSurfaceEntity(
                "rig-cam-b-tripod", "StudioKit Travel Tripod B",
                "StudioKit BallHeadTravelTripod.glb · 4-stage carbon ball-head tripod",
                ConstructStudioKitSurface("BallHeadTravelTripod.glb", Palette),
                ConvertHtmlPositionToWorldZUp(CamBTripodHtml.X, CamBTripodHtml.Y, CamBTripodHtml.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CameraFolder, true, CamBEuler);

            const Axis3D CamBBodyPos = ConvertHtmlPositionToWorldZUp(CamBTripodHtml.X, MountHB, CamBTripodHtml.Z);
            const InstanceToken BodyBTok = Ctx.AppendSurfaceEntity(
                "rig-cam-b-body", "StudioKit Medium Format Camera B",
                "StudioKit MediumFormatStudioCamera.glb · tethered 100MP medium-format studio camera",
                ConstructStudioKitSurface("MediumFormatStudioCamera.glb", Palette, { 1.0f, 0.0f, AimB.PitchDeg, 0.0f }),
                CamBBodyPos, Palette.Resolve(StudioMaterialCode::DarkMetal), TripodBTok, true, CamBEuler);

            (void)Ctx.AppendCameraEntity(
                "Profile 65mm Camera", "Side elevation 65 mm optical study camera",
                CamBBodyPos, { 65.0f, 36.0f, 0.10f, 2000.0f, false }, BodyBTok);
        }
    }

    // 5. Studio Props & Crew Folder
    const InstanceToken PropsFolder = Ctx.CreateFolderEntry("Studio Props & Crew", "StudioKit Video Village cart, apple boxes, C-stand flags & bounce discs", {});
    if (Policy.EnableCrewProps)
    {
        const HtmlAimAngles CartAim = ComputeHtmlAimAngles({ 5.90f, 0.95f, 6.45f }, HeroAimHtml);
        (void)Ctx.AppendSurfaceEntity(
            "prop-workstation", "StudioKit Video Village Monitor Cart",
            "StudioKit VideoVillageCart.glb · calibrated 24-inch grading monitor & dual-shelf cart",
            ConstructStudioKitSurface("VideoVillageCart.glb", Palette),
            ConvertHtmlPositionToWorldZUp(5.90f, 0.0f, 6.45f), Palette.Resolve(StudioMaterialCode::DarkMetal), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, CartAim.YawDeg, 0.0f, 0.0f }));

        const StudioBuiltMesh GripPackMesh = MergeStudioBuiltMeshParts({
            { ConstructStudioKitSurface("AppleBox.glb", Palette), { 0.0f, 0.0f, 0.0f } },
            { ConstructStudioKitSurface("AppleBox.glb", Palette, { 1.0f, 14.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.01f, 0.202f, 0.02f) },
            { ConstructStudioKitSurface("SandBag.glb", Palette, { 1.0f, -22.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(0.18f, 0.0f, 0.42f) },
            { ConstructStudioKitSurface("CableCoil.glb", Palette, { 1.0f, 18.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.24f, 0.0f, -0.46f) },
        }, "StudioKitGripAppleBoxPack");
        (void)Ctx.AppendSurfaceEntity(
            "prop-grip-cases", "StudioKit Apple-Boxes, Sandbag & Cable Coil",
            "StudioKit AppleBox.glb + SandBag.glb + CableCoil.glb · grip staging pack",
            GripPackMesh,
            ConvertHtmlPositionToWorldZUp(-5.65f, 0.0f, 5.85f), Palette.Resolve(StudioMaterialCode::TimberBench), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, 24.0f, 0.0f, 0.0f }));

        const HtmlAimAngles FlagAim = ComputeHtmlAimAngles({ -5.95f, 1.25f, 2.25f }, HeroAimHtml);
        const StudioBuiltMesh FlagStandMesh = MergeStudioBuiltMeshParts({
            { ConstructStudioKitSurface("CStandGripArm.glb", Palette), { 0.0f, 0.0f, 0.0f } },
            { ConstructStudioKitSurface("SolidFlag.glb", Palette, { 1.0f, 90.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(0.0f, 1.24f, 0.96f) },
            { ConstructStudioKitSurface("SandBag.glb", Palette, { 1.0f, 28.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.14f, 0.02f, -0.22f) },
        }, "StudioKitCStandFlag");
        (void)Ctx.AppendSurfaceEntity(
            "prop-cstand-flag", "StudioKit C-Stand Solid Negative-Fill Flag",
            "StudioKit CStandGripArm.glb + SolidFlag.glb + SandBag.glb · matte black cutter flag",
            FlagStandMesh,
            ConvertHtmlPositionToWorldZUp(-5.95f, 0.0f, 2.25f), Palette.Resolve(StudioMaterialCode::BlackFlag), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, FlagAim.YawDeg, 0.0f, 0.0f }));

        const HtmlAimAngles ReflAim = ComputeHtmlAimAngles({ 5.85f, 1.25f, 2.35f }, HeroAimHtml);
        (void)Ctx.AppendSurfaceEntity(
            "prop-cstand-reflector", "StudioKit Silver Bounce Disc Stand",
            "StudioKit RoundReflector.glb · 107 cm collapsible silver bounce disc on stand",
            ConstructStudioKitSurface("RoundReflector.glb", Palette),
            ConvertHtmlPositionToWorldZUp(5.85f, 0.0f, 2.35f), Palette.Resolve(StudioMaterialCode::UmbrellaSilver), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, ReflAim.YawDeg, 0.0f, 0.0f }));
    }

    // 6. World Atmosphere (Darkroom indoor stage)
    const InstanceToken WorldFolder = Ctx.CreateFolderEntry("World", "Interior studio ambient & tone balance", {});
    Ctx.AppendAtmosphereEntity(
        "Studio Ambient", "Interior darkroom exposure, bounce fill & floor reflection strength",
        { 8000.0f, 1200.0f, 1.0f, 120.0f, false }, WorldFolder);

    Scene.Atmosphere.Medium.AtmosphereEnabled = false;
    Scene.Atmosphere.Solar.SolarEnabled       = false;
    Scene.Atmosphere.Clouds.CloudsEnabled     = false;
    Scene.Atmosphere.Stars.StarfieldEnabled   = false;
    for (auto& Moon : Scene.Atmosphere.Moons)
    {
        Moon.Visible = false;
    }
    Scene.Sun.DirectionToSun                   = NormalizeAxis({ 0.25f, -0.45f, 0.85f }, { 0.0f, 0.0f, 1.0f });
    Scene.Sun.SolarIrradiance                  = { 0.0f, 0.0f, 0.0f };
    Scene.SkyRadiance                          = { 0.014f, 0.018f, 0.026f };

    const auto AddPreset = [&](std::string Id, std::string Label, Axis3D HtmlEye, Axis3D HtmlTarget, float FovDeg)
    {
        PerspectiveCameraBasis Cam {};
        Cam.CameraOrigin       = ConvertHtmlPositionToWorldZUp(HtmlEye.X, HtmlEye.Y, HtmlEye.Z);
        Cam.TargetPoint        = ConvertHtmlPositionToWorldZUp(HtmlTarget.X, HtmlTarget.Y, HtmlTarget.Z);
        Cam.WorldUpAxis        = { 0.0f, 0.0f, 1.0f };
        Cam.VerticalFovRadians = FovDeg * Constants::DegToRadFloat;
        Cam.ViewportWidthPx    = 1280u;
        Cam.ViewportHeightPx   = 720u;
        Cam.NearClipMeters     = 0.10f;
        Ctx.AppendCameraPreset({ std::move(Id), std::move(Label), Cam });
    };
    AddPreset("hero-34",        "Hero 3/4",       {  5.75f, 1.62f, 6.45f }, {  0.05f, 0.78f, -0.15f }, 35.0f);
    AddPreset("low-front",      "Low Front",      {  3.85f, 0.85f, 5.15f }, { -0.10f, 0.72f,  0.00f }, 32.0f);
    AddPreset("rear-quarter",   "Rear Quarter",   { -5.45f, 1.54f, 5.45f }, {  0.15f, 0.76f, -0.25f }, 36.0f);
    AddPreset("profile-65",     "Profile 65mm",   {  0.15f, 1.22f, 8.25f }, {  0.00f, 0.78f, -0.15f }, 25.0f);
    AddPreset("overhead-crane", "Overhead Crane", {  5.40f, 4.45f, 8.10f }, {  0.00f, 0.70f, -0.40f }, 40.0f);
    AddPreset("crew-bts",       "Crew BTS",       { -7.40f, 1.92f, 8.85f }, {  0.25f, 1.12f, -0.40f }, 42.0f);
}

} // namespace AutoSpace

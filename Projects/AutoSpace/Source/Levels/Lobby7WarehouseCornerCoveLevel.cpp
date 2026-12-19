/*============================================================================================================================================
                                                  LOBBY7WAREHOUSECORNERCOVELEVEL.CPP
============================================================================================================================================*/
// 🧩 Studio 3 · Warehouse HVAC Corner Cove population inside single MainWorld.WorldSpace level

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Source/Levels/WorkspaceLobbyWorldBuilder.h"

#include "Engine/Constants/MathConstants.h"

#include <cmath>

namespace AutoSpace
{

void BuildLobby7WarehouseCornerCoveLevel(IStudioLobbySceneBuilderContext& Ctx, const LobbyPolicy& Policy)
{
    using namespace Frontier;
    using namespace Frontier::GeometricRaster;
    using namespace Frontier::Mathematics;
    using namespace Frontier::World;

    const auto& Palette = Ctx.InspectMaterialPalette();
    auto&       Scene   = Ctx.AccessWorldScene();

    const Axis3D HeroAimHtml { 0.25f, 0.64f, -0.40f };

    const auto ScaleRgb = [](LinearRGB C, float S) noexcept -> LinearRGB
    {
        return { C.R * S, C.G * S, C.B * S };
    };

    const auto StudioKitPropPosWorld = [](Axis3D PropHtml, float YawDeg, Axis3D LocalHtml) noexcept -> Axis3D
    {
        const float YawRad = YawDeg * Constants::DegToRadFloat;
        const float C      = std::cos(YawRad);
        const float S      = std::sin(YawRad);
        return ConvertHtmlPositionToWorldZUp(
            PropHtml.X + LocalHtml.X * C + LocalHtml.Z * S,
            PropHtml.Y + LocalHtml.Y,
            PropHtml.Z - LocalHtml.X * S + LocalHtml.Z * C);
    };

    const LinearRGB StudioDay5550     = BlackbodyKelvinToLinearRgb(5550.0f);
    const LinearRGB CoolRim6000       = BlackbodyKelvinToLinearRgb(6000.0f);
    const LinearRGB WarehouseSkylight = BlackbodyKelvinToLinearRgb(6200.0f);

    // Custom Studio 3 materials
    const uint16_t DarkWarehouseConcreteSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "DarkBurnishedWarehouseConcrete", SrgbHexToLinearRgb(0x23262a), 0.29f, 0.02f, 0.24f, 0.26f);
    const uint16_t CornerCoveWhiteSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "SculpturalCornerCoveWhite", SrgbHexToLinearRgb(0xf4f5f3), 0.66f, 0.0f, 0.06f, 0.36f);
    const uint16_t DarkWarehouseTimberSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "AgedWarehouseTimber", SrgbHexToLinearRgb(0x261a11), 0.68f, 0.0f, 0.0f, 0.35f);
    const uint16_t GalvanizedHvacSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "GalvanizedSheetMetalHvac", SrgbHexToLinearRgb(0x98a0a8), 0.28f, 0.88f, 0.14f, 0.24f);
    const uint16_t SilkDiffuserSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "ArchitecturalOverheadSilk", { 0.98f, 0.99f, 1.0f }, 0.88f, 0.0f, 0.0f, 0.25f,
        StudioDay5550, 18.5f);

    // 1. Vehicles Folder (British Racing Heritage Green coupe + Champagne Gold calipers)
    const InstanceToken VehiclesFolder = Ctx.CreateFolderEntry("Vehicles", "Studio 3 · British Racing Heritage Green GT coupe", {});
    {
        const uint16_t RacingGreenPaint = RegisterVehicleBodyPaintMaterial(
            Scene.MaterialRegister, "British Racing Heritage Green", SrgbHexToLinearRgb(0x142c1e), 0.44f, 0.09f, 1.00f);
        const uint16_t GoldCaliper = RegisterVehicleBodyPaintMaterial(
            Scene.MaterialRegister, "Champagne Gold Caliper", SrgbHexToLinearRgb(0xc6a355), 0.72f, 0.20f, 0.88f);

        AppendSplitControlVehicleToLobby(
            Ctx, "vehicle-hero", "Hero Coupe · British Racing Green",
            "ControlledIntegrator · Sculptural warehouse L-corner infinity cove",
            ConvertHtmlPositionToWorldZUp(0.25f, 0.018f, -0.40f), { 0.74f, -145.0f, 0.0f, 0.0f },
            RacingGreenPaint, GoldCaliper, VehiclesFolder, true);
        Ctx.IncrementVehicleCount();
    }

    // 2. Warehouse Architecture (Burnished Concrete, Sculptural L-Corner White Cove, Timber Trusses & Galvanized HVAC)
    const InstanceToken ArchFolder = Ctx.CreateFolderEntry("Warehouse Architecture", "Dark burnished concrete, L-corner white cove & galvanized HVAC ceiling", {});
    {
        BurnishedConcreteFloorParams FloorP {};
        FloorP.FloorWidth      = 48.0f;
        FloorP.FloorDepth      = 40.0f;
        FloorP.ExpansionJoints = true;
        FloorP.JointPitch      = 5.4f;
        FloorP.JointStartZ     = 6.20f;
        FloorP.CustomFloorSlot = DarkWarehouseConcreteSlot;
        (void)Ctx.AppendSurfaceEntity(
            "s3-concrete-floor", "Dark Burnished Warehouse Concrete Floor",
            "Procedural studio.burnished_concrete · satin dark warehouse slab",
            BuildBurnishedConcreteFloorSurface(FloorP, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 0.0f),
            DarkWarehouseConcreteSlot, ArchFolder, false);

        CornerCycloramaParams CoveP {};
        CoveP.LeftX          = -6.4f;
        CoveP.RightX         = 8.8f;
        CoveP.BackZ          = -4.9f;
        CoveP.FrontZ         = 3.95f;
        CoveP.WallHeight     = 4.35f;
        CoveP.CornerRadius   = 3.05f;
        CoveP.CoveRadius     = 1.65f;
        CoveP.WallThickness  = 0.18f;
        CoveP.EdgeTrim       = false;
        CoveP.CustomCoveSlot = CornerCoveWhiteSlot;
        CoveP.CustomPadSlot  = CornerCoveWhiteSlot;
        (void)Ctx.AppendSurfaceEntity(
            "s3-corner-cove", "Freestanding L-Corner White Infinity Cove",
            "Procedural studio.corner_cyclorama · double-curved sculptural L-corner infinity cove",
            BuildCornerCycloramaSurface(CoveP, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 0.0f),
            CornerCoveWhiteSlot, ArchFolder, true);

        IndustrialHvacCeilingParams HvacP {};
        HvacP.SpanWidth        = 32.0f;
        HvacP.SpanDepth        = 26.0f;
        HvacP.CeilingHeight    = 6.75f;
        HvacP.CustomDuctSlot   = GalvanizedHvacSlot;
        HvacP.CustomTimberSlot = DarkWarehouseTimberSlot;
        (void)Ctx.AppendSurfaceEntity(
            "s3-hvac-ceiling", "Warehouse Timber/Steel Trusses & Galvanized HVAC Ducts",
            "Procedural studio.industrial_hvac_ceiling · welded web trusses, rectangular & twin spiral ducts",
            BuildIndustrialHvacCeilingSurface(HvacP, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 0.0f),
            GalvanizedHvacSlot, ArchFolder, true);
    }

    // 3. Lighting Rigs (7.6x4.0m Overhead Softbox + Left Rim Fresnel + Right Parabolic + Strip Accent + Rafter Glint)
    const InstanceToken LightFolder = Ctx.CreateFolderEntry("Lights", "Architectural 7.6x4.0m softbox, Fresnel rim, parabolic fill, strip accent & HVAC glint", {});
    if (Policy.EnableStudioLightingRigs)
    {
        ArchitecturalSilkLightboxParams SoftboxP {};
        SoftboxP.Width              = 7.6f;
        SoftboxP.Depth              = 4.0f;
        SoftboxP.FrameHeight        = 0.20f;
        SoftboxP.RimThickness       = 0.078f;
        SoftboxP.SuspensionDrop     = 3.45f;
        SoftboxP.CustomDiffuserSlot = SilkDiffuserSlot;
        const Axis3D SbHtml { 0.25f, 3.25f, -0.40f };
        const InstanceToken SbTok = Ctx.AppendSurfaceEntity(
            "s3-overhead-softbox", "Architectural Overhead Softbox (7.6x4.0m)",
            "Procedural studio.architectural_silk · monumental matte-black overhead bank",
            BuildArchitecturalSilkLightboxSurface(SoftboxP, Palette),
            ConvertHtmlPositionToWorldZUp(SbHtml.X, SbHtml.Y, SbHtml.Z),
            Palette.Resolve(StudioMaterialCode::BlackFlag), LightFolder, false);

        const Axis3D SbDownPos = ConvertHtmlPositionToWorldZUp(SbHtml.X, SbHtml.Y - 0.02f, SbHtml.Z);
        const auto SbDownQuad = ConstructAimedAreaQuadLight(
            SbDownPos, ConvertHtmlPositionToWorldZUp(0.25f, 0.0f, -0.40f), 7.5f, 3.9f, ScaleRgb(StudioDay5550, 6.65f));
        Scene.AreaLights.push_back(SbDownQuad);
        (void)Ctx.AppendLuminaireEntity("Overhead Softbox Key (5550K)", "Rect Area Light · 7.6x4.0m silk", "light:area",
            SbDownPos, { 2u, 6.65f, 6.65f, 6.65f, 20.0f, 125.0f, true }, SbTok, ComputeAreaQuadEulerDegrees(SbDownQuad));

        const Axis3D CoveWashPos = ConvertHtmlPositionToWorldZUp(SbHtml.X - 0.8f, SbHtml.Y + 0.22f, SbHtml.Z - 0.4f);
        const auto CoveWashQuad = ConstructAimedAreaQuadLight(
            CoveWashPos, ConvertHtmlPositionToWorldZUp(SbHtml.X - 3.4f, SbHtml.Y + 1.85f, SbHtml.Z - 3.3f), 6.8f, 1.5f, ScaleRgb(StudioDay5550, 2.85f));
        Scene.AreaLights.push_back(CoveWashQuad);
        (void)Ctx.AppendLuminaireEntity("L-Corner Infinity Cove Halo Wash (5550K)", "Rect Area Light · corner cove wash", "light:area",
            CoveWashPos, { 2u, 2.85f, 2.85f, 2.85f, 17.0f, 120.0f, true }, SbTok, ComputeAreaQuadEulerDegrees(CoveWashQuad));

        // Stage-left Fresnel Rim
        {
            const Axis3D Pos { -4.40f, 0.018f, 2.35f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroAimHtml);
            const InstanceToken Tok = Ctx.AppendSurfaceEntity(
                "s3-left-fresnel", "StudioKit Stage-Left Barn-Door Fresnel Spot",
                "StudioKit FresnelSpotLight.glb · rear haunch 6000K rim",
                ConstructStudioKitSurface("FresnelSpotLight.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f }));
            const Axis3D LampPos = StudioKitPropPosWorld(Pos, Yaw, { 0.58f, 1.54f, 0.0f });
            const Axis3D LampTgt = StudioKitPropPosWorld(Pos, Yaw, { 5.40f, 0.72f, 0.0f });
            const auto   IesLamp = ConstructAimedPhotometricSpotLight(LampPos, LampTgt, ScaleRgb(CoolRim6000, 48.0f), 18.0f, 2u);
            Scene.PhotometricRadiators.push_back(IesLamp);
            (void)Ctx.AppendLuminaireEntity("Stage-Left Fresnel Haunch Rim (6000K)", "IES Photometric · 6000K rim", "light:ies",
                LampPos, { 3u, 48.0f, 50.0f, 54.0f, 18.0f, 32.0f, true }, Tok, ComputePhotometricEulerDegrees(IesLamp));
        }

        // Stage-right Parabolic Strobe
        {
            const Axis3D Pos { 6.55f, 0.018f, 2.15f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroAimHtml);
            const InstanceToken Tok = Ctx.AppendSurfaceEntity(
                "s3-right-parabolic", "StudioKit Stage-Right Parabolic Strobe",
                "StudioKit ParabolicSoftbox.glb · wrap fill",
                ConstructStudioKitSurface("ParabolicSoftbox.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f }));
            const Axis3D LampPos = StudioKitPropPosWorld(Pos, Yaw, { 0.90f, 1.54f, 0.0f });
            const Axis3D LampTgt = StudioKitPropPosWorld(Pos, Yaw, { 6.80f, 0.72f, 0.0f });
            const auto   Quad    = ConstructAimedAreaQuadLight(LampPos, LampTgt, 1.05f, 1.05f, ScaleRgb(StudioDay5550, 3.4f));
            Scene.AreaLights.push_back(Quad);
            (void)Ctx.AppendLuminaireEntity("Stage-Right Parabolic Wrap Fill (5550K)", "Rect Area Light · wrap fill", "light:area",
                LampPos, { 2u, 3.4f, 3.4f, 3.4f, 18.0f, 115.0f, true }, Tok, ComputeAreaQuadEulerDegrees(Quad));
        }

        // Foreground Strip Softbox Accent
        {
            const Axis3D Pos { 6.35f, 0.0f, 4.85f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroAimHtml);
            const InstanceToken Tok = Ctx.AppendSurfaceEntity(
                "s3-strip-strobe", "StudioKit Foreground Strip Softbox Accent",
                "StudioKit StripSoftbox.glb · beltline kick",
                ConstructStudioKitSurface("StripSoftbox.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f }));
            const Axis3D LampPos = StudioKitPropPosWorld(Pos, Yaw, { 0.74f, 1.52f, 0.0f });
            const Axis3D LampTgt = StudioKitPropPosWorld(Pos, Yaw, { 8.05f, 0.72f, 0.0f });
            const auto   Quad    = ConstructAimedAreaQuadLight(LampPos, LampTgt, 0.36f, 1.35f, ScaleRgb(StudioDay5550, 4.2f));
            Scene.AreaLights.push_back(Quad);
            (void)Ctx.AppendLuminaireEntity("Foreground Strip Softbox Beltline Kick", "Rect Area Light · strip kick", "light:area",
                LampPos, { 2u, 4.2f, 4.2f, 4.2f, 16.0f, 110.0f, true }, Tok, ComputeAreaQuadEulerDegrees(Quad));
        }

        // Galvanized HVAC specular glint
        {
            const Axis3D RafterPos = ConvertHtmlPositionToWorldZUp(2.0f, 6.38f, 4.4f);
            const auto   RafterQuad = ConstructAimedAreaQuadLight(
                RafterPos, ConvertHtmlPositionToWorldZUp(1.4f, 4.9f, -1.4f), 8.5f, 3.2f, ScaleRgb(WarehouseSkylight, 0.26f));
            Scene.AreaLights.push_back(RafterQuad);
            (void)Ctx.AppendLuminaireEntity("Warehouse Galvanized HVAC Specular Glint", "Rect Area Light · subtle ceiling duct glint", "light:area",
                RafterPos, { 2u, 0.26f, 0.28f, 0.32f, 14.0f, 130.0f, true }, LightFolder, ComputeAreaQuadEulerDegrees(RafterQuad));
        }
    }

    // 4. Camera Rigs & Studio Crew Props
    const InstanceToken CamFolder = Ctx.CreateFolderEntry("Camera Rigs", "Editor camera & 3 StudioKit warehouse camera rigs", {});
    (void)Ctx.AppendCameraEntity("Editor Camera", "Unrestricted 3D editor navigation camera",
        ConvertHtmlPositionToWorldZUp(-3.55f, 1.12f, 6.65f), { 35.0f, 42.0f, 0.1f, 2500.0f, true }, CamFolder, true);
    if (Policy.EnableCameraRigs)
    {
        {
            const Axis3D Pos { 1.65f, 0.0f, 7.25f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroAimHtml);
            const Axis3D Eul = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f });
            const InstanceToken TripodTok = Ctx.AppendSurfaceEntity(
                "s3-mf-tripod", "StudioKit Medium-Format Travel Tripod",
                "StudioKit BallHeadTravelTripod.glb",
                ConstructStudioKitSurface("BallHeadTravelTripod.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, Eul);
            (void)Ctx.AppendSurfaceEntity(
                "s3-mf-cam", "StudioKit Medium-Format Stills Camera",
                "StudioKit MediumFormatStudioCamera.glb",
                ConstructStudioKitSurface("MediumFormatStudioCamera.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, 1.475f, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), TripodTok, true, Eul);
        }

        {
            const Axis3D Pos { 4.95f, 0.0f, 6.15f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroAimHtml);
            const Axis3D Eul = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f });
            const InstanceToken TripodTok = Ctx.AppendSurfaceEntity(
                "s3-cine-tripod", "StudioKit Production Cinema Tripod",
                "StudioKit CameraTripod.glb",
                ConstructStudioKitSurface("CameraTripod.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, Eul);
            (void)Ctx.AppendSurfaceEntity(
                "s3-cine-cam", "StudioKit Production Cinema Camera",
                "StudioKit ProductionCinemaCamera.glb",
                ConstructStudioKitSurface("ProductionCinemaCamera.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, 1.415f, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), TripodTok, true, Eul);
        }

        {
            const Axis3D Pos { -4.15f, 0.0f, 5.35f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroAimHtml);
            const Axis3D Eul = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f });
            const StudioBuiltMesh SliderMesh = MergeStudioBuiltMeshParts({
                { ConstructStudioKitSurface("CameraSliderTrack.glb", Palette, { 1.0f, 90.0f, 0.0f, 0.0f }), { 0.0f, 0.0f, 0.0f } },
                { ConstructStudioKitSurface("CompactCinemaCamera.glb", Palette), ConvertHtmlPositionToWorldZUp(0.0f, 0.566f, 0.419f) },
            }, "Studio3SliderCam");
            (void)Ctx.AppendSurfaceEntity(
                "s3-slider-cam", "StudioKit Motorized Slider & Compact Cinema Camera",
                "StudioKit CameraSliderTrack.glb + CompactCinemaCamera.glb",
                SliderMesh,
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, Eul);
        }
    }

    const InstanceToken PropsFolder = Ctx.CreateFolderEntry("Studio Props & Haze", "C-stand cutter flag, apple-box grip pack & warehouse dust motes", {});
    if (Policy.EnableCrewProps)
    {
        const Axis3D FlagPos { -5.15f, 0.0f, 5.25f };
        const float  FlagYaw = ComputeHtmlAimForwardXYawDegrees(FlagPos, HeroAimHtml);
        const StudioBuiltMesh CutterMesh = MergeStudioBuiltMeshParts({
            { ConstructStudioKitSurface("CStandGripArm.glb", Palette), { 0.0f, 0.0f, 0.0f } },
            { ConstructStudioKitSurface("SolidFlag.glb", Palette, { 1.0f, 0.0f, 0.0f, 90.0f }), ConvertHtmlPositionToWorldZUp(0.42f, 1.62f, 0.0f) },
        }, "Studio3CStandFlag");
        (void)Ctx.AppendSurfaceEntity(
            "s3-cstand-cutter", "StudioKit C-Stand Solid Negative-Fill Flag",
            "StudioKit CStandGripArm.glb + SolidFlag.glb",
            CutterMesh,
            ConvertHtmlPositionToWorldZUp(FlagPos.X, FlagPos.Y, FlagPos.Z),
            Palette.Resolve(StudioMaterialCode::BlackFlag), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, FlagYaw, 0.0f, 0.0f }));

        const StudioBuiltMesh GripPackMesh = MergeStudioBuiltMeshParts({
            { ConstructStudioKitSurface("AppleBox.glb", Palette), { 0.0f, 0.0f, 0.0f } },
            { ConstructStudioKitSurface("AppleBox.glb", Palette, { 1.0f, 14.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.01f, 0.202f, 0.02f) },
            { ConstructStudioKitSurface("SandBag.glb", Palette, { 1.0f, -22.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(0.18f, 0.0f, 0.42f) },
            { ConstructStudioKitSurface("CableCoil.glb", Palette, { 1.0f, 18.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.24f, 0.0f, -0.46f) },
        }, "Studio3GripPack");
        (void)Ctx.AppendSurfaceEntity(
            "s3-grip-pack", "StudioKit Apple-Boxes, Sandbag & Cable Coil",
            "StudioKit AppleBox.glb + SandBag.glb + CableCoil.glb",
            GripPackMesh,
            ConvertHtmlPositionToWorldZUp(5.95f, 0.0f, 6.75f), Palette.Resolve(StudioMaterialCode::TimberBench), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, -24.0f, 0.0f, 0.0f }));
    }

    Ctx.AppendParticleEmitter(
        "s3-warehouse-dust", "Warehouse HVAC Shaft Dust Motes",
        "Frontier::ParticleSpace (ground-dust) · warehouse air dust motes",
        "ground-dust", ConvertHtmlPositionToWorldZUp(0.25f, 1.85f, -0.40f), 150u, 44.0f, PropsFolder);

    // 5. Atmosphere, Warehouse HVAC Draft Wind & Volumetric Haze
    Scene.Atmosphere.Medium.AtmosphereEnabled = false;
    Scene.Atmosphere.Solar.SolarEnabled       = false;
    Scene.Atmosphere.Clouds.CloudsEnabled     = false;
    Scene.Atmosphere.Stars.StarfieldEnabled   = false;
    for (auto& Moon : Scene.Atmosphere.Moons)
    {
        Moon.Visible = false;
    }
    Scene.Atmosphere.Wind.Enabled              = true;
    Scene.Atmosphere.Wind.SpeedMetersPerSecond = 0.85f;
    Scene.Atmosphere.Wind.BearingDegrees       = 160.0f;
    Scene.Atmosphere.Wind.Turbulence           = 0.18f;
    Scene.Atmosphere.Wind.Steadiness           = 0.88f;
    {
        LocalFogVolume WarehouseHaze {};
        WarehouseHaze.Enabled            = true;
        WarehouseHaze.FollowWind         = true;
        WarehouseHaze.Shape              = AtmosphericVolumeShape::Box;
        WarehouseHaze.VolumeCenterMeters = ConvertHtmlPositionToWorldZUp(0.45f, 2.25f, -0.40f);
        WarehouseHaze.HalfExtentMeters   = { 9.5f, 7.5f, 2.8f };
        WarehouseHaze.EdgeSoftness       = 0.68f;
        WarehouseHaze.Density            = 0.032f;
        WarehouseHaze.Coverage           = 0.56f;
        WarehouseHaze.FeatureScaleMeters = 5.2f;
        WarehouseHaze.AnisotropyG        = 0.66f;
        WarehouseHaze.SelfShadowEnabled  = false;
        WarehouseHaze.FogTint            = { 0.90f, 0.93f, 0.96f };
        Scene.Atmosphere.Fog.LocalFogs.push_back(WarehouseHaze);
    }
    Scene.Sun.SolarIrradiance = { 0.0f, 0.0f, 0.0f };
    Scene.SkyRadiance         = { 0.022f, 0.025f, 0.028f };

    // 6. Camera Presets
    const auto PushPreset = [&](const char* Id, const char* Label, Axis3D PosHtml, Axis3D TgtHtml, float FovDeg)
    {
        PerspectiveCameraBasis Cam {};
        Cam.CameraOrigin       = ConvertHtmlPositionToWorldZUp(PosHtml.X, PosHtml.Y, PosHtml.Z);
        Cam.TargetPoint        = ConvertHtmlPositionToWorldZUp(TgtHtml.X, TgtHtml.Y, TgtHtml.Z);
        Cam.WorldUpAxis        = { 0.0f, 0.0f, 1.0f };
        Cam.VerticalFovRadians = FovDeg * Constants::DegToRadFloat;
        Cam.ViewportWidthPx    = 1280u;
        Cam.ViewportHeightPx   = 720u;
        Cam.NearClipMeters     = 0.10f;
        Ctx.AppendCameraPreset({ Id, Label, Cam });
    };
    PushPreset("s3-cove-hvac", "Warehouse L-Corner Cove & Exposed HVAC", { -3.55f, 1.12f, 6.65f }, { 0.55f, 1.35f, -0.55f }, 42.0f);
    PushPreset("s3-corner-34", "Architectural Corner Pad · 3/4 Perspective", { 3.45f, 1.15f, 5.35f }, { -0.05f, 0.98f, -0.45f }, 39.0f);
    PushPreset("s3-hero-34", "Hero 3/4 · British Racing Green Clearcoat", { -2.45f, 0.92f, 3.15f }, { 0.25f, 0.64f, -0.40f }, 35.0f);
    PushPreset("s3-slider", "Low Slider Camera · Rear Haunch & Cove Curve", { -5.55f, 0.80f, 4.85f }, { 0.25f, 0.72f, -0.40f }, 36.0f);
    PushPreset("s3-bts-wide", "Warehouse Multi-Camera & Lighting BTS Wide", { -3.85f, 1.68f, 9.85f }, { 0.45f, 1.05f, 0.25f }, 44.0f);
    PushPreset("s3-hvac-sil", "Galvanized Spiral HVAC & Softbox Silhouette", { -3.25f, 1.28f, 5.85f }, { 1.15f, 3.45f, -0.95f }, 44.0f);
}

} // namespace AutoSpace

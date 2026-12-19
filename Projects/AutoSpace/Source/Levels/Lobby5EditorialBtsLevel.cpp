/*============================================================================================================================================
                                                      LOBBY5EDITORIALBTSLEVEL.CPP
============================================================================================================================================*/
// 🧩 Studio 1 · Editorial BTS Cyclorama population inside single MainWorld.WorldSpace level (1:1 port of AutoSpaceLobbyBuilder.js)

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Source/Levels/WorkspaceLobbyWorldBuilder.h"

#include "Engine/Constants/MathConstants.h"

#include <cmath>

namespace AutoSpace
{

void BuildLobby5EditorialBtsLevel(IStudioLobbySceneBuilderContext& Ctx, const LobbyPolicy& Policy)
{
    using namespace Frontier;
    using namespace Frontier::GeometricRaster;
    using namespace Frontier::Mathematics;
    using namespace Frontier::World;

    const auto& Palette = Ctx.InspectMaterialPalette();
    auto&       Scene   = Ctx.AccessWorldScene();

    const Axis3D HeroAimHtml { 0.05f, 0.66f, -0.32f };
    const Axis3D HeroAimZUp  = ConvertHtmlPositionToWorldZUp(HeroAimHtml.X, HeroAimHtml.Y, HeroAimHtml.Z);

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

    // Custom Editorial Studio materials
    const uint16_t MicroCementSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "EditorialPlasterCove", SrgbHexToLinearRgb(0xdcdfe4), 0.74f, 0.0f, 0.04f, 0.38f);
    const uint16_t StagePadWhiteSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "EditorialSemiGlossStagePad", SrgbHexToLinearRgb(0xf2f4f7), 0.34f, 0.0f, 0.28f, 0.11f);
    const uint16_t DarkBurnishedConcreteSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "EditorialCharcoalConcrete", SrgbHexToLinearRgb(0x23262a), 0.30f, 0.02f, 0.22f, 0.26f);
    const LinearRGB SilkNeutral = BlackbodyKelvinToLinearRgb(5650.0f);
    const uint16_t  SilkDiffuserSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "EditorialSilkDiffuser", { 0.98f, 0.99f, 1.0f }, 0.88f, 0.0f, 0.0f, 0.25f,
        SilkNeutral, 18.5f);

    // 1. Vehicles Folder (Chalk Alpine White GT coupe + Guards Red calipers)
    const InstanceToken VehiclesFolder = Ctx.CreateFolderEntry("Vehicles", "Studio 1 · Chalk Alpine White GT coupe", {});
    {
        const uint16_t ChalkWhitePaint = RegisterVehicleBodyPaintMaterial(
            Scene.MaterialRegister, "Chalk Alpine White", SrgbHexToLinearRgb(0xf4f6f8), 0.06f, 0.11f, 1.00f);
        const uint16_t CrimsonCaliper = RegisterVehicleBodyPaintMaterial(
            Scene.MaterialRegister, "Guards Red Caliper", SrgbHexToLinearRgb(0xd41c24), 0.35f, 0.20f, 0.85f);

        AppendSplitControlVehicleToLobby(
            Ctx, "vehicle-hero", "Hero Coupe · Chalk Alpine White",
            "ControlledIntegrator · Editorial BTS center stage coupe",
            ConvertHtmlPositionToWorldZUp(0.05f, 0.016f, -0.32f), { 0.74f, 21.0f, 0.0f, 0.0f },
            ChalkWhitePaint, CrimsonCaliper, VehiclesFolder, true);
        Ctx.IncrementVehicleCount();
    }

    // 2. Editorial Studio Architecture
    const InstanceToken ArchFolder = Ctx.CreateFolderEntry("Studio Architecture", "Dark charcoal concrete floor, plaster cyclorama & semi-gloss stage pad", {});
    {
        BurnishedConcreteFloorParams FloorP {};
        FloorP.FloorWidth      = 44.0f;
        FloorP.FloorDepth      = 38.0f;
        FloorP.ExpansionJoints = true;
        FloorP.JointPitch      = 4.8f;
        FloorP.JointStartZ     = 3.85f;
        FloorP.CustomFloorSlot = DarkBurnishedConcreteSlot;
        (void)Ctx.AppendSurfaceEntity(
            "s1-concrete-floor", "Dark Charcoal Concrete Studio Floor",
            "Procedural studio.burnished_concrete · dark studio deck with expansion joints",
            BuildBurnishedConcreteFloorSurface(FloorP, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 0.0f),
            DarkBurnishedConcreteSlot, ArchFolder, false);

        StagePadCycloramaParams PadP {};
        PadP.WallWidth      = 20.5f;
        PadP.WallHeight     = 6.45f;
        PadP.BackZ          = -5.6f;
        PadP.CoveRadius     = 1.75f;
        PadP.PadWidth       = 11.6f;
        PadP.PadDepth       = 7.0f;
        PadP.PadCenterZ     = -0.25f;
        PadP.EdgeTrim       = false;
        PadP.CustomWallSlot = MicroCementSlot;
        PadP.CustomPadSlot  = StagePadWhiteSlot;
        (void)Ctx.AppendSurfaceEntity(
            "s1-stage-pad-cove", "Plaster Cyclorama & Semi-Gloss White Stage Pad",
            "Procedural studio.stage_pad_cyclorama · micro-cement cove & glossy white plinth",
            BuildStagePadCycloramaSurface(PadP, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 0.0f),
            MicroCementSlot, ArchFolder, true);

        CeilingTrussParams CeilP {};
        CeilP.SpanWidth         = 23.0f;
        CeilP.SpanDepth         = 20.0f;
        CeilP.CeilingHeight     = 6.45f;
        CeilP.RibCount          = 14u;
        CeilP.TrussGrid         = false;
        CeilP.CustomCeilingSlot = Palette.Resolve(StudioMaterialCode::BlackFlag);
        (void)Ctx.AppendSurfaceEntity(
            "s1-ceiling", "Pitch-Black Acoustic Studio Ceiling",
            "Procedural studio.ceiling_truss · acoustic black studio ceiling",
            BuildCeilingTrussSurface(CeilP, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 0.0f),
            Palette.Resolve(StudioMaterialCode::BlackFlag), ArchFolder, false);
    }

    // 3. Lighting Rigs (Overhead Architectural Silk + Far-Left LED + Right Fresnel + Right Parabolic Strobe)
    const InstanceToken LightFolder = Ctx.CreateFolderEntry("Lights", "8.8x4.2m architectural overhead silk, LED rim, Fresnel & parabolic fill", {});
    if (Policy.EnableStudioLightingRigs)
    {
        ArchitecturalSilkLightboxParams SilkP {};
        SilkP.Width              = 8.8f;
        SilkP.Depth              = 4.2f;
        SilkP.FrameHeight        = 0.095f;
        SilkP.RimThickness       = 0.062f;
        SilkP.SuspensionDrop     = 2.95f;
        SilkP.CustomDiffuserSlot = SilkDiffuserSlot;
        const Axis3D SilkHtml { 0.0f, 3.38f, -0.25f };
        const InstanceToken SilkTok = Ctx.AppendSurfaceEntity(
            "s1-overhead-silk", "Overhead Architectural Silk Lightbox (8.8x4.2m)",
            "Procedural studio.architectural_silk · razor-thin black architectural silk canopy",
            BuildArchitecturalSilkLightboxSurface(SilkP, Palette),
            ConvertHtmlPositionToWorldZUp(SilkHtml.X, SilkHtml.Y, SilkHtml.Z),
            Palette.Resolve(StudioMaterialCode::BlackFlag), LightFolder, false);

        const Axis3D SilkDownPos = ConvertHtmlPositionToWorldZUp(SilkHtml.X, SilkHtml.Y - 0.02f, SilkHtml.Z);
        const auto SilkDownQuad = ConstructAimedAreaQuadLight(
            SilkDownPos, ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, -0.25f), 8.6f, 4.1f, ScaleRgb(SilkNeutral, 6.55f));
        Scene.AreaLights.push_back(SilkDownQuad);
        (void)Ctx.AppendLuminaireEntity("Overhead Silk Key (5650K)", "Rect Area Light · 8.8x4.2m silk", "light:area",
            SilkDownPos, { 2u, 6.55f, 6.55f, 6.55f, 20.0f, 125.0f, true }, SilkTok, ComputeAreaQuadEulerDegrees(SilkDownQuad));

        const Axis3D CoveWashPos = ConvertHtmlPositionToWorldZUp(SilkHtml.X, SilkHtml.Y + 0.20f, SilkHtml.Z + 1.5f);
        const auto CoveWashQuad = ConstructAimedAreaQuadLight(
            CoveWashPos, ConvertHtmlPositionToWorldZUp(0.0f, 2.0f, -5.5f), 7.4f, 1.5f, ScaleRgb(SilkNeutral, 2.75f));
        Scene.AreaLights.push_back(CoveWashQuad);
        (void)Ctx.AppendLuminaireEntity("Cyclorama Wall Gradient Wash (5650K)", "Rect Area Light · wall wash", "light:area",
            CoveWashPos, { 2u, 2.75f, 2.75f, 2.75f, 17.0f, 120.0f, true }, SilkTok, ComputeAreaQuadEulerDegrees(CoveWashQuad));

        const LinearRGB CoolRim = BlackbodyKelvinToLinearRgb(6100.0f);
        const LinearRGB KeyWarm = BlackbodyKelvinToLinearRgb(5450.0f);

        // Far-left Barn-Door LED Panel
        {
            const Axis3D LedHtml { -4.75f, 0.016f, -0.30f };
            const float  YawDeg  = ComputeHtmlAimForwardXYawDegrees(LedHtml, HeroAimHtml);
            const InstanceToken LedTok = Ctx.AppendSurfaceEntity(
                "s1-left-led", "StudioKit Far-Left Barn-Door LED Panel",
                "StudioKit LedPanelLight.glb · rear-quarter cool rim light",
                ConstructStudioKitSurface("LedPanelLight.glb", Palette),
                ConvertHtmlPositionToWorldZUp(LedHtml.X, LedHtml.Y, LedHtml.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, YawDeg, 0.0f, 0.0f }));
            const Axis3D LampPos = StudioKitPropPosWorld(LedHtml, YawDeg, { 0.54f, 1.54f, 0.0f });
            const auto   RimQuad = ConstructAimedAreaQuadLight(LampPos, HeroAimZUp, 0.68f, 0.62f, ScaleRgb(CoolRim, 9.5f));
            Scene.AreaLights.push_back(RimQuad);
            (void)Ctx.AppendLuminaireEntity("Left LED Rear-Quarter Rim (6100K)", "Rect Area Light · 6100K rim", "light:area",
                LampPos, { 2u, 9.5f, 9.8f, 10.6f, 15.0f, 95.0f, true }, LedTok, ComputeAreaQuadEulerDegrees(RimQuad));
        }

        // Background Fresnel Spot
        {
            const Axis3D FrHtml { 2.55f, 0.016f, -2.95f };
            const float  YawDeg = ComputeHtmlAimForwardXYawDegrees(FrHtml, HeroAimHtml);
            const InstanceToken FrTok = Ctx.AppendSurfaceEntity(
                "s1-right-fresnel", "StudioKit Background Fresnel Spot",
                "StudioKit FresnelSpotLight.glb · warm nose accent key",
                ConstructStudioKitSurface("FresnelSpotLight.glb", Palette, { 0.90f, 0.0f, 0.0f, 0.0f }),
                ConvertHtmlPositionToWorldZUp(FrHtml.X, FrHtml.Y, FrHtml.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, YawDeg, 0.0f, 0.0f }));
            const Axis3D LampPos = StudioKitPropPosWorld(FrHtml, YawDeg, { 0.58f * 0.9f, 1.54f * 0.9f, 0.0f });
            const auto   IesLamp = ConstructAimedPhotometricSpotLight(LampPos, HeroAimZUp, ScaleRgb(KeyWarm, 58.0f), 15.0f, 2u);
            Scene.PhotometricRadiators.push_back(IesLamp);
            (void)Ctx.AppendLuminaireEntity("Right Fresnel Nose Accent (5450K)", "IES Photometric · 5450K nose accent", "light:ies",
                LampPos, { 3u, 58.0f, 54.0f, 49.0f, 15.0f, 34.0f, true }, FrTok, ComputePhotometricEulerDegrees(IesLamp));
        }

        // Far-right Parabolic Strobe
        {
            const Axis3D PbHtml { 4.55f, 0.016f, 0.72f };
            const float  YawDeg = ComputeHtmlAimForwardXYawDegrees(PbHtml, HeroAimHtml);
            const InstanceToken PbTok = Ctx.AppendSurfaceEntity(
                "s1-right-parabolic", "StudioKit Far-Right Parabolic Strobe",
                "StudioKit ParabolicSoftbox.glb · soft parabolic fill",
                ConstructStudioKitSurface("ParabolicSoftbox.glb", Palette),
                ConvertHtmlPositionToWorldZUp(PbHtml.X, PbHtml.Y, PbHtml.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, YawDeg, 0.0f, 0.0f }));
            const Axis3D LampPos = StudioKitPropPosWorld(PbHtml, YawDeg, { 0.90f, 1.54f, 0.0f });
            const auto   FillQuad = ConstructAimedAreaQuadLight(LampPos, HeroAimZUp, 0.96f, 0.96f, ScaleRgb(SilkNeutral, 4.2f));
            Scene.AreaLights.push_back(FillQuad);
            (void)Ctx.AppendLuminaireEntity("Right Parabolic Strobe Fill", "Rect Area Light · parabolic fill", "light:area",
                LampPos, { 2u, 4.2f, 4.2f, 4.2f, 14.0f, 110.0f, true }, PbTok, ComputeAreaQuadEulerDegrees(FillQuad));
        }
    }

    // 4. Camera Rigs (3 Cinema/Stills/Slider rigs + Editor Camera)
    const InstanceToken CamFolder = Ctx.CreateFolderEntry("Camera Rigs", "Editor camera & 3 StudioKit editorial camera rigs", {});
    (void)Ctx.AppendCameraEntity("Editor Camera", "Unrestricted 3D editor navigation camera",
        ConvertHtmlPositionToWorldZUp(0.16f, 1.12f, 6.15f), { 35.0f, 39.0f, 0.1f, 2500.0f, true }, CamFolder, true);
    if (Policy.EnableCameraRigs)
    {
        // Foreground Production Cinema Tripod & Camera
        {
            const Axis3D CamPos { -1.48f, 0.0f, 4.48f };
            const float  YawDeg = ComputeHtmlAimForwardXYawDegrees(CamPos, HeroAimHtml);
            const Axis3D Euler  = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, YawDeg, 0.0f, 0.0f });
            const InstanceToken TripodTok = Ctx.AppendSurfaceEntity(
                "s1-fg-tripod", "StudioKit Foreground Cinema Tripod",
                "StudioKit CameraTripod.glb · foreground cinema tripod",
                ConstructStudioKitSurface("CameraTripod.glb", Palette),
                ConvertHtmlPositionToWorldZUp(CamPos.X, CamPos.Y, CamPos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, Euler);
            (void)Ctx.AppendSurfaceEntity(
                "s1-fg-cam", "StudioKit Production Cinema Camera",
                "StudioKit ProductionCinemaCamera.glb · cinema camera rig",
                ConstructStudioKitSurface("ProductionCinemaCamera.glb", Palette),
                ConvertHtmlPositionToWorldZUp(CamPos.X, 1.415f, CamPos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), TripodTok, true, Euler);
        }

        // Medium-Format Stills Camera & Travel Tripod
        {
            const Axis3D CamPos { 3.85f, 0.0f, 4.85f };
            const float  YawDeg = ComputeHtmlAimForwardXYawDegrees(CamPos, HeroAimHtml);
            const Axis3D Euler  = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, YawDeg, 0.0f, 0.0f });
            const InstanceToken TripodTok = Ctx.AppendSurfaceEntity(
                "s1-mf-tripod", "StudioKit Ball-Head Travel Tripod",
                "StudioKit BallHeadTravelTripod.glb · stills camera tripod",
                ConstructStudioKitSurface("BallHeadTravelTripod.glb", Palette),
                ConvertHtmlPositionToWorldZUp(CamPos.X, CamPos.Y, CamPos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, Euler);
            (void)Ctx.AppendSurfaceEntity(
                "s1-mf-cam", "StudioKit Medium-Format Stills Camera",
                "StudioKit MediumFormatStudioCamera.glb · medium format stills body",
                ConstructStudioKitSurface("MediumFormatStudioCamera.glb", Palette),
                ConvertHtmlPositionToWorldZUp(CamPos.X, 1.475f, CamPos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), TripodTok, true, Euler);
        }

        // Motorized Slider & Compact Cinema Camera
        {
            const Axis3D CamPos { -4.15f, 0.0f, 3.95f };
            const float  YawDeg = ComputeHtmlAimForwardXYawDegrees(CamPos, HeroAimHtml);
            const Axis3D Euler  = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, YawDeg, 0.0f, 0.0f });
            const StudioBuiltMesh SliderMesh = MergeStudioBuiltMeshParts({
                { ConstructStudioKitSurface("CameraSliderTrack.glb", Palette, { 1.0f, 90.0f, 0.0f, 0.0f }), { 0.0f, 0.0f, 0.0f } },
                { ConstructStudioKitSurface("CompactCinemaCamera.glb", Palette), ConvertHtmlPositionToWorldZUp(0.0f, 0.566f, 0.419f) },
            }, "SliderCompactCinemaCamera");
            (void)Ctx.AppendSurfaceEntity(
                "s1-slider-cam", "StudioKit Motorized Slider & Compact Cinema Camera",
                "StudioKit CameraSliderTrack.glb + CompactCinemaCamera.glb",
                SliderMesh,
                ConvertHtmlPositionToWorldZUp(CamPos.X, CamPos.Y, CamPos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, Euler);
        }
    }

    // 5. Studio Props, Tethering Hairpin Desk & ParticleSpace Air Motes
    const InstanceToken PropsFolder = Ctx.CreateFolderEntry("Studio Props & Crew", "Hairpin tether table, C-stand cutter flag, apple-box pack & subtle air motes", {});
    if (Policy.EnableCrewProps)
    {
        const Axis3D DeskPos { 1.96f, 0.0f, 4.32f };
        const float  DeskYaw = ComputeHtmlAimForwardXYawDegrees(DeskPos, HeroAimHtml);
        const InstanceToken DeskTok = Ctx.AppendSurfaceEntity(
            "s1-tether-desk", "Minimalist Hairpin-Leg Tethering Table & Laptop",
            "Procedural studio.editorial_hairpin_desk · welded hairpin legs & open capture laptop",
            BuildEditorialHairpinDeskSurface({ 1.16f, 0.60f, 0.76f }, Palette),
            ConvertHtmlPositionToWorldZUp(DeskPos.X, DeskPos.Y, DeskPos.Z),
            Palette.Resolve(StudioMaterialCode::BlackFlag), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, DeskYaw, 0.0f, 0.0f }));
        const Axis3D LaptopPos = StudioKitPropPosWorld(DeskPos, DeskYaw, { 0.05f, 0.90f, -0.06f });
        const Axis3D LaptopTgt = StudioKitPropPosWorld(DeskPos, DeskYaw, { -1.15f, 0.84f, -0.06f });
        const auto   LaptopQuad = ConstructAimedAreaQuadLight(LaptopPos, LaptopTgt, 0.34f, 0.22f, { 1.6f, 2.8f, 4.8f });
        Scene.AreaLights.push_back(LaptopQuad);
        (void)Ctx.AppendLuminaireEntity("Capture Laptop Screen Glow", "Practical LCD fill", "light:area",
            LaptopPos, { 2u, 1.6f, 2.8f, 4.8f, 3.2f, 95.0f, true }, DeskTok, ComputeAreaQuadEulerDegrees(LaptopQuad));

        // C-Stand Negative-Fill Flag
        {
            const Axis3D FlagPos { -5.35f, 0.0f, 2.35f };
            const float  FlagYaw = ComputeHtmlAimForwardXYawDegrees(FlagPos, HeroAimHtml);
            const StudioBuiltMesh CutterMesh = MergeStudioBuiltMeshParts({
                { ConstructStudioKitSurface("CStandGripArm.glb", Palette), { 0.0f, 0.0f, 0.0f } },
                { ConstructStudioKitSurface("SolidFlag.glb", Palette, { 1.0f, 0.0f, 0.0f, 90.0f }), ConvertHtmlPositionToWorldZUp(0.42f, 1.62f, 0.0f) },
            }, "CStandSolidFlag");
            (void)Ctx.AppendSurfaceEntity(
                "s1-cstand-cutter", "StudioKit C-Stand Negative-Fill Flag",
                "StudioKit CStandGripArm.glb + SolidFlag.glb",
                CutterMesh,
                ConvertHtmlPositionToWorldZUp(FlagPos.X, FlagPos.Y, FlagPos.Z),
                Palette.Resolve(StudioMaterialCode::BlackFlag), PropsFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, FlagYaw, 0.0f, 0.0f }));
        }

        // Apple-box grip pack
        {
            const StudioBuiltMesh GripPackMesh = MergeStudioBuiltMeshParts({
                { ConstructStudioKitSurface("AppleBox.glb", Palette), { 0.0f, 0.0f, 0.0f } },
                { ConstructStudioKitSurface("AppleBox.glb", Palette, { 1.0f, 14.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.01f, 0.202f, 0.02f) },
                { ConstructStudioKitSurface("SandBag.glb", Palette, { 1.0f, -22.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(0.18f, 0.0f, 0.42f) },
                { ConstructStudioKitSurface("CableCoil.glb", Palette, { 1.0f, 18.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.24f, 0.0f, -0.46f) },
            }, "Studio1GripPack");
            (void)Ctx.AppendSurfaceEntity(
                "s1-grip-pack", "StudioKit Apple-Boxes, Sandbag & Cable Coil",
                "StudioKit AppleBox.glb + SandBag.glb + CableCoil.glb",
                GripPackMesh,
                ConvertHtmlPositionToWorldZUp(5.15f, 0.0f, 4.15f), Palette.Resolve(StudioMaterialCode::TimberBench), PropsFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, -22.0f, 0.0f, 0.0f }));
        }
    }

    Ctx.AppendParticleEmitter(
        "s1-studio-dust", "Studio Overhead Silk Dust Motes",
        "Frontier::ParticleSpace (ground-dust) · subtle suspended studio air motes",
        "ground-dust", ConvertHtmlPositionToWorldZUp(0.05f, 1.55f, -0.25f), 110u, 36.0f, PropsFolder);

    // 6. Atmosphere, Subtle Wind & Volumetric Stage Haze
    Scene.Atmosphere.Medium.AtmosphereEnabled = false;
    Scene.Atmosphere.Solar.SolarEnabled       = false;
    Scene.Atmosphere.Clouds.CloudsEnabled     = false;
    Scene.Atmosphere.Stars.StarfieldEnabled   = false;
    for (auto& Moon : Scene.Atmosphere.Moons)
    {
        Moon.Visible = false;
    }
    Scene.Atmosphere.Wind.Enabled              = true;
    Scene.Atmosphere.Wind.SpeedMetersPerSecond = 0.65f;
    Scene.Atmosphere.Wind.BearingDegrees       = 240.0f;
    Scene.Atmosphere.Wind.Turbulence           = 0.14f;
    Scene.Atmosphere.Wind.Steadiness           = 0.92f;
    {
        LocalFogVolume StudioAir {};
        StudioAir.Enabled            = true;
        StudioAir.FollowWind         = true;
        StudioAir.Shape              = AtmosphericVolumeShape::Ellipsoid;
        StudioAir.VolumeCenterMeters = ConvertHtmlPositionToWorldZUp(0.05f, 1.45f, -0.25f);
        StudioAir.HalfExtentMeters   = { 6.5f, 4.5f, 1.9f };
        StudioAir.EdgeSoftness       = 0.72f;
        StudioAir.Density            = 0.022f;
        StudioAir.Coverage           = 0.48f;
        StudioAir.FeatureScaleMeters = 4.5f;
        StudioAir.AnisotropyG        = 0.62f;
        StudioAir.SelfShadowEnabled  = false;
        StudioAir.FogTint            = { 0.95f, 0.96f, 0.98f };
        Scene.Atmosphere.Fog.LocalFogs.push_back(StudioAir);
    }
    Scene.Sun.SolarIrradiance = { 0.0f, 0.0f, 0.0f };
    Scene.SkyRadiance         = { 0.025f, 0.028f, 0.032f };

    // 7. Camera Presets (6 exact editorial presets)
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
    PushPreset("s1-bts-tripod", "Editorial BTS · Tripod & Hairpin Table", { 0.16f, 1.12f, 6.15f }, { 0.05f, 1.02f, -0.30f }, 39.0f);
    PushPreset("s1-profile", "Clean Stage Pad · Chalk White GT Profile", { -0.20f, 0.96f, 3.95f }, { 0.05f, 0.68f, -0.32f }, 36.0f);
    PushPreset("s1-clearcoat", "Semi-Gloss Pad Reflection & Clearcoat 3/4", { 2.75f, 0.88f, 2.95f }, { 0.05f, 0.64f, -0.32f }, 35.0f);
    PushPreset("s1-slider", "Low Slider Camera · Rear Quarter POV", { -3.35f, 0.78f, 3.25f }, { 0.05f, 0.64f, -0.32f }, 36.0f);
    PushPreset("s1-stills", "Medium-Format Stills Camera · Nose 3/4", { 3.25f, 1.38f, 4.15f }, { 0.05f, 0.68f, -0.32f }, 36.0f);
    PushPreset("s1-wide", "Wide Multi-Camera Editorial Soundstage", { 0.25f, 1.62f, 8.65f }, { 0.05f, 0.96f, 0.15f }, 43.0f);
}

} // namespace AutoSpace

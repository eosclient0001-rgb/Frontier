/*============================================================================================================================================
                                                  LOBBY6SYMMETRICALBOUNCEHMILEVEL.CPP
============================================================================================================================================*/
// 🧩 Studio 2 · Symmetrical Twin-Bounce HMI Cyclorama population inside single MainWorld.WorldSpace level

//------------------------------------------------------------------------------------------------------------------------
//                                                        INCLUDES
//------------------------------------------------------------------------------------------------------------------------

#include "Source/Levels/WorkspaceLobbyWorldBuilder.h"

#include "Engine/Constants/MathConstants.h"

#include <cmath>

namespace AutoSpace
{

void BuildLobby6SymmetricalBounceHmiLevel(IStudioLobbySceneBuilderContext& Ctx, const LobbyPolicy& Policy)
{
    using namespace Frontier;
    using namespace Frontier::GeometricRaster;
    using namespace Frontier::Mathematics;
    using namespace Frontier::World;

    const auto& Palette = Ctx.InspectMaterialPalette();
    auto&       Scene   = Ctx.AccessWorldScene();

    const Axis3D HeroCenterHtml { 0.0f, 0.0f, -0.05f };
    const Axis3D BackCoveAimHtml { 0.0f, 1.48f, -4.85f };
    const Axis3D HeroCamTgtHtml { 0.0f, 0.66f, -0.35f };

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

    const LinearRGB Daylight5600 = BlackbodyKelvinToLinearRgb(5600.0f);
    const LinearRGB Bounce5500   = BlackbodyKelvinToLinearRgb(5500.0f);

    // Custom Studio 2 materials
    const uint16_t PureWhiteCoveSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "PureWhiteStudioCove", SrgbHexToLinearRgb(0xf5f7fa), 0.66f, 0.0f, 0.06f, 0.36f);
    const uint16_t RawForecourtSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "ExpansionJointDarkConcrete", SrgbHexToLinearRgb(0x26292e), 0.34f, 0.02f, 0.18f, 0.30f);
    const uint16_t SpaceSilkSlot = RegisterCustomStudioMaterial(
        Scene.MaterialRegister, "FullSpanSpaceSilk", { 0.98f, 0.99f, 1.0f }, 0.88f, 0.0f, 0.0f, 0.25f,
        Daylight5600, 18.5f);

    // 1. Vehicles Folder (Obsidian Metallic Black coupe + Titanium Silver calipers)
    const InstanceToken VehiclesFolder = Ctx.CreateFolderEntry("Vehicles", "Studio 2 · Deep Obsidian Metallic GT coupe", {});
    {
        const uint16_t ObsidianPaint = RegisterVehicleBodyPaintMaterial(
            Scene.MaterialRegister, "Obsidian Metallic Black", SrgbHexToLinearRgb(0x0b0d11), 0.72f, 0.08f, 1.00f);
        const uint16_t SilverCaliper = RegisterVehicleBodyPaintMaterial(
            Scene.MaterialRegister, "Titanium Silver Caliper", SrgbHexToLinearRgb(0xc8cdd4), 0.75f, 0.18f, 0.88f);

        AppendSplitControlVehicleToLobby(
            Ctx, "vehicle-hero", "Hero Coupe · Deep Obsidian Metallic",
            "ControlledIntegrator · Symmetrical HMI bounce cyclorama",
            ConvertHtmlPositionToWorldZUp(0.0f, 0.016f, -0.35f), { 0.74f, -32.0f, 0.0f, 0.0f },
            ObsidianPaint, SilverCaliper, VehiclesFolder, true);
        Ctx.IncrementVehicleCount();
    }

    // 2. Pure White 3-Wall Infinity Cove, Smooth White Ceiling & Concrete Forecourt w/ Cable Snake
    const InstanceToken ArchFolder = Ctx.CreateFolderEntry("Studio Architecture", "Pure white 3-wall cove, smooth white ceiling & expansion-joint forecourt", {});
    {
        BurnishedConcreteFloorParams FloorP {};
        FloorP.FloorWidth      = 44.0f;
        FloorP.FloorDepth      = 38.0f;
        FloorP.ExpansionJoints = true;
        FloorP.JointPitch      = 4.2f;
        FloorP.JointStartZ     = 4.02f;
        FloorP.FrontCableSnake = true;
        FloorP.CableSnakeZ     = 4.28f;
        FloorP.CableSnakeSpan  = 10.6f;
        FloorP.CustomFloorSlot = RawForecourtSlot;
        (void)Ctx.AppendSurfaceEntity(
            "s2-forecourt-floor", "Expansion-Joint Concrete Forecourt & Cable Snake",
            "Procedural studio.burnished_concrete · dark concrete forecourt & front cable snake",
            BuildBurnishedConcreteFloorSurface(FloorP, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 0.0f),
            RawForecourtSlot, ArchFolder, false);

        CycloramaParams CoveP {};
        CoveP.CoveWidth      = 16.8f;
        CoveP.FloorDepth     = 9.8f;
        CoveP.WallHeight     = 6.25f;
        CoveP.CoveRadius     = 2.15f;
        CoveP.SideWings      = true;
        CoveP.EntranceLip    = true;
        CoveP.CustomCoveSlot = PureWhiteCoveSlot;
        (void)Ctx.AppendSurfaceEntity(
            "s2-white-cove", "Pure White 3-Wall Infinity Cyclorama",
            "Procedural studio.cyclorama · luminous pure white 3-wall cove",
            BuildCycloramaSurface(CoveP, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.014f, -0.88f),
            PureWhiteCoveSlot, ArchFolder, true);

        CeilingTrussParams CeilP {};
        CeilP.SpanWidth         = 19.0f;
        CeilP.SpanDepth         = 16.0f;
        CeilP.CeilingHeight     = 6.25f;
        CeilP.RibCount          = 4u;
        CeilP.TrussGrid         = false;
        CeilP.CustomCeilingSlot = PureWhiteCoveSlot;
        (void)Ctx.AppendSurfaceEntity(
            "s2-white-ceiling", "Smooth White Studio Ceiling",
            "Procedural studio.ceiling_truss · smooth luminous white ceiling",
            BuildCeilingTrussSurface(CeilP, Palette),
            ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, 0.0f),
            PureWhiteCoveSlot, ArchFolder, false);
    }

    // 3. Lighting Rigs (10.2x4.9m Space Silk + Twin 33° Bounce Boards + 4 Low-Floor HMI Floods + 2 Tall Blue Arri HMIs)
    const InstanceToken LightFolder = Ctx.CreateFolderEntry("Lights & Bounce Rigs", "Full-span space silk, twin 33° poly bounce boards, 4 floor HMI floods & twin Arri HMIs", {});
    if (Policy.EnableStudioLightingRigs)
    {
        ArchitecturalSilkLightboxParams SilkP {};
        SilkP.Width              = 10.2f;
        SilkP.Depth              = 4.9f;
        SilkP.FrameHeight        = 0.14f;
        SilkP.RimThickness       = 0.068f;
        SilkP.SuspensionDrop     = 2.55f;
        SilkP.CenterMast         = true;
        SilkP.CustomDiffuserSlot = SpaceSilkSlot;
        const Axis3D SilkHtml { 0.0f, 3.56f, -0.35f };
        const InstanceToken SilkTok = Ctx.AppendSurfaceEntity(
            "s2-space-silk", "Full-Span Space Silk Frame (10.2x4.9m)",
            "Procedural studio.architectural_silk · space silk canopy with center mast",
            BuildArchitecturalSilkLightboxSurface(SilkP, Palette),
            ConvertHtmlPositionToWorldZUp(SilkHtml.X, SilkHtml.Y, SilkHtml.Z),
            Palette.Resolve(StudioMaterialCode::BlackFlag), LightFolder, false);

        const Axis3D SilkDownPos = ConvertHtmlPositionToWorldZUp(SilkHtml.X, SilkHtml.Y - 0.02f, SilkHtml.Z);
        const auto SilkDownQuad = ConstructAimedAreaQuadLight(
            SilkDownPos, ConvertHtmlPositionToWorldZUp(0.0f, 0.0f, -0.35f), 10.0f, 4.8f, ScaleRgb(Daylight5600, 6.25f));
        Scene.AreaLights.push_back(SilkDownQuad);
        (void)Ctx.AppendLuminaireEntity("Full-Span Space Silk Key (10.2x4.9m)", "Rect Area Light · overhead space silk", "light:area",
            SilkDownPos, { 2u, 6.25f, 6.25f, 6.25f, 21.0f, 125.0f, true }, SilkTok, ComputeAreaQuadEulerDegrees(SilkDownQuad));

        const Axis3D CeilUpPos = ConvertHtmlPositionToWorldZUp(SilkHtml.X, SilkHtml.Y + 0.22f, SilkHtml.Z);
        const auto CeilUpQuad = ConstructAimedAreaQuadLight(
            CeilUpPos, ConvertHtmlPositionToWorldZUp(0.0f, 6.25f, -0.35f), 9.2f, 4.4f, ScaleRgb(Daylight5600, 2.35f));
        Scene.AreaLights.push_back(CeilUpQuad);
        (void)Ctx.AppendLuminaireEntity("Upper White Ceiling Soft Bounce", "Rect Area Light · upward white bounce", "light:area",
            CeilUpPos, { 2u, 2.35f, 2.35f, 2.35f, 12.0f, 120.0f, true }, SilkTok, ComputeAreaQuadEulerDegrees(CeilUpQuad));

        // Symmetrical Left & Right 33° White Poly Bounce Boards
        for (const float Side : { -1.0f, 1.0f })
        {
            const Axis3D Pos { Side * 3.35f, 0.015f, 0.25f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroCenterHtml);
            const InstanceToken BounceTok = Ctx.AppendSurfaceEntity(
                (Side < 0.0f) ? "s2-left-bounce" : "s2-right-bounce",
                (Side < 0.0f) ? "StudioKit Left 33° White Poly Bounce Board" : "StudioKit Right 33° White Poly Bounce Board",
                "StudioKit PolyBounceBoardStand.glb · 33° A-frame white bounce flat",
                ConstructStudioKitSurface("PolyBounceBoardStand.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::TrackPaintWhite), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f }));
            const Axis3D QuadPos = StudioKitPropPosWorld(Pos, Yaw, { 0.22f, 0.56f, 0.0f });
            const Axis3D QuadTgt = StudioKitPropPosWorld(Pos, Yaw, { 4.20f, 0.68f, 0.0f });
            const auto   Quad    = ConstructAimedAreaQuadLight(QuadPos, QuadTgt, 2.05f, 1.20f, ScaleRgb(Bounce5500, 3.85f));
            Scene.AreaLights.push_back(Quad);
            (void)Ctx.AppendLuminaireEntity(
                (Side < 0.0f) ? "Left 33° Bounce Beltline Fill" : "Right 33° Bounce Beltline Fill",
                "Rect Area Light · 5500K door beltline fill", "light:area",
                QuadPos, { 2u, 3.85f, 3.80f, 3.72f, 14.0f, 115.0f, true }, BounceTok, ComputeAreaQuadEulerDegrees(Quad));
        }

        // 4 Low-Floor Blue HMI Floods aimed outward/upward into side cyclorama coves + 2 Ballast Packs
        const struct FloodSpec { const char* Id; const char* Title; float X; float Z; float AimZ; } Floods[] = {
            { "s2-l-floor-hmi-1", "StudioKit Left-Rear Low-Floor Blue HMI Flood",  -4.82f, -0.18f, -0.45f },
            { "s2-l-floor-hmi-2", "StudioKit Left-Front Low-Floor Blue HMI Flood", -4.92f,  0.68f,  0.95f },
            { "s2-r-floor-hmi-1", "StudioKit Right-Rear Low-Floor Blue HMI Flood",  4.82f, -0.18f, -0.45f },
            { "s2-r-floor-hmi-2", "StudioKit Right-Front Low-Floor Blue HMI Flood", 4.92f,  0.68f,  0.95f },
        };
        for (const auto& F : Floods)
        {
            const Axis3D Pos { F.X, 0.015f, F.Z };
            const Axis3D Tgt { (F.X < 0.0f) ? -8.20f : 8.20f, 0.0f, F.AimZ };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, Tgt);
            const InstanceToken FloodTok = Ctx.AppendSurfaceEntity(
                F.Id, F.Title,
                "StudioKit LowFloorHmiFresnel.glb · low-floor side cove wash",
                ConstructStudioKitSurface("LowFloorHmiFresnel.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::StadiumSkyBlue), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f }));
            const Axis3D QuadPos = StudioKitPropPosWorld(Pos, Yaw, { 0.26f, 0.66f, 0.0f });
            const Axis3D QuadTgt = StudioKitPropPosWorld(Pos, Yaw, { 3.40f, 2.85f, 0.0f });
            const auto   Quad    = ConstructAimedAreaQuadLight(QuadPos, QuadTgt, 0.55f, 0.55f, ScaleRgb(Daylight5600, 3.60f));
            Scene.AreaLights.push_back(Quad);
            (void)Ctx.AppendLuminaireEntity(F.Title, "Rect Area Light · side cove wash", "light:area",
                QuadPos, { 2u, 3.60f, 3.60f, 3.60f, 13.0f, 105.0f, true }, FloodTok, ComputeAreaQuadEulerDegrees(Quad));
        }

        for (const float Side : { -1.0f, 1.0f })
        {
            const float BallastYaw = (Side < 0.0f) ? 32.0f : 148.0f;
            (void)Ctx.AppendSurfaceEntity(
                (Side < 0.0f) ? "s2-left-ballast" : "s2-right-ballast",
                (Side < 0.0f) ? "StudioKit Left Floor HMI Ballast Pack" : "StudioKit Right Floor HMI Ballast Pack",
                "StudioKit HmiBallastUnit.glb",
                ConstructStudioKitSurface("HmiBallastUnit.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Side * 5.58f, 0.015f, 1.08f),
                Palette.Resolve(StudioMaterialCode::StadiumSkyBlue), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, BallastYaw, 0.0f, 0.0f }));
        }

        // Symmetrical Left & Right Tall Blue Arri HMI Fresnel Stands aimed inward & backward onto back cyclorama
        for (const float Side : { -1.0f, 1.0f })
        {
            const Axis3D Pos { Side * 3.75f, 0.015f, -1.62f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, BackCoveAimHtml);
            const InstanceToken HmiTok = Ctx.AppendSurfaceEntity(
                (Side < 0.0f) ? "s2-left-arri-hmi" : "s2-right-arri-hmi",
                (Side < 0.0f) ? "StudioKit Left Tall Blue Arri HMI Stand" : "StudioKit Right Tall Blue Arri HMI Stand",
                "StudioKit ArriHmiFresnelLight.glb · tall blue Arri HMI aimed onto back cove",
                ConstructStudioKitSurface("ArriHmiFresnelLight.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::StadiumSkyBlue), LightFolder, true,
                ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f }));
            const Axis3D LampPos = StudioKitPropPosWorld(Pos, Yaw, { 0.36f, 2.04f, 0.0f });
            const Axis3D LampTgt = StudioKitPropPosWorld(Pos, Yaw, { 4.80f, 1.98f, 0.0f });
            const auto   IesLamp = ConstructAimedPhotometricSpotLight(LampPos, LampTgt, ScaleRgb(Daylight5600, 115.0f), 18.0f, 2u);
            Scene.PhotometricRadiators.push_back(IesLamp);
            (void)Ctx.AppendLuminaireEntity(
                (Side < 0.0f) ? "Left Blue Arri HMI Back-Cyclorama Halo" : "Right Blue Arri HMI Back-Cyclorama Halo",
                "IES Photometric · 5600K cyclorama horizon halo", "light:ies",
                LampPos, { 3u, 115.0f, 115.0f, 115.0f, 18.0f, 44.0f, true }, HmiTok, ComputePhotometricEulerDegrees(IesLamp));
        }
    }

    // 4. Camera Rigs & Forecourt Crew Props
    const InstanceToken CamFolder = Ctx.CreateFolderEntry("Camera Rigs", "Editor camera & 3 forecourt StudioKit camera rigs", {});
    (void)Ctx.AppendCameraEntity("Editor Camera", "Unrestricted 3D editor navigation camera",
        ConvertHtmlPositionToWorldZUp(0.0f, 1.02f, 7.25f), { 35.0f, 42.0f, 0.1f, 2500.0f, true }, CamFolder, true);
    if (Policy.EnableCameraRigs)
    {
        // Left Medium-Format Stills Camera
        {
            const Axis3D Pos { -2.85f, 0.0f, 6.45f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroCamTgtHtml);
            const Axis3D Eul = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f });
            const InstanceToken TripodTok = Ctx.AppendSurfaceEntity(
                "s2-left-tripod", "StudioKit Medium-Format Travel Tripod",
                "StudioKit BallHeadTravelTripod.glb",
                ConstructStudioKitSurface("BallHeadTravelTripod.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, Eul);
            (void)Ctx.AppendSurfaceEntity(
                "s2-left-stills-cam", "StudioKit Medium-Format Stills Camera",
                "StudioKit MediumFormatStudioCamera.glb",
                ConstructStudioKitSurface("MediumFormatStudioCamera.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, 1.475f, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), TripodTok, true, Eul);
        }

        // Right Production Cinema Camera
        {
            const Axis3D Pos { 2.85f, 0.0f, 6.45f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroCamTgtHtml);
            const Axis3D Eul = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f });
            const InstanceToken TripodTok = Ctx.AppendSurfaceEntity(
                "s2-right-tripod", "StudioKit Production Cinema Tripod",
                "StudioKit CameraTripod.glb",
                ConstructStudioKitSurface("CameraTripod.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, Eul);
            (void)Ctx.AppendSurfaceEntity(
                "s2-right-cinema-cam", "StudioKit Production Cinema Camera",
                "StudioKit ProductionCinemaCamera.glb",
                ConstructStudioKitSurface("ProductionCinemaCamera.glb", Palette),
                ConvertHtmlPositionToWorldZUp(Pos.X, 1.415f, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), TripodTok, true, Eul);
        }

        // Forecourt Slider & Compact Cinema Camera
        {
            const Axis3D Pos { -4.95f, 0.0f, 5.55f };
            const float  Yaw = ComputeHtmlAimForwardXYawDegrees(Pos, HeroCamTgtHtml);
            const Axis3D Eul = ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, Yaw, 0.0f, 0.0f });
            const StudioBuiltMesh SliderMesh = MergeStudioBuiltMeshParts({
                { ConstructStudioKitSurface("CameraSliderTrack.glb", Palette, { 1.0f, 90.0f, 0.0f, 0.0f }), { 0.0f, 0.0f, 0.0f } },
                { ConstructStudioKitSurface("CompactCinemaCamera.glb", Palette), ConvertHtmlPositionToWorldZUp(0.0f, 0.566f, 0.419f) },
            }, "Studio2SliderCam");
            (void)Ctx.AppendSurfaceEntity(
                "s2-forecourt-slider", "StudioKit Motorized Slider & Compact Cinema Camera",
                "StudioKit CameraSliderTrack.glb + CompactCinemaCamera.glb",
                SliderMesh,
                ConvertHtmlPositionToWorldZUp(Pos.X, Pos.Y, Pos.Z),
                Palette.Resolve(StudioMaterialCode::DarkMetal), CamFolder, true, Eul);
        }
    }

    const InstanceToken PropsFolder = Ctx.CreateFolderEntry("Forecourt Crew Props", "Video Village cart, grip apple-box pack & subtle studio air motes", {});
    if (Policy.EnableCrewProps)
    {
        const Axis3D VvPos { 5.35f, 0.0f, 5.65f };
        const float  VvYaw = ComputeHtmlAimForwardXYawDegrees(VvPos, HeroCamTgtHtml);
        const InstanceToken VvTok = Ctx.AppendSurfaceEntity(
            "s2-video-village", "StudioKit Forecourt Video Village Monitor Cart",
            "StudioKit VideoVillageCart.glb",
            ConstructStudioKitSurface("VideoVillageCart.glb", Palette),
            ConvertHtmlPositionToWorldZUp(VvPos.X, VvPos.Y, VvPos.Z),
            Palette.Resolve(StudioMaterialCode::DarkMetal), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, VvYaw, 0.0f, 0.0f }));
        const Axis3D LcdPos = StudioKitPropPosWorld(VvPos, VvYaw, { -0.42f, 1.42f, 0.0f });
        const Axis3D LcdTgt = StudioKitPropPosWorld(VvPos, VvYaw, { -1.55f, 1.32f, 0.0f });
        const auto   LcdQuad = ConstructAimedAreaQuadLight(LcdPos, LcdTgt, 0.50f, 0.30f, { 1.8f, 3.1f, 5.2f });
        Scene.AreaLights.push_back(LcdQuad);
        (void)Ctx.AppendLuminaireEntity("Forecourt Video Village 24-Inch LCD Glow", "Practical monitor glow", "light:area",
            LcdPos, { 2u, 1.8f, 3.1f, 5.2f, 3.8f, 95.0f, true }, VvTok, ComputeAreaQuadEulerDegrees(LcdQuad));

        const StudioBuiltMesh GripPackMesh = MergeStudioBuiltMeshParts({
            { ConstructStudioKitSurface("AppleBox.glb", Palette), { 0.0f, 0.0f, 0.0f } },
            { ConstructStudioKitSurface("AppleBox.glb", Palette, { 1.0f, 14.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.01f, 0.202f, 0.02f) },
            { ConstructStudioKitSurface("SandBag.glb", Palette, { 1.0f, -22.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(0.18f, 0.0f, 0.42f) },
            { ConstructStudioKitSurface("CableCoil.glb", Palette, { 1.0f, 18.0f, 0.0f, 0.0f }), ConvertHtmlPositionToWorldZUp(-0.24f, 0.0f, -0.46f) },
        }, "Studio2ForecourtGrip");
        (void)Ctx.AppendSurfaceEntity(
            "s2-forecourt-grip", "StudioKit Forecourt Apple-Boxes, Sandbag & Cable",
            "StudioKit AppleBox.glb + SandBag.glb + CableCoil.glb",
            GripPackMesh,
            ConvertHtmlPositionToWorldZUp(-5.65f, 0.0f, 6.45f), Palette.Resolve(StudioMaterialCode::TimberBench), PropsFolder, true,
            ConvertHtmlBakeRotationToWorldEulerDegrees({ 1.0f, 26.0f, 0.0f, 0.0f }));
    }

    Ctx.AppendParticleEmitter(
        "s2-studio-dust", "Studio Cyclorama Air Motes",
        "Frontier::ParticleSpace (ground-dust) · fine luminous cyclorama air motes",
        "ground-dust", ConvertHtmlPositionToWorldZUp(0.0f, 1.65f, -0.35f), 110u, 36.0f, PropsFolder);

    // 5. Atmosphere, Gentle Wind & Volumetric Haze
    Scene.Atmosphere.Medium.AtmosphereEnabled = false;
    Scene.Atmosphere.Solar.SolarEnabled       = false;
    Scene.Atmosphere.Clouds.CloudsEnabled     = false;
    Scene.Atmosphere.Stars.StarfieldEnabled   = false;
    for (auto& Moon : Scene.Atmosphere.Moons)
    {
        Moon.Visible = false;
    }
    Scene.Atmosphere.Wind.Enabled              = true;
    Scene.Atmosphere.Wind.SpeedMetersPerSecond = 0.55f;
    Scene.Atmosphere.Wind.BearingDegrees       = 190.0f;
    Scene.Atmosphere.Wind.Turbulence           = 0.12f;
    Scene.Atmosphere.Wind.Steadiness           = 0.94f;
    {
        LocalFogVolume CoveGlowHaze {};
        CoveGlowHaze.Enabled            = true;
        CoveGlowHaze.FollowWind         = true;
        CoveGlowHaze.Shape              = AtmosphericVolumeShape::Ellipsoid;
        CoveGlowHaze.VolumeCenterMeters = ConvertHtmlPositionToWorldZUp(0.0f, 1.55f, -0.35f);
        CoveGlowHaze.HalfExtentMeters   = { 7.5f, 5.2f, 2.1f };
        CoveGlowHaze.EdgeSoftness       = 0.74f;
        CoveGlowHaze.Density            = 0.020f;
        CoveGlowHaze.Coverage           = 0.45f;
        CoveGlowHaze.FeatureScaleMeters = 4.8f;
        CoveGlowHaze.AnisotropyG        = 0.65f;
        CoveGlowHaze.SelfShadowEnabled  = false;
        CoveGlowHaze.FogTint            = { 0.98f, 0.99f, 1.00f };
        Scene.Atmosphere.Fog.LocalFogs.push_back(CoveGlowHaze);
    }
    Scene.Sun.SolarIrradiance = { 0.0f, 0.0f, 0.0f };
    Scene.SkyRadiance         = { 0.12f, 0.13f, 0.14f };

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
    PushPreset("s2-wide", "Symmetrical Wide · Concrete Seam & Twin Bounce Rigs", { 0.0f, 1.02f, 7.25f }, { 0.0f, 1.06f, -0.35f }, 42.0f);
    PushPreset("s2-hero-34", "Hero 3/4 · Obsidian Clearcoat Horizon Beltline", { 2.45f, 0.94f, 3.65f }, { -0.05f, 0.66f, -0.35f }, 35.0f);
    PushPreset("s2-left-rig", "Left 33° Bounce Board, Outward Floods & Blue HMI", { -1.15f, 0.98f, 4.15f }, { -3.65f, 0.82f, -0.25f }, 40.0f);
    PushPreset("s2-right-rig", "Right Blue Arri HMI & Back-Cyclorama Halo", { 1.15f, 1.02f, 4.15f }, { 3.65f, 1.12f, -1.65f }, 40.0f);
    PushPreset("s2-forecourt", "Forecourt BTS · 3 Camera Rigs & Video Village", { 0.0f, 1.58f, 9.65f }, { 0.0f, 0.98f, 0.35f }, 43.0f);
    PushPreset("s2-overview", "Elevated Soundstage Symmetry Overview", { 0.0f, 2.35f, 8.45f }, { 0.0f, 0.92f, -0.45f }, 44.0f);
}

} // namespace AutoSpace

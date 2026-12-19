/*============================================================================================================================================
                                               SOLIDARCMODULARCOMPONENTVALIDATION.CPP
============================================================================================================================================*/
// 🧩 End-to-end validation of SolidArc modular components: dual-gated controls, stair re-authoring, colour channels,
//    user CAD capture, all 15 B-rep generators, .solidarc preset persistence & SwiftShader GPU colour-channel proofs

#include "Engine/Codecs/SolidArcContainerCodec.h"
#include "Engine/GeometricRaster/VulkanInterchange.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherDocumentCodec.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherMatcap.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherScene.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"
#include "Engine/Workspaces/ParametricSketcher/Viewport/SketcherPortableImage.h"
#include "Engine/Workspaces/ParametricSketcher/Viewport/SketcherRasterization.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <filesystem>
#include <map>
#include <string>
#include <utility>
#include <vector>

namespace
{

using namespace Frontier;
using namespace Frontier::Codecs;
using namespace Frontier::GeometrySpace::Parametric;
using namespace Frontier::Workspaces::Sketcher;

bool VerifyCondition(bool Condition, const char* Label)
{
    if (!Condition)
    {
        std::fprintf(stderr, "[SolidArcModularComponentValidation] FAILED: %s\n", Label);
        return false;
    }
    return true;
}

void ComputeSceneBounds(
    const SketcherScene&   Scene,
    std::array<double, 3>& OutLow,
    std::array<double, 3>& OutHigh) noexcept
{
    if (Scene.Corners.empty())
    {
        OutLow  = { -0.5, -0.5, -0.5 };
        OutHigh = { +0.5, +0.5, +0.5 };
        return;
    }
    OutLow  = { +1.0e30, +1.0e30, +1.0e30 };
    OutHigh = { -1.0e30, -1.0e30, -1.0e30 };
    for (const SketcherSceneCorner& Corner : Scene.Corners)
    {
        for (std::size_t Axis = 0u; Axis < 3u; ++Axis)
        {
            const double Coord = static_cast<double>(Corner.Position[Axis]);
            OutLow[Axis]       = std::min(OutLow[Axis], Coord);
            OutHigh[Axis]      = std::max(OutHigh[Axis], Coord);
        }
    }
}

bool RenderDocumentViewToBuffer(
    GeometricRaster::VulkanInterchange& Device,
    SketcherRasterization&              Raster,
    const SketcherDocument&             Document,
    const SketcherScene&                Scene,
    const SketcherMatcapLibrary&        Matcaps,
    double                              AzimuthRadians,
    double                              ElevationRadians,
    double                              DistanceScale,
    uint32_t                            WidthPx,
    uint32_t                            HeightPx,
    std::vector<uint32_t>&              OutPixels,
    uint32_t&                           OutForegroundTexels)
{
    std::array<double, 3> Low {};
    std::array<double, 3> High {};
    ComputeSceneBounds(Scene, Low, High);

    OrbitCamera Cam {};
    Cam.Azimuth     = AzimuthRadians;
    Cam.Elevation   = ElevationRadians;
    Cam.FieldOfView = 0.62;
    FitOrbitCamera(Cam, Low, High);
    Cam.Distance *= DistanceScale;

    const OrbitCameraBasis Basis = FrameOrbitCamera(Cam, static_cast<double>(WidthPx), static_cast<double>(HeightPx));

    Raster.Resize(WidthPx, HeightPx);
    Raster.UploadScene(Scene);
    const std::vector<uint32_t> FaceWords = AssembleSketcherMatcapLayers(Scene, Document.Appearance, Matcaps);
    const std::vector<uint32_t> EdgeWords(Scene.Edges.size(), 0u);
    Raster.AssignStates(FaceWords, EdgeWords);
    Raster.AssignColourChannels(AssembleSketcherColourChannelBlocks(Document.Appearance));

    SketcherViewportStyle Style {};
    Style.GridEnabled     = true;
    Style.EdgesEnabled    = true;
    Style.SurfacesEnabled = true;
    Style.EdgeStroke      = 0.85f;

    VkCommandBuffer Cmd = Device.BeginSingleTimeCommands();
    Raster.Record(Cmd, Basis, Style, true, static_cast<int>(WidthPx / 2u), static_cast<int>(HeightPx / 2u));
    vkEndCommandBuffer(Cmd);
    const uint64_t Tick = Device.DispatchCommandBufferAsync(Cmd);
    if (!Device.AwaitTimelineTick(Tick))
    {
        Device.FreeCommandBuffer(Cmd);
        return false;
    }
    Device.FreeCommandBuffer(Cmd);

    const uint32_t* ColourPtr   = Raster.ReadbackColour();
    const uint32_t* IdentityPtr = Raster.ReadbackIdentity();
    if (ColourPtr == nullptr || IdentityPtr == nullptr) return false;

    const std::size_t TotalPx = static_cast<std::size_t>(WidthPx) * static_cast<std::size_t>(HeightPx);
    OutPixels.assign(ColourPtr, ColourPtr + TotalPx);
    OutForegroundTexels = 0u;
    for (std::size_t Idx = 0u; Idx < TotalPx; ++Idx)
        if (IdentityPtr[Idx] != 0u) ++OutForegroundTexels;
    return true;
}

[[nodiscard]] double MeanAbsolutePixelDelta(const std::vector<uint32_t>& A, const std::vector<uint32_t>& B) noexcept
{
    if (A.size() != B.size() || A.empty()) return 0.0;
    double Sum = 0.0;
    for (std::size_t Idx = 0u; Idx < A.size(); ++Idx)
    {
        for (uint32_t Shift = 0u; Shift < 24u; Shift += 8u)
            Sum += std::abs(double((A[Idx] >> Shift) & 0xFFu) - double((B[Idx] >> Shift) & 0xFFu));
    }
    return Sum / (3.0 * double(A.size()));
}

// Non-factory readings that exercise alternate choices & gated branches on every generator.
void ApplyAlternateReadings(std::string_view GeneratorId, SolidArcModularInstance& Instance)
{
    if (GeneratorId == "Architectural.Stair")
    {
        Instance.AssignReading("StepCount", 9.0);
        Instance.AssignReading("StepGoing", 0.30);
        Instance.AssignReading("StairWidth", 1.40);
        Instance.AssignReading("HeightMode", 1.0);
        Instance.AssignReading("TotalRise", 1.80);
        Instance.AssignReading("RisersClosed", 0.0);
        Instance.AssignReading("StringerStyle", 2.0); // Mono spine
        Instance.AssignReading("LandingEnabled", 1.0);
        Instance.AssignReading("LandingRailingEnabled", 1.0);
        Instance.AssignReading("MidRailEnabled", 0.0);
        Instance.AssignReading("BalustersEnabled", 1.0);
        Instance.AssignReading("BalustersPerStep", 2.0);
    }
    else if (GeneratorId == "Architectural.Guardrail")
    {
        Instance.AssignReading("Length", 3.60);
        Instance.AssignReading("KickPlateEnabled", 1.0);
        Instance.AssignReading("BalustersEnabled", 1.0);
        Instance.AssignReading("BasePlatesEnabled", 0.0);
    }
    else if (GeneratorId == "Architectural.Pillar")
    {
        Instance.AssignReading("FlutesEnabled", 1.0);
        Instance.AssignReading("FluteCount", 16.0);
        Instance.AssignReading("CapitalEnabled", 0.0);
    }
    else if (GeneratorId == "Architectural.ArchPortal")
    {
        Instance.AssignReading("ArchForm", 1.0); // Segmental
        Instance.AssignReading("RiseHeight", 0.90);
        Instance.AssignReading("TrimEnabled", 0.0);
    }
    else if (GeneratorId == "Architectural.RaisedDeck")
    {
        Instance.AssignReading("Width", 3.20);
        Instance.AssignReading("Depth", 2.40);
        Instance.AssignReading("SkirtEnabled", 0.0);
        Instance.AssignReading("LegPitch", 1.10);
    }
    else if (GeneratorId == "Architectural.TrafficBarrier")
    {
        Instance.AssignReading("Variant", 1.0); // Steel crowd barrier
        Instance.AssignReading("BaseWidth", 1.10);
    }
    else if (GeneratorId == "Architectural.TrafficCone")
    {
        Instance.AssignReading("Height", 0.50);
        Instance.AssignReading("BandCount", 1.0);
    }
    else if (GeneratorId == "Workshop.ToolChest")
    {
        Instance.AssignReading("DoubleBank", 0.0);
        Instance.AssignReading("DrawerRows", 4.0);
        Instance.AssignReading("TopHutchEnabled", 1.0);
        Instance.AssignReading("HutchRows", 2.0);
        Instance.AssignReading("CastersEnabled", 0.0);
    }
    else if (GeneratorId == "Workshop.Workbench")
    {
        Instance.AssignReading("Width", 1.60);
        Instance.AssignReading("PegboardEnabled", 0.0);
        Instance.AssignReading("ViseEnabled", 0.0);
        Instance.AssignReading("LowerShelfEnabled", 0.0);
    }
    else if (GeneratorId == "Workshop.TireRack")
    {
        Instance.AssignReading("Tiers", 1.0);
        Instance.AssignReading("TyresPerTier", 4.0);
        Instance.AssignReading("Width", 2.00);
    }
    else if (GeneratorId == "Workshop.FlightCase")
    {
        Instance.AssignReading("Width", 0.52);
        Instance.AssignReading("WheelsEnabled", 1.0);
        Instance.AssignReading("RibCount", 3.0);
    }
    else if (GeneratorId == "Workshop.WindFan")
    {
        Instance.AssignReading("BladeCount", 3.0);
        Instance.AssignReading("TiltDegrees", 15.0);
        Instance.AssignReading("RollCageEnabled", 0.0);
    }
    else if (GeneratorId == "Workshop.CeilingTruss")
    {
        Instance.AssignReading("Length", 2.00);
        Instance.AssignReading("BayCount", 4.0);
        Instance.AssignReading("DiagonalsEnabled", 0.0);
    }
    else if (GeneratorId == "Workshop.AirCompressor")
    {
        Instance.AssignReading("MotorEnabled", 0.0);
        Instance.AssignReading("BottleCount", 1.0);
    }
    else if (GeneratorId == "Workshop.CarLift")
    {
        Instance.AssignReading("LiftHeight", 0.85);
        Instance.AssignReading("PostHeight", 2.40);
        Instance.AssignReading("ApproachRampsEnabled", 0.0);
        Instance.AssignReading("RollingJackEnabled", 0.0);
    }    else if (GeneratorId == "Cones.UkOnePiece750")
    {
        Instance.AssignReading("Height", 0.460); // Melba 46
        Instance.AssignReading("BaseWidth", 0.290);
        Instance.AssignReading("BaseBlackout", 0.0);
        Instance.AssignReading("SleeveLayout", 3.0);
        Instance.AssignReading("HandleEnabled", 0.0);
    }
    else if (GeneratorId == "Cones.UkTwoPieceStarlite")
    {
        Instance.AssignReading("SizeClass", 1.0);
        Instance.AssignReading("Height", 1.000);
        Instance.AssignReading("BaseThickness", 0.080);
        Instance.AssignReading("StackingLugCount", 0.0);
        Instance.AssignReading("HandleEnabled", 0.0);
    }
    else if (GeneratorId == "Cones.MutcdStandard28")
    {
        Instance.AssignReading("ModelVariant", 2.0); // 28PVCS-R recessed collars
        Instance.AssignReading("RecessDepth", 0.0018);
    }
    else if (GeneratorId == "Cones.HeavyDuty36")
    {
        Instance.AssignReading("Height", 1.050);
        Instance.AssignReading("StripeLayout", 1.0);
        Instance.AssignReading("AltStripeCount", 4.0);
        Instance.AssignReading("LampMountEnabled", 1.0);
        Instance.AssignReading("BeaconEnabled", 1.0);
    }
    else if (GeneratorId == "Cones.GrabberTHandle")
    {
        Instance.AssignReading("StemSize", 0.0);
        Instance.AssignReading("Height", 0.7112);
        Instance.AssignReading("BaseThickness", 0.048);
        Instance.AssignReading("KeyholeSlots", 0.0);
        Instance.AssignReading("RecessedCollars", 0.0);
    }
    else if (GeneratorId == "Cones.CollapsibleLed28")
    {
        Instance.AssignReading("Extension", 0.45); // half-deployed telescoping state
        Instance.AssignReading("SpringCoils", 7.0);
    }
    else if (GeneratorId == "Cones.SlottedHurdle50")
    {
        Instance.AssignReading("SlotRows", 3.0);
        Instance.AssignReading("CrossbarRow", 3.0);
        Instance.AssignReading("CrossbarLength", 0.65);
    }
    else if (GeneratorId == "Cones.SaucerDisc")
    {
        Instance.AssignReading("Diameter", 0.150);
        Instance.AssignReading("Height", 0.042);
        Instance.AssignReading("CutTopNotches", 0.0);
        Instance.AssignReading("CentrePoleHole", 1.0);
    }
    else if (GeneratorId == "Cones.DomeMarker")
    {
        Instance.AssignReading("Diameter", 0.200);
        Instance.AssignReading("Height", 0.100);
        Instance.AssignReading("PoleHoleCount", 6.0);
        Instance.AssignReading("GripNubCount", 6.0);
    }
    else if (GeneratorId == "Cones.ParkingSport18")
    {
        Instance.AssignReading("Height", 0.3048); // 12PVCS
        Instance.AssignReading("BaseWidth", 0.20955);
        Instance.AssignReading("BaseShape", 1.0); // Octagon
        Instance.AssignReading("WeightedBaseSleeve", 1.0);
        Instance.AssignReading("CollarStyle", 0.0);
    }
    else if (GeneratorId == "Factory.BridgeCrane")
    {
        Instance.AssignReading("Span", 16.0);
        Instance.AssignReading("RunwayHeight", 9.0);
        Instance.AssignReading("RunwayLength", 12.0);
        Instance.AssignReading("GirderDepth", 1.45);
        Instance.AssignReading("BridgePosition", 0.45);
        Instance.AssignReading("TrolleyPosition", -0.40);
        Instance.AssignReading("HookDrop", 5.0);
        Instance.AssignReading("ServiceWalkwayEnabled", 0.0);
        Instance.AssignReading("OperatorCabEnabled", 1.0);
    }
    else if (GeneratorId == "Factory.JibCrane")
    {
        Instance.AssignReading("HeightUnderBoom", 3.40);
        Instance.AssignReading("BoomSpan", 3.60);
        Instance.AssignReading("MastDiameter", 0.324);
        Instance.AssignReading("BoomYawDeg", -40.0);
        Instance.AssignReading("HoistPosition", 0.60);
        Instance.AssignReading("ChainDrop", 1.20);
        Instance.AssignReading("BraceStyle", 1.0); // Underbrace strut
        Instance.AssignReading("FestoonEnabled", 0.0);
    }
    else if (GeneratorId == "Factory.GantryCrane")
    {
        Instance.AssignReading("ClearSpan", 12.0);
        Instance.AssignReading("ClearHeight", 7.5);
        Instance.AssignReading("GirderOverhang", 2.0);
        Instance.AssignReading("BogieWheelbase", 4.2);
        Instance.AssignReading("TrolleyPosition", 0.35);
        Instance.AssignReading("HookDrop", 4.0);
        Instance.AssignReading("AccessLadderEnabled", 0.0);
        Instance.AssignReading("PortalBracingEnabled", 0.0);
        Instance.AssignReading("FloorRailsEnabled", 0.0);
    }
    else if (GeneratorId == "Factory.IndustrialStair")
    {
        Instance.AssignReading("TotalRise", 3.60);
        Instance.AssignReading("InclineDeg", 45.0);
        Instance.AssignReading("ClearWidth", 0.80);
        Instance.AssignReading("RailSides", 1.0); // Right only
        Instance.AssignReading("ToeBoardsEnabled", 0.0);
        Instance.AssignReading("LandingDepth", 1.50);
        Instance.AssignReading("LandingSupportPosts", 0.0);
    }
    else if (GeneratorId == "Factory.CrossoverPlatform")
    {
        Instance.AssignReading("ClearanceHeight", 2.80);
        Instance.AssignReading("BridgeSpan", 4.50);
        Instance.AssignReading("DeckWidth", 1.00);
        Instance.AssignReading("InclineDeg", 38.0);
        Instance.AssignReading("ToeBoardsEnabled", 0.0);
        Instance.AssignReading("ColumnBracingEnabled", 0.0);
    }
    else if (GeneratorId == "Factory.CagedLadder")
    {
        Instance.AssignReading("ClimbHeight", 8.40);
        Instance.AssignReading("RungPitch", 0.30);
        Instance.AssignReading("ClearWidth", 0.45);
        Instance.AssignReading("CageDiameter", 0.80);
        Instance.AssignReading("HoopSpacing", 1.20);
        Instance.AssignReading("RestPlatformEnabled", 1.0);
        Instance.AssignReading("RestPlatformHeight", 4.20);
        Instance.AssignReading("SelfClosingGateEnabled", 1.0);
    }
    else if (GeneratorId == "Factory.BeltConveyor")
    {
        Instance.AssignReading("Length", 12.0);
        Instance.AssignReading("BeltWidth", 1.00);
        Instance.AssignReading("BeltHeight", 2.00);
        Instance.AssignReading("InclineDeg", 12.0);
        Instance.AssignReading("SupportBays", 4.0);
        Instance.AssignReading("TroughAngleDeg", 3.0); // 45 deg trough
        Instance.AssignReading("DriveGuardEnabled", 0.0);
        Instance.AssignReading("WeatherHoodEnabled", 1.0);
    }
    else if (GeneratorId == "Factory.StorageSilo")
    {
        Instance.AssignReading("Diameter", 3.60);
        Instance.AssignReading("CylinderHeight", 7.50);
        Instance.AssignReading("HopperAngleDeg", 55.0);
        Instance.AssignReading("GroundClearance", 1.80);
        Instance.AssignReading("SupportLegs", 6.0);
        Instance.AssignReading("RoofGuardrailEnabled", 0.0);
        Instance.AssignReading("LadderCageEnabled", 0.0);
    }
    else if (GeneratorId == "Factory.SwitchgearLineup")
    {
        Instance.AssignReading("BayCount", 5.0);
        Instance.AssignReading("BayWidth", 0.80);
        Instance.AssignReading("Height", 2.30);
        Instance.AssignReading("Depth", 0.80);
        Instance.AssignReading("PlinthEnabled", 0.0);
        Instance.AssignReading("IncomerHmiEnabled", 0.0);
        Instance.AssignReading("StatusLampsLit", 0.0);
        Instance.AssignReading("TopCableTrunkingEnabled", 1.0);
    }
    else if (GeneratorId == "Factory.PalletRack")
    {
        Instance.AssignReading("BayWidth", 3.00);
        Instance.AssignReading("RackDepth", 1.20);
        Instance.AssignReading("LevelPitch", 1.50);
        Instance.AssignReading("LoadStyle", 1.0); // 200 L steel drums
        Instance.AssignReading("FrameGuardsEnabled", 0.0);
    }


}

[[nodiscard]] std::string StemFromGeneratorId(std::string_view GeneratorId)
{
    const size_t Dot = GeneratorId.rfind('.');
    return std::string(Dot == std::string_view::npos ? GeneratorId : GeneratorId.substr(Dot + 1u));
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                      ENTRY POINT
//------------------------------------------------------------------------------------------------------------------------

int main(int Argc, char** Argv)
{
    const bool CpuOnly = Argc > 1 && std::string(Argv[1]) == "--cpu-only";
    const std::filesystem::path RepoRoot   = FRONTIER_REPO_ROOT_DIR;
    const std::filesystem::path ShaderDir  = FRONTIER_COMPILED_SHADER_DIR;
    const std::filesystem::path PresetRoot = RepoRoot / ModularLibrarySubdir;
    const std::filesystem::path ImageDir   = RepoRoot / "Exhibits/Images/SolidArcModularComponents";

    std::filesystem::create_directories(PresetRoot / "Architecture");
    std::filesystem::create_directories(PresetRoot / "Workshop");
    std::filesystem::create_directories(PresetRoot / "Cones");
    std::filesystem::create_directories(PresetRoot / "Factory");
    std::filesystem::create_directories(ImageDir);

    // ── 1. Registry & Stair conditional visibility matrix ─────────────────────────────────────────────────────────
    const auto& Registry = QueryModularComponentDescriptors();
    if (!VerifyCondition(Registry.size() == 47u, "Registry holds 7 architecture + 8 workshop + 10 factory + 10 cones + 12 production descriptors")) return 1;

    const ModularComponentDescriptor* StairDesc = FindModularComponentDescriptor("Architectural.Stair");
    if (!VerifyCondition(StairDesc != nullptr && StairDesc->ColourChannels.size() == 4u, "Stair descriptor exposes 4 colour channels")) return 1;

    SolidArcModularInstance StairInstance = ConstructDefaultModularInstance("Architectural.Stair");
    auto VisibleByKey = [&](std::string_view Key) noexcept -> bool
    {
        for (const ModularControlDescriptor& Control : StairDesc->Controls)
            if (Control.Key == Key) return QueryModularControlVisible(*StairDesc, Control, StairInstance);
        return false;
    };

    if (!VerifyCondition(VisibleByKey("RailingHeight") && VisibleByKey("MidRailHeight"), "Railing=true reveals railing controls")) return 1;
    if (!VerifyCondition(!VisibleByKey("LandingRailingEnabled"), "LandingRailingEnabled hidden while LandingEnabled=false (dual gate)")) return 1;
    if (!VerifyCondition(!VisibleByKey("BalustersPerStep"), "BalustersPerStep hidden while BalustersEnabled=false")) return 1;
    if (!VerifyCondition(VisibleByKey("RiserHeight") && !VisibleByKey("TotalRise"), "HeightMode=0 shows RiserHeight, hides TotalRise")) return 1;

    StairInstance.AssignReading("RailingEnabled", 0.0);
    if (!VerifyCondition(!VisibleByKey("RailingHeight") && !VisibleByKey("MidRailEnabled") && !VisibleByKey("BalustersEnabled"),
                         "Railing=false hides every nested railing control")) return 1;

    StairInstance.AssignReading("RailingEnabled", 1.0);
    StairInstance.AssignReading("LandingEnabled", 1.0);
    if (!VerifyCondition(VisibleByKey("LandingRailingEnabled"), "Dual gate opens when RailingEnabled && LandingEnabled")) return 1;

    StairInstance.AssignReading("MidRailEnabled", 0.0);
    if (!VerifyCondition(!VisibleByKey("MidRailHeight"), "Chained gate: MidRailEnabled=false hides MidRailHeight")) return 1;

    StairInstance.AssignReading("BalustersEnabled", 1.0);
    if (!VerifyCondition(VisibleByKey("BalustersPerStep"), "BalustersEnabled=true reveals BalustersPerStep")) return 1;
    std::printf("[SolidArcModular] Stair conditional visibility matrix passed.\n");
    std::fflush(stdout);

    {
        const ModularComponentDescriptor* HeavyDesc = FindModularComponentDescriptor("Cones.HeavyDuty36");
        if (!VerifyCondition(HeavyDesc != nullptr, "Cones.HeavyDuty36 descriptor registered")) return 1;
        SolidArcModularInstance Heavy = ConstructDefaultModularInstance("Cones.HeavyDuty36");
        auto HeavyVisible = [&](std::string_view Key) noexcept -> bool
        {
            for (const ModularControlDescriptor& Control : HeavyDesc->Controls)
                if (Control.Key == Key) return QueryModularControlVisible(*HeavyDesc, Control, Heavy);
            return false;
        };
        if (!VerifyCondition(!HeavyVisible("BeaconEnabled") && !HeavyVisible("BeaconLit") && !HeavyVisible("BeaconHeight"),
                             "HeavyDuty36: LampMountEnabled=false hides all warning-lamp controls")) return 1;
        Heavy.AssignReading("LampMountEnabled", 1.0);
        if (!VerifyCondition(HeavyVisible("BeaconEnabled") && HeavyVisible("BeaconLit") && HeavyVisible("BeaconHeight"),
                             "HeavyDuty36: LampMountEnabled=true + BeaconEnabled=true reveals beacon controls")) return 1;
        Heavy.AssignReading("BeaconEnabled", 0.0);
        if (!VerifyCondition(HeavyVisible("BeaconEnabled") && !HeavyVisible("BeaconLit") && !HeavyVisible("BeaconHeight"),
                             "HeavyDuty36: BeaconEnabled=false stays visible (re-enableable) while hiding BeaconLit/BeaconHeight")) return 1;
        std::printf("[SolidArcModular] Cones dual-gate visibility matrix passed.\n");
        std::fflush(stdout);
    }

    {
        const ModularComponentDescriptor* LadderDesc = FindModularComponentDescriptor("Factory.CagedLadder");
        const ModularComponentDescriptor* SiloDesc   = FindModularComponentDescriptor("Factory.StorageSilo");
        const ModularComponentDescriptor* JibDesc    = FindModularComponentDescriptor("Factory.JibCrane");
        if (!VerifyCondition(LadderDesc && SiloDesc && JibDesc, "Factory descriptors registered")) return 1;
        SolidArcModularInstance Ladder = ConstructDefaultModularInstance("Factory.CagedLadder");
        auto LadderVisible = [&](std::string_view Key) noexcept -> bool
        {
            for (const ModularControlDescriptor& C : LadderDesc->Controls)
                if (C.Key == Key) return QueryModularControlVisible(*LadderDesc, C, Ladder);
            return false;
        };
        if (!VerifyCondition(LadderVisible("CageDiameter") && LadderVisible("HoopSpacing") && !LadderVisible("RestPlatformHeight"),
                             "CagedLadder default: cage controls visible, rest platform controls hidden")) return 1;
        Ladder.AssignReading("CageEnabled", 0.0);
        Ladder.AssignReading("RestPlatformEnabled", 1.0);
        if (!VerifyCondition(!LadderVisible("CageDiameter") && !LadderVisible("HoopSpacing") &&
                             LadderVisible("RestPlatformHeight") && LadderVisible("SelfClosingGateEnabled"),
                             "CagedLadder gates: CageEnabled=false hides cage dims; RestPlatformEnabled=true reveals rest controls")) return 1;

        SolidArcModularInstance Silo = ConstructDefaultModularInstance("Factory.StorageSilo");
        for (const ModularControlDescriptor& C : SiloDesc->Controls)
            if (C.Key == "LadderCageEnabled" && !VerifyCondition(QueryModularControlVisible(*SiloDesc, C, Silo), "Silo ladder cage visible by default")) return 1;
        Silo.AssignReading("LadderEnabled", 0.0);
        for (const ModularControlDescriptor& C : SiloDesc->Controls)
            if (C.Key == "LadderCageEnabled" && !VerifyCondition(!QueryModularControlVisible(*SiloDesc, C, Silo), "Silo LadderEnabled=false hides LadderCageEnabled")) return 1;

        SolidArcModularInstance Jib = ConstructDefaultModularInstance("Factory.JibCrane");
        for (int Style = 0; Style < 3; ++Style)
        {
            Jib.AssignReading("BraceStyle", double(Style));
            for (const ModularControlDescriptor& C : JibDesc->Controls)
                if (C.Key == "TieRodRadius" && !VerifyCondition(QueryModularControlVisible(*JibDesc, C, Jib) == (Style == 0),
                                                                "Jib TieRodRadius visible only for tie-rod style")) return 1;
        }
        std::printf("[SolidArcModular] Factory conditional visibility matrix passed.\n");
        std::fflush(stdout);
    }

    // ── 2. Vulkan / SwiftShader device ────────────────────────────────────────────────────────────────────────────
    GeometricRaster::VulkanInterchange Device {};
    SketcherRasterization Raster {};
    SketcherMatcapLibrary Matcaps {};
    if (!CpuOnly)
    {
        std::string VulkanDiag {};
        if (!VerifyCondition(Device.InitializeInterchange(RepoRoot, &VulkanDiag), "Initialize headless Vulkan / SwiftShader"))
        {
            std::fprintf(stderr, "Vulkan init: %s\n", VulkanDiag.c_str());
            return 1;
        }
        std::string RasterRefusal {};
        if (!VerifyCondition(Raster.Create(Device, ShaderDir, RasterRefusal), "Initialize SketcherRasterization"))
        {
            std::fprintf(stderr, "Raster: %s\n", RasterRefusal.c_str());
            return 1;
        }
        Matcaps = AssembleSketcherMatcaps(SketcherAppearance {});
        Raster.UploadMatcaps(Matcaps.Pictures);
    }

    // ── 3. Stair reference end-to-end: factory → re-author → colour edit → .solidarc roundtrip ───────────────────
    {
        std::string Diag;
        SolidArcModularInstance FactoryStair = ConstructDefaultModularInstance("Architectural.Stair");
        FactoryStair.AssignReading("RailingEnabled", 0.0);
        SketcherDocument FactoryDoc = ConstructModularComponentDocument(FactoryStair, nullptr, Diag);
        if (!VerifyCondition(Diag.empty() && FactoryDoc.Summary.SoundCondition, Diag.c_str())) return 1;
        const size_t FactoryBodies = FactoryDoc.Summary.Bodies.size();

        uint32_t Hits = 0u;
        if (!CpuOnly)
        {
        SketcherScene FactoryScene = BuildSketcherScene(FactoryDoc);
        std::vector<uint32_t> FactoryHero {};
        if (!VerifyCondition(RenderDocumentViewToBuffer(Device, Raster, FactoryDoc, FactoryScene, Matcaps,
                             -0.95, 0.34, 1.02, 960u, 600u, FactoryHero, Hits) && Hits > 4000u,
                             "Render factory stair hero")) return 1;
        if (!VerifyCondition(WriteSketcherPng((ImageDir / "ModularStair_Factory_Hero.png").string(), 960u, 600u, FactoryHero.data()),
                             "Write ModularStair_Factory_Hero.png")) return 1;

        }

        SolidArcModularInstance RailedStair = ConstructDefaultModularInstance("Architectural.Stair");
        RailedStair.PresetName = "Railed Sawtooth Stair";
        RailedStair.AssignReading("StepCount", 14.0);
        RailedStair.AssignReading("StepGoing", 0.30);
        RailedStair.AssignReading("StairWidth", 1.40);
        RailedStair.AssignReading("TreadThickness", 0.055);
        RailedStair.AssignReading("RailingEnabled", 1.0);
        RailedStair.AssignReading("BalustersEnabled", 1.0);
        RailedStair.AssignReading("BalustersPerStep", 2.0);
        RailedStair.AssignReading("LandingEnabled", 1.0);
        RailedStair.AssignReading("LandingRailingEnabled", 1.0);

        SketcherCommandOutcome Reauthored = ReauthorModularComponent(FactoryDoc, RailedStair, "Stair · 14 steps + railing");
        if (!VerifyCondition(Reauthored.AcceptedCondition, Reauthored.Refusal.c_str())) return 1;
        if (!VerifyCondition(FactoryDoc.Summary.SoundCondition && FactoryDoc.Summary.Bodies.size() > FactoryBodies + 20u,
                             "Re-authored stair adds railing, balusters & landing manifold bodies")) return 1;
        if (!VerifyCondition(!UndoSketcherCommand(FactoryDoc) || FactoryDoc.Modular.QueryCount("StepCount", 0) == 12,
                             "Undo restores previous modular readings")) return 1;
        if (!VerifyCondition(RedoSketcherCommand(FactoryDoc) && FactoryDoc.Modular.QueryCount("StepCount", 0) == 14,
                             "Redo restores 14-step modular readings")) return 1;

        std::vector<uint32_t> BeforeColour {};
        if (!CpuOnly)
        {
            const SketcherScene RailedScene = BuildSketcherScene(FactoryDoc);
            if (!VerifyCondition(RenderDocumentViewToBuffer(Device, Raster, FactoryDoc, RailedScene, Matcaps,
                                 -0.95, 0.34, 0.92, 480u, 320u, BeforeColour, Hits) && Hits > 1500u,
                                 "Render railed stair before colour edit")) return 1;
        }

        for (const SketcherColourChannel& Channel : FactoryDoc.Appearance.ColourChannels)
        {
            SketcherColourChannel Edited = Channel;
            if (Channel.Name == "Treads")
            {
                Edited.LinearRgb[0] = ConvertSrgbToLinear(0.05f);
                Edited.LinearRgb[1] = ConvertSrgbToLinear(0.85f);
                Edited.LinearRgb[2] = ConvertSrgbToLinear(0.95f);
                Edited.Roughness    = 0.25f;
            }
            else if (Channel.Name == "Railing")
            {
                Edited.LinearRgb[0] = ConvertSrgbToLinear(0.92f);
                Edited.LinearRgb[1] = ConvertSrgbToLinear(0.72f);
                Edited.LinearRgb[2] = ConvertSrgbToLinear(0.28f);
                Edited.Metallic     = 0.90f;
                Edited.Roughness    = 0.22f;
            }
            const SketcherCommandOutcome ColourOut = ReconfigureSketcherColourChannel(FactoryDoc, Edited);
            if (!VerifyCondition(ColourOut.AcceptedCondition, ColourOut.Refusal.c_str())) return 1;
        }
        const uint64_t RevisionBeforeColour = FactoryDoc.Revision;
        (void)RevisionBeforeColour;

        double ColourDelta = 0.0;
        if (!CpuOnly)
        {
            const SketcherScene RailedScene = BuildSketcherScene(FactoryDoc);
            std::vector<uint32_t> AfterColour {};
            if (!VerifyCondition(RenderDocumentViewToBuffer(Device, Raster, FactoryDoc, RailedScene, Matcaps,
                                 -0.95, 0.34, 0.92, 480u, 320u, AfterColour, Hits), "Render railed stair after colour edit")) return 1;
            ColourDelta = MeanAbsolutePixelDelta(BeforeColour, AfterColour);
            if (!VerifyCondition(ColourDelta > 2.0, "GPU colour channels visibly change shaded pixels")) return 1;

            std::vector<uint32_t> RailedHero {};
            if (!VerifyCondition(RenderDocumentViewToBuffer(Device, Raster, FactoryDoc, RailedScene, Matcaps,
                                 -0.95, 0.34, 1.02, 960u, 600u, RailedHero, Hits), "Render railed stair hero")) return 1;
            if (!VerifyCondition(WriteSketcherPng((ImageDir / "ModularStair_RailedSawtooth_Hero.png").string(), 960u, 600u, RailedHero.data()),
                                 "Write ModularStair_RailedSawtooth_Hero.png")) return 1;
        }

        const std::filesystem::path StairPreset = PresetRoot / "Architecture" / "RailedSawtoothStair.solidarc";
        if (!VerifyCondition(SaveModularComponentPreset(FactoryDoc, StairPreset, Diag), Diag.c_str())) return 1;

        const SketcherDocumentFile Loaded = LoadSketcherDocumentFile(StairPreset.string());
        if (!VerifyCondition(Loaded.Refusal.empty(), Loaded.Refusal.c_str())) return 1;
        if (!VerifyCondition(Loaded.Modular.ActiveCondition && Loaded.Modular.GeneratorId == "Architectural.Stair" &&
                             Loaded.Modular.QueryCount("StepCount", 0) == 14 &&
                             std::abs(Loaded.Modular.QueryReading("StairWidth", 0.0) - 1.40) < 1.0e-9 &&
                             Loaded.Modular.QueryToggle("BalustersEnabled", false),
                             ".solidarc reload preserves stair readings")) return 1;
        if (!VerifyCondition(Loaded.Appearance.ColourChannels.size() == 4u &&
                             Loaded.Appearance.ColourChannels[0].LinearRgb[1] > 0.65f &&
                             !Loaded.Appearance.BodyColourChannels.empty(),
                             ".solidarc reload preserves colour channels & body assignments")) return 1;

        SolidArcRuntimeDocument RuntimeDoc {};
        if (!VerifyCondition(SolidArcContainerDecoder::DecodeFromFile(StairPreset, RuntimeDoc, Diag), Diag.c_str())) return 1;
        if (!VerifyCondition(RuntimeDoc.GeometryPresent && RuntimeDoc.Geometry.SurfaceSlots.size() == FactoryDoc.Summary.Bodies.size(),
                             ".solidarc runtime container carries all body SurfaceSlots")) return 1;

        std::printf("[SolidArcModular] Stair re-author (%zu → %zu bodies), GPU colour delta=%.2f/255, .solidarc roundtrip OK.\n",
                    FactoryBodies, FactoryDoc.Summary.Bodies.size(), ColourDelta);
        std::fflush(stdout);

        // Mono-spine open-riser variant hero
        SolidArcModularInstance MonoStair = ConstructDefaultModularInstance("Architectural.Stair");
        MonoStair.PresetName = "Open Mono-Spine Stair";
        MonoStair.AssignReading("StepCount", 11.0);
        MonoStair.AssignReading("RisersClosed", 0.0);
        MonoStair.AssignReading("StringerStyle", 2.0);
        MonoStair.AssignReading("RailingSides", 2.0); // Right side only
        MonoStair.AssignReading("MidRailEnabled", 0.0);
        MonoStair.AssignReading("BalustersEnabled", 1.0);
        SketcherDocument MonoDoc = ConstructModularComponentDocument(MonoStair, nullptr, Diag);
        if (!VerifyCondition(Diag.empty() && MonoDoc.Summary.SoundCondition, Diag.c_str())) return 1;
        if (!CpuOnly)
        {
            const SketcherScene MonoScene = BuildSketcherScene(MonoDoc);
            std::vector<uint32_t> MonoHero {};
            if (!VerifyCondition(RenderDocumentViewToBuffer(Device, Raster, MonoDoc, MonoScene, Matcaps,
                                 -1.05, 0.30, 1.02, 960u, 600u, MonoHero, Hits), "Render mono-spine stair hero")) return 1;
            if (!VerifyCondition(WriteSketcherPng((ImageDir / "ModularStair_MonoSpineOpen_Hero.png").string(), 960u, 600u, MonoHero.data()),
                                 "Write ModularStair_MonoSpineOpen_Hero.png")) return 1;
        }
        if (!VerifyCondition(SaveModularComponentPreset(MonoDoc, PresetRoot / "Architecture" / "OpenMonoSpineStair.solidarc", Diag),
                             Diag.c_str())) return 1;
    }

    // ── 4. User CAD capture as modular component (.solidarc CustomControls) ──────────────────────────────────────
    SketcherDocument CapturedTileDocument;
    {
        SketcherDocument Hand = CreateSketcherDocument("Adjustable Plinth");
        SketcherConstructRequest BoxReq {};
        BoxReq.Kind           = SketcherConstructCategory::Block;
        BoxReq.Width          = 0.80;
        BoxReq.Depth          = 0.80;
        BoxReq.Height         = 0.30;
        BoxReq.Combination    = FeatureCombination::New;
        if (!VerifyCondition(ConstructSketcherPrimitive(Hand, BoxReq).AcceptedCondition, "Construct hand-built plinth block")) return 1;
        if (!VerifyCondition(SaveStepValueAsVariable(Hand, Hand.Tree.Steps.back().Label, "Extent", "PlinthHeight").AcceptedCondition,
                             "Save plinth Extent as user variable PlinthHeight")) return 1;

        SolidArcModularInstance Captured = CaptureDocumentAsModularComponent(Hand, "Adjustable Plinth");
        if (!VerifyCondition(Captured.CustomControls.size() == 1u, "Captured user variables expose 1 custom control")) return 1;

        Hand.Modular = Captured;
        SketcherColourChannel PlinthChannel {};
        PlinthChannel.Name        = "PlinthPaint";
        PlinthChannel.Caption     = "Plinth Paint";
        PlinthChannel.LinearRgb[0] = ConvertSrgbToLinear(0.25f);
        PlinthChannel.LinearRgb[1] = ConvertSrgbToLinear(0.55f);
        PlinthChannel.LinearRgb[2] = ConvertSrgbToLinear(0.90f);
        if (!VerifyCondition(ReconfigureSketcherColourChannel(Hand, PlinthChannel).AcceptedCondition, "Add captured colour channel")) return 1;
        for (const SketcherBodyFigures& Body : Hand.Summary.Bodies)
            Hand.Appearance.BodyColourChannels[Body.Key] = "PlinthPaint";

        std::string Diag;
        const std::filesystem::path CapturedPath = PresetRoot / "Architecture" / "AdjustablePlinth.solidarc";
        if (!VerifyCondition(SaveModularComponentPreset(Hand, CapturedPath, Diag), Diag.c_str())) return 1;
        const SketcherDocumentFile Reloaded = LoadSketcherDocumentFile(CapturedPath.string());
        if (!VerifyCondition(Reloaded.Refusal.empty() && Reloaded.Modular.CustomControls.size() == 1u &&
                             Reloaded.Modular.GeneratorId == "Custom.TreeVariables",
                             "Captured CustomControls survive .solidarc roundtrip")) return 1;

        Captured.AssignReading("PlinthHeight", 0.60);
        const double VolumeBefore = Hand.Summary.Volume;
        if (!VerifyCondition(ReauthorModularComponent(Hand, Captured, "Plinth height 0.60").AcceptedCondition,
                             "Re-author captured component from modular reading")) return 1;
        if (!VerifyCondition(Hand.Summary.Volume > VolumeBefore * 1.5, "Captured PlinthHeight reading doubles solid volume")) return 1;
        CapturedTileDocument = CloneSketcherDocument(Hand);
        std::printf("[SolidArcModular] User CAD capture → CustomControls .solidarc roundtrip + re-author OK.\n");
        std::fflush(stdout);
    }

    // ── 4b. Modifier-stack "Mark as variable" + Dimension "Mark as variable" → drive modular control → .solidarc ──
    {
        std::string Diag;
        SolidArcModularInstance ConeInst = ConstructDefaultModularInstance("Cones.MutcdStandard28");
        SketcherDocument ConeDoc = ConstructModularComponentDocument(ConeInst, nullptr, Diag);
        if (!VerifyCondition(Diag.empty() && ConeDoc.Summary.SoundCondition, Diag.c_str())) return 1;
        const double FactoryVolume = ConeDoc.Summary.Volume;

        // (a) Modifier stack: non-destructive LinearArray on the cone shell, then mark Count + Dist as variables
        const std::string ShellBody = ConeDoc.Summary.Bodies[1].Key; // [0]=base, [1]=shell
        FeatureModifier ArrayMod {};
        ArrayMod.Label            = "LinearArray#1";
        ArrayMod.Kind             = ModifierCategory::LinearArray;
        ArrayMod.Target           = ShellBody;
        ArrayMod.Direction        = { 1.0, 0.0, 0.0 };
        ArrayMod.Count.Literal    = 3.0;
        ArrayMod.Distance.Literal = 0.55;
        if (!VerifyCondition(AddSketcherModifier(ConeDoc, ArrayMod).AcceptedCondition, "Add LinearArray modifier to cone shell")) return 1;
        if (!VerifyCondition(SaveModifierValueAsVariable(ConeDoc, "LinearArray#1", "Count", "ConeRowCount").AcceptedCondition,
                             "Modifier stack: mark Count as variable ConeRowCount")) return 1;
        if (!VerifyCondition(SaveModifierValueAsVariable(ConeDoc, "LinearArray#1", "Dist", "ConeSpacing").AcceptedCondition,
                             "Modifier stack: mark Dist as variable ConeSpacing")) return 1;
        if (!VerifyCondition(ConeDoc.Tree.Modifiers[0].Count.Parameter == "ConeRowCount" &&
                             ConeDoc.Tree.Modifiers[0].Distance.Parameter == "ConeSpacing",
                             "Modifier FeatureScalars reference user parameters")) return 1;
        auto ArrayInstances = [](const SketcherDocument& Doc) noexcept -> int
        {
            return Doc.Regeneration.Modifiers.empty() ? 0 : Doc.Regeneration.Modifiers[0].Instances;
        };
        auto SceneSpanX = [](const SketcherDocument& Doc)
        {
            const SketcherScene S = BuildSketcherScene(Doc);
            return S.BoundsHigh[0] - S.BoundsLow[0];
        };
        const double ArrayVolume = ConeDoc.Summary.Volume;
        if (!VerifyCondition(ArrayInstances(ConeDoc) == 3 && ArrayVolume > FactoryVolume * 1.20 && SceneSpanX(ConeDoc) > 1.20,
                             "LinearArray count=3 compounds 3 shells (>1.20 m X span & larger volume)")) return 1;

        // (b) Dimension tool: measure base W/D/H from selection, mark H as variable & bind to Height control
        ConeDoc.Selection = {};
        ConeDoc.Selection.Bodies = { ConeDoc.Summary.Bodies[0].Key };
        if (!VerifyCondition(AddSketcherDimensionFromSelection(ConeDoc, std::nullopt, 0.12).AcceptedCondition,
                             "Add W/D/H dimensions from base body selection")) return 1;
        std::string HeightDimId;
        for (const SketcherDimension& Dim : ConeDoc.Dimensions)
            if (Dim.AxisFilter == 2) HeightDimId = Dim.Id;
        if (!VerifyCondition(!HeightDimId.empty(), "Body selection produced Z-axis height dimension")) return 1;
        if (!VerifyCondition(MarkSketcherDimensionAsVariable(ConeDoc, HeightDimId, "BaseHeight").AcceptedCondition,
                             "Dimension: mark Z dimension as variable BaseHeight")) return 1;
        if (!VerifyCondition(FormatSketcherDimension(ConeDoc.Dimensions.back()).starts_with("fx "),
                             "Bound dimension formats with fx prefix")) return 1;
        if (!VerifyCondition(BindSketcherDimensionControl(ConeDoc, HeightDimId, "Height").AcceptedCondition,
                             "Dimension: bind Z dimension to modular Height control")) return 1;

        // (c) Drive dimension → re-authors cone taller AND keeps user modifier stack + user variables alive
        if (!VerifyCondition(DriveSketcherDimensionValue(ConeDoc, HeightDimId, 0.90, true).AcceptedCondition,
                             "Drive dimension value 0.90 m rebuilds modular cone")) return 1;
        if (!VerifyCondition(std::abs(ConeDoc.Modular.QueryReading("Height", 0.0) - 0.90) < 1.0e-9,
                             "Driving dimension updated modular Height reading")) return 1;
        if (!VerifyCondition(ConeDoc.Tree.Modifiers.size() == 1u &&
                             ConeDoc.Tree.Modifiers[0].Count.Parameter == "ConeRowCount",
                             "User LinearArray modifier + variable binding survive modular re-author")) return 1;
        if (!VerifyCondition(ConeDoc.Summary.SoundCondition && ArrayInstances(ConeDoc) == 3 &&
                             SceneSpanX(ConeDoc) > 1.20 && ConeDoc.Summary.Volume > ArrayVolume * 1.08,
                             "Driven taller cone array regenerates sound bodies, 3 array instances & larger volume")) return 1;
        bool FoundBaseHeightVar = false;
        for (const FeatureParameter& Param : ConeDoc.Tree.Parameters)
            if (Param.Name == "BaseHeight" && std::abs(Param.Value - 0.90) < 1.0e-9) FoundBaseHeightVar = true;
        if (!VerifyCondition(FoundBaseHeightVar, "Bound FeatureParameter seeded to 0.90 before regeneration")) return 1;

        // Assigning the bound FeatureParameter from History → Variables also drives the modular control
        if (!VerifyCondition(AssignSketcherParameter(ConeDoc, "BaseHeight", 0.80).AcceptedCondition &&
                             std::abs(ConeDoc.Modular.QueryReading("Height", 0.0) - 0.80) < 1.0e-9,
                             "AssignSketcherParameter redirects through bound driving dimension")) return 1;

        // Modifier variable still drives array instances after modular re-author
        if (!VerifyCondition(AssignSketcherParameter(ConeDoc, "ConeRowCount", 4.0).AcceptedCondition &&
                             ArrayInstances(ConeDoc) == 4,
                             "ConeRowCount variable drives modifier array to 4 instances")) return 1;

        // (d) .solidarc round-trip preserves dimensions' VariableName / DrivingControl, user params & modifier bindings
        const std::filesystem::path DrivenPath = PresetRoot / "Cones" / "DrivenArray28PVCS.solidarc";
        if (!VerifyCondition(SaveModularComponentPreset(ConeDoc, DrivenPath, Diag), Diag.c_str())) return 1;
        const SketcherDocumentFile Reloaded = LoadSketcherDocumentFile(DrivenPath.string());
        if (!VerifyCondition(Reloaded.Refusal.empty(), Reloaded.Refusal.c_str())) return 1;
        bool DimBindingSurvived = false;
        for (const SketcherDimension& Dim : Reloaded.Dimensions)
            if (Dim.Id == HeightDimId && Dim.VariableName == "BaseHeight" && Dim.DrivingControl == "Height") DimBindingSurvived = true;
        if (!VerifyCondition(DimBindingSurvived, ".solidarc round-trip preserves dimension VariableName + DrivingControl")) return 1;
        if (!VerifyCondition(!Reloaded.Tree.Modifiers.empty() && Reloaded.Tree.Modifiers[0].Count.Parameter == "ConeRowCount",
                             ".solidarc round-trip preserves modifier variable binding")) return 1;

        SketcherDocument LiveDoc = ConstructModularComponentDocument(Reloaded.Modular, &Reloaded.Appearance, Diag);
        LiveDoc.Tree       = Reloaded.Tree;
        LiveDoc.Dimensions = Reloaded.Dimensions;
        RegenerateSketcherDocument(LiveDoc);
        if (!VerifyCondition(DriveSketcherDimensionValue(LiveDoc, HeightDimId, 0.85, true).AcceptedCondition &&
                             std::abs(LiveDoc.Modular.QueryReading("Height", 0.0) - 0.85) < 1.0e-9 &&
                             LiveDoc.Tree.Modifiers.size() == 1u,
                             "Reloaded .solidarc dimension still drives modular Height with modifier stack intact")) return 1;

        // Undo restores previous Height reading & parameter
        if (!VerifyCondition(UndoSketcherCommand(LiveDoc) && std::abs(LiveDoc.Modular.QueryReading("Height", 0.0) - 0.80) < 1.0e-9,
                             "Undo restores pre-drive modular reading")) return 1;

        std::printf("[SolidArcModular] Modifier Mark-as-Variable + Dimension Mark/Bind/Drive + .solidarc round-trip OK.\n");
        std::fflush(stdout);
    }

    // ── 5. All 35 B-rep generators (Architecture, Workshop, Factory, Cones): default + alternate readings + presets + contact sheets ──
    constexpr uint32_t TileW  = 480u;
    constexpr uint32_t TileH  = 320u;
    constexpr uint32_t SheetW = TileW * 4u;
    constexpr uint32_t SheetH = TileH * 2u;
    constexpr uint32_t ConeSheetH = TileH * 3u;
    std::vector<uint32_t> ArchSheet(static_cast<std::size_t>(SheetW) * SheetH, 0xFF181A1Eu);
    std::vector<uint32_t> ShopSheet(static_cast<std::size_t>(SheetW) * SheetH, 0xFF181A1Eu);
    std::vector<uint32_t> ConeSheet(static_cast<std::size_t>(SheetW) * ConeSheetH, 0xFF181A1Eu);
    std::vector<uint32_t> FactorySheet(static_cast<std::size_t>(SheetW) * ConeSheetH, 0xFF181A1Eu);
    uint32_t ArchTile = 0u;
    uint32_t ShopTile = 0u;
    uint32_t ConeTile = 0u;
    uint32_t FactoryTile = 0u;
    uint32_t BuiltGenerators = 0u;

    for (const ModularComponentDescriptor& Desc : Registry)
    {
        if (Desc.Category == "Production") continue;
        const bool Arch = Desc.Category == "Architecture";
        const bool Cone = Desc.Category == "Cones";
        const bool Factory = Desc.Category == "Factory";

        for (int Variant = 0; Variant < 2; ++Variant)
        {
            SolidArcModularInstance Instance = ConstructDefaultModularInstance(Desc.GeneratorId);
            if (Variant == 1) ApplyAlternateReadings(Desc.GeneratorId, Instance);
            NormalizeModularReadings(Desc, Instance);

            std::string Diag;
            SketcherDocument Doc = ConstructModularComponentDocument(Instance, nullptr, Diag);
            if (!Diag.empty())
            {
                std::fprintf(stderr, "[%s variant=%d] Build failure: %s\n", Desc.GeneratorId.c_str(), Variant, Diag.c_str());
                return 1;
            }
            if (!VerifyCondition(Doc.Summary.PresentCondition && Doc.Summary.SoundCondition && Doc.Summary.Faces > 0,
                                 "Generator produces sound manifold B-rep")) 
            {
                std::fprintf(stderr, "Unsound generator: %s variant=%d\n", Desc.GeneratorId.c_str(), Variant);
                return 1;
            }

            if (Variant == 0)
            {
                const std::filesystem::path Folder = PresetRoot / (Arch ? "Architecture" : (Factory ? "Factory" : (Cone ? "Cones" : "Workshop")));
                const std::filesystem::path Target = Folder / (StemFromGeneratorId(Desc.GeneratorId) + ".solidarc");
                if (!VerifyCondition(SaveModularComponentPreset(Doc, Target, Diag), Diag.c_str())) return 1;

                const SketcherScene Scene = BuildSketcherScene(Doc);
                std::vector<uint32_t> TilePixels {};
                uint32_t Hits = 0u;
                if (!CpuOnly && !VerifyCondition(RenderDocumentViewToBuffer(Device, Raster, Doc, Scene, Matcaps,
                                     Desc.OrbitYawRadians, Desc.OrbitPitchRadians, Cone ? 1.16 : (Factory ? ((Desc.GeneratorId == "Factory.CagedLadder" || Desc.GeneratorId == "Factory.StorageSilo") ? 0.99 : 0.88) : 1.08), TileW, TileH, TilePixels, Hits) && Hits > 500u,
                                     "Render generator preview tile")) return 1;

                if (!CpuOnly)
                {
                    auto& Sheet = Arch ? ArchSheet : (Factory ? FactorySheet : (Cone ? ConeSheet : ShopSheet));
                    const uint32_t TileIndex = Arch ? ArchTile++ : (Factory ? FactoryTile++ : (Cone ? ConeTile++ : ShopTile++));
                    const uint32_t Col = TileIndex % 4u;
                    const uint32_t Row = TileIndex / 4u;
                    for (uint32_t Y = 0u; Y < TileH; ++Y)
                    {
                        std::memcpy(&Sheet[(static_cast<std::size_t>(Row * TileH + Y) * SheetW) + Col * TileW],
                                    &TilePixels[static_cast<std::size_t>(Y) * TileW],
                                    sizeof(uint32_t) * TileW);
                    }
                }
                std::printf("[SolidArcModular] %-28s | steps=%3zu bodies=%3zu faces=%4d volume=%8.4f m^3\n",
                            Desc.GeneratorId.c_str(), Doc.Tree.Steps.size(), Doc.Summary.Bodies.size(),
                            Doc.Summary.Faces, Doc.Summary.Volume);
                std::fflush(stdout);
                ++BuiltGenerators;
            }
        }
    }

    // Fill 8th architecture tile with the captured user plinth.
    if (!CpuOnly)
    {
        const SketcherScene Scene = BuildSketcherScene(CapturedTileDocument);
        std::vector<uint32_t> TilePixels {};
        uint32_t Hits = 0u;
        if (RenderDocumentViewToBuffer(Device, Raster, CapturedTileDocument, Scene, Matcaps,
                                       -0.95, 0.42, 0.94, TileW, TileH, TilePixels, Hits) && Hits > 500u)
        {
            const uint32_t Col = ArchTile % 4u;
            const uint32_t Row = ArchTile / 4u;
            for (uint32_t Y = 0u; Y < TileH; ++Y)
            {
                std::memcpy(&ArchSheet[(static_cast<std::size_t>(Row * TileH + Y) * SheetW) + Col * TileW],
                            &TilePixels[static_cast<std::size_t>(Y) * TileW],
                            sizeof(uint32_t) * TileW);
            }
            ++ArchTile;
        }
    }

    // Cone tiles 11 & 12: collapsed Pack-A-Cone state + dimension-driven LinearArray 28PVCS preset
    if (!CpuOnly)
    {
        std::vector<SketcherDocument> BonusDocs;
        {
            std::string Diag;
            SolidArcModularInstance Collapsed = ConstructDefaultModularInstance("Cones.CollapsibleLed28");
            Collapsed.PresetName = "Pack-A-Cone 28 Collapsed (55 mm)";
            Collapsed.AssignReading("Deployed", 0.0);
            SketcherDocument CollapsedDoc = ConstructModularComponentDocument(Collapsed, nullptr, Diag);
            if (!VerifyCondition(Diag.empty() && CollapsedDoc.Summary.SoundCondition, Diag.c_str())) return 1;
            BonusDocs.push_back(std::move(CollapsedDoc));
        }
        {
            std::string Diag;
            SolidArcModularInstance Beacon36 = ConstructDefaultModularInstance("Cones.HeavyDuty36");
            Beacon36.PresetName = "36PVCH Alternating + Amber Beacon";
            Beacon36.AssignReading("StripeLayout", 1.0);
            Beacon36.AssignReading("AltStripeCount", 3.0);
            Beacon36.AssignReading("LampMountEnabled", 1.0);
            Beacon36.AssignReading("BeaconEnabled", 1.0);
            Beacon36.AssignReading("BeaconLit", 1.0);
            SketcherDocument BeaconDoc = ConstructModularComponentDocument(Beacon36, nullptr, Diag);
            if (!VerifyCondition(Diag.empty() && BeaconDoc.Summary.SoundCondition, Diag.c_str())) return 1;
            if (!VerifyCondition(SaveModularComponentPreset(BeaconDoc, PresetRoot / "Cones" / "Heavy36Beacon.solidarc", Diag), Diag.c_str())) return 1;
            BonusDocs.push_back(std::move(BeaconDoc));
        }
        for (const SketcherDocument& Bonus : BonusDocs)
        {
            const SketcherScene Scene = BuildSketcherScene(Bonus);
            std::vector<uint32_t> TilePixels {};
            uint32_t Hits = 0u;
            if (!VerifyCondition(RenderDocumentViewToBuffer(Device, Raster, Bonus, Scene, Matcaps,
                                 -0.85, 0.32, 1.16, TileW, TileH, TilePixels, Hits) && Hits > 500u,
                                 "Render bonus cone tile")) return 1;
            const uint32_t Col = ConeTile % 4u;
            const uint32_t Row = ConeTile / 4u;
            for (uint32_t Y = 0u; Y < TileH; ++Y)
            {
                std::memcpy(&ConeSheet[(static_cast<std::size_t>(Row * TileH + Y) * SheetW) + Col * TileW],
                            &TilePixels[static_cast<std::size_t>(Y) * TileW],
                            sizeof(uint32_t) * TileW);
            }
            ++ConeTile;
        }
        if (!VerifyCondition(WriteSketcherPng((ImageDir / "ModularArchitectureSheet.png").string(), SheetW, SheetH, ArchSheet.data()),
                             "Write ModularArchitectureSheet.png")) return 1;
        if (!VerifyCondition(WriteSketcherPng((ImageDir / "ModularWorkshopSheet.png").string(), SheetW, SheetH, ShopSheet.data()),
                             "Write ModularWorkshopSheet.png")) return 1;
        if (!VerifyCondition(WriteSketcherPng((ImageDir / "ModularConesSheet.png").string(), SheetW, ConeSheetH, ConeSheet.data()),
                             "Write ModularConesSheet.png")) return 1;

        // Factory tiles 11 & 12: cantilever jib crane preset + cab-equipped bridge crane preset
        std::vector<SketcherDocument> FactoryBonus;
        {
            std::string Diag;
            SolidArcModularInstance CantJib = ConstructDefaultModularInstance("Factory.JibCrane");
            CantJib.PresetName = "Cantilever Jib 3.5m Haunch";
            CantJib.AssignReading("BraceStyle", 2.0);
            CantJib.AssignReading("BoomSpan", 3.50);
            CantJib.AssignReading("BoomYawDeg", -20.0);
            CantJib.AssignReading("FestoonEnabled", 0.0);
            SketcherDocument CantDoc = ConstructModularComponentDocument(CantJib, nullptr, Diag);
            if (!VerifyCondition(Diag.empty() && CantDoc.Summary.SoundCondition, Diag.c_str())) return 1;
            if (!VerifyCondition(SaveModularComponentPreset(CantDoc, PresetRoot / "Factory" / "CantileverJib35.solidarc", Diag), Diag.c_str())) return 1;
            FactoryBonus.push_back(std::move(CantDoc));
        }
        {
            std::string Diag;
            SolidArcModularInstance CabEot = ConstructDefaultModularInstance("Factory.BridgeCrane");
            CabEot.PresetName = "EOT 20t Cab + Walkway Low Hook";
            CabEot.AssignReading("OperatorCabEnabled", 1.0);
            CabEot.AssignReading("ServiceWalkwayEnabled", 1.0);
            CabEot.AssignReading("TrolleyPosition", -0.25);
            CabEot.AssignReading("HookDrop", 5.2);
            SketcherDocument CabDoc = ConstructModularComponentDocument(CabEot, nullptr, Diag);
            if (!VerifyCondition(Diag.empty() && CabDoc.Summary.SoundCondition, Diag.c_str())) return 1;
            if (!VerifyCondition(SaveModularComponentPreset(CabDoc, PresetRoot / "Factory" / "BridgeCrane20tCab.solidarc", Diag), Diag.c_str())) return 1;
            FactoryBonus.push_back(std::move(CabDoc));
        }
        for (const SketcherDocument& Bonus : FactoryBonus)
        {
            const SketcherScene Scene = BuildSketcherScene(Bonus);
            std::vector<uint32_t> TilePixels {};
            uint32_t Hits = 0u;
            const bool IsBridge = Bonus.Modular.GeneratorId == "Factory.BridgeCrane";
            if (!VerifyCondition(RenderDocumentViewToBuffer(Device, Raster, Bonus, Scene, Matcaps,
                                 IsBridge ? -0.78 : -0.85, IsBridge ? 0.24 : 0.26, 0.88, TileW, TileH, TilePixels, Hits) && Hits > 500u,
                                 "Render bonus factory tile")) return 1;
            const uint32_t Col = FactoryTile % 4u;
            const uint32_t Row = FactoryTile / 4u;
            for (uint32_t Y = 0u; Y < TileH; ++Y)
            {
                std::memcpy(&FactorySheet[(static_cast<std::size_t>(Row * TileH + Y) * SheetW) + Col * TileW],
                            &TilePixels[static_cast<std::size_t>(Y) * TileW],
                            sizeof(uint32_t) * TileW);
            }
            ++FactoryTile;
        }
        if (!VerifyCondition(WriteSketcherPng((ImageDir / "ModularFactorySheet.png").string(), SheetW, ConeSheetH, FactorySheet.data()),
                             "Write ModularFactorySheet.png")) return 1;
    }
    else
    {
        // CPU-only also verifies the two bonus factory presets build & save cleanly
        for (int Style = 0; Style < 2; ++Style)
        {
            std::string Diag;
            SolidArcModularInstance Bonus = ConstructDefaultModularInstance(Style == 0 ? "Factory.JibCrane" : "Factory.BridgeCrane");
            if (Style == 0) { Bonus.PresetName = "Cantilever Jib 3.5m Haunch"; Bonus.AssignReading("BraceStyle", 2.0); Bonus.AssignReading("BoomSpan", 3.50); Bonus.AssignReading("BoomYawDeg", -20.0); }
            else { Bonus.PresetName = "EOT 20t Cab + Walkway Low Hook"; Bonus.AssignReading("OperatorCabEnabled", 1.0); Bonus.AssignReading("HookDrop", 5.2); }
            SketcherDocument BonusDoc = ConstructModularComponentDocument(Bonus, nullptr, Diag);
            if (!VerifyCondition(Diag.empty() && BonusDoc.Summary.SoundCondition, Diag.c_str())) return 1;
            if (!VerifyCondition(SaveModularComponentPreset(BonusDoc, PresetRoot / "Factory" / (Style == 0 ? "CantileverJib35.solidarc" : "BridgeCrane20tCab.solidarc"), Diag), Diag.c_str())) return 1;
        }
    }

    if (!VerifyCondition(BuiltGenerators == 35u, "All 35 non-production generators built x2 variants")) return 1;
    if (!CpuOnly && !VerifyCondition(ArchTile == 8u && ShopTile == 8u && ConeTile == 12u && FactoryTile == 12u, "Arch 8 + Shop 8 + Cones 12 + Factory 12 tiles rendered")) return 1;

    const auto Presets = EnumerateModularComponentPresets(PresetRoot);
    if (!VerifyCondition(Presets.size() >= 41u, "EnumerateModularComponentPresets discovers all saved .solidarc presets")) return 1;
    size_t ModularPresetCount = 0u;
    for (const ModularPresetEntry& Preset : Presets)
        if (!Preset.GeneratorId.empty() && !Preset.Title.empty()) ++ModularPresetCount;
    if (!VerifyCondition(ModularPresetCount == Presets.size(), "Every discovered preset carries GeneratorId + Title")) return 1;

    if (!CpuOnly) { Raster.Destroy(); Device.TeardownInterchange(); }
    std::printf("[SolidArcModularComponentValidation] ALL SUITES PASSED (%u generators x2 variants, %zu presets).\n",
                BuiltGenerators, Presets.size());
    return 0;
}

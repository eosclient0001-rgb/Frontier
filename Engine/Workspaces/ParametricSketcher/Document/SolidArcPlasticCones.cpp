/*============================================================================================================================================
                                                    SOLIDARCPLASTICCONES.CPP
============================================================================================================================================*/
// 🧩 10 native parametric B-rep plastic cone generators built from published dimensioned CAD callouts & standards:
//    • Work Area Protection PVC CAD schedule (28PVCS / 28PVCTL / 28PVCS-R / 36PVCH / 18PVCS / 12PVCS / 6PVCS: A base, B top hole, C top OD, D bottom OD, wall)
//    • MUTCD §6K.03 retroreflective collar layout (28–36 in: 6 in upper 3–4 in below top, 2 in orange gap, 4 in lower; >36 in: alternating 4–6 in)
//    • UK Melba 75 one-piece (750 mm, 385×385 mm, Starlux D2 R1B sleeve, moulded handle, black-painted base)
//    • UK Starlite two-piece (750 / 1000 mm, 432×432 mm weighted recycled-PVC socket base + blow-moulded HDPE top)
//    • TrafFix Grabber-Cone 28 / 42 in (LDPE stem, T/grabber handle + D-cell boss, bottom flange, drop-over rubber base, 42 in keyhole slots)
//    • Pack-A-Cone 28 in collapsible LED cone (700 mm extended / ~55 mm collapsed, 330×330 mm ABS base, spring frame, 4 LEDs)
//    • Superhund / FORZA 500 mm slotted hurdle cone (270×270 mm base, 4 slots/side at 120/220/320/420 mm for Ø25 mm poles)
//    • GSI Cut-Top Saucer Disc (8 in Ø × 2 in H PE with rod notches) & Mega Dome Marker (12 in Ø × 6 in H with pole holes)

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcPlasticCones.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcArchitecturalProps.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcCadAccumulator.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcControlDescriptors.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SketcherMatcap.h"

#include <algorithm>
#include <cmath>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace Frontier::Workspaces::Sketcher
{

namespace
{

using namespace ModularSchema;
using GeometrySpace::Parametric::FeatureCombination;

constexpr double ContactSink = 0.002;
constexpr double CutOverrun  = 0.008;

//------------------------------------------------------------------------------------------------------------------------
//                                              SHARED PROCEDURAL CONE HELPERS
//------------------------------------------------------------------------------------------------------------------------

[[nodiscard]] double Lerp(double A, double B, double T) noexcept
{
    return A + (B - A) * T;
}

// Linear outer radius of a frustum at world height Z (extrapolated slightly beyond [Z0, Z1] is clamped).
[[nodiscard]] double FrustumRadiusAt(double Z, double Z0, double Z1, double R0, double R1) noexcept
{
    const double T = std::clamp((Z - Z0) / std::max(1.0e-5, Z1 - Z0), 0.0, 1.0);
    return Lerp(R0, R1, T);
}

std::string AddSquareBase(
    SolidArcCadAccumulator& Rec,
    const char*             StepTag,
    const std::string&      Caption,
    double                  Width,
    double                  ZBottom,
    double                  Thickness,
    double                  CornerRadius,
    const char*             Channel)
{
    const double Rounded = std::clamp(CornerRadius, 0.0, 0.45 * Width);
    const std::string Key = Rec.ExtrudeCenteredRect(
        ConstructBasisXY({ 0.0, 0.0, ZBottom }),
        0.0, 0.0, Width, Width,
        Rounded, SketchCornerShape::Fillet,
        Thickness,
        FeatureCombination::Separate, {},
        StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

std::string AddOctagonBase(
    SolidArcCadAccumulator& Rec,
    const char*             StepTag,
    const std::string&      Caption,
    double                  Width,
    double                  ZBottom,
    double                  Thickness,
    const char*             Channel)
{
    const double CircumR = 0.5 * Width / std::cos(PiConstant / 8.0);
    const std::string Key = Rec.ExtrudeRegularPolygon(
        ConstructBasisXY({ 0.0, 0.0, ZBottom }),
        0.0, 0.0, CircumR, 8, PiConstant / 8.0,
        0.04 * Width,
        Thickness,
        FeatureCombination::Separate, {},
        StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

struct TrafficShellParams
{
    double      ZBottom       = 0.0;
    double      ZTop          = 0.70;
    double      RBottom       = 0.133;
    double      RTop          = 0.028;
    double      WallBottom    = 0.0033;
    double      WallTop       = 0.0019;
    double      HoleRadius    = 0.0159;   // 0 => closed solid top cap
    double      TopCapThick   = 0.006;
    double      LipFlare      = 0.004;
    double      LipHeight     = 0.010;
    double      GrooveDepth   = 0.0;      // recessed collar groove (28PVCS-R / Grabber)
    std::vector<std::pair<double, double>> GrooveSpans {}; // world-Z [low, high] recessed intervals
};

std::string AddTrafficShell(
    SolidArcCadAccumulator&  Rec,
    const char*              StepTag,
    const std::string&       Caption,
    const TrafficShellParams& Params,
    const char*              Channel)
{
    TrafficShellParams P = Params;
    P.ZTop       = std::max(P.ZTop, P.ZBottom + 0.05);
    const double Span = P.ZTop - P.ZBottom;
    P.RBottom    = std::max(P.RBottom, 0.02);
    P.RTop       = std::clamp(P.RTop, 0.008, P.RBottom);
    P.WallBottom = std::clamp(P.WallBottom, 0.0008, 0.35 * P.RBottom);
    P.WallTop    = std::clamp(P.WallTop,    0.0008, 0.35 * P.RTop);
    P.TopCapThick = std::clamp(P.TopCapThick, 0.0015, 0.20 * Span);
    P.LipHeight  = std::clamp(P.LipHeight, 0.0, 0.10 * Span);
    P.LipFlare   = std::clamp(P.LipFlare, 0.0, 0.40 * P.RTop);
    P.GrooveDepth = std::clamp(P.GrooveDepth, 0.0, 0.18 * P.RTop);
    if (P.HoleRadius > 0.0)
        P.HoleRadius = std::clamp(P.HoleRadius, 0.002, P.RTop - 1.6 * P.WallTop);

    const double CapZ = P.ZTop - P.TopCapThick;
    std::vector<double> ZSamples { P.ZBottom, CapZ };
    if (P.GrooveDepth > 0.0)
    {
        for (const auto& [RawLow, RawHigh] : P.GrooveSpans)
        {
            const double Low  = std::clamp(RawLow,  P.ZBottom + 0.01, CapZ - 0.012);
            const double High = std::clamp(RawHigh, Low + 0.008,      CapZ - 0.004);
            if (High - Low > 0.006)
            {
                const double Step = std::min(0.003, 0.2 * (High - Low));
                ZSamples.push_back(Low);
                ZSamples.push_back(Low + Step);
                ZSamples.push_back(High - Step);
                ZSamples.push_back(High);
            }
        }
    }
    if (P.LipFlare > 0.0 && P.LipHeight > 0.0)
        ZSamples.push_back(std::max(CapZ + 0.0005, P.ZTop - P.LipHeight));
    ZSamples.push_back(P.ZTop);
    std::sort(ZSamples.begin(), ZSamples.end());
    ZSamples.erase(std::unique(ZSamples.begin(), ZSamples.end(), [](double A, double B) { return std::abs(A - B) < 1.0e-6; }),
                   ZSamples.end());

    auto SmoothOuterR = [&](double Z) noexcept
    {
        return FrustumRadiusAt(Z, P.ZBottom, P.ZTop, P.RBottom, P.RTop);
    };
    auto WallAt = [&](double Z) noexcept
    {
        return Lerp(P.WallBottom, P.WallTop, std::clamp((Z - P.ZBottom) / Span, 0.0, 1.0));
    };

    std::vector<Vector2> Meridian;
    Meridian.reserve(2u * ZSamples.size() + 4u);
    for (double Z : ZSamples)
    {
        if (Z >= P.ZTop - 1.0e-6) continue;
        double R = SmoothOuterR(Z);
        if (P.GrooveDepth > 0.0)
            for (const auto& [Low, High] : P.GrooveSpans)
                if (Z > Low + 1.0e-6 && Z < High - 1.0e-6) R -= P.GrooveDepth;
        if (P.LipFlare > 0.0 && P.LipHeight > 0.0 && Z > P.ZTop - P.LipHeight + 1.0e-6)
            R += P.LipFlare;
        Meridian.push_back({ R, Z - P.ZBottom });
    }
    const double RTopOuter = P.RTop + ((P.LipFlare > 0.0 && P.LipHeight > 0.0) ? P.LipFlare : 0.0);
    Meridian.push_back({ RTopOuter, Span });

    if (P.HoleRadius > 0.0)
    {
        Meridian.push_back({ P.HoleRadius, Span });
        Meridian.push_back({ P.HoleRadius, CapZ - P.ZBottom });
    }
    else
    {
        Meridian.push_back({ 0.0, Span });
        Meridian.push_back({ 0.0, CapZ - P.ZBottom });
    }

    for (auto It = ZSamples.rbegin(); It != ZSamples.rend(); ++It)
    {
        const double Z = *It;
        if (Z > CapZ + 1.0e-6 || Z <= P.ZBottom + 1.0e-6) continue;
        double ROuter = SmoothOuterR(Z);
        if (P.GrooveDepth > 0.0)
            for (const auto& [Low, High] : P.GrooveSpans)
                if (Z > Low + 1.0e-6 && Z < High - 1.0e-6) ROuter -= P.GrooveDepth;
        const double RInner = std::max(P.HoleRadius + 0.001, ROuter - WallAt(Z));
        Meridian.push_back({ RInner, Z - P.ZBottom });
    }
    Meridian.push_back({ P.RBottom - P.WallBottom, 0.0 });

    const std::string Key = Rec.RevolveMeridian(
        ConstructCustomBasis({ 0.0, 0.0, P.ZBottom }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
        Meridian,
        TwoPiConstant,
        FeatureCombination::Separate, {},
        StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

std::string AddConeSleeve(
    SolidArcCadAccumulator& Rec,
    const char*             StepTag,
    const std::string&      Caption,
    double                  ZLow,
    double                  ZHigh,
    double                  Z0,
    double                  Z1,
    double                  R0,
    double                  R1,
    double                  ExtraOutset,
    const char*             Channel)
{
    const double Low  = std::max(ZLow, Z0 + 0.004);
    const double High = std::max(ZHigh, Low + 0.006);
    if (High >= Z1 - 0.002) return {};
    const double RA     = FrustumRadiusAt(Low,  Z0, Z1, R0, R1);
    const double RB     = FrustumRadiusAt(High, Z0, Z1, R0, R1);
    // Raised sleeve must clear chordal sag between independently tessellated revolve bodies (R*(1-cos(pi/N))).
    const double Outset = 0.0028 + std::max(0.0, ExtraOutset);
    const double Inset  = 0.0012;
    const std::string Key = Rec.RevolveMeridian(
        ConstructCustomBasis({ 0.0, 0.0, Low }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
        {
            { RA - Inset,  0.0 },
            { RA + Outset, 0.0 },
            { RB + Outset, High - Low },
            { RB - Inset,  High - Low },
        },
        TwoPiConstant,
        FeatureCombination::Separate, {},
        StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

std::string AddTopHandleLoop(
    SolidArcCadAccumulator& Rec,
    const char*             StepTag,
    const std::string&      Caption,
    double                  ZFoot,
    double                  HalfWidth,
    double                  HandleHeight,
    double                  TubeRadius,
    const char*             Channel)
{
    const double Tube   = std::clamp(TubeRadius, 0.003, 0.020);
    const double Bend   = std::max(3.6 * Tube, 0.012);
    const double HalfW  = std::max(HalfWidth, 1.35 * Bend);
    const double Rise   = std::max(HandleHeight, 2.2 * Bend);
    const std::string Key = Rec.SweepBentPipe(
        ConstructCustomBasis({ 0.0, 0.0, ZFoot }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
        {
            { -HalfW, -2.0 * ContactSink },
            { -HalfW, Rise },
            { +HalfW, Rise },
            { +HalfW, -2.0 * ContactSink },
        },
        Bend,
        Tube,
        FeatureCombination::Separate, {},
        StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

void AddWarningBeacon(
    SolidArcCadAccumulator& Rec,
    double                  ZFoot,
    double                  Radius,
    double                  Height,
    bool                    LitCondition)
{
    const double R     = std::clamp(Radius, 0.018, 0.065);
    const double H     = std::clamp(Height, 0.045, 0.22);
    const double BaseH = 0.28 * H;
    const std::string HousingKey = Rec.ExtrudeCircle(
        ConstructBasisXY({ 0.0, 0.0, ZFoot - ContactSink }),
        0.0, 0.0, 1.08 * R, BaseH + ContactSink,
        FeatureCombination::Separate, {},
        "Cone.BeaconHousing");
    Rec.AssignBodyAppearance(HousingKey, "WarningLampHousing", SketcherStudioMatcap, "BaseRubber");

    const std::string LensKey = Rec.RevolveMeridian(
        ConstructCustomBasis({ 0.0, 0.0, ZFoot + BaseH - ContactSink }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
        {
            { 0.0,     0.0 },
            { R,       0.0 },
            { R,       0.52 * H },
            { 0.82 * R, 0.72 * H },
            { 0.40 * R, 0.86 * H },
            { 0.0,     0.90 * H },
        },
        TwoPiConstant,
        FeatureCombination::Separate, {},
        "Cone.BeaconLens");
    Rec.AssignBodyAppearance(LensKey, "AmberFresnelLens", SketcherStudioMatcap, LitCondition ? "LedLens" : "LensGlass");
}

//------------------------------------------------------------------------------------------------------------------------
//                                      1. UK ONE-PIECE 750 (MELBA 75 SPEC)
//------------------------------------------------------------------------------------------------------------------------

void BuildUkOnePiece750(SolidArcCadAccumulator& Rec)
{
    const double Height    = std::max(0.25, Rec.ReadScalar("Height", 0.750));
    const double BaseW     = std::max(0.16, Rec.ReadScalar("BaseWidth", 0.385));
    const double BaseT     = std::clamp(Rec.ReadScalar("BaseThickness", 0.045), 0.012, 0.20 * Height);
    const double CornerR   = Rec.ReadScalar("BaseCornerRadius", 0.030);
    const double BottomD   = std::clamp(Rec.ReadScalar("BottomDiameter", 0.260), 0.08, 0.88 * BaseW);
    const double TopD      = std::clamp(Rec.ReadScalar("TopDiameter", 0.068), 0.020, 0.85 * BottomD);
    const double Wall      = std::clamp(Rec.ReadScalar("WallThickness", 0.0045), 0.0012, 0.025);
    const bool   Blackout  = Rec.ReadToggle("BaseBlackout", true);
    const double BlackH    = std::clamp(Rec.ReadScalar("BlackoutHeight", 0.70), 0.10, 1.00);
    const int    SleeveCfg = Rec.ReadCount("SleeveLayout", 0);
    const double SleeveH   = std::clamp(Rec.ReadScalar("SleeveHeight", 0.235), 0.05, 0.55 * Height);
    const double SleeveTop = std::clamp(Rec.ReadScalar("SleeveTopOffset", 0.095), 0.02, 0.40 * Height);
    const bool   Handle    = Rec.ReadToggle("HandleEnabled", true);
    const double HandleH   = Rec.ReadScalar("HandleHeight", 0.042);

    if (Blackout)
    {
        const double LowerT = BaseT * BlackH;
        AddSquareBase(Rec, "UkOnePiece.BlackBaseCoat", "BlackPaintedBaseCoat", BaseW, 0.0, LowerT, CornerR, "BaseCoat");
        AddSquareBase(Rec, "UkOnePiece.UpperBase", "MouldedPvcBaseFlange", BaseW * 0.995, LowerT - ContactSink,
                      BaseT - LowerT + ContactSink, CornerR, "ConeBody");
    }
    else
    {
        AddSquareBase(Rec, "UkOnePiece.Base", "OnePiecePvcBase", BaseW, 0.0, BaseT, CornerR, "ConeBody");
    }

    TrafficShellParams Shell {};
    Shell.ZBottom     = BaseT - ContactSink;
    Shell.ZTop        = Height;
    Shell.RBottom     = 0.5 * BottomD;
    Shell.RTop        = 0.5 * TopD;
    Shell.WallBottom  = Wall;
    Shell.WallTop     = 0.80 * Wall;
    Shell.HoleRadius  = 0.0;               // Melba one-piece has a closed moulded top with handle
    Shell.TopCapThick = 1.6 * Wall;
    Shell.LipFlare    = 0.003;
    Shell.LipHeight   = 0.008;
    AddTrafficShell(Rec, "UkOnePiece.RotoMouldedShell", "OnePiecePvcShell", Shell, "ConeBody");

    if (SleeveCfg == 0 || SleeveCfg == 2)
    {
        AddConeSleeve(Rec, "UkOnePiece.StarluxSleeve", "StarluxD2UpperSleeve",
                      Height - SleeveTop - SleeveH, Height - SleeveTop,
                      Shell.ZBottom, Height, Shell.RBottom, Shell.RTop, 0.0, "ReflectiveWhite");
    }
    if (SleeveCfg == 1 || SleeveCfg == 2)
    {
        const double LowH = 0.65 * SleeveH;
        const double LowTop = Height - SleeveTop - (SleeveCfg == 2 ? SleeveH + 0.05 : 0.0);
        AddConeSleeve(Rec, "UkOnePiece.LowerSleeve", "LowerReflectiveSleeve",
                      LowTop - LowH, LowTop,
                      Shell.ZBottom, Height, Shell.RBottom, Shell.RTop, 0.0, "ReflectiveWhite");
    }

    if (Handle)
    {
        // Moulded chain/tape lug bridging the closed top cap
        (void)Rec.ExtrudeCircle(
            ConstructBasisXY({ 0.0, 0.0, Height - ContactSink }),
            0.0, 0.0, 0.5 * TopD * 0.92, 0.006 + ContactSink,
            FeatureCombination::Separate, {}, "UkOnePiece.HandleBoss");
        Rec.AssignBodyAppearance(Rec.LatestBodyKey(), "HandleBossPad", SketcherStudioMatcap, "ConeBody");
        AddTopHandleLoop(Rec, "UkOnePiece.ChainHandle", "MouldedTopHandle",
                         Height + 0.005, 0.30 * TopD, HandleH, 0.0065, "ConeBody");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      2. UK TWO-PIECE STARLITE (750 / 1000 MM)
//------------------------------------------------------------------------------------------------------------------------

void BuildUkTwoPieceStarlite(SolidArcCadAccumulator& Rec)
{
    const int    SizeClass = Rec.ReadCount("SizeClass", 0);
    const double NominalH  = SizeClass == 1 ? 1.000 : 0.750;
    const double Height    = std::max(0.35, Rec.ReadScalar("Height", NominalH));
    const double BaseW     = std::max(0.20, Rec.ReadScalar("BaseWidth", 0.432));
    const double BaseT     = std::clamp(Rec.ReadScalar("BaseThickness", SizeClass == 1 ? 0.080 : 0.062), 0.02, 0.20 * Height);
    const double SocketH   = std::clamp(Rec.ReadScalar("SocketDepth", 0.024), 0.008, 0.06);
    const double BottomD   = std::clamp(Rec.ReadScalar("BottomDiameter", 0.280), 0.10, 0.85 * BaseW);
    const double TopD      = std::clamp(Rec.ReadScalar("TopDiameter", 0.070), 0.025, 0.80 * BottomD);
    const double Wall      = std::clamp(Rec.ReadScalar("WallThickness", 0.0040), 0.0012, 0.020);
    const double SleeveH   = std::clamp(Rec.ReadScalar("SleeveHeight", 0.250), 0.05, 0.50 * Height);
    const double SleeveTop = std::clamp(Rec.ReadScalar("SleeveTopOffset", 0.110), 0.02, 0.40 * Height);
    const bool   Handle    = Rec.ReadToggle("HandleEnabled", true);
    const int    LugCount  = std::clamp(Rec.ReadCount("StackingLugCount", 4), 0, 8);

    AddSquareBase(Rec, "Starlite.WeightedBase", "RecycledPvcWeightedBase", BaseW, 0.0, BaseT, 0.028, "BaseRubber");

    // Raised drop-over socket ring moulded into the weighted base
    const double RSocket = 0.5 * BottomD;
    const std::string SocketKey = Rec.RevolveMeridian(
        ConstructCustomBasis({ 0.0, 0.0, BaseT - ContactSink }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
        {
            { RSocket - 0.004, 0.0 },
            { RSocket + 0.012, 0.0 },
            { RSocket + 0.010, SocketH + ContactSink },
            { RSocket - 0.004, SocketH + ContactSink },
        },
        TwoPiConstant,
        FeatureCombination::Separate, {},
        "Starlite.SocketRing");
    Rec.AssignBodyAppearance(SocketKey, "BaseSocketCollar", SketcherStudioMatcap, "BaseRubber");

    for (int L = 0; L < LugCount; ++L)
    {
        const double Ang = (double(L) + 0.5) * (TwoPiConstant / double(LugCount));
        const double Rad = 0.38 * BaseW;
        const std::string LugKey = Rec.ExtrudeCircle(
            ConstructBasisXY({ Rad * std::cos(Ang), Rad * std::sin(Ang), BaseT - ContactSink }),
            0.0, 0.0, 0.022, 0.010 + ContactSink,
            FeatureCombination::Separate, {}, "Starlite.StackingLug");
        Rec.AssignBodyAppearance(LugKey, "BaseStackingLug", SketcherStudioMatcap, "BaseRubber");
    }

    TrafficShellParams Shell {};
    Shell.ZBottom     = BaseT + 0.004;
    Shell.ZTop        = Height;
    Shell.RBottom     = RSocket;
    Shell.RTop        = 0.5 * TopD;
    Shell.WallBottom  = Wall;
    Shell.WallTop     = Wall;
    Shell.HoleRadius  = 0.0;
    Shell.TopCapThick = 1.5 * Wall;
    Shell.LipFlare    = 0.0025;
    Shell.LipHeight   = 0.008;
    AddTrafficShell(Rec, "Starlite.BlowMouldedTop", "HdpeTwoPieceTop", Shell, "ConeBody");

    AddConeSleeve(Rec, "Starlite.StarluxSleeve", "StarluxSleeve",
                  Height - SleeveTop - SleeveH, Height - SleeveTop,
                  Shell.ZBottom, Height, Shell.RBottom, Shell.RTop, 0.0, "ReflectiveWhite");

    if (Handle)
    {
        AddTopHandleLoop(Rec, "Starlite.Handle", "TopCarryHandle",
                         Height - ContactSink, 0.30 * TopD, 0.042, 0.0065, "ConeBody");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      3. MUTCD 28 IN PVC (WORK AREA PROTECTION 28PVCS)
//------------------------------------------------------------------------------------------------------------------------

void BuildMutcdStandard28(SolidArcCadAccumulator& Rec)
{
    // WAP CAD schedule (inches -> metres): 28PVCS A=15.25, B=1.25, C=2.1875, D=10.5, H=28, wall .075/.130
    const int    Model     = Rec.ReadCount("ModelVariant", 0);
    const double Height    = std::max(0.30, Rec.ReadScalar("Height", 0.7112));
    const double BaseW     = std::max(0.18, Rec.ReadScalar("BaseWidth", Model == 1 ? 0.3302 : 0.38735));
    const double BaseT     = std::clamp(Rec.ReadScalar("BaseThickness", Model == 1 ? 0.036 : 0.042), 0.012, 0.15 * Height);
    const double BottomD   = std::clamp(Rec.ReadScalar("BottomDiameter", Model == 1 ? 0.1905 : 0.2667), 0.08, 0.86 * BaseW);
    const double TopD      = std::clamp(Rec.ReadScalar("TopDiameter", Model == 1 ? 0.04445 : 0.05556), 0.02, 0.80 * BottomD);
    const double HoleD     = std::clamp(Rec.ReadScalar("TopHoleDiameter", Model == 1 ? 0.0254 : 0.03175), 0.0, 0.70 * TopD);
    const double WallBot   = std::clamp(Rec.ReadScalar("BottomWall", 0.00330), 0.0010, 0.015);
    const double WallTop   = std::clamp(Rec.ReadScalar("TopWall", 0.00190), 0.0008, 0.010);
    const bool   Collars   = Rec.ReadToggle("ReflectiveCollars", true);
    const double UpperH    = std::clamp(Rec.ReadScalar("UpperCollarHeight", 0.1524), 0.04, 0.40 * Height);
    const double TopGap    = std::clamp(Rec.ReadScalar("TopOrangeGap", 0.0889), 0.02, 0.30 * Height);
    const double MidGap    = std::clamp(Rec.ReadScalar("InterCollarGap", 0.0508), 0.01, 0.25 * Height);
    const double LowerH    = std::clamp(Rec.ReadScalar("LowerCollarHeight", 0.1016), 0.03, 0.30 * Height);
    const double GrooveD   = std::clamp(Rec.ReadScalar("RecessDepth", 0.0012), 0.0003, 0.006);

    AddSquareBase(Rec, "Mutcd28.OctagonalSquareBase", "PvcWeightedBase", BaseW, 0.0, BaseT, 0.045, "ConeBody");

    const double UpperLow  = Height - TopGap - UpperH;
    const double LowerHigh = UpperLow - MidGap;
    const double LowerLow  = LowerHigh - LowerH;

    TrafficShellParams Shell {};
    Shell.ZBottom    = BaseT - ContactSink;
    Shell.ZTop       = Height;
    Shell.RBottom    = 0.5 * BottomD;
    Shell.RTop       = 0.5 * TopD;
    Shell.WallBottom = WallBot;
    Shell.WallTop    = WallTop;
    Shell.HoleRadius = 0.5 * HoleD;
    Shell.TopCapThick = 2.5 * WallTop;
    Shell.LipFlare   = 0.0025;
    Shell.LipHeight  = 0.007;
    if (Model == 2 && Collars)
    {
        Shell.GrooveDepth = GrooveD;
        Shell.GrooveSpans = { { UpperLow, Height - TopGap }, { LowerLow, LowerHigh } };
    }
    AddTrafficShell(Rec, "Mutcd28.FlowMouldedShell", "PvcTrafficConeShell", Shell, "ConeBody");

    if (Collars)
    {
        const double Outset = Model == 2 ? GrooveD : 0.0;
        AddConeSleeve(Rec, "Mutcd28.UpperCollar6in", "Upper6InCollar",
                      UpperLow, Height - TopGap, Shell.ZBottom, Height, Shell.RBottom, Shell.RTop, Outset, "ReflectiveWhite");
        if (Model != 1)
        {
            AddConeSleeve(Rec, "Mutcd28.LowerCollar4in", "Lower4InCollar",
                          LowerLow, LowerHigh, Shell.ZBottom, Height, Shell.RBottom, Shell.RTop, Outset, "ReflectiveWhite");
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      4. MUTCD 36 IN HEAVY-DUTY (36PVCH + LAMP OPTION)
//------------------------------------------------------------------------------------------------------------------------

void BuildHeavyDuty36(SolidArcCadAccumulator& Rec)
{
    // WAP 36PVCH: A=15.5, B=1.25, C=2.5, D=10.5, H=36, wall .075/.130
    const double Height    = std::max(0.50, Rec.ReadScalar("Height", 0.9144));
    const double BaseW     = std::max(0.22, Rec.ReadScalar("BaseWidth", 0.3937));
    const double BaseT     = std::clamp(Rec.ReadScalar("BaseThickness", 0.050), 0.015, 0.15 * Height);
    const double BottomD   = std::clamp(Rec.ReadScalar("BottomDiameter", 0.2667), 0.10, 0.85 * BaseW);
    const double TopD      = std::clamp(Rec.ReadScalar("TopDiameter", 0.0635), 0.025, 0.80 * BottomD);
    const double HoleD     = std::clamp(Rec.ReadScalar("TopHoleDiameter", 0.03175), 0.0, 0.65 * TopD);
    const int    Layout    = Rec.ReadCount("StripeLayout", 0);
    const int    AltCount  = std::clamp(Rec.ReadCount("AltStripeCount", 3), 2, 5);
    const double AltBandH  = std::clamp(Rec.ReadScalar("AltBandHeight", 0.1270), 0.05, 0.25 * Height);
    const bool   LampMount = Rec.ReadToggle("LampMountEnabled", false);
    const bool   Beacon    = Rec.ReadToggle("BeaconEnabled", true);
    const bool   BeaconLit = Rec.ReadToggle("BeaconLit", true);
    const double BeaconH   = Rec.ReadScalar("BeaconHeight", 0.130);

    AddSquareBase(Rec, "Heavy36.WeightedBase", "HeavyPvcBase12Lb", BaseW, 0.0, BaseT, 0.048, "ConeBody");

    TrafficShellParams Shell {};
    Shell.ZBottom     = BaseT - ContactSink;
    Shell.ZTop        = Height;
    Shell.RBottom     = 0.5 * BottomD;
    Shell.RTop        = 0.5 * TopD;
    Shell.WallBottom  = 0.0034;
    Shell.WallTop     = 0.0020;
    Shell.HoleRadius  = LampMount ? 0.0 : 0.5 * HoleD;
    Shell.TopCapThick = 0.006;
    Shell.LipFlare    = 0.003;
    Shell.LipHeight   = 0.008;
    AddTrafficShell(Rec, "Heavy36.Shell", "HeavyDutyPvcShell", Shell, "ConeBody");

    if (Layout == 0)
    {
        AddConeSleeve(Rec, "Heavy36.Upper6in", "Upper6InCollar",
                      Height - 0.0889 - 0.1524, Height - 0.0889,
                      Shell.ZBottom, Height, Shell.RBottom, Shell.RTop, 0.0, "ReflectiveWhite");
        AddConeSleeve(Rec, "Heavy36.Lower4in", "Lower4InCollar",
                      Height - 0.0889 - 0.1524 - 0.0508 - 0.1016, Height - 0.0889 - 0.1524 - 0.0508,
                      Shell.ZBottom, Height, Shell.RBottom, Shell.RTop, 0.0, "ReflectiveWhite");
    }
    else
    {
        // MUTCD >36 in: alternating 4–6 in white/orange horizontal stripes starting below top orange band
        double Cursor = Height - 0.089;
        for (int S = 0; S < AltCount; ++S)
        {
            const double Low = Cursor - AltBandH;
            AddConeSleeve(Rec, "Heavy36.AltStripe", "AlternatingCollar" + std::to_string(S + 1),
                          Low, Cursor, Shell.ZBottom, Height, Shell.RBottom, Shell.RTop, 0.0, "ReflectiveWhite");
            Cursor = Low - 0.065;
        }
    }

    if (LampMount)
    {
        const std::string BoltKey = Rec.ExtrudeCircle(
            ConstructBasisXY({ 0.0, 0.0, Height - ContactSink }),
            0.0, 0.0, 0.012, 0.018 + ContactSink,
            FeatureCombination::Separate, {}, "Heavy36.LampBoltBoss");
        Rec.AssignBodyAppearance(BoltKey, "LampMountingBoss", SketcherStudioMatcap, "BaseRubber");
        if (Beacon) AddWarningBeacon(Rec, Height + 0.017, 0.048, BeaconH, BeaconLit);
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      5. TRAFFIX GRABBER T-HANDLE (28 / 42 IN)
//------------------------------------------------------------------------------------------------------------------------

void BuildGrabberTHandle(SolidArcCadAccumulator& Rec)
{
    const int    SizeClass  = Rec.ReadCount("StemSize", 1);
    const double NominalH   = SizeClass == 0 ? 0.7112 : 1.0668;
    const double Height     = std::max(0.40, Rec.ReadScalar("Height", NominalH));
    const double BaseW      = std::max(0.24, Rec.ReadScalar("BaseWidth", 0.432));
    const double BaseT      = std::clamp(Rec.ReadScalar("BaseThickness", SizeClass == 0 ? 0.048 : 0.068), 0.02, 0.18 * Height);
    const double BottomD    = std::clamp(Rec.ReadScalar("BottomDiameter", 0.238), 0.10, 0.80 * BaseW);
    const double TopD       = std::clamp(Rec.ReadScalar("TopDiameter", 0.092), 0.04, 0.75 * BottomD);
    const double FlangeD    = std::clamp(Rec.ReadScalar("FlangeDiameter", 0.310), BottomD, 0.94 * BaseW);
    const bool   Collars    = Rec.ReadToggle("RecessedCollars", true);
    const bool   Keyholes   = Rec.ReadToggle("KeyholeSlots", SizeClass == 1);
    const double HandleSpan = std::clamp(Rec.ReadScalar("HandleWidth", 0.280), 0.14, 0.45);
    const bool   LightBoss  = Rec.ReadToggle("BarricadeLightBoss", true);

    AddSquareBase(Rec, "Grabber.DropOverRubberBase", "RecycledRubberBase", BaseW, 0.0, BaseT, 0.050, "BaseRubber");

    // Moulded grip ribs on the four rubber base edges (half-sector phase keeps clear of anything on theta=0)
    for (int G = 0; G < 4; ++G)
    {
        const double Ang = double(G) * HalfPiConstant;
        const double Rad = 0.40 * BaseW;
        const OrthonormalBasis Plane = ConstructBasisXY({ Rad * std::cos(Ang), Rad * std::sin(Ang), BaseT - ContactSink });
        const std::string GripKey = Rec.ExtrudeSlot(
            Plane,
            { -0.055 * std::cos(Ang + HalfPiConstant), -0.055 * std::sin(Ang + HalfPiConstant) },
            { +0.055 * std::cos(Ang + HalfPiConstant), +0.055 * std::sin(Ang + HalfPiConstant) },
            0.012, 0.012 + ContactSink,
            FeatureCombination::Separate, {}, "Grabber.BaseGripRib");
        Rec.AssignBodyAppearance(GripKey, "RubberGripHandle", SketcherStudioMatcap, "BaseRubber");
    }

    // Extra-large bottom flange on the LDPE stem
    const std::string FlangeKey = Rec.ExtrudeCircle(
        ConstructBasisXY({ 0.0, 0.0, BaseT - ContactSink }),
        0.0, 0.0, 0.5 * FlangeD, 0.022 + ContactSink,
        FeatureCombination::Separate, {}, "Grabber.StemBottomFlange");
    Rec.AssignBodyAppearance(FlangeKey, "StemBottomFlange", SketcherStudioMatcap, "ConeBody");

    const double HandleRise = 0.115;
    const double StemTop    = Height - HandleRise;
    TrafficShellParams Shell {};
    Shell.ZBottom     = BaseT + 0.020;
    Shell.ZTop        = StemTop;
    Shell.RBottom     = 0.5 * BottomD;
    Shell.RTop        = 0.5 * TopD;
    Shell.WallBottom  = 0.0040;
    Shell.WallTop     = 0.0035;
    Shell.HoleRadius  = 0.0;
    Shell.TopCapThick = 0.010;
    Shell.LipFlare    = 0.0;
    Shell.LipHeight   = 0.0;
    if (Collars)
    {
        const double UHi = StemTop - 0.085;
        const double ULo = UHi - 0.140;
        const double LHi = ULo - 0.055;
        const double LLo = LHi - 0.095;
        Shell.GrooveDepth = 0.0025;
        Shell.GrooveSpans = { { ULo, UHi }, { LLo, LHi } };
    }
    const std::string StemKey = AddTrafficShell(Rec, "Grabber.BlowMouldedStem", "LdpeDelineatorStem", Shell, "ConeBody");

    if (Collars)
    {
        const double UHi = StemTop - 0.085;
        const double ULo = UHi - 0.140;
        const double LHi = ULo - 0.055;
        const double LLo = LHi - 0.095;
        AddConeSleeve(Rec, "Grabber.UpperCollar", "RecessedUpperCollar", ULo, UHi,
                      Shell.ZBottom, StemTop, Shell.RBottom, Shell.RTop, Shell.GrooveDepth, "ReflectiveWhite");
        AddConeSleeve(Rec, "Grabber.LowerCollar", "RecessedLowerCollar", LLo, LHi,
                      Shell.ZBottom, StemTop, Shell.RBottom, Shell.RTop, Shell.GrooveDepth, "ReflectiveWhite");
    }

    if (Keyholes && !StemKey.empty())
    {
        // Barricade-panel keyhole slots on +Y / -Y faces (custom bases extrude radially inward with positive distance)
        const double ZSlot = Lerp(Shell.ZBottom, StemTop, 0.52);
        const double RAt   = FrustumRadiusAt(ZSlot, Shell.ZBottom, StemTop, Shell.RBottom, Shell.RTop);
        for (int Side = 0; Side < 2; ++Side)
        {
            const double Sign  = Side == 0 ? 1.0 : -1.0;
            const Vector3 Orig = { 0.0, Sign * (RAt + CutOverrun), 0.0 };
            const OrthonormalBasis Plane = Side == 0
                ? ConstructCustomBasis(Orig, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 })   // ZAxis = (0,-1,0): extrudes inward
                : ConstructCustomBasis(Orig, { -1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }); // ZAxis = (0,+1,0): extrudes inward
            (void)Rec.ExtrudeSlot(
                Plane,
                { -0.032, ZSlot - 0.045 }, { -0.032, ZSlot + 0.045 },
                0.0075, 0.030 + CutOverrun,
                FeatureCombination::Difference, StemKey, "Grabber.PanelSlotLeft");
            (void)Rec.ExtrudeSlot(
                Plane,
                { +0.032, ZSlot - 0.045 }, { +0.032, ZSlot + 0.045 },
                0.0075, 0.030 + CutOverrun,
                FeatureCombination::Difference, StemKey, "Grabber.PanelSlotRight");
        }
    }

    // Reinforced T / grabber handle above the stem
    const std::string NeckKey = Rec.ExtrudeCircle(
        ConstructBasisXY({ 0.0, 0.0, StemTop - ContactSink }),
        0.0, 0.0, 0.30 * TopD, HandleRise * 0.62 + ContactSink,
        FeatureCombination::Separate, {}, "Grabber.HandleNeck");
    Rec.AssignBodyAppearance(NeckKey, "HandleNeck", SketcherStudioMatcap, "ConeBody");

    const double TBarZ = Height - 0.018;
    const std::string TBarKey = Rec.SweepBentPipe(
        ConstructCustomBasis({ 0.0, 0.0, TBarZ }, { 1.0, 0.0, 0.0 }, { 0.0, 1.0, 0.0 }),
        { { -0.5 * HandleSpan, 0.0 }, { +0.5 * HandleSpan, 0.0 } },
        0.06, 0.016,
        FeatureCombination::Separate, {}, "Grabber.THandleBar");
    Rec.AssignBodyAppearance(TBarKey, "ReinforcedTHandle", SketcherStudioMatcap, "ConeBody");

    if (LightBoss)
    {
        const std::string BossKey = Rec.ExtrudeCircle(
            ConstructBasisXY({ 0.0, 0.0, TBarZ - 0.008 }),
            0.0, 0.0, 0.024, 0.020,
            FeatureCombination::Separate, {}, "Grabber.DCellLightBoss");
        Rec.AssignBodyAppearance(BossKey, "DCellBarricadeLightBoss", SketcherStudioMatcap, "BaseRubber");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      6. PACK-A-CONE COLLAPSIBLE LED 28 IN
//------------------------------------------------------------------------------------------------------------------------

void BuildCollapsibleLed28(SolidArcCadAccumulator& Rec)
{
    const double ExtendedH  = std::max(0.30, Rec.ReadScalar("ExtendedHeight", 0.700));
    const double CollapsedH = std::clamp(Rec.ReadScalar("CollapsedHeight", 0.055), 0.035, 0.40 * ExtendedH);
    const bool   Deployed   = Rec.ReadToggle("Deployed", true);
    const double Extension  = Deployed ? std::clamp(Rec.ReadScalar("Extension", 1.0), 0.0, 1.0) : 0.0;
    const double BaseW      = std::max(0.18, Rec.ReadScalar("BaseWidth", 0.330));
    const double BaseT      = std::clamp(Rec.ReadScalar("BaseThickness", 0.032), 0.015, 0.060);
    const double BottomD    = std::clamp(Rec.ReadScalar("BottomDiameter", 0.215), 0.08, 0.85 * BaseW);
    const double TopD       = std::clamp(Rec.ReadScalar("TopDiameter", 0.058), 0.025, 0.60 * BottomD);
    const bool   Collars    = Rec.ReadToggle("ReflectiveCollars", true);
    const int    Coils      = std::clamp(Rec.ReadCount("SpringCoils", 5), 0, 12);
    const bool   Struts     = Rec.ReadToggle("FoldingStruts", true);
    const bool   LedsLit    = Rec.ReadToggle("LedsLit", true);

    AddSquareBase(Rec, "PackACone.AbsBase", "AbsWeightedBase", BaseW, 0.0, BaseT, 0.026, "BaseShell");

    // Rubber non-slip corner pads + 2xAAA battery door on the base deck
    for (int C = 0; C < 4; ++C)
    {
        const double SX = (C & 1) ? 1.0 : -1.0;
        const double SY = (C & 2) ? 1.0 : -1.0;
        const std::string PadKey = Rec.ExtrudeCircle(
            ConstructBasisXY({ SX * 0.40 * BaseW, SY * 0.40 * BaseW, BaseT - ContactSink }),
            0.0, 0.0, 0.018, 0.006 + ContactSink,
            FeatureCombination::Separate, {}, "PackACone.RubberFootPad");
        Rec.AssignBodyAppearance(PadKey, "RubberFootPad", SketcherStudioMatcap, "BaseRubber");
    }
    const std::string DoorKey = Rec.ExtrudeCenteredRect(
        ConstructBasisXY({ 0.0, -0.36 * BaseW, BaseT - ContactSink }),
        0.0, 0.0, 0.085, 0.036, 0.004, SketchCornerShape::Fillet,
        0.003 + ContactSink,
        FeatureCombination::Separate, {}, "PackACone.BatteryDoor");
    Rec.AssignBodyAppearance(DoorKey, "AaaBatteryCompartmentDoor", SketcherStudioMatcap, "BaseRubber");

    const double ShellH = std::max(0.016, Lerp(CollapsedH - BaseT, ExtendedH - BaseT, Extension));
    const double TopZ   = BaseT + ShellH;

    TrafficShellParams Shell {};
    Shell.ZBottom     = BaseT - ContactSink;
    Shell.ZTop        = TopZ;
    Shell.RBottom     = 0.5 * BottomD;
    Shell.RTop        = 0.5 * TopD;
    Shell.WallBottom  = 0.0022;
    Shell.WallTop     = 0.0022;
    Shell.HoleRadius  = 0.0;
    Shell.TopCapThick = 0.004;
    Shell.LipFlare    = 0.002;
    Shell.LipHeight   = std::min(0.006, 0.15 * ShellH);
    AddTrafficShell(Rec, "PackACone.NylonOxfordShell", "CollapsibleNylonShell", Shell, "ConeBody");

    if (Collars)
    {
        // 6 in + 4 in collars scale with deployment so the fabric folds cleanly
        const double UpperH = 0.24 * ShellH;
        const double LowerH = 0.16 * ShellH;
        const double UHi    = TopZ - 0.10 * ShellH;
        const double LHi    = UHi - UpperH - 0.08 * ShellH;
        AddConeSleeve(Rec, "PackACone.UpperCollar", "Upper6InReflectiveBand", UHi - UpperH, UHi,
                      Shell.ZBottom, TopZ, Shell.RBottom, Shell.RTop, 0.0, "ReflectiveWhite");
        AddConeSleeve(Rec, "PackACone.LowerCollar", "Lower4InReflectiveBand", LHi - LowerH, LHi,
                      Shell.ZBottom, TopZ, Shell.RBottom, Shell.RTop, 0.0, "ReflectiveWhite");
    }

    if (Coils > 0 && ShellH > 0.045)
    {
        for (int K = 0; K < Coils; ++K)
        {
            const double T   = (double(K) + 0.5) / double(Coils);
            const double Z   = Lerp(BaseT + 0.006, TopZ - 0.010, T);
            const double RIn = std::max(0.010, FrustumRadiusAt(Z, Shell.ZBottom, TopZ, Shell.RBottom, Shell.RTop) - 0.0090);
            const std::string CoilKey = Rec.RevolveCircleSection(
                ConstructCustomBasis({ 0.0, 0.0, Z }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
                RIn, 0.0, 0.0018,
                TwoPiConstant,
                FeatureCombination::Separate, {}, "PackACone.SpringCoil");
            Rec.AssignBodyAppearance(CoilKey, "InternalSpringHelix", SketcherStudioMatcap, "SpringSteel");
        }
    }

    if (Struts && Extension > 0.08)
    {
        const double AnchorZ = BaseT + 0.16 * ShellH;
        const double RAnchor = FrustumRadiusAt(AnchorZ, Shell.ZBottom, TopZ, Shell.RBottom, Shell.RTop);
        for (int S = 0; S < 4; ++S)
        {
            const double Ang = (double(S) + 0.5) * HalfPiConstant;
            const Vector3 Dir { std::cos(Ang), std::sin(Ang), 0.0 };
            const double RFoot = 0.36 * BaseW;
            const OrthonormalBasis Plane = ConstructCustomBasis(
                { 0.0, 0.0, 0.0 }, Dir, { 0.0, 0.0, 1.0 });
            const std::string StrutKey = Rec.SweepBentPipe(
                Plane,
                { { RFoot, BaseT - ContactSink }, { RAnchor - 0.001, AnchorZ } },
                0.05, 0.004,
                FeatureCombination::Separate, {}, "PackACone.FoldingStrut");
            Rec.AssignBodyAppearance(StrutKey, "FoldingSupportStrut", SketcherStudioMatcap, "SpringSteel");
        }
    }

    // Top cap ring with 4 downward/forward LED lenses
    const std::string CapKey = Rec.ExtrudeCircle(
        ConstructBasisXY({ 0.0, 0.0, TopZ - ContactSink }),
        0.0, 0.0, 0.5 * TopD + 0.003, 0.008 + ContactSink,
        FeatureCombination::Separate, {}, "PackACone.LedCapRing");
    Rec.AssignBodyAppearance(CapKey, "LedTopCapHousing", SketcherStudioMatcap, "BaseShell");
    for (int L = 0; L < 4; ++L)
    {
        const double Ang = (double(L) + 0.5) * HalfPiConstant;
        const double Rad = 0.5 * TopD - 0.004;
        const std::string LedKey = Rec.ExtrudeCircle(
            ConstructBasisXY({ Rad * std::cos(Ang), Rad * std::sin(Ang), TopZ + 0.007 }),
            0.0, 0.0, 0.0045, 0.004,
            FeatureCombination::Separate, {}, "PackACone.LedLens");
        Rec.AssignBodyAppearance(LedKey, "TopLedEmitter", SketcherStudioMatcap, LedsLit ? "LedLens" : "LensGlass");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      7. SLOTTED HURDLE CONE 50 CM (SUPERHUND / FORZA)
//------------------------------------------------------------------------------------------------------------------------

void BuildSlottedHurdle50(SolidArcCadAccumulator& Rec)
{
    const double Height     = std::max(0.20, Rec.ReadScalar("Height", 0.500));
    const double BaseW      = std::max(0.14, Rec.ReadScalar("BaseWidth", 0.270));
    const double BaseT      = std::clamp(Rec.ReadScalar("BaseThickness", 0.022), 0.010, 0.12 * Height);
    const double BottomD    = std::clamp(Rec.ReadScalar("BottomDiameter", 0.200), 0.08, 0.85 * BaseW);
    const double TopD       = std::clamp(Rec.ReadScalar("TopDiameter", 0.044), 0.018, 0.60 * BottomD);
    const int    Rows       = std::clamp(Rec.ReadCount("SlotRows", 4), 1, 5);
    const double FirstZ     = std::clamp(Rec.ReadScalar("FirstSlotHeight", 0.120), BaseT + 0.04, 0.80 * Height);
    const double Spacing    = std::clamp(Rec.ReadScalar("SlotSpacing", 0.100), 0.045, 0.20);
    const double SlotW      = std::clamp(Rec.ReadScalar("SlotWidth", 0.027), 0.012, 0.060);
    const bool   Pole       = Rec.ReadToggle("CrossbarEnabled", true);
    const double PoleLen    = std::clamp(Rec.ReadScalar("CrossbarLength", 1.000), 0.30, 2.00);
    const double PoleD      = std::clamp(Rec.ReadScalar("CrossbarDiameter", 0.025), 0.010, SlotW - 0.0005);
    const int    PoleRow    = std::clamp(Rec.ReadCount("CrossbarRow", 2), 1, Rows);

    AddSquareBase(Rec, "Hurdle50.Base", "HdpeSquareBase", BaseW, 0.0, BaseT, 0.024, "ConeBody");

    TrafficShellParams Shell {};
    Shell.ZBottom     = BaseT - ContactSink;
    Shell.ZTop        = Height;
    Shell.RBottom     = 0.5 * BottomD;
    Shell.RTop        = 0.5 * TopD;
    Shell.WallBottom  = 0.0045;
    Shell.WallTop     = 0.0040;
    Shell.HoleRadius  = 0.0;
    Shell.TopCapThick = 0.006;
    Shell.LipFlare    = 0.002;
    Shell.LipHeight   = 0.006;
    const std::string ConeKey = AddTrafficShell(Rec, "Hurdle50.HdpeShell", "SlottedHdpeCone", Shell, "ConeBody");

    // 45-degree phase keeps every slot cutter clear of the revolve seam at theta = 0
    for (int R = 0; R < Rows && !ConeKey.empty(); ++R)
    {
        const double ZSlot = FirstZ + double(R) * Spacing;
        if (ZSlot + 0.5 * SlotW + 0.012 >= Height - 0.012) continue;
        const double RAt       = FrustumRadiusAt(ZSlot, Shell.ZBottom, Height, Shell.RBottom, Shell.RTop);
        const double SlotDepth = std::min(0.045, Height - 0.010 - ZSlot);
        if (SlotDepth <= 0.5 * SlotW + 0.004) continue;
        for (int Side = 0; Side < 4; ++Side)
        {
            const double Ang = PiConstant / 4.0 + double(Side) * HalfPiConstant;
            const Vector3 Dir { std::cos(Ang), std::sin(Ang), 0.0 };
            const Vector3 Tan { -Dir.Y, Dir.X, 0.0 };
            const double StartR = RAt - 0.022;
            const OrthonormalBasis Plane = ConstructCustomBasis(
                { Dir.X * StartR, Dir.Y * StartR, 0.0 }, Tan, { 0.0, 0.0, 1.0 });
            (void)Rec.ExtrudeSlot(
                Plane,
                { 0.0, ZSlot }, { 0.0, ZSlot + SlotDepth },
                0.5 * SlotW, 0.044,
                FeatureCombination::Difference, ConeKey, "Hurdle50.PoleSlotCut");
        }
    }
    Rec.AssignBodyAppearance(ConeKey, "SlottedHdpeCone", SketcherStudioMatcap, "ConeBody");

    if (Pole)
    {
        const double ZPole = FirstZ + double(PoleRow - 1) * Spacing;
        const double RPole = FrustumRadiusAt(ZPole, Shell.ZBottom, Height, Shell.RBottom, Shell.RTop);
        const double Ang   = PiConstant / 4.0;
        const Vector3 Dir  { std::cos(Ang), std::sin(Ang), 0.0 };
        const double HalfSpan = std::max(0.5 * PoleLen, RPole + 0.08);
        const std::string PoleKey = Rec.SweepBentPipe(
            ConstructCustomBasis({ 0.0, 0.0, ZPole }, Dir, { 0.0, 0.0, 1.0 }),
            { { -HalfSpan, 0.0 }, { +HalfSpan, 0.0 } },
            0.08, 0.5 * PoleD,
            FeatureCombination::Separate, {}, "Hurdle50.AgilityCrossbar");
        Rec.AssignBodyAppearance(PoleKey, "AgilityHurdlePole25mm", SketcherStudioMatcap, "PolePlastic");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      8. SAUCER DISC MARKER 8 IN (GSI CUT-TOP)
//------------------------------------------------------------------------------------------------------------------------

void BuildSaucerDisc(SolidArcCadAccumulator& Rec)
{
    const double Diameter = std::max(0.08, Rec.ReadScalar("Diameter", 0.2032));
    const double Height   = std::clamp(Rec.ReadScalar("Height", 0.0508), 0.018, 0.80 * Diameter);
    const double RimTube  = std::clamp(Rec.ReadScalar("RimBeadRadius", 0.0055), 0.002, 0.06 * Diameter);
    const double Wall     = std::clamp(Rec.ReadScalar("WallThickness", 0.0028), 0.0012, 0.30 * Height);
    const double CrownR   = std::clamp(Rec.ReadScalar("CrownDiameterRatio", 0.30), 0.10, 0.55);
    const bool   Notches  = Rec.ReadToggle("CutTopNotches", true);
    const int    NotchCnt = std::clamp(Rec.ReadCount("NotchCount", 4), 2, 8);
    const double NotchW   = std::clamp(Rec.ReadScalar("NotchWidth", 0.018), 0.008, 0.20 * Diameter);
    const bool   Hole     = Rec.ReadToggle("CentrePoleHole", false);
    const double HoleD    = std::clamp(Rec.ReadScalar("CentreHoleDiameter", 0.026), 0.008, 0.40 * CrownR * Diameter);

    const double R     = 0.5 * Diameter;
    const double RBead = R - 1.4 * RimTube;
    const double RCrown = CrownR * R;
    std::vector<Vector2> Meridian {
        { 0.0,    Wall },
        { RBead,  Wall },
        { RBead,  0.0 },
        { RBead + 1.2 * RimTube, 0.42 * Height },
        { Lerp(RBead, RCrown, 0.5), 0.80 * Height },
        { RCrown, Height },
        { 0.0,    Height },
    };
    const std::string DiscKey = Rec.RevolveMeridian(
        ConstructCustomBasis({ 0.0, 0.0, 0.0 }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
        Meridian,
        TwoPiConstant,
        FeatureCombination::Separate, {},
        "SaucerDisc.MouldedPeDisc");
    Rec.AssignBodyAppearance(DiscKey, "PeSaucerDisc", SketcherStudioMatcap, "DiscPlastic");

    const std::string BeadKey = Rec.RevolveCircleSection(
        ConstructCustomBasis({ 0.0, 0.0, 0.40 * Height }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
        RBead + 0.3 * RimTube, 0.0, RimTube,
        TwoPiConstant,
        FeatureCombination::Separate, {}, "SaucerDisc.RolledRimBead");
    Rec.AssignBodyAppearance(BeadKey, "RolledRimBead", SketcherStudioMatcap, "RimAccent");

    if (Notches)
    {
        for (int N = 0; N < NotchCnt; ++N)
        {
            const double Ang = (double(N) + 0.5) * (TwoPiConstant / double(NotchCnt));
            const Vector3 Dir { std::cos(Ang), std::sin(Ang), 0.0 };
            const Vector3 Tan { -Dir.Y, Dir.X, 0.0 };
            // Horizontal semicircular rod groove across the rolled rim bead only (inner sloped wall stays connected).
            const double StartR   = RBead + 0.15 * RimTube;
            const double GrooveZ  = 0.48 * Height;
            const OrthonormalBasis Plane = ConstructCustomBasis(
                { Dir.X * StartR, Dir.Y * StartR, GrooveZ }, Tan, { 0.0, 0.0, 1.0 });
            const double GrooveR = std::min(0.5 * NotchW, 1.15 * RimTube);
            (void)Rec.ExtrudeCircle(
                Plane,
                0.0, 0.0, GrooveR, 3.2 * RimTube,
                FeatureCombination::Difference, DiscKey, "SaucerDisc.CutTopNotch");
            (void)Rec.ExtrudeCircle(
                Plane,
                0.0, 0.0, GrooveR, 3.2 * RimTube,
                FeatureCombination::Difference, BeadKey, "SaucerDisc.BeadNotch");
        }
    }

    if (Hole)
    {
        (void)Rec.ExtrudeCircle(
            ConstructBasisXY({ 0.0, 0.0, -CutOverrun }),
            0.0, 0.0, 0.5 * HoleD, Height + 2.0 * CutOverrun,
            FeatureCombination::Difference, DiscKey, "SaucerDisc.CentrePoleHole");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      9. MEGA DOME MARKER 12 IN (GSI CONCAVE DOME)
//------------------------------------------------------------------------------------------------------------------------

void BuildDomeMarker(SolidArcCadAccumulator& Rec)
{
    const double Diameter = std::max(0.10, Rec.ReadScalar("Diameter", 0.3048));
    const double Height   = std::clamp(Rec.ReadScalar("Height", 0.1524), 0.04, 0.85 * Diameter);
    const double FlangeW  = std::clamp(Rec.ReadScalar("BaseFlangeWidth", 0.014), 0.005, 0.08 * Diameter);
    const double FlangeH  = std::clamp(Rec.ReadScalar("BaseFlangeHeight", 0.007), 0.003, 0.20 * Height);
    const double ShellT   = std::clamp(Rec.ReadScalar("ShellThickness", 0.0035), 0.0012, 0.15 * Height);
    const double VentD    = std::clamp(Rec.ReadScalar("ApexOpeningDiameter", 0.032), 0.006, 0.30 * Diameter);
    const bool   Holes    = Rec.ReadToggle("PoleHolesEnabled", true);
    const int    HoleCnt  = std::clamp(Rec.ReadCount("PoleHoleCount", 4), 2, 8);
    const double HoleD    = std::clamp(Rec.ReadScalar("PoleHoleDiameter", 0.026), 0.010, 0.12 * Diameter);
    const int    Nubs     = std::clamp(Rec.ReadCount("GripNubCount", 4), 0, 8);

    const double RDome  = 0.5 * Diameter - FlangeW;
    const double ROuter = 0.5 * Diameter;
    const double RVent  = 0.5 * VentD;
    constexpr int Segments = 24;

    std::vector<Vector2> OuterPts;
    std::vector<Vector2> InnerPts;
    OuterPts.reserve(Segments);
    InnerPts.reserve(Segments);
    for (int I = 1; I <= Segments; ++I)
    {
        const double A = HalfPiConstant * (double(I) / double(Segments));
        const double RO = RVent + (RDome - RVent) * std::cos(A);
        const double ZO = FlangeH + (Height - FlangeH) * std::sin(A);
        const double RI = std::max(RVent, RO - ShellT);
        const double ZI = std::max(FlangeH, ZO - ShellT);
        OuterPts.push_back({ RO, ZO });
        InnerPts.push_back({ RI, ZI });
    }

    std::vector<Vector2> Meridian;
    Meridian.reserve(2u * Segments + 6u);
    Meridian.push_back({ ROuter, 0.0 });
    Meridian.push_back({ ROuter, FlangeH });
    Meridian.push_back({ RDome,  FlangeH });
    for (const Vector2& P : OuterPts) Meridian.push_back(P);
    Meridian.push_back({ RVent, std::max(FlangeH, Height - ShellT) });
    for (auto It = InnerPts.rbegin(); It != InnerPts.rend(); ++It)
    {
        if (It == InnerPts.rbegin()) continue; // apex vent already emitted
        Meridian.push_back(*It);
    }
    Meridian.push_back({ RDome - ShellT, FlangeH });
    Meridian.push_back({ RDome - ShellT, 0.0 });

    const std::string DomeKey = Rec.RevolveMeridian(
        ConstructCustomBasis({ 0.0, 0.0, 0.0 }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
        Meridian,
        TwoPiConstant,
        FeatureCombination::Separate, {},
        "DomeMarker.ConcaveDomeShell");
    Rec.AssignBodyAppearance(DomeKey, "ConcaveMegaDomeShell", SketcherStudioMatcap, "DomePlastic");

    if (Holes)
    {
        // Vertical pole holes pierce the curved dome wall at 72% radius
        const double RHole = 0.72 * RDome;
        const double SinA  = std::sqrt(std::max(0.0, 1.0 - std::pow((RHole - RVent) / std::max(1.0e-5, RDome - RVent), 2.0)));
        const double ZAt   = FlangeH + (Height - FlangeH) * SinA;
        for (int H = 0; H < HoleCnt; ++H)
        {
            const double Ang = (double(H) + 0.5) * (TwoPiConstant / double(HoleCnt));
            const double ZLowCut = ZAt - 0.045;
            (void)Rec.ExtrudeCircle(
                ConstructBasisXY({ RHole * std::cos(Ang), RHole * std::sin(Ang), ZLowCut }),
                0.0, 0.0, 0.5 * HoleD, (Height - ZLowCut) + CutOverrun,
                FeatureCombination::Difference, DomeKey, "DomeMarker.VerticalPoleHole");
        }
    }

    for (int G = 0; G < Nubs; ++G)
    {
        const double Ang = (double(G) + 0.5) * (TwoPiConstant / double(Nubs));
        const double Rad = RDome + 0.45 * FlangeW;
        const std::string NubKey = Rec.ExtrudeCircle(
            ConstructBasisXY({ Rad * std::cos(Ang), Rad * std::sin(Ang), FlangeH - ContactSink }),
            0.0, 0.0, 0.28 * FlangeW, 0.6 * FlangeH + ContactSink,
            FeatureCombination::Separate, {}, "DomeMarker.GripNub");
        Rec.AssignBodyAppearance(NubKey, "FlangeGripNub", SketcherStudioMatcap, "DomePlastic");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      10. SPORT & PARKING 18 IN (18PVCS / OCTAGON OPTION)
//------------------------------------------------------------------------------------------------------------------------

void BuildParkingSport18(SolidArcCadAccumulator& Rec)
{
    // WAP 18PVCS: A=11.375, B=1.25, C=2.1875, D=7.25, H=18, wall .065/.120
    const double Height    = std::max(0.12, Rec.ReadScalar("Height", 0.4572));
    const double BaseW     = std::max(0.08, Rec.ReadScalar("BaseWidth", 0.288925));
    const double BaseT     = std::clamp(Rec.ReadScalar("BaseThickness", 0.028), 0.008, 0.15 * Height);
    const int    BaseShape = Rec.ReadCount("BaseShape", 0);
    const double BottomD   = std::clamp(Rec.ReadScalar("BottomDiameter", 0.18415), 0.04, 0.84 * BaseW);
    const double TopD      = std::clamp(Rec.ReadScalar("TopDiameter", 0.05556), 0.015, 0.80 * BottomD);
    const double HoleD     = std::clamp(Rec.ReadScalar("TopHoleDiameter", 0.03175), 0.0, 0.70 * TopD);
    const int    Collar    = Rec.ReadCount("CollarStyle", 1);
    const bool   Weighted  = Rec.ReadToggle("WeightedBaseSleeve", false);

    if (Weighted)
    {
        AddSquareBase(Rec, "Sport18.RubberWeightSleeve", "DropOverRubberWeight", BaseW * 1.04, 0.0, 0.6 * BaseT, 0.032, "BaseRubber");
    }
    const double BaseZ = Weighted ? 0.6 * BaseT - ContactSink : 0.0;
    const double BaseTop = BaseZ + (Weighted ? 0.4 * BaseT + ContactSink : BaseT);
    if (BaseShape == 0)
        AddSquareBase(Rec, "Sport18.SquareBase", "PvcSquareBase", BaseW, BaseZ, BaseTop - BaseZ, 0.028, "ConeBody");
    else
        AddOctagonBase(Rec, "Sport18.OctagonBase", "PvcOctagonBase", BaseW, BaseZ, BaseTop - BaseZ, "ConeBody");

    TrafficShellParams Shell {};
    Shell.ZBottom     = BaseTop - ContactSink;
    Shell.ZTop        = Height;
    Shell.RBottom     = 0.5 * BottomD;
    Shell.RTop        = 0.5 * TopD;
    Shell.WallBottom  = 0.00305;
    Shell.WallTop     = 0.00165;
    Shell.HoleRadius  = 0.5 * HoleD;
    Shell.TopCapThick = 0.0045;
    Shell.LipFlare    = 0.002;
    Shell.LipHeight   = 0.006;
    AddTrafficShell(Rec, "Sport18.Shell", "SportParkingPvcShell", Shell, "ConeBody");

    if (Collar > 0)
    {
        const double BandH = Collar == 1 ? 0.1016 : 0.1524;
        AddConeSleeve(Rec, "Sport18.ReflectiveCollar", "ReflectiveTrainingCollar",
                      Height - 0.075 - BandH, Height - 0.075,
                      Shell.ZBottom, Height, Shell.RBottom, Shell.RTop, 0.0, "ReflectiveWhite");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                              SHARED CHANNEL PALETTES
//------------------------------------------------------------------------------------------------------------------------

std::vector<SketcherColourChannel> RoadConeChannels()
{
    return {
        ConstructSrgbColourChannel("ConeBody", "Safety-Orange PVC", 0.96f, 0.26f, 0.04f, 0.0f, 0.42f),
        ConstructSrgbColourChannel("ReflectiveWhite", "Prismatic Reflective Sleeve", 0.93f, 0.95f, 0.97f, 0.15f, 0.16f, 0.12f),
        ConstructSrgbColourChannel("BaseRubber", "Recycled Black Rubber / PVC", 0.07f, 0.075f, 0.08f, 0.0f, 0.82f),
        ConstructSrgbColourChannel("BaseCoat", "Black Base Overcoat", 0.09f, 0.09f, 0.10f, 0.0f, 0.55f),
        ConstructSrgbColourChannel("LedLens", "Amber Warning LED (Lit)", 1.00f, 0.56f, 0.06f, 0.0f, 0.18f, 2.4f),
        ConstructSrgbColourChannel("LensGlass", "Unlit Lens", 0.85f, 0.45f, 0.08f, 0.0f, 0.22f),
    };
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                                   DESCRIPTOR REGISTRY
//------------------------------------------------------------------------------------------------------------------------

std::vector<ModularComponentDescriptor> QueryPlasticConeDescriptors()
{
    std::vector<ModularComponentDescriptor> Out;
    const auto Road = RoadConeChannels();

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.UkOnePiece750";
        D.Caption     = "UK One-Piece 750";
        D.Category    = "Cones";
        D.Summary     = "Melba 75 one-piece road cone: 750 mm H, 385x385 mm base, Starlux R1B sleeve, black base coat & moulded top chain handle";
        D.Controls    = {
            Scalar("Height", "Overall height", "Envelope", "m", 0.30, 1.20, 0.750, 0.01),
            Scalar("BaseWidth", "Base width (square)", "Envelope", "m", 0.18, 0.60, 0.385, 0.005),
            Scalar("BaseThickness", "Base thickness", "Envelope", "m", 0.015, 0.10, 0.045, 0.005),
            Scalar("BaseCornerRadius", "Base corner fillet", "Envelope", "m", 0.0, 0.08, 0.030, 0.005),
            Toggle("BaseBlackout", "Black-painted lower base", "Envelope", true),
            Scalar("BlackoutHeight", "Black coat fraction", "Envelope", "", 0.10, 1.00, 0.70, 0.05,
                   ModularVisibilityRule::Equals, "BaseBlackout", 1.0),
            Scalar("BottomDiameter", "Bottom diameter", "Shell", "m", 0.08, 0.45, 0.260, 0.005),
            Scalar("TopDiameter", "Top diameter", "Shell", "m", 0.02, 0.20, 0.068, 0.002),
            Scalar("WallThickness", "Wall thickness", "Shell", "m", 0.0015, 0.020, 0.0045, 0.0005),
            Choice("SleeveLayout", "Reflective sleeve", "Reflectivity", { "Starlux single (D2)", "Lower band only", "Dual sleeve", "None" }, 0),
            Scalar("SleeveHeight", "Sleeve height", "Reflectivity", "m", 0.05, 0.40, 0.235, 0.01,
                   ModularVisibilityRule::NotEquals, "SleeveLayout", 3.0),
            Scalar("SleeveTopOffset", "Sleeve top offset", "Reflectivity", "m", 0.02, 0.30, 0.095, 0.005,
                   ModularVisibilityRule::NotEquals, "SleeveLayout", 3.0),
            Toggle("HandleEnabled", "Moulded top handle", "Accessories", true),
            Scalar("HandleHeight", "Handle rise", "Accessories", "m", 0.025, 0.10, 0.042, 0.005,
                   ModularVisibilityRule::Equals, "HandleEnabled", 1.0),
        };
        D.ColourChannels   = Road;
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.28;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.UkTwoPieceStarlite";
        D.Caption     = "UK Two-Piece Starlite";
        D.Category    = "Cones";
        D.Summary     = "Starlite two-piece cone: 750 / 1000 mm blow-moulded HDPE top seated in a 432x432 mm weighted recycled-PVC socket base";
        D.Controls    = {
            Choice("SizeClass", "Nominal class", "Envelope", { "750 mm (4.15 kg)", "1000 mm (6.5 kg)" }, 0),
            Scalar("Height", "Overall height", "Envelope", "m", 0.35, 1.30, 0.750, 0.01),
            Scalar("BaseWidth", "Weighted base width", "Envelope", "m", 0.22, 0.65, 0.432, 0.005),
            Scalar("BaseThickness", "Weighted base height", "Envelope", "m", 0.02, 0.14, 0.062, 0.005),
            Scalar("SocketDepth", "Socket collar height", "Envelope", "m", 0.008, 0.06, 0.024, 0.002),
            Count("StackingLugCount", "Base stacking lugs", "Envelope", 0, 8, 4),
            Scalar("BottomDiameter", "Shell bottom diameter", "Shell", "m", 0.10, 0.50, 0.280, 0.005),
            Scalar("TopDiameter", "Shell top diameter", "Shell", "m", 0.025, 0.20, 0.070, 0.002),
            Scalar("WallThickness", "HDPE wall thickness", "Shell", "m", 0.0015, 0.020, 0.0040, 0.0005),
            Scalar("SleeveHeight", "Starlux sleeve height", "Reflectivity", "m", 0.05, 0.50, 0.250, 0.01),
            Scalar("SleeveTopOffset", "Sleeve top offset", "Reflectivity", "m", 0.02, 0.35, 0.110, 0.005),
            Toggle("HandleEnabled", "Top carry handle", "Accessories", true),
        };
        D.ColourChannels   = Road;
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.28;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.MutcdStandard28";
        D.Caption     = "MUTCD 28\" PVC (28PVCS)";
        D.Category    = "Cones";
        D.Summary     = "Work Area Protection 28PVCS CAD callouts: A=15.25\", B=1.25\" hole, C=2.1875\" top OD, D=10.5\" bottom OD, H=28\"; MUTCD 6\"+4\" collars";
        D.Controls    = {
            Choice("ModelVariant", "WAP model", "Envelope", { "28PVCS Standard (7 lb)", "28PVCTL Trimline (5 lb)", "28PVCS-R Recessed collar" }, 0),
            Scalar("Height", "Overall height (28 in)", "Envelope", "m", 0.30, 1.00, 0.7112, 0.005),
            Scalar("BaseWidth", "Base A (15.25 in)", "Envelope", "m", 0.18, 0.55, 0.38735, 0.005),
            Scalar("BaseThickness", "Base thickness", "Envelope", "m", 0.012, 0.09, 0.042, 0.002),
            Scalar("BottomDiameter", "Bottom OD D (10.5 in)", "Shell", "m", 0.08, 0.42, 0.2667, 0.005),
            Scalar("TopDiameter", "Top OD C (2.1875 in)", "Shell", "m", 0.02, 0.16, 0.05556, 0.002),
            Scalar("TopHoleDiameter", "Top hole B (1.25 in)", "Shell", "m", 0.0, 0.10, 0.03175, 0.002),
            Scalar("BottomWall", "Bottom wall (0.130 in)", "Shell", "m", 0.001, 0.012, 0.00330, 0.0002),
            Scalar("TopWall", "Top wall (0.075 in)", "Shell", "m", 0.0008, 0.008, 0.00190, 0.0002),
            Toggle("ReflectiveCollars", "MUTCD collars", "Reflectivity", true),
            Scalar("UpperCollarHeight", "Upper collar (6 in)", "Reflectivity", "m", 0.04, 0.30, 0.1524, 0.005,
                   ModularVisibilityRule::Equals, "ReflectiveCollars", 1.0),
            Scalar("TopOrangeGap", "Top orange gap (3.5 in)", "Reflectivity", "m", 0.02, 0.20, 0.0889, 0.005,
                   ModularVisibilityRule::Equals, "ReflectiveCollars", 1.0),
            Scalar("InterCollarGap", "Orange gap (2 in)", "Reflectivity", "m", 0.01, 0.15, 0.0508, 0.005,
                   ModularVisibilityRule::Equals, "ReflectiveCollars", 1.0),
            Scalar("LowerCollarHeight", "Lower collar (4 in)", "Reflectivity", "m", 0.03, 0.20, 0.1016, 0.005,
                   ModularVisibilityRule::Equals, "ReflectiveCollars", 1.0),
            Scalar("RecessDepth", "Recessed groove depth", "Reflectivity", "m", 0.0003, 0.005, 0.0012, 0.0002,
                   ModularVisibilityRule::Equals, "ModelVariant", 2.0),
        };
        D.Controls.back().SecondaryGatingKey     = "ReflectiveCollars";
        D.Controls.back().SecondaryGatingReading = 1.0;
        D.ColourChannels   = Road;
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.28;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.HeavyDuty36";
        D.Caption     = "MUTCD 36\" Heavy (36PVCH)";
        D.Category    = "Cones";
        D.Summary     = "WAP 36PVCH freeway cone: H=36\", A=15.5\", C=2.5\", D=10.5\"; MUTCD 6\"+4\" or alternating stripes + optional D-cell warning lamp";
        D.Controls    = {
            Scalar("Height", "Overall height (36 in)", "Envelope", "m", 0.50, 1.30, 0.9144, 0.01),
            Scalar("BaseWidth", "Base A (15.5 in)", "Envelope", "m", 0.22, 0.60, 0.3937, 0.005),
            Scalar("BaseThickness", "Base thickness", "Envelope", "m", 0.015, 0.12, 0.050, 0.005),
            Scalar("BottomDiameter", "Bottom OD D (10.5 in)", "Shell", "m", 0.10, 0.45, 0.2667, 0.005),
            Scalar("TopDiameter", "Top OD C (2.5 in)", "Shell", "m", 0.025, 0.18, 0.0635, 0.002),
            Scalar("TopHoleDiameter", "Top hole B (1.25 in)", "Shell", "m", 0.0, 0.10, 0.03175, 0.002),
            Choice("StripeLayout", "MUTCD stripe layout", "Reflectivity", { "6 in + 4 in (28-36 in)", "Alternating 4-6 in (>36 in)" }, 0),
            Count("AltStripeCount", "Alternating stripe count", "Reflectivity", 2, 5, 3,
                  ModularVisibilityRule::Equals, "StripeLayout", 1.0),
            Scalar("AltBandHeight", "Alternating band height", "Reflectivity", "m", 0.05, 0.25, 0.1270, 0.005,
                   ModularVisibilityRule::Equals, "StripeLayout", 1.0),
            Toggle("LampMountEnabled", "Top lamp mounting boss", "Warning Lamp", false),
            Toggle("BeaconEnabled", "Warning beacon fitted", "Warning Lamp", true,
                   ModularVisibilityRule::Equals, "LampMountEnabled", 1.0),
            Toggle("BeaconLit", "Beacon LED lit", "Warning Lamp", true,
                   ModularVisibilityRule::Equals, "LampMountEnabled", 1.0),
            Scalar("BeaconHeight", "Beacon height", "Warning Lamp", "m", 0.05, 0.22, 0.130, 0.01,
                   ModularVisibilityRule::Equals, "LampMountEnabled", 1.0),
        };
        for (ModularControlDescriptor& Control : D.Controls)
        {
            if (Control.Key != "BeaconEnabled" && Control.GatingKey == "LampMountEnabled")
            {
                Control.SecondaryGatingKey     = "BeaconEnabled";
                Control.SecondaryGatingReading = 1.0;
            }
        }
        D.ColourChannels   = Road;
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.28;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.GrabberTHandle";
        D.Caption     = "Grabber T-Handle 42\"";
        D.Category    = "Cones";
        D.Summary     = "TrafFix Grabber-Cone: 28 / 42 in LDPE stem, reinforced T-handle + D-cell boss, recessed collars, bottom flange & drop-over rubber base";
        D.Controls    = {
            Choice("StemSize", "Nominal stem size", "Envelope", { "28 in (711 mm)", "42 in (1067 mm)" }, 1),
            Scalar("Height", "Overall height", "Envelope", "m", 0.40, 1.35, 1.0668, 0.01),
            Scalar("BaseWidth", "Rubber base width", "Base & Flange", "m", 0.24, 0.65, 0.432, 0.005),
            Scalar("BaseThickness", "Rubber base thickness", "Base & Flange", "m", 0.02, 0.14, 0.068, 0.005),
            Scalar("FlangeDiameter", "Stem bottom flange OD", "Base & Flange", "m", 0.15, 0.55, 0.310, 0.005),
            Scalar("BottomDiameter", "Stem bottom OD", "Stem", "m", 0.10, 0.40, 0.238, 0.005),
            Scalar("TopDiameter", "Stem top OD", "Stem", "m", 0.04, 0.20, 0.092, 0.002),
            Toggle("RecessedCollars", "Recessed reflective collars", "Reflectivity", true),
            Toggle("KeyholeSlots", "Barricade-panel keyhole slots", "Accessories", true),
            Scalar("HandleWidth", "T-handle span", "Accessories", "m", 0.14, 0.45, 0.280, 0.01),
            Toggle("BarricadeLightBoss", "D-cell light boss", "Accessories", true),
        };
        D.ColourChannels   = Road;
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.26;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.CollapsibleLed28";
        D.Caption     = "Collapsible LED 28\"";
        D.Category    = "Cones";
        D.Summary     = "Pack-A-Cone 28 in pop-up cone: 700 mm extended / 55 mm collapsed, 330x330 mm ABS base, spring coils, folding struts & 4 top LEDs";
        D.Controls    = {
            Toggle("Deployed", "Deployed", "Deployment", true),
            Scalar("Extension", "Extension amount", "Deployment", "", 0.0, 1.0, 1.0, 0.05,
                   ModularVisibilityRule::Equals, "Deployed", 1.0),
            Scalar("ExtendedHeight", "Extended height (700 mm)", "Deployment", "m", 0.30, 1.00, 0.700, 0.01),
            Scalar("CollapsedHeight", "Collapsed height (55 mm)", "Deployment", "m", 0.035, 0.20, 0.055, 0.005),
            Scalar("BaseWidth", "ABS base width (13 in)", "Base", "m", 0.18, 0.50, 0.330, 0.005),
            Scalar("BaseThickness", "Base thickness", "Base", "m", 0.015, 0.06, 0.032, 0.002),
            Scalar("BottomDiameter", "Shell bottom OD", "Shell & Frame", "m", 0.08, 0.40, 0.215, 0.005),
            Scalar("TopDiameter", "Shell top OD", "Shell & Frame", "m", 0.025, 0.15, 0.058, 0.002),
            Count("SpringCoils", "Internal spring coils", "Shell & Frame", 0, 12, 5),
            Toggle("FoldingStruts", "Folding base struts", "Shell & Frame", true),
            Toggle("ReflectiveCollars", "6 in + 4 in collars", "Lighting & Bands", true),
            Toggle("LedsLit", "Top LEDs lit", "Lighting & Bands", true),
        };
        D.ColourChannels = Road;
        D.ColourChannels.push_back(ConstructSrgbColourChannel("BaseShell", "ABS Base Housing", 0.16f, 0.17f, 0.19f, 0.0f, 0.48f));
        D.ColourChannels.push_back(ConstructSrgbColourChannel("SpringSteel", "Spring Steel Frame", 0.62f, 0.65f, 0.70f, 0.85f, 0.28f));
        for (auto& Ch : D.ColourChannels)
            if (Ch.Name == "LedLens") Ch = ConstructSrgbColourChannel("LedLens", "White LED (Lit)", 0.85f, 0.95f, 1.00f, 0.0f, 0.15f, 3.2f);
        D.ColourChannels[0] = ConstructSrgbColourChannel("ConeBody", "Safety-Orange Nylon", 0.96f, 0.26f, 0.04f, 0.0f, 0.55f);
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.28;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.SlottedHurdle50";
        D.Caption     = "Slotted Hurdle Cone 50";
        D.Category    = "Cones";
        D.Summary     = "Superhund / FORZA 500 mm HDPE agility cone: 270x270 mm base, 4 U-slots per side at 120/220/320/420 mm for Ø25 mm hurdle poles";
        D.Controls    = {
            Scalar("Height", "Overall height (500 mm)", "Envelope", "m", 0.20, 0.80, 0.500, 0.01),
            Scalar("BaseWidth", "Base width (270 mm)", "Envelope", "m", 0.14, 0.45, 0.270, 0.005),
            Scalar("BaseThickness", "Base thickness", "Envelope", "m", 0.010, 0.06, 0.022, 0.002),
            Scalar("BottomDiameter", "Bottom OD (200 mm)", "Shell", "m", 0.08, 0.35, 0.200, 0.005),
            Scalar("TopDiameter", "Top OD (44 mm)", "Shell", "m", 0.018, 0.12, 0.044, 0.002),
            Count("SlotRows", "Slot rows per side", "Pole Slots", 1, 5, 4),
            Scalar("FirstSlotHeight", "First slot height (120 mm)", "Pole Slots", "m", 0.05, 0.55, 0.120, 0.01),
            Scalar("SlotSpacing", "Slot spacing (100 mm)", "Pole Slots", "m", 0.045, 0.20, 0.100, 0.005),
            Scalar("SlotWidth", "Slot width", "Pole Slots", "m", 0.012, 0.060, 0.027, 0.001),
            Toggle("CrossbarEnabled", "Fit agility crossbar", "Crossbar", true),
            Scalar("CrossbarLength", "Crossbar length (1 m)", "Crossbar", "m", 0.30, 2.00, 1.000, 0.05,
                   ModularVisibilityRule::Equals, "CrossbarEnabled", 1.0),
            Scalar("CrossbarDiameter", "Crossbar diameter (25 mm)", "Crossbar", "m", 0.010, 0.050, 0.025, 0.001,
                   ModularVisibilityRule::Equals, "CrossbarEnabled", 1.0),
            Count("CrossbarRow", "Crossbar slot row", "Crossbar", 1, 5, 2,
                  ModularVisibilityRule::Equals, "CrossbarEnabled", 1.0),
        };
        D.ColourChannels = {
            ConstructSrgbColourChannel("ConeBody", "HDPE Cone (Blue)", 0.10f, 0.38f, 0.88f, 0.0f, 0.40f),
            ConstructSrgbColourChannel("PolePlastic", "PVC Hurdle Pole (Yellow)", 0.98f, 0.80f, 0.08f, 0.0f, 0.38f),
            ConstructSrgbColourChannel("ReflectiveWhite", "White Accent", 0.94f, 0.95f, 0.96f, 0.0f, 0.35f),
        };
        D.OrbitYawRadians  = -0.70;
        D.OrbitPitchRadians = 0.30;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.SaucerDisc";
        D.Caption     = "Saucer Disc Marker 8\"";
        D.Category    = "Cones";
        D.Summary     = "GSI Cut-Top Saucer Disc: 8 in (203.2 mm) Ø x 2 in (50.8 mm) H PE field marker with rolled rim bead & cut-top rod notches";
        D.Controls    = {
            Scalar("Diameter", "Disc diameter (8 in)", "Envelope", "m", 0.08, 0.40, 0.2032, 0.005),
            Scalar("Height", "Disc height (2 in)", "Envelope", "m", 0.018, 0.15, 0.0508, 0.002),
            Scalar("RimBeadRadius", "Rolled rim bead radius", "Envelope", "m", 0.002, 0.020, 0.0055, 0.0005),
            Scalar("WallThickness", "Shell wall thickness", "Envelope", "m", 0.0012, 0.012, 0.0028, 0.0002),
            Scalar("CrownDiameterRatio", "Crown Ø / disc Ø", "Envelope", "", 0.10, 0.55, 0.30, 0.02),
            Toggle("CutTopNotches", "Cut-top rod notches", "Notches & Holes", true),
            Count("NotchCount", "Notch count", "Notches & Holes", 2, 8, 4,
                  ModularVisibilityRule::Equals, "CutTopNotches", 1.0),
            Scalar("NotchWidth", "Notch width", "Notches & Holes", "m", 0.008, 0.060, 0.018, 0.002,
                   ModularVisibilityRule::Equals, "CutTopNotches", 1.0),
            Toggle("CentrePoleHole", "Centre pole hole", "Notches & Holes", false),
            Scalar("CentreHoleDiameter", "Centre hole Ø", "Notches & Holes", "m", 0.008, 0.060, 0.026, 0.002,
                   ModularVisibilityRule::Equals, "CentrePoleHole", 1.0),
        };
        D.ColourChannels = {
            ConstructSrgbColourChannel("DiscPlastic", "PE Disc (Safety Yellow)", 0.98f, 0.78f, 0.05f, 0.0f, 0.44f),
            ConstructSrgbColourChannel("RimAccent", "Rolled Rim Bead", 0.96f, 0.30f, 0.05f, 0.0f, 0.40f),
        };
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.55;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.DomeMarker";
        D.Caption     = "Mega Dome Marker 12\"";
        D.Category    = "Cones";
        D.Summary     = "GSI Mega Dome: 12 in (304.8 mm) Ø x 6 in (152.4 mm) H concave PE dome with base flange, grip nubs, apex vent & vertical pole holes";
        D.Controls    = {
            Scalar("Diameter", "Dome diameter (12 in)", "Envelope", "m", 0.10, 0.42, 0.3048, 0.005),
            Scalar("Height", "Dome height (6 in)", "Envelope", "m", 0.04, 0.25, 0.1524, 0.005),
            Scalar("BaseFlangeWidth", "Base flange width", "Envelope", "m", 0.005, 0.035, 0.014, 0.001),
            Scalar("BaseFlangeHeight", "Base flange thickness", "Envelope", "m", 0.003, 0.020, 0.007, 0.001),
            Scalar("ShellThickness", "Dome shell thickness", "Shell", "m", 0.0012, 0.015, 0.0035, 0.0005),
            Scalar("ApexOpeningDiameter", "Apex opening Ø", "Shell", "m", 0.006, 0.090, 0.032, 0.002),
            Count("GripNubCount", "Flange grip nubs", "Shell", 0, 8, 4),
            Toggle("PoleHolesEnabled", "Vertical pole holes", "Pole Holes", true),
            Count("PoleHoleCount", "Pole hole count", "Pole Holes", 2, 8, 4,
                  ModularVisibilityRule::Equals, "PoleHolesEnabled", 1.0),
            Scalar("PoleHoleDiameter", "Pole hole Ø", "Pole Holes", "m", 0.010, 0.045, 0.026, 0.001,
                   ModularVisibilityRule::Equals, "PoleHolesEnabled", 1.0),
        };
        D.ColourChannels = {
            ConstructSrgbColourChannel("DomePlastic", "PE Dome (Crimson Red)", 0.86f, 0.10f, 0.12f, 0.0f, 0.40f),
            ConstructSrgbColourChannel("PolePlastic", "PVC Pole (White)", 0.94f, 0.95f, 0.96f, 0.0f, 0.35f),
        };
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.45;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Cones.ParkingSport18";
        D.Caption     = "Sport & Parking 18\" (18PVCS)";
        D.Category    = "Cones";
        D.Summary     = "WAP 18PVCS parking/sport cone: H=18\", A=11.375\", B=1.25\", C=2.1875\", D=7.25\"; square or octagon base + optional rubber weight";
        D.Controls    = {
            Scalar("Height", "Overall height (18 in)", "Envelope", "m", 0.12, 0.75, 0.4572, 0.005),
            Scalar("BaseWidth", "Base A (11.375 in)", "Envelope", "m", 0.08, 0.45, 0.288925, 0.005),
            Scalar("BaseThickness", "Base thickness", "Envelope", "m", 0.008, 0.07, 0.028, 0.002),
            Choice("BaseShape", "Base footprint", "Envelope", { "Square", "Octagon" }, 0),
            Toggle("WeightedBaseSleeve", "Rubber weight sleeve", "Envelope", false),
            Scalar("BottomDiameter", "Bottom OD D (7.25 in)", "Shell", "m", 0.04, 0.35, 0.18415, 0.005),
            Scalar("TopDiameter", "Top OD C (2.1875 in)", "Shell", "m", 0.015, 0.15, 0.05556, 0.002),
            Scalar("TopHoleDiameter", "Top hole B (1.25 in)", "Shell", "m", 0.0, 0.10, 0.03175, 0.002),
            Choice("CollarStyle", "Reflective collar", "Reflectivity", { "None", "Single 4 in", "Single 6 in" }, 1),
        };
        D.ColourChannels   = Road;
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.30;
        Out.push_back(std::move(D));
    }

    return Out;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                      DISPATCH
//------------------------------------------------------------------------------------------------------------------------

void PopulatePlasticConeDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    SolidArcCadAccumulator Rec { Document, OutDiagnostic, true };
    const std::string_view Id = Document.Modular.GeneratorId;
    if (Id == "Cones.UkOnePiece750")          BuildUkOnePiece750(Rec);
    else if (Id == "Cones.UkTwoPieceStarlite") BuildUkTwoPieceStarlite(Rec);
    else if (Id == "Cones.MutcdStandard28")    BuildMutcdStandard28(Rec);
    else if (Id == "Cones.HeavyDuty36")        BuildHeavyDuty36(Rec);
    else if (Id == "Cones.GrabberTHandle")     BuildGrabberTHandle(Rec);
    else if (Id == "Cones.CollapsibleLed28")   BuildCollapsibleLed28(Rec);
    else if (Id == "Cones.SlottedHurdle50")    BuildSlottedHurdle50(Rec);
    else if (Id == "Cones.SaucerDisc")         BuildSaucerDisc(Rec);
    else if (Id == "Cones.DomeMarker")         BuildDomeMarker(Rec);
    else if (Id == "Cones.ParkingSport18")     BuildParkingSport18(Rec);
    else OutDiagnostic = "Unknown plastic cone generator: " + std::string(Id);
}

} // namespace Frontier::Workspaces::Sketcher

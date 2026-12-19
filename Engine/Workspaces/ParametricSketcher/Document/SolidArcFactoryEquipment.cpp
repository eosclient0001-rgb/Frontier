/*============================================================================================================================================
                                                 SOLIDARCFACTORYEQUIPMENT.CPP
============================================================================================================================================*/
// 🧩 Exact B-rep mega-factory builders: CMAA double-girder EOT / jib / portal gantry cranes, EN ISO 14122-2/-3/-4 stairs,
//    crossover platforms & caged ladders, CEMA troughed conveyors, bulk silos, IEC 61439 MCC lineups & selective pallet racking.
//    Dimensions & section callouts documented in Documentation/Plans/SolidArcMegaFactoryResearch.md.

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcFactoryEquipment.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcArchitecturalProps.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcCadAccumulator.h"
#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcControlDescriptors.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <string>
#include <vector>

namespace Frontier::Workspaces::Sketcher
{

namespace
{

using namespace ModularSchema;

constexpr double ContactSink = 0.002; // [m] - 2 mm overlap between separate mating bodies (prevents coplanar z-fighting)

std::string IndexedTag(const char* Prefix, int Index)
{
    char Suffix[24];
    std::snprintf(Suffix, sizeof(Suffix), "%d", Index);
    return std::string(Prefix) + Suffix;
}

Vector3 Lerp3(Vector3 A, Vector3 B, double T) noexcept
{
    return A + (B - A) * T;
}

[[nodiscard]] OrthonormalBasis BeamBasis(Vector3 Origin, Vector3 Direction, Vector3 UpHint) noexcept
{
    const Vector3 Dir  = Normalize(Direction);
    Vector3       Side = Cross(UpHint, Dir);
    if (Length(Side) < 1.0e-7)
    {
        const Vector3 Fallback = (std::abs(Dir.X) < 0.9) ? Vector3{ 1.0, 0.0, 0.0 } : Vector3{ 0.0, 1.0, 0.0 };
        Side = Cross(Fallback, Dir);
    }
    Side = Normalize(Side);
    const Vector3 Up = Normalize(Cross(Dir, Side));
    return ConstructCustomBasis(Origin, Side, Up); // Sketch X = Side, Y = Up, Extrude +Z = Dir
}

std::string AddBoxAt(
    SolidArcCadAccumulator& Rec,
    const char*          StepTag,
    const std::string&   Caption,
    Vector3              Center,
    Vector3              Size,
    const char*          Channel,
    double               CornerRadius = 0.0)
{
    const std::string Key = Rec.ExtrudeCenteredRect(
        ConstructBasisXY({ Center.X, Center.Y, Center.Z - 0.5 * Size.Z }),
        0.0, 0.0,
        std::max(0.002, Size.X), std::max(0.002, Size.Y),
        CornerRadius, CornerRadius > 0.0 ? SketchCornerShape::Fillet : SketchCornerShape::Chamfer,
        std::max(0.002, Size.Z),
        FeatureCombination::Separate, {},
        StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

std::string AddBoxMember(
    SolidArcCadAccumulator& Rec,
    const char*          StepTag,
    const std::string&   Caption,
    Vector3              P0,
    Vector3              P1,
    double               Width,
    double               Depth,
    Vector3              UpHint,
    const char*          Channel,
    double               CornerRadius = 0.0)
{
    const double Len = Length(P1 - P0);
    if (Len < 1.0e-4) return {};
    const std::string Key = Rec.ExtrudeCenteredRect(
        BeamBasis(P0, P1 - P0, UpHint),
        0.0, 0.0,
        std::max(0.002, Width), std::max(0.002, Depth),
        CornerRadius, CornerRadius > 0.0 ? SketchCornerShape::Fillet : SketchCornerShape::Chamfer,
        Len,
        FeatureCombination::Separate, {},
        StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

std::string AddRoundMember(
    SolidArcCadAccumulator& Rec,
    const char*          StepTag,
    const std::string&   Caption,
    Vector3              P0,
    Vector3              P1,
    double               Radius,
    const char*          Channel)
{
    const double Len = Length(P1 - P0);
    if (Len < 1.0e-4) return {};
    const std::string Key = Rec.ExtrudeCircle(
        BeamBasis(P0, P1 - P0, { 0.0, 0.0, 1.0 }),
        0.0, 0.0,
        std::max(0.001, Radius),
        Len,
        FeatureCombination::Separate, {},
        StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

// Rolled I / W section (12-vertex contour): H = web depth along Up, B = flange width along Side
std::string AddIBeam(
    SolidArcCadAccumulator& Rec,
    const char*          StepTag,
    const std::string&   Caption,
    Vector3              P0,
    Vector3              P1,
    double               H,
    double               B,
    double               WebT,
    double               FlangeT,
    Vector3              UpHint,
    const char*          Channel)
{
    const double Len = Length(P1 - P0);
    if (Len < 1.0e-4) return {};
    const double h = 0.5 * H, b = 0.5 * B;
    const double w = 0.5 * std::min(WebT, 0.6 * B);
    const double f = std::min(FlangeT, 0.35 * H);
    const std::vector<Vector2> Contour = {
        { -b, -h }, {  b, -h }, {  b, -h + f }, {  w, -h + f },
        {  w,  h - f }, {  b,  h - f }, {  b,  h }, { -b,  h },
        { -b,  h - f }, { -w,  h - f }, { -w, -h + f }, { -b, -h + f },
    };
    const std::string Key = Rec.ExtrudeClosedPolyline(
        BeamBasis(P0, P1 - P0, UpHint), Contour, 0.0, SketchCornerShape::Chamfer, Len,
        FeatureCombination::Separate, {}, StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

// Rolled U-channel (8-vertex contour, toes toward +Side): H = web depth along Up, B = flange width along Side
std::string AddChannel(
    SolidArcCadAccumulator& Rec,
    const char*          StepTag,
    const std::string&   Caption,
    Vector3              P0,
    Vector3              P1,
    double               H,
    double               B,
    double               WebT,
    double               FlangeT,
    Vector3              UpHint,
    const char*          Channel)
{
    const double Len = Length(P1 - P0);
    if (Len < 1.0e-4) return {};
    const double h = 0.5 * H, b = 0.5 * B;
    const double w = std::min(WebT, 0.6 * B);
    const double f = std::min(FlangeT, 0.35 * H);
    const std::vector<Vector2> Contour = {
        { -b, -h }, { b, -h }, { b, -h + f }, { -b + w, -h + f },
        { -b + w, h - f }, { b, h - f }, { b, h }, { -b, h },
    };
    const std::string Key = Rec.ExtrudeClosedPolyline(
        BeamBasis(P0, P1 - P0, UpHint), Contour, 0.0, SketchCornerShape::Chamfer, Len,
        FeatureCombination::Separate, {}, StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

// Vertical revolved shell/solid from meridian {radius, dz} around +Z at (X, Y, BaseZ)
std::string AddVerticalRevolve(
    SolidArcCadAccumulator&       Rec,
    const char*                   StepTag,
    const std::string&            Caption,
    Vector3                       BaseCenter,
    const std::vector<Vector2>&   Meridian,
    const char*                   Channel)
{
    const std::string Key = Rec.RevolveMeridian(
        ConstructCustomBasis(BaseCenter, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 }),
        Meridian, TwoPiConstant, FeatureCombination::Separate, {}, StepTag);
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, Channel);
    return Key;
}

// EN ISO 14122-3 guard-rail along an arbitrary (horizontal or inclined) deck edge:
// DeckA..DeckB = walking-surface edge; TopA..TopB = handrail centreline; Outward = unit horizontal outward normal.
void AddGuardrailRun(
    SolidArcCadAccumulator& Rec,
    const std::string&   Prefix,
    Vector3              DeckA,
    Vector3              DeckB,
    Vector3              TopA,
    Vector3              TopB,
    Vector3              Outward,
    bool                 ToeBoard,
    const char*          RailChannel,
    const char*          ToeChannel,
    double               MaxPostPitch = 1.40)
{
    const double RunLen = Length(TopB - TopA);
    if (RunLen < 0.05) return;
    const int    Posts  = std::max(1, int(std::ceil(RunLen / std::max(0.4, MaxPostPitch))));
    constexpr double RailR = 0.0212; // Ø42.4 mm CHS
    for (int I = 0; I <= Posts; ++I)
    {
        const double  T    = double(I) / double(Posts);
        const Vector3 Base = Lerp3(DeckA, DeckB, T) - Vector3{ 0.0, 0.0, ContactSink };
        const Vector3 Top  = Lerp3(TopA, TopB, T) + Outward * 0.004;
        AddRoundMember(Rec, "Factory.GuardrailPost", IndexedTag((Prefix + "Post").c_str(), I), Base, Top + Vector3{ 0.0, 0.0, RailR }, RailR, RailChannel);
    }
    AddRoundMember(Rec, "Factory.Handrail", Prefix + "Handrail", TopA, TopB, RailR, RailChannel);
    const Vector3 MidA = Lerp3(DeckA, TopA, 0.50) + Outward * 0.004;
    const Vector3 MidB = Lerp3(DeckB, TopB, 0.50) + Outward * 0.004;
    AddRoundMember(Rec, "Factory.KneeRail", Prefix + "KneeRail", MidA, MidB, 0.0168, RailChannel); // Ø33.7 mm knee rail
    if (ToeBoard)
    {
        const Vector3 Offset = Outward * 0.030;
        AddBoxMember(Rec, "Factory.ToeBoard", Prefix + "ToeBoard100",
                     DeckA + Offset + Vector3{ 0.0, 0.0, 0.050 - ContactSink },
                     DeckB + Offset + Vector3{ 0.0, 0.0, 0.050 - ContactSink },
                     0.006, 0.100, { 0.0, 0.0, 1.0 }, ToeChannel);
    }
}

// Bar-grating / chequer deck panel with perimeter banding bar (4 mm equivalent deck + 30 mm edge band)
void AddGratingDeck(
    SolidArcCadAccumulator& Rec,
    const std::string&   Prefix,
    Vector3              Center,
    double               SpanX,
    double               SpanY,
    const char*          DeckChannel,
    const char*          BandChannel)
{
    AddBoxAt(Rec, "Factory.GratingDeck", Prefix + "Deck", Center - Vector3{ 0.0, 0.0, 0.004 }, { SpanX, SpanY, 0.008 }, DeckChannel);
    const double ZBand = Center.Z - 0.015;
    AddBoxAt(Rec, "Factory.GratingBand", Prefix + "BandFront", { Center.X, Center.Y - 0.5 * SpanY + 0.003, ZBand }, { SpanX, 0.006, 0.030 }, BandChannel);
    AddBoxAt(Rec, "Factory.GratingBand", Prefix + "BandBack",  { Center.X, Center.Y + 0.5 * SpanY - 0.003, ZBand }, { SpanX, 0.006, 0.030 }, BandChannel);
    AddBoxAt(Rec, "Factory.GratingBand", Prefix + "BandLeft",  { Center.X - 0.5 * SpanX + 0.003, Center.Y, ZBand }, { 0.006, SpanY, 0.030 }, BandChannel);
    AddBoxAt(Rec, "Factory.GratingBand", Prefix + "BandRight", { Center.X + 0.5 * SpanX - 0.003, Center.Y, ZBand }, { 0.006, SpanY, 0.030 }, BandChannel);
}

// EN ISO 14122-3 industrial stair flight ascending along +X from (StartX, CenterY, StartZ) by RiseTotal.
// Returns horizontal run (m). Writes riser count & going so callers can land platforms exactly at the top nosing.
double AddStairFlight(
    SolidArcCadAccumulator& Rec,
    const std::string&   Prefix,
    Vector3              Start,
    double               ClearWidth,
    double               RiseTotal,
    double               InclineDeg,
    double               GuardH,
    bool                 RailLeft,
    bool                 RailRight,
    bool                 ToeBoards,
    const char*          SteelChannel,
    const char*          TreadChannel,
    const char*          NosingChannel,
    const char*          RailChannel,
    double               DirSign       = 1.0,
    int*                 OutRisers     = nullptr,
    double*              OutGoing      = nullptr)
{
    const int    Risers = std::clamp(int(std::lround(RiseTotal / 0.195)), 2, 40);
    const double Rise   = RiseTotal / double(Risers);
    const double Tan    = std::tan(std::clamp(InclineDeg, 25.0, 48.0) * DegToRadFactor);
    const double Going  = std::clamp(Rise / std::max(0.2, Tan), 0.20, 0.32);
    const double Run    = double(Risers) * Going;
    const double HalfW  = 0.5 * ClearWidth;
    const double StrH   = std::clamp(0.20 + 0.015 * Run, 0.20, 0.30); // C200–C300 stringers
    if (OutRisers) *OutRisers = Risers;
    if (OutGoing)  *OutGoing  = Going;

    for (int Side = -1; Side <= 1; Side += 2)
    {
        const double Y = Start.Y + double(Side) * (HalfW + 0.025);
        // Stringer web centre sits below the pitch line so treads bear on the top flange
        const Vector3 P0 = { Start.X - DirSign * 0.10, Y, Start.Z - 0.5 * StrH + 0.015 };
        const Vector3 P1 = { Start.X + DirSign * (Run + 0.08), Y, Start.Z + RiseTotal - 0.5 * StrH + 0.015 };
        AddChannel(Rec, "Factory.StairStringer", IndexedTag((Prefix + "Stringer").c_str(), Side),
                   P0, P1, StrH, 0.076, 0.008, 0.0115, { 0.0, 0.0, 1.0 }, SteelChannel);
        // Base & head bolted end plates
        AddBoxAt(Rec, "Factory.StringerFoot", IndexedTag((Prefix + "FootPlate").c_str(), Side),
                 { Start.X - DirSign * 0.04, Y, Start.Z + 0.006 }, { 0.22, 0.16, 0.012 }, "Hardware");
        AddBoxAt(Rec, "Factory.StringerHead", IndexedTag((Prefix + "HeadPlate").c_str(), Side),
                 { Start.X + DirSign * (Run + 0.03), Y, Start.Z + RiseTotal - 0.10 }, { 0.012, 0.14, 0.22 }, "Hardware");
    }

    const double TreadDepth = std::min(0.30, Going + 0.035); // ≥10 mm nosing overlap
    for (int Step = 1; Step <= Risers; ++Step)
    {
        const double XNose = Start.X + DirSign * double(Step) * Going;
        const double ZTop  = Start.Z + double(Step) * Rise;
        AddBoxAt(Rec, "Factory.StairTread", IndexedTag((Prefix + "Tread").c_str(), Step),
                 { XNose - 0.5 * TreadDepth, Start.Y, ZTop - 0.015 },
                 { TreadDepth, ClearWidth, 0.030 }, TreadChannel);
        // 40 mm serrated contrast nosing angle on the leading edge
        AddBoxAt(Rec, "Factory.TreadNosing", IndexedTag((Prefix + "Nosing").c_str(), Step),
                 { XNose - 0.020, Start.Y, ZTop + 0.002 },
                 { 0.040, ClearWidth, 0.006 }, NosingChannel);
    }

    if (RailLeft || RailRight)
    {
        for (int Side = -1; Side <= 1; Side += 2)
        {
            if ((Side < 0 && !RailLeft) || (Side > 0 && !RailRight)) continue;
            const double  Y   = Start.Y + double(Side) * (HalfW + 0.052);
            const Vector3 DA  = { Start.X, Y, Start.Z };
            const Vector3 DB  = { Start.X + DirSign * Run, Y, Start.Z + RiseTotal };
            const Vector3 TA  = DA + Vector3{ -DirSign * 0.05, 0.0, GuardH };
            const Vector3 TB  = DB + Vector3{  DirSign * 0.05, 0.0, GuardH };
            AddGuardrailRun(Rec, IndexedTag((Prefix + "Rail").c_str(), Side), DA, DB, TA, TB,
                            { 0.0, double(Side), 0.0 }, ToeBoards, RailChannel, SteelChannel, 1.35);
        }
    }
    return Run;
}

// EN ISO 14122-4 fixed vertical ladder along Z at (X, Y) facing -Y (climber on -Y side, rungs in front of wall at +Y).
void AddCagedLadderAssembly(
    SolidArcCadAccumulator& Rec,
    const std::string&   Prefix,
    Vector3              Base,
    double               ClimbH,
    double               ClearW,
    double               RungPitch,
    bool                 Cage,
    double               CageDiam,
    double               HoopPitch,
    bool                 WallBrackets,
    const char*          SteelChannel,
    const char*          RailChannel)
{
    const double HalfW = 0.5 * ClearW;
    const double TopZ  = Base.Z + ClimbH;
    const double ExtH  = 1.10; // walk-through stile extension above arrival
    for (int Side = -1; Side <= 1; Side += 2)
    {
        const double X = Base.X + double(Side) * (HalfW + 0.030);
        AddBoxMember(Rec, "Factory.LadderStile", IndexedTag((Prefix + "Stile").c_str(), Side),
                     { X, Base.Y, Base.Z }, { X, Base.Y, TopZ + ExtH }, 0.065, 0.012, { 0.0, 1.0, 0.0 }, SteelChannel);
        // Cranked walk-through grab return at arrival (500–700 mm clear exit)
        AddRoundMember(Rec, "Factory.LadderGrab", IndexedTag((Prefix + "GrabRail").c_str(), Side),
                       { X, Base.Y, TopZ + ExtH - 0.02 },
                       { Base.X + double(Side) * (HalfW + 0.030), Base.Y + 0.38, TopZ + ExtH - 0.02 },
                       0.0212, RailChannel);
    }

    const int    Spaces = std::max(2, int(std::lround(ClimbH / std::clamp(RungPitch, 0.225, 0.300))));
    const double Pitch  = ClimbH / double(Spaces);
    for (int R = 0; R <= Spaces; ++R)
    {
        const double Z = Base.Z + double(R) * Pitch;
        AddBoxMember(Rec, "Factory.LadderRung", IndexedTag((Prefix + "Rung").c_str(), R),
                     { Base.X - HalfW - 0.012, Base.Y, Z },
                     { Base.X + HalfW + 0.012, Base.Y, Z },
                     0.030, 0.030, { 0.0, 0.0, 1.0 }, "Galvanized", 0.003);
    }

    if (WallBrackets)
    {
        const int Brackets = std::max(2, int(std::ceil(ClimbH / 2.0)) + 1);
        for (int B = 0; B < Brackets; ++B)
        {
            const double Z = Base.Z + 0.25 + (ClimbH - 0.50) * double(B) / double(Brackets - 1);
            for (int Side = -1; Side <= 1; Side += 2)
            {
                const double X = Base.X + double(Side) * (HalfW + 0.030);
                AddBoxMember(Rec, "Factory.LadderBracket", IndexedTag((Prefix + "WallBracket").c_str(), B * 2 + (Side + 1) / 2),
                             { X, Base.Y, Z }, { X, Base.Y + 0.20, Z }, 0.050, 0.008, { 0.0, 0.0, 1.0 }, "Hardware");
            }
        }
    }

    if (Cage && ClimbH > 2.6)
    {
        const double ZStart = Base.Z + std::min(2.40, 0.45 * ClimbH);
        const double ZEnd   = TopZ + ExtH;
        const int    Hoops  = std::max(2, int(std::ceil((ZEnd - ZStart) / std::clamp(HoopPitch, 0.50, 1.50))));
        const double RCage  = 0.5 * std::clamp(CageDiam, 0.65, 0.85);
        const double BackY  = Base.Y - std::clamp(0.70, 0.65, 0.80); // 700 mm rung-to-back clearance
        const double CY     = BackY + RCage;
        // C-hoop: flat-bar arc opening toward the ladder wall (+Y), from X = -HalfW..+HalfW around the climber
        const double ArcHalfSpan = std::min(RCage * 0.96, HalfW + 0.06);
        const double AngMax      = std::asin(std::clamp(ArcHalfSpan / RCage, 0.2, 0.98));
        const int    ArcSegs     = 12;
        for (int HIdx = 0; HIdx <= Hoops; ++HIdx)
        {
            const double Z = ZStart + (ZEnd - ZStart) * double(HIdx) / double(Hoops);
            std::vector<Vector2> Ring;
            for (int S = 0; S < ArcSegs; ++S)
            {
                const double A0 = -HalfPiConstant - AngMax + (2.0 * AngMax) * double(S) / double(ArcSegs);
                const double A1 = -HalfPiConstant - AngMax + (2.0 * AngMax) * double(S + 1) / double(ArcSegs);
                Ring.push_back({ Base.X + RCage * std::cos(A0), CY + RCage * std::sin(A0) });
                Ring.push_back({ Base.X + RCage * std::cos(A1), CY + RCage * std::sin(A1) });
            }
            // Sweep flat-bar-equivalent hoop segments as short rounded bars joined into one visual hoop (6 segments per hoop)
            for (int S = 0; S < ArcSegs; S += 2)
            {
                AddRoundMember(Rec, "Factory.CageHoop", IndexedTag((Prefix + "Hoop").c_str(), HIdx * 8 + S / 2),
                               { Ring[static_cast<std::size_t>(S)].X, Ring[static_cast<std::size_t>(S)].Y, Z },
                               { Ring[static_cast<std::size_t>(S + 2)].X, Ring[static_cast<std::size_t>(S + 2)].Y, Z },
                               0.012, RailChannel);
            }
        }
        // 6 longitudinal straps at ≤300 mm chord pitch around the C-arc
        constexpr int Straps = 6;
        for (int S = 0; S < Straps; ++S)
        {
            const double A = -HalfPiConstant - AngMax + (2.0 * AngMax) * double(S) / double(Straps - 1);
            const double X = Base.X + RCage * std::cos(A);
            const double Y = CY + RCage * std::sin(A);
            AddBoxMember(Rec, "Factory.CageStrap", IndexedTag((Prefix + "CageStrap").c_str(), S),
                         { X, Y, ZStart }, { X, Y, ZEnd }, 0.030, 0.005, { 0.0, 1.0, 0.0 }, RailChannel);
        }
    }
}

// DIN 15401 No. 4 single forged hook + twin-cheek 2-sheave load block + 4-part wire rope falls.
// BlockTopCenter = rope deadhead / sheave top centre. Scale = 1.0 → No. 4 hook (10 t class P / 20 t class M).
void AssembleHookBlockReeving(
    SolidArcCadAccumulator& Rec,
    const std::string&   Prefix,
    Vector3              BlockTop,
    double               RopeTopZ,
    double               Scale,
    const char*          BlockChannel,
    const char*          HookChannel)
{
    const double S       = std::clamp(Scale, 0.5, 3.0);
    const double BlockW  = 0.34 * S;
    const double BlockD  = 0.15 * S;
    const double BlockH  = 0.30 * S;
    // Twin trapezoidal cheek plates in XZ, extruded in Y
    for (int Side = -1; Side <= 1; Side += 2)
    {
        const double Y = BlockTop.Y + double(Side) * 0.5 * (BlockD + 0.014 * S);
        const std::vector<Vector2> Cheek = {
            { BlockTop.X - 0.5 * BlockW, BlockTop.Z - 0.06 * S },
            { BlockTop.X + 0.5 * BlockW, BlockTop.Z - 0.06 * S },
            { BlockTop.X + 0.30 * BlockW, BlockTop.Z - BlockH },
            { BlockTop.X - 0.30 * BlockW, BlockTop.Z - BlockH },
        };
        const std::string Key = Rec.ExtrudeClosedPolyline(
            ConstructBasisXZ({ 0.0, Y + 0.007 * S, 0.0 }), Cheek, 0.0, SketchCornerShape::Chamfer, 0.014 * S,
            FeatureCombination::Separate, {}, "Factory.HookCheek");
        Rec.AssignBodyAppearance(Key, IndexedTag((Prefix + "BlockCheek").c_str(), Side), SketcherStudioMatcap, BlockChannel);
    }
    // Two sheaves inside the block (axis Y)
    for (int Side = -1; Side <= 1; Side += 2)
    {
        const double X = BlockTop.X + double(Side) * 0.16 * BlockW;
        AddRoundMember(Rec, "Factory.BlockSheave", IndexedTag((Prefix + "Sheave").c_str(), Side),
                       { X, BlockTop.Y - 0.5 * BlockD, BlockTop.Z - 0.12 * S },
                       { X, BlockTop.Y + 0.5 * BlockD, BlockTop.Z - 0.12 * S },
                       0.11 * S, "MachinedSteel");
    }
    // Crosshead + thrust bearing locknut (M42)
    AddBoxAt(Rec, "Factory.HookCrosshead", Prefix + "Crosshead",
             { BlockTop.X, BlockTop.Y, BlockTop.Z - BlockH - 0.015 * S },
             { 0.12 * S, BlockD + 0.05 * S, 0.045 * S }, "MachinedSteel");
    AddVerticalRevolve(Rec, "Factory.HookNut", Prefix + "ThrustNut",
                       { BlockTop.X, BlockTop.Y, BlockTop.Z - BlockH - 0.085 * S },
                       { { 0.0, 0.0 }, { 0.040 * S, 0.0 }, { 0.040 * S, 0.045 * S }, { 0.0, 0.045 * S } },
                       "MachinedSteel");

    // Forged J-hook contour (throat a1 = 71 mm * S, saddle width b1 = 63 mm * S) in XZ plane
    const double HookTopZ = BlockTop.Z - BlockH - 0.040 * S;
    const double Throat   = 0.071 * S;
    const double Depth    = 0.135 * S;
    const double ShankR   = 0.024 * S;
    const double SaddleX  = BlockTop.X + 0.55 * Throat;
    const double SaddleZ  = HookTopZ - Depth;
    std::vector<Vector2> HookPts;
    HookPts.push_back({ BlockTop.X - ShankR, HookTopZ });
    HookPts.push_back({ BlockTop.X + ShankR, HookTopZ });
    // Outer C curve from shank right side down around saddle to tip
    for (int K = 1; K <= 9; ++K)
    {
        const double A = HalfPiConstant - (1.65 * PiConstant) * double(K) / 9.0;
        const double R = (0.95 * Throat + ShankR) * (1.0 - 0.45 * std::max(0.0, double(K - 6) / 3.0));
        HookPts.push_back({ SaddleX + R * std::cos(A), SaddleZ + R * std::sin(A) });
    }
    // Inner C curve back from tip to shank left side
    for (int K = 8; K >= 1; --K)
    {
        const double A = HalfPiConstant - (1.50 * PiConstant) * double(K) / 9.0;
        const double R = 0.55 * Throat;
        HookPts.push_back({ SaddleX + R * std::cos(A), SaddleZ + R * std::sin(A) });
    }
    const double HookT = 0.063 * S;
    const std::string HookKey = Rec.ExtrudeClosedPolyline(
        ConstructBasisXZ({ 0.0, BlockTop.Y + 0.5 * HookT, 0.0 }), HookPts, 0.0, SketchCornerShape::Chamfer, HookT,
        FeatureCombination::Separate, {}, "Factory.ForgedHook");
    Rec.AssignBodyAppearance(HookKey, Prefix + "Din15401Hook", SketcherStudioMatcap, HookChannel);
    // Spring safety latch across throat
    AddBoxMember(Rec, "Factory.HookLatch", Prefix + "SafetyLatch",
                 { BlockTop.X + 0.02 * S, BlockTop.Y, HookTopZ - 0.030 * S },
                 { BlockTop.X + 1.18 * Throat, BlockTop.Y, HookTopZ - 0.055 * S },
                 0.012 * S, 0.006 * S, { 0.0, 1.0, 0.0 }, "Hardware");

    // 4 rope falls from drum/trolley down to sheave tangents
    if (RopeTopZ > BlockTop.Z + 0.05)
    {
        for (int SX = -1; SX <= 1; SX += 2)
        {
            for (int SY = -1; SY <= 1; SY += 2)
            {
                const double X = BlockTop.X + double(SX) * 0.24 * BlockW;
                const double Y = BlockTop.Y + double(SY) * 0.32 * BlockD;
                AddRoundMember(Rec, "Factory.WireRope", IndexedTag((Prefix + "WireRope").c_str(), (SX + 1) + (SY + 1) / 2),
                               { X, Y, BlockTop.Z - 0.08 * S }, { X, Y, RopeTopZ }, 0.008 * S, "MachinedSteel");
            }
        }
    }
}

// Double-flanged crane travel wheel with axle along X (End-truck / bogie wheel on a Y-running rail)
void AddCraneWheel(
    SolidArcCadAccumulator& Rec,
    const std::string&   Caption,
    Vector3              RailContact, // bottom of wheel tread on rail head
    double               Radius,
    double               Width,
    bool                 AxisAlongX)
{
    const Vector3 Axis  = AxisAlongX ? Vector3{ 1.0, 0.0, 0.0 } : Vector3{ 0.0, 1.0, 0.0 };
    const Vector3 Base  = RailContact + Vector3{ 0.0, 0.0, Radius } - Axis * (0.5 * Width);
    const OrthonormalBasis Plane = ConstructCustomBasis(
        Base,
        AxisAlongX ? Vector3{ 0.0, 1.0, 0.0 } : Vector3{ -1.0, 0.0, 0.0 },
        Vector3{ 0.0, 0.0, 1.0 });
    const double F = 0.12 * Width;
    const std::string Key = Rec.RevolveMeridian(
        Plane,
        {
            { 0.22 * Radius, 0.0 },
            { 1.07 * Radius, 0.0 },
            { 1.07 * Radius, F },
            { Radius, F + 0.01 },
            { Radius, Width - F - 0.01 },
            { 1.07 * Radius, Width - F },
            { 1.07 * Radius, Width },
            { 0.22 * Radius, Width },
        },
        TwoPiConstant, FeatureCombination::Separate, {}, "Factory.CraneWheel");
    Rec.AssignBodyAppearance(Key, Caption, SketcherStudioMatcap, "MachinedSteel");
}

// Small geared brake-motor: finned stator barrel + end bell + terminal box + gearbox flange
void AddGearmotor(
    SolidArcCadAccumulator& Rec,
    const std::string&   Prefix,
    Vector3              Start,
    Vector3              End,
    double               Radius,
    const char*          Channel)
{
    const Vector3 Dir = Normalize(End - Start);
    AddRoundMember(Rec, "Factory.MotorStator", Prefix + "Motor", Start, End, Radius, Channel);
    AddBoxAt(Rec, "Factory.MotorTerminalBox", Prefix + "TerminalBox",
             Lerp3(Start, End, 0.55) + Vector3{ 0.0, 0.0, Radius + 0.02 },
             { 0.75 * Length(End - Start), 1.1 * Radius, 0.06 }, "Hardware", 0.006);
    AddRoundMember(Rec, "Factory.MotorFanCowl", Prefix + "FanCowl",
                   End - Dir * 0.01, End + Dir * (0.55 * Radius), 1.06 * Radius, "Hardware");
}


//------------------------------------------------------------------------------------------------------------------------
//                                      1. DOUBLE-GIRDER OVERHEAD BRIDGE CRANE (CMAA / QD)
//------------------------------------------------------------------------------------------------------------------------

void BuildFactoryBridgeCrane(SolidArcCadAccumulator& Rec)
{
    const double Span       = std::clamp(Rec.ReadScalar("Span", 12.0), 6.0, 24.0);
    const double RailTopZ   = std::clamp(Rec.ReadScalar("RunwayHeight", 7.0), 4.0, 14.0);
    const double RunLen     = std::clamp(Rec.ReadScalar("RunwayLength", 14.0), 6.0, 30.0);
    const double GirderH    = std::clamp(Rec.ReadScalar("GirderDepth", 1.20), 0.70, 1.90);
    const double BridgeFrac = std::clamp(Rec.ReadScalar("BridgePosition", 0.0), -0.85, 0.85);
    const double TrolleyFrac= std::clamp(Rec.ReadScalar("TrolleyPosition", 0.15), -0.80, 0.80);
    const double HookDrop   = std::clamp(Rec.ReadScalar("HookDrop", 3.5), 0.5, 11.0);
    const bool   Columns    = Rec.ReadToggle("RunwayColumnsEnabled", true);
    const bool   Walkway    = Rec.ReadToggle("ServiceWalkwayEnabled", true);
    const double WalkwayW   = std::clamp(Rec.ReadScalar("WalkwayWidth", 0.80), 0.60, 1.20);
    const bool   Cab        = Rec.ReadToggle("OperatorCabEnabled", false);

    const double HalfSpan   = 0.5 * Span;
    const double RunwayH    = std::clamp(0.055 * Span, 0.55, 1.10);
    const double WheelR     = 0.25;
    const double Wheelbase  = std::clamp(0.28 * Span, 2.40, 4.20);
    const double BridgeY    = BridgeFrac * std::max(0.5, 0.5 * RunLen - 0.5 * Wheelbase - 0.6);
    const double GaugeK     = std::clamp(0.15 * Span, 1.40, 2.40);

    // ── Runway beams, P43 rails, columns & corbels ──────────────────────────────────────────────────────────────
    for (int SX = -1; SX <= 1; SX += 2)
    {
        const double X = double(SX) * HalfSpan;
        const double BeamTopZ = RailTopZ - 0.14;
        AddIBeam(Rec, "Factory.RunwayGirder", IndexedTag("RunwayGirder", SX),
                 { X, -0.5 * RunLen, BeamTopZ - 0.5 * RunwayH },
                 { X,  0.5 * RunLen, BeamTopZ - 0.5 * RunwayH },
                 RunwayH, 0.32, 0.014, 0.024, { 0.0, 0.0, 1.0 }, "StructureGrey");
        AddIBeam(Rec, "Factory.P43Rail", IndexedTag("P43RunwayRail", SX),
                 { X, -0.5 * RunLen, RailTopZ - 0.07 },
                 { X,  0.5 * RunLen, RailTopZ - 0.07 },
                 0.14, 0.07, 0.030, 0.036, { 0.0, 0.0, 1.0 }, "MachinedSteel");
        for (int SY = -1; SY <= 1; SY += 2)
        {
            // Rubber end buffer on runway stops
            AddBoxAt(Rec, "Factory.RailStop", IndexedTag("RunwayEndStop", (SX + 1) + (SY + 1) / 2),
                     { X, double(SY) * (0.5 * RunLen - 0.08), RailTopZ + 0.16 }, { 0.22, 0.16, 0.32 }, "CraneYellow");
            if (!Columns) continue;
            const double ColY = double(SY) * (0.5 * RunLen - 0.45);
            const double ColX = X + double(SX) * 0.42; // column line outboard of runway centre, corbel carries rail
            AddIBeam(Rec, "Factory.RunwayColumn", IndexedTag("RunwayColumn", (SX + 1) + (SY + 1) / 2),
                     { ColX, ColY, 0.020 - ContactSink }, { ColX, ColY, BeamTopZ + 0.02 },
                     0.42, 0.36, 0.014, 0.022, { 1.0, 0.0, 0.0 }, "StructureGrey");
            AddBoxAt(Rec, "Factory.ColumnBase", IndexedTag("ColumnBasePlate", (SX + 1) + (SY + 1) / 2),
                     { ColX, ColY, 0.010 }, { 0.62, 0.56, 0.022 }, "Hardware");
            // Corbel seat bracket under runway web
            AddBoxMember(Rec, "Factory.CorbelBrace", IndexedTag("CorbelKnee", (SX + 1) + (SY + 1) / 2),
                         { ColX, ColY, BeamTopZ - 0.75 }, { X - double(SX) * 0.10, ColY, BeamTopZ - 0.03 },
                         0.24, 0.020, { 0.0, 1.0, 0.0 }, "StructureGrey");
        }
    }

    // ── End trucks + double-flanged travel wheels + travel drives ───────────────────────────────────────────────
    const double TruckZ   = RailTopZ + WheelR + 0.24;
    const double GirderBZ = RailTopZ + WheelR + 0.50;
    const double GirderTZ = GirderBZ + GirderH;
    for (int SX = -1; SX <= 1; SX += 2)
    {
        const double X = double(SX) * HalfSpan;
        AddBoxMember(Rec, "Factory.EndTruck", IndexedTag("EndTruck", SX),
                     { X, BridgeY - 0.5 * Wheelbase - 0.40, TruckZ },
                     { X, BridgeY + 0.5 * Wheelbase + 0.40, TruckZ },
                     0.46, 0.52, { 0.0, 0.0, 1.0 }, "CraneYellow", 0.02);
        for (int SY = -1; SY <= 1; SY += 2)
        {
            const double WY = BridgeY + double(SY) * 0.5 * Wheelbase;
            AddCraneWheel(Rec, IndexedTag("BridgeTravelWheel", (SX + 1) + (SY + 1) / 2),
                          { X, WY, RailTopZ - 0.015 }, WheelR, 0.13, true);
            AddBoxAt(Rec, "Factory.TruckBuffer", IndexedTag("TruckBuffer", (SX + 1) + (SY + 1) / 2),
                     { X, BridgeY + double(SY) * (0.5 * Wheelbase + 0.48), TruckZ },
                     { 0.18, 0.18, 0.20 }, "DarkRubber", 0.03);
        }
        AddGearmotor(Rec, IndexedTag("TravelDrive", SX),
                     { X + double(SX) * 0.36, BridgeY - 0.5 * Wheelbase - 0.22, TruckZ },
                     { X + double(SX) * 0.36, BridgeY - 0.5 * Wheelbase + 0.30, TruckZ },
                     0.11, "StructureBlue");
    }

    // ── Twin welded box girders + top trolley rails ─────────────────────────────────────────────────────────────
    for (int SY = -1; SY <= 1; SY += 2)
    {
        const double GY = BridgeY + double(SY) * 0.5 * GaugeK;
        const double ZC = 0.5 * (GirderBZ + GirderTZ);
        AddBoxMember(Rec, "Factory.BoxGirder", IndexedTag("MainBoxGirder", SY),
                     { -HalfSpan - 0.12, GY, ZC }, { HalfSpan + 0.12, GY, ZC },
                     0.50, GirderH, { 0.0, 0.0, 1.0 }, "CraneYellow");
        // Girder stiffener ribs on outer web every ~2.4 m
        const int Ribs = std::max(2, int(std::ceil(Span / 2.4)));
        for (int R = 1; R < Ribs; ++R)
        {
            const double RX = -HalfSpan + Span * double(R) / double(Ribs);
            AddBoxAt(Rec, "Factory.GirderStiffener", IndexedTag("GirderStiffener", (SY + 1) * 16 + R),
                     { RX, GY + double(SY) * 0.256, ZC }, { 0.016, 0.014, GirderH - 0.06 }, "CraneYellow");
        }
        AddIBeam(Rec, "Factory.TrolleyRail", IndexedTag("TrolleyRail", SY),
                 { -HalfSpan + 0.20, GY, GirderTZ + 0.035 }, { HalfSpan - 0.20, GY, GirderTZ + 0.035 },
                 0.07, 0.06, 0.025, 0.022, { 0.0, 0.0, 1.0 }, "MachinedSteel");
    }

    // ── Service walkway with ISO 14122 guardrail & toeboard ─────────────────────────────────────────────────────
    if (Walkway)
    {
        const double OuterGY = BridgeY - 0.5 * GaugeK - 0.25;
        const double MidWY   = OuterGY - 0.5 * WalkwayW;
        AddGratingDeck(Rec, "CraneWalkway", { 0.0, MidWY, GirderTZ }, Span - 0.40, WalkwayW, "Galvanized", "StructureGrey");
        AddGuardrailRun(Rec, "CraneWalkwayRail",
                        { -0.5 * Span + 0.25, OuterGY - WalkwayW, GirderTZ },
                        {  0.5 * Span - 0.25, OuterGY - WalkwayW, GirderTZ },
                        { -0.5 * Span + 0.25, OuterGY - WalkwayW, GirderTZ + 1.10 },
                        {  0.5 * Span - 0.25, OuterGY - WalkwayW, GirderTZ + 1.10 },
                        { 0.0, -1.0, 0.0 }, true, "CraneYellow", "CraneYellow", 1.50);
        const int Brackets = std::max(2, int(std::ceil(Span / 2.4)));
        for (int B = 0; B <= Brackets; ++B)
        {
            const double BX = -0.5 * Span + 0.25 + (Span - 0.50) * double(B) / double(Brackets);
            AddBoxMember(Rec, "Factory.WalkwayBracket", IndexedTag("WalkwayBracket", B),
                         { BX, OuterGY + 0.06, GirderTZ - 0.45 },
                         { BX, OuterGY - WalkwayW + 0.04, GirderTZ - 0.03 },
                         0.06, 0.06, { 0.0, 0.0, 1.0 }, "StructureGrey");
        }
    }

    // ── Top-running crab trolley, wire-rope drum hoist & DIN 15401 hook block ──────────────────────────────────
    const double TX       = TrolleyFrac * (HalfSpan - 1.40);
    const double TrolleyZ = GirderTZ + 0.07 + 0.14;
    AddBoxAt(Rec, "Factory.CrabFrame", "CrabTrolleyFrame", { TX, BridgeY, TrolleyZ + 0.12 },
             { 1.90, GaugeK + 0.30, 0.14 }, "StructureBlue", 0.02);
    for (int SX = -1; SX <= 1; SX += 2)
    {
        for (int SY = -1; SY <= 1; SY += 2)
        {
            AddCraneWheel(Rec, IndexedTag("TrolleyWheel", (SX + 1) + (SY + 1) / 2),
                          { TX + double(SX) * 0.68, BridgeY + double(SY) * 0.5 * GaugeK, GirderTZ + 0.055 },
                          0.14, 0.09, false);
        }
    }
    const double DrumZ   = TrolleyZ + 0.52;
    const double RopeTop = DrumZ - 0.22;
    AddRoundMember(Rec, "Factory.HoistDrum", "GroovedRopeDrum",
                   { TX, BridgeY - 0.62, DrumZ }, { TX, BridgeY + 0.62, DrumZ }, 0.25, "MachinedSteel");
    AddBoxAt(Rec, "Factory.HoistGearbox", "HoistGearbox", { TX - 0.48, BridgeY, TrolleyZ + 0.42 },
             { 0.55, 0.62, 0.52 }, "StructureBlue", 0.04);
    AddGearmotor(Rec, "HoistMotor",
                 { TX + 0.42, BridgeY - 0.45, DrumZ }, { TX + 1.15, BridgeY - 0.45, DrumZ }, 0.18, "StructureBlue");

    const double BlockTopZ = std::max(1.15, RopeTop - HookDrop);
    AssembleHookBlockReeving(Rec, "Eot", { TX, BridgeY, BlockTopZ }, RopeTop, 1.55, "CraneYellow", "MachinedSteel");

    // ── Suspended glazed operator cab ───────────────────────────────────────────────────────────────────────────
    if (Cab)
    {
        const double CabX = -HalfSpan + 1.55;
        const double CabY = BridgeY + 0.5 * GaugeK + 0.95;
        const double CabTopZ = GirderBZ - 0.10;
        const double CabH = 2.10, CabW = 1.50, CabD = 1.40;
        const double CabMidZ = CabTopZ - 0.5 * CabH;
        AddBoxAt(Rec, "Factory.CabFloor", "CabFloorShell", { CabX, CabY, CabTopZ - CabH + 0.35 },
                 { CabW, CabD, 0.70 }, "CraneYellow", 0.03);
        AddBoxAt(Rec, "Factory.CabRoof", "CabRoof", { CabX, CabY, CabTopZ - 0.04 },
                 { CabW + 0.08, CabD + 0.08, 0.08 }, "CraneYellow", 0.02);
        // Four corner pillars + glazed panels
        for (int SX = -1; SX <= 1; SX += 2)
            for (int SY = -1; SY <= 1; SY += 2)
                AddBoxMember(Rec, "Factory.CabPost", IndexedTag("CabPost", (SX + 1) + (SY + 1) / 2),
                             { CabX + double(SX) * (0.5 * CabW - 0.04), CabY + double(SY) * (0.5 * CabD - 0.04), CabTopZ - CabH + 0.70 - ContactSink },
                             { CabX + double(SX) * (0.5 * CabW - 0.04), CabY + double(SY) * (0.5 * CabD - 0.04), CabTopZ - 0.06 },
                             0.07, 0.07, { 0.0, 1.0, 0.0 }, "CraneYellow");
        const double GlassZ = CabTopZ - 0.75;
        AddBoxAt(Rec, "Factory.CabGlass", "CabFrontGlass", { CabX + 0.5 * CabW - 0.02, CabY, GlassZ }, { 0.012, CabD - 0.14, 1.20 }, "GlassDark");
        AddBoxAt(Rec, "Factory.CabGlass", "CabSideGlass",  { CabX, CabY + 0.5 * CabD - 0.02, GlassZ }, { CabW - 0.14, 0.012, 1.20 }, "GlassDark");
        AddBoxAt(Rec, "Factory.CabGlass", "CabRearGlass",  { CabX - 0.5 * CabW + 0.02, CabY, GlassZ }, { 0.012, CabD - 0.14, 1.20 }, "GlassDark");
        for (int SY = -1; SY <= 1; SY += 2)
            AddBoxMember(Rec, "Factory.CabHanger", IndexedTag("CabHanger", SY),
                         { CabX, CabY + double(SY) * 0.45, CabTopZ - ContactSink },
                         { CabX, CabY + double(SY) * 0.45, GirderTZ + 0.05 },
                         0.09, 0.09, { 0.0, 1.0, 0.0 }, "StructureGrey");
        (void)CabMidZ;
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      2. FREE-STANDING PILLAR JIB CRANE (GORBEL FS300 / SPANCO)
//------------------------------------------------------------------------------------------------------------------------

void BuildFactoryJibCrane(SolidArcCadAccumulator& Rec)
{
    const double HUB       = std::clamp(Rec.ReadScalar("HeightUnderBoom", 4.20), 2.40, 6.50);
    const double Span      = std::clamp(Rec.ReadScalar("BoomSpan", 4.50), 2.00, 6.00);
    const double MastD     = std::clamp(Rec.ReadScalar("MastDiameter", 0.406), 0.25, 0.55);
    const double YawDeg    = Rec.ReadScalar("BoomYawDeg", 25.0);
    const double HoistFrac = std::clamp(Rec.ReadScalar("HoistPosition", 0.80), 0.15, 0.95);
    const double ChainDrop = std::clamp(Rec.ReadScalar("ChainDrop", 1.80), 0.30, 5.50);
    const int    Brace     = std::clamp(Rec.ReadCount("BraceStyle", 0), 0, 2);
    const double RodR      = std::clamp(Rec.ReadScalar("TieRodRadius", 0.032), 0.020, 0.060);
    const bool   Festoon   = Rec.ReadToggle("FestoonEnabled", true);

    const double MastR  = 0.5 * MastD;
    const double BoomH  = std::clamp(0.085 * Span, 0.25, 0.48);
    const double FlangeB= std::clamp(0.42 * BoomH, 0.12, 0.22);
    const double Yaw    = YawDeg * DegToRadFactor;
    const Vector3 Dir   = { std::cos(Yaw), std::sin(Yaw), 0.0 };
    const double MastTopZ = HUB + BoomH + 0.46;
    const double BaseR  = MastR + 0.52;

    // Hexagonal base plate + 12 anchor bolts + 6 radial knee gussets
    const std::string BaseKey = Rec.ExtrudeRegularPolygon(
        ConstructBasisXY({ 0.0, 0.0, 0.0 }), 0.0, 0.0, BaseR, 6, PiConstant / 6.0, 0.0, 0.045,
        FeatureCombination::Separate, {}, "Factory.JibBasePlate");
    Rec.AssignBodyAppearance(BaseKey, "HexagonalBasePlate", SketcherStudioMatcap, "CraneYellow");
    for (int B = 0; B < 12; ++B)
    {
        const double A = TwoPiConstant * double(B) / 12.0;
        AddVerticalRevolve(Rec, "Factory.AnchorBolt", IndexedTag("AnchorBoltNut", B),
                           { 0.86 * BaseR * std::cos(A), 0.86 * BaseR * std::sin(A), 0.043 },
                           { { 0.0, 0.0 }, { 0.024, 0.0 }, { 0.024, 0.038 }, { 0.0, 0.038 } }, "Hardware");
    }
    for (int G = 0; G < 6; ++G)
    {
        const double  A  = TwoPiConstant * double(G) / 6.0;
        const Vector3 Rad = { std::cos(A), std::sin(A), 0.0 };
        AddBoxMember(Rec, "Factory.MastGusset", IndexedTag("MastKneeGusset", G),
                     Rad * (MastR - ContactSink) + Vector3{ 0.0, 0.0, 0.78 },
                     Rad * (0.80 * BaseR) + Vector3{ 0.0, 0.0, 0.043 },
                     0.016, 0.22, Rad, "CraneYellow");
    }

    // Pipe mast (hollow revolve) + top Timken bearing cap & 360 collector
    AddVerticalRevolve(Rec, "Factory.JibMast", "PipeMast", { 0.0, 0.0, 0.043 - ContactSink },
                       { { MastR - 0.018, 0.0 }, { MastR, 0.0 }, { MastR, MastTopZ - 0.043 }, { MastR - 0.018, MastTopZ - 0.043 } },
                       "CraneYellow");
    AddVerticalRevolve(Rec, "Factory.JibPivot", "TopBearingCap", { 0.0, 0.0, MastTopZ - 0.02 },
                       { { 0.0, 0.0 }, { 0.62 * MastR, 0.0 }, { 0.62 * MastR, 0.16 }, { 0.0, 0.16 } }, "MachinedSteel");
    // Head / trunnion box around mast below boom
    AddBoxAt(Rec, "Factory.JibHeadBox", "TrunnionHeadBox", { 0.0, 0.0, HUB + 0.5 * BoomH },
             { MastD + 0.10, MastD + 0.10, BoomH + 0.22 }, "CraneYellow", 0.02);

    // W16 rolled I-beam boom along rotated Dir
    const Vector3 B0 = Dir * (-0.22) + Vector3{ 0.0, 0.0, HUB + 0.5 * BoomH };
    const Vector3 B1 = Dir * Span + Vector3{ 0.0, 0.0, HUB + 0.5 * BoomH };
    AddIBeam(Rec, "Factory.JibBoom", "W16BoomBeam", B0, B1, BoomH, FlangeB, 0.012, 0.018, { 0.0, 0.0, 1.0 }, "CraneYellow");
    AddBoxMember(Rec, "Factory.JibEndStop", "BoomEndStop",
                 Dir * (Span - 0.03) + Vector3{ 0.0, 0.0, HUB - 0.02 },
                 Dir * (Span - 0.03) + Vector3{ 0.0, 0.0, HUB + 0.14 },
                 FlangeB + 0.04, 0.018, { 0.0, 0.0, 1.0 }, "SignalRed");

    if (Brace == 0)
    {
        // Overhead tie-rod with clevis lugs
        AddRoundMember(Rec, "Factory.JibTieRod", "OverheadTieRod",
                       { 0.0, 0.0, MastTopZ - 0.04 },
                       Dir * (0.72 * Span) + Vector3{ 0.0, 0.0, HUB + BoomH + 0.03 },
                       RodR, "CraneYellow");
        AddBoxMember(Rec, "Factory.TieClevis", "BoomClevisLug",
                     Dir * (0.72 * Span) + Vector3{ 0.0, 0.0, HUB + BoomH - ContactSink },
                     Dir * (0.72 * Span) + Vector3{ 0.0, 0.0, HUB + BoomH + 0.12 },
                     0.06, 0.022, { 0.0, 0.0, 1.0 }, "CraneYellow");
    }
    else if (Brace == 1)
    {
        AddBoxMember(Rec, "Factory.JibUnderbrace", "UnderbraceStrut",
                     { 0.0, 0.0, 0.56 * HUB },
                     Dir * (0.48 * Span) + Vector3{ 0.0, 0.0, HUB - 0.02 },
                     0.12, 0.12, { 0.0, 0.0, 1.0 }, "CraneYellow");
    }
    else
    {
        // Cantilever haunch web stiffeners under boom root
        for (int S = -1; S <= 1; S += 2)
        {
            const Vector3 Side = { -Dir.Y * double(S) * 0.5 * (MastD + 0.06), Dir.X * double(S) * 0.5 * (MastD + 0.06), 0.0 };
            AddBoxMember(Rec, "Factory.CantileverHaunch", IndexedTag("HaunchWeb", S),
                         Side + Vector3{ 0.0, 0.0, HUB - 0.55 },
                         Side + Dir * (0.32 * Span) + Vector3{ 0.0, 0.0, HUB + 0.02 },
                         0.016, 0.24, Dir, "CraneYellow");
        }
    }

    // 4-wheel bottom-flange trolley + electric chain hoist + hook block
    const double  TS   = 0.30 + HoistFrac * (Span - 0.65);
    const Vector3 TP   = Dir * TS;
    const double  WheelZ = HUB + 0.095;
    AddBoxMember(Rec, "Factory.HoistTrolley", "ChainHoistTrolley",
                 TP + Vector3{ 0.0, 0.0, HUB + 0.06 }, TP + Vector3{ 0.0, 0.0, HUB + 0.20 },
                 FlangeB + 0.12, 0.34, { 0.0, 0.0, 1.0 }, "StructureBlue");
    for (int S = -1; S <= 1; S += 2)
    {
        const Vector3 Side = { -Dir.Y * double(S) * (0.5 * FlangeB + 0.018), Dir.X * double(S) * (0.5 * FlangeB + 0.018), 0.0 };
        for (int F = -1; F <= 1; F += 2)
        {
            const Vector3 WC = TP + Side + Dir * (double(F) * 0.10) + Vector3{ 0.0, 0.0, WheelZ };
            AddRoundMember(Rec, "Factory.JibTrolleyWheel", IndexedTag("JibTrolleyWheel", (S + 1) + (F + 1) / 2),
                           WC - Side * 0.35, WC + Side * 0.35, 0.055, "MachinedSteel");
        }
    }
    const Vector3 HoistTop = TP + Vector3{ 0.0, 0.0, HUB + 0.08 };
    const Vector3 HoistBot = TP + Vector3{ 0.0, 0.0, HUB - 0.34 };
    AddRoundMember(Rec, "Factory.ChainHoistBody", "ElectricChainHoist",
                   HoistTop - Dir * 0.22, HoistTop + Dir * 0.22, 0.16, "StructureBlue");
    AddRoundMember(Rec, "Factory.ChainHoistLower", "ChainHoistLowerBlock",
                   HoistTop + Vector3{ 0.0, 0.0, -0.06 }, HoistBot, 0.13, "CraneYellow");
    const double BlockZ = std::max(0.55, HUB - 0.36 - ChainDrop);
    AssembleHookBlockReeving(Rec, "Jib", { TP.X, TP.Y, BlockZ }, HUB - 0.36, 0.72, "CraneYellow", "MachinedSteel");

    // Festoon cable loops under top flange along boom
    if (Festoon)
    {
        const int Loops = std::max(2, int(TS / 0.65));
        for (int L = 0; L < Loops; ++L)
        {
            const double  S0 = 0.20 + (TS - 0.35) * double(L) / double(Loops);
            const Vector3 P0 = Dir * S0 + Vector3{ 0.0, 0.0, HUB + BoomH + 0.01 };
            const Vector3 P1 = Dir * (S0 + 0.28) + Vector3{ 0.0, 0.0, HUB + BoomH - 0.20 };
            const Vector3 P2 = Dir * (S0 + 0.56) + Vector3{ 0.0, 0.0, HUB + BoomH + 0.01 };
            AddRoundMember(Rec, "Factory.FestoonLoop", IndexedTag("FestoonCableA", L), P0, P1, 0.014, "DarkRubber");
            AddRoundMember(Rec, "Factory.FestoonLoop", IndexedTag("FestoonCableB", L), P1, P2, 0.014, "DarkRubber");
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      3. RAIL-MOUNTED PORTAL GANTRY CRANE
//------------------------------------------------------------------------------------------------------------------------

void BuildFactoryGantryCrane(SolidArcCadAccumulator& Rec)
{
    const double Span      = std::clamp(Rec.ReadScalar("ClearSpan", 8.0), 4.0, 20.0);
    const double Height    = std::clamp(Rec.ReadScalar("ClearHeight", 5.5), 3.0, 12.0);
    const double Overhang  = std::clamp(Rec.ReadScalar("GirderOverhang", 1.20), 0.0, 3.0);
    const double Wheelbase = std::clamp(Rec.ReadScalar("BogieWheelbase", 3.20), 2.0, 6.0);
    const double TrolleyF  = std::clamp(Rec.ReadScalar("TrolleyPosition", -0.10), -0.80, 0.80);
    const double HookDrop  = std::clamp(Rec.ReadScalar("HookDrop", 2.50), 0.5, 10.0);
    const bool   Ladder    = Rec.ReadToggle("AccessLadderEnabled", true);
    const bool   Rails     = Rec.ReadToggle("FloorRailsEnabled", true);
    const bool   CrossBrace= Rec.ReadToggle("PortalBracingEnabled", true);

    const double HalfS   = 0.5 * Span;
    const double HalfWB  = 0.5 * Wheelbase;
    const double GirderH = std::clamp(0.09 * Span, 0.60, 1.40);
    const double GaugeK  = 1.40;
    const double WheelR  = 0.22;
    const double SillZ   = 2.0 * WheelR + 0.16;

    if (Rails)
    {
        for (int SX = -1; SX <= 1; SX += 2)
        {
            AddIBeam(Rec, "Factory.GantryRail", IndexedTag("FloorCraneRail", SX),
                     { double(SX) * HalfS, -HalfWB - 1.6, 0.07 }, { double(SX) * HalfS, HalfWB + 1.6, 0.07 },
                     0.14, 0.07, 0.03, 0.035, { 0.0, 0.0, 1.0 }, "MachinedSteel");
        }
    }
    const double RailZ = Rails ? 0.125 : 0.015;

    // Four slightly battered box legs + sill bogies
    for (int SX = -1; SX <= 1; SX += 2)
    {
        const double XFoot = double(SX) * (HalfS + 0.35);
        const double XTop  = double(SX) * HalfS;
        AddBoxMember(Rec, "Factory.GantrySill", IndexedTag("SillBogieBeam", SX),
                     { double(SX) * HalfS, -HalfWB - 0.35, SillZ }, { double(SX) * HalfS, HalfWB + 0.35, SillZ },
                     0.42, 0.42, { 0.0, 0.0, 1.0 }, "CraneYellow", 0.015);
        for (int SY = -1; SY <= 1; SY += 2)
        {
            const double WY = double(SY) * HalfWB;
            AddCraneWheel(Rec, IndexedTag("GantryBogieWheel", (SX + 1) + (SY + 1) / 2),
                          { double(SX) * HalfS, WY, RailZ }, WheelR, 0.12, true);
            AddBoxMember(Rec, "Factory.GantryLeg", IndexedTag("PortalLeg", (SX + 1) + (SY + 1) / 2),
                         { XFoot, WY * 0.92, SillZ + 0.18 - ContactSink },
                         { XTop, double(SY) * 0.5 * GaugeK, Height + 0.02 },
                         0.38, 0.42, { 0.0, 1.0, 0.0 }, "CraneYellow");
            // Knee brace in portal plane
            AddBoxMember(Rec, "Factory.PortalKnee", IndexedTag("PortalKneeBrace", (SX + 1) + (SY + 1) / 2),
                         { XFoot * 0.96 + XTop * 0.04, double(SY) * 0.5 * GaugeK, Height - 1.25 },
                         { XTop - double(SX) * 1.15, double(SY) * 0.5 * GaugeK, Height - 0.02 },
                         0.20, 0.20, { 0.0, 1.0, 0.0 }, "CraneYellow");
            if (CrossBrace)
            {
                // Side X-bracing between leg pair on each side (lower panel)
                const double ZLow = SillZ + 0.35, ZHigh = std::max(ZLow + 0.5, 0.48 * Height);
                const Vector3 P00 = { XFoot, -0.92 * HalfWB, ZLow };
                const Vector3 P01 = { XFoot,  0.92 * HalfWB, ZLow };
                const Vector3 P10 = { XFoot * 0.94 + XTop * 0.06, -0.80 * HalfWB, ZHigh };
                const Vector3 P11 = { XFoot * 0.94 + XTop * 0.06,  0.80 * HalfWB, ZHigh };
                AddBoxMember(Rec, "Factory.SideLattice", IndexedTag("SideDiagA", (SX + 1) + (SY + 1) / 2),
                             SY < 0 ? P00 : P01, SY < 0 ? P11 : P10, 0.08, 0.08, { 1.0, 0.0, 0.0 }, "StructureGrey");
                if (SY > 0)
                {
                    AddBoxMember(Rec, "Factory.SideLatticeTie", IndexedTag("SideHorizTie", SX), P10, P11, 0.08, 0.08, { 0.0, 0.0, 1.0 }, "StructureGrey");
                }
            }
        }
        AddGearmotor(Rec, IndexedTag("GantryTravelDrive", SX),
                     { double(SX) * (HalfS + 0.30), -HalfWB - 0.22, SillZ },
                     { double(SX) * (HalfS + 0.30), -HalfWB + 0.30, SillZ }, 0.10, "StructureBlue");
    }

    // Twin top box girders with cantilever overhangs + trolley
    for (int SY = -1; SY <= 1; SY += 2)
    {
        const double GY = double(SY) * 0.5 * GaugeK;
        AddBoxMember(Rec, "Factory.GantryGirder", IndexedTag("GantryBoxGirder", SY),
                     { -HalfS - Overhang, GY, Height + 0.5 * GirderH },
                     {  HalfS + Overhang, GY, Height + 0.5 * GirderH },
                     0.44, GirderH, { 0.0, 0.0, 1.0 }, "CraneYellow");
        AddIBeam(Rec, "Factory.GantryTrolleyRail", IndexedTag("GantryTrolleyRail", SY),
                 { -HalfS - Overhang + 0.15, GY, Height + GirderH + 0.03 },
                 {  HalfS + Overhang - 0.15, GY, Height + GirderH + 0.03 },
                 0.06, 0.05, 0.02, 0.02, { 0.0, 0.0, 1.0 }, "MachinedSteel");
    }
    const double TX       = TrolleyF * (HalfS + 0.5 * Overhang - 0.9);
    const double DeckZ    = Height + GirderH + 0.22;
    AddBoxAt(Rec, "Factory.GantryCrab", "GantryCrabFrame", { TX, 0.0, DeckZ }, { 1.50, GaugeK + 0.26, 0.14 }, "StructureBlue", 0.02);
    AddRoundMember(Rec, "Factory.GantryDrum", "GantryHoistDrum", { TX, -0.50, DeckZ + 0.34 }, { TX, 0.50, DeckZ + 0.34 }, 0.22, "MachinedSteel");
    AddGearmotor(Rec, "GantryHoistMotor", { TX + 0.32, 0.30, DeckZ + 0.34 }, { TX + 0.95, 0.30, DeckZ + 0.34 }, 0.15, "StructureBlue");
    const double RopeTop  = DeckZ + 0.14;
    const double BlockTop = std::max(0.90, RopeTop - HookDrop);
    AssembleHookBlockReeving(Rec, "Gantry", { TX, 0.0, BlockTop }, RopeTop, 1.25, "CraneYellow", "MachinedSteel");

    if (Ladder)
    {
        AddCagedLadderAssembly(Rec, "GantryAccess", { HalfS + 0.58, -0.5 * GaugeK - 0.45, 0.0 },
                               Height + GirderH, 0.50, 0.28, Height + GirderH > 3.2, 0.75, 1.10, false,
                               "StructureGrey", "CraneYellow");
    }
}


//------------------------------------------------------------------------------------------------------------------------
//                                      4. INDUSTRIAL ACCESS STAIR (EN ISO 14122-2 / -3)
//------------------------------------------------------------------------------------------------------------------------

void BuildFactoryIndustrialStair(SolidArcCadAccumulator& Rec)
{
    const double Rise    = std::clamp(Rec.ReadScalar("TotalRise", 2.80), 1.00, 6.00);
    const double Incline = std::clamp(Rec.ReadScalar("InclineDeg", 40.0), 30.0, 45.0);
    const double Width   = std::clamp(Rec.ReadScalar("ClearWidth", 1.00), 0.60, 1.60);
    const double GuardH  = std::clamp(Rec.ReadScalar("GuardrailHeight", 1.10), 1.00, 1.20);
    const int    Sides   = std::clamp(Rec.ReadCount("RailSides", 0), 0, 3);
    const bool   Toes    = Rec.ReadToggle("ToeBoardsEnabled", true);
    const bool   Landing = Rec.ReadToggle("TopLandingEnabled", true);
    const double LandD   = std::clamp(Rec.ReadScalar("LandingDepth", 1.20), 0.80, 2.40);
    const bool   Posts   = Rec.ReadToggle("LandingSupportPosts", true);

    const bool RailL = (Sides == 0 || Sides == 2);
    const bool RailR = (Sides == 0 || Sides == 1);
    const double Run = AddStairFlight(Rec, "IsoStair", { 0.0, 0.0, 0.0 }, Width, Rise, Incline, GuardH,
                                      RailL, RailR, Toes, "StructureGrey", "Galvanized", "SafetyNosing", "CraneYellow");

    if (Landing)
    {
        const double HalfL = 0.5 * Width + 0.08;
        AddGratingDeck(Rec, "TopLanding", { Run + 0.5 * LandD, 0.0, Rise }, LandD, 2.0 * HalfL, "Galvanized", "StructureGrey");
        for (int SY = -1; SY <= 1; SY += 2)
        {
            AddChannel(Rec, "Factory.LandingChannel", IndexedTag("LandingEdgeChannel", SY),
                       { Run, double(SY) * (HalfL - 0.04), Rise - 0.11 },
                       { Run + LandD, double(SY) * (HalfL - 0.04), Rise - 0.11 },
                       0.20, 0.076, 0.008, 0.011, { 0.0, 0.0, 1.0 }, "StructureGrey");
            if ((SY < 0 && RailL) || (SY > 0 && RailR))
            {
                const double Y = double(SY) * HalfL;
                AddGuardrailRun(Rec, IndexedTag("LandingSideRail", SY),
                                { Run + 0.02, Y, Rise }, { Run + LandD, Y, Rise },
                                { Run + 0.02, Y, Rise + GuardH }, { Run + LandD, Y, Rise + GuardH },
                                { 0.0, double(SY), 0.0 }, Toes, "CraneYellow", "StructureGrey", 1.40);
            }
            if (Posts)
            {
                const double PX = Run + LandD - 0.12, PY = double(SY) * (HalfL - 0.08);
                AddBoxMember(Rec, "Factory.LandingPost", IndexedTag("LandingSupportColumn", SY),
                             { PX, PY, 0.015 - ContactSink }, { PX, PY, Rise - 0.02 },
                             0.12, 0.12, { 0.0, 1.0, 0.0 }, "StructureGrey");
                AddBoxAt(Rec, "Factory.LandingPostBase", IndexedTag("LandingColumnBasePlate", SY),
                         { PX, PY, 0.008 }, { 0.24, 0.24, 0.016 }, "Hardware");
            }
        }
        if (Sides != 3)
        {
            AddGuardrailRun(Rec, "LandingBackRail",
                            { Run + LandD, -HalfL, Rise }, { Run + LandD, HalfL, Rise },
                            { Run + LandD, -HalfL, Rise + GuardH }, { Run + LandD, HalfL, Rise + GuardH },
                            { 1.0, 0.0, 0.0 }, Toes, "CraneYellow", "StructureGrey", 1.40);
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      5. CROSSOVER STAIR BRIDGE / SERVICE PLATFORM
//------------------------------------------------------------------------------------------------------------------------

void BuildFactoryCrossoverPlatform(SolidArcCadAccumulator& Rec)
{
    const double ClearH  = std::clamp(Rec.ReadScalar("ClearanceHeight", 2.20), 1.40, 4.20);
    const double BridgeL = std::clamp(Rec.ReadScalar("BridgeSpan", 3.00), 1.00, 8.00);
    const double Width   = std::clamp(Rec.ReadScalar("DeckWidth", 1.20), 0.80, 2.00);
    const double Incline = std::clamp(Rec.ReadScalar("InclineDeg", 42.0), 30.0, 45.0);
    const bool   Toes    = Rec.ReadToggle("ToeBoardsEnabled", true);
    const bool   Bracing = Rec.ReadToggle("ColumnBracingEnabled", true);

    const double DeckZ = ClearH + 0.24;
    const double HalfW = 0.5 * Width;
    const double HalfB = 0.5 * BridgeL;
    // Opposed flights ascending inward toward the central bridge
    const int    Risers = std::clamp(int(std::lround(DeckZ / 0.195)), 2, 40);
    const double Going  = std::clamp((DeckZ / double(Risers)) / std::tan(Incline * DegToRadFactor), 0.20, 0.32);
    const double Run    = double(Risers) * Going;
    AddStairFlight(Rec, "CrossLeft",  { -(HalfB + Run), 0.0, 0.0 }, Width, DeckZ, Incline, 1.10,
                   true, true, Toes, "StructureGrey", "Galvanized", "SafetyNosing", "CraneYellow", +1.0);
    AddStairFlight(Rec, "CrossRight", {  (HalfB + Run), 0.0, 0.0 }, Width, DeckZ, Incline, 1.10,
                   true, true, Toes, "StructureGrey", "Galvanized", "SafetyNosing", "CraneYellow", -1.0);

    AddGratingDeck(Rec, "CrossBridge", { 0.0, 0.0, DeckZ }, BridgeL, Width, "Galvanized", "StructureGrey");
    for (int SY = -1; SY <= 1; SY += 2)
    {
        const double Y = double(SY) * (HalfW - 0.04);
        AddChannel(Rec, "Factory.BridgeChannel", IndexedTag("BridgeEdgeChannel", SY),
                   { -HalfB, Y, DeckZ - 0.125 }, { HalfB, Y, DeckZ - 0.125 },
                   0.23, 0.08, 0.008, 0.012, { 0.0, 0.0, 1.0 }, "StructureGrey");
        AddGuardrailRun(Rec, IndexedTag("BridgeGuardrail", SY),
                        { -HalfB, double(SY) * HalfW, DeckZ }, { HalfB, double(SY) * HalfW, DeckZ },
                        { -HalfB, double(SY) * HalfW, DeckZ + 1.10 }, { HalfB, double(SY) * HalfW, DeckZ + 1.10 },
                        { 0.0, double(SY), 0.0 }, Toes, "CraneYellow", "StructureGrey", 1.40);
        // Cross bearers under deck every ~1.2 m
        const int Bays = std::max(1, int(std::ceil(BridgeL / 1.2)));
        for (int B = 0; B <= Bays; ++B)
        {
            if (SY > 0) continue;
            const double BX = -HalfB + BridgeL * double(B) / double(Bays);
            AddBoxMember(Rec, "Factory.BridgeBearer", IndexedTag("BridgeCrossBearer", B),
                         { BX, -HalfW, DeckZ - 0.10 }, { BX, HalfW, DeckZ - 0.10 },
                         0.08, 0.12, { 0.0, 0.0, 1.0 }, "StructureGrey");
        }
    }

    // Four HSS support columns + optional face X-bracing
    for (int SX = -1; SX <= 1; SX += 2)
    {
        for (int SY = -1; SY <= 1; SY += 2)
        {
            const double CX = double(SX) * (HalfB - 0.12);
            const double CY = double(SY) * (HalfW - 0.10);
            AddBoxMember(Rec, "Factory.BridgeColumn", IndexedTag("BridgeSupportColumn", (SX + 1) + (SY + 1) / 2),
                         { CX, CY, 0.015 - ContactSink }, { CX, CY, DeckZ - 0.10 },
                         0.14, 0.14, { 0.0, 1.0, 0.0 }, "StructureGrey");
            AddBoxAt(Rec, "Factory.BridgeColBase", IndexedTag("BridgeColumnBasePlate", (SX + 1) + (SY + 1) / 2),
                     { CX, CY, 0.008 }, { 0.28, 0.28, 0.016 }, "Hardware");
        }
    }
    if (Bracing)
    {
        for (int SY = -1; SY <= 1; SY += 2)
        {
            const double CY = double(SY) * (HalfW - 0.10);
            const double X0 = -(HalfB - 0.12), X1 = (HalfB - 0.12);
            AddBoxMember(Rec, "Factory.BridgeXBrace", IndexedTag("BridgeBraceA", SY),
                         { X0, CY, 0.25 }, { X1, CY, ClearH - 0.10 }, 0.06, 0.06, { 0.0, 1.0, 0.0 }, "StructureGrey");
            AddBoxMember(Rec, "Factory.BridgeXBrace", IndexedTag("BridgeBraceB", SY),
                         { X1, CY, 0.25 }, { X0, CY, ClearH - 0.10 }, 0.06, 0.06, { 0.0, 1.0, 0.0 }, "StructureGrey");
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      6. CAGED FIXED LADDER (EN ISO 14122-4)
//------------------------------------------------------------------------------------------------------------------------

void BuildFactoryCagedLadder(SolidArcCadAccumulator& Rec)
{
    const double ClimbH  = std::clamp(Rec.ReadScalar("ClimbHeight", 6.00), 2.50, 12.00);
    const double Pitch   = std::clamp(Rec.ReadScalar("RungPitch", 0.28), 0.225, 0.30);
    const double Width   = std::clamp(Rec.ReadScalar("ClearWidth", 0.50), 0.40, 0.60);
    const bool   Cage    = Rec.ReadToggle("CageEnabled", true);
    const double CageD   = std::clamp(Rec.ReadScalar("CageDiameter", 0.75), 0.65, 0.85);
    const double HoopGap = std::clamp(Rec.ReadScalar("HoopSpacing", 1.00), 0.60, 1.50);
    const bool   Rest    = Rec.ReadToggle("RestPlatformEnabled", false);
    const double RestZ   = std::clamp(Rec.ReadScalar("RestPlatformHeight", 3.60), 2.0, 10.0);
    const bool   Gate    = Rec.ReadToggle("SelfClosingGateEnabled", true);

    AddCagedLadderAssembly(Rec, "FixedLadder", { 0.0, 0.0, 0.0 }, ClimbH, Width, Pitch,
                           Cage, CageD, HoopGap, true, "StructureGrey", "CraneYellow");

    // Arrival landing behind ladder (+Y) with side & back guardrails
    const double LandW = std::max(1.10, Width + 0.50), LandD = 0.90;
    const double LandY = 0.20 + 0.5 * LandD;
    AddGratingDeck(Rec, "ArrivalLanding", { 0.0, LandY, ClimbH }, LandW, LandD, "Galvanized", "StructureGrey");
    const double BackY = 0.20 + LandD;
    for (int SX = -1; SX <= 1; SX += 2)
    {
        const double X = double(SX) * 0.5 * LandW;
        AddGuardrailRun(Rec, IndexedTag("ArrivalSideRail", SX),
                        { X, 0.20, ClimbH }, { X, BackY, ClimbH },
                        { X, 0.20, ClimbH + 1.10 }, { X, BackY, ClimbH + 1.10 },
                        { double(SX), 0.0, 0.0 }, true, "CraneYellow", "StructureGrey", 1.20);
        // Support bracket beneath arrival deck
        AddBoxMember(Rec, "Factory.ArrivalBracket", IndexedTag("ArrivalSupport", SX),
                     { X * 0.8, 0.20, ClimbH - 0.75 }, { X * 0.9, BackY - 0.08, ClimbH - 0.03 },
                     0.07, 0.07, { 0.0, 0.0, 1.0 }, "StructureGrey");
    }
    AddGuardrailRun(Rec, "ArrivalBackRail",
                    { -0.5 * LandW, BackY, ClimbH }, { 0.5 * LandW, BackY, ClimbH },
                    { -0.5 * LandW, BackY, ClimbH + 1.10 }, { 0.5 * LandW, BackY, ClimbH + 1.10 },
                    { 0.0, 1.0, 0.0 }, true, "CraneYellow", "StructureGrey", 1.40);

    if (Rest && RestZ < ClimbH - 1.0)
    {
        // Rest platform with self-closing gate on the right side of the cage
        const double RW = 1.20, RD = 0.95;
        const double RY  = -0.45 - 0.5 * RD;
        AddGratingDeck(Rec, "RestPlatform", { 0.0, RY, RestZ }, RW, RD, "Galvanized", "StructureGrey");
        const double FrontY = -0.45 - RD;
        AddGuardrailRun(Rec, "RestFrontRail",
                        { -0.5 * RW, FrontY, RestZ }, { 0.5 * RW, FrontY, RestZ },
                        { -0.5 * RW, FrontY, RestZ + 1.10 }, { 0.5 * RW, FrontY, RestZ + 1.10 },
                        { 0.0, -1.0, 0.0 }, true, "CraneYellow", "StructureGrey", 1.20);
        AddGuardrailRun(Rec, "RestLeftRail",
                        { -0.5 * RW, FrontY, RestZ }, { -0.5 * RW, -0.45, RestZ },
                        { -0.5 * RW, FrontY, RestZ + 1.10 }, { -0.5 * RW, -0.45, RestZ + 1.10 },
                        { -1.0, 0.0, 0.0 }, true, "CraneYellow", "StructureGrey", 1.20);
        if (Gate)
        {
            AddRoundMember(Rec, "Factory.SafetyGate", "SelfClosingGateBar",
                           { 0.5 * RW, FrontY + 0.06, RestZ + 1.05 }, { 0.5 * RW, -0.45, RestZ + 1.05 }, 0.018, "SignalRed");
        }
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      7. TROUGHED BELT CONVEYOR (CEMA 3-ROLL IDLERS)
//------------------------------------------------------------------------------------------------------------------------

void BuildFactoryBeltConveyor(SolidArcCadAccumulator& Rec)
{
    const double Len      = std::clamp(Rec.ReadScalar("Length", 9.00), 3.00, 24.00);
    const double BeltW    = std::clamp(Rec.ReadScalar("BeltWidth", 0.80), 0.40, 1.60);
    const double Height   = std::clamp(Rec.ReadScalar("BeltHeight", 1.60), 0.80, 4.00);
    const double Incline  = std::clamp(Rec.ReadScalar("InclineDeg", 0.0), 0.0, 20.0);
    const int    Bays     = std::clamp(Rec.ReadCount("SupportBays", 3), 2, 6);
    const int    TroughCh = std::clamp(Rec.ReadCount("TroughAngleDeg", 2), 0, 3);
    const bool   Guard    = Rec.ReadToggle("DriveGuardEnabled", true);
    const bool   Hood     = Rec.ReadToggle("WeatherHoodEnabled", false);

    const double TroughAngles[4] = { 0.0, 20.0, 35.0, 45.0 };
    const double Trough   = TroughAngles[TroughCh] * DegToRadFactor;
    const double Slope    = std::tan(Incline * DegToRadFactor);
    const double HalfL    = 0.5 * Len;
    const double FrameY   = 0.5 * BeltW + 0.16;
    auto ZAt = [&](double X) { return Height + X * Slope; };
    const Vector3 BeltDir = Normalize({ 1.0, 0.0, Slope });
    const Vector3 BeltUp  = Normalize({ -Slope, 0.0, 1.0 });

    // Side C-channel truss + lattice struts + bottom return chord
    for (int SY = -1; SY <= 1; SY += 2)
    {
        const double Y = double(SY) * FrameY;
        AddChannel(Rec, "Factory.ConveyorChord", IndexedTag("ConveyorTopChord", SY),
                   { -HalfL, Y, ZAt(-HalfL) - 0.18 }, { HalfL, Y, ZAt(HalfL) - 0.18 },
                   0.20, 0.075, 0.008, 0.011, { 0.0, 0.0, 1.0 }, "StructureBlue");
        AddBoxMember(Rec, "Factory.ConveyorBottomChord", IndexedTag("ConveyorBottomChord", SY),
                     { -HalfL + 0.2, Y, ZAt(-HalfL + 0.2) - 0.52 }, { HalfL - 0.2, Y, ZAt(HalfL - 0.2) - 0.52 },
                     0.08, 0.08, { 0.0, 0.0, 1.0 }, "StructureBlue");
        const int Panels = std::max(2, int(std::ceil(Len / 1.2)));
        for (int P = 0; P < Panels; ++P)
        {
            const double X0 = -HalfL + 0.2 + (Len - 0.4) * double(P) / double(Panels);
            const double X1 = -HalfL + 0.2 + (Len - 0.4) * double(P + 1) / double(Panels);
            AddBoxMember(Rec, "Factory.ConveyorLattice", IndexedTag("TrussDiag", (SY + 1) * 64 + P),
                         { X0, Y, ZAt(X0) - 0.50 }, { X1, Y, ZAt(X1) - 0.10 },
                         0.045, 0.045, { 0.0, 1.0, 0.0 }, "StructureBlue");
        }
    }

    // End drums (Ø400 mm) + continuous carrying & return belt runs
    constexpr double DrumR = 0.20;
    for (int SX = -1; SX <= 1; SX += 2)
    {
        const double DX = double(SX) * (HalfL - 0.05);
        AddRoundMember(Rec, "Factory.ConveyorDrum", SX < 0 ? "TailPulley" : "HeadPulley",
                       { DX, -0.5 * BeltW - 0.04, ZAt(DX) - DrumR - 0.012 },
                       { DX,  0.5 * BeltW + 0.04, ZAt(DX) - DrumR - 0.012 },
                       DrumR, "MachinedSteel");
    }
    const double BeltHalf = HalfL - 0.05;
    AddBoxMember(Rec, "Factory.CarryingBelt", "CarryingBeltRun",
                 Vector3{ -BeltHalf, 0.0, ZAt(-BeltHalf) - 0.006 } + BeltUp * 0.0,
                 Vector3{  BeltHalf, 0.0, ZAt( BeltHalf) - 0.006 },
                 BeltW, 0.012, BeltUp, "DarkRubber");
    AddBoxMember(Rec, "Factory.ReturnBelt", "ReturnBeltRun",
                 { -BeltHalf, 0.0, ZAt(-BeltHalf) - 2.0 * DrumR - 0.018 },
                 {  BeltHalf, 0.0, ZAt( BeltHalf) - 2.0 * DrumR - 0.018 },
                 BeltW, 0.012, BeltUp, "DarkRubber");

    // CEMA 3-roll troughing idler sets + flat return idlers
    const int Sets = std::max(2, int(std::round((Len - 0.8) / 1.05)));
    for (int S = 1; S < Sets; ++S)
    {
        const double X = -HalfL + 0.4 + (Len - 0.8) * double(S) / double(Sets);
        const double Z = ZAt(X);
        AddBoxMember(Rec, "Factory.IdlerBracket", IndexedTag("IdlerCrossFrame", S),
                     { X, -FrameY + 0.02, Z - 0.10 }, { X, FrameY - 0.02, Z - 0.10 },
                     0.05, 0.06, { 0.0, 0.0, 1.0 }, "CraneYellow");
        const double RollR = 0.048;
        const double CtrW  = 0.36 * BeltW;
        const double WingL = 0.34 * BeltW;
        AddRoundMember(Rec, "Factory.IdlerRoll", IndexedTag("CentreIdler", S),
                       { X, -0.5 * CtrW, Z - RollR - 0.012 }, { X, 0.5 * CtrW, Z - RollR - 0.012 },
                       RollR, "MachinedSteel");
        for (int SY = -1; SY <= 1; SY += 2)
        {
            const Vector3 P0 = { X, double(SY) * 0.5 * CtrW, Z - RollR - 0.012 };
            const Vector3 P1 = { X, double(SY) * (0.5 * CtrW + WingL * std::cos(Trough)),
                                 Z - RollR - 0.012 + WingL * std::sin(Trough) };
            AddRoundMember(Rec, "Factory.IdlerWing", IndexedTag("WingIdler", S * 2 + (SY + 1) / 2),
                           P0, P1, RollR, "MachinedSteel");
        }
        if (S % 2 == 0)
        {
            AddRoundMember(Rec, "Factory.ReturnIdler", IndexedTag("ReturnIdler", S),
                           { X, -0.5 * BeltW, Z - 2.0 * DrumR - 0.075 }, { X, 0.5 * BeltW, Z - 2.0 * DrumR - 0.075 },
                           0.048, "MachinedSteel");
        }
    }

    // Support bents on floor
    for (int B = 0; B < Bays; ++B)
    {
        const double BX = -HalfL + 0.7 + (Len - 1.4) * double(B) / double(Bays - 1);
        const double TopZ = ZAt(BX) - 0.54;
        for (int SY = -1; SY <= 1; SY += 2)
        {
            const double LY = double(SY) * FrameY;
            AddBoxMember(Rec, "Factory.ConveyorLeg", IndexedTag("SupportLeg", B * 2 + (SY + 1) / 2),
                         { BX, LY, 0.015 - ContactSink }, { BX, LY, TopZ },
                         0.10, 0.10, { 0.0, 1.0, 0.0 }, "StructureGrey");
            AddBoxAt(Rec, "Factory.ConveyorFoot", IndexedTag("SupportFootPlate", B * 2 + (SY + 1) / 2),
                     { BX, LY, 0.008 }, { 0.22, 0.22, 0.016 }, "Hardware");
        }
        if (TopZ > 0.55)
        {
            AddBoxMember(Rec, "Factory.ConveyorBentTie", IndexedTag("BentCrossTie", B),
                         { BX, -FrameY, 0.45 * TopZ }, { BX, FrameY, 0.45 * TopZ },
                         0.07, 0.07, { 0.0, 0.0, 1.0 }, "StructureGrey");
        }
    }

    // Head-end shaft-mounted gearmotor + guard
    const double HeadZ = ZAt(HalfL - 0.05) - DrumR - 0.012;
    AddGearmotor(Rec, "ConveyorDrive",
                 { HalfL - 0.05, FrameY + 0.12, HeadZ }, { HalfL - 0.05, FrameY + 0.62, HeadZ }, 0.15, "StructureBlue");
    if (Guard)
    {
        AddBoxAt(Rec, "Factory.DriveGuard", "DriveCouplingGuard",
                 { HalfL - 0.05, 0.5 * BeltW + 0.10, HeadZ }, { 0.32, 0.22, 0.30 }, "CraneYellow", 0.03);
    }

    if (Hood)
    {
        // Half-cylindrical weather hood revolved 180° about world +X
        const double HoodR = 0.5 * BeltW + 0.28;
        const OrthonormalBasis HoodPlane = ConstructCustomBasis({ -HalfL + 0.1, 0.0, ZAt(-HalfL + 0.1) + 0.05 },
                                                                BeltUp, BeltDir);
        const double HoodLen = (Len - 0.2) / std::cos(Incline * DegToRadFactor);
        const std::string HoodKey = Rec.RevolveMeridian(
            HoodPlane,
            { { HoodR - 0.005, 0.0 }, { HoodR, 0.0 }, { HoodR, HoodLen }, { HoodR - 0.005, HoodLen } },
            PiConstant, FeatureCombination::Separate, {}, "Factory.WeatherHood");
        Rec.AssignBodyAppearance(HoodKey, "WeatherHood", SketcherStudioMatcap, "Galvanized");
    }
    (void)BeltDir;
}

//------------------------------------------------------------------------------------------------------------------------
//                                      8. BOLTED BULK STORAGE SILO (60° MASS-FLOW HOPPER)
//------------------------------------------------------------------------------------------------------------------------

void BuildFactoryStorageSilo(SolidArcCadAccumulator& Rec)
{
    const double Diam     = std::clamp(Rec.ReadScalar("Diameter", 3.00), 1.50, 6.00);
    const double CylH     = std::clamp(Rec.ReadScalar("CylinderHeight", 6.00), 2.50, 12.00);
    const double ClearH   = std::clamp(Rec.ReadScalar("GroundClearance", 1.40), 0.80, 3.00);
    const double HopperDeg= std::clamp(Rec.ReadScalar("HopperAngleDeg", 60.0), 45.0, 70.0);
    const int    Legs     = std::clamp(Rec.ReadCount("SupportLegs", 4), 4, 8);
    const bool   RoofRail = Rec.ReadToggle("RoofGuardrailEnabled", true);
    const bool   Ladder   = Rec.ReadToggle("LadderEnabled", true);
    const bool   LCage    = Rec.ReadToggle("LadderCageEnabled", true);
    const bool   Vent     = Rec.ReadToggle("RoofVentEnabled", true);

    const double R       = 0.5 * Diam;
    const double ROut    = std::clamp(0.06 * Diam, 0.12, 0.22);
    const double Wall    = 0.010;
    const double ZHop0   = ClearH + 0.28;
    const double ZHop1   = ZHop0 + (R - ROut) * std::tan(HopperDeg * DegToRadFactor);
    const double ZTop    = ZHop1 + CylH;
    const double RoofH   = R * std::tan(20.0 * DegToRadFactor);

    // Discharge slide-gate & outlet spout
    AddVerticalRevolve(Rec, "Factory.SiloOutlet", "DischargeSpout", { 0.0, 0.0, ClearH },
                       { { ROut - Wall, 0.0 }, { ROut, 0.0 }, { ROut, 0.30 }, { ROut - Wall, 0.30 } }, "MachinedSteel");
    AddBoxAt(Rec, "Factory.SlideGate", "DischargeSlideGate", { 0.0, 0.0, ClearH + 0.16 },
             { 2.6 * ROut + 0.24, 2.6 * ROut, 0.08 }, "StructureBlue", 0.01);

    // Conical hopper (double-walled closed meridian)
    const double SlantWall = Wall / std::cos(HopperDeg * DegToRadFactor);
    AddVerticalRevolve(Rec, "Factory.SiloHopper", "ConicalHopper60", { 0.0, 0.0, ZHop0 },
                       { { ROut, 0.0 }, { R, ZHop1 - ZHop0 }, { R - SlantWall, ZHop1 - ZHop0 }, { ROut - SlantWall, 0.0 } },
                       "SiloShell");

    // Cylindrical shell + ring girder + bolted course rings
    AddVerticalRevolve(Rec, "Factory.SiloShell", "CylindricalShell", { 0.0, 0.0, ZHop1 - ContactSink },
                       { { R - Wall, 0.0 }, { R, 0.0 }, { R, CylH + ContactSink }, { R - Wall, CylH + ContactSink } },
                       "SiloShell");
    AddVerticalRevolve(Rec, "Factory.SiloRingGirder", "SupportRingGirder", { 0.0, 0.0, ZHop1 - 0.30 },
                       { { R - 0.06, 0.0 }, { R + 0.10, 0.0 }, { R + 0.10, 0.32 }, { R - 0.06, 0.32 } },
                       "StructureBlue");
    const int Courses = std::max(2, int(std::round(CylH / 1.50)));
    for (int C = 1; C < Courses; ++C)
    {
        const double ZC = ZHop1 + CylH * double(C) / double(Courses);
        AddVerticalRevolve(Rec, "Factory.SiloCourseBand", IndexedTag("ShellCourseBand", C), { 0.0, 0.0, ZC - 0.025 },
                           { { R - ContactSink, 0.0 }, { R + 0.008, 0.0 }, { R + 0.008, 0.05 }, { R - ContactSink, 0.05 } },
                           "SiloTrim");
    }

    // 20° conical roof frustum cap (exact on-axis meridian) + fill nozzle + pressure-relief vent
    AddVerticalRevolve(Rec, "Factory.SiloRoof", "ConicalRoof", { 0.0, 0.0, ZTop - ContactSink },
                       { { 0.0, 0.0 }, { R + 0.02, 0.0 }, { 0.16, RoofH }, { 0.0, RoofH } },
                       "SiloTrim");
    AddVerticalRevolve(Rec, "Factory.SiloFillPipe", "RoofFillNozzle", { 0.0, 0.0, ZTop + RoofH - 0.05 },
                       { { 0.11, 0.0 }, { 0.13, 0.0 }, { 0.13, 0.42 }, { 0.11, 0.42 } }, "Galvanized");
    if (Vent)
    {
        AddVerticalRevolve(Rec, "Factory.SiloVent", "PressureReliefVent", { 0.45 * R, 0.0, ZTop + 0.55 * RoofH - 0.04 },
                           { { 0.0, 0.0 }, { 0.14, 0.0 }, { 0.14, 0.30 }, { 0.22, 0.34 }, { 0.0, 0.38 } }, "MachinedSteel");
    }

    // Support legs + radial/tangential X-bracing
    const double LegR = R + 0.04;
    for (int L = 0; L < Legs; ++L)
    {
        const double A0 = TwoPiConstant * double(L) / double(Legs);
        const double A1 = TwoPiConstant * double(L + 1) / double(Legs);
        const Vector3 P0 = { LegR * std::cos(A0), LegR * std::sin(A0), 0.0 };
        const Vector3 P1 = { LegR * std::cos(A1), LegR * std::sin(A1), 0.0 };
        AddBoxMember(Rec, "Factory.SiloLeg", IndexedTag("SiloSupportLeg", L),
                     P0 + Vector3{ 0.0, 0.0, 0.015 - ContactSink }, P0 + Vector3{ 0.0, 0.0, ZHop1 + 0.04 },
                     0.16, 0.16, { -std::sin(A0), std::cos(A0), 0.0 }, "StructureBlue");
        AddBoxAt(Rec, "Factory.SiloLegBase", IndexedTag("SiloLegBasePlate", L),
                 { P0.X, P0.Y, 0.008 }, { 0.32, 0.32, 0.016 }, "Hardware");
        const double ZB = std::min(0.55, 0.5 * ZHop1), ZT = ZHop1 - 0.15;
        if (ZT > ZB + 0.30)
        {
            AddBoxMember(Rec, "Factory.SiloXBrace", IndexedTag("SiloBraceA", L),
                         P0 + Vector3{ 0.0, 0.0, ZB }, P1 + Vector3{ 0.0, 0.0, ZT },
                         0.05, 0.05, { 0.0, 0.0, 1.0 }, "StructureBlue");
        }
    }

    if (RoofRail)
    {
        const double RR = R - 0.10;
        const OrthonormalBasis ZAxisPlane = ConstructCustomBasis({ 0.0, 0.0, 0.0 }, { 1.0, 0.0, 0.0 }, { 0.0, 0.0, 1.0 });
        for (int Level = 0; Level < 2; ++Level)
        {
            const double ZR = ZTop + (Level == 0 ? 1.10 : 0.55);
            const std::string Key = Rec.RevolveCircleSection(ZAxisPlane, RR, ZR, Level == 0 ? 0.0212 : 0.0168,
                                                             TwoPiConstant, FeatureCombination::Separate, {}, "Factory.SiloRoofRail");
            Rec.AssignBodyAppearance(Key, Level == 0 ? "RoofHandrailRing" : "RoofKneeRailRing", SketcherStudioMatcap, "CraneYellow");
        }
        const int Posts = std::max(8, Legs * 3);
        for (int PIdx = 0; PIdx < Posts; ++PIdx)
        {
            const double A = TwoPiConstant * double(PIdx) / double(Posts);
            const Vector3 PP = { RR * std::cos(A), RR * std::sin(A), ZTop - ContactSink };
            AddRoundMember(Rec, "Factory.SiloRoofPost", IndexedTag("RoofRailPost", PIdx),
                           PP, PP + Vector3{ 0.0, 0.0, 1.11 }, 0.0212, "CraneYellow");
        }
    }

    if (Ladder)
    {
        AddCagedLadderAssembly(Rec, "SiloLadder", { 0.0, -R - 0.22, 0.0 }, ZTop, 0.50, 0.28,
                               LCage, 0.75, 1.10, true, "StructureGrey", "CraneYellow");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      9. MCC SWITCHGEAR LINEUP (IEC 61439 / ABB MNS-MCC)
//------------------------------------------------------------------------------------------------------------------------

void BuildFactorySwitchgearLineup(SolidArcCadAccumulator& Rec)
{
    const int    Bays     = std::clamp(Rec.ReadCount("BayCount", 4), 2, 8);
    const double BayW     = std::clamp(Rec.ReadScalar("BayWidth", 0.60), 0.50, 1.00);
    const double Height   = std::clamp(Rec.ReadScalar("Height", 2.20), 2.00, 2.40);
    const double Depth    = std::clamp(Rec.ReadScalar("Depth", 0.60), 0.50, 1.00);
    const bool   Plinth   = Rec.ReadToggle("PlinthEnabled", true);
    const bool   Lit      = Rec.ReadToggle("StatusLampsLit", true);
    const bool   Hmi      = Rec.ReadToggle("IncomerHmiEnabled", true);
    const bool   Trunking = Rec.ReadToggle("TopCableTrunkingEnabled", false);

    const double TotalW = double(Bays) * BayW;
    const double Z0     = Plinth ? 0.10 : 0.0;
    const double FrontY = -0.5 * Depth;
    if (Plinth)
    {
        AddBoxAt(Rec, "Factory.MccPlinth", "ChannelPlinth100", { 0.0, 0.0, 0.05 - ContactSink },
                 { TotalW + 0.02, Depth, 0.10 }, "StructureGrey");
    }

    for (int B = 0; B < Bays; ++B)
    {
        const double XC  = -0.5 * TotalW + (double(B) + 0.5) * BayW;
        const double XL  = -0.5 * TotalW + double(B) * BayW;
        // Enclosure carcass (inset 18 mm behind door plane)
        AddBoxAt(Rec, "Factory.MccCarcass", IndexedTag("MccBayCarcass", B),
                 { XC, 0.008, Z0 + 0.5 * Height }, { BayW - 0.006, Depth - 0.020, Height }, "CabinetGrey", 0.004);
        // Roof lifting angle brackets (2 per bay)
        for (int S = -1; S <= 1; S += 2)
        {
            AddBoxAt(Rec, "Factory.MccLiftingAngle", IndexedTag("LiftingAngle", B * 2 + (S + 1) / 2),
                     { XC + double(S) * (0.5 * BayW - 0.08), 0.0, Z0 + Height + 0.025 },
                     { 0.04, Depth - 0.10, 0.05 }, "StructureGrey");
        }

        const bool Incomer = (B == 0 && Hmi);
        // Top segregated horizontal busbar compartment door (Form 4b)
        const double BusH = 0.26;
        AddBoxAt(Rec, "Factory.MccBusDoor", IndexedTag("BusbarCompartmentDoor", B),
                 { XC, FrontY - 0.006, Z0 + Height - 0.5 * BusH - 0.006 },
                 { BayW - 0.016, 0.018, BusH - 0.010 }, "CabinetDoor");
        // Bottom cable-entry gland door
        const double BotH = 0.20;
        AddBoxAt(Rec, "Factory.MccGlandDoor", IndexedTag("CableEntryDoor", B),
                 { XC, FrontY - 0.006, Z0 + 0.5 * BotH + 0.004 },
                 { BayW - 0.016, 0.018, BotH - 0.008 }, "CabinetDoor");
        // Right-hand 100 mm vertical wireway strip
        const double WireW = 0.10;
        AddBoxAt(Rec, "Factory.MccWireway", IndexedTag("VerticalWirewayDoor", B),
                 { XL + BayW - 0.5 * WireW - 0.008, FrontY - 0.008, Z0 + 0.5 * Height },
                 { WireW, 0.020, Height - 0.012 }, "CabinetDoor");

        if (Incomer)
        {
            const double MidH = Height - BusH - BotH - 0.024;
            const double MidZ = Z0 + BotH + 0.012 + 0.5 * MidH;
            const double DoorW = BayW - WireW - 0.024;
            const double DoorX = XL + 0.008 + 0.5 * DoorW;
            AddBoxAt(Rec, "Factory.MccIncomerDoor", "MainIncomerACBDoor",
                     { DoorX, FrontY - 0.008, MidZ }, { DoorW, 0.020, MidH }, "CabinetDoor");
            // HMI bezel + live screen
            AddBoxAt(Rec, "Factory.HmiBezel", "IncomerHmiBezel",
                     { DoorX, FrontY - 0.024, MidZ + 0.32 }, { 0.26, 0.020, 0.19 }, "Hardware", 0.008);
            AddBoxAt(Rec, "Factory.HmiScreen", "IncomerHmiScreen",
                     { DoorX, FrontY - 0.036, MidZ + 0.32 }, { 0.22, 0.004, 0.15 }, "HmiGlow");
            // ACB withdrawable handle + emergency stop mushroom on yellow collar
            AddBoxAt(Rec, "Factory.AcbHandle", "AcbRotaryHandle",
                     { DoorX, FrontY - 0.032, MidZ - 0.18 }, { 0.09, 0.035, 0.14 }, "Hardware", 0.01);
            AddRoundMember(Rec, "Factory.EstopCollar", "EstopYellowCollar",
                           { DoorX, FrontY - 0.018, MidZ - 0.45 }, { DoorX, FrontY - 0.030, MidZ - 0.45 }, 0.030, "CraneYellow");
            AddRoundMember(Rec, "Factory.EstopButton", "EstopRedMushroom",
                           { DoorX, FrontY - 0.030, MidZ - 0.45 }, { DoorX, FrontY - 0.052, MidZ - 0.45 }, 0.022, "SignalRed");
            continue;
        }

        // 6E (150 mm) / 12E (300 mm) withdrawable starter drawers
        const double MidH   = Height - BusH - BotH - 0.030;
        const int    Units  = std::clamp(int(std::lround(MidH / 0.30)), 3, 6);
        const double UnitH  = MidH / double(Units);
        const double DoorW  = BayW - WireW - 0.024;
        const double DoorX  = XL + 0.008 + 0.5 * DoorW;
        for (int U = 0; U < Units; ++U)
        {
            const double UZ = Z0 + BotH + 0.015 + (double(U) + 0.5) * UnitH;
            AddBoxAt(Rec, "Factory.MccDrawer", IndexedTag("StarterDrawerFront", B * 8 + U),
                     { DoorX, FrontY - 0.008, UZ }, { DoorW, 0.020, UnitH - 0.006 }, "DrawerFace");
            // Rotary disconnect escutcheon + handle
            const double HX = DoorX + 0.5 * DoorW - 0.09;
            AddBoxAt(Rec, "Factory.MccEscutcheon", IndexedTag("DisconnectBezel", B * 8 + U),
                     { HX, FrontY - 0.020, UZ }, { 0.065, 0.010, 0.065 }, "CraneYellow", 0.004);
            AddBoxAt(Rec, "Factory.MccHandle", IndexedTag("DisconnectGrip", B * 8 + U),
                     { HX, FrontY - 0.032, UZ }, { 0.018, 0.022, 0.052 }, "Hardware", 0.004);
            // R / Y / G pilot lamps
            const char* LampCh[3] = { Lit ? "LampRed" : "Hardware", Lit ? "LampAmber" : "Hardware", Lit ? "LampGreen" : "Hardware" };
            for (int L = 0; L < 3; ++L)
            {
                const double LX = DoorX - 0.5 * DoorW + 0.07 + double(L) * 0.05;
                AddRoundMember(Rec, "Factory.PilotLamp", IndexedTag("PilotLamp", (B * 8 + U) * 3 + L),
                               { LX, FrontY - 0.018, UZ + 0.03 }, { LX, FrontY - 0.028, UZ + 0.03 }, 0.011, LampCh[L]);
            }
        }
    }

    if (Trunking)
    {
        const double ZT = Z0 + Height + 0.05;
        AddBoxAt(Rec, "Factory.CableTrunking", "TopCableTrunking", { 0.0, 0.0, ZT + 0.12 },
                 { TotalW, 0.30, 0.24 }, "Galvanized");
        AddBoxAt(Rec, "Factory.CableTrunkingLid", "TrunkingLid", { 0.0, 0.0, ZT + 0.245 },
                 { TotalW + 0.01, 0.31, 0.012 }, "StructureGrey");
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                      10. SELECTIVE TEARDROP PALLET RACKING
//------------------------------------------------------------------------------------------------------------------------

void BuildFactoryPalletRack(SolidArcCadAccumulator& Rec)
{
    const int    Bays     = std::clamp(Rec.ReadCount("BayCount", 2), 1, 5);
    const double BayW     = std::clamp(Rec.ReadScalar("BayWidth", 2.70), 1.80, 3.60);
    const double Depth    = std::clamp(Rec.ReadScalar("RackDepth", 1.10), 0.80, 1.40);
    const int    Levels   = std::clamp(Rec.ReadCount("LevelCount", 3), 2, 5);
    const double Pitch    = std::clamp(Rec.ReadScalar("LevelPitch", 1.35), 0.80, 2.00);
    const bool   Loaded   = Rec.ReadToggle("LoadedPalletsEnabled", true);
    const int    LoadKind = std::clamp(Rec.ReadCount("LoadStyle", 0), 0, 2);
    const bool   Guards   = Rec.ReadToggle("FrameGuardsEnabled", true);

    const double TotalW = double(Bays) * BayW;
    const double HalfD  = 0.5 * Depth;

    // Upright frames (blue perforated channels + horizontal & diagonal lattice + footplates)
    for (int F = 0; F <= Bays; ++F)
    {
        const double FX = -0.5 * TotalW + double(F) * BayW;
        const double TopZ = double(Levels) * Pitch + 0.45;
        for (int SY = -1; SY <= 1; SY += 2)
        {
            const double FY = double(SY) * HalfD;
            AddChannel(Rec, "Factory.RackUpright", IndexedTag("RackUpright90", F * 2 + (SY + 1) / 2),
                       { FX, FY, 0.010 - ContactSink }, { FX, FY, TopZ },
                       0.090, 0.070, 0.006, 0.006, { 1.0, 0.0, 0.0 }, "StructureBlue");
            AddBoxAt(Rec, "Factory.RackFootplate", IndexedTag("UprightFootplate", F * 2 + (SY + 1) / 2),
                     { FX, FY, 0.005 }, { 0.16, 0.13, 0.010 }, "Hardware");
            if (Guards && (F == 0 || F == Bays) && SY < 0)
            {
                AddBoxAt(Rec, "Factory.RackGuard", IndexedTag("UprightProtector", F),
                         { FX, FY - 0.10, 0.20 }, { 0.22, 0.10, 0.40 }, "CraneYellow", 0.025);
            }
        }
        const int Panels = std::max(3, int(std::round(TopZ / 0.45)));
        for (int PIdx = 0; PIdx < Panels; ++PIdx)
        {
            const double Z0 = 0.12 + (TopZ - 0.24) * double(PIdx) / double(Panels);
            const double Z1 = 0.12 + (TopZ - 0.24) * double(PIdx + 1) / double(Panels);
            AddBoxMember(Rec, "Factory.RackHoriz", IndexedTag("FrameHorizStrut", F * 16 + PIdx),
                         { FX, -HalfD, Z0 }, { FX, HalfD, Z0 }, 0.035, 0.035, { 0.0, 0.0, 1.0 }, "StructureBlue");
            AddBoxMember(Rec, "Factory.RackDiag", IndexedTag("FrameDiagStrut", F * 16 + PIdx),
                         { FX, (PIdx % 2 == 0) ? -HalfD : HalfD, Z0 },
                         { FX, (PIdx % 2 == 0) ?  HalfD : -HalfD, Z1 },
                         0.032, 0.032, { 1.0, 0.0, 0.0 }, "StructureBlue");
        }
    }

    // Orange box beams + mesh decks + optional loaded EUR pallets
    for (int B = 0; B < Bays; ++B)
    {
        const double X0 = -0.5 * TotalW + double(B) * BayW + 0.04;
        const double X1 = -0.5 * TotalW + double(B + 1) * BayW - 0.04;
        const double CX = 0.5 * (X0 + X1);
        for (int L = 1; L <= Levels; ++L)
        {
            const double ZB = double(L) * Pitch;
            for (int SY = -1; SY <= 1; SY += 2)
            {
                const double BY = double(SY) * HalfD;
                AddBoxMember(Rec, "Factory.RackBeam", IndexedTag("BoxBeam2700", (B * 8 + L) * 2 + (SY + 1) / 2),
                             { X0, BY, ZB - 0.06 }, { X1, BY, ZB - 0.06 },
                             0.050, 0.120, { 0.0, 0.0, 1.0 }, "BeamOrange");
            }
            AddBoxAt(Rec, "Factory.RackDeck", IndexedTag("WireMeshDeck", B * 8 + L),
                     { CX, 0.0, ZB + 0.012 }, { X1 - X0 - 0.04, Depth - 0.08, 0.024 }, "Galvanized");
        }

        if (!Loaded) continue;
        for (int L = 0; L <= Levels; ++L)
        {
            const double ZDeck = (L == 0) ? 0.0 : (double(L) * Pitch + 0.024);
            for (int Slot = 0; Slot < 2; ++Slot)
            {
                const double PX = X0 + (double(Slot) + 0.5) * 0.5 * (X1 - X0);
                const int    Id = (B * 8 + L) * 2 + Slot;
                // EUR pallet 1200 (Y) x 800 (X) x 144 mm: fork-entry base + top deck boards
                AddBoxAt(Rec, "Factory.EurPalletBase", IndexedTag("PalletBlocks", Id),
                         { PX, 0.0, ZDeck + 0.050 }, { 0.78, 1.16, 0.100 }, "TimberPallet");
                AddBoxAt(Rec, "Factory.EurPalletDeck", IndexedTag("PalletDeckBoards", Id),
                         { PX, 0.0, ZDeck + 0.132 }, { 0.80, 1.20, 0.022 }, "TimberPallet");
                const double ZLoad0 = ZDeck + 0.143;
                const double LoadH  = std::min(0.95, 0.62 * Pitch);
                if (LoadKind == 0)
                {
                    // Shrink-wrapped kraft cartons
                    AddBoxAt(Rec, "Factory.PalletCartons", IndexedTag("ShrinkWrappedCartons", Id),
                             { PX, 0.0, ZLoad0 + 0.5 * LoadH }, { 0.76, 1.14, LoadH }, "CartonKraft", 0.015);
                }
                else if (LoadKind == 1)
                {
                    // Four 200 L steel drums (Ø585 x 880 mm)
                    const double DrumH = std::min(0.88, LoadH);
                    for (int DX = -1; DX <= 1; DX += 2)
                        for (int DY = -1; DY <= 1; DY += 2)
                            AddVerticalRevolve(Rec, "Factory.SteelDrum", IndexedTag("Drum200L", Id * 4 + (DX + 1) + (DY + 1) / 2),
                                               { PX + double(DX) * 0.16, double(DY) * 0.27, ZLoad0 },
                                               { { 0.0, 0.0 }, { 0.135, 0.0 }, { 0.145, 0.04 }, { 0.142, 0.5 * DrumH },
                                                 { 0.145, DrumH - 0.04 }, { 0.135, DrumH }, { 0.0, DrumH } }, "DrumBlue");
                }
                else
                {
                    // Export timber crate with dark batten frame
                    AddBoxAt(Rec, "Factory.TimberCrate", IndexedTag("ExportCrate", Id),
                             { PX, 0.0, ZLoad0 + 0.5 * LoadH }, { 0.78, 1.16, LoadH }, "TimberCrate");
                }
            }
        }
    }
}




} // namespace


//------------------------------------------------------------------------------------------------------------------------
//                                             DESCRIPTOR REGISTRY (10 GENERATORS)
//------------------------------------------------------------------------------------------------------------------------

std::vector<SketcherColourChannel> CraneChannels()
{
    return {
        ConstructSrgbColourChannel("CraneYellow",   "Safety Yellow Enamel (RAL 1007)", 0.96f, 0.73f, 0.06f, 0.25f, 0.36f),
        ConstructSrgbColourChannel("StructureGrey", "Graphite Structural Steel",       0.43f, 0.47f, 0.53f, 0.35f, 0.40f),
        ConstructSrgbColourChannel("StructureBlue", "Machinery Blue (RAL 5010)",       0.16f, 0.40f, 0.78f, 0.20f, 0.38f),
        ConstructSrgbColourChannel("MachinedSteel", "Forged / Machined Steel",         0.50f, 0.53f, 0.58f, 0.65f, 0.28f),
        ConstructSrgbColourChannel("Galvanized",    "Hot-Dip Galvanized Grating",      0.68f, 0.72f, 0.76f, 0.85f, 0.32f),
        ConstructSrgbColourChannel("DarkRubber",    "Rubber & Cable",                  0.11f, 0.11f, 0.12f, 0.00f, 0.80f),
        ConstructSrgbColourChannel("GlassDark",     "Cab Glazing / Screen Glass",      0.07f, 0.15f, 0.20f, 0.20f, 0.08f),
        ConstructSrgbColourChannel("Hardware",      "Fasteners & Base Plates",         0.50f, 0.53f, 0.57f, 0.55f, 0.32f),
        ConstructSrgbColourChannel("SignalRed",     "Safety Red",                      0.85f, 0.08f, 0.06f, 0.10f, 0.35f),
    };
}

std::vector<SketcherColourChannel> AccessChannels()
{
    return {
        ConstructSrgbColourChannel("StructureGrey", "Structural Stringers & Columns",  0.44f, 0.48f, 0.54f, 0.35f, 0.40f),
        ConstructSrgbColourChannel("Galvanized",    "Hot-Dip Galvanized Grating",      0.68f, 0.72f, 0.76f, 0.85f, 0.32f),
        ConstructSrgbColourChannel("CraneYellow",   "Safety Yellow Guardrails",        0.96f, 0.74f, 0.08f, 0.30f, 0.36f),
        ConstructSrgbColourChannel("SafetyNosing",  "Contrast Anti-Slip Nosing",       0.98f, 0.86f, 0.18f, 0.20f, 0.48f),
        ConstructSrgbColourChannel("Hardware",      "Base & Head Plates",              0.50f, 0.53f, 0.57f, 0.55f, 0.32f),
        ConstructSrgbColourChannel("SignalRed",     "Self-Closing Gate Red",           0.85f, 0.08f, 0.06f, 0.10f, 0.35f),
    };
}

std::vector<ModularComponentDescriptor> QueryFactoryEquipmentDescriptors()
{
    using namespace ModularSchema;
    std::vector<ModularComponentDescriptor> Out;
    const auto Crane  = CraneChannels();
    const auto Access = AccessChannels();

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.BridgeCrane";
        D.Caption     = "Double-Girder EOT Crane";
        D.Category    = "Factory";
        D.Summary     = "CMAA Spec 70 / QD 10-20 t top-running double box-girder overhead crane: H-column runway + P43 rails, end trucks, crab drum hoist, 4-fall DIN 15401 hook block, ISO walkway & glazed cab";
        D.Controls    = {
            Scalar("Span", "Clear span S (rail CL)", "Envelope", "m", 6.0, 24.0, 12.0, 0.5),
            Scalar("RunwayHeight", "Runway rail top height", "Envelope", "m", 4.0, 14.0, 7.0, 0.1),
            Scalar("RunwayLength", "Runway bay length", "Envelope", "m", 6.0, 30.0, 14.0, 0.5),
            Scalar("GirderDepth", "Box girder depth H", "Bridge", "m", 0.70, 1.90, 1.20, 0.05),
            Toggle("RunwayColumnsEnabled", "Runway H-columns & corbels", "Runway", true),
            Scalar("BridgePosition", "Bridge travel along runway", "Hoist & Travel", "", -0.85, 0.85, 0.0, 0.05),
            Scalar("TrolleyPosition", "Crab trolley across span", "Hoist & Travel", "", -0.80, 0.80, 0.15, 0.05),
            Scalar("HookDrop", "Hook drop below drum", "Hoist & Travel", "m", 0.50, 11.0, 3.50, 0.1),
            Toggle("ServiceWalkwayEnabled", "ISO service walkway + railing", "Access & Cab", true),
            Scalar("WalkwayWidth", "Walkway clear width", "Access & Cab", "m", 0.60, 1.20, 0.80, 0.05,
                   ModularVisibilityRule::Equals, "ServiceWalkwayEnabled", 1.0),
            Toggle("OperatorCabEnabled", "Suspended glazed operator cab", "Access & Cab", false),
        };
        D.ColourChannels   = Crane;
        D.OrbitYawRadians  = -0.78;
        D.OrbitPitchRadians = 0.24;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.JibCrane";
        D.Caption     = "Pillar Jib Crane";
        D.Category    = "Factory";
        D.Summary     = "Gorbel FS300 / Spanco 2 t 360 deg jib: hexagonal base + 12 anchors + 6 knee gussets, 406 mm pipe mast, W16 I-beam boom, tie-rod / underbrace / cantilever, chain hoist + DIN hook";
        D.Controls    = {
            Scalar("HeightUnderBoom", "Height under boom (HUB)", "Envelope", "m", 2.40, 6.50, 4.20, 0.05),
            Scalar("BoomSpan", "Boom span (mast CL to tip)", "Envelope", "m", 2.00, 6.00, 4.50, 0.10),
            Scalar("MastDiameter", "Pipe mast OD", "Envelope", "m", 0.25, 0.55, 0.406, 0.01),
            Scalar("BoomYawDeg", "Slew angle (360 deg)", "Hoist & Slew", "deg", -180.0, 180.0, 25.0, 5.0),
            Scalar("HoistPosition", "Hoist trolley along boom", "Hoist & Slew", "", 0.15, 0.95, 0.80, 0.05),
            Scalar("ChainDrop", "Hook drop below hoist", "Hoist & Slew", "m", 0.30, 5.50, 1.80, 0.05),
            Choice("BraceStyle", "Boom support style", "Structure", { "Overhead tie-rod", "Underbrace strut", "Cantilever haunch" }, 0),
            Scalar("TieRodRadius", "Tie-rod bar radius", "Structure", "m", 0.020, 0.060, 0.032, 0.002,
                   ModularVisibilityRule::Equals, "BraceStyle", 0.0),
            Toggle("FestoonEnabled", "Festoon power cable loops", "Electrification", true),
        };
        D.ColourChannels   = Crane;
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.26;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.GantryCrane";
        D.Caption     = "Portal Gantry Crane";
        D.Category    = "Factory";
        D.Summary     = "Heavy-bay portal gantry: battered box legs + knee braces + side X-lattice, 4-bogie rail sills w/ sweeps, twin cantilevered box girders, drum crab + DIN hook, caged access ladder";
        D.Controls    = {
            Scalar("ClearSpan", "Clear span between legs", "Envelope", "m", 4.0, 20.0, 8.0, 0.5),
            Scalar("ClearHeight", "Height under girders", "Envelope", "m", 3.0, 12.0, 5.5, 0.1),
            Scalar("GirderOverhang", "Cantilever overhang each end", "Envelope", "m", 0.0, 3.0, 1.20, 0.1),
            Scalar("BogieWheelbase", "Sill bogie wheelbase", "Portal & Bogies", "m", 2.0, 6.0, 3.20, 0.1),
            Toggle("FloorRailsEnabled", "Floor crane rails", "Portal & Bogies", true),
            Toggle("PortalBracingEnabled", "Side X-lattice bracing", "Portal & Bogies", true),
            Scalar("TrolleyPosition", "Crab trolley position", "Hoist", "", -0.80, 0.80, -0.10, 0.05),
            Scalar("HookDrop", "Hook drop below drum", "Hoist", "m", 0.50, 10.0, 2.50, 0.1),
            Toggle("AccessLadderEnabled", "Caged leg access ladder", "Access", true),
        };
        D.ColourChannels   = Crane;
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.24;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.IndustrialStair";
        D.Caption     = "ISO 14122 Access Stair";
        D.Category    = "Factory";
        D.Summary     = "EN ISO 14122-2/-3 steel stair: 30-45 deg pitch, C-channel stringers, 30x3 grating treads + serrated contrast nosings, 1100 mm top + knee rails (posts <=1.35 m), 100 mm toeboards, gated top landing";
        D.Controls    = {
            Scalar("TotalRise", "Total floor-to-landing rise", "Flight", "m", 1.00, 6.00, 2.80, 0.05),
            Scalar("InclineDeg", "Stair pitch (30-45 deg)", "Flight", "deg", 30.0, 45.0, 40.0, 1.0),
            Scalar("ClearWidth", "Clear tread width (>=600 mm)", "Flight", "m", 0.60, 1.60, 1.00, 0.05),
            Scalar("GuardrailHeight", "Guardrail height (>=1100 mm)", "Guardrails", "m", 1.00, 1.20, 1.10, 0.01),
            Choice("RailSides", "Flight handrail sides", "Guardrails", { "Both sides", "Right (descending)", "Left only", "None" }, 0),
            Toggle("ToeBoardsEnabled", "100 mm toeboards", "Guardrails", true),
            Toggle("TopLandingEnabled", "Top bar-grating landing", "Top Landing", true),
            Scalar("LandingDepth", "Landing depth along X", "Top Landing", "m", 0.80, 2.40, 1.20, 0.05,
                   ModularVisibilityRule::Equals, "TopLandingEnabled", 1.0),
            Toggle("LandingSupportPosts", "Landing HSS support columns", "Top Landing", true,
                   ModularVisibilityRule::Equals, "TopLandingEnabled", 1.0),
        };
        D.ColourChannels   = Access;
        D.OrbitYawRadians  = -0.95;
        D.OrbitPitchRadians = 0.30;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.CrossoverPlatform";
        D.Caption     = "Crossover Stair Bridge";
        D.Category    = "Factory";
        D.Summary     = "Opposed ISO 14122 flights + elevated bar-grating crossover deck over conveyors/pipework: HSS columns, C230 edge channels, 1100 mm perimeter guardrails + 100 mm toeboards, X-braced bents";
        D.Controls    = {
            Scalar("ClearanceHeight", "Clear height under deck", "Bridge Deck", "m", 1.40, 4.20, 2.20, 0.05),
            Scalar("BridgeSpan", "Bridge span between flights", "Bridge Deck", "m", 1.00, 8.00, 3.00, 0.10),
            Scalar("DeckWidth", "Clear deck & tread width", "Bridge Deck", "m", 0.80, 2.00, 1.20, 0.05),
            Scalar("InclineDeg", "Stair pitch (30-45 deg)", "Flights", "deg", 30.0, 45.0, 42.0, 1.0),
            Toggle("ToeBoardsEnabled", "100 mm toeboards", "Guardrails", true),
            Toggle("ColumnBracingEnabled", "Support bent X-bracing", "Substructure", true),
        };
        D.ColourChannels   = Access;
        D.OrbitYawRadians  = -0.88;
        D.OrbitPitchRadians = 0.28;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.CagedLadder";
        D.Caption     = "ISO 14122-4 Caged Ladder";
        D.Category    = "Factory";
        D.Summary     = "EN ISO 14122-4 fixed ladder: 30x30 SHS flat rungs @ 280 mm, 500 mm clear width, 1100 mm walk-through grab extensions, 750 mm C-hoops (6 straps <=300 mm) from 2.4 m, arrival deck + gated rest platform";
        D.Controls    = {
            Scalar("ClimbHeight", "Climb height to arrival", "Ladder", "m", 2.50, 12.00, 6.00, 0.10),
            Scalar("RungPitch", "Rung pitch (225-300 mm)", "Ladder", "m", 0.225, 0.30, 0.28, 0.005),
            Scalar("ClearWidth", "Clear width between stiles", "Ladder", "m", 0.40, 0.60, 0.50, 0.01),
            Toggle("CageEnabled", "Safety cage (>3 m fall)", "Safety Cage", true),
            Scalar("CageDiameter", "Hoop inside diameter", "Safety Cage", "m", 0.65, 0.85, 0.75, 0.01,
                   ModularVisibilityRule::Equals, "CageEnabled", 1.0),
            Scalar("HoopSpacing", "Hoop vertical spacing (<=1.5 m)", "Safety Cage", "m", 0.60, 1.50, 1.00, 0.05,
                   ModularVisibilityRule::Equals, "CageEnabled", 1.0),
            Toggle("RestPlatformEnabled", "Intermediate rest platform", "Rest Platform", false),
            Scalar("RestPlatformHeight", "Rest platform elevation", "Rest Platform", "m", 2.00, 10.00, 3.60, 0.10,
                   ModularVisibilityRule::Equals, "RestPlatformEnabled", 1.0),
            Toggle("SelfClosingGateEnabled", "Self-closing safety gate bar", "Rest Platform", true,
                   ModularVisibilityRule::Equals, "RestPlatformEnabled", 1.0),
        };
        D.ColourChannels   = Access;
        D.OrbitYawRadians  = -0.95;
        D.OrbitPitchRadians = 0.22;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.BeltConveyor";
        D.Caption     = "CEMA Belt Conveyor";
        D.Category    = "Factory";
        D.Summary     = "CEMA lattice-truss belt conveyor: 0/20/35/45 deg 3-roll troughing idlers + return rollers, 400 mm head/tail drums, carrying & return belt runs, shaft gearmotor + guard, 0-20 deg incline, weather hood";
        D.Controls    = {
            Scalar("Length", "Conveyor length (head to tail)", "Envelope", "m", 3.00, 24.00, 9.00, 0.25),
            Scalar("BeltWidth", "Belt width", "Envelope", "m", 0.40, 1.60, 0.80, 0.05),
            Scalar("BeltHeight", "Tail-end carrying height", "Envelope", "m", 0.80, 4.00, 1.60, 0.05),
            Scalar("InclineDeg", "Conveyor incline (0-20 deg)", "Envelope", "deg", 0.0, 20.0, 0.0, 1.0),
            Count("SupportBays", "Floor support bents", "Substructure", 2, 6, 3),
            Choice("TroughAngleDeg", "CEMA troughing angle", "Idlers & Drive", { "0 deg (flat)", "20 deg", "35 deg", "45 deg" }, 2),
            Toggle("DriveGuardEnabled", "Drive coupling guard", "Idlers & Drive", true),
            Toggle("WeatherHoodEnabled", "Galvanized weather hood", "Idlers & Drive", false),
        };
        D.ColourChannels   = Crane;
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.30;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.StorageSilo";
        D.Caption     = "Bulk Silo + Hopper";
        D.Category    = "Factory";
        D.Summary     = "Bolted vertical bulk silo: cylindrical shell w/ course bands, 45-70 deg mass-flow conical hopper + slide gate, ring girder on X-braced legs, 20 deg roof + fill/vent, torus roof railing & caged ladder";
        D.Controls    = {
            Scalar("Diameter", "Shell diameter", "Vessel", "m", 1.50, 6.00, 3.00, 0.10),
            Scalar("CylinderHeight", "Cylindrical shell height", "Vessel", "m", 2.50, 12.00, 6.00, 0.25),
            Scalar("HopperAngleDeg", "Hopper cone angle from horiz.", "Vessel", "deg", 45.0, 70.0, 60.0, 1.0),
            Scalar("GroundClearance", "Outlet ground clearance", "Substructure", "m", 0.80, 3.00, 1.40, 0.05),
            Count("SupportLegs", "Support legs (4-8)", "Substructure", 4, 8, 4),
            Toggle("RoofGuardrailEnabled", "Roof perimeter guardrail", "Access & Roof", true),
            Toggle("RoofVentEnabled", "Pressure-relief vent", "Access & Roof", true),
            Toggle("LadderEnabled", "Side fixed ladder", "Access & Roof", true),
            Toggle("LadderCageEnabled", "Ladder safety cage", "Access & Roof", true,
                   ModularVisibilityRule::Equals, "LadderEnabled", 1.0),
        };
        auto Channels = Access;
        Channels.push_back(ConstructSrgbColourChannel("SiloShell", "Epoxy Silo Shell (RAL 9002)", 0.88f, 0.89f, 0.86f, 0.35f, 0.38f));
        Channels.push_back(ConstructSrgbColourChannel("SiloTrim",  "Roof & Course Bands",         0.62f, 0.66f, 0.70f, 0.80f, 0.30f));
        Channels.push_back(ConstructSrgbColourChannel("MachinedSteel", "Outlet & Vent Hardware", 0.50f, 0.53f, 0.58f, 0.65f, 0.28f));
        D.ColourChannels   = std::move(Channels);
        D.OrbitYawRadians  = -0.95;
        D.OrbitPitchRadians = 0.24;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.SwitchgearLineup";
        D.Caption     = "MCC Switchgear Lineup";
        D.Category    = "Factory";
        D.Summary     = "ABB MNS-MCC class Form 4b motor control centre: 2200 mm bays on 100 mm plinth, segregated busbar & vertical wireway doors, 12E withdrawable starter drawers, R/Y/G pilot lamps, incomer HMI + E-stop";
        D.Controls    = {
            Count("BayCount", "Lineup bay count", "Lineup", 2, 8, 4),
            Scalar("BayWidth", "Section width", "Lineup", "m", 0.50, 1.00, 0.60, 0.05),
            Scalar("Height", "Enclosure height", "Lineup", "m", 2.00, 2.40, 2.20, 0.05),
            Scalar("Depth", "Enclosure depth", "Lineup", "m", 0.50, 1.00, 0.60, 0.05),
            Toggle("PlinthEnabled", "100 mm channel plinth", "Lineup", true),
            Toggle("IncomerHmiEnabled", "Main incomer HMI + E-stop", "Instrumentation", true),
            Toggle("StatusLampsLit", "Energized R/Y/G pilot lamps", "Instrumentation", true),
            Toggle("TopCableTrunkingEnabled", "Roof cable trunking", "Instrumentation", false),
        };
        D.ColourChannels = {
            ConstructSrgbColourChannel("CabinetGrey",  "RAL 7035 Carcass",        0.72f, 0.74f, 0.75f, 0.25f, 0.42f),
            ConstructSrgbColourChannel("CabinetDoor",  "RAL 7035 Doors",          0.78f, 0.80f, 0.80f, 0.25f, 0.38f),
            ConstructSrgbColourChannel("DrawerFace",   "Withdrawable Drawer Fronts", 0.66f, 0.69f, 0.71f, 0.30f, 0.40f),
            ConstructSrgbColourChannel("StructureGrey","Plinth & Lifting Angles", 0.22f, 0.24f, 0.27f, 0.60f, 0.42f),
            ConstructSrgbColourChannel("Hardware",     "Handles & Escutcheons",   0.08f, 0.08f, 0.09f, 0.10f, 0.50f),
            ConstructSrgbColourChannel("CraneYellow",  "Safety Yellow Bezels",    0.96f, 0.74f, 0.08f, 0.10f, 0.40f),
            ConstructSrgbColourChannel("SignalRed",    "E-Stop Mushroom",         0.85f, 0.06f, 0.05f, 0.05f, 0.32f),
            ConstructSrgbColourChannel("Galvanized",   "Cable Trunking",          0.68f, 0.72f, 0.76f, 0.85f, 0.32f),
            ConstructSrgbColourChannel("LampRed",      "Red Pilot (Lit)",         1.00f, 0.10f, 0.08f, 0.00f, 0.25f, 2.2f),
            ConstructSrgbColourChannel("LampAmber",    "Amber Pilot (Lit)",       1.00f, 0.65f, 0.05f, 0.00f, 0.25f, 2.2f),
            ConstructSrgbColourChannel("LampGreen",    "Green Pilot (Lit)",       0.10f, 1.00f, 0.25f, 0.00f, 0.25f, 2.2f),
            ConstructSrgbColourChannel("HmiGlow",      "HMI Status Screen",       0.10f, 0.75f, 0.90f, 0.00f, 0.15f, 1.4f),
        };
        D.OrbitYawRadians  = -0.72;
        D.OrbitPitchRadians = 0.22;
        Out.push_back(std::move(D));
    }

    {
        ModularComponentDescriptor D {};
        D.GeneratorId = "Factory.PalletRack";
        D.Caption     = "Heavy-Duty Pallet Rack";
        D.Category    = "Factory";
        D.Summary     = "Selective teardrop racking: 90x70 blue braced upright frames + anchored footplates, 2700 mm orange box beams + wire decks, yellow end protectors, gated EUR-1200x800 pallet loads (cartons / drums / crates)";
        D.Controls    = {
            Count("BayCount", "Rack bay count", "Rack Structure", 1, 5, 2),
            Scalar("BayWidth", "Clear beam length", "Rack Structure", "m", 1.80, 3.60, 2.70, 0.10),
            Scalar("RackDepth", "Frame depth", "Rack Structure", "m", 0.80, 1.40, 1.10, 0.05),
            Count("LevelCount", "Beam levels above floor", "Rack Structure", 2, 5, 3),
            Scalar("LevelPitch", "Beam level pitch", "Rack Structure", "m", 0.80, 2.00, 1.35, 0.05),
            Toggle("FrameGuardsEnabled", "Yellow upright protectors", "Rack Structure", true),
            Toggle("LoadedPalletsEnabled", "Load EUR pallets", "Pallet Loads", true),
            Choice("LoadStyle", "Pallet load type", "Pallet Loads", { "Shrink-wrapped cartons", "200 L steel drums", "Export timber crates" }, 0,
                   ModularVisibilityRule::Equals, "LoadedPalletsEnabled", 1.0),
        };
        D.ColourChannels = {
            ConstructSrgbColourChannel("StructureBlue", "RAL 5010 Upright Frames", 0.16f, 0.40f, 0.80f, 0.20f, 0.38f),
            ConstructSrgbColourChannel("BeamOrange",    "Safety Orange Box Beams", 0.95f, 0.40f, 0.05f, 0.30f, 0.38f),
            ConstructSrgbColourChannel("Galvanized",    "Wire-Mesh Decks",         0.66f, 0.70f, 0.74f, 0.85f, 0.32f),
            ConstructSrgbColourChannel("CraneYellow",   "Upright Protectors",      0.96f, 0.74f, 0.08f, 0.25f, 0.38f),
            ConstructSrgbColourChannel("Hardware",      "Anchored Footplates",     0.50f, 0.53f, 0.57f, 0.55f, 0.32f),
            ConstructSrgbColourChannel("TimberPallet",  "EUR Pine Pallets",        0.74f, 0.56f, 0.35f, 0.00f, 0.75f),
            ConstructSrgbColourChannel("CartonKraft",   "Wrapped Kraft Cartons",   0.66f, 0.50f, 0.32f, 0.00f, 0.65f),
            ConstructSrgbColourChannel("DrumBlue",      "200 L Steel Drums",       0.12f, 0.32f, 0.68f, 0.55f, 0.32f),
            ConstructSrgbColourChannel("TimberCrate",   "Export Timber Crates",    0.80f, 0.66f, 0.46f, 0.00f, 0.72f),
        };
        D.OrbitYawRadians  = -0.85;
        D.OrbitPitchRadians = 0.26;
        Out.push_back(std::move(D));
    }

    return Out;
}

void PopulateFactoryEquipmentDocument(SketcherDocument& Document, std::string& OutDiagnostic)
{
    SolidArcCadAccumulator Rec { Document, OutDiagnostic, true };
    const std::string_view Id = Document.Modular.GeneratorId;
    if (Id == "Factory.BridgeCrane")            BuildFactoryBridgeCrane(Rec);
    else if (Id == "Factory.JibCrane")          BuildFactoryJibCrane(Rec);
    else if (Id == "Factory.GantryCrane")       BuildFactoryGantryCrane(Rec);
    else if (Id == "Factory.IndustrialStair")   BuildFactoryIndustrialStair(Rec);
    else if (Id == "Factory.CrossoverPlatform") BuildFactoryCrossoverPlatform(Rec);
    else if (Id == "Factory.CagedLadder")       BuildFactoryCagedLadder(Rec);
    else if (Id == "Factory.BeltConveyor")      BuildFactoryBeltConveyor(Rec);
    else if (Id == "Factory.StorageSilo")       BuildFactoryStorageSilo(Rec);
    else if (Id == "Factory.SwitchgearLineup")  BuildFactorySwitchgearLineup(Rec);
    else if (Id == "Factory.PalletRack")        BuildFactoryPalletRack(Rec);
    else OutDiagnostic = "Unknown factory equipment generator: " + std::string(Id);
}


} // namespace Frontier::Workspaces::Sketcher

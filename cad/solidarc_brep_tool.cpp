// SolidArc C++20 Parametric B-rep CLI driver for Frontier aircraft CAD.
// Uses SolidArc's native kernel (`FitSpaceCurve`, `LoftSectionSheet`, `CutBody`,
// `ArrangeProfileLoops`, `TessellateBody`, `EvaluateSurfaceNormal`) to loft a smooth
// NURBS fuselage shell, project & slice rounded-corner window/door profiles into exact
// separate `Outside` (aperture-cut skin) and `Inside` (cutout glass/panel) bodies, and
// emit watertight-ready tessellated sheets with exact analytical outward NURBS normals.

#include "Engine/GeometrySpace/Parametric/Feature/BodyCut.h"
#include "Engine/GeometrySpace/Parametric/Geometry/SurfaceGeometry.h"
#include "Engine/GeometrySpace/Parametric/Sketch/SketchProfile.h"
#include "Engine/GeometrySpace/Parametric/Surfacing/CurveFitting.h"
#include "Engine/GeometrySpace/Parametric/Surfacing/SectionLoft.h"
#include "Engine/GeometrySpace/Parametric/Tessellation/BodyTessellation.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

using namespace Frontier::GeometrySpace::Parametric;

static constexpr double kPi = 3.14159265358979323846;

static SketchProfile makeRoundedPolyProfile(const std::vector<Vector2>& rawPts, double cornerR) {
    // Ensure CCW winding in 2D sketch plane
    std::vector<Vector2> pts = rawPts;
    double area2 = 0.0;
    for (size_t i = 0; i < pts.size(); ++i) {
        const Vector2& a = pts[i];
        const Vector2& b = pts[(i + 1) % pts.size()];
        area2 += a.X * b.Y - b.X * a.Y;
    }
    if (area2 < 0.0) std::reverse(pts.begin(), pts.end());

    const int n = static_cast<int>(pts.size());
    struct Corner {
        Vector2 pIn{}, pOut{}, ctr{};
        double a0 = 0.0, sweep = 0.0, rad = 0.0;
        bool hasArc = false;
    };
    std::vector<Corner> cs(n);
    for (int i = 0; i < n; ++i) {
        const Vector2 prev = pts[(i + n - 1) % n];
        const Vector2 cur  = pts[i];
        const Vector2 next = pts[(i + 1) % n];
        const Vector2 d1   = prev - cur;
        const Vector2 d2   = next - cur;
        const double l1    = Length(d1);
        const double l2    = Length(d2);
        if (l1 < 1e-6 || l2 < 1e-6) {
            cs[i].pIn = cs[i].pOut = cur;
            continue;
        }
        const Vector2 u1 = d1 * (1.0 / l1);
        const Vector2 u2 = d2 * (1.0 / l2);
        const double ang = std::acos(std::clamp(Dot(u1, u2), -1.0, 1.0));
        const double half = ang * 0.5;
        if (cornerR > 1e-4 && ang > 0.12 && ang < kPi - 0.06) {
            double t = cornerR / std::max(1e-4, std::tan(half));
            const double tMax = std::min(l1, l2) * 0.44;
            if (t > tMax) t = tMax;
            const double rad = t * std::tan(half);
            cs[i].pIn  = cur + u1 * t;
            cs[i].pOut = cur + u2 * t;
            if (rad > 2e-4) {
                const Vector2 bis = Normalize(u1 + u2);
                const double dist = rad / std::sin(half);
                cs[i].ctr = cur + bis * dist;
                cs[i].a0  = std::atan2(cs[i].pIn.Y - cs[i].ctr.Y, cs[i].pIn.X - cs[i].ctr.X);
                const double a1 = std::atan2(cs[i].pOut.Y - cs[i].ctr.Y, cs[i].pOut.X - cs[i].ctr.X);
                double sw = a1 - cs[i].a0;
                while (sw <= -kPi) sw += 2.0 * kPi;
                while (sw > kPi)   sw -= 2.0 * kPi;
                cs[i].sweep  = sw;
                cs[i].rad    = rad;
                cs[i].hasArc = true;
            }
        } else {
            cs[i].pIn = cs[i].pOut = cur;
        }
    }

    SketchProfile prof;
    ProfileLoop loop;
    double maxR = 1.0;
    for (int i = 0; i < n; ++i) {
        if (cs[i].hasArc && std::abs(cs[i].sweep) > 1e-4) {
            ProfileSegment seg;
            seg.Kind       = ProfileSegmentCategory::Arc;
            seg.Start      = cs[i].pIn;
            seg.End        = cs[i].pOut;
            seg.Centre     = cs[i].ctr;
            seg.Radius     = cs[i].rad;
            seg.StartAngle = cs[i].a0;
            seg.Sweep      = cs[i].sweep;
            seg.Name       = "A" + std::to_string(i);
            loop.Segments.push_back(seg);
        }
        const Vector2 a = cs[i].pOut;
        const Vector2 b = cs[(i + 1) % n].pIn;
        if (Distance(a, b) > 2e-5) {
            ProfileSegment seg;
            seg.Kind  = ProfileSegmentCategory::Line;
            seg.Start = a;
            seg.End   = b;
            seg.Name  = "L" + std::to_string(i);
            loop.Segments.push_back(seg);
        }
        maxR = std::max(maxR, Length(pts[i]));
    }
    prof.Loops.push_back(loop);
    prof.Scale = maxR;
    ArrangeProfileLoops(prof);
    return prof;
}

static bool emitMesh(
    FILE* out,
    const std::string& tag,
    const ModelPartition& P,
    BodyToken body,
    const SurfaceGeometry& surf,
    double sag,
    double xRefMin,
    double xRefMax,
    double cyMin,
    double cyMax,
    bool clampSymY0
) {
    TessellationSettings ts;
    ts.Sag             = sag;
    ts.EdgeLengthRatio = 0.055;
    const auto tm = TessellateBody(P, body, ts);
    if (!tm.Refusal.empty()) {
        std::fprintf(stderr, "Tessellate(%s) FAIL: %s\n", tag.c_str(), tm.Refusal.c_str());
        return false;
    }
    const auto& cx = tm.Complex;
    const size_t nv = cx.Positions.size();
    const size_t nt = cx.Triangles.size();

    // Compute exact analytical NURBS surface normal at every vertex via TriangleCharts
    std::vector<Vector3> nSum(nv, {0.0, 0.0, 0.0});
    for (size_t ti = 0; ti < nt; ++ti) {
        const auto& tri = cx.Triangles[ti];
        const auto& ch  = cx.TriangleCharts[ti];
        for (int c = 0; c < 3; ++c) {
            Vector3 n = EvaluateSurfaceNormal(surf, ch[c]);
            if (Length(n) > 1e-10) {
                n = Normalize(n);
                nSum[tri[c]] = nSum[tri[c]] + n;
            }
        }
    }

    auto interpCy = [&](double x) {
        if (std::abs(xRefMax - xRefMin) < 1e-9) return 0.5 * (cyMin + cyMax);
        const double t = std::clamp((x - xRefMin) / (xRefMax - xRefMin), 0.0, 1.0);
        return cyMin + (cyMax - cyMin) * t;
    };

    // Determine consistent global sign of NURBS normal relative to outward radial direction
    double radVote = 0.0;
    for (size_t vi = 0; vi < nv; ++vi) {
        if (Length(nSum[vi]) < 1e-8) continue;
        const Vector3& p = cx.Positions[vi];
        const Vector3 rad = {0.0, p.Y, p.Z - interpCy(p.X)};
        radVote += Dot(Normalize(nSum[vi]), rad);
    }
    const double nSign = (radVote < 0.0) ? -1.0 : 1.0;

    std::vector<Vector3> norms(nv);
    for (size_t vi = 0; vi < nv; ++vi) {
        Vector3 n = (Length(nSum[vi]) > 1e-8) ? (Normalize(nSum[vi]) * nSign) : Normalize({0.0, cx.Positions[vi].Y, cx.Positions[vi].Z - interpCy(cx.Positions[vi].X)});
        if (clampSymY0 && std::abs(cx.Positions[vi].Y) < 2.0e-3) {
            n.Y = 0.0;
            n = (Length(n) > 1e-8) ? Normalize(n) : Vector3{0.0, 0.0, 1.0};
        }
        norms[vi] = n;
    }

    // Write mesh with guaranteed outward-CCW triangle winding
    std::fprintf(out, "MESH %s %zu %zu\n", tag.c_str(), nv, nt);
    for (size_t vi = 0; vi < nv; ++vi) {
        Vector3 p = cx.Positions[vi];
        if (clampSymY0 && std::abs(p.Y) < 2.0e-3) p.Y = 0.0;
        const Vector3& n = norms[vi];
        std::fprintf(out, "%.7f %.7f %.7f %.6f %.6f %.6f\n", p.X, p.Y, p.Z, n.X, n.Y, n.Z);
    }
    for (size_t ti = 0; ti < nt; ++ti) {
        int a = cx.Triangles[ti][0];
        int b = cx.Triangles[ti][1];
        int c = cx.Triangles[ti][2];
        const Vector3 fn = Cross(cx.Positions[b] - cx.Positions[a], cx.Positions[c] - cx.Positions[a]);
        const Vector3 avgN = norms[a] + norms[b] + norms[c];
        if (Dot(fn, avgN) < 0.0) std::swap(b, c);
        std::fprintf(out, "%d %d %d\n", a, b, c);
    }
    return true;
}

int main(int argc, char** argv) {
    if (argc < 3) {
        std::fprintf(stderr, "Usage: %s <spec.txt> <out.txt>\n", argv[0]);
        return 2;
    }
    std::ifstream in(argv[1]);
    if (!in) {
        std::fprintf(stderr, "Cannot open %s\n", argv[1]);
        return 2;
    }

    struct CutSpec {
        std::string name;
        Vector3 origin{}, normal{}, refX{};
        double cornerR = 0.05;
        std::vector<Vector2> pts;
    };

    int nU = 0, nV = 0;
    double sag = 0.008;
    double cyMin = 2.0, cyMax = 1.8;
    bool clampSymY0 = true;
    std::vector<std::vector<Vector3>> stations;
    std::vector<CutSpec> cuts;

    std::string tok;
    while (in >> tok) {
        if (tok == "PARAMS") {
            int symFlag = 1;
            in >> sag >> cyMin >> cyMax >> symFlag;
            clampSymY0 = (symFlag != 0);
        } else if (tok == "STATIONS") {
            in >> nU >> nV;
            stations.assign(nU, std::vector<Vector3>(nV));
            for (int iu = 0; iu < nU; ++iu) {
                for (int iv = 0; iv < nV; ++iv) {
                    in >> stations[iu][iv].X >> stations[iu][iv].Y >> stations[iu][iv].Z;
                }
            }
        } else if (tok == "CUT") {
            CutSpec cs;
            int np = 0;
            in >> cs.name
               >> cs.origin.X >> cs.origin.Y >> cs.origin.Z
               >> cs.normal.X >> cs.normal.Y >> cs.normal.Z
               >> cs.refX.X   >> cs.refX.Y   >> cs.refX.Z
               >> cs.cornerR  >> np;
            cs.pts.resize(np);
            for (int i = 0; i < np; ++i) in >> cs.pts[i].X >> cs.pts[i].Y;
            cuts.push_back(std::move(cs));
        }
    }

    if (nU < 2 || nV < 2) {
        std::fprintf(stderr, "Invalid STATIONS\n");
        return 3;
    }

    ModelPartition P;
    std::vector<NurbsCurve> curves;
    curves.reserve(nU);
    for (int iu = 0; iu < nU; ++iu) {
        CurveFitSettings fs;
        fs.Tolerance = 1.0e-3;
        fs.Degree    = 3;
        fs.Fairing   = 1.0e-6;
        auto fo = FitSpaceCurve(stations[iu], fs);
        if (!fo.Refusal.empty()) {
            std::fprintf(stderr, "FitSpaceCurve station %d FAIL: %s\n", iu, fo.Refusal.c_str());
            return 4;
        }
        curves.push_back(std::move(fo.Curve));
    }

    LoftSettings ls;
    ls.DegreeAcross = std::min(3, nU - 1);
    auto lo = LoftSectionSheet(P, curves, ls);
    if (!lo.Loft.Refusal.empty() || !lo.Sheet.Refusal.empty()) {
        std::fprintf(stderr, "LoftSectionSheet FAIL: %s | %s\n", lo.Loft.Refusal.c_str(), lo.Sheet.Refusal.c_str());
        return 5;
    }

    const SurfaceGeometry surf = lo.Loft.Surface;
    BodyToken outerSheet = lo.Sheet.Body;
    std::vector<std::pair<std::string, BodyToken>> insideBodies;

    for (const auto& cs : cuts) {
        SketchProfile prof = makeRoundedPolyProfile(cs.pts, cs.cornerR);
        if (!prof.Refusal.empty()) {
            // Retry with sharp corners if fillet rounding was refused
            prof = makeRoundedPolyProfile(cs.pts, 0.0);
        }
        if (!prof.Refusal.empty()) {
            std::fprintf(stderr, "Profile(%s) FAIL: %s\n", cs.name.c_str(), prof.Refusal.c_str());
            return 6;
        }
        const OrthonormalBasis plane = ConstructFrame(cs.origin, cs.normal, cs.refX);
        auto cut = CutBody(P, outerSheet, prof, plane);
        if (!cut.Refusal.empty() || !cut.Outside.Refusal.empty()) {
            // Retry with slightly smaller corner radius (handles grazing NURBS inflection arcs)
            SketchProfile prof2 = makeRoundedPolyProfile(cs.pts, cs.cornerR * 0.5);
            cut = CutBody(P, outerSheet, prof2, plane);
        }
        if (!cut.Refusal.empty() || !cut.Outside.Refusal.empty()) {
            std::fprintf(stderr, "CutBody(%s) WARN/FAIL: %s | out=%s\n",
                         cs.name.c_str(), cut.Refusal.c_str(), cut.Outside.Refusal.c_str());
            return 7;
        }
        outerSheet = cut.Outside.Body;
        if (cut.Inside.Refusal.empty() && cut.Inside.Faces > 0) {
            insideBodies.emplace_back(cs.name, cut.Inside.Body);
        }
    }

    FILE* out = std::fopen(argv[2], "w");
    if (!out) {
        std::fprintf(stderr, "Cannot open output %s\n", argv[2]);
        return 8;
    }
    const double xMin = stations.front().front().X;
    const double xMax = stations.back().front().X;

    if (!emitMesh(out, "OUTSIDE", P, outerSheet, surf, sag, xMin, xMax, cyMin, cyMax, clampSymY0)) {
        std::fclose(out);
        return 9;
    }
    for (const auto& [name, ib] : insideBodies) {
        if (!emitMesh(out, "INSIDE_" + name, P, ib, surf, sag, xMin, xMax, cyMin, cyMax, clampSymY0)) {
            std::fclose(out);
            return 10;
        }
    }
    std::fprintf(out, "END\n");
    std::fclose(out);
    return 0;
}

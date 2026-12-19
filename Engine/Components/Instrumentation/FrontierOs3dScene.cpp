/*============================================================================================================================================
                                                       FRONTIEROS3DSCENE.CPP
============================================================================================================================================*/
// 🧩 3D ControlVehicle Studio / X-Ray / Night-Lighting Renderer + 8-Scene FrontierOS Screensaver Renderer

#include "Engine/Components/Instrumentation/FrontierOs3dScene.h"

#include "Engine/Components/Instrumentation/FrontierOsScreensaverSim.inl"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <fstream>

namespace Frontier::Components::Instrumentation::FrontierOs
{
namespace
{

constexpr float kPi = 3.14159265358979323846f;

enum PartId : uint32_t
{
    PART_BODY       = 0u,
    PART_GLASS      = 1u,
    PART_ROOF       = 2u,
    PART_ACCENT     = 3u,
    PART_TIRE       = 4u,
    PART_RIM        = 5u,
    PART_CALIPER    = 6u,
    PART_HEADLIGHT  = 7u,
    PART_TAILLIGHT  = 8u,
    PART_ENGINE     = 9u,
    PART_GEARBOX    = 10u,
    PART_DRIVESHAFT = 11u,
    PART_DIFF       = 12u,
    PART_AXLE       = 13u,
    PART_SUSPENSION = 14u,
    PART_DISC       = 15u,
    PART_WING       = 16u,
    PART_CHASSIS    = 17u,
    PART_COOLING    = 18u,
    PART_EXHAUST    = 19u,
};

[[nodiscard]] inline uint32_t ReadU32Le(const uint8_t* P) noexcept
{
    return static_cast<uint32_t>(P[0]) |
           (static_cast<uint32_t>(P[1]) << 8u) |
           (static_cast<uint32_t>(P[2]) << 16u) |
           (static_cast<uint32_t>(P[3]) << 24u);
}

[[nodiscard]] inline float ReadF32Le(const uint8_t* P) noexcept
{
    float Out = 0.0f;
    std::memcpy(&Out, P, 4u);
    return Out;
}

[[nodiscard]] inline std::array<float, 3> Norm3(float X, float Y, float Z) noexcept
{
    const float L = std::sqrt(X * X + Y * Y + Z * Z);
    if (L < 1e-6f) return { 0.0f, 1.0f, 0.0f };
    return { X / L, Y / L, Z / L };
}

[[nodiscard]] inline std::array<float, 3> XrayColorForPart(uint32_t Part) noexcept
{
    switch (Part)
    {
        case PART_ENGINE:
        case PART_COOLING:
        case PART_EXHAUST:    return { 1.000f, 0.361f, 0.388f }; // #ff5c63
        case PART_GEARBOX:    return { 1.000f, 0.788f, 0.239f }; // #ffc93d
        case PART_DRIVESHAFT:
        case PART_DIFF:
        case PART_AXLE:       return { 0.243f, 0.878f, 0.541f }; // #3ee08a
        case PART_SUSPENSION: return { 0.710f, 0.549f, 1.000f }; // #b58cff
        case PART_TIRE:
        case PART_RIM:        return { 0.298f, 0.616f, 1.000f }; // #4c9dff
        case PART_CALIPER:
        case PART_DISC:
        case PART_WING:
        case PART_ACCENT:     return { 0.247f, 0.847f, 1.000f }; // #3fd8ff
        default:              return { 0.302f, 0.624f, 1.000f }; // #4d9fff ghost cyan-blue
    }
}

void AppendBox(
    std::vector<SceneTriangle>& Out,
    float Cx, float Cy, float Cz,
    float Sx, float Sy, float Sz,
    float R, float G, float B,
    uint32_t PartId)
{
    const float Hx = 0.5f * Sx, Hy = 0.5f * Sy, Hz = 0.5f * Sz;
    struct FaceSpec { float Nx, Ny, Nz; float P[4][3]; };
    const FaceSpec Faces[6] = {
        {  1, 0, 0, { { Hx,-Hy,-Hz }, { Hx, Hy,-Hz }, { Hx, Hy, Hz }, { Hx,-Hy, Hz } } },
        { -1, 0, 0, { {-Hx,-Hy, Hz }, {-Hx, Hy, Hz }, {-Hx, Hy,-Hz }, {-Hx,-Hy,-Hz } } },
        {  0, 1, 0, { {-Hx, Hy,-Hz }, {-Hx, Hy, Hz }, { Hx, Hy, Hz }, { Hx, Hy,-Hz } } },
        {  0,-1, 0, { {-Hx,-Hy, Hz }, {-Hx,-Hy,-Hz }, { Hx,-Hy,-Hz }, { Hx,-Hy, Hz } } },
        {  0, 0, 1, { { Hx,-Hy, Hz }, { Hx, Hy, Hz }, {-Hx, Hy, Hz }, {-Hx,-Hy, Hz } } },
        {  0, 0,-1, { {-Hx,-Hy,-Hz }, {-Hx, Hy,-Hz }, { Hx, Hy,-Hz }, { Hx,-Hy,-Hz } } },
    };
    for (const auto& F : Faces)
    {
        auto MakeV = [&](int K) -> SceneVertex
        {
            return { Cx + F.P[K][0], Cy + F.P[K][1], Cz + F.P[K][2], F.Nx, F.Ny, F.Nz, R, G, B, 0.35f, 0.35f, 0.0f, 0.0f, PartId };
        };
        const SceneVertex V0 = MakeV(0), V1 = MakeV(1), V2 = MakeV(2), V3 = MakeV(3);
        Out.push_back({ V0, V1, V2 });
        Out.push_back({ V0, V2, V3 });
    }
}

void AppendCylinderX(
    std::vector<SceneTriangle>& Out,
    float Cx, float Cy, float Cz,
    float Radius, float Length,
    int Segs,
    float R, float G, float B,
    uint32_t PartId)
{
    const float Hx = 0.5f * Length;
    for (int I = 0; I < Segs; ++I)
    {
        const float A0 = (2.0f * kPi * static_cast<float>(I)) / static_cast<float>(Segs);
        const float A1 = (2.0f * kPi * static_cast<float>(I + 1)) / static_cast<float>(Segs);
        const float C0 = std::cos(A0), S0 = std::sin(A0);
        const float C1 = std::cos(A1), S1 = std::sin(A1);
        const SceneVertex V0 = { Cx - Hx, Cy + Radius * C0, Cz + Radius * S0, 0.0f, C0, S0, R, G, B, 0.45f, 0.3f, 0, 0, PartId };
        const SceneVertex V1 = { Cx + Hx, Cy + Radius * C0, Cz + Radius * S0, 0.0f, C0, S0, R, G, B, 0.45f, 0.3f, 0, 0, PartId };
        const SceneVertex V2 = { Cx + Hx, Cy + Radius * C1, Cz + Radius * S1, 0.0f, C1, S1, R, G, B, 0.45f, 0.3f, 0, 0, PartId };
        const SceneVertex V3 = { Cx - Hx, Cy + Radius * C1, Cz + Radius * S1, 0.0f, C1, S1, R, G, B, 0.45f, 0.3f, 0, 0, PartId };
        Out.push_back({ V0, V1, V2 });
        Out.push_back({ V0, V2, V3 });
    }
}

void AppendCylinderZ(
    std::vector<SceneTriangle>& Out,
    float Cx, float Cy, float Cz,
    float Radius, float Width,
    int Segs,
    float R, float G, float B,
    uint32_t PartId,
    bool Capped = false)
{
    const float Hz = 0.5f * Width;
    for (int I = 0; I < Segs; ++I)
    {
        const float A0 = (2.0f * kPi * static_cast<float>(I)) / static_cast<float>(Segs);
        const float A1 = (2.0f * kPi * static_cast<float>(I + 1)) / static_cast<float>(Segs);
        const float C0 = std::cos(A0), S0 = std::sin(A0);
        const float C1 = std::cos(A1), S1 = std::sin(A1);
        const SceneVertex V0 = { Cx + Radius * C0, Cy + Radius * S0, Cz - Hz, C0, S0, 0.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
        const SceneVertex V1 = { Cx + Radius * C0, Cy + Radius * S0, Cz + Hz, C0, S0, 0.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
        const SceneVertex V2 = { Cx + Radius * C1, Cy + Radius * S1, Cz + Hz, C1, S1, 0.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
        const SceneVertex V3 = { Cx + Radius * C1, Cy + Radius * S1, Cz - Hz, C1, S1, 0.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
        Out.push_back({ V0, V1, V2 });
        Out.push_back({ V0, V2, V3 });
        if (Capped)
        {
            const SceneVertex CPos = { Cx, Cy, Cz + Hz, 0.0f, 0.0f,  1.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
            const SceneVertex CNeg = { Cx, Cy, Cz - Hz, 0.0f, 0.0f, -1.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
            const SceneVertex P0   = { Cx + Radius * C0, Cy + Radius * S0, Cz + Hz, 0, 0,  1.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
            const SceneVertex P1   = { Cx + Radius * C1, Cy + Radius * S1, Cz + Hz, 0, 0,  1.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
            const SceneVertex N0   = { Cx + Radius * C0, Cy + Radius * S0, Cz - Hz, 0, 0, -1.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
            const SceneVertex N1   = { Cx + Radius * C1, Cy + Radius * S1, Cz - Hz, 0, 0, -1.0f, R, G, B, 0.6f, 0.25f, 0, 0, PartId };
            Out.push_back({ CPos, P0, P1 });
            Out.push_back({ CNeg, N1, N0 });
        }
    }
}

} // namespace

bool FrontierOs3dScene::LoadFacetStream(
    const std::filesystem::path& Path,
    std::vector<SceneTriangle>&  OutTris,
    uint32_t                     DefaultPartId) const
{
    std::ifstream Stream(Path, std::ios::binary | std::ios::ate);
    if (!Stream) return false;
    const std::streamsize Sz = Stream.tellg();
    if (Sz < 48) return false;
    Stream.seekg(0, std::ios::beg);
    std::vector<uint8_t> Bytes(static_cast<std::size_t>(Sz));
    if (!Stream.read(reinterpret_cast<char*>(Bytes.data()), Sz)) return false;

    if (Bytes[0] != 'F' || Bytes[1] != 'C' || Bytes[2] != 'T' || Bytes[3] != '1') return false;
    const uint32_t VCount = ReadU32Le(Bytes.data() + 4u);
    const uint32_t FCount = ReadU32Le(Bytes.data() + 8u);
    const uint32_t Flags  = ReadU32Le(Bytes.data() + 12u);
    const bool HasNrm     = (Flags & 1u) != 0u;
    const std::size_t Expected = 48u + static_cast<std::size_t>(VCount) * 12u + static_cast<std::size_t>(FCount) * 16u + (HasNrm ? static_cast<std::size_t>(FCount) * 36u : 0u);
    if (Bytes.size() != Expected) return false;

    const uint8_t* PosPtr = Bytes.data() + 48u;
    const uint8_t* IdxPtr = PosPtr + static_cast<std::size_t>(VCount) * 12u;
    const uint8_t* FamPtr = IdxPtr + static_cast<std::size_t>(FCount) * 12u;
    const uint8_t* NrmPtr = FamPtr + static_cast<std::size_t>(FCount) * 4u;

    OutTris.clear();
    OutTris.reserve(FCount);
    for (uint32_t F = 0u; F < FCount; ++F)
    {
        const uint32_t Fam = ReadU32Le(FamPtr + F * 4u);
        uint32_t MappedPart = DefaultPartId;
        if (DefaultPartId == PART_BODY)
        {
            float AvgAz = 0.0f;
            for (uint32_t K = 0u; K < 3u; ++K)
            {
                const uint32_t Vi = ReadU32Le(IdxPtr + (F * 3u + K) * 4u);
                if (Vi < VCount) AvgAz += ReadF32Le(PosPtr + (Vi * 3u + 2u) * 4u);
            }
            AvgAz /= 3.0f;
            switch (Fam)
            {
                case 6u:  MappedPart = PART_BODY; break;
                case 7u:  MappedPart = PART_GLASS; break;
                case 8u:  MappedPart = (AvgAz < 0.06f || AvgAz > 0.84f) ? PART_ACCENT : PART_BODY; break;
                case 9u:  MappedPart = PART_ROOF; break;
                case 11u:
                case 12u: MappedPart = PART_ACCENT; break;
                case 15u: MappedPart = PART_CHASSIS; break;
                case 10u: MappedPart = PART_RIM; break;
                case 13u: MappedPart = PART_HEADLIGHT; break;
                case 14u: MappedPart = PART_TAILLIGHT; break;
                default:  MappedPart = PART_BODY; break;
            }
        }

        SceneTriangle Tri {};
        for (uint32_t K = 0u; K < 3u; ++K)
        {
            const uint32_t Vi = ReadU32Le(IdxPtr + (F * 3u + K) * 4u);
            if (Vi >= VCount) continue;
            // Authored (+X fwd, +Y left, +Z up) -> Y-up (+X fwd, +Y up, +Z right = -Y_auth)
            const float Ax = ReadF32Le(PosPtr + (Vi * 3u + 0u) * 4u);
            const float Ay = ReadF32Le(PosPtr + (Vi * 3u + 1u) * 4u);
            const float Az = ReadF32Le(PosPtr + (Vi * 3u + 2u) * 4u);
            Tri.V[K].Px = Ax;
            Tri.V[K].Py = Az;
            Tri.V[K].Pz = -Ay;

            if (HasNrm)
            {
                const float Nxp = ReadF32Le(NrmPtr + (F * 9u + K * 3u + 0u) * 4u);
                const float Nyp = ReadF32Le(NrmPtr + (F * 9u + K * 3u + 1u) * 4u);
                const float Nzp = ReadF32Le(NrmPtr + (F * 9u + K * 3u + 2u) * 4u);
                auto N = Norm3(Nxp, Nzp, -Nyp);
                Tri.V[K].Nx = N[0]; Tri.V[K].Ny = N[1]; Tri.V[K].Nz = N[2];
            }
            Tri.V[K].PartId = MappedPart;
        }
        if (!HasNrm)
        {
            const float Ux = Tri.V[1].Px - Tri.V[0].Px, Uy = Tri.V[1].Py - Tri.V[0].Py, Uz = Tri.V[1].Pz - Tri.V[0].Pz;
            const float Vx = Tri.V[2].Px - Tri.V[0].Px, Vy = Tri.V[2].Py - Tri.V[0].Py, Vz = Tri.V[2].Pz - Tri.V[0].Pz;
            auto N = Norm3(Uy * Vz - Uz * Vy, Uz * Vx - Ux * Vz, Ux * Vy - Uy * Vx);
            for (int K = 0; K < 3; ++K) { Tri.V[K].Nx = N[0]; Tri.V[K].Ny = N[1]; Tri.V[K].Nz = N[2]; }
        }
        OutTris.push_back(Tri);
    }
    if (!HasNrm && !OutTris.empty())
    {
        const float CosCrease = std::cos(38.0f * kPi / 180.0f);
        std::vector<std::vector<uint32_t>> Adj(VCount);
        std::vector<std::array<float, 3>> FNorms(FCount);
        for (uint32_t F = 0u; F < FCount; ++F)
        {
            FNorms[F] = { OutTris[F].V[0].Nx, OutTris[F].V[0].Ny, OutTris[F].V[0].Nz };
            for (uint32_t K = 0u; K < 3u; ++K)
            {
                const uint32_t Vi = ReadU32Le(IdxPtr + (F * 3u + K) * 4u);
                if (Vi < VCount) Adj[Vi].push_back(F);
            }
        }
        for (uint32_t F = 0u; F < FCount; ++F)
        {
            const uint32_t FamF = ReadU32Le(FamPtr + F * 4u);
            for (uint32_t K = 0u; K < 3u; ++K)
            {
                const uint32_t Vi = ReadU32Le(IdxPtr + (F * 3u + K) * 4u);
                if (Vi >= VCount) continue;
                float Sx = 0.0f, Sy = 0.0f, Sz = 0.0f;
                for (const uint32_t G : Adj[Vi])
                {
                    if (ReadU32Le(FamPtr + G * 4u) != FamF) continue;
                    const float Dot = FNorms[F][0] * FNorms[G][0] + FNorms[F][1] * FNorms[G][1] + FNorms[F][2] * FNorms[G][2];
                    if (Dot >= CosCrease)
                    {
                        Sx += FNorms[G][0]; Sy += FNorms[G][1]; Sz += FNorms[G][2];
                    }
                }
                const auto Sn = Norm3(Sx, Sy, Sz);
                OutTris[F].V[K].Nx = Sn[0]; OutTris[F].V[K].Ny = Sn[1]; OutTris[F].V[K].Nz = Sn[2];
            }
        }
    }
    return !OutTris.empty();
}

void FrontierOs3dScene::BuildInternalsGeometry()
{
    InternalsTris_.clear();
    // Chassis rails + tubular rollcage matching X-ray reference
    AppendBox(InternalsTris_, 0.0f, 0.22f, -0.44f, 3.2f, 0.08f, 0.08f, 0.45f, 0.50f, 0.58f, PART_CHASSIS);
    AppendBox(InternalsTris_, 0.0f, 0.22f,  0.44f, 3.2f, 0.08f, 0.08f, 0.45f, 0.50f, 0.58f, PART_CHASSIS);
    AppendBox(InternalsTris_, 1.25f, 0.24f, 0.0f, 0.10f, 0.08f, 0.96f, 0.45f, 0.50f, 0.58f, PART_CHASSIS);
    AppendBox(InternalsTris_,-1.25f, 0.24f, 0.0f, 0.10f, 0.08f, 0.96f, 0.45f, 0.50f, 0.58f, PART_CHASSIS);
    for (float Sz : { -0.45f, 0.45f })
    {
        // Main roll hoop uprights + A-pillar diagonal + roof rail
        AppendBox(InternalsTris_, -0.22f, 0.64f, Sz, 0.045f, 0.78f, 0.045f, 0.52f, 0.56f, 0.62f, PART_CHASSIS);
        AppendBox(InternalsTris_,  0.18f, 1.00f, Sz, 0.84f,  0.042f, 0.042f, 0.52f, 0.56f, 0.62f, PART_CHASSIS);
        for (int Seg = 0; Seg < 6; ++Seg)
        {
            const float T = (static_cast<float>(Seg) + 0.5f) / 6.0f;
            AppendBox(InternalsTris_, 0.58f - T * 0.80f, 0.36f + T * 0.64f, Sz, 0.15f, 0.045f, 0.042f, 0.52f, 0.56f, 0.62f, PART_CHASSIS);
        }
    }
    AppendBox(InternalsTris_, -0.22f, 1.01f, 0.0f, 0.045f, 0.045f, 0.92f, 0.52f, 0.56f, 0.62f, PART_CHASSIS);

    // Mid/rear-mid Engine + Cooling + Exhaust matching carMesh.js buildInternals (+X fwd, +Z right)
    AppendBox(InternalsTris_, -0.52f, 0.42f, 0.0f, 0.84f, 0.34f, 0.48f, 1.0f, 0.36f, 0.39f, PART_ENGINE);
    AppendBox(InternalsTris_, -0.52f, 0.64f,-0.19f, 0.78f, 0.16f, 0.18f, 1.0f, 0.36f, 0.39f, PART_ENGINE);
    AppendBox(InternalsTris_, -0.52f, 0.64f, 0.19f, 0.78f, 0.16f, 0.18f, 1.0f, 0.36f, 0.39f, PART_ENGINE);
    AppendBox(InternalsTris_, -0.52f, 0.78f, 0.0f, 0.66f, 0.10f, 0.18f, 1.0f, 0.36f, 0.39f, PART_ENGINE);
    AppendBox(InternalsTris_,  1.72f, 0.40f, 0.0f, 0.04f, 0.20f, 0.54f, 1.0f, 0.36f, 0.39f, PART_COOLING);
    AppendCylinderX(InternalsTris_, -1.65f, 0.42f, -0.34f, 0.045f, 1.15f, 10, 1.0f, 0.36f, 0.39f, PART_EXHAUST);
    AppendCylinderX(InternalsTris_, -1.65f, 0.42f,  0.34f, 0.045f, 1.15f, 10, 1.0f, 0.36f, 0.39f, PART_EXHAUST);

    // Gearbox
    AppendBox(InternalsTris_, -1.45f, 0.42f, 0.0f, 0.50f, 0.32f, 0.36f, 1.0f, 0.79f, 0.24f, PART_GEARBOX);
    AppendBox(InternalsTris_, -1.82f, 0.36f, 0.0f, 0.28f, 0.24f, 0.24f, 1.0f, 0.79f, 0.24f, PART_GEARBOX);

    // Driveshaft, front & rear diffs, half-shafts
    AppendCylinderX(InternalsTris_, 0.62f, 0.28f, 0.0f, 0.04f, 1.25f, 10, 0.24f, 0.88f, 0.54f, PART_DRIVESHAFT);
    AppendCylinderX(InternalsTris_,-0.62f, 0.28f, 0.0f, 0.04f, 1.25f, 10, 0.24f, 0.88f, 0.54f, PART_DRIVESHAFT);
    AppendBox(InternalsTris_,  1.28f, 0.30f, 0.0f, 0.22f, 0.18f, 0.24f, 0.24f, 0.88f, 0.54f, PART_DIFF);
    AppendBox(InternalsTris_, -1.24f, 0.30f, 0.0f, 0.22f, 0.18f, 0.24f, 0.24f, 0.88f, 0.54f, PART_DIFF);
    AppendCylinderZ(InternalsTris_,  1.28f, 0.30f, 0.0f, 0.028f, 1.56f, 8, 0.24f, 0.88f, 0.54f, PART_AXLE);
    AppendCylinderZ(InternalsTris_, -1.24f, 0.30f, 0.0f, 0.028f, 1.56f, 8, 0.24f, 0.88f, 0.54f, PART_AXLE);

    // 4-corner suspension struts + control arms + brake discs & calipers (aligned with ControlVehicleBody MOUNTS)
    const float WheelPos[4][2] = { { 1.7274f, -0.92f }, { 1.7274f, 0.92f }, { -1.6686f, -0.92f }, { -1.6686f, 0.92f } };
    for (const auto& Wp : WheelPos)
    {
        const float Wx = Wp[0], Wz = Wp[1], SignZ = (Wz > 0.0f) ? 1.0f : -1.0f;
        AppendBox(InternalsTris_, Wx, 0.44f, Wz - SignZ * 0.14f, 0.12f, 0.38f, 0.12f, 0.71f, 0.55f, 1.0f, PART_SUSPENSION);
        AppendBox(InternalsTris_, Wx, 0.28f, Wz - SignZ * 0.28f, 0.28f, 0.045f, 0.40f, 0.71f, 0.55f, 1.0f, PART_SUSPENSION);
        AppendCylinderZ(InternalsTris_, Wx, 0.40f, Wz - SignZ * 0.02f, 0.24f, 0.042f, 20, 0.25f, 0.85f, 1.0f, PART_DISC, true);
        AppendBox(InternalsTris_, Wx + (Wx > 0.0f ? -0.16f : 0.16f), 0.42f, Wz - SignZ * 0.01f, 0.12f, 0.18f, 0.09f, 0.25f, 0.85f, 1.0f, PART_CALIPER);
    }

    // Rear wing matching carMesh.js wingMesh (z_js=-2.02 -> x_cpp=-2.02, y=1.144, width=1.86)
    AppendBox(InternalsTris_, -2.02f, 1.144f,  0.0f,  0.32f, 0.026f, 1.86f, 0.12f, 0.13f, 0.15f, PART_WING);
    AppendBox(InternalsTris_, -1.96f, 1.014f, -0.45f, 0.18f, 0.28f,  0.03f, 0.12f, 0.13f, 0.15f, PART_WING);
    AppendBox(InternalsTris_, -1.96f, 1.014f,  0.45f, 0.18f, 0.28f,  0.03f, 0.12f, 0.13f, 0.15f, PART_WING);
    AppendBox(InternalsTris_, -2.02f, 1.164f, -0.94f, 0.38f, 0.16f,  0.022f, 0.12f, 0.13f, 0.15f, PART_WING);
    AppendBox(InternalsTris_, -2.02f, 1.164f,  0.94f, 0.38f, 0.16f,  0.022f, 0.12f, 0.13f, 0.15f, PART_WING);
}

bool FrontierOs3dScene::Initialize(const std::filesystem::path& RepositoryRoot)
{
    if (Loaded_) return true;

    std::vector<std::filesystem::path> Roots {};
    if (!RepositoryRoot.empty()) Roots.push_back(RepositoryRoot / "EngineContent/FrontierOS/vehicle");
    Roots.push_back("EngineContent/FrontierOS/vehicle");
    Roots.push_back("../EngineContent/FrontierOS/vehicle");
    Roots.push_back("/home/user/Frontier/EngineContent/FrontierOS/vehicle");

    std::filesystem::path Dir {};
    for (const auto& R : Roots)
    {
        std::error_code Ec {};
        if (std::filesystem::exists(R / "ControlVehicleBody.facet", Ec)) { Dir = R; break; }
    }
    if (Dir.empty()) return false;

    const bool OkB = LoadFacetStream(Dir / "ControlVehicleBody.facet", BodyTris_, PART_BODY);
    const bool OkR = LoadFacetStream(Dir / "ControlVehicleRim.facet",  RimTris_,  PART_RIM);
    const bool OkT = LoadFacetStream(Dir / "ControlVehicleTyre.facet", TyreTris_, PART_TIRE);
    BuildInternalsGeometry();
    Loaded_ = OkB && OkR && OkT;
    return Loaded_;
}

void FrontierOs3dScene::RenderVehicleViewportRgba8(
    const FrontierOsState& State,
    bool                   XrayMode,
    bool                   NightMode,
    uint32_t               HighlightMask,
    uint32_t               WidthPx,
    uint32_t               HeightPx,
    std::vector<uint8_t>&  OutRgba8) const
{
    if (WidthPx == 0u || HeightPx == 0u) return;
    OutRgba8.resize(static_cast<std::size_t>(WidthPx) * HeightPx * 4u);

    // 1. Studio / Night radial backdrop matching configurator.js (#08090c)
    const float BgBaseR = NightMode ? 0.018f : 0.031f;
    const float BgBaseG = NightMode ? 0.020f : 0.035f;
    const float BgBaseB = NightMode ? 0.026f : 0.047f;
    const float BgSpot  = NightMode ? 0.018f : 0.028f;

    std::vector<float> Depth(static_cast<std::size_t>(WidthPx) * HeightPx, 1e9f);
    for (uint32_t Y = 0u; Y < HeightPx; ++Y)
    {
        const float V = static_cast<float>(Y) / static_cast<float>(HeightPx);
        for (uint32_t X = 0u; X < WidthPx; ++X)
        {
            const float U = static_cast<float>(X) / static_cast<float>(WidthPx);
            const float Dx = (U - 0.5f) * 1.4f;
            const float Dy = (V - 0.56f) * 1.8f;
            const float R2 = Dx * Dx + Dy * Dy;
            const float Glow = std::exp(-R2 * 2.1f) * BgSpot;
            const std::size_t Idx = (static_cast<std::size_t>(Y) * WidthPx + X) * 4u;
            OutRgba8[Idx + 0u] = static_cast<uint8_t>(std::clamp((BgBaseR + Glow) * 255.0f, 0.0f, 255.0f));
            OutRgba8[Idx + 1u] = static_cast<uint8_t>(std::clamp((BgBaseG + Glow) * 255.0f, 0.0f, 255.0f));
            OutRgba8[Idx + 2u] = static_cast<uint8_t>(std::clamp((BgBaseB + Glow * 1.1f) * 255.0f, 0.0f, 255.0f));
            OutRgba8[Idx + 3u] = 255u;
        }
    }

    if (!Loaded_) return;

    // 2. Orbit camera (matching carView.js VIEWS; Aspect matches target viewport card)
    const float Yaw   = State.CameraYawRad;
    const float Pitch = std::clamp(State.CameraPitchRad, 0.02f, 1.52f);
    const bool IsSidePreset = (State.ForegroundApp == AppId::Configurator) && (std::fabs(std::cos(Yaw)) > 0.90f);
    const float BaseDist = (State.ForegroundApp == AppId::Configurator) ? (IsSidePreset ? 8.40f : 8.60f)
                         : (State.ForegroundApp == AppId::Lighting)     ? 7.90f : 8.65f;
    const float Dist  = BaseDist / std::clamp(State.CameraZoom, 0.65f, 1.6f);
    const float Tx = 0.0f, Ty = NightMode ? 0.42f : ((State.ForegroundApp == AppId::Configurator) ? 0.52f : 0.48f), Tz = 0.0f;
    const float Cx = Tx + Dist * std::cos(Pitch) * std::sin(Yaw);
    const float Cy = Ty + Dist * std::sin(Pitch);
    const float Cz = Tz + Dist * std::cos(Pitch) * std::cos(Yaw);

    auto Fwd = Norm3(Tx - Cx, Ty - Cy, Tz - Cz);
    auto Right = Norm3(-Fwd[2], 0.0f, Fwd[0]);
    auto Up = Norm3(
        Right[1] * Fwd[2] - Right[2] * Fwd[1],
        Right[2] * Fwd[0] - Right[0] * Fwd[2],
        Right[0] * Fwd[1] - Right[1] * Fwd[0]);

    const float Aspect = (State.ForegroundApp == AppId::Paint)    ? (850.0f / 816.0f)
                       : (State.ForegroundApp == AppId::Lighting) ? (1000.0f / 816.0f)
                                                                  : (1092.0f / 818.0f);
    const float FovY = 0.62f;
    const float TanHalfY = std::tan(0.5f * FovY);
    const float TanHalfX = TanHalfY * Aspect;

    // 2b. Ground turntable rings (r=3.30, 3.48) + under-car contact shadow matching shaders.js ground()
    if (Cy > 0.05f)
    {
        for (uint32_t Y = 0u; Y < HeightPx; ++Y)
        {
            const float NdcY = 1.0f - 2.0f * (static_cast<float>(Y) + 0.5f) / static_cast<float>(HeightPx);
            for (uint32_t X = 0u; X < WidthPx; ++X)
            {
                const float NdcX = 2.0f * (static_cast<float>(X) + 0.5f) / static_cast<float>(WidthPx) - 1.0f;
                const float DirY = Fwd[1] + Right[1] * (NdcX * TanHalfX) + Up[1] * (NdcY * TanHalfY);
                if (DirY >= -0.005f) continue;
                const float T = -Cy / DirY;
                if (T <= 0.0f || T > 36.0f) continue;
                const float DirX = Fwd[0] + Right[0] * (NdcX * TanHalfX) + Up[0] * (NdcY * TanHalfY);
                const float DirZ = Fwd[2] + Right[2] * (NdcX * TanHalfX) + Up[2] * (NdcY * TanHalfY);
                const float Gx = Cx + DirX * T;
                const float Gz = Cz + DirZ * T;

                const std::size_t Idx = (static_cast<std::size_t>(Y) * WidthPx + X) * 4u;
                float R = static_cast<float>(OutRgba8[Idx + 0u]) / 255.0f;
                float G = static_cast<float>(OutRgba8[Idx + 1u]) / 255.0f;
                float B = static_cast<float>(OutRgba8[Idx + 2u]) / 255.0f;

                const float QLen = std::hypot(Gz / 1.2f, Gx / 2.55f);
                const float Sh = 1.0f - std::clamp((QLen - 0.45f) / (1.3f - 0.45f), 0.0f, 1.0f);
                const float ShadDark = 1.0f - 0.85f * (Sh * Sh * (3.0f - 2.0f * Sh));
                R *= ShadDark; G *= ShadDark; B *= ShadDark;

                const float Rad = std::hypot(Gx, Gz);
                const float Ring1 = std::exp(-std::pow((Rad - 3.30f) * 44.0f, 2.0f)) * 0.105f;
                const float Ring2 = std::exp(-std::pow((Rad - 3.48f) * 52.0f, 2.0f)) * 0.055f;
                const float Ring = (Ring1 + Ring2) * (NightMode ? 0.5f : 1.0f);
                R += Ring * 0.78f; G += Ring * 0.82f; B += Ring * 0.88f;

                // Night preview headlight beams & tail glow
                if (NightMode && State.Lighting.HeadlampMode > 0u && Gx > 1.72f)
                {
                    const float DistF = Gx - 1.72f;
                    const float HalfW = 0.26f + DistF * 0.24f;
                    auto Sb = [](float A, float B, float X) noexcept -> float {
                        const float T = std::clamp((X - A) / (B - A), 0.0f, 1.0f);
                        return T * T * (3.0f - 2.0f * T);
                    };
                    const float CoreL = Sb(HalfW * 1.15f, HalfW * 0.55f, std::fabs(Gz + 0.66f - DistF * 0.05f));
                    const float CoreR = Sb(HalfW * 1.15f, HalfW * 0.55f, std::fabs(Gz - 0.66f + DistF * 0.05f));
                    const float FadeIn = std::clamp(DistF / 0.28f, 0.0f, 1.0f);
                    const float Beam = std::min(1.0f, CoreL + CoreR * 0.92f) * FadeIn * std::exp(-DistF * 0.09f) * 0.44f;
                    R += Beam * 0.94f; G += Beam * 0.97f; B += Beam;
                }
                if (NightMode && State.Lighting.TailLights && Gx < -1.35f)
                {
                    const float DistB = -1.35f - Gx;
                    const float Tail = std::exp(-std::pow(Gz / 0.85f, 2.0f)) * std::exp(-DistB * 0.85f) * 0.22f;
                    R += Tail; G += Tail * 0.14f; B += Tail * 0.16f;
                }
                if (NightMode)
                {
                    const float Dx = Gx - 0.10f, Dz = Gz + 1.42f;
                    const float Pr = std::hypot(Dx, Dz);
                    const float PuddleGlow = std::exp(-Pr * Pr * 5.0f) * 0.44f;
                    const float PuddleRing = std::exp(-std::pow((Pr - 0.34f) * 32.0f, 2.0f)) * 0.82f;
                    const float Sx0 = Dx * 0.94f + Dz * 0.34f;
                    const float Sz0 = -Dx * 0.34f + Dz * 0.94f;
                    const float Sq = (std::fabs(Sx0) < 0.090f && std::fabs(Sz0) < 0.090f) ? 0.78f : 0.0f;
                    const float Puddle = PuddleGlow + PuddleRing + Sq;
                    R += Puddle; G += Puddle; B += Puddle * 1.04f;
                }

                OutRgba8[Idx + 0u] = static_cast<uint8_t>(std::clamp(R * 255.0f, 0.0f, 255.0f));
                OutRgba8[Idx + 1u] = static_cast<uint8_t>(std::clamp(G * 255.0f, 0.0f, 255.0f));
                OutRgba8[Idx + 2u] = static_cast<uint8_t>(std::clamp(B * 255.0f, 0.0f, 255.0f));
            }
        }
    }

    auto Project = [&](float Px, float Py, float Pz, float& OutSx, float& OutSy, float& OutZ) -> bool
    {
        const float Vx = Px - Cx, Vy = Py - Cy, Vz = Pz - Cz;
        const float CamZ = Vx * Fwd[0] + Vy * Fwd[1] + Vz * Fwd[2];
        if (CamZ <= 0.15f) return false;
        const float CamX = Vx * Right[0] + Vy * Right[1] + Vz * Right[2];
        const float CamY = Vx * Up[0]    + Vy * Up[1]    + Vz * Up[2];
        const float NdcX = CamX / (CamZ * TanHalfX);
        const float NdcY = CamY / (CamZ * TanHalfY);
        OutSx = (NdcX * 0.5f + 0.5f) * static_cast<float>(WidthPx);
        OutSy = (0.5f - NdcY * 0.5f) * static_cast<float>(HeightPx);
        OutZ = CamZ;
        return true;
    };

    const float RideLiftM = (static_cast<float>(State.Tune.RideFrontMm + State.Tune.RideRearMm) * 0.5f) * 0.001f;
    constexpr float kModelScale = 0.74f;
    constexpr float kZRebase = 0.11285f;
    constexpr float kGroundLift = 0.5086f;
    constexpr float kXCenter = 0.0294f;

    auto Smooth = [](float A, float B, float X) noexcept -> float
    {
        const float T = std::clamp((X - A) / (B - A), 0.0f, 1.0f);
        return T * T * (3.0f - 2.0f * T);
    };
    auto Aces = [](float X) noexcept -> float
    {
        return std::clamp((X * (2.51f * X + 0.03f)) / (X * (2.43f * X + 0.59f) + 0.14f), 0.0f, 1.0f);
    };
    const auto LDir = NightMode ? Norm3(0.35f, 0.90f, 0.45f) : Norm3(0.35f, 0.90f, -0.45f);
    const auto FillDir = Norm3(-0.35f, 0.55f, 0.72f);

    auto ShadeLinearPbr = [&](float Br, float Bg, float Bb, float Metallic, float Rough, float Pearl, float Emissive,
                              float Nx, float Ny, float Nz, const std::array<float, 3>& Vd, float Py, uint32_t Part,
                              float& OutR, float& OutG, float& OutB)
    {
        float NdotV_raw = Nx * Vd[0] + Ny * Vd[1] + Nz * Vd[2];
        if (NdotV_raw < 0.0f) { Nx = -Nx; Ny = -Ny; Nz = -Nz; NdotV_raw = -NdotV_raw; }
        const float NdotV = std::max(0.0f, NdotV_raw);
        const float NdotL = std::max(0.0f, Nx * LDir[0] + Ny * LDir[1] + Nz * LDir[2])
                          + (NightMode ? 0.14f * std::max(0.0f, Nx * FillDir[0] + Ny * FillDir[1] + Nz * FillDir[2]) : 0.0f);

        float B0 = std::pow(std::max(0.0f, Br), 2.2f);
        float B1 = std::pow(std::max(0.0f, Bg), 2.2f);
        float B2 = std::pow(std::max(0.0f, Bb), 2.2f);
        if (Pearl > 0.0f)
        {
            const float Ps = std::pow(1.0f - NdotV, 1.6f) * Pearl * 0.7f;
            const float Nb0 = B0 + (B2 * 0.90f - B0) * Ps;
            const float Nb1 = B1 + (B0 * 0.85f - B1) * Ps;
            const float Nb2 = B2 + (B1 * 1.05f - B2) * Ps;
            B0 = Nb0; B1 = Nb1; B2 = Nb2;
        }

        const float Hemi = (NightMode ? 0.006f : 0.020f) + (NightMode ? 0.035f : 0.14f) * (Ny * 0.5f + 0.5f);
        const float RdotV2 = 2.0f * (Nx * Vd[0] + Ny * Vd[1] + Nz * Vd[2]);
        const float Rx = Nx * RdotV2 - Vd[0];
        const float Ry = Ny * RdotV2 - Vd[1];
        const float Rz = Nz * RdotV2 - Vd[2];

        const float EnvS = 0.02f + 0.04f * Smooth(-0.3f, 0.6f, Ry)
                         + 2.20f * Smooth(0.55f, 0.8f, Ry) * (0.45f + 0.55f * Smooth(0.5f, 0.0f, std::fabs(Rz)));
        const float EnvB = 0.03f + 0.27f * (Ry * 0.5f + 0.5f);
        const float Env  = (EnvS + (EnvB - EnvS) * std::clamp(Rough * 1.3f, 0.0f, 1.0f)) * (NightMode ? 0.10f : 1.0f);

        const float FresPow = std::pow(1.0f - NdotV, 5.0f);
        const float F0 = 0.04f + (B0 - 0.04f) * Metallic, F1 = 0.04f + (B1 - 0.04f) * Metallic, F2 = 0.04f + (B2 - 0.04f) * Metallic;
        const float Fr0 = F0 + (1.0f - F0) * FresPow;
        const float Fr1 = F1 + (1.0f - F1) * FresPow;
        const float Fr2 = F2 + (1.0f - F2) * FresPow;

        const float Ao = 0.45f + 0.55f * Smooth(0.02f, 0.5f, Py);
        const float Cc = (Part <= PART_ROOF) ? (EnvS * (0.04f + 0.96f * FresPow) * (1.0f - Rough * 0.8f) * 0.70f * (NightMode ? 0.10f : 1.0f)) : 0.0f;
        const float LightTerm = Hemi + NdotL * (NightMode ? 0.14f : 0.95f);

        float C0 = (B0 * (1.0f - Metallic) * LightTerm + Env * Fr0 * (1.0f - Rough * 0.55f) + Cc + B0 * Emissive * 2.5f) * Ao;
        float C1 = (B1 * (1.0f - Metallic) * LightTerm + Env * Fr1 * (1.0f - Rough * 0.55f) + Cc + B1 * Emissive * 2.5f) * Ao;
        float C2 = (B2 * (1.0f - Metallic) * LightTerm + Env * Fr2 * (1.0f - Rough * 0.55f) + Cc + B2 * Emissive * 2.5f) * Ao;

        OutR = std::pow(Aces(C0 * 1.15f), 1.0f / 2.2f);
        OutG = std::pow(Aces(C1 * 1.15f), 1.0f / 2.2f);
        OutB = std::pow(Aces(C2 * 1.15f), 1.0f / 2.2f);
    };

    auto IsSkinPart = [](uint32_t Part) noexcept -> bool
    {
        return Part <= PART_RIM || Part == PART_HEADLIGHT || Part == PART_TAILLIGHT || Part == PART_WING;
    };

    auto ShadePart = [&](uint32_t Part, float Nx, float Ny, float Nz, float Px, float Py, float Pz, float& OutR, float& OutG, float& OutB, float& OutA)
    {
        auto Vd = Norm3(Cx - Px, Cy - Py, Cz - Pz);
        const float NdotV = Nx * Vd[0] + Ny * Vd[1] + Nz * Vd[2];

        if (XrayMode)
        {
            const bool Highlighted = (HighlightMask != 0u) && ((HighlightMask & (1u << Part)) != 0u);
            const bool Skin = IsSkinPart(Part) && !Highlighted;
            if (Skin)
            {
                if (NdotV < -0.05f) { OutA = 0.0f; return; }
                const float AbsV = std::fabs(NdotV);
                const float Fres = std::pow(1.0f - AbsV, 2.0f);
                float Alpha = 0.24f + 0.46f * Fres;
                if (Part == PART_GLASS) Alpha *= 0.55f;
                if (Part == PART_HEADLIGHT || Part == PART_TAILLIGHT) Alpha = 0.55f;
                RgbaColor SBase = State.Paint.Body.Color;
                float SMet = 0.30f, SRough = 0.16f, SPearl = (State.Paint.Body.Finish == PaintFinish::Pearl) ? 1.0f : 0.0f, SEmis = 0.0f;
                if (Part == PART_ROOF)      { SBase = State.Paint.Roof.Color; SMet = 0.05f; SRough = 0.10f; SPearl = 0.0f; }
                else if (Part == PART_GLASS){ SBase = { 0.022f, 0.035f, 0.047f, 1.0f }; SMet = 0.10f; SRough = 0.08f; SPearl = 0.0f; }
                else if (Part == PART_TIRE) { SBase = { 0.035f, 0.035f, 0.040f, 1.0f }; SMet = 0.0f; SRough = 0.85f; SPearl = 0.0f; }
                else if (Part == PART_RIM)  { SBase = State.Paint.Rims.Color; SMet = 0.60f; SRough = 0.26f; SPearl = 0.0f; }
                else if (Part == PART_HEADLIGHT) { SBase = { 0.85f, 0.92f, 1.0f, 1.0f }; SEmis = 0.40f; SPearl = 0.0f; }
                else if (Part == PART_TAILLIGHT) { SBase = { 1.0f, 0.08f, 0.12f, 1.0f }; SEmis = 0.50f; SPearl = 0.0f; }
                else if (Part == PART_WING || Part == PART_ACCENT) { SBase = State.Paint.Accent.Color; SMet = 0.25f; SRough = 0.35f; SPearl = 0.0f; }
                ShadeLinearPbr(SBase.Red, SBase.Green, SBase.Blue, SMet, SRough, SPearl, SEmis, Nx, Ny, Nz, Vd, Py, Part, OutR, OutG, OutB);
                OutA = std::clamp(Alpha, 0.0f, 0.72f);
                return;
            }
            if (Highlighted)
            {
                if (Part == PART_ACCENT && (NdotV < -0.05f || Ny < -0.35f)) { OutA = 0.0f; return; }
                const auto Col = (Part == PART_WING || Part == PART_ACCENT)
                    ? std::array<float, 3> { 0.243f, 0.569f, 1.000f }
                    : XrayColorForPart(Part);
                ShadeLinearPbr(Col[0], Col[1], Col[2], 0.15f, 0.40f, 0.0f, 0.30f, Nx, Ny, Nz, Vd, std::max(0.5f, Py), Part, OutR, OutG, OutB);
                OutA = 1.0f;
                return;
            }
            ShadeLinearPbr(0.42f, 0.435f, 0.46f, 0.45f, 0.42f, 0.0f, 0.0f, Nx, Ny, Nz, Vd, std::max(0.5f, Py), Part, OutR, OutG, OutB);
            OutA = 1.0f;
            return;
        }

        // Solid / Paint / Night Lighting shading
        RgbaColor Base { 0.847f, 0.867f, 0.890f, 1.0f };
        PaintFinish Fin = State.Paint.Body.Finish;
        float Emissive = 0.0f;
        switch (Part)
        {
            case PART_BODY:
                Base = State.Paint.Body.Color; Fin = State.Paint.Body.Finish; break;
            case PART_ROOF:
                Base = State.Paint.Roof.Color; Fin = State.Paint.Roof.Finish; break;
            case PART_ACCENT:
            case PART_WING:
                Base = State.Paint.Accent.Color; Fin = State.Paint.Accent.Finish; break;
            case PART_RIM:
                Base = State.Paint.Rims.Color; Fin = State.Paint.Rims.Finish; break;
            case PART_CALIPER:
                Base = State.Paint.Calipers.Color; Fin = State.Paint.Calipers.Finish; break;
            case PART_TIRE:
                Base = { 0.035f, 0.035f, 0.040f, 1.0f }; Fin = PaintFinish::Matte; break;
            case PART_GLASS:
                Base = { 0.022f, 0.035f, 0.047f, 1.0f }; Fin = PaintFinish::Gloss; break;
            case PART_HEADLIGHT:
                Base = NightMode ? RgbaColor { 0.14f, 0.16f, 0.20f, 1.0f } : RgbaColor { 0.85f, 0.92f, 1.0f, 1.0f };
                Emissive = NightMode ? 0.0f : ((State.Lighting.HeadlampMode > 0u || State.Lighting.DrlSignature) ? 0.80f : 0.04f);
                break;
            case PART_TAILLIGHT:
                Base = { 1.0f, 0.08f, 0.12f, 1.0f };
                Emissive = State.Lighting.TailLights ? (NightMode ? 1.7f : 1.0f) : 0.04f;
                break;
            default:
                Base = { 0.25f, 0.28f, 0.32f, 1.0f }; Fin = PaintFinish::Satin; break;
        }

        const float Metallic = (Fin == PaintFinish::Chrome)   ? 1.00f :
                               (Fin == PaintFinish::Metallic) ? 0.62f :
                               (Fin == PaintFinish::Pearl)    ? 0.30f :
                               (Fin == PaintFinish::Carbon)   ? 0.25f :
                               (Fin == PaintFinish::Satin)    ? 0.25f : 0.00f;
        const float Rough    = (Fin == PaintFinish::Chrome)   ? 0.035f :
                               (Fin == PaintFinish::Gloss)    ? 0.10f :
                               (Fin == PaintFinish::Pearl)    ? 0.16f :
                               (Fin == PaintFinish::Metallic) ? 0.26f :
                               (Fin == PaintFinish::Carbon)   ? 0.30f :
                               (Fin == PaintFinish::Satin)    ? 0.48f : 0.90f;
        const float PearlAmt = (Fin == PaintFinish::Pearl) ? 1.0f : 0.0f;
        ShadeLinearPbr(Base.Red, Base.Green, Base.Blue, Metallic, Rough, PearlAmt, Emissive, Nx, Ny, Nz, Vd, Py, Part, OutR, OutG, OutB);
        OutA = 1.0f;
    };

    struct AlphaTriItem
    {
        float         AvgZ = 0.0f;
        SceneTriangle Tri  {};
        float         OffX = 0.0f, OffY = 0.0f, OffZ = 0.0f, Scale = 1.0f;
    };
    std::vector<AlphaTriItem> AlphaQueue;
    if (XrayMode) AlphaQueue.reserve(BodyTris_.size() + 2048u);

    auto RasterTri = [&](const SceneTriangle& Tri, float OffX, float OffY, float OffZ, float Scale, bool AllowAlpha)
    {
        float Sx[3], Sy[3], Sz[3];
        float Wx[3], Wy[3], Wz[3];
        for (int K = 0; K < 3; ++K)
        {
            Wx[K] = Tri.V[K].Px * Scale + OffX;
            Wy[K] = Tri.V[K].Py * Scale + OffY;
            Wz[K] = Tri.V[K].Pz * Scale + OffZ;
            if (!Project(Wx[K], Wy[K], Wz[K], Sx[K], Sy[K], Sz[K])) return;
        }
        const float Area = (Sx[1] - Sx[0]) * (Sy[2] - Sy[0]) - (Sy[1] - Sy[0]) * (Sx[2] - Sx[0]);
        if (std::fabs(Area) < 0.05f) return;

        const int MinX = std::max(0, static_cast<int>(std::floor(std::min({ Sx[0], Sx[1], Sx[2] }))));
        const int MaxX = std::min(static_cast<int>(WidthPx) - 1, static_cast<int>(std::ceil(std::max({ Sx[0], Sx[1], Sx[2] }))));
        const int MinY = std::max(0, static_cast<int>(std::floor(std::min({ Sy[0], Sy[1], Sy[2] }))));
        const int MaxY = std::min(static_cast<int>(HeightPx) - 1, static_cast<int>(std::ceil(std::max({ Sy[0], Sy[1], Sy[2] }))));
        if (MinX > MaxX || MinY > MaxY) return;

        // Smooth crease-aware normals (loaded or computed per triangle) matching integratorMesh.js
        const uint32_t Part = Tri.V[0].PartId;
        const bool UseFlat = (Part == PART_WING);
        const auto FNorm = UseFlat ? Norm3((Wy[1] - Wy[0]) * (Wz[2] - Wz[0]) - (Wz[1] - Wz[0]) * (Wy[2] - Wy[0]),
                                           (Wz[1] - Wz[0]) * (Wx[2] - Wx[0]) - (Wx[1] - Wx[0]) * (Wz[2] - Wz[0]),
                                           (Wx[1] - Wx[0]) * (Wy[2] - Wy[0]) - (Wy[1] - Wy[0]) * (Wx[2] - Wx[0]))
                                   : std::array<float, 3> { 0.0f, 1.0f, 0.0f };

        const float InvArea = 1.0f / Area;
        for (int Y = MinY; Y <= MaxY; ++Y)
        {
            const float Py = static_cast<float>(Y) + 0.5f;
            for (int X = MinX; X <= MaxX; ++X)
            {
                const float Px = static_cast<float>(X) + 0.5f;
                const float W0 = ((Sx[1] - Px) * (Sy[2] - Py) - (Sy[1] - Py) * (Sx[2] - Px)) * InvArea;
                const float W1 = ((Sx[2] - Px) * (Sy[0] - Py) - (Sy[2] - Py) * (Sx[0] - Px)) * InvArea;
                const float W2 = 1.0f - W0 - W1;
                if (W0 < -0.001f || W1 < -0.001f || W2 < -0.001f) continue;

                const float Z = Sz[0] * W0 + Sz[1] * W1 + Sz[2] * W2;
                const std::size_t Pidx = static_cast<std::size_t>(Y) * WidthPx + static_cast<std::size_t>(X);
                if (Z >= Depth[Pidx]) continue;

                const float Nx = UseFlat ? FNorm[0] : (Tri.V[0].Nx * W0 + Tri.V[1].Nx * W1 + Tri.V[2].Nx * W2);
                const float Ny = UseFlat ? FNorm[1] : (Tri.V[0].Ny * W0 + Tri.V[1].Ny * W1 + Tri.V[2].Ny * W2);
                const float Nz = UseFlat ? FNorm[2] : (Tri.V[0].Nz * W0 + Tri.V[1].Nz * W1 + Tri.V[2].Nz * W2);
                const float Wpx = Wx[0] * W0 + Wx[1] * W1 + Wx[2] * W2;
                const float Wpy = Wy[0] * W0 + Wy[1] * W1 + Wy[2] * W2;
                const float Wpz = Wz[0] * W0 + Wz[1] * W1 + Wz[2] * W2;

                float Cr = 0, Cg = 0, Cb = 0, Ca = 1.0f;
                ShadePart(Part, Nx, Ny, Nz, Wpx, Wpy, Wpz, Cr, Cg, Cb, Ca);
                if (Ca <= 0.002f) continue;

                const std::size_t Out = Pidx * 4u;
                if (Ca >= 0.99f && !AllowAlpha)
                {
                    Depth[Pidx] = Z;
                    OutRgba8[Out + 0u] = static_cast<uint8_t>(std::clamp(Cr * 255.0f, 0.0f, 255.0f));
                    OutRgba8[Out + 1u] = static_cast<uint8_t>(std::clamp(Cg * 255.0f, 0.0f, 255.0f));
                    OutRgba8[Out + 2u] = static_cast<uint8_t>(std::clamp(Cb * 255.0f, 0.0f, 255.0f));
                }
                else
                {
                    const float Inv = 1.0f - Ca;
                    OutRgba8[Out + 0u] = static_cast<uint8_t>(std::clamp(OutRgba8[Out + 0u] * Inv + Cr * 255.0f * Ca, 0.0f, 255.0f));
                    OutRgba8[Out + 1u] = static_cast<uint8_t>(std::clamp(OutRgba8[Out + 1u] * Inv + Cg * 255.0f * Ca, 0.0f, 255.0f));
                    OutRgba8[Out + 2u] = static_cast<uint8_t>(std::clamp(OutRgba8[Out + 2u] * Inv + Cb * 255.0f * Ca, 0.0f, 255.0f));
                }
            }
        }
    };

    const float BodyOffX = -kXCenter * kModelScale;
    const float BodyOffY = (kGroundLift - 0.0914f) * kModelScale + RideLiftM;

    auto SubmitTri = [&](const SceneTriangle& Tri, float OffX, float OffY, float OffZ, float Scale, bool IsAlpha)
    {
        if (!IsAlpha || !IsSkinPart(Tri.V[0].PartId))
        {
            RasterTri(Tri, OffX, OffY, OffZ, Scale, false);
            return;
        }
        float Sx[3], Sy[3], Sz[3];
        for (int K = 0; K < 3; ++K)
        {
            if (!Project(Tri.V[K].Px * Scale + OffX, Tri.V[K].Py * Scale + OffY, Tri.V[K].Pz * Scale + OffZ, Sx[K], Sy[K], Sz[K])) return;
        }
        AlphaQueue.push_back({ (Sz[0] + Sz[1] + Sz[2]) * (1.0f / 3.0f), Tri, OffX, OffY, OffZ, Scale });
    };

    // 3. Draw opaque pass: internals (when X-ray, transformed by bodyM = BodyOffX/BodyOffY/kModelScale!) + rear wing + 4 rims/tyres + solid/highlighted body
    for (const auto& Tri : InternalsTris_)
    {
        if (XrayMode || ((Tri.V[0].PartId == PART_WING || Tri.V[0].PartId == PART_ACCENT) && State.Tune.RearWingEnabled))
        {
            const bool AlphaWing = XrayMode && (Tri.V[0].PartId == PART_WING || Tri.V[0].PartId == PART_ACCENT) && ((HighlightMask & (1u << Tri.V[0].PartId)) == 0u);
            SubmitTri(Tri, BodyOffX, BodyOffY, 0.0f, kModelScale, AlphaWing);
        }
    }

    const float Mounts[4][3] = {
        { ( 1.7274f - kXCenter) * kModelScale, kGroundLift * kModelScale, (-1.0475f) * kModelScale },
        { ( 1.7274f - kXCenter) * kModelScale, kGroundLift * kModelScale, ( 1.0475f) * kModelScale },
        { (-1.6686f - kXCenter) * kModelScale, kGroundLift * kModelScale, (-1.0475f) * kModelScale },
        { (-1.6686f - kXCenter) * kModelScale, kGroundLift * kModelScale, ( 1.0475f) * kModelScale },
    };
    const bool RimOpaque = !XrayMode || ((HighlightMask & (1u << PART_RIM)) != 0u);
    const bool TyreOpaque = !XrayMode || ((HighlightMask & (1u << PART_TIRE)) != 0u);
    for (int W = 0; W < 4; ++W)
    {
        const float SignZ = (Mounts[W][2] >= 0.0f) ? 1.0f : -1.0f;
        for (SceneTriangle Tri : RimTris_)
        {
            if (SignZ < 0.0f) for (int K = 0; K < 3; ++K) { Tri.V[K].Pz = -Tri.V[K].Pz; Tri.V[K].Nz = -Tri.V[K].Nz; }
            SubmitTri(Tri, Mounts[W][0], Mounts[W][1], Mounts[W][2], kModelScale * (0.34460f / 0.344818f), !RimOpaque);
        }
        for (SceneTriangle Tri : TyreTris_)
        {
            if (SignZ < 0.0f) for (int K = 0; K < 3; ++K) { Tri.V[K].Pz = -Tri.V[K].Pz; Tri.V[K].Nz = -Tri.V[K].Nz; }
            SubmitTri(Tri, Mounts[W][0], Mounts[W][1], Mounts[W][2], kModelScale, !TyreOpaque);
        }
    }

    for (const auto& Tri : BodyTris_)
    {
        const bool AlphaPass = XrayMode && ((HighlightMask & (1u << Tri.V[0].PartId)) == 0u);
        SubmitTri(Tri, BodyOffX, BodyOffY, 0.0f, kModelScale, AlphaPass);
    }

    if (XrayMode && !AlphaQueue.empty())
    {
        std::sort(AlphaQueue.begin(), AlphaQueue.end(), [](const AlphaTriItem& A, const AlphaTriItem& B) { return A.AvgZ > B.AvgZ; });
        for (const auto& Item : AlphaQueue)
        {
            RasterTri(Item.Tri, Item.OffX, Item.OffY, Item.OffZ, Item.Scale, true);
        }
    }

    // 4. Night preview discrete LED headlight clusters (4 outer corner + 3 bumper + 3 hood rally orbs)
    if (NightMode && State.Lighting.HeadlampMode > 0u)
    {
        const float Leds[10][4] = {
            { 1.79f, 0.61f, -0.76f, 14.0f }, { 1.79f, 0.61f,  0.76f, 14.0f },
            { 1.80f, 0.48f, -0.76f, 12.0f }, { 1.80f, 0.48f,  0.76f, 12.0f },
            { 1.82f, 0.49f, -0.18f, 15.0f }, { 1.82f, 0.49f,  0.00f, 15.0f }, { 1.82f, 0.49f,  0.18f, 15.0f },
            { 1.64f, 0.69f, -0.17f, 11.0f }, { 1.64f, 0.69f,  0.00f, 11.0f }, { 1.64f, 0.69f,  0.17f, 11.0f },
        };
        for (int L = 0; L < 10; ++L)
        {
            float Lsx, Lsy, Lsz;
            if (!Project(Leds[L][0], Leds[L][1] + RideLiftM, Leds[L][2], Lsx, Lsy, Lsz)) continue;
            const float Rad = Leds[L][3];
            const int X0 = std::max(0, static_cast<int>(Lsx - Rad * 2.2f));
            const int X1 = std::min(static_cast<int>(WidthPx) - 1, static_cast<int>(Lsx + Rad * 2.2f));
            const int Y0 = std::max(0, static_cast<int>(Lsy - Rad * 2.2f));
            const int Y1 = std::min(static_cast<int>(HeightPx) - 1, static_cast<int>(Lsy + Rad * 2.2f));
            for (int Y = Y0; Y <= Y1; ++Y)
            {
                for (int X = X0; X <= X1; ++X)
                {
                    const float D = std::hypot(static_cast<float>(X) - Lsx, static_cast<float>(Y) - Lsy);
                    const float Core = std::exp(-(D * D) / (Rad * Rad * 0.28f));
                    const float Halo = std::exp(-(D * D) / (Rad * Rad * 1.6f)) * 0.48f;
                    const float Add = (Core + Halo) * 255.0f;
                    const std::size_t P = (static_cast<std::size_t>(Y) * WidthPx + static_cast<std::size_t>(X)) * 4u;
                    OutRgba8[P + 0u] = static_cast<uint8_t>(std::min(255.0f, OutRgba8[P + 0u] + Add));
                    OutRgba8[P + 1u] = static_cast<uint8_t>(std::min(255.0f, OutRgba8[P + 1u] + Add));
                    OutRgba8[P + 2u] = static_cast<uint8_t>(std::min(255.0f, OutRgba8[P + 2u] + Add * 1.02f));
                }
            }
        }
    }
}

void FrontierOs3dScene::RenderScreensaverRgba8(
    uint32_t              SceneIndex,
    float                 TimeSec,
    uint32_t              WidthPx,
    uint32_t              HeightPx,
    std::vector<uint8_t>& OutRgba8)
{
    ScreensaverSim::RenderExactScreensaver(SceneIndex, TimeSec, WidthPx, HeightPx, OutRgba8);
}

} // namespace Frontier::Components::Instrumentation::FrontierOs

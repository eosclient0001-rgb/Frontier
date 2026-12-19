/*==========================================================================================================================================
                                                         TEXTUREPAINTSESSION.CPP
==========================================================================================================================================*/
// 🧩 Implementation of TexturePaintSession: 22 OpenPBR 1.1 channels, 8 layer kinds, Brush/Stamp/Text Studio presets, and 100% GPU dispatch.

#include "Engine/Workspaces/Texturing/TexturePaintSession.h"

#include "Engine/Constants/MathConstants.h"
#include "Engine/GeometricRaster/Texturing/VulkanTexturePaintRasterizer.h"
#include "Engine/Mathematics/AxisCoordinates.h"
#include "Engine/Mathematics/CoordinateSpace.h"

#include <algorithm>
#include <cmath>
#include <cstdio>

namespace Frontier::Workspaces
{

struct PaintGeometryCacheStorage
{
    uint32_t StrokeDabSequenceCounter = 0u;
};

namespace
{

constexpr std::array<PaintChannelDescriptor, TexturePaintSession::ChannelCount> PaintChannelEntries {{
    { PaintSurfaceChannel::Albedo,         PaintChannelGroup::Primary,  "Albedo",              "Surface Colour",        "Al",  { 232u, 194u, 122u, 255u },  0.0f,   1.0f,  1.0f,  true  },
    { PaintSurfaceChannel::Roughness,      PaintChannelGroup::Primary,  "Roughness",           "Microsurface Scatter",  "Ro",  { 154u, 154u, 154u, 255u },  0.02f,  1.0f,  0.42f, false },
    { PaintSurfaceChannel::Metalness,      PaintChannelGroup::Primary,  "Metalness",           "Conductor Mask",        "Me",  { 201u, 210u, 220u, 255u },  0.0f,   1.0f,  0.0f,  false },
    { PaintSurfaceChannel::Height,         PaintChannelGroup::Primary,  "Height",              "Displacement Relief",   "He",  { 127u, 127u, 255u, 255u }, -1.0f,   1.0f,  0.0f,  false },
    { PaintSurfaceChannel::NormalStrength, PaintChannelGroup::Primary,  "Normal",              "Tangent Perturbation",  "No",  { 143u, 143u, 255u, 255u },  0.0f,   2.0f,  1.0f,  false },
    { PaintSurfaceChannel::Occlusion,      PaintChannelGroup::Primary,  "Ambient Occlusion",   "Cavity Shadowing",      "AO",  { 185u, 185u, 185u, 255u },  0.0f,   1.0f,  1.0f,  false },
    { PaintSurfaceChannel::Opacity,        PaintChannelGroup::Primary,  "Opacity",             "Alpha Cutout Weight",   "Op",  { 217u, 217u, 217u, 255u },  0.0f,   1.0f,  1.0f,  false },
    { PaintSurfaceChannel::Specular,       PaintChannelGroup::Surface,  "Specular",            "Dielectric F0 Weight",  "Sp",  { 232u, 232u, 232u, 255u },  0.0f,   1.0f,  0.50f, false },
    { PaintSurfaceChannel::SpecColour,     PaintChannelGroup::Surface,  "Specular Tint",       "F0 Reflectance Tint",   "Sc",  { 255u, 255u, 255u, 255u },  0.0f,   1.0f,  1.0f,  true  },
    { PaintSurfaceChannel::Anisotropy,     PaintChannelGroup::Surface,  "Anisotropy",          "Directional Brush",     "An",  { 168u, 180u, 196u, 255u },  0.0f,   1.0f,  0.0f,  false },
    { PaintSurfaceChannel::Clearcoat,      PaintChannelGroup::Coat,     "Clearcoat",           "Lacquer Layer Weight",  "Cc",  { 207u, 227u, 255u, 255u },  0.0f,   1.0f,  0.0f,  false },
    { PaintSurfaceChannel::CoatRough,      PaintChannelGroup::Coat,     "Coat Roughness",      "Lacquer Micro-Scatter", "Cr",  { 143u, 163u, 191u, 255u },  0.02f,  1.0f,  0.15f, false },
    { PaintSurfaceChannel::Sheen,          PaintChannelGroup::Coat,     "Sheen",               "Grazing Velvet Fuzz",   "Sh",  { 230u, 201u, 240u, 255u },  0.0f,   1.0f,  0.0f,  false },
    { PaintSurfaceChannel::SheenRough,     PaintChannelGroup::Coat,     "Sheen Roughness",     "Fiber Scatter Width",   "Sr",  { 180u, 156u, 192u, 255u },  0.02f,  1.0f,  0.50f, false },
    { PaintSurfaceChannel::SheenColour,    PaintChannelGroup::Coat,     "Sheen Tint",          "Grazing Fuzz Colour",   "ShC", { 243u, 230u, 255u, 255u },  0.0f,   1.0f,  1.0f,  true  },
    { PaintSurfaceChannel::Iridescence,    PaintChannelGroup::Optics,   "Iridescence",         "Thin-Film Interference","Ir",  { 158u, 230u, 216u, 255u },  0.0f,   1.0f,  0.0f,  false },
    { PaintSurfaceChannel::IridFilm,       PaintChannelGroup::Optics,   "Iridescence Film",    "Film Thickness (nm)",   "If",  { 127u, 201u, 224u, 255u },  0.0f,   1.0f,  0.38f, false },
    { PaintSurfaceChannel::Transmission,   PaintChannelGroup::Optics,   "Transmission",        "Refractive Glass Pass", "Tr",  { 191u, 232u, 255u, 255u },  0.0f,   1.0f,  0.0f,  false },
    { PaintSurfaceChannel::Subsurface,     PaintChannelGroup::Optics,   "Thickness",           "Subsurface Scatter",    "Ss",  { 255u, 183u, 160u, 255u },  0.0f,   1.0f,  0.0f,  false },
    { PaintSurfaceChannel::SubsurfTint,    PaintChannelGroup::Optics,   "Attenuation Colour",  "Volume Absorption Tint","St",  { 255u, 217u, 204u, 255u },  0.0f,   1.0f,  1.0f,  true  },
    { PaintSurfaceChannel::Emissive,       PaintChannelGroup::Radiance, "Emissive",            "Self-Luminous Colour",  "Em",  { 255u, 122u, 59u,  255u },  0.0f,   1.0f,  0.0f,  true  },
    { PaintSurfaceChannel::GlowPower,      PaintChannelGroup::Radiance, "Emissive Intensity",  "Radiance Multiplier",   "Gp",  { 255u, 176u, 122u, 255u },  0.0f,   4.0f,  1.0f,  false },
}};

constexpr std::array<const char*, 5u> PaintGroupLabels {{
    "Core",
    "Surface",
    "Coat",
    "Optics",
    "Emission",
}};

constexpr std::array<PaintStudyDescriptor, 5u> PaintStudyEntries {{
    { PaintStudyAsset::UtahTeapot, "Utah Teapot", 4u, 32u },
    { PaintStudyAsset::ShaderBall, "Shader Ball", 4u, 18u },
    { PaintStudyAsset::ChamferBox, "Chamfer Box", 1u,  6u },
    { PaintStudyAsset::UvSphere,   "UV Sphere",   1u,  1u },
    { PaintStudyAsset::TorusKnot,  "Torus Knot",  1u,  1u },
}};

constexpr std::array<const char*, 4u> TeapotPartNames {{
    "Body",
    "Lid",
    "Handle",
    "Spout",
}};

constexpr std::array<BrushLibraryPresetDescriptor, 12u> BrushLibraryEntries {{
    { 0u,  "Round Studio #2",      "Brush",  BrushTipShape::Round,    16, 0.84f, 0.10f, 0.92f, 0.28f, { 232u, 194u, 122u, 255u } },
    { 1u,  "Rigger Liner #0",      "Liner",  BrushTipShape::Round,     8, 0.92f, 0.07f, 0.98f, 0.48f, { 143u, 184u, 222u, 255u } },
    { 2u,  "Filbert Soft #8",      "Brush",  BrushTipShape::Round,    22, 0.58f, 0.14f, 0.78f, 0.22f, { 216u, 144u, 168u, 255u } },
    { 3u,  "Flat Shader #10",      "Shader", BrushTipShape::Chisel,   24, 0.78f, 0.12f, 0.85f, 0.20f, { 118u, 178u, 216u, 255u } },
    { 4u,  "Bright Stiff #14",     "Bristle",BrushTipShape::Chisel,   28, 0.86f, 0.16f, 0.90f, 0.18f, { 235u, 152u,  62u, 255u } },
    { 5u,  "Fan Blender #6",       "Blender",BrushTipShape::Sponge,   34, 0.36f, 0.20f, 0.62f, 0.30f, { 158u, 230u, 216u, 255u } },
    { 6u,  "Hog Bristle Flat #12", "Bristle",BrushTipShape::Chisel,   26, 0.76f, 0.14f, 0.88f, 0.24f, { 239u, 244u, 207u, 255u } },
    { 7u,  "Sumi Ink Wash",        "Wash",   BrushTipShape::Round,    30, 0.44f, 0.11f, 0.72f, 0.36f, { 180u, 190u, 206u, 255u } },
    { 8u,  "Charcoal Stick",       "Dry",    BrushTipShape::Chalk,    24, 0.68f, 0.18f, 0.80f, 0.16f, { 200u, 164u, 128u, 255u } },
    { 9u,  "Chisel Marker",        "Marker", BrushTipShape::Chisel,   20, 0.90f, 0.08f, 0.94f, 0.26f, {  72u, 178u, 128u, 255u } },
    { 10u, "Airbrush Soft",        "Spray",  BrushTipShape::Round,    38, 0.22f, 0.15f, 0.56f, 0.20f, { 174u, 118u, 218u, 255u } },
    { 11u, "Splatter Texture",     "Spray",  BrushTipShape::Splatter, 32, 0.74f, 0.32f, 0.84f, 0.10f, { 255u, 122u,  59u, 255u } },
}};

constexpr std::array<const char*, 6u> FontPresetLabels {{
    "DM Sans",
    "Serif",
    "Mono",
    "Condensed",
    "Display",
    "Script",
}};

constexpr std::array<const char*, 12u> MaterialPresetNames {{
    "Ceramic Glaze",
    "Brushed Steel",
    "Hammered Copper",
    "Anodized Titanium",
    "Car Paint Clearcoat",
    "Velvet Fabric",
    "Jade Subsurface",
    "Volcanic Basalt",
    "Weathered Brass",
    "Carbon Fiber",
    "Gold Leaf",
    "Frosted Glass",
}};

constexpr std::array<const char*, 23u> PaintViewChannelLabels {{
    "3D Mesh",
    "Albedo",
    "Roughness",
    "Metalness",
    "Height",
    "Normal",
    "Ambient Occlusion",
    "Opacity",
    "Specular",
    "Specular Tint",
    "Anisotropy",
    "Clearcoat",
    "Coat Roughness",
    "Sheen",
    "Sheen Roughness",
    "Sheen Tint",
    "Iridescence",
    "Iridescence Film",
    "Transmission",
    "Thickness",
    "Attenuation Colour",
    "Emissive",
    "Emissive Intensity",
}};

constexpr std::array<const char*, 10u> PaintBlendLabels {{
    "Normal",
    "Multiply",
    "Screen",
    "Overlay",
    "Add",
    "Soft Light",
    "Darken",
    "Lighten",
    "Color Dodge",
    "Height Blend",
}};

constexpr std::array<ColorRgba, 8u> BrushQuickSwatches {{
    { 232u, 194u, 122u, 255u }, // Warm Gold
    { 225u,  75u,  75u, 255u }, // Signal Red
    { 235u, 152u,  62u, 255u }, // Amber Rust
    {  72u, 178u, 128u, 255u }, // Oxide Mint
    {  82u, 148u, 232u, 255u }, // Cobalt Blue
    { 174u, 118u, 218u, 255u }, // Violet Ink
    { 244u, 245u, 248u, 255u }, // Pure White
    {  24u,  26u,  30u, 255u }, // Carbon Black
}};

void EnablePrimaryFourChannels(std::array<bool, PaintLayerEntry::ChannelCount>& Channels) noexcept
{
    Channels.fill(false);
    Channels[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)]    = true;
    Channels[static_cast<std::size_t>(PaintSurfaceChannel::Roughness)] = true;
    Channels[static_cast<std::size_t>(PaintSurfaceChannel::Metalness)] = true;
    Channels[static_cast<std::size_t>(PaintSurfaceChannel::Height)]    = true;
}

void InitializeDefaultLayerChannels(PaintLayerEntry& Layer) noexcept
{
    for (std::size_t I = 0u; I < PaintLayerEntry::ChannelCount; ++I)
    {
        Layer.ChannelScalars[I]      = PaintChannelEntries[I].DefaultScalar;
        Layer.ChannelOpacities[I]    = 1.0f;
        Layer.ChannelBlendMethods[I] = 0u; // Inherit
        Layer.ChannelTints[I]        = PaintChannelEntries[I].SwatchTint;
        Layer.ExpandedChannels[I]    = false;
    }
    Layer.ChannelTints[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)] = Layer.PrimerTint;
}

[[nodiscard]] float HashDeterministicFloat01(uint32_t Seed) noexcept
{
    uint32_t State = Seed * 747796405u + 2891336453u;
    State = ((State >> ((State >> 28u) + 4u)) ^ State) * 277803737u;
    State = (State >> 22u) ^ State;
    return static_cast<float>(State & 0x00FFFFFFu) / static_cast<float>(0x01000000u);
}

[[nodiscard]] ColorRgba LerpColorRgba(ColorRgba A, ColorRgba B, float T) noexcept
{
    const float ClampedT = std::clamp(T, 0.0f, 1.0f);
    const auto LerpByte = [ClampedT](uint8_t C0, uint8_t C1) noexcept -> uint8_t
    {
        const float V = static_cast<float>(C0) + (static_cast<float>(C1) - static_cast<float>(C0)) * ClampedT;
        return static_cast<uint8_t>(std::lround(std::clamp(V, 0.0f, 255.0f)));
    };
    return ColorRgba{
        LerpByte(A.Red,   B.Red),
        LerpByte(A.Green, B.Green),
        LerpByte(A.Blue,  B.Blue),
        LerpByte(A.Alpha, B.Alpha),
    };
}

[[nodiscard]] PaintSurfaceHitReading InterpolateSurfaceHit(
    const PaintSurfaceHitReading& A,
    const PaintSurfaceHitReading& B,
    float                         T) noexcept
{
    PaintSurfaceHitReading Out = B;
    Out.Hit = A.Hit || B.Hit;
    float Du = B.U - A.U;
    if (Du >  0.5f) Du -= 1.0f;
    if (Du < -0.5f) Du += 1.0f;
    float Dv = B.V - A.V;
    if (Dv >  0.5f) Dv -= 1.0f;
    if (Dv < -0.5f) Dv += 1.0f;
    Out.U = A.U + Du * T;
    Out.U -= std::floor(Out.U);
    Out.V = A.V + Dv * T;
    Out.V -= std::floor(Out.V);

    Out.WorldX = A.WorldX + (B.WorldX - A.WorldX) * T;
    Out.WorldY = A.WorldY + (B.WorldY - A.WorldY) * T;
    Out.WorldZ = A.WorldZ + (B.WorldZ - A.WorldZ) * T;

    float Nx = A.NormalX + (B.NormalX - A.NormalX) * T;
    float Ny = A.NormalY + (B.NormalY - A.NormalY) * T;
    float Nz = A.NormalZ + (B.NormalZ - A.NormalZ) * T;
    const float NLen = std::max(1.0e-5f, std::sqrt(Nx * Nx + Ny * Ny + Nz * Nz));
    Out.NormalX = Nx / NLen;
    Out.NormalY = Ny / NLen;
    Out.NormalZ = Nz / NLen;

    float Tx = A.TangentX + (B.TangentX - A.TangentX) * T;
    float Ty = A.TangentY + (B.TangentY - A.TangentY) * T;
    float Tz = A.TangentZ + (B.TangentZ - A.TangentZ) * T;
    const float TLen = std::max(1.0e-5f, std::sqrt(Tx * Tx + Ty * Ty + Tz * Tz));
    Out.TangentX       = Tx / TLen;
    Out.TangentY       = Ty / TLen;
    Out.TangentZ       = Tz / TLen;
    Out.ScreenNormX    = A.ScreenNormX + (B.ScreenNormX - A.ScreenNormX) * T;
    Out.ScreenNormY    = A.ScreenNormY + (B.ScreenNormY - A.ScreenNormY) * T;
    Out.FromThreeDView = A.FromThreeDView || B.FromThreeDView;
    return Out;
}

struct EvaluatedCameraProjectionFrame
{
    Mathematics::Axis3D Eye        {};
    Mathematics::Axis3D Right      {};
    Mathematics::Axis3D Up         {};
    Mathematics::Axis3D Forward    {};
    float               TanHalfFov = 0.378868f; // tan(41.5 deg * 0.5)
    float               Aspect     = 1.333333f;
    uint32_t            ViewW      = 1024u;
    uint32_t            ViewH      = 768u;
};

[[nodiscard]] EvaluatedCameraProjectionFrame EvaluateSessionCameraProjection(
    const TexturePaintSession&                            Session,
    const GeometricRaster::VulkanTexturePaintRasterizer* Rasterizer) noexcept
{
    EvaluatedCameraProjectionFrame Frame {};
    if (Rasterizer != nullptr)
    {
        Frame.ViewW = std::max(128u, Rasterizer->QuerySpatialWidthPx());
        Frame.ViewH = std::max(128u, Rasterizer->QuerySpatialHeightPx());
    }
    Frame.Aspect     = static_cast<float>(Frame.ViewW) / static_cast<float>(Frame.ViewH);
    Frame.TanHalfFov = std::tan(41.5f * 0.5f * Frontier::Constants::DegToRadFloat);

    const Mathematics::Axis3D Pivot { Session.CameraPivotX, Session.CameraPivotY, Session.CameraPivotZ };
    const Mathematics::WorldCoordinateBasis Basis = Mathematics::WorldCoordinateBasis::RightHandedZUp;
    Frame.Eye = Pivot + Mathematics::EvaluateOrbitOffsetFromAngles(
        Session.CameraDistanceMeters, Session.CameraYawRadians, Session.CameraPitchRadians, Basis);
    Mathematics::EvaluateOrthonormalCameraBasis(Frame.Eye, Pivot, Basis, Frame.Right, Frame.Up, Frame.Forward);
    return Frame;
}

void PopulateDabCameraProjection(
    PaintStrokeDabSpec&                  Dab,
    const EvaluatedCameraProjectionFrame& Cam,
    const PaintBrushProfile&             Brush,
    float                                PixelRadius,
    float                                ScreenNormX,
    float                                ScreenNormY,
    bool                                 UseExplicitScreenCenter) noexcept
{
    Dab.CameraEyeX            = Cam.Eye.X;
    Dab.CameraEyeY            = Cam.Eye.Y;
    Dab.CameraEyeZ            = Cam.Eye.Z;
    Dab.CameraRightX          = Cam.Right.X;
    Dab.CameraRightY          = Cam.Right.Y;
    Dab.CameraRightZ          = Cam.Right.Z;
    Dab.CameraUpX             = Cam.Up.X;
    Dab.CameraUpY             = Cam.Up.Y;
    Dab.CameraUpZ             = Cam.Up.Z;
    Dab.CameraForwardX        = Cam.Forward.X;
    Dab.CameraForwardY        = Cam.Forward.Y;
    Dab.CameraForwardZ        = Cam.Forward.Z;
    Dab.CameraTanHalfFov      = Cam.TanHalfFov;
    Dab.CameraAspect          = Cam.Aspect;
    Dab.ViewportWidthPx       = Cam.ViewW;
    Dab.ViewportHeightPx      = Cam.ViewH;
    Dab.HasCameraProjection   = true;
    Dab.DepthOcclusionEnabled = Brush.CameraOcclusionEnabled;

    const float ClampedRadiusPx = std::clamp(PixelRadius, 2.0f, 384.0f);
    Dab.ScreenHalfSpanNormX = ClampedRadiusPx / static_cast<float>(Cam.ViewW);
    Dab.ScreenHalfSpanNormY = ClampedRadiusPx / static_cast<float>(Cam.ViewH);

    if (UseExplicitScreenCenter)
    {
        Dab.ScreenCenterNormX = ScreenNormX;
        Dab.ScreenCenterNormY = ScreenNormY;
    }
    else
    {
        const float Rx = Dab.WorldX - Cam.Eye.X;
        const float Ry = Dab.WorldY - Cam.Eye.Y;
        const float Rz = Dab.WorldZ - Cam.Eye.Z;
        const float Cz = std::max(0.05f, Rx * Cam.Forward.X + Ry * Cam.Forward.Y + Rz * Cam.Forward.Z);
        const float Cx = Rx * Cam.Right.X + Ry * Cam.Right.Y + Rz * Cam.Right.Z;
        const float Cy = Rx * Cam.Up.X    + Ry * Cam.Up.Y    + Rz * Cam.Up.Z;
        Dab.ScreenCenterNormX = 0.5f + 0.5f * (Cx / (Cz * Cam.Aspect * Cam.TanHalfFov));
        Dab.ScreenCenterNormY = 0.5f - 0.5f * (Cy / (Cz * Cam.TanHalfFov));
    }
}

void PopulateStampCameraProjection(
    PaintStampPlacement&                 St,
    const EvaluatedCameraProjectionFrame& Cam,
    const PaintBrushProfile&             Brush,
    float                                ScreenNormX,
    float                                ScreenNormY,
    bool                                 UseExplicitScreenCenter) noexcept
{
    St.CameraEyeX            = Cam.Eye.X;
    St.CameraEyeY            = Cam.Eye.Y;
    St.CameraEyeZ            = Cam.Eye.Z;
    St.CameraRightX          = Cam.Right.X;
    St.CameraRightY          = Cam.Right.Y;
    St.CameraRightZ          = Cam.Right.Z;
    St.CameraUpX             = Cam.Up.X;
    St.CameraUpY             = Cam.Up.Y;
    St.CameraUpZ             = Cam.Up.Z;
    St.CameraForwardX        = Cam.Forward.X;
    St.CameraForwardY        = Cam.Forward.Y;
    St.CameraForwardZ        = Cam.Forward.Z;
    St.CameraTanHalfFov      = Cam.TanHalfFov;
    St.CameraAspect          = Cam.Aspect;
    St.ViewportWidthPx       = Cam.ViewW;
    St.ViewportHeightPx      = Cam.ViewH;
    St.HasCameraProjection   = true;
    St.DepthOcclusionEnabled = Brush.CameraOcclusionEnabled;

    const float MinDim      = static_cast<float>(std::min(Cam.ViewW, Cam.ViewH));
    const float HalfSizePx  = std::max(6.0f, St.Scale * 0.28f * MinDim);
    St.ScreenHalfSpanNormX  = HalfSizePx / static_cast<float>(Cam.ViewW);
    St.ScreenHalfSpanNormY  = HalfSizePx / static_cast<float>(Cam.ViewH);

    if (UseExplicitScreenCenter)
    {
        St.ScreenCenterNormX = ScreenNormX;
        St.ScreenCenterNormY = ScreenNormY;
    }
    else
    {
        const float Rx = St.WorldX - Cam.Eye.X;
        const float Ry = St.WorldY - Cam.Eye.Y;
        const float Rz = St.WorldZ - Cam.Eye.Z;
        const float Cz = std::max(0.05f, Rx * Cam.Forward.X + Ry * Cam.Forward.Y + Rz * Cam.Forward.Z);
        const float Cx = Rx * Cam.Right.X + Ry * Cam.Right.Y + Rz * Cam.Right.Z;
        const float Cy = Rx * Cam.Up.X    + Ry * Cam.Up.Y    + Rz * Cam.Up.Z;
        St.ScreenCenterNormX = 0.5f + 0.5f * (Cx / (Cz * Cam.Aspect * Cam.TanHalfFov));
        St.ScreenCenterNormY = 0.5f - 0.5f * (Cy / (Cz * Cam.TanHalfFov));
    }
}

[[nodiscard]] PaintStrokeDabSpec ConstructStrokeDabFromBrush(
    const PaintBrushProfile&      Brush,
    const PaintSurfaceHitReading& Hit,
    bool                          EraserMode,
    bool                          ThreeDProjected,
    float                         StrokeDirectionRad,
    uint32_t                      SequenceOrdinal) noexcept
{
    PaintStrokeDabSpec Dab {};
    Dab.U               = Hit.U;
    Dab.V               = Hit.V;
    Dab.WorldX          = Hit.WorldX;
    Dab.WorldY          = Hit.WorldY;
    Dab.WorldZ          = Hit.WorldZ;
    Dab.NormalX         = Hit.NormalX;
    Dab.NormalY         = Hit.NormalY;
    Dab.NormalZ         = Hit.NormalZ;
    Dab.PartFilter    = -1;
    Dab.ThreeDProj    = ThreeDProjected;
    Dab.EraserMode    = EraserMode;
    Dab.EraseStrength = Brush.EraserStrength;
    Dab.TipShape      = EraserMode && !Brush.EraseWithBrush ? BrushTipShape::Round : Brush.TipShape;
    Dab.UseCustomTip  = !EraserMode && Brush.UseCustomGpuStamp && (Brush.TipShape == BrushTipShape::CustomImage);

    const float RandSize  = (HashDeterministicFloat01(SequenceOrdinal * 17u + 3u) * 2.0f - 1.0f) * Brush.SizeJitter;
    const float RandAng   = (HashDeterministicFloat01(SequenceOrdinal * 31u + 7u) * 2.0f - 1.0f) * Brush.AngleJitterDeg;
    const float RandScatX = (HashDeterministicFloat01(SequenceOrdinal * 47u + 11u) * 2.0f - 1.0f) * Brush.PositionScatter * 0.035f;
    const float RandScatY = (HashDeterministicFloat01(SequenceOrdinal * 61u + 19u) * 2.0f - 1.0f) * Brush.PositionScatter * 0.035f;
    const float RandOp    = 1.0f - HashDeterministicFloat01(SequenceOrdinal * 79u + 23u) * Brush.OpacityJitter;

    const int32_t BasePxRadius = EraserMode ? Brush.EraserRadius : Brush.PixelRadius;
    const float   SizeScale    = std::max(0.15f, 1.0f + RandSize);
    Dab.RadiusUv               = std::clamp((static_cast<float>(BasePxRadius) / 380.0f) * SizeScale, 0.004f, 0.35f);
    Dab.WorldRadius            = std::clamp(Brush.SizeMeters * 0.42f * SizeScale * (static_cast<float>(BasePxRadius) / 26.0f), 0.012f, 0.85f);
    Dab.U                      = Dab.U + RandScatX - std::floor(Dab.U + RandScatX);
    Dab.V                      = Dab.V + RandScatY - std::floor(Dab.V + RandScatY);
    Dab.WorldX                += RandScatX * 0.45f;
    Dab.WorldY                += RandScatY * 0.45f;

    const float BaseAngleDeg = Brush.TipAngleDeg + (Brush.FollowStrokeDirection ? (StrokeDirectionRad * (180.0f / Frontier::Constants::PiFloat)) : 0.0f);
    Dab.TipAngleDeg          = BaseAngleDeg + RandAng;
    Dab.TipRoundness         = std::clamp(Brush.TipRoundness, 0.10f, 1.0f);
    Dab.Hardness             = EraserMode ? Brush.EraserHardness : Brush.Hardness;

    const float BaseOpacity  = EraserMode ? Brush.EraserStrength : (Brush.Opacity * Brush.DeliveryRate);
    Dab.Opacity              = std::clamp(BaseOpacity * std::max(Brush.MinOpacityFloor, RandOp), 0.02f, 1.0f);

    ColorRgba DabColor = Brush.InkColor;
    if (!EraserMode && Brush.ColourDynamicRule != 0u)
    {
        const float Span = static_cast<float>(std::max(1, Brush.GradientSpanDabs));
        float MixT = 0.0f;
        if (Brush.ColourDynamicRule == 1u) // Foreground <-> Secondary over stroke
        {
            const float RawT = static_cast<float>(SequenceOrdinal) / Span;
            MixT = (Brush.GradientWrapStyle == 1u)
                ? std::abs(std::fmod(RawT, 2.0f) - 1.0f)
                : std::clamp(RawT, 0.0f, 1.0f);
        }
        else // Per-dab jitter between Foreground and Secondary
        {
            MixT = HashDeterministicFloat01(SequenceOrdinal * 97u + 41u);
        }
        DabColor = LerpColorRgba(Brush.InkColor, Brush.SecondaryColor, MixT);
    }
    if (!EraserMode && (Brush.LightnessJitter > 0.001f || Brush.HueJitter > 0.001f))
    {
        const float LumShift = (HashDeterministicFloat01(SequenceOrdinal * 113u + 53u) * 2.0f - 1.0f) * Brush.LightnessJitter * 65.0f;
        DabColor.Red   = static_cast<uint8_t>(std::clamp(static_cast<float>(DabColor.Red)   + LumShift, 0.0f, 255.0f));
        DabColor.Green = static_cast<uint8_t>(std::clamp(static_cast<float>(DabColor.Green) + LumShift, 0.0f, 255.0f));
        DabColor.Blue  = static_cast<uint8_t>(std::clamp(static_cast<float>(DabColor.Blue)  + LumShift, 0.0f, 255.0f));
    }
    Dab.Tint       = DabColor;
    Dab.Roughness  = Brush.Roughness;
    Dab.Metalness  = Brush.Metalness;
    Dab.HeightGain = Brush.HeightRelief;
    Dab.GrainDepth = Brush.GrainDepth;
    Dab.GrainScale = Brush.GrainScale;
    return Dab;
}

} // namespace

//------------------------------------------------------------------------------------------------------------------------
//                                               LAYER ENTRY METHODS
//------------------------------------------------------------------------------------------------------------------------

std::size_t PaintLayerEntry::CountActiveChannels() const noexcept
{
    std::size_t Total = 0u;
    for (bool Enabled : ActiveChannels)
    {
        if (Enabled)
        {
            ++Total;
        }
    }
    return Total;
}

std::string PaintLayerEntry::FormatSubtitle() const
{
    const std::size_t ChCount = CountActiveChannels();
    const char* BlendStr = "normal";
    switch (BlendMethod)
    {
        case PaintBlendMethod::Multiply:    BlendStr = "multiply";     break;
        case PaintBlendMethod::Screen:      BlendStr = "screen";       break;
        case PaintBlendMethod::Overlay:     BlendStr = "overlay";      break;
        case PaintBlendMethod::Add:         BlendStr = "add";          break;
        case PaintBlendMethod::SoftLight:   BlendStr = "soft light";   break;
        case PaintBlendMethod::Darken:      BlendStr = "darken";       break;
        case PaintBlendMethod::Lighten:     BlendStr = "lighten";      break;
        case PaintBlendMethod::ColorDodge:  BlendStr = "color dodge";  break;
        case PaintBlendMethod::HeightBlend: BlendStr = "height blend"; break;
        case PaintBlendMethod::Normal:
        default:                            BlendStr = "normal";       break;
    }

    char Buf[96];
    const int OpPct = static_cast<int>(std::lround(Opacity * 100.0f));
    if (Category == PaintLayerCategory::Folder)
    {
        std::snprintf(Buf, sizeof(Buf), "folder · %s · %d%%", BlendStr, OpPct);
    }
    else if (PartFilter >= 0 && PartFilter < 4)
    {
        std::snprintf(Buf, sizeof(Buf), "%s · %d%% · %zu ch · %s", BlendStr, OpPct, ChCount, TeapotPartNames[static_cast<std::size_t>(PartFilter)]);
    }
    else
    {
        std::snprintf(Buf, sizeof(Buf), "%s · %d%% · %zu ch", BlendStr, OpPct, ChCount);
    }
    return std::string(Buf);
}

//------------------------------------------------------------------------------------------------------------------------
//                                              SESSION LIFECYCLE & SETUP
//------------------------------------------------------------------------------------------------------------------------

TexturePaintSession::TexturePaintSession() noexcept
    : GeometryCache(std::make_unique<PaintGeometryCacheStorage>())
{
    ResetDefaults();
}

TexturePaintSession::~TexturePaintSession() noexcept = default;

void TexturePaintSession::ResetDefaults() noexcept
{
    DocumentName      = "Teapot Paint";
    ResolutionPx      = 512u;
    Study             = PaintStudyAsset::UtahTeapot;
    CustomStudyMeshPath.clear();
    ViewportLayout    = PaintViewportLayout::ThreeDOnly;
    ViewChannelIndex  = 0u;
    ActiveTool        = PaintToolCategory::Brush;
    InspectorTab      = BrushInspectorTab::Brush;
    InspectorSubTab   = BrushDetailSubTab::LibraryGrid;
    WireframeOverlay  = false;
    MeshPartsExpanded = false;
    LayerFilter       = PaintFilterTab::AllLayers;
    SearchQuery.clear();
    ChannelQuery.clear();
    BrushLibraryQuery.clear();
    StatusBanner      = "Vulkan GPU";
    InspectorStatus   = "Saved locally";
    ChannelGroupOpen  = { true, false, false, false, false };

    HoverSurfaceHit   = PaintSurfaceHitReading{};
    PreviousStrokeHit = PaintSurfaceHitReading{};
    StrokeActive      = false;
    ActiveCurvePoints3D.clear();

    ResetOrbitCamera();

    UndoHistory.clear();
    RedoHistory.clear();
    Layers.clear();

    // Layer 0 (bottom): Base Ceramic Coat (Fill layer)
    PaintLayerEntry CeramicCoat {};
    CeramicCoat.Id               = 1u;
    CeramicCoat.Category         = PaintLayerCategory::Fill;
    CeramicCoat.Name             = "Base Ceramic Coat";
    CeramicCoat.PrimerTint       = ColorRgba{ 196u, 200u, 208u, 255u };
    CeramicCoat.InspectedChannel = PaintSurfaceChannel::Albedo;
    EnablePrimaryFourChannels(CeramicCoat.ActiveChannels);
    InitializeDefaultLayerChannels(CeramicCoat);
    CeramicCoat.ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Roughness)] = 0.28f;
    CeramicCoat.ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Metalness)] = 0.04f;
    CeramicCoat.PatternRepeats = 1;
    Layers.push_back(std::move(CeramicCoat));

    // Layer 1 (top, selected): Hand Painted Layer (Paint layer with GPU starter strokes)
    PaintLayerEntry HandPainted {};
    HandPainted.Id               = 2u;
    HandPainted.Category         = PaintLayerCategory::Paint;
    HandPainted.Name             = "Hand Painted Layer";
    HandPainted.PrimerTint       = ColorRgba{ 232u, 194u, 122u, 255u };
    HandPainted.InspectedChannel = PaintSurfaceChannel::Albedo;
    EnablePrimaryFourChannels(HandPainted.ActiveChannels);
    InitializeDefaultLayerChannels(HandPainted);
    HandPainted.ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Roughness)] = 0.24f;
    HandPainted.ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Metalness)] = 0.65f;
    HandPainted.ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Height)]    = 0.18f;

    for (int Step = 0; Step < 18; ++Step)
    {
        const float T = static_cast<float>(Step) / 17.0f;
        PaintStrokeDabSpec Dab {};
        Dab.U          = 0.14f + T * 0.72f;
        Dab.V          = 0.46f + 0.10f * std::sin(T * Frontier::Constants::TauFloat);
        Dab.RadiusUv   = 0.072f - 0.02f * std::abs(T - 0.5f);
        Dab.Hardness   = 0.68f;
        Dab.Opacity    = 0.88f;
        Dab.Tint       = ColorRgba{ 232u, 194u, 122u, 255u };
        Dab.Roughness  = 0.22f;
        Dab.Metalness  = 0.72f;
        Dab.HeightGain = 0.16f;
        Dab.ThreeDProj = false;
        HandPainted.StrokeDabs.push_back(Dab);
    }
    for (int Step = 0; Step < 12; ++Step)
    {
        const float T = static_cast<float>(Step) / 11.0f;
        PaintStrokeDabSpec AccentDab {};
        AccentDab.U          = 0.20f + T * 0.58f;
        AccentDab.V          = 0.64f - 0.06f * std::cos(T * Frontier::Constants::PiFloat);
        AccentDab.RadiusUv   = 0.050f;
        AccentDab.Hardness   = 0.74f;
        AccentDab.Opacity    = 0.82f;
        AccentDab.Tint       = ColorRgba{ 78u, 152u, 196u, 255u };
        AccentDab.Roughness  = 0.30f;
        AccentDab.Metalness  = 0.25f;
        AccentDab.HeightGain = 0.10f;
        AccentDab.ThreeDProj = false;
        HandPainted.StrokeDabs.push_back(AccentDab);
    }
    Layers.push_back(std::move(HandPainted));

    SelectedLayerId  = 2u;
    NextLayerId      = 3u;
    NextStampId      = 1u;
    NextGradientPtId = 3u;
    ++UndoEpoch;
    ++ContentRevision;

    Brush = PaintBrushProfile{};
    EnablePrimaryFourChannels(Brush.PaintChannels);
    EnablePrimaryFourChannels(Brush.EraseChannels);
    EnablePrimaryFourChannels(Brush.FillChannels);

    Brush.Curves[0] = { { 0.0f, 1.0f }, { 0.45f, 0.86f }, { 0.80f, 0.35f }, { 1.0f, 0.0f } };
    Brush.Curves[1] = { { 0.0f, 1.0f }, { 0.50f, 1.00f }, { 1.0f, 1.00f } };
    Brush.Curves[2] = { { 0.0f, 1.0f }, { 0.50f, 1.00f }, { 1.0f, 1.00f } };
    Brush.Curves[3] = { { 0.0f, 0.5f }, { 0.50f, 0.50f }, { 1.0f, 0.50f } };
}

void TexturePaintSession::SelectTool(PaintToolCategory Tool) noexcept
{
    ActiveTool   = Tool;
    StrokeActive = false;
    switch (Tool)
    {
        case PaintToolCategory::Brush:      InspectorTab = BrushInspectorTab::Brush;    break;
        case PaintToolCategory::Eraser:     InspectorTab = BrushInspectorTab::Erase;    break;
        case PaintToolCategory::Fill:       InspectorTab = BrushInspectorTab::Fill;     break;
        case PaintToolCategory::Gradient3D: InspectorTab = BrushInspectorTab::Gradient; break;
        case PaintToolCategory::Curve3D:    InspectorTab = BrushInspectorTab::Curve;    break;
        case PaintToolCategory::Stamp:      InspectorTab = BrushInspectorTab::Stamp;    break;
        case PaintToolCategory::Text:       InspectorTab = BrushInspectorTab::Text;     break;
        case PaintToolCategory::Sample:     InspectorTab = BrushInspectorTab::Pick;     break;
        case PaintToolCategory::Move:       InspectorTab = BrushInspectorTab::Move;     break;
        default:                            InspectorTab = BrushInspectorTab::Brush;    break;
    }
}

void TexturePaintSession::SelectStudy(PaintStudyAsset NextStudy) noexcept
{
    if (static_cast<std::size_t>(NextStudy) < PaintStudyEntries.size() && (Study != NextStudy || !CustomStudyMeshPath.empty()))
    {
        Study = NextStudy;
        CustomStudyMeshPath.clear();
        ActiveCurvePoints3D.clear();
        ResetOrbitCamera();
        ++UndoEpoch;
        ++ContentRevision;
    }
}

void TexturePaintSession::AssignResolution(uint32_t NextResPx) noexcept
{
    if (NextResPx == 512u || NextResPx == 1024u || NextResPx == 2048u || NextResPx == 4096u)
    {
        PushUndoSnapshot();
        ResolutionPx    = NextResPx;
        InspectorStatus = "Resolution updated (GPU)";
        ++UndoEpoch;
        ++ContentRevision;
    }
}

void TexturePaintSession::SelectBrushPreset(uint32_t PresetIndex) noexcept
{
    if (PresetIndex >= BrushLibraryEntries.size())
    {
        return;
    }
    const auto& Preset      = BrushLibraryEntries[PresetIndex];
    Brush.ActivePresetIndex = PresetIndex;
    Brush.TipShape          = Preset.TipShape;
    Brush.PixelRadius       = Preset.PixelRadius;
    Brush.Hardness          = Preset.Hardness;
    Brush.Spacing           = Preset.Spacing;
    Brush.DeliveryRate      = Preset.Delivery;
    Brush.Stabilizer        = Preset.Stabilizer;
    InspectorStatus         = std::string(Preset.Label) + " selected";
}

void TexturePaintSession::SelectTextFont(uint32_t FontIndex) noexcept
{
    if (FontIndex < FontPresetLabels.size())
    {
        Brush.TextFontIndex = FontIndex;
        if (auto* Sel = AccessSelectedLayer())
        {
            Sel->TextFontIndex = FontIndex;
            for (auto& St : Sel->Stamps)
            {
                if ((St.SourceKind == 2u || Sel->Category == PaintLayerCategory::Text) &&
                    (St.Id == Sel->SelectedStampId || Sel->SelectedStampId == 0u))
                {
                    St.TextFontIndex = FontIndex;
                }
            }
            ++UndoEpoch;
            ++ContentRevision;
        }
        InspectorStatus = std::string("Font: ") + FontPresetLabels[FontIndex];
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                              CAMERA & GEOMETRY PREPARATION
//------------------------------------------------------------------------------------------------------------------------

void TexturePaintSession::ResetOrbitCamera() noexcept
{
    CameraYawRadians     = 0.68f;
    CameraPitchRadians   = 0.34f;
    CameraDistanceMeters = 2.08f;
    CameraPivotX         = 0.0f;
    CameraPivotY         = 0.0f;
    CameraPivotZ         = 0.44f;
    UvZoomFraction       = 1.0f;
    UvPanOffsetU         = 0.0f;
    UvPanOffsetV         = 0.0f;
}

void TexturePaintSession::OrbitCameraByDelta(float DeltaYawRad, float DeltaPitchRad) noexcept
{
    CameraYawRadians  += DeltaYawRad;
    CameraPitchRadians = std::clamp(CameraPitchRadians + DeltaPitchRad, -1.42f, 1.42f);
}

void TexturePaintSession::PanCameraByDelta(float RightMeters, float UpMeters) noexcept
{
    const float Cy = std::cos(CameraYawRadians);
    const float Sy = std::sin(CameraYawRadians);
    CameraPivotX += -Sy * RightMeters;
    CameraPivotY +=  Cy * RightMeters;
    CameraPivotZ +=  UpMeters;
}

void TexturePaintSession::ZoomCameraByFactor(float ScaleMultiplier) noexcept
{
    CameraDistanceMeters = std::clamp(CameraDistanceMeters * ScaleMultiplier, 0.45f, 12.0f);
}

void TexturePaintSession::EnsureStudyGeometryPrepared()
{
    if (!GeometryCache)
    {
        GeometryCache = std::make_unique<PaintGeometryCacheStorage>();
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                              UNDO / REDO & LAYER STACK
//------------------------------------------------------------------------------------------------------------------------

void TexturePaintSession::PushUndoSnapshot() noexcept
{
    if (UndoHistory.size() >= 32u)
    {
        UndoHistory.erase(UndoHistory.begin());
    }
    UndoHistory.push_back(PaintDocumentSnapshot{ Layers, SelectedLayerId, NextLayerId, ResolutionPx, ActiveUvSetIndex });
    RedoHistory.clear();
}

bool TexturePaintSession::ApplyUndo() noexcept
{
    if (UndoHistory.empty())
    {
        return false;
    }
    RedoHistory.push_back(PaintDocumentSnapshot{ Layers, SelectedLayerId, NextLayerId, ResolutionPx, ActiveUvSetIndex });
    PaintDocumentSnapshot Prev = std::move(UndoHistory.back());
    UndoHistory.pop_back();
    Layers           = std::move(Prev.Layers);
    SelectedLayerId  = Prev.SelectedLayerId;
    NextLayerId      = Prev.NextLayerId;
    ResolutionPx     = Prev.ResolutionPx;
    ActiveUvSetIndex = Prev.ActiveUvSetIndex;
    InspectorStatus  = "Undone";
    ++UndoEpoch;
    ++ContentRevision;
    return true;
}

bool TexturePaintSession::ApplyRedo() noexcept
{
    if (RedoHistory.empty())
    {
        return false;
    }
    UndoHistory.push_back(PaintDocumentSnapshot{ Layers, SelectedLayerId, NextLayerId, ResolutionPx, ActiveUvSetIndex });
    PaintDocumentSnapshot Next = std::move(RedoHistory.back());
    RedoHistory.pop_back();
    Layers           = std::move(Next.Layers);
    SelectedLayerId  = Next.SelectedLayerId;
    NextLayerId      = Next.NextLayerId;
    ResolutionPx     = Next.ResolutionPx;
    ActiveUvSetIndex = Next.ActiveUvSetIndex;
    InspectorStatus  = "Redone";
    ++UndoEpoch;
    ++ContentRevision;
    return true;
}

void TexturePaintSession::SelectActiveUvSet(uint32_t UvSetOrdinal) noexcept
{
    const uint32_t Clamped = (UvSetOrdinal != 0u) ? 1u : 0u;
    if (ActiveUvSetIndex == Clamped)
    {
        return;
    }
    PushUndoSnapshot();
    ActiveUvSetIndex = Clamped;
    HoverSurfaceHit  = PaintSurfaceHitReading{};
    StrokeActive     = false;
    InspectorStatus  = (ActiveUvSetIndex == 1u)
        ? "UV1 active · non-overlapping disconnected islands"
        : "UV0 active · primary mesh UV channel";
    ++UndoEpoch;
    ++ContentRevision;
}

void TexturePaintSession::ClearSelectedLayerPaint() noexcept
{
    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked || Sel->Category == PaintLayerCategory::Folder)
    {
        return;
    }
    PushUndoSnapshot();
    Sel->StrokeDabs.clear();
    Sel->Stamps.clear();
    Sel->FloodFills.clear();
    Sel->SelectedStampId = 0u;
    InspectorStatus      = "Layer paint cleared";
    ++UndoEpoch;
    ++ContentRevision;
}

void TexturePaintSession::AddLayer(PaintLayerCategory Category) noexcept
{
    if (Layers.size() >= MaxLayerCount)
    {
        return;
    }
    PushUndoSnapshot();

    PaintLayerEntry Created {};
    Created.Id               = NextLayerId++;
    Created.Category         = Category;
    Created.InspectedChannel = PaintSurfaceChannel::Albedo;
    EnablePrimaryFourChannels(Created.ActiveChannels);
    InitializeDefaultLayerChannels(Created);

    if (const auto* Sel = InspectSelectedLayer())
    {
        if (Sel->Category == PaintLayerCategory::Folder)
        {
            Created.FolderOwnerId = Sel->Id;
        }
        else
        {
            Created.FolderOwnerId = Sel->FolderOwnerId;
        }
    }

    char NameBuf[64];
    switch (Category)
    {
        case PaintLayerCategory::Fill:
            std::snprintf(NameBuf, sizeof(NameBuf), "Fill Layer %u", Created.Id);
            Created.PrimerTint        = Brush.InkColor;
            Created.SecondaryFillTint = Brush.SecondaryColor;
            Created.UseCustomPattern  = Brush.UseCustomGpuPattern;
            Created.ChannelTints[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)] = Brush.InkColor;
            break;
        case PaintLayerCategory::Material:
            std::snprintf(NameBuf, sizeof(NameBuf), "Material Layer %u", Created.Id);
            Created.PrimerTint = ColorRgba{ 168u, 174u, 184u, 255u };
            Created.ChannelTints[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)] = Created.PrimerTint;
            Created.ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Metalness)] = 0.85f;
            Created.ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Roughness)] = 0.24f;
            break;
        case PaintLayerCategory::Stamp:
        {
            std::snprintf(NameBuf, sizeof(NameBuf), "Stamp Layer %u", Created.Id);
            Created.PrimerTint = Brush.StampTint;
            PaintStampPlacement St {};
            St.Id           = NextStampId++;
            St.Name         = Brush.UseCustomGpuStamp && !Brush.CustomStampTitle.empty() ? Brush.CustomStampTitle : Brush.ActiveStampName;
            St.SourceKind   = Brush.UseCustomGpuStamp ? 1u : 0u;
            St.ShapeOrdinal = GeometricRaster::VulkanTexturePaintRasterizer::ResolveStampPresetOrdinal(Brush.ActiveStampName);
            St.ThreeDProj   = false;
            St.U            = 0.50f;
            St.V            = 0.50f;
            St.Scale        = std::clamp(static_cast<float>(Brush.StampSizePx) / 256.0f, 0.08f, 1.2f);
            St.RotationDeg  = Brush.StampRotationDeg;
            St.Opacity      = Brush.Opacity;
            St.Roughness    = Brush.Roughness;
            St.Metalness    = Brush.Metalness;
            St.HeightGain   = Brush.HeightRelief;
            St.TintColor    = Brush.StampTint;
            Created.Stamps.push_back(St);
            Created.SelectedStampId = St.Id;
            break;
        }
        case PaintLayerCategory::Text:
        {
            std::snprintf(NameBuf, sizeof(NameBuf), "Text: %s", Brush.TextContent.substr(0u, 12u).c_str());
            Created.PrimerTint     = Brush.InkColor;
            Created.TextContent    = Brush.TextContent;
            Created.TextFontIndex  = Brush.TextFontIndex;
            Created.TextFontSizePx = static_cast<float>(Brush.TextSizePx);
            Created.TextTint       = Brush.InkColor;
            PaintStampPlacement St {};
            St.Id              = NextStampId++;
            St.Name            = Brush.TextContent;
            St.SourceKind      = 2u;
            St.GlyphText       = Brush.TextContent;
            St.TextFontIndex   = Brush.TextFontIndex;
            St.TextWeightIndex = Brush.TextWeightIndex;
            St.TextAlignIndex  = Brush.TextAlignIndex;
            St.TextItalic      = Brush.TextItalic;
            St.ThreeDProj      = false;
            St.U               = 0.50f;
            St.V               = 0.50f;
            St.Scale           = std::clamp(static_cast<float>(Brush.TextSizePx) / 180.0f, 0.12f, 1.4f);
            St.RotationDeg     = Brush.TextArcDeg;
            St.Opacity         = Brush.Opacity;
            St.Roughness       = Brush.Roughness;
            St.Metalness       = Brush.Metalness;
            St.HeightGain      = Brush.HeightRelief;
            St.TintColor       = Brush.InkColor;
            Created.Stamps.push_back(St);
            Created.SelectedStampId = St.Id;
            break;
        }
        case PaintLayerCategory::WearGen:
            std::snprintf(NameBuf, sizeof(NameBuf), "Edge Wear %u", Created.Id);
            Created.PrimerTint = ColorRgba{ 212u, 176u, 122u, 255u };
            Created.ChannelTints[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)] = Created.PrimerTint;
            break;
        case PaintLayerCategory::Gradient:
        {
            std::snprintf(NameBuf, sizeof(NameBuf), "Gradient Layer");
            Created.PrimerTint = ColorRgba{ 181u, 140u, 255u, 255u };
            PaintGradientPointSpec Pt1 {};
            Pt1.Id        = NextGradientPtId++;
            Pt1.Label     = "Point 1";
            Pt1.PositionX = -0.38f;
            Pt1.PositionY = -0.18f;
            Pt1.PositionZ = 0.58f;
            Pt1.TintColor = ColorRgba{ 232u, 194u, 122u, 255u };
            Pt1.Roughness = 0.22f;
            Pt1.Metalness = 0.85f;
            Pt1.Height    = 0.20f;
            Pt1.Radius    = 1.10f;
            Pt1.Strength  = 1.00f;

            PaintGradientPointSpec Pt2 {};
            Pt2.Id        = NextGradientPtId++;
            Pt2.Label     = "Point 2";
            Pt2.PositionX = 0.42f;
            Pt2.PositionY = 0.16f;
            Pt2.PositionZ = 0.34f;
            Pt2.TintColor = ColorRgba{ 47u, 109u, 117u, 255u };
            Pt2.Roughness = 0.72f;
            Pt2.Metalness = 0.00f;
            Pt2.Height    = -0.10f;
            Pt2.Radius    = 1.10f;
            Pt2.Strength  = 1.00f;

            Created.GradientPoints.push_back(Pt1);
            Created.GradientPoints.push_back(Pt2);
            Created.SelectedGradientPointIndex = 0;
            break;
        }
        case PaintLayerCategory::Folder:
            std::snprintf(NameBuf, sizeof(NameBuf), "Layer Group %u", Created.Id);
            Created.ActiveChannels.fill(false);
            break;
        case PaintLayerCategory::Paint:
        default:
            std::snprintf(NameBuf, sizeof(NameBuf), "Paint Layer %u", Created.Id);
            break;
    }
    Created.Name = NameBuf;

    Layers.push_back(std::move(Created));
    SelectedLayerId = Layers.back().Id;
    InspectorStatus = "Layer added";
    ++ContentRevision;
}

void TexturePaintSession::DuplicateSelectedLayer() noexcept
{
    const int32_t Idx = FindLayerVectorIndex(SelectedLayerId);
    if (Idx < 0 || Layers.size() >= MaxLayerCount)
    {
        return;
    }
    PushUndoSnapshot();
    PaintLayerEntry Copy = Layers[static_cast<std::size_t>(Idx)];
    Copy.Id              = NextLayerId++;
    Copy.Name           += " copy";
    for (auto& St : Copy.Stamps)
    {
        St.Id = NextStampId++;
    }
    Copy.SelectedStampId = Copy.Stamps.empty() ? 0u : Copy.Stamps.front().Id;
    Layers.insert(Layers.begin() + Idx + 1, std::move(Copy));
    SelectedLayerId = Layers[static_cast<std::size_t>(Idx + 1)].Id;
    InspectorStatus = "Layer duplicated";
    ++UndoEpoch;
    ++ContentRevision;
}

void TexturePaintSession::DeleteSelectedLayer() noexcept
{
    if (Layers.size() <= 1u)
    {
        return;
    }
    const int32_t Idx = FindLayerVectorIndex(SelectedLayerId);
    if (Idx < 0)
    {
        return;
    }
    if (Layers[static_cast<std::size_t>(Idx)].Locked)
    {
        InspectorStatus = "Layer is locked";
        return;
    }
    PushUndoSnapshot();
    const uint32_t RemovedId = Layers[static_cast<std::size_t>(Idx)].Id;
    Layers.erase(Layers.begin() + Idx);
    for (auto& L : Layers)
    {
        if (L.FolderOwnerId == RemovedId)
        {
            L.FolderOwnerId = 0u;
        }
    }
    const int32_t NextIdx = std::clamp(Idx - 1, 0, static_cast<int32_t>(Layers.size()) - 1);
    SelectedLayerId       = Layers[static_cast<std::size_t>(NextIdx)].Id;
    InspectorStatus       = "Layer removed";
    ++UndoEpoch;
    ++ContentRevision;
}

bool TexturePaintSession::MoveSelectedLayerUp() noexcept
{
    const int32_t Idx = FindLayerVectorIndex(SelectedLayerId);
    if (Idx < 0 || static_cast<std::size_t>(Idx) + 1u >= Layers.size())
    {
        return false;
    }
    PushUndoSnapshot();
    std::swap(Layers[static_cast<std::size_t>(Idx)], Layers[static_cast<std::size_t>(Idx) + 1u]);
    ++ContentRevision;
    return true;
}

bool TexturePaintSession::MoveSelectedLayerDown() noexcept
{
    const int32_t Idx = FindLayerVectorIndex(SelectedLayerId);
    if (Idx <= 0)
    {
        return false;
    }
    PushUndoSnapshot();
    std::swap(Layers[static_cast<std::size_t>(Idx)], Layers[static_cast<std::size_t>(Idx) - 1u]);
    ++ContentRevision;
    return true;
}

void TexturePaintSession::ToggleOrCreateMaskOnSelectedLayer() noexcept
{
    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked)
    {
        return;
    }
    PushUndoSnapshot();
    if (!Sel->Mask.Attached)
    {
        Sel->Mask.Attached       = true;
        Sel->Mask.EditingMask    = true;
        Sel->Mask.Enabled        = true;
        Sel->Mask.FillBrightness = 255u;
        InspectorStatus          = "Mask added";
    }
    else
    {
        Sel->Mask.Attached    = false;
        Sel->Mask.EditingMask = false;
        InspectorStatus       = "Mask removed";
    }
    ++ContentRevision;
}

void TexturePaintSession::AddChannelToSelectedLayer(PaintSurfaceChannel Channel) noexcept
{
    auto* Sel = AccessSelectedLayer();
    const std::size_t Idx = static_cast<std::size_t>(Channel);
    if (Sel == nullptr || Sel->Locked || Idx >= ChannelCount)
    {
        return;
    }
    PushUndoSnapshot();
    Sel->ActiveChannels[Idx]   = true;
    Sel->ExpandedChannels[Idx] = true;
    Sel->InspectedChannel      = Channel;
    ++ContentRevision;
}

void TexturePaintSession::RemoveChannelFromSelectedLayer(PaintSurfaceChannel Channel) noexcept
{
    auto* Sel = AccessSelectedLayer();
    const std::size_t Idx = static_cast<std::size_t>(Channel);
    if (Sel == nullptr || Sel->Locked || Idx >= ChannelCount)
    {
        return;
    }
    PushUndoSnapshot();
    Sel->ActiveChannels[Idx] = false;
    if (Sel->InspectedChannel == Channel)
    {
        for (std::size_t I = 0u; I < ChannelCount; ++I)
        {
            if (Sel->ActiveChannels[I])
            {
                Sel->InspectedChannel = static_cast<PaintSurfaceChannel>(I);
                break;
            }
        }
    }
    ++ContentRevision;
}

void TexturePaintSession::ToggleChannelOnSelectedLayer(PaintSurfaceChannel Channel) noexcept
{
    auto* Sel = AccessSelectedLayer();
    const std::size_t Idx = static_cast<std::size_t>(Channel);
    if (Sel == nullptr || Sel->Locked || Idx >= ChannelCount)
    {
        return;
    }
    PushUndoSnapshot();
    Sel->ActiveChannels[Idx] = !Sel->ActiveChannels[Idx];
    if (Sel->ActiveChannels[Idx])
    {
        Sel->ExpandedChannels[Idx] = true;
        Sel->InspectedChannel      = Channel;
    }
    ++ContentRevision;
}

void TexturePaintSession::ToggleChannelGroupOnSelectedLayer(PaintChannelGroup Group) noexcept
{
    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked)
    {
        return;
    }
    PushUndoSnapshot();
    bool AllEnabled = true;
    for (std::size_t I = 0u; I < ChannelCount; ++I)
    {
        if (PaintChannelEntries[I].Group == Group && !Sel->ActiveChannels[I])
        {
            AllEnabled = false;
            break;
        }
    }
    for (std::size_t I = 0u; I < ChannelCount; ++I)
    {
        if (PaintChannelEntries[I].Group == Group)
        {
            Sel->ActiveChannels[I] = !AllEnabled;
        }
    }
    ++ContentRevision;
}

void TexturePaintSession::ApplyChannelBulkPreset(uint32_t BulkMode) noexcept
{
    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked)
    {
        return;
    }
    PushUndoSnapshot();
    if (BulkMode == 0u) // All 22
    {
        Sel->ActiveChannels.fill(true);
    }
    else if (BulkMode == 1u) // Core (Primary 7)
    {
        for (std::size_t I = 0u; I < ChannelCount; ++I)
        {
            Sel->ActiveChannels[I] = (PaintChannelEntries[I].Group == PaintChannelGroup::Primary);
        }
    }
    else // One (Albedo only)
    {
        Sel->ActiveChannels.fill(false);
        Sel->ActiveChannels[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)] = true;
    }
    ++ContentRevision;
}

void TexturePaintSession::AddStampToSelectedLayer(bool TextStampMode) noexcept
{
    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked || Sel->Category == PaintLayerCategory::Folder)
    {
        return;
    }
    PushUndoSnapshot();
    PaintStampPlacement Placement {};
    Placement.Id = NextStampId++;
    if (TextStampMode)
    {
        Placement.SourceKind      = 2u;
        Placement.Name            = Brush.TextContent;
        Placement.GlyphText       = Brush.TextContent;
        Placement.TextFontIndex   = Brush.TextFontIndex;
        Placement.TextWeightIndex = Brush.TextWeightIndex;
        Placement.TextAlignIndex  = Brush.TextAlignIndex;
        Placement.TextItalic      = Brush.TextItalic;
        Placement.Scale           = std::clamp(static_cast<float>(Brush.TextSizePx) / 180.0f, 0.08f, 1.5f);
        Placement.RotationDeg     = Brush.TextArcDeg;
        Placement.TintColor       = Brush.InkColor;
    }
    else
    {
        Placement.SourceKind   = Brush.UseCustomGpuStamp ? 1u : 0u;
        Placement.Name         = Brush.UseCustomGpuStamp && !Brush.CustomStampTitle.empty() ? Brush.CustomStampTitle : Brush.ActiveStampName;
        Placement.ShapeOrdinal = GeometricRaster::VulkanTexturePaintRasterizer::ResolveStampPresetOrdinal(Brush.ActiveStampName);
        Placement.Scale        = std::clamp(static_cast<float>(Brush.StampSizePx) / 256.0f, 0.05f, 1.5f);
        Placement.RotationDeg  = Brush.StampRotationDeg;
        Placement.TintColor    = Brush.StampTint;
    }
    Placement.WorldRadius = Placement.Scale * 0.55f;
    Placement.Opacity     = Brush.Opacity;
    Placement.Roughness   = Brush.Roughness;
    Placement.Metalness   = Brush.Metalness;
    Placement.HeightGain  = Brush.HeightRelief;
    Placement.ThreeDProj  = false;
    if (HoverSurfaceHit.Hit)
    {
        Placement.U          = HoverSurfaceHit.U;
        Placement.V          = HoverSurfaceHit.V;
        Placement.WorldX     = HoverSurfaceHit.WorldX;
        Placement.WorldY     = HoverSurfaceHit.WorldY;
        Placement.WorldZ     = HoverSurfaceHit.WorldZ;
        Placement.NormalX    = HoverSurfaceHit.NormalX;
        Placement.NormalY    = HoverSurfaceHit.NormalY;
        Placement.NormalZ    = HoverSurfaceHit.NormalZ;
        Placement.TangentX   = HoverSurfaceHit.TangentX;
        Placement.TangentY   = HoverSurfaceHit.TangentY;
        Placement.TangentZ   = HoverSurfaceHit.TangentZ;
        Placement.ThreeDProj = HoverSurfaceHit.FromThreeDView && Brush.StampThreeDProj;
        if (Placement.ThreeDProj)
        {
            const EvaluatedCameraProjectionFrame Cam = EvaluateSessionCameraProjection(*this, AttachedGpuRasterizer);
            PopulateStampCameraProjection(
                Placement,
                Cam,
                Brush,
                HoverSurfaceHit.ScreenNormX,
                HoverSurfaceHit.ScreenNormY,
                true);
        }
    }
    Sel->Stamps.push_back(std::move(Placement));
    Sel->SelectedStampId = Sel->Stamps.back().Id;
    ++ContentRevision;
}

void TexturePaintSession::RemoveStampFromSelectedLayer(uint32_t StampId) noexcept
{
    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked)
    {
        return;
    }
    PushUndoSnapshot();
    Sel->Stamps.erase(
        std::remove_if(Sel->Stamps.begin(), Sel->Stamps.end(), [StampId](const PaintStampPlacement& S) { return S.Id == StampId; }),
        Sel->Stamps.end());
    Sel->SelectedStampId = Sel->Stamps.empty() ? 0u : Sel->Stamps.front().Id;
    ++UndoEpoch;
    ++ContentRevision;
}

void TexturePaintSession::AddGradientPointToSelectedLayer() noexcept
{
    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked || Sel->GradientPoints.size() >= 12u)
    {
        return;
    }
    PushUndoSnapshot();
    PaintGradientPointSpec NextPt {};
    NextPt.Id = NextGradientPtId++;
    char LabelBuf[32];
    std::snprintf(LabelBuf, sizeof(LabelBuf), "Point %zu", Sel->GradientPoints.size() + 1u);
    NextPt.Label = LabelBuf;

    if (HoverSurfaceHit.Hit)
    {
        NextPt.PositionX = HoverSurfaceHit.WorldX;
        NextPt.PositionY = HoverSurfaceHit.WorldY;
        NextPt.PositionZ = HoverSurfaceHit.WorldZ;
        NextPt.TintColor = Brush.InkColor;
        NextPt.Roughness = Brush.Roughness;
        NextPt.Metalness = Brush.Metalness;
        NextPt.Height    = Brush.HeightRelief;
    }
    else if (!Sel->GradientPoints.empty())
    {
        const auto& Ref  = Sel->GradientPoints.back();
        NextPt.PositionX = -Ref.PositionX;
        NextPt.PositionY =  Ref.PositionY;
        NextPt.PositionZ =  std::clamp(Ref.PositionZ + 0.18f, -0.6f, 1.1f);
        NextPt.TintColor = Brush.InkColor;
        NextPt.Roughness = Ref.Roughness;
        NextPt.Metalness = Ref.Metalness;
        NextPt.Height    = Ref.Height;
    }
    Sel->GradientPoints.push_back(NextPt);
    Sel->SelectedGradientPointIndex = static_cast<int32_t>(Sel->GradientPoints.size()) - 1;
    InspectorStatus = "Point added · drag on 3D model";
    ++ContentRevision;
}

void TexturePaintSession::RemoveGradientPointFromSelectedLayer() noexcept
{
    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked || Sel->GradientPoints.size() <= 1u || Sel->SelectedGradientPointIndex < 0)
    {
        return;
    }
    PushUndoSnapshot();
    const std::size_t Idx = static_cast<std::size_t>(std::clamp(
        Sel->SelectedGradientPointIndex,
        0,
        static_cast<int32_t>(Sel->GradientPoints.size()) - 1));
    Sel->GradientPoints.erase(Sel->GradientPoints.begin() + static_cast<std::ptrdiff_t>(Idx));
    for (std::size_t I = 0u; I < Sel->GradientPoints.size(); ++I)
    {
        char LabelBuf[32];
        std::snprintf(LabelBuf, sizeof(LabelBuf), "Point %zu", I + 1u);
        Sel->GradientPoints[I].Label = LabelBuf;
    }
    Sel->SelectedGradientPointIndex = std::clamp(
        Sel->SelectedGradientPointIndex - 1,
        0,
        static_cast<int32_t>(Sel->GradientPoints.size()) - 1);
    InspectorStatus = "Point removed";
    ++ContentRevision;
}

bool TexturePaintSession::FinalizeActiveCurve3DStroke() noexcept
{
    if (ActiveCurvePoints3D.size() < 2u)
    {
        return false;
    }
    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked || Sel->Category == PaintLayerCategory::Folder)
    {
        AddLayer(PaintLayerCategory::Paint);
        Sel = AccessSelectedLayer();
        if (Sel == nullptr)
        {
            return false;
        }
    }
    else
    {
        PushUndoSnapshot();
    }
    EnsureStudyGeometryPrepared();

    const std::size_t Count = ActiveCurvePoints3D.size();
    const auto EvalCatmullRom = [&](std::size_t SegIdx, float LocalT) noexcept -> PaintSurfaceHitReading
    {
        const auto& P0 = ActiveCurvePoints3D[SegIdx > 0u ? SegIdx - 1u : 0u];
        const auto& P1 = ActiveCurvePoints3D[SegIdx];
        const auto& P2 = ActiveCurvePoints3D[std::min(Count - 1u, SegIdx + 1u)];
        const auto& P3 = ActiveCurvePoints3D[std::min(Count - 1u, SegIdx + 2u)];

        const float T2 = LocalT * LocalT;
        const float T3 = T2 * LocalT;
        const auto SplineScalar = [LocalT, T2, T3](float V0, float V1, float V2, float V3) noexcept -> float
        {
            return 0.5f * ((2.0f * V1) +
                           (-V0 + V2) * LocalT +
                           (2.0f * V0 - 5.0f * V1 + 4.0f * V2 - V3) * T2 +
                           (-V0 + 3.0f * V1 - 3.0f * V2 + V3) * T3);
        };

        PaintSurfaceHitReading Sample = InterpolateSurfaceHit(P1, P2, LocalT);
        Sample.WorldX = SplineScalar(P0.WorldX, P1.WorldX, P2.WorldX, P3.WorldX);
        Sample.WorldY = SplineScalar(P0.WorldY, P1.WorldY, P2.WorldY, P3.WorldY);
        Sample.WorldZ = SplineScalar(P0.WorldZ, P1.WorldZ, P2.WorldZ, P3.WorldZ);
        return Sample;
    };

    const EvaluatedCameraProjectionFrame CurveCam = EvaluateSessionCameraProjection(*this, AttachedGpuRasterizer);
    const float StepWorld = std::max(0.008f, Brush.SizeMeters * 0.40f * std::max(0.06f, Brush.Spacing) * (static_cast<float>(Brush.PixelRadius) / 26.0f));
    for (std::size_t Seg = 0u; Seg + 1u < Count; ++Seg)
    {
        const auto& A = ActiveCurvePoints3D[Seg];
        const auto& B = ActiveCurvePoints3D[Seg + 1u];
        const float Dx = B.WorldX - A.WorldX;
        const float Dy = B.WorldY - A.WorldY;
        const float Dz = B.WorldZ - A.WorldZ;
        const float SegDist = std::sqrt(Dx * Dx + Dy * Dy + Dz * Dz);
        const uint32_t SubSteps = std::clamp(static_cast<uint32_t>(std::ceil(SegDist / StepWorld)), 4u, 96u);
        const float dSx = (B.ScreenNormX - A.ScreenNormX) * static_cast<float>(CurveCam.ViewW);
        const float dSy = (B.ScreenNormY - A.ScreenNormY) * static_cast<float>(CurveCam.ViewH);
        const float SegAngleRad = (dSx * dSx + dSy * dSy > 1.0e-4f)
            ? std::atan2(dSy, dSx)
            : std::atan2(B.V - A.V, B.U - A.U);
        for (uint32_t S = 0u; S <= SubSteps; ++S)
        {
            if (Seg > 0u && S == 0u)
            {
                continue;
            }
            const float LocalT = static_cast<float>(S) / static_cast<float>(SubSteps);
            const PaintSurfaceHitReading SampleHit = EvalCatmullRom(Seg, LocalT);
            PaintStrokeDabSpec Dab = ConstructStrokeDabFromBrush(
                Brush,
                SampleHit,
                false,
                true,
                SegAngleRad,
                GeometryCache->StrokeDabSequenceCounter++);

            // Apply smooth endpoint taper
            const float GlobalProgress = (static_cast<float>(Seg) + LocalT) / static_cast<float>(Count - 1u);
            const float EndEdge        = std::min(GlobalProgress, 1.0f - GlobalProgress) * 2.0f;
            const float TaperFactor    = std::clamp(1.0f - Brush.TaperSize * (1.0f - std::min(1.0f, EndEdge * 2.5f)), 0.18f, 1.0f);
            Dab.RadiusUv    *= TaperFactor;
            Dab.WorldRadius *= TaperFactor;
            PopulateDabCameraProjection(
                Dab,
                CurveCam,
                Brush,
                static_cast<float>(Brush.PixelRadius) * TaperFactor,
                SampleHit.ScreenNormX,
                SampleHit.ScreenNormY,
                false);
            if (Brush.TaperOpacity > 0.01f)
            {
                Dab.Opacity *= std::clamp(1.0f - Brush.TaperOpacity * (1.0f - std::min(1.0f, EndEdge * 2.5f)), 0.10f, 1.0f);
            }
            Sel->StrokeDabs.push_back(Dab);
        }
    }

    ActiveCurvePoints3D.clear();
    InspectorStatus = "3D curve stroke committed (GPU)";
    ++ContentRevision;
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                     100% GPU VIEWPORT & THUMBNAIL DELEGATION
//------------------------------------------------------------------------------------------------------------------------

bool TexturePaintSession::ProjectWorldPointToViewport(
    float    WorldX,
    float    WorldY,
    float    WorldZ,
    float    ViewportWidth,
    float    ViewportHeight,
    Point2D& OutViewportPoint) const noexcept
{
    if (ViewportWidth <= 4.0f || ViewportHeight <= 4.0f)
    {
        return false;
    }
    const Mathematics::Axis3D Pivot { CameraPivotX, CameraPivotY, CameraPivotZ };
    const Mathematics::WorldCoordinateBasis Basis = Mathematics::WorldCoordinateBasis::RightHandedZUp;
    const Mathematics::Axis3D Eye = Pivot + Mathematics::EvaluateOrbitOffsetFromAngles(
        CameraDistanceMeters, CameraYawRadians, CameraPitchRadians, Basis);
    Mathematics::Axis3D Right {}, Up {}, Fwd {};
    Mathematics::EvaluateOrthonormalCameraBasis(Eye, Pivot, Basis, Right, Up, Fwd);

    const float SafeAspect = ViewportWidth / std::max(1.0f, ViewportHeight);
    const float FarZ       = std::max(32.0f, CameraDistanceMeters * 10.0f);
    const Mathematics::ClipTransform4x4 ViewProj = Mathematics::ConstructVulkanPerspectiveViewClip(
        Eye, Right, Up, Fwd, 41.5f, SafeAspect, 0.04f, FarZ);

    const float ClipX = ViewProj.Rows[0][0] * WorldX + ViewProj.Rows[0][1] * WorldY + ViewProj.Rows[0][2] * WorldZ + ViewProj.Rows[0][3];
    const float ClipY = ViewProj.Rows[1][0] * WorldX + ViewProj.Rows[1][1] * WorldY + ViewProj.Rows[1][2] * WorldZ + ViewProj.Rows[1][3];
    const float ClipW = ViewProj.Rows[3][0] * WorldX + ViewProj.Rows[3][1] * WorldY + ViewProj.Rows[3][2] * WorldZ + ViewProj.Rows[3][3];
    if (ClipW <= 0.04f)
    {
        return false;
    }
    const float NdcX = ClipX / ClipW;
    const float NdcY = ClipY / ClipW;
    OutViewportPoint.X = (NdcX * 0.5f + 0.5f) * ViewportWidth;
    OutViewportPoint.Y = (NdcY * 0.5f + 0.5f) * ViewportHeight;
    return true;
}

bool TexturePaintSession::RenderSpatialViewportRgba8(
    uint32_t              WidthPx,
    uint32_t              HeightPx,
    std::vector<uint8_t>& OutRgba8)
{
    if (AttachedGpuRasterizer == nullptr || !AttachedGpuRasterizer->Ready() || WidthPx < 16u || HeightPx < 16u)
    {
        return false;
    }
    return AttachedGpuRasterizer->RenderSpatialViewport(WidthPx, HeightPx, *this, &OutRgba8);
}

bool TexturePaintSession::RenderUvCanvasRgba8(
    uint32_t              WidthPx,
    uint32_t              HeightPx,
    std::vector<uint8_t>& OutRgba8)
{
    if (AttachedGpuRasterizer == nullptr || !AttachedGpuRasterizer->Ready() || WidthPx < 16u || HeightPx < 16u)
    {
        return false;
    }
    return AttachedGpuRasterizer->RenderUvCanvasViewport(WidthPx, HeightPx, *this, &OutRgba8);
}

void TexturePaintSession::RenderLayerThumbnailRgba8(
    const PaintLayerEntry& Layer,
    uint32_t               ThumbSizePx,
    std::vector<uint8_t>&  OutRgba8) const noexcept
{
    if (AttachedGpuRasterizer != nullptr && AttachedGpuRasterizer->Ready())
    {
        if (AttachedGpuRasterizer->ExtractLayerThumbnailRgba8(*this, Layer.Id, ThumbSizePx, OutRgba8))
        {
            return;
        }
    }
    OutRgba8.assign(static_cast<std::size_t>(std::max(8u, ThumbSizePx)) * std::max(8u, ThumbSizePx) * 4u, 28u);
}

//------------------------------------------------------------------------------------------------------------------------
//                                  100% GPU SURFACE PICKING, STROKES, STAMPS & FILLS
//------------------------------------------------------------------------------------------------------------------------

bool TexturePaintSession::ApplyViewportPointerStroke(
    float NormX,
    float NormY,
    bool  InitialPress,
    bool  TwoDUvSpace) noexcept
{
    EnsureStudyGeometryPrepared();

    PaintSurfaceHitReading Hit {};
    if (TwoDUvSpace)
    {
        float Aspect = 1.0f;
        if (AttachedGpuRasterizer != nullptr && AttachedGpuRasterizer->QueryUvHeightPx() > 0u)
        {
            Aspect = static_cast<float>(std::max(1u, AttachedGpuRasterizer->QueryUvWidthPx())) /
                     static_cast<float>(std::max(1u, AttachedGpuRasterizer->QueryUvHeightPx()));
        }
        const float Zoom    = std::max(0.15f, UvZoomFraction);
        const float ScaleX  = std::max(1.0f, Aspect);
        const float ScaleY  = std::max(1.0f, 1.0f / std::max(1.0e-4f, Aspect));
        const float SampleX = ((NormX - 0.5f) * ScaleX) / Zoom + 0.5f - UvPanOffsetU;
        const float SampleY = ((NormY - 0.5f) * ScaleY) / Zoom + 0.5f - UvPanOffsetV;
        if (SampleX < 0.0f || SampleX > 1.0f || SampleY < 0.0f || SampleY > 1.0f)
        {
            return false;
        }
        const float RawU = SampleX;
        const float RawV = 1.0f - SampleY; // Canonical mesh V = 1.0 at top of 2D UV canvas (SampleY = 0.0)
        if (AttachedGpuRasterizer != nullptr && AttachedGpuRasterizer->Ready())
        {
            Hit = AttachedGpuRasterizer->QueryUvSurfaceAttributesGpu(RawU, RawV);
            if (!Hit.Hit && ActiveTool != PaintToolCategory::Move)
            {
                return false;
            }
        }
        else
        {
            Hit.Hit = true;
        }
        Hit.U              = std::clamp(RawU, 0.0f, 1.0f);
        Hit.V              = std::clamp(RawV, 0.0f, 1.0f);
        Hit.ScreenNormX    = NormX;
        Hit.ScreenNormY    = NormY;
        Hit.FromThreeDView = false;
    }
    else
    {
        if (AttachedGpuRasterizer == nullptr || !AttachedGpuRasterizer->Ready())
        {
            return false;
        }
        const uint32_t ViewW = std::max(1u, AttachedGpuRasterizer->QuerySpatialWidthPx());
        const uint32_t ViewH = std::max(1u, AttachedGpuRasterizer->QuerySpatialHeightPx());
        const int32_t  Px    = std::clamp(static_cast<int32_t>(NormX * static_cast<float>(ViewW)), 0, static_cast<int32_t>(ViewW) - 1);
        const int32_t  Py    = std::clamp(static_cast<int32_t>(NormY * static_cast<float>(ViewH)), 0, static_cast<int32_t>(ViewH) - 1);
        Hit = AttachedGpuRasterizer->PickSpatialSurfaceGpu(Px, Py);
        if (!Hit.Hit)
        {
            return false;
        }
        Hit.ScreenNormX    = NormX;
        Hit.ScreenNormY    = NormY;
        Hit.FromThreeDView = true;
    }

    HoverSurfaceHit = Hit;

    // 1. GPU Eyedropper / Surface PBR Sampler (works even on locked layers)
    if (ActiveTool == PaintToolCategory::Sample)
    {
        if (AttachedGpuRasterizer != nullptr && AttachedGpuRasterizer->Ready())
        {
            ColorRgba SampledAlbedo = Brush.InkColor;
            float SampledRough = Brush.Roughness;
            float SampledMetal = Brush.Metalness;
            float SampledHeight = Brush.HeightRelief;
            if (AttachedGpuRasterizer->SampleCompositedSurfaceAtUvGpu(
                    Hit.U, Hit.V, SampledAlbedo, SampledRough, SampledMetal, SampledHeight))
            {
                Brush.InkColor     = SampledAlbedo;
                Brush.StampTint    = SampledAlbedo;
                Brush.Roughness    = SampledRough;
                Brush.Metalness    = SampledMetal;
                Brush.HeightRelief = SampledHeight;
                InspectorStatus    = "Sampled GPU surface PBR";
                return true;
            }
        }
        return false;
    }

    // 2. 3D Surface Curve Tool: place / drag control points on the 3D surface
    if (ActiveTool == PaintToolCategory::Curve3D)
    {
        if (InitialPress)
        {
            if (ActiveCurvePoints3D.size() < 32u)
            {
                ActiveCurvePoints3D.push_back(Hit);
            }
            InspectorStatus = "Curve knot placed · Commit Curve to stroke";
        }
        else if (!ActiveCurvePoints3D.empty())
        {
            ActiveCurvePoints3D.back() = Hit;
        }
        return true;
    }

    auto* Sel = AccessSelectedLayer();
    if (Sel == nullptr || Sel->Locked)
    {
        return false;
    }

    // 3. 3D Point Gradient Tool: hit-test existing 3D handles on press, drag in 3D world space
    if (ActiveTool == PaintToolCategory::Gradient3D ||
        (Sel->Category == PaintLayerCategory::Gradient && ActiveTool != PaintToolCategory::Brush && ActiveTool != PaintToolCategory::Eraser && ActiveTool != PaintToolCategory::Stamp && ActiveTool != PaintToolCategory::Text))
    {
        if (Sel->GradientPoints.empty())
        {
            return false;
        }
        if (InitialPress)
        {
            PushUndoSnapshot();
            if (!TwoDUvSpace && AttachedGpuRasterizer != nullptr)
            {
                const float ViewW = static_cast<float>(std::max(1u, AttachedGpuRasterizer->QuerySpatialWidthPx()));
                const float ViewH = static_cast<float>(std::max(1u, AttachedGpuRasterizer->QuerySpatialHeightPx()));
                const float CurX  = NormX * ViewW;
                const float CurY  = NormY * ViewH;
                float BestDistSq  = 24.0f * 24.0f;
                for (std::size_t I = 0u; I < Sel->GradientPoints.size(); ++I)
                {
                    Point2D ScreenPt {};
                    if (ProjectWorldPointToViewport(
                            Sel->GradientPoints[I].PositionX,
                            Sel->GradientPoints[I].PositionY,
                            Sel->GradientPoints[I].PositionZ,
                            ViewW, ViewH, ScreenPt))
                    {
                        const float Dx = ScreenPt.X - CurX;
                        const float Dy = ScreenPt.Y - CurY;
                        const float D2 = Dx * Dx + Dy * Dy;
                        if (D2 < BestDistSq)
                        {
                            BestDistSq = D2;
                            Sel->SelectedGradientPointIndex = static_cast<int32_t>(I);
                        }
                    }
                }
            }
        }
        const int32_t PtIdx = std::clamp(Sel->SelectedGradientPointIndex, 0, static_cast<int32_t>(Sel->GradientPoints.size()) - 1);
        auto& Pt     = Sel->GradientPoints[static_cast<std::size_t>(PtIdx)];
        Pt.PositionX = Hit.WorldX;
        Pt.PositionY = Hit.WorldY;
        Pt.PositionZ = Hit.WorldZ;
        InspectorStatus = Pt.Label + " positioned on 3D surface";
        ++ContentRevision;
        return true;
    }

    // 4. Move Tool: drag selected stamp or shift layer UV offset interactively
    if (ActiveTool == PaintToolCategory::Move)
    {
        if (InitialPress)
        {
            PushUndoSnapshot();
            PreviousStrokeHit = Hit;
            StrokeActive      = true;
            return true;
        }
        if (!Sel->Stamps.empty() && Sel->SelectedStampId != 0u)
        {
            for (auto& St : Sel->Stamps)
            {
                if (St.Id == Sel->SelectedStampId)
                {
                    St.U        = Hit.U;
                    St.V        = Hit.V;
                    St.WorldX   = Hit.WorldX;
                    St.WorldY   = Hit.WorldY;
                    St.WorldZ   = Hit.WorldZ;
                    St.NormalX  = Hit.NormalX;
                    St.NormalY  = Hit.NormalY;
                    St.NormalZ  = Hit.NormalZ;
                    St.TangentX = Hit.TangentX;
                    St.TangentY = Hit.TangentY;
                    St.TangentZ = Hit.TangentZ;
                    ++ContentRevision;
                    PreviousStrokeHit = Hit;
                    return true;
                }
            }
        }
        const float DeltaU = Hit.U - PreviousStrokeHit.U;
        const float DeltaV = Hit.V - PreviousStrokeHit.V;
        Sel->LayerOffsetU  = std::clamp(Sel->LayerOffsetU - DeltaU, -1.0f, 1.0f);
        Sel->LayerOffsetV  = std::clamp(Sel->LayerOffsetV - DeltaV, -1.0f, 1.0f);
        Brush.MoveOffsetU  = static_cast<int32_t>(std::lround(Sel->LayerOffsetU * 100.0f));
        Brush.MoveOffsetV  = static_cast<int32_t>(std::lround(Sel->LayerOffsetV * 100.0f));
        PreviousStrokeHit  = Hit;
        InspectorStatus    = "Layer UV shifted";
        ++ContentRevision;
        return true;
    }

    // 5. GPU Flood Fill Tool (UV Island, Asset Part, or Whole Study)
    if (ActiveTool == PaintToolCategory::Fill)
    {
        if (!InitialPress)
        {
            return false;
        }
        if (Sel->Category == PaintLayerCategory::Folder)
        {
            return false;
        }
        PushUndoSnapshot();
        if ((Sel->Category == PaintLayerCategory::Fill || Sel->Category == PaintLayerCategory::Material) &&
            Brush.FillScope == PaintFillScope::WholeStudy)
        {
            Sel->PrimerTint        = Brush.InkColor;
            Sel->SecondaryFillTint = Brush.SecondaryColor;
            Sel->ChannelTints[static_cast<std::size_t>(PaintSurfaceChannel::Albedo)]       = Brush.InkColor;
            Sel->ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Roughness)]  = Brush.Roughness;
            Sel->ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Metalness)]  = Brush.Metalness;
            Sel->ChannelScalars[static_cast<std::size_t>(PaintSurfaceChannel::Height)]     = Brush.HeightRelief;
        }
        else
        {
            PaintFloodFillCommand FillCmd {};
            FillCmd.Scope         = Brush.FillScope;
            FillCmd.TargetOrdinal = (Brush.FillScope == PaintFillScope::UvIsland)
                ? Hit.IslandOrdinal
                : (Brush.FillScope == PaintFillScope::AssetPart ? Hit.PartOrdinal : 0u);
            FillCmd.UseGrain      = Brush.FillUseGrain;
            FillCmd.GrainScale    = std::max(2.0f, Brush.GrainScale * 18.0f);
            FillCmd.Tint          = Brush.InkColor;
            FillCmd.Opacity       = Brush.Opacity;
            FillCmd.Roughness     = Brush.Roughness;
            FillCmd.Metalness     = Brush.Metalness;
            FillCmd.Height        = Brush.HeightRelief;
            Sel->FloodFills.push_back(FillCmd);
        }
        InspectorStatus = (Brush.FillScope == PaintFillScope::UvIsland)
            ? "GPU UV island filled"
            : (Brush.FillScope == PaintFillScope::AssetPart ? "GPU mesh part filled" : "GPU study filled");
        ++ContentRevision;
        return true;
    }

    // 6. GPU Stamp & Typography Text Projection Tool (works on ANY non-Folder layer!)
    if (ActiveTool == PaintToolCategory::Stamp || ActiveTool == PaintToolCategory::Text)
    {
        if (Sel->Category == PaintLayerCategory::Folder)
        {
            AddLayer(ActiveTool == PaintToolCategory::Text ? PaintLayerCategory::Text : PaintLayerCategory::Stamp);
            Sel = AccessSelectedLayer();
            if (Sel == nullptr)
            {
                return false;
            }
        }
        const bool IsText = (ActiveTool == PaintToolCategory::Text);
        if (InitialPress)
        {
            PushUndoSnapshot();
            PaintStampPlacement Placement {};
            Placement.Id         = NextStampId++;
            Placement.ThreeDProj = Brush.StampThreeDProj && !TwoDUvSpace;
            Placement.U          = Hit.U;
            Placement.V          = Hit.V;
            Placement.WorldX     = Hit.WorldX;
            Placement.WorldY     = Hit.WorldY;
            Placement.WorldZ     = Hit.WorldZ;
            Placement.NormalX    = Hit.NormalX;
            Placement.NormalY    = Hit.NormalY;
            Placement.NormalZ    = Hit.NormalZ;
            Placement.TangentX   = Hit.TangentX;
            Placement.TangentY   = Hit.TangentY;
            Placement.TangentZ   = Hit.TangentZ;
            Placement.Opacity    = Brush.Opacity;
            Placement.Roughness  = Brush.Roughness;
            Placement.Metalness  = Brush.Metalness;
            Placement.HeightGain = Brush.HeightRelief;
            if (IsText)
            {
                Placement.SourceKind      = 2u;
                Placement.Name            = Brush.TextContent;
                Placement.GlyphText       = Brush.TextContent;
                Placement.TextFontIndex   = Brush.TextFontIndex;
                Placement.TextWeightIndex = Brush.TextWeightIndex;
                Placement.TextAlignIndex  = Brush.TextAlignIndex;
                Placement.TextItalic      = Brush.TextItalic;
                Placement.Scale           = std::clamp(static_cast<float>(Brush.TextSizePx) / 180.0f, 0.06f, 1.50f);
                Placement.RotationDeg     = Brush.TextArcDeg;
                Placement.TintColor       = Brush.InkColor;
            }
            else
            {
                Placement.SourceKind   = Brush.UseCustomGpuStamp ? 1u : 0u;
                Placement.Name         = Brush.UseCustomGpuStamp && !Brush.CustomStampTitle.empty() ? Brush.CustomStampTitle : Brush.ActiveStampName;
                Placement.ShapeOrdinal = GeometricRaster::VulkanTexturePaintRasterizer::ResolveStampPresetOrdinal(Brush.ActiveStampName);
                Placement.Scale        = std::clamp(static_cast<float>(Brush.StampSizePx) / 256.0f, 0.04f, 1.50f);
                Placement.RotationDeg  = Brush.StampRotationDeg;
                Placement.TintColor    = Brush.StampTint;
            }
            Placement.WorldRadius = Placement.Scale * 0.55f;
            if (Placement.ThreeDProj)
            {
                const EvaluatedCameraProjectionFrame Cam = EvaluateSessionCameraProjection(*this, AttachedGpuRasterizer);
                PopulateStampCameraProjection(Placement, Cam, Brush, Hit.ScreenNormX, Hit.ScreenNormY, true);
            }
            Sel->Stamps.push_back(std::move(Placement));
            Sel->SelectedStampId = Sel->Stamps.back().Id;
            InspectorStatus      = IsText ? "GPU text stamp projected" : "GPU decal stamp projected";
            ++ContentRevision;
            return true;
        }
        else if (!Sel->Stamps.empty())
        {
            auto& ActiveSt    = Sel->Stamps.back();
            ActiveSt.U        = Hit.U;
            ActiveSt.V        = Hit.V;
            ActiveSt.WorldX   = Hit.WorldX;
            ActiveSt.WorldY   = Hit.WorldY;
            ActiveSt.WorldZ   = Hit.WorldZ;
            ActiveSt.NormalX  = Hit.NormalX;
            ActiveSt.NormalY  = Hit.NormalY;
            ActiveSt.NormalZ  = Hit.NormalZ;
            ActiveSt.TangentX = Hit.TangentX;
            ActiveSt.TangentY = Hit.TangentY;
            ActiveSt.TangentZ = Hit.TangentZ;
            if (ActiveSt.ThreeDProj && !TwoDUvSpace)
            {
                const EvaluatedCameraProjectionFrame Cam = EvaluateSessionCameraProjection(*this, AttachedGpuRasterizer);
                PopulateStampCameraProjection(ActiveSt, Cam, Brush, Hit.ScreenNormX, Hit.ScreenNormY, true);
            }
            ++ContentRevision;
            return true;
        }
    }

    // 7. GPU Brush & Eraser Stroke Tool with Smooth Spacing Interpolation & Stabilizer (unlimited stroke length)
    if (Sel->Category == PaintLayerCategory::Folder)
    {
        AddLayer(PaintLayerCategory::Paint);
        Sel = AccessSelectedLayer();
        if (Sel == nullptr)
        {
            return false;
        }
    }

    const bool EraserMode      = (ActiveTool == PaintToolCategory::Eraser);
    const bool ThreeDProjected = !TwoDUvSpace;
    const int32_t BasePxRadius = EraserMode ? Brush.EraserRadius : Brush.PixelRadius;
    const EvaluatedCameraProjectionFrame StrokeCam = ThreeDProjected
        ? EvaluateSessionCameraProjection(*this, AttachedGpuRasterizer)
        : EvaluatedCameraProjectionFrame{};

    if (InitialPress || !StrokeActive)
    {
        PushUndoSnapshot();
        StrokeActive      = true;
        PreviousStrokeHit = Hit;
        PaintStrokeDabSpec FirstDab = ConstructStrokeDabFromBrush(
            Brush,
            Hit,
            EraserMode,
            ThreeDProjected,
            0.0f,
            GeometryCache->StrokeDabSequenceCounter++);
        if (ThreeDProjected)
        {
            PopulateDabCameraProjection(
                FirstDab,
                StrokeCam,
                Brush,
                static_cast<float>(BasePxRadius),
                Hit.ScreenNormX,
                Hit.ScreenNormY,
                true);
        }
        Sel->StrokeDabs.push_back(FirstDab);
        ++ContentRevision;
        return true;
    }

    // Apply stabilizer smoothing toward the incoming GPU surface hit
    const float SmoothAlpha = std::clamp(1.0f - Brush.Stabilizer * 0.78f, 0.15f, 1.0f);
    PaintSurfaceHitReading SmoothedHit = InterpolateSurfaceHit(PreviousStrokeHit, Hit, SmoothAlpha);
    if (ThreeDProjected && AttachedGpuRasterizer != nullptr && AttachedGpuRasterizer->Ready())
    {
        const int32_t SmPx = std::clamp(static_cast<int32_t>(SmoothedHit.ScreenNormX * static_cast<float>(StrokeCam.ViewW)), 0, static_cast<int32_t>(StrokeCam.ViewW) - 1);
        const int32_t SmPy = std::clamp(static_cast<int32_t>(SmoothedHit.ScreenNormY * static_cast<float>(StrokeCam.ViewH)), 0, static_cast<int32_t>(StrokeCam.ViewH) - 1);
        const PaintSurfaceHitReading PickedSmoothed = AttachedGpuRasterizer->PickSpatialSurfaceGpu(SmPx, SmPy);
        if (PickedSmoothed.Hit)
        {
            const float SavedSx = SmoothedHit.ScreenNormX;
            const float SavedSy = SmoothedHit.ScreenNormY;
            SmoothedHit                = PickedSmoothed;
            SmoothedHit.ScreenNormX    = SavedSx;
            SmoothedHit.ScreenNormY    = SavedSy;
            SmoothedHit.FromThreeDView = true;
        }
    }

    const float RadiusUv = std::clamp(static_cast<float>(BasePxRadius) / 380.0f, 0.004f, 0.35f);

    if (ThreeDProjected)
    {
        const float dScreenPxX = (SmoothedHit.ScreenNormX - PreviousStrokeHit.ScreenNormX) * static_cast<float>(StrokeCam.ViewW);
        const float dScreenPxY = (SmoothedHit.ScreenNormY - PreviousStrokeHit.ScreenNormY) * static_cast<float>(StrokeCam.ViewH);
        const float DistPx     = std::sqrt(dScreenPxX * dScreenPxX + dScreenPxY * dScreenPxY);
        const float StepPx     = std::max(1.5f, static_cast<float>(BasePxRadius) * std::max(0.08f, Brush.Spacing * 1.4f));
        if (DistPx < StepPx * 0.45f)
        {
            return false;
        }
        const uint32_t Steps    = std::clamp(static_cast<uint32_t>(std::ceil(DistPx / StepPx)), 1u, 32u);
        const float    AngleRad = std::atan2(dScreenPxY, dScreenPxX);
        for (uint32_t S = 1u; S <= Steps; ++S)
        {
            const float T = static_cast<float>(S) / static_cast<float>(Steps);
            PaintSurfaceHitReading StepHit = InterpolateSurfaceHit(PreviousStrokeHit, SmoothedHit, T);
            if (AttachedGpuRasterizer != nullptr && AttachedGpuRasterizer->Ready())
            {
                const int32_t SPx = std::clamp(static_cast<int32_t>(StepHit.ScreenNormX * static_cast<float>(StrokeCam.ViewW)), 0, static_cast<int32_t>(StrokeCam.ViewW) - 1);
                const int32_t SPy = std::clamp(static_cast<int32_t>(StepHit.ScreenNormY * static_cast<float>(StrokeCam.ViewH)), 0, static_cast<int32_t>(StrokeCam.ViewH) - 1);
                const PaintSurfaceHitReading PickedStep = AttachedGpuRasterizer->PickSpatialSurfaceGpu(SPx, SPy);
                if (PickedStep.Hit)
                {
                    const float StepSx = StepHit.ScreenNormX;
                    const float StepSy = StepHit.ScreenNormY;
                    StepHit                = PickedStep;
                    StepHit.ScreenNormX    = StepSx;
                    StepHit.ScreenNormY    = StepSy;
                    StepHit.FromThreeDView = true;
                }
            }
            PaintStrokeDabSpec Dab = ConstructStrokeDabFromBrush(
                Brush,
                StepHit,
                EraserMode,
                true,
                AngleRad,
                GeometryCache->StrokeDabSequenceCounter++);
            PopulateDabCameraProjection(
                Dab,
                StrokeCam,
                Brush,
                static_cast<float>(BasePxRadius),
                StepHit.ScreenNormX,
                StepHit.ScreenNormY,
                true);
            Sel->StrokeDabs.push_back(Dab);
        }
    }
    else
    {
        float Du = SmoothedHit.U - PreviousStrokeHit.U;
        if (Du >  0.5f) Du -= 1.0f;
        if (Du < -0.5f) Du += 1.0f;
        float Dv = SmoothedHit.V - PreviousStrokeHit.V;
        if (Dv >  0.5f) Dv -= 1.0f;
        if (Dv < -0.5f) Dv += 1.0f;
        const float DistUv = std::sqrt(Du * Du + Dv * Dv);
        const float StepUv = std::max(0.0025f, RadiusUv * std::max(0.06f, Brush.Spacing * 1.8f));
        if (DistUv < StepUv * 0.45f)
        {
            return false;
        }
        const uint32_t Steps    = std::clamp(static_cast<uint32_t>(std::ceil(DistUv / StepUv)), 1u, 32u);
        const float    AngleRad = std::atan2(Dv, Du);
        for (uint32_t S = 1u; S <= Steps; ++S)
        {
            const float T = static_cast<float>(S) / static_cast<float>(Steps);
            const PaintSurfaceHitReading StepHit = InterpolateSurfaceHit(PreviousStrokeHit, SmoothedHit, T);
            Sel->StrokeDabs.push_back(ConstructStrokeDabFromBrush(
                Brush,
                StepHit,
                EraserMode,
                false,
                AngleRad,
                GeometryCache->StrokeDabSequenceCounter++));
        }
    }

    PreviousStrokeHit = SmoothedHit;
    ++ContentRevision;
    return true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                  QUERY HELPERS
//------------------------------------------------------------------------------------------------------------------------

PaintLayerEntry* TexturePaintSession::AccessSelectedLayer() noexcept
{
    const int32_t Idx = FindLayerVectorIndex(SelectedLayerId);
    return (Idx >= 0) ? &Layers[static_cast<std::size_t>(Idx)] : nullptr;
}

const PaintLayerEntry* TexturePaintSession::InspectSelectedLayer() const noexcept
{
    const int32_t Idx = FindLayerVectorIndex(SelectedLayerId);
    return (Idx >= 0) ? &Layers[static_cast<std::size_t>(Idx)] : nullptr;
}

int32_t TexturePaintSession::FindLayerVectorIndex(uint32_t LayerId) const noexcept
{
    for (std::size_t I = 0u; I < Layers.size(); ++I)
    {
        if (Layers[I].Id == LayerId)
        {
            return static_cast<int32_t>(I);
        }
    }
    return -1;
}

std::size_t TexturePaintSession::CountVisibleLayers() const noexcept
{
    std::size_t Total = 0u;
    for (const auto& L : Layers)
    {
        if (L.Category != PaintLayerCategory::Folder && L.Visible)
        {
            ++Total;
        }
    }
    return Total;
}

std::size_t TexturePaintSession::CountHiddenLayers() const noexcept
{
    const std::size_t NonFolder = CountNonFolderLayers();
    const std::size_t Vis       = CountVisibleLayers();
    return (NonFolder >= Vis) ? (NonFolder - Vis) : 0u;
}

std::size_t TexturePaintSession::CountNonFolderLayers() const noexcept
{
    std::size_t Total = 0u;
    for (const auto& L : Layers)
    {
        if (L.Category != PaintLayerCategory::Folder)
        {
            ++Total;
        }
    }
    return Total;
}

std::size_t TexturePaintSession::CountAttachedMasks() const noexcept
{
    std::size_t Total = 0u;
    for (const auto& L : Layers)
    {
        if (L.Mask.Attached && L.Mask.Enabled)
        {
            ++Total;
        }
    }
    return Total;
}

std::size_t TexturePaintSession::CountPaintedChannels() const noexcept
{
    std::array<bool, ChannelCount> Written {};
    for (const auto& L : Layers)
    {
        if (!L.Visible || L.Category == PaintLayerCategory::Folder)
        {
            continue;
        }
        for (std::size_t I = 0u; I < ChannelCount; ++I)
        {
            if (L.ActiveChannels[I])
            {
                Written[I] = true;
            }
        }
    }
    std::size_t Total = 0u;
    for (bool On : Written)
    {
        if (On) ++Total;
    }
    return Total;
}

bool TexturePaintSession::QueryMovableUp() const noexcept
{
    const int32_t Idx = FindLayerVectorIndex(SelectedLayerId);
    return Idx >= 0 && static_cast<std::size_t>(Idx) + 1u < Layers.size();
}

bool TexturePaintSession::QueryMovableDown() const noexcept
{
    return FindLayerVectorIndex(SelectedLayerId) > 0;
}

const PaintStudyDescriptor& TexturePaintSession::QueryActiveStudyDescriptor() const noexcept
{
    const std::size_t Index = static_cast<std::size_t>(Study);
    return PaintStudyEntries[Index < PaintStudyEntries.size() ? Index : 0u];
}

const std::array<PaintChannelDescriptor, TexturePaintSession::ChannelCount>& TexturePaintSession::QueryChannelRegistry() noexcept
{
    return PaintChannelEntries;
}

const PaintChannelDescriptor& TexturePaintSession::QueryChannelDescriptor(PaintSurfaceChannel Channel) noexcept
{
    const std::size_t Index = static_cast<std::size_t>(Channel);
    return PaintChannelEntries[Index < ChannelCount ? Index : 0u];
}

const std::array<const char*, 5u>& TexturePaintSession::QueryChannelGroupLabels() noexcept
{
    return PaintGroupLabels;
}

const std::array<PaintStudyDescriptor, 5u>& TexturePaintSession::QueryStudyRegistry() noexcept
{
    return PaintStudyEntries;
}

const std::array<const char*, 4u>& TexturePaintSession::QueryTeapotPartLabels() noexcept
{
    return TeapotPartNames;
}

const std::array<BrushLibraryPresetDescriptor, 12u>& TexturePaintSession::QueryBrushLibraryRegistry() noexcept
{
    return BrushLibraryEntries;
}

const std::array<const char*, 6u>& TexturePaintSession::QueryFontLabels() noexcept
{
    return FontPresetLabels;
}

const std::array<const char*, 12u>& TexturePaintSession::QueryMaterialPresetLabels() noexcept
{
    return MaterialPresetNames;
}

const std::array<const char*, 23u>& TexturePaintSession::QueryViewChannelLabels() noexcept
{
    return PaintViewChannelLabels;
}

const std::array<const char*, 10u>& TexturePaintSession::QueryBlendMethodLabels() noexcept
{
    return PaintBlendLabels;
}

const std::array<ColorRgba, 8u>& TexturePaintSession::QueryBrushQuickSwatches() noexcept
{
    return BrushQuickSwatches;
}

} // namespace Frontier::Workspaces

/*============================================================================================================================================
                                                    FRONTIEROS_3DVIEWPORT.SLANG
============================================================================================================================================*/
// 1:1 Slang port of FrontierOS CAR_WGSL + xrayPalette.js for Tune, Paint, Lighting & 3D Car Wallpaper.

struct CarViewportUniformBlock
{
    float4x4 ViewProj;
    float4   CamPos;       // xyz = camera, w = time
    float4   LightDir;     // xyz = light dir
    float4   Accent;       // rgb = highlight colour, w = pulse
    float4   Xray;         // rgb = x-ray base colour, w = shell intensity
    float4   Bg;           // rgb = background sRGB, w = ground enabled
    float4   Livery;       // x = type (0..5), y = width, z = offset, w = unused
    float4   LiveryColor;  // rgb = livery colour
    float4   Tire;         // rgb = tyre highlight colour, w = enabled
    uint4    Flags;        // x = highlight bitmask
};

[[vk::binding(0, 0)]] ConstantBuffer<CarViewportUniformBlock> CarUniforms;

struct CarVertexInput
{
    float3 Position : POSITION0;
    float3 Normal   : NORMAL0;
    float3 Color    : COLOR0;
    float4 Material : TEXCOORD0; // x = metallic, y = roughness, z = emissive, w = pearl (< -0.5 => carbon weave)
    float  Part     : TEXCOORD1;
};

struct CarVertexOutput
{
    float4               ClipPosition : SV_Position;
    float3               WorldPos     : TEXCOORD0;
    float3               Normal       : TEXCOORD1;
    float3               Color        : TEXCOORD2;
    float4               Material     : TEXCOORD3;
    nointerpolation uint PartId       : TEXCOORD4;
};

[shader("vertex")]
CarVertexOutput VertexEntry(CarVertexInput Input)
{
    CarVertexOutput Out;
    Out.ClipPosition = mul(CarUniforms.ViewProj, float4(Input.Position, 1.0));
    Out.WorldPos     = Input.Position;
    Out.Normal       = Input.Normal;
    Out.Color        = Input.Color;
    Out.Material     = Input.Material;
    Out.PartId       = uint(Input.Part + 0.5);
    return Out;
}

float3 EnvMap(float3 r)
{
    float  up    = r.y;
    float3 c     = lerp(float3(0.012, 0.013, 0.016), float3(0.05, 0.055, 0.065), smoothstep(-0.3, 0.6, up));
    float  strip = smoothstep(0.55, 0.8, up) * (0.45 + 0.55 * smoothstep(0.5, 0.0, abs(r.x)));
    c += float3(1.0, 1.0, 1.04) * strip * 2.2;
    float  side  = smoothstep(0.86, 0.96, abs(r.z)) * smoothstep(-0.05, 0.2, up) * smoothstep(0.55, 0.3, up);
    c += float3(0.85, 0.9, 1.0) * side * 1.1;
    float  side2 = smoothstep(0.9, 0.98, abs(r.x)) * smoothstep(0.0, 0.15, up) * smoothstep(0.45, 0.25, up);
    c += float3(0.9, 0.92, 1.0) * side2 * 0.8;
    c += CarUniforms.Xray.rgb * 0.25 * exp(-abs(up + 0.02) * 22.0);
    return c;
}

float3 ToLinear(float3 c) { return pow(max(c, float3(0.0, 0.0, 0.0)), float3(2.2, 2.2, 2.2)); }
float3 ToSrgb(float3 c)   { return pow(max(c, float3(0.0, 0.0, 0.0)), float3(1.0 / 2.2, 1.0 / 2.2, 1.0 / 2.2)); }

float3 AcesTone(float3 x)
{
    const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), float3(0.0, 0.0, 0.0), float3(1.0, 1.0, 1.0));
}

float3 GroundColor(float3 p)
{
    float  d     = length(p.xz);
    float3 bg    = CarUniforms.Bg.rgb;
    float3 c     = lerp(bg + float3(0.035, 0.038, 0.042), bg, smoothstep(0.5, 6.0, d));
    float2 q     = float2(p.x / 1.2, p.z / 2.55);
    float  sh    = smoothstep(1.3, 0.45, length(q));
    c *= (1.0 - sh * 0.9);
    float  ring1 = smoothstep(0.02, 0.0, abs(d - 3.3)) * 0.35;
    float  ring2 = smoothstep(0.012, 0.0, abs(d - 3.48)) * 0.18;
    float  a     = atan2(p.z, p.x);
    float  tick  = step(0.55, frac(a * 72.0 / 6.28318)) * smoothstep(0.06, 0.0, abs(d - 3.75)) * 0.22;
    float  marks = smoothstep(0.04, 0.0, abs(d - 3.75)) * step(0.985, abs(cos(a * 2.0))) * 1.2;
    c += float3(0.75, 0.8, 0.85) * (ring1 + ring2 + tick) * smoothstep(8.0, 3.0, d);
    c += CarUniforms.Tire.rgb * marks;
    c  = lerp(c, bg, smoothstep(4.5, 8.5, d));
    return c;
}

float LiveryMask(float3 p)
{
    float t = CarUniforms.Livery.x;
    float w = CarUniforms.Livery.y;
    float o = CarUniforms.Livery.z;
    if (t < 0.5) return 0.0;
    if (t < 1.5)
    {
        float x = abs(p.x - o);
        return step(x, w * 0.5 + 0.06) * step(0.06, x) * step(0.55, p.y);
    }
    if (t < 2.5) return step(abs(p.x - o), w) * step(0.55, p.y);
    if (t < 3.5) return step(abs(p.y - (0.52 + o * 0.3)), w * 0.35) * step(0.7, abs(p.x));
    if (t < 4.5) return smoothstep(0.78 + o * 0.2, 0.8 + o * 0.2, p.y);
    return smoothstep(0.6 + o, 1.6 + o, p.z + p.y * 0.4);
}

float CarbonWeave(float3 p)
{
    float2 s   = (p.xz + p.yy) * 28.0;
    float  a   = frac(s.x);
    float  b   = frac(s.y);
    float  chk = step(0.5, frac((floor(s.x) + floor(s.y)) * 0.5));
    return lerp(0.65 + 0.35 * sin(a * 3.14159), 0.65 + 0.35 * sin(b * 3.14159), chk);
}

float3 LitSolid(CarVertexOutput i)
{
    float3 n = normalize(i.Normal);
    float3 v = normalize(CarUniforms.CamPos.xyz - i.WorldPos);
    if (dot(n, v) < 0.0) n = -n;

    float3 base     = ToLinear(i.Color);
    float  metallic = i.Material.x;
    float  rough    = i.Material.y;
    float  emissive = i.Material.z;
    float  pearl    = i.Material.w;

    if (i.PartId == 0u)
    {
        float m = LiveryMask(i.WorldPos);
        base = lerp(base, ToLinear(CarUniforms.LiveryColor.rgb), m);
    }
    if (pearl < -0.5)
    {
        base = base * (0.5 + 0.9 * CarbonWeave(i.WorldPos)) + float3(0.004, 0.004, 0.004);
    }
    float ndv = max(dot(n, v), 0.0);
    if (pearl > 0.0)
    {
        float sh = pow(1.0 - ndv, 1.6) * pearl;
        base = lerp(base, float3(base.b * 0.9, base.r * 0.85, base.g * 1.05) + float3(0.02, 0.0, 0.05), sh * 0.7);
    }

    float3 l    = normalize(CarUniforms.LightDir.xyz);
    float3 h    = normalize(l + v);
    float  ndl  = max(dot(n, l), 0.0);
    float3 hemi = lerp(float3(0.02, 0.022, 0.026), float3(0.16, 0.17, 0.19), n.y * 0.5 + 0.5);
    float3 f0   = lerp(float3(0.04, 0.04, 0.04), base, metallic);
    float3 fres = f0 + (float3(1.0, 1.0, 1.0) - f0) * pow(1.0 - ndv, 5.0);
    float3 r    = reflect(-v, n);
    float3 envS = EnvMap(r);
    float3 envB = lerp(float3(0.03, 0.032, 0.036), float3(0.28, 0.3, 0.33), r.y * 0.5 + 0.5);
    float3 env  = lerp(envS, envB, clamp(rough * 1.3, 0.0, 1.0));
    float  shin = lerp(600.0, 6.0, rough);
    float  spec = pow(max(dot(n, h), 0.0), shin) * (1.0 - rough) * 3.0;

    float3 c = base * (1.0 - metallic) * (hemi + ndl * float3(1.0, 0.97, 0.93) * 0.95);
    c += env * fres * (1.0 - rough * 0.55);
    c += spec * lerp(float3(1.0, 1.0, 1.0), base, metallic) * ndl;
    if (i.PartId <= 2u)
    {
        float cc = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
        c += envS * cc * (1.0 - rough * 0.8) * 0.7;
    }
    c += base * emissive * 2.5;
    c *= lerp(0.45, 1.0, smoothstep(0.02, 0.5, i.WorldPos.y));
    return ToSrgb(AcesTone(c * 1.15));
}

bool IsHighlighted(uint part) { return part <= 30u && (((CarUniforms.Flags.x >> part) & 1u) == 1u); }
bool IsShell(uint part)       { return part <= 3u || part == 7u || part == 8u || part == 16u || part == 21u; }
bool IsSkin(uint part)        { return IsShell(part) || part == 4u || part == 5u || part == 20u; }

// Exact part palette from src/gfx/xrayPalette.js + carMesh.js PART enum
float3 SystemColor(uint part)
{
    switch (part)
    {
    case 9u:  case 12u: case 14u: return float3(1.000, 0.361, 0.388); // Engine (#ff5c63)
    case 10u:                     return float3(1.000, 0.788, 0.239); // Gearbox (#ffc93d)
    case 11u: case 13u: case 15u: return float3(0.243, 0.878, 0.541); // Drivetrain (#3ee08a)
    case 17u:                     return float3(0.710, 0.549, 1.000); // Suspension (#b58cff)
    case 4u:  case 5u:            return float3(0.298, 0.616, 1.000); // Tyres (#4c9dff)
    case 18u: case 19u:           return float3(0.247, 0.847, 1.000); // Brakes (#3fd8ff)
    default:                      return float3(0.0, 0.0, 0.0);
    }
}

float3 XrayColor(uint part)
{
    float3 sc    = SystemColor(part);
    bool   coded = (sc.x + sc.y + sc.z) > 0.0;
    if (IsHighlighted(part))
    {
        if (coded) return lerp(sc, float3(1.0, 1.0, 1.0), 0.18) * 1.15;
        return CarUniforms.Accent.rgb * (0.75 + 0.25 * CarUniforms.Accent.w);
    }
    if (coded)
    {
        return (CarUniforms.Flags.x != 0u) ? (sc * 0.5) : sc;
    }
    return CarUniforms.Xray.rgb * 0.55;
}

float3 GhostLit(CarVertexOutput i, float3 base, float emissive)
{
    float3 n    = normalize(i.Normal);
    float3 v    = normalize(CarUniforms.CamPos.xyz - i.WorldPos);
    if (dot(n, v) < 0.0) n = -n;
    float3 l    = normalize(CarUniforms.LightDir.xyz);
    float  ndl  = max(dot(n, l), 0.0);
    float  ndv  = max(dot(n, v), 0.0);
    float3 hemi = lerp(float3(0.05, 0.055, 0.06), float3(0.22, 0.23, 0.25), n.y * 0.5 + 0.5);
    float  spec = pow(max(dot(n, normalize(l + v)), 0.0), 40.0) * 0.35;
    float3 c    = base * (hemi + ndl * 0.9) + float3(spec, spec, spec) * ndl + base * pow(1.0 - ndv, 3.0) * 0.6 + base * emissive;
    return ToSrgb(AcesTone(c * 1.1));
}

[shader("fragment")]
float4 SolidFragmentEntry(CarVertexOutput i) : SV_Target0
{
    if (i.PartId == 31u)
    {
        if (CarUniforms.Bg.w < 0.5) discard;
        return float4(GroundColor(i.WorldPos), 1.0);
    }
    return float4(LitSolid(i), 1.0);
}

[shader("fragment")]
float4 GhostOpaqueFragmentEntry(CarVertexOutput i) : SV_Target0
{
    if (i.PartId == 31u)
    {
        if (CarUniforms.Bg.w < 0.5) discard;
        return float4(GroundColor(i.WorldPos), 1.0);
    }
    bool hl = IsHighlighted(i.PartId);
    if (!hl && IsSkin(i.PartId)) discard;
    if (hl)
    {
        float3 sc   = SystemColor(i.PartId);
        float3 base = ((sc.x + sc.y + sc.z) > 0.0) ? ToLinear(sc) : ToLinear(CarUniforms.Accent.rgb);
        return float4(GhostLit(i, base, 0.3 + 0.2 * CarUniforms.Accent.w), 1.0);
    }
    return float4(GhostLit(i, float3(0.085, 0.09, 0.1), 0.0), 1.0);
}

[shader("fragment")]
float4 GhostTransFragmentEntry(CarVertexOutput i) : SV_Target0
{
    if (i.PartId == 31u || !IsSkin(i.PartId) || IsHighlighted(i.PartId)) discard;
    float3 n    = normalize(i.Normal);
    float3 v    = normalize(CarUniforms.CamPos.xyz - i.WorldPos);
    float  fres = pow(1.0 - abs(dot(n, v)), 2.0);
    float  a    = 0.24 + 0.46 * fres;
    if (i.PartId == 1u) a *= 0.55;
    if (i.PartId == 7u || i.PartId == 8u) a = 0.55;
    float3 c = LitSolid(i);
    return float4(c * a, a);
}

[shader("fragment")]
float4 XrayFragmentEntry(CarVertexOutput i) : SV_Target0
{
    if (i.PartId == 31u)
    {
        float  d    = length(i.WorldPos.xz);
        float2 g    = abs(frac(i.WorldPos.xz * 2.0) - float2(0.5, 0.5));
        float  grid = smoothstep(0.47, 0.5, max(g.x, g.y)) * 0.05 * smoothstep(7.0, 1.0, d);
        float  ring = smoothstep(0.02, 0.0, abs(d - 3.3)) * 0.2;
        return float4(CarUniforms.Xray.rgb * (grid + ring), 1.0);
    }
    float3 n    = normalize(i.Normal);
    float3 v    = normalize(CarUniforms.CamPos.xyz - i.WorldPos);
    float  fres = pow(1.0 - abs(dot(n, v)), 2.2);
    float3 sc   = SystemColor(i.PartId);
    float  k    = 0.02 + fres * 0.35;
    if (IsHighlighted(i.PartId))                k = 0.12 + fres * 0.7;
    else if (IsShell(i.PartId))                 k = (0.004 + fres * 0.16) * CarUniforms.Xray.w;
    else if (i.PartId == 4u || i.PartId == 5u)  k = 0.03 + fres * 0.4;
    else if ((sc.x + sc.y + sc.z) > 0.0)        k = 0.05 + fres * 0.5;
    return float4(XrayColor(i.PartId) * k, 1.0);
}

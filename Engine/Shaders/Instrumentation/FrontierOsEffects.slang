/*============================================================================================================================================
                                                      FRONTIEROS_EFFECTS.SLANG
============================================================================================================================================*/
// 1:1 Slang port of FrontierOS WALL_WGSL live wallpaper & shell backdrop effects (topographic, aurora, grid, carbon, starfield + theme glows).

struct FrontierEffectsUniformBlock
{
    float4 ResTimeMode;  // x = WidthPx, y = HeightPx, z = ElapsedSeconds, w = WallpaperMode (0..4)
    float4 AccentRgba;   // rgb = theme accent
    float4 Accent2Rgba;  // rgb = secondary glow tint
    float4 BgGainRgba;   // rgb = base background sRGB, w = brightness gain
};

[[vk::binding(0, 0)]] ConstantBuffer<FrontierEffectsUniformBlock> EffectsUniforms;
[[vk::binding(1, 0)]] RWTexture2D<float4>                          OutEffectsImage;

float WallHash(float2 p)
{
    return frac(sin(dot(p, float2(127.1, 311.7))) * 43758.5453);
}

float WallNoise(float2 p)
{
    float2 i = floor(p);
    float2 f = frac(p);
    float2 u = f * f * (3.0 - 2.0 * f);
    return lerp(
        lerp(WallHash(i), WallHash(i + float2(1.0, 0.0)), u.x),
        lerp(WallHash(i + float2(0.0, 1.0)), WallHash(i + float2(1.0, 1.0)), u.x),
        u.y);
}

float WallFbm(float2 p0)
{
    float2 p = p0;
    float  a = 0.5;
    float  s = 0.0;
    for (int k = 0; k < 5; ++k)
    {
        s += a * WallNoise(p);
        p  = p * 2.03 + float2(1.7, 9.2);
        a *= 0.5;
    }
    return s;
}

float3 EvaluateFrontierWallpaper(float2 PixelCoord)
{
    float2 res  = max(EffectsUniforms.ResTimeMode.xy, float2(1.0, 1.0));
    float2 uv   = PixelCoord / res;
    float  asp  = res.x / res.y;
    float2 p    = float2(uv.x * asp, uv.y);
    float  t    = EffectsUniforms.ResTimeMode.z;
    float  mode = EffectsUniforms.ResTimeMode.w;

    float3 c = EffectsUniforms.BgGainRgba.rgb;
    c += EffectsUniforms.Accent2Rgba.rgb * 0.14 * smoothstep(0.9, 0.0, length(uv - float2(0.0, 0.0)));
    c += float3(0.05, 0.16, 0.42) * 0.55 * smoothstep(0.9, 0.0, length(uv - float2(1.0, 1.0)));

    if (mode < 0.5)
    {
        // 0: Topographic contour lines (analytic gradient width for compute parity)
        float h0    = WallFbm(p * 2.2 + float2(t * 0.012, t * 0.007));
        float hx    = WallFbm((p + float2(asp / res.x, 0.0)) * 2.2 + float2(t * 0.012, t * 0.007));
        float hy    = WallFbm((p + float2(0.0, 1.0 / res.y)) * 2.2 + float2(t * 0.012, t * 0.007));
        float wdt   = max((abs(hx - h0) + abs(hy - h0)) * 14.0, 0.02);
        float lines = abs(frac(h0 * 14.0) - 0.5);
        float l     = smoothstep(wdt * 1.2, 0.0, lines);
        float major = step(0.5, frac(h0 * 14.0 / 5.0 + 0.1));
        c += float3(0.5, 0.52, 0.56) * l * (0.05 + 0.04 * major) * smoothstep(1.4, 0.2, uv.y + 0.2);
        float peak  = smoothstep(0.62, 0.75, h0);
        c += EffectsUniforms.AccentRgba.rgb * l * peak * 0.25;
    }
    else if (mode < 1.5)
    {
        // 1: Aurora ribbons
        for (int k = 0; k < 3; ++k)
        {
            float  fk  = float(k);
            float  y   = 0.35 + 0.12 * fk + 0.08 * sin(p.x * (1.6 + fk * 0.4) + t * (0.08 + fk * 0.03))
                       + 0.05 * WallFbm(float2(p.x * 2.0 + t * 0.03, fk));
            float  d   = abs(uv.y - y);
            float3 col = lerp(EffectsUniforms.Accent2Rgba.rgb, EffectsUniforms.AccentRgba.rgb, fk / 2.0);
            c += col * 0.09 * exp(-d * 28.0) * (0.6 + 0.4 * WallFbm(float2(p.x * 6.0 - t * 0.1, fk * 3.0)));
        }
    }
    else if (mode < 2.5)
    {
        // 2: Perspective grid floor
        float hz = 0.46;
        if (uv.y > hz)
        {
            float z    = 1.0 / (uv.y - hz + 0.001);
            float x    = (uv.x - 0.5) * z * 1.4;
            float gz   = abs(frac(z * 0.6 - t * 0.12) - 0.5);
            float gx   = abs(frac(x * 0.6) - 0.5);
            float fade = smoothstep(0.0, 0.5, uv.y - hz);
            float g    = (smoothstep(0.03 * z * 0.3, 0.0, gz) * 0.4 + smoothstep(0.02 * z * 0.4, 0.0, gx) * 0.4) * fade;
            c += EffectsUniforms.Accent2Rgba.rgb * g * 0.35;
        }
        c += EffectsUniforms.AccentRgba.rgb * 0.12 * exp(-abs(uv.y - hz) * 40.0);
    }
    else if (mode < 3.5)
    {
        // 3: Carbon fibre weave
        float2 s   = PixelCoord / 6.0;
        float  chk = step(0.5, frac((floor(s.x) + floor(s.y)) * 0.5));
        float  a   = lerp(sin(frac(s.x) * 3.14159), sin(frac(s.y) * 3.14159), chk);
        c = lerp(c, c + float3(0.035, 0.037, 0.04) * a, 0.9);
        c += float3(0.12, 0.12, 0.12) * smoothstep(0.7, 0.0, abs(uv.x - uv.y * 0.6 - 0.2)) * 0.15;
    }
    else
    {
        // 4: Starfield
        float2 g  = floor(PixelCoord / 3.0);
        float  s  = WallHash(g);
        float  tw = 0.5 + 0.5 * sin(t * (0.5 + s * 2.0) + s * 40.0);
        c += float3(0.8, 0.85, 1.0) * step(0.9975, s) * tw * 0.8;
    }

    c *= 1.0 - 0.45 * pow(length(uv - float2(0.5, 0.5)) * 1.2, 2.2);
    c *= EffectsUniforms.BgGainRgba.w;
    return saturate(c);
}

[shader("compute")]
[numthreads(8, 8, 1)]
void ComputeEntry(uint3 DispatchThreadId : SV_DispatchThreadID)
{
    uint WidthPx  = uint(EffectsUniforms.ResTimeMode.x + 0.5);
    uint HeightPx = uint(EffectsUniforms.ResTimeMode.y + 0.5);
    if (DispatchThreadId.x >= WidthPx || DispatchThreadId.y >= HeightPx)
    {
        return;
    }
    float2 PixelCoord = float2(float(DispatchThreadId.x) + 0.5, float(DispatchThreadId.y) + 0.5);
    OutEffectsImage[DispatchThreadId.xy] = float4(EvaluateFrontierWallpaper(PixelCoord), 1.0);
}

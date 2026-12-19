/*============================================================================================================================================
                                                        FLUIDINJECTCOMPUTE.SLANG
============================================================================================================================================*/
// 🧩 Stage D (Slice S15) 1:1 Sphere/Disc/Box ReleaseSource injection with ValueNoise jitter & exponential pulse into velocity/state volumes
// Reference: Experimental/FluidEditor/Engine/FluidShaders.js L597-L683 (InjectFragment)

import ForceFieldNoise;
import FluidVolumeAccess;

//------------------------------------------------------------------------------------------------------------------------
//                                                    UNIFORM BLOCK & BINDINGS
//------------------------------------------------------------------------------------------------------------------------

public static const int kMaxFluidReleaseSources = 6;

/// Matches C++ FluidInjectUniformBlock byte-for-byte (560 bytes, 16-byte aligned).
public struct FluidInjectUniformBlock
{
    public FluidVolumeUniformBlock Volume;
    public float4                  InjectTiming;           // x = mode (0=velocity, 1=state), y = sourceCount, z = deltaTime, w = simulationTime
    public float4                  SourcePosRadius[6];     // xyz = position (m), w = radius (m)
    public float4                  SourceVelDensity[6];    // xyz = velocity (m/s), w = density * envelope
    public float4                  SourceTempFuelShape[6]; // x = temp * env, y = fuel * env, z = jitter, w = shape (0=Sphere, 1=Disc, 2=Box)
    public float4                  SourceOrientPulse[6];   // xyz = orientation, w = pulse period (s)
};

[[vk::binding(0, 0)]] ConstantBuffer<FluidInjectUniformBlock> uParams;
[[vk::binding(1, 0)]] Texture3D<float4>                       gTarget;
[[vk::binding(2, 0)]] [format("rgba16f")] RWTexture3D<float4>                     gOutput;

//------------------------------------------------------------------------------------------------------------------------
//                                                      MASK EVALUATION
//------------------------------------------------------------------------------------------------------------------------

float EvaluateReleaseSourceMask(int index, float3 world)
{
    float4 a = uParams.SourcePosRadius[index];
    float4 c = uParams.SourceTempFuelShape[index];
    float4 d = uParams.SourceOrientPulse[index];

    float cellSize = max(uParams.Volume.GridCentreCellSize.w, 1.0e-5);
    float3 r       = world - a.xyz;
    float radius   = max(a.w, cellSize);
    int shape      = int(c.w + 0.5);
    float edge     = cellSize * 1.5;
    float mask     = 0.0;

    if (shape == 0)
    {
        mask = 1.0 - smoothstep(radius - edge, radius, length(r));
    }
    else if (shape == 1)
    {
        float nLen   = length(d.xyz);
        float3 n     = (nLen > 1.0e-5) ? (d.xyz / nLen) : float3(0.0, 1.0, 0.0);
        float along  = abs(dot(r, n));
        float radial = length(r - n * dot(r, n));
        mask = (1.0 - smoothstep(radius - edge, radius, radial)) * (1.0 - smoothstep(edge * 0.6, edge * 1.4, along));
    }
    else if (shape == 3)
    {
        // Two flame seats share one of the six source slots without changing the 560-byte uniform layout.
        // Orientation is a half-separation in metres, not a unit normal, for this shape only.
        float FirstMask  = 1.0 - smoothstep(radius - edge, radius, length(r - d.xyz));
        float SecondMask = 1.0 - smoothstep(radius - edge, radius, length(r + d.xyz));
        mask = FirstMask * 0.6 + SecondMask * 0.4;
    }
    else if (shape == 4)
    {
        // Half-open swept capsule along (prevPos - currPos): tapers the already-emitted prevPos endcap so
        // consecutive solver steps join seamlessly without double-stamping periodic knots along the track!
        float3 seg     = d.xyz;
        float  segLen2 = dot(seg, seg);
        float  proj    = dot(r, seg);
        float  tSeg    = (segLen2 > 1.0e-6) ? saturate(proj / segLen2) : 0.0;
        float  dist    = length(r - seg * tSeg);
        float  srcSeed = float(index) * 17.13;
        float  wobble  = (c.z > 0.0 && dist < radius * 1.25)
            ? ((ValueNoise(world * (0.95 / radius) + float3(srcSeed + uParams.InjectTiming.w * 0.83, -uParams.InjectTiming.w * 1.19, srcSeed * 0.61)) - 0.5) * radius * 0.16 * clamp(c.z, 0.0, 1.0))
            : 0.0;
        float  tailFade = 1.0;
        if (segLen2 > 1.0e-4)
        {
            float segLen = sqrt(segLen2);
            float overlapSpan = min(radius * 0.70, segLen * 0.48);
            tailFade = 1.0 - smoothstep(segLen2 - segLen * overlapSpan, segLen2 + segLen * 0.18, proj);
        }
        mask = (1.0 - smoothstep(radius - edge, radius, max(0.0, dist + wobble))) * tailFade;
    }
    else
    {
        float3 q = abs(r) - float3(radius, radius, radius);
        float boxDistance = max(q.x, max(q.y, q.z));
        mask = 1.0 - smoothstep(-edge, 0.0, boxDistance);
    }

    float simTime = uParams.InjectTiming.w;
    float jitter  = c.z;
    if (mask > 0.0 && jitter > 0.0)
    {
        float srcPhase = float(index) * 11.71;
        float n = ValueNoise(world * (1.45 / radius) + float3(srcPhase, simTime * 1.27, -simTime * 0.79 + srcPhase * 0.37));
        float mod = (shape == 4) ? (0.80 + 0.40 * smoothstep(0.20, 0.82, n)) : (smoothstep(0.25, 0.8, n) * 1.4);
        mask *= lerp(1.0, mod, clamp(jitter, 0.0, 1.0));
    }

    float pulse = d.w;
    if (pulse > 0.0)
    {
        float phase = frac(simTime / pulse);
        mask *= exp(-phase * 7.0) * step(phase, 0.45);
    }

    return clamp(mask, 0.0, 1.0);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                      COMPUTE ENTRY
//------------------------------------------------------------------------------------------------------------------------

[shader("compute")]
[numthreads(8, 8, 4)]
void ComputeEntry(uint3 dispatchThreadId : SV_DispatchThreadID)
{
    int3 cell = int3(dispatchThreadId);
    if (!CellInsideDense(uParams.Volume, cell)) return;
    if (SolidAtCell(uParams.Volume, cell))
    {
        gOutput[cell] = float4(0.0, 0.0, 0.0, 0.0);
        return;
    }

    float3 world    = WorldFromCell(uParams.Volume, float3(cell) + 0.5);
    float4 value    = FetchCellDense(gTarget, uParams.Volume, cell);
    int mode        = int(uParams.InjectTiming.x + 0.5);
    int sourceCount = min(int(uParams.InjectTiming.y + 0.5), kMaxFluidReleaseSources);
    float dt        = uParams.InjectTiming.z;
    float blend     = min(1.0, dt * 10.0);

    float simTime   = uParams.InjectTiming.w;

    for (int i = 0; i < sourceCount; ++i)
    {
        float mask = EvaluateReleaseSourceMask(i, world);
        if (mask > 0.0)
        {
            float4 b = uParams.SourceVelDensity[i];
            float4 c = uParams.SourceTempFuelShape[i];
            float4 d = uParams.SourceOrientPulse[i];
            float  sweptGain = (int(c.w + 0.5) == 4) ? clamp(1.0 + length(d.xyz) * 3.8, 1.0, 3.6) : 1.0;
            float  effBlend  = min(1.0, blend * sweptGain);

            // Non-repeating multi-scale baroclinic thermal plume columns (breaks floor-vacuum sheet suction so
            // lateral air entrainment feeds genuinely varied, fast-rising convective smoke clouds!)
            float nCoarse          = ValueNoise(world * 0.46 + float3(float(i) * 7.31, -simTime * 0.58, simTime * 0.37));
            float nMed             = ValueNoise(world * 1.28 + float3(-simTime * 0.91, float(i) * 13.17, -simTime * 0.53));
            float thermalPuff      = clamp(nCoarse * 0.64 + nMed * 0.36, 0.0, 1.0);
            float plumeLift        = smoothstep(0.36, 0.64, thermalPuff);
            bool  smokePlumeActive = (c.y <= 0.01 && c.x > 0.04);

            if (mode == 0)
            {
                if (dot(b.xyz, b.xyz) > 0.0)
                {
                    float3 targetVel = b.xyz;
                    if (smokePlumeActive && targetVel.y > 0.0)
                    {
                        targetVel.y *= (0.42 + 1.30 * plumeLift);
                    }
                    value.xyz = lerp(value.xyz, targetVel, min(1.0, mask * effBlend));
                }
            }
            else
            {
                float densRate = b.w * (smokePlumeActive ? (0.76 + 0.48 * plumeLift) : 1.0);
                float tempVal  = c.x * (smokePlumeActive ? (0.42 + 0.94 * plumeLift) : 1.0);
                value.x = min(value.x + mask * densRate * dt * 6.0, max(value.x, densRate * 1.5));
                value.y = lerp(value.y, max(value.y, tempVal), min(1.0, mask * effBlend));
                value.z = min(value.z + mask * c.y * dt * 6.0, max(value.z, c.y * 1.5));
            }
        }
    }

    gOutput[cell] = value;
}

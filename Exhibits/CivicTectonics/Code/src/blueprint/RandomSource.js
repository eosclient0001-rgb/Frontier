/*============================================================================================================================================
                                                          RANDOMSOURCE.JS
============================================================================================================================================*/
// 🧩 Deterministic scalar streams and smooth value fields shared by every city, building and damage decision.

export function CreateRandomSource(Seed)
{
    let State = (Seed >>> 0) || 0x9e3779b9;

    const Next = () =>
    {
        State = (State + 0x6d2b79f5) | 0;
        let Mix = Math.imul(State ^ (State >>> 15), 1 | State);
        Mix = (Mix + Math.imul(Mix ^ (Mix >>> 7), 61 | Mix)) ^ Mix;
        return ((Mix ^ (Mix >>> 14)) >>> 0) / 4294967296;
    };

    return {
        Next,
        Range: (Minimum, Maximum) => Minimum + (Maximum - Minimum) * Next(),
        Integer: (Minimum, Maximum) => Math.floor(Minimum + (Maximum - Minimum + 1) * Next()),
        Chance: (Probability) => Next() < Probability,
        Pick: (Entries) => Entries[Math.min(Entries.length - 1, Math.floor(Next() * Entries.length))],
        Signed: (Magnitude) => (Next() * 2 - 1) * Magnitude,
        Gaussian: () =>
        {
            const First = Math.max(1e-7, Next());
            const Second = Next();
            return Math.sqrt(-2 * Math.log(First)) * Math.cos(6.283185307179586 * Second);
        }
    };
}

function HashScalar(First, Second, Third)
{
    let Mix = Math.imul(First | 0, 0x27d4eb2d) ^ Math.imul(Second | 0, 0x165667b1) ^ Math.imul(Third | 0, 0x9e3779b1);
    Mix = Math.imul(Mix ^ (Mix >>> 15), 0x85ebca6b);
    Mix = Math.imul(Mix ^ (Mix >>> 13), 0xc2b2ae35);
    return ((Mix ^ (Mix >>> 16)) >>> 0) / 4294967296;
}

const SmoothCurve = (Value) => Value * Value * (3 - 2 * Value);

export function CreateValueField(Seed)
{
    const Origin = Seed | 0;

    const Sample2 = (X, Z) =>
    {
        const CellX = Math.floor(X), CellZ = Math.floor(Z);
        const LocalX = SmoothCurve(X - CellX), LocalZ = SmoothCurve(Z - CellZ);
        const Corner00 = HashScalar(CellX, CellZ, Origin);
        const Corner10 = HashScalar(CellX + 1, CellZ, Origin);
        const Corner01 = HashScalar(CellX, CellZ + 1, Origin);
        const Corner11 = HashScalar(CellX + 1, CellZ + 1, Origin);
        const Lower = Corner00 + (Corner10 - Corner00) * LocalX;
        const Upper = Corner01 + (Corner11 - Corner01) * LocalX;
        return Lower + (Upper - Lower) * LocalZ;
    };

    const Sample3 = (X, Y, Z) =>
    {
        const CellX = Math.floor(X), CellY = Math.floor(Y), CellZ = Math.floor(Z);
        const LocalX = SmoothCurve(X - CellX), LocalY = SmoothCurve(Y - CellY), LocalZ = SmoothCurve(Z - CellZ);
        const Read = (OffsetX, OffsetY, OffsetZ) => HashScalar(CellX + OffsetX, CellY * 131 + CellZ + OffsetZ, Origin + OffsetY * 977);
        const LowerRow = (OffsetZ) =>
        {
            const Left = Read(0, 0, OffsetZ) + (Read(1, 0, OffsetZ) - Read(0, 0, OffsetZ)) * LocalX;
            const Right = Read(0, 1, OffsetZ) + (Read(1, 1, OffsetZ) - Read(0, 1, OffsetZ)) * LocalX;
            return Left + (Right - Left) * LocalY;
        };
        const Near = LowerRow(0), Far = LowerRow(1);
        return Near + (Far - Near) * LocalZ;
    };

    const Fractal2 = (X, Z, Frequency, Octaves = 3) =>
    {
        let Sum = 0, Amplitude = 0.5, Total = 0, Scale = Frequency;
        for (let Octave = 0; Octave < Octaves; ++Octave)
        {
            Sum += Sample2(X * Scale, Z * Scale) * Amplitude;
            Total += Amplitude;
            Amplitude *= 0.5;
            Scale *= 2.03;
        }
        return Sum / Total;
    };

    return { Sample2, Sample3, Fractal2 };
}

// 📝 Clamp helper kept local to the blueprint library so generated data stays independent of render-side math.
export const ClampUnit = (Value) => Value < 0 ? 0 : Value > 1 ? 1 : Value;
export const LerpScalar = (Start, End, Weight) => Start + (End - Start) * Weight;

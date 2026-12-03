// BRIDGEMATH.JS
// 🌉 Minimal column-major mat4 / vec3 kit for the bridge level. Matrices are Float32Array(16), column-major,
//    matching both WGSL uniform layout and WebGL2 uniformMatrix4fv (transpose=false).

export function Vec3(X = 0, Y = 0, Z = 0) { return [X, Y, Z]; }
export function Add(A, B) { return [A[0] + B[0], A[1] + B[1], A[2] + B[2]]; }
export function Sub(A, B) { return [A[0] - B[0], A[1] - B[1], A[2] - B[2]]; }
export function Scale(A, S) { return [A[0] * S, A[1] * S, A[2] * S]; }
export function Dot(A, B) { return A[0] * B[0] + A[1] * B[1] + A[2] * B[2]; }
export function Cross(A, B) { return [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; }
export function Length(A) { return Math.hypot(A[0], A[1], A[2]); }
export function Normalize(A) { const L = Length(A) || 1; return [A[0] / L, A[1] / L, A[2] / L]; }
export function Lerp(A, B, T) { return [A[0] + (B[0] - A[0]) * T, A[1] + (B[1] - A[1]) * T, A[2] + (B[2] - A[2]) * T]; }

export function Identity()
{
    return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function Multiply(A, B)   // A · B, column-major
{
    const Out = new Float32Array(16);
    for (let C = 0; C < 4; C++)
        for (let R = 0; R < 4; R++)
            Out[C * 4 + R] = A[R] * B[C * 4] + A[4 + R] * B[C * 4 + 1] + A[8 + R] * B[C * 4 + 2] + A[12 + R] * B[C * 4 + 3];
    return Out;
}

// 📝 ZeroToOne: WebGPU clip depth is [0,1], WebGL2 is [-1,1].
export function Perspective(FovY, Aspect, Near, Far, ZeroToOne)
{
    const F = 1 / Math.tan(FovY / 2);
    const Out = new Float32Array(16);
    Out[0] = F / Aspect; Out[5] = F;
    if (ZeroToOne)
    {
        Out[10] = Far / (Near - Far); Out[11] = -1;
        Out[14] = Near * Far / (Near - Far);
    }
    else
    {
        Out[10] = (Far + Near) / (Near - Far); Out[11] = -1;
        Out[14] = 2 * Near * Far / (Near - Far);
    }
    return Out;
}

export function Ortho(Left, Right, Bottom, Top, Near, Far, ZeroToOne)
{
    const Out = Identity();
    Out[0] = 2 / (Right - Left); Out[5] = 2 / (Top - Bottom);
    Out[12] = -(Right + Left) / (Right - Left); Out[13] = -(Top + Bottom) / (Top - Bottom);
    if (ZeroToOne)
    {
        Out[10] = 1 / (Near - Far);
        Out[14] = Near / (Near - Far);
    }
    else
    {
        Out[10] = 2 / (Near - Far);
        Out[14] = (Far + Near) / (Near - Far);
    }
    return Out;
}

export function LookAt(Eye, Target, Up)
{
    const Forward = Normalize(Sub(Target, Eye));
    const Right = Normalize(Cross(Forward, Up));
    const TrueUp = Cross(Right, Forward);
    const Out = Identity();
    Out[0] = Right[0]; Out[4] = Right[1]; Out[8] = Right[2];
    Out[1] = TrueUp[0]; Out[5] = TrueUp[1]; Out[9] = TrueUp[2];
    Out[2] = -Forward[0]; Out[6] = -Forward[1]; Out[10] = -Forward[2];
    Out[12] = -Dot(Right, Eye); Out[13] = -Dot(TrueUp, Eye); Out[14] = Dot(Forward, Eye);
    return Out;
}

// 📝 Compose a rigid model matrix: translation, yaw (rad) then pitch (rad) then roll (rad), and anisotropic scale.
export function Compose(Position, [Yaw, Pitch, Roll], Size)
{
    const Cy = Math.cos(Yaw), Sy = Math.sin(Yaw);
    const Cp = Math.cos(Pitch), Sp = Math.sin(Pitch);
    const Cr = Math.cos(Roll), Sr = Math.sin(Roll);
    // R = Ry · Rx · Rz
    const R00 = Cy * Cr + Sy * Sp * Sr, R01 = -Cy * Sr + Sy * Sp * Cr, R02 = Sy * Cp;
    const R10 = Cp * Sr,                R11 = Cp * Cr,                 R12 = -Sp;
    const R20 = -Sy * Cr + Cy * Sp * Sr, R21 = Sy * Sr + Cy * Sp * Cr, R22 = Cy * Cp;
    return new Float32Array([
        R00 * Size[0], R10 * Size[0], R20 * Size[0], 0,
        R01 * Size[1], R11 * Size[1], R21 * Size[1], 0,
        R02 * Size[2], R12 * Size[2], R22 * Size[2], 0,
        Position[0], Position[1], Position[2], 1,
    ]);
}

// 📝 Segment basis: unit Y-cylinder mapped onto A→B with radius R. Returns {Model, Normal}.
export function TubeModel(A, B, Radius)
{
    const Dir = Sub(B, A);
    const Len = Length(Dir) || 0.001;
    const Y = [Dir[0] / Len, Dir[1] / Len, Dir[2] / Len];
    const Hint = Math.abs(Y[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0];
    const X = Normalize(Cross(Hint, Y));
    const Z = Cross(X, Y);
    const Mid = Scale(Add(A, B), 0.5);
    const Model = new Float32Array([
        X[0] * Radius, X[1] * Radius, X[2] * Radius, 0,
        Y[0] * Len, Y[1] * Len, Y[2] * Len, 0,
        Z[0] * Radius, Z[1] * Radius, Z[2] * Radius, 0,
        Mid[0], Mid[1], Mid[2], 1,
    ]);
    // Normal matrix = R · S⁻¹ (columns: X/r, Y/len, Z/r)
    const Normal = new Float32Array([
        X[0] / Radius, X[1] / Radius, X[2] / Radius, 0,
        Y[0] / Len, Y[1] / Len, Y[2] / Len, 0,
        Z[0] / Radius, Z[1] / Radius, Z[2] / Radius, 0,
    ]);
    return { Model, Normal };
}

// 📝 Normal matrix for a Compose()d model: R · S⁻¹, stored as 3 padded vec4 columns (12 floats).
export function NormalOf(Model)
{
    const Normal = new Float32Array(12);
    for (let C = 0; C < 3; C++)
    {
        const L = Math.hypot(Model[C * 4], Model[C * 4 + 1], Model[C * 4 + 2]) || 1;
        Normal[C * 4]     = Model[C * 4]     / (L * L);
        Normal[C * 4 + 1] = Model[C * 4 + 1] / (L * L);
        Normal[C * 4 + 2] = Model[C * 4 + 2] / (L * L);
    }
    return Normal;
}

export function Hex(Rgb)
{
    const V = parseInt(Rgb.slice(1), 16);
    return [((V >> 16) & 255) / 255, ((V >> 8) & 255) / 255, (V & 255) / 255];
}

export function Mix(A, B, T) { return A + (B - A) * T; }
export function Clamp(V, Lo, Hi) { return Math.min(Hi, Math.max(Lo, V)); }

// WEBGLRENDERER.JS
// 🌉 Fallback renderer for browsers without WebGPU: WebGL2 + GLSL 300 es. Mirrors WebGpuRenderer.js feature for
//    feature — same 288 B uniform block, same instanced box/tube draws, same PCF shadow map, water and sky.

const VertexSolid = `#version 300 es
precision highp float;
layout(location = 0) in vec3 Pos;
layout(location = 1) in vec3 Normal;
layout(location = 2) in vec4 Model0;
layout(location = 3) in vec4 Model1;
layout(location = 4) in vec4 Model2;
layout(location = 5) in vec4 Model3;
layout(location = 6) in vec4 Norm0;
layout(location = 7) in vec4 Norm1;
layout(location = 8) in vec4 Norm2;
layout(location = 9) in vec4 Tint;
layout(std140) uniform Globals {
    mat4 ViewProj; mat4 LightViewProj;
    vec4 CameraPosTime; vec4 SunDirPad; vec4 SunColorPad;
    vec4 HemiSkyPad; vec4 HemiGroundPad; vec4 FogColorDens;
    vec4 CamFwdAspect; vec4 CamRightTan; vec4 CamUpPad; vec4 ScreenSize;
};
out vec3 World; out vec3 Nrm; out vec4 Col;
void main() {
    mat4 Model = mat4(Model0, Model1, Model2, Model3);
    World = (Model * vec4(Pos, 1.0)).xyz;
    Nrm = normalize(Norm0.xyz * Normal.x + Norm1.xyz * Normal.y + Norm2.xyz * Normal.z);
    Col = Tint;
    gl_Position = ViewProj * vec4(World, 1.0);
}`;

const VertexDepth = `#version 300 es
precision highp float;
layout(location = 0) in vec3 Pos;
layout(location = 2) in vec4 Model0;
layout(location = 3) in vec4 Model1;
layout(location = 4) in vec4 Model2;
layout(location = 5) in vec4 Model3;
layout(std140) uniform Globals {
    mat4 ViewProj; mat4 LightViewProj;
    vec4 CameraPosTime; vec4 SunDirPad; vec4 SunColorPad;
    vec4 HemiSkyPad; vec4 HemiGroundPad; vec4 FogColorDens;
    vec4 CamFwdAspect; vec4 CamRightTan; vec4 CamUpPad; vec4 ScreenSize;
};
void main() {
    mat4 Model = mat4(Model0, Model1, Model2, Model3);
    gl_Position = LightViewProj * (Model * vec4(Pos, 1.0));
}`;

const FragmentSolid = `#version 300 es
precision highp float;
uniform highp sampler2DShadow ShadowTex;
layout(std140) uniform Globals {
    mat4 ViewProj; mat4 LightViewProj;
    vec4 CameraPosTime; vec4 SunDirPad; vec4 SunColorPad;
    vec4 HemiSkyPad; vec4 HemiGroundPad; vec4 FogColorDens;
    vec4 CamFwdAspect; vec4 CamRightTan; vec4 CamUpPad; vec4 ScreenSize;
};
in vec3 World; in vec3 Nrm; in vec4 Col;
out vec4 Frag;
float ShadowAt(vec3 P) {
    vec4 Clip = LightViewProj * vec4(P, 1.0);
    vec3 Ndc = Clip.xyz / Clip.w;
    vec2 Uv = Ndc.xy * 0.5 + 0.5;
    float Depth = Ndc.z * 0.5 + 0.5;
    if (Uv.x <= 0.001 || Uv.x >= 0.999 || Uv.y <= 0.001 || Uv.y >= 0.999 || Depth <= 0.0 || Depth >= 1.0) return 1.0;
    float Sum = 0.0; float Texel = 1.0 / 2048.0; float Ref = Depth - 0.0012;
    for (int Dy = -1; Dy <= 1; Dy++)
        for (int Dx = -1; Dx <= 1; Dx++)
            Sum += texture(ShadowTex, vec3(Uv + vec2(float(Dx), float(Dy)) * Texel, Ref));
    return Sum / 9.0;
}
void main() {
    vec3 N = normalize(Nrm);
    vec3 L = SunDirPad.xyz;
    vec3 V = normalize(CameraPosTime.xyz - World);
    float Diff = max(dot(N, L), 0.0);
    vec3 Hemi = mix(HemiGroundPad.xyz, HemiSkyPad.xyz, N.y * 0.5 + 0.5);
    float Sh = ShadowAt(World);
    vec3 Hv = normalize(L + V);
    float SpecTerm = pow(max(dot(N, Hv), 0.0), 46.0) * 0.35 * Sh;
    vec3 C = Col.rgb * (Hemi * 0.9 + SunColorPad.xyz * Diff * Sh * 1.2) + SunColorPad.xyz * SpecTerm + Col.rgb * Col.a;
    float Dist = length(CameraPosTime.xyz - World);
    float Fog = 1.0 - exp2(-Dist * FogColorDens.w * 1.442695);
    C = mix(C, FogColorDens.xyz, clamp(Fog, 0.0, 1.0));
    Frag = vec4(pow(max(C, vec3(0.0)), vec3(1.0 / 2.2)), 1.0);
}`;

const VertexWater = `#version 300 es
precision highp float;
layout(location = 0) in vec2 Grid;
layout(std140) uniform Globals {
    mat4 ViewProj; mat4 LightViewProj;
    vec4 CameraPosTime; vec4 SunDirPad; vec4 SunColorPad;
    vec4 HemiSkyPad; vec4 HemiGroundPad; vec4 FogColorDens;
    vec4 CamFwdAspect; vec4 CamRightTan; vec4 CamUpPad; vec4 ScreenSize;
};
out vec3 World; out vec2 Slope;
void main() {
    float T = CameraPosTime.w;
    float X = Grid.x, Z = Grid.y;
    float Fade = exp2(-distance(CameraPosTime.xyz, vec3(X, -62.0, Z)) * 0.0016);
    float Y = -62.0
        + Fade * (0.45 * sin(X * 0.0698 + T * 0.9 + Z * 0.021)
        +         0.26 * sin(Z * 0.1337 - T * 1.24 + X * 0.031));
    float Dx = Fade * (0.45 * 0.0698 * cos(X * 0.0698 + T * 0.9 + Z * 0.021)
             +         0.26 * 0.031 * cos(Z * 0.1337 - T * 1.24 + X * 0.031));
    float Dz = Fade * (0.45 * 0.021 * cos(X * 0.0698 + T * 0.9 + Z * 0.021)
             +         0.26 * 0.1337 * cos(Z * 0.1337 - T * 1.24 + X * 0.031));
    World = vec3(X, Y, Z);
    Slope = vec2(Dx, Dz);
    gl_Position = ViewProj * vec4(World, 1.0);
}`;

const FragmentWater = `#version 300 es
precision highp float;
layout(std140) uniform Globals {
    mat4 ViewProj; mat4 LightViewProj;
    vec4 CameraPosTime; vec4 SunDirPad; vec4 SunColorPad;
    vec4 HemiSkyPad; vec4 HemiGroundPad; vec4 FogColorDens;
    vec4 CamFwdAspect; vec4 CamRightTan; vec4 CamUpPad; vec4 ScreenSize;
};
in vec3 World; in vec2 Slope;
out vec4 Frag;
void main() {
    float T = CameraPosTime.w;
    float Dist0 = distance(CameraPosTime.xyz, World);
    float RippleFade = exp2(-Dist0 * 0.0032);
    // 📝 Decorrelated directions: axis-aligned ripples interfere into a visible chevron moiré.
    float RippleX = (0.10 * cos(World.x * 0.49 + World.z * 0.29 + T * 1.7)
                   + 0.05 * cos(World.x * 1.13 - World.z * 0.61 - T * 2.3)) * RippleFade;
    float RippleZ = (0.10 * cos(World.z * 0.53 - World.x * 0.27 - T * 1.4)
                   + 0.05 * cos(World.z * 1.21 + World.x * 0.57 + T * 2.1)) * RippleFade;
    vec3 N = normalize(vec3(-Slope.x + RippleX, 1.0, -Slope.y + RippleZ));
    vec3 V = normalize(CameraPosTime.xyz - World);
    float Fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    vec3 C = mix(vec3(0.045, 0.10, 0.14), FogColorDens.xyz * 0.85, Fres * 0.75);
    vec3 R = reflect(-V, N);
    float SunHit = max(dot(R, SunDirPad.xyz), 0.0);
    C += SunColorPad.xyz * (pow(SunHit, 700.0) * 2.4 + pow(SunHit, 28.0) * 0.10);
    C *= (HemiSkyPad.xyz + vec3(1.0)) * 0.55;
    float Fog = 1.0 - exp2(-Dist0 * FogColorDens.w * 1.442695);
    C = mix(C, FogColorDens.xyz, clamp(Fog, 0.0, 1.0));
    Frag = vec4(pow(max(C, vec3(0.0)), vec3(1.0 / 2.2)), 1.0);
}`;

const VertexSky = `#version 300 es
precision highp float;
void main() {
    vec2 P = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 1.0 : (gl_VertexID == 1 ? 1.0 : -3.0));
    gl_Position = vec4(P, 0.9999, 1.0);
}`;

const FragmentSky = `#version 300 es
precision highp float;
layout(std140) uniform Globals {
    mat4 ViewProj; mat4 LightViewProj;
    vec4 CameraPosTime; vec4 SunDirPad; vec4 SunColorPad;
    vec4 HemiSkyPad; vec4 HemiGroundPad; vec4 FogColorDens;
    vec4 CamFwdAspect; vec4 CamRightTan; vec4 CamUpPad; vec4 ScreenSize;
};
out vec4 Frag;
void main() {
    vec2 Ndc = vec2(gl_FragCoord.x / ScreenSize.x * 2.0 - 1.0, gl_FragCoord.y / ScreenSize.y * 2.0 - 1.0);
    vec3 Dir = normalize(CamFwdAspect.xyz
        + CamRightTan.xyz * (Ndc.x * CamRightTan.w * CamFwdAspect.w)
        + CamUpPad.xyz * (Ndc.y * CamRightTan.w));
    float Up = max(Dir.y, 0.0);
    vec3 C = mix(FogColorDens.xyz, vec3(0.10, 0.20, 0.38), pow(Up, 0.55));
    float SunHit = max(dot(Dir, SunDirPad.xyz), 0.0);
    C += SunColorPad.xyz * (pow(SunHit, 900.0) * 3.2 + pow(SunHit, 18.0) * 0.22);
    C = mix(C, FogColorDens.xyz * 1.05, pow(1.0 - Up, 6.0) * 0.6);
    Frag = vec4(pow(max(C, vec3(0.0)), vec3(1.0 / 2.2)), 1.0);
}`;

//------------------------------------------------------------------------------------------------------------------------

export async function CreateWebGlRenderer(Canvas)
{
    const Gl = Canvas.getContext('webgl2', { antialias: true });
    if (!Gl) throw new Error('WebGL2 unavailable');

    function Compile(Type, Source)
    {
        const Shader = Gl.createShader(Type);
        Gl.shaderSource(Shader, Source);
        Gl.compileShader(Shader);
        if (!Gl.getShaderParameter(Shader, Gl.COMPILE_STATUS))
            throw new Error('Shader: ' + Gl.getShaderInfoLog(Shader));
        return Shader;
    }
    function Link(Vs, Fs)
    {
        const Program = Gl.createProgram();
        Gl.attachShader(Program, Compile(Gl.VERTEX_SHADER, Vs));
        if (Fs) Gl.attachShader(Program, Compile(Gl.FRAGMENT_SHADER, Fs));
        Gl.linkProgram(Program);
        if (!Gl.getProgramParameter(Program, Gl.LINK_STATUS))
            throw new Error('Link: ' + Gl.getProgramInfoLog(Program));
        const Block = Gl.getUniformBlockIndex(Program, 'Globals');
        if (Block !== Gl.INVALID_INDEX) Gl.uniformBlockBinding(Program, Block, 0);
        return Program;
    }

    const SolidProgram = Link(VertexSolid, FragmentSolid);
    const DepthProgram = Link(VertexDepth, `#version 300 es\nprecision mediump float;\nout vec4 F; void main() { F = vec4(1.0); }`);
    const WaterProgram = Link(VertexWater, FragmentWater);
    const SkyProgram   = Link(VertexSky, FragmentSky);

    const UniformBuffer = Gl.createBuffer();
    Gl.bindBuffer(Gl.UNIFORM_BUFFER, UniformBuffer);
    Gl.bufferData(Gl.UNIFORM_BUFFER, 288, Gl.DYNAMIC_DRAW);

    // Shadow map (depth texture with hardware compare).
    const ShadowTexture = Gl.createTexture();
    Gl.bindTexture(Gl.TEXTURE_2D, ShadowTexture);
    Gl.texImage2D(Gl.TEXTURE_2D, 0, Gl.DEPTH_COMPONENT24, 2048, 2048, 0, Gl.DEPTH_COMPONENT, Gl.UNSIGNED_INT, null);
    Gl.texParameteri(Gl.TEXTURE_2D, Gl.TEXTURE_MIN_FILTER, Gl.LINEAR);
    Gl.texParameteri(Gl.TEXTURE_2D, Gl.TEXTURE_MAG_FILTER, Gl.LINEAR);
    Gl.texParameteri(Gl.TEXTURE_2D, Gl.TEXTURE_WRAP_S, Gl.CLAMP_TO_EDGE);
    Gl.texParameteri(Gl.TEXTURE_2D, Gl.TEXTURE_WRAP_T, Gl.CLAMP_TO_EDGE);
    Gl.texParameteri(Gl.TEXTURE_2D, Gl.TEXTURE_COMPARE_MODE, Gl.COMPARE_REF_TO_TEXTURE);
    Gl.texParameteri(Gl.TEXTURE_2D, Gl.TEXTURE_COMPARE_FUNC, Gl.LEQUAL);
    const ShadowTarget = Gl.createFramebuffer();
    Gl.bindFramebuffer(Gl.FRAMEBUFFER, ShadowTarget);
    Gl.framebufferTexture2D(Gl.FRAMEBUFFER, Gl.DEPTH_ATTACHMENT, Gl.TEXTURE_2D, ShadowTexture, 0);
    Gl.drawBuffers([Gl.NONE]);
    Gl.bindFramebuffer(Gl.FRAMEBUFFER, null);

    Gl.useProgram(SolidProgram);
    Gl.uniform1i(Gl.getUniformLocation(SolidProgram, 'ShadowTex'), 0);

    function GeometryBuffer(Verts, Indices, InstanceData, StaticCount, ExtraInstances)
    {
        const Vao = Gl.createVertexArray();
        Gl.bindVertexArray(Vao);
        const Vertex = Gl.createBuffer();
        Gl.bindBuffer(Gl.ARRAY_BUFFER, Vertex);
        Gl.bufferData(Gl.ARRAY_BUFFER, Verts, Gl.STATIC_DRAW);
        Gl.enableVertexAttribArray(0);
        Gl.vertexAttribPointer(0, 3, Gl.FLOAT, false, 24, 0);
        Gl.enableVertexAttribArray(1);
        Gl.vertexAttribPointer(1, 3, Gl.FLOAT, false, 24, 12);
        const Index = Gl.createBuffer();
        Gl.bindBuffer(Gl.ELEMENT_ARRAY_BUFFER, Index);
        Gl.bufferData(Gl.ELEMENT_ARRAY_BUFFER, Indices, Gl.STATIC_DRAW);
        const Instance = Gl.createBuffer();
        Gl.bindBuffer(Gl.ARRAY_BUFFER, Instance);
        Gl.bufferData(Gl.ARRAY_BUFFER, Math.max(128, (StaticCount + ExtraInstances) * 128), Gl.DYNAMIC_DRAW);
        if (InstanceData) Gl.bufferSubData(Gl.ARRAY_BUFFER, 0, InstanceData);
        for (let A = 0; A < 8; A++)
        {
            Gl.enableVertexAttribArray(2 + A);
            Gl.vertexAttribPointer(2 + A, 4, Gl.FLOAT, false, 128, A * 16);
            Gl.vertexAttribDivisor(2 + A, 1);
        }
        Gl.bindVertexArray(null);
        return { Vao, Instance, IndexCount: Indices.length, StaticCount };
    }

    function WaterBuffer(Verts, Indices)
    {
        const Vao = Gl.createVertexArray();
        Gl.bindVertexArray(Vao);
        Gl.bindBuffer(Gl.ARRAY_BUFFER, Gl.createBuffer());
        Gl.bufferData(Gl.ARRAY_BUFFER, Verts, Gl.STATIC_DRAW);
        Gl.enableVertexAttribArray(0);
        Gl.vertexAttribPointer(0, 2, Gl.FLOAT, false, 8, 0);
        Gl.bindBuffer(Gl.ELEMENT_ARRAY_BUFFER, Gl.createBuffer());
        Gl.bufferData(Gl.ELEMENT_ARRAY_BUFFER, Indices, Gl.STATIC_DRAW);
        Gl.bindVertexArray(null);
        return { Vao, IndexCount: Indices.length };
    }

    Gl.enable(Gl.DEPTH_TEST);
    Gl.enable(Gl.CULL_FACE);
    Gl.cullFace(Gl.BACK);

    const State = {};

    return {
        Name: 'WebGL2',
        Upload(Scene)
        {
            State.Box = GeometryBuffer(Scene.BoxVerts, Scene.BoxIndex, Scene.BoxInstances, Scene.BoxInstanceCount, Scene.MaxCarInstances);
            State.Tube = GeometryBuffer(Scene.TubeVerts, Scene.TubeIndex, Scene.TubeInstances, Scene.TubeInstanceCount, 0);
            State.Water = WaterBuffer(Scene.WaterVerts, Scene.WaterIndex);
        },
        Render(Globals, CarData, CarFloatCount)
        {
            const W = Canvas.width, H = Canvas.height;
            Gl.bindBuffer(Gl.UNIFORM_BUFFER, UniformBuffer);
            Gl.bufferSubData(Gl.UNIFORM_BUFFER, 0, Globals);
            Gl.bindBufferBase(Gl.UNIFORM_BUFFER, 0, UniformBuffer);
            if (CarFloatCount > 0)
            {
                Gl.bindBuffer(Gl.ARRAY_BUFFER, State.Box.Instance);
                Gl.bufferSubData(Gl.ARRAY_BUFFER, State.Box.StaticCount * 128, CarData, 0, CarFloatCount);
            }
            const CarInstances = Math.floor(CarFloatCount / 32);

            // 1. Shadow depth pass.
            Gl.bindFramebuffer(Gl.FRAMEBUFFER, ShadowTarget);
            Gl.viewport(0, 0, 2048, 2048);
            Gl.clear(Gl.DEPTH_BUFFER_BIT);
            Gl.enable(Gl.POLYGON_OFFSET_FILL);
            Gl.polygonOffset(2.5, 6.0);
            Gl.useProgram(DepthProgram);
            for (const Part of [State.Box, State.Tube])
            {
                Gl.bindVertexArray(Part.Vao);
                Gl.drawElementsInstanced(Gl.TRIANGLES, Part.IndexCount, Gl.UNSIGNED_SHORT, 0,
                    Part.StaticCount + (Part === State.Box ? CarInstances : 0));
            }
            Gl.disable(Gl.POLYGON_OFFSET_FILL);
            // 2. Main pass.
            Gl.bindFramebuffer(Gl.FRAMEBUFFER, null);
            Gl.viewport(0, 0, W, H);
            Gl.clear(Gl.COLOR_BUFFER_BIT | Gl.DEPTH_BUFFER_BIT);
            Gl.depthMask(false);
            Gl.depthFunc(Gl.LEQUAL);
            Gl.useProgram(SkyProgram);
            Gl.bindVertexArray(State.Box.Vao);   // any VAO; sky uses gl_VertexID only
            Gl.drawArrays(Gl.TRIANGLES, 0, 3);
            Gl.depthMask(true);
            Gl.depthFunc(Gl.LESS);
            Gl.activeTexture(Gl.TEXTURE0);
            Gl.bindTexture(Gl.TEXTURE_2D, ShadowTexture);
            Gl.useProgram(SolidProgram);
            for (const Part of [State.Box, State.Tube])
            {
                Gl.bindVertexArray(Part.Vao);
                Gl.drawElementsInstanced(Gl.TRIANGLES, Part.IndexCount, Gl.UNSIGNED_SHORT, 0,
                    Part.StaticCount + (Part === State.Box ? CarInstances : 0));
            }
            Gl.useProgram(WaterProgram);
            Gl.bindVertexArray(State.Water.Vao);
            Gl.drawElements(Gl.TRIANGLES, State.Water.IndexCount, Gl.UNSIGNED_SHORT, 0);
            Gl.bindVertexArray(null);
        },
    };
}
